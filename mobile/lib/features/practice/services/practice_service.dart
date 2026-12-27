import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../../../services/api_service.dart';
import '../../forum/providers/forum_providers.dart';
import '../models/practice_set.dart';

part 'practice_service.g.dart';

const String _practicePath = '/learning/practice/';

/// The page has its own "Try again", and [ApiService] has already tried a
/// server error a few times.
Duration? _noRetry(int retryCount, Object error) => null;

/// The next practice set of [viewer] (see [forumViewerProvider]).
///
/// It waits for the answers that are on their way, because the server chooses
/// by them: asked sooner, it could give the same questions again.
@Riverpod(retry: _noRetry)
Future<PracticeSet> practiceSet(Ref ref, String? viewer) async {
  final api = ref.watch(apiServiceProvider);
  await ref.read(practiceAnswersProvider).settle();
  final response = await api.get(_practicePath);
  return PracticeSet.fromJson(response.data as Map<String, dynamic>);
}

/// Chooses a new set. The tab stays alive behind the others, so its set does
/// not renew itself.
void refreshPractice(WidgetRef ref) => ref.invalidate(practiceSetProvider);

@Riverpod(keepAlive: true)
PracticeAnswers practiceAnswers(Ref ref) {
  final answers = PracticeAnswers(
    ref.watch(apiServiceProvider),
    viewer: () => ref.read(forumViewerProvider),
  );
  ref.onDispose(answers.dispose);
  return answers;
}

/// Saves how each question's first try went.
///
/// The learner never sees this and never waits for it. A save that fails is
/// tried again, which is safe: the server keeps the first one it gets.
class PracticeAnswers {
  PracticeAnswers(this._api, {required String? Function() viewer})
    : _viewer = viewer;

  /// The waits before trying a failed save again, as on the website.
  static const retryWaits = [
    Duration(seconds: 2),
    Duration(seconds: 15),
    Duration(seconds: 60),
  ];

  static const _longestWait = Duration(seconds: 5);

  final ApiService _api;
  final String? Function() _viewer;
  final Set<Future<void>> _sending = {};

  /// The failed saves waiting to be tried again, and how to try each now.
  final Map<Timer, void Function()> _retries = {};

  /// Tries the waiting saves again now. Completes when no save is being sent,
  /// or after a few seconds.
  Future<void> settle() {
    final waiting = {..._retries};
    _retries.clear();
    for (final MapEntry(key: timer, value: sendNow) in waiting.entries) {
      timer.cancel();
      sendNow();
    }
    return Future.wait([
      ..._sending,
    ]).timeout(_longestWait, onTimeout: () => const []);
  }

  /// [helped]: a hint was used before this try.
  void save({
    required String setId,
    required int question,
    required bool correct,
    required bool helped,
  }) => _send({
    'set_id': setId,
    'question': question,
    'correct': correct,
    'helped': helped,
  }, _viewer());

  void _send(Map<String, dynamic> answer, String? viewer, [int attempt = 0]) {
    late final Future<void> sending;
    sending = _post(answer, viewer, attempt).whenComplete(() {
      _sending.remove(sending);
    });
    _sending.add(sending);
  }

  Future<void> _post(
    Map<String, dynamic> answer,
    String? viewer,
    int attempt,
  ) async {
    try {
      await _api.post('${_practicePath}answers/', data: answer);
    } on Exception catch (error) {
      if (attempt == retryWaits.length || _isRefused(error)) return;
      void sendAgain(int attempt) {
        // Never under the account of someone who signed in since.
        if (_viewer() == viewer) _send(answer, viewer, attempt);
      }

      late final Timer timer;
      timer = Timer(retryWaits[attempt], () {
        _retries.remove(timer);
        sendAgain(attempt + 1);
      });
      // An early try is an extra one, so it does not use up a wait.
      _retries[timer] = () => sendAgain(attempt);
    }
  }

  /// The server understood and said no, so asking again would not help.
  static bool _isRefused(Exception error) {
    final status = error is ApiException ? error.statusCode ?? 0 : 0;
    return status >= 400 && status < 500 && status != 429;
  }

  void dispose() {
    for (final timer in _retries.keys) {
      timer.cancel();
    }
  }
}
