"""
Request-level tests for `v1/exercises/<id>/submit/` (`submit_exercise_code`),
which runs a learner's code against an exercise's test cases and saves a
`Submission` row.

The executor is always mocked: with a Docker daemon running, an unpatched
call starts a real container. The mocked results copy the shape that
`docker/python-executor/execute_code.py` returns (`stdout`, `stderr`,
`test_name`, `error_type`), because the view depends on those key names.
"""

from typing import Any
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.db import IntegrityError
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
        exercise=exercise, name='large', input_data='add(40, 2)', expected_output='42',
        order=2, is_hidden=True,
    )
    return exercise


def run_result(*passed: bool, stdout: str = 'hello\n', stderr: str = '') -> dict[str, Any]:
    """What the executor returns for a run that finished, one flag per test case."""
    expected = ['3', '42']
    return {
        'success': True,
        'stdout': stdout,
        'stderr': stderr,
        'execution_time': 0.02,
        'memory_used': 20480,
        'test_results': [
            {
                'test_number': number + 1,
                'passed': ok,
                'expected_output': expected[number],
                'actual_output': expected[number] if ok else '0',
                'test_name': ('small', 'large')[number],
            }
            for number, ok in enumerate(passed)
        ],
    }


def passing_executor() -> Any:
    """An executor that reports both test cases as passed."""
    executor = fake_executor()
    executor.execute_code.return_value = run_result(True, True)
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
        self.assertEqual(submission.output, 'hello\n')
        self.assertEqual(submission.memory_used, 20.0)
        self.assertEqual(response.data['submission_id'], str(submission.submission_id))

    def test_hidden_test_case_answers_are_not_sent_back(self) -> None:
        response = self.submit('def add(a, b):\n    return 0\n')
        shown, hidden = response.data['test_results']
        self.assertEqual(shown['expected_output'], '3')
        self.assertEqual(
            hidden, {'test_number': 2, 'test_name': 'large', 'passed': True, 'hidden': True}
        )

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
            'error': 'Execution Error: invalid syntax',
            'error_type': 'execution',
        }
        response = self.submit('ad(1, 2)')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(Submission.objects.get().status, 'error')

    def test_timed_out_run_is_saved_as_a_timeout(self) -> None:
        self.executor.execute_code.return_value = {
            'success': False,
            'error': 'Code execution timed out',
            'error_type': 'timeout',
        }
        self.submit('while True: pass')
        self.assertEqual(Submission.objects.get().status, 'timeout')

    def test_one_of_two_passing_is_saved_as_failed(self) -> None:
        self.executor.execute_code.return_value = run_result(True, False)
        response = self.submit('def add(a, b):\n    return 3\n')
        submission = Submission.objects.get()
        self.assertEqual(submission.status, 'failed')
        self.assertEqual((submission.passed_tests, submission.total_tests), (1, 2))
        # The response and the saved row must agree.
        self.assertFalse(response.data['is_correct'])
        self.assertFalse(submission.is_successful())

    def test_response_and_saved_row_agree_on_a_pass(self) -> None:
        response = self.submit('def add(a, b):\n    return a + b\n')
        submission = Submission.objects.get()
        self.assertTrue(response.data['is_correct'])
        self.assertTrue(submission.is_successful())

    def test_exercise_without_test_cases_passes_on_a_clean_run(self) -> None:
        self.exercise.test_cases.all().delete()
        self.executor.execute_code.return_value = run_result()
        self.submit('print("hello")')
        submission = Submission.objects.get()
        self.assertEqual((submission.status, submission.score), ('passed', 100))

    def test_exercise_without_test_cases_fails_when_the_code_raises(self) -> None:
        self.exercise.test_cases.all().delete()
        # The executor reports success=True here, with the traceback in stderr.
        self.executor.execute_code.return_value = run_result(
            stdout='',
            stderr='Error: division by zero\nTraceback (most recent call last):\n  ...\n',
        )
        self.submit('1 / 0')
        submission = Submission.objects.get()
        self.assertEqual((submission.status, submission.score), ('failed', 0))
        self.assertIn('division by zero', submission.error_message)

    def test_exercise_without_test_cases_passes_despite_a_warning(self) -> None:
        self.exercise.test_cases.all().delete()
        self.executor.execute_code.return_value = run_result(
            stderr='<string>:1: SyntaxWarning: invalid escape sequence\n'
        )
        self.submit('pattern = "\\d+"')
        self.assertEqual(Submission.objects.get().status, 'passed')

    def test_out_of_memory_run_is_saved_as_memory_exceeded(self) -> None:
        self.executor.execute_code.return_value = {
            'success': False,
            'error': 'Memory limit exceeded',
            'error_type': 'memory',
        }
        self.submit('x = [0] * 10**12')
        self.assertEqual(Submission.objects.get().status, 'memory_exceeded')

    def test_executor_system_failure_is_a_503_and_saves_nothing(self) -> None:
        self.executor.execute_code.return_value = {
            'success': False,
            'error': 'Invalid output from executor',
            'error_type': 'system',
            'raw_output': '{"expected_output": "42"}',
        }
        response = self.submit('x = 1')
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertNotIn('raw_output', response.data)
        self.assertEqual(Submission.objects.count(), 0)

    def test_internal_detail_is_not_sent_back(self) -> None:
        self.executor.execute_code.return_value = {
            'success': False,
            'error': 'Execution Error: boom',
            'error_type': 'execution',
            'traceback': 'Traceback ...',
            'raw_output': 'anything',
        }
        response = self.submit('x = 1')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertNotIn('traceback', response.data)
        self.assertNotIn('raw_output', response.data)

    def test_output_with_a_nul_character_is_saved(self) -> None:
        self.executor.execute_code.return_value = run_result(
            True, True, stdout='a\x00b\n' + 'x' * 20000
        )
        response = self.submit('print("a\\0b")')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        output = Submission.objects.get().output
        self.assertTrue(output.startswith('ab\n'))
        self.assertEqual(len(output), 10000)

    def test_docker_being_down_is_a_503(self) -> None:
        self.executor.execute_code.side_effect = RuntimeError('daemon not running')
        response = self.submit('x = 1')
        self.assertEqual(response.status_code, status.HTTP_503_SERVICE_UNAVAILABLE)
        self.assertEqual(Submission.objects.count(), 0)

    def test_attempt_number_clash_is_retried(self) -> None:
        # What a second request sees when another one saved the same attempt
        # number between its read and its insert.
        real_create = Submission.objects.create
        outcomes = [IntegrityError('duplicate attempt_number'), None]

        def create(**kwargs: Any) -> Submission:
            error = outcomes.pop(0)
            if error:
                raise error
            return real_create(**kwargs)

        with patch.object(Submission.objects, 'create', side_effect=create):
            response = self.submit('x = 1')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(Submission.objects.count(), 1)

    def test_body_that_is_not_a_json_object_is_rejected(self) -> None:
        for body in (['x = 1'], 'x = 1'):
            with self.subTest(body=body):
                response = self.client.post(self.url(), body, format='json')
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        response = self.client.post(self.url(), '{"code": ', content_type='application/json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assert_nothing_ran_or_saved()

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
