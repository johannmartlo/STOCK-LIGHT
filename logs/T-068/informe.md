# Informe T-068 — Autoauditoría diaria

## Resumen
- **Rama**: `ticket/T-068-autoauditoria` (creada desde `main` en `f67aaf1`)
- **Pruebas**: `node test/run_all.js` → **76 suites / 749 pruebas superadas, 0 fallos** (`logs/T-068/tests.txt`)
- **Aceptación**: 9 de 9 puntos cumplidos (`logs/T-068/aceptacion.md`)
- **Capturas**: `logs/T-068/resumen-verde-1440.png`, `logs/T-068/resumen-verde-390.png`, `logs/T-068/resumen-avisos-1440.png`, `logs/T-068/resumen-avisos-390.png`
- **Dudas**: ver sección «Dudas» al final.

## Medición de rendimiento de `AuditoriaService.auditar()`
- Escenario simulado equivalente a 14 días de volumen DEV: **350 movimientos**, **210 capas FIFO**, precarga única vía `preloadTables`.
- **Tiempo medido**: **77 ms** en Node (con **8 lecturas** de hoja en mock, muy por debajo del objetivo de `< 20 s` incluso con latencia de Apps Script/Sheets).

## Dudas (cambios no descritos literalmente en el ticket o fuera de «Archivos previstos»)
1. **Orden de `AUDITORIA` en `SCHEMA_DEFINITIONS` (`src/Repository.js`)**: se colocó `AUDITORIA` justo antes de `USUARIOS` para cumplir la invariante existente en `test/t043_cierre.test.js` prueba 0 («USUARIOS sigue al final»).
2. **Parámetro opcional `options = {}` en `ImportacionService.confirmar`** (`src/importacion/ImportacionService.js`): añadido como 4.º parámetro opcional (`{ omitirAuditoria: true }`) para que `ImportacionLoteService.confirmar` ejecute la autoauditoría una sola vez al terminar el lote completo en lugar de repetirla por cada archivo del lote, manteniendo la ejecución directa cuando se llama a `ImportacionService.confirmar` de forma individual.
3. **Estilos de error en `src/ui/estilos.html`**: añadidos 3 selectores de color rojo usando el token existente `var(--sl-red)` (`.slp-rn-status.is-err`, `.slp-rn-row.is-err` y `.sli-pend-title.is-err`) para pintar los fallos ROJO en el Resumen de la noche y en el bloque «Pendiente» de Inicio.
4. **Doble guarda de rol en `apiAuditarAhora` (`src/Código.js`)**: además del registro `apiAuditarAhora: 'ADMIN'` en `PERMISOS_API` (`src/Seguridad.js`, que devuelve `PERMISO_DENEGADO` vía `apiLlamar`), se añadió una comprobación explícita de `rolActual_() !== 'ADMIN'` que lanza «Esta acción está reservada al administrador.» también en llamadas directas con contexto `ENCARGADO`.
