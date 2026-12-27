# Rate limiting

This site has no single rate-limiting system. It has three mechanisms, and
each protected endpoint uses one of them (the login route uses two):

1. **`django-ratelimit`'s `@ratelimit` decorator** on function views and on
   individual `APIView` methods.
2. **DRF throttles** (`SimpleRateThrottle` subclasses) on viewsets and
   class-based views, with rates named by scope in
   `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]`.
3. **Per-account login lockout** (`apps/users/login_lockout.py`), which
   counts failed sign-ins rather than requests.

Counters live in the default cache: django-ratelimit is set to
`RATELIMIT_USE_CACHE = "default"` and the lockout uses the default cache
directly. What that cache is depends on the settings module (local memory
in `learning_community/settings/base.py`, Redis in `production.py`), so a
limit is only as shared as that cache is.

## Endpoint map

Only the entries below were verified against the code. Paths are the full
mounted paths (`apps/api/urls.py` is included under `api/`).

### `@ratelimit` endpoints

| Endpoint | Limit | Counted per | Where defined |
| --- | --- | --- | --- |
| `POST /api/v1/auth/login/` | `5/m` by default (`LOGIN_ATTEMPTS`) | client IP | `apps/api/views/auth.py`, `CookieTokenObtainPairView.post` |
| `POST /api/v1/auth/register/` | `3/m` by default (`REGISTRATION_ATTEMPTS`) | client IP | `apps/api/auth_views.py`, `register` |
| `POST /api/v1/execute/` | `10/m` and `30/m`, hardcoded | user, and client IP (two decorators) | `apps/api/views/code_execution.py:29-30` |
| `POST /api/v1/tutor/` | `12/m`, hardcoded | user | `apps/api/views/tutor.py`, `ask_tutor` |
| `POST /api/v1/learning/courses/<course>/lessons/<lesson>/answers/` | `60/m`, hardcoded | user | `apps/api/views/first_answers.py`, `record_first_answer` |
| `GET /api/v1/learning/practice/` | `60/m`, hardcoded | user | `apps/api/views/practice.py`, `practice_set` |
| `POST /api/v1/learning/practice/answers/` | `60/m`, hardcoded | user | `apps/api/views/practice.py`, `practice_answer` |
| `POST /api/v1/puzzle-hints/` | `60/m`, hardcoded | user | `apps/api/views/puzzle_hints.py`, `record_puzzle_hint` |
| `POST /api/v1/learning/courses/<slug>/enroll/` | `60/m`, hardcoded | user | `apps/api/views/wagtail.py`, `wagtail_course_enroll` |
| `POST /api/v1/learning/courses/<slug>/unenroll/` | `60/m`, hardcoded | user | `apps/api/views/wagtail.py`, `wagtail_course_unenroll` |
| `POST /api/v1/learning/courses/<slug>/lessons/<slug>/complete/` | `60/m`, hardcoded | user | `apps/api/views/wagtail.py`, `complete_lesson` |
| `PUT`/`DELETE /api/v1/learning/courses/<slug>/lessons/<slug>/position/` | `120/m`, hardcoded (GET unlimited) | user | `apps/api/views/lesson_position.py`, `lesson_position` |
| `POST /api/v1/learning/lesson-positions/import/` | `20/m`, hardcoded | user | `apps/api/views/lesson_position.py`, `import_lesson_positions` |
| `POST /api/v1/billing/checkout/` | `10/m`, hardcoded | user | `apps/billing/views.py`, `checkout` |
| `POST /api/v1/billing/checkout/confirm/` | `10/m`, hardcoded | user | `apps/billing/views.py`, `checkout_confirm` |
| `POST /api/v1/billing/portal/` | `10/m`, hardcoded | user | `apps/billing/views.py`, `portal` |

The login limit is checked before the password, so every attempt counts
and a refused answer looks the same whether or not the email exists.

All of these use `block=True`; a request over the limit raises rather than
being flagged for the view to handle.

### The `RATE_LIMIT_SETTINGS` trap

`RATE_LIMIT_SETTINGS` in `learning_community/settings/base.py` defines
five entries, each overridable by an environment variable
(`RATE_LIMIT_LOGIN`, `RATE_LIMIT_REGISTER`, `RATE_LIMIT_FORUM_POSTS`,
`RATE_LIMIT_CODE_EXEC`, `RATE_LIMIT_AI`). Only two of them do anything:

- `LOGIN_ATTEMPTS` (default `5/m`) — read by the login view above.
- `REGISTRATION_ATTEMPTS` (default `3/m`) — read by the register view above.

`FORUM_POSTS` (`10/m`), `CODE_EXECUTION` (`20/m`) and `AI_REQUESTS`
(`30/h`) are defined but read nowhere in the codebase. Changing
`RATE_LIMIT_CODE_EXEC`, for example, changes nothing: code execution uses
the hardcoded `10/m` per user and `30/m` per IP in
`apps/api/views/code_execution.py`, and the tutor uses a hardcoded
`12/m`. Forum limits come from the DRF throttle below, not from
`FORUM_POSTS`.

### DRF throttle endpoints

| Endpoint | Limit | Counted per | Where defined |
| --- | --- | --- | --- |
| `/api/v1/projects/…` list, detail, file list and file detail views | `300/minute` (scope `projects`) | user | `ProjectsThrottle` in `apps/api/views/projects.py`; set as `throttle_classes` on each view |
| `POST /api/v1/projects/<id>/chat/` | `6/minute` (scope `project_chat`), on top of the `projects` throttle | user | `ProjectChatThrottle` in `apps/api/views/project_chat.py`, checked by hand inside `post` after the access and message checks |
| `POST /api/v1/users/upload_avatar/` and `PATCH /api/v1/users/me/` | `10/minute` (scope `file_upload`), one count for both; `GET` of `me` is unlimited | user (IP if anonymous) | `FileUploadThrottle` in `apps/api/throttle.py`; set on the `upload_avatar` action, and for `me` in `UserViewSet.get_throttles`, in `apps/api/viewsets/user.py` |

The scope rates live in `REST_FRAMEWORK["DEFAULT_THROTTLE_RATES"]` in
`learning_community/settings/base.py`.

The project chat is the odd one out: because its throttle is checked
manually, its 429 is the view's own `{"error": "Slow down a little, then
try again."}`. Like the 429s that DRF answers itself, it sets a
`Retry-After` header when DRF reports a wait.

### Forum throttling

`ForumRateThrottle` (`apps/forum_host/throttling.py`) is installed in
`DEFAULT_THROTTLE_CLASSES`, but it passes every request outside the
`wagtail_forum_api` URL namespace straight through. For forum requests it
picks a scope from the route name and HTTP method — a write on an
unlisted route falls into `forum_write`, so a route the package adds
later is limited from the start — and counts per user, or per client IP
for a guest. The routes-to-scope mapping is in that module; the rates
are in `DEFAULT_THROTTLE_RATES`:

| Scope | Rate | Covers |
| --- | --- | --- |
| `forum_read` | `240/minute` | any read not listed below |
| `forum_search` | `30/minute` | topic search and @mention user search |
| `forum_light` | `120/minute` | reactions, bookmarks, subscriptions, mark-as-read, votes, blocks, mutes |
| `forum_write` | `20/minute` | creating or editing topics, posts and profiles |
| `forum_message` | `10/minute` | direct messages and starting conversations |
| `forum_upload` | `10/minute` | image uploads |
| `forum_report` | `5/minute` | reports to moderators |
| `forum_unlock` | `5/minute` | password attempts on a protected board |

Each scope is its own bucket, so exhausting one leaves the others alone.
A scope with no rate raises `ImproperlyConfigured` rather than meaning
"unlimited".

### Account lockout

`apps/users/login_lockout.py` sits beside the per-IP login limit and
covers what it cannot: guesses at one account spread over many
addresses. Ten failed sign-ins within 15 minutes lock the account for
60 minutes (`LOCKOUT_THRESHOLD`, `LOCKOUT_WINDOW_SECONDS` and
`LOCKOUT_DURATION_SECONDS` in that module). Failures are counted per
account primary key, so the account's email and username share one
count; an identifier with no account is counted under the identifier
itself and locks the same way, so a lockout does not reveal whether an
account exists. A successful sign-in clears the failure count
(`clear_failures`), and `unlock` lifts a lock for an administrator.
State is in the default cache.

On the API login route a locked account gets a 429 from `AccountLocked`
in `apps/api/views/auth.py`, whose body names how many minutes to wait.
The Django auth backend in `apps/users/backends.py` applies the same
lock for the other sign-in routes.

## How a limited request is answered

A blocked `@ratelimit` request raises `Ratelimited`, a
`PermissionDenied` subclass that Django and DRF would otherwise answer
with 403. Two pieces of wiring turn it into a 429 with one shared body,
`RATE_LIMIT_BODY` in `apps/api/mixins.py`:

```json
{
    "error": "Rate limit exceeded",
    "message": "You have made too many requests. Please wait before trying again."
}
```

- Inside a DRF view, `api_exception_handler` (`apps/api/exceptions.py`,
  registered as `REST_FRAMEWORK["EXCEPTION_HANDLER"]`) catches
  `Ratelimited` and returns that body with status 429.
- Outside DRF, `django_ratelimit.middleware.RatelimitMiddleware` (in
  `MIDDLEWARE`) calls the view named by `RATELIMIT_VIEW`,
  `ratelimited()` in `apps/api/mixins.py`, which returns the same body
  as a plain `JsonResponse` with status 429.

This body deliberately comes with no `Retry-After` header and no
`retry_after` field: the limits use different windows and django-ratelimit does not
say which one was hit. The account-lockout 429 has its own body and no
`Retry-After` either. DRF's throttles do set the header: DRF answers those
requests itself, and the project chat copies it.

`RATELIMIT_ENABLE` in `base.py` (default `True`, environment variable of
the same name) switches django-ratelimit off entirely; tests that assert
a limit set it explicitly.

## Client IP addresses

Anything counted per IP is only fair if the IP is the client's. Behind
the production proxy, `REMOTE_ADDR` is the proxy's address, and taking
the first `X-Forwarded-For` entry would let a client pick its own
address on every request. Instead, every mechanism reads the address
through `NUM_PROXIES` (the number of trusted reverse proxies: 0 by
default in `base.py`, 1 in `production.py`):

- DRF throttles get it from `BaseThrottle.get_ident`, which takes the
  address `NUM_PROXIES` entries from the end of `X-Forwarded-For`, or
  `REMOTE_ADDR` when `NUM_PROXIES` is 0.
- `@ratelimit(key="ip")` gets the same value because
  `RATELIMIT_IP_META_KEY` is set to `client_ip` in
  `apps/api/client_address.py`. That function wraps `get_ident` and
  falls back to `REMOTE_ADDR` when the forwarded value is not an IP
  address.

Do not parse `X-Forwarded-For` by hand for a limit; use `key="ip"`,
`get_ident`, or `client_ip`.

## Adding a limit

Pick the mechanism by the kind of view, per `.claude/rules/api.md`:

- **Viewset or class-based DRF view: use a DRF throttle.** A throttle
  runs after authentication. `@ratelimit` wrapped around `dispatch`
  runs before DRF has authenticated a JWT user, so it counts every such
  user as a visitor. Add a `SimpleRateThrottle` subclass with a `scope`
  and a `get_cache_key` (per user, as in `ProjectsThrottle`, or
  user-else-`get_ident`, as in `FileUploadThrottle`), add the scope's
  rate to `DEFAULT_THROTTLE_RATES`, and set `throttle_classes` on the
  view or on the single `@action`.
- **Function view, or one method of an `APIView`: use `@ratelimit`.**
  On a function view it goes under `@api_view` /
  `@permission_classes`, as in `ask_tutor`; on a class-based view use
  `method_decorator(ratelimit(...), name="post")`, as the login view
  does. Use `block=True` and say which methods count. `key="user"`
  needs an authenticated user; for a pre-login endpoint use `key="ip"`,
  which reads through `NUM_PROXIES` as described above.
- **Counting failures rather than requests** (a password or code that
  can be guessed) is lockout-shaped; follow `login_lockout.py` rather
  than raising a request limit.

If you add an entry to `RATE_LIMIT_SETTINGS`, wire something to read it
in the same change — three of its five entries are currently read by
nothing, which is how the old version of this document came to describe
limits that did not exist.

Add a test next to the existing ones: drive the endpoint past the
limit, assert a 429, and assert the next user or client is unaffected.
django-ratelimit windows can straddle a minute boundary mid-test, so
the tests freeze its clock (`frozen_ratelimit_clock` in
`apps/api/tests/test_code_execution_endpoints.py`) and clear the cache
between cases, since the counters are shared.

## Tests

There is no `test_rate_limiting.py`. The coverage is spread over:

- `apps/api/tests/test_login_rate_limit.py` — the per-IP login limit:
  the attempt after the limit is refused, the right password is refused
  too, another client behind the same proxy can still log in, and the
  refusal does not reveal whether the email exists.
- `apps/api/tests/test_login_lockout.py` — the per-account lockout,
  including unknown identifiers and `unlock`.
- `apps/api/tests/test_client_address.py` — `client_ip` through
  `NUM_PROXIES`, the `RATELIMIT_IP_META_KEY` wiring, and per-client
  counters behind a proxy.
- `apps/api/tests/test_code_execution_endpoints.py` — the per-user
  code-execution limit and the middleware answering a `Ratelimited`
  raised outside DRF with 429. It also holds `frozen_ratelimit_clock`,
  which the other rate-limit tests import.
- `apps/api/tests/test_tutor.py` and `apps/api/tests/test_puzzle_hints.py`
- `apps/api/tests/test_first_answers.py`
- `apps/api/tests/test_practice.py`
  — the 13th tutor question and the 61st puzzle hint in a minute get a
  429.
- `apps/api/tests/test_project_chat_api.py` — the seventh chat message
  in a minute gets a 429, checked after the 403 and 400 cases.
- `apps/forum_host/tests/test_forum_host.py` — every forum scope has a
  rate, a missing rate is an error, buckets are separate, and non-forum
  routes are untouched.
- `apps/billing/tests/test_endpoints.py` — the 11th checkout request in
  a minute gets a 429.
