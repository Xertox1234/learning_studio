"""`request.user` for the type checker."""

from typing import cast

from django.http import HttpRequest
from rest_framework.request import Request

from apps.users.models import User


def signed_in_user(request: HttpRequest | Request) -> User:
    """Return `request.user`, typed as a User.

    The stubs type `request.user` as `User | AnonymousUser`, and a query
    lookup rejects that union. This function checks nothing. Call it only
    where a permission class or an `is_authenticated` test has already ruled
    out a visitor.
    """
    return cast(User, request.user)
