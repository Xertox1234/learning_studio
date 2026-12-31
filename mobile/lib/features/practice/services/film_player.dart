import 'dart:async';

import 'package:flutter/widgets.dart';
import 'package:video_player/video_player.dart';

import '../models/play.dart';

/// Where a film is. [asking] is its stop, and [ending] what comes after it.
enum FilmStage {
  loading,
  ready,
  playing,
  paused,
  asking,
  ending,
  ended,
  failed,
}

/// What a [FilmPlayer] needs of a video, so that a test can do without one.
abstract class FilmSource implements Listenable {
  Future<void> open();

  /// The text of the captions' file.
  Future<String> captions();

  /// Width by height, once it is open.
  double get aspectRatio;
  Duration get duration;

  /// The phone changes these too: for a call, or a slow connection.
  bool get isPlaying;
  bool get isBuffering;
  bool get isCompleted;
  bool get hasError;

  Future<Duration?> position();
  Future<void> play();
  Future<void> pause();
  Future<void> seekTo(Duration position);

  /// What the film shows now.
  Widget picture();
  void dispose();
}

/// Plays a film up to its question, waits there, and plays the ending.
class FilmPlayer extends ChangeNotifier {
  FilmPlayer(this.film, {required FilmSource Function(PlayFilm) source})
    : _open = source;

  static const _longestLoad = Duration(seconds: 30);

  /// The video's own updates are too far apart to stop at the right picture.
  static const _lookEvery = Duration(milliseconds: 50);

  /// Looks in a row without a move: half a second.
  static const _looksToWait = 10;

  /// Looks in a row at a film that stands still for no reason of its own.
  static const _looksToPause = 4;

  final PlayFilm film;
  final FilmSource Function(PlayFilm) _open;

  /// Null before the first [load], after a failure and after [dispose].
  FilmSource? _source;
  FilmStage _stage = FilmStage.loading;
  List<Caption> _captions = const [];
  String _caption = '';
  Duration _position = Duration.zero;

  /// The question is behind us.
  bool _isAnswered = false;

  Timer? _timer;
  bool _isLooking = false;
  bool _hasStarted = false;
  int _stillLooks = 0;
  int _stoppedLooks = 0;

  /// The video is asked for one thing after another.
  Future<void> _last = Future.value();

  FilmStage get stage => _stage;
  double get aspectRatio => _source?.aspectRatio ?? 1;

  /// What is being said, or nothing.
  String get caption => _caption;

  /// It should play, but its next pictures are not there yet.
  bool get isWaiting => _isRunning && _stillLooks >= _looksToWait;

  Widget? get picture => switch (_stage) {
    FilmStage.loading || FilmStage.failed => null,
    _ => _source?.picture(),
  };

  /// The question is still ahead.
  bool get canSkip =>
      !_isAnswered &&
      (_isRunning || _stage == FilmStage.ready || _stage == FilmStage.paused);

  bool get _isRunning =>
      _stage == FilmStage.playing || _stage == FilmStage.ending;

  /// Opens the film, or opens it again after it failed.
  Future<void> load() async {
    if (_source != null) return;
    final source = _source = _open(film);
    _position = Duration.zero;
    _isAnswered = false;
    if (_stage != FilmStage.loading) _go(FilmStage.loading);
    source.addListener(_onChange);
    unawaited(_loadCaptions(source));
    try {
      await source.open().timeout(_longestLoad);
    } catch (error) {
      debugPrint('[PRACTICE] A film did not open: $error');
      if (_source == source) _fail();
      return;
    }
    if (_source == source && _stage == FilmStage.loading) _go(FilmStage.ready);
  }

  void play() {
    if (_stage != FilmStage.ready && _stage != FilmStage.paused) return;
    _start(_isAnswered ? FilmStage.ending : FilmStage.playing);
  }

  void pause() {
    if (!_isRunning) return;
    _go(FilmStage.paused);
    _ask((source) => source.pause());
  }

  void skipToQuestion() {
    if (canSkip) _stop();
  }

  /// Goes on after the question.
  void playEnding() {
    if (_stage != FilmStage.asking) return;
    _isAnswered = true;
    final source = _source!;
    // From its end a video would start again.
    if (source.hasError || source.duration <= film.stopAt) return _finish();
    _start(FilmStage.ending);
  }

  void _start(FilmStage stage) {
    _hasStarted = false;
    _go(stage);
    _ask((source) => source.play());
  }

  void _stop() {
    _go(FilmStage.asking);
    _ask((source) async {
      await source.pause();
      await source.seekTo(film.stopAt);
    });
  }

  void _finish() {
    _go(FilmStage.ended);
    _ask((source) => source.pause());
  }

  void _go(FilmStage stage) {
    _stage = stage;
    _stillLooks = _stoppedLooks = 0;
    _timer?.cancel();
    _timer = _isRunning ? Timer.periodic(_lookEvery, (_) => _look()) : null;
    notifyListeners();
  }

  void _ask(Future<void> Function(FilmSource source) command) {
    final source = _source;
    _last = _last.then((_) async {
      if (source == null || _source != source) return;
      try {
        await command(source);
      } catch (error) {
        debugPrint('[PRACTICE] A film did not obey: $error');
        if (_source == source) _onError();
      }
    });
  }

  /// The round counts from the ending on, so an error there only cuts it short.
  void _onError() {
    if (_isAnswered) {
      if (_stage != FilmStage.ended) _go(FilmStage.ended);
    } else if (_stage != FilmStage.asking && _stage != FilmStage.failed) {
      _fail();
    }
  }

  /// Lets go of the video, which kept the screen on and other sound away.
  void _fail() {
    _drop();
    _go(FilmStage.failed);
  }

  void _onChange() {
    final source = _source!;
    // Opening it tells of its own error.
    if (_stage == FilmStage.loading) return;
    if (source.hasError) return _onError();
    // Playing on now would run past the question.
    if (source.isPlaying && !_isRunning) _ask((source) => source.pause());
  }

  Future<void> _look() async {
    final source = _source;
    if (_isLooking || source == null) return;
    _isLooking = true;
    Duration? position;
    try {
      position = await source.position();
    } catch (error) {
      debugPrint('[PRACTICE] A film does not say where it is: $error');
    } finally {
      _isLooking = false;
    }
    if (_source != source || !_isRunning) return;
    if (position != null) _onPosition(source, position);
    if (_isRunning) _watch(source);
  }

  void _onPosition(FilmSource source, Duration position) {
    final wasWaiting = isWaiting;
    _stillLooks = position == _position ? _stillLooks + 1 : 0;
    _position = position;
    final caption = _captionAt(position);
    if (caption != _caption || isWaiting != wasWaiting) {
      _caption = caption;
      notifyListeners();
    }
    if (_stage == FilmStage.playing) {
      if (position >= film.stopAt || source.isCompleted) _stop();
    } else if (position >= source.duration || source.isCompleted) {
      _finish();
    }
  }

  /// Pauses when the phone has stopped the film, for a call say.
  void _watch(FilmSource source) {
    if (source.isPlaying) _hasStarted = true;
    final isStopped = _hasStarted && !source.isPlaying && !source.isBuffering;
    _stoppedLooks = isStopped ? _stoppedLooks + 1 : 0;
    if (_stoppedLooks >= _looksToPause) pause();
  }

  Future<void> _loadCaptions(FilmSource source) async {
    try {
      final captions = WebVTTCaptionFile(await source.captions()).captions;
      if (_source == source) _captions = captions;
    } catch (error) {
      debugPrint('[PRACTICE] A film has no captions: $error');
    }
  }

  String _captionAt(Duration position) {
    for (final caption in _captions) {
      if (caption.start <= position && position < caption.end) {
        // Its lines are broken for the width of the film.
        return caption.text.replaceAll(RegExp(r'\s+'), ' ').trim();
      }
    }
    return '';
  }

  void _drop() {
    final source = _source;
    _source = null;
    source
      ?..removeListener(_onChange)
      ..dispose();
  }

  @override
  void dispose() {
    _timer?.cancel();
    _drop();
    super.dispose();
  }
}
