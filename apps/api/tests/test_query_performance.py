"""
Query performance tests to ensure N+1 queries are prevented.

These tests verify that our API endpoints use prefetch_related and select_related
appropriately to avoid N+1 query problems.
"""

from typing import Any

from django.contrib.auth import get_user_model
from django.db import connection, reset_queries
from django.test import TestCase, override_settings
from django.utils import timezone
from rest_framework.test import APIClient

User = get_user_model()


@override_settings(DEBUG=True)  # Required for query logging
class QueryPerformanceTests(TestCase):
    """Test query performance for various API endpoints."""

    def setUp(self):
        """Set up test data."""
        self.client = APIClient()

        # Create test user
        self.user = User.objects.create_user(
            email="test@example.com", password="testpass123", username="testuser"
        )

        # Import models here to avoid import errors during test discovery
        try:
            from wagtail.models import Page, Site

            from apps.blog.models import (
                BlogCategory,
                BlogPage,
                CoursePage,
                ExercisePage,
                HomePage,
                SkillLevel,
            )

            # Create a root page and site if they don't exist
            root_page = Page.objects.filter(depth=1).first()
            if not root_page:
                root_page = Page.add_root(title="Root", slug="root")

            # Ensure site exists
            site, created = Site.objects.get_or_create(
                is_default_site=True,
                defaults={
                    "hostname": "localhost",
                    "root_page": root_page,
                    "site_name": "Test Site",
                },
            )

            # Create or get HomePage
            # Delete any existing home pages to avoid slug conflicts in tests
            HomePage.objects.all().delete()
            homepage = root_page.add_child(
                instance=HomePage(
                    title="Test Home",
                    slug="test-home",
                    hero_title="Test Homepage",
                    hero_subtitle="Testing",
                    features_title="Features",
                    live=True,
                )
            )

            # Create blog categories
            self.categories = []
            for i in range(3):
                category, created = BlogCategory.objects.get_or_create(
                    name=f"Category {i}",
                    slug=f"category-{i}",
                    defaults={"color": "#3B82F6", "description": f"Test category {i}"},
                )
                self.categories.append(category)

            # Create blog posts
            self.blog_posts = []
            for i in range(10):
                post = homepage.add_child(
                    instance=BlogPage(
                        title=f"Post {i}",
                        slug=f"post-{i}",
                        intro=f"Introduction for post {i}",
                        author=self.user,
                        date=timezone.now(),
                        live=True,
                    )
                )
                # Add categories
                post.categories.add(*self.categories[:2])
                self.blog_posts.append(post)

            # Create skill level
            skill_level, created = SkillLevel.objects.get_or_create(
                name="Beginner", slug="beginner", defaults={"order": 1, "color": "#10B981"}
            )

            # Create courses
            self.courses = []
            for i in range(10):
                course = homepage.add_child(
                    instance=CoursePage(
                        title=f"Course {i}",
                        slug=f"course-{i}",
                        course_code=f"CS{i:03d}",
                        short_description=f"Short description for course {i}",
                        detailed_description=f"Detailed description for course {i}",
                        difficulty_level="beginner",
                        estimated_duration=10,
                        is_free=True,
                        instructor=self.user,
                        skill_level=skill_level,
                        live=True,
                    )
                )
                # Add categories
                course.categories.add(self.categories[0])
                self.courses.append(course)

            # Create exercises
            self.exercises = []
            for i in range(10):
                exercise = self.courses[0].add_child(
                    instance=ExercisePage(
                        title=f"Exercise {i}",
                        slug=f"exercise-{i}",
                        description=f"Description for exercise {i}",
                        exercise_type="coding",
                        difficulty="easy",
                        points=10,
                        programming_language="python",
                        starter_code="# Write your code here",
                        live=True,
                    )
                )
                self.exercises.append(exercise)

            self.models_available = True
        except ImportError:
            self.models_available = False

    def test_blog_list_query_count(self):
        """Ensure blog list endpoint uses optimal number of queries."""
        if not self.models_available:
            self.skipTest("Blog models not available")

        # Reset query log
        reset_queries()

        # Make request
        response = self.client.get("/api/v1/blog/")

        # Count queries
        query_count = len(connection.queries)

        # Should be approximately:
        # 1. Count query for pagination
        # 2. Main posts query
        # 3. Prefetch categories
        # 4. Prefetch tags
        # 5. Select related author
        # Total: ~5 queries regardless of number of posts

        self.assertEqual(response.status_code, 200, "Blog list should return 200 OK")
        self.assertLessEqual(
            query_count,
            10,  # Allow some margin for setup queries
            f"Blog list used {query_count} queries, expected <= 10. "
            f"This indicates N+1 query problem.",
        )

        # Verify we got posts in response
        data = response.json()
        self.assertIn("posts", data)
        self.assertGreater(len(data["posts"]), 0, "Should return blog posts")

    def test_course_list_query_count(self):
        """Ensure course list endpoint uses optimal number of queries."""
        if not self.models_available:
            self.skipTest("Course models not available")

        # Reset query log
        reset_queries()

        # Make request
        response = self.client.get("/api/v1/learning/courses/")

        # Count queries
        query_count = len(connection.queries)

        # Should be approximately:
        # 1. Count query for pagination
        # 2. Main courses query
        # 3. Prefetch categories
        # 4. Select related instructor
        # 5. Select related skill_level
        # Total: ~5 queries regardless of number of courses (tags removed due to model design issue)

        self.assertEqual(response.status_code, 200, "Course list should return 200 OK")
        self.assertLessEqual(
            query_count,
            12,  # Allow some margin
            f"Course list used {query_count} queries, expected <= 12. "
            f"This indicates N+1 query problem.",
        )

        # Verify we got courses in response
        data = response.json()
        self.assertIn("courses", data)

    def test_exercise_list_query_count(self):
        """Ensure exercise list endpoint uses optimal number of queries."""
        if not self.models_available:
            self.skipTest("Exercise models not available")

        # Reset query log
        reset_queries()

        # Make request
        response = self.client.get("/api/v1/wagtail/exercises/")

        # Count queries
        query_count = len(connection.queries)

        # Should be approximately:
        # 1. Private pages to leave out, for each kind of exercise
        # 2. Count of both kinds for pagination
        # 3. The ids on this page
        # 4. The exercises on it, then the step-based ones

        self.assertEqual(response.status_code, 200, "Exercise list should return 200 OK")
        self.assertLessEqual(
            query_count,
            10,
            f"Exercise list used {query_count} queries, expected <= 10. "
            f"This indicates N+1 query problem.",
        )

        # Verify we got exercises in response
        data = response.json()
        self.assertIn("exercises", data)

    def test_blog_categories_query_count(self):
        """Ensure blog categories endpoint doesn't have N+1 queries."""
        if not self.models_available:
            self.skipTest("Blog models not available")

        # Reset query log
        reset_queries()

        # Make request
        response = self.client.get("/api/v1/blog/categories/")

        # Count queries
        query_count = len(connection.queries)

        # Should be approximately:
        # 1. Main categories query
        # 2. Prefetch blogpage_set
        # Total: ~2 queries

        self.assertEqual(response.status_code, 200, "Categories should return 200 OK")
        self.assertLessEqual(
            query_count, 5, f"Blog categories used {query_count} queries, expected <= 5"
        )

        # Verify we got categories
        data = response.json()
        self.assertIn("categories", data)

    def test_homepage_query_count(self):
        """Ensure homepage endpoint doesn't have N+1 queries."""
        if not self.models_available:
            self.skipTest("Homepage models not available")

        # Reset query log
        reset_queries()

        # Make request
        response = self.client.get("/api/v1/wagtail/homepage/")

        # Count queries
        query_count = len(connection.queries)

        # Should include homepage query + recent posts with prefetch
        self.assertEqual(response.status_code, 200, "Homepage should return 200 OK")
        self.assertLessEqual(
            query_count, 12, f"Homepage used {query_count} queries, expected <= 12"
        )

    def test_project_list_query_count(self) -> None:
        """The project list costs the same for 5 projects of 3 files as for 1."""
        from apps.projects.models import Project, ProjectFile

        def list_queries() -> int:
            reset_queries()
            client = APIClient()
            client.force_authenticate(self.user)
            response = client.get("/api/v1/projects/")
            self.assertEqual(response.status_code, 200)
            return len(connection.queries)

        def add_project(number: int) -> None:
            project = Project.objects.create(user=self.user, name=f"P{number}")
            for index in range(3):
                ProjectFile.objects.create(project=project, name=f"f{index}.txt")

        add_project(0)
        one = list_queries()
        for number in range(1, 5):
            add_project(number)
        self.assertEqual(list_queries(), one)

    def test_project_chat_query_count(self) -> None:
        """The chat costs three queries however long it is: project, messages, today's count."""
        from apps.projects.models import Project, ProjectChatMessage

        project = Project.objects.create(user=self.user, name="Chat")
        ProjectChatMessage.objects.bulk_create(
            ProjectChatMessage(
                user=self.user,
                project=project,
                question=f"q{number}",
                say="a",
                files=[{"name": "a.css", "content": "x"}],
                status=ProjectChatMessage.Status.ANSWERED,
            )
            for number in range(60)
        )
        client = APIClient()
        client.force_authenticate(self.user)
        reset_queries()
        response = client.get(f"/api/v1/projects/{project.pk}/chat/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(len(response.json()["messages"]), 50)
        query_count = len(connection.queries)
        self.assertLessEqual(query_count, 3, f"Project chat used {query_count} queries")

    def test_staff_profile_list_query_count_does_not_grow(self) -> None:
        """Staff list every profile, each with its user and languages."""
        from apps.users.models import ProgrammingLanguage

        language = ProgrammingLanguage.objects.create(name="Python", slug="python")
        staff = User.objects.create_user(
            username="staff", email="staff@example.com", password="testpass123", is_staff=True
        )
        client = APIClient()
        client.force_authenticate(staff)

        def list_queries(profiles: int) -> int:
            reset_queries()
            response = client.get("/api/v1/user-profiles/")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json()["results"]), profiles)
            return len(connection.queries)

        self.user.profile.programming_languages.add(language)
        two = list_queries(2)
        for number in range(3):
            learner = User.objects.create_user(
                username=f"learner{number}",
                email=f"learner{number}@example.com",
                password="testpass123",
            )
            learner.profile.programming_languages.add(language)
        self.assertEqual(list_queries(5), two)

    def test_my_courses_query_count_does_not_grow(self) -> None:
        """The Dashboard costs the same for 4 courses as for 1."""
        from apps.api.tests.test_course_chapters import make_lesson
        from apps.blog.models import (
            CourseChapter,
            CourseSkill,
            WagtailCourseEnrollment,
            WagtailLessonPosition,
            WagtailLessonProgress,
        )
        from apps.learning.models import LessonScore

        client = APIClient()
        client.force_authenticate(self.user)

        def add_course(number: int) -> None:
            course = self.courses[number]
            lessons = []
            for half in range(2):
                chapter = CourseChapter.objects.create(page=course, title=f"C{half}")
                CourseSkill.objects.create(chapter=chapter, slug=f"s{number}-{half}", name="S")
                lessons.append(make_lesson(course, half * 2 + 1, chapter))
                lessons.append(make_lesson(course, half * 2 + 2, chapter, quiz=True))
            WagtailCourseEnrollment.objects.create(user=self.user, course=course)
            # A finished chapter quiz, so that the chapter's skills are read.
            for lesson in lessons[:2]:
                WagtailLessonProgress.objects.create(user=self.user, lesson=lesson)
            LessonScore.objects.create(user=self.user, page=lessons[0], points=1, max_points=1)
            WagtailLessonPosition.objects.create(user=self.user, lesson=lessons[2], card_index=1)

        def dashboard_queries(courses: int) -> int:
            client.get("/api/v1/learning/my-courses/")  # warm the site caches
            reset_queries()
            response = client.get("/api/v1/learning/my-courses/")
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json()["courses"]), courses)
            return len(connection.queries)

        add_course(0)
        one = dashboard_queries(1)
        for number in range(1, 4):
            add_course(number)
        self.assertEqual(dashboard_queries(4), one)

    def _add_exercises(self, parent: Any, prefix: str, count: int, **fields: Any) -> list[Any]:
        """Under `parent`: `count` ordinary exercises and as many step-based ones, in turn."""
        from apps.blog.models import ExercisePage, StepBasedExercisePage

        added = []
        for number in range(count):
            for model, kind in ((ExercisePage, "x"), (StepBasedExercisePage, "s")):
                slug = f"{prefix}-{kind}{number}"
                page = model(title=slug, slug=slug, live=True, **fields)
                if model is ExercisePage:
                    page.description = "d"
                    page.starter_code = "pass"
                added.append(parent.add_child(instance=page))
        return added

    def test_exercise_list_reads_only_the_page_asked_for(self) -> None:
        """However long the catalogue, a page of 3 reads 3 exercises in full."""
        from django.db.models.signals import post_init

        from apps.blog.models import ExercisePage, StepBasedExercisePage

        self._add_exercises(self.courses[1], "few", 2)
        url = "/api/v1/wagtail/exercises/"

        def measure() -> tuple[int, int]:
            self.client.get(url, {"page_size": 3})  # warm the site caches
            read: list[str] = []

            def note(sender: Any, **kwargs: Any) -> None:
                read.append(sender.__name__)

            for model in (ExercisePage, StepBasedExercisePage):
                post_init.connect(note, sender=model)
            try:
                reset_queries()
                response = self.client.get(url, {"page_size": 3})
                queries = len(connection.queries)
            finally:
                for model in (ExercisePage, StepBasedExercisePage):
                    post_init.disconnect(note, sender=model)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(len(response.json()["exercises"]), 3)
            return queries, len(read)

        queries, read = measure()
        self.assertEqual(read, 3)
        self._add_exercises(self.courses[1], "many", 10)
        self.assertEqual(measure(), (queries, 3))

    def test_exercise_list_pages_cover_both_kinds_newest_first(self) -> None:
        added = self._add_exercises(self.courses[1], "mixed", 3)
        expected = sorted((page.pk for page in [*self.exercises, *added]), reverse=True)

        listed: list[int] = []
        for number in range(1, 5):
            data = self.client.get(
                "/api/v1/wagtail/exercises/", {"page": number, "page_size": 5}
            ).json()
            listed += [item["id"] for item in data["exercises"]]
            self.assertEqual(data["pagination"]["total_count"], 16)
            self.assertEqual(data["pagination"]["total_pages"], 4)
            self.assertEqual(data["pagination"]["has_next"], number < 4)
        self.assertEqual(listed, expected)

    def test_exercise_list_filters_and_search(self) -> None:
        self._add_exercises(self.courses[1], "zebra", 2, difficulty="hard")
        self._add_exercises(self.courses[1], "yak", 1, difficulty="hard")
        self._add_exercises(self.courses[2], "zebra-easy", 1, difficulty="easy")

        def slugs(**params: str) -> set[str]:
            response = self.client.get("/api/v1/wagtail/exercises/", {**params, "page_size": "100"})
            self.assertEqual(response.status_code, 200)
            data = response.json()
            self.assertEqual(data["pagination"]["total_count"], len(data["exercises"]))
            return {item["slug"] for item in data["exercises"]}

        hard = {"zebra-x0", "zebra-s0", "zebra-x1", "zebra-s1", "yak-x0", "yak-s0"}
        self.assertEqual(slugs(difficulty="hard"), hard)
        # The type and the language say nothing about step-based exercises.
        self.assertEqual(
            slugs(difficulty="hard", type="quiz", language="css"),
            {"zebra-s0", "zebra-s1", "yak-s0"},
        )
        self.assertEqual(
            slugs(difficulty="hard", step_based="false"), {"zebra-x0", "zebra-x1", "yak-x0"}
        )
        self.assertEqual(slugs(search="yak-x0"), {"yak-x0"})
        # A search with a filter used to be refused by Wagtail, as a 500.
        self.assertEqual(slugs(search="yak-x0", difficulty="hard", type="coding"), {"yak-x0"})
        self.assertEqual(slugs(search="yak-x0", difficulty="easy"), set())

    def test_course_exercises_query_count_does_not_grow(self) -> None:
        """A course's exercises cost the same for 4 lessons as for 1."""
        from apps.api.tests.test_course_chapters import make_lesson

        course = self.courses[1]
        url = f"/api/v1/learning/courses/{course.slug}/exercises/"

        def queries(exercises: int) -> int:
            self.client.get(url)  # warm the site caches
            reset_queries()
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertEqual(response.json()["total_count"], exercises)
            return len(connection.queries)

        self._add_exercises(make_lesson(course, 1), "l1", 1)
        one = queries(2)
        for number in range(2, 5):
            self._add_exercises(make_lesson(course, number), f"l{number}", 2)
        self.assertEqual(queries(14), one)

    def test_course_exercises_order_and_places(self) -> None:
        """The course's own come first, then each lesson's; a draft lesson's are left out."""
        from apps.api.tests.test_course_chapters import make_lesson

        course = self.courses[1]
        second = make_lesson(course, 2)
        first = make_lesson(course, 1)
        draft = make_lesson(course, 3)
        self._add_exercises(second, "second", 1)
        self._add_exercises(first, "first-late", 1, sequence_number=2)
        self._add_exercises(first, "first-early", 1, sequence_number=1)
        self._add_exercises(draft, "draft", 1)
        self._add_exercises(course, "own", 1, sequence_number=9)
        draft.unpublish()

        data = self.client.get(f"/api/v1/learning/courses/{course.slug}/exercises/").json()
        self.assertEqual(
            [(e["slug"], e["parent_type"], e.get("lesson_number")) for e in data["exercises"]],
            [
                ("own-x0", "course", None),
                ("own-s0", "course", None),
                ("first-early-x0", "lesson", 1),
                ("first-early-s0", "lesson", 1),
                ("first-late-x0", "lesson", 1),
                ("first-late-s0", "lesson", 1),
                ("second-x0", "lesson", 2),
                ("second-s0", "lesson", 2),
            ],
        )
        self.assertEqual(data["exercises"][2]["parent_title"], first.title)
        self.assertEqual(data["exercises"][0]["parent_title"], course.title)
        self.assertEqual(data["exercises"][1]["step_count"], 0)
        self.assertNotIn("step_count", data["exercises"][0])
