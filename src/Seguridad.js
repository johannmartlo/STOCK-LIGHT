/**
 * STOCK-LIGHT — Seguridad.js
 *
 * Superficie del servidor (T-023) y acceso por enlace personal + PIN (T-020, D-032).
 *
 * Apps Script expone con google.script.run TODA función global cuyo nombre no
 * termine en "_". Las funciones de administración del editor se protegen
 * comprobando que quien ejecuta es el propietario del script.
 *
 * Las funciones api* de LECTURA o ESCRITURA se protegen con exigirSesionApi_():
 * solo funcionan dentro del contexto que fija apiLlamar(). El contexto se
 * establece después de validar la sesión y el rol, y se limpia en un finally.
 *
 * La lógica de credenciales y sesiones es pura y recibe por inyección el
 * repositorio, el reloj, la fuente de aleatoriedad y el almacenamiento de
 * sesiones, para poder probarla en Node sin Google Apps Script.
 */

// Importaciones condicionales para Node.js / Testing.
if (typeof require !== 'undefined') {
  try {
    const idsMod = require('./Ids');
    global.nuevoId = global.nuevoId || idsMod.nuevoId;
  } catch (e) {}
  try {
    const claveMod = require('./ClaveSegura');
    global.CLAVE_PBKDF2_ITERACIONES_ = global.CLAVE_PBKDF2_ITERACIONES_ || claveMod.CLAVE_PBKDF2_ITERACIONES_;
    global.CLAVE_SECRETO_PROP_ = global.CLAVE_SECRETO_PROP_ || claveMod.CLAVE_SECRETO_PROP_;
    global.normalizarUsuario_ = global.normalizarUsuario_ || claveMod.normalizarUsuario_;
    global.esUsuarioValido_ = global.esUsuarioValido_ || claveMod.esUsuarioValido_;
    global.generarUsuarioDesdeNombre_ = global.generarUsuarioDesdeNombre_ || claveMod.generarUsuarioDesdeNombre_;
    global.validarContrasena_ = global.validarContrasena_ || claveMod.validarContrasena_;
    global.generarClaveProvisional_ = global.generarClaveProvisional_ || claveMod.generarClaveProvisional_;
    global.derivarClaveHash_ = global.derivarClaveHash_ || claveMod.derivarClaveHash_;
    global.verificarClaveHash_ = global.verificarClaveHash_ || claveMod.verificarClaveHash_;
    global.calcularHashSimulado_ = global.calcularHashSimulado_ || claveMod.calcularHashSimulado_;
  } catch (e) {}
}

/** Roles de la aplicación, de menor a mayor privilegio (D-032). */
const ROLES_USUARIO = {
  CONSULTA: 1,
  ENCARGADO: 2,
  ADMIN: 3
};

/**
 * Permisos de las funciones que pueden llamarse a través de apiLlamar.
 * El valor es el rol mínimo. Esta tabla es la única autoridad de permisos:
 * un nombre que no aparezca aquí se rechaza aunque exista como función global.
 */
const PERMISOS_API = {
  // LECTURA — CONSULTA
  apiObtenerStockActual: 'CONSULTA',
  apiObtenerResumenPorGrupos: 'CONSULTA',
  apiObtenerStockPorGrupo: 'CONSULTA',
  apiObtenerDetalleGrupo: 'CONSULTA',
  apiObtenerDetalleStock: 'CONSULTA',
  apiObtenerStockVisualResumen: 'CONSULTA',
  apiObtenerStockVisualDetalle: 'CONSULTA',
  apiClasificarArticuloEnvase: 'CONSULTA',
  apiObtenerCombinacionesPendientesAsociacion: 'CONSULTA',
  apiObtenerDetallePartidas: 'CONSULTA',
  apiGetConfiguracionCatalogo: 'CONSULTA',
  apiClasificarCombinacion: 'CONSULTA',
  apiValidarDocumento: 'CONSULTA',
  apiPrevisualizarDocumento: 'CONSULTA',
  apiObtenerLogOperaciones: 'CONSULTA',
  apiPrevisualizarCorreccionHistorica: 'CONSULTA',
  apiGetMaestroArticulos: 'CONSULTA',
  apiGetMaestroEnvases: 'CONSULTA',
  apiSubirYAnalizarPdf: 'CONSULTA',
  apiPrevisualizarImportacionCsv: 'CONSULTA',
  apiPrevisualizarLote: 'ENCARGADO',
  revisarDocumentoHispatec: 'CONSULTA',
  apiGetGruposComerciales: 'CONSULTA',
  apiGetMatrizArticuloEnvase: 'CONSULTA',
  apiListarReprocesos: 'CONSULTA',
  apiSugerenciasReproceso: 'CONSULTA',
  apiListarPendientes: 'CONSULTA',
  apiSugerenciasCambio: 'CONSULTA',
  apiEvaluarCambio: 'CONSULTA',
  apiPrevisualizarAnulacion: 'CONSULTA',
  apiListarMovimientos: 'CONSULTA',
  apiBuscar: 'CONSULTA',
  apiArranque: 'CONSULTA',
  apiObtenerInicio: 'CONSULTA',
  apiObtenerParte: 'CONSULTA',
  apiObtenerCuadre: 'ENCARGADO',
  apiObtenerEstadoRecuento: 'ENCARGADO',
  apiObtenerHojaRecuento: 'ENCARGADO',
  apiPrevisualizarRecuento: 'ENCARGADO',
  apiObtenerCierre: 'ENCARGADO',
  apiResumenNoche: 'CONSULTA',
  apiObtenerFiabilidad: 'ENCARGADO',
  apiObtenerLectorHojas: 'ENCARGADO',
  apiLeerHoja: 'ENCARGADO',
  apiConfirmarHoja: 'ENCARGADO',
  apiListarHojas: 'ENCARGADO',
  apiAnularHoja: 'ENCARGADO',
  apiResumenLecturas: 'ENCARGADO',
  apiUltimaAuditoria: 'ENCARGADO',
  apiAuditarAhora: 'ADMIN',
  apiAnalizarDescuadres: 'ENCARGADO',
  apiListarConfeccionesPendientes: 'ENCARGADO',
  apiSugerirAltaProducto: 'ENCARGADO',
  apiObtenerPartida: 'CONSULTA',
  apiObtenerFichaVariedad: 'CONSULTA',
  apiListarVersionesPendientes: 'CONSULTA',
  apiPrevisualizarVersion: 'ENCARGADO',
  apiPrevisualizarAnularAjuste: 'ENCARGADO',
  apiListarExclusiones: 'CONSULTA',
  apiListarEquivalencias: 'CONSULTA',
  apiListarCombinacionesCatalogo: 'CONSULTA',
  apiPreguntarAgente: 'CONSULTA',
  apiProgresoAgente: 'CONSULTA',
  adminRepararImportaciones: 'ADMIN',

  // LECTURA de usuarios — ADMIN
  apiListarUsuarios: 'ADMIN',
  apiEstadoAgente: 'ADMIN',

  // ESCRITURA — ENCARGADO
  confirmarDocumentoRevisado: 'ENCARGADO',
  confirmarCompraPendiente: 'ENCARGADO',
  apiRegistrarAjustePositivo: 'ENCARGADO',
  apiRegistrarAjusteNegativo: 'ENCARGADO',
  apiRegistrarAjustePartida: 'ENCARGADO',
  apiRegistrarReclasificacion: 'ENCARGADO',
  apiProcesarEntradaDocumento: 'ENCARGADO',
  apiProcesarSalidaDocumento: 'ENCARGADO',
  apiEjecutarAjusteOperativo: 'ENCARGADO',
  apiEjecutarCorreccionHistorica: 'ENCARGADO',
  apiAnularEntrada: 'ENCARGADO',
  apiAnularSalida: 'ENCARGADO',
  apiCorregirEntrada: 'ENCARGADO',
  apiCorregirSalida: 'ENCARGADO',
  apiDividirEntrada: 'ENCARGADO',
  apiRegistrarReproceso: 'ENCARGADO',
  apiAnularReproceso: 'ENCARGADO',
  apiConfirmarDocumentoRevisado: 'ENCARGADO',
  apiConfirmarImportacionCsv: 'ENCARGADO',
  apiConfirmarLote: 'ENCARGADO',
  apiReintentarPendientes: 'ENCARGADO',
  apiMarcarPendienteResuelto: 'ENCARGADO',
  apiAnularEntradaDesaparecida: 'ENCARGADO',
  apiAplicarVersion: 'ENCARGADO',
  apiAnularAjuste: 'ENCARGADO',
  apiConfirmarCuadreFamilia: 'ENCARGADO',
  apiAbrirRecuento: 'ENCARGADO',
  apiGuardarVariedadRecuento: 'ENCARGADO',
  apiAplicarSeEstanAcabando: 'ENCARGADO',
  apiAplicarRecuento: 'ENCARGADO',
  apiDeshacerRecuento: 'ADMIN',
  apiConfirmarDescuadre: 'ENCARGADO',
  apiConfirmarTodasConfecciones: 'ENCARGADO',
  apiDeshacerDescuadre: 'ENCARGADO',
  apiResolverConfeccion: 'ENCARGADO',
  apiDescartarConfeccion: 'ENCARGADO',
  apiConciliar: 'ENCARGADO',
  apiMarcarPasoCierre: 'ENCARGADO',
  apiDecidirSeguimiento: 'ENCARGADO',
  apiUpsertGrupoComercial: 'ENCARGADO',
  apiUpsertMatrizArticuloEnvase: 'ENCARGADO',
  apiRevisarDiaAgente: 'ENCARGADO',
  apiObtenerRevisionAgente: 'ENCARGADO',
  apiConfirmarOrdenAgente: 'ENCARGADO',
  apiRechazarOrdenAgente: 'ENCARGADO',
  apiDescartarHallazgoRevision: 'ENCARGADO',
  apiExplicarDiferencia: 'ENCARGADO',

  // ESCRITURA de configuración y usuarios — ADMIN
  apiUpsertReglaClasificacion: 'ADMIN',
  apiUpsertExcepcionCatalogo: 'ADMIN',
  apiPrevisualizarStockInicial: 'ADMIN',
  apiConfirmarStockInicial: 'ADMIN',
  apiCrearUsuario: 'ADMIN',
  apiCrearUsuarioConClave: 'ADMIN',
  apiRestablecerClave: 'ADMIN',
  apiCerrarSesionesUsuario: 'ADMIN',
  apiRegenerarEnlace: 'ADMIN',
  apiDesactivarUsuario: 'ADMIN',
  apiCambiarMiClave: 'CONSULTA',
  apiCambiarDiaCarga: 'ADMIN',
  apiCorregirFechaPartida: 'ADMIN',
  apiDescartarLineasCuadre: 'ADMIN',
  apiListarRecetas: 'ADMIN',
  apiGuardarReceta: 'ADMIN',
  apiDesactivarReceta: 'ADMIN',
  apiObtenerProductosAjustes: 'ADMIN',
  apiGuardarProductoAjustes: 'ADMIN',
  apiConfigurarAgente: 'ADMIN',

  // ENTRADA — cualquier sesión válida
  apiComprobarSesion: 'CONSULTA',
  apiSalir: 'CONSULTA'
};

// ---------------------------------------------------------------------------
// Contexto de usuario de la ejecución
// ---------------------------------------------------------------------------

let _contextoUsuarioActual_ = null;

/**
 * Exige que la ejecución tenga un contexto de usuario fijado por apiLlamar().
 * Lanza exactamente 'Acceso no autorizado' cuando no lo hay, es decir, cuando
 * se ha llamado directamente desde el navegador sin pasar por el despachador.
 */
function exigirSesionApi_() {
  if (!_contextoUsuarioActual_ || !_contextoUsuarioActual_.rol) {
    throw new Error('Acceso no autorizado');
  }
}

/**
 * Ejecuta una función dentro de un contexto de usuario (INTERNA).
 * La usa apiLlamar después de validar la sesión y el rol.
 *
 * @param {string|null} usuario - Nombre del usuario; null para usar el email de Session.
 * @param {string} rol - CONSULTA | ENCARGADO | ADMIN
 * @param {Function} fn - Función que se ejecuta dentro del contexto.
 * @returns {*} Resultado de fn.
 */
function ejecutarConContexto_(usuario, rol, fn, idUsuario = null) {
  const anterior = _contextoUsuarioActual_;
  _contextoUsuarioActual_ = {
    id_usuario: idUsuario === null || idUsuario === undefined || idUsuario === '' ? null : String(idUsuario),
    nombre: usuario === null || usuario === undefined ? null : String(usuario),
    rol: String(rol || 'ADMIN').toUpperCase()
  };
  try {
    return fn();
  } finally {
    _contextoUsuarioActual_ = anterior;
  }
}

/**
 * Fija un contexto de usuario para pruebas automatizadas (INTERNA).
 * No se expone al navegador porque termina en "_".
 *
 * @param {string|null} usuario - Nombre del usuario, o null para usar el email de Session.
 * @param {string} rol - CONSULTA | ENCARGADO | ADMIN
 * @param {Function} fn - Función que se ejecuta dentro del contexto.
 * @param {string|null} [idUsuario]
 * @returns {*} Resultado de fn.
 */
function conContextoDePrueba_(usuario, rol, fn, idUsuario = null) {
  return ejecutarConContexto_(usuario, rol, fn, idUsuario);
}

/**
 * Devuelve el id_usuario del contexto actual (T-087), o '' si no hay.
 *
 * @returns {string}
 */
function idUsuarioActual_() {
  return _contextoUsuarioActual_ && _contextoUsuarioActual_.id_usuario
    ? String(_contextoUsuarioActual_.id_usuario)
    : '';
}

/**
 * Comprueba si un valor es una función o un objeto no serializable con al menos
 * un método propio o heredado (excluyendo Object.prototype, Array y Date).
 *
 * @param {*} value
 * @returns {boolean}
 */
function _esDependenciaConMetodo_(value) {
  if (typeof value === 'function') return true;
  if (!value || typeof value !== 'object' || Array.isArray(value) || value instanceof Date) return false;
  let obj = value;
  while (obj && obj !== Object.prototype) {
    const nombres = Object.getOwnPropertyNames(obj);
    for (let i = 0; i < nombres.length; i++) {
      const name = nombres[i];
      if (name === 'constructor') continue;
      const desc = Object.getOwnPropertyDescriptor(obj, name);
      if (desc && typeof desc.value === 'function') return true;
    }
    obj = Object.getPrototypeOf(obj);
  }
  return false;
}

/**
 * Filtro único para las funciones de entrada (T-087, sección D).
 * Solo deja pasar funciones u objetos con métodos (dependencias inyectables
 * por pruebas que google.script.run no puede enviar). Descarta todo número,
 * texto, booleano, array u objeto plano.
 *
 * @param {*} options
 * @returns {Object}
 */
function _opcionesEntrada_(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return {};
  const filtradas = {};
  const claves = Object.keys(options);
  for (let i = 0; i < claves.length; i++) {
    const k = claves[i];
    const v = options[k];
    if (_esDependenciaConMetodo_(v)) {
      filtradas[k] = v;
    }
  }
  return filtradas;
}

/**
 * Indica si un rol alcanza el mínimo exigido.
 *
 * @param {string} rolUsuario
 * @param {string} rolMinimo
 * @returns {boolean}
 */
function rolAlcanza_(rolUsuario, rolMinimo) {
  const claveUsuario = String(rolUsuario || '').trim().toUpperCase();
  const claveMinimo = String(rolMinimo || '').trim().toUpperCase();
  if (!Object.prototype.hasOwnProperty.call(ROLES_USUARIO, claveUsuario)) return false;
  if (!Object.prototype.hasOwnProperty.call(ROLES_USUARIO, claveMinimo)) return false;
  return ROLES_USUARIO[claveUsuario] >= ROLES_USUARIO[claveMinimo];
}

/**
 * Lee el email de un usuario de Session de forma defensiva.
 * Devuelve '' si Session, el método o el email no están disponibles.
 *
 * @param {Object|null} session
 * @param {string} metodo - 'getActiveUser' | 'getEffectiveUser'
 * @returns {string}
 */
function _emailSesion_(session, metodo) {
  try {
    if (!session || typeof session[metodo] !== 'function') return '';
    const usuario = session[metodo]();
    if (!usuario || typeof usuario.getEmail !== 'function') return '';
    return String(usuario.getEmail() || '').trim();
  } catch (e) {
    return '';
  }
}

/**
 * Exige que quien ejecuta sea el propietario del script.
 * Lanza exactamente 'Operación reservada al administrador' en cualquier otro caso.
 *
 * @param {Object} [session] - Session inyectable (por defecto, Session global)
 */
function exigirPropietario_(session) {
  const ses = session || (typeof Session !== 'undefined' ? Session : null);
  const activo = _emailSesion_(ses, 'getActiveUser');
  const efectivo = _emailSesion_(ses, 'getEffectiveUser');
  if (!activo || !efectivo || activo.toLowerCase() !== efectivo.toLowerCase()) {
    throw new Error('Operación reservada al administrador');
  }
}

/**
 * Devuelve el nombre del usuario del contexto (T-020), el email del usuario
 * activo de Session o 'SIN_IDENTIFICAR'. El servidor usa SIEMPRE este valor
 * para la auditoría; nunca el que envía el navegador.
 *
 * @param {Object} [session] - Session inyectable (por defecto, Session global)
 * @returns {string}
 */
function usuarioActual_(session) {
  if (_contextoUsuarioActual_ && _contextoUsuarioActual_.nombre) {
    return String(_contextoUsuarioActual_.nombre);
  }
  const ses = session || (typeof Session !== 'undefined' ? Session : null);
  return _emailSesion_(ses, 'getActiveUser') || 'SIN_IDENTIFICAR';
}

/**
 * Devuelve el rol del contexto actual, o '' si no hay contexto de sesión.
 * Función interna: la usa apiObtenerInicio para decidir si incluye el resumen del cierre.
 *
 * @returns {string}
 */
function rolActual_() {
  return _contextoUsuarioActual_ && _contextoUsuarioActual_.rol
    ? String(_contextoUsuarioActual_.rol).trim().toUpperCase()
    : '';
}

// ---------------------------------------------------------------------------
// Criptografía, aleatoriedad y entorno
// ---------------------------------------------------------------------------

/**
 * Calcula SHA-256 de un texto y devuelve el hash en hexadecimal minúsculas.
 *
 * @param {string} texto
 * @returns {string}
 */
function _sha256Hex_(texto) {
  const valor = String(texto === null || texto === undefined ? '' : texto);

  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.computeDigest === 'function') {
    const charset = (Utilities.Charset && Utilities.Charset.UTF_8) ? Utilities.Charset.UTF_8 : 'UTF-8';
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, valor, charset);
    return bytes.map(function (b) {
      const normalizado = b < 0 ? b + 256 : b;
      return normalizado.toString(16).padStart(2, '0');
    }).join('');
  }

  if (typeof require !== 'undefined') {
    return require('crypto').createHash('sha256').update(valor, 'utf8').digest('hex');
  }

  throw new Error('No hay un generador SHA-256 disponible en este entorno.');
}

/**
 * Comparación de hashes en tiempo constante.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function _hashesIguales_(a, b) {
  const uno = String(a || '');
  const dos = String(b || '');
  if (uno.length !== dos.length) return false;
  let diferencia = 0;
  for (let i = 0; i < uno.length; i++) {
    diferencia |= uno.charCodeAt(i) ^ dos.charCodeAt(i);
  }
  return diferencia === 0;
}

/**
 * Genera un UUID con el generador disponible (Utilities, crypto o Node).
 *
 * @returns {string}
 */
function _uuidSeguro_() {
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.getUuid === 'function') {
    return String(Utilities.getUuid());
  }
  if (typeof crypto !== 'undefined' && crypto && typeof crypto.randomUUID === 'function') {
    return String(crypto.randomUUID());
  }
  if (typeof require !== 'undefined') {
    return String(require('crypto').randomUUID());
  }
  throw new Error('No se encontró un generador de UUID válido.');
}

/**
 * Genera un valor aleatorio hexadecimal a partir de UUIDs.
 *
 * @param {Function} generador - Función que devuelve un UUID.
 * @param {number} [vueltas=2]
 * @returns {string}
 */
function _aleatorioHex_(generador, vueltas) {
  const total = Math.max(1, Number(vueltas) || 1);
  let salida = '';
  for (let i = 0; i < total; i++) {
    salida += String(generador()).replace(/-/g, '');
  }
  return salida.toLowerCase();
}

/**
 * Reloj por defecto.
 *
 * @returns {Date}
 */
function _relojPredeterminado_() {
  return new Date();
}

/**
 * Resuelve el repositorio por defecto (SheetsRepository).
 *
 * @returns {Object}
 */
function _repositorioPredeterminado_() {
  if (typeof SheetsRepository !== 'undefined' && typeof SheetsRepository === 'function') {
    return new SheetsRepository();
  }
  if (typeof require !== 'undefined') {
    const modulo = require('./Repository');
    return new modulo.SheetsRepository();
  }
  throw new Error('SheetsRepository no está disponible en este entorno.');
}

/**
 * Resuelve el almacenamiento de sesiones por defecto (CacheService).
 *
 * @returns {Object|null}
 */
function _cachePredeterminado_() {
  try {
    if (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function') {
      return CacheService.getScriptCache();
    }
  } catch (e) {}
  return null;
}

/**
 * Resuelve el bloqueo por defecto (LockService).
 *
 * @returns {Object|null}
 */
function _lockPredeterminado_() {
  try {
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      return LockService.getScriptLock();
    }
  } catch (e) {}
  return null;
}

/**
 * Resuelve ScriptProperties (inyectado o global).
 *
 * @param {Object|null} [propertiesService]
 * @returns {Object|null}
 */
function _obtenerPropertiesScript_(propertiesService) {
  if (propertiesService && typeof propertiesService.getProperty === 'function') {
    return propertiesService;
  }
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      return PropertiesService.getScriptProperties();
    }
  } catch (e) {}
  return null;
}

/**
 * Valida la URL de implementación de la web app (T-042).
 * Debe tener el formato https://script.google.com/macros/s/<id>/exec (nunca /dev ni otro dominio).
 *
 * @param {string} url
 * @returns {string}
 */
function _validarUrlApp_(url) {
  const limpia = String(url === null || url === undefined ? '' : url).trim();
  if (!/^https:\/\/script\.google\.com\/macros\/s\/[^/\s?#]+\/exec$/.test(limpia)) {
    throw new Error('La URL de la aplicación debe tener el formato https://script.google.com/macros/s/.../exec (no /dev).');
  }
  return limpia;
}

/**
 * Lee la propiedad del script URL_APP (T-042). Devuelve '' si está vacía.
 *
 * @param {Object|null} [propertiesService]
 * @returns {string}
 */
function _leerUrlApp_(propertiesService) {
  const props = _obtenerPropertiesScript_(propertiesService);
  if (!props || typeof props.getProperty !== 'function') return '';
  try {
    return String(props.getProperty('URL_APP') || '').trim();
  } catch (e) {
    return '';
  }
}

/**
 * Valida y guarda URL_APP en ScriptProperties (T-042).
 *
 * @param {string} url
 * @param {Object|null} [propertiesService]
 * @returns {{ anterior: string, nueva: string, url: string }}
 */
function _guardarUrlApp_(url, propertiesService) {
  const nueva = _validarUrlApp_(url);
  const props = _obtenerPropertiesScript_(propertiesService);
  if (!props || typeof props.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para guardar URL_APP.');
  }
  const anterior = _leerUrlApp_(props);
  props.setProperty('URL_APP', nueva);
  return { anterior, nueva, url: nueva };
}

/**
 * Obtiene la URL de la implementación: primero la propiedad del script URL_APP (T-042),
 * y solo si está vacía, la de ScriptApp.
 *
 * @param {Object|null} [propertiesService]
 * @returns {string}
 */
function _urlImplementacionPredeterminada_(propertiesService) {
  const configurada = _leerUrlApp_(propertiesService);
  if (configurada) return configurada;
  try {
    if (typeof ScriptApp !== 'undefined' && ScriptApp && typeof ScriptApp.getService === 'function') {
      const servicio = ScriptApp.getService();
      if (servicio && typeof servicio.getUrl === 'function') {
        return String(servicio.getUrl() || '');
      }
    }
  } catch (e) {}
  return '';
}

// ---------------------------------------------------------------------------
// Servicio de acceso
// ---------------------------------------------------------------------------

/**
 * Servicio de credenciales, sesiones y usuarios (D-032).
 *
 * Dependencias inyectables:
 * - repository: SheetsRepository (o compatible).
 * - cache: CacheService.getScriptCache() (get/put/remove).
 * - clock: función que devuelve Date.
 * - random: función que devuelve un UUID.
 * - lock: LockService.getScriptLock() (waitLock/releaseLock).
 * - urlImplementacion: string o función que devuelve la URL base.
 */
class ServicioAcceso {
  constructor(options = {}) {
    this.repository = options.repository || options.repositorio || _repositorioPredeterminado_();
    const almacenamiento = options.cache !== undefined
      ? options.cache
      : (options.cacheService !== undefined ? options.cacheService : options.almacenamiento);
    this.cache = almacenamiento !== undefined ? almacenamiento : _cachePredeterminado_();
    this.clock = options.clock || options.reloj || _relojPredeterminado_;
    this.random = options.random || options.aleatoriedad || _uuidSeguro_;
    const bloqueo = options.lock !== undefined ? options.lock : options.lockService;
    this.lock = bloqueo !== undefined ? bloqueo : _lockPredeterminado_();
    const propsOpt = options.propertiesService !== undefined ? options.propertiesService : options.propiedades;
    this.propertiesService = propsOpt !== undefined ? propsOpt : null;
    this.urlImplementacion = options.urlImplementacion !== undefined
      ? options.urlImplementacion
      : () => _urlImplementacionPredeterminada_(this.propertiesService);
    this.prefijoCache = options.prefijoCache || 'SL_SESION_';
    const ttl = options.sessionTtlSeconds !== undefined ? options.sessionTtlSeconds : options.duracionSesionSegundos;
    this.sessionTtlSeconds = Number(ttl) > 0 ? Number(ttl) : 6 * 60 * 60;
    const valTtl = options.validationCacheTtlSeconds !== undefined ? options.validationCacheTtlSeconds : options.duracionCacheValidacionSegundos;
    this.validationCacheTtlSeconds = Number(valTtl) > 0 ? Math.min(60, Number(valTtl)) : 60;
    this.intentosMaximos = Number(options.intentosMaximos) > 0 ? Number(options.intentosMaximos) : 5;
    this.bloqueoMinutos = Number(options.bloqueoMinutos) > 0 ? Number(options.bloqueoMinutos) : 15;
    this._sesionesVersionLocal = 1;
    this._fallosLocal = new Map();
    this._secretoAppLocal = '';
    this.onHashCalculado = typeof options.onHashCalculado === 'function' ? options.onHashCalculado : null;
  }

  // --- utilidades internas ---

  _ahora_() {
    const valor = this.clock();
    const fecha = valor instanceof Date ? valor : new Date(valor);
    if (isNaN(fecha.getTime())) {
      throw new Error('Reloj inválido en ServicioAcceso.');
    }
    return fecha;
  }

  _nuevoToken_() {
    return _aleatorioHex_(this.random, 2);
  }

  _nuevoSalt_() {
    return _aleatorioHex_(this.random, 1);
  }

  _nuevaSesionId_() {
    return _aleatorioHex_(this.random, 2);
  }

  _urlBase_() {
    const valor = typeof this.urlImplementacion === 'function'
      ? this.urlImplementacion()
      : this.urlImplementacion;
    return String(valor || '').trim();
  }

  _construirEnlace_(token, baseParam) {
    const base = baseParam !== undefined ? String(baseParam || '').trim() : this._urlBase_();
    if (!base) {
      throw new Error('No se pudo obtener la URL de la implementación. Publica la web app antes de crear usuarios.');
    }
    const separador = base.indexOf('?') >= 0 ? '&' : '?';
    return base + separador + 'k=' + encodeURIComponent(token);
  }

  _conBloqueo_(fn) {
    const lock = this.lock;
    if (!lock) return fn();

    let adquirido = false;
    try {
      if (typeof lock.waitLock === 'function') {
        const resLock = lock.waitLock(30000);
        if (resLock === false) throw new Error('No se pudo obtener el bloqueo de usuarios.');
        adquirido = true;
      } else if (typeof lock.tryLock === 'function') {
        adquirido = lock.tryLock(30000);
        if (!adquirido) throw new Error('No se pudo obtener el bloqueo de usuarios.');
      } else {
        adquirido = true;
      }
      return fn();
    } finally {
      if (adquirido && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  _leerUsuarios_() {
    if (!this.repository || typeof this.repository.getUsuarios !== 'function') {
      return [];
    }
    return this.repository.getUsuarios() || [];
  }

  _guardarUsuarios_(usuarios) {
    const lista = Array.isArray(usuarios) ? usuarios : [];
    const guardar = () => {
      if (this.repository && typeof this.repository.saveUsuarios === 'function') {
        return this.repository.saveUsuarios(lista);
      }
      if (this.repository && typeof this.repository.replaceTable === 'function') {
        return this.repository.replaceTable('USUARIOS', lista);
      }
      throw new Error('El repositorio no permite escribir la hoja USUARIOS.');
    };

    let res;
    try {
      res = guardar();
    } catch (err) {
      if (this.repository && typeof this.repository.provisionDatabase === 'function') {
        this.repository.provisionDatabase();
        res = guardar();
      } else {
        throw err;
      }
    }
    this._subirSesionesVersion_();
    return res;
  }

  _leerPropertiesSeguridad_() {
    if (this.propertiesService) return this.propertiesService;
    if (this.repository && typeof this.repository._getPropertiesService_ === 'function') {
      const p = this.repository._getPropertiesService_();
      if (p) return p;
    }
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      try { return PropertiesService.getScriptProperties(); } catch (e) {}
    }
    return null;
  }

  _leerSesionesVersion_() {
    let maxVer = Number(this._sesionesVersionLocal || 1);
    const props = this._leerPropertiesSeguridad_();
    if (props && typeof props.getProperty === 'function') {
      try {
        const vp = Number(props.getProperty('SESIONES_VERSION'));
        if (Number.isFinite(vp) && vp > maxVer) maxVer = vp;
      } catch (e) {}
    }
    if (this.cache && typeof this.cache.get === 'function') {
      try {
        const vc = Number(this.cache.get('SL_SESIONES_VERSION'));
        if (Number.isFinite(vc) && vc > maxVer) maxVer = vc;
      } catch (e) {}
    }
    if (this.repository && typeof this.repository.getSesionesVersion === 'function') {
      try {
        const vr = Number(this.repository.getSesionesVersion());
        if (Number.isFinite(vr) && vr > maxVer) maxVer = vr;
      } catch (e) {}
    }
    return String(maxVer);
  }

  _subirSesionesVersion_() {
    const actual = Number(this._leerSesionesVersion_() || 1);
    const siguiente = (Number.isFinite(actual) && actual >= 1 ? actual : 1) + 1;
    this._sesionesVersionLocal = siguiente;
    const props = this._leerPropertiesSeguridad_();
    if (props && typeof props.setProperty === 'function') {
      try { props.setProperty('SESIONES_VERSION', String(siguiente)); } catch (e) {}
    }
    if (this.cache && typeof this.cache.put === 'function') {
      try { this.cache.put('SL_SESIONES_VERSION', String(siguiente), 21600); } catch (e) {}
    }
    if (this.repository && typeof this.repository.incrementarSesionesVersion === 'function') {
      try {
        const vr = Number(this.repository.getSesionesVersion());
        if (vr < siguiente) this.repository.incrementarSesionesVersion();
      } catch (e) {}
    }
    return String(siguiente);
  }

  _claveCacheValidacion_(idSesion, sesVer) {
    return `${this.prefijoCache}VAL_${String(sesVer || '1')}_${String(idSesion || '')}`;
  }

  _claveSesionesUsuario_(idUsuario) {
    return `${this.prefijoCache}USR_${String(idUsuario || '').trim()}`;
  }

  _registrarSesionUsuario_(idUsuario, sesion) {
    if (!this.cache || !idUsuario || !sesion) return;
    const claveUsr = this._claveSesionesUsuario_(idUsuario);
    let lista = [];
    try {
      const crudo = this.cache.get(claveUsr);
      if (crudo) {
        const parsed = JSON.parse(String(crudo));
        if (Array.isArray(parsed)) lista = parsed;
      }
    } catch (e) { lista = []; }
    if (!lista.includes(sesion)) lista.push(sesion);
    if (lista.length > 20) lista = lista.slice(lista.length - 20);
    try {
      this.cache.put(claveUsr, JSON.stringify(lista), this.sessionTtlSeconds);
    } catch (e) {}
  }

  _invalidarUsuarioEnCache_(idUsuario) {
    if (!this.cache || !idUsuario) return;
    const sesVer = this._leerSesionesVersion_();
    const claveUsr = this._claveSesionesUsuario_(idUsuario);
    try {
      const crudo = this.cache.get(claveUsr);
      if (crudo) {
        const lista = JSON.parse(String(crudo));
        if (Array.isArray(lista)) {
          for (const sesId of lista) {
            if (!sesId) continue;
            try { this.cache.remove(this.prefijoCache + sesId); } catch (e) {}
            try { this.cache.remove(this._claveCacheValidacion_(sesId, sesVer)); } catch (e) {}
          }
        }
      }
      this.cache.remove(claveUsr);
    } catch (e) {}
  }

  _buscarPorId_(idUsuario) {
    const id = String(idUsuario || '').trim();
    if (!id) return null;
    return this._leerUsuarios_().find(u => String(u.id_usuario || '').trim() === id) || null;
  }

  _buscarPorToken_(token) {
    const valor = String(token || '').trim();
    if (!valor) return null;
    const hash = _sha256Hex_(valor);
    return this._leerUsuarios_().find(u => _hashesIguales_(u.token_hash, hash)) || null;
  }

  _guardarUsuario_(usuario) {
    const lista = this._leerUsuarios_();
    const id = String(usuario.id_usuario || '');
    const indice = lista.findIndex(u => String(u.id_usuario || '') === id);
    if (indice < 0) throw new Error('Usuario no encontrado.');
    lista[indice] = usuario;
    this._guardarUsuarios_(lista);
    return usuario;
  }

  _crearSesion_(usuario) {
    if (!this.cache) {
      throw new Error('El almacenamiento de sesiones no está disponible.');
    }
    const sesion = this._nuevaSesionId_();
    const ahora = this._ahora_();
    const datos = {
      id_usuario: String(usuario.id_usuario),
      version_credenciales: Number(usuario.version_credenciales || 1),
      expira_en: ahora.getTime() + this.sessionTtlSeconds * 1000
    };
    this.cache.put(this.prefijoCache + sesion, JSON.stringify(datos), this.sessionTtlSeconds);
    this._registrarSesionUsuario_(usuario.id_usuario, sesion);
    return {
      sesion,
      nombre: String(usuario.nombre || ''),
      rol: String(usuario.rol || '').toUpperCase()
    };
  }

  _usuarioPublico_(usuario) {
    return {
      id_usuario: String(usuario.id_usuario || ''),
      nombre: String(usuario.nombre || ''),
      rol: String(usuario.rol || '').toUpperCase(),
      activo: _usuarioEstaActivo_(usuario),
      version_credenciales: Number(usuario.version_credenciales || 1)
    };
  }

  // --- gestión de usuarios (editor y app ADMIN) ---

  /**
   * Crea un usuario y devuelve su enlace personal (el token solo se muestra aquí).
   *
   * @param {string} nombre
   * @param {string} rol - CONSULTA | ENCARGADO | ADMIN
   * @returns {{ id_usuario: string, nombre: string, rol: string, enlace: string }}
   */
  crearUsuario(nombre, rol) {
    const nombreLimpio = String(nombre === null || nombre === undefined ? '' : nombre).trim();
    const rolLimpio = String(rol === null || rol === undefined ? '' : rol).trim().toUpperCase();

    if (!nombreLimpio) throw new Error('El nombre del usuario es obligatorio.');
    if (/^[=+\-@]/.test(nombreLimpio)) {
      throw new Error('El nombre del usuario no puede empezar por =, +, - ni @.');
    }
    if (!ROLES_USUARIO[rolLimpio]) {
      throw new Error("El rol debe ser CONSULTA, ENCARGADO o ADMIN.");
    }

    // Se comprueba la URL antes de escribir: si no hay implementación, no se deja un usuario sin enlace.
    const base = this._urlBase_();
    if (!base) {
      throw new Error('No se pudo obtener la URL de la implementación. Publica la web app antes de crear usuarios.');
    }

    const token = this._nuevoToken_();
    const ahora = this._ahora_();

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const usuario = {
        id_usuario: nuevoId('USR'),
        nombre: nombreLimpio,
        rol: rolLimpio,
        activo: true,
        token_hash: _sha256Hex_(token),
        pin_hash: '',
        pin_salt: '',
        intentos_fallidos: 0,
        bloqueado_hasta: '',
        version_credenciales: 1,
        fecha_alta: ahora.toISOString(),
        ultimo_acceso: ''
      };
      usuarios.push(usuario);
      this._guardarUsuarios_(usuarios);
      return {
        id_usuario: usuario.id_usuario,
        nombre: usuario.nombre,
        rol: usuario.rol,
        enlace: this._construirEnlace_(token, base)
      };
    });
  }

  /**
   * Regenera el enlace de un usuario. Invalida sus sesiones y obliga a fijar un PIN nuevo.
   *
   * @param {string} idUsuario
   * @returns {{ id_usuario: string, enlace: string }}
   */
  regenerarEnlace(idUsuario) {
    const id = String(idUsuario || '').trim();
    if (!id) throw new Error('El identificador de usuario es obligatorio.');
    const base = this._urlBase_();
    if (!base) {
      throw new Error('No se pudo obtener la URL de la implementación. Publica la web app antes de regenerar enlaces.');
    }

    const token = this._nuevoToken_();

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === id);
      if (indice < 0) throw new Error('Usuario no encontrado.');

      const usuario = usuarios[indice];
      usuario.token_hash = _sha256Hex_(token);
      usuario.pin_hash = '';
      usuario.pin_salt = '';
      usuario.intentos_fallidos = 0;
      usuario.bloqueado_hasta = '';
      usuario.version_credenciales = Number(usuario.version_credenciales || 1) + 1;
      usuarios[indice] = usuario;
      this._invalidarUsuarioEnCache_(usuario.id_usuario);
      this._guardarUsuarios_(usuarios);

      return { id_usuario: usuario.id_usuario, enlace: this._construirEnlace_(token, base) };
    });
  }

  /**
   * Desactiva a un usuario e invalida su enlace, sus sesiones y sus dispositivos.
   * No permite desactivarse a sí mismo ni dejar la app sin ningún ADMIN activo.
   *
   * @param {string} idUsuario
   * @param {string} [idActor]
   * @returns {{ id_usuario: string, activo: boolean }}
   */
  desactivarUsuario(idUsuario, idActor) {
    const id = String(idUsuario || '').trim();
    if (!id) throw new Error('El identificador de usuario es obligatorio.');
    if (idActor && String(idActor).trim() === id) {
      throw new Error('No puedes desactivarte a ti mismo.');
    }

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === id);
      if (indice < 0) throw new Error('Usuario no encontrado.');

      const usuario = usuarios[indice];
      if (String(usuario.rol || '').trim().toUpperCase() === 'ADMIN' && _usuarioEstaActivo_(usuario)) {
        const adminsActivos = usuarios.filter(u => (
          String(u.rol || '').trim().toUpperCase() === 'ADMIN' && _usuarioEstaActivo_(u)
        )).length;
        if (adminsActivos <= 1) {
          throw new Error('No se puede desactivar al último administrador activo.');
        }
      }

      usuario.activo = false;
      usuario.version_credenciales = Number(usuario.version_credenciales || 1) + 1;
      usuarios[indice] = usuario;
      this._invalidarUsuarioEnCache_(usuario.id_usuario);
      this._revocarDispositivosUsuario_(usuario.id_usuario);
      this._guardarUsuarios_(usuarios);
      this._logSeguridad_(
        'ACCESO_BAJA_USUARIO',
        usuarioActual_(),
        usuario.id_usuario,
        'Usuario desactivado: ' + (usuario.usuario || usuario.nombre)
      );

      return { id_usuario: usuario.id_usuario, activo: false };
    });
  }

  /**
   * Lista los usuarios sin tokens, hashes ni sales, incluyendo el recuento de dispositivos activos.
   *
   * @returns {Array<Object>}
   */
  listarUsuarios() {
    const ahoraMs = this._ahora_().getTime();
    const dispositivos = this._leerDispositivos_();
    return this._leerUsuarios_().map(u => {
      const id = String(u.id_usuario || '');
      const ver = Number(u.version_credenciales || 1);
      let numDisp = 0;
      for (let i = 0; i < dispositivos.length; i++) {
        const d = dispositivos[i];
        if (!d || String(d.id_usuario || '') !== id) continue;
        if (_dispositivoEstaRevocado_(d)) continue;
        if (Number(d.version_credenciales || 0) !== ver) continue;
        const exp = _fechaBloqueo_(d.expira_en);
        if (!exp || exp.getTime() <= ahoraMs) continue;
        numDisp += 1;
      }
      return {
        id_usuario: id,
        nombre: String(u.nombre || ''),
        usuario: String(u.usuario || ''),
        rol: String(u.rol || '').toUpperCase(),
        activo: _usuarioEstaActivo_(u),
        tiene_pin: !!String(u.pin_hash || '').trim(),
        tiene_clave: !!String(u.clave_hash || '').trim(),
        clave_temporal: _claveEsTemporal_(u),
        dispositivos: numDisp,
        intentos_fallidos: Number(u.intentos_fallidos || 0),
        bloqueado_hasta: String(u.bloqueado_hasta || ''),
        version_credenciales: ver,
        fecha_alta: String(u.fecha_alta || ''),
        ultimo_acceso: String(u.ultimo_acceso || '')
      };
    });
  }

  // --- utilidades T-087 (contraseñas, bloqueos sin escribir en USUARIOS, dispositivos y log) ---

  _logSeguridad_(operacion, usuarioNombre, referencia, observaciones) {
    try {
      if (!this.repository || typeof this.repository.appendLogOperacion !== 'function') return;
      this.repository.appendLogOperacion({
        id_log: nuevoId('LOG'),
        fecha_hora: this._ahora_().toISOString(),
        usuario: String(usuarioNombre || usuarioActual_() || 'SISTEMA'),
        operacion: String(operacion || 'ACCESO'),
        referencia: String(referencia || ''),
        estado: 'CORRECTA',
        observaciones: String(observaciones || '')
      });
    } catch (e) {}
  }

  _leerDispositivos_() {
    if (!this.repository || typeof this.repository.getDispositivos !== 'function') {
      return [];
    }
    return this.repository.getDispositivos() || [];
  }

  _guardarDispositivos_(lista) {
    if (!this.repository || typeof this.repository.saveDispositivos !== 'function') {
      return 0;
    }
    return this.repository.saveDispositivos(Array.isArray(lista) ? lista : []);
  }

  _revocarDispositivosUsuario_(idUsuario) {
    const id = String(idUsuario || '').trim();
    if (!id) return;
    const dispositivos = this._leerDispositivos_();
    let cambio = false;
    for (let i = 0; i < dispositivos.length; i++) {
      if (String(dispositivos[i].id_usuario || '') === id && !_dispositivoEstaRevocado_(dispositivos[i])) {
        dispositivos[i].revocado = true;
        cambio = true;
      }
    }
    if (cambio) {
      this._guardarDispositivos_(dispositivos);
    }
  }

  _obtenerSecretoApp_(permitirCrear, usuariosPreleidos) {
    const props = this._leerPropertiesSeguridad_();
    let secreto = '';
    if (props && typeof props.getProperty === 'function') {
      try {
        secreto = String(props.getProperty(CLAVE_SECRETO_PROP_) || '').trim();
      } catch (e) {}
    } else if (this._secretoAppLocal) {
      secreto = this._secretoAppLocal;
    }
    if (secreto) return secreto;

    const usuarios = Array.isArray(usuariosPreleidos) ? usuariosPreleidos : this._leerUsuarios_();
    const hayClaves = usuarios.some(u => !!String(u && u.clave_hash || '').trim());
    if (hayClaves) {
      const msg = 'ERROR CRÍTICO DE SEGURIDAD: falta CLAVE_SECRETO_APP en las propiedades del script y ya existen contraseñas guardadas. No se crea otro secreto.';
      try {
        if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
          Logger.log(msg);
        } else if (typeof console !== 'undefined' && typeof console.error === 'function') {
          console.error(msg);
        }
      } catch (e) {}
      throw new Error('Falta CLAVE_SECRETO_APP en las propiedades del script.');
    }

    if (!permitirCrear) {
      return '';
    }

    const nuevoSecreto = _aleatorioHex_(this.random, 2);
    if (props && typeof props.setProperty === 'function') {
      props.setProperty(CLAVE_SECRETO_PROP_, nuevoSecreto);
    } else {
      this._secretoAppLocal = nuevoSecreto;
    }
    return nuevoSecreto;
  }

  _leerEstadoFallos_(idUsuario, usuarioNorm) {
    const clave = idUsuario
      ? ('SL_FAIL_USR_' + String(idUsuario))
      : ('SL_FAIL_NOUSR_' + _sha256Hex_(String(usuarioNorm || '')));
    let crudo = null;
    if (idUsuario) {
      const props = this._leerPropertiesSeguridad_();
      if (props && typeof props.getProperty === 'function') {
        try { crudo = props.getProperty(clave); } catch (e) {}
      } else {
        crudo = this._fallosLocal.get(clave) || null;
      }
    } else if (this.cache && typeof this.cache.get === 'function') {
      try { crudo = this.cache.get(clave); } catch (e) {}
    } else {
      crudo = this._fallosLocal.get(clave) || null;
    }

    if (!crudo) return { n: 0, hasta: '' };
    try {
      const obj = JSON.parse(String(crudo));
      return {
        n: Number(obj && obj.n || 0),
        hasta: String(obj && obj.hasta || '')
      };
    } catch (e) {
      return { n: 0, hasta: '' };
    }
  }

  _guardarEstadoFallos_(idUsuario, usuarioNorm, estado) {
    const clave = idUsuario
      ? ('SL_FAIL_USR_' + String(idUsuario))
      : ('SL_FAIL_NOUSR_' + _sha256Hex_(String(usuarioNorm || '')));
    const payload = JSON.stringify({
      n: Number(estado && estado.n || 0),
      hasta: String(estado && estado.hasta || '')
    });
    if (idUsuario) {
      const props = this._leerPropertiesSeguridad_();
      if (props && typeof props.setProperty === 'function') {
        try { props.setProperty(clave, payload); return; } catch (e) {}
      }
      this._fallosLocal.set(clave, payload);
    } else if (this.cache && typeof this.cache.put === 'function') {
      const ttl = Math.max(1800, Math.ceil(this.bloqueoMinutos * 60) + 300);
      try { this.cache.put(clave, payload, ttl); return; } catch (e) {}
      this._fallosLocal.set(clave, payload);
    } else {
      this._fallosLocal.set(clave, payload);
    }
  }

  _limpiarEstadoFallos_(idUsuario, usuarioNorm) {
    this._guardarEstadoFallos_(idUsuario, usuarioNorm, { n: 0, hasta: '' });
  }

  _registrarDispositivo_(usuario, descripcion, ahora) {
    const token = _aleatorioHex_(this.random, 2);
    const ahoraMs = ahora.getTime();
    const expiraEn = new Date(ahoraMs + 30 * 24 * 60 * 60 * 1000).toISOString();
    const descLimpia = _sanearDescripcionDispositivo_(descripcion);
    const idUsuario = String(usuario.id_usuario);
    const ver = Number(usuario.version_credenciales || 1);

    // Purga caducados al crear uno nuevo (E.6)
    const dispositivos = this._leerDispositivos_().filter(d => {
      const exp = _fechaBloqueo_(d && d.expira_en);
      return exp && exp.getTime() > ahoraMs;
    });

    // Máximo 10 dispositivos activos por usuario: revoca los más antiguos (E.6)
    const activosUsuario = dispositivos
      .filter(d => String(d.id_usuario || '') === idUsuario
        && !_dispositivoEstaRevocado_(d)
        && Number(d.version_credenciales || 0) === ver)
      .sort((a, b) => {
        const ta = _fechaBloqueo_(a.creado_en);
        const tb = _fechaBloqueo_(b.creado_en);
        return (ta ? ta.getTime() : 0) - (tb ? tb.getTime() : 0);
      });

    while (activosUsuario.length >= 10) {
      const masAntiguo = activosUsuario.shift();
      if (masAntiguo) masAntiguo.revocado = true;
    }

    dispositivos.push({
      id_dispositivo: nuevoId('DISP'),
      id_usuario: idUsuario,
      token_hash: _sha256Hex_(token),
      descripcion: descLimpia,
      version_credenciales: ver,
      creado_en: ahora.toISOString(),
      ultimo_uso: ahora.toISOString(),
      expira_en: expiraEn,
      revocado: false
    });

    this._guardarDispositivos_(dispositivos);
    return token;
  }

  /**
   * Crea un usuario nuevo con nombre de acceso y contraseña provisional (G.1).
   *
   * @param {string} nombre
   * @param {string} usuarioEntrada
   * @param {string} rol
   * @returns {Object}
   */
  crearUsuarioConClave(nombre, usuarioEntrada, rol) {
    const nombreLimpio = String(nombre === null || nombre === undefined ? '' : nombre).trim();
    const rolLimpio = String(rol === null || rol === undefined ? '' : rol).trim().toUpperCase();
    const usuarioNorm = normalizarUsuario_(usuarioEntrada);

    if (!nombreLimpio) throw new Error('El nombre del usuario es obligatorio.');
    if (/^[=+\-@]/.test(nombreLimpio)) {
      throw new Error('El nombre del usuario no puede empezar por =, +, - ni @.');
    }
    if (!esUsuarioValido_(usuarioNorm)) {
      throw new Error('El usuario debe tener entre 3 y 30 caracteres (letras, números, punto, guion o guion bajo).');
    }
    if (!ROLES_USUARIO[rolLimpio]) {
      throw new Error('El rol debe ser CONSULTA, ENCARGADO o ADMIN.');
    }

    const claveTemporal = generarClaveProvisional_(this.random);
    const sal = this._nuevoSalt_();
    const usuariosPrev = this._leerUsuarios_();
    const secretoApp = this._obtenerSecretoApp_(true, usuariosPrev);
    const claveHash = derivarClaveHash_(claveTemporal, secretoApp, sal, CLAVE_PBKDF2_ITERACIONES_);
    const ahora = this._ahora_();
    const caducaEn = new Date(ahora.getTime() + 72 * 60 * 60 * 1000).toISOString();

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const duplicado = usuarios.some(u => normalizarUsuario_(u.usuario) === usuarioNorm);
      if (duplicado) {
        throw new Error('Ya existe un usuario con ese nombre de acceso.');
      }

      const nuevo = {
        id_usuario: nuevoId('USR'),
        nombre: nombreLimpio,
        rol: rolLimpio,
        activo: true,
        token_hash: '',
        pin_hash: '',
        pin_salt: '',
        intentos_fallidos: 0,
        bloqueado_hasta: '',
        version_credenciales: 1,
        fecha_alta: ahora.toISOString(),
        ultimo_acceso: '',
        usuario: usuarioNorm,
        clave_hash: claveHash,
        clave_temporal: 'SI',
        clave_caduca: caducaEn
      };
      usuarios.push(nuevo);
      this._guardarUsuarios_(usuarios);
      this._logSeguridad_(
        'ACCESO_ALTA_USUARIO',
        usuarioActual_(),
        nuevo.id_usuario,
        'Alta de usuario ' + nuevo.usuario + ' (' + nuevo.rol + ')'
      );

      return {
        id_usuario: nuevo.id_usuario,
        nombre: nuevo.nombre,
        usuario: nuevo.usuario,
        rol: nuevo.rol,
        clave_temporal: claveTemporal,
        caduca_en: caducaEn,
        url: this._urlBase_()
      };
    });
  }

  /**
   * Genera una contraseña provisional nueva para un usuario existente,
   * cierra sus sesiones y anula todos sus dispositivos (G.1).
   *
   * @param {string} idUsuario
   * @returns {Object}
   */
  restablecerClave(idUsuario) {
    const id = String(idUsuario || '').trim();
    if (!id) throw new Error('El identificador de usuario es obligatorio.');

    const claveTemporal = generarClaveProvisional_(this.random);
    const sal = this._nuevoSalt_();
    const usuariosPrev = this._leerUsuarios_();
    const secretoApp = this._obtenerSecretoApp_(true, usuariosPrev);
    const claveHash = derivarClaveHash_(claveTemporal, secretoApp, sal, CLAVE_PBKDF2_ITERACIONES_);
    const ahora = this._ahora_();
    const caducaEn = new Date(ahora.getTime() + 72 * 60 * 60 * 1000).toISOString();

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === id);
      if (indice < 0) throw new Error('Usuario no encontrado.');

      const u = usuarios[indice];
      if (!normalizarUsuario_(u.usuario)) {
        const existentes = new Set(usuarios.map(x => normalizarUsuario_(x.usuario)).filter(Boolean));
        u.usuario = generarUsuarioDesdeNombre_(u.nombre, existentes);
      }
      u.clave_hash = claveHash;
      u.clave_temporal = 'SI';
      u.clave_caduca = caducaEn;
      u.intentos_fallidos = 0;
      u.bloqueado_hasta = '';
      u.version_credenciales = Number(u.version_credenciales || 1) + 1;
      usuarios[indice] = u;

      this._invalidarUsuarioEnCache_(u.id_usuario);
      this._revocarDispositivosUsuario_(u.id_usuario);
      this._limpiarEstadoFallos_(u.id_usuario, u.usuario);
      this._guardarUsuarios_(usuarios);
      this._logSeguridad_(
        'ACCESO_RESTABLECER_CLAVE',
        usuarioActual_(),
        u.id_usuario,
        'Contraseña provisional generada para ' + u.usuario
      );

      return {
        id_usuario: u.id_usuario,
        nombre: String(u.nombre || ''),
        usuario: String(u.usuario || ''),
        clave_temporal: claveTemporal,
        caduca_en: caducaEn,
        url: this._urlBase_()
      };
    });
  }

  /**
   * Cierra todas las sesiones y dispositivos de un usuario (G.1).
   *
   * @param {string} idUsuario
   * @returns {{ success: boolean, id_usuario: string }}
   */
  cerrarSesionesUsuario(idUsuario) {
    const id = String(idUsuario || '').trim();
    if (!id) throw new Error('El identificador de usuario es obligatorio.');

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === id);
      if (indice < 0) throw new Error('Usuario no encontrado.');

      const u = usuarios[indice];
      u.version_credenciales = Number(u.version_credenciales || 1) + 1;
      usuarios[indice] = u;
      this._invalidarUsuarioEnCache_(u.id_usuario);
      this._revocarDispositivosUsuario_(u.id_usuario);
      this._guardarUsuarios_(usuarios);
      this._logSeguridad_(
        'ACCESO_CERRAR_SESIONES',
        usuarioActual_(),
        u.id_usuario,
        'Sesiones cerradas para ' + (u.usuario || u.nombre)
      );

      return { success: true, id_usuario: u.id_usuario };
    });
  }

  _leerUsuariosFresco_() {
    if (this.repository && typeof this.repository.invalidateSheet === 'function') {
      try { this.repository.invalidateSheet('USUARIOS'); } catch (e) {}
    }
    return this._leerUsuarios_();
  }

  /**
   * Fase 1 de cambiarMiClave (FUERA del bloqueo): valida contraseñas y calcula hashes.
   */
  _fase1CambiarMiClave_(idUsuario, claveActual, claveNueva) {
    const id = String(idUsuario || '').trim();
    if (!id) throw new Error('Acceso no autorizado');

    const usuariosPrev = this._leerUsuarios_();
    const uPrev = usuariosPrev.find(u => String(u.id_usuario || '') === id) || null;
    const secretoApp = this._obtenerSecretoApp_(false, usuariosPrev);
    const activoPrev = Boolean(uPrev && _usuarioEstaActivo_(uPrev));
    const hashPrev = uPrev ? String(uPrev.clave_hash || '') : '';
    const versionPrev = uPrev ? Number(uPrev.version_credenciales || 1) : 0;
    const tieneClavePrev = Boolean(activoPrev && hashPrev.trim());

    const actualStr = typeof claveActual === 'string'
      ? claveActual
      : String(claveActual === null || claveActual === undefined ? '' : claveActual);
    const actualLongOk = actualStr.length <= 64;

    let actualOk = false;
    if (tieneClavePrev && actualLongOk) {
      actualOk = verificarClaveHash_(actualStr, hashPrev, secretoApp);
    } else {
      calcularHashSimulado_(actualLongOk ? actualStr : 'clave-invalida-longitud', secretoApp);
    }
    if (this.onHashCalculado) this.onHashCalculado();

    let nuevaValida = false;
    let nuevoHash = '';
    if (actualOk && uPrev) {
      nuevaValida = claveNueva !== actualStr && validarContrasena_(claveNueva, uPrev.usuario).ok;
      if (nuevaValida) {
        const sal = this._nuevoSalt_();
        nuevoHash = derivarClaveHash_(claveNueva, secretoApp, sal, CLAVE_PBKDF2_ITERACIONES_);
      }
    }

    return {
      id,
      usuarioNorm: uPrev ? normalizarUsuario_(uPrev.usuario) : '',
      hashPrev,
      versionPrev,
      tieneClavePrev,
      actualOk,
      nuevaValida,
      nuevoHash
    };
  }

  /**
   * Fase 2 de cambiarMiClave (DENTRO de un único bloqueo): relee estado, decide y escribe.
   */
  _fase2CambiarMiClave_(prep) {
    return this._conBloqueo_(() => {
      const ahora = this._ahora_();
      const usuarios = this._leerUsuariosFresco_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === prep.id);
      const u = indice >= 0 ? usuarios[indice] : null;
      const uNorm = u ? normalizarUsuario_(u.usuario) : prep.usuarioNorm;

      const estado = this._leerEstadoFallos_(u ? prep.id : '', uNorm);
      const bloqueadoHasta = _fechaBloqueo_(estado.hasta);
      if (bloqueadoHasta && bloqueadoHasta.getTime() > ahora.getTime()) {
        throw _errorAcceso_('BLOQUEADO', { hasta: bloqueadoHasta.toISOString() });
      }
      if (bloqueadoHasta && bloqueadoHasta.getTime() <= ahora.getTime()) {
        estado.n = 0;
        estado.hasta = '';
      }

      if (!u || !_usuarioEstaActivo_(u) || !prep.tieneClavePrev) {
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }
      if (String(u.clave_hash || '') !== prep.hashPrev || Number(u.version_credenciales || 1) !== prep.versionPrev) {
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }

      if (!prep.actualOk) {
        estado.n = Number(estado.n || 0) + 1;
        if (estado.n >= this.intentosMaximos) {
          estado.hasta = new Date(ahora.getTime() + this.bloqueoMinutos * 60 * 1000).toISOString();
          this._guardarEstadoFallos_(u.id_usuario, uNorm, estado);
          this._logSeguridad_('ACCESO_BLOQUEO', u.nombre, u.id_usuario, 'Bloqueo al cambiar contraseña');
          throw _errorAcceso_('BLOQUEADO', { hasta: estado.hasta });
        }
        this._guardarEstadoFallos_(u.id_usuario, uNorm, estado);
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }

      if (!prep.nuevaValida || !prep.nuevoHash) {
        throw _errorAcceso_('CLAVE_DEBIL');
      }

      u.clave_hash = prep.nuevoHash;
      u.clave_temporal = 'NO';
      u.clave_caduca = '';
      u.version_credenciales = Number(u.version_credenciales || 1) + 1;
      usuarios[indice] = u;

      this._invalidarUsuarioEnCache_(u.id_usuario);
      this._revocarDispositivosUsuario_(u.id_usuario);
      this._limpiarEstadoFallos_(u.id_usuario, uNorm);
      this._guardarUsuarios_(usuarios);

      const nuevaSesion = this._crearSesion_(u);
      this._logSeguridad_('ACCESO_CAMBIO_CLAVE', u.nombre, u.id_usuario, 'Cambio de contraseña propio');

      return {
        success: true,
        sesion: nuevaSesion.sesion,
        nombre: nuevaSesion.nombre,
        rol: nuevaSesion.rol
      };
    });
  }

  /**
   * Cambia la contraseña del usuario de la sesión actual (G.1).
   * Fallar la contraseña actual cuenta para el bloqueo. Cierra el resto de sesiones
   * y dispositivos y devuelve una sesión nueva para quien la cambia.
   *
   * @param {string} idUsuario
   * @param {string} claveActual
   * @param {string} claveNueva
   * @returns {Object}
   */
  cambiarMiClave(idUsuario, claveActual, claveNueva) {
    const prep = this._fase1CambiarMiClave_(idUsuario, claveActual, claveNueva);
    return this._fase2CambiarMiClave_(prep);
  }

  /**
   * Fase 1 de entrarConClave (FUERA del bloqueo): busca candidato y calcula hash.
   */
  _fase1EntrarConClave_(usuarioEntrada, clave) {
    const usuarioNorm = normalizarUsuario_(usuarioEntrada);
    const usuarioValido = esUsuarioValido_(usuarioNorm);
    const usuariosPrev = this._leerUsuarios_();
    const secretoApp = this._obtenerSecretoApp_(false, usuariosPrev);
    const uPrev = usuarioValido
      ? (usuariosPrev.find(u => normalizarUsuario_(u.usuario) === usuarioNorm) || null)
      : null;

    const idPrev = uPrev ? String(uPrev.id_usuario) : '';
    const hashPrev = uPrev ? String(uPrev.clave_hash || '') : '';
    const versionPrev = uPrev ? Number(uPrev.version_credenciales || 1) : 0;
    const activoPrev = Boolean(uPrev && _usuarioEstaActivo_(uPrev));
    const tieneClavePrev = Boolean(activoPrev && hashPrev.trim());

    const claveStr = typeof clave === 'string'
      ? clave
      : String(clave === null || clave === undefined ? '' : clave);
    const longitudOk = claveStr.length <= 64;

    let claveOk = false;
    if (tieneClavePrev && longitudOk) {
      claveOk = verificarClaveHash_(claveStr, hashPrev, secretoApp);
    } else {
      calcularHashSimulado_(longitudOk ? claveStr : 'clave-invalida-longitud', secretoApp);
    }
    if (this.onHashCalculado) this.onHashCalculado();

    return {
      usuarioNorm,
      idPrev,
      hashPrev,
      versionPrev,
      claveOk
    };
  }

  /**
   * Fase 2 de entrarConClave (DENTRO de un único bloqueo): relee contador/usuario, decide y escribe.
   */
  _fase2EntrarConClave_(prep, recordar, descripcion) {
    return this._conBloqueo_(() => {
      const ahora = this._ahora_();
      let usuarios = null;
      let indice = -1;
      let u = null;
      if (prep.idPrev) {
        usuarios = this._leerUsuariosFresco_();
        indice = usuarios.findIndex(x => String(x.id_usuario || '') === prep.idPrev);
        u = indice >= 0 ? usuarios[indice] : null;
      }

      const idParaFallo = u ? String(u.id_usuario) : '';
      const estado = this._leerEstadoFallos_(idParaFallo, prep.usuarioNorm);
      const bloqueadoHasta = _fechaBloqueo_(estado.hasta);

      if (bloqueadoHasta && bloqueadoHasta.getTime() > ahora.getTime()) {
        throw _errorAcceso_('BLOQUEADO', { hasta: bloqueadoHasta.toISOString() });
      }
      if (bloqueadoHasta && bloqueadoHasta.getTime() <= ahora.getTime()) {
        estado.n = 0;
        estado.hasta = '';
      }

      // Si las credenciales del usuario cambiaron desde que se calculó el hash -> CREDENCIALES_INVALIDAS
      if (u && (String(u.clave_hash || '') !== prep.hashPrev || Number(u.version_credenciales || 1) !== prep.versionPrev)) {
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }

      const valido = Boolean(prep.claveOk && u && _usuarioEstaActivo_(u));
      if (!valido) {
        estado.n = Number(estado.n || 0) + 1;
        if (estado.n >= this.intentosMaximos) {
          estado.hasta = new Date(ahora.getTime() + this.bloqueoMinutos * 60 * 1000).toISOString();
          this._guardarEstadoFallos_(idParaFallo, prep.usuarioNorm, estado);
          if (idParaFallo && u) {
            this._logSeguridad_(
              'ACCESO_BLOQUEO',
              u.nombre,
              u.id_usuario,
              'Bloqueo tras ' + estado.n + ' intentos fallidos'
            );
          }
          throw _errorAcceso_('BLOQUEADO', { hasta: estado.hasta });
        }
        this._guardarEstadoFallos_(idParaFallo, prep.usuarioNorm, estado);
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }

      // La contraseña coincide: comprobar si es provisional
      if (_claveEsTemporal_(u)) {
        const caduca = _fechaBloqueo_(u.clave_caduca);
        if (caduca && caduca.getTime() <= ahora.getTime()) {
          throw _errorAcceso_('CLAVE_CADUCADA');
        }
        throw _errorAcceso_('CAMBIAR_CLAVE');
      }

      this._limpiarEstadoFallos_(idParaFallo, prep.usuarioNorm);
      u.ultimo_acceso = ahora.toISOString();
      usuarios[indice] = u;
      this._guardarUsuarios_(usuarios);

      const res = this._crearSesion_(u);
      if (recordar) {
        res.dispositivo = this._registrarDispositivo_(u, descripcion, ahora);
      }
      this._logSeguridad_(
        'ACCESO_ENTRADA',
        u.nombre,
        u.id_usuario,
        recordar ? 'Entrada con clave (dispositivo recordado)' : 'Entrada con clave'
      );
      return res;
    });
  }

  /**
   * Entra con usuario y contraseña (D.1).
   * Calcula el hash antes de adquirir LockService y nunca escribe en USUARIOS en un fallo.
   *
   * @param {string} usuarioEntrada
   * @param {string} clave
   * @param {boolean} [recordar]
   * @param {string} [descripcion]
   * @returns {Object}
   */
  entrarConClave(usuarioEntrada, clave, recordar, descripcion) {
    const prep = this._fase1EntrarConClave_(usuarioEntrada, clave);
    return this._fase2EntrarConClave_(prep, recordar, descripcion);
  }

  /**
   * Fase 1 de estrenarClave (FUERA del bloqueo): comprueba provisional y precalcula nuevo hash.
   */
  _fase1EstrenarClave_(usuarioEntrada, claveTemporal, claveNueva) {
    const usuarioNorm = normalizarUsuario_(usuarioEntrada);
    const usuarioValido = esUsuarioValido_(usuarioNorm);
    const usuariosPrev = this._leerUsuarios_();
    const secretoApp = this._obtenerSecretoApp_(false, usuariosPrev);
    const uPrev = usuarioValido
      ? (usuariosPrev.find(u => normalizarUsuario_(u.usuario) === usuarioNorm) || null)
      : null;

    const idPrev = uPrev ? String(uPrev.id_usuario) : '';
    const hashPrev = uPrev ? String(uPrev.clave_hash || '') : '';
    const versionPrev = uPrev ? Number(uPrev.version_credenciales || 1) : 0;
    const activoPrev = Boolean(uPrev && _usuarioEstaActivo_(uPrev));
    const tieneClavePrev = Boolean(activoPrev && hashPrev.trim());

    const tempStr = typeof claveTemporal === 'string'
      ? claveTemporal
      : String(claveTemporal === null || claveTemporal === undefined ? '' : claveTemporal);
    const longitudOk = tempStr.length <= 64;

    let temporalOk = false;
    if (tieneClavePrev && longitudOk) {
      temporalOk = verificarClaveHash_(tempStr, hashPrev, secretoApp);
    } else {
      calcularHashSimulado_(longitudOk ? tempStr : 'clave-invalida-longitud', secretoApp);
    }
    if (this.onHashCalculado) this.onHashCalculado();

    let nuevaValida = false;
    let nuevoHash = '';
    if (temporalOk && uPrev && _claveEsTemporal_(uPrev)) {
      nuevaValida = claveNueva !== tempStr && validarContrasena_(claveNueva, usuarioNorm).ok;
      if (nuevaValida) {
        const sal = this._nuevoSalt_();
        nuevoHash = derivarClaveHash_(claveNueva, secretoApp, sal, CLAVE_PBKDF2_ITERACIONES_);
      }
    }

    return {
      usuarioNorm,
      idPrev,
      hashPrev,
      versionPrev,
      temporalOk,
      nuevaValida,
      nuevoHash
    };
  }

  /**
   * Fase 2 de estrenarClave (DENTRO de un único bloqueo): relee contador/usuario, decide y escribe.
   */
  _fase2EstrenarClave_(prep, recordar, descripcion) {
    return this._conBloqueo_(() => {
      const ahora = this._ahora_();
      let usuarios = null;
      let indice = -1;
      let u = null;
      if (prep.idPrev) {
        usuarios = this._leerUsuariosFresco_();
        indice = usuarios.findIndex(x => String(x.id_usuario || '') === prep.idPrev);
        u = indice >= 0 ? usuarios[indice] : null;
      }

      const idParaFallo = u ? String(u.id_usuario) : '';
      const estado = this._leerEstadoFallos_(idParaFallo, prep.usuarioNorm);
      const bloqueadoHasta = _fechaBloqueo_(estado.hasta);

      if (bloqueadoHasta && bloqueadoHasta.getTime() > ahora.getTime()) {
        throw _errorAcceso_('BLOQUEADO', { hasta: bloqueadoHasta.toISOString() });
      }
      if (bloqueadoHasta && bloqueadoHasta.getTime() <= ahora.getTime()) {
        estado.n = 0;
        estado.hasta = '';
      }

      if (u && (String(u.clave_hash || '') !== prep.hashPrev || Number(u.version_credenciales || 1) !== prep.versionPrev)) {
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }

      const valido = Boolean(prep.temporalOk && u && _usuarioEstaActivo_(u) && _claveEsTemporal_(u));
      if (!valido) {
        estado.n = Number(estado.n || 0) + 1;
        if (estado.n >= this.intentosMaximos) {
          estado.hasta = new Date(ahora.getTime() + this.bloqueoMinutos * 60 * 1000).toISOString();
          this._guardarEstadoFallos_(idParaFallo, prep.usuarioNorm, estado);
          if (idParaFallo && u) {
            this._logSeguridad_(
              'ACCESO_BLOQUEO',
              u.nombre,
              u.id_usuario,
              'Bloqueo al estrenar contraseña'
            );
          }
          throw _errorAcceso_('BLOQUEADO', { hasta: estado.hasta });
        }
        this._guardarEstadoFallos_(idParaFallo, prep.usuarioNorm, estado);
        throw _errorAcceso_('CREDENCIALES_INVALIDAS');
      }

      const caduca = _fechaBloqueo_(u.clave_caduca);
      if (caduca && caduca.getTime() <= ahora.getTime()) {
        throw _errorAcceso_('CLAVE_CADUCADA');
      }

      if (!prep.nuevaValida || !prep.nuevoHash) {
        throw _errorAcceso_('CLAVE_DEBIL');
      }

      this._limpiarEstadoFallos_(idParaFallo, prep.usuarioNorm);
      u.clave_hash = prep.nuevoHash;
      u.clave_temporal = 'NO';
      u.clave_caduca = '';
      u.version_credenciales = Number(u.version_credenciales || 1) + 1;
      u.ultimo_acceso = ahora.toISOString();
      usuarios[indice] = u;

      this._invalidarUsuarioEnCache_(u.id_usuario);
      this._revocarDispositivosUsuario_(u.id_usuario);
      this._guardarUsuarios_(usuarios);

      const res = this._crearSesion_(u);
      if (recordar) {
        res.dispositivo = this._registrarDispositivo_(u, descripcion, ahora);
      }
      this._logSeguridad_(
        'ACCESO_CAMBIO_CLAVE',
        u.nombre,
        u.id_usuario,
        'Estreno de contraseña'
      );
      return res;
    });
  }

  /**
   * Comprueba la contraseña provisional, guarda la definitiva y abre sesión (D.2).
   *
   * @param {string} usuarioEntrada
   * @param {string} claveTemporal
   * @param {string} claveNueva
   * @param {boolean} [recordar]
   * @param {string} [descripcion]
   * @returns {Object}
   */
  estrenarClave(usuarioEntrada, claveTemporal, claveNueva, recordar, descripcion) {
    const prep = this._fase1EstrenarClave_(usuarioEntrada, claveTemporal, claveNueva);
    return this._fase2EstrenarClave_(prep, recordar, descripcion);
  }

  /**
   * Abre sesión usando un token de dispositivo recordado (D.3, E).
   * Sigue funcionando aunque el usuario esté bloqueado por fallos de contraseña.
   *
   * @param {string} token
   * @returns {Object}
   */
  entrarConDispositivo(token) {
    const valor = String(token || '').trim();
    if (!valor) throw _errorAcceso_('DISPOSITIVO_NO_VALIDO');

    const hash = _sha256Hex_(valor);
    const ahora = this._ahora_();
    const dispositivos = this._leerDispositivos_();
    const disp = dispositivos.find(d => _hashesIguales_(d.token_hash, hash)) || null;
    if (!disp || _dispositivoEstaRevocado_(disp)) {
      throw _errorAcceso_('DISPOSITIVO_NO_VALIDO');
    }

    const expira = _fechaBloqueo_(disp.expira_en);
    if (!expira || expira.getTime() <= ahora.getTime()) {
      throw _errorAcceso_('DISPOSITIVO_NO_VALIDO');
    }

    const usuario = this._buscarPorId_(disp.id_usuario);
    if (!usuario || !_usuarioEstaActivo_(usuario)) {
      throw _errorAcceso_('DISPOSITIVO_NO_VALIDO');
    }

    if (Number(disp.version_credenciales || 0) !== Number(usuario.version_credenciales || 1)) {
      throw _errorAcceso_('DISPOSITIVO_NO_VALIDO');
    }

    // Actualizar ultimo_uso como mucho una vez al día (E.6)
    const hoyIso = ahora.toISOString().slice(0, 10);
    const ultimoIso = String(disp.ultimo_uso || '').slice(0, 10);
    if (ultimoIso !== hoyIso) {
      this._conBloqueo_(() => {
        const lista = this._leerDispositivos_();
        const idx = lista.findIndex(d => String(d.id_dispositivo || '') === String(disp.id_dispositivo));
        if (idx >= 0 && !_dispositivoEstaRevocado_(lista[idx])) {
          lista[idx].ultimo_uso = ahora.toISOString();
          this._guardarDispositivos_(lista);
        }
      });
    }

    const res = this._crearSesion_(usuario);
    this._logSeguridad_('ACCESO_ENTRADA', usuario.nombre, usuario.id_usuario, 'Entrada con dispositivo recordado');
    return res;
  }

  /**
   * Asigna usuario y contraseña provisional a cada usuario activo que aún no
   * tenga contraseña (G.3). Idempotente para quienes ya tienen clave_hash.
   *
   * @returns {{ preparados: Array<Object>, ya_tenian: number, url: string }}
   */
  prepararAccesos() {
    const usuariosPrev = this._leerUsuarios_();
    const secretoApp = this._obtenerSecretoApp_(true, usuariosPrev);
    const ahora = this._ahora_();
    const caducaEn = new Date(ahora.getTime() + 72 * 60 * 60 * 1000).toISOString();
    const existentes = new Set(usuariosPrev.map(u => normalizarUsuario_(u.usuario)).filter(Boolean));

    const planes = [];
    let yaTenian = 0;

    for (let i = 0; i < usuariosPrev.length; i++) {
      const u = usuariosPrev[i];
      if (!_usuarioEstaActivo_(u)) continue;
      if (String(u.clave_hash || '').trim()) {
        yaTenian += 1;
        continue;
      }
      const userNorm = normalizarUsuario_(u.usuario) || generarUsuarioDesdeNombre_(u.nombre, existentes);
      existentes.add(userNorm);
      const claveTemporal = generarClaveProvisional_(this.random);
      const sal = this._nuevoSalt_();
      const claveHash = derivarClaveHash_(claveTemporal, secretoApp, sal, CLAVE_PBKDF2_ITERACIONES_);
      planes.push({
        id_usuario: String(u.id_usuario),
        nombre: String(u.nombre || ''),
        usuario: userNorm,
        clave_temporal: claveTemporal,
        clave_hash: claveHash,
        caduca_en: caducaEn
      });
    }

    if (planes.length > 0) {
      this._conBloqueo_(() => {
        const usuarios = this._leerUsuarios_();
        for (let i = 0; i < planes.length; i++) {
          const p = planes[i];
          const idx = usuarios.findIndex(u => String(u.id_usuario || '') === p.id_usuario);
          if (idx < 0 || String(usuarios[idx].clave_hash || '').trim()) continue;
          usuarios[idx].usuario = p.usuario;
          usuarios[idx].clave_hash = p.clave_hash;
          usuarios[idx].clave_temporal = 'SI';
          usuarios[idx].clave_caduca = p.caduca_en;
        }
        this._guardarUsuarios_(usuarios);
        for (let i = 0; i < planes.length; i++) {
          this._logSeguridad_(
            'ACCESO_RESTABLECER_CLAVE',
            usuarioActual_(),
            planes[i].id_usuario,
            'Acceso preparado para ' + planes[i].usuario
          );
        }
      });
    }

    const url = this._urlBase_();
    const preparados = planes.map(p => ({
      id_usuario: p.id_usuario,
      nombre: p.nombre,
      usuario: p.usuario,
      clave_temporal: p.clave_temporal,
      caduca_en: p.caduca_en
    }));

    return { preparados, ya_tenian: yaTenian, url };
  }

  /**
   * Genera una contraseña provisional nueva para el ADMIN activo más antiguo (G.3).
   *
   * @returns {Object}
   */
  recuperarAcceso() {
    const usuarios = this._leerUsuarios_();
    const adminsActivos = usuarios
      .map((u, idx) => ({ u, idx }))
      .filter(item => String(item.u.rol || '').trim().toUpperCase() === 'ADMIN' && _usuarioEstaActivo_(item.u))
      .sort((a, b) => {
        const ta = _fechaBloqueo_(a.u.fecha_alta);
        const tb = _fechaBloqueo_(b.u.fecha_alta);
        const ma = ta ? ta.getTime() : Number.MAX_SAFE_INTEGER;
        const mb = tb ? tb.getTime() : Number.MAX_SAFE_INTEGER;
        if (ma !== mb) return ma - mb;
        return a.idx - b.idx;
      });

    if (adminsActivos.length === 0) {
      throw new Error('No hay ningún usuario ADMIN activo.');
    }
    return this.restablecerClave(adminsActivos[0].u.id_usuario);
  }

  /**
   * Indica si el token corresponde a un usuario activo con PIN ya establecido.
   * Solo lo usa doGet para decidir qué pantalla de entrada mostrar.
   *
   * @param {string} token
   * @returns {boolean}
   */
  tienePinEstablecido(token) {
    const usuario = this._buscarPorToken_(token);
    return !!(usuario && _usuarioEstaActivo_(usuario) && String(usuario.pin_hash || '').trim());
  }

  // --- entrada ---

  /**
   * Abre sesión con token + PIN. Lanza un error con código de causa (T-042) si algo falla.
   *
   * @param {string} token
   * @param {string} pin
   * @returns {{ sesion: string, nombre: string, rol: string }}
   */
  entrar(token, pin) {
    const usuarioToken = this._buscarPorToken_(token);
    if (!usuarioToken || !_usuarioEstaActivo_(usuarioToken) || String(usuarioToken.clave_hash || '').trim()) {
      throw _errorAcceso_('ENLACE_NO_VALIDO');
    }

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === String(usuarioToken.id_usuario));
      if (indice < 0) throw _errorAcceso_('ENLACE_NO_VALIDO');

      const usuario = usuarios[indice];
      if (!_usuarioEstaActivo_(usuario) || String(usuario.clave_hash || '').trim()) {
        throw _errorAcceso_('ENLACE_NO_VALIDO');
      }

      const ahora = this._ahora_();
      let intentos = Number(usuario.intentos_fallidos || 0);
      const bloqueadoHasta = _fechaBloqueo_(usuario.bloqueado_hasta);

      if (bloqueadoHasta && bloqueadoHasta.getTime() > ahora.getTime()) {
        throw _errorAcceso_('BLOQUEADO', { hasta: bloqueadoHasta.toISOString() });
      }
      if (bloqueadoHasta && bloqueadoHasta.getTime() <= ahora.getTime()) {
        intentos = 0;
        usuario.bloqueado_hasta = '';
      }

      if (!String(usuario.pin_hash || '').trim() || !String(usuario.pin_salt || '').trim()) {
        intentos += 1;
        usuario.intentos_fallidos = intentos;
        if (intentos >= this.intentosMaximos) {
          usuario.bloqueado_hasta = new Date(ahora.getTime() + this.bloqueoMinutos * 60 * 1000).toISOString();
        }
        usuarios[indice] = usuario;
        this._guardarUsuarios_(usuarios);
        if (intentos >= this.intentosMaximos) {
          throw _errorAcceso_('BLOQUEADO', { hasta: usuario.bloqueado_hasta });
        }
        throw _errorAcceso_('PIN_INCORRECTO', { intentos_restantes: Math.max(0, this.intentosMaximos - intentos) });
      }

      const hash = _sha256Hex_(String(usuario.pin_salt) + String(pin));
      if (!_hashesIguales_(hash, usuario.pin_hash)) {
        intentos += 1;
        usuario.intentos_fallidos = intentos;
        if (intentos >= this.intentosMaximos) {
          usuario.bloqueado_hasta = new Date(ahora.getTime() + this.bloqueoMinutos * 60 * 1000).toISOString();
        }
        usuarios[indice] = usuario;
        this._guardarUsuarios_(usuarios);
        if (intentos >= this.intentosMaximos) {
          throw _errorAcceso_('BLOQUEADO', { hasta: usuario.bloqueado_hasta });
        }
        throw _errorAcceso_('PIN_INCORRECTO', { intentos_restantes: Math.max(0, this.intentosMaximos - intentos) });
      }

      usuario.intentos_fallidos = 0;
      usuario.bloqueado_hasta = '';
      usuario.ultimo_acceso = ahora.toISOString();
      usuarios[indice] = usuario;
      this._guardarUsuarios_(usuarios);
      return this._crearSesion_(usuario);
    });
  }

  /**
   * Fija el PIN de un usuario que aún no lo tiene o cuyo enlace se ha regenerado.
   * Si tiene éxito, abre sesión y devuelve { sesion, nombre, rol }.
   *
   * @param {string} token
   * @param {string} pin
   * @returns {{ sesion: string, nombre: string, rol: string }}
   */
  establecerPin(token, pin) {
    const pinLimpio = String(pin === null || pin === undefined ? '' : pin).trim();
    if (!/^\d{4,6}$/.test(pinLimpio)) {
      const err = new Error('El PIN debe tener entre 4 y 6 cifras.');
      err.errorCode = 'CREDENCIALES_INVALIDAS';
      throw err;
    }

    const usuarioToken = this._buscarPorToken_(token);
    if (!usuarioToken || !_usuarioEstaActivo_(usuarioToken) || String(usuarioToken.clave_hash || '').trim()) {
      throw _errorAcceso_('ENLACE_NO_VALIDO');
    }

    return this._conBloqueo_(() => {
      const usuarios = this._leerUsuarios_();
      const indice = usuarios.findIndex(u => String(u.id_usuario || '') === String(usuarioToken.id_usuario));
      if (indice < 0) throw _errorAcceso_('ENLACE_NO_VALIDO');

      const usuario = usuarios[indice];
      if (!_usuarioEstaActivo_(usuario) || String(usuario.clave_hash || '').trim()) {
        throw _errorAcceso_('ENLACE_NO_VALIDO');
      }
      if (String(usuario.pin_hash || '').trim()) {
        const err = new Error('El usuario ya tiene PIN establecido.');
        err.errorCode = 'CREDENCIALES_INVALIDAS';
        throw err;
      }

      const ahora = this._ahora_();
      const bloqueadoHasta = _fechaBloqueo_(usuario.bloqueado_hasta);
      if (bloqueadoHasta && bloqueadoHasta.getTime() > ahora.getTime()) {
        throw _errorAcceso_('BLOQUEADO', { hasta: bloqueadoHasta.toISOString() });
      }
      if (bloqueadoHasta && bloqueadoHasta.getTime() <= ahora.getTime()) {
        usuario.intentos_fallidos = 0;
        usuario.bloqueado_hasta = '';
      }

      const salt = this._nuevoSalt_();
      usuario.pin_salt = salt;
      usuario.pin_hash = _sha256Hex_(salt + pinLimpio);
      usuario.intentos_fallidos = 0;
      usuario.bloqueado_hasta = '';
      usuario.ultimo_acceso = ahora.toISOString();
      usuarios[indice] = usuario;
      this._invalidarUsuarioEnCache_(usuario.id_usuario);
      this._guardarUsuarios_(usuarios);

      return this._crearSesion_(usuario);
    });
  }

  /**
   * Comprueba si una sesión sigue activa y renueva su duración (T-042).
   *
   * @param {string} sesion
   * @returns {{ ok: boolean, nombre?: string, rol?: string }}
   */
  comprobarSesion(sesion) {
    const usuario = this.validarSesion(sesion);
    if (!usuario) return { ok: false };
    return {
      ok: true,
      nombre: String(usuario.nombre || ''),
      rol: String(usuario.rol || '').toUpperCase()
    };
  }

  /**
   * Valida una sesión y renueva su duración. Devuelve el usuario público o null.
   *
   * @param {string} sesion
   * @returns {Object|null}
   */
  validarSesion(sesion) {
    const idSesion = String(sesion || '').trim();
    if (!idSesion || !this.cache) return null;

    const clave = this.prefijoCache + idSesion;
    let crudo = null;
    try {
      crudo = this.cache.get(clave);
    } catch (e) {
      return null;
    }
    if (!crudo) return null;

    let datos = null;
    try {
      datos = JSON.parse(String(crudo));
    } catch (e) {
      return null;
    }
    if (!datos || !datos.id_usuario) return null;

    const ahora = this._ahora_().getTime();
    const expiraEn = Number(datos.expira_en || 0);
    if (!expiraEn || expiraEn <= ahora) {
      try { this.cache.remove(clave); } catch (e) {}
      return null;
    }

    const sesVer = this._leerSesionesVersion_();
    const claveVal = this._claveCacheValidacion_(idSesion, sesVer);
    let valHit = null;
    try {
      const crudoVal = this.cache.get(claveVal);
      if (crudoVal) valHit = JSON.parse(String(crudoVal));
    } catch (e) {
      valHit = null;
    }
    const rolHit = valHit && valHit.rol ? String(valHit.rol).toUpperCase() : '';
    if (valHit && typeof valHit === 'object' && !Array.isArray(valHit)
        && String(valHit.sesiones_version || '') === sesVer
        && Number(valHit.cache_expira_en || 0) > ahora
        && String(valHit.id_usuario || '') === String(datos.id_usuario)
        && Number(valHit.version_credenciales || 0) === Number(datos.version_credenciales || 0)
        && valHit.activo === true && Object.prototype.hasOwnProperty.call(ROLES_USUARIO, rolHit)) {
      const nuevaExpiracion = ahora + this.sessionTtlSeconds * 1000;
      try {
        this.cache.put(clave, JSON.stringify({
          id_usuario: String(datos.id_usuario),
          version_credenciales: Number(datos.version_credenciales),
          expira_en: nuevaExpiracion
        }), this.sessionTtlSeconds);
      } catch (e) {}
      return {
        id_usuario: String(valHit.id_usuario),
        nombre: String(valHit.nombre || ''),
        rol: String(valHit.rol || '').toUpperCase(),
        activo: true,
        version_credenciales: Number(valHit.version_credenciales || 1)
      };
    }

    const usuario = this._buscarPorId_(datos.id_usuario);
    if (!usuario || !_usuarioEstaActivo_(usuario)) {
      try { this.cache.remove(clave); } catch (e) {}
      try { this.cache.remove(claveVal); } catch (e) {}
      return null;
    }
    if (Number(usuario.version_credenciales || 1) !== Number(datos.version_credenciales || 0)) {
      try { this.cache.remove(clave); } catch (e) {}
      try { this.cache.remove(claveVal); } catch (e) {}
      return null;
    }

    // Renovación: cada uso vuelve a dejar la sesión con 6 horas por delante.
    const nuevaExpiracion = ahora + this.sessionTtlSeconds * 1000;
    try {
      this.cache.put(clave, JSON.stringify({
        id_usuario: String(datos.id_usuario),
        version_credenciales: Number(datos.version_credenciales),
        expira_en: nuevaExpiracion
      }), this.sessionTtlSeconds);
    } catch (e) {}

    const usuarioPub = this._usuarioPublico_(usuario);
    const valTtlMs = Math.min(this.validationCacheTtlSeconds * 1000, Math.max(1000, nuevaExpiracion - ahora));
    const valTtlSeg = Math.max(1, Math.min(60, Math.ceil(valTtlMs / 1000)));
    try {
      this.cache.put(claveVal, JSON.stringify({
        id_usuario: usuarioPub.id_usuario,
        nombre: usuarioPub.nombre,
        rol: usuarioPub.rol,
        activo: usuarioPub.activo,
        version_credenciales: usuarioPub.version_credenciales,
        sesiones_version: sesVer,
        cache_expira_en: ahora + valTtlMs
      }), valTtlSeg);
    } catch (e) {}

    return usuarioPub;
  }

  /**
   * Borra una sesión, invalida la caché de validación al instante (T-066)
   * y revoca el dispositivo si se indicó su token (T-087).
   * Solo sube SESIONES_VERSION si la sesión realmente existía en caché.
   *
   * @param {string} sesion
   * @param {string} [tokenDispositivo]
   * @returns {boolean}
   */
  salir(sesion, tokenDispositivo) {
    const idSesion = String(sesion || '').trim();
    const tokDisp = typeof tokenDispositivo === 'string' ? tokenDispositivo.trim() : '';
    let ok = false;
    if (idSesion && this.cache) {
      try {
        const claveSesion = this.prefijoCache + idSesion;
        const existia = Boolean(this.cache.get(claveSesion));
        if (existia) {
          const sesVer = this._leerSesionesVersion_();
          this.cache.remove(claveSesion);
          this.cache.remove(this._claveCacheValidacion_(idSesion, sesVer));
          this._subirSesionesVersion_();
        }
        ok = true;
      } catch (e) {
        ok = false;
      }
    }
    if (tokDisp) {
      try {
        const hash = _sha256Hex_(tokDisp);
        const previos = this._leerDispositivos_();
        const existeActivo = previos.some(d => _hashesIguales_(d.token_hash, hash) && !_dispositivoEstaRevocado_(d));
        if (existeActivo) {
          this._conBloqueo_(() => {
            const dispositivos = this._leerDispositivos_();
            const idx = dispositivos.findIndex(d => _hashesIguales_(d.token_hash, hash));
            if (idx >= 0 && !_dispositivoEstaRevocado_(dispositivos[idx])) {
              dispositivos[idx].revocado = true;
              this._guardarDispositivos_(dispositivos);
            }
          });
        }
      } catch (e) {}
    }
    return ok;
  }
}

/**
 * Sanea la descripción de un dispositivo antes de guardarla en DISPOSITIVOS (T-087 R1):
 * solo letras, números, espacios y . , - _ ( ) /; quita del principio todo lo que no sea
 * letra o número; máximo 100 caracteres; si queda vacía, 'Navegador'.
 *
 * @param {*} raw
 * @returns {string}
 */
function _sanearDescripcionDispositivo_(raw) {
  const texto = String(raw === null || raw === undefined ? '' : raw);
  const limpio = texto
    .replace(/[^\p{L}\p{N} .,\-_()/]/gu, '')
    .replace(/^[^\p{L}\p{N}]+/u, '')
    .trim()
    .slice(0, 100)
    .trim();
  return limpio || 'Navegador';
}

function _claveEsTemporal_(usuario) {
  if (!usuario) return false;
  const val = usuario.clave_temporal;
  if (val === true || val === 1) return true;
  const txt = String(val === undefined || val === null ? '' : val).trim().toUpperCase();
  return txt === 'SI' || txt === 'SÍ' || txt === 'TRUE' || txt === '1';
}

function _dispositivoEstaRevocado_(disp) {
  if (!disp) return true;
  const val = disp.revocado;
  if (val === true || val === 1) return true;
  const txt = String(val === undefined || val === null ? '' : val).trim().toUpperCase();
  return txt === 'SI' || txt === 'SÍ' || txt === 'TRUE' || txt === '1';
}

/**
 * Indica si una fila de USUARIOS está activa.
 * Considera inactivos false, 0, 'FALSE', 'NO' y variantes vacías explícitas.
 *
 * @param {Object} usuario
 * @returns {boolean}
 */
function _usuarioEstaActivo_(usuario) {
  if (!usuario) return false;
  const valor = usuario.activo;
  if (valor === false || valor === 0) return false;
  const texto = String(valor === undefined || valor === null ? '' : valor).trim().toUpperCase();
  if (!texto) return true; // Compatibilidad con filas antiguas sin columna.
  return texto !== 'FALSE' && texto !== 'NO' && texto !== '0';
}

/**
 * Convierte bloqueado_hasta en Date o null.
 *
 * @param {string|Date} valor
 * @returns {Date|null}
 */
function _fechaBloqueo_(valor) {
  if (!valor) return null;
  const fecha = valor instanceof Date ? valor : new Date(valor);
  return isNaN(fecha.getTime()) ? null : fecha;
}

/**
 * Construye un error de acceso con código de motivo y metadatos (T-042),
 * manteniendo el mensaje base compatible con las pruebas existentes.
 *
 * @param {string} errorCode
 * @param {Object} [extra]
 * @returns {Error}
 */
function _errorAcceso_(errorCode, extra) {
  const err = new Error('Credenciales no válidas');
  err.errorCode = errorCode;
  if (extra && typeof extra === 'object') {
    Object.keys(extra).forEach(function (k) {
      err[k] = extra[k];
    });
  }
  return err;
}

/**
 * Crea el servicio de acceso con las dependencias indicadas.
 *
 * @param {Object} [options]
 * @returns {ServicioAcceso}
 */
function crearServicioAcceso_(options) {
  return new ServicioAcceso(options || {});
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PERMISOS_API,
    ROLES_USUARIO,
    ServicioAcceso,
    crearServicioAcceso_,
    exigirPropietario_,
    exigirSesionApi_,
    ejecutarConContexto_,
    conContextoDePrueba_,
    usuarioActual_,
    idUsuarioActual_,
    rolActual_,
    rolAlcanza_,
    _opcionesEntrada_,
    _leerUrlApp_,
    _validarUrlApp_,
    _guardarUrlApp_,
    _sha256Hex_,
    _uuidSeguro_
  };
}
