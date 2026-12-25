"""The consent box on allauth's server-rendered sign-up page."""

from __future__ import annotations

from typing import TYPE_CHECKING, Any

from django import forms
from django.http import HttpRequest
from django.utils import timezone

from .consent import CONSENT_REQUIRED_MESSAGE, LEGAL_POLICY_VERSION
from .login_lockout import (
    USERNAME_AT_SIGN_MESSAGE,
    email_in_use,
    email_is_a_username,
    username_in_use,
)

if TYPE_CHECKING:
    from .models import User


# The same words as the API's register view: say nothing about which identifier
# belongs to an existing account.
CREDENTIALS_TAKEN_MESSAGE = "User with these credentials already exists"


class ConsentSignupForm(forms.Form):
    """Extra sign-up field (settings.ACCOUNT_SIGNUP_FORM_CLASS).

    allauth mixes this into its own sign-up form, refuses the sign-up while
    the box is unticked, and calls ``signup`` once the user is saved. It is
    the page's counterpart of ``require_consent`` on the API register view.
    """

    accepted_terms = forms.BooleanField(
        required=True, error_messages={"required": CONSENT_REQUIRED_MESSAGE}
    )

    def clean(self) -> dict[str, Any]:
        # allauth's own checks compare usernames with usernames and emails
        # with emails; sign-in matches an identifier against both, so the two
        # fields must not overlap (apps.users.login_lockout).
        cleaned_data: dict[str, Any] = super().clean() or {}
        username = cleaned_data.get("username")
        if username and "@" in username:
            self.add_error("username", USERNAME_AT_SIGN_MESSAGE)
        email = cleaned_data.get("email")
        # allauth misses two clashes the database would refuse with a 500: a
        # soft-deleted account's placeholder username, and an email stored
        # with capitals (it looks for the lower-cased address). An email it
        # does find is left to its own "account already exists" mail.
        email_clash = email and (
            email_is_a_username(email)
            or (not getattr(self, "account_already_exists", False) and email_in_use(email))
        )
        if email_clash or (username and username_in_use(username)):
            self.add_error(None, CREDENTIALS_TAKEN_MESSAGE)
        return cleaned_data

    def signup(self, request: HttpRequest, user: User) -> None:
        user.policy_version_accepted = LEGAL_POLICY_VERSION
        user.policy_accepted_at = timezone.now()
        user.save(update_fields=["policy_version_accepted", "policy_accepted_at"])
