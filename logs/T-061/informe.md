# T-061 — Informe de limpieza

## Resumen de 5 líneas

Rama: `ticket/T-061-limpieza`.
Commits: `ff357ae` (ticket), `6b43b19` (implementación) y `27f3491` (prueba de simulación admin).
Pruebas: `node test/run_all.js` — 68 suites, 674 superadas, 0 fallidas.
Aceptación: seis puntos comprobados; no se ejecutó la reparación sobre DEV.
Dudas: se actualizó la prueba T-050 por el nuevo contrato; `docs/API_PUBLICA.md` se añadió con autorización del usuario.

## Causa confirmada del punto 2

La fila histórica se desplazó cuando se escribieron registros con el esquema nuevo bajo una cabecera anterior a T-031, que aún no tenía `lineas_cliente_excluido` antes de `estado`. El código de `_normalizarFilaImportacion_` y su historial (corrección T-054) documentan la firma: `estado` deja de ser uno de los estados válidos mientras `ultimo_tramo` contiene `CONFIRMADA`. Hasta ahora la corrección solo se aplicaba al leer, en memoria. `appendRecords` y `replaceTable` actuales ya mapean por el nombre de la cabecera real; la prueba T-061 lo verifica con columnas reordenadas y el flujo de `MovementService._persistir`.

No inspeccioné las filas reales de DEV ni corrí la reparación allí. La causa se confirmó en el código y se reprodujo solo con filas inventadas; el ticket reserva la reparación real al director técnico.

## API afectadas por el punto 4

La sanitización común se aplica al último argumento objeto en `apiLlamar`, por lo que cubre todas las funciones registradas en `PERMISOS_API`; no se repitió código en cada wrapper. Además, el extractor estricto de infraestructura ya usado por las APIs del asistente dejó de aceptar `limites` como objeto plano. La prueba dinámica usa la API de escritura `apiRegistrarAjustePartida`; la prueba estática recorre el registro completo y verifica la frontera común.

`apiLlamar` cubre: `apiObtenerStockActual`, `apiObtenerResumenPorGrupos`, `apiObtenerStockPorGrupo`, `apiObtenerDetalleGrupo`, `apiObtenerDetalleStock`, `apiObtenerStockVisualResumen`, `apiObtenerStockVisualDetalle`, `apiClasificarArticuloEnvase`, `apiObtenerCombinacionesPendientesAsociacion`, `apiObtenerDetallePartidas`, `apiGetConfiguracionCatalogo`, `apiClasificarCombinacion`, `apiValidarDocumento`, `apiPrevisualizarDocumento`, `apiObtenerLogOperaciones`, `apiPrevisualizarCorreccionHistorica`, `apiGetMaestroArticulos`, `apiGetMaestroEnvases`, `apiSubirYAnalizarPdf`, `apiPrevisualizarImportacionCsv`, `apiPrevisualizarLote`, `apiGetGruposComerciales`, `apiGetMatrizArticuloEnvase`, `apiListarReprocesos`, `apiSugerenciasReproceso`, `apiListarPendientes`, `apiSugerenciasCambio`, `apiEvaluarCambio`, `apiPrevisualizarAnulacion`, `apiListarMovimientos`, `apiBuscar`, `apiObtenerInicio`, `apiObtenerParte`, `apiObtenerCuadre`, `apiObtenerCierre`, `apiAnalizarDescuadres`, `apiListarConfeccionesPendientes`, `apiSugerirAltaProducto`, `apiObtenerPartida`, `apiObtenerFichaVariedad`, `apiListarVersionesPendientes`, `apiPrevisualizarVersion`, `apiPrevisualizarAnularAjuste`, `apiListarExclusiones`, `apiListarEquivalencias`, `apiListarCombinacionesCatalogo`, `apiPreguntarAgente`, `apiProgresoAgente`, `apiListarUsuarios`, `apiEstadoAgente`, `apiRegistrarAjustePositivo`, `apiRegistrarAjusteNegativo`, `apiRegistrarAjustePartida`, `apiRegistrarReclasificacion`, `apiProcesarEntradaDocumento`, `apiProcesarSalidaDocumento`, `apiEjecutarAjusteOperativo`, `apiEjecutarCorreccionHistorica`, `apiAnularEntrada`, `apiAnularSalida`, `apiCorregirEntrada`, `apiCorregirSalida`, `apiDividirEntrada`, `apiRegistrarReproceso`, `apiAnularReproceso`, `apiConfirmarDocumentoRevisado`, `apiConfirmarImportacionCsv`, `apiConfirmarLote`, `apiReintentarPendientes`, `apiMarcarPendienteResuelto`, `apiAplicarVersion`, `apiAnularAjuste`, `apiConfirmarCuadreFamilia`, `apiConfirmarDescuadre`, `apiConfirmarTodasConfecciones`, `apiDeshacerDescuadre`, `apiResolverConfeccion`, `apiDescartarConfeccion`, `apiMarcarPasoCierre`, `apiDecidirSeguimiento`, `apiUpsertGrupoComercial`, `apiUpsertMatrizArticuloEnvase`, `apiRevisarDiaAgente`, `apiObtenerRevisionAgente`, `apiConfirmarOrdenAgente`, `apiRechazarOrdenAgente`, `apiUpsertReglaClasificacion`, `apiUpsertExcepcionCatalogo`, `apiPrevisualizarStockInicial`, `apiConfirmarStockInicial`, `apiCrearUsuario`, `apiRegenerarEnlace`, `apiDesactivarUsuario`, `apiCambiarDiaCarga`, `apiCorregirFechaPartida`, `apiListarRecetas`, `apiGuardarReceta`, `apiDesactivarReceta`, `apiObtenerProductosAjustes`, `apiGuardarProductoAjustes`, `apiConfigurarAgente`, `apiComprobarSesion`, `apiSalir`.

Las APIs del asistente que usan el extractor estricto son `apiPreguntarAgente`, `apiProgresoAgente`, `apiRevisarDiaAgente`, `apiObtenerRevisionAgente`, `apiConfirmarOrdenAgente` y `apiRechazarOrdenAgente`.

## `git status`

Captura previa al commit de entrega de este informe: solo quedaban sin seguimiento los cuatro informes locales preexistentes y `logs/T-061/`; no había cambios rastreados sin commit.

## `git log --oneline -5`

Captura previa al commit de entrega: `27f3491`, `6b43b19`, `ff357ae`, `bba0682`, `fe1be9f`.

## Dudas

- `docs/API_PUBLICA.md` no aparecía en «Archivos previstos». Se añadió tras autorización expresa del usuario para clasificar la nueva API global `adminRepararImportaciones`.
- `test/t050_ficha_variedad.test.js` no aparecía en «Archivos previstos». Su aserción esperaba `MOR` como fragmento de `MORADO`, en conflicto con el punto 5. El ticket ordena registrar la discrepancia antes de ajustar la prueba; quedó anotada aquí antes del cambio. La expectativa ahora valida que el fragmento no encuentra un artículo y que el término completo conserva la búsqueda sin acentos.
- `docs/tickets/T-056a-preguntale.md` estaba sin seguimiento y chocaba con el archivo rastreado en `origin/main`; se preservó en `stash@{0}` para poder cambiar de rama, sin modificarlo ni incluirlo. Los archivos locales `logs/T-011/fusion.md`, `logs/T-026/fusion.md`, `logs/T-029/fusion.md` y `logs/T-030/fusion.md` permanecieron intactos.
