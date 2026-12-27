import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';

void main() {
  test('a build without the sign-in settings is signed out, and says why '
      'signing in does not work', () async {
    TestWidgetsFlutterBinding.ensureInitialized();
    final container = ProviderContainer(
      overrides: [
        authServiceProvider.overrideWith(UnconfiguredAuthService.new),
      ],
    );
    addTearDown(container.dispose);
    container.listen(authServiceProvider, (_, _) {});
    expect(container.read(authServiceProvider).isAuthenticated, isFalse);

    final auth = container.read(authServiceProvider.notifier);
    final attempts = <String, Future<Object?> Function()>{
      'email': () => auth.signInWithEmailPassword('ada@example.com', 'secret'),
      'register': () => auth.registerWithEmailPassword(
        email: 'ada@example.com',
        password: 'secret',
        displayName: 'Ada',
      ),
      'google': auth.signInWithGoogle,
      'apple': auth.signInWithApple,
      'reset': () => auth.sendPasswordResetEmail('ada@example.com'),
    };
    for (final MapEntry(:key, :value) in attempts.entries) {
      await expectLater(
        value(),
        throwsA(
          isA<AuthException>().having(
            (e) => e.message,
            'message',
            UnconfiguredAuthService.message,
          ),
        ),
        reason: key,
      );
    }
  });
}
