# T-050 — Ficha de variedad y búsqueda, con el estilo premium (V2)

**Agente:** Codex (carpeta A) · **Rama:** `ticket/T-050-ficha-variedad`, desde `main` (`5a0764c`)
Sensible: no (solo lectura y pantallas; no cambia stock). Especificación: 30/11/2026. Rúbrica: A1, B6, C9-C11, D12-D15, E16-E17, F19-F21.

## Por qué
- La pregunta que más se hace en el almacén es **«¿cuánto hay de X y de cuándo es?»**, sobre todo **cuánto**. Los comerciales se la hacen al responsable varias veces al día.
- Hoy la búsqueda está escondida (un icono) y la ficha es un panel estrecho con una lista larga de partidas repetidas: para saber cuánto GG del 25/11 hay que sumar a mano, y la antigüedad no se ve.
- El responsable ha elegido el estilo **V2 premium** de las maquetas (referencia de calidad: apps financieras y de producto actuales; **no se copia el diseño de ninguna**).

## Maquetas de referencia (NO se suben al repositorio)
Están en `_maquetas/T-050/` dentro de esta carpeta, con datos reales: **primer paso de este ticket, añade `_maquetas/` a `.git/info/exclude`** y comprueba con `git status` que no aparece. Ábrelas en un navegador como referencia visual (son HTML con estilos en línea; ignora `support.js` y la etiqueta `<x-dc>`). Ninguna cifra ni nombre de ellas puede acabar en el código, las pruebas o los logs.
- `V2Inicio.dc.html` — Inicio en el móvil.
- `V2Ficha.dc.html` — ficha de Moresco en el móvil (la pantalla principal de este ticket).
- `V2Huevo.dc.html` — ficha con varias fechas (para el cuadro «De cuándo es»).
- `V2Escritorio.dc.html` — ficha en el ordenador.
- `MovilBuscar.dc.html` y `EscritorioBuscar.dc.html` — búsqueda en móvil y ordenador (estructura; el estilo es el de V2).
- `MovilCompartir.dc.html` — imagen compartida de la ficha.

## A. Estilo V2 (base para toda la app; este ticket lo aplica a las pantallas nuevas)
Añade a `src/ui/estilos.html` **tokens y clases nuevas** (sin romper las actuales; T-051 las extenderá al resto):
- Fondo `#09090B`; brillo superior suave en las pantallas de ficha: `radial-gradient` del color de la variedad al 14-20 % (nunca degradados llamativos).
- **Superficie** (`.sl2-card`): `linear-gradient(180deg,#141417,#0F0F12)`, borde `1px rgba(255,255,255,.06)`, `box-shadow: inset 0 1px 0 rgba(255,255,255,.05), 0 14px 40px rgba(0,0,0,.4)`, radio 20-22 px.
- **Cifra protagonista** (`.sl2-hero`): Geist 600, `letter-spacing:-.06em`, `font-variant-numeric: tabular-nums`; 104 px en el móvil, 128 px en el ordenador.
- **Listas sin cajas**: filas separadas por `1px rgba(255,255,255,.05)`, mucho aire (14 px vertical).
- **Antigüedad**: ámbar `#FBBF24` = **días ≥ umbral** («sacar primero»; mismo umbral que el parte, 4 por defecto, configurable como ya lo está para el parte); gris `#71757E` = al día. Nunca rojo (reservado a destrío y error). Siempre con el texto de los días al lado.
- **Icono de variedad**: cuadrado de 40 px (56 en la cabecera de la ficha), radio 12, fondo del color de la variedad al 14-18 % e inicial en el color claro. (Las fotos reales llegarán en otro ticket.)
- **Barra de cristal** (`.sl2-glass`): `rgba(22,22,26,.72)` + `backdrop-filter: blur(20px)`, borde `rgba(255,255,255,.08)`, radio 24.
- Movimiento: aparición de la ficha con deslizamiento de 180-220 ms y las cifras con un conteo breve al cargar; **todo se desactiva con `prefers-reduced-motion`**.
- Contraste ≥ 4,5:1 en todo texto (ojo con los grises sobre las superficies), texto ≥ 12 px, zonas táctiles ≥ 44 px.

## B. Ficha de variedad (pantalla nueva `src/ui/ficha.html`, sustituye al panel lateral de partidas)
API nueva **`apiObtenerFichaVariedad(grupo, options)`** (LECTURA, CONSULTA) → servicio nuevo `src/FichaVariedadService.js` que devuelve:
- `grupo`, `nombre` legible, `color`, `envase_principal` (texto corto), `total`, `sale_primero` (fecha de la partida viva más antigua) y `dias`, `umbral_dias`, `actualizado` (hora del dato).
- `calibres`: una entrada por **categoría + calibre** (orden T-039: categoría I antes que II; GGG, GG, G, M…), con `cajas` y `por_dia: [{fecha, cajas, dias}]`.
- `matriz`: `fechas` (días de entrada con stock vivo, de la más antigua a la más nueva) y `filas` (una por calibre) con las cajas de cada cruce, más totales por fecha y por calibre.
- `partidas_por_dia`: partidas vivas agrupadas por día de entrada: `fecha`, `dias`, `origen` (proveedor; si la partida la creó un ajuste o un cuadre, «Ajuste del cuadre»; si un cambio de caja, «Cambio de caja»), `cajas` y `calibres: [{calibre, cajas}]`. Tocar una abre el detalle de partida que ya existe.
- `ultimos_dias`: las mismas filas de T-049 (día de operación con `diaOperacionMovimiento_`), **solo de esta variedad**: entran, salen, cambios y cuadre, quedan; y una línea corta de qué fue el cambio si lo hubo («G → M 18»).
- `movimientos`: los 5 últimos de la variedad, con nombre del cliente o proveedor, calibre, cajas con signo y fecha (marca «fecha de entrega» como en T-049).

**Pantalla** (como `V2Ficha` en móvil y `V2Escritorio` en ordenador):
1. Arriba: volver, hora del dato, compartir.
2. Cabecera centrada en móvil (icono, nombre, envase) y **la cifra total enorme**, con el chip ámbar o gris «Sale primero dd/mm · hace N días».
3. **Por calibre**: tarjetas con la cifra grande y su barra partida por antigüedad, y el texto («todo del 25/11», «213 del 25/11 + 13 hoy»).
4. **De cuándo es**: el cuadro calibre × día; la columna con días ≥ umbral en ámbar; en el móvil, si hay más de 3 fechas, desplazamiento horizontal dentro de la tarjeta.
5. **Partidas** como línea de tiempo (la que sale primero arriba).
6. **Últimos días**: línea de evolución fina y la tabla.
7. **Acciones**: en el móvil, barra flotante de cristal con Cambiar · Destrío · **Compartir** (principal); en el ordenador, los tres botones a la derecha de la cabecera. Cambiar y Destrío abren las pantallas que ya existen con la variedad elegida.
- En el ordenador: dos columnas (calibres y cuadro a la izquierda; partidas y días a la derecha), contenido hasta 1.120 px de ancho, sin paneles estrechos.
- Esqueleto con la forma de la ficha mientras carga (nunca pantalla en blanco).

**Compartir ficha**: imagen como `MovilCompartir` (nombre, hora, total, una fila por calibre con su fecha más antigua, «Sale primero …») más un texto corto. Reutiliza el dibujo en Canvas, el reparto en varias imágenes y la secuencia Compartir → copiar → descargar de T-047; no dupliques ese código: extrae lo común a una función compartida si hace falta.

## C. Búsqueda
- `OperacionesService.buscar` añade a cada variedad `sale_primero`, `dias` y `calibres` (cajas por calibre), y un grupo nuevo **`calibres`** (variedad + calibre con cajas y fecha más antigua). Lo demás (partidas, albaranes, cambios) sigue igual.
- **Móvil**: en Inicio, campo grande de búsqueda arriba (como `V2Inicio`) y accesos rápidos a las 3 últimas variedades consultadas (guardadas en el dispositivo). Al escribir: resultados agrupados (Variedad como tarjeta grande con total y calibres; Calibres; Albaranes), coincidencia subrayada, **Intro abre la primera variedad**.
- **Ordenador**: tecla **`/`** abre la búsqueda en una capa centrada (como `EscritorioBuscar`) desde cualquier pantalla (no si el foco está en un campo de texto); flechas para moverse, Intro abre, Esc cierra. El atajo se registra en la propia pantalla, no como manejador global que interfiera con los campos.

## D. Inicio (solo lo necesario para llegar a la ficha)
- Campo de búsqueda grande arriba (móvil) y la fila de cada variedad con: icono, nombre, línea corta de calibres («GG 167 · G 226 · M 45»), total y **barra fina de antigüedad** por días. Tocar la fila abre la ficha.
- Se mantienen la línea y la tabla de días de T-049 y el resto de Inicio. El restyling completo de Inicio va en T-051.

## Aceptación
1. **Prueba nueva (invariantes, 30 semillas)** con partidas inventadas en varios días, calibres y categorías, salidas, cambios y cuadres: para cada variedad, `total` = suma de `calibres` = suma de la `matriz` = suma de `partidas_por_dia` = stock de esa variedad en `STOCK_ACTUAL`; cada `por_dia` suma su calibre; `sale_primero` = fecha mínima de las capas vivas; `ultimos_dias` encadena (`quedan(d) = quedan(d−1) + entran − salen + cambios`) y `quedan(hoy)` = `total`.
2. **Prueba nueva:** antigüedad: con umbral 4, una partida de hace 4 días va en ámbar (`aviso: true`) y una de 3 no; cambiar el umbral cambia el resultado.
3. **Prueba nueva:** una partida creada por un cuadre sale como «Ajuste del cuadre»; una de un cambio de caja, como «Cambio de caja».
4. **Prueba nueva:** `buscar('mor')` (con datos inventados equivalentes) devuelve la variedad con sus calibres y el grupo `calibres`; buscar sin coincidencias devuelve listas vacías; sin acentos y sin distinguir mayúsculas.
5. **Prueba nueva:** `apiObtenerFichaVariedad` sin sesión → «Acceso no autorizado»; con rol CONSULTA → permitido.
6. **Velocidad:** `obtenerFichaVariedad` en DEV ≤ 2 s con la caché de T-045 (mide con el mismo método que `adminMedirVelocidad` y anótalo en el informe; si no puedes medir en DEV, dilo).
7. Capturas con **datos ficticios** en `logs/T-050/`: ficha a 390 y a 1280 px, ficha con 4 fechas, búsqueda en móvil y en ordenador, imagen compartida. Sin desplazamiento horizontal a 360 px.
8. Apps Script: nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-050/tests.txt`.

## Archivos previstos
`src/FichaVariedadService.js` (nuevo), `src/Código.js`, `src/Seguridad.js`, `src/OperacionesService.js` (solo `buscar`), `src/ParteService.js` (solo si extraes el dibujo común de la imagen), `src/ui/ficha.html` (nuevo), `src/ui/buscar.html`, `src/ui/app.html`, `src/ui/existencias.html`, `src/ui/estilos.html`, `src/ui/parte.html` (solo si extraes lo común de compartir), `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`, `DATA_MODEL.md` (si cambia algo de datos), `test/t050_ficha_variedad.test.js` (nuevo), `docs/tickets/T-050-ficha-variedad-busqueda.md`, `logs/T-050/*`.

**El motor** (`MovementService`, `Libro`, `InventoryEngine`), la importación y el cuadre **solo se usan, no se cambian**. **Nada de datos reales** (las maquetas se quedan fuera del repositorio).

## Entrega
`logs/T-050/informe.md`: resumen de 5 líneas, la medida de velocidad, `git status` (sin `_maquetas/`), `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido o fuera de «Archivos previstos» (si no hay ninguno, dilo explicando por qué).
