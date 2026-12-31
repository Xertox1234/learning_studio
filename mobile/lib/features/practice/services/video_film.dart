import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:video_player/video_player.dart';

import '../models/play.dart';
import 'film_player.dart';
import 'play_sounds.dart';

/// Opens films. A test gives films without a video.
final filmSourceProvider = Provider<FilmSource Function(PlayFilm)>((ref) {
  final sounds = ref.watch(soundPlayerProvider);
  return (film) => VideoFilm(film, sounds);
});

/// A film from its address.
class VideoFilm implements FilmSource {
  VideoFilm(this._film, this._sounds)
    : _video = VideoPlayerController.networkUrl(
        Uri.parse(_film.src),
        videoPlayerOptions: VideoPlayerOptions(
          mixWithOthers: false,
          // Without this the package pauses it in the background, and plays it
          // again when the app comes back. The screen does the pausing.
          allowBackgroundPlayback: true,
        ),
      );

  static const _screen = MethodChannel('learning_studio/screen');
  static const _longestWait = Duration(seconds: 10);

  final PlayFilm _film;
  final SoundPlayer _sounds;
  final VideoPlayerController _video;
  bool _isDisposed = false;

  @override
  Future<void> open() => _video.initialize();

  /// Not through the app's own API client: the files can be on another server,
  /// which has no business with the member's token.
  @override
  Future<String> captions() async {
    if (_film.captions.isEmpty) return '';
    final dio = Dio(
      BaseOptions(
        connectTimeout: _longestWait,
        receiveTimeout: _longestWait,
        responseType: ResponseType.plain,
      ),
    );
    try {
      return (await dio.get<String>(_film.captions)).data ?? '';
    } finally {
      dio.close();
    }
  }

  @override
  double get aspectRatio => _video.value.aspectRatio;
  @override
  Duration get duration => _video.value.duration;
  @override
  bool get isPlaying => _video.value.isPlaying;
  @override
  bool get isBuffering => _video.value.isBuffering;
  @override
  bool get isCompleted => _video.value.isCompleted;
  @override
  bool get hasError => _video.value.hasError;

  @override
  Future<Duration?> position() => _video.position;

  @override
  Future<void> play() async {
    await _sounds.setFilmPlaying(true);
    if (_isDisposed) return;
    unawaited(_stayOn(true));
    await _video.play();
  }

  @override
  Future<void> pause() async {
    await _video.pause();
    unawaited(_stayOn(false));
    await _sounds.setFilmPlaying(false);
  }

  @override
  Future<void> seekTo(Duration position) => _video.seekTo(position);

  @override
  Widget picture() => VideoPlayer(_video);

  @override
  void addListener(VoidCallback listener) => _video.addListener(listener);
  @override
  void removeListener(VoidCallback listener) => _video.removeListener(listener);

  @override
  void dispose() {
    _isDisposed = true;
    // It waits for a video that is still opening.
    _video.dispose().ignore();
    unawaited(_stayOn(false));
    unawaited(_sounds.setFilmPlaying(false));
  }

  /// Nobody touches the phone during a film, which would turn its screen off.
  /// The video package sees to that on an iPhone only.
  static Future<void> _stayOn(bool on) async {
    if (defaultTargetPlatform != TargetPlatform.android) return;
    try {
      await _screen.invokeMethod<void>('stayOn', on);
    } catch (error) {
      debugPrint('[PRACTICE] The screen may turn off: $error');
    }
  }
}
