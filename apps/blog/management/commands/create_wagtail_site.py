"""
Management command to create initial Wagtail site structure.
Creates HomePage, BlogIndexPage and the blog categories.
"""

from django.core.management.base import BaseCommand
from wagtail.models import Page, Site

from apps.blog.models import BlogCategory, BlogIndexPage, HomePage


class Command(BaseCommand):
    help = "Creates initial Wagtail site structure with HomePage and BlogIndexPage"

    def handle(self, *args, **options):
        self.stdout.write("Setting up Wagtail site structure...")

        # Get the root page
        root_page = Page.objects.get(id=1)

        # Check if a HomePage already exists
        home_pages = HomePage.objects.all()
        if home_pages.exists():
            self.stdout.write(self.style.WARNING("HomePage already exists. Using existing page."))
            home_page = home_pages.first()
        else:
            # A fresh database has Wagtail's placeholder welcome page at slug
            # "home"; it must go or the new HomePage's slug collides with it.
            Page.objects.filter(depth=2, slug="home").exact_type(Page).delete()
            root_page = Page.objects.get(id=1)

            # Create HomePage. The wording is the React landing page's
            # (frontend/src/pages/HomePage.tsx); keep the two in step. These
            # fields show only where the old Wagtail template is served.
            home_page = HomePage(
                title="Learning Studio",
                slug="home",
                hero_title="Learn by doing!",
                # Filled in so the template does not fall back to its own paragraph.
                hero_description=(
                    "<p>Never written a line of code? Start here. Short lessons in Python, "
                    "JavaScript, TypeScript, SQL and HTML have you writing real code from "
                    "your first lesson. Run it, see what it does, and when you get stuck, "
                    "the tutor beside every lesson helps you through.</p>"
                ),
                features_title="Every lesson works the same way.",
            )

            home_page.features = [
                {
                    "type": "feature",
                    "value": {
                        "title": "Read one short card",
                        "description": "One idea at a time, with a working example.",
                        "icon": "bi bi-card-text",
                    },
                },
                {
                    "type": "feature",
                    "value": {
                        "title": "Build the answer",
                        "description": "Drop in the missing pieces, or type them yourself.",
                        "icon": "bi bi-code-square",
                    },
                },
                {
                    "type": "feature",
                    "value": {
                        "title": "Hints before answers",
                        "description": "Each hint gives a little more, so you still get to solve it.",
                        "icon": "bi bi-robot",
                    },
                },
                {
                    "type": "feature",
                    "value": {
                        "title": "Exercises",
                        "description": (
                            "Short challenges on one skill at a time. Fill the gaps, fix the bug "
                            "or write it yourself, and get checked at once."
                        ),
                        "icon": "bi bi-check2-square",
                    },
                },
                {
                    "type": "feature",
                    "value": {
                        "title": "Playground",
                        "description": (
                            "An open editor with nothing to solve. Write anything, run it, "
                            "and see what it prints."
                        ),
                        "icon": "bi bi-terminal",
                    },
                },
            ]

            # No stats: nothing here has been measured, so no numbers are seeded.

            # Add HomePage as child of root
            root_page.add_child(instance=home_page)
            self.stdout.write(self.style.SUCCESS(f"Created HomePage: {home_page.title}"))

        # Update the site to point to our HomePage
        site = Site.objects.filter(is_default_site=True).first()
        if site:
            site.root_page = home_page
            site.site_name = "Learning Studio"
            site.save()
            self.stdout.write(self.style.SUCCESS("Updated default site root page"))
        else:
            # Create a site if it doesn't exist
            Site.objects.create(
                hostname="localhost",
                port=8000,
                site_name="Learning Studio",
                root_page=home_page,
                is_default_site=True,
            )
            self.stdout.write(self.style.SUCCESS("Created default site"))

        # Check if BlogIndexPage exists
        blog_index_pages = BlogIndexPage.objects.all()
        if blog_index_pages.exists():
            self.stdout.write(self.style.WARNING("BlogIndexPage already exists."))
            blog_index_page = blog_index_pages.first()
        else:
            # Create BlogIndexPage
            blog_index_page = BlogIndexPage(
                title="Blog",
                slug="blog",
                intro=(
                    "<p>Articles and tutorials for people learning to code in Python, "
                    "JavaScript, TypeScript, SQL and HTML.</p>"
                ),
            )
            home_page.add_child(instance=blog_index_page)
            self.stdout.write(self.style.SUCCESS(f"Created BlogIndexPage: {blog_index_page.title}"))

        # Create blog categories
        # One category per language taught, and one for everything else.
        categories = [
            {
                "name": "Python",
                "slug": "python",
                "description": "Tutorials and worked examples in Python",
                "color": "#3776ab",
            },
            {
                "name": "JavaScript",
                "slug": "javascript",
                "description": "Tutorials and worked examples in JavaScript",
                "color": "#2a9d8f",
            },
            {
                "name": "TypeScript",
                "slug": "typescript",
                "description": "Tutorials and worked examples in TypeScript",
                "color": "#3178c6",
            },
            {
                "name": "SQL",
                "slug": "sql",
                "description": "Tutorials and worked examples in SQL",
                "color": "#336791",
            },
            {
                "name": "HTML",
                "slug": "html",
                "description": "Tutorials and worked examples in HTML",
                "color": "#2e8b57",
            },
            {
                "name": "Learning to code",
                "slug": "learning-to-code",
                "description": "Advice for people who are new to coding",
                "color": "#4ecdc4",
            },
        ]

        for cat_data in categories:
            category, created = BlogCategory.objects.get_or_create(
                slug=cat_data["slug"],
                defaults={
                    "name": cat_data["name"],
                    "description": cat_data["description"],
                    "color": cat_data["color"],
                },
            )
            if created:
                self.stdout.write(self.style.SUCCESS(f"Created category: {category.name}"))

        # No sample blog post: a new site starts with an empty blog, and the
        # React pages cope with that. Posts are written in the Wagtail admin.

        self.stdout.write(self.style.SUCCESS("Wagtail site structure created successfully!"))
        self.stdout.write(self.style.SUCCESS("Homepage URL: http://localhost:8000/"))
        self.stdout.write(self.style.SUCCESS("Blog URL: http://localhost:8000/blog/"))
        self.stdout.write(self.style.SUCCESS("Admin URL: http://localhost:8000/admin/"))
