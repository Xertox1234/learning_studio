"""
Docker-based code execution service.
Provides secure, isolated code execution using Docker containers.
"""

import hashlib
import json
import logging
import re
import threading
import time
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

from django.conf import settings
from django.core.cache import cache

import docker

logger = logging.getLogger(__name__)

# Every run's container is named with this prefix and a UUID; the sweep
# selects on the whole name, so another project's `code-executor-web-1` on
# the same host is left alone.
CONTAINER_PREFIX = "code-executor-"
CONTAINER_NAME = re.compile(
    r"^/?code-executor-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$"
)
# A run lasts at most 60 seconds plus the wait margin, so a container this
# old belongs to no run in flight.
STALE_AFTER_SECONDS = 600
# A container still running is given longer: its age is read against this
# host's clock, which can differ from the Docker daemon's.
RUNNING_STALE_AFTER_SECONDS = 3600
SWEEP_EVERY_SECONDS = 600
# One pass tries only so many removals, and stops after a few failures.
SWEEP_MAX_REMOVALS = 20
SWEEP_MAX_FAILURES = 3
SWEEP_CACHE_KEY = "code_execution:container_sweep"

# The most a run's result may weigh when read from the container's logs. The
# in-container script caps the output far below this (MAX_OUTPUT_CHARS there);
# this bounds the web worker's memory if a learner gets around the script.
MAX_RESULT_BYTES = 2 * 1024 * 1024


# docker-py turns the socket timeout off for a streamed read, so the read gets
# its own deadline: a stalled daemon must not hold a web worker for ever.
READ_RESULT_SECONDS = 30


def _read_result(container: Any) -> Optional[bytes]:
    """
    The container's stdout, or None if it is over MAX_RESULT_BYTES.

    Raises if Docker has not sent it all within READ_RESULT_SECONDS.
    """
    stream = container.logs(stdout=True, stderr=False, stream=True, follow=False)
    expired = threading.Event()

    def give_up() -> None:
        expired.set()
        try:
            stream.close()  # ends the read below
        except Exception as e:
            # Usually the read finished at the same moment.
            logger.debug(f"Could not close the executor log stream: {e}")

    deadline = threading.Timer(READ_RESULT_SECONDS, give_up)
    deadline.daemon = True
    deadline.start()
    result = bytearray()
    try:
        for chunk in stream:
            if len(result) + len(chunk) > MAX_RESULT_BYTES:
                # Unread log data is left behind; dropping the response
                # closes its connection.
                return None
            result += chunk
    finally:
        deadline.cancel()
    if expired.is_set():
        raise RuntimeError("Docker stopped sending the container's output")
    return bytes(result)


class DockerCodeExecutor:
    """Docker-based code executor for secure Python code execution."""

    image_name = "python-learning-studio-executor"

    def __init__(self):
        """Initialize the Docker client and configuration."""
        try:
            self.client = docker.from_env()
            self.network_name = "python_learning_network"
            self.max_execution_time = 30  # seconds
            self.max_memory = "256m"
            self.max_cpu = "0.5"
        except docker.errors.DockerException as e:
            logger.error(f"Failed to initialize Docker client: {e}")
            raise

    # What the image is built from; docker/python-executor/build.sh hashes the
    # same files in the same order.
    IMAGE_SOURCES = ("Dockerfile", "execute_code.py")

    @classmethod
    def image_reference(cls) -> str:
        """
        The image name with the tag for this checkout's sources.

        The tag is a hash of the files, so a change to one of them asks for a
        new image instead of quietly running the old one.
        """
        folder = Path(settings.BASE_DIR) / "docker" / "python-executor"
        digest = hashlib.sha256()
        for name in cls.IMAGE_SOURCES:
            digest.update((folder / name).read_bytes())
        return f"{cls.image_name}:{digest.hexdigest()[:12]}"

    def image_exists(self, image: str) -> bool:
        """
        Whether the image is on the Docker host. Never builds or pulls it.

        Check before `containers.run`, which pulls an image it cannot find.
        """
        try:
            self.client.images.get(image)
            return True
        except docker.errors.ImageNotFound:
            logger.error(
                f"Docker image {image} is missing; run docker/python-executor/build.sh "
                "on the Docker host"
            )
            return False

    def execute_code(
        self,
        code: str,
        test_cases: Optional[List[Dict]] = None,
        time_limit: int = 30,
        memory_limit: str = "256m",
    ) -> Dict[str, Any]:
        """
        Execute Python code in a secure Docker container.

        Args:
            code: Python code to execute
            test_cases: Optional list of test cases to run
            time_limit: Maximum execution time in seconds
            memory_limit: Maximum memory usage (e.g., "256m")

        Returns:
            Dictionary containing execution results
        """
        result = self._execute(code, test_cases, time_limit, memory_limit)
        # A system error means Docker itself is failing; a sweep would too.
        if result.get("error_type") != "system":
            self._sweep_if_due()
        return result

    def _execute(
        self,
        code: str,
        test_cases: Optional[List[Dict]],
        time_limit: int,
        memory_limit: str,
    ) -> Dict[str, Any]:
        """Run the code; `execute_code` adds the sweep of old containers."""
        execution_id = str(uuid.uuid4())
        logger.info(f"Starting code execution {execution_id}")

        try:
            image = self.image_reference()
            if not self.image_exists(image):
                return {
                    "success": False,
                    "error": f"Executor image {image} is missing",
                    "error_type": "system",
                }

            # Prepare environment variables
            env_vars = {
                "CODE": code,
                "TEST_CASES": json.dumps(test_cases or []),
                "TIME_LIMIT": str(time_limit),
                "MEMORY_LIMIT": str(self._parse_memory_limit(memory_limit)),
            }

            # Run the container
            start_time = time.time()
            result = self._run_container(image, env_vars, execution_id, memory_limit, time_limit)
            execution_time = time.time() - start_time

            # Add execution metadata
            result["execution_id"] = execution_id
            result["total_execution_time"] = execution_time

            logger.info(f"Code execution {execution_id} completed in {execution_time:.2f}s")
            return result

        except Exception as e:
            logger.error(f"Code execution {execution_id} failed: {e}")
            return {
                "success": False,
                "error": f"Execution failed: {str(e)}",
                "error_type": "system",
                "execution_id": execution_id,
            }

    def _run_container(
        self,
        image: str,
        env_vars: Dict[str, str],
        execution_id: str,
        memory_limit: str,
        time_limit: int,
    ) -> Dict[str, Any]:
        """Run the code in a Docker container."""
        container = None
        try:
            # Create and start container
            container = self.client.containers.run(
                image=image,
                environment=env_vars,
                mem_limit=memory_limit,
                nano_cpus=int(float(self.max_cpu) * 1e9),  # Convert to nanocpus
                network_disabled=True,  # Disable network access
                security_opt=["no-new-privileges:true"],
                read_only=True,
                tmpfs={
                    # A mount point inside the container, not a file on this host.
                    "/tmp": "noexec,nosuid,size=100m",  # nosec B108
                    "/app/code": "noexec,nosuid,size=50m",
                    "/app/output": "noexec,nosuid,size=50m",
                },
                cap_drop=["ALL"],
                pids_limit=50,
                ulimits=[
                    docker.types.Ulimit(name="nproc", soft=50, hard=50),
                    docker.types.Ulimit(name="nofile", soft=1024, hard=1024),
                ],
                detach=True,
                # Not auto-removed: Docker would delete the container as soon as
                # it exits, before its output is read below. The finally block
                # removes it.
                remove=False,
                name=f"{CONTAINER_PREFIX}{execution_id}",
            )

            # Wait for container to complete with timeout
            try:
                result = container.wait(timeout=time_limit + 5)
                # 137 = killed by SIGKILL. We did not stop the container, so
                # the kernel enforced a limit: memory or CPU time, which look
                # the same here.
                if result.get("StatusCode") == 137:
                    return {
                        "success": False,
                        "error": "Time or memory limit exceeded",
                        "error_type": "limit",
                    }
                raw_result = _read_result(container)
                if raw_result is None:
                    # The learner's doing, so not a "system" error (a 503).
                    return {
                        "success": False,
                        "error": "The program printed too much to show (output truncated)",
                        "error_type": "output",
                    }
                logs = raw_result.decode("utf-8")

                # Parse the JSON output from the executor
                try:
                    execution_result: Dict[str, Any] = json.loads(logs)
                except json.JSONDecodeError:
                    execution_result = {
                        "success": False,
                        "error": "Invalid output from executor",
                        "error_type": "system",
                        "raw_output": logs,
                    }

                return execution_result

            except Exception as e:
                # Container timed out or failed
                try:
                    container.kill()
                except Exception as kill_error:
                    # Usually the container has already exited.
                    logger.debug(f"Could not kill the executor container: {kill_error}")

                timed_out = "timeout" in str(e).lower() or "timed out" in str(e).lower()
                logger.error(f"Container wait failed: {e}")
                return {
                    "success": False,
                    # A timeout is shown to the learner, so no exception text.
                    "error": (
                        "Time limit exceeded"
                        if timed_out
                        else f"Container execution failed: {str(e)}"
                    ),
                    "error_type": "timeout" if timed_out else "system",
                }

        except docker.errors.ContainerError as e:
            logger.error(f"Container error: {e}")
            return {
                "success": False,
                "error": f"Container execution error: {str(e)}",
                "error_type": "execution",
            }
        except Exception as e:
            logger.error(f"Unexpected error running container: {e}")
            return {
                "success": False,
                "error": f"Unexpected error: {str(e)}",
                "error_type": "system",
            }
        finally:
            # Cleanup container if it still exists
            if container:
                try:
                    container.remove(force=True)
                except docker.errors.NotFound:
                    pass
                except Exception as e:
                    # It stays on the host until a later run's sweep
                    # (cleanup_old_containers) removes it.
                    logger.error(f"Could not remove container {container.name}: {e}")

    def _parse_memory_limit(self, memory_limit: str) -> int:
        """Parse memory limit string to bytes."""
        if memory_limit.endswith("m") or memory_limit.endswith("M"):
            return int(memory_limit[:-1]) * 1024 * 1024
        elif memory_limit.endswith("g") or memory_limit.endswith("G"):
            return int(memory_limit[:-1]) * 1024 * 1024 * 1024
        else:
            return int(memory_limit)

    def get_system_info(self) -> Dict[str, Any]:
        """Get Docker system information."""
        try:
            info = self.client.info()
            return {
                "docker_version": info.get("ServerVersion"),
                "containers_running": info.get("ContainersRunning", 0),
                "images_count": len(self.client.images.list()),
                "memory_total": info.get("MemTotal", 0),
                "cpus": info.get("NCPU", 0),
            }
        except Exception as e:
            logger.error(f"Failed to get Docker system info: {e}")
            return {"error": str(e)}

    def cleanup_old_containers(
        self,
        max_age_seconds: int = STALE_AFTER_SECONDS,
        limit: Optional[int] = None,
    ) -> int:
        """
        Remove executor containers older than `max_age_seconds`.

        A run removes its own container. One is left behind when that removal
        fails or the web worker dies mid-run. Tries at most `limit` removals,
        stops after a few failures, and returns the number removed. Raises if
        Docker cannot list the containers.
        """
        # sparse: one API call, and `Created` is in epoch seconds. The default
        # inspects each container, and fails when a run removes its own
        # container meanwhile.
        containers = self.client.containers.list(
            all=True,
            filters={"name": CONTAINER_PREFIX},
            sparse=True,
        )

        now = time.time()
        removed_count = 0
        attempts = 0
        failures = 0
        for container in containers:
            if limit is not None and attempts >= limit:
                break
            if failures >= SWEEP_MAX_FAILURES:
                break
            # Docker's name filter matches anywhere in the name.
            names = container.attrs.get("Names") or []
            if not any(CONTAINER_NAME.match(name) for name in names):
                continue
            running = container.attrs.get("State") == "running"
            max_age = (
                max(max_age_seconds, RUNNING_STALE_AFTER_SECONDS) if running else max_age_seconds
            )
            if now - container.attrs["Created"] < max_age:
                continue
            attempts += 1
            try:
                container.remove(force=True)
                removed_count += 1
            except docker.errors.NotFound:
                pass
            except Exception as e:
                failures += 1
                logger.warning(f"Failed to remove container {container.id}: {e}")

        if removed_count:
            logger.warning(f"Removed {removed_count} leftover executor containers")
        return removed_count

    def _sweep_if_due(self) -> None:
        """
        Start a sweep of old containers if none ran in the last interval.

        The sweep runs in a thread, so the learner's result does not wait for
        it. Never raises.
        """
        try:
            # cache.add sets the key only if it is absent. With a shared cache
            # (Redis) that is one sweep per interval across the web workers;
            # with the local-memory cache, one per worker.
            if not cache.add(SWEEP_CACHE_KEY, 1, SWEEP_EVERY_SECONDS):
                return
            self._sweep_thread = threading.Thread(
                target=self._sweep,
                name="executor-container-sweep",
                daemon=True,
            )
            self._sweep_thread.start()
        except Exception as e:
            logger.warning(f"Could not start the executor container sweep: {e}")

    def _sweep(self) -> None:
        try:
            removed = self.cleanup_old_containers(limit=SWEEP_MAX_REMOVALS)
            # A full pass suggests a backlog: let the next run continue it.
            retry_soon = removed >= SWEEP_MAX_REMOVALS
        except Exception as e:
            logger.warning(f"Executor container sweep failed: {e}")
            retry_soon = True
        if retry_soon:
            try:
                cache.delete(SWEEP_CACHE_KEY)
            except Exception as e:
                # The marker then expires by itself and the next sweep is only later.
                logger.warning(f"Could not clear the executor sweep marker: {e}")


# Keys DockerCodeExecutor adds that belong to one container run.
RUN_METADATA_KEYS = ("execution_id", "total_execution_time")


def _without_run_metadata(result: Dict[str, Any]) -> Dict[str, Any]:
    return {key: value for key, value in result.items() if key not in RUN_METADATA_KEYS}


class CachedCodeExecutor:
    """Wrapper around DockerCodeExecutor with caching support."""

    def __init__(self):
        self.executor = DockerCodeExecutor()
        self.cache_timeout = 300  # 5 minutes

    def execute_code(
        self,
        code: str,
        test_cases: Optional[List[Dict]] = None,
        use_cache: bool = True,
        time_limit: int = 30,
        memory_limit: str = "256m",
    ) -> Dict[str, Any]:
        """Execute code with optional caching."""
        cache_key = ""
        if use_cache:
            cache_key = self._generate_cache_key(code, test_cases, time_limit, memory_limit)
            cached_result: Optional[Dict[str, Any]] = cache.get(cache_key)

            if cached_result:
                logger.info("Using cached result for code execution")
                # Strip on the way out too: entries cached before these keys
                # were left out may still hold another run's metadata.
                hit = _without_run_metadata(cached_result)
                hit["from_cache"] = True
                return hit

        result = self.executor.execute_code(
            code, test_cases, time_limit=time_limit, memory_limit=memory_limit
        )

        # Cache successful results, without what describes this one run: a hit
        # answers another request, often another user's.
        if use_cache and result.get("success"):
            cache.set(cache_key, _without_run_metadata(result), self.cache_timeout)

        result["from_cache"] = False
        return result

    def _generate_cache_key(
        self,
        code: str,
        test_cases: Optional[List[Dict]],
        time_limit: int,
        memory_limit: str,
    ) -> str:
        """Key a result by everything that decides it, limits included.

        A run that passed with a generous limit must not answer for one with a
        tighter limit, where the same code may time out or run out of memory.
        """
        content = json.dumps(
            {
                "code": code,
                "test_cases": test_cases or [],
                "time_limit": time_limit,
                "memory_limit": memory_limit,
            },
            sort_keys=True,
        )
        hash_obj = hashlib.sha256(content.encode("utf-8"))
        return f"code_execution:{hash_obj.hexdigest()}"


# Global executor instance
_executor_instance = None


def get_code_executor() -> CachedCodeExecutor:
    """Get the global code executor instance."""
    from decouple import config

    # Check if Docker is enabled
    docker_enabled = config("DOCKER_EXECUTOR_ENABLED", default=True, cast=bool)
    if not docker_enabled:
        raise ImportError("Docker executor disabled via DOCKER_EXECUTOR_ENABLED=False")

    global _executor_instance
    if _executor_instance is None:
        _executor_instance = CachedCodeExecutor()
    return _executor_instance
