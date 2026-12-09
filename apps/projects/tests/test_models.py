from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase

from apps.projects.models import Project, ProjectFile, validate_file_name
from apps.projects.starter import STARTER_FILES


class ProjectModelTests(TestCase):
    def setUp(self) -> None:
        self.user = get_user_model().objects.create_user(
            username="maker", email="maker@example.com", password="pw12345!x"
        )
        self.project = Project.objects.create(user=self.user, name="Demo")

    def test_file_names(self) -> None:
        for good in ("index.html", "a-b_c.2.js"):
            validate_file_name(good)
        for bad in ("", ".hidden.js", "dir/a.js", "a.php", "a", "a" * 62 + ".js"):
            with self.subTest(name=bad):
                with self.assertRaises(ValidationError):
                    validate_file_name(bad)

    def test_duplicate_name_ignoring_case_is_refused(self) -> None:
        ProjectFile.objects.create(project=self.project, name="style.css")
        with self.assertRaises(IntegrityError), transaction.atomic():
            ProjectFile.objects.create(project=self.project, name="Style.css")

    def test_saving_a_file_bumps_the_project(self) -> None:
        before = Project.objects.get(pk=self.project.pk).updated_at
        file = ProjectFile(project=self.project, name="a.js")
        file.save()
        after = Project.objects.get(pk=self.project.pk).updated_at
        self.assertGreater(after, before)

    def test_deleting_a_project_deletes_its_files(self) -> None:
        ProjectFile.objects.create(project=self.project, name="a.js")
        self.project.delete()
        self.assertEqual(ProjectFile.objects.count(), 0)

    def test_starter_files(self) -> None:
        self.assertEqual(set(STARTER_FILES), {"index.html", "style.css", "script.js"})
        self.assertIn("style.css", STARTER_FILES["index.html"])
        self.assertIn("script.js", STARTER_FILES["index.html"])
        self.assertIn("console.log", STARTER_FILES["script.js"])
