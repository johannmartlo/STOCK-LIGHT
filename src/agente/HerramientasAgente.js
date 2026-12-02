/**
 * STOCK-LIGHT — HerramientasAgente.js (T-056a)
 *
 * Herramientas de solo lectura del asistente «Pregúntale».
 * Envuelven los servicios existentes (InicioService, FichaVariedadService,
 * OperacionesService, PendientesService, CierreService y RecetasService) y
 * devuelven resúmenes compactos sin escribir nunca en ninguna hoja.
 *
 * Reglas:
 * - Cada ejecución exige sesión válida (`exigirSesionApi_`).
 * - Cualquier rol autenticado (incluido CONSULTA / comercial) puede usarlas todas.
 * - Ante entradas vacías o anómalas devuelven `{ error: "…" }` sin lanzar.
 */

const AGENTE_HERR_MODS_NODE_ = (typeof module !== 'undefined' && module.exports) ? {
  seguridad: require('../Seguridad'),
  repo: require('../Repository'),
  fechas: require('../Fechas'),
  nombres: require('../NombresLegibles'),
  calibre: require('../CalibreCategoria'),
  inicio: require('../InicioService'),
  ficha: require('../FichaVariedadService'),
  operaciones: require('../OperacionesService'),
  pendientes: require('../importacion/PendientesService'),
  cierre: require('../CierreService'),
  recetas: require('../Recetas'),
  catalogo: require('../CatalogoService')
} : null;

const AGENTE_ETIQUETAS_PROGRESO_ = {
  buscar: 'Buscando en el almacén…',
  existencias: 'Consultando existencias…',
  ficha: 'Abriendo ficha de variedad…',
  partidas: 'Mirando partidas…',
  movimientos: 'Revisando movimientos…',
  documento: 'Consultando albarán…',
  pendientes: 'Revisando pendientes…',
  cierre: 'Comprobando el cierre del día…',
  recetas: 'Consultando recetas…',
  confecciones: 'Revisando confecciones pendientes…'
};

function _agenteExigirSesion_() {
  if (typeof exigirSesionApi_ === 'function') {
    exigirSesionApi_();
    return;
  }
  if (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.seguridad && typeof AGENTE_HERR_MODS_NODE_.seguridad.exigirSesionApi_ === 'function') {
    AGENTE_HERR_MODS_NODE_.seguridad.exigirSesionApi_();
    return;
  }
  throw new Error('Acceso no autorizado');
}

function _agenteSinAcentos_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function _agenteNombreLegible_(valor) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.nombres ? AGENTE_HERR_MODS_NODE_.nombres.nombreLegible_ : null);
  return fn ? fn(valor) : String(valor || '').trim();
}

function _agenteMotivoLegible_(valor) {
  const fn = typeof motivoLegible_ === 'function'
    ? motivoLegible_
    : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.nombres ? AGENTE_HERR_MODS_NODE_.nombres.motivoLegible_ : null);
  return fn ? fn(valor) : String(valor || '').trim();
}

function _agenteCalibre_(articulo) {
  const fn = typeof extraerCalibreYCategoria === 'function'
    ? extraerCalibreYCategoria
    : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.calibre ? AGENTE_HERR_MODS_NODE_.calibre.extraerCalibreYCategoria : null);
  return fn ? fn(articulo) : { categoria: '', calibre: 'S/C', calibreCategoria: '' };
}

function _agenteHoy_(reloj) {
  const fn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.fechas ? AGENTE_HERR_MODS_NODE_.fechas.hoyMadrid : null);
  if (fn) return fn(reloj);
  const d = reloj ? (typeof reloj === 'function' ? reloj() : new Date(reloj)) : new Date();
  return d.toISOString().slice(0, 10);
}

function _agenteParsearFechaOpcional_(valor) {
  if (valor === undefined || valor === null || valor === '') {
    return { ok: true, fecha: '' };
  }
  if (typeof valor !== 'string' && !(valor instanceof Date)) {
    return { ok: false, error: 'La fecha debe ser un texto con formato YYYY-MM-DD o dd/mm/yyyy.' };
  }
  const s = valor instanceof Date ? _agenteHoy_(valor) : String(valor).trim();
  if (!s) return { ok: true, fecha: '' };
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (mIso) {
    const dt = new Date(Date.UTC(Number(mIso[1]), Number(mIso[2]) - 1, Number(mIso[3])));
    if (dt.getUTCFullYear() === Number(mIso[1]) && dt.getUTCMonth() + 1 === Number(mIso[2]) && dt.getUTCDate() === Number(mIso[3])) {
      return { ok: true, fecha: s };
    }
    return { ok: false, error: `Fecha no válida: «${s}».` };
  }
  const mEs = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mEs) {
    const d = Number(mEs[1]);
    const m = Number(mEs[2]);
    const y = Number(mEs[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d) {
      return { ok: true, fecha: `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}` };
    }
    return { ok: false, error: `Fecha no válida: «${s}».` };
  }
  return { ok: false, error: `Formato de fecha no reconocido: «${s}». Usa YYYY-MM-DD o dd/mm/yyyy.` };
}

function _agenteDiasEntre_(fechaAntigua, fechaReciente) {
  const a = String(fechaAntigua || '').slice(0, 10).split('-').map(Number);
  const b = String(fechaReciente || '').slice(0, 10).split('-').map(Number);
  if (a.length !== 3 || b.length !== 3 || a.concat(b).some(n => !Number.isFinite(n))) return 0;
  return Math.max(0, Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000));
}

function _agenteFechaNorm_(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  const fn = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.fechas ? AGENTE_HERR_MODS_NODE_.fechas.normalizarFechaNegocio : null);
  if (fn) {
    try {
      return fn(valor);
    } catch (e) {}
  }
  const m = String(valor).match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function _agenteLeerSeguro_(fn) {
  try {
    const res = fn();
    return Array.isArray(res) ? res : [];
  } catch (e) {
    return [];
  }
}

/**
 * Devuelve un texto breve de progreso para una herramienta.
 * @param {string} nombre
 * @returns {string}
 */
function etiquetaProgresoHerramienta_(nombre) {
  const clave = String(nombre || '').trim().toLowerCase();
  return AGENTE_ETIQUETAS_PROGRESO_[clave] || 'Consultando datos del almacén…';
}

/**
 * Conjunto de herramientas de solo lectura inyectable con repositorio y servicios existentes.
 */
class HerramientasAgente {
  constructor(options = {}) {
    const opts = options || {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.repo ? AGENTE_HERR_MODS_NODE_.repo.SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass() : null);
    if (!this.repo) {
      throw new Error('SheetsRepository no está disponible en HerramientasAgente.');
    }
    this.cacheService = opts.cacheService !== undefined ? opts.cacheService : null;
    this.reloj = opts.reloj !== undefined ? opts.reloj : (opts.clock || null);
    this.configCatalogo = opts.configCatalogo || null;

    this._catalogoService = opts.catalogoService || null;
    this._inicioService = opts.inicioService || null;
    this._fichaService = opts.fichaVariedadService || null;
    this._operacionesService = opts.operacionesService || null;
    this._pendientesService = opts.pendientesService || null;
    this._cierreService = opts.cierreService || null;
    this._recetasService = opts.recetasService || null;
    this._movementService = opts.movementService || null;
  }

  _catalogo_() {
    if (this._catalogoService) return this._catalogoService;
    const Cls = typeof CatalogoService !== 'undefined'
      ? CatalogoService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.catalogo ? AGENTE_HERR_MODS_NODE_.catalogo.CatalogoService : null);
    if (Cls) {
      this._catalogoService = new Cls({ repository: this.repo, config: this.configCatalogo });
    }
    return this._catalogoService;
  }

  _inicio_() {
    if (this._inicioService) return this._inicioService;
    const Cls = typeof InicioService !== 'undefined'
      ? InicioService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.inicio ? AGENTE_HERR_MODS_NODE_.inicio.InicioService : null);
    if (!Cls) throw new Error('InicioService no está disponible.');
    this._inicioService = new Cls({
      repository: this.repo,
      catalogoService: this._catalogo_(),
      cacheService: this.cacheService,
      reloj: this.reloj
    });
    return this._inicioService;
  }

  _ficha_() {
    if (this._fichaService) return this._fichaService;
    const Cls = typeof FichaVariedadService !== 'undefined'
      ? FichaVariedadService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.ficha ? AGENTE_HERR_MODS_NODE_.ficha.FichaVariedadService : null);
    if (!Cls) throw new Error('FichaVariedadService no está disponible.');
    this._fichaService = new Cls({
      repository: this.repo,
      inicioService: this._inicio_(),
      operacionesService: this._operaciones_(),
      catalogoService: this._catalogo_(),
      cacheService: this.cacheService,
      reloj: this.reloj
    });
    return this._fichaService;
  }

  _operaciones_() {
    if (this._operacionesService) return this._operacionesService;
    const Cls = typeof OperacionesService !== 'undefined'
      ? OperacionesService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.operaciones ? AGENTE_HERR_MODS_NODE_.operaciones.OperacionesService : null);
    if (!Cls) throw new Error('OperacionesService no está disponible.');
    this._operacionesService = new Cls({
      repository: this.repo,
      movementService: this._movementService,
      catalogoService: this._catalogo_(),
      configCatalogo: this.configCatalogo
    });
    return this._operacionesService;
  }

  _pendientes_() {
    if (this._pendientesService) return this._pendientesService;
    const Cls = typeof PendientesService !== 'undefined'
      ? PendientesService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.pendientes ? AGENTE_HERR_MODS_NODE_.pendientes.PendientesService : null);
    if (!Cls) throw new Error('PendientesService no está disponible.');
    this._pendientesService = new Cls({
      repository: this.repo,
      movementService: this._movementService,
      catalogoService: this._catalogo_(),
      recetasService: this._recetas_(),
      configCatalogo: this.configCatalogo
    });
    return this._pendientesService;
  }

  _cierre_() {
    if (this._cierreService) return this._cierreService;
    const Cls = typeof CierreService !== 'undefined'
      ? CierreService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.cierre ? AGENTE_HERR_MODS_NODE_.cierre.CierreService : null);
    if (!Cls) throw new Error('CierreService no está disponible.');
    this._cierreService = new Cls({
      repository: this.repo,
      movementService: this._movementService,
      catalogoService: this._catalogo_(),
      reloj: this.reloj
    });
    return this._cierreService;
  }

  _recetas_() {
    if (this._recetasService) return this._recetasService;
    const Cls = typeof RecetasService !== 'undefined'
      ? RecetasService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.recetas ? AGENTE_HERR_MODS_NODE_.recetas.RecetasService : null);
    if (!Cls) throw new Error('RecetasService no está disponible.');
    this._recetasService = new Cls({
      repository: this.repo,
      catalogoService: this._catalogo_(),
      movementService: this._movementService,
      reloj: this.reloj
    });
    return this._recetasService;
  }

  /**
   * Despacha una herramienta por nombre. Exige sesión válida y nunca lanza por datos inválidos.
   * @param {string} nombre
   * @param {Object} [input={}]
   * @returns {Object}
   */
  ejecutar(nombre, input = {}) {
    _agenteExigirSesion_();
    const clave = String(nombre === null || nombre === undefined ? '' : nombre).trim().toLowerCase();
    const args = (input && typeof input === 'object' && !Array.isArray(input)) ? input : {};
    try {
      switch (clave) {
        case 'buscar': return this.buscar(args.texto);
        case 'existencias': return this.existencias(args.familia, args.tipo);
        case 'ficha': return this.ficha(args.variedad);
        case 'partidas': return this.partidas(args.articulo, args.texto);
        case 'movimientos': return this.movimientos(args.texto, args.tipo, args.desde, args.hasta);
        case 'documento': return this.documento(args.serie, args.numero);
        case 'pendientes': return this.pendientes();
        case 'cierre': return this.cierre(args.fecha);
        case 'recetas': return this.recetas(args.destino);
        case 'confecciones': return this.confecciones(args.fecha);
        default:
          return { error: `Herramienta desconocida: «${clave || '(vacía)'}».` };
      }
    } catch (err) {
      return { error: err && err.message ? String(err.message) : 'No se pudo completar la consulta.' };
    }
  }

  /**
   * 1. buscar(texto)
   */
  buscar(texto) {
    _agenteExigirSesion_();
    if (typeof texto !== 'string' || !texto.trim()) {
      return { error: 'Indica un texto no vacío para buscar.' };
    }
    const consulta = texto.trim();
    const consultaNorm = _agenteSinAcentos_(consulta);
    const base = this._operaciones_().buscar(consulta) || {};

    // Coincidencias adicionales de clientes y proveedores en DOCUMENTOS y CAPAS_FIFO
    const docs = _agenteLeerSeguro_(() => this.repo.getDocumentos());
    const clientesSet = new Set();
    const proveedoresSet = new Set();
    for (const d of docs) {
      if (!d || !d.entidad_nombre) continue;
      const ent = String(d.entidad_nombre).trim();
      if (!_agenteSinAcentos_(ent).includes(consultaNorm)) continue;
      const tipo = String(d.tipo_documento || '').trim().toUpperCase();
      if (tipo === 'SALIDA' || tipo === 'VENTA') clientesSet.add(ent);
      else proveedoresSet.add(ent);
    }
    const capas = _agenteLeerSeguro_(() => this.repo.getCapasFifo());
    for (const c of capas) {
      if (!c || !c.proveedor) continue;
      const prov = String(c.proveedor).trim();
      if (_agenteSinAcentos_(prov).includes(consultaNorm)) proveedoresSet.add(prov);
    }

    const variedades = (Array.isArray(base.variedades) ? base.variedades : []).map(v => ({
      variedad: v.grupo || v.id,
      cajas: Number(v.cajas || 0),
      sale_primero: v.sale_primero || '',
      dias: Number(v.dias || 0),
      tipos: (Array.isArray(v.tipos) ? v.tipos : []).map(t => ({ tipo: t.tipo, cajas: Number(t.cajas || 0) })),
      referencia: `ficha:${v.grupo || v.id}`
    }));

    const partidas = (Array.isArray(base.partidas) ? base.partidas : []).map(p => ({
      id_capa: p.id,
      articulo: p.articulo,
      articulo_legible: _agenteNombreLegible_(p.articulo),
      envase: p.envase,
      envase_legible: _agenteNombreLegible_(p.envase),
      proveedor: p.proveedor || '',
      fecha: _agenteFechaNorm_(p.fecha),
      cajas: Number(p.cajas || 0),
      referencia: `partida:${p.id}`
    }));

    const albaranes = (Array.isArray(base.albaranes) ? base.albaranes : []).map(a => ({
      id_documento: a.id,
      serie: a.serie || '',
      numero: a.numero || '',
      entidad: a.entidad || '',
      fecha: _agenteFechaNorm_(a.fecha),
      referencia: (a.serie && a.numero) ? `doc:${a.serie}/${a.numero}` : ''
    }));

    const cambios = (Array.isArray(base.cambios) ? base.cambios : []).map(c => ({
      id: c.id,
      texto: c.texto,
      fecha: _agenteFechaNorm_(c.fecha)
    }));

    const clientes = Array.from(clientesSet).slice(0, 8);
    const proveedores = Array.from(proveedoresSet).slice(0, 8);

    return {
      consulta,
      total: Number(base.total || 0) + clientes.length + proveedores.length,
      variedades,
      partidas,
      albaranes,
      cambios,
      clientes,
      proveedores
    };
  }

  /**
   * 2. existencias(familia?, tipo?)
   */
  existencias(familia, tipo) {
    _agenteExigirSesion_();
    if (familia !== undefined && familia !== null && typeof familia !== 'string') {
      return { error: 'El filtro «familia» debe ser texto.' };
    }
    if (tipo !== undefined && tipo !== null && typeof tipo !== 'string') {
      return { error: 'El filtro «tipo» debe ser texto.' };
    }
    const famNorm = _agenteSinAcentos_(familia);
    const tipoNorm = _agenteSinAcentos_(tipo);

    const resumen = this._inicio_().obtenerInicio({ incluirCierre: false }) || {};
    const variedadesRaw = Array.isArray(resumen.variedades) ? resumen.variedades : [];

    const familias = [];
    for (const v of variedadesRaw) {
      if (!v) continue;
      if (famNorm && !_agenteSinAcentos_(v.grupo).includes(famNorm)) continue;

      let tiposList = Array.isArray(v.tipos) ? v.tipos.slice() : [];
      if (tipoNorm) {
        tiposList = tiposList.filter(t => _agenteSinAcentos_(t && t.tipo).includes(tipoNorm));
        if (tiposList.length === 0) continue;
      }

      const partidasV = Array.isArray(v.partidas) ? v.partidas : [];
      const calibresMap = new Map();
      for (const p of partidasV) {
        if (!p || Number(p.cajas || 0) <= 0) continue;
        const ext = _agenteCalibre_(p.articulo);
        const cal = String(ext.calibre || 'S/C');
        const cat = String(ext.categoria || '');
        const clave = `${cat}\u0000${cal}`;
        const prev = calibresMap.get(clave) || {
          categoria: cat,
          calibre: cal,
          cajas: 0,
          sale_primero: ''
        };
        prev.cajas += Number(p.cajas || 0);
        const f = _agenteFechaNorm_(p.fecha);
        if (f && (!prev.sale_primero || f < prev.sale_primero)) prev.sale_primero = f;
        calibresMap.set(clave, prev);
      }

      const totalFamilia = tipoNorm
        ? tiposList.reduce((acc, t) => acc + Number(t.cajas || 0), 0)
        : Number(v.cajas || 0);

      familias.push({
        familia: v.grupo,
        total_cajas: totalFamilia,
        sale_primero: v.sale_primero || '',
        dias: Number(v.dias || 0),
        sacar_primero_detalle: v.sacar_primero_detalle || '',
        tipos: tiposList.map(t => ({
          tipo: t.tipo,
          cajas: Number(t.cajas || 0),
          sale_primero: t.sale_primero || v.sale_primero || ''
        })),
        calibres: Array.from(calibresMap.values()),
        referencia: `ficha:${v.grupo}`
      });
    }

    const totalCajas = (!famNorm && !tipoNorm)
      ? Number(resumen.total || 0)
      : familias.reduce((acc, f) => acc + Number(f.total_cajas || 0), 0);

    return {
      fecha_referencia: resumen.fecha_referencia || _agenteHoy_(this.reloj),
      total_cajas: totalCajas,
      familias
    };
  }

  /**
   * 3. ficha(variedad)
   */
  ficha(variedad) {
    _agenteExigirSesion_();
    if (typeof variedad !== 'string' || !variedad.trim()) {
      return { error: 'Indica el nombre de la variedad para abrir su ficha.' };
    }
    const buscada = variedad.trim();
    const buscadaNorm = _agenteSinAcentos_(buscada);
    const fichaSvc = this._ficha_();

    let datos = null;
    try {
      datos = fichaSvc.obtenerFichaVariedad(buscada);
    } catch (e) {
      // Intento por coincidencia parcial en las variedades de Inicio
      const inicio = this._inicio_().obtenerInicio({ incluirCierre: false }) || {};
      const match = (inicio.variedades || []).find(v => _agenteSinAcentos_(v.grupo).includes(buscadaNorm));
      if (!match) {
        return { error: `No se encontró la variedad «${buscada}».` };
      }
      datos = fichaSvc.obtenerFichaVariedad(match.grupo);
    }

    const partidasPorDia = Array.isArray(datos.partidas_por_dia) ? datos.partidas_por_dia : [];
    const partidasPlanas = Array.isArray(datos.partidas) && datos.partidas.length > 0
      ? datos.partidas
      : partidasPorDia.reduce((acc, dia) => {
        const items = Array.isArray(dia && dia.partidas) ? dia.partidas : [];
        for (const p of items) acc.push(Object.assign({ fecha: dia.fecha, dias: dia.dias }, p));
        return acc;
      }, []);

    return {
      variedad: datos.grupo,
      total_cajas: Number(datos.total || 0),
      sale_primero: datos.sale_primero || '',
      dias: Number(datos.dias || 0),
      calibres: (Array.isArray(datos.calibres) ? datos.calibres : []).map(c => ({
        tipo: c.tipo || '',
        etiqueta: c.etiqueta || c.calibre || '',
        calibre: c.calibre || '',
        cajas: Number(c.cajas || 0),
        por_dia: Array.isArray(c.por_dia) ? c.por_dia : []
      })),
      matriz_fechas: datos.matriz || null,
      partidas_por_dia: partidasPorDia,
      partidas: partidasPlanas.slice(0, 30).map(p => ({
        id_capa: p.id_capa || p.id || '',
        articulo: p.articulo || '',
        articulo_legible: _agenteNombreLegible_(p.articulo),
        envase: p.envase || '',
        envase_legible: _agenteNombreLegible_(p.envase),
        fecha: _agenteFechaNorm_(p.fecha),
        proveedor: p.proveedor || p.origen || '',
        cajas: Number(p.cajas || 0),
        dias: Number(p.dias || 0),
        referencia: (p.id_capa || p.id) ? `partida:${p.id_capa || p.id}` : ''
      })),
      ultimos_dias: Array.isArray(datos.ultimos_dias) ? datos.ultimos_dias : [],
      movimientos_recientes: (Array.isArray(datos.movimientos) ? datos.movimientos : []).slice(0, 15),
      referencia: `ficha:${datos.grupo}`
    };
  }

  /**
   * 4. partidas(articulo?, texto?)
   */
  partidas(articulo, texto) {
    _agenteExigirSesion_();
    if (articulo !== undefined && articulo !== null && typeof articulo !== 'string') {
      return { error: 'El filtro «articulo» debe ser texto.' };
    }
    if (texto !== undefined && texto !== null && typeof texto !== 'string') {
      return { error: 'El filtro «texto» debe ser texto.' };
    }
    const artNorm = _agenteSinAcentos_(articulo);
    const txtNorm = _agenteSinAcentos_(texto);
    const hoy = _agenteHoy_(this.reloj);

    const capas = _agenteLeerSeguro_(() => this.repo.getCapasFifo());
    const vivas = [];
    for (const c of capas) {
      if (!c) continue;
      const estado = String(c.estado_capa || 'ACTIVA').trim().toUpperCase();
      const restantes = Number(c.cajas_restantes || 0);
      if (estado !== 'ACTIVA' || restantes <= 0) continue;

      if (artNorm) {
        const artCampo = _agenteSinAcentos_(`${c.codigo_articulo || ''} ${_agenteNombreLegible_(c.codigo_articulo)}`);
        if (!artCampo.includes(artNorm)) continue;
      }
      if (txtNorm) {
        const hay = _agenteSinAcentos_([
          c.id_capa, c.codigo_articulo, _agenteNombreLegible_(c.codigo_articulo),
          c.codigo_envase, _agenteNombreLegible_(c.codigo_envase),
          c.proveedor, c.partida, c.documento_ref, c.fecha_capa
        ].join(' '));
        if (!hay.includes(txtNorm)) continue;
      }

      const fecha = _agenteFechaNorm_(c.fecha_capa);
      vivas.push({
        id_capa: String(c.id_capa || '').trim(),
        articulo: String(c.codigo_articulo || '').trim(),
        articulo_legible: _agenteNombreLegible_(c.codigo_articulo),
        envase: String(c.codigo_envase || '').trim(),
        envase_legible: _agenteNombreLegible_(c.codigo_envase),
        fecha,
        proveedor: String(c.proveedor || '').trim(),
        cajas_iniciales: Number(c.cajas_iniciales || 0),
        cajas_restantes: restantes,
        dias: fecha ? _agenteDiasEntre_(fecha, hoy) : 0,
        documento_ref: String(c.documento_ref || '').trim(),
        partida: String(c.partida || '').trim(),
        referencia: `partida:${String(c.id_capa || '').trim()}`
      });
    }

    vivas.sort((a, b) => {
      if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
      return a.id_capa.localeCompare(b.id_capa);
    });

    const totalCajas = vivas.reduce((acc, p) => acc + p.cajas_restantes, 0);
    const limite = 60;
    return {
      total_partidas: vivas.length,
      total_cajas: totalCajas,
      truncado: vivas.length > limite,
      partidas: vivas.slice(0, limite)
    };
  }

  /**
   * 5. movimientos(texto?, tipo?, desde?, hasta?)
   */
  movimientos(texto, tipo, desde, hasta) {
    _agenteExigirSesion_();
    if (texto !== undefined && texto !== null && typeof texto !== 'string') {
      return { error: 'El filtro «texto» debe ser texto.' };
    }
    if (tipo !== undefined && tipo !== null && typeof tipo !== 'string') {
      return { error: 'El filtro «tipo» debe ser texto.' };
    }
    const pDesde = _agenteParsearFechaOpcional_(desde);
    if (!pDesde.ok) return { error: pDesde.error };
    const pHasta = _agenteParsearFechaOpcional_(hasta);
    if (!pHasta.ok) return { error: pHasta.error };

    const rawMovs = _agenteLeerSeguro_(() => this.repo.getMovimientos());
    const movPorId = new Map();
    for (const m of rawMovs) {
      if (m && m.id_movimiento) movPorId.set(String(m.id_movimiento).trim(), m);
    }

    const textoLimpio = typeof texto === 'string' ? texto.trim() : '';
    const textoNorm = _agenteSinAcentos_(textoLimpio);
    const tipoLimpio = typeof tipo === 'string' ? tipo.trim() : '';

    // Primero consultamos OperacionesService (sin texto si el texto podría ser un código de motivo no indexado)
    let res = this._operaciones_().listarMovimientos({
      texto: textoLimpio || undefined,
      tipo: tipoLimpio || undefined,
      desde: pDesde.fecha || undefined,
      hasta: pHasta.fecha || undefined,
      limite: 50
    });

    let elementos = [];
    for (const g of (Array.isArray(res && res.grupos) ? res.grupos : [])) {
      for (const el of (Array.isArray(g && g.elementos) ? g.elementos : [])) {
        elementos.push(el);
      }
    }

    // Si el filtro texto parece un motivo crudo (p. ej. A_CONFECCION, CONFECCION, RECUENTO) y no devolvió nada,
    // filtramos sobre la lista ampliada con motivo_ajuste incluido.
    if (textoNorm && elementos.length === 0) {
      const amplio = this._operaciones_().listarMovimientos({
        tipo: tipoLimpio || undefined,
        desde: pDesde.fecha || undefined,
        hasta: pHasta.fecha || undefined,
        limite: 250
      });
      const candidatos = [];
      for (const g of (Array.isArray(amplio && amplio.grupos) ? amplio.grupos : [])) {
        for (const el of (Array.isArray(g && g.elementos) ? g.elementos : [])) {
          const raw = movPorId.get(String(el.id || '').trim()) || null;
          const motivoRaw = raw ? String(raw.motivo_ajuste || '').trim() : '';
          const hay = _agenteSinAcentos_([
            el.nombre, el.texto, el.detalle, el.documento, el.usuario,
            motivoRaw, _agenteMotivoLegible_(motivoRaw),
            raw ? raw.entidad_nombre : '',
            raw ? raw.observaciones : ''
          ].join(' '));
          if (hay.includes(textoNorm)) candidatos.push(el);
        }
      }
      elementos = candidatos.slice(0, 50);
      res = { total: candidatos.length };
    }

    const lista = elementos.slice(0, 50).map(el => {
      const raw = movPorId.get(String(el.id || '').trim()) || null;
      const motivoRaw = raw ? String(raw.motivo_ajuste || '').trim().toUpperCase() : '';
      const entidad = raw ? String(raw.entidad_nombre || '').trim() : '';
      return {
        id: el.id || '',
        fecha: el.fecha_negocio || '',
        tipo: el.tipo || '',
        nombre: el.nombre || el.texto || '',
        cajas: Number(el.cajas || 0),
        documento: el.documento || '',
        entidad: entidad || '',
        usuario: el.usuario || '',
        motivo: motivoRaw,
        motivo_legible: motivoRaw ? _agenteMotivoLegible_(motivoRaw) : '',
        anulado: Boolean(el.anulado)
      };
    });

    const filtroRef = [textoLimpio, tipoLimpio, pDesde.fecha, pHasta.fecha].filter(Boolean).join(' ') || 'todos';
    return {
      total: Number(res && res.total !== undefined ? res.total : lista.length),
      mostrados: lista.length,
      movimientos: lista,
      referencia: `movimientos:${filtroRef}`
    };
  }

  /**
   * 6. documento(serie, numero)
   */
  documento(serie, numero) {
    _agenteExigirSesion_();
    let s = typeof serie === 'string' ? serie.trim() : '';
    let n = (typeof numero === 'string' || typeof numero === 'number') ? String(numero).trim() : '';
    if (s && !n && s.indexOf('/') > 0) {
      const partes = s.split('/');
      s = partes[0].trim();
      n = partes.slice(1).join('/').trim();
    }
    if (!s || !n) {
      return { error: 'Indica serie y número del albarán (por ejemplo, serie «AVT27» y número «100»).' };
    }

    const sNorm = _agenteSinAcentos_(s);
    const nNorm = _agenteSinAcentos_(n);
    const nNum = Number(n);
    const coincideNumero = (val) => {
      const vStr = _agenteSinAcentos_(val);
      if (vStr === nNorm) return true;
      const vNum = Number(String(val || '').trim());
      return Number.isFinite(nNum) && Number.isFinite(vNum) && String(val || '').trim() !== '' && vNum === nNum;
    };

    const docs = _agenteLeerSeguro_(() => this.repo.getDocumentos());
    const doc = docs.find(d => d && _agenteSinAcentos_(d.serie) === sNorm && coincideNumero(d.numero)) || null;

    const claveBarra = `${s.toUpperCase()}/${n}`;
    const claveBarraNorm = _agenteSinAcentos_(claveBarra);
    const idDoc = doc ? String(doc.id_documento || '').trim() : '';

    const movs = _agenteLeerSeguro_(() => this.repo.getMovimientos());
    const movsDoc = movs.filter(m => {
      if (!m) return false;
      const ref = String(m.id_documento_ref || '').trim();
      if (idDoc && ref === idDoc) return true;
      const refNorm = _agenteSinAcentos_(ref);
      if (refNorm === claveBarraNorm || refNorm === `${sNorm}/${nNorm}`) return true;
      const obsNorm = _agenteSinAcentos_(m.observaciones);
      if (obsNorm.includes(`doc:${sNorm}/${nNorm}`)) return true;
      if (idDoc && obsNorm.includes(_agenteSinAcentos_(idDoc))) return true;
      return false;
    });

    const pends = _agenteLeerSeguro_(() => this.repo.getPendientes()).filter(p => (
      p && _agenteSinAcentos_(p.serie) === sNorm && coincideNumero(p.numero)
    ));

    if (!doc && movsDoc.length === 0 && pends.length === 0) {
      return { error: `No se encontró el albarán ${s}/${n}.` };
    }

    const serieReal = doc ? String(doc.serie || s).trim() : s;
    const numeroReal = doc ? String(doc.numero || n).trim() : n;

    const lineas = [];
    for (const m of movsDoc) {
      const tm = String(m.tipo_movimiento || '').trim().toUpperCase();
      if (tm === 'ENTRADA' || tm === 'SALIDA') {
        lineas.push({
          articulo: m.codigo_articulo || '',
          articulo_legible: _agenteNombreLegible_(m.codigo_articulo),
          envase: m.codigo_envase || '',
          envase_legible: _agenteNombreLegible_(m.codigo_envase),
          cajas: Math.abs(Number(m.cajas || 0)),
          tipo: tm,
          estado: m.estado || ''
        });
      }
    }
    if (lineas.length === 0 && pends.length > 0) {
      for (const p of pends) {
        lineas.push({
          linea: p.linea || '',
          articulo: p.articulo || '',
          articulo_legible: _agenteNombreLegible_(p.articulo),
          envase: p.envase || '',
          envase_legible: _agenteNombreLegible_(p.envase),
          cajas: Math.abs(Number(p.cajas || 0)),
          estado: p.estado || 'PENDIENTE',
          motivo: p.motivo || ''
        });
      }
    }

    const movimientosResumen = movsDoc.map(m => ({
      id_movimiento: m.id_movimiento || '',
      fecha: _agenteFechaNorm_(m.fecha_negocio),
      tipo: m.tipo_movimiento || '',
      motivo: String(m.motivo_ajuste || '').trim().toUpperCase(),
      motivo_legible: m.motivo_ajuste ? _agenteMotivoLegible_(m.motivo_ajuste) : '',
      articulo_legible: _agenteNombreLegible_(m.codigo_articulo),
      envase_legible: _agenteNombreLegible_(m.codigo_envase),
      cajas: Number(m.signo || 1) * Math.abs(Number(m.cajas || 0)),
      usuario: m.usuario || '',
      estado: m.estado || '',
      observaciones: String(m.observaciones || '').slice(0, 160)
    }));

    return {
      id_documento: idDoc,
      tipo_documento: doc ? String(doc.tipo_documento || '').trim() : (pends[0] ? pends[0].tipo_doc : ''),
      serie: serieReal,
      numero: numeroReal,
      fecha_documento: doc ? _agenteFechaNorm_(doc.fecha_documento) : (pends[0] ? _agenteFechaNorm_(pends[0].fecha_negocio) : ''),
      dia_carga: doc ? _agenteFechaNorm_(doc.dia_carga) : '',
      entidad: doc ? String(doc.entidad_nombre || '').trim() : (pends[0] ? String(pends[0].entidad || '').trim() : ''),
      estado: doc ? String(doc.estado_proceso || '').trim() : (pends[0] ? String(pends[0].estado || 'PENDIENTE') : ''),
      total_lineas: doc ? Number(doc.total_lineas || lineas.length) : lineas.length,
      total_cajas: doc ? Number(doc.total_cajas || 0) : lineas.reduce((acc, l) => acc + Number(l.cajas || 0), 0),
      lineas,
      movimientos: movimientosResumen,
      pendientes_abiertos: pends.filter(p => String(p.estado || '').toUpperCase() === 'PENDIENTE').length,
      referencia: `doc:${serieReal}/${numeroReal}`
    };
  }

  /**
   * 7. pendientes()
   */
  pendientes() {
    _agenteExigirSesion_();
    const res = this._pendientes_().listarPendientes({ estado: 'PENDIENTE' }) || {};
    const porMotivoObj = res.porMotivo || {};
    const porMotivo = Object.keys(porMotivoObj).map(motivo => {
      const bloque = porMotivoObj[motivo] || {};
      const docs = Array.isArray(bloque.documentos) ? bloque.documentos : [];
      return {
        motivo,
        total_filas: Number(bloque.totalFilas || 0),
        total_documentos: Number(bloque.totalDocumentos || docs.length),
        total_cajas: Number(bloque.totalCajas || 0),
        documentos: docs.slice(0, 20).map(d => ({
          tipo_doc: d.tipo_doc || '',
          serie: d.serie || '',
          numero: d.numero || '',
          fecha: _agenteFechaNorm_(d.fecha_negocio),
          entidad: d.entidad || '',
          total_cajas: Number(d.totalCajas || 0),
          total_lineas: Number(d.totalLineas || 0),
          referencia: (d.serie && d.numero) ? `doc:${d.serie}/${d.numero}` : ''
        }))
      };
    });

    return {
      total_filas: Number(res.totalFilas || 0),
      total_documentos: Number(res.totalDocumentos || 0),
      por_motivo: porMotivo
    };
  }

  /**
   * 8. cierre(fecha?)
   */
  cierre(fecha) {
    _agenteExigirSesion_();
    const parsed = _agenteParsearFechaOpcional_(fecha);
    if (!parsed.ok) return { error: parsed.error };
    const res = this._cierre_().obtenerCierre(parsed.fecha || undefined) || {};
    const pasos = (Array.isArray(res.pasos) ? res.pasos : []).map(p => ({
      n: Number(p.n || 0),
      clave: p.clave || '',
      titulo: p.titulo || '',
      estado: p.estado || '',
      detalle: p.detalle || '',
      hora: p.hora || '',
      usuario: p.usuario || ''
    }));
    return {
      fecha: res.fecha || parsed.fecha || _agenteHoy_(this.reloj),
      hechos: Number(res.hechos || 0),
      total_pasos: pasos.length,
      paso_actual: res.paso_actual !== undefined ? res.paso_actual : null,
      pasos,
      confecciones_pendientes: Array.isArray(res.confecciones_pendientes) ? res.confecciones_pendientes.length : 0,
      avisos: Array.isArray(res.avisos) ? res.avisos : []
    };
  }

  /**
   * 9. recetas(destino?) — T-055
   */
  recetas(destino) {
    _agenteExigirSesion_();
    if (destino !== undefined && destino !== null && typeof destino !== 'string') {
      return { error: 'El filtro «destino» debe ser texto.' };
    }
    const destNorm = _agenteSinAcentos_(destino);
    const activas = this._recetas_().listar({ soloActivas: true }) || [];
    const filtradas = destNorm
      ? activas.filter(r => {
        const hay = _agenteSinAcentos_([
          r.destino_articulo,
          _agenteNombreLegible_(r.destino_articulo),
          r.destino_envase,
          _agenteNombreLegible_(r.destino_envase),
          r.id_receta
        ].join(' '));
        return hay.includes(destNorm);
      })
      : activas;

    return {
      total: filtradas.length,
      recetas: filtradas.map(r => ({
        id_receta: String(r.id_receta || '').trim(),
        destino_articulo: r.destino_articulo || '',
        destino_articulo_legible: _agenteNombreLegible_(r.destino_articulo),
        destino_envase: r.destino_envase || '',
        destino_envase_legible: _agenteNombreLegible_(r.destino_envase),
        modo: r.modo || '',
        origenes: (Array.isArray(r.origenes) ? r.origenes : []).map(o => ({
          articulo: o.articulo || '',
          articulo_legible: _agenteNombreLegible_(o.articulo),
          envase: o.envase || '',
          envase_legible: _agenteNombreLegible_(o.envase),
          prioridad: Number(o.prioridad || 1)
        })),
        rendimiento: Number(r.rendimiento || 1),
        desde: r.desde || '',
        notas: r.notas || '',
        referencia: `receta:${String(r.id_receta || '').trim()}`
      }))
    };
  }

  /**
   * 10. confecciones(fecha?) — T-055
   */
  confecciones(fecha) {
    _agenteExigirSesion_();
    const parsed = _agenteParsearFechaOpcional_(fecha);
    if (!parsed.ok) return { error: parsed.error };
    const lista = this._recetas_().listarConfeccionesPendientes(parsed.fecha || undefined) || [];
    return {
      fecha: parsed.fecha || 'todas',
      total: lista.length,
      confecciones: lista.map(c => ({
        id: String(c.id || '').trim(),
        fecha: c.fecha || '',
        destino_articulo: c.destino_articulo || '',
        destino_articulo_legible: _agenteNombreLegible_(c.destino_articulo),
        destino_envase: c.destino_envase || '',
        destino_envase_legible: _agenteNombreLegible_(c.destino_envase),
        cajas: Number(c.cajas || 0),
        documento_ref: c.documento_ref || '',
        id_receta: c.id_receta || '',
        estado: c.estado || 'PENDIENTE',
        rendimiento: Number(c.rendimiento || 1),
        origenes_propuestos: (c.propuesta && Array.isArray(c.propuesta.origenes))
          ? c.propuesta.origenes.map(o => ({
            articulo: o.articulo || '',
            articulo_legible: _agenteNombreLegible_(o.articulo),
            envase: o.envase || '',
            envase_legible: _agenteNombreLegible_(o.envase),
            prioridad: Number(o.prioridad || 1),
            cajas: Number(o.cajas || 0),
            disponible: Number(o.disponible || 0)
          }))
          : [],
        propuesta_texto: (c.propuesta && c.propuesta.texto) || '',
        sin_stock: Boolean(c.propuesta && c.propuesta.sin_stock),
        referencia: c.id_receta ? `receta:${c.id_receta}` : ''
      }))
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    HerramientasAgente,
    AGENTE_ETIQUETAS_PROGRESO_,
    etiquetaProgresoHerramienta_
  };
}
