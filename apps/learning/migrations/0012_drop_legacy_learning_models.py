"""
Drop the 2025 learning models: courses, lessons, exercises, submissions, learning
paths and the community tables. Courses, lessons and exercises are Wagtail pages
in apps.blog; nothing has read these tables since the React app moved to them.

Their rows go too (owner, 2026-12-13). Back up a database that has rows in these
tables before migrating if you want to keep them. Only PuzzleHintUse,
TutorExchange and LessonScore stay in this app.

Written by hand: the autodetector removed CourseReview.course before the
unique_together that names it, which fails. Every model here is dropped whole,
so each is deleted after the models that point at it; LearningPath.courses goes
first because its through model points back at LearningPath.
"""

from django.db import migrations


class Migration(migrations.Migration):

    dependencies = [
        ("learning", "0011_tutorexchange_scripted"),
    ]

    operations = [
        migrations.DeleteModel(name="CodeExecutionSession"),
        migrations.DeleteModel(name="CodeReview"),
        migrations.DeleteModel(name="CourseEnrollment"),
        migrations.DeleteModel(name="CourseReview"),
        migrations.DeleteModel(name="DiscussionReply"),
        migrations.DeleteModel(name="HintUsage"),
        migrations.DeleteModel(name="LearningBuddy"),
        migrations.DeleteModel(name="LearningSession"),
        migrations.DeleteModel(name="Notification"),
        migrations.DeleteModel(name="ReviewAssignment"),
        migrations.DeleteModel(name="StudentProgress"),
        migrations.DeleteModel(name="StudyGroupMembership"),
        migrations.DeleteModel(name="StudyGroupPost"),
        migrations.DeleteModel(name="StudySession"),
        migrations.DeleteModel(name="TestCaseResult"),
        migrations.DeleteModel(name="UserInteraction"),
        migrations.DeleteModel(name="UserProgress"),
        migrations.DeleteModel(name="Discussion"),
        migrations.DeleteModel(name="ExerciseHint"),
        migrations.DeleteModel(name="PeerReview"),
        migrations.DeleteModel(name="StudyGroup"),
        migrations.DeleteModel(name="Submission"),
        migrations.DeleteModel(name="TestCase"),
        migrations.DeleteModel(name="Exercise"),
        migrations.DeleteModel(name="ExerciseType"),
        migrations.DeleteModel(name="Lesson"),
        migrations.DeleteModel(name="ProgrammingLanguage"),
        migrations.RemoveField(model_name="learningpath", name="courses"),
        migrations.DeleteModel(name="LearningPathCourse"),
        migrations.DeleteModel(name="LearningPath"),
        migrations.DeleteModel(name="Course"),
        migrations.DeleteModel(name="Category"),
    ]
