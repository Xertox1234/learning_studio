import 'package:flutter/material.dart';

import '../../../core/theme/app_typography.dart';

/// Plain text whose `backtick` spans show as code.
class CodeText extends StatelessWidget {
  const CodeText(this.text, {super.key, this.style});

  final String text;
  final TextStyle? style;

  @override
  Widget build(BuildContext context) {
    final code = TextStyle(
      fontFamily: AppTypography.mono.fontFamily,
      color: Theme.of(context).colorScheme.onSurface,
    );
    final spans = <TextSpan>[];
    text.splitMapJoin(
      RegExp('`([^`]+)`'),
      onMatch: (match) {
        spans.add(TextSpan(text: match[1], style: code));
        return '';
      },
      onNonMatch: (plain) {
        spans.add(TextSpan(text: plain));
        return '';
      },
    );
    return Text.rich(TextSpan(children: spans), style: style);
  }
}
