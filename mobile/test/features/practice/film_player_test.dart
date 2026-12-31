import 'dart:async';

import 'package:fake_async/fake_async.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/models/play.dart';
import 'package:learning_studio_mobile/features/practice/services/film_player.dart';

import 'support/fake_film.dart';
import 'support/practice_fixtures.dart';

const _vtt = '''
WEBVTT

00:00:01.000 --> 00:00:03.000
Look at
this.

00:00:13.000 --> 00:00:15.000
That is it.
''';

void main() {
  /// Runs [body] with a player of a film that stops at 12.5 s and is 20 s long.
  void run(
    void Function(FakeAsync time, FilmPlayer player, List<FakeFilm> films)
    body, {
    FakeFilm Function(int number)? film,
    bool isLoaded = true,
  }) => fakeAsync((time) {
    final films = <FakeFilm>[];
    final player = FilmPlayer(
      PlayFilm.fromJson(filmJson),
      source: (_) {
        films.add(film?.call(films.length) ?? FakeFilm());
        return films.last;
      },
    );
    unawaited(player.load());
    if (isLoaded) time.flushMicrotasks();
    body(time, player, films);
    if (!films.last.isDisposed) player.dispose();
    time.elapse(const Duration(seconds: 1));
    expect(time.pendingTimers, isEmpty);
  });

  /// Moves the film to [seconds] and gives the player time to see it.
  void goTo(FakeAsync time, FakeFilm film, double seconds) {
    film.at = Duration(milliseconds: (seconds * 1000).round());
    time.elapse(const Duration(milliseconds: 60));
  }

  test('from the start, to its question, to its end', () {
    run((time, player, films) {
      final stages = <FilmStage>[];
      player.addListener(() {
        if (stages.isEmpty || stages.last != player.stage) {
          stages.add(player.stage);
        }
      });
      expect(player.stage, FilmStage.ready);
      player.play();
      goTo(time, films.single, 12.4);
      player.pause();
      time.flushMicrotasks();
      expect(films.single.isPlaying, isFalse);
      player.play();
      goTo(time, films.single, 12.5);
      expect(films.single.isPlaying, isFalse);
      player.playEnding();
      goTo(time, films.single, 16);
      expect(films.single.isPlaying, isTrue);
      goTo(time, films.single, 20);
      expect(films.single.isPlaying, isFalse);
      expect(stages, [
        FilmStage.playing,
        FilmStage.paused,
        FilmStage.playing,
        FilmStage.asking,
        FilmStage.ending,
        FilmStage.ended,
      ]);
    });
  });

  test('is loading until it is open', () {
    late Completer<void> gate;
    run(film: (_) => FakeFilm(openGate: gate = Completer()), (
      time,
      player,
      films,
    ) {
      expect(player.stage, FilmStage.loading);
      player.play();
      expect(player.stage, FilmStage.loading);
      gate.complete();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.ready);
      expect(player.aspectRatio, 16 / 9);
    });
  });

  test('a jump past the stop is brought back to it', () {
    run((time, player, films) {
      player.play();
      goTo(time, films.single, 14);
      expect(player.stage, FilmStage.asking);
      expect(films.single.at, const Duration(milliseconds: 12500));
    });
  });

  test('a film that ends before its stop asks all the same', () {
    run((time, player, films) {
      films.single.duration = const Duration(seconds: 10);
      player.play();
      films.single.isCompleted = true;
      goTo(time, films.single, 10);
      expect(player.stage, FilmStage.asking);
      // There is no ending, and playing on would start from the beginning.
      player.playEnding();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.ended);
      expect(films.single.calls.where((call) => call == 'play'), hasLength(1));
    });
  });

  test('only the ending leaves the question', () {
    run((time, player, films) {
      player.playEnding();
      expect(player.stage, FilmStage.ready);
      player.skipToQuestion();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.asking);
      expect(films.single.at, const Duration(milliseconds: 12500));
      player
        ..play()
        ..pause()
        ..skipToQuestion();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.asking);
      expect(films.single.calls, isNot(contains('play')));
      player
        ..playEnding()
        ..skipToQuestion();
      expect(player.stage, FilmStage.ending);
    });
  });

  test('a pause in the ending goes on with the ending', () {
    run((time, player, films) {
      player
        ..skipToQuestion()
        ..playEnding()
        ..pause();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.paused);
      player.play();
      expect(player.stage, FilmStage.ending);
    });
  });

  for (final (name, bring) in [
    ('ready', (FilmPlayer player) {}),
    (
      'paused',
      (FilmPlayer player) => player
        ..play()
        ..pause(),
    ),
    ('asking', (FilmPlayer player) => player.skipToQuestion()),
  ]) {
    test('a film that starts by itself while $name is stopped', () {
      run((time, player, films) {
        bring(player);
        time.flushMicrotasks();
        final stage = player.stage;
        films.single.change(() => films.single.isPlaying = true);
        time.flushMicrotasks();
        expect(films.single.isPlaying, isFalse);
        expect(player.stage, stage);
      });
    });
  }

  test('a film that the phone stops is paused, one that loads is not', () {
    run((time, player, films) {
      final film = films.single;
      player.play();
      goTo(time, film, 1);
      film.change(() {
        film
          ..isPlaying = false
          ..isBuffering = true;
      });
      time.elapse(const Duration(seconds: 1));
      expect(player.stage, FilmStage.playing);
      expect(player.isWaiting, isTrue);
      film.change(() {
        film
          ..isPlaying = true
          ..isBuffering = false;
      });
      goTo(time, film, 2);
      expect(player.isWaiting, isFalse);
      film.change(() => film.isPlaying = false); // a call comes in
      time.elapse(const Duration(seconds: 1));
      expect(player.stage, FilmStage.paused);
    });
  });

  group('captions', () {
    test('follow the film', () {
      run(film: (_) => FakeFilm(captionText: () async => _vtt), (
        time,
        player,
        films,
      ) {
        player.play();
        goTo(time, films.single, 0.5);
        expect(player.caption, '');
        goTo(time, films.single, 1.5);
        expect(player.caption, 'Look at this.');
        goTo(time, films.single, 4);
        expect(player.caption, '');
        player
          ..skipToQuestion()
          ..playEnding();
        time.flushMicrotasks();
        goTo(time, films.single, 14);
        expect(player.caption, 'That is it.');
      });
    });

    test('that are missing do not stop the film', () {
      run(
        film: (_) => FakeFilm(captionText: () async => throw Exception('404')),
        (time, player, films) {
          expect(player.stage, FilmStage.ready);
          player.play();
          goTo(time, films.single, 1.5);
          expect(player.caption, '');
          expect(player.stage, FilmStage.playing);
        },
      );
    });
  });

  test('a film that does not open can be tried again', () {
    run(
      film: (number) =>
          FakeFilm(openError: number == 0 ? Exception('offline') : null),
      (time, player, films) {
        expect(player.stage, FilmStage.failed);
        unawaited(player.load());
        expect(player.stage, FilmStage.loading);
        time.flushMicrotasks();
        expect(player.stage, FilmStage.ready);
        expect(films, hasLength(2));
        expect(films.first.isDisposed, isTrue);
      },
    );
  });

  test('a film that never answers has failed', () {
    run(film: (_) => FakeFilm(openGate: Completer()), (time, player, films) {
      time.elapse(const Duration(seconds: 31));
      expect(player.stage, FilmStage.failed);
    });
  });

  test('an error before the question fails, one in the ending ends it', () {
    void fail(FakeFilm film) => film.change(() => film.hasError = true);
    run((time, player, films) {
      player.play();
      time.flushMicrotasks();
      fail(films.single);
      expect(player.stage, FilmStage.failed);
    });
    run((time, player, films) {
      player.skipToQuestion();
      time.flushMicrotasks();
      // The question can still be answered.
      fail(films.single);
      expect(player.stage, FilmStage.asking);
      player.playEnding();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.ended);
    });
    run((time, player, films) {
      player.skipToQuestion();
      films.single.playError = Exception('no');
      player.playEnding();
      time.flushMicrotasks();
      expect(player.stage, FilmStage.ended);
    });
  });

  test('can be closed at any moment', () {
    late Completer<void> gate;
    run(film: (_) => FakeFilm(openGate: gate = Completer()), (
      time,
      player,
      films,
    ) {
      player.dispose();
      gate.complete();
      time.flushMicrotasks();
      expect(films.single.isDisposed, isTrue);
    });
    run((time, player, films) {
      player
        ..play()
        ..dispose();
      time.flushMicrotasks();
      expect(films.single.calls, isNot(contains('play')));
    });
  });

  test('a film that fails is let go, so that the phone may sleep', () {
    // While it plays,
    run((time, player, films) {
      player.play();
      time.flushMicrotasks();
      films.single.change(() => films.single.hasError = true);
      time.flushMicrotasks();
      expect(player.stage, FilmStage.failed);
      expect(films.single.isDisposed, isTrue);
      // and it can be opened again.
      unawaited(player.load());
      time.flushMicrotasks();
      expect(player.stage, FilmStage.ready);
      expect(films, hasLength(2));
    });
    // and when it does not open.
    run((time, player, films) {
      expect(player.stage, FilmStage.failed);
      expect(films.single.isDisposed, isTrue);
    }, film: (_) => FakeFilm(openError: Exception('offline')));
  });
}
