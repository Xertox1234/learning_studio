// GENERATED CODE - DO NOT MODIFY BY HAND

part of 'inbox_providers.dart';

// **************************************************************************
// RiverpodGenerator
// **************************************************************************

// GENERATED CODE - DO NOT MODIFY BY HAND
// ignore_for_file: type=lint, type=warning
/// Unread notifications plus conversations with unread messages, for the badge
/// on the Inbox tab. A count that is still loading, or that failed, adds
/// nothing.

@ProviderFor(inboxUnreadCount)
final inboxUnreadCountProvider = InboxUnreadCountProvider._();

/// Unread notifications plus conversations with unread messages, for the badge
/// on the Inbox tab. A count that is still loading, or that failed, adds
/// nothing.

final class InboxUnreadCountProvider extends $FunctionalProvider<int, int, int>
    with $Provider<int> {
  /// Unread notifications plus conversations with unread messages, for the badge
  /// on the Inbox tab. A count that is still loading, or that failed, adds
  /// nothing.
  InboxUnreadCountProvider._()
    : super(
        from: null,
        argument: null,
        retry: null,
        name: r'inboxUnreadCountProvider',
        isAutoDispose: true,
        dependencies: null,
        $allTransitiveDependencies: null,
      );

  @override
  String debugGetCreateSourceHash() => _$inboxUnreadCountHash();

  @$internal
  @override
  $ProviderElement<int> $createElement($ProviderPointer pointer) =>
      $ProviderElement(pointer);

  @override
  int create(Ref ref) {
    return inboxUnreadCount(ref);
  }

  /// {@macro riverpod.override_with_value}
  Override overrideWithValue(int value) {
    return $ProviderOverride(
      origin: this,
      providerOverride: $SyncValueProvider<int>(value),
    );
  }
}

String _$inboxUnreadCountHash() => r'da8ac5f2831b4ee4f3e3372a386b5b22ee2c59fc';
