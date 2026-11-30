# T-052 — Diseño V3 (1/2): tipos con color, la barra común, y V3 en Inicio, Ficha y Parte

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-052-v3-tipos-barra`, desde `main` **después de fusionar T-051/T-051b (`a002550`)**
Sensible: no (lectura y pantallas; no cambia stock). Especificación: 30/11/2026. Rúbrica: A1, B6, C9-C11, D12-D15, E16, F19-F22 (versión del 30/11).

## Por qué
- El responsable ha elegido la **V3**: una sola gramática visual en toda la app, inspirada en Linear, Revolut y Mercury: densidad sin perder información.
  - **Sin tarjetas.** Las secciones se separan con espacio, tipografía y líneas de 1 px.
  - **Una sola barra** que dice a la vez cuánto hay (largo), de qué tipo (color) y de qué calibre o fecha (tonos).
  - **Cada tipo de producto tiene su color** en toda la app. El ámbar solo significa «sacar primero» y el rojo solo «destrío o error».
- Hoy la app solo conoce la familia (Huevo de Toro), la categoría y el calibre. No distingue **Rojo de Amarillo**, ni **Japonés de Rosa Sabor o Japi**, y cada pantalla llama distinto a lo mismo («Larga Vida» en un sitio, «Tomate Bola Cambios» en otro).
- Este ticket hace la **base** (tipos, colores, barra común, estilos V3) y la aplica a **Inicio, Ficha y Parte**. **T-053** la aplica a Movimientos, Cierre, Cambiar, Importar y Cuadre.

## Maquetas (NO se suben al repositorio)
En `_maquetas/T-052/` de esta carpeta (ya excluida por `.git/info/exclude`: compruébalo con `git status`). Tienen datos reales: **ninguna cifra ni nombre de ellas puede acabar en el código, las pruebas o los logs**. Ábrelas en un navegador (ignora `support.js` y `<x-dc>`).
- `V3Guia.dc.html` — **la guía de estilo**: la barra, el color con significado, la tipografía, los controles y las reglas. Es la referencia de todo el ticket.
- `V3Inicio.dc.html` (móvil) y `V3Escritorio.dc.html` (ordenador) — Inicio.
- `V3Ficha.dc.html` — ficha de variedad con varias fechas.
- `V3Parte.dc.html` — parte.
- Las demás (`V3Movimientos`, `V3Cierre`, `V3Cambiar`, `V3Importar`, `V3Cuadre`) son de T-053: **no las implementes aquí**, solo úsalas para no decidir nada que las contradiga.

## A. Tipos de producto (servidor)
1. **El tipo de un artículo es la línea del parte que le corresponde** (`PARTE_LINEAS`: familia, etiqueta, articulo_contiene, envase_contiene, categoria). Hoy esa clasificación está dentro de `ParteService` (bucle de reglas `articulo_contiene` / `envase_contiene` / `categoria`).
   - Extráela a **una función única** (p. ej. `tipoDeArticulo_(familia, articulo, envase, reglas)`, en un archivo nuevo `src/Tipos.js` o donde ya estén las utilidades compartidas) que usen **Parte, Inicio y Ficha**.
   - El parte debe seguir dando exactamente las mismas cifras: lo comprueban las pruebas de T-047, que **no se debilitan**.
2. **Dos columnas nuevas, opcionales, en `PARTE_LINEAS`:**
   - `tipo`: nombre corto para mostrar, p. ej. «Rojo», «Japi 500», «Rosa Granel». Si está vacía, se calcula desde `etiqueta` quitando el nombre de la familia y el prefijo «Tomate » («Huevo de Toro Rojo» → «Rojo»; «Tomate Rama Granel» → «Rama Granel»).
   - `color`: hexadecimal `#RRGGBB`.
   - Varias líneas con el mismo `tipo` (p. ej. «Rojo» Cat. I y Cat. II) son **el mismo tipo**, con el mismo color.
   - Sin color configurado: uno estable de una paleta V3 (el mismo tipo siempre recibe el mismo color, por ejemplo por hash del nombre normalizado).
   - Actualiza la cabecera en `Repository.js`, el validador de líneas y `adminConfigurarLineasParte` (o como se llame) para aceptar `tipo` y `color`.
   - **No pongas colores reales en el repositorio**: el director los cargará en DEV.
3. **Artículo sin línea:** tipo «Otros», color gris neutro (`#71757E`).
4. `InicioService` devuelve, en cada variedad, `tipos: [{tipo, color, cajas, calibres: [{calibre, cajas}], sale_primero}]` ordenados como `PARTE_LINEAS`.
   - `FichaVariedadService` devuelve lo mismo y, por calibre, `por_dia` con el **tipo**.
   - Los campos existentes se mantienen (aditivo).
   - Sube `INICIO_ESQUEMA` y `FICHA_ESQUEMA`.

## B. Estilos V3 y la barra común (`estilos.html` + `comun.html`)
1. **Tokens V3** (según `V3Guia`):

   | Uso | Valor |
   |---|---|
   | Fondo | `#09090B` |
   | Texto | `#EDEDEF` |
   | Secundario | `#8A8F98` |
   | Terciario | `#7D828C` (mínimo 4,5:1 sobre el fondo; nada más claro para texto) |
   | Líneas | `rgba(255,255,255,0.07)` |
   | Ámbar | `#FBBF24`, solo como **texto** de fechas o días a sacar |
   | Rojo | `#F87171`, solo destrío y error |

   **Ninguna tarjeta, borde ni sombra alrededor de secciones** en las pantallas de este ticket.
2. **Componente único `renderBarra(partes, opciones)`** en `comun.html`, usado por Inicio, Ficha y Parte:
   - `partes`: `[{etiqueta, cajas, color, tono}]`. Segmentos con `flex: cajas`, separación de 2 px, radio de 3 px, alto de 8 px (familia) o 6 px (tipo o calibre), y ancho total = `cajas / maxCajas` (mínimo para que se vea).
   - **Leyenda debajo**, que hace `wrap`: un cuadrado de 8 px del mismo color y tono que su trozo, y «GG 167». Así nunca se corta una cifra.
   - **Como mucho 4 trozos**: los demás se juntan en «Otros».
   - **Tonos por posición** (calibre o fecha): opacidad 1 / 0,7 / 0,5 / 0,36.
   - Si un trozo es de una fecha con días ≥ umbral, su etiqueta va en ámbar.
   - Accesible: el contenedor lleva `role="img"` y un `aria-label` con todas las cifras.
3. **Puntos de color** de 8–10 px para el tipo en las filas. Nunca cuadrados grandes con la inicial.

## C. Inicio (`app.html` / `existencias.html`) — como `V3Inicio` y `V3Escritorio`
Incluye lo pendiente de T-051b para Inicio: una sola hora del dato, ninguna etiqueta del gráfico tapando texto (en V3 no hay etiqueta flotante: la fecha y la cifra del punto tocado se muestran en la línea «Hoy … · ayer …»), y en «Sacar primero» las cajas de la partida antigua, no el total de la variedad.
1. Arriba, **una sola línea de hora**: «Lunes 30/11 · datos de las HH:MM». El aviso ámbar de importación atrasada solo cuando toque (como en T-051b).
2. Total enorme (76 px en el móvil, 96 px en el ordenador), y debajo «Hoy … · ayer …» con cifras con signo.
3. **Línea de reparto** de 4–5 px: un trozo por tipo y en su color, en el orden de las familias. Sin leyenda.
4. Línea de evolución de 7 días, fina y gris, con un punto en hoy y las fechas debajo.
5. **El cierre de hoy en una línea**: «Cierre de hoy · N de 6 hechos», «Siguiente: …», 6 segmentos y una flecha. Lleva al Cierre.
6. Lista de **familias** con «Excel / Antigüedad» como orden:
   - Fila: nombre de 17 px, días ámbar si toca, cifra de 28 px a la derecha, la **barra** y su leyenda.
   - Familia de un solo tipo: barra por **calibres** en tonos de su color.
   - Varios tipos: barra **por tipo** con el color de cada uno, y un chevron.
   - **Al tocar** una familia con varios tipos, se despliega ahí mismo: una línea por tipo (punto de color, nombre, cifra, barra por calibres). Tocar un tipo o una familia de un tipo abre la ficha.
   - Despliegue animado de 180–220 ms; sin animación con `prefers-reduced-motion`.
7. **Ordenador:** dos columnas como `V3Escritorio`.
   - Izquierda: total, reparto, evolución y familias.
   - Derecha: el cierre, «Sacar primero» (punto de color, familia, detalle «Rama Granel M 34», fecha ámbar y días) y «Últimos días» (Día · Salen · Entran · Cambios · Ajustes · Quedan).
8. **Móvil:** barra inferior con **Inicio · Parte · Movimientos · Cierre (con N/6) · Más**. Movimientos sigue a un toque, y Cierre pasa a la barra porque es la tarea de cada noche.

## D. Ficha de variedad (`ficha.html`) — como `V3Ficha`
- **Cabecera:** punto de color del tipo, nombre (nombre legible), «Tipo · envase corto», cifra enorme, y «Sale primero dd/mm · hace N días» en ámbar más las cajas de esa partida en gris.
- **Por calibre:** una fila por calibre (y por tipo si hay varios), con su cifra de 24 px y la **barra por fechas de entrada** en tonos del color del tipo. Las fechas antiguas van en ámbar en la leyenda.
- **De cuándo es:** la tabla calibre × fecha. Las columnas de fechas antiguas llevan la cabecera y las cifras en ámbar; los ceros van como «—» y hay fila de total.
- **Partidas:** filas sin tarjeta: fecha (ámbar si es antigua), origen y calibres, y a la derecha las cajas con los días (o «Hoy»).
- **Últimos días** y **Últimos movimientos** con el mismo estilo de filas. Lo anulado va tachado y en gris.
- **Acciones:** la barra flotante de cristal con Cambiar · Destrío · **Compartir** (sin cambios de lógica). En el ordenador, como hoy, a la derecha de la cabecera.
- **La imagen de Compartir** usa los mismos colores por tipo y la misma barra dibujada en Canvas.

## E. Parte (`parte.html`) — como `V3Parte`
- **Cabecera:** «Parte de la noche», fecha y total a la derecha; debajo, «Solo líneas con cajas. Lo que compartes sale completo, como el Excel.»
- **Cada familia:** nombre, total de 26 px, la **barra** (sin leyenda, por tipo o por calibre como en Inicio) y debajo **solo las líneas con cajas** (etiqueta, «sacar» en ámbar si toca, formato en gris, cifra).
  - Debajo, «Mostrar N sin stock», que despliega las vacías.
  - Las familias sin ninguna caja van en **una línea gris** («Tomate Volley · sin stock»).
- **El texto copiado y la imagen compartida no cambian**: siguen completos, como el Excel (T-047).
- **Móvil:** barra flotante con Copiar texto · **Compartir**.

## F. Animaciones (las mismas en todas las pantallas de este ticket)
Cortas, suaves al frenar (`cubic-bezier(.2,.8,.2,1)`), **nunca más de 1 s**, sin rebotes. Los datos se pueden leer y tocar desde el primer instante: la animación va por encima, nunca hace esperar. Solo CSS más un contador pequeño en JS; sin librerías.

| Qué | Cuándo | Duración |
|---|---|---|
| El total cuenta hasta su cifra (ease-out) | Al abrir Inicio, Ficha o Parte, **solo la primera vez en la sesión**; al volver, ya está | 0,7 s |
| La línea de evolución se dibuja (`stroke-dashoffset`) | Al abrir | 0,9 s |
| Las barras crecen desde la izquierda (`transform: scaleX`, origen izquierdo), escalonadas | Al abrir | 0,55 s; 70 ms entre filas, como mucho 8 filas escalonadas |
| La familia se despliega (alto y opacidad); el chevron gira | Al tocar | 0,25 s |
| La cifra que ha cambiado parpadea en ámbar un instante | Cuando llegan datos nuevos con la pantalla abierta (versión de datos distinta) | 1,2 s |
| El elemento tocado se hunde (`scale(.98)`) | Al pulsar cualquier fila o botón | 0,12 s |
| Esqueleto con brillo con la forma de la pantalla | Mientras carga | — |

- **Una sola utilidad** en `comun.html` (p. ej. `SLAnim.contar(el, valor)`, `SLAnim.aparecer(contenedor)`, `SLAnim.resaltar(el)`) que usan las tres pantallas.
- **`prefers-reduced-motion: reduce`** quita todo: el número aparece directamente, sin crecer ni parpadear.
- Animar solo `transform` y `opacity` (y el `stroke-dashoffset` de la línea), nunca anchos ni márgenes, para que vaya fluido en móviles modestos.

## Aceptación
1. **Prueba nueva (tipos):** con `PARTE_LINEAS` inventadas, `tipoDeArticulo_` devuelve el mismo tipo que hoy da el parte para cada artículo; dos líneas con el mismo `tipo` comparten color; `tipo` vacío se deriva de `etiqueta`; sin color hay uno estable; sin línea, «Otros» en gris.
2. **Prueba nueva (invariantes, 30 semillas)** con datos inventados: para cada variedad, la suma de `tipos[].cajas` = total = suma de `calibres` del tipo = stock en `STOCK_ACTUAL`, en Inicio y en Ficha. El parte da las mismas cifras que antes de este ticket.
3. **Prueba nueva (vm)** de `renderBarra`:
   - con 6 partes junta las sobrantes en «Otros»;
   - el ancho es proporcional;
   - la leyenda contiene todas las cifras;
   - lleva `role="img"` con `aria-label`;
   - una fecha antigua sale en ámbar.
4. **Prueba nueva (vm)** de Inicio y Parte con datos inventados:
   - una familia con 2 tipos pinta 2 colores y se despliega;
   - el Parte no pinta líneas con 0 cajas salvo al pulsar «Mostrar»;
   - en las pantallas de este ticket no queda ninguna clase de tarjeta (`sl2-card` u otras de tarjeta) ni ningún `style="…"` con colores o tamaños fijos (salvo los calculados en JS: anchos y colores de tipo).
5. **Contraste:** todos los colores de texto de los tokens V3 cumplen 4,5:1 sobre `#09090B`. Pruébalo con una función de contraste.
6. **Capturas con datos ficticios** en `logs/T-052/` a 360, 390 y 1280 px de Inicio (cerrado y con una familia desplegada), Ficha y Parte. Si no puedes, dilo en el informe: el director las hará en DEV.
7. **Prueba nueva (vm):** con `prefers-reduced-motion` simulado, `SLAnim.contar` deja la cifra final al momento; sin él, la cifra final es exacta al terminar (nunca se queda en un valor intermedio).
8. Nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-052/tests.txt`.

## Archivos previstos
`src/Tipos.js` (nuevo, o donde decidas para la función común), `src/ParteService.js`, `src/InicioService.js`, `src/FichaVariedadService.js`, `src/Repository.js` (cabecera de PARTE_LINEAS), `src/Código.js` (solo si cambia la función admin de líneas), `src/ui/comun.html`, `src/ui/estilos.html`, `src/ui/app.html`, `src/ui/existencias.html`, `src/ui/ficha.html`, `src/ui/parte.html`, `src/ui/buscar.html` (solo para usar la barra y el punto de color en los resultados de variedad), `docs/API_PUBLICA.md`, `DATA_MODEL.md` (columnas nuevas), `docs/GUIA_USO.md`, `test/t052_v3_tipos_barra.test.js` (nuevo), `logs/T-052/*`.

**El motor** (`MovementService`, `Libro`, `InventoryEngine`), la importación, el cierre y el cuadre **solo se usan, no se cambian**. No edites `docs/tickets/`. **Nada de datos reales**: repositorio público.

## Entrega
Trabaja seguido hasta terminar, sin informes parciales. `logs/T-052/informe.md` debe llevar:
- un resumen de 5 líneas;
- la salida de `git status` (sin `_maquetas/` ni los logs ajenos de T-008/T-009/T-024);
- la salida de `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama. No fusiones ni despliegues.
