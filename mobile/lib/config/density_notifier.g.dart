// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'density_notifier.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// How tightly the app is laid out, kept on the phone.

@ProviderFor(DensityNotifier)
final densityProvider = DensityNotifierProvider._();

/// How tightly the app is laid out, kept on the phone.
final class DensityNotifierProvider
    extends $NotifierProvider<DensityNotifier, AppDensity> {
  /// How tightly the app is laid out, kept on the phone.
  DensityNotifierProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'densityProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$densityNotifierHash();

  @$internal
  @override
  DensityNotifier create() => DensityNotifier();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AppDensity value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AppDensity>(value),
    );
  }
}

String _$densityNotifierHash() => r'9216a6c855297d7ec5c1d8f6efca855020b7ea8d';

/// How tightly the app is laid out, kept on the phone.

abstract class _$DensityNotifier extends $Notifier<AppDensity> {
  AppDensity build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AppDensity, AppDensity>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AppDensity, AppDensity>,
              AppDensity,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
