"""The playground route that the React playground page reads."""

from __future__ import annotations

from django.contrib.auth import get_user_model
from django.test import TestCase
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.models import CodePlaygroundPage, HomePage

User = get_user_model()

URL = "/api/v1/wagtail/playground/"

KEYS = {
    "title",
    "description",
    "default_code",
    "programming_language",
    "settings",
    "features",
    "shortcuts",
    "code_examples",
}


def _home() -> HomePage:
    root = Page.objects.filter(depth=1).first() or Page.add_root(title="Root", slug="root")
    home: HomePage = root.add_child(instance=HomePage(title="Home", slug="playground-home"))
    return home


def _playground(live: bool) -> CodePlaygroundPage:
    return CodePlaygroundPage(
        title="Code lab",
        slug="code-lab",
        description='<p>Try things.</p><script>alert("x")</script>',
        default_code='print("lab")\n',
        programming_language="python",
        features=[("feature", {"title": "Runs Python", "description": "For real.", "icon": "x"})],
        shortcuts=[("shortcut", {"keys": "Ctrl+Enter", "description": "Run code"})],
        code_examples=[
            (
                "example",
                {
                    "title": "A loop",
                    "description": "Count to three.",
                    "language": "python",
                    "code": "for n in range(3):\n    print(n)",
                    "category": "basic",
                },
            )
        ],
        enable_file_operations=False,
        live=live,
    )


class PlaygroundRouteTests(TestCase):

    def test_without_a_page_it_answers_with_defaults(self) -> None:
        response = APIClient().get(URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), KEYS)
        self.assertEqual(response.data["programming_language"], "python")
        self.assertEqual(
            set(response.data["settings"]),
            {"enable_file_operations", "enable_auto_save", "enable_multiple_languages"},
        )
        for key in ("features", "shortcuts", "code_examples"):
            self.assertEqual(response.data[key], [])

    def test_a_live_page_sends_its_content(self) -> None:
        _home().add_child(instance=_playground(live=True))
        response = APIClient().get(URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), KEYS)
        self.assertEqual(response.data["title"], "Code lab")
        self.assertEqual(response.data["default_code"], 'print("lab")\n')
        self.assertIn("Try things.", response.data["description"])
        self.assertNotIn("<script", response.data["description"])
        self.assertIs(response.data["settings"]["enable_file_operations"], False)
        self.assertEqual(
            response.data["features"], [{"title": "Runs Python", "description": "For real."}]
        )
        self.assertEqual(
            response.data["shortcuts"], [{"keys": "Ctrl+Enter", "description": "Run code"}]
        )
        self.assertEqual(
            response.data["code_examples"],
            [
                {
                    "title": "A loop",
                    "description": "Count to three.",
                    "language": "python",
                    "code": "for n in range(3):\n    print(n)",
                    "category": "Basic",
                }
            ],
        )

    def test_a_draft_page_is_not_served(self) -> None:
        _home().add_child(instance=_playground(live=False))
        response = APIClient().get(URL)
        self.assertEqual(response.status_code, 200)
        self.assertNotEqual(response.data["title"], "Code lab")
        self.assertEqual(response.data["code_examples"], [])

    def test_a_signed_in_learner_gets_the_same_answer(self) -> None:
        learner = User.objects.create_user(
            username="learner", email="learner@example.com", password="testpass123"
        )
        client = APIClient()
        client.force_authenticate(learner)
        response = client.get(URL)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(set(response.data), KEYS)
