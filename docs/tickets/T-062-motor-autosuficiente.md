# T-062 — Motor autosuficiente: toda venta se aplica y se explica sola

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-062-motor-autosuficiente`, desde `main` (`90c69a0`)
Sensible: **alta**. Toca la importación, los pendientes, las recetas y el stock. Cada regla lleva su prueba.
Especificación: 03/12/2026, 12:45. Método completo: `analisis/CIERRE_AUTOMATICO.md` del proyecto (resumen abajo; lo que manda es este ticket).

## Por qué
El responsable ha decidido que el stock se calcule **solo** con entradas, salidas y recetas, y que el cierre no tenga cuadres ni preguntas:
> «Si salen cajas de Rosa 500 y no hay disponibles, es porque se hicieron con el granel, y así sucesivamente.»

La unidad es **la caja**. No se usan kilos en ningún cálculo (`kg_informativo` se sigue guardando como hasta ahora, sin más uso).

Hoy, en main `90c69a0`:
- **PREGUNTAR** fabrica el destino y deja una pregunta en `CONFECCIONES_PENDIENTES` para el cierre.
- **FIJO** consume el origen por prioridad y FIFO, pero **no mira el origen del origen** y **pierde las cajas del redondeo**: con rendimiento 2 y 53 cajas, gasta 27 orígenes y fabrica 53 (la caja 54 desaparece).
- Una venta sin stock y sin receta **se aparca** en PENDIENTES (`STOCK_INSUFICIENTE`), no descuenta, y **ningún contador de la importación la cuenta**. Caso real del 02/12: AVT27/976 quedó `CONFIRMADO_PARCIAL` sin aviso.
- La lógica de recetas está **duplicada** en `ImportacionService._aplicarDocumentoEnMemoria_` (líneas ~905-1185) y en `PendientesService.reintentarPendientes` (~390-560).

## Reglas

### 1. Un solo motor, puro: `src/importacion/MotorConciliacion.js` (nuevo)
- Función pura `resolverSalida_(estado, linea, contexto)` que recibe el estado en memoria (stock y capas), la línea de salida, las recetas vigentes, la fecha, el usuario y `nextSeq`, y devuelve `{ estado, movimientos, deudas, recetasAplicadas, texto }`. No lee hojas ni toca `PropertiesService`.
- **La usan los dos sitios** (importación y reintento de pendientes). Se borra la lógica duplicada. Las observaciones de los movimientos mantienen exactamente el formato actual (`RECETA:…;DOC:serie/numero;LINEA:n;DESTINO:art|env;CONFECCION:n`), para que `DescuadreService` y Movimientos sigan igual.

### 2. La cadena de deducción (para cada salida que supera el stock del artículo+envase)
En este orden, hasta cubrir la venta:
1. **Stock propio**, FIFO (como hoy).
2. **Receta vigente del destino**, sea cual sea su modo:
   - **EQUIVALENTE:** consume lo que haya del envase equivalente (como hoy); lo que falte **sigue por la cadena** (hoy aparca la línea).
   - **FIJO y PREGUNTAR: los dos automáticos.** Orígenes por `prioridad` ascendente y, dentro de cada uno, de la partida más antigua (como hace hoy FIJO con `_origenesDisponiblesEnEstado_`). **PREGUNTAR ya no crea pregunta.** No cambies el nombre del modo en la hoja: solo cambia su comportamiento.
3. **Cascada:** si un origen no tiene cajas suficientes y **ese origen tiene receta vigente**, se resuelve primero el origen con la misma cadena (fabricándolo desde su propio origen) y luego se consume. **Máximo 3 niveles** y **sin ciclos** (conjunto de claves visitadas); si se llega al límite o a un ciclo, ese tramo no se resuelve y pasa al punto 4.
4. **Deuda** por lo que quede (regla 4).

**Cajas enteras:** consumidas = `⌈faltan ÷ rendimiento⌉`; fabricadas = `⌊consumidas × rendimiento⌋` (con la misma tolerancia `1e-9` que hoy). **Se fabrican todas**: el `AJUSTE +` de `CONFECCION` es por las fabricadas, no por las que faltaban. Las que sobran **se quedan en stock del destino** en su capa de confección y se venden primero por FIFO.
- Ejemplo: 53 de Rosa I · EPS 104 sin stock, receta FIJO rendimiento 2 desde cartón madera con 100 en stock → −27 cartón, +54 EPS 104, −53 venta, quedan 1 EPS 104 y 73 cartón.
- Si el origen solo cubre una parte, se fabrica lo que dé y el resto va a deuda.

**Origen no controlado:** una receta cuyo origen tenga el artículo `*NO_CONTROLADO*` (texto literal en `origenes`) fabrica el destino sin consumir nada, sin deuda, y lo dice en el texto (`«53 PEPINO NEGRO EPS 154 ← origen no controlado»`). Valida esa marca en `validarRecetaPura_` (un único origen, rendimiento > 0).

### 3. Toda venta se aplica siempre
- Una salida **nunca** vuelve a PENDIENTES con `STOCK_INSUFICIENTE`. Lo que la cadena no cubre se fabrica en el destino como `AJUSTE +` con `motivo_ajuste = 'PENDIENTE_ORIGEN'`, partida `_partidaConfeccion_(fecha)`, y se aplica la venta completa.
- Esto vale **también sin receta**: la venta se aplica y toda la falta es deuda.
- Las líneas `PENDIENTE` por `SEGUIMIENTO_DESCONOCIDO` **no cambian** (eso es catálogo, no stock).
- Los documentos ya no quedan `CONFIRMADO_PARCIAL` por stock.

### 4. Deudas que se saldan solas
- Cada falta no cubierta crea una fila en `CONFECCIONES_PENDIENTES` con **`estado = 'DEUDA'`** (estado nuevo), `cajas` = las no cubiertas, `id_receta` (vacío si no hay receta), `documento_ref`, `fecha`, y en `nota` la `LINEA:n`.
- **`saldarDeudas_(estado, deudas, contexto)`** en el motor (puro): recorre las deudas `DEUDA` por fecha y orden de alta y, para cada una, busca cajas con la misma cadena **empezando en el paso 1 (stock propio del destino)** y siguiendo con la receta y la cascada. Lo que encuentre lo descuenta con `AJUSTE −`:
  - del propio destino: `motivo_ajuste = 'SALDO_DEUDA'`;
  - del origen por receta: `motivo_ajuste = 'A_CONFECCION'`, con las mismas observaciones de receta.
  
  Una deuda saldada del todo pasa a `estado = 'SALDADA'` con `resuelta_por = 'SISTEMA'`, `resuelta_en` y `ids_movimientos`. Una saldada en parte baja sus `cajas` y sigue `DEUDA`.
- **Se ejecuta sola** al final de cada importación confirmada (después de aplicar entradas y salidas, en el mismo lock y el mismo `_persistir`), y en `reintentarPendientes`.
- **No pregunta ni bloquea:** `listarConfeccionesPendientes` sigue devolviendo solo `PENDIENTE`, así que el paso de cambios del cierre no se bloquea por deudas. Añade **`listarDeudas({ abiertas: true })`** en `RecetasService` con la antigüedad en días de cada deuda.
- `descartarConfeccion` acepta también filas `DEUDA` (para que el responsable o el agente puedan cerrar una deuda que no se va a saldar). `resolverConfeccion` también, con el mismo comportamiento que para `PENDIENTE`.
- Las filas `PENDIENTE` que ya existen en DEV **no se migran**: se quedan como están.

### 5. Integridad: ninguna caja sin estado contado
- La importación devuelve por archivo y en total **`cajas_csv`** y el desglose: `cajas_aplicadas`, `cajas_no_seguidas`, `cajas_cliente_excluido`, `cajas_anteriores_corte`, `cajas_serie_ignorada`, `cajas_abono`, `cajas_pendiente_catalogo`, `cajas_ya_importadas`, `cajas_error`, más **`cajas_con_deuda`** (incluidas en aplicadas) y **`deudas_saldadas`**.
- **Invariante:** `cajas_csv` = suma de todos los estados (sin `cajas_con_deuda`, que es un detalle de aplicadas). Si no cuadra, **no se confirma**: error con el detalle por documento, sin escribir nada.
- Guarda los totales nuevos en `IMPORTACIONES` (columnas nuevas al final; recuerda que `replaceTable` y `appendRecords` ya escriben por cabecera desde T-061).
- `ImportacionLoteService` suma estos campos entre archivos.

### 6. `apiConciliar({ desde, hasta, simular })`
- En `src/Código.js`: guarda `exigirSesionApi_`, en `PERMISOS_API` como **ESCRITURA** para `ADMIN` y `ENCARGADO`, y en `docs/API_PUBLICA.md`.
- Ejecuta `saldarDeudas_` sobre las deudas abiertas (filtradas por fecha si vienen `desde`/`hasta`) y devuelve el resumen: deudas abiertas antes y después, movimientos creados, y la lista de deudas abiertas con su antigüedad.
- **`simular: true` (por defecto) no escribe nada.** Con `simular: false`, todo en un lock y un `_persistir`.
- **Idempotente:** dos ejecuciones seguidas con `simular: false` dejan el mismo estado; la segunda no crea movimientos.

### 7. Fuera de alcance (no lo toques)
- Pantallas del cierre, Descuadres, cuadre e Inicio (lo hará T-063).
- El agente y sus herramientas, salvo que alguna deje de compilar.
- `FiabilidadService`.
- Equivalencias de nombre de artículo (`Equivalencias.js`): no cambian.

## Archivos previstos
- `src/importacion/MotorConciliacion.js` (nuevo)
- `src/importacion/ImportacionService.js`, `src/importacion/PendientesService.js`, `src/importacion/ImportacionLoteService.js`
- `src/Recetas.js` (validación de `*NO_CONTROLADO*`, `listarDeudas`, `descartarConfeccion` y `resolverConfeccion` con `DEUDA`)
- `src/Código.js`, `src/Repository.js` (si hace falta para columnas nuevas)
- `docs/API_PUBLICA.md`
- `test/` (pruebas nuevas; registrar en `test/run_all.js` si hace falta)

Cualquier otro archivo, en «Dudas» del informe con el motivo.

## Aceptación (pruebas nuevas, con `test/helpers/mockSheets.js`)
1. **Rosa 500 ← granel:** venta de 30 Rosa 500 con 0 en stock y receta FIJO rendimiento 1 desde granel con 50 → −30 granel, +30 Rosa 500, −30 venta; ninguna deuda ni pregunta.
2. **PREGUNTAR automático:** receta PREGUNTAR con dos orígenes (prioridad 1 sin stock suficiente, prioridad 2 con stock) → consume primero lo que haya del 1 y el resto del 2, sin crear filas `PENDIENTE`.
3. **Redondeo:** 53 con rendimiento 2 → −27 origen, +54 destino, queda 1 en stock del destino. Con rendimiento 1,2 y 37 → −31, +37, sobra 0.
4. **Cascada:** A ← B ← C (dos recetas), solo C tiene stock → la venta de A consume C, fabrica B, consume B y fabrica A. Un ciclo A ← B ← A no entra en bucle y deja deuda. Cuatro niveles → el cuarto queda en deuda.
5. **Sin receta:** venta de 10 sin stock ni receta → se aplica, +10 `PENDIENTE_ORIGEN`, deuda de 10; el documento queda `CONFIRMADO`, no `CONFIRMADO_PARCIAL`; ninguna fila nueva en PENDIENTES.
6. **Deuda que se salda:** tras la prueba 5, una importación con entrada de 6 del mismo artículo deja la deuda en 4 (`AJUSTE −6 SALDO_DEUDA`); otra entrada de 10 la salda (`SALDADA`) y deja 6 en stock.
7. **Deuda saldada por receta:** deuda de Rosa 500 y llega granel → se salda consumiendo granel (`A_CONFECCION`).
8. **EQUIVALENTE parcial:** el envase equivalente cubre una parte → el resto va a deuda; la línea no se aparca.
9. **Origen no controlado:** receta `*NO_CONTROLADO*` rendimiento 2 → fabrica sin consumir y sin deuda.
10. **Integridad:** un CSV con líneas en todos los estados → `cajas_csv` = suma de estados. Forzar un descuadre (por ejemplo, una línea que el clasificador no cuenta) → error y nada escrito.
11. **`apiConciliar`:** sin sesión → «Acceso no autorizado»; `simular: true` no escribe; dos ejecuciones con `simular: false` → la segunda no crea movimientos.
12. **Reintento de pendientes:** `reintentarPendientes` usa el mismo motor (misma salida que la importación para el mismo caso).

**Invariantes, en 25-30 semillas aleatorias** (entradas, salidas, recetas FIJO/PREGUNTAR/EQUIVALENTE/cascada y deudas, importando por trozos y en otro orden):
- `comprobarConsistencia().consistente === true` después de cada operación;
- **ningún stock negativo**;
- suma de `CONSUMOS_FIFO` por capa = `cajas_consumidas`;
- stock total = entradas − salidas + fabricadas − consumidas por receta + `PENDIENTE_ORIGEN` − `SALDO_DEUDA`;
- cajas vendidas = cajas de las salidas del CSV aplicables (ninguna se queda fuera);
- importar todo de una vez o por trozos da el mismo stock final y las mismas deudas abiertas.

`node test/run_all.js`: 0 fallos; el total = las pruebas actuales + las nuevas. **Ninguna prueba existente se debilita**; si alguna cambia porque el comportamiento cambia a propósito (por ejemplo, las que esperaban `STOCK_INSUFICIENTE` o una pregunta PREGUNTAR), lístala en el informe con el antes y el después.

## Informe
`logs/T-062/informe.md` en tu carpeta: resumen, pruebas que cambian (antes/después), salida de `git status` y `git log --oneline -5`, y «Dudas» (todo lo que hayas cambiado fuera de los archivos previstos o interpretado distinto). Sube la rama a GitHub. **No fusiones en main.**

## Anexo 1 (03/12, 13:20) — rendimiento por origen y origen sin envase
Decisión del responsable: el Rosa 500, el Primagusto y el Rosa I EPS 104 también pueden hacerse con Rosa Sabor I M, G y GG, que es una caja más pequeña que el Rosa I granel. Una sola receta tiene ahora orígenes de distinto tamaño, así que:
1. Rendimiento por origen. Cada origen de `origenes` admite un campo opcional `rendimiento` (> 0). Si no viene, se usa el `rendimiento` de la receta (compatibilidad con las recetas actuales). La cadena del punto 2 y `saldarDeudas_` usan el del origen: consumidas = ⌈faltan ÷ rendimiento_origen⌉, fabricadas = ⌊consumidas × rendimiento_origen⌋, origen a origen. `validarRecetaPura_` lo valida.
2. Origen sin envase. Un origen con `envase` vacío significa «cualquier envase de ese artículo», de la partida más antigua (como ya hace `_origenesDisponiblesEnEstado_`). `validarRecetaPura_` deja de exigir el envase solo en modos FIJO y PREGUNTAR (EQUIVALENTE sigue exigiéndolo). Dos orígenes con el mismo artículo, uno sin envase y otro con envase, son válidos.
3. Pruebas nuevas:
   - receta con dos orígenes de rendimiento distinto (1 y 0,78): cuando el primero se acaba, el resto sale del segundo con su rendimiento, y las cajas sobrantes se quedan en el destino;
   - origen sin envase con stock en dos envases del mismo artículo: consume primero la partida más antigua, sea del envase que sea;
   - una receta antigua sin `rendimiento` por origen se comporta exactamente igual que antes.
