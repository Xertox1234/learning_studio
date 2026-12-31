import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/studio_theme.dart';
import '../models/play.dart';
import '../services/play_service.dart';
import '../widgets/practice_parts.dart';
import '../widgets/question_view.dart';
import 'round_screen.dart' show OnRoundFinished;

/// A round's puzzles, from the first one that is not solved.
class PuzzleRoundScreen extends ConsumerStatefulWidget {
  const PuzzleRoundScreen({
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
  ConsumerState<PuzzleRoundScreen> createState() => _PuzzleRoundScreenState();
}

class _PuzzleRoundScreenState extends ConsumerState<PuzzleRoundScreen> {
  PlayRound get _round => widget.round;

  late int _index = _shownFrom(_round.solved);
  late int _firstTime = _round.firstTime;

  /// The puzzle [_index] has had its first try.
  bool _tried = false;
  late bool _saysFinishFirst = widget.finishFirst;

  /// The report that the last puzzle is solved.
  Future<int?>? _finishing;

  /// The first puzzle from [index] on that this app can show. Those before it
  /// count as solved, so that the round can be finished.
  int _shownFrom(int index) {
    var shown = index;
    while (shown < _round.length && _round.cards[shown] == null) {
      shown++;
    }
    return shown;
  }

  @override
  void initState() {
    super.initState();
    if (_index < _round.length) return;
    // No puzzle is left that can be shown.
    _finishing = _report(_round.length);
    WidgetsBinding.instance.addPostFrameCallback((_) => _finish());
  }

  Future<int?> _report(int solved) => ref
      .read(roundProgressProvider)
      .report(
        _round,
        solved: solved,
        firstTime: _firstTime,
        leftBefore: widget.leftBefore,
      );

  void _onChecked({required bool correct, required bool helped}) {
    if (!_tried && correct && !helped) _firstTime++;
    _tried = true;
    if (_saysFinishFirst) setState(() => _saysFinishFirst = false);
    if (!correct) return;
    final solved = _shownFrom(_index + 1);
    final report = _report(solved);
    if (solved == _round.length) _finishing = report;
  }

  void _onContinue() {
    setState(() {
      _index = _shownFrom(_index + 1);
      _tried = false;
    });
    if (_index == _round.length) unawaited(_finish());
  }

  Future<void> _finish() async {
    final left = await _finishing;
    if (mounted) widget.onFinished(_title(), left);
  }

  String _title() {
    String word(int number) => numberInWords(number).toLowerCase();
    final length = _round.length;
    if (_firstTime == length) return 'All ${word(length)} first time';
    final some = _firstTime == 0 ? 'None' : numberInWords(_firstTime);
    return '$some of ${word(length)} first time';
  }

  @override
  Widget build(BuildContext context) {
    final card = _index < _round.length ? _round.cards[_index] : null;
    if (card == null) {
      return PracticePage(
        onClose: widget.onClose,
        child: const Center(
          child: CircularProgressIndicator(semanticsLabel: 'Saving your round'),
        ),
      );
    }
    return PracticePage(
      onClose: widget.onClose,
      progress: StepBar(index: _index, length: _round.length),
      hasBar: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (_saysFinishFirst)
            Padding(
              padding: EdgeInsets.fromLTRB(
                context.studio.padScreen,
                AppSpacing.sm,
                context.studio.padScreen,
                0,
              ),
              child: Text(
                'Finish this one first',
                style: Theme.of(
                  context,
                ).textTheme.bodyMedium?.copyWith(color: context.studio.ink2),
              ),
            ),
          Expanded(
            child: QuestionView(
              key: ValueKey(_index),
              card: card,
              onChecked: _onChecked,
              onContinue: _onContinue,
              isLast: _shownFrom(_index + 1) == _round.length,
            ),
          ),
        ],
      ),
    );
  }
}
