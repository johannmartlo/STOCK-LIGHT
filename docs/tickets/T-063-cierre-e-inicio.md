# T-063 — Cierre de 3 pasos, resumen de la noche e Inicio premium

**Agente:** Antigravity · **Carpeta:** A (`C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO`) · **Rama:** `ticket/T-063-cierre-e-inicio`, desde `main` (`9ecaaee`, T-062 fusionado)
Sensible: **media**. Toca pantallas, el cierre y una escritura nueva (descartar líneas de cuadre). No toca el motor de T-062.
Especificación: 03/12/2026, 17:30. Método: `analisis/CIERRE_AUTOMATICO.md` del proyecto (resumen abajo; manda este ticket).
**Referencia visual obligatoria:** `docs/tickets/T-063-referencia-inicio.dc.html`. Es el boceto aprobado por el responsable. Ábrelo como texto: el marcado y los estilos en línea son la especificación del aspecto. No es código para copiar: es un formato de diseño, no HTML de la app.

## Por qué
Con T-062 el stock se ajusta solo (recetas, cascada, deudas que se saldan solas). Por eso:
- el cierre ya no necesita cuadre, Descuadres ni preguntas de confección;
- el responsable quiere que **las existencias sean lo protagonista de Inicio**;
- quiere el acabado de **Linear, Revolut o Ramp**: sobrio, preciso y rápido.

## Reglas

### 1. Cierre de 3 pasos (`src/CierreService.js`, `src/ui/cierre.html`)
`CIERRE_PASOS_` pasa a:
1. **`importar` — Importar entradas y salidas.** Hecho cuando hay al menos una importación de RECEPCIONES y una de VENTAS confirmadas para la fecha (la lógica actual de los pasos 1 y 2, unida). Un solo paso con dos zonas para soltar archivos, o una que acepte los dos (usa `ImportacionLoteService`, como hoy).
2. **`resumen` — Resumen de la noche** (regla 3). Hecho cuando el usuario pulsa «Revisado» (se guarda en `CIERRE_DIA` como hoy guardan su marca los otros pasos). **No bloquea** por deudas abiertas ni por avisos: solo los enseña.
3. **`parte` — Enviar el parte** (como hoy).

- Fuera del cierre: `cambios`, `pendientes` y `cuadre`. No se borran sus servicios ni pantallas (regla 2).
- **Compatibilidad:** los cierres antiguos guardados con 6 pasos se siguen leyendo sin error. Un día antiguo cuenta como cerrado si tenía el parte enviado. La fiabilidad (T-060) no debe romperse: si algún cálculo dependía de los pasos viejos, adáptalo y dilo en «Dudas».
- El contador del menú pasa a «Cierre 0/3».

### 2. Menú (`src/ui/app.html`)
- Quita **Cuadre** y **Descuadres** del menú principal y de la barra de acciones del móvil.
- Sus pantallas siguen existiendo: se llega a ellas desde **Ajustes → Herramientas** (dos enlaces discretos), para casos raros.
- El menú queda: Inicio · Parte · Movimientos · Importar · Cambiar · Cierre.

### 3. Resumen de la noche (pantalla nueva en el paso 2 del cierre)
Servicio puro nuevo **`ResumenNocheService.resumen(fecha)`** en `src/ResumenNocheService.js`, y `apiResumenNoche(fecha)` en `src/Código.js` (LECTURA, rol `CONSULTA`, con `exigirSesionApi_` y en `PERMISOS_API`). Devuelve, para la fecha de negocio:
- **importado:** cajas que entran y salen; documentos; los contadores de integridad de T-062 (`cajas_csv`, `cajas_con_deuda`, `deudas_saldadas`), sumados de `IMPORTACIONES` del día;
- **lo que el sistema dedujo solo:** las confecciones del día (movimientos `CONFECCION` + `A_CONFECCION`, agrupados por receta y destino: «54 Rosa EPS 104 ← 27 Rosa I cartón madera»), con el documento y la línea que las provocó;
- **deudas:** las abiertas (artículo, cajas, antigüedad en días; en ámbar las de 2 días o más) y las saldadas hoy;
- **avisos:** albaranes `MODIFICADO_EN_ERP` pendientes; partidas viejas (regla 4.5); líneas de PENDIENTES por catálogo (`SEGUIMIENTO_DESCONOCIDO`);
- **estado:** `EN_BALANCE` si no hay deudas abiertas ni avisos; si no, `CON_AVISOS` con los recuentos.

La pantalla lo enseña en este orden: estado arriba en una línea, después lo deducido, las deudas y los avisos. Botón **«Revisado»**. Botón secundario **«Revisión del día (IA)»**, que llama a la revisión de T-056b como hoy.

**Invariante comprobable:** las cajas de las confecciones del resumen = suma de los movimientos `CONFECCION` del día, y las de deudas abiertas = suma de `CONFECCIONES_PENDIENTES` en `DEUDA`.

### 4. Inicio rediseñado (`src/ui/existencias.html`, `src/InicioService.js`, `src/ui/estilos.html`)
Sigue la referencia `docs/tickets/T-063-referencia-inicio.dc.html`:
1. **Línea de avisos fina bajo el menú** (sustituye a la columna derecha), con enlaces:
   - «Noche del dd/mm: en balance» o «N deudas abiertas · ver resumen» (de `apiResumenNoche` del último día importado);
   - «Partidas viejas: N variedades»;
   - «Cierre de hoy: X de 3»;
   - a la derecha, la última importación (en ámbar si no es de anoche, como hoy).
2. **Cabecera:**
   - el total de cajas en grande (protagonista);
   - debajo, la frase «Ayer: entran · salen · confección · ajustes», donde **confección** son los `CONFECCION` del día y **ajustes** el resto de `AJUSTE` (que debería ser 0);
   - a la derecha, la línea de los últimos 7 días, con el máximo y el mínimo escritos y el número de cada día al pasar el ratón o el dedo.
3. **Lista por variedad a todo el ancho, como la versión actual (no tarjetas):**
   - cada fila lleva nombre, aviso de antigüedad, barra segmentada por calibre con su leyenda y el total grande a la derecha;
   - **colores propios por variedad**: la paleta actual de la app, con los calibres como tonos del mismo color;
   - orden «Orden habitual / Antigüedad».
4. **Al pulsar una fila se abre su desglose debajo** (acordeón; al volver a pulsar se cierra; solo uno abierto a la vez):
   - una fila por calibre·envase con cajas, barra, fecha de la partida más antigua y total;
   - enlace «Abrir ficha completa».

   `InicioService` debe dar, por variedad y por calibre·envase, la fecha de la partida más antigua con stock (`fecha_capa` mínima de las capas activas).
5. **Partidas viejas:** en cada variedad, «Más antigua: dd/mm · N días».
   - **En ámbar si N ≥ 4.** Usa `dias_aviso` de la variedad si existe; si no, 4.
   - En gris en otro caso.
   - La línea de avisos (4.1) cuenta las variedades en ámbar.
6. **Fuera de Inicio:** la columna derecha (cierre, «Sacar primero» y «Últimos días»), la ficha fija del centro y **todo desplazamiento interno**. Solo se desplaza la página.
7. **Móvil (≤ 640 px):**
   - la línea de avisos se parte en varias líneas;
   - la línea de los días va debajo del total;
   - las filas de variedad ponen la barra debajo del nombre.

### 5. Estilo premium (Linear, Revolut, Ramp): normas de acabado
Aplica en Inicio, Cierre, Resumen de la noche e Importar (las pantallas que tocas). Define los valores como variables CSS en `estilos.html` y úsalas. No metas colores sueltos.
- **Tipografía:** Inter, con `font-variant-numeric: tabular-nums` en todo número (las columnas de cifras no bailan). Escala cerrada: 12 / 13 / 15 / 18 / 20 / 26 / 34 / 120 px. Pesos 400, 500, 600 y 700.
- **Espaciado:** múltiplos de 4 (4, 8, 12, 16, 20, 24, 32, 40, 56).
- **Color:**
  - fondo `#0e0e10`, superficie `#151518`, bordes `#1e1e22`/`#26262b`, texto `#ecebe8`;
  - texto secundario `#b4b2ad` (contraste ≥ 4.5:1 sobre el fondo; nada de grises más oscuros para texto);
  - **ámbar `#f2c36b` solo para avisos**, **rojo solo para errores**, y verde solo para «en balance».
- **Forma:** radios de 10 px (controles) y 16 px (superficies). Bordes de 1 px. **Sin sombras grandes ni degradados.**
- **Movimiento:** transiciones de 120 a 160 ms en hover, apertura del acordeón y cambio de pestaña. Respeta `prefers-reduced-motion`.
- **Estados:**
  - carga con esqueletos del tamaño final, **sin saltos de diseño**;
  - estados vacíos con una frase útil («Sin partidas viejas»);
  - foco visible (anillo de 2 px) en todo lo pulsable;
  - objetivos táctiles de 44 px o más.
- **Teclado:** `/` abre Buscar (como hoy). En Inicio, ↑/↓ recorren las variedades e Intro abre el desglose, sin atajos globales que choquen con los campos de texto.
- **Accesibilidad:** las filas de variedad son `<button aria-expanded>`, nunca `div` con `onclick`.

### 6. Arreglos de Importar (`src/ui/importar.html`)
- Con dos archivos, el resultado enseña la suma de los dos: hoy «Cajas que entran: 0» y la fecha del último.
- El «Resumen conjunto» enseña `<b>` como texto: arreglarlo, sin `innerHTML` con datos del CSV (escapar).
- Enseñar los contadores de T-062: cajas del CSV, cajas con deuda y deudas saldadas.

### 7. Descartar líneas de cuadre antiguas
- `CuadreService.descartarLineas(fecha, nota, usuario)` y `apiDescartarLineasCuadre(fecha, nota)` (ESCRITURA, rol **ADMIN**, `exigirSesionApi_`, `PERMISOS_API`, `docs/API_PUBLICA.md`).
- Marcan las `CUADRE_LINEAS` pendientes de esa fecha como `DESCARTADA`, con la nota. **No tocan el stock** (ningún movimiento nuevo).
- Desde Ajustes → Herramientas → Descuadres, un botón «Descartar las de este día». Es para las 7 líneas del cuadre de cabeza del 02/12.

### 8. Fuera de alcance
- El motor de conciliación (T-062): no lo toques.
- El agente (herramientas nuevas: T-065).
- La importación automática por correo.
- `FiabilidadService` más allá de lo que haga falta para no romperlo (regla 1).

## Archivos previstos
`src/CierreService.js`, `src/ResumenNocheService.js` (nuevo), `src/InicioService.js`, `src/CuadreService.js`, `src/Código.js`, `src/Seguridad.js`, `src/ui/app.html`, `src/ui/cierre.html`, `src/ui/existencias.html`, `src/ui/estilos.html`, `src/ui/importar.html`, `src/ui/descuadres.html`, `docs/API_PUBLICA.md`, `test/` (pruebas nuevas). Cualquier otro archivo va en «Dudas» con su motivo.

## Aceptación (pruebas nuevas con `test/helpers/mockSheets.js`)
1. **Cierre:**
   - `CierreService` devuelve 3 pasos con las claves `importar`, `resumen` y `parte`;
   - `importar` solo está hecho con recepciones y ventas del día;
   - `resumen` se marca con «Revisado» y no se bloquea por deudas;
   - un `CIERRE_DIA` antiguo de 6 pasos se lee sin error.
2. **Resumen de la noche:**
   - con un escenario real (recetas FIJO y PREGUNTAR, una cascada, una deuda abierta y otra saldada), las confecciones, las deudas y el estado coinciden con los movimientos y con `CONFECCIONES_PENDIENTES` (invariante de la regla 3);
   - en 25 semillas aleatorias reutilizando el generador de `t062`, el invariante se cumple siempre.
3. **Inicio:**
   - `InicioService` da por variedad y por calibre·envase la fecha de la partida más antigua, y marca las viejas con `dias_aviso` o 4 por defecto (prueba en el límite: 3 días no, 4 sí);
   - «Ayer» separa confección de ajustes.
4. **Descartar:** `descartarLineas` deja las líneas en `DESCARTADA`, no crea movimientos, `comprobarConsistencia()` sigue `true` y repetirlo no cambia nada.
5. **Seguridad:** `apiResumenNoche` y `apiDescartarLineasCuadre` sin sesión → «Acceso no autorizado»; `apiDescartarLineasCuadre` con rol ENCARGADO → «reservada al administrador».
6. **Importar:** el resumen de dos archivos suma los dos; ningún texto del CSV se inserta sin escapar (una prueba con `<b>` y `<img onerror>` en el nombre de un artículo).
7. **UI, prueba estática** (como las de T-052/T-053):
   - el menú no tiene Cuadre ni Descuadres;
   - `existencias.html` no tiene `overflow-y: auto` ni `overflow: auto` en contenedores internos;
   - las filas de variedad son `<button` con `aria-expanded`;
   - `estilos.html` define las variables de color y la escala tipográfica de la regla 5.

`node test/run_all.js` con 0 fallos. El total = las pruebas actuales (701) + las nuevas. **Ninguna prueba existente se debilita.** Las que cambian porque el cierre pasa de 6 a 3 pasos se listan con el antes y el después.

## Informe
`logs/T-063/informe.md` con:
- resumen;
- **capturas** de Inicio (escritorio y móvil, una variedad abierta), del Resumen de la noche y de Importar con dos archivos, si puedes generarlas; si no, dilo;
- pruebas que cambian;
- `git status` y `git log --oneline -5`;
- «Dudas».

Sube la rama. **No fusiones en main.**
