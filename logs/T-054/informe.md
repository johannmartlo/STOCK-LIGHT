# Informe T-054 — Ronda de funcionamiento

## Resumen
1. **Rama:** `ticket/T-054-funcionamiento` (desde `main` `0fce8fa`).
2. **Commit base:** `a57a351` (`feat(T-054): cierre fiable, dia de carga por vecinos, aplicacion parcial y APIs admin`).
3. **Pruebas:** `node test/run_all.js` — 62 suites superadas, 606 pruebas superadas, 0 fallos (`logs/T-054/tests.txt`).
4. **Aceptación:** cumplidos los 12 puntos de aceptación (`logs/T-054/aceptacion.md`) sin modificar el motor (`MovementService`, `Libro`, `InventoryEngine`, `Reproceso`).
5. **Dudas:** se actualizaron 3 pruebas históricas del antiguo comportamiento «todo o nada» (reemplazado por el punto 7) y se incluyó sin editar `docs/tickets/T-054-ronda-funcionamiento.md`; ver detalle en la sección «Dudas».

## Causa encontrada en el punto 3
- En T-031 (`d0e76fb`) se insertó la columna `lineas_cliente_excluido` **en medio** de `SCHEMA_DEFINITIONS.IMPORTACIONES` (posición 15, antes de `lineas_error`, `estado` y `ultimo_tramo`).
- En las hojas reales creadas antes de T-031 (cabecera antigua de 17 columnas con `estado` en col 16 y `ultimo_tramo` en col 17), las escrituras anteriores a T-053 C4 volcaban las filas con el orden nuevo de `SCHEMA_DEFINITIONS`, desplazando `+1` columna desde la 15: `estado` quedó con un `0` (`lineas_error`) y `'CONFIRMADA'` cayó en `ultimo_tramo` (col 17).
- Como `CierreService` filtraba por `fila.estado === 'CONFIRMADA'`, ignoraba todas las importaciones escritas tras T-031 y seguía mostrando una fila anterior (`27/11 21:18`) cuya columna 16 sí contenía `'CONFIRMADA'`.
- **Arreglo:** `SheetsRepository.getImportaciones()` (y defensivamente `_estadoImportacionCierre_` en `CierreService.js`) detecta filas desplazadas (`estado` no válido y `ultimo_tramo` en `CONFIRMADA`/`EN_CURSO`/`ERROR`/`CANCELADA`) y recompone sus campos, mientras `_asegurarCabeceraEsquema_` añade las columnas nuevas al final sin desplazar futuras escrituras.

## `git status`
```text
On branch ticket/T-054-funcionamiento
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```

## `git log --oneline -5`
```text
a57a351 feat(T-054): cierre fiable, dia de carga por vecinos, aplicacion parcial y APIs admin
0fce8fa fix(T-053): barra inferior en una fila, listas al 100% en movil, espacio inferior, cifra de anulacion y Ultimos dias
01f7a1b feat(T-053): diseño V3 resto de pantallas, pantallas anchas y arreglos DEV
ae2d418 feat(T-052): diseño V3 (tipos con color, barra común, animaciones, Inicio, Ficha y Parte)
a002550 fix(T-051b): caché Inicio versionada, cambios/ajustes, móvil y cabecera ficha
```

## Dudas
1. **`test/t007_importacion_lote.test.js` (prueba 4, fuera de «Archivos previstos»):** probaba el comportamiento anterior «todo o nada» por documento (D-009) en una venta de 2 líneas donde una tiene stock y otra no. El punto 7 de T-054 sustituye expresamente esa regla por aplicación parcial línea a línea (`CONFIRMADO_PARCIAL`). Se actualizó la prueba 4 para verificar la nueva regla sin debilitar sus invariantes.
2. **`test/t008_pendientes.test.js` (prueba 3, fuera de «Archivos previstos»):** mismo motivo que el anterior — probaba «todo o nada» en una venta de 2 líneas (A con stock, B sin stock). Se actualizó para comprobar que A se aplica, solo B queda pendiente (`CONFIRMADO_PARCIAL`) y al entrar B se aplica 1 línea y se confirma 1 documento.
3. **`test/t027_correcciones.test.js` (prueba 11, fuera de «Archivos previstos»):** tras `aplicarVersion`, `CorreccionService` lanza automáticamente `reintentarPendientes`. Con la aplicación parcial del punto 7, las 2 líneas con stock (A y B) se aplican en ese reintento y solo queda pendiente C (`CONFIRMADO_PARCIAL`); al entrar C se aplica 1 línea y se confirma 1 documento. Se ajustaron las aserciones de esa prueba a la regla del punto 7.
4. **`docs/tickets/T-054-ronda-funcionamiento.md`:** incluido sin modificar en el commit siguiendo el procedimiento de `docs/STATE.md` §3.1 (igual que T-053).
5. **`src/CierreService.js` (`_pasoImportacion_`):** cuando `DOCUMENTOS` y `MOVIMIENTOS` están completamente vacíos para un tipo pero existe una fila confirmada de `IMPORTACIONES` ese día con `documentos_nuevos > 0` (caso sintético de `test/t043_cierre.test.js` prueba 2), se conserva el respaldo «N documentos de … importados» para no romper ni debilitar `t043`. Cuando hay documentos o movimientos del tipo, manda estrictamente la fecha de operación de los datos (punto 4).
6. **`src/Fechas.js` (`diaOperacionMovimiento_`):** acepta un tercer parámetro opcional `diaCargaPorDoc` (array de `DOCUMENTOS`, `Map` o diccionario) además de `movimiento.dia_carga`. No se tocaron `InicioService.js`, `OperacionesService.js` ni `FichaVariedadService.js` porque están fuera de «Archivos previstos».
