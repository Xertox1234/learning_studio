import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/routing/app_router.dart';
import '../../../shared/widgets/page_column.dart';
import '../../forum/providers/forum_providers.dart';
import '../models/play.dart';
import '../services/play_service.dart';
import '../widgets/question_view.dart';
import '../widgets/round_end.dart';
import '../widgets/round_starter.dart';
import 'puzzle_round_screen.dart';
import 'session_round_screen.dart';

/// Called when a round is finished: how it went, and the free rounds left.
typedef OnRoundFinished = void Function(String title, int? left);

/// One round after another, each with its end page, or the page that asks to
/// subscribe.
class RoundScreen extends ConsumerStatefulWidget {
  const RoundScreen({super.key, required this.start});

  /// What the first start gave.
  final PlayStart start;

  @override
  ConsumerState<RoundScreen> createState() => _RoundScreenState();
}

class _RoundScreenState extends ConsumerState<RoundScreen> with RoundStarter {
  late PlayStart _start = widget.start;

  /// How the round of [_start] ended.
  ({String title, int? left})? _end;

  void _close() {
    if (context.canPop()) return context.pop();
    ref.invalidate(playOverviewProvider);
    context.go(AppRoutes.practice);
  }

  Future<void> _next(PlayActivity activity, String subject) async {
    final start = await startRound(activity, subject);
    if (start == null || !mounted) return;
    if (start.round == null && start.freeRoundsLeft != 0) return _close();
    setState(() {
      _start = start;
      _end = null;
    });
  }

  /// Starts the activity that [round] was not, if there is any of it.
  VoidCallback? _otherThan(PlayRound round) {
    final overview = ref
        .read(playOverviewProvider(ref.read(forumViewerProvider)))
        .value;
    if (overview == null) return null;
    switch (round.activity) {
      case PlayActivity.puzzles:
        if (!overview.sessions) return null;
        return () => _next(PlayActivity.session, PlaySubject.mix);
      case PlayActivity.session:
        final chosen = overview.chosen(ref.read(playSubjectChoiceProvider));
        if (chosen == null || !chosen.puzzles) return null;
        return () => _next(PlayActivity.puzzles, chosen.id);
    }
  }

  @override
  Widget build(BuildContext context) {
    // The round is one member's own.
    ref.listen(forumViewerProvider, (_, _) => context.go(AppRoutes.practice));
    return PopScope(
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) ref.invalidate(playOverviewProvider);
      },
      child: _page(),
    );
  }

  Widget _page() {
    final round = _start.round;
    final end = _end;
    if (round == null || end?.left == 0) {
      return _message(
        SubscribePage(justFinished: end != null, onClose: _close),
      );
    }
    if (end != null) {
      return _message(
        RoundDone(
          title: end.title,
          left: end.left,
          activity: round.activity,
          starting: starting,
          onAnother: () => _next(round.activity, round.subject),
          onOther: _otherThan(round),
          onDone: _close,
        ),
      );
    }
    void onFinished(String title, int? left) =>
        setState(() => _end = (title: title, left: left));
    return switch (round.activity) {
      PlayActivity.puzzles => PageColumn(
        child: PuzzleRoundScreen(
          key: ValueKey(round.id),
          round: round,
          leftBefore: _start.freeRoundsLeft,
          finishFirst: _start.finishFirst,
          onClose: _close,
          onFinished: onFinished,
        ),
      ),
      // Fills the screen: the page it plays keeps itself to the middle.
      PlayActivity.session => SessionRoundScreen(
        key: ValueKey(round.id),
        round: round,
        leftBefore: _start.freeRoundsLeft,
        finishFirst: _start.finishFirst,
        onClose: _close,
        onFinished: onFinished,
      ),
    };
  }

  Widget _message(Widget child) => PageColumn(
    child: PracticePage(
      onClose: _close,
      child: CentredScroll(child: child),
    ),
  );
}
