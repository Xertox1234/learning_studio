import django.db.models.deletion
from django.db import migrations, models
from django.db.backends.base.schema import BaseDatabaseSchemaEditor
from django.db.migrations.state import StateApps


def delete_messages_of_deleted_projects(
    apps: StateApps, schema_editor: BaseDatabaseSchemaEditor
) -> None:
    """Rows 0003 kept (emptied) when their project was deleted have nowhere to go."""
    apps.get_model("projects", "ProjectChatMessage").objects.filter(project__isnull=True).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("projects", "0003_projectchatmessage"),
    ]

    operations = [
        # Going back needs no rows restored: the field only becomes nullable again.
        migrations.RunPython(delete_messages_of_deleted_projects, migrations.RunPython.noop),
        migrations.AlterField(
            model_name="projectchatmessage",
            name="project",
            field=models.ForeignKey(
                on_delete=django.db.models.deletion.CASCADE,
                related_name="chat_messages",
                to="projects.project",
            ),
        ),
    ]
