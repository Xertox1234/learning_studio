"""allauth adapters."""

from allauth.account.adapter import DefaultAccountAdapter
from allauth.account.models import EmailAddress
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.http import HttpRequest


class AccountAdapter(DefaultAccountAdapter):
    """The account adapter, with one guard the default lacks."""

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
