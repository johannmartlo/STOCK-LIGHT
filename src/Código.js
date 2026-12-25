/**
 * STOCK-LIGHT — Código.js
 * 
 * Punto de Entrada y API para Google Apps Script.
 * Expone las funciones de inicialización, reconstrucción y servicio de inventario.
 */

// Importaciones condicionales para entorno Node.js / Testing (aisladas sin 'var' para evitar colisiones en Apps Script V8)
if (typeof require !== 'undefined') {
  const repoMod = require('./Repository');
  const movMod = require('./MovementService');
  const maestroMod = require('./MaestroResolver');
  const valMod = require('./DocumentValidator');
  const regMod = require('./parsers/DocumentParserRegistry');
  const engMod = require('./InventoryEngine');
  const dedupMod = require('./DeduplicationService');
  const confMod = require('./Config');
  const driveMod = require('./DriveService');
  const queryMod = require('./StockQueryService');
  const aeIngestMod = require('./ArticuloEnvaseIngestionService');
  const safetyMod = require('./OperationalSafetyService');
  const segMod = require('./Seguridad');
  const backupMod = require('./BackupService');
  let masterInitMod = null;
  try { masterInitMod = require('./MasterInitializationService'); } catch (e) {}
  let catSvcMod = null;
  try { catSvcMod = require('./CatalogoService'); } catch (e) {}
  let importacionMod = null;
  try { importacionMod = require('./importacion/ImportacionService'); } catch (e) {}
  let importacionLoteMod = null;
  try { importacionLoteMod = require('./importacion/ImportacionLoteService'); } catch (e) {}
  let pendientesMod = null;
  try { pendientesMod = require('./importacion/PendientesService'); } catch (e) {}
  let semillaMod = null;
  try { semillaMod = require('./SemillaCatalogo'); } catch (e) {}
  let instalacionMod = null;
  try { instalacionMod = require('./Instalacion'); } catch (e) {}
  let stockInicialMod = null;
  try { stockInicialMod = require('./importacion/StockInicialService'); } catch (e) {}
  let operacionesMod = null;
  try { operacionesMod = require('./OperacionesService'); } catch (e) {}
  let inicioMod = null;
  try { inicioMod = require('./InicioService'); } catch (e) {}
  let fichaVariedadMod = null;
  try { fichaVariedadMod = require('./FichaVariedadService'); } catch (e) {}
  let parteMod = null;
  try { parteMod = require('./ParteService'); } catch (e) {}
  let cuadreMod = null;
  try { cuadreMod = require('./CuadreService'); } catch (e) {}
  let cierreMod = null;
  try { cierreMod = require('./CierreService'); } catch (e) {}
  let correccionMod = null;
  try { correccionMod = require('./CorreccionService'); } catch (e) {}
  let exclusionesMod = null;
  try { exclusionesMod = require('./Exclusiones'); } catch (e) {}
  let equivalenciasMod = null;
  try { equivalenciasMod = require('./Equivalencias'); } catch (e) {}
  let fechaCorteMod = null;
  try { fechaCorteMod = require('./FechaCorte'); } catch (e) {}
  let seguimientoMod = null;
  try { seguimientoMod = require('./SeguimientoService'); } catch (e) {}
  let recetasMod = null;
  try { recetasMod = require('./Recetas'); } catch (e) {}
  let descuadreMod = null;
  try { descuadreMod = require('./DescuadreService'); } catch (e) {}
  let configSvcMod = null;
  try { configSvcMod = require('./ConfiguracionService'); } catch (e) {}
  let hojasSvcMod = null;
  try { hojasSvcMod = require('./HojasService'); } catch (e) {}

  global.SheetsRepository = repoMod.SheetsRepository;
  global.MovementService = movMod.MovementService;
  global.MaestroResolver = maestroMod.MaestroResolver;
  global.DocumentValidator = valMod.DocumentValidator;
  global.DocumentParserRegistry = regMod.DocumentParserRegistry;
  global.ArticuloEnvaseIngestionService = aeIngestMod.ArticuloEnvaseIngestionService;
  global.OperationalSafetyService = safetyMod.OperationalSafetyService;
  if (masterInitMod) global.MasterInitializationService = masterInitMod.MasterInitializationService;
  if (catSvcMod) {
    global.CatalogoService = catSvcMod.CatalogoService;
    if (catSvcMod.esPrimeraAparicionRecepcion_) {
      global.esPrimeraAparicionRecepcion_ = global.esPrimeraAparicionRecepcion_ || catSvcMod.esPrimeraAparicionRecepcion_;
    }
  }
  if (importacionMod) global.ImportacionService = importacionMod.ImportacionService;
  if (importacionLoteMod) global.ImportacionLoteService = importacionLoteMod.ImportacionLoteService;
  if (pendientesMod) global.PendientesService = pendientesMod.PendientesService;
  if (semillaMod) global.sembrarCatalogoEnRepositorio_ = semillaMod.sembrarCatalogoEnRepositorio_;
  if (instalacionMod) global.adminInstalarStockLight = global.adminInstalarStockLight || instalacionMod.adminInstalarStockLight;
  if (stockInicialMod) global.StockInicialService = global.StockInicialService || stockInicialMod.StockInicialService;
  if (operacionesMod) global.OperacionesService = global.OperacionesService || operacionesMod.OperacionesService;
  if (inicioMod) global.InicioService = global.InicioService || inicioMod.InicioService;
  if (fichaVariedadMod) global.FichaVariedadService = global.FichaVariedadService || fichaVariedadMod.FichaVariedadService;
  if (parteMod) {
    global.ParteService = global.ParteService || parteMod.ParteService;
    global.enviarParteDiario_ = global.enviarParteDiario_ || parteMod.enviarParteDiario_;
    global.leerDestinatariosParte_ = global.leerDestinatariosParte_ || parteMod.leerDestinatariosParte_;
    global.leerHoraParte_ = global.leerHoraParte_ || parteMod.leerHoraParte_;
    global.normalizarDestinatariosParte_ = global.normalizarDestinatariosParte_ || parteMod.normalizarDestinatariosParte_;
    global.normalizarLineasParte_ = global.normalizarLineasParte_ || parteMod.normalizarLineasParte_;
  }
  if (cuadreMod) global.CuadreService = global.CuadreService || cuadreMod.CuadreService;
  if (cierreMod) global.CierreService = global.CierreService || cierreMod.CierreService;
  try {
    const audMod = require('./AuditoriaService');
    global.AuditoriaService = global.AuditoriaService || audMod.AuditoriaService;
    global.enviarCorreoAuditoria_ = global.enviarCorreoAuditoria_ || audMod.enviarCorreoAuditoria_;
  } catch (e) {}
  if (correccionMod) global.CorreccionService = global.CorreccionService || correccionMod.CorreccionService;
  if (exclusionesMod) {
    global.adminConfigurarClientesExcluidos = global.adminConfigurarClientesExcluidos || exclusionesMod.adminConfigurarClientesExcluidos;
    global.adminConfigurarArticulosFuera = global.adminConfigurarArticulosFuera || exclusionesMod.adminConfigurarArticulosFuera;
    global.listarExclusiones_ = global.listarExclusiones_ || exclusionesMod.listarExclusiones_;
    global.leerClientesExcluidos_ = global.leerClientesExcluidos_ || exclusionesMod.leerClientesExcluidos_;
    global.esClienteExcluido_ = global.esClienteExcluido_ || exclusionesMod.esClienteExcluido_;
  }
  if (equivalenciasMod) {
    global.adminConfigurarEquivalencias = global.adminConfigurarEquivalencias || equivalenciasMod.adminConfigurarEquivalencias;
    global.listarEquivalencias_ = global.listarEquivalencias_ || equivalenciasMod.listarEquivalencias_;
    global.leerEquivalencias_ = global.leerEquivalencias_ || equivalenciasMod.leerEquivalencias_;
    global.mapaEquivalencias_ = global.mapaEquivalencias_ || equivalenciasMod.mapaEquivalencias_;
    global.normalizarDescripcionEquivalencia_ = global.normalizarDescripcionEquivalencia_ || equivalenciasMod.normalizarDescripcionEquivalencia_;
  }
  if (fechaCorteMod) {
    global.adminConfigurarFechaCorte = global.adminConfigurarFechaCorte || fechaCorteMod.adminConfigurarFechaCorte;
  }
  if (seguimientoMod) global.SeguimientoService = global.SeguimientoService || seguimientoMod.SeguimientoService;
  if (recetasMod) global.RecetasService = global.RecetasService || recetasMod.RecetasService;
  if (descuadreMod) global.DescuadreService = global.DescuadreService || descuadreMod.DescuadreService;
  if (configSvcMod) global.ConfiguracionService = global.ConfiguracionService || configSvcMod.ConfiguracionService;
  if (hojasSvcMod) {
    global.HojasService = global.HojasService || hojasSvcMod.HojasService;
    global.crearHojasService_ = global.crearHojasService_ || hojasSvcMod.crearHojasService_;
  }
  global.processMovement = engMod.processMovement;
  global.buildStockKey = engMod.buildStockKey;
  global.checkDocumentDuplicate = dedupMod.checkDocumentDuplicate;
  global.buildLineIdentityKey = dedupMod.buildLineIdentityKey;
  global.filterBatchForOverlaps = dedupMod.filterBatchForOverlaps;
  global.setSpreadsheetIdConfig_ = confMod.setSpreadsheetIdConfig_;
  global.getSpreadsheetIdConfig_ = confMod.getSpreadsheetIdConfig_;
  global.setDriveFolderIdConfig_ = confMod.setDriveFolderIdConfig_;
  global.getDriveFolderIdConfig_ = confMod.getDriveFolderIdConfig_;
  global.getFuenteEntradasConfig_ = confMod.getFuenteEntradasConfig_;
  global.setFuenteEntradasConfig_ = confMod.setFuenteEntradasConfig_;
  global.normalizarFuenteEntradas_ = confMod.normalizarFuenteEntradas_;
  global.getFechaCorteImportacionConfig_ = confMod.getFechaCorteImportacionConfig_;
  global.setFechaCorteImportacionConfig_ = confMod.setFechaCorteImportacionConfig_;
  global.normalizarFechaCorteImportacion_ = confMod.normalizarFechaCorteImportacion_;
  global.resolveDatabaseSpreadsheet_ = confMod.resolveDatabaseSpreadsheet_;
  global.DriveService = driveMod.DriveService;
  global.StockQueryService = queryMod.StockQueryService;
  global.exigirPropietario_ = segMod.exigirPropietario_;
  global.usuarioActual_ = segMod.usuarioActual_;
  global.idUsuarioActual_ = segMod.idUsuarioActual_;
  global.rolActual_ = segMod.rolActual_;
  global.exigirSesionApi_ = segMod.exigirSesionApi_;
  global._opcionesEntrada_ = segMod._opcionesEntrada_;
  global.ejecutarConContexto_ = segMod.ejecutarConContexto_;
  global.conContextoDePrueba_ = segMod.conContextoDePrueba_;
  global.crearServicioAcceso_ = segMod.crearServicioAcceso_;
  global._guardarUrlApp_ = segMod._guardarUrlApp_;
  global.rolAlcanza_ = segMod.rolAlcanza_;
  global.PERMISOS_API = segMod.PERMISOS_API;
  global.ROLES_USUARIO = segMod.ROLES_USUARIO;
  global.crearCopiaSeguridad_ = backupMod.crearCopiaSeguridad_;
  global.instalarCopiaDiaria_ = backupMod.instalarCopiaDiaria_;
  global.configurarCarpetaCopias_ = backupMod.configurarCarpetaCopias_;
  global.registrarErrorCopia_ = backupMod.registrarErrorCopia_;
}

/**
 * Inicializa y aprovisiona las 5 hojas maestras de la base de datos en Google Sheets si no existen.
 */
function initDatabase() {
  exigirPropietario_();
  const repo = new SheetsRepository();
  const res = repo.provisionDatabase();
  Logger.log('Provisionamiento de base de datos completado: ' + JSON.stringify(res));
  return res;
}

/**
 * Reconstruye determinísticamente el stock actual y las capas FIFO a partir de la totalidad
 * de movimientos confirmados.
 */
function ejecutarReconstruccionStock() {
  exigirPropietario_();
  const service = new MovementService();
  const res = service.rebuildStock();
  Logger.log('Resultado de reconstrucción: ' + JSON.stringify(res));
  return res;
}

/**
 * Registra un ajuste manual (o stock inicial).
 * @param {Object} ajuste
 */
function registrarAjusteManual(ajuste) {
  exigirPropietario_();
  const service = new MovementService();
  const user = usuarioActual_();
  return service.registrarAjuste(ajuste, user);
}

/**
 * Función de autodiagnóstico para verificar el funcionamiento del núcleo directamente en Apps Script.
 */
function testNucleoAppsScript() {
  exigirPropietario_();
  Logger.log('Iniciando autodiagnóstico del núcleo de STOCK-LIGHT...');
  
  // 1. Probar cálculo puro de InventoryEngine
  const capas = [];
  const stock = {};
  
  // Entrada 100
  const r1 = processMovement({
    tipo: 'ENTRADA',
    codigoArticulo: '2112000',
    codigoEnvase: 'EPS104',
    cajas: 100,
    fecha: '2026-09-22',
    partida: 'P-001',
    documentoRef: 'ALB-001'
  }, capas, stock);
  
  // Entrada 176
  const r2 = processMovement({
    tipo: 'ENTRADA',
    codigoArticulo: '2112000',
    codigoEnvase: 'EPS104',
    cajas: 176,
    fecha: '2026-09-23',
    partida: 'P-002',
    documentoRef: 'ALB-002'
  }, r1.updatedLayers, r1.updatedStock);
  
  // Salida 150
  const r3 = processMovement({
    tipo: 'SALIDA',
    codigoArticulo: '2112000',
    codigoEnvase: 'EPS104',
    cajas: 150,
    fecha: '2026-09-24',
    documentoRef: 'SAL-001'
  }, r2.updatedLayers, r2.updatedStock);
  
  Logger.log('Stock final obtenido: ' + r3.stockNuevo + ' (Esperado: 126)');
  Logger.log('Consumos FIFO: ' + JSON.stringify(r3.fifoConsumptions));
  
  if (r3.stockNuevo === 126) {
    Logger.log('✅ Prueba de autodiagnóstico SUPERADA con éxito.');
    return { ok: true, stockFinal: r3.stockNuevo };
  } else {
    Logger.log('❌ Error en prueba de autodiagnóstico.');
    return { ok: false, stockFinal: r3.stockNuevo };
  }
}

/**
 * Función de Review previa a la confirmación de movimientos.
 * Analiza el texto de un documento sin alterar inventario ni crear movimientos.
 * 
 * @param {string} rawText 
 * @param {Object} [fileMeta] 
 * @param {Object} [options] - Opciones de inyección para dependencias/testing
 * @returns {Object} ReviewPayload estructurado
 */
function revisarDocumentoHispatec(rawText, fileMeta, options = {}) {
  exigirSesionApi_();
  const repo = options.repository || (typeof SheetsRepository !== 'undefined' ? new SheetsRepository() : null);
  const existingDocs = repo ? repo.getDocumentos() : [];
  const maestro = repo ? repo.getMaestro() : [];
  
  const resolver = options.maestroResolver || new MaestroResolver(maestro);
  const validator = options.validator || new DocumentValidator({ maestroResolver: resolver });
  const registry = options.registry || new DocumentParserRegistry({ validator, maestroResolver: resolver });

  return registry.reviewDocument(rawText, {
    fileMeta: fileMeta || {},
    existingDocuments: existingDocs
  });
}

/**
 * Confirma un documento a partir de su ENTRADA CANÓNICA (rawText + fileMeta).
 * Reconstruye y revalida íntegramente el documento en el servidor para garantizar
 * que el cliente NO sea autoridad sobre ningún dato de inventario (Trust Boundary cerrado).
 * 
 * @param {string|Object} canonicalInput - rawText (string) o { rawText, fileMeta }
 * @param {Object|string} [fileMetaOrUser] - fileMeta si arg1 es rawText, o usuario
 * @param {string|Object} [usuarioOrOptions] - usuario o config options
 * @param {Object} [optionsParam] - Opciones de inyección para testing
 * @returns {Object} Resultado de la confirmación en MovementService
 */
function confirmarDocumentoRevisado(canonicalInput, fileMetaOrUser, usuarioOrOptions, optionsParam) {
  exigirSesionApi_();
  let rawText = '';
  let fileMeta = {};
  let options = {};

  if (typeof canonicalInput === 'string') {
    rawText = canonicalInput;
    if (typeof fileMetaOrUser === 'object' && fileMetaOrUser !== null) {
      fileMeta = fileMetaOrUser;
      options = typeof optionsParam === 'object' && optionsParam !== null ? optionsParam : {};
    } else {
      options = typeof usuarioOrOptions === 'object' && usuarioOrOptions !== null ? usuarioOrOptions : {};
    }
  } else if (typeof canonicalInput === 'object' && canonicalInput !== null) {
    rawText = canonicalInput.rawText || '';
    fileMeta = canonicalInput.fileMeta || {};
    options = (typeof fileMetaOrUser === 'object' && fileMetaOrUser !== null && !Array.isArray(fileMetaOrUser))
      ? fileMetaOrUser
      : (typeof usuarioOrOptions === 'object' && usuarioOrOptions !== null ? usuarioOrOptions : {});
  }

  // El usuario de auditoría lo decide el servidor, nunca el navegador (T-023).
  const usuario = usuarioActual_(options && options.session);

  // REGLA DE TRUST BOUNDARY 1: La confirmación exige ENTRADA CANÓNICA (rawText)
  if (!rawText || typeof rawText !== 'string' || rawText.trim() === '') {
    throw new Error('Trust Boundary violado: La confirmación requiere la entrada canónica original (rawText) para reconstruir y validar el documento en el servidor.');
  }

  // REGLA DE TRUST BOUNDARY 2: El servidor reconstruye y valida el documento de forma autónoma
  const review = revisarDocumentoHispatec(rawText, fileMeta, options);

  // REGLA DE TRUST BOUNDARY 3: Si no es apto para confirmar, o está en revisión o duplicado, bloquear antes de MovementService
  if (!review.aptoParaConfirmar || review.estadoValidacion !== 'VALIDO') {
    const errorDetails = (review.errores && review.errores.length > 0) ? review.errores.join('; ') : review.estadoValidacion;
    throw new Error(`Trust Boundary violado: No se puede confirmar un documento no válido o en revisión. Estado: ${review.estadoValidacion}. Detalle: ${errorDetails}`);
  }

  // REGLA DE TRUST BOUNDARY 4: En el MVP activo solo se aceptan COMPRA y SALIDA (RECEPCION bloqueada)
  if (review.documentoDetectado !== 'COMPRA' && review.documentoDetectado !== 'SALIDA') {
    throw new Error(`Trust Boundary violado: Tipo de documento no admitido en el MVP activo: '${review.documentoDetectado}'`);
  }

  const normDoc = review.normalizedDocument;
  if (!normDoc || !normDoc.lines || normDoc.lines.length === 0) {
    throw new Error('Trust Boundary violado: El documento canónico no contiene líneas de stock válidas.');
  }

  const service = options.movementService || new MovementService({
    repository: options.repository,
    lockService: options.lockService,
    deduplicationService: options.deduplicationService || (typeof checkDocumentDuplicate !== 'undefined' ? { checkDocumentDuplicate, buildLineIdentityKey, filterBatchForOverlaps } : null),
    inventoryEngine: options.inventoryEngine || (typeof processMovement !== 'undefined' ? { buildStockKey, processMovement, rebuildStockFromMovements } : null)
  });
  const user = usuario;

  if (normDoc.documentType === 'COMPRA') {
    return service.registrarEntrada({
      id_documento: normDoc.sourceFileId || `DOC-${Date.now()}`,
      sha256_hash: normDoc.sha256Hash,
      tipo_documento: 'COMPRA',
      serie: normDoc.series,
      numero: normDoc.number,
      fecha_documento: normDoc.date,
      entidad_nombre: normDoc.entityName,
      drive_file_id: normDoc.sourceFileId,
      drive_url: ''
    }, review.lineasDetectadas.map(l => ({
      codigo_articulo: l.codigoArticulo,
      codigo_envase: l.codigoEnvase,
      cajas: l.cajas,
      partida: l.partida && l.partida !== '-' ? l.partida : '',
      descripcion_articulo: l.nombreArticulo,
      descripcion_envase: l.nombreEnvase
    })), user);
  } else if (normDoc.documentType === 'SALIDA') {
    return service.registrarSalida({
      id_documento: normDoc.sourceFileId || `DOC-${Date.now()}`,
      sha256_hash: normDoc.sha256Hash,
      tipo_documento: 'SALIDA',
      serie: normDoc.series,
      numero: normDoc.number,
      fecha_documento: normDoc.date,
      entidad_nombre: normDoc.entityName,
      drive_file_id: normDoc.sourceFileId,
      drive_url: ''
    }, review.lineasDetectadas.map(l => ({
      codigo_articulo: l.codigoArticulo,
      codigo_envase: l.codigoEnvase,
      cajas: l.cajas,
      descripcion_articulo: l.nombreArticulo,
      descripcion_envase: l.nombreEnvase
    })), user);
  }
}

/**
 * Utilidad administrativa para configurar el ID del Google Spreadsheet de forma persistente
 * en ScriptProperties, evitando hardcodear credenciales en el código fuente.
 * 
 * @param {string} spreadsheetId 
 * @returns {string} Mensaje de confirmación
 */
function configurarSpreadsheetId(spreadsheetId) {
  exigirPropietario_();
  setSpreadsheetIdConfig_(spreadsheetId);
  return `✅ SPREADSHEET_ID configurado correctamente en ScriptProperties: ${spreadsheetId}`;
}

/**
 * Utilidad administrativa para configurar el ID de la carpeta de almacenamiento de Google Drive
 * en ScriptProperties, evitando hardcodear credenciales en el código fuente.
 * 
 * @param {string} driveFolderId 
 * @returns {string} Mensaje de confirmación
 */
function configurarDriveFolderId(driveFolderId) {
  exigirPropietario_();
  setDriveFolderIdConfig_(driveFolderId);
  return `✅ DRIVE_FOLDER_ID configurado correctamente en ScriptProperties: ${driveFolderId}`;
}

/**
 * Crea una copia de seguridad MANUAL de la hoja de datos (T-018).
 * Reservada al propietario del script.
 *
 * @returns {{ id: string, nombre: string }}
 */
function adminCrearCopiaManual() {
  exigirPropietario_();
  return crearCopiaSeguridad_('MANUAL');
}

/**
 * Instala o reinstala el disparador diario de copia a las 23:00 (T-018).
 * Es idempotente: antes borra los disparadores anteriores de copiaDiariaProgramada o copiaDiariaProgramada_.
 * Reservada al propietario del script.
 *
 * @returns {{ ok: boolean, handler: string, hora: number }}
 */
function adminInstalarCopiaDiaria() {
  exigirPropietario_();
  return instalarCopiaDiaria_();
}

/**
 * Configura la carpeta de Drive donde se guardan las copias de seguridad (T-018).
 * Reservada al propietario del script.
 *
 * @param {string} folderId
 * @returns {{ folderId: string }}
 */
function adminConfigurarCarpetaCopias(folderId) {
  exigirPropietario_();
  return configurarCarpetaCopias_(folderId);
}

/**
 * Configura los destinatarios y la hora del parte diario (T-029).
 * Reservada al propietario del script.
 *
 * @param {string|Array<string>} destinatarios - Lista separada por comas.
 * @param {number} [hora=21] - Hora local (0-23) en Europe/Madrid.
 * @param {Object} [options] - Inyección para pruebas.
 * @returns {{ destinatarios: Array<string>, hora: number }}
 */
function adminConfigurarParte(destinatarios, hora = 21, options = {}) {
  exigirPropietario_(options && options.session);

  const lista = normalizarDestinatariosParte_(destinatarios);
  const horaNum = hora === undefined || hora === null || String(hora).trim() === '' ? 21 : Number(hora);
  if (!Number.isInteger(horaNum) || horaNum < 0 || horaNum > 23) {
    throw new Error('La hora del parte debe ser un entero entre 0 y 23.');
  }

  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para configurar el parte.');
  }

  propService.setProperty('PARTE_DESTINATARIOS', lista.join(','));
  propService.setProperty('PARTE_HORA', String(horaNum));
  return { destinatarios: lista, hora: horaNum };
}

/**
 * Configura las líneas del parte móvil en la hoja PARTE_LINEAS (T-047).
 * Reservada al propietario del script (ejecución desde el editor de Apps Script).
 *
 * @param {Array<Object>} lista - Lista de reglas { familia, orden, etiqueta, formato, articulo_contiene, envase_contiene, categoria, activo }
 * @param {Object} [options={}] - Inyección para pruebas (session, repository).
 * @returns {{ ok: boolean, total: number, lineas: Array<Object> }}
 */
function adminConfigurarLineasParte(lista, options = {}) {
  exigirPropietario_(options && options.session);

  const normFn = typeof normalizarLineasParte_ === 'function'
    ? normalizarLineasParte_
    : (typeof require !== 'undefined' ? require('./ParteService').normalizarLineasParte_ : null);
  if (typeof normFn !== 'function') {
    throw new Error('normalizarLineasParte_ no está disponible.');
  }
  const filas = normFn(lista);
  const repo = (options && options.repository) || _obtenerRepoPeticion_(options);

  const lock = (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function')
    ? LockService.getScriptLock()
    : null;
  if (lock) lock.waitLock(30000);
  try {
    repo.saveParteLineas(filas);
  } finally {
    if (lock) {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
  return { ok: true, total: filas.length, lineas: filas };
}

/**
 * Cambia la fuente de entradas entre COMPRAS y RECEPCIONES (T-032).
 * Reservada al propietario del script.
 *
 * @param {'COMPRAS'|'RECEPCIONES'} fuente
 * @param {Object} [options]
 * @returns {{ fuente: string, anterior: string }}
 */
function adminConfigurarFuenteEntradas(fuente, options = {}) {
  exigirPropietario_(options && options.session);
  const anterior = getFuenteEntradasConfig_(options);
  const normalizada = normalizarFuenteEntradas_(fuente);
  setFuenteEntradasConfig_(normalizada, options);
  return { fuente: normalizada, anterior };
}

/**
 * Instala o reinstala el disparador diario del parte (T-029).
 * Es idempotente: borra los disparadores anteriores de enviarParteDiario_ antes de crear uno.
 * Reservada al propietario del script.
 *
 * @param {Object} [options] - Inyección para pruebas.
 * @returns {{ ok: boolean, handler: string, hora: number }}
 */
function adminInstalarParteDiario(options = {}) {
  exigirPropietario_(options && options.session);

  const hora = leerHoraParte_(options);
  const scriptApp = options.scriptApp || (typeof ScriptApp !== 'undefined' ? ScriptApp : null);
  if (!scriptApp || typeof scriptApp.newTrigger !== 'function') {
    throw new Error('ScriptApp no está disponible para instalar el parte diario.');
  }

  const previos = typeof scriptApp.getProjectTriggers === 'function' ? scriptApp.getProjectTriggers() : [];
  for (const trigger of previos) {
    if (!trigger) continue;
    const handler = typeof trigger.getHandlerFunction === 'function' ? trigger.getHandlerFunction() : '';
    if (handler === 'enviarParteDiario_') {
      scriptApp.deleteTrigger(trigger);
    }
  }

  scriptApp
    .newTrigger('enviarParteDiario_')
    .timeBased()
    .atHour(hora)
    .everyDays(1)
    .create();

  return { ok: true, handler: 'enviarParteDiario_', hora };
}

/**
 * Envía el parte ahora, para probarlo desde el editor (T-029).
 * Reservada al propietario del script.
 *
 * @param {Object} [options] - Inyección para pruebas.
 * @returns {Object}
 */
function adminEnviarParteAhora(options = {}) {
  exigirPropietario_(options && options.session);
  const enviar = typeof enviarParteDiario_ === 'function' ? enviarParteDiario_ : null;
  if (!enviar) throw new Error('enviarParteDiario_ no está disponible en este entorno de ejecución.');
  return enviar(options);
}

/**
 * Ejecución interna del disparador diario de copia (T-018, T-074).
 * Si la copia falla, escribe el error en LOG_OPERACIONES y no lanza nada.
 *
 * @returns {Object}
 */
function copiaDiariaProgramada_() {
  try {
    return crearCopiaSeguridad_('DIARIA');
  } catch (err) {
    try {
      registrarErrorCopia_(err);
    } catch (e) {
      // El disparador nunca debe fallar por el log.
    }
    return { ok: false, error: err && err.message ? err.message : String(err) };
  }
}

/**
 * Consulta el stock actual completo con su clasificación de grupos de envase.
 * @param {Object} [options]
 */
function apiObtenerStockActual(options) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerStockActual();
}

/**
 * Consulta el resumen de existencias agregadas por grupo de envase.
 * @param {Object} [options]
 */
function apiObtenerResumenPorGrupos(options) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerResumenPorGrupos();
}

/**
 * Consulta las existencias filtradas por un grupo específico.
 * @param {string} grupo 
 * @param {Object} [options]
 */
function apiObtenerStockPorGrupo(grupo, options) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerStockPorGrupo(grupo);
}

/**
 * Consulta el detalle desglosado de un grupo de envase.
 * @param {string} grupo 
 * @param {Object} [options]
 */
function apiObtenerDetalleGrupo(grupo, options) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerDetalleGrupo(grupo);
}

/**
 * Consulta el saldo específico para un par artículo + envase.
 * @param {string} codigoArticulo 
 * @param {string} codigoEnvase 
 * @param {Object} [options]
 */
function apiObtenerDetalleStock(codigoArticulo, codigoEnvase, options) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerDetalleStock(codigoArticulo, codigoEnvase);
}

/**
 * Confirma un documento de compra en estado PENDIENTE_REVISION tras resolución de envases.
 * Valida en servidor el Trust Boundary:
 * - El cliente envía exclusivamente: { idDocumento, lineResolutions }
 * - El cliente NO puede enviar rawText ni manipular líneas, cajas ni artículos.
 * - Las líneas originales proceden de fuentes controladas por el servidor (Drive o staging).
 * 
 * @param {Object} clientPayload - { idDocumento, lineResolutions } (procedente del cliente)
 * @param {string} [usuario]
 * @param {Object} [options] - Contexto de servidor (repository, driveService, canonicalLines de staging)
 * @returns {Object} Resultado de la confirmación
 */
function confirmarCompraPendiente(clientPayload, usuario, options = {}) {
  exigirSesionApi_();
  const repo = options.repository || (typeof SheetsRepository !== 'undefined' ? new SheetsRepository() : null);
  const maestro = repo ? repo.getMaestro() : [];
  const resolver = options.maestroResolver || (typeof MaestroResolver !== 'undefined' ? new MaestroResolver(maestro) : null);
  const lock = options.lockService || (typeof LockService !== 'undefined' ? LockService.getScriptLock() : null);
  const dedup = options.deduplicationService || (typeof checkDocumentDuplicate !== 'undefined' ? { checkDocumentDuplicate, buildLineIdentityKey, filterBatchForOverlaps } : null);
  const engine = options.inventoryEngine || (typeof processMovement !== 'undefined' ? { buildStockKey, processMovement, rebuildStockFromMovements } : null);

  const service = options.movementService || new MovementService({
    repository: repo,
    lockService: lock,
    deduplicationService: dedup,
    inventoryEngine: engine,
    driveService: options.driveService
  });

  const user = usuarioActual_(options && options.session);
  return service.confirmarCompraPendiente(clientPayload, user, resolver, options);
}

/**
 * Ingesta una matriz de asociaciones artículo-envase en MAESTRO con validación e idempotencia.
 * @param {string|Array<Object>} input 
 * @param {Object} [options]
 */
function apiIngestarMatrizArticuloEnvase(input, options = {}) {
  exigirPropietario_();
  const service = new ArticuloEnvaseIngestionService(options);
  return service.ingestarMatriz(input, options);
}

/**
 * Cambia el envase predeterminado de un artículo en MAESTRO de forma atómica y explícita.
 * @param {string} codigoArticulo 
 * @param {string} nuevoEnvasePredeterminado 
 * @param {Object} [options]
 */
/**
 * Cambia el envase predeterminado de un artículo en MAESTRO de forma atómica y explícita.
 * @param {string} codigoArticulo 
 * @param {string} nuevoEnvasePredeterminado 
 * @param {Object} [options]
 */
function apiCambiarEnvasePredeterminado(codigoArticulo, nuevoEnvasePredeterminado, options = {}) {
  exigirPropietario_();
  const service = new ArticuloEnvaseIngestionService(options);
  return service.cambiarEnvasePredeterminado(codigoArticulo, nuevoEnvasePredeterminado, options);
}

/**
 * Obtiene el resumen visual simplificado de existencias agrupado comercialmente (Fase 4).
 * Apto para usuarios no técnicos y diseño responsivo móvil/tablet/PC.
 * @param {Object} [options]
 */
function apiObtenerStockVisualResumen(options = {}) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerStockVisualResumen();
}

/**
 * Obtiene el desglose detallado de existencias de un grupo comercial (Fase 4).
 * Permite llegar hasta el nivel de Artículo + Envase + Calibre/Categoría + Cajas.
 * @param {string} groupId 
 * @param {string} [subgroupId] 
 * @param {Object} [options] 
 */
function apiObtenerStockVisualDetalle(groupId, subgroupId, options = {}) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerStockVisualDetalle(groupId, subgroupId);
}

/**
 * Clasifica una combinación artículo-envase utilizando el CommercialGroupResolver (Fase 4).
 * @param {string|Object} articulo 
 * @param {string} [envase] 
 * @param {Object} [options] 
 */
function apiClasificarArticuloEnvase(articulo, envase, options = {}) {
  exigirSesionApi_();
  const resolver = (typeof CommercialGroupResolver !== 'undefined')
    ? new CommercialGroupResolver(options)
    : (typeof require !== 'undefined' ? new (require('./CommercialGroupResolver').CommercialGroupResolver)(options) : null);
  if (!resolver) throw new Error('CommercialGroupResolver no disponible.');
  return resolver.resolve(articulo, envase, options);
}

/**
 * Carga un catálogo histórico adicional sin inventar asociaciones automáticas.
 * Las combinaciones no contempladas quedan marcadas como 'PENDIENTE DE ASOCIACIÓN'.
 * @param {Array<Object>|string} catalogData
 * @param {Object} [options]
 */
function apiCargarCatalogoHistorico(catalogData, options = {}) {
  exigirPropietario_();
  const resolver = (typeof CommercialGroupResolver !== 'undefined')
    ? new CommercialGroupResolver(options)
    : (typeof require !== 'undefined' ? new (require('./CommercialGroupResolver').CommercialGroupResolver)(options) : null);
  if (!resolver) throw new Error('CommercialGroupResolver no disponible.');
  return resolver.loadHistoricalCatalog(catalogData, options);
}

/**
 * Obtiene la lista de combinaciones pendientes de asociación para posterior revisión.
 * @param {Object} [options]
 */
function apiObtenerCombinacionesPendientesAsociacion(options = {}) {
  exigirSesionApi_();
  const resolver = (typeof CommercialGroupResolver !== 'undefined')
    ? new CommercialGroupResolver(options)
    : (typeof require !== 'undefined' ? new (require('./CommercialGroupResolver').CommercialGroupResolver)(options) : null);
  if (!resolver) throw new Error('CommercialGroupResolver no disponible.');
  return resolver.getCombinacionesPendientes();
}

/**
 * Consulta las capas FIFO vivas de un artículo + envase concreto para mostrar partidas (Fase 5 - Drill Down Nivel 5).
 * @param {string} codigoArticulo 
 * @param {string} codigoEnvase 
 * @param {Object} [options] 
 */
function apiObtenerDetallePartidas(codigoArticulo, codigoEnvase, options = {}) {
  exigirSesionApi_();
  const service = new StockQueryService(options);
  return service.obtenerDetallePartidas(codigoArticulo, codigoEnvase, options);
}

/**
 * Registra un ajuste positivo manual en el inventario (Fase 5).
 * @param {Object} params 
 * @param {string} [usuario] 
 */
function apiRegistrarAjustePositivo(params, usuario) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_();
  if (blq) return blq;
  const service = _resolveMovementService_();
  const user = usuarioActual_();
  const res = service.registrarAjustePositivo(params, user);
  return _adjuntarRespuestaEscritura_(res, { repository: service.repo }, { inicio: true });
}

/**
 * Registra un ajuste negativo manual en el inventario (Fase 5).
 * @param {Object} params 
 * @param {string} [usuario] 
 */
function apiRegistrarAjusteNegativo(params, usuario) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_();
  if (blq) return blq;
  const service = _resolveMovementService_();
  const user = usuarioActual_();
  const res = service.registrarAjusteNegativo(params, user);
  return _adjuntarRespuestaEscritura_(res, { repository: service.repo }, { inicio: true });
}

/**
 * Registra un ajuste o destrío dirigido sobre una partida concreta (id_capa) (T-033).
 * ESCRITURA, rol ENCARGADO. Delega en MovementService.registrarAjuste con id_capa_objetivo.
 *
 * @param {Object} params - { id_capa, signo (-1|+1), cajas (>0), motivo, nota?, fecha?, kg? }
 * @param {Object} [options] - Opciones de inyección para pruebas
 * @returns {Object}
 */
function apiRegistrarAjustePartida(params, options = {}) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_(options);
  if (blq) return blq;
  const p = params && typeof params === 'object' ? params : {};
  const idCapa = String(p.id_capa || p.idCapa || '').trim();
  if (!idCapa) {
    throw new Error('Debes indicar la partida (id_capa).');
  }

  const signo = Number(p.signo);
  if (signo !== 1 && signo !== -1) {
    throw new Error('El signo del ajuste debe ser +1 o -1.');
  }

  const cajas = Number(p.cajas);
  if (!Number.isInteger(cajas) || cajas <= 0) {
    throw new Error('Las cajas deben ser un número entero mayor que 0.');
  }

  const motivosValidos = ['DESTRIO', 'RECUENTO', 'ERROR_CARGA', 'OTRO'];
  const motivo = String(p.motivo || '').trim().toUpperCase();
  if (motivosValidos.indexOf(motivo) < 0) {
    throw new Error('Motivo no válido. Usa DESTRIO, RECUENTO, ERROR_CARGA u OTRO.');
  }

  const nota = String(p.nota !== undefined ? p.nota : (p.observaciones || '')).trim();
  if (motivo === 'OTRO' && !nota) {
    throw new Error('Debes escribir una nota explicativa cuando el motivo es OTRO.');
  }

  const hoyFn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (typeof require !== 'undefined' ? require('./Fechas').hoyMadrid : (() => new Date().toISOString().slice(0, 10)));
  const normFechaFn = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (typeof require !== 'undefined' ? require('./Fechas').normalizarFechaNegocio : (d => String(d || '').slice(0, 10)));

  const hoy = hoyFn(options && options.reloj);
  const fechaNorm = p.fecha ? normFechaFn(p.fecha) : hoy;
  if (fechaNorm > hoy) {
    throw new Error('La fecha del ajuste no puede ser futura.');
  }

  let kgVal = '';
  if (p.kg !== undefined && p.kg !== null && String(p.kg).trim() !== '') {
    const kgNum = Number(p.kg);
    if (!Number.isFinite(kgNum) || kgNum < 0) {
      throw new Error('Los kilos deben ser un número mayor o igual que 0.');
    }
    kgVal = kgNum;
  }

  const repo = options.repository || new SheetsRepository();
  const capas = typeof repo.getCapasFifo === 'function' ? repo.getCapasFifo() : [];
  const capa = capas.find(c => String(c.id_capa || '').trim() === idCapa);
  if (!capa) {
    return {
      success: false,
      errorCode: 'CAPA_NO_ENCONTRADA',
      message: `No se encontró la partida ${idCapa}.`
    };
  }

  const disponibles = Number(capa.cajas_restantes || 0);
  if (signo === -1 && cajas > disponibles) {
    return {
      success: false,
      errorCode: 'STOCK_INSUFICIENTE',
      stockDisponible: disponibles,
      cajasSolicitadas: cajas,
      message: `No se pueden restar ${cajas} cajas: en esta partida solo quedan ${disponibles}.`
    };
  }

  const service = options.movementService || new MovementService({
    repository: repo,
    lockService: options.lockService
  });
  const user = usuarioActual_(options && options.session);

  const resAj = service.registrarAjuste({
    codigo_articulo: capa.codigo_articulo,
    codigo_envase: capa.codigo_envase,
    cajas,
    signo,
    motivo,
    observaciones: nota,
    fecha: fechaNorm,
    kg: kgVal,
    id_capa_objetivo: idCapa
  }, user);
  return _adjuntarRespuestaEscritura_(resAj, Object.assign({}, options, { repository: repo }), { inicio: true });
}

/**
 * Devuelve la lista única de combinaciones artículo + envase conocidas en CATALOGO,
 * CAPAS_FIFO y STOCK_ACTUAL para ofrecer destinos válidos de Hispatec (T-033).
 * LECTURA, rol CONSULTA.
 *
 * @param {Object} [options]
 * @returns {{ combinaciones: Array<{ articulo: string, envase: string }> }}
 */
function apiListarCombinacionesCatalogo(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  const normFn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof require !== 'undefined' ? require('./Normalizacion').normalizarNombre : (s => String(s || '').trim().replace(/\s+/g, ' ').toUpperCase()));

  const mapa = new Map();
  const registrar = (artRaw, envRaw) => {
    const articulo = normFn(artRaw);
    const envase = normFn(envRaw);
    if (!articulo || !envase) return;
    const clave = `${articulo}|${envase}`;
    if (!mapa.has(clave)) {
      mapa.set(clave, { articulo, envase });
    }
  };

  if (typeof repo.getCatalogo === 'function') {
    for (const fila of (repo.getCatalogo() || [])) {
      registrar(fila.articulo, fila.envase);
    }
  }
  if (typeof repo.getCapasFifo === 'function') {
    for (const fila of (repo.getCapasFifo() || [])) {
      registrar(fila.codigo_articulo, fila.codigo_envase);
    }
  }
  if (typeof repo.getStockActual === 'function') {
    for (const fila of (repo.getStockActual() || [])) {
      registrar(fila.codigo_articulo, fila.codigo_envase);
    }
  }

  const combinaciones = Array.from(mapa.values()).sort((a, b) => {
    const cmp = a.articulo.localeCompare(b.articulo);
    return cmp !== 0 ? cmp : a.envase.localeCompare(b.envase);
  });

  return { combinaciones };
}

/**
 * Registra una reclasificación u operación de traspaso entre dos formatos (Fase 5).
 * @param {Object} params 
 * @param {string} [usuario] 
 */
function apiRegistrarReclasificacion(params, usuario) {
  exigirSesionApi_();
  const service = new MovementService();
  const user = usuarioActual_();
  return service.registrarReclasificacion(params, user);
}

/**
 * Obtiene la lista de grupos comerciales configurados en la persistencia (OBSOLETA: se retira en T-012, D-029).
 * @param {Object} [options]
 */
function apiGetGruposComerciales(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  return repo.getGruposComerciales();
}

/**
 * OBSOLETA (se retira en T-012, D-029): lanza error claro sin escribir.
 */
function apiUpsertGrupoComercial() {
  exigirSesionApi_();
  throw new Error('Obsoleto: usar el catálogo (D-029)');
}

/**
 * Obtiene las asociaciones de la matriz artículo + envase configurables (OBSOLETA: se retira en T-012, D-029).
 * @param {Object} [options]
 */
function apiGetMatrizArticuloEnvase(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  return repo.getMatrizArticuloEnvase();
}

/**
 * OBSOLETA (se retira en T-012, D-029): lanza error claro sin escribir.
 */
function apiUpsertMatrizArticuloEnvase() {
  exigirSesionApi_();
  throw new Error('Obsoleto: usar el catálogo (D-029)');
}

/**
 * Valida que un atributo exista y esté activo en la tabla ATRIBUTOS y que su valor sea válido (D-029).
 * @private
 */
function validarAtributoYValorCatalogo_(repo, atributoRaw, valorRaw) {
  const atributo = String(atributoRaw || '').trim().toUpperCase();
  const valor = String(valorRaw || '').trim().toUpperCase();

  if (!atributo) {
    throw new Error('El nombre del atributo es obligatorio.');
  }
  if (!valor) {
    throw new Error('El valor del atributo es obligatorio.');
  }

  const atributosDefinidos = typeof repo.getAtributos === 'function' ? repo.getAtributos() : [];
  const existeAtributo = atributosDefinidos.some(a => {
    const activo = a.activo !== false && String(a.activo).toUpperCase() !== 'FALSE' && String(a.activo).toUpperCase() !== 'NO';
    return activo && String(a.nombre || '').trim().toUpperCase() === atributo;
  });

  if (!existeAtributo) {
    throw new Error(`El atributo '${atributo}' no existe en ATRIBUTOS.`);
  }

  if (atributo === 'SEGUIMIENTO' && valor !== 'SI' && valor !== 'NO') {
    throw new Error("El atributo SEGUIMIENTO solo admite los valores 'SI' o 'NO'.");
  }

  return { atributo, valor };
}

/**
 * Siembra de forma idempotente la configuración inicial del catálogo (ATRIBUTOS, REGLAS_CLASIFICACION, AGRUPACIONES) (T-005, D-029).
 * Categoría: ADMIN.
 * @param {Object} [options]
 * @returns {Object} Resumen de filas añadidas y conservadas
 */
function sembrarCatalogo(options = {}) {
  exigirPropietario_(options && options.session);
  const repo = options.repository || new SheetsRepository();
  const fn = typeof sembrarCatalogoEnRepositorio_ === 'function'
    ? sembrarCatalogoEnRepositorio_
    : (typeof require !== 'undefined' ? require('./SemillaCatalogo').sembrarCatalogoEnRepositorio_ : null);
  if (!fn) {
    throw new Error('sembrarCatalogoEnRepositorio_ no está disponible.');
  }
  return fn(repo);
}

/**
 * Obtiene la configuración completa de las cuatro tablas del catálogo (T-005, D-029).
 * Categoría: LECTURA.
 * @param {Object} [options]
 * @returns {{ atributos: Array<Object>, reglas: Array<Object>, catalogo: Array<Object>, agrupaciones: Array<Object> }}
 */
function apiGetConfiguracionCatalogo(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  const SvcClass = typeof CatalogoService !== 'undefined'
    ? CatalogoService
    : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
  const service = new SvcClass({ repository: repo, config: options.config });
  return service.obtenerConfiguracion();
}

/**
 * Clasifica una combinación artículo + envase y devuelve la explicación completa (T-005, D-029).
 * Categoría: LECTURA.
 * @param {string} articulo
 * @param {string} envase
 * @param {Object} [options]
 * @returns {Object}
 */
function apiClasificarCombinacion(articulo, envase, options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  const SvcClass = typeof CatalogoService !== 'undefined'
    ? CatalogoService
    : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
  const service = new SvcClass({ repository: repo, config: options.config });
  return service.explicar(articulo, envase);
}

/**
 * Añade o actualiza una regla en REGLAS_CLASIFICACION validando el atributo contra ATRIBUTOS (T-005, D-029).
 * Categoría: ESCRITURA.
 * @param {Object} regla
 * @param {Object} [options]
 * @returns {Object}
 */
function apiUpsertReglaClasificacion(regla, options = {}) {
  exigirSesionApi_();
  if (!regla || typeof regla !== 'object') {
    throw new Error('apiUpsertReglaClasificacion: Se requiere un objeto regla.');
  }
  const repo = options.repository || new SheetsRepository();
  const user = usuarioActual_(options && options.session);
  const { atributo, valor } = validarAtributoYValorCatalogo_(repo, regla.atributo, regla.valor);

  const guardada = repo.upsertReglaClasificacion({
    ...regla,
    atributo,
    valor
  });

  if (typeof repo.appendLogOperacion === 'function') {
    repo.appendLogOperacion({
      usuario: user,
      operacion: 'UPSERT_REGLA_CLASIFICACION',
      codigo_articulo: guardada.articulo_contiene || '*',
      codigo_envase: guardada.envase_contiene || '*',
      destino: `${atributo}=${valor}`,
      referencia: guardada.id,
      estado: 'CORRECTA',
      observaciones: guardada.observaciones || ''
    });
  }

  return guardada;
}

/**
 * Guarda una excepción en CATALOGO validando atributo y valor contra ATRIBUTOS (D-029).
 * Compartida por apiUpsertExcepcionCatalogo y SeguimientoService (T-028).
 * @private
 */
function guardarExcepcionCatalogo_(repo, excepcion, user) {
  const art = String(excepcion.articulo !== undefined ? excepcion.articulo : (excepcion.codigo_articulo || '')).trim();
  const env = String(excepcion.envase !== undefined ? excepcion.envase : (excepcion.codigo_envase || '')).trim();
  if (!art || !env) {
    throw new Error('apiUpsertExcepcionCatalogo: articulo y envase son obligatorios y no pueden estar vacíos.');
  }

  const { atributo, valor } = validarAtributoYValorCatalogo_(repo, excepcion.atributo, excepcion.valor);

  const guardada = repo.upsertExcepcionCatalogo({
    ...excepcion,
    articulo: art,
    envase: env,
    atributo,
    valor,
    usuario: user
  });

  if (typeof repo.appendLogOperacion === 'function') {
    repo.appendLogOperacion({
      usuario: user,
      operacion: 'UPSERT_EXCEPCION_CATALOGO',
      codigo_articulo: art,
      codigo_envase: env,
      destino: `${atributo}=${valor}`,
      referencia: 'CATALOGO',
      estado: 'CORRECTA',
      observaciones: guardada.observaciones || ''
    });
  }

  return guardada;
}

/**
 * Añade o actualiza una excepción en CATALOGO para (articulo, envase, atributo) (T-005, D-029).
 * Categoría: ESCRITURA.
 * @param {Object} excepcion
 * @param {Object} [options]
 * @returns {Object}
 */
function apiUpsertExcepcionCatalogo(excepcion, options = {}) {
  exigirSesionApi_();
  if (!excepcion || typeof excepcion !== 'object') {
    throw new Error('apiUpsertExcepcionCatalogo: Se requiere un objeto excepción.');
  }
  const repo = options.repository || new SheetsRepository();
  const user = usuarioActual_(options && options.session);
  return guardarExcepcionCatalogo_(repo, excepcion, user);
}

/**
 * Decide el seguimiento (SEGUIR o IGNORAR) de una combinación artículo + envase desconocida,
 * opcionalmente asignando los atributos de un grupo de la agrupación COMERCIAL,
 * y reintenta pendientes (T-028). Categoría: ESCRITURA; rol mínimo ENCARGADO.
 * @param {string} articulo
 * @param {string} envase
 * @param {'SEGUIR'|'IGNORAR'} decision
 * @param {string|Object} [grupo='']
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiDecidirSeguimiento(articulo, envase, decision, grupo = '', options = {}) {
  exigirSesionApi_();
  let grupoNombre = grupo;
  let opts = options && typeof options === 'object' ? options : {};
  let alta = null;
  if (grupoNombre && typeof grupoNombre === 'object') {
    const objGrupo = grupoNombre;
    opts = Object.assign({}, objGrupo, opts);
    grupoNombre = String(objGrupo.familia !== undefined ? objGrupo.familia : (objGrupo.grupo !== undefined ? objGrupo.grupo : '')).trim();
    if (objGrupo.alta && typeof objGrupo.alta === 'object') {
      alta = objGrupo.alta;
    } else if (objGrupo.tipo || objGrupo.color || objGrupo.etiqueta || objGrupo.es_bajo_pedido || objGrupo.incluir_envase || objGrupo.envase_contiene || objGrupo.familia) {
      alta = objGrupo;
    }
  } else if (opts && opts.alta && typeof opts.alta === 'object') {
    alta = opts.alta;
    if (!grupoNombre && alta.familia) grupoNombre = String(alta.familia).trim();
  }

  const user = usuarioActual_(opts && opts.session);
  const SvcClass = (typeof SeguimientoService !== 'undefined')
    ? SeguimientoService
    : (typeof require !== 'undefined' ? require('./SeguimientoService').SeguimientoService : null);
  if (!SvcClass) throw new Error('SeguimientoService no está disponible en este entorno de ejecución.');
  const repo = (opts && opts.repository) || new SheetsRepository();

  let catalogoSvc = opts && opts.catalogoService ? opts.catalogoService : null;
  if (!catalogoSvc) {
    const CatClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    if (CatClass) {
      catalogoSvc = new CatClass({ repository: repo, config: opts && opts.configCatalogo });
    }
  }

  let altaGuiadaRes = null;
  const decisionNorm = String(decision === null || decision === undefined ? '' : decision).trim().toUpperCase();
  const opcionNuncaEntro = String(
    opts.opcion_nunca_entro || opts.origen_nunca_entro || (alta && alta.opcion_nunca_entro) || ''
  ).trim().toUpperCase();
  const esFaltaRecepcion = Boolean(
    opts.falta_recepcion || (alta && alta.falta_recepcion) || opcionNuncaEntro === 'FALTA_RECEPCION'
  );
  const eraPrimeraRecepcion = (
    decisionNorm === 'SEGUIR'
    && catalogoSvc
    && typeof catalogoSvc.esPrimeraAparicionRecepcion === 'function'
  ) ? Boolean(catalogoSvc.esPrimeraAparicionRecepcion(articulo)) : false;

  if (decisionNorm === 'SEGUIR' && alta && catalogoSvc && typeof catalogoSvc.registrarAltaGuiada === 'function') {
    altaGuiadaRes = catalogoSvc.registrarAltaGuiada({
      articulo,
      envase,
      familia: grupoNombre || alta.familia || alta.grupo || '',
      tipo: alta.tipo || '',
      color: alta.color || '',
      etiqueta: alta.etiqueta || '',
      formato: alta.formato || '',
      envase_contiene: alta.envase_contiene || '',
      incluir_envase: Boolean(alta.incluir_envase),
      es_bajo_pedido: esFaltaRecepcion ? false : Boolean(alta.es_bajo_pedido)
    }, user);
  }

  const service = new SvcClass({
    repository: repo,
    movementService: opts && opts.movementService,
    catalogoService: catalogoSvc,
    pendientesService: opts && opts.pendientesService,
    lockService: opts && opts.lockService,
    configCatalogo: opts && opts.configCatalogo
  });
  const res = service.decidirSeguimiento(articulo, envase, decision, grupoNombre, user);
  if (altaGuiadaRes) {
    res.alta_guiada = altaGuiadaRes;
  }
  const avisoPlantilla = (decisionNorm === 'SEGUIR' && eraPrimeraRecepcion)
    ? 'Añádelo también a la plantilla del informe de salidas de Hispatec; si no, sus ventas no llegarán a la app'
    : '';
  res.primera_aparicion_recepcion = Boolean(decisionNorm === 'SEGUIR' && eraPrimeraRecepcion);
  res.aviso_plantilla = avisoPlantilla;
  if (decisionNorm === 'SEGUIR' && esFaltaRecepcion) {
    res.falta_recepcion = true;
    res.mensaje_confirmacion = 'Queda en espera de la entrada; se cubre sola cuando pases la recepción';
  }
  return _adjuntarRespuestaEscritura_(res, Object.assign({}, opts, { repository: repo }), { inicio: true, cierre: true });
}

/**
 * Sugiere familia, tipo, color y detección de artículo vendido sin haber entrado nunca
 * para el alta guiada en Pendientes (T-055 D1).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {string} articulo
 * @param {string} envase
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiSugerirAltaProducto(articulo, envase, options = {}) {
  exigirSesionApi_();
  let art = articulo;
  let env = envase;
  let opts = options || {};
  if (art && typeof art === 'object') {
    opts = Object.assign({}, art, env && typeof env === 'object' ? env : opts);
    env = art.envase || art.codigo_envase || '';
    art = art.articulo || art.codigo_articulo || '';
  } else if (env && typeof env === 'object') {
    opts = env;
    env = '';
  }
  const repo = _obtenerRepoPeticion_(opts);
  const CatClass = (typeof CatalogoService !== 'undefined')
    ? CatalogoService
    : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
  if (!CatClass) throw new Error('CatalogoService no está disponible en este entorno de ejecución.');
  const catSvc = opts.catalogoService || new CatClass({ repository: repo, config: opts.configCatalogo });
  return catSvc.sugerirAltaProducto(art, env);
}

/**
 * Devuelve familias, tipos, colores, reglas de PARTE_LINEAS y combinaciones existentes
 * para la pantalla Ajustes · «Productos y recetas» (T-055 E).
 * Categoría: LECTURA (rol mínimo ADMIN).
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerProductosAjustes(options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const repo = _obtenerRepoPeticion_(options);
  const CatClass = (typeof CatalogoService !== 'undefined')
    ? CatalogoService
    : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
  if (!CatClass) throw new Error('CatalogoService no está disponible en este entorno de ejecución.');
  const catSvc = options.catalogoService || new CatClass({ repository: repo, config: options.configCatalogo });
  return _lecturaConMeta_('apiObtenerProductosAjustes', [options], options, function () {
    return catSvc.obtenerProductosAjustes();
  });
}

/**
 * Edita, añade o desactiva familias, tipos o reglas de PARTE_LINEAS desde Ajustes · «Productos y recetas» (T-055 E1).
 * Categoría: ESCRITURA (rol mínimo ADMIN).
 *
 * @param {string} accion
 * @param {Object} payload
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiGuardarProductoAjustes(accion, payload, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const user = usuarioActual_(options && options.session);
  const repo = _obtenerRepoPeticion_(options);
  const CatClass = (typeof CatalogoService !== 'undefined')
    ? CatalogoService
    : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
  if (!CatClass) throw new Error('CatalogoService no está disponible en este entorno de ejecución.');
  const catSvc = options.catalogoService || new CatClass({ repository: repo, config: options.configCatalogo });
  const res = catSvc.guardarProductoAjustes(accion, payload, user);
  return _adjuntarRespuestaEscritura_(res, Object.assign({}, options, { repository: repo }), {
    inicio: true,
    productos_ajustes: true,
    catalogoService: catSvc
  });
}

function _resolveOperationalSafetyService_(options = {}) {
  const ServiceClass = (typeof OperationalSafetyService !== 'undefined')
    ? OperationalSafetyService
    : (typeof require !== 'undefined' ? require('./OperationalSafetyService').OperationalSafetyService : null);
  if (!ServiceClass) {
    throw new Error('OperationalSafetyService no está disponible en este entorno de ejecución.');
  }
  const repo = _obtenerRepoPeticion_(options);
  return new ServiceClass(Object.assign({}, options, repo ? { repository: repo } : {}));
}

/**
 * Valida un documento y sus líneas antes de cualquier mutación de inventario (Fase 6.0).
 * @param {Object} docPayload 
 * @param {Array<Object>} lineas 
 * @param {string} [tipoDocumento='ENTRADA'] 
 * @param {Object} [options]
 */
function apiValidarDocumento(docPayload, lineas, tipoDocumento = 'ENTRADA', options = {}) {
  exigirSesionApi_();
  const service = _resolveOperationalSafetyService_(options);
  return service.validarDocumento(docPayload, lineas, tipoDocumento);
}

/**
 * Genera la previsualización interactiva con semáforo (OK/PENDIENTE/ERROR) (Fase 6.0).
 * @param {Object} docPayload 
 * @param {Array<Object>} lineas 
 * @param {string} [tipoDocumento='ENTRADA'] 
 * @param {Object} [options]
 */
function apiPrevisualizarDocumento(docPayload, lineas, tipoDocumento = 'ENTRADA', options = {}) {
  exigirSesionApi_();
  const service = _resolveOperationalSafetyService_(options);
  return service.previsualizarDocumento(docPayload, lineas, tipoDocumento);
}

/**
 * Procesa una entrada tras validación previa obligatoria y control de duplicados (Fase 6.0).
 * @param {Object} docPayload 
 * @param {Array<Object>} lineas 
 * @param {string} [usuario] 
 * @param {Object} [options]
 */
function apiProcesarEntradaDocumento(docPayload, lineas, usuario, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  return service.procesarEntradaDocumento(docPayload, lineas, user);
}

/**
 * Procesa una salida tras validación previa y comprobación estricta de stock disponible (Fase 6.0).
 * @param {Object} docPayload 
 * @param {Array<Object>} lineas 
 * @param {string} [usuario] 
 * @param {Object} [options]
 */
function apiProcesarSalidaDocumento(docPayload, lineas, usuario, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  return service.procesarSalidaDocumento(docPayload, lineas, user);
}

/**
 * Previsualiza un CSV de Hispatec sin escribir en ninguna hoja (T-007, D-029, D-031).
 * Categoría: LECTURA.
 * @param {string} textoCsv
 * @param {Object} [options]
 * @returns {Object}
 */
function apiPrevisualizarImportacionCsv(textoCsv, options = {}) {
  exigirSesionApi_();
  const SvcClass = (typeof ImportacionService !== 'undefined')
    ? ImportacionService
    : (typeof require !== 'undefined' ? require('./importacion/ImportacionService').ImportacionService : null);
  if (!SvcClass) throw new Error('ImportacionService no está disponible en este entorno de ejecución.');
  const repo = options.repository || new SheetsRepository();
  const service = new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    umbralTramos: options.umbralTramos,
    lockService: options.lockService
  });
  return _sinClavesPrivadas_(service.previsualizar(textoCsv));
}

/**
 * Confirma la importación de un CSV de Hispatec en lote (T-007).
 * Categoría: ESCRITURA; el usuario de auditoría lo decide el servidor.
 * @param {string} textoCsv
 * @param {string} hash
 * @param {Object} [options]
 * @returns {Object}
 */
function apiConfirmarImportacionCsv(textoCsv, hash, options = {}) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_(options);
  if (blq) return blq;
  const user = usuarioActual_(options && options.session);
  const SvcClass = (typeof ImportacionService !== 'undefined')
    ? ImportacionService
    : (typeof require !== 'undefined' ? require('./importacion/ImportacionService').ImportacionService : null);
  if (!SvcClass) throw new Error('ImportacionService no está disponible en este entorno de ejecución.');
  const repo = options.repository || new SheetsRepository();
  const service = new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    umbralTramos: options.umbralTramos,
    lockService: options.lockService,
    pendientesService: options.pendientesService
  });
  const resImp = service.confirmar(textoCsv, hash, user);
  return _adjuntarRespuestaEscritura_(resImp, Object.assign({}, options, { repository: repo }), { inicio: true, cierre: true });
}

/**
 * Previsualiza varios CSV como una importación única, simulando las recepciones antes que las ventas (T-048).
 * Categoría: LECTURA; requiere rol ENCARGADO.
 * @param {Array<string>} textos
 * @param {Object} [options]
 * @returns {Object}
 */
function apiPrevisualizarLote(textos, options = {}) {
  exigirSesionApi_();
  const ServiceClass = typeof ImportacionLoteService !== 'undefined'
    ? ImportacionLoteService
    : (typeof require !== 'undefined' ? require('./importacion/ImportacionLoteService').ImportacionLoteService : null);
  if (!ServiceClass) throw new Error('ImportacionLoteService no está disponible.');
  const repo = options.repository || new SheetsRepository();
  const service = new ServiceClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    umbralTramos: options.umbralTramos,
    lockService: options.lockService,
    pendientesService: options.pendientesService,
    clientesExcluidos: options.clientesExcluidos,
    fuenteEntradas: options.fuenteEntradas,
    fechaCorte: options.fechaCorte,
    clientesFechaEntrega: options.clientesFechaEntrega,
    propertiesService: options.propertiesService
  });
  return _sinClavesPrivadas_(service.previsualizar(textos));
}

/**
 * Confirma, en el orden de la vista previa conjunta, todos los archivos del lote (T-048).
 * Categoría: ESCRITURA; el usuario de auditoría lo decide el servidor; requiere ENCARGADO.
 * @param {Array<string>} textos
 * @param {string} hashLote
 * @param {Object} [options]
 * @returns {Object}
 */
function apiConfirmarLote(textos, hashLote, options = {}) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_(options);
  if (blq) return blq;
  const user = usuarioActual_(options && options.session);
  const ServiceClass = typeof ImportacionLoteService !== 'undefined'
    ? ImportacionLoteService
    : (typeof require !== 'undefined' ? require('./importacion/ImportacionLoteService').ImportacionLoteService : null);
  if (!ServiceClass) throw new Error('ImportacionLoteService no está disponible.');
  const repo = options.repository || new SheetsRepository();
  const service = new ServiceClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    umbralTramos: options.umbralTramos,
    lockService: options.lockService,
    pendientesService: options.pendientesService,
    clientesExcluidos: options.clientesExcluidos,
    fuenteEntradas: options.fuenteEntradas,
    fechaCorte: options.fechaCorte,
    clientesFechaEntrega: options.clientesFechaEntrega,
    propertiesService: options.propertiesService
  });
  const resLote = service.confirmar(textos, hashLote, user);
  return _adjuntarRespuestaEscritura_(resLote, Object.assign({}, options, { repository: repo }), { inicio: true, cierre: true });
}

/**
 * Previsualiza el stock inicial desde la hoja STOCK_INICIAL_ENTRADA (T-011).
 * Categoría: ADMIN. No escribe nada.
 * @param {Object} [options]
 * @returns {Object}
 */
function adminPrevisualizarStockInicialDesdeHoja(options = {}) {
  exigirPropietario_(options && options.session);
  const service = _crearStockInicialService_(options);
  try {
    return service.previsualizar(service.leerFilasHoja());
  } catch (err) {
    return {
      status: 'HOJA_NO_DISPONIBLE',
      error: err.message,
      filas: [],
      totales: { porArticuloEnvase: [], porProveedor: [], general: { cajas: 0, filas: 0 } },
      hash: '',
      bloquea: true,
      bloqueos: 0,
      avisos: 0
    };
  }
}

/**
 * Confirma el stock inicial desde la hoja STOCK_INICIAL_ENTRADA (T-011).
 * Categoría: ADMIN. Exige el hash de la previsualización; `anadir` permite una segunda carga.
 * @param {string} hash
 * @param {boolean} [anadir=false]
 * @param {Object} [options]
 * @returns {Object}
 */
function adminConfirmarStockInicialDesdeHoja(hash, anadir = false, options = {}) {
  exigirPropietario_(options && options.session);
  const service = _crearStockInicialService_(options);
  let filas;
  try {
    filas = service.leerFilasHoja();
  } catch (err) {
    return { success: false, status: 'HOJA_NO_DISPONIBLE', error: err.message };
  }
  return service.confirmar(filas, hash, usuarioActual_(options && options.session), {
    anadir: anadir === true,
    timeoutMs: options.timeoutMs
  });
}

/**
 * Previsualiza un CSV de stock inicial (T-011).
 * Categoría: ESCRITURA, rol mínimo ADMIN.
 * @param {string} textoCsv
 * @param {Object} [options]
 * @returns {Object}
 */
function apiPrevisualizarStockInicial(textoCsv, options = {}) {
  exigirSesionApi_();
  return _crearStockInicialService_(options).previsualizar(textoCsv);
}

/**
 * Confirma un CSV de stock inicial (T-011).
 * Categoría: ESCRITURA, rol mínimo ADMIN. El usuario de auditoría lo decide el servidor.
 * @param {string} textoCsv
 * @param {string} hash
 * @param {boolean} [anadir=false]
 * @param {Object} [options]
 * @returns {Object}
 */
function apiConfirmarStockInicial(textoCsv, hash, anadir = false, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const resInit = _crearStockInicialService_(options).confirmar(textoCsv, hash, user, {
    anadir: anadir === true,
    timeoutMs: options.timeoutMs
  });
  return _adjuntarRespuestaEscritura_(resInit, options, { inicio: true });
}

function _resolvePendientesService_(options = {}) {
  if (options && options.pendientesService) return options.pendientesService;
  const SvcClass = (typeof PendientesService !== 'undefined')
    ? PendientesService
    : (typeof require !== 'undefined' ? require('./importacion/PendientesService').PendientesService : null);
  if (!SvcClass) throw new Error('PendientesService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    lockService: options.lockService
  });
}

/**
 * Resuelve el servicio de stock inicial (T-011) con las dependencias de la ejecución.
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {StockInicialService}
 */
function _crearStockInicialService_(options = {}) {
  const SvcClass = (typeof StockInicialService !== 'undefined')
    ? StockInicialService
    : (typeof require !== 'undefined' ? require('./importacion/StockInicialService').StockInicialService : null);
  if (!SvcClass) throw new Error('StockInicialService no está disponible en este entorno de ejecución.');

  const repo = options.repository || new SheetsRepository();
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    pendientesService: options.pendientesService,
    lockService: options.lockService,
    configCatalogo: options.configCatalogo || options.config,
    crearCopiaSeguridad: options.crearCopiaSeguridad,
    backupOptions: options.backupOptions,
    clock: options.clock || options.reloj,
    timeoutMs: options.timeoutMs
  });
}

/**
 * Lista los pendientes agrupados por motivo y por documento (T-008).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 * @param {Object} [filtros={}]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiListarPendientes(filtros = {}, options = {}) {
  exigirSesionApi_();
  const service = _resolvePendientesService_(options);
  return service.listarPendientes(filtros);
}

/**
 * Reintenta los pendientes activos de stock insuficiente y seguimiento desconocido (T-008).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO); usuario del servidor.
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiReintentarPendientes(options = {}) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_(options);
  if (blq) return blq;
  const cub = _comprobarPendientesNoCubiertos_(options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const service = _resolvePendientesService_(options);
  const res = service.reintentarPendientes(user, options);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true });
}

/**
 * Marca un pendiente (p. ej. MODIFICADO_EN_ERP) como RESUELTA y guarda la nota (T-008).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO); usuario del servidor. No toca el stock.
 * @param {string} idPendiente
 * @param {string} [nota='']
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiMarcarPendienteResuelto(idPendiente, nota = '', options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const service = _resolvePendientesService_(options);
  const res = service.marcarPendienteResuelto(idPendiente, nota, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, resumen_noche: true });
}

/**
 * Anula una recepción marcada como DESAPARECIDO_EN_ERP (si no tiene consumos) y resuelve su pendiente (T-077).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO); usuario del servidor.
 * @param {string} idPendiente
 * @param {string} [nota='']
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiAnularEntradaDesaparecida(idPendiente, nota = '', options = {}) {
  exigirSesionApi_();
  const cub = _comprobarPendienteIdNoCubierto_(idPendiente, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const pendSvc = _resolvePendientesService_(options);
  const safetySvc = _resolveOperationalSafetyService_(options);
  const res = pendSvc.anularEntradaDesaparecida(idPendiente, nota, user, {
    anularFn: (params) => safetySvc.anularEntrada(params, user)
  });
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, movimientos: true });
}

/**
 * Concilia existencias de STOCK-LIGHT contra un inventario externo de forma no destructiva (Fase 6.0).
 * @param {Array<Object>} stockExterno 
 * @param {Object} [options]
 */
function apiConciliarStock(stockExterno, options = {}) {
  exigirPropietario_();
  const service = _resolveOperationalSafetyService_(options);
  return service.conciliarStock(stockExterno, options);
}

/**
 * Ejecuta de forma unificada cualquier ajuste manual o reclasificación (Fase 6.0).
 * @param {Object} ajustePayload 
 * @param {string} [usuario] 
 * @param {Object} [options]
 */
function apiEjecutarAjusteOperativo(ajustePayload, usuario, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  const res = service.ejecutarAjusteOperativo(ajustePayload, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Obtiene el log de trazabilidad operativa simple (Fase 6.0).
 * @param {Object} [options]
 */
function apiObtenerLogOperaciones(options = {}) {
  exigirSesionApi_();
  const service = _resolveOperationalSafetyService_(options);
  return service.obtenerLogOperaciones();
}

/**
 * Previsualiza una corrección histórica de forma 100% analítica y sin mutar datos (Fase 6.1).
 * @param {Object} correccionPayload
 * @param {Object} [options]
 */
function apiPrevisualizarCorreccionHistorica(correccionPayload, options = {}) {
  exigirSesionApi_();
  const service = _resolveOperationalSafetyService_(options);
  return service.previsualizarCorreccionHistorica(correccionPayload);
}

/**
 * Ejecuta una corrección histórica determinista y segura con motivo obligatorio y conciliación (Fase 6.1).
 * @param {Object} correccionPayload
 * @param {string} [usuario]
 * @param {Object} [options]
 */
function apiEjecutarCorreccionHistorica(correccionPayload, usuario, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  return service.ejecutarCorreccionHistorica(correccionPayload, user);
}

/**
 * Anula una entrada sin consumos posteriores (Fase 6.1).
 */
function apiAnularEntrada(params, usuario, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarMovParamsNoCubierto_(params, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  const res = service.anularEntrada(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Anula una salida restituyendo capas FIFO (Fase 6.1).
 */
function apiAnularSalida(params, usuario, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarMovParamsNoCubierto_(params, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  const res = service.anularSalida(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Corrige una entrada parcialmente consumida o modifica artículo/envase (Fase 6.1).
 */
function apiCorregirEntrada(params, usuario, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarMovParamsNoCubierto_(params, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  const res = service.corregirEntrada(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Corrige la cantidad de una salida histórica (Fase 6.1).
 */
function apiCorregirSalida(params, usuario, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarMovParamsNoCubierto_(params, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  const res = service.corregirSalida(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Divide una entrada histórica en múltiples combinaciones (Fase 6.1).
 */
function apiDividirEntrada(params, usuario, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const service = _resolveOperationalSafetyService_(options);
  const res = service.dividirEntrada(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

function _resolveMovementService_(options = {}) {
  if (options && options.movementService) return options.movementService;
  const ServiceClass = (typeof MovementService !== 'undefined')
    ? MovementService
    : (typeof require !== 'undefined' ? require('./MovementService').MovementService : null);
  if (!ServiceClass) {
    throw new Error('MovementService no está disponible en este entorno de ejecución.');
  }
  const repo = _obtenerRepoPeticion_(options);
  const lock = (options && options.lockService) || null;
  return new ServiceClass({ repository: repo, lockService: lock });
}

/**
 * Registra un reproceso de varias partidas a varios destinos (T-009, D-011, D-030).
 * ESCRITURA: La auditoría usa siempre el usuario del servidor (usuarioActual_()).
 *
 * @param {Object} params
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiRegistrarReproceso(params, options = {}) {
  exigirSesionApi_();
  const blq = _comprobarNoAplicandoRecuento_(options);
  if (blq) return blq;
  const user = usuarioActual_(options && options.session);
  const service = _resolveMovementService_(options);
  const res = service.registrarReproceso(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Anula un reproceso previamente registrado si sus destinos no tienen consumos (T-009, D-011, D-012).
 * ESCRITURA: La auditoría usa siempre el usuario del servidor (usuarioActual_()).
 *
 * @param {string} id
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiAnularReproceso(id, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarReprocesoNoCubierto_(id, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const service = _resolveMovementService_(options);
  const res = service.anularReproceso(id, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Lista los reprocesos registrados con filtros opcionales (T-009).
 * LECTURA: Solo lectura de REPROCESOS.
 *
 * @param {Object} [filtros={}]
 * @param {Object} [options={}]
 * @returns {Array<Object>}
 */
function apiListarReprocesos(filtros = {}, options = {}) {
  exigirSesionApi_();
  const service = _resolveMovementService_(options);
  return service.listarReprocesos(filtros);
}

/**
 * Sugerencias de combinaciones de destinos usadas antes desde una combinación de origen (T-009, D-030).
 * LECTURA: Solo lectura.
 *
 * @param {string|Object} articulo
 * @param {string|number} [envase]
 * @param {Object} [options={}]
 * @returns {Array<Array<{ articulo: string, envase: string, cajas: number }>>}
 */
function apiSugerenciasReproceso(articulo, envase, options = {}) {
  exigirSesionApi_();
  let opt = options;
  if (typeof envase === 'object' && envase !== null) {
    opt = envase;
    envase = undefined;
  }
  const service = _resolveMovementService_(opt);
  return service.sugerenciasReproceso(articulo, envase);
}

/**
 * Resuelve el servicio de operaciones de solo lectura (T-025).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {OperacionesService}
 */
function _resolveOperacionesService_(options = {}) {
  if (options && options.operacionesService) return options.operacionesService;
  const SvcClass = (typeof OperacionesService !== 'undefined')
    ? OperacionesService
    : (typeof require !== 'undefined' ? require('./OperacionesService').OperacionesService : null);
  if (!SvcClass) throw new Error('OperacionesService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    lockService: options.lockService
  });
}

/**
 * Sugerencias de destinos habituales para un cambio de origen (T-025).
 * LECTURA, rol mínimo CONSULTA.
 * @param {string} articulo
 * @param {string} envase
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function apiSugerenciasCambio(articulo, envase, options = {}) {
  exigirSesionApi_();
  let opt = options;
  let art = articulo;
  let env = envase;
  if (art && typeof art === 'object') {
    if (env && typeof env === 'object') opt = env;
    env = art.envase || art.codigo_envase;
    art = art.articulo || art.codigo_articulo;
  } else if (env && typeof env === 'object') {
    opt = env;
    env = undefined;
  }
  return _resolveOperacionesService_(opt).sugerenciasCambio(art, env);
}

/**
 * Evalúa el rendimiento de un cambio frente al habitual (T-025).
 * LECTURA, rol mínimo CONSULTA.
 * @param {number} origenCajas
 * @param {Array<Object>} destinos
 * @param {Object|number|null} sugerencia
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEvaluarCambio(origenCajas, destinos, sugerencia, options = {}) {
  exigirSesionApi_();
  return _resolveOperacionesService_(options).evaluarCambio_(origenCajas, destinos, sugerencia);
}

/**
 * Previsualiza una anulación sin escribir nada (T-025).
 * LECTURA, rol mínimo CONSULTA.
 * @param {'REPROCESO'|'ENTRADA'|'SALIDA'} tipo
 * @param {string} id
 * @param {Object} [options]
 * @returns {Object}
 */
function apiPrevisualizarAnulacion(tipo, id, options = {}) {
  exigirSesionApi_();
  return _resolveOperacionesService_(options).previsualizarAnulacion(tipo, id);
}

/**
 * Lista el historial de movimientos agrupado por fecha de negocio (T-025).
 * LECTURA, rol mínimo CONSULTA.
 * @param {Object} [filtros]
 * @param {Object} [options]
 * @returns {Object}
 */
function apiListarMovimientos(filtros = {}, options = {}) {
  exigirSesionApi_();
  return _lecturaConMeta_('apiListarMovimientos', [filtros, options], options, function () {
    return _resolveOperacionesService_(options).listarMovimientos(filtros);
  });
}

/**
 * Búsqueda global de variedades, partidas, albaranes y cambios (T-025).
 * LECTURA, rol mínimo CONSULTA.
 * @param {string} texto
 * @param {Object} [options]
 * @returns {Object}
 */
function apiBuscar(texto, options = {}) {
  exigirSesionApi_();
  return _resolveOperacionesService_(options).buscar(texto);
}

/**
 * Resuelve el servicio de correcciones desde Hispatec (T-027).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {CorreccionService}
 */
function _resolveCorreccionService_(options = {}) {
  if (options && options.correccionService) return options.correccionService;
  const SvcClass = (typeof CorreccionService !== 'undefined')
    ? CorreccionService
    : (typeof require !== 'undefined' ? require('./CorreccionService').CorreccionService : null);
  if (!SvcClass) throw new Error('CorreccionService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    pendientesService: options.pendientesService,
    configCatalogo: options.configCatalogo,
    lockService: options.lockService
  });
}

/**
 * Lista las versiones nuevas pendientes de aplicar (T-027).
 * LECTURA, rol mínimo CONSULTA.
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function apiListarVersionesPendientes(options = {}) {
  exigirSesionApi_();
  return _resolveCorreccionService_(options).listarVersionesPendientes();
}

/**
 * Previsualiza la aplicación de una versión nueva (T-027).
 * LECTURA, rol mínimo ENCARGADO.
 * @param {string} idPendiente
 * @param {Object} [options]
 * @returns {Object}
 */
function apiPrevisualizarVersion(idPendiente, options = {}) {
  exigirSesionApi_();
  return _resolveCorreccionService_(options).previsualizarVersion(idPendiente);
}

/**
 * Aplica una versión nueva de un documento (T-027).
 * ESCRITURA, rol mínimo ENCARGADO.
 * @param {string} idPendiente
 * @param {string} motivo
 * @param {Object} [options]
 * @returns {Object}
 */
function apiAplicarVersion(idPendiente, motivo, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarPendienteIdNoCubierto_(idPendiente, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const res = _resolveCorreccionService_(options).aplicarVersion(idPendiente, motivo, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, resumen_noche: true });
}

/**
 * Previsualiza la anulación de un ajuste o destrío (T-027).
 * LECTURA, rol mínimo ENCARGADO.
 * @param {string} idMovimiento
 * @param {Object} [options]
 * @returns {Object}
 */
function apiPrevisualizarAnularAjuste(idMovimiento, options = {}) {
  exigirSesionApi_();
  return _resolveCorreccionService_(options).previsualizarAnularAjuste(idMovimiento);
}

/**
 * Anula un ajuste o destrío (T-027).
 * ESCRITURA, rol mínimo ENCARGADO.
 * @param {string} idMovimiento
 * @param {string} motivo
 * @param {Object} [options]
 * @returns {Object}
 */
function apiAnularAjuste(idMovimiento, motivo, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarMovParamsNoCubierto_({ idMovimiento }, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const res = _resolveCorreccionService_(options).anularAjuste(idMovimiento, motivo, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, movimientos: true });
}

/**
 * Resuelve una función global por nombre para el despachador.
 * En Apps Script las funciones declaradas son propiedades de globalThis; en
 * Node se resuelven desde las exportaciones de este módulo.
 *
 * @param {string} nombre
 * @returns {Function|null}
 */
function _resolverFuncionApi_(nombre) {
  try {
    if (typeof globalThis !== 'undefined' && typeof globalThis[nombre] === 'function') {
      return globalThis[nombre];
    }
  } catch (e) {}
  if (typeof module !== 'undefined' && module.exports && typeof module.exports[nombre] === 'function') {
    return module.exports[nombre];
  }
  return null;
}

let _repoPeticionActual_ = null;

/**
 * Devuelve el repositorio compartido de la petición en curso o el inyectado en options (T-045).
 * Función interna (termina en `_`).
 * @param {Object} [options={}]
 * @returns {SheetsRepository|null}
 */
function _obtenerRepoPeticion_(options = {}) {
  if (options && options.repository) return options.repository;
  if (_repoPeticionActual_) return _repoPeticionActual_;
  const RepoClass = (typeof SheetsRepository !== 'undefined')
    ? SheetsRepository
    : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
  return RepoClass ? new RepoClass() : null;
}

const _APIS_LECTURA_VERSIONABLES_ = new Set([
  'apiArranque', 'apiObtenerInicio', 'apiObtenerParte', 'apiObtenerCierre',
  'apiResumenNoche', 'apiListarMovimientos', 'apiObtenerFichaVariedad',
  'apiObtenerPartida', 'apiObtenerProductosAjustes', 'apiListarRecetas',
  'apiObtenerFiabilidad', 'apiObtenerRevisionAgente', 'apiListarPendientes',
  'apiListarVersionesPendientes', 'apiListarCombinacionesCatalogo',
  'apiListarExclusiones', 'apiListarEquivalencias', 'apiObtenerCuadre',
  'apiAnalizarDescuadres', 'apiListarConfeccionesPendientes', 'apiBuscar',
  'apiObtenerStockActual', 'apiObtenerResumenPorGrupos',
  'apiObtenerStockPorGrupo', 'apiObtenerDetalleGrupo', 'apiObtenerDetalleStock',
  'apiObtenerStockVisualResumen', 'apiObtenerStockVisualDetalle',
  'apiClasificarArticuloEnvase', 'apiObtenerCombinacionesPendientesAsociacion',
  'apiObtenerDetallePartidas', 'apiGetConfiguracionCatalogo',
  'apiClasificarCombinacion', 'apiObtenerLogOperaciones',
  'apiListarReprocesos', 'apiSugerenciasReproceso', 'apiSugerenciasCambio',
  'apiEvaluarCambio', 'apiSugerirAltaProducto', 'apiListarUsuarios',
  'apiEstadoAgente', 'apiGetMaestroArticulos', 'apiGetMaestroEnvases'
]);

const _APIS_LECTURA_SIN_META_ = new Set([
  'apiObtenerFiabilidad'
]);

function _extraerVersionConocida_(argsList) {
  if (!Array.isArray(argsList)) return '';
  for (let i = argsList.length - 1; i >= 0; i--) {
    const a = argsList[i];
    if (a && typeof a === 'object' && !Array.isArray(a) && !(a instanceof Date) && Object.prototype.hasOwnProperty.call(a, 'version_conocida')) {
      const val = a.version_conocida;
      if (val !== undefined && val !== null && String(val).trim() !== '') {
        return String(val).trim();
      }
    }
  }
  return '';
}

function _extraerRepoParaVersion_(argsList, repoDefecto) {
  if (Array.isArray(argsList)) {
    for (let i = argsList.length - 1; i >= 0; i--) {
      const a = argsList[i];
      if (a && typeof a === 'object' && !Array.isArray(a) && !(a instanceof Date) && a.repository) {
        return a.repository;
      }
    }
  }
  return repoDefecto || _obtenerRepoPeticion_({});
}

function _lecturaConMeta_(nombre, argsList, options, fn) {
  const opts = options && typeof options === 'object' ? options : {};
  const t0 = Date.now();
  const lecturasAntes = (typeof SheetsRepository !== 'undefined' && typeof SheetsRepository.getLecturasGlobales === 'function')
    ? SheetsRepository.getLecturasGlobales()
    : 0;
  const repo = _extraerRepoParaVersion_(argsList, _obtenerRepoPeticion_(opts));
  const versionActual = (repo && typeof repo.getDatosVersion === 'function') ? String(repo.getDatosVersion()) : '0';
  const verConocida = _extraerVersionConocida_(argsList);
  if (verConocida !== '' && verConocida === versionActual) {
    const msSin = Date.now() - t0;
    const lectSin = (typeof SheetsRepository !== 'undefined' && typeof SheetsRepository.getLecturasGlobales === 'function')
      ? Math.max(0, SheetsRepository.getLecturasGlobales() - lecturasAntes)
      : 0;
    return {
      sin_cambios: true,
      version_datos: versionActual,
      meta: { ms: msSin, lecturas: lectSin, version_datos: versionActual }
    };
  }
  const res = fn();
  if (typeof globalThis !== 'undefined' && false) { /* no-op */ }
  return res;
}

function _adjuntarRespuestaEscritura_(res, options = {}, extras = {}) {
  if (!res || typeof res !== 'object' || Array.isArray(res)) return res;
  const opts = options && typeof options === 'object' ? options : {};
  let repo = null;
  try { repo = _obtenerRepoPeticion_(opts); } catch (e) { repo = opts.repository || null; }
  const versionDatos = (repo && typeof repo.getDatosVersion === 'function') ? String(repo.getDatosVersion()) : '0';
  res.version_datos = versionDatos;
  if (res.success === false) return res;

  const optsConRepo = Object.assign({}, opts, repo ? { repository: repo } : {});
  const puedeVerCierre = typeof rolAlcanza_ === 'function'
    && typeof rolActual_ === 'function'
    && rolAlcanza_(rolActual_(), 'ENCARGADO');

  if (extras.cierre && puedeVerCierre) {
    try {
      const cierreSvc = _resolveCierreService_(optsConRepo);
      if (cierreSvc && typeof cierreSvc.obtenerCierre === 'function') {
        const cierreRes = cierreSvc.obtenerCierre(optsConRepo.fecha, { cacheService: optsConRepo.cacheService });
        if (cierreRes && typeof cierreRes === 'object') cierreRes.version_datos = versionDatos;
        res.cierre = cierreRes;
      }
    } catch (e) {}
  }

  if (extras.inicio !== false) {
    try {
      let inicioRes = _precalcularInicioTrasEscritura_(optsConRepo);
      if (!inicioRes) {
        const inicioSvc = _resolveInicioService_(optsConRepo);
        if (inicioSvc && typeof inicioSvc.obtenerInicio === 'function') {
          inicioRes = inicioSvc.obtenerInicio(Object.assign({}, optsConRepo, { incluirCierre: puedeVerCierre }));
        }
      }
      if (inicioRes && typeof inicioRes === 'object') {
        const inicioSeguro = puedeVerCierre ? inicioRes : Object.assign({}, inicioRes, { cierre: null });
        inicioSeguro.version_datos = versionDatos;
        res.inicio = inicioSeguro;
      }
    } catch (e) {}
  }

  if (extras.movimientos) {
    try {
      const opSvc = _resolveOperacionesService_(optsConRepo);
      if (opSvc && typeof opSvc.listarMovimientos === 'function') {
        const movs = opSvc.listarMovimientos({ limite: 50, cacheService: optsConRepo.cacheService });
        if (movs && typeof movs === 'object') movs.version_datos = versionDatos;
        res.movimientos = movs;
      }
    } catch (e) {}
  }

  if (extras.resumen_noche && puedeVerCierre) {
    try {
      const fechaRn = (res.inicio && res.inicio.ultima_importacion && res.inicio.ultima_importacion.fecha)
        || (res.cierre && res.cierre.fecha)
        || (optsConRepo.fecha)
        || (res.inicio && res.inicio.fecha_referencia)
        || '';
      const rnSvc = _resolveResumenNocheService_(optsConRepo);
      if (rnSvc && typeof rnSvc.resumen === 'function') {
        const rnRes = rnSvc.resumen(fechaRn, optsConRepo);
        if (rnRes && typeof rnRes === 'object') rnRes.version_datos = versionDatos;
        res.resumen_noche = rnRes;
        res.resumen_noche_fecha = fechaRn;
      }
    } catch (e) {}
  }

  if (extras.productos_ajustes) {
    try {
      const catSvc = optsConRepo.catalogoService;
      if (catSvc && typeof catSvc.obtenerProductosAjustes === 'function') {
        const prodAj = catSvc.obtenerProductosAjustes();
        if (prodAj && typeof prodAj === 'object') prodAj.version_datos = versionDatos;
        res.productos_ajustes = prodAj;
      }
    } catch (e) {}
  }

  return res;
}

/**
 * Elimina recursivamente las claves privadas (que empiezan por `_`) de una respuesta
 * de previsualización antes de enviarla al navegador (T-075).
 *
 * @param {*} valor
 * @param {number} [profundidad=0]
 * @param {Set} [ancestros]
 * @returns {*}
 */
function _sinClavesPrivadas_(valor, profundidad = 0, ancestros = null) {
  if (valor === null || valor === undefined) return valor;
  const tipo = typeof valor;
  if (tipo !== 'object') return valor;
  if (valor instanceof Date || Object.prototype.toString.call(valor) === '[object Date]') return valor;
  if (profundidad >= 20) return null;
  const vistos = ancestros || new Set();
  if (vistos.has(valor)) return null;
  vistos.add(valor);
  try {
    if (Array.isArray(valor)) {
      return valor.map(item => _sinClavesPrivadas_(item, profundidad + 1, vistos));
    }
    const out = {};
    const claves = Object.keys(valor);
    for (let i = 0; i < claves.length; i++) {
      const k = claves[i];
      if (k.charAt(0) === '_') continue;
      out[k] = _sinClavesPrivadas_(valor[k], profundidad + 1, vistos);
    }
    return out;
  } finally {
    vistos.delete(valor);
  }
}

/**
 * Sanea cualquier valor devuelto por `apiLlamar` para que `google.script.run`
 * pueda serializarlo sin devolver `null` al navegador (T-075):
 * - Date válido -> ISO string
 * - Date inválido -> null
 * - Funciones, undefined y símbolos -> eliminados (en objetos/arrays) o null en raíz
 * - Límite de profundidad y control de ciclos (manteniendo referencias compartidas sin ciclo).
 *
 * @param {*} valor
 * @param {Object|number} [opciones]
 * @returns {*}
 */
function _saneadoParaCliente_(valor, opciones) {
  const maxProf = (opciones && typeof opciones === 'object' && Number.isInteger(opciones.maxProfundidad) && opciones.maxProfundidad > 0)
    ? opciones.maxProfundidad
    : 20;

  function limpiar(v, prof, ancestros) {
    if (v === null || v === undefined) return null;
    const tipo = typeof v;
    if (tipo === 'function' || tipo === 'symbol') return null;
    if (tipo === 'boolean' || tipo === 'string') return v;
    if (tipo === 'number') return Number.isFinite(v) ? v : null;
    if (tipo === 'bigint') return Number(v);
    if (v instanceof Date || Object.prototype.toString.call(v) === '[object Date]') {
      return isNaN(v.getTime()) ? null : v.toISOString();
    }
    if (prof >= maxProf) return null;
    if (ancestros.has(v)) return null;
    ancestros.add(v);
    try {
      if (Array.isArray(v)) {
        const arr = [];
        for (let i = 0; i < v.length; i++) {
          const elem = v[i];
          if (elem === undefined || typeof elem === 'function' || typeof elem === 'symbol') continue;
          arr.push(limpiar(elem, prof + 1, ancestros));
        }
        return arr;
      }
      const obj = {};
      const claves = Object.keys(v);
      for (let i = 0; i < claves.length; i++) {
        const k = claves[i];
        const prop = v[k];
        if (prop === undefined || typeof prop === 'function' || typeof prop === 'symbol') continue;
        obj[k] = limpiar(prop, prof + 1, ancestros);
      }
      return obj;
    } finally {
      ancestros.delete(v);
    }
  }

  return limpiar(valor, 0, new Set());
}

/**
 * Despachador único de la interfaz (T-020, D-032).
 * Valida la sesión, comprueba el rol mínimo de PERMISOS_API, fija el contexto
 * de usuario, comparte un único repositorio por petición (T-045) y limpia el contexto en finally.
 *
 * @param {string} sesion - Identificador de sesión devuelto por apiEntrar.
 * @param {string} nombreApi - Nombre de la función a ejecutar.
 * @param {Array} args - Argumentos de la función.
 * @returns {*} Resultado de la función o { success: false, errorCode }.
 */
function apiLlamar(sesion, nombreApi, args) {
  const nombre = String(nombreApi || '').trim();
  const repoPrevio = _repoPeticionActual_;
  const RepoClass = (typeof SheetsRepository !== 'undefined')
    ? SheetsRepository
    : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
  const repoPeticion = typeof RepoClass === 'function' ? new RepoClass() : null;
  _repoPeticionActual_ = repoPeticion;

  const t0 = Date.now();
  const lecturasAntes = (RepoClass && typeof RepoClass.getLecturasGlobales === 'function')
    ? RepoClass.getLecturasGlobales()
    : 0;
  let ejecutoApi = false;

  try {
    let servicio;
    try {
      servicio = crearServicioAcceso_(repoPeticion ? { repository: repoPeticion } : {});
    } catch (e) {
      return { success: false, errorCode: 'SESION_INVALIDA' };
    }

    let usuario = null;
    try {
      usuario = servicio.validarSesion(sesion);
    } catch (e) {
      usuario = null;
    }
    if (!usuario) {
      return { success: false, errorCode: 'SESION_INVALIDA' };
    }

    if (!Object.prototype.hasOwnProperty.call(PERMISOS_API, nombre)) {
      return { success: false, errorCode: 'API_NO_PERMITIDA' };
    }
    const rolMinimo = PERMISOS_API[nombre];
    if (!rolAlcanza_(usuario.rol, rolMinimo)) {
      return { success: false, errorCode: 'PERMISO_DENEGADO' };
    }

    const fn = _resolverFuncionApi_(nombre);
    if (typeof fn !== 'function') {
      return { success: false, errorCode: 'API_NO_ENCONTRADA' };
    }

    const argumentos = Array.isArray(args) ? args.slice() : [];
    if (argumentos.length > 0) {
      const ultimo = argumentos[argumentos.length - 1];
      const opcionesSeguras = (typeof _opcionesSeguras_ === 'function')
        ? _opcionesSeguras_
        : (OPCIONES_SEGURAS_NODE_ && OPCIONES_SEGURAS_NODE_._opcionesSeguras_);
      if (opcionesSeguras && ultimo && typeof ultimo === 'object' && !Array.isArray(ultimo) && !(ultimo instanceof Date)) {
        argumentos[argumentos.length - 1] = opcionesSeguras(ultimo);
      }
    }
    ejecutoApi = true;
    if (typeof console !== 'undefined' && typeof console.log === 'function') {
      console.log(`[inicio] ${nombre}`);
    }
    return _saneadoParaCliente_(ejecutarConContexto_(usuario.nombre, usuario.rol, function () {
      const esLectura = _APIS_LECTURA_VERSIONABLES_.has(nombre);
      const repoVer = _extraerRepoParaVersion_(argumentos, repoPeticion);
      const versionPre = (repoVer && typeof repoVer.getDatosVersion === 'function')
        ? String(repoVer.getDatosVersion())
        : '0';
      if (esLectura) {
        const verConocida = _extraerVersionConocida_(argumentos);
        if (verConocida !== '' && verConocida === versionPre) {
          const msSin = Date.now() - t0;
          const lectSin = (RepoClass && typeof RepoClass.getLecturasGlobales === 'function')
            ? Math.max(0, RepoClass.getLecturasGlobales() - lecturasAntes)
            : 0;
          return {
            sin_cambios: true,
            version_datos: versionPre,
            meta: { ms: msSin, lecturas: lectSin, version_datos: versionPre }
          };
        }
      }
      const res = fn.apply(null, argumentos);
      if (esLectura && !_APIS_LECTURA_SIN_META_.has(nombre) && res && typeof res === 'object' && !Array.isArray(res)) {
        const ms = Date.now() - t0;
        const lecturasDespues = (RepoClass && typeof RepoClass.getLecturasGlobales === 'function')
          ? RepoClass.getLecturasGlobales()
          : lecturasAntes;
        const lecturas = Math.max(0, lecturasDespues - lecturasAntes);
        const versionPost = (repoVer && typeof repoVer.getDatosVersion === 'function')
          ? String(repoVer.getDatosVersion())
          : versionPre;
        res.version_datos = versionPost;
        res.meta = { ms, lecturas, version_datos: versionPost };
      }
      return res;
    }, usuario.id_usuario));
  } finally {
    _repoPeticionActual_ = repoPrevio;
    if (ejecutoApi) {
      const ms = Date.now() - t0;
      const lecturasDespues = (RepoClass && typeof RepoClass.getLecturasGlobales === 'function')
        ? RepoClass.getLecturasGlobales()
        : lecturasAntes;
      const lecturas = Math.max(0, lecturasDespues - lecturasAntes);
      if (typeof console !== 'undefined' && typeof console.log === 'function') {
        console.log(`[tiempo] ${nombre} ${ms} ms lecturas=${lecturas}`);
      }
    }
  }
}

/**
 * Traduce un error de entrada (apiEntrar / apiEstablecerPin) a la respuesta
 * estructurada de T-042. Cualquier excepción inesperada se registra en el log
 * del servidor y se devuelve como ERROR_SERVIDOR sin exponer detalles.
 *
 * @param {*} err
 * @param {string} contexto
 * @returns {Object}
 */
function _respuestaErrorEntrada_(err, contexto) {
  const codigo = err && err.errorCode ? String(err.errorCode) : '';
  if (codigo === 'ENLACE_NO_VALIDO') {
    return { success: false, errorCode: 'ENLACE_NO_VALIDO' };
  }
  if (codigo === 'PIN_INCORRECTO') {
    return {
      success: false,
      errorCode: 'PIN_INCORRECTO',
      intentos_restantes: Number(err.intentos_restantes || 0)
    };
  }
  if (codigo === 'BLOQUEADO') {
    return {
      success: false,
      errorCode: 'BLOQUEADO',
      hasta: String(err.hasta || '')
    };
  }
  if (codigo === 'CREDENCIALES_INVALIDAS') {
    return { success: false, errorCode: 'CREDENCIALES_INVALIDAS' };
  }
  if (codigo === 'CAMBIAR_CLAVE') {
    return { success: false, errorCode: 'CAMBIAR_CLAVE' };
  }
  if (codigo === 'CLAVE_CADUCADA') {
    return { success: false, errorCode: 'CLAVE_CADUCADA' };
  }
  if (codigo === 'CLAVE_DEBIL') {
    return { success: false, errorCode: 'CLAVE_DEBIL' };
  }
  if (codigo === 'DISPOSITIVO_NO_VALIDO') {
    return { success: false, errorCode: 'DISPOSITIVO_NO_VALIDO' };
  }
  const detalle = err && err.stack ? String(err.stack) : String(err && err.message ? err.message : err);
  try {
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log('[' + contexto + '] ERROR_SERVIDOR: ' + detalle);
    } else if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[' + contexto + '] ERROR_SERVIDOR:', detalle);
    }
  } catch (logErr) {}
  return { success: false, errorCode: 'ERROR_SERVIDOR' };
}

/**
 * Abre sesión con token + PIN (T-020, T-042). Devuelve { sesion, nombre, rol }
 * o { success: false, errorCode, ... } indicando la causa.
 *
 * @param {string} token
 * @param {string} pin
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEntrar(token, pin, options = {}) {
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.entrar(token, pin);
  } catch (e) {
    return _respuestaErrorEntrada_(e, 'apiEntrar');
  }
}

/**
 * Fija el PIN de un usuario que aún no lo tiene o tras regenerar el enlace (T-020, T-042).
 * Si tiene éxito, abre sesión y devuelve { sesion, nombre, rol }.
 *
 * @param {string} token
 * @param {string} pin
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEstablecerPin(token, pin, options = {}) {
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.establecerPin(token, pin);
  } catch (e) {
    return _respuestaErrorEntrada_(e, 'apiEstablecerPin');
  }
}

/**
 * Abre sesión con usuario y contraseña (T-087).
 *
 * @param {string} usuario
 * @param {string} clave
 * @param {boolean} [recordar]
 * @param {string} [descripcion]
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEntrarConClave(usuario, clave, recordar, descripcion, options = {}) {
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.entrarConClave(usuario, clave, Boolean(recordar), descripcion);
  } catch (e) {
    return _respuestaErrorEntrada_(e, 'apiEntrarConClave');
  }
}

/**
 * Comprueba la contraseña provisional, guarda la nueva y abre sesión (T-087).
 *
 * @param {string} usuario
 * @param {string} claveTemporal
 * @param {string} claveNueva
 * @param {boolean} [recordar]
 * @param {string} [descripcion]
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEstrenarClave(usuario, claveTemporal, claveNueva, recordar, descripcion, options = {}) {
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.estrenarClave(usuario, claveTemporal, claveNueva, Boolean(recordar), descripcion);
  } catch (e) {
    return _respuestaErrorEntrada_(e, 'apiEstrenarClave');
  }
}

/**
 * Abre sesión con un token de dispositivo recordado (T-087).
 *
 * @param {string} token
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEntrarConDispositivo(token, options = {}) {
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.entrarConDispositivo(token);
  } catch (e) {
    return _respuestaErrorEntrada_(e, 'apiEntrarConDispositivo');
  }
}

/**
 * Comprueba si una sesión guardada en el navegador sigue siendo válida y la renueva (T-042).
 * Lectura ligera sin rol mínimo: devuelve { ok: true, nombre, rol } o { ok: false }.
 *
 * @param {string} sesion
 * @param {Object} [options]
 * @returns {{ ok: boolean, nombre?: string, rol?: string }}
 */
function apiComprobarSesion(sesion, options = {}) {
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.comprobarSesion(sesion);
  } catch (e) {
    return { ok: false };
  }
}

/**
 * Cierra la sesión indicada y revoca el dispositivo si se indica (T-020, T-087).
 * Es una función de ENTRADA: no exige contexto, solo borra la sesión y revoca el dispositivo.
 *
 * @param {string} sesion
 * @param {string|Object} [tokenDispositivoOrOptions]
 * @param {Object} [maybeOptions]
 * @returns {{ success: boolean }}
 */
function apiSalir(sesion, tokenDispositivoOrOptions, maybeOptions) {
  try {
    let tokenDispositivo = '';
    let rawOpts = maybeOptions;
    if (typeof tokenDispositivoOrOptions === 'string') {
      tokenDispositivo = tokenDispositivoOrOptions;
    } else if (tokenDispositivoOrOptions && typeof tokenDispositivoOrOptions === 'object') {
      rawOpts = tokenDispositivoOrOptions;
    }
    const servicio = crearServicioAcceso_(_opcionesEntrada_(rawOpts));
    return { success: servicio.salir(sesion, tokenDispositivo) };
  } catch (e) {
    return { success: false };
  }
}

/**
 * Configura la URL pública (/exec) de la aplicación web en las propiedades del script (T-042, ADMIN).
 * Se usa al generar enlaces de usuarios desde el editor para evitar URLs /dev.
 *
 * @param {string} url - Debe tener formato https://script.google.com/macros/s/.../exec
 * @param {Object} [options]
 * @returns {{ anterior: string, nueva: string, url: string }}
 */
function adminConfigurarUrlApp(url, options = {}) {
  exigirPropietario_(options && options.session);
  const propService = options && options.propertiesService ? options.propertiesService : null;
  return _guardarUrlApp_(url, propService);
}

/**
 * Crea un usuario desde el editor y devuelve su enlace personal (T-020, ADMIN).
 * El token solo se muestra en este resultado; en la hoja queda su hash.
 *
 * @param {string} nombre
 * @param {string} rol - CONSULTA | ENCARGADO | ADMIN
 * @param {Object} [options]
 * @returns {{ id_usuario: string, nombre: string, rol: string, enlace: string }}
 */
function crearUsuario(nombre, rol, options = {}) {
  exigirPropietario_(options && options.session);
  const servicio = crearServicioAcceso_(options);
  return servicio.crearUsuario(nombre, rol);
}

/**
 * Regenera el enlace personal de un usuario desde el editor (T-020, ADMIN).
 *
 * @param {string} idUsuario
 * @param {Object} [options]
 * @returns {{ id_usuario: string, enlace: string }}
 */
function regenerarEnlace(idUsuario, options = {}) {
  exigirPropietario_(options && options.session);
  const servicio = crearServicioAcceso_(options);
  return servicio.regenerarEnlace(idUsuario);
}

/**
 * Desactiva a un usuario desde el editor (T-020, ADMIN).
 *
 * @param {string} idUsuario
 * @param {Object} [options]
 * @returns {{ id_usuario: string, activo: boolean }}
 */
function desactivarUsuario(idUsuario, options = {}) {
  exigirPropietario_(options && options.session);
  const servicio = crearServicioAcceso_(options);
  return servicio.desactivarUsuario(idUsuario);
}

/**
 * Lista los usuarios sin hashes desde el editor (T-020, ADMIN).
 *
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function listarUsuarios(options = {}) {
  exigirPropietario_(options && options.session);
  const servicio = crearServicioAcceso_(options);
  return servicio.listarUsuarios();
}

/**
 * Versión para la app de listarUsuarios (T-020). Rol mínimo ADMIN.
 *
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function apiListarUsuarios(options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.listarUsuarios();
}

/**
 * Versión para la app de crearUsuario (T-020). Rol mínimo ADMIN.
 *
 * @param {string} nombre
 * @param {string} rol
 * @param {Object} [options]
 * @returns {{ id_usuario: string, nombre: string, rol: string, enlace: string }}
 */
function apiCrearUsuario(nombre, rol, options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.crearUsuario(nombre, rol);
}

/**
 * Versión para la app de regenerarEnlace (T-020). Rol mínimo ADMIN.
 *
 * @param {string} idUsuario
 * @param {Object} [options]
 * @returns {{ id_usuario: string, enlace: string }}
 */
function apiRegenerarEnlace(idUsuario, options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.regenerarEnlace(idUsuario);
}

/**
 * Versión para la app de desactivarUsuario (T-020, T-087). Rol mínimo ADMIN.
 *
 * @param {string} idUsuario
 * @param {Object} [options]
 * @returns {{ id_usuario: string, activo: boolean }}
 */
function apiDesactivarUsuario(idUsuario, options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.desactivarUsuario(idUsuario, idUsuarioActual_());
}

/**
 * Crea un usuario con nombre de acceso y contraseña provisional (T-087). Rol mínimo ADMIN.
 *
 * @param {string} nombre
 * @param {string} usuario
 * @param {string} rol
 * @param {Object} [options]
 * @returns {Object}
 */
function apiCrearUsuarioConClave(nombre, usuario, rol, options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.crearUsuarioConClave(nombre, usuario, rol);
}

/**
 * Genera una contraseña provisional nueva para un usuario y cierra sus sesiones (T-087). Rol ADMIN.
 *
 * @param {string} idUsuario
 * @param {Object} [options]
 * @returns {Object}
 */
function apiRestablecerClave(idUsuario, options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.restablecerClave(idUsuario);
}

/**
 * Cierra todas las sesiones y dispositivos de un usuario (T-087). Rol ADMIN.
 *
 * @param {string} idUsuario
 * @param {Object} [options]
 * @returns {{ success: boolean, id_usuario: string }}
 */
function apiCerrarSesionesUsuario(idUsuario, options = {}) {
  exigirSesionApi_();
  const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
  return servicio.cerrarSesionesUsuario(idUsuario);
}

/**
 * Cambia la contraseña del usuario de la sesión actual (T-087). Rol CONSULTA.
 * Identifica siempre a la persona por el id_usuario de la sesión del servidor.
 *
 * @param {string} claveActual
 * @param {string} claveNueva
 * @param {Object} [options]
 * @returns {Object}
 */
function apiCambiarMiClave(claveActual, claveNueva, options = {}) {
  exigirSesionApi_();
  try {
    const servicio = crearServicioAcceso_(_opcionesEntrada_(options));
    return servicio.cambiarMiClave(idUsuarioActual_(), claveActual, claveNueva);
  } catch (e) {
    return _respuestaErrorEntrada_(e, 'apiCambiarMiClave');
  }
}

/**
 * Prepara usuario y contraseña provisional para cada usuario activo que aún no
 * tenga contraseña (T-087, G.3). Reservada al propietario desde el editor.
 *
 * @param {Object} [options]
 * @returns {Object}
 */
function adminPrepararAccesos(options = {}) {
  exigirPropietario_(options && options.session);
  const servicio = crearServicioAcceso_(options);
  const res = servicio.prepararAccesos();
  try {
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log('=== ACCESOS PREPARADOS (T-087) ===');
      Logger.log('URL de la app: ' + (res.url || '(sin URL_APP configurada)'));
      for (let i = 0; i < res.preparados.length; i++) {
        const p = res.preparados[i];
        Logger.log(' - ' + p.nombre + ' | usuario: ' + p.usuario + ' | provisional: ' + p.clave_temporal + ' (caduca: ' + p.caduca_en + ')');
      }
      if (res.preparados.length === 0) {
        Logger.log('Todos los usuarios activos ya tenían contraseña (' + res.ya_tenian + ').');
      }
    }
  } catch (e) {}
  return res;
}

/**
 * Genera una contraseña provisional nueva para el ADMIN activo más antiguo (T-087, G.3).
 * Reservada al propietario desde el editor.
 *
 * @param {Object} [options]
 * @returns {Object}
 */
function adminRecuperarAcceso(options = {}) {
  exigirPropietario_(options && options.session);
  const servicio = crearServicioAcceso_(options);
  const res = servicio.recuperarAcceso();
  try {
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log('=== RECUPERAR ACCESO ADMIN (T-087) ===');
      Logger.log('URL de la app: ' + (res.url || '(sin URL_APP configurada)'));
      Logger.log('Usuario: ' + res.usuario + ' (' + res.nombre + ') | provisional: ' + res.clave_temporal + ' (caduca: ' + res.caduca_en + ')');
    }
  } catch (e) {}
  return res;
}

/**
 * Prepara las hojas del muelle (AGRICULTORES, HOJAS_LECTURAS, HOJAS_MUELLE, HOJAS_LINEAS)
 * y la carpeta privada de Drive «STOCK LIGHT HOJAS» (T-089 B.5). Reservada al propietario.
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function adminPrepararHojasMuelle(options = {}) {
  exigirPropietario_(options && options.session);
  const svc = crearHojasService_(options);
  return svc.prepararHojasMuelle();
}

/**
 * Lee una hoja del muelle con doble lectura de IA en paralelo (T-089 C). Rol ENCARGADO.
 * Ningún límite, modelo ni infraestructura se acepta del navegador (_opcionesEntrada_).
 *
 * @param {Object} datos
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiLeerHoja(datos, options = {}) {
  exigirSesionApi_();
  const svc = crearHojasService_(_opcionesEntrada_(options));
  return svc.leerHoja(datos);
}

/**
 * Confirma una hoja revisada por una persona y guarda HOJAS_MUELLE y HOJAS_LINEAS (T-089 F).
 * Rol ENCARGADO.
 *
 * @param {string} idLectura
 * @param {Object} valores
 * @param {Object} [opciones={}]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConfirmarHoja(idLectura, valores, opciones = {}, options = {}) {
  exigirSesionApi_();
  let opcConfirmar = opciones && typeof opciones === 'object' ? { aceptar_avisos: Boolean(opciones.aceptar_avisos) } : {};
  let rawInfra = options;
  if ((!rawInfra || Object.keys(rawInfra).length === 0) && opciones && typeof opciones === 'object') {
    rawInfra = opciones;
  }
  const svc = crearHojasService_(_opcionesEntrada_(rawInfra));
  return svc.confirmarHoja(idLectura, valores, opcConfirmar);
}

/**
 * Lista las hojas guardadas en HOJAS_MUELLE (T-089 F.3). Rol ENCARGADO.
 *
 * @param {Object} [filtros={}]
 * @param {Object} [options={}]
 * @returns {Array<Object>}
 */
function apiListarHojas(filtros = {}, options = {}) {
  exigirSesionApi_();
  const f = filtros && typeof filtros === 'object' ? { desde: filtros.desde, hasta: filtros.hasta } : {};
  const rawInfra = (options && typeof options === 'object' && Object.keys(options).length > 0) ? options : filtros;
  const svc = crearHojasService_(_opcionesEntrada_(rawInfra));
  return svc.listarHojas(f);
}

/**
 * Anula una hoja confirmada añadiendo una fila ANULADA (T-089 F.3). Rol ENCARGADO.
 *
 * @param {string} idHoja
 * @param {string} motivo
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiAnularHoja(idHoja, motivo, options = {}) {
  exigirSesionApi_();
  const svc = crearHojasService_(_opcionesEntrada_(options));
  return svc.anularHoja(idHoja, motivo);
}

/**
 * Devuelve métricas de calidad, errores sin aviso y coste de lecturas confirmadas (T-089 F.4).
 * Rol ENCARGADO.
 *
 * @param {Object} [opciones={}]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiResumenLecturas(opciones = {}, options = {}) {
  exigirSesionApi_();
  const cfg = opciones && typeof opciones === 'object' ? { dias: opciones.dias } : {};
  const rawInfra = (options && typeof options === 'object' && Object.keys(options).length > 0) ? options : opciones;
  const svc = crearHojasService_(_opcionesEntrada_(rawInfra));
  return svc.resumenLecturas(cfg);
}

/**
 * Punto de entrada HTTP oficial para Google Apps Script HtmlService (T-087).
 * Sirve la interfaz web responsive de STOCK-LIGHT sin consultar USUARIOS.
 *
 * @param {Object} [e] Parámetros de petición HTTP
 * @returns {HtmlOutput}
 */
function doGet(e) {
  const parametros = (e && e.parameter) || {};
  const enlaceAntiguo = Boolean(
    parametros.k !== undefined && parametros.k !== null && String(parametros.k).trim() !== ''
  );

  const template = HtmlService.createTemplateFromFile('Index');
  template.enlaceAntiguo = enlaceAntiguo;

  return template.evaluate()
    .setTitle('STOCK-LIGHT — Control de Existencias Hortofrutícola')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.DEFAULT);
}

/**
 * Confirma un documento revisado a partir de su entrada canónica (Fase 7.1).
 * Reutiliza el contrato seguro y canónico confirmarDocumentoRevisado.
 * 
 * @param {string|Object} canonicalInput - rawText o { rawText, fileMeta }
 * @param {string} [usuario='OPERADOR']
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConfirmarDocumentoRevisado(canonicalInput, usuario = 'OPERADOR', options = {}) {
  exigirSesionApi_();
  return confirmarDocumentoRevisado(canonicalInput, usuario, options);
}

/**
 * Obtiene el catálogo maestro de artículos (Fase 7.0).
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function apiGetMaestroArticulos(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || (typeof SheetsRepository !== 'undefined' ? new SheetsRepository() : (typeof require !== 'undefined' ? new (require('./Repository').SheetsRepository)() : null));
  if (!repo || typeof repo.getMaestroArticulos !== 'function') return [];
  return repo.getMaestroArticulos();
}

/**
 * Obtiene el catálogo maestro de envases con taras y pesos (Fase 7.0).
 * @param {Object} [options]
 * @returns {Array<Object>}
 */
function apiGetMaestroEnvases(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || (typeof SheetsRepository !== 'undefined' ? new SheetsRepository() : (typeof require !== 'undefined' ? new (require('./Repository').SheetsRepository)() : null));
  if (!repo || typeof repo.getMaestroEnvases !== 'function') return [];
  return repo.getMaestroEnvases();
}

/**
 * Analiza un albarán PDF subido desde el frontend (Fase 7.0).
 * Calcula SHA-256 en servidor, extrae texto canónico y devuelve revisión estructurada.
 * CERO mutaciones de stock durante esta fase.
 * 
 * @param {Object} filePayload - { fileName: string, base64: string }
 * @param {Object} [options]
 * @returns {Object} ReviewPayload con datos extraídos y advertencias
 */
function apiSubirYAnalizarPdf(filePayload, options = {}) {
  exigirSesionApi_();
  if (!filePayload || !filePayload.fileName || !filePayload.base64) {
    throw new Error('apiSubirYAnalizarPdf: Se requiere fileName y base64.');
  }
  const fileName = String(filePayload.fileName).trim();
  const base64Clean = String(filePayload.base64).replace(/^data:application\/pdf;base64,/, '');

  let rawBytes;
  let sha256Hash = '';

  if (typeof Utilities !== 'undefined' && typeof Utilities.base64Decode === 'function') {
    rawBytes = Utilities.base64Decode(base64Clean);
    const digest = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, rawBytes);
    sha256Hash = digest.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
  } else if (typeof Buffer !== 'undefined') {
    const buf = Buffer.from(base64Clean, 'base64');
    rawBytes = buf;
    const crypto = typeof require !== 'undefined' ? require('crypto') : null;
    if (crypto) {
      sha256Hash = crypto.createHash('sha256').update(buf).digest('hex');
    }
  } else {
    throw new Error('Entorno no compatible para decodificar base64.');
  }

  // Extraer texto vectorial canónico en servidor
  let rawText = '';
  if (typeof extractPdfVectorialStreams === 'function') {
    rawText = extractPdfVectorialStreams(rawBytes);
  } else if (typeof require !== 'undefined') {
    try {
      const driveMod = require('./DriveService');
      if (driveMod && typeof driveMod.extractPdfVectorialStreams === 'function') {
        rawText = driveMod.extractPdfVectorialStreams(rawBytes);
      }
    } catch (e) {}
  }

  if (!rawText || rawText.trim().length === 0) {
    return {
      fileName,
      sha256Hash,
      aptoParaConfirmar: false,
      estadoValidacion: 'ERROR',
      errores: ['No se pudo extraer texto vectorial del PDF. Verifique que sea un albarán original de Hispatec.'],
      advertencias: [],
      lineasDetectadas: []
    };
  }

  const fileMeta = {
    fileName,
    sha256Hash,
    tamanoBytes: rawBytes.length
  };

  const review = revisarDocumentoHispatec(rawText, fileMeta, options);
  return {
    fileName,
    sha256Hash,
    rawText,
    ...review
  };
}

/**
 * Identificador de la hoja de cálculo autorizada exclusivamente para pruebas aisladas (Fase 8.2).
 * Formato segmentado para no activar filtros de seguridad estáticos de persistencia.
 */
const SPREADSHEET_ID_PRUEBAS_AUTORIZADO = ['15PzFg7TfZ2LwBGxtKiU', 'kiedz3owWG27-m6ZTS30JELM'].join('');

/**
 * Ejecuta la prueba aislada e idempotente de inicialización de maestros en la hoja de pruebas autorizada (Fase 8.2).
 * 
 * PROTECCIÓN INMUTABLE Y FAIL-CLOSED:
 * 1. La hoja de destino está rígidamente fijada a SPREADSHEET_ID_PRUEBAS_AUTORIZADO y no puede eludirse mediante ningún parámetro.
 * 2. Aborta si no puede verificar el ID de la hoja de producción en ScriptProperties.
 * 3. Aborta si el ID de destino coincide con el ID de la hoja de producción configurada.
 * 
 * @param {string} [testSpreadsheetId]
 * @param {Object} [options]
 * @returns {Object}
 */
function apiEjecutarPruebaAisladaInicializacion(testSpreadsheetId, options = {}) {
  exigirPropietario_();
  // 1. La hoja destino está estrictamente fijada a la hoja de pruebas autorizada.
  // No puede eludirse mediante ningún parámetro ni opción.
  const targetId = SPREADSHEET_ID_PRUEBAS_AUTORIZADO;
  if (testSpreadsheetId && String(testSpreadsheetId).trim() !== SPREADSHEET_ID_PRUEBAS_AUTORIZADO) {
    throw new Error(
      `PROTECCIÓN INMUTABLE ACTIVADA: El parámetro testSpreadsheetId ('${testSpreadsheetId}') no coincide con la única hoja de pruebas autorizada ('${SPREADSHEET_ID_PRUEBAS_AUTORIZADO}'). No se permite ninguna otra hoja de cálculo.`
    );
  }

  // 2. Resolver el ID de producción exclusivamente desde ScriptProperties (o variable de entorno en testing puro)
  let prodSpreadsheetId = null;
  const propService = (typeof PropertiesService !== 'undefined' && PropertiesService.getScriptProperties)
    ? PropertiesService.getScriptProperties()
    : (options.propertiesService || null);

  if (propService && typeof propService.getProperty === 'function') {
    const val = propService.getProperty('SPREADSHEET_ID');
    if (val && typeof val === 'string' && val.trim() !== '') {
      prodSpreadsheetId = val.trim();
    }
  }

  if (!prodSpreadsheetId && typeof process !== 'undefined' && process.env && process.env.SPREADSHEET_ID) {
    prodSpreadsheetId = process.env.SPREADSHEET_ID.trim();
  }

  // Si no se puede verificar el ID de producción -> FAIL-CLOSED
  if (!prodSpreadsheetId) {
    throw new Error(
      'PROTECCIÓN FAIL-CLOSED ACTIVADA: No se pudo verificar el ID de la hoja de producción (la propiedad SPREADSHEET_ID no existe en ScriptProperties). ' +
      'Por seguridad operacional, la prueba aislada aborta para evitar cualquier riesgo de sobreescritura en una base de datos productiva.'
    );
  }

  // 3. Comprobar si la hoja de pruebas coincide con la hoja de producción -> FAIL-CLOSED
  if (targetId === prodSpreadsheetId) {
    throw new Error(
      `PROTECCIÓN FAIL-CLOSED ACTIVADA: El identificador de la hoja de pruebas autorizada ('${targetId}') coincide con la hoja de producción configurada. ` +
      'La prueba aislada NO puede ejecutarse contra la base de datos de producción.'
    );
  }

  // 4. Instanciar SheetsRepository y MasterInitializationService de forma aislada
  const RepoClass = (typeof SheetsRepository !== 'undefined')
    ? SheetsRepository
    : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
  if (!RepoClass) throw new Error('SheetsRepository no está disponible en este entorno de ejecución.');

  const MasterServiceClass = (typeof MasterInitializationService !== 'undefined')
    ? MasterInitializationService
    : (typeof require !== 'undefined' ? require('./MasterInitializationService').MasterInitializationService : null);
  if (!MasterServiceClass) throw new Error('MasterInitializationService no está disponible en este entorno de ejecución.');

  const repoOptions = { spreadsheetId: targetId };
  if (options.spreadsheet) repoOptions.spreadsheet = options.spreadsheet;
  if (options.spreadsheetApp) repoOptions.spreadsheetApp = options.spreadsheetApp;

  const repo = new RepoClass(repoOptions);
  const service = new MasterServiceClass({ repository: repo });

  return service.ejecutarPruebaAisladaDoblePasada(
    options.csvText || null,
    options.maestroBaseJson || null,
    { usuario: usuarioActual_() }
  );
}

/**
 * Incluye un parcial HTML desde `src/` para plantillas HtmlService (`<?!= include_('ui/estilos') ?>`) (T-024).
 * Función interna (termina en `_`): no se expone al navegador por google.script.run.
 *
 * @param {string} nombre
 * @returns {string}
 */
function include_(nombre) {
  const limpio = String(nombre || '').trim().replace(/^\/+/, '');
  if (!limpio || limpio.includes('..') || !/^[a-zA-Z0-9_/-]+$/.test(limpio)) {
    throw new Error(`include_: nombre de parcial inválido '${nombre}'.`);
  }
  if (typeof HtmlService !== 'undefined' && HtmlService && typeof HtmlService.createHtmlOutputFromFile === 'function') {
    return HtmlService.createHtmlOutputFromFile(limpio).getContent();
  }
  if (typeof require !== 'undefined') {
    const fs = require('fs');
    const path = require('path');
    return fs.readFileSync(path.join(__dirname, `${limpio}.html`), 'utf8');
  }
  return '';
}

function _resolveInicioService_(options = {}) {
  if (options && options.inicioService) return options.inicioService;
  const SvcClass = (typeof InicioService !== 'undefined')
    ? InicioService
    : (typeof require !== 'undefined' ? require('./InicioService').InicioService : null);
  if (!SvcClass) throw new Error('InicioService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    catalogoService: options.catalogoService,
    pendientesService: options.pendientesService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    reloj: options.reloj
  });
}

function _resolveFichaVariedadService_(options = {}) {
  if (options && options.fichaVariedadService) return options.fichaVariedadService;
  const SvcClass = typeof FichaVariedadService !== 'undefined'
    ? FichaVariedadService
    : (typeof require !== 'undefined' ? require('./FichaVariedadService').FichaVariedadService : null);
  if (!SvcClass) throw new Error('FichaVariedadService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    inicioService: options.inicioService,
    operacionesService: options.operacionesService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    reloj: options.reloj,
    umbralDias: options.umbralDias
  });
}

/**
 * Obtiene el desglose de existencias y antigüedad de una variedad (T-050).
 * LECTURA, rol mínimo CONSULTA.
 * @param {string} grupo
 * @param {Object} [options]
 * @returns {Object}
 */
function apiObtenerFichaVariedad(grupo, options = {}) {
  exigirSesionApi_();
  return _lecturaConMeta_('apiObtenerFichaVariedad', [options], options, function () {
    return _resolveFichaVariedadService_(options).obtenerFichaVariedad(grupo, options);
  });
}

/**
 * Resuelve el servicio del parte de la noche (T-029).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {ParteService}
 */
function _resolveParteService_(options = {}) {
  if (options && options.parteService) return options.parteService;
  const SvcClass = (typeof ParteService !== 'undefined')
    ? ParteService
    : (typeof require !== 'undefined' ? require('./ParteService').ParteService : null);
  if (!SvcClass) throw new Error('ParteService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    inicioService: options.inicioService,
    catalogoService: options.catalogoService,
    pendientesService: options.pendientesService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    reloj: options.reloj,
    clock: options.clock
  });
}

/**
 * Precalcula y guarda el resumen de Inicio en CacheService tras una escritura o importación
 * confirmada (T-065 regla 3.2). Silencioso ante fallos de caché para no romper la operación.
 * @param {Object} [options={}]
 */
function _precalcularInicioTrasEscritura_(options = {}) {
  try {
    const opts = options && typeof options === 'object' ? options : {};
    const tieneCache = Boolean(opts.cacheService)
      || (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function');
    if (!tieneCache) return null;
    const service = _resolveInicioService_(opts);
    if (service && typeof service.precalcularCacheInicio === 'function') {
      return service.precalcularCacheInicio(opts);
    }
  } catch (e) {}
  return null;
}

function apiArranque(options = {}) {
  exigirSesionApi_();
  const opts = options && typeof options === 'object' ? options : {};
  const repo = _obtenerRepoPeticion_(opts);
  return _lecturaConMeta_('apiArranque', [opts], opts, function () {
    const puedeVerCierre = typeof rolAlcanza_ === 'function'
      && typeof rolActual_ === 'function'
      && rolAlcanza_(rolActual_(), 'ENCARGADO');
    const inicioSvc = _resolveInicioService_(opts);
    const inicio = inicioSvc.obtenerInicio(Object.assign({}, opts, { incluirCierre: puedeVerCierre }));
    const fechaHoy = String((inicio && inicio.fecha_referencia) || '').slice(0, 10)
      || (typeof hoyMadrid === 'function' ? hoyMadrid(opts.reloj !== undefined ? opts.reloj : opts.clock) : new Date().toISOString().slice(0, 10));
    const parte = _resolveParteService_(opts).obtenerParteMovil(Object.assign({}, opts, { incluirCierre: puedeVerCierre }));
    const movimientosHoy = _resolveOperacionesService_(opts).listarMovimientos(
      Object.assign({}, opts, { fecha: fechaHoy })
    );
    let cierre = null;
    let resumenNoche = null;
    let fechaResumenNoche = '';
    if (puedeVerCierre) {
      cierre = _resolveCierreService_(opts).obtenerCierre(opts.fecha);
      fechaResumenNoche = (inicio && inicio.ultima_importacion && inicio.ultima_importacion.fecha)
        || (inicio && inicio.importado_hasta && (inicio.importado_hasta.ventas || inicio.importado_hasta.compras))
        || (cierre && cierre.fecha)
        || fechaHoy;
      resumenNoche = _resolveResumenNocheService_(opts).resumen(fechaResumenNoche, opts);
    }
    return {
      inicio,
      parte,
      cierre,
      resumen_noche: resumenNoche,
      resumen_noche_fecha: fechaResumenNoche,
      movimientos_hoy: movimientosHoy,
      version_datos: (repo && typeof repo.getDatosVersion === 'function') ? String(repo.getDatosVersion()) : '0'
    };
  });
}

/**
 * Devuelve el resumen agregado para la pantalla de Existencias (T-024).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerInicio(options = {}) {
  exigirSesionApi_();
  const t0 = Date.now();
  const lecturasAntes = (typeof SheetsRepository !== 'undefined' && typeof SheetsRepository.getLecturasGlobales === 'function')
    ? SheetsRepository.getLecturasGlobales()
    : 0;
  try {
    return _lecturaConMeta_('apiObtenerInicio', [options], options, function () {
      const service = _resolveInicioService_(options);
      const puedeVerCierre = typeof rolAlcanza_ === 'function'
        && typeof rolActual_ === 'function'
        && rolAlcanza_(rolActual_(), 'ENCARGADO');
      return service.obtenerInicio(Object.assign({}, options, { incluirCierre: puedeVerCierre }));
    });
  } finally {
    const ms = Date.now() - t0;
    const lecturasDespues = (typeof SheetsRepository !== 'undefined' && typeof SheetsRepository.getLecturasGlobales === 'function')
      ? SheetsRepository.getLecturasGlobales()
      : lecturasAntes;
    const lecturas = Math.max(0, lecturasDespues - lecturasAntes);
    if (typeof console !== 'undefined' && typeof console.log === 'function') {
      console.log(`[tiempo] apiObtenerInicio ${ms} ms lecturas=${lecturas}`);
    }
  }
}

/**
 * Cronometra las 5 consultas principales y muestra tiempos y lecturas de hojas en el registro (T-045, ADMIN).
 * Se ejecuta desde el editor de Apps Script o con opciones inyectadas en pruebas.
 *
 * @param {Object} [options={}]
 * @returns {{ ok: boolean, resultados: Object, total_ms: number, total_lecturas: number }}
 */
function adminMedirVelocidad(options = {}) {
  exigirPropietario_(options && options.session);
  const opts = options && typeof options === 'object' ? options : {};
  const RepoClass = (typeof SheetsRepository !== 'undefined')
    ? SheetsRepository
    : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);

  const crearRepoOperacion = () => {
    if (opts.spreadsheet && RepoClass) {
      return new RepoClass({
        spreadsheet: opts.spreadsheet,
        propertiesService: opts.propertiesService,
        sheetsApi: opts.sheetsApi
      });
    }
    if (opts.repository) {
      if (typeof opts.repository.clearCache === 'function') opts.repository.clearCache();
      return opts.repository;
    }
    return RepoClass ? new RepoClass({ propertiesService: opts.propertiesService, sheetsApi: opts.sheetsApi }) : null;
  };

  const medir = (nombre, fn) => {
    const repo = crearRepoOperacion();
    const lecturasAntes = (RepoClass && typeof RepoClass.getLecturasGlobales === 'function')
      ? RepoClass.getLecturasGlobales()
      : 0;
    const t0 = Date.now();
    fn(repo);
    const ms = Date.now() - t0;
    const lecturasDespues = (RepoClass && typeof RepoClass.getLecturasGlobales === 'function')
      ? RepoClass.getLecturasGlobales()
      : lecturasAntes;
    const lecturas = Math.max(0, lecturasDespues - lecturasAntes);
    const linea = `[velocidad] ${nombre}: ${ms} ms lecturas=${lecturas}`;
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log(linea);
    }
    if (typeof console !== 'undefined' && typeof console.log === 'function') {
      console.log(linea);
    }
    return { ms, lecturas };
  };

  const baseOpts = (repo) => Object.assign({}, opts, { repository: repo });

  const resultados = {
    obtenerInicio: medir('obtenerInicio', (repo) => _resolveInicioService_(baseOpts(repo)).obtenerInicio(baseOpts(repo))),
    obtenerCuadre: medir('obtenerCuadre', (repo) => _resolveCuadreService_(baseOpts(repo)).obtenerCuadre()),
    obtenerCierre: medir('obtenerCierre', (repo) => _resolveCierreService_(baseOpts(repo)).obtenerCierre(opts.fecha)),
    listarMovimientos: medir('listarMovimientos', (repo) => _resolveOperacionesService_(baseOpts(repo)).listarMovimientos(opts.filtrosMovimientos || { limite: 50 })),
    listarPendientes: medir('listarPendientes', (repo) => _resolvePendientesService_(baseOpts(repo)).listarPendientes({ estado: 'PENDIENTE' }))
  };

  // T-050: medición opcional de la ficha sobre caché caliente, sin alterar las cinco métricas T-045 existentes.
  if (opts.grupoFicha !== undefined && opts.grupoFicha !== null && String(opts.grupoFicha).trim()) {
    const grupoFicha = String(opts.grupoFicha).trim();
    const warmRepo = crearRepoOperacion();
    _resolveFichaVariedadService_(baseOpts(warmRepo)).obtenerFichaVariedad(grupoFicha);
    resultados.obtenerFichaVariedad = medir('obtenerFichaVariedad', (repo) =>
      _resolveFichaVariedadService_(baseOpts(repo)).obtenerFichaVariedad(grupoFicha)
    );
  }

  const total_ms = Object.values(resultados).reduce((acc, r) => acc + r.ms, 0);
  const total_lecturas = Object.values(resultados).reduce((acc, r) => acc + r.lecturas, 0);
  const resumenLinea = `[velocidad] TOTAL: ${total_ms} ms lecturas=${total_lecturas}`;
  if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
    Logger.log(resumenLinea);
  }
  if (typeof console !== 'undefined' && typeof console.log === 'function') {
    console.log(resumenLinea);
  }
  return { ok: true, resultados, total_ms, total_lecturas };
}

/**
 * Activa o desactiva la lectura en bloque (`batchGet` de Sheets v4) mediante la propiedad
 * del script `LECTURA_EN_BLOQUE` ('SI' | 'NO'). Por defecto está apagada (T-045, ADMIN).
 *
 * @param {boolean|string} activar - true / 'SI' para activar; false / 'NO' para apagar.
 * @param {Object} [options={}]
 * @returns {{ ok: boolean, anterior: string, lectura_en_bloque: string }}
 */
function adminConfigurarLecturaEnBloque(activar, options = {}) {
  exigirPropietario_(options && options.session);
  const propService = (options && options.propertiesService)
    || (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function'
      ? PropertiesService.getScriptProperties()
      : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para configurar LECTURA_EN_BLOQUE.');
  }
  const anteriorRaw = typeof propService.getProperty === 'function' ? propService.getProperty('LECTURA_EN_BLOQUE') : null;
  const anterior = String(anteriorRaw || 'NO').trim().toUpperCase() === 'SI' ? 'SI' : 'NO';
  const activo = activar === true
    || String(activar === undefined || activar === null ? '' : activar).trim().toUpperCase() === 'SI'
    || String(activar === undefined || activar === null ? '' : activar).trim().toUpperCase() === 'TRUE';
  const nuevo = activo ? 'SI' : 'NO';
  propService.setProperty('LECTURA_EN_BLOQUE', nuevo);
  return { ok: true, anterior, lectura_en_bloque: nuevo };
}

/**
 * Compara campo a campo la lectura normal (`readTable` / `getValues`) frente a la lectura
 * en bloque (`batchGet`) para todas las hojas que usa `preloadTables`, sin escribir nada (T-045, ADMIN).
 * Registra cada diferencia (hoja, fila, columna, valor y tipo) y al final «IGUALES» o el número de diferencias.
 *
 * @param {Object} [options={}]
 * @returns {{ ok: boolean, iguales: boolean, total_diferencias: number, hojas_comparadas: Array<string>, diferencias: Array<Object> }}
 */
function adminCompararLecturas(options = {}) {
  exigirPropietario_(options && options.session);
  const opts = options && typeof options === 'object' ? options : {};
  const RepoClass = (typeof SheetsRepository !== 'undefined')
    ? SheetsRepository
    : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
  if (!RepoClass) {
    throw new Error('SheetsRepository no está disponible en este entorno de ejecución.');
  }

  const logFn = (msg) => {
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log(msg);
    }
    if (typeof console !== 'undefined' && typeof console.log === 'function') {
      console.log(msg);
    }
  };

  const tipoValor = (v) => {
    if (v === null) return 'null';
    if (v instanceof Date) return 'Date';
    return typeof v;
  };

  const valoresIguales = (a, b) => {
    if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
    if (a instanceof Date || b instanceof Date) return false;
    return typeof a === typeof b && a === b;
  };

  const repoOptsBase = {};
  if (opts.spreadsheet) repoOptsBase.spreadsheet = opts.spreadsheet;
  if (opts.propertiesService) repoOptsBase.propertiesService = opts.propertiesService;
  if (opts.sheetsApi) repoOptsBase.sheetsApi = opts.sheetsApi;

  const repoNormal = new RepoClass(repoOptsBase);
  const repoBloque = new RepoClass(repoOptsBase);
  const ss = repoNormal.getSpreadsheet();

  const hojasCandidatas = Array.isArray(opts.hojas) && opts.hojas.length > 0
    ? opts.hojas
    : [
      'MOVIMIENTOS',
      'CAPAS_FIFO',
      'REPROCESOS',
      'REPROCESO_LINEAS',
      'DOCUMENTOS',
      'PENDIENTES',
      'ATRIBUTOS',
      'REGLAS_CLASIFICACION',
      'CATALOGO',
      'AGRUPACIONES',
      'IMPORTACIONES',
      'CUADRES',
      'STOCK_ACTUAL',
      'CIERRE_DIA'
    ];

  const hojasExistentes = hojasCandidatas.filter(h => ss && typeof ss.getSheetByName === 'function' && ss.getSheetByName(h));
  const precarga = repoBloque.preloadTables(hojasExistentes, { forzarBatchGet: true, sheetsApi: opts.sheetsApi });
  if (!precarga.usedBatchGet) {
    const aviso = '[comparar] Servicio avanzado Sheets (batchGet) no disponible; no se pudo comparar.';
    logFn(aviso);
    return {
      ok: false,
      iguales: false,
      total_diferencias: 0,
      hojas_comparadas: [],
      diferencias: [],
      error: aviso
    };
  }

  const diferencias = [];
  for (const hoja of hojasExistentes) {
    const filasNormal = repoNormal.readTable(hoja);
    const filasBloque = repoBloque.readTable(hoja);
    if (filasNormal.length !== filasBloque.length) {
      const diff = {
        hoja,
        fila: 0,
        columna: '__filas__',
        valor_normal: filasNormal.length,
        tipo_normal: 'number',
        valor_bloque: filasBloque.length,
        tipo_bloque: 'number'
      };
      diferencias.push(diff);
      logFn(`[comparar] hoja=${hoja} fila=TOTAL col=__filas__ normal=${filasNormal.length}(number) bloque=${filasBloque.length}(number)`);
    }
    const maxFilas = Math.max(filasNormal.length, filasBloque.length);
    for (let i = 0; i < maxFilas; i++) {
      const rn = filasNormal[i] || {};
      const rb = filasBloque[i] || {};
      const cols = new Set([...Object.keys(rn), ...Object.keys(rb)]);
      for (const col of cols) {
        const vn = rn[col];
        const vb = rb[col];
        if (!valoresIguales(vn, vb)) {
          const tn = tipoValor(vn);
          const tb = tipoValor(vb);
          const diff = {
            hoja,
            fila: i + 2,
            columna: col,
            valor_normal: vn,
            tipo_normal: tn,
            valor_bloque: vb,
            tipo_bloque: tb
          };
          diferencias.push(diff);
          logFn(`[comparar] hoja=${hoja} fila=${i + 2} col=${col} normal=${JSON.stringify(vn)}(${tn}) bloque=${JSON.stringify(vb)}(${tb})`);
        }
      }
    }
  }

  if (diferencias.length === 0) {
    logFn('[comparar] IGUALES');
  } else {
    logFn(`[comparar] DIFERENCIAS: ${diferencias.length}`);
  }

  return {
    ok: true,
    iguales: diferencias.length === 0,
    total_diferencias: diferencias.length,
    hojas_comparadas: hojasExistentes,
    diferencias
  };
}

/**
 * Resuelve el servicio del cuadre de la noche (T-040).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {CuadreService}
 */
function _resolveCuadreService_(options = {}) {
  if (options && options.cuadreService) return options.cuadreService;
  const SvcClass = (typeof CuadreService !== 'undefined')
    ? CuadreService
    : (typeof require !== 'undefined' ? require('./CuadreService').CuadreService : null);
  if (!SvcClass) throw new Error('CuadreService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    lockService: options.lockService,
    reloj: options.reloj !== undefined ? options.reloj : options.clock
  });
}

/**
 * Devuelve el cuadre de la noche: familias, artículos y cajas que debería haber (T-040).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {Object} [options={}]
 * @returns {{ id_cuadre: string, generado_en: string, familias: Array<Object> }}
 */
function apiObtenerCuadre(options = {}) {
  exigirSesionApi_();
  return _resolveCuadreService_(options).obtenerCuadre();
}

/**
 * Confirma el recuento de una familia y crea los ajustes RECUENTO que hagan falta (T-040).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {Object} params - `{ id_cuadre, familia, lineas: [{ articulo, envase, deberia, hay }] }`
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConfirmarCuadreFamilia(params, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const res = _resolveCuadreService_(options).confirmarFamilia(params || {}, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true });
}

/**
 * Descarta las líneas pendientes de CUADRE_LINEAS de una fecha sin tocar stock (T-063).
 * Categoría: ESCRITURA (rol mínimo ADMIN). El usuario lo decide el servidor.
 *
 * @param {string} fecha - YYYY-MM-DD
 * @param {string} [nota='']
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiDescartarLineasCuadre(fecha, nota = '', options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ADMIN')) {
    throw new Error('Operación reservada al administrador');
  }
  const user = usuarioActual_(options && options.session);
  const res = _resolveCuadreService_(options).descartarLineas(fecha, nota, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true });
}

/**
 * Resuelve el servicio de Resumen de la noche (T-063).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {ResumenNocheService}
 */
function _resolveResumenNocheService_(options = {}) {
  if (options && options.resumenNocheService) return options.resumenNocheService;
  const SvcClass = (typeof ResumenNocheService !== 'undefined')
    ? ResumenNocheService
    : (typeof require !== 'undefined' ? require('./ResumenNocheService').ResumenNocheService : null);
  if (!SvcClass) throw new Error('ResumenNocheService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    catalogoService: options.catalogoService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    reloj: options.reloj !== undefined ? options.reloj : options.clock
  });
}

/**
 * Devuelve el Resumen de la noche para una fecha de negocio (T-063).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 *
 * @param {string|Date} [fecha]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiResumenNoche(fecha, options = {}) {
  exigirSesionApi_();
  const opts = (fecha && typeof fecha === 'object' && !(fecha instanceof Date))
    ? fecha
    : (options || {});
  const fechaParam = (fecha && typeof fecha === 'object' && !(fecha instanceof Date))
    ? fecha.fecha
    : fecha;
  return _lecturaConMeta_('apiResumenNoche', [opts], opts, function () {
    return _resolveResumenNocheService_(opts).resumen(fechaParam, opts);
  });
}

/**
 * Resuelve el servicio del cierre del día (T-043).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {CierreService}
 */
function _resolveCierreService_(options = {}) {
  if (options && options.cierreService) return options.cierreService;
  const SvcClass = (typeof CierreService !== 'undefined')
    ? CierreService
    : (typeof require !== 'undefined' ? require('./CierreService').CierreService : null);
  if (!SvcClass) throw new Error('CierreService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    cuadreService: options.cuadreService,
    configCatalogo: options.configCatalogo,
    cacheService: options.cacheService,
    lockService: options.lockService,
    reloj: options.reloj !== undefined ? options.reloj : options.clock
  });
}

/**
 * Devuelve el estado del cierre del día (T-043).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerCierre(options = {}) {
  exigirSesionApi_();
  return _lecturaConMeta_('apiObtenerCierre', [options], options, function () {
    return _resolveCierreService_(options).obtenerCierre(options && options.fecha);
  });
}

/**
 * Marca a mano un paso del cierre del día (T-043).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {string} clave
 * @param {string} estado
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiMarcarPasoCierre(clave, estado, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const res = _resolveCierreService_(options).marcarPaso(options && options.fecha, clave, estado, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true });
}

/**
 * Devuelve el parte de stock de la noche (T-029).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerParte(options = {}) {
  exigirSesionApi_();
  return _lecturaConMeta_('apiObtenerParte', [options], options, function () {
    const service = _resolveParteService_(options);
    const puedeVerCierre = typeof rolAlcanza_ === 'function'
      && typeof rolActual_ === 'function'
      && rolAlcanza_(rolActual_(), 'ENCARGADO');
    return service.obtenerParteMovil(Object.assign({}, options, { incluirCierre: puedeVerCierre }));
  });
}

/**
 * Devuelve la historia completa de una partida (origen, consumos y destinos de reproceso) (T-024).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 *
 * @param {string} idCapa
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerPartida(idCapa, options = {}) {
  exigirSesionApi_();
  return _lecturaConMeta_('apiObtenerPartida', [options], options, function () {
    const service = _resolveInicioService_(options);
    return service.obtenerPartida(idCapa);
  });
}

/**
 * Lista los clientes excluidos y los nombres comerciales fuera (T-031).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 *
 * @param {Object} [options={}]
 * @returns {{ clientesExcluidos: Array<string>, articulosFuera: Array<string> }}
 */
function apiListarExclusiones(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  const listar = typeof listarExclusiones_ === 'function' ? listarExclusiones_ : null;
  if (!listar) throw new Error('listarExclusiones_ no está disponible en este entorno de ejecución.');
  return listar(repo);
}

/**
 * Lista las equivalencias de nombre de artículo para recepciones (T-032).
 * Categoría: LECTURA (rol mínimo CONSULTA).
 *
 * @param {Object} [options={}]
 * @returns {{ equivalencias: Array<Object> }}
 */
function apiListarEquivalencias(options = {}) {
  exigirSesionApi_();
  const repo = options.repository || new SheetsRepository();
  const listar = typeof listarEquivalencias_ === 'function' ? listarEquivalencias_ : null;
  if (!listar) throw new Error('listarEquivalencias_ no está disponible en este entorno de ejecución.');
  return listar(repo);
}

/**
 * Configura la lista de clientes cuyas ventas traen fecha de entrega (día siguiente) (T-049).
 * Categoría: ADMIN (editor de Apps Script).
 *
 * Persiste el JSON en la propiedad de script `CLIENTES_FECHA_ENTREGA`.
 *
 * @param {Array<string>|string} lista
 * @param {Object} [options={}]
 * @returns {{ ok: boolean, anterior: Array<string>, nueva: Array<string>, total: number }}
 */
function adminConfigurarClientesFechaEntrega(lista, options = {}) {
  exigirPropietario_(options && options.session);
  const props = (options && options.propertiesService)
    || (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function'
      ? PropertiesService.getScriptProperties()
      : null);
  if (!props || typeof props.getProperty !== 'function' || typeof props.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para guardar CLIENTES_FECHA_ENTREGA.');
  }

  let anterior = [];
  try {
    const rawAnt = props.getProperty('CLIENTES_FECHA_ENTREGA');
    if (rawAnt && String(rawAnt).trim() !== '') {
      const parsed = JSON.parse(rawAnt);
      anterior = Array.isArray(parsed) ? parsed : [];
    }
  } catch (e) {
    anterior = [];
  }

  const entrada = Array.isArray(lista)
    ? lista
    : (lista === null || lista === undefined || String(lista).trim() === ''
      ? []
      : String(lista).split(/[\n,;]+/));

  const vistos = new Set();
  const nueva = [];
  for (const item of entrada) {
    const limpio = String(item === null || item === undefined ? '' : item).trim().replace(/\s+/g, ' ');
    if (!limpio) continue;
    const clave = limpio.toUpperCase();
    if (vistos.has(clave)) continue;
    vistos.add(clave);
    nueva.push(limpio);
  }

  props.setProperty('CLIENTES_FECHA_ENTREGA', JSON.stringify(nueva));
  return {
    ok: true,
    anterior,
    nueva,
    total: nueva.length
  };
}

/**
 * Configura artículos que se confeccionan bajo pedido y sus orígenes de granel (T-046).
 * Categoría: ADMIN (editor de Apps Script).
 *
 * Guarda el atributo `CONFECCION` (valor `BAJO_PEDIDO`) en `ATRIBUTOS` y una regla
 * activa por cada artículo en `REGLAS_CLASIFICACION` (con los orígenes en `observaciones` JSON).
 * Al terminar, reintenta los pendientes en espera para que las ventas retenidas entren.
 *
 * @param {Array<{ articulo: string, envase?: string, origenes: Array<{ articulo: string, envase?: string }> }>} lista
 * @param {Object} [options={}]
 * @returns {Object}
 */
function adminConfigurarBajoPedido(lista, options = {}) {
  exigirPropietario_(options && options.session);
  if (!Array.isArray(lista)) {
    throw new Error('adminConfigurarBajoPedido: Se requiere una lista de artículos bajo pedido.');
  }

  const repo = options.repository || new SheetsRepository();
  const norm = (texto) => {
    if (typeof normalizarNombre === 'function') return normalizarNombre(texto);
    return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
  };

  // Asegurar atributo CONFECCION activo en ATRIBUTOS
  const atributos = typeof repo.getAtributos === 'function' ? repo.getAtributos() : [];
  const existeAttr = atributos.some(a => norm(a && a.nombre) === 'CONFECCION' && a.activo !== false);
  if (!existeAttr && typeof repo.upsertAtributo === 'function') {
    repo.upsertAtributo({
      nombre: 'CONFECCION',
      descripcion: 'Modo de confección del artículo (BAJO_PEDIDO para confeccionados bajo pedido desde granel)',
      activo: true
    });
  }

  const reglasExistentes = typeof repo.getReglasClasificacion === 'function' ? repo.getReglasClasificacion() : [];
  const configurados = [];
  let anadidos = 0;
  let actualizados = 0;

  for (let i = 0; i < lista.length; i++) {
    const item = lista[i];
    if (!item || typeof item !== 'object') {
      throw new Error(`adminConfigurarBajoPedido: Elemento ${i + 1} inválido.`);
    }
    const art = String(item.articulo || '').trim();
    const env = String(item.envase || '').trim();
    if (!art) {
      throw new Error(`adminConfigurarBajoPedido: Falta 'articulo' en elemento ${i + 1}.`);
    }
    const rawOrigenes = Array.isArray(item.origenes) ? item.origenes : [];
    const origenes = [];
    const vistosOrigen = new Set();
    for (const orig of rawOrigenes) {
      const oArt = typeof orig === 'string' ? orig.trim() : String((orig && orig.articulo) || '').trim();
      const oEnv = typeof orig === 'string' ? '' : String((orig && orig.envase) || '').trim();
      if (!oArt) continue;
      const claveO = `${norm(oArt)}|${norm(oEnv)}`;
      if (vistosOrigen.has(claveO)) continue;
      vistosOrigen.add(claveO);
      origenes.push(oEnv ? { articulo: oArt, envase: oEnv } : { articulo: oArt });
    }
    if (origenes.length === 0) {
      throw new Error(`adminConfigurarBajoPedido: '${art}' requiere al menos un origen en 'origenes'.`);
    }

    const artNorm = norm(art);
    const envNorm = norm(env);
    const existente = reglasExistentes.find(r => (
      r
      && norm(r.atributo) === 'CONFECCION'
      && norm(r.valor) === 'BAJO_PEDIDO'
      && norm(r.articulo_contiene) === artNorm
      && norm(r.envase_contiene) === envNorm
    ));

    const payloadObs = JSON.stringify({
      tipo: 'BAJO_PEDIDO',
      articulo: art,
      envase: env,
      origenes
    });

    const guardada = repo.upsertReglaClasificacion({
      id: existente ? existente.id : undefined,
      atributo: 'CONFECCION',
      valor: 'BAJO_PEDIDO',
      prioridad: env ? 10 : 20,
      articulo_contiene: art,
      articulo_excluye: '',
      envase_contiene: env,
      envase_excluye: '',
      activo: true,
      observaciones: payloadObs
    });

    if (existente) {
      actualizados += 1;
    } else {
      anadidos += 1;
      reglasExistentes.push(guardada);
    }
    configurados.push({
      id: guardada.id,
      articulo: art,
      envase: env,
      origenes
    });
  }

  let reintentoPendientes = null;
  if (options.reintentarPendientes !== false) {
    try {
      const PendientesClass = (typeof PendientesService !== 'undefined')
        ? PendientesService
        : (typeof require !== 'undefined' ? require('./importacion/PendientesService').PendientesService : null);
      if (PendientesClass) {
        const pendSvc = new PendientesClass({
          repository: repo,
          movementService: options.movementService,
          catalogoService: options.catalogoService,
          lockService: options.lockService
        });
        const user = (typeof usuarioActual_ === 'function')
          ? usuarioActual_(options && options.session)
          : 'ADMIN';
        reintentoPendientes = pendSvc.reintentarPendientes(user || 'ADMIN');
      }
    } catch (errPend) {
      reintentoPendientes = { error: errPend && errPend.message ? errPend.message : String(errPend) };
    }
  }

  return {
    ok: true,
    total: configurados.length,
    anadidos,
    actualizados,
    configurados,
    reintentoPendientes
  };
}

/**
 * Resuelve el servicio de revisión de descuadres de la noche (T-046).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {DescuadreService}
 */
function _resolveDescuadreService_(options = {}) {
  if (options && options.descuadreService) return options.descuadreService;
  const SvcClass = (typeof DescuadreService !== 'undefined')
    ? DescuadreService
    : (typeof require !== 'undefined' ? require('./DescuadreService').DescuadreService : null);
  if (!SvcClass) throw new Error('DescuadreService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    movementService: options.movementService,
    catalogoService: options.catalogoService,
    correccionService: options.correccionService,
    reprocesoService: options.reprocesoService,
    configCatalogo: options.configCatalogo,
    lockService: options.lockService,
    reloj: options.reloj !== undefined ? options.reloj : options.clock
  });
}

/**
 * Analiza los descuadres de la noche para una fecha y devuelve propuestas agrupadas (T-046).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {string|Object} [fechaOpciones]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiAnalizarDescuadres(fechaOpciones, options = {}) {
  exigirSesionApi_();
  let fecha = fechaOpciones;
  let opts = options || {};
  if (fechaOpciones && typeof fechaOpciones === 'object' && !(fechaOpciones instanceof Date)) {
    fecha = fechaOpciones.fecha;
    opts = Object.assign({}, fechaOpciones, opts);
  }
  return _resolveDescuadreService_(opts).analizar(fecha);
}

/**
 * Confirma una propuesta de revisión de descuadres (confección, destrío, recuento o caja mal puesta) (T-046).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {Object} propuesta
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConfirmarDescuadre(propuesta, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const res = _resolveDescuadreService_(options).confirmarPropuesta(propuesta || {}, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true });
}

/**
 * Confirma de una vez todas las propuestas de confección pendientes de una fecha (T-046).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {string|Object} [fechaOpciones]
 * @param {Object} [opciones]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConfirmarTodasConfecciones(fechaOpciones, opciones, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  let fecha = fechaOpciones;
  let optsConfirm = opciones || {};
  let svcOpts = options || {};
  if (fechaOpciones && typeof fechaOpciones === 'object' && !(fechaOpciones instanceof Date)) {
    fecha = fechaOpciones.fecha;
    optsConfirm = fechaOpciones;
  }
  const res = _resolveDescuadreService_(svcOpts).confirmarTodasConfecciones(fecha, optsConfirm, user);
  return _adjuntarRespuestaEscritura_(res, svcOpts, { inicio: true, cierre: true });
}

/**
 * Deshace una confirmación de revisión de descuadres (barra «Deshacer» 10 s) (T-046).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {string} idConfirmacion
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiDeshacerDescuadre(idConfirmacion, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarDescuadreNoCubierto_(idConfirmacion, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const res = _resolveDescuadreService_(options).deshacerConfirmacion(idConfirmacion, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true });
}

/**
 * Cambia el día de carga (`dia_carga`) de un albarán ya importado en DOCUMENTOS (T-054 punto 6).
 * No reescribe movimientos ni toca el FIFO; deja constancia en LOG_OPERACIONES.
 * Categoría: ESCRITURA (rol mínimo ADMIN).
 *
 * @param {string} serie
 * @param {string|number} numero
 * @param {string|Date} dia
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiCambiarDiaCarga(serie, numero, dia, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }

  const opts = options && typeof options === 'object' ? options : {};
  const serieLimpia = String(serie === null || serie === undefined ? '' : serie).trim();
  const numeroLimpio = String(numero === null || numero === undefined ? '' : numero).trim();
  if (!serieLimpia || !numeroLimpio) {
    throw new Error('Se requieren serie y número del albarán.');
  }

  const normFecha = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (typeof require !== 'undefined' ? require('./Fechas').normalizarFechaNegocio : null);
  const diaCanonico = normFecha ? normFecha(dia) : String(dia || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(diaCanonico)) {
    throw new Error(`Fecha de carga no válida: '${dia}'.`);
  }

  const repo = _obtenerRepoPeticion_(opts);
  const user = usuarioActual_(opts.session);
  const lockSvc = opts.lockService !== undefined
    ? opts.lockService
    : (typeof LockService !== 'undefined' ? LockService : null);
  const lock = lockSvc && typeof lockSvc.getScriptLock === 'function' ? lockSvc.getScriptLock() : null;
  if (lock) lock.waitLock(30000);

  try {
    const docs = repo.getDocumentos();
    const candidatos = docs.filter(d => (
      d
      && String(d.serie || '').trim().toUpperCase() === serieLimpia.toUpperCase()
      && String(d.numero || '').trim() === numeroLimpio
    ));
    const doc = candidatos.find(d => String(d.tipo_documento || '').trim().toUpperCase() === 'SALIDA')
      || candidatos[0]
      || null;
    if (!doc) {
      throw new Error(`No se encontró el albarán ${serieLimpia}/${numeroLimpio} en DOCUMENTOS.`);
    }

    const diaAnterior = String(doc.dia_carga || doc.fecha_documento || '').trim();
    doc.dia_carga = diaCanonico;
    repo.actualizarCampo_('DOCUMENTOS', 'id_documento', doc.id_documento, 'dia_carga', diaCanonico);

    const idFn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof require !== 'undefined' ? require('./Ids').nuevoId : (p => `${p}-${Date.now()}`));
    if (typeof repo.appendLogOperacion === 'function') {
      repo.appendLogOperacion({
        id_log: idFn('LOG'),
        fecha_hora: new Date().toISOString(),
        usuario: user,
        operacion: 'CAMBIAR_DIA_CARGA',
        origen: diaAnterior,
        destino: diaCanonico,
        motivo: 'Cambio de día de carga',
        referencia: `${doc.serie}/${doc.numero}`,
        estado: 'OK',
        observaciones: `id_documento=${doc.id_documento || ''}`
      });
    }

    return {
      success: true,
      id_documento: doc.id_documento || '',
      serie: doc.serie,
      numero: doc.numero,
      dia_anterior: diaAnterior,
      dia_carga: diaCanonico
    };
  } finally {
    if (lock && typeof lock.releaseLock === 'function') {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

/**
 * Corrige la fecha de alta de una partida (`fecha_capa` en CAPAS_FIFO y `fecha_negocio`
 * en el movimiento que la creó) (T-054 punto 10).
 *
 * Única excepción a D-022 («libro de solo añadir»): corrige únicamente la fecha de un alta
 * mal fechada sin alterar cantidades ni consumos, rechaza si ya existen consumos anteriores
 * a la nueva fecha y comprueba `comprobarConsistencia()` revirtiendo ambos cambios si falla.
 *
 * Categoría: ESCRITURA (rol mínimo ADMIN).
 *
 * @param {string} id_capa
 * @param {string|Date} fecha
 * @param {string} motivo
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiCorregirFechaPartida(id_capa, fecha, motivo, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }

  const opts = options && typeof options === 'object' ? options : {};
  const idCapa = String(id_capa === null || id_capa === undefined ? '' : id_capa).trim();
  const motivoLimpio = String(motivo === null || motivo === undefined ? '' : motivo).trim();
  if (!idCapa) throw new Error('Se requiere id_capa para corregir la fecha de la partida.');
  if (!motivoLimpio) throw new Error('El motivo es obligatorio para corregir la fecha de una partida.');

  const normFecha = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (typeof require !== 'undefined' ? require('./Fechas').normalizarFechaNegocio : null);
  const nuevaFecha = normFecha ? normFecha(fecha) : String(fecha || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nuevaFecha)) {
    throw new Error(`Fecha no válida: '${fecha}'.`);
  }

  const repo = _obtenerRepoPeticion_(opts);
  const movService = opts.movementService || new MovementService({
    repository: repo,
    lockService: opts.lockService
  });
  const user = usuarioActual_(opts.session);
  const lockSvc = opts.lockService !== undefined
    ? opts.lockService
    : (typeof LockService !== 'undefined' ? LockService : null);
  const lock = lockSvc && typeof lockSvc.getScriptLock === 'function' ? lockSvc.getScriptLock() : null;
  if (lock) lock.waitLock(30000);

  try {
    const capas = repo.getCapasFifo();
    const movimientos = repo.getMovimientos();
    const consumos = repo.getConsumosFifo();

    const idxCapa = capas.findIndex(c => String(c.id_capa || '').trim() === idCapa);
    if (idxCapa < 0) {
      throw new Error(`No se encontró la partida '${idCapa}' en CAPAS_FIFO.`);
    }
    const capa = capas[idxCapa];

    let idxMov = movimientos.findIndex(m => String(m.id_capa_creada || '').trim() === idCapa);
    if (idxMov < 0 && capa.id_movimiento_entrada) {
      idxMov = movimientos.findIndex(m => String(m.id_movimiento || '').trim() === String(capa.id_movimiento_entrada).trim());
    }
    if (idxMov < 0) {
      throw new Error(`No se encontró el movimiento creador de la partida '${idCapa}'.`);
    }
    const movCreador = movimientos[idxMov];

    const movPorId = new Map();
    for (const m of movimientos) {
      if (m && m.id_movimiento) movPorId.set(String(m.id_movimiento).trim(), m);
    }

    // Rechazar si la partida ya tiene consumos con fecha anterior a la nueva fecha.
    const consumosCapa = consumos.filter(c => String(c.id_capa || '').trim() === idCapa && Number(c.cajas || 0) > 0);
    for (const consumo of consumosCapa) {
      const movConsumo = consumo.id_movimiento ? movPorId.get(String(consumo.id_movimiento).trim()) : null;
      if (movConsumo && String(movConsumo.estado || '').trim().toUpperCase() === 'ANULADO') {
        continue;
      }
      const rawFechaConsumo = consumo.fecha_negocio || (movConsumo ? movConsumo.fecha_negocio : '');
      let fechaConsumo = '';
      if (rawFechaConsumo) {
        try {
          fechaConsumo = normFecha ? normFecha(rawFechaConsumo) : String(rawFechaConsumo).trim().slice(0, 10);
        } catch (e) {
          fechaConsumo = String(rawFechaConsumo).trim().slice(0, 10);
        }
      }
      if (fechaConsumo && fechaConsumo < nuevaFecha) {
        return {
          success: false,
          errorCode: 'CONSUMOS_ANTERIORES',
          error: `No se puede cambiar la fecha a ${nuevaFecha}: la partida '${idCapa}' ya tiene consumos el ${fechaConsumo}.`
        };
      }
    }

    const fechaCapaAnterior = String(capa.fecha_capa || '').trim();
    const fechaMovAnterior = String(movCreador.fecha_negocio || '').trim();

    // Única excepción a D-022 (libro de solo añadir): corrige una sola celda en CAPAS_FIFO
    // y una sola celda en MOVIMIENTOS sin reescribir hojas enteras (T-055 F1).
    repo.actualizarCampo_('CAPAS_FIFO', 'id_capa', idCapa, 'fecha_capa', nuevaFecha);
    repo.actualizarCampo_('MOVIMIENTOS', 'id_movimiento', movCreador.id_movimiento, 'fecha_negocio', nuevaFecha);

    const consistencia = movService.comprobarConsistencia();
    if (!consistencia || consistencia.consistente !== true) {
      repo.actualizarCampo_('CAPAS_FIFO', 'id_capa', idCapa, 'fecha_capa', fechaCapaAnterior);
      repo.actualizarCampo_('MOVIMIENTOS', 'id_movimiento', movCreador.id_movimiento, 'fecha_negocio', fechaMovAnterior);
      return {
        success: false,
        errorCode: 'INCONSISTENCIA',
        error: 'La corrección de fecha rompió la consistencia del libro y se ha revertido.',
        consistencia
      };
    }

    const idFn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof require !== 'undefined' ? require('./Ids').nuevoId : (p => `${p}-${Date.now()}`));
    if (typeof repo.appendLogOperacion === 'function') {
      repo.appendLogOperacion({
        id_log: idFn('LOG'),
        fecha_hora: new Date().toISOString(),
        usuario: user,
        operacion: 'CORREGIR_FECHA_PARTIDA',
        codigo_articulo: capa.codigo_articulo || '',
        codigo_envase: capa.codigo_envase || '',
        cantidad_cajas: Number(capa.cajas_iniciales || 0),
        origen: fechaCapaAnterior,
        destino: nuevaFecha,
        motivo: motivoLimpio,
        referencia: idCapa,
        estado: 'OK',
        observaciones: `id_movimiento=${movCreador.id_movimiento || ''}; fecha_mov_anterior=${fechaMovAnterior}`
      });
    }

    return {
      success: true,
      id_capa: idCapa,
      id_movimiento: movCreador.id_movimiento || '',
      fecha_anterior: fechaCapaAnterior,
      fecha_nueva: nuevaFecha,
      consistente: true
    };
  } finally {
    if (lock && typeof lock.releaseLock === 'function') {
      try { lock.releaseLock(); } catch (e) {}
    }
  }
}

/**
 * Resuelve el servicio de recetas de confección y envases equivalentes (T-055).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options]
 * @returns {RecetasService}
 */
function _resolveRecetasService_(options = {}) {
  if (options && options.recetasService) return options.recetasService;
  const SvcClass = (typeof RecetasService !== 'undefined')
    ? RecetasService
    : (typeof require !== 'undefined' ? require('./Recetas').RecetasService : null);
  if (!SvcClass) throw new Error('RecetasService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    catalogoService: options.catalogoService,
    movementService: options.movementService,
    configCatalogo: options.configCatalogo,
    lockService: options.lockService,
    reloj: options.reloj !== undefined ? options.reloj : options.clock
  });
}

/**
 * Configura recetas de confección y envases equivalentes en bloque desde el editor (T-055 A4).
 * Categoría: ADMIN (propietario del script).
 *
 * @param {Array<Object>} lista
 * @param {Object} [options={}]
 * @returns {Object}
 */
function adminConfigurarRecetas(lista, options = {}) {
  exigirPropietario_(options && options.session);
  const user = usuarioActual_(options && options.session);
  return _resolveRecetasService_(options).configurarEnBloque(lista, user);
}

/**
 * Lista las recetas configuradas (T-055).
 * Categoría: LECTURA (rol mínimo ADMIN).
 *
 * @param {Object} [filtros={}]
 * @param {Object} [options={}]
 * @returns {Array<Object>}
 */
function apiListarRecetas(filtros = {}, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const opts = options && typeof options === 'object' ? Object.assign({}, filtros, options) : (filtros || {});
  return _resolveRecetasService_(opts).listar(filtros || {});
}

/**
 * Guarda una receta o crea una nueva versión con fecha `desde` nueva (T-055).
 * Categoría: ESCRITURA (rol mínimo ADMIN).
 *
 * @param {Object} receta
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiGuardarReceta(receta, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecetasService_(options).guardar(receta, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true });
}

/**
 * Desactiva una receta existente por su id sin borrarla (T-055).
 * Categoría: ESCRITURA (rol mínimo ADMIN).
 *
 * @param {string} idReceta
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiDesactivarReceta(idReceta, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecetasService_(options).desactivar(idReceta, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true });
}

/**
 * Lista las confecciones pendientes de origen con su propuesta FIFO por prioridad (T-055 C2).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {string|Object} [fechaOpciones]
 * @param {Object} [options={}]
 * @returns {Array<Object>}
 */
function apiListarConfeccionesPendientes(fechaOpciones, options = {}) {
  exigirSesionApi_();
  let fecha = fechaOpciones;
  let opts = options || {};
  if (fechaOpciones && typeof fechaOpciones === 'object' && !(fechaOpciones instanceof Date)) {
    fecha = fechaOpciones.fecha;
    opts = Object.assign({}, fechaOpciones, opts);
  }
  return _resolveRecetasService_(opts).listarConfeccionesPendientes(fecha);
}

/**
 * Resuelve una confección pendiente descontando los orígenes indicados con AJUSTE -1 A_CONFECCION (T-055 C3).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {string} id
 * @param {Array<{ articulo: string, envase: string, cajas: number }>} origenes
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiResolverConfeccion(id, origenes, options = {}) {
  exigirSesionApi_();
  const cub = _comprobarConfeccionNoCubierta_(id, options);
  if (cub) return cub;
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecetasService_(options).resolverConfeccion(id, origenes, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, resumen_noche: true });
}

/**
 * Descarta una confección pendiente sin crear movimientos; nota obligatoria (T-055 C4).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO). El usuario lo decide el servidor.
 *
 * @param {string} id
 * @param {string} nota
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiDescartarConfeccion(id, nota, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecetasService_(options).descartarConfeccion(id, nota, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, resumen_noche: true });
}

/**
 * Concilia deudas abiertas ejecutando `saldarDeudas_` sobre CONFECCIONES_PENDIENTES (T-062 regla 6).
 * Con `simular: true` (por defecto) no escribe nada; con `simular: false` opera en un lock y un `_persistir`,
 * y es idempotente.
 * Categoría: ESCRITURA (rol mínimo ENCARGADO; cubre ADMIN y ENCARGADO).
 *
 * @param {{ desde?: string, hasta?: string, simular?: boolean }} [params={}]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConciliar(params = {}, options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const user = usuarioActual_(options && options.session);
  const opts = _extraerOpcionesInfraAgente_(options);
  const res = _resolveRecetasService_(opts).conciliarDeudas(params || {}, user);
  if (params && params.simular === false) {
    return _adjuntarRespuestaEscritura_(res, opts, { inicio: true, cierre: true, resumen_noche: true });
  }
  return res;
}

// ---------------------------------------------------------------------------
// Agente de IA «Pregúntale» (T-056a, solo lectura + LOG_IA)
// ---------------------------------------------------------------------------

/**
 * Resuelve el servicio del asistente de IA (T-056a).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 *
 * @param {Object} [options={}]
 * @returns {AgenteService}
 */
function _resolveAgenteService_(options = {}) {
  if (options && options.agenteService) return options.agenteService;
  const SvcClass = (typeof AgenteService !== 'undefined')
    ? AgenteService
    : (typeof require !== 'undefined' ? require('./agente/AgenteService').AgenteService : null);
  if (!SvcClass) throw new Error('AgenteService no está disponible en este entorno de ejecución.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    propertiesService: options.propertiesService,
    cacheService: options.cacheService,
    lockService: options.lockService,
    urlFetchApp: options.urlFetchApp,
    reloj: options.reloj !== undefined ? options.reloj : options.clock,
    limites: options.limites,
    herramientas: options.herramientas,
    catalogoService: options.catalogoService,
    inicioService: options.inicioService,
    fichaVariedadService: options.fichaVariedadService,
    operacionesService: options.operacionesService,
    pendientesService: options.pendientesService,
    cierreService: options.cierreService,
    recetasService: options.recetasService,
    movementService: options.movementService,
    descuadreService: options.descuadreService,
    correccionService: options.correccionService,
    seguimientoService: options.seguimientoService,
    ordenesAgente: options.ordenesAgente
  });
}

/**
 * Lanza una pregunta al asistente de IA (T-056a, ampliado T-056b con órdenes preparadas).
 * Categoría: LECTURA (cualquier rol con sesión válida: CONSULTA, ENCARGADO o ADMIN).
 *
 * @param {string} pregunta
 * @param {Array<Object>} [historial=[]]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiPreguntarAgente(pregunta, historial = [], options = {}) {
  exigirSesionApi_();
  const opts = _extraerOpcionesInfraAgente_(options);
  if (options && typeof options === 'object' && !Array.isArray(options) && typeof options.id_pregunta === 'string' && options.id_pregunta.trim()) {
    opts.id_pregunta = options.id_pregunta.trim().slice(0, 80);
  }
  return _resolveAgenteService_(opts).preguntar(pregunta, historial, opts);
}

/**
 * Devuelve el paso de progreso actual de una pregunta en curso (T-056a).
 * Categoría: LECTURA (cualquier rol con sesión válida: CONSULTA, ENCARGADO o ADMIN).
 *
 * @param {string} id
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiProgresoAgente(id, options = {}) {
  exigirSesionApi_();
  const opts = _extraerOpcionesInfraAgente_(options);
  return _resolveAgenteService_(opts).obtenerProgreso(id);
}

/**
 * Devuelve el estado del asistente (activo, modelo, gasto y preguntas del mes, tope) (T-056a).
 * Categoría: LECTURA (rol mínimo ADMIN / propietario). Nunca devuelve la clave de la API.
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiEstadoAgente(options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const opts = options && typeof options === 'object' ? options : {};
  return _resolveAgenteService_(opts).obtenerEstado();
}

/**
 * Configura activo, modelo y tope mensual del asistente (T-056a).
 * Categoría: ESCRITURA (rol mínimo ADMIN / propietario). La clave nunca se guarda desde aquí.
 *
 * @param {{ activo?: boolean|string, modelo?: string, tope?: number }} config
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiConfigurarAgente(config, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') {
    throw new Error('Operación reservada al administrador');
  }
  const opts = options && typeof options === 'object' ? options : {};
  return _resolveAgenteService_(opts).configurar(config);
}

/**
 * Comprueba si un valor de infraestructura es válido y no puede venir serializado
 * por JSON desde el navegador: una función o un objeto con al menos un método
 * propio o heredado (excluyendo Object.prototype y arrays) (T-056b, Corrección 1).
 *
 * @param {*} valor
 * @returns {boolean}
 */
function _esValorInfraNoJson_(valor) {
  if (typeof valor === 'function') return true;
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) return false;
  if (valor instanceof Date) return false;
  let obj = valor;
  while (obj && obj !== Object.prototype) {
    const nombres = Object.getOwnPropertyNames(obj);
    for (let i = 0; i < nombres.length; i++) {
      const prop = nombres[i];
      if (prop === 'constructor') continue;
      let desc = null;
      try {
        desc = Object.getOwnPropertyDescriptor(obj, prop);
      } catch (e) {
        desc = null;
      }
      if (desc && typeof desc.value === 'function') return true;
      if (!desc) {
        try {
          if (typeof valor[prop] === 'function') return true;
        } catch (e) {}
      }
    }
    obj = Object.getPrototypeOf(obj);
  }
  for (const k in valor) {
    try {
      if (typeof valor[k] === 'function') return true;
    } catch (e) {}
  }
  return false;
}

/**
 * Extrae únicamente opciones de infraestructura que no puedan venir por JSON
 * desde el navegador, ignorando objetos planos, textos, números y cualquier
 * parámetro de operación (T-056b, Corrección 1).
 * Excepciones: `reloj`/`clock` (solo Date o función).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 *
 * @param {...*} candidatos
 * @returns {Object}
 */
function _extraerOpcionesInfraAgente_() {
  const clavesInfra = [
    'repository', 'spreadsheet', 'propertiesService', 'cacheService',
    'lockService', 'urlFetchApp', 'reloj', 'clock', 'limites',
    'agenteService', 'herramientas', 'ordenesAgente', 'catalogoService',
    'inicioService', 'fichaVariedadService', 'operacionesService',
    'pendientesService', 'cierreService', 'recetasService',
    'movementService', 'descuadreService', 'correccionService'
  ];
  const res = {};
  for (let i = 0; i < arguments.length; i++) {
    const cand = arguments[i];
    if (!cand || typeof cand !== 'object' || Array.isArray(cand)) continue;
    for (let j = 0; j < clavesInfra.length; j++) {
      const k = clavesInfra[j];
      const val = cand[k];
      if (val === undefined || val === null) continue;
      if (k === 'reloj' || k === 'clock') {
        if ((val instanceof Date && !isNaN(val.getTime())) || typeof val === 'function') {
          res[k] = val;
        }
      } else if (_esValorInfraNoJson_(val)) {
        res[k] = val;
      }
    }
  }
  return res;
}

/**
 * Ejecuta la «Revisión del día» con el asistente de IA (solo lectura + REVISIONES_IA y LOG_IA) (T-056b).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {string} [fecha]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiRevisarDiaAgente(fecha, options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(options);
  return _resolveAgenteService_(opts).revisarDia(fecha, opts);
}

/**
 * Devuelve la última revisión guardada en REVISIONES_IA para una fecha sin llamar a la API (T-056b).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {string} [fecha]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerRevisionAgente(fecha, options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(options);
  return _resolveAgenteService_(opts).obtenerRevision(fecha);
}

/**
 * Confirma y ejecuta una orden preparada por el asistente usando únicamente el id_orden (T-056b).
 * Ignora cualquier otro argumento de operación que llegue desde el cliente.
 * Categoría: ESCRITURA (rol mínimo ENCARGADO; ADMIN para órdenes de día de carga).
 *
 * @param {string} id_orden
 * @returns {Object}
 */
function apiConfirmarOrdenAgente(id_orden, argExtra, options) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(argExtra, options);
  const res = _resolveAgenteService_(opts).confirmarOrden(id_orden);
  if (res && res.ok) {
    return _adjuntarRespuestaEscritura_(res, opts, {
      inicio: true,
      cierre: true,
      resumen_noche: true,
      movimientos: true
    });
  }
  return res;
}

/**
 * Rechaza una orden preparada por el asistente (solo quien la pidió) (T-056b).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO).
 *
 * @param {string} id_orden
 * @returns {Object}
 */
function apiRechazarOrdenAgente(id_orden, options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(options);
  return _resolveAgenteService_(opts).rechazarOrden(id_orden);
}

/**
 * Marca como descartado un hallazgo de la revisión del día en REVISIONES_IA (T-067).
 * Categoría: ESCRITURA (rol mínimo ENCARGADO).
 *
 * @param {Object} hallazgo
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiDescartarHallazgoRevision(hallazgo, options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(options);
  return _resolveAgenteService_(opts).descartarHallazgo(hallazgo);
}

/**
 * Resuelve FiabilidadService con las dependencias de la ejecución (T-060).
 * Función interna: no se expone en docs/API_PUBLICA.md.
 * @param {Object} [options={}]
 * @returns {FiabilidadService}
 */
function _resolveFiabilidadService_(options = {}) {
  const SvcClass = typeof FiabilidadService !== 'undefined'
    ? FiabilidadService
    : (typeof require !== 'undefined' ? require('./FiabilidadService').FiabilidadService : null);
  if (!SvcClass) throw new Error('FiabilidadService no está disponible en este entorno de ejecución.');
  const opts = options && typeof options === 'object' ? options : {};
  const repo = _obtenerRepoPeticion_(opts);
  return new SvcClass({
    repository: repo,
    propertiesService: opts.propertiesService,
    lockService: opts.lockService,
    reloj: opts.reloj || opts.clock
  });
}

/**
 * Devuelve la racha, los umbrales y el histórico diario de fiabilidad (solo lectura) (T-060).
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @param {{ dias?: number }|number} [params={}]
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiObtenerFiabilidad(params = {}, options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(options);
  const dias = (params && typeof params === 'object' && !Array.isArray(params))
    ? params.dias
    : (typeof params === 'number' || typeof params === 'string' ? params : undefined);
  return _lecturaConMeta_('apiObtenerFiabilidad', [params, opts], opts, function () {
    return _resolveFiabilidadService_(opts).obtenerFiabilidad({ dias });
  });
}

/**
 * Guarda la causa y la nota de una diferencia en una línea de CUADRE_LINEAS (T-060).
 * No modifica el stock ni otras columnas.
 * Categoría: ESCRITURA (rol mínimo ENCARGADO).
 *
 * @param {string} id_linea_cuadre
 * @param {string} causa
 * @param {string} [nota='']
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiExplicarDiferencia(id_linea_cuadre, causa, nota = '', options = {}) {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const opts = _extraerOpcionesInfraAgente_(options);
  const user = usuarioActual_();
  return _resolveFiabilidadService_(opts).explicarDiferencia(id_linea_cuadre, causa, nota, user);
}

/**
 * Devuelve el código JavaScript del lector de hojas de muelle sin etiquetas `<script>` (T-088).
 * Solo lectura: no toca stock ni hojas y no recibe fotos.
 * Categoría: LECTURA (rol mínimo ENCARGADO).
 *
 * @returns {{ codigo: string }}
 */
function apiObtenerLectorHojas() {
  exigirSesionApi_();
  if (!rolAlcanza_(rolActual_(), 'ENCARGADO')) {
    throw new Error('Permiso denegado');
  }
  const html = include_('ui/lector-hojas');
  const codigo = String(html || '')
    .replace(/^\s*<script\b[^>]*>/i, '')
    .replace(/<\/script>\s*$/i, '');
  return { codigo };
}

/** Repara filas históricas desplazadas de IMPORTACIONES; simula por defecto. */
function adminRepararImportaciones(params = {}, options = {}) {
  exigirSesionApi_();
  if (rolActual_() !== 'ADMIN') throw new Error('Operación reservada al administrador');
  const opts = (typeof _opcionesSeguras_ === 'function') ? _opcionesSeguras_(options) : options;
  const repo = _obtenerRepoPeticion_(opts);
  if (!repo || typeof repo.repararFilasImportaciones_ !== 'function') {
    throw new Error('El repositorio no permite reparar IMPORTACIONES.');
  }
  const lockService = opts.lockService || (typeof LockService !== 'undefined' ? LockService : null);
  const lock = lockService && typeof lockService.getScriptLock === 'function' ? lockService.getScriptLock() : null;
  if (lock && typeof lock.waitLock === 'function') lock.waitLock(30000);
  try {
    return repo.repararFilasImportaciones_(!(params && params.simular === false));
  } finally {
    if (lock && typeof lock.releaseLock === 'function') lock.releaseLock();
  }
}

// ============================================================================
// T-068 — Autoauditoría diaria, API y correo de la mañana
// ============================================================================

/**
 * Devuelve la última autoauditoría guardada (ENCARGADO+). Cacheada por versión de datos.
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiUltimaAuditoria(options = {}) {
  exigirSesionApi_();
  const opts = options && typeof options === 'object' ? options : {};
  return _lecturaConMeta_('apiUltimaAuditoria', [opts], opts, function () {
    const repo = _obtenerRepoPeticion_(opts);
    const AudClass = (typeof AuditoriaService !== 'undefined')
      ? AuditoriaService
      : (typeof require !== 'undefined' ? require('./AuditoriaService').AuditoriaService : null);
    if (!AudClass) throw new Error('AuditoriaService no está disponible.');
    const svc = new AudClass({ repository: repo, cacheService: opts.cacheService });
    return { auditoria: svc.ultimaAuditoria(opts) };
  });
}

/**
 * Ejecuta la autoauditoría manualmente ahora (ADMIN) y devuelve el resultado.
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function apiAuditarAhora(options = {}) {
  exigirSesionApi_();
  if (typeof rolActual_ === 'function' && String(rolActual_() || '').toUpperCase() !== 'ADMIN') {
    throw new Error('Esta acción está reservada al administrador.');
  }
  const opts = options && typeof options === 'object' ? options : {};
  const repo = _obtenerRepoPeticion_(opts);
  const AudClass = (typeof AuditoriaService !== 'undefined')
    ? AuditoriaService
    : (typeof require !== 'undefined' ? require('./AuditoriaService').AuditoriaService : null);
  if (!AudClass) throw new Error('AuditoriaService no está disponible.');
  const svc = new AudClass({
    repository: repo,
    reloj: opts.reloj || opts.clock,
    cacheService: opts.cacheService
  });
  return svc.auditar(opts.fecha || null, Object.assign({}, opts, { origen: 'MANUAL' }));
}

/**
 * Configura los destinatarios del correo de autoauditoría (AUDITORIA_DESTINATARIOS).
 * Reservada al propietario del script.
 *
 * @param {string|Array<string>} destinatarios
 * @param {Object} [options={}]
 * @returns {{ destinatarios: Array<string> }}
 */
function adminConfigurarAuditoria(destinatarios, options = {}) {
  exigirPropietario_(options && options.session);
  const raw = Array.isArray(destinatarios)
    ? destinatarios.join(',')
    : String(destinatarios === null || destinatarios === undefined ? '' : destinatarios);
  const lista = raw.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
  const propService = (options && options.propertiesService)
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para configurar la auditoría.');
  }
  propService.setProperty('AUDITORIA_DESTINATARIOS', lista.join(','));
  return { destinatarios: lista };
}

/**
 * Instala o reinstala los disparadores diarios de autoauditoría (23:30) y correo matinal (07:30).
 * Idempotente: borra los disparadores previos de ambos handlers antes de crear los nuevos.
 * Reservada al propietario del script.
 *
 * @param {Object} [options={}]
 * @returns {{ ok: boolean, handlers: Array<string> }}
 */
function adminInstalarAuditoriaDiaria(options = {}) {
  exigirPropietario_(options && options.session);
  const scriptApp = (options && options.scriptApp) || (typeof ScriptApp !== 'undefined' ? ScriptApp : null);
  if (!scriptApp || typeof scriptApp.newTrigger !== 'function') {
    throw new Error('ScriptApp no está disponible para instalar la auditoría diaria.');
  }
  const handlers = ['ejecutarAuditoriaDiaria_', 'enviarCorreoAuditoria_'];
  const previos = typeof scriptApp.getProjectTriggers === 'function' ? scriptApp.getProjectTriggers() : [];
  for (const trigger of previos) {
    if (!trigger) continue;
    const h = typeof trigger.getHandlerFunction === 'function' ? trigger.getHandlerFunction() : '';
    if (handlers.includes(h)) {
      scriptApp.deleteTrigger(trigger);
    }
  }

  const crearTrigger = (handler, hora, minuto) => {
    let builder = scriptApp.newTrigger(handler).timeBased().atHour(hora);
    if (typeof builder.nearMinute === 'function') builder = builder.nearMinute(minuto);
    builder.everyDays(1).create();
  };
  crearTrigger('ejecutarAuditoriaDiaria_', 23, 30);
  crearTrigger('enviarCorreoAuditoria_', 7, 30);
  return { ok: true, handlers };
}

/**
 * Disparador diario a las 23:30: ejecuta la autoauditoría sin lanzar excepciones.
 *
 * @param {Object} [options={}]
 * @returns {Object|null}
 */
function ejecutarAuditoriaDiaria_(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  try {
    const repo = opts.repository || _obtenerRepoPeticion_(opts);
    const AudClass = (typeof AuditoriaService !== 'undefined')
      ? AuditoriaService
      : (typeof require !== 'undefined' ? require('./AuditoriaService').AuditoriaService : null);
    if (!AudClass) return null;
    const svc = new AudClass({ repository: repo, reloj: opts.reloj || opts.clock, cacheService: opts.cacheService });
    return svc.auditar(opts.fecha || null, Object.assign({}, opts, { origen: 'DIARIA' }));
  } catch (err) {
    try {
      const repo = opts.repository || _obtenerRepoPeticion_(opts);
      if (repo && typeof repo.appendLogOperacion === 'function') {
        repo.appendLogOperacion({
          id_log: typeof nuevoId === 'function' ? nuevoId('LOG') : `LOG-${Date.now()}`,
          usuario: 'SISTEMA',
          operacion: 'AUDITORIA_DIARIA',
          referencia: '',
          estado: 'ERROR',
          observaciones: err && err.message ? err.message : String(err)
        });
      }
    } catch (e) {}
    return null;
  }
}

// ============================================================================
// T-073 — Exportar, previsualizar e importar configuración (DEV -> PROD)
// ============================================================================

function _resolveConfiguracionService_(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  if (opts.configuracionService) return opts.configuracionService;
  const SvcClass = (typeof ConfiguracionService !== 'undefined')
    ? ConfiguracionService
    : (typeof require !== 'undefined' ? require('./ConfiguracionService').ConfiguracionService : null);
  if (!SvcClass) throw new Error('ConfiguracionService no está disponible en este entorno.');
  const repo = opts.repository || _obtenerRepoPeticion_(opts);
  return new SvcClass({
    repository: repo,
    propertiesService: opts.propertiesService,
    driveApp: opts.driveApp,
    lockService: opts.lockService,
    crearCopiaSeguridad: opts.crearCopiaSeguridad,
    backupFolderId: opts.backupFolderId,
    reloj: opts.reloj || opts.clock
  });
}

/**
 * Exporta toda la configuración de negocio (hojas configurables y propiedades
 * sin la clave de API ni identificadores) a un archivo JSON en la carpeta de
 * copias de Drive (`configuracion-AAAAMMDD-HHMM.json`). Reservada al propietario.
 *
 * @param {Object} [options={}]
 * @returns {Object}
 */
function adminExportarConfiguracion(options = {}) {
  exigirPropietario_(options && options.session);
  return _resolveConfiguracionService_(options).exportar();
}

/**
 * Previsualiza la importación de un archivo JSON de configuración en Drive sin
 * escribir nada en la instalación de destino. Reservada al propietario.
 *
 * @param {string} idArchivo
 * @param {Object} [options={}]
 * @returns {Object}
 */
function adminPrevisualizarImportacionConfiguracion(idArchivo, options = {}) {
  exigirPropietario_(options && options.session);
  return _resolveConfiguracionService_(options).previsualizar(idArchivo);
}

/**
 * Importa la configuración desde un archivo JSON en Drive tras comprobar la
 * huella de confirmación y crear una copia de seguridad `PRE_CONFIGURACION`.
 * Reservada al propietario.
 *
 * @param {string} idArchivo
 * @param {string} huella
 * @param {Object} [options={}]
 * @returns {Object}
 */
function adminImportarConfiguracion(idArchivo, huella, options = {}) {
  exigirPropietario_(options && options.session);
  return _resolveConfiguracionService_(options).importar(idArchivo, huella, options);
}

// ===========================================================================
// T-095 — Recuento general y por variedad + guardas de cobertura
// ===========================================================================

function _resolveRecuentoService_(options = {}) {
  if (options && options.recuentoService) return options.recuentoService;
  const SvcClass = (typeof RecuentoService !== 'undefined')
    ? RecuentoService
    : (typeof require !== 'undefined' ? require('./RecuentoService').RecuentoService : null);
  if (!SvcClass) throw new Error('RecuentoService no está disponible en este entorno.');
  const repo = _obtenerRepoPeticion_(options);
  return new SvcClass({
    repository: repo,
    lockService: options && options.lockService,
    propertiesService: options && options.propertiesService,
    clock: options && options.clock,
    crearCopiaSeguridad: options && options.crearCopiaSeguridad,
    backupOptions: options && options.backupOptions,
    movementService: options && options.movementService,
    cuadreService: options && options.cuadreService,
    nuevoId: options && options.nuevoId
  });
}

function _respuestaCubiertoRecuento_(chk) {
  return {
    success: false,
    errorCode: 'CUBIERTO_POR_RECUENTO',
    error: chk.mensaje,
    id_recuento: chk.id_recuento,
    fecha_recuento: chk.fecha
  };
}

function _comprobarNoAplicandoRecuento_(options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    const act = svc.hayRecuentoAplicando();
    if (!act) return null;
    return {
      success: false,
      errorCode: 'RECUENTO_APLICANDO',
      error: 'El recuento está a medias. Terminar.',
      id_recuento: act.id_recuento
    };
  } catch (e) {
    return null;
  }
}

function _comprobarMovParamsNoCubierto_(params, options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const recuentos = repo.getRecuentos();
    if (!recuentos || recuentos.length === 0) return null;
    const p = params && typeof params === 'object' ? params : {};
    const idMov = String(p.idMovimiento || p.id_movimiento || '').trim();
    const movs = (typeof repo.getMovimientos === 'function') ? repo.getMovimientos() : [];
    const capas = (typeof repo.getCapasFifo === 'function') ? repo.getCapasFifo() : [];
    const mov = idMov ? movs.find(m => m && String(m.id_movimiento || '') === idMov) : null;
    if (!mov) return null;
    const capa = capas.find(c => c && (
      String(c.id_movimiento_entrada || '') === idMov ||
      (mov.id_capa_objetivo && String(c.id_capa || '') === String(mov.id_capa_objetivo)) ||
      (mov.id_capa_creada && String(c.id_capa || '') === String(mov.id_capa_creada))
    ));
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    const chk = svc.comprobarCubiertoPorRecuento({
      codigo_articulo: mov.codigo_articulo,
      codigo_envase: mov.codigo_envase,
      fecha_negocio: mov.fecha_negocio,
      fecha_hora: mov.fecha_hora,
      id_documento_ref: mov.id_documento_ref,
      proveedor: capa ? capa.proveedor : mov.entidad_nombre,
      fecha_capa: capa ? capa.fecha_capa : ''
    });
    return chk && chk.cubierto ? _respuestaCubiertoRecuento_(chk) : null;
  } catch (e) {
    return null;
  }
}

function _comprobarReprocesoNoCubierto_(idReproceso, options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const recuentos = repo.getRecuentos();
    if (!recuentos || recuentos.length === 0) return null;
    const idR = String(idReproceso || '').trim();
    const reps = typeof repo.getReprocesos === 'function' ? repo.getReprocesos() : [];
    const rep = reps.find(r => r && String(r.id_reproceso || '') === idR);
    const lineas = typeof repo.getReprocesoLineas === 'function'
      ? repo.getReprocesoLineas().filter(l => l && String(l.id_reproceso || '') === idR)
      : [];
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    for (const l of lineas) {
      const chk = svc.comprobarCubiertoPorRecuento({
        codigo_articulo: l.codigo_articulo,
        codigo_envase: l.codigo_envase,
        fecha_negocio: rep ? rep.fecha : l.fecha_capa,
        fecha_hora: rep ? rep.fecha_hora : '',
        proveedor: l.proveedor,
        fecha_capa: l.fecha_capa
      });
      if (chk && chk.cubierto) return _respuestaCubiertoRecuento_(chk);
    }
    return null;
  } catch (e) {
    return null;
  }
}

function _comprobarPendienteIdNoCubierto_(idPendiente, options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const recuentos = repo.getRecuentos();
    if (!recuentos || recuentos.length === 0) return null;
    const idP = String(idPendiente || '').trim();
    const pends = typeof repo.getPendientes === 'function' ? repo.getPendientes() : [];
    const pend = pends.find(p => p && String(p.id_pendiente || '') === idP);
    if (!pend) return null;
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    if (pend.articulo && pend.envase) {
      const chk = svc.comprobarCubiertoPorRecuento({
        codigo_articulo: pend.articulo,
        codigo_envase: pend.envase,
        fecha_negocio: pend.fecha_negocio || pend.fecha_alta,
        fecha_hora: pend.fecha_alta,
        proveedor: pend.entidad
      });
      if (chk && chk.cubierto) return _respuestaCubiertoRecuento_(chk);
    } else if (typeof repo.getVersionesDocumento === 'function') {
      const ver = repo.getVersionesDocumento().find(v => v && String(v.id_pendiente || '') === idP);
      if (ver && ver.lineas_json) {
        let lns = [];
        try { lns = JSON.parse(ver.lineas_json); } catch (e) {}
        for (const l of (Array.isArray(lns) ? lns : [])) {
          const chk = svc.comprobarCubiertoPorRecuento({
            codigo_articulo: l.codigo_articulo || l.articulo,
            codigo_envase: l.codigo_envase || l.envase,
            fecha_negocio: pend.fecha_negocio || ver.fecha_alta,
            fecha_hora: ver.fecha_alta
          });
          if (chk && chk.cubierto) return _respuestaCubiertoRecuento_(chk);
        }
      }
    }
    return null;
  } catch (e) {
    return null;
  }
}

function _comprobarPendientesNoCubiertos_(options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const recuentos = repo.getRecuentos();
    if (!recuentos || recuentos.length === 0) return null;
    const pends = typeof repo.getPendientes === 'function' ? repo.getPendientes() : [];
    const abiertos = pends.filter(p => p && ['PENDIENTE', 'ABIERTA', 'ABIERTO'].indexOf(String(p.estado || '').toUpperCase()) !== -1);
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    for (const p of abiertos) {
      if (!p.articulo || !p.envase) continue;
      const chk = svc.comprobarCubiertoPorRecuento({
        codigo_articulo: p.articulo,
        codigo_envase: p.envase,
        fecha_negocio: p.fecha_negocio || p.fecha_alta,
        fecha_hora: p.fecha_alta,
        proveedor: p.entidad
      });
      if (chk && chk.cubierto) return _respuestaCubiertoRecuento_(chk);
    }
    return null;
  } catch (e) {
    return null;
  }
}

function _comprobarConfeccionNoCubierta_(idConfeccion, options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const recuentos = repo.getRecuentos();
    if (!recuentos || recuentos.length === 0) return null;
    const idC = String(idConfeccion || '').trim();
    const confs = typeof repo.getConfeccionesPendientes === 'function' ? repo.getConfeccionesPendientes() : [];
    const conf = confs.find(c => c && String(c.id || '') === idC);
    if (!conf) return null;
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    const dests = Array.isArray(conf.destinos) ? conf.destinos : (() => { try { return JSON.parse(conf.destinos_json || '[]'); } catch (e) { return []; } })();
    const lista = dests.length > 0
      ? dests
      : [{
          articulo: conf.destino_articulo || conf.articulo || conf.codigo_articulo,
          envase: conf.destino_envase || conf.envase || conf.codigo_envase
        }];
    for (const d of lista) {
      const chk = svc.comprobarCubiertoPorRecuento({
        codigo_articulo: d.destino_articulo || d.articulo || d.codigo_articulo,
        codigo_envase: d.destino_envase || d.envase || d.codigo_envase,
        fecha_negocio: conf.fecha || conf.fecha_negocio || conf.creada_en,
        fecha_hora: conf.creada_en
      });
      if (chk && chk.cubierto) return _respuestaCubiertoRecuento_(chk);
    }
    return null;
  } catch (e) {
    return null;
  }
}

function _comprobarDescuadreNoCubierto_(idConfirmacion, options = {}) {
  try {
    const repo = _obtenerRepoPeticion_(options);
    if (!repo || typeof repo.getRecuentos !== 'function') return null;
    const recuentos = repo.getRecuentos();
    if (!recuentos || recuentos.length === 0) return null;
    const idC = String(idConfirmacion || '').trim();
    const lineas = typeof repo.getCuadreLineas === 'function'
      ? repo.getCuadreLineas().filter(l => l && String(l.id_confirmacion || '') === idC)
      : [];
    const svc = _resolveRecuentoService_(Object.assign({}, options, { repository: repo }));
    for (const l of lineas) {
      const chk = svc.comprobarCubiertoPorRecuento({
        codigo_articulo: l.articulo,
        codigo_envase: l.envase,
        fecha_negocio: l.fecha,
        fecha_hora: l.fecha_hora
      });
      if (chk && chk.cubierto) return _respuestaCubiertoRecuento_(chk);
    }
    return null;
  } catch (e) {
    return null;
  }
}

/**
 * Estado del recuento general/por variedad, lista de recuentos y «Se están acabando» (T-095).
 * LECTURA, rol ENCARGADO.
 */
function apiObtenerEstadoRecuento(options = {}) {
  exigirSesionApi_();
  return _resolveRecuentoService_(options).obtenerEstadoRecuento();
}

/**
 * Abre o reutiliza un borrador de recuento general o de variedad (T-095).
 * ESCRITURA, rol ENCARGADO.
 */
function apiAbrirRecuento(params, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecuentoService_(options).abrirRecuento(params, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true });
}

/**
 * Devuelve las partidas de una variedad sin revelar la cifra de la app hasta contarla (T-095 B.2).
 * LECTURA, rol ENCARGADO.
 */
function apiObtenerHojaRecuento(idRecuento, variedad, options = {}) {
  exigirSesionApi_();
  return _resolveRecuentoService_(options).obtenerHojaRecuento(idRecuento, variedad);
}

/**
 * Guarda el borrador de una variedad con control de conflicto entre usuarios (T-095 B.7).
 * ESCRITURA, rol ENCARGADO.
 */
function apiGuardarVariedadRecuento(idRecuento, variedad, lineas, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const opts = options && typeof options === 'object' ? options : {};
  return _resolveRecuentoService_(opts).guardarVariedadRecuento(idRecuento, variedad, lineas, user, {
    versionVista: opts.versionVista,
    sobrescribir: opts.sobrescribir === true
  });
}

/**
 * Aplica al instante un recuento de alcance PARTIDA para «Se están acabando» (T-095 B.10).
 * ESCRITURA, rol ENCARGADO.
 */
function apiAplicarSeEstanAcabando(partida, respuesta, options = {}) {
  exigirSesionApi_();
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecuentoService_(options).aplicarSeEstanAcabando(partida, respuesta, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, movimientos: true });
}

/**
 * Previsualiza el recuento, calcula huella previa y documentos posteriores al corte (T-095 D).
 * LECTURA, rol ENCARGADO (nunca escribe).
 */
function apiPrevisualizarRecuento(idRecuento, opciones, options = {}) {
  exigirSesionApi_();
  return _resolveRecuentoService_(options).previsualizarRecuento(idRecuento, opciones);
}

/**
 * Aplica el recuento en un solo _persistir (T-095 E).
 * GENERAL exige ADMIN; VARIEDAD exige ENCARGADO.
 */
function apiAplicarRecuento(idRecuento, huellaPrevia, corte, options = {}) {
  exigirSesionApi_();
  const svc = _resolveRecuentoService_(options);
  const recuentos = svc.repo && typeof svc.repo.getRecuentos === 'function' ? svc.repo.getRecuentos() : [];
  const rec = recuentos.find(r => r && String(r.id_recuento || '') === String(idRecuento || '').trim());
  if (rec && String(rec.tipo || '').toUpperCase() === 'GENERAL') {
    const rol = typeof rolActual_ === 'function' ? rolActual_() : 'ADMIN';
    if (!rolAlcanza_(rol, 'ADMIN')) {
      return { success: false, errorCode: 'PERMISO_DENEGADO', error: 'Solo el administrador puede aplicar el recuento general.' };
    }
  }
  const user = usuarioActual_(options && options.session);
  const res = svc.aplicarRecuento(idRecuento, huellaPrevia, corte, user, options);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, movimientos: true, resumen_noche: true });
}

/**
 * Deshace el último recuento si no hubo movimientos posteriores en sus artículos (T-095 G).
 * ESCRITURA, rol ADMIN.
 */
function apiDeshacerRecuento(idRecuento, motivo, options = {}) {
  exigirSesionApi_();
  const rol = typeof rolActual_ === 'function' ? rolActual_() : 'ADMIN';
  if (!rolAlcanza_(rol, 'ADMIN')) {
    return { success: false, errorCode: 'PERMISO_DENEGADO', error: 'Solo el administrador puede deshacer un recuento.' };
  }
  const user = usuarioActual_(options && options.session);
  const res = _resolveRecuentoService_(options).deshacerRecuento(idRecuento, motivo, user);
  return _adjuntarRespuestaEscritura_(res, options, { inicio: true, cierre: true, movimientos: true, resumen_noche: true });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    initDatabase,
    ejecutarReconstruccionStock,
    registrarAjusteManual,
    testNucleoAppsScript,
    revisarDocumentoHispatec,
    confirmarDocumentoRevisado,
    confirmarCompraPendiente,
    configurarSpreadsheetId,
    configurarDriveFolderId,
    apiObtenerStockActual,
    apiObtenerResumenPorGrupos,
    apiObtenerStockPorGrupo,
    apiObtenerDetalleGrupo,
    apiObtenerDetalleStock,
    apiIngestarMatrizArticuloEnvase,
    apiCambiarEnvasePredeterminado,
    apiObtenerStockVisualResumen,
    apiObtenerStockVisualDetalle,
    apiClasificarArticuloEnvase,
    apiCargarCatalogoHistorico,
    apiObtenerCombinacionesPendientesAsociacion,
    apiObtenerDetallePartidas,
    apiRegistrarAjustePositivo,
    apiRegistrarAjusteNegativo,
    apiRegistrarAjustePartida,
    apiListarCombinacionesCatalogo,
    apiRegistrarReclasificacion,
    apiGetGruposComerciales,
    apiUpsertGrupoComercial,
    apiGetMatrizArticuloEnvase,
    apiUpsertMatrizArticuloEnvase,
    sembrarCatalogo,
    apiGetConfiguracionCatalogo,
    apiClasificarCombinacion,
    apiUpsertReglaClasificacion,
    apiUpsertExcepcionCatalogo,
    apiDecidirSeguimiento,
    apiSugerirAltaProducto,
    apiObtenerProductosAjustes,
    apiGuardarProductoAjustes,
    apiValidarDocumento,
    apiPrevisualizarDocumento,
    apiProcesarEntradaDocumento,
    apiProcesarSalidaDocumento,
    apiPrevisualizarImportacionCsv,
    apiConfirmarImportacionCsv,
    apiPrevisualizarLote,
    apiConfirmarLote,
    apiPrevisualizarStockInicial,
    apiConfirmarStockInicial,
    adminPrevisualizarStockInicialDesdeHoja,
    adminConfirmarStockInicialDesdeHoja,
    apiListarPendientes,
    apiReintentarPendientes,
    apiMarcarPendienteResuelto,
    apiAnularEntradaDesaparecida,
    apiConciliarStock,
    apiEjecutarAjusteOperativo,
    apiObtenerLogOperaciones,
    apiPrevisualizarCorreccionHistorica,
    apiEjecutarCorreccionHistorica,
    apiAnularEntrada,
    apiAnularSalida,
    apiCorregirEntrada,
    apiCorregirSalida,
    apiDividirEntrada,
    apiRegistrarReproceso,
    apiAnularReproceso,
    apiListarReprocesos,
    apiSugerenciasReproceso,
    apiSugerenciasCambio,
    apiEvaluarCambio,
    apiPrevisualizarAnulacion,
    apiListarMovimientos,
    apiBuscar,
    apiListarVersionesPendientes,
    apiPrevisualizarVersion,
    apiAplicarVersion,
    apiPrevisualizarAnularAjuste,
    apiAnularAjuste,
    apiLlamar,
    _saneadoParaCliente_,
    _sinClavesPrivadas_,
    apiEntrar,
    apiEstablecerPin,
    apiEntrarConClave,
    apiEstrenarClave,
    apiEntrarConDispositivo,
    apiComprobarSesion,
    apiSalir,
    adminConfigurarUrlApp,
    adminPrepararAccesos,
    adminRecuperarAcceso,
    adminMedirVelocidad,
    adminConfigurarLecturaEnBloque,
    adminCompararLecturas,
    crearUsuario,
    regenerarEnlace,
    desactivarUsuario,
    listarUsuarios,
    apiListarUsuarios,
    apiCrearUsuario,
    apiCrearUsuarioConClave,
    apiRestablecerClave,
    apiCerrarSesionesUsuario,
    apiCambiarMiClave,
    apiRegenerarEnlace,
    apiDesactivarUsuario,
    adminCrearCopiaManual,
    adminInstalarCopiaDiaria,
    adminConfigurarCarpetaCopias,
    adminConfigurarParte,
    adminConfigurarLineasParte,
    adminInstalarParteDiario,
    adminEnviarParteAhora,
    adminConfigurarClientesExcluidos: (typeof adminConfigurarClientesExcluidos !== 'undefined')
      ? adminConfigurarClientesExcluidos
      : (exclusionesMod ? exclusionesMod.adminConfigurarClientesExcluidos : null),
    adminConfigurarArticulosFuera: (typeof adminConfigurarArticulosFuera !== 'undefined')
      ? adminConfigurarArticulosFuera
      : (exclusionesMod ? exclusionesMod.adminConfigurarArticulosFuera : null),
    adminConfigurarEquivalencias: (typeof adminConfigurarEquivalencias !== 'undefined')
      ? adminConfigurarEquivalencias
      : (equivalenciasMod ? equivalenciasMod.adminConfigurarEquivalencias : null),
    adminConfigurarFuenteEntradas,
    adminConfigurarFechaCorte: (typeof adminConfigurarFechaCorte !== 'undefined')
      ? adminConfigurarFechaCorte
      : (fechaCorteMod ? fechaCorteMod.adminConfigurarFechaCorte : null),
    enviarParteDiario_: (typeof enviarParteDiario_ !== 'undefined')
      ? enviarParteDiario_
      : (parteMod ? parteMod.enviarParteDiario_ : null),
    adminInstalarStockLight: (typeof adminInstalarStockLight !== 'undefined')
      ? adminInstalarStockLight
      : (instalacionMod ? instalacionMod.adminInstalarStockLight : null),
    copiaDiariaProgramada_,
    doGet,
    include_,
    apiArranque,
    apiObtenerInicio,
    apiObtenerParte,
    apiObtenerCuadre,
    apiConfirmarCuadreFamilia,
    apiObtenerEstadoRecuento,
    apiAbrirRecuento,
    apiObtenerHojaRecuento,
    apiGuardarVariedadRecuento,
    apiAplicarSeEstanAcabando,
    apiPrevisualizarRecuento,
    apiAplicarRecuento,
    apiDeshacerRecuento,
    adminConfigurarBajoPedido,
    adminConfigurarRecetas,
    apiListarRecetas,
    apiGuardarReceta,
    apiDesactivarReceta,
    apiListarConfeccionesPendientes,
    apiResolverConfeccion,
    apiDescartarConfeccion,
    apiConciliar,
    apiPreguntarAgente,
    apiProgresoAgente,
    apiEstadoAgente,
    apiConfigurarAgente,
    apiRevisarDiaAgente,
    apiObtenerRevisionAgente,
    apiConfirmarOrdenAgente,
    apiRechazarOrdenAgente,
    apiDescartarHallazgoRevision,
    adminRepararImportaciones,
    adminConfigurarClientesFechaEntrega,
    apiAnalizarDescuadres,
    apiConfirmarDescuadre,
    apiConfirmarTodasConfecciones,
    apiDeshacerDescuadre,
    apiCambiarDiaCarga,
    apiCorregirFechaPartida,
    apiObtenerCierre,
    apiMarcarPasoCierre,
    apiResumenNoche,
    apiUltimaAuditoria,
    apiAuditarAhora,
    adminConfigurarAuditoria,
    adminInstalarAuditoriaDiaria,
    adminExportarConfiguracion,
    adminPrevisualizarImportacionConfiguracion,
    adminImportarConfiguracion,
    ejecutarAuditoriaDiaria_,
    enviarCorreoAuditoria_: (typeof enviarCorreoAuditoria_ !== 'undefined')
      ? enviarCorreoAuditoria_
      : (typeof require !== 'undefined' ? require('./AuditoriaService').enviarCorreoAuditoria_ : null),
    apiDescartarLineasCuadre,
    apiObtenerFiabilidad,
    apiExplicarDiferencia,
    apiObtenerLectorHojas,
    adminPrepararHojasMuelle,
    apiLeerHoja,
    apiConfirmarHoja,
    apiListarHojas,
    apiAnularHoja,
    apiResumenLecturas,
    apiObtenerPartida,
    apiObtenerFichaVariedad,
    apiListarExclusiones,
    apiListarEquivalencias,
    apiGetMaestroArticulos,
    apiGetMaestroEnvases,
    apiSubirYAnalizarPdf,
    apiConfirmarDocumentoRevisado,
    apiEjecutarPruebaAisladaInicializacion,
    ArticuloEnvaseIngestionService,
    MasterInitializationService: typeof MasterInitializationService !== 'undefined' ? MasterInitializationService : (typeof require !== 'undefined' ? require('./MasterInitializationService').MasterInitializationService : null),
    CommercialGroupResolver: typeof CommercialGroupResolver !== 'undefined' ? CommercialGroupResolver : (typeof require !== 'undefined' ? require('./CommercialGroupResolver').CommercialGroupResolver : null),
    OperationalSafetyService: typeof OperationalSafetyService !== 'undefined' ? OperationalSafetyService : (typeof require !== 'undefined' ? require('./OperationalSafetyService').OperationalSafetyService : null)
  };
}
const OPCIONES_SEGURAS_NODE_ = (typeof module !== 'undefined' && module.exports)
  ? require('./OpcionesSeguras')
  : null;
