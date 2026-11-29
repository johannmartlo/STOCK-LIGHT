# T-045 — Velocidad, sesión que se recuerda de verdad y cierre que cuenta bien

**Agente:** Antigravity (carpeta A, `STOCK LIGHT NUEVO`) · **Rama:** `ticket/T-045-velocidad-y-arreglos`, desde `main` = `933c370`
Sensible: **SÍ** (toca acceso y lectura de todas las pantallas). Especificación: 28/11/2026. Rúbrica: E16, E17, E18, B6, B8.

## Por qué
Uso real en DEV (27/11 noche):
1. **Inicio tarda 11-12 s** en traer los datos (registro de ejecuciones: `apiLlamar` de Inicio 11,2 s y 12,2 s; el resto de llamadas 2-3 s). Objetivo de la rúbrica: 2 s.
2. **En Chrome, al recargar (F5) pide el PIN otra vez** aunque T-042 guarda la sesión. En el navegador del panel de Claude sí recuerda la clave. Sospecha: Chrome bloquea el almacenamiento de terceros (`localStorage` dentro del iframe de Apps Script, dominio `googleusercontent.com`) y `guardarAlmacen` falla en silencio (`try/catch` vacío en `Index.html`).
3. **El cierre marcaba «1 de 6»** cuando recepciones, ventas y pendientes estaban hechos (importados a las 21:18 del 27/11, 0 pendientes). No sabemos por qué: `CierreService` traga los errores de lectura (`_leerTablaCierre_` devuelve `[]` si algo falla) y el paso queda «Pendiente» sin motivo.

## Causa de la lentitud (vista en el código)
- `InicioService.obtenerInicio` lee una a una MOVIMIENTOS, CAPAS_FIFO, REPROCESOS, REPROCESO_LINEAS, DOCUMENTOS, PENDIENTES, ATRIBUTOS, REGLAS_CLASIFICACION, CATALOGO y AGRUPACIONES; desde T-043 además IMPORTACIONES, CIERRE_DIA, CUADRES y STOCK_ACTUAL, y `CuadreService.obtenerCuadre()` entera. Cada `getRange().getValues()` cuesta 0,3-1 s.
- Cada servicio crea su propio `SheetsRepository`: algunas hojas se leen dos veces en la misma petición.
- MOVIMIENTOS solo crece: Inicio irá cada mes más lento.

## Reglas

### A. Medir primero (antes de cambiar nada)
1. En `apiLlamar` y `apiObtenerInicio`, cronómetro por petición: `console.log('[tiempo] <api> <ms> ms lecturas=<n>')`, con el número de lecturas de hojas (contador en `SheetsRepository.readTable`).
2. Función de editor `adminMedirVelocidad()` (ADMIN): cronometra `obtenerInicio`, `obtenerCuadre`, `obtenerCierre`, `listarMovimientos` y `listarPendientes` y lo saca en el registro. **Apunta en el informe los tiempos antes y después** (con la base de pruebas; en DEV los mide el director técnico).

### B. Una lectura por hoja y por petición
3. **Caché de tablas por petición** en `SheetsRepository`: la primera lectura de una hoja se guarda en la instancia; las escrituras (`appendRecords`, `replaceTable`, `updateRecords`…) invalidan esa hoja. Toda la petición usa **un solo repositorio** (los `_resolve*Service_` reciben y reparten el mismo `repository`).
4. **Lectura en bloque:** al empezar `obtenerInicio` (y el cierre), pedir de una vez todas las hojas que se van a usar con el servicio avanzado de Sheets (`Sheets.Spreadsheets.Values.batchGet`) y llenar la caché del punto 3. Añadir el servicio en `appsscript.json` (`enabledAdvancedServices`, Sheets v4). Si el servicio no está disponible (pruebas en Node o sin activar), seguir con lecturas sueltas: **mismo resultado**.

### C. Inicio ya calculado
5. **Versión de datos:** propiedad del script `DATOS_VERSION` que sube en cada escritura del repositorio (un único punto en `SheetsRepository`).
6. **Resumen de Inicio en caché** (`CacheService`, troceado si pasa de 90 KB) con clave `inicio:<DATOS_VERSION>:<fecha>:<rol>`. Si existe, se devuelve sin leer hojas. Duración máxima 6 h.
7. **El cierre no se calcula dentro de Inicio:** `obtenerInicio` solo devuelve lo mínimo para la tarjeta (`hechos`, `siguiente`) si está en caché; la pantalla pide `apiObtenerCierre` **después** de pintar Inicio y actualiza la tarjeta.
8. **Movimientos recientes:** para «últimos movimientos» y el gráfico, solo los de los últimos 14 días (leer el final de MOVIMIENTOS, no la hoja entera, si el punto 4 lo permite por rango).

### D. Pintar al momento
9. **En el navegador**, guardar el último Inicio recibido (si el almacenamiento funciona) y pintarlo al abrir con el sello «Datos de las HH:MM · actualizando…»; al llegar los datos nuevos, sustituir y quitar el «actualizando». Nunca mostrar datos guardados de otro usuario (clave con el id de sesión o el nombre).

### E. Sesión en Chrome
10. **Diagnóstico visible:** al cargar, probar si `localStorage` funciona (escribir y leer una clave de prueba). Si no funciona, en la pantalla del PIN una línea discreta: «Este navegador no deja guardar la sesión: te pediremos el PIN al abrir». Registrar el motivo en la consola.
11. **Pedir permiso de almacenamiento:** si el navegador ofrece `document.hasStorageAccess` / `document.requestStorageAccess`, pedirlo al pulsar «Entrar» (necesita un gesto del usuario) y, si se concede, guardar la sesión.
12. **Si aun así no se puede guardar:** **no** cambiar la seguridad por tu cuenta. Explica en «Dudas» las opciones (por ejemplo, sesión ligada al enlace personal en el servidor durante 6 h) para que decida el responsable.

### F. Cierre que dice por qué
13. `_leerTablaCierre_` y las lecturas del cierre **no tragan errores**: registran el error en el log y añaden un aviso al resultado («No se pudo leer IMPORTACIONES: …»).
14. Cada paso `PENDIENTE` lleva `motivo` legible («No hay importación de recepciones confirmada el 27/11; la última es del 26/11 a las 18:02»). La pantalla lo muestra debajo del paso.
15. Prueba con datos como los de DEV: `fecha_hora` guardada como **texto ISO** y como **objeto Date** (Sheets convierte), `tipo_csv` en mayúsculas, importación hecha desde el editor (usuario «Juan Alberto»).

## Aceptación
1. **Prueba nueva:** caché por petición: dos lecturas de la misma hoja en una petición = 1 lectura real; tras una escritura, la siguiente lectura va a la hoja.
2. **Prueba nueva:** `obtenerInicio` con caché da **exactamente** el mismo resultado que sin caché (comparar JSON) en 3 escenarios; tras cualquier escritura la caché se descarta (sube `DATOS_VERSION`).
3. **Prueba nueva:** con `batchGet` simulado y sin él, mismo resultado; número de lecturas de Inicio ≤ 2 con `batchGet`.
4. **Prueba nueva:** `obtenerInicio` ya no llama a `obtenerCuadre`.
5. **Prueba nueva (interfaz):** con `localStorage` que lanza error, aparece el aviso del punto 10 y la app funciona pidiendo el PIN; con almacenamiento normal, la sesión se guarda como en T-042.
6. **Prueba nueva:** cierre con importaciones de hoy en texto ISO y en Date → pasos 1 y 2 HECHO; con la lectura de IMPORTACIONES fallando → aviso y `motivo`, sin romper.
7. Las pruebas de T-042 y T-043 pasan sin tocarlas. `node test/run_all.js` con 0 fallos, salida en `logs/T-045/tests.txt`.
8. **Tiempos antes y después** de `adminMedirVelocidad()` con la base de pruebas en `logs/T-045/informe.md`.

## Archivos previstos
`src/Repository.js`, `src/Código.js`, `src/Seguridad.js` (solo si hace falta para el punto 1), `src/InicioService.js`, `src/CierreService.js`, `src/Index.html`, `src/ui/app.html`, `src/ui/cierre.html`, `src/appsscript.json`, `docs/API_PUBLICA.md`, `docs/PUESTA_EN_MARCHA.md` (activar el servicio avanzado de Sheets), `test/t045_velocidad.test.js` (nuevo), `docs/tickets/T-045-velocidad-y-arreglos.md`, `logs/T-045/*`.

**No toques** el motor (`MovementService`, `Libro`, `InventoryEngine`) ni `importacion/`. **Nada de datos reales.** No cambies la duración de la sesión ni el bloqueo del PIN.

## Entrega
`logs/T-045/informe.md`: resumen de 5 líneas, tiempos antes y después, `git status`, `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido.
