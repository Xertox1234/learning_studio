"""Several drafts may have no course code yet; a code in use is still used once."""

from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ("blog", "0026_remove_blog_embed_block"),
    ]

    operations = [
        migrations.AlterField(
            model_name="coursepage",
            name="course_code",
            field=models.CharField(
                help_text="Unique identifier for this course (e.g., PY101)", max_length=20
            ),
        ),
        migrations.AddConstraint(
            model_name="coursepage",
            constraint=models.UniqueConstraint(
                condition=models.Q(("course_code", ""), _negated=True),
                fields=("course_code",),
                name="course_page_code_unique",
                violation_error_code="unique",
                violation_error_message="Another course already uses this code.",
            ),
        ),
    ]
