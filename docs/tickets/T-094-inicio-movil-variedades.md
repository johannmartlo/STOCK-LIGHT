# T-094 — Inicio en el móvil: primero las variedades y sus cajas

**Estado:** redactado el 25/12/2026. Se lanza **cuando T-089 esté fusionado** (los dos tocan `app.html` y `estilos.html`) y antes de T-090.
**Rama:** `ticket/T-094-inicio-movil-variedades` desde `main` = el hash que quede tras fusionar T-089. Referencias de línea tomadas en `081df77`: busca por el nombre de la función o de la clase.
**Sensible:** no. Solo pantalla. No toca el servidor, el stock ni los cálculos.

## Por qué

El responsable, el 25/12, con la app en el móvil: «es algo confusa, con muchos datos […] lo primero que aparece es lo de sacar primero. ¿Podríamos hacer que lo principal sean las variedades y sus cantidades? En la vista de PC sí está perfecto».

Comprobado a 375 × 812: antes de las variedades salen el total, seis datos del día, el gráfico, «Sacar primero» y «Por decidir». Hay que pasar unas tres pantallas para ver cuánto hay de cada cosa. La causa de que «Sacar primero» vaya delante es `.sli-rail { order: -1 }`, dentro de `@media (max-width: 760px)` (`estilos.html`, ~l.8060).

Quien más usará el móvil son los comerciales, y lo primero que preguntan es cuánto hay.

## Lo que ya existe (no lo rehagas)

- `src/ui/existencias.html` (~l.55-140): `#contenidoExistencias.sli-page` → `.sli-top-grid` (`.sli-hero` y `.sli-chart-sec`) y `.sli-lower` (`.sli-vars-sec` y `aside.sli-rail` con «Sacar primero» y «Por decidir»).
- `src/ui/app.html`: `renderFamiliaV3` (fila de variedad y su panel de partidas), `renderVariedades` (~l.4364), `renderSacarPrimeroInicio` (~l.3903), `renderPendienteInicio`, `renderGraficoCampanaInicio` (~l.3846), con `selDia` y «Volver a hoy».
- `src/ui/estilos.html`: bloque «Responsive Inicio T-069» (~l.7992).

## Qué hay que hacer

Todo, **solo a 760 px de ancho o menos**. Por encima, Inicio queda idéntico, píxel a píxel.

### A. Orden
1. Cabecera corta · 2. Variedades · 3. Sacar primero · 4. Por decidir · 5. Movimiento del día y gráfico.
2. Hazlo con CSS sobre el HTML actual: `.sli-page` en columna, contenedores intermedios con `display: contents` y `order`. **No dupliques bloques ni ids.**

### B. Cabecera corta
1. Una franja: a la izquierda, el día («Hoy, viernes 25») y debajo la hora de los datos; a la derecha, el total a 32-36 px con «cajas». El botón de buscar se queda.
2. «Desde ayer» y los seis datos (`#inicioLedger`) pasan al punto E.
3. Alto máximo de la cabecera: 96 px.

### C. Variedades
1. Cada fila cerrada: nombre, cajas a 24-26 px y la barra de color, más fina (5-6 px). Alto de 56 a 64 px. Los nombres largos («Naturfresh Cartón»), en una línea, con puntos suspensivos si no caben.
2. La leyenda (`.sli-vleg`: «Primagusto 53 · Rosa Sabor 316») y el «desde 14/12 · 11 días» **solo se ven con la fila abierta**, encima de las partidas. Hoy salen las ocho en ámbar: si todo avisa, nada avisa.
3. El título «Por variedad» y el selector Habitual / Antigüedad ocupan una sola línea.
4. Las variedades sin stock siguen sin salir.
5. **Objetivo medible:** a 375 × 812 y con 8 variedades, sin mover la pantalla se ven enteras al menos **6** por encima de la barra de abajo.

### D. «Sacar primero» y «Por decidir», plegados
1. Cada bloque es un botón de una línea, de 48 px como mínimo, con `aria-expanded` y `aria-controls`. Cerrados al entrar.
2. «Sacar primero»: a la derecha, «5 partidas» en ámbar. Es el número de partidas cuyos días llegan al aviso de su variedad, contado con los datos que ya llegan en `variedades[].partidas` y la misma regla que `renderFamiliaV3`. Si no hay ninguna: «Nada antiguo», en gris.
3. «Por decidir»: a la derecha, el número de avisos sin contar «Cierre de hoy». Si no hay: «Todo al día», en gris. **Si hay un aviso importante (auditoría en rojo), el bloque sale abierto y por delante de las variedades:** eso no se puede esconder.
4. Dentro, el contenido y los enlaces de siempre.

### E. «Movimiento del día y gráfico», plegado
1. Botón nuevo de una línea, visible solo en el móvil. Al abrirlo salen «desde ayer», los seis datos y el gráfico.
2. Si se elige un día en el gráfico y se cierra el bloque, se vuelve a hoy. Si no, la cabecera enseñaría el total de otro día sin que se note.
3. El gráfico se ve bien la primera vez que se abre, aunque se pintara estando oculto.

### F. Detalles
1. Lo abierto o cerrado se mantiene al refrescar los datos, no al recargar la página.
2. Tocar una fila de «Sacar primero» sigue abriendo su variedad y llevando hasta ella.
3. El esqueleto de carga del móvil imita la forma nueva: franja y filas, sin gráfico.
4. Sin desplazamiento horizontal a 320, 360 y 390 px. Lo último de la lista no queda tapado por la barra de abajo.
5. Vocabulario de T-085. Sin tarjetas ni cajas con borde. Respeta `prefers-reduced-motion`.

## Aceptación

`test/t094_inicio_movil.test.js`, con datos inventados:
1. El CSS de 760 px pone las variedades antes que «Sacar primero», «Por decidir» y el gráfico, y ya no existe `order: -1` en `.sli-rail`.
2. Ningún id repetido en `existencias.html`.
3. Los tres bloques nacen cerrados, con `aria-expanded` correcto, y se abren y se cierran.
4. Cuenta de partidas antiguas: con varias variedades de avisos distintos, ninguna y todas.
5. Auditoría en rojo: «Por decidir» sale abierto y delante.
6. Cerrar el movimiento con otro día elegido devuelve el total de hoy.
7. Tras refrescar los datos, se mantiene lo abierto.
8. Las reglas nuevas están todas dentro de `max-width: 760px`.

Generales:
- `node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos. Ninguna prueba existente se debilita.
- Capturas en `logs/T-094/`, con 8 variedades inventadas: 360, 375 y 390 px (al entrar, con una variedad abierta y con los tres bloques abiertos) y 1440 px **antes y después**, que tienen que ser iguales.
- En el informe, cuántas variedades enteras se ven a 375 × 812 sin mover la pantalla, medido en el navegador.

## Archivos previstos

`src/ui/existencias.html`, `src/ui/app.html`, `src/ui/estilos.html`, `docs/GUIA_USO.md` (si describe Inicio), `test/t094_inicio_movil.test.js` (nuevo) y `docs/tickets/T-094-inicio-movil-variedades.md` (ya está en la carpeta; añádelo en el primer commit).

**No toques** ningún `.js` de `src/`.

## Entrega

`logs/T-094/informe.md` con resumen de 5 líneas, salida de las pruebas, `git status`, `git log --oneline -8` y **«Dudas»**. Commit y push de la rama. **No fusionar ni desplegar.**
