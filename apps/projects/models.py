import re
from typing import Any

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import models
from django.db.models.functions import Lower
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
