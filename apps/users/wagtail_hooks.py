"""Make the Wagtail admin's user delete a soft delete.

Wagtail deletes a user in two places: the user's delete page runs the
"delete" action registered for the model, and the listing's bulk delete runs
DeleteBulkAction.execute_action, which deletes a queryset. Both are replaced
here so the account is anonymised and closed (User.soft_delete) and the rows
that point at it stay. The Django admin does the same (apps/users/admin.py).
"""

from __future__ import annotations

from typing import Any

from django.contrib.auth import get_user_model
from django.db import transaction
from wagtail import hooks
from wagtail.actions import ActionRegistry
from wagtail.actions.delete import DeleteAction
from wagtail.log_actions import log
from wagtail.users.views.bulk_actions.delete import DeleteBulkAction

from apps.users.models import ADMIN_DELETE_REASON, soft_delete_each


class SoftDeleteUserAction(DeleteAction):
    """The user delete page's action: soft-delete instead of delete."""

    def _delete(self) -> None:
        with transaction.atomic():
            if self.log_action:
                log(instance=self.instance, action=self.log_action, user=self.user, deleted=True)
            self.instance.soft_delete(reason=ADMIN_DELETE_REASON)
        # soft_delete saves a fresh copy; reload, so the after_delete_user
        # hooks see the anonymised account. Only the name stays on this copy,
        # so the success message names the account staff chose to delete.
        username = self.instance.username
        self.instance.refresh_from_db()
        self.instance.username = username


@hooks.register("register_actions")
def register_soft_delete_user_action(registry: ActionRegistry) -> None:
    # Registered on the user model, so it wins over the DeleteAction that
    # Wagtail registers on models.Model.
    registry.register(get_user_model(), SoftDeleteUserAction)


class SoftDeleteUsersBulkAction(DeleteBulkAction):
    """The listing's bulk delete: soft-delete each selected user.

    Wagtail wraps this in one transaction; soft_delete_each gives each user
    a savepoint, so one failure does not undo the users before it.
    """

    @classmethod
    def execute_action(cls, objects: Any, model: Any = None, **kwargs: Any) -> tuple[int, int]:
        return soft_delete_each(objects, ADMIN_DELETE_REASON), 0


# Bulk actions are keyed by action type, and the last one registered wins.
# order=1 puts this after wagtail.users' own DeleteBulkAction (order 0).
hooks.register("register_bulk_action", SoftDeleteUsersBulkAction, order=1)
