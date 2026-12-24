# Python Code Execution Environment
# Secure, isolated container for running student code
#
# Build it with ./build.sh, which tags it with a hash of this file and
# execute_code.py. The app asks for exactly that tag and never builds it.
#
# The base is pinned by digest, so a security fix in it arrives only when this
# line changes. To refresh: docker buildx imagetools inspect python:3.13-slim
FROM python:3.13.18-slim-trixie@sha256:8ecf205d1da0963036b80808e1d91b2a92c6eb305ecf9e663b5b4934e33d0f1f

# Set environment variables
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1

# Create a non-root user for security
RUN groupadd -r coderunner && useradd -r -g coderunner coderunner

# No packages are installed, from apt or from PyPI: execute_code.py lets
# learner code import ten standard-library modules and nothing else, so a
# package here would only be something to attack. pip has no use either.
RUN python -m pip uninstall --yes --root-user-action=ignore pip

# Create necessary directories
RUN mkdir -p /app/code /app/output /app/tests
RUN chown -R coderunner:coderunner /app

# Set working directory
WORKDIR /app

# Copy the code execution script
COPY execute_code.py /app/execute_code.py
RUN chmod +x /app/execute_code.py

# Switch to non-root user
USER coderunner

# Set resource limits (will be overridden by Docker run command)
# Memory: 128MB, CPU: 0.5 cores, Time: 30 seconds
ENV MEMORY_LIMIT=128m
ENV CPU_LIMIT=0.5
ENV TIME_LIMIT=30

# Default command
CMD ["python", "/app/execute_code.py"]
