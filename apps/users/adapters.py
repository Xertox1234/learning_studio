"""allauth adapters: the old server-rendered sign-up is closed."""

from allauth.account.adapter import DefaultAccountAdapter
from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.http import HttpRequest


class ClosedSignupAccountAdapter(DefaultAccountAdapter):
    """Accounts are created only by the API register view.

    That view requires consent to the terms and privacy policy
    (apps.users.consent). allauth's own /accounts/signup/ has no such check,
    so it stays closed; its login, logout and email pages still work.
    """

    def is_open_for_signup(self, request: HttpRequest) -> bool:
        return False


class ClosedSignupSocialAccountAdapter(DefaultSocialAccountAdapter):
    """A social login may not create an account either, for the same reason."""

    def is_open_for_signup(self, request: HttpRequest, sociallogin: object) -> bool:
        return False
