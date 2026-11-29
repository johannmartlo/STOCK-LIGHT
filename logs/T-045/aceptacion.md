# Aceptación — T-045 (Velocidad, sesión en Chrome y cierre que cuenta bien)

Comprobación uno por uno de los 8 puntos de aceptación de `docs/tickets/T-045-velocidad-y-arreglos.md`:

1. **Caché por petición (`SheetsRepository`)**:
   - Comprobado en `test/t045_velocidad.test.js` prueba 1: dos lecturas seguidas de `PENDIENTES` generan exactamente 1 lectura real (`getLecturasReales() === 1`); mutar el objeto devuelto no contamina la caché; tras `appendPendientes` se invalida la hoja, sube `DATOS_VERSION` y la siguiente lectura vuelve a leer de la hoja (`getLecturasReales() === 2`).
   - En `src/Código.js`, `apiLlamar` comparte una única instancia de `SheetsRepository` durante toda la petición vía `_obtenerRepoPeticion_`.

2. **`obtenerInicio` con caché (`CacheService`) igual que sin caché en 3 escenarios + invalidación por `DATOS_VERSION`**:
   - Comprobado en `test/t045_velocidad.test.js` prueba 2: en 3 escenarios (base vacía; base con catálogo, entradas y salidas; base grande > 90 KB con troceado `__chunks > 1`), el JSON devuelto con caché es idéntico (`===`) al calculado sin caché, con `0` lecturas reales en caliente; al escribir sube `DATOS_VERSION` y la caché previa se descarta automáticamente.

3. **`batchGet` simulado vs sin él: mismo resultado y lecturas de Inicio ≤ 2**:
   - Comprobado en `test/t045_velocidad.test.js` prueba 3: `JSON.stringify(inicioConBatch) === JSON.stringify(inicioSinBatch)`, exactamente 1 llamada `Sheets.Spreadsheets.Values.batchGet` y lecturas reales ≤ 2.
   - Declarado el servicio avanzado de Sheets v4 en `src/appsscript.json` (`enabledAdvancedServices`) y documentado en `docs/PUESTA_EN_MARCHA.md`.

4. **`obtenerInicio` ya no llama a `obtenerCuadre`**:
   - Comprobado en `test/t045_velocidad.test.js` prueba 4 espiando `CuadreService.prototype.obtenerCuadre`: 0 invocaciones durante `obtenerInicio`.
   - `InicioService` solo devuelve el resumen mínimo de cierre (`hechos`, `siguiente`, `siguiente_titulo`) si ya existe en caché; `src/ui/app.html` solicita `apiObtenerCierre` después de pintar Inicio vía `SLCierre.cargarTarjetaSegundoPlano()`.

5. **Interfaz (`src/Index.html`): `localStorage` roto vs normal**:
   - Comprobado en `test/t045_velocidad.test.js` prueba 5: con `localStorage` lanzando error aparece el aviso «Este navegador no deja guardar la sesión: te pediremos el PIN al abrir», se registra en consola, intenta `document.requestStorageAccess()` al pulsar «Entrar» y la app funciona normalmente con el PIN. Con `localStorage` normal no sale el aviso y guarda la sesión igual que en T-042.
   - En `src/ui/app.html` se guarda el último Inicio recibido con clave por usuario (`sl_inicio_v1_<usuario>_<rol>`) y se pinta al instante con el sello «Datos de las HH:MM · actualizando…», quitándolo al llegar los datos frescos.

6. **Cierre (`CierreService` y `src/ui/cierre.html`)**:
   - Comprobado en `test/t045_velocidad.test.js` prueba 6: con importaciones de hoy en texto ISO y en objeto `Date` (tipo en mayúsculas, usuario «Juan Alberto») → pasos 1 y 2 `HECHO`; sin importación hoy pero con una de ayer → paso `PENDIENTE` con `motivo` legible citando la fecha/hora de la última; con `getImportaciones` lanzando error → aviso «No se pudo leer IMPORTACIONES: …» y `motivo` en los pasos afectados, sin romper.

7. **Pruebas de T-042 y T-043 sin tocar + `node test/run_all.js` con 0 fallos**:
   - T-042 (7/7) y T-043 (11/11) pasan intactas sin ninguna modificación.
   - `node test/run_all.js` → **52/52 suites superadas, 506 pruebas, 0 fallos**, salida guardada en `logs/T-045/tests.txt`.

8. **Tiempos antes y después de `adminMedirVelocidad()`**:
   - Medidos sobre la misma base de pruebas ficticia (300 movimientos / 30 días, catálogo, capas, reprocesos, importaciones, pendientes y cuadre) y recogidos en `logs/T-045/informe.md`.
