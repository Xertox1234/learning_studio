# Documentation

Start with the root [`CLAUDE.md`](../CLAUDE.md): it has the commands, the setup steps and the things the code will not tell you. Detail for five areas (Wagtail pages and exercises, the API, code execution, the forum, tutor characters) is in [`.claude/rules/`](../.claude/rules/).

The seven guides below were checked against the code in December 2026. Everything else that used to live here — the July–October 2025 guides to subjects that have since been rebuilt, removed or moved into the rule files — is in [`archive/`](./archive/), as history.

## Current guides

- [AUTHENTICATION_SYSTEM.md](./AUTHENTICATION_SYSTEM.md): the two login flows — React with JWT cookies for learners, django-allauth templates as fallback — plus lockout and rate limits
- [DOCKER_INTEGRATION.md](./DOCKER_INTEGRATION.md): running learners' code in Docker (see also [`.claude/rules/code-execution.md`](../.claude/rules/code-execution.md))
- [rate-limiting.md](./rate-limiting.md): the three limiting mechanisms — django-ratelimit, DRF throttles and account lockout — and which endpoints use which
- [deployment-railway.md](./deployment-railway.md): putting the site online with Railway and Cloudflare R2, and what is switched off there
- [monitoring.md](./monitoring.md): Sentry and logging setup
- [error-boundaries.md](./error-boundaries.md): the React error boundaries that actually ship
- [ACCESSIBILITY_TESTING.md](./ACCESSIBILITY_TESTING.md): manual accessibility testing, including the puzzle-card exercises

## Where retired topics live now

- **API routes**: the live OpenAPI schema (`/api/schema/`, Swagger at `/api/docs/`, ReDoc at `/api/redoc/`) replaces the archived `api-reference.md`, a pasted copy of the August 2025 URL configuration
- **Exercises and the code editor**: [`.claude/rules/wagtail-pages.md`](../.claude/rules/wagtail-pages.md), the `create-exercise` skill and [`frontend/src/components/code-editor/README.md`](../frontend/src/components/code-editor/README.md) replace the archived fill-in-the-blank and CodeMirror guides, which described the pre-puzzle-card editor
- **Keyboard navigation**: [ACCESSIBILITY_TESTING.md](./ACCESSIBILITY_TESTING.md) replaces the archived keyboard-navigation guide
- **Themes**: [`frontend/src/styles/tokens.css`](../frontend/src/styles/tokens.css) and the December 2026 theme-tokens design in [`superpowers/specs/`](./superpowers/specs/) replace the archived Bootswatch-era `theme-system.md`
- **Security patterns**: [`CLAUDE.md`](../CLAUDE.md) and [`.claude/rules/api.md`](../.claude/rules/api.md) (per-user data, CSRF by login type, throttles) replace the archived October 2025 security overviews, CVE tracker, PR #23 audit and IDOR guides
- **E2E tests**: [`e2e-tests/README.md`](../e2e-tests/README.md) replaces the archived PR #15 guide
- **Dependency updates**: edit `requirements.in` / `requirements-dev.in` and run `scripts/compile-requirements.sh` (see `CLAUDE.md`); the archived 2025 security-update guides describe a script flow that no longer matches

## Superpowers

[`superpowers/`](./superpowers/) holds the December 2026 design specs and implementation plans (puzzle cards, themes, tutor, project workspace, payments, project AI chat). They record why things were built the way they were; check whether a plan shipped as written before treating it as current state.

## Archive

[`archive/`](./archive/) holds reports, plans, audits and session summaries from 2025, the documents for the old django-machina forum, and the guides retired in December 2026 with the code they described. They are history, not guidance.
