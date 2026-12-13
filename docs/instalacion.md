# Instalación y despliegue

## Requisitos
- Docker Desktop con al menos 5 GB de memoria asignada (Settings → Resources).
- Para Kubernetes: `minikube` y `kubectl`.
- Unos 10 GB libres en disco.

## Opción A: Docker Compose

```bash
cp .env.example .env
```
Edita `.env` y reemplaza los valores de ejemplo:
- `JWT_SECRET`: genera uno con `openssl rand -hex 32` (64 caracteres).
- `GATEWAY_APP_KEY`: genera una con `echo "base64:$(openssl rand -base64 32)"`.

```bash
docker compose up -d --build
curl http://localhost:8000/api/v1/health
```
Solo el Gateway expone un puerto (8000). El archivo `.env` nunca se sube al repositorio.

## Opción B: Kubernetes (minikube)

### 1. Iniciar el clúster
```bash
minikube start --driver=docker --memory=4096 --cpus=4
```

### 2. Construir y cargar las imágenes
```bash
for s in gateway identidad catalogo inventario compras reportes; do
  docker build -t agroinsumos/$s:1.0 services/$s && minikube image load agroinsumos/$s:1.0
done
for i in mysql:8.0 mongo:7 busybox:1.36; do docker pull $i && minikube image load $i; done
```
Los manifiestos usan `imagePullPolicy: Never`, así que las imágenes del proyecto deben estar cargadas en minikube. La primera construcción del Gateway tarda varios minutos (Composer).

### 3. Crear el namespace y el Secret
```bash
kubectl apply -f k8s/00-namespace.yaml
kubectl create secret generic agroinsumos-secrets -n agroinsumos \
  --from-literal=JWT_SECRET="$(openssl rand -hex 32)" \
  --from-literal=GATEWAY_APP_KEY="base64:$(openssl rand -base64 32)" \
  --from-literal=MYSQL_ROOT_PASSWORD="<elige-una-clave>"
```
`k8s/01-secret.yaml.example` solo muestra la estructura; el Secret real no se sube al repositorio.

### 4. Desplegar
```bash
kubectl apply -f k8s/
kubectl get pods -n agroinsumos -w
```
Espera los 12 pods en `1/1 Running` y sal con `Ctrl + C`.

### 5. Acceder al Gateway
Con el driver `docker` en macOS, el NodePort no se alcanza desde el equipo; usa:
```bash
kubectl port-forward -n agroinsumos svc/gateway 8000:80
curl http://127.0.0.1:8000/api/v1/health
```

## Usuarios de prueba
`admin`, `gerente`, `jefe.compras`, `jefe.bodega`, `bodeguero.anserma` y `vendedor.manizales`, todos con la clave `Clave*2026`.

## Operación en Kubernetes
```bash
# Escalar
kubectl scale deployment identidad -n agroinsumos --replicas=3
# Ver historial y volver a la versión anterior
kubectl rollout history deployment/gateway -n agroinsumos
kubectl rollout undo deployment/gateway -n agroinsumos
# Autorrecuperación: Kubernetes recrea el pod borrado
kubectl delete pod -n agroinsumos -l app=catalogo
# Persistencia: los datos de MySQL sobreviven al borrar su pod (PVC)
kubectl delete pod -n agroinsumos -l app=mysql-inventario
```

## Frontend (React + Vite)
Con el `port-forward` del paso 5 abierto:
```bash
cd frontend
npm install
npm run dev   # http://localhost:5173
```
Vite reenvía las peticiones `/api` al Gateway, así que el navegador nunca habla directamente con los servicios.

## Recuperación de contraseña en la demostración
El sistema no envía correos: el token de recuperación queda en el registro de Identidad.
```bash
kubectl logs deployment/identidad -n agroinsumos | grep "Token de recuperación" | tail -1
```

## Problemas frecuentes
- **"Docker Desktop has only XXXX MB"**: sube la memoria de Docker Desktop y recrea el clúster con `minikube delete` y el paso 1.
- **"no space left on device"**: borra `~/.minikube/cache/images` y corre `docker image prune -f`.
- **Pods en `ErrImageNeverPull`**: falta cargar esa imagen con `minikube image load`.
- **minikube detenido después de suspender el equipo**: `minikube start`; los datos se conservan.