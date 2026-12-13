from django.urls import path

from . import views
from .common import health

urlpatterns = [
    path("warehouses", views.warehouses),
    path("warehouses/<str:warehouse_id>", views.warehouse_detail),
    path("stock", views.stock),
    path("stock/consolidated", views.stock_consolidated),
    path("fefo-suggestion", views.fefo_suggestion),
    path("movements", views.movements),
    path("movements/<int:movement_id>", views.movement_detail),
    path("transfers", views.transfers),
    path("transfers/<int:transfer_id>", views.transfer_detail),
    path("transfers/<int:transfer_id>/approve", views.transfer_approve),
    path("transfers/<int:transfer_id>/dispatch", views.transfer_dispatch),
    path("transfers/<int:transfer_id>/receive", views.transfer_receive),
    path("transfers/<int:transfer_id>/reject", views.transfer_reject),
    path("transfers/<int:transfer_id>/cancel", views.transfer_cancel),
    path("min-stock", views.min_stock),
    path("alerts/low-stock", views.low_stock_alerts),
    path("customer-returns", views.customer_returns),
    path("lots/<str:lot_number>/trace", views.lot_trace),
    path("internal/entries", views.internal_entries),
    path("internal/exits", views.internal_exits),
    path("health", health),
]
