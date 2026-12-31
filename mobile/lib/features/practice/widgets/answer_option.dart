import 'package:flutter/material.dart';

import '../../../core/theme/studio_theme.dart';
import '../../../shared/widgets/studio_surfaces.dart';
import 'code_text.dart';

/// One of the answers of a question.
class AnswerOption extends StatelessWidget {
  const AnswerOption({
    super.key,
    required this.text,
    required this.isChosen,
    required this.isRight,
    required this.onTap,
    this.isAnswer = false,
  });

  final String text;
  final bool isChosen;

  /// Null until it has been checked.
  final bool? isRight;
  final VoidCallback? onTap;

  /// A tap gives this answer at once, instead of choosing it.
  final bool isAnswer;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    final color = switch (isRight) {
      true => ext.statusOk,
      false => theme.colorScheme.error,
      null => theme.colorScheme.primary,
    };
    return Semantics(
      container: true,
      inMutuallyExclusiveGroup: isAnswer ? null : true,
      checked: isAnswer ? null : isChosen,
      button: isAnswer,
      enabled: onTap != null,
      onTap: onTap,
      label: switch (isRight) {
        true => '$text, right',
        false => '$text, not right',
        null => text,
      },
      excludeSemantics: true,
      child: StudioCard(
        onTap: onTap,
        accentBorder: isChosen ? color : null,
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        child: Row(
          spacing: 12,
          children: [
            Container(
              width: 22,
              height: 22,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(
                  color: isChosen ? color : ext.line2,
                  width: isChosen ? 6 : 1.5,
                ),
              ),
            ),
            Expanded(
              child: CodeText(
                text,
                style: theme.textTheme.bodyLarge?.copyWith(
                  color: theme.colorScheme.onSurface,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
