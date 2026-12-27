import 'dart:async';

import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../core/routing/app_router.dart';

/// Registered via `FirebaseMessaging.onBackgroundMessage` in `main.dart`,
/// before `runApp()`. The `vm:entry-point` pragma is required for Android AOT
/// builds: without it the release compiler drops the handler.
///
/// It runs in a separate isolate with no widget tree, provider scope or
/// router, so it cannot navigate. All it does is log, in debug builds.
@pragma('vm:entry-point')
Future<void> pushBackgroundMessageHandler(RemoteMessage message) async {
  if (kDebugMode) {
    debugPrint('[PUSH] Background message received: ${message.data}');
  }
}

/// Opens the forum topic a tapped push notification is about, at the post when
/// the payload names one.
///
/// Separate from `PushRegistrationService`: registering the device is scoped
/// to a signed-in session, routing taps to the app's whole lifetime.
///
/// FCM has two entry points for a tap, both wired here:
/// - **Cold start**: the tap launched the app.
///   [FirebaseMessaging.getInitialMessage] returns the message; it is checked
///   once, right after construction.
/// - **Warm resume**: the app was already running.
///   [FirebaseMessaging.onMessageOpenedApp] fires the message.
///
/// On a cold start the splash screen is up, and about two seconds after launch
/// it goes to Practice, which would wipe out a page pushed on top of it. So a
/// cold start goes to Practice first: the splash redirects only while it is
/// still the current route. A warm resume skips that step, because it would
/// discard whatever screen the person was on.
class PushMessageRouterService {
  PushMessageRouterService(this.routerAccessor) {
    _openedAppSubscription = FirebaseMessaging.onMessageOpenedApp.listen(
      (message) => _route(message, isColdStart: false),
    );
    unawaited(_checkInitialMessage());
  }

  /// Reads the live router on every navigation rather than keeping one.
  final GoRouter Function() routerAccessor;

  /// Test seam: a lazy getter, so constructing this service in a test never
  /// touches Firebase.
  @visibleForTesting
  FirebaseMessaging get messaging => FirebaseMessaging.instance;

  StreamSubscription<RemoteMessage>? _openedAppSubscription;

  /// Bumped by [detach]. [_checkInitialMessage] gives up if it changed while
  /// it waited.
  int _epoch = 0;

  Future<void> _checkInitialMessage() async {
    final epoch = _epoch;
    try {
      final initial = await messaging.getInitialMessage();
      if (initial == null || epoch != _epoch) return;
      _route(initial, isColdStart: true);
    } catch (e) {
      // Without Firebase set up, reading [messaging] throws.
      if (kDebugMode) {
        debugPrint('[PUSH] getInitialMessage check failed: $e');
      }
    }
  }

  /// Routes a tap on the in-app foreground banner: the app is running, so it
  /// is a warm tap.
  void routeTap(RemoteMessage message) => _route(message, isColdStart: false);

  void _route(RemoteMessage message, {required bool isColdStart}) {
    final topicId = _parseId(message.data['topic_id']);
    // Nothing to open: a payload about no topic, or a malformed one.
    if (topicId == null) return;
    final postId = _parseId(message.data['post_id']);

    final router = routerAccessor();
    if (isColdStart) router.go(AppRoutes.practice);
    router.pushNamed(
      'forumTopic',
      pathParameters: {'id': '$topicId'},
      queryParameters: postId == null ? {} : {'postId': '$postId'},
    );
  }

  /// Stops listening.
  void detach() {
    _epoch++;
    _openedAppSubscription?.cancel();
    _openedAppSubscription = null;
  }
}

/// Parses an FCM data-payload value, always a string when present, as an int.
int? _parseId(dynamic raw) => raw == null ? null : int.tryParse('$raw');

/// Watched (not read) from `MyApp.build()`, so its listeners live as long as
/// the app.
final pushMessageRouterServiceProvider = Provider<PushMessageRouterService>((
  ref,
) {
  final service = PushMessageRouterService(() => ref.read(appRouterProvider));
  ref.onDispose(service.detach);
  return service;
});
