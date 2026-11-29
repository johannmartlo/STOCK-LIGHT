# Informe — T-049 Inicio por días, historial por día y fecha de entrega

## Resumen (5 líneas)
- **Rama:** `ticket/T-049-inicio-por-dias` (desde `main` en `0470b0f`).
- **Commits:** `add60bf` (solo el ticket T-049 tal cual), `1930958` (implementación, UI, docs, pruebas y evidencias) y commit de este informe.
- **Pruebas:** `node test/run_all.js` → **55 suites superadas, 528 pruebas superadas, 0 fallos** (incluyendo 30 semillas de invariantes en `test/t049_inicio_por_dias.test.js` y `t045b_sintaxis_apps_script.test.js`); salida en `logs/T-049/tests.txt`.
- **Aceptación:** 8/8 puntos comprobados en `logs/T-049/aceptacion.md`; capturas de Inicio a 360 px y 1280 px con datos ficticios en `logs/T-049/inicio-360.png` y `logs/T-049/inicio-1280.png`. Motor (`MovementService`, `Libro`, `InventoryEngine`) sin tocar.
- **Dudas:** ver sección «Dudas» abajo (`src/ui/app.html` fuera de «Archivos previstos» y decisiones de detalle).

## `git status` (antes de añadir este informe)

```text
On branch ticket/T-049-inicio-por-dias
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	docs/tickets/T-047-parte-vista-movil.md
	docs/tickets/T-048-importar-desde-carpeta.md
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```

## `git log --oneline -5` (antes del commit de este informe)

```text
1930958 T-049: inicio por dias, historial por dia de operacion y fecha de entrega
add60bf docs(T-049): añade ticket T-049 inicio por días, historial y fecha de entrega
0470b0f docs(T-046): añadir Correccion 1 al informe
9f23cc3 fix(T-046): accion SE_QUEDAN en bajo pedido sobrante y umbralTramos en pruebas
2f26b77 docs(T-046): añadir informe de entrega
```

## Dudas (TODO cambio no pedido explícitamente o fuera de «Archivos previstos»)

1. **`src/ui/app.html` (fuera de «Archivos previstos»):** el renderizado de la cabecera de Inicio (`renderInicio`), el gráfico de stock (`obtenerSerieVisible`, `renderGraficoOrdenador`), la nueva tabla «Últimos días» (`renderUltimosDias`) y el aviso de vista previa de importación (`construirHtmlPrevisualizacionImportacion`) viven en `src/ui/app.html` (no en `src/ui/existencias.html`, que solo contiene el marcado HTML). Fue imprescindible editarlo para cumplir las reglas 5, 8, 9 y 10.
2. **Propiedad `serie_campana` y `resumen_hoy` / `ultimos_dias` en `InicioService.obtenerInicio`:** se mantiene `serie` con 30 días (por compatibilidad con `test/t024_inicio.test.js`, que exige `inicio.serie.length === 30`) y se añaden `serie_campana` (desde la primera fecha con datos hasta hoy, usada por la pestaña Campaña y por el invariante de suma desde el inicio), `resumen_hoy` y `ultimos_dias` (7 filas, más reciente arriba).
3. **Aplicación de la regla 5 (`CLIENTES_FECHA_ENTREGA`) desde `ImportacionService._preparar_`:** al ajustar `linea.fecha` en `_preparar_` manteniendo `documento.fecha` intacto (original), la regla se aplica automáticamente con la misma lógica en vista previa, confirmación (tanto `MovementService.aplicarDocumentosEnLote` como `_aplicarLoteConConfeccion_`), `PENDIENTES.fecha_negocio` (reintento de pendientes) y `VERSIONES_DOCUMENTO.lineas_json` (T-027) sin necesidad de tocar `MovementService.js`, `PendientesService.js` ni `CorreccionService.js`. Queda pendiente confirmar si en T-027 se prefiere preservar también `DOCUMENTOS.fecha_documento` original en `CorreccionService.js` línea 780 (`primeraNueva.fecha_documento_original || primeraNueva.fecha`) al aplicar una versión nueva de un cliente de fecha de entrega.
4. **Anulaciones de reproceso en `OperacionesService._construirTransacciones_`:** se ajustó la fecha de las transacciones de anulación (`anulacionesPorReproceso` y `anulacionesPorMovimiento`) para usar la fecha de operación de la transacción objetivo si existe, manteniendo coherencia con `apiListarMovimientos({ fecha })`.

## Corrección 1

### Cambios realizados
1. **Día de operación único compartido (`src/Fechas.js`, `src/InicioService.js`, `src/OperacionesService.js`):**
   - Añadida `diaOperacionMovimiento_(movimiento, fechaPorReproceso)` en `src/Fechas.js`: para reprocesos (`REPROCESO:<id>`) devuelve la `fecha` en `REPROCESOS`; para el resto devuelve el menor entre `fecha_negocio` y el día de `fecha_hora` en `Europe/Madrid`, marcando `fechaEntrega = fecha_negocio` cuando `fecha_negocio > día(fecha_hora)`.
   - Usada en `InicioService` (serie, `resumen_hoy`, `ultimos_dias`, marca `fecha_entrega` por día) y en `OperacionesService` (`_construirTransacciones_`, filtro `{ fecha }`, agrupación por día y `_resumenDiaOperacion_`).
   - Añadidas las comprobaciones (a) venta futura 30/11 importada el 29/11 en `listarMovimientos({ fecha: '2026-11-29' })` con `resumen_dia.salen === fila.salen`, (b) reloj en 30/11 sin mover la fila del 29/11, y (c) en las 30 semillas, coincidencia exacta de `entran`, `salen`, `cambios` y fecha de grupos entre `ultimos_dias` y `listarMovimientos({ fecha })`.
2. **Color de «cambios y cuadre» en tabla y cabecera (`src/ui/app.html`, `src/ui/movimientos.html`, `src/ui/estilos.html`):**
   - Rojo (`var(--sl-red)`) **solo** si `destrio > 0` en ese día; si no, color neutro de texto secundario (`var(--sl-text-secondary)`), siempre con signo.
   - Regeneradas e inspeccionadas las capturas `logs/T-049/inicio-360.png` y `logs/T-049/inicio-1280.png` (29/11 sin destrío en gris neutro; 28/11 con destrío en rojo).
3. **Pruebas:** `node test/run_all.js` → **55 suites superadas, 528 pruebas superadas, 0 fallos** (`logs/T-049/tests.txt`).

### `git status` (antes de commitear este informe)

```text
On branch ticket/T-049-inicio-por-dias
Your branch is ahead of 'origin/ticket/T-049-inicio-por-dias' by 1 commit.
  (use "git push" to publish your local commits)

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	docs/tickets/T-047-parte-vista-movil.md
	docs/tickets/T-048-importar-desde-carpeta.md
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```

### `git log --oneline -3` (antes del commit de este informe)

```text
06a6637 fix(T-049): dia de operacion compartido en Fechas.js y color rojo solo con destrio
5017974 docs(T-049): añadir informe de entrega
1930958 T-049: inicio por dias, historial por dia de operacion y fecha de entrega
```
