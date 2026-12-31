import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'firebase_options.dart';
import 'core/theme/app_theme.dart';
import 'config/density_notifier.dart';
import 'config/theme_provider.dart';
import 'core/constants/app_brand.dart';
import 'core/routing/app_router.dart';
import 'services/auth_service.dart';
import 'services/push_foreground_presenter.dart';
import 'services/push_message_router_service.dart';
import 'services/push_registration_service.dart';
import 'shared/root_scaffold_messenger.dart';
import 'shared/widgets/reduced_motion.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  runApp(
    ProviderScope(
      overrides: [
        pushAvailableProvider.overrideWithValue(await _startFirebase()),
      ],
      child: const MyApp(),
    ),
  );
}

/// Starts Firebase, which carries push notifications and nothing else.
///
/// Whether it started. Without the FIREBASE_* values (see `.env.example`) the
/// app works, and the Inbox shows what a push would have.
Future<bool> _startFirebase() async {
  try {
    await Firebase.initializeApp(
      options: DefaultFirebaseOptions.currentPlatform,
    );
    FirebaseMessaging.onBackgroundMessage(pushBackgroundMessageHandler);
    return true;
  } catch (error) {
    debugPrint('[MAIN] No Firebase, so no push notifications: $error');
    return false;
  }
}

class MyApp extends ConsumerWidget {
  const MyApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final themeChoice = ref.watch(themeChoiceProvider);
    final density = ref.watch(densityProvider);
    final router = ref.watch(appRouterProvider);
    ref.watch(authServiceProvider);
    ref.watch(pushMessageRouterServiceProvider);
    // Foreground pushes: in-app banner and data refresh.
    ref.watch(pushForegroundPresenterProvider);
    ref.listen<AuthState>(authServiceProvider, (previous, next) {
      final error = next.error;
      if (error == null || error == previous?.error) return;

      WidgetsBinding.instance.addPostFrameCallback((_) {
        rootScaffoldMessengerKey.currentState
          ?..clearSnackBars()
          ..showSnackBar(SnackBar(content: Text(error)));
      });
    });

    return MaterialApp.router(
      title: AppBrand.name,
      debugShowCheckedModeBanner: false,
      scaffoldMessengerKey: rootScaffoldMessengerKey,
      theme: AppTheme.build(Brightness.light, density),
      darkTheme: AppTheme.build(
        Brightness.dark,
        density,
        ultraDark: themeChoice == AppThemeChoice.ultraDark,
      ),
      themeMode: themeChoice.themeMode,
      routerConfig: router,
      builder: (context, child) => ReducedMotion(child: child!),
    );
  }
}
