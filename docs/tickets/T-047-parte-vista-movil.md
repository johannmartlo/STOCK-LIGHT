# T-047 — Parte de la noche como la «VISTA MÓVIL» del Excel, en imagen para WhatsApp

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-047-parte-vista-movil`, desde `main` **después de fusionar T-046**
Sensible: **NO** (solo lectura y presentación). Especificación: 29/11/2026. Rúbrica: B6, C9, C11, D12, E16.

## Por qué
- El parte actual (T-029/T-041) es una lista larga con nombres completos de Hispatec («Huevo de Toro Rojo I GG · Madera 40x30x11 Tomates de Autor») y una línea «Sale primero» por familia. El responsable: «no me convence nada; por WhatsApp va a ser mucha información desordenada».
- Hoy el responsable manda **capturas de la hoja «VISTA MOVIL» de su Excel**. Esa hoja es la referencia: **por familia, una línea por artículo y categoría (sin calibres), cajas disponibles, subtotal por familia y gran total**. Ejemplo (estructura; las cifras son orientativas):

```
GRAN TOTAL ALMACÉN                          4.161
TOMATE JAPONÉS
  Primagusto 6x350          6x350g            282
  Rosa Sabor II             Cat. II           429
  TOTAL TOMATE JAPONÉS                        711
HUEVO DE TORO
  Huevo de Toro Rojo        Cat. I            567
  Huevo de Toro Rojo        Cat. II           165
  TOTAL HUEVO DE TORO                         732
CARREFOUR
  Tomate Cocktail           Programa Carrefour  2
  Tomate Azul               Programa Carrefour 84
  TOTAL CARREFOUR                              86
```
- El responsable: la app se ve bien; «si luego lo tiramos por tierra mandando un WhatsApp genérico o pantallazos, pierde sentido».

## Decisión
1. **El parte tiene la estructura de la VISTA MÓVIL.** Los calibres no salen en el parte (se consultan en la app).
2. **Se comparte como imagen dibujada por la app** (con el diseño de la app, pensada para la pantalla de un móvil) **más un texto corto** buscable en el chat.

## Reglas
1. **Líneas del parte configurables** (hoja nueva `PARTE_LINEAS`: `familia, orden, etiqueta, formato, articulo_contiene, envase_contiene, categoria, activo`):
   - cada combinación artículo + caja del stock se asigna a **la primera línea** de su familia cuyas condiciones cumple (texto contenido, sin mayúsculas ni tildes; condición vacía = cualquiera; `categoria` = I, II, EXTRA… según `CalibreCategoria`);
   - lo que no case con ninguna línea va a una línea «Otros» de su familia y genera un aviso en la pantalla (nunca se pierde ni se oculta stock);
   - `adminConfigurarLineasParte(lista)` (ADMIN, editor) carga la configuración. **Los nombres reales los carga el director técnico en DEV con una función temporal; nunca en el repositorio.**
   - Sin configuración, el parte agrupa por familia y por artículo sin calibre (nombre legible de T-041 sin el calibre) y por categoría: debe salir razonable sin configurar.
2. **Servicio** `ParteService.obtenerParteMovil()` → `{ fecha, hora, total, familias: [{ nombre, total, lineas: [{ etiqueta, formato, cajas }] }], sacar_primero: [{ familia, fecha, dias }], avisos }`.
   - Familias en el orden de AGRUPACIONES y líneas en el `orden` configurado.
   - **Las líneas a 0 se muestran en gris** (igual que el Excel, para que se vea que no hay); las familias enteras a 0 se pueden ocultar con la propiedad `PARTE_OCULTAR_FAMILIAS_VACIAS` = `SI` (por defecto `NO`).
   - `sacar_primero`: una sola lista con las familias cuya partida más antigua tiene **4 días o más** (umbral en la propiedad `PARTE_DIAS_AVISO`, por defecto 4).
3. **Pantalla Parte** (`src/ui/parte.html`), rehecha:
   - vista previa de la tarjeta tal como se compartirá (ancho de móvil, 390 px);
   - cabecera: «STOCK · dd/mm · HH:MM» y gran total; por familia: nombre, subtotal y sus líneas (etiqueta a la izquierda, formato en gris, cajas a la derecha en mono); al final «⚠ Sacar primero: …» si hay;
   - botón principal **«Compartir»**:
     - si el navegador ofrece `navigator.share` con archivos (móvil): comparte **la imagen PNG y el texto corto** (WhatsApp aparece en la lista);
     - si no (ordenador): **copia la imagen** al portapapeles (`ClipboardItem`) para pegarla en WhatsApp Web, y aparte el botón «Copiar texto»;
     - si el navegador no deja ninguna de las dos (el iframe de Apps Script puede bloquearlas): botón **«Descargar imagen»** y aviso claro. **Comprueba los tres casos** y di en el informe cuál funcionó en Chrome de escritorio.
   - Al compartir, copiar o descargar se marca el paso «Enviar el parte» del cierre (T-043).
4. **Imagen:** se dibuja en el navegador con **Canvas** (sin librerías externas), a 2× para que se vea nítida, con los tokens de color de `estilos.html` (fondo oscuro, cifras en mono, gris para ceros, ámbar para «Sacar primero»). Alto variable según el contenido; si pasa de ~2.400 px, se parte en dos imágenes.
5. **Texto corto** (para acompañar a la imagen y para buscar en el chat):
   ```
   Stock 29/11 · 18:40 · 4.258 cajas
   ⚠ Sacar primero: Moresco y Azul (23/11, 6 días)
   ```
   «Copiar texto» sigue existiendo y copia **también** el detalle por familia en formato VISTA MÓVIL (una línea por familia con su total y debajo sus líneas con cajas > 0), por si alguien prefiere texto.
6. **Correo de las 21:00** (T-029): mismo contenido y estructura en HTML (tabla por familias); la imagen no hace falta en el correo.

## Aceptación
1. **Prueba nueva:** con una configuración de líneas inventada, cada combinación del stock cae en una sola línea; la suma de las líneas de cada familia = su total; la suma de las familias = gran total = stock total.
2. **Prueba nueva:** una combinación que no casa con ninguna línea va a «Otros» y genera aviso; nada se pierde.
3. **Prueba nueva:** sin configuración, salida agrupada por artículo y categoría sin calibres.
4. **Prueba nueva:** `sacar_primero` con umbral 4 días: incluye una familia con partida de 6 días y excluye una de 2.
5. **Prueba nueva:** texto corto y texto largo con el formato indicado (fecha, hora, total con punto de miles).
6. **Prueba nueva (interfaz):** `parte.html` tiene el botón Compartir con las tres ramas (share, portapapeles, descarga) y marca el paso del cierre; no hay colores ni tamaños sueltos en `style="…"`.
7. `adminConfigurarLineasParte` sin ser propietario → «reservada al administrador». Apps Script: nada de campos de clase (t045b).
8. Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-047/tests.txt`. Capturas de la vista previa a 390 px y 1280 px en `logs/T-047/` **con datos inventados**.

## Archivos previstos
`src/ParteService.js`, `src/Repository.js` (hoja `PARTE_LINEAS`), `src/Código.js`, `src/ui/parte.html`, `src/ui/estilos.html` (clases `.sl-parte-*` al final), `src/CierreService.js` (solo si hace falta para la marca), `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`, `DATA_MODEL.md`, `test/t047_parte_vista_movil.test.js` (nuevo), `docs/tickets/T-047-parte-vista-movil.md`, `logs/T-047/*`.

**No toques** el motor, `importacion/` ni el cuadre. **Nada de datos reales.**

## Entrega
`logs/T-047/informe.md`: resumen de 5 líneas, qué forma de compartir funcionó en Chrome de escritorio, `git status`, `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido.
