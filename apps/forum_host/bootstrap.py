"""Create what the forum needs that its migrations do not.

``wagtail_forum`` fails closed: with no moderation workflow assigned to Topic
and Post, a post from an untrusted member stays a draft and never becomes
visible. Its migrations do not create that workflow, nor a moderator group,
because both are site policy. This module creates them after every migrate.
"""

import logging
from typing import Any

from django.db.models.signals import post_migrate, post_save

logger = logging.getLogger(__name__)

MODERATOR_GROUP_NAME = "Forum Moderators"
# Every user is put in this group. It carries the right to upload images into
# the forum's image collection; taking a user out of it withdraws that right.
MEMBER_GROUP_NAME = "Forum Members"
MEMBER_IMAGE_CODENAMES = ("add_image", "choose_image")
MODERATOR_IMAGE_CODENAMES = ("change_image",)

MODERATOR_CODENAMES = [
    "view_topic",
    "change_topic",
    "delete_topic",
    "publish_topic",
    "view_post",
    "change_post",
    "delete_post",
    "publish_post",
    # Without these a moderator can unpublish a post but cannot open or
    # dismiss the report that flagged it.
    "view_report",
    "change_report",
]


def ensure_forum_bootstrap(sender: Any, **kwargs: Any) -> None:
    """Idempotently create the moderation workflow, the forum groups and
    their image permissions.

    Runs when this app's own ``post_migrate`` fires. This app is listed after
    ``wagtail_forum``, so the package's tables and permission rows exist by then.
    """
    if getattr(sender, "label", None) != "forum_host":
        return

    from django.contrib.auth.models import Group, Permission
    from django.db import DEFAULT_DB_ALIAS, connection
    from wagtail.models import Workflow
    from wagtail_forum.models import Topic
    from wagtail_forum.workflow import ensure_default_workflow

    if kwargs.get("using", DEFAULT_DB_ALIAS) != DEFAULT_DB_ALIAS:
        return
    # A partial migrate (`migrate <one app>` on a new database, or migrating
    # the forum back to zero) fires this signal while tables are missing.
    # Skip quietly; the next full migrate does the work.
    needed = {model._meta.db_table for model in (Workflow, Topic, Group, Permission)}
    if not needed <= set(connection.introspection.table_names()):
        logger.warning("Forum tables not all present yet; forum bootstrap skipped.")
        return

    ensure_default_workflow()

    group, _ = Group.objects.get_or_create(name=MODERATOR_GROUP_NAME)
    perms = Permission.objects.filter(
        content_type__app_label="wagtail_forum",
        content_type__model__in=["topic", "post", "report"],
        codename__in=MODERATOR_CODENAMES,
    ) | Permission.objects.filter(
        # Without access_admin a moderator-only user cannot log into /admin/.
        content_type__app_label="wagtailadmin",
        codename="access_admin",
    )
    # add(), not set(): this runs on every migrate, and set() would strip
    # permissions an admin granted the group by hand.
    group.permissions.add(*perms)

    _ensure_forum_image_permissions()


def _ensure_forum_image_permissions() -> None:
    """Give members and moderators Wagtail image rights on the forum collection.

    The package checks image uploads with Wagtail's own image permission
    policy, scoped to the forum's image collection:

    - members get ``add_image`` and ``choose_image``. Under Wagtail's
      ownership policy, ``add`` also lets a user edit or delete the images
      they uploaded themselves, and nobody else's;
    - moderators get ``change_image``, which covers editing and deleting any
      image in the collection.

    None of this lets anyone into the Wagtail admin.
    """
    from django.contrib.auth import get_user_model
    from django.contrib.auth.models import Group, Permission
    from wagtail.models import Collection, GroupCollectionPermission
    from wagtail_forum.collections import get_forum_image_collection

    # The root collection comes from a Wagtail data migration. On a partial
    # migrate it may not exist yet; the next full migrate finishes the job.
    if Collection.get_first_root_node() is None:
        logger.warning("No root collection yet; forum image permissions not set.")
        return

    collection = get_forum_image_collection()
    wanted = (*MEMBER_IMAGE_CODENAMES, *MODERATOR_IMAGE_CODENAMES)
    image_perms = {
        perm.codename: perm
        for perm in Permission.objects.filter(
            content_type__app_label="wagtailimages",
            content_type__model="image",
            codename__in=wanted,
        )
    }
    missing = [codename for codename in wanted if codename not in image_perms]
    if missing:
        logger.warning(
            "Image permissions %s do not exist yet; forum image uploads stay "
            "unavailable until the next migrate.",
            missing,
        )
        return

    members, created = Group.objects.get_or_create(name=MEMBER_GROUP_NAME)
    moderators, _ = Group.objects.get_or_create(name=MODERATOR_GROUP_NAME)
    for group, codenames in (
        (members, MEMBER_IMAGE_CODENAMES),
        (moderators, MODERATOR_IMAGE_CODENAMES),
    ):
        for codename in codenames:
            GroupCollectionPermission.objects.get_or_create(
                group=group, collection=collection, permission=image_perms[codename]
            )

    if created:
        # First run only: users who signed up before the forum existed. Not
        # repeated on later migrates, so a user an admin removed stays removed.
        # This is the only place the group is created (the sign-up receiver
        # below never creates it), so `created` reliably means "first run".
        members.user_set.add(*get_user_model()._default_manager.all())


def add_new_user_to_forum_members(
    sender: Any, instance: Any, created: bool, raw: bool = False, **kwargs: Any
) -> None:
    """Put every newly created user in the forum members group.

    If the group does not exist yet (a sign-up before the first migrate with
    the forum installed), do nothing: the bootstrap adds every existing user
    when it creates the group. Creating the group here would make the
    bootstrap think its first run had already happened and skip that step.
    """
    if not created or raw:
        return
    from django.contrib.auth.models import Group

    group = Group.objects.filter(name=MEMBER_GROUP_NAME).first()
    if group is not None:
        instance.groups.add(group)


def connect() -> None:
    """Register the receivers (called from the app config)."""
    from django.conf import settings

    post_migrate.connect(
        ensure_forum_bootstrap, dispatch_uid="forum_host.ensure_forum_bootstrap"
    )
    post_save.connect(
        add_new_user_to_forum_members,
        sender=settings.AUTH_USER_MODEL,
        dispatch_uid="forum_host.add_new_user_to_forum_members",
    )
