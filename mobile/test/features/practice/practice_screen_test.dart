import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:learning_studio_mobile/core/routing/app_router.dart';
import 'package:learning_studio_mobile/core/theme/app_theme.dart';
import 'package:learning_studio_mobile/core/theme/studio_theme.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_api.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_sync_store.dart';
import 'package:learning_studio_mobile/features/forum/services/forum_unlock_store.dart';
import 'package:learning_studio_mobile/features/forum/models/models.dart';
import 'package:learning_studio_mobile/features/forum/screens/forum_composer_screen.dart';
import 'package:learning_studio_mobile/features/forum/widgets/author_identity.dart';
import 'package:learning_studio_mobile/features/practice/widgets/code_keys.dart';
import 'package:learning_studio_mobile/features/practice/widgets/question_frame.dart';
import 'package:learning_studio_mobile/services/api_service.dart';
import 'package:learning_studio_mobile/services/auth_service.dart';
import 'package:learning_studio_mobile/services/user_profile_service.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';

import '../../support/phones.dart';
import '../forum/support/forum_test_support.dart';
import 'support/practice_fixtures.dart';

/// One forum to post in, and one to read only.
final _forum = FakeForumApi()
  ..categories = const [
    ForumCategory(
      id: 1,
      description: '',
      icon: '',
      colour: '',
      hasUnread: false,
      links: [],
      slug: '',
      title: '',
      forums: [
        ForumBoard(
          id: 1,
          title: 'Questions',
          slug: 'questions',
          description: 'Ask anything',
          topicCount: 0,
          postCount: 0,
          canPost: true,
        ),
        ForumBoard(
          id: 2,
          title: 'News',
          slug: 'news',
          description: '',
          topicCount: 0,
          postCount: 0,
        ),
      ],
    ),
  ];

/// The app at the Practice tab, through its own router.
Future<GoRouter> _pump(
  WidgetTester tester,
  FakePracticeApi api, {
  bool loggedIn = true,
}) async {
  final container = ProviderContainer(
    overrides: [
      authServiceProvider.overrideWith(
        () => FakeAuthService(
          loggedIn: loggedIn,
          initial: loggedIn
              ? const AuthState(userId: '7', jwtToken: 'jwt')
              : null,
        ),
      ),
      apiServiceProvider.overrideWithValue(api),
      forumApiProvider.overrideWithValue(_forum),
      forumUnlockStoreProvider.overrideWithValue(FakeForumUnlockStore()),
      forumSyncStoreProvider.overrideWithValue(InMemoryForumSyncStore()),
      userProfileServiceProvider.overrideWith(
        () => FakeUserProfileService(username: 'tester'),
      ),
    ],
  );
  addTearDown(container.dispose);
  // The provider is autoDispose: hold it before reading.
  container.listen(appRouterProvider, (_, _) {});
  final router = container.read(appRouterProvider);
  await tester.pumpWidget(
    UncontrolledProviderScope(
      container: container,
      child: MaterialApp.router(
        theme: AppTheme.build(Brightness.dark, AppDensity.cozy),
        routerConfig: router,
      ),
    ),
  );
  router.go(AppRoutes.practice);
  // The splash has a timer of its own.
  await tester.pump(const Duration(seconds: 1));
  await tester.pumpAndSettle();
  return router;
}

Future<void> _tap(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

Future<void> _tapText(WidgetTester tester, String text) =>
    _tap(tester, find.text(text).last);

/// Taps pieces that are not in the code yet. A piece's own place, once empty,
/// still holds its text, so the one to tap is a button.
Future<void> _tapPieces(WidgetTester tester, List<String> pieces) async {
  for (final piece in pieces) {
    await _tap(tester, find.widgetWithText(InkWell, piece).last);
  }
}

bool _canPress(WidgetTester tester, String label) =>
    tester
        .widget<ButtonStyleButton>(
          find.ancestor(
            of: find.text(label),
            matching: find.bySubtype<ButtonStyleButton>(),
          ),
        )
        .onPressed !=
    null;

void main() {
  setUpAll(loadAppFonts);

  testWidgets('signed out, it offers to sign in and asks for nothing', (
    tester,
  ) async {
    final api = FakePracticeApi([]);
    await _pump(tester, api, loggedIn: false);
    expect(find.text('Sign in to practise'), findsOneWidget);
    expect(api.gets, 0);
    expect(find.byTooltip('Profile'), findsOneWidget);
    expect(find.byType(AuthorAvatar), findsNothing);
  });

  testWidgets('shows what is in the next set', (tester) async {
    await _pump(
      tester,
      FakePracticeApi([
        practiceJson([tapCard, typeCard, quizCard]),
      ]),
    );
    expect(find.text('Three quick questions'), findsOneWidget);
    expect(find.text('From HTML basics. About 2 minutes.'), findsOneWidget);
    expect(find.text('Bulleted lists'), findsOneWidget);
    expect(find.byType(AuthorAvatar), findsOneWidget);
  });

  testWidgets('says when nothing is due', (tester) async {
    await _pump(tester, FakePracticeApi([practiceJson([])]));
    expect(find.text('Nothing to practise right now'), findsOneWidget);
    expect(find.text('Start'), findsNothing);
  });

  testWidgets('says why it could not load, and tries again', (tester) async {
    await _pump(
      tester,
      FakePracticeApi([
        ApiException('No internet connection.', connectivity: true),
        practiceJson([quizCard]),
      ]),
    );
    expect(find.text('No internet connection.'), findsOneWidget);
    await _tapText(tester, 'Try again');
    expect(find.text('One quick question'), findsOneWidget);
  });

  testWidgets('a whole set: tap, type, choose, and how it went', (
    tester,
  ) async {
    final api = FakePracticeApi([
      practiceJson([tapCard, typeCard, quizCard]),
      practiceJson([]),
    ]);
    await _pump(tester, api);
    await _tapText(tester, 'Start');

    // Pieces, wrong at first.
    expect(find.text('1 of 3'), findsOneWidget);
    expect(_canPress(tester, 'Check'), isFalse);
    await _tapPieces(tester, ['<li>', 'Games', '</li>', '<p>']);
    await _tapText(tester, 'Check');
    expect(find.text('Not quite: 1 of 2 right'), findsOneWidget);
    await _tapText(tester, 'Try again');
    await _tapPieces(tester, ['</ul>']);
    await _tapText(tester, 'Check');
    expect(find.text('Correct'), findsOneWidget);
    await _tapText(tester, 'Continue');

    // Typing, with a hint and the row of code keys.
    expect(find.text('2 of 3'), findsOneWidget);
    await _tapText(tester, 'Hint');
    expect(find.text('The marked gap needs 4 characters.'), findsOneWidget);
    await _tap(tester, find.byType(TextField).first);
    for (final key in ['Less than', 'Greater than']) {
      await _tap(tester, find.bySemanticsLabel(key));
    }
    expect(find.widgetWithText(TextField, '<>'), findsOneWidget);
    await tester.enterText(find.byType(TextField).first, '<ol>');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(find.byType(TextField).last).focusNode!.hasFocus,
      isTrue,
    );
    await tester.enterText(find.byType(TextField).last, '</ol>');
    await tester.testTextInput.receiveAction(TextInputAction.next);
    await tester.pumpAndSettle();
    expect(find.text('Correct'), findsOneWidget);
    expect(find.text('ol is a list in order.'), findsOneWidget);
    await _tapText(tester, 'Continue');

    await _tapText(tester, 'One line, with no bullets');
    await _tapText(tester, 'Check');
    await _tapText(tester, 'Continue');

    expect(find.text("That's your three"), findsOneWidget);
    expect(find.text('One right first time, without a hint.'), findsOneWidget);
    expect(find.text('Comes back soon'), findsNWidgets(2));
    // Only the first try of each, with whether a hint came before it.
    expect(
      [for (final a in api.answers) (a['question'], a['correct'], a['helped'])],
      [(11, false, false), (12, true, true), (13, true, false)],
    );

    await _tapText(tester, 'More practice');
    expect(find.text('Nothing to practise right now'), findsOneWidget);
    await _tapText(tester, 'Done');
    expect(find.byType(NavigationBar), findsOneWidget);
  });

  testWidgets('closing in the middle chooses a new set for the tab', (
    tester,
  ) async {
    final api = FakePracticeApi([
      practiceJson([quizCard, tapCard]),
      practiceJson([tapCard]),
    ]);
    await _pump(tester, api);
    await _tapText(tester, 'Start');
    await _tap(tester, find.byTooltip('Close practice'));
    expect(find.text('One quick question'), findsOneWidget);
    expect(api.answers, isEmpty);
  });

  testWidgets('a wrong answer can be asked about in the forum', (tester) async {
    await _pump(
      tester,
      FakePracticeApi([
        practiceJson([quizCard]),
      ]),
    );
    await _tapText(tester, 'Start');
    await _tapText(tester, 'Three bullets');
    await _tapText(tester, 'Check');
    expect(find.text('Not quite'), findsOneWidget);
    await _tapText(tester, 'Ask the forum');
    expect(find.text('Where do you want to ask?'), findsOneWidget);
    expect(find.byType(ListTile), findsOneWidget);
    await _tapText(tester, 'Questions');
    expect(find.byType(ForumComposerScreen), findsOneWidget);
    expect(
      find.widgetWithText(TextField, 'What does the page show?'),
      findsOneWidget,
    );
    // Nothing of the learner's own to lose yet, so Back asks nothing.
    await tester.pageBack();
    await tester.pumpAndSettle();
    expect(find.byType(ForumComposerScreen), findsNothing);
    expect(find.text('Not quite'), findsOneWidget);
  });

  testWidgets('a hint comes into view above the keyboard', (tester) async {
    usePhone(tester, testPhones.first);
    await _pump(
      tester,
      FakePracticeApi([
        practiceJson([
          {
            ...typeCard,
            'value': {
              ...typeCard['value']! as Map<String, dynamic>,
              'template':
                  '{{BLANK_1}}\n${'  <li>Choose a town</li>\n' * 9}{{BLANK_2}}',
            },
          },
        ]),
      ]),
    );
    await _tapText(tester, 'Start');
    await _tap(tester, find.byType(TextField).first);
    tester.view.viewInsets = FakeViewPadding(
      bottom: 300 * tester.view.devicePixelRatio,
    );
    await tester.pumpAndSettle();
    for (final hint in [
      'The marked gap needs 4 characters.',
      'The marked gap: here is how it starts.',
    ]) {
      await tester.tap(find.byIcon(LucideIcons.lightbulb));
      await tester.pumpAndSettle();
      expect(
        tester.getRect(find.text(hint)).bottom,
        lessThan(tester.getRect(find.byType(CodeKeys)).top),
      );
    }
  });

  testWidgets('the bar fills the bottom of the screen', (tester) async {
    tester.view.padding = FakeViewPadding(
      bottom: 34 * tester.view.devicePixelRatio,
    );
    tester.view.viewPadding = tester.view.padding;
    addTearDown(tester.view.reset);
    await _pump(
      tester,
      FakePracticeApi([
        practiceJson([quizCard]),
      ]),
    );
    await _tapText(tester, 'Start');
    await _tapText(tester, 'One line, with no bullets');
    await _tapText(tester, 'Check');
    final screen = tester.getRect(find.byType(Scaffold).last).bottom;
    expect(tester.getRect(find.byType(VerdictBar)).bottom, screen);
    expect(tester.getRect(find.text('Continue')).bottom, lessThan(screen - 34));
  });

  testWidgets('says "gap" when only one is wrong, and shows tags as code', (
    tester,
  ) async {
    await _pump(
      tester,
      FakePracticeApi([
        practiceJson([
          {
            ...quizCard,
            'value': {
              ...quizCard['value']! as Map<String, dynamic>,
              'question': 'What is <br> for?',
            },
          },
          tapCard,
        ]),
      ]),
    );
    await _tapText(tester, 'Start');
    final question = tester.widget<Text>(find.text('What is <br> for?'));
    final tag = (question.textSpan! as TextSpan).children![1] as TextSpan;
    expect(tag.text, '<br>');
    expect(tag.style!.fontFamily, 'JetBrainsMono');
    await _tapText(tester, 'One line, with no bullets');
    await _tapText(tester, 'Check');
    await _tapText(tester, 'Continue');
    await _tapPieces(tester, ['<li>', 'Games', '</li>', '<p>']);
    await _tapText(tester, 'Check');
    expect(find.text('The marked gap needs another answer.'), findsOneWidget);
  });

  testWidgets('every copy of a repeated gap has the code keys', (tester) async {
    await _pump(
      tester,
      FakePracticeApi([
        practiceJson([
          {
            ...typeCard,
            'value': {
              'title': 'Two paragraphs',
              'language': 'html',
              'template': '{{BLANK_1}}One</p>\n{{BLANK_1}}Two</p>',
              'solutions': {'1': '<p>'},
            },
          },
        ]),
      ]),
    );
    await _tapText(tester, 'Start');
    expect(find.text('/'), findsNothing);
    for (final field in [1, 0, 1]) {
      await _tap(tester, find.byType(TextField).at(field));
      expect(find.text('/'), findsOneWidget);
    }
    await _tapText(tester, '<');
    expect(find.text('<'), findsNWidgets(3));
  });

  testWidgets('a failed refresh shows the error, not the set before it', (
    tester,
  ) async {
    final api = FakePracticeApi([
      practiceJson([quizCard]),
      ApiException('No', connectivity: true),
      practiceJson([quizCard]),
    ]);
    await _pump(tester, api);
    await _tapText(tester, 'Start');
    await _tap(tester, find.byTooltip('Close practice'));
    expect(find.text('Start'), findsNothing);
    await _tapText(tester, 'Try again');
    expect(find.text('Start'), findsOneWidget);
  });

  testWidgets('closing a set chooses a new one, whoever opened it', (
    tester,
  ) async {
    final api = FakePracticeApi([
      practiceJson([quizCard]),
    ]);
    final router = await _pump(tester, api);
    router.push(AppRoutes.practiceSet).ignore();
    await tester.pumpAndSettle();
    final before = api.gets;
    await _tap(tester, find.byTooltip('Close practice'));
    expect(api.gets, before + 1);
  });

  for (final phone in testPhones) {
    testWidgets('fits and is accessible: ${phoneName(phone)}', (tester) async {
      usePhone(tester, phone);
      Future<void> look() async {
        expect(tester.takeException(), isNull);
        await expectAccessible(tester);
      }

      await _pump(
        tester,
        FakePracticeApi([
          practiceJson([tapCard, typeCard, quizCard]),
        ]),
      );
      await look();
      await _tapText(tester, 'Start');
      await look();
      await _tap(tester, find.byIcon(LucideIcons.lightbulb));
      await _tapPieces(tester, ['<li>', 'Games', '</li>', '<p>']);
      await look();
      await _tapText(tester, 'Check');
      await look();
      await _tapText(tester, 'Try again');
      await _tapPieces(tester, ['</ul>']);
      await _tapText(tester, 'Check');
      await look();
      await _tapText(tester, 'Continue');

      // With the keyboard up.
      await _tap(tester, find.byType(TextField).first);
      tester.view.viewInsets = const FakeViewPadding(bottom: 300);
      await tester.pumpAndSettle();
      await look();
      await tester.enterText(find.byType(TextField).first, '<ol>');
      await tester.enterText(find.byType(TextField).last, '</ol>');
      tester.view.viewInsets = FakeViewPadding.zero;
      await tester.pumpAndSettle();
      await _tapText(tester, 'Check');
      await _tapText(tester, 'Continue');

      await look();
      await _tapText(tester, 'One line, with no bullets');
      await _tapText(tester, 'Check');
      await look();
      await _tapText(tester, 'Continue');
      await look();
    });
  }
}
