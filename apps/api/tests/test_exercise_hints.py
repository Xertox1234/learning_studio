"""
Hints on the `Exercise` model, and the progress record the submit endpoint
keeps.

A hint's text is sent only once the learner has failed its exercise
`unlock_after_attempts` times. Those failures are counted from `Submission`
rows, and a learner cannot write the counters on their progress record.
"""

from importlib import import_module
from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.apps import apps as django_apps
from django.db import IntegrityError, connection
from django.test import TestCase
from django.test.utils import CaptureQueriesContext
from django.urls import reverse
from rest_framework.test import APIClient

from apps.api.serializers import StudentProgressSerializer
from apps.api.tests.test_code_execution_endpoints import EXECUTOR, fake_executor
from apps.api.tests.test_exercise_submission_endpoint import (
    SUBMIT,
    make_exercise,
    run_result,
)
from apps.learning.exercise_models import ExerciseHint, StudentProgress, Submission

User = get_user_model()

SECRET = "use-the-plus-operator"


class ExerciseHintTests(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.executor = fake_executor()
        self.executor.execute_code.return_value = run_result(False, False)
        patcher = patch(EXECUTOR, return_value=self.executor)
        patcher.start()
        self.addCleanup(patcher.stop)

        self.exercise = make_exercise()
        self.hint = ExerciseHint.objects.create(
            exercise=self.exercise,
            title="Second hint",
            content=SECRET,
            order=2,
            unlock_after_attempts=2,
        )
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client: APIClient = APIClient()
        self.client.force_authenticate(self.learner)

    def hint_paths(self) -> tuple[str, ...]:
        return (
            "/api/v1/hints/",
            f"/api/v1/hints/{self.hint.pk}/",
            f"/api/v1/exercises/{self.exercise.pk}/hints/",
        )

    def submit(self) -> Any:
        return self.client.post(
            reverse(SUBMIT, args=[self.exercise.id]), {"code": "x = 1"}, format="json"
        )

    def read_hint(self) -> dict[str, Any]:
        data: dict[str, Any] = self.client.get(f"/api/v1/hints/{self.hint.pk}/").json()
        return data

    def assert_locked(self) -> None:
        for path in self.hint_paths():
            with self.subTest(path=path):
                response = self.client.get(path)
                self.assertEqual(response.status_code, 200)
                self.assertNotIn(SECRET, response.content.decode())
                self.assertIn("Second hint", response.content.decode())

    def test_locked_hint_sends_no_text(self) -> None:
        self.assert_locked()
        hint = self.read_hint()
        self.assertIsNone(hint["content"])
        self.assertFalse(hint["is_unlocked"])
        self.assertEqual(hint["unlock_after_attempts"], 2)
        self.assertEqual(hint["exercise"], self.exercise.pk)

    def test_hint_unlocks_after_enough_failed_submissions(self) -> None:
        self.assertEqual(self.submit().status_code, 200)
        self.assert_locked()

        self.assertEqual(self.submit().status_code, 200)
        for path in self.hint_paths():
            with self.subTest(path=path):
                self.assertIn(SECRET, self.client.get(path).content.decode())
        self.assertTrue(self.read_hint()["is_unlocked"])

    def test_passing_the_exercise_unlocks_its_hints(self) -> None:
        self.executor.execute_code.return_value = run_result(True, True)
        self.submit()
        self.assertEqual(self.read_hint()["content"], SECRET)

    def test_another_learners_failures_do_not_unlock(self) -> None:
        other = User.objects.create_user(
            username="other", email="other@example.com", password="testpass123"
        )
        for attempt in (1, 2):
            Submission.objects.create(
                exercise=self.exercise,
                user=other,
                code="x",
                status="failed",
                attempt_number=attempt,
            )
        self.assert_locked()

    def test_hint_needing_no_attempts_is_open_from_the_start(self) -> None:
        self.hint.unlock_after_attempts = 0
        self.hint.save()
        self.assertEqual(self.read_hint()["content"], SECRET)

    def test_writing_the_counter_does_not_unlock(self) -> None:
        progress = StudentProgress.objects.create(exercise=self.exercise, user=self.learner)
        response = self.client.patch(
            f"/api/v1/exercise-progress/{progress.pk}/",
            {"total_attempts": 99, "best_score": 100, "completed": True, "bookmarked": True},
            format="json",
        )
        self.assertEqual(response.status_code, 200)
        progress.refresh_from_db()
        self.assertEqual(
            (progress.total_attempts, progress.best_score, progress.completed), (0, 0, False)
        )
        self.assertTrue(progress.bookmarked)
        self.assert_locked()

    def test_progress_cannot_be_created_with_counters_or_moved(self) -> None:
        response = self.client.post(
            "/api/v1/exercise-progress/",
            {"exercise_id": self.exercise.pk, "total_attempts": 99, "completed": True},
            format="json",
        )
        self.assertEqual(response.status_code, 201)
        progress = StudentProgress.objects.get(user=self.learner)
        self.assertEqual((progress.total_attempts, progress.completed), (0, False))

        again = self.client.post(
            "/api/v1/exercise-progress/", {"exercise_id": self.exercise.pk}, format="json"
        )
        self.assertEqual(again.status_code, 400)
        missing = self.client.post(
            "/api/v1/exercise-progress/", {"exercise_id": 999999}, format="json"
        )
        self.assertEqual(missing.status_code, 400)

        elsewhere = make_exercise(slug="elsewhere")
        moved = self.client.patch(
            f"/api/v1/exercise-progress/{progress.pk}/",
            {"exercise_id": elsewhere.pk},
            format="json",
        )
        self.assertEqual(moved.status_code, 400)
        progress.refresh_from_db()
        self.assertEqual(progress.exercise, self.exercise)

    def test_a_create_that_loses_the_race_is_a_400(self) -> None:
        def insert_first(**kwargs: Any) -> None:
            StudentProgress.objects.create(exercise=self.exercise, user=self.learner)
            raise IntegrityError

        with patch("apps.api.serializers.StudentProgressSerializer.save", side_effect=insert_first):
            response = self.client.post(
                "/api/v1/exercise-progress/", {"exercise_id": self.exercise.pk}, format="json"
            )
        self.assertEqual(response.status_code, 400)

    def test_a_learner_cannot_delete_their_record(self) -> None:
        progress = StudentProgress.objects.create(exercise=self.exercise, user=self.learner)
        response = self.client.delete(f"/api/v1/exercise-progress/{progress.pk}/")
        self.assertEqual(response.status_code, 405)
        self.assertTrue(StudentProgress.objects.filter(pk=progress.pk).exists())

    def test_saving_notes_leaves_the_servers_fields_alone(self) -> None:
        progress = StudentProgress.objects.create(exercise=self.exercise, user=self.learner)
        before = StudentProgress.objects.get(pk=progress.pk).last_attempt_at
        # An attempt recorded after the request loaded its copy of the row.
        real_update = StudentProgressSerializer.update

        def update_after_attempt(serializer: Any, instance: Any, data: Any) -> Any:
            StudentProgress.objects.filter(pk=instance.pk).update(total_attempts=3, completed=True)
            return real_update(serializer, instance, data)

        with patch.object(StudentProgressSerializer, "update", update_after_attempt):
            response = self.client.put(
                f"/api/v1/exercise-progress/{progress.pk}/",
                {"personal_notes": "mine", "bookmarked": True},
                format="json",
            )
        self.assertEqual(response.status_code, 200)
        progress.refresh_from_db()
        self.assertEqual((progress.personal_notes, progress.bookmarked), ("mine", True))
        self.assertEqual((progress.total_attempts, progress.completed), (3, True))
        self.assertEqual(progress.last_attempt_at, before)

    def test_staff_read_every_hint(self) -> None:
        staff = User.objects.create_user(
            username="staff", email="staff@example.com", password="testpass123", is_staff=True
        )
        self.client.force_authenticate(staff)
        self.assertEqual(self.read_hint()["content"], SECRET)

    def test_hints_of_an_unpublished_exercise_are_not_served(self) -> None:
        draft = make_exercise(slug="draft", is_published=False)
        hidden = ExerciseHint.objects.create(
            exercise=draft, title="Draft hint", content="draft", unlock_after_attempts=0
        )
        self.assertNotIn("Draft hint", self.client.get("/api/v1/hints/").content.decode())
        self.assertEqual(self.client.get(f"/api/v1/hints/{hidden.pk}/").status_code, 404)
        self.assertEqual(self.client.get(f"/api/v1/exercises/{draft.pk}/hints/").status_code, 404)

    def test_visitor_gets_no_hints(self) -> None:
        for path in self.hint_paths():
            with self.subTest(path=path):
                self.assertEqual(APIClient().get(path).status_code, 401)

    def test_failed_attempts_are_counted_in_one_query(self) -> None:
        for order in (3, 4, 5):
            ExerciseHint.objects.create(
                exercise=self.exercise, title=f"Hint {order}", content="c", order=order
            )
        with CaptureQueriesContext(connection) as captured:
            self.assertEqual(self.client.get("/api/v1/hints/").status_code, 200)
        self.assertEqual(sum("learning_submission" in query["sql"] for query in captured), 1)


class SubmissionProgressTests(TestCase):
    """The submit endpoint keeps the learner's progress record."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.executor = fake_executor()
        patcher = patch(EXECUTOR, return_value=self.executor)
        patcher.start()
        self.addCleanup(patcher.stop)
        self.exercise = make_exercise()
        self.learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        self.client: APIClient = APIClient()
        self.client.force_authenticate(self.learner)

    def submit(self, *passed: bool, code: str = "x = 1") -> Any:
        self.executor.execute_code.return_value = run_result(*passed)
        return self.client.post(
            reverse(SUBMIT, args=[self.exercise.id]), {"code": code}, format="json"
        )

    def progress(self) -> StudentProgress:
        return StudentProgress.objects.get(user=self.learner, exercise=self.exercise)

    def test_each_saved_submission_counts_as_an_attempt(self) -> None:
        self.submit(False, False)
        first = self.progress()
        self.assertEqual((first.total_attempts, first.started, first.completed), (1, True, False))
        self.assertIsNotNone(first.started_at)
        self.assertIsNone(first.completed_at)

        self.submit(True, False)
        self.submit(True, True)
        done = self.progress()
        self.assertEqual((done.total_attempts, done.best_score, done.completed), (3, 100, True))
        self.assertEqual(done.started_at, first.started_at)
        self.assertIsNotNone(done.completed_at)
        self.assertGreater(done.last_attempt_at, first.last_attempt_at)

    def test_a_later_failure_keeps_the_best_score_and_completion(self) -> None:
        self.submit(True, True)
        completed_at = self.progress().completed_at
        self.submit(False, False)
        progress = self.progress()
        self.assertEqual((progress.total_attempts, progress.best_score), (2, 100))
        self.assertTrue(progress.completed)
        self.assertEqual(progress.completed_at, completed_at)

    def test_a_refused_submission_is_not_an_attempt(self) -> None:
        self.assertEqual(self.submit(True, True, code="   ").status_code, 400)
        self.assertFalse(StudentProgress.objects.exists())

    def test_a_progress_failure_does_not_lose_the_result(self) -> None:
        with patch.object(StudentProgress.objects, "get_or_create", side_effect=RuntimeError):
            response = self.submit(True, True)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Submission.objects.count(), 1)


class RebuildProgressMigrationTests(TestCase):
    """Migration 0006 starts every progress row from the submissions that exist."""

    def test_rows_are_rebuilt_from_submissions(self) -> None:
        rebuild = import_module("apps.learning.migrations.0006_rebuild_student_progress").rebuild
        exercise = make_exercise()
        other = make_exercise(slug="other")
        learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        for attempt, (state, score) in enumerate(
            [("failed", 50), ("passed", 100), ("pending", 0)], start=1
        ):
            Submission.objects.create(
                exercise=exercise,
                user=learner,
                code="x",
                status=state,
                score=score,
                attempt_number=attempt,
            )
        # Written by a client, with no submission behind it.
        StudentProgress.objects.create(
            exercise=other,
            user=learner,
            total_attempts=99,
            best_score=100,
            completed=True,
            bookmarked=True,
        )

        rebuild(django_apps, None)

        made = StudentProgress.objects.get(user=learner, exercise=exercise)
        self.assertEqual(
            (made.started, made.total_attempts, made.best_score, made.completed),
            (True, 2, 100, True),
        )
        self.assertIsNotNone(made.completed_at)
        reset = StudentProgress.objects.get(user=learner, exercise=other)
        self.assertEqual((reset.total_attempts, reset.best_score, reset.completed), (0, 0, False))
        self.assertTrue(reset.bookmarked)
