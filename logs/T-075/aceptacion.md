# Aceptación — T-075: Respuestas al cliente sin Date ni claves privadas

1. **Con un mock que devuelve `Date` en las columnas de fecha (como Sheets) y deudas abiertas, `apiLlamar(… 'apiPrevisualizarLote' …)` no contiene ningún `Date` (recorrido completo) y conserva `archivos`, `resumen` y `hash_lote`:**
   - Comprobado en `test/t075_respuestas_cliente.test.js` (prueba 2): se siembra un movimiento previo y una fila `DEUDA` en `CONFECCIONES_PENDIENTES` con `Date` válido e inválido en columnas de fecha de `MOVIMIENTOS`, `CAPAS_FIFO`, `DOCUMENTOS` y `CONFECCIONES_PENDIENTES`, y se invoca `codigo.apiLlamar(sesion, 'apiPrevisualizarLote', [textos])`. El recorrido completo recursivo confirma 0 instancias de `Date`, 0 funciones/undefined y conservación de `archivos` (2), `resumen` y `hash_lote` (64 hex).

2. **`_saneadoParaCliente_`: `Date`→ISO, inválido→`null`, arrays, anidados y ciclos:**
   - Comprobado en `test/t075_respuestas_cliente.test.js` (prueba 1): valida conversión de `Date` válido a ISO, `Date` inválido a `null`, eliminación de `undefined` y funciones en objetos y arrays, preservación de referencias compartidas sin ciclo, ruptura con `null` en ciclos propios/mutuos/arrays y corte por límite de profundidad (`maxProfundidad = 20`).

3. **La vista previa al cliente no tiene claves `"_"`; `apiConfirmarLote` con el mismo lote funciona y `comprobarConsistencia()` es `true`:**
   - Comprobado en `test/t075_respuestas_cliente.test.js` (pruebas 2 y 3): recorrido recursivo sobre la respuesta de `apiPrevisualizarLote` y `apiPrevisualizarImportacionCsv` con 0 claves empezando por `_`; `apiConfirmarLote` con los mismos `textos` y `previa.hash_lote` devuelve `success: true` (`CONFIRMADO`), sin `Date`, y `entorno.movService.comprobarConsistencia()` devuelve `{ consistente: true, totalDiferencias: 0 }`.

4. **Prueba estática del estado de carga y del mensaje de respuesta vacía:**
   - Comprobado en `test/t075_respuestas_cliente.test.js` (prueba 5) sobre `src/ui/app.html`: verifica `setEstadoLecturaImportacion` y `procesarArchivosCsv` (`"Leyendo archivos…"`, spinner `.sl-spin`, bloqueo de `impDropZone` y `impFileInput`, guarda `SLImp.leyendo`, comprobación de `!respuesta || !Array.isArray(respuesta.archivos) || respuesta.archivos.length === 0`, mensaje exacto `"La vista previa llegó vacía. Vuelve a intentarlo; si se repite, avisa al administrador."` en `impErrorBox`, y restauración en `.finally(...)`).

5. **`node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos; `t074_superficie` en verde; ninguna prueba se debilita:**
   - `node test/t075_respuestas_cliente.test.js`: 5/5 superadas (0 fallos).
   - `node test/t074_superficie.test.js`: 6/6 superadas (0 fallos), tanto en fecha actual como con desplazamiento +1d, +7d y +30d.
   - `node test/run_all.js`: 78/79 suites superadas (764 pruebas OK); único fallo preexistente de rendimiento en `t024_inicio.test.js` #3 (`2254 ms` frente al umbral `< 2000 ms`, ya presente en `logs/T-074/tests.txt` sobre `a5d29aa`). Ninguna prueba existente ha sido modificada ni debilitada.
   - `node test/run_all_fechas.js`: ejecutado (+1d: 78/79 suites OK, 764 pruebas OK, mismo fallo preexistente de tiempo `2165 ms` en `t024_inicio.test.js` #3 que detuvo el bucle antes de +7d/+30d). Adicionalmente se ejecutaron `t074_superficie.test.js` y `t075_respuestas_cliente.test.js` a +1d, +7d y +30d con 0 fallos.
