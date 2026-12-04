---
paths:
  - "apps/api/**"
---

# REST API

- **Query counts are tested.** The Wagtail list views use `prefetch_related` for many-to-many fields and `select_related` for foreign keys, and `apps/api/tests/test_query_performance.py` counts their queries. A new listing gets the same treatment and a test there.
- **Per-user data.** A viewset over data that belongs to one user uses `IsOwnerOrAdmin` from `apps/api/permissions.py`, filters `get_queryset` to that user (staff see everything), and sets the owner in `perform_create`. `apps/api/tests/test_object_permissions.py` covers this.
