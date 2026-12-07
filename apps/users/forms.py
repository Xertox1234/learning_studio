"""The consent box on allauth's server-rendered sign-up page."""

from __future__ import annotations

from typing import TYPE_CHECKING

from django import forms
from django.http import HttpRequest
from django.utils import timezone

from .consent import CONSENT_REQUIRED_MESSAGE, LEGAL_POLICY_VERSION

if TYPE_CHECKING:
    from .models import User


class ConsentSignupForm(forms.Form):
    """Extra sign-up field (settings.ACCOUNT_SIGNUP_FORM_CLASS).

    allauth mixes this into its own sign-up form, refuses the sign-up while
    the box is unticked, and calls ``signup`` once the user is saved. It is
    the page's counterpart of ``require_consent`` on the API register view.
    """

    accepted_terms = forms.BooleanField(
        required=True, error_messages={"required": CONSENT_REQUIRED_MESSAGE}
    )

    def signup(self, request: HttpRequest, user: User) -> None:
        user.policy_version_accepted = LEGAL_POLICY_VERSION
        user.policy_accepted_at = timezone.now()
        user.save(update_fields=["policy_version_accepted", "policy_accepted_at"])
