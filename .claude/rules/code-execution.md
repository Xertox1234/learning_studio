---
paths:
  - "apps/api/views/code_execution.py"
  - "apps/api/services/**"
  - "apps/api/tests/test_code_execution_security.py"
  - "apps/learning/docker_executor.py"
  - "docker-compose.yml"
---

# Code execution

- **No fallback.** Learner code runs only through `get_code_executor()` in `apps/learning/docker_executor.py`, and its one caller is `CodeExecutionService` (the run and submit endpoints). The executor reports an outage in two ways: it raises, or it returns a result with `error_type: 'system'`. The service turns both into `CodeExecutionUnavailable`, and every view answers that with a 503; `apps/api/tests/test_code_execution_endpoints.py` and `test_exercise_submission_endpoint.py` check both. Do not add a non-Docker path, and do not catch an executor error to try something else.
- **Every endpoint needs login and a rate limit.** The views in `apps/api/views/code_execution.py` all require login, and the ones that run code are rate-limited with `@ratelimit`; a new endpoint that runs code needs both. On a class-based view, apply it with `method_decorator(ratelimit(...), name='post')`, as `CodeExecutionView` does.
- **Mocking the executor in tests.** Patch the name the caller imported: `apps.api.services.code_execution_service.get_code_executor`. Patching it in `apps.learning.docker_executor` leaves the service calling the real executor, which starts a container when a Docker daemon is running.
- **Leftover containers.** A run removes its own container. After a run, at most once every ten minutes (a cache key; per worker when the cache is local memory), the executor starts a thread that removes `code-executor-<uuid>` containers older than ten minutes, or an hour if still running; `manage.py sweep_executor_containers` does the same on demand. The sweep matches the whole name itself, because Docker's name filter matches anywhere in the name, and it must never delay or change a run's result. Keep the age well above the longest run (60 seconds).
- **Compose.** `docker-compose.yml` starts only Redis, and PostgreSQL with `--profile db`.
