import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:webview_flutter/webview_flutter.dart';
import 'package:webview_flutter_android/webview_flutter_android.dart';
import 'package:webview_flutter_wkwebview/webview_flutter_wkwebview.dart';

import '../../../services/api_service.dart';

/// What the session's page (`frontend/src/practice/main.ts`) and this app
/// understand of each other. Both sides send it along.
const sessionPageVersion = 1;

/// The colour behind the page, and before it is there.
const sessionDark = Color(0xFF071530);

/// Something the page says.
sealed class PageMessage {
  const PageMessage();

  /// Null for anything that is not a message of this version.
  static PageMessage? read(String text) {
    try {
      return switch (jsonDecode(text)) {
        {'version': sessionPageVersion, 'type': 'ready'} => const PageReady(),
        {
          'version': sessionPageVersion,
          'type': 'part',
          'solved': final int solved,
          'firstTime': final int firstTime,
        } =>
          PagePart(solved: solved, firstTime: firstTime),
        {
          'version': sessionPageVersion,
          'type': 'finished',
          'firstTime': final int firstTime,
        } =>
          PageFinished(firstTime: firstTime),
        {'version': sessionPageVersion, 'type': 'close'} => const PageClosed(),
        {'version': sessionPageVersion, 'type': 'sound', 'on': final bool on} =>
          PageSound(on: on),
        {'version': sessionPageVersion, 'type': 'failed'} => const PageFailed(),
        _ => null,
      };
    } on FormatException {
      return null;
    }
  }
}

/// It waits for its session.
class PageReady extends PageMessage {
  const PageReady();
}

/// [solved] parts are done now, [firstTime] of them at the first try.
class PagePart extends PageMessage {
  const PagePart({required this.solved, required this.firstTime});

  final int solved;
  final int firstTime;
}

/// The last words have been said.
class PageFinished extends PageMessage {
  const PageFinished({required this.firstTime});

  final int firstTime;
}

class PageClosed extends PageMessage {
  const PageClosed();
}

class PageSound extends PageMessage {
  const PageSound({required this.on});

  final bool on;
}

/// It can't play the session, or could not be loaded at all.
class PageFailed extends PageMessage {
  const PageFailed();
}

/// A page of our own site that plays one session.
abstract class SessionPage {
  Stream<PageMessage> get messages;

  /// Hands over the session, once the page is ready. The sign-in never goes in.
  void open(Map<String, dynamic> opening);

  /// Everything stands still until a tap on the page.
  void pause();

  Widget get view;

  void dispose();
}

/// Loads a new page each time. A test gives one that needs no web view.
final sessionPageProvider = Provider<SessionPage Function()>((ref) {
  final address = sessionAddress(ref.watch(apiServiceProvider).baseUrl);
  return () => WebSessionPage(address);
});

/// Where the page is, on the site that [apiBase] belongs to.
Uri sessionAddress(String apiBase) =>
    Uri.parse(apiBase).resolve('/practice-session/');

/// The code that hands [opening] to the page. JSON is JavaScript too.
String openingCode(Map<String, dynamic> opening) =>
    'window.practiceSession.open(${jsonEncode(opening)})';

bool isPage(Uri page, String? url) => url != null && Uri.tryParse(url) == page;

/// Whether the web view may load [url]: [page] itself, and in it the frame
/// that shows the learner's page, which is written and never fetched.
bool mayLoad(Uri page, String url, {required bool isMainFrame}) => isMainFrame
    ? isPage(page, url)
    : url == 'about:srcdoc' || url == 'about:blank';

/// [SessionPage] in the phone's own web view.
class WebSessionPage implements SessionPage {
  WebSessionPage(this._address) {
    unawaited(_load());
  }

  /// How long the screen stays on after the page last said something.
  static const _awake = Duration(minutes: 3);

  final Uri _address;
  final _messages = StreamController<PageMessage>.broadcast();
  final WebViewController _web = WebViewController.fromPlatformCreationParams(
    defaultTargetPlatform == TargetPlatform.iOS
        ? WebKitWebViewControllerCreationParams(
            allowsInlineMediaPlayback: true,
            // The characters talk without a tap for each line.
            mediaTypesRequiringUserAction: const {},
          )
        : const PlatformWebViewControllerCreationParams(),
  );
  Timer? _sleep;
  bool _isDisposed = false;

  @override
  late final Widget view = WebViewWidget(controller: _web);

  @override
  Stream<PageMessage> get messages => _messages.stream;

  Future<void> _load() async {
    _stayAwake();
    try {
      await _web.setJavaScriptMode(JavaScriptMode.unrestricted);
      await _web.setBackgroundColor(sessionDark);
      await _web.enableZoom(false);
      switch (_web.platform) {
        case final WebKitWebViewController web:
          await web.setAllowsBackForwardNavigationGestures(false);
        case final AndroidWebViewController web:
          await web.setMediaPlaybackRequiresUserGesture(false);
          // The page is told the text size. Android would enlarge it again.
          await web.setTextZoom(100);
      }
      await _web.setNavigationDelegate(
        NavigationDelegate(
          onNavigationRequest: (request) =>
              _isDisposed ||
                  mayLoad(
                    _address,
                    request.url,
                    isMainFrame: request.isMainFrame,
                  )
              ? NavigationDecision.navigate
              : NavigationDecision.prevent,
          onWebResourceError: (error) {
            // A recording or a picture that fails is the page's own business.
            final ended =
                error.errorType ==
                WebResourceErrorType.webContentProcessTerminated;
            if (ended ||
                (error.isForMainFrame ?? false) &&
                    isPage(_address, error.url)) {
              _fail('${error.errorCode} ${error.description}');
            }
          },
          onHttpError: (error) {
            final url = error.request?.uri ?? error.response?.uri;
            // An iPhone tells of pages only, and never which.
            if (url == null || isPage(_address, '$url')) {
              _fail('${error.response?.statusCode}');
            }
          },
        ),
      );
      // The page looks for this once, as it loads.
      await _web.addJavaScriptChannel(
        'PracticeApp',
        onMessageReceived: (message) {
          _stayAwake();
          final read = PageMessage.read(message.message);
          if (read != null) _say(read);
        },
      );
      if (_isDisposed) return;
      await _web.loadRequest(_address);
    } catch (error) {
      _fail('$error');
    }
  }

  void _fail(String why) {
    debugPrint('[PRACTICE] The session page failed: $why');
    _say(const PageFailed());
  }

  void _say(PageMessage message) {
    if (!_isDisposed) _messages.add(message);
  }

  @override
  void open(Map<String, dynamic> opening) => unawaited(
    _web
        .runJavaScript(openingCode(opening))
        .catchError((Object error) => _fail('$error')),
  );

  @override
  void pause() => unawaited(
    // Before the page has loaded there is nothing to pause.
    _web.runJavaScript('window.practiceSession?.pause()').catchError((_) {}),
  );

  @override
  void dispose() {
    _isDisposed = true;
    _sleep?.cancel();
    unawaited(_stayOn(false));
    unawaited(_messages.close());
    // The web view outlives its widget for a while, and would go on talking.
    // It refuses an empty text.
    unawaited(_web.loadHtmlString('<html></html>').catchError((_) {}));
  }

  /// Someone who listens or thinks does not touch the phone, which would turn
  /// its screen off. One that is left lying may.
  void _stayAwake() {
    if (_isDisposed) return;
    _sleep?.cancel();
    _sleep = Timer(_awake, () => unawaited(_stayOn(false)));
    unawaited(_stayOn(true));
  }

  static const _screen = MethodChannel('learning_studio/screen');

  static Future<void> _stayOn(bool on) async {
    try {
      await _screen.invokeMethod<void>('stayOn', on);
    } catch (error) {
      debugPrint('[PRACTICE] The screen may turn off: $error');
    }
  }
}
