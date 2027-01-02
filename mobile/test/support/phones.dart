// The phones and text sizes the app has to fit, with the app's own fonts, so
// that wrapping and clipping are the ones a phone shows.
import 'dart:io';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

typedef TestPhone = ({double width, double scale});

const testPhones = <TestPhone>[
  (width: 320, scale: 1),
  (width: 320, scale: 2),
  (width: 393, scale: 1),
  (width: 393, scale: 2),
];

String phoneName(TestPhone phone) =>
    '${phone.width.round()} wide, ${phone.scale}x text';

/// Sets the window up as [phone] until the test ends.
void usePhone(WidgetTester tester, TestPhone phone, {double height = 852}) {
  tester.view.physicalSize = Size(phone.width, height);
  tester.view.devicePixelRatio = 1;
  tester.platformDispatcher.textScaleFactorTestValue = phone.scale;
  addTearDown(tester.view.reset);
  addTearDown(tester.platformDispatcher.clearAllTestValues);
}

/// Screens wider than a phone held upright: an iPad upright and on its side,
/// an unfolded phone, and a phone on its side.
const wideScreens = <Size>[
  Size(820, 1180),
  Size(1180, 820),
  Size(841, 701),
  Size(852, 393),
];

String screenName(Size screen) =>
    '${screen.width.round()} by ${screen.height.round()}';

/// Sets the window up as [screen] until the test ends.
void useScreen(WidgetTester tester, Size screen) =>
    usePhone(tester, (width: screen.width, scale: 1), height: screen.height);

/// Call from `setUpAll`.
Future<void> loadAppFonts() async {
  const families = {
    'Manrope': ['Manrope-Medium', 'Manrope-SemiBold'],
    'InstrumentSans': [
      'InstrumentSans-Regular',
      'InstrumentSans-Medium',
      'InstrumentSans-SemiBold',
    ],
    'JetBrainsMono': ['JetBrainsMono-Regular', 'JetBrainsMono-Medium'],
  };
  for (final MapEntry(:key, :value) in families.entries) {
    final loader = FontLoader(key);
    for (final file in value) {
      final bytes = File('assets/fonts/$file.ttf').readAsBytesSync();
      loader.addFont(Future.value(ByteData.sublistView(bytes)));
    }
    await loader.load();
  }
}

/// Tap targets, their labels and text contrast.
///
/// Contrast is read at 2x text only. The guideline takes the text colour from
/// the pixels, and at 1x that can be a blurred letter edge.
Future<void> expectAccessible(WidgetTester tester) async {
  final handle = tester.ensureSemantics();
  await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
  await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
  await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
  if (tester.platformDispatcher.textScaleFactor >= 2) {
    await expectLater(tester, meetsGuideline(textContrastGuideline));
  }
  handle.dispose();
}
