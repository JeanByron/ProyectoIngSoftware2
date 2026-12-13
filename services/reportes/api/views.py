import json
import os
import threading
import urllib.error
import urllib.request
from datetime import date, datetime, timedelta, timezone

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods
from pymongo.errors import PyMongoError

from .common import roles
from .db import db

INVENTARIO_URL = os.getenv("INVENTARIO_URL", "http://127.0.0.1:8003/api/v1")
CATALOGO_URL = os.getenv("CATALOGO_URL", "http://127.0.0.1:8002/api/v1")
COMPRAS_URL = os.getenv("COMPRAS_URL", "http://127.0.0.1:8004/api/v1")
POLL_SECONDS = int(os.getenv("POLL_SECONDS", "300"))
SERVICE_HEADERS = {"X-User-Id": "0", "X-User-Role": "AUDITOR"}
NO_ID = {"_id": 0}


def _now():
    return datetime.now(timezone.utc).isoformat()


def _sources():
    saved = {d["_id"]: d for d in db.sources.find({})}
    result = []
    for name in ("inventario", "catalogo", "compras"):
        d = saved.get(name, {})
        result.append({"source": name, "lastSyncAt": d.get("lastSyncAt"), "stale": d.get("stale", True),
                       "lastError": d.get("lastError", "Sin sincronizar")})
    return result


def _get_all(base, path, limit_pages=20):
    """Descarga todas las páginas de una lista paginada de otro servicio."""
    items, page = [], 1
    while page <= limit_pages:
        sep = "&" if "?" in path else "?"
        req = urllib.request.Request(f"{base}{path}{sep}page={page}&size=100", headers=SERVICE_HEADERS)
        with urllib.request.urlopen(req, timeout=3) as resp:
            data = json.loads(resp.read())
        if isinstance(data, list):
            return data
        items += data["items"]
        if page * data["size"] >= data["total"]:
            break
        page += 1
    return items


def _replace(collection, items):
    db[collection].delete_many({})
    if items:
        db[collection].insert_many(items)


def _sync_source(name, loaders):
    try:
        for collection, loader in loaders:
            _replace(collection, loader())
        db.sources.update_one({"_id": name}, {"$set": {"lastSyncAt": _now(), "stale": False, "lastError": None}},
                              upsert=True)
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError) as exc:
        db.sources.update_one({"_id": name}, {"$set": {"stale": True, "lastError": str(exc)}}, upsert=True)


def sync():
    """Copia de solo lectura: si una fuente no responde, se conserva la última copia y se marca stale."""
    try:
        _sync_source("inventario", [
            ("stock", lambda: _get_all(INVENTARIO_URL, "/stock")),
            ("movements", lambda: _get_all(INVENTARIO_URL, "/movements")),
            ("customer_returns", lambda: _get_all(INVENTARIO_URL, "/customer-returns")),
        ])
        _sync_source("catalogo", [("products", lambda: _get_all(CATALOGO_URL, "/products"))])
        _sync_source("compras", [("purchase_orders", lambda: _get_all(COMPRAS_URL, "/purchase-orders"))])
        try:
            _replace("supplier_returns", _get_all(COMPRAS_URL, "/supplier-returns"))
        except (urllib.error.URLError, TimeoutError, ValueError, KeyError):
            pass  # las devoluciones a proveedor son opcionales mientras Compras no las tenga
    except PyMongoError:
        pass


def start_scheduler():
    sync()
    timer = threading.Timer(POLL_SECONDS, start_scheduler)
    timer.daemon = True
    timer.start()


def _freshness():
    return {"generatedAt": _now(), "sources": _sources()}


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "AUDITOR")
def dashboard(request):
    warehouse = request.GET.get("warehouseId")
    query = {"warehouseId": warehouse} if warehouse is not None else {}
    rows = list(db.stock.find(query, NO_ID))
    by_wh = {}
    for r in rows:
        by_wh[r["warehouseId"]] = by_wh.get(r["warehouseId"], 0) + r["quantity"]
    return JsonResponse({
        "freshness": _freshness(),
        "unitsByWarehouse": [{"warehouseId": w, "units": q} for w, q in sorted(by_wh.items())],
        "stockOutCount": sum(1 for r in rows if r["quantity"] <= 0),
        "lotsTracked": sum(1 for r in rows if r["lotNumber"]),
    })


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "AUDITOR")
def stock_report(request):
    report = {}
    for r in db.stock.find({}, NO_ID):
        p = r["product"] or {}
        item = report.setdefault(p.get("productId"), {"productId": p.get("productId"), "code": p.get("code"),
                                                        "name": p.get("name"), "byWarehouse": {}, "total": 0})
        item["byWarehouse"][r["warehouseId"]] = item["byWarehouse"].get(r["warehouseId"], 0) + r["quantity"]
        item["total"] += r["quantity"]
    return JsonResponse({"freshness": _freshness(), "items": list(report.values())})


@require_http_methods(["GET"])
@roles("ADMIN", "GERENTE")
def sync_status(request):
    return JsonResponse(_sources(), safe=False)


@csrf_exempt
@require_http_methods(["POST"])
@roles("ADMIN")
def sync_run(request):
    threading.Thread(target=sync, daemon=True).start()
    return JsonResponse({"message": "Sincronización encolada"}, status=202)


# ---------------------------------------------------------------------------
# Entrega 4: reportes (RF14) y alertas de vencimiento (RF13)
# ---------------------------------------------------------------------------

def _int(request, name, default):
    try:
        return int(request.GET.get(name, default))
    except ValueError:
        return default


def _products():
    return {p.get("id"): p for p in db.products.find({}, NO_ID)}


def _in_range(iso_date, request):
    day = (iso_date or "")[:10]
    return (not request.GET.get("from") or day >= request.GET["from"]) and \
           (not request.GET.get("to") or day <= request.GET["to"])


def _lots_with_expiry(request):
    today = date.today()
    rows = []
    for r in db.stock.find({"expiryDate": {"$ne": None}, "quantity": {"$gt": 0}}, NO_ID):
        if request.GET.get("warehouseId") and r["warehouseId"] != request.GET["warehouseId"]:
            continue
        days = (date.fromisoformat(r["expiryDate"]) - today).days
        rows.append((r, days))
    return rows


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "JEFE_BODEGA", "BODEGUERO")
def expiry_alerts(request):
    horizon = _int(request, "days", 30)
    alerts = []
    for r, days in _lots_with_expiry(request):
        if days > horizon:
            continue
        severity = "VENCIDO" if days < 0 else ("CRITICA" if days <= 15 else "ADVERTENCIA")
        p = r.get("product") or {}
        alerts.append({"severity": severity, "productId": p.get("productId"), "productCode": p.get("code"),
                       "productName": p.get("name"), "lotNumber": r.get("lotNumber"), "expiryDate": r["expiryDate"],
                       "daysToExpiry": days, "warehouseId": r["warehouseId"], "quantity": r["quantity"]})
    alerts.sort(key=lambda a: a["daysToExpiry"])
    return JsonResponse({"freshness": _freshness(), "alerts": alerts})


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "JEFE_BODEGA", "AUDITOR")
def expiring_lots(request):
    horizon = _int(request, "days", 60)
    # Bodega donde más sale cada producto: destino sugerido para mover los lotes próximos a vencer
    salidas = {}
    for m in db.movements.find({"type": "SALIDA"}, NO_ID):
        key = (m["productId"], m["warehouseId"])
        salidas[key] = salidas.get(key, 0) + abs(m["quantity"])
    items = []
    for r, days in _lots_with_expiry(request):
        if days < 0 or days > horizon:
            continue
        p = r.get("product") or {}
        options = sorted(((q, w) for (pid, w), q in salidas.items()
                          if pid == p.get("productId") and w != r["warehouseId"]), reverse=True)
        items.append({"productId": p.get("productId"), "productCode": p.get("code"), "lotNumber": r.get("lotNumber"),
                      "expiryDate": r["expiryDate"], "daysToExpiry": days, "warehouseId": r["warehouseId"],
                      "quantity": r["quantity"], "suggestedDestinationId": options[0][1] if options else None})
    items.sort(key=lambda i: i["daysToExpiry"])
    return JsonResponse({"freshness": _freshness(), "items": items})


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_BODEGA", "AUDITOR")
def movements_report(request):
    codes = {p.get("id"): p.get("code") for p in db.products.find({}, NO_ID)}
    items, totals = [], {}
    for m in db.movements.find({}, NO_ID):
        if not _in_range(m.get("createdAt"), request):
            continue
        if request.GET.get("warehouseId") and m["warehouseId"] != request.GET["warehouseId"]:
            continue
        if request.GET.get("type") and m["type"] != request.GET["type"]:
            continue
        totals[m["type"]] = totals.get(m["type"], 0) + m["quantity"]
        items.append({"movementId": m["id"], "date": m["createdAt"], "type": m["type"],
                      "productCode": codes.get(m["productId"], m["productId"]), "warehouseId": m["warehouseId"],
                      "lotNumber": m.get("lotNumber"), "quantity": m["quantity"], "userId": m["userId"],
                      "reason": m["reason"]})
    p = max(_int(request, "page", 1), 1)
    s = min(max(_int(request, "size", 50), 1), 100)
    return JsonResponse({"freshness": _freshness(), "totals": totals, "total": len(items),
                         "items": items[(p - 1) * s: p * s]})


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "AUDITOR")
def pending_orders(request):
    today = date.today()
    orders, performance = [], {}
    for o in db.purchase_orders.find({}, NO_ID):
        if request.GET.get("supplierId") and str(o["supplierId"]) != request.GET["supplierId"]:
            continue
        expected = date.fromisoformat(o["expectedDeliveryDate"][:10]) if o.get("expectedDeliveryDate") else None
        if o["status"] in ("APROBADA", "ENVIADA", "RECIBIDA_PARCIAL"):
            pending = sum((ln.get("pendingQuantity") or 0) * (ln.get("unitPrice") or 0) for ln in o.get("lines", []))
            orders.append({"purchaseOrderId": o["id"], "number": o["number"], "supplierName": o["supplierName"],
                           "status": o["status"], "expectedDeliveryDate": o.get("expectedDeliveryDate"),
                           "daysOverdue": max((today - expected).days, 0) if expected else 0,
                           "pendingValue": pending})
        if o["status"] == "RECIBIDA" and expected:
            received = [h["at"][:10] for h in o.get("history", []) if h["status"] == "RECIBIDA"]
            if received:
                delay = (date.fromisoformat(received[-1]) - expected).days
                perf = performance.setdefault(o["supplierId"], {"supplierId": o["supplierId"],
                                                                "supplierName": o["supplierName"], "delays": []})
                perf["delays"].append(delay)
    supplier_performance = [{"supplierId": p["supplierId"], "supplierName": p["supplierName"],
                             "onTimePct": round(100 * sum(1 for d in p["delays"] if d <= 0) / len(p["delays"]), 1),
                             "avgDelayDays": round(sum(max(d, 0) for d in p["delays"]) / len(p["delays"]), 1)}
                            for p in performance.values()]
    orders.sort(key=lambda o: -o["daysOverdue"])
    return JsonResponse({"freshness": _freshness(), "orders": orders, "supplierPerformance": supplier_performance})


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "AUDITOR")
def returns_report(request):
    codes = {p.get("id"): p.get("code") for p in db.products.find({}, NO_ID)}
    kind = request.GET.get("kind")
    items, by_reason = [], {}
    if kind in (None, "CLIENTE"):
        for r in db.customer_returns.find({}, NO_ID):
            if _in_range(r.get("createdAt"), request):
                items.append({"kind": "CLIENTE", "id": r["id"], "date": r["createdAt"],
                              "productCode": codes.get(r["productId"], r["productId"]), "lotNumber": r.get("lotNumber"),
                              "quantity": r["quantity"], "reason": r["reason"], "status": "REGISTRADA"})
    if kind in (None, "PROVEEDOR"):
        for r in db.supplier_returns.find({}, NO_ID):
            if _in_range(r.get("createdAt"), request):
                for ln in r.get("lines", []) or [{}]:
                    items.append({"kind": "PROVEEDOR", "id": r.get("id"), "date": r.get("createdAt"),
                                  "productCode": codes.get(ln.get("productId"), ln.get("productId")),
                                  "lotNumber": ln.get("lotNumber"), "quantity": ln.get("quantity"),
                                  "reason": r.get("reason"), "status": r.get("status")})
    for i in items:
        by_reason[i["reason"]] = by_reason.get(i["reason"], 0) + (i["quantity"] or 0)
    return JsonResponse({"freshness": _freshness(), "byReason": by_reason, "items": items})


@require_http_methods(["GET"])
@roles("GERENTE", "AUDITOR")
def valuation(request):
    products = _products()
    group_by = request.GET.get("groupBy", "warehouse")
    groups, total = {}, 0
    for r in db.stock.find({}, NO_ID):
        if request.GET.get("warehouseId") and r["warehouseId"] != request.GET["warehouseId"]:
            continue
        p = products.get((r.get("product") or {}).get("productId"), {})
        value = r["quantity"] * (p.get("referencePrice") or 0)
        key = {"warehouse": r["warehouseId"], "category": p.get("categoryId") or "SIN_CATEGORIA",
               "type": p.get("type") or "SIN_TIPO"}.get(group_by, r["warehouseId"])
        groups[key] = groups.get(key, 0) + value
        total += value
    return JsonResponse({"freshness": _freshness(), "total": total,
                         "groups": [{"key": k, "value": v, "pct": round(100 * v / total, 1) if total else 0}
                                    for k, v in sorted(groups.items(), key=lambda g: -g[1])]})


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "AUDITOR")
def rotation(request):
    stock, names = {}, {}
    for r in db.stock.find({}, NO_ID):
        if request.GET.get("warehouseId") and r["warehouseId"] != request.GET["warehouseId"]:
            continue
        p = r.get("product") or {}
        stock[p.get("productId")] = stock.get(p.get("productId"), 0) + r["quantity"]
        names[p.get("productId")] = (p.get("code"), p.get("name"))
    out = {}
    for m in db.movements.find({"type": {"$in": ["SALIDA", "TRASLADO_SALIDA"]}}, NO_ID):
        if request.GET.get("warehouseId") and m["warehouseId"] != request.GET["warehouseId"]:
            continue
        if _in_range(m.get("createdAt"), request):
            out[m["productId"]] = out.get(m["productId"], 0) + abs(m["quantity"])
    items = []
    for pid in set(stock) | set(out):
        units, avg = out.get(pid, 0), stock.get(pid, 0)
        code, name = names.get(pid, (pid, None))
        items.append({"productId": pid, "productCode": code, "name": name, "unitsOut": units, "avgStock": avg,
                      "rotationIndex": round(units / avg, 2) if avg else None})
    items.sort(key=lambda i: i["unitsOut"], reverse=request.GET.get("order", "desc") != "asc")
    return JsonResponse({"freshness": _freshness(), "items": items[:_int(request, "limit", 20)]})
