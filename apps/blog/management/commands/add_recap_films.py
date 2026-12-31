"""``manage.py add_recap_films <course>``: put a course's recaps in the phone app's practice."""

from __future__ import annotations

from typing import Any

from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand, CommandError, CommandParser

from apps.blog.models import CoursePage, LessonPage, PracticeFilm


class Command(BaseCommand):
    help = (
        "Add a practice film for each recap of a course's live lessons. Films already "
        "there keep what was set in Wagtail, so this can be run again."
    )

    def add_arguments(self, parser: CommandParser) -> None:
        parser.add_argument("course", help="The course's slug.")

    def handle(self, *args: Any, **options: Any) -> None:
        course = CoursePage.objects.filter(slug=options["course"]).first()
        if course is None:
            raise CommandError(f"There is no course {options['course']!r}.")
        there = set(PracticeFilm.objects.values_list("video_id", flat=True))
        added = 0
        lessons = LessonPage.objects.live().child_of(course).filter(recap_video__isnull=False)
        for lesson in lessons.select_related("recap_video", "chapter").order_by("lesson_number"):
            if lesson.recap_video_id in there:
                continue
            if lesson.chapter is None:
                self.stdout.write(f"{lesson.slug}: skipped, it is in no chapter")
                continue
            film = PracticeFilm(
                video=lesson.recap_video,
                chapter=lesson.chapter,
                lesson=lesson,
                position=lesson.lesson_number,
            )
            try:
                film.full_clean()
            except ValidationError as error:
                self.stdout.write(f"{lesson.slug}: skipped. {' '.join(error.messages)}")
                continue
            film.save()
            there.add(film.video_id)
            added += 1
        self.stdout.write(f"{added} added.")
