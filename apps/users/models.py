"""
User models for Learning Studio.
"""

import logging
import secrets
from collections.abc import Iterable
from typing import Any, ClassVar

from django.conf import settings
from django.contrib.auth.models import AbstractUser
from django.contrib.auth.models import UserManager as DjangoUserManager
from django.core.exceptions import ValidationError
from django.core.validators import FileExtensionValidator
from django.db import models, transaction
from django.db.models.functions import Lower
from django.db.models.signals import post_save
from django.dispatch import receiver
from django.utils import timezone
from django.utils.crypto import salted_hmac

from .validators import (
    SecureAchievementIconUpload,
    SecureAvatarUpload,
    SecureIconUpload,
    validate_image_content,
    validate_image_dimensions,
    validate_image_file_size,
    validate_mime_type,
)

logger = logging.getLogger(__name__)

# The deletion_reason recorded when staff delete a user in either admin.
ADMIN_DELETE_REASON = "admin_delete"


# The domain of the placeholder address anonymize_personal_data() sets.
DELETED_EMAIL_DOMAIN = "@deleted.local"


def deleted_email_digest(email: str, secret: str | None = None) -> str:
    """The keyed hash of an email kept after a soft delete, so staff can find
    the account by the address the person gives (owner's ruling, 2026-12-15).

    HMAC-SHA256 with SECRET_KEY (or the secret given), of the trimmed,
    lower-cased address: without the key nobody can check a guessed address
    against the stored values. Search also tries SECRET_KEY_FALLBACKS, so a
    rotation done the Django way keeps old hashes findable until the old key
    is dropped; after that they are unfindable by address, which is accepted.
    """
    return salted_hmac(
        "apps.users.deleted_email", email.strip().lower(), secret=secret, algorithm="sha256"
    ).hexdigest()


def deleted_email_digests(email: str) -> list[str]:
    """deleted_email_digest() under SECRET_KEY and each fallback key."""
    secrets = [settings.SECRET_KEY, *getattr(settings, "SECRET_KEY_FALLBACKS", [])]
    return [deleted_email_digest(email, secret) for secret in secrets]


def deleted_username() -> str:
    """The username a soft-deleted account gets in place of its own.

    Random, not built from the primary key: nobody can register it beforehand
    and so make the rename, and with it the deletion, fail on the unique index.
    """
    return f"deleted_user_{secrets.token_hex(8)}"


def delete_file_on_commit(file: Any) -> None:
    """Delete an uploaded file once the change that dropped it is committed.

    Before that, a rollback, also of a transaction the caller opened, would
    leave the row pointing at a file that is gone. robust: the change stands
    even if the storage refuses, and the failure is logged.
    """
    if file:
        storage, name = file.storage, file.name
        transaction.on_commit(lambda: storage.delete(name), robust=True)


def forget_forum_profile(user: "User") -> None:
    """Clear what a member told the forum about themself, and delete their photo.

    The photo stays if they did not upload it, or if something else shows it,
    such as one of their posts (decided 2026-12-24).
    """
    from wagtail.images import get_image_model
    from wagtail.models import ReferenceIndex
    from wagtail_forum.collections import get_forum_image_collection
    from wagtail_forum.models import ForumProfile

    profile = ForumProfile.objects.select_for_update().filter(user=user).first()
    if profile is None:
        return
    photo_id = profile.avatar_id
    # The forum shows display_name before the username, and members often enter
    # their username there; blank falls back to the placeholder.
    cleared = ("display_name", "title", "bio", "signature", "fcm_token")
    for field in cleared:
        setattr(profile, field, "")
    profile.avatar = None
    profile.save(update_fields=[*cleared, "avatar"])

    photo = (
        get_image_model()
        .objects.filter(pk=photo_id, uploaded_by_user=user, collection=get_forum_image_collection())
        .first()
    )
    if photo is None:
        return
    this_profile = ReferenceIndex.get_references_for_object(profile)
    if ReferenceIndex.get_references_to(photo).exclude(pk__in=this_profile.values("pk")).exists():
        return
    # Wagtail deletes the file and its resized copies on commit.
    photo.delete()


def soft_delete_each(users: Iterable["User"], reason: str) -> int:
    """Soft-delete each user on its own and return how many were deleted.

    soft_delete runs in its own transaction (a savepoint inside a caller's),
    so one user's failure, such as Stripe refusing to cancel, rolls back that
    user alone; it is logged and the rest go ahead.
    """
    deleted = 0
    for user in users:
        try:
            user.soft_delete(reason=reason)
        except Exception:
            logger.exception("Could not delete user %s; the account is unchanged.", user.pk)
        else:
            deleted += 1
    return deleted


class UserManager(DjangoUserManager):
    """
    Custom User manager that filters out soft-deleted users by default.

    Prevents soft-deleted users from appearing in queries unless explicitly requested.
    Implements GDPR "right to be forgotten" at database level.

    Related: Todo #024 - Implement Soft Delete Infrastructure
    """

    def get_queryset(self):
        """Return only non-deleted users by default."""
        return super().get_queryset().filter(is_deleted=False)

    def all_with_deleted(self):
        """Return all users including soft-deleted ones (admin use only)."""
        return super().get_queryset()

    def deleted_only(self):
        """Return only soft-deleted users (admin recovery use)."""
        return super().get_queryset().filter(is_deleted=True)


class User(AbstractUser):  # type: ignore[django-manager-missing]
    """
    Custom User model extending Django's AbstractUser.

    Implements soft delete to prevent CASCADE deletion of related objects.
    When deleted, user data is anonymized for GDPR compliance while preserving
    community content (forum posts, course reviews, etc.).

    Related: Todo #024 - Implement Soft Delete Infrastructure
    """

    email = models.EmailField(unique=True)
    bio = models.TextField(max_length=500, blank=True)
    avatar = models.ImageField(
        upload_to=SecureAvatarUpload(),
        blank=True,
        null=True,
        validators=[
            FileExtensionValidator(allowed_extensions=["jpg", "jpeg", "png", "gif", "webp"]),
            validate_image_file_size,
            validate_image_dimensions,
            validate_image_content,
            validate_mime_type,
        ],
        help_text="Profile picture (max 5 MB, JPG/PNG/GIF/WEBP, 50x50 to 2048x2048)",
    )
    location = models.CharField(max_length=100, blank=True)
    subscribed_until = models.DateTimeField(
        null=True,
        blank=True,
        help_text=(
            "AI features are on until this time. Set by billing from Stripe; "
            "staff may set it by hand for users without a subscription."
        ),
    )
    ai_access_emailed_at = models.DateTimeField(
        null=True,
        blank=True,
        help_text=(
            "When the 'your free AI help ends' email went out. Set by send_ai_access_emails."
        ),
    )
    website = models.URLField(blank=True)
    github_username = models.CharField(max_length=100, blank=True)
    linkedin_url = models.URLField(blank=True)

    # Learning preferences
    preferred_programming_languages = models.CharField(max_length=200, blank=True)
    experience_level = models.CharField(
        max_length=20,
        choices=[
            ("beginner", "Beginner"),
            ("intermediate", "Intermediate"),
            ("advanced", "Advanced"),
            ("expert", "Expert"),
        ],
        default="beginner",
    )
    learning_goals = models.TextField(max_length=1000, blank=True)

    # Profile settings
    is_mentor = models.BooleanField(default=False)
    accepts_mentees = models.BooleanField(default=False)
    email_notifications = models.BooleanField(default=True)

    # Set at sign-up from apps.users.consent.LEGAL_POLICY_VERSION; NULL for
    # accounts that predate the consent step.
    policy_version_accepted = models.CharField(max_length=20, null=True, blank=True)
    policy_accepted_at = models.DateTimeField(null=True, blank=True)

    # Soft delete fields
    is_deleted = models.BooleanField(
        default=False,
        db_index=True,
        help_text="Soft delete flag - user is hidden but data preserved",
    )
    deleted_at = models.DateTimeField(
        null=True, blank=True, db_index=True, help_text="Timestamp when user was soft deleted"
    )
    deletion_reason = models.CharField(
        max_length=255,
        blank=True,
        help_text='Reason for account deletion (e.g., "user_request", "terms_violation")',
    )
    # deleted_email_digest() of the last real address the account had when
    # it was soft deleted, only so staff can find it by email; gone with the
    # row on erase. Blank for accounts never deleted. restore() keeps it: the
    # address stays anonymised, so a second delete would otherwise have only
    # the placeholder to hash; a later delete with a real address replaces it.
    deleted_email_hash = models.CharField(max_length=64, blank=True, db_index=True)
    # is_active as it was just before the soft delete, which sets it False;
    # restore() puts it back, so a banned account stays banned. Null for
    # accounts deleted before this field existed: they restore as active.
    was_active_before_delete = models.BooleanField(
        null=True,
        blank=True,
        help_text="Whether the account was active when it was soft deleted",
    )

    # Timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    # Custom manager
    objects: ClassVar[UserManager] = UserManager()

    class Meta:
        indexes = [
            # Soft delete filtering (most frequent query)
            models.Index(fields=["is_deleted"], name="user_is_deleted_idx"),
            # Recovery queries (admin searching deleted users)
            models.Index(fields=["is_deleted", "deleted_at"], name="user_deleted_at_idx"),
            # Active users lookup
            models.Index(fields=["is_deleted", "is_active"], name="user_active_idx"),
        ]
        constraints = [
            # Sign-in ignores case (login_lockout.find_account), so "Bob" and
            # "bob" must not both exist. Soft-deleted accounts count too, under
            # their placeholder names: they can be restored.
            models.UniqueConstraint(
                Lower("username"),
                name="user_username_ci_unique",
                violation_error_message="A user with that username already exists.",
            ),
            models.UniqueConstraint(
                Lower("email"),
                name="user_email_ci_unique",
                violation_error_message="A user with that email already exists.",
            ),
        ]

    def __str__(self):
        return self.username

    def clean(self) -> None:
        """Refuse a soft-deleted account's placeholder, in every form that edits a user.

        Django checks uniqueness through the default manager, which hides those
        accounts, but their rows still hold the unique indexes.
        """
        super().clean()
        deleted = User.objects.deleted_only().exclude(pk=self.pk)
        for field in ("username", "email"):
            if deleted.filter(**{f"{field}__iexact": getattr(self, field)}).exists():
                raise ValidationError({field: f"A user with that {field} already exists."})

    def get_full_display_name(self):
        """Return full name if available, otherwise username."""
        return self.get_full_name() or self.username

    @property
    def total_achievements(self):
        """Return count of user achievements."""
        return self.achievements.count()

    def soft_delete(self, reason: str = "user_request") -> None:
        """
        Soft delete user account (GDPR "right to be forgotten").

        Anonymizes personal data while preserving community contributions:
        - Forum posts remain but show the placeholder username
        - Course enrollment history preserved for statistics
        - Personal data (username, email, name, bio) anonymized
        - Forum name, title, bio, signature, push token and photo removed

        Idempotent - safe to call multiple times.

        Args:
            reason: Deletion reason (e.g., "user_request", "terms_violation")

        Related: Todo #024 - Implement Soft Delete Infrastructure
        """
        with transaction.atomic():
            # Use all_with_deleted() to prevent DoesNotExist if already deleted
            user = User.objects.all_with_deleted().select_for_update().get(pk=self.pk)

            # Idempotent check - skip if already deleted
            if user.is_deleted:
                return

            # End any Stripe subscription first. A failure rolls the whole
            # deletion back, so nobody is left billed with no account.
            from apps.billing.deletion import cancel_for_deleted_user

            cancel_for_deleted_user(user)

            # Mark as deleted
            user.is_deleted = True
            user.deleted_at = timezone.now()
            user.deletion_reason = reason
            # Before anonymize_personal_data() replaces the address. A
            # placeholder left by an earlier delete keeps the hash it made.
            if user.email and not user.email.lower().endswith(DELETED_EMAIL_DOMAIN):
                user.deleted_email_hash = deleted_email_digest(user.email)
            # Read from the locked row, so Restore can put a ban back.
            user.was_active_before_delete = user.is_active
            user.is_active = False  # Prevent login

            # Anonymize personal data
            user.anonymize_personal_data()

            user.save()

            # allauth keeps its own copies of the address (and the social
            # accounts' uids and profile data); they go with the account.
            from allauth.account.models import EmailAddress
            from allauth.socialaccount.models import SocialAccount

            EmailAddress.objects.filter(user=user).delete()
            SocialAccount.objects.filter(user=user).delete()

            forget_forum_profile(user)

    def anonymize_personal_data(self):
        """
        Anonymize user's personal data for GDPR compliance.

        Community content (posts, reviews) stays, under the placeholder name.

        Fields anonymized:
        - Username: deleted_user_{random}. The old one is free for a new
          account, as the old email is, and restore() does not bring it back.
        - Email: deleted_user_{id}_{random}@deleted.local
        - Name: [Deleted User]
        - Bio, location, website, social links: cleared
        - Avatar: deleted
        - Learning preferences: cleared
        """
        self.username = deleted_username()

        # The id lets staff search for the account. The random part, as in
        # deleted_username(), keeps anyone from registering the address first.
        self.email = f"deleted_user_{self.pk}_{secrets.token_hex(8)}{DELETED_EMAIL_DOMAIN}"

        # Anonymize name
        self.first_name = "[Deleted"
        self.last_name = "User]"

        # Clear personal information
        self.bio = ""
        self.location = ""
        self.website = ""
        self.github_username = ""
        self.linkedin_url = ""

        # Clear learning preferences
        self.preferred_programming_languages = ""
        self.learning_goals = ""

        # save() deletes the file, because the row still names it
        self.avatar = None

        # Clear profile settings
        self.is_mentor = False
        self.accepts_mentees = False
        self.email_notifications = False

    def restore(self) -> bool:
        """
        Restore soft-deleted user (admin recovery only).

        WARNING: Cannot restore anonymized data. Only un-deletes the account.
        User must re-enter personal information after restoration.

        The account gets back the is_active it had before the soft delete, so
        one deactivated (banned) first stays inactive. Accounts deleted before
        that was recorded restore as active.

        Returns whether this call restored the account (False if it was not
        deleted, or another restore got there first); self.is_active then
        holds the restored value.

        Related: Todo #024 - Implement Soft Delete Infrastructure
        """
        if not self.is_deleted:
            return False  # Already active

        with transaction.atomic():
            user = User.objects.all_with_deleted().select_for_update().get(pk=self.pk)
            # Check again on the locked row: a second restore of the same
            # account would otherwise read the cleared flag and unban it.
            if not user.is_deleted:
                return False
            user.is_deleted = False
            user.deleted_at = None
            user.deletion_reason = ""
            user.is_active = user.was_active_before_delete is not False
            user.was_active_before_delete = None
            # Named, because save() refuses to undo a deletion otherwise.
            user.save(
                update_fields=[
                    "is_deleted",
                    "deleted_at",
                    "deletion_reason",
                    "is_active",
                    "was_active_before_delete",
                ]
            )
        self.is_deleted = False
        self.is_active = user.is_active
        return True

    def hard_delete(self):
        """
        Permanently delete user and ALL related data.

        WARNING: This is irreversible and will CASCADE delete:
        - Forum posts, topics
        - Course enrollments, reviews
        - Exercise submissions
        - All related objects (90+ models)

        Only use when required by law (GDPR "right to erasure" after grace period).

        Related: Todo #024 - Implement Soft Delete Infrastructure
        """
        # Bypass soft delete manager to permanently delete
        super(User, self).delete()
        delete_file_on_commit(self.avatar)

    def save(self, *args, **kwargs):
        """
        Delete old avatar when uploading new one.

        The row stays locked from reading the old avatar until the new one is
        written, so of two requests that change it at once, the second sees
        the first one's file and deletes it. A save that names its columns and
        leaves the avatar out (such as last_login at sign-in) skips all this.

        Raises NotUpdated when the account was soft-deleted after this copy of
        it was read: writing every column would bring back the person's data
        and the account itself. Only restore() undoes a deletion.
        """
        update_fields = kwargs.get("update_fields")
        if not self.pk or (update_fields is not None and "avatar" not in update_fields):
            super().save(*args, **kwargs)
            return

        old_avatar = None
        with transaction.atomic():
            # Use all_with_deleted() to handle soft-deleted users
            old_instance = (
                User.objects.all_with_deleted().select_for_update().filter(pk=self.pk).first()
            )
            if old_instance and old_instance.is_deleted and not self.is_deleted:
                raise self.NotUpdated("This account has been deleted.")
            if old_instance and old_instance.avatar and self.avatar != old_instance.avatar:
                old_avatar = old_instance.avatar
            super().save(*args, **kwargs)

        delete_file_on_commit(old_avatar)

    def delete(self, *args, **kwargs):
        """Delete avatar file when user deleted."""
        super().delete(*args, **kwargs)
        delete_file_on_commit(self.avatar)


class DeletedUserManager(models.Manager["DeletedUser"]):
    """Soft-deleted accounts only; the proxy below would otherwise inherit
    UserManager, which hides exactly these rows."""

    def get_queryset(self) -> models.QuerySet["DeletedUser"]:
        return super().get_queryset().filter(is_deleted=True)


class DeletedUser(User):  # type: ignore[django-manager-missing]
    """A soft-deleted account, for the "Deleted accounts" admin page.

    A proxy: same table, no columns of its own. Restore and erase go through
    User (restore(), hard_delete()), so signals see the User sender.
    """

    objects: ClassVar[DeletedUserManager] = DeletedUserManager()  # type: ignore[assignment]

    class Meta:
        proxy = True
        verbose_name = "deleted account"
        verbose_name_plural = "deleted accounts"


class UserProfile(models.Model):
    """
    Extended profile information for users.
    """

    user = models.OneToOneField(User, on_delete=models.CASCADE, related_name="profile")

    THEME_CHOICES = [
        ("frost", "Frost"),
        ("graphite", "Graphite"),
        ("midnight", "Midnight"),
    ]

    # Interface theme; blank means the learner has not chosen one yet
    theme = models.CharField(max_length=10, choices=THEME_CHOICES, blank=True, default="")

    # The tutor character in lessons (frontend/src/components/tutor/characters.ts);
    # blank means the learner has not chosen one, so they get the default robot
    TUTOR_CHOICES = [
        ("robot", "Alto"),
        ("floater", "Floater"),
        ("orb", "Orb"),
        ("shard", "Shard"),
        ("joe", "Joe"),
    ]
    tutor = models.CharField(max_length=10, choices=TUTOR_CHOICES, blank=True, default="")

    # The parts of the first-run tour of the lesson screen, in the order they
    # appear. Kept on the account so that each part is shown once.
    TOUR_PARTS = ("opening", "question", "puzzle")
    lesson_tour_seen = models.JSONField(default=list, blank=True)

    # Programming skills
    programming_languages = models.ManyToManyField("users.ProgrammingLanguage", blank=True)
    skill_level = models.CharField(
        max_length=20,
        choices=[
            ("beginner", "Beginner"),
            ("intermediate", "Intermediate"),
            ("advanced", "Advanced"),
            ("expert", "Expert"),
        ],
        default="beginner",
    )

    # Learning statistics
    total_courses_completed = models.PositiveIntegerField(default=0)
    total_exercises_solved = models.PositiveIntegerField(default=0)
    total_study_hours = models.PositiveIntegerField(default=0)
    current_streak = models.PositiveIntegerField(default=0)
    longest_streak = models.PositiveIntegerField(default=0)

    # Social features
    followers_count = models.PositiveIntegerField(default=0)
    following_count = models.PositiveIntegerField(default=0)

    # Privacy settings
    profile_visibility = models.CharField(
        max_length=20,
        choices=[
            ("public", "Public"),
            ("private", "Private"),
            ("friends", "Friends Only"),
        ],
        default="public",
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [
            # Composite indexes for common query patterns
            models.Index(
                fields=["skill_level", "profile_visibility"], name="profile_skill_vis_idx"
            ),
            models.Index(
                fields=["profile_visibility", "-total_courses_completed"],
                name="profile_vis_courses_idx",
            ),
            models.Index(
                fields=["profile_visibility", "-total_exercises_solved"],
                name="profile_vis_exercises_idx",
            ),
            models.Index(fields=["-created_at"], name="profile_created_idx"),
        ]

    def __str__(self):
        return f"{self.user.username}'s Profile"


class ProgrammingLanguage(models.Model):
    """
    Programming languages that users can be proficient in.
    """

    name = models.CharField(max_length=50, unique=True)
    slug = models.SlugField(unique=True)
    description = models.TextField(blank=True)
    icon = models.ImageField(
        upload_to=SecureIconUpload(),
        blank=True,
        null=True,
        validators=[
            FileExtensionValidator(allowed_extensions=["jpg", "jpeg", "png", "gif", "webp"]),
            validate_image_file_size,
            validate_image_dimensions,
            validate_image_content,
            validate_mime_type,
        ],
        help_text="Language icon (max 5 MB, JPG/PNG/GIF/WEBP)",
    )
    official_website = models.URLField(blank=True)

    # Popularity and difficulty
    popularity_rank = models.PositiveIntegerField(default=1)
    difficulty_level = models.CharField(
        max_length=20,
        choices=[
            ("beginner", "Beginner Friendly"),
            ("intermediate", "Intermediate"),
            ("advanced", "Advanced"),
        ],
        default="intermediate",
    )

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["popularity_rank", "name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        """
        Delete old icon when uploading new one.

        The row stays locked from reading the old icon until the new one is
        written, as in User.save(), so of two requests that change it at once,
        the second sees the first one's file and deletes it. A save that names
        its columns and leaves the icon out skips all this.
        """
        update_fields = kwargs.get("update_fields")
        if not self.pk or (update_fields is not None and "icon" not in update_fields):
            super().save(*args, **kwargs)
            return

        old_icon = None
        with transaction.atomic():
            old_instance = (
                ProgrammingLanguage.objects.select_for_update().filter(pk=self.pk).first()
            )
            if old_instance and old_instance.icon and self.icon != old_instance.icon:
                old_icon = old_instance.icon
            super().save(*args, **kwargs)

        delete_file_on_commit(old_icon)

    def delete(self, *args, **kwargs):
        """Delete icon file when language deleted."""
        super().delete(*args, **kwargs)
        delete_file_on_commit(self.icon)


class Achievement(models.Model):
    """
    Achievements that users can earn.
    """

    name = models.CharField(max_length=100)
    slug = models.SlugField(unique=True)
    description = models.TextField()
    icon = models.ImageField(
        upload_to=SecureAchievementIconUpload(),
        blank=True,
        null=True,
        validators=[
            FileExtensionValidator(allowed_extensions=["jpg", "jpeg", "png", "gif", "webp"]),
            validate_image_file_size,
            validate_image_dimensions,
            validate_image_content,
            validate_mime_type,
        ],
        help_text="Achievement icon (max 5 MB, JPG/PNG/GIF/WEBP)",
    )

    # Achievement criteria
    achievement_type = models.CharField(
        max_length=20,
        choices=[
            ("course", "Course Completion"),
            ("exercise", "Exercise Solving"),
            ("streak", "Learning Streak"),
            ("social", "Social Interaction"),
            ("contribution", "Community Contribution"),
        ],
    )

    # Requirements
    required_count = models.PositiveIntegerField(default=1)
    is_hidden = models.BooleanField(default=False)  # Hidden until earned

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["name"]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        """
        Delete old icon when uploading new one.

        The row stays locked from reading the old icon until the new one is
        written, as in User.save(), so of two requests that change it at once,
        the second sees the first one's file and deletes it. A save that names
        its columns and leaves the icon out skips all this.
        """
        update_fields = kwargs.get("update_fields")
        if not self.pk or (update_fields is not None and "icon" not in update_fields):
            super().save(*args, **kwargs)
            return

        old_icon = None
        with transaction.atomic():
            old_instance = Achievement.objects.select_for_update().filter(pk=self.pk).first()
            if old_instance and old_instance.icon and self.icon != old_instance.icon:
                old_icon = old_instance.icon
            super().save(*args, **kwargs)

        delete_file_on_commit(old_icon)

    def delete(self, *args, **kwargs):
        """Delete icon file when achievement deleted."""
        super().delete(*args, **kwargs)
        delete_file_on_commit(self.icon)


class UserAchievement(models.Model):
    """
    Junction table for user achievements with timestamps.
    """

    user = models.ForeignKey(User, on_delete=models.CASCADE, related_name="achievements")
    achievement = models.ForeignKey(Achievement, on_delete=models.CASCADE)
    earned_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ["user", "achievement"]
        ordering = ["-earned_at"]

    def __str__(self):
        return f"{self.user.username} - {self.achievement.name}"


class UserFollow(models.Model):
    """
    User following system for social features.
    """

    follower = models.ForeignKey(User, on_delete=models.CASCADE, related_name="following")
    following = models.ForeignKey(User, on_delete=models.CASCADE, related_name="followers")
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ["follower", "following"]
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.follower.username} follows {self.following.username}"


# Signal handler for profile creation
@receiver(post_save, sender=User)
def ensure_user_profile(
    sender: type[User], instance: User, created: bool, **kwargs: object
) -> None:
    """Give a new user a profile, and an old account without one the same.

    An existing profile is never saved here: the copy on ``instance`` may be
    older than the row, and saving it would undo a newer change. Code that
    changes a profile saves the profile. For the same reason the row is looked
    up in the database, not on ``instance``.
    """
    if created:
        UserProfile.objects.create(user=instance)
    else:
        UserProfile.objects.get_or_create(user=instance)
