import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/studio_theme.dart';
import '../models/practice_set.dart';
import '../services/play_sounds.dart';
import 'practice_parts.dart';
import 'puzzle_question.dart';
import 'quiz_question.dart';
import 'sound_switch.dart';

/// A question of whatever kind. Give it a key of its own for each question.
class QuestionView extends ConsumerWidget {
  const QuestionView({
    super.key,
    required this.card,
    required this.onChecked,
    required this.onContinue,
    this.isLast = false,
  });

  final PracticeCard card;
  final OnChecked onChecked;
  final VoidCallback onContinue;

  /// A right answer ends the round, and sounds like it.
  final bool isLast;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    void onCheck({required bool correct, required bool helped}) {
      playEffect(
        ref,
        !correct
            ? PlaySound.wrong
            : isLast
            ? PlaySound.done
            : PlaySound.right,
      );
      onChecked(correct: correct, helped: helped);
    }

    void onAskForum() => askForum(
      context,
      question: switch (card) {
        QuizCard(:final question) => question,
        PuzzleCard(:final title) => title,
      },
    );
    return switch (card) {
      final QuizCard card => QuizQuestion(
        card: card,
        onChecked: onCheck,
        onContinue: onContinue,
        onAskForum: onAskForum,
      ),
      final PuzzleCard card => PuzzleQuestion(
        card: card,
        onChecked: onCheck,
        onContinue: onContinue,
        onAskForum: onAskForum,
      ),
    };
  }
}

/// A page of practice over the tabs, with its close button.
class PracticePage extends StatelessWidget {
  const PracticePage({
    super.key,
    required this.onClose,
    required this.child,
    this.progress,
    this.hasBar = false,
  });

  final VoidCallback onClose;
  final Widget? progress;

  /// The page ends in a bar that fills the bottom of the screen and keeps its
  /// own buttons clear of the edge.
  final bool hasBar;
  final Widget child;

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      automaticallyImplyLeading: false,
      leading: IconButton(
        tooltip: 'Close practice',
        onPressed: onClose,
        icon: const Icon(LucideIcons.x),
      ),
      titleSpacing: 0,
      title: progress,
      actions: [if (progress != null) const SoundSwitch()],
    ),
    body: SafeArea(bottom: !hasBar, child: child),
  );
}

/// [child] in the middle of the page, or scrolling when it is too tall.
class CentredScroll extends StatelessWidget {
  const CentredScroll({super.key, required this.child});

  final Widget child;

  @override
  Widget build(BuildContext context) => Center(
    child: SingleChildScrollView(
      padding: EdgeInsets.all(context.studio.padScreen),
      child: child,
    ),
  );
}

/// The questions of the set as dots on a line, and which one this is.
class StepBar extends StatelessWidget {
  const StepBar({super.key, required this.index, required this.length});

  final int index;
  final int length;

  @override
  Widget build(BuildContext context) {
    final ext = context.studio;
    final accent = Theme.of(context).colorScheme.primary;
    return Semantics(
      container: true,
      header: true,
      label: 'Question ${index + 1} of $length',
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.only(right: AppSpacing.xs),
        child: Row(
          children: [
            Expanded(
              child: Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: [
                  for (var i = 0; i < length; i++) ...[
                    if (i > 0)
                      Flexible(
                        child: Container(
                          constraints: const BoxConstraints(maxWidth: 26),
                          height: 2,
                          color: i <= index ? accent : ext.line,
                        ),
                      ),
                    Container(
                      width: 12,
                      height: 12,
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        color: i < index ? accent : null,
                        border: i > index
                            ? Border.all(color: ext.line2, width: 1.5)
                            : Border.all(color: accent, width: 2),
                      ),
                    ),
                  ],
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.sm),
            Text(
              '${index + 1} of $length',
              style: Theme.of(
                context,
              ).textTheme.bodySmall?.copyWith(color: ext.ink3),
            ),
          ],
        ),
      ),
    );
  }
}
