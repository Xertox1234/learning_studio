---
paths:
  - "apps/forum_host/**"
  - "frontend/src/forum/**"
  - "requirements.in"
---

# Forum (`wagtail_forum`, shared with `plant_id_community`)

- **Host glue** lives in `apps/forum_host/`: `api_urls.py` (mounts the package API at `/api/v1/forum/` and opens its four read views to guests), `throttling.py` (per-route rate-limit buckets, rates in `REST_FRAMEWORK['DEFAULT_THROTTLE_RATES']`), `bootstrap.py` (moderator and "Forum Members" groups, image permissions, workflow), `checks.py` (PostgreSQL check). Moderation and trust levels are the package's own.
- **Access**: guests may read public boards. Boards a guest must not see are set per board with the package's grants (`wagtail_forum.services.forum_permissions.set_grant` / `hide_for_everyone`) or a board password. Writing always needs login. `apps/forum_host/tests/test_public_reading.py` pins this down, including a test that fails if the package adds a view that would inherit the wrong default.
- **API**: mounted at `/api/v1/forum/`. Guests may `GET` categories, boards, topics, posts and search; creating topics and posts needs login. The full route list is `wagtail_forum/api/urls.py` in the installed package.
- **Frontend**: `frontend/src/forum/` is a TypeScript copy of the forum UI from `plant_id_community/web/src` (same commit as the pin in `requirements.in`), with `@/` imports rewritten to `@forum/`. Routes: `/forum/*` (public) and `/messages/*` (login), wired in `App.jsx`. Styles are scoped to `.forum-root` in `src/forum/forum.css`. Its `--gt-*` tokens point at the app's `--t-*` role tokens, so the forum follows the learner's theme (Light, Dark, Ultra Dark); write no colour values there. Per-forum themes (`data-forum-theme`) set no colours here (owner, 2026-12-08). It uses the site's fonts (Instrument Sans, Manrope for headings, JetBrains Mono) from `src/styles/index.css`; `src/styles/fonts.test.ts` fails if the forum sets its own (owner, 2026-12-08).
- **`/forum/` itself**: the package's `ForumIndex` Wagtail page has this address and renders only a bare board list. `apps.frontend.views.forum_home_view`, routed above the Wagtail catch-all in `learning_community/urls.py`, serves the React app there instead and falls back to the Wagtail page when no build is on disk. So the Wagtail userbar, and a privacy setting or unpublish on that page, have no effect at `/forum/`; board access is enforced by the API.
- **Files that differ from upstream** (a re-copy must carry these edits over; everything else is identical apart from the import rewrite):
  - written here, no upstream version or fully replaced: `ForumLayout.tsx`, `routes.tsx`, `forum.css`, `config/api.ts`, `contexts/AuthContext.tsx`, `services/authService.ts`, `services/blogService.ts`, `utils/csrf.ts`, `utils/csrfFetch.ts`, `utils/logger.ts`, `utils/forumAvatars.ts` (and its test)
  - upstream files with local edits (plant features and branding removed, AI features off): `pages/forum/{CategoryListPage,ThreadDetailPage,ThreadListPage,SearchPage,NewThreadPage,UserProfilePage,ConversationPage,MessagesPage}.tsx`, `components/forum/{TipTapEditor.tsx,SeasonStatsGrid.tsx,forumMentionNode.ts}`, `services/capabilityLatch.ts`, `types/index.ts`, `utils/forumTones.ts`
  - left out on purpose: tests, `PlantCareAskPanel`, `IdentificationCard`, `rail/FromTheBlogModule`, `pushService`, plant identification and diagnosis types
- **Not available here**: live updates over WebSocket (threads poll instead) and the AI features (thread summary, draft assist), which are switched off in `src/forum/services/capabilityLatch.ts`.
- **Package pin**: `requirements.in` pins `wagtail_forum` to a commit on plant_id_community `main` that ships the package's templates and static files in non-editable installs (plant_id_community PR #1455). Do not pin anything older: earlier builds install Python files only, and the forum's admin pages then fail with `TemplateDoesNotExist`.
- **Old forum data**: a database that ran the removed django-machina forum still holds its tables. `manage.py drop_legacy_forum_tables` lists them and drops them only with `--confirm`; back the database up first.
