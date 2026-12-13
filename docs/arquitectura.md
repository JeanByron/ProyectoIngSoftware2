# Arquitectura — Sistema de Gestión de Inventarios (AgroInsumos Cafeteros Ltda.)

Ingeniería de Software II · UNAL Manizales · 2026
Equipo: Jean Byron Duque Carmona y Sebastián Gutiérrez Pineda

## 1. Estilo

Microservicios con un API Gateway como única entrada. Cada servicio tiene su propia base de datos y se comunica solo por REST (sin mensajería asíncrona). En desarrollo corre con Docker Compose en la red interna `agroinsumos-net`; en la entrega final, sobre Kubernetes, con el Gateway como único servicio expuesto.

## 2. Diagrama

![Arquitectura corregida](arquitectura_corregida.png)

Fuente editable: [arquitectura_corregida.drawio](arquitectura_corregida.drawio) (abrir con https://app.diagrams.net o la extensión Draw.io de VS Code).

## 3. Componentes

| Servicio | Stack | Puerto | Base de datos | Responsabilidad |
|---|---|---|---|---|
| API Gateway | Laravel | 8000 | MySQL `gateway` | Único punto expuesto. Valida el JWT, enruta por prefijo, reenvía `X-User-*` y `X-Correlation-Id`, guarda los `jti` revocados (logout), bloquea `internal/*`. |
| Identidad | Django | 8001 | MySQL `identidad` | Usuarios, roles, login (emite JWT), logout, recuperación de contraseña. |
| Catálogo | Django | 8002 | MongoDB `catalogo` | Productos y categorías con fichas técnicas heterogéneas. |
| Inventario | Django | 8003 | MySQL `inventario` | Bodegas, stock por bodega y lote, movimientos, FEFO, traslados, devoluciones de cliente, alertas de stock mínimo. |
| Compras | Django | 8004 | MySQL `compras` | Proveedores, órdenes de compra, recepciones, devoluciones a proveedor. |
| Reportes | Django | 8005 | MongoDB `reportes` | Copia de solo lectura sincronizada cada 5 min; dashboard, reportes y alertas de vencimiento. |

Nota: el documento de la Entrega 1 indicaba Flask para Catálogo y Reportes; el código implementado usa Django en los cinco servicios. El diagrama ya refleja este cambio.

## 4. Comunicación

### Cliente → Gateway → servicio

1. El cliente envía `Authorization: Bearer <token>` a `http://<host>:8000/api/v1/...`.
2. El Gateway verifica firma (HS256, `JWT_SECRET` compartido con Identidad) y vencimiento sin llamar a Identidad, y rechaza el token si su `jti` está revocado.
3. Busca el servicio por el prefijo más largo de la ruta y reenvía la petición con `X-User-Id`, `X-User-Role`, `X-User-Warehouses` (vacío = todas) y `X-Correlation-Id`.
4. Cada servicio vuelve a validar el rol de la operación con esas cabeceras.

Rutas públicas (sin token): `POST auth/login`, `POST auth/password/forgot` y `POST auth/password/reset`. Las rutas `internal/*` responden 403 desde fuera.

### Llamadas entre servicios (máximo 2 saltos)

| # | Origen → destino | Operación | Detalle |
|---|---|---|---|
| 1 | Compras → Inventario | `POST /internal/entries` (recepción de OC) y `POST /internal/exits` (devolución a proveedor, pendiente) | `Idempotency-Key` = id de la recepción. |
| 2 | Compras → Catálogo | `GET /products/{id}` | Validar el producto al crear una OC (no crítica). |
| 3 | Reportes → Inventario, Catálogo y Compras | `GET /stock`, `/movements`, `/customer-returns`, `/products`, `/purchase-orders`, `/supplier-returns` | Sondeo cada 5 min (`POLL_SECONDS=300`); guarda la copia en MongoDB. Fuera de la ruta crítica. Copia las listas completas; el filtro `updatedSince` está en el contrato. |

## 5. Decisiones de consistencia y tolerancia a fallos

- **Transacciones locales** en cada servicio; no hay transacciones distribuidas.
- **Traslados**: descuentan stock al despachar y lo suman al recibir. Si la recepción falla, el traslado queda *en tránsito* y se puede reintentar o revertir (compensación).
- **Idempotencia**: escrituras reintentables (movimientos, traslados, recepciones) aceptan `Idempotency-Key`; la misma clave devuelve la misma respuesta sin repetir el efecto.
- **Reintentos** solo en el Gateway y solo para `GET`: máximo 2, con esperas de 200 ms y 400 ms.
- **Timeouts**: 5 s en el Gateway, 2 s en llamadas internas. Si un servicio no responde, el Gateway devuelve 503 con el error estándar.
- **Reportes** tolera la caída de cualquiera de sus fuentes: sirve la última copia y marca esa fuente como `stale`.
- Circuit breaker: previsto a futuro.

## 6. Convenciones de la API

- Prefijo `/api/v1`; `GET /health` en cada servicio (probes de Kubernetes).
- Error estándar: `{ "code", "message", "details", "correlationId" }`.
- Paginación: `page` (desde 1) y `size` (máx. 100) → `{ page, size, total, items }`.
- Roles permitidos por operación en `x-roles`: ADMIN, GERENTE, JEFE_COMPRAS, AUX_COMPRAS, JEFE_BODEGA, BODEGUERO, VENDEDOR, AUDITOR.
- Bajas lógicas con `active=false`.

Contratos completos en [api/](api/README.md).

## 7. Despliegue

- **Desarrollo**: `docker-compose.yaml` levanta 11 contenedores (6 servicios, 4 MySQL y 1 MongoDB con las BD `catalogo` y `reportes`). Solo el Gateway publica el puerto 8000.
- **Kubernetes** (carpeta `k8s/`, namespace `agroinsumos`): ConfigMap `agroinsumos-config` con las URLs internas, Secret con `JWT_SECRET`, bases de datos con volúmenes persistentes, Deployment + Service ClusterIP por servicio con probes a `/api/v1/health` e Inventario con 2 réplicas. El Gateway es el único Service `NodePort` (puerto 30080); el resto solo es accesible dentro del clúster.
- **CI/CD**: Jenkins.
