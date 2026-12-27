import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:lucide_icons_flutter/lucide_icons.dart';
import '../../config/density_notifier.dart';
import '../../config/theme_provider.dart';
import '../../core/constants/app_brand.dart';
import '../../core/theme/studio_theme.dart';
import '../../core/theme/theme_preview_screen.dart';
import '../../shared/widgets/brand_mark.dart';
import '../../shared/widgets/studio_label.dart';
import '../../services/auth_service.dart';
import '../legal/legal_links.dart';
import 'delete_account_screen.dart';
import 'live_updates_tile.dart';
import 'notification_status_tile.dart';

/// App settings: theme, layout density, notification status, and (in debug
/// builds) the theme preview gallery.
class SettingsScreen extends ConsumerWidget {
  const SettingsScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final ext =
        Theme.of(context).extension<StudioTheme>() ?? StudioTheme.fallback;
    final themeChoice = ref.watch(themeChoiceProvider);
    final density = ref.watch(densityProvider);
    final densityNotifier = ref.read(densityProvider.notifier);
    final signedIn = ref.watch(
      authServiceProvider.select((s) => s.isAuthenticated),
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Settings')),
      body: SafeArea(
        child: ListView(
          padding: EdgeInsets.all(ext.padScreen),
          children: [
            // Appearance
            const StudioLabel('APPEARANCE'),
            SizedBox(height: ext.gapY),
            RadioGroup<AppThemeChoice>(
              groupValue: themeChoice,
              onChanged: (choice) {
                if (choice != null) {
                  ref.read(themeChoiceProvider.notifier).choose(choice);
                }
              },
              child: const Column(
                children: [
                  _ThemeOption(
                    choice: AppThemeChoice.system,
                    icon: LucideIcons.monitor,
                    title: 'Same as phone',
                  ),
                  _ThemeOption(
                    choice: AppThemeChoice.light,
                    icon: LucideIcons.sun,
                    title: 'Light',
                  ),
                  _ThemeOption(
                    choice: AppThemeChoice.dark,
                    icon: LucideIcons.moon,
                    title: 'Dark',
                  ),
                  _ThemeOption(
                    choice: AppThemeChoice.ultraDark,
                    icon: LucideIcons.moonStar,
                    title: 'Ultra Dark',
                  ),
                ],
              ),
            ),
            SizedBox(height: ext.gapY * 2),

            // Density
            const StudioLabel('DENSITY'),
            SizedBox(height: ext.gapY),
            SegmentedButton<AppDensity>(
              segments: const [
                ButtonSegment(
                  value: AppDensity.comfortable,
                  label: Text('Comfortable'),
                ),
                ButtonSegment(value: AppDensity.cozy, label: Text('Cozy')),
                ButtonSegment(
                  value: AppDensity.compact,
                  label: Text('Compact'),
                ),
              ],
              selected: {density},
              onSelectionChanged: (s) => densityNotifier.setDensity(s.first),
            ),
            SizedBox(height: ext.gapY * 2),

            // Notifications: what the OS allows and whether this device is
            // registered (todo 621).
            const StudioLabel('NOTIFICATIONS'),
            SizedBox(height: ext.gapY),
            const NotificationStatusTile(),
            SizedBox(height: ext.gapY * 2),

            // Forum: the per-device "Live updates" switch (live replies,
            // slice 4). Renders nothing while signed out.
            const LiveUpdatesTile(),

            // Account: self-service deletion (Plan B). Signed in only.
            if (signedIn) ...[
              const StudioLabel('ACCOUNT'),
              SizedBox(height: ext.gapY),
              ListTile(
                leading: const Icon(LucideIcons.userX),
                title: const Text('Delete account'),
                trailing: const Icon(LucideIcons.chevronRight),
                onTap: () => context.push(DeleteAccountScreen.routePath),
              ),
              SizedBox(height: ext.gapY * 2),
            ],

            // About
            const StudioLabel('ABOUT'),
            SizedBox(height: ext.gapY),
            ListTile(
              leading: const ExcludeSemantics(child: BrandMark(size: 28)),
              title: const Text(AppBrand.name),
              subtitle: const Text(AppBrand.tagline),
            ),
            ListTile(
              leading: const Icon(LucideIcons.shieldCheck),
              title: const Text('Privacy Policy'),
              trailing: const Icon(LucideIcons.externalLink),
              onTap: () => openLegalDoc(context, LegalDoc.privacy),
            ),
            ListTile(
              leading: const Icon(LucideIcons.fileText),
              title: const Text('Terms of Service'),
              trailing: const Icon(LucideIcons.externalLink),
              onTap: () => openLegalDoc(context, LegalDoc.terms),
            ),

            // Debug
            if (kDebugMode) ...[
              SizedBox(height: ext.gapY * 2),
              const StudioLabel('DEBUG'),
              SizedBox(height: ext.gapY),
              ListTile(
                leading: const Icon(LucideIcons.palette),
                title: const Text('Theme Preview'),
                subtitle: const Text('Every theme and density combination'),
                trailing: const Icon(LucideIcons.chevronRight),
                onTap: () => context.push(ThemePreviewScreen.routePath),
              ),
            ],
          ],
        ),
      ),
    );
  }
}

class _ThemeOption extends StatelessWidget {
  const _ThemeOption({
    required this.choice,
    required this.icon,
    required this.title,
  });

  final AppThemeChoice choice;
  final IconData icon;
  final String title;

  @override
  Widget build(BuildContext context) => RadioListTile<AppThemeChoice>(
    value: choice,
    secondary: Icon(icon),
    title: Text(title),
    controlAffinity: ListTileControlAffinity.trailing,
  );
}
