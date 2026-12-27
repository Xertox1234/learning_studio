// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'auth_service.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Signs people in with their Learning Studio website account, and keeps them
/// signed in.
///
/// The backend's `/auth/app/` endpoints (`apps/api/views/app_auth.py`) answer
/// with a short-lived access token, sent with every request, and a refresh
/// token that gets the next one. Both are kept in the phone's secure storage.

@ProviderFor(AuthService)
final authServiceProvider = AuthServiceProvider._();

/// Signs people in with their Learning Studio website account, and keeps them
/// signed in.
///
/// The backend's `/auth/app/` endpoints (`apps/api/views/app_auth.py`) answer
/// with a short-lived access token, sent with every request, and a refresh
/// token that gets the next one. Both are kept in the phone's secure storage.
final class AuthServiceProvider
    extends $NotifierProvider<AuthService, AuthState> {
  /// Signs people in with their Learning Studio website account, and keeps them
  /// signed in.
  ///
  /// The backend's `/auth/app/` endpoints (`apps/api/views/app_auth.py`) answer
  /// with a short-lived access token, sent with every request, and a refresh
  /// token that gets the next one. Both are kept in the phone's secure storage.
  AuthServiceProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'authServiceProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$authServiceHash();

  @$internal
  @override
  AuthService create() => AuthService();

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(AuthState value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<AuthState>(value),
    );
  }
}

String _$authServiceHash() => r'3b48ca384b9aaab71ff8a2226f755f044148b1ee';

/// Signs people in with their Learning Studio website account, and keeps them
/// signed in.
///
/// The backend's `/auth/app/` endpoints (`apps/api/views/app_auth.py`) answer
/// with a short-lived access token, sent with every request, and a refresh
/// token that gets the next one. Both are kept in the phone's secure storage.

abstract class _$AuthService extends $Notifier<AuthState> {
  AuthState build();
  @$mustCallSuper
  @override
  WhenComplete runBuild() {
    final ref = this.ref as $Ref<AuthState, AuthState>;
    final element =
        ref.element
            as $ClassProviderElement<
              AnyNotifier<AuthState, AuthState>,
              AuthState,
              Object?,
              Object?
            >;
    return element.handleCreate(ref, build);
  }
}
