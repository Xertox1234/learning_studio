import re
from typing import Any

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower
from django.db.models.signals import pre_delete
from django.dispatch import receiver
from django.utils import timezone

FILE_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$")
ALLOWED_EXTENSIONS = (".html", ".css", ".js", ".json", ".txt", ".md", ".svg")


def validate_file_name(name: str) -> None:
    """Raise ValidationError unless name is a legal project file name."""
    if not FILE_NAME_RE.match(name):
        raise ValidationError(
            "File names use letters, digits, dots, hyphens and underscores, "
            "start with a letter or digit, and have at most 64 characters."
        )
    if not name.lower().endswith(ALLOWED_EXTENSIONS):
        raise ValidationError("File names must end in " + ", ".join(ALLOWED_EXTENSIONS) + ".")


class Project(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="projects",
    )
    name = models.CharField(max_length=80)
    kind = models.CharField(max_length=20, choices=[("web", "Web")], default="web")
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        ordering = ["-updated_at"]
        indexes = [models.Index(fields=["user", "updated_at"])]

    def __str__(self) -> str:
        return self.name


class ProjectFile(models.Model):
    project = models.ForeignKey(Project, on_delete=models.CASCADE, related_name="files")
    name = models.CharField(max_length=64, validators=[validate_file_name])
    content = models.TextField(blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(Lower("name"), "project", name="unique_file_name_per_project")
        ]

    def __str__(self) -> str:
        return self.name

    def save(self, *args: Any, **kwargs: Any) -> None:
        super().save(*args, **kwargs)
        Project.objects.filter(pk=self.project_id).update(updated_at=timezone.now())


class ProjectChatMessage(models.Model):
    """One question to the project AI chat and its reply.

    ``files`` is a list of ``{"name": str, "content": str}`` the reply proposes.
    Rows older than 90 days are deleted by ``manage.py prune_tutor_chats``.
    A row whose project was deleted keeps no text and has no project.
    """

    class Status(models.TextChoices):
        PENDING = "pending", "Waiting for the model"
        ANSWERED = "answered", "Answered"
        FAILED = "failed", "Failed"

    user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="project_chat_messages",
    )
    # Not CASCADE: the rows are the daily limit's count, so deleting a project
    # must not hand back its messages. ``empty_chat_of_deleted_project`` removes
    # their words; the bare row (user, status, model, cost, time) stays.
    project = models.ForeignKey(
        Project, on_delete=models.SET_NULL, null=True, related_name="chat_messages"
    )
    question = models.TextField()
    say = models.TextField(blank=True)
    files = models.JSONField(default=list)
    status = models.CharField(max_length=8, choices=Status.choices, default=Status.PENDING)
    model = models.CharField(max_length=100, blank=True)
    cost_usd = models.DecimalField(max_digits=10, decimal_places=6, default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["user", "created_at"]),
            models.Index(fields=["project", "created_at"]),
        ]

    def __str__(self) -> str:
        return f"{self.project}: {self.question[:40]}"


@receiver(pre_delete, sender=Project)
def empty_chat_of_deleted_project(sender: type[Project], instance: Project, **kwargs: Any) -> None:
    """The learner's words and the suggested files go with the project, the row stays."""
    ProjectChatMessage.objects.filter(project=instance).update(question="", say="", files=[])
