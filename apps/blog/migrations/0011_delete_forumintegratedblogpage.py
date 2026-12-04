from django.db import migrations


class Migration(migrations.Migration):
    """Drop the django-machina era ForumIntegratedBlogPage model.

    Migration 0007 originally gave this model a foreign key to machina's
    ``forum.Forum``. That key (and the dependency on the ``forum`` app) was
    removed from 0007 when django-machina was uninstalled, so the migration
    graph no longer needs a package that is not installed.
    """

    dependencies = [
        ('blog', '0010_coursepage_course_page_featured_idx_and_more'),
    ]

    operations = [
        migrations.DeleteModel(
            name='ForumIntegratedBlogPage',
        ),
    ]
