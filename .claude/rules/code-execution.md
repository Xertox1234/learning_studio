---
paths:
  - "apps/api/views/code_execution.py"
  - "apps/api/services/**"
  - "apps/api/tests/test_code_execution_security.py"
  - "apps/learning/docker_executor.py"
  - "docker-compose.yml"
---

# Code execution

- **No fallback.** Learner code runs only through `get_code_executor()` in `apps/learning/docker_executor.py`, and its one caller is `CodeExecutionService` (the run and submit endpoints), which raises `CodeExecutionUnavailable` when the executor raises. Do not add a non-Docker path, and do not catch an executor error to try something else. The executor can also report an outage without raising, as a result with `error_type: 'system'`; only the submit view turns that into a 503 (`apps/api/tests/test_exercise_submission_endpoint.py` checks it saves nothing), and the two run endpoints pass it on as a failed run.
- **Every endpoint needs login and a rate limit.** The views in `apps/api/views/code_execution.py` all require login, and the ones that run code are rate-limited with `@ratelimit`; a new endpoint that runs code needs both. On a class-based view, apply it with `method_decorator(ratelimit(...), name='post')`, as `CodeExecutionView` does.
- **Mocking the executor in tests.** Patch the name the caller imported: `apps.api.services.code_execution_service.get_code_executor`. Patching it in `apps.learning.docker_executor` leaves the service calling the real executor, which starts a container when a Docker daemon is running.
- **Compose.** `docker-compose.yml` starts only Redis, and PostgreSQL with `--profile db`.
