/**
 * STOCK-LIGHT — InicioService.js
 *
 * Servicio de lectura agregada para la pantalla principal de Existencias y la ficha de partida (T-024):
 * - `obtenerInicio(options)`: lee cada hoja necesaria UNA SOLA VEZ y devuelve el resumen completo
 *   (total, serie de 30 días, variedades con partidas y procedencia `viene_de`, pendientes,
 *   destrío de 7 días, importado hasta y últimos 12 movimientos).
 * - `obtenerPartida(idCapa)`: devuelve la historia completa de una partida (origen, consumos y `se_convirtio_en`).
 *
 * Motivos de ajuste negativo que computan en `destrio7`:
 * - `DESTRIO`, `MERMA`, `ROTURA` y `DETERIORO` (además de `destrio_cajas` de los reprocesos no anulados).
 */

if (typeof require !== 'undefined') {
  try {
    const fechasMod = require('./Fechas');
    global.hoyMadrid = global.hoyMadrid || fechasMod.hoyMadrid;
    global.normalizarFechaNegocio = global.normalizarFechaNegocio || fechasMod.normalizarFechaNegocio;
    global.diaOperacionMovimiento_ = global.diaOperacionMovimiento_ || fechasMod.diaOperacionMovimiento_;
  } catch (e) {}
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const ordenMod = require('./OrdenExistencias');
    global.compararArticulos = global.compararArticulos || ordenMod.compararArticulos;
    global.construirDesgloseOrdenado = global.construirDesgloseOrdenado || ordenMod.construirDesgloseOrdenado;
  } catch (e) {}
  try {
    const tiposMod = require('./Tipos');
    global.compilarReglasParte_ = global.compilarReglasParte_ || tiposMod.compilarReglasParte_;
    global.agruparTiposDePartidas_ = global.agruparTiposDePartidas_ || tiposMod.agruparTiposDePartidas_;
    global.tipoDeArticulo_ = global.tipoDeArticulo_ || tiposMod.tipoDeArticulo_;
    global.sanearColorTipo_ = global.sanearColorTipo_ || tiposMod.sanearColorTipo_;
  } catch (e) {}
  try {
    const calMod = require('./CalibreCategoria');
    global.extraerCalibreYCategoria = global.extraerCalibreYCategoria || calMod.extraerCalibreYCategoria;
  } catch (e) {}
  try {
    const nomMod = require('./NombresLegibles');
    global.nombreLegible_ = global.nombreLegible_ || nomMod.nombreLegible_;
  } catch (e) {}
}

const PALETA_VARIEDADES_INICIO_ = (typeof PALETA_TIPOS_V3_ !== 'undefined' && Array.isArray(PALETA_TIPOS_V3_))
  ? PALETA_TIPOS_V3_
  : [
      '#4FA37C',
      '#5B8DEF',
      '#D473A2',
      '#2EC4B6',
      '#A78BFA',
      '#7DD3FC',
      '#B87D5B',
      '#3E8E63',
      '#818CF8',
      '#C084FC',
      '#6EE7B7'
    ];

const MOTIVOS_DESTRIO_INICIO_ = new Set([
  'DESTRIO',
  'MERMA',
  'ROTURA',
  'DETERIORO'
]);

const INICIO_ESQUEMA = '7';
const CACHE_INICIO_TTL_SEG_ = 21600; // 6 horas (máximo CacheService)
const CACHE_INICIO_CHUNK_BYTES_ = 90000; // 90 KB por trozo (< límite 100 KB)

function _resolverCacheInicio_(cacheInyectada) {
  if (cacheInyectada) return cacheInyectada;
  if (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function') {
    try {
      return CacheService.getScriptCache();
    } catch (e) {
      return null;
    }
  }
  return null;
}

function _trocearPorBytesUtf8_(texto, maxBytes) {
  const s = String(texto || '');
  const trozos = [];
  let inicio = 0;
  let bytesActuales = 0;
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    let b = 1;
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < s.length) {
      b = 4;
      if (bytesActuales + b > maxBytes && i > inicio) {
        trozos.push(s.slice(inicio, i));
        inicio = i;
        bytesActuales = 0;
      }
      bytesActuales += b;
      i++;
      continue;
    } else if (code >= 0x800) {
      b = 3;
    } else if (code >= 0x80) {
      b = 2;
    }
    if (bytesActuales + b > maxBytes && i > inicio) {
      trozos.push(s.slice(inicio, i));
      inicio = i;
      bytesActuales = 0;
    }
    bytesActuales += b;
  }
  if (inicio < s.length || trozos.length === 0) {
    trozos.push(s.slice(inicio));
  }
  return trozos;
}

function _leerCacheTroceadaInicio_(cache, clave) {
  if (!cache || typeof cache.get !== 'function' || !clave) return null;
  try {
    const crudo = cache.get(clave);
    if (!crudo) return null;
    const parsed = JSON.parse(crudo);
    if (parsed && typeof parsed === 'object' && Number.isInteger(parsed.__chunks) && parsed.__chunks > 0) {
      const n = parsed.__chunks;
      const claves = [];
      for (let i = 0; i < n; i++) claves.push(`${clave}:${i}`);
      let mapa = null;
      if (typeof cache.getAll === 'function') {
        mapa = cache.getAll(claves) || {};
      }
      let completo = '';
      for (let i = 0; i < n; i++) {
        const parte = mapa ? mapa[claves[i]] : cache.get(claves[i]);
        if (parte === null || parte === undefined) return null;
        completo += parte;
      }
      return JSON.parse(completo);
    }
    return parsed;
  } catch (e) {
    return null;
  }
}

function _guardarCacheTroceadaInicio_(cache, clave, valor, ttlSeg = CACHE_INICIO_TTL_SEG_) {
  if (!cache || typeof cache.put !== 'function' || !clave) return false;
  try {
    const json = JSON.stringify(valor);
    const trozos = _trocearPorBytesUtf8_(json, CACHE_INICIO_CHUNK_BYTES_);
    if (trozos.length === 1) {
      cache.put(clave, trozos[0], ttlSeg);
      return true;
    }
    const lote = {};
    for (let i = 0; i < trozos.length; i++) {
      lote[`${clave}:${i}`] = trozos[i];
    }
    lote[clave] = JSON.stringify({ __chunks: trozos.length });
    if (typeof cache.putAll === 'function') {
      cache.putAll(lote, ttlSeg);
    } else {
      for (const k of Object.keys(lote)) {
        cache.put(k, lote[k], ttlSeg);
      }
    }
    return true;
  } catch (e) {
    return false;
  }
}

function _normTextoInicio_(texto) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

/**
 * Construye el detalle de «Sacar primero» usando el tipo real de la(s) partida(s)
 * más antigua(s) en vez de mezclar el tipo de otra línea con el nombre del artículo (T-053 C2).
 *
 * @param {string} grupo
 * @param {Array<Object>} partidas
 * @param {string} salePrimero
 * @param {Array<Object>} reglasParteComp
 * @param {string} colorGrupo
 * @param {number} numTipos
 * @returns {{ detalle: string, tipo: string, color: string }}
 * @private
 */
function _construirSacarPrimeroInfo_(grupo, partidas, salePrimero, reglasParteComp, colorGrupo, numTipos) {
  const lista = Array.isArray(partidas) ? partidas : [];
  if (lista.length === 0) {
    return { detalle: '', tipo: '', color: colorGrupo || '' };
  }
  const antiguas = salePrimero
    ? lista.filter(p => p && p.fecha === salePrimero)
    : [lista[0]];
  const objetivo = antiguas.length > 0 ? antiguas : [lista[0]];

  const tipoFn = typeof tipoDeArticulo_ === 'function'
    ? tipoDeArticulo_
    : (typeof global !== 'undefined' && typeof global.tipoDeArticulo_ === 'function' ? global.tipoDeArticulo_ : null);
  const calFn = typeof extraerCalibreYCategoria === 'function'
    ? extraerCalibreYCategoria
    : (typeof global !== 'undefined' && typeof global.extraerCalibreYCategoria === 'function' ? global.extraerCalibreYCategoria : null);
  const legFn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (typeof global !== 'undefined' && typeof global.nombreLegible_ === 'function' ? global.nombreLegible_ : null);

  const grupoLeg = legFn ? legFn(grupo) : String(grupo || '').trim();
  const grupoNorm = _normTextoInicio_(grupoLeg);

  const porTipo = new Map();
  for (const p of objetivo) {
    const resTipo = tipoFn ? tipoFn(grupo, p.articulo, p.envase, reglasParteComp) : { tipo: grupoLeg, color: colorGrupo };
    const tipoNombre = String((resTipo && resTipo.tipo) || '').trim();
    const tipoColor = String((resTipo && resTipo.color) || colorGrupo || '').trim();
    const calExt = calFn ? calFn(p.articulo) : { calibre: 'S/C' };
    const cal = String((calExt && calExt.calibre) || 'S/C').trim() || 'S/C';
    const claveTipo = _normTextoInicio_(tipoNombre);
    if (!porTipo.has(claveTipo)) {
      porTipo.set(claveTipo, {
        tipo: tipoNombre,
        color: tipoColor,
        cajasTotal: 0,
        calibres: new Map()
      });
    }
    const bucket = porTipo.get(claveTipo);
    const cajas = Number(p.cajas || 0);
    bucket.cajasTotal += cajas;
    bucket.calibres.set(cal, (bucket.calibres.get(cal) || 0) + cajas);
  }

  const gruposTipo = [...porTipo.values()].sort((a, b) => b.cajasTotal - a.cajasTotal);
  const principal = gruposTipo[0] || { tipo: '', color: colorGrupo || '', calibres: new Map() };

  const formatearGrupo = (g) => {
    const cals = [...g.calibres.entries()];
    const calTxt = cals.slice(0, 3).map(([c, n]) => `${c} ${n}`).join(' · ')
      + (cals.length > 3 ? ` +${cals.length - 3}` : '');
    const tipoNorm = _normTextoInicio_(g.tipo);
    const mostrarTipo = Boolean(g.tipo) && (numTipos > 1 || gruposTipo.length > 1 || tipoNorm !== grupoNorm);
    if (mostrarTipo && calTxt) return `${g.tipo} · ${calTxt}`;
    return calTxt || g.tipo;
  };

  const detalle = gruposTipo.slice(0, 2).map(formatearGrupo).filter(Boolean).join(' · ');
  return {
    detalle,
    tipo: principal.tipo,
    color: principal.color || colorGrupo || ''
  };
}

function _normFechaInicio_(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  const fn = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (typeof global !== 'undefined' && typeof global.normalizarFechaNegocio === 'function' ? global.normalizarFechaNegocio : null);
  if (typeof fn === 'function') {
    try {
      return fn(valor);
    } catch (e) {
      // Fallback defensivo para textos sueltos
    }
  }
  const s = String(valor).trim();
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  return '';
}

function _hoyInicio_(reloj) {
  const fn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (typeof global !== 'undefined' && typeof global.hoyMadrid === 'function' ? global.hoyMadrid : null);
  if (typeof fn === 'function') return fn(reloj);
  const d = reloj ? new Date(reloj) : new Date();
  return d.toISOString().slice(0, 10);
}

function _sumarDiasIsoInicio_(iso, deltaDias) {
  const parts = String(iso || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some(n => !Number.isFinite(n))) return iso;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + Number(deltaDias || 0)));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function _diferenciaDiasIsoInicio_(fechaAntigua, fechaReciente) {
  const a = String(fechaAntigua || '').split('-').map(Number);
  const b = String(fechaReciente || '').split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  if (a.some(n => !Number.isFinite(n)) || b.some(n => !Number.isFinite(n))) return 0;
  const msA = Date.UTC(a[0], a[1] - 1, a[2]);
  const msB = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.max(0, Math.round((msB - msA) / 86400000));
}

function _leerTablaSeguraInicio_(fn) {
  try {
    const res = fn();
    return Array.isArray(res) ? res : [];
  } catch (e) {
    if (e && e.message && String(e.message).includes('no existe')) {
      return [];
    }
    throw e;
  }
}

function _formatearDdMmInicio_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : '';
}

function _formatearOrigenPartidaInicio_(capa, movEntrada, vieneDe, fechaCapa) {
  if (vieneDe) return 'Cambio de confección';
  const ddMm = _formatearDdMmInicio_(fechaCapa);
  if (movEntrada) {
    const tipoMov = String(movEntrada.tipo_movimiento || '').trim().toUpperCase();
    const motMov = String(movEntrada.motivo_ajuste || '').trim().toUpperCase();
    if (motMov === 'CONFECCION' || motMov === 'A_CONFECCION' || motMov === 'REPROCESO') {
      return 'Cambio de confección';
    }
    if (tipoMov === 'AJUSTE') {
      return ddMm ? `Contar del ${ddMm}` : 'Contar';
    }
  }
  const docRef = String((capa && capa.documento_ref) || '').trim().toUpperCase();
  if (docRef.startsWith('ANCLAJE') || docRef.startsWith('CUADRE') || docRef.startsWith('AJUSTE')) {
    return ddMm ? `Contar del ${ddMm}` : 'Contar';
  }
  const provRaw = String((capa && capa.proveedor) || (movEntrada && movEntrada.entidad_nombre) || '').trim();
  if (provRaw) {
    const legFn = typeof nombreLegible_ === 'function'
      ? nombreLegible_
      : (typeof global !== 'undefined' && typeof global.nombreLegible_ === 'function' ? global.nombreLegible_ : null);
    return legFn ? legFn(provRaw) : provRaw;
  }
  return ddMm ? `Contar del ${ddMm}` : 'Sin origen';
}

function _esFilaActivaInicio_(val) {
  if (val === false) return false;
  const s = String(val === undefined || val === null ? 'TRUE' : val).trim().toUpperCase();
  return s !== 'FALSE' && s !== 'NO' && s !== '0';
}

class InicioService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.pendientesService]
   * @param {Object} [options.configCatalogo]
   * @param {Function|Date|string} [options.reloj]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en InicioService');
    }
    this.repo = options.repository || new RepoClass();

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({
        repository: this.repo,
        config: options.configCatalogo || options.config || null
      })
      : null);

    this.pendientesService = options.pendientesService || null;
    this.operacionesService = options.operacionesService || null;
    this.cacheService = options.cacheService || null;
    this.reloj = options.reloj !== undefined ? options.reloj : null;
    this.cierreService = options.cierreService !== undefined ? options.cierreService : null;
  }

  _resolverOperacionesService_() {
    if (this.operacionesService) return this.operacionesService;
    const OpsClass = (typeof OperacionesService !== 'undefined')
      ? OperacionesService
      : (typeof require !== 'undefined' ? require('./OperacionesService').OperacionesService : null);
    if (!OpsClass) return null;
    return new OpsClass({
      repository: this.repo,
      catalogoService: this.catalogoService
    });
  }

  _resolverPendientesService_() {
    if (this.pendientesService) return this.pendientesService;
    const PendClass = (typeof PendientesService !== 'undefined')
      ? PendientesService
      : (typeof require !== 'undefined' ? require('./importacion/PendientesService').PendientesService : null);
    if (!PendClass) return null;
    return new PendClass({
      repository: this.repo,
      catalogoService: this.catalogoService
    });
  }

  _clasificadorPuro_() {
    if (typeof clasificarCombinacion === 'function') return clasificarCombinacion;
    if (typeof global !== 'undefined' && typeof global.clasificarCombinacion === 'function') {
      return global.clasificarCombinacion;
    }
    if (typeof require !== 'undefined') {
      try {
        return require('./Catalogo').clasificarCombinacion;
      } catch (e) {}
    }
    return null;
  }

  /**
   * Construye la lista ordenada de definiciones de grupos de la agrupación COMERCIAL.
   * @private
   */
  _definirGruposComerciales_(agrupaciones) {
    const filas = (Array.isArray(agrupaciones) ? agrupaciones : [])
      .filter(f => f && _esFilaActivaInicio_(f.activo !== undefined ? f.activo : f.activa))
      .filter(f => _normTextoInicio_(f.agrupacion) === 'COMERCIAL')
      .map((f, idx) => ({
        fila: f,
        orden: Number.isFinite(Number(f.orden)) ? Number(f.orden) : Number.MAX_SAFE_INTEGER,
        idx
      }));

    filas.sort((a, b) => (a.orden !== b.orden ? a.orden - b.orden : a.idx - b.idx));

    const mapa = new Map();
    const lista = [];
    for (const item of filas) {
      const f = item.fila;
      const grupo = String(f.grupo || '').trim() || 'SIN CLASIFICAR';
      const claveGrupo = _normTextoInicio_(grupo);
      if (!mapa.has(claveGrupo)) {
        const idxColor = lista.length;
        const def = {
          clave: claveGrupo,
          grupo,
          orden: item.orden,
          color: '',
          dias_aviso: null,
          stock_bajo: null
        };
        mapa.set(claveGrupo, def);
        lista.push(def);
        def._paletaIdx = idxColor;
      }
      const def = mapa.get(claveGrupo);
      if (!def.color && f.color !== undefined && f.color !== null && String(f.color).trim() !== '') {
        def.color = String(f.color).trim();
      }
      if (def.dias_aviso === null && f.dias_aviso !== undefined && f.dias_aviso !== null && String(f.dias_aviso).trim() !== '') {
        const d = Number(f.dias_aviso);
        if (Number.isFinite(d) && d >= 0) def.dias_aviso = d;
      }
      if (def.stock_bajo === null && f.stock_bajo !== undefined && f.stock_bajo !== null && String(f.stock_bajo).trim() !== '') {
        const sb = Number(f.stock_bajo);
        if (Number.isFinite(sb) && sb >= 0) def.stock_bajo = sb;
      }
    }

    for (const def of lista) {
      if (!def.color) {
        def.color = PALETA_VARIEDADES_INICIO_[def._paletaIdx % PALETA_VARIEDADES_INICIO_.length];
      }
      if (def.dias_aviso === null) {
        def.dias_aviso = 4;
      }
      delete def._paletaIdx;
    }

    return { lista, mapa };
  }

  /**
   * Construye mapas de reprocesos activos y sus líneas (ORIGEN / DESTINO) en un único paso.
   * @private
   */
  _indexarReprocesos_(reprocesos, reprocesoLineas) {
    const reprocesosActivos = new Map();
    for (const r of reprocesos) {
      if (!r || !r.id_reproceso) continue;
      const est = String(r.estado || '').trim().toUpperCase();
      if (est === 'ANULADO') continue;
      reprocesosActivos.set(String(r.id_reproceso).trim(), r);
    }

    const origenesPorReproceso = new Map();
    const destinosPorReproceso = new Map();
    const destinoPorCapa = new Map();
    const origenesPorCapa = new Map();
    const reprocesoPorMov = new Map();

    for (const l of reprocesoLineas) {
      if (!l || !l.id_reproceso) continue;
      const idRep = String(l.id_reproceso).trim();
      if (!reprocesosActivos.has(idRep)) continue;

      const tipo = String(l.tipo || '').trim().toUpperCase();
      const idCapa = String(l.id_capa || '').trim();
      const idMov = String(l.id_movimiento || '').trim();
      if (idMov) reprocesoPorMov.set(idMov, idRep);

      if (tipo === 'ORIGEN') {
        if (!origenesPorReproceso.has(idRep)) origenesPorReproceso.set(idRep, []);
        origenesPorReproceso.get(idRep).push(l);
        if (idCapa) {
          if (!origenesPorCapa.has(idCapa)) origenesPorCapa.set(idCapa, []);
          origenesPorCapa.get(idCapa).push(l);
        }
      } else if (tipo === 'DESTINO') {
        if (!destinosPorReproceso.has(idRep)) destinosPorReproceso.set(idRep, []);
        destinosPorReproceso.get(idRep).push(l);
        if (idCapa) {
          destinoPorCapa.set(idCapa, l);
        }
      }
    }

    return {
      reprocesosActivos,
      origenesPorReproceso,
      destinosPorReproceso,
      destinoPorCapa,
      origenesPorCapa,
      reprocesoPorMov
    };
  }

  _construirVieneDe_(idCapa, idxRep) {
    const lineaDest = idxRep.destinoPorCapa.get(String(idCapa || '').trim());
    if (!lineaDest) return null;
    const idRep = String(lineaDest.id_reproceso || '').trim();
    const rep = idxRep.reprocesosActivos.get(idRep);
    if (!rep) return null;

    const origs = idxRep.origenesPorReproceso.get(idRep) || [];
    return {
      id_reproceso: idRep,
      fecha: _normFechaInicio_(rep.fecha) || _normFechaInicio_(lineaDest.fecha_capa),
      fecha_hora: rep.fecha_hora || '',
      usuario: rep.usuario || '',
      destrio_cajas: Number(rep.destrio_cajas || 0),
      origenes: origs.map(o => ({
        id_capa: String(o.id_capa || '').trim(),
        proveedor: String(o.proveedor || '').trim(),
        fecha_capa: _normFechaInicio_(o.fecha_capa),
        articulo: String(o.codigo_articulo || '').trim(),
        envase: String(o.codigo_envase || '').trim(),
        cajas: Number(o.cajas || 0)
      }))
    };
  }

  /**
   * Devuelve el payload agregado de la pantalla de inicio (Existencias).
   * Lee cada hoja necesaria una sola vez.
   *
   * @param {Object} [options]
   * @param {string|Date} [options.hoy] - Fecha de referencia (YYYY-MM-DD)
   * @returns {Object}
   */
  obtenerInicio(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const cache = _resolverCacheInicio_(opts.cacheService || this.cacheService);
    const fechaClave = opts.hoy ? _normFechaInicio_(opts.hoy) : _hoyInicio_(this.reloj);
    const rolActual = opts.rol
      || (typeof rolActual_ === 'function' ? rolActual_() : '')
      || (opts.incluirCierre === false ? 'CONSULTA' : 'GENERAL');
    const rolClave = String(rolActual || 'GENERAL').trim().toUpperCase() || 'GENERAL';
    const datosVersion = (this.repo && typeof this.repo.getDatosVersion === 'function')
      ? this.repo.getDatosVersion()
      : '0';
    const esquema = String(opts.esquema !== undefined ? opts.esquema : INICIO_ESQUEMA);
    const claveCacheInicio = `${esquema}:inicio:${datosVersion}:${fechaClave}:${rolClave}`;

    if (!opts.sinCache && cache) {
      const enCache = _leerCacheTroceadaInicio_(cache, claveCacheInicio);
      if (enCache) {
        return enCache;
      }
    }

    // 1. Pre-carga en bloque (batchGet si Sheets v4 está disponible) y lectura única por hoja
    if (this.repo && typeof this.repo.preloadTables === 'function') {
      this.repo.preloadTables([
        'MOVIMIENTOS',
        'CAPAS_FIFO',
        'REPROCESOS',
        'REPROCESO_LINEAS',
        'DOCUMENTOS',
        'IMPORTACIONES',
        'PENDIENTES',
        'ATRIBUTOS',
        'REGLAS_CLASIFICACION',
        'CATALOGO',
        'AGRUPACIONES',
        'PARTE_LINEAS',
        'AUDITORIA'
      ]);
    }
    const movimientos = _leerTablaSeguraInicio_(() => (typeof this.repo.getMovimientos === 'function' ? this.repo.getMovimientos() : []));
    const capas = _leerTablaSeguraInicio_(() => (typeof this.repo.getCapasFifo === 'function' ? this.repo.getCapasFifo() : []));
    const reprocesos = _leerTablaSeguraInicio_(() => (typeof this.repo.getReprocesos === 'function' ? this.repo.getReprocesos() : []));
    const reprocesoLineas = _leerTablaSeguraInicio_(() => (typeof this.repo.getReprocesoLineas === 'function' ? this.repo.getReprocesoLineas() : []));
    const documentos = _leerTablaSeguraInicio_(() => (typeof this.repo.getDocumentos === 'function' ? this.repo.getDocumentos() : []));
    const importaciones = _leerTablaSeguraInicio_(() => (typeof this.repo.getImportaciones === 'function' ? this.repo.getImportaciones() : []));
    const parteLineasRaw = Array.isArray(opts.lineasParte)
      ? opts.lineasParte
      : _leerTablaSeguraInicio_(() => (typeof this.repo.getParteLineas === 'function' ? this.repo.getParteLineas() : []));
    const reglasParteComp = typeof compilarReglasParte_ === 'function'
      ? compilarReglasParte_(parteLineasRaw, { sanearPaleta: true })
      : null;
    const reglasParteRawComp = typeof compilarReglasParte_ === 'function'
      ? compilarReglasParte_(parteLineasRaw)
      : null;

    const pendSvc = this._resolverPendientesService_();
    const pendientesResumen = (pendSvc && typeof pendSvc.listarPendientes === 'function')
      ? pendSvc.listarPendientes({ estado: 'PENDIENTE' })
      : { totalFilas: 0, totalDocumentos: 0, porMotivo: {} };

    const catalogoConfig = (this.catalogoService && typeof this.catalogoService.obtenerConfiguracion === 'function')
      ? this.catalogoService.obtenerConfiguracion()
      : { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };

    // 2. Clasificación con caché por par (articulo, envase) para O(U) en lugar de O(M)
    const clasificarFn = this._clasificadorPuro_();
    const clasifCache = new Map();
    const { lista: defsGrupos, mapa: mapaDefsGrupos } = this._definirGruposComerciales_(catalogoConfig.agrupaciones);
    const tieneSinClasificarEnComercial = mapaDefsGrupos.has('SIN CLASIFICAR');

    const obtenerGrupoParaPar = (art, env) => {
      const nArt = _normTextoInicio_(art);
      const nEnv = _normTextoInicio_(env);
      const key = `${nArt}|${nEnv}`;
      if (clasifCache.has(key)) return clasifCache.get(key);

      let grupoRaw = 'SIN CLASIFICAR';
      let subgrupo = '';
      if (typeof clasificarFn === 'function') {
        const res = clasificarFn(nArt, nEnv, catalogoConfig);
        if (res && res.cajones && res.cajones.COMERCIAL && res.cajones.COMERCIAL.grupo) {
          grupoRaw = String(res.cajones.COMERCIAL.grupo).trim();
          subgrupo = res.cajones.COMERCIAL.subgrupo ? String(res.cajones.COMERCIAL.subgrupo).trim() : '';
        }
      }

      const claveNorm = _normTextoInicio_(grupoRaw);
      let claveDestino = '__SIN_AGRUPAR__';
      if (mapaDefsGrupos.has(claveNorm) && (claveNorm !== 'SIN CLASIFICAR' || tieneSinClasificarEnComercial)) {
        claveDestino = claveNorm;
      }

      const info = { claveGrupo: claveDestino, grupoRaw, subgrupo };
      clasifCache.set(key, info);
      return info;
    };

    // 3. Indexar reprocesos primero (T-049 regla 1: fecha de operación de movimientos de reproceso = fecha en REPROCESOS)
    const idxRep = this._indexarReprocesos_(reprocesos, reprocesoLineas);
    const fechaPorReproceso = new Map();
    for (const r of reprocesos) {
      if (!r || !r.id_reproceso) continue;
      const idRep = String(r.id_reproceso).trim();
      const fRep = _normFechaInicio_(r.fecha) || _normFechaInicio_(r.fecha_hora);
      if (fRep) fechaPorReproceso.set(idRep, fRep);
    }

    // T-055 F2: mapa de dia_carga por id_documento y serie/numero para diaOperacionMovimiento_
    const diaCargaPorDoc = new Map();
    for (const d of (Array.isArray(documentos) ? documentos : [])) {
      if (!d || !d.dia_carga) continue;
      const dc = _normFechaInicio_(d.dia_carga);
      if (!dc) continue;
      const idDoc = String(d.id_documento || '').trim();
      if (idDoc) diaCargaPorDoc.set(idDoc, dc);
      if (d.serie !== undefined && d.numero !== undefined) {
        const srNum = `${String(d.serie || '').trim()}/${String(d.numero || '').trim()}`;
        if (srNum !== '/') diaCargaPorDoc.set(srNum, dc);
      }
    }

    const diaOpFn = typeof diaOperacionMovimiento_ === 'function'
      ? diaOperacionMovimiento_
      : (typeof global !== 'undefined' && typeof global.diaOperacionMovimiento_ === 'function'
        ? global.diaOperacionMovimiento_
        : (m => ({ fecha: _normFechaInicio_(m.fecha_negocio) || _normFechaInicio_(m.fecha_hora), fechaEntrega: '' })));

    // Indexar movimientos confirmados en una sola pasada y determinar fechaFin y fechaInicioDatos
    const movsConfirmados = [];
    const movById = new Map();
    const docIdsCsv = new Set();
    let maxFechaStockInicial = '';
    let minFechaOp = '';

    for (let i = 0; i < movimientos.length; i++) {
      const m = movimientos[i];
      if (!m) continue;
      if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;

      const fechaNeg = _normFechaInicio_(m.fecha_negocio) || _normFechaInicio_(m.fecha_hora);
      const docRef = String(m.id_documento_ref || '').trim();
      const opInfo = diaOpFn(m, fechaPorReproceso, diaCargaPorDoc);
      const fechaOp = opInfo.fecha || fechaNeg;
      const fechaEntregaMov = opInfo.fechaEntrega || '';
      if (fechaOp && (!minFechaOp || fechaOp < minFechaOp)) {
        minFechaOp = fechaOp;
      }

      const motMov = String(m.motivo_ajuste || '').trim().toUpperCase();
      const origMov = String(m.origen_dato || '').trim().toUpperCase();
      if ((motMov === 'STOCK_INICIAL' || origMov === 'STOCK_INICIAL') && fechaNeg) {
        if (!maxFechaStockInicial || fechaNeg > maxFechaStockInicial) {
          maxFechaStockInicial = fechaNeg;
        }
      }
      if (origMov === 'CSV' && docRef) {
        docIdsCsv.add(docRef);
      }

      const item = { raw: m, fechaNeg, fechaOp, fechaEntregaMov, idx: i };
      movsConfirmados.push(item);
      if (m.id_movimiento) {
        movById.set(String(m.id_movimiento).trim(), m);
      }
    }

    let fechaCorteInicio = '';
    try {
      const fnCorte = typeof getFechaCorteImportacionConfig_ === 'function'
        ? getFechaCorteImportacionConfig_
        : (typeof global !== 'undefined' && typeof global.getFechaCorteImportacionConfig_ === 'function'
          ? global.getFechaCorteImportacionConfig_
          : (typeof require !== 'undefined' ? require('./Config').getFechaCorteImportacionConfig_ : null));
      if (typeof fnCorte === 'function') {
        fechaCorteInicio = fnCorte({
          fechaCorte: opts.fechaCorte !== undefined ? opts.fechaCorte : undefined,
          propertiesService: opts.propertiesService || undefined
        }) || '';
      }
    } catch (e) {
      fechaCorteInicio = '';
    }
    const fechaInicioDatos = fechaCorteInicio || maxFechaStockInicial || minFechaOp;

    // T-049 regla 2: nunca después de hoy (reloj)
    const fechaFin = opts.hoy ? _normFechaInicio_(opts.hoy) : _hoyInicio_(this.reloj);
    const fechaInicio30 = _sumarDiasIsoInicio_(fechaFin, -29);
    const fechaHace7 = _sumarDiasIsoInicio_(fechaFin, -7);
    const fechaInicio7 = _sumarDiasIsoInicio_(fechaFin, -6);

    // Construir array de 30 fechas
    const fechas30 = [];
    const idxPorFecha30 = new Map();
    for (let d = 0; d < 30; d++) {
      const f = _sumarDiasIsoInicio_(fechaInicio30, d);
      fechas30.push(f);
      idxPorFecha30.set(f, d);
    }

    const deltaStock30 = new Array(30).fill(0);
    const entradas30 = new Array(30).fill(0);
    const salidas30 = new Array(30).fill(0);
    const cambios30 = new Array(30).fill(0);
    const cambiosCaja30 = new Array(30).fill(0);
    const confeccion30 = new Array(30).fill(0);
    const ajustes30 = new Array(30).fill(0);
    const destrio30 = new Array(30).fill(0);
    const fechasEntregaPorDia = new Map();
    const registrarFechaEntrega = (dia, fechaEnt) => {
      if (!dia || !fechaEnt) return;
      if (!fechasEntregaPorDia.has(dia)) fechasEntregaPorDia.set(dia, new Set());
      fechasEntregaPorDia.get(dia).add(fechaEnt);
    };
    const listaEntregaDe = (dia) => (
      fechasEntregaPorDia.has(dia) ? Array.from(fechasEntregaPorDia.get(dia)).sort() : []
    );
    const motivosAjustePorDia = new Map();
    const registrarMotivoAjuste = (dia, mot, peso) => {
      if (!dia || !mot || !(peso > 0)) return;
      if (!motivosAjustePorDia.has(dia)) motivosAjustePorDia.set(dia, new Map());
      const mapa = motivosAjustePorDia.get(dia);
      mapa.set(mot, (mapa.get(mot) || 0) + peso);
    };
    const motivoAjusteDominanteDe = (dia) => {
      const mapa = motivosAjustePorDia.get(dia);
      if (!mapa || mapa.size === 0) return '';
      let mejor = '';
      let maxPeso = -1;
      for (const [m, p] of mapa.entries()) {
        if (p > maxPeso) {
          maxPeso = p;
          mejor = m;
        }
      }
      return mejor;
    };
    const porDiaTodos = new Map();
    const asegurarDiaTodos = (f) => {
      if (!porDiaTodos.has(f)) {
        porDiaTodos.set(f, { delta: 0, entran: 0, salen: 0, cambios: 0, cambios_caja: 0, confeccion: 0, ajustes: 0, destrio: 0, stock_inicial: 0 });
      }
      return porDiaTodos.get(f);
    };

    let stockPrevio30 = 0;
    let destrioAjustes7 = 0;

    // Acumuladores por grupo para tendencia7 (cajas hoy vs hace 7 días y últimos 7 días)
    const stockBaseHace7PorGrupo = new Map();
    const delta7PorGrupo = new Map(); // Array(7) por claveGrupo

    const asegurarDelta7 = (claveGrupo) => {
      if (!delta7PorGrupo.has(claveGrupo)) {
        delta7PorGrupo.set(claveGrupo, new Array(7).fill(0));
      }
      return delta7PorGrupo.get(claveGrupo);
    };

    for (const item of movsConfirmados) {
      const m = item.raw;
      const fechaRaw = item.fechaOp || item.fechaNeg;
      const esFutura = Boolean(fechaRaw && fechaRaw > fechaFin);
      const fecha = esFutura ? fechaFin : fechaRaw;
      if (item.fechaEntregaMov) {
        registrarFechaEntrega(fecha, item.fechaEntregaMov);
      } else if (esFutura && fechaRaw) {
        registrarFechaEntrega(fechaFin, fechaRaw);
      }

      const cajas = Math.abs(Number(m.cajas || 0));
      const signo = Number(m.signo || 0);
      const delta = signo * cajas;
      const tipo = String(m.tipo_movimiento || '').trim().toUpperCase();
      const motivo = String(m.motivo_ajuste || '').trim().toUpperCase();
      const origenDato = String(m.origen_dato || '').trim().toUpperCase();
      const esStockInicial = motivo === 'STOCK_INICIAL' || origenDato === 'STOCK_INICIAL';

      let dEntran = 0;
      let dSalen = 0;
      let dCambios = 0;
      let dCambiosCaja = 0;
      let dConfeccion = 0;
      let dAjustes = 0;
      let dDestrio = 0;

      const esReprocesoMov = (movObj) => {
        if (!movObj) return false;
        const mot = String(movObj.motivo_ajuste || '').trim().toUpperCase();
        const orig = String(movObj.origen_dato || '').trim().toUpperCase();
        const ref = String(movObj.id_documento_ref || '').trim().toUpperCase();
        return mot === 'REPROCESO' || orig === 'REPROCESO' || ref.startsWith('REPROCESO:');
      };
      const esConfeccionAutoMov = (movObj) => {
        if (!movObj) return false;
        const mot = String(movObj.motivo_ajuste || '').trim().toUpperCase();
        return mot === 'CONFECCION' || mot === 'A_CONFECCION';
      };

      if (tipo === 'ENTRADA') {
        if (!esStockInicial) dEntran += cajas;
      } else if (tipo === 'SALIDA') {
        dSalen += cajas;
      } else if (tipo === 'AJUSTE') {
        if (!esStockInicial) {
          dCambios += delta;
          if (motivo === 'CONFECCION') {
            dConfeccion += cajas;
          } else if (motivo === 'A_CONFECCION') {
            // Contrapartida de CONFECCION: no cuenta como ajuste manual
          } else if (esReprocesoMov(m)) {
            dCambiosCaja += delta;
          } else {
            dAjustes += delta;
            registrarMotivoAjuste(fecha || fechaFin, motivo || 'AJUSTE', Math.abs(delta));
          }
          if (signo === -1 && MOTIVOS_DESTRIO_INICIO_.has(motivo)) {
            dDestrio += cajas;
          }
        }
      } else if (tipo === 'ANULACION') {
        const refMov = m.id_movimiento_ref ? movById.get(String(m.id_movimiento_ref).trim()) : null;
        const refTipo = refMov ? String(refMov.tipo_movimiento || '').trim().toUpperCase() : '';
        const refMotivo = refMov ? String(refMov.motivo_ajuste || '').trim().toUpperCase() : '';
        const refEsStockInicial = Boolean(refMov && (
          refMotivo === 'STOCK_INICIAL'
          || String(refMov.origen_dato || '').trim().toUpperCase() === 'STOCK_INICIAL'
        ));
        if ((refTipo === 'ENTRADA' && !refEsStockInicial) || (!refTipo && motivo === 'ANULAR_ENTRADA')) {
          dEntran -= cajas;
        } else if (refTipo === 'SALIDA' || (!refTipo && motivo === 'ANULAR_SALIDA')) {
          dSalen -= cajas;
        } else if ((refTipo === 'AJUSTE' && !refEsStockInicial) || (!refTipo && motivo && motivo !== 'STOCK_INICIAL')) {
          dCambios += delta;
          if (refMotivo === 'CONFECCION') dConfeccion -= cajas;
          else if (esConfeccionAutoMov(refMov || m)) { /* contrapartida */ }
          else if (esReprocesoMov(refMov || m)) dCambiosCaja += delta;
          else dAjustes += delta;
        } else if (!refEsStockInicial && motivo !== 'STOCK_INICIAL') {
          dCambios += delta;
          dAjustes += delta;
        }
      }

      // Acumulador completo por día de operación (para Campaña e invariantes)
      const diaClave = fecha || fechaFin;
      const bucket = asegurarDiaTodos(diaClave);
      bucket.delta += delta;
      bucket.entran += dEntran;
      bucket.salen += dSalen;
      bucket.cambios += dCambios;
      bucket.cambios_caja += dCambiosCaja;
      bucket.confeccion += dConfeccion;
      bucket.ajustes += dAjustes;
      bucket.destrio += dDestrio;
      if (esStockInicial) bucket.stock_inicial += delta;

      // Serie 30 días
      if (!fecha || fecha < fechaInicio30) {
        stockPrevio30 += delta;
      } else {
        const idx30 = idxPorFecha30.get(fecha);
        if (idx30 !== undefined) {
          deltaStock30[idx30] += delta;
          entradas30[idx30] += dEntran;
          salidas30[idx30] += dSalen;
          cambios30[idx30] += dCambios;
          cambiosCaja30[idx30] += dCambiosCaja;
          confeccion30[idx30] += dConfeccion;
          ajustes30[idx30] += dAjustes;
          destrio30[idx30] += dDestrio;
        }
      }

      // Destrío en ajustes negativos últimos 7 días
      if (fecha && fecha >= fechaInicio7 && fecha <= fechaFin && dDestrio > 0) {
        destrioAjustes7 += dDestrio;
      }

      // Evolución 7 días por variedad
      const { claveGrupo } = obtenerGrupoParaPar(m.codigo_articulo, m.codigo_envase);
      if (!fecha || fecha <= fechaHace7) {
        stockBaseHace7PorGrupo.set(claveGrupo, (stockBaseHace7PorGrupo.get(claveGrupo) || 0) + delta);
      } else if (fecha >= fechaInicio7 && fecha <= fechaFin) {
        const diaIdx = _diferenciaDiasIsoInicio_(fechaInicio7, fecha);
        if (diaIdx >= 0 && diaIdx < 7) {
          asegurarDelta7(claveGrupo)[diaIdx] += delta;
        }
      }
    }

    // 4. Reprocesos: destrío 7 días y destrío diario
    let destrioReprocesos7 = 0;
    for (const rep of idxRep.reprocesosActivos.values()) {
      const fRepRaw = _normFechaInicio_(rep.fecha) || _normFechaInicio_(rep.fecha_hora);
      const fRep = fRepRaw && fRepRaw > fechaFin ? fechaFin : fRepRaw;
      const destCajas = Math.max(0, Number(rep.destrio_cajas || 0));
      if (fRep && destCajas > 0) {
        const idx30Rep = idxPorFecha30.get(fRep);
        if (idx30Rep !== undefined) destrio30[idx30Rep] += destCajas;
        if (porDiaTodos.has(fRep)) porDiaTodos.get(fRep).destrio += destCajas;
      }
      if (fRep && fRep >= fechaInicio7 && fRep <= fechaFin) {
        destrioReprocesos7 += destCajas;
      }
    }
    const destrio7 = destrioReprocesos7 + destrioAjustes7;

    let stockAcumulado = stockPrevio30;
    const serie = [];
    for (let d = 0; d < 30; d++) {
      stockAcumulado += deltaStock30[d];
      const fechaDia = fechas30[d];
      const anteriorInicio = Boolean(fechaInicioDatos && fechaDia < fechaInicioDatos);
      serie.push({
        fecha: fechaDia,
        stock: anteriorInicio ? null : stockAcumulado,
        entradas: entradas30[d],
        salidas: salidas30[d],
        cambios: cambios30[d],
        cambios_caja: cambiosCaja30[d],
        confeccion: confeccion30[d],
        confeccion_neta: cambios30[d] - ajustes30[d],
        ajustes: ajustes30[d],
        motivo_ajuste: motivoAjusteDominanteDe(fechaDia),
        destrio: destrio30[d],
        fecha_entrega: listaEntregaDe(fechaDia)
      });
    }

    // Serie completa desde el primer día con datos hasta hoy (Campaña + invariante T-049)
    const serieCampana = [];
    const primeraFechaCampana = (minFechaOp && minFechaOp <= fechaFin)
      ? (fechaInicioDatos && fechaInicioDatos > minFechaOp ? fechaInicioDatos : minFechaOp)
      : fechaFin;
    let stockCampana = 0;
    for (const [fDia, b] of porDiaTodos.entries()) {
      if (fDia < primeraFechaCampana) stockCampana += b.delta;
    }
    const diasCampanaTotal = Math.max(0, _diferenciaDiasIsoInicio_(primeraFechaCampana, fechaFin));
    for (let d = 0; d <= diasCampanaTotal; d++) {
      const f = _sumarDiasIsoInicio_(primeraFechaCampana, d);
      const b = porDiaTodos.get(f) || { delta: 0, entran: 0, salen: 0, cambios: 0, cambios_caja: 0, confeccion: 0, ajustes: 0, destrio: 0 };
      stockCampana += b.delta;
      serieCampana.push({
        fecha: f,
        stock: stockCampana,
        entradas: b.entran,
        salidas: b.salen,
        cambios: b.cambios,
        cambios_caja: b.cambios_caja,
        confeccion: b.confeccion || 0,
        confeccion_neta: b.cambios - b.ajustes,
        ajustes: b.ajustes,
        motivo_ajuste: motivoAjusteDominanteDe(f),
        destrio: b.destrio,
        fecha_entrega: listaEntregaDe(f)
      });
    }

    // 5. Capas vivas agrupadas por variedad COMERCIAL
    const partidasPorGrupo = new Map();
    let totalCapasVivas = 0;

    for (const capa of capas) {
      if (!capa) continue;
      const estCapa = String(capa.estado_capa || '').trim().toUpperCase();
      const cajasRest = Number(capa.cajas_restantes || 0);
      if (estCapa === 'ANULADA' || cajasRest <= 0) continue;

      totalCapasVivas += cajasRest;
      const art = String(capa.codigo_articulo || '').trim();
      const env = String(capa.codigo_envase || '').trim();
      const { claveGrupo } = obtenerGrupoParaPar(art, env);
      if (!partidasPorGrupo.has(claveGrupo)) {
        partidasPorGrupo.set(claveGrupo, []);
      }

      const idCapa = String(capa.id_capa || '').trim();
      const fechaCapa = _normFechaInicio_(capa.fecha_capa);
      const dias = fechaCapa ? _diferenciaDiasIsoInicio_(fechaCapa, fechaFin) : 0;
      const movEntrada = capa.id_movimiento_entrada ? movById.get(String(capa.id_movimiento_entrada).trim()) : null;
      const vieneDe = this._construirVieneDe_(idCapa, idxRep);

      partidasPorGrupo.get(claveGrupo).push({
        id_capa: idCapa,
        proveedor: String(capa.proveedor || '').trim(),
        origen: _formatearOrigenPartidaInicio_(capa, movEntrada, vieneDe, fechaCapa),
        fecha: fechaCapa,
        articulo: art,
        envase: env,
        cajas: cajasRest,
        cajas_iniciales: Number(capa.cajas_iniciales || cajasRest),
        dias,
        viene_de: vieneDe
      });
    }

    const total = totalCapasVivas;
    // Asegurar coherencia si el libro tuviera diferencia frente a serie cuando no hay capas vs movimientos
    if (serie.length > 0 && serie[serie.length - 1].stock !== total && movsConfirmados.length === 0) {
      serie[serie.length - 1].stock = total;
    }

    const construirVariedad = (def) => {
      const partidas = partidasPorGrupo.get(def.clave) || [];
      if (partidas.length === 0) return null;

      // Orden de la ficha (T-039): artículo por variedad/categoría/calibre y, a igualdad,
      // fecha ascendente y después id_capa (el desempate que había antes).
      partidas.sort((a, b) => {
        const cmpArticulo = compararArticulos(a, b);
        if (cmpArticulo !== 0) return cmpArticulo;
        if (a.fecha !== b.fecha) {
          if (!a.fecha) return 1;
          if (!b.fecha) return -1;
          return a.fecha < b.fecha ? -1 : 1;
        }
        return a.id_capa < b.id_capa ? -1 : (a.id_capa > b.id_capa ? 1 : 0);
      });

      const cajas = partidas.reduce((acc, p) => acc + p.cajas, 0);
      // `partidas[0]` ya no es la más antigua: sale_primero y dias miran el mínimo de fecha.
      let partidaMasAntigua = partidas[0];
      for (const partida of partidas) {
        if (!partida.fecha) continue;
        if (!partidaMasAntigua || !partidaMasAntigua.fecha || partida.fecha < partidaMasAntigua.fecha) {
          partidaMasAntigua = partida;
        }
      }
      const salePrimero = partidaMasAntigua ? partidaMasAntigua.fecha : '';
      const diasAntiguedad = partidaMasAntigua ? partidaMasAntigua.dias : 0;
      const avisoAntiguedad = diasAntiguedad >= def.dias_aviso;

      const baseHace7 = Number(stockBaseHace7PorGrupo.get(def.clave) || 0);
      const deltas7 = delta7PorGrupo.get(def.clave) || [0, 0, 0, 0, 0, 0, 0];
      const serie7 = [];
      let s7 = baseHace7;
      for (let k = 0; k < 7; k++) {
        s7 += deltas7[k];
        serie7.push(s7);
      }

      const tendencia7 = cajas - baseHace7;

      const tiposVariedad = typeof agruparTiposDePartidas_ === 'function'
        ? agruparTiposDePartidas_(def.grupo, partidas, reglasParteComp, { coloresUnicos: true, sanearPaleta: true })
        : [];

      const sacarPrimeroInfo = _construirSacarPrimeroInfo_(
        def.grupo,
        partidas,
        salePrimero,
        reglasParteRawComp || reglasParteComp,
        def.color,
        tiposVariedad.length
      );

      // T-063 regla 4.4: fecha de partida más antigua por calibre·envase
      const desglose = construirDesgloseOrdenado(partidas);
      const fechaAntiguaPorPar = new Map();
      for (const p of partidas) {
        if (!p || !p.fecha || Number(p.cajas || 0) <= 0) continue;
        const clavePar = `${p.articulo}\u0000${p.envase}`;
        const prev = fechaAntiguaPorPar.get(clavePar);
        if (!prev || p.fecha < prev) fechaAntiguaPorPar.set(clavePar, p.fecha);
      }
      const desgloseEnvases = [];
      for (const bloque of desglose) {
        for (const linea of (Array.isArray(bloque.lineas) ? bloque.lineas : [])) {
          const fAnt = fechaAntiguaPorPar.get(`${linea.articulo}\u0000${linea.envase}`) || '';
          const diasPar = fAnt ? _diferenciaDiasIsoInicio_(fAnt, fechaFin) : 0;
          desgloseEnvases.push({
            articulo: linea.articulo,
            envase: linea.envase,
            cajas: linea.cajas,
            fecha_mas_antigua: fAnt,
            dias: diasPar,
            es_vieja: Boolean(fAnt && diasPar >= def.dias_aviso)
          });
        }
      }

      return {
        grupo: def.grupo,
        color: def.color,
        cajas,
        tipos: tiposVariedad,
        partidas,
        desglose,
        desglose_envases: desgloseEnvases,
        sale_primero: salePrimero,
        fecha_mas_antigua: salePrimero,
        sacar_primero_detalle: sacarPrimeroInfo.detalle,
        sacar_primero_tipo: sacarPrimeroInfo.tipo,
        sacar_primero_color: sacarPrimeroInfo.color,
        dias: diasAntiguedad,
        dias_aviso: def.dias_aviso,
        umbral_dias: def.dias_aviso,
        aviso_antiguedad: avisoAntiguedad,
        es_vieja: avisoAntiguedad,
        stock_bajo: def.stock_bajo,
        aviso_stock_bajo: def.stock_bajo !== null ? cajas <= def.stock_bajo : false,
        tendencia7,
        serie7
      };
    };

    const variedades = [];
    for (const def of defsGrupos) {
      const v = construirVariedad(def);
      if (v) variedades.push(v);
    }

    const sinAgruparDef = {
      clave: '__SIN_AGRUPAR__',
      grupo: 'Sin agrupar',
      color: PALETA_VARIEDADES_INICIO_[variedades.length % PALETA_VARIEDADES_INICIO_.length],
      dias_aviso: 4,
      stock_bajo: null
    };
    const sinAgruparVar = construirVariedad(sinAgruparDef);
    if (sinAgruparVar) {
      variedades.push(sinAgruparVar);
    }

    // T-069 regla 6: sacar_primero = 4 capas activas más antiguas de todo el almacén
    const tipoFnSp = typeof tipoDeArticulo_ === 'function'
      ? tipoDeArticulo_
      : (typeof global !== 'undefined' && typeof global.tipoDeArticulo_ === 'function' ? global.tipoDeArticulo_ : null);
    const sanearColFn = typeof sanearColorTipo_ === 'function'
      ? sanearColorTipo_
      : (typeof global !== 'undefined' && typeof global.sanearColorTipo_ === 'function' ? global.sanearColorTipo_ : null);
    const sacarPrimeroCandidatos = [];
    for (const v of variedades) {
      const colorPorTipo = new Map();
      for (const t of (Array.isArray(v.tipos) ? v.tipos : [])) {
        if (t && t.tipo) colorPorTipo.set(_normTextoInicio_(t.tipo), t.color);
      }
      const umbralV = Number(v.dias_aviso || v.umbral_dias || 4);
      for (const p of (Array.isArray(v.partidas) ? v.partidas : [])) {
        if (!p || Number(p.cajas || 0) <= 0) continue;
        const resT = tipoFnSp ? tipoFnSp(v.grupo, p.articulo, p.envase, reglasParteComp) : { tipo: v.grupo, color: v.color };
        const tipoNom = String((resT && resT.tipo) || v.grupo || '').trim();
        const colResuelto = colorPorTipo.get(_normTextoInicio_(tipoNom))
          || (sanearColFn ? sanearColFn(resT && resT.color, tipoNom) : (resT && resT.color) || v.color);
        sacarPrimeroCandidatos.push({
          id_capa: p.id_capa,
          tipo: tipoNom,
          color: colResuelto,
          variedad: v.grupo,
          articulo: p.articulo,
          envase: p.envase,
          cajas: Number(p.cajas || 0),
          fecha: p.fecha || '',
          dias: Number(p.dias || 0),
          vieja: Boolean(p.fecha && Number(p.dias || 0) >= umbralV)
        });
      }
    }
    sacarPrimeroCandidatos.sort((a, b) => {
      if (a.fecha !== b.fecha) {
        if (!a.fecha) return 1;
        if (!b.fecha) return -1;
        return a.fecha < b.fecha ? -1 : 1;
      }
      if (b.cajas !== a.cajas) return b.cajas - a.cajas;
      return a.id_capa < b.id_capa ? -1 : (a.id_capa > b.id_capa ? 1 : 0);
    });
    const sacarPrimero = sacarPrimeroCandidatos.slice(0, 4);

    // 6. Pendientes: recuento por motivo (documentos y filas)
    const porMotivoDocs = {};
    const porMotivoFilas = {};
    const bloques = (pendientesResumen && pendientesResumen.porMotivo) ? pendientesResumen.porMotivo : {};
    for (const mot of Object.keys(bloques)) {
      porMotivoDocs[mot] = Number(bloques[mot].totalDocumentos || 0);
      porMotivoFilas[mot] = Number(bloques[mot].totalFilas || 0);
    }
    const pendientes = {
      total: Number(pendientesResumen.totalDocumentos || 0),
      totalDocumentos: Number(pendientesResumen.totalDocumentos || 0),
      totalFilas: Number(pendientesResumen.totalFilas || 0),
      porMotivo: porMotivoDocs,
      filasPorMotivo: porMotivoFilas
    };

    // 7. Importado hasta (por CSV, compras y ventas por separado)
    let maxComprasCsv = '';
    let maxVentasCsv = '';
    for (const doc of documentos) {
      if (!doc) continue;
      const est = String(doc.estado_proceso || '').trim().toUpperCase();
      if (est !== 'CONFIRMADO' && est !== 'CONFIRMADO_PARCIAL') continue;
      const esCsv = Boolean(String(doc.firma_lineas || '').trim()) || docIdsCsv.has(String(doc.id_documento || '').trim());
      if (!esCsv) continue;

      const fDoc = _normFechaInicio_(doc.fecha_documento);
      if (!fDoc) continue;

      const tDoc = String(doc.tipo_documento || '').trim().toUpperCase();
      if (tDoc === 'COMPRA' || tDoc === 'ENTRADA') {
        if (!maxComprasCsv || fDoc > maxComprasCsv) maxComprasCsv = fDoc;
      } else if (tDoc === 'SALIDA' || tDoc === 'VENTA') {
        if (!maxVentasCsv || fDoc > maxVentasCsv) maxVentasCsv = fDoc;
      }
    }
    const importadoHasta = {
      compras: maxComprasCsv || null,
      ventas: maxVentasCsv || null
    };

    // T-048: sello de la última importación confirmada, en hora de Madrid.
    const confirmadas = importaciones.filter(fila => String(fila && fila.estado || '').trim().toUpperCase() === 'CONFIRMADA');
    let ultimaImportacion = null;
    let ultimaImportacionMs = -Infinity;
    for (const fila of confirmadas) {
      const valor = fila && fila.fecha_hora;
      const ms = valor instanceof Date ? valor.getTime() : Date.parse(String(valor || ''));
      if (!Number.isFinite(ms) || ms < ultimaImportacionMs) continue;
      ultimaImportacionMs = ms;
      const fechaHora = new Date(ms);
      const partes = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
      }).formatToParts(fechaHora);
      const parte = tipo => (partes.find(p => p.type === tipo) || {}).value || '';
      const fecha = `${parte('year')}-${parte('month')}-${parte('day')}`;
      ultimaImportacion = {
        fecha_hora: valor instanceof Date ? valor.toISOString() : String(valor),
        fecha,
        hora: `${parte('hour')}:${parte('minute')}`,
        otro_dia: fecha !== fechaFin
      };
    }

    // 8. Últimos 12 movimientos (priorizando los últimos 14 días, T-045 regla 8)
    const opsSvc = this._resolverOperacionesService_();
    const fechaInicio14 = _sumarDiasIsoInicio_(fechaFin, -13);
    let resMovs = { grupos: [] };
    if (opsSvc && typeof opsSvc.listarMovimientos === 'function') {
      resMovs = opsSvc.listarMovimientos({ limite: 12, desde: fechaInicio14 });
      const tieneRecientes = Boolean(resMovs && Array.isArray(resMovs.grupos) && resMovs.grupos.some(g => g && Array.isArray(g.elementos) && g.elementos.length > 0));
      if (!tieneRecientes && movsConfirmados.length > 0) {
        resMovs = opsSvc.listarMovimientos({ limite: 12 });
      }
    }

    const reprocesosTodos = new Map();
    for (const r of reprocesos) {
      if (r && r.id_reproceso) {
        reprocesosTodos.set(String(r.id_reproceso).trim(), r);
      }
    }
    const lineasPorRepTodos = new Map();
    for (const l of reprocesoLineas) {
      if (!l || !l.id_reproceso) continue;
      const idRep = String(l.id_reproceso).trim();
      if (!lineasPorRepTodos.has(idRep)) lineasPorRepTodos.set(idRep, []);
      lineasPorRepTodos.get(idRep).push(l);
    }

    const aplanados = [];
    for (const grupo of (resMovs && Array.isArray(resMovs.grupos) ? resMovs.grupos : [])) {
      for (const el of (grupo && Array.isArray(grupo.elementos) ? grupo.elementos : [])) {
        aplanados.push(el);
      }
    }

    const ultimos = aplanados.slice(0, 12).map(el => {
      const tipoRaw = String(el.tipo || '').trim().toLowerCase();
      let texto = String(el.texto || '').trim();
      let detalle = String(el.detalle || '').trim();

      if (tipoRaw === 'cambio') {
        const idRep = String(el.id || '').trim();
        const rep = reprocesosTodos.get(idRep);
        const lineasRep = lineasPorRepTodos.get(idRep) || [];
        const origenes = lineasRep.filter(l => String(l.tipo || '').trim().toUpperCase() === 'ORIGEN');
        const destinos = lineasRep.filter(l => String(l.tipo || '').trim().toUpperCase() === 'DESTINO');
        if (origenes.length > 0 || destinos.length > 0) {
          const origArt = String((origenes[0] && origenes[0].codigo_articulo) || '').trim();
          const destArt = String((destinos[0] && destinos[0].codigo_articulo) || '').trim();
          const origLabel = origArt + (origenes.length > 1 ? ` (+${origenes.length - 1})` : '');
          const destLabel = destArt + (destinos.length > 1 ? ` (+${destinos.length - 1})` : '');
          texto = `${origLabel || 'Origen'} → ${destLabel || 'Destino'}`;

          const totalRet = origenes.reduce((s, l) => s + Number(l.cajas || 0), 0)
            || Number((rep && rep.total_retirado) || 0);
          const totalDest = destinos.reduce((s, l) => s + Number(l.cajas || 0), 0)
            || Number((rep && rep.total_destinos) || 0);
          const destrio = Number((rep && rep.destrio_cajas) || 0);
          detalle = `${totalRet} → ${totalDest}` + (destrio > 0 ? ` · destrío ${destrio}` : '');
        }
      }

      return {
        id: String(el.id || '').trim(),
        id_movimiento: String(el.id || '').trim(),
        fecha: el.fecha_negocio || _normFechaInicio_(el.fecha_hora),
        fecha_hora: el.fecha_hora || '',
        tipo: tipoRaw,
        texto,
        detalle,
        cajas: Number(el.cajas || 0),
        usuario: String(el.usuario || 'SISTEMA').trim(),
        documento: String(el.documento || '').trim(),
        anulado: Boolean(el.anulado)
      };
    });

    let ultimoMovimientoHora = '';
    for (const item of movsConfirmados) {
      const fechaHora = String((item.raw && item.raw.fecha_hora) || '').trim();
      if (fechaHora && (!ultimoMovimientoHora || fechaHora > ultimoMovimientoHora)) {
        ultimoMovimientoHora = fechaHora;
      }
    }

    // El cierre no se calcula dentro de Inicio (T-045 regla 7):
    // solo se devuelve lo mínimo para la tarjeta (hechos, siguiente) si ya está en caché.
    let cierre = null;
    if (opts.incluirCierre !== false && cache) {
      const claveCierre = `cierre_resumen:${datosVersion}:${fechaClave}`;
      const resumenCierre = _leerCacheTroceadaInicio_(cache, claveCierre);
      if (resumenCierre && typeof resumenCierre === 'object' && resumenCierre.hechos !== undefined) {
        cierre = {
          fecha: resumenCierre.fecha || fechaClave,
          hechos: Number(resumenCierre.hechos || 0),
          siguiente: resumenCierre.siguiente !== undefined ? resumenCierre.siguiente : null,
          siguiente_titulo: String(resumenCierre.siguiente_titulo || '')
        };
      }
    }

    // T-049 reglas 8-10: resumen de hoy y tabla «Últimos días» (7 filas, más reciente arriba)
    const fmtMilesInicio = (n) => String(Math.round(Math.abs(Number(n) || 0))).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const puntoHoy = serie.length > 0
      ? serie[serie.length - 1]
      : { fecha: fechaFin, stock: total, entradas: 0, salidas: 0, cambios: 0, destrio: 0, fecha_entrega: listaEntregaDe(fechaFin) };
    const partesHoy = [];
    if (Number(puntoHoy.entradas || 0) !== 0) partesHoy.push(`entran ${fmtMilesInicio(puntoHoy.entradas)}`);
    if (Number(puntoHoy.salidas || 0) !== 0) partesHoy.push(`salen ${fmtMilesInicio(puntoHoy.salidas)}`);
    if (Number(puntoHoy.cambios || 0) !== 0) {
      const sigC = Number(puntoHoy.cambios) > 0 ? '+' : '−';
      partesHoy.push(`cambios y contar ${sigC}${fmtMilesInicio(puntoHoy.cambios)}`);
    }
    const resumenHoy = {
      fecha: fechaFin,
      entran: Number(puntoHoy.entradas || 0),
      salen: Number(puntoHoy.salidas || 0),
      cambios: Number(puntoHoy.cambios || 0),
      cambios_caja: Number(puntoHoy.cambios_caja || 0),
      confeccion: Number(puntoHoy.confeccion || 0),
      ajustes: Number(puntoHoy.ajustes || 0),
      destrio: Number(puntoHoy.destrio || 0),
      quedan: total,
      fecha_entrega: Array.isArray(puntoHoy.fecha_entrega) ? puntoHoy.fecha_entrega : listaEntregaDe(fechaFin),
      texto: partesHoy.length > 0 ? `Hoy: ${partesHoy.join(' · ')}` : 'Hoy sin actividad'
    };

    // T-063 regla 4.2: «Ayer: entran · salen · confección · ajustes»
    const puntoAyer = serie.length >= 2
      ? serie[serie.length - 2]
      : { fecha: _sumarDiasIsoInicio_(fechaFin, -1), entradas: 0, salidas: 0, confeccion: 0, ajustes: 0 };
    const resumenAyer = {
      fecha: puntoAyer.fecha,
      entran: Number(puntoAyer.entradas || 0),
      salen: Number(puntoAyer.salidas || 0),
      confeccion: Number(puntoAyer.confeccion || 0),
      ajustes: Number(puntoAyer.ajustes || 0)
    };

    const ultimosDias = [];
    for (let d = serie.length - 1; d >= Math.max(0, serie.length - 7); d--) {
      const p = serie[d];
      if (!p) continue;
      if (p.stock === null && p.fecha !== fechaFin) continue;
      ultimosDias.push({
        fecha: p.fecha,
        entran: Number(p.entradas || 0),
        salen: Number(p.salidas || 0),
        cambios: Number(p.cambios || 0),
        cambios_caja: Number(p.cambios_caja || 0),
        confeccion: Number(p.confeccion || 0),
        ajustes: Number(p.ajustes || 0),
        destrio: Number(p.destrio || 0),
        quedan: p.stock === null ? total : Number(p.stock || 0),
        fecha_entrega: Array.isArray(p.fecha_entrega) ? p.fecha_entrega : []
      });
    }

    const partidasViejasCount = variedades.filter(v => Boolean(v && v.aviso_antiguedad)).length;

    // T-068: última autoauditoría mínima para el bloque «Pendiente» de Inicio (solo ROJO en UI)
    let ultimaAuditoria = null;
    try {
      const filasAud = _leerTablaSeguraInicio_(() => (typeof this.repo.getAuditoria === 'function' ? this.repo.getAuditoria() : []));
      if (filasAud.length > 0) {
        const ult = filasAud[filasAud.length - 1];
        if (ult && typeof ult === 'object') {
          ultimaAuditoria = {
            fecha: _normFechaInicio_(ult.fecha),
            fecha_hora: String(ult.fecha_hora || ''),
            estado: String(ult.estado || 'VERDE').trim().toUpperCase(),
            rojos: Number(ult.rojos || 0),
            ambares: Number(ult.ambares || 0)
          };
        }
      }
    } catch (e) {
      ultimaAuditoria = null;
    }

    // T-095 E.6: avisar si hay un recuento general o por variedad a medias (APLICANDO)
    let recuentoAplicando = null;
    try {
      const filasRec = _leerTablaSeguraInicio_(() => (typeof this.repo.getRecuentos === 'function' ? this.repo.getRecuentos() : []));
      const act = filasRec.find(r => r && String(r.estado || '').trim().toUpperCase() === 'APLICANDO');
      if (act) {
        recuentoAplicando = {
          id_recuento: String(act.id_recuento || ''),
          tipo: String(act.tipo || 'GENERAL'),
          fecha: _normFechaInicio_(act.fecha),
          mensaje: 'El recuento está a medias. Terminar.'
        };
      }
    } catch (e) {
      recuentoAplicando = null;
    }

    const resultado = {
      fecha_referencia: fechaFin,
      fecha_inicio_datos: fechaInicioDatos,
      total,
      serie,
      serie_campana: serieCampana,
      resumen_hoy: resumenHoy,
      resumen_ayer: resumenAyer,
      ultimos_dias: ultimosDias,
      variedades,
      sacar_primero: sacarPrimero,
      partidas_viejas_count: partidasViejasCount,
      pendientes,
      destrio7,
      importado_hasta: importadoHasta,
      ultima_importacion: ultimaImportacion,
      ultimos,
      ultimo_movimiento_hora: ultimoMovimientoHora,
      cierre,
      ultima_auditoria: ultimaAuditoria,
      recuento_aplicando: recuentoAplicando
    };

    if (!opts.sinCache && cache) {
      _guardarCacheTroceadaInicio_(cache, claveCacheInicio, resultado, CACHE_INICIO_TTL_SEG_);
    }

    return resultado;
  }

  /**
   * Precalcula el payload de Inicio y lo guarda en CacheService (troceado si > 90 KB)
   * bajo la versión actual de datos para todos los roles habituales (T-065 regla 3.2).
   *
   * @param {Object} [options={}]
   * @returns {Object|null}
   */
  precalcularCacheInicio(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const cache = _resolverCacheInicio_(opts.cacheService || this.cacheService);
    if (!cache) return null;
    const fechaClave = opts.hoy ? _normFechaInicio_(opts.hoy) : _hoyInicio_(this.reloj);
    const datosVersion = (this.repo && typeof this.repo.getDatosVersion === 'function')
      ? this.repo.getDatosVersion()
      : '0';
    const esquema = String(opts.esquema !== undefined ? opts.esquema : INICIO_ESQUEMA);
    const resultado = this.obtenerInicio(Object.assign({}, opts, {
      sinCache: true,
      incluirCierre: true
    }));
    const rolesConCierre = ['ADMIN', 'ENCARGADO', 'GENERAL'];
    for (const r of rolesConCierre) {
      const clave = `${esquema}:inicio:${datosVersion}:${fechaClave}:${r}`;
      _guardarCacheTroceadaInicio_(cache, clave, resultado, CACHE_INICIO_TTL_SEG_);
    }
    const sinCierre = Object.assign({}, resultado, { cierre: null });
    const claveConsulta = `${esquema}:inicio:${datosVersion}:${fechaClave}:CONSULTA`;
    _guardarCacheTroceadaInicio_(cache, claveConsulta, sinCierre, CACHE_INICIO_TTL_SEG_);
    return resultado;
  }

  /**
   * Devuelve la historia completa de una partida (capa FIFO):
   * - origen (compra, stock inicial, ajuste o reproceso con `viene_de`);
   * - consumos (ventas, ajustes y reprocesos que la usaron);
   * - `se_convirtio_en` si salió por un reproceso (destinos de ese reproceso).
   *
   * @param {string} idCapa
   * @returns {Object}
   */
  obtenerPartida(idCapa) {
    const idLimpio = String(idCapa === null || idCapa === undefined ? '' : idCapa).trim();
    if (!idLimpio) {
      throw new Error('apiObtenerPartida: Se requiere idCapa.');
    }

    const capas = _leerTablaSeguraInicio_(() => (typeof this.repo.getCapasFifo === 'function' ? this.repo.getCapasFifo() : []));
    const capa = capas.find(c => String(c.id_capa || '').trim() === idLimpio);
    if (!capa) {
      throw new Error(`No se encontró la partida '${idLimpio}'.`);
    }

    const movimientos = _leerTablaSeguraInicio_(() => (typeof this.repo.getMovimientos === 'function' ? this.repo.getMovimientos() : []));
    const consumosFifo = _leerTablaSeguraInicio_(() => (typeof this.repo.getConsumosFifo === 'function' ? this.repo.getConsumosFifo() : []));
    const reprocesos = _leerTablaSeguraInicio_(() => (typeof this.repo.getReprocesos === 'function' ? this.repo.getReprocesos() : []));
    const reprocesoLineas = _leerTablaSeguraInicio_(() => (typeof this.repo.getReprocesoLineas === 'function' ? this.repo.getReprocesoLineas() : []));
    const catalogoConfig = (this.catalogoService && typeof this.catalogoService.obtenerConfiguracion === 'function')
      ? this.catalogoService.obtenerConfiguracion()
      : { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };

    const capasById = new Map();
    for (const c of capas) {
      if (c && c.id_capa) capasById.set(String(c.id_capa).trim(), c);
    }

    const movById = new Map();
    for (const m of movimientos) {
      if (m && m.id_movimiento) movById.set(String(m.id_movimiento).trim(), m);
    }

    const idxRep = this._indexarReprocesos_(reprocesos, reprocesoLineas);

    // Clasificación visual (grupo y color)
    const { mapa: mapaDefsGrupos } = this._definirGruposComerciales_(catalogoConfig.agrupaciones);
    const clasificarFn = this._clasificadorPuro_();
    let grupoNombre = 'Sin agrupar';
    let colorGrupo = PALETA_VARIEDADES_INICIO_[0];
    if (typeof clasificarFn === 'function') {
      const clasif = clasificarFn(capa.codigo_articulo, capa.codigo_envase, catalogoConfig);
      if (clasif && clasif.cajones && clasif.cajones.COMERCIAL && clasif.cajones.COMERCIAL.grupo) {
        const gRaw = String(clasif.cajones.COMERCIAL.grupo).trim();
        const def = mapaDefsGrupos.get(_normTextoInicio_(gRaw));
        if (def) {
          grupoNombre = def.grupo;
          colorGrupo = def.color;
        }
      }
    }

    // 1. Origen de la partida
    const movEntrada = capa.id_movimiento_entrada ? movById.get(String(capa.id_movimiento_entrada).trim()) : null;
    const vieneDeBase = this._construirVieneDe_(idLimpio, idxRep);
    let origen;

    if (vieneDeBase) {
      vieneDeBase.origenes = vieneDeBase.origenes.map(o => {
        const capaOrig = capasById.get(o.id_capa);
        return {
          ...o,
          cajas_restantes: capaOrig ? Number(capaOrig.cajas_restantes || 0) : null
        };
      });
      origen = {
        tipo: 'REPROCESO',
        id_movimiento: String(capa.id_movimiento_entrada || '').trim(),
        fecha: vieneDeBase.fecha,
        fecha_hora: vieneDeBase.fecha_hora,
        usuario: vieneDeBase.usuario,
        proveedor: String(capa.proveedor || '').trim(),
        fecha_capa: _normFechaInicio_(capa.fecha_capa),
        documento_ref: String(capa.documento_ref || '').trim(),
        cajas: Number(capa.cajas_iniciales || 0),
        viene_de: vieneDeBase
      };
    } else if (movEntrada) {
      const tipoMov = String(movEntrada.tipo_movimiento || '').trim().toUpperCase();
      const motMov = String(movEntrada.motivo_ajuste || '').trim().toUpperCase();
      let tipoOrigen = 'COMPRA';
      if (tipoMov === 'AJUSTE') {
        tipoOrigen = motMov === 'STOCK_INICIAL' ? 'STOCK_INICIAL' : 'AJUSTE';
      }
      origen = {
        tipo: tipoOrigen,
        id_movimiento: String(movEntrada.id_movimiento || '').trim(),
        fecha: _normFechaInicio_(movEntrada.fecha_negocio) || _normFechaInicio_(capa.fecha_capa),
        fecha_hora: movEntrada.fecha_hora || '',
        usuario: String(movEntrada.usuario || '').trim(),
        proveedor: String(capa.proveedor || movEntrada.entidad_nombre || '').trim(),
        fecha_capa: _normFechaInicio_(capa.fecha_capa),
        documento_ref: String(capa.documento_ref || movEntrada.documento_ref || '').trim(),
        motivo: motMov,
        cajas: Number(capa.cajas_iniciales || 0),
        viene_de: null
      };
    } else {
      origen = {
        tipo: 'COMPRA',
        id_movimiento: String(capa.id_movimiento_entrada || '').trim(),
        fecha: _normFechaInicio_(capa.fecha_capa),
        fecha_hora: '',
        usuario: '',
        proveedor: String(capa.proveedor || '').trim(),
        fecha_capa: _normFechaInicio_(capa.fecha_capa),
        documento_ref: String(capa.documento_ref || '').trim(),
        motivo: '',
        cajas: Number(capa.cajas_iniciales || 0),
        viene_de: null
      };
    }

    // 2. Consumos sobre esta partida
    const consumos = [];
    for (const c of consumosFifo) {
      if (!c || String(c.id_capa || '').trim() !== idLimpio) continue;
      const cajasC = Number(c.cajas || 0);
      if (cajasC <= 0) continue;

      const idMov = String(c.id_movimiento || '').trim();
      const mov = movById.get(idMov);
      const idRepMov = idxRep.reprocesoPorMov.get(idMov) || null;
      const tipoMov = mov ? String(mov.tipo_movimiento || '').trim().toUpperCase() : '';
      const motMov = mov ? String(mov.motivo_ajuste || '').trim().toUpperCase() : '';

      let tipoConsumo = 'VENTA';
      if (idRepMov) {
        tipoConsumo = 'REPROCESO';
      } else if (tipoMov === 'AJUSTE') {
        tipoConsumo = motMov || 'AJUSTE';
      }

      consumos.push({
        id_movimiento: idMov,
        tipo: tipoConsumo,
        fecha: _normFechaInicio_(c.fecha_negocio) || (mov ? _normFechaInicio_(mov.fecha_negocio) : ''),
        cajas: cajasC,
        entidad: mov ? String(mov.entidad_nombre || '').trim() : '',
        documento_ref: mov ? String(mov.documento_ref || '').trim() : '',
        usuario: mov ? String(mov.usuario || '').trim() : '',
        id_reproceso: idRepMov
      });
    }

    // 3. se_convirtio_en (si salió por uno o más reprocesos activos)
    const lineasComoOrigen = idxRep.origenesPorCapa.get(idLimpio) || [];
    const seConvirtioEn = [];
    for (const lo of lineasComoOrigen) {
      const idRep = String(lo.id_reproceso || '').trim();
      const rep = idxRep.reprocesosActivos.get(idRep);
      if (!rep) continue;
      const dests = idxRep.destinosPorReproceso.get(idRep) || [];
      for (const d of dests) {
        const capaDest = capasById.get(String(d.id_capa || '').trim());
        seConvirtioEn.push({
          id_reproceso: idRep,
          fecha: _normFechaInicio_(rep.fecha) || _normFechaInicio_(d.fecha_capa),
          cajas_retiradas: Number(lo.cajas || 0),
          destrio_prorrateado: Number(lo.destrio_prorrateado || 0),
          id_capa: String(d.id_capa || '').trim(),
          articulo: String(d.codigo_articulo || '').trim(),
          envase: String(d.codigo_envase || '').trim(),
          cajas: Number(d.cajas || 0),
          cajas_restantes: capaDest ? Number(capaDest.cajas_restantes || 0) : null,
          proveedor: String(d.proveedor || '').trim(),
          fecha_capa: _normFechaInicio_(d.fecha_capa)
        });
      }
    }

    return {
      id_capa: idLimpio,
      articulo: String(capa.codigo_articulo || '').trim(),
      envase: String(capa.codigo_envase || '').trim(),
      grupo: grupoNombre,
      color: colorGrupo,
      cajas_iniciales: Number(capa.cajas_iniciales || 0),
      cajas_consumidas: Number(capa.cajas_consumidas || 0),
      cajas_restantes: Number(capa.cajas_restantes || 0),
      estado_capa: String(capa.estado_capa || '').trim(),
      fecha_capa: _normFechaInicio_(capa.fecha_capa),
      proveedor: String(capa.proveedor || '').trim(),
      partida: String(capa.partida || '').trim(),
      documento_ref: String(capa.documento_ref || '').trim(),
      origen_dato: String(capa.origen_dato || '').trim(),
      origen,
      consumos,
      se_convirtio_en: seConvirtioEn
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    InicioService,
    INICIO_ESQUEMA,
    PALETA_VARIEDADES_INICIO_,
    MOTIVOS_DESTRIO_INICIO_,
    _resolverCacheInicio_,
    _leerCacheTroceadaInicio_,
    _guardarCacheTroceadaInicio_
  };
}
