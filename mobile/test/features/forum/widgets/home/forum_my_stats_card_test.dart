import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/widgets/home/forum_my_stats_card.dart';

import '../../support/forum_test_support.dart';

double _contrast(Color a, Color b) {
  final la = a.computeLuminance();
  final lb = b.computeLuminance();
  return (math.max(la, lb) + 0.05) / (math.min(la, lb) + 0.05);
}

Future<void> _pump(
  WidgetTester tester,
  Widget child, {
  Brightness brightness = Brightness.dark,
  Size size = const Size(375, 812),
  double textScale = 1.0,
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1.0;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  await tester.pumpWidget(
    MaterialApp(
      theme: AppTheme.build(brightness, AppTheme.defaultDensity),
      home: MediaQuery(
        data: MediaQueryData(
          size: size,
          textScaler: TextScaler.linear(textScale),
        ),
        child: Scaffold(body: SingleChildScrollView(child: child)),
      ),
    ),
  );
}

void main() {
  group('ForumMyStatsCard', () {
    testWidgets('shows the three stats', (tester) async {
      await _pump(
        tester,
        ForumMyStatsCard(
          stats: myStats(posts: 12, solutionsAccepted: 3, streakDays: 2),
        ),
      );
      expect(find.text('YOUR ACTIVITY'), findsOneWidget);
      expect(find.text('Posts'), findsOneWidget);
      expect(find.text('Solutions'), findsOneWidget);
      expect(find.text('Day streak'), findsOneWidget);
      expect(find.text('12'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);
      expect(find.text('2'), findsOneWidget);
    });

    testWidgets('earned badges render beneath', (tester) async {
      await _pump(tester, ForumMyStatsCard(stats: myStats(badges: [badge()])));
      expect(find.text('Botanist'), findsOneWidget);
    });

    for (final brightness in Brightness.values) {
      for (final scale in [1.0, 2.0]) {
        testWidgets('no overflow at 320x640, ${brightness.name}, x$scale', (
          tester,
        ) async {
          await _pump(
            tester,
            ForumMyStatsCard(
              stats: myStats(
                posts: 1234,
                solutionsAccepted: 56,
                streakDays: 12,
              ),
            ),
            brightness: brightness,
            size: const Size(320, 640),
            textScale: scale,
          );
          expect(tester.takeException(), isNull);
        });
      }
    }

    // Small text, so it needs 4.5:1 on the card.
    for (final brightness in Brightness.values) {
      testWidgets('stat labels and heading reach 4.5:1 on the card, '
          '${brightness.name}', (tester) async {
        await _pump(
          tester,
          ForumMyStatsCard(stats: myStats()),
          brightness: brightness,
        );
        final studio = tester.element(find.byType(ForumMyStatsCard)).studio;
        for (final text in [
          'Posts',
          'Solutions',
          'Day streak',
          'YOUR ACTIVITY',
        ]) {
          final color = tester.widget<Text>(find.text(text)).style!.color!;
          expect(
            _contrast(color, studio.surface),
            greaterThanOrEqualTo(4.5),
            reason: '"$text"',
          );
        }
      });
    }

    // A narrow stat column may put one word per line; it must never split a
    // word across lines ("Solutio|ns").
    testWidgets('stat labels never break mid-word at 320x640 x2.0', (
      tester,
    ) async {
      await _pump(
        tester,
        ForumMyStatsCard(
          stats: myStats(posts: 12345, solutionsAccepted: 678, streakDays: 345),
        ),
        size: const Size(320, 640),
        textScale: 2.0,
      );
      for (final label in ['Posts', 'Solutions', 'Day streak']) {
        final paragraph = tester.renderObject<RenderParagraph>(
          find.text(label),
        );
        var start = 0;
        for (final word in label.split(' ')) {
          final from = label.indexOf(word, start);
          start = from + word.length;
          final lines = paragraph
              .getBoxesForSelection(
                TextSelection(baseOffset: from, extentOffset: start),
              )
              .map((box) => box.top)
              .toSet();
          expect(lines, hasLength(1), reason: '"$word" in "$label" splits');
        }
      }
    });
  });
}
