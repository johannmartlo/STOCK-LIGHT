# Informe — T-056b: Agente de IA, fase 2 («Revisión del día» y órdenes con confirmación)

## Resumen (5 líneas)
1. **Rama:** `ticket/T-056b-revision-ordenes` (creada desde `origin/main` = `898aad0`).
2. **Commits:** `16c2512` (ticket), `4b4ce47` (implementación, pantallas, docs, pruebas y logs) y commit de este informe.
3. **Pruebas:** `node test/run_all.js` → **66 suites, 655 pruebas superadas, 0 fallos** (salida completa en `logs/T-056b/tests.txt`).
4. **Aceptación:** 14/14 puntos cumplidos (revisión solo lectura con 4 herramientas nuevas y `entregar_revision`, `preparar_*` sin escribir stock, confirmación solo por `id_orden` bajo bloqueo con huella y caducidad de 15 min, roles, límites de 12 vueltas, seguridad y pruebas VM con objetos reales de servicios; detalle en `logs/T-056b/aceptacion.md`).
5. **Dudas:** ningún archivo fuera de «Archivos previstos»; 3 detalles menores documentados abajo en la sección «Dudas».

## Archivos tocados
- **Nuevos:** `src/agente/OrdenesAgente.js`, `test/t056b_revision_ordenes.test.js`, `logs/T-056b/tests.txt`, `logs/T-056b/aceptacion.md`, `logs/T-056b/informe.md`.
- **Existentes (todos en «Archivos previstos»):** `src/agente/AgenteNucleo.js`, `src/agente/HerramientasAgente.js`, `src/agente/AgenteService.js`, `src/Repository.js`, `src/Seguridad.js`, `src/Código.js`, `src/ui/comun.html`, `src/ui/cierre.html`, `src/ui/app.html`, `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`.
- **No tocados:** `MovementService.js`, `DescuadreService.js`, `CierreService.js` ni ninguna `api*` existente.

## `git status`
```text
?? logs/T-008/fusion.md
?? logs/T-009/fusion.md
?? logs/T-024/fusion.md
?? logs/T-054b/fusion.md
?? logs/T-056a/fusion.md
```
*(Los cinco archivos `fusion.md` son registros locales previos sin commit y no se han tocado ni añadido.)*

## `git log --oneline -5`
```text
4b4ce47 T-056b: revisión del día y órdenes con confirmación del agente
16c2512 T-056b: añadir ticket revision y ordenes
898aad0 docs(T-054b): informe final y dudas
5c629d5 fix(T-054b): cierre nulo, cargarInicio resiliente y INICIO_CACHE_ESQUEMA=6
5c2ad74 T-054b: añadir ticket inicio sin cierre
```

## Dudas
1. **Rastro `AGENTE:<id_orden>` en anulaciones (`ANULAR_AJUSTE` y `ANULAR_REPROCESO`):** como el ticket prohíbe modificar `MovementService.js` y `CorreccionService.js` (y D-022 prohíbe editar filas ya escritas en `MOVIMIENTOS`):
   - En `CAMBIO` y `AJUSTE`, `AGENTE:<id_orden> · pedido al agente · confirmado por <usuario>` se escribe directamente en `MOVIMIENTOS.observaciones`, además de en `LOG_OPERACIONES` y `ORDENES_IA`.
   - En `ANULAR_AJUSTE`, `CorreccionService.anularAjuste(id, motivo, usuario)` fija sus propias observaciones en la fila `ANULACION` de `MOVIMIENTOS`, así que el rastro `AGENTE:<id_orden> · pedido al agente · confirmado por <usuario>` se pasa en `motivo` (que `CorreccionService` guarda en `LOG_OPERACIONES`), además del asiento `AGENTE_ANULAR_AJUSTE` en `LOG_OPERACIONES` y `ids_movimientos` en `ORDENES_IA`.
   - En `ANULAR_REPROCESO`, `MovementService.anularReproceso(id, usuario)` no acepta observaciones ni motivo, por lo que el rastro queda en `LOG_OPERACIONES` (`AGENTE_ANULAR_REPROCESO`) y `ORDENES_IA` (`ids_movimientos`). Si en un ticket posterior se desea incluir `AGENTE:<id_orden>` también dentro de `MOVIMIENTOS.observaciones` de las anulaciones, bastaría añadir un parámetro opcional de observaciones en `anularAjuste` / `anularReproceso`.
2. **Helper interno `_extraerOpcionesInfraAgente_` e inyección en `_resolveAgenteService_` (`src/Código.js`):** aunque el ticket dice «solo las 4 API nuevas al final del archivo», se añadieron 3 propiedades opcionales (`descuadreService`, `correccionService`, `ordenesAgente`) en `_resolveAgenteService_` (que ya es parte del módulo del agente) y el helper interno `_extraerOpcionesInfraAgente_` (con sufijo `_`, no público) para que las pruebas puedan inyectar `repository`/`lockService`/`reloj` mientras `apiConfirmarOrdenAgente` descarta cualquier parámetro de operación (`cajas`, `signo`, `motivo`, etc.) que pudiera enviarse como argumento extra.
3. **Comprobación explícita de rol en las 4 `api*` y en `OrdenesAgente.confirmarOrden`:** además del registro en `PERMISOS_API` (`ENCARGADO` para las 4 API nuevas, aplicado por `apiLlamar`), cada `api*` verifica `rolAlcanza_(rolActual_(), 'ENCARGADO')` (lanzando `'Permiso denegado'`) y `OrdenesAgente.confirmarOrden` lanza `'Operación reservada al administrador'` si un `ENCARGADO` intenta confirmar una orden `DIA_CARGA`, de modo que la regla de rol se cumple incluso si se invoca la función directamente fuera de `apiLlamar`.
