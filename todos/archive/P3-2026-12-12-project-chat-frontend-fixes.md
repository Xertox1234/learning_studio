---
title: "Project AI chat: four small frontend fixes"
status: done
priority: low
created: 2026-12-12
updated: 2026-12-13
labels: [projects, ai-chat, frontend, accessibility, follow-up]
legacy_id: "042"
---

# Project AI chat: four small frontend fixes

## Summary

Four small faults in the project workspace's AI chat panel, left after the final review of the feature (PR #143). All are in `frontend/src/projects/`.

## Background

The chat was reviewed as a whole on 2026-12-12 and these points were left because none hurts a learner or leaks data. Split from the old todo 042 on 2026-12-13; the endpoint points are in `P3-2026-12-12-project-chat-endpoint-busy-cap.md` and the unverified remainder is in `P3-2026-12-12-project-chat-minor-points.md`.

Only the first point was confirmed against `main` on 2026-12-13. Reproduce each of the other three before changing code. If one cannot be reproduced, say so under `## Updates` as `Criterion N not met: could not reproduce` and leave the code alone.

## Acceptance Criteria

- [x] The tab strip's label reads "Open tabs", not "Open files" (`frontend/src/projects/EditorTabs.tsx`, the `aria-label` near line 83), because the strip can hold the "Suggested: …" tab. Tests that find the strip by name are updated.
- [x] The sentence "Wait for the answer to your last message." is cleared when the pending answer arrives, not only on the next send. `frontend/src/projects/useProjectChat.ts` sets it in the `result.status === 409` branch. A test in `frontend/src/projects/useProjectChat.test.ts` covers it.
- [x] A failed exchange stays in the panel and reads "The AI could not answer that." at once, the same as it does after a reload. A test covers it.
- [x] After a learner presses Review with the keyboard, focus moves to the review tab. A test covers the focus move.

## Implementation Notes

- Files: `frontend/src/projects/EditorTabs.tsx`, `frontend/src/projects/useProjectChat.ts`, `frontend/src/projects/ChatPanel.tsx`, `frontend/src/projects/SuggestionCard.tsx`, `frontend/src/projects/WorkspacePage.tsx`, and their test files in the same folder.
- Model text reaches the page as React text nodes only. Do not add `dangerouslySetInnerHTML`.
- The focus move changes an interactive learner-facing component, so run the `wcag-accessibility-auditor` agent on the diff if it is available, and report what it says.
- Checks: the four `frontend/` checks in `CLAUDE.md` (type-check, lint, Vitest, build).

## Scope Contract

- **Files in scope:** `frontend/src/projects/**`.
- No backend changes. No change to the tutor.

## Dependencies

None.

## Updates

### 2026-12-13

- Split from todo 042 during the backlog triage.

### 2026-12-13 (implemented)

- All four points reproduced against `main` with failing tests before the change.
- No test found the tab strip by name, so the tabs-pattern test in `WorkspacePage.test.tsx` now finds it as "Open tabs".
- A failed answer is recognised by the one 503 that carries `remaining` (the server's "could not answer" reply, which marks the row failed). The kept exchange has a local negative id until a reload; the network-error recovery check allows for those.
- On a phone, Review now focuses the review tab instead of the editor panel, to meet criterion 4 on both layouts.
