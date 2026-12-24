from datetime import timedelta
from io import StringIO

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.management import call_command
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone

from apps.projects.models import (
    Project,
    ProjectChatMessage,
    ProjectChatUsage,
    ProjectFile,
    validate_file_name,
)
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


class ProjectChatMessageTests(TestCase):
    def setUp(self) -> None:
        self.user = get_user_model().objects.create_user(
            username="asker", email="asker@example.com", password="pw12345!x"
        )
        self.project = Project.objects.create(user=self.user, name="Demo")

    def message(self, question: str = "Why?") -> ProjectChatMessage:
        return ProjectChatMessage.objects.create(
            user=self.user, project=self.project, question=question
        )

    def test_a_new_message_is_pending_with_no_files(self) -> None:
        row = ProjectChatMessage.objects.get(pk=self.message().pk)
        self.assertEqual(row.status, ProjectChatMessage.Status.PENDING)
        self.assertEqual(row.status, "pending")
        self.assertEqual(row.files, [])
        self.assertEqual(row.say, "")

    def test_deleting_the_project_deletes_its_messages_only(self) -> None:
        self.message("My secret plan")
        other = Project.objects.create(user=self.user, name="Other")
        kept = ProjectChatMessage.objects.create(user=self.user, project=other, question="Keep")
        self.project.delete()
        self.assertEqual(list(ProjectChatMessage.objects.all()), [kept])

    def test_deleting_the_user_deletes_their_messages(self) -> None:
        self.message()
        self.user.delete()
        self.assertFalse(ProjectChatMessage.objects.exists())

    def test_prune_deletes_messages_older_than_ninety_days(self) -> None:
        old = self.message("old")
        recent = self.message("recent")
        now = timezone.now()
        ProjectChatMessage.objects.filter(pk=old.pk).update(created_at=now - timedelta(days=91))
        ProjectChatMessage.objects.filter(pk=recent.pk).update(created_at=now - timedelta(days=89))
        out = StringIO()
        call_command("prune_tutor_chats", stdout=out)
        self.assertEqual([row.question for row in ProjectChatMessage.objects.all()], ["recent"])
        cutoff = now - timedelta(days=90)
        self.assertIn(
            f"Deleted 0 tutor chat rows from before {cutoff:%Y-%m-%d}; "
            "emptied 0 kept for an unfinished lesson's points.",
            out.getvalue(),
        )
        self.assertIn("Deleted 1 project AI chat rows.", out.getvalue())

    def test_deleting_the_project_keeps_the_days_count(self) -> None:
        ProjectChatUsage.objects.create(user=self.user, day=timezone.now().date(), count=3)
        self.message()
        self.project.delete()
        self.assertEqual(ProjectChatUsage.objects.get().count, 3)

    def test_prune_deletes_counts_older_than_ninety_days(self) -> None:
        today = timezone.now().date()
        for days in (91, 89):
            ProjectChatUsage.objects.create(
                user=self.user, day=today - timedelta(days=days), count=1
            )
        call_command("prune_tutor_chats", stdout=StringIO())
        self.assertEqual(ProjectChatUsage.objects.get().day, today - timedelta(days=89))

    def test_prune_dry_run_keeps_messages_and_counts(self) -> None:
        old = timezone.now() - timedelta(days=91)
        ProjectChatMessage.objects.filter(pk=self.message().pk).update(created_at=old)
        ProjectChatUsage.objects.create(user=self.user, day=old.date(), count=1)
        out = StringIO()
        call_command("prune_tutor_chats", "--dry-run", stdout=out)
        self.assertEqual(ProjectChatMessage.objects.count(), 1)
        self.assertEqual(ProjectChatUsage.objects.count(), 1)
        self.assertIn("Would delete 1 project AI chat rows and 1 daily counts.", out.getvalue())

    def test_admin_shows_the_question_and_reply_read_only(self) -> None:
        row = self.message("How do I centre a div?")
        ProjectChatMessage.objects.filter(pk=row.pk).update(
            say="Use flexbox.", files=[{"name": "style.css", "content": "body{display:flex}"}]
        )
        admin_user = get_user_model().objects.create_superuser(
            username="boss", email="boss@example.com", password="pw12345!x"
        )
        self.client.force_login(admin_user)
        page = self.client.get(reverse("admin:projects_projectchatmessage_change", args=[row.pk]))
        self.assertContains(page, "How do I centre a div?")
        self.assertContains(page, "Use flexbox.")
        self.assertContains(page, "body{display:flex}")
        self.assertNotContains(page, 'name="_save"')
        add = self.client.get(reverse("admin:projects_projectchatmessage_add"))
        self.assertEqual(add.status_code, 403)
