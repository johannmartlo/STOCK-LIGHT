# Informe T-084 — Aplicar la versión de un albarán sin duplicar la confección

## Resumen
1. Se ha actualizado `src/CorreccionService.js` para que al aplicar o previsualizar una versión de `SALIDA` (o una `SALIDA` dependiente en la cascada de una `ENTRADA`) se anulen antes sus `SALIDA`, `A_CONFECCION` (−), `CONFECCION` (+) y `PENDIENTE_ORIGEN` (+), marcando sus filas `DEUDA` como `ANULADA` con nota «Versión nueva del albarán».
2. Si alguna deuda de la venta ya estaba saldada total o parcialmente (`SALDO_DEUDA` / `SALDADA` / `RESUELTA`), tanto `previsualizarVersion` como `aplicarVersion` rechazan con `NO_POSIBLE` y el mensaje exigido por A6 sin tocar ninguna hoja.
3. La versión nueva y las ventas dependientes en cascada de `ENTRADA` se rehacen con `MotorConciliacion.resolverSalida_` dentro del mismo lock y `_persistir` (eliminando el camino T-046 bajo pedido y los pendientes por `STOCK_INSUFICIENTE`), devolviendo el resumen `confeccion` y el mensaje honesto «La versión nueva no cambia el stock» cuando no cambian líneas seguidas.
4. En la rama `ENTRADA`, los `A_CONFECCION` asociados a ventas se deshacen y rehacen una sola vez junto con su documento de venta sobre las capas nuevas (y los `A_CONFECCION` independientes se deshacen y rehacen una sola vez).
5. Se ha añadido `test/t084_version_sin_duplicar.test.js` (7 pruebas + 4 invariantes), superando `node test/run_all.js` (83 suites, 799 pruebas, 0 fallos) y `node test/run_all_fechas.js` (+1d, +7d y +30d, 0 fallos).

## Pruebas

### `node test/run_all.js`
Salida completa en [tests.txt](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/logs/T-084/tests.txt):
```text
================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  83
 Suites superadas:   83
 Suites fallidas:    0
 Pruebas superadas:  799
 Tiempo total:       63.65s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)
```

### `node test/run_all_fechas.js`
Salida completa en [tests_fechas.txt](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/logs/T-084/tests_fechas.txt):
```text
================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  83
 Suites superadas:   83
 Suites fallidas:    0
 Pruebas superadas:  799
 Tiempo total:       66.82s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)


================================================================
 RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)
================================================================
```

## Estado Git

### `git status`
```text
On branch ticket/T-084-version-sin-duplicar
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   logs/T-077/informe.md
	modified:   logs/T-079/informe.md

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	docs/tickets/T-069-ref-hero-movil.png
	docs/tickets/T-069-ref-hero-ordenador.png
	docs/tickets/T-069-ref-variedades-ordenador.png
	docs/tickets/T-081-errores-de-origen.md
	docs/tickets/T-082-reprocesos-faciles.md
	docs/tickets/T-083-entradas-confeccionadas-aqui.md
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md
	logs/T-054b/fusion.md
	logs/T-056a/fusion.md
	logs/T-056b/fusion.md
	logs/T-056c/fusion.md
	logs/T-060/fusion.md
	logs/T-062/fusion.md
	logs/T-063/fusion.md
	logs/T-065/fusion.md
	logs/T-066/fusion.md
	logs/T-067/despliegue.md
	logs/T-067/fusion.md
	logs/T-068/despliegue.md
	logs/T-068/fusion.md
	logs/T-069/despliegue.md
	logs/T-069/fusion.md
	logs/T-073/fusion.md
	logs/T-074/despliegue.md
	logs/T-074/fusion.md
	logs/T-075/despliegue.md
	logs/T-084/
```
*(Los archivos modificados en `logs/T-077/`, `logs/T-079/` y los sin seguimiento previos en `docs/tickets/` y `logs/` ya estaban en la copia de trabajo antes de iniciar T-084 y no se añaden al commit).*

### `git log --oneline -8`
```text
2583fa3 T-084: version de albaran sin duplicar confeccion
53d4747 T-084: ticket
a822a4c T-079: correccion 1 salidas por consumo en A7_ENTRA_SIN_SALIR
9070d86 T-079: informe
8822fd9 T-079: avisos de articulos nuevos
c7a2dc4 T-079: ticket
8eb13f6 T-078: informe
f6032c0 T-078: origen por disponibilidad
```

## Dudas
1. **Pruebas modificadas en `test/t027_correcciones.test.js` (archivo previsto):** en las pruebas 4, 11 y 12 se actualizó la expectativa de `ventas_a_pendientes.length` a `0` (y se añadió la comprobación de `preview.confeccion.totales.deuda_rehecha`: `60`, `2` y `20` respectivamente), porque T-084 aplica las ventas con `MotorConciliacion.resolverSalida_` directamente en la cascada y elimina el envío a `PENDIENTES` por `STOCK_INSUFICIENTE`. Se conservan intactas todas las aserciones de stock, deudas y consistencia.
2. **Prueba modificada en `test/t031_exclusiones.test.js` (fuera de «Archivos previstos», consultada y aprobada por el usuario):** en la prueba 9 (`30 semillas con versiones`), las semillas con `semilla % 3 !== 0` importaban las ventas antes que las compras (generando `DEUDA` que luego se saldaba con `SALDO_DEUDA`) y después aplicaban una versión nueva sobre esas mismas ventas. Según A6 de T-084, esas ventas deben bloquearse con `NO_POSIBLE`; se adaptó la prueba 9 para comprobar explícitamente ese rechazo (con el mensaje de A6) cuando la venta tuvo deuda `SALDADA`, manteniendo el flujo normal de aplicación para las demás semillas y la invariante de ecuación final en las 30 semillas.
3. **Estructura del resumen `confeccion` y mensajes de aviso (`src/CorreccionService.js`):** el nuevo campo `confeccion` se expone como `{ anulado, rehecho, por_articulo, totales }` tanto en `previsualizarVersion` como en `aplicarVersion`. Además, cuando `lineasNuevasOk.length === 0` se conserva el aviso `'La versión nueva no mueve stock'` (exigido por `t031` pruebas 5, 7 y 8), y cuando `lineasNuevasOk.length > 0` pero no cambia ninguna línea seguida (`!_cambianLineasSeguidas_`) se devuelve `'La versión nueva no cambia el stock'` junto con `sin_cambios_stock: true`.
4. **Reconstrucción de líneas en cascada de `ENTRADA` (`src/CorreccionService.js`):** cuando una venta dependiente en la cascada usó envase equivalente (`observaciones` con `FACTURADO_COMO:...`), `_reconstruirLineasDeMovsSalida_` recombina los tramos partidos antes de llamar a `resolverSalida_`; y si la venta se registró sin fila previa en `DOCUMENTOS`, se construye un descriptor con su `id_documento_ref` y `documento_ref` para validar deudas saldadas y rehacer la venta con el motor.
5. **Inyección de `RecetasService` (`src/CorreccionService.js`):** `CorreccionService` instancia `RecetasService` por defecto (si no se le pasa `options.recetasService`) y lo reenvía a `_resolverPendientesService_()`. En `_deudaSaldadaParaDoc_` también se bloquea si la deuda consta como `SALDADA`/`RESUELTA` o con movimientos activos en `ids_movimientos`, además de buscar `AJUSTE` `SALDO_DEUDA` activo en `MOVIMIENTOS`.
