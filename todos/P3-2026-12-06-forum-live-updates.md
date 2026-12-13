---
title: "Forum threads poll for replies instead of receiving them live"
status: blocked
priority: low
created: 2026-12-06
updated: 2026-12-13
labels: [forum, websockets, asgi, deployment, feature]
legacy_id: "034"
blocked_reason: "Needs a live server to build against; none exists yet"
human_led: true
---

# Forum threads poll for replies instead of receiving them live

## Checked 2026-12-13

Still true; parked. Not for a sweep.

- `LIVE_UPDATES_ENABLED` is still `false` and `websocket_urlpatterns` in `learning_community/asgi.py` is still empty.
- The work changes how production is served (gunicorn/WSGI to uvicorn/ASGI, nginx, CSP) and adds socket authentication. With no live server yet, the production half cannot be checked.
- Pick it up when a server exists, or when the owner wants live replies in development first.

## Problem Statement

A forum thread picks up new replies by polling every 30 seconds. The copied forum UI can receive them live over a WebSocket, but the switch is off. `LIVE_UPDATES_ENABLED = false` in `frontend/src/forum/config/api.ts` disables it, and `.claude/rules/forum.md` lists live updates under "Not available here". Nothing is broken: this is a missing feature, not a bug.

**Category**: Feature
**Severity**: Low (P3). Replies still appear, up to 30 seconds late.

Noted on 2026-12-06 while fixing the channel layer's Redis address (PR #106).

## What exists today

- **The client is here, switched off.** `frontend/src/forum/services/forumLiveSocket.ts` and `hooks/useTopicLive.ts` come from upstream. They connect to `/ws/forum/topics/<id>/` and implement the close codes, backoff and heartbeat. `ThreadDetailPage.tsx` uses them only when `LIVE_UPDATES_ENABLED` is true.
- **No server side.** `learning_community/asgi.py` has an empty `websocket_urlpatterns`. The `wagtail_forum` package ships no consumer.
- **Production serves WSGI.** `Dockerfile.prod` runs gunicorn on `learning_community.wsgi`, which cannot accept a WebSocket.
- **The channel layer is ready.** `CHANNEL_LAYERS` in `settings/base.py` uses `REDIS_URL`, the address production already sets (PR #106).

## Reference: plant_id_community has the working version

It lives in that project's host glue, not in the shared package. That is why the pin bump never brought it here.

- **`backend/apps/forum_host/consumers.py`**: `TopicLiveConsumer`, async, with accept-then-close codes 4503 (flag off), 4401 (no user), 4404 (topic not visible) and 4429 (socket cap).
- **`backend/apps/forum_host/live.py` and `live_receivers.py`**: the signal receivers that broadcast id-only events to the topic group.
- **`backend/plant_community_backend/routing.py` and `asgi.py`**: the socket route, plus a catch-all `DenyConsumer` that must stay last.
- **`backend/Dockerfile`**: runs uvicorn on the ASGI app, with `--ws-ping-interval`, `--ws-max-size` and `--limit-concurrency`.
- **`docs/LEARNINGS.md`**: the 2026-10-18 and 2026-10-19 entries on live replies. Read them first. They cover close codes sent before `accept()` being lost, the auth middleware order, and the socket URL having no `/api/v1`.

## Proposed Solution

1. Port the consumer, the broadcast receivers and the routing into `apps/forum_host/`, behind a server-side flag that defaults off (close code 4503).
2. Switch `Dockerfile.prod` from gunicorn/WSGI to uvicorn on the ASGI app, and check the "Start the production stack" CI job still passes. `nginx.conf` must also pass WebSocket upgrades (`Upgrade` and `Connection` headers) on `/ws/`.
3. Allow the socket's origin in the production CSP `connect-src`. This differs from upstream, whose web app has no CSP; here the policy stays strict otherwise.
4. Authenticate the socket the same way the REST API does. Read plant_id_community's auth docs first: `docs/rules/security.md`, `backend/docs/patterns/security/authentication.md` and `docs/LEARNINGS.md`.
5. Turn on `LIVE_UPDATES_ENABLED` in the frontend, and update `.claude/rules/forum.md`: remove live updates from "Not available here", and add `config/api.ts` and any new host files to "Files that differ from upstream".

## Rules that apply

- Do not copy code into the `wagtail_forum` package or patch it. The consumer belongs in `apps/forum_host/`, as upstream has it.
- An authentication change gets the `/code-review` pass however small it is (CLAUDE.md).
- Production CSP stays strict: no `'unsafe-inline'`, `'unsafe-hashes'` or `'unsafe-eval'` in `script-src`.
