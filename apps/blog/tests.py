from django.test import TestCase
from wagtail.models import Site

from apps.blog.models import CodePlaygroundPage


class CodePlaygroundPageTemplateTests(TestCase):
    """The Wagtail playground page's own template, served at the page's address."""

    def test_page_renders_and_links_to_the_playground(self) -> None:
        # Not at the slug "playground": /playground/ is a Django URL that
        # answers before Wagtail and renders a different template.
        home = Site.objects.get(is_default_site=True).root_page
        home.add_child(instance=CodePlaygroundPage(title='Code lab', slug='code-lab'))

        response = self.client.get('/code-lab/')

        self.assertEqual(response.status_code, 200)
        self.assertTemplateUsed(response, 'blog/code_playground_page.html')
        html = response.content.decode()
        self.assertIn('href="/playground/"', html)
        # The page once loaded a React bundle by a file name that changes
        # with every build.
        self.assertNotIn('react/assets/', html)
