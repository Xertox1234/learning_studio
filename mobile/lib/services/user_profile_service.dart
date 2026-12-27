import 'package:flutter/foundation.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';
import '../models/user_profile.dart';
import 'api_service.dart';

part 'user_profile_service.g.dart';

/// The signed-in account, from `GET /api/v1/auth/user/`. Read-only: a name,
/// email or password is changed on the website.
@riverpod
class UserProfileService extends _$UserProfileService {
  /// Bumped by [clear]. A fetch captures it before its request
  /// and drops its result when it has moved: Riverpod discards a pending
  /// `build()` only on a rebuild or a dispose, not on a manual state write,
  /// so a response accepted under the session [clear] ended would otherwise
  /// put the previous account's profile back (todo 558 finding 5).
  int _clears = 0;

  @override
  Future<UserProfile?> build() async {
    // Signed out (or not signed in yet): no profile, and no request. An
    // anonymous GET would 401 into Riverpod's retry loop, over the
    // AsyncData(null) a sign-out's clear() left (todo 558 finding 1). The
    // next completed sign-in invalidates this provider, so it fetches then.
    if (!ref.read(apiServiceProvider).hasAuthToken) {
      return null;
    }
    final clears = _clears;
    // Auto-fetch on init. A thrown UserProfileException propagates out of
    // build() and Riverpod surfaces it as AsyncValue.error.
    final profile = await fetchProfile();
    return clears == _clears ? profile : null;
  }

  /// Fetch the current user's profile from the backend.
  ///
  /// Throws [UserProfileException] if the API call fails. Callers that need an
  /// `AsyncValue.error` state (`build`, `refresh`) let it propagate — do NOT
  /// catch it here and assign `state` manually, or the value returned to
  /// `build()` overwrites the error state.
  Future<UserProfile> fetchProfile() async {
    try {
      if (kDebugMode) {
        debugPrint('[USER_PROFILE] Fetching current user profile');
      }

      final apiService = ref.read(apiServiceProvider);

      final response = await apiService.get('/auth/user/');

      if (kDebugMode) {
        debugPrint('[USER_PROFILE] Profile fetched successfully');
      }

      return UserProfile.fromJson(
        response.data['user'] as Map<String, dynamic>,
      );
    } on ApiException catch (e) {
      if (kDebugMode) {
        debugPrint(
          '[USER_PROFILE ERROR] Failed to fetch profile: ${e.message}',
        );
      }
      throw UserProfileException(
        'Failed to load profile: ${e.message}',
        statusCode: e.statusCode,
      );
    } catch (e) {
      if (kDebugMode) {
        debugPrint('[USER_PROFILE ERROR] Unexpected error: $e');
      }
      throw UserProfileException('Failed to load profile: $e');
    }
  }

  /// Refresh profile data from the backend, updating [state] with the result.
  /// A failed fetch lands as `AsyncValue.error` (via [AsyncValue.guard]) so the
  /// UI can show its error/retry branch. A [clear] while it runs wins: the
  /// result is dropped.
  Future<void> refresh() async {
    final clears = _clears;
    state = const AsyncValue<UserProfile?>.loading();
    final result = await AsyncValue.guard(fetchProfile);
    if (clears == _clears) state = result;
  }

  /// Clear profile state (on logout). Also fences off a fetch
  /// already in flight, whose result is then dropped ([_clears]).
  void clear() {
    _clears++;
    state = const AsyncValue.data(null);
  }
}

/// Custom exception for user profile errors
class UserProfileException implements Exception {
  final String message;

  /// The HTTP status of the failed request, when there was one.
  final int? statusCode;

  UserProfileException(this.message, {this.statusCode});

  @override
  String toString() => 'UserProfileException: $message';
}
