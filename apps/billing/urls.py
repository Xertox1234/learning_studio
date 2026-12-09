from django.urls import path

from . import views

urlpatterns = [
    path("webhook/", views.webhook, name="billing-webhook"),
    path("plans/", views.plans, name="billing-plans"),
    path("checkout/", views.checkout, name="billing-checkout"),
    path("checkout/confirm/", views.checkout_confirm, name="billing-checkout-confirm"),
    path("portal/", views.portal, name="billing-portal"),
    path("status/", views.billing_status, name="billing-status"),
]
