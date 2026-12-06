"""CodeExecutionService clamps the time and memory limits from both sides."""

from typing import Any, Tuple
from unittest.mock import patch

from django.test import SimpleTestCase

from apps.api.services.code_execution_service import CodeExecutionService


class ExecutionLimitClampTests(SimpleTestCase):
    def _limits_passed(self, **limits: Any) -> Tuple[int, str]:
        """Run the service with a mocked executor; return the limits it got."""
        with patch("apps.api.services.code_execution_service.get_code_executor") as get_executor:
            executor = get_executor.return_value
            executor.execute_code.return_value = {"success": True, "stdout": "", "stderr": ""}
            CodeExecutionService.execute_code(code="print(1)", **limits)
            kwargs = executor.execute_code.call_args.kwargs
        return kwargs["time_limit"], kwargs["memory_limit"]

    def test_limits_in_range_pass_through(self) -> None:
        self.assertEqual(self._limits_passed(time_limit=10, memory_limit=128), (10, "128m"))

    def test_zero_and_negative_limits_are_raised_to_the_floor(self) -> None:
        for time_limit, memory_limit in ((0, 0), (-5, -256)):
            with self.subTest(time_limit=time_limit, memory_limit=memory_limit):
                self.assertEqual(
                    self._limits_passed(time_limit=time_limit, memory_limit=memory_limit),
                    (1, "64m"),
                )

    def test_large_limits_are_lowered_to_the_ceiling(self) -> None:
        self.assertEqual(self._limits_passed(time_limit=600, memory_limit=4096), (60, "512m"))
