"""
Unit tests for the Docker executor, with the docker client mocked.

Request-level tests for the endpoints that run code are in
apps/api/tests/test_code_execution_endpoints.py.
"""

import json
import subprocess  # nosec B404  # fixed argv below, no shell
import tempfile
import threading
import time
import unittest
import uuid
from io import StringIO
from pathlib import Path
from typing import Iterator
from unittest.mock import MagicMock, patch

from django.conf import settings
from django.contrib.auth import get_user_model
from django.core.management import call_command
from django.core.management.base import CommandError
from django.test import TestCase

from apps.learning.docker_executor import MAX_RESULT_BYTES, CachedCodeExecutor, DockerCodeExecutor

User = get_user_model()


class DockerCodeExecutorTests(TestCase):
    """Test the DockerCodeExecutor class."""

    def setUp(self):
        """Set up test environment."""
        # Mock Docker to avoid requiring actual Docker in tests
        self.mock_docker_patcher = patch("apps.learning.docker_executor.docker")
        self.mock_docker = self.mock_docker_patcher.start()

        # Create mock Docker client
        self.mock_client = MagicMock()
        self.mock_docker.from_env.return_value = self.mock_client

        self.executor = DockerCodeExecutor()

    def tearDown(self):
        """Clean up test environment."""
        self.mock_docker_patcher.stop()

    def test_executor_initialization(self):
        """Test executor initializes correctly."""
        self.assertIsInstance(self.executor, DockerCodeExecutor)
        self.assertEqual(self.executor.image_name, "python-learning-studio-executor")
        self.assertEqual(self.executor.max_execution_time, 30)
        self.assertEqual(self.executor.max_memory, "256m")

    def test_image_tag_matches_the_build_script(self) -> None:
        """The app must ask for the image that build.sh builds."""
        script = Path(settings.BASE_DIR) / "docker" / "python-executor" / "build.sh"
        printed = subprocess.run(  # nosec B603  # fixed argv, no shell
            [str(script), "--print-tag"], capture_output=True, text=True, check=True
        ).stdout.strip()

        self.assertRegex(printed, r"^python-learning-studio-executor:[0-9a-f]{12}$")
        self.assertEqual(self.executor.image_reference(), printed)

    def test_image_tag_changes_with_either_source(self) -> None:
        with tempfile.TemporaryDirectory() as base:
            folder = Path(base) / "docker" / "python-executor"
            folder.mkdir(parents=True)
            (folder / "Dockerfile").write_text("FROM a\n")
            (folder / "execute_code.py").write_text("print(1)\n")
            with self.settings(BASE_DIR=base):
                tags = [self.executor.image_reference()]
                (folder / "execute_code.py").write_text("print(2)\n")
                tags.append(self.executor.image_reference())
                (folder / "Dockerfile").write_text("FROM b\n")
                tags.append(self.executor.image_reference())

        self.assertEqual(len(set(tags)), 3)

    def test_a_missing_image_is_an_outage_and_is_not_built_or_pulled(self) -> None:
        # The docker module is mocked, so give it a real exception class for
        # the executor's `except` clause to match.
        class ImageNotFound(Exception):
            pass

        self.mock_docker.errors.ImageNotFound = ImageNotFound
        self.mock_client.images.get.side_effect = ImageNotFound("Image not found")

        result = self.executor.execute_code("print('hi')")

        self.assertFalse(result["success"])
        self.assertEqual(result["error_type"], "system")
        self.mock_client.images.build.assert_not_called()
        self.mock_client.images.pull.assert_not_called()
        # containers.run pulls an image it cannot find.
        self.mock_client.containers.run.assert_not_called()

    def test_execute_code_simple(self):
        """Test simple code execution."""
        code = "print('Hello, World!')"

        # Mock successful container execution
        mock_container = MagicMock()
        mock_container.wait.return_value = {"StatusCode": 0}
        mock_container.logs.return_value = [
            json.dumps(
                {"success": True, "stdout": "Hello, World!\n", "stderr": "", "execution_time": 0.1}
            ).encode("utf-8")
        ]

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()  # Image exists

        result = self.executor.execute_code(code)

        self.assertTrue(result["success"])
        self.assertEqual(result["stdout"], "Hello, World!\n")
        self.assertEqual(result["stderr"], "")

    def test_execute_code_with_test_cases(self):
        """Test code execution with test cases."""
        code = """
def add(a, b):
    return a + b

print(add(2, 3))
"""
        test_cases = [
            {"name": "Test 1", "test_code": "print(add(2, 3))", "expected_output": "5"},
            {"name": "Test 2", "test_code": "print(add(10, 20))", "expected_output": "30"},
        ]

        # Mock successful execution with test results
        mock_container = MagicMock()
        mock_container.wait.return_value = {"StatusCode": 0}
        mock_container.logs.return_value = [
            json.dumps(
                {
                    "success": True,
                    "stdout": "5\n",
                    "stderr": "",
                    "execution_time": 0.2,
                    "test_results": [
                        {
                            "test_number": 1,
                            "passed": True,
                            "expected_output": "5",
                            "actual_output": "5",
                        },
                        {
                            "test_number": 2,
                            "passed": True,
                            "expected_output": "30",
                            "actual_output": "30",
                        },
                    ],
                }
            ).encode("utf-8")
        ]

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code(code, test_cases)

        self.assertTrue(result["success"])
        self.assertEqual(len(result["test_results"]), 2)
        self.assertTrue(all(test["passed"] for test in result["test_results"]))

    def test_execute_code_timeout(self):
        """Test code execution timeout handling."""
        code = "while True: pass"  # Infinite loop

        # Mock container timeout
        mock_container = MagicMock()
        mock_container.wait.side_effect = Exception("timeout")

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code(code, time_limit=1)

        self.assertFalse(result["success"])
        self.assertIn("timeout", result.get("error_type", "").lower())

    def test_execute_code_security_error(self):
        """Test security error handling."""
        code = "import os; os.system('rm -rf /')"

        # Mock security error response
        mock_container = MagicMock()
        mock_container.wait.return_value = {"StatusCode": 1}
        mock_container.logs.return_value = [
            json.dumps(
                {
                    "success": False,
                    "error": "Security Error: Restricted pattern detected: import os",
                    "error_type": "security",
                }
            ).encode("utf-8")
        ]

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code(code)

        self.assertFalse(result["success"])
        self.assertEqual(result["error_type"], "security")

    def test_exit_137_names_both_limits(self) -> None:
        # The kernel's kill for CPU time gives the same exit code as memory.
        container = MagicMock()
        container.wait.return_value = {"StatusCode": 137}
        self.mock_client.containers.run.return_value = container

        result = self.executor.execute_code("print('x')")

        self.assertFalse(result["success"])
        self.assertEqual(result["error"], "Time or memory limit exceeded")
        self.assertEqual(result["error_type"], "limit")

    def test_a_result_over_the_cap_is_not_read_whole(self) -> None:
        chunks_read = 0

        def endless_logs():
            nonlocal chunks_read
            while True:
                chunks_read += 1
                yield b"x" * 65536

        container = MagicMock()
        container.wait.return_value = {"StatusCode": 0}
        container.logs.return_value = endless_logs()
        self.mock_client.containers.run.return_value = container

        result = self.executor.execute_code("print('x')")

        self.assertLessEqual(chunks_read, MAX_RESULT_BYTES // 65536 + 1)
        self.assertFalse(result["success"])
        self.assertIn("output truncated", result["error"])
        # Not "system": that would be answered with a 503.
        self.assertEqual(result["error_type"], "output")

    def test_a_stalled_daemon_ends_the_read_as_an_outage(self) -> None:
        closed = threading.Event()

        class StalledStream:
            def __iter__(self) -> Iterator[bytes]:
                yield b'{"success": '
                closed.wait(10)

            def close(self) -> None:
                closed.set()

        container = MagicMock()
        container.wait.return_value = {"StatusCode": 0}
        container.logs.return_value = StalledStream()
        self.mock_client.containers.run.return_value = container

        with patch("apps.learning.docker_executor.READ_RESULT_SECONDS", 0.05):
            result = self.executor.execute_code("print('x')")

        self.assertTrue(closed.is_set())
        self.assertEqual(result["error_type"], "system")
        container.remove.assert_called_once_with(force=True)

    def test_a_result_in_several_chunks_is_joined(self) -> None:
        raw = json.dumps({"success": True, "stdout": "h\u00e9\n"}, ensure_ascii=False).encode()
        container = MagicMock()
        container.wait.return_value = {"StatusCode": 0}
        container.logs.return_value = [raw[i : i + 1] for i in range(len(raw))]
        self.mock_client.containers.run.return_value = container

        self.assertEqual(self.executor.execute_code("x")["stdout"], "h\u00e9\n")

    def test_parse_memory_limit(self):
        """Test memory limit parsing."""
        self.assertEqual(self.executor._parse_memory_limit("128m"), 128 * 1024 * 1024)
        self.assertEqual(self.executor._parse_memory_limit("1g"), 1 * 1024 * 1024 * 1024)
        self.assertEqual(self.executor._parse_memory_limit("1073741824"), 1073741824)


class ContainerSandboxKwargsTests(TestCase):
    """The containers.run kwargs are the sandbox; pin them as they are.

    The in-container script's restrictions are escapable by design
    (CPython cannot sandbox itself), so these flags are the actual
    boundary for learner code. There is no `user=` kwarg: the image's
    Dockerfile sets `USER coderunner`.
    """

    def setUp(self) -> None:
        patcher = patch("apps.learning.docker_executor.docker")
        self.mock_docker = patcher.start()
        self.addCleanup(patcher.stop)
        self.mock_client = MagicMock()
        self.mock_docker.from_env.return_value = self.mock_client

        # Keep the post-run container sweep out of these assertions.
        cache_patcher = patch("apps.learning.docker_executor.cache")
        self.mock_cache = cache_patcher.start()
        self.addCleanup(cache_patcher.stop)
        self.mock_cache.add.return_value = False

        self.executor = DockerCodeExecutor()

    def run_kwargs(self) -> dict:
        container = MagicMock()
        container.wait.return_value = {"StatusCode": 0}
        container.logs.return_value = [json.dumps({"success": True, "stdout": "hi\n"}).encode()]
        self.mock_client.containers.run.return_value = container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code("print('hi')")

        self.assertTrue(result["success"])
        self.mock_client.containers.run.assert_called_once()
        return dict(self.mock_client.containers.run.call_args.kwargs)

    def test_isolation_kwargs(self) -> None:
        kwargs = self.run_kwargs()

        self.assertEqual(kwargs["image"], self.executor.image_reference())
        self.assertTrue(kwargs["network_disabled"])
        self.assertTrue(kwargs["read_only"])
        self.assertEqual(kwargs["cap_drop"], ["ALL"])
        self.assertNotIn("cap_add", kwargs)
        self.assertIn("no-new-privileges:true", kwargs["security_opt"])
        self.assertEqual(
            kwargs["tmpfs"],
            {
                "/tmp": "noexec,nosuid,size=100m",
                "/app/code": "noexec,nosuid,size=50m",
                "/app/output": "noexec,nosuid,size=50m",
            },
        )
        self.assertTrue(kwargs["detach"])
        self.assertFalse(kwargs["remove"])
        self.assertTrue(kwargs["name"].startswith("code-executor-"))

    def test_resource_limit_kwargs(self) -> None:
        kwargs = self.run_kwargs()

        self.assertEqual(kwargs["mem_limit"], "256m")
        self.assertEqual(kwargs["nano_cpus"], 500_000_000)
        self.assertEqual(kwargs["pids_limit"], 50)
        self.mock_docker.types.Ulimit.assert_any_call(name="nproc", soft=50, hard=50)
        self.mock_docker.types.Ulimit.assert_any_call(name="nofile", soft=1024, hard=1024)
        self.assertEqual(len(kwargs["ulimits"]), 2)

    def test_environment_carries_the_run_inputs(self) -> None:
        # CODE/TEST_CASES are how the run reaches the in-container
        # script; that script removes both from its own environment
        # before learner code executes (test_execute_code_script.py).
        kwargs = self.run_kwargs()

        self.assertEqual(
            kwargs["environment"],
            {
                "CODE": "print('hi')",
                "TEST_CASES": "[]",
                "TIME_LIMIT": "30",
                "MEMORY_LIMIT": str(256 * 1024 * 1024),
            },
        )


def executor_name() -> str:
    return f"code-executor-{uuid.uuid4()}"


def listed_container(name: str, age_seconds: float, state: str = "exited") -> MagicMock:
    """A container as `containers.list(sparse=True)` returns it."""
    container = MagicMock()
    container.attrs = {
        "Names": [f"/{name}"],
        "Created": int(time.time() - age_seconds),
        "State": state,
    }
    return container


class ContainerSweepTests(TestCase):
    """Leftover executor containers are removed; nothing else is."""

    def setUp(self) -> None:
        patcher = patch("apps.learning.docker_executor.docker")
        self.mock_docker = patcher.start()
        self.addCleanup(patcher.stop)

        class NotFound(Exception):
            pass

        self.mock_docker.errors.NotFound = NotFound
        self.mock_client = MagicMock()
        self.mock_docker.from_env.return_value = self.mock_client

        cache_patcher = patch("apps.learning.docker_executor.cache")
        self.mock_cache = cache_patcher.start()
        self.addCleanup(cache_patcher.stop)

        self.executor = DockerCodeExecutor()

    def run_code(self, output: dict | None = None) -> dict:
        """Run code through the executor and wait for any sweep it started."""
        container = MagicMock()
        container.wait.return_value = {"StatusCode": 0}
        container.logs.return_value = [
            json.dumps(output or {"success": True, "stdout": "hi\n"}).encode()
        ]
        self.mock_client.containers.run.return_value = container
        self.executor._sweep_thread = None  # type: ignore[assignment]
        result = self.executor.execute_code("print('hi')")
        if self.executor._sweep_thread is not None:
            self.executor._sweep_thread.join(timeout=5)
        return result

    def test_only_old_executor_containers_are_removed(self) -> None:
        old = listed_container(executor_name(), 3600)
        fresh = listed_container(executor_name(), 20)
        compose_service = listed_container("app-code-executor-1", 3600)
        other_project = listed_container("code-executor-web-1", 3600)
        self.mock_client.containers.list.return_value = [
            old,
            fresh,
            compose_service,
            other_project,
        ]

        removed = self.executor.cleanup_old_containers()

        self.assertEqual(removed, 1)
        old.remove.assert_called_once_with(force=True)
        fresh.remove.assert_not_called()
        compose_service.remove.assert_not_called()
        other_project.remove.assert_not_called()
        self.mock_client.containers.list.assert_called_once_with(
            all=True,
            filters={"name": "code-executor-"},
            sparse=True,
        )

    def test_a_running_container_is_given_an_hour(self) -> None:
        # Its age is read against this host's clock, not the daemon's.
        running = listed_container(executor_name(), 1800, state="running")
        long_running = listed_container(executor_name(), 4000, state="running")
        self.mock_client.containers.list.return_value = [running, long_running]

        self.assertEqual(self.executor.cleanup_old_containers(), 1)
        running.remove.assert_not_called()
        long_running.remove.assert_called_once_with(force=True)

    def test_limit_caps_the_attempts_of_one_pass(self) -> None:
        containers = [listed_container(executor_name(), 3600) for _ in range(5)]
        self.mock_client.containers.list.return_value = containers

        self.assertEqual(self.executor.cleanup_old_containers(limit=2), 2)
        self.assertEqual(sum(c.remove.called for c in containers), 2)

    def test_a_pass_stops_after_a_few_failures(self) -> None:
        containers = [listed_container(executor_name(), 3600) for _ in range(10)]
        for container in containers:
            container.remove.side_effect = RuntimeError("daemon error")
        self.mock_client.containers.list.return_value = containers

        self.assertEqual(self.executor.cleanup_old_containers(), 0)
        self.assertEqual(sum(c.remove.called for c in containers), 3)

    def test_one_failed_removal_does_not_stop_the_rest(self) -> None:
        gone = listed_container(executor_name(), 3600)
        gone.remove.side_effect = self.mock_docker.errors.NotFound("gone")
        stuck = listed_container(executor_name(), 3600)
        stuck.remove.side_effect = RuntimeError("daemon error")
        last = listed_container(executor_name(), 3600)
        self.mock_client.containers.list.return_value = [gone, stuck, last]

        self.assertEqual(self.executor.cleanup_old_containers(), 1)
        last.remove.assert_called_once_with(force=True)

    def test_a_run_sweeps_when_one_is_due(self) -> None:
        self.mock_cache.add.return_value = True
        old = listed_container(executor_name(), 3600)
        self.mock_client.containers.list.return_value = [old]

        result = self.run_code()

        self.assertTrue(result["success"])
        old.remove.assert_called_once_with(force=True)
        self.mock_cache.add.assert_called_once_with("code_execution:container_sweep", 1, 600)
        self.mock_cache.delete.assert_not_called()

    def test_a_run_does_not_sweep_inside_the_interval(self) -> None:
        self.mock_cache.add.return_value = False

        self.assertTrue(self.run_code()["success"])
        self.mock_client.containers.list.assert_not_called()

    def test_a_run_that_hit_a_docker_fault_does_not_sweep(self) -> None:
        self.mock_cache.add.return_value = True

        result = self.run_code({"success": False, "error": "x", "error_type": "system"})

        self.assertEqual(result["error_type"], "system")
        self.mock_cache.add.assert_not_called()
        self.mock_client.containers.list.assert_not_called()

    def test_a_failing_sweep_does_not_change_the_result(self) -> None:
        for broken in ("cache", "list"):
            with self.subTest(broken=broken):
                self.mock_cache.add.side_effect = (
                    RuntimeError("cache down") if broken == "cache" else None
                )
                self.mock_cache.add.return_value = True
                self.mock_client.containers.list.side_effect = RuntimeError("no daemon")

                result = self.run_code()

                self.assertTrue(result["success"])
                self.assertEqual(result["stdout"], "hi\n")

    def test_a_failed_or_full_sweep_is_retried_by_the_next_run(self) -> None:
        self.mock_cache.add.return_value = True

        self.mock_client.containers.list.side_effect = RuntimeError("no daemon")
        self.run_code()
        self.mock_cache.delete.assert_called_once_with("code_execution:container_sweep")

        self.mock_cache.delete.reset_mock()
        self.mock_client.containers.list.side_effect = None
        self.mock_client.containers.list.return_value = [
            listed_container(executor_name(), 3600) for _ in range(25)
        ]
        self.run_code()
        self.mock_cache.delete.assert_called_once_with("code_execution:container_sweep")

    def test_command_sweeps_and_reports(self) -> None:
        old = listed_container(executor_name(), 300)
        self.mock_client.containers.list.return_value = [old]
        out = StringIO()

        # 300 seconds old: kept at the default age, removed at --max-age 200.
        call_command("sweep_executor_containers", stdout=out)
        old.remove.assert_not_called()
        call_command("sweep_executor_containers", "--max-age", "200", stdout=out)
        old.remove.assert_called_once_with(force=True)
        self.assertIn("Removed 1 executor container(s).", out.getvalue())

    def test_command_refuses_an_age_that_could_hit_a_live_run(self) -> None:
        with self.assertRaises(CommandError):
            call_command("sweep_executor_containers", "--max-age", "60")
        self.mock_client.containers.list.assert_not_called()

    def test_command_fails_when_docker_cannot_list(self) -> None:
        self.mock_client.containers.list.side_effect = RuntimeError("no daemon")
        with self.assertRaises(CommandError):
            call_command("sweep_executor_containers")


class CachedCodeExecutorTests(TestCase):
    """Test the CachedCodeExecutor class."""

    def setUp(self):
        """Set up test environment."""
        # Mock Docker
        self.mock_docker_patcher = patch("apps.learning.docker_executor.docker")
        self.mock_docker = self.mock_docker_patcher.start()
        self.mock_client = MagicMock()
        self.mock_docker.from_env.return_value = self.mock_client

        # Mock cache
        self.mock_cache_patcher = patch("apps.learning.docker_executor.cache")
        self.mock_cache = self.mock_cache_patcher.start()

        self.executor = CachedCodeExecutor()

    def tearDown(self):
        """Clean up test environment."""
        self.mock_docker_patcher.stop()
        self.mock_cache_patcher.stop()

    def test_cache_hit(self):
        """Test cache hit scenario."""
        code = "print('Hello, World!')"
        cached_result = {
            "success": True,
            "stdout": "Hello, World!\n",
            "stderr": "",
            "execution_time": 0.1,
        }

        # Mock cache hit
        self.mock_cache.get.return_value = cached_result

        result = self.executor.execute_code(code, use_cache=True)

        self.assertTrue(result["from_cache"])
        self.assertEqual(result["stdout"], "Hello, World!\n")
        self.mock_cache.get.assert_called_once()

    def test_cache_miss(self):
        """Test cache miss scenario."""
        code = "print('Hello, World!')"

        # Mock cache miss
        self.mock_cache.get.return_value = None

        # Mock successful execution
        mock_container = MagicMock()
        mock_container.wait.return_value = {"StatusCode": 0}
        mock_container.logs.return_value = [
            json.dumps(
                {"success": True, "stdout": "Hello, World!\n", "stderr": "", "execution_time": 0.1}
            ).encode("utf-8")
        ]

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code(code, use_cache=True)

        self.assertFalse(result["from_cache"])
        self.mock_cache.set.assert_called_once()

    def test_cache_stores_no_run_metadata(self) -> None:
        # A cached result answers later requests, often from other users, so
        # it must not carry the first run's id or timing.
        self.mock_cache.get.return_value = None
        mock_container = MagicMock()
        mock_container.wait.return_value = {"StatusCode": 0}
        mock_container.logs.return_value = [
            json.dumps(
                {"success": True, "stdout": "hi\n", "stderr": "", "execution_time": 0.1}
            ).encode("utf-8")
        ]
        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code("print('hi')", use_cache=True)

        # The run that happened still reports its own metadata.
        self.assertIn("execution_id", result)
        self.assertIn("total_execution_time", result)
        stored = self.mock_cache.set.call_args.args[1]
        self.assertNotIn("execution_id", stored)
        self.assertNotIn("total_execution_time", stored)
        self.assertEqual(stored["stdout"], "hi\n")

    def test_cache_hit_returns_no_run_metadata(self) -> None:
        # An entry cached before the metadata was left out must not leak it.
        self.mock_cache.get.return_value = {
            "success": True,
            "stdout": "hi\n",
            "execution_id": "someone-elses-run",
            "total_execution_time": 1.5,
        }

        result = self.executor.execute_code("print('hi')", use_cache=True)

        self.assertTrue(result["from_cache"])
        self.assertEqual(result["stdout"], "hi\n")
        self.assertNotIn("execution_id", result)
        self.assertNotIn("total_execution_time", result)

    def test_generate_cache_key(self):
        """Test cache key generation."""
        code = "print('test')"
        test_cases = [{"name": "test", "expected": "test"}]

        key1 = self.executor._generate_cache_key(code, test_cases, 30, "256m")
        key2 = self.executor._generate_cache_key(code, test_cases, 30, "256m")
        key3 = self.executor._generate_cache_key(code + " ", test_cases, 30, "256m")

        self.assertEqual(key1, key2)  # Same code should generate same key
        self.assertNotEqual(key1, key3)  # Different code should generate different key
        self.assertTrue(key1.startswith("code_execution:"))

    def test_cache_key_depends_on_the_limits(self) -> None:
        code = "print('test')"
        base = self.executor._generate_cache_key(code, [], 30, "256m")

        self.assertNotEqual(base, self.executor._generate_cache_key(code, [], 5, "256m"))
        self.assertNotEqual(base, self.executor._generate_cache_key(code, [], 30, "64m"))

    def test_limits_reach_the_executor_and_the_key(self) -> None:
        self.mock_cache.get.return_value = None
        with (
            patch.object(self.executor.executor, "execute_code") as run,
            patch.object(self.executor, "_generate_cache_key", return_value="k") as key,
        ):
            run.return_value = {"success": True, "stdout": ""}
            self.executor.execute_code("x = 1", [], time_limit=5, memory_limit="64m")

        run.assert_called_once_with("x = 1", [], time_limit=5, memory_limit="64m")
        key.assert_called_once_with("x = 1", [], 5, "64m")
        self.mock_cache.get.assert_called_once_with("k")
        self.mock_cache.set.assert_called_once()
        self.assertEqual(self.mock_cache.set.call_args.args[0], "k")

    def test_an_uncached_run_builds_no_key(self) -> None:
        with (
            patch.object(self.executor.executor, "execute_code") as run,
            patch.object(self.executor, "_generate_cache_key") as key,
        ):
            run.return_value = {"success": True, "stdout": ""}
            self.executor.execute_code("x = 1", [], use_cache=False)

        key.assert_not_called()
        self.mock_cache.get.assert_not_called()
        self.mock_cache.set.assert_not_called()


class PerformanceTests(TestCase):
    """Test performance aspects of the code execution system."""

    def setUp(self):
        """Set up test environment."""
        # Mock Docker for performance tests
        self.mock_docker_patcher = patch("apps.learning.docker_executor.docker")
        self.mock_docker = self.mock_docker_patcher.start()
        self.mock_client = MagicMock()
        self.mock_docker.from_env.return_value = self.mock_client

        # Not get_code_executor(): its shared instance keeps the client of
        # whichever test made it first.
        self.executor = CachedCodeExecutor()

    def tearDown(self):
        """Clean up test environment."""
        self.mock_docker_patcher.stop()

    def test_execution_time_limits(self):
        """Test that execution time limits are enforced."""
        code = "import time\ntime.sleep(10)"  # Sleep for 10 seconds

        # Mock timeout response
        mock_container = MagicMock()
        mock_container.wait.side_effect = Exception("timeout")

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        start_time = time.time()
        result = self.executor.execute_code(code, time_limit=2)
        execution_time = time.time() - start_time

        # Should timeout quickly, not wait for the full sleep
        self.assertLess(execution_time, 5)
        self.assertFalse(result["success"])
        self.assertEqual(result["error_type"], "timeout")
        self.mock_client.containers.run.assert_called_once()

    def test_memory_limits(self):
        """Test that memory limits are enforced."""
        code = """
# Try to allocate a lot of memory
data = []
for i in range(1000000):
    data.append([0] * 1000)
"""

        # Mock memory limit exceeded response
        mock_container = MagicMock()
        mock_container.wait.return_value = {"StatusCode": 137}  # SIGKILL
        mock_container.logs.return_value = [
            json.dumps(
                {"success": False, "error": "Memory limit exceeded", "error_type": "memory"}
            ).encode("utf-8")
        ]

        self.mock_client.containers.run.return_value = mock_container
        self.mock_client.images.get.return_value = MagicMock()

        result = self.executor.execute_code(code, memory_limit="64m")

        self.assertFalse(result["success"])
        self.assertEqual(result["error_type"], "limit")
        self.mock_client.containers.run.assert_called_once()


if __name__ == "__main__":
    unittest.main()
