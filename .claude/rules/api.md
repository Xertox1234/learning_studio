---
paths:
  - "apps/api/**"
---

# REST API

- **Query counts are tested.** The Wagtail list views use `prefetch_related` for many-to-many fields and `select_related` for foreign keys, and `apps/api/tests/test_query_performance.py` counts their queries. A new listing gets the same treatment and a test there.
- **Per-user data.** A viewset over data that belongs to one user uses `IsOwnerOrAdmin` from `apps/api/permissions.py`, filters `get_queryset` to that user (staff see everything), and sets the owner in `perform_create`. `apps/api/tests/test_object_permissions.py` covers this.
- **Name serializer fields.** A serializer for a model that holds anything private lists its fields one by one; `fields = '__all__'` publishes every column added later. The Wagtail exercise views leave out `solution_code` and hidden test cases; `apps/api/tests/test_exercise_answers_hidden.py` checks every route that describes an exercise.
- **A missing object is a 404.** Do not put `get_object_or_404` inside `try: ... except Exception`, which turns the 404 into a 500 carrying the exception text. The views in `apps/api/views/wagtail.py` re-raise `Http404` first.
- **Test a route as a visitor too.** A viewset that allows anonymous reads must not pass `request.user` to a filter or a bare value to `annotate()`; both raise for a visitor. `apps/api/tests/test_exercise_api_routes.py` requests the Wagtail exercise routes as a visitor and as a learner.
- **Rate-limit a viewset with a DRF throttle.** A throttle runs after authentication; `@ratelimit` wrapped round `dispatch` runs before DRF has authenticated a JWT user, so it counts every such user as a visitor. Read the client address through `NUM_PROXIES` (`apps/api/client_address.py`).
- **CSRF depends on how the request is logged in.** An unsafe request (POST, PUT, PATCH, DELETE) logged in by a cookie, session or JWT must send the CSRF token in `X-CSRFToken`; an API response issues the readable `learning_studio_csrftoken` cookie to a client that has none. A request with no cookie, only an `Authorization` header, is not asked for a token. Token refresh (`v1/auth/refresh/`) makes the same check itself when the refresh cookie is present; login (`v1/auth/login/`) is not checked, as it carries no credential a browser attaches by itself. A rate-limited request is answered with 429. `apps/api/tests/test_code_execution_endpoints.py` pins this (rescued from `docs/archive/security-complete.md`).
