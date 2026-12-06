"""
The signed-in user of a request, for the type checker.
"""

from typing import TYPE_CHECKING, cast

from django.http import HttpRequest
from rest_framework.request import Request

if TYPE_CHECKING:
    from apps.users.models import User


def signed_in_user(request: Request | HttpRequest) -> "User":
    """
    `request.user`, typed as a User, for code that only runs once a
    permission class has required login.

    This checks nothing at run time. `request.user` is typed as
    `User | AnonymousUser`, and an AnonymousUser cannot be used in a query
    filter; where a logged-out visitor can reach the code, test
    `request.user.is_authenticated` instead of calling this.
    """
    return cast("User", request.user)
