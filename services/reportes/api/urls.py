from django.urls import path

from . import views
from .common import health

urlpatterns = [
    path("dashboard", views.dashboard),
    path("reports/stock", views.stock_report),
    path("reports/movements", views.movements_report),
    path("reports/expiring-lots", views.expiring_lots),
    path("reports/pending-orders", views.pending_orders),
    path("reports/returns", views.returns_report),
    path("reports/valuation", views.valuation),
    path("reports/rotation", views.rotation),
    path("alerts/expiry", views.expiry_alerts),
    path("sync/status", views.sync_status),
    path("sync/run", views.sync_run),
    path("health", health),
]
