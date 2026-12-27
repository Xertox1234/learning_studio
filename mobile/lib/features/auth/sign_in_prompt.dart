import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/routing/app_router.dart';
import '../../core/theme/studio_theme.dart';
import 'return_address.dart';

/// What a page that needs an account shows to someone who is signed out: why
/// to sign in, and the two ways to do it.
///
/// The page shows this itself instead of the router redirecting to `/login`:
/// a tab that sends you elsewhere the moment you tap it reads as broken.
class SignInPrompt extends StatelessWidget {
  const SignInPrompt({
    super.key,
    required this.icon,
    required this.title,
    required this.message,
  });

  final IconData icon;
  final String title;
  final String message;

  /// Signing in comes back to this page, where it shows that it worked.
  void _open(BuildContext context, String route) => context.push(
    signInLocation(route, from: GoRouterState.of(context).uri.toString()),
  );

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final ext = context.studio;
    return Center(
      child: SingleChildScrollView(
        padding: EdgeInsets.all(ext.padScreen),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              ExcludeSemantics(
                child: Icon(icon, size: 56, color: theme.colorScheme.primary),
              ),
              SizedBox(height: ext.gapY),
              Text(
                title,
                style: theme.textTheme.headlineSmall,
                textAlign: TextAlign.center,
              ),
              SizedBox(height: ext.gapY),
              Text(
                message,
                style: theme.textTheme.bodyMedium?.copyWith(color: ext.ink2),
                textAlign: TextAlign.center,
              ),
              SizedBox(height: ext.gapY * 2),
              SizedBox(
                width: double.infinity,
                child: FilledButton(
                  onPressed: () => _open(context, AppRoutes.login),
                  child: const Text('Sign in'),
                ),
              ),
              SizedBox(height: ext.gapY),
              SizedBox(
                width: double.infinity,
                child: OutlinedButton(
                  onPressed: () => _open(context, AppRoutes.register),
                  child: const Text('Create an account'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
