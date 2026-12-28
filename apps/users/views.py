"""allauth's sign-up page, answering a clash the database finds.

Its form looks for a clash before it saves, so two requests at once reached the
unique index and were a 500.
"""

from __future__ import annotations

from typing import Any

from allauth.account.forms import SignupForm
from allauth.account.views import SignupView
from django.db import IntegrityError, transaction
from django.http import HttpRequest, HttpResponse

from .forms import CREDENTIALS_TAKEN_MESSAGE


class SignupClash(Exception):
    """The new account's username or email was taken after the form was checked."""


class AtomicSignupForm(SignupForm):
    """Saves the account, its consent and its address together, or nothing."""

    def save(self, request: HttpRequest) -> Any:
        try:
            with transaction.atomic():
                return super().save(request)
        except IntegrityError as error:
            raise SignupClash from error


class AccountSignupView(SignupView):
    form_class = AtomicSignupForm

    def form_valid(self, form: AtomicSignupForm) -> HttpResponse:
        try:
            response: HttpResponse = super().form_valid(form)
        except SignupClash:
            form.add_error(None, CREDENTIALS_TAKEN_MESSAGE)
            response = self.form_invalid(form)
        return response
