// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'practice_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The next practice set of [viewer] (see [forumViewerProvider]).
///
/// It waits for the answers that are on their way, because the server chooses
/// by them: asked sooner, it could give the same questions again.

@ProviderFor(practiceSet)
final practiceSetProvider = PracticeSetFamily._();

/// The next practice set of [viewer] (see [forumViewerProvider]).
///
/// It waits for the answers that are on their way, because the server chooses
/// by them: asked sooner, it could give the same questions again.

final class PracticeSetProvider
    extends
        $FunctionalProvider<
          AsyncValue<PracticeSet>,
          PracticeSet,
          FutureOr<PracticeSet>
        >
    with $FutureModifier<PracticeSet>, $FutureProvider<PracticeSet> {
  /// The next practice set of [viewer] (see [forumViewerProvider]).
  ///
  /// It waits for the answers that are on their way, because the server chooses
  /// by them: asked sooner, it could give the same questions again.
  PracticeSetProvider._({
    required PracticeSetFamily super.from,
    required String? super.argument,
  }) : super(
         retry: _noRetry,
         name: r'practiceSetProvider',
         isAutoDispose: true,
         dependencies: null,
         $allTransitiveDependencies: null,
       );

  @override
  String debugGetCreateSourceHash() => _$practiceSetHash();

  @override
  String toString() {
    return r'practiceSetProvider'
        ''
        '($argument)';
  }

  @$internal
  @override
  $FutureProviderElement<PracticeSet> $createElement(
    $ProviderPointer pointer,
  ) => $FutureProviderElement(pointer);

  @override
  FutureOr<PracticeSet> create(Ref ref) {
    final argument = this.argument as String?;
    return practiceSet(ref, argument);
  }

  @override
  bool operator ==(Object other) {
    return other is PracticeSetProvider && other.argument == argument;
  }

  @override
  int get hashCode {
    return argument.hashCode;
  }
}

String _$practiceSetHash() => r'41cbb82020e887e5522103eb26ceb79aa721cdba';

/// The next practice set of [viewer] (see [forumViewerProvider]).
///
/// It waits for the answers that are on their way, because the server chooses
/// by them: asked sooner, it could give the same questions again.

final class PracticeSetFamily extends $Family
    with $FunctionalFamilyOverride<FutureOr<PracticeSet>, String?> {
  PracticeSetFamily._()
    : super(
        retry: _noRetry,
        name: r'practiceSetProvider',
        dependencies: null,
        $allTransitiveDependencies: null,
        isAutoDispose: true,
      );

  /// The next practice set of [viewer] (see [forumViewerProvider]).
  ///
  /// It waits for the answers that are on their way, because the server chooses
  /// by them: asked sooner, it could give the same questions again.

  PracticeSetProvider call(String? viewer) =>
      PracticeSetProvider._(argument: viewer, from: this);

  @override
  String toString() => r'practiceSetProvider';
}

@ProviderFor(practiceAnswers)
final practiceAnswersProvider = PracticeAnswersProvider._();

final class PracticeAnswersProvider
    extends
        $FunctionalProvider<PracticeAnswers, PracticeAnswers, PracticeAnswers>
    with $Provider<PracticeAnswers> {
  PracticeAnswersProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'practiceAnswersProvider',
        isAutoDispose: false,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$practiceAnswersHash();

  @$internal
  @override
  $ProviderElement<PracticeAnswers> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  PracticeAnswers create(Ref ref) {
    return practiceAnswers(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(PracticeAnswers value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<PracticeAnswers>(value),
    );
  }
}

String _$practiceAnswersHash() => r'4fd4736484535894e4dd4732d5fbb1453c959a72';
