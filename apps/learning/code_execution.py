"""
Secure code execution service for Python Learning Studio.
Handles safe execution of student code submissions in isolated Docker containers.
"""

import logging
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from .docker_executor import get_code_executor

logger = logging.getLogger(__name__)

# Limits on what one evaluation may ask for. The test cases come from the
# request body on the evaluation endpoint, so they are not trusted; the
# endpoint refuses more than MAX_TEST_CASES. Nothing is cut short here: a
# grade over only some of the cases would be wrong.
# Cases run one after another inside the request, so the worst case is the
# product of the two: 100 seconds.
MAX_TEST_CASE_TIMEOUT = 10
MAX_TEST_CASES = 10


class ExecutionUnavailable(Exception):
    """The Docker executor could not run the code. Nothing was run."""


@dataclass
class ExecutionResult:
    """Result of code execution."""
    success: bool
    output: str
    error: str
    execution_time: float
    memory_used: float
    exit_code: int
    timeout: bool = False
    memory_exceeded: bool = False


@dataclass
class TestResult:
    """Result of test case execution."""
    test_name: str
    passed: bool
    expected: str
    actual: str
    execution_time: float
    error: str = ""


def _clamped_timeout(value: Any) -> int:
    """A test case's timeout in seconds, kept between 1 and the maximum."""
    if isinstance(value, bool) or not isinstance(value, (int, float)) or value != value:
        return 10   # not a number, or NaN
    # Clamp before int(): int() of a float infinity raises.
    return int(max(1, min(value, MAX_TEST_CASE_TIMEOUT)))


class CodeExecutor:
    """
    Runs learner code in the Docker executor, and nowhere else.

    There is no second path. An earlier version fell back to the `docker`
    command line, and then to a plain Python process on the server, when
    the executor failed; code from a learner must never run outside the
    hardened container, so a failure is now reported as a failure.
    """

    def execute_python_code(
        self,
        code: str,
        test_inputs: Optional[List[str]] = None,
        timeout: int = 10,
        memory_limit: int = 128
    ) -> ExecutionResult:
        """Run Python code in the Docker executor; report a failure if it cannot."""
        test_cases = [
            {
                'name': f'Test {number}',
                'test_code': f'print({test_input})',
                'expected_output': str(test_input),
            }
            for number, test_input in enumerate(test_inputs or [], start=1)
        ]

        try:
            # Looked up on every call: the executor may not have been
            # available when this module was imported.
            result = get_code_executor().execute_code(
                code=code,
                test_cases=test_cases,
                time_limit=timeout,
                memory_limit=f"{memory_limit}m",
                # A cached result would repeat another run's output.
                use_cache=False,
            )
        except Exception as exc:
            # Fail closed. Do not add a fallback here. Raising, not
            # returning a failed result, keeps an outage from being graded
            # as the learner's wrong answer.
            logger.exception("Docker executor failed; the code was not run")
            raise ExecutionUnavailable("Code execution is not available right now.") from exc

        # The executor reports its own failures (daemon down, image not
        # built) as a result marked 'system', not as an exception.
        if result.get('error_type') == 'system':
            logger.error("Docker executor reported a system error; the code was not run")
            raise ExecutionUnavailable("Code execution is not available right now.")

        return ExecutionResult(
            success=result.get('success', False),
            output=result.get('stdout', ''),
            error=result.get('stderr', '') or result.get('error', ''),
            execution_time=result.get('execution_time', 0.0),
            memory_used=result.get('memory_used', 0) / (1024 * 1024),  # Convert to MB
            exit_code=0 if result.get('success') else 1,
            timeout=result.get('error_type') == 'timeout'
        )

    def run_test_cases(
        self, 
        code: str, 
        test_cases: List[Dict], 
        language: str = 'python'
    ) -> List[TestResult]:
        """Run multiple test cases against code."""
        results = []
        
        for test_case in test_cases:
            test_name = test_case.get('name', f'Test {len(results) + 1}')
            test_input = test_case.get('input', [])
            expected_output = test_case.get('expected', '').strip()
            
            # Execute code with test input
            execution_result = self.execute_python_code(
                code=code,
                test_inputs=test_input if isinstance(test_input, list) else [test_input],
                timeout=_clamped_timeout(test_case.get('timeout', 10))
            )
            
            # Compare output
            actual_output = execution_result.output.strip()
            passed = (
                execution_result.success and 
                actual_output == expected_output
            )
            
            results.append(TestResult(
                test_name=test_name,
                passed=passed,
                expected=expected_output,
                actual=actual_output,
                execution_time=execution_result.execution_time,
                error=execution_result.error
            ))
        
        return results
    
    def validate_code_safety(self, code: str, language: str = 'python') -> Dict[str, Any]:
        """Basic code safety validation."""
        unsafe_patterns = {
            'python': [
                'import os', 'import sys', 'import subprocess',
                'import shutil', '__import__', 'eval(', 'exec(',
                'open(', 'file(', 'input(', 'raw_input(',
                'compile(', 'globals()', 'locals()', 'vars(',
                'import socket', 'import urllib', 'import requests'
            ],
            'javascript': [
                'require(', 'import ', 'fetch(', 'XMLHttpRequest',
                'process.', 'global.', 'window.', 'document.',
                'eval(', 'Function(', 'setTimeout', 'setInterval'
            ]
        }
        
        issues = []
        patterns = unsafe_patterns.get(language, [])
        
        for pattern in patterns:
            if pattern in code:
                issues.append(f"Potentially unsafe pattern detected: {pattern}")
        
        return {
            'safe': len(issues) == 0,
            'issues': issues,
            'warnings': [] if len(issues) == 0 else ["Code contains potentially unsafe operations"]
        }


class ExerciseEvaluator:
    """Evaluates student submissions against exercise requirements."""
    
    def __init__(self):
        self.executor = CodeExecutor()
    
    def evaluate_submission(
        self, 
        submission_code: str, 
        exercise_data: Dict[str, Any]
    ) -> Dict[str, Any]:
        """Evaluate a student submission."""
        from .exercise_models import PASSING_SCORE

        # Basic validation
        safety_check = self.executor.validate_code_safety(
            submission_code, 
            exercise_data.get('language', 'python')
        )
        
        if not safety_check['safe']:
            return {
                'status': 'error',
                'message': 'Code contains unsafe operations',
                'issues': safety_check['issues'],
                'score': 0,
                'test_results': []
            }
        
        # Get test cases
        test_cases = exercise_data.get('test_cases', [])
        if not test_cases:
            # Fallback to basic execution
            result = self.executor.execute_python_code(submission_code)
            return {
                'status': 'passed' if result.success else 'failed',
                'message': result.error if result.error else 'Code executed successfully',
                'score': 100 if result.success else 0,
                'execution_time': result.execution_time,
                'output': result.output,
                'test_results': []
            }
        
        # Run test cases
        test_results = self.executor.run_test_cases(
            code=submission_code,
            test_cases=test_cases,
            language=exercise_data.get('language', 'python')
        )
        
        # Calculate score
        passed_tests = sum(1 for result in test_results if result.passed)
        total_tests = len(test_results)
        score = int((passed_tests / total_tests) * 100) if total_tests > 0 else 0
        
        # Determine status
        if score == 100:
            status = 'passed'
            message = 'All tests passed!'
        elif score >= PASSING_SCORE:
            status = 'passed'
            message = f'Most tests passed ({passed_tests}/{total_tests})'
        elif score > 0:
            status = 'failed'
            message = f'Some tests failed ({passed_tests}/{total_tests})'
        else:
            status = 'failed'
            message = 'All tests failed'
        
        return {
            'status': status,
            'message': message,
            'score': score,
            'passed_tests': passed_tests,
            'total_tests': total_tests,
            'test_results': [
                {
                    'name': tr.test_name,
                    'passed': tr.passed,
                    'expected': tr.expected,
                    'actual': tr.actual,
                    'execution_time': tr.execution_time,
                    'error': tr.error
                }
                for tr in test_results
            ],
            'total_execution_time': sum(tr.execution_time for tr in test_results)
        }
    
    def generate_feedback(self, evaluation_result: Dict[str, Any]) -> str:
        """Generate helpful feedback based on evaluation results."""
        if evaluation_result['status'] == 'passed':
            if evaluation_result['score'] == 100:
                return "Excellent work! Your solution passed all test cases."
            else:
                return f"Good job! Your solution works for most cases ({evaluation_result['passed_tests']}/{evaluation_result['total_tests']} tests passed)."
        
        feedback = []
        feedback.append(f"Your solution passed {evaluation_result['passed_tests']} out of {evaluation_result['total_tests']} test cases.")
        
        # Analyze failed tests
        failed_tests = [
            test for test in evaluation_result.get('test_results', [])
            if not test['passed']
        ]
        
        if failed_tests:
            feedback.append("\nFailed test cases:")
            for test in failed_tests[:3]:  # Show first 3 failed tests
                if test['error']:
                    feedback.append(f"- {test['name']}: {test['error']}")
                else:
                    feedback.append(f"- {test['name']}: Expected '{test['expected']}', got '{test['actual']}'")
        
        feedback.append("\nTips for improvement:")
        feedback.append("- Check your logic for edge cases")
        feedback.append("- Ensure your output format matches exactly")
        feedback.append("- Test your solution with the provided examples")
        
        return "\n".join(feedback)


# Global instances
code_executor = CodeExecutor()
exercise_evaluator = ExerciseEvaluator()