# Aceptación — T-055 (Recetas de confección y catálogo abierto)

Verificación punto por punto de la sección «Aceptación» de `docs/tickets/T-055-recetas-catalogo-abierto.md`, ejecutada con `node test/run_all.js` (63 suites, 620 pruebas, 0 fallos — salida completa en `logs/T-055/tests.txt`).

1. **Receta `FIJO` con rendimiento 1,2:** Comprobado en `test/t055_recetas.test.js` (prueba 1). Venta de 156 cajas de destino sin stock con 200 de origen en 2 partidas FIFO (80 + 120): genera `AJUSTE -1 A_CONFECCION` de 130 cajas consumiendo FIFO (la primera partida queda a 0 y la segunda a 70), `AJUSTE +1 CONFECCION` de 156, venta de 156, stock origen = 70, stock destino = 0, vista previa con texto «156 … ← 130 … (receta, rendimiento 1,2)» y `comprobarConsistencia().consistente === true`.
2. **Dos orígenes por prioridad:** Comprobado en `test/t055_recetas.test.js` (prueba 2). Con origen prioridad 1 = 50 y prioridad 2 = 60, venta de 80 consume exactamente 50 + 30 en orden de prioridad.
3. **Origen insuficiente:** Comprobado en `test/t055_recetas.test.js` (prueba 3). Con 20 disponibles y 50 necesarios (rendimiento 1), consume 20 y registra una confección pendiente en `CONFECCIONES_PENDIENTES` por 30 cajas con propuesta vacía «sin stock en los orígenes».
4. **`PREGUNTAR`:** Comprobado en `test/t055_recetas.test.js` (prueba 4).
   - Genera pendiente cuya propuesta `apiListarConfeccionesPendientes` ordena por prioridad y FIFO (`G 30 · GG 26`).
   - `apiResolverConfeccion` descuenta los orígenes con `AJUSTE -1 A_CONFECCION`, marca `RESUELTA` con `ids_movimientos` y es idempotente al llamarse dos veces.
   - Con cifras corregidas (`20 + 36`), descuenta esas cantidades exactas.
   - Con un origen sin stock suficiente (`50 > 30`), devuelve `STOCK_INSUFICIENTE` sin alterar stock, movimientos ni estado pendiente.
   - `apiDescartarConfeccion` exige nota obligatoria y descarta sin crear movimientos.
5. **Compatibilidad `BAJO_PEDIDO`:** Comprobado en `test/t055_recetas.test.js` (prueba 5). Un artículo con `CONFECCION = BAJO_PEDIDO` sin receta propia se comporta como `PREGUNTAR`, generando confección pendiente y propuesta FIFO sin crear nunca en silencio.
6. **`EQUIVALENTE`:** Comprobado en `test/t055_recetas.test.js` (prueba 6). Con 0 en la caja facturada y 108 en la equivalente, una venta de 8 consume 8 de la equivalente con `observaciones = FACTURADO_COMO:<envase>` y 0 ajustes `CONFECCION`. Con 5 en la facturada, consume 5 + 3.
7. **Cierre paso 3:** Comprobado en `test/t055_recetas.test.js` (prueba 7). Con una confección pendiente del día, el paso 3 devuelve `estado: 'PENDIENTE'` con `confecciones_pendientes` y rechaza `marcarPaso(..., 'cambios', 'HECHO')`. Al resolverla o descartarla y marcar, pasa a `HECHO`.
8. **Cuadre y descuadres:** Comprobado en `test/t055_recetas.test.js` (prueba 8). Un destino ya cubierto por `A_CONFECCION` de receta `FIJO` no se re-propone ni genera aviso en `DescuadreService.analizar`. Confirmar una propuesta `A_CONFECCION` desde descuadres marca como `RESUELTA` la confección pendiente de ese destino y día.
9. **Invariantes (20 semillas aleatorias):** Comprobado en `test/t055_recetas.test.js` (prueba 9) combinando `FIJO`, `PREGUNTAR` y `EQUIVALENTE`: `comprobarConsistencia().consistente === true`, `SUM(CONSUMOS_FIFO)` por capa === `cajas_consumidas`, balance `stock total === entradas - ventas + destino creado - origen consumido`, y reimportación del mismo CSV sin duplicar movimientos ni pendientes.
10. **Catálogo abierto:** Comprobado en `test/t055_recetas.test.js` (prueba 10). Un CSV con artículo y envase inventados (`HORTALIZA FICTICIA ZETA G`, `CAJA FICTICIA ZETA`) cae en Pendientes (`SEGUIMIENTO_DESCONOCIDO`); tras el alta guiada (familia nueva, tipo nuevo y color V3 sin ámbar ni rojo), **Inicio**, **Ficha** y **Parte** lo muestran con su tipo y color exactos; verificado que el nombre inventado no aparece en ningún archivo de `src/`.
11. **Calibres D2:** Comprobado en `test/t055_recetas.test.js` (prueba 11) y `test/commercial_group_resolver.test.js` (23/23). Reconoce `650G`, `GGGG`, `GG/GGG`, `MM`, `UNID`, `S/C`; la categoría sale solo de `EXTRA`, `II` o `I` sueltas sin reglas por nombre de producto.
12. **Arreglos F (T-054):** Comprobado en `test/t055_recetas.test.js` (prueba 12) y `test/t054_funcionamiento.test.js` (12/12).
    - `apiCorregirFechaPartida` y `apiCambiarDiaCarga` usan `Repository.actualizarCampo_` (0 llamadas a `replaceTable`).
    - Un `dia_carga` cambiado se refleja en **Inicio**, **Ficha** y **Movimientos**.
    - Un albarán parcial sale una sola vez en la vista previa (`construirHtmlPrevisualizacionImportacion`), en «Albaranes a medias».
    - Plurales del cierre: «1 albarán del dd/mm importado el …» y «2 albaranes del dd/mm importados el …».
    - Un domingo sin actividad devuelve `estado: 'SALTADO'`, `detalle: 'Sin actividad ese día'` y cuenta como resuelto en `hechos`.
13. **Seguridad:** Comprobado en `test/t055_recetas.test.js` (prueba 13) y `test/t023_superficie.test.js` (8/8). Todas las APIs nuevas sin sesión lanzan `Acceso no autorizado`; las de administrador sin rol `ADMIN` lanzan `reservada al administrador`.
14. **Sintaxis Apps Script, pruebas existentes y suite completa:** Comprobado en `test/t045b_sintaxis_apps_script.test.js` (4/4), `test/t023_superficie.test.js` (8/8), `test/t051_v2_pantallas.test.js` (8/8) y `node test/run_all.js`: **63 suites, 620 pruebas superadas, 0 fallos**.
