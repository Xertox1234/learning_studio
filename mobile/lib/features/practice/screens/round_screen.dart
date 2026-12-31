import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../../core/routing/app_router.dart';
import '../../forum/providers/forum_providers.dart';
import '../models/play.dart';
import '../services/play_service.dart';
import '../widgets/any_time.dart' show filmsInPlay;
import '../widgets/practice_parts.dart';
import '../widgets/question_view.dart';
import '../widgets/round_end.dart';
import '../widgets/round_starter.dart';
import 'puzzle_round_screen.dart';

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

  /// The activity that was not played, if [round]'s subject has it.
  PlayActivity? _otherThan(PlayRound round) {
    final other = round.activity == PlayActivity.film
        ? PlayActivity.puzzles
        : PlayActivity.film;
    if (other == PlayActivity.film && !filmsInPlay) return null;
    final overview = ref
        .read(playOverviewProvider(ref.read(forumViewerProvider)))
        .value;
    final hasIt =
        overview?.subjects.any(
          (subject) => subject.id == round.subject && subject.has(other),
        ) ??
        false;
    return hasIt ? other : null;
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
      final other = _otherThan(round);
      return _message(
        RoundDone(
          title: end.title,
          left: end.left,
          activity: round.activity,
          starting: starting,
          onAnother: () => _next(round.activity, round.subject),
          onOther: other == null ? null : () => _next(other, round.subject),
          onDone: _close,
        ),
      );
    }
    if (round.activity == PlayActivity.film) {
      return _message(
        PracticeMessage(
          title: 'Films are coming soon',
          text: 'This one waits for you until then.',
          action: FilledButton(onPressed: _close, child: const Text('Done')),
        ),
      );
    }
    return PuzzleRoundScreen(
      key: ValueKey(round.id),
      round: round,
      leftBefore: _start.freeRoundsLeft,
      finishFirst: _start.finishFirst,
      onClose: _close,
      onFinished: (title, left) =>
          setState(() => _end = (title: title, left: left)),
    );
  }

  Widget _message(Widget child) => PracticePage(
    onClose: _close,
    child: CentredScroll(child: child),
  );
}
