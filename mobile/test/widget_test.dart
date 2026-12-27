import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:learning_studio_mobile/core/constants/app_brand.dart';
import 'package:learning_studio_mobile/main.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/shared/widgets/brand_mark.dart';

void main() {
  testWidgets('App launches and shows splash screen', (
    WidgetTester tester,
  ) async {
    // Build our app and trigger a frame.
    await tester.pumpWidget(
      ProviderScope(
        overrides: [authServiceProvider.overrideWithValue(const AuthState())],
        child: const MyApp(),
      ),
    );

    // Let animations start
    await tester.pump(const Duration(milliseconds: 100));

    // Verify the splash shows the canonical product branding.
    expect(find.text(AppBrand.name), findsOneWidget);
    // StudioLabel uppercases the canonical tagline.
    expect(find.text(AppBrand.tagline.toUpperCase()), findsOneWidget);
    expect(find.byType(BrandMark), findsOneWidget);

    // Clean up timers
    await tester.pumpAndSettle(const Duration(seconds: 3));
  });
}
