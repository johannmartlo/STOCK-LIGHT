# Informe — T-056c: Pulido del asistente y tamaños en pantalla ancha

## Resumen (5 líneas)
1. **Rama:** `ticket/T-056c-pulido-asistente` (creada desde `origin/main` = `42429c6`, sin fusionar ni desplegar).
2. **Commits:** `47d2d8d` (ticket), `c0bd575` (A, B, C y D), `ec3e63a` (B2 añadido en el ticket) y commit de este informe.
3. **Pruebas:** `node test/run_all.js` → **67 suites, 666 pruebas superadas, 0 fallos** (salida en `logs/T-056c/tests.txt`).
4. **Aceptación:** 8/8 puntos (incluido 2b) cumplidos y verificados en `logs/T-056c/aceptacion.md`: Markdown seguro con escape HTML previo, búsqueda por palabras enteras en `buscar`/`movimientos`/`partidas` + fechas `dd/mm`, regla 8 en `PROMPT_SISTEMA_`, fuentes legibles sin `CAPA-`, tipografía `>= 1600 px` y controles oscuros V3 `.sl3-control` en todo Ajustes.
5. **Dudas:** ningún archivo fuera de «Archivos previstos»; se dejan 3 notas breves abajo (incluida la recomendación pedida en B sobre el buscador general).

## Archivos tocados
- **Previstos (todos dentro de «Archivos previstos»):** `src/ui/comun.html`, `src/ui/estilos.html`, `src/ui/app.html`, `src/agente/HerramientasAgente.js`, `src/agente/AgenteNucleo.js`, `src/agente/AgenteService.js`, `test/t056c_pulido_asistente.test.js`, `docs/tickets/T-056c-pulido-asistente.md`, `logs/T-056c/*`.
- **No tocados:** `OperacionesService.js`, `MovementService.js`, `OrdenesAgente.js`, `cierre.html` ni ninguna `api*`.

## `git status`
```text
?? logs/T-008/fusion.md
?? logs/T-009/fusion.md
?? logs/T-024/fusion.md
?? logs/T-054b/fusion.md
?? logs/T-056a/fusion.md
?? logs/T-056b/fusion.md
```
*(Los seis `fusion.md` son registros locales previos sin commit y no se han tocado ni añadido.)*

## `git log --oneline -5`
```text
ec3e63a T-056c (B2): búsqueda por palabras en movimientos/partidas, fechas dd/mm y regla de prompt
c0bd575 T-056c: pulido del asistente (Markdown seguro, buscar por palabras, fuentes legibles, pantalla ancha y controles V3)
47d2d8d T-056c: añadir ticket pulido del asistente
42429c6 fix(T-056b): Corrección 1 — filtrar opciones de infraestructura anti-JSON y bloqueo real
94a6977 docs(T-056b): informe final y dudas
```

## Dudas
1. **Buscador general (`OperacionesService.buscar`):** tal como pide el apartado B, no se ha tocado `OperacionesService.js`. Sí convendría llevar esta misma segunda pasada por palabras enteras (en cualquier orden y sin tildes) a `OperacionesService.buscar` en un ticket aparte: en el buscador global de la app (`/`), escribir «moresco gg» o «rosa 500» actualmente tampoco encuentra «TOMATE MORESCO I GG» ni «TOMATE ROSA 500G» si hay palabras intermedias como la categoría «I».
2. **Campos `articulo` y `articulo_legible` en `HerramientasAgente.movimientos`:** al aplicar el apartado B2 se vio que `OperacionesService.listarMovimientos` agrupa ventas por `id_documento` (`DOC-...`), de modo que `movPorId.get(el.id)` no encontraba los artículos de una salida agrupada. Se añadió un índice en memoria `movsPorDoc` (por `id_documento_ref`) dentro de `HerramientasAgente.movimientos` y se exponen `articulo` y `articulo_legible` en cada elemento devuelto para que tanto la búsqueda por palabras como la respuesta del modelo identifiquen el artículo en entradas y salidas agrupadas.
3. **Clases auxiliares de layout en Ajustes · Asistente (`src/ui/estilos.html` y `src/ui/app.html`):** además de `.sl3-control` (con variantes `.sl3-control-check` y `.sl3-control-radio`), se añadieron las clases `.sl3-aj-stack`, `.sl3-aj-toggle`, `.sl3-aj-field`, `.sl3-aj-metric`, `.sl3-aj-actions` y `.sl3-aj-save-btn` para quitar todos los `style="..."` en línea que había en `renderAjustesAsistente` y seguir la rúbrica V3.


## Añadido en sección D («Gasto del mes» y coste de respuesta)
- En `renderAjustesAsistente` (`src/ui/app.html`) y en el pie de coste para el propietario de `renderPanelHtml` (`src/ui/comun.html`), los importes positivos por debajo de `1 $` se muestran con **4 decimales** (`$0.0036 / $5.00`, `Coste aproximado: $0.0036`) y `>= 1 $` (o `0`) con **2 decimales** (`$1.25 / $5.00`, `Coste aproximado: $1.50`).
- Verificado en VM dentro de la prueba 5 de `test/t056c_pulido_asistente.test.js` con objeto real devuelto por `apiEstadoAgente()` tras una consulta simulada (`$0.0036 / $5.00`), con gasto `>= 1 $` (`$1.25 / $5.00`) y con coste por respuesta en `SLAgente.renderPanelHtml`.
- `node test/run_all.js` → **67 suites, 666 pruebas superadas, 0 fallos** (`logs/T-056c/tests.txt`).


## B3
- **`src/agente/HerramientasAgente.js` (`movimientos`):** añadido el bloque `totales` calculado en el servidor directamente sobre todas las filas confirmadas de `MOVIMIENTOS` (sin recorte a 50 y sin mezclar líneas de otros artículos de un mismo albarán), desglosado `por_dia` y `por_tipo` (`entradas`, `salidas`, `ajustes`, `cambios`) con las cajas con su signo y `neto`. Cuando el filtro corresponde a un único artículo, añade `articulo`, `articulo_legible`, `saldo_inicial` (acumulado anterior a `desde`) y `saldo_final` (coincidente con `CAPAS_FIFO`).
- **`src/agente/AgenteNucleo.js` (`PROMPT_SISTEMA_`):** añadidas las tres reglas (9, 10 y 11): no sumar ni restar por su cuenta (usar los totales del servidor), cada pregunta es independiente, y una salida mayor que la entrada del día es normal por el FIFO.
- **Aceptación 2c (`test/t056c_pulido_asistente.test.js`):** probados 65 movimientos del mismo artículo en 2 días (incluyendo albarán mixto con otro artículo y saldo previo FIFO de 200 cj); la lista visible se recorta a 50, `totales` cuadra al céntimo con la suma directa sobre `MOVIMIENTOS` por día y tipo (salidas del 30/11 = `-225`, sin contaminar con las 120 cj del otro artículo), `saldo_final === sum(CAPAS_FIFO)` y las 3 reglas están en `PROMPT_SISTEMA_`.
- **`node test/run_all.js`:** **67 suites, 667 pruebas superadas, 0 fallos** (`logs/T-056c/tests.txt`).
- **Dudas (B3):** ninguna fuera de «Archivos previstos»; el archivo local `docs/tickets/T-056c-pulido-asistente.md` no tenía todavía escrita la sección B3 en disco en el momento de ejecutar este cambio, así que se aplicó exactamente la especificación recibida en el mensaje.
