# T-055 — Recetas de confección y catálogo abierto

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-055-recetas`, desde `main` (`fa9beb0`)
Sensible: **sí**. Cambia lo que genera la importación cuando una venta va «bajo pedido» y añade operaciones que mueven stock (resolver una confección). **El motor no cambia.** Especificación: 02/12/2026.

## Por qué
Con datos reales (30/11 y 01/12) se vendieron 156 cajas de un producto de 500 g y 145 de otro sin registrar el cambio desde el granel. El «bajo pedido» de T-046 creó esas cajas de la nada y no descontó el granel. Solo lo descuenta si esa noche se hace el cuadre en la app y se confirma la propuesta de descuadres. Resultado: unas 537 cajas de diferencia en dos días.

Además, durante la campaña el catálogo es **abierto**: aparecen artículos y envases nuevos en cualquier momento, y hoy clasificarlos o crear una confección exige tocar hojas o código.

Este ticket hace dos cosas:
1. Que la confección **descuente su origen al importar**, con una receta.
2. Que **productos, tipos, colores y recetas se configuren desde la app**.

## Reglas generales
- El motor (`MovementService`, `Libro`, `InventoryEngine`, `Reproceso`) **solo se usa**. Todo movimiento nuevo es un `AJUSTE` con un motivo que ya existe (`CONFECCION`, `A_CONFECCION`) y se aplica con `_aplicar` o con `registrarAjuste`.
- **Recetas como datos.** Nada de nombres de productos en el código.
- **Nada de datos reales** en el repositorio: usa nombres inventados («TOMATE FICTICIO GRANEL», «TOMATE FICTICIO 500»).
- No edites `docs/tickets/`.
- Haz un commit por cada parte (A, B, C, D, E y F), para poder verificar por partes.

## A. Recetas (datos)
1. **Hoja nueva `RECETAS`** (en `SCHEMA_DEFINITIONS`; el repositorio la crea si falta) con estas columnas:
   - `id_receta`
   - `destino_articulo`
   - `destino_envase`
   - `modo`: `FIJO`, `PREGUNTAR` o `EQUIVALENTE`
   - `origenes`: JSON `[{"articulo","envase","prioridad"}]`
   - `rendimiento`: número > 0; son cajas de destino por caja de origen y vale 1 por defecto
   - `activa`
   - `desde`: fecha
   - `notas`
   - `actualizado_por`
   - `actualizado_en`
2. **`RecetasService`** (`src/Recetas.js`, nuevo):
   - `obtenerReceta(articulo, envase, fecha)` devuelve la receta activa con `desde <= fecha`, o `null`. La coincidencia es exacta, con el nombre normalizado.
   - `listar()`, `guardar(receta, usuario)` y `desactivar(id, usuario)`.
   - **Validaciones:**
     - el destino no puede ser uno de sus orígenes;
     - `rendimiento` > 0;
     - al menos un origen, salvo en `EQUIVALENTE`, que tiene exactamente uno;
     - no puede haber dos recetas activas para el mismo destino con fechas `desde` que se solapen.
   - Cambiar una receta no reescribe nada: crea una versión con un `desde` nuevo.
3. **Compatibilidad:** si una combinación es `CONFECCION = BAJO_PEDIDO` en el catálogo y no tiene receta, se trata como una receta `PREGUNTAR` con los orígenes configurados (T-046) y rendimiento 1. **Así nada vuelve a crearse de la nada en silencio.**
4. **`adminConfigurarRecetas(lista)`**, solo para el propietario. Es como `adminConfigurarBajoPedido` y sirve para cargar recetas en bloque desde el editor.

## B. La importación usa la receta (`ImportacionService._aplicarDocumentoEnMemoria_`)
Cuando una línea de venta de un destino con receta no tiene stock suficiente, `faltan` es lo que falta. Según el modo de la receta:

1. **`FIJO`:**
   - cajas de origen necesarias = `ceil(faltan / rendimiento)`;
   - se consumen los orígenes **por prioridad** y, dentro de cada uno, FIFO, con `AJUSTE −1` motivo `A_CONFECCION`, fecha = la de la línea (el día de carga) y `observaciones = RECETA:<id>;DOC:<serie>/<numero>;DESTINO:<art>|<env>;CONFECCION:<faltan>`. Es el mismo formato que ya lee `DescuadreService`;
   - después, el `AJUSTE +1 CONFECCION` del destino (`faltan`) y la venta, como hoy.
   - **Si los orígenes no llegan:** se consume lo que haya. Las cajas de destino que queden sin cubrir (`faltan − floor(consumido × rendimiento)`, con mínimo 0) se crean igualmente y generan una **confección pendiente de origen** (C).
2. **`PREGUNTAR`:** el destino se crea como hoy y se genera una **confección pendiente de origen** por `faltan`.
3. **`EQUIVALENTE`:** la venta consume primero del envase facturado. Si no llega, consume el resto del envase del origen (1:1), **en el mismo movimiento de salida o en uno más**, sin crear nada de la nada.
   - La línea guarda `observaciones = FACTURADO_COMO:<envase>`.
   - Ejemplo: el producto siempre va en caja genérica y el albarán dice otra caja.
4. **La vista previa lo explica**, una línea por receta aplicada:
   - «156 Tomate Ficticio 500 ← 130 Tomate Ficticio Granel (receta, rendimiento 1,2)»;
   - «56 Ficticio M sin origen: se preguntará en el cierre»;
   - «8 Ficticio II facturadas en caja X → descontadas de la caja genérica».
5. Todo dentro de la aplicación línea a línea de T-054. Si la línea falla, se deshace también lo de su receta.

## C. Confecciones pendientes de origen y pregunta en el cierre
1. **Hoja nueva `CONFECCIONES_PENDIENTES`** con estas columnas:
   - `id`, `fecha`, `destino_articulo`, `destino_envase`, `cajas`, `id_receta`, `documento_ref`
   - `candidatos` (JSON)
   - `estado`: `PENDIENTE`, `RESUELTA` o `DESCARTADA`
   - `resuelta_por`, `resuelta_en`, `ids_movimientos`, `nota`
2. **`apiListarConfeccionesPendientes(fecha?)`** devuelve cada pendiente con su **propuesta**:
   - los candidatos van por prioridad y, dentro de cada uno, de la partida más antigua a la más nueva;
   - cajas de origen = `ceil(cajas / rendimiento)`, limitado al stock que haya;
   - si no hay stock en ningún candidato, la propuesta va vacía con el texto «sin stock en los orígenes».
3. **`apiResolverConfeccion(id, origenes[{articulo, envase, cajas}])`**, para el encargado o el propietario:
   - registra un `AJUSTE −1 A_CONFECCION` por origen, con `observaciones = CONFECCION_PENDIENTE:<id>;DESTINO:…;CONFECCION:<cajas>`;
   - marca la pendiente como `RESUELTA`, con los ids de los movimientos;
   - es idempotente: resolver dos veces no duplica nada;
   - rechaza la operación si un origen no tiene stock suficiente, y en ese caso no cambia nada.
4. **`apiDescartarConfeccion(id, nota)`:** sin movimientos. Sirve, por ejemplo, para «salió de mercancía que no estaba registrada». La nota es obligatoria.
5. **Cierre, paso 3** («Cambios de confección»):
   - muestra cada pendiente del día con su propuesta, por ejemplo «56 Ficticio M · ¿de dónde salieron? G 30 · GG 26», con los botones **Confirmar** y **Corregir**. Corregir abre los campos por candidato;
   - el paso 3 **no está hecho** mientras haya pendientes de ese día.
6. **Cuadre:**
   - `DescuadreService.analizar` solo propone confección para las cajas de destino **sin origen**. Lo que ya se descontó con receta (`A_CONFECCION` con `RECETA:` o `CONFECCION_PENDIENTE:`) cuenta como cubierto.
   - Al confirmar una propuesta `A_CONFECCION` desde descuadres, se marcan como `RESUELTA` las pendientes de ese destino y día, de la más antigua a la más nueva, hasta cubrir las cajas.

## D. Catálogo abierto
1. **Alta guiada en Pendientes** (`SEGUIMIENTO_DESCONOCIDO`). Al decidir «se sigue», además del grupo:
   - **Familia y tipo**: se propone uno por coincidencia de texto con las reglas de `PARTE_LINEAS`. Por ejemplo, el artículo contiene una etiqueta conocida.
   - **Tipo nuevo**: si se elige, se pide nombre y color (paleta de los tokens V3, sin ámbar ni rojo).
   - Se guarda como una regla de `PARTE_LINEAS` con `articulo_contiene` = el nombre exacto, más `envase_contiene` si hace falta.
   - **Si se vende sin haber entrado nunca**, se ofrece «¿se hace con algo?». Lleva a crear una receta (E) o a marcarlo como bajo pedido sin origen.
2. **Calibres por patrón** (`CalibreCategoria.js`):
   - el calibre sale por forma: `S/C`, `G+`, `M+`, `\d+G`, `UND`/`UNID` y las combinaciones con barra (`GG/GGG`);
   - la categoría sale solo de `EXTRA`, `II` o `I` como palabras sueltas.
   - Quita las reglas por nombre de producto (VOLLEY, JAPI, JAPONES, CORAZON DE BUEY). Si hacen falta, salen de la configuración.
   - Prueba: «650G», «GGGG» y «GG/GGG» se reconocen.
3. **Restos con el catálogo escrito en el código:** `StockQueryService` (grupos y envases fijos), `MatrizComercialData.js` y `SemillaCatalogo.js`.
   - **Comprueba si alguna pantalla V3 o algún servicio en uso los llama.** Si nadie los usa, márcalos como heredados en un comentario y no los borres. Si alguien los usa, que lea de la configuración.
   - Pon el resultado en el informe.

## E. Ajustes · «Productos y recetas» (solo propietario)
1. **Productos:**
   - familias, tipos y su color, y las reglas de `PARTE_LINEAS`;
   - se puede editar el nombre, el color y el orden, y añadir y desactivar.
2. **Recetas:**
   - lista con destino, orígenes, modo, rendimiento, `desde` y si está activa;
   - **«Nueva receta»** son cuatro preguntas: *¿Qué sale?*, *¿De qué sale?* (uno o varios, en orden), *¿Cuántas cajas salen de una?* y *¿Siempre del mismo origen o te pregunto?*. Si el origen es el mismo artículo en otra caja, también se ofrece «Es el mismo producto en otra caja».
   - **Los selectores de artículo y envase** salen de los artículos y envases que ya existen en el stock y en los documentos. Nada de texto libre que no exista.
3. **Estilo:** tokens V3, filas sin tarjetas, una acción principal por pantalla, 44 px, foco visible, `aria-label`.

## F. Arreglos de T-054 (ámbar de la verificación)
1. **`apiCorregirFechaPartida`** no reescribe hojas enteras. Añade al repositorio `actualizarCampo_(hoja, columnaId, valorId, campo, valor)`, que escribe una sola celda. Úsalo para la capa y para el movimiento. Lo mismo en `apiCambiarDiaCarga` con `DOCUMENTOS`.
2. **`dia_carga` en todas las vistas:** `InicioService`, `FichaVariedadService` y `OperacionesService` pasan los documentos a `diaOperacionMovimiento_`. Así, un día de carga cambiado a mano se ve en Inicio, en la Ficha y en Movimientos.
3. **Vista previa:** un albarán parcial aparece **una sola vez**, en su propia sección «Albaranes a medias» (aplicadas N líneas, pendientes M). No sale también en «nuevos» ni en «sin stock».
4. **No clones el estado entero por línea:** `aplicarMovimiento` ya devuelve un estado nuevo. Guarda la referencia del estado anterior.
5. **Plurales del cierre:** «1 albarán del dd/mm», «N albaranes del dd/mm».
6. **Día sin actividad:** si un día no tiene documentos de un tipo ni importación confirmada ese día, el paso de importación dice «Sin actividad ese día» y cuenta como resuelto. El domingo es el caso típico.

## Aceptación (`test/t055_recetas.test.js`)
1. **Receta `FIJO` con rendimiento 1,2:** se venden 156 cajas de destino sin stock y hay 200 de origen. Resultado: un `A_CONFECCION` de 130 cajas del origen (FIFO), un `CONFECCION` de 156 del destino y la venta. Stock de origen 70, de destino 0.
2. **Dos orígenes por prioridad:** el primero tiene 50 y hacen falta 80. Se consumen 50 + 30 en ese orden.
3. **Origen insuficiente:** hay 20 de origen y hacen falta 50 con rendimiento 1. Se consumen 20 y queda una confección pendiente de 30.
4. **`PREGUNTAR`:**
   - genera una pendiente, cuya propuesta es FIFO por prioridad;
   - `apiResolverConfeccion` con la propuesta descuenta los orígenes, deja la pendiente resuelta y es idempotente;
   - corregido con otros números, descuenta esos números;
   - con un origen sin stock, se rechaza y no cambia nada.
5. **Compatibilidad:** con un artículo `BAJO_PEDIDO` sin receta pasa lo mismo que con `PREGUNTAR`. No crea nada de la nada sin pendiente.
6. **`EQUIVALENTE`:** con 0 en la caja facturada y 108 en la equivalente, una venta de 8 consume 8 de la equivalente y no crea nada de la nada. Con 5 en la facturada consume 5 + 3.
7. **Cierre:** el paso 3 no está hecho con pendientes del día y sí cuando están resueltas o descartadas.
8. **Cuadre:** con un `A_CONFECCION` de receta ya aplicado, `DescuadreService.analizar` no vuelve a proponer esas cajas. Confirmar una propuesta de descuadre resuelve las pendientes del destino.
9. **Invariantes**, con 20 semillas aleatorias de recetas y ventas:
   - `comprobarConsistencia().consistente === true`;
   - suma de `CONSUMOS_FIFO` por capa = `cajas_consumidas`;
   - stock total = entradas − ventas + destino creado − origen consumido;
   - reimportar el mismo CSV no cambia nada.
10. **Catálogo abierto:** un CSV con un artículo y un envase inventados que no encajan en ninguna regla:
    - va a Pendientes;
    - tras el alta guiada (familia, tipo nuevo y color), Inicio, la Ficha y el Parte lo muestran con su tipo y color;
    - el código no tiene ningún nombre de ese producto.
11. **Calibres:** los casos del punto D2.
12. **Arreglos F:**
    - `apiCorregirFechaPartida` y `apiCambiarDiaCarga` no llaman a `replaceTable`;
    - un `dia_carga` cambiado se ve en Inicio, en la Ficha y en Movimientos;
    - un albarán parcial sale una sola vez en la vista previa;
    - plurales;
    - un domingo sin actividad.
13. **Seguridad:** las API nuevas, sin sesión, lanzan «Acceso no autorizado». Las de administrador, sin rol, lanzan «reservada al administrador».
14. Nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos y la salida en `logs/T-055/tests.txt`.

## Archivos previstos
- **Nuevo:** `src/Recetas.js`.
- **Servidor:** `src/Repository.js` (hojas `RECETAS` y `CONFECCIONES_PENDIENTES`, `actualizarCampo_`), `src/importacion/ImportacionService.js`, `src/importacion/ImportacionLoteService.js`, `src/importacion/PendientesService.js`, `src/DescuadreService.js`, `src/CierreService.js`, `src/CatalogoService.js`, `src/CalibreCategoria.js`, `src/InicioService.js`, `src/FichaVariedadService.js`, `src/OperacionesService.js`, `src/Código.js`, `src/Seguridad.js`, `src/StockQueryService.js` (solo el comentario o la lectura desde la configuración).
- **Pantallas:** `src/ui/app.html` (vista previa, Pendientes y Ajustes · Productos y recetas), `src/ui/cierre.html` (paso 3), `src/ui/comun.html`, `src/ui/estilos.html`.
- **Documentación:** `docs/GUIA_USO.md` (recetas, confecciones pendientes, alta de artículos) y `docs/API_PUBLICA.md`.
- **Pruebas e informe:** `test/t055_recetas.test.js` (nuevo) y `logs/T-055/*`.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-055/informe.md` y sigue por la parte en la que ibas.

`logs/T-055/informe.md` lleva:
- un resumen de 5 líneas;
- el resultado de la revisión del punto D3;
- `git status`;
- `git log --oneline -8`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-055-recetas`. No fusiones ni despliegues.
