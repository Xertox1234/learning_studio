import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../core/routing/app_router.dart';
import '../../core/constants/app_brand.dart';
import '../../core/theme/studio_theme.dart';
import '../../services/auth_service.dart';
import 'consent_checkbox.dart';
import 'login_screen.dart'
    show AuthErrorBanner, dismissAfterAuth, validateEmail, validatePassword;
import 'return_address.dart';

/// Creates a website account and signs in to it.
///
/// The site mails a link to confirm the address. Nothing in the app waits for
/// it, so this screen leaves at once.
class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _formKey = GlobalKey<FormState>();
  final _usernameController = TextEditingController();
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmController = TextEditingController();
  bool _obscurePassword = true;
  bool _submitting = false;
  bool _acceptedTerms = false;
  String? _error;

  @override
  void dispose() {
    _usernameController.dispose();
    _emailController.dispose();
    _passwordController.dispose();
    _confirmController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_submitting || !_acceptedTerms) return;
    if (!(_formKey.currentState?.validate() ?? false)) return;

    setState(() {
      _submitting = true;
      _error = null;
    });

    try {
      await ref
          .read(authServiceProvider.notifier)
          .register(
            username: _usernameController.text,
            email: _emailController.text,
            password: _passwordController.text,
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

  @override
  Widget build(BuildContext context) {
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;

    return Scaffold(
      appBar: AppBar(title: const Text('Create account')),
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
                      'Join ${AppBrand.name}',
                      style: Theme.of(context).textTheme.headlineSmall,
                      textAlign: TextAlign.center,
                    ),
                    SizedBox(height: ext.gapY * 2),
                    TextFormField(
                      controller: _usernameController,
                      decoration: const InputDecoration(
                        labelText: 'Username',
                        helperText: 'Shown on your forum posts',
                        prefixIcon: Icon(LucideIcons.user),
                      ),
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.newUsername],
                      autocorrect: false,
                      enabled: !_submitting,
                      validator: validateUsername,
                    ),
                    SizedBox(height: ext.gapY),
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
                        helperText: 'At least $minPasswordLength characters',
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
                      textInputAction: TextInputAction.next,
                      autofillHints: const [AutofillHints.newPassword],
                      enabled: !_submitting,
                      validator: validatePassword,
                    ),
                    SizedBox(height: ext.gapY),
                    TextFormField(
                      controller: _confirmController,
                      decoration: const InputDecoration(
                        labelText: 'Confirm password',
                        prefixIcon: Icon(LucideIcons.lock),
                      ),
                      obscureText: _obscurePassword,
                      textInputAction: TextInputAction.done,
                      enabled: !_submitting,
                      validator: (v) => v != _passwordController.text
                          ? 'Passwords do not match'
                          : null,
                      onFieldSubmitted: (_) => _submit(),
                    ),
                    if (_error != null) ...[
                      SizedBox(height: ext.gapY),
                      AuthErrorBanner(message: _error!),
                    ],
                    SizedBox(height: ext.gapY),
                    ConsentCheckbox(
                      value: _acceptedTerms,
                      onChanged: (v) => setState(() => _acceptedTerms = v),
                    ),
                    SizedBox(height: ext.gapY),
                    FilledButton(
                      onPressed: (_submitting || !_acceptedTerms)
                          ? null
                          : _submit,
                      child: _submitting
                          ? const SizedBox(
                              height: 20,
                              width: 20,
                              child: CircularProgressIndicator(strokeWidth: 2),
                            )
                          : const Text('Create account'),
                    ),
                    SizedBox(height: ext.gapY),
                    TextButton(
                      onPressed: _submitting
                          ? null
                          : () => context.pushReplacement(
                              signInLocation(
                                AppRoutes.login,
                                from: returnAddressOf(context),
                              ),
                            ),
                      child: const Text('Already have an account? Sign in'),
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

final _usernamePattern = RegExp(r'^[\p{L}\p{N}_.+-]+$', unicode: true);

/// The website's rules for a username (`create_account` in the backend).
String? validateUsername(String? value) {
  final username = value?.trim() ?? '';
  if (username.isEmpty) return 'Choose a username';
  if (username.length > 150) return 'Use 150 characters or fewer';
  if (!_usernamePattern.hasMatch(username)) {
    return 'Use letters, numbers and . + - _ only';
  }
  return null;
}
