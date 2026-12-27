import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../core/theme/app_theme.dart';
import '../core/theme/studio_theme.dart';

part 'density_notifier.g.dart';

/// How tightly the app is laid out, kept on the phone.
@riverpod
class DensityNotifier extends _$DensityNotifier {
  static const _storage = FlutterSecureStorage();
  static const densityKey = 'layout_density';

  @override
  AppDensity build() {
    unawaited(_loadSaved());
    return AppTheme.defaultDensity;
  }

  void setDensity(AppDensity density) {
    state = density;
    unawaited(_write(density));
  }

  Future<void> _write(AppDensity density) async {
    try {
      await _storage.write(key: densityKey, value: density.name);
    } catch (e) {
      debugPrint('[THEME] Failed to save density: $e');
    }
  }

  Future<void> _loadSaved() async {
    try {
      final saved = await _storage.read(key: densityKey);
      // An unrecognised value (a density we no longer ship, a corrupted write)
      // yields null and we keep the default rather than throwing.
      final density = AppDensity.values.asNameMap()[saved];
      if (ref.mounted && density != null) state = density;
    } catch (e) {
      debugPrint('[THEME] Failed to load saved density: $e');
    }
  }
}
