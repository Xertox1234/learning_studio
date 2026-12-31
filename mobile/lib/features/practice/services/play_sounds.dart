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

  /// Call with true before a film plays, and with false once it stands still.
  /// Never throws.
  ///
  /// An iPhone has one audio session for the whole app. The effects want it
  /// silent when the phone is, and a film wants it heard.
  Future<void> setFilmPlaying(bool playing);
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

  /// Silent when the phone is, and beside someone's music.
  static final _context = AudioContext(
    iOS: AudioContextIOS(category: AVAudioSessionCategory.ambient),
    android: const AudioContextAndroid(
      contentType: AndroidContentType.sonification,
      usageType: AndroidUsageType.assistanceSonification,
      audioFocus: AndroidAudioFocus.none,
    ),
  );

  /// Heard on a silent phone too, and in place of other sound. The video
  /// package asks for this once, when the first film opens, and the effects
  /// take it back.
  static final _filmContext = AudioContext(
    iOS: AudioContextIOS(category: AVAudioSessionCategory.playback),
  );

  /// About half as loud as the files: at full volume they were too loud on a
  /// real phone.
  static const _volume = 0.35;

  /// Longer than any effect that a film can follow.
  static const _effectLasts = Duration(milliseconds: 900);

  final Map<PlaySound, Future<AudioPlayer>> _players = {};

  /// Runs while an effect may still be playing.
  Future<void> _quiet = Future.value();
  Future<void> _session = Future.value();

  static Future<AudioPlayer> _load(PlaySound sound) async {
    final player = AudioPlayer();
    // It asks where the sound is on every frame until the sound ends, and
    // Android never says that a low-latency one has.
    player.positionUpdater = null;
    await player.setPlayerMode(PlayerMode.lowLatency);
    await player.setAudioContext(_context);
    await player.setReleaseMode(ReleaseMode.stop);
    await player.setVolume(_volume);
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
    _quiet = Future.delayed(_effectLasts);
    await player.resume();
  }

  @override
  Future<void> setFilmPlaying(bool playing) =>
      defaultTargetPlatform == TargetPlatform.iOS
      ? _session = _session.then((_) => _setSession(playing))
      : Future.value(); // each player has its own

  Future<void> _setSession(bool playing) async {
    try {
      // Loading an effect sets the session too.
      for (final player in _players.values) {
        await player.then<void>((_) {}, onError: (_) {});
      }
      // The package turns the session off when its last sound ends, and a film
      // would stop with it.
      if (playing) await _quiet;
      await AudioPlayer.global.setAudioContext(
        playing ? _filmContext : _context,
      );
    } catch (error) {
      debugPrint('[PRACTICE] The audio session was not set: $error');
    }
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
