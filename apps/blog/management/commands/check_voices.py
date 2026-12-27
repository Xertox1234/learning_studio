"""``manage.py check_voices``: which lines of the talking tutor need recording again."""

from __future__ import annotations

from typing import Any

from django.core.management.base import BaseCommand, CommandError

from apps.blog.chapters import SCORED_CARD
from apps.blog.lesson_voices import TALKERS, lesson_cards, lines_by_card, lines_of
from apps.blog.models import LessonPage, LessonVoice, VoiceLine


class Command(BaseCommand):
    help = (
        "List the lines whose card has changed since they were written, the cards the tutor "
        "has no words for, and the recordings that are gone. Fails when there are any."
    )

    def handle(self, *args: Any, **options: Any) -> None:
        self.found = 0
        voices = LessonVoice.objects.prefetch_related("lines").in_bulk()
        # The live lesson and its draft may name different voices and hold different cards.
        for page in LessonPage.objects.order_by("path"):
            if page.live:
                self._check(page, "live", voices)
            if not page.live or page.has_unpublished_changes:
                self._check(page.get_latest_revision_as_object(), "draft", voices)
        for line in VoiceLine.objects.select_related("voice"):
            if not line.audio.storage.exists(str(line.audio.name)):
                self._say(f"voice {line.voice.slug}: the recording of {line.text!r} is gone")
        if self.found:
            raise CommandError(f"{self.found} to look at.")
        self.stdout.write("Every line matches its card.")

    def _say(self, message: str) -> None:
        self.found += 1
        self.stdout.write(message)

    def _check(self, page: LessonPage, state: str, voices: dict[int, LessonVoice]) -> None:
        voice = voices.get(page.voice_id) if page.voice_id is not None else None
        if voice is None:
            return
        for tutor in TALKERS:
            lines = lines_of(voice, tutor)
            if lines:
                self._check_tutor(page, f"lesson {page.slug} ({state}), {tutor}", lines)

    def _check_tutor(self, page: LessonPage, label: str, lines: list[VoiceLine]) -> None:
        found = lines_by_card(lines, page.content)
        opened = set()
        for line in lines:
            if line.card is None:
                continue
            if line.card not in found:
                self._say(f"{label}: card {line.card} has changed since {line.text!r}")
            elif line.when == "opens":
                opened.add(found[line.card].key)
        for number, card in enumerate(lesson_cards(page.content), start=1):
            if card.kind in SCORED_CARD and card.key not in opened:
                self._say(f"{label}: card {number} ({card.kind}) has no words that match it")
