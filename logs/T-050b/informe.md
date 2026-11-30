# T-050b — Informe

## Cambios (correcciones de revisión sobre e77de31)
1. **Cambio de caja en movimientos de la ficha**: en `FichaVariedadService._movimientoVisible_` y `ficha.html`, el nombre pasa a ser «Cambio M → GG» (sin número), `cajas` toma las cajas reales cambiadas desde las líneas del reproceso (con respaldo en `REPROCESOS`/texto), y la fila pinta «Cambio M → GG · 14 cajas» con «14» neutro a la derecha, sin `0` ni `+0`.
2. **Últimos días**: en `ficha.html` (`pintarDias`), la tabla muestra el día más reciente arriba (sin `.reverse()`), manteniendo la línea de evolución de izquierda (antiguo) a derecha (reciente).
3. **`estilos.html`**: eliminados los restos literales `` `n `` de PowerShell al final del `<style>` y dejada una sola definición de `.txt-corte`.
4. **Singular/plural**: añadido helper único `txtDias(n)` en `ficha.html` («1 día» / «N días») usado en `pintarPartidas` y en el chip «hace N días» de `render`.
5. **Fecha de entrega en movimientos**: recuperada la línea 2 «29/11 · entrega 30/11» cuando existe `fecha_entrega`, sin `·` delante de la fecha y sin ` · ` colgando si no hay calibre.
6. **`_origenPartida_`**: protegido contra `movimiento === undefined` cuando `origen_dato === 'STOCK_INICIAL'`.
7. **Protección contra desbordamientos**: aplicados `min-width: 0` y `.txt-corte` a los nombres de fila en Movimientos (`movimientos.html`), Parte (`parte.html`), Recepciones/Importar/Pendientes e Inicio (`app.html`), Buscar (`buscar.html`) y Ficha (`ficha.html`), y `flex-shrink: 0` + `tabular-nums` en las cifras (`estilos.html`, `movimientos.html`, `buscar.html`).
8. **Prueba real en `vm`**: sustituida la prueba 8 de `test/t050_ficha_variedad.test.js` por carga real con `vm` del script de `ficha.html` contra un `document` mínimo falso y datos inventados (>80 caracteres, cambio de 14 cajas, salida con entrega, 1 día en singular y orden de días más reciente primero).

## Pruebas
`node test/run_all.js`: 58 suites, 570 pruebas, 0 fallos. Salida completa en `logs/T-050b/tests.txt`.

## git status --short --branch (antes del commit)
```text
## ticket/T-050b-ficha-pulido...origin/ticket/T-050b-ficha-pulido
 M logs/T-050b/informe.md
 M logs/T-050b/tests.txt
 M src/FichaVariedadService.js
 M src/ui/app.html
 M src/ui/buscar.html
 M src/ui/estilos.html
 M src/ui/ficha.html
 M src/ui/movimientos.html
 M src/ui/parte.html
 M test/t050_ficha_variedad.test.js
?? logs/T-008/fusion.md
?? logs/T-009/fusion.md
?? logs/T-024/fusion.md
```

## git log --oneline -5
```text
e77de31 fix(T-050b): pulir ficha de variedad
b51037e fix(T-050): fechas dd/mm en la imagen de compartir
ec1d6f1 docs(T-050): aclarar límites de medición
4d7d4a3 docs(T-050): informe de entrega
e4a67b4 feat(T-050): ficha de variedad y búsqueda
```

## Dudas
- En `src/FichaVariedadService.js` (`_movimientoVisible_`) corregí también el respaldo en Apps Script para `diaOperacionMovimiento_` y `nombreLegible_` (en Apps Script `FICHA_FECHAS_NODE`/`FICHA_NOMBRES_NODE` son `null` y antes `fecha_entrega` salía siempre vacía) y añadí comprobación defensiva de `movsPorId` en `_origenPartida_` y `_movimientoVisible_`.
- En `src/ui/ficha.html` expuse `pintarMovimientos`, `pintarDias`, `pintarPartidas` y `txtDias` en `window.SLFicha` (además de `if (cont.querySelectorAll)` e `if (spark)`) para permitir ejecutarlos directamente desde la prueba `vm` con un `document` mínimo; también añadí `.txt-corte` a `.sl2-timeline-meta` y `.sl2-movement-meta` y evité un ` · ` colgando en `pintarPartidas` cuando no hay origen.
- En `src/ui/app.html` sustituí `word-break:break-word` por `.txt-corte` en el nombre de archivo de la previsualización de importación de CSV (Recepciones/Ventas) y apliqué `.txt-corte` a las filas de Pendientes junto a las de Recepciones e Inicio.
- `src/ui/movimientos.html` no figuraba en «Archivos previstos» del ticket original T-050, pero se modificó porque lo pedía expresamente el punto 7 de esta revisión de T-050b.
- Queda pendiente de la entrega anterior la captura visual de los tres viewports en navegador real (no se pidió regenerar capturas en esta revisión).
