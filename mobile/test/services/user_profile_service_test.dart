import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/models/user_profile.dart';
import 'package:learning_studio_mobile/services/api_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';

void main() {
  group('UserProfile', () {
    test('reads what GET /auth/user/ sends', () {
      final profile = UserProfile.fromJson({
        'id': 1,
        'username': 'ada',
        'email': 'ada@example.com',
        'first_name': 'Ada',
        'last_name': 'Lovelace',
        'is_staff': false,
        'date_joined': '2026-01-15T10:00:00Z',
      });

      expect(profile.id, 1);
      expect(profile.username, 'ada');
      expect(profile.email, 'ada@example.com');
      expect(profile.fullName, 'Ada Lovelace');
      expect(profile.dateJoined, DateTime.utc(2026, 1, 15, 10));
    });

    test('someone without a name is shown by username', () {
      final profile = UserProfile.fromJson({
        'id': 1,
        'username': 'ada',
        'email': 'ada@example.com',
        'first_name': '',
        'last_name': '',
        'date_joined': '2026-01-15T10:00:00Z',
      });

      expect(profile.fullName, 'ada');
    });
  });

  group('UserProfileException', () {
    test('has correct message', () {
      final exception = UserProfileException('Test error');
      expect(exception.message, equals('Test error'));
      expect(exception.toString(), equals('UserProfileException: Test error'));
    });
  });

  group('UserProfileService', () {
    late _FakeApiService fakeApi;

    setUp(() => fakeApi = _FakeApiService());

    ProviderContainer makeContainer() {
      final container = ProviderContainer(
        overrides: [apiServiceProvider.overrideWithValue(fakeApi)],
        // Disable Riverpod's automatic retry so a failed build settles
        // deterministically on AsyncError instead of cycling through
        // AsyncLoading(retrying).
        retry: (_, _) => null,
      );
      addTearDown(container.dispose);
      // userProfileServiceProvider is autoDispose; keep a listener so it is
      // not disposed mid-load while a test awaits its future.
      container.listen(userProfileServiceProvider, (_, _) {});
      return container;
    }

    test('build() loads and parses the profile on success', () async {
      fakeApi.getResult = _response({
        'authenticated': true,
        'user': _profileJson(username: 'alice'),
      });
      final container = makeContainer();

      final profile = await container.read(userProfileServiceProvider.future);

      expect(profile, isNotNull);
      expect(profile!.username, equals('alice'));
      expect(profile.firstName, equals('John'));
    });

    test('build() surfaces AsyncError when the fetch fails', () async {
      // Regression guard: fetchProfile must THROW so build() yields
      // AsyncValue.error — not swallow the failure into AsyncData(null).
      fakeApi.getResult = ApiException('server down', statusCode: 500);
      final container = makeContainer();

      // Let the async build settle, then inspect the resulting state.
      await pumpEventQueue();

      final state = container.read(userProfileServiceProvider);
      expect(state, isA<AsyncError<UserProfile?>>());
      expect((state as AsyncError).error, isA<UserProfileException>());
    });

    test(
      'build() sends no request and holds no profile when signed out',
      () async {
        // Todo 558 finding 1: a bearerless GET /auth/user/ 401s into
        // Riverpod's retry loop over a cleared profile.
        fakeApi.setAuthToken(null);
        fakeApi.getResult = _response({
          'authenticated': true,
          'user': _profileJson(),
        });
        final container = makeContainer();

        expect(await container.read(userProfileServiceProvider.future), isNull);
        expect(fakeApi.gets, 0);
      },
    );

    test('a refresh in flight when clear() runs does not bring the old '
        'profile back', () async {
      // Todo 558 finding 5: Riverpod drops a pending build() only on a
      // rebuild or dispose, not on a manual state write.
      fakeApi.getResult = _response({
        'authenticated': true,
        'user': _profileJson(username: 'old'),
      });
      final container = makeContainer();
      await container.read(userProfileServiceProvider.future);
      final notifier = container.read(userProfileServiceProvider.notifier);

      final gate = fakeApi.getGate = Completer<void>();
      final refreshing = notifier.refresh();
      await pumpEventQueue();
      notifier.clear();
      gate.complete();
      await refreshing;

      final state = container.read(userProfileServiceProvider);
      expect(state, isA<AsyncData<UserProfile?>>());
      expect(state.value, isNull);
    });

    test('a build in flight when clear() runs settles on no profile', () async {
      fakeApi.getResult = _response({
        'authenticated': true,
        'user': _profileJson(username: 'old'),
      });
      final gate = fakeApi.getGate = Completer<void>();
      final container = makeContainer();
      await pumpEventQueue();

      container.read(userProfileServiceProvider.notifier).clear();
      gate.complete();
      await pumpEventQueue();

      expect(container.read(userProfileServiceProvider).value, isNull);
    });

    test('clear() resets state to data(null)', () async {
      fakeApi.getResult = _response({
        'authenticated': true,
        'user': _profileJson(),
      });
      final container = makeContainer();
      await container.read(userProfileServiceProvider.future);

      container.read(userProfileServiceProvider.notifier).clear();

      final state = container.read(userProfileServiceProvider);
      expect(state, isA<AsyncData<UserProfile?>>());
      expect(state.value, isNull);
    });
  });
}

/// Minimal [ApiService] stand-in for tests. Each method returns its configured
/// result, or throws it when the result is an [Exception]. No real network.
class _FakeApiService extends ApiService {
  // Signed in: build() fetches only with a bearer installed (todo 558).
  _FakeApiService()
    : super(baseUrl: 'http://fake.local', authToken: 'django-jwt');

  Object? getResult;
  int gets = 0;

  /// When set, `get` waits on it: a fetch in flight.
  Completer<void>? getGate;

  @override
  Future<Response> get(
    String path, {
    Map<String, dynamic>? queryParameters,
    Options? options,
  }) async {
    gets++;
    final gate = getGate;
    if (gate != null) await gate.future;
    final result = getResult;
    if (result is Exception) throw result;
    return result as Response;
  }
}

Response<dynamic> _response(dynamic data) => Response<dynamic>(
  requestOptions: RequestOptions(path: '/'),
  data: data,
);

Map<String, dynamic> _profileJson({String username = 'testuser'}) => {
  'id': 1,
  'username': username,
  'email': 'test@example.com',
  'first_name': 'John',
  'date_joined': '2025-01-15T10:00:00Z',
};
