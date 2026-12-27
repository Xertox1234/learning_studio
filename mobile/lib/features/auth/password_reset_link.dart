import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../services/api_service.dart';

/// The website's password reset page, on the API's own address. The app signs
/// in to the same account, so a password chosen there works here.
Uri passwordResetUri(String apiBaseUrl) =>
    Uri.parse(apiBaseUrl).replace(path: '/accounts/password/reset/');

final passwordResetUriProvider = Provider<Uri>(
  (ref) => passwordResetUri(ref.watch(apiServiceProvider).baseUrl),
);
