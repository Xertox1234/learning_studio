"""Chapters and skills of a course: the skill list helper and the course form."""

from __future__ import annotations

from collections import Counter
from typing import TYPE_CHECKING, Any, NamedTuple

from wagtail.admin.forms import WagtailAdminPageForm

if TYPE_CHECKING:
    from apps.blog.models import CourseChapter


class SkillInfo(NamedTuple):
    slug: str
    name: str


def skills_of(chapter: CourseChapter) -> list[SkillInfo]:
    """The chapter's skills, in the order the editor put them."""
    return [SkillInfo(skill.slug, skill.name) for skill in chapter.skills.all()]


class CoursePageForm(WagtailAdminPageForm):
    """Course editor rules: a skill slug is used once in the whole course."""

    def clean(self) -> dict[str, Any]:
        cleaned_data: dict[str, Any] = super().clean()
        chapters = self.formsets.get("chapters")
        if chapters is None:
            return cleaned_data
        # Django cleans a form before its formsets; clean the chapters and their
        # nested skills now so their cleaned_data can be read. Results are cached.
        chapters.is_valid()
        slugs: list[str] = []
        for chapter_form in chapters.forms:
            if _is_deleted(chapter_form):
                continue
            skills = chapter_form.formsets.get("skills")
            if skills is None:
                continue
            for skill_form in skills.forms:
                if _is_deleted(skill_form):
                    continue
                slug = getattr(skill_form, "cleaned_data", {}).get("slug")
                if slug:
                    slugs.append(slug)
        for slug, count in Counter(slugs).items():
            if count > 1:
                self.add_error(None, f'Skill "{slug}" is used more than once in this course.')
        return cleaned_data


def _is_deleted(form: Any) -> bool:
    return bool(getattr(form, "cleaned_data", {}).get("DELETE"))
