import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../services/api_service.dart';

/// The two published legal documents.
enum LegalDoc { privacy, terms }

/// The page of [doc] on the website that serves the API at [apiBaseUrl].
Uri legalUri(LegalDoc doc, String apiBaseUrl) => Uri.parse(
  apiBaseUrl,
).replace(path: doc == LegalDoc.privacy ? '/privacy' : '/terms');

/// Opens [doc] in the in-app browser.
Future<void> openLegalDoc(BuildContext context, LegalDoc doc) async {
  final messenger = ScaffoldMessenger.of(context);
  final api = ProviderScope.containerOf(
    context,
    listen: false,
  ).read(apiServiceProvider);
  var opened = false;
  try {
    opened = await launchUrl(
      legalUri(doc, api.baseUrl),
      mode: LaunchMode.inAppBrowserView,
    );
  } catch (_) {
    opened = false;
  }
  if (!opened) {
    messenger.showSnackBar(
      const SnackBar(content: Text("Couldn't open the page")),
    );
  }
}
