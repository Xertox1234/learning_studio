"""
Base Django settings for Learning Studio.
This file contains settings common to all environments.
"""

import logging
from datetime import timedelta
from pathlib import Path
from typing import Any

from decouple import Csv, config

# Build paths inside the project like this: BASE_DIR / 'subdir'.
BASE_DIR = Path(__file__).resolve().parent.parent.parent

# SECURITY WARNING: keep the secret key used in production secret!
# SECRET_KEY is REQUIRED and must be set via environment variable
# Generate a secure key with: python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
SECRET_KEY = config("SECRET_KEY", default="")

# Validate SECRET_KEY
INSECURE_SECRET_KEYS = [
    "django-insecure-y4xd$t)8(&zs6%2a186=wnscue&d@4h0s6(vw3+ovv_idptyl=",
    "your-super-secret-key-here",
    "your-super-secret-key-here-REPLACE-THIS",
    "REPLACE_WITH_GENERATED_KEY",
    "",
]

if not SECRET_KEY or SECRET_KEY in INSECURE_SECRET_KEYS:
    error_message = """
    ╔══════════════════════════════════════════════════════════════════╗
    ║  SECURITY ERROR: SECRET_KEY not configured or insecure           ║
    ╚══════════════════════════════════════════════════════════════════╝

    The SECRET_KEY environment variable is required and must be set to
    a secure, random value. This key is used for:
    - Cryptographic signing of session cookies
    - JWT token generation and validation
    - Password reset tokens
    - CSRF protection

    🔐 To generate a secure SECRET_KEY, run:

        python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"

    Then add it to your .env file:

        SECRET_KEY=<generated-key-here>

    ⚠️  NEVER commit the SECRET_KEY to version control!
    ⚠️  Use different keys for development and production!
    """
    raise ValueError(error_message)

# SECURITY WARNING: don't run with debug turned on in production!
# Off unless asked for; development.py turns it on.
DEBUG = config("DEBUG", default=False, cast=bool)

ALLOWED_HOSTS = config(
    "ALLOWED_HOSTS", default="localhost,127.0.0.1", cast=lambda v: [s.strip() for s in v.split(",")]
)

# Application definition
DJANGO_APPS = [
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.sites",
    "django.contrib.humanize",
    # Wagtail's PostgreSQL search backend (SearchVectorField, GinIndex) needs it.
    "django.contrib.postgres",
]

THIRD_PARTY_APPS = [
    # Wagtail CMS
    "wagtail.contrib.forms",
    "wagtail.contrib.redirects",
    # wagtail-ai 3 registers an admin setting; without this app the admin
    # sidebar fails to reverse 'wagtailsettings:edit' on every page.
    "wagtail.contrib.settings",
    "wagtail.embeds",
    "wagtail.sites",
    "wagtail.users",
    "wagtail.snippets",
    "wagtail.documents",
    "wagtail.images",
    "wagtail.search",
    "wagtail.admin",
    "wagtail",
    "modelcluster",
    "taggit",
    # Wagtail AI
    "wagtail_ai",
    # Real-time WebSocket support
    "channels",
    # Authentication
    "allauth",
    "allauth.account",
    "allauth.socialaccount",
    # API
    "rest_framework",
    "rest_framework_simplejwt",
    "rest_framework_simplejwt.token_blacklist",
    "drf_spectacular",
    # Security
    "corsheaders",
    "csp",
]

LOCAL_APPS = [
    "apps.users",
    "apps.learning",
    "apps.api",
    "apps.blog",
    "apps.frontend",
    "apps.projects",
    "apps.billing",
]

# Forum: the shared package, then this project's integration. forum_host must
# come after wagtail_forum (its post-migrate bootstrap needs the package's
# permission rows).
FORUM_APPS = [
    "wagtail_forum",
    "apps.forum_host",
]

INSTALLED_APPS = DJANGO_APPS + THIRD_PARTY_APPS + LOCAL_APPS + FORUM_APPS

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",
    "django.middleware.security.SecurityMiddleware",
    "csp.middleware.CSPMiddleware",
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    # Gives React-only visitors the CSRF cookie that cookie logins need.
    "apps.api.middleware.csrf_cookie.ApiCsrfCookieMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "allauth.account.middleware.AccountMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
    # Serves the React app for a 404 under a React route. Above the redirect
    # middleware so that redirects editors make are applied first.
    "apps.frontend.middleware.ReactAppFallbackMiddleware",
    "wagtail.contrib.redirects.middleware.RedirectMiddleware",
    # Turns a Ratelimited raised outside DRF into RATELIMIT_VIEW's 429.
    "django_ratelimit.middleware.RatelimitMiddleware",
]

ROOT_URLCONF = "learning_community.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [
            BASE_DIR / "templates",
        ],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.debug",
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
                "wagtail.contrib.settings.context_processors.settings",
                "apps.frontend.context.site_features",
            ],
        },
    },
]

WSGI_APPLICATION = "learning_community.wsgi.application"

# Database: PostgreSQL only. The forum package's migrations and search, and the
# row locks the enrollment and soft-delete code relies on, do not work on
# SQLite. The defaults reach a local server over its unix socket as the
# current OS user; set DB_HOST / DB_USER / DB_PASSWORD for anything else.
# `apps.forum_host.checks` refuses to start on any other engine.
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": config("DB_NAME", default="learning_studio"),
        "USER": config("DB_USER", default=""),
        "PASSWORD": config("DB_PASSWORD", default=""),
        "HOST": config("DB_HOST", default=""),
        "PORT": config("DB_PORT", default=""),
    }
}

# Custom User Model
AUTH_USER_MODEL = "users.User"

# Password validation
AUTH_PASSWORD_VALIDATORS = [
    {
        "NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.MinimumLengthValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.CommonPasswordValidator",
    },
    {
        "NAME": "django.contrib.auth.password_validation.NumericPasswordValidator",
    },
]

# Internationalization
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_I18N = True
USE_TZ = True

# Static files (CSS, JavaScript, Images)
STATIC_URL = "/static/"

# File storage. Environment settings override the 'staticfiles' entry.
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage"},
}
STATIC_ROOT = BASE_DIR / "staticfiles"
STATICFILES_DIRS = [
    BASE_DIR / "static",
]
# Where `npm run build` in frontend/ writes the React app (build.outDir in
# frontend/vite.config.js). Not in git: the Docker images build it, and a
# fresh checkout has none until that command is run. It must stay inside
# STATICFILES_DIRS, because the page it holds loads its files from
# STATIC_URL + 'react/'.
REACT_BUILD_DIR = BASE_DIR / "static" / "react"

# Media files
MEDIA_URL = "/media/"
MEDIA_ROOT = BASE_DIR / "media"

# 🔒 SECURITY: File Upload Settings (CVE-2024-FILE-001)
# Maximum file size for in-memory uploads (5 MB)
# Files larger than this will be streamed to disk
FILE_UPLOAD_MAX_MEMORY_SIZE = 5 * 1024 * 1024  # 5 MB

# Maximum total request size (10 MB) - prevents memory exhaustion
DATA_UPLOAD_MAX_MEMORY_SIZE = 10 * 1024 * 1024  # 10 MB

# Maximum number of form fields (prevents memory exhaustion attacks)
DATA_UPLOAD_MAX_NUMBER_FIELDS = 1000

# Site ID for Django Sites framework
SITE_ID = 1

# Django Allauth Configuration
AUTHENTICATION_BACKENDS = [
    # Subclasses ModelBackend, so permissions still work. Plain ModelBackend is
    # not listed: it would retry a refused sign-in by exact username, past
    # the account the lockout chose (apps.users.login_lockout.find_account).
    # A wrong password or an unknown identifier raises PermissionDenied there,
    # so allauth's backend below does not retry it. An inactive account with
    # the right password returns None and does reach allauth's backend, whose
    # inactive-account page depends on that.
    "apps.users.backends.EmailOrUsernameModelBackend",
    "allauth.account.auth_backends.AuthenticationBackend",
]

# Updated Allauth settings (new format)
ACCOUNT_LOGIN_METHODS = {"email", "username"}
# Every sign-up needs consent to the terms and privacy policy. The API register
# view checks it itself; allauth's sign-up page gets the box from this form;
# social sign-up has no place to ask, so it is closed.
ACCOUNT_SIGNUP_FORM_CLASS = "apps.users.forms.ConsentSignupForm"
ACCOUNT_FORMS = {"reset_password": "apps.users.reset_form.AnyCaseResetPasswordForm"}
SOCIALACCOUNT_ADAPTER = "apps.users.adapters.ClosedSignupSocialAccountAdapter"
ACCOUNT_ADAPTER = "apps.users.adapters.AccountAdapter"
ACCOUNT_SIGNUP_FIELDS = ["email*", "username*", "password1*", "password2*"]
# A password reset link works for one day, as its page and templates say.
PASSWORD_RESET_TIMEOUT = 24 * 60 * 60
ACCOUNT_EMAIL_VERIFICATION = config("ACCOUNT_EMAIL_VERIFICATION", default="mandatory")

# Email Configuration. development.py and production.py each name their own
# EMAIL_BACKEND; the environment variable counts only for other settings modules.
EMAIL_BACKEND = config("EMAIL_BACKEND", default="django.core.mail.backends.console.EmailBackend")
EMAIL_HOST = config("EMAIL_HOST", default="localhost")
EMAIL_PORT = config("EMAIL_PORT", default=587, cast=int)
EMAIL_USE_TLS = config("EMAIL_USE_TLS", default=True, cast=bool)
EMAIL_HOST_USER = config("EMAIL_HOST_USER", default="")
EMAIL_HOST_PASSWORD = config("EMAIL_HOST_PASSWORD", default="")
# Seconds. Without it, a mail server that hangs holds the request for ever.
EMAIL_TIMEOUT = config("EMAIL_TIMEOUT", default=10, cast=int)
DEFAULT_FROM_EMAIL = config("DEFAULT_FROM_EMAIL", default="noreply@pythonlearning.studio")

# Login/Logout URLs
LOGIN_URL = "/accounts/login/"
LOGIN_REDIRECT_URL = "/"
LOGOUT_REDIRECT_URL = "/"

# Django REST Framework Configuration
REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        # 🔒 SECURITY: Cookie-based JWT authentication (CVE-2024-JWT-003)
        # Primary: Read JWT from httpOnly cookie (XSS-proof)
        # Fallback: Read JWT from Authorization header (API clients, testing)
        "apps.api.authentication.JWTCookieAuthentication",
        "rest_framework.authentication.SessionAuthentication",
    ],
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_PAGINATION_CLASS": "apps.api.pagination.StandardResultsSetPagination",
    "DEFAULT_SCHEMA_CLASS": "drf_spectacular.openapi.AutoSchema",
    # Answers a rate-limited request with 429 instead of DRF's default 403.
    "EXCEPTION_HANDLER": "apps.api.exceptions.api_exception_handler",
    # How many reverse proxies sit in front of the app. Rate limits for
    # signed-out visitors are counted per client address, which DRF reads
    # from X-Forwarded-For only when it knows how many proxies to trust.
    # 0 = no proxy: use the connecting address and ignore the header, which
    # a client could otherwise change on every request to dodge the limit.
    # production.py defaults this to 1.
    "NUM_PROXIES": config("NUM_PROXIES", default=0, cast=int),
    # 🔒 SECURITY: Rate limiting for file uploads (CWE-400, CVE-2024-FILE-001)
    "DEFAULT_THROTTLE_RATES": {
        "file_upload": "10/minute",  # Limit file uploads to prevent abuse
        "projects": "300/minute",  # Project and file autosave (apps/api/views/projects.py)
        "project_chat": "6/minute",  # Project AI chat messages (apps/api/views/project_chat.py)
        # Forum API (see apps/forum_host/throttling.py)
        # Counted per user, or per IP for guests. Reads are loose because
        # pages poll, and because a classroom of guests can share one IP.
        "forum_read": "240/minute",
        "forum_search": "30/minute",
        "forum_light": "120/minute",
        "forum_write": "20/minute",
        "forum_message": "10/minute",
        "forum_upload": "10/minute",
        "forum_report": "5/minute",
        "forum_unlock": "5/minute",
    },
    # Only acts on forum API routes; everything else passes.
    "DEFAULT_THROTTLE_CLASSES": [
        "apps.forum_host.throttling.ForumRateThrottle",
    ],
}

# JWT Configuration
# How long the phone app stays signed in without being opened. It keeps its
# refresh token in the phone's own secure storage, and people expect an app to
# remember them, so this is longer than the website's week.
APP_REFRESH_TOKEN_LIFETIME = timedelta(days=60)

SIMPLE_JWT = {
    # Token lifetimes
    "ACCESS_TOKEN_LIFETIME": timedelta(minutes=15),  # Short-lived access tokens
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),  # Weekly refresh tokens
    "SLIDING_TOKEN_LIFETIME": timedelta(minutes=5),
    "SLIDING_TOKEN_REFRESH_LIFETIME": timedelta(days=1),
    # Token rotation and blacklisting
    "ROTATE_REFRESH_TOKENS": True,  # Generate new refresh token on refresh
    "BLACKLIST_AFTER_ROTATION": True,  # Blacklist old refresh tokens
    "UPDATE_LAST_LOGIN": True,  # Update user's last_login field
    # 🔒 SECURITY: every token carries a hash of the password it was issued under,
    # so changing or resetting a password signs out every other device. The
    # refresh view makes the same check (CookieTokenRefreshSerializer).
    "CHECK_REVOKE_TOKEN": True,
    # 🔒 SECURITY: httpOnly Cookie Storage (CVE-2024-JWT-003)
    # Tokens stored in httpOnly cookies are NOT accessible to JavaScript,
    # preventing XSS-based token theft
    "AUTH_COOKIE": "access_token",  # Cookie name for access token
    "AUTH_COOKIE_REFRESH": "refresh_token",  # Cookie name for refresh token
    "AUTH_COOKIE_SECURE": not DEBUG,  # HTTPS only unless DEBUG is asked for
    "AUTH_COOKIE_HTTP_ONLY": True,  # Not accessible to JavaScript
    "AUTH_COOKIE_SAMESITE": "Lax",  # CSRF protection
    "AUTH_COOKIE_PATH": "/",  # The access token goes with every API request
    # The refresh token lasts a week, so the browser sends it only to the auth
    # endpoints; refresh and logout are the two that read it.
    "AUTH_COOKIE_REFRESH_PATH": "/api/v1/auth/",
    "AUTH_COOKIE_DOMAIN": None,  # Same domain only
    # Signing settings
    "ALGORITHM": "HS256",
    "SIGNING_KEY": SECRET_KEY,
    "VERIFYING_KEY": None,
    "AUDIENCE": None,
    "ISSUER": None,
    "JSON_ENCODER": None,
    "JWK_URL": None,
    "LEEWAY": 0,
    # Token structure
    "AUTH_HEADER_TYPES": ("Bearer",),
    "AUTH_HEADER_NAME": "HTTP_AUTHORIZATION",
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
    "USER_AUTHENTICATION_RULE": "rest_framework_simplejwt.authentication.default_user_authentication_rule",
    # Token classes
    "AUTH_TOKEN_CLASSES": ("rest_framework_simplejwt.tokens.AccessToken",),
    "TOKEN_TYPE_CLAIM": "token_type",
    "TOKEN_USER_CLASS": "rest_framework_simplejwt.models.TokenUser",
    # Claims
    "JTI_CLAIM": "jti",
    "SLIDING_TOKEN_REFRESH_EXP_CLAIM": "refresh_exp",
    # Token validation
    "TOKEN_OBTAIN_SERIALIZER": "rest_framework_simplejwt.serializers.TokenObtainPairSerializer",
    "TOKEN_REFRESH_SERIALIZER": "rest_framework_simplejwt.serializers.TokenRefreshSerializer",
    "TOKEN_VERIFY_SERIALIZER": "rest_framework_simplejwt.serializers.TokenVerifySerializer",
    "TOKEN_BLACKLIST_SERIALIZER": "rest_framework_simplejwt.serializers.TokenBlacklistSerializer",
    "SLIDING_TOKEN_OBTAIN_SERIALIZER": "rest_framework_simplejwt.serializers.TokenObtainSlidingSerializer",
    "SLIDING_TOKEN_REFRESH_SERIALIZER": "rest_framework_simplejwt.serializers.TokenRefreshSlidingSerializer",
}

# API Documentation
SPECTACULAR_SETTINGS = {
    "TITLE": "Learning Studio API",
    "DESCRIPTION": "API for Learning Studio - AI-powered programming education platform",
    "VERSION": "1.0.0",
    "SERVE_INCLUDE_SCHEMA": False,
}

# Wagtail Settings
WAGTAIL_SITE_NAME = "Learning Studio"
WAGTAILADMIN_BASE_URL = config("WAGTAILADMIN_BASE_URL", default="http://localhost:8000")

# Logging Configuration
LOGGING: dict[str, Any] = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "verbose": {
            "format": "{levelname} {asctime} {module} {message}",
            "style": "{",
        },
        "simple": {
            "format": "{levelname} {message}",
            "style": "{",
        },
    },
    "handlers": {
        "file": {
            "level": "INFO",
            "class": "logging.FileHandler",
            "filename": BASE_DIR / "logs" / "django.log",
            "formatter": "verbose",
        },
        "console": {
            "level": "DEBUG",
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
        # 🔒 SECURITY: File upload security events (CVE-2024-FILE-001)
        "apps.api.validators": {
            "handlers": ["console", "file"],
            "level": "WARNING",
            "propagate": False,
        },
        "apps.users.validators": {
            "handlers": ["console", "file"],
            "level": "WARNING",
            "propagate": False,
        },
    },
}

# Security Settings (base level)
SECURE_BROWSER_XSS_FILTER = True
SECURE_CONTENT_TYPE_NOSNIFF = True
X_FRAME_OPTIONS = "DENY"

# Code Execution Security
# 🔒 CRITICAL SECURITY SETTING: Require Docker for all code execution
# This prevents the dangerous exec() fallback (CVE-2024-EXEC-001)
CODE_EXECUTION_REQUIRE_DOCKER = config("CODE_EXECUTION_REQUIRE_DOCKER", default=True, cast=bool)

# Whether this site runs learners' Python at all. Off, "Run" answers 503 and says so,
# and nothing asks for Docker: for a host that cannot start containers. It is a
# switch, not a fallback: no code runs anywhere while it is off.
CODE_EXECUTION_ENABLED = config("CODE_EXECUTION_ENABLED", default=True, cast=bool)

# The playground and the project workspace. Off, their pages are not served and nothing
# links to them (apps/frontend/views.py tells the React app).
PLAYGROUND_ENABLED = config("PLAYGROUND_ENABLED", default=True, cast=bool)

# Project workspace limits: projects per learner, files per project, characters per file.
PROJECTS_MAX_PER_USER = 20
PROJECTS_MAX_FILES = 20
PROJECTS_MAX_FILE_CHARS = 100_000

# Session Configuration
SESSION_COOKIE_AGE = 86400  # 24 hours
SESSION_SAVE_EVERY_REQUEST = True
SESSION_COOKIE_SAMESITE = "Lax"
SESSION_COOKIE_SECURE = not DEBUG  # HTTPS only unless DEBUG is asked for

# CSRF Protection for Cookie-Based Authentication
# Its own name, because browsers share cookies between every port of a host. Another Django
# project on localhost, using the default "csrftoken", could leave one that JavaScript cannot
# read, and every write here was then refused. frontend/src/utils/csrfCookie.ts has it too.
CSRF_COOKIE_NAME = "learning_studio_csrftoken"
CSRF_COOKIE_SAMESITE = "Lax"
CSRF_COOKIE_SECURE = not DEBUG  # HTTPS only unless DEBUG is asked for
CSRF_COOKIE_HTTPONLY = False  # CSRF token needs to be read by JavaScript for API calls
CSRF_TRUSTED_ORIGINS = [
    "http://localhost:3000",
    "http://localhost:3001",
    "http://127.0.0.1:3000",
    "http://127.0.0.1:3001",
]

# Cache Configuration (will be overridden in environment-specific settings)
CACHES: dict[str, Any] = {
    "default": {
        "BACKEND": "django.core.cache.backends.locmem.LocMemCache",
    }
}

# Rate Limiting Configuration
RATELIMIT_ENABLE = config("RATELIMIT_ENABLE", default=True, cast=bool)
RATELIMIT_USE_CACHE = "default"
RATELIMIT_VIEW = "apps.api.mixins.ratelimited"
# key="ip" reads the client address through NUM_PROXIES, as the DRF
# throttles do. Left unset it reads REMOTE_ADDR, which behind the production
# proxy is the proxy's address, so everyone would share one counter.
RATELIMIT_IP_META_KEY = "apps.api.client_address.client_ip"

# Rate limiting settings
RATE_LIMIT_SETTINGS = {
    "LOGIN_ATTEMPTS": config("RATE_LIMIT_LOGIN", default="5/m", cast=str),  # 5 attempts per minute
    "REGISTRATION_ATTEMPTS": config(
        "RATE_LIMIT_REGISTER", default="3/m", cast=str
    ),  # 3 attempts per minute
    "FORUM_POSTS": config(
        "RATE_LIMIT_FORUM_POSTS", default="10/m", cast=str
    ),  # 10 posts per minute
    "CODE_EXECUTION": config(
        "RATE_LIMIT_CODE_EXEC", default="20/m", cast=str
    ),  # 20 code executions per minute
    "AI_REQUESTS": config("RATE_LIMIT_AI", default="30/h", cast=str),  # 30 AI requests per hour
}

# OpenAI API Key for AI features
OPENAI_API_KEY = config("OPENAI_API_KEY", default="")

# The tutor robot's chat (apps/api/services/tutor.py) talks to OpenRouter.
# Without a key the chat answers 503 and the rest of the site is unaffected.
OPENROUTER_API_KEY = config("OPENROUTER_API_KEY", default="")
# Tried in order: the second model answers when the first is down.
TUTOR_MODELS = config(
    "TUTOR_MODELS",
    default="anthropic/claude-haiku-5.5,deepseek/deepseek-v4.1-flash",
    cast=Csv(),
)
# Messages one learner may send the tutor in a day (UTC).
TUTOR_DAILY_LIMIT = config("TUTOR_DAILY_LIMIT", default=50, cast=int)

# The project workspace's AI chat (apps/api/services/project_chat.py), same key.
# Tried in order, as TUTOR_MODELS.
PROJECT_CHAT_MODELS = config(
    "PROJECT_CHAT_MODELS",
    default="anthropic/claude-haiku-5.5,deepseek/deepseek-v4.1-flash",
    cast=Csv(),
)
# Messages one learner may send the project chat in a day (UTC), failed ones included.
PROJECT_CHAT_DAILY_LIMIT = config("PROJECT_CHAT_DAILY_LIMIT", default=30, cast=int)
# Output tokens one reply may use (roughly 30,000 characters of files).
PROJECT_CHAT_MAX_TOKENS = config("PROJECT_CHAT_MAX_TOKENS", default=8000, cast=int)
# Seconds to wait for the model; each call holds a web server thread meanwhile.
PROJECT_CHAT_TIMEOUT = config("PROJECT_CHAT_TIMEOUT", default=60, cast=int)
# Chat calls in flight across the site, so other requests keep free threads.
PROJECT_CHAT_MAX_CONCURRENT = config("PROJECT_CHAT_MAX_CONCURRENT", default=3, cast=int)
# Characters of project file content the model is shown, all files together.
PROJECT_CHAT_CONTEXT_CHARS = config("PROJECT_CHAT_CONTEXT_CHARS", default=60000, cast=int)

# Stripe payments (apps/billing). Without STRIPE_SECRET_KEY every billing
# endpoint but the webhook answers 503; STRIPE_WEBHOOK_SECRET verifies webhooks.
STRIPE_SECRET_KEY = config("STRIPE_SECRET_KEY", default="")
STRIPE_WEBHOOK_SECRET = config("STRIPE_WEBHOOK_SECRET", default="")
# Comma-separated Stripe Price ids offered at checkout.
STRIPE_PRICE_IDS: list[str] = [
    p.strip() for p in config("STRIPE_PRICE_IDS", default="").split(",") if p.strip()
]
STRIPE_AUTOMATIC_TAX = config("STRIPE_AUTOMATIC_TAX", default=False, cast=bool)
# Where Stripe sends the learner back to (no trailing slash).
FRONTEND_BASE_URL = config("FRONTEND_BASE_URL", default="http://localhost:3000").rstrip("/")

# Wagtail AI Configuration
WAGTAIL_AI = {
    # wagtail-ai 3 reads PROVIDERS for the editor features in the Wagtail admin.
    "PROVIDERS": {
        "default": {
            "provider": "openai",
            "model": "gpt-4o-mini",
            "api_key": OPENAI_API_KEY,
        },
    },
    # wagtail-ai's own admin views still read the legacy BACKENDS for text
    # completion and image descriptions (TEXT_COMPLETION_BACKEND and
    # IMAGE_DESCRIPTION_BACKEND below name its entries).
    "BACKENDS": {
        "default": {
            "CLASS": "wagtail_ai.ai.openai.OpenAIBackend",
            "CONFIG": {
                "MODEL_ID": "gpt-4",
                "TOKEN_LIMIT": 2000,
            },
        },
        "vision": {
            "CLASS": "wagtail_ai.ai.openai.OpenAIBackend",
            "CONFIG": {
                "MODEL_ID": "gpt-4-vision-preview",
                "TOKEN_LIMIT": 300,
            },
        },
    },
    "TEXT_COMPLETION_BACKEND": "default",
    "IMAGE_DESCRIPTION_BACKEND": "vision",
    "IMAGE_DESCRIPTION_PROMPT": "Generate a concise, educational alt-text description for this programming-related image.",
}

# Django Channels Configuration for Real-time Updates
ASGI_APPLICATION = "learning_community.asgi.application"


def channel_layer_hosts(redis_url: str, host: str, port: int) -> list[str | tuple[str, int]]:
    """The Redis server for the channel layer.

    REDIS_URL wins when set: production sets only that one, with the password
    in it, for the cache. REDIS_HOST and REDIS_PORT are the older fallback.
    """
    if redis_url:
        return [redis_url]
    return [(host, port)]


# Channel Layers (Redis). Nothing sends on it yet: there are no websocket
# consumers, and production serves WSGI.
CHANNEL_LAYERS = {
    "default": {
        "BACKEND": "channels_redis.core.RedisChannelLayer",
        "CONFIG": {
            "hosts": channel_layer_hosts(
                config("REDIS_URL", default=""),
                config("REDIS_HOST", default="127.0.0.1"),
                config("REDIS_PORT", default=6379, cast=int),
            ),
            "capacity": 1500,  # Maximum messages to store
            "expiry": 60,  # Message expiry in seconds
        },
    },
}

# WebSocket settings
WEBSOCKET_ACCEPT_ALL = config("WEBSOCKET_ACCEPT_ALL", default=True, cast=bool)
WEBSOCKET_HEARTBEAT_INTERVAL = config("WEBSOCKET_HEARTBEAT_INTERVAL", default=30, cast=int)
WEBSOCKET_MESSAGE_MAX_SIZE = config(
    "WEBSOCKET_MESSAGE_MAX_SIZE", default=64 * 1024, cast=int
)  # 64KB

# Sentry Error Tracking and Performance Monitoring
SENTRY_DSN = config("SENTRY_DSN", default="")
SENTRY_TRACES_SAMPLE_RATE = config("SENTRY_TRACES_SAMPLE_RATE", default=0.1, cast=float)
SENTRY_PROFILES_SAMPLE_RATE = config("SENTRY_PROFILES_SAMPLE_RATE", default=0.1, cast=float)


def drop_events_in_debug(event: Any, hint: dict[str, Any]) -> Any:
    """Sentry's before_send: send nothing while DEBUG is on or tests run.

    Reads the settings in use, not this module's own DEBUG, which
    development.py and production.py replace after this file has run. The test
    runner turns DEBUG off, hence TESTING (development.py) as well.
    """
    from django.conf import settings

    return None if settings.DEBUG or getattr(settings, "TESTING", False) else event


if SENTRY_DSN:
    import sentry_sdk
    from sentry_sdk.integrations.celery import CeleryIntegration
    from sentry_sdk.integrations.django import DjangoIntegration
    from sentry_sdk.integrations.logging import LoggingIntegration
    from sentry_sdk.integrations.redis import RedisIntegration

    sentry_sdk.init(
        dsn=SENTRY_DSN,
        integrations=[
            DjangoIntegration(
                transaction_style="url",
                middleware_spans=True,
                signals_spans=True,
                cache_spans=True,
            ),
            RedisIntegration(),
            CeleryIntegration(
                monitor_beat_tasks=True,
                propagate_traces=True,
            ),
            LoggingIntegration(
                level=logging.INFO,
                event_level=logging.ERROR,
            ),
        ],
        # Performance monitoring
        traces_sample_rate=SENTRY_TRACES_SAMPLE_RATE,
        profiles_sample_rate=SENTRY_PROFILES_SAMPLE_RATE,
        # Send default PII (Personally Identifiable Information)
        send_default_pii=False,
        # Environment
        environment=config("ENVIRONMENT", default="development"),
        # Release tracking
        release=config("SENTRY_RELEASE", default=None),
        # Error handling
        attach_stacktrace=True,
        max_breadcrumbs=50,
        before_send=drop_events_in_debug,
    )
