# T-056c — Pulido del asistente y tamaños en pantalla ancha

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-056c-pulido-asistente`, desde `main` (`42429c6`: T-056b ya fusionado)
Sensible: **baja**. Solo pantalla y respuestas del asistente. **No toca stock, importación ni cierre.** Especificación: 02/12/2026, 16:20.

## Por qué
Primera pregunta real al asistente (02/12, 16:04): contestó bien (117 cajas de Moresco GG, 0,002 $), pero se vieron cuatro cosas que pulir:
1. **Las negritas salen con asteriscos** (`**117 cj**`): el panel enseña el texto tal cual.
2. **«Moresco GG» no encontraba nada** con la herramienta `buscar`. El agente lo resolvió probando el nombre largo («TOMATE MORESCO I GG»), gastando vueltas.
3. **Las fuentes enseñan identificadores internos**, por ejemplo «Partida · CAPA-b0e634f0-cd4d-…». El responsable necesita leer «Partida 30/11 · Marina Greenhouse».
4. En pantallas anchas (2.000 px o más), **el menú de arriba (13 px) se ve pequeño**, y en Ajustes → Asistente **el desplegable del modelo y la casilla del tope salen blancos**, con el estilo del navegador en lugar del oscuro de la app.

## Qué hay que hacer

### A. Formato de las respuestas (`src/ui/comun.html`)
- Pinta un **subconjunto pequeño de Markdown** en la respuesta: `**negrita**`, `*cursiva*`, listas con `- ` o `1. ` y saltos de línea.
- **Primero se escapa todo el HTML** y después se aplican esas marcas. No se permiten enlaces, imágenes ni HTML que venga del modelo: los únicos enlaces son las fuentes.
- Un texto con `<script>` o `<img onerror=…>` dentro de la respuesta se ve como texto, nunca se ejecuta.

### B. Búsqueda por variedad y calibre (`src/agente/HerramientasAgente.js`, herramienta `buscar`)
- Si `OperacionesService.buscar` no devuelve nada, haz una segunda búsqueda **por palabras**: todas las palabras de la consulta deben aparecer como palabras enteras en el nombre del artículo, en cualquier orden y sin tildes. Por ejemplo, «moresco gg» encuentra «TOMATE MORESCO I GG» pero **no** «TOMATE MORESCO I G». Y «gg moresco» da lo mismo.
- Devuelve también el total de cajas de cada artículo encontrado, para que el agente no necesite otra vuelta.
- **No toques `OperacionesService`.** Si crees que el buscador general de la app también debería hacerlo, dilo en «Dudas».

### B2. La misma búsqueda por palabras en `movimientos` y `partidas` (añadido a las 16:25)
- Segunda pregunta real (02/12, 16:15): «¿Qué movimientos ha tenido el Moresco GG desde el 30/11?» → «No tengo datos suficientes». En `LOG_IA` se ve que solo usó `movimientos` y se rindió: el filtro `texto` busca «Moresco GG» como texto seguido y el artículo es «TOMATE MORESCO I GG».
- En las herramientas `movimientos` y `partidas`, si el filtro de texto no da nada, aplica la **misma búsqueda por palabras** de B (palabras enteras, en cualquier orden y sin tildes). Hazlo en `HerramientasAgente.js`, sin tocar `OperacionesService`.
- **Prompt** (`PROMPT_SISTEMA_`): si una herramienta devuelve vacío al buscar por un nombre, primero usa `buscar` para conseguir el nombre exacto del artículo y vuelve a intentarlo. Solo después dice que no tiene el dato.
- **Fechas:** `desde` y `hasta` aceptan también `dd/mm` sin año (se entiende el año en curso, y el anterior si la fecha quedaría en el futuro).
- **Aceptación nueva (2b):** con datos inventados, `movimientos({ texto: 'variedad-x gg', desde: '30/11' })` devuelve los movimientos del artículo «… I GG» desde esa fecha. Un modelo simulado que primero recibe vacío de `movimientos`, llama a `buscar` y repite con el nombre exacto, obtiene los movimientos.

### B3. Totales calculados en el servidor en `movimientos` y reglas de cálculo (añadido a las 16:40)
- En una pregunta real, el asistente dijo que el 30/11 salieron 877 cajas de Moresco GG cuando fueron 225.
- **`movimientos`:** añade un bloque `totales` calculado en el servidor, por día y por tipo (entradas, salidas, ajustes y cambios), con las cajas con su signo. Debe cubrir todo el periodo, aunque la lista se recorte a 50. Si el filtro es de un solo artículo, incluye también el saldo al principio y al final del periodo.
- **`PROMPT_SISTEMA_`:** añade las tres reglas: no sumar ni restar por su cuenta, cada pregunta es independiente y una salida mayor que la entrada del día es normal por el FIFO.
- **Aceptación nueva (2c):**
  - con más de 50 movimientos, los totales cuadran con la suma directa sobre `MOVIMIENTOS` por día y tipo;
  - el saldo final coincide con `CAPAS_FIFO`;
  - el prompt contiene las tres reglas.

### C. Fuentes legibles (`src/agente/AgenteService.js` y `src/ui/comun.html`)
- Después de la conversación, el servidor añade a cada fuente una `etiqueta` legible, consultando las hojas (solo lectura):

  | Fuente | Etiqueta |
  |---|---|
  | `partida:<id_capa>` | «Partida dd/mm · proveedor · artículo legible» (si es un ajuste sin proveedor, «Partida dd/mm · ajuste») |
  | `doc:<serie>/<numero>` | «Albarán serie/número · cliente o proveedor · dd/mm» |
  | `ficha:<variedad>` | «Ficha · variedad legible» |
  | `movimientos:<filtro>` | «Movimientos · filtro legible» |
  | `receta:<id_receta>` | «Receta · destino legible» |

- Si no se encuentra el dato, la etiqueta es el tipo y un texto corto («Partida · no encontrada»), **nunca el identificador entero**. Si hace falta, el identificador va solo en el `title` del enlace.
- El panel usa la `etiqueta`; el enlace sigue llevando a la pantalla de siempre.
- Lo mismo en las fuentes de la Revisión del día (T-056b).

### D. Tamaños y controles (`src/ui/estilos.html` y, si hace falta, `src/ui/app.html`)
- **Pantalla ancha (de 1.600 px o más, la vista ancha de T-053):**
  - el menú de arriba (`.sl2-nav-link`) pasa a 15 px;
  - los textos pequeños de la app pasan a un mínimo de 13 px;
  - por debajo de 1.600 px **no cambia nada**.
- **Controles de formulario en Ajustes** (desplegable, número, casilla), empezando por la sección «Asistente»: **estilo oscuro V3** con los tokens de siempre (fondo, borde, texto y foco visible), 44 px de alto y nada de blanco del navegador. Usa una clase común para que sirva en las demás secciones de Ajustes.
- **Gasto del mes** (Ajustes → Asistente, añadido a las 16:30): con 3 preguntas y 0,0036 $ gastados se ve «$0.00 / $5.00». Por debajo de 1 $, enséñalo con 4 decimales («$0.0036 / $5.00»). Por encima, con 2. El coste de cada respuesta para el propietario, igual.
- Sigue la rúbrica (`tickets/RUBRICA_DISENO.md`): sin tarjetas antiguas, sin `style="…"` con colores o tamaños fijos.

## Aceptación (`test/t056c_pulido_asistente.test.js`)
1. **Markdown:**
   - `**117 cj**` se pinta en negrita sin asteriscos;
   - una lista con `- ` se pinta como lista;
   - `<img src=x onerror=alert(1)>` y `<script>` dentro de la respuesta salen como texto y no crean nodos `img` ni `script`;
   - un enlace en Markdown del modelo (`[x](http://…)`) **no** se convierte en enlace.
2. **Buscar:** con datos inventados, con un artículo «TOMATE VARIEDAD-X I GG» y otro «… I G»:
   - «variedad-x gg» y «gg variedad-x» encuentran solo el GG, con sus cajas;
   - «variedad-x g» encuentra solo el G;
   - una consulta vacía sigue devolviendo `{ error }`.
3. **Fuentes:** con datos inventados:
   - `partida:<id real>` tiene etiqueta con la fecha dd/mm y el proveedor;
   - `doc:<serie>/<numero>` tiene la entidad y la fecha;
   - una partida que no existe dice «no encontrada»;
   - **ninguna etiqueta contiene un identificador `CAPA-` entero**;
   - el panel (vm) pinta las etiquetas.
4. **Pantalla ancha (vm o auditoría de CSS):** dentro de la regla para 1.600 px o más, `.sl2-nav-link` tiene 15 px y no hay tamaños menores de 13 px. Fuera de esa regla, todo sigue igual que en `main`.
5. **Controles:** la sección «Asistente» de Ajustes usa la clase común de controles oscuros, y la auditoría estática no encuentra `select` ni `input` sin esa clase en Ajustes.
6. **Solo lectura:** las preguntas simuladas no cambian ninguna hoja salvo `LOG_IA` (como en T-056a).
7. **Con datos de verdad:** las pruebas de pantalla pintan respuestas y fuentes **devueltas por los servicios en la prueba**, no objetos escritos a mano. Inicio y el cierre siguen pintándose con `cierre: null`.
8. Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos (hoy 658) y la salida en `logs/T-056c/tests.txt`.

## Archivos previstos
- `src/ui/comun.html` (respuesta y fuentes del panel), `src/ui/estilos.html` (tamaños en pantalla ancha y controles) y `src/ui/app.html` (solo las clases de los controles de Ajustes).
- `src/agente/HerramientasAgente.js` (solo `buscar`, `movimientos`, `partidas` y la lectura de fechas `dd/mm`), `src/agente/AgenteNucleo.js` (solo la regla nueva del prompt, B2) y `src/agente/AgenteService.js` (solo las etiquetas de las fuentes).
- **Nuevo:** `test/t056c_pulido_asistente.test.js`.
- `logs/T-056c/*`.
- **No toques** `OperacionesService`, `MovementService`, `OrdenesAgente`, `cierre.html` ni ninguna `api*`.

## Entrega
`logs/T-056c/informe.md` con:
- un resumen de 5 líneas;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con todo cambio fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-056c-pulido-asistente`. No fusiones ni despliegues.
