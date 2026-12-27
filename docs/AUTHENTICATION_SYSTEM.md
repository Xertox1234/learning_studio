# Authentication

Learning Studio has two sign-in layers that share one user model and one set
of authentication backends. Learners normally use the React single-page app,
which talks to the API with JWTs in httpOnly cookies. The older
django-allauth pages under `/accounts/` are still mounted and serve as the
fallback and admin-side flow. This document describes both, because changing
one without the other has caused confusion before.

## The primary flow: React pages and JWT cookies

Django serves the React build at `/login/` and `/register/`
(`react_login_view` and `react_register_view` in `learning_community/urls.py`).
The pages themselves are `frontend/src/pages/LoginPage.jsx` and
`frontend/src/pages/RegisterPage.jsx`, and both go through the `login` and
`register` helpers in `frontend/src/contexts/AuthContext.jsx`.

Those helpers call the endpoints in `apps/api/urls.py`:

- `POST /api/v1/auth/login/` — `CookieTokenObtainPairView` in
  `apps/api/views/auth.py`. It accepts an email and password, sets the access
  and refresh tokens as httpOnly cookies, removes them from the response
  body, and returns the user's details instead.
- `POST /api/v1/auth/register/` — `register` in `apps/api/auth_views.py`. It
  refuses a body without `accepted_terms: true` (`require_consent` in
  `apps/users/consent.py`), checks the username and email against existing
  accounts, then creates the user and sets the same two cookies.
- `POST /api/v1/auth/refresh/` — `CookieTokenRefreshView` in
  `apps/api/views/auth.py`. It reads the refresh token from its cookie and
  sets a new access cookie.
- `POST /api/v1/auth/logout/` — `logout` in `apps/api/auth_views.py`. It
  blacklists the refresh token, deletes both cookies and ends any Django
  session, which the API would otherwise go on accepting.
- `GET /api/v1/auth/user/` and `GET /api/v1/auth/status/` — the current user
  and a plain signed-in check, both in `apps/api/auth_views.py`.

On later requests the API authenticates with `JWTCookieAuthentication`
(`apps/api/authentication.py`), which is the first of the
`DEFAULT_AUTHENTICATION_CLASSES` in `learning_community/settings/base.py`.
It reads the access token from the `access_token` cookie and falls back to
an `Authorization: Bearer` header for API clients and tests;
`SessionAuthentication` is listed second for session-logged-in requests such
as the browsable API. Token lifetimes and cookie settings are the
`SIMPLE_JWT` block in `learning_community/settings/base.py`: the access
token lasts 15 minutes and the refresh token 7 days, refresh tokens rotate
and the old one is blacklisted on use, and the cookies are httpOnly with
`SameSite=Lax` and `Secure` outside debug mode. The browser sends the
refresh cookie only to `/api/v1/auth/`.

Every token carries a hash of the password it was issued under
(`CHECK_REVOKE_TOKEN`), so a changed or reset password signs the account out
everywhere. simplejwt checks that for access tokens;
`CookieTokenRefreshSerializer` in `apps/api/views/auth.py` checks it for
refresh tokens.

A visitor sent to sign in goes back afterwards to the page they asked for:
`afterSignIn` in `frontend/src/utils/afterSignIn.ts` reads it from the
router's state or from `?next=`, and accepts only an address on this site.

A forgotten password has no React page: the sign-in page links to
`/accounts/password/reset/`, below. A reset link works for 24 hours
(`PASSWORD_RESET_TIMEOUT`).

## Changing or deleting an account

A signed-in learner does this at `/account`
(`frontend/src/pages/account/AccountPage.tsx`). The endpoints are in
`apps/api/views/account.py` and the rules in `apps/users/account.py`.

- `GET /api/v1/auth/account/` answers what the page shows. The name is
  changed by `PATCH /api/v1/users/me/`.
- `POST .../account/password/` sets a new password. Every other sign-in ends;
  this browser gets new cookies.
- `POST .../account/email/` sends a link to the new address, and
  `POST .../account/email/confirm/` uses it. The account keeps its old
  address until then, and the link works only for someone signed in to that
  account, so a stranger who receives one for a mistyped address gains
  nothing. The pending address is only in the link, not in the database.
  Afterwards the old address is told, and Stripe gets the new one.
- `POST .../account/email/resend/` sends the sign-up confirmation again.
- `POST .../account/delete/` runs `soft_delete`, which clears the personal
  details and ends a subscription, and also deletes the learner's projects,
  chats, answers and scores. Forum posts and lesson completions stay without
  a name. A staff account is refused here and is deleted in the admin.

Changing the email or the password and deleting the account each need
`current_password`. A wrong one is a 400, not a 401, which the website reads
as an ended session, and counts towards the sign-in lockout. allauth's own
page for this, `/accounts/email/`, asked for no password and now redirects to
`/account`.

## The phone app: the same accounts, tokens in the body

The Flutter app in `mobile/` signs in with the website's accounts through
`apps/api/views/app_auth.py`. It has no cookies, so these endpoints hand it
the tokens; it keeps them in the phone's secure storage and sends the access
token as `Authorization: Bearer`.

- `POST /api/v1/auth/app/login/` takes an email and password and answers
  `access` and `refresh`.
- `POST /api/v1/auth/app/register/` takes the same body as the website's
  sign-up and answers the same two tokens.
- `POST /api/v1/auth/app/refresh/` takes `refresh` and answers a new
  `access`, plus a new `refresh` once the old one is a day old. The old one
  is blacklisted when the new one is first used, not before, so an answer
  lost on a poor connection does not sign the person out.
- `POST /api/v1/auth/app/logout/` takes `refresh` and blacklists it,
  with the one it replaced.

The lockout, consent and changed-password checks are the website's own, and an
address has one allowance of sign-in and sign-up attempts for both. The app
stays signed in for 60 days without being opened (`APP_REFRESH_TOKEN_LIFETIME`),
against 7 for the website.

## The fallback flow: django-allauth under /accounts/

`learning_community/urls.py` also mounts `allauth.urls` at `accounts/`, so
`/accounts/login/`, `/accounts/signup/`, `/accounts/logout/`,
`/accounts/password/reset/` and the email-confirmation pages exist as
server-rendered forms. Their templates are in `templates/account/` (login,
signup, logout, password reset, email confirmation), built on
`templates/base/base.html`, which loads the Bootswatch Darkly Bootstrap
theme. These are legacy pages rather than the learner flow, but they're
live: `LOGIN_URL` in `learning_community/settings/base.py` still points at
`/accounts/login/`, so a plain Django or admin redirect lands there.

Allauth is configured in the same settings file. Sign-up asks for email,
username and two password fields, plus consent to the terms and privacy
policy through `ACCOUNT_SIGNUP_FORM_CLASS`
(`apps/users/forms.ConsentSignupForm`). `ACCOUNT_EMAIL_VERIFICATION` is read
from the environment and defaults to `"mandatory"` — earlier drafts of this
document said it was disabled or optional, and that is no longer the
default. Email itself goes through the backend in `EMAIL_BACKEND`, which
defaults to the console backend, so a fresh checkout prints verification
and reset mail to the terminal until SMTP settings are provided.

Social sign-up is closed on purpose. `SOCIALACCOUNT_ADAPTER` points at
`ClosedSignupSocialAccountAdapter` in `apps/users/adapters.py`, whose
`is_open_for_signup` always returns `False`, because a social sign-up has no
step where the learner could accept the terms and privacy policy. There is
no supported Google/GitHub/Discord sign-in to finish wiring up.

## Identity: user model and backends

`AUTH_USER_MODEL` is `users.User` (`learning_community/settings/base.py`),
defined in `apps/users/models.py`, and `ACCOUNT_LOGIN_METHODS` allows both
email and username. `AUTHENTICATION_BACKENDS` lists two backends, in order:

1. `apps.users.backends.EmailOrUsernameModelBackend`, which finds the
   account by email first and then by username (`find_account` in
   `apps/users/login_lockout.py`), raises `PermissionDenied` on a refusal so
   no later backend retries the same attempt uncounted, and feeds the
   lockout described below.
2. `allauth.account.auth_backends.AuthenticationBackend`, reached for an
   inactive account with the right password so allauth can show its
   inactive-account page.

Password rules are Django's four standard validators in
`AUTH_PASSWORD_VALIDATORS` (similarity, minimum length, common password,
all-numeric). There is no default admin account; make one with
`manage.py createsuperuser`.

## Rate limiting and lockout

Both layers are already implemented, contrary to what this document used to
claim. `RATE_LIMIT_SETTINGS` in `learning_community/settings/base.py` sets
per-address limits — login at `5/m` and registration at `3/m` by default,
both overridable from the environment — applied with `django_ratelimit` on
`CookieTokenObtainPairView` and on the API `register` view. A rate-limited
request is answered with 429.

Separately, `apps/users/login_lockout.py` counts failed sign-ins per
account, so guesses spread across many addresses still add up. Ten failures
within a 15-minute window lock the account for an hour; the count is keyed
by account when the identifier names one and by the identifier itself when
it doesn't, so a lockout doesn't reveal whether an account exists. A
successful sign-in clears the count. The API login view checks the lock
before the password and answers 429 while it's in force, and the backend
above refuses locked accounts for the other sign-in routes.

## CSRF on cookie-authenticated requests

Because the browser attaches the JWT cookie by itself, an unsafe request
(POST, PUT, PATCH, DELETE) that is logged in by cookie — or by session —
must send the CSRF token in the `X-CSRFToken` header, using the value of the
readable `learning_studio_csrftoken` cookie. `JWTCookieAuthentication.enforce_csrf`
(`apps/api/authentication.py`) makes that check, and the refresh view calls
it directly because that view runs no authentication class. A request that
carries only an `Authorization` header is not checked, and neither is
login, which carries no credential a browser attaches by itself. The same
rule, with the tests that pin it, is in `.claude/rules/api.md`.

## Where to look

- `apps/users/` — the user model and profile (`models.py`), the
  email-or-username backend (`backends.py`), the lockout
  (`login_lockout.py`), consent (`consent.py`), the closed social adapter
  (`adapters.py`), the allauth sign-up form (`forms.py`), and who may use
  AI help (`access.py`).
- `apps/api/views/auth.py` — the two class-based JWT views that set and
  refresh the httpOnly cookies.
- `apps/api/auth_views.py` — the function views around them: register,
  logout, current user, auth status, and the theme and tutor preferences.
- `apps/api/authentication.py` — `JWTCookieAuthentication` and its CSRF
  check.
- `learning_community/settings/base.py` — `AUTH_USER_MODEL`,
  `AUTHENTICATION_BACKENDS`, the allauth settings, `REST_FRAMEWORK`,
  `SIMPLE_JWT` and `RATE_LIMIT_SETTINGS`.
