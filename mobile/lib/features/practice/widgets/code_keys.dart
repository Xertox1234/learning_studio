import 'package:flutter/material.dart';

import '../../../core/theme/app_typography.dart';
import '../../../core/theme/studio_theme.dart';

/// A row of the characters that code needs and a phone keyboard hides. It sits
/// on top of the keyboard and types into the gap that has the focus.
class CodeKeys extends StatelessWidget {
  const CodeKeys({super.key, required this.language, required this.onKey});

  final String language;
  final ValueChanged<String> onKey;

  static const _names = {
    '<': 'Less than',
    '>': 'Greater than',
    '/': 'Slash',
    '"': 'Quote',
    "'": 'Single quote',
    '=': 'Equals',
    '-': 'Hyphen',
    '{': 'Open brace',
    '}': 'Close brace',
    '(': 'Open bracket',
    ')': 'Close bracket',
    '[': 'Open square bracket',
    ']': 'Close square bracket',
    ':': 'Colon',
    ';': 'Semicolon',
    '#': 'Hash',
    '.': 'Full stop',
    '_': 'Underscore',
  };

  static List<String> _keysFor(String language) => switch (language) {
    'html' => const ['<', '>', '/', '"', '=', '-'],
    'css' => const ['{', '}', ':', ';', '#', '.', '-'],
    _ => const ['(', ')', '[', ']', '{', '}', '"', "'", '=', ':', '_', '.'],
  };

  @override
  Widget build(BuildContext context) {
    final ext = context.studio;
    return TextFieldTapRegion(
      child: SizedBox(
        height: 56,
        child: ListView(
          scrollDirection: Axis.horizontal,
          padding: EdgeInsets.symmetric(horizontal: ext.padScreen, vertical: 4),
          children: [
            for (final key in _keysFor(language))
              Padding(
                padding: const EdgeInsets.only(right: 6),
                child: Semantics(
                  container: true,
                  button: true,
                  label: _names[key],
                  excludeSemantics: true,
                  onTap: () => onKey(key),
                  child: Material(
                    color: ext.surface3,
                    borderRadius: BorderRadius.circular(8),
                    child: InkWell(
                      borderRadius: BorderRadius.circular(8),
                      canRequestFocus: false,
                      onTap: () => onKey(key),
                      child: SizedBox(
                        width: 50,
                        child: Center(
                          child: Text(
                            key,
                            // The row has one height, so the text has one size.
                            textScaler: TextScaler.noScaling,
                            style: AppTypography.mono.copyWith(
                              fontSize: 18,
                              color: Theme.of(context).colorScheme.onSurface,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }
}
