"""
Request-level tests for `v1/exercises/<id>/submit/` (`submit_exercise_code`),
which runs a learner's code against an exercise's test cases and saves a
`Submission` row.

The executor is always mocked: with a Docker daemon running, an unpatched
call starts a real container.
"""

from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, override_settings
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.api.tests.test_code_execution_endpoints import (
    EXECUTOR,
    REFUSED,
    fake_executor,
    frozen_ratelimit_clock,
)
from apps.learning.exercise_models import (
    Exercise,
    ExerciseType,
    ProgrammingLanguage,
    Submission,
)
from apps.learning.exercise_models import TestCase as ExerciseTestCase
from apps.learning.models import Category, Course, Lesson

User = get_user_model()

SUBMIT = 'api:submit-exercise-code'


def make_exercise(slug: str = 'add-two', is_published: bool = True) -> Exercise:
    """A function exercise with two test cases, under its own course and lesson."""
    instructor = User.objects.create_user(
        username=f'teacher-{slug}', email=f'{slug}@example.com', password='testpass123'
    )
    category = Category.objects.create(name=f'Basics {slug}', slug=f'basics-{slug}')
    course = Course.objects.create(
        title='Course',
        slug=f'course-{slug}',
        description='A course',
        short_description='A course',
        learning_objectives='Functions',
        category=category,
        instructor=instructor,
        estimated_duration=1,
        is_published=True,
    )
    lesson = Lesson.objects.create(
        title='Lesson',
        slug=f'lesson-{slug}',
        description='A lesson',
        content='Text',
        course=course,
        estimated_duration=10,
        is_published=True,
    )
    exercise_type, _ = ExerciseType.objects.get_or_create(
        name='function', defaults={'description': 'Write a function'}
    )
    language, _ = ProgrammingLanguage.objects.get_or_create(
        slug='python', defaults={'name': 'Python', 'file_extension': '.py'}
    )
    exercise = Exercise.objects.create(
        title='Add two',
        slug=slug,
        description='Add two numbers',
        instructions='Write add(a, b)',
        lesson=lesson,
        exercise_type=exercise_type,
        programming_language=language,
        solution_code='def add(a, b):\n    return a + b\n',
        estimated_time=5,
        is_published=is_published,
    )
    ExerciseTestCase.objects.create(
        exercise=exercise, name='small', input_data='add(1, 2)', expected_output='3', order=1
    )
    ExerciseTestCase.objects.create(
        exercise=exercise, name='large', input_data='add(40, 2)', expected_output='42', order=2
    )
    return exercise


def passing_executor() -> Any:
    """An executor that reports both test cases as passed."""
    executor = fake_executor()
    executor.execute_code.return_value = {
        'success': True,
        'output': '3\n42\n',
        'error': '',
        'execution_time': 0.02,
        'test_results': [
            {'name': 'small', 'passed': True},
            {'name': 'large', 'passed': True},
        ],
    }
    return executor


@override_settings(RATELIMIT_ENABLE=True)
class ExerciseSubmissionEndpointTests(TestCase):
    """Login, validation, saved rows and the rate limit."""

    def setUp(self) -> None:
        # Rate-limit counters live in the cache.
        cache.clear()
        self.addCleanup(cache.clear)
        self.executor = passing_executor()
        patcher = patch(EXECUTOR, return_value=self.executor)
        self.get_executor = patcher.start()
        self.addCleanup(patcher.stop)
        self.exercise = make_exercise()
        self.user = User.objects.create_user(
            username='learner', email='learner@example.com', password='testpass123'
        )
        self.client = APIClient()
        self.client.force_authenticate(user=self.user)

    def url(self, exercise: Exercise | None = None) -> str:
        return reverse(SUBMIT, args=[(exercise or self.exercise).id])

    def submit(self, code: Any, exercise: Exercise | None = None) -> Any:
        return self.client.post(self.url(exercise), {'code': code}, format='json')

    def assert_nothing_ran_or_saved(self) -> None:
        self.get_executor.assert_not_called()
        self.assertEqual(Submission.objects.count(), 0)

    def test_anonymous_request_is_refused(self) -> None:
        response = APIClient().post(self.url(), {'code': 'x = 1'}, format='json')
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assert_nothing_ran_or_saved()

    def test_submission_runs_the_exercise_test_cases(self) -> None:
        response = self.submit('def add(a, b):\n    return a + b\n')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        kwargs = self.executor.execute_code.call_args.kwargs
        self.assertEqual([case['name'] for case in kwargs['test_cases']], ['small', 'large'])
        self.assertEqual(kwargs['test_cases'][0]['expected_output'], '3')
        # A learner's submission must not be answered from the result cache.
        self.assertFalse(kwargs['use_cache'])

    def test_submission_is_saved_for_the_user(self) -> None:
        code = 'def add(a, b):\n    return a + b\n'
        response = self.submit(code)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        submission = Submission.objects.get()
        self.assertEqual(submission.user, self.user)
        self.assertEqual(submission.exercise, self.exercise)
        self.assertEqual(submission.code, code)
        self.assertEqual(submission.score, 100)
        self.assertEqual(submission.status, 'passed')
        self.assertEqual((submission.passed_tests, submission.total_tests), (2, 2))
        self.assertEqual(response.data['submission_id'], str(submission.submission_id))

    def test_attempt_number_counts_up_per_user(self) -> None:
        self.assertEqual(self.submit('x = 1').data['attempt_number'], 1)
        self.assertEqual(self.submit('x = 2').data['attempt_number'], 2)
        other = User.objects.create_user(
            username='other', email='other@example.com', password='testpass123'
        )
        client = APIClient()
        client.force_authenticate(user=other)
        response = client.post(self.url(), {'code': 'x = 3'}, format='json')
        self.assertEqual(response.data['attempt_number'], 1)

    def test_failed_run_is_saved_as_an_error(self) -> None:
        self.executor.execute_code.return_value = {
            'success': False,
            'error': 'NameError: name "ad" is not defined',
            'test_results': [],
        }
        response = self.submit('ad(1, 2)')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(Submission.objects.get().status, 'error')

    def test_timed_out_run_is_saved_as_a_timeout(self) -> None:
        self.executor.execute_code.return_value = {
            'success': False,
            'error': 'Execution timeout after 30 seconds',
            'test_results': [],
        }
        self.submit('while True: pass')
        self.assertEqual(Submission.objects.get().status, 'timeout')

    def test_partly_passing_run_is_saved_as_failed(self) -> None:
        self.executor.execute_code.return_value = {
            'success': True,
            'output': '3\n41\n',
            'test_results': [
                {'name': 'small', 'passed': True},
                {'name': 'large', 'passed': False},
            ],
        }
        self.submit('def add(a, b):\n    return a + b - (a > 9)\n')
        submission = Submission.objects.get()
        self.assertEqual(submission.status, 'failed')
        self.assertEqual((submission.passed_tests, submission.total_tests), (1, 2))

    def test_code_at_the_length_limit_runs(self) -> None:
        self.assertEqual(self.submit('x' * 10000).status_code, status.HTTP_200_OK)

    def test_code_over_the_length_limit_is_rejected(self) -> None:
        response = self.submit('x' * 10001)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assert_nothing_ran_or_saved()

    def test_blank_code_is_rejected(self) -> None:
        for code in ('', '   \n'):
            with self.subTest(code=code):
                response = self.submit(code)
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assert_nothing_ran_or_saved()

    def test_code_that_is_not_a_string_is_rejected(self) -> None:
        response = self.submit(['x = 1'])
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assert_nothing_ran_or_saved()

    def test_unpublished_exercise_is_not_found(self) -> None:
        draft = make_exercise(slug='draft', is_published=False)
        response = self.submit('x = 1', exercise=draft)
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assert_nothing_ran_or_saved()

    def test_missing_exercise_is_not_found(self) -> None:
        response = self.client.post(
            reverse(SUBMIT, args=[self.exercise.id + 1000]), {'code': 'x = 1'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)
        self.assert_nothing_ran_or_saved()

    def test_twenty_first_request_in_a_minute_is_refused(self) -> None:
        # Saving a Submission invalidates API caches by key pattern. The test
        # cache (local memory) cannot delete by pattern, so the code clears
        # the whole cache instead, rate-limit counters included. Redis, which
        # production uses, deletes only the matching keys; switch the
        # invalidation off here so the test sees what production does.
        with frozen_ratelimit_clock(), patch('apps.api.cache.strategies.invalidate_cache'):
            for _ in range(20):
                self.assertEqual(self.submit('x = 1').status_code, status.HTTP_200_OK)
            response = self.submit('x = 1')
        self.assertIn(response.status_code, REFUSED)
        self.assertEqual(self.executor.execute_code.call_count, 20)
        self.assertEqual(Submission.objects.count(), 20)


@override_settings(RATELIMIT_ENABLE=True)
class ExerciseSubmissionCsrfTests(TestCase):
    """CSRF for a request logged in by the session cookie."""

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        patcher = patch(EXECUTOR, return_value=passing_executor())
        self.get_executor = patcher.start()
        self.addCleanup(patcher.stop)
        self.exercise = make_exercise()
        self.user = User.objects.create_user(
            username='learner', email='learner@example.com', password='testpass123'
        )
        self.client = APIClient(enforce_csrf_checks=True)

    def test_session_login_without_csrf_token_is_refused(self) -> None:
        self.client.force_login(self.user)
        response = self.client.post(
            reverse(SUBMIT, args=[self.exercise.id]), {'code': 'x = 1'}, format='json'
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        # A rate-limited request is 403 as well, so check the reason.
        self.assertIn('CSRF', str(response.data.get('detail', '')))
        self.get_executor.assert_not_called()
        self.assertEqual(Submission.objects.count(), 0)
