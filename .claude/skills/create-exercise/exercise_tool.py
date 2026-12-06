#!/usr/bin/env python
"""Check an exercise spec, and create the Wagtail page from it.

Run from the repository root with the project's Python:

    .venv/bin/python .claude/skills/create-exercise/exercise_tool.py check spec.json
    .venv/bin/python .claude/skills/create-exercise/exercise_tool.py create spec.json [--draft]

`check` reads only the spec file. `create` runs the same checks, then writes
one page to the database the Django settings point at (development by
default) and publishes it unless --draft is given. It never changes or
deletes an existing page.

The rules below follow what the React pages do with the data, which is
stricter than the model help text. SKILL.md, next to this file, explains each.
"""
from __future__ import annotations

import argparse
import ast
import json
import os
import re
import sys
from typing import Any

BLANK_RE = re.compile(r'\{\{BLANK_(\d+)\}\}')
SLUG_RE = re.compile(r'^[a-z0-9]+(?:-[a-z0-9]+)*$')
# A solution that is one quoted string. Answers must match exactly, so the
# other quote style is marked wrong unless it is listed as an alternative.
QUOTED_RE = re.compile(r'''^(["']).*\1$''')
DIFFICULTIES = ('easy', 'medium', 'hard')
STEP_TYPES = ('code', 'fill_blank', 'multiple_choice', 'quiz')
LANGUAGES = ('python', 'javascript', 'html', 'css', 'sql')


class Report:
    """Collects problems (block creation) and notes (worth a second look)."""

    def __init__(self) -> None:
        self.errors: list[str] = []
        self.notes: list[str] = []

    def error(self, where: str, message: str) -> None:
        self.errors.append(f'{where}: {message}')

    def note(self, where: str, message: str) -> None:
        self.notes.append(f'{where}: {message}')


def is_int(value: Any) -> bool:
    return isinstance(value, int) and not isinstance(value, bool)


def check_text(report: Report, where: str, spec: dict[str, Any], key: str) -> None:
    value = spec.get(key)
    if not isinstance(value, str) or not value.strip():
        report.error(where, f'"{key}" must be a non-empty string')


def lists_other_quotes(answer: str, alternatives: Any, key: str) -> bool:
    """Whether the alternatives already accept the answer in the other quote style."""
    other = '"' if answer[0] == "'" else "'"
    listed = alternatives.get(key) if isinstance(alternatives, dict) else None
    return isinstance(listed, list) and other + answer[1:-1] + other in listed


def check_fill_blank(
    report: Report,
    where: str,
    template: Any,
    solutions: Any,
    alternatives: Any,
    language: str,
) -> None:
    """A template, its solutions and its alternative answers must agree."""
    errors_before = len(report.errors)
    if not isinstance(template, str) or not template.strip():
        report.error(where, 'a fill-in-the-blank needs a non-empty template')
        return
    found = [int(number) for number in BLANK_RE.findall(template)]
    if not found:
        report.error(where, 'the template has no {{BLANK_1}} style placeholder')
        return
    blanks = sorted(set(found))
    if blanks != list(range(1, len(blanks) + 1)):
        report.error(where, f'blanks must be numbered 1..n without gaps, found {blanks}')
    if len(found) != len(blanks):
        report.note(where, 'a blank number appears more than once; each box is checked on its own')

    if not isinstance(solutions, dict):
        report.error(where, '"solutions" must be an object keyed by blank number')
        return
    wanted = {str(number) for number in blanks}
    if set(solutions) != wanted:
        report.error(
            where,
            f'solution keys {sorted(solutions)} do not match the blanks {sorted(wanted)}',
        )
    for key, answer in solutions.items():
        if not isinstance(answer, str) or not answer.strip():
            report.error(where, f'solution {key} must be a non-empty string (write "10", not 10)')
        elif answer != answer.strip():
            report.error(where, f'solution {key} has spaces around it; the learner\'s answer is trimmed')
        elif QUOTED_RE.match(answer) and not lists_other_quotes(answer, alternatives, key):
            report.note(
                where,
                f'solution {key} is {answer}: answers must match exactly, so add the other '
                'quote style to alternative_solutions if it should pass too',
            )

    if alternatives is not None:
        if not isinstance(alternatives, dict):
            report.error(where, '"alternative_solutions" must be an object of lists')
        else:
            for key, answers in alternatives.items():
                if key not in wanted:
                    report.error(where, f'alternative_solutions has key {key}, which is not a blank')
                if not isinstance(answers, list) or not all(
                    isinstance(answer, str) and answer.strip() for answer in answers
                ):
                    report.error(where, f'alternative_solutions {key} must be a list of non-empty strings')

    if language == 'python' and len(report.errors) == errors_before:
        completed = BLANK_RE.sub(lambda match: solutions.get(match.group(1), ''), template)
        try:
            ast.parse(completed)
        except SyntaxError as exc:
            report.error(where, f'with the solutions filled in, the code is not valid Python: {exc}')


def check_hints(report: Report, where: str, hints: Any) -> None:
    """Hints as ProgressiveHintPanel.jsx reads them."""
    if hints is None:
        return
    if not isinstance(hints, list):
        report.error(where, '"progressive_hints" must be a list')
        return
    for position, hint in enumerate(hints, start=1):
        here = f'{where} hint {position}'
        if not isinstance(hint, dict):
            report.error(here, 'must be an object')
            continue
        if hint.get('level') != position:
            report.error(here, f'"level" must be {position}: levels count up from 1 in order')
        for key in ('title', 'content'):
            check_text(report, here, hint, key)
        if not is_int(hint.get('triggerTime')) or hint['triggerTime'] < 1:
            report.error(here, '"triggerTime" must be a whole number of seconds, 1 or more')
        if not is_int(hint.get('triggerAttempts')) or hint['triggerAttempts'] < 1:
            report.error(
                here,
                '"triggerAttempts" must be 1 or more: 0 shows the first hint as soon as the page loads',
            )
    for earlier, later in zip(hints, hints[1:]):
        if (
            isinstance(earlier, dict) and isinstance(later, dict)
            and is_int(earlier.get('triggerTime')) and is_int(later.get('triggerTime'))
            and later['triggerTime'] < earlier['triggerTime']
        ):
            report.note(where, 'hint trigger times do not increase from one level to the next')


def check_quiz(report: Report, where: str, quiz: Any) -> None:
    """Quiz data as MultipleChoiceQuiz.jsx reads it."""
    questions = quiz.get('questions') if isinstance(quiz, dict) else None
    if not isinstance(questions, list) or not questions:
        report.error(where, '"quiz" must be an object with a non-empty "questions" list')
        return
    seen: set[Any] = set()
    for position, question in enumerate(questions, start=1):
        here = f'{where} question {position}'
        if not isinstance(question, dict):
            report.error(here, 'must be an object')
            continue
        identifier = question.get('id')
        if not isinstance(identifier, (int, str)) or isinstance(identifier, bool) or identifier in seen:
            report.error(here, '"id" must be present and different for every question')
        seen.add(identifier)
        check_text(report, here, question, 'question')
        options = question.get('options')
        if not isinstance(options, list) or len(options) < 2 or not all(
            isinstance(option, str) and option.strip() for option in options
        ):
            report.error(here, '"options" must be a list of two or more non-empty strings')
            continue
        correct = question.get('correct')
        if not is_int(correct) or not 0 <= correct < len(options):
            report.error(here, '"correct" must be the position of the right option, counting from 0')
        if not question.get('explanation'):
            report.note(here, 'no "explanation": a learner who answers wrongly is shown nothing')


def check_common(report: Report, spec: dict[str, Any]) -> None:
    for key in ('title', 'parent_slug'):
        check_text(report, 'spec', spec, key)
    slug = spec.get('slug')
    if not isinstance(slug, str) or not SLUG_RE.match(slug):
        report.error('spec', '"slug" must be lower-case letters, digits and single hyphens')
    if spec.get('difficulty', 'medium') not in DIFFICULTIES:
        report.error('spec', f'"difficulty" must be one of {DIFFICULTIES}')


def check_exercise(report: Report, spec: dict[str, Any]) -> None:
    """A single ExercisePage. Only fill_blank reaches the learner intact."""
    exercise_type = spec.get('exercise_type', 'fill_blank')
    if exercise_type != 'fill_blank':
        report.error(
            'spec',
            f'exercise_type "{exercise_type}": the React page fully supports only fill_blank '
            'on an ExercisePage. Use page_type "step_exercise" for code and quiz content.',
        )
        return
    language = spec.get('programming_language', 'python')
    if language not in LANGUAGES:
        report.error('spec', f'"programming_language" must be one of {LANGUAGES}')
    check_text(report, 'spec', spec, 'description')
    check_fill_blank(
        report, 'spec', spec.get('template_code'), spec.get('solutions'),
        spec.get('alternative_solutions'), language,
    )
    check_hints(report, 'spec', spec.get('progressive_hints'))
    if not spec.get('progressive_hints'):
        report.note('spec', 'no progressive_hints: a stuck learner gets no help')
    if not is_int(spec.get('points', 10)) or spec.get('points', 10) < 0:
        report.error('spec', '"points" must be a whole number, 0 or more')


def check_step_exercise(report: Report, spec: dict[str, Any]) -> None:
    """A StepBasedExercisePage. Steps are numbered in the order given."""
    steps = spec.get('steps')
    if not isinstance(steps, list) or not steps:
        report.error('spec', '"steps" must be a non-empty list')
        return
    for position, step in enumerate(steps, start=1):
        here = f'step {position}'
        if not isinstance(step, dict):
            report.error(here, 'must be an object')
            continue
        check_text(report, here, step, 'title')
        check_text(report, here, step, 'description')
        step_type = step.get('exercise_type')
        if step_type not in STEP_TYPES:
            report.error(here, f'"exercise_type" must be one of {STEP_TYPES}')
            continue
        if not is_int(step.get('points', 10)) or step.get('points', 10) < 0:
            report.error(here, '"points" must be a whole number, 0 or more')
        if 'alternative_solutions' in step and step_type != 'fill_blank':
            report.error(here, 'only a fill_blank step takes "alternative_solutions"')
        if step.get('progressive_hints'):
            check_hints(report, here, step['progressive_hints'])
        if step_type == 'fill_blank':
            check_fill_blank(
                report, here, step.get('template'), step.get('solutions'),
                step.get('alternative_solutions'), 'python',
            )
        elif step_type in ('multiple_choice', 'quiz'):
            check_quiz(report, here, step.get('quiz'))
        elif 'solutions' in step or 'quiz' in step:
            report.error(here, 'a "code" step takes an optional "template" (starter code) only')
    total = spec.get('total_points')
    step_sum = sum(step.get('points', 10) for step in steps if isinstance(step, dict) and is_int(step.get('points', 10)))
    if is_int(total) and total != step_sum:
        report.note('spec', f'total_points is {total} but the steps add up to {step_sum}')


def check_spec(spec: Any) -> Report:
    report = Report()
    if not isinstance(spec, dict):
        report.error('spec', 'the file must hold one JSON object')
        return report
    check_common(report, spec)
    page_type = spec.get('page_type')
    if page_type == 'exercise':
        check_exercise(report, spec)
    elif page_type == 'step_exercise':
        check_step_exercise(report, spec)
    else:
        report.error('spec', '"page_type" must be "exercise" or "step_exercise"')
    return report


def step_blocks(spec: dict[str, Any]) -> list[tuple[str, dict[str, Any]]]:
    """The spec's steps in the shape the exercise_steps StreamField stores."""
    blocks = []
    for number, step in enumerate(spec['steps'], start=1):
        stored = step.get('quiz') if step['exercise_type'] in ('multiple_choice', 'quiz') else step.get('solutions')
        blocks.append(('exercise_step', {
            'step_number': number,
            'title': step['title'],
            'description': step['description'],
            'exercise_type': step['exercise_type'],
            'template': step.get('template', ''),
            # The step API parses this text as JSON; a quiz is stored here too.
            'solutions': json.dumps(stored) if stored else '',
            'alternative_solutions': (
                json.dumps(step['alternative_solutions']) if step.get('alternative_solutions') else ''
            ),
            'points': step.get('points', 10),
            'success_message': step.get('success_message', "Great job! You've completed this step."),
            'hint': step.get('hint', ''),
            # JSON text, like solutions.
            'progressive_hints': (
                json.dumps(step['progressive_hints']) if step.get('progressive_hints') else ''
            ),
        }))
    return blocks


def create_page(spec: dict[str, Any], publish: bool) -> int:
    """Create the page. Returns a process exit code."""
    root = os.getcwd()
    if not os.path.isfile(os.path.join(root, 'manage.py')):
        print('Run this from the repository root (manage.py was not found here).', file=sys.stderr)
        return 2
    sys.path.insert(0, root)
    os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'learning_community.settings.development')

    import django
    django.setup()
    from django.db import connection, transaction
    from apps.blog.models import CoursePage, ExercisePage, LessonPage, StepBasedExercisePage

    is_steps = spec['page_type'] == 'step_exercise'
    slug = spec['slug']
    # The API finds an exercise by slug alone, so a second page with the same
    # slug anywhere in the tree breaks both.
    if ExercisePage.objects.filter(slug=slug).exists() or StepBasedExercisePage.objects.filter(slug=slug).exists():
        print(f'An exercise with the slug "{slug}" already exists. Choose another slug, '
              'or edit the existing page in the Wagtail admin.', file=sys.stderr)
        return 1

    # LessonPage allows only ExercisePage children, so steps go under a course.
    parent_models = (CoursePage,) if is_steps else (CoursePage, LessonPage)
    parents = [page for model in parent_models for page in model.objects.filter(slug=spec['parent_slug'])]
    if len(parents) != 1:
        kinds = 'course' if is_steps else 'course or lesson'
        print(f'Expected one {kinds} with the slug "{spec["parent_slug"]}", found {len(parents)}.', file=sys.stderr)
        for model in parent_models:
            slugs = ', '.join(model.objects.values_list('slug', flat=True)) or '(none)'
            print(f'  {model.__name__} slugs: {slugs}', file=sys.stderr)
        return 1
    parent = parents[0]

    if is_steps:
        page = StepBasedExercisePage(
            title=spec['title'],
            slug=slug,
            difficulty=spec.get('difficulty', 'medium'),
            total_points=spec.get('total_points', sum(step.get('points', 10) for step in spec['steps'])),
            estimated_time=spec.get('estimated_time', 30),
            require_sequential=spec.get('require_sequential', True),
            sequence_number=spec.get('sequence_number', 0),
            exercise_steps=step_blocks(spec),
        )
        if spec.get('completion_message'):
            page.completion_message = spec['completion_message']
        route = f'/step-exercises/{slug}'
    else:
        page = ExercisePage(
            title=spec['title'],
            slug=slug,
            exercise_type='fill_blank',
            difficulty=spec.get('difficulty', 'medium'),
            points=spec.get('points', 10),
            programming_language=spec.get('programming_language', 'python'),
            sequence_number=spec.get('sequence_number', 0),
            description=spec['description'],
            template_code=spec['template_code'],
            solutions=spec['solutions'],
            alternative_solutions=spec.get('alternative_solutions') or {},
            progressive_hints=spec.get('progressive_hints') or [],
            time_limit=spec.get('time_limit'),
            max_attempts=spec.get('max_attempts'),
            code_editor_height=spec.get('code_editor_height', '400px'),
        )
        route = f'/exercises/{slug}'

    if not publish:
        page.live = False
        page.has_unpublished_changes = True
    with transaction.atomic():
        parent.add_child(instance=page)
        revision = page.save_revision()
        if publish:
            revision.publish()

    state = 'published' if publish else 'saved as a draft (not visible until published in the admin)'
    database = connection.settings_dict['NAME']
    print(f'Created "{page.title}" (page id {page.pk}) under "{parent.title}" in database "{database}": {state}.')
    print(f'React page: {route}    Admin: /admin/pages/{page.pk}/edit/')
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    parser.add_argument('action', choices=('check', 'create'))
    parser.add_argument('spec', help='path to the exercise spec (JSON)')
    parser.add_argument('--draft', action='store_true', help='create without publishing')
    args = parser.parse_args()

    try:
        with open(args.spec, encoding='utf-8') as handle:
            spec = json.load(handle)
    except (OSError, json.JSONDecodeError) as exc:
        print(f'Cannot read the spec: {exc}', file=sys.stderr)
        return 2

    report = check_spec(spec)
    for note in report.notes:
        print(f'note   {note}')
    for error in report.errors:
        print(f'ERROR  {error}')
    if report.errors:
        print(f'{len(report.errors)} problem(s). Nothing was created.')
        return 1
    print('The spec passes every check.')
    if args.action == 'check':
        return 0
    return create_page(spec, publish=not args.draft)


if __name__ == '__main__':
    sys.exit(main())
