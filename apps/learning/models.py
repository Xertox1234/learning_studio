"""
The learning app's live models: puzzle hint use, tutor exchanges, lesson scores,
first answers, practice questions with their answers, and rounds of practice.

Courses, lessons and exercises are Wagtail pages in apps.blog; these rows point
at those pages.
"""

import uuid

from django.contrib.auth import get_user_model
from django.db import models

User = get_user_model()


class PuzzleHintUse(models.Model):
    """One hint a learner asked for on a puzzle.

    Recorded quietly: hints are free and nothing the learner sees changes.
    The rows are a signal for later practice aimed at weak spots.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="puzzle_hint_uses")
    page = models.ForeignKey("wagtailcore.Page", on_delete=models.CASCADE, related_name="+")
    # The lesson block's StreamField id, "step-<n>" for a step exercise,
    # or empty for a single-exercise page.
    puzzle_key = models.CharField(max_length=64, blank=True)
    level = models.PositiveSmallIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "page"])]
        constraints = [
            models.CheckConstraint(
                condition=models.Q(level__gte=1, level__lte=3),
                name="puzzle_hint_level_1_3",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user_id} hint {self.level} on page {self.page_id} {self.puzzle_key}".rstrip()


class TutorExchange(models.Model):
    """One question a learner asked the tutor robot, and the reply.

    The rows serve four jobs: the conversation the model is shown next time,
    the learner's daily message limit, what the replies cost, and a count of
    tutor help per card for a later scoring rule. `prune_tutor_chats` deletes
    old rows.

    A row is written, as pending, before the model is called, so every message
    sent counts toward the daily limit, the ones that failed included. The
    conversation uses answered rows only; scoring counts answered and pending
    ones (a question in flight when the lesson is finished), never failed.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for the model"
        ANSWERED = "answered", "Answered"
        FAILED = "failed", "Failed"

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="tutor_exchanges")
    page = models.ForeignKey("wagtailcore.Page", on_delete=models.CASCADE, related_name="+")
    # The lesson block's StreamField id, or empty when the learner was not on a block.
    card_key = models.CharField(max_length=64, blank=True)
    question = models.TextField()
    # Empty until the model has answered.
    reply = models.TextField(blank=True)
    # Migration 0009 marked the rows from before this field as answered.
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING)
    emotion = models.CharField(max_length=24, blank=True)
    gesture = models.CharField(max_length=24, blank=True)
    # The model that answered, as the provider reports it.
    model = models.CharField(max_length=100, blank=True)
    cost_usd = models.DecimalField(max_digits=10, decimal_places=6, default=0)
    # The reply held more code than a hint should; kept for review.
    flagged = models.BooleanField(default=False)
    # Answered from the card's hints, not the model: free and never shown to it.
    scripted = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["user", "page", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.user_id} asked the tutor on page {self.page_id} {self.card_key}".rstrip()


class LessonScore(models.Model):
    """The points a learner earned on a lesson, fixed when they finished it.

    `apps/api/services/lesson_points.py` holds the rules. Help from the
    tutor after this row exists no longer costs anything.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="lesson_scores")
    page = models.ForeignKey("wagtailcore.Page", on_delete=models.CASCADE, related_name="+")
    points = models.PositiveIntegerField()
    max_points = models.PositiveIntegerField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "page"], name="lesson_score_unique"),
            models.CheckConstraint(
                condition=models.Q(points__lte=models.F("max_points")),
                name="lesson_score_within_max",
            ),
        ]

    def __str__(self) -> str:
        return f"{self.user_id}: {self.points} of {self.max_points} on page {self.page_id}"


class FirstAnswer(models.Model):
    """How a learner's first try at a lesson's quiz or puzzle went.

    Practice chooses its questions from these rows, and they show how well a
    learner knows a skill. `helped` marks a try made after a hint or a question
    to the tutor: for practice, a right answer with help is "not yet". What the
    learner typed is not stored. The browser grades the card, so a learner
    could fake a row; that only changes their own practice.

    Rows are kept as long as the account and the course exist, so they outlive
    the lesson page. A skill's slug means something only within its course.
    Importing a lesson again gives its cards new ids, so the next try at the
    same question then counts as a first one.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="first_answers")
    course = models.ForeignKey("blog.CoursePage", on_delete=models.CASCADE, related_name="+")
    page = models.ForeignKey(
        "wagtailcore.Page", on_delete=models.SET_NULL, null=True, related_name="+"
    )
    # The lesson block's StreamField id.
    card_key = models.CharField(max_length=64)
    # The card's CourseSkill slug when it was answered; empty in a lesson without chapters.
    skill = models.SlugField(max_length=60, blank=True, db_index=False)
    correct = models.BooleanField()
    helped = models.BooleanField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "course", "skill", "created_at"])]
        constraints = [
            models.UniqueConstraint(fields=["user", "page", "card_key"], name="first_answer_unique")
        ]

    def __str__(self) -> str:
        result = "right" if self.correct else "wrong"
        return f"{self.user_id} {result} on page {self.page_id} {self.card_key}"


class PracticeQuestion(models.Model):
    """A quiz or puzzle from a course's question pool, for practice after lessons.

    `manage.py load_pool` fills these from `pool/*.json` in the course's folder;
    the files are where a question is changed. One taken out of the files is
    retired, not deleted, so the answers to it stay.
    """

    course = models.ForeignKey(
        "blog.CoursePage", on_delete=models.CASCADE, related_name="practice_questions"
    )
    # A hash of the card's type and its question or title: what makes it the same question
    # when the rest of the card is edited.
    key = models.CharField(max_length=64)
    skill = models.SlugField(max_length=60, db_index=False)
    card_type = models.CharField(max_length=40)
    # The card as the course file holds it; a lesson's StreamField reads the same form.
    value = models.JSONField()
    # Its place in the course's pool: new questions are met in the author's order.
    position = models.PositiveIntegerField()
    retired = models.BooleanField(default=False)

    class Meta:
        ordering = ["course", "position"]
        constraints = [
            models.UniqueConstraint(fields=["course", "key"], name="practice_question_unique")
        ]

    def __str__(self) -> str:
        return str(self.value.get("question") or self.value.get("title") or self.key)[:80]


class PracticeAnswer(models.Model):
    """How a learner's first try at a question went in one practice set.

    Read together with FirstAnswer; `correct` and `helped` mean the same here.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="practice_answers")
    question = models.ForeignKey(PracticeQuestion, on_delete=models.CASCADE, related_name="answers")
    # The set it was asked in, so an answer sent twice counts once.
    set_id = models.UUIDField()
    # The question's skill when it was answered.
    skill = models.SlugField(max_length=60, db_index=False)
    correct = models.BooleanField()
    helped = models.BooleanField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]
        indexes = [models.Index(fields=["user", "created_at"])]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "set_id", "question"], name="practice_answer_unique"
            )
        ]

    def __str__(self) -> str:
        result = "right" if self.correct else "wrong"
        return f"{self.user_id} {result} on practice question {self.question_id}"


class PracticeRound(models.Model):
    """One round of the phone app's practice at any time: five puzzles, one film, or
    a session of three jobs.

    What it holds is fixed when it starts, so quitting and starting again shows the
    same. The rules are in apps/api/services/play.py.
    """

    PUZZLES = "puzzles"
    FILM = "film"
    SESSION = "session"
    JOBS = 3  # in every session: PARTS in apps/blog/practice_sessions.py

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="practice_rounds")
    activity = models.CharField(
        max_length=10, choices=[(PUZZLES, "Puzzles"), (FILM, "Film"), (SESSION, "Session")]
    )
    # "mix", or a chapter's id. No foreign key: a deleted chapter must not give rounds back.
    subject = models.CharField(max_length=20)
    # The PracticeQuestions' ids, in the order they are asked.
    questions = models.JSONField(default=list)
    film = models.ForeignKey(
        "blog.PracticeFilm", null=True, on_delete=models.SET_NULL, related_name="+"
    )
    session = models.ForeignKey(
        "blog.PracticeSession", null=True, on_delete=models.SET_NULL, related_name="+"
    )
    # Started without a subscription: one of the free ones.
    counts = models.BooleanField()
    solved = models.PositiveSmallIntegerField(default=0)
    # Solved at the first try, without a hint.
    first_time = models.PositiveSmallIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    finished_at = models.DateTimeField(null=True)

    class Meta:
        ordering = ["created_at"]
        constraints = [
            models.UniqueConstraint(
                fields=["user", "activity", "subject"],
                condition=models.Q(finished_at__isnull=True),
                name="practice_round_one_open",
            )
        ]

    def __str__(self) -> str:
        return f"{self.user_id} {self.activity} {self.subject} {self.solved}/{self.length}"

    @property
    def length(self) -> int:
        if self.activity == self.SESSION:
            return self.JOBS
        return 1 if self.activity == self.FILM else len(self.questions)
