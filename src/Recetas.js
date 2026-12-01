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
    normalizados.push({ articulo, envase, prioridad });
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
  const rendNum = Number(fila && fila.rendimiento !== undefined && fila.rendimiento !== '' ? fila.rendimiento : 1);
  const rendimiento = Number.isFinite(rendNum) && rendNum > 0 ? rendNum : 1;
  return {
    id_receta: String((fila && fila.id_receta) || '').trim(),
    destino_articulo: destArt,
    destino_envase: destEnv,
    modo,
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
  for (let i = 0; i < origenesRaw.length; i++) {
    const o = origenesRaw[i];
    if (!o || typeof o !== 'object') {
      throw new Error(`Origen ${i + 1} de la receta inválido.`);
    }
    const oArt = _normReceta_(o.articulo !== undefined ? o.articulo : (o.codigo_articulo !== undefined ? o.codigo_articulo : (modo === 'EQUIVALENTE' ? destArt : '')));
    const oEnv = _normReceta_(o.envase !== undefined ? o.envase : (o.codigo_envase !== undefined ? o.codigo_envase : ''));
    if (!oArt || !oEnv) {
      throw new Error(`Cada origen de la receta requiere articulo y envase (origen ${i + 1}).`);
    }
    if (oArt === destArt && oEnv === destEnv) {
      throw new Error('El destino de la receta no puede ser uno de sus orígenes.');
    }
    const claveOrig = `${oArt}|${oEnv}`;
    if (vistos.has(claveOrig)) {
      throw new Error(`Origen duplicado en la receta: ${oArt} · ${oEnv}.`);
    }
    vistos.add(claveOrig);
    const prioNum = Number(o.prioridad);
    const prioridad = Number.isFinite(prioNum) && prioNum > 0 ? Math.round(prioNum) : (i + 1);
    origenes.push({ articulo: oArt, envase: oEnv, prioridad });
  }
  origenes.sort((a, b) => a.prioridad - b.prioridad);

  if (modo === 'EQUIVALENTE') {
    if (origenes.length !== 1) {
      throw new Error('Una receta en modo EQUIVALENTE debe tener exactamente un origen.');
    }
  } else if (origenes.length < 1) {
    throw new Error('La receta requiere al menos un origen.');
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
        actualizado_en: ahora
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
          actualizado_en: ahora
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
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RecetasService,
    MODOS_RECETA_,
    validarRecetaPura_,
    seleccionarRecetaVigentePura_,
    _hidratarReceta_,
    _parsearOrigenesReceta_
  };
}
