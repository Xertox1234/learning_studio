"""The create_sample_courses seed command."""

from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.test import TestCase

from apps.learning.management.commands.create_sample_courses import Command

User = get_user_model()

STUDENTS = [f"student{i}" for i in range(1, 6)]


def create_students() -> None:
    """Run the command's student step with no courses, so it only makes users."""
    command = Command(stdout=StringIO())
    with patch(
        "apps.learning.management.commands.create_sample_courses.random.sample",
        return_value=[],
    ):
        command.create_sample_enrollments([])


class SampleStudentsTests(TestCase):
    """The demo students the command creates."""

    def test_demo_students_have_no_usable_password(self) -> None:
        create_students()

        students = User.objects.filter(username__in=STUDENTS)
        self.assertEqual(students.count(), 5)
        for student in students:
            with self.subTest(username=student.username):
                self.assertFalse(student.has_usable_password())

    def test_a_rerun_takes_away_the_old_public_password(self) -> None:
        User.objects.create_user("student1", password="student123")  # nosec B106

        create_students()

        self.assertFalse(User.objects.get(username="student1").has_usable_password())

    def test_a_rerun_keeps_a_password_someone_set(self) -> None:
        User.objects.create_user("student1", password="x-chosen-later-9")  # nosec B106

        create_students()

        self.assertTrue(User.objects.get(username="student1").check_password("x-chosen-later-9"))
