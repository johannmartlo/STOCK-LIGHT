# T-065 — Diseño a 90/100 en toda la app

**Agente:** Antigravity · **Carpeta:** A · **Rama:** `ticket/T-065-diseno-90`, desde `main` **con T-063 fusionado** (comparte `estilos.html` y `app.html`).
Sensible: **baja** en datos (no toca el stock), **alta** en pantallas: muchas a la vez. Ninguna regla de negocio cambia.
Especificación: 03/12/2026, 17:45. Objetivo decidido por el responsable: **90/100 con la rúbrica `RUBRICA_DISENO.md`, dentro de Apps Script**. Después se vuelve al funcionamiento.

## Por qué
Valoración del 03/12 de la pantalla actual: **76/100**. T-063 rehace Inicio, Cierre, Resumen de la noche e Importar con el estilo premium (regla 5 de T-063). Este ticket lleva **el resto de la app a ese mismo nivel** y añade lo que ninguna pantalla resuelve por separado: color, velocidad percibida y coherencia.

Notas de partida (30/11; compruébalas, algunas pueden estar ya arregladas por T-052 o T-053):

| Pantalla | Nota |
|---|---|
| Ficha | 9 |
| Descuadres | 8,5 |
| Cuadre | 8 |
| Cambiar | 7,5 |
| Parte | 7 |
| Movimientos | 6 |

## 0. Primero, auditoría (antes de cambiar nada)
Recorre en el ordenador (1440 px) y en el móvil (390 y 360 px) **cada pantalla** de la lista del punto 2. Puntúala con los 22 puntos de la rúbrica y escribe en `logs/T-065/auditoria.md` una tabla: pantalla · nota antes · puntos que incumple · arreglo previsto. Al terminar, la misma tabla con la nota después. **Es parte de la aceptación.**

## 1. Reglas comunes (toda la app)
1. **Solo tokens.** Ningún color, tamaño, radio ni espaciado suelto en `style="…"` ni en CSS fuera de `estilos.html` (salvo anchos y colores de tipo calculados en JS). Usa las variables que define T-063 (regla 5). Prueba estática: en `src/ui/*.html`, ningún `#rrggbb` fuera de `estilos.html` y la paleta de tipos.
2. **Color = dato (rúbrica, regla 20):**
   - **El rojo queda solo para destrío y error**, y el **ámbar solo para «sacar u ofrecer primero» y avisos**;
   - **ningún tipo de producto puede usar un rojo** confundible con el de error. Rehaz la paleta de tipos: el Huevo de Toro y cualquier otro producto rojo pasan a un tono propio (terracota, coral u otro) claramente distinto del rojo de error y del ámbar;
   - cada tipo, distinguible del resto también **en luminosidad**, no solo en tono (daltonismo);
   - la paleta vive en un solo sitio y se usa igual en Inicio, Ficha, Parte, Búsqueda, Disponible y en la imagen compartida;
   - documenta la paleta en `docs/DISENO_PALETA.md`, con su contraste sobre el fondo.
3. **Sin tarjetas (regla 22):** fuera cajas, bordes y sombras alrededor de secciones. Se separan con espacio, tipografía y líneas de 1 px. Una sola barra (largo = cajas, color = tipo, tonos = calibre o fecha, máximo 4 trozos) en todas las pantallas. El detalle se abre en el sitio.
4. **Una sola hora del dato por pantalla (regla 6):** «Datos de anoche, 22:31». Fuera las horas duplicadas.
5. **Cifras:** `tabular-nums` siempre, ceros como «—», signo menos «−», separador de miles «.».
6. **Nombres legibles (regla 9):** ningún nombre de Hispatec en mayúsculas sostenidas ni código técnico en pantalla. Aplica `nombreLegible_` en todas partes, también en Movimientos, Pendientes, Partida, Ajustes y en los avisos del asistente.
7. **Estados:**
   - esqueletos del tamaño final mientras carga (sin saltos);
   - estados vacíos con una frase útil;
   - errores con la causa y qué hacer (regla 8), nunca «Error» a secas.
8. **Movimiento:** transiciones de 120 a 160 ms; `prefers-reduced-motion` las quita.
9. **Accesibilidad (reglas 12-15):**
   - contraste ≥ 4,5:1 en todo texto;
   - objetivos de 44 px en el móvil;
   - foco visible;
   - todo usable con el teclado;
   - `aria-live` en avisos y resultados;
   - barras con `aria-label` que dice sus cifras;
   - nada de `onclick` en `div` o `span`.
10. **Móvil (regla 21):** sin desplazamiento horizontal a 360 px; acciones principales abajo, al alcance del pulgar; **ningún desplazamiento interno** (solo se mueve la página, como en T-063).

## 2. Pantalla por pantalla
- **Movimientos** (el peor, 6):
  - en el móvil, buscador más 3 chips (Hoy, Entradas, Salidas) y un botón «Filtros» que abre una hoja inferior con variedad y fechas. Los filtros nunca ocupan la primera pantalla;
  - en el ordenador, el encabezado del día no tapa la primera fila;
  - nombres legibles;
  - las confecciones automáticas de T-062 se ven como una sola línea agrupada («54 Rosa EPS 104 ← 27 Rosa I cartón madera · receta»), que se abre al pulsar, en vez de varias filas sueltas;
  - las deudas (`PENDIENTE_ORIGEN`, `SALDO_DEUDA`) con su nombre legible («Pendiente de origen», «Deuda saldada»).
- **Parte:**
  - las líneas vacías ocultas por defecto («Mostrar 10 vacías»);
  - el texto y la imagen compartidos no cambian;
  - colores de la paleta nueva.
- **Cambiar:**
  - no empieza con un origen elegido por la app; el usuario elige;
  - quitar el «Destrío − − +» raro: un campo numérico claro;
  - vista previa del resultado antes de confirmar (regla 5).
- **Ficha de variedad** (9 → mantener):
  - nombre sin mayúsculas sostenidas;
  - misma barra y paleta;
  - mismo desglose que el acordeón de Inicio.
- **Partida, Pendientes y Buscar:** estilo premium, nombres legibles, estados vacíos y foco.
- **Ajustes** (Usuarios, Recetas, Catálogo, Fiabilidad, Herramientas):
  - un índice claro de secciones;
  - formularios con `<label>` y errores en línea;
  - la tabla de recetas legible: destino ← orígenes por prioridad, con su rendimiento;
  - el stock inicial, solo para el administrador.
- **Asistente «Pregúntale»:** el mismo lenguaje visual. Las tarjetas de orden del agente siguen la regla de «sin tarjetas»: separadas por líneas, con su resumen de cajas antes y después, y botones de 44 px.
- **Acceso (enlace + PIN):** fondo oscuro desde el primer byte, sin parpadeo blanco y con un mensaje de error claro.
- **Cuadre y Descuadres** (ahora en Ajustes → Herramientas): solo tokens, nombres legibles y quitar la fuente mono. Sin rediseño.

## 3. Velocidad percibida (regla 17)
1. **Foto local:** Inicio, Ficha y (cuando exista) Disponible enseñan **al instante** la última respuesta guardada en el dispositivo (`localStorage`, con `try/catch`), con la hora del dato y un «Actualizando…» discreto. En cuanto llega la respuesta nueva, la sustituyen **sin saltos**. La clave lleva la versión del esquema, para que un despliegue la invalide.
2. **Resumen precalculado en el servidor:** al final de cada importación confirmada y de cada escritura que cambie el stock, guarda el JSON de Inicio en `CacheService` (troceado si pasa de 100 KB) con su versión. `apiInicio` lo devuelve si está al día y, si no, lo calcula y lo guarda.
3. **Una llamada por pantalla al cargar.** Mide en el informe los tiempos (primera pintura útil y datos frescos) antes y después, con `console.time` en DEV.

## 4. Fuera de alcance
- Reglas de negocio, motor, importación, agente, cierre (T-063) y vista comercial (T-064).
- Sacar la interfaz de Apps Script (decisión H de la rúbrica).

## Archivos previstos
`src/ui/*.html` (excepto la lógica de `existencias.html`, `cierre.html` e `importar.html` de T-063, que solo reciben tokens si hace falta), `src/ui/estilos.html`, `src/ui/comun.html`, `src/InicioService.js` y `src/Código.js` (solo la caché del punto 3), `docs/DISENO_PALETA.md` (nuevo), `test/`. Cualquier otro, en «Dudas».

## Aceptación
1. **`logs/T-065/auditoria.md`**, con la tabla antes y después por pantalla. **Nota global ≥ 90** según la rúbrica, y ninguna pantalla por debajo de 85. Con **capturas** de cada pantalla en el móvil (390 px) y en el ordenador si puedes generarlas; si no, dilo.
2. **Pruebas estáticas nuevas:**
   - ningún color hexadecimal fuera de `estilos.html` y la paleta;
   - ningún `onclick` en `div` o `span`;
   - ningún `overflow: auto` u `overflow-y: auto` en contenedores internos de pantallas (salvo tablas anchas con desplazamiento horizontal);
   - la paleta de tipos no tiene ningún color a menos de una distancia mínima del rojo de error (usa ΔE de CIE76 ≥ 25, calculado en la prueba).
3. **Pruebas de la caché:**
   - `apiInicio` devuelve el precalculado tras una importación;
   - lo recalcula si cambia la versión o tras un movimiento;
   - nunca devuelve datos de antes de un movimiento confirmado (invariante: tras cada operación, el total de la caché = `getStockActual()`).
4. **Movimientos:** la agrupación de confecciones suma exactamente los movimientos que agrupa.
5. `node test/run_all.js` con 0 fallos. Ninguna prueba existente se debilita. Las pruebas de UI que cambien por el rediseño, con su antes y después.

## Después de este ticket (no es del agente)
Prueba con 2-3 personas del almacén y un comercial (rúbrica, punto 23): hacen las tareas A1-A4 sin ayuda. Lo que les cueste se corrige en un ticket corto.

## Informe
`logs/T-065/informe.md` + `logs/T-065/auditoria.md`, con tiempos medidos, `git status`, `git log --oneline -5` y «Dudas». Sube la rama. **No fusiones en main.**
