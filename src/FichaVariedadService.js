/**
 * Servicio de lectura para la ficha de una variedad (T-050).
 * La fuente de existencias son las capas vivas; los movimientos se usan para el histórico.
 */
const FICHA_FECHAS_NODE = typeof module !== 'undefined' && module.exports ? require('./Fechas') : null;
const FICHA_ORDEN_NODE = typeof module !== 'undefined' && module.exports ? require('./OrdenExistencias') : null;
const FICHA_CALIBRE_NODE = typeof module !== 'undefined' && module.exports ? require('./CalibreCategoria') : null;
const FICHA_NOMBRES_NODE = typeof module !== 'undefined' && module.exports ? require('./NombresLegibles') : null;
const FICHA_TIPOS_NODE = typeof module !== 'undefined' && module.exports ? require('./Tipos') : null;
const FICHA_ESQUEMA = '6';

function _fichaNormalizar_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

function _fichaFecha_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  try {
    if (FICHA_FECHAS_NODE) return FICHA_FECHAS_NODE.normalizarFechaNegocio(valor);
    if (typeof normalizarFechaNegocio === 'function') return normalizarFechaNegocio(valor);
  } catch (e) {}
  const match = String(valor).match(/^(\d{4}-\d{2}-\d{2})/);
  return match ? match[1] : '';
}

function _fichaSumarDias_(iso, delta) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (![y, m, d].every(Number.isFinite)) return '';
  const date = new Date(Date.UTC(y, m - 1, d + delta));
  return `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, '0')}-${String(date.getUTCDate()).padStart(2, '0')}`;
}

function _fichaDias_(desde, hasta) {
  const a = String(desde || '').split('-').map(Number);
  const b = String(hasta || '').split('-').map(Number);
  if (a.length !== 3 || b.length !== 3 || a.concat(b).some(n => !Number.isFinite(n))) return 0;
  return Math.max(0, Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000));
}

function _fichaCalibre_(articulo) {
  const extractor = FICHA_CALIBRE_NODE
    ? FICHA_CALIBRE_NODE.extraerCalibreYCategoria
    : (typeof extraerCalibreYCategoria === 'function' ? extraerCalibreYCategoria : null);
  if (extractor) return extractor(articulo);
  return { categoria: '', calibre: 'S/C', calibreCategoria: '' };
}

function _fichaComparar_(a, b) {
  const comparar = FICHA_ORDEN_NODE
    ? FICHA_ORDEN_NODE.compararArticulos
    : (typeof compararArticulos === 'function' ? compararArticulos : null);
  return comparar ? comparar(a, b) : String(a.articulo || '').localeCompare(String(b.articulo || ''), 'es');
}

function _fichaEtiquetaCalibre_(categoria, calibre, variasCategorias) {
  const cat = String(categoria || '').trim();
  const etiqueta = /EXTRA/i.test(cat) ? 'Extra' : /(?:\bII\b|\(II\))/i.test(cat) ? 'II' : /(?:\bI\b|\(I\))/i.test(cat) ? 'I' : cat;
  return (variasCategorias && etiqueta ? etiqueta + ' · ' : '') + String(calibre || 'S/C');
}

function _fichaEnvaseCorto_(envase, legibleFn) {
  const raw = String(envase || '').trim();
  if (!raw) return '';
  const norm = raw.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
  if (/\bMADERA\b/.test(norm)) return 'Madera';
  if (/\bCARTON\b/.test(norm)) return 'Cartón';
  if (/\bPLASTICO\b/.test(norm)) return 'Plástico';
  const limpio = raw
    .replace(/^(?:CAJAS?|ENVASES?)\s+(?:DE\s+)?/i, '')
    .replace(/\b\d+\s*[xX]\s*\d+(?:\s*[xX]\s*\d+)?\s*(?:CM|MM|G|GR|KG)?\b/gi, '')
    .replace(/\b\d+(?:[.,]\d+)?\s*(?:KG|KGS|G|GR|GRS|CM|MM|ML|L)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim() || raw;
  const texto = typeof legibleFn === 'function' ? legibleFn(limpio) : limpio;
  return texto.split(/\s+/).filter(Boolean).slice(0, 2).join(' ');
}

function _fichaFormatearCambio_(origen, destino, legibleFn) {
  const calOrig = String(_fichaCalibre_(origen && origen.codigo_articulo).calibre || 'S/C');
  const calDest = String(_fichaCalibre_(destino && destino.codigo_articulo).calibre || 'S/C');
  const cambiaCalibre = calOrig !== calDest;
  const envOrigRaw = String((origen && origen.codigo_envase) || '').trim();
  const envDestRaw = String((destino && destino.codigo_envase) || '').trim();
  const cambiaEnvase = Boolean(envOrigRaw && envDestRaw && _fichaNormalizar_(envOrigRaw) !== _fichaNormalizar_(envDestRaw));
  let envOrig = cambiaEnvase ? _fichaEnvaseCorto_(envOrigRaw, legibleFn) : '';
  let envDest = cambiaEnvase ? _fichaEnvaseCorto_(envDestRaw, legibleFn) : '';
  if (cambiaEnvase && envOrig && envOrig === envDest) {
    const clean = (s) => {
      const c = String(s || '').replace(/^(?:CAJAS?|ENVASES?)\s+(?:DE\s+)?/i, '').trim() || s;
      return typeof legibleFn === 'function' ? legibleFn(c) : c;
    };
    envOrig = clean(envOrigRaw);
    envDest = clean(envDestRaw);
  }
  if (!cambiaCalibre && cambiaEnvase) {
    return `Cambio de caja · ${envOrig} → ${envDest}`;
  }
  if (cambiaCalibre && cambiaEnvase) {
    return `Cambio ${calOrig} → ${calDest} · ${envOrig} → ${envDest}`;
  }
  if (cambiaCalibre) {
    return `Cambio ${calOrig} → ${calDest}`;
  }
  return 'Cambio de caja';
}

class FichaVariedadService {
  constructor(options = {}) {
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) throw new Error('SheetsRepository no está disponible en FichaVariedadService');
    this.repo = options.repository || new RepoClass();
    this.inicioService = options.inicioService || null;
    this.operacionesService = options.operacionesService || null;
    const CatalogoClass = typeof CatalogoService !== 'undefined'
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({ repository: this.repo, config: options.configCatalogo || options.config || null })
      : null);
    this.cacheService = options.cacheService || null;
    this.reloj = options.reloj !== undefined ? options.reloj : (options.clock || null);
    this.umbralDias = options.umbralDias;
  }

  _hoy_() {
    const fuente = FICHA_FECHAS_NODE
      ? FICHA_FECHAS_NODE.hoyMadrid
      : (typeof hoyMadrid === 'function' ? hoyMadrid : null);
    if (fuente) return fuente(this.reloj);
    return new Date().toISOString().slice(0, 10);
  }

  _inicio_() {
    if (this.inicioService) return this.inicioService;
    const InicioClass = typeof InicioService !== 'undefined'
      ? InicioService
      : (typeof require !== 'undefined' ? require('./InicioService').InicioService : null);
    return InicioClass ? new InicioClass({ repository: this.repo, catalogoService: this.catalogoService, cacheService: this.cacheService, reloj: this.reloj }) : null;
  }

  _operaciones_() {
    if (this.operacionesService) return this.operacionesService;
    const OpsClass = typeof OperacionesService !== 'undefined'
      ? OperacionesService
      : (typeof require !== 'undefined' ? require('./OperacionesService').OperacionesService : null);
    return OpsClass ? new OpsClass({ repository: this.repo, catalogoService: this.catalogoService }) : null;
  }

  _clasificar_(articulo, envase) {
    if (this.catalogoService && typeof this.catalogoService.clasificar === 'function') {
      const res = this.catalogoService.clasificar(articulo, envase);
      const cajon = res && res.cajones && res.cajones.COMERCIAL;
      return String(cajon && cajon.grupo || 'Sin agrupar').trim();
    }
    return 'Sin agrupar';
  }

  _cache_(clave) {
    let cache = this.cacheService;
    if (!cache && typeof CacheService !== 'undefined' && CacheService.getScriptCache) {
      try { cache = CacheService.getScriptCache(); } catch (e) {}
    }
    if (!cache || typeof cache.get !== 'function') return null;
    try {
      const meta = cache.get(clave);
      if (meta && meta.startsWith('chunks:')) {
        const n = Number(meta.slice(7));
        let texto = '';
        for (let i = 0; i < n; i++) texto += cache.get(clave + ':' + i) || '';
        return texto ? JSON.parse(texto) : null;
      }
      const texto = meta;
      return texto ? JSON.parse(texto) : null;
    } catch (e) { return null; }
  }

  _guardarCache_(clave, valor) {
    let cache = this.cacheService;
    if (!cache && typeof CacheService !== 'undefined' && CacheService.getScriptCache) {
      try { cache = CacheService.getScriptCache(); } catch (e) {}
    }
    if (!cache || typeof cache.put !== 'function') return;
    try {
      const texto = JSON.stringify(valor);
      if (texto.length <= 90000) { cache.put(clave, texto, 21600); return; }
      const tamano = 80000;
      const partes = Math.ceil(texto.length / tamano);
      for (let i = 0; i < partes; i++) cache.put(clave + ':' + i, texto.slice(i * tamano, (i + 1) * tamano), 21600);
      cache.put(clave, 'chunks:' + partes, 21600);
    } catch (e) {}
  }

  obtenerFichaVariedad(grupo, options = {}) {
    const solicitado = String(grupo || '').trim();
    if (!solicitado) throw new Error('apiObtenerFichaVariedad: Se requiere grupo.');
    const hoy = options.hoy ? _fichaFecha_(options.hoy) : this._hoy_();
    const umbral = Number.isFinite(Number(options.umbral_dias))
      ? Math.max(0, Math.round(Number(options.umbral_dias)))
      : (Number.isFinite(Number(this.umbralDias)) ? Math.max(0, Math.round(Number(this.umbralDias))) : this._leerUmbral_());
    const version = this.repo && typeof this.repo.getDatosVersion === 'function' ? this.repo.getDatosVersion() : '0';
    const esquema = String(options.esquema !== undefined ? options.esquema : FICHA_ESQUEMA);
    const cacheKey = `${esquema}:ficha:${version}:${hoy}:${umbral}:${_fichaNormalizar_(solicitado).slice(0, 100)}`;
    if (!options.sinCache) {
      const cached = this._cache_(cacheKey);
      if (cached) return cached;
    }

    if (this.repo && typeof this.repo.preloadTables === 'function') {
      this.repo.preloadTables(['MOVIMIENTOS', 'CAPAS_FIFO', 'REPROCESOS', 'REPROCESO_LINEAS', 'DOCUMENTOS', 'CONSUMOS_FIFO', 'CATALOGO', 'REGLAS_CLASIFICACION', 'AGRUPACIONES', 'CUADRE_LINEAS', 'PARTE_LINEAS']);
    }
    const parteLineasRaw = Array.isArray(options.lineasParte)
      ? options.lineasParte
      : (this.repo && typeof this.repo.getParteLineas === 'function' ? (() => { try { return this.repo.getParteLineas() || []; } catch (e) { return []; } })() : []);
    const compilarTiposFn = FICHA_TIPOS_NODE ? FICHA_TIPOS_NODE.compilarReglasParte_ : (typeof compilarReglasParte_ === 'function' ? compilarReglasParte_ : null);
    const tipoArtFn = FICHA_TIPOS_NODE ? FICHA_TIPOS_NODE.tipoDeArticulo_ : (typeof tipoDeArticulo_ === 'function' ? tipoDeArticulo_ : null);
    const agruparTiposFn = FICHA_TIPOS_NODE ? FICHA_TIPOS_NODE.agruparTiposDePartidas_ : (typeof agruparTiposDePartidas_ === 'function' ? agruparTiposDePartidas_ : null);
    const reglasParteComp = compilarTiposFn ? compilarTiposFn(parteLineasRaw) : null;
    const inicio = this._inicio_();
    const resumen = inicio ? inicio.obtenerInicio({ hoy, incluirCierre: false }) : { variedades: [], total: 0, ultimo_movimiento_hora: '' };
    const variedad = (resumen.variedades || []).find(v => _fichaNormalizar_(v.grupo) === _fichaNormalizar_(solicitado));
    if (!variedad) throw new Error('No se encontró la variedad solicitada.');
    variedad.fecha_inicio_datos = resumen.fecha_inicio_datos || '';
    const capas = (variedad.partidas || []).filter(p => Number(p.cajas || 0) > 0);
    const capasRaw = this.repo.getCapasFifo ? this.repo.getCapasFifo() : [];
    const capasRawPorId = new Map(capasRaw.map(c => [String(c.id_capa || ''), c]));
    const movimientosRaw = this.repo.getMovimientos ? this.repo.getMovimientos() : [];
    const movimientosRawPorId = new Map(movimientosRaw.map(m => [String(m.id_movimiento || ''), m]));
    const categorias = new Map();
    const porFecha = new Map();
    const principalEnvase = new Map();
    const capasPorFecha = new Map();
    const tiposVariedad = agruparTiposFn ? agruparTiposFn(variedad.grupo, capas, reglasParteComp) : [];
    const variosTipos = tiposVariedad.length > 1;
    for (const capa of capas) {
      const fecha = _fichaFecha_(capa.fecha);
      const extraido = _fichaCalibre_(capa.articulo);
      const categoria = String(extraido.categoria || '');
      const calibre = String(extraido.calibre || 'S/C');
      const infoTipo = tipoArtFn ? tipoArtFn(variedad.grupo, capa.articulo, capa.envase, reglasParteComp) : { tipo: 'Otros', color: '#71757E' };
      const key = variosTipos ? `${infoTipo.tipo}\u0000${categoria}\u0000${calibre}` : `${categoria}\u0000${calibre}`;
      let item = categorias.get(key);
      if (!item) {
        item = { tipo: infoTipo.tipo, color: infoTipo.color, categoria, calibre, cajas: 0, articulo: capa.articulo, envase: capa.envase, fechas: new Map() };
        categorias.set(key, item);
      }
      item.cajas += Number(capa.cajas || 0);
      if (fecha) {
        const fKey = `${fecha}\u0000${infoTipo.tipo}`;
        const prev = item.fechas.get(fKey) || { fecha, tipo: infoTipo.tipo, color: infoTipo.color, cajas: 0 };
        prev.cajas += Number(capa.cajas || 0);
        item.fechas.set(fKey, prev);
      }
      if (fecha) porFecha.set(fecha, (porFecha.get(fecha) || 0) + Number(capa.cajas || 0));
      principalEnvase.set(capa.envase, (principalEnvase.get(capa.envase) || 0) + Number(capa.cajas || 0));
      if (!capasPorFecha.has(fecha)) capasPorFecha.set(fecha, []);
      capasPorFecha.get(fecha).push({ capa, calibre, cajas: Number(capa.cajas || 0) });
    }
    const fechas = [...porFecha.keys()].filter(Boolean).sort();
    const filas = [...categorias.values()].sort((a, b) => _fichaComparar_(a, b));
    const variasCategorias = new Set(filas.map(item => item.categoria)).size > 1;
    const calibres = filas.map(item => ({
      tipo: item.tipo,
      color: item.color,
      categoria: item.categoria,
      calibre: item.calibre,
      etiqueta: _fichaEtiquetaCalibre_(item.categoria, item.calibre, variasCategorias),
      cajas: item.cajas,
      por_dia: [...item.fechas.values()]
        .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.tipo.localeCompare(b.tipo, 'es'))
        .map(entry => ({ fecha: entry.fecha, cajas: entry.cajas, dias: _fichaDias_(entry.fecha, hoy), tipo: entry.tipo, color: entry.color }))
    }));
    const matrizFilas = filas.map(item => {
      const porFechaItem = new Map();
      for (const entry of item.fechas.values()) {
        porFechaItem.set(entry.fecha, (porFechaItem.get(entry.fecha) || 0) + entry.cajas);
      }
      return {
        tipo: item.tipo,
        color: item.color,
        categoria: item.categoria,
        calibre: item.calibre,
        etiqueta: _fichaEtiquetaCalibre_(item.categoria, item.calibre, variasCategorias),
        cajas: item.cajas,
        por_fecha: fechas.map(fecha => Number(porFechaItem.get(fecha) || 0))
      };
    });
    const matriz = {
      fechas,
      filas: matrizFilas,
      totales_por_fecha: fechas.map(fecha => Number(porFecha.get(fecha) || 0)),
      totales_por_calibre: matrizFilas.map(fila => fila.cajas)
    };
    const partidasPorDia = fechas.map(fecha => {
      const diaCapas = capasPorFecha.get(fecha) || [];
      const agrupadas = new Map();
      for (const { capa, calibre, cajas } of diaCapas) {
        agrupadas.set(calibre, (agrupadas.get(calibre) || 0) + cajas);
      }
      const origenes = [...new Set(diaCapas.map(x => {
        const raw = this._origenPartida_(
          capasRawPorId.get(String(x.capa.id_capa || '')) || x.capa,
          movimientosRawPorId
        );
        if (!raw || raw === 'Cambio de caja' || raw === 'Ajuste del cuadre' || raw === 'Ajuste') return raw;
        return this._legible_(raw);
      }))];
      return {
        fecha,
        dias: _fichaDias_(fecha, hoy),
        origen: origenes.length === 1 ? origenes[0] : 'Varios orígenes',
        id_capa: diaCapas[0] && diaCapas[0].capa ? String(diaCapas[0].capa.id_capa || '') : '',
        cajas: diaCapas.reduce((s, x) => s + x.cajas, 0),
        calibres: [...agrupadas.entries()].map(([calibre, cajas]) => ({ calibre, cajas }))
      };
    });
    const envasePrincipal = [...principalEnvase.entries()].sort((a, b) => b[1] - a[1])[0];
    const salePrimero = fechas[0] || '';
    const reprocesosRaw = this.repo.getReprocesos ? this.repo.getReprocesos() : [];
    const reprocesoLineasRaw = this.repo.getReprocesoLineas ? this.repo.getReprocesoLineas() : [];
    const reprocesosPorId = new Map(reprocesosRaw.map(r => [String(r.id_reproceso || ''), r]));
    const lineasPorReproceso = new Map();
    for (const linea of reprocesoLineasRaw) {
      const idRep = String(linea.id_reproceso || '');
      if (!idRep) continue;
      if (!lineasPorReproceso.has(idRep)) lineasPorReproceso.set(idRep, []);
      lineasPorReproceso.get(idRep).push(linea);
    }
    const transacciones = this._transacciones_(solicitado);
    const ultimosDias = this._ultimosDias_(movimientosRaw, transacciones, variedad, hoy);
    const movs = transacciones
      .filter(t => this._esDeVariedad_(t, solicitado))
      .sort((a, b) => (String(b.fecha_negocio || '').localeCompare(String(a.fecha_negocio || '')) || String(b.fecha_hora || '').localeCompare(String(a.fecha_hora || ''))))
      .slice(0, 5)
      .map(t => this._movimientoVisible_(t, movimientosRawPorId, {
        reprocesosPorId,
        lineasPorReproceso,
        grupo: variedad.grupo,
        tipoArtFn,
        reglasParteComp,
        colorGrupo: (tiposVariedad.length > 0 && tiposVariedad[0].color) ? tiposVariedad[0].color : (variedad.color || '')
      }));
    const resultado = {
      grupo: variedad.grupo,
      nombre: this._legible_(variedad.grupo),
      color: (tiposVariedad.length > 0 && tiposVariedad[0].color) ? tiposVariedad[0].color : (variedad.color || ''),
      tipos: tiposVariedad,
      envase_principal: envasePrincipal ? this._legible_(envasePrincipal[0]) : '',
      total: Number(variedad.cajas || capas.reduce((s, p) => s + Number(p.cajas || 0), 0)),
      sale_primero: salePrimero,
      cajas_sale_primero: salePrimero ? Number(porFecha.get(salePrimero) || 0) : 0,
      dias: salePrimero ? _fichaDias_(salePrimero, hoy) : 0,
      umbral_dias: umbral,
      fecha_referencia: hoy,
      actualizado: String(resumen.ultimo_movimiento_hora || ''),
      calibres,
      matriz,
      partidas_por_dia: partidasPorDia,
      ultimos_dias: ultimosDias,
      movimientos: movs
    };
    if (!options.sinCache) this._guardarCache_(cacheKey, resultado);
    return resultado;
  }

  _leerUmbral_() {
    try {
      const props = typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null;
      const raw = props && props.getProperty('PARTE_DIAS_AVISO');
      const n = Number(raw);
      return Number.isFinite(n) && raw !== null && raw !== '' && n >= 0 ? Math.round(n) : 4;
    } catch (e) { return 4; }
  }

  _origenPartida_(capa, movsPorId) {
    const movimiento = movsPorId && typeof movsPorId.get === 'function'
      ? movsPorId.get(String(capa.id_movimiento_entrada || ''))
      : undefined;
    if (String(capa.origen_dato || '').toUpperCase() === 'REPROCESO' || String(capa.documento_ref || '').startsWith('REPROCESO:')) return 'Cambio de caja';
    const motivo = String(movimiento && movimiento.motivo_ajuste || '').toUpperCase();
    const stockInicial = String(capa.origen_dato || '').toUpperCase() === 'STOCK_INICIAL' || motivo === 'STOCK_INICIAL';
    if (stockInicial) return String(capa.proveedor || (movimiento && movimiento.entidad_nombre) || '');
    if (movimiento && String(movimiento.tipo_movimiento || '').toUpperCase() === 'AJUSTE') return ['RECUENTO', 'CUADRE'].includes(motivo) ? 'Ajuste del cuadre' : 'Ajuste';
    return String(capa.proveedor || (movimiento && movimiento.entidad_nombre) || '');
  }

  _transacciones_(grupo) {
    const ops = this._operaciones_();
    if (!ops || typeof ops._cargarHistorial_ !== 'function' || typeof ops._construirTransacciones_ !== 'function') return [];
    const datos = ops._cargarHistorial_();
    if (typeof ops._cacheVariedad.clear === 'function') ops._cacheVariedad.clear();
    return ops._construirTransacciones_(datos).filter(t => this._esDeVariedad_(t, grupo));
  }

  _esDeVariedad_(transaccion, grupo) {
    const lista = Array.isArray(transaccion.variedades) ? transaccion.variedades : [transaccion.variedad];
    return lista.some(nombre => _fichaNormalizar_(nombre) === _fichaNormalizar_(grupo));
  }

  _legible_(s) {
    if (FICHA_NOMBRES_NODE && typeof FICHA_NOMBRES_NODE.nombreLegible_ === 'function') return FICHA_NOMBRES_NODE.nombreLegible_(s);
    if (typeof nombreLegible_ === 'function') return nombreLegible_(s);
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  _esReprocesoMov_(mov) {
    if (!mov) return false;
    const mot = String(mov.motivo_ajuste || '').trim().toUpperCase();
    const orig = String(mov.origen_dato || '').trim().toUpperCase();
    const docRef = String(mov.id_documento_ref || '').trim().toUpperCase();
    return mot === 'REPROCESO' || orig === 'REPROCESO' || docRef.startsWith('REPROCESO:');
  }

  _ultimosDias_(movimientos, transacciones, variedad, hoy) {
    const fechaInicio = _fichaFecha_(variedad.fecha_inicio_datos || '');
    const dias = Array.from({ length: 7 }, (_, i) => _fichaSumarDias_(hoy, i - 6)).filter(f => !fechaInicio || f >= fechaInicio);
    const buckets = new Map(dias.map(fecha => [fecha, { fecha, entran: 0, salen: 0, cambios: 0, ajustes: 0, quedan: 0, detalle_cambio: '', fecha_entrega: [] }]));
    const ops = this._operaciones_();
    const reprocesos = this.repo.getReprocesos ? this.repo.getReprocesos() : [];
    const documentos = this.repo.getDocumentos ? this.repo.getDocumentos() : [];
    const fechaPorRep = new Map(reprocesos.map(r => [String(r.id_reproceso || ''), _fichaFecha_(r.fecha || r.fecha_hora)]));
    const diaCargaPorDoc = new Map();
    for (const d of (Array.isArray(documentos) ? documentos : [])) {
      if (!d || !d.dia_carga) continue;
      const dc = _fichaFecha_(d.dia_carga);
      if (!dc) continue;
      const idDoc = String(d.id_documento || '').trim();
      if (idDoc) diaCargaPorDoc.set(idDoc, dc);
      if (d.serie !== undefined && d.numero !== undefined) {
        const srNum = `${String(d.serie || '').trim()}/${String(d.numero || '').trim()}`;
        if (srNum !== '/') diaCargaPorDoc.set(srNum, dc);
      }
    }
    const movPorId = new Map(movimientos.map(m => [String(m.id_movimiento || ''), m]));
    const fechaOperacion = mov => {
      if (FICHA_FECHAS_NODE) return FICHA_FECHAS_NODE.diaOperacionMovimiento_(mov, fechaPorRep, diaCargaPorDoc);
      if (typeof diaOperacionMovimiento_ === 'function') return diaOperacionMovimiento_(mov, fechaPorRep, diaCargaPorDoc);
      return { fecha: _fichaFecha_(mov.fecha_negocio || mov.fecha_hora), fechaEntrega: '' };
    };
    for (const mov of movimientos) {
      if (String(mov.estado || '').toUpperCase() !== 'CONFIRMADO') continue;
      if (_fichaNormalizar_(this._clasificar_(mov.codigo_articulo, mov.codigo_envase)) !== _fichaNormalizar_(variedad.grupo)) continue;
      const infoFecha = fechaOperacion(mov);
      const fecha = infoFecha.fecha;
      const b = buckets.get(fecha);
      if (!b) continue;
      if (infoFecha.fechaEntrega && !b.fecha_entrega.includes(infoFecha.fechaEntrega)) b.fecha_entrega.push(infoFecha.fechaEntrega);
      const tipo = String(mov.tipo_movimiento || '').toUpperCase();
      const motivo = String(mov.motivo_ajuste || '').toUpperCase();
      const cajas = Math.abs(Number(mov.cajas || 0));
      const signo = Number(mov.signo || 0);
      const esStockInicial = motivo === 'STOCK_INICIAL' || String(mov.origen_dato || '').toUpperCase() === 'STOCK_INICIAL';
      if (tipo === 'ENTRADA' && !esStockInicial) b.entran += cajas;
      else if (tipo === 'SALIDA') b.salen += cajas;
      else if (tipo === 'AJUSTE' && !esStockInicial) {
        if (this._esReprocesoMov_(mov)) b.cambios += signo * cajas;
        else b.ajustes += signo * cajas;
      } else if (tipo === 'ANULACION') {
        const referencia = movPorId.get(String(mov.id_movimiento_ref || ''));
        const tipoReferencia = String(referencia && referencia.tipo_movimiento || '').toUpperCase();
        const stockInicialRef = referencia && (String(referencia.motivo_ajuste || '').toUpperCase() === 'STOCK_INICIAL'
          || String(referencia.origen_dato || '').toUpperCase() === 'STOCK_INICIAL');
        if (tipoReferencia === 'ENTRADA' && !stockInicialRef) b.entran -= cajas;
        else if (tipoReferencia === 'SALIDA') b.salen -= cajas;
        else if (tipoReferencia === 'AJUSTE' && !stockInicialRef) {
          if (this._esReprocesoMov_(referencia)) b.cambios += signo * cajas;
          else b.ajustes += signo * cajas;
        } else if (!tipoReferencia && motivo !== 'STOCK_INICIAL') {
          if (this._esReprocesoMov_(mov)) b.cambios += signo * cajas;
          else b.ajustes += signo * cajas;
        }
      }
    }
    for (const t of transacciones) {
      if (String(t.tipo || '').toLowerCase() !== 'cambio' || !this._esDeVariedad_(t, variedad.grupo)) continue;
      const b = buckets.get(_fichaFecha_(t.fecha_negocio));
      if (b && !b.detalle_cambio) b.detalle_cambio = this._textoCambio_(t.texto || t.detalle || '');
    }
    const total = Number(variedad.cajas || 0);
    let saldo = total;
    for (let i = dias.length - 1; i >= 0; i--) {
      const b = buckets.get(dias[i]);
      b.quedan = saldo;
      saldo -= b.entran - b.salen + b.cambios + b.ajustes;
    }
    return dias.slice().reverse().map(fecha => buckets.get(fecha));
  }

  _textoCambio_(texto, incluirCajas = true) {
    const raw = String(texto || '').replace(/\s+/g, ' ').trim();
    const match = raw.match(/^(\d+)\s+(.+?)\s+(?:→|->)\s+\d+\s+(.+)$/);
    if (!match) return raw.slice(0, 80);
    const origen = _fichaCalibre_(match[2]).calibre;
    const destino = _fichaCalibre_(match[3]).calibre;
    return incluirCajas ? `${origen} → ${destino} ${match[1]}` : `${origen} → ${destino}`;
  }

  _movimientoVisible_(t, movsPorId, reprocesoCtx = {}) {
    const movsRel = (t._mov_ids || []).map(id => (movsPorId && typeof movsPorId.get === 'function' ? movsPorId.get(String(id)) : null)).filter(Boolean);
    const relacionado = movsRel[0] || {};
    const documentosFicha = this.repo && typeof this.repo.getDocumentos === 'function' ? this.repo.getDocumentos() : [];
    const infoFecha = FICHA_FECHAS_NODE
      ? FICHA_FECHAS_NODE.diaOperacionMovimiento_(relacionado, null, documentosFicha)
      : (typeof diaOperacionMovimiento_ === 'function' ? diaOperacionMovimiento_(relacionado, null, documentosFicha) : { fechaEntrega: '' });
    const fechaEntrega = (infoFecha && infoFecha.fechaEntrega) || _fichaFecha_(t.fecha_entrega) || '';
    const tipo = String(t.tipo || '').toLowerCase();
    const refMov = (tipo === 'anulacion' && movsPorId && typeof movsPorId.get === 'function')
      ? (movsPorId.get(String(relacionado.id_movimiento_ref || t.anula_id || '')) || null)
      : null;
    const articuloCalibre = relacionado.codigo_articulo || (refMov && refMov.codigo_articulo) || '';
    const calibre = tipo === 'cambio'
      ? ''
      : (articuloCalibre ? (_fichaCalibre_(articuloCalibre).calibre || '') : '');
    let nombre;
    let cajas = Number(t.cajas || 0);
    let artParaTipo = articuloCalibre;
    let envParaTipo = relacionado.codigo_envase || (refMov && refMov.codigo_envase) || '';
    if (tipo === 'cambio') {
      const idRep = String(t._rep_id || t.id || '');
      const lineas = (reprocesoCtx.lineasPorReproceso && reprocesoCtx.lineasPorReproceso.get(idRep)) || [];
      const rep = (reprocesoCtx.reprocesosPorId && reprocesoCtx.reprocesosPorId.get(idRep)) || null;
      const origenes = lineas.filter(l => String(l.tipo || '').toUpperCase() === 'ORIGEN');
      const destinos = lineas.filter(l => String(l.tipo || '').toUpperCase() === 'DESTINO');
      const cajasOrigen = origenes.reduce((s, l) => s + Math.abs(Number(l.cajas || 0)), 0);
      const cajasDestino = destinos.reduce((s, l) => s + Math.abs(Number(l.cajas || 0)), 0);
      const textoCambioRaw = String(t.texto || t.detalle || '').replace(/\s+/g, ' ').trim();
      const matchNum = textoCambioRaw.match(/^(\d+)\b/);
      cajas = cajasOrigen || cajasDestino
        || Math.abs(Number(rep && (rep.total_retirado || rep.total_destinos) || 0))
        || (matchNum ? Number(matchNum[1]) : Math.abs(Number(t.cajas || 0)));
      if (origenes.length && destinos.length) {
        artParaTipo = origenes[0].codigo_articulo || artParaTipo;
        envParaTipo = origenes[0].codigo_envase || envParaTipo;
        nombre = _fichaFormatearCambio_(origenes[0], destinos[0], s => this._legible_(s));
      } else {
        nombre = `Cambio ${this._textoCambio_(textoCambioRaw, false)}`;
      }
    } else if (tipo === 'ajuste') {
      nombre = /RECUENTO/i.test(relacionado.motivo_ajuste || '') ? 'Recuento' : 'Ajuste';
    } else if (tipo === 'anulacion') {
      if (movsRel.length > 0) {
        cajas = movsRel.reduce((s, m) => s + (Number(m.signo || 0) * Math.abs(Number(m.cajas || 0))), 0);
      }
      const refMotivo = String((refMov && refMov.motivo_ajuste) || relacionado.motivo_ajuste || '').toUpperCase();
      const refTipo = String((refMov && refMov.tipo_movimiento) || '').toUpperCase();
      const textoRef = String(t.texto || '') + ' ' + String(t.detalle || '');
      if (refTipo === 'AJUSTE' || /ajuste|recuento|destr[ií]o/i.test(textoRef)) {
        if (/RECUENTO/i.test(refMotivo) || /recuento/i.test(textoRef)) nombre = 'Anulación de recuento';
        else if (/DESTR[IÍ]O/i.test(refMotivo) || /destr[ií]o/i.test(textoRef)) nombre = 'Anulación de destrío';
        else nombre = 'Anulación de ajuste';
      } else if (refTipo === 'SALIDA' || /salida/i.test(textoRef)) {
        nombre = 'Anulación de salida';
      } else if (refTipo === 'ENTRADA' || /entrada/i.test(textoRef)) {
        nombre = 'Anulación de entrada';
      } else if (/cambio/i.test(textoRef)) {
        nombre = 'Anulación de cambio';
      } else {
        nombre = 'Anulación';
      }
    } else {
      nombre = this._legible_(relacionado.entidad_nombre || t.texto || t.documento || 'Movimiento');
    }
    const infoTipoMov = (reprocesoCtx.tipoArtFn && artParaTipo)
      ? reprocesoCtx.tipoArtFn(reprocesoCtx.grupo || '', artParaTipo, envParaTipo, reprocesoCtx.reglasParteComp)
      : null;
    return {
      id: String(t.id || ''),
      nombre,
      calibre,
      tipo,
      tipo_producto: infoTipoMov && infoTipoMov.tipo ? infoTipoMov.tipo : '',
      color: (infoTipoMov && infoTipoMov.color) || reprocesoCtx.colorGrupo || '',
      cajas,
      fecha: _fichaFecha_(t.fecha_negocio || t.fecha_hora),
      fecha_entrega: fechaEntrega
    };
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { FichaVariedadService, FICHA_ESQUEMA };
