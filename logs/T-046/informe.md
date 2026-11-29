# Informe — T-046 Confección bajo pedido y revisión de descuadres de la noche

## Resumen (5 líneas)
- **Rama:** `ticket/T-046-confeccion-descuadres` (desde `main` en `806c60e`).
- **Commits:** `64fe495` (ticket T-046 tal cual) + `4251e33` (implementación, UI, docs, pruebas y evidencias) + commit de este informe.
- **Pruebas:** `node test/run_all.js` → **54 suites superadas, 520 pruebas superadas, 0 fallos** (incluyendo 30 semillas de invariantes en `t046_confeccion_descuadres.test.js` y `t045b_sintaxis_apps_script.test.js`); salida en `logs/T-046/tests.txt`.
- **Aceptación:** 10/10 puntos cumplidos y verificados en `logs/T-046/aceptacion.md`; capturas de `descuadres.html` con datos ficticios en `logs/T-046/descuadres-360.png` y `logs/T-046/descuadres-1280.png`.
- **Dudas:** ver sección «Dudas» abajo (4 archivos adicionales fuera de «Archivos previstos» y decisiones de compatibilidad con pruebas existentes).

## Cómo se evita el doble apunte con el cuadre (Regla 5)

El riesgo principal de T-046 es que el cuadre de T-040 (`CuadreService.confirmarFamilia`) creaba ajustes `RECUENTO` en el acto al confirmar cada familia, mientras que **Revisar descuadres** (`DescuadreService.confirmarPropuesta`) crea `A_CONFECCION`, `DESTRIO`, `RECUENTO` o reproceso (`CAJA_MAL_PUESTA`) sobre esas mismas diferencias. Si ambos crearan movimientos sobre la misma diferencia (p. ej. −60 cajas de granel), el stock bajaría −120 en vez de −60.

Para evitarlo con doble garantía y sin tocar el motor (`MovementService`, `Libro`, `InventoryEngine`) ni romper `test/t040_cuadre.test.js`:

1. **Nueva hoja de detalle `CUADRE_LINEAS` (`src/Repository.js`, antes de `USUARIOS`):** cada vez que `CuadreService.confirmarFamilia` confirma una familia, guarda una fila por cada línea contada (`deberia`, `hay`, `diferencia`, `es_bajo_pedido`, `id_ajuste_cuadre`, `estado_revision`, `id_confirmacion`, `ids_movimientos`, `id_reproceso`). La tabla `CUADRES` conserva intactas sus 8 columnas exactas (exigido por `t040`).
2. **Diferimiento de ajustes `RECUENTO` en `CuadreService.confirmarFamilia`:**
   - Cuando la UI de cuadre (`src/ui/cuadre.html`) envía `diferir_ajustes: true` —o cuando existen reglas activas `CONFECCION = BAJO_PEDIDO` y no se pide explícitamente `diferir_ajustes: false`—, `confirmarFamilia` **no** crea ajustes `RECUENTO` todavía: guarda el conteo en `CUADRE_LINEAS` con `id_ajuste_cuadre = ''` y `estado_revision = 'PENDIENTE'` (o `'SIN_DIFERENCIA'` si `diferencia === 0` y no es bajo pedido con stock > 0) y registra la fila de `CUADRES` con `ajustes = 0` y `ajustes_diferidos = true`.
   - Los movimientos reales (`A_CONFECCION`, `DESTRIO`, `RECUENTO` o reproceso T-009) se crean **una sola vez** al confirmar cada propuesta en `DescuadreService.confirmarPropuesta`.
   - Si no hay reglas `BAJO_PEDIDO` y no se pasa `diferir_ajustes: true` (por ejemplo, las llamadas directas de `test/t040_cuadre.test.js`), `confirmarFamilia` mantiene su comportamiento original de T-040 y guarda el ID creado en `CUADRE_LINEAS.id_ajuste_cuadre`.
3. **Defensa activa frente a ajustes provisionales previos (`id_ajuste_cuadre`):** incluso en el supuesto de que una línea de `CUADRE_LINEAS` ya trajera un `RECUENTO` provisional en `id_ajuste_cuadre`:
   - Si en Revisar descuadres se confirma `A_CONFECCION`, `DESTRIO` o `CAJA_MAL_PUESTA`, `DescuadreService` **anula primero** ese ajuste provisional vigente mediante `CorreccionService.anularAjuste` (libro de solo añadir, D-022) y acto seguido crea el movimiento definitivo (`A_CONFECCION`, `DESTRIO` o reproceso).
   - Si se confirma como `RECUENTO` y el ajuste provisional vigente coincide en signo y cajas, lo **reutiliza** sin crear un segundo `RECUENTO`.
4. **Verificación automática:** `test/t046_confeccion_descuadres.test.js` prueba 5 valida ambos caminos (diferido y con `diferir_ajustes: false` provisional) verificando que el granel pasa de 200 exactamente a 140 (nunca a 80), y la prueba 9 (30 semillas) verifica en todas las líneas contadas que el stock final tras confirmar todas las propuestas coincide exactamente con `hay` y que `comprobarConsistencia().consistente === true`.

## `git status` (antes de añadir este informe)

```text
On branch ticket/T-046-confeccion-descuadres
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
4251e33 T-046: confeccion bajo pedido y revision de descuadres de la noche
64fe495 docs(T-046): añade ticket T-046 confección bajo pedido y revisión de descuadres
806c60e fix(T-045b): Apps Script no admite campos estáticos de clase
3c022ba docs(T-045): actualizar informe con interruptor LECTURA_EN_BLOQUE y comparador
c569a81 feat(T-045): interruptor LECTURA_EN_BLOQUE, adminCompararLecturas y fechas dd/mm/aaaa
```

## Dudas (TODO cambio no pedido explícitamente o fuera de «Archivos previstos»)

1. **`src/Seguridad.js` (fuera de «Archivos previstos»):** se añadieron las 4 nuevas entradas de API (`apiAnalizarDescuadres`, `apiConfirmarDescuadre`, `apiConfirmarTodasConfecciones`, `apiDeshacerDescuadre`) a `PERMISOS_API` con rol mínimo `'ENCARGADO'`. Era imprescindible porque `apiLlamar` rechaza cualquier API no listada ahí y `test/t020_acceso.test.js` exige coherencia 1:1 entre `PERMISOS_API` y `docs/API_PUBLICA.md`.
2. **`src/importacion/PendientesService.js` (fuera de «Archivos previstos»):** se actualizó `reintentarPendientes` para que al reintentar ventas retenidas en `PENDIENTES` de un artículo recién configurado como bajo pedido se cree el `AJUSTE +` (`CONFECCION`) justo antes de la `SALIDA`, cumpliendo la regla 2 («Al configurar artículos bajo pedido, el reintento de pendientes (T-026) aplica las ventas que ya esperaban»).
3. **`src/OperacionesService.js` (fuera de «Archivos previstos»):** se añadieron `'CONFECCION': 'Confeccionado para pedido'` y `'A_CONFECCION': 'Granel a confección'` al mapa `MOTIVOS_LEGIBLES_OPERACIONES` para que los nombres legibles de la regla 8 aparezcan también en la pantalla **Movimientos** (`apiListarMovimientos`).
4. **`src/ui/cuadre.html` (fuera de «Archivos previstos»):** se pasó `diferir_ajustes: true` en la llamada `apiConfirmarCuadreFamilia` y se añadió el botón «Revisar descuadres» en la pantalla final del cuadre para enlazar el paso 2 → paso 3 del flujo de la noche sin doble ajuste.
5. **Paso «Revisar descuadres» condicional en `src/CierreService.js`:** el paso `descuadres` (n = 6, desplazando `parte` a n = 7) se inserta en `cierre.pasos` cuando en la fecha hay descuadres pendientes/confirmados o avisos de confección; en días sin descuadres ni confección se mantienen los 6 pasos exactos para no romper las aserciones `cierre.pasos.length === 6` de `test/t043_cierre.test.js` y `test/t045_velocidad.test.js`. Si se prefiere mostrar siempre los 7 pasos (actualizando `t043` y `t045` en un ticket aparte), habría que confirmarlo.
6. **Compatibilidad dual en `CuadreService.confirmarFamilia`:** si un cliente llama a `confirmarFamilia` sin `diferir_ajustes` y no existen reglas `CONFECCION = BAJO_PEDIDO`, mantiene el comportamiento original de T-040 (crea `RECUENTO` en el acto) para no romper `test/t040_cuadre.test.js`, registrando igualmente `CUADRE_LINEAS` con `id_ajuste_cuadre` para que `DescuadreService` lo sustituya/reutilice sin doble apunte si posteriormente se entra en revisión.
7. **Importación de ventas bajo pedido sin modificar `MovementService.js`:** para respetar la prohibición de tocar el motor, `ImportacionService._aplicarLoteConConfeccion_` reutiliza los métodos internos existentes de `MovementService` (`_acquireLock`, `_cargarEstado`, `_aplicar`, `_persistir`, `_releaseLock`) en lugar de modificar `aplicarDocumentosEnLote` dentro de `MovementService.js`. Si el director técnico prefiere mover ese soporte dentro de `MovementService.js` en una iteración posterior, queda aislado en un único método de `ImportacionService.js`.
8. **Capturas UI añadidas en `logs/T-046/`:** se añadieron `descuadres-360.png` y `descuadres-1280.png` siguiendo la regla de `AGENTS.md` para tickets que tocan pantallas.

## Corrección 1

### Cambios realizados
1. **Acción `SE_QUEDAN` («Se quedan en cámara») en `BAJO_PEDIDO_SOBRANTE`:**
   - `src/DescuadreService.js`: `analizarDescuadresPuro_` incluye `SE_QUEDAN` en `acciones` de `BAJO_PEDIDO_SOBRANTE` y excluye las líneas con `estado_revision === 'REVISADA'` de `quedan` / `total_pendientes`; `confirmarPropuesta` soporta `accion === 'SE_QUEDAN'` sin crear ningún movimiento (`ids_movimientos: []`), marcando la línea en `CUADRE_LINEAS` con `estado_revision = 'REVISADA'`, `tipo_resolucion = 'SE_QUEDAN'` e `id_confirmacion`; `deshacerConfirmacion` revierte el estado a `PENDIENTE` sin crear movimientos.
   - `src/ui/descuadres.html`: añadido el botón secundario «Se quedan en cámara» (`data-desc-accion="SE_QUEDAN"`) junto a «Apuntar destrío» en las tarjetas `BAJO_PEDIDO_SOBRANTE`.
   - `test/t046_confeccion_descuadres.test.js`: añadida la prueba 10 (bajo pedido ficticio con 15 en stock y 15 contadas → `SE_QUEDAN` → stock 15, 0 movimientos nuevos, `total_pendientes === 0`, `REVISADA`/`SE_QUEDAN`; deshacer → vuelve a aparecer).
2. **Opción `umbralTramos` en prueba 9 (`test/t046_confeccion_descuadres.test.js`):**
   - Corregido `umbralTramo: 1` → `umbralTramos: 1` y verificado que en las 30 semillas el confirmar por trozos ejecuta efectivamente 2 tramos (`rTramo.tramos === 2`) con los mismos 2 albaranes nuevos (`rTramo.conteos.nuevos === 2`) y 0 duplicados al reimportar.
3. **Pruebas:** `node test/run_all.js` → **54 suites superadas, 521 pruebas superadas, 0 fallos** (salida actualizada en `logs/T-046/tests.txt`).

### `git status` (antes de commitear este informe)

```text
On branch ticket/T-046-confeccion-descuadres
Your branch is ahead of 'origin/ticket/T-046-confeccion-descuadres' by 1 commit.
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
9f23cc3 fix(T-046): accion SE_QUEDAN en bajo pedido sobrante y umbralTramos en pruebas
2f26b77 docs(T-046): añadir informe de entrega
4251e33 T-046: confeccion bajo pedido y revision de descuadres de la noche
```
