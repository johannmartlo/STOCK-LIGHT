# Aceptación T-079 — Avisos de artículos nuevos

Fecha: 2026-12-10
Rama: `ticket/T-079-avisos-articulos` (desde `main` = `8eb13f6`)

## Comprobación punto por punto (`test/t079_avisos_articulos.test.js`)

1. **Venta sin entrada previa y tercera opción «Falta la recepción en Hispatec»**:
   - Verificado en pruebas 1 y 5: `CatalogoService.sugerirAltaProducto` devuelve `nunca_entro: true` y `opciones_sin_entrada` con 3 opciones (`RECETA`, `BAJO_PEDIDO`, `FALTA_RECEPCION`); `src/ui/app.html` muestra los 3 `<input type="radio" name="origenNuncaEntro">` sin ninguno marcado por defecto y exige elegir una antes de confirmar.
   - Al elegir «Falta la recepción en Hispatec» (`falta_recepcion: true`), `apiDecidirSeguimiento` devuelve `mensaje_confirmacion: 'Queda pendiente de la recepción; se salda sola cuando la importes'`, deja el artículo en `SEGUIMIENTO = SI` sin crear receta ni regla `BAJO_PEDIDO` y aplica la venta dejando la deuda abierta en `CONFECCIONES_PENDIENTES`; al importar la recepción después, la deuda pasa a `SALDADA` con `comprobarConsistencia().consistente === true`.
2. **Aviso de plantilla de salidas en recepción nueva (alta y Resumen de la noche)**:
   - Verificado en pruebas 2 y 5: cuando un artículo nuevo aparece primero en recepciones (`esPrimeraAparicionRecepcion_`), `apiSugerirAltaProducto` y `apiDecidirSeguimiento` devuelven `primera_aparicion_recepcion: true` y `aviso_plantilla: 'Añádelo también a la plantilla del informe de salidas de Hispatec; si no, sus ventas no llegarán a la app'`.
   - `ResumenNocheService.resumen(fecha)` incluye ese día en `avisos.plantilla_salidas` la línea `'Nuevo: <artículo legible>. Comprueba que está en la plantilla de salidas'`, renderizada en ámbar por `SLCierre.renderResumenNocheHtml` (wrapper en `src/ui/app.html`), y deja de aparecer al día siguiente.
3. **Autoauditoría (entradas en 7 días, sin salidas y stock creciendo)**:
   - Verificado en prueba 3 y en `t068_autoauditoria.test.js` (10/10): `AuditoriaService.auditar` añade `A7_ENTRA_SIN_SALIR` en `avisos_adicionales` (preservando las 11 comprobaciones base de T-068) y eleva el estado a `AMBAR` con el texto `«<artículo>: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?»` cuando el artículo seguido tiene >= 7 días de historia, entradas en los últimos 7 días, 0 salidas en esos 7 días (contando como salida todo movimiento con signo negativo excepto ajustes `RECUENTO`, `ANCLAJE`, `CORRECCION` y `ANULACION`) y crecimiento de stock; no salta si hubo ventas o consumo por receta (`A_CONFECCION`), ni si tiene < 7 días de historia, pero sí salta si solo tuvo un `RECUENTO` negativo; también se propaga al correo matinal y al bloque de autoauditoría del Resumen de la noche.
4. **Seguridad**:
   - Verificado en prueba 4: `apiSugerirAltaProducto`, `apiDecidirSeguimiento`, `apiResumenNoche`, `apiAuditarAhora` y `apiUltimaAuditoria` sin sesión responden `Acceso no autorizado`.
5. **Suites completas sin debilitar pruebas existentes**:
   - `node test/run_all.js`: 82 suites, 792 pruebas superadas, 0 fallidas (`logs/T-079/tests.txt`).
   - `node test/run_all_fechas.js`: verificación multi-fecha (`logs/T-079/tests_fechas.txt`).
