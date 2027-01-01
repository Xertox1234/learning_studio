import 'dart:convert';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/features/practice/services/session_page.dart';
import 'package:webview_flutter_platform_interface/webview_flutter_platform_interface.dart';

final _address = Uri.parse('http://fake.local/practice-session/');

/// The phone's side of a web view, without a phone.
class _FakePlatform extends WebViewPlatform {
  late _FakeController web;
  late _FakeDelegate delegate;

  @override
  PlatformWebViewController createPlatformWebViewController(
    PlatformWebViewControllerCreationParams params,
  ) => web = _FakeController(params);

  @override
  PlatformNavigationDelegate createPlatformNavigationDelegate(
    PlatformNavigationDelegateCreationParams params,
  ) => delegate = _FakeDelegate(params);
}

class _FakeController extends PlatformWebViewController {
  _FakeController(super.params) : super.implementation();

  final List<String> shown = [];
  late JavaScriptChannelParams channel;

  void say(String type) => channel.onMessageReceived(
    JavaScriptMessage(message: jsonEncode({'version': 1, 'type': type})),
  );

  @override
  Future<void> setJavaScriptMode(JavaScriptMode mode) async {}
  @override
  Future<void> setBackgroundColor(Color color) async {}
  @override
  Future<void> enableZoom(bool enabled) async {}
  @override
  Future<void> setPlatformNavigationDelegate(
    PlatformNavigationDelegate handler,
  ) async {}
  @override
  Future<void> addJavaScriptChannel(JavaScriptChannelParams params) async =>
      channel = params;
  @override
  Future<void> loadRequest(LoadRequestParams params) async =>
      shown.add('${params.uri}');
  @override
  Future<void> loadHtmlString(String html, {String? baseUrl}) async =>
      shown.add(html);
}

class _FakeDelegate extends PlatformNavigationDelegate {
  _FakeDelegate(super.params) : super.implementation();

  late HttpResponseErrorCallback onHttpError;

  @override
  Future<void> setOnNavigationRequest(NavigationRequestCallback call) async {}
  @override
  Future<void> setOnWebResourceError(WebResourceErrorCallback call) async {}
  @override
  Future<void> setOnHttpError(HttpResponseErrorCallback call) async =>
      onHttpError = call;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late _FakePlatform platform;
  late List<Object?> screen;

  setUp(() {
    WebViewPlatform.instance = platform = _FakePlatform();
    screen = [];
    final messenger =
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger;
    const channel = MethodChannel('learning_studio/screen');
    messenger.setMockMethodCallHandler(channel, (call) async {
      screen.add(call.arguments);
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
  });

  Future<(WebSessionPage, List<PageMessage>)> load() async {
    final page = WebSessionPage(_address);
    final said = <PageMessage>[];
    page.messages.listen(said.add);
    await pumpEventQueue();
    return (page, said);
  }

  test('put away, it shows an empty page and lets the screen go off', () async {
    final (page, said) = await load();
    expect(platform.web.shown, ['$_address']);
    platform.web.say('ready');
    await pumpEventQueue();
    expect(said, [isA<PageReady>()]);
    expect(screen.last, isTrue);

    page.dispose();
    await pumpEventQueue();
    expect(platform.web.shown, hasLength(2));
    expect(platform.web.shown.last, isNot(contains('fake.local')));
    expect(screen.last, isFalse);
    // What it still says is nobody's business.
    platform.web.say('finished');
    await pumpEventQueue();
    expect(said, hasLength(1));
  });

  // An iPhone tells of pages only, and never which; Android of every file.
  for (final (what, url, fails) in [
    ('the page, on an iPhone', null, true),
    ('the page, on Android', '$_address', true),
    ('a recording', 'http://fake.local/media/alto.mp3', false),
  ]) {
    test('an error from the server for $what', () async {
      final (page, said) = await load();
      platform.delegate.onHttpError(
        HttpResponseError(
          request: url == null ? null : WebResourceRequest(uri: Uri.parse(url)),
          response: const WebResourceResponse(uri: null, statusCode: 503),
        ),
      );
      await pumpEventQueue();
      expect(said, fails ? [isA<PageFailed>()] : isEmpty);
      page.dispose();
    });
  }
}
