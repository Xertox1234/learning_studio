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
