import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/play_sounds.dart';

import 'support/fake_audio.dart';

/// Time for [count] frames, in which the phone can answer as often.
Future<void> _frames(WidgetTester tester, int count) async {
  for (var i = 0; i < count; i++) {
    await tester.pump(const Duration(milliseconds: 16));
  }
}

void main() {
  // One test: the sound package starts once, and would wait for ever for a
  // clock that a test before this one has taken with it.
  testWidgets("a film has the iPhone's one audio session to itself", (
    tester,
  ) async {
    final sessions = <String>[];
    fakePhoneSounds(tester, onContext: sessions.add);

    Future<List<String>> film() async {
      sessions.clear();
      final container = ProviderContainer();
      final player = container.read(soundPlayerProvider);
      // Before the effects have loaded, which sets the session as well.
      unawaited(player.setFilmPlaying(true));
      await _frames(tester, 20);
      final playing = sessions.last;
      unawaited(player.setFilmPlaying(false));
      await _frames(tester, 20);
      container.dispose();
      await tester.pump(const Duration(seconds: 1));
      return [playing, sessions.last];
    }

    debugDefaultTargetPlatformOverride = TargetPlatform.iOS;
    expect(await film(), ['playback', 'ambient']);
    // Another film: heard on a silent phone again.
    expect(await film(), ['playback', 'ambient']);

    // When an effect ends the package turns the session off, so a film waits.
    final container = ProviderContainer();
    final player = container.read(soundPlayerProvider);
    unawaited(player.play(PlaySound.right));
    await _frames(tester, 10);
    sessions.clear();
    unawaited(player.setFilmPlaying(true));
    await _frames(tester, 30);
    expect(sessions, isEmpty);
    await _frames(tester, 40);
    expect(sessions, ['playback']);
    container.dispose();
    await tester.pump(const Duration(seconds: 1));

    // On Android each player has its own.
    debugDefaultTargetPlatformOverride = TargetPlatform.android;
    expect(await film(), ['none', 'none']);
    debugDefaultTargetPlatformOverride = null;
  });
}
