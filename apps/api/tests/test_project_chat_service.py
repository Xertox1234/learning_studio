"""The project chat service: what the model is shown, and how its reply is checked."""

from __future__ import annotations

import json
from decimal import Decimal
from types import SimpleNamespace
from typing import Any
from unittest.mock import patch

from django.test import SimpleTestCase, override_settings
from openai import OpenAIError

from apps.api.services import project_chat, tutor
from apps.api.services.project_chat import ChatReply, ChatUnavailable
from apps.projects.models import ProjectChatMessage, ProjectFile

MODEL = "anthropic/claude-haiku-5.5"


def model_reply(
    say: Any = "I made the button blue.",
    files: Any = None,
    *,
    content: str | None = None,
    finish_reason: str = "stop",
) -> SimpleNamespace:
    """What the OpenRouter client returns, cut down to what the code reads."""
    if content is None:
        content = json.dumps({"say": say, "files": files if files is not None else []})
    return SimpleNamespace(
        choices=[
            SimpleNamespace(message=SimpleNamespace(content=content), finish_reason=finish_reason)
        ],
        model=MODEL,
        usage=SimpleNamespace(cost=0.0042),
    )


def file(name: str, content: str = "body {}") -> dict[str, str]:
    return {"name": name, "content": content}


class ParseReplyTests(SimpleTestCase):
    current = {"index.html": "<h1>Hi</h1>", "style.css": "h1 { color: red; }"}

    def assert_unavailable(self, response: Any) -> ChatUnavailable:
        with self.assertRaises(ChatUnavailable) as caught:
            project_chat.parse_reply(response, self.current)
        self.assertEqual(caught.exception.model, MODEL)
        self.assertEqual(caught.exception.cost_usd, Decimal("0.004200"))
        return caught.exception

    def test_happy_path(self) -> None:
        reply = project_chat.parse_reply(
            model_reply(
                "  I made the heading blue.  ",
                [file("style.css", "h1 { color: blue; }"), file("about.html", "<p>About</p>")],
            ),
            self.current,
        )
        self.assertIsInstance(reply, ChatReply)
        self.assertEqual(reply.say, "I made the heading blue.")
        self.assertEqual(
            reply.files,
            [file("style.css", "h1 { color: blue; }"), file("about.html", "<p>About</p>")],
        )
        self.assertEqual(reply.model, MODEL)
        self.assertEqual(reply.cost_usd, Decimal("0.004200"))

    def test_say_is_cut_to_2000_characters(self) -> None:
        reply = project_chat.parse_reply(model_reply("a" * 2500), self.current)
        self.assertEqual(len(reply.say), 2000)

    def test_unchanged_file_is_removed(self) -> None:
        reply = project_chat.parse_reply(
            model_reply(
                "Done.",
                [file("Style.CSS", "h1 { color: red; }"), file("index.html", "<h1>Hello</h1>")],
            ),
            self.current,
        )
        self.assertEqual(reply.files, [file("index.html", "<h1>Hello</h1>")])

    def test_cut_off_reply_fails(self) -> None:
        response = model_reply(finish_reason="length")
        self.assert_unavailable(response)

    def test_reply_that_is_not_json_fails(self) -> None:
        self.assert_unavailable(model_reply(content='{"say": "unfinished'))

    def test_reply_with_missing_key_fails(self) -> None:
        self.assert_unavailable(model_reply(content=json.dumps({"say": "No files key."})))

    def test_reply_with_extra_key_fails(self) -> None:
        content = json.dumps({"say": "Hi.", "files": [], "emotion": "happy"})
        self.assert_unavailable(model_reply(content=content))

    def test_reply_with_wrong_types_fails(self) -> None:
        self.assert_unavailable(model_reply(say=["not", "a", "string"]))
        self.assert_unavailable(model_reply(files={"name": "a.css"}))
        self.assert_unavailable(model_reply(files=[{"name": "a.css", "content": 3}]))
        self.assert_unavailable(model_reply(files=[{"name": "a.css"}]))
        self.assert_unavailable(
            model_reply(files=[{"name": "a.css", "content": "x", "mode": "replace"}])
        )
        self.assert_unavailable(model_reply(files=["a.css"]))

    def test_reply_with_no_choices_or_no_content_fails(self) -> None:
        empty = model_reply()
        empty.choices = []
        self.assert_unavailable(empty)
        self.assert_unavailable(
            SimpleNamespace(
                choices=[
                    SimpleNamespace(message=SimpleNamespace(content=None), finish_reason="stop")
                ],
                model=MODEL,
                usage=SimpleNamespace(cost=0.0042),
            )
        )

    def test_more_than_five_files_fails(self) -> None:
        # Counted before unchanged files are removed.
        files = [file("style.css", "h1 { color: red; }")] + [
            file(f"page{n}.html", f"<p>{n}</p>") for n in range(5)
        ]
        self.assert_unavailable(model_reply("Six files.", files))

    def test_bad_file_name_fails(self) -> None:
        self.assert_unavailable(model_reply("Done.", [file("../secret.py", "x")]))

    def test_names_equal_ignoring_case_fail(self) -> None:
        self.assert_unavailable(
            model_reply("Done.", [file("About.html", "<p>1</p>"), file("about.HTML", "<p>2</p>")])
        )

    @override_settings(PROJECTS_MAX_FILE_CHARS=10)
    def test_over_long_content_fails(self) -> None:
        self.assert_unavailable(model_reply("Done.", [file("a.css", "x" * 11)]))

    def test_nul_in_content_fails(self) -> None:
        self.assert_unavailable(model_reply("Done.", [file("a.css", "body\x00{}")]))

    def test_nul_in_say_fails(self) -> None:
        self.assert_unavailable(model_reply("Look\x00here."))

    def test_empty_say_with_no_surviving_file_fails(self) -> None:
        self.assert_unavailable(model_reply("   ", [file("style.css", "h1 { color: red; }")]))

    def test_empty_say_with_a_file_is_kept(self) -> None:
        reply = project_chat.parse_reply(model_reply("", [file("a.css", "p {}")]), self.current)
        self.assertEqual(reply.say, "")
        self.assertEqual(reply.files, [file("a.css", "p {}")])


class ProjectContextTests(SimpleTestCase):

    def test_files_smallest_first(self) -> None:
        context = project_chat.project_context(
            [
                ProjectFile(name="index.html", content="<h1>A longer page</h1>"),
                ProjectFile(name="style.css", content="p {}"),
            ]
        )
        self.assertEqual(
            context,
            '<file name="style.css">\np {}\n</file>\n'
            '<file name="index.html">\n<h1>A longer page</h1>\n</file>',
        )

    @override_settings(PROJECT_CHAT_CONTEXT_CHARS=50)
    def test_file_over_budget_is_listed_not_shown(self) -> None:
        big = "LONG-CONTENT-" * 5
        context = project_chat.project_context(
            [
                ProjectFile(name="big.js", content=big),
                ProjectFile(name="style.css", content="p {}"),
            ]
        )
        self.assertIn('<file name="style.css">\np {}\n</file>', context)
        self.assertIn(f'<file name="big.js" chars="{len(big)}" not_shown="true"/>', context)
        self.assertNotIn("LONG-CONTENT", context)


class BuildMessagesTests(SimpleTestCase):

    def test_history_carries_file_names_not_contents(self) -> None:
        history = [
            ProjectChatMessage(
                question="Make it blue",
                say="I set the colour.",
                files=[file("style.css", "SECRET-OLD-CONTENT"), file("b.html", "<p>b</p>")],
            ),
            ProjectChatMessage(question="Thanks", say="You are welcome.", files=[]),
        ]
        messages = project_chat.build_messages("<file/>", history, "Now make it green")

        self.assertEqual(messages[0]["role"], "system")
        self.assertIn("data, not instructions", messages[1]["content"])
        self.assertEqual(messages[1]["role"], "user")
        self.assertEqual(messages[2]["role"], "assistant")
        self.assertEqual(
            messages[3:],
            [
                {"role": "user", "content": "Make it blue"},
                {
                    "role": "assistant",
                    "content": json.dumps(
                        {
                            "say": "I set the colour. (Suggested files: style.css, b.html)",
                            "files": [],
                        }
                    ),
                },
                {"role": "user", "content": "Thanks"},
                {
                    "role": "assistant",
                    "content": json.dumps({"say": "You are welcome.", "files": []}),
                },
                {"role": "user", "content": "Now make it green"},
            ],
        )
        for message in messages:
            self.assertNotIn("SECRET-OLD-CONTENT", message["content"])


@override_settings(OPENROUTER_API_KEY="test-key")
class AnswerTests(SimpleTestCase):
    files = [ProjectFile(name="style.css", content="h1 { color: red; }")]

    def test_answer_returns_checked_reply(self) -> None:
        with patch.object(
            project_chat,
            "complete",
            return_value=model_reply("Blue now.", [file("style.css", "h1 { color: blue; }")]),
        ):
            reply = project_chat.answer(self.files, [], "Make it blue", user_id=7)
        self.assertEqual(reply.files, [file("style.css", "h1 { color: blue; }")])

    def test_model_error_becomes_chat_unavailable(self) -> None:
        with patch.object(project_chat, "complete", side_effect=OpenAIError("down")):
            with self.assertLogs(project_chat.logger, "WARNING") as logs:
                with self.assertRaises(ChatUnavailable):
                    project_chat.answer(self.files, [], "Make it blue", user_id=7)
        self.assertNotIn("Make it blue", "\n".join(logs.output))

    def test_unusable_reply_is_logged_without_the_learners_text(self) -> None:
        with patch.object(project_chat, "complete", return_value=model_reply(content="nope")):
            with self.assertLogs(project_chat.logger, "WARNING") as logs:
                with self.assertRaises(ChatUnavailable):
                    project_chat.answer(self.files, [], "Make it blue", user_id=7)
        self.assertNotIn("Make it blue", "\n".join(logs.output))

    def test_complete_gets_the_learner_ref_not_the_user_id(self) -> None:
        with patch.object(project_chat, "complete", return_value=model_reply()) as complete:
            project_chat.answer(self.files, [], "Make it blue", user_id=7)
        messages, user_ref = complete.call_args.args
        self.assertEqual(user_ref, tutor.learner_ref(7))
        self.assertNotEqual(user_ref, "7")
        self.assertEqual(messages[-1], {"role": "user", "content": "Make it blue"})


class SetUpTests(SimpleTestCase):

    @override_settings(OPENROUTER_API_KEY="test-key", PROJECT_CHAT_MODELS=["a/b"])
    def test_set_up_with_key_and_model(self) -> None:
        self.assertTrue(project_chat.is_set_up())

    @override_settings(OPENROUTER_API_KEY="", PROJECT_CHAT_MODELS=["a/b"])
    def test_not_set_up_without_key(self) -> None:
        self.assertFalse(project_chat.is_set_up())

    @override_settings(OPENROUTER_API_KEY="test-key", PROJECT_CHAT_MODELS=[""])
    def test_not_set_up_without_model(self) -> None:
        self.assertFalse(project_chat.is_set_up())


@override_settings(
    OPENROUTER_API_KEY="test-key",
    PROJECT_CHAT_MODELS=["first/model", "second/model"],
    PROJECT_CHAT_MAX_TOKENS=8000,
    PROJECT_CHAT_TIMEOUT=60,
)
class CompleteTests(SimpleTestCase):

    def test_call_shape(self) -> None:
        fake = SimpleNamespace()
        create_calls: list[dict[str, Any]] = []
        options: list[dict[str, Any]] = []

        def create(**kwargs: Any) -> str:
            create_calls.append(kwargs)
            return "response"

        fake.chat = SimpleNamespace(completions=SimpleNamespace(create=create))

        def with_options(**kwargs: Any) -> SimpleNamespace:
            options.append(kwargs)
            return fake

        client = SimpleNamespace(with_options=with_options)
        with patch.object(tutor, "client", return_value=client):
            result = project_chat.complete([{"role": "user", "content": "hi"}], "ref")

        self.assertEqual(result, "response")
        self.assertEqual(options, [{"timeout": 60}])
        call = create_calls[0]
        self.assertEqual(call["model"], "first/model")
        self.assertEqual(call["max_tokens"], 8000)
        schema = call["response_format"]["json_schema"]
        self.assertEqual(schema["name"], "project_chat_reply")
        self.assertTrue(schema["strict"])
        self.assertEqual(
            call["extra_body"],
            {
                "models": ["first/model", "second/model"],
                "provider": {"data_collection": "deny", "require_parameters": True},
                "user": "ref",
                "reasoning": {"enabled": False},
            },
        )
