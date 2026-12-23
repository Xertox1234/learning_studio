---
title: "Adding a user in the admin fails when a profile field is changed too"
status: done
priority: low
created: 2026-12-22
updated: 2026-12-22
labels: [backend, admin, users]
---

# Adding a user in the admin fails when a profile field is changed too

## Summary

On the Django admin's "Add user" page, changing anything in the Profile section, such as the tutor, and saving gives a server error, and no user is created. Leaving that section alone works.

## Background

`UserProfileInline` in `apps/users/admin.py` puts the profile on the add page. Saving the new user runs the `ensure_user_profile` receiver in `apps/users/models.py`, which creates the profile. The inline form then tries to create a second one, and PostgreSQL refuses it: `IntegrityError: duplicate key value violates unique constraint "users_userprofile_user_id_key"`. Django skips an inline form nobody changed, which is why the untouched form works.

Reproduced on 2026-12-22 against a test database, by posting the add page's own form with the tutor changed. The problem is older than pull request 215, which rewrote the receiver.

## Acceptance Criteria

- [x] A test posts the add page at `/django-admin/users/user/add/` with a profile field changed: the user is created, has exactly one profile, and either the choice is kept or the section was not offered. The test fails on the code as it is today
- [x] A test posts the add page with the profile untouched: the user is created with exactly one profile
- [x] A test shows that the change page of an existing user still shows and saves the profile
- [x] The backend tests, `manage.py check`, the missing-migration check and `mypy` pass

## Implementation Notes

The simplest fix is not to show the inline on the add page: `get_inlines` (or `get_inline_instances`) in `UserAdmin`, `apps/users/admin.py`, returns none when there is no user yet. Django's own add page works that way too: name and password first, the rest on the change page that opens next. Do not change `ensure_user_profile`: registration depends on it.

`DeletedUserAdmin` and the other classes in the same file must behave as before. Put the tests in a new file, `apps/users/tests/test_admin_add_user.py`. Post every field the page sends, `lesson_tour_seen` as `[]` included: an empty value there causes a different error.

This is user administration, so the change gets the `/code-review` pass.

## Scope Contract

- **Files in scope:** `apps/users/admin.py`, `apps/users/tests/test_admin_add_user.py`
- No model, receiver or migration changes

## Dependencies

None.

## Updates

### 2026-12-22

- Created.
- Done: `UserAdmin.get_inlines` leaves the Profile section off the add page; the change page that opens next has it. The new tests post the form the page renders, and the changed-profile test failed with the `IntegrityError` above before the fix.
