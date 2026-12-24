---
title: "Old playground page hides why code failed"
status: blocked
priority: low
created: 2026-12-24
updated: 2026-12-24
labels: [legacy, templates]
blocked_reason: "templates/learning/ is being redesigned; owner decides whether this page is still worth a fix"
human_led: true
---

# Old playground page hides why code failed

## Summary

Once the code runner image is rebuilt, the old playground template shows only "The code did not run." when a learner's code raises, where it used to show the output and traceback.

## Background

`/playground/` falls back to `templates/learning/code_playground_modern.html` only when there is no React build. The runner now reports code that raises as a failure, and the template's failure branch does not show the output. The December run left it alone because of the owner's ruling that `templates/learning/` is being redesigned.

## Acceptance Criteria

- [ ] The owner has said whether to fix the template or leave it for the redesign
- [ ] If fixed: code that raises shows its output and traceback on that page, inserted as text and never as HTML

## Implementation Notes

File: `templates/learning/code_playground_modern.html`. The fix is a few lines. Compare how the React editors read `output` and `error` from the run answer.

## Scope Contract

- **Files in scope:** `templates/learning/code_playground_modern.html`
- No change to the API

## Dependencies

- `todos/P2-2026-12-16-code-exec-output-and-result-honesty.md`

## Updates

### 2026-12-24

- Created from the leftovers of the December 2026 `/todo` run (pull requests #231 to #245).
