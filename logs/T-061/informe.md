# T-061 — Informe de limpieza

## Corrección 1

Rama: `ticket/T-061-limpieza`, rebasada sobre `origin/main` en `38236bd` (T-060).
La búsqueda general conserva nombre exacto y palabras enteras; si no hay resultados, completa cada palabra por prefijo. El fragmento sigue disponible para cliente, proveedor y documento.
`moresco g` devuelve G; `moresco gg` y `gg moresco` devuelven GG; `mor` encuentra Moresco y `gg mor` devuelve GG.
`apiObtenerFiabilidad` y `apiExplicarDiferencia` quedaron conservadas y probadas por `apiLlamar` con opciones hostiles; la búsqueda del asistente conserva palabras enteras.
Pruebas: `node test/run_all.js` — 69 suites, 684 superadas, 0 fallidas. Salida: `logs/T-061/tests.txt`.

### Cambios de Corrección 1

- `src/OperacionesService.js`: fallback por prefijo cuando no hay coincidencias de palabras enteras; los campos de artículo y envase no usan coincidencia por fragmento.
- `test/t061_limpieza.test.js`: regresiones para prefijos, orden de palabras y para la limpieza de opciones de los dos endpoints de T-060 al pasar por `apiLlamar`.
- `test/t050_ficha_variedad.test.js`: restaurada exactamente desde `origin/main`; `ops.buscar('MOR')` sigue encontrando «Tomate Morado Ficticio» por prefijo.
- El rebase conservó los cambios de T-060 en `Código.js`, `Seguridad.js` y `Repository.js`; las API de fiabilidad siguen en el registro/permisos y exportadas.

### Dudas de Corrección 1

- Ningún cambio fuera del alcance pedido en esta corrección. La reutilización existente de extracción de palabras del asistente se mantiene sin cambiar su coincidencia por palabras enteras.

## Resumen de 5 líneas

Rama: `ticket/T-061-limpieza`, rebasada sobre `origin/main` (`38236bd`).
Commits T-061: `f91b46c` (ticket), `0e1a56a` (implementación), `5035fa1` (simulación) y `c2a0a3a` (pruebas/informe).
Pruebas: `node test/run_all.js` — 69 suites, 684 superadas, 0 fallidas.
Aceptación: seis puntos y Corrección 1 comprobados; no se ejecutó la reparación sobre DEV.
Dudas: Corrección 1, ninguna fuera del alcance pedido; T-050 quedó igual que en `main`. Se conserva la nota de autorización previa para `docs/API_PUBLICA.md`.

## Causa confirmada del punto 2

La fila histórica se desplazó cuando se escribieron registros con el esquema nuevo bajo una cabecera anterior a T-031, que aún no tenía `lineas_cliente_excluido` antes de `estado`. El código de `_normalizarFilaImportacion_` y su historial (corrección T-054) documentan la firma: `estado` deja de ser uno de los estados válidos mientras `ultimo_tramo` contiene `CONFIRMADA`. Hasta ahora la corrección solo se aplicaba al leer, en memoria. `appendRecords` y `replaceTable` actuales ya mapean por el nombre de la cabecera real; la prueba T-061 lo verifica con columnas reordenadas y el flujo de `MovementService._persistir`.

No inspeccioné las filas reales de DEV ni corrí la reparación allí. La causa se confirmó en el código y se reprodujo solo con filas inventadas; el ticket reserva la reparación real al director técnico.

## API afectadas por el punto 4

La sanitización común se aplica al último argumento objeto en `apiLlamar`, por lo que cubre todas las funciones registradas en `PERMISOS_API`; no se repitió código en cada wrapper. Además, el extractor estricto de infraestructura ya usado por las APIs del asistente dejó de aceptar `limites` como objeto plano. La prueba dinámica compara opciones normales y hostiles para `apiRegistrarAjustePartida`, `apiObtenerFiabilidad` y `apiExplicarDiferencia`; la prueba estática recorre el registro completo y verifica la frontera común.

`apiLlamar` cubre: `apiObtenerStockActual`, `apiObtenerResumenPorGrupos`, `apiObtenerStockPorGrupo`, `apiObtenerDetalleGrupo`, `apiObtenerDetalleStock`, `apiObtenerStockVisualResumen`, `apiObtenerStockVisualDetalle`, `apiClasificarArticuloEnvase`, `apiObtenerCombinacionesPendientesAsociacion`, `apiObtenerDetallePartidas`, `apiGetConfiguracionCatalogo`, `apiClasificarCombinacion`, `apiValidarDocumento`, `apiPrevisualizarDocumento`, `apiObtenerLogOperaciones`, `apiPrevisualizarCorreccionHistorica`, `apiGetMaestroArticulos`, `apiGetMaestroEnvases`, `apiSubirYAnalizarPdf`, `apiPrevisualizarImportacionCsv`, `apiPrevisualizarLote`, `apiGetGruposComerciales`, `apiGetMatrizArticuloEnvase`, `apiListarReprocesos`, `apiSugerenciasReproceso`, `apiListarPendientes`, `apiSugerenciasCambio`, `apiEvaluarCambio`, `apiPrevisualizarAnulacion`, `apiListarMovimientos`, `apiBuscar`, `apiObtenerInicio`, `apiObtenerParte`, `apiObtenerCuadre`, `apiObtenerCierre`, `apiAnalizarDescuadres`, `apiListarConfeccionesPendientes`, `apiSugerirAltaProducto`, `apiObtenerPartida`, `apiObtenerFichaVariedad`, `apiListarVersionesPendientes`, `apiPrevisualizarVersion`, `apiPrevisualizarAnularAjuste`, `apiListarExclusiones`, `apiListarEquivalencias`, `apiListarCombinacionesCatalogo`, `apiPreguntarAgente`, `apiProgresoAgente`, `apiListarUsuarios`, `apiEstadoAgente`, `apiRegistrarAjustePositivo`, `apiRegistrarAjusteNegativo`, `apiRegistrarAjustePartida`, `apiRegistrarReclasificacion`, `apiProcesarEntradaDocumento`, `apiProcesarSalidaDocumento`, `apiEjecutarAjusteOperativo`, `apiEjecutarCorreccionHistorica`, `apiAnularEntrada`, `apiAnularSalida`, `apiCorregirEntrada`, `apiCorregirSalida`, `apiDividirEntrada`, `apiRegistrarReproceso`, `apiAnularReproceso`, `apiConfirmarDocumentoRevisado`, `apiConfirmarImportacionCsv`, `apiConfirmarLote`, `apiReintentarPendientes`, `apiMarcarPendienteResuelto`, `apiAplicarVersion`, `apiAnularAjuste`, `apiConfirmarCuadreFamilia`, `apiConfirmarDescuadre`, `apiConfirmarTodasConfecciones`, `apiDeshacerDescuadre`, `apiResolverConfeccion`, `apiDescartarConfeccion`, `apiMarcarPasoCierre`, `apiDecidirSeguimiento`, `apiUpsertGrupoComercial`, `apiUpsertMatrizArticuloEnvase`, `apiRevisarDiaAgente`, `apiObtenerRevisionAgente`, `apiConfirmarOrdenAgente`, `apiRechazarOrdenAgente`, `apiUpsertReglaClasificacion`, `apiUpsertExcepcionCatalogo`, `apiPrevisualizarStockInicial`, `apiConfirmarStockInicial`, `apiCrearUsuario`, `apiRegenerarEnlace`, `apiDesactivarUsuario`, `apiCambiarDiaCarga`, `apiCorregirFechaPartida`, `apiListarRecetas`, `apiGuardarReceta`, `apiDesactivarReceta`, `apiObtenerProductosAjustes`, `apiGuardarProductoAjustes`, `apiConfigurarAgente`, `apiComprobarSesion`, `apiSalir`.

Las APIs del asistente que usan el extractor estricto son `apiPreguntarAgente`, `apiProgresoAgente`, `apiRevisarDiaAgente`, `apiObtenerRevisionAgente`, `apiConfirmarOrdenAgente` y `apiRechazarOrdenAgente`. T-060 añade `apiObtenerFiabilidad` y `apiExplicarDiferencia`; ambas pasan por la limpieza común de `apiLlamar`.

## `git status` (antes del commit de Corrección 1)

Quedaban modificados `logs/T-061/aceptacion.md`, `logs/T-061/informe.md` y `logs/T-061/tests.txt`. Los cuatro informes locales `logs/T-011/fusion.md`, `logs/T-026/fusion.md`, `logs/T-029/fusion.md` y `logs/T-030/fusion.md` seguían sin seguimiento y se preservaron.

## `git log --oneline -5` (antes del commit de Corrección 1)

Captura previa al commit de Corrección 1: `c2a0a3a`, `5035fa1`, `0e1a56a`, `f91b46c`, `38236bd`.

## Dudas

- `docs/API_PUBLICA.md` no aparecía en «Archivos previstos». Se añadió tras autorización expresa del usuario para clasificar la nueva API global `adminRepararImportaciones`.
- `test/t050_ficha_variedad.test.js` quedó restaurada desde `origin/main` según Corrección 1; `MOR` vuelve a probar la coincidencia por prefijo con «Tomate Morado Ficticio».
- `docs/tickets/T-056a-preguntale.md` estaba sin seguimiento y chocaba con el archivo rastreado en `origin/main`; se preservó en `stash@{0}` para poder cambiar de rama, sin modificarlo ni incluirlo. Los archivos locales `logs/T-011/fusion.md`, `logs/T-026/fusion.md`, `logs/T-029/fusion.md` y `logs/T-030/fusion.md` permanecieron intactos.
