"""allauth adapters."""

from allauth.socialaccount.adapter import DefaultSocialAccountAdapter
from django.http import HttpRequest


class ClosedSignupSocialAccountAdapter(DefaultSocialAccountAdapter):
    """A social login may not create an account.

    Every account must accept the terms and privacy policy at sign-up
    (apps.users.consent). The API register view and allauth's sign-up page
    both ask; a social sign-up has no step where it could.
    """

    def is_open_for_signup(self, request: HttpRequest, sociallogin: object) -> bool:
        return False
