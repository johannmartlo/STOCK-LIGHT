# T-054 — Ronda de funcionamiento: cierre fiable, fechas de carga e importación sin sorpresas

**Agente:** Codex (carpeta A) · **Rama:** `ticket/T-054-funcionamiento`, desde `main` (`0fce8fa`)
Sensible: **sí**. Toca el cierre, la importación (aplicación parcial de albaranes, día de carga) y Pendientes. **El cálculo FIFO no cambia.** Especificación: 01/12/2026.

## Por qué
El 30/11 y el 01/12 se usó la app con datos reales de dos días y se comparó con el control manual del almacén. El motor cuadra, pero fallan cosas alrededor:
- el cierre da pasos por hechos cuando no lo están;
- hay ventas apuntadas en un día que no es el de carga;
- un albarán entero queda bloqueado por una sola línea;
- hay mensajes que no se entienden.

Esta ronda deja el cierre de la noche fiable. **No cambia el diseño** (T-052 y T-053).

## Reglas generales
- **El motor** (`MovementService`, `Libro`, `InventoryEngine`, `Reproceso`) **solo se usa, no se cambia**, salvo lo que diga el punto 7.
- **Nada de datos reales** en el repositorio, que es público: ni clientes, ni proveedores, ni números de albarán reales en pruebas o capturas. Usa nombres inventados.
- **No edites `docs/tickets/`.**

## A. Cierre del día (`CierreService`)

### 1. El paso «Enviar el parte» se da por hecho antes de tiempo
- **Hoy:** copiar o abrir el parte en cualquier momento lo marca `HECHO` (se vio a las 19:12, sin importaciones ni cuadre).
- **Regla nueva:** el paso 6 solo cuenta como hecho si la marca es **posterior** a que el paso 5 (cuadre) esté hecho ese día.
  - Una marca anterior se muestra como «copiado (provisional)» y no cuenta como hecha.
  - Al copiar o compartir, la marca guarda la hora. `obtenerCierre` compara esa hora con la del último cuadre confirmado del día.

### 2. Los pasos cuentan en orden
- Un paso no cuenta como hecho mientras haya un paso anterior pendiente. La excepción son los pasos marcados `SALTADO`, que cuentan como resueltos.
- `obtenerCierre` devuelve:
  - `paso_actual`: el primer paso no resuelto;
  - `hechos`: el número de pasos resueltos en orden.

  La pantalla del cierre (T-053) ya usa «Paso N de 6» y «M hechos»: que lean estos campos.

### 3. «Última importación de recepciones» no reconoce importaciones posteriores
- Se vio «27/11 21:18» cuando había una importación confirmada el 29/11 a las 18:22.
- **Diagnostica la causa.** Candidatas:
  - el valor de `estado` en `IMPORTACIONES`;
  - columnas desplazadas por títulos añadidos después (ver T-053 C4);
  - las importaciones por lotes (T-048) se registran con otro `tipo_csv` o con otro estado.
- **Arregla la causa** y añade una prueba con una hoja simulada que tenga la cabecera antigua y una importación por lotes.

### 4. El cierre debe mirar la fecha de los datos, no la hora de importar
- **Hoy:** `_pasoImportacion_` da el paso por hecho si hubo una importación confirmada **ese día de reloj**.
- **Caso real:** el 30/11 no se importó. El 01/12 a las 19:39 se importaron juntos los datos del 30/11 y del 01/12. El cierre del 30/11 seguía pendiente y el del 01/12 se dio por hecho por la hora.
- **Regla nueva:** el paso de recepciones (o de ventas) del día D está hecho si existen documentos de ese tipo **con fecha de operación D** en `DOCUMENTOS` o en los movimientos. Para ventas con fecha de entrega, cuenta el día de carga (punto 6).
- El detalle dice «N albaranes del dd/mm importados el dd/mm a las hh:mm».
- Si no hay documentos de ese día pero sí una importación confirmada ese día sin documentos nuevos, se mantiene «Importación confirmada hoy».

## B. Importación

### 5. (sin cambios de código) Fechas del stock inicial
Revisado y corregido en DEV a mano. El punto 10 da la herramienta para no volver a hacerlo así.

### 6. Día de carga de los clientes con fecha de entrega (grupaje)
**Qué pasa.** Los clientes de `CLIENTES_FECHA_ENTREGA` sacan el albarán con la fecha de **entrega**. Hoy la venta se apunta el día anterior, o el sábado si ese día cae en domingo. Pero a veces se cargan juntos pedidos de dos días (grupaje), y entonces esa regla falla.

**La numeración lo resuelve.** Los albaranes de una serie (por ejemplo, AVT27) son correlativos para todos los clientes. Un albarán de un cliente con fecha de entrega que está entre albaranes del día X se hizo el día X. Ejemplo real anonimizado:

| Albarán | Fecha del albarán | Regla actual | Vecinos | Día real |
|---|---|---|---|---|
| 1905 | entrega 01/12 | 30/11 | 1903 (27/11) y 1909 (28/11) | 27/11 |
| 1929 | entrega 01/12 | 30/11 | 1928 y 1933 (30/11) | 30/11 |
| 1964 | entrega 03/12 | 02/12 | 1962 y 1966 (01/12) | 01/12 |

**Regla nueva**, en `ImportacionService`, al calcular `fecha_negocio`:
1. Busca el albarán anterior y el posterior de la **misma serie** que **no** sean de clientes con fecha de entrega. Búscalos en el mismo CSV y en `DOCUMENTOS`.
2. Si los dos vecinos son del mismo día, ese es el día de carga.
3. Si son de días distintos, toma el del vecino **anterior**.
4. El día de carga nunca puede ser posterior al día anterior a la entrega. Si sale posterior, o no hay ningún vecino conocido, se aplica la regla actual.
5. Guarda en la línea:
   - `fecha_documento_original` (como hoy);
   - `motivo_fecha`: `VECINOS` o `REGLA_DIA_ANTERIOR`;
   - `vecino_referencia`, por ejemplo «AVT27/1903».

**En la vista previa**, una línea por albarán afectado: «Albarán 1905, entrega 01/12 → se apunta el 27/11 (va con el 1903)».

**Para albaranes ya importados**, una operación nueva, solo para el propietario: `apiCambiarDiaCarga(serie, numero, dia)`.
- Escribe el día en una columna nueva `dia_carga` de `DOCUMENTOS`; el repositorio añade el título si falta (T-053 C4).
- `diaOperacionMovimiento_` usa `dia_carga` si el documento lo tiene.
- **No reescribe movimientos ni toca el FIFO.** Deja constancia en `LOG_OPERACIONES`.
- Mientras no haya pantalla, basta con la API y la guía.

### 7. Una línea sin stock deja pendiente el albarán entero
**Hoy:** si una línea de un albarán no tiene stock, el albarán entero queda `PENDIENTE_REVISION`. Caso real: 4 líneas y 152 cajas bloqueadas por 8 cajas, y la app seguía contando 144 cajas que ya habían salido.

**Regla nueva:**
- Se aplican las líneas con stock y quedan pendientes **solo** las que no lo tienen, con el motivo `STOCK_INSUFICIENTE` por línea. El documento queda `CONFIRMADO_PARCIAL`, el estado que ya se usa con las líneas de seguimiento desconocido.
- `reintentarPendientes` aplica solo las líneas pendientes. Cuando no queda ninguna, el documento pasa a confirmado.
- La firma del documento (la que detecta que se ha modificado en el ERP) se calcula como hoy, con todas sus líneas.
- **Esto toca cómo la importación llama al motor:** las líneas se aplican de una en una, como ya ocurre en `CONFIRMADO_PARCIAL`. El motor no cambia.

### 8. Vista previa: «Avisos: [object Object]»
- `ImportacionLoteService._resumen_` convierte los avisos con `String()`, y son objetos. En la pantalla se ve «Avisos: [object Object]».
- **Arreglo:** agrupar por tipo y escribirlos en castellano. Por ejemplo: «Sin ventas anteriores: Tomate Ejemplo Extra (4 líneas), Tomate Prueba II (2)».

### 9. `cajasEntran` y `cajasSalen` del lote siempre valen 0
- `_resumen_` lee `doc.resumen.cajasOk`, que no existe.
- **Arreglo:** calcularlas desde las líneas aplicables de los documentos nuevos.

### 12. Avisar si faltan los albaranes con fecha de mañana
- Un cliente con fecha de entrega carga hoy y su albarán lleva la fecha de mañana o de pasado. Si las salidas se exportan solo hasta hoy, ese albarán no viene en el CSV y la app sigue contando la mercancía.
- **Arreglo:** al previsualizar ventas, si hay clientes en `CLIENTES_FECHA_ENTREGA`, la fecha máxima del CSV es la de hoy o anterior y no hay ningún albarán de esos clientes con fecha futura, la vista previa avisa: «Los albaranes de clientes con fecha de entrega llevan la fecha de mañana. ¿Has exportado las salidas hasta pasado mañana?».
- Actualiza `docs/GUIA_USO.md`: las salidas se exportan **hasta pasado mañana**.

## C. Pendientes y operaciones

### 10. Corregir la fecha de una partida
- **Operación nueva, solo para el propietario:** `apiCorregirFechaPartida(id_capa, fecha, motivo)`.
- Cambia `fecha_capa` en `CAPAS_FIFO` y `fecha_negocio` en el movimiento que la creó (`id_capa_creada`), deja constancia en `LOG_OPERACIONES` y al terminar llama a `comprobarConsistencia()`. Si no da `true`, deshace los dos cambios y devuelve el error.
- **Es la única excepción a «solo añadir» del libro.** Corrige un dato de alta mal fechado y no cambia cantidades. Pon la justificación en un comentario.
- **Rechaza la operación** si la partida ya tiene consumos con fecha anterior a la nueva fecha: no se puede consumir algo antes de que entre.

### 11. «Reintentar» dice 0 aplicados cuando sí aplica
- Al reintentar un albarán con stock insuficiente tras registrar un cambio, `reintentarPendientes` devolvió `aplicados.total = 0` y `documentosConfirmados = 0`, aunque el albarán se aplicó y los pendientes se cerraron.
- **Arreglo:** que los contadores reflejen lo aplicado. Con el punto 7, cuenta por líneas y por documentos.

## Aceptación (pruebas nuevas en `test/t054_funcionamiento.test.js`)
1. **Parte:** con una marca del parte a las 19:00 y el cuadre confirmado a las 21:00, el paso 6 no está hecho y sale «copiado (provisional)». Con la marca a las 21:30, sí está hecho.
2. **Orden:** con el paso 4 hecho y el 1 pendiente, `paso_actual = 1` y `hechos = 0`. Con 1 y 2 hechos y 3 `SALTADO`, `paso_actual = 4` y `hechos = 3`.
3. **Cabecera antigua:** con una hoja `IMPORTACIONES` simulada con la cabecera antigua y una importación por lotes confirmada, el cierre reconoce esa importación.
4. **Fecha de los datos:** importar el día D+1 documentos con fecha D deja hechos los pasos 1 y 2 del día D. El del día D+1 solo está hecho si hay documentos con fecha D+1.
5. **Día de carga:**
   - vecinos del mismo día;
   - albarán en el cambio de día;
   - sin vecinos conocidos (se usa la regla actual);
   - vecino posterior al día anterior a la entrega (se usa la regla actual);
   - dos albaranes del mismo cliente para entregas distintas cargados el mismo día.

   Comprueba `fecha_negocio`, `motivo_fecha` y el texto de la vista previa.
6. **`apiCambiarDiaCarga`:** cambia el día que devuelve `diaOperacionMovimiento_`, no crea movimientos, no cambia el stock ni las capas, y sin rol de propietario lanza «reservada al administrador».
7. **Aplicación parcial:** un albarán de 4 líneas con una sin stock aplica 3, deja 1 pendiente y queda `CONFIRMADO_PARCIAL`. Después de un `registrarReproceso` que da stock, `reintentarPendientes` aplica esa línea, el documento queda confirmado y los contadores dicen 1 línea y 1 documento.
   - Invariantes: `comprobarConsistencia().consistente === true` en cada paso; suma de `CONSUMOS_FIFO` por capa = `cajas_consumidas`.
   - Importar el mismo CSV otra vez no duplica nada.
8. **Avisos y totales del lote:** el texto de los avisos no contiene «[object Object]» y `cajasEntran` y `cajasSalen` coinciden con la suma de las líneas de los documentos nuevos.
9. **Aviso de fecha de mañana:** sale con un CSV que llega hasta hoy y tiene clientes con fecha de entrega, y no sale si hay un albarán de esos clientes con fecha futura.
10. **`apiCorregirFechaPartida`:** corrige la capa y el movimiento y la consistencia es `true`. Se rechaza si hay consumos anteriores a la nueva fecha, y en ese caso no cambia nada.
11. **Seguridad:** las API nuevas sin sesión lanzan «Acceso no autorizado» y sin el rol necesario, «reservada al administrador».
12. Nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos y la salida en `logs/T-054/tests.txt`.

## Archivos previstos
- **Servidor:** `src/CierreService.js`, `src/importacion/ImportacionService.js`, `src/importacion/ImportacionLoteService.js`, `src/importacion/PendientesService.js`, `src/Fechas.js`, `src/Repository.js` (columna `dia_carga`), `src/Código.js` (API nuevas con sus guardas), `src/Seguridad.js` (solo si hace falta registrar las API nuevas).
- **Pantallas:** `src/ui/app.html` (vista previa: avisos, día de carga y aviso de fecha de mañana) y `src/ui/cierre.html` (solo leer `paso_actual`, `hechos` y «provisional»).
- **Documentación:** `docs/GUIA_USO.md` (exportar hasta pasado mañana, día de carga) y `docs/API_PUBLICA.md` (las API nuevas).
- **Pruebas e informe:** `test/t054_funcionamiento.test.js` (nuevo) y `logs/T-054/*`.

El motor (`MovementService`, `Libro`, `InventoryEngine`, `Reproceso`) **solo se usa**. Si para el punto 7 o el 10 crees que hay que tocarlo, para y explícalo en «Dudas» antes de hacerlo.

## Entrega
Trabaja seguido hasta terminar, sin informes parciales. Si te paras, al volver lee este ticket y `logs/T-054/informe.md` y sigue por donde ibas.

`logs/T-054/informe.md` lleva:
- un resumen de 5 líneas;
- la causa encontrada en el punto 3;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-054-funcionamiento`. No fusiones ni despliegues.
