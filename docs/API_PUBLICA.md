# API pública de STOCK-LIGHT

Inventario de todas las funciones globales de `src/`. Lo exige T-023: en Google Apps Script
cualquier función global cuyo nombre **no** termine en `_` se puede invocar desde el navegador
con `google.script.run`, aunque la interfaz no la use. Este documento fija qué hace cada una y
qué nivel de acceso tiene.

## Clasificación

| Clasificación | Significado |
| :--- | :--- |
| **LECTURA** | La app puede llamarla. No modifica stock, configuración ni hojas. |
| **ESCRITURA** | La app puede llamarla. Escribe datos; la auditoría usa siempre `usuarioActual_()` y **nunca** el usuario que envía el navegador. |
| **ADMIN** | Reservada al propietario del script. Empieza con `exigirPropietario_()`, que lanza `Operación reservada al administrador` si el usuario activo no coincide con el efectivo o no se identifica. Se ejecuta desde el editor de Apps Script, no desde la web app. |
| **ENTRADA** | Punto de entrada del cliente (T-020, T-087). `apiLlamar` es el despachador único de las llamadas autenticadas; `apiEntrarConClave`, `apiEstrenarClave`, `apiEntrarConDispositivo`, `apiEntrar`, `apiEstablecerPin` y `apiComprobarSesion` son funciones públicas sin sesión; `apiSalir` cierra la sesión y revoca el dispositivo indicado. `doGet` es la entrada HTTP de la interfaz. |
| **INTERNA** | Función auxiliar pura o de infraestructura. Queda expuesta por la plataforma, pero no toca stock ni configuración y no la usa la interfaz. |

Desde T-020 (D-032), las funciones de LECTURA y ESCRITURA que puede invocar el despachador
—empiecen o no por `api`— comienzan con `exigirSesionApi_();` y solo funcionan dentro del
contexto que fija `apiLlamar`. El rol mínimo de cada una vive en `PERMISOS_API`
(`src/Seguridad.js`): CONSULTA para LECTURA, ENCARGADO para ESCRITURA, y ADMIN para usuarios y
configuración (aunque su clasificación sea LECTURA o ESCRITURA). Un nombre que no esté en
`PERMISOS_API` se rechaza aunque exista como función global. La única excepción es `doGet`
(entrada HTTP), que debe funcionar sin sesión. El disparador diario de copia
(`copiaDiariaProgramada_`) es una función interna privada (sufijo `_`, no expuesta al navegador).

Las funciones de `src/Seguridad.js` (`exigirPropietario_`, `usuarioActual_`, `_emailSesion_`,
`exigirSesionApi_`, `ejecutarConContexto_`, `conContextoDePrueba_`, `crearServicioAcceso_`,
`rolAlcanza_`) y cualquier otra función terminada en `_` **no** aparecen aquí porque Apps Script
no las expone.

## Funciones globales

| Función | Archivo | Clasificación | Notas |
| :--- | :--- | :--- | :--- |
| `initDatabase` | `src/Código.js` | ADMIN | Aprovisiona las hojas maestras. |
| `ejecutarReconstruccionStock` | `src/Código.js` | ADMIN | Reconstruye derivados desde MOVIMIENTOS. |
| `registrarAjusteManual` | `src/Código.js` | ADMIN | Ajuste manual ejecutado desde el editor. |
| `testNucleoAppsScript` | `src/Código.js` | ADMIN | Autodiagnóstico del núcleo. |
| `revisarDocumentoHispatec` | `src/Código.js` | LECTURA | Analiza un documento sin mutar inventario. Exige sesión (T-020). |
| `confirmarDocumentoRevisado` | `src/Código.js` | ESCRITURA | Confirma un documento canónico; usuario del servidor. Exige sesión (T-020). |
| `configurarSpreadsheetId` | `src/Código.js` | ADMIN | Cambia la hoja de trabajo del sistema. |
| `configurarDriveFolderId` | `src/Código.js` | ADMIN | Cambia la carpeta de Drive del sistema. |
| `apiObtenerStockActual` | `src/Código.js` | LECTURA | Stock actual completo. |
| `apiObtenerResumenPorGrupos` | `src/Código.js` | LECTURA | Resumen agregado por grupo de envase. |
| `apiObtenerStockPorGrupo` | `src/Código.js` | LECTURA | Existencias filtradas por grupo. |
| `apiObtenerDetalleGrupo` | `src/Código.js` | LECTURA | Detalle desglosado de un grupo. |
| `apiObtenerDetalleStock` | `src/Código.js` | LECTURA | Saldo de un par artículo + envase. |
| `confirmarCompraPendiente` | `src/Código.js` | ESCRITURA | Confirma una compra pendiente; usuario del servidor. Exige sesión (T-020). |
| `apiIngestarMatrizArticuloEnvase` | `src/Código.js` | ADMIN | Ingesta la matriz artículo-envase en MAESTRO. |
| `apiCambiarEnvasePredeterminado` | `src/Código.js` | ADMIN | Cambia el envase predeterminado de un artículo. |
| `apiObtenerStockVisualResumen` | `src/Código.js` | LECTURA | Resumen visual para las tarjetas del panel. |
| `apiObtenerStockVisualDetalle` | `src/Código.js` | LECTURA | Detalle visual por grupo comercial. |
| `apiClasificarArticuloEnvase` | `src/Código.js` | LECTURA | Clasificación comercial de una combinación. |
| `apiCargarCatalogoHistorico` | `src/Código.js` | ADMIN | Carga un catálogo histórico de combinaciones. |
| `apiObtenerCombinacionesPendientesAsociacion` | `src/Código.js` | LECTURA | Combinaciones pendientes de asociar. |
| `apiObtenerDetallePartidas` | `src/Código.js` | LECTURA | Capas FIFO vivas de una combinación. |
| `apiRegistrarAjustePositivo` | `src/Código.js` | ESCRITURA | Ajuste positivo; usuario del servidor. |
| `apiRegistrarAjusteNegativo` | `src/Código.js` | ESCRITURA | Ajuste negativo; usuario del servidor. |
| `apiRegistrarAjustePartida` | `src/Código.js` | ESCRITURA | Ajuste o destrío dirigido sobre una partida concreta (`id_capa_objetivo`); usuario del servidor; rol ENCARGADO (T-033). |
| `apiListarCombinacionesCatalogo` | `src/Código.js` | LECTURA | Lista única de combinaciones artículo + envase conocidas en CATALOGO, CAPAS_FIFO y STOCK_ACTUAL; rol CONSULTA (T-033). |
| `apiRegistrarReclasificacion` | `src/Código.js` | ESCRITURA | Reclasificación entre formatos; usuario del servidor. |
| `apiGetGruposComerciales` | `src/Código.js` | LECTURA | Obsoleta: se retira en T-012 (D-029). Exige sesión (T-020). |
| `apiUpsertGrupoComercial` | `src/Código.js` | ESCRITURA | Obsoleta: lanza error claro sin escribir (se retira en T-012, D-029). Exige sesión (T-020). |
| `apiGetMatrizArticuloEnvase` | `src/Código.js` | LECTURA | Obsoleta: se retira en T-012 (D-029). Exige sesión (T-020). |
| `apiUpsertMatrizArticuloEnvase` | `src/Código.js` | ESCRITURA | Obsoleta: lanza error claro sin escribir (se retira en T-012, D-029). Exige sesión (T-020). |
| `sembrarCatalogo` | `src/Código.js` | ADMIN | Siembra la configuración inicial del catálogo de forma idempotente (D-029). |
| `apiGetConfiguracionCatalogo` | `src/Código.js` | LECTURA | Devuelve las cuatro tablas de configuración del catálogo (D-029). |
| `apiClasificarCombinacion` | `src/Código.js` | LECTURA | Devuelve la explicación de la clasificación de una combinación (D-029). |
| `apiUpsertReglaClasificacion` | `src/Código.js` | ESCRITURA | Añade o actualiza una regla en REGLAS_CLASIFICACION; usuario del servidor; rol ADMIN (D-029, T-020). |
| `apiUpsertExcepcionCatalogo` | `src/Código.js` | ESCRITURA | Añade o actualiza una excepción en CATALOGO; usuario del servidor; rol ADMIN (D-029, T-020). |
| `apiDecidirSeguimiento` | `src/Código.js` | ESCRITURA | Decide el seguimiento (SEGUIR/IGNORAR) de una combinación, reintenta pendientes, devuelve `aviso_plantilla` si su primera aparición es una recepción y `mensaje_confirmacion` si se elige `falta_recepcion`; usuario del servidor; rol ENCARGADO (T-028, T-079). |
| `apiValidarDocumento` | `src/Código.js` | LECTURA | Valida un documento sin mutar datos. |
| `apiPrevisualizarDocumento` | `src/Código.js` | LECTURA | Previsualización con semáforo. |
| `apiProcesarEntradaDocumento` | `src/Código.js` | ESCRITURA | Procesa una entrada; usuario del servidor. |
| `apiProcesarSalidaDocumento` | `src/Código.js` | ESCRITURA | Procesa una salida; usuario del servidor. |
| `apiPrevisualizarImportacionCsv` | `src/Código.js` | LECTURA | Previsualiza un CSV de Hispatec sin escribir en ninguna hoja (T-007). |
| `apiConfirmarImportacionCsv` | `src/Código.js` | ESCRITURA | Confirma un CSV de Hispatec en lote; usuario del servidor (T-007). |
| `apiPrevisualizarLote` | `src/Código.js` | LECTURA | Previsualiza juntos varios CSV; simula primero las recepciones y encadena el estado para las ventas; rol ENCARGADO (T-048). |
| `apiConfirmarLote` | `src/Código.js` | ESCRITURA | Confirma los CSV del lote en el orden de la vista previa; usuario del servidor; rol ENCARGADO (T-048). |
| `apiPrevisualizarStockInicial` | `src/Código.js` | ESCRITURA | Previsualiza un CSV de stock inicial sin escribir; rol ADMIN (T-011). |
| `apiConfirmarStockInicial` | `src/Código.js` | ESCRITURA | Confirma el stock inicial en un solo lock; rol ADMIN y usuario del servidor (T-011). |
| `apiListarPendientes` | `src/Código.js` | LECTURA | Lista los pendientes agrupados por motivo y documento; rol CONSULTA (T-008). |
| `apiReintentarPendientes` | `src/Código.js` | ESCRITURA | Reintenta los pendientes de stock insuficiente y seguimiento desconocido; usuario del servidor; rol ENCARGADO (T-008). |
| `apiMarcarPendienteResuelto` | `src/Código.js` | ESCRITURA | Marca un pendiente (`MODIFICADO_EN_ERP` o `DESAPARECIDO_EN_ERP`) como RESUELTA y guarda la nota sin tocar stock; usuario del servidor; rol ENCARGADO (T-008, T-077). |
| `apiAnularEntradaDesaparecida` | `src/Código.js` | ESCRITURA | Anula una recepción `DESAPARECIDO_EN_ERP` sin consumos usando la anulación existente y resuelve su pendiente; usuario del servidor; rol ENCARGADO (T-077). |
| `apiConciliarStock` | `src/Código.js` | ADMIN | Compara contra un inventario externo sin alterar existencias. |
| `apiEjecutarAjusteOperativo` | `src/Código.js` | ESCRITURA | Ajuste o reclasificación unificada; usuario del servidor. |
| `apiObtenerLogOperaciones` | `src/Código.js` | LECTURA | Log de trazabilidad operativa. |
| `apiPrevisualizarCorreccionHistorica` | `src/Código.js` | LECTURA | Previsualiza una corrección histórica. |
| `apiEjecutarCorreccionHistorica` | `src/Código.js` | ESCRITURA | Ejecuta una corrección histórica; usuario del servidor. |
| `apiAnularEntrada` | `src/Código.js` | ESCRITURA | Anula una entrada; usuario del servidor. |
| `apiAnularSalida` | `src/Código.js` | ESCRITURA | Anula una salida; usuario del servidor. |
| `apiCorregirEntrada` | `src/Código.js` | ESCRITURA | Corrige una entrada; usuario del servidor. |
| `apiCorregirSalida` | `src/Código.js` | ESCRITURA | Corrige una salida; usuario del servidor. |
| `apiDividirEntrada` | `src/Código.js` | ESCRITURA | Divide una entrada; usuario del servidor. |
| `apiRegistrarReproceso` | `src/Código.js` | ESCRITURA | Registra un reproceso de varias partidas a varios destinos; usuario del servidor (T-009). |
| `apiAnularReproceso` | `src/Código.js` | ESCRITURA | Anula un reproceso si sus destinos no tienen consumos; usuario del servidor (T-009). |
| `apiListarReprocesos` | `src/Código.js` | LECTURA | Lista los reprocesos registrados (T-009). |
| `apiSugerenciasReproceso` | `src/Código.js` | LECTURA | Sugerencias de combinaciones de destinos usadas antes desde una combinación de origen (T-009). |
| `apiSugerenciasCambio` | `src/Código.js` | LECTURA | Destinos habituales de un cambio con proporciones, destrío y veces de uso (T-025). |
| `apiEvaluarCambio` | `src/Código.js` | LECTURA | Compara el rendimiento real de un cambio con el habitual (T-025). |
| `apiPrevisualizarAnulacion` | `src/Código.js` | LECTURA | Vista previa de anulación sin escribir, con las mismas reglas que la anulación real (T-025). |
| `apiListarMovimientos` | `src/Código.js` | LECTURA | Historial de movimientos agrupado por fecha de negocio, con filtros (`tipo`, `variedad`, `fecha`, `desde`, `hasta`, `texto`), resumen diario (`resumen_dia`) y paginado (T-025, T-049). |
| `apiBuscar` | `src/Código.js` | LECTURA | Búsqueda global de variedades, partidas, albaranes y cambios (T-025). |
| `apiListarVersionesPendientes` | `src/Código.js` | LECTURA | Lista las versiones nuevas de documentos modificados pendientes de aplicar (T-027). |
| `apiPrevisualizarVersion` | `src/Código.js` | LECTURA | Previsualiza la aplicación de una versión nueva sin escribir (T-027). |
| `apiAplicarVersion` | `src/Código.js` | ESCRITURA | Aplica una versión nueva en cascada; usuario del servidor (T-027). |
| `apiPrevisualizarAnularAjuste` | `src/Código.js` | LECTURA | Previsualiza la anulación de un ajuste o destrío (T-027). |
| `apiAnularAjuste` | `src/Código.js` | ESCRITURA | Anula un ajuste o destrío; usuario del servidor (T-027). |
| `planificarReproceso` | `src/Reproceso.js` | INTERNA | Valida y planifica movimientos de un reproceso (función pura, T-009). |
| `doGet` | `src/Código.js` | LECTURA | Punto de entrada HTTP que sirve la interfaz. Sin sesión por diseño. |
| `apiArranque` | `src/Código.js` | LECTURA | Devuelve en una sola llamada Inicio, Parte, Cierre (ENCARGADO+), Resumen de la noche (ENCARGADO+), movimientos de hoy y `version_datos`; rol CONSULTA (T-066). |
| `apiObtenerInicio` | `src/Código.js` | LECTURA | Devuelve existencias, serie de 30 días, variedades, pendientes, destrío, importado hasta, últimos movimientos, hora del último movimiento y, si está en caché, el resumen mínimo del cierre (la pantalla pide `apiObtenerCierre` después); rol CONSULTA (T-024, T-043, T-045). |
| `apiObtenerParte` | `src/Código.js` | LECTURA | Devuelve el parte móvil `{ fecha, hora, total, familias: [{ nombre, total, lineas: [{ etiqueta, formato, cajas }] }], sacar_primero, avisos, texto_corto, texto_largo, texto, html, datos }` (estructura VISTA MÓVIL, T-047); rol CONSULTA (T-029). |
| `apiObtenerCuadre` | `src/Código.js` | LECTURA | Devuelve `{ generado_en, id_cuadre, familias }` del cuadre de la noche, con las cajas que debería haber y el último cuadre de cada familia; rol ENCARGADO (T-040). |
| `apiObtenerEstadoRecuento` | `src/Código.js` | LECTURA | Estado del recuento general/por variedad, lista de recuentos y «Se están acabando»; rol ENCARGADO (T-095). |
| `apiAbrirRecuento` | `src/Código.js` | ESCRITURA | Crea o reutiliza un borrador de recuento general o de variedad; rol ENCARGADO (T-095). |
| `apiObtenerHojaRecuento` | `src/Código.js` | LECTURA | Devuelve las partidas de una variedad sin revelar la cifra de la app hasta contarla; rol ENCARGADO (T-095). |
| `apiGuardarVariedadRecuento` | `src/Código.js` | ESCRITURA | Guarda el borrador de una variedad con control de conflicto entre usuarios; rol ENCARGADO (T-095). |
| `apiAplicarSeEstanAcabando` | `src/Código.js` | ESCRITURA | Aplica un recuento puntual sobre una sola partida de «Se están acabando»; rol ENCARGADO (T-095). |
| `apiPrevisualizarRecuento` | `src/Código.js` | LECTURA | Simula el recuento, calcula huella previa y documentos posteriores al corte sin escribir; rol ENCARGADO (T-095). |
| `apiAplicarRecuento` | `src/Código.js` | ESCRITURA | Aplica el recuento en un solo `_persistir`, cierra deudas antiguas y actualiza el corte; GENERAL solo ADMIN, VARIEDAD ENCARGADO (T-095). |
| `apiDeshacerRecuento` | `src/Código.js` | ESCRITURA | Deshace el último recuento si no hubo movimientos posteriores en sus artículos; rol ADMIN (T-095). |
| `apiConfirmarCuadreFamilia` | `src/Código.js` | ESCRITURA | Confirma el recuento de una familia, guarda las líneas contadas en `CUADRE_LINEAS` y la fila de `CUADRES`, y crea o difiere los ajustes `RECUENTO` según el flujo de revisión de descuadres; usuario del servidor; rol ENCARGADO (T-040, T-046). |
| `adminConfigurarBajoPedido` | `src/Código.js` | ADMIN | Configura artículos confeccionados bajo pedido (`CONFECCION = BAJO_PEDIDO`) y sus orígenes de granel en `REGLAS_CLASIFICACION`, y reintenta pendientes en espera; editor de Apps Script (T-046). |
| `adminConfigurarRecetas` | `src/Código.js` | ADMIN | Carga recetas de confección y envases equivalentes en bloque en la hoja `RECETAS` de forma idempotente; editor de Apps Script (T-055). |
| `apiListarRecetas` | `src/Código.js` | LECTURA | Lista las recetas de confección configuradas; rol ADMIN (T-055). |
| `apiGuardarReceta` | `src/Código.js` | ESCRITURA | Crea una receta o una nueva versión con fecha `desde` nueva sin reescribir versiones anteriores; usuario del servidor; rol ADMIN (T-055). |
| `apiDesactivarReceta` | `src/Código.js` | ESCRITURA | Desactiva una receta existente por su identificador sin borrarla; usuario del servidor; rol ADMIN (T-055). |
| `apiListarConfeccionesPendientes` | `src/Código.js` | LECTURA | Lista las confecciones pendientes de origen (opcionalmente por fecha) con propuesta FIFO por prioridad; rol ENCARGADO (T-055). |
| `apiResolverConfeccion` | `src/Código.js` | ESCRITURA | Descuenta los orígenes de una confección pendiente (`AJUSTE −1 A_CONFECCION`) y la marca `RESUELTA` de forma idempotente; usuario del servidor; rol ENCARGADO (T-055). |
| `apiDescartarConfeccion` | `src/Código.js` | ESCRITURA | Descarta una confección pendiente sin movimientos con nota obligatoria; usuario del servidor; rol ENCARGADO (T-055). |
| `apiConciliar` | `src/Código.js` | ESCRITURA | Concilia deudas abiertas ejecutando `saldarDeudas_` (opcionalmente filtradas por `desde`/`hasta`); `simular: true` por defecto no escribe; rol ENCARGADO/ADMIN (T-062). |
| `apiSugerirAltaProducto` | `src/Código.js` | LECTURA | Sugiere familia, tipo, color, si el artículo se vende sin haber entrado nunca (`opciones_sin_entrada` con las 3 opciones) y si su primera aparición es una recepción (`aviso_plantilla`) para el alta guiada en Pendientes; rol ENCARGADO (T-055, T-079). |
| `apiObtenerProductosAjustes` | `src/Código.js` | LECTURA | Devuelve familias, tipos, colores, reglas de `PARTE_LINEAS` y artículos/envases existentes para Ajustes · «Productos y recetas»; rol ADMIN (T-055). |
| `apiGuardarProductoAjustes` | `src/Código.js` | ESCRITURA | Añade, edita o desactiva familias, tipos o reglas de `PARTE_LINEAS` desde Ajustes · «Productos y recetas»; usuario del servidor; rol ADMIN (T-055). |
| `apiPreguntarAgente` | `src/Código.js` | LECTURA | Consulta al asistente de IA de solo lectura (solo escribe en `LOG_IA`); cualquier rol con sesión válida (T-056a). |
| `apiProgresoAgente` | `src/Código.js` | LECTURA | Devuelve el paso de progreso en curso de una pregunta al asistente desde `CacheService`; cualquier rol con sesión válida (T-056a). |
| `adminRepararImportaciones` | `src/Código.js` | ADMIN | Detecta las filas desplazadas de `IMPORTACIONES`; simula por defecto y persiste la reparación solo con `{ simular: false }` (T-061). |
| `apiEstadoAgente` | `src/Código.js` | LECTURA | Devuelve estado, modelo, modelo de revisión, modelo para leer hojas (`HOJAS_MODELO`), gasto y preguntas del mes y tope mensual del asistente sin exponer la clave; rol ADMIN (T-056a, T-056b, T-089). |
| `apiConfigurarAgente` | `src/Código.js` | ESCRITURA | Actualiza `AGENTE_ACTIVO`, `AGENTE_MODELO`, `AGENTE_MODELO_REVISION`, `HOJAS_MODELO` y `AGENTE_TOPE_USD_MES` en ScriptProperties sin aceptar ni guardar la clave; rol ADMIN (T-056a, T-056b, T-089). |
| `apiRevisarDiaAgente` | `src/Código.js` | LECTURA | Ejecuta la «Revisión del día» de solo lectura con el asistente de IA y guarda los hallazgos validados en `REVISIONES_IA` y el coste en `LOG_IA`; rol ENCARGADO (T-056b). |
| `apiObtenerRevisionAgente` | `src/Código.js` | LECTURA | Devuelve la última revisión guardada en `REVISIONES_IA` para una fecha sin llamar a la API externa; rol ENCARGADO (T-056b). |
| `apiConfirmarOrdenAgente` | `src/Código.js` | ESCRITURA | Confirma y ejecuta una orden preparada por el asistente usando únicamente el `id_orden` guardado en servidor (comprobando usuario, estado, caducidad, rol y huella bajo bloqueo); rol ENCARGADO (ADMIN para día de carga, equivalencias, recetas y no seguir) (T-056b, T-067). |
| `apiRechazarOrdenAgente` | `src/Código.js` | ESCRITURA | Marca como `RECHAZADA` una orden preparada por el asistente; solo puede rechazarla quien la pidió; rol ENCARGADO (T-056b). |
| `apiDescartarHallazgoRevision` | `src/Código.js` | ESCRITURA | Guarda un hallazgo de la revisión del día como descartado en `REVISIONES_IA` para que no vuelva a salir para ese artículo y envase; rol ENCARGADO (T-067). |
| `adminConfigurarClientesFechaEntrega` | `src/Código.js` | ADMIN | Guarda la lista de clientes cuyas ventas traen fecha de entrega (día siguiente) en la propiedad `CLIENTES_FECHA_ENTREGA` (JSON); editor de Apps Script (T-049). |
| `apiAnalizarDescuadres` | `src/Código.js` | LECTURA | Analiza los descuadres del cuadre y la confección del día y devuelve propuestas agrupadas (`confeccion`, `avisos`, `sin_explicacion`); rol ENCARGADO (T-046). |
| `apiConfirmarDescuadre` | `src/Código.js` | ESCRITURA | Confirma una propuesta de revisión de descuadres (`A_CONFECCION`, `DESTRIO`, `RECUENTO` o `CAJA_MAL_PUESTA`), evitando ajustes dobles con el cuadre; usuario del servidor; rol ENCARGADO (T-046). |
| `apiConfirmarTodasConfecciones` | `src/Código.js` | ESCRITURA | Confirma en lote todas las propuestas de confección pendientes de una fecha; usuario del servidor; rol ENCARGADO (T-046). |
| `apiDeshacerDescuadre` | `src/Código.js` | ESCRITURA | Deshace una confirmación de revisión de descuadres anulando exactamente los movimientos o reprocesos creados y devolviendo la propuesta a pendiente; usuario del servidor; rol ENCARGADO (T-046). |
| `apiCambiarDiaCarga` | `src/Código.js` | ESCRITURA | Cambia la columna `dia_carga` de un albarán ya importado en `DOCUMENTOS` sin reescribir movimientos ni tocar el FIFO; deja constancia en `LOG_OPERACIONES`; usuario del servidor; rol ADMIN (T-054). |
| `apiCorregirFechaPartida` | `src/Código.js` | ESCRITURA | Corrige `fecha_capa` en `CAPAS_FIFO` y `fecha_negocio` del movimiento creador (única excepción a D-022), rechaza si hay consumos anteriores y revierte si `comprobarConsistencia()` falla; usuario del servidor; rol ADMIN (T-054). |
| `apiObtenerCierre` | `src/Código.js` | LECTURA | Devuelve el estado de los 3 pasos del cierre del día (`importar`, `resumen`, `parte`) con compatibilidad para cierres antiguos de 6 pasos; rol ENCARGADO (T-043, T-063). |
| `apiMarcarPasoCierre` | `src/Código.js` | ESCRITURA | Marca a mano un paso del cierre (`resumen` o `parte` en `HECHO`, sin bloquear por deudas); usuario del servidor; rol ENCARGADO (T-043, T-063). |
| `apiResumenNoche` | `src/Código.js` | LECTURA | Devuelve el resumen de la noche de una fecha: importado (con contadores T-062), confecciones deducidas, deudas abiertas/saldadas, avisos (incluidos nuevos artículos de recepción para plantilla de salidas) y estado (`EN_BALANCE`/`CON_AVISOS`); rol CONSULTA (T-063, T-079). |
| `apiDescartarLineasCuadre` | `src/Código.js` | ESCRITURA | Marca como `DESCARTADA` las líneas pendientes de `CUADRE_LINEAS` de una fecha con nota, sin tocar el stock; usuario del servidor; rol ADMIN (T-063). |
| `apiObtenerFiabilidad` | `src/Código.js` | LECTURA | Devuelve la racha de noches en regla, los umbrales y el histórico diario de fiabilidad (máximo 60 días, solo lectura); rol ENCARGADO (T-060). |
| `apiObtenerLectorHojas` | `src/Código.js` | LECTURA | Devuelve el código del lector de hojas de muelle sin etiquetas `script` (solo lectura, sin tocar hojas); rol ENCARGADO (T-088). |
| `adminPrepararHojasMuelle` | `src/Código.js` | ADMIN | Crea las hojas `AGRICULTORES`, `HOJAS_LECTURAS`, `HOJAS_MUELLE` y `HOJAS_LINEAS` que falten y la carpeta privada de Drive «STOCK LIGHT HOJAS»; idempotente; reservada al propietario (T-089). |
| `apiLeerHoja` | `src/Código.js` | ESCRITURA | Valida la entrada, guarda la foto enderezada en Drive y ejecuta dos lecturas de Claude en paralelo (`fetchAll`), registrando coste y campos en `HOJAS_LECTURAS` y `LOG_IA` sin tocar el stock; rol ENCARGADO (T-089). |
| `apiConfirmarHoja` | `src/Código.js` | ESCRITURA | Repite las comprobaciones del servidor sobre los valores confirmados y guarda `HOJAS_MUELLE` y `HOJAS_LINEAS` bajo bloqueo e idempotencia sin tocar el stock; rol ENCARGADO (T-089). |
| `apiListarHojas` | `src/Código.js` | LECTURA | Lista las hojas del muelle guardadas en un rango de fechas (por defecto 7 días) con su último estado (`CONFIRMADA`/`ANULADA`); rol ENCARGADO (T-089). |
| `apiAnularHoja` | `src/Código.js` | ESCRITURA | Añade una fila `ANULADA` con motivo obligatorio en `HOJAS_MUELLE` sin modificar filas previas ni tocar el stock; rol ENCARGADO (T-089). |
| `apiResumenLecturas` | `src/Código.js` | LECTURA | Devuelve métricas de precisión de lecturas de hojas (confirmadas, campos, % bien, errores sin aviso, coste medio y desglose por modelo); rol ENCARGADO (T-089). |
| `apiExplicarDiferencia` | `src/Código.js` | ESCRITURA | Guarda la causa y la nota opcional de una diferencia en una línea de `CUADRE_LINEAS` sin tocar el stock; usuario del servidor; rol ENCARGADO (T-060). |
| `apiObtenerPartida` | `src/Código.js` | LECTURA | Devuelve origen, consumos y destinos de reproceso de una partida; rol CONSULTA (T-024). |
| `apiObtenerFichaVariedad` | `src/Código.js` | LECTURA | Devuelve el total, calibres, matriz por fecha, partidas vivas, últimos días y movimientos de una variedad; rol CONSULTA (T-050). |
| `apiListarExclusiones` | `src/Código.js` | LECTURA | Lista clientes excluidos y nombres comerciales fuera; rol CONSULTA (T-031). |
| `apiListarEquivalencias` | `src/Código.js` | LECTURA | Lista las equivalencias de nombre de artículo para recepciones; rol CONSULTA (T-032). |
| `apiConfirmarDocumentoRevisado` | `src/Código.js` | ESCRITURA | Confirma un documento revisado; usuario del servidor. |
| `apiGetMaestroArticulos` | `src/Código.js` | LECTURA | Catálogo maestro de artículos. |
| `apiGetMaestroEnvases` | `src/Código.js` | LECTURA | Catálogo maestro de envases. |
| `apiSubirYAnalizarPdf` | `src/Código.js` | LECTURA | Analiza un PDF sin mutar stock. |
| `apiLlamar` | `src/Código.js` | ENTRADA | Despachador único: valida la sesión, comprueba `PERMISOS_API`, fija el contexto de usuario y lo limpia en `finally`. |
| `apiEntrar` | `src/Código.js` | ENTRADA | Abre sesión con token + PIN (acceso antiguo; deja de valer en cuanto el usuario tiene contraseña). Devuelve el código de causa si falla (T-042, T-087). |
| `apiEstablecerPin` | `src/Código.js` | ENTRADA | Fija el PIN inicial o tras regenerar el enlace (acceso antiguo; deja de valer si el usuario tiene contraseña). |
| `apiEntrarConClave` | `src/Código.js` | ENTRADA | Abre sesión con usuario y contraseña (PBKDF2-HMAC-SHA256 + `CLAVE_SECRETO_APP`); opcionalmente recuerda el dispositivo 30 días (T-087). |
| `apiEstrenarClave` | `src/Código.js` | ENTRADA | Comprueba la contraseña provisional, guarda la contraseña definitiva y abre sesión (T-087). |
| `apiEntrarConDispositivo` | `src/Código.js` | ENTRADA | Abre sesión con un token de dispositivo recordado válido, incluso si el usuario está bloqueado por fallos de contraseña (T-087). |
| `apiComprobarSesion` | `src/Código.js` | ENTRADA | Comprobación ligera de sesión (LECTURA sin rol mínimo): valida y renueva la sesión guardada; devuelve `{ ok, nombre, rol }` o `{ ok: false }` (T-042). |
| `apiSalir` | `src/Código.js` | ENTRADA | Borra la sesión indicada y revoca el dispositivo si se proporciona su token (T-020, T-087). |
| `adminConfigurarUrlApp` | `src/Código.js` | ADMIN | Configura la propiedad `URL_APP` (`https://script.google.com/macros/s/.../exec`) para el enlace de la aplicación (T-042). |
| `adminPrepararAccesos` | `src/Código.js` | ADMIN | Asigna usuario y contraseña provisional (72 h) a cada usuario activo que aún no tenga contraseña; idempotente; reservada al propietario (T-087). |
| `adminRecuperarAcceso` | `src/Código.js` | ADMIN | Genera una contraseña provisional nueva (72 h) para el ADMIN activo más antiguo y cierra sus sesiones/dispositivos; reservada al propietario (T-087). |
| `adminMedirVelocidad` | `src/Código.js` | ADMIN | Cronometra `obtenerInicio`, `obtenerCuadre`, `obtenerCierre`, `listarMovimientos` y `listarPendientes`; con `grupoFicha` opcional mide también `obtenerFichaVariedad` con caché caliente (T-045, T-050). |
| `adminConfigurarLecturaEnBloque` | `src/Código.js` | ADMIN | Activa o desactiva el interruptor `LECTURA_EN_BLOQUE` (`SI`/`NO`, apagado por defecto) que habilita `batchGet` en `preloadTables` (T-045). |
| `adminCompararLecturas` | `src/Código.js` | ADMIN | Compara campo a campo la lectura normal (`getValues`) frente a `batchGet` en todas las hojas de `preloadTables` y registra diferencias o `IGUALES`, sin escribir nada (T-045). |
| `crearUsuario` | `src/Código.js` | ADMIN | Crea un usuario desde el editor y devuelve su enlace personal una sola vez. |
| `regenerarEnlace` | `src/Código.js` | ADMIN | Regenera el enlace de un usuario e invalida sus sesiones. |
| `desactivarUsuario` | `src/Código.js` | ADMIN | Desactiva a un usuario e invalida su enlace y sus sesiones. |
| `listarUsuarios` | `src/Código.js` | ADMIN | Lista los usuarios sin tokens, hashes ni sales. |
| `apiListarUsuarios` | `src/Código.js` | LECTURA | Versión para la app de `listarUsuarios`; rol ADMIN. |
| `apiCrearUsuario` | `src/Código.js` | ESCRITURA | Versión para la app de `crearUsuario`; rol ADMIN. |
| `apiCrearUsuarioConClave` | `src/Código.js` | ESCRITURA | Crea un usuario con nombre de acceso y contraseña provisional (72 h); rol ADMIN (T-087). |
| `apiRestablecerClave` | `src/Código.js` | ESCRITURA | Genera una contraseña provisional nueva para un usuario y cierra todas sus sesiones y dispositivos; rol ADMIN (T-087). |
| `apiCerrarSesionesUsuario` | `src/Código.js` | ESCRITURA | Cierra todas las sesiones y revoca todos los dispositivos de un usuario; rol ADMIN (T-087). |
| `apiCambiarMiClave` | `src/Código.js` | ESCRITURA | Cambia la contraseña del usuario de la sesión actual (identificado por `id_usuario` en servidor), cierra sus demás sesiones y devuelve una nueva; rol CONSULTA (T-087). |
| `apiRegenerarEnlace` | `src/Código.js` | ESCRITURA | Versión para la app de `regenerarEnlace`; rol ADMIN. |
| `apiDesactivarUsuario` | `src/Código.js` | ESCRITURA | Versión para la app de `desactivarUsuario`; impide desactivarse a sí mismo o al último ADMIN; rol ADMIN (T-020, T-087). |
| `apiEjecutarPruebaAisladaInicializacion` | `src/Código.js` | ADMIN | Prueba aislada de inicialización en la hoja autorizada. |
| `normalizeCommercialText` | `src/CommercialGroupResolver.js` | INTERNA | Normaliza texto comercial. |
| `extraerCalibreYCategoria` | `src/CalibreCategoria.js` | INTERNA | Extrae calibre y categoría de un artículo. |
| `claveOrdenArticulo` | `src/OrdenExistencias.js` | INTERNA | Clave de orden de un artículo: variedad base, categoría y calibre (T-039). |
| `compararArticulos` | `src/OrdenExistencias.js` | INTERNA | Orden total de artículo + envase para la ficha de Existencias (T-039). |
| `construirDesgloseOrdenado` | `src/OrdenExistencias.js` | INTERNA | Bloques del desglose por variedad y categoría, con subtotales (T-039). |
| `clasificarCombinacion` | `src/Catalogo.js` | INTERNA | Clasifica una combinación artículo + envase de forma pura (D-029). |
| `explicarCombinacion` | `src/Catalogo.js` | INTERNA | Explica la evaluación de atributos y agrupaciones de una combinación (D-029). |
| `cumpleFiltro` | `src/Catalogo.js` | INTERNA | Evalúa un filtro declarativo sobre un mapa de atributos (D-029). |
| `normalizeDocKey` | `src/DeduplicationService.js` | INTERNA | Normaliza la clave de un documento. |
| `buildDocumentIdentityKey` | `src/DeduplicationService.js` | INTERNA | Construye la identidad tipo + serie + número. |
| `buildLineIdentityKey` | `src/DeduplicationService.js` | INTERNA | Construye la identidad de una línea. |
| `checkDocumentDuplicate` | `src/DeduplicationService.js` | INTERNA | Detecta documentos duplicados. |
| `filterBatchForOverlaps` | `src/DeduplicationService.js` | INTERNA | Filtra solapamientos de un lote. |
| `extractPdfVectorialStreams` | `src/DriveService.js` | INTERNA | Extrae texto vectorial de un PDF. |
| `normalizeHeaderName` | `src/ImportSchema.js` | INTERNA | Normaliza un encabezado CSV. |
| `resolveHeaderMapping` | `src/ImportSchema.js` | INTERNA | Resuelve encabezados contra un esquema. |
| `parseCSV` | `src/ImportSchema.js` | INTERNA | Parsea texto CSV. |
| `buildStockKey` | `src/InventoryEngine.js` | INTERNA | Construye la clave artículo + envase. |
| `validateMovementInput` | `src/InventoryEngine.js` | INTERNA | Valida la entrada de un movimiento. |
| `sortFifoLayers` | `src/InventoryEngine.js` | INTERNA | Ordena capas por FIFO. |
| `calculateAvailableStock` | `src/InventoryEngine.js` | INTERNA | Calcula el stock disponible. |
| `processMovement` | `src/InventoryEngine.js` | INTERNA | Cálculo puro de un movimiento. |
| `rebuildStockFromMovements` | `src/InventoryEngine.js` | INTERNA | Reconstrucción pura desde MOVIMIENTOS. |
| `createNormalizedLine` | `src/NormalizedDocument.js` | INTERNA | Crea una línea canónica. |
| `createNormalizedDocument` | `src/NormalizedDocument.js` | INTERNA | Crea un documento canónico. |
| `_getResolveHeaderMappingAE` | `src/ArticuloEnvaseValidator.js` | INTERNA | Resuelve la dependencia de mapeo de encabezados. |
| `_getParseCSVAE` | `src/ArticuloEnvaseValidator.js` | INTERNA | Resuelve la dependencia de parseo CSV. |
| `_getArticuloEnvaseHeaderSynonyms` | `src/ArticuloEnvaseValidator.js` | INTERNA | Sinónimos de encabezados artículo-envase. |
| `_getArticuloEnvaseSchemaSpec` | `src/ArticuloEnvaseValidator.js` | INTERNA | Esquema artículo-envase. |
| `_getDiagnosticCodesAE` | `src/ArticuloEnvaseValidator.js` | INTERNA | Códigos de diagnóstico. |
| `_getDiagnosticReportClassAE` | `src/ArticuloEnvaseValidator.js` | INTERNA | Clase de informe de diagnóstico. |
| `_getResolveHeaderMappingME` | `src/MaestroEnvasesValidator.js` | INTERNA | Resuelve la dependencia de mapeo de encabezados. |
| `_getParseCSVME` | `src/MaestroEnvasesValidator.js` | INTERNA | Resuelve la dependencia de parseo CSV. |
| `_getEnvasesHeaderSynonyms` | `src/MaestroEnvasesValidator.js` | INTERNA | Sinónimos de encabezados de envases. |
| `_getEnvasesSchemaSpec` | `src/MaestroEnvasesValidator.js` | INTERNA | Esquema de envases. |
| `_getDiagnosticCodesME` | `src/MaestroEnvasesValidator.js` | INTERNA | Códigos de diagnóstico. |
| `_getDiagnosticReportClassME` | `src/MaestroEnvasesValidator.js` | INTERNA | Clase de informe de diagnóstico. |
| `normalizarNombre` | `src/Normalizacion.js` | INTERNA | Normaliza el nombre de artículo o envase según D-003. |
| `parsearNumeroEs` | `src/Normalizacion.js` | INTERNA | Parsea un número con coma decimal. |
| `parsearFechaDdMmYyyy` | `src/Normalizacion.js` | INTERNA | Parsea una fecha `dd/mm/yyyy`. |
| `hoyMadrid` | `src/Fechas.js` | INTERNA | Fecha de hoy en la zona Europe/Madrid. |
| `normalizarFechaNegocio` | `src/Fechas.js` | INTERNA | Normaliza una fecha de negocio a `YYYY-MM-DD`. |
| `csvNormalizarNombre` | `src/importacion/CsvHispatecParser.js` | INTERNA | Normaliza nombres del CSV de Hispatec. |
| `csvParsearNumeroEs` | `src/importacion/CsvHispatecParser.js` | INTERNA | Parsea números con coma decimal del CSV. |
| `csvParsearFecha` | `src/importacion/CsvHispatecParser.js` | INTERNA | Parsea fechas del CSV de Hispatec. |
| `csvSinBom` | `src/importacion/CsvHispatecParser.js` | INTERNA | Elimina el BOM del texto CSV. |
| `filaCabecera` | `src/importacion/CsvHispatecParser.js` | INTERNA | Detecta la fila de cabecera del CSV. |
| `detectarTipo` | `src/importacion/CsvHispatecParser.js` | INTERNA | Detecta el tipo de documento del CSV. |
| `leerRegistrosCsv` | `src/importacion/CsvHispatecParser.js` | INTERNA | Lee los registros de un CSV de Hispatec. |
| `parsear` | `src/importacion/CsvHispatecParser.js` | INTERNA | Parsea el CSV a líneas canónicas. |
| `clasificadorPrefijosPredeterminados` | `src/importacion/ClasificadorLineas.js` | INTERNA | Prefijos de serie por defecto para la importación. |
| `clasificadorTieneValor` | `src/importacion/ClasificadorLineas.js` | INTERNA | Indica si un valor no está vacío. |
| `clasificadorSerieCuenta` | `src/importacion/ClasificadorLineas.js` | INTERNA | Comprueba si una serie encaja con los prefijos. |
| `clasificadorEstado` | `src/importacion/ClasificadorLineas.js` | INTERNA | Devuelve una copia de la línea con estado y mensaje. |
| `clasificar` | `src/importacion/ClasificadorLineas.js` | INTERNA | Clasifica las líneas canónicas de importación. |
| `clasificadorCompararNumerosTexto` | `src/importacion/ClasificadorLineas.js` | INTERNA | Compara números o textos de forma estable. |
| `clasificadorCompararLineas` | `src/importacion/ClasificadorLineas.js` | INTERNA | Ordena líneas por número de línea. |
| `clasificadorClaveDocumento` | `src/importacion/ClasificadorLineas.js` | INTERNA | Construye la clave tipo + serie + número de un documento. |
| `clasificadorCompararDocumentos` | `src/importacion/ClasificadorLineas.js` | INTERNA | Ordena documentos por fecha, tipo, serie y número. |
| `agruparEnDocumentos` | `src/importacion/ClasificadorLineas.js` | INTERNA | Agrupa líneas clasificadas en documentos. |
| `resumenImportacion` | `src/importacion/ClasificadorLineas.js` | INTERNA | Resume una importación por estado y documento. |
| `nuevoId` | `src/Ids.js` | INTERNA | Genera un identificador único con prefijo (D-024). |
| `extraerConsumosFifoDeObservaciones` | `src/Libro.js` | INTERNA | Extrae el desglose de consumos FIFO de observaciones. |
| `anexarConsumosFifoAObservaciones` | `src/Libro.js` | INTERNA | Anexa el desglose de consumos FIFO a observaciones. |
| `clonarEstadoLibro` | `src/Libro.js` | INTERNA | Clona profundamente el estado del libro. |
| `_keyLibro` | `src/Libro.js` | INTERNA | Clave de stock canónica para el libro. |
| `_ordenarCapasFifo` | `src/Libro.js` | INTERNA | Ordena capas FIFO por fecha y clave. |
| `_resolverFechaNegocioMovimiento` | `src/Libro.js` | INTERNA | Normaliza la fecha de negocio de un movimiento. |
| `_generarIdLibro` | `src/Libro.js` | INTERNA | Generador interno de IDs con nuevoId. |
| `_calcularDisponibleCapas` | `src/Libro.js` | INTERNA | Calcula saldo de cajas disponibles en capas activas. |
| `aplicarMovimiento` | `src/Libro.js` | INTERNA | Aplica un movimiento de forma pura sobre el estado (D-022). |
| `ordenarMovimientosPorSecuencia` | `src/Libro.js` | INTERNA | Ordena movimientos por secuencia ascendente (D-022). |
| `reconstruir` | `src/Libro.js` | INTERNA | Reconstruye estado determinista desde MOVIMIENTOS (D-012, D-022). |
| `adminCrearCopiaManual` | `src/Código.js` | ADMIN | Crea una copia de seguridad MANUAL de la hoja de datos. |
| `adminInstalarCopiaDiaria` | `src/Código.js` | ADMIN | Instala o reinstala el disparador diario de copia a las 23:00. |
| `adminConfigurarCarpetaCopias` | `src/Código.js` | ADMIN | Persiste la carpeta de Drive de las copias (`BACKUP_FOLDER_ID`). |
| `adminConfigurarParte` | `src/Código.js` | ADMIN | Guarda los destinatarios y la hora del parte diario en ScriptProperties (T-029). |
| `adminConfigurarLineasParte` | `src/Código.js` | ADMIN | Carga en la hoja `PARTE_LINEAS` las líneas configurables del parte móvil (`familia, orden, etiqueta, formato, articulo_contiene, envase_contiene, categoria, activo`); reservada al propietario (T-047). |
| `adminConfigurarClientesExcluidos` | `src/Exclusiones.js` | ADMIN | Añade patrones de clientes cuyas ventas no pasan por el almacén; idempotente (T-031). |
| `adminConfigurarArticulosFuera` | `src/Exclusiones.js` | ADMIN | Crea o actualiza reglas de seguimiento NO para nombres comerciales fuera; idempotente (T-031). |
| `adminConfigurarEquivalencias` | `src/Equivalencias.js` | ADMIN | Añade o actualiza equivalencias descripción de recepción → nombre de artículo; idempotente (T-032). |
| `adminConfigurarFuenteEntradas` | `src/Código.js` | ADMIN | Cambia FUENTE_ENTRADAS entre COMPRAS y RECEPCIONES (T-032). |
| `adminConfigurarFechaCorte` | `src/FechaCorte.js` | ADMIN | Fija o quita FECHA_CORTE_IMPORTACION; devuelve el valor anterior y el nuevo (T-037). |
| `adminInstalarParteDiario` | `src/Código.js` | ADMIN | Instala o reinstala el disparador diario del parte a la hora configurada, en Europe/Madrid (T-029). |
| `adminEnviarParteAhora` | `src/Código.js` | ADMIN | Envía el parte ahora por correo para probarlo desde el editor (T-029). |
| `adminInstalarStockLight` | `src/Instalacion.js` | ADMIN | Puesta en marcha idempotente: provisiona hojas, siembra el catálogo si está vacío, instala la copia diaria y crea el primer ADMIN (T-011). |
| `adminPrevisualizarStockInicialDesdeHoja` | `src/Código.js` | ADMIN | Previsualiza la hoja `STOCK_INICIAL_ENTRADA` sin escribir (T-011). |
| `adminConfirmarStockInicialDesdeHoja` | `src/Código.js` | ADMIN | Confirma la hoja `STOCK_INICIAL_ENTRADA` con hash; `anadir` permite una segunda carga (T-011). |
| `copiaDiariaProgramada_` | `src/Código.js` | INTERNA | Función interna del disparador diario de copia de seguridad (23:00; sufijo `_`, no expuesta al navegador; omite la copia si ya existe una DIARIA de hoy; T-018, T-074). |
| `nombreCopiaSeguridad` | `src/BackupService.js` | INTERNA | Genera el nombre canónico de una copia en Europe/Madrid. |
| `existeCopiaDiariaDeHoy` | `src/BackupService.js` | INTERNA | Comprueba si ya hay una copia DIARIA con la fecha de hoy en el nombre. |
| `seleccionarCopiasABorrar` | `src/BackupService.js` | INTERNA | Elige las copias DIARIA más antiguas que sobran; nunca toca MANUAL ni PRE_DESPLIEGUE. |
| `apiUltimaAuditoria` | `src/Código.js` | LECTURA | Devuelve la última autoauditoría guardada en `AUDITORIA` (cacheada por versión de datos); rol ENCARGADO (T-068). |
| `apiAuditarAhora` | `src/Código.js` | ESCRITURA | Ejecuta la autoauditoría diaria manualmente (incluyendo el aviso ámbar de artículos seguidos que entran pero no salen en 7 días) y guarda su fila en `AUDITORIA`; rol ADMIN (T-068, T-079). |
| `adminConfigurarAuditoria` | `src/Código.js` | ADMIN | Configura los destinatarios del correo de autoauditoría (`AUDITORIA_DESTINATARIOS`); reservada al propietario (T-068). |
| `adminInstalarAuditoriaDiaria` | `src/Código.js` | ADMIN | Instala o reinstala los disparadores diarios de autoauditoría (23:30) y correo matinal (07:30); idempotente, reservada al propietario (T-068). |
| `adminExportarConfiguracion` | `src/Código.js` | ADMIN | Exporta las hojas y propiedades de configuración de negocio (sin datos, `USUARIOS` ni clave de API) a un JSON en la carpeta de copias de Drive; reservada al propietario (T-073). |
| `adminPrevisualizarImportacionConfiguracion` | `src/Código.js` | ADMIN | Previsualiza un archivo JSON de configuración sin escribir nada y devuelve diferencias por hoja/propiedad, avisos y la `huella` de confirmación; reservada al propietario (T-073). |
| `adminImportarConfiguracion` | `src/Código.js` | ADMIN | Importa la configuración tras verificar la `huella` y crear una copia `PRE_CONFIGURACION`, invalidando `DATOS_VERSION` y dejando registro en `LOG_OPERACIONES`; idempotente, reservada al propietario (T-073). |

## Respuesta de inicio: `variedades[].desglose` (T-039)

`apiObtenerInicio` devuelve en cada variedad un campo `desglose` con el orden de la hoja
VISTA MOVIL del Excel (variedad → categoría → calibre de grande a pequeño), calculado por
`src/OrdenExistencias.js`:

| Campo | Tipo | Descripción |
| :--- | :--- | :--- |
| `variedadBase` | texto | Nombre normalizado sin las palabras de categoría (`EXTRA`, `I`, `II`), sin el calibre y sin el sufijo `KG`/`UNID`. |
| `categoriaCorta` | texto | `Extra`, `Cat. I`, `Cat. II` o `''`. |
| `cajas` | número | Subtotal del bloque (suma de sus líneas). |
| `lineas` | lista | `{ articulo, envase, cajas }`, una por artículo + envase; las líneas con 0 cajas no salen. |

El orden de los bloques y de las líneas es el de `compararArticulos` (variedad base →
categoría → calibre → envase → artículo). `variedades[].partidas` usa ese mismo orden y, a
igualdad, fecha ascendente y `id_capa`; `sale_primero` y `dias` siguen siendo los de la
partida más antigua de la variedad. La interfaz usa `desglose` cuando está presente y, si no,
mantiene el orden anterior por cajas.
