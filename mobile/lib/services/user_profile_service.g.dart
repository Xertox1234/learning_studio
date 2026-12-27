// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'user_profile_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// The signed-in account, from `GET /api/v1/auth/user/`. Read-only: a name,
/// email or password is changed on the website.

@ProviderFor(UserProfileService)
final userProfileServiceProvider = UserProfileServiceProvider._();

/// The signed-in account, from `GET /api/v1/auth/user/`. Read-only: a name,
/// email or password is changed on the website.
final class UserProfileServiceProvider
    extends $AsyncNotifierProvider<UserProfileService, UserProfile?> {
  /// The signed-in account, from `GET /api/v1/auth/user/`. Read-only: a name,
  /// email or password is changed on the website.
  UserProfileServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'userProfileServiceProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$userProfileServiceHash();

  @$internal
  @override
  UserProfileService create() => UserProfileService();
}

String _$userProfileServiceHash() =>
    r'16fda6837378420eb0faf60daca7684c5920a1f6';

/// The signed-in account, from `GET /api/v1/auth/user/`. Read-only: a name,
/// email or password is changed on the website.

abstract class _$UserProfileService extends $AsyncNotifier<UserProfile?> {
  FutureOr<UserProfile?> build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AsyncValue<UserProfile?>, UserProfile?>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AsyncValue<UserProfile?>, UserProfile?>,
              AsyncValue<UserProfile?>,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
