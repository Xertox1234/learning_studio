import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../services/api_service.dart';

/// The two published legal documents.
enum LegalDoc { privacy, terms }

/// The page at [path] on the website that serves the API at [apiBaseUrl].
Uri siteUri(String path, String apiBaseUrl) =>
    Uri.parse(apiBaseUrl).replace(path: path);

/// The page of [doc] on that website.
Uri legalUri(LegalDoc doc, String apiBaseUrl) =>
    siteUri(doc == LegalDoc.privacy ? '/privacy' : '/terms', apiBaseUrl);

/// Opens [doc] in the in-app browser.
Future<void> openLegalDoc(BuildContext context, LegalDoc doc) =>
    _open(context, (api) => legalUri(doc, api));

/// Opens the website's page at [path] in the in-app browser.
Future<void> openSitePage(BuildContext context, String path) =>
    _open(context, (api) => siteUri(path, api));

Future<void> _open(BuildContext context, Uri Function(String api) page) async {
  final messenger = ScaffoldMessenger.of(context);
  final api = ProviderScope.containerOf(
    context,
    listen: false,
  ).read(apiServiceProvider);
  var opened = false;
  try {
    opened = await launchUrl(
      page(api.baseUrl),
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
