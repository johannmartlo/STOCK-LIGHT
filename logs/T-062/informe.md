# Informe — T-062: Motor autosuficiente

## Resumen

- **Ticket:** `docs/tickets/T-062-motor-autosuficiente.md` (subido a `main` en `82a55c9`, sin editar).
- **Rama:** `ticket/T-062-motor-autosuficiente` (creada desde `82a55c9`).
- **Implementación:**
  - Creado el motor puro `src/importacion/MotorConciliacion.js` (`resolverSalida_`, `saldarDeudas_`, `origenesDisponiblesEnEstado_`), sin dependencias de `SpreadsheetApp`/`PropertiesService` y con todas las funciones globales acabadas en `_`.
  - Eliminada la lógica duplicada de recetas en `src/importacion/ImportacionService.js` y `src/importacion/PendientesService.js`; ambos delegan toda salida en `MotorConciliacion.resolverSalida_` y ejecutan `saldarDeudas_` en el mismo lock y `_persistir`.
  - Cadena de descuento automática para `FIJO` y `PREGUNTAR` por prioridad + FIFO, redondeo a cajas enteras con sobrante en stock, cascada hasta 3 niveles sin ciclos, soporte de `*NO_CONTROLADO*` (validado en `validarRecetaPura_` de `src/Recetas.js`), y eliminación del aparcado por `STOCK_INSUFICIENTE` / `CONFIRMADO_PARCIAL` por stock (creando `AJUSTE + PENDIENTE_ORIGEN` y fila `DEUDA` en `CONFECCIONES_PENDIENTES`).
  - Saldo automático de deudas (`SALDO_DEUDA` por stock propio y `A_CONFECCION` por receta/cascada), `listarDeudas({ abiertas })` con `antiguedad_dias`, soporte de `DEUDA` en `resolverConfeccion` y `descartarConfeccion`, y nueva API `apiConciliar({ desde, hasta, simular })` en `src/Código.js` (`PERMISOS_API` = `ENCARGADO` en `src/Seguridad.js`, `ESCRITURA` en `docs/API_PUBLICA.md`).
  - Control de integridad de cajas en `ImportacionService` (`cajas_csv === suma(9 estados)` abortando antes de escribir si descuadra), nuevas columnas al final de `IMPORTACIONES` en `src/Repository.js` y suma por lote en `src/importacion/ImportacionLoteService.js`.
- **Pruebas:** `node test/run_all.js` → **70 suites, 698 pruebas superadas (684 existentes + 14 nuevas en `test/t062_motor_autosuficiente.test.js` con 30 semillas aleatorias), 0 fallos.** Salida completa en `logs/T-062/tests.txt` y verificación de aceptación en `logs/T-062/aceptacion.md`.

---

## Pruebas existentes que cambian (antes y después)

Ninguna prueba existente se ha debilitado ni eliminado (se mantienen las 684 pruebas previas). Solo se actualizaron las aserciones que comprobaban expresamente el comportamiento sustituido por T-062 (`STOCK_INSUFICIENTE`, `CONFIRMADO_PARCIAL` por falta de stock, o `PREGUNTAR`/`BAJO_PEDIDO` aplazando el descuento de origen):

1. **`test/t007_importacion_lote.test.js`**
   - **Prueba 4:** *Antes:* esperaba que una venta con 1 línea sin compra quedara `CONFIRMADO_PARCIAL` con 1 fila `PENDIENTES (STOCK_INSUFICIENTE)`. *Después:* comprueba que ambas líneas se aplican (`CONFIRMADO`, `cajas_con_deuda: 5`), 0 `PENDIENTES`, 1 `DEUDA` de 5 cajas y `AJUSTE +5 PENDIENTE_ORIGEN`.
   - **Prueba 10:** *Antes:* interceptaba `entorno.movService.aplicarDocumentosEnLote` para simular la interrupción en el tramo 2. *Después:* intercepta `servicio._aplicarLoteConConfeccion_` (la ruta unificada que aplica todos los lotes con `MotorConciliacion`).
2. **`test/t008_pendientes.test.js`**
   - **Pruebas 1, 2, 3 y 5:** *Antes:* esperaban que una venta sin stock quedara en `PENDIENTES (STOCK_INSUFICIENTE)` / `PENDIENTE_REVISION` y se aplicara al entrar stock/reproceso. *Después:* comprueban que la venta aplica inmediatamente (`CONFIRMADO`) creando `DEUDA`, y al llegar compra/reproceso/reintento la deuda pasa a `SALDADA` (`deudas_saldadas === 1` / `deudasSaldadas === 1`) con el mismo stock final, consumo FIFO exacto e idempotencia.
   - **Prueba 10:** *Antes:* esperaba que una fila `SEGUIMIENTO_DESCONOCIDO` pasada a `SEGUIDA` sin stock cambiara de motivo a `STOCK_INSUFICIENTE`. *Después:* comprueba que `reintentarPendientes` la aplica inmediatamente (`aplicados.SEGUIMIENTO_DESCONOCIDO === 1`, `estado === 'APLICADA'`) creando `DEUDA` de 20 cajas.
   - **Prueba 11:** *Antes:* creaba la fila `STOCK_INSUFICIENTE` importando una venta sin stock para probar el rechazo de `marcarPendienteResuelto`. *Después:* siembra directamente la fila histórica `STOCK_INSUFICIENTE` en `PENDIENTES` y mantiene intactas todas las aserciones de rechazo `SOLO_MODIFICADO_EN_ERP`.
3. **`test/t011_puesta_en_marcha.test.js`**
   - **Prueba 8:** *Antes:* esperaba que la venta previa sin stock quedara en `PENDIENTES (STOCK_INSUFICIENTE)` y que `StockInicialService.confirmar(..., {})` la aplicara. *Después:* comprueba que la venta crea `DEUDA` de 30, la carga de stock inicial con `{ anadir: true }` (porque ya existen los movimientos confirmados de la venta) la salda automáticamente (`deudasSaldadas === 1`, `estado === 'SALDADA'`) y deja stock final en `20`.
4. **`test/t026_deuda_menor.test.js`**
   - **Prueba 1:** *Antes:* esperaba que al pasar una línea desconocida a `SEGUIDA` sin stock quedara `PENDIENTE_REVISION` (`STOCK_INSUFICIENTE`) con `total_cajas === 15` y luego se aplicara sin duplicar `total_cajas`. *Después:* comprueba que se aplica inmediatamente (`CONFIRMADO`, `total_cajas === 15`, `DEUDA` de 15) y al entrar stock se salda la deuda (`deudasSaldadas === 1`) sin duplicar `total_cajas`.
   - **Prueba 3 (30 semillas):** *Antes:* en el paso intermedio esperaba `venta1.estado_proceso === 'PENDIENTE_REVISION'` y `venta2.estado_proceso === 'PENDIENTE_REVISION'`. *Después:* espera `'CONFIRMADO'` (se aplican con deuda que luego se salda al llegar la compra grande).
5. **`test/t027_correcciones.test.js`**
   - **Pruebas 4, 11 y 12:** *Antes:* `CorreccionService.aplicarVersion` llama a `pendientesService.reintentarPendientes()` al final y las ventas dependientes sin stock quedaban aparcadas en `PENDIENTES (STOCK_INSUFICIENTE)` / `PENDIENTE_REVISION` o `CONFIRMADO_PARCIAL`. *Después:* `reintentarPendientes()` aplica las ventas mediante `MotorConciliacion` dejando `CONFIRMADO`, `0` `PENDIENTES` y la `DEUDA` exacta por el déficit (y en la prueba 11 se comprueba además que al entrar las 2 cajas de `TOMATE C`, `reintentarPendientes` salda la deuda y mantiene el mismo stock final `16`).
6. **`test/t028_importar_pendientes.test.js`**
   - **Prueba 10:** *Antes:* usaba `impSvc.previsualizar(ventasTxt)` esperando `conteos.stockInsuficiente === 2` para probar el renderizado HTML de `SLApp.construirHtmlPrevisualizacionImportacion`. *Después:* comprueba `prevVentas.cajas_con_deuda === 18` y construye una previsualización sintética con `stockInsuficiente: 2` para seguir verificando íntegramente el renderizado UI (fuera de alcance en T-062).
7. **`test/t035_recepciones_columna.test.js`**
   - **Prueba 3:** *Antes:* comprobaba `pendientesSalida.length > 0` tras importar una venta sin stock antes de verificar que desaparece `SIN_PAREJA_EN_VENTAS`. *Después:* comprueba que la venta genera `SALIDA` + `DEUDA` (y sigue quitando `SIN_PAREJA_EN_VENTAS`).
8. **`test/t046_confeccion_descuadres.test.js`**
   - **Prueba 1:** *Antes:* `BAJO_PEDIDO` sin stock de granel creaba `CONFECCION +100` de la nada. *Después:* verifica ambos casos: sin granel crea `PENDIENTE_ORIGEN +100` + `DEUDA 100` (`stock = 0`, 0 `PENDIENTES`), y con 100 granel descuenta granel (`A_CONFECCION -100`) + `CONFECCION +100` + vista previa `'Confeccionado para pedidos:'`.
   - **Prueba 2:** *Antes:* con 10 en stock y 0 granel confeccionaba 15 de la nada. *Después:* consume 10 FIFO propios y cubre 15 con `PENDIENTE_ORIGEN +15` + `DEUDA 15`.
   - **Prueba 3:** *Antes:* sin configurar bajo pedido quedaba en `PENDIENTES (STOCK_INSUFICIENTE)` y al configurarlo creaba `CONFECCION +25`. *Después:* aplica con `DEUDA 25`; al entrar 30 granel y configurar bajo pedido, `reintentarPendientes` salda la deuda (`deudasSaldadas === 1`, stock granel = 5).
   - **Prueba 4:** *Antes:* sin granel creaba `CONFECCION +100` y T-027 lo sustituía por `CONFECCION +80`. *Después:* siembra 100 de granel para que la importación cree `CONFECCION +100`, manteniendo intacta toda la comprobación de no duplicación y reemplazo T-027 por un único `CONFECCION +80`.
   - **Pruebas 5, 6 y 8:** *Antes:* importaban ventas `BAJO_PEDIDO` que no descontaban granel para generar descuadres nocturnos en `DescuadreService`. *Después:* usan el helper `registrarConfeccionSinOrigenFicticia` (ajuste `CONFECCION` + `SALIDA` sin `A_CONFECCION`) para seguir probando el 100% de `DescuadreService`, `ParteService`, paso 6 de `CierreService`, `Deshacer`, seguridad y UI.
   - **Prueba 9 (30 semillas):** *Antes:* pasaba `deberia: totalGranel` al cuadre nocturno. *Después:* pasa `deberia: stockGranelActual` y `deberia: stockSaborActual` (el stock real tras el descuento automático T-062), manteniendo intactas todas las 30 semillas, la importación por trozos y las 4 invariantes.
9. **`test/t048_importar_lote.test.js`**
   - **Prueba 7:** *Antes:* configuraba `BAJO_PEDIDO` sin orígenes ni stock y esperaba `confeccionadoTexto` con `/Confeccionado para pedidos/`. *Después:* añade origen y stock de origen para que confeccione realmente y siga verificando `confeccionadoTexto` y `fechaEntregaTexto`.
10. **`test/t054_funcionamiento.test.js`**
    - **Prueba 7:** *Antes:* 4 líneas (1 sin stock) dejaban `CONFIRMADO_PARCIAL` + 1 `PENDIENTES (STOCK_INSUFICIENTE)`. *Después:* aplica las 4 líneas (`CONFIRMADO`), crea `DEUDA` de 8 en la línea 4, reimportar es `YA_IMPORTADO`, y tras el reproceso `reintentarPendientes` salda la deuda (`deudasSaldadas === 1`) dejando stock final `2`.
11. **`test/t055_recetas.test.js`**
    - **Prueba 3:** *Antes:* origen insuficiente creaba 1 fila `PENDIENTE` de 30 en `listarConfeccionesPendientes`. *Después:* crea 1 `DEUDA` de 30 en `listarDeudas({ abiertas: true })` y `0` filas en `listarConfeccionesPendientes`.
    - **Prueba 4:** *Antes:* `PREGUNTAR` creaba fila `PENDIENTE` sin descontar orígenes. *Después:* comprueba el descuento automático por prioridad (`30 G + 26 GG`, `0 PENDIENTE`) y mantiene todas las pruebas de `apiResolverConfeccion` (rechazo `STOCK_INSUFICIENTE`, corrección, idempotencia) y `apiDescartarConfeccion` (nota obligatoria) sobre filas `DEUDA`.
    - **Prueba 5:** *Antes:* `BAJO_PEDIDO` sin receta con 100 granel creaba fila `PENDIENTE`. *Después:* descuenta automáticamente 25 granel (queda en 75) y verifica que un exceso (90 con 75 disponibles) crea `DEUDA` de 15 sin crear nunca de la nada.
    - **Pruebas 7 y 8:** *Antes:* dependían de que `PREGUNTAR` con stock creara fila `PENDIENTE` y `CONFECCION` sin `A_CONFECCION`. *Después:* siembran la fila histórica `PENDIENTE` (y `CONFECCION` sin `A_CONFECCION` en prueba 8) para seguir verificando el bloqueo del paso 3 de `CierreService` y la resolución de `DescuadreService`.
12. **`test/t061_limpieza.test.js`**
    - **Prueba 1:** *Antes:* esperaba 2 filas en `PENDIENTES` tras importar 2 líneas sin stock. *Después:* comprueba `0` `PENDIENTES` y `2` `DEUDA` (`LINEA:1` y `LINEA:2`), manteniendo intacta la comprobación de que `reintentarPendientes` genera los 2 `A_CONFECCION` con `;LINEA:1;` y `;LINEA:2;` y `DescuadreService` no los duplica.

---

## Salida de `git status` y `git log --oneline -5`

*(Capturada tras el commit principal `8568893` antes de añadir este `logs/T-062/informe.md`.)*

```text
On branch ticket/T-062-motor-autosuficiente
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md
	logs/T-054b/fusion.md
	logs/T-056a/fusion.md
	logs/T-056b/fusion.md
	logs/T-056c/fusion.md
	logs/T-060/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```

```text
8568893 T-062: motor autosuficiente de conciliación, deudas e integridad
82a55c9 T-062: ticket motor autosuficiente
90c69a0 fix(T-061): búsqueda general por prefijo
c2a0a3a T-061: registrar pruebas y aceptación
5035fa1 T-061: probar simulación de reparación
```

---

## Dudas

Lista completa de archivos tocados fuera de «Archivos previstos» y decisiones/interpretaciones no detalladas literalmente en el ticket:

1. **Archivo fuera de «Archivos previstos»: `src/Seguridad.js` (+1 línea).**
   - Motivo: la Regla 6 exige añadir `apiConciliar` a `PERMISOS_API` como escritura para `ADMIN` y `ENCARGADO` (`apiConciliar: 'ENCARGADO'`), y `PERMISOS_API` vive en `src/Seguridad.js`.
2. **Fabricación exacta con `*NO_CONTROLADO*` cuando `rendimiento > 1`:**
   - Al no haber cajas de origen que consumir (y por tanto no existir necesidad de abrir una caja entera extra de origen), una receta con origen `*NO_CONTROLADO*` fabrica exactamente `faltan` cajas (`AJUSTE +faltan CONFECCION`) sin dejar sobrante artificial en stock del destino. Si se prefiriera redondear `faltan` a múltiplos de `rendimiento` incluso sin consumo de origen, habría que indicarlo.
3. **Sobrante por redondeo al saldar deudas (`saldarDeudas_`):**
   - Cuando una deuda de `faltan` cajas se salda consumiendo origen con `rendimiento > 1` y `fabricadas > faltan` (p. ej. deuda de 53 con rendimiento 2 → consume 27 de origen y fabrica 54), `saldarDeudas_` añade `AJUSTE +(fabricadas - faltan) CONFECCION` al stock del destino. Esto garantiza que importar ventas antes que entradas dé exactamente el mismo stock final que importar entradas antes que ventas y conserva el invariante de balance de stock.
4. **Contabilización de documentos `MODIFICADO_EN_ERP` en integridad (Regla 5):**
   - Las líneas `OK`/`PENDIENTE` de un documento ya existente marcado como `MODIFICADO_EN_ERP` se suman en `cajas_ya_importadas` para que el invariante `cajas_csv === suma(9 estados)` se cumpla también cuando se reimporta un CSV con albaranes modificados.
5. **Fecha de receta al saldar deudas sin `id_receta`:**
   - Si una deuda se creó sin receta (`id_receta === ''`) y la receta se da de alta en una fecha posterior, `saldarDeudas_` busca primero la receta vigente en `deuda.fecha` y, si no existe, hace fallback a la fecha de la operación de conciliación/importación (`fechaRecetaFallback`).
6. **Nombre de campo `simulado` en el resultado de `apiConciliar`:**
   - `RecetasService.conciliarDeudas` / `apiConciliar` recibe el parámetro `simular` (por defecto `true`) y devuelve `{ success: true, simulado, desde, hasta, deudas_abiertas_antes, cajas_abiertas_antes, deudas_abiertas_despues, cajas_abiertas_despues, deudas_saldadas, movimientos_creados, ids_movimientos, deudas_abiertas }`.
7. **Pruebas heredadas de módulos fuera de alcance (`DescuadreService`, `CierreService`, UI de previsualización, `StockInicialService`):**
   - En `t028` prueba 10 se usa una previsualización sintética para seguir probando el renderizado HTML de `stockInsuficiente` (UI fuera de alcance).
   - En `t046` pruebas 5, 6 y 8 y `t055` pruebas 7 y 8 se siembran directamente las filas históricas `CONFECCION` sin `A_CONFECCION` / `PENDIENTE` para seguir cubriendo `DescuadreService` y el paso 3 de `CierreService` sin tocarlos.
   - En `t011` prueba 8 se pasa `{ anadir: true }` al cargar el stock inicial tras la venta con deuda porque `MOVIMIENTOS` ya contiene los movimientos confirmados de dicha venta.
8. **Archivos sin seguimiento previos en la carpeta local:**
   - En el árbol de trabajo ya existían sin seguimiento `logs/T-008/fusion.md`, `logs/T-009/fusion.md`, `logs/T-024/fusion.md`, `logs/T-054b/fusion.md`, `logs/T-056a/fusion.md`, `logs/T-056b/fusion.md`, `logs/T-056c/fusion.md` y `logs/T-060/fusion.md`; no se han tocado ni incluido en el commit.

---

## Corrección 1 — Anexo 1 (rendimiento por origen y origen sin envase)

- **Anexo subido a `main` y rebase:**
  - `docs/tickets/T-062-motor-autosuficiente.md` actualizado en `main` con «Anexo 1 (03/12, 13:20)» en commit `fe342d4` (`T-062: anexo 1`) y publicado en `origin/main`.
  - Rama `ticket/T-062-motor-autosuficiente` rebasada limpiamente sobre `main` (`fe342d4`).
- **Cambios realizados:**
  - `src/Recetas.js`:
    - `_parsearOrigenesReceta_` conserva el campo opcional `rendimiento` (> 0) en cada origen sin añadirlo si no venía en recetas antiguas.
    - `validarRecetaPura_` valida `origen.rendimiento` (> 0 si se informa), deja de exigir `envase` en orígenes para modos `FIJO` y `PREGUNTAR` (manteniéndolo obligatorio en `EQUIVALENTE`), y permite dos orígenes con el mismo artículo cuando uno lleva `envase` y el otro no (`claveOrig = articulo|envase`).
  - `src/importacion/MotorConciliacion.js`:
    - Añadido `_consumirUnOrigenConCascadaMotor_` para centralizar el consumo de un origen: si `envase` viene vacío, recorre las capas activas de todos los envases del artículo ordenadas por `fecha_capa` más antigua (FIFO real entre envases, agrupando tramos contiguos del mismo envase).
    - Añadido `_consumirOrigenesPorRendimientoMotor_` cuando algún origen define `rendimiento`: calcula origen a origen `consumidas = ceil(faltan / rendimiento_origen)` y `fabricadas = floor(consumidas * rendimiento_origen)`, reduciendo `faltan` tras cada origen, con protección de no desperdicio cuando `rendimiento_origen < 1`, dejando las cajas sobrantes en stock del destino tanto en ventas como en `saldarDeudas_`.
    - Cuando ningún origen define `rendimiento` (recetas antiguas), se mantiene intacta la ruta agrupada `_consumirOrigenesConCascadaMotor_` para garantizar compatibilidad exacta.
- **Pruebas nuevas en `test/t062_motor_autosuficiente.test.js`:**
  - **Prueba 15:** receta con dos orígenes de rendimiento distinto (`1` y `0,78`) + validación de `origen.rendimiento`, verificación de sobrante en stock del destino (`1` y `2`), y verificación en `saldarDeudas_`.
  - **Prueba 16:** origen sin envase con stock en dos envases y fechas intercaladas (`01/12` cartón, `02/12` madera, `03/12` cartón) → consume primero la partida más antigua sea del envase que sea; validación en `validarRecetaPura_` (`FIJO`/`PREGUNTAR` sin envase, `EQUIVALENTE` exige envase, mismo artículo con y sin envase válidos).
  - **Prueba 17:** receta antigua sin `rendimiento` por origen (`rendimiento: 1,2` compartido en dos orígenes) se comporta exactamente igual que antes.
  - **Prueba 14 (30 semillas):** ampliada con una receta de dos rendimientos distintos (`1` y `0,78`) y una receta con origen sin envase alimentado desde dos envases distintos (`CAJA M1` y `CAJA M2`), pasando las 6 invariantes en las 30 semillas (todo de una vez, lote troceado/barajado y ventas antes que recepciones).
- **Resultado global:** `node test/run_all.js` → **70 suites, 701 pruebas superadas, 0 fallos** (`logs/T-062/tests.txt` actualizado).

