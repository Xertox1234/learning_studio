import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'theme_provider.g.dart';

/// The looks the app offers. [light], [dark] and [ultraDark] are the website's
/// three themes; [system] follows the phone between light and dark.
enum AppThemeChoice {
  system,
  light,
  dark,
  ultraDark;

  ThemeMode get themeMode => switch (this) {
    AppThemeChoice.system => ThemeMode.system,
    AppThemeChoice.light => ThemeMode.light,
    AppThemeChoice.dark || AppThemeChoice.ultraDark => ThemeMode.dark,
  };
}

/// The theme the person picked, kept on the phone. [AppThemeChoice.system]
/// until they pick one.
@riverpod
class ThemeChoice extends _$ThemeChoice {
  static const _storage = FlutterSecureStorage();
  static const storageKey = 'theme_choice';

  /// Set once the person picks, so a slow read of the saved choice cannot
  /// undo it.
  bool _picked = false;

  @override
  AppThemeChoice build() {
    unawaited(_loadSaved());
    return AppThemeChoice.system;
  }

  void choose(AppThemeChoice choice) {
    _picked = true;
    state = choice;
    unawaited(_save(choice));
  }

  Future<void> _loadSaved() async {
    try {
      final saved = await _storage.read(key: storageKey);
      final choice = AppThemeChoice.values.asNameMap()[saved];
      if (ref.mounted && !_picked && choice != null) state = choice;
    } catch (error) {
      debugPrint('[THEME] Failed to load the saved theme: $error');
    }
  }

  Future<void> _save(AppThemeChoice choice) async {
    try {
      await _storage.write(key: storageKey, value: choice.name);
    } catch (error) {
      debugPrint('[THEME] Failed to save the theme: $error');
    }
  }
}
