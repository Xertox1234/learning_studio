from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("blog", "0033_practice_sessions"),
        # Its rounds named the films.
        ("learning", "0017_no_film_rounds"),
    ]

    operations = [
        migrations.DeleteModel(name="PracticeFilm"),
    ]
