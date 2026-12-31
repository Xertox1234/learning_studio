import 'practice_set.dart';

/// Practice at any time (`/learning/play/`): rounds of puzzles, and films with
/// one question. The server chooses what is in a round.
enum PlayActivity { puzzles, film }

/// A chapter to practise, or all of them (its [id] is then [mix]).
class PlaySubject {
  const PlaySubject({
    required this.id,
    required this.title,
    required this.puzzles,
    required this.films,
  });

  static const mix = 'mix';

  final String id;
  final String title;
  final bool puzzles;
  final bool films;

  bool has(PlayActivity activity) => switch (activity) {
    PlayActivity.puzzles => puzzles,
    PlayActivity.film => films,
  };

  factory PlaySubject.fromJson(Map<String, dynamic> json) => PlaySubject(
    id: json['id'] as String,
    title: json['title'] as String,
    puzzles: json['puzzles'] == true,
    films: json['films'] == true,
  );
}

/// What there is to play, and how much of it is still free.
class PlayOverview {
  const PlayOverview({
    required this.freeRoundsLeft,
    required this.hasFinishedLesson,
    required this.subjects,
  });

  /// Null when there is no limit.
  final int? freeRoundsLeft;
  final bool hasFinishedLesson;
  final List<PlaySubject> subjects;

  factory PlayOverview.fromJson(Map<String, dynamic> json) => PlayOverview(
    freeRoundsLeft: json['free_rounds_left'] as int?,
    hasFinishedLesson: json['has_finished_lesson'] == true,
    subjects: [
      for (final subject in json['subjects'] as List<dynamic>? ?? const [])
        PlaySubject.fromJson(subject as Map<String, dynamic>),
    ],
  );
}

/// A film that stops for a question at [stopAt], and ends once it is answered.
class PlayFilm {
  const PlayFilm({
    required this.title,
    required this.src,
    required this.poster,
    required this.captions,
    required this.transcript,
    required this.endingTranscript,
    required this.stopAt,
    required this.question,
    required this.options,
    required this.correct,
    required this.wrongHint,
  });

  final String title;
  final String src;
  final String poster;
  final String captions;

  /// What is said before the question, and after it.
  final List<String> transcript;
  final List<String> endingTranscript;
  final Duration stopAt;
  final String question;
  final List<String> options;

  /// The index of the right one in [options].
  final int correct;
  final String wrongHint;

  factory PlayFilm.fromJson(Map<String, dynamic> json) {
    List<String> lines(String name) => [
      for (final line in json[name] as List<dynamic>? ?? const []) '$line',
    ];
    return PlayFilm(
      title: json['title'] as String? ?? '',
      src: json['src'] as String,
      poster: json['poster'] as String? ?? '',
      captions: json['captions'] as String? ?? '',
      transcript: lines('transcript'),
      endingTranscript: lines('ending_transcript'),
      stopAt: Duration(milliseconds: ((json['stop_at'] as num) * 1000).round()),
      question: json['question'] as String,
      options: lines('options'),
      correct: json['correct'] as int,
      wrongHint: json['wrong_hint'] as String? ?? '',
    );
  }
}

/// Five puzzles or one film. It stays the same until it is finished.
class PlayRound {
  const PlayRound({
    required this.id,
    required this.activity,
    required this.subject,
    required this.solved,
    required this.firstTime,
    required this.length,
    required this.cards,
    required this.film,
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
  final PlayFilm? film;

  factory PlayRound.fromJson(Map<String, dynamic> json) {
    final film = json['film'] as Map<String, dynamic>?;
    return PlayRound(
      id: json['id'] as String,
      activity: json['activity'] == 'film'
          ? PlayActivity.film
          : PlayActivity.puzzles,
      subject: json['subject'] as String,
      solved: json['solved'] as int,
      firstTime: json['first_time'] as int,
      length: json['length'] as int,
      cards: [
        for (final card in json['cards'] as List<dynamic>? ?? const [])
          PracticeCard.fromJson(card as Map<String, dynamic>),
      ],
      film: film == null ? null : PlayFilm.fromJson(film),
    );
  }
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
