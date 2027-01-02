// In a file of its own: the app's fonts, once loaded, stay for the whole file,
// and a contrast check must not run with them (Linux draws them paler).
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/core/constants/app_spacing.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/widgets/topic_card.dart';

import '../../../support/phones.dart';
import '../support/forum_test_support.dart';

void main() {
  setUpAll(loadAppFonts);

  for (final phone in testPhones) {
    testWidgets('a topic row fits the longest date: ${phoneName(phone)}', (
      tester,
    ) async {
      usePhone(tester, phone);
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.build(Brightness.light, AppDensity.cozy),
          home: Scaffold(
            // The list's side margins, as on a forum's page.
            body: Padding(
              padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
              child: TopicRow(
                topic: topic(
                  title: 'Read first',
                  isPinned: true,
                  tags: ['monstera'],
                  lastPostAt: DateTime(2020, 12, 28),
                ),
              ),
            ),
          ),
        ),
      );

      expect(find.text('Dec 28, 2020'), findsOneWidget);
      expect(tester.takeException(), isNull);
      // A title squeezed to nothing raises no error, so its room is measured.
      expect(tester.getSize(find.text('Read first')).width, greaterThan(60));
    });
  }
}
