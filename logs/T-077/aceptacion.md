# Aceptación T-077 — Importación a prueba de errores

Fecha: 2026-12-10
Rama: `ticket/T-077-importacion-segura` (desde `main` = `36ccc52`)
Suite principal: `node test/run_all.js` → 80/80 suites, 778 pruebas superadas, 0 fallidas (`logs/T-077/tests.txt`).
Suite fechas: `node test/run_all_fechas.js` → +1d, +7d, +30d TODO EN VERDE, 0 fallos (`logs/T-077/tests_fechas.txt`).

## Comprobación punto por punto (`test/t077_importacion_segura.test.js`)

1. **Documento de salida incompleto (subconjunto estricto multiconjunto, misma entidad)**:
   - Verificado en prueba 1 (`test/t077_importacion_segura.test.js`): documento `AVT27/1056` de 5 líneas reimportado con solo 1 línea queda marcado `FALTA_EN_INFORME`, no genera pendiente ni versión, mantiene el stock intacto, emite el aviso `«AVT27/1056: el informe trae 1 de 5 líneas. Se mantienen las 5. Si de verdad se borraron en Hispatec, corrígelo desde Correcciones.»` en vista previa y confirmación, y suma 1 en `IMPORTACIONES.documentos_incompletos`.
2. **Subconjunto con cambio de cajas → `MODIFICADO_EN_ERP`**:
   - Verificado en prueba 2: al cambiar las cajas de una línea del subconjunto, se clasifica `MODIFICADO_EN_ERP` (no `FALTA_EN_INFORME`).
3. **Subconjunto con distinta entidad → `MODIFICADO_EN_ERP`**:
   - Verificado en prueba 3: al cambiar el cliente/entidad del documento, se clasifica `MODIFICADO_EN_ERP` (no `FALTA_EN_INFORME`).
4. **Ventas ya importadas que faltan**:
   - Verificado en prueba 4: cuando hay albaranes ya importados cuyo número cae entre el mínimo y el máximo de la serie en el CSV y su `fecha_documento` está dentro del rango del CSV, se emite un aviso por serie (`El informe parece incompleto: no trae N albarán/es de SERIE que ya estaba/n importado/s (...). Revisa el filtro del informe.`). No avisa por números nunca vistos ni documentos fuera del rango de fechas, omite series ignoradas y abonos, resume > 10 con `y N más`, y no bloquea.
5. **Recepciones desaparecidas en Hispatec (rango CSV + Pendientes + anular/consumo)**:
   - Verificado en prueba 5: recepciones en `DOCUMENTOS` dentro del rango min/max de `fecha_documento` del CSV de recepciones con movimientos activos sin anular generan aviso en vista previa y pendiente idempotente `DESAPARECIDO_EN_ERP` al confirmar; recepciones fuera del rango no generan pendiente. Si no tiene cajas consumidas permite `Anular entrada` (`apiAnularEntradaDesaparecida`) anulando capas y resolviendo el pendiente; si tiene cajas vendidas bloquea la anulación y deja `Marcar revisado`.
6. **Recuento / anclaje previo al día de la venta**:
   - Verificado en prueba 6: si existe `RECUENTO` o `ANCLAJE` activo para el mismo `(articulo, envase)` con `fecha_negocio >= fecha_documento` de una venta nueva, se genera el aviso por documento; no se genera en fechas posteriores ni en otros artículos.
7. **Aviso en Cuadre si no se han importado las ventas de hoy**:
   - Verificado en prueba 7: `CuadreService.obtenerCuadre()` devuelve `aviso_ventas_hoy` no bloqueante cuando la última importación confirmada de ventas es anterior a hoy (Europe/Madrid) y devuelve `null` cuando hay importación confirmada de ventas hoy.
8. **Seguridad y permisos en nueva API**:
   - Verificado en prueba 8 y en `t020_acceso.test.js` / `t074_superficie.test.js`: `apiAnularEntradaDesaparecida` está registrada en `PERMISOS_API` con rol mínimo `'ENCARGADO'`, ejecuta `exigirSesionApi_()`, rechaza llamadas sin sesión con «Acceso no autorizado» y pasa las reglas de superficie segura.
9. **Función pura compartida y pantallas UI**:
   - Verificado en prueba 9, en `t027_correcciones.test.js` (12/12) y en `t069_inicio.test.js` (7/7): `CorreccionService.extraerLineasActivasDocumento_` centraliza las líneas activas sin duplicar lógica; `src/ui/app.html` contempla `FALTA_EN_INFORME`, `DESAPARECIDO_EN_ERP`, `apiAnularEntradaDesaparecida`, `Anular entrada`, `cajas ya vendidas: hay que corregirla a mano` y `cuadreAvisoVentas` (`aviso_ventas_hoy`), manteniendo el delta de `app.html` dentro del límite de `t069_inicio`.
10. **Suites completas sin regresiones ni pruebas debilitadas**:
   - `node test/run_all.js`: 80 suites / 778 pruebas superadas / 0 fallidas.
   - `node test/run_all_fechas.js`: +1d, +7d, +30d TODO EN VERDE / 0 fallos.
