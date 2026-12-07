"""
Test settings with production's cache backend: django-redis, not local memory.

The rate limits, the sign-in lockout and the sessions keep their state in the
default cache, and production keeps that in Redis (production.py). The usual
test settings use local memory; CI also runs the tests that depend on the
cache with these settings, so they are checked against the backend that
production uses.

    REDIS_URL=redis://localhost:6379/15 python manage.py test <tests> \
        --settings=learning_community.settings.test_redis

The tests clear the cache, so point REDIS_URL at a database nothing else uses.
"""

from decouple import config

from .development import *  # noqa: F401,F403

CACHES = {
    "default": {
        "BACKEND": "django_redis.cache.RedisCache",
        "LOCATION": config("REDIS_URL", default="redis://localhost:6379/15"),
        # As production.py has them, so values are stored as production stores them.
        "OPTIONS": {
            "CLIENT_CLASS": "django_redis.client.DefaultClient",
            "COMPRESSOR": "django_redis.compressors.zlib.ZlibCompressor",
        },
        "KEY_PREFIX": "learning_studio_test",
    }
}
