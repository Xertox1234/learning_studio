import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../../core/theme/app_typography.dart';
import '../../../core/theme/studio_theme.dart';
import '../models/puzzle.dart';
import '../models/puzzle_answer.dart';
import '../services/play_sounds.dart';

/// The pieces to tap into the gaps. A piece that is in the code leaves its
/// outline behind, so that the others keep their places under the thumb.
class PieceBank extends ConsumerWidget {
  const PieceBank({super.key, required this.answer});

  final PuzzleAnswer answer;

  void _place(WidgetRef ref, PuzzlePiece piece) {
    playEffect(ref, PlaySound.tick);
    playEffect(ref, PlaySound.place);
    answer.place(piece);
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ext = context.studio;
    final cs = Theme.of(context).colorScheme;
    final canPlace = answer.isAnswering && answer.nextPlace != null;
    final radius = BorderRadius.circular(12);
    return Wrap(
      spacing: 10,
      runSpacing: 10,
      children: [
        for (final piece in answer.puzzle.pieces)
          if (answer.isPlaced(piece))
            ExcludeSemantics(
              child: _Outline(
                color: Colors.transparent,
                edge: ext.line,
                radius: radius,
                child: Opacity(
                  opacity: 0,
                  child: Text(piece.label, style: AppTypography.mono),
                ),
              ),
            )
          else
            Semantics(
              container: true,
              button: true,
              enabled: canPlace,
              child: Material(
                type: MaterialType.transparency,
                child: InkWell(
                  borderRadius: radius,
                  onTap: canPlace ? () => _place(ref, piece) : null,
                  child: _Outline(
                    color: ext.surface2,
                    edge: ext.line2,
                    radius: radius,
                    child: Text(
                      piece.label,
                      style: AppTypography.mono.copyWith(
                        color: cs.onSurface,
                        fontFeatures: const [FontFeature.disable('calt')],
                      ),
                    ),
                  ),
                ),
              ),
            ),
      ],
    );
  }
}

class _Outline extends StatelessWidget {
  const _Outline({
    required this.color,
    required this.edge,
    required this.radius,
    required this.child,
  });

  final Color color;
  final Color edge;
  final BorderRadius radius;
  final Widget child;

  @override
  Widget build(BuildContext context) => Ink(
    decoration: BoxDecoration(
      color: color,
      borderRadius: radius,
      border: Border.all(color: edge),
    ),
    child: ConstrainedBox(
      constraints: const BoxConstraints(minHeight: 48, minWidth: 72),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
        // As small as the text, and in the middle of the smallest size.
        child: Center(widthFactor: 1, heightFactor: 1, child: child),
      ),
    ),
  );
}
