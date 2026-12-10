# T-077 — Importación a prueba de errores

**Estado:** listo el 10/12/2026.
**Rama:** `ticket/T-077-importacion-segura`, desde `main` = `36ccc52`.
**Sensible:** sí, porque decide qué se aplica al stock. Lleva verificación completa.

## Por qué (casos reales del 09/12)
1. **Informe de salidas filtrado.** Un albarán ya importado con 5 líneas llegó con 1. La app lo marcó como `MODIFICADO_EN_ERP` y guardó una versión que, si se aplicaba, devolvía al stock 4 líneas que sí se habían vendido. Pasó con dos albaranes.
2. **Recepción duplicada borrada en Hispatec.** La app siguió contando sus 80 cajas y nadie avisó.
3. **Recuento o anclaje a mediodía e importación posterior de ventas del mismo día que ya estaban contadas.** Resultado: doble resta en tres albaranes.

## Lo que ya existe (verificado en `36ccc52`; no lo rehagas)
- `ImportacionService._estadoDocumento_` (~l. 703) y la rama equivalente de `confirmar` (~l. 1213): si la firma es distinta, el documento pasa a `MODIFICADO_EN_ERP`. `_registrarVersionesModificadas_` (~l. 1489) guarda la versión y el pendiente.
- `CorreccionService._lineasViejas_` (~l. 205): reconstruye las líneas activas de un documento a partir de `MOVIMIENTOS` y las capas.
- `apiAnularEntrada` y `apiCorregirEntrada` (`Código.js`, ~l. 1764).
- Avisos de la vista previa: `prev.avisos` → `ImportacionLoteService._formatearAvisos_`.
- Recuento: `CuadreService` (motivo `RECUENTO`). Los ajustes de anclaje llevan la referencia `ANCLAJE` (`InicioService`, l. 342).

## A. Un informe incompleto no es un albarán modificado
1. Cuando un documento ya existe y su firma es distinta, compara las líneas nuevas con las que tiene activas.
   - Saca la lógica de `_lineasViejas_` a una función pura compartida. No la dupliques.
   - Compara como multiconjunto de (artículo, envase, cajas), normalizados.
2. **Si las líneas nuevas son un subconjunto estricto de las viejas** (faltan líneas, pero ninguna es nueva ni ha cambiado) y la entidad es la misma, el documento pasa al estado nuevo **`FALTA_EN_INFORME`**:
   - no crea pendiente ni versión, y no cambia el stock;
   - avisa en la vista previa y en el resultado: «AVT27/1056: el informe trae 1 de 5 líneas. Se mantienen las 5. Si de verdad se borraron en Hispatec, corrígelo desde Correcciones.»;
   - suma en el contador nuevo `documentos_incompletos` de `IMPORTACIONES`. El repositorio añade la cabecera si no existe.
3. Cualquier otro cambio (líneas nuevas, cajas distintas, otra entidad) se trata igual que hoy: `MODIFICADO_EN_ERP`.
4. Los pendientes que ya existen no se tocan.

## B. Documentos que faltan en el informe
1. **Rango del CSV:** la fecha mínima y la máxima de `fecha_documento` original de sus líneas, para cada tipo.
2. **Albaranes de venta ya importados que no vienen en el informe.** El informe de salidas se exporta filtrado por almacén. Si otros almacenes facturan con la misma serie, los huecos en la numeración son normales, así que **no se avisa de los números que no se han visto nunca**.
   - Sí se avisa, por serie, de los albaranes **ya importados** cuyo número cae entre el mínimo y el máximo del CSV, su fecha está dentro del rango y no vienen en el archivo. Ejemplo: «El informe parece incompleto: no trae 2 albaranes de AVT27 que ya estaban importados (1058, 1060). Revisa el filtro del informe».
   - Se listan como mucho 10 números; el resto, «y N más».
   - No cuentan las series ignoradas ni las de abonos.
   - Es solo un aviso.
3. **Recepciones desaparecidas.** Busca en `DOCUMENTOS` las entradas que cumplen las tres condiciones:
   - su `fecha_documento` cae dentro del rango del CSV de recepciones;
   - no vienen en ese CSV;
   - tienen movimientos activos, sin anular.

   Para cada una:
   - **En la vista previa:** «REC/11962 (Proveedor, 07/12, Cocktail I M 80 cj) ya no está en el informe de Hispatec».
   - **Al confirmar:** crea un pendiente con el motivo nuevo **`DESAPARECIDO_EN_ERP`**, uno por documento. Debe ser idempotente: reimportar no lo duplica.
   - **En Pendientes:**
     - si ninguna capa tiene cajas consumidas: botón «Anular entrada», que usa la anulación existente y resuelve el pendiente;
     - si alguna tiene consumo: el texto «Tiene N cajas ya vendidas: hay que corregirla a mano» y solo el botón «Marcar revisado». La corrección guiada queda para T-076.
   - Las salidas no generan pendiente: ya las cubren los avisos del punto B2.

## C. Contar después de importar (doble resta)
1. **En la vista previa**, para cada línea de un documento NUEVO: si existe un ajuste `RECUENTO` o de anclaje del mismo artículo y envase, con fecha de negocio igual o posterior a la de la línea, se avisa:
   - «AVT27/1058 · Rosa 500 · 60 cj (09/12): hay un recuento de Rosa 500 del 09/12 a las 16:11. Si ese recuento ya tenía esta venta descontada, se restará dos veces.»
   - Los avisos se agrupan por documento. Es solo un aviso.
2. **En Cuadre:** al abrir el recuento de una familia, si la última importación de ventas confirmada es anterior a hoy, se muestra el aviso no bloqueante: «Todavía no has importado las ventas de hoy. Cuenta después de importar; si no, las diferencias saldrán falsas.»

## Fuera de este ticket
La equivalencia Volley 60x40 HD Q5 = 60x40 VOLLEY se hace por configuración: es una receta de tipo C, envase equivalente.

## Aceptación
Pruebas nuevas en `test/t077_importacion_segura.test.js`:
1. **Documento incompleto:** un documento importado con 5 líneas y un CSV que trae solo 1 → `FALTA_EN_INFORME`, sin pendiente ni versión, con el stock igual y el aviso «1 de 5».
2. **Cajas cambiadas:** si una línea trae otras cajas → `MODIFICADO_EN_ERP`, como hasta ahora.
3. **Otra entidad:** un subconjunto con otra entidad → `MODIFICADO_EN_ERP`.
4. **Ventas ya importadas que faltan:** con 100, 102 y 104 ya importados, un CSV que trae 100 y 104 avisa del 102. Si un número no se ha visto nunca, no hay aviso. Una serie ignorada no cuenta. Con más de 10 aparece «y N más».
5. **Recepción desaparecida:**
   - dentro del rango y ausente → un pendiente `DESAPARECIDO_EN_ERP`; reimportar no lo duplica;
   - sin consumo → «Anular entrada» la anula y resuelve el pendiente;
   - con consumo → no se puede anular, solo marcar revisado;
   - fuera del rango → nada.
6. **Recuento previo:** con un `RECUENTO` del 09/12 del artículo X:
   - una venta de X del 09/12 → aviso;
   - una venta de X del 10/12 → sin aviso;
   - una venta del artículo Y → sin aviso.
7. **Cuadre sin las ventas de hoy importadas** → aviso.
8. **Invariantes:** `comprobarConsistencia().consistente === true`, y reimportar el mismo CSV no cambia nada.
9. **Seguridad:** las API nuevas, llamadas sin sesión, responden «Acceso no autorizado».
10. **Ninguna prueba existente se debilita.** `node test/run_all.js` y `node test/run_all_fechas.js` terminan con 0 fallos.

## Archivos previstos
- **Servidor:** `src/importacion/ImportacionService.js`, `src/importacion/ImportacionLoteService.js`, `src/importacion/PendientesService.js`, `src/CorreccionService.js` (solo para extraer la función pura), `src/CuadreService.js`, `src/Repository.js` (cabecera `documentos_incompletos` y motivo nuevo) y `src/Código.js`.
- **Pantallas:** `src/ui/app.html` (avisos de la vista previa, Pendientes y aviso de Cuadre).
- **Documentación:** `DATA_MODEL.md`, `docs/GUIA_USO.md` y `docs/API_PUBLICA.md`.
- **Pruebas, informe y ticket:** `test/t077_importacion_segura.test.js`, `logs/T-077/*` y `docs/tickets/T-077-importacion-segura.md`.

## Entrega
`logs/T-077/informe.md` debe incluir:
- un resumen de 5 líneas;
- la salida de las dos baterías de pruebas;
- `git status`;
- `git log --oneline -8`;
- **«Dudas»**, con todo cambio no pedido o hecho fuera de «Archivos previstos».

Haz commit y push de la rama. No fusiones ni despliegues.
