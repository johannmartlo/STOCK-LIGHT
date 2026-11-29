# Aceptación — T-046 Confección bajo pedido y revisión de descuadres de la noche

Comprobación punto por punto contra `docs/tickets/T-046-linea-confeccion.md`:

1. **Venta de 100 bajo pedido sin stock → `NUEVO`, `CONFECCION` +100, `SALIDA` −100, stock = 0 y vista previa:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 1: `adminConfigurarBajoPedido` configura el artículo ficticio `TOMATE FICTICIO BRISA 500`; `previsualizar` devuelve `NUEVO` y `confeccionadoTexto` con «Confeccionado para pedidos: ...»; `confirmar` crea exactamente un `AJUSTE +` (`motivo_ajuste = 'CONFECCION'`, `partida_origen = 'CONFECCIÓN 29/11'`, `observaciones = 'CONFECCION AVT26/101 L1'`) y una `SALIDA` −100, dejando stock = 0 y 0 pendientes.

2. **Artículo bajo pedido con 10 en stock y venta de 25 → consume 10 por FIFO y confecciona 15:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 2: `TOMATE FICTICIO PRIMA` con 10 cajas previas y venta de 25 consume 10 de la capa inicial y crea `CONFECCION` +15, dejando stock = 0 y `CONSUMOS_FIFO` exacto (10 + 15).

3. **Mismo artículo sin configurar → `STOCK_INSUFICIENTE`; al configurarlo, reintento T-026 lo aplica:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 3: sin regla `CONFECCION = BAJO_PEDIDO` el albarán queda en `PENDIENTES` con motivo `STOCK_INSUFICIENTE`; tras ejecutar `adminConfigurarBajoPedido`, el reintento automático de `PendientesService` aplica la venta y limpia pendientes.

4. **Reimportar no duplica; versión nueva T-027 (80 en vez de 100) deja un solo `CONFECCION` vigente de 80:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 4: reimportar el mismo CSV devuelve `YA_IMPORTADO` con 0 movimientos nuevos; importar versión modificada (80) y aplicarla con `CorreccionService.aplicarVersion` anula el `CONFECCION` de 100 y deja exactamente un `CONFECCION` vigente de 80.

5. **Ejemplo del responsable (200 granel → vende 100 500 → cuadre `hay` = 140 → `A_CONFECCION` −60 FIFO, sin doble ajuste):**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 5: `CuadreService.confirmarFamilia` guarda el conteo en `CUADRE_LINEAS` y difiere `RECUENTO`; `DescuadreService.analizar` propone «Tomate Ficticio Brisa Granel −60 → fueron a confección de 100 Tomate Ficticio Brisa 500»; confirmar crea `A_CONFECCION` −60 por FIFO (agota capa antigua de 40 + 20 de capa de 160), deja stock = 140 con 0 `RECUENTO` duplicados. También se verifica el caso defensivo con `diferir_ajustes: false` (anula `RECUENTO` provisional antes de aplicar `A_CONFECCION`, quedando igualmente en 140).

6. **Dos orígenes (−60 y −20) para 100 → una propuesta con los dos + Parte de la noche + origen compartido + aviso sin granel + bajo pedido con stock > 0:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 6: ambos orígenes aparecen en una única propuesta; tras confirmarla, `ParteService.generarParte` incluye «Confección: 80 cj de granel (Tomate Ficticio Brisa Granel 60, Tomate Ficticio Brisa Sabor 20) → 100 cj Tomate Ficticio Brisa 500» en texto y HTML; dos bajo pedido con origen compartido muestran reparto proporcional editable; cuando no falta granel sale el aviso «... y no falta granel: ¿se contó bien?»; un bajo pedido con stock > 0 al cuadrar propone destrío.

7. **Diferencia sin explicación (−2) y caja mal puesta (+34 cartón / −60 madera → reproceso 34 + destrío 26):**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 7: `TOMATE FICTICIO SOLERA GG` −2 propone «¿Destrío o error de conteo?» y aplica `DESTRIO`; `TOMATE FICTICIO CIELO` +34 cartón / −60 madera propone «¿caja mal puesta?» y al confirmarla registra reproceso T-009 de 34 cajas sin destrío + ajuste `DESTRIO` de 26 en madera, quedando el stock igual a `hay` en ambos envases.

8. **«Deshacer», seguridad, cierre guiado, nombres legibles y pantalla `src/ui/descuadres.html`:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 8: `apiDeshacerDescuadre` anula exactamente los movimientos (y reproceso+destrío en caja mal puesta) y restaura stock y propuesta; sin sesión lanza «Acceso no autorizado»; `PERMISOS_API` exige `ENCARGADO` (rechaza `CONSULTA`); `adminConfigurarBajoPedido` exige propietario (`Operación reservada al administrador`); `CierreService` muestra «Revisar descuadres · quedan 1» tras el cuadre y pasa a `HECHO` al confirmar; `OperacionesService.listarMovimientos`, `NombresLegibles.motivoLegible_` e historial de partida (`InicioService.obtenerPartida` + `app.html`) muestran «Confeccionado para pedido» y «Granel a confección»; `src/ui/descuadres.html` sin `style=` en línea y capturas verificadas en `logs/T-046/descuadres-360.png` y `logs/T-046/descuadres-1280.png`.

9. **Invariantes en 30 semillas aleatorias deterministas:**
   - Comprobado en `test/t046_confeccion_descuadres.test.js` prueba 9 (30 semillas): consistencia del libro (`comprobarConsistencia().consistente === true` y `reconstruir().isConsistent === true`), consumos netos por capa === `cajas_consumidas`, bajo pedido nunca negativo, tras confirmar todas las propuestas stock === `hay` en todas las líneas contadas, e idempotencia por trozos (`umbralTramo: 1`, 0 duplicados).

10. **Suite completa `node test/run_all.js` con 0 fallos y sin debilitar pruebas existentes:**
    - Comprobado: 54/54 suites superadas, 520 pruebas superadas, 0 fallos (incluyendo `t020`, `t023`, `t040`, `t043`, `t045`, `t045b` y `t046`). Salida UTF-8 guardada en `logs/T-046/tests.txt`.
    - El motor (`src/MovementService.js`, `src/Libro.js`, `src/InventoryEngine.js`) no se ha modificado.
