"""Create the forum's starting structure. Safe to run on every deploy."""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand, CommandError
from wagtail.models import Site
from wagtail_forum.collections import get_forum_image_collection
from wagtail_forum.models import Forum, ForumIndex

# The slug the package's own migration gives the category it creates, so a
# seed after that migration reuses it and does not add a second "General".
DEFAULT_CATEGORY_SLUG = "general"

# (name, slug, description) of the boards a new install starts with.
STARTER_BOARDS: tuple[tuple[str, str, str], ...] = (
    (
        "General Discussion",
        "general-discussion",
        "Introduce yourself and talk about learning to code.",
    ),
    (
        "Python Help",
        "python-help",
        "Stuck on an exercise or an error message? Ask here.",
    ),
    (
        "Show Your Work",
        "show-your-work",
        "Share what you have built and get feedback.",
    ),
)


def ensure_default_category() -> Forum:
    """Return the first category, creating "General" when there is none."""
    category = (
        Forum.objects.filter(forum_type=Forum.CATEGORY)
        .order_by("position", "id")
        .first()
    )
    if category is None:
        category = Forum.objects.create(
            forum_type=Forum.CATEGORY, name="General", slug=DEFAULT_CATEGORY_SLUG
        )
    return category


class Command(BaseCommand):
    help = (
        "Ensure the forum index page, a category with starter boards and the "
        "forum image collection exist. Creates nothing that is already there."
    )

    def handle(self, *args: Any, **options: Any) -> None:
        # The index must sit under the site's root page. A page attached to
        # the tree root instead has no URL and is never served.
        try:
            site_root = Site.objects.get(is_default_site=True).root_page
        except Site.DoesNotExist as exc:
            raise CommandError(
                "No default Wagtail site found. Run `migrate` and "
                "`create_wagtail_site` first."
            ) from exc
        except Site.MultipleObjectsReturned as exc:
            raise CommandError(
                "More than one default Wagtail site found; fix the "
                "is_default_site flags first."
            ) from exc

        # While a ForumIndex exists, the package shows forums only if one
        # index is live and has no privacy restriction. Publishing it here is
        # what makes the boards below visible.
        if ForumIndex.objects.exists():
            self.stdout.write("Forum index page already exists.")
            if not ForumIndex.objects.live().exists():
                self.stdout.write(
                    self.style.WARNING(
                        "It is not published, so every board is hidden. "
                        "Publish it in the Wagtail admin to open the forum."
                    )
                )
        else:
            index = site_root.add_child(
                instance=ForumIndex(title="Forum", slug="forum")
            )
            index.save_revision().publish()
            self.stdout.write(self.style.SUCCESS("Created forum index page."))

        if Forum.objects.filter(forum_type=Forum.FORUM).exists():
            self.stdout.write("Boards already exist; none created.")
        else:
            category = ensure_default_category()
            for position, (name, slug, description) in enumerate(STARTER_BOARDS):
                Forum.objects.create(
                    forum_type=Forum.FORUM,
                    parent=category,
                    name=name,
                    slug=slug,
                    description=description,
                    position=position,
                )
            self.stdout.write(
                self.style.SUCCESS(f"Created {len(STARTER_BOARDS)} starter boards.")
            )

        # Created here, single-threaded, so two first-ever uploads cannot race
        # each other into creating the collection twice.
        get_forum_image_collection()
        self.stdout.write("Forum image collection is in place.")
