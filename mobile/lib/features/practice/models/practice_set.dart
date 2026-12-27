import 'puzzle.dart';

/// One question of a practice set.
sealed class PracticeCard {
  const PracticeCard({required this.id, required this.skill});

  /// The number the answer is sent under.
  final int id;

  /// The slug of the skill it asks about.
  final String skill;

  /// Null for a question that cannot be shown: one with a mistake in it, or a
  /// kind that this version of the app does not know.
  static PracticeCard? fromJson(Map<String, dynamic> json) {
    final id = int.tryParse('${json['id']}');
    final type = json['type'];
    final value = json['value'];
    if (id == null || type is! String || value is! Map<String, dynamic>) {
      return null;
    }
    final skill = json['skill'] as String? ?? '';
    if (type == 'quiz') return QuizCard._read(id, skill, value);
    try {
      return PuzzleCard(
        id: id,
        skill: skill,
        title: (value['title'] as String? ?? '').trim(),
        puzzle: Puzzle.fromBlock(type, value),
      );
    } on PuzzleFormatException {
      return null;
    }
  }
}

class QuizCard extends PracticeCard {
  const QuizCard({
    required super.id,
    required super.skill,
    required this.question,
    required this.options,
    required this.correct,
    this.explanation = '',
  });

  final String question;
  final List<String> options;

  /// The index of the right one in [options].
  final int correct;

  /// Why it is right, as HTML that the server has cleaned.
  final String explanation;

  static QuizCard? _read(int id, String skill, Map<String, dynamic> value) {
    final options = value['options'];
    final correct = value['correct_answer'];
    if (options is! List<dynamic> ||
        correct is! int ||
        correct < 0 ||
        correct >= options.length) {
      return null;
    }
    return QuizCard(
      id: id,
      skill: skill,
      question: value['question'] as String? ?? '',
      options: [for (final option in options) '$option'],
      correct: correct,
      explanation: value['explanation'] as String? ?? '',
    );
  }
}

class PuzzleCard extends PracticeCard {
  const PuzzleCard({
    required super.id,
    required super.skill,
    required this.title,
    required this.puzzle,
  });

  /// What to do, in a sentence.
  final String title;
  final Puzzle puzzle;
}

/// The questions to practise now, from one course
/// (`GET /learning/practice/`). Nothing is due when it has no [cards].
class PracticeSet {
  const PracticeSet({
    required this.id,
    required this.courseTitle,
    required this.skills,
    required this.cards,
  });

  final String id;
  final String courseTitle;
  final List<({String slug, String name})> skills;
  final List<PracticeCard> cards;

  factory PracticeSet.fromJson(Map<String, dynamic> json) {
    final course = json['course'] as Map<String, dynamic>?;
    return PracticeSet(
      id: json['set_id'] as String,
      courseTitle: course?['title'] as String? ?? '',
      skills: [
        for (final skill in json['skills'] as List<dynamic>? ?? const [])
          (slug: skill['slug'] as String, name: skill['name'] as String),
      ],
      cards: [
        for (final card in json['cards'] as List<dynamic>? ?? const [])
          ?PracticeCard.fromJson(card as Map<String, dynamic>),
      ],
    );
  }

  /// The skills it asked about, and whether each went well: every first try
  /// right and without a hint. [good] says that of each answered card, by id.
  List<({String name, bool wentWell})> results(Map<int, bool> good) => [
    for (final skill in skills)
      if ([
            for (final card in cards)
              if (card.skill == skill.slug) ?good[card.id],
          ]
          case final tries when tries.isNotEmpty)
        (name: skill.name, wentWell: !tries.contains(false)),
  ];
}
