/// A code puzzle, read from the content of a course.
///
/// This is `frontend/src/components/puzzle/parse.ts` in Dart, with the same
/// rules for what can be shown. `puzzle-examples.json` beside that file lists
/// them, and `puzzle_test.dart` checks this copy against it, as the website and
/// the server do theirs. Change a rule in all of them together.
library;

import 'dart:math';

/// One gap in the code.
class PuzzleGap {
  const PuzzleGap({
    required this.id,
    required this.position,
    required this.answer,
  });

  /// The placeholder's name in the template, such as `BLANK_1` or `SLOT_2`.
  final String id;

  /// From 1, in the order of the code.
  final int position;

  final GapAnswer answer;
}

/// What a gap has to hold.
sealed class GapAnswer {
  const GapAnswer();
}

/// A gap to type in. Any of [accepted] is right; the first is the one to show.
class TypedAnswer extends GapAnswer {
  const TypedAnswer(this.accepted);

  final List<String> accepted;
}

/// A gap to put [pieces] in, in this order.
class PiecesAnswer extends GapAnswer {
  const PiecesAnswer(this.pieces);

  final List<String> pieces;
}

/// A piece to tap. Two pieces can have the same [text].
class PuzzlePiece {
  const PuzzlePiece(this.id, this.text);

  final int id;
  final String text;

  /// How it is shown. Grading compares [text] itself.
  String get label => text.trim();
}

class Puzzle {
  const Puzzle({
    required this.language,
    required this.template,
    required this.gaps,
    required this.pieces,
    this.explanation = '',
    this.expectedOutput,
  });

  final String language;

  /// The code, with each gap written as `{{BLANK_1}}`.
  final String template;

  /// In the order of the code. A placeholder used twice is one gap.
  final List<PuzzleGap> gaps;

  /// Shuffled, but always the same way for the same code.
  final List<PuzzlePiece> pieces;

  /// Why the answer is right. Plain text that may have `code` in backticks.
  final String explanation;

  /// What the finished code prints, when the author gave it.
  final String? expectedOutput;

  /// Reads a puzzle card's value. Throws a [PuzzleFormatException] when it
  /// cannot be shown.
  factory Puzzle.fromBlock(String type, Map<String, dynamic> value) =>
      switch (type) {
        'fill_blank_code' => _typed(value),
        'multiple_choice_code' => _choices(value),
        'tap_build_code' => _tapBuild(value),
        _ => throw PuzzleFormatException('$type is not a puzzle.'),
      };

  static Puzzle _typed(Map<String, dynamic> value) {
    final template = _normalise(value['template']);
    final found = _placeholders(template, 'BLANK');
    final solutions = _map(value['solutions']);
    final alternatives = _map(value['alternative_solutions']);
    return _build(
      kind: 'BLANK',
      value: value,
      template: template,
      explanation: _notes(found, value['ai_hints']),
      answers: {
        for (final number in found)
          number: TypedAnswer(
            {
              _answer(solutions, 'BLANK', number).trim(),
              for (final other in _list(alternatives[number]))
                if (other.trim().isNotEmpty) other.trim(),
            }.toList(),
          ),
      },
      pieces: const [],
    );
  }

  static Puzzle _choices(Map<String, dynamic> value) {
    final template = _normalise(value['template']);
    final found = _placeholders(template, 'CHOICE');
    final solutions = _map(value['solutions']);
    final choices = _map(value['choices']);
    final answers = <String, GapAnswer>{};
    // One piece for each different choice, and one more for each further gap
    // that has the same answer.
    final needed = <String, int>{};
    final pieces = <String, int>{};
    for (final number in found) {
      final answer = _answer(
        solutions,
        'CHOICE',
        number,
        blankIsMissing: false,
      );
      final options = _list(choices[number]);
      if (!options.contains(answer)) {
        throw PuzzleFormatException(
          "CHOICE_$number's answer is not one of its choices.",
        );
      }
      for (final option in options) {
        pieces[option] = 1;
      }
      needed[answer] = (needed[answer] ?? 0) + 1;
      answers[number] = PiecesAnswer([answer]);
    }
    needed.forEach((text, count) => pieces[text] = max(pieces[text]!, count));
    return _build(
      kind: 'CHOICE',
      value: value,
      template: template,
      explanation: _notes(found, value['ai_explanations']),
      answers: answers,
      pieces: [
        for (final MapEntry(:key, value: count) in pieces.entries)
          for (var i = 0; i < count; i++) key,
      ],
    );
  }

  static Puzzle _tapBuild(Map<String, dynamic> value) {
    final template = _normalise(value['template']);
    final found = _placeholders(template, 'SLOT');
    final solutions = _map(value['solutions']);
    final answers = <String, GapAnswer>{};
    final pieces = <String>[];
    for (final number in found) {
      final wanted = _list(solutions[number]);
      if (wanted.isEmpty) throw _noAnswer('SLOT', number);
      answers[number] = PiecesAnswer(wanted);
      pieces.addAll(wanted);
    }
    if (value['distractors'] case final List<dynamic> distractors) {
      pieces.addAll(_list(distractors));
    }
    final explanation = value['explanation'];
    return _build(
      kind: 'SLOT',
      value: value,
      template: template,
      explanation: explanation is String ? explanation : '',
      answers: answers,
      pieces: pieces,
    );
  }

  /// The checks that every kind shares. [answers] is keyed by gap number, in
  /// the order of the code.
  static Puzzle _build({
    required String kind,
    required Map<String, dynamic> value,
    required String template,
    required String explanation,
    required Map<String, GapAnswer> answers,
    required List<String> pieces,
  }) {
    if (answers.isEmpty) throw const PuzzleFormatException('It has no gaps.');
    // A newline in each gap's place, so that the braces around it cannot join
    // up into a new `{{`.
    final rest = template.replaceAll(RegExp('\\{\\{${kind}_\\d+\\}\\}'), '\n');
    if (rest.contains('{{')) {
      throw const PuzzleFormatException(
        'A {{ in its code is not one of its gaps.',
      );
    }
    final byLabel = <String, String>{};
    for (final text in pieces) {
      final label = text.trim();
      if (label.isEmpty) {
        throw const PuzzleFormatException('One of its pieces is empty.');
      }
      if (byLabel.putIfAbsent(label, () => text) != text) {
        throw PuzzleFormatException('Two different pieces look like $label.');
      }
    }
    final shuffled = [...pieces]..shuffle(Random(template.hashCode));
    final language = value['language'];
    final output = value['expected_output'];
    var position = 0;
    return Puzzle(
      language: language is String ? language : 'python',
      template: template,
      gaps: [
        for (final MapEntry(key: number, value: answer) in answers.entries)
          PuzzleGap(
            id: '${kind}_$number',
            position: ++position,
            answer: answer,
          ),
      ],
      pieces: [
        for (final (id, text) in shuffled.indexed) PuzzlePiece(id, text),
      ],
      explanation: explanation,
      expectedOutput: output is String && output.trim().isNotEmpty
          ? output.replaceFirst(RegExp(r'[\r\n]+$'), '')
          : null,
    );
  }
}

/// A puzzle that cannot be shown, and why.
class PuzzleFormatException implements Exception {
  const PuzzleFormatException(this.message);

  final String message;

  @override
  String toString() => 'PuzzleFormatException: $message';
}

PuzzleFormatException _noAnswer(String kind, String number) =>
    PuzzleFormatException('${kind}_$number has no answer.');

String _normalise(dynamic template) =>
    (template is String ? template : '').replaceAll(RegExp(r'\r\n?'), '\n');

/// The numbers of the gaps, each once, in the order of the code.
Set<String> _placeholders(String template, String kind) => {
  for (final match in RegExp('\\{\\{${kind}_(\\d+)\\}\\}').allMatches(template))
    match[1]!,
};

Map<String, dynamic> _map(dynamic value) =>
    value is Map<String, dynamic> ? value : const {};

/// A value as the website writes it, JavaScript's `String(value)`: a whole
/// number has no `.0`, and a list is its items with commas between them.
String _text(dynamic value) => switch (value) {
  final List<dynamic> many => [
    for (final one in many) one == null ? '' : _text(one),
  ].join(','),
  final double number
      when number.isFinite && number == number.truncateToDouble() =>
    '${number.toInt()}',
  _ => '$value',
};

List<String> _list(dynamic value) => switch (value) {
  null || '' => const [],
  final List<dynamic> many => [
    for (final one in many)
      if (one != null) _text(one),
  ],
  _ => [_text(value)],
};

/// The one answer of a gap. [blankIsMissing]: only spaces is no answer.
String _answer(
  Map<String, dynamic> solutions,
  String kind,
  String number, {
  bool blankIsMissing = true,
}) {
  final value = solutions[number];
  final missing =
      value == null || value == '' || (value is List && value.isEmpty);
  if (missing) throw _noAnswer(kind, number);
  final text = _text(value);
  if (blankIsMissing && text.trim().isEmpty) throw _noAnswer(kind, number);
  return text;
}

/// The author's note on each gap, joined in the order of the code.
String _notes(Iterable<String> found, dynamic notes) {
  final byNumber = _map(notes);
  return [
    for (final number in found)
      if (byNumber[number] case final String note when note.trim().isNotEmpty)
        note,
  ].join(' ');
}
