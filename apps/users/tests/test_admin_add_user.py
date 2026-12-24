"""Adding a user in the Django admin creates the user with exactly one profile.

Each test posts the form the page renders, read from its HTML, so it sends what
a browser sends.
"""

from __future__ import annotations

from html.parser import HTMLParser
from typing import Any

from django.test import TestCase
from django.urls import reverse

from apps.users.models import User, UserProfile

ADD_URL = "/django-admin/users/user/add/"
PASSWORD = "Quiet-harbour-41"
UNSENT_INPUTS = {"submit", "button", "reset", "image", "file"}


class FormReader(HTMLParser):
    """Collects the fields a browser would send for the form with one id."""

    def __init__(self, form_id: str) -> None:
        super().__init__()
        self.form_id = form_id
        self.fields: dict[str, list[str]] = {}
        self._in_form = False
        self._select: str | None = None
        self._select_multiple = False
        self._options: list[tuple[str, bool]] = []
        self._textarea: str | None = None
        self._text = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr = dict(attrs)
        if tag == "form":
            self._in_form = attr.get("id") == self.form_id
        if not self._in_form:
            return
        name = attr.get("name")
        if tag == "input" and name:
            kind = attr.get("type") or "text"
            if kind in UNSENT_INPUTS:
                return
            if kind in ("checkbox", "radio"):
                if "checked" in attr:
                    self._add(name, attr.get("value") or "on")
                return
            self._add(name, attr.get("value") or "")
        elif tag == "select":
            self._select, self._select_multiple, self._options = name, "multiple" in attr, []
        elif tag == "option":
            self._options.append((attr.get("value") or "", "selected" in attr))
        elif tag == "textarea":
            self._textarea, self._text = name, ""

    def handle_data(self, data: str) -> None:
        if self._textarea:
            self._text += data

    def handle_endtag(self, tag: str) -> None:
        if tag == "form":
            self._in_form = False
        elif tag == "select" and self._select:
            chosen = [value for value, selected in self._options if selected]
            if not chosen and not self._select_multiple:
                chosen = [value for value, _selected in self._options[:1]]
            for value in chosen:
                self._add(self._select, value)
            self._select = None
        elif tag == "textarea" and self._textarea:
            # A browser drops the line break Django puts after the opening tag.
            self._add(self._textarea, self._text.strip("\r\n"))
            self._textarea = None

    def _add(self, name: str, value: str) -> None:
        self.fields.setdefault(name, []).append(value)


class AdminAddUserTests(TestCase):
    def setUp(self) -> None:
        self.staff = User.objects.create_superuser(
            username="staff", email="staff@example.com", password="testpass123"
        )
        self.client.force_login(self.staff)

    def _form(self, url: str) -> dict[str, list[str]]:
        page = self.client.get(url)
        self.assertEqual(page.status_code, 200)
        reader = FormReader("user_form")
        reader.feed(page.content.decode())
        self.assertIn("username", reader.fields)
        return reader.fields

    def _save(self, url: str, data: dict[str, list[str]], **changes: str) -> Any:
        data = data | {name: [value] for name, value in changes.items()} | {"_save": ["Save"]}
        response = self.client.post(url, data)
        errors = ""
        if response.context and "adminform" in response.context:
            errors = f"{response.context['errors']}"
        self.assertEqual(response.status_code, 302, errors)
        return response

    def _add_alice(self, data: dict[str, list[str]], **changes: str) -> tuple[User, Any]:
        response = self._save(
            ADD_URL,
            data,
            username="alice",
            email="alice@example.com",
            password1=PASSWORD,
            password2=PASSWORD,
            **changes,
        )
        return User.objects.get(username="alice"), response

    def test_adding_a_user_with_a_profile_field_changed(self) -> None:
        data = self._form(ADD_URL)
        offered = "profile-0-tutor" in data
        changes = {"profile-0-tutor": "orb"} if offered else {}

        user, _response = self._add_alice(data, **changes)

        profile = UserProfile.objects.get(user=user)  # fails unless there is exactly one
        self.assertEqual(profile.tutor, "orb" if offered else "")

    def test_the_add_page_does_not_offer_the_profile(self) -> None:
        data = self._form(ADD_URL)
        self.assertEqual([name for name in data if name.startswith("profile-")], [])

    def test_a_posted_profile_is_ignored(self) -> None:
        # An add page opened before the section was removed still sends it.
        user, _response = self._add_alice(
            self._form(ADD_URL),
            **{
                "profile-TOTAL_FORMS": "1",
                "profile-INITIAL_FORMS": "0",
                "profile-0-tutor": "orb",
                "profile-0-lesson_tour_seen": "[]",
            },
        )
        self.assertEqual(UserProfile.objects.get(user=user).tutor, "")

    def test_adding_a_user_with_the_profile_untouched(self) -> None:
        user, _response = self._add_alice(self._form(ADD_URL))

        self.assertEqual(UserProfile.objects.filter(user=user).count(), 1)
        self.assertEqual(user.email, "alice@example.com")
        self.assertTrue(user.check_password(PASSWORD))

    def test_a_new_user_opens_on_the_change_page_with_their_profile(self) -> None:
        user, response = self._add_alice(self._form(ADD_URL))

        change_url = reverse("admin:users_user_change", args=(user.pk,))
        self.assertRedirects(response, change_url)
        data = self._form(change_url)
        self.assertEqual(data["profile-INITIAL_FORMS"], ["1"])
        self.assertEqual(data["profile-0-id"], [str(UserProfile.objects.get(user=user).pk)])

    def test_the_change_page_shows_and_saves_the_profile(self) -> None:
        user = User.objects.create_user(
            username="bob", email="bob@example.com", password="testpass123"
        )
        UserProfile.objects.filter(user=user).update(tutor="shard")
        change_url = reverse("admin:users_user_change", args=(user.pk,))

        data = self._form(change_url)
        self.assertEqual(data["profile-0-tutor"], ["shard"])
        self._save(change_url, data, **{"profile-0-tutor": "orb"})

        self.assertEqual(UserProfile.objects.get(user=user).tutor, "orb")
