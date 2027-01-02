import 'dart:math';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/constants/app_spacing.dart';
import '../../../core/theme/app_typography.dart';
import '../../../core/theme/studio_theme.dart';
import '../models/puzzle.dart';
import '../models/puzzle_answer.dart';
import '../services/play_sounds.dart';
import 'code_lines.dart';

/// The controller and focus of one typed gap. The gap shows once for each time
/// its placeholder is in the code, and typing in one fills them all.
typedef TypedGap = ({TextEditingController controller, FocusNode focus});

/// One of the fields of a typed gap: the gap's id, and which copy it is.
typedef GapField = ({String gap, int copy});

/// The code of a puzzle with its gaps: fields to type in, or places that hold
/// tapped pieces.
class PuzzleCode extends ConsumerWidget {
  const PuzzleCode({
    super.key,
    required this.answer,
    required this.typedGaps,
    required this.onSubmitted,
    required this.onFocusChange,
  });

  final PuzzleAnswer answer;

  /// By gap id.
  final Map<String, TypedGap> typedGaps;

  /// Enter was pressed in the gap with this id.
  final ValueChanged<String> onSubmitted;

  /// A field got the focus or lost it.
  final void Function(GapField field, {required bool hasFocus}) onFocusChange;

  static const double _fontSize = 14;

  /// A character's width, as a part of the font size: JetBrains Mono's own.
  static const double _characterWidth = 0.6;

  void _takeOut(WidgetRef ref, String gapId, int index) {
    playEffect(ref, PlaySound.lift);
    answer.takeOut(gapId, index);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ext = context.studio;
    final cs = Theme.of(context).colorScheme;
    // Flutter scales a widget inside text as a picture, tap area and all. So
    // the text here is scaled by hand, and each gap scales its own.
    final fontSize = MediaQuery.textScalerOf(context).scale(_fontSize);
    final style = AppTypography.mono.copyWith(
      fontSize: fontSize,
      height: 1.7,
      color: cs.onSurface,
      fontFeatures: const [FontFeature.disable('calt')],
    );
    final output = answer.puzzle.expectedOutput;
    final copies = <String, int>{};
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
      decoration: ext.cardDecoration(),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          for (final line in codeLines(answer.puzzle))
            Padding(
              padding: EdgeInsets.only(left: line.indent * _fontSize * 0.6),
              child: Text.rich(
                TextSpan(
                  children: [
                    for (final part in line.parts)
                      ...switch (part) {
                        CodeWords(:final text, :final isTag) => [
                          TextSpan(
                            text: text,
                            style: isTag ? TextStyle(color: cs.primary) : null,
                          ),
                        ],
                        CodeGap(:final gap) => _gap(
                          ref,
                          gap,
                          fontSize,
                          copy: copies.update(
                            gap.id,
                            (n) => n + 1,
                            ifAbsent: () => 0,
                          ),
                        ),
                      },
                  ],
                ),
                textScaler: TextScaler.noScaling,
                style: style,
              ),
            ),
          if (output != null) ...[
            const Divider(height: AppSpacing.lg),
            Text(
              'It should print',
              style: AppTypography.meta.copyWith(color: ext.ink3),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(output, style: style.copyWith(fontSize: _fontSize)),
          ],
        ],
      ),
    );
  }

  List<InlineSpan> _gap(
    WidgetRef ref,
    PuzzleGap gap,
    double fontSize, {
    required int copy,
  }) {
    InlineSpan inline(Widget child) =>
        WidgetSpan(alignment: PlaceholderAlignment.middle, child: child);
    final name = 'Gap ${gap.position} of ${answer.puzzle.gaps.length}';
    final next = answer.isAnswering ? answer.nextPlace : null;
    final (mark, isHinted) = (answer.mark(gap.id), answer.hintedGap == gap.id);
    switch (gap.answer) {
      case TypedAnswer(:final accepted):
        final longest = accepted.map((a) => a.length).reduce(max);
        final characters = max(max(4, longest), answer.typed(gap.id).length);
        return [
          inline(
            _TypedField(
              name: name,
              gap: typedGaps[gap.id]!,
              takesFocus: copy == 0,
              // Room for the caret, and for the space inside the border.
              width: (characters + 1) * fontSize * _characterWidth + 18,
              mark: mark,
              isHinted: isHinted,
              readOnly: !answer.isAnswering,
              onChanged: (text) => answer.type(gap.id, text),
              onSubmitted: () => onSubmitted(gap.id),
              onFocusChange: (hasFocus) =>
                  onFocusChange((gap: gap.id, copy: copy), hasFocus: hasFocus),
            ),
          ),
        ];
      case PiecesAnswer():
        final placed = answer.placed(gap.id);
        return [
          for (final (index, piece) in placed.indexed)
            inline(
              _Place(
                name: placed.length == 1
                    ? name
                    : '$name, place ${index + 1} of ${placed.length}',
                piece: piece,
                mark: mark,
                isNext: next == (gap: gap.id, index: index) || isHinted,
                onTap: piece == null || !answer.isAnswering
                    ? null
                    : () => _takeOut(ref, gap.id, index),
              ),
            ),
        ];
    }
  }
}

/// The edge of a gap: marked right or wrong, the one to fill next, or neither.
BorderSide _edge(
  BuildContext context, {
  required bool? mark,
  required bool isActive,
}) {
  final ext = context.studio;
  final cs = Theme.of(context).colorScheme;
  return switch (mark) {
    true => BorderSide(color: ext.statusOk, width: 1.5),
    false => BorderSide(color: cs.error, width: 2),
    null when isActive => BorderSide(color: cs.primary, width: 2),
    null => BorderSide(color: ext.line2),
  };
}

/// The text in a gap. A wavy line under a wrong one says so without colour.
TextStyle _gapText(BuildContext context, bool? mark) {
  final cs = Theme.of(context).colorScheme;
  return AppTypography.mono.copyWith(
    color: cs.onSurface,
    fontFeatures: const [FontFeature.disable('calt')],
    decoration: mark == false ? TextDecoration.underline : null,
    decorationStyle: TextDecorationStyle.wavy,
    decorationColor: cs.error,
  );
}

String _marked(String name, bool? mark) => switch (mark) {
  true => '$name, right',
  false => '$name, not right',
  null => name,
};

class _Place extends StatelessWidget {
  const _Place({
    required this.name,
    required this.piece,
    required this.mark,
    required this.isNext,
    required this.onTap,
  });

  final String name;
  final PuzzlePiece? piece;
  final bool? mark;
  final bool isNext;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final label = piece?.label;
    return Semantics(
      container: true,
      button: onTap != null,
      label: _marked('$name, ${label ?? 'empty'}', mark),
      onTapHint: onTap == null ? null : 'take the piece out',
      onTap: onTap,
      excludeSemantics: true,
      child: GestureDetector(
        behavior: HitTestBehavior.opaque,
        onTap: onTap,
        child: ConstrainedBox(
          constraints: const BoxConstraints(minWidth: 62, minHeight: 48),
          // The box looks smaller than the area that takes the tap.
          child: Padding(
            padding: const EdgeInsets.fromLTRB(0, 6, 4, 6),
            child: Container(
              constraints: const BoxConstraints(minHeight: 36, minWidth: 58),
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
              decoration: BoxDecoration(
                color: context.studio.surface2,
                borderRadius: BorderRadius.circular(AppSpacing.rXs),
                border: Border.fromBorderSide(
                  _edge(context, mark: mark, isActive: isNext),
                ),
              ),
              child: Text(
                label ?? '',
                style: _gapText(context, mark),
                textAlign: TextAlign.center,
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _TypedField extends StatelessWidget {
  const _TypedField({
    required this.name,
    required this.gap,
    required this.takesFocus,
    required this.width,
    required this.mark,
    required this.isHinted,
    required this.readOnly,
    required this.onChanged,
    required this.onSubmitted,
    required this.onFocusChange,
  });

  final String name;
  final TypedGap gap;

  /// Whether this is the copy that the gap's focus goes to.
  final bool takesFocus;
  final double width;
  final bool? mark;
  final bool isHinted;
  final bool readOnly;
  final ValueChanged<String> onChanged;
  final VoidCallback onSubmitted;
  final ValueChanged<bool> onFocusChange;

  @override
  Widget build(BuildContext context) {
    OutlineInputBorder border({bool isActive = false}) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(AppSpacing.rXs),
      borderSide: _edge(context, mark: mark, isActive: isActive),
    );
    return Container(
      width: width,
      padding: const EdgeInsets.fromLTRB(0, 2, 4, 2),
      child: Semantics(
        label: _marked(name, mark),
        child: Focus(
          canRequestFocus: false,
          skipTraversal: true,
          includeSemantics: false,
          onFocusChange: onFocusChange,
          child: TextField(
            controller: gap.controller,
            focusNode: takesFocus ? gap.focus : null,
            readOnly: readOnly,
            onChanged: onChanged,
            onSubmitted: (_) => onSubmitted(),
            // Keeps the keyboard up: the page moves the focus, or closes it.
            onEditingComplete: () {},
            textInputAction: TextInputAction.next,
            style: _gapText(context, mark),
            // Code is typed as it is: no corrections, capitals or curly quotes.
            keyboardType: TextInputType.visiblePassword,
            autocorrect: false,
            enableSuggestions: false,
            smartQuotesType: SmartQuotesType.disabled,
            smartDashesType: SmartDashesType.disabled,
            textCapitalization: TextCapitalization.none,
            decoration: InputDecoration(
              isDense: true,
              fillColor: context.studio.surface2,
              constraints: const BoxConstraints(minHeight: 48),
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 6,
                vertical: 13,
              ),
              border: border(),
              enabledBorder: border(isActive: isHinted),
              focusedBorder: border(isActive: true),
            ),
          ),
        ),
      ),
    );
  }
}
