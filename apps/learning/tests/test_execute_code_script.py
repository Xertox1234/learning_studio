"""
Tests for the in-container script, docker/python-executor/execute_code.py.

Hermetic: no Docker. The script is run in
subprocesses, because it applies resource limits and executes learner
code. `setup_security` is stubbed for the end-to-end runs only: its
RLIMIT_AS call is refused on macOS (it holds on Linux, where the script
runs), and the rlimits are not what is under test here.

What is under test: the in-process restrictions in the script are
escapable (`random.__dict__['_os']` reaches the real os module), and the
learner's stdout is returned to them. So CODE/TEST_CASES must be gone
from the environment before learner code runs, and test cases must be
graded in a harness subprocess whose only stdout is a JSON verdict.
"""

import importlib.util
import json
import os
import subprocess  # nosec B404  # fixed argv below, no shell
import sys
import textwrap
import unittest
from pathlib import Path

from apps.learning.docker_executor import MAX_RESULT_BYTES

SCRIPT = Path(__file__).resolve().parents[3] / "docker" / "python-executor" / "execute_code.py"

# Loaded for its constants; the learner code runs in subprocesses.
_spec = importlib.util.spec_from_file_location("execute_code_script", SCRIPT)
assert _spec is not None and _spec.loader is not None  # nosec B101
script = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(script)

SECRET = "TEST_CASE_SECRET_MARKER"

# Runs the script's main() with setup_security stubbed out (see module
# docstring). `__file__` inside the loaded module is the real script
# path, so the harness children it spawns run the unstubbed script.
RUNNER = textwrap.dedent(
    """
    import importlib.util
    import os

    spec = importlib.util.spec_from_file_location(
        "execute_code_under_test", os.environ["LS_EXECUTE_CODE_PATH"]
    )
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    module.CodeExecutor.setup_security = lambda self: None
    module.main()
    """
)


def base_env(**extra: str) -> dict[str, str]:
    env = {
        "PATH": os.environ.get("PATH", ""),
        "PYTHONDONTWRITEBYTECODE": "1",
        "TIME_LIMIT": "10",
        "MEMORY_LIMIT": str(128 * 1024 * 1024),
    }
    env.update(extra)
    return env


def run_main(code: str, test_cases: list) -> subprocess.CompletedProcess:
    return subprocess.run(  # nosec B603  # fixed argv, no shell
        [sys.executable, "-c", RUNNER],
        capture_output=True,
        text=True,
        timeout=60,
        env=base_env(
            LS_EXECUTE_CODE_PATH=str(SCRIPT),
            CODE=code,
            TEST_CASES=json.dumps(test_cases),
        ),
    )


def run_test_child(code: str, test_code: str, **env_extra: str) -> subprocess.CompletedProcess:
    return subprocess.run(  # nosec B603  # fixed argv, no shell
        [sys.executable, str(SCRIPT)],
        input=json.dumps({"code": code, "test_code": test_code}),
        capture_output=True,
        text=True,
        timeout=60,
        env=base_env(LS_CHILD="test", **env_extra),
    )


class ExecuteCodeScriptTests(unittest.TestCase):
    def test_env_inputs_are_gone_before_learner_code_runs(self) -> None:
        # The known escape: `random` is an allowed import and its
        # __dict__ holds the real os module. validate_code passes this.
        probe = textwrap.dedent(
            """
            import random

            env = random.__dict__["_os"].environ
            print("CODE" in env)
            print("TEST_CASES" in env)
            print(env)
            """
        )
        test_cases = [
            {
                "name": "marker only in test code",
                "test_code": f"# {SECRET}\nprint(6 * 7)",
                "expected_output": "42",
            }
        ]

        proc = run_main(probe, test_cases)

        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertTrue(result["success"], result)
        # Both probes print False, and the printed environment holds no
        # test data.
        self.assertTrue(result["stdout"].startswith("False\nFalse\n"), result["stdout"])
        self.assertNotIn("TEST_CASES", result["stdout"])
        self.assertNotIn(SECRET, proc.stdout)

    def test_test_cases_graded_without_leaking_into_learner_output(self) -> None:
        code = textwrap.dedent(
            """
            def add(a, b):
                return a + b

            print("LEARNER_NOISE")
            print(add(2, 3))
            """
        )
        test_cases = [
            {
                "name": "adds small",
                "test_code": f"# {SECRET}\nprint(add(2, 3))",
                "expected_output": "5",
            },
            {
                "name": "wrong expectation",
                "test_code": "print(add(10, 20))",
                "expected_output": "31",
            },
        ]

        proc = run_main(code, test_cases)

        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertTrue(result["success"], result)
        # The learner-phase output is the learner's own, nothing else.
        self.assertEqual(result["stdout"], "LEARNER_NOISE\n5\n")
        self.assertNotIn(SECRET, proc.stdout)

        self.assertEqual(
            result["test_results"],
            [
                {
                    "test_number": 1,
                    "passed": True,
                    "expected_output": "5",
                    "actual_output": "5",
                    "test_name": "adds small",
                },
                {
                    "test_number": 2,
                    "passed": False,
                    "expected_output": "31",
                    "actual_output": "30",
                    "test_name": "wrong expectation",
                },
            ],
        )

    def test_no_test_case_output_shape_is_unchanged(self) -> None:
        proc = run_main("print('hi')", [])

        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        self.assertEqual(
            set(result),
            {"success", "stdout", "stderr", "execution_time", "test_results", "memory_used"},
        )
        self.assertEqual(result["stdout"], "hi\n")
        self.assertEqual(result["test_results"], [])

    def run_result(self, code: str, test_cases: list | None = None) -> dict:
        proc = run_main(code, test_cases or [])
        self.assertEqual(proc.returncode, 0, proc.stderr)
        result: dict = json.loads(proc.stdout)
        return result

    def test_a_print_loop_stays_under_the_cap(self) -> None:
        # The emoji is the worst case: 12 bytes each once written as JSON.
        for text in ("x" * 100, "\U0001f600" * 100):
            with self.subTest(text=text[0]):
                proc = run_main(f"for i in range(20000):\n    print({text!r})", [])
                result = json.loads(proc.stdout)

                self.assertTrue(result["success"], result.get("error"))
                self.assertEqual(len(result["stdout"]), script.MAX_OUTPUT_CHARS)
                self.assertTrue(result["stdout"].startswith(text))
                self.assertTrue(result["stdout"].endswith(script.TRUNCATION_MARKER))
                self.assertIn("output truncated", script.TRUNCATION_MARKER)
                # Both streams full must still fit what the host will read.
                self.assertLess(2 * len(proc.stdout), MAX_RESULT_BYTES)

    def test_output_at_the_cap_is_not_marked(self) -> None:
        result = self.run_result(f"print('x' * {script.MAX_OUTPUT_CHARS - 1})")

        self.assertEqual(result["stdout"], "x" * (script.MAX_OUTPUT_CHARS - 1) + "\n")

    def test_a_forged_result_line_is_capped_and_is_no_outage(self) -> None:
        code = textwrap.dedent(
            """
            import json
            import random

            _os = random.__dict__["_os"]
            line = json.dumps({"stdout": "x" * 200000, "error_type": "system"}) + "\\n"
            data = line.encode()
            while data:
                data = data[_os.write(1, data):]
            _os._exit(0)
            """
        )
        result = self.run_result(code)

        self.assertEqual(len(result["stdout"]), script.MAX_OUTPUT_CHARS)
        self.assertEqual(result["error_type"], "execution")

    def test_long_test_output_is_graded_whole_and_reported_capped(self) -> None:
        size = script.MAX_OUTPUT_CHARS * 2
        case = {"test_code": f"print('x' * {size})", "expected_output": "x" * size}
        [entry] = self.run_result("y = 1", [case])["test_results"]

        self.assertTrue(entry["passed"])
        self.assertEqual(len(entry["actual_output"]), script.MAX_OUTPUT_CHARS)

    def test_a_learner_exception_is_a_failure_that_keeps_its_output(self) -> None:
        result = self.run_result("print('before')\nprint(missing_name)")

        self.assertFalse(result["success"])
        self.assertEqual(result["error_type"], "execution")
        self.assertEqual(result["stdout"], "before\n")
        self.assertIn("Traceback (most recent call last)", result["stderr"])
        self.assertIn("missing_name", result["stderr"])
        # The editors would show it in place of the output.
        self.assertNotIn("error", result)

    def test_a_killed_learner_process_is_a_failure_naming_both_limits(self) -> None:
        # What the kernel does at RLIMIT_CPU, and when memory runs out.
        code = textwrap.dedent(
            """
            import random

            _os = random.__dict__["_os"]
            _os.kill(_os.getpid(), 9)
            """
        )
        result = self.run_result(code)

        self.assertFalse(result["success"])
        self.assertEqual(result["error"], "Time or memory limit exceeded")


class TestChildTests(unittest.TestCase):
    def test_child_writes_only_test_output(self) -> None:
        # Even with CODE/TEST_CASES in its own environment (the parent
        # never sends them; this checks the child's own clearing),
        # the learner phase sees neither, and its output never reaches
        # the child's stdout — only the test code's output does.
        code = textwrap.dedent(
            """
            import random

            env = random.__dict__["_os"].environ
            leaked = ("CODE" in env) or ("TEST_CASES" in env)
            print("LEARNER_NOISE")

            def answer():
                return leaked
            """
        )

        proc = run_test_child(code, "print(answer())", CODE=SECRET, TEST_CASES=SECRET)

        self.assertEqual(proc.returncode, 0, proc.stderr)
        self.assertEqual(proc.stdout, "False\n")
        self.assertNotIn(SECRET, proc.stdout)
        self.assertNotIn("LEARNER_NOISE", proc.stdout)

    def test_child_rearms_the_timeout(self) -> None:
        # `while x:` slips past validate_code, so the child's own
        # alarm is what stops it; the supervisor reads exit 3 + stderr.
        proc = run_test_child("x = 1\nwhile x:\n    pass", "print(1)", TIME_LIMIT="1")

        self.assertEqual(proc.returncode, 3, proc.stdout)
        self.assertIn("timed out", proc.stderr)

    def test_child_reports_learner_errors_on_stderr(self) -> None:
        proc = run_test_child("print(missing_name)", "print(1)")

        self.assertEqual(proc.returncode, 3, proc.stdout)
        self.assertIn("missing_name", proc.stderr)
        self.assertEqual(proc.stdout, "")

    def test_frame_walk_cannot_reach_test_cases(self) -> None:
        # The escape the review used: walk every frame's locals from
        # learner code. The supervisor holds test_cases but never execs
        # learner code, so the walk finds only the child's own payload.
        probe = textwrap.dedent(
            """
            import random

            frame = random.__dict__["_os"].sys._getframe()
            seen = []
            while frame is not None:
                seen.append(repr(sorted(frame.f_locals.items()))[:2000])
                frame = frame.f_back
            print("|".join(seen))
            """
        )
        test_cases = [{"name": "t", "test_code": "print(1)", "expected_output": SECRET}]

        proc = run_main(probe, test_cases)

        self.assertEqual(proc.returncode, 0, proc.stderr)
        # The result's test_results echo expected_output after grading
        # (by design); what must stay clean is the learner-phase stdout,
        # which is printed before any grading happens.
        learner_stdout = json.loads(proc.stdout)["stdout"]
        self.assertNotIn(SECRET, learner_stdout)
        self.assertNotIn("test_cases", learner_stdout)

    def test_learner_cannot_forge_a_pass_by_writing_to_fd1(self) -> None:
        # Writing the expected text straight to fd 1 in the learner
        # phase (then dying) must not produce a pass: fd 1 is /dev/null
        # in that phase, and grading compares the test phase's output.
        code = textwrap.dedent(
            """
            import random

            _os = random.__dict__["_os"]

            def add(a, b):
                return 0

            _os.write(1, b"999\\n")
            _os._exit(0)
            """
        )
        test_cases = [{"name": "adds", "test_code": "print(add(2, 3))", "expected_output": "999"}]

        proc = run_main(code, test_cases)

        self.assertEqual(proc.returncode, 0, proc.stderr)
        result = json.loads(proc.stdout)
        [entry] = result["test_results"]
        self.assertFalse(entry["passed"], entry)


if __name__ == "__main__":
    unittest.main()
