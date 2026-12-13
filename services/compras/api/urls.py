from django.urls import path

from . import views
from .common import health

urlpatterns = [
    path("suppliers", views.suppliers),
    path("suppliers/<int:supplier_id>", views.supplier_detail),
    path("purchase-orders", views.purchase_orders),
    path("purchase-orders/<int:order_id>", views.order_detail),
    path("purchase-orders/<int:order_id>/approve", views.order_approve),
    path("purchase-orders/<int:order_id>/send", views.order_send),
    path("purchase-orders/<int:order_id>/cancel", views.order_cancel),
    path("purchase-orders/<int:order_id>/receipts", views.order_receipts),
    path("supplier-returns", views.supplier_returns),
    path("supplier-returns/<int:return_id>", views.return_detail),
    path("supplier-returns/<int:return_id>/send", views.return_send),
    path("supplier-returns/<int:return_id>/accept", views.return_accept),
    path("supplier-returns/<int:return_id>/reject", views.return_reject),
    path("supplier-returns/<int:return_id>/evidences", views.return_evidences),
    path("health", health),
]
