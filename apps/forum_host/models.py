"""No models. This file must still exist.

Django sends ``post_migrate`` only for apps that have a models module, and
this app's bootstrap (see ``bootstrap.py``) hangs off its own ``post_migrate``.
"""
