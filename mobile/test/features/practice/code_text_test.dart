import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/widgets/code_text.dart';

void main() {
  testWidgets('a closing tag is never split between two lines', (tester) async {
    const text = 'Which? <ul><li>Lions</li><li>Bears</li><li>Seals</li></ul>';
    // Whatever the width, each closing tag stands on one line.
    for (var width = 120.0; width <= 400; width += 7) {
      await tester.pumpWidget(
        MaterialApp(
          home: Center(
            child: SizedBox(
              width: width,
              child: const CodeText(text, style: TextStyle(fontSize: 14)),
            ),
          ),
        ),
      );
      final paragraph = tester.renderObject<RenderParagraph>(
        find.descendant(
          of: find.byType(CodeText),
          matching: find.byType(RichText),
        ),
      );
      final shown = paragraph.text.toPlainText(includeSemanticsLabels: false);
      for (final tag in RegExp('</[^>]*>').allMatches(shown)) {
        final boxes = paragraph.getBoxesForSelection(
          TextSelection(baseOffset: tag.start, extentOffset: tag.end),
        );
        expect(
          {for (final box in boxes) box.top.round()},
          hasLength(1),
          reason: '${tag[0]} at $width: ${boxes.map((b) => b.toRect())}',
        );
      }
    }
  });

  testWidgets('a screen reader gets the text as it was written', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: CodeText('Is </li> needed after `li`?')),
    );
    expect(find.bySemanticsLabel('Is </li> needed after li?'), findsOneWidget);
  });
}
