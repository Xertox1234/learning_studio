"""
`v1/exercise-evaluation/` runs a learner's code, and the only place it may
run is the Docker executor. When that executor fails or cannot be had, the
request reports a failure; nothing is run on the server itself.
"""

import subprocess
from typing import Any
from unittest.mock import MagicMock, patch

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase
from django.urls import reverse
from rest_framework.test import APIClient

from apps.learning.code_execution import exercise_evaluator

User = get_user_model()

GET_EXECUTOR = 'apps.learning.code_execution.get_code_executor'


class EvaluationRunsInDockerOnlyTests(TestCase):

    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.client = APIClient()
        self.client.force_authenticate(User.objects.create_user(
            username='runner', email='runner@example.com', password='testpass123'
        ))
        # Both old fallbacks started their process with subprocess.run.
        # A real result object: a bare mock in the reply would never
        # finish serialising to JSON, and the test would hang, not fail.
        run = patch('subprocess.run', return_value=subprocess.CompletedProcess([], 0, '', ''))
        popen = patch('subprocess.Popen')
        self.run, self.popen = run.start(), popen.start()
        self.addCleanup(run.stop)
        self.addCleanup(popen.stop)

    def evaluate(self, exercise_data: dict[str, Any]) -> Any:
        return self.client.post(
            reverse('api:exercise-evaluation'),
            {'code': 'print(1)', 'exercise_data': exercise_data},
            format='json',
        )

    def assert_nothing_ran(self, response: Any) -> None:
        self.run.assert_not_called()
        self.popen.assert_not_called()
        # An outage is a 503, not a graded attempt.
        self.assertEqual(response.status_code, 503)
        self.assertNotIn('status', response.json())

    def broken_executor(self) -> MagicMock:
        executor = MagicMock(spec=['execute_code'])
        executor.execute_code.side_effect = RuntimeError('daemon went away')
        return executor

    def test_executor_that_raises_runs_nothing_elsewhere(self) -> None:
        executor = self.broken_executor()
        legacy = exercise_evaluator.executor
        # The two attributes are how the old fallback was reached; create=True
        # keeps the test valid now that they are gone.
        with patch(GET_EXECUTOR, return_value=executor), \
                patch.object(legacy, 'docker_executor', executor, create=True), \
                patch.object(legacy, 'docker_available', False, create=True):
            for exercise_data in (
                {'language': 'python'},
                {'language': 'python', 'test_cases': [{'name': 't', 'input': '1', 'expected': '1'}]},
            ):
                with self.subTest(exercise_data=exercise_data):
                    self.assert_nothing_ran(self.evaluate(exercise_data))
        executor.execute_code.assert_called()

    def test_no_executor_at_all_runs_nothing(self) -> None:
        legacy = exercise_evaluator.executor
        with patch(GET_EXECUTOR, side_effect=ImportError('Docker executor disabled')), \
                patch.object(legacy, 'docker_executor', None, create=True), \
                patch.object(legacy, 'docker_available', False, create=True):
            self.assert_nothing_ran(self.evaluate({'language': 'python'}))

    def test_working_executor_is_the_one_used(self) -> None:
        executor = MagicMock(spec=['execute_code'])
        executor.execute_code.return_value = {
            'success': True, 'stdout': '1\n', 'stderr': '', 'execution_time': 0.01,
        }
        legacy = exercise_evaluator.executor
        with patch(GET_EXECUTOR, return_value=executor), \
                patch.object(legacy, 'docker_executor', executor, create=True):
            response = self.evaluate({'language': 'python'})
        self.assertEqual(response.json()['status'], 'passed')
        executor.execute_code.assert_called_once()
        self.run.assert_not_called()

    def test_request_cannot_ask_for_unbounded_work(self) -> None:
        executor = MagicMock(spec=['execute_code'])
        executor.execute_code.return_value = {
            'success': True, 'stdout': '1\n', 'stderr': '', 'execution_time': 0.01,
        }

        def cases(count: int) -> list[dict[str, Any]]:
            return [
                {'name': f't{n}', 'input': '1', 'expected': '1', 'timeout': 100000}
                for n in range(count)
            ]

        with patch(GET_EXECUTOR, return_value=executor):
            # Too many cases are refused outright, never cut short.
            response = self.evaluate({'language': 'python', 'test_cases': cases(11)})
            self.assertEqual(response.status_code, 400)
            executor.execute_code.assert_not_called()

            response = self.evaluate({'language': 'python', 'test_cases': cases(10)})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()['total_tests'], 10)
        self.assertEqual(executor.execute_code.call_count, 10)
        for call in executor.execute_code.call_args_list:
            self.assertLessEqual(call.kwargs['time_limit'], 10)
            self.assertFalse(call.kwargs['use_cache'])

    def test_code_that_is_too_long_is_rejected(self) -> None:
        with patch(GET_EXECUTOR) as get_executor:
            response = self.client.post(
                reverse('api:exercise-evaluation'),
                {'code': 'x' * 10001, 'exercise_data': {'language': 'python'}},
                format='json',
            )
        self.assertEqual(response.status_code, 400)
        get_executor.assert_not_called()

    def test_executor_reporting_a_system_error_is_a_503(self) -> None:
        """The real executor returns this for a stopped daemon; it does not raise."""
        executor = MagicMock(spec=['execute_code'])
        executor.execute_code.return_value = {
            'success': False, 'error_type': 'system', 'error': 'Failed to prepare execution environment',
        }
        with patch(GET_EXECUTOR, return_value=executor):
            for exercise_data in (
                {'language': 'python'},
                {'language': 'python', 'test_cases': [{'name': 't', 'input': '1', 'expected': '1'}]},
            ):
                with self.subTest(exercise_data=exercise_data):
                    response = self.evaluate(exercise_data)
                    self.assertEqual(response.status_code, 503)
                    self.assertNotIn('status', response.json())

    def test_malformed_test_cases_are_rejected(self) -> None:
        with patch(GET_EXECUTOR) as get_executor:
            for test_cases in ({'a': 1}, ['text'], [{'expected': 5}]):
                with self.subTest(test_cases=test_cases):
                    response = self.evaluate({'language': 'python', 'test_cases': test_cases})
                    self.assertEqual(response.status_code, 400)
        get_executor.assert_not_called()

    def test_odd_timeouts_are_clamped(self) -> None:
        from apps.learning.code_execution import _clamped_timeout
        for value, expected in (
            (float('inf'), 10), (float('-inf'), 1), (float('nan'), 10),
            (0, 1), (3.9, 3), (True, 10), ('5', 10), (None, 10),
        ):
            with self.subTest(value=value):
                self.assertEqual(_clamped_timeout(value), expected)
