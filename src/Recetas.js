/**
 * STOCK-LIGHT — Recetas.js (T-055)
 *
 * Gestión de recetas de confección y envases equivalentes:
 * - Hoja RECETAS (id_receta, destino_articulo, destino_envase, modo, origenes,
 *   rendimiento, activa, desde, notas, actualizado_por, actualizado_en).
 * - Modos soportados: FIJO, PREGUNTAR, EQUIVALENTE.
 * - Compatibilidad: una combinación con CONFECCION = BAJO_PEDIDO en el catálogo
 *   y sin receta propia se trata como PREGUNTAR con rendimiento 1.
 *
 * Las funciones auxiliares terminan en `_` para no ampliar la superficie pública
 * de Google Apps Script (T-023). Sin campos estáticos ni privados de clase (T-045b).
 */

if (typeof require !== 'undefined') {
  try {
    const idsMod = require('./Ids');
    global.nuevoId = global.nuevoId || idsMod.nuevoId;
  } catch (e) {}
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const fechasMod = require('./Fechas');
    global.hoyMadrid = global.hoyMadrid || fechasMod.hoyMadrid;
    global.normalizarFechaNegocio = global.normalizarFechaNegocio || fechasMod.normalizarFechaNegocio;
  } catch (e) {}
  try {
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
  } catch (e) {}
  try {
    const catMod = require('./CatalogoService');
    global.CatalogoService = global.CatalogoService || catMod.CatalogoService;
  } catch (e) {}
}

const MODOS_RECETA_ = new Set(['FIJO', 'PREGUNTAR', 'EQUIVALENTE']);
const REPARTOS_RECETA_ = new Set(['PRIORIDAD', 'DISPONIBILIDAD']);
const ORIGEN_NO_CONTROLADO_ = '*NO_CONTROLADO*';

function _normReceta_(texto) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _fechaReceta_(valor, defecto = '') {
  if (valor === undefined || valor === null || valor === '') return defecto;
  const normFn = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (typeof global !== 'undefined' && typeof global.normalizarFechaNegocio === 'function' ? global.normalizarFechaNegocio : null);
  if (typeof normFn === 'function') {
    try {
      return normFn(valor);
    } catch (e) {}
  }
  const s = String(valor).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : defecto;
}

function _hoyReceta_(reloj) {
  const hoyFn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (typeof global !== 'undefined' && typeof global.hoyMadrid === 'function' ? global.hoyMadrid : null);
  if (typeof hoyFn === 'function') return hoyFn(reloj);
  const d = typeof reloj === 'function' ? new Date(reloj()) : (reloj ? new Date(reloj) : new Date());
  return isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
}

function _esRecetaActiva_(valor) {
  if (valor === undefined || valor === null || valor === '') return true;
  if (typeof valor === 'boolean') return valor;
  const s = String(valor).trim().toUpperCase();
  return s !== 'FALSE' && s !== 'NO' && s !== '0' && s !== 'INACTIVA';
}

function _nuevoIdReceta_(prefijo) {
  const fn = typeof nuevoId === 'function'
    ? nuevoId
    : (typeof global !== 'undefined' && typeof global.nuevoId === 'function' ? global.nuevoId : null);
  if (typeof fn === 'function') return fn(prefijo);
  throw new Error('nuevoId no está disponible en Recetas.js');
}

/**
 * Parsea la columna `origenes` (JSON o array) a objetos normalizados `{ articulo, envase, prioridad }`.
 * @param {string|Array<Object>} raw
 * @param {string} [articuloDefecto='']
 * @returns {Array<{ articulo: string, envase: string, prioridad: number }>}
 * @private
 */
function _parsearOrigenesReceta_(raw, articuloDefecto = '') {
  let lista = [];
  if (Array.isArray(raw)) {
    lista = raw;
  } else if (typeof raw === 'string' && raw.trim() !== '') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) lista = parsed;
    } catch (e) {
      lista = [];
    }
  }
  const normalizados = [];
  for (let i = 0; i < lista.length; i++) {
    const item = lista[i];
    if (!item || typeof item !== 'object') continue;
    const articulo = _normReceta_(item.articulo !== undefined ? item.articulo : (item.codigo_articulo !== undefined ? item.codigo_articulo : articuloDefecto));
    const envase = _normReceta_(item.envase !== undefined ? item.envase : (item.codigo_envase !== undefined ? item.codigo_envase : ''));
    const prioNum = Number(item.prioridad);
    const prioridad = Number.isFinite(prioNum) && prioNum > 0 ? Math.round(prioNum) : (i + 1);
    const origNorm = { articulo, envase, prioridad };
    if (item.rendimiento !== undefined && item.rendimiento !== null && String(item.rendimiento).trim() !== '') {
      const rendOrig = Number(item.rendimiento);
      if (Number.isFinite(rendOrig) && rendOrig > 0) {
        origNorm.rendimiento = rendOrig;
      }
    }
    normalizados.push(origNorm);
  }
  normalizados.sort((a, b) => a.prioridad - b.prioridad);
  return normalizados;
}

/**
 * Hidrata una fila de la hoja RECETAS a objeto estructurado.
 * @param {Object} fila
 * @returns {Object}
 * @private
 */
function _hidratarReceta_(fila) {
  const destArt = _normReceta_(fila && fila.destino_articulo);
  const destEnv = _normReceta_(fila && fila.destino_envase);
  const modo = String((fila && fila.modo) || '').trim().toUpperCase();
  const repartoRaw = String((fila && fila.reparto) || '').trim().toUpperCase();
  const reparto = repartoRaw === 'DISPONIBILIDAD' ? 'DISPONIBILIDAD' : 'PRIORIDAD';
  const rendNum = Number(fila && fila.rendimiento !== undefined && fila.rendimiento !== '' ? fila.rendimiento : 1);
  const rendimiento = Number.isFinite(rendNum) && rendNum > 0 ? rendNum : 1;
  return {
    id_receta: String((fila && fila.id_receta) || '').trim(),
    destino_articulo: destArt,
    destino_envase: destEnv,
    modo,
    reparto,
    origenes: _parsearOrigenesReceta_(fila && fila.origenes, modo === 'EQUIVALENTE' ? destArt : ''),
    rendimiento,
    activa: _esRecetaActiva_(fila && fila.activa),
    desde: _fechaReceta_(fila && fila.desde, ''),
    notas: String((fila && fila.notas) || '').trim(),
    actualizado_por: String((fila && fila.actualizado_por) || '').trim(),
    actualizado_en: String((fila && fila.actualizado_en) || '').trim()
  };
}

/**
 * Valida una receta antes de guardarla. Lanza Error descriptivo si incumple alguna regla (T-055 A2).
 * @param {Object} receta
 * @param {Array<Object>} existentes
 * @param {string} fechaDefecto
 * @returns {Object} Receta normalizada lista para persistir
 * @private
 */
function validarRecetaPura_(receta, existentes = [], fechaDefecto = '') {
  if (!receta || typeof receta !== 'object') {
    throw new Error('Receta inválida: se requiere un objeto de receta.');
  }

  const destArt = _normReceta_(receta.destino_articulo !== undefined ? receta.destino_articulo : receta.articulo);
  const destEnv = _normReceta_(receta.destino_envase !== undefined ? receta.destino_envase : receta.envase);
  if (!destArt || !destEnv) {
    throw new Error('La receta requiere destino_articulo y destino_envase.');
  }

  const modo = String(receta.modo || '').trim().toUpperCase();
  if (!MODOS_RECETA_.has(modo)) {
    throw new Error(`Modo de receta no válido: '${receta.modo || ''}'. Debe ser FIJO, PREGUNTAR o EQUIVALENTE.`);
  }

  const rendRaw = receta.rendimiento !== undefined && receta.rendimiento !== null && String(receta.rendimiento).trim() !== ''
    ? Number(receta.rendimiento)
    : 1;
  if (!Number.isFinite(rendRaw) || rendRaw <= 0) {
    throw new Error('El rendimiento de la receta debe ser un número mayor que 0.');
  }
  const rendimiento = modo === 'EQUIVALENTE' ? 1 : rendRaw;

  const origenesRaw = Array.isArray(receta.origenes)
    ? receta.origenes
    : (typeof receta.origenes === 'string' && receta.origenes.trim() !== '' ? _parsearOrigenesReceta_(receta.origenes) : []);

  const origenes = [];
  const vistos = new Set();
  let tieneNoControlado = false;
  for (let i = 0; i < origenesRaw.length; i++) {
    const o = origenesRaw[i];
    if (!o || typeof o !== 'object') {
      throw new Error(`Origen ${i + 1} de la receta inválido.`);
    }
    const oArt = _normReceta_(o.articulo !== undefined ? o.articulo : (o.codigo_articulo !== undefined ? o.codigo_articulo : (modo === 'EQUIVALENTE' ? destArt : '')));
    const oEnv = _normReceta_(o.envase !== undefined ? o.envase : (o.codigo_envase !== undefined ? o.codigo_envase : ''));
    let oRend = null;
    if (o.rendimiento !== undefined && o.rendimiento !== null && String(o.rendimiento).trim() !== '') {
      const rNum = Number(o.rendimiento);
      if (!Number.isFinite(rNum) || rNum <= 0) {
        throw new Error(`El rendimiento del origen ${i + 1} debe ser un número mayor que 0.`);
      }
      oRend = rNum;
    }
    if (oArt === ORIGEN_NO_CONTROLADO_) {
      tieneNoControlado = true;
      if (modo === 'EQUIVALENTE') {
        throw new Error('Una receta en modo EQUIVALENTE no puede usar el origen *NO_CONTROLADO*.');
      }
      if (origenesRaw.length !== 1) {
        throw new Error('Una receta con origen *NO_CONTROLADO* debe tener un único origen.');
      }
      const prioNumNc = Number(o.prioridad);
      const prioridadNc = Number.isFinite(prioNumNc) && prioNumNc > 0 ? Math.round(prioNumNc) : 1;
      const origNc = { articulo: ORIGEN_NO_CONTROLADO_, envase: oEnv, prioridad: prioridadNc };
      if (oRend !== null) origNc.rendimiento = oRend;
      origenes.push(origNc);
      continue;
    }
    if (!oArt) {
      throw new Error(`Cada origen de la receta requiere articulo (origen ${i + 1}).`);
    }
    if (modo === 'EQUIVALENTE' && !oEnv) {
      throw new Error(`Cada origen de la receta en modo EQUIVALENTE requiere articulo y envase (origen ${i + 1}).`);
    }
    if (oArt === destArt && oEnv && oEnv === destEnv) {
      throw new Error('El destino de la receta no puede ser uno de sus orígenes.');
    }
    const claveOrig = `${oArt}|${oEnv}`;
    if (vistos.has(claveOrig)) {
      throw new Error(`Origen duplicado en la receta: ${oArt}${oEnv ? ` · ${oEnv}` : ''}.`);
    }
    vistos.add(claveOrig);
    const prioNum = Number(o.prioridad);
    const prioridad = Number.isFinite(prioNum) && prioNum > 0 ? Math.round(prioNum) : (i + 1);
    const origNorm = { articulo: oArt, envase: oEnv, prioridad };
    if (oRend !== null) origNorm.rendimiento = oRend;
    origenes.push(origNorm);
  }
  origenes.sort((a, b) => a.prioridad - b.prioridad);

  if (tieneNoControlado && origenes.length !== 1) {
    throw new Error('Una receta con origen *NO_CONTROLADO* debe tener un único origen.');
  }

  if (modo === 'EQUIVALENTE') {
    if (origenes.length !== 1) {
      throw new Error('Una receta en modo EQUIVALENTE debe tener exactamente un origen.');
    }
  } else if (origenes.length < 1) {
    throw new Error('La receta requiere al menos un origen.');
  }

  const repartoRaw = receta.reparto !== undefined && receta.reparto !== null
    ? String(receta.reparto).trim().toUpperCase()
    : '';
  const reparto = repartoRaw === '' ? 'PRIORIDAD' : repartoRaw;
  if (!REPARTOS_RECETA_.has(reparto)) {
    throw new Error(`Tipo de reparto no válido: '${receta.reparto}'. Debe ser PRIORIDAD o DISPONIBILIDAD.`);
  }
  if (reparto === 'DISPONIBILIDAD') {
    if (modo !== 'FIJO' && modo !== 'PREGUNTAR') {
      throw new Error('El reparto DISPONIBILIDAD solo se admite en modo FIJO o PREGUNTAR.');
    }
    if (origenes.length < 2) {
      throw new Error('El reparto DISPONIBILIDAD requiere al menos dos orígenes.');
    }
    if (origenes.some(o => o && o.rendimiento !== undefined && o.rendimiento !== null)) {
      throw new Error('El reparto DISPONIBILIDAD no se admite junto con un rendimiento por origen.');
    }
  }

  const desde = _fechaReceta_(receta.desde, fechaDefecto);
  if (!desde || !/^\d{4}-\d{2}-\d{2}$/.test(desde)) {
    throw new Error(`Fecha 'desde' no válida en la receta: '${receta.desde || ''}'.`);
  }

  const activa = receta.activa !== undefined ? _esRecetaActiva_(receta.activa) : true;

  if (activa) {
    const conflicto = (Array.isArray(existentes) ? existentes : []).find(r => {
      if (!r) return false;
      const hid = _hidratarReceta_(r);
      if (!hid.activa) return false;
      if (hid.destino_articulo !== destArt || hid.destino_envase !== destEnv) return false;
      // Dos recetas activas para el mismo destino no pueden tener la misma fecha `desde` (solapamiento).
      return hid.desde === desde;
    });
    if (conflicto) {
      throw new Error(`Ya existe una receta activa para ${destArt} · ${destEnv} con fecha desde ${desde}.`);
    }
  }

  return {
    destino_articulo: destArt,
    destino_envase: destEnv,
    modo,
    reparto,
    origenes,
    rendimiento,
    activa,
    desde,
    notas: String(receta.notas || '').trim()
  };
}

/**
 * Selecciona de forma pura la receta activa vigente para (articulo, envase, fecha).
 * @param {Array<Object>} recetasFilas
 * @param {string} articulo
 * @param {string} envase
 * @param {string} fecha
 * @returns {Object|null}
 * @private
 */
function seleccionarRecetaVigentePura_(recetasFilas, articulo, envase, fecha) {
  const artNorm = _normReceta_(articulo);
  const envNorm = _normReceta_(envase);
  if (!artNorm || !envNorm) return null;
  const fechaNorm = _fechaReceta_(fecha, '');

  const candidatas = [];
  const lista = Array.isArray(recetasFilas) ? recetasFilas : [];
  for (let i = 0; i < lista.length; i++) {
    const hid = _hidratarReceta_(lista[i]);
    if (!hid.activa) continue;
    if (hid.destino_articulo !== artNorm || hid.destino_envase !== envNorm) continue;
    if (hid.desde && fechaNorm && hid.desde > fechaNorm) continue;
    candidatas.push({ hid, idx: i });
  }
  if (candidatas.length === 0) return null;

  candidatas.sort((a, b) => {
    if (a.hid.desde !== b.hid.desde) return a.hid.desde > b.hid.desde ? -1 : 1;
    if (a.hid.actualizado_en !== b.hid.actualizado_en) {
      return a.hid.actualizado_en > b.hid.actualizado_en ? -1 : 1;
    }
    return b.idx - a.idx;
  });
  return candidatas[0].hid;
}

class RecetasService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.movementService]
   * @param {Object} [options.lockService]
   * @param {Function|Date|string} [options.reloj]
   * @param {Function|Date|string} [options.clock]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en RecetasService');
    }
    this.repo = options.repository || new RepoClass();

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService !== undefined
      ? options.catalogoService
      : (CatalogoClass ? new CatalogoClass({ repository: this.repo, config: options.configCatalogo || null }) : null);

    this.movementService = options.movementService || null;
    this.lockService = options.lockService !== undefined
      ? options.lockService
      : (typeof LockService !== 'undefined' ? LockService : null);
    this.reloj = options.reloj !== undefined ? options.reloj : options.clock;
  }

  _hoy_() {
    return _hoyReceta_(this.reloj);
  }

  _ahoraIso_() {
    if (typeof this.reloj === 'function') {
      const d = new Date(this.reloj());
      if (!isNaN(d.getTime())) return d.toISOString();
    } else if (this.reloj) {
      const d = new Date(this.reloj);
      if (!isNaN(d.getTime())) return d.toISOString();
    }
    return new Date().toISOString();
  }

  _conBloqueo_(fn) {
    const lockSvc = this.lockService;
    const lock = lockSvc && typeof lockSvc.getScriptLock === 'function'
      ? lockSvc.getScriptLock()
      : (lockSvc && typeof lockSvc.waitLock === 'function' ? lockSvc : null);
    if (lock && typeof lock.waitLock === 'function') lock.waitLock(30000);
    try {
      return fn();
    } finally {
      if (lock && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  /**
   * Lista todas las recetas de la hoja RECETAS, hidratadas.
   * @param {Object} [filtros={}]
   * @param {boolean} [filtros.soloActivas=false]
   * @returns {Array<Object>}
   */
  listar(filtros = {}) {
    const filas = this.repo && typeof this.repo.getRecetas === 'function'
      ? this.repo.getRecetas()
      : [];
    const lista = filas.map(_hidratarReceta_);
    if (filtros && filtros.soloActivas) {
      return lista.filter(r => r.activa);
    }
    return lista;
  }

  /**
   * Devuelve la receta activa para (articulo, envase) con `desde <= fecha`, o `null`.
   * Coincidencia exacta con nombres normalizados.
   * Compatibilidad (T-055 A3): si no tiene receta propia pero tiene CONFECCION = BAJO_PEDIDO
   * en el catálogo, devuelve una receta PREGUNTAR con los orígenes configurados y rendimiento 1.
   *
   * @param {string} articulo
   * @param {string} envase
   * @param {string|Date} [fecha]
   * @param {Object} [opciones={}]
   * @param {boolean} [opciones.incluirBajoPedido=true]
   * @returns {Object|null}
   */
  obtenerReceta(articulo, envase, fecha, opciones = {}) {
    const fechaNorm = _fechaReceta_(fecha, this._hoy_());
    const filas = this.repo && typeof this.repo.getRecetas === 'function'
      ? this.repo.getRecetas()
      : [];
    const directa = seleccionarRecetaVigentePura_(filas, articulo, envase, fechaNorm);
    if (directa) return directa;

    const incluirBajoPedido = !(opciones && opciones.incluirBajoPedido === false);
    if (incluirBajoPedido && this.catalogoService && typeof this.catalogoService.obtenerConfigBajoPedido === 'function') {
      const cfg = this.catalogoService.obtenerConfigBajoPedido(articulo, envase);
      if (cfg && cfg.bajoPedido) {
        const destArt = _normReceta_(articulo);
        const destEnv = _normReceta_(envase);
        const origenes = (Array.isArray(cfg.origenes) ? cfg.origenes : []).map((o, idx) => ({
          articulo: _normReceta_(o && o.articulo),
          envase: _normReceta_(o && o.envase),
          prioridad: idx + 1
        })).filter(o => o.articulo);
        return {
          id_receta: cfg.reglaId ? `BP:${cfg.reglaId}` : 'BAJO_PEDIDO',
          destino_articulo: destArt,
          destino_envase: destEnv,
          modo: 'PREGUNTAR',
          reparto: 'PRIORIDAD',
          origenes,
          rendimiento: 1,
          activa: true,
          desde: '',
          notas: 'Compatibilidad CONFECCION = BAJO_PEDIDO',
          actualizado_por: '',
          actualizado_en: '',
          es_compatibilidad_bajo_pedido: true
        };
      }
    }

    return null;
  }

  /**
   * Guarda una nueva receta (o una nueva versión con un `desde` nuevo sin reescribir la anterior).
   *
   * @param {Object} receta
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  guardar(receta, usuario = 'SISTEMA') {
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';
    return this._conBloqueo_(() => {
      const existentes = this.repo && typeof this.repo.getRecetas === 'function'
        ? this.repo.getRecetas()
        : [];
      const validada = validarRecetaPura_(receta, existentes, this._hoy_());
      const ahora = this._ahoraIso_();
      const id = _nuevoIdReceta_('REC');

      const fila = {
        id_receta: id,
        destino_articulo: validada.destino_articulo,
        destino_envase: validada.destino_envase,
        modo: validada.modo,
        origenes: JSON.stringify(validada.origenes),
        rendimiento: validada.rendimiento,
        activa: validada.activa,
        desde: validada.desde,
        notas: validada.notas,
        actualizado_por: user,
        actualizado_en: ahora,
        reparto: validada.reparto
      };

      this.repo.appendRecetas([fila]);
      return _hidratarReceta_(fila);
    });
  }

  /**
   * Desactiva una receta por su id sin borrarla.
   *
   * @param {string} id
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  desactivar(id, usuario = 'SISTEMA') {
    const idLimpio = String(id === null || id === undefined ? '' : id).trim();
    if (!idLimpio) throw new Error('Se requiere id_receta para desactivar.');
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';

    return this._conBloqueo_(() => {
      const filas = this.repo && typeof this.repo.getRecetas === 'function'
        ? this.repo.getRecetas()
        : [];
      const idx = filas.findIndex(r => String(r && r.id_receta || '').trim() === idLimpio);
      if (idx < 0) {
        throw new Error(`No se encontró la receta '${idLimpio}'.`);
      }
      const ahora = this._ahoraIso_();
      filas[idx].activa = false;
      filas[idx].actualizado_por = user;
      filas[idx].actualizado_en = ahora;
      this.repo.saveRecetas(filas);
      return _hidratarReceta_(filas[idx]);
    });
  }

  /**
   * Configura recetas en bloque de forma idempotente (usado por adminConfigurarRecetas).
   * Si ya existe una receta activa idéntica para el mismo destino y `desde`, la conserva.
   *
   * @param {Array<Object>} lista
   * @param {string} [usuario='ADMIN']
   * @returns {{ ok: boolean, total: number, anadidas: number, conservadas: number, recetas: Array<Object> }}
   */
  configurarEnBloque(lista, usuario = 'ADMIN') {
    if (!Array.isArray(lista)) {
      throw new Error('adminConfigurarRecetas: Se requiere una lista de recetas.');
    }
    const user = String(usuario || 'ADMIN').trim() || 'ADMIN';
    return this._conBloqueo_(() => {
      const existentes = this.repo && typeof this.repo.getRecetas === 'function'
        ? this.repo.getRecetas()
        : [];
      const nuevasFilas = [];
      const resultado = [];
      let anadidas = 0;
      let conservadas = 0;
      const ahora = this._ahoraIso_();
      const hoy = this._hoy_();

      for (let i = 0; i < lista.length; i++) {
        const item = lista[i];
        if (!item || typeof item !== 'object') {
          throw new Error(`adminConfigurarRecetas: Elemento ${i + 1} inválido.`);
        }
        const destArt = _normReceta_(item.destino_articulo !== undefined ? item.destino_articulo : item.articulo);
        const destEnv = _normReceta_(item.destino_envase !== undefined ? item.destino_envase : item.envase);
        const desdeItem = _fechaReceta_(item.desde, hoy);

        // Comprobar si ya existe una receta activa idéntica (idempotencia)
        const todasHastaAhora = existentes.concat(nuevasFilas);
        const mismaFecha = todasHastaAhora.find(r => {
          const hid = _hidratarReceta_(r);
          return hid.activa && hid.destino_articulo === destArt && hid.destino_envase === destEnv && hid.desde === desdeItem;
        });
        if (mismaFecha) {
          const hidExist = _hidratarReceta_(mismaFecha);
          const validadaSinConflicto = validarRecetaPura_(item, [], hoy);
          const igual = hidExist.modo === validadaSinConflicto.modo
            && hidExist.reparto === validadaSinConflicto.reparto
            && hidExist.rendimiento === validadaSinConflicto.rendimiento
            && JSON.stringify(hidExist.origenes) === JSON.stringify(validadaSinConflicto.origenes);
          if (igual) {
            conservadas++;
            resultado.push(hidExist);
            continue;
          }
        }

        const validada = validarRecetaPura_(item, todasHastaAhora, hoy);
        const fila = {
          id_receta: _nuevoIdReceta_('REC'),
          destino_articulo: validada.destino_articulo,
          destino_envase: validada.destino_envase,
          modo: validada.modo,
          origenes: JSON.stringify(validada.origenes),
          rendimiento: validada.rendimiento,
          activa: validada.activa,
          desde: validada.desde,
          notas: validada.notas,
          actualizado_por: user,
          actualizado_en: ahora,
          reparto: validada.reparto
        };
        nuevasFilas.push(fila);
        resultado.push(_hidratarReceta_(fila));
        anadidas++;
      }

      if (nuevasFilas.length > 0) {
        this.repo.appendRecetas(nuevasFilas);
      }

      return {
        ok: true,
        total: resultado.length,
        anadidas,
        conservadas,
        recetas: resultado
      };
    });
  }

  _obtenerMovementService_() {
    if (this.movementService) return this.movementService;
    const MovClass = (typeof MovementService !== 'undefined')
      ? MovementService
      : (typeof require !== 'undefined' ? require('./MovementService').MovementService : null);
    if (!MovClass) {
      throw new Error('MovementService no está disponible en RecetasService.');
    }
    this.movementService = new MovClass({ repository: this.repo, lockService: this.lockService });
    return this.movementService;
  }

  /**
   * Lista las confecciones pendientes de origen (estado PENDIENTE), opcionalmente filtradas por fecha,
   * junto con su propuesta FIFO por prioridad (T-055 C2).
   *
   * @param {string|Date} [fecha]
   * @returns {Array<Object>}
   */
  listarConfeccionesPendientes(fecha) {
    const fechaFiltro = fecha !== undefined && fecha !== null && String(fecha).trim() !== ''
      ? _fechaReceta_(fecha, '')
      : '';
    const filas = this.repo && typeof this.repo.getConfeccionesPendientes === 'function'
      ? this.repo.getConfeccionesPendientes()
      : [];
    const capas = this.repo && typeof this.repo.getCapasFifo === 'function'
      ? this.repo.getCapasFifo()
      : [];
    const stockRows = this.repo && typeof this.repo.getStockActual === 'function'
      ? this.repo.getStockActual()
      : [];
    const recetasFilas = this.repo && typeof this.repo.getRecetas === 'function'
      ? this.repo.getRecetas()
      : [];

    return listarConfeccionesPendientesPuro_({
      filas,
      capas,
      stockRows,
      recetasFilas,
      fechaFiltro,
      obtenerRecetaFallback: (art, env, f) => this.obtenerReceta(art, env, f)
    });
  }

  /**
   * Resuelve una confección pendiente registrando AJUSTE -1 A_CONFECCION por cada origen
   * y marcándola como RESUELTA (T-055 C3).
   * - Idempotente: si ya está RESUELTA, devuelve la resolución sin duplicar movimientos.
   * - Atómica en validación: si algún origen no tiene stock suficiente, rechaza sin cambiar nada.
   *
   * @param {string} id
   * @param {Array<{ articulo: string, envase: string, cajas: number }>} origenes
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  resolverConfeccion(id, origenes, usuario = 'SISTEMA') {
    const idLimpio = String(id === null || id === undefined ? '' : id).trim();
    if (!idLimpio) {
      throw new Error('Se requiere id de la confección pendiente.');
    }
    const user = String(usuario === null || usuario === undefined ? '' : usuario).trim() || 'SISTEMA';

    return this._conBloqueo_(() => {
      const filas = this.repo && typeof this.repo.getConfeccionesPendientes === 'function'
        ? this.repo.getConfeccionesPendientes()
        : [];
      const idx = filas.findIndex(r => String(r && r.id || '').trim() === idLimpio);
      if (idx < 0) {
        throw new Error(`No se encontró la confección pendiente '${idLimpio}'.`);
      }

      const fila = filas[idx];
      const estadoActual = String(fila.estado || 'PENDIENTE').trim().toUpperCase();
      if (estadoActual === 'RESUELTA' || estadoActual === 'SALDADA') {
        const idsExistentes = String(fila.ids_movimientos || '')
          .split(',')
          .map(s => s.trim())
          .filter(Boolean);
        return {
          success: true,
          idempotente: true,
          id: idLimpio,
          estado: estadoActual,
          ids_movimientos: idsExistentes,
          resuelta_por: String(fila.resuelta_por || ''),
          resuelta_en: String(fila.resuelta_en || '')
        };
      }
      if (estadoActual === 'DESCARTADA') {
        return {
          success: false,
          errorCode: 'YA_DESCARTADA',
          error: `La confección pendiente '${idLimpio}' ya fue descartada.`
        };
      }

      if (!Array.isArray(origenes) || origenes.length === 0) {
        return {
          success: false,
          errorCode: 'ORIGENES_REQUERIDOS',
          error: 'Debe indicar al menos un origen con cajas > 0.'
        };
      }

      const origenesNorm = [];
      const totalPorClave = new Map();
      for (let i = 0; i < origenes.length; i++) {
        const item = origenes[i];
        if (!item || typeof item !== 'object') {
          return {
            success: false,
            errorCode: 'DATOS_INVALIDOS',
            error: `Origen ${i + 1} no válido.`
          };
        }
        const art = _normReceta_(item.articulo !== undefined ? item.articulo : item.codigo_articulo);
        const env = _normReceta_(item.envase !== undefined ? item.envase : item.codigo_envase);
        const cajas = Number(item.cajas);
        if (!art || !env || !Number.isInteger(cajas) || cajas <= 0) {
          return {
            success: false,
            errorCode: 'DATOS_INVALIDOS',
            error: `Origen ${i + 1} inválido: se requieren artículo, envase y cajas entero > 0.`
          };
        }
        const clave = `${art}|${env}`;
        totalPorClave.set(clave, (totalPorClave.get(clave) || 0) + cajas);
        origenesNorm.push({ articulo: art, envase: env, cajas });
      }

      // Validar stock disponible de TODOS los orígenes antes de aplicar ningún movimiento
      const capas = this.repo && typeof this.repo.getCapasFifo === 'function'
        ? this.repo.getCapasFifo()
        : [];
      const stockRows = this.repo && typeof this.repo.getStockActual === 'function'
        ? this.repo.getStockActual()
        : [];
      const stockDisp = _mapaStockDisponibleRecetas_(capas, stockRows);

      for (const [clave, pedido] of totalPorClave.entries()) {
        const disp = Number(stockDisp.get(clave) || 0);
        if (disp < pedido) {
          const partes = clave.split('|');
          return {
            success: false,
            errorCode: 'STOCK_INSUFICIENTE',
            error: `Stock insuficiente en ${partes[0]} · ${partes[1]}: disponible ${disp}, solicitado ${pedido}.`,
            articulo: partes[0],
            envase: partes[1],
            disponible: disp,
            solicitado: pedido
          };
        }
      }

      const movSvc = this._obtenerMovementService_();
      const destArt = _normReceta_(fila.destino_articulo);
      const destEnv = _normReceta_(fila.destino_envase);
      const destCajas = Math.abs(Number(fila.cajas || 0));
      const fechaOp = _fechaReceta_(fila.fecha, this._hoy_());
      const idsMovimientos = [];

      for (const orig of origenesNorm) {
        const obs = `CONFECCION_PENDIENTE:${idLimpio};DESTINO:${destArt}|${destEnv};CONFECCION:${destCajas}`;
        const res = movSvc.registrarAjuste({
          codigo_articulo: orig.articulo,
          codigo_envase: orig.envase,
          cajas: orig.cajas,
          signo: -1,
          motivo: 'A_CONFECCION',
          fecha: fechaOp,
          observaciones: obs
        }, user);
        if (!res || res.success !== true || !res.movimientoId) {
          throw new Error(`No se pudo descontar origen ${orig.articulo} · ${orig.envase}: ${(res && (res.message || res.error)) || 'error desconocido'}`);
        }
        idsMovimientos.push(String(res.movimientoId));
      }

      const ahora = this._ahoraIso_();
      const idsPrevios = String(fila.ids_movimientos || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const idsCombinados = idsPrevios.concat(idsMovimientos);
      fila.estado = 'RESUELTA';
      fila.resuelta_por = user;
      fila.resuelta_en = ahora;
      fila.ids_movimientos = idsCombinados.join(',');
      this.repo.saveConfeccionesPendientes(filas);

      return {
        success: true,
        idempotente: false,
        id: idLimpio,
        estado: 'RESUELTA',
        ids_movimientos: idsMovimientos,
        resuelta_por: user,
        resuelta_en: ahora
      };
    });
  }

  /**
   * Lista las deudas registradas en CONFECCIONES_PENDIENTES con su antigüedad en días (T-062 regla 4).
   *
   * @param {Object} [opciones={}]
   * @param {boolean} [opciones.abiertas=true] - Si true (defecto), devuelve solo `estado === 'DEUDA'`.
   * @param {string} [opciones.desde] - Fecha mínima YYYY-MM-DD (opcional).
   * @param {string} [opciones.hasta] - Fecha máxima YYYY-MM-DD (opcional).
   * @returns {Array<Object>}
   */
  listarDeudas(opciones = {}) {
    const opts = opciones && typeof opciones === 'object' ? opciones : {};
    const filas = this.repo && typeof this.repo.getConfeccionesPendientes === 'function'
      ? this.repo.getConfeccionesPendientes()
      : [];
    return listarDeudasPuro_({
      filas,
      abiertas: opts.abiertas !== false,
      desde: opts.desde ? _fechaReceta_(opts.desde, '') : '',
      hasta: opts.hasta ? _fechaReceta_(opts.hasta, '') : '',
      hoy: this._hoy_()
    });
  }

  /**
   * Ejecuta `saldarDeudas_` sobre las deudas abiertas (opcionalmente filtradas por fecha `desde`/`hasta`)
   * (T-062 regla 6). Con `simular: true` (defecto) no escribe nada; con `simular: false` opera dentro
   * de un único lock y un único `_persistir`, y es idempotente.
   *
   * @param {Object} [params={}]
   * @param {string} [params.desde]
   * @param {string} [params.hasta]
   * @param {boolean} [params.simular=true]
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  conciliarDeudas(params = {}, usuario = 'SISTEMA') {
    const p = params && typeof params === 'object' ? params : {};
    const simular = !(p.simular === false);
    const desde = p.desde ? _fechaReceta_(p.desde, '') : '';
    const hasta = p.hasta ? _fechaReceta_(p.hasta, '') : '';
    const hoy = this._hoy_();
    const ahoraIso = this._ahoraIso_();

    const saldarFn = (typeof saldarDeudas_ === 'function')
      ? saldarDeudas_
      : (typeof require !== 'undefined' ? require('./importacion/MotorConciliacion').saldarDeudas_ : null);
    if (typeof saldarFn !== 'function') {
      throw new Error('MotorConciliacion.saldarDeudas_ no está disponible.');
    }

    const movSvc = this._obtenerMovementService_();

    const ejecutar = () => {
      const { estado, movimientos: movimientosExistentes } = movSvc._cargarEstado();
      const filasOriginales = this.repo && typeof this.repo.getConfeccionesPendientes === 'function'
        ? this.repo.getConfeccionesPendientes()
        : [];

      const abiertasAntes = listarDeudasPuro_({
        filas: filasOriginales,
        abiertas: true,
        desde,
        hasta,
        hoy
      });
      const cajasAntes = abiertasAntes.reduce((acc, d) => acc + Number(d.cajas || 0), 0);

      let seq = 0;
      const resSaldo = saldarFn(estado, filasOriginales, {
        obtenerReceta: (art, env, f) => this.obtenerReceta(art, env, f),
        fecha: hoy,
        desde,
        hasta,
        usuario: 'SISTEMA',
        ahora: ahoraIso,
        simulado: simular,
        nextSeq: () => ++seq,
        nuevoId: (prefijo) => _nuevoIdReceta_(prefijo),
        aplicarMovimiento: (est, mov) => movSvc._aplicar(est, mov),
        origen_dato: 'MANUAL'
      });

      if (!simular && (resSaldo.movimientos.length > 0 || resSaldo.huboCambiosDeudas)) {
        if (resSaldo.movimientos.length > 0) {
          movSvc._persistir({
            movimientos: resSaldo.movimientos,
            movimientosExistentes,
            estado: resSaldo.estado
          });
        }
        if (this.repo && typeof this.repo.saveConfeccionesPendientes === 'function') {
          this.repo.saveConfeccionesPendientes(resSaldo.deudas);
        }
      }

      const abiertasDespues = listarDeudasPuro_({
        filas: resSaldo.deudas,
        abiertas: true,
        desde,
        hasta,
        hoy
      });
      const cajasDespues = abiertasDespues.reduce((acc, d) => acc + Number(d.cajas || 0), 0);

      return {
        success: true,
        simulado: simular,
        desde,
        hasta,
        deudas_abiertas_antes: abiertasAntes.length,
        deudas_abiertas_despues: abiertasDespues.length,
        cajas_deuda_antes: cajasAntes,
        cajas_deuda_despues: cajasDespues,
        deudas_saldadas: resSaldo.saldadas,
        deudas_parciales: resSaldo.parciales,
        movimientos_creados: resSaldo.movimientos.length,
        ids_movimientos: resSaldo.movimientos.map(m => m.id_movimiento),
        movimientos: resSaldo.movimientos,
        deudas_abiertas: abiertasDespues
      };
    };

    if (simular) {
      return ejecutar();
    }
    movSvc._acquireLock(30000);
    try {
      return ejecutar();
    } finally {
      movSvc._releaseLock();
    }
  }

  /**
   * Descarta una confección pendiente o deuda sin crear movimientos (T-055 C4, T-062 regla 4).
   * La nota es obligatoria.
   *
   * @param {string} id
   * @param {string} nota
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  descartarConfeccion(id, nota, usuario = 'SISTEMA') {
    const idLimpio = String(id === null || id === undefined ? '' : id).trim();
    if (!idLimpio) {
      throw new Error('Se requiere id de la confección pendiente.');
    }
    const notaLimpia = String(nota === null || nota === undefined ? '' : nota).trim();
    if (!notaLimpia) {
      throw new Error('La nota es obligatoria para descartar una confección pendiente.');
    }
    const user = String(usuario === null || usuario === undefined ? '' : usuario).trim() || 'SISTEMA';

    return this._conBloqueo_(() => {
      const filas = this.repo && typeof this.repo.getConfeccionesPendientes === 'function'
        ? this.repo.getConfeccionesPendientes()
        : [];
      const idx = filas.findIndex(r => String(r && r.id || '').trim() === idLimpio);
      if (idx < 0) {
        throw new Error(`No se encontró la confección pendiente '${idLimpio}'.`);
      }

      const fila = filas[idx];
      const estadoActual = String(fila.estado || 'PENDIENTE').trim().toUpperCase();
      if (estadoActual === 'DESCARTADA') {
        return {
          success: true,
          idempotente: true,
          id: idLimpio,
          estado: 'DESCARTADA',
          nota: String(fila.nota || ''),
          resuelta_por: String(fila.resuelta_por || ''),
          resuelta_en: String(fila.resuelta_en || '')
        };
      }
      if (estadoActual === 'RESUELTA' || estadoActual === 'SALDADA') {
        throw new Error(`La confección pendiente '${idLimpio}' ya está ${estadoActual.toLowerCase()} y no se puede descartar.`);
      }

      const ahora = this._ahoraIso_();
      fila.estado = 'DESCARTADA';
      fila.resuelta_por = user;
      fila.resuelta_en = ahora;
      fila.nota = notaLimpia;
      this.repo.saveConfeccionesPendientes(filas);

      return {
        success: true,
        idempotente: false,
        id: idLimpio,
        estado: 'DESCARTADA',
        nota: notaLimpia,
        resuelta_por: user,
        resuelta_en: ahora
      };
    });
  }
}

/**
 * Calcula stock disponible por clave `ART|ENV` a partir de CAPAS_FIFO activas (y STOCK_ACTUAL como respaldo).
 * @private
 */
function _mapaStockDisponibleRecetas_(capas, stockRows) {
  const mapa = new Map();
  const tieneCapasClave = new Set();
  for (const c of (Array.isArray(capas) ? capas : [])) {
    if (!c) continue;
    const est = String(c.estado_capa || '').trim().toUpperCase();
    const rest = Number(c.cajas_restantes || 0);
    if (est !== 'ACTIVA' || rest <= 0) continue;
    const art = _normReceta_(c.codigo_articulo);
    const env = _normReceta_(c.codigo_envase);
    if (!art || !env) continue;
    const clave = `${art}|${env}`;
    tieneCapasClave.add(clave);
    mapa.set(clave, (mapa.get(clave) || 0) + rest);
  }
  for (const s of (Array.isArray(stockRows) ? stockRows : [])) {
    if (!s) continue;
    const art = _normReceta_(s.codigo_articulo);
    const env = _normReceta_(s.codigo_envase);
    if (!art || !env) continue;
    const clave = `${art}|${env}`;
    if (tieneCapasClave.has(clave)) continue;
    const cajas = Number(s.cajas_actuales || 0);
    if (cajas > 0) mapa.set(clave, cajas);
  }
  return mapa;
}

/**
 * Calcula de forma pura la lista de confecciones pendientes con su propuesta FIFO por prioridad (T-055 C2).
 * @param {Object} datos
 * @returns {Array<Object>}
 * @private
 */
function listarConfeccionesPendientesPuro_(datos) {
  const filas = Array.isArray(datos && datos.filas) ? datos.filas : [];
  const capas = Array.isArray(datos && datos.capas) ? datos.capas : [];
  const stockRows = Array.isArray(datos && datos.stockRows) ? datos.stockRows : [];
  const recetasFilas = Array.isArray(datos && datos.recetasFilas) ? datos.recetasFilas : [];
  const fechaFiltro = String((datos && datos.fechaFiltro) || '').trim();
  const obtenerRecetaFallback = typeof (datos && datos.obtenerRecetaFallback) === 'function'
    ? datos.obtenerRecetaFallback
    : null;

  const recetasPorId = new Map();
  for (const r of recetasFilas) {
    if (!r) continue;
    const hid = _hidratarReceta_(r);
    if (hid.id_receta) recetasPorId.set(hid.id_receta, hid);
  }

  // Capas activas agrupadas por art|env y por art, ordenadas FIFO (fecha_capa asc, id_capa asc)
  const capasPorClave = new Map();
  const clavesPorArt = new Map();
  for (const c of capas) {
    if (!c) continue;
    const est = String(c.estado_capa || '').trim().toUpperCase();
    const rest = Number(c.cajas_restantes || 0);
    if (est !== 'ACTIVA' || rest <= 0) continue;
    const art = _normReceta_(c.codigo_articulo);
    const env = _normReceta_(c.codigo_envase);
    if (!art || !env) continue;
    const clave = `${art}|${env}`;
    if (!capasPorClave.has(clave)) capasPorClave.set(clave, []);
    capasPorClave.get(clave).push({
      id_capa: String(c.id_capa || '').trim(),
      fecha_capa: _fechaReceta_(c.fecha_capa, ''),
      proveedor: String(c.proveedor || '').trim(),
      partida: String(c.partida || '').trim(),
      cajas_restantes: rest
    });
    if (!clavesPorArt.has(art)) clavesPorArt.set(art, new Set());
    clavesPorArt.get(art).add(clave);
  }
  for (const lista of capasPorClave.values()) {
    lista.sort((a, b) => {
      if (a.fecha_capa !== b.fecha_capa) return a.fecha_capa < b.fecha_capa ? -1 : 1;
      return a.id_capa.localeCompare(b.id_capa);
    });
  }
  const stockDisp = _mapaStockDisponibleRecetas_(capas, stockRows);

  const pendientes = [];
  for (let idx = 0; idx < filas.length; idx++) {
    const fila = filas[idx];
    if (!fila) continue;
    const estado = String(fila.estado || 'PENDIENTE').trim().toUpperCase();
    if (estado !== 'PENDIENTE') continue;
    const fechaRow = _fechaReceta_(fila.fecha, '');
    if (fechaFiltro && fechaRow !== fechaFiltro) continue;

    const destArt = _normReceta_(fila.destino_articulo);
    const destEnv = _normReceta_(fila.destino_envase);
    const cajas = Math.abs(Number(fila.cajas || 0));
    const idReceta = String(fila.id_receta || '').trim();
    const receta = (idReceta && recetasPorId.get(idReceta))
      || seleccionarRecetaVigentePura_(recetasFilas, destArt, destEnv, fechaRow)
      || (obtenerRecetaFallback ? obtenerRecetaFallback(destArt, destEnv, fechaRow) : null);

    const rendimiento = receta && Number(receta.rendimiento) > 0 ? Number(receta.rendimiento) : 1;
    let candidatosRaw = _parsearOrigenesReceta_(fila.candidatos);
    if (candidatosRaw.length === 0 && receta && Array.isArray(receta.origenes)) {
      candidatosRaw = receta.origenes.slice();
    }

    // Expandir candidatos sin envase explícito (compatibilidad BAJO_PEDIDO) a los envases con stock del artículo
    const candidatosExpandidos = [];
    const vistos = new Set();
    for (const cand of candidatosRaw) {
      if (!cand.articulo) continue;
      if (cand.envase) {
        const clave = `${cand.articulo}|${cand.envase}`;
        if (vistos.has(clave)) continue;
        vistos.add(clave);
        candidatosExpandidos.push({
          articulo: cand.articulo,
          envase: cand.envase,
          prioridad: cand.prioridad,
          disponible: Number(stockDisp.get(clave) || 0),
          partidas: (capasPorClave.get(clave) || []).slice()
        });
      } else {
        const clavesArt = Array.from(clavesPorArt.get(cand.articulo) || []);
        if (clavesArt.length > 0) {
          clavesArt.sort((a, b) => {
            const fa = ((capasPorClave.get(a) || [])[0] || {}).fecha_capa || '9999-99-99';
            const fb = ((capasPorClave.get(b) || [])[0] || {}).fecha_capa || '9999-99-99';
            if (fa !== fb) return fa < fb ? -1 : 1;
            return a.localeCompare(b);
          });
          for (const clave of clavesArt) {
            if (vistos.has(clave)) continue;
            vistos.add(clave);
            const envCand = clave.split('|')[1] || '';
            candidatosExpandidos.push({
              articulo: cand.articulo,
              envase: envCand,
              prioridad: cand.prioridad,
              disponible: Number(stockDisp.get(clave) || 0),
              partidas: (capasPorClave.get(clave) || []).slice()
            });
          }
        } else {
          const clave = `${cand.articulo}|`;
          if (!vistos.has(clave)) {
            vistos.add(clave);
            candidatosExpandidos.push({
              articulo: cand.articulo,
              envase: '',
              prioridad: cand.prioridad,
              disponible: 0,
              partidas: []
            });
          }
        }
      }
    }

    const necesariasOrigen = Math.max(1, Math.ceil(cajas / rendimiento));
    let faltanOrigen = necesariasOrigen;
    const origenesPropuesta = [];
    let totalPropuesto = 0;

    for (const cand of candidatosExpandidos) {
      if (faltanOrigen <= 0) break;
      if (cand.disponible <= 0 || !cand.envase) continue;
      const tomar = Math.min(faltanOrigen, cand.disponible);
      if (tomar <= 0) continue;

      // Desglose FIFO partida por partida (de la más antigua a la más nueva)
      const partidasAsignadas = [];
      let porAsignar = tomar;
      for (const p of cand.partidas) {
        if (porAsignar <= 0) break;
        const asignado = Math.min(porAsignar, p.cajas_restantes);
        if (asignado > 0) {
          partidasAsignadas.push({
            id_capa: p.id_capa,
            fecha_capa: p.fecha_capa,
            proveedor: p.proveedor,
            partida: p.partida,
            cajas: asignado
          });
          porAsignar -= asignado;
        }
      }

      origenesPropuesta.push({
        articulo: cand.articulo,
        envase: cand.envase,
        prioridad: cand.prioridad,
        cajas: tomar,
        disponible: cand.disponible,
        partidas: partidasAsignadas
      });
      totalPropuesto += tomar;
      faltanOrigen -= tomar;
    }

    const sinStock = origenesPropuesta.length === 0;
    const propuesta = {
      origenes: origenesPropuesta,
      cajas_origen_necesarias: necesariasOrigen,
      cajas_origen_propuestas: totalPropuesto,
      rendimiento,
      sin_stock: sinStock,
      texto: sinStock ? 'sin stock en los orígenes' : origenesPropuesta.map(o => `${o.articulo} ${o.cajas}`).join(' · ')
    };

    pendientes.push({
      id: String(fila.id || '').trim(),
      fecha: fechaRow,
      destino_articulo: destArt,
      destino_envase: destEnv,
      cajas,
      id_receta: idReceta,
      documento_ref: String(fila.documento_ref || '').trim(),
      candidatos: candidatosExpandidos,
      estado,
      resuelta_por: String(fila.resuelta_por || '').trim(),
      resuelta_en: String(fila.resuelta_en || '').trim(),
      ids_movimientos: String(fila.ids_movimientos || '').trim(),
      nota: String(fila.nota || '').trim(),
      rendimiento,
      propuesta,
      _idx: idx
    });
  }

  pendientes.sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    if (a._idx !== b._idx) return a._idx - b._idx;
    return a.id.localeCompare(b.id);
  });

  return pendientes.map(p => {
    const copia = Object.assign({}, p);
    delete copia._idx;
    return copia;
  });
}

function _diasEntreFechasIso_(fechaDesde, fechaHasta) {
  const m1 = String(fechaDesde || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const m2 = String(fechaHasta || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m1 || !m2) return 0;
  const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
  const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
  return Math.max(0, Math.round((t2 - t1) / 86400000));
}

/**
 * Calcula de forma pura la lista de deudas de CONFECCIONES_PENDIENTES con su antigüedad en días (T-062).
 * @param {Object} datos
 * @returns {Array<Object>}
 * @private
 */
function listarDeudasPuro_(datos) {
  const filas = Array.isArray(datos && datos.filas) ? datos.filas : [];
  const abiertas = !(datos && datos.abiertas === false);
  const desde = String((datos && datos.desde) || '').trim();
  const hasta = String((datos && datos.hasta) || '').trim();
  const hoy = _fechaReceta_(datos && datos.hoy, _hoyReceta_());

  const resultado = [];
  for (let idx = 0; idx < filas.length; idx++) {
    const fila = filas[idx];
    if (!fila) continue;
    const estado = String(fila.estado || '').trim().toUpperCase();
    if (abiertas) {
      if (estado !== 'DEUDA') continue;
    } else {
      if (estado === 'PENDIENTE') continue;
    }
    const fechaRow = _fechaReceta_(fila.fecha, '');
    if (desde && fechaRow && fechaRow < desde) continue;
    if (hasta && fechaRow && fechaRow > hasta) continue;

    const dias = _diasEntreFechasIso_(fechaRow, hoy);
    resultado.push({
      id: String(fila.id || '').trim(),
      fecha: fechaRow,
      destino_articulo: _normReceta_(fila.destino_articulo),
      destino_envase: _normReceta_(fila.destino_envase),
      cajas: Math.abs(Number(fila.cajas || 0)),
      id_receta: String(fila.id_receta || '').trim(),
      documento_ref: String(fila.documento_ref || '').trim(),
      estado,
      antiguedad_dias: dias,
      dias,
      resuelta_por: String(fila.resuelta_por || '').trim(),
      resuelta_en: String(fila.resuelta_en || '').trim(),
      ids_movimientos: String(fila.ids_movimientos || '').trim(),
      nota: String(fila.nota || '').trim(),
      _idx: idx
    });
  }

  resultado.sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    if (a._idx !== b._idx) return a._idx - b._idx;
    return a.id.localeCompare(b.id);
  });

  return resultado.map(item => {
    const copia = Object.assign({}, item);
    delete copia._idx;
    return copia;
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RecetasService,
    MODOS_RECETA_,
    REPARTOS_RECETA_,
    ORIGEN_NO_CONTROLADO_,
    validarRecetaPura_,
    seleccionarRecetaVigentePura_,
    listarConfeccionesPendientesPuro_,
    listarDeudasPuro_,
    _hidratarReceta_,
    _parsearOrigenesReceta_
  };
}
