import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/models/play.dart';
import 'package:learning_studio_mobile/features/practice/services/film_player.dart';
import 'package:learning_studio_mobile/features/practice/services/play_sounds.dart';
import 'package:learning_studio_mobile/features/practice/services/video_film.dart';
import 'package:video_player_platform_interface/video_player_platform_interface.dart';

import 'support/practice_fixtures.dart';

/// The phone's side of the video package. It keeps what it is asked for.
class _FakeVideos extends VideoPlayerPlatform {
  _FakeVideos(this.log);

  final List<String> log;
  final StreamController<VideoEvent> events = StreamController();

  @override
  Future<void> init() async {}
  @override
  Future<int?> createWithOptions(VideoCreationOptions options) async {
    log.add('create ${options.dataSource.uri}');
    events.add(
      VideoEvent(
        eventType: VideoEventType.initialized,
        duration: const Duration(seconds: 20),
        size: const Size(1280, 720),
      ),
    );
    return 1;
  }

  @override
  Stream<VideoEvent> videoEventsFor(int playerId) => events.stream;
  @override
  Future<void> play(int playerId) async => log.add('play');
  @override
  Future<void> pause(int playerId) async => log.add('pause');
  @override
  Future<void> dispose(int playerId) async => log.add('dispose');
  @override
  Future<void> setMixWithOthers(bool mixWithOthers) async =>
      log.add('mix $mixWithOthers');
  @override
  Future<Duration> getPosition(int playerId) async => Duration.zero;
  @override
  Future<void> seekTo(int playerId, Duration position) async {}
  @override
  Future<void> setLooping(int playerId, bool looping) async {}
  @override
  Future<void> setVolume(int playerId, double volume) async {}
  @override
  Future<void> setPlaybackSpeed(int playerId, double speed) async {}
  @override
  Future<void> setPreventsDisplaySleepDuringVideoPlayback(
    int playerId,
    bool preventsDisplaySleepDuringVideoPlayback,
  ) async {}
}

class _Sounds implements SoundPlayer {
  _Sounds(this.log);

  final List<String> log;
  Completer<void>? gate;

  @override
  Future<void> play(PlaySound sound) async {}

  @override
  Future<void> setFilmPlaying(bool playing) async {
    await gate?.future;
    log.add(playing ? 'film sound' : 'effects sound');
  }
}

void main() {
  late List<String> log;
  late _Sounds sounds;
  late VideoFilm film;
  late _FakeVideos videos;

  setUp(() {
    log = [];
    sounds = _Sounds(log);
    final before = VideoPlayerPlatform.instance;
    VideoPlayerPlatform.instance = videos = _FakeVideos(log);
    addTearDown(() => VideoPlayerPlatform.instance = before);
    film = VideoFilm(PlayFilm.fromJson(filmJson), sounds);
  });

  testWidgets('has the sound of the phone while it plays, and no longer', (
    tester,
  ) async {
    await film.open();
    expect(film.aspectRatio, 1280 / 720);
    expect(film.duration, const Duration(seconds: 20));
    await film.play();
    expect(film.isPlaying, isTrue);
    await film.pause();
    expect(film.isPlaying, isFalse);
    expect(log, [
      'mix false',
      'create http://fake.local/media/list.mp4',
      // The package pauses a video that has just opened.
      'pause',
      'film sound',
      'play',
      'pause',
      'effects sound',
    ]);
    film.dispose();
    await tester.pump();
  });

  testWidgets('does not go on by itself when the app comes back', (
    tester,
  ) async {
    await film.open();
    await film.play();
    log.clear();
    for (final state in [
      AppLifecycleState.inactive,
      AppLifecycleState.hidden,
      AppLifecycleState.paused,
      AppLifecycleState.hidden,
      AppLifecycleState.inactive,
      AppLifecycleState.resumed,
    ]) {
      tester.binding.handleAppLifecycleStateChanged(state);
    }
    await tester.pump();
    expect(log, isNot(contains('play')));
    film.dispose();
    await tester.pump();
  });

  test(
    'closed as it starts: it does not play, and gives the sound back',
    () async {
      await film.open();
      log.clear();
      final gate = sounds.gate = Completer();
      final playing = film.play();
      film.dispose();
      gate.complete();
      await playing;
      await pumpEventQueue();
      expect(log, unorderedEquals(['film sound', 'effects sound', 'dispose']));
      expect(
        log.indexOf('effects sound'),
        greaterThan(log.indexOf('film sound')),
      );
    },
  );

  testWidgets('breaks off: the screen may turn off, and the sound is back', (
    tester,
  ) async {
    const screen = MethodChannel('learning_studio/screen');
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(screen, (call) async {
      log.add('${call.method} ${call.arguments}');
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(screen, null));
    final player = FilmPlayer(
      PlayFilm.fromJson({...filmJson, 'captions': ''}),
      source: (film) => VideoFilm(film, sounds),
    );
    await player.load();
    player.play();
    await tester.pump();
    expect(log, contains('stayOn true'));
    log.clear();

    videos.events.addError(
      PlatformException(code: 'VideoError', message: 'offline'),
    );
    await tester.pump();
    // The end of a stream does not follow the test's clock.
    await tester.runAsync(pumpEventQueue);
    expect(player.stage, FilmStage.failed);
    expect(log, unorderedEquals(['stayOn false', 'effects sound', 'dispose']));
    player.dispose();
    await tester.pump();
  });
}
