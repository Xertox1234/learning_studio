import 'dart:async';

import 'package:audioplayers/audioplayers.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'play_sounds.g.dart';

/// Where the phone keeps whether the effects are on.
const soundSettingKey = 'practice_sounds';

/// The sounds of practice. They only go along with what the screen shows.
enum PlaySound {
  /// A piece or an answer is tapped.
  tick,

  /// A piece lands in the code, and is taken out of it.
  place,
  lift,
  right,
  wrong,

  /// The last puzzle of a round is solved.
  done;

  /// Below `assets/`.
  String get asset => 'sounds/$name.wav';
}

abstract class SoundPlayer {
  Future<void> play(PlaySound sound);
}

/// Loads the sounds when it is first read, so that the first tap is not late.
final soundPlayerProvider = Provider<SoundPlayer>((ref) {
  final player = _AssetSoundPlayer();
  ref.onDispose(player.dispose);
  return player;
});

class _AssetSoundPlayer implements SoundPlayer {
  _AssetSoundPlayer() {
    for (final sound in PlaySound.values) {
      // Whoever plays the sound hears of a failure.
      _players[sound] = _load(sound)..ignore();
    }
  }

  /// Silent when the phone is, and beside someone's music. It belongs to these
  /// players only: a film has rules of its own.
  static final _context = AudioContext(
    iOS: AudioContextIOS(category: AVAudioSessionCategory.ambient),
    android: const AudioContextAndroid(
      contentType: AndroidContentType.sonification,
      usageType: AndroidUsageType.assistanceSonification,
      audioFocus: AndroidAudioFocus.none,
    ),
  );

  final Map<PlaySound, Future<AudioPlayer>> _players = {};

  static Future<AudioPlayer> _load(PlaySound sound) async {
    final player = AudioPlayer();
    // It asks where the sound is on every frame until the sound ends, and
    // Android never says that a low-latency one has.
    player.positionUpdater = null;
    await player.setPlayerMode(PlayerMode.lowLatency);
    await player.setAudioContext(_context);
    await player.setReleaseMode(ReleaseMode.stop);
    await player.setSource(AssetSource(sound.asset));
    return player;
  }

  @override
  Future<void> play(PlaySound sound) async {
    final player = await _players[sound]!;
    // The sound of a piece landing follows the tap that sent it.
    if (sound == PlaySound.place) {
      await Future<void>.delayed(const Duration(milliseconds: 70));
    }
    // From the start, also when it is still playing.
    await player.stop();
    await player.resume();
  }

  void dispose() {
    for (final player in _players.values) {
      player.then((player) => player.dispose()).ignore();
    }
  }
}

/// Whether the effects are on: at first they are, and also when the stored
/// value can't be read. Films do not follow it.
@Riverpod(keepAlive: true)
class SoundSetting extends _$SoundSetting {
  static const _storage = FlutterSecureStorage();

  /// Set once it is switched, so that a slow first read can't undo it.
  bool _changed = false;

  @override
  bool build() {
    unawaited(_load());
    return true;
  }

  void setEnabled(bool on) {
    _changed = true;
    state = on;
    unawaited(_save(on));
  }

  Future<void> _load() async {
    try {
      final stored = await _storage.read(key: soundSettingKey);
      if (ref.mounted && !_changed && stored == 'off') state = false;
    } catch (error) {
      debugPrint('[PRACTICE] Failed to load the sound setting: $error');
    }
  }

  Future<void> _save(bool on) async {
    try {
      await _storage.write(key: soundSettingKey, value: on ? 'on' : 'off');
    } catch (error) {
      debugPrint('[PRACTICE] Failed to save the sound setting: $error');
    }
  }
}

/// Plays [sound] if the effects are on, and vibrates either way. A phone that
/// can do neither shows no error.
void playEffect(WidgetRef ref, PlaySound sound) {
  if (ref.read(soundSettingProvider)) {
    unawaited(_quietly(() => ref.read(soundPlayerProvider).play(sound)));
  }
  unawaited(_quietly(() => _vibrate(sound)));
}

Future<void> _quietly(Future<void> Function() effect) async {
  try {
    await effect();
  } catch (error) {
    debugPrint('[PRACTICE] An effect failed: $error');
  }
}

Future<void> _vibrate(PlaySound sound) async {
  switch (sound) {
    case PlaySound.tick:
      await HapticFeedback.lightImpact();
    case PlaySound.right || PlaySound.done:
      await HapticFeedback.mediumImpact();
    case PlaySound.wrong:
      await HapticFeedback.lightImpact();
      await Future<void>.delayed(const Duration(milliseconds: 90));
      await HapticFeedback.lightImpact();
    case PlaySound.place || PlaySound.lift:
      break;
  }
}
