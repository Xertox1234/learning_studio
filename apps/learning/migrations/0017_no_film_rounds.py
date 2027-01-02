"""Practice no longer uses the course's films. Their rounds can't be played any more."""

from django.db import migrations, models


def delete_film_rounds(apps, schema_editor):
    apps.get_model("learning", "PracticeRound").objects.filter(activity="film").delete()


class Migration(migrations.Migration):

    dependencies = [
        ("learning", "0016_round_session"),
    ]

    operations = [
        migrations.RunPython(delete_film_rounds, migrations.RunPython.noop),
        migrations.RemoveField(model_name="practiceround", name="film"),
        migrations.AlterField(
            model_name="practiceround",
            name="activity",
            field=models.CharField(
                choices=[("puzzles", "Puzzles"), ("session", "Session")], max_length=10
            ),
        ),
    ]
