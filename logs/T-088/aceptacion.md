# Aceptación T-088 — Pasar la foto de una hoja de muelle y ver lo que está escrito

Comprobación punto por punto de todos los criterios de aceptación de `docs/tickets/T-088-leer-foto-de-hoja.md`:

1. **`apiObtenerLectorHojas`: sin sesión → «Acceso no autorizado»; con CONSULTA → permiso denegado; con ENCARGADO devuelve código sin etiquetas `script` y que, al ejecutarlo, define las tres globales.**
   - Comprobado en `test/t088_leer_hoja.test.js` (prueba 1), tanto en llamada directa (`conContextoDePrueba_`) como a través de `apiLlamar`.
   - También verificado por `test/t020_acceso.test.js` (18/18) y `test/t074_superficie.test.js` (6/6), incluyendo `PERMISOS_API.apiObtenerLectorHojas = 'ENCARGADO'` y clasificación `LECTURA` en `docs/API_PUBLICA.md`.

2. **`Index.html` incluye `ui/leer-hoja` y no `ui/lector-hojas`.**
   - Comprobado en `src/Index.html` (solo `include_('ui/leer-hoja')`, sin mención a `lector-hojas`) y verificado en `test/t088_leer_hoja.test.js` (prueba 2).

3. **La pantalla no llama a ninguna API aparte de `apiObtenerLectorHojas`, y ni la foto ni los recortes aparecen en ninguna llamada. El lector se pide una sola vez aunque se lean tres hojas.**
   - Comprobado en `test/t088_leer_hoja.test.js` (prueba 3): al leer 3 hojas seguidas (`entrada_htoro.gris.gz`, `carga_v8.gris.gz`, `entrada_htoro.gris.gz`), solo se produce 1 llamada a `SLBridge.call('apiObtenerLectorHojas')` con argumentos `[]`, y análisis estático confirma cero `fetch`/`XMLHttpRequest`/`sendBeacon` ni otras llamadas API en `src/ui/leer-hoja.html`.

4. **Un recorte `r` se dibuja con las coordenadas multiplicadas por `LectorHojas.K`.**
   - Comprobado en `test/t088_leer_hoja.test.js` (prueba 4) sobre `calcularRectanguloRecorte` y sobre los argumentos reales pasados a `ctx.drawImage(canvasHoja, sx, sy, sw, sh, 0, 0, sw, sh)` para recortes de fila (`f1c1`), cabecera ordenada (`cab0`, `cab1`) y `sigue`.

5. **Un error del lector, una imagen rota y un archivo que no es imagen enseñan mensaje, sin excepción y con los botones otra vez activos.**
   - Comprobado en `test/t088_leer_hoja.test.js` (prueba 5): PDF no-imagen, imagen rota (fallo en `createImageBitmap` y en `<img>` con revocación de `objectURL`) y foto en blanco sin QR muestran mensaje de error sin lanzar excepción y dejan los botones activos (`disabled === false`).

6. **El stock no cambia: ninguna escritura en hojas al usar la pantalla.**
   - Comprobado en `test/t088_leer_hoja.test.js` (prueba 6): espiando los métodos de escritura de `SheetsRepository` y comparando `STOCK_ACTUAL`, `MOVIMIENTOS`, `CAPAS_FIFO`, `DOCUMENTOS` y `LOG_OPERACIONES` antes y después de `apiObtenerLectorHojas` (0 escrituras).

7. **Pruebas del lector sin modificar y suites generales.**
   - `node test/t088_lector_hojas.test.js`: `5 bien, 0 mal` (archivo intacto).
   - `node test/run_all.js`: 86/86 suites superadas, 811 pruebas superadas, 0 fallos (`logs/T-088/tests.txt`).
   - `node test/run_all_fechas.js` (+1d, +7d, +30d): 86/86 suites superadas en los 3 desplazamientos, 0 fallos (`logs/T-088/tests_fechas.txt`).
   - `test/t085_lenguaje_almacen.test.js` (4/4) y `test/t065_diseno_90.test.js` (8/8) en verde sin debilitar ninguna prueba existente.

8. **Capturas a 360 px y 1280 px sin fotos reales ni desplazamiento horizontal.**
   - Generadas en `logs/T-088/` usando únicamente las hojas sintéticas de `test/fixtures/hojas/` (`entrada_htoro.gris.gz` y `carga_v8.gris.gz`) y una imagen gris en blanco para el error:
     - Vacía: `leer-hoja-vacia-360.png`, `leer-hoja-vacia-1280.png`
     - Leyendo: `leer-hoja-leyendo-360.png`, `leer-hoja-leyendo-1280.png`
     - Resultado (entrada `HTORO-v9` y carga `CARGA-H-v8`): `leer-hoja-resultado-360.png`, `leer-hoja-resultado-1280.png`, `leer-hoja-resultado-carga-360.png`, `leer-hoja-resultado-carga-1280.png`
     - Error: `leer-hoja-error-360.png`, `leer-hoja-error-1280.png`
   - Verificado en Chromium real: `scrollWidth <= innerWidth` a 360 px y 1280 px, todas las zonas táctiles visibles ≥ 48 px y todos los recortes ≥ 56 px de alto sin deformar.
