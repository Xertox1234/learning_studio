import 'package:flutter/material.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/studio_theme.dart';
import '../../legal/legal_links.dart';
import '../models/play.dart';
import 'practice_parts.dart';

/// How many rounds everyone may play without a subscription. The server counts
/// them; this is only for showing how many of them are used.
const freeRounds = 10;

/// "7 free rounds left".
class RoundsLeft extends StatelessWidget {
  const RoundsLeft({super.key, required this.left});

  final int left;

  @override
  Widget build(BuildContext context) => Text(
    switch (left) {
      0 => 'No free rounds left',
      1 => '1 free round left',
      _ => '$left free rounds left',
    },
    style: Theme.of(
      context,
    ).textTheme.bodyMedium?.copyWith(color: context.studio.ink2),
  );
}

/// The free rounds as ten steps, the used ones dark.
class RoundsBar extends StatelessWidget {
  const RoundsBar({super.key, required this.left});

  final int left;

  @override
  Widget build(BuildContext context) => Semantics(
    container: true,
    label: '$left of $freeRounds free rounds left',
    child: Row(
      spacing: 5,
      children: [
        for (var i = 0; i < freeRounds; i++)
          Expanded(
            child: Container(
              height: 5,
              decoration: BoxDecoration(
                color: i < freeRounds - left
                    ? context.studio.surface3
                    : Theme.of(context).colorScheme.primary,
                borderRadius: BorderRadius.circular(9),
              ),
            ),
          ),
      ],
    ),
  );
}

class _Title extends StatelessWidget {
  const _Title(this.text);

  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    header: true,
    child: Text(
      text,
      style: Theme.of(context).textTheme.headlineMedium,
      textAlign: TextAlign.center,
    ),
  );
}

/// A round is finished: how it went, and what next.
class RoundDone extends StatelessWidget {
  const RoundDone({
    super.key,
    required this.title,
    required this.left,
    required this.activity,
    required this.starting,
    required this.onAnother,
    required this.onOther,
    required this.onDone,
  });

  final String title;

  /// Null when there is no limit.
  final int? left;

  /// What was played.
  final PlayActivity activity;

  /// What is being started now, if anything.
  final PlayActivity? starting;
  final VoidCallback onAnother;

  /// Starts the other activity. Null when there is none to offer.
  final VoidCallback? onOther;
  final VoidCallback onDone;

  @override
  Widget build(BuildContext context) {
    final left = this.left;
    Widget label(String text, {required bool isStarting}) => isStarting
        ? const SizedBox.square(
            dimension: 20,
            child: CircularProgressIndicator(
              strokeWidth: 2.5,
              semanticsLabel: 'Starting',
            ),
          )
        : Text(text);
    final isIdle = starting == null;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.sm,
      children: [
        const Alto(height: 210),
        _Title(title),
        if (left != null) ...[
          const SizedBox(height: AppSpacing.xs),
          RoundsBar(left: left),
          Center(child: RoundsLeft(left: left)),
        ],
        const SizedBox(height: AppSpacing.sm),
        FilledButton(
          onPressed: isIdle ? onAnother : null,
          child: label('Another round', isStarting: starting == activity),
        ),
        if (onOther case final onOther?)
          OutlinedButton(
            onPressed: isIdle ? onOther : null,
            child: label(
              activity == PlayActivity.session
                  ? 'Quick puzzles'
                  : 'Three quick jobs',
              isStarting: !isIdle && starting != activity,
            ),
          ),
        TextButton(onPressed: onDone, child: const Text('Done')),
      ],
    );
  }
}

/// All ten free rounds are played.
class SubscribePage extends StatelessWidget {
  const SubscribePage({
    super.key,
    required this.justFinished,
    required this.onClose,
  });

  /// The tenth was finished just now.
  final bool justFinished;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final text = Theme.of(context).textTheme;
    final ink2 = context.studio.ink2;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: AppSpacing.sm,
      children: [
        const Alto(height: 210),
        _Title(
          justFinished
              ? 'That was your tenth free round'
              : "You've played your ten free rounds",
        ),
        Text(
          'Subscribe to keep playing puzzles and quick jobs whenever you like.',
          style: text.bodyLarge?.copyWith(color: ink2),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: AppSpacing.sm),
        FilledButton(
          onPressed: () => openSitePage(context, '/subscribe'),
          child: const Text('See the plans'),
        ),
        OutlinedButton(
          onPressed: onClose,
          child: const Text('Back to Practice'),
        ),
        Text(
          'The practice Alto picks for you is still free.',
          style: text.bodySmall?.copyWith(color: ink2),
          textAlign: TextAlign.center,
        ),
      ],
    );
  }
}
