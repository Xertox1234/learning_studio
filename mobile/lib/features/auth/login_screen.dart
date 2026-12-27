import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/routing/app_router.dart';
import '../../shared/widgets/studio_notice.dart';
import '../../core/theme/studio_theme.dart';
import '../../services/auth_service.dart';
import '../forum/services/forum_link_launcher.dart';
import 'password_reset_link.dart';
import 'return_address.dart';

/// Sign-in with the email and password of the website account.
///
/// **On success this screen dismisses itself** via [dismissAfterAuth]. The
/// router's redirect only covers a screen reached with `go`: it matches on
/// `state.uri.path`, which stays that of the page underneath when this one is
/// PUSHED.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _formKey = GlobalKey<FormState>();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  bool _obscurePassword = true;
  bool _submitting = false;
  String? _error;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting) return;
    if (!(_formKey.currentState?.validate() ?? false)) return;

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await ref
          .read(authServiceProvider.notifier)
          .signInWithEmailPassword(
            _emailController.text,
            _passwordController.text,
          );
      if (!mounted) return;
      dismissAfterAuth(context);
    } on AuthException catch (e) {
      if (!mounted) return;
      setState(() => _error = e.message);
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  /// The website's own page mails the reset link. It is the same account.
  Future<void> _openForgotPassword() async {
    final messenger = ScaffoldMessenger.of(context);
    var opened = false;
    try {
      opened = await ref.read(forumLinkLauncherProvider)(
        ref.read(passwordResetUriProvider),
      );
    } catch (_) {
      // No browser to open it with: said below.
    }
    if (!opened) {
      messenger.showSnackBar(
        const SnackBar(content: Text('Could not open the reset page.')),
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;

    return Scaffold(
      appBar: AppBar(title: const Text('Sign in')),
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: EdgeInsets.all(ext.padScreen),
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 420),
              child: Form(
                key: _formKey,
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      'Welcome back',
                      style: Theme.of(context).textTheme.headlineSmall,
                      textAlign: TextAlign.center,
                    ),
                    SizedBox(height: ext.gapY * 2),
                    TextFormField(
                      controller: _emailController,
                      decoration: const InputDecoration(
                        labelText: 'Email',
                        prefixIcon: Icon(LucideIcons.mail),
                      ),
                      keyboardType: TextInputType.emailAddress,
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.email],
                      autocorrect: false,
                      enabled: !_submitting,
                      validator: validateEmail,
                    ),
                    SizedBox(height: ext.gapY),
                    TextFormField(
                      controller: _passwordController,
                      decoration: InputDecoration(
                        labelText: 'Password',
                        prefixIcon: const Icon(LucideIcons.lock),
                        suffixIcon: IconButton(
                          icon: Icon(
                            _obscurePassword
                                ? LucideIcons.eye
                                : LucideIcons.eyeOff,
                          ),
                          tooltip: _obscurePassword
                              ? 'Show password'
                              : 'Hide password',
                          onPressed: () => setState(
                            () => _obscurePassword = !_obscurePassword,
                          ),
                        ),
                      ),
                      obscureText: _obscurePassword,
                      textInputAction: TextInputAction.done,
                      autofillHints: const [AutofillHints.password],
                      enabled: !_submitting,
                      validator: (v) => (v == null || v.isEmpty)
                          ? 'Enter your password'
                          : null,
                      onFieldSubmitted: (_) => _submit(),
                    ),
                    Align(
                      alignment: Alignment.centerRight,
                      child: TextButton(
                        onPressed: _submitting ? null : _openForgotPassword,
                        child: const Text('Forgot password?'),
                      ),
                    ),
                    if (_error != null) ...[
                      SizedBox(height: ext.gapY),
                      AuthErrorBanner(message: _error!),
                    ],
                    SizedBox(height: ext.gapY * 2),
                    FilledButton(
                      onPressed: _submitting ? null : _submit,
                      child: _submitting
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('Sign in'),
                    ),
                    SizedBox(height: ext.gapY),
                    TextButton(
                      // pushReplacement, not push: bouncing between sign-in and
                      // register would otherwise stack a page per tap.
                      onPressed: _submitting
                          ? null
                          : () => context.pushReplacement(
                              signInLocation(
                                AppRoutes.register,
                                from: returnAddressOf(context),
                              ),
                            ),
                      child: const Text("Don't have an account? Create one"),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Leave an auth screen once sign-in has actually succeeded.
///
/// **The router's redirect cannot do this, and `context.pop()` does not work
/// either.** Both were tried against the production router and observed:
///
/// `appRouter` matches `authOnlyRoutes.contains(state.uri.path)`, but when this
/// screen is PUSHED the location stays that of the page underneath, so no
/// redirect rule can see the pushed `/login`.
///
/// `context.pop()` reports `canPop() == true` and then changes nothing: the
/// refresh triggered by the auth flip re-parses the route information first.
///
/// Re-navigating to the UNDERLYING location collapses the imperative push, and
/// returns the user to the tab they came from.
///
/// When they arrived by REDIRECT from a protected route the underlying location
/// IS an auth route, so there is nothing to return to. That case lands on
/// Practice, as the router's own redirect does.
///
/// A screen opened with a return address (`pushSignIn`) then gets that page
/// back on top: collapsing the push also drops a page the visitor had pushed
/// before signing in, such as an event opened from a thread.
///
/// Before this, signing in left a fully authenticated user staring at the
/// sign-in form; the owner only discovered it had worked by tapping the back
/// arrow. Regression test: `test/routing/auth_dismiss_test.dart`.
void dismissAfterAuth(BuildContext context) {
  final router = GoRouter.of(context);
  final from = returnAddressOf(context);
  final uri = router.routerDelegate.currentConfiguration.uri;
  final cameFromAnAuthRoute =
      uri.path == AppRoutes.login || uri.path == AppRoutes.register;
  final underneath = cameFromAnAuthRoute ? AppRoutes.practice : uri.toString();
  router.go(underneath);
  if (from != null && !isSamePage(from, underneath)) router.push(from);
}

/// Inline validation shared by the sign-in and register forms.
///
/// Deliberately permissive: the server decides whether an address is good, and a clever local regex only ever produces false rejections.
String? validateEmail(String? value) {
  final email = value?.trim() ?? '';
  if (email.isEmpty) return 'Enter your email';
  if (!email.contains('@') || email.startsWith('@') || email.endsWith('@')) {
    return 'Enter a valid email address';
  }
  return null;
}

/// For a NEW password (sign-up) only: an older account may have a shorter one,
/// and it still signs in.
String? validatePassword(String? value) {
  final password = value ?? '';
  if (password.isEmpty) return 'Enter a password';
  if (password.length < minPasswordLength) {
    return 'Use at least $minPasswordLength characters';
  }
  return null;
}

/// Inline error for a failed sign-in or sign-up, next to its form.
class AuthErrorBanner extends StatelessWidget {
  const AuthErrorBanner({required this.message, super.key});

  final String message;

  @override
  Widget build(BuildContext context) =>
      StudioNotice(message: message, tone: StudioNoticeTone.error);
}
