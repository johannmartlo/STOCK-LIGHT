/**
 * STOCK-LIGHT — AgenteService.js (T-056a)
 *
 * Fontanería de Apps Script para el asistente «Pregúntale»:
 * - Llamada HTTP a la API de Anthropic vía UrlFetchApp (`llamarModelo_`).
 * - Configuración en ScriptProperties (clave ANTHROPIC_API_KEY, estado, modelo, tope, precios).
 * - Control de tope mensual de gasto (desde LOG_IA) y límite horario por usuario (en CacheService).
 * - Registro de auditoría y coste en la hoja LOG_IA (única hoja que se escribe, en bloque y bajo LockService).
 * - Progreso en CacheService consultable con `apiProgresoAgente(id)`.
 */

const AGENTE_SVC_MODS_NODE_ = (typeof module !== 'undefined' && module.exports) ? {
  nucleo: require('./AgenteNucleo'),
  herramientas: require('./HerramientasAgente'),
  repo: require('../Repository'),
  seguridad: require('../Seguridad'),
  fechas: require('../Fechas'),
  ids: require('../Ids')
} : null;

const AGENTE_API_URL_ = 'https://api.anthropic.com/v1/messages';
const AGENTE_ANTHROPIC_VERSION_ = '2023-06-01';
const AGENTE_MODELO_DEFECTO_ = 'claude-haiku-5-5';
const AGENTE_MODELOS_DISPONIBLES_ = [
  { id: 'claude-haiku-5-5', etiqueta: 'Haiku (rápido y económico)' },
  { id: 'claude-sonnet-5-5', etiqueta: 'Sonnet (más profundo)' }
];
const AGENTE_TOPE_DEFECTO_USD_ = 20;
const AGENTE_MAX_HORA_DEFECTO_ = 60;
const AGENTE_PRECIOS_DEFECTO_ = {
  'claude-haiku-5-5': { entrada: 0.10, salida: 0.50 },
  'claude-sonnet-5-5': { entrada: 2, salida: 10 },
  haiku: { entrada: 0.10, salida: 0.50 },
  sonnet: { entrada: 2, salida: 10 }
};

function _agenteResolverProps_(propsInyectadas) {
  if (propsInyectadas && typeof propsInyectadas.getProperty === 'function') {
    return propsInyectadas;
  }
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      return PropertiesService.getScriptProperties();
    }
  } catch (e) {}
  return null;
}

function _agenteResolverCache_(cacheInyectada) {
  if (cacheInyectada !== undefined && cacheInyectada !== null) {
    return cacheInyectada;
  }
  try {
    if (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function') {
      return CacheService.getScriptCache();
    }
  } catch (e) {}
  return null;
}

function _agenteResolverLock_(lockInyectado) {
  if (lockInyectado !== undefined && lockInyectado !== null) {
    return lockInyectado;
  }
  try {
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      return LockService.getScriptLock();
    }
  } catch (e) {}
  return null;
}

function _agenteResolverUrlFetch_(urlFetchInyectado) {
  if (urlFetchInyectado && typeof urlFetchInyectado.fetch === 'function') {
    return urlFetchInyectado;
  }
  if (typeof UrlFetchApp !== 'undefined' && UrlFetchApp && typeof UrlFetchApp.fetch === 'function') {
    return UrlFetchApp;
  }
  return null;
}

function _agenteLogTecnico_(mensaje) {
  try {
    if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
      Logger.log('[AgenteService] ' + String(mensaje || ''));
    } else if (typeof console !== 'undefined' && typeof console.error === 'function') {
      console.error('[AgenteService]', String(mensaje || ''));
    }
  } catch (e) {}
}

function _agenteSanitizarSinClave_(texto, apiKey) {
  const s = String(texto === null || texto === undefined ? '' : texto);
  const clave = String(apiKey || '').trim();
  if (!clave || clave.length < 4) return s;
  return s.split(clave).join('[CLAVE_OCULTA]');
}

function _agenteEsSi_(valor) {
  const s = String(valor === null || valor === undefined ? '' : valor).trim().toUpperCase();
  return s === 'SI' || s === 'SÍ' || s === 'TRUE' || s === '1';
}

function _agenteNuevoId_(prefijo) {
  if (typeof nuevoId === 'function') return nuevoId(prefijo);
  if (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.ids && typeof AGENTE_SVC_MODS_NODE_.ids.nuevoId === 'function') {
    return AGENTE_SVC_MODS_NODE_.ids.nuevoId(prefijo);
  }
  return `${prefijo}-${Math.random().toString(36).slice(2, 10)}`;
}

function _agenteUsuarioActual_() {
  if (typeof usuarioActual_ === 'function') return usuarioActual_();
  if (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.seguridad && typeof AGENTE_SVC_MODS_NODE_.seguridad.usuarioActual_ === 'function') {
    return AGENTE_SVC_MODS_NODE_.seguridad.usuarioActual_();
  }
  return 'SIN_IDENTIFICAR';
}

function _agenteRolActual_() {
  if (typeof rolActual_ === 'function') return rolActual_();
  if (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.seguridad && typeof AGENTE_SVC_MODS_NODE_.seguridad.rolActual_ === 'function') {
    return AGENTE_SVC_MODS_NODE_.seguridad.rolActual_();
  }
  return '';
}

function _agenteRelojValido_(reloj) {
  if (typeof reloj === 'function') return reloj;
  if (reloj instanceof Date && !isNaN(reloj.getTime())) return reloj;
  return null;
}

function _agenteHoyMes_(reloj) {
  const relojValido = _agenteRelojValido_(reloj);
  let iso = '';
  const hoyFn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.fechas ? AGENTE_SVC_MODS_NODE_.fechas.hoyMadrid : null);
  if (hoyFn) {
    iso = hoyFn(relojValido || undefined);
  } else {
    const d = _agenteAhoraDate_(relojValido);
    iso = d.toISOString().slice(0, 10);
  }
  return String(iso || '').slice(0, 7);
}

function _agenteAhoraDate_(reloj) {
  const relojValido = _agenteRelojValido_(reloj);
  if (!relojValido) return new Date();
  const val = typeof relojValido === 'function' ? relojValido() : relojValido;
  const d = val instanceof Date ? val : new Date(val);
  return isNaN(d.getTime()) ? new Date() : d;
}

/**
 * Lee y parsea la tabla de precios de AGENTE_PRECIOS (USD por millón de tokens).
 * @param {string|Object|null} rawPrecios
 * @returns {Object}
 */
function parsearPreciosAgente_(rawPrecios) {
  const base = Object.assign({}, AGENTE_PRECIOS_DEFECTO_);
  if (!rawPrecios) return base;
  let parsed = rawPrecios;
  if (typeof rawPrecios === 'string') {
    try {
      parsed = JSON.parse(rawPrecios);
    } catch (e) {
      return base;
    }
  }
  if (!parsed || typeof parsed !== 'object') return base;
  for (const clave of Object.keys(parsed)) {
    const item = parsed[clave];
    if (!item || typeof item !== 'object') continue;
    const entrada = Number(item.entrada !== undefined ? item.entrada : item.input);
    const salida = Number(item.salida !== undefined ? item.salida : item.output);
    if (Number.isFinite(entrada) && entrada >= 0 && Number.isFinite(salida) && salida >= 0) {
      base[String(clave).trim()] = { entrada, salida };
    }
  }
  return base;
}

/**
 * Calcula el coste en USD a partir de tokens y la tabla de precios.
 * @param {string} modelo
 * @param {number} tokensEntrada
 * @param {number} tokensSalida
 * @param {Object|string|null} [precios]
 * @returns {number}
 */
function calcularCosteAgente_(modelo, tokensEntrada, tokensSalida, precios) {
  const tabla = parsearPreciosAgente_(precios);
  const mod = String(modelo || AGENTE_MODELO_DEFECTO_).trim();
  const modLower = mod.toLowerCase();
  let tarifa = tabla[mod] || tabla[modLower];
  if (!tarifa) {
    if (modLower.includes('sonnet')) tarifa = tabla.sonnet || AGENTE_PRECIOS_DEFECTO_.sonnet;
    else tarifa = tabla.haiku || AGENTE_PRECIOS_DEFECTO_.haiku;
  }
  const ent = Math.max(0, Number(tokensEntrada) || 0);
  const sal = Math.max(0, Number(tokensSalida) || 0);
  const usd = ((ent * tarifa.entrada) + (sal * tarifa.salida)) / 1000000;
  return Math.round((usd + Number.EPSILON) * 1e6) / 1e6;
}

/**
 * Traduce un código HTTP de la API externa a un mensaje legible para personas.
 * @param {number} status
 * @returns {string}
 */
function mensajeErrorHttpAgente_(status) {
  const code = Number(status || 0);
  if (code === 401) return 'La clave de la IA no es válida.';
  if (code === 429 || code === 529) return 'La IA está ocupada, prueba en un momento.';
  return 'La IA no ha podido contestar.';
}

/**
 * Llama a la API de mensajes de Anthropic usando UrlFetchApp (inyectable para pruebas).
 * La clave siempre se lee de ScriptProperties (`ANTHROPIC_API_KEY`) y nunca se devuelve ni registra.
 *
 * @param {Object} payload - `{ model?, system, messages, tools, max_tokens }`
 * @param {Object} [options={}]
 * @returns {Object} Respuesta JSON de la API
 */
function llamarModelo_(payload, options = {}) {
  const opts = options || {};
  const props = _agenteResolverProps_(opts.propertiesService);
  const apiKey = props && typeof props.getProperty === 'function'
    ? String(props.getProperty('ANTHROPIC_API_KEY') || '').trim()
    : '';

  if (!apiKey) {
    const errClave = new Error('La clave de la IA no es válida.');
    errClave.httpStatus = 401;
    errClave.mensajePersona = 'La clave de la IA no es válida.';
    errClave.detalleTecnico = 'ANTHROPIC_API_KEY ausente en ScriptProperties';
    throw errClave;
  }

  const urlFetch = _agenteResolverUrlFetch_(opts.urlFetchApp);
  if (!urlFetch) {
    const errEnv = new Error('La IA no ha podido contestar.');
    errEnv.httpStatus = 0;
    errEnv.mensajePersona = 'La IA no ha podido contestar.';
    errEnv.detalleTecnico = 'UrlFetchApp no disponible en este entorno';
    throw errEnv;
  }

  const modeloDef = (props && typeof props.getProperty === 'function' && String(props.getProperty('AGENTE_MODELO') || '').trim())
    || AGENTE_MODELO_DEFECTO_;
  const cuerpo = Object.assign({ model: modeloDef }, payload || {});
  if (!cuerpo.model) cuerpo.model = modeloDef;

  let respuestaHttp;
  try {
    respuestaHttp = urlFetch.fetch(AGENTE_API_URL_, {
      method: 'post',
      contentType: 'application/json',
      headers: {
        'x-api-key': apiKey,
        'anthropic-version': AGENTE_ANTHROPIC_VERSION_
      },
      payload: JSON.stringify(cuerpo),
      muteHttpExceptions: true
    });
  } catch (errRed) {
    const detalle = _agenteSanitizarSinClave_(errRed && errRed.message ? errRed.message : String(errRed), apiKey);
    _agenteLogTecnico_('Error de red en llamarModelo_: ' + detalle);
    const err = new Error('La IA no ha podido contestar.');
    err.httpStatus = 0;
    err.mensajePersona = 'La IA no ha podido contestar.';
    err.detalleTecnico = 'NETWORK_ERROR: ' + detalle;
    throw err;
  }

  const code = typeof respuestaHttp.getResponseCode === 'function' ? Number(respuestaHttp.getResponseCode()) : 0;
  const textoResp = typeof respuestaHttp.getContentText === 'function' ? String(respuestaHttp.getContentText() || '') : '';

  if (code < 200 || code >= 300) {
    const mensajePersona = mensajeErrorHttpAgente_(code);
    const detalleSeguro = _agenteSanitizarSinClave_(textoResp.slice(0, 400), apiKey);
    _agenteLogTecnico_(`HTTP ${code}: ${detalleSeguro}`);
    const errHttp = new Error(mensajePersona);
    errHttp.httpStatus = code;
    errHttp.mensajePersona = mensajePersona;
    errHttp.detalleTecnico = `HTTP_${code}: ${detalleSeguro || 'sin detalle'}`;
    throw errHttp;
  }

  try {
    return JSON.parse(textoResp);
  } catch (errJson) {
    const detalleJson = _agenteSanitizarSinClave_(errJson && errJson.message ? errJson.message : String(errJson), apiKey);
    _agenteLogTecnico_('JSON inválido de la API: ' + detalleJson);
    const err = new Error('La IA no ha podido contestar.');
    err.httpStatus = code;
    err.mensajePersona = 'La IA no ha podido contestar.';
    err.detalleTecnico = 'JSON_PARSE_ERROR: ' + detalleJson;
    throw err;
  }
}

class AgenteService {
  constructor(options = {}) {
    const opts = options || {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.repo ? AGENTE_SVC_MODS_NODE_.repo.SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass() : null);
    if (!this.repo) {
      throw new Error('SheetsRepository no está disponible en AgenteService.');
    }
    this.propertiesService = _agenteResolverProps_(opts.propertiesService);
    this.cacheService = _agenteResolverCache_(opts.cacheService);
    this.lockService = _agenteResolverLock_(opts.lockService);
    this.urlFetchApp = opts.urlFetchApp || null;
    this.reloj = _agenteRelojValido_(opts.reloj !== undefined ? opts.reloj : opts.clock);
    this.limites = opts.limites || null;

    const HerrClass = typeof HerramientasAgente !== 'undefined'
      ? HerramientasAgente
      : (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.herramientas ? AGENTE_SVC_MODS_NODE_.herramientas.HerramientasAgente : null);
    this.herramientas = opts.herramientas || (HerrClass ? new HerrClass({
      repository: this.repo,
      cacheService: this.cacheService,
      reloj: this.reloj,
      catalogoService: opts.catalogoService,
      inicioService: opts.inicioService,
      fichaVariedadService: opts.fichaVariedadService,
      operacionesService: opts.operacionesService,
      pendientesService: opts.pendientesService,
      cierreService: opts.cierreService,
      recetasService: opts.recetasService,
      movementService: opts.movementService,
      configCatalogo: opts.configCatalogo
    }) : null);
  }

  _prop_(clave, defecto) {
    if (!this.propertiesService || typeof this.propertiesService.getProperty !== 'function') {
      return defecto;
    }
    try {
      const val = this.propertiesService.getProperty(clave);
      if (val === null || val === undefined || String(val).trim() === '') return defecto;
      return String(val).trim();
    } catch (e) {
      return defecto;
    }
  }

  _leerConfig_() {
    const activo = _agenteEsSi_(this._prop_('AGENTE_ACTIVO', 'NO'));
    const modelo = this._prop_('AGENTE_MODELO', AGENTE_MODELO_DEFECTO_);
    const topeRaw = Number(this._prop_('AGENTE_TOPE_USD_MES', String(AGENTE_TOPE_DEFECTO_USD_)));
    const tope = Number.isFinite(topeRaw) && topeRaw >= 0 ? topeRaw : AGENTE_TOPE_DEFECTO_USD_;
    const maxHoraRaw = Number(this._prop_('AGENTE_MAX_PREGUNTAS_HORA', String(AGENTE_MAX_HORA_DEFECTO_)));
    const maxHora = Number.isFinite(maxHoraRaw) && maxHoraRaw > 0 ? Math.floor(maxHoraRaw) : AGENTE_MAX_HORA_DEFECTO_;
    const precios = parsearPreciosAgente_(this._prop_('AGENTE_PRECIOS', ''));
    const apiKey = this._prop_('ANTHROPIC_API_KEY', '');
    return {
      activo,
      tiene_clave: Boolean(apiKey),
      _apiKey: apiKey,
      modelo,
      tope_usd_mes: tope,
      max_preguntas_hora: maxHora,
      precios
    };
  }

  _leerLogIa_() {
    try {
      const ss = this.repo.getSpreadsheet();
      if (!ss || !ss.getSheetByName('LOG_IA')) return [];
      return this.repo.readTable('LOG_IA') || [];
    } catch (e) {
      return [];
    }
  }

  _resumenMesLog_() {
    const mesActual = _agenteHoyMes_(this.reloj);
    const filas = this._leerLogIa_();
    let gastoMes = 0;
    let preguntasMes = 0;
    for (const f of filas) {
      if (!f) continue;
      const fh = String(f.fecha_hora || '').trim();
      if (!fh.startsWith(mesActual)) continue;
      preguntasMes++;
      const c = Number(f.coste_usd || 0);
      if (Number.isFinite(c) && c > 0) gastoMes += c;
    }
    return {
      mes: mesActual,
      gasto_mes_usd: Math.round((gastoMes + Number.EPSILON) * 1e6) / 1e6,
      preguntas_mes: preguntasMes
    };
  }

  _conBloqueo_(fn) {
    const lock = this.lockService;
    if (!lock) return fn();
    let adquirido = false;
    try {
      if (typeof lock.waitLock === 'function') {
        lock.waitLock(30000);
        adquirido = true;
      } else if (typeof lock.tryLock === 'function') {
        adquirido = lock.tryLock(30000);
        if (!adquirido) throw new Error('No se pudo obtener el bloqueo para LOG_IA.');
      }
      return fn();
    } finally {
      if (adquirido && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  _asegurarHojaLogIa_() {
    const ss = this.repo.getSpreadsheet();
    if (!ss) return false;
    let sheet = ss.getSheetByName('LOG_IA');
    if (sheet) return true;
    const schema = (typeof SCHEMA_DEFINITIONS !== 'undefined' && SCHEMA_DEFINITIONS.LOG_IA)
      ? SCHEMA_DEFINITIONS.LOG_IA
      : (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.repo && AGENTE_SVC_MODS_NODE_.repo.SCHEMA_DEFINITIONS
        ? AGENTE_SVC_MODS_NODE_.repo.SCHEMA_DEFINITIONS.LOG_IA
        : ['fecha_hora', 'usuario', 'rol', 'pregunta', 'respuesta', 'herramientas', 'vueltas', 'tokens_entrada', 'tokens_salida', 'coste_usd', 'modelo', 'duracion_ms', 'error']);
    sheet = ss.insertSheet('LOG_IA');
    sheet.getRange(1, 1, 1, schema.length).setValues([schema]);
    if (typeof sheet.setFrozenRows === 'function') sheet.setFrozenRows(1);
    return true;
  }

  _registrarLogIa_(registro, apiKey) {
    const fila = {
      fecha_hora: registro.fecha_hora || _agenteAhoraDate_(this.reloj).toISOString(),
      usuario: String(registro.usuario || ''),
      rol: String(registro.rol || ''),
      pregunta: _agenteSanitizarSinClave_(String(registro.pregunta || '').slice(0, 500), apiKey),
      respuesta: _agenteSanitizarSinClave_(String(registro.respuesta || '').slice(0, 1000), apiKey),
      herramientas: Array.isArray(registro.herramientas) ? registro.herramientas.join(', ') : String(registro.herramientas || ''),
      vueltas: Number(registro.vueltas || 0),
      tokens_entrada: Number(registro.tokens_entrada || 0),
      tokens_salida: Number(registro.tokens_salida || 0),
      coste_usd: Number(registro.coste_usd || 0),
      modelo: String(registro.modelo || ''),
      duracion_ms: Math.max(0, Math.round(Number(registro.duracion_ms || 0))),
      error: _agenteSanitizarSinClave_(String(registro.error || '').slice(0, 500), apiKey)
    };
    this._conBloqueo_(() => {
      this._asegurarHojaLogIa_();
      this.repo.appendRecords('LOG_IA', [fila]);
    });
    return fila;
  }

  _claveProgreso_(id) {
    return 'SL_AGENTE_PROG_' + String(id || '').trim();
  }

  _guardarProgreso_(id, estado, paso, extra) {
    if (!id || !this.cacheService || typeof this.cacheService.put !== 'function') return;
    try {
      const payload = Object.assign({
        id: String(id),
        estado: String(estado || 'pensando'),
        paso: String(paso || ''),
        actualizado_en: _agenteAhoraDate_(this.reloj).toISOString()
      }, extra || {});
      this.cacheService.put(this._claveProgreso_(id), JSON.stringify(payload), 180);
    } catch (e) {}
  }

  obtenerProgreso(id) {
    const idLimpio = String(id === null || id === undefined ? '' : id).trim();
    if (!idLimpio) return { id: '', estado: 'sin_datos', paso: '' };
    if (!this.cacheService || typeof this.cacheService.get !== 'function') {
      return { id: idLimpio, estado: 'sin_datos', paso: '' };
    }
    try {
      const raw = this.cacheService.get(this._claveProgreso_(idLimpio));
      if (!raw) return { id: idLimpio, estado: 'sin_datos', paso: '' };
      return JSON.parse(raw);
    } catch (e) {
      return { id: idLimpio, estado: 'sin_datos', paso: '' };
    }
  }

  _claveLimiteHora_(usuario) {
    const ahora = _agenteAhoraDate_(this.reloj);
    const bucket = ahora.toISOString().slice(0, 13); // YYYY-MM-DDTHH
    const usr = String(usuario || 'ANON').trim().toUpperCase().replace(/[^A-Z0-9_.-]/g, '_').slice(0, 40);
    return `SL_AGENTE_H_${usr}_${bucket}`;
  }

  _comprobarYContarHora_(usuario, maxHora) {
    if (!this.cacheService || typeof this.cacheService.get !== 'function' || typeof this.cacheService.put !== 'function') {
      return { permitido: true, usadas: 0 };
    }
    const clave = this._claveLimiteHora_(usuario);
    let actual = 0;
    try {
      const raw = this.cacheService.get(clave);
      actual = raw ? Math.max(0, parseInt(raw, 10) || 0) : 0;
    } catch (e) {
      actual = 0;
    }
    if (actual >= maxHora) {
      return { permitido: false, usadas: actual };
    }
    try {
      this.cacheService.put(clave, String(actual + 1), 3600);
    } catch (e) {}
    return { permitido: true, usadas: actual + 1 };
  }

  /**
   * Estado del asistente para Ajustes (solo propietario / ADMIN).
   * Nunca devuelve la clave de la API.
   */
  obtenerEstado() {
    const cfg = this._leerConfig_();
    const mes = this._resumenMesLog_();
    return {
      activo: cfg.activo,
      tiene_clave: cfg.tiene_clave,
      modelo: cfg.modelo,
      modelos_disponibles: AGENTE_MODELOS_DISPONIBLES_.slice(),
      tope_usd_mes: cfg.tope_usd_mes,
      gasto_mes_usd: mes.gasto_mes_usd,
      preguntas_mes: mes.preguntas_mes,
      max_preguntas_hora: cfg.max_preguntas_hora,
      mes: mes.mes
    };
  }

  /**
   * Configura activo, modelo y tope mensual (solo propietario / ADMIN).
   * La clave de la API nunca se acepta ni guarda desde aquí.
   *
   * @param {{ activo?: boolean|string, modelo?: string, tope?: number, tope_usd_mes?: number }} config
   */
  configurar(config) {
    const datos = config && typeof config === 'object' ? config : {};
    if (!this.propertiesService || typeof this.propertiesService.setProperty !== 'function') {
      throw new Error('PropertiesService no está disponible para configurar el asistente.');
    }

    if (datos.activo !== undefined) {
      const valActivo = (datos.activo === true || _agenteEsSi_(datos.activo)) ? 'SI' : 'NO';
      this.propertiesService.setProperty('AGENTE_ACTIVO', valActivo);
    }

    if (datos.modelo !== undefined) {
      const mod = String(datos.modelo || '').trim();
      const permitidos = AGENTE_MODELOS_DISPONIBLES_.map(m => m.id);
      if (!mod || !permitidos.includes(mod)) {
        throw new Error('Modelo no permitido');
      }
      this.propertiesService.setProperty('AGENTE_MODELO', mod);
    }

    const topeEntrada = datos.tope !== undefined ? datos.tope : datos.tope_usd_mes;
    if (topeEntrada !== undefined) {
      const num = Number(topeEntrada);
      if (!Number.isFinite(num) || num < 0) {
        throw new Error('El tope mensual debe ser un número mayor o igual que 0.');
      }
      this.propertiesService.setProperty('AGENTE_TOPE_USD_MES', String(num));
    }

    return this.obtenerEstado();
  }

  /**
   * Ejecuta una pregunta del usuario contra el agente de solo lectura.
   *
   * @param {string} pregunta
   * @param {Array<Object>} [historial=[]]
   * @param {Object} [options={}]
   * @returns {Object}
   */
  preguntar(pregunta, historial = [], options = {}) {
    const opts = options || {};
    const cfg = this._leerConfig_();
    const idPregunta = String(opts.id_pregunta || _agenteNuevoId_('IA')).trim();
    const textoPregunta = String(pregunta === null || pregunta === undefined ? '' : pregunta).trim().slice(0, 1000);

    if (!cfg.activo || !cfg.tiene_clave) {
      return {
        desactivado: true,
        texto: 'El asistente no está activado',
        fuentes: [],
        id_pregunta: idPregunta
      };
    }

    if (!textoPregunta) {
      return {
        texto: 'Escribe una pregunta para el asistente.',
        fuentes: [],
        coste_usd: 0,
        aviso: 'Pregunta vacía.',
        id_pregunta: idPregunta
      };
    }

    const usuario = _agenteUsuarioActual_();
    const rol = _agenteRolActual_();
    const inicioMs = _agenteAhoraDate_(this.reloj).getTime();

    // 1. Comprobar tope mensual de gasto (sin llamar a la API)
    const resumenMes = this._resumenMesLog_();
    if (resumenMes.gasto_mes_usd >= cfg.tope_usd_mes) {
      const avisoTope = 'Se ha alcanzado el tope de gasto de este mes.';
      this._guardarProgreso_(idPregunta, 'listo', avisoTope);
      return {
        texto: avisoTope,
        fuentes: [],
        coste_usd: 0,
        aviso: avisoTope,
        tope_alcanzado: true,
        id_pregunta: idPregunta
      };
    }

    // 2. Comprobar límite horario por usuario (sin llamar a la API)
    const controlHora = this._comprobarYContarHora_(usuario, cfg.max_preguntas_hora);
    if (!controlHora.permitido) {
      const avisoHora = `Has alcanzado el límite de ${cfg.max_preguntas_hora} preguntas por hora. Prueba en un rato.`;
      this._guardarProgreso_(idPregunta, 'listo', avisoHora);
      return {
        texto: avisoHora,
        fuentes: [],
        coste_usd: 0,
        aviso: avisoHora,
        limite_hora: true,
        id_pregunta: idPregunta
      };
    }

    const ejecutarConvFn = typeof ejecutarConversacion_ === 'function'
      ? ejecutarConversacion_
      : (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.nucleo ? AGENTE_SVC_MODS_NODE_.nucleo.ejecutarConversacion_ : null);
    if (!ejecutarConvFn) {
      throw new Error('AgenteNucleo no está disponible.');
    }

    const etiquetaProgFn = typeof etiquetaProgresoHerramienta_ === 'function'
      ? etiquetaProgresoHerramienta_
      : (AGENTE_SVC_MODS_NODE_ && AGENTE_SVC_MODS_NODE_.herramientas ? AGENTE_SVC_MODS_NODE_.herramientas.etiquetaProgresoHerramienta_ : () => 'Consultando…');

    this._guardarProgreso_(idPregunta, 'pensando', 'Pensando la consulta…');

    try {
      const resConv = ejecutarConvFn({
        pregunta: textoPregunta,
        historial,
        limites: opts.limites || this.limites || undefined,
        ahoraMs: opts.ahoraMs || (this.reloj ? () => _agenteAhoraDate_(this.reloj).getTime() : undefined),
        onProgreso: (ev) => {
          if (ev && ev.fase === 'herramienta' && ev.herramienta) {
            this._guardarProgreso_(idPregunta, 'herramienta', etiquetaProgFn(ev.herramienta), {
              herramienta: ev.herramienta,
              vuelta: ev.vuelta
            });
          } else if (ev && ev.fase === 'modelo') {
            this._guardarProgreso_(idPregunta, 'pensando', ev.vuelta > 1 ? 'Preparando la respuesta…' : 'Pensando la consulta…', {
              vuelta: ev.vuelta
            });
          }
        },
        llamarModelo: (payload) => llamarModelo_(
          Object.assign({ model: cfg.modelo }, payload),
          { propertiesService: this.propertiesService, urlFetchApp: this.urlFetchApp }
        ),
        ejecutarHerramienta: (nombre, input) => this.herramientas.ejecutar(nombre, input)
      });

      const duracionMs = Math.max(0, _agenteAhoraDate_(this.reloj).getTime() - inicioMs);
      const modeloUsado = resConv.modelo || cfg.modelo;
      const costeUsd = calcularCosteAgente_(modeloUsado, resConv.tokens_entrada, resConv.tokens_salida, cfg.precios);
      const textoSeguro = _agenteSanitizarSinClave_(resConv.texto, cfg._apiKey);

      this._registrarLogIa_({
        fecha_hora: _agenteAhoraDate_(this.reloj).toISOString(),
        usuario,
        rol,
        pregunta: textoPregunta,
        respuesta: textoSeguro,
        herramientas: resConv.herramientas_usadas,
        vueltas: resConv.vueltas,
        tokens_entrada: resConv.tokens_entrada,
        tokens_salida: resConv.tokens_salida,
        coste_usd: costeUsd,
        modelo: modeloUsado,
        duracion_ms: duracionMs,
        error: resConv.limite_alcanzado ? 'LIMITE_CONVERSACION' : ''
      }, cfg._apiKey);

      this._guardarProgreso_(idPregunta, 'listo', 'Listo');

      const salida = {
        texto: textoSeguro,
        fuentes: Array.isArray(resConv.fuentes) ? resConv.fuentes : [],
        herramientas_usadas: Array.isArray(resConv.herramientas_usadas) ? resConv.herramientas_usadas : [],
        vueltas: Number(resConv.vueltas || 0),
        coste_usd: costeUsd,
        modelo: modeloUsado,
        id_pregunta: idPregunta
      };
      if (resConv.aviso) salida.aviso = _agenteSanitizarSinClave_(resConv.aviso, cfg._apiKey);
      return salida;
    } catch (err) {
      const duracionMs = Math.max(0, _agenteAhoraDate_(this.reloj).getTime() - inicioMs);
      const mensajePersona = _agenteSanitizarSinClave_(
        (err && err.mensajePersona) || 'La IA no ha podido contestar.',
        cfg._apiKey
      );
      const detalleError = _agenteSanitizarSinClave_(
        (err && (err.detalleTecnico || err.message)) || String(err),
        cfg._apiKey
      );

      this._registrarLogIa_({
        fecha_hora: _agenteAhoraDate_(this.reloj).toISOString(),
        usuario,
        rol,
        pregunta: textoPregunta,
        respuesta: '',
        herramientas: [],
        vueltas: 0,
        tokens_entrada: 0,
        tokens_salida: 0,
        coste_usd: 0,
        modelo: cfg.modelo,
        duracion_ms: duracionMs,
        error: detalleError
      }, cfg._apiKey);

      this._guardarProgreso_(idPregunta, 'error', mensajePersona);

      return {
        texto: mensajePersona,
        fuentes: [],
        coste_usd: 0,
        aviso: mensajePersona,
        error: true,
        id_pregunta: idPregunta
      };
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    AgenteService,
    AGENTE_API_URL_,
    AGENTE_MODELO_DEFECTO_,
    AGENTE_MODELOS_DISPONIBLES_,
    AGENTE_TOPE_DEFECTO_USD_,
    AGENTE_MAX_HORA_DEFECTO_,
    AGENTE_PRECIOS_DEFECTO_,
    parsearPreciosAgente_,
    calcularCosteAgente_,
    mensajeErrorHttpAgente_,
    llamarModelo_
  };
}
