import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/semantics.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_spacing.dart';
import '../models/play.dart';
import '../services/film_captions.dart';
import '../services/film_player.dart';
import '../services/play_service.dart';
import '../services/play_sounds.dart';
import '../services/video_film.dart';
import '../widgets/film_question.dart';
import '../widgets/film_stage.dart';
import '../widgets/practice_parts.dart';
import '../widgets/question_view.dart';
import 'round_screen.dart' show OnRoundFinished;

/// A round's film: it stops for its question, and ends once that is answered.
class FilmRoundScreen extends ConsumerStatefulWidget {
  const FilmRoundScreen({
    super.key,
    required this.round,
    required this.leftBefore,
    required this.finishFirst,
    required this.onClose,
    required this.onFinished,
  });

  final PlayRound round;

  /// The free rounds left before this one is finished.
  final int? leftBefore;

  /// It is not the round that was asked for.
  final bool finishFirst;
  final VoidCallback onClose;
  final OnRoundFinished onFinished;

  @override
  ConsumerState<FilmRoundScreen> createState() => _FilmRoundScreenState();
}

class _FilmRoundScreenState extends ConsumerState<FilmRoundScreen> {
  /// How long the right answer stands before the film goes on. The sound that
  /// goes with it fits in.
  static const _moment = Duration(milliseconds: 900);

  /// Null when the server had no film to send.
  FilmPlayer? _player;
  late final AppLifecycleListener _app;
  final _questionKey = GlobalKey();

  FilmStage _stage = FilmStage.loading;

  /// The wrong answers given.
  final Set<int> _wrong = {};
  bool _isRight = false;
  bool _isShown = false;
  Timer? _going;

  /// The report that the round is finished.
  Future<int?>? _finishing;

  bool get _isSettled => _isRight || _isShown;

  bool get _isInFront =>
      (WidgetsBinding.instance.lifecycleState ?? AppLifecycleState.resumed) ==
      AppLifecycleState.resumed;

  @override
  void initState() {
    super.initState();
    _app = AppLifecycleListener(
      onStateChange: (state) {
        if (state != AppLifecycleState.resumed) _player?.pause();
      },
    );
    final film = widget.round.film;
    if (film == null) return;
    unawaited(ref.read(filmCaptionsProvider.notifier).ask());
    final player = _player = FilmPlayer(
      film,
      source: ref.read(filmSourceProvider),
    );
    player.addListener(_onPlayer);
    unawaited(player.load());
  }

  @override
  void dispose() {
    _going?.cancel();
    _app.dispose();
    _player?.dispose();
    super.dispose();
  }

  void _onPlayer() {
    final stage = _player!.stage;
    if (stage == _stage) return;
    _stage = stage;
    switch (stage) {
      case FilmStage.ready:
        // The tap that opened it was for playing it.
        if (_isInFront && !MediaQuery.disableAnimationsOf(context)) {
          _player!.play();
        }
      case FilmStage.asking:
        WidgetsBinding.instance.addPostFrameCallback((_) => _readOut());
      case FilmStage.ending:
        _report();
      case FilmStage.ended:
        _report();
        unawaited(_finish());
      default:
    }
  }

  /// Someone who does not see the film stop hears the question.
  void _readOut() {
    final question = _questionKey.currentContext;
    if (!mounted || question == null) return;
    unawaited(
      SemanticsService.sendAnnouncement(
        View.of(context),
        _player!.film.question.replaceAll('`', ''),
        Directionality.of(context),
      ),
    );
    question.findRenderObject()?.sendSemanticsEvent(const FocusSemanticEvent());
  }

  void _answer(int index) {
    if (_isSettled || _wrong.contains(index)) return;
    final isRight = index == _player!.film.correct;
    playEffect(ref, isRight ? PlaySound.right : PlaySound.wrong);
    setState(() => isRight ? _isRight = true : _wrong.add(index));
    if (isRight) _going = Timer(_moment, _goOn);
  }

  void _showMe() {
    if (_isSettled) return;
    setState(() => _isShown = true);
    _goOn();
  }

  void _goOn() {
    _player!.playEnding();
    if (!_isInFront) _player!.pause();
  }

  void _report() => _finishing ??= ref
      .read(roundProgressProvider)
      .report(
        widget.round,
        solved: widget.round.length,
        firstTime: _isRight && _wrong.isEmpty ? 1 : 0,
        leftBefore: widget.leftBefore,
      );

  Future<void> _finish() async {
    final left = await _finishing;
    if (!mounted) return;
    playEffect(ref, PlaySound.done);
    widget.onFinished(
      _isShown
          ? 'Now you know'
          : _wrong.isEmpty
          ? 'Got it'
          : 'Got there',
      left,
    );
  }

  @override
  Widget build(BuildContext context) {
    final player = _player;
    if (player == null) return _failed(null);
    return ListenableBuilder(
      listenable: player,
      builder: (context, _) {
        if (player.stage == FilmStage.failed) return _failed(player.load);
        final isAsking = player.stage == FilmStage.asking;
        return FilmView(
          player: player,
          onClose: widget.onClose,
          note: widget.finishFirst && !isAsking && !_isSettled
              ? 'Finish this one first'
              : null,
          question: isAsking
              ? FilmQuestion(
                  key: const Key('film-question'),
                  titleKey: _questionKey,
                  film: player.film,
                  wrong: _wrong,
                  isRight: _isRight,
                  onAnswer: _answer,
                  onShowMe: _showMe,
                )
              : null,
        );
      },
    );
  }

  Widget _failed(VoidCallback? onRetry) => PracticePage(
    onClose: widget.onClose,
    child: CentredScroll(
      child: PracticeMessage(
        title: 'The film could not be played',
        action: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: AppSpacing.sm,
          children: [
            if (onRetry != null)
              FilledButton(onPressed: onRetry, child: const Text('Try again')),
            OutlinedButton(
              onPressed: widget.onClose,
              child: const Text('Close'),
            ),
          ],
        ),
      ),
    ),
  );
}
