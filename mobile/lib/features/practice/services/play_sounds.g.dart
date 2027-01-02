// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'play_sounds.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Whether the effects are on: at first they are, and also when the stored
/// value can't be read. Sessions do not follow it.

@ProviderFor(SoundSetting)
final soundSettingProvider = SoundSettingProvider._();

/// Whether the effects are on: at first they are, and also when the stored
/// value can't be read. Sessions do not follow it.
final class SoundSettingProvider extends $NotifierProvider<SoundSetting, bool> {
  /// Whether the effects are on: at first they are, and also when the stored
  /// value can't be read. Sessions do not follow it.
  SoundSettingProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'soundSettingProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$soundSettingHash();

  @$internal
  @override
  SoundSetting create() => SoundSetting();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(bool value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<bool>(value),
    );
  }
}

String _$soundSettingHash() => r'cfbd9402315b0d872f917758b576a93b2967bf0d';

/// Whether the effects are on: at first they are, and also when the stored
/// value can't be read. Sessions do not follow it.

abstract class _$SoundSetting extends $Notifier<bool> {
  bool build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<bool, bool>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<bool, bool>,
              bool,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
