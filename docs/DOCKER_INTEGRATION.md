# Docker Integration for Code Execution

This document describes the Docker-based code execution system implemented in the Learning Studio platform. The binding rules for this area — no non-Docker fallback, and a 503 when Docker is unavailable — are in `.claude/rules/code-execution.md`.

## Overview

The platform uses Docker containers to provide secure, isolated code execution for student submissions. This approach ensures:

- **Security**: Code runs in isolated containers with no access to the host system
- **Resource Control**: CPU, memory, and execution time limits are enforced
- **Consistency**: Same execution environment for all users
- **Scalability**: Can handle multiple concurrent executions

## Architecture

### Components

1. **DockerCodeExecutor** (`apps/learning/docker_executor.py`): Core executor that manages Docker containers
2. **CachedCodeExecutor** (same module): Wrapper that adds caching capabilities
3. **Python Executor Container**: Specialized container for Python code execution, built from `docker/python-executor/`
4. **CodeExecutionService** (`apps/api/services/code_execution_service.py`): The executor's one caller; it clamps limits and turns executor outages into `CodeExecutionUnavailable`
5. **API Endpoint**: `POST /api/v1/execute/` (`apps/api/views/code_execution.py`)

### Security Features

- **Network Isolation**: Containers run with `--network=none`
- **Read-only Filesystem**: Container filesystem is read-only
- **Non-root User**: Code executes as unprivileged user
- **Resource Limits**: Memory, CPU, and process limits enforced
- **Code Validation**: Dangerous patterns detected and blocked
- **Timeout Protection**: Execution time limits prevent infinite loops
- **No Fallback**: If Docker is unavailable, the endpoint answers 503. There is no non-Docker execution path, and none may be added (see `.claude/rules/code-execution.md`)

## Configuration

### Environment Variables

Only one variable is read, by `get_code_executor()` in `apps/learning/docker_executor.py`:

```bash
# Set to false to disable the Docker executor (executions then fail)
DOCKER_EXECUTOR_ENABLED=true
```

The image name, memory limit, CPU limit and default time limit are hardcoded in `DockerCodeExecutor.__init__`; they are not configurable by environment variable. `learning_community/settings/production.py` also defines `DOCKER_EXECUTOR_IMAGE`, `DOCKER_EXECUTOR_NETWORK`, `DOCKER_EXECUTOR_MEMORY_LIMIT`, `DOCKER_EXECUTOR_CPU_LIMIT` and `DOCKER_EXECUTOR_TIME_LIMIT`, but nothing reads those settings, so changing them has no effect.

Callers' limits are clamped in `CodeExecutionService.execute_code`: time limit to 1–60 seconds, memory limit to 64–512 MB.

### Docker Container Limits

- **Memory**: 256MB maximum
- **CPU**: 0.5 cores maximum
- **Execution Time**: 30 seconds maximum (default)
- **Processes**: 50 maximum
- **File Descriptors**: 1024 maximum

## Usage

Application code runs learner code through `CodeExecutionService`, not the executor directly. The executor-level calls below show the underlying interface.

### Basic Code Execution

```python
from apps.learning.docker_executor import get_code_executor

executor = get_code_executor()
result = executor.execute_code(
    code="print('Hello, World!')",
    time_limit=30,
    memory_limit="256m"
)
```

### Exercise Submission

```python
test_cases = [
    {
        'name': 'Test 1',
        'test_code': 'print(add(2, 3))',
        'expected_output': '5'
    }
]

result = executor.execute_code(
    code=student_code,
    test_cases=test_cases,
    use_cache=False
)
```

### API Endpoint

#### Execute Code

Login is required, and the endpoint is rate-limited to 10 requests per minute per user and 30 per minute per IP. The primary authentication is the JWT in the httpOnly `access_token` cookie; an `Authorization: Bearer <token>` header is accepted as a fallback for API clients. Only Python runs, code is capped at 10,000 characters, and the endpoint sets its own execution limits — `time_limit` and `memory_limit` fields in the request body are ignored. If Docker is unavailable the response is 503; there is no fallback.

Code that raises comes back as 200 with `success: false`, what it printed in `stdout` and the traceback in `stderr`. `stdout` and `stderr` are each cut at 50,000 characters, ending in an "output truncated" line.

Changes to `docker/python-executor/` take effect only when the executor image is rebuilt (see Deployment below): an existing image is never refreshed by itself.

```http
POST /api/v1/execute/
Content-Type: application/json
Cookie: access_token=<jwt>

{
    "code": "print('Hello, World!')"
}
```

## Security Considerations

### Restricted Operations

The executor blocks the following dangerous patterns:

- File system access (`open`, `file`)
- Network operations (`socket`, `urllib`, `requests`)
- System operations (`os`, `sys`, `subprocess`)
- Code injection (`eval`, `exec`, `compile`)
- Introspection (`globals`, `locals`, `vars`)

### Safe Modules

Only these modules are available in the execution environment:

- `math`, `random`, `datetime`
- `collections`, `itertools`, `functools`
- `operator`, `string`, `re`, `json`

### Container Security

- Containers run with minimal privileges
- No new privileges can be acquired
- Filesystem is read-only except for temporary directories
- Network access is completely disabled
- Resource limits prevent resource exhaustion attacks

## Deployment

### Development

`docker-compose.yml` does not run the app. A plain `docker compose up` starts only Redis; PostgreSQL is available behind the `db` profile. The Django app itself runs on the host (see `CLAUDE.md`), and talks to the local Docker daemon to start executor containers.

```bash
# Start Redis (add --profile db for PostgreSQL too)
docker compose up -d

# Build executor image
docker build -t python-learning-studio-executor docker/python-executor/
```

### Production

```bash
# Build the executor image (build-only profile; see the header of
# docker-compose.prod.yml for the full first-start steps)
docker compose -f docker-compose.prod.yml --profile build-only build

# Start the production stack
docker compose -f docker-compose.prod.yml up -d --build
```

## Monitoring

There is no health-check HTTP endpoint. Docker availability is enforced instead by a Django system check: `manage.py check` fails with `security.E002` when the Docker daemon is unreachable.

### Metrics

Monitor these key metrics:

- Code execution success rate
- Average execution time
- Memory usage patterns
- Container creation/destruction rate
- Cache hit rates

### Logging

Docker executor logs include:

- Execution requests and results
- Security violations
- Performance metrics
- Error details

## Troubleshooting

### Common Issues

#### Docker Not Available

Code execution has no fallback: with Docker down, `manage.py check` fails with `security.E002` and the execute endpoint answers 503.
**Solution**: Ensure Docker is installed and the daemon is running.

#### Image Build Failures
```
Error: Failed to build Docker image
```
**Solution**: Check Dockerfile syntax and build context permissions.

#### Container Timeout
```
Error: Container execution failed: timeout
```
**Solution**: Code may have infinite loops or be too complex for time limit.

#### Time or Memory Limit Exceeded
```
Error: Time or memory limit exceeded
```
**Solution**: The kernel killed the run for using too much memory or CPU time; the exit code does not say which.

### Debug Mode

Enable debug logging:

```python
import logging
logging.getLogger('apps.learning.docker_executor').setLevel(logging.DEBUG)
```

### Performance Tuning

- Executor limits are hardcoded (see Configuration); changing them means editing `apps/learning/docker_executor.py`
- Monitor cache hit rates and adjust cache timeouts
- Scale container resources based on concurrent usage
- Use Redis for caching in production

## Testing

The backend tests mock the code executor, but the Docker daemon must be running or `manage.py test` fails the `security.E002` system check. Every `manage.py` command needs the settings prefix shown here.

### Executor Tests

```bash
DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py test apps.learning.tests.test_docker_executor
```

### API Tests

```bash
DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py test apps.api.tests.test_code_execution_endpoints apps.api.tests.test_code_execution_limits apps.api.tests.test_code_execution_security
```

## Security Audit

The code execution system has been designed with security as a top priority:

- ✅ Network isolation
- ✅ Filesystem restrictions
- ✅ Resource limits
- ✅ Code pattern analysis
- ✅ Non-root execution
- ✅ Timeout protection
- ✅ Memory limits
- ✅ Process limits

Regular security audits should be performed to ensure continued protection against new attack vectors.
