# T-088 — Pasar la foto de una hoja de muelle y ver lo que está escrito

**Estado:** redactado el 16/12/2026. Se lanza **cuando T-085 esté fusionado**.
**Rama:** `ticket/T-088-leer-foto-de-hoja` desde `main` = el hash que quede tras fusionar T-085. Referencias de línea tomadas en `7fdc32b` (rama de T-085).
**Sensible:** no. No escribe en ninguna hoja, no toca stock y no llama a la IA.

## Por qué

El muelle empieza el 17/12 a apuntar las entradas en hojas de papel con casillas y código QR. El responsable quiere que la app lea la foto, como ya hace Claude a mano. Se hace en tres pasos, y **este ticket es solo el primero**:
1. **T-088 (este):** el navegador endereza la foto, encuentra lo que está escrito y enseña cada número recortado.
2. Ticket siguiente: Claude lee los números de esos recortes y el servidor los comprueba.
3. Después: proponer la entrada y compararla con Hispatec.

Sirve para probar el lector con fotos y móviles de verdad antes de gastar en IA.

## Lo que ya existe (no lo rehagas)

**El lector ya está hecho y probado. Está en tu carpeta, sin añadir a git:**
- `src/ui/lector-hojas.html` (347 KB): un `<script>` con jsQR 1.4.0 (Apache-2.0), las posiciones de 13 hojas y el lector. **Archivo generado: no lo edites, no lo formatees y no escribas otro.** Si encuentras un fallo, ponlo en «Dudas».
- `test/t088_lector_hojas.test.js` y `test/fixtures/hojas/` (2 hojas inventadas y `esperado.json`): 5 pruebas, unos 2 s.

Al ejecutarlo define tres globales:

```js
window.LectorHojas.leer(imageData, window.PLANTILLAS_HOJAS, window.jsQR)
// Bien:
{ ok: true, codigo: 'HTORO-v9',
  filas: [{ fila: 1, producto: 'Rojo GGG', leer: ['CAJAS MADERA TDA','KG BRUTOS'], x: [], pale: 'EURO', avisos: [] }],
  recortes: [{ id: 'f1c1', r: [x, y, ancho, alto] }],   // id: f<fila>c<columna>, cab<n> (cabecera) o sigue
  hoja: { data, width, height } }                        // la foto ya enderezada
// Mal:
{ ok: false, error: 'No leo el código QR. …' }
```
**Los rectángulos `r` van en unidades de plantilla:** multiplícalos por `LectorHojas.K` (3) para tener píxeles de `hoja`. `PLANTILLAS_HOJAS[codigo].cols[<columna>]` es el nombre de la columna.

**En la app:**
- `include_` (`src/Código.js`, ~l.3004): devuelve el contenido de un parcial.
- `apiObtenerFiabilidad` (~l.4684): modelo de API de lectura con sesión y permiso.
- `mostrarVista` (`src/ui/app.html`, ~l.765), `inyectarAccesoFiabilidad` (~l.951) y `src/ui/fiabilidad.html`: modelo de pantalla nueva con su entrada en el menú de escritorio y en «Más».
- `window.SLBridge.call(...)`: única forma de llamar al servidor.

## Qué hay que hacer

### A. Servidor
1. `apiObtenerLectorHojas()`: con `exigirSesionApi_()`, rol mínimo **ENCARGADO** en `PERMISOS_API` y clasificada LECTURA en `docs/API_PUBLICA.md`. Devuelve `{ codigo: <contenido sin las etiquetas script> }`, usando `include_('ui/lector-hojas')`.
2. **No** incluyas `lector-hojas.html` en `Index.html`: pesaría en cada arranque. Se pide solo al abrir la pantalla por primera vez.
3. Nada más en el servidor. La foto **no se envía ni se guarda** en ningún sitio.

### B. Pantalla «Leer hoja» (`src/ui/leer-hoja.html`, nueva)
1. Entrada «Leer hoja» en el menú de configuración de escritorio y en «Más» del móvil, para ENCARGADO y ADMIN. Subtítulo en «Más»: «Foto de una hoja del muelle».
2. Cabecera fija: «**En pruebas.** Esta pantalla no cambia las existencias.»
3. Dos botones: **Hacer foto** (`<input type="file" accept="image/*" capture="environment">`) y **Elegir foto** (igual, sin `capture`). Al acabar, «Leer otra hoja». Elegir dos veces el mismo archivo tiene que funcionar.
4. Al abrir, se pide el lector una sola vez y se ejecuta creando un `<script>` con `textContent`. Si falla, mensaje y botón «Reintentar».
5. **Preparar la imagen:** `createImageBitmap(file, { imageOrientation: 'from-image' })`, y si no existe o falla, `<img>` con `URL.createObjectURL`. Se reduce a **2.600 px** de lado mayor (los iPhone fallan con lienzos muy grandes) y se lee con `getImageData`.
6. Antes de leer se pinta «Leyendo la hoja…» y se deja al navegador dibujarlo (dos `requestAnimationFrame`), porque la lectura ocupa de 1 a 5 s. Botones desactivados mientras tanto.
7. **Resultado correcto:**
   - Arriba: código de la hoja y «N filas escritas».
   - Por cada fila de `filas`, una tarjeta: «Fila 1 · Rojo GGG», y por cada recorte suyo, el nombre de la columna y **la imagen del recorte** (tomada de `hoja`, 56 px de alto o más, sin deformar). Después el palé («Palé: EURO») y las X (`x`), si hay.
   - Los `avisos`, en ámbar. Si falta el palé en una hoja de entrada: «Palé sin ver claro».
   - Recortes de cabecera (`cab…`) juntos y en orden, bajo «Cabecera». `sigue`, bajo «¿Sigue en otra hoja?».
   - Al final, plegada, la hoja enderezada completa.
8. **Resultado con error:** el texto de `error` y debajo: «Pon la hoja plana, con las cuatro esquinas negras dentro de la foto y sin sombras.» Botón para repetir.
9. No se pide ni se enseña ningún número leído: la pantalla **solo muestra recortes**. No inventes campos, totales ni botón de confirmar.
10. Al salir o leer otra, libera los lienzos y las `objectURL`.
11. Zonas táctiles de 48 px o más; sin desplazamiento horizontal a 360 px; estilo `sl3-*` existente y textos con el vocabulario de T-085. Todo texto que venga del lector se escapa o se pone con `textContent`.

## Aceptación

Pruebas nuevas en `test/t088_leer_hoja.test.js`, además de la que ya tienes (que **no se modifica**):
1. `apiObtenerLectorHojas`: sin sesión → «Acceso no autorizado»; con CONSULTA → permiso denegado; con ENCARGADO devuelve código sin etiquetas `script` y que, al ejecutarlo, define las tres globales.
2. `Index.html` incluye `ui/leer-hoja` y **no** `ui/lector-hojas`.
3. La pantalla no llama a ninguna API aparte de `apiObtenerLectorHojas`, y ni la foto ni los recortes aparecen en ninguna llamada. El lector se pide una sola vez aunque se lean tres hojas.
4. Un recorte `r` se dibuja con las coordenadas multiplicadas por `LectorHojas.K`.
5. Un error del lector, una imagen rota y un archivo que no es imagen enseñan mensaje, sin excepción y con los botones otra vez activos.
6. El stock no cambia: ninguna escritura en hojas al usar la pantalla.

Generales:
- `node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos. Ninguna prueba existente se debilita. Si una cuenta archivos, pantallas o API, solo se amplía la lista, y va en «Dudas».
- Capturas en `logs/T-088/` a 360 px y 1280 px: vacía, leyendo, resultado y error. Para el resultado usa las hojas inventadas de `test/fixtures/hojas/` (formato: ancho y alto en 4 bytes cada uno, little-endian, y un byte de gris por píxel, todo en gzip).
- **Ninguna foto real** en el repositorio, en las pruebas ni en las capturas.

## Archivos previstos

- Ya en la carpeta, añádelos en el primer commit tal cual: `docs/tickets/T-088-leer-foto-de-hoja.md`, `src/ui/lector-hojas.html`, `test/t088_lector_hojas.test.js`, `test/fixtures/hojas/entrada_htoro.gris.gz`, `test/fixtures/hojas/carga_v8.gris.gz`, `test/fixtures/hojas/esperado.json`.
- Nuevos: `src/ui/leer-hoja.html`, `test/t088_leer_hoja.test.js`.
- Cambian: `src/Código.js` (una API y su exportación), `src/Seguridad.js` (una línea en `PERMISOS_API`), `src/Index.html` (un `include_`), `src/ui/app.html` (vista y entradas de menú), `src/ui/estilos.html`, `docs/API_PUBLICA.md`, `docs/GUIA_USO.md` (un párrafo), `.gitattributes` (`*.gz binary`).

Sin dependencias nuevas, sin CDN y sin llamadas a internet. Los nombres de producto que hay dentro de las plantillas son los impresos en el papel: no son reglas de negocio y no se usan para calcular nada.

## Entrega

`logs/T-088/informe.md` con resumen de 5 líneas, salida de las pruebas, `git status`, `git log --oneline -8` y **«Dudas»** (todo cambio no pedido o fuera de la lista). Commit y push de la rama. **No fusionar ni desplegar.**

## Pasos tras desplegar (los guía Claude)
1. El responsable abre «Leer hoja» en el ordenador y en el móvil, y pasa fotos reales de los mozos.
2. Dice qué filas faltan o sobran. Claude corrige el lector y entrega otro `lector-hojas.html`.
