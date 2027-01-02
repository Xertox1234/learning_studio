import 'practice_set.dart';

/// Practice at any time (`/learning/play/`): rounds of puzzles, and sessions
/// with the tutors. The server chooses what is in a round.
enum PlayActivity { puzzles, session }

/// A chapter to practise, or all of them (its [id] is then [mix]).
class PlaySubject {
  const PlaySubject({
    required this.id,
    required this.title,
    required this.puzzles,
  });

  static const mix = 'mix';

  final String id;
  final String title;
  final bool puzzles;

  factory PlaySubject.fromJson(Map<String, dynamic> json) => PlaySubject(
    id: json['id'] as String,
    title: json['title'] as String,
    puzzles: json['puzzles'] == true,
  );
}

/// What there is to play, and how much of it is still free.
class PlayOverview {
  const PlayOverview({
    required this.freeRoundsLeft,
    required this.hasFinishedLesson,
    required this.sessions,
    required this.subjects,
  });

  /// Null when there is no limit.
  final int? freeRoundsLeft;
  final bool hasFinishedLesson;

  /// Whether there is a session to play. Sessions have no subject.
  final bool sessions;
  final List<PlaySubject> subjects;

  /// The subject with this [id], or the first. Null when there is none.
  PlaySubject? chosen(String id) =>
      subjects.where((subject) => subject.id == id).firstOrNull ??
      subjects.firstOrNull;

  bool get isEmpty => !sessions && subjects.isEmpty;

  factory PlayOverview.fromJson(Map<String, dynamic> json) => PlayOverview(
    freeRoundsLeft: json['free_rounds_left'] as int?,
    hasFinishedLesson: json['has_finished_lesson'] == true,
    sessions: json['sessions'] == true,
    subjects: [
      for (final subject in json['subjects'] as List<dynamic>? ?? const [])
        PlaySubject.fromJson(subject as Map<String, dynamic>),
    ],
  );
}

/// Five puzzles or one session. It stays the same until it is finished.
class PlayRound {
  const PlayRound({
    required this.id,
    required this.activity,
    required this.subject,
    required this.solved,
    required this.firstTime,
    required this.length,
    required this.cards,
    required this.session,
  });

  final String id;
  final PlayActivity activity;
  final String subject;

  /// How far it was when the server sent it.
  final int solved;
  final int firstTime;
  final int length;

  /// Null in the place of a puzzle that this app cannot show.
  final List<PracticeCard?> cards;

  /// The script of a session, for the page that plays it. This app does not
  /// read it.
  final Map<String, dynamic>? session;

  factory PlayRound.fromJson(Map<String, dynamic> json) => PlayRound(
    id: json['id'] as String,
    activity: json['activity'] == 'session'
        ? PlayActivity.session
        : PlayActivity.puzzles,
    subject: json['subject'] as String,
    solved: json['solved'] as int,
    firstTime: json['first_time'] as int,
    length: json['length'] as int,
    cards: [
      for (final card in json['cards'] as List<dynamic>? ?? const [])
        PracticeCard.fromJson(card as Map<String, dynamic>),
    ],
    session: json['session'] as Map<String, dynamic>?,
  );
}

/// What starting a round gave.
class PlayStart {
  const PlayStart({
    required this.freeRoundsLeft,
    required this.finishFirst,
    required this.round,
  });

  final int? freeRoundsLeft;

  /// [round] is not the one asked for: it is open, and with it all the free
  /// ones are taken.
  final bool finishFirst;

  /// Null when no free round is left, or there is nothing to play.
  final PlayRound? round;

  factory PlayStart.fromJson(Map<String, dynamic> json) {
    final round = json['round'] as Map<String, dynamic>?;
    return PlayStart(
      freeRoundsLeft: json['free_rounds_left'] as int?,
      finishFirst: json['finish_first'] == true,
      round: round == null ? null : PlayRound.fromJson(round),
    );
  }
}
