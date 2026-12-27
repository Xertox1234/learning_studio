import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

/// Android release builds must be signed with a release key.
///
/// Flutter's template signs `release` with the debug keystore, which every
/// Flutter developer's machine shares; a build signed with it cannot be put in
/// a store, and nothing in the app shows it. So this reads the build file.
void main() {
  group('Android release signing', () {
    test('the release build type is not signed with the debug key', () {
      final gradle = _read(
        'android/app/build.gradle.kts',
        'the Android app build script that declares the release signing config',
      );

      final release = _releaseBlock(_withoutComments(gradle));

      expect(
        release,
        isNot(contains('signingConfigs.getByName("debug")')),
        reason:
            'The release build type signs with the debug keystore. That key is '
            'shared by every Flutter install on the machine, is not the key any '
            'store certificate is registered against, and produces artifacts '
            'that cannot be distributed. Point the release block at the release '
            'signing config loaded from android/key.properties.',
      );
    });

    test('release signing is driven by key.properties', () {
      final gradle = _read(
        'android/app/build.gradle.kts',
        'the Android app build script that declares the release signing config',
      );

      expect(
        gradle,
        contains('key.properties'),
        reason:
            'Nothing in the build script reads android/key.properties, so there '
            'is no release keystore to sign with. The keystore itself lives '
            'outside the repository (this repo is public); key.properties is '
            'the gitignored pointer to it.',
      );
    });
  });
}

/// Strips Kotlin comments so prose about the old default cannot fail the test.
///
/// The release block documents what it replaced, and naming
/// `signingConfigs.getByName("debug")` in that comment is the clearest way to
/// say it — but a substring search cannot tell an explanation from an
/// assignment. Comments go first, so the assertion sees only code.
///
/// Line-comment stripping would also cut a `//` inside a string literal. There
/// is no such literal in this build script, and a Gradle file that grows one
/// should not silently change what this test reads — so this stays naive on
/// purpose rather than growing a parser.
String _withoutComments(String gradle) => gradle
    .replaceAll(RegExp(r'/\*.*?\*/', dotAll: true), '')
    .replaceAll(RegExp('//[^\n]*'), '');

/// Extracts the body of the `release { ... }` build type by brace matching.
///
/// A plain substring search over the whole file would let a debug reference
/// anywhere — in `debug { }`, in a comment at the bottom — decide this test.
/// The question is specifically what the *release* build type signs with.
String _releaseBlock(String gradle) {
  final start = RegExp(r'\brelease\s*\{').firstMatch(gradle);
  if (start == null) {
    throw StateError(
      'android/app/build.gradle.kts declares no release build type. Either the '
      'build script moved or the block was deleted; this test cannot report on '
      'release signing without it.',
    );
  }

  var depth = 0;
  for (var i = start.end - 1; i < gradle.length; i++) {
    if (gradle[i] == '{') depth++;
    if (gradle[i] == '}') {
      depth--;
      if (depth == 0) return gradle.substring(start.end, i);
    }
  }

  throw StateError(
    'The release block in android/app/build.gradle.kts is unbalanced — no '
    'closing brace was found. Refusing to guess where it ends.',
  );
}

/// Reads a build file, failing loudly if it is absent.
///
/// A missing file must not read as a passing test: these paths are fixed by
/// Flutter's project layout, so absence means the harness is pointed somewhere
/// unexpected, not that there is nothing to check.
String _read(String path, String what) {
  final file = File(path);
  if (!file.existsSync()) {
    throw StateError(
      'Expected $what at ${file.absolute.path}, but it does not exist. '
      'Flutter tests run from the package root; this test cannot verify the '
      'Android signing setup from anywhere else.',
    );
  }
  return file.readAsStringSync();
}
