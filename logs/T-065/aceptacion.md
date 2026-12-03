# Comprobación de aceptación — T-065

1. **`logs/T-065/auditoria.md` con tabla antes/después por pantalla, nota global ≥ 90, ninguna pantalla < 85 y capturas en móvil (390 px) y ordenador (1440 px):**
   - Cumplido. Auditoría inicial redactada antes de modificar código (nota media 75,6/100) y completada tras el rediseño (nota global **91,2/100**, mínima **89/100**).
   - 30 capturas generadas con Chrome headless CDP y datos 100 % ficticios en `logs/T-065/capturas/` (15 pantallas × 1440 px y 390 px) + comprobación automática `scrollWidth <= 360` superada en las 15/15 pantallas.
2. **Pruebas estáticas nuevas (`test/t065_diseno_90.test.js`, pruebas 1–4):**
   - Prueba 1: 0 colores hexadecimales fuera de `estilos.html` y la paleta única (`comun.html`).
   - Prueba 2: 0 `onclick` en `div` o `span` en `Index.html` y `src/ui/*.html`.
   - Prueba 3: 0 `overflow: auto` / `overflow-y: auto` en contenedores internos de pantallas (`.sl3-page`, `.sl2-page`, `.sl3-inicio-detail`, `.sl-sidebar`) y verificación de Resumen de la noche sin tarjetas.
   - Prueba 4: ΔE CIE76 ≥ 25 respecto al rojo de error (`#f87171` y `#ef4444`) en toda la paleta (`Tipos.js`, `CatalogoService.js`, `comun.html`) y contraste WCAG ≥ 4,5 : 1 sobre `#0e0e10`. Documentada en `docs/DISENO_PALETA.md`.
3. **Pruebas de la caché (`test/t065_diseno_90.test.js`, prueba 5):**
   - `precalcularCacheInicio` + `obtenerInicio` devuelve el precalculado tras una entrada/importación con 0 lecturas de hojas.
   - Recalcula tras cambiar la versión (`datosVersion` o `esquema`) o tras un movimiento confirmado.
   - Invariante verificado: tras cada operación, el total devuelto por caché === suma de `getStockActual()`.
4. **Movimientos (`test/t065_diseno_90.test.js`, prueba 6):**
   - `SLMov.agruparConfecciones` agrupa `CONFECCION` + `A_CONFECCION` en una sola línea desplegable («54 … ← 27 … · receta») cuya suma neta coincide exactamente con los movimientos que agrupa.
   - `PENDIENTE_ORIGEN` → «Pendiente de origen» y `SALDO_DEUDA` → «Deuda saldada».
5. **`node test/run_all.js` con 0 fallos:**
   - Cumplido: **72 suites, 717 pruebas superadas, 0 fallos** (710 existentes + 7 nuevas). Salida completa guardada en `logs/T-065/tests.txt`.
   - Las 3 pruebas de UI actualizadas por el rediseño (`t034`, `t052`, `t056a`) quedan documentadas con su antes y después en `logs/T-065/informe.md`.
