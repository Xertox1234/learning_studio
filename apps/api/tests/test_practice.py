"""Practice sets: which skills come back when, and saving how a question went."""

from __future__ import annotations

import datetime
import uuid
from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import connection
from django.test import SimpleTestCase, TestCase, override_settings
from django.test.utils import CaptureQueriesContext
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from wagtail.models import Page, PageViewRestriction

from apps.api.services import tutor
from apps.api.services.practice import Answer, due_date
from apps.api.tests.test_code_execution_endpoints import frozen_ratelimit_clock
from apps.blog.models import (
    CourseChapter,
    CoursePage,
    CourseSkill,
    LessonPage,
    SkillLevel,
    WagtailLessonProgress,
)
from apps.learning.models import FirstAnswer, PracticeAnswer, PracticeQuestion

User = get_user_model()

SET_URL = "/api/v1/learning/practice/"
ANSWER_URL = "/api/v1/learning/practice/answers/"


class DueDateTests(SimpleTestCase):
    """Each case is (day, good) answers from 1 June, and the day the skill comes back."""

    def test_when_a_skill_comes_back(self) -> None:
        cases: list[tuple[str, list[tuple[int, bool]], int]] = [
            ("a miss comes back the same day", [(1, False)], 1),
            ("right once", [(1, True)], 2),
            ("many right in one lesson count once", [(1, True)] * 6, 2),
            ("right on two days", [(1, True), (2, True)], 5),
            ("right on three days", [(1, True), (2, True), (5, True)], 12),
            ("right on four days", [(1, True), (2, True), (5, True), (12, True)], 33),
            ("never more than 21 days", [(d, True) for d in (1, 2, 5, 7, 9)], 30),
            ("a miss starts again", [(1, True), (2, True), (5, False)], 5),
            ("right after a miss that day", [(1, True), (2, False), (2, True)], 3),
        ]
        first = datetime.datetime(2026, 6, 1, 12, tzinfo=datetime.UTC)
        for name, answers, day in cases:
            with self.subTest(name):
                due = due_date(
                    Answer(first + datetime.timedelta(days=d - 1), good) for d, good in answers
                )
                self.assertEqual((due - first.date()).days + 1, day)


class PracticeCase(TestCase):
    """A course with three skills, a lesson for each, and four pool questions a skill."""

    SKILLS = ("tags", "links", "lists")

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.root = Page.objects.filter(depth=1).first() or Page.add_root(title="R", slug="root")
        self.level = SkillLevel.objects.create(name="Beginner", slug="practice", order=1)
        self.learner = User.objects.create_user("learner", "learner@example.com", "testpass123")
        self.course = self.add_course("html", self.SKILLS)
        self.lessons = {
            skill: self.add_lesson(self.course, skill, number)
            for number, skill in enumerate(self.SKILLS, start=1)
        }
        self.client = APIClient()
        self.client.force_authenticate(self.learner)

    def add_course(self, slug: str, skills: tuple[str, ...]) -> CoursePage:
        course: CoursePage = self.root.add_child(
            instance=CoursePage(
                title=slug,
                slug=slug,
                course_code=slug,
                short_description="s",
                detailed_description="d",
                difficulty_level="beginner",
                estimated_duration=1,
                is_free=True,
                instructor=self.learner,
                skill_level=self.level,
                live=True,
            )
        )
        chapter = CourseChapter.objects.create(page=course, title="One")
        for number, skill in enumerate(skills):
            CourseSkill.objects.create(chapter=chapter, slug=skill, name=skill.title())
            for turn in range(4):
                PracticeQuestion.objects.create(
                    course=course,
                    key=f"{skill}-{turn}",
                    skill=skill,
                    card_type="quiz",
                    value={
                        "question": f"{skill} {turn}",
                        "options": ["a", "b"],
                        "correct_answer": 0,
                        "explanation": "<p>Because.</p>",
                        "skill": skill,
                    },
                    position=number * 4 + turn,
                )
        return course

    def add_lesson(self, course: CoursePage, skill: str, number: int = 1) -> LessonPage:
        card = {"question": "?", "options": ["a", "b"], "correct_answer": 0, "skill": skill}
        lesson: LessonPage = course.add_child(
            instance=LessonPage(
                title=skill,
                slug=skill,
                lesson_number=number,
                estimated_duration="5 minutes",
                intro="<p>Intro</p>",
                content=[
                    {"id": "t", "type": "text", "value": "<p>Read.</p>"},
                    {"id": "q", "type": "quiz", "value": card},
                ],
                live=True,
            )
        )
        return lesson

    def finish(self, *skills: str) -> None:
        for skill in skills:
            WagtailLessonProgress.objects.create(user=self.learner, lesson=self.lessons[skill])

    def in_lesson(
        self, skill: str, days_ago: int, correct: bool = True, helped: bool = False
    ) -> None:
        row = FirstAnswer.objects.create(
            user=self.learner,
            course=self.course,
            card_key=uuid.uuid4().hex,
            skill=skill,
            correct=correct,
            helped=helped,
        )
        self.back_date(row, days_ago)

    def in_practice(self, question: str, days_ago: int, correct: bool = True) -> None:
        asked = PracticeQuestion.objects.get(course=self.course, key=question)
        row = PracticeAnswer.objects.create(
            user=self.learner,
            question=asked,
            set_id=uuid.uuid4(),
            skill=asked.skill,
            correct=correct,
            helped=False,
        )
        self.back_date(row, days_ago)

    def back_date(self, row: Any, days_ago: int) -> None:
        at = timezone.now() - datetime.timedelta(days=days_ago)
        type(row).objects.filter(pk=row.pk).update(created_at=at)

    def asked(self, **params: Any) -> list[str]:
        response = self.client.get(SET_URL, params)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        return [card["value"]["question"] for card in response.json()["cards"]]


class PracticeSetTests(PracticeCase):
    def test_nothing_finished_is_nothing_to_practise(self) -> None:
        self.in_lesson("tags", 0, correct=False)
        body = self.client.get(SET_URL).json()
        self.assertEqual((body["skills"], body["cards"]), ([], []))

    def test_five_questions_two_a_skill_with_the_skills_mixed(self) -> None:
        self.finish(*self.SKILLS)
        self.in_lesson("tags", 1, correct=False)
        self.in_lesson("links", 3, correct=False)
        self.in_lesson("lists", 2, correct=False)
        self.assertEqual(self.asked(), ["links 0", "lists 0", "tags 0", "links 1", "lists 1"])

    def test_a_skill_that_is_not_due_is_left_out(self) -> None:
        self.finish("tags", "links")
        self.in_lesson("tags", 0)
        self.in_lesson("links", 1)
        self.assertEqual(self.asked(), ["links 0", "links 1"])

    def test_right_with_help_is_due_today(self) -> None:
        self.finish("tags")
        self.in_lesson("tags", 0, helped=True)
        self.assertEqual(self.asked(), ["tags 0", "tags 1"])

    def test_the_weaker_skill_comes_first_on_the_same_day(self) -> None:
        self.finish("tags", "links")
        for skill, results in (("links", [False] * 3), ("tags", [True, True, False])):
            for correct in results:
                self.in_lesson(skill, 1, correct=correct)
        self.assertEqual(self.asked()[0], "links 0")

    def test_a_skill_learnt_before_answers_were_saved_comes_last(self) -> None:
        self.finish("tags", "links")
        self.in_lesson("links", 0, correct=False)
        self.assertEqual(self.asked(), ["links 0", "tags 0", "links 1", "tags 1"])

    def test_unseen_questions_come_first_then_the_one_seen_longest_ago(self) -> None:
        self.finish("tags")
        self.in_practice("tags-0", 9)
        self.in_practice("tags-1", 30)
        self.in_practice("tags-1", 5)
        self.in_practice("tags-2", 7, correct=False)
        self.assertEqual(self.asked(), ["tags 3", "tags 0"])

    def test_practice_moves_a_skill_on(self) -> None:
        self.finish("tags")
        self.in_lesson("tags", 1, correct=False)
        set_id = self.client.get(SET_URL).json()["set_id"]
        question = PracticeQuestion.objects.get(key="tags-0")
        self.client.post(
            ANSWER_URL, {"set_id": set_id, "question": question.pk, "correct": True}, format="json"
        )
        self.assertEqual(self.asked(), [])

    def test_retired_questions_are_not_asked(self) -> None:
        self.finish("tags")
        PracticeQuestion.objects.exclude(key="tags-3").update(retired=True)
        self.assertEqual(self.asked(), ["tags 3"])

    def test_closed_lessons_and_courses_are_left_out(self) -> None:
        self.finish("tags", "links")
        self.lessons["tags"].unpublish()
        self.assertEqual(self.asked(), ["links 0", "links 1"])
        PageViewRestriction.objects.create(page=self.course, restriction_type="login")
        self.assertEqual(self.asked(), [])

    def test_one_course_or_all(self) -> None:
        other = self.add_course("css", ("tags",))
        PracticeQuestion.objects.filter(course=other).update(value={"question": "css"})
        lesson = self.add_lesson(other, "tags")
        WagtailLessonProgress.objects.create(user=self.learner, lesson=lesson)
        self.finish("tags")
        self.in_lesson("tags", 0)  # the same slug in another course is another skill
        self.assertEqual(self.asked(), ["css", "css"])
        self.assertEqual(self.asked(course="html"), [])
        self.in_lesson("tags", 3, correct=False)
        self.finish("links")
        self.in_lesson("links", 3, correct=False)
        self.assertEqual(self.asked(), ["links 0", "links 1"])  # no mixing of courses
        self.assertEqual(self.asked(course="css"), ["css", "css"])
        self.assertEqual(self.asked(course="nowhere"), [])

    def test_another_learners_answers_do_not_count(self) -> None:
        self.finish("tags")
        self.in_lesson("tags", 0)
        FirstAnswer.objects.update(user=User.objects.create_user("other", "o@example.com", "x"))
        self.assertEqual(self.asked(), ["tags 0", "tags 1"])

    def test_the_reply_names_the_skills_and_reads_like_a_lesson(self) -> None:
        self.finish("tags")
        body = self.client.get(SET_URL).json()
        uuid.UUID(body["set_id"])
        self.assertEqual(body["skills"], [{"slug": "tags", "name": "Tags"}])
        self.assertEqual(
            body["course"],
            {"id": self.course.pk, "slug": "html", "title": "html", "is_free": True},
        )
        self.assertIsNone(self.client.get(SET_URL, {"course": "nowhere"}).json()["course"])
        lesson = self.client.get("/api/v1/learning/courses/html/lessons/tags/").json()
        card = body["cards"][0]
        self.assertEqual(card["id"], str(PracticeQuestion.objects.get(key="tags-0").pk))
        self.assertEqual((card["type"], card["skill"]), ("quiz", "tags"))
        self.assertEqual(card["value"].keys(), lesson["content"][1]["value"].keys())

    def test_more_lessons_and_answers_do_not_mean_more_queries(self) -> None:
        def count() -> int:
            with CaptureQueriesContext(connection) as queries:
                self.asked()
            return len(queries)

        self.finish("tags")
        self.asked()  # warm the site and content type caches
        few = count()
        self.finish("links", "lists")
        for skill in self.SKILLS:
            self.in_lesson(skill, 2, correct=False)
        self.assertEqual(count(), few)

    def test_signed_out_is_refused(self) -> None:
        for response in (APIClient().get(SET_URL), APIClient().post(ANSWER_URL, {})):
            self.assertIn(response.status_code, (401, 403))


class PracticeAnswerTests(PracticeCase):
    def setUp(self) -> None:
        super().setUp()
        self.question = PracticeQuestion.objects.get(key="tags-0")
        self.body = {"set_id": str(uuid.uuid4()), "question": self.question.pk, "correct": False}

    def post(self, **changes: Any) -> Any:
        return self.client.post(ANSWER_URL, {**self.body, **changes}, format="json")

    def test_saves_the_first_try_of_a_set(self) -> None:
        response = self.post(correct=True, helped=True)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.json(), {"saved": True})
        response = self.post(correct=True)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.json(), {"saved": False})
        row = PracticeAnswer.objects.get()
        self.assertEqual((row.user, row.question, row.skill), (self.learner, self.question, "tags"))
        self.assertEqual((row.correct, row.helped), (True, True))

    def test_the_question_can_be_asked_again_in_another_set(self) -> None:
        self.post()
        self.assertEqual(self.post(set_id=str(uuid.uuid4())).status_code, 201)
        self.assertEqual(PracticeAnswer.objects.count(), 2)

    def test_the_tutor_answers_on_a_practice_card(self) -> None:
        tutor_url = "/api/v1/tutor/"
        ask = {"page_id": self.course.pk, "card_key": str(self.question.pk), "message": "Help"}
        reply = self.client.post(tutor_url, ask, format="json")
        self.assertEqual(reply.status_code, status.HTTP_200_OK)
        self.assertEqual((reply.json()["mode"], reply.json()["card_points"]), ("scripted", None))

    def test_help_asked_for_after_the_try_does_not_count_against_it(self) -> None:
        ask = {"page_id": self.course.pk, "card_key": str(self.question.pk), "message": "Why?"}
        self.client.post("/api/v1/tutor/", ask, format="json")
        self.post(correct=True)  # a save that failed at first, sent again after the question
        self.assertFalse(PracticeAnswer.objects.get().helped)

    def test_the_ai_tutor_reads_the_question(self) -> None:
        self.assertIn("tags 0", tutor.card_context(self.course, str(self.question.pk)))

    def test_the_tutor_knows_only_the_courses_own_questions(self) -> None:
        other = self.add_course("css", ("boxes",))
        for key in ("", "x", "9" * 40, "²", str(other.practice_questions.first().pk)):
            with self.subTest(key), self.assertRaises(tutor.UnknownCard):
                tutor.card_context(self.course, key)

    def test_an_unknown_question_or_a_closed_course_is_404(self) -> None:
        self.assertEqual(self.post(question=999_999).status_code, 404)
        self.course.unpublish()
        self.assertEqual(self.post().status_code, 404)

    def test_a_bad_body_is_refused(self) -> None:
        for changes in ({"set_id": "x"}, {"question": "x"}, {"question": 2**70}, {"correct": None}):
            with self.subTest(changes):
                self.assertEqual(self.post(**changes).status_code, 400)

    @override_settings(RATELIMIT_ENABLE=True)
    def test_rate_limited(self) -> None:
        with frozen_ratelimit_clock():
            for _ in range(60):
                self.post()
            self.assertEqual(self.post().status_code, status.HTTP_429_TOO_MANY_REQUESTS)

    def test_goes_with_the_account(self) -> None:
        self.post()
        self.course.instructor = User.objects.create_user("author", "a@example.com", "x")
        self.course.save()
        self.learner.delete()
        self.assertFalse(PracticeAnswer.objects.exists())
