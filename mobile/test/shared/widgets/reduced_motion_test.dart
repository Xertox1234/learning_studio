import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/shared/widgets/reduced_motion.dart';

void main() {
  testWidgets("follows the iPhone's Reduce Motion, also while open", (
    tester,
  ) async {
    addTearDown(tester.platformDispatcher.clearAccessibilityFeaturesTestValue);
    late bool still;
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => ReducedMotion(child: child!),
        home: Builder(
          builder: (context) {
            still = MediaQuery.disableAnimationsOf(context);
            return const SizedBox();
          },
        ),
      ),
    );
    expect(still, isFalse);

    // What an iPhone reports. Android's own switch is `disableAnimations`.
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(reduceMotion: true);
    await tester.pump();
    expect(still, isTrue);

    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
    await tester.pump();
    expect(still, isTrue);

    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures();
    await tester.pump();
    expect(still, isFalse);
  });
}
