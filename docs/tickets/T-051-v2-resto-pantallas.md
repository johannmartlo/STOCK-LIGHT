# T-051 — Estilo V2 en Inicio, Parte, Movimientos y la barra de navegación, más 7 arreglos de la ficha

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-051-v2-pantallas`, desde `main` (`df80302`)
Sensible: no (solo pantallas y lectura; no cambia stock). Especificación: 30/11/2026. Rúbrica: A1, B6, B8b, C9-C11, D12-D15, E16, F19-F21.

## Por qué
- La ficha de variedad (T-050/T-050b) ya tiene el estilo V2 que eligió el responsable. El resto de la app sigue con el estilo anterior: **se nota que está a medias**, y eso es lo que más baja la nota de diseño (objetivo 9).
- Este ticket lleva el V2 a las **pantallas de uso diario**: la barra de navegación, Inicio, Parte y Movimientos. Las pantallas de operación (Cierre, Cuadre, Importar, Pendientes, Cambiar, Destrío, Partida) y la pasada de accesibilidad van en **T-052**.
- Además corrige 7 detalles de la ficha vistos con datos reales el 30/11.

## Reglas
- **Solo se reutilizan los tokens y clases `sl2-*` de `src/ui/estilos.html`** (los creó T-050). Si falta una clase, se crea **una sola vez** en `estilos.html` con prefijo `sl2-` y se reutiliza. Nada de colores, tamaños ni sombras sueltos en `style="…"` (F19). Nada de copiar CSS de la ficha en cada pantalla.
- Las clases antiguas (`sl-*`) que dejen de usarse en estas pantallas se quedan en `estilos.html` (las usan aún las pantallas de T-052); no se borran en este ticket.
- Maquetas de referencia en `_maquetas/T-050/` (fuera del repositorio, ya excluidas): `V2Inicio.dc.html` (Inicio móvil) y `V2Escritorio.dc.html` / `V2Ficha.dc.html` (lenguaje visual: tarjetas, cifras, filas, cristal). Ninguna cifra ni nombre de ellas en el código, pruebas o logs.
- La ficha (`ficha.html`) es **la referencia de calidad**: cada pantalla de este ticket debe parecer de la misma app.
- La lógica de datos **no cambia** salvo lo indicado en la parte E. Las APIs existentes se usan tal cual.

## A. Estructura común (todas las pantallas de este ticket)
1. **Fondo** `#09090B` y página con el mismo ancho máximo y márgenes que la ficha (`.sl2-page`: 1.120 px en ordenador; 13 px de margen en móvil, 10 px a ≤ 390 px).
2. **Cabecera de pantalla**: antetítulo en versalitas (`.sl2-eyebrow`, p. ej. «HOY», «PARTE», «HISTORIAL»), título de 22-24 px y, a la derecha, **la hora del dato** («Datos de las 09:54», B6).
3. **Tarjetas** `.sl2-card` con filas separadas por `1px rgba(255,255,255,.05)` y 14 px de aire vertical; nunca tarjetas de colores.
4. **Cifras**: Geist con `tabular-nums`, alineadas a la derecha, con `flex-shrink:0`; el signo menos es siempre **«−» (U+2212)**, nunca «-». Ceros como «—».
5. **Textos de nombre** con `.txt-corte` (T-050b) y contenedores con `min-width:0`: nada se sale a 360, 390 ni 1280 px.
6. **Color = dato** (F20): ámbar `#FBBF24` = días ≥ umbral (sacar primero); rojo solo destrío o error; verde entrada; gris salida o al día.
7. **Esqueleto** con la forma de la pantalla mientras carga; nunca pantalla en blanco (E16).
8. **Animación** de aparición 180-220 ms (`.sl2-reveal`), anulada por `prefers-reduced-motion`.

## B. Barra de navegación (`app.html`)
- **Móvil**: barra inferior de cristal (`.sl2-glass`: `rgba(22,22,26,.72)` + `backdrop-filter: blur(20px)`, borde `rgba(255,255,255,.08)`, radio 24, separada 12 px de los bordes y respetando `env(safe-area-inset-bottom)`) con 4 destinos: **Inicio · Parte · Movimientos · Más** (Más abre una hoja inferior con Importar, Cierre, Cuadre, Pendientes, Ajustes). Iconos de trazo fino iguales en todos, etiqueta de 12 px debajo, destino activo en blanco y el resto en gris; zonas táctiles ≥ 44 px.
- **Ordenador**: barra superior de 64 px con la marca a la izquierda, los destinos en el centro (texto 13 px, activo con fondo `rgba(255,255,255,.06)` y radio 10) y a la derecha el acceso a la búsqueda con la pista **«/»**.
- La barra flotante de acciones de la ficha (Cambiar · Destrío · Compartir) sigue igual; cuando se ve la ficha, la barra de navegación móvil se oculta para que no se pisen.

## C. Inicio (`app.html`, y `existencias.html` si la lista de variedades vive ahí; como `V2Inicio`)
1. Arriba: saludo corto con la fecha («Lunes 30/11») y la hora del dato.
2. **Tarjeta principal**: la **cifra total de cajas** grande (`.sl2-hero`, 88-104 px en móvil), debajo la variación del día con su signo («−451 hoy») y la **línea de evolución** de T-049 en fino, con la misma lógica de días de T-049 (no se cambia el cálculo).
3. **Búsqueda** grande y los 3 accesos rápidos de T-050 (ya existen: solo se pasan a V2).
4. **«Sacar primero»**: tarjeta con las variedades que tienen partidas con días ≥ umbral (máximo 5, la más antigua arriba), cada fila con icono de variedad, nombre, «GG 167 · del 25/11» y los días en ámbar. Si no hay ninguna: «Todo al día» en gris. Tocar abre la ficha.
5. **Variedades**: la lista de T-050 (icono, nombre, calibres en línea corta, total, barra fina de antigüedad) dentro de una `.sl2-card`, en el orden del Excel (C10). Tocar abre la ficha.
6. **Últimos días** de toda la app: la tabla de T-049 pasada al formato de filas de la ficha (Día · Salen · Entran · Cambios · Ajustes · Quedan; en móvil sin Entran), día más reciente arriba, ceros «—».
7. En ordenador: dos columnas (izquierda: total, línea y variedades; derecha: sacar primero y últimos días).

## D. Parte (`parte.html`) y Movimientos (`movimientos.html`)
**Parte** (el contenido y los cálculos de T-047/T-029 no cambian):
- Cabecera «PARTE · Lunes 30/11» con la hora del dato y el botón **Compartir** (principal, blanco) arriba a la derecha; en móvil, Compartir en la barra flotante inferior.
- Cada familia en una `.sl2-card`: nombre de la familia y su total grande a la derecha; debajo sus líneas como filas (etiqueta con `.txt-corte`, cifra a la derecha, «—» si es cero). Las líneas con días ≥ umbral llevan el punto ámbar.
- Total general al final en una tarjeta propia con la cifra grande.
- La imagen compartida (Canvas) usa los mismos colores, tipografía y orden que la pantalla.

**Movimientos**:
- Filtros arriba como **chips** de 36 px (Todos · Entradas · Salidas · Cambios · Ajustes) y el buscador de T-034 en V2.
- Lista agrupada por día de operación (T-049) con el día como encabezado pegajoso («Hoy», «Ayer», «Sáb 28/11») y el total del día a la derecha.
- Cada fila **igual que en la ficha** (icono ↑ ↓ ⇄ en cuadrado de 34 px, línea 1 «Nombre corto · calibre», línea 2 «fecha · entrega dd/mm» si la hay, cifra con signo a la derecha). **Reutiliza la función de fila de la ficha**: extráela a un sitio común (un parcial nuevo `src/ui/comun.html` incluido con `include_('ui/comun')` como los demás parciales (T-024), o donde ya estén las utilidades compartidas) en vez de duplicarla.

## E. Siete arreglos de la ficha (vistos con datos reales)
1. **Caché tras desplegar**: hoy la ficha guardada en caché sobrevive a un despliegue y se ve con datos del formato viejo. Añade al principio de la clave de caché una constante `FICHA_ESQUEMA` (p. ej. `'3'`) que se sube cuando cambia la forma de la respuesta, y súbela en este ticket. Aplica lo mismo a cualquier otra caché de pantalla cuya respuesta cambie de forma en este ticket.
2. **Anulación de un ajuste** en movimientos: hoy sale «Anulación de Ajuste · Ajuste · <artículo y envase completos>» y sin cifra. Debe salir «Anulación de recuento · S/C» (o «Anulación de ajuste» según el motivo original), con **las cajas que devuelve o quita, con signo** (p. ej. «+34»), icono según el signo.
3. **Cambio de caja**: quita «· 18 cajas» del texto (queda «Cambio G → M») y deja solo la cifra neutra «18» a la derecha, como el resto de filas.
4. **Signo menos**: «−» en toda cifra negativa de la ficha (hoy «-2» en Cambios).
5. **Últimos días separa Cambios y Ajustes**: hoy los recuentos y cuadres se suman en «Cambios». Columnas **Día · Salen · Entran · Cambios · Ajustes · Quedan** (móvil: sin Entran). Cambios = solo cambios de caja (neto); Ajustes = recuentos, cuadres y anulaciones (neto, con signo «+»/«−»). El encadenamiento pasa a ser `quedan(d) = quedan(d−1) + entran − salen + cambios + ajustes`.
6. **Proveedor legible en Partidas**: hoy el proveedor sale en mayúsculas tal como viene de Hispatec («FINCA EJEMPLO SL») y en movimientos con nombre legible («Cliente Ejemplo S Coop»). Usa `nombreLegible_` también para el origen de las partidas (con el respaldo de Apps Script que añadió T-050b, porque en Apps Script `FICHA_NOMBRES_NODE` es `null`).
7. **«Hace 0 días»**: una partida de hoy dice «Hoy» en vez de «0 días».

## Aceptación
1. **Prueba nueva (invariantes, 30 semillas)** con datos inventados: en la ficha, `ultimos_dias` encadena con la fórmula nueva de E5 y `quedan(hoy) = total`; la suma de Ajustes de un día = suma con signo de los ajustes no iniciales de ese día; Cambios no incluye ningún ajuste.
2. **Prueba nueva**: anulación de un recuento de −34 → fila «Anulación de recuento · <calibre>» con `cajas` = +34; cambio de caja → nombre sin número y `cajas` > 0.
3. **Prueba nueva**: la clave de caché de la ficha empieza por `FICHA_ESQUEMA`; con otro valor de la constante, una entrada guardada no se reutiliza.
4. **Prueba nueva (vm, como la de T-050b)**: con datos inventados (nombre de 80 caracteres, un negativo, un cero), el HTML de una fila de Movimientos, una línea del Parte y una fila de «Sacar primero» de Inicio lleva `.txt-corte`, usa «−» y no «-» para negativos, pinta «—» para cero, y la fila de Movimientos es la misma función que la de la ficha.
5. **Prueba nueva**: ninguna de las pantallas de este ticket (`app.html`, `existencias.html`, `parte.html`, `movimientos.html`, `ficha.html`) contiene `style="` con colores hexadecimales o `font-size` en píxeles (F19); se permiten estilos dinámicos calculados en JS (anchos de barras, colores de variedad).
6. **Capturas con datos ficticios** en `logs/T-051/` a 360, 390 y 1280 px de: Inicio, Parte, Movimientos y la hoja «Más». Si no puedes generar capturas, dilo en el informe (no lo bloquea; el director las hará en DEV).
7. Apps Script: nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-051/tests.txt`.

## Archivos previstos
`src/ui/estilos.html`, `src/ui/app.html`, `src/ui/existencias.html`, `src/ui/parte.html`, `src/ui/movimientos.html`, `src/ui/ficha.html`, `src/ui/buscar.html` (solo estilo), `src/ui/comun.html` (nuevo, si extraes la fila común) y `src/Index.html` (solo para incluirlo), `src/FichaVariedadService.js` (parte E), `src/InicioService.js` (solo si «Sacar primero» o la columna Ajustes de Inicio lo necesitan; sin cambiar los cálculos existentes), `docs/GUIA_USO.md` (navegación nueva), `test/t051_v2_pantallas.test.js` (nuevo), `logs/T-051/*`.

**El motor** (`MovementService`, `Libro`, `InventoryEngine`), la importación, el cierre y el cuadre **solo se usan, no se cambian**. No edites `docs/tickets/`. **Nada de datos reales**: repositorio público.

## Entrega
Trabaja seguido hasta terminar, sin informes parciales. `logs/T-051/informe.md`: resumen de 5 líneas, `git status` (sin `_maquetas/` ni los logs ajenos de T-008/T-009/T-024), `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido o fuera de «Archivos previstos» (si no hay ninguno, explica por qué). Commit y push de la rama. No fusiones ni despliegues.
