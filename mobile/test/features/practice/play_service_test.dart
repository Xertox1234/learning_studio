import 'dart:async';

import 'package:fake_async/fake_async.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/forum/providers/forum_providers.dart';
import 'package:learning_studio_mobile/features/practice/models/play.dart';
import 'package:learning_studio_mobile/features/practice/models/practice_set.dart';
import 'package:learning_studio_mobile/features/practice/services/play_service.dart';
import 'package:learning_studio_mobile/services/api_service.dart';

import 'support/practice_fixtures.dart';

final _offline = ApiException('No connection', connectivity: true);

class _SilentStorage extends Fake implements FlutterSecureStorage {
  @override
  dynamic noSuchMethod(Invocation invocation) => Completer<String?>().future;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  PlayRound round({String id = 'round-1'}) =>
      PlayStart.fromJson(startJson(id: id)).round!;

  RoundProgress progressOf(FakePlayApi api, {String? viewer = '1'}) =>
      RoundProgress(api, viewer: () => viewer);

  Future<int?> finish(RoundProgress progress, {int? left = 7}) =>
      progress.report(round(), solved: 5, firstTime: 4, leftBefore: left);

  group('answers', () {
    test('an overview', () {
      final overview = PlayOverview.fromJson(playJson());
      expect(overview.freeRoundsLeft, 7);
      expect(overview.hasFinishedLesson, isTrue);
      final lists = overview.subjects[2];
      expect((lists.id, lists.title), ('4', 'Lists'));
      expect(lists.has(PlayActivity.puzzles), isTrue);
      expect(lists.has(PlayActivity.film), isFalse);
    });

    test('no limit', () {
      expect(PlayOverview.fromJson(playJson(left: null)).freeRoundsLeft, null);
    });

    test('a round of puzzles; one the app cannot read keeps its place', () {
      final start = PlayStart.fromJson(
        startJson(
          solved: 2,
          firstTime: 1,
          finishFirst: true,
          cards: [
            quizCard,
            {'id': '9', 'type': 'hologram', 'skill': '', 'value': {}},
            tapCard,
          ],
        ),
      );
      expect((start.freeRoundsLeft, start.finishFirst), (7, true));
      final round = start.round!;
      expect((round.id, round.activity), ('round-1', PlayActivity.puzzles));
      expect((round.solved, round.firstTime, round.length), (2, 1, 3));
      expect(round.cards, [isA<QuizCard>(), isNull, isA<PuzzleCard>()]);
      expect(round.film, isNull);
    });

    test('a film', () {
      final start = PlayStart.fromJson({
        'free_rounds_left': null,
        'finish_first': false,
        'round': {
          'id': 'f',
          'activity': 'film',
          'subject': '3',
          'solved': 0,
          'first_time': 0,
          'length': 1,
          'cards': <dynamic>[],
          'film': filmJson,
        },
      });
      expect(start.round!.activity, PlayActivity.film);
      final film = start.round!.film!;
      expect(film.stopAt, const Duration(milliseconds: 12500));
      expect((film.question, film.correct), ('Which tag?', 1));
      expect(film.options, ['ul', 'ol']);
      expect(film.transcript, ['Alto: Look at this.']);
      expect(film.endingTranscript, ['Alto: That is it.']);
      expect(film.wrongHint, 'Look at the dots.');
      expect(film.src, 'http://fake.local/media/list.mp4');
    });

    test('nothing to play', () {
      final start = PlayStart.fromJson({
        'free_rounds_left': 0,
        'finish_first': false,
        'round': null,
      });
      expect((start.round, start.freeRoundsLeft), (null, 0));
    });
  });

  test('starts what was asked for', () async {
    final api = FakePlayApi(starts: [startJson()]);
    final start = await progressOf(api).start(PlayActivity.film, '4');
    expect(api.started, [
      {'activity': 'film', 'subject': '4'},
    ]);
    expect(start.round!.id, 'round-1');
  });

  test("a report gives the server's number", () async {
    final api = FakePlayApi();
    expect(await finish(progressOf(api)), 6);
    expect(api.reports, [(round: 'round-1', solved: 5, firstTime: 4)]);
    api.leftAfter = null;
    expect(await finish(progressOf(api)), null);
  });

  test('a failed finish counts on the phone, and is sent after 2 seconds', () {
    fakeAsync((async) {
      final api = FakePlayApi()..reportErrors.add(_offline);
      int? left;
      finish(progressOf(api)).then((value) => left = value);
      async.elapse(const Duration(seconds: 1));
      expect((left, api.reports.length), (6, 1));
      async.elapse(const Duration(seconds: 2));
      expect(api.reports, hasLength(2));
      async.elapse(const Duration(minutes: 5));
      expect(api.reports, hasLength(2));
    });
  });

  test('a report is waited for, but only 5 seconds', () {
    fakeAsync((async) {
      final api = FakePlayApi()..reportGate = Completer();
      int? left;
      finish(progressOf(api)).then((value) => left = value);
      async.elapse(const Duration(seconds: 4));
      expect(left, isNull);
      async.elapse(const Duration(seconds: 2));
      expect(left, 6);
    });
  });

  test('only the newest failed report of a round is sent again', () {
    fakeAsync((async) {
      final api = FakePlayApi()..reportErrors.addAll([_offline, _offline]);
      final progress = progressOf(api);
      for (final solved in [1, 2]) {
        progress.report(round(), solved: solved, firstTime: 0, leftBefore: 7);
        async.flushMicrotasks();
      }
      async.elapse(const Duration(minutes: 5));
      expect([for (final sent in api.reports) sent.solved], [1, 2, 2]);
    });
  });

  test('a finish that never got through is sent by the next app', () {
    fakeAsync((async) {
      final broken = FakePlayApi()
        ..reportErrors.addAll([for (var i = 0; i < 9; i++) _offline]);
      final before = progressOf(broken);
      finish(before);
      async.elapse(const Duration(minutes: 5));
      before.dispose();

      final api = FakePlayApi();
      progressOf(api).settle();
      async.elapse(const Duration(seconds: 1));
      expect(api.reports, [(round: 'round-1', solved: 5, firstTime: 4)]);

      // Sent, so it is not kept.
      final later = FakePlayApi();
      progressOf(later).settle();
      async.elapse(const Duration(seconds: 1));
      expect(later.reports, isEmpty);
    });
  });

  test("another member never sends it, and it stays the first one's", () {
    fakeAsync((async) {
      var viewer = '1';
      final api = FakePlayApi()..reportErrors.add(_offline);
      final progress = RoundProgress(api, viewer: () => viewer);
      finish(progress);
      async.elapse(const Duration(seconds: 1));
      viewer = '2';
      progress.settle();
      async.elapse(const Duration(minutes: 5));
      expect(api.reports, hasLength(1));
      progress.dispose();

      final others = FakePlayApi();
      progressOf(others, viewer: '2')
        ..settle()
        ..report(round(id: 'theirs'), solved: 5, firstTime: 5, leftBefore: 9);
      async.elapse(const Duration(seconds: 1));
      expect(others.reports.single.round, 'theirs');

      final own = FakePlayApi();
      progressOf(own).settle();
      async.elapse(const Duration(seconds: 1));
      expect(own.reports.single.round, 'round-1');
    });
  });

  test('what the server refused is dropped, but not after a 429', () {
    fakeAsync((async) {
      for (final (status, sent) in [(404, 1), (429, 2)]) {
        final api = FakePlayApi()
          ..reportErrors.add(ApiException('No', statusCode: status));
        final progress = progressOf(api);
        int? left;
        finish(progress).then((value) => left = value);
        async.elapse(const Duration(minutes: 5));
        progress.settle();
        async.elapse(const Duration(seconds: 1));
        expect(api.reports, hasLength(sent), reason: '$status');
        // A round the server does not know took nothing.
        expect(left, status == 404 ? 7 : 6);
      }
    });
  });

  test('a finish outlives a sign-in that has run out', () async {
    final api = FakePlayApi()
      ..reportErrors.add(ApiException('Sign in again', statusCode: 401));
    String? viewer = '1';
    final progress = RoundProgress(api, viewer: () => viewer);
    final left = await finish(progress);
    expect(left, 6);
    viewer = null;
    await progress.settle();
    expect(api.reports, hasLength(1));
    progress.dispose();

    // The app was closed in the meantime.
    final later = FakePlayApi();
    await progressOf(later).settle();
    expect(later.reports.single.round, 'round-1');
  });

  test('a start sends a waiting finish first', () async {
    final api = FakePlayApi(starts: [startJson(id: 'round-2')])
      ..reportErrors.add(_offline);
    final progress = progressOf(api);
    await finish(progress);
    final start = await progress.start(PlayActivity.puzzles, 'mix');
    expect(api.reports, hasLength(2));
    expect(start.round!.id, 'round-2');
    progress.dispose();
  });

  test('the round just played is never handed out again', () async {
    final api = FakePlayApi(starts: [startJson()])
      ..reportErrors.addAll([_offline, _offline]);
    final progress = progressOf(api);
    await finish(progress);
    await expectLater(
      progress.start(PlayActivity.puzzles, 'mix'),
      throwsA(isA<ApiException>()),
    );
    progress.dispose();
  });

  test('storage that fails stops nothing', () async {
    FlutterSecureStorage.setMockInitialValues({
      'practice_unsent_rounds': 'not json',
    });
    final api = FakePlayApi();
    await progressOf(api).settle();
    expect(await finish(progressOf(api)), 6);
  });

  test('storage that never answers holds nothing up for long', () {
    fakeAsync((async) {
      final api = FakePlayApi(starts: [startJson()]);
      final progress = RoundProgress(
        api,
        viewer: () => '1',
        storage: _SilentStorage(),
      );
      PlayStart? start;
      progress
          .start(PlayActivity.puzzles, 'mix')
          .then((value) => start = value);
      async.elapse(const Duration(seconds: 6));
      expect(start, isNotNull);
    });
  });

  test('the overview counts finishes the server has not seen', () async {
    final api = FakePlayApi()..reportErrors.addAll([_offline, _offline]);
    final container = ProviderContainer(
      retry: (_, _) => null,
      overrides: [
        apiServiceProvider.overrideWithValue(api),
        forumViewerProvider.overrideWithValue('1'),
      ],
    );
    addTearDown(container.dispose);
    await finish(container.read(roundProgressProvider));
    container.listen(playOverviewProvider('1'), (_, _) {});
    final overview = await container.read(playOverviewProvider('1').future);
    expect(overview.freeRoundsLeft, 6);
  });

  test('the subject is Mix until another is chosen', () {
    final container = ProviderContainer();
    addTearDown(container.dispose);
    expect(container.read(playSubjectChoiceProvider), 'mix');
    container.read(playSubjectChoiceProvider.notifier).choose('4');
    expect(container.read(playSubjectChoiceProvider), '4');
  });
}
