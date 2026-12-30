import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/widgets/practice_parts.dart';

const _still = 'assets/tutor/alto.webp';
const _moving = 'assets/tutor/alto-idle.webp';

void main() {
  Future<void> show(WidgetTester tester, {required bool reduceMotion}) =>
      tester.pumpWidget(
        MediaQuery(
          data: MediaQueryData(disableAnimations: reduceMotion),
          child: const Directionality(
            textDirection: TextDirection.ltr,
            child: Center(child: Alto(height: 160)),
          ),
        ),
      );

  /// The pictures on screen, by file name.
  Set<String> pictures(WidgetTester tester) => {
    for (final image in tester.widgetList<Image>(find.byType(Image)))
      switch (image.image) {
        ResizeImage(:final AssetImage imageProvider) => imageProvider.assetName,
        AssetImage(:final assetName) => assetName,
        final other => '$other',
      },
  };

  tearDown(
    () => imageCache
      ..clear()
      ..clearLiveImages(),
  );

  testWidgets('Alto shows his still picture until the film is ready', (
    tester,
  ) async {
    await show(tester, reduceMotion: false);
    expect(pictures(tester), {_moving, _still});
  });

  testWidgets('Alto moves once the film is ready', (tester) async {
    await show(tester, reduceMotion: false);
    // Decoding takes real time, and a film's first frame waits for a redraw.
    for (var i = 0; i < 100 && pictures(tester).contains(_still); i++) {
      await tester.runAsync(
        () => Future<void>.delayed(const Duration(milliseconds: 20)),
      );
      await tester.pump();
    }
    expect(pictures(tester), {_moving});

    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('Alto stands still for someone who asked for less motion', (
    tester,
  ) async {
    await show(tester, reduceMotion: true);
    expect(pictures(tester), {_still});
  });

  testWidgets('Alto takes the same room moving and still', (tester) async {
    await show(tester, reduceMotion: false);
    expect(tester.getSize(find.byType(Alto)), const Size(128, 160));
    await show(tester, reduceMotion: true);
    expect(tester.getSize(find.byType(Alto)), const Size(128, 160));
  });
}
