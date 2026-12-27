---
title: "The Profile and Settings menu links lead to no page"
status: done
priority: medium
created: 2026-12-22
updated: 2026-12-26
labels: [frontend]
human_led: true
---

# The Profile and Settings menu links lead to no page

## Summary

The menu under the learner's name offers Profile and Settings, and neither address has a page. Either take them out or build the pages.

## Background

`userMenuItems` in `frontend/src/components/common/Navbar.jsx` links to `/profile` and `/settings`. `frontend/src/App.jsx` has no route for either. The HTML course's welcome now sends beginners to this very menu for the Dashboard, so more of them will open it.

## Acceptance Criteria

- [x] The owner's decision is written in this todo: remove the two links, or name what each page holds
- [x] Every link in the user menu, on wide and narrow screens, opens a page that exists, and a test compares the menu's addresses with the app's routes

## Implementation Notes

Files: `frontend/src/components/common/Navbar.jsx`, `frontend/src/App.jsx`. Removing the links is small; the pages would be a feature of their own with its own design. The tutor and theme choices have their own controls already.

## Scope Contract

- **Files in scope:** `frontend/src/components/common/Navbar.jsx` and its tests, if the links are removed
- Building the pages needs a design first and is not part of this todo

## Dependencies

None.

## Updates

### 2026-12-22

- Created from what was noticed while building the HTML course and the course opening.

### 2026-12-26

- Owner's decision: remove the two links until the pages are wanted. Done; `Navbar.test.tsx` compares both menus' addresses with the routes in `App.jsx`.
