---
paths:
  - "apps/api/**"
---

# REST API

- **Query counts are tested.** The Wagtail list views use `prefetch_related` for many-to-many fields and `select_related` for foreign keys, and `apps/api/tests/test_query_performance.py` counts their queries. A new listing gets the same treatment and a test there.
- **Per-user data.** A viewset over data that belongs to one user uses `IsOwnerOrAdmin` from `apps/api/permissions.py`, filters `get_queryset` to that user (staff see everything), and sets the owner in `perform_create`. `apps/api/tests/test_object_permissions.py` covers this.
- **Name serializer fields.** A serializer for a model that holds anything private lists its fields one by one; `fields = '__all__'` publishes every column added later. The exercise serializer leaves out `solution_code` and `expected_output`, and lists test cases through `TestCase.objects.shown_to_learners()`.
- **A missing object is a 404.** Do not put `get_object_or_404` inside `try: ... except Exception`, which turns the 404 into a 500 carrying the exception text. The views in `apps/api/views/wagtail.py` re-raise `Http404` first.
- **Test a route as a visitor too.** A viewset that allows anonymous reads must not pass `request.user` to a filter or a bare value to `annotate()`; both raise for a visitor. `apps/api/tests/test_exercise_api_routes.py` requests each exercise route as a visitor and as a learner.
- **Two models are named `ProgrammingLanguage`.** `apps.users` has one with an icon; `apps.learning` has the one exercises point at. Serialise the second with `ExerciseLanguageSerializer`.
- **One route grades a submission.** `v1/exercises/<id>/submit/` runs the code against the exercise's test cases and saves a `Submission`; the submissions viewset is read only.
- **The server keeps a learner's record.** The submit route also updates `StudentProgress` (attempts, best score, completion); in `StudentProgressSerializer` a learner can write only notes, bookmark and time spent, and cannot delete the row. A hint's `content` is sent only when unlocked (enough failed submissions, or a pass), and the unlock reads the learner's `Submission` rows, never a field the learner can write. `apps/api/tests/test_exercise_hints.py` covers both.
- **Rate limits on viewsets are DRF throttles.** `RateLimitMixin` sets `ApiCallsThrottle`, which runs after authentication and reads the client address through `NUM_PROXIES`. Do not wrap `dispatch` in `@ratelimit`: it runs before DRF has authenticated a JWT user.
