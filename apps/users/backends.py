"""
Custom authentication backends for Learning Studio.
"""

from django.contrib.auth import get_user_model
from django.contrib.auth.backends import ModelBackend
from django.core.exceptions import PermissionDenied

from apps.users import login_lockout

User = get_user_model()


class EmailOrUsernameModelBackend(ModelBackend):
    """
    Custom authentication backend that allows users to log in
    using either their email or username.
    """

    def authenticate(self, request, username=None, password=None, **kwargs):
        if username is None:
            username = kwargs.get(User.USERNAME_FIELD)

        if username is None or password is None:
            return None

        # By email, else by username; the API's lockout check uses the same lookup.
        user = login_lockout.find_account(username)

        key = login_lockout.account_key(user, username)
        if login_lockout.seconds_locked(key):
            # PermissionDenied ends authenticate() at once: the backends after
            # this one would otherwise check the password anyway.
            raise PermissionDenied("Sign-in is locked for this account")

        # A refusal raises PermissionDenied rather than returning None: None
        # hands the same identifier to the next backend (allauth's), which
        # would check a password the lockout is not counting, for an account
        # it may find by another route (a username equal to this email, or a
        # secondary address).
        if user is None:
            # Run the default password hasher once to reduce the timing
            # difference between an existing and a nonexistent user
            User().set_password(password)
            login_lockout.record_failure(key)
            raise PermissionDenied("No account matches these details")

        if not user.check_password(password):
            login_lockout.record_failure(key)
            raise PermissionDenied("No account matches these details")

        # The right password: an inactive account is refused, but not counted.
        if not self.user_can_authenticate(user):
            return None
        login_lockout.clear_failures(key)
        return user

    def get_user(self, user_id):
        try:
            return User.objects.get(pk=user_id)
        except User.DoesNotExist:
            return None
