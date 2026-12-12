# Resultados de las pruebas de rendimiento (Sebastián)

| Prueba | Qué mide | Nivel | Usuarios | Peticiones | Fallos | Mediana | p95 | Peticiones/s | ¿p95 < 2 s? |
|---|---|---|---|---|---|---|---|---|---|
| [P01](P01/P01.html) | Login | Normal | 25 | 75 | 0.0 % | 370 ms | 480 ms | 0.4 | ✅ |
| [P02](P02/P02.html) | Listar productos | Normal | 25 | 1862 | 0.0 % | 12 ms | 23 ms | 15.5 | ✅ |
| [P03](P03/P03.html) | Buscar productos | Normal | 25 | 1871 | 0.0 % | 12 ms | 26 ms | 15.6 | ✅ |
| [P04](P04/P04.html) | Existencias | Normal | 25 | 1857 | 0.0 % | 14 ms | 39 ms | 15.5 | ✅ |
| [P05](P05/P05.html) | Sugerencia FEFO | Normal | 25 | 1859 | 0.0 % | 14 ms | 27 ms | 15.5 | ✅ |
| [P06](P06/P06.html) | Existencias | Pico | 50 | 5524 | 0.0 % | 14 ms | 28 ms | 30.7 | ✅ |
| [P07](P07/P07.html) | Sugerencia FEFO | Pico | 50 | 5461 | 0.0 % | 15 ms | 34 ms | 30.3 | ✅ |
| [P08](P08/P08.html) | Dashboard | Pico | 50 | 5545 | 0.0 % | 12 ms | 24 ms | 30.8 | ✅ |
| [P09](P09/P09.html) | Uso mixto | Pico | 50 | 5506 | 0.0 % | 13 ms | 28 ms | 30.6 | ✅ |
| [P10](P10/P10.html) | Rechazo sin token | Pico | 50 | 7700 | 0.0 % | 4 ms | 9 ms | 64.2 | ✅ |
| [P11](P11/P11.html) | Existencias | Estrés | 100 | 14618 | 0.0 % | 14 ms | 40 ms | 60.9 | ✅ |
| [P12](P12/P12.html) | Login | Estrés | 100 | 3461 | 99.3 % | 5000 ms | 5200 ms | 14.4 | ❌ |
| [P13](P13/P13.html) | Uso mixto | Estrés | 150 | 15994 | 0.0 % | 40 ms | 1500 ms | 66.6 | ✅ |
| [P14](P14/P14.html) | Rechazo sin token | Estrés | 200 | 21743 | 0.7 % | 6 ms | 1200 ms | 120.8 | ✅ |
| [P15](P15/P15.html) | Uso mixto con Catálogo caído | Resiliencia | 50 | 5739 | 3.1 % | 15 ms | 78 ms | 23.9 | ❌ |
