---
title: "The practice player's \"Words\" font has no name or licence on record"
status: backlog
priority: low
created: 2027-01-01
updated: 2027-01-01
labels: [frontend, practice, design]
---

# The practice player's "Words" font has no name or licence on record

## Summary

`frontend/src/practice/fonts/lesson-sans.woff2` is the font the practice player uses for what a tutor says and for a session's title. Nothing in the repository says which font it is or under which licence it may be shipped.

## Background

The design hook flagged four font names in `frontend/src/practice/practice.css` on 2027-01-01. Three are the player's own names for fonts that `DESIGN.md` declares (Manrope, Instrument Sans, JetBrains Mono), each with its licence file beside it in `frontend/src/practice/fonts/`. The fourth, `Words`, loads `lesson-sans.woff2`, which came in with commit `2a6e4ce` ("feat: the page of a practice session"). It has no licence file, `DESIGN.md` does not name it, and the session that found this had no tool that could read the file's own name. The player's look was approved by the owner on the iPhone, so the font was left as it is.

## Acceptance Criteria

- [ ] The font's real name is known, read from the file itself
- [ ] Its licence file is beside it in `frontend/src/practice/fonts/`, or the font is replaced by one whose licence allows shipping it
- [ ] `DESIGN.md` names the font and where it is used, or the player uses a font `DESIGN.md` already names and the owner has seen the change on a phone
- [ ] The design hook reports nothing for line 4 of `frontend/src/practice/practice.css`

## Implementation Notes

`frontend/src/practice/practice.css` line 4, and the rules that use `Words` (`#who`, `#say`, `#cover h1`, `.two .tag`). The practice player is security code with a policy of its own (`PRACTICE_SESSION_CSP`); a font change does not touch the policy, but a new font address would. After a change run `manage.py check_sessions` and, with a fresh build, `npx playwright test -c playwright.practice.config.js` in `frontend/`. A change of font is a change of look: the owner sees it before it is merged.

## Scope Contract

- **Files in scope:** `frontend/src/practice/fonts/*`, `frontend/src/practice/practice.css`, `DESIGN.md`, `.impeccable/config.json`
