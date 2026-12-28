"""allauth adapters."""

from allauth.account.adapter import DefaultAccountAdapter
from allauth.account.models import EmailAddress
from allauth.core.exceptions import ImmediateHttpResponse
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.contrib.auth import get_user_model
from django.http import HttpRequest
from django.shortcuts import redirect

from apps.api.client_address import client_ip

from .models import User


class AccountAdapter(DefaultAccountAdapter):
    """The account adapter, with the guards the default lacks."""

    def clean_username(self, username: str, shallow: bool = False) -> str:
        """Normalise the username, as User.objects.create_user does.

        allauth saves it as typed, so a full-width "alice" would be a second
        account beside "alice".
        """
        normalised = get_user_model().normalize_username(username)
        return str(super().clean_username(normalised, shallow=shallow))

    def get_client_ip(self, request: HttpRequest) -> str:
        """The address allauth's own rate limits count, read as every other limit reads it."""
        return client_ip(request) or str(super().get_client_ip(request))

    def set_password(self, user: User, password: str) -> None:
        """Send the visitor to sign in if their account was deleted meanwhile."""
        try:
            super().set_password(user, password)
        except User.NotUpdated as error:
            raise ImmediateHttpResponse(redirect("account_login")) from error

    def can_delete_email(self, email_address: EmailAddress) -> bool:
        """Never allow deleting the account's only email address.

        The default allows it when login also accepts usernames, but an
        account with no EmailAddress rows counts as email-verified for
        the free AI trial (apps.users.access) — deleting the only
        (unverified) address must not become a way to verify it.
        """
        if email_address.pk and not (
            EmailAddress.objects.filter(user_id=email_address.user_id)
            .exclude(pk=email_address.pk)
            .exists()
        ):
            return False
        return bool(super().can_delete_email(email_address))


class ClosedSignupSocialAccountAdapter(DefaultSocialAccountAdapter):
    """A social login may not create an account.

    Every account must accept the terms and privacy policy at sign-up
    (apps.users.consent). The API register view and allauth's sign-up page
    both ask; a social sign-up has no step where it could.
    """

    def is_open_for_signup(self, request: HttpRequest, sociallogin: object) -> bool:
        return False
