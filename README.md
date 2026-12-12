# Sistema de Gestión de Inventarios – AgroInsumos Cafeteros Ltda.

Proyecto de Ingeniería de Software II, Universidad Nacional de Colombia, sede Manizales.
Sistema de inventarios basado en microservicios, desplegado con Docker Compose y Kubernetes.

**Integrantes:** Sebastián Gutiérrez Pineda · Jean Byron Duque Carmona

## Arquitectura
- **API Gateway** (Laravel): autenticación JWT, revocación de tokens, enrutamiento, reintentos y correlación de peticiones. Puerto 8000.
- **Identidad, Inventario y Compras** (Django + MySQL).
- **Catálogo y Reportes** (Django + MongoDB).

![Arquitectura](docs/arquitectura_corregida.png)

## Documentación
- [Instalación y despliegue (Compose y Kubernetes)](docs/instalacion.md)
- [Arquitectura](docs/arquitectura.md)
- [Contratos de la API](docs/api/README.md)
- [Pruebas de rendimiento – Entrega 4](docs/pruebas-entrega4.md)

## Inicio rápido
```bash
cp .env.example .env   # completar JWT_SECRET y GATEWAY_APP_KEY
docker compose up -d --build
curl http://localhost:8000/api/v1/health
```
Para Kubernetes, ver [docs/instalacion.md](docs/instalacion.md).

## Frontend (React + Vite)
Interfaz para los empleados de AgroInsumos; todas sus peticiones pasan por el API Gateway.
```bash
kubectl port-forward -n agroinsumos svc/gateway 8000:80   # en otra terminal
cd frontend
npm install
npm run dev   # http://localhost:5173
```

## Bitácora de uso de IA
[Ver la bitácora en Google Sheets](https://docs.google.com/spreadsheets/d/13mlqHSN9HFOpB7BX4DaqUa0mTZ5_LXIFLT02Q2K1Mr8/edit?usp=sharing)