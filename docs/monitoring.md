# Monitoring Setup Guide

## Overview

This document covers error tracking, performance monitoring, and observability setup for Learning Studio using Sentry and Django logging. The Sentry wiring lives in `learning_community/settings/base.py`; whether a given deployment actually sends events depends on its environment variables, as described below.

---

## 1. Sentry Integration

### Setup

1. **Create Sentry account** at https://sentry.io/

2. **Create new project** for Learning Studio

3. **Configure environment variables** in `.env`:

```bash
# Sentry Configuration
SENTRY_DSN=https://your-sentry-dsn-here@sentry.io/project-id
SENTRY_TRACES_SAMPLE_RATE=0.1  # Sample 10% of transactions
SENTRY_PROFILES_SAMPLE_RATE=0.1  # Profile 10% of transactions
SENTRY_RELEASE=v1.0.0  # Optional: track releases
ENVIRONMENT=production  # development, staging, or production
```

Sentry is initialised only when `SENTRY_DSN` is set (it defaults to empty). This document does not assert that any particular deployment has a DSN configured; check that deployment's `.env`.

### Features

The registered integrations are Django, Redis, Celery and Logging (log records at ERROR level become Sentry events).

#### Error Tracking

Sentry automatically captures:
- Unhandled exceptions
- HTTP errors (4xx, 5xx)
- Database errors
- Template rendering errors

#### Performance Monitoring

Tracks performance for:
- HTTP requests
- Database queries
- Redis cache operations
- External API calls

#### A Note on Celery

Celery is a declared dependency and Sentry's `CeleryIntegration` is registered, but the project has no `celery.py` and no `tasks.py`, so no Celery tasks run and none are monitored. Scheduled work is done by management commands run from cron or the host's scheduler — `prune_tutor_chats`, `prune_forum_notifications`, `send_ai_access_emails` and `sync_subscriptions`, each once a day (see `CLAUDE.md`).

#### Custom Error Tracking (Example)

The samples in this section and the next are usage patterns only; no code in `apps/` currently calls `capture_exception`, `capture_message` or the context helpers.

```python
from sentry_sdk import capture_exception, capture_message

try:
    risky_operation()
except Exception as e:
    # Capture with context
    capture_exception(e)

# Log messages
capture_message("Important event occurred", level="info")
```

#### Adding Context (Example)

```python
from sentry_sdk import set_user, set_tag, set_context

# User context
set_user({
    "id": user.id,
    "email": user.email,
    "username": user.username,
})

# Custom tags for filtering
set_tag("feature", "course_enrollment")
set_tag("user_type", "student")

# Additional context
set_context("course", {
    "id": course.id,
    "title": course.title,
})
```

### Environment-Specific Configuration

Whether events are sent is decided by `DEBUG`, not by `ENVIRONMENT`: the `before_send` hook in `learning_community/settings/base.py` drops every event while `DEBUG` is true. `ENVIRONMENT` only sets the environment tag on events that are sent.

#### Development
- `DEBUG` is on, so events are dropped even if `SENTRY_DSN` is set
- Lower sample rates for testing

#### Production
- With `DEBUG` off and a DSN configured, errors and performance traces are sent
- 10% transaction sampling by default (configurable via `SENTRY_TRACES_SAMPLE_RATE`)

---

## 2. Logging Strategy

### Log Levels

```python
import logging

logger = logging.getLogger(__name__)

# Development
logger.debug("Detailed debugging info")  # Verbose
logger.info("General informational messages")

# Production
logger.warning("Warning messages")  # Potential issues
logger.error("Error messages")  # Errors occurred
logger.critical("Critical messages")  # System failures
```

### Log Configuration

#### Development
- Console output (DEBUG level)
- File logging (INFO level)
- Verbose SQL logging (if enabled)

#### Production
- File logging (INFO level)
- Rotating file handler (50MB, 5 backups)
- Sentry integration (ERROR level)
- Structured logging recommended

### Custom Loggers

```python
# App-specific loggers
api_logger = logging.getLogger('apps.api')
forum_logger = logging.getLogger('apps.forum_host')
cache_logger = logging.getLogger('apps.api.cache')

# Log with context
api_logger.info(
    "Course enrollment",
    extra={
        'user_id': user.id,
        'course_id': course.id,
    }
)
```

---

## 3. Monitoring Dashboard (Sentry)

### Key Metrics to Monitor

#### Error Metrics
- Error rate (errors per minute)
- Error type distribution
- Affected users
- Error frequency trends

#### Performance Metrics
- Average response time
- P50, P75, P95, P99 percentiles
- Slow transaction percentage
- Database query time

#### User Impact
- Users affected by errors
- Features with highest error rates
- Geographic error distribution

### Alerts

Configure alerts for:

1. **Error Spikes**
   - Threshold: 10+ errors in 5 minutes
   - Notify: Email, Slack

2. **Slow Transactions**
   - Threshold: P95 > 1 second
   - Notify: Email

3. **High Error Rate**
   - Threshold: Error rate > 5%
   - Notify: Email, Slack, PagerDuty

4. **Database Issues**
   - Threshold: Query time > 500ms
   - Notify: Email

---

## 4. Cache Monitoring

### Cache Hit Rates

Monitor cache effectiveness (example, for the Redis cache):

```python
# Check cache stats (if Redis)
from django.core.cache import cache
cache_backend = cache._cache

# Get cache info
info = cache_backend.get_client().info('stats')

# Calculate hit rate
hits = info.get('keyspace_hits', 0)
misses = info.get('keyspace_misses', 0)
hit_rate = hits / (hits + misses) * 100 if (hits + misses) > 0 else 0
```

---

## 5. Production Monitoring Checklist

### Pre-Launch

- [ ] Sentry configured with correct DSN
- [ ] `DEBUG` off (events are suppressed while it is on)
- [ ] Environment set to `production`
- [ ] Sample rates configured (10% recommended)
- [ ] Alerts configured in Sentry
- [ ] Error notification channels set up
- [ ] Release tracking enabled

### Post-Launch

- [ ] Monitor error dashboard daily
- [ ] Review performance metrics weekly
- [ ] Check slow transaction list
- [ ] Analyze cache hit rates
- [ ] Review database query performance
- [ ] Update performance baselines

### Regular Maintenance

- [ ] Weekly: Review error trends
- [ ] Monthly: Analyze performance metrics
- [ ] Quarterly: Review and optimize slow queries
- [ ] As needed: Adjust cache timeouts
- [ ] As needed: Add/remove monitoring alerts

---

## 6. Troubleshooting

### Sentry Not Receiving Errors

1. Check `SENTRY_DSN` is set correctly
2. Verify `DEBUG` is off (the `before_send` hook drops all events while `DEBUG` is on; `ENVIRONMENT` does not control this)
3. Test with: `DJANGO_SETTINGS_MODULE=learning_community.settings.development .venv/bin/python manage.py shell -c "import sentry_sdk; sentry_sdk.capture_message('test')"` (in development this is dropped by the `DEBUG` check above, so test where `DEBUG` is off)
4. Check Sentry dashboard for test message

### High Error Rates

1. Review error details in Sentry
2. Check if errors are user-caused or bugs
3. Add more context to errors if needed
4. Prioritize fixes based on user impact

### Slow Performance

1. Check Sentry performance dashboard
2. Identify slow transactions
3. Optimize queries and add caching

---

## 7. Additional Resources

- Sentry Documentation: https://docs.sentry.io/

---

## Support

For monitoring issues or questions:
- Check Sentry documentation
- Review application logs
- Contact development team
- File GitHub issue if bug suspected
