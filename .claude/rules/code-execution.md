---
paths:
  - "apps/api/views/code_execution.py"
  - "apps/api/services/**"
  - "apps/api/tests/test_code_execution_security.py"
  - "apps/learning/docker_executor.py"
  - "docker-compose.yml"
  - "docker/python-executor/**"
---

# Code execution

- **The off switch.** `CODE_EXECUTION_ENABLED=False` means this site runs no code: the view and `CodeExecutionService` both refuse, and the Docker checks say nothing. It must never lead to another way of running code.
- **No fallback.** Learner code runs only through `get_code_executor()` in `apps/learning/docker_executor.py`, and its one caller is `CodeExecutionService` (the run endpoint, `v1/execute/`). The executor reports an outage in two ways: it raises, or it returns a result with `error_type: 'system'`. The service turns both into `CodeExecutionUnavailable`, and the view answers that with a 503; `apps/api/tests/test_code_execution_endpoints.py` checks both. Do not add a non-Docker path, and do not catch an executor error to try something else.
- **The image is built outside the app.** `docker/python-executor/build.sh` builds it and tags it with a hash of `Dockerfile` and `execute_code.py`; `DockerCodeExecutor.image_reference()` computes the same tag. After changing either file run the script, or every run answers 503. `manage.py check` warns when the image is missing (`code_execution.W001`) or could not be looked up (`W002`, both in `apps/api/checks.py`). Never build or pull in a request: a missing image is an outage, checked before `containers.run`, which would pull it. A new source file goes in `build.sh`, `IMAGE_SOURCES` and `.dockerignore`.
- **No packages in the image.** `safe_import` in `execute_code.py` allows ten standard-library modules, so nothing is installed from PyPI or apt. A lesson that needs a package needs both the allowlist and the Dockerfile changed.
- **Every endpoint needs login and a rate limit.** The view in `apps/api/views/code_execution.py` requires login and is rate-limited with `@ratelimit`; a new endpoint that runs code needs both. On a class-based view, apply it with `method_decorator(ratelimit(...), name='post')`.
- **Mocking the executor in tests.** Patch the name the caller imported: `apps.api.services.code_execution_service.get_code_executor`. Patching it in `apps.learning.docker_executor` leaves the service calling the real executor, which starts a container when a Docker daemon is running.
- **Leftover containers.** A run removes its own container. After a run, at most once every ten minutes (a cache key; per worker when the cache is local memory), the executor starts a thread that removes `code-executor-<uuid>` containers older than ten minutes, or an hour if still running; `manage.py sweep_executor_containers` does the same on demand. The sweep matches the whole name itself, because Docker's name filter matches anywhere in the name, and it must never delay or change a run's result. Keep the age well above the longest run (60 seconds).
- **Compose.** `docker-compose.yml` starts only Redis, and PostgreSQL with `--profile db`.
