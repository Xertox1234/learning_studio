"""Lesson videos: the upload checks, the API, the importer, copies and development's byte ranges."""

from __future__ import annotations

import json
import tempfile
from pathlib import Path
from typing import Any

from django.contrib.auth import get_user_model
from django.core.cache import cache
from django.core.exceptions import SuspiciousFileOperation, ValidationError
from django.core.files.uploadedfile import SimpleUploadedFile
from django.http import Http404
from django.test import RequestFactory, SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from rest_framework.test import APIClient
from wagtail.models import Page

from apps.blog.course_import.importer import ImportProblems, import_course
from apps.blog.course_import.tests.test_lessons import course_data, lesson_data, quiz
from apps.blog.lesson_videos import (
    MAX_CAPTIONS_BYTES,
    validate_captions,
    validate_poster,
    validate_video,
)
from apps.blog.models import (
    CourseChapter,
    CoursePage,
    LearningIndexPage,
    LessonPage,
    LessonVideo,
    WagtailLessonProgress,
)
from learning_community.dev_media import serve_media

User = get_user_model()

# The first box of an MP4 file is enough for libmagic to name the type.
MP4 = b"\x00\x00\x00\x20ftypisom\x00\x00\x02\x00isomiso2avc1mp41" + b"\x00" * 64
JPEG = b"\xff\xd8\xff\xe0\x00\x10JFIF\x00\x01\x01\x00\x00\x01\x00\x01\x00\x00" + b"\x00" * 64
VTT = b"WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nHello.\n"
PAGE = b"<!DOCTYPE html><html><script>alert(1)</script></html>"


def upload(name: str, data: bytes) -> SimpleUploadedFile:
    return SimpleUploadedFile(name, data)


def make_video(slug: str = "intro-1", **changes: Any) -> LessonVideo:
    fields: dict[str, Any] = {
        "title": f"Video {slug}",
        "slug": slug,
        "video": upload(f"{slug}.mp4", MP4),
        "poster": upload(f"{slug}.jpg", JPEG),
        "captions": upload(f"{slug}.vtt", VTT),
        "transcript": "Hello.\r\n\r\nGoodbye.",
    }
    fields.update(changes)
    video = LessonVideo(**fields)
    video.full_clean()
    video.save()
    return video


class MediaCase(TestCase):
    """Uploads go to a folder of their own, removed afterwards."""

    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        settings = override_settings(MEDIA_ROOT=folder.name)
        settings.enable()
        self.addCleanup(settings.disable)
        cache.clear()
        self.addCleanup(cache.clear)


class UploadCheckTests(MediaCase):
    def test_good_files_are_taken(self) -> None:
        validate_video(upload("a.mp4", MP4))
        validate_poster(upload("a.jpg", JPEG))
        validate_captions(upload("a.vtt", VTT))
        validate_captions(upload("a.vtt", b"\xef\xbb\xbf" + VTT.replace(b"\n", b"\r\n")))

    def test_a_page_dressed_up_as_media_is_refused(self) -> None:
        for check, name in (
            (validate_video, "a.mp4"),
            (validate_poster, "a.jpg"),
            (validate_captions, "a.vtt"),
        ):
            with self.subTest(name), self.assertRaises(ValidationError):
                check(upload(name, PAGE))

    def test_bad_captions_are_refused(self) -> None:
        cases = {
            "not utf-8": b"WEBVTT\n\xff\xfe-->",
            "no cues": b"WEBVTT\n",
            "wrong first word": b"WEBVTTX\n\n00:01.000 --> 00:02.000\nHi",
            "too big": VTT + b"x" * MAX_CAPTIONS_BYTES,
        }
        for name, data in cases.items():
            with self.subTest(name), self.assertRaises(ValidationError):
                validate_captions(upload("a.vtt", data))

    def test_the_model_refuses_another_extension(self) -> None:
        for field, data in (("video", MP4), ("poster", JPEG), ("captions", VTT)):
            wrong: dict[str, Any] = {field: upload("a.html", data)}
            with self.subTest(field), self.assertRaises(ValidationError) as caught:
                make_video(**wrong)
            self.assertEqual(list(caught.exception.message_dict), [field])

    def test_the_admin_adds_a_video_and_edits_it_without_new_files(self) -> None:
        self.client.force_login(User.objects.create_superuser("boss", "boss@example.com"))
        fields = {"title": "Intro", "slug": "intro", "transcript": "Hello.\n\nGoodbye."}
        files = {
            "video": upload("i.mp4", MP4),
            "poster": upload("i.jpg", JPEG),
            "captions": upload("i.vtt", VTT),
        }
        add = reverse(LessonVideo.snippet_viewset.get_url_name("add"))  # type: ignore[attr-defined]
        self.assertEqual(self.client.post(add, {**fields, **files}).status_code, 302)
        video = LessonVideo.objects.get(slug="intro")
        self.assertEqual(video.transcript_lines(), ["Hello.", "Goodbye."])

        edit = reverse(
            LessonVideo.snippet_viewset.get_url_name("edit"),  # type: ignore[attr-defined]
            args=[video.pk],
        )
        response = self.client.post(edit, {**fields, "title": "Renamed"})
        self.assertEqual(response.status_code, 302)
        name = video.video.name
        video.refresh_from_db()
        self.assertEqual((video.title, video.video.name), ("Renamed", name))

        # A saved file that has gone from the disk is a message, not a server error.
        Path(video.captions.path).unlink()
        response = self.client.post(edit, fields)
        self.assertContains(response, "no longer there")


class CourseWithVideosCase(MediaCase):
    def setUp(self) -> None:
        super().setUp()
        self.index = Page.objects.get(depth=1).add_child(
            instance=LearningIndexPage(title="Learn", slug="learn-videos")
        )
        self.intro, self.film = make_video("intro"), make_video("film")
        self.course: CoursePage = self.index.add_child(
            instance=CoursePage(
                title="HTML",
                slug="html-v",
                course_code="HV1",
                short_description="s",
                detailed_description="d",
            )
        )
        self.course.chapters = [CourseChapter(title="Text", end_video=self.film)]
        self.course.save()
        self.chapter = CourseChapter.objects.get(page=self.course)
        self.first = self.add_lesson("first", 1, intro_video=self.intro)
        self.quiz = self.add_lesson("quiz", 2, is_chapter_quiz=True)

    def add_lesson(self, slug: str, number: int, **extra: Any) -> LessonPage:
        lesson: LessonPage = self.course.add_child(
            instance=LessonPage(
                title=slug,
                slug=slug,
                lesson_number=number,
                intro="i",
                chapter=self.chapter,
                **extra,
            )
        )
        return lesson


class VideoApiTests(CourseWithVideosCase):
    def get(self, path: str = "", user: Any = None) -> Any:
        client = APIClient()
        if user is not None:
            client.force_authenticate(user)
        response = client.get(f"/api/v1/learning/courses/html-v/{path}")
        self.assertEqual(response.status_code, 200)
        return response.json()

    def test_a_visitor_gets_the_lessons_intro(self) -> None:
        self.assertEqual(
            self.get("lessons/first/")["intro_video"],
            {
                "title": "Video intro",
                "src": self.intro.video.url,
                "poster": self.intro.poster.url,
                "captions": self.intro.captions.url,
                "transcript": ["Hello.", "Goodbye."],
            },
        )
        self.assertIsNone(self.get("lessons/quiz/")["intro_video"])

    def test_only_the_quiz_lesson_carries_the_chapters_film(self) -> None:
        self.assertIsNone(self.get("lessons/first/")["chapter"]["end_video"])
        self.assertEqual(
            self.get("lessons/quiz/")["chapter"]["end_video"]["src"], self.film.video.url
        )

    def test_the_course_page_shows_the_film_once_the_quiz_is_done(self) -> None:
        learner = User.objects.create_user("learner", "learner@example.com")
        self.assertIsNone(self.get()["chapters"][0]["end_video"])
        self.assertIsNone(self.get(user=learner)["chapters"][0]["end_video"])
        WagtailLessonProgress.objects.create(user=learner, lesson=self.first)
        self.assertIsNone(self.get(user=learner)["chapters"][0]["end_video"])
        WagtailLessonProgress.objects.create(user=learner, lesson=self.quiz)
        self.assertEqual(self.get(user=learner)["chapters"][0]["end_video"]["title"], "Video film")

    def test_the_videos_cost_the_lesson_no_query(self) -> None:
        for slug in ("first", "quiz"):
            self.get(f"lessons/{slug}/")  # warm the caches
            # As many as LessonDetailTests.test_query_count allows without a video.
            with self.subTest(slug), self.assertNumQueries(7):
                self.get(f"lessons/{slug}/")

    def test_deleting_a_video_leaves_the_lesson_and_its_draft_working(self) -> None:
        self.first.save_revision(clean=False)
        self.course.refresh_from_db()
        self.course.save_revision(clean=False)
        LessonVideo.objects.all().delete()
        self.assertIsNone(self.get("lessons/first/")["intro_video"])
        self.assertIsNone(self.get("lessons/quiz/")["chapter"]["end_video"])
        self.first.get_latest_revision().publish()
        self.course.get_latest_revision().publish()
        self.first.refresh_from_db()
        self.assertIsNone(self.first.intro_video)


class VideoCopyTests(CourseWithVideosCase):
    def test_a_copied_course_keeps_its_videos(self) -> None:
        for page in self.course.get_descendants(inclusive=True).specific():
            page.save_revision(clean=False).publish()
        self.course.refresh_from_db()
        self.client.force_login(User.objects.create_superuser("copier", "copier@example.com"))
        for slug, extra in (
            ("copy-live", {"publish_copies": "on"}),
            ("copy-draft", {}),
            ("copy-alias", {"alias": "on"}),
        ):
            with self.subTest(slug):
                response = self.client.post(
                    reverse("wagtailadmin_pages:copy", args=(self.course.pk,)),
                    {
                        "new_title": slug,
                        "new_slug": slug,
                        "new_parent_page": str(self.index.pk),
                        "copy_subpages": "on",
                        **extra,
                    },
                )
                self.assertEqual(response.status_code, 302)
                copy = CoursePage.objects.get(slug=slug)
                self.assert_has_videos(copy)
                if slug != "copy-alias":
                    for page in copy.get_descendants(inclusive=True).specific():
                        page.get_latest_revision().publish()
                    self.assert_has_videos(copy)
        # Publishing the original replaces an alias's chapters with new rows.
        self.course.save_revision(clean=False).publish()
        self.assert_has_videos(CoursePage.objects.get(slug="copy-alias"))

    def assert_has_videos(self, course: CoursePage) -> None:
        self.assertEqual(CourseChapter.objects.get(page=course.pk).end_video, self.film)
        lesson = LessonPage.objects.child_of(course).get(slug="first")
        self.assertEqual(lesson.intro_video, self.intro)


class VideoImportTests(MediaCase):
    def setUp(self) -> None:
        super().setUp()
        Page.objects.get(depth=1).add_child(instance=LearningIndexPage(title="L", slug="learn"))
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = Path(folder.name)
        (self.root / "lessons").mkdir()
        self.intro, self.film = make_video("intro"), make_video("film")
        self.write(intro="intro", film="film")

    def write(self, *, intro: str | None = None, film: str | None = None) -> None:
        course = course_data()
        if film is not None:
            course["chapters"][0]["end_video"] = film
        lesson = lesson_data("first")
        if intro is not None:
            lesson["intro_video"] = intro
        (self.root / "course.json").write_text(json.dumps(course), encoding="utf-8")
        (self.root / "lessons/01-first.json").write_text(json.dumps(lesson), encoding="utf-8")

    def saved(self) -> tuple[LessonVideo | None, LessonVideo | None]:
        lesson = LessonPage.objects.get(slug="first").get_latest_revision_as_object()
        chapter = CourseChapter.objects.get(title="Tags")
        return lesson.intro_video, chapter.end_video

    def test_videos_are_linked_by_slug_and_unlinked_when_the_file_drops_them(self) -> None:
        import_course(self.root)
        self.assertEqual(self.saved(), (self.intro, self.film))
        self.write()
        import_course(self.root)
        self.assertEqual(self.saved(), (None, None))

    def test_a_video_that_is_not_there_is_a_problem_and_nothing_is_written(self) -> None:
        self.write(intro="nope", film="gone")
        for dry_run in (True, False):
            with self.subTest(dry_run=dry_run), self.assertRaises(ImportProblems) as caught:
                import_course(self.root, dry_run=dry_run)
            self.assertEqual(
                [str(problem) for problem in caught.exception.problems],
                [
                    "course.json: chapter 1: there is no lesson video with the slug 'gone'",
                    "lessons/01-first.json: intro_video: "
                    "there is no lesson video with the slug 'nope'",
                ],
            )
        self.assertFalse(CoursePage.objects.exists())

    def test_a_question_pool_can_name_no_video(self) -> None:
        (self.root / "pool").mkdir()
        pool = {"cards": [quiz()], "intro_video": "intro"}
        (self.root / "pool/tags.json").write_text(json.dumps(pool), encoding="utf-8")
        with self.assertRaises(ImportProblems) as caught:
            import_course(self.root)
        self.assertIn("unknown key 'intro_video'", str(caught.exception))


class DevelopmentMediaTests(SimpleTestCase):
    def setUp(self) -> None:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        self.root = folder.name
        self.data = bytes(range(256)) * 1000
        (Path(self.root) / "a.mp4").write_bytes(self.data)
        (Path(self.root) / "a.vtt").write_bytes(VTT)

    def get(self, wanted: str | None = None, path: str = "a.mp4") -> Any:
        headers = {"Range": wanted} if wanted else {}
        request = RequestFactory().get(f"/media/{path}", headers=headers)
        response = serve_media(request, path, document_root=self.root)
        self.addCleanup(response.close)
        return response

    def test_part_of_a_file(self) -> None:
        size = len(self.data)
        for wanted, start, end in (
            ("bytes=0-99", 0, 99),
            ("bytes=100000-", 100000, size - 1),
            ("bytes=-10", size - 10, size - 1),
            (f"bytes=5-{size + 50}", 5, size - 1),
        ):
            with self.subTest(wanted):
                response = self.get(wanted)
                self.assertEqual(response.status_code, 206)
                self.assertEqual(response["Content-Range"], f"bytes {start}-{end}/{size}")
                self.assertEqual(response["Content-Length"], str(end - start + 1))
                self.assertEqual(response["Content-Type"], "video/mp4")
                self.assertEqual(b"".join(response), self.data[start : end + 1])

    def test_the_whole_file_without_a_usable_range(self) -> None:
        for wanted in (None, "bytes=-", "bytes=9-3", "bytes=0-1,5-6", "lines=1-2"):
            with self.subTest(wanted=wanted):
                response = self.get(wanted)
                self.assertEqual((response.status_code, response["Accept-Ranges"]), (200, "bytes"))
                self.assertEqual(b"".join(response), self.data)

    def test_a_range_past_the_end(self) -> None:
        for wanted in (f"bytes={len(self.data)}-", "bytes=-0"):
            with self.subTest(wanted):
                response = self.get(wanted)
                self.assertEqual(response.status_code, 416)
                self.assertEqual(response["Content-Range"], f"bytes */{len(self.data)}")

    def test_captions_have_their_type(self) -> None:
        self.assertEqual(self.get(path="a.vtt")["Content-Type"], "text/vtt; charset=utf-8")

    def test_no_way_out_of_the_folder(self) -> None:
        with self.assertRaises(Http404):
            self.get("bytes=0-1", path="missing.mp4")
        with self.assertRaises(SuspiciousFileOperation):
            self.get("bytes=0-1", path="../../etc/passwd")
