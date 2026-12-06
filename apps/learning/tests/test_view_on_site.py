"""The legacy models have no page on the site, so admin must not link to one.

Their template routes were removed when the React app took over, and the
React pages show Wagtail pages, not these rows. A `get_absolute_url` that
reverses a removed route makes admin's "View on site" answer 500.
"""

from django.contrib.auth import get_user_model
from django.contrib.contenttypes.models import ContentType
from django.db.models import Model
from django.test import TestCase

from apps.learning.community_models import Discussion, StudyGroup
from apps.learning.models import Category, Course, LearningPath, Lesson

User = get_user_model()

MODELS_WITHOUT_PAGES: list[type[Model]] = [
    Category,
    Course,
    Lesson,
    LearningPath,
    Discussion,
    StudyGroup,
    User,
]


class ViewOnSiteTests(TestCase):
    def setUp(self) -> None:
        self.admin = User.objects.create_superuser(
            username="site-admin", email="site-admin@example.com", password="unused-pass-123"
        )
        self.client.force_login(self.admin)

    def view_on_site(self, obj: Model) -> int:
        content_type = ContentType.objects.get_for_model(obj)
        response = self.client.get(f"/django-admin/r/{content_type.pk}/{obj.pk}/")
        return response.status_code

    def test_category_has_no_page(self) -> None:
        category = Category.objects.create(name="Basics", slug="basics")
        self.assertEqual(self.view_on_site(category), 404)

    def test_user_has_no_page(self) -> None:
        self.assertEqual(self.view_on_site(self.admin), 404)

    def test_admin_change_page_has_no_view_on_site_link(self) -> None:
        category = Category.objects.create(name="Basics", slug="basics")
        response = self.client.get(f"/django-admin/learning/category/{category.pk}/change/")
        self.assertEqual(response.status_code, 200)
        self.assertNotContains(response, "View on site")

    def test_no_legacy_model_claims_a_page(self) -> None:
        for model in MODELS_WITHOUT_PAGES:
            with self.subTest(model=model.__name__):
                self.assertFalse(hasattr(model, "get_absolute_url"))
