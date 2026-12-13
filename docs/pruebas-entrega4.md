# Pruebas de rendimiento – Entrega 4 (Kubernetes)

## Entorno de prueba
- MacBook Air con 8 GB de RAM, minikube 1.39 (driver `docker`, runtime containerd) con 4 CPU y 4 GB para todo el clúster.
- Locust 2.47 en un contenedor Docker unido a la red `minikube`, apuntando directo al NodePort 30080 del Gateway. No se usó `kubectl port-forward`, porque es un túnel de depuración que se satura con carga alta.
- Mismos 15 escenarios y parámetros que la Entrega 3 (`tests/locust/sebastian/correr_pruebas.sh`).
- Cambios frente a la Entrega 3: servicios Django con gunicorn (2 workers × 4 threads) en lugar de `runserver`, Identidad con 1 CPU (antes 0,5), Inventario con 2 réplicas y probes de readiness y liveness.

Resultados: `tests/locust/sebastian/resultados_k8s/` (Entrega 4) y `tests/locust/sebastian/resultados/` (Entrega 3).

## Antes (Docker Compose) y después (Kubernetes)

| Prueba | Qué mide | Usuarios | E3 fallos | E3 mediana | E3 p95 | E4 fallos | E4 mediana | E4 p95 |
|---|---|---|---|---|---|---|---|---|
| P01 | Login | 25 | 0 % | 470 ms | 500 ms | 0 % | **370 ms** | **480 ms** |
| P02 | Listar productos | 25 | 0 % | 15 ms | 25 ms | 0 % | 12 ms | 23 ms |
| P03 | Buscar productos | 25 | 0 % | 16 ms | 29 ms | 0 % | 12 ms | 26 ms |
| P04 | Existencias | 25 | 0 % | 17 ms | 29 ms | 0 % | 14 ms | 39 ms |
| P05 | Sugerencia FEFO | 25 | 0 % | 17 ms | 31 ms | 0 % | 14 ms | 27 ms |
| P06 | Existencias | 50 | 0 % | 12 ms | 34 ms | 0 % | 14 ms | 28 ms |
| P07 | Sugerencia FEFO | 50 | 0 % | 13 ms | 29 ms | 0 % | 15 ms | 34 ms |
| P08 | Dashboard | 50 | 0 % | 11 ms | 21 ms | 0 % | 12 ms | 24 ms |
| P09 | Uso mixto | 50 | 0 % | 13 ms | 23 ms | 0 % | 13 ms | 28 ms |
| P10 | Rechazo sin token | 50 | 0 % | 6 ms | 9 ms | 0 % | 4 ms | 9 ms |
| P11 | Existencias | 100 | 0 % | 14 ms | 32 ms | 0 % | 14 ms | 40 ms |
| P12 | Login | 100 | 100 % | 5009 ms | 5300 ms | 99,3 % | 5000 ms | 5200 ms |
| P13 | Uso mixto | 150 | 0 % | 14 ms | 470 ms | 0 % | 40 ms | 1500 ms |
| P14 | Rechazo sin token | 200 | 0 % | 4 ms | 24 ms | 0,7 % | 6 ms | 1200 ms |
| P15 | Uso mixto con Catálogo caído | 50 | 8,2 % | 13 ms | 620 ms | **3,1 %** | 15 ms | **78 ms** |

Todas las consultas (P02 a P11, P13) cumplen el criterio de rendimiento (RNF05: p95 < 2 s). P15 no aplica el criterio de fallos porque Catálogo se apaga a propósito.

## Hallazgos

1. **El login es el cuello de botella.** Cada login cifra la contraseña a propósito, lo que cuesta unos 0,4 s de CPU. P12 pide unos 66 logins por segundo; la fila crece, las peticiones agotan el timeout de 5 s del Gateway y el sistema colapsa por congestión. Subir Identidad a 1 CPU y pasar a gunicorn bajó la mediana del login de 470 a 370 ms (P01).
2. **Una liveness por HTTP reinicia pods sanos bajo carga.** En la primera corrida, Identidad se reinició 4 veces durante P12 y el Gateway 5 veces durante P14: `/health` quedaba en la misma fila que la carga y no respondía a tiempo. Los reinicios dejaron sin token a P13 (100 % de fallos) y sin Gateway a P15. Solución: la liveness pasó a `tcpSocket` (solo verifica que el proceso acepta conexiones) y la readiness se quedó en HTTP. Después del cambio: 0 reinicios y P13 con 0 % de fallos.
3. **Kubernetes mejora la resiliencia.** Al escalar Catálogo a 0 réplicas, Kubernetes lo saca del Service y el Gateway responde 503 al instante: P15 bajó de 8,2 % a 3,1 % de fallos y su p95 de 620 a 78 ms.
4. **El entorno local limita la carga alta.** P13 y P14 empeoraron porque los 12 pods comparten las 4 CPU del nodo de minikube y hay un salto de red extra (kube-proxy). Con Docker Compose, cada contenedor usaba la CPU de Docker Desktop directamente.

## Escalado horizontal de Identidad (P12)

`kubectl scale deployment identidad -n agroinsumos --replicas=3` y P12 de nuevo (`resultados_k8s_escalado/`):

| P12 | 1 réplica | 3 réplicas |
|---|---|---|
| Peticiones | 3.461 | 3.518 |
| Fallos | 99,3 % | 95,4 % |
| Logins exitosos en 4 min | ~24 | ~163 (unas 7 veces más) |

Escalar multiplica la capacidad, pero la demanda de P12 sigue muy por encima. La solución completa requiere limitar la tasa de login en el Gateway (respuesta 429).

## Pruebas funcionales bajo carga (Byron)

50 usuarios, 3 minutos (`tests/locust/resultados_k8s_byron/`): **7.431 peticiones, 0 fallos**; todos los endpoints devolvieron el código esperado (200, 401, 403, 409, 422).

| Grupo | p95 |
|---|---|
| Login correcto e incorrecto (01, 02) | ~3 s |
| Usuarios sin ADMIN (03) | 790 ms |
| Catálogo, Inventario, Compras y Reportes (04–15) | 29 a 66 ms |

## Cómo reproducir

```bash
export ENTORNO=k8s RES=resultados_k8s RED=minikube URL_GATEWAY="http://$(minikube ip):30080/api/v1"
./tests/locust/sebastian/correr_pruebas.sh todas
python3 tests/locust/sebastian/resumen.py resultados_k8s
```

## Trabajo futuro
- Limitar la tasa de login en el Gateway (429) para evitar el colapso por congestión.
- HorizontalPodAutoscaler para Identidad y Gateway.
- Ejecutar las migraciones en un `Job` aparte: con 2 réplicas de Inventario, las migraciones simultáneas causaron un reinicio al desplegar.