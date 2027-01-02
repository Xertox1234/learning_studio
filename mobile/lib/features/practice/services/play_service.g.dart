// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'play_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// What [viewer] can play now. Finished rounds that are on their way are sent
/// first, and one that the server still does not have is taken off here.

@ProviderFor(playOverview)
final playOverviewProvider = PlayOverviewFamily._();

/// What [viewer] can play now. Finished rounds that are on their way are sent
/// first, and one that the server still does not have is taken off here.

final class PlayOverviewProvider
    extends
        $FunctionalProvider<
          AsyncValue<PlayOverview>,
          PlayOverview,
          FutureOr<PlayOverview>
        >
    with $FutureModifier<PlayOverview>, $FutureProvider<PlayOverview> {
  /// What [viewer] can play now. Finished rounds that are on their way are sent
  /// first, and one that the server still does not have is taken off here.
  PlayOverviewProvider._({
    required PlayOverviewFamily super.from,
    required String? super.argument,
  }) : super(
         retry: _noRetry,
         name: r'playOverviewProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$playOverviewHash();

  @override
  String toString() {
    return r'playOverviewProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<PlayOverview> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<PlayOverview> create(Ref ref) {
    final argument = this.argument as String?;
    return playOverview(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is PlayOverviewProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$playOverviewHash() => r'aee4f8982a211a40471bd19c0e1beb19d93fc277';

/// What [viewer] can play now. Finished rounds that are on their way are sent
/// first, and one that the server still does not have is taken off here.

final class PlayOverviewFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<PlayOverview>, String?> {
  PlayOverviewFamily._()
    : super(
        retry: _noRetry,
        name: r'playOverviewProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// What [viewer] can play now. Finished rounds that are on their way are sent
  /// first, and one that the server still does not have is taken off here.

  PlayOverviewProvider call(String? viewer) =>
      PlayOverviewProvider._(argument: viewer, from: this);

  @override
  String toString() => r'playOverviewProvider';
}

/// The subject chosen on the Practice tab, by its id.

@ProviderFor(PlaySubjectChoice)
final playSubjectChoiceProvider = PlaySubjectChoiceProvider._();

/// The subject chosen on the Practice tab, by its id.
final class PlaySubjectChoiceProvider
    extends $NotifierProvider<PlaySubjectChoice, String> {
  /// The subject chosen on the Practice tab, by its id.
  PlaySubjectChoiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'playSubjectChoiceProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$playSubjectChoiceHash();

  @$internal
  @override
  PlaySubjectChoice create() => PlaySubjectChoice();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(String value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<String>(value),
    );
  }
}

String _$playSubjectChoiceHash() => r'7bacf509251ba1cfbefccef31ce3e48bf865e6dd';

/// The subject chosen on the Practice tab, by its id.

abstract class _$PlaySubjectChoice extends $Notifier<String> {
  String build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<String, String>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<String, String>,
              String,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}

@ProviderFor(roundProgress)
final roundProgressProvider = RoundProgressProvider._();

final class RoundProgressProvider
    extends $FunctionalProvider<RoundProgress, RoundProgress, RoundProgress>
    with $Provider<RoundProgress> {
  RoundProgressProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'roundProgressProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$roundProgressHash();

  @$internal
  @override
  $ProviderElement<RoundProgress> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  RoundProgress create(Ref ref) {
    return roundProgress(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(RoundProgress value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<RoundProgress>(value),
    );
  }
}

String _$roundProgressHash() => r'dfac60bed82b3e398f72682736d476a8b026748d';
