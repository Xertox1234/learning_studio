import 'package:flutter/material.dart';

import '../../../core/theme/app_typography.dart';

/// Plain text whose `backtick` spans and HTML tags show as code. A tag has the
/// colour it has in a puzzle.
class CodeText extends StatelessWidget {
  const CodeText(this.text, {super.key, this.style});

  final String text;
  final TextStyle? style;

  static final _code = RegExp('`([^`]+)`|</?[a-zA-Z][^<>]*>');

  /// Keeps the characters beside it on one line, and takes no room itself.
  static const _wordJoiner = '\u2060';

  /// A line can end after a slash or beside a bracket, which splits `</li>`.
  /// Only a closing tag: one with attributes can need more than a line.
  static String _onOneLine(String tag) =>
      tag.startsWith('</') ? tag.split('').join(_wordJoiner) : tag;

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    TextStyle code(Color color) =>
        TextStyle(fontFamily: AppTypography.mono.fontFamily, color: color);
    final spans = <TextSpan>[];
    text.splitMapJoin(
      _code,
      onMatch: (match) {
        final words = match[1];
        spans.add(
          words != null
              ? TextSpan(text: words, style: code(colors.onSurface))
              : TextSpan(
                  text: _onOneLine(match[0]!),
                  semanticsLabel: match[0],
                  style: code(colors.primary),
                ),
        );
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
