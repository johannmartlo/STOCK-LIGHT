/**
 * STOCK-LIGHT — AuditoriaService.js (T-068)
 *
 * Autoauditoría diaria y tras cada importación:
 * - 5 comprobaciones ROJO (errores del sistema que nunca deberían ocurrir);
 * - 6 comprobaciones ÁMBAR (señales de descuadre con la realidad).
 *
 * Reglas:
 * - Solo lee hojas de datos y escribe únicamente en AUDITORIA (y LOG_OPERACIONES en el correo).
 * - Cada comprobación va dentro de su propio try/catch.
 * - Sin IA, sin dependencias externas, lógica pura separable y compatible con Apps Script V8.
 */

if (typeof require !== 'undefined') {
  try {
    const fechasMod = require('./Fechas');
    global.hoyMadrid = global.hoyMadrid || fechasMod.hoyMadrid;
    global.normalizarFechaNegocio = global.normalizarFechaNegocio || fechasMod.normalizarFechaNegocio;
  } catch (e) {}
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const legMod = require('./NombresLegibles');
    global.nombreLegible_ = global.nombreLegible_ || legMod.nombreLegible_;
  } catch (e) {}
  try {
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
  } catch (e) {}
  try {
    const movMod = require('./MovementService');
    global.MovementService = global.MovementService || movMod.MovementService;
  } catch (e) {}
  try {
    const iniMod = require('./InicioService');
    global.InicioService = global.InicioService || iniMod.InicioService;
  } catch (e) {}
  try {
    const catSvcMod = require('./CatalogoService');
    global.CatalogoService = global.CatalogoService || catSvcMod.CatalogoService;
  } catch (e) {}
  try {
    const catMod = require('./Catalogo');
    global.clasificarCombinacion = global.clasificarCombinacion || catMod.clasificarCombinacion;
  } catch (e) {}
}

const AUDITORIA_LIMITE_CELDAS_ = 10000000;
const AUDITORIA_UMBRAL_CELDAS_ = 0.60;
const AUDITORIA_CACHE_TTL_SEG_ = 21600;

function _normAud_(texto) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _legibleAud_(texto) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (typeof global !== 'undefined' && typeof global.nombreLegible_ === 'function' ? global.nombreLegible_ : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim();
}

function _ahoraAud_(reloj) {
  const val = typeof reloj === 'function' ? reloj() : (reloj || new Date());
  const d = val instanceof Date ? val : new Date(val);
  return isNaN(d.getTime()) ? new Date() : d;
}

function _hoyAud_(reloj) {
  const fn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (typeof global !== 'undefined' && typeof global.hoyMadrid === 'function' ? global.hoyMadrid : null);
  if (typeof fn === 'function') return fn(reloj);
  return _ahoraAud_(reloj).toISOString().slice(0, 10);
}

function _fechaAud_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    return _hoyAud_(valor);
  }
  const s = String(valor).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}/.test(s)) {
    const dt = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
    if (!isNaN(dt.getTime())) return _hoyAud_(dt);
    return s.slice(0, 10);
  }
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
  try {
    const fn = typeof normalizarFechaNegocio === 'function'
      ? normalizarFechaNegocio
      : (typeof global !== 'undefined' ? global.normalizarFechaNegocio : null);
    if (typeof fn === 'function') return fn(s);
  } catch (e) {}
  return '';
}

function _sumarDiasAud_(iso, delta) {
  const p = String(iso || '').split('-').map(Number);
  if (p.length !== 3 || p.some(n => !Number.isFinite(n))) return iso;
  const dt = new Date(Date.UTC(p[0], p[1] - 1, p[2] + Number(delta || 0)));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

function _diasEntreAud_(desde, hasta) {
  const a = String(desde || '').split('-').map(Number);
  const b = String(hasta || '').split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  if (a.some(n => !Number.isFinite(n)) || b.some(n => !Number.isFinite(n))) return 0;
  return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
}

function _ddMmAud_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(iso || '');
}

function _horaMadridAud_(isoOFecha) {
  const dt = isoOFecha instanceof Date ? isoOFecha : new Date(isoOFecha || Date.now());
  if (isNaN(dt.getTime())) return '';
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid', hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    }).formatToParts(dt);
    const h = (parts.find(p => p.type === 'hour') || {}).value || '';
    const m = (parts.find(p => p.type === 'minute') || {}).value || '';
    return h && m ? `${h}:${m}` : '';
  } catch (e) {
    return dt.toISOString().slice(11, 16);
  }
}

function _medianaAud_(nums) {
  if (!Array.isArray(nums) || nums.length === 0) return 0;
  const ord = nums.slice().sort((a, b) => a - b);
  const mid = Math.floor(ord.length / 2);
  return ord.length % 2 === 1 ? ord[mid] : (ord[mid - 1] + ord[mid]) / 2;
}

function _esLaborableAud_(iso) {
  const p = String(iso || '').split('-').map(Number);
  if (p.length !== 3 || p.some(n => !Number.isFinite(n))) return true;
  const dow = new Date(Date.UTC(p[0], p[1] - 1, p[2])).getUTCDay();
  return dow >= 1 && dow <= 5;
}

function _fmtMilesAud_(n) {
  return String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

function _parLegibleAud_(articulo, envase) {
  return [_legibleAud_(articulo), _legibleAud_(envase)].filter(Boolean).join(' · ') || 'Producto sin nombre';
}

function _parsearFilaAuditoria_(fila) {
  if (!fila || typeof fila !== 'object') return null;
  let parsed = null;
  if (fila.json) {
    try { parsed = JSON.parse(String(fila.json)); } catch (e) { parsed = null; }
  }
  const fecha = _fechaAud_(fila.fecha) || (parsed && parsed.fecha) || '';
  const fechaHora = String(fila.fecha_hora || (parsed && parsed.fecha_hora) || '');
  const estado = String(fila.estado || (parsed && parsed.estado) || 'VERDE').trim().toUpperCase();
  const comprobaciones = (parsed && Array.isArray(parsed.comprobaciones)) ? parsed.comprobaciones : [];
  const avisosAdicionales = (parsed && Array.isArray(parsed.avisos_adicionales)) ? parsed.avisos_adicionales : [];
  const todasComps = comprobaciones.concat(avisosAdicionales);
  const rojos = Number(fila.rojos !== undefined && fila.rojos !== '' ? fila.rojos : todasComps.filter(c => c && c.nivel === 'ROJO' && c.estado === 'FALLO').length);
  const ambares = Number(fila.ambares !== undefined && fila.ambares !== '' ? fila.ambares : todasComps.filter(c => c && c.nivel === 'AMBAR' && c.estado === 'FALLO').length);
  return {
    fecha,
    fecha_hora: fechaHora,
    hora: _horaMadridAud_(fechaHora),
    origen: String(fila.origen || (parsed && parsed.origen) || 'DIARIA').trim().toUpperCase(),
    estado,
    rojos,
    ambares,
    duracion_ms: Number(fila.duracion_ms || (parsed && parsed.duracion_ms) || 0),
    comprobaciones,
    avisos_adicionales: avisosAdicionales
  };
}

class AuditoriaService {
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en AuditoriaService');
    }
    this.repo = options.repository || new RepoClass();
    this.movementService = options.movementService || null;
    this.inicioService = options.inicioService || null;
    this.catalogoService = options.catalogoService || null;
    this.reloj = options.reloj !== undefined ? options.reloj : (options.clock !== undefined ? options.clock : null);
    this.cacheService = options.cacheService || null;
    this.propertiesService = options.propertiesService || null;
    this.mailApp = options.mailApp || null;
  }

  _leerTabla_(metodo) {
    try {
      if (!this.repo || typeof this.repo[metodo] !== 'function') return [];
      const rows = this.repo[metodo]();
      return Array.isArray(rows) ? rows : [];
    } catch (e) {
      return [];
    }
  }

  _resolverMovementService_() {
    if (this.movementService) return this.movementService;
    const MovClass = (typeof MovementService !== 'undefined')
      ? MovementService
      : (typeof require !== 'undefined' ? require('./MovementService').MovementService : null);
    return MovClass ? new MovClass({ repository: this.repo }) : null;
  }

  _resolverInicioService_() {
    if (this.inicioService) return this.inicioService;
    const IniClass = (typeof InicioService !== 'undefined')
      ? InicioService
      : (typeof require !== 'undefined' ? require('./InicioService').InicioService : null);
    return IniClass ? new IniClass({ repository: this.repo, reloj: this.reloj }) : null;
  }

  _resolverCatalogoService_() {
    if (this.catalogoService) return this.catalogoService;
    const CatClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    return CatClass ? new CatClass({ repository: this.repo }) : null;
  }

  _resolverCache_(cacheIny) {
    if (cacheIny) return cacheIny;
    if (this.cacheService) return this.cacheService;
    if (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function') {
      try { return CacheService.getScriptCache(); } catch (e) { return null; }
    }
    return null;
  }

  _contarCeldasLibro_(opts) {
    if (opts && Number.isFinite(Number(opts.celdasUsadas))) {
      return Number(opts.celdasUsadas);
    }
    const ss = this.repo && typeof this.repo.getSpreadsheet === 'function' ? this.repo.getSpreadsheet() : null;
    if (!ss) return 0;
    const hojas = typeof ss.getSheets === 'function'
      ? (ss.getSheets() || [])
      : (ss.sheets instanceof Map ? Array.from(ss.sheets.values()) : (ss.sheets && typeof ss.sheets === 'object' ? Object.values(ss.sheets) : []));
    let total = 0;
    for (const sh of hojas) {
      if (!sh) continue;
      const filas = typeof sh.getMaxRows === 'function'
        ? Number(sh.getMaxRows() || 0)
        : (typeof sh.getLastRow === 'function' ? Number(sh.getLastRow() || 0) : 0);
      const cols = typeof sh.getMaxColumns === 'function'
        ? Number(sh.getMaxColumns() || 0)
        : (typeof sh.getLastColumn === 'function' ? Number(sh.getLastColumn() || 0) : 0);
      total += Math.max(0, filas) * Math.max(0, cols);
    }
    return total;
  }

  /**
   * Ejecuta las 11 comprobaciones (5 ROJO + 6 ÁMBAR), guarda una fila en AUDITORIA
   * y devuelve el informe completo.
   *
   * @param {string|Date} [fecha]
   * @param {Object} [options]
   * @returns {Object}
   */
  auditar(fecha, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const t0 = Date.now();
    const ahora = _ahoraAud_(opts.reloj !== undefined ? opts.reloj : this.reloj);
    const ahoraMs = ahora.getTime();
    const fechaCanonica = _fechaAud_(fecha) || _hoyAud_(ahora);
    const origen = String(opts.origen || 'MANUAL').trim().toUpperCase();

    if (this.repo && typeof this.repo.preloadTables === 'function') {
      this.repo.preloadTables([
        'MOVIMIENTOS',
        'CAPAS_FIFO',
        'CONSUMOS_FIFO',
        'STOCK_ACTUAL',
        'IMPORTACIONES',
        'DOCUMENTOS',
        'CONFECCIONES_PENDIENTES',
        'PENDIENTES',
        'REPROCESOS',
        'REPROCESO_LINEAS',
        'ATRIBUTOS',
        'REGLAS_CLASIFICACION',
        'CATALOGO',
        'AGRUPACIONES',
        'PARTE_LINEAS'
      ]);
    }

    const movimientos = this._leerTabla_('getMovimientos');
    const capas = this._leerTabla_('getCapasFifo');
    const consumos = this._leerTabla_('getConsumosFifo');
    const stockActual = this._leerTabla_('getStockActual');
    const importaciones = this._leerTabla_('getImportaciones');
    const confeccionesPend = this._leerTabla_('getConfeccionesPendientes');
    const pendientes = this._leerTabla_('getPendientes');

    const catSvc = this._resolverCatalogoService_();
    const catalogoConfig = (catSvc && typeof catSvc.obtenerConfiguracion === 'function')
      ? catSvc.obtenerConfiguracion()
      : { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };

    const ejecutarCheck = (id, nivel, titulo, fn) => {
      try {
        if (opts.inyectarFalloEn && String(opts.inyectarFalloEn) === id) {
          throw new Error(`Fallo simulado en ${id}`);
        }
        const res = fn();
        return Object.assign({ id, nivel, titulo, estado: 'OK', detalle: '', datos: {} }, res || {});
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        return {
          id,
          nivel,
          estado: 'FALLO',
          titulo,
          detalle: `Error interno al comprobar ${titulo.toLowerCase()}: ${msg}. Avisa al responsable.`,
          datos: { error: msg }
        };
      }
    };

    const comprobaciones = [];

    // R1_CONSISTENCIA
    comprobaciones.push(ejecutarCheck('R1_CONSISTENCIA', 'ROJO', 'Consistencia del libro y capas', () => {
      const movSvc = this._resolverMovementService_();
      if (!movSvc || typeof movSvc.comprobarConsistencia !== 'function') {
        throw new Error('MovementService.comprobarConsistencia no está disponible');
      }
      const c = movSvc.comprobarConsistencia();
      if (c && c.consistente) {
        return { estado: 'OK', detalle: 'El libro de movimientos, las capas FIFO y el stock actual coinciden.', datos: { capas: capas.length } };
      }
      const dStock = (c && Array.isArray(c.diferenciasStock)) ? c.diferenciasStock : [];
      const dCapas = (c && Array.isArray(c.diferenciasCapas)) ? c.diferenciasCapas : [];
      let ej = '';
      if (dStock.length > 0) {
        const d0 = dStock[0];
        const nom = _parLegibleAud_(d0.codigo_articulo || d0.articulo, d0.codigo_envase || d0.envase);
        ej = `${nom}: stock guardado (${d0.vivo !== undefined ? d0.vivo : d0.cajas_actuales}) distinto al reconstruido (${d0.reconstruido}). `;
      } else if (dCapas.length > 0) {
        ej = `Capa ${dCapas[0].id_capa || ''} no coincide con el libro (${dCapas.length} diferencia${dCapas.length === 1 ? '' : 's'}). `;
      }
      return {
        estado: 'FALLO',
        detalle: `${ej}Avisa al responsable; no hagas ajustes hasta revisarlo.`,
        datos: { diferencias_stock: dStock.length, diferencias_capas: dCapas.length }
      };
    }));

    // R2_CAPAS
    comprobaciones.push(ejecutarCheck('R2_CAPAS', 'ROJO', 'Integridad de capas FIFO y consumos', () => {
      const idsMovAnulados = new Set();
      const movEstadoPorId = new Map();
      for (const m of movimientos) {
        if (!m) continue;
        const idM = String(m.id_movimiento || '').trim();
        const est = String(m.estado || '').trim().toUpperCase();
        if (idM) movEstadoPorId.set(idM, est);
        if (est === 'CONFIRMADO' && String(m.tipo_movimiento || '').trim().toUpperCase() === 'ANULACION' && m.id_movimiento_ref) {
          idsMovAnulados.add(String(m.id_movimiento_ref).trim());
        }
      }
      const consumidoPorCapa = new Map();
      for (const co of consumos) {
        if (!co || !co.id_capa) continue;
        const idM = String(co.id_movimiento || '').trim();
        if (idM && (idsMovAnulados.has(idM) || movEstadoPorId.get(idM) === 'ANULADO')) continue;
        const idC = String(co.id_capa).trim();
        consumidoPorCapa.set(idC, (consumidoPorCapa.get(idC) || 0) + Number(co.cajas || 0));
      }

      const fallos = [];
      for (const capa of capas) {
        if (!capa) continue;
        const estCapa = String(capa.estado_capa || '').trim().toUpperCase();
        if (estCapa === 'ANULADA') continue;
        const idC = String(capa.id_capa || '').trim();
        const ini = Number(capa.cajas_iniciales || 0);
        const cons = Number(capa.cajas_consumidas || 0);
        const rest = Number(capa.cajas_restantes || 0);
        const sumCons = consumidoPorCapa.get(idC) || 0;
        const nom = _parLegibleAud_(capa.codigo_articulo, capa.codigo_envase);

        if (rest < 0) {
          fallos.push({ id_capa: idC, tipo: 'RESTANTES_NEGATIVO', texto: `${nom} (capa ${idC}): cajas restantes negativas (${rest})` });
        } else if (ini - cons !== rest) {
          fallos.push({ id_capa: idC, tipo: 'ECUACION_CAPA', texto: `${nom} (capa ${idC}): iniciales (${ini}) − consumidas (${cons}) no cuadra con restantes (${rest})` });
        } else if (sumCons !== cons) {
          fallos.push({ id_capa: idC, tipo: 'CONSUMOS_NO_CUADRAN', texto: `${nom} (capa ${idC}): suma de consumos (${sumCons}) distinta de cajas consumidas (${cons})` });
        }
      }
      if (fallos.length === 0) {
        return { estado: 'OK', detalle: 'Todas las capas activas cuadran con sus consumos FIFO.', datos: { capas_revisadas: capas.length } };
      }
      const extra = fallos.length > 1 ? ` (+${fallos.length - 1} más)` : '';
      return {
        estado: 'FALLO',
        detalle: `${fallos[0].texto}${extra}. Avisa al responsable; no hagas ajustes hasta revisarlo.`,
        datos: { total_fallos: fallos.length, muestra: fallos.slice(0, 5) }
      };
    }));

    // R3_LIBRO
    comprobaciones.push(ejecutarCheck('R3_LIBRO', 'ROJO', 'Stock actual frente al libro de movimientos', () => {
      const sumaLibro = new Map();
      const metaPar = new Map();
      for (const m of movimientos) {
        if (!m) continue;
        if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
        const k = `${_normAud_(m.codigo_articulo)}|${_normAud_(m.codigo_envase)}`;
        const delta = Number(m.signo || 0) * Math.abs(Number(m.cajas || 0));
        sumaLibro.set(k, (sumaLibro.get(k) || 0) + delta);
        if (!metaPar.has(k)) metaPar.set(k, { articulo: m.codigo_articulo, envase: m.codigo_envase });
      }
      const mapaStock = new Map();
      for (const s of stockActual) {
        if (!s) continue;
        const k = `${_normAud_(s.codigo_articulo)}|${_normAud_(s.codigo_envase)}`;
        mapaStock.set(k, (mapaStock.get(k) || 0) + Number(s.cajas_actuales || 0));
        if (!metaPar.has(k)) metaPar.set(k, { articulo: s.codigo_articulo, envase: s.codigo_envase });
      }
      const claves = new Set([...sumaLibro.keys(), ...mapaStock.keys()]);
      const diffs = [];
      for (const k of claves) {
        const vStock = mapaStock.get(k) || 0;
        const vLibro = sumaLibro.get(k) || 0;
        if (vStock !== vLibro) {
          const info = metaPar.get(k) || {};
          diffs.push({ clave: k, nombre: _parLegibleAud_(info.articulo, info.envase), stock: vStock, libro: vLibro });
        }
      }
      if (diffs.length === 0) {
        return { estado: 'OK', detalle: 'El stock actual de cada artículo y envase coincide con sus movimientos.', datos: { pares_revisados: claves.size } };
      }
      const d0 = diffs[0];
      const extra = diffs.length > 1 ? ` (+${diffs.length - 1} más)` : '';
      return {
        estado: 'FALLO',
        detalle: `${d0.nombre}: el stock (${d0.stock}) no coincide con la suma de sus movimientos (${d0.libro})${extra}. Avisa al responsable; no hagas ajustes hasta revisarlo.`,
        datos: { total_diferencias: diffs.length, muestra: diffs.slice(0, 5) }
      };
    }));

    // R4_CUENTA_DIA
    comprobaciones.push(ejecutarCheck('R4_CUENTA_DIA', 'ROJO', 'Cuenta diaria de campaña', () => {
      const iniSvc = this._resolverInicioService_();
      if (!iniSvc || typeof iniSvc.obtenerInicio !== 'function') {
        throw new Error('InicioService no está disponible');
      }
      const ini = iniSvc.obtenerInicio({ hoy: fechaCanonica, sinCache: true, incluirCierre: false });
      const serie = Array.isArray(ini && ini.serie_campana) ? ini.serie_campana : [];
      const fallos = [];
      for (let i = 1; i < serie.length; i++) {
        const prev = serie[i - 1];
        const cur = serie[i];
        const calc = Number(prev.stock || 0) + Number(cur.entradas || 0) - Number(cur.salidas || 0) + Number(cur.confeccion_neta || 0) + Number(cur.ajustes || 0);
        if (calc !== Number(cur.stock || 0)) {
          fallos.push({ fecha: cur.fecha, esperado: calc, real: Number(cur.stock || 0) });
        }
      }
      if (fallos.length === 0) {
        return { estado: 'OK', detalle: 'La cuenta diaria cuadra todos los días de la campaña.', datos: { dias_revisados: serie.length } };
      }
      const f0 = fallos[0];
      return {
        estado: 'FALLO',
        detalle: `Día ${_ddMmAud_(f0.fecha)}: la cuenta diaria suma ${f0.esperado} cajas pero el cierre marca ${f0.real}. Avisa al responsable; no hagas ajustes hasta revisarlo.`,
        datos: { total_fallos: fallos.length, muestra: fallos.slice(0, 5) }
      };
    }));

    // R5_IMPORTACIONES
    comprobaciones.push(ejecutarCheck('R5_IMPORTACIONES', 'ROJO', 'Contadores de líneas en importaciones', () => {
      const desde14 = _sumarDiasAud_(fechaCanonica, -14);
      const fallos = [];
      let revisadas = 0;
      for (const imp of importaciones) {
        if (!imp) continue;
        if (String(imp.estado || '').trim().toUpperCase() !== 'CONFIRMADA') continue;
        const fImp = _fechaAud_(imp.fecha_hora);
        if (fImp && fImp < desde14) continue;
        if (imp.lineas_csv === undefined || imp.lineas_csv === null || imp.lineas_csv === '') continue;
        const totalCsv = Number(imp.lineas_csv);
        if (!Number.isFinite(totalCsv)) continue;
        revisadas++;
        const suma =
          Number(imp.lineas_ok || 0) +
          Number(imp.lineas_no_seguidas || 0) +
          Number(imp.lineas_abono || 0) +
          Number(imp.lineas_series_ignoradas || 0) +
          Number(imp.lineas_pendientes || 0) +
          Number(imp.lineas_cliente_excluido || 0) +
          Number(imp.lineas_anteriores_corte || 0) +
          Number(imp.lineas_error || 0);
        if (suma !== totalCsv) {
          fallos.push({ id_importacion: imp.id_importacion || '', suma, total_csv: totalCsv });
        }
      }
      if (fallos.length === 0) {
        return { estado: 'OK', detalle: 'Todas las importaciones recientes cuadran sus contadores de líneas.', datos: { importaciones_revisadas: revisadas } };
      }
      const f0 = fallos[0];
      return {
        estado: 'FALLO',
        detalle: `Importación ${f0.id_importacion || 'reciente'}: los contadores suman ${f0.suma} líneas pero el CSV tenía ${f0.total_csv}. Avisa al responsable antes de volver a importar.`,
        datos: { total_fallos: fallos.length, muestra: fallos.slice(0, 5) }
      };
    }));

    // A1_DEUDAS_VIEJAS
    comprobaciones.push(ejecutarCheck('A1_DEUDAS_VIEJAS', 'AMBAR', 'Deudas de confección de más de 48 h', () => {
      const viejas = [];
      for (const d of confeccionesPend) {
        if (!d) continue;
        if (String(d.estado || '').trim().toUpperCase() !== 'DEUDA') continue;
        const fRef = _fechaAud_(d.fecha);
        const dtMs = d.fecha_hora ? Date.parse(String(d.fecha_hora)) : (fRef ? Date.parse(`${fRef}T00:00:00Z`) : NaN);
        const horas = Number.isFinite(dtMs) ? ((ahoraMs - dtMs) / 3600000) : (_diasEntreAud_(fRef, fechaCanonica) * 24);
        if (horas > 48) {
          viejas.push({
            id: d.id || '',
            articulo: d.destino_articulo || '',
            envase: d.destino_envase || '',
            documento_ref: String(d.documento_ref || '').trim(),
            cajas: Number(d.cajas || 0),
            dias: Math.max(2, Math.floor(horas / 24))
          });
        }
      }
      if (viejas.length === 0) {
        return { estado: 'OK', detalle: 'No hay deudas abiertas de más de 48 horas.', datos: { total: 0 } };
      }
      const v0 = viejas[0];
      const nom = _parLegibleAud_(v0.articulo, v0.envase);
      const docTxt = v0.documento_ref ? ` (albarán ${v0.documento_ref})` : '';
      const extra = viejas.length > 1 ? ` y ${viejas.length - 1} más` : '';
      return {
        estado: 'FALLO',
        detalle: `${nom}${docTxt}: ${v0.cajas} cajas en deuda desde hace ${v0.dias} días${extra}. Revisa si falta importar compras o asignar el origen en el cierre.`,
        datos: { total: viejas.length, deudas: viejas.slice(0, 10) }
      };
    }));

    // A2_KG_POR_CAJA
    comprobaciones.push(ejecutarCheck('A2_KG_POR_CAJA', 'AMBAR', 'Peso por caja anómalo (posible envase equivocado)', () => {
      const desde3 = _sumarDiasAud_(fechaCanonica, -2);
      const porPar = new Map();
      for (let i = 0; i < movimientos.length; i++) {
        const m = movimientos[i];
        if (!m) continue;
        if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
        const tipo = String(m.tipo_movimiento || '').trim().toUpperCase();
        if (tipo !== 'ENTRADA' && tipo !== 'SALIDA') continue;
        const cajas = Math.abs(Number(m.cajas || 0));
        const kg = Math.abs(Number(m.kg_informativo || 0));
        if (!(cajas > 0) || !(kg > 0)) continue;
        const k = `${_normAud_(m.codigo_articulo)}|${_normAud_(m.codigo_envase)}`;
        if (!porPar.has(k)) porPar.set(k, []);
        porPar.get(k).push({
          idx: i,
          fecha: _fechaAud_(m.fecha_negocio) || _fechaAud_(m.fecha_hora),
          ratio: kg / cajas,
          articulo: m.codigo_articulo,
          envase: m.codigo_envase,
          documento_ref: String(m.documento_ref || '').trim()
        });
      }

      const anomalias = [];
      for (const lista of porPar.values()) {
        if (lista.length < 6) continue;
        for (let i = 0; i < lista.length; i++) {
          const it = lista[i];
          if (!it.fecha || it.fecha < desde3 || it.fecha > fechaCanonica) continue;
          const prevs = [];
          for (let j = 0; j < lista.length; j++) {
            if (j === i) continue;
            if (lista[j].fecha < it.fecha || (lista[j].fecha === it.fecha && lista[j].idx < it.idx)) {
              prevs.push(lista[j].ratio);
            }
          }
          if (prevs.length < 5) continue;
          const med = _medianaAud_(prevs);
          if (!(med > 0)) continue;
          const desv = Math.abs(it.ratio - med) / med;
          if (desv > 0.35) {
            anomalias.push({
              nombre: _parLegibleAud_(it.articulo, it.envase),
              documento_ref: it.documento_ref,
              kg_caja: Number(it.ratio.toFixed(2)),
              mediana: Number(med.toFixed(2)),
              desviacion_pct: Math.round(desv * 100)
            });
          }
        }
      }
      if (anomalias.length === 0) {
        return { estado: 'OK', detalle: 'Sin pesos por caja fuera de lo habitual en los últimos 3 días.', datos: { total: 0 } };
      }
      const a0 = anomalias[0];
      const docTxt = a0.documento_ref ? ` en ${a0.documento_ref}` : '';
      const extra = anomalias.length > 1 ? ` (+${anomalias.length - 1} más)` : '';
      return {
        estado: 'FALLO',
        detalle: `${a0.nombre}${docTxt}: ${a0.kg_caja} kg/caja frente a lo habitual (${a0.mediana} kg/caja)${extra}. Posible envase equivocado en Hispatec; revisa el albarán.`,
        datos: { total: anomalias.length, muestra: anomalias.slice(0, 5) }
      };
    }));

    // A3_AJUSTES_REPETIDOS
    comprobaciones.push(ejecutarCheck('A3_AJUSTES_REPETIDOS', 'AMBAR', 'Variedades con 3 o más ajustes manuales en 7 días', () => {
      const desde7 = _sumarDiasAud_(fechaCanonica, -6);
      const clasificarFn = typeof clasificarCombinacion === 'function'
        ? clasificarCombinacion
        : (typeof global !== 'undefined' && typeof global.clasificarCombinacion === 'function' ? global.clasificarCombinacion : null);
      const motivosExcluidos = new Set([
        'STOCK_INICIAL',
        'CONFECCION',
        'A_CONFECCION',
        'REPROCESO',
        'PENDIENTE_ORIGEN',
        'SALDO_DEUDA'
      ]);
      const conteoPorVar = new Map();
      for (const m of movimientos) {
        if (!m) continue;
        if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
        if (String(m.tipo_movimiento || '').trim().toUpperCase() !== 'AJUSTE') continue;
        const mot = String(m.motivo_ajuste || '').trim().toUpperCase();
        const orig = String(m.origen_dato || '').trim().toUpperCase();
        const ref = String(m.id_documento_ref || '').trim().toUpperCase();
        if (orig !== '' && orig !== 'MANUAL') continue;
        if (motivosExcluidos.has(mot) || ref.startsWith('REPROCESO:')) {
          continue;
        }
        const f = _fechaAud_(m.fecha_negocio) || _fechaAud_(m.fecha_hora);
        if (!f || f < desde7 || f > fechaCanonica) continue;
        let grupo = '';
        if (clasificarFn) {
          const res = clasificarFn(_normAud_(m.codigo_articulo), _normAud_(m.codigo_envase), catalogoConfig);
          if (res && res.cajones && res.cajones.COMERCIAL && res.cajones.COMERCIAL.grupo) {
            grupo = String(res.cajones.COMERCIAL.grupo).trim();
          }
        }
        const nombreGrupo = grupo || String(m.codigo_articulo || 'Sin agrupar').trim();
        conteoPorVar.set(nombreGrupo, (conteoPorVar.get(nombreGrupo) || 0) + 1);
      }
      const repetidas = [];
      for (const [g, n] of conteoPorVar.entries()) {
        if (n >= 3) repetidas.push({ variedad: _legibleAud_(g), ajustes: n });
      }
      repetidas.sort((a, b) => b.ajustes - a.ajustes);
      if (repetidas.length === 0) {
        return { estado: 'OK', detalle: 'Ninguna variedad acumula 3 o más ajustes manuales en 7 días.', datos: { total: 0 } };
      }
      const r0 = repetidas[0];
      const extra = repetidas.length > 1 ? ` y ${repetidas.length - 1} variedad${repetidas.length === 2 ? '' : 'es'} más` : '';
      return {
        estado: 'FALLO',
        detalle: `${r0.variedad} lleva ${r0.ajustes} ajustes manuales en los últimos 7 días${extra}. Revisa si falta una receta, una equivalencia o un paso de carga.`,
        datos: { total: repetidas.length, variedades: repetidas }
      };
    }));

    // A4_MODIFICADOS_ERP
    comprobaciones.push(ejecutarCheck('A4_MODIFICADOS_ERP', 'AMBAR', 'Albaranes cambiados en Hispatec sin revisar (> 2 días)', () => {
      const viejos = [];
      for (const p of pendientes) {
        if (!p) continue;
        if (String(p.estado || '').trim().toUpperCase() !== 'PENDIENTE') continue;
        if (String(p.motivo || '').trim().toUpperCase() !== 'MODIFICADO_EN_ERP') continue;
        const fAlta = _fechaAud_(p.fecha_alta);
        const dtMs = p.fecha_alta ? Date.parse(String(p.fecha_alta)) : NaN;
        const horas = Number.isFinite(dtMs) ? ((ahoraMs - dtMs) / 3600000) : (_diasEntreAud_(fAlta, fechaCanonica) * 24);
        if (horas > 48) {
          viejos.push({
            documento: String(p.documento_ref || p.id_documento || '').trim(),
            dias: Math.max(2, Math.floor(horas / 24))
          });
        }
      }
      if (viejos.length === 0) {
        return { estado: 'OK', detalle: 'No hay albaranes cambiados en Hispatec pendientes desde hace más de 2 días.', datos: { total: 0 } };
      }
      const v0 = viejos[0];
      const extra = viejos.length > 1 ? ` y ${viejos.length - 1} más` : '';
      return {
        estado: 'FALLO',
        detalle: `Albarán ${v0.documento || 'modificado'} lleva ${v0.dias} días pendiente de revisar${extra}. Ábrelo en Importar → Pendientes para aplicar o descartar el cambio.`,
        datos: { total: viejos.length, albaranes: viejos.slice(0, 10) }
      };
    }));

    // A5_CELDAS
    comprobaciones.push(ejecutarCheck('A5_CELDAS', 'AMBAR', 'Capacidad del libro de Google Sheets', () => {
      const usadas = this._contarCeldasLibro_(opts);
      const pct = usadas / AUDITORIA_LIMITE_CELDAS_;
      const pctTxt = Math.round(pct * 100);
      if (pct < AUDITORIA_UMBRAL_CELDAS_) {
        return { estado: 'OK', detalle: `El libro usa ${_fmtMilesAud_(usadas)} celdas (${pctTxt} % del límite).`, datos: { celdas: usadas, porcentaje: pctTxt } };
      }
      return {
        estado: 'FALLO',
        detalle: `El libro alcanza ${_fmtMilesAud_(usadas)} celdas (${pctTxt} % del límite de 10.000.000). Avisa al responsable para archivar histórico antiguo antes de llenarlo.`,
        datos: { celdas: usadas, porcentaje: pctTxt }
      };
    }));

    // A6_SIN_IMPORTAR
    comprobaciones.push(ejecutarCheck('A6_SIN_IMPORTAR', 'AMBAR', 'Importación reciente de ventas', () => {
      if (!_esLaborableAud_(fechaCanonica)) {
        return { estado: 'OK', detalle: 'Fin de semana: no se exige importación de ventas.', datos: { laborable: false } };
      }
      let ultimaMs = -Infinity;
      for (const imp of importaciones) {
        if (!imp) continue;
        if (String(imp.estado || '').trim().toUpperCase() !== 'CONFIRMADA') continue;
        const tipo = String(imp.tipo_csv || '').trim().toUpperCase();
        if (!tipo.includes('VENTA') && !tipo.includes('SALIDA')) continue;
        const ms = Date.parse(String(imp.fecha_hora || ''));
        if (Number.isFinite(ms) && ms > ultimaMs) ultimaMs = ms;
      }
      const horasSin = Number.isFinite(ultimaMs) ? ((ahoraMs - ultimaMs) / 3600000) : Infinity;
      if (horasSin <= 30) {
        return { estado: 'OK', detalle: 'Hay una importación de ventas confirmada en las últimas 30 horas.', datos: { horas_desde_ultima: Math.round(horasSin) } };
      }
      return {
        estado: 'FALLO',
        detalle: 'No se ha importado ningún CSV de ventas en las últimas 30 horas (día laborable). Comprueba si falta subir el fichero de Hispatec.',
        datos: { horas_desde_ultima: Number.isFinite(horasSin) ? Math.round(horasSin) : null }
      };
    }));

    const avisosAdicionales = [];
    avisosAdicionales.push(ejecutarCheck('A7_ENTRA_SIN_SALIR', 'AMBAR', 'Artículos que entran pero no salen en 7 días', () => {
      const desde7 = _sumarDiasAud_(fechaCanonica, -7);
      const clasificarFn = typeof clasificarCombinacion === 'function'
        ? clasificarCombinacion
        : (typeof global !== 'undefined' && typeof global.clasificarCombinacion === 'function' ? global.clasificarCombinacion : null);
      const porArt = new Map();
      for (const m of movimientos) {
        if (!m) continue;
        if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
        const artNorm = _normAud_(m.codigo_articulo);
        if (!artNorm) continue;
        const f = _fechaAud_(m.fecha_negocio) || _fechaAud_(m.fecha_hora);
        if (!f || f > fechaCanonica) continue;
        const envNorm = _normAud_(m.codigo_envase);
        if (!porArt.has(artNorm)) {
          porArt.set(artNorm, {
            rawArticulo: String(m.codigo_articulo || artNorm).trim(),
            primeraFecha: f,
            stockAntes: 0,
            stockFinal: 0,
            entradas7: 0,
            salidas7: 0,
            envases: new Set()
          });
        }
        const info = porArt.get(artNorm);
        if (f < info.primeraFecha) info.primeraFecha = f;
        if (envNorm) info.envases.add(envNorm);
        const delta = Number(m.signo || 0) * Math.abs(Number(m.cajas || 0));
        info.stockFinal += delta;
        if (f < desde7) {
          info.stockAntes += delta;
        } else {
          const tipo = String(m.tipo_movimiento || '').trim().toUpperCase();
          const mot = String(m.motivo_ajuste || '').trim().toUpperCase();
          const orig = String(m.origen_dato || '').trim().toUpperCase();
          const esAjusteNoSalida = tipo === 'AJUSTE' && (mot === 'RECUENTO' || mot === 'ANCLAJE' || mot === 'CORRECCION');
          if (tipo === 'ENTRADA' && mot !== 'STOCK_INICIAL' && orig !== 'STOCK_INICIAL') {
            info.entradas7 += Math.abs(Number(m.cajas || 0));
          } else if (delta < 0 && tipo !== 'ANULACION' && !esAjusteNoSalida) {
            info.salidas7 += Math.abs(Number(m.cajas || 0));
          }
        }
      }

      const detectados = [];
      for (const [artNorm, info] of porArt.entries()) {
        if (!info.primeraFecha || _diasEntreAud_(info.primeraFecha, fechaCanonica) < 7) continue;
        if (!(info.entradas7 > 0) || info.salidas7 > 0) continue;
        if (!(info.stockFinal > info.stockAntes)) continue;
        if (typeof clasificarFn === 'function') {
          const envs = info.envases.size > 0 ? Array.from(info.envases) : [''];
          const algunoSeguido = envs.some(e => {
            const resClas = clasificarFn(artNorm, e, catalogoConfig);
            return resClas && resClas.seguimiento === 'SEGUIDA';
          });
          if (!algunoSeguido) continue;
        }
        const nom = _legibleAud_(info.rawArticulo || artNorm) || artNorm;
        detectados.push({
          articulo: artNorm,
          articulo_legible: nom,
          entradas: info.entradas7,
          stock_antes: info.stockAntes,
          stock_actual: info.stockFinal,
          mensaje: `${nom}: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?`
        });
      }

      if (detectados.length === 0) {
        return { estado: 'OK', detalle: 'Todos los artículos seguidos con entradas recientes registran salidas.', datos: { total: 0, articulos: [] } };
      }
      return {
        estado: 'FALLO',
        detalle: detectados.map(d => d.mensaje).join(' · '),
        datos: { total: detectados.length, articulos: detectados }
      };
    }));

    const todasComps = comprobaciones.concat(avisosAdicionales);
    const rojos = todasComps.filter(c => c.nivel === 'ROJO' && c.estado === 'FALLO').length;
    const ambares = todasComps.filter(c => c.nivel === 'AMBAR' && c.estado === 'FALLO').length;
    const estado = rojos > 0 ? 'ROJO' : (ambares > 0 ? 'AMBAR' : 'VERDE');
    const duracionMs = Math.max(0, Date.now() - t0);
    const fechaHoraIso = ahora.toISOString();

    const resultado = {
      fecha: fechaCanonica,
      fecha_hora: fechaHoraIso,
      hora: _horaMadridAud_(ahora),
      origen,
      estado,
      rojos,
      ambares,
      duracion_ms: duracionMs,
      comprobaciones,
      avisos_adicionales: avisosAdicionales
    };

    if (opts.guardar !== false && this.repo && typeof this.repo.appendAuditoria === 'function') {
      this.repo.appendAuditoria([{
        fecha: fechaCanonica,
        fecha_hora: fechaHoraIso,
        origen,
        estado,
        rojos,
        ambares,
        duracion_ms: duracionMs,
        json: JSON.stringify(resultado)
      }]);
    }

    const cache = this._resolverCache_(opts.cacheService);
    if (cache && typeof cache.put === 'function') {
      try {
        const ver = (this.repo && typeof this.repo.getDatosVersion === 'function') ? this.repo.getDatosVersion() : '0';
        cache.put(`ultima_auditoria:v1:${ver}`, JSON.stringify(resultado), AUDITORIA_CACHE_TTL_SEG_);
      } catch (e) {}
    }

    return resultado;
  }

  /**
   * Devuelve la última auditoría guardada en AUDITORIA (cacheada por versión de datos).
   *
   * @param {Object} [options]
   * @returns {Object|null}
   */
  ultimaAuditoria(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const cache = this._resolverCache_(opts.cacheService);
    const ver = (this.repo && typeof this.repo.getDatosVersion === 'function') ? this.repo.getDatosVersion() : '0';
    const clave = `ultima_auditoria:v1:${ver}`;
    if (!opts.sinCache && cache && typeof cache.get === 'function') {
      try {
        const crudo = cache.get(clave);
        if (crudo) return JSON.parse(crudo);
      } catch (e) {}
    }
    const filas = this._leerTabla_('getAuditoria');
    if (filas.length === 0) return null;
    const ultima = _parsearFilaAuditoria_(filas[filas.length - 1]);
    if (ultima && !opts.sinCache && cache && typeof cache.put === 'function') {
      try { cache.put(clave, JSON.stringify(ultima), AUDITORIA_CACHE_TTL_SEG_); } catch (e) {}
    }
    return ultima;
  }
}

/**
 * Envía el correo matinal de autoauditoría (07:30) si la última auditoría está en ROJO
 * o tiene algún ÁMBAR nuevo que no estuviera en la auditoría del día anterior.
 * Nunca lanza excepciones y deja constancia en LOG_OPERACIONES.
 *
 * @param {Object} [options]
 * @returns {{ enviado: boolean, motivo: string, destinatarios?: Array<string>, asunto?: string }}
 */
function enviarCorreoAuditoria_(options = {}) {
  const opts = options && typeof options === 'object' ? options : {};
  const RepoClass = (typeof SheetsRepository !== 'undefined')
    ? SheetsRepository
    : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
  const repo = opts.repository || (RepoClass ? new RepoClass() : null);

  const registrarLog = (estado, obs) => {
    try {
      if (repo && typeof repo.appendLogOperacion === 'function') {
        repo.appendLogOperacion({
          id_log: typeof nuevoId === 'function' ? nuevoId('LOG') : `LOG-${Date.now()}`,
          usuario: 'SISTEMA',
          operacion: 'CORREO_AUDITORIA',
          referencia: _hoyAud_(opts.reloj || opts.clock),
          estado,
          observaciones: String(obs || '')
        });
      }
    } catch (e) {}
  };

  try {
    const filas = (repo && typeof repo.getAuditoria === 'function') ? (repo.getAuditoria() || []) : [];
    if (filas.length === 0) {
      registrarLog('OMITIDO', 'Sin auditorías registradas.');
      return { enviado: false, motivo: 'SIN_DATOS' };
    }
    const ultima = _parsearFilaAuditoria_(filas[filas.length - 1]);
    if (!ultima || ultima.estado === 'VERDE') {
      registrarLog('OMITIDO', 'Autoauditoría en verde; no se envía correo.');
      return { enviado: false, motivo: 'VERDE' };
    }

    const todasUltima = (ultima.comprobaciones || []).concat(ultima.avisos_adicionales || []);
    const fallosRojos = todasUltima.filter(c => c && c.nivel === 'ROJO' && c.estado === 'FALLO');
    const fallosAmbar = todasUltima.filter(c => c && c.nivel === 'AMBAR' && c.estado === 'FALLO');

    if (fallosRojos.length === 0) {
      // Buscar última auditoría de un día anterior para no repetir ámbares ya avisados ayer
      let prevDia = null;
      for (let i = filas.length - 2; i >= 0; i--) {
        const cand = _parsearFilaAuditoria_(filas[i]);
        if (cand && cand.fecha && cand.fecha < ultima.fecha) {
          prevDia = cand;
          break;
        }
      }
      const prevComps = prevDia ? (prevDia.comprobaciones || []).concat(prevDia.avisos_adicionales || []) : [];
      const ambaresPrev = new Set(
        prevComps
          .filter(c => c && c.nivel === 'AMBAR' && c.estado === 'FALLO')
          .map(c => String(c.id || ''))
      );
      const ambaresNuevos = fallosAmbar.filter(c => !ambaresPrev.has(String(c.id || '')));
      if (ambaresNuevos.length === 0) {
        registrarLog('OMITIDO', 'Ámbares ya avisados el día anterior; no se repite el correo.');
        return { enviado: false, motivo: 'AMBAR_REPETIDO' };
      }
    }

    const props = opts.propertiesService
      || (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function'
        ? PropertiesService.getScriptProperties()
        : null);
    const rawAud = props && typeof props.getProperty === 'function' ? String(props.getProperty('AUDITORIA_DESTINATARIOS') || '').trim() : '';
    const rawParte = props && typeof props.getProperty === 'function' ? String(props.getProperty('PARTE_DESTINATARIOS') || '').trim() : '';
    const rawDest = rawAud || rawParte;
    const destinatarios = rawDest.split(/[,;\n]+/).map(s => s.trim()).filter(Boolean);
    if (destinatarios.length === 0) {
      registrarLog('OMITIDO', 'Sin destinatarios configurados (AUDITORIA_DESTINATARIOS / PARTE_DESTINATARIOS).');
      return { enviado: false, motivo: 'SIN_DESTINATARIOS' };
    }

    const mailApp = opts.mailApp || (typeof MailApp !== 'undefined' ? MailApp : null);
    if (!mailApp || typeof mailApp.sendEmail !== 'function') {
      registrarLog('ERROR', 'MailApp no está disponible.');
      return { enviado: false, motivo: 'SIN_MAILAPP' };
    }

    const partes = [];
    if (fallosRojos.length > 0) partes.push(`${fallosRojos.length} ${fallosRojos.length === 1 ? 'error' : 'errores'}`);
    if (fallosAmbar.length > 0) partes.push(`${fallosAmbar.length} ${fallosAmbar.length === 1 ? 'aviso' : 'avisos'}`);
    const asunto = `Stock Light · autoauditoría ${_ddMmAud_(ultima.fecha)}: ${partes.join(', ')}`;

    let urlApp = String(opts.urlApp || '').trim();
    if (!urlApp && typeof ScriptApp !== 'undefined' && ScriptApp && typeof ScriptApp.getService === 'function') {
      try { urlApp = String(ScriptApp.getService().getUrl() || '').trim(); } catch (e) {}
    }

    const lineasCuerpo = [
      `Autoauditoría de Stock Light (${_ddMmAud_(ultima.fecha)}${ultima.hora ? ' · ' + ultima.hora : ''})`,
      ''
    ];
    for (const c of fallosRojos.concat(fallosAmbar)) {
      lineasCuerpo.push(`[${c.nivel}] ${c.titulo}`);
      lineasCuerpo.push(`  ${c.detalle}`);
    }
    if (urlApp) {
      lineasCuerpo.push('', `Abrir Stock Light: ${urlApp}`);
    }

    mailApp.sendEmail({
      to: destinatarios.join(','),
      subject: asunto,
      body: lineasCuerpo.join('\n')
    });

    registrarLog('OK', `Enviado a ${destinatarios.join(', ')} (${asunto})`);
    return { enviado: true, motivo: 'OK', destinatarios, asunto };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    registrarLog('ERROR', `Fallo enviando correo de autoauditoría: ${msg}`);
    return { enviado: false, motivo: 'ERROR', error: msg };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    AuditoriaService,
    enviarCorreoAuditoria_,
    _parsearFilaAuditoria_,
    AUDITORIA_LIMITE_CELDAS_,
    AUDITORIA_UMBRAL_CELDAS_
  };
}
