# T-069 — Inicio a 9: la referencia, tal cual

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-069-inicio-premium`, desde `main` **con T-067 fusionado** (`c2777b6` o posterior).
**Referencia (manda sobre cualquier ticket de diseño anterior para el Inicio):** `docs/tickets/T-069-referencia-inicio.dc.html`. Es la pantalla de ordenador y de móvil en un solo archivo, con los datos reales de DEV del 07/12 a las 17:22. Aprobada por el responsable el 07/12/2026 a las 21:40.
Sensible: **baja** en datos (no cambia el stock), **alta** en lo visual.

## Cómo leer la referencia
- Es un componente de diseño (`.dc.html`):
  - el HTML va dentro de `<x-dc>`, con huecos `{{…}}`, bucles `<sc-for>` y condiciones `<sc-if>`;
  - los estilos, en `<helmet><style>` y en los `style="…"`;
  - los cálculos, en la clase `Component` del final.
  **No se copia tal cual:** se traslada a la app.
- **Valores exactos** (tamaños, pesos, espaciados, colores, radios, duraciones y curvas de animación): los de la referencia. Pásalos a variables de `estilos.html` cuando sean de la app (fondo, texto, líneas, ámbar). Los colores de tipo vienen del servidor.
- **Cálculos que se reutilizan tal cual:**
  - `mono()`: curva monótona para la línea;
  - las posiciones del punto y de la columna del día, en %;
  - las alturas de las barras espejo;
  - el ancho de las barras de variedad;
  - la cuenta del día.
- **Datos:** en la referencia van escritos a mano (`SERIE`, `VARS` y `SACAR`); en la app salen de `apiArranque` / `InicioService`, sin peticiones nuevas.
- El **diseño adaptable** de la referencia usa `@container` en `.sl` (≤ 760 px). En la app puede ser `@media` sobre el ancho de la ventana, con el mismo resultado.

## Por qué no llegamos al 9 con T-063 y T-065 (comprobado en el código de `main` `dea8549`)
1. **Las barras no son proporcionales.** `renderFamiliaV3` reparte los tramos con `flex` en el 100 % de la pista: Japonés (9 cajas) y Naturfresh POOL (558) tienen la misma barra. Incumple la regla 22 de la rúbrica (largo = cajas).
2. **No hay movimiento.** Desde T-066 casi siempre se pinta desde caché, y esa pintura lleva `sinAnim: true`: el usuario no ve nunca la animación.
3. **Los colores no siguen la paleta.** Los colores guardados de los tipos ganan a `PALETA_TIPOS_V3_`: Rama Granel `#F2553D` (el rojo de error, prohibido por la regla 20), Bola Cambios `#E8894A` (pegado al ámbar), y Rosa 500 y Rosa EPS 104 con el mismo `#F2A5B5`.
4. **La pantalla no cuenta nada.** Falta la cuenta del día; el gráfico no tiene escala, ni entradas, ni salidas; «Más antigua: 07/12 · hoy» es relleno; lo que hay que sacar primero queda escondido arriba.
5. **Se verificó contra el texto del ticket, no contra una imagen.** Esta vez la aceptación compara capturas con la referencia.

## Qué hay que construir (todo está en la referencia)
1. **Total con la cuenta del día.**
   - Número grande: 132 px en el ordenador y 84 en el móvil; peso 650, `letter-spacing −0.055em`, `opsz 32`. Al lado, la variación respecto a ayer.
   - Debajo, la cuenta: Ayer · Entran · Salen · Confección · Ajustes · Ahora.
     - Cada término con su cifra (regla 8b), y «—» cuando es 0.
     - En Entran, «sin importar» cuando el día es posterior a `importado_hasta.compras`.
     - En Ajustes de hoy, una nota corta con el motivo dominante si lo hay (por ejemplo, «cuadre Excel» para ANCLAJE).
   - **Una sola hora del dato:** «Datos de las 17:22 · compras hasta el sábado 5».
2. **Gráfico de la campaña** (`serie_campana`, máximo 14 días):
   - área con degradado, línea suave (monótona, `mono()`) y líneas de escala de 2.000 en 2.000 con su cifra;
   - debajo, barras espejo: arriba lo que entra y abajo lo que sale, en neutros;
   - cada día es un `<button>`: al pasar el ratón, enfocarlo con el teclado o tocarlo, el total (animado), la variación y la cuenta pasan a ese día; al sacar el ratón vuelven a hoy, y al pulsar el día se queda fijo;
   - «Volver a hoy» deshace;
   - columna del día marcada y punto que se desplaza.
3. **Por variedad:**
   - barra de **largo = cajas / cajas de la variedad mayor**, sobre una pista tenue, con tramos por tipo (máximo 4) y la cifra a la derecha;
   - debajo de la cifra, la antigüedad:
     - «de hoy» si todo entró hoy;
     - «desde 04/12»;
     - en **ámbar**, «desde 24/11 · 13 días» si llega al umbral;
   - la fila se abre en el sitio, con altura animada, y enseña las partidas en orden FIFO: entrada y días, artículo · envase legibles, origen (proveedor, «Cambio de confección» o «Cuadre del dd/mm») y «quedan X de Y». Al final, el enlace a la ficha;
   - orden Habitual o Antigüedad.
4. **Sacar primero** (columna derecha en el ordenador; **encima** de las variedades en el móvil): las 4 partidas activas más antiguas de todo el almacén, con tipo, variedad, cajas y fecha · días (en ámbar desde el umbral). Al pulsar una, abre su variedad. Debajo, «Ver variedades por antigüedad».
5. **Pendiente:** deudas de la noche, albaranes cambiados en Hispatec y cierre de hoy, cada uno con su acción. **Sustituye** a la franja de avisos de arriba (`inicioAvisosBar`).

## Movimiento (regla 15 incluida)
- **Primera pintura de la sesión** (`sessionStorage`, con `try/catch`), venga de la caché o no:
  - el total sube contando (1,1 s, con salida exponencial de grado 4);
  - el gráfico se descubre con `clip-path` de izquierda a derecha (1,2 s);
  - las barras espejo crecen escalonadas (35 ms entre días);
  - las filas suben 12 px, con 70 ms entre ellas;
  - las barras de variedad crecen desde la izquierda (1 s).
- **Después, en la misma sesión:** sin animación de entrada, pero **si cambia un número** (tras importar, por ejemplo), pasa del valor viejo al nuevo en 420 ms.
- **Hover:** fondo `rgba(255,255,255,.028)` en la fila y la barra un 12 % más clara. Acordeón: `grid-template-rows` de 0fr a 1fr en 340 ms.
- Todo con CSS y un solo `requestAnimationFrame` para el número. **Ninguna librería.** `prefers-reduced-motion` lo quita todo.
- Hay que **quitar** `sinAnim: true` de las pinturas desde caché, o sustituirlo por la decisión de «primera pintura de la sesión».

## Servidor (`InicioService`: solo añadir campos)
- `sacar_primero`: las 4 partidas activas más antiguas de todo el almacén (fecha ascendente; a igual fecha, más cajas primero), con `id_capa`, `tipo`, `color`, `variedad`, `articulo` y `envase` legibles, `cajas`, `fecha`, `dias` y `vieja`.
- En cada día de `serie` y `serie_campana`: `confeccion_neta` = `cambios − ajustes`. La cuenta del día la da el servidor; el cliente no suma.
- En las `partidas` de cada variedad: orden FIFO y `origen` legible: proveedor con nombre legible, «Cambio de confección», o «Cuadre del dd/mm» para las capas de ajuste.
- **Color de tipo:**
  - un color guardado que no esté en `PALETA_TIPOS_V3_`, o que esté a ΔE < 25 del rojo de error o del ámbar, se sustituye por el de la paleta;
  - dentro de una misma variedad, dos tipos nunca comparten color: el segundo usa el mismo tono al 70 % sobre el fondo (como `#985476` frente a `#D473A2` en la referencia).

## Archivos previstos
- `src/ui/existencias.html` (estructura nueva).
- `src/ui/app.html` (solo las funciones del Inicio).
- `src/ui/estilos.html`: el bloque del Inicio, **sustituyendo** las clases `slp-*` del Inicio que dejen de usarse, no añadiendo encima.
- `src/InicioService.js`, `src/Tipos.js`, `test/t069_inicio.test.js`.
- Cualquier otro, en «Dudas».

## Aceptación
1. **Capturas** del Inicio pintado con datos de prueba parecidos a los de la referencia, a 1440 y 390 px (cerrado y con una variedad abierta), en `logs/T-069/`, junto a una captura de la referencia. Lista de cada diferencia que quede, y por qué. **El revisor compara imagen con imagen.**
2. **Invariante de la cuenta:** en cada día de `serie_campana`, `stock del día anterior + entradas − salidas + confeccion_neta + ajustes = stock`. Se prueba con el simulador en 25 semillas.
3. **Barras:** la función de ancho da `cajas / máx × 100`; la variedad mayor ocupa el 100 % y ninguna otra; prueba unitaria.
4. **`sacar_primero`** coincide con ordenar todas las capas activas por fecha; prueba con semillas.
5. **Paleta:** ningún tipo sale con un color fuera de la paleta ni a ΔE < 25 del rojo o del ámbar, y ninguna variedad tiene dos tipos del mismo color.
6. **Movimiento:** con caché, la primera pintura de la sesión anima y la segunda no; con `prefers-reduced-motion`, nada. Prueba sobre la función que decide.
7. **Accesibilidad:**
   - los días del gráfico, las filas y los botones de orden se usan con el teclado y con el foco visible;
   - barras con `aria-label` con cifras;
   - `aria-expanded` en las filas;
   - contraste ≥ 4,5:1.
8. **Velocidad:** la misma llamada de arranque que T-066 y ninguna petición nueva. El JS nuevo del Inicio, menos de 8 KB.
9. `node test/run_all.js` con 0 fallos y sin debilitar ninguna prueba.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-069/informe.md` y sigue por donde ibas.

`logs/T-069/informe.md` lleva:
- un resumen de 5 líneas;
- las capturas;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-069-inicio-premium`. No fusiones ni despliegues.
