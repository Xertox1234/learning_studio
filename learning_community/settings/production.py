"""
Production settings for Learning Studio.
"""

import os

from .base import *
from .content_security_policy import production_policy

# SECURITY WARNING: don't run with debug turned on in production!
DEBUG = False

# base.py computes this from its own DEBUG, which the environment can turn on,
# so set it here: JWT cookies must always be HTTPS-only in production.
SIMPLE_JWT = {**SIMPLE_JWT, "AUTH_COOKIE_SECURE": True}

# Note: SECRET_KEY validation is handled in base.py
# It's required and must be set via environment variable

ALLOWED_HOSTS = config("ALLOWED_HOSTS", cast=lambda v: [s.strip() for s in v.split(",")])

# Database
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": config("DB_NAME"),
        "USER": config("DB_USER"),
        "PASSWORD": config("DB_PASSWORD"),
        "HOST": config("DB_HOST", default="db"),
        "PORT": config("DB_PORT", default="5432"),
        "CONN_MAX_AGE": 60,
        "OPTIONS": {
            "sslmode": "prefer",
        },
    }
}

# Cache Configuration (Redis with optimizations)
CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": config("REDIS_URL", default="redis://redis:6379/0"),
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            # Note: HiredisParser is used automatically if hiredis is installed
            "CONNECTION_POOL_CLASS_KWARGS": {
                "max_connections": 50,  # Increased for better concurrency
                "retry_on_timeout": True,
            },
            "SOCKET_CONNECT_TIMEOUT": 5,
            "SOCKET_TIMEOUT": 5,
            "PICKLE_VERSION": -1,  # Use latest pickle protocol
            "COMPRESSOR": "django_redis.compressors.zlib.ZlibCompressor",  # Compress large values
        },
        "KEY_PREFIX": "learning_studio",  # Match development prefix
        "VERSION": 1,  # Increment to invalidate all caches on deployment
        "TIMEOUT": 300,  # 5 minutes default
    }
}

# Session configuration
SESSION_ENGINE = "django.contrib.sessions.backends.cache"
SESSION_CACHE_ALIAS = "default"
SESSION_COOKIE_AGE = 86400  # 24 hours
SESSION_COOKIE_SECURE = True
SESSION_COOKIE_HTTPONLY = True
SESSION_COOKIE_SAMESITE = "Lax"

# CSRF configuration
CSRF_COOKIE_SECURE = True
# 🔒 SECURITY NOTE: CSRF cookie must NOT be httpOnly for API usage
# JavaScript needs to read this cookie to include CSRF token in request headers
# Security comes from SameSite attribute and requirement for token in both cookie AND header
CSRF_COOKIE_HTTPONLY = False  # Must be False for React frontend to read CSRF token
CSRF_COOKIE_SAMESITE = "Lax"

# CORS configuration (production)
CORS_ALLOW_ALL_ORIGINS = False
CORS_ALLOWED_ORIGINS = config(
    "CORS_ALLOWED_ORIGINS",
    default="",
    cast=lambda v: [s.strip() for s in v.split(",") if s.strip()],
)
CORS_ALLOW_CREDENTIALS = True
CORS_ALLOWED_HEADERS = [
    "Accept",
    "Accept-Language",
    "Content-Language",
    "Content-Type",
    "Authorization",
    "X-CSRFToken",
    "X-Requested-With",
    "Origin",
]
CORS_EXPOSE_HEADERS = ["Content-Type", "Authorization"]

# CSRF trusted origins for cross-origin POSTs (e.g., SPA)
CSRF_TRUSTED_ORIGINS = config(
    "CSRF_TRUSTED_ORIGINS",
    default="",
    cast=lambda v: [s.strip() for s in v.split(",") if s.strip()],
)

# Security settings
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
SECURE_HSTS_SECONDS = 31536000  # 1 year
SECURE_HSTS_INCLUDE_SUBDOMAINS = True
SECURE_HSTS_PRELOAD = True
SECURE_SSL_REDIRECT = True
SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
# The host's health check comes over plain HTTP, and a redirect would fail it.
SECURE_REDIRECT_EXEMPT = [r"^healthz/$"]
# Production runs behind one reverse proxy (see the header above), so the
# client address for rate limits is the last entry of X-Forwarded-For.
# Set NUM_PROXIES to match if there are more hops (a CDN plus a proxy = 2).
REST_FRAMEWORK = {
    **REST_FRAMEWORK,
    "NUM_PROXIES": config("NUM_PROXIES", default=1, cast=int),
}
MIDDLEWARE = [*MIDDLEWARE, "learning_community.body_limit.BodyLimitMiddleware"]
# Railway's edge gives the client address in X-Real-IP, which it overwrites, and promises no
# fixed number of proxies. Set this only there: elsewhere a visitor could send the header.
# First, so that everything after it reads the right address. Needs NUM_PROXIES=1.
if config("CLIENT_IP_FROM_X_REAL_IP", default=False, cast=bool):
    MIDDLEWARE = ["learning_community.real_ip.RealIPMiddleware", *MIDDLEWARE]
SECURE_REFERRER_POLICY = "strict-origin-when-cross-origin"
SECURE_CROSS_ORIGIN_OPENER_POLICY = "same-origin"

# Content Security Policy (django-csp); the directives live in
# content_security_policy.py so tests can read them.
# Uploaded files: on this server's disk, or in a Cloudflare R2 bucket when R2_BUCKET is set.
# R2_PUBLIC_HOST is the bucket's own public address, without https:// (media.example.com).
R2_BUCKET = config("R2_BUCKET", default="")
R2_PUBLIC_HOST = config("R2_PUBLIC_HOST") if R2_BUCKET else ""

CONTENT_SECURITY_POLICY = production_policy(
    CORS_ALLOWED_ORIGINS, media_origin=f"https://{R2_PUBLIC_HOST}" if R2_PUBLIC_HOST else ""
)

# Static files (CSS, JavaScript, Images)
STATIC_URL = "/static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    **STORAGES,
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedManifestStaticFilesStorage"},
}

# Media files
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"
if R2_BUCKET:
    MEDIA_URL = f"https://{R2_PUBLIC_HOST}/"
    STORAGES["default"] = {
        "BACKEND": "storages.backends.s3.S3Storage",
        "OPTIONS": {
            "bucket_name": R2_BUCKET,
            "endpoint_url": config("R2_ENDPOINT_URL"),
            "access_key": config("R2_ACCESS_KEY_ID"),
            "secret_key": config("R2_SECRET_ACCESS_KEY"),
            "region_name": "auto",
            "custom_domain": R2_PUBLIC_HOST,
            # Open to anyone with the address, as files under /media/ are.
            "querystring_auth": False,
            # A second file of the same name gets a new name, as on a disk.
            "file_overwrite": False,
            # A week in a visitor's browser, five minutes in Cloudflare's shared cache: a deleted
            # picture is served from there until its time is up.
            "object_parameters": {"CacheControl": "public, max-age=604800, s-maxage=300"},
        },
    }
    # Send a document through Wagtail, which checks who may read it, not as a link to the bucket.
    WAGTAILDOCS_SERVE_METHOD = "serve_view"

# Logging Configuration
LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {module} {process:d} {thread:d} {message}",
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {asctime} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "file": {
            "level": "INFO",
            "class": "logging.handlers.RotatingFileHandler",
            "filename": BASE_DIR / "logs" / "django.log",
            "maxBytes": 1024 * 1024 * 50,  # 50 MB
            "backupCount": 5,
            "formatter": "verbose",
        },
        "console": {
            "level": "INFO",
            "class": "logging.StreamHandler",
            "formatter": "simple",
        },
    },
    "root": {
        "handlers": ["console", "file"],
        "level": "INFO",
    },
    "loggers": {
        "django": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": False,
        },
        "apps": {
            "handlers": ["console", "file"],
            "level": "INFO",
            "propagate": False,
        },
    },
}

# Email Configuration
EMAIL_BACKEND = "django.core.mail.backends.smtp.EmailBackend"
EMAIL_HOST = config("EMAIL_HOST", default="smtp.gmail.com")
EMAIL_PORT = config("EMAIL_PORT", default=587, cast=int)
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=True, cast=bool)
EMAIL_HOST_USER = config("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = config("EMAIL_HOST_PASSWORD", default="")
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="noreply@pythonlearning.studio")

# Environment-specific settings
ENVIRONMENT = "production"

# Docker executor settings
DOCKER_EXECUTOR_ENABLED = config("DOCKER_EXECUTOR_ENABLED", default=True, cast=bool)
DOCKER_EXECUTOR_IMAGE = config("DOCKER_EXECUTOR_IMAGE", default="python-learning-studio-executor")
DOCKER_EXECUTOR_NETWORK = config("DOCKER_EXECUTOR_NETWORK", default="none")
DOCKER_EXECUTOR_MEMORY_LIMIT = config("DOCKER_EXECUTOR_MEMORY_LIMIT", default="256m")
DOCKER_EXECUTOR_CPU_LIMIT = config("DOCKER_EXECUTOR_CPU_LIMIT", default="0.5")
DOCKER_EXECUTOR_TIME_LIMIT = config("DOCKER_EXECUTOR_TIME_LIMIT", default=30, cast=int)

# Create logs directory if it doesn't exist
os.makedirs(BASE_DIR / "logs", exist_ok=True)
