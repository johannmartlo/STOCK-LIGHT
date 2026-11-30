# T-053 — Diseño V3 (2/2): el resto de pantallas, pantallas anchas y arreglos vistos en DEV

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-053-v3-resto-ancho`, desde `main` (`ae2d418`)
Sensible: no (pantallas y lectura; no cambia stock ni la lógica del cierre o del cuadre). Especificación: 30/11/2026. Rúbrica: A1-A5, B6, C9-C11, D12-D15, E16, F19-F22.

## Por qué
- La V3 ya está en Inicio, Ficha y Parte (T-052), y el responsable la da por buena. Ahora la app está a medias: Movimientos, Cierre, Cambiar, Importar, Cuadre, Descuadres, Pendientes, Destrío y Partida siguen con el estilo anterior.
- En monitores panorámicos la app ocupa una columna central y deja vacíos los lados. Se usará ese espacio para **ver más cosas a la vez** (como Linear o Mercury), no para estirar lo que hay.
- Hay 4 fallos vistos en DEV con datos reales.

## Reglas
- **Las mismas de T-052:** tokens V3, `renderBarra`, punto de color por tipo, `SLAnim` y sin tarjetas (F22).
- **Todo componente nuevo va en `comun.html` o `estilos.html`.** Se reutiliza, no se copia por pantalla.
- **La lógica de servidor no cambia**, salvo lo indicado en B y en la parte D. Cierre, cuadre, importación y motor: solo se usan.
- **Maquetas** en `_maquetas/T-052/` (excluidas): `V3Movimientos`, `V3Cierre`, `V3Cambiar`, `V3Importar`, `V3Cuadre` y `V3Guia`. Tienen datos reales que no pueden acabar en el repositorio.

## A. V3 en el resto de pantallas
1. **Movimientos** (como `V3Movimientos`):
   - **Arriba:** buscador más un botón «Filtros» con contador. Debajo, los botones de tipo (Todos, Entradas, Salidas, Cambios, Ajustes).
     - En el móvil, Variedad, Día, Desde y Hasta van en una hoja inferior.
     - En el ordenador, en una sola fila alineada a 44 px.
   - **El encabezado de cada día** («Hoy · lunes 30/11», con el total del día) es pegajoso, ocupa su propio espacio con fondo opaco y **nunca tapa una fila**.
   - **Cada fila es la misma función que en la ficha:**
     - icono ↑ ↓ ⇄ ↺ con un punto del color del tipo;
     - línea 1: «Nombre corto · tipo calibre», por ejemplo «Recuento · Moresco G», «Cliente · Moresco M» o «Anulación de recuento · Huevo de Toro Rojo II S/C»;
     - línea 2: «hora · usuario», o «dd/mm · entrega dd/mm»;
     - cifra con signo «−» a la derecha;
     - lo anulado va tachado y en gris, con un enlace al movimiento relacionado.

     **Nunca el texto completo de artículo y envase de Hispatec.** Si el servidor de Movimientos no da nombre corto, tipo y calibre, añádelos en el servidor reutilizando `Tipos.js` y `NombresLegibles`.
2. **Cierre** (como `V3Cierre`):
   - **Título:** «Paso N de 6», donde N es el **primer paso no hecho**.
   - **Contador:** «M hechos» y 6 segmentos.
   - **Cada paso:** círculo (hecho ✓, actual con borde blanco, pendiente gris), título y **una sola línea de estado**. Hoy cada paso repite lo mismo dos veces.
   - **Solo el paso actual** lleva botones.
   - **Las familias**, con nombre legible (no «TOMATE JAPONÉS»).
   - **Abajo**, «Durante el día»: destrío y cambios de confección en dos filas.
   - **La lógica de qué paso está hecho no cambia en este ticket**: es de la ronda de funcionamiento.
3. **Cambiar** (como `V3Cambiar`):
   - **Empieza vacío:** «Elige qué cambias». La app no elige origen ni cantidad por el usuario.
   - **Origen y destino:** cada uno como fila con punto de color, «Tipo calibre», cajas y fechas de sus partidas (las antiguas en ámbar). Se tocan para elegir.
   - **Cifra grande** con 25 %, 50 % y «Todas».
   - **Destrío:** «−» y «+» claros, sin el «− −» de hoy.
   - **Teclado numérico.**
   - **Una línea gris** «Sale primero lo del dd/mm · fecha del cambio: hoy».
   - **El botón dice exactamente qué hará:** «Cambiar 18 cajas G → M».
4. **Importar** (como `V3Importar`):
   - **Zona para elegir** los dos archivos con un texto claro, sin «UTF-8 / Windows-1252».
   - **Debajo, «Lo último importado»:** recepciones, ventas y pendientes, con la fecha en ámbar si va atrasada.
   - **La pestaña «Stock inicial» sale de Importar** y pasa a Ajustes, solo para el administrador. La funcionalidad no cambia.
5. **Cuadre** (como `V3Cuadre`):
   - **Arriba:** «Familia N de 9» con segmentos.
   - **Cabecera:** punto de color y nombre legible, «Último cuadre…» y el total.
   - **Filas:** punto de color, artículo legible y envase en gris, «Debería» en gris y el campo «Hay» vacío, con la cifra esperada como texto de ayuda.
   - **Barra flotante:** Saltar · **Cuadra · siguiente**.
6. **Descuadres, Pendientes, Destrío y detalle de Partida:** mismos tokens, filas y botones. Sin tarjetas, con nombres legibles y una sola acción principal.
7. **Búsqueda (capa «/» y móvil):** cada resultado de variedad con su barra y sus puntos de color.

## B. Pantallas anchas (≥ 1.600 px; por debajo, todo queda como hoy)
1. **Inicio: lista y detalle.** Tres columnas:
   - **Familias** (unos 520 px): la lista actual.
   - **Detalle** (flexible): **la ficha de la familia o del tipo seleccionado**, dentro de la misma página, sin cambiar de pantalla. Lleva cabecera, por calibre, de cuándo es y partidas.
   - **Lateral** (unos 360 px): cierre, «Sacar primero» y últimos días.

   Comportamiento:
   - **Al abrir**, se selecciona la primera familia.
   - **Teclado:** ↑ y ↓ mueven la selección y Intro abre la ficha completa.
   - **La fila seleccionada** lleva un fondo `rgba(255,255,255,0.04)` y un borde izquierdo de 2 px del color del tipo.
   - **El detalle reutiliza** el código de pintado de `ficha.html`, con un parámetro de modo compacto, sin duplicarlo.
2. **Parte:** familias en **2 columnas desde 1.600 px y 3 desde 2.200 px**, en columnas que no dejan huecos, para que el parte quepa en una pantalla. El texto copiado y la imagen compartida no cambian.
3. **Ficha:** tres columnas (por calibre y de cuándo es · partidas · últimos días y movimientos).
4. **Movimientos:** lista a la izquierda y **detalle del movimiento** a la derecha: albarán, partidas que consumió o creó, usuario y hora, y el enlace a la anulación si la hay. Se usa la API de detalle que ya existe.
5. **Ancho máximo** del contenido: 2.400 px.
6. En las pantallas de una sola columna (Cuadre, Cambiar e Importar), el contenido sigue centrado con su ancho actual: son tareas, no tableros.

## C. Arreglos vistos en DEV
1. **Parte:** el punto ámbar de «sacar» se monta encima de la «s» y sale «$acar». Punto y texto deben ir alineados, con su separación.
2. **Inicio, «Sacar primero»:** en una familia con dos tipos (Cocktail y Azul) sale «Cocktail Azul 50», pero esa partida es Azul. La línea de detalle debe usar **el tipo de esa partida** y no mezclar el tipo de otro artículo con el nombre del artículo. Por ejemplo «Azul · S/C 50», «Bola Cambios · M 20» o «Rojo · G 115».
3. **Ficha, cambio de caja sin cambio de calibre:** sale «Cambio S/C → S/C 72». Cuando el calibre no cambia, debe ser «Cambio de caja · Madera → Cartón» (envases cortos y legibles); si cambian los dos, «Cambio G → M · Madera → Cartón».
4. **Columnas `tipo` y `color` de `PARTE_LINEAS`:** al guardar con `adminConfigurarLineasParte` en una hoja que ya existía, se escriben los valores pero **no los títulos de las columnas nuevas**, así que no se leen. Al guardar (y al leer, si faltan), el repositorio debe **añadir a la fila de títulos las columnas que falten**, sin mover las existentes. Hazlo de forma general para cualquier hoja cuya cabecera esperada tenga columnas nuevas.

## D. Accesibilidad (pasada final en todas las pantallas)
- Zonas táctiles ≥ 44 px; foco visible en todo control; `aria-label` en botones solo de icono; `role` y `aria-live` en avisos; las barras con `aria-label`.
- Contraste ≥ 4,5:1 en todo texto.
- `prefers-reduced-motion` respetado en todas las animaciones nuevas.

## Aceptación
1. **Prueba (vm), Movimientos:** con datos inventados (artículo de 80 caracteres, recuento, venta con entrega, cambio de caja sin cambio de calibre y anulación), el HTML:
   - no contiene artículo y envase completos;
   - contiene «Recuento · <tipo> <calibre>», «entrega», «Cambio de caja ·» y el tachado de lo anulado;
   - el encabezado de día no tiene posición que solape (sin `margin-top` negativo ni altura fija sobre las filas).
2. **Prueba, Cierre:** con estados inventados (paso 4 hecho y los demás no), el título dice «Paso 1 de 6» y «1 hecho»; solo el paso actual tiene botones; ningún paso repite su texto dos veces; las familias salen con nombre legible.
3. **Prueba, Cambiar:** al abrir, no hay origen ni cantidad elegidos, y el botón refleja cantidad y calibres elegidos.
4. **Prueba, Sacar primero:** una familia con dos tipos y la partida antigua del segundo da el detalle con el tipo correcto.
5. **Prueba, cabecera:** guardar líneas con `tipo` y `color` en una hoja simulada con la cabecera antigua deja la cabecera completa y los valores legibles con `getParteLineas`.
6. **Prueba (vm), pantalla ancha:** con un ancho simulado ≥ 1.600 px, Inicio pinta tres columnas y el detalle de la familia seleccionada; ↓ cambia la selección; el Parte pinta 2 columnas. Por debajo de 1.600 px, el diseño de T-052 sin cambios.
7. **Prueba:** ninguna pantalla de este ticket usa clases de tarjeta ni `style="…"` con colores o tamaños fijos (salvo los calculados en JS).
8. **Capturas con datos ficticios** en `logs/T-053/` (360, 1280 y 1920 px de Inicio, Parte, Movimientos y Cierre), o dilo en el informe si no puedes.
9. Nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-053/tests.txt`.

## Archivos previstos
- **Pantallas:** `src/ui/movimientos.html`, `src/ui/cierre.html`, `src/ui/app.html` (Cambiar, Importar, Cuadre, Descuadres, Pendientes, Destrío, Partida e Inicio ancho), `src/ui/existencias.html`, `src/ui/ficha.html` (modo compacto y tres columnas), `src/ui/parte.html`, `src/ui/buscar.html`.
- **Componentes y estilos:** `src/ui/comun.html`, `src/ui/estilos.html`, `src/Index.html`.
- **Servidor:**
  - `src/OperacionesService.js` (solo nombre corto, tipo y calibre en Movimientos);
  - `src/InicioService.js` (solo la línea de «Sacar primero»);
  - `src/FichaVariedadService.js` (solo el texto del cambio de caja);
  - `src/Repository.js` (cabeceras).
- **Documentación y pruebas:** `docs/GUIA_USO.md`, `test/t053_v3_resto_ancho.test.js` (nuevo), `logs/T-053/*`.

**El motor** (`MovementService`, `Libro`, `InventoryEngine`), la importación, el cierre y el cuadre **solo se usan, no se cambian**. No edites `docs/tickets/`. **Nada de datos reales**: repositorio público.

## Entrega
Trabaja seguido hasta terminar, sin informes parciales. `logs/T-053/informe.md` lleva:
- un resumen de 5 líneas;
- `git status`, sin `_maquetas/` ni los logs ajenos;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama. No fusiones ni despliegues.
