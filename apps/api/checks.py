"""System check for the image that runs learners' code."""

from typing import Any

from django.conf import settings
from django.core.checks import CheckMessage, Warning, register

import docker
from apps.learning.docker_executor import DockerCodeExecutor

# Every manage.py command that runs the checks waits for this answer.
DOCKER_TIMEOUT_SECONDS = 5


@register()
def check_runner_image(app_configs: Any, **kwargs: Any) -> list[CheckMessage]:
    """
    Warn if the image that runs learners' code is not on the Docker host.

    Never an error: tests and migrations do not need the image. Never raises,
    since that would stop every manage.py command. Never builds or pulls.
    """
    if not settings.CODE_EXECUTION_ENABLED:
        return []
    if not getattr(settings, "CODE_EXECUTION_REQUIRE_DOCKER", True):
        return []

    client = None
    try:
        image = DockerCodeExecutor.image_reference()
        client = docker.from_env(timeout=DOCKER_TIMEOUT_SECONDS)
        client.images.get(image)
    except docker.errors.ImageNotFound:
        return [
            Warning(
                f"The code runner image {image} is missing",
                hint="Run docker/python-executor/build.sh on the Docker host. "
                "Until then, running code answers 503.",
                obj="code_execution",
                id="code_execution.W001",
            )
        ]
    except Exception as e:
        # Docker is down, refused the lookup or was too slow, or the image's
        # source files cannot be read. Whether Docker must be there is for
        # check_docker_availability (security.E002) to say, not this check.
        return [
            Warning(
                f"Could not check for the code runner image: {e}",
                hint="Running code answers 503 without Docker and the image that "
                "docker/python-executor/build.sh builds.",
                obj="code_execution",
                id="code_execution.W002",
            )
        ]
    finally:
        if client is not None:
            client.close()
    return []
