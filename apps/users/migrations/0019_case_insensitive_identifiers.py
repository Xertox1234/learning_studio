"""Usernames and emails become unique ignoring case.

Accounts that already clash are reported and stop the migration; nothing is
changed or deleted, because only a person can say which account is which.
"""

from typing import Any

from django.contrib.postgres.aggregates import ArrayAgg
from django.db import migrations, models
from django.db.models import Count
from django.db.models.functions import Lower


def refuse_case_clashes(apps: Any, schema_editor: Any) -> None:
    """Raise, naming account ids only, when two accounts differ just by case.

    Without this PostgreSQL would refuse the index itself, and its message
    prints the whole email address.
    """
    # Not .objects: that manager hides soft-deleted accounts, and the index
    # covers them.
    users = apps.get_model("users", "User")._base_manager.using(schema_editor.connection.alias)
    clashes = []
    for field in ("username", "email"):
        groups = (
            users.annotate(folded=Lower(field))
            .values("folded")
            .annotate(accounts=Count("pk"), ids=ArrayAgg("pk", order_by="pk"))
            .filter(accounts__gt=1)
            .order_by("ids")
            .values_list("ids", flat=True)
        )
        clashes += [f"  {field}: account ids {', '.join(map(str, ids))}" for ids in groups]
    if clashes:
        raise RuntimeError(
            "These accounts have the same username or email apart from upper and lower "
            "case. Nothing was changed. Rename or remove the extra ones, then run "
            "migrate again:\n" + "\n".join(clashes)
        )


class Migration(migrations.Migration):

    dependencies = [
        # First, so a deleted account's old username cannot count as a clash.
        ("users", "0018_anonymise_deleted_usernames"),
    ]

    operations = [
        migrations.RunPython(refuse_case_clashes, migrations.RunPython.noop),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                Lower("username"),
                name="user_username_ci_unique",
                violation_error_message="A user with that username already exists.",
            ),
        ),
        migrations.AddConstraint(
            model_name="user",
            constraint=models.UniqueConstraint(
                Lower("email"),
                name="user_email_ci_unique",
                violation_error_message="A user with that email already exists.",
            ),
        ),
    ]
