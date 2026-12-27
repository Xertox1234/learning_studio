"""The password reset form (settings.ACCOUNT_FORMS).

Not in forms.py: allauth loads that file while its own forms are still loading.
"""

from __future__ import annotations

from allauth.account.forms import ResetPasswordForm

from .models import User


class AnyCaseResetPasswordForm(ResetPasswordForm):
    """allauth's reset form, finding an address stored with capitals too.

    allauth looks for the lower-cased address, but registration keeps the
    address as typed, and sign-in ignores case.
    """

    users: list[User]

    def clean_email(self) -> str:
        typed = super().clean_email()
        if not self.users:
            user = User.objects.filter(email__iexact=typed, is_active=True).first()
            if user is not None:
                self.users = [user]
                # The account's own address, never the typed one: the database
                # calls some different letters equal when it ignores case, and
                # the link must not go to somebody else's mailbox.
                return str(user.email)
        return str(typed)
