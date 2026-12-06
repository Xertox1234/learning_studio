---
status: complete
priority: p1
issue_id: "032"
tags: [security, authentication, rate-limiting]
dependencies: []
---

# The login route has no rate limit

## Problem Statement

`v1/auth/login/` in `apps/api/urls.py` is served by `CookieTokenObtainPairView` (`apps/api/views/auth.py`). That view has no `@ratelimit`, and the only DRF throttle in `DEFAULT_THROTTLE_CLASSES` is `ForumRateThrottle`, which acts on forum routes only. Nothing limits how many passwords a client can try.

The 5-per-minute `LOGIN_ATTEMPTS` limit (`RATE_LIMIT_SETTINGS` in `learning_community/settings/base.py`) is applied only to `auth_views.login` in `apps/api/auth_views.py`, and no URL points at that function.

**Category**: Security (authentication)
**Severity**: High (P1). Without a limit, passwords on the live login route can be guessed at whatever speed the server allows.

Found while writing the tests for PR #90: a test that expected the login route to answer 429 after five attempts never got one.

## Proposed Solution

- Limit `CookieTokenObtainPairView.post` by client address at `LOGIN_ATTEMPTS`. Either use `method_decorator(ratelimit(key="ip", ...), name="post")`, as `CodeExecutionView` does, or use a DRF throttle that reads the address through `NUM_PROXIES`. After PR #90, `key="ip"` reads the address through `NUM_PROXIES` too.
- Consider a second limit on the submitted email, so that one account cannot be attacked from many addresses. Keep the response the same for a known and an unknown email.
- Decide what to do with the unrouted `auth_views.login`. Remove it, as PR #89 removed `LogoutView`, so that nobody mistakes its limit for the live one.

## Resolution

`CookieTokenObtainPairView.post` carries `@ratelimit(key="ip", rate=LOGIN_ATTEMPTS, method="POST", block=True)`. The key reads the client address through `NUM_PROXIES` (`RATELIMIT_IP_META_KEY`, PR #90). The limit is checked before the password, so every attempt counts, the right password is refused too once a client is limited, and the 429 body is the same for any email. `apps/api/tests/test_login_rate_limit.py` covers it; `test_cookie_authentication.py` now clears the cache in `setUp`, because the limit counts in the shared test cache.

The unrouted `auth_views.login` is removed.

A second limit on the submitted email was considered and left out: it lets anyone lock a learner out by sending their email, and needs a rate the owner has not chosen.

## Acceptance Criteria

- [x] With `RATELIMIT_ENABLE=True` and django-ratelimit's clock frozen, the sixth login attempt in a minute from one client gets a 429, and a different client behind the same proxy does not.
- [x] Correct credentials still log in and set both cookies (`apps/api/tests/test_cookie_authentication.py` passes).
- [x] A rate-limited attempt does not reveal whether the email exists.
- [x] The backend tests, `mypy` and `pre-commit run --all-files` pass.
