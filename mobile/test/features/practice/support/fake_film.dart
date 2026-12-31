import 'dart:async';

import 'package:flutter/material.dart';
import 'package:learning_studio_mobile/features/practice/services/film_player.dart';

/// A film with no picture. [at] is where it is: tests move it by hand, or it
/// [moves] a little each time it is asked.
class FakeFilm extends ChangeNotifier implements FilmSource {
  FakeFilm({
    this.aspectRatio = 16 / 9,
    this.captionText = _none,
    this.openGate,
    this.openError,
    this.moves = false,
  });

  final bool moves;

  static Future<String> _none() async => '';

  /// What was asked of it, in order.
  final List<String> calls = [];
  final Future<String> Function() captionText;
  final Completer<void>? openGate;
  final Object? openError;

  /// Thrown by the next play.
  Object? playError;
  Duration at = Duration.zero;
  bool isDisposed = false;

  @override
  final double aspectRatio;
  @override
  Duration duration = const Duration(seconds: 20);
  @override
  bool isPlaying = false;
  @override
  bool isBuffering = false;
  @override
  bool isCompleted = false;
  @override
  bool hasError = false;

  /// The phone changes something by itself.
  void change(VoidCallback what) {
    what();
    notifyListeners();
  }

  @override
  Future<void> open() async {
    calls.add('open');
    await openGate?.future;
    if (openError case final error?) throw error;
  }

  @override
  Future<String> captions() => captionText();

  @override
  Future<Duration?> position() async =>
      moves && isPlaying ? at += const Duration(milliseconds: 1) : at;

  @override
  Future<void> play() async {
    calls.add('play');
    if (playError case final error?) throw error;
    change(() => isPlaying = true);
  }

  @override
  Future<void> pause() async {
    calls.add('pause');
    if (!isDisposed) change(() => isPlaying = false);
  }

  @override
  Future<void> seekTo(Duration position) async {
    calls.add('seek ${position.inMilliseconds}');
    at = position;
  }

  @override
  Widget picture() => const ColoredBox(color: Color(0xFF223344));

  @override
  void dispose() {
    isDisposed = true;
    // A video closes a moment later too, so its own listener may close it.
    scheduleMicrotask(super.dispose);
  }
}
