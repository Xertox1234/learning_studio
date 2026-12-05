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

- **No fallback.** The non-Docker executors were removed for security, and `CodeExecutionService` raises when Docker is unavailable. A docstring in `apps/api/services/code_execution_service.py` and the `'fallback'` value in its status output still suggest otherwise; do not add a non-Docker path.
- **Every endpoint needs login and a rate limit.** The views in `apps/api/views/code_execution.py` all require login, and the ones that run code are rate-limited with `@ratelimit`; a new endpoint that runs code needs both. On a class-based view, apply it with `method_decorator(ratelimit(...), name='post')`, as `CodeExecutionView` does.
- **Mocking the executor in tests.** Patch `apps.api.services.code_execution_service.get_code_executor`, the name the service imported. Patching it in `apps.learning.docker_executor` leaves the service calling the real executor, which starts a container when a Docker daemon is running.
- **Compose.** `docker-compose.yml` starts only Redis, and PostgreSQL with `--profile db`.
