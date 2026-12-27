import 'dart:async';
import 'dart:convert';

import 'package:dio/dio.dart' show Options, Response;
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import '../features/forum/services/forum_sync_store.dart'
    show forumSyncStoreProvider;
import '../features/forum/services/forum_unlock_store.dart'
    show forumUnlockStoreProvider;
import 'api_service.dart';
import 'push_registration_service.dart';
import 'user_profile_service.dart';

part 'auth_service.g.dart';

/// Who is signed in.
class AuthState {
  const AuthState({
    this.userId,
    this.jwtToken,
    this.isLoading = false,
    this.error,
  });

  /// The account's id on the website, from the access token.
  final String? userId;

  final String? jwtToken;

  /// The stored sign-in is being read at launch, or a sign-in is running.
  final bool isLoading;

  /// A message for the whole app to show: the session ended, or signing out
  /// failed. A refused sign-in is thrown to its form instead.
  final String? error;

  bool get isAuthenticated => jwtToken != null;

  AuthState copyWith({
    String? userId,
    String? jwtToken,
    bool? isLoading,
    String? error,
  }) => AuthState(
    userId: userId ?? this.userId,
    jwtToken: jwtToken ?? this.jwtToken,
    isLoading: isLoading ?? this.isLoading,
    error: error,
  );
}

const signInRefusedMessage = 'Incorrect email or password. Please try again.';
const signInFailedMessage = 'Sign in failed. Please try again.';
const registrationFailedMessage = 'Registration failed. Please try again.';
const signOutFailedMessage = 'Sign out failed. Please try again.';
const sessionExpiredMessage = 'Your session expired. Please sign in again.';

/// The shortest new password the website accepts
/// (`AUTH_PASSWORD_VALIDATORS`). The server decides; the sign-up form checks
/// this one rule to save a round trip.
const int minPasswordLength = 8;

/// Signs people in with their Learning Studio website account, and keeps them
/// signed in.
///
/// The backend's `/auth/app/` endpoints (`apps/api/views/app_auth.py`) answer
/// with a short-lived access token, sent with every request, and a refresh
/// token that gets the next one. Both are kept in the phone's secure storage.
@riverpod
class AuthService extends _$AuthService {
  /// iOS: readable after the first unlock, so a refresh in the background can
  /// write it, and `ThisDeviceOnly`, so a backup or a new phone never receives
  /// it. Android: the manifest turns cloud backup off.
  @visibleForTesting
  static const FlutterSecureStorage authTokenStorage = FlutterSecureStorage(
    iOptions: IOSOptions(
      accessibility: KeychainAccessibility.first_unlock_this_device,
    ),
  );

  /// Both tokens under one key, so no half of a session can be stored.
  @visibleForTesting
  static const String sessionKey = 'app_session';

  static const loginPath = '/auth/app/login/';
  static const registerPath = '/auth/app/register/';
  static const refreshPath = '/auth/app/refresh/';
  static const logoutPath = '/auth/app/logout/';

  _Session? _session;

  /// Bumped by everything that starts or ends a session. Async work captures
  /// it and stops when it has moved, so nothing late brings a session back.
  int _generation = 0;

  /// The [_generation] a sign-out opened. Its push clear can still get a 401,
  /// and the refresh that serves it must not mark anyone signed in.
  int _signOutGeneration = -1;

  /// Storage writes run one after another: a slow write from an old session
  /// must not land after the next session's.
  Future<void> _storageTail = Future.value();

  @override
  AuthState build() {
    final api = ref.read(apiServiceProvider);
    api.setSessionExpiredHandler(_handleSessionExpired);
    api.setAccessTokenRefresher(_refreshAccessToken);
    ref.onDispose(() {
      api.setSessionExpiredHandler(null);
      api.setAccessTokenRefresher(null);
    });

    unawaited(_restoreSession());
    return const AuthState(isLoading: true);
  }

  /// Sign in from what the last run stored. No request: someone offline is
  /// still signed in, and an access token that has expired is replaced at the
  /// first 401.
  Future<void> _restoreSession() async {
    final generation = _generation;
    _Session? stored;
    try {
      stored = _Session.decode(await authTokenStorage.read(key: sessionKey));
    } catch (e) {
      _log('Stored sign-in could not be read: $e');
    }
    if (!_isCurrent(generation)) return;
    if (stored == null) {
      state = const AuthState();
      return;
    }
    ref.read(apiServiceProvider).setAuthToken(stored.access);
    _openSession(stored);
  }

  /// Throws [AuthException] with a message for the form.
  Future<void> signInWithEmailPassword(String email, String password) =>
      _startSession(
        loginPath,
        {'email': email.trim(), 'password': password},
        refused: signInRefusedMessage,
        failed: signInFailedMessage,
      );

  /// Creates an account and signs in to it. The caller has asked for consent
  /// to the Privacy Policy and Terms. Throws [AuthException] with a message
  /// for the form.
  Future<void> register({
    required String username,
    required String email,
    required String password,
  }) => _startSession(
    registerPath,
    {
      'username': username.trim(),
      'email': email.trim(),
      'password': password,
      'accepted_terms': true,
    },
    refused: registrationFailedMessage,
    failed: registrationFailedMessage,
  );

  Future<void> _startSession(
    String path,
    Map<String, dynamic> data, {
    required String refused,
    required String failed,
  }) async {
    final generation = ++_generation;
    final api = ref.read(apiServiceProvider);
    // The new session starts here. Nothing goes out under an older token.
    api.setAuthToken(null);
    final replaced = _session != null;
    _session = null;
    state = const AuthState(isLoading: true);

    try {
      if (replaced) await _forgetForumData();
      final response = await api.post(
        path,
        data: data,
        options: _withoutSession(),
      );
      final session = _Session.fromResponse(response);
      if (session == null) {
        throw AuthException(failed);
      }
      if (!_isCurrent(generation)) throw AuthException(failed);
      await _store(session, generation);
      if (!_isCurrent(generation)) throw AuthException(failed);
      api.replaceAuthToken(session.access);
      _openSession(session);
    } catch (e) {
      if (_isCurrent(generation)) state = const AuthState();
      if (e is AuthException) rethrow;
      _log('Sign-in failed: $e');
      throw AuthException(
        e is ApiException ? _messageFor(e, refused, failed) : failed,
      );
    }
  }

  /// What the form shows. The server's own sentence where there is one: it
  /// names a taken username, a weak password or a locked account.
  static String _messageFor(ApiException e, String refused, String failed) {
    if (e.connectivity) return e.message;
    if (e.unstructured) return failed;
    if (e.statusCode == 401) return refused;
    final sentence =
        e.body?['message'] ?? e.body?['error'] ?? e.body?['detail'];
    if (sentence is String && sentence.isNotEmpty) return sentence;
    final status = e.statusCode;
    return status == 429 || (status != null && status >= 500)
        ? e.message
        : failed;
  }

  /// Everything a sign-in and a launch have in common, once the API client
  /// holds the token.
  void _openSession(_Session session) {
    _session = session;
    state = AuthState(userId: session.userId, jwtToken: session.access);
    // Catches everything itself, so push can never break a sign-in.
    unawaited(ref.read(pushRegistrationServiceProvider).syncAfterLogin());
    // For a screen that still holds the last session's cleared profile. As a
    // reload, so it shows its spinner instead of "no profile".
    ref.invalidate(userProfileServiceProvider, asReload: true);
  }

  /// A new access token after a 401, for [ApiService.setAccessTokenRefresher].
  ///
  /// `null` means the server refused, which signs the user out. Anything
  /// thrown keeps them signed in: a lost connection or a server fault is no
  /// reason to ask for a password again.
  Future<String?> _refreshAccessToken() async {
    final session = _session;
    if (session == null) throw const RefreshSupersededException();
    final generation = _generation;

    final Response<dynamic> response;
    try {
      response = await ref
          .read(apiServiceProvider)
          .post(
            refreshPath,
            data: {'refresh': session.refresh},
            options: _withoutSession(),
          );
    } on ApiException catch (e) {
      if (!_isCurrent(generation)) throw const RefreshSupersededException();
      // A 401 page from a proxy says nothing about this account.
      if (e.statusCode == 401 && !e.unstructured) return null;
      rethrow;
    }
    if (!_isCurrent(generation)) throw const RefreshSupersededException();

    // The server sends a new refresh token only when it replaced the old one.
    final next = _Session.fromResponse(response, refresh: session.refresh);
    if (next == null) {
      throw AuthException('The sign-in server sent an unexpected response.');
    }
    _session = next;
    if (generation != _signOutGeneration) {
      await _store(next, generation);
      if (!_isCurrent(generation)) throw const RefreshSupersededException();
      state = AuthState(userId: next.userId, jwtToken: next.access);
    }
    // The same session goes on: the requests waiting for this re-send with it.
    ref.read(apiServiceProvider).replaceAuthToken(next.access);
    return next.access;
  }

  Future<void> signOut() async {
    // First: a refresh or a sign-in still running is over from here on.
    _signOutGeneration = ++_generation;
    final generation = _generation;
    final api = ref.read(apiServiceProvider);
    final push = ref.read(pushRegistrationServiceProvider);
    try {
      // Ends the API session but keeps the token, which the push clear needs.
      api.endSession();
      await _forgetForumData();
      await push.clearOnLogout();
      await _deleteStored();
    } catch (e) {
      _log('Sign-out failed: $e');
      if (_isCurrent(generation)) {
        // Still signed in, so refreshes are stored again, starting with one
        // that ran for the push clear.
        _signOutGeneration = -1;
        final session = _session;
        if (session != null) await _store(session, generation);
      }
      if (_isCurrent(generation)) {
        state = state.copyWith(
          jwtToken: _session?.access,
          error: signOutFailedMessage,
        );
      }
      throw AuthException(signOutFailedMessage);
    }

    // Ended on the server too, without waiting: a slow network must not hold
    // the user here, and the phone has already forgotten the tokens.
    final refresh = _session?.refresh;
    if (refresh != null) unawaited(_revoke(api, refresh));

    if (!_isCurrent(generation)) return;
    _session = null;
    api.setAuthToken(null);
    _clearAccountProfile();
    state = const AuthState();
    await push.revokeDeviceToken();
  }

  static Future<void> _revoke(ApiService api, String refresh) async {
    try {
      await api.post(
        logoutPath,
        data: {'refresh': refresh},
        options: _withoutSession(),
      );
    } catch (e) {
      _log('The server was not told about the sign-out: $e');
    }
  }

  /// The server refused to renew the session.
  Future<void> _handleSessionExpired() async {
    final generation = ++_generation;
    final push = ref.read(pushRegistrationServiceProvider);
    _session = null;
    // Before any await: a second 401 then sees that the session is over.
    ref.read(apiServiceProvider).setAuthToken(null);
    try {
      await _forgetForumData();
      await _deleteStored();
    } catch (e) {
      _log('Clearing the expired sign-in failed: $e');
    }
    if (!_isCurrent(generation)) return;
    // Together with the state: a signed-in screen never lacks its profile.
    _clearAccountProfile();
    state = const AuthState(error: sessionExpiredMessage);
    await push.revokeDeviceToken();
  }

  bool _isCurrent(int generation) => ref.mounted && _generation == generation;

  /// For the sign-in endpoints themselves: no bearer goes along, and a 401 is
  /// their answer rather than an expired session.
  static Options _withoutSession() => Options(
    extra: {
      ApiService.skipAuthRefreshKey: true,
      ApiService.skipSessionExpiryKey: true,
      ApiService.omitAuthHeaderKey: true,
    },
  );

  /// A failed write is only logged: the user is signed in until the app
  /// closes, which beats refusing them.
  Future<void> _store(_Session session, int generation) => _inTurn(() async {
    if (!_isCurrent(generation)) return;
    try {
      await authTokenStorage.write(key: sessionKey, value: session.encode());
    } catch (e) {
      _log('The sign-in could not be stored: $e');
    }
  });

  Future<void> _deleteStored() =>
      _inTurn(() => authTokenStorage.delete(key: sessionKey));

  Future<void> _inTurn(Future<void> Function() step) {
    final done = _storageTail.then((_) => step());
    _storageTail = done.then((_) {}, onError: (_) {});
    return done;
  }

  /// Forget what the forum keeps on this phone for the member who leaves: the
  /// unlock tokens of password-protected forums, whose header stops at once,
  /// and the offline copy of topic titles. Never throws.
  Future<void> _forgetForumData() {
    ref.read(apiServiceProvider).endForumUnlockSession();
    final unlocks = ref.read(forumUnlockStoreProvider);
    final mirror = ref.read(forumSyncStoreProvider);
    return Future.wait([unlocks.clear(), mirror.clear()]).then<void>(
      (_) {},
      onError: (Object e) => _log('Forum data clear failed: $e'),
    );
  }

  /// A forum screen still on show would otherwise go on attributing messages
  /// to the last account. Guarded, because reading an unwatched provider
  /// would build it.
  void _clearAccountProfile() {
    if (ref.read(userProfileServiceProvider.exists)) {
      ref.read(userProfileServiceProvider.notifier).clear();
    }
  }

  static void _log(String message) {
    if (kDebugMode) debugPrint('[AUTH] $message');
  }
}

/// The two tokens of a sign-in, and whose they are.
@immutable
class _Session {
  const _Session._(this.access, this.refresh, this.userId);

  final String access;
  final String refresh;
  final String userId;

  /// `null` when a token is missing or the access token names no user.
  static _Session? _of(Object? access, Object? refresh) {
    if (access is! String || refresh is! String) return null;
    final userId = _userIdIn(access);
    return userId == null ? null : _Session._(access, refresh, userId);
  }

  static _Session? fromResponse(Response<dynamic> response, {String? refresh}) {
    final data = response.data;
    if (data is! Map) return null;
    return _of(data['access'], data['refresh'] ?? refresh);
  }

  static _Session? decode(String? stored) {
    if (stored == null) return null;
    final data = jsonDecode(stored);
    return data is Map ? _of(data['access'], data['refresh']) : null;
  }

  String encode() => jsonEncode({'access': access, 'refresh': refresh});

  /// Read, not verified: the server checks every token it receives.
  static String? _userIdIn(String token) {
    try {
      final payload = token.split('.')[1];
      final claims = jsonDecode(
        utf8.decode(base64Url.decode(base64Url.normalize(payload))),
      );
      return (claims as Map)['user_id']?.toString();
    } catch (_) {
      return null;
    }
  }
}

/// A failure with a message written for the user.
class AuthException implements Exception {
  AuthException(this.message);

  final String message;

  @override
  String toString() => 'AuthException: $message';
}
