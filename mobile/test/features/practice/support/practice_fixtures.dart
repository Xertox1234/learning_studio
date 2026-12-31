import 'dart:async';

import 'package:dio/dio.dart';
import 'package:learning_studio_mobile/services/api_service.dart';

const tapCard = {
  'id': '11',
  'type': 'tap_build_code',
  'skill': 'html-lists',
  'value': {
    'title': 'Finish the bulleted list',
    'language': 'html',
    'template': '<ul>\n  <li>Books</li>\n  {{SLOT_1}}\n{{SLOT_2}}',
    'solutions': {
      '1': ['<li>', 'Games', '</li>'],
      '2': ['</ul>'],
    },
    'distractors': ['<p>'],
    'explanation': 'Every item needs its own `li`.',
  },
};

const typeCard = {
  'id': '12',
  'type': 'fill_blank_code',
  'skill': 'html-numbered',
  'value': {
    'title': 'Type both tags of the list, so that its steps are numbered',
    'language': 'html',
    'template': '{{BLANK_1}}\n  <li>Choose a town</li>\n{{BLANK_2}}',
    'solutions': {'1': '<ol>', '2': '</ol>'},
    'alternative_solutions': <String, dynamic>{},
    'ai_hints': {'1': 'ol is a list in order.'},
  },
};

const quizCard = {
  'id': '13',
  'type': 'quiz',
  'skill': 'html-lists',
  'value': {
    'question': 'What does the page show?',
    'options': ['Three bullets', 'One line, with no bullets'],
    'correct_answer': 1,
    'explanation': '<p>A bullet belongs to an <code>li</code>.</p>',
  },
};

/// The answer of `GET /learning/practice/`.
Map<String, dynamic> practiceJson(List<Map<String, dynamic>> cards) => {
  'set_id': '7b0c9f52-8f0a-4d0f-9f5e-0a8a5b1f3c11',
  'course': cards.isEmpty
      ? null
      : {'id': 5, 'slug': 'html', 'title': 'HTML basics', 'is_free': true},
  'skills': cards.isEmpty
      ? <dynamic>[]
      : [
          {'slug': 'html-lists', 'name': 'Bulleted lists'},
          {'slug': 'html-numbered', 'name': 'Numbered lists'},
        ],
  'cards': cards,
};

/// Answers with [sets] in turn, then with the last one again, and keeps what
/// was sent.
class FakePracticeApi extends ApiService {
  FakePracticeApi(this.sets)
    : super(baseUrl: 'http://fake.local', authToken: 'jwt');

  /// Each a set's JSON, or an exception to throw.
  final List<Object> sets;
  int gets = 0;
  final List<Map<String, dynamic>> answers = [];

  /// Thrown by each save in turn, before they start to work.
  final List<Exception> saveErrors = [];

  /// When set, a save waits for it.
  Completer<void>? saveGate;

  Response<dynamic> _ok(String path, Object? data) => Response<dynamic>(
    requestOptions: RequestOptions(path: path),
    data: data,
  );

  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) async {
    // Nothing to play at any time; FakePlayApi has something.
    if (path == '/learning/play/') {
      return _ok(path, playJson(subjects: const []));
    }
    final set = sets[gets < sets.length ? gets : sets.length - 1];
    gets++;
    if (set is Exception) throw set;
    return _ok(path, set);
  }

  @override
  Future<Response> post(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    void Function(int sent, int total)? onSendProgress,
    Duration? receiveTimeout,
  }) async {
    answers.add(data as Map<String, dynamic>);
    await saveGate?.future;
    if (saveErrors.isNotEmpty) throw saveErrors.removeAt(0);
    return _ok(path, {'saved': true});
  }
}

/// The answer of `GET /learning/play/`.
Map<String, dynamic> playJson({
  int? left = 7,
  bool hasFinishedLesson = true,
  List<Map<String, dynamic>>? subjects,
}) => {
  'free_rounds_left': left,
  'has_finished_lesson': hasFinishedLesson,
  'subjects':
      subjects ??
      [
        {'id': 'mix', 'title': 'Mix', 'puzzles': true, 'films': true},
        {'id': '3', 'title': 'Text', 'puzzles': true, 'films': true},
        {'id': '4', 'title': 'Lists', 'puzzles': true, 'films': false},
        {'id': '5', 'title': 'Links', 'puzzles': true, 'films': true},
        {'id': '6', 'title': 'Pictures', 'puzzles': true, 'films': true},
      ],
};

/// [count] quizzes to answer with "Right".
List<Map<String, dynamic>> easyCards(int count) => [
  for (var i = 1; i <= count; i++)
    {
      'id': '${100 + i}',
      'type': 'quiz',
      'skill': 'html-lists',
      'value': {
        'question': 'Question $i',
        'options': ['Wrong', 'Right'],
        'correct_answer': 1,
        'explanation': '',
      },
    },
];

const filmJson = {
  'title': 'Two ways to list',
  'src': 'http://fake.local/media/list.mp4',
  'poster': 'http://fake.local/media/list.jpg',
  'captions': 'http://fake.local/media/list.vtt',
  'transcript': ['Alto: Look at this.'],
  'stop_at': 12.5,
  'ending_transcript': ['Alto: That is it.'],
  'wrong_hint': 'Look at the dots.',
  'question': 'Which tag?',
  'options': ['ul', 'ol'],
  'correct': 1,
};

/// The answer of `POST /learning/play/rounds/`, with a round of puzzles.
Map<String, dynamic> startJson({
  String id = 'round-1',
  int? left = 7,
  bool finishFirst = false,
  int solved = 0,
  int firstTime = 0,
  List<Map<String, dynamic>>? cards,
}) {
  final asked = cards ?? easyCards(5);
  return {
    'free_rounds_left': left,
    'finish_first': finishFirst,
    'round': {
      'id': id,
      'activity': 'puzzles',
      'subject': 'mix',
      'solved': solved,
      'first_time': firstTime,
      'length': asked.length,
      'cards': asked,
      'film': null,
    },
  };
}

/// The answer of `POST /learning/play/rounds/`, with a film.
Map<String, dynamic> filmStartJson({
  String id = 'film-1',
  int? left = 7,
  bool finishFirst = false,
  Map<String, dynamic>? film = filmJson,
}) => {
  'free_rounds_left': left,
  'finish_first': finishFirst,
  'round': {
    'id': id,
    'activity': 'film',
    'subject': 'mix',
    'solved': 0,
    'first_time': 0,
    'length': 1,
    'cards': <dynamic>[],
    'film': film,
  },
};

/// [FakePracticeApi] with practice at any time beside Alto's set.
class FakePlayApi extends FakePracticeApi {
  FakePlayApi({
    List<Object>? sets,
    List<Object>? overviews,
    this.starts = const [],
  }) : overviews = overviews ?? [playJson()],
       super(sets ?? [practiceJson(const [])]);

  /// Each the JSON of an answer, or an exception to throw. The last repeats.
  final List<Object> overviews;
  final List<Object> starts;
  int overviewGets = 0;
  final List<Map<String, dynamic>> started = [];
  final List<({String round, int solved, int firstTime})> reports = [];

  /// Thrown by each report in turn, before they start to work.
  final List<Exception> reportErrors = [];

  /// When set, a start or a report waits for it.
  Completer<void>? startGate;
  Completer<void>? reportGate;

  /// The number a report is answered with.
  int? leftAfter = 6;

  static const _path = '/learning/play/';

  Response<dynamic> _give(String path, List<Object> answers, int index) {
    final answer = answers[index < answers.length ? index : answers.length - 1];
    if (answer is Exception) throw answer;
    return _ok(path, answer);
  }

  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) async {
    if (path != _path) return super.get(path);
    return _give(path, overviews, overviewGets++);
  }

  @override
  Future<Response> post(
    String path, {
    dynamic data,
    Map<String, dynamic>? queryParameters,
    Options? options,
    void Function(int sent, int total)? onSendProgress,
    Duration? receiveTimeout,
  }) async {
    if (!path.startsWith(_path)) return super.post(path, data: data);
    final body = data as Map<String, dynamic>;
    if (path == '${_path}rounds/') {
      started.add(body);
      await startGate?.future;
      return _give(path, starts, started.length - 1);
    }
    reports.add((
      round: path.split('/').reversed.elementAt(1),
      solved: body['solved'] as int,
      firstTime: body['first_time'] as int,
    ));
    await reportGate?.future;
    if (reportErrors.isNotEmpty) throw reportErrors.removeAt(0);
    return _ok(path, {'finished': false, 'free_rounds_left': leftAfter});
  }
}
