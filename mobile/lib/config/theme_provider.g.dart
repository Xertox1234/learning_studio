// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'theme_provider.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The theme the person picked, kept on the phone. [AppThemeChoice.system]
/// until they pick one.

@ProviderFor(ThemeChoice)
final themeChoiceProvider = ThemeChoiceProvider._();

/// The theme the person picked, kept on the phone. [AppThemeChoice.system]
/// until they pick one.
final class ThemeChoiceProvider
    extends $NotifierProvider<ThemeChoice, AppThemeChoice> {
  /// The theme the person picked, kept on the phone. [AppThemeChoice.system]
  /// until they pick one.
  ThemeChoiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'themeChoiceProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$themeChoiceHash();

  @$internal
  @override
  ThemeChoice create() => ThemeChoice();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AppThemeChoice value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AppThemeChoice>(value),
    );
  }
}

String _$themeChoiceHash() => r'dbdf008319e8c17682c45faeb9376cf5aa9ee593';

/// The theme the person picked, kept on the phone. [AppThemeChoice.system]
/// until they pick one.

abstract class _$ThemeChoice extends $Notifier<AppThemeChoice> {
  AppThemeChoice build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AppThemeChoice, AppThemeChoice>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AppThemeChoice, AppThemeChoice>,
              AppThemeChoice,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
