---
title: "Frontend dead surface, demo routes and bundle splitting"
status: backlog
priority: low
created: 2026-12-16
updated: 2026-12-26
labels: [frontend]
---

# Frontend dead surface, demo routes and bundle splitting

## Summary

Demo/test pages ship in the production bundle, every page is statically imported (editors included) for anonymous visitors, and the error boundary invents support IDs nothing can look up.

## Background

From the December 2026 code audit. `App.jsx` exposes public `/test`, public `tutor-demo`, and signed-in `playground-legacy`/`codemirror-demo`/`minimal-code-demo` (~:93, ~:141), statically importing every page including CodeMirror-heavy playgrounds and the project workspace (~:8) — the only `React.lazy` is the tutor demo; no `manualChunks` in `frontend/vite.config.js`. `App-minimal.jsx` and `SimpleApp.jsx` are dead files; `code-editor/index.js` (~:12) re-exports `CodeBlockTest` through the barrel real pages import. `ErrorBoundary.jsx` (~:31) generates a local `err_…` ID, logs only to console, yet tells users to quote the ID to support (~:148), and Try Again just re-renders the same children. `AuthContext` rebuilds its provider value every render (~:214) — `ThemeContext.tsx` (~:44) shows the memoised pattern.

## Acceptance Criteria

- [ ] Demo/test routes are dev-only or deleted (decide per route); dead app files and test-component barrel exports removed
- [ ] Route-level lazy loading for the heavy/signed-in pages (workspace, playgrounds, exercises); home/catalogue bundle no longer includes CodeMirror — show before/after bundle sizes in the PR
- [ ] Error boundary copy no longer promises a lookup-able ID (or errors are actually reported somewhere); AuthContext value memoised

## Implementation Notes

Files: `frontend/src/App.jsx`, `frontend/src/main.jsx` (check entry), `frontend/vite.config.js`, `frontend/src/components/code-editor/index.js`, `frontend/src/components/common/ErrorBoundary.jsx`, `frontend/src/contexts/AuthContext.jsx`. Careful: Django serves the same build at deep links — lazy chunks must resolve via the existing static serving (check `apps/frontend/` serving + a production build locally).

## Scope Contract

- **Files in scope:** the files above; route deletions only for demo/test paths

## Dependencies

Coordinate with `todos/P3-2026-12-16-legacy-playground-honesty.md` (same components).

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Low findings, frontend core + components).

### 2026-12-26

- Pages now load when opened (`App.jsx`), so the lazy-loading half of criterion 2 is done. Still open: the demo routes, the dead files, the error boundary's ID and the AuthContext value.
