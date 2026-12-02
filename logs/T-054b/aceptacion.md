# Verificación de aceptación — T-054b («Inicio se rompe cuando llega sin cierre»)

Suite ejecutada: `node test/run_all.js` → **65 suites superadas, 641 pruebas superadas, 0 fallos** (`logs/T-054b/tests.txt`).

1. **`SLCierre` sin cierre (`t054b_inicio_sin_cierre.test.js` #1):** `SLCierre.renderInicio({ total: 10 })`, `SLCierre.renderInicio({ total: 10, cierre: null })` y `SLCierre.actualizarLineaCierreV3(null, false)` no lanzan, y ocultan `#inicioCierreLinea`, `#navMobCierreBadge` y `#navCierreBadge` con `sl-hidden`.
2. **`SLApp.renderInicio` con `cierre: null` y con `cierre` sin `pasos` (`t054b_inicio_sin_cierre.test.js` #2):** no lanza en ninguno de los dos casos, pinta las variedades en `#inicioVariedadesBody` y con `cierre: { hechos: 2, siguiente_titulo: ... }` muestra `2 de 6`.
3. **Copia rota en `localStorage` (`t054b_inicio_sin_cierre.test.js` #3):** `cargarInicio()` con copia rota (`variedades: [null]`) no lanza, borra la copia rota de `localStorage` antes de resolver la petición, registra el error en `console.error` y llama a `apiObtenerInicio`.
4. **Fallo al pintar datos frescos (`t054b_inicio_sin_cierre.test.js` #4):** cuando `renderInicio` falla con datos frescos, no los guarda en `localStorage`, registra el detalle en `console.error` y muestra `#estadoError` con «No se ha podido mostrar Inicio. Avisa al responsable.», tanto sin copia previa como tras haber pintado una copia válida antes.
5. **Nuevo `INICIO_CACHE_ESQUEMA` (`t054b_inicio_sin_cierre.test.js` #5):** `INICIO_CACHE_ESQUEMA` subido a `'6'`; una copia rota guardada bajo el esquema `'5'` no se lee ni se intenta pintar.
6. **Sin regresiones:** `node test/run_all.js` con 0 fallos (65 suites, 641 pruebas; 636 previas + 5 nuevas).
