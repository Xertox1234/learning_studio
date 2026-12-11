"""A learner's private web projects and their files."""

from __future__ import annotations

from typing import Any, cast

from django.conf import settings
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.db.models import QuerySet
from django.http import Http404
from rest_framework import serializers, status
from rest_framework.permissions import IsAuthenticated
from rest_framework.request import Request
from rest_framework.response import Response
from rest_framework.throttling import SimpleRateThrottle
from rest_framework.views import APIView

from apps.projects.models import Project, ProjectFile, validate_file_name
from apps.projects.starter import STARTER_FILES
from apps.users.models import User

DEFAULT_PROJECT_NAME = "Untitled project"
MAX_NAME_CHARS = 80
BAD_FILE_NAME = (
    "Use letters, numbers, dots, dashes and underscores, "
    "ending in .html, .css, .js, .json, .txt, .md or .svg."
)
DUPLICATE_FILE_NAME = "That file name is already used in this project."
BAD_PROJECT_NAME = f"Give the project a name of up to {MAX_NAME_CHARS} characters."
BAD_CONTENT = "The file's content must be text."
# PostgreSQL cannot store the NUL character in text.
NUL_TEXT = "This text has a character that cannot be saved. Remove it and try again."


def _too_many_projects() -> str:
    return f"You can have up to {settings.PROJECTS_MAX_PER_USER} projects."


def _too_many_files() -> str:
    return f"A project can have up to {settings.PROJECTS_MAX_FILES} files."


def _too_long() -> str:
    return f"A file can hold up to {settings.PROJECTS_MAX_FILE_CHARS:,} characters."


class ProjectsThrottle(SimpleRateThrottle):
    """Per user. Own scope because autosave alone can approach the general 100/minute."""

    scope = "projects"

    def get_cache_key(self, request: Request, view: Any) -> str | None:
        if not (request.user and request.user.is_authenticated):
            return None  # IsAuthenticated answers visitors
        return self.cache_format % {"scope": self.scope, "ident": request.user.pk}


class ProjectFileSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectFile
        fields = ["id", "name", "content", "updated_at"]


class ProjectListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Project
        fields = ["id", "name", "kind", "updated_at"]


class ProjectDetailSerializer(serializers.ModelSerializer):
    files = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = ["id", "name", "kind", "updated_at", "files"]

    def get_files(self, project: Project) -> list[dict[str, Any]]:
        files = project.files.order_by("name")
        return cast(list[dict[str, Any]], ProjectFileSerializer(files, many=True).data)


def _refuse(message: str) -> Response:
    return Response({"error": message}, status=status.HTTP_400_BAD_REQUEST)


def _body(request: Request) -> dict[str, Any]:
    data = request.data
    return data if isinstance(data, dict) else {}


def _clean_project_name(value: object) -> str | None:
    """The trimmed name, or None when it is not 1 to 80 characters."""
    if not isinstance(value, str):
        return None
    name = value.strip()
    return name if 1 <= len(name) <= MAX_NAME_CHARS else None


def _bad_file_name(value: object) -> bool:
    if not isinstance(value, str):
        return True
    try:
        validate_file_name(value)
    except ValidationError:
        return True
    return False


def _name_taken(project: Project, name: str, exclude_pk: int | None = None) -> bool:
    taken = project.files.filter(name__iexact=name)
    if exclude_pk is not None:
        taken = taken.exclude(pk=exclude_pk)
    return taken.exists()


def _own_projects(request: Request) -> QuerySet[Project]:
    # Every query on projects goes through here. Staff and superusers get no
    # extra access, unlike the rule in .claude/rules/api.md: a learner's
    # project is private to the learner, and another person's id is a 404.
    return Project.objects.filter(user=cast(User, request.user))


def _locked_project(request: Request, project_id: int) -> Project:
    """The caller's project with its row locked; use inside transaction.atomic()."""
    project = _own_projects(request).select_for_update().filter(pk=project_id).first()
    if project is None:
        raise Http404
    return project


class ProjectListView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ProjectsThrottle]

    def get(self, request: Request) -> Response:
        return Response(ProjectListSerializer(_own_projects(request), many=True).data)

    def post(self, request: Request) -> Response:
        data = _body(request)
        name = _clean_project_name(data.get("name", DEFAULT_PROJECT_NAME))
        if name is None:
            return _refuse(BAD_PROJECT_NAME)
        if "\x00" in name:
            return _refuse(NUL_TEXT)
        user = cast(User, request.user)  # IsAuthenticated: never anonymous
        with transaction.atomic():
            User.objects.select_for_update().filter(pk=user.pk).first()
            if Project.objects.filter(user=user).count() >= settings.PROJECTS_MAX_PER_USER:
                return _refuse(_too_many_projects())
            project = Project.objects.create(user=user, name=name)
            ProjectFile.objects.bulk_create(
                [
                    ProjectFile(project=project, name=file_name, content=content)
                    for file_name, content in STARTER_FILES.items()
                ]
            )
        return Response(ProjectDetailSerializer(project).data, status=status.HTTP_201_CREATED)


class ProjectDetailView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ProjectsThrottle]

    def get(self, request: Request, project_id: int) -> Response:
        project = _own_projects(request).filter(pk=project_id).first()
        if project is None:
            raise Http404
        return Response(ProjectDetailSerializer(project).data)

    def patch(self, request: Request, project_id: int) -> Response:
        project = _own_projects(request).filter(pk=project_id).first()
        if project is None:
            raise Http404
        name = _clean_project_name(_body(request).get("name"))
        if name is None:
            return _refuse(BAD_PROJECT_NAME)
        if "\x00" in name:
            return _refuse(NUL_TEXT)
        project.name = name
        project.save()  # auto_now moves it to the top of the list
        return Response(ProjectDetailSerializer(project).data)

    def delete(self, request: Request, project_id: int) -> Response:
        project = _own_projects(request).filter(pk=project_id).first()
        if project is None:
            raise Http404
        project.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class ProjectFileListView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ProjectsThrottle]

    def post(self, request: Request, project_id: int) -> Response:
        data = _body(request)
        name = data.get("name")
        content = data.get("content", "")
        if _bad_file_name(name):
            return _refuse(BAD_FILE_NAME)
        if not isinstance(content, str):
            return _refuse(BAD_CONTENT)
        if len(content) > settings.PROJECTS_MAX_FILE_CHARS:
            return _refuse(_too_long())
        if "\x00" in content:
            return _refuse(NUL_TEXT)
        with transaction.atomic():
            project = _locked_project(request, project_id)
            if project.files.count() >= settings.PROJECTS_MAX_FILES:
                return _refuse(_too_many_files())
            if _name_taken(project, str(name)):
                return _refuse(DUPLICATE_FILE_NAME)
            try:
                with transaction.atomic():
                    file = ProjectFile.objects.create(
                        project=project, name=str(name), content=content
                    )
            except IntegrityError:
                return _refuse(DUPLICATE_FILE_NAME)
        return Response(ProjectFileSerializer(file).data, status=status.HTTP_201_CREATED)


class ProjectFileDetailView(APIView):
    permission_classes = [IsAuthenticated]
    throttle_classes = [ProjectsThrottle]

    def patch(self, request: Request, project_id: int, file_id: int) -> Response:
        data = _body(request)
        with transaction.atomic():
            project = _locked_project(request, project_id)
            file = project.files.filter(pk=file_id).first()
            if file is None:
                raise Http404
            if "name" in data:
                name = data["name"]
                if _bad_file_name(name):
                    return _refuse(BAD_FILE_NAME)
                if _name_taken(project, name, exclude_pk=file.pk):
                    return _refuse(DUPLICATE_FILE_NAME)
                file.name = name
            if "content" in data:
                content = data["content"]
                if not isinstance(content, str):
                    return _refuse(BAD_CONTENT)
                if len(content) > settings.PROJECTS_MAX_FILE_CHARS:
                    return _refuse(_too_long())
                if "\x00" in content:
                    return _refuse(NUL_TEXT)
                file.content = content
            try:
                with transaction.atomic():
                    file.save()  # also moves the project to the top of the list
            except IntegrityError:
                return _refuse(DUPLICATE_FILE_NAME)
        return Response(ProjectFileSerializer(file).data)

    def delete(self, request: Request, project_id: int, file_id: int) -> Response:
        with transaction.atomic():
            project = _locked_project(request, project_id)
            file = project.files.filter(pk=file_id).first()
            if file is None:
                raise Http404
            file.delete()
            project.save()  # deleting a file is a change to the project
        return Response(status=status.HTTP_204_NO_CONTENT)
