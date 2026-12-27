/// User profile model matching Django backend UserProfileSerializer
///
/// This model represents the complete user profile data from the backend.
/// Fields are based on `apps/users/serializers.py::UserProfileSerializer`
class UserProfile {
  /// Unique user ID
  final int id;

  /// Unique username (read-only on backend)
  final String username;

  /// User's email address
  final String email;

  /// First name (optional)
  final String? firstName;

  /// Last name (optional)
  final String? lastName;

  /// Display name (read-only, computed from first_name + last_name)
  final String? displayName;

  /// User biography/about section
  final String? bio;

  /// User's location (city, country)
  final String? location;

  /// User's website URL
  final String? website;

  /// Profile avatar URL (full size)
  final String? avatar;

  /// Profile avatar thumbnail URL (for lists/cards)
  final String? avatarThumbnail;

  /// Enable email notifications
  final bool emailNotifications;

  /// Enable forum notifications
  final bool forumNotifications;

  /// Record which email links this person opens and which blog posts
  /// they read (todo 701). Off stops both
  final bool usageRecords;

  /// Number of followers (read-only)
  final int followerCount;

  /// Number of users following (read-only)
  final int followingCount;

  /// Number of forum posts (read-only)
  final int forumPostsCount;

  /// Account creation date
  final DateTime dateJoined;

  /// Last login timestamp
  final DateTime? lastLogin;

  const UserProfile({
    required this.id,
    required this.username,
    required this.email,
    this.firstName,
    this.lastName,
    this.displayName,
    this.bio,
    this.location,
    this.website,
    this.avatar,
    this.avatarThumbnail,
    this.emailNotifications = true,
    this.forumNotifications = true,
    this.usageRecords = true,
    this.followerCount = 0,
    this.followingCount = 0,
    this.forumPostsCount = 0,
    required this.dateJoined,
    this.lastLogin,
  });

  /// Copy with new values
  UserProfile copyWith({
    int? id,
    String? username,
    String? email,
    String? firstName,
    String? lastName,
    String? displayName,
    String? bio,
    String? location,
    String? website,
    String? avatar,
    String? avatarThumbnail,
    bool? emailNotifications,
    bool? forumNotifications,
    bool? usageRecords,
    int? followerCount,
    int? followingCount,
    int? forumPostsCount,
    DateTime? dateJoined,
    DateTime? lastLogin,
  }) {
    return UserProfile(
      id: id ?? this.id,
      username: username ?? this.username,
      email: email ?? this.email,
      firstName: firstName ?? this.firstName,
      lastName: lastName ?? this.lastName,
      displayName: displayName ?? this.displayName,
      bio: bio ?? this.bio,
      location: location ?? this.location,
      website: website ?? this.website,
      avatar: avatar ?? this.avatar,
      avatarThumbnail: avatarThumbnail ?? this.avatarThumbnail,
      emailNotifications: emailNotifications ?? this.emailNotifications,
      forumNotifications: forumNotifications ?? this.forumNotifications,
      usageRecords: usageRecords ?? this.usageRecords,
      followerCount: followerCount ?? this.followerCount,
      followingCount: followingCount ?? this.followingCount,
      forumPostsCount: forumPostsCount ?? this.forumPostsCount,
      dateJoined: dateJoined ?? this.dateJoined,
      lastLogin: lastLogin ?? this.lastLogin,
    );
  }

  /// Create UserProfile from JSON (backend response)
  ///
  /// Handles snake_case to camelCase conversion from Django backend
  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: json['id'] as int,
      username: json['username'] as String,
      email: json['email'] as String,
      firstName: json['first_name'] as String?,
      lastName: json['last_name'] as String?,
      displayName: json['display_name'] as String?,
      bio: json['bio'] as String?,
      location: json['location'] as String?,
      website: json['website'] as String?,
      avatar: json['avatar'] as String?,
      avatarThumbnail: json['avatar_thumbnail'] as String?,
      emailNotifications: json['email_notifications'] as bool? ?? true,
      forumNotifications: json['forum_notifications'] as bool? ?? true,
      usageRecords: json['usage_records'] as bool? ?? true,
      followerCount: json['follower_count'] as int? ?? 0,
      followingCount: json['following_count'] as int? ?? 0,
      forumPostsCount: json['forum_posts_count'] as int? ?? 0,
      dateJoined: DateTime.parse(json['date_joined'] as String),
      lastLogin: json['last_login'] != null
          ? DateTime.parse(json['last_login'] as String)
          : null,
    );
  }

  /// Convert to JSON for API requests (snake_case)
  ///
  /// Only includes editable fields
  Map<String, dynamic> toJson() {
    return {
      'first_name': firstName,
      'last_name': lastName,
      'bio': bio,
      'location': location,
      'website': website,
      'avatar': avatar,
      'email_notifications': emailNotifications,
      'forum_notifications': forumNotifications,
      'usage_records': usageRecords,
    };
  }

  /// Empty profile for initial state
  static UserProfile empty() {
    return UserProfile(
      id: 0,
      username: '',
      email: '',
      dateJoined: DateTime.now(),
    );
  }

  /// Get user's full display name or fallback to username
  String get fullName {
    if (displayName != null && displayName!.isNotEmpty) {
      return displayName!;
    }
    if (firstName != null || lastName != null) {
      return '${firstName ?? ''} ${lastName ?? ''}'.trim();
    }
    return username;
  }

  /// Check if profile is complete (has bio and location)
  bool get isProfileComplete {
    return bio != null &&
        bio!.isNotEmpty &&
        location != null &&
        location!.isNotEmpty;
  }

  @override
  bool operator ==(Object other) {
    if (identical(this, other)) return true;
    return other is UserProfile &&
        other.id == id &&
        other.username == username &&
        other.email == email &&
        other.firstName == firstName &&
        other.lastName == lastName &&
        other.displayName == displayName &&
        other.bio == bio &&
        other.location == location &&
        other.website == website &&
        other.avatar == avatar &&
        other.avatarThumbnail == avatarThumbnail &&
        other.emailNotifications == emailNotifications &&
        other.forumNotifications == forumNotifications &&
        other.usageRecords == usageRecords &&
        other.followerCount == followerCount &&
        other.followingCount == followingCount &&
        other.forumPostsCount == forumPostsCount &&
        other.dateJoined == dateJoined &&
        other.lastLogin == lastLogin;
  }

  @override
  int get hashCode => Object.hashAll([
    id,
    username,
    email,
    firstName,
    lastName,
    displayName,
    bio,
    location,
    website,
    avatar,
    avatarThumbnail,
    emailNotifications,
    forumNotifications,
    usageRecords,
    followerCount,
    followingCount,
    forumPostsCount,
    dateJoined,
    lastLogin,
  ]);
}
