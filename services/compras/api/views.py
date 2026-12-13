import json
import os
import urllib.error
import urllib.request
import uuid
from datetime import datetime, timezone
from pathlib import Path

from django.db import transaction
from django.db.models import Q
from django.http import HttpResponse, JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods

from .common import body, error, page, roles, user
from .models import Evidence, PurchaseOrder, PurchaseOrderLine, Receipt, Supplier, SupplierReturn

CATALOGO_URL = os.getenv("CATALOGO_URL", "http://127.0.0.1:8002/api/v1")
INVENTARIO_URL = os.getenv("INVENTARIO_URL", "http://127.0.0.1:8003/api/v1")
INTERNAL_TIMEOUT = float(os.getenv("INTERNAL_TIMEOUT_S", "2"))
APPROVAL_THRESHOLD = 20_000_000
EVIDENCE_DIR = Path(os.getenv("EVIDENCE_DIR", Path(__file__).resolve().parent.parent / "evidences"))
EVIDENCE_MAX_BYTES = 5 * 1024 * 1024
EVIDENCE_TYPES = {"image/jpeg": "jpg", "image/png": "png"}
RETURN_REASONS = {"VENCIMIENTO", "DANO", "DEFECTO"}
RETURN_VIEWERS = ("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "AUDITOR")


def _now():
    return datetime.now(timezone.utc).isoformat()


def _call(method, url, request, payload=None, idempotency_key=None):
    u = user(request)
    headers = {"Content-Type": "application/json", "X-Correlation-Id": request.correlation_id,
               "X-User-Id": str(u["id"]), "X-User-Role": u["role"]}
    if idempotency_key:
        headers["Idempotency-Key"] = idempotency_key
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(url, data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=INTERNAL_TIMEOUT) as resp:
        return json.loads(resp.read() or b"null")


def _change(order, status, uid, notes=""):
    order.status = status
    order.history = order.history + [{"status": status, "userId": uid, "at": _now(), "notes": notes}]
    order.save()


@csrf_exempt
@require_http_methods(["GET", "POST"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "AUDITOR")
def suppliers(request):
    if request.method == "GET":
        q = (request.GET.get("q") or "").lower()
        items = [s.to_dict() for s in Supplier.objects.filter(Q(name__icontains=q) | Q(nit__contains=q))]
        return JsonResponse(page(request, items))
    if user(request)["role"] != "JEFE_COMPRAS":
        return error(request, 403, "FORBIDDEN", "Solo el jefe de compras registra proveedores")
    data = body(request) or {}
    if not data.get("nit") or not data.get("name"):
        return error(request, 400, "VALIDATION_ERROR", "nit y name son obligatorios")
    if Supplier.objects.filter(nit=data["nit"]).exists():
        return error(request, 409, "CONFLICT", "NIT ya registrado")
    supplier = Supplier.objects.create(
        nit=data["nit"], name=data["name"], type=data.get("type"), contact_name=data.get("contactName"),
        email=data.get("email"), phone=data.get("phone"), city=data.get("city"),
        default_lead_time_days=data.get("defaultLeadTimeDays"),
    )
    return JsonResponse(supplier.to_dict(), status=201)


@csrf_exempt
@require_http_methods(["GET", "PUT"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "AUDITOR")
def supplier_detail(request, supplier_id):
    supplier = Supplier.objects.filter(id=supplier_id).first()
    if not supplier:
        return error(request, 404, "NOT_FOUND", "Proveedor no encontrado")
    if request.method == "GET":
        return JsonResponse(supplier.to_dict())
    if user(request)["role"] != "JEFE_COMPRAS":
        return error(request, 403, "FORBIDDEN", "Solo el jefe de compras edita proveedores")
    data = body(request) or {}
    if not data.get("nit") or not data.get("name"):
        return error(request, 400, "VALIDATION_ERROR", "nit y name son obligatorios")
    if Supplier.objects.filter(nit=data["nit"]).exclude(id=supplier.id).exists():
        return error(request, 409, "CONFLICT", "NIT ya registrado")
    supplier.nit, supplier.name, supplier.type = data["nit"], data["name"], data.get("type")
    supplier.contact_name, supplier.email = data.get("contactName"), data.get("email")
    supplier.phone, supplier.city = data.get("phone"), data.get("city")
    supplier.default_lead_time_days = data.get("defaultLeadTimeDays")
    supplier.save()
    return JsonResponse(supplier.to_dict())


@csrf_exempt
@require_http_methods(["GET", "POST"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "AUDITOR")
def purchase_orders(request):
    if request.method == "GET":
        qs = PurchaseOrder.objects.select_related("supplier").prefetch_related("lines")
        if request.GET.get("status") is not None:
            qs = qs.filter(status=request.GET["status"])
        return JsonResponse(page(request, [o.to_dict() for o in qs]))
    if user(request)["role"] != "JEFE_COMPRAS":
        return error(request, 403, "FORBIDDEN", "Solo el jefe de compras crea órdenes")
    data = body(request) or {}
    supplier_id = data.get("supplierId")
    supplier = Supplier.objects.filter(id=supplier_id).first() if isinstance(supplier_id, int) else None
    if not supplier or not data.get("destinationWarehouseId") or not data.get("lines"):
        return error(request, 400, "VALIDATION_ERROR", "supplierId válido, destinationWarehouseId y lines obligatorios")
    lines = []
    for i, line in enumerate(data["lines"], start=1):
        try:
            product = _call("GET", f"{CATALOGO_URL}/products/{line['productId']}", request)
        except urllib.error.HTTPError:
            return error(request, 422, "PRODUCT_NOT_FOUND", f"Producto {line['productId']} no existe en Catálogo")
        except (urllib.error.URLError, TimeoutError):
            return error(request, 503, "CATALOGO_UNAVAILABLE", "Catálogo no disponible, intente más tarde")
        qty, price = float(line["quantity"]), float(line["unitPrice"])
        lines.append(PurchaseOrderLine(
            line_number=i, product_id=product["id"], product_code=product["code"], product_name=product["name"],
            unit=product["unit"], requires_lot=product["requiresLot"], quantity=qty, received_quantity=0,
            pending_quantity=qty, unit_price=price, subtotal=qty * price,
        ))
    with transaction.atomic():
        order = PurchaseOrder.objects.create(
            supplier=supplier, destination_warehouse_id=data["destinationWarehouseId"], status="BORRADOR",
            total=sum(ln.subtotal for ln in lines), expected_delivery_date=data.get("expectedDeliveryDate"),
            created_by=user(request)["id"],
        )
        order.number = f"OC-2026-{order.id:04d}"
        for ln in lines:
            ln.order = order
        PurchaseOrderLine.objects.bulk_create(lines)
        _change(order, "BORRADOR", user(request)["id"])
    order.refresh_from_db()
    return JsonResponse(order.to_dict(), status=201)


def _order_or_404(request, order_id, lock=False):
    qs = PurchaseOrder.objects.select_for_update() if lock else PurchaseOrder.objects
    o = qs.filter(id=order_id).first()
    return (o, None) if o else (None, error(request, 404, "NOT_FOUND", "Orden no encontrada"))


@require_http_methods(["GET"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "AUDITOR")
def order_detail(request, order_id):
    o, err = _order_or_404(request, order_id)
    return err or JsonResponse(o.to_dict())


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS", "GERENTE")
@transaction.atomic
def order_approve(request, order_id):
    o, err = _order_or_404(request, order_id, lock=True)
    if err:
        return err
    if o.status != "BORRADOR":
        return error(request, 409, "INVALID_STATE", f"No se puede aprobar en estado {o.status}")
    u = user(request)
    if o.total > APPROVAL_THRESHOLD and u["role"] != "GERENTE":
        return error(request, 403, "APPROVAL_REQUIRES_MANAGER",
                     "El total supera el umbral; debe aprobar el gerente", {"threshold": APPROVAL_THRESHOLD})
    o.approved_by = u["id"]
    _change(o, "APROBADA", u["id"])
    return JsonResponse(o.to_dict())


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS", "AUX_COMPRAS")
@transaction.atomic
def order_send(request, order_id):
    o, err = _order_or_404(request, order_id, lock=True)
    if err:
        return err
    if o.status != "APROBADA":
        return error(request, 409, "INVALID_STATE", f"No se puede enviar en estado {o.status}")
    _change(o, "ENVIADA", user(request)["id"])
    return JsonResponse(o.to_dict())


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS", "GERENTE")
@transaction.atomic
def order_cancel(request, order_id):
    o, err = _order_or_404(request, order_id, lock=True)
    if err:
        return err
    data = body(request) or {}
    if not data.get("reason"):
        return error(request, 400, "VALIDATION_ERROR", "reason es obligatorio")
    if o.status not in ("BORRADOR", "APROBADA", "ENVIADA") or o.receipts.exists():
        return error(request, 409, "INVALID_STATE", f"No se puede cancelar en estado {o.status} o con recepciones")
    _change(o, "CANCELADA", user(request)["id"], data["reason"])
    return JsonResponse(o.to_dict())


@csrf_exempt
@require_http_methods(["GET", "POST"])
@roles("GERENTE", "JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "BODEGUERO", "AUDITOR")
def order_receipts(request, order_id):
    o, err = _order_or_404(request, order_id)
    if err:
        return err
    if request.method == "GET":
        return JsonResponse([r.to_dict() for r in o.receipts.all()], safe=False)

    receipt_id = request.headers.get("Idempotency-Key")
    if not receipt_id:
        return error(request, 400, "VALIDATION_ERROR", "Idempotency-Key obligatoria")
    saved = Receipt.objects.filter(id=receipt_id).first()
    if saved:
        return JsonResponse(saved.to_dict(), status=201)
    if o.status not in ("ENVIADA", "RECIBIDA_PARCIAL"):
        return error(request, 409, "INVALID_STATE", f"No se puede recibir en estado {o.status}")
    data = body(request) or {}
    by_id = {ln.line_number: ln for ln in o.lines.all()}
    entry_lines, plan = [], []
    for r in data.get("lines", []):
        ln = by_id.get(r.get("lineId"))
        qty = float(r.get("quantity", 0))
        if not ln or qty <= 0 or qty > ln.pending_quantity:
            return error(request, 422, "INVALID_QUANTITY", "Línea inexistente o cantidad mayor a lo pendiente",
                         {"lineId": r.get("lineId")})
        if ln.requires_lot and not (r.get("lotNumber") and r.get("expiryDate")):
            return error(request, 422, "LOT_REQUIRED", "Lote y vencimiento obligatorios", {"lineId": ln.line_number})
        plan.append((ln, qty, r.get("lotNumber"), r.get("expiryDate")))
        entry_lines.append({"product": {"productId": ln.product_id, "code": ln.product_code,
                                        "name": ln.product_name, "unit": ln.unit,
                                        "requiresLot": ln.requires_lot},
                            "lotNumber": r.get("lotNumber"), "expiryDate": r.get("expiryDate"), "quantity": qty})
    if not plan:
        return error(request, 400, "VALIDATION_ERROR", "lines obligatorio")
    warehouse_id = data.get("warehouseId") or o.destination_warehouse_id

    try:
        movements = _call("POST", f"{INVENTARIO_URL}/internal/entries", request,
                          {"receiptId": receipt_id, "purchaseOrderId": o.id, "warehouseId": warehouse_id,
                           "lines": entry_lines}, idempotency_key=receipt_id)
    except urllib.error.HTTPError as exc:
        return error(request, 502, "INVENTARIO_ERROR", "Inventario rechazó la entrada", {"status": exc.code})
    except (urllib.error.URLError, TimeoutError):
        return error(request, 503, "INVENTARIO_UNAVAILABLE",
                     "Inventario no disponible; reintente con el mismo Idempotency-Key")

    with transaction.atomic():
        for ln, qty, _, _ in plan:
            ln.received_quantity += qty
            ln.pending_quantity -= qty
            ln.save()
        complete = all(ln.pending_quantity == 0 for ln in by_id.values())
        _change(o, "RECIBIDA" if complete else "RECIBIDA_PARCIAL", user(request)["id"])
        receipt = Receipt.objects.create(
            id=receipt_id, order=o, warehouse_id=warehouse_id, delivery_note=data.get("deliveryNote"),
            lines=[{"lineId": ln.line_number, "productId": ln.product_id, "quantity": q, "lotNumber": lot,
                    "expiryDate": exp} for ln, q, lot, exp in plan],
            inventory_movement_ids=[m["id"] for m in movements], received_by=user(request)["id"],
        )
    return JsonResponse(receipt.to_dict(), status=201)


def _received(order):
    return [ln for r in order.receipts.all() for ln in r.lines]


def _validate_return(request, data):
    required = ["supplierId", "purchaseOrderId", "warehouseId", "lines", "reason"]
    missing = [f for f in required if data.get(f) in (None, "", [])]
    if missing:
        return None, error(request, 400, "VALIDATION_ERROR", "Campos obligatorios faltantes", {"missing": missing})
    if data["reason"] not in RETURN_REASONS:
        return None, error(request, 400, "VALIDATION_ERROR", "reason inválido", {"allowed": sorted(RETURN_REASONS)})
    order = PurchaseOrder.objects.filter(id=data["purchaseOrderId"], supplier_id=data["supplierId"]).first()
    if not order:
        return None, error(request, 400, "VALIDATION_ERROR", "La orden no existe o no es de ese proveedor")
    received = _received(order)
    requires_lot = {ln.product_id for ln in order.lines.all() if ln.requires_lot}
    lines = []
    for line in data["lines"]:
        qty = line.get("quantity")
        if not line.get("productId") or not isinstance(qty, (int, float)) or qty < 0.01:
            return None, error(request, 400, "VALIDATION_ERROR", "Cada línea requiere productId y quantity >= 0.01")
        lot = line.get("lotNumber")
        if line["productId"] in requires_lot and not lot:
            return None, error(request, 422, "LOT_REQUIRED", "Lote obligatorio", {"productId": line["productId"]})
        if not any(r["productId"] == line["productId"] and (not lot or r.get("lotNumber") == lot) for r in received):
            return None, error(request, 422, "LOT_NOT_IN_ORDER", "Lote no corresponde a una recepción de la orden",
                               {"productId": line["productId"], "lotNumber": lot})
        lines.append({"productId": line["productId"], "lotNumber": lot, "quantity": float(qty)})
    return lines, None


@csrf_exempt
@require_http_methods(["GET", "POST"])
@roles(*RETURN_VIEWERS)
def supplier_returns(request):
    if request.method == "GET":
        f = request.GET
        qs = SupplierReturn.objects.prefetch_related("evidences")
        if f.get("status"):
            qs = qs.filter(status=f["status"])
        if f.get("supplierId", "").isdigit():
            qs = qs.filter(supplier_id=int(f["supplierId"]))
        if f.get("updatedSince"):
            qs = qs.filter(updated_at__gte=f["updatedSince"])
        items = [r.to_dict() for r in qs
                 if not f.get("lotNumber") or any(ln.get("lotNumber") == f["lotNumber"] for ln in r.lines)]
        return JsonResponse(page(request, items))
    if user(request)["role"] not in ("JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA"):
        return error(request, 403, "FORBIDDEN", f"Rol {user(request)['role']} sin permiso")
    data = body(request) or {}
    lines, err = _validate_return(request, data)
    if err:
        return err
    with transaction.atomic():
        ret = SupplierReturn.objects.create(
            supplier_id=data["supplierId"], order_id=data["purchaseOrderId"], warehouse_id=data["warehouseId"],
            reason=data["reason"], observations=data.get("observations"), lines=lines, status="SOLICITADA",
            created_by=user(request)["id"],
        )
        ret.number = f"DEV-P-2026-{ret.id:04d}"
        ret.save()
    return JsonResponse(ret.to_dict(), status=201)


def _return_or_404(request, return_id, lock=False):
    qs = SupplierReturn.objects.select_for_update() if lock else SupplierReturn.objects
    r = qs.filter(id=return_id).first()
    return (r, None) if r else (None, error(request, 404, "NOT_FOUND", "Devolución no encontrada"))


@require_http_methods(["GET"])
@roles(*RETURN_VIEWERS)
def return_detail(request, return_id):
    r, err = _return_or_404(request, return_id)
    return err or JsonResponse(r.to_dict())


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS", "JEFE_BODEGA")
def return_send(request, return_id):
    r, err = _return_or_404(request, return_id)
    if err:
        return err
    if r.status != "SOLICITADA":
        return error(request, 409, "INVALID_STATE", f"No se puede enviar en estado {r.status}")
    try:
        movements = _call("POST", f"{INVENTARIO_URL}/internal/exits", request,
                          {"supplierReturnId": str(r.id), "warehouseId": r.warehouse_id, "lines": r.lines},
                          idempotency_key=str(r.id))
    except urllib.error.HTTPError as exc:
        return error(request, 502, "INVENTARIO_ERROR", "Inventario rechazó la salida", {"status": exc.code})
    except (urllib.error.URLError, TimeoutError):
        return error(request, 503, "INVENTARIO_UNAVAILABLE", "Inventario no disponible, intente más tarde")
    with transaction.atomic():
        r, _ = _return_or_404(request, return_id, lock=True)
        r.status = "ENVIADA"
        r.inventory_movement_ids = [m["id"] for m in movements]
        r.save()
    return JsonResponse(r.to_dict())


def _resolve(request, return_id, status, resolution):
    r, err = _return_or_404(request, return_id, lock=True)
    if err:
        return err
    if r.status != "ENVIADA":
        return error(request, 409, "INVALID_STATE", f"No se puede pasar a {status} en estado {r.status}")
    r.status, r.resolution = status, resolution
    r.save()
    return JsonResponse(r.to_dict())


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS")
@transaction.atomic
def return_accept(request, return_id):
    return _resolve(request, return_id, "ACEPTADA", (body(request) or {}).get("resolution"))


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS")
@transaction.atomic
def return_reject(request, return_id):
    reason = (body(request) or {}).get("reason")
    if not reason:
        return error(request, 400, "VALIDATION_ERROR", "reason es obligatorio")
    return _resolve(request, return_id, "RECHAZADA", reason)


@csrf_exempt
@require_http_methods(["POST"])
@roles("JEFE_COMPRAS", "AUX_COMPRAS", "JEFE_BODEGA", "BODEGUERO")
def return_evidences(request, return_id):
    r, err = _return_or_404(request, return_id)
    if err:
        return err
    file = request.FILES.get("file")
    if not file or file.content_type not in EVIDENCE_TYPES:
        return error(request, 400, "VALIDATION_ERROR", "file obligatorio en formato jpg o png")
    if file.size > EVIDENCE_MAX_BYTES:
        return error(request, 413, "FILE_TOO_LARGE", "El archivo supera 5 MB")
    folder = EVIDENCE_DIR / r.number
    folder.mkdir(parents=True, exist_ok=True)
    target = folder / f"{uuid.uuid4().hex}.{EVIDENCE_TYPES[file.content_type]}"
    with open(target, "wb") as out:
        for chunk in file.chunks():
            out.write(chunk)
    evidence = Evidence.objects.create(
        supplier_return=r, url=f"evidences/{r.number}/{target.name}", observation=request.POST.get("observation"),
        uploaded_by=user(request)["id"],
    )
    return JsonResponse(evidence.to_dict(), status=201)
