"""Remembering the card a learner reached in a lesson, and moving a guest's to their account."""

from __future__ import annotations

from typing import Any
from unittest import mock

from django.contrib.auth import get_user_model
from django.db import connection
from django.db.models.query import QuerySet
from django.test.utils import CaptureQueriesContext

from apps.api.tests.test_lesson_progress import LessonFixtures
from apps.blog.models import LessonPage, WagtailLessonPosition, WagtailLessonProgress

User = get_user_model()

IMPORT = "/api/v1/learning/lesson-positions/import/"


class LessonPositionCase(LessonFixtures):
    """The courses and lessons of the lesson-progress tests, and the position route."""

    def url(self, lesson: str, course: str = "python-basics") -> str:
        return f"/api/v1/learning/courses/{course}/lessons/{lesson}/position/"

    def put(self, lesson: str, index: int, key: str = "", course: str = "python-basics") -> Any:
        return self.client.put(
            self.url(lesson, course), {"card_index": index, "card_key": key}, format="json"
        )

    def lesson(self, slug: str) -> LessonPage:
        page: LessonPage = LessonPage.objects.get(slug=slug)
        return page


class LessonPositionTests(LessonPositionCase):

    def test_no_position_yet(self) -> None:
        self.as_learner()
        response = self.client.get(self.url("first"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"card_index": None, "card_key": None})

    def test_put_then_get(self) -> None:
        self.as_learner()
        self.assertEqual(self.put("first", 3, "block-3").status_code, 200)
        response = self.client.get(self.url("first"))
        self.assertEqual(response.json(), {"card_index": 3, "card_key": "block-3"})

    def test_put_replaces_the_earlier_position(self) -> None:
        self.as_learner()
        self.put("first", 4, "block-4")
        self.put("first", 1, "block-1")  # the lesson changed and they started over
        self.assertEqual(WagtailLessonPosition.objects.filter(user=self.learner).count(), 1)
        self.assertEqual(self.client.get(self.url("first")).json()["card_index"], 1)

    def test_positions_are_per_lesson(self) -> None:
        self.as_learner()
        self.put("first", 2)
        self.put("second", 5)
        self.assertEqual(self.client.get(self.url("first")).json()["card_index"], 2)
        self.assertEqual(self.client.get(self.url("second")).json()["card_index"], 5)

    def test_bad_bodies_are_refused(self) -> None:
        self.as_learner()
        for body in (
            {"card_index": -1},
            {"card_index": WagtailLessonPosition.MAX_CARD_INDEX + 1},
            {"card_index": "three"},
            {},
            {"card_index": 1, "card_key": "x" * 65},
        ):
            with self.subTest(body=body):
                response = self.client.put(self.url("first"), body, format="json")
                self.assertEqual(response.status_code, 400)
        self.assertFalse(WagtailLessonPosition.objects.exists())

    def test_draft_lesson_and_wrong_course_are_404(self) -> None:
        self.as_learner()
        self.assertEqual(self.put("draft", 1).status_code, 404)
        self.assertEqual(self.put("elsewhere", 1).status_code, 404)  # not in python-basics
        self.assertEqual(self.client.get(self.url("draft")).status_code, 404)

    def test_delete_forgets_only_this_lesson(self) -> None:
        self.as_learner()
        self.put("first", 3)
        self.put("second", 2)
        self.assertEqual(self.client.delete(self.url("first")).status_code, 204)
        self.assertEqual(self.client.delete(self.url("first")).status_code, 204)  # nothing left
        self.assertEqual(self.client.get(self.url("first")).json()["card_index"], None)
        self.assertEqual(self.client.get(self.url("second")).json()["card_index"], 2)

    def test_finishing_the_lesson_forgets_the_position(self) -> None:
        self.as_learner()
        self.put("first", 3)
        self.put("second", 2)
        self.assertEqual(self.complete("first").status_code, 201)
        self.assertEqual(self.client.get(self.url("first")).json()["card_index"], None)
        self.assertEqual(self.client.get(self.url("second")).json()["card_index"], 2)


class ImportLessonPositionsTests(LessonPositionCase):

    def send(self, *positions: tuple[int, int, str]) -> Any:
        body = {
            "positions": [{"lesson": p[0], "card_index": p[1], "card_key": p[2]} for p in positions]
        }
        return self.client.post(IMPORT, body, format="json")

    def saved(self) -> dict[int, tuple[int, str]]:
        return {
            row.lesson_id: (row.card_index, row.card_key)
            for row in WagtailLessonPosition.objects.filter(user=self.learner)
        }

    def test_moves_new_positions(self) -> None:
        self.as_learner()
        first, second = self.lesson("first").pk, self.lesson("second").pk
        response = self.send((first, 2, "a"), (second, 4, "b"))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"moved": sorted([first, second])})
        self.assertEqual(self.saved(), {first: (2, "a"), second: (4, "b")})

    def test_further_along_wins(self) -> None:
        self.as_learner()
        first, second = self.lesson("first").pk, self.lesson("second").pk
        self.put("first", 5, "account")
        self.put("second", 1, "account")
        response = self.send((first, 3, "guest"), (second, 4, "guest"))
        self.assertEqual(response.json(), {"moved": [second]})
        self.assertEqual(self.saved(), {first: (5, "account"), second: (4, "guest")})

    def test_equal_position_keeps_the_account_one(self) -> None:
        self.as_learner()
        self.put("first", 3, "account")
        self.send((self.lesson("first").pk, 3, "guest"))
        self.assertEqual(self.saved()[self.lesson("first").pk], (3, "account"))

    def test_skips_finished_draft_and_unknown_lessons(self) -> None:
        self.as_learner()
        self.complete("first")
        response = self.send(
            (self.lesson("first").pk, 3, ""),
            (self.lesson("draft").pk, 3, ""),
            (999999, 3, ""),
            (self.course.pk, 3, ""),  # a page, but not a lesson
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json(), {"moved": []})
        self.assertEqual(self.saved(), {})

    def test_skips_lessons_of_an_unpublished_course(self) -> None:
        self.as_learner()
        self.course.unpublish()
        response = self.send((self.lesson("first").pk, 3, ""))
        self.assertEqual(response.json(), {"moved": []})
        self.assertEqual(self.saved(), {})

    def test_never_sets_back_a_position_saved_after_it_was_read(self) -> None:
        """The further-along check is in the UPDATE, not only in the earlier read."""
        self.as_learner()
        first = self.lesson("first").pk
        self.put("first", 1, "old")
        original = QuerySet.values_list

        # A PUT lands between the import reading the positions and writing them.
        def read_then_race(qs: Any, *fields: Any, **kwargs: Any) -> Any:
            result = original(qs, *fields, **kwargs)
            if qs.model is WagtailLessonPosition and fields == ("lesson_id", "card_index"):
                rows = list(result)
                WagtailLessonPosition.objects.filter(lesson_id=first).update(
                    card_index=7, card_key="new"
                )
                return rows
            return result

        with mock.patch.object(QuerySet, "values_list", read_then_race):
            self.send((first, 4, "guest"))
        self.assertEqual(self.saved(), {first: (7, "new")})

    def test_a_lesson_sent_twice_keeps_the_furthest(self) -> None:
        self.as_learner()
        first = self.lesson("first").pk
        self.assertEqual(
            self.send((first, 2, "a"), (first, 6, "b"), (first, 4, "c")).status_code, 200
        )
        self.assertEqual(self.saved(), {first: (6, "b")})

    def test_bad_bodies_are_refused(self) -> None:
        self.as_learner()
        first = self.lesson("first").pk
        too_many = [{"lesson": first, "card_index": 1}] * 201
        for body in (
            {},
            {"positions": "nope"},
            {"positions": [{"lesson": first, "card_index": -1}]},
            {"positions": [{"lesson": 0, "card_index": 1}]},
            {"positions": too_many},
        ):
            with self.subTest(body=str(body)[:60]):
                self.assertEqual(self.client.post(IMPORT, body, format="json").status_code, 400)
        self.assertEqual(self.saved(), {})

    def test_query_count_does_not_grow_with_the_positions(self) -> None:
        self.as_learner()
        ids = [self.lesson(slug).pk for slug in ("first", "second", "third")]

        def queries(positions: list[int]) -> int:
            WagtailLessonPosition.objects.all().delete()
            with CaptureQueriesContext(connection) as ctx:
                self.send(*((pk, 1, "") for pk in positions))
            return len(ctx.captured_queries)

        self.assertEqual(queries(ids[:1]), queries(ids))
        self.assertLessEqual(queries(ids), 10)

    def test_only_the_signed_in_learner_gets_rows(self) -> None:
        other = User.objects.create_user(username="other", email="o@example.com", password="x")
        self.as_learner(other)
        self.send((self.lesson("first").pk, 2, ""))
        self.assertEqual(self.saved(), {})
        self.assertEqual(WagtailLessonPosition.objects.get().user, other)
        self.assertFalse(WagtailLessonProgress.objects.exists())
