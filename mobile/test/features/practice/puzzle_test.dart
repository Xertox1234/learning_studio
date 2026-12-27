import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/models/practice_set.dart';
import 'package:learning_studio_mobile/features/practice/models/puzzle.dart';
import 'package:learning_studio_mobile/features/practice/models/puzzle_answer.dart';

Puzzle _typed(String answer, {List<String> others = const []}) =>
    Puzzle.fromBlock('fill_blank_code', {
      'language': 'html',
      'template': '<p>{{BLANK_1}}',
      'solutions': {'1': answer},
      'alternative_solutions': {'1': others},
    });

Puzzle _tap(List<String> answer, {List<String> others = const []}) =>
    Puzzle.fromBlock('tap_build_code', {
      'template': 'for {{SLOT_1}}:',
      'solutions': {'1': answer},
      'distractors': others,
    });

PuzzlePiece _free(PuzzleAnswer answer, String text) => answer.puzzle.pieces
    .firstWhere((p) => p.text == text && !answer.isPlaced(p));

void _place(PuzzleAnswer answer, List<String> texts) {
  for (final text in texts) {
    answer.place(_free(answer, text));
  }
}

List<String?> _in(PuzzleAnswer answer, String gap) => [
  for (final piece in answer.placed(gap)) piece?.text,
];

void main() {
  group('what can be shown is the same as on the website', () {
    final examples =
        jsonDecode(
              File(
                '../frontend/src/components/puzzle/puzzle-examples.json',
              ).readAsStringSync(),
            )
            as List<dynamic>;
    for (final example in examples.cast<Map<String, dynamic>>()) {
      test(example['name'] as String, () {
        Puzzle read() => Puzzle.fromBlock(
          example['card_type'] as String,
          example['fields'] as Map<String, dynamic>,
        );
        if (example['shown'] as bool) {
          expect(read().gaps, isNotEmpty);
        } else {
          expect(read, throwsA(isA<PuzzleFormatException>()));
        }
      });
    }
  });

  test('an answer written as a list is its items, as on the website', () {
    final puzzle = Puzzle.fromBlock('fill_blank_code', {
      'template': '{{BLANK_1}}',
      'solutions': {
        '1': ['<ol>'],
      },
    });
    final answer = PuzzleAnswer(puzzle)..type('BLANK_1', '<ol>');
    expect(answer.check(), isTrue);
  });

  test('every question of the HTML course can be shown and answered', () {
    final files = Directory(
      '../content/courses/html/pool',
    ).listSync().whereType<File>().where((f) => f.path.endsWith('.json'));
    var count = 0;
    for (final file in files) {
      final pool = jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;
      for (final value
          in (pool['cards'] as List).cast<Map<String, dynamic>>()) {
        count++;
        final card = PracticeCard.fromJson({
          'id': '$count',
          'type': value['type'],
          'value': value,
          'skill': value['skill'],
        });
        expect(card, isNotNull, reason: '$value');
        if (card is! PuzzleCard) continue;
        final answer = PuzzleAnswer(card.puzzle)
          ..hint()
          ..hint()
          ..hint();
        expect(answer.isComplete, isTrue, reason: card.title);
        expect(answer.check(), isTrue, reason: card.title);
      }
    }
    expect(count, greaterThan(50));
  });

  group('typed answers', () {
    test('are trimmed, but capital letters count', () {
      expect(
        (PuzzleAnswer(_typed('name'))..type('BLANK_1', ' name ')).check(),
        isTrue,
      );
      expect(
        (PuzzleAnswer(_typed('name'))..type('BLANK_1', 'Name')).check(),
        isFalse,
      );
    });

    test('can be any accepted one', () {
      final puzzle = _typed('<br>', others: ['<br/>']);
      expect((PuzzleAnswer(puzzle)..type('BLANK_1', '<br/>')).check(), isTrue);
    });

    test('only spaces does not fill a gap', () {
      final answer = PuzzleAnswer(_typed('a'))..type('BLANK_1', '  ');
      expect(answer.isComplete, isFalse);
    });

    test('stay after a wrong check, and can be changed after Try again', () {
      final answer = PuzzleAnswer(_typed('a'))..type('BLANK_1', 'b');
      expect(answer.check(), isFalse);
      answer.type('BLANK_1', 'c');
      expect(answer.typed('BLANK_1'), 'b');
      expect(answer.tryAgain(), 'BLANK_1');
      expect(answer.typed('BLANK_1'), 'b');
      answer.type('BLANK_1', 'a');
      expect(answer.check(), isTrue);
    });
  });

  group('pieces', () {
    test('have to be in order', () {
      final puzzle = _tap(['i', ' in ', 'x'], others: ['y']);
      final wrong = PuzzleAnswer(puzzle);
      _place(wrong, ['i', 'x', ' in ']);
      expect(wrong.check(), isFalse);
      final right = PuzzleAnswer(puzzle);
      _place(right, ['i', ' in ', 'x']);
      expect(right.check(), isTrue);
    });

    test('with the same text can stand in for each other', () {
      final puzzle = _tap(['a', 'b', 'a']);
      final answer = PuzzleAnswer(puzzle);
      final twins = puzzle.pieces.where((p) => p.text == 'a').toList();
      answer.place(twins[1]);
      _place(answer, ['b']);
      answer.place(twins[0]);
      expect(answer.check(), isTrue);
    });

    test('taking one out leaves its place open for the next', () {
      final answer = PuzzleAnswer(_tap(['a', 'b', 'c'], others: ['d']));
      _place(answer, ['a', 'd', 'c']);
      answer.takeOut('SLOT_1', 1);
      expect(_in(answer, 'SLOT_1'), ['a', null, 'c']);
      _place(answer, ['b']);
      expect(answer.check(), isTrue);
    });

    test('only wrong gaps are emptied by Try again', () {
      final answer = PuzzleAnswer(
        Puzzle.fromBlock('multiple_choice_code', {
          'template': '{{CHOICE_1}} {{CHOICE_2}}',
          'choices': {
            '1': ['a', 'b'],
            '2': ['a', 'c'],
          },
          'solutions': {'1': 'a', '2': 'c'},
        }),
      );
      _place(answer, ['a', 'b']);
      expect(answer.check(), isFalse);
      expect(answer.rightGaps, 1);
      expect(answer.tryAgain(), 'CHOICE_2');
      expect(_in(answer, 'CHOICE_1'), ['a']);
      expect(_in(answer, 'CHOICE_2'), [null]);
    });

    test('there is one for each gap that has the same answer', () {
      final puzzle = Puzzle.fromBlock('multiple_choice_code', {
        'template': '{{CHOICE_1}} {{CHOICE_2}}',
        'choices': {
          '1': ['a', 'b'],
          '2': ['a', 'b'],
        },
        'solutions': {'1': 'a', '2': 'a'},
      });
      expect(puzzle.pieces.map((p) => p.text).toList()..sort(), [
        'a',
        'a',
        'b',
      ]);
    });
  });

  group('hints', () {
    test('mark the gap, then start it, then fill every gap', () {
      final answer = PuzzleAnswer(_tap(['a', 'b'], others: ['c']));
      _place(answer, ['c']);
      expect(answer.usedHint, isFalse);

      answer.hint();
      expect(answer.usedHint, isTrue);
      expect(answer.hintedGap, 'SLOT_1');
      expect(answer.hintMessage, 'The marked gap needs 2 pieces.');
      expect(_in(answer, 'SLOT_1'), ['c', null]);

      answer.hint();
      expect(_in(answer, 'SLOT_1'), ['a', null]);

      answer.hint();
      expect(_in(answer, 'SLOT_1'), ['a', 'b']);
      expect(answer.hintsLeft, 0);
      expect(answer.check(), isTrue);
    });

    test('the start of an answer can move a piece from another gap', () {
      final answer = PuzzleAnswer(
        Puzzle.fromBlock('tap_build_code', {
          'template': '{{SLOT_1}} {{SLOT_2}}',
          'solutions': {
            '1': ['a'],
            '2': ['b'],
          },
        }),
      );
      _place(answer, ['b', 'a']);
      answer
        ..hint()
        ..hint();
      expect(_in(answer, 'SLOT_1'), ['a']);
      expect(_in(answer, 'SLOT_2'), [null]);
    });

    test('say so when everything is right already', () {
      final answer = PuzzleAnswer(_typed('a'))
        ..type('BLANK_1', 'a')
        ..hint();
      expect(answer.hintedGap, isNull);
      expect(answer.hintMessage, contains('looks right'));
    });
  });

  group('a practice set', () {
    test('leaves out what it cannot show', () {
      final set = PracticeSet.fromJson({
        'set_id': 'x',
        'course': null,
        'skills': <dynamic>[],
        'cards': [
          {
            'id': '1',
            'type': 'quiz',
            'skill': 's',
            'value': {
              'question': 'q',
              'options': ['a'],
              'correct_answer': 1,
            },
          },
          {
            'id': '2',
            'type': 'new_kind',
            'skill': 's',
            'value': {'a': 1},
          },
          {
            'id': '3',
            'type': 'fill_blank_code',
            'skill': 's',
            'value': {'template': 'no gap', 'solutions': <String, dynamic>{}},
          },
        ],
      });
      expect(set.cards, isEmpty);
    });

    test('a skill went well only when every first try was good', () {
      QuizCard card(int id, String skill) => QuizCard(
        id: id,
        skill: skill,
        question: '',
        options: const ['a'],
        correct: 0,
      );
      final set = PracticeSet(
        id: 'x',
        courseTitle: '',
        skills: const [
          (slug: 'a', name: 'A'),
          (slug: 'b', name: 'B'),
          (slug: 'c', name: 'C'),
        ],
        cards: [card(1, 'a'), card(2, 'a'), card(3, 'b'), card(4, 'c')],
      );
      expect(set.results({1: true, 2: false, 3: true}), [
        (name: 'A', wentWell: false),
        (name: 'B', wentWell: true),
      ]);
    });
  });
}
