# Aceptación T-053 — Diseño V3 (2/2): resto de pantallas, pantallas anchas y arreglos DEV

Rama: `ticket/T-053-v3-resto-ancho`

1. **Prueba (vm), Movimientos:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #1 ejecutando `SLComun` y `movimientos.html` en `vm` con artículo ficticio de 80+ caracteres, recuento, venta con entrega, cambio de caja sin cambio de calibre y anulación.
   - El HTML no contiene el artículo ni el envase completos de Hispatec; contiene `Recuento · Solar G`, `entrega`, `Cambio de caja ·`, tachado `is-struck` y enlaces relacionados (`Ver anulación` / `Ver movimiento original`).
   - `.sl3-mov-day` usa `position: sticky; background: var(--sl3-bg); margin: 0;` sin `margin-top` negativo ni altura fija solapada.

2. **Prueba, Cierre:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #2 en `vm` con paso 4 en `HECHO` y el resto en `PENDIENTE`.
   - El título muestra `Paso 1 de 6`, el contador muestra `1 hecho`, los 6 segmentos se pintan con `SLComun.renderSegmentos`, solo el paso actual tiene botones, ningún paso duplica su línea de estado y las familias (`TOMATE SOLAR, TOMATE MIXTO`) se muestran legibles (`Solar, Mixto`).

3. **Prueba, Cambiar:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #3 en `vm`.
   - Al abrir sin preselección empieza vacío (`Elige qué cambias`, cantidad `0`, botón deshabilitado); al elegir origen `G`, destino `M` y cantidad `18`, el botón muestra `Cambiar 18 cajas G → M` y el stepper de destrío usa `−` y `+` claros.

4. **Prueba, Sacar primero:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #4 sobre `InicioService` real con mock de Sheets.
   - En una familia con dos tipos (`Alfa` reciente y `Beta` antiguo de 5 días), `sacar_primero_detalle` devuelve `Beta · S/C 50`, `sacar_primero_tipo === 'Beta'` y `sacar_primero_color === '#5B7FD6'`.

5. **Prueba, cabecera:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #5 sobre `SheetsRepository` + `adminConfigurarLineasParte` + `getParteLineas`.
   - Al guardar sobre una hoja `PARTE_LINEAS` con cabecera antigua (8 columnas, sin `tipo` ni `color`), el repositorio añade las columnas faltantes a la fila 1 sin mover las existentes y `getParteLineas` devuelve los valores `tipo` y `color` guardados.

6. **Prueba (vm), pantalla ancha:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #6 en `vm` + inspección de CSS (`@media (min-width: 1600px)` y `@media (min-width: 2200px)`).
   - A `≥ 1600 px`, Inicio pinta 3 columnas (`520px minmax(0, 1fr) 360px`), selecciona la primera familia, renderiza el detalle compacto reutilizando `SLFicha.renderEnContenedor`, `ArrowDown` cambia la selección y el Parte usa `column-count: 2` (`3` desde `2200 px`). Por debajo de `1600 px` se mantiene el diseño de T-052.

7. **Prueba, sin tarjetas ni `style` estático:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #7 sobre todas las pantallas tocadas en T-053 (`movimientos.html`, `cierre.html`, `cambiar.html`, `importar.html`, `cuadre.html`, `descuadres.html`, `pendientes.html`, `destrio-ajuste.html`, `partida.html`, `buscar.html`, `existencias.html`, `ficha.html`, `parte.html`, `app.html`).
   - 0 clases de tarjeta (`sl2-card`, `sl-card`, `sl-card-flat`, `sl-partida-card`, `sl-state-card`, `sl-cuadre-hoja`) y 0 atributos `style="..."` con colores o tamaños fijos.

8. **Capturas con datos ficticios:** Cumplido.
   - Generadas 12 capturas en `logs/T-053/` con datos 100 % ficticios a `360`, `1280` y `1920 px` de Inicio, Parte, Movimientos y Cierre (`inicio-*.png`, `parte-*.png`, `movimientos-*.png`, `cierre-*.png`).

9. **Sin campos estáticos, sin debilitar pruebas, 0 fallos:** Cumplido.
   - Verificado en `test/t053_v3_resto_ancho.test.js` prueba #8 (cambio de caja en Ficha + sin campos estáticos) y ejecución completa de `node test/run_all.js`: **61 suites, 61 superadas, 0 fallos, 593 pruebas superadas**. Salida UTF-8 guardada en `logs/T-053/tests.txt`.
