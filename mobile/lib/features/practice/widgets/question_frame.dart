import 'package:flutter/material.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/studio_theme.dart';
import 'code_text.dart';

/// The page of one question: what is asked at the top, what the thumb needs at
/// the bottom, and a bar under both that does not scroll.
class QuestionFrame extends StatelessWidget {
  const QuestionFrame({
    super.key,
    required this.children,
    required this.bar,
    this.bottom,
  });

  /// From the top.
  final List<Widget> children;

  /// Kept at the bottom while there is room.
  final Widget? bottom;

  final Widget bar;

  @override
  Widget build(BuildContext context) {
    final padding = context.studio.padScreen;
    return LayoutBuilder(
      builder: (context, page) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Expanded(
            child: LayoutBuilder(
              builder: (context, view) => SingleChildScrollView(
                padding: EdgeInsets.all(padding),
                child: ConstrainedBox(
                  constraints: BoxConstraints(
                    minHeight: (view.maxHeight - 2 * padding).clamp(
                      0,
                      double.infinity,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        spacing: AppSpacing.md,
                        children: children,
                      ),
                      if (bottom case final bottom?)
                        Padding(
                          padding: const EdgeInsets.only(top: AppSpacing.md),
                          child: bottom,
                        ),
                    ],
                  ),
                ),
              ),
            ),
          ),
          // A long explanation in large text scrolls by itself, and leaves the
          // question in view.
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: page.maxHeight * 0.6),
            child: SingleChildScrollView(child: bar),
          ),
        ],
      ),
    );
  }
}

/// What the question asks.
class QuestionTitle extends StatelessWidget {
  const QuestionTitle(this.text, {super.key});

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: CodeText(text, style: Theme.of(context).textTheme.titleLarge),
  );
}

/// A main button with a quieter one before it. They stand side by side, or on
/// top of each other when the text is large.
class ButtonPair extends StatelessWidget {
  const ButtonPair({super.key, required this.primary, this.secondary});

  final Widget primary;
  final Widget? secondary;

  @override
  Widget build(BuildContext context) {
    final secondary = this.secondary;
    if (secondary == null) {
      return SizedBox(width: double.infinity, child: primary);
    }
    if (MediaQuery.textScalerOf(context).scale(16) > 21) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: AppSpacing.sm,
        children: [primary, secondary],
      );
    }
    return Row(
      spacing: 10,
      children: [
        secondary,
        Expanded(child: primary),
      ],
    );
  }
}

/// The bar while a question is being answered.
class CheckBar extends StatelessWidget {
  const CheckBar({super.key, required this.onCheck, this.hint});

  /// Null while the question has no full answer.
  final VoidCallback? onCheck;
  final Widget? hint;

  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.fromLTRB(
      context.studio.padScreen,
      AppSpacing.sm,
      context.studio.padScreen,
      AppSpacing.md + MediaQuery.paddingOf(context).bottom,
    ),
    child: ButtonPair(
      primary: FilledButton(onPressed: onCheck, child: const Text('Check')),
      secondary: hint,
    ),
  );
}

/// The bar once a question has been checked: how it went, why, and what next.
class VerdictBar extends StatelessWidget {
  const VerdictBar({
    super.key,
    required this.isRight,
    required this.title,
    required this.onNext,
    required this.onAskForum,
    this.detail,
  });

  final bool isRight;
  final String title;
  final Widget? detail;

  /// Goes on when the answer is right, or lets the learner try again.
  final VoidCallback onNext;
  final VoidCallback onAskForum;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    final color = isRight ? ext.statusOk : theme.colorScheme.error;
    return DecoratedBox(
      decoration: BoxDecoration(
        color: ext.surface,
        border: Border(top: BorderSide(color: ext.line)),
      ),
      child: Padding(
        padding: EdgeInsets.all(ext.padScreen).copyWith(
          bottom: ext.padScreen + MediaQuery.paddingOf(context).bottom,
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Semantics(
              container: true,
              liveRegion: true,
              child: Row(
                spacing: AppSpacing.sm,
                children: [
                  Icon(
                    isRight ? LucideIcons.check : LucideIcons.x,
                    size: AppSpacing.iconMD,
                    color: color,
                  ),
                  Expanded(
                    child: Text(
                      title,
                      style: theme.textTheme.titleMedium?.copyWith(
                        color: color,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            if (detail case final detail?) ...[
              const SizedBox(height: AppSpacing.xs),
              detail,
            ],
            const SizedBox(height: AppSpacing.md),
            ButtonPair(
              primary: FilledButton(
                onPressed: onNext,
                child: Text(isRight ? 'Continue' : 'Try again'),
              ),
              secondary: isRight
                  ? null
                  : OutlinedButton(
                      onPressed: onAskForum,
                      child: const Text('Ask the forum'),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}
