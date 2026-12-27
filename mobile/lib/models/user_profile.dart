import 'package:flutter/foundation.dart';

/// The signed-in account, as `GET /api/v1/auth/user/` describes it.
@immutable
class UserProfile {
  const UserProfile({
    required this.id,
    required this.username,
    required this.email,
    this.firstName = '',
    this.lastName = '',
    required this.dateJoined,
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) => UserProfile(
    id: json['id'] as int,
    username: json['username'] as String,
    email: json['email'] as String,
    firstName: json['first_name'] as String? ?? '',
    lastName: json['last_name'] as String? ?? '',
    dateJoined: DateTime.parse(json['date_joined'] as String),
  );

  final int id;
  final String username;
  final String email;
  final String firstName;
  final String lastName;
  final DateTime dateJoined;

  /// The name, or the username for someone who gave none.
  String get fullName {
    final name = '$firstName $lastName'.trim();
    return name.isEmpty ? username : name;
  }

  @override
  bool operator ==(Object other) =>
      other is UserProfile &&
      other.id == id &&
      other.username == username &&
      other.email == email &&
      other.firstName == firstName &&
      other.lastName == lastName &&
      other.dateJoined == dateJoined;

  @override
  int get hashCode =>
      Object.hash(id, username, email, firstName, lastName, dateJoined);
}
