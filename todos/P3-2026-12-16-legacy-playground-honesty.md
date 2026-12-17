---
title: "Legacy playgrounds: save that saves nothing, page-wide shortcuts"
status: backlog
priority: low
created: 2026-12-16
updated: 2026-12-16
labels: [frontend]
---

# Legacy playgrounds: save that saves nothing, page-wide shortcuts

## Summary

The legacy playground's Save writes to a localStorage key nothing reads, and its editor captures Ctrl+S/Ctrl+Enter for the whole page.

## Background

From the December 2026 code audit. `AdvancedCodePlayground.jsx` (~:91) `saveCode` calls a no-op default `onSave` (its live caller passes none) then `localStorage.setItem('playground_backup', …)` — the key is written twice in the repo and read nowhere, with no feedback and no guard if `setItem` throws; it still serves `/playground-legacy`. `EditableCodePlayground.jsx` (~:138) appends "✅ Code saved successfully!" unconditionally (its caller works around it with `enableSave={false}`), and its `document`-level key handler (~:191) has no event-target check, so Ctrl+Enter anywhere on the page runs the code and Ctrl+S is swallowed even when save is a no-op. `InteractiveCodeEditor.jsx` (~:157) reads answers via `document.querySelectorAll('.cm-blank-input')`, so two instances on one page overwrite each other's same-numbered blanks, and its `useMemo` deps include a fresh object literal (~:383, ~:417) so extensions rebuild every render.

## Acceptance Criteria

- [ ] `/playground-legacy` Save either persists somewhere readable (and restores) or is removed/honestly labelled — no write-only storage, no fake success line in output
- [ ] Ctrl+S/Ctrl+Enter only act when focus is in the editor
- [ ] `InteractiveCodeEditor` scopes blank reads to its own DOM subtree and memoizes extensions properly — or is deleted with its demo routes (see the P3 dead-surface todo; coordinate, don't duplicate)

## Implementation Notes

Files: `frontend/src/components/code-editor/AdvancedCodePlayground.jsx`, `EditableCodePlayground.jsx`, `InteractiveCodeEditor.jsx`. First check whether `/playground-legacy` is still wanted at all — deleting the route may be the whole fix; that decision overlaps `todos/P3-2026-12-16-frontend-dead-surface-and-bundle.md`, so do these in one PR or sequence them.

## Scope Contract

- **Files in scope:** the three components above (+ `App.jsx` if a route is removed)

## Dependencies

Coordinate with `todos/P3-2026-12-16-frontend-dead-surface-and-bundle.md`.

## Updates

### 2026-12-16

- Created from the December 2026 code audit (Medium/Low findings, frontend components).
