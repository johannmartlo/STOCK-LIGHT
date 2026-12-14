# T-084 — Aplicar la versión de un albarán sin duplicar la confección

**Estado:** redactado el 14/12/2026. Se lanza **ya**, antes que T-083.
**Rama:** `ticket/T-084-version-sin-duplicar` desde `main` = `a822a4c`.
**Sensible:** **sí.** Toca el motor de stock (cascada de versiones, confección y deudas). Verificación completa con invariantes.

## Por qué

El 14/12 se aplicó en DEV la versión completa del albarán **AVT27/1162** (Eroski, 15/12). La versión nueva solo añadía dos líneas de cherry, que la app no sigue, así que el stock **no debía moverse**. Sin embargo:

- **Pepino caja campo −20, Rama granel −128 y Moresco GG −17 se descontaron dos veces.**
- Causa: la cascada anuló la SALIDA y la CONFECCION (+) de la versión vieja, pero **no anuló el consumo del origen (`AJUSTE` con `motivo_ajuste = 'A_CONFECCION'`, signo −1)**. Las líneas fueron a pendientes por `STOCK_INSUFICIENTE`. Al reintentarlas, `MotorConciliacion.resolverSalida_` volvió a consumir el origen.
- Tampoco se revisaron el `PENDIENTE_ORIGEN` (+79 Moresco M) ni la fila `DEUDA` de la versión vieja.
- En los albaranes 1111 y 1151, ese mismo día, la cascada rehízo la línea por el camino de T-046: creó la CONFECCION (+) sin consumir origen y reaprovechó el consumo viejo. Cuadró **por casualidad**. Si la versión nueva hubiera cambiado las cajas de esa línea, el stock habría quedado mal.
- Se corrigió a mano en DEV, anulando los tres consumos duplicados.

Además, la recepción **RNT27/36** (Moresco, corrección de calibre en Hispatec: GG 140 → 280 y G 411 → 271) está parada porque su cascada rehace ventas de Moresco con receta y puede tener el mismo problema.

> «estamos teniendo mucha fricción … todos los días falla algo» (responsable, 14/12).

## Lo que ya existe (no lo rehagas)

- `src/CorreccionService.js`
  - `aplicarVersion` ~l.1261: un lock y un `_persistir`.
  - `previsualizarVersion` ~l.1237.
  - `_ejecutarCascada_` ~l.696.
    - Rama SALIDA ~l.733-830: anula los movimientos viejos.
    - T-046 anula las CONFECCION (+) con `_confeccionesActivasDoc_` ~l.545 y rehace la confección «bajo pedido» con `_esBajoPedido_` ~l.529 y `_crearConfeccionVersion_` ~l.559.
    - Si falta stock, manda las líneas a pendientes ~l.795.
    - Rama ENTRADA ~l.840: dependientes SALIDA, REPROCESO y AJUSTE.
  - `_crearAnulacion_` y `_cajasEfectivas_`: anulan devolviendo las cajas a sus capas.
- `src/importacion/MotorConciliacion.js`
  - `resolverSalida_` ~l.1134: es **el motor de la importación**. Aplica siempre la venta: stock directo → receta (A_CONFECCION en el origen ~l.870, CONFECCION en el destino) → `PENDIENTE_ORIGEN` + fila `DEUDA` ~l.1228-1260 por lo que falte.
  - `saldarDeudas_` ~l.1453: `SALDO_DEUDA`.
- `src/importacion/PendientesService.js`: `reintentarPendientes` ~l.243 usa `resolverSalida_`.
- `src/Recetas.js`: `resolverConfeccion` ~l.695 (también crea A_CONFECCION ~l.809).
- Pruebas relacionadas: `test/t027_correcciones.test.js`, `t046_confeccion_descuadres.test.js`, `t062_motor_autosuficiente.test.js`, `t078_reparto_disponibilidad.test.js`. Usar `test/helpers/mockSheets.js`.

## Qué hay que hacer

### A. Anular **todo** lo que generó la versión vieja de una SALIDA

Al aplicar la versión de un documento de SALIDA, antes de aplicar la nueva se anulan, para ese `id_documento`, todos los movimientos activos que generó la venta:

1. Las `SALIDA` (ya se hace).
2. Los `AJUSTE` `CONFECCION` (+) (ya se hace, T-046).
3. **Nuevo:** los `AJUSTE` `A_CONFECCION` (−) cuyo `id_documento_ref` es el documento. Se anulan devolviendo las cajas **a las mismas capas** de las que salieron (`CONSUMOS_FIFO`).
4. **Nuevo:** los `AJUSTE` `PENDIENTE_ORIGEN` (+) del documento. Se anulan.
5. **Nuevo:** las filas `DEUDA` de `CONFECCIONES_PENDIENTES` con `documento_ref` = `serie/numero` del documento pasan a estado `ANULADA`, con la nota «Versión nueva del albarán» y `resuelta_por` / `resuelta_en`.
6. **Deuda ya saldada:** si alguna deuda de la versión vieja ya está saldada, total o parcialmente, con un `SALDO_DEUDA`, **no se aplica nada**. La respuesta es `NO_POSIBLE` con el mensaje «Esta venta ya se cubrió con una entrada posterior: revísala a mano antes de aplicar la versión». La vista previa lo dice igual.

### B. Rehacer la versión nueva con el mismo motor que la importación

7. Cada línea seguida de la versión nueva se aplica con `resolverSalida_` (en memoria, dentro del mismo lock y del mismo `_persistir`), igual que al importar: stock directo, receta, deuda.
   - Se elimina el camino T-046 «bajo pedido» dentro de la cascada.
   - **Ninguna línea de una versión vuelve a ir a pendientes por `STOCK_INSUFICIENTE`.** Lo que falte queda como deuda, como al importar.
8. Las líneas no seguidas (`NO_SEGUIDA`, por ejemplo cherry) no generan movimientos.
9. El resultado devuelve, como ahora, `lineas_cambian`, `efecto_variedades` y `partidas_cambian`, más un resumen nuevo `confeccion` con lo anulado y lo rehecho por artículo, para enseñarlo en la vista previa.

### C. Entradas: la cascada no duplica la confección

10. Al aplicar la versión de una ENTRADA (rama ENTRADA ~l.840), los dependientes `AJUSTE` `A_CONFECCION` que consumían capas de la entrada vieja se deshacen y se rehacen **una sola vez** sobre las capas nuevas.
11. Si una venta dependiente se rehace con receta, se aplica lo de A y B a esa venta.
12. Caso de prueba obligatorio: una recepción de Moresco con G y GG que cambia 140 cajas de G a GG, con ventas posteriores que confeccionaron Moresco M desde G y GG. Después de aplicar la versión, el total de cajas de Moresco no cambia y no hay consumos duplicados.

### D. Vista previa honesta

13. `previsualizarVersion` usa exactamente el mismo plan que `aplicarVersion` (ya es así: `_ejecutarCascada_` con `PREVISUALIZACION`) e incluye el resumen `confeccion`. Si la versión nueva no cambia ninguna línea seguida, el texto es: «La versión nueva no cambia el stock».

## Aceptación

Pruebas nuevas en `test/t084_version_sin_duplicar.test.js`:

1. **Caso 1162:** una venta con tres líneas que se confeccionan (Pepino EPS 154 desde caja campo 2, Rama 500 desde granel, Moresco M por disponibilidad con deuda parcial). Una versión nueva añade una línea no seguida.
   - Después de aplicarla, el stock de **todos** los artículos es idéntico al de antes.
   - Las cajas en deuda son idénticas.
   - No hay ninguna fila nueva en pendientes.
2. **Versión que cambia cajas:** la línea de Rama pasa de 96 a 80. El granel consumido baja exactamente en la diferencia según la receta, y el resto no cambia.
3. **Versión que quita una línea con deuda:** la fila `DEUDA` pasa a `ANULADA` y el `PENDIENTE_ORIGEN` queda anulado.
4. **Deuda ya saldada:** `NO_POSIBLE` con el mensaje de A6, y nada cambia en las hojas.
5. **Entrada con cambio de calibre** (C12).
6. **Idempotencia:** aplicar la misma versión dos veces no cambia nada la segunda vez.
7. **Vista previa = aplicación:** el resumen de la vista previa coincide con lo aplicado.

**Invariantes, en todas las pruebas:**
- `movService.comprobarConsistencia().consistente === true` después de cada operación.
- La suma de CONSUMOS_FIFO por capa es igual a `cajas_consumidas`.
- Ninguna `A_CONFECCION` activa sin su CONFECCION activa del mismo documento y línea, y al revés.
- Una operación rechazada no cambia nada.

**Seguridad:** ninguna `api*` nueva. Si se añade alguna, sin sesión debe lanzar «Acceso no autorizado».

**General:**
- Ninguna prueba existente se debilita. Si alguna de `t027` o `t046` esperaba el comportamiento viejo («la venta va a pendientes» o «confección bajo pedido en la cascada»), se cambia **y se explica en Dudas**.
- `node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos.

## Archivos previstos

- `src/CorreccionService.js`
- `src/importacion/MotorConciliacion.js` (solo si hace falta exponer algo; nada de cambios de comportamiento en la importación)
- `test/t084_version_sin_duplicar.test.js`
- `test/t027_correcciones.test.js` y `test/t046_confeccion_descuadres.test.js` (solo si alguna expectativa cambia, explicándolo en Dudas)
- `docs/tickets/T-084-version-albaran-sin-duplicar-confeccion.md`: ya está en la carpeta; añádelo a la rama en el primer commit.

## Entrega

`logs/T-084/informe.md` con:
- un resumen de 5 líneas;
- la salida de las pruebas;
- `git status` y `git log --oneline -8`;
- **«Dudas»:** todo cambio no pedido o fuera de «Archivos previstos», y toda prueba existente que haya cambiado.

Commit y push de la rama. **No fusionar ni desplegar.**
