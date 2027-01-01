import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../../../services/api_service.dart';
import '../../forum/providers/forum_providers.dart';
import '../models/play.dart';
import 'practice_service.dart';

part 'play_service.g.dart';

const String _playPath = '/learning/play/';

Duration? _noRetry(int retryCount, Object error) => null;

/// What [viewer] can play now. Finished rounds that are on their way are sent
/// first, and one that the server still does not have is taken off here.
@Riverpod(retry: _noRetry)
Future<PlayOverview> playOverview(Ref ref, String? viewer) async {
  final api = ref.watch(apiServiceProvider);
  final progress = ref.read(roundProgressProvider);
  await progress.settle();
  final response = await api.get(_playPath);
  final overview = PlayOverview.fromJson(response.data as Map<String, dynamic>);
  return PlayOverview(
    freeRoundsLeft: progress.leftFor(viewer, overview.freeRoundsLeft),
    hasFinishedLesson: overview.hasFinishedLesson,
    sessions: overview.sessions,
    subjects: overview.subjects,
  );
}

/// The subject chosen on the Practice tab, by its id.
@Riverpod(keepAlive: true)
class PlaySubjectChoice extends _$PlaySubjectChoice {
  @override
  String build() => PlaySubject.mix;

  void choose(String id) => state = id;
}

@Riverpod(keepAlive: true)
RoundProgress roundProgress(Ref ref) {
  final progress = RoundProgress(
    ref.watch(apiServiceProvider),
    viewer: () => ref.read(forumViewerProvider),
  );
  ref.onDispose(progress.dispose);
  return progress;
}

/// How far a round is, on its way to the server.
class _Report {
  const _Report({
    required this.round,
    required this.viewer,
    required this.solved,
    required this.firstTime,
    required this.finishes,
  });

  final String round;

  /// Whose round it is. It is never sent for anybody else.
  final String? viewer;
  final int solved;
  final int firstTime;
  final bool finishes;

  Map<String, dynamic> toJson() => {
    'round': round,
    'viewer': viewer,
    'solved': solved,
    'first_time': firstTime,
  };

  factory _Report.fromJson(Map<String, dynamic> json) => _Report(
    round: json['round'] as String,
    viewer: json['viewer'] as String?,
    solved: json['solved'] as int,
    firstTime: json['first_time'] as int,
    finishes: true, // the only ones that are stored
  );
}

/// Starts rounds, and tells the server how far they are.
///
/// A report that fails is tried again, which is safe: on the server the
/// numbers only go up. A finish is also kept on the phone until it has got
/// through, because without it the server gives the same round again.
class RoundProgress {
  RoundProgress(
    this._api, {
    required String? Function() viewer,
    FlutterSecureStorage storage = const FlutterSecureStorage(),
  }) : _viewer = viewer,
       _storage = storage;

  static const _storageKey = 'practice_unsent_rounds';
  static const _longestWait = Duration(seconds: 5);

  final ApiService _api;
  final String? Function() _viewer;
  final FlutterSecureStorage _storage;

  /// The newest report of each round that the server has not confirmed.
  final Map<String, _Report> _unsent = {};
  final Map<_Report, Future<({int? left})?>> _sending = {};
  final Map<String, Timer> _retries = {};
  bool _disposed = false;

  late final Future<void> _loaded = _load();

  /// Storage is written one change after another.
  Future<void> _saving = Future.value();

  Future<PlayStart> start(PlayActivity activity, String subject) async {
    await settle();
    final viewer = _viewer();
    final response = await _api.post(
      '${_playPath}rounds/',
      data: {'activity': activity.name, 'subject': subject},
    );
    final start = PlayStart.fromJson(response.data as Map<String, dynamic>);
    if (_unsent[start.round?.id]?.finishes ?? false) {
      throw ApiException(
        'Your last round is still being saved. Please try again in a moment.',
      );
    }
    return PlayStart(
      freeRoundsLeft: leftFor(viewer, start.freeRoundsLeft),
      finishFirst: start.finishFirst,
      round: start.round,
    );
  }

  /// Saves how far [round] is. Never throws, and takes a few seconds at most.
  ///
  /// Returns the free rounds left as far as the phone knows, from
  /// [leftBefore] when the server did not answer.
  Future<int?> report(
    PlayRound round, {
    required int solved,
    required int firstTime,
    required int? leftBefore,
  }) async {
    final report = _Report(
      round: round.id,
      viewer: _viewer(),
      solved: solved,
      firstTime: firstTime,
      finishes: solved >= round.length,
    );
    _unsent[round.id] = report;
    if (report.finishes) unawaited(_save());
    final answer = await _send(
      report,
    ).timeout(_longestWait, onTimeout: () => null);
    if (answer != null) return leftFor(report.viewer, answer.left);
    final waits = report.finishes && _unsent[round.id] == report;
    return leftBefore == null
        ? null
        : math.max(0, leftBefore - (waits ? 1 : 0));
  }

  /// Tries this member's waiting reports again now. Completes when none is
  /// being sent, or after a few seconds.
  Future<void> settle() async {
    await _loaded.timeout(_longestWait, onTimeout: () {});
    final viewer = _viewer();
    if (viewer == null) return;
    for (final report in [..._unsent.values]) {
      if (report.viewer == viewer && !_sending.containsKey(report)) {
        unawaited(_send(report));
      }
    }
    await Future.wait([
      ..._sending.values,
    ]).timeout(_longestWait, onTimeout: () => const []);
  }

  /// The server's number of free rounds [left] for [viewer], without the
  /// finished ones it does not know about.
  int? leftFor(String? viewer, int? left) {
    if (left == null) return null;
    final unknown = _unsent.values.where(
      (report) => report.finishes && report.viewer == viewer,
    );
    return math.max(0, left - unknown.length);
  }

  /// The server's answer, or null when there was none.
  Future<({int? left})?> _send(_Report report, [int attempt = 0]) {
    _retries.remove(report.round)?.cancel();
    // Braces: what `remove` returns is this future, which would wait for itself.
    return _sending[report] = _post(report, attempt).whenComplete(() {
      _sending.remove(report);
    });
  }

  Future<({int? left})?> _post(_Report report, int attempt) async {
    try {
      final response = await _api.post(
        '${_playPath}rounds/${report.round}/',
        data: {'solved': report.solved, 'first_time': report.firstTime},
      );
      _forget(report);
      final json = response.data as Map<String, dynamic>;
      return (left: json['free_rounds_left'] as int?);
    } on Exception catch (error) {
      // A 401 is about the sign-in: the round is sent after the next one.
      final isSignedOut = error is ApiException && error.statusCode == 401;
      if (isRefused(error) && !isSignedOut) {
        _forget(report);
      } else {
        _tryLater(report, attempt);
      }
      return null;
    }
  }

  void _tryLater(_Report report, int attempt) {
    if (_disposed || _unsent[report.round] != report) return;
    if (attempt == PracticeAnswers.retryWaits.length) {
      // A finish waits for the next [settle].
      if (!report.finishes) _forget(report);
      return;
    }
    _retries[report.round] = Timer(PracticeAnswers.retryWaits[attempt], () {
      _retries.remove(report.round);
      if (_viewer() == report.viewer) _send(report, attempt + 1);
    });
  }

  void _forget(_Report report) {
    if (_unsent[report.round] != report) return;
    _unsent.remove(report.round);
    if (report.finishes) unawaited(_save());
  }

  Future<void> _load() async {
    try {
      final stored = await _storage.read(key: _storageKey);
      if (stored == null) return;
      for (final json in jsonDecode(stored) as List<dynamic>) {
        final report = _Report.fromJson(json as Map<String, dynamic>);
        _unsent.putIfAbsent(report.round, () => report);
      }
    } catch (error) {
      debugPrint('[PRACTICE] Failed to load the unsent rounds: $error');
    }
  }

  Future<void> _save() => _saving = _saving.then((_) async {
    // What is stored already must not be written over.
    await _loaded;
    final finishes = [
      for (final report in _unsent.values)
        if (report.finishes) report.toJson(),
    ];
    try {
      if (finishes.isEmpty) {
        await _storage.delete(key: _storageKey);
      } else {
        await _storage.write(key: _storageKey, value: jsonEncode(finishes));
      }
    } catch (error) {
      debugPrint('[PRACTICE] Failed to save the unsent rounds: $error');
    }
  });

  void dispose() {
    _disposed = true;
    for (final timer in _retries.values) {
      timer.cancel();
    }
    _retries.clear();
  }
}
