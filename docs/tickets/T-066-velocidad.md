# T-066 — Velocidad: cambiar de pantalla al instante

**Agente:** Antigravity · **Carpeta:** A · **Rama:** `ticket/T-066-velocidad`, desde `main` **con T-065 fusionado** (comparte `app.html`).
Sensible: **alta**. Toca la sesión (seguridad) y las cachés: **nunca puede enseñarse un stock viejo como actual ni aceptarse una sesión revocada.**
Especificación: 03/12/2026, 20:50.

## Por qué
El responsable mide **3-5 segundos o más entre pantallas** en DEV. Con eso la app no se siente premium, aunque el diseño lo sea. La app es una sola página: **cambiar de pantalla no necesita al servidor**. Lo lento es que cada pantalla pide sus datos al entrar (`google.script.run` → `apiLlamar` → validar sesión → leer varias hojas → calcular).

Objetivos:

| Momento | Objetivo |
|---|---|
| Cambiar a una pantalla ya visitada (o precargada) | **Pintada en < 150 ms**, con sus datos |
| Datos frescos tras un cambio en el servidor | En pantalla en **< 1,5 s**, sin bloquear |
| Abrir la app | Contenido útil en **< 1 s** desde la foto local (T-065); datos frescos cuando lleguen |
| Guardar algo | El botón responde **al momento** («Guardando…»); la pantalla se actualiza con la respuesta **sin una segunda llamada** |

## 0. Medir primero
- **Servidor:** `apiLlamar` ya escribe `[tiempo] <api> <ms> lecturas=<n>`. Añade a la respuesta de cada API de lectura `meta: { ms, lecturas, version_datos }`.
- **Cliente:** registra en `window.SL_TIEMPOS` cuánto tarda cada pantalla, desde el clic hasta pintar con datos, y si salió de la memoria o del servidor.
- **Informe:** tabla antes y después por pantalla (Inicio, Movimientos, Parte, Cierre, Resumen de la noche, Ficha, Cambiar, Ajustes) con ms del servidor y lecturas de hoja, medidas con los mocks (lecturas) y con tus capturas automáticas (tiempo de pintado con respuestas simuladas de 1.500 ms). Las cifras reales en DEV las mide el director técnico después del despliegue.

## 1. Datos en el navegador: pintar primero, actualizar después
1. **Almacén único en el cliente** (`SL.datos`): por pantalla, la última respuesta y su `version_datos`. Copia en `localStorage` (con `try/catch` y la versión del esquema en la clave) para que sobreviva a recargas.
2. **Al cambiar de pantalla:**
   - se pinta **al instante** con lo que haya en el almacén;
   - si no hay nada, se pinta el esqueleto;
   - después, en segundo plano, se pregunta al servidor;
   - si la versión no ha cambiado, no se repinta;
   - si ha cambiado, se repinta **sin saltos** (misma altura, sin parpadeo).
   - Un indicador discreto «Actualizando…» solo mientras dura la consulta.
3. **Precarga al abrir:** una API nueva **`apiArranque()`** (LECTURA, `CONSULTA`, `exigirSesionApi_`, `PERMISOS_API`) devuelve en **una sola llamada**:
   - los datos de Inicio, el Parte de la última noche, el estado del Cierre de hoy, el Resumen de la última noche y los movimientos de hoy;
   - `version_datos`.

   Para un usuario `CONSULTA` sin cierre, sin Cierre ni Resumen. Las demás pantallas se precargan en segundo plano después de pintar Inicio, sin bloquear.
4. **Al volver a una pestaña o ventana** (`visibilitychange`) se comprueba la versión. Solo se piden datos si ha cambiado.

## 2. Servidor: responder barato
1. **«Sin cambios» casi gratis:** las API de lectura aceptan `version_conocida`. Si coincide con `DATOS_VERSION` (una propiedad, sin leer hojas), devuelven `{ sin_cambios: true, version_datos }` **sin leer ninguna hoja**, salvo la validación de sesión (punto 2.3).
2. **Resúmenes preparados:** igual que el Inicio de T-065, guarda en `CacheService` (troceado y con clave que incluye `DATOS_VERSION`) el resultado de Parte, Cierre de hoy, Resumen de la noche y movimientos de hoy. Se calculan en la primera petición tras un cambio y después se sirven de la caché.
   - **La clave lleva siempre `DATOS_VERSION`**, así que un dato viejo no se puede servir nunca.
   - Respeta el rol: la caché de un rol no se sirve a otro.
3. **Sesión sin leer USUARIOS en cada llamada:** hoy `validarSesion` lee la hoja USUARIOS en cada petición. Guarda en `CacheService`, durante **60 s como máximo**, `{ id_usuario, activo, rol, version_credenciales }`. Además:
   - **desactivar un usuario, cambiar su rol, su PIN o sus credenciales, o cerrar sesión, borra esa entrada al momento**;
   - y además sube un contador global `SESIONES_VERSION` que forma parte de la clave, así que una revocación nunca espera los 60 s.
4. **Lecturas de hoja:** el repositorio lee cada hoja **una sola vez por petición** (comprueba que ya es así; si no, corrígelo). Movimientos de hoy no debe leer toda la historia si se puede evitar (por ejemplo, leyendo solo las últimas N filas, que van ordenadas por fecha de alta). Si no es seguro, déjalo y dilo en «Dudas».

## 3. Escrituras: respuesta inmediata y sin segunda llamada
- Al pulsar, el botón pasa a «Guardando…» al momento y se desactiva para evitar el doble envío.
- Toda API de escritura que cambie stock devuelve, junto a su resultado, `version_datos` y los datos actualizados de la pantalla donde estás (y de Inicio). El cliente los mete en el almacén y repinta **sin otra llamada**.
- Si falla, el botón vuelve a su estado con el error y su causa (regla 8), y nada queda a medias en pantalla.

## 4. Fuera de alcance
- Sacar la interfaz de Apps Script.
- Cambios de diseño (T-065).
- La lógica de negocio.

## Archivos previstos
`src/ui/app.html`, `src/Index.html`, `src/Código.js`, `src/Seguridad.js`, `src/Repository.js`, `src/InicioService.js`, `src/ParteService.js`, `src/CierreService.js`, `src/ResumenNocheService.js`, `docs/API_PUBLICA.md`, `test/`. Cualquier otro, en «Dudas».

## Aceptación
1. **Nunca un dato viejo:** en 30 semillas aleatorias de escrituras (importaciones, cambios, ajustes, anulaciones y confirmaciones de órdenes), después de cada una:
   - la respuesta de cada API de lectura (con y sin caché) coincide exactamente con el cálculo directo sin caché;
   - `version_datos` ha subido.
2. **«Sin cambios»:** con `version_conocida` igual a la actual, la API responde `sin_cambios` con **0 lecturas de hoja** de datos (el contador `lecturas` lo demuestra).
3. **Sesión:**
   - un usuario desactivado, con el rol cambiado, con credenciales nuevas o con la sesión cerrada **es rechazado en la siguiente llamada**, aunque su sesión esté en la caché;
   - una sesión válida no lee USUARIOS en la segunda llamada dentro de los 60 s;
   - las pruebas de seguridad existentes siguen en verde.
4. **Roles:** un `CONSULTA` nunca recibe datos preparados para ADMIN o ENCARGADO (por ejemplo, el Cierre).
5. **`apiArranque`:** sin sesión → «Acceso no autorizado»; con sesión devuelve todos los bloques del punto 1.3, y cada uno coincide con su API individual.
6. **Cliente, prueba con el navegador sin cabeza** y respuestas del servidor simuladas con 1.500 ms de retraso:
   - cambiar a una pantalla ya visitada la pinta en **< 150 ms** con los datos guardados;
   - al llegar datos nuevos se repinta sin cambiar la altura de la página más de 4 px.
7. **Escrituras:** tras un cambio confirmado, la pantalla y el Inicio se actualizan sin ninguna llamada extra de lectura (cuenta las llamadas en la prueba).
8. `node test/run_all.js` con 0 fallos. Ninguna prueba existente se debilita.

## Informe
`logs/T-066/informe.md` con la tabla antes y después de la medición 0, `git status`, `git log --oneline -5` y «Dudas». Sube la rama. **No fusiones en main.**
