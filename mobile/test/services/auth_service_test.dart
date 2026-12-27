import 'dart:async';
import 'dart:collection';
import 'dart:convert';
import 'dart:io';

import 'package:dio/dio.dart' show Options;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/forum/models/models.dart'
    show ForumSyncCursor;
import 'package:learning_studio_mobile/features/forum/services/forum_sync_store.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_unlock_store.dart';
import 'package:learning_studio_mobile/services/api_service.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/push_registration_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';

import '../features/forum/support/forum_test_support.dart'
    show FakeForumUnlockStore;

const _password = 'hunter2hunter2'; // pragma: allowlist secret

/// [AuthService] with the real [ApiService], over real HTTP to a small
/// stand-in for the backend. Only push, the forum's stores and the phone's
/// secure storage are faked.
void main() {
  late _Backend backend;

  setUp(() async {
    FlutterSecureStorage.setMockInitialValues({});
    backend = await _Backend.start();
    addTearDown(backend.close);
  });

  _App launch() {
    final app = _App(backend);
    addTearDown(app.container.dispose);
    return app;
  }

  Future<_App> signedIn() async {
    final app = launch();
    await app.restored();
    await app.auth.signInWithEmailPassword('ada@example.com', _password);
    app.push.calls.clear();
    backend.requests.clear();
    return app;
  }

  Matcher failsWith(String message) => throwsA(
    isA<AuthException>().having((e) => e.message, 'message', message),
  );

  group('signing in', () {
    test('keeps both tokens and sends the access token from then on', () async {
      final app = launch();
      await app.restored();
      expect(app.state.isAuthenticated, isFalse);

      await app.auth.signInWithEmailPassword(' ada@example.com ', _password);

      expect(backend.requests.single.path, '/auth/app/login/');
      expect(backend.requests.single.bearer, isNull);
      expect(backend.requests.single.body, {
        'email': 'ada@example.com',
        'password': _password,
      });
      expect(app.state.userId, '7');
      expect(app.state.jwtToken, backend.access);
      expect(app.state.isLoading, isFalse);
      expect(await app.stored(), {
        'access': backend.access,
        'refresh': 'refresh-1',
      });
      expect(app.push.calls, ['syncAfterLogin']);

      await app.api.get('/thing/');
      expect(backend.requests.last.bearer, 'Bearer ${backend.access}');
    });

    test('a refusal says so, and leaves nobody signed in', () async {
      final app = launch();
      await app.restored();
      backend.answers['/auth/app/login/'] = (401, {'detail': 'No account'});

      await expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', 'wrong'),
        failsWith(signInRefusedMessage),
      );

      expect(app.state.isAuthenticated, isFalse);
      expect(app.state.isLoading, isFalse);
      // The form shows it. An error here would show it a second time.
      expect(app.state.error, isNull);
      expect(await app.stored(), isNull);
      expect(app.push.calls, isEmpty);
    });

    test("a locked account shows the server's own sentence", () async {
      final app = launch();
      await app.restored();
      const locked = 'Too many failed sign-ins. Try again in 15 minutes.';
      backend.answers['/auth/app/login/'] = (
        429,
        {'error': locked, 'message': locked},
      );

      await expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', _password),
        failsWith(locked),
      );
    });

    test("a rate limit shows the server's full sentence", () async {
      final app = launch();
      await app.restored();
      const wait = 'You have made too many requests. Please wait.';
      backend.answers['/auth/app/login/'] = (
        429,
        {'error': 'Rate limit exceeded', 'message': wait},
      );

      await expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', _password),
        failsWith(wait),
      );
    });

    test("a proxy's page is never shown", () async {
      final app = launch();
      await app.restored();
      backend.answers['/auth/app/login/'] = (403, '<html>Blocked</html>');

      await expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', _password),
        failsWith(signInFailedMessage),
      );
    });

    test('with no connection it says that', () async {
      final app = launch();
      await app.restored();
      await backend.close();

      await expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', _password),
        failsWith('No internet connection. Please check your network.'),
      );
    });

    test('an answer without a token is a failure', () async {
      final app = launch();
      await app.restored();
      backend.answers['/auth/app/login/'] = (200, {'access': 'not-a-token'});

      await expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', _password),
        failsWith(signInFailedMessage),
      );
      expect(app.state.isAuthenticated, isFalse);
    });

    test('a phone that cannot store the tokens still signs in', () async {
      final app = launch();
      await app.restored();
      _failStorage(_Storage.write);

      await app.auth.signInWithEmailPassword('ada@example.com', _password);

      expect(app.state.isAuthenticated, isTrue);
    });

    test('a sign-out while it runs wins', () async {
      final app = launch();
      await app.restored();
      final gate = backend.holds['/auth/app/login/'] = Completer<void>();

      final signingIn = expectLater(
        app.auth.signInWithEmailPassword('ada@example.com', _password),
        throwsA(isA<AuthException>()),
      );
      await backend.reached('/auth/app/login/');
      await app.auth.signOut();
      gate.complete();
      await signingIn;

      expect(app.state.isAuthenticated, isFalse);
      expect(app.api.hasAuthToken, isFalse);
      expect(await app.stored(), isNull);
    });
  });

  group('signing up', () {
    test('sends the consent and signs in', () async {
      final app = launch();
      await app.restored();

      await app.auth.register(
        username: ' ada ',
        email: 'ada@example.com',
        password: _password,
      );

      expect(backend.requests.single.path, '/auth/app/register/');
      expect(backend.requests.single.body, {
        'username': 'ada',
        'email': 'ada@example.com',
        'password': _password,
        'accepted_terms': true,
      });
      expect(app.state.userId, '7');
      expect(app.push.calls, ['syncAfterLogin']);
    });

    test("a refusal shows the server's own sentence", () async {
      final app = launch();
      await app.restored();
      const taken = 'User with these credentials already exists';
      backend.answers['/auth/app/register/'] = (400, {'error': taken});

      await expectLater(
        app.auth.register(
          username: 'ada',
          email: 'ada@example.com',
          password: _password,
        ),
        failsWith(taken),
      );
      expect(app.state.isAuthenticated, isFalse);
    });
  });

  group('at launch', () {
    test('a stored sign-in needs no connection', () async {
      await signedIn();
      await backend.close();

      final app = launch();
      expect(app.state.isLoading, isTrue);
      await app.restored();

      expect(app.state.userId, '7');
      expect(app.api.authToken, backend.access);
      expect(app.push.calls, ['syncAfterLogin']);
      expect(backend.requests, isEmpty);
    });

    for (final junk in ['', 'not json', '[]', '{"access":"a.b.c"}']) {
      test(
        'stored text that is no sign-in means signed out: "$junk"',
        () async {
          FlutterSecureStorage.setMockInitialValues({
            AuthService.sessionKey: junk,
          });
          final app = launch();
          await app.restored();

          expect(app.state.isAuthenticated, isFalse);
          expect(app.state.error, isNull);
        },
      );
    }

    test('storage that cannot be read means signed out', () async {
      _failStorage(_Storage.read);
      final app = launch();
      await app.restored();

      expect(app.state.isAuthenticated, isFalse);
    });

    test('a sign-in that starts first is not undone by it', () async {
      await signedIn();
      backend.userId = 8;

      final app = launch();
      await app.auth.signInWithEmailPassword('bob@example.com', _password);
      await pumpEventQueue();

      expect(app.state.userId, '8');
      expect(app.api.authToken, backend.access);
    });
  });

  group('when the access token has expired', () {
    test('a new one is fetched and the request is sent again', () async {
      final app = await signedIn();
      final old = backend.access;
      backend.expireAccess();

      await app.api.get('/thing/');

      expect(
        [for (final r in backend.requests) (r.path, r.bearer)],
        [
          ('/thing/', 'Bearer $old'),
          ('/auth/app/refresh/', null),
          ('/thing/', 'Bearer ${backend.access}'),
        ],
      );
      expect(app.state.jwtToken, backend.access);
      // The refresh token was kept, so it is still the stored one.
      expect(await app.stored(), {
        'access': backend.access,
        'refresh': 'refresh-1',
      });
      // The same session: no second push registration.
      expect(app.push.calls, isEmpty);
    });

    test('a replaced refresh token is stored and used next', () async {
      final app = await signedIn();
      backend
        ..rotates = true
        ..expireAccess();
      await app.api.get('/thing/');
      expect((await app.stored())?['refresh'], 'refresh-2');

      backend.expireAccess();
      await app.api.get('/thing/');

      expect(
        [
          for (final r in backend.requests)
            if (r.path == '/auth/app/refresh/') r.body,
        ],
        [
          {'refresh': 'refresh-1'},
          {'refresh': 'refresh-2'},
        ],
      );
    });

    test('a refused refresh signs out, once, and says why', () async {
      final app = await signedIn();
      final errors = <String?>[];
      app.container.listen(authServiceProvider, (_, s) => errors.add(s.error));
      backend
        ..answers['/auth/app/refresh/'] = (401, {'detail': 'Signed out'})
        ..expireAccess();

      await Future.wait([
        for (var i = 0; i < 3; i++)
          expectLater(app.api.get('/thing/'), throwsA(isA<ApiException>())),
      ]);
      await pumpEventQueue();

      expect(app.state.isAuthenticated, isFalse);
      expect(errors, [sessionExpiredMessage]);
      expect(app.api.hasAuthToken, isFalse);
      expect(await app.stored(), isNull);
      expect(app.push.calls, ['revokeDeviceToken']);
    });

    for (final (name, answer) in [
      ('a server fault', (503, <String, Object?>{'error': 'down'})),
      ("a proxy's 401 page", (401, '<html>Sign in to the Wi-Fi</html>')),
      ('a rate limit', (429, <String, Object?>{'error': 'slow down'})),
    ]) {
      test('$name keeps the user signed in', () async {
        final app = await signedIn();
        backend
          ..answers['/auth/app/refresh/'] = answer
          ..expireAccess();

        await expectLater(
          app.api.get('/thing/'),
          throwsA(
            isA<ApiException>().having(
              (e) => e.code,
              'code',
              sessionRefreshUnavailableCode,
            ),
          ),
        );
        expect(app.state.isAuthenticated, isTrue);
        expect((await app.stored())?['refresh'], 'refresh-1');

        // And the next request recovers.
        backend.answers.clear();
        await app.api.get('/thing/');
      });
    }

    test('a sign-out while it runs wins', () async {
      final app = await signedIn();
      backend.expireAccess();
      final gate = backend.holds['/auth/app/refresh/'] = Completer<void>();

      final request = expectLater(
        app.api.get('/thing/'),
        throwsA(isA<ApiException>()),
      );
      await backend.reached('/auth/app/refresh/');
      await app.auth.signOut();
      gate.complete();
      await request;
      await pumpEventQueue();

      expect(app.state.isAuthenticated, isFalse);
      expect(app.state.error, isNull);
      expect(app.api.hasAuthToken, isFalse);
      expect(await app.stored(), isNull);
    });
  });

  group('signing out', () {
    test('ends the session here and on the server', () async {
      final app = await signedIn();
      app.push.onClear = () async {
        // The clear authenticates with the token, so it runs before the
        // token goes.
        await app.api.get('/thing/');
      };

      await app.auth.signOut();
      await backend.reached('/auth/app/logout/');

      expect(app.state.isAuthenticated, isFalse);
      expect(app.state.userId, isNull);
      expect(app.api.hasAuthToken, isFalse);
      expect(await app.stored(), isNull);
      expect(app.push.calls, ['clearOnLogout', 'revokeDeviceToken']);
      expect(
        [for (final r in backend.requests) (r.path, r.bearer)],
        [('/thing/', 'Bearer ${backend.access}'), ('/auth/app/logout/', null)],
      );
      expect(backend.requests.last.body, {'refresh': 'refresh-1'});
    });

    test('works with no connection', () async {
      final app = await signedIn();
      await backend.close();

      await app.auth.signOut();

      expect(app.state.isAuthenticated, isFalse);
      expect(await app.stored(), isNull);
    });

    test('a refresh for its push clear signs nobody in again', () async {
      final app = await signedIn();
      backend
        ..rotates = true
        ..expireAccess();
      final states = <bool>[];
      app.container.listen(
        authServiceProvider,
        (_, s) => states.add(s.isAuthenticated),
      );
      app.push.onClear = () => app.api.get(
        '/thing/',
        options: Options(extra: {ApiService.skipSessionExpiryKey: true}),
      );

      await app.auth.signOut();
      await backend.reached('/auth/app/logout/');

      expect(states, [false]);
      expect(await app.stored(), isNull);
      // The token the refresh brought is the one to end.
      expect(backend.requests.last.body, {'refresh': 'refresh-2'});
    });

    test('tokens that cannot be deleted are reported, not hidden', () async {
      final app = await signedIn();
      _failStorage(_Storage.delete);

      await expectLater(app.auth.signOut(), failsWith(signOutFailedMessage));

      // Still signed in: the next launch would have been.
      expect(app.state.isAuthenticated, isTrue);
      expect(app.state.error, signOutFailedMessage);
    });

    test('after a failed sign-out, new tokens are stored again', () async {
      final app = await signedIn();
      _failStorage(_Storage.delete);
      await expectLater(app.auth.signOut(), failsWith(signOutFailedMessage));

      backend
        ..rotates = true
        ..expireAccess();
      await app.api.get('/thing/');

      expect((await app.stored())?['refresh'], 'refresh-2');
    });
  });

  group("the member's data on the phone", () {
    Future<void> expectForgotten(_App app) async {
      expect(app.unlocks.stored, isNull);
      expect(app.api.forumUnlockTokens, isEmpty);
      expect((await app.mirror.loadCursor()).isInitial, isTrue);
      expect(app.container.read(userProfileServiceProvider).value, isNull);
    }

    Future<_App> withForumData() async {
      final app = await signedIn();
      app.container.listen(userProfileServiceProvider, (_, _) {});
      final profile = await app.container.read(
        userProfileServiceProvider.future,
      );
      expect(profile?.username, 'ada');
      app.unlocks.stored = const ForumUnlocks(uid: '7', tokens: {1: 't1'});
      app.api.setForumUnlockTokens(['t1']);
      await app.mirror.saveCursor(ForumSyncCursor(since: DateTime.utc(2026)));
      return app;
    }

    test('goes when they sign out', () async {
      final app = await withForumData();
      await app.auth.signOut();
      await expectForgotten(app);
    });

    test('goes when their session ends', () async {
      final app = await withForumData();
      backend
        ..answers['/auth/app/refresh/'] = (401, {'detail': 'Signed out'})
        ..expireAccess();
      await expectLater(app.api.get('/thing/'), throwsA(isA<ApiException>()));
      await pumpEventQueue();
      await expectForgotten(app);
    });

    test('a screen still open fetches the next profile', () async {
      final app = await withForumData();
      await app.auth.signOut();
      backend.username = 'bob';

      await app.auth.signInWithEmailPassword('bob@example.com', _password);

      final profile = await app.container.read(
        userProfileServiceProvider.future,
      );
      expect(profile?.username, 'bob');
    });
  });

  test('a disposed service leaves nothing in the API client', () async {
    final app = await signedIn();
    app.container.dispose();
    backend.expireAccess();

    await expectLater(app.api.get('/thing/'), throwsA(isA<ApiException>()));

    expect([for (final r in backend.requests) r.path], ['/thing/']);
  });
}

enum _Storage { read, write, delete }

/// Makes one secure-storage call fail, as a locked keychain does. The
/// package's own test storage keeps its items in the map it is given.
void _failStorage(_Storage fails) =>
    FlutterSecureStorage.setMockInitialValues(_LockedMap(fails));

class _LockedMap extends MapBase<String, String> {
  _LockedMap(this._fails);

  final _Storage _fails;
  final Map<String, String> _inner = {};

  void _check(_Storage call) {
    if (call == _fails) throw StateError('locked');
  }

  @override
  Iterable<String> get keys => _inner.keys;

  @override
  String? operator [](Object? key) {
    _check(_Storage.read);
    return _inner[key];
  }

  @override
  void operator []=(String key, String value) {
    _check(_Storage.write);
    _inner[key] = value;
  }

  @override
  String? remove(Object? key) {
    _check(_Storage.delete);
    return _inner.remove(key);
  }

  @override
  void clear() => _inner.clear();
}

class _App {
  _App(_Backend backend) : api = ApiService(baseUrl: backend.baseUrl) {
    push = _RecordingPush(api);
    container = ProviderContainer(
      overrides: [
        apiServiceProvider.overrideWithValue(api),
        pushRegistrationServiceProvider.overrideWithValue(push),
        forumUnlockStoreProvider.overrideWithValue(unlocks),
        forumSyncStoreProvider.overrideWithValue(mirror),
      ],
      retry: (_, _) => null,
    );
    // Held for as long as the app: the provider disposes itself unwatched.
    container.listen(authServiceProvider, (_, _) {});
  }

  final ApiService api;
  final unlocks = FakeForumUnlockStore();
  final mirror = InMemoryForumSyncStore();
  late final _RecordingPush push;
  late final ProviderContainer container;

  AuthService get auth => container.read(authServiceProvider.notifier);
  AuthState get state => container.read(authServiceProvider);

  Future<void> restored() async {
    while (state.isLoading) {
      await pumpEventQueue(times: 1);
    }
  }

  Future<Map<String, dynamic>?> stored() async {
    final text = await AuthService.authTokenStorage.read(
      key: AuthService.sessionKey,
    );
    return text == null ? null : jsonDecode(text) as Map<String, dynamic>;
  }
}

class _RecordingPush extends PushRegistrationService {
  _RecordingPush(super.apiService);

  final List<String> calls = [];
  Future<void> Function()? onClear;

  @override
  Future<void> syncAfterLogin() async => calls.add('syncAfterLogin');

  @override
  Future<void> clearOnLogout() async {
    calls.add('clearOnLogout');
    await onClear?.call();
  }

  @override
  Future<void> revokeDeviceToken() async => calls.add('revokeDeviceToken');
}

class _Request {
  _Request(this.path, this.bearer, this.body);

  final String path;
  final String? bearer;
  final Object? body;
}

/// The backend as the app sees it: `/auth/app/` hands out tokens, and every
/// other page wants the current access token.
class _Backend {
  _Backend._(this._server, this._savedOverrides)
    : baseUrl = 'http://${_server.address.host}:${_server.port}' {
    _server.listen(_handle);
  }

  static Future<_Backend> start() async {
    // Real loopback HTTP, not the client a test binding installs.
    final saved = HttpOverrides.current;
    HttpOverrides.global = null;
    return _Backend._(
      await HttpServer.bind(InternetAddress.loopbackIPv4, 0),
      saved,
    );
  }

  final HttpServer _server;
  final HttpOverrides? _savedOverrides;

  int userId = 7;
  String username = 'ada';

  /// Whether a refresh replaces the refresh token too.
  bool rotates = false;

  /// Fixed answers by path, in place of the working ones.
  final Map<String, (int, Object)> answers = {};

  /// Delays the next answer on a path.
  final Map<String, Completer<void>> holds = {};

  final List<_Request> requests = [];

  int _accessCount = 0;
  int _refreshCount = 1;
  String access = '';

  /// Kept: a closed server no longer knows its address.
  final String baseUrl;

  void expireAccess() => access = 'expired';

  String _newAccess() {
    String part(Object value) =>
        base64Url.encode(utf8.encode(jsonEncode(value))).replaceAll('=', '');
    return access =
        '${part({'alg': 'HS256'})}.'
        '${part({'user_id': '$userId', 'n': ++_accessCount})}.signature';
  }

  /// Completes once a request for [path] has arrived.
  Future<void> reached(String path) async {
    while (!requests.any((r) => r.path == path)) {
      await Future<void>.delayed(const Duration(milliseconds: 1));
    }
  }

  Future<void> _handle(HttpRequest request) async {
    final raw = await utf8.decodeStream(request);
    final path = request.uri.path;
    final bearer = request.headers.value(HttpHeaders.authorizationHeader);
    requests.add(_Request(path, bearer, raw.isEmpty ? null : jsonDecode(raw)));
    await holds.remove(path)?.future;

    final (status, reply) = answers[path] ?? _answer(path, bearer);
    request.response
      ..statusCode = status
      ..headers.contentType = reply is String
          ? ContentType.html
          : ContentType.json
      ..write(reply is String ? reply : jsonEncode(reply));
    await request.response.close();
  }

  (int, Object) _answer(String path, String? bearer) {
    switch (path) {
      case '/auth/app/login/' || '/auth/app/register/':
        return (
          path.endsWith('login/') ? 200 : 201,
          {'access': _newAccess(), 'refresh': 'refresh-$_refreshCount'},
        );
      case '/auth/app/refresh/':
        if (rotates) _refreshCount++;
        return (
          200,
          {
            'access': _newAccess(),
            if (rotates) 'refresh': 'refresh-$_refreshCount',
          },
        );
      case '/auth/app/logout/':
        return (204, '');
    }
    if (bearer != 'Bearer $access') return (401, {'detail': 'Token expired'});
    if (path == '/auth/user/') {
      return (
        200,
        {
          'authenticated': true,
          'user': {
            'id': userId,
            'username': username,
            'email': '$username@example.com',
            'first_name': '',
            'last_name': '',
            'date_joined': '2026-01-01T00:00:00Z',
          },
        },
      );
    }
    return (200, {'ok': true});
  }

  Future<void> close() async {
    await _server.close(force: true);
    HttpOverrides.global = _savedOverrides;
  }
}
