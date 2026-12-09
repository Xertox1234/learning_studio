"""The projects API: a learner's private web projects and their files."""

from __future__ import annotations

import threading
from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.test import TestCase, TransactionTestCase
from rest_framework.test import APIClient

from apps.learning.tests.concurrency_utils import db_thread
from apps.projects.models import Project, ProjectFile
from apps.projects.starter import STARTER_FILES

User = get_user_model()

LIST_URL = "/api/v1/projects/"
BAD_NAME = (
    "Use letters, numbers, dots, dashes and underscores, "
    "ending in .html, .css, .js, .json, .txt, .md or .svg."
)
TAKEN = "That file name is already used in this project."
TOO_MANY_PROJECTS = "You can have up to 20 projects."
TOO_MANY_FILES = "A project can have up to 20 files."
TOO_LONG = "A file can hold up to 100,000 characters."
NUL_TEXT = "This text has a character that cannot be saved. Remove it and try again."


def project_url(project_id: int) -> str:
    return f"{LIST_URL}{project_id}/"


def files_url(project_id: int) -> str:
    return f"{project_url(project_id)}files/"


def file_url(project_id: int, file_id: int) -> str:
    return f"{files_url(project_id)}{file_id}/"


def make_user(name: str, **extra: Any) -> Any:
    return User.objects.create_user(
        username=name, email=f"{name}@example.com", password="pw12345!x", **extra
    )


def make_project(user: Any, name: str = "Mine") -> Project:
    project = Project.objects.create(user=user, name=name)
    ProjectFile.objects.create(project=project, name="index.html", content="<p>hi</p>")
    return project


class ProjectsTestCase(TestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.owner = make_user("owner")
        self.other = make_user("other")
        self.staff = make_user("staff", is_staff=True, is_superuser=True)
        self.client = APIClient()
        self.client.force_authenticate(self.owner)

    def requests_for(self, project_id: int, file_id: int) -> list[tuple[str, str, dict[str, Any]]]:
        """All eight routes as (method, url, body)."""
        return [
            ("get", LIST_URL, {}),
            ("post", LIST_URL, {"name": "New"}),
            ("get", project_url(project_id), {}),
            ("patch", project_url(project_id), {"name": "Renamed"}),
            ("delete", project_url(project_id), {}),
            ("post", files_url(project_id), {"name": "extra.js"}),
            ("patch", file_url(project_id, file_id), {"content": "x"}),
            ("delete", file_url(project_id, file_id), {}),
        ]


class VisitorTests(ProjectsTestCase):
    def test_every_route_answers_401(self) -> None:
        project = make_project(self.owner)
        file = project.files.get()
        visitor = APIClient()
        for method, url, body in self.requests_for(project.pk, file.pk):
            with self.subTest(method=method, url=url):
                response = getattr(visitor, method)(url, body, format="json")
                self.assertEqual(response.status_code, 401)
        self.assertEqual(Project.objects.count(), 1)
        self.assertEqual(project.files.count(), 1)


class OwnerTests(ProjectsTestCase):
    def test_create_with_the_three_starter_files(self) -> None:
        response = self.client.post(LIST_URL, {"name": "  My site  "}, format="json")
        self.assertEqual(response.status_code, 201)
        body = response.json()
        self.assertEqual(body["name"], "My site")
        self.assertEqual(body["kind"], "web")
        self.assertEqual({f["name"] for f in body["files"]}, set(STARTER_FILES))
        self.assertEqual([f["name"] for f in body["files"]], sorted(STARTER_FILES))
        self.assertEqual(set(body["files"][0]), {"id", "name", "content", "updated_at"})
        self.assertEqual(Project.objects.get(pk=body["id"]).user, self.owner)

    def test_create_without_a_name_uses_the_default(self) -> None:
        response = self.client.post(LIST_URL, {}, format="json")
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json()["name"], "Untitled project")

    def test_list_has_no_files_or_content(self) -> None:
        make_project(self.owner)
        response = self.client.get(LIST_URL)
        self.assertEqual(response.status_code, 200)
        (item,) = response.json()
        self.assertEqual(set(item), {"id", "name", "kind", "updated_at"})

    def test_retrieve(self) -> None:
        project = make_project(self.owner)
        ProjectFile.objects.create(project=project, name="a.css", content="b{}")
        body = self.client.get(project_url(project.pk)).json()
        self.assertEqual(set(body), {"id", "name", "kind", "updated_at", "files"})
        self.assertEqual([f["name"] for f in body["files"]], ["a.css", "index.html"])

    def test_rename_and_delete_a_project(self) -> None:
        project = make_project(self.owner)
        response = self.client.patch(project_url(project.pk), {"name": "Better"}, format="json")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["name"], "Better")
        response = self.client.delete(project_url(project.pk))
        self.assertEqual(response.status_code, 204)
        self.assertFalse(Project.objects.filter(pk=project.pk).exists())
        self.assertFalse(ProjectFile.objects.filter(project_id=project.pk).exists())

    def test_add_rename_change_and_delete_a_file(self) -> None:
        project = make_project(self.owner)
        response = self.client.post(
            files_url(project.pk), {"name": "app.js", "content": "x = 1"}, format="json"
        )
        self.assertEqual(response.status_code, 201)
        self.assertEqual(set(response.json()), {"id", "name", "content", "updated_at"})
        file_id = response.json()["id"]

        response = self.client.patch(
            file_url(project.pk, file_id), {"name": "main.js"}, format="json"
        )
        self.assertEqual((response.status_code, response.json()["name"]), (200, "main.js"))
        self.assertEqual(response.json()["content"], "x = 1")

        response = self.client.patch(
            file_url(project.pk, file_id), {"content": "x = 2"}, format="json"
        )
        self.assertEqual((response.status_code, response.json()["content"]), (200, "x = 2"))
        self.assertEqual(ProjectFile.objects.get(pk=file_id).content, "x = 2")

        response = self.client.delete(file_url(project.pk, file_id))
        self.assertEqual(response.status_code, 204)
        self.assertFalse(ProjectFile.objects.filter(pk=file_id).exists())

    def test_saving_a_file_moves_its_project_to_the_top_of_the_list(self) -> None:
        older = make_project(self.owner, "Older")
        newer = make_project(self.owner, "Newer")
        ids = [item["id"] for item in self.client.get(LIST_URL).json()]
        self.assertEqual(ids, [newer.pk, older.pk])
        file = older.files.get()
        self.client.patch(file_url(older.pk, file.pk), {"content": "changed"}, format="json")
        ids = [item["id"] for item in self.client.get(LIST_URL).json()]
        self.assertEqual(ids, [older.pk, newer.pk])

    def test_renaming_a_project_moves_it_to_the_top(self) -> None:
        older = make_project(self.owner, "Older")
        make_project(self.owner, "Newer")
        self.client.patch(project_url(older.pk), {"name": "Older again"}, format="json")
        self.assertEqual(self.client.get(LIST_URL).json()[0]["id"], older.pk)


class OtherPeopleTests(ProjectsTestCase):
    def assert_all_routes_404(self, caller: Any) -> None:
        project = make_project(self.owner)
        file = project.files.get()
        client = APIClient()
        client.force_authenticate(caller)
        for method, url, body in self.requests_for(project.pk, file.pk):
            if url == LIST_URL:
                continue  # the list routes are the caller's own; see below
            with self.subTest(method=method, url=url):
                response = getattr(client, method)(url, body, format="json")
                self.assertEqual(response.status_code, 404)
                self.assertNotIn("Mine", response.content.decode())
        self.assertEqual(client.get(LIST_URL).json(), [])
        self.assertEqual(client.post(LIST_URL, {"name": "New"}, format="json").status_code, 201)
        # Nothing of the owner's changed.
        project.refresh_from_db()
        self.assertEqual(project.name, "Mine")
        self.assertEqual(project.files.get().content, "<p>hi</p>")

    def test_another_learner_gets_404_on_every_route(self) -> None:
        self.assert_all_routes_404(self.other)

    def test_staff_get_404_on_a_learners_project(self) -> None:
        self.assert_all_routes_404(self.staff)

    def test_staff_list_holds_only_their_own_projects(self) -> None:
        make_project(self.owner)
        mine = make_project(self.staff, "Staff project")
        client = APIClient()
        client.force_authenticate(self.staff)
        self.assertEqual([p["id"] for p in client.get(LIST_URL).json()], [mine.pk])

    def test_a_file_of_another_project_is_a_404_under_my_own_project(self) -> None:
        mine = make_project(self.owner, "Mine too")
        theirs = make_project(self.other, "Theirs")
        foreign = theirs.files.get()
        for method, body in (("patch", {"content": "x"}), ("delete", {})):
            with self.subTest(method=method):
                response = getattr(self.client, method)(
                    file_url(mine.pk, foreign.pk), body, format="json"
                )
                self.assertEqual(response.status_code, 404)
        foreign.refresh_from_db()
        self.assertEqual(foreign.content, "<p>hi</p>")

    def test_a_file_of_my_own_other_project_is_a_404_too(self) -> None:
        first = make_project(self.owner, "First")
        second = make_project(self.owner, "Second")
        response = self.client.delete(file_url(first.pk, second.files.get().pk))
        self.assertEqual(response.status_code, 404)


class LimitTests(ProjectsTestCase):
    def test_the_21st_project(self) -> None:
        for number in range(20):
            Project.objects.create(user=self.owner, name=f"P{number}")
        response = self.client.post(LIST_URL, {}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": TOO_MANY_PROJECTS})
        self.assertEqual(Project.objects.filter(user=self.owner).count(), 20)

    def test_other_peoples_projects_do_not_count(self) -> None:
        for number in range(20):
            Project.objects.create(user=self.other, name=f"P{number}")
        self.assertEqual(self.client.post(LIST_URL, {}, format="json").status_code, 201)

    def test_the_21st_file(self) -> None:
        project = make_project(self.owner)
        for number in range(19):
            ProjectFile.objects.create(project=project, name=f"f{number}.txt")
        response = self.client.post(files_url(project.pk), {"name": "last.txt"}, format="json")
        self.assertEqual(response.status_code, 400)
        self.assertEqual(response.json(), {"error": TOO_MANY_FILES})
        self.assertEqual(project.files.count(), 20)

    def test_content_length_is_counted_in_characters(self) -> None:
        project = make_project(self.owner)
        file = project.files.get()
        for content, expected in (("é" * 100_000, 200), ("é" * 100_001, 400)):
            with self.subTest(length=len(content)):
                created = self.client.post(
                    files_url(project.pk),
                    {"name": f"c{len(content)}.txt", "content": content},
                    format="json",
                )
                self.assertEqual(created.status_code, 201 if expected == 200 else 400)
                patched = self.client.patch(
                    file_url(project.pk, file.pk), {"content": content}, format="json"
                )
                self.assertEqual(patched.status_code, expected)
                if expected == 400:
                    self.assertEqual(created.json(), {"error": TOO_LONG})
                    self.assertEqual(patched.json(), {"error": TOO_LONG})

    def test_blank_and_long_project_names(self) -> None:
        for name in ("", "   ", "x" * 81, 5, None):
            with self.subTest(name=name):
                response = self.client.post(LIST_URL, {"name": name}, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(list(response.json()), ["error"])
        self.assertEqual(
            self.client.post(LIST_URL, {"name": "x" * 80}, format="json").status_code, 201
        )
        project = make_project(self.owner)
        for name in ("", "x" * 81):
            response = self.client.patch(project_url(project.pk), {"name": name}, format="json")
            self.assertEqual(response.status_code, 400)
            self.assertEqual(list(response.json()), ["error"])

    def test_bad_file_names(self) -> None:
        project = make_project(self.owner)
        for name in ("", ".hidden.js", "dir/a.js", "a.php", "noext", "a" * 62 + ".js", 7, None):
            with self.subTest(name=name):
                response = self.client.post(files_url(project.pk), {"name": name}, format="json")
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": BAD_NAME})
        file = project.files.get()
        response = self.client.patch(
            file_url(project.pk, file.pk), {"name": "a.php"}, format="json"
        )
        self.assertEqual(response.json(), {"error": BAD_NAME})

    def test_duplicate_file_name(self) -> None:
        project = make_project(self.owner)
        response = self.client.post(files_url(project.pk), {"name": "index.html"}, format="json")
        self.assertEqual((response.status_code, response.json()), (400, {"error": TAKEN}))

    def test_rename_to_a_name_used_in_another_case(self) -> None:
        project = make_project(self.owner)
        other_file = ProjectFile.objects.create(project=project, name="style.css")
        response = self.client.patch(
            file_url(project.pk, other_file.pk), {"name": "INDEX.html"}, format="json"
        )
        self.assertEqual((response.status_code, response.json()), (400, {"error": TAKEN}))
        other_file.refresh_from_db()
        self.assertEqual(other_file.name, "style.css")

    def test_changing_only_the_case_of_its_own_name_is_allowed(self) -> None:
        project = make_project(self.owner)
        file = project.files.get()
        response = self.client.patch(
            file_url(project.pk, file.pk), {"name": "Index.html"}, format="json"
        )
        self.assertEqual((response.status_code, response.json()["name"]), (200, "Index.html"))

    def test_a_nul_character_is_refused_not_a_500(self) -> None:
        """PostgreSQL cannot store NUL in text, so the API refuses it with a sentence."""
        project = make_project(self.owner)
        file = project.files.get()
        responses = [
            self.client.post(LIST_URL, {"name": "a\x00b"}, format="json"),
            self.client.patch(project_url(project.pk), {"name": "a\x00b"}, format="json"),
            self.client.post(
                files_url(project.pk), {"name": "n.txt", "content": "a\x00b"}, format="json"
            ),
            self.client.patch(file_url(project.pk, file.pk), {"content": "a\x00b"}, format="json"),
        ]
        for response in responses:
            with self.subTest(url=response.request["PATH_INFO"]):
                self.assertEqual(response.status_code, 400)
                self.assertEqual(response.json(), {"error": NUL_TEXT})
        file.refresh_from_db()
        self.assertNotIn("\x00", file.content)


class ConcurrencyTests(TransactionTestCase):
    def setUp(self) -> None:
        cache.clear()
        self.addCleanup(cache.clear)
        self.owner = make_user("racer")

    def race(self, url: str, bodies: list[dict[str, Any]]) -> list[int]:
        statuses: list[int] = []

        @db_thread
        def post(body: dict[str, Any]) -> None:
            client = APIClient()
            client.force_authenticate(self.owner)
            statuses.append(client.post(url, body, format="json").status_code)

        threads = [threading.Thread(target=post, args=(body,)) for body in bodies]
        for thread in threads:
            thread.start()
        for thread in threads:
            thread.join()
        return sorted(statuses)

    def test_two_creates_cannot_both_take_the_last_place(self) -> None:
        for number in range(19):
            Project.objects.create(user=self.owner, name=f"P{number}")
        statuses = self.race(LIST_URL, [{"name": "A"}, {"name": "B"}])
        self.assertEqual(statuses, [201, 400])
        self.assertEqual(Project.objects.filter(user=self.owner).count(), 20)

    def test_two_adds_cannot_both_take_the_last_file_place(self) -> None:
        project = make_project(self.owner)
        for number in range(18):
            ProjectFile.objects.create(project=project, name=f"f{number}.txt")
        statuses = self.race(files_url(project.pk), [{"name": "a.txt"}, {"name": "b.txt"}])
        self.assertEqual(statuses, [201, 400])
        self.assertEqual(project.files.count(), 20)
