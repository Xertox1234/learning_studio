"""Practice at any time: what a round holds, and how ten of them are free."""

from __future__ import annotations

import datetime
import tempfile
import threading
import uuid
from typing import Any

from django.contrib.auth import get_user_model
from django.db import connection, transaction
from django.test import TransactionTestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework.test import APIClient
from wagtail.models import Locale, PageViewRestriction

from apps.api.services import play
from apps.api.services.play import Started
from apps.api.services.practice import choose_set
from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.api.tests.test_practice import PracticeCase
from apps.blog.models import (
    CourseChapter,
    CoursePage,
    CourseSkill,
    LessonPage,
    LessonVideo,
    PracticeFilm,
    PracticeSession,
)
from apps.blog.test_lesson_videos import make_video, recap_fields
from apps.learning.models import PracticeAnswer, PracticeQuestion, PracticeRound

User = get_user_model()

PLAY = "/api/v1/learning/play/"
ROUNDS = PLAY + "rounds/"

CODE = {
    "tap_build_code": {
        "language": "html",
        "template": "<p>Read\n{{SLOT_1}}.</p>",
        "solutions": {"1": ["<a>", "this", "</a>"]},
        "distractors": ["<b>"],
        "explanation": "Because.",
    },
    "multiple_choice_code": {
        "language": "html",
        "template": '<a href="a.html{{CHOICE_1}}>A</a>',
        "choices": {"1": ["'", '"']},
        "solutions": {"1": '"'},
        "ai_explanations": {"1": "Because."},
    },
    "fill_blank_code": {
        "language": "html",
        "template": "<{{BLANK_1}}>A</a>",
        "solutions": {"1": "a"},
        "ai_hints": {"1": "a"},
    },
}


def a_script(title: str) -> dict[str, Any]:
    """As `load_session` stores one, cut down to what is looked at here."""
    line = {
        "say": "*Hi.*", "audio": "practice_sessions/hi.mp3", "duration": 1.0, "mouth": [0, 0] * 30
    }  # fmt: skip
    return {
        "format": 1,
        "title": title,
        "parts": [{"who": "alto", "kind": "put", "ask": line}],
        "pictures": {"moon.webp": "practice_sessions/moon.webp"},
    }


class PlayCase(PracticeCase):
    """`PracticeCase`'s course: its one chapter has twelve quizzes. More chapters on request."""

    def setUp(self) -> None:
        super().setUp()
        media = tempfile.TemporaryDirectory()
        self.addCleanup(media.cleanup)
        settings = override_settings(MEDIA_ROOT=media.name)
        settings.enable()
        self.addCleanup(settings.disable)
        self.one = CourseChapter.objects.get(page=self.course)
        CourseChapter.objects.filter(pk=self.one.pk).update(sort_order=0)

    def add_chapter(
        self, title: str, order: int, quizzes: int = 5, code: int = 0, course: Any = None
    ) -> CourseChapter:
        course = course or self.course
        chapter: CourseChapter = CourseChapter.objects.create(
            page=course, title=title, sort_order=order
        )
        skill = title.lower()
        CourseSkill.objects.create(chapter=chapter, slug=skill, name=title)
        for number in range(quizzes):
            self.add_question(skill, f"{skill}-q{number}", course=course)
        for number in range(code):
            self.add_question(skill, f"{skill}-c{number}", "tap_build_code", course=course)
        return chapter

    def add_question(
        self, skill: str, key: str, kind: str = "quiz", course: Any = None, **changes: Any
    ) -> PracticeQuestion:
        quiz = {"question": key, "options": ["a", "b"], "correct_answer": 0}
        value = quiz if kind == "quiz" else {"title": key, **CODE[kind]}
        return PracticeQuestion.objects.create(
            course=course or self.course,
            key=key,
            skill=skill,
            card_type=kind,
            value={**value, "skill": skill},
            **{"position": PracticeQuestion.objects.count() + 100, **changes},
        )

    def add_film(self, slug: str, chapter: Any = None, position: int = 0, **changes: Any) -> Any:
        return PracticeFilm.objects.create(
            video=make_video(slug, **recap_fields()),
            chapter=chapter or self.one,
            position=position,
            **changes,
        )

    def add_session(self, slug: str, position: int = 1, **changes: Any) -> PracticeSession:
        fields = {"title": slug, "script": a_script(slug), "in_use": True, **changes}
        session: PracticeSession = PracticeSession.objects.create(
            slug=slug, position=position, **fields
        )
        return session

    def play(self, activity: str = "puzzles", subject: str = "mix", user: Any = None) -> Any:
        user = user or self.learner
        started = play.start(user, activity, subject).round
        assert started is not None
        return play.progress(user, started.pk, started.length, 0)

    def keys(self, played: Any) -> list[str]:
        return [question.key for question in play.questions_of(played)]

    def subscribe(self, days: int = 30) -> None:
        self.learner.subscribed_until = timezone.now() + datetime.timedelta(days=days)
        self.learner.save(update_fields=["subscribed_until"])


class FreeRoundTests(PlayCase):
    def test_ten_rounds_then_none(self) -> None:
        for left in range(10, 0, -1):
            self.assertEqual(play.free_rounds_left(self.learner), left)
            self.play()
        self.assertEqual(play.free_rounds_left(self.learner), 0)
        self.assertEqual(play.start(self.learner, "puzzles", "mix"), Started(None, False))

    def test_a_film_uses_a_round_too(self) -> None:
        self.add_film("a")
        self.play("film")
        self.assertEqual(play.free_rounds_left(self.learner), 9)

    def test_quitting_costs_nothing_and_returns_the_same_round(self) -> None:
        first = play.start(self.learner, "puzzles", "mix").round
        assert first is not None
        play.progress(self.learner, first.pk, 2, 1)
        again = play.start(self.learner, "puzzles", "mix").round
        assert again is not None
        self.assertEqual((again, again.solved, again.first_time), (first, 2, 1))
        self.assertEqual(play.free_rounds_left(self.learner), 10)

    def test_open_rounds_cannot_pass_ten(self) -> None:
        chapter = str(self.one.pk)
        opened = play.start(self.learner, "puzzles", "mix").round
        assert opened is not None
        for _ in range(9):
            self.play(subject=chapter)
        self.assertEqual(play.start(self.learner, "puzzles", chapter), Started(opened, True))
        self.assertEqual(play.start(self.learner, "puzzles", "mix"), Started(opened, False))
        play.progress(self.learner, opened.pk, 5, 5)
        self.assertEqual(play.start(self.learner, "puzzles", chapter), Started(None, False))
        self.assertEqual(PracticeRound.objects.count(), 10)

    def test_subscribers_and_staff_have_no_limit(self) -> None:
        self.subscribe()
        staff = User.objects.create_user("s", "s@example.com", "testpass123", is_staff=True)
        for user in (self.learner, staff):
            for _ in range(11):
                self.assertFalse(self.play(user=user).counts)
            self.assertIsNone(play.free_rounds_left(user))

    def test_the_trial_gives_no_extra_rounds(self) -> None:
        self.assertGreater(self.learner.date_joined, timezone.now() - datetime.timedelta(minutes=5))
        self.assertEqual(play.free_rounds_left(self.learner), 10)

    def test_a_lapsed_subscriber_has_what_was_left(self) -> None:
        for _ in range(4):
            self.play()
        self.subscribe()
        for _ in range(12):
            self.play()
        self.subscribe(days=-1)
        self.assertEqual(play.free_rounds_left(self.learner), 6)

    def test_a_round_opened_before_a_change_can_be_finished_after_it(self) -> None:
        free = play.start(self.learner, "puzzles", "mix").round
        self.subscribe()
        self.assertEqual(play.start(self.learner, "puzzles", "mix").round, free)
        self.play()
        paid = play.start(self.learner, "puzzles", "mix").round
        self.subscribe(days=-1)
        self.assertEqual(play.start(self.learner, "puzzles", "mix").round, paid)
        self.assertEqual(play.free_rounds_left(self.learner), 9)

    def test_play_changes_nothing_for_alto(self) -> None:
        self.finish("tags", "links")
        before = [question.pk for question in choose_set(self.learner).questions]
        self.play()
        self.play()
        self.assertEqual([q.pk for q in choose_set(self.learner).questions], before)
        self.assertFalse(PracticeAnswer.objects.exists())


class SessionTests(PlayCase):
    """Three quick jobs with the tutors: one round each."""

    def played(self, times: int) -> list[str]:
        return [self.play("session").session.slug for _ in range(times)]

    def test_each_in_turn_then_the_one_played_longest_ago(self) -> None:
        self.add_session("c", 3)
        self.add_session("a", 1)
        self.add_session("off", 0, in_use=False)
        self.add_session("b", 2)
        self.assertEqual(self.played(5), ["a", "b", "c", "a", "b"])
        self.add_session("new", 9)
        self.assertEqual(self.played(2), ["new", "c"])

    def test_nothing_to_play(self) -> None:
        self.add_session("off", in_use=False)
        self.assertEqual(play.start(self.learner, "session", "mix"), Started(None, False))

    def test_sessions_and_puzzles_share_the_ten_free_rounds(self) -> None:
        self.add_session("a")
        for activity in ("session", "puzzles") * 5:
            self.play(activity)
        self.assertEqual(play.free_rounds_left(self.learner), 0)
        for activity in ("session", "puzzles"):
            self.assertEqual(play.start(self.learner, activity, "mix"), Started(None, False))

    def test_whatever_the_subject_it_is_the_same_round(self) -> None:
        self.add_session("a")
        self.add_session("b", 2)
        first = play.start(self.learner, "session", str(self.one.pk)).round
        assert first is not None
        self.assertEqual(first.subject, "mix")
        self.assertEqual(play.start(self.learner, "session", "mix").round, first)

    def test_an_unfinished_one_goes_on_and_the_third_job_ends_it(self) -> None:
        self.add_session("a")
        self.add_session("b", 2)
        opened = play.start(self.learner, "session", "mix").round
        assert opened is not None
        play.progress(self.learner, opened.pk, 2, 1)
        again = play.start(self.learner, "session", "mix").round
        assert again is not None
        self.assertEqual((again, again.solved, again.first_time), (opened, 2, 1))
        done = play.progress(self.learner, opened.pk, 3, 2)
        assert done is not None
        self.assertIsNotNone(done.finished_at)
        self.assertEqual(play.free_rounds_left(self.learner), 9)

    def test_one_loaded_again_goes_on_with_its_new_script(self) -> None:
        session = self.add_session("a")
        opened = play.start(self.learner, "session", "mix").round
        PracticeSession.objects.filter(pk=session.pk).update(script=a_script("Mended"))
        again = play.start(self.learner, "session", "mix").round
        assert again is not None and again.session is not None
        self.assertEqual((again, again.session.script["title"]), (opened, "Mended"))

    def test_play_changes_nothing_for_alto(self) -> None:
        self.add_session("a")
        self.finish("tags", "links")
        before = [question.pk for question in choose_set(self.learner).questions]
        self.play("session")
        self.assertEqual([q.pk for q in choose_set(self.learner).questions], before)
        self.assertFalse(PracticeAnswer.objects.exists())


class ProgressTests(PlayCase):
    def setUp(self) -> None:
        super().setUp()
        started = play.start(self.learner, "puzzles", "mix").round
        assert started is not None
        self.round = started

    def report(self, solved: int, first_time: int) -> Any:
        return play.progress(self.learner, self.round.pk, solved, first_time)

    def test_a_late_report_takes_nothing_back(self) -> None:
        self.report(3, 2)
        late = self.report(1, 1)
        self.assertEqual((late.solved, late.first_time, late.finished_at), (3, 2, None))

    def test_no_more_than_there_were(self) -> None:
        done = self.report(99, 99)
        self.assertEqual((done.solved, done.first_time), (5, 5))

    def test_finishing_twice_counts_once(self) -> None:
        finished = self.report(5, 4).finished_at
        self.assertIsNotNone(finished)
        self.assertEqual(self.report(5, 4).finished_at, finished)
        self.assertEqual(play.free_rounds_left(self.learner), 9)

    def test_only_ones_own_round(self) -> None:
        other = User.objects.create_user("other", "other@example.com", "testpass123")
        self.assertIsNone(play.progress(other, self.round.pk, 5, 5))
        self.assertIsNone(play.progress(self.learner, uuid.uuid4(), 5, 5))
        self.round.refresh_from_db()
        self.assertEqual(self.round.solved, 0)


class WithdrawnTests(PlayCase):
    """An open round whose content is gone gives way to a new one, at no cost."""

    def assert_replaced(self, activity: str, withdraw: Any) -> None:
        old = play.start(self.learner, activity, "mix").round
        assert old is not None
        withdraw(old)
        new = play.start(self.learner, activity, "mix").round
        self.assertNotEqual(new, old)
        self.assertFalse(PracticeRound.objects.filter(pk=old.pk).exists())
        self.assertEqual(play.free_rounds_left(self.learner), 10)
        if new is not None and activity == "film":
            self.assertNotEqual(new.film_id, old.film_id)

    def test_a_retired_question(self) -> None:
        self.assert_replaced(
            "puzzles",
            lambda old: PracticeQuestion.objects.filter(pk=old.questions[2]).update(retired=True),
        )

    def test_a_film_taken_out_deleted_or_with_no_question_any_more(self) -> None:
        films = PracticeFilm.objects
        for number, withdraw in enumerate(
            (
                lambda old: films.filter(pk=old.film_id).update(in_use=False),
                lambda old: films.filter(pk=old.film_id).delete(),
                lambda old: LessonVideo.objects.filter(pk=old.film.video_id).update(stop_at=None),
            )
        ):
            with self.subTest(number):
                PracticeRound.objects.all().delete()
                self.add_film(f"a{number}")
                self.add_film(f"b{number}")
                self.assert_replaced("film", withdraw)

    def test_a_session_taken_out_or_deleted(self) -> None:
        sessions = PracticeSession.objects
        for number, withdraw in enumerate(
            (
                lambda old: sessions.filter(pk=old.session_id).update(in_use=False),
                lambda old: sessions.filter(pk=old.session_id).delete(),
            )
        ):
            with self.subTest(number):
                PracticeRound.objects.all().delete()
                sessions.all().delete()
                self.add_session("a")
                self.add_session("b", 2)
                self.assert_replaced("session", withdraw)
                self.assertEqual(PracticeRound.objects.get().session.slug, "b")

    def test_a_closed_course(self) -> None:
        self.assert_replaced(
            "puzzles", lambda _old: CoursePage.objects.filter(pk=self.course.pk).update(live=False)
        )

    def test_at_the_cap_a_withdrawn_round_makes_room(self) -> None:
        self.add_film("a")
        play.start(self.learner, "film", "mix")
        for _ in range(9):
            self.play()
        PracticeFilm.objects.update(in_use=False)
        started = play.start(self.learner, "puzzles", "mix")
        self.assertIsNotNone(started.round)
        self.assertFalse(started.finish_first)


class ChoiceTests(PlayCase):
    def test_nothing_to_play(self) -> None:
        for activity, subject in (("film", "mix"), ("puzzles", "999"), ("puzzles", "x")):
            with self.subTest(activity=activity, subject=subject):
                self.assertEqual(play.start(self.learner, activity, subject), Started(None, False))
        self.assertFalse(PracticeRound.objects.exists())

    def test_two_code_puzzles_in_five_spread_out(self) -> None:
        def types(quizzes: int, code: int) -> list[str]:
            fresh = [
                PracticeQuestion(card_type=kind, position=n)
                for kind, count in (("quiz", quizzes), ("tap_build_code", code))
                for n in range(count)
            ]
            return [q.card_type.split("_")[0] for q in play.pick_five(fresh, [])]

        self.assertEqual(types(5, 5), ["quiz", "tap", "quiz", "tap", "quiz"])
        self.assertEqual(types(5, 1), ["quiz", "tap", "quiz", "quiz", "quiz"])
        self.assertEqual(types(1, 5), ["quiz", "tap", "tap", "tap", "tap"])
        self.assertEqual(types(2, 0), ["quiz", "quiz"])

    def test_unplayed_ones_come_before_old_ones(self) -> None:
        questions = [PracticeQuestion(card_type="quiz", key=str(n)) for n in range(8)]
        picked = play.pick_five(questions[:3], questions[3:])
        self.assertEqual([question.key for question in picked], ["0", "1", "2", "3", "4"])

    def test_a_subject_keeps_to_its_chapter_and_goes_round(self) -> None:
        chapter = self.add_chapter("Forms", 1, quizzes=7)
        subject = str(chapter.pk)
        self.assertEqual(self.keys(self.play(subject=subject)), [f"forms-q{n}" for n in range(5)])
        self.assertEqual(
            self.keys(self.play(subject=subject)),
            ["forms-q5", "forms-q6", "forms-q0", "forms-q1", "forms-q2"],
        )

    def test_a_small_subject_gives_what_it_has(self) -> None:
        chapter = self.add_chapter("Forms", 1, quizzes=2)
        self.assertEqual(len(self.play(subject=str(chapter.pk)).questions), 2)

    def test_only_open_free_courses_and_tapped_puzzles(self) -> None:
        for key, kind in (("typed", "fill_blank_code"), ("choose", "multiple_choice_code")):
            self.add_question("tags", key, kind)
        self.add_question("tags", "gone", retired=True)
        self.add_question("no-such-skill", "stray")
        # A slug in two courses: each question belongs to its own course's chapter.
        paid = self.add_course("paid", ("tags",))
        CoursePage.objects.filter(pk=paid.pk).update(price="9.00")
        private = self.add_course("private", ("tags",))
        PageViewRestriction.objects.create(page=private, restriction_type=PageViewRestriction.LOGIN)
        self.subscribe()
        seen = {pk for _ in range(6) for pk in self.play().questions}
        found = PracticeQuestion.objects.filter(pk__in=seen)
        self.assertEqual({question.course_id for question in found}, {self.course.pk})
        self.assertEqual(found.count(), 13)
        self.assertTrue(found.filter(key="choose").exists())
        self.assertEqual([s.title for s in play.subjects(self.learner)], ["Mix", "One"])

    def test_mix_opens_the_next_chapter_when_the_first_is_played(self) -> None:
        self.add_chapter("Forms", 1)
        self.add_chapter("Tables", 2)
        skills = [{key.split("-")[0] for key in self.keys(self.play())} for _ in range(4)]
        self.assertNotIn("forms", skills[0] | skills[1] | skills[2])
        self.assertEqual(skills[3], {"forms"})

    def test_mix_takes_in_a_chapter_with_a_finished_lesson(self) -> None:
        self.add_chapter("Forms", 1)
        tables = self.add_chapter("Tables", 2, quizzes=0, code=2)
        LessonPage.objects.filter(pk=self.lessons["links"].pk).update(chapter=tables)
        self.assertNotIn("tables-c0", self.keys(play.start(self.learner, "puzzles", "mix").round))
        PracticeRound.objects.all().delete()
        self.finish("links")
        keys = self.keys(self.play())
        self.assertEqual((keys[1], keys[3]), ("tables-c0", "tables-c1"))

    def test_the_order_of_films(self) -> None:
        self.subscribe()
        two = self.add_chapter("Forms", 1)
        self.add_film("recap-1", position=1, lesson=self.lessons["tags"])
        self.add_film("recap-2", position=2, lesson=self.lessons["links"])
        self.add_film("recap-3", two, position=3, lesson=self.lessons["lists"])
        self.add_film("clip-2", two, position=50)
        self.add_film("clip-1", position=40)
        self.add_film("off", position=0, in_use=False)
        self.finish("lists")
        mix = [self.play("film").film.video.slug for _ in range(6)]
        self.assertEqual(mix, ["clip-1", "clip-2", "recap-3", "recap-1", "recap-2", "clip-1"])
        subject = str(self.one.pk)
        slugs = [self.play("film", subject).film.video.slug for _ in range(3)]
        self.assertEqual(slugs, ["recap-1", "recap-2", "clip-1"])

    def test_subjects_say_what_they_have(self) -> None:
        self.assertEqual(
            play.subjects(self.learner),
            [("mix", "Mix", True, False), (str(self.one.pk), "One", True, False)],
        )
        CourseChapter.objects.filter(pk=self.one.pk).update(short_title="1st")
        films = self.add_chapter("Films", 1, quizzes=0)
        self.add_film("a", films)
        self.add_chapter("Empty", 2, quizzes=0)
        self.assertEqual(
            play.subjects(self.learner),
            [
                ("mix", "Mix", True, True),
                (str(self.one.pk), "1st", True, False),
                (str(films.pk), "Films", False, True),
            ],
        )

    def test_no_subjects_when_there_is_nothing(self) -> None:
        PracticeQuestion.objects.all().delete()
        self.assertEqual(play.subjects(self.learner), [])


@override_settings(RATELIMIT_ENABLE=True)
class PlayRouteTests(PlayCase):
    def post(self, data: Any, url: str = ROUNDS, status: int = 200) -> Any:
        response = self.client.post(url, data, format="json")
        self.assertEqual(response.status_code, status, response.data)
        return response.data

    def test_what_there_is_to_play(self) -> None:
        self.assertEqual(
            self.client.get(PLAY).data,
            {
                "free_rounds_left": 10,
                "has_finished_lesson": False,
                "sessions": False,
                "subjects": [
                    {"id": "mix", "title": "Mix", "puzzles": True, "films": False},
                    {"id": str(self.one.pk), "title": "One", "puzzles": True, "films": False},
                ],
            },
        )
        session = self.add_session("a", in_use=False)
        self.assertFalse(self.client.get(PLAY).data["sessions"])
        PracticeSession.objects.filter(pk=session.pk).update(in_use=True)
        self.assertTrue(self.client.get(PLAY).data["sessions"])
        self.finish("tags")
        self.play()
        self.subscribe()
        data = self.client.get(PLAY).data
        self.assertEqual((data["free_rounds_left"], data["has_finished_lesson"]), (None, True))

    def test_a_round_of_puzzles(self) -> None:
        self.add_question("tags", "build", "tap_build_code", position=0)
        data = self.post({"activity": "puzzles", "subject": "mix"})
        made = PracticeRound.objects.get()
        cards = data["round"].pop("cards")
        self.assertEqual(
            data,
            {
                "free_rounds_left": 10,
                "finish_first": False,
                "round": {
                    "id": str(made.pk),
                    "activity": "puzzles",
                    "subject": "mix",
                    "solved": 0,
                    "first_time": 0,
                    "length": 5,
                    "film": None,
                    "session": None,
                },
            },
        )
        self.assertEqual([card["id"] for card in cards], [str(pk) for pk in made.questions])
        self.assertEqual(cards[0]["type"], "quiz")
        self.assertEqual((cards[1]["type"], cards[1]["skill"]), ("tap_build_code", "tags"))

    def test_a_film(self) -> None:
        self.add_film("a")
        played = self.post({"activity": "film", "subject": "mix"})["round"]
        self.assertEqual((played["length"], played["cards"]), (1, []))
        film = played["film"]
        for name, end in (("src", ".mp4"), ("poster", ".jpg"), ("captions", ".vtt")):
            address = film.pop(name)
            self.assertTrue(address.startswith("http://testserver/media/lesson_videos/a"), address)
            self.assertTrue(address.endswith(end), address)
        self.assertEqual(
            film,
            {
                "title": "Video a",
                "transcript": ["Hello.", "Goodbye."],
                "ending_transcript": ["Yes!", "Done."],
                "stop_at": 26.6,
                "wrong_hint": "Look at the tags.",
                "question": "Which tag makes a paragraph?",
                "options": ["<p>", "<a>"],
                "correct": 0,
            },
        )

    def test_a_session(self) -> None:
        self.add_session("a")
        played = self.post({"activity": "session", "subject": "mix"})["round"]
        self.assertEqual((played["length"], played["cards"]), (3, []))
        session = played["session"]
        self.assertEqual(session["title"], "a")
        line = session["parts"][0]["ask"]
        self.assertEqual((line["say"], line["duration"]), ("*Hi.*", 1.0))
        media = "http://testserver/media/practice_sessions/"
        self.assertEqual(line["audio"], media + "hi.mp3")
        self.assertEqual(session["pictures"], {"moon.webp": media + "moon.webp"})

    def test_progress_and_the_end(self) -> None:
        made = self.post({"activity": "puzzles", "subject": "mix"})["round"]
        url = f"{ROUNDS}{made['id']}/"
        self.assertEqual(
            self.post({"solved": 2, "first_time": 1}, url),
            {"finished": False, "free_rounds_left": 10},
        )
        again = self.post({"activity": "puzzles", "subject": "mix"})["round"]
        self.assertEqual((again["id"], again["solved"], again["first_time"]), (made["id"], 2, 1))
        self.assertEqual(
            self.post({"solved": 5, "first_time": 4}, url),
            {"finished": True, "free_rounds_left": 9},
        )

    def test_no_free_rounds_left(self) -> None:
        for _ in range(10):
            self.play()
        self.assertEqual(
            self.post({"activity": "puzzles", "subject": "mix"}),
            {"free_rounds_left": 0, "finish_first": False, "round": None},
        )

    def test_bad_requests(self) -> None:
        opened = play.start(self.learner, "puzzles", "mix").round
        assert opened is not None
        url = f"{ROUNDS}{opened.pk}/"
        for body in ({"activity": "chess", "subject": "mix"}, {"activity": "film"}, {}):
            with self.subTest(body):
                self.post(body, status=400)
        for report in ({"solved": -1, "first_time": 0}, {"solved": 1}, {"solved": 10**9}):
            with self.subTest(report):
                self.post(report, url, status=400)

    def test_another_learners_round_is_not_found(self) -> None:
        other = User.objects.create_user("other", "other@example.com", "testpass123")
        theirs = play.start(other, "puzzles", "mix").round
        assert theirs is not None
        for pk in (theirs.pk, uuid.uuid4()):
            self.post({"solved": 5, "first_time": 5}, f"{ROUNDS}{pk}/", status=404)

    def test_a_visitor_is_refused(self) -> None:
        visitor = APIClient()
        self.assertEqual(visitor.get(PLAY).status_code, 401)
        for url in (ROUNDS, f"{ROUNDS}{uuid.uuid4()}/"):
            self.assertEqual(visitor.post(url, {}, format="json").status_code, 401)

    def test_starts_are_rate_limited(self) -> None:
        body = {"activity": "puzzles", "subject": "mix"}
        with frozen_ratelimit_clock():
            for _ in range(30):
                self.post(body)
            self.post(body, status=429)

    def test_the_number_of_queries_does_not_grow_with_the_chapters(self) -> None:
        self.subscribe()

        def counted(call: Any) -> int:
            with CaptureQueriesContext(connection) as queries:
                self.assertEqual(call().status_code, 200)
            return len(queries)

        def counts() -> list[int]:
            PracticeRound.objects.all().delete()
            return [
                counted(lambda: self.client.get(PLAY)),
                *(
                    counted(
                        lambda activity=activity: self.client.post(
                            ROUNDS, {"activity": activity, "subject": "mix"}, format="json"
                        )
                    )
                    for activity in ("puzzles", "film", "session")
                ),
            ]

        self.add_film("a")
        self.add_session("a")
        counts()  # Fills what is looked up once and kept.
        before = counts()
        for number in range(1, 4):
            chapter = self.add_chapter(f"More{number}", number, quizzes=2, code=2)
            self.add_film(f"more-{number}", chapter)
            self.add_session(f"more-{number}", number)
        self.assertEqual(counts(), before)


class TwoAtOnceTests(TransactionTestCase):
    """The count is read and the round made under one lock."""

    def make_case(self) -> PlayCase:
        # An earlier TransactionTestCase's flush removes the rows Wagtail's migrations made.
        Locale.objects.get_or_create(language_code="en")
        case = PlayCase()
        self.addCleanup(case.doCleanups)
        case.setUp()
        return case

    def test_a_round_being_finished_is_not_handed_out_again(self) -> None:
        case = self.make_case()
        old = play.start(case.learner, "puzzles", "mix").round
        assert old is not None
        results: list[Started] = []

        def start() -> None:
            try:
                results.append(play.start(case.learner, "puzzles", "mix"))
            finally:
                connection.close()

        thread = threading.Thread(target=start)
        with transaction.atomic():
            play.progress(case.learner, old.pk, 5, 5)
            thread.start()
            thread.join(1)  # Long enough to reach the round, whose finish is not saved yet.
        thread.join(20)
        self.assertNotEqual(results[0].round, old)
        self.assertEqual(PracticeRound.objects.count(), 2)

    def test_two_phones_cannot_pass_ten(self) -> None:
        case = self.make_case()
        chapter = str(case.one.pk)
        for _ in range(9):
            case.play()
        gate = threading.Barrier(2, timeout=10)
        results: list[Started] = []

        def start(subject: str) -> None:
            try:
                gate.wait()
                results.append(play.start(case.learner, "puzzles", subject))
            finally:
                connection.close()

        threads = [threading.Thread(target=start, args=(s,)) for s in ("mix", chapter)]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join(20)
        self.assertEqual(PracticeRound.objects.count(), 10)
        self.assertEqual(sorted(result.finish_first for result in results), [False, True])
        self.assertEqual(len({result.round for result in results}), 1)
