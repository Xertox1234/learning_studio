# Django Application Dockerfile

# Frontend build stage: the React app. Its output is not in git.
FROM node:24-slim AS frontend

# vite.config.js writes the build to ../static/react, so frontend/ needs a
# parent directory to write into.
WORKDIR /build/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
# The type-check that `npm run build` runs first is the Frontend CI job's work.
RUN npx vite build

# Application stage
FROM python:3.13-slim

# Set environment variables
ENV PYTHONUNBUFFERED=1
ENV PYTHONDONTWRITEBYTECODE=1
ENV PIP_NO_CACHE_DIR=1

# Set work directory
WORKDIR /app

# Install system dependencies
RUN apt-get update && apt-get install -y \
    --no-install-recommends \
    build-essential \
    git \
    libpq-dev \
    libmagic1 \
    && rm -rf /var/lib/apt/lists/* \
    && apt-get clean

# Install Python dependencies
COPY requirements.txt /app/
RUN pip install --no-cache-dir -r requirements.txt

# Copy project
COPY . /app/

# The React app, where settings.REACT_BUILD_DIR and collectstatic look for it
COPY --from=frontend /build/static/react /app/static/react

# Create directories for media, static files and the log file the settings open
RUN mkdir -p /app/media /app/staticfiles /app/logs

# Collect static files. The settings will not load without a SECRET_KEY, and
# .env is not in the image (.dockerignore), so this one step gets a placeholder.
# It is not kept in the image: pass the real one at run time, for example with
# `docker run --env-file .env`.
RUN SECRET_KEY=build-only-placeholder-not-used-at-run-time-0123456789abcdef \
    python manage.py collectstatic --noinput --settings=learning_community.settings.base

# Create non-root user
RUN adduser --disabled-password --gecos '' appuser
RUN chown -R appuser:appuser /app
USER appuser

# Expose port
EXPOSE 8000

# Run the application
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000", "--settings=learning_community.settings.base"]
