"""
Wagtail page models for Learning Studio blog and learning content.
"""

import itertools
import json
import logging
from collections.abc import Mapping
from typing import Any

from django import forms
from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.core.paginator import Paginator
from django.core.validators import MaxValueValidator, MinValueValidator
from django.db import connection, models, transaction
from django.forms.utils import ErrorList
from django.http import Http404, HttpRequest, HttpResponse, HttpResponseRedirect
from modelcluster.contrib.taggit import ClusterTaggableManager
from modelcluster.fields import ParentalKey, ParentalManyToManyField
from modelcluster.models import ClusterableModel
from taggit.models import TaggedItemBase
from wagtail import blocks
from wagtail.admin.forms import WagtailAdminPageForm
from wagtail.admin.panels import FieldPanel, InlinePanel, MultiFieldPanel
from wagtail.blocks import StreamBlockValidationError
from wagtail.fields import RichTextField, StreamField
from wagtail.images.blocks import ImageChooserBlock
from wagtail.models import Orderable, Page, Revision
from wagtail.query import PageQuerySet
from wagtail.search import index
from wagtail.snippets.blocks import SnippetChooserBlock
from wagtail.snippets.models import register_snippet

from apps.blog.chapters import (
    FINAL_QUIZ_ERROR,
    CoursePageForm,
    LessonSlot,
    allowed_skills,
    chapter_copy_in,
    content_problems,
    course_lesson_slots,
    order_problems,
)
from apps.blog.concept_lessons import ConceptLessonForm, transcript_lines
from apps.blog.lesson_videos import (
    captions_extension,
    film_question,
    poster_extension,
    recap_problem,
    validate_captions,
    validate_poster,
    validate_video,
    video_extension,
)
from apps.blog.lesson_voices import (
    ALTO,
    CARD_MOMENTS,
    SHARED_MOMENTS,
    TALKERS,
    recording_extension,
    timing_problem,
    validate_recording,
)

User = get_user_model()


class ServedByReact:
    """For page types that the React app shows and that have no Django template.

    Wagtail still gives these pages an address of their own under the site
    tree (/learn/<course>/<lesson>/), and "View live" in the admin opens it.
    Rendering there raised TemplateDoesNotExist, so the address sends the
    visitor on to the page's React address instead. List this class before
    Page in a model's bases.
    """

    def react_path(self) -> str | None:
        """The page's address in the React app, or None if it has none."""
        return None

    def serve(self, request: HttpRequest, *args: Any, **kwargs: Any) -> HttpResponse:
        path = self.react_path()
        if path is None:
            raise Http404("The React app has no page for this content.")
        # Temporary on purpose: browsers keep a permanent redirect for good.
        return HttpResponseRedirect(path)

    def serve_preview(self, request: HttpRequest, mode_name: str) -> HttpResponse:
        # React reads published pages through the API, so it cannot show a draft.
        return HttpResponse(
            "<!doctype html><title>No preview</title>"
            "<p>This kind of page has no preview. Publish it to see it in the app.</p>"
        )


# The PostgreSQL advisory lock key that serialises exercise slugs. Keys share one
# space across the database: BUSY_CAP_LOCK in apps/api/views/project_chat.py is another.
EXERCISE_SLUG_LOCK = 4_270_002


class ExerciseSlugPage(Page):
    """A page whose slug no other page of its type has, wherever it sits in the tree.

    Wagtail keeps slugs unique among siblings only, but React opens an exercise
    by slug alone (/exercises/<slug>), so two with one slug share an address.
    Drafts count too: any of them may be published later.
    """

    class Meta:
        abstract = True

    @classmethod
    def _others_with_slug(cls, slug: str, page: Page | None) -> models.QuerySet:
        others: models.QuerySet = cls.objects.filter(slug=slug)
        return others.exclude(pk=page.pk) if page is not None and page.pk else others

    @classmethod
    def _slug_is_available(
        cls, slug: str, parent_page: Page | None, page: Page | None = None
    ) -> bool:
        # Wagtail asks this before saving and when it makes a slug from the title.
        return (
            Page._slug_is_available(slug, parent_page, page)
            and not cls._others_with_slug(slug, page).exists()
        )

    def _check_slug_is_unique(self) -> None:
        other = self._others_with_slug(self.slug, self).first()
        if other is not None:
            raise ValidationError(
                {
                    "slug": (
                        f"The slug '{self.slug}' is already used by the exercise "
                        f"'{other.title}' (page {other.pk}). An exercise's address holds only "
                        "its slug, so no two exercises of this type can share one."
                    )
                }
            )
        super()._check_slug_is_unique()

    @transaction.atomic
    def save(self, *args: Any, **kwargs: Any) -> None:
        # One exercise is saved at a time, so that two saved at the same moment
        # can't both find a slug free. The lock goes when the transaction ends.
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(%s)", [EXERCISE_SLUG_LOCK])
        # Copying a lesson saves its exercises under their old slugs, without
        # validation. A new page therefore moves to the next free slug
        # ("practice-2"). The page editor's form refuses a taken slug before
        # this, and a clash with a sibling is left for Wagtail to refuse.
        slug: str = self.slug  # type: ignore[has-type]
        if (
            self._state.adding
            and slug
            and self._others_with_slug(slug, self).exists()
            and Page._slug_is_available(slug, self.get_parent(), self)
        ):
            # Shortened to leave room for the number in the 255 characters.
            free = base = slug[:245]
            number = 1
            # Free among all pages, not only the siblings: a course is copied one
            # page at a time, unchecked, and one still to come (a lesson, say)
            # keeps the slug it has in the original.
            while Page.objects.filter(slug=free).exists():
                number += 1
                free = f"{base}-{number}"
            self.slug = free
        super().save(*args, **kwargs)

    def save_revision(self, *args: Any, clean: bool = True, **kwargs: Any) -> Revision:
        # Wagtail's copy ends by writing the slug typed in the copy form into
        # the copy's revision, without validation. Write the page's own instead.
        if not clean and self._others_with_slug(self.slug, self).exists():
            self.slug = type(self).objects.values_list("slug", flat=True).get(pk=self.pk)
        return super().save_revision(*args, clean=clean, **kwargs)

    def with_content_json(self, content: dict[str, Any]) -> Page:
        # A revision copied from another exercise, or an old one whose slug has
        # been taken since, names a slug this page can't have: keep its own.
        page = super().with_content_json(content)
        if page.slug != self.slug and self._others_with_slug(page.slug, self).exists():
            page.slug = self.slug
            page.set_url_path(self.get_parent())
        return page


class HomePage(Page):
    """
    Home page for the Learning Studio.
    """

    template = "blog/home_page.html"

    # Hero section
    hero_title = models.CharField(max_length=255, default="Learning Studio")
    hero_subtitle = models.CharField(max_length=255, blank=True)
    hero_description = RichTextField(blank=True)
    hero_image = models.ForeignKey(
        "wagtailimages.Image", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    # Features section
    features_title = models.CharField(max_length=255, default="Every lesson works the same way.")
    features = StreamField(
        [
            (
                "feature",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock(max_length=100)),
                        ("description", blocks.TextBlock()),
                        (
                            "icon",
                            blocks.CharBlock(max_length=50, help_text="Font Awesome icon class"),
                        ),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Stats section
    stats = StreamField(
        [
            (
                "stat",
                blocks.StructBlock(
                    [
                        ("number", blocks.CharBlock(max_length=20)),
                        ("label", blocks.CharBlock(max_length=50)),
                        ("description", blocks.TextBlock(required=False)),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("hero_title"),
                FieldPanel("hero_subtitle"),
                FieldPanel("hero_description"),
                FieldPanel("hero_image"),
            ],
            heading="Hero Section",
        ),
        MultiFieldPanel(
            [
                FieldPanel("features_title"),
                FieldPanel("features"),
            ],
            heading="Features Section",
        ),
        FieldPanel("stats", heading="Statistics"),
    ]

    search_fields = Page.search_fields + [
        index.SearchField("hero_title"),
        index.SearchField("hero_description"),
    ]

    # Only allow one home page
    max_count = 1

    def get_context(self, request):
        context = super().get_context(request)
        # Add recent blog posts
        context["recent_posts"] = (
            BlogPage.objects.live().public().order_by("-first_published_at")[:3]
        )
        return context


@register_snippet
class BlogCategory(models.Model):
    """
    Categories for blog posts.
    """

    name = models.CharField(max_length=100)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    color = models.CharField(max_length=7, default="#3498db", help_text="Hex color code")

    panels = [
        FieldPanel("name"),
        FieldPanel("slug"),
        FieldPanel("description"),
        FieldPanel("color"),
    ]

    class Meta:
        verbose_name_plural = "Blog Categories"
        ordering = ["name"]
        indexes = [
            # Index on slug for fast lookups
            models.Index(fields=["slug"], name="blogcat_slug_idx"),
        ]

    def __str__(self):
        return self.name


class BlogPageTag(TaggedItemBase):
    """
    Tags for blog pages.
    """

    content_object = ParentalKey("BlogPage", related_name="tagged_items", on_delete=models.CASCADE)


class TutorialPageTag(TaggedItemBase):
    """
    Tags for tutorial pages.

    Each page type needs its own through model: the `content_object` key
    names one page model, and the `tagged_items` reverse name the tag manager
    and the search indexer read lives on that model only.
    """

    content_object = ParentalKey(
        "TutorialPage", related_name="tagged_items", on_delete=models.CASCADE
    )


class CoursePageTag(TaggedItemBase):
    """
    Tags for course pages. See TutorialPageTag for why this is separate.
    """

    content_object = ParentalKey(
        "CoursePage", related_name="tagged_items", on_delete=models.CASCADE
    )


class BlogIndexPage(Page):
    """
    Index page for blog posts.
    """

    template = "blog/blog_index_page.html"

    intro = RichTextField(blank=True)

    content_panels = Page.content_panels + [
        FieldPanel("intro"),
    ]

    def get_context(self, request):
        context = super().get_context(request)

        # Get all blog pages
        blogpages = self.get_children().live().public().order_by("-first_published_at")

        # Filter by category if provided
        category = request.GET.get("category")
        if category:
            blogpages = blogpages.filter(blogpage__categories__slug=category)

        # Filter by tag if provided
        tag = request.GET.get("tag")
        if tag:
            blogpages = blogpages.filter(blogpage__tags__name=tag)

        # Pagination
        paginator = Paginator(blogpages, 10)
        page = request.GET.get("page")
        blogpages = paginator.get_page(page)

        context["blogpages"] = blogpages
        context["categories"] = BlogCategory.objects.all()

        return context


class BlogPage(Page):
    """
    Individual blog post page.
    """

    template = "blog/blog_page.html"

    # Author and publishing info
    author = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="blog_posts"
    )
    date = models.DateField("Post date")

    # Content
    intro = models.CharField(max_length=250, help_text="Brief introduction to the post")
    body = StreamField(
        [
            ("heading", blocks.CharBlock(form_classname="title")),
            ("paragraph", blocks.RichTextBlock()),
            ("image", ImageChooserBlock()),
            (
                "code",
                blocks.StructBlock(
                    [
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("sql", "SQL"),
                                    ("bash", "Bash"),
                                ]
                            ),
                        ),
                        ("code", blocks.TextBlock()),
                        ("caption", blocks.CharBlock(required=False)),
                    ]
                ),
            ),
            (
                "quote",
                blocks.StructBlock(
                    [
                        ("text", blocks.TextBlock()),
                        (
                            "attribute_name",
                            blocks.CharBlock(blank=True, required=False, label="Source"),
                        ),
                    ]
                ),
            ),
            (
                "callout",
                blocks.StructBlock(
                    [
                        (
                            "type",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("info", "Info"),
                                    ("warning", "Warning"),
                                    ("tip", "Tip"),
                                    ("danger", "Danger"),
                                ]
                            ),
                        ),
                        ("title", blocks.CharBlock(required=False)),
                        ("text", blocks.RichTextBlock()),
                    ]
                ),
            ),
        ],
        use_json_field=True,
    )

    # Meta information
    categories = ParentalManyToManyField("blog.BlogCategory", blank=True)
    tags = ClusterTaggableManager(through=BlogPageTag, blank=True)

    # SEO
    featured_image = models.ForeignKey(
        "wagtailimages.Image",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="Image for social media and featured post display",
    )

    # Reading metrics
    reading_time = models.PositiveIntegerField(
        default=5, help_text="Estimated reading time in minutes"
    )

    # AI enhancement fields
    ai_summary = models.TextField(
        blank=True, help_text="AI-generated summary of the post (auto-populated)"
    )
    ai_generated = models.BooleanField(
        default=False, help_text="Indicates if content was AI-assisted"
    )

    search_fields = Page.search_fields + [
        index.SearchField("intro"),
        index.SearchField("body"),
        index.SearchField("tags"),
    ]

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("author"),
                FieldPanel("date"),
                FieldPanel("categories", widget=forms.CheckboxSelectMultiple),
                FieldPanel("tags"),
            ],
            heading="Publishing Information",
        ),
        FieldPanel("intro"),
        FieldPanel("body"),
        MultiFieldPanel(
            [
                FieldPanel("featured_image"),
                FieldPanel("reading_time"),
            ],
            heading="Meta Information",
        ),
        MultiFieldPanel(
            [
                FieldPanel("ai_summary"),
                FieldPanel("ai_generated"),
            ],
            heading="AI Enhancement",
        ),
    ]

    promote_panels = Page.promote_panels + [
        FieldPanel("featured_image"),
    ]

    def save(self, *args, **kwargs):
        # Auto-generate reading time based on content
        if self.body:
            word_count = 0
            for block in self.body:
                if block.block_type == "paragraph":
                    word_count += len(block.value.source.split())
                elif block.block_type == "heading":
                    word_count += len(str(block.value).split())
            # Average reading speed: 200 words per minute
            self.reading_time = max(1, word_count // 200)

        super().save(*args, **kwargs)

    def get_context(self, request):
        context = super().get_context(request)

        # Add related posts
        context["related_posts"] = (
            BlogPage.objects.live()
            .public()
            .exclude(id=self.id)
            .filter(categories__in=self.categories.all())
            .distinct()
            .order_by("-first_published_at")[:3]
        )

        return context

    # Parent page/subpage rules
    parent_page_types = ["blog.BlogIndexPage"]


class TutorialPage(ServedByReact, Page):
    """
    Tutorial page for step-by-step programming guides.
    """

    template = "blog/tutorial_page.html"

    # Author and meta
    author = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="tutorials"
    )

    # Tutorial info
    difficulty_level = models.CharField(
        max_length=20,
        choices=[
            ("beginner", "Beginner"),
            ("intermediate", "Intermediate"),
            ("advanced", "Advanced"),
        ],
        default="beginner",
    )

    programming_language = models.CharField(
        max_length=50,
        choices=[
            ("python", "Python"),
            ("javascript", "JavaScript"),
            ("html", "HTML/CSS"),
            ("sql", "SQL"),
            ("other", "Other"),
        ],
        default="python",
    )

    estimated_time = models.CharField(max_length=50, help_text="e.g., '30 minutes', '2 hours'")

    prerequisites = RichTextField(blank=True, help_text="What students should know before starting")

    learning_objectives = StreamField(
        [
            ("objective", blocks.CharBlock()),
        ],
        blank=True,
        use_json_field=True,
    )

    # Content
    intro = RichTextField()
    content = StreamField(
        [
            (
                "step",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock()),
                        ("description", blocks.RichTextBlock()),
                        ("code", blocks.TextBlock(required=False)),
                        (
                            "code_language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("sql", "SQL"),
                                    ("bash", "Bash"),
                                ],
                                required=False,
                            ),
                        ),
                        ("image", ImageChooserBlock(required=False)),
                        ("tip", blocks.RichTextBlock(required=False, label="Pro Tip")),
                    ]
                ),
            ),
            (
                "section_break",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock()),
                        ("description", blocks.RichTextBlock(required=False)),
                    ]
                ),
            ),
        ],
        use_json_field=True,
    )

    # Categories and tags (reuse from blog)
    categories = ParentalManyToManyField("blog.BlogCategory", blank=True)
    tags = ClusterTaggableManager(through=TutorialPageTag, blank=True)

    # Featured image
    featured_image = models.ForeignKey(
        "wagtailimages.Image", null=True, blank=True, on_delete=models.SET_NULL, related_name="+"
    )

    search_fields = Page.search_fields + [
        index.SearchField("intro"),
        index.SearchField("content"),
        index.SearchField("programming_language"),
        index.SearchField("difficulty_level"),
    ]

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("author"),
                FieldPanel("difficulty_level"),
                FieldPanel("programming_language"),
                FieldPanel("estimated_time"),
            ],
            heading="Tutorial Information",
        ),
        FieldPanel("prerequisites"),
        FieldPanel("learning_objectives"),
        FieldPanel("intro"),
        FieldPanel("content"),
        MultiFieldPanel(
            [
                FieldPanel("categories", widget=forms.CheckboxSelectMultiple),
                FieldPanel("tags"),
                FieldPanel("featured_image"),
            ],
            heading="Classification",
        ),
    ]

    # Parent page rules
    parent_page_types = ["blog.BlogIndexPage", "HomePage"]


# ============================================================================
# LEARNING CONTENT WAGTAIL PAGES (alongside existing Django models)
# ============================================================================


@register_snippet
class SkillLevel(models.Model):  # type: ignore[django-manager-missing]
    """
    Skill levels for courses and lessons.
    """

    name = models.CharField(max_length=50)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    order = models.PositiveIntegerField(default=0)
    color = models.CharField(max_length=7, default="#3498db", help_text="Hex color code")

    panels = [
        FieldPanel("name"),
        FieldPanel("slug"),
        FieldPanel("description"),
        FieldPanel("order"),
        FieldPanel("color"),
    ]

    class Meta:
        ordering = ["order", "name"]
        verbose_name_plural = "Skill Levels"

    def __str__(self):
        return self.name


@register_snippet
class LearningObjective(models.Model):
    """
    Learning objectives that can be reused across courses and lessons.
    """

    title = models.CharField(max_length=200)
    description = models.TextField(blank=True)
    category = models.CharField(
        max_length=50,
        choices=[
            ("fundamental", "Fundamental Concept"),
            ("practical", "Practical Skill"),
            ("advanced", "Advanced Topic"),
            ("project", "Project-Based"),
        ],
        default="fundamental",
    )

    panels = [
        FieldPanel("title"),
        FieldPanel("description"),
        FieldPanel("category"),
    ]

    class Meta:
        ordering = ["category", "title"]

    def __str__(self):
        return self.title


@register_snippet
class ConceptLesson(models.Model):
    """A Visualize explainer, played in a lesson as a concept card.

    `html` and `transcript` come only from an uploaded file (ConceptLessonForm).
    The HTML is served by `concept_frame` alone, in a sandbox with its own policy.
    """

    title = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, help_text="Part of the lesson's frame address.")
    html = models.TextField(editable=False, default="")
    transcript = models.TextField(
        editable=False, default="", help_text="Read from the file: one paragraph per step."
    )
    updated_at = models.DateTimeField(auto_now=True)

    base_form_class = ConceptLessonForm

    panels = [
        FieldPanel("title"),
        FieldPanel("slug"),
        FieldPanel("lesson_file"),
    ]

    class Meta:
        ordering = ["title"]

    def __str__(self) -> str:
        return self.title

    def frame_url(self) -> str:
        """The frame address; the version changes with every upload, so caches refresh."""
        return f"/concept-frame/{self.slug}/?v={int(self.updated_at.timestamp())}"

    def transcript_lines(self) -> list[str]:
        return transcript_lines(self.transcript)


class ConceptLessonChooserBlock(SnippetChooserBlock):
    """Chooses a ConceptLesson without loading its HTML.

    Every read of a lesson's StreamField turns the chosen ids into objects, and
    the HTML (often over a megabyte) is needed only by `concept_frame`, which
    reads it itself, so it is left deferred here.
    """

    def __init__(self, **kwargs: Any) -> None:
        super().__init__("blog.ConceptLesson", **kwargs)

    def to_python(self, value: Any) -> ConceptLesson | None:
        if value is None:
            return None
        return ConceptLesson.objects.defer("html").filter(pk=value).first()

    def bulk_to_python(self, values: Any) -> list[ConceptLesson | None]:
        ids = [int(value) if value is not None else None for value in values]
        found = ConceptLesson.objects.defer("html").in_bulk([i for i in ids if i is not None])
        return [found.get(i) if i is not None else None for i in ids]


@register_snippet
class LessonVideo(models.Model):
    """A short film: the intro of a lesson, or the one after a chapter's quiz.

    The files are under MEDIA_ROOT, open to anyone who has the address. That suits
    a free course; a paid course's videos need protected addresses first.
    """

    title = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, help_text="How a course's files name this video.")
    video = models.FileField(
        upload_to="lesson_videos/",
        validators=[video_extension, validate_video],
        help_text="An MP4 file (H.264 and AAC, 720p, made for the web), at most 60 MB.",
    )
    poster = models.FileField(
        upload_to="lesson_videos/",
        validators=[poster_extension, validate_poster],
        help_text="The picture shown before the video plays: JPEG, PNG or WebP, at most 2 MB.",
    )
    captions = models.FileField(
        upload_to="lesson_videos/",
        validators=[captions_extension, validate_captions],
        help_text="English captions, a WebVTT (.vtt) file.",
    )
    transcript = models.TextField(
        help_text="Everything said in the video, with an empty line between paragraphs. "
        "In a recap, only what is said before it stops."
    )
    stop_at = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        null=True,
        blank=True,
        validators=[MinValueValidator(1)],
        help_text="The second at which the film stops for the question.",
    )
    asks = models.TextField(
        blank=True,
        help_text="The question the film asks, then each answer on a line of its own with * "
        "before the right one, word for word as on the lesson's last card.",
    )
    ending_transcript = models.TextField(
        blank=True, help_text="What is said after the stop. It gives the answer away."
    )
    wrong_hint = models.CharField(
        max_length=200, blank=True, help_text="What to look at again after a wrong answer."
    )
    updated_at = models.DateTimeField(auto_now=True)

    panels = [
        FieldPanel("title"),
        FieldPanel("slug"),
        FieldPanel("video"),
        FieldPanel("poster"),
        FieldPanel("captions"),
        FieldPanel("transcript"),
        MultiFieldPanel(
            [
                FieldPanel("stop_at"),
                FieldPanel("asks"),
                FieldPanel("ending_transcript"),
                FieldPanel("wrong_hint"),
            ],
            heading="Only for a recap, which stops for the lesson's last question",
        ),
    ]

    class Meta:
        ordering = ["title"]

    def __str__(self) -> str:
        return self.title

    def clean(self) -> None:
        super().clean()
        recap = {"stop_at": self.stop_at, "asks": self.asks.strip()}
        recap["ending_transcript"] = self.ending_transcript.strip()
        missing = [name for name, value in recap.items() if value in (None, "")]
        if missing and (len(missing) < len(recap) or self.wrong_hint.strip()):
            raise ValidationError(dict.fromkeys(missing, "A recap needs this."))

    def transcript_lines(self) -> list[str]:
        # A form sends its line ends as \r\n.
        return transcript_lines(self.transcript.replace("\r\n", "\n"))

    def ending_transcript_lines(self) -> list[str]:
        return transcript_lines(self.ending_transcript.replace("\r\n", "\n"))


@register_snippet
class LessonVoice(models.Model):
    """What the talking tutors say in one lesson, recorded.

    `manage.py load_voice` makes and refills it; in Wagtail it can only be chosen for
    a lesson, renamed or deleted. The recordings are under MEDIA_ROOT, open to anyone
    who has the address, so a paid course's need protected addresses first.
    """

    title = models.CharField(max_length=120)
    slug = models.SlugField(unique=True, help_text="How a course's files name this voice.")
    updated_at = models.DateTimeField(auto_now=True)

    panels = [FieldPanel("title"), FieldPanel("slug")]

    class Meta:
        ordering = ["title"]

    def __str__(self) -> str:
        return self.title


class VoiceLine(models.Model):
    """One recorded line of a LessonVoice."""

    voice = models.ForeignKey(LessonVoice, on_delete=models.CASCADE, related_name="lines")
    # Who says it. The tutors' lines for a lesson are loaded and counted apart.
    tutor = models.CharField(max_length=10, choices=[(t, t) for t in TALKERS], default=ALTO)
    position = models.PositiveSmallIntegerField()
    when = models.CharField(max_length=10, choices=[(m, m) for m in CARD_MOMENTS + SHARED_MOMENTS])
    # The card's number when the line was written, and a hash of what was printed on it.
    card = models.PositiveSmallIntegerField(null=True, blank=True)
    printed = models.CharField(max_length=64, blank=True)
    text = models.TextField()
    marks = models.JSONField(default=list, blank=True)
    audio = models.FileField(
        upload_to="lesson_voices/", validators=[recording_extension, validate_recording]
    )
    duration = models.FloatField()
    starts = models.JSONField()
    mouth = models.JSONField()

    class Meta:
        ordering = ["position"]

    def __str__(self) -> str:
        return self.text[:60]

    def clean(self) -> None:
        super().clean()
        problem = timing_problem(self.text, self.starts, self.duration, self.mouth)
        if problem:
            raise ValidationError(f"The recording can't be used: {problem}.")


class LearningIndexPage(ServedByReact, Page):
    """
    Index page for learning content - courses, paths, tutorials.
    """

    def react_path(self) -> str:
        return "/courses"

    template = "blog/learning_index_page.html"

    intro = RichTextField(blank=True)
    featured_courses_title = models.CharField(max_length=100, default="Featured Courses")

    content_panels = Page.content_panels + [
        FieldPanel("intro"),
        FieldPanel("featured_courses_title"),
    ]

    # Only allow one learning index page
    max_count = 1

    def get_context(self, request):
        context = super().get_context(request)

        # Get featured courses
        context["featured_courses"] = (
            CoursePage.objects.live()
            .public()
            .filter(featured=True)
            .order_by("-first_published_at")[:6]
        )

        # Get all courses grouped by skill level
        context["skill_levels"] = SkillLevel.objects.all()

        return context


COURSE_CODE_LENGTH = 20


class CoursePage(ServedByReact, Page):
    """
    Individual course page with SEO optimization and structured content.
    Complements the existing Course Django model.
    """

    def react_path(self) -> str:
        return f"/courses/{self.slug}"

    template = "blog/course_page.html"

    # Course metadata
    course_code = models.CharField(
        max_length=COURSE_CODE_LENGTH,
        help_text="Unique identifier for this course (e.g., PY101)",
    )
    instructor = models.ForeignKey(
        User, on_delete=models.SET_NULL, null=True, blank=True, related_name="wagtail_courses"
    )
    skill_level = models.ForeignKey(SkillLevel, on_delete=models.SET_NULL, null=True, blank=True)

    # Course content
    short_description = models.CharField(
        max_length=300, help_text="Brief course description for listings"
    )
    detailed_description = RichTextField(help_text="Comprehensive course description")
    welcome = models.JSONField(
        default=list,
        blank=True,
        help_text="Welcome screens, written in the course's course.json",
    )

    # Course structure
    prerequisites = RichTextField(
        blank=True, help_text="What students should know before taking this course"
    )
    learning_objectives = ParentalManyToManyField(
        LearningObjective, blank=True, help_text="What students will learn"
    )

    # Course details
    estimated_duration = models.CharField(
        max_length=50, blank=True, help_text="e.g., '6 weeks', '20 hours'"
    )
    difficulty_level = models.CharField(
        max_length=20,
        choices=[
            ("beginner", "Beginner"),
            ("intermediate", "Intermediate"),
            ("advanced", "Advanced"),
        ],
        default="beginner",
    )

    # Visual content
    course_image = models.ForeignKey(
        "wagtailimages.Image",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="Main course image for SEO and display",
    )

    # Course features and highlights
    features = StreamField(
        [
            (
                "feature",
                blocks.StructBlock(
                    [
                        ("icon", blocks.CharBlock(max_length=50, help_text="Icon class")),
                        ("title", blocks.CharBlock(max_length=100)),
                        ("description", blocks.TextBlock()),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Pricing and enrollment
    price = models.DecimalField(
        max_digits=10,
        decimal_places=2,
        null=True,
        blank=True,
        help_text="Course price (leave blank for free)",
    )
    is_free = models.BooleanField(
        default=False,
        help_text="Free courses are open to everyone; their tutor answers from hints, never AI.",
    )
    enrollment_limit = models.PositiveIntegerField(
        null=True, blank=True, help_text="Maximum number of students (leave blank for unlimited)"
    )

    # Course status and visibility
    featured = models.BooleanField(
        default=False, help_text="Show on homepage and featured listings"
    )

    # Tags and categories (reuse from blog)
    categories = ParentalManyToManyField("blog.BlogCategory", blank=True)
    tags = ClusterTaggableManager(through=CoursePageTag, blank=True)

    search_fields = Page.search_fields + [
        index.SearchField("short_description"),
        index.SearchField("detailed_description"),
        index.SearchField("course_code"),
        index.SearchField("tags"),
    ]

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("course_code"),
                FieldPanel("instructor"),
                FieldPanel("skill_level"),
                FieldPanel("difficulty_level"),
            ],
            heading="Course Information",
        ),
        FieldPanel("short_description"),
        FieldPanel("detailed_description"),
        FieldPanel("welcome", read_only=True),
        FieldPanel("prerequisites"),
        FieldPanel("learning_objectives", widget=forms.CheckboxSelectMultiple),
        MultiFieldPanel(
            [
                FieldPanel("estimated_duration"),
                FieldPanel("price"),
                FieldPanel("is_free"),
                FieldPanel("enrollment_limit"),
            ],
            heading="Course Details",
        ),
        FieldPanel("course_image"),
        InlinePanel("chapters", heading="Chapters", label="Chapter"),
        FieldPanel("features"),
        MultiFieldPanel(
            [
                FieldPanel("categories", widget=forms.CheckboxSelectMultiple),
                FieldPanel("tags"),
                FieldPanel("featured"),
            ],
            heading="Classification",
        ),
    ]

    promote_panels = Page.promote_panels + [
        FieldPanel("course_image"),
    ]

    base_form_class = CoursePageForm

    # Parent page rules
    parent_page_types = ["blog.LearningIndexPage"]
    subpage_types = ["blog.LessonPage", "blog.ExercisePage", "blog.StepBasedExercisePage"]

    class Meta:
        indexes = [
            # Featured courses (homepage, course listings)
            models.Index(fields=["featured"], name="course_page_featured_idx"),
            # Filter by difficulty and free status (course search)
            models.Index(fields=["difficulty_level", "is_free"], name="course_page_diff_free_idx"),
            # Featured + difficulty combination (filtered listings)
            models.Index(fields=["featured", "difficulty_level"], name="course_page_feat_diff_idx"),
        ]
        constraints = [
            # Drafts may wait for their code, several at a time; a live course can't.
            models.UniqueConstraint(
                fields=["course_code"],
                condition=~models.Q(course_code=""),
                name="course_page_code_unique",
                violation_error_code="unique",
                violation_error_message="Another course already uses this code.",
            ),
        ]

    @property
    def tutor_is_free(self) -> bool:
        """Whether the tutor treats this course as free: ticked free and no price.

        Courses made before the default changed keep is_free=True; a price means
        it is paid, so those never lose the AI for trial users and subscribers.
        """
        return self.is_free and not self.price

    def get_context(self, request):
        context = super().get_context(request)

        # Add course lessons
        context["lessons"] = self.get_children().live().public().order_by("path")

        # Add related courses
        context["related_courses"] = (
            CoursePage.objects.live()
            .public()
            .exclude(id=self.id)
            .filter(skill_level=self.skill_level)
            .order_by("-first_published_at")[:3]
        )

        return context

    def save(self, *args, **kwargs):
        # Auto-generate search description from short description if not provided
        # Note: Using Wagtail's built-in search_description field
        if not self.search_description and self.short_description:  # type: ignore[has-type]
            self.search_description = self.short_description[:300]

        # Wagtail's copy saves a new course under the original's code, which must
        # be unique, so a new page moves to the next free one ("PY101-2"). The
        # page editor's form refuses a taken code before this. A draft saved with
        # no code gets none here: it must still be asked for one.
        if (
            self._state.adding
            and self.course_code
            and self._others_with_code(self.course_code).exists()
        ):
            self.course_code = self._next_free_code()

        super().save(*args, **kwargs)

        if self.alias_of_id:
            # Publishing the original has just replaced this alias's chapters with
            # new rows, which leaves its lessons with none: link them again.
            aliases = LessonPage.objects.child_of(self).filter(alias_of__isnull=False)
            for lesson in aliases:
                original = LessonPage.objects.filter(pk=lesson.alias_of_id).first()
                if original is not None and original.chapter is not None:
                    LessonPage.objects.filter(pk=lesson.pk).update(
                        chapter=chapter_copy_in(self.pk, original.chapter)
                    )

    def _others_with_code(self, code: str) -> models.QuerySet:
        others: models.QuerySet = CoursePage.objects.filter(course_code=code)
        return others.exclude(pk=self.pk) if self.pk else others

    def _next_free_code(self) -> str:
        """This course's code with the first free number after it, cut to fit the column."""
        for number in itertools.count(2):
            ending = f"-{number}"
            code = self.course_code[: COURSE_CODE_LENGTH - len(ending)] + ending
            if not self._others_with_code(code).exists():
                break
        return code

    def save_revision(
        self, *args: Any, clean: bool = True, changed: bool = True, **kwargs: Any
    ) -> Revision:
        # Wagtail's copy ends with this call, on the original's latest draft. A
        # new code waiting in that draft is the original's: write the copy's own.
        if not clean and not changed:
            self.course_code = CoursePage.objects.values_list("course_code", flat=True).get(
                pk=self.pk
            )
        return super().save_revision(*args, clean=clean, changed=changed, **kwargs)

    def with_content_json(self, content: dict[str, Any]) -> Page:
        # A revision copied from another course, or the original's content on its
        # way to an alias, names a code this page can't have: keep its own.
        page = super().with_content_json(self._without_foreign_skill_ids(content))
        if (
            page.course_code
            and page.course_code != self.course_code
            and self._others_with_code(page.course_code).exists()
        ):
            page.course_code = self.course_code
        return page

    def _without_foreign_skill_ids(self, content: dict[str, Any]) -> dict[str, Any]:
        """The content with no id on a skill whose row is in another course.

        Wagtail gives a copied revision the ids of the copy's own chapters, but
        not of the skills inside them. Publishing it would take the original's
        skills away; without an id each is saved as a new row.
        """
        chapters = content.get("chapters") or []
        ids = [skill["pk"] for chapter in chapters for skill in chapter.get("skills") or []]
        foreign = set(
            CourseSkill.objects.filter(pk__in=[pk for pk in ids if pk])
            .exclude(chapter__page=self.pk)
            .values_list("pk", flat=True)
        )
        if not foreign:
            return content
        return {
            **content,
            "chapters": [
                {
                    **chapter,
                    "skills": [
                        {**skill, "pk": None} if skill["pk"] in foreign else skill
                        for skill in chapter.get("skills") or []
                    ],
                }
                for chapter in chapters
            ],
        }


class CourseChapter(Orderable, ClusterableModel):
    """An ordered group of lessons in a course, with the skills it teaches."""

    page = ParentalKey("blog.CoursePage", on_delete=models.CASCADE, related_name="chapters")
    title = models.CharField(max_length=120)
    short_title = models.CharField(
        max_length=20,
        blank=True,
        help_text='A word or two for the phone app, like "Text". Empty uses the title.',
    )
    description = models.TextField(blank=True)
    end_video = models.ForeignKey(
        LessonVideo,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="A film offered once the learner has finished the chapter's quiz.",
    )

    panels = [
        FieldPanel("title"),
        FieldPanel("short_title"),
        FieldPanel("description"),
        FieldPanel("end_video"),
        InlinePanel("skills", label="Skill"),
    ]

    def __str__(self) -> str:
        return self.title


class CourseSkill(Orderable):
    """A skill a chapter teaches; cards tag it by slug."""

    chapter = ParentalKey(CourseChapter, on_delete=models.CASCADE, related_name="skills")
    slug = models.SlugField(max_length=60)
    name = models.CharField(max_length=80)
    description = models.CharField(max_length=200, blank=True)

    panels = [
        FieldPanel("slug"),
        FieldPanel("name"),
        FieldPanel("description"),
    ]

    def __str__(self) -> str:
        return self.name


@register_snippet
class PracticeFilm(models.Model):
    """A film the phone app may show under "Watch and answer".

    The film must stop for a question; its answers come from the film's own `asks`.
    """

    video = models.OneToOneField(LessonVideo, on_delete=models.CASCADE, related_name="+")
    chapter = models.ForeignKey(
        CourseChapter,
        on_delete=models.CASCADE,
        related_name="practice_films",
        help_text="The subject it belongs to.",
    )
    lesson = models.ForeignKey(
        "blog.LessonPage",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="The lesson it repeats. Empty for a puzzle anyone can do.",
    )
    position = models.PositiveIntegerField(default=0, help_text="Lower comes first.")
    in_use = models.BooleanField(default=True, help_text="Untick to take it out of practice.")

    panels = [
        FieldPanel("video"),
        FieldPanel("chapter"),
        FieldPanel("lesson"),
        FieldPanel("position"),
        FieldPanel("in_use"),
    ]

    class Meta:
        ordering = ["position", "pk"]

    def __str__(self) -> str:
        return str(self.video)

    def clean(self) -> None:
        super().clean()
        problems = {}
        # An empty form gets here too, and reading a missing video would raise.
        if self.video_id is not None and film_question(self.video) is None:
            problems["video"] = (
                "This video does not stop for a question with two or more answers, one of "
                "them right."
            )
        if self.lesson is not None and self.chapter_id is not None:
            if not self.lesson.is_child_of(self.chapter.page):
                problems["lesson"] = "Pick a lesson of the chapter's own course."
        if problems:
            raise ValidationError(problems)


@register_snippet
class PracticeSession(models.Model):
    """Three quick jobs with the tutors, for the phone app's practice at any time.

    `manage.py load_session` makes it and refills its script; in Wagtail it can only be
    moved, switched on or off, or deleted. Its recordings and pictures are under MEDIA_ROOT,
    open to anyone who has the address.
    """

    slug = models.SlugField(unique=True, help_text="Its folder in content/practice/.")
    title = models.CharField(max_length=60)
    # As the player reads it (frontend/src/practice/script.ts), with files by their names.
    script = models.JSONField(default=dict, blank=True, editable=False)
    position = models.PositiveIntegerField(default=0, help_text="Lower is played first.")
    in_use = models.BooleanField(
        default=False, help_text="Play it through in the app before you switch it on."
    )

    panels = [
        FieldPanel("title", read_only=True),
        FieldPanel("slug", read_only=True),
        FieldPanel("position"),
        FieldPanel("in_use"),
    ]

    class Meta:
        ordering = ["position", "pk"]

    def __str__(self) -> str:
        return f"{self.title}{'' if self.in_use else ' (not in use)'}"

    def clean(self) -> None:
        super().clean()
        if not self.script:
            raise ValidationError("A session is made by manage.py load_session, not here.")


def _puzzle_json(value: Any) -> Any:
    """A puzzle field as JSON: blocks and steps hold it as text. None if it isn't JSON."""
    if isinstance(value, str):
        try:
            return json.loads(value)
        except ValueError:
            return None
    return value


def puzzle_problems(
    card_type: str, fields: Mapping[str, Any], *, needs_template: bool = True
) -> list[str]:
    """Why the React app would refuse to show a puzzle; empty when it would show it.

    The same rules as the parsers in frontend/src/components/puzzle/parse.ts:
    change both together, and add an example to puzzle-examples.json beside it, which
    the tests of both sides and of the course importer check. `card_type` is a lesson puzzle block's name; an exercise
    page and a fill-in-the-blank step are "fill_blank_code". `fields` holds
    `template`, `solutions` and, by type, `choices` or `distractors`.
    `needs_template=False` lets an empty template pass.
    """
    # Not at the top of the file: course_import.files imports this module.
    from apps.blog.course_import.files import (
        JS_WHITESPACE,
        PLACEHOLDER_KINDS,
        app_list,
        app_text,
        lookalike_pieces,
        placeholder_numbers,
        stray_placeholders,
    )

    kind = PLACEHOLDER_KINDS[card_type]
    solutions = _puzzle_json(fields.get("solutions"))
    if not isinstance(solutions, dict):
        return [f'Solutions must be a JSON object keyed by {kind} number, such as {{"1": "..."}}.']
    template = fields.get("template") or ""
    numbers = placeholder_numbers(card_type, template)
    if not numbers:
        if not needs_template and not template.strip():
            return []
        return [f"The template has no {{{{{kind}_1}}}} style placeholder."]

    is_choice = card_type == "multiple_choice_code"
    choices = _puzzle_json(fields.get("choices")) if is_choice else None
    if is_choice and not isinstance(choices, dict):
        return [
            'Choices must be a JSON object keyed by CHOICE number, such as {"1": ["...", "..."]}.'
        ]

    problems = [
        f"{stray} in the template is not one of its {kind} placeholders."
        for stray in stray_placeholders(card_type, template)
    ]
    for number in numbers:
        name = f"{kind}_{number}"
        answer = solutions.get(number)
        pieces = app_list(answer) if card_type == "tap_build_code" else [app_text(answer)]
        if answer is None or not any(piece.strip(JS_WHITESPACE) for piece in pieces):
            problem = f"{name} has no answer in solutions."
            # {{BLANK_01}} looks up "01", so an answer under "1" is never found.
            near = [key for key in solutions if key != number and _same_number(key, number)]
            if number not in solutions and near:
                problem += (
                    f' Its key must be "{number}", exactly as in the template, not "{near[0]}".'
                )
            problems.append(problem)
        elif not all(piece.strip(JS_WHITESPACE) for piece in pieces):
            problems.append(f"{name} has an empty piece in solutions.")
        elif choices is not None:
            options = app_list(choices.get(number))
            if pieces[0] not in options:
                problems.append(f"{name}'s answer is not one of its choices.")
            elif not all(option.strip(JS_WHITESPACE) for option in options):
                problems.append(f"{name} has an empty option in choices.")
    distractors = _puzzle_json(fields.get("distractors"))
    if card_type == "tap_build_code":
        if isinstance(distractors, list) and not all(
            piece.strip(JS_WHITESPACE) for piece in app_list(distractors)
        ):
            problems.append("Distractors has an empty piece.")
    problems.extend(
        f"The pieces {pair} look the same to the learner."
        for pair in lookalike_pieces(card_type, numbers, solutions, choices, distractors)
    )
    return problems


def _same_number(key: str, number: str) -> bool:
    return key.strip().lstrip("0") == number.lstrip("0")


def lesson_puzzle_problems(content: Any) -> list[str]:
    """`puzzle_problems` of every puzzle card in a lesson's content."""
    return [
        f"Card {number} ({block.block_type}): {problem}"
        for number, block in enumerate(content, start=1)
        if block.block_type in ("fill_blank_code", "multiple_choice_code", "tap_build_code")
        for problem in puzzle_problems(block.block_type, block.value)
    ]


def step_puzzle_problems(steps: Any) -> list[str]:
    """`puzzle_problems` of every fill-in-the-blank step."""
    return [
        f"Step {number} ({block.value.get('title')}): {problem}"
        for number, block in enumerate(steps, start=1)
        # Quiz steps keep their questions in solutions; code steps have none.
        if block.value.get("exercise_type") == "fill_blank"
        for problem in puzzle_problems("fill_blank_code", block.value)
    ]


class LessonPageForm(WagtailAdminPageForm):
    """Every published lesson ends with a quiz a learner can pass; a draft may wait.

    Its puzzles must be ones the React app can show (`puzzle_problems`).

    The step player lets a learner past a quiz it can't show, so a quiz whose
    correct answer is not one of its options would not be a gate.
    """

    FINAL_QUIZ_ERROR = FINAL_QUIZ_ERROR

    def __init__(self, *args: Any, **kwargs: Any) -> None:
        super().__init__(*args, **kwargs)
        course = self._course()
        if "chapter" in self.fields and course is not None:
            self.fields["chapter"].queryset = CourseChapter.objects.filter(page_id=course.pk)

    def _course(self) -> CoursePage | None:
        parent = self.instance.get_parent() if self.instance.pk else self.parent_page
        specific = parent.specific if parent is not None else None
        return specific if isinstance(specific, CoursePage) else None

    def clean(self) -> dict[str, Any]:
        cleaned_data: dict[str, Any] = super().clean()
        content = cleaned_data.get("content")
        # Without content the field has already failed its own validation.
        if self.is_deferred_validation or not content:
            return cleaned_data

        chapter = cleaned_data.get("chapter")
        course = self._course()
        allowed: set[str] | None = None
        if chapter is not None and course is not None:
            if chapter.page_id != course.pk:
                self.add_error("chapter", "Pick a chapter of this lesson's own course.")
            else:
                allowed = allowed_skills(chapter)
        if course is not None:
            slot = LessonSlot(
                cleaned_data.get("title") or "This lesson",
                cleaned_data.get("lesson_number") or 0,
                chapter.pk if chapter is not None else None,
                bool(cleaned_data.get("is_chapter_quiz")),
            )
            chapter_order = list(course.chapters.values_list("pk", flat=True))
            others = course_lesson_slots(course, self.instance.pk)
            # Only what this lesson introduces; older problems don't block it.
            existing = set(order_problems(others, chapter_order))
            for problem in order_problems([*others, slot], chapter_order):
                if problem not in existing:
                    self.add_error(None, problem)
        recap = cleaned_data.get("recap_video")
        # Only a choice that is not live yet is refused, also one saved in an unchecked draft.
        # With a question changed later, the film just stays away.
        published = LessonPage.objects.filter(pk=self.instance.pk, live=True)
        if recap is not None and not published.filter(recap_video=recap).exists():
            why = recap_problem(recap, content[-1].block_type, content[-1].value)
            if why is not None:
                self.add_error("recap_video", f"This video {why}.")
        problems = content_problems(content, allowed)
        problems.extend(lesson_puzzle_problems(content))
        if problems:
            self.add_error(
                "content",
                StreamBlockValidationError(
                    non_block_errors=ErrorList([ValidationError(problem) for problem in problems])
                ),
            )
        return cleaned_data


class LessonPage(ServedByReact, Page):
    """
    Individual lesson page with interactive content and exercises.
    Complements the existing Lesson Django model.
    """

    def react_path(self) -> str:
        return f"/courses/{self.get_parent().slug}/lessons/{self.slug}"

    def _own_chapter(self, chapter: CourseChapter | None) -> CourseChapter | None:
        """This chapter if it is in the lesson's course, else the course's copy of it."""
        parent = self.get_parent()
        if chapter is None or parent is None or chapter.page_id == parent.pk:
            return chapter
        return chapter_copy_in(parent.pk, chapter)

    def save(self, *args: Any, **kwargs: Any) -> None:
        # Wagtail copies a course one page at a time, so a copied lesson still
        # points at the original course's chapter.
        if self._state.adding:
            self.chapter = self._own_chapter(self.chapter)
        super().save(*args, **kwargs)

    def with_content_json(self, content: dict[str, Any]) -> Page:
        # So does a copied revision. One whose chapter has no copy here any more
        # (renamed since, say) keeps the lesson's present chapter.
        page = super().with_content_json(content)
        if page.chapter is not None:
            page.chapter = self._own_chapter(page.chapter) or self._own_chapter(self.chapter)
        return page

    template = "blog/lesson_page.html"

    # Lesson metadata
    lesson_number = models.PositiveIntegerField(help_text="Order within the course")
    chapter = models.ForeignKey(
        "blog.CourseChapter",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="lessons",
        help_text=(
            "Lessons in a chapter must be numbered one after another, with the chapter quiz "
            "last. A chapter added to the course shows here once the course is saved."
        ),
    )
    is_chapter_quiz = models.BooleanField(
        default=False, help_text="This lesson is the last one of its chapter and quizzes it"
    )
    estimated_duration = models.CharField(
        max_length=50, blank=True, help_text="e.g., '30 minutes', '1 hour'"
    )

    # Lesson content
    intro = RichTextField(help_text="Brief introduction to the lesson")
    intro_video = models.ForeignKey(
        LessonVideo,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="A short film played before the lesson's first card. Learners can skip it.",
    )
    recap_video = models.ForeignKey(
        LessonVideo,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="A short film that stops to ask the lesson's last question. It plays only "
        "while the last card is that question, word for word.",
    )
    voice = models.ForeignKey(
        LessonVoice,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="+",
        help_text="What the talking tutor says in this lesson, recorded.",
    )

    content = StreamField(
        [
            ("text", blocks.RichTextBlock()),
            ("heading", blocks.CharBlock(form_classname="title")),
            (
                "code_example",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock(required=False)),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("sql", "SQL"),
                                    ("bash", "Bash"),
                                ]
                            ),
                        ),
                        ("code", blocks.TextBlock()),
                        ("explanation", blocks.RichTextBlock(required=False)),
                    ]
                ),
            ),
            (
                "interactive_exercise",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock()),
                        ("instructions", blocks.RichTextBlock()),
                        ("starter_code", blocks.TextBlock(required=False)),
                        ("solution", blocks.TextBlock(required=False)),
                        ("hints", blocks.ListBlock(blocks.TextBlock(), required=False)),
                    ]
                ),
            ),
            (
                "video",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock(required=False)),
                        ("video_url", blocks.URLBlock()),
                        ("description", blocks.RichTextBlock(required=False)),
                    ]
                ),
            ),
            (
                "callout",
                blocks.StructBlock(
                    [
                        (
                            "type",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("info", "Info"),
                                    ("warning", "Warning"),
                                    ("tip", "Tip"),
                                    ("danger", "Danger"),
                                ]
                            ),
                        ),
                        ("title", blocks.CharBlock(required=False)),
                        ("text", blocks.RichTextBlock()),
                    ]
                ),
            ),
            (
                "quiz",
                blocks.StructBlock(
                    [
                        ("question", blocks.CharBlock()),
                        ("options", blocks.ListBlock(blocks.CharBlock())),
                        (
                            "correct_answer",
                            blocks.IntegerBlock(help_text="Index of correct option (0-based)"),
                        ),
                        ("explanation", blocks.RichTextBlock(required=False)),
                        (
                            "skill",
                            blocks.CharBlock(
                                required=False,
                                max_length=60,
                                help_text="The skill this card tests: a skill slug from this lesson's chapter or an earlier one",
                            ),
                        ),
                    ]
                ),
            ),
            (
                "runnable_code_example",
                blocks.StructBlock(
                    [
                        (
                            "title",
                            blocks.CharBlock(
                                required=False, help_text="Optional title for the code example"
                            ),
                        ),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("java", "Java"),
                                    ("cpp", "C++"),
                                ],
                                default="python",
                            ),
                        ),
                        ("code", blocks.TextBlock(help_text="Code to display")),
                        (
                            "mock_output",
                            blocks.TextBlock(
                                required=False,
                                help_text="Expected output. If filled in, learners are shown this text and the code is not run. If empty, Python code is really run; other languages get no button.",
                            ),
                        ),
                        (
                            "ai_explanation",
                            blocks.TextBlock(
                                required=False,
                                help_text="Your explanation of the code, shown to learners on request",
                            ),
                        ),
                    ],
                    icon="code",
                    help_text="Code example with a button that shows its output",
                ),
            ),
            (
                "fill_blank_code",
                blocks.StructBlock(
                    [
                        (
                            "title",
                            blocks.CharBlock(
                                required=False, help_text="Optional title for the exercise"
                            ),
                        ),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("java", "Java"),
                                    ("cpp", "C++"),
                                ],
                                default="python",
                            ),
                        ),
                        (
                            "template",
                            blocks.TextBlock(
                                help_text="Code template with {{BLANK_1}}, {{BLANK_2}} etc. placeholders"
                            ),
                        ),
                        (
                            "solutions",
                            blocks.TextBlock(
                                help_text='JSON object with solutions: {"1": "answer1", "2": "answer2"}'
                            ),
                        ),
                        (
                            "alternative_solutions",
                            blocks.TextBlock(
                                required=False,
                                help_text='JSON object with alternative answers: {"1": ["alt1", "alt2"]}',
                            ),
                        ),
                        (
                            "ai_hints",
                            blocks.TextBlock(
                                required=False,
                                help_text='JSON object with hints: {"1": "hint for blank 1"}',
                            ),
                        ),
                        (
                            "expected_output",
                            blocks.TextBlock(
                                required=False,
                                help_text="What the finished code prints. If filled in, learners see it under the code as 'It should print'. Nothing is run.",
                            ),
                        ),
                        (
                            "skill",
                            blocks.CharBlock(
                                required=False,
                                max_length=60,
                                help_text="The skill this card tests: a skill slug from this lesson's chapter or an earlier one",
                            ),
                        ),
                    ],
                    icon="form",
                    help_text="Fill-in-the-blank coding exercise",
                ),
            ),
            (
                "multiple_choice_code",
                blocks.StructBlock(
                    [
                        (
                            "title",
                            blocks.CharBlock(
                                required=False, help_text="Optional title for the exercise"
                            ),
                        ),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("java", "Java"),
                                    ("cpp", "C++"),
                                ],
                                default="python",
                            ),
                        ),
                        (
                            "template",
                            blocks.TextBlock(
                                help_text="Code template with {{CHOICE_1}}, {{CHOICE_2}} etc. placeholders"
                            ),
                        ),
                        (
                            "choices",
                            blocks.TextBlock(
                                help_text='JSON object with choices: {"1": ["option1", "option2"], "2": ["optionA", "optionB"]}'
                            ),
                        ),
                        (
                            "solutions",
                            blocks.TextBlock(
                                help_text='JSON object with correct answers: {"1": "option1", "2": "optionA"}'
                            ),
                        ),
                        (
                            "ai_explanations",
                            blocks.TextBlock(
                                required=False,
                                help_text='JSON object with explanations: {"1": "explanation for choice 1"}',
                            ),
                        ),
                        (
                            "expected_output",
                            blocks.TextBlock(
                                required=False,
                                help_text="What the finished code prints. If filled in, learners see it under the code as 'It should print'. Nothing is run.",
                            ),
                        ),
                        (
                            "skill",
                            blocks.CharBlock(
                                required=False,
                                max_length=60,
                                help_text="The skill this card tests: a skill slug from this lesson's chapter or an earlier one",
                            ),
                        ),
                    ],
                    icon="list-ol",
                    help_text="Multiple choice coding exercise: learners tap one of the choices into each gap",
                ),
            ),
            (
                "tap_build_code",
                blocks.StructBlock(
                    [
                        (
                            "title",
                            blocks.CharBlock(
                                required=False, help_text="Optional title for the exercise"
                            ),
                        ),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("java", "Java"),
                                    ("cpp", "C++"),
                                ],
                                default="python",
                            ),
                        ),
                        (
                            "template",
                            blocks.TextBlock(
                                help_text="Code with {{SLOT_1}}, {{SLOT_2}} where the learner builds code from tokens"
                            ),
                        ),
                        (
                            "solutions",
                            blocks.TextBlock(
                                help_text='JSON: {"1": ["i", " in ", "range(3)"]}. Tokens are exact text, spaces included'
                            ),
                        ),
                        (
                            "distractors",
                            blocks.TextBlock(
                                required=False,
                                help_text='JSON array of extra tokens: [" of ", "range(2)"]',
                            ),
                        ),
                        (
                            "explanation",
                            blocks.TextBlock(
                                required=False, help_text="Shown after a correct answer"
                            ),
                        ),
                        (
                            "expected_output",
                            blocks.TextBlock(
                                required=False,
                                help_text="What the finished code prints. If filled in, learners see it under the code as 'It should print'. Nothing is run.",
                            ),
                        ),
                        (
                            "skill",
                            blocks.CharBlock(
                                required=False,
                                max_length=60,
                                help_text="The skill this card tests: a skill slug from this lesson's chapter or an earlier one",
                            ),
                        ),
                    ],
                    icon="code",
                    help_text="Tap-to-build puzzle: learners tap tokens in order to fill each slot",
                ),
            ),
            (
                "concept_card",
                blocks.StructBlock(
                    [
                        ("lesson", ConceptLessonChooserBlock()),
                        (
                            "title",
                            blocks.CharBlock(
                                required=False,
                                help_text="Card title; the lesson's own title if left empty",
                            ),
                        ),
                        (
                            "intro",
                            blocks.TextBlock(
                                required=False, help_text="One line shown above the explainer"
                            ),
                        ),
                    ],
                    icon="media",
                    help_text="An animated explainer built with Visualize, played as its own card. No points.",
                ),
            ),
        ],
        use_json_field=True,
    )

    # Learning objectives for this specific lesson
    lesson_objectives = StreamField(
        [
            ("objective", blocks.CharBlock()),
        ],
        blank=True,
        use_json_field=True,
    )

    # Prerequisites for this lesson
    lesson_prerequisites = RichTextField(
        blank=True, help_text="What students should know before this lesson"
    )

    # Additional resources
    resources = StreamField(
        [
            (
                "resource",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock()),
                        ("url", blocks.URLBlock()),
                        ("description", blocks.TextBlock(required=False)),
                        (
                            "type",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("documentation", "Documentation"),
                                    ("tutorial", "Tutorial"),
                                    ("video", "Video"),
                                    ("article", "Article"),
                                    ("tool", "Tool/Software"),
                                ]
                            ),
                        ),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    search_fields = Page.search_fields + [
        index.SearchField("intro"),
        index.SearchField("content"),
        index.SearchField("lesson_objectives"),
    ]

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("lesson_number"),
                FieldPanel("chapter"),
                FieldPanel("is_chapter_quiz"),
                FieldPanel("estimated_duration"),
            ],
            heading="Lesson Information",
        ),
        FieldPanel("intro"),
        FieldPanel("intro_video"),
        FieldPanel("recap_video"),
        FieldPanel("voice"),
        FieldPanel("lesson_objectives"),
        FieldPanel("lesson_prerequisites"),
        FieldPanel("content"),
        FieldPanel("resources"),
    ]

    base_form_class = LessonPageForm

    # Parent page rules
    parent_page_types = ["blog.CoursePage"]
    subpage_types = ["blog.ExercisePage"]

    class Meta:
        ordering = ["lesson_number"]

    def get_context(self, request):
        context = super().get_context(request)

        # Add navigation to previous/next lessons
        course = self.get_parent().specific
        lessons = course.get_children().live().public().order_by("lessonpage__lesson_number")

        lesson_list = list(lessons)
        current_index = next(
            (i for i, lesson in enumerate(lesson_list) if lesson.id == self.id), None
        )

        if current_index is not None:
            if current_index > 0:
                context["previous_lesson"] = lesson_list[current_index - 1]
            if current_index < len(lesson_list) - 1:
                context["next_lesson"] = lesson_list[current_index + 1]

        context["course"] = course
        context["lesson_exercises"] = self.get_children().live().public()

        return context


class ExercisePageForm(WagtailAdminPageForm):
    """A fill-in-the-blank exercise needs a template before it is published.

    `ExercisePage.clean()` checks a template against its solutions, but lets a page
    without one save: a sample page that a seed command writes has none.
    """

    def clean(self) -> dict[str, Any]:
        cleaned_data: dict[str, Any] = super().clean()
        if (
            not self.is_deferred_validation
            and cleaned_data.get("exercise_type") == "fill_blank"
            and not (cleaned_data.get("template_code") or "").strip()
        ):
            self.add_error(
                "template_code",
                "A fill-in-the-blank exercise needs a template with {{BLANK_1}} style placeholders.",
            )
        return cleaned_data


class ExercisePage(ServedByReact, ExerciseSlugPage):
    """
    Interactive coding exercise page with validation and hints.
    Enhanced for headless CMS with fill-in-blank templates and progressive hints.
    """

    def react_path(self) -> str:
        return f"/exercises/{self.slug}"

    template = "blog/exercise_page.html"

    # Exercise metadata
    sequence_number = models.PositiveIntegerField(
        default=0, help_text="Order within parent (course or lesson). 0 means no specific order."
    )

    exercise_type = models.CharField(
        max_length=50,
        choices=[
            ("coding", "Coding Exercise"),
            ("multiple_choice", "Multiple Choice"),
            ("fill_blank", "Fill in the Blanks"),
            ("project", "Project Exercise"),
            ("quiz", "Quiz"),
        ],
        default="coding",
    )

    difficulty = models.CharField(
        max_length=20,
        choices=[
            ("easy", "Easy"),
            ("medium", "Medium"),
            ("hard", "Hard"),
        ],
        default="medium",
    )

    points = models.PositiveIntegerField(
        default=10, help_text="Points awarded for completing this exercise"
    )

    # Layout configuration
    layout_type = models.CharField(
        max_length=20,
        choices=[
            ("standard", "Standard Layout"),
            ("fullscreen", "Fullscreen Editor"),
            ("split", "Split View"),
            ("step_by_step", "Step by Step"),
        ],
        default="standard",
        help_text="Choose how the exercise should be displayed",
    )

    show_sidebar = models.BooleanField(default=True, help_text="Show instructions sidebar")

    code_editor_height = models.CharField(
        max_length=20, default="400px", help_text="Height of the code editor (e.g., 400px, 60vh)"
    )

    # Exercise content
    description = RichTextField(help_text="Clear explanation of what the student needs to do")

    # For coding exercises
    starter_code = models.TextField(blank=True, help_text="Initial code provided to students")

    solution_code = models.TextField(
        blank=True, help_text="Complete solution (hidden from students)"
    )

    # Fill-in-blank template system
    template_code = models.TextField(
        blank=True,
        help_text="Code template with {{BLANK_N}} placeholders for fill-in-blank exercises",
    )

    solutions = models.JSONField(
        default=dict,
        blank=True,
        help_text='{"1": "answer1", "2": "answer2"} - Solutions for each blank',
    )

    alternative_solutions = models.JSONField(
        default=dict,
        blank=True,
        help_text='{"1": ["answer1", "alt1"], "2": ["answer2", "alt2"]} - Alternative correct answers',
    )

    # Progressive hints system
    progressive_hints = models.JSONField(
        default=list,
        blank=True,
        help_text="""[
            {"level": 1, "type": "conceptual", "title": "Think About It", 
             "content": "Hint text", "triggerTime": 30, "triggerAttempts": 0}
        ] - Time and attempt-based hints""",
    )

    programming_language = models.CharField(
        max_length=50,
        choices=[
            ("python", "Python"),
            ("javascript", "JavaScript"),
            ("html", "HTML"),
            ("css", "CSS"),
            ("sql", "SQL"),
        ],
        default="python",
    )

    # Test cases and validation
    test_cases = StreamField(
        [
            (
                "test_case",
                blocks.StructBlock(
                    [
                        ("input", blocks.TextBlock(help_text="Input for the test")),
                        ("expected_output", blocks.TextBlock(help_text="Expected output")),
                        (
                            "description",
                            blocks.CharBlock(help_text="Description of what this tests"),
                        ),
                        (
                            "is_hidden",
                            blocks.BooleanBlock(
                                default=False, help_text="Hide from students (for final validation)"
                            ),
                        ),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Hints and guidance
    hints = StreamField(
        [
            (
                "hint",
                blocks.StructBlock(
                    [
                        ("hint_text", blocks.RichTextBlock()),
                        (
                            "reveal_after_attempts",
                            blocks.IntegerBlock(
                                default=3, help_text="Show hint after this many attempts"
                            ),
                        ),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # For non-coding exercises
    question_data = models.JSONField(
        blank=True, null=True, help_text="Structured data for quizzes, multiple choice, etc."
    )

    # Exercise content blocks
    exercise_content = StreamField(
        [
            (
                "instruction",
                blocks.RichTextBlock(help_text="Detailed instructions for the exercise"),
            ),
            (
                "code_example",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock(required=False)),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                ]
                            ),
                        ),
                        ("code", blocks.TextBlock()),
                        ("explanation", blocks.RichTextBlock(required=False)),
                    ]
                ),
            ),
            (
                "hint_block",
                blocks.StructBlock(
                    [
                        (
                            "hint_type",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("general", "General Hint"),
                                    ("syntax", "Syntax Hint"),
                                    ("logic", "Logic Hint"),
                                ]
                            ),
                        ),
                        ("content", blocks.RichTextBlock()),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Nothing enforces these two, so neither the editor nor the API shows them.
    time_limit = models.PositiveIntegerField(
        null=True, blank=True, help_text="Time limit in minutes (leave blank for no limit)"
    )

    max_attempts = models.PositiveIntegerField(
        null=True, blank=True, help_text="Maximum attempts allowed (leave blank for unlimited)"
    )

    search_fields = Page.search_fields + [
        index.SearchField("description"),
        index.SearchField("exercise_type"),
        index.SearchField("programming_language"),
    ]

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("sequence_number"),
                FieldPanel("exercise_type"),
                FieldPanel("difficulty"),
                FieldPanel("points"),
                FieldPanel("programming_language"),
            ],
            heading="Exercise Information",
        ),
        MultiFieldPanel(
            [
                FieldPanel("layout_type"),
                FieldPanel("show_sidebar"),
                FieldPanel("code_editor_height"),
            ],
            heading="Layout Configuration",
        ),
        FieldPanel("description"),
        MultiFieldPanel(
            [
                FieldPanel("starter_code"),
                FieldPanel("solution_code"),
                FieldPanel("template_code"),
                FieldPanel("solutions"),
                FieldPanel("alternative_solutions"),
            ],
            heading="Code Content",
        ),
        FieldPanel("exercise_content"),
        FieldPanel("test_cases"),
        FieldPanel("hints"),
        FieldPanel("progressive_hints"),
        MultiFieldPanel(
            [
                FieldPanel("question_data"),
            ],
            heading="Non-Coding Exercise Data",
        ),
    ]

    base_form_class = ExercisePageForm

    # Parent page rules
    parent_page_types = ["blog.LessonPage", "blog.CoursePage"]

    class Meta:
        indexes = [
            # Exercise type + difficulty (exercise listings)
            models.Index(
                fields=["exercise_type", "difficulty"], name="exercise_page_type_diff_idx"
            ),
            # Programming language + difficulty (language-specific search)
            models.Index(
                fields=["programming_language", "difficulty"], name="exercise_page_lang_diff_idx"
            ),
            # Sequence number for ordering within lessons
            models.Index(fields=["sequence_number"], name="exercise_page_seq_idx"),
        ]

    def clean(self):
        super().clean()

        # Validate that coding exercises have required fields
        if self.exercise_type == "coding":
            if not self.programming_language:
                raise ValidationError("Programming language is required for coding exercises")
            if not self.starter_code and not self.solution_code:
                raise ValidationError(
                    "Either starter code or solution code is required for coding exercises"
                )
        # The only type whose template and solutions the React page reads.
        if self.exercise_type == "fill_blank":
            problems = puzzle_problems(
                "fill_blank_code",
                {"template": self.template_code, "solutions": self.solutions},
                needs_template=False,
            )
            if problems:
                raise ValidationError(problems)


class StepBasedExercisePageForm(WagtailAdminPageForm):
    """A published fill-in-the-blank step must be one the React app can show; a draft may wait."""

    def clean(self) -> dict[str, Any]:
        cleaned_data: dict[str, Any] = super().clean()
        steps = cleaned_data.get("exercise_steps")
        # Without steps the field has already failed its own validation.
        if self.is_deferred_validation or not steps:
            return cleaned_data
        problems = step_puzzle_problems(steps)
        if problems:
            self.add_error(
                "exercise_steps",
                StreamBlockValidationError(
                    non_block_errors=ErrorList([ValidationError(problem) for problem in problems])
                ),
            )
        return cleaned_data


class StepBasedExercisePage(ServedByReact, ExerciseSlugPage):
    """
    Multi-step exercise page for progressive learning experiences.
    Each step can be a different exercise type with its own validation.
    """

    def react_path(self) -> str:
        return f"/step-exercises/{self.slug}"

    template = "blog/step_based_exercise_page.html"

    # Overall exercise configuration
    sequence_number = models.PositiveIntegerField(
        default=0, help_text="Order within parent (course or lesson). 0 means no specific order."
    )

    require_sequential = models.BooleanField(default=True, help_text="Must complete steps in order")

    total_points = models.PositiveIntegerField(
        default=100, help_text="Total points for completing all steps"
    )

    difficulty = models.CharField(
        max_length=20,
        choices=[
            ("easy", "Easy"),
            ("medium", "Medium"),
            ("hard", "Hard"),
        ],
        default="medium",
    )

    estimated_time = models.PositiveIntegerField(
        default=30, help_text="Estimated time to complete in minutes"
    )

    # Exercise steps
    exercise_steps = StreamField(
        [
            (
                "exercise_step",
                blocks.StructBlock(
                    [
                        ("step_number", blocks.IntegerBlock(help_text="Step order number")),
                        ("title", blocks.CharBlock(help_text="Step title")),
                        (
                            "description",
                            blocks.RichTextBlock(help_text="Step instructions and context"),
                        ),
                        (
                            "exercise_type",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("code", "Code Editor"),
                                    ("fill_blank", "Fill in the Blanks"),
                                    ("multiple_choice", "Multiple Choice"),
                                    ("quiz", "Quiz"),
                                ]
                            ),
                        ),
                        (
                            "template",
                            blocks.TextBlock(
                                required=False,
                                help_text="Code template with {{BLANK_N}} for fill-in-blank",
                            ),
                        ),
                        (
                            "solutions",
                            blocks.TextBlock(
                                required=False,
                                help_text='JSON solutions: {"1": "answer1", "2": "answer2"}',
                            ),
                        ),
                        (
                            "alternative_solutions",
                            blocks.TextBlock(
                                required=False,
                                help_text=(
                                    "Fill in the blanks only. Other answers to accept, as JSON lists keyed by blank: "
                                    '{"1": ["\'Ada\'"]}. Answers must otherwise match exactly.'
                                ),
                            ),
                        ),
                        (
                            "points",
                            blocks.IntegerBlock(default=10, help_text="Points for this step"),
                        ),
                        (
                            "success_message",
                            blocks.TextBlock(
                                default="Great job! You've completed this step.",
                                help_text="Message shown on step completion",
                            ),
                        ),
                        (
                            "hint",
                            blocks.TextBlock(
                                required=False, help_text="Optional hint for this step"
                            ),
                        ),
                        (
                            "progressive_hints",
                            blocks.TextBlock(
                                required=False,
                                help_text='JSON array of progressive hints: [{"level": 1, "type": "conceptual", "title": "...", "content": "...", "triggerTime": 30, "triggerAttempts": 0}]',
                            ),
                        ),
                    ]
                ),
            ),
        ],
        use_json_field=True,
    )

    # Overall hints and guidance
    general_hints = StreamField(
        [
            (
                "hint",
                blocks.StructBlock(
                    [
                        ("hint_text", blocks.RichTextBlock()),
                        (
                            "show_after_step",
                            blocks.IntegerBlock(
                                default=1, help_text="Show this hint after completing step N"
                            ),
                        ),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Completion configuration
    completion_message = RichTextField(
        default="Congratulations! You've completed all steps.",
        help_text="Message shown when all steps are completed",
    )

    show_completion_certificate = models.BooleanField(
        default=False, help_text="Show a completion certificate"
    )

    search_fields = Page.search_fields + [
        index.SearchField("exercise_steps"),
    ]

    content_panels = Page.content_panels + [
        MultiFieldPanel(
            [
                FieldPanel("sequence_number"),
                FieldPanel("difficulty"),
                FieldPanel("total_points"),
                FieldPanel("estimated_time"),
                FieldPanel("require_sequential"),
            ],
            heading="Exercise Configuration",
        ),
        FieldPanel("exercise_steps"),
        FieldPanel("general_hints"),
        MultiFieldPanel(
            [
                FieldPanel("completion_message"),
                FieldPanel("show_completion_certificate"),
            ],
            heading="Completion Settings",
        ),
    ]

    base_form_class = StepBasedExercisePageForm

    # Parent page rules
    parent_page_types = ["blog.LessonPage", "blog.CoursePage"]

    class Meta:
        indexes = [
            # Difficulty filtering (exercise search)
            models.Index(fields=["difficulty"], name="step_exercise_page_diff_idx"),
            # Sequence number for ordering within parent
            models.Index(fields=["sequence_number"], name="step_exercise_page_seq_idx"),
        ]


class CodePlaygroundPage(Page):
    """
    Interactive code playground page for experimenting with different programming languages.
    """

    template = "blog/code_playground_page.html"

    # Playground configuration
    description = RichTextField(
        blank=True, help_text="Description of the playground and its features"
    )

    # Default content and examples
    default_code = models.TextField(
        blank=True, help_text="Default code to show when the playground loads"
    )

    programming_language = models.CharField(
        max_length=50,
        choices=[
            ("python", "Python"),
            ("javascript", "JavaScript"),
            ("html", "HTML"),
            ("css", "CSS"),
            ("sql", "SQL"),
        ],
        default="python",
        help_text="Default programming language for the playground",
    )

    # Features configuration
    features = StreamField(
        [
            (
                "feature",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock(max_length=100)),
                        ("description", blocks.TextBlock()),
                        ("icon", blocks.CharBlock(max_length=50, help_text="Icon class")),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Code examples
    code_examples = StreamField(
        [
            (
                "example",
                blocks.StructBlock(
                    [
                        ("title", blocks.CharBlock(max_length=200)),
                        ("description", blocks.TextBlock()),
                        (
                            "language",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("python", "Python"),
                                    ("javascript", "JavaScript"),
                                    ("html", "HTML"),
                                    ("css", "CSS"),
                                    ("sql", "SQL"),
                                ]
                            ),
                        ),
                        ("code", blocks.TextBlock()),
                        (
                            "category",
                            blocks.ChoiceBlock(
                                choices=[
                                    ("basic", "Basic"),
                                    ("intermediate", "Intermediate"),
                                    ("advanced", "Advanced"),
                                ],
                                default="basic",
                            ),
                        ),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Keyboard shortcuts info
    shortcuts = StreamField(
        [
            (
                "shortcut",
                blocks.StructBlock(
                    [
                        ("keys", blocks.CharBlock(max_length=50, help_text="e.g., Ctrl+S")),
                        ("description", blocks.CharBlock(max_length=100)),
                    ]
                ),
            ),
        ],
        blank=True,
        use_json_field=True,
    )

    # Enable features flags
    enable_file_operations = models.BooleanField(
        default=True, help_text="Allow save/load functionality"
    )
    enable_auto_save = models.BooleanField(
        default=True, help_text="Enable automatic saving of code"
    )
    enable_multiple_languages = models.BooleanField(
        default=True, help_text="Allow switching between programming languages"
    )

    search_fields = Page.search_fields + [
        index.SearchField("description"),
        index.SearchField("code_examples"),
        index.SearchField("programming_language"),
    ]

    content_panels = Page.content_panels + [
        FieldPanel("description"),
        MultiFieldPanel(
            [
                FieldPanel("programming_language"),
                FieldPanel("default_code"),
            ],
            heading="Default Configuration",
        ),
        FieldPanel("features"),
        FieldPanel("code_examples"),
        FieldPanel("shortcuts"),
        MultiFieldPanel(
            [
                FieldPanel("enable_file_operations"),
                FieldPanel("enable_auto_save"),
                FieldPanel("enable_multiple_languages"),
            ],
            heading="Feature Settings",
        ),
    ]

    # Parent page rules
    parent_page_types = ["blog.HomePage", "blog.LearningIndexPage"]

    # Only allow one playground page
    max_count = 1

    def get_context(self, request):
        context = super().get_context(request)

        # Set default values if not configured
        if not self.default_code:
            context[
                "initial_code"
            ] = '''# Welcome to Learning Studio Playground!
# Write your Python code here and click Run to execute it.

def greet(name):
    """A simple greeting function"""
    return f"Hello, {name}! Welcome to Python programming!"

# Try it out
message = greet("Programmer")
print(message)

# You can also do calculations
result = 42 * 2
print(f"The answer to everything times 2 is: {result}")
'''
        else:
            context["initial_code"] = self.default_code

        # Add default features if not configured
        if not self.features:
            context["default_features"] = [
                {
                    "title": "Real-time Code Execution",
                    "description": "Run your code instantly and see results",
                    "icon": "play-circle",
                },
                {
                    "title": "Syntax Highlighting",
                    "description": "Beautiful code highlighting for better readability",
                    "icon": "code",
                },
                {
                    "title": "Auto-save Functionality",
                    "description": "Your code is automatically saved as you type",
                    "icon": "save",
                },
                {
                    "title": "Multiple Languages",
                    "description": "Support for Python, JavaScript, HTML, CSS, and more",
                    "icon": "layers",
                },
            ]

        # Add default shortcuts if not configured
        if not self.shortcuts:
            context["default_shortcuts"] = [
                {"keys": "Ctrl+S", "description": "Save code"},
                {"keys": "Ctrl+Enter", "description": "Run code"},
                {"keys": "Tab", "description": "Indent"},
                {"keys": "Shift+Tab", "description": "Unindent"},
            ]

        return context


# ============================================================================
# WAGTAIL COURSE ENROLLMENT MODEL
# ============================================================================


def course_lessons(course: Page) -> PageQuerySet:
    """The lessons that count towards progress in a course: live, and open to everyone."""
    return LessonPage.objects.live().public().child_of(course)


class WagtailCourseEnrollment(models.Model):
    """
    User enrollment in Wagtail courses.
    """

    user = models.ForeignKey(
        "users.User", on_delete=models.CASCADE, related_name="wagtail_enrollments"
    )
    course = models.ForeignKey(CoursePage, on_delete=models.CASCADE, related_name="enrollments")

    # Enrollment status
    enrolled_at = models.DateTimeField(auto_now_add=True)
    completed = models.BooleanField(default=False)
    completed_at = models.DateTimeField(null=True, blank=True)
    welcomed = models.BooleanField(default=False)  # has left the course's welcome

    # Progress tracking
    progress_percentage = models.PositiveIntegerField(
        default=0, validators=[MaxValueValidator(100)]
    )
    last_accessed_lesson = models.ForeignKey(
        LessonPage,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="last_accessed_by",
    )
    last_activity = models.DateTimeField(auto_now=True)

    # Completion tracking
    total_time_spent = models.PositiveIntegerField(default=0, help_text="Total time in minutes")

    class Meta:
        unique_together = ["user", "course"]
        ordering = ["-enrolled_at"]
        verbose_name = "Wagtail Course Enrollment"
        verbose_name_plural = "Wagtail Course Enrollments"
        indexes = [
            # Composite indexes for common query patterns
            models.Index(fields=["user", "-enrolled_at"], name="wgtl_enroll_user_date_idx"),
            models.Index(fields=["user", "completed"], name="wgtl_enroll_user_comp_idx"),
            models.Index(fields=["course", "-enrolled_at"], name="wgtl_enroll_course_date_idx"),
            models.Index(fields=["user", "-last_activity"], name="wgtl_enroll_user_act_idx"),
        ]

    def __str__(self):
        return f"{self.user.username} enrolled in {self.course.title}"

    def update_progress(self) -> tuple[int, int]:
        """Set progress_percentage to the share of the course's live lessons finished.

        Returns the number of lessons finished and the number in the course.
        """
        lessons = course_lessons(self.course)
        total = lessons.count()
        done = WagtailLessonProgress.objects.filter(user=self.user, lesson__in=lessons).count()
        self.progress_percentage = done * 100 // total if total else 0
        self.save(update_fields=["progress_percentage", "last_activity"])
        return done, total


class WagtailLessonProgress(models.Model):
    """A learner finished a Wagtail lesson: they reached the end of its step player.

    Kept apart from WagtailCourseEnrollment so that unenrolling keeps it.
    """

    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="wagtail_lesson_progress",
    )
    lesson = models.ForeignKey(
        LessonPage,
        on_delete=models.CASCADE,
        related_name="progress_records",
    )
    completed_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "lesson"], name="wgtl_lesson_progress_unique"),
        ]
        verbose_name = "Wagtail lesson progress"
        verbose_name_plural = "Wagtail lesson progress"

    def __str__(self) -> str:
        return f"{self.user} finished {self.lesson}"


class WagtailLessonPosition(models.Model):
    """The card of a lesson's step player a learner last reached, so they can resume there.

    ``card_key`` is the StreamField block id of the card's first block; the
    step player finds the card by it, so a lesson whose cards were reordered
    still resumes at the right one. ``card_index`` is the fallback for cards
    with no id. Finishing the lesson deletes the row.
    """

    MAX_CARD_INDEX = 999

    user = models.ForeignKey(
        "users.User",
        on_delete=models.CASCADE,
        related_name="wagtail_lesson_positions",
    )
    lesson = models.ForeignKey(
        LessonPage,
        on_delete=models.CASCADE,
        related_name="positions",
    )
    card_index = models.PositiveSmallIntegerField()
    card_key = models.CharField(max_length=64, blank=True, default="")
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["user", "lesson"], name="wgtl_lesson_position_unique"),
        ]

    def __str__(self) -> str:
        return f"{self.user} at card {self.card_index} of {self.lesson}"


class CourseImportRecord(models.Model):
    """What the course importer last saved for one page.

    The hash and revision let a later import notice a page that was edited in
    Wagtail since; ``chapter_keys`` (course page only) keeps chapter ids stable.
    """

    page = models.OneToOneField(Page, on_delete=models.CASCADE, related_name="import_record")
    source = models.CharField(max_length=255)
    source_hash = models.CharField(max_length=64)
    revision = models.ForeignKey(
        "wagtailcore.Revision", on_delete=models.SET_NULL, null=True, related_name="+"
    )
    chapter_keys = models.JSONField(default=dict)
    imported_at = models.DateTimeField(auto_now=True)

    def __str__(self) -> str:
        return f"{self.source} -> page {self.page_id}"

    def edited_since_import(self) -> bool:
        """True when the page has a newer revision than the one the import saved."""
        return bool(self.page.latest_revision_id != self.revision_id)


logger = logging.getLogger(__name__)
