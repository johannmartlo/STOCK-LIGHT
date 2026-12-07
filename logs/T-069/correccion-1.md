# T-069 — Informe de Corrección 1

## Cambios aplicados
1. **Cabecera en dos columnas en ordenador (`≥ 1100 px`)**:
   - Nuevo grid `.sli-top-grid` con `grid-template-columns: minmax(0, 1fr) minmax(0, 1.2fr)`, `gap: 64px` y `align-items: end`.
   - Columna izquierda: fecha (`Hoy, lunes 7 de diciembre`) y hora del dato apiladas arriba, cifra grande (`132 px`) + `cajas`, variación (`−328 desde ayer` y botón `Volver a hoy` al explorar días) **debajo** de la cifra, separador fino y cuenta del día en 6 columnas (`Ayer · Entran · Salen · Confección · Ajustes · Ahora`).
   - Columna derecha: título «Cajas al cierre de cada día, desde el 26 nov» a la izquierda y leyenda `■ Entran  ■ Salen` arriba a la derecha; gráfico de `190 px` + barras espejo de `64 px` pegadas justo debajo sin hueco (`margin-top: 0`) dentro de un mismo bloque interactivo con columna de selección translúcida y ticks alineados a la derecha, y fechas debajo.
   - En `< 1100 px` la cabecera pasa a una columna apilada; en `≤ 760 px` aplica diseño móvil (`84 px`, cuenta 3×2, leyenda bajo el título del gráfico).
2. **Eje de fechas del gráfico (móvil y ordenador)**:
   - Muestra únicamente el número de día sin cero inicial (`26`, `27`, …, `1`, `2`, …, `6`) y `Hoy`, eliminando formatos `26/11` y `01/12`.
3. **Nota «sin importar» bajo Entran**:
   - Pintada en gris neutro de texto secundario (`#8c8a85`, `.sli-l-note` sin `.is-amber`), igual que la referencia.

## Capturas actualizadas
- `logs/T-069/inicio-1440-cerrada.png`
- `logs/T-069/inicio-1440-abierta.png`
- `logs/T-069/inicio-390-cerrada.png`
- `logs/T-069/inicio-390-abierta.png`

## Diferencias restantes frente a las capturas de referencia y por qué
1. **Leyenda de tipos en «Por variedad»**: en la referencia (`T-069-ref-variedades-ordenador.png`) la leyenda de tipos aparece apilada bajo el nombre de la variedad a la izquierda y hay una flecha chevron a la derecha de cada fila; nuestra implementación mantiene la leyenda compacta en línea bajo la barra proporcional (sin chevron) como estaba en la versión inicial del T-069, para no tocar elementos fuera de los 3 puntos pedidos en Corrección 1.
2. **Subtítulo en «Por variedad» y «Sacar primero»**: la referencia muestra «5 variedades · largo = cajas» y un párrafo explicativo de dos líneas bajo «Sacar primero»; en la app real se mantienen las cabeceras concisas («Por variedad 5» y «Sacar primero · Partidas más antiguas»).
3. **Tamaño mínimo de fuente (`12 px`)**: las etiquetas del gráfico usan `12 px` (en lugar de `11 px`) para seguir cumpliendo la prueba de accesibilidad `test/t041_pulido.test.js` prueba 5.
4. **Barra de navegación inferior fija en móvil (`390 px`)**: en capturas de página completa (`captureBeyondViewport: true`), la barra fija inferior real de `Index.html` (`sl2-mob-nav`) aparece a la altura del viewport inicial; en dispositivo real permanece fija al borde inferior.
5. **Bloque «Pendiente» en las capturas de demo**: la captura invoca `renderInicio` sin `apiResumenNoche`, por lo que muestra «15 albaranes cambiados en Hispatec» y «Cierre de hoy»; en el arranque real (`apiArranque`) se añade la fila «N deudas abiertas» cuando `SL.resumenNoche` trae deudas.

## Pruebas
- `node test/run_all.js`: **75 suites / 740 pruebas superadas, 0 fallos** (salida completa UTF-8 en `logs/T-069/tests.txt`).

## Dudas
- En `src/ui/app.html` también se actualizó el título del gráfico a «Cajas al cierre de cada día, desde el DD mes» (como en `T-069-ref-hero-ordenador.png` y `T-069-ref-hero-movil.png`) y se aplicó el eje solo con número de día + «Hoy» tanto en móvil como en ordenador (coincidiendo con ambas referencias).
- En `test/t069_inicio.test.js` prueba 7 se añadieron aserciones para verificar que el eje de fechas no incluye `/` y que «sin importar» no lleva `.is-amber`.
