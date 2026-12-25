"""allauth's sign-up and email pages, answering a clash the database finds.

Their forms look for a clash before they save, so two requests at once, or an
address that another account holds, reached the unique index and were a 500.
"""

from __future__ import annotations

from typing import Any

from allauth.account.forms import SignupForm
from allauth.account.views import EmailView, SignupView
from django.contrib import messages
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


class AccountEmailView(EmailView):
    def _action_primary(self, request: HttpRequest, *args: Any, **kwargs: Any) -> Any:
        # allauth moves the "primary" mark first and the account's own email
        # second: without the transaction a clash would leave the two apart.
        try:
            with transaction.atomic():
                return super()._action_primary(request, *args, **kwargs)
        except IntegrityError:
            # Not why: that would say the address has an account.
            messages.error(
                request, "This address can't be your primary address. Choose another one."
            )
            return None
