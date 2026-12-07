"""
Caching strategies and utilities for API endpoints.

Provides decorators and utilities for:
- Response caching
- Queryset caching
- Method caching
- Cache invalidation
- Cache key management
"""

import functools
import hashlib
import json
import logging
from typing import Any, Callable, Optional

from django.conf import settings
from django.core.cache import cache
from django.db.models import QuerySet
from rest_framework.response import Response

logger = logging.getLogger(__name__)


class CacheKeyBuilder:
    """
    Utility class for building consistent cache keys.

    Usage:
        key = CacheKeyBuilder.build('courses', 'list', page=1, category='python')
    """

    NAMESPACE = "api_cache"
    VERSION = getattr(settings, "CACHE_VERSION", 1)

    @classmethod
    def build(cls, *parts: Any, **params: Any) -> str:
        """
        Build a cache key from parts and parameters.

        Args:
            *parts: Key parts (e.g., 'courses', 'list')
            **params: Additional parameters for the key

        Returns:
            str: Cache key
        """
        # Start with namespace and version
        key_parts = [cls.NAMESPACE, str(cls.VERSION)]

        # Add parts
        key_parts.extend(str(p) for p in parts)

        # Add sorted parameters for consistency
        if params:
            param_str = json.dumps(params, sort_keys=True, default=str)
            # The whole digest: a short prefix lets two parameter sets share a key,
            # and one caller would then be served the other's cached result.
            param_hash = hashlib.sha256(param_str.encode()).hexdigest()
            key_parts.append(param_hash)

        return ":".join(key_parts)

    @classmethod
    def build_user_key(cls, user_id: int, *parts: Any, **params: Any) -> str:
        """
        Build a user-specific cache key.

        Args:
            user_id: User ID
            *parts: Key parts
            **params: Additional parameters

        Returns:
            str: User-specific cache key
        """
        return cls.build("user", user_id, *parts, **params)

    @classmethod
    def pattern(cls, *parts: Any) -> str:
        """
        Build a cache key pattern for wildcard deletion.

        Args:
            *parts: Key parts

        Returns:
            str: Cache key pattern
        """
        key_parts = [cls.NAMESPACE, str(cls.VERSION)]
        key_parts.extend(str(p) for p in parts)
        return ":".join(key_parts) + ":*"


def cache_response(
    timeout: int = 300,
    key_func: Optional[Callable] = None,
    vary_on_user: bool = False,
    vary_on_query_params: bool = True,
):
    """
    Decorator to cache view responses.

    Args:
        timeout: Cache timeout in seconds (default: 300 = 5 minutes)
        key_func: Optional function to generate cache key
        vary_on_user: Include user ID in cache key
        vary_on_query_params: Include query parameters in cache key

    Usage:
        @cache_response(timeout=600, vary_on_user=True)
        @api_view(['GET'])
        def course_list(request):
            ...
    """

    def decorator(view_func):
        @functools.wraps(view_func)
        def wrapper(request, *args, **kwargs):
            # Build cache key
            if key_func:
                cache_key = key_func(request, *args, **kwargs)
            else:
                key_parts = [
                    view_func.__module__,
                    view_func.__name__,
                ]

                # Add user ID if requested
                if vary_on_user and hasattr(request, "user") and request.user.is_authenticated:
                    key_parts.append(f"user_{request.user.id}")

                # Add query parameters if requested
                key_params = {}
                if vary_on_query_params and request.GET:
                    key_params = dict(request.GET.items())

                cache_key = CacheKeyBuilder.build(*key_parts, **key_params)

            # Try to get from cache
            cached_response = cache.get(cache_key)
            if cached_response is not None:
                logger.debug(f"Cache HIT: {cache_key}")
                return Response(cached_response)

            # Cache miss - call the view
            logger.debug(f"Cache MISS: {cache_key}")
            response = view_func(request, *args, **kwargs)

            # Cache the response if successful
            if isinstance(response, Response) and 200 <= response.status_code < 300:
                cache.set(cache_key, response.data, timeout)

            return response

        return wrapper

    return decorator


def cache_queryset(
    timeout: int = 300,
    key: Optional[str] = None,
):
    """
    Decorator to cache queryset results.

    Args:
        timeout: Cache timeout in seconds
        key: Cache key (auto-generated if not provided)

    Usage:
        @cache_queryset(timeout=600, key='active_courses')
        def get_active_courses():
            return Course.objects.filter(is_published=True)
    """

    def decorator(func):
        @functools.wraps(func)
        def wrapper(*args, **kwargs):
            # Build cache key
            if key:
                cache_key = CacheKeyBuilder.build("queryset", key)
            else:
                cache_key = CacheKeyBuilder.build(
                    "queryset",
                    func.__module__,
                    func.__name__,
                    *args,
                    **{k: v for k, v in kwargs.items() if isinstance(v, (str, int, float, bool))},
                )

            # Try to get from cache
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                logger.debug(f"Queryset cache HIT: {cache_key}")
                return cached_result

            # Cache miss - execute function
            logger.debug(f"Queryset cache MISS: {cache_key}")
            result = func(*args, **kwargs)

            # Convert QuerySet to list for caching
            if isinstance(result, QuerySet):
                result_list = list(result)
                cache.set(cache_key, result_list, timeout)
                return result_list

            cache.set(cache_key, result, timeout)
            return result

        return wrapper

    return decorator


def cache_method(
    timeout: int = 300,
    vary_on_self: bool = True,
):
    """
    Decorator to cache method results.

    Args:
        timeout: Cache timeout in seconds
        vary_on_self: Include instance ID in cache key

    Usage:
        class CourseService:
            @cache_method(timeout=600)
            def get_course_statistics(self, course_id):
                ...
    """

    def decorator(method):
        @functools.wraps(method)
        def wrapper(self, *args, **kwargs):
            # Build cache key
            key_parts = [
                self.__class__.__module__,
                self.__class__.__name__,
                method.__name__,
            ]

            # Add instance ID if requested
            if vary_on_self and hasattr(self, "id"):
                key_parts.append(f"instance_{self.id}")

            key_params = {
                "args": args,
                "kwargs": kwargs,
            }

            cache_key = CacheKeyBuilder.build(*key_parts, **key_params)

            # Try to get from cache
            cached_result = cache.get(cache_key)
            if cached_result is not None:
                logger.debug(f"Method cache HIT: {cache_key}")
                return cached_result

            # Cache miss - execute method
            logger.debug(f"Method cache MISS: {cache_key}")
            result = method(self, *args, **kwargs)
            cache.set(cache_key, result, timeout)
            return result

        return wrapper

    return decorator


def invalidate_cache(*patterns: str):
    """
    Invalidate cache by patterns.

    Args:
        *patterns: Cache key patterns to invalidate

    Usage:
        # Invalidate all course caches
        invalidate_cache('api_cache:*:courses:*')

        # Invalidate specific user caches
        invalidate_cache(CacheKeyBuilder.pattern('user', user_id))

    Only django-redis (production's cache) can delete by pattern; it adds the
    cache's KEY_PREFIX and version itself. On any other backend this does
    nothing and the entries run out at their timeout. It never clears the
    whole cache: the cache also holds the rate limits, the sign-in lockout
    and, in production, the sessions.
    """
    delete_pattern = getattr(cache, "delete_pattern", None)
    if delete_pattern is None:
        logger.debug("The cache backend cannot delete by pattern; nothing invalidated")
        return
    try:
        for pattern in patterns:
            deleted = delete_pattern(pattern)
            logger.debug("Invalidated %s cache keys matching %s", deleted, pattern)
    except Exception:
        # A cache that is down must not fail the save that triggered this.
        logger.exception("Error invalidating cache")


def _invalidate_key_and_below(key: str) -> None:
    """Delete one key and every key under it (key:...), not keys that merely start alike."""
    if getattr(cache, "delete_pattern", None) is None:
        return
    try:
        cache.delete(key)
    except Exception:
        logger.exception("Error invalidating cache")
        return
    invalidate_cache(f"{key}:*")


def invalidate_user_cache(user_id: int, *parts: Any):
    """
    Invalidate all caches for a specific user.

    Args:
        user_id: User ID
        *parts: Optional specific cache parts to invalidate

    Usage:
        # Invalidate all user caches
        invalidate_user_cache(user_id)

        # Invalidate specific user caches
        invalidate_user_cache(user_id, 'progress')
    """
    # Not key + "*": for user 1 that would also match user 12's keys.
    _invalidate_key_and_below(CacheKeyBuilder.build_user_key(user_id, *parts))


def invalidate_model_cache(model_name: str, *parts: Any):
    """
    Invalidate all caches for a specific model.

    Args:
        model_name: Model name (e.g., 'course', 'lesson')
        *parts: Optional specific cache parts to invalidate

    Usage:
        # Invalidate all course caches
        invalidate_model_cache('course')

        # Invalidate course list caches
        invalidate_model_cache('course', 'list')
    """
    _invalidate_key_and_below(CacheKeyBuilder.build(model_name, *parts))


# Predefined timeout constants
class CacheTimeout:
    """Predefined cache timeout constants."""

    VERY_SHORT = 30  # 30 seconds - highly dynamic data
    SHORT = 60  # 1 minute - dynamic data
    MEDIUM = 300  # 5 minutes - semi-dynamic data
    LONG = 900  # 15 minutes - semi-static data
    VERY_LONG = 3600  # 1 hour - static data
    DAY = 86400  # 24 hours - very static data
