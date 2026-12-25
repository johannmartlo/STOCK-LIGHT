# Aceptación — T-089 «Claude lee la hoja, el responsable confirma y queda guardada»

Comprobación punto por punto de todos los criterios de aceptación del ticket `docs/tickets/T-089-claude-lee-la-hoja.md`:

1. **Petición (`test/t089_claude_lee_hoja.test.js` #1):**
   - `UrlFetchApp.fetchAll` recibe 2 peticiones en paralelo (Lectura A con láminas, Lectura B con hoja entera y descripción de fila/producto/columna).
   - Imágenes antes del texto en ambas; `max_tokens: 8000`; sin `temperature`, `top_p`, `top_k` ni cabecera beta.
   - `output_config.format = { type: 'json_schema', schema }` con `additionalProperties: false` en todos los objetos y sin `minimum`, `maximum`, `oneOf` ni `anyOf`.
   - Textos exactos de C.6 en `HOJAS_PROMPT_BASE_` (`src/HojasNucleo.js`).
   - `ANTHROPIC_API_KEY` nunca aparece en respuestas, `HOJAS_LECTURAS`, `LOG_IA` ni errores.

2. **Juntar lecturas (`test/t089_claude_lee_hoja.test.js` #2):**
   - 22+ casos en `HojasNucleo.juntarLecturasHoja_` y `extraerCamposRespuestaIa_`: coinciden, difieren, una insegura, tachado A/B, vacío seguro e inseguro, `1.870` vs `1870`, `5/1` → `05/01`, coma decimal, letras en cajas, dígito >1 cifra, agricultor 4 cifras, `rodeado`, id inventado descartado, id repetido descartado, id ausente como no leído, fila entera tachada en `filas_tachadas`.

3. **Un error nunca pasa callado (`test/t089_claude_lee_hoja.test.js` #3):**
   - Recorre todos los campos de una hoja entera mutando 1 dígito/valor en B: en el 100 % de los campos se marca `d: true`.

4. **Fallos y modo manual (`test/t089_claude_lee_hoja.test.js` #4):**
   - Cae A, cae B, caen las dos, JSON roto, respuesta cortada por `max_tokens`, tope mensual alcanzado, IA apagada, sin clave y fallo de Drive. En todos se devuelve una lectura editable para escribir a mano y se guarda con `apiConfirmarHoja`.

5. **Comprobaciones del servidor — tabla E (`test/t089_claude_lee_hoja.test.js` #5):**
   - Las 10 comprobaciones verificadas cada una con caso que avisa/bloquea y caso limpio (falta fecha / fecha inexistente, cajas fuera de 1..999, fecha futura o >3 días, agricultor fuera de `AGRICULTORES`, cajas en dos columnas, palé/cajas/kilos incluida casilla gris `sin_kilos_gris`, mediana kg/caja ±35 % con ≥5 líneas, huella duplicada, hoja 2 sin 1 y «SÍ sigue» sin siguiente, `cabecera dudosa`).

6. **Guardar, idempotencia, avisos, anular y hoja repetida (`test/t089_claude_lee_hoja.test.js` #6):**
   - Avisos sin aceptar → `{ success: false, errorCode: 'HOJA_CON_AVISOS', avisos }` sin escribir.
   - Con `{ aceptar_avisos: true }` guarda en bloque bajo `LockService`.
   - Doble pulsación sobre la misma `id_lectura` es idempotente (`ya_guardada: true`).
   - Nueva lectura con misma huella avisa de duplicada.
   - `apiAnularHoja` exige motivo, añade fila `ANULADA` (solo añadir) y permite volver a guardar sin aviso de duplicada.

7. **No toca el stock (`test/t089_claude_lee_hoja.test.js` #7):**
   - `STOCK_ACTUAL`, `CAPAS_FIFO`, `MOVIMIENTOS` y `DOCUMENTOS` idénticos tras leer, confirmar, listar, anular y resumir; `comprobarConsistencia().consistente === true`.

8. **Permisos, seguridad T-087 y protección contra fórmulas (`test/t089_claude_lee_hoja.test.js` #8):**
   - Las 5 APIs nuevas están en `PERMISOS_API` con rol `ENCARGADO`, exigen `exigirSesionApi_()` (sin sesión → `Acceso no autorizado`, `CONSULTA` → `PERMISO_DENEGADO`).
   - `adminPrepararHojasMuelle` exige `exigirPropietario_` y es idempotente; sin preparar lanza `Falta preparar las hojas del muelle.`.
   - Opciones hostiles del navegador (`modelo`, `tope_usd_mes`, objetos planos para `urlFetchApp`/`propertiesService`/`driveApp`/`repository`) descartadas por `_opcionesEntrada_`.
   - Textos de IA y pantalla empezando por `=`, `+`, `-`, `@` saneados: ninguna celda de `HOJAS_LECTURAS`, `HOJAS_MUELLE`, `HOJAS_LINEAS` ni `LOG_IA` empieza por `=`, `+`, `-` o `@`.

9. **Entradas hostiles (`test/t089_claude_lee_hoja.test.js` #9):**
   - 401 campos, 5 láminas, 0 láminas, no JPEG, código falso, id raro e id duplicado → error y 0 llamadas a la IA.

10. **Coste (`test/t089_claude_lee_hoja.test.js` #10):**
    - `claude-opus-5-5` (4/20), `claude-sonnet-5-5` (2/10) y `claude-haiku-5-5` (0,10/0,50); `calcularCosteAgente_` corregido para Opus; ambas llamadas suman en `HOJAS_LECTURAS` y `LOG_IA` (`pregunta = HOJA <codigo>`).

11. **Láminas (`test/t089_claude_lee_hoja.test.js` #11):**
    - `dibujarLaminasParaIa` dibuja usando `origen` y `destino` de `LectorHojas.componerLaminas` sin multiplicar por `K`, fondo blanco `rgb(255, 255, 255)`, rótulo rojo `rgb(192, 0, 0)` (`#C00000`) `bold 22px sans-serif`, JPEG `0.85`, y hoja entera a 2400 px JPEG `0.85`.

12. **Varias fotos mezcladas — G.2 (`test/t089_claude_lee_hoja.test.js` #12):**
    - 3 fotos con la 2ª ilegible: las otras 2 se leen y la 2ª queda en errores.
    - 6 mezcladas de 2 días y 3 tipos (por código QR, nunca nombre de archivo) + 1 sin fecha: orden exacto `fecha -> ENTRADA -> CAMBIOS -> CARGA -> hoja nº` con sin-fecha al final.
    - Foto duplicada leída una sola vez; aviso «Quedan N hojas sin guardar.» al salir.

13. **`apiResumenLecturas` (`test/t089_claude_lee_hoja.test.js` #13):**
    - Cuenta exactamente 1 error sin aviso fabricado (`d === false` y `p !== confirmado`), `% bien`, coste medio y desglose `por_modelo`.

14. **Paquete T-089 y suites generales:**
    - `node test/t088_lector_hojas.test.js`: `T-088 lector: 9 bien, 0 mal`.
    - `node test/run_all.js` y `node test/run_all_fechas.js`: 0 fallos (ver `logs/T-089/tests.txt` y `logs/T-089/tests_fechas.txt`).
    - 10 capturas en `logs/T-089/` a 360 px (`scrollWidth <= 360`) y 1280 px sin datos reales.
