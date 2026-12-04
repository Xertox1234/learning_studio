"""Helpers for tests that run database work in threads.

Django gives every thread its own database connection and only closes it at
the end of a request made by the *main* thread. A test thread that is not
wrapped keeps its connection open after it finishes, which exhausts
PostgreSQL's connection limit and stops the test database being dropped
("database is being accessed by other users").
"""

from __future__ import annotations

import threading
from functools import wraps
from typing import Callable, ParamSpec

from django.db import connections

P = ParamSpec("P")

# Upper bound on threads holding a connection at once. Enough to race, low
# enough to stay well inside a default PostgreSQL `max_connections` of 100.
MAX_CONCURRENT_DB_THREADS = 10
_slots = threading.BoundedSemaphore(MAX_CONCURRENT_DB_THREADS)


def db_thread(target: Callable[P, object]) -> Callable[P, None]:
    """Wrap a thread target so it queues for a connection slot and closes
    its own database connections when it finishes."""

    @wraps(target)
    def wrapper(*args: P.args, **kwargs: P.kwargs) -> None:
        with _slots:
            try:
                target(*args, **kwargs)
            finally:
                connections.close_all()

    return wrapper
