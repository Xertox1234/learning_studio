# Documentation

Start with the root [`CLAUDE.md`](../CLAUDE.md): it has the commands, the setup steps and the things the code will not tell you. Detail for four areas (Wagtail pages and exercises, the API, code execution, the forum) is in [`.claude/rules/`](../.claude/rules/).

The documents below were written between July and October 2025, before the upgrade to Django 6.1 and Wagtail 8.1 and before the forum moved to the `wagtail_forum` package. They have not been checked against the code since. Where one disagrees with `CLAUDE.md`, a rule file or the code, it is the one that is wrong.

## Architecture and product

- [technical-architecture.md](./technical-architecture.md): design decisions and why they were made
- [current-architecture.md](./current-architecture.md): the system as it stood in July 2025
- [business-model.md](./business-model.md): market and business analysis
- [api-reference.md](./api-reference.md): API routes, as a copy of the URL configuration from August 2025

## Features

- [fill-in-the-blank-exercises.md](./fill-in-the-blank-exercises.md): the exercise editor and its data format
- [codemirror-integration.md](./codemirror-integration.md): the CodeMirror 6 editor
- [DOCKER_INTEGRATION.md](./DOCKER_INTEGRATION.md): running learners' code in Docker
- [AUTHENTICATION_SYSTEM.md](./AUTHENTICATION_SYSTEM.md): login and tokens
- [wagtail-ai-setup.md](./wagtail-ai-setup.md): Wagtail AI
- [theme-system.md](./theme-system.md): light and dark themes
- [error-boundaries.md](./error-boundaries.md): React error boundaries

## Accessibility

- [ACCESSIBILITY_COMPLIANCE.md](./ACCESSIBILITY_COMPLIANCE.md): WCAG 2.1 status
- [ACCESSIBILITY_TESTING.md](./ACCESSIBILITY_TESTING.md): how to test
- [KEYBOARD_NAVIGATION.md](./KEYBOARD_NAVIGATION.md): keyboard use of the fill-in-the-blank exercises

## Security

- [security/](./security/): overview, CVE tracker and the query-count audit of pull request 23
- [security-complete.md](./security-complete.md): the hardening work of October 2025
- [idor-bola-prevention-guide.md](./idor-bola-prevention-guide.md) and [idor-quick-reference.md](./idor-quick-reference.md): per-user data and object permissions
- [rate-limiting.md](./rate-limiting.md): rate limits
- [SECURITY_UPDATES.md](./SECURITY_UPDATES.md), [QUICK_START_UPDATES.md](./QUICK_START_UPDATES.md) and [UPDATE_AUTOMATION_SUMMARY.md](./UPDATE_AUTOMATION_SUMMARY.md): the dependency update scripts in `scripts/`

## Testing and operations

- [testing/INTEGRATION_TESTS.md](./testing/INTEGRATION_TESTS.md): the integration tests
- [e2e-testing.md](./e2e-testing.md): Playwright tests for cookie-based login
- [performance.md](./performance.md) and [database-indexes.md](./database-indexes.md): query and index work
- [monitoring.md](./monitoring.md): monitoring setup

## Archive

[archive/](./archive/) holds reports, plans, audits and session summaries from 2025, and the documents for the old django-machina forum. They are history, not guidance.
