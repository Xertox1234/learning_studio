---
paths:
  - "apps/api/views/code_execution.py"
  - "apps/api/services/**"
  - "apps/api/tests/test_code_execution_security.py"
  - "apps/learning/code_execution.py"
  - "apps/learning/docker_executor.py"
  - "docker-compose.yml"
---

# Code execution

- **No fallback.** Learner code runs only through `get_code_executor()` in `apps/learning/docker_executor.py`. Both callers fail closed when it raises: `CodeExecutionService` (the run and submit endpoints) and `CodeExecutor` in `apps/learning/code_execution.py` (the evaluation endpoint and the submissions viewset). Do not add a non-Docker path, and do not catch an executor error to try something else. `apps/api/tests/test_evaluation_docker_only.py` fails if the evaluation path calls `subprocess.run` or `subprocess.Popen` when the executor fails.
- **Every endpoint needs login and a rate limit.** The views in `apps/api/views/code_execution.py` all require login, and the ones that run code are rate-limited with `@ratelimit`; a new endpoint that runs code needs both. On a class-based view, apply it with `method_decorator(ratelimit(...), name='post')`, as `CodeExecutionView` does.
- **Mocking the executor in tests.** Patch the name the caller imported: `apps.api.services.code_execution_service.get_code_executor` for the run and submit endpoints, `apps.learning.code_execution.get_code_executor` for the evaluation endpoint and the submissions viewset. Patching it in `apps.learning.docker_executor` leaves the service calling the real executor, which starts a container when a Docker daemon is running.
- **Compose.** `docker-compose.yml` starts only Redis, and PostgreSQL with `--profile db`.
