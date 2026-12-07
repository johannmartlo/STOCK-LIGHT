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
  norm: require('../Normalizacion'),
  nombres: require('../NombresLegibles'),
  calibre: require('../CalibreCategoria'),
  inicio: require('../InicioService'),
  ficha: require('../FichaVariedadService'),
  operaciones: require('../OperacionesService'),
  pendientes: require('../importacion/PendientesService'),
  cierre: require('../CierreService'),
  recetas: require('../Recetas'),
  catalogo: require('../CatalogoService'),
  descuadre: require('../DescuadreService'),
  fiabilidad: require('../FiabilidadService'),
  nucleo: require('./AgenteNucleo'),
  ordenes: require('./OrdenesAgente')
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
  fiabilidad: 'Comprobando fiabilidad y racha…',
  recetas: 'Consultando recetas…',
  confecciones: 'Revisando confecciones pendientes…',
  descuadre: 'Analizando descuadres del día…',
  vecinos_albaran: 'Comprobando albaranes vecinos…',
  cobertura_entrega: 'Revisando cobertura de entregas…',
  novedades_catalogo: 'Buscando novedades de catálogo…',
  entregar_revision: 'Preparando resumen de la revisión…',
  candidatos_correccion: 'Buscando desajustes de configuración…',
  preparar_cambio: 'Preparando propuesta de cambio…',
  preparar_ajuste: 'Preparando propuesta de ajuste…',
  preparar_anular: 'Preparando propuesta de anulación…',
  preparar_dia_carga: 'Preparando propuesta de día de carga…',
  preparar_equivalencia: 'Simulando y preparando equivalencia…',
  preparar_receta: 'Simulando y preparando receta…',
  preparar_no_seguir: 'Preparando propuesta para dejar de seguir…',
  preparar_saldar_deudas: 'Simulando conciliación de deudas…',
  descartar_hallazgo: 'Guardando descarte del hallazgo…'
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

function _agenteHerrUsuarioActual_() {
  if (typeof usuarioActual_ === 'function') return usuarioActual_();
  if (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.seguridad && typeof AGENTE_HERR_MODS_NODE_.seguridad.usuarioActual_ === 'function') {
    return AGENTE_HERR_MODS_NODE_.seguridad.usuarioActual_();
  }
  return 'SIN_IDENTIFICAR';
}

function _agenteHerrRolActual_() {
  if (typeof rolActual_ === 'function') return rolActual_();
  if (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.seguridad && typeof AGENTE_HERR_MODS_NODE_.seguridad.rolActual_ === 'function') {
    return AGENTE_HERR_MODS_NODE_.seguridad.rolActual_();
  }
  return '';
}

function _agenteHerrRolAlcanza_(rolActual, rolMinimo) {
  if (typeof rolAlcanza_ === 'function') return rolAlcanza_(rolActual, rolMinimo);
  if (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.seguridad && typeof AGENTE_HERR_MODS_NODE_.seguridad.rolAlcanza_ === 'function') {
    return AGENTE_HERR_MODS_NODE_.seguridad.rolAlcanza_(rolActual, rolMinimo);
  }
  const mapa = { CONSULTA: 1, ENCARGADO: 2, ADMIN: 3 };
  return (mapa[String(rolActual || '').toUpperCase()] || 0) >= (mapa[String(rolMinimo || '').toUpperCase()] || 99);
}

function _agenteHerrProps_(propsInyectadas) {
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

function _agenteHerrNorm_(valor) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.norm ? AGENTE_HERR_MODS_NODE_.norm.normalizarNombre : null);
  if (fn) return fn(valor);
  return String(valor === null || valor === undefined ? '' : valor).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _agenteHerrSumarDias_(iso, dias) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(dias || 0)));
  return dt.toISOString().slice(0, 10);
}

function _agenteSinAcentos_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function _agenteNormTextoPlano_(valor) {
  return _agenteSinAcentos_(valor).replace(/\s+/g, ' ').trim();
}

function _agenteExtraerPalabras_(valor) {
  return _agenteSinAcentos_(valor)
    .split(/[^a-z0-9/-]+/)
    .map(w => w.replace(/^[-/]+|[-/]+$/g, ''))
    .filter(Boolean);
}

function _agenteCoincidePalabrasEnteras_(textoObjetivo, consulta) {
  const palabrasConsulta = _agenteExtraerPalabras_(consulta);
  if (palabrasConsulta.length === 0) return false;
  const palabrasObj = new Set(_agenteExtraerPalabras_(textoObjetivo));
  return palabrasConsulta.every(w => palabrasObj.has(w));
}

function _agenteBuscarArticuloExacto_(consulta, registros) {
  const plano = _agenteNormTextoPlano_(consulta);
  if (!plano || !Array.isArray(registros)) return '';
  for (let i = 0; i < registros.length; i++) {
    const r = registros[i];
    if (!r || !r.codigo_articulo) continue;
    const rawArt = String(r.codigo_articulo).trim();
    if (!rawArt) continue;
    if (_agenteNormTextoPlano_(rawArt) === plano || _agenteNormTextoPlano_(_agenteNombreLegible_(rawArt)) === plano) {
      return _agenteHerrNorm_(rawArt);
    }
  }
  return '';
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

function _agenteParsearFechaOpcional_(valor, reloj) {
  if (valor === undefined || valor === null || valor === '') {
    return { ok: true, fecha: '' };
  }
  if (typeof valor !== 'string' && !(valor instanceof Date)) {
    return { ok: false, error: 'La fecha debe ser un texto con formato YYYY-MM-DD, dd/mm/yyyy o dd/mm.' };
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
  const mDm = s.match(/^(\d{1,2})\/(\d{1,2})$/);
  if (mDm) {
    const d = Number(mDm[1]);
    const m = Number(mDm[2]);
    const hoyIso = _agenteHoy_(reloj);
    const anioBase = Number(String(hoyIso || '').slice(0, 4)) || new Date().getUTCFullYear();
    const construir = (anio) => {
      const dt = new Date(Date.UTC(anio, m - 1, d));
      if (dt.getUTCFullYear() !== anio || dt.getUTCMonth() + 1 !== m || dt.getUTCDate() !== d) return '';
      return `${anio}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    };
    let iso = construir(anioBase);
    if (!iso) {
      // p. ej. 29/02 en año no bisiesto: probar año anterior si lo fue
      iso = construir(anioBase - 1);
      if (!iso) return { ok: false, error: `Fecha no válida: «${s}».` };
      return { ok: true, fecha: iso };
    }
    if (hoyIso && iso > hoyIso) {
      const isoAnterior = construir(anioBase - 1);
      if (isoAnterior) iso = isoAnterior;
    }
    return { ok: true, fecha: iso };
  }
  return { ok: false, error: `Formato de fecha no reconocido: «${s}». Usa YYYY-MM-DD, dd/mm/yyyy o dd/mm.` };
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
    this.propertiesService = _agenteHerrProps_(opts.propertiesService);
    this.lockService = opts.lockService !== undefined ? opts.lockService : null;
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
    this._descuadreService = opts.descuadreService || null;
    this._fiabilidadService = opts.fiabilidadService || null;
    this._correccionService = opts.correccionService || null;
    this._ordenesAgente = opts.ordenesAgente || null;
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

  _descuadre_() {
    if (this._descuadreService) return this._descuadreService;
    const Cls = typeof DescuadreService !== 'undefined'
      ? DescuadreService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.descuadre ? AGENTE_HERR_MODS_NODE_.descuadre.DescuadreService : null);
    if (!Cls) throw new Error('DescuadreService no está disponible.');
    this._descuadreService = new Cls({
      repository: this.repo,
      movementService: this._movementService,
      catalogoService: this._catalogo_(),
      reloj: this.reloj
    });
    return this._descuadreService;
  }

  _fiabilidad_() {
    if (this._fiabilidadService) return this._fiabilidadService;
    const Cls = typeof FiabilidadService !== 'undefined'
      ? FiabilidadService
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.fiabilidad ? AGENTE_HERR_MODS_NODE_.fiabilidad.FiabilidadService : null);
    if (!Cls) throw new Error('FiabilidadService no está disponible.');
    this._fiabilidadService = new Cls({
      repository: this.repo,
      propertiesService: this.propertiesService,
      lockService: this.lockService,
      reloj: this.reloj
    });
    return this._fiabilidadService;
  }

  _ordenes_() {
    if (this._ordenesAgente) return this._ordenesAgente;
    const Cls = typeof OrdenesAgente !== 'undefined'
      ? OrdenesAgente
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.ordenes ? AGENTE_HERR_MODS_NODE_.ordenes.OrdenesAgente : null);
    if (!Cls) throw new Error('OrdenesAgente no está disponible.');
    this._ordenesAgente = new Cls({
      repository: this.repo,
      lockService: this.lockService,
      propertiesService: this.propertiesService,
      reloj: this.reloj,
      movementService: this._movementService,
      operacionesService: this._operacionesService,
      correccionService: this._correccionService,
      recetasService: this._recetasService,
      catalogoService: this._catalogoService
    });
    return this._ordenesAgente;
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
        case 'fiabilidad': return this.fiabilidad(args.dias);
        case 'recetas': return this.recetas(args.destino);
        case 'confecciones': return this.confecciones(args.fecha);
        case 'descuadre': return this.descuadre(args.fecha);
        case 'vecinos_albaran': return this.vecinosAlbaran(args.serie, args.numero);
        case 'cobertura_entrega': return this.coberturaEntrega(args.fecha);
        case 'novedades_catalogo': return this.novedadesCatalogo(args.fecha);
        case 'candidatos_correccion': return this.candidatosCorreccion(args.fecha);
        case 'entregar_revision': return this.entregarRevision(args.hallazgos);
        case 'preparar_cambio': return this.prepararCambio(args);
        case 'preparar_ajuste': return this.prepararAjuste(args);
        case 'preparar_anular': return this.prepararAnular(args);
        case 'preparar_dia_carga': return this.prepararDiaCarga(args);
        case 'preparar_equivalencia': return this.prepararEquivalencia(args);
        case 'preparar_receta': return this.prepararReceta(args);
        case 'preparar_no_seguir': return this.prepararNoSeguir(args);
        case 'preparar_saldar_deudas': return this.prepararSaldarDeudas(args);
        case 'descartar_hallazgo': return this.descartarHallazgo(args);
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

    // T-056c (B): si OperacionesService.buscar no devolvió nada, segunda búsqueda por palabras enteras
    const extraerPalabras = (txt) => {
      const helper = (typeof operacionesPalabrasEnteras_ === 'function')
        ? operacionesPalabrasEnteras_
        : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.operaciones
          ? AGENTE_HERR_MODS_NODE_.operaciones.operacionesPalabrasEnteras_
          : null);
      return helper ? helper(txt) : _agenteSinAcentos_(txt)
        .split(/[^a-z0-9/-]+/)
        .map(w => w.replace(/^[-/]+|[-/]+$/g, ''))
        .filter(Boolean);
    };

    const articulosMap = new Map();
    const sumarArticulo = (art, env, cj) => {
      const clave = String(art || '').trim();
      if (!clave) return;
      const actual = articulosMap.get(clave) || {
        articulo: clave,
        articulo_legible: _agenteNombreLegible_(clave),
        cajas: 0,
        partidas: 0,
        envases: new Set()
      };
      actual.cajas += Number(cj || 0);
      actual.partidas += 1;
      if (env) actual.envases.add(_agenteNombreLegible_(env));
      articulosMap.set(clave, actual);
    };

    const sinResultadosBase = Number(base.total || 0) === 0 && variedades.length === 0 && partidas.length === 0;
    if (sinResultadosBase) {
      const palabrasConsulta = extraerPalabras(consulta);
      if (palabrasConsulta.length > 0) {
        const partidasFallback = [];
        for (const c of capas) {
          if (!c) continue;
          const estado = String(c.estado_capa || 'ACTIVA').trim().toUpperCase();
          const restantes = Number(c.cajas_restantes || 0);
          if (estado !== 'ACTIVA' || restantes <= 0) continue;
          const artStr = String(c.codigo_articulo || '').trim();
          const palabrasArt = new Set(extraerPalabras(`${artStr} ${_agenteNombreLegible_(artStr)}`));
          if (!palabrasConsulta.every(w => palabrasArt.has(w))) continue;
          const idCapa = String(c.id_capa || '').trim();
          partidasFallback.push({
            id_capa: idCapa,
            articulo: artStr,
            articulo_legible: _agenteNombreLegible_(artStr),
            envase: String(c.codigo_envase || '').trim(),
            envase_legible: _agenteNombreLegible_(c.codigo_envase),
            proveedor: String(c.proveedor || '').trim(),
            fecha: _agenteFechaNorm_(c.fecha_capa),
            cajas: restantes,
            referencia: idCapa ? `partida:${idCapa}` : ''
          });
        }
        partidasFallback.sort((a, b) => {
          if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
          return a.id_capa.localeCompare(b.id_capa);
        });
        for (const pf of partidasFallback) {
          partidas.push(pf);
        }
      }
    }

    for (const p of partidas) {
      sumarArticulo(p.articulo, p.envase, p.cajas);
    }

    const articulos = Array.from(articulosMap.values())
      .map(a => ({
        articulo: a.articulo,
        articulo_legible: a.articulo_legible,
        cajas: a.cajas,
        partidas: a.partidas,
        envases: Array.from(a.envases)
      }))
      .sort((a, b) => b.cajas - a.cajas || a.articulo.localeCompare(b.articulo));

    const totalBase = Math.max(
      Number(base.total || 0),
      variedades.length + partidas.length + albaranes.length + cambios.length
    );

    return {
      consulta,
      total: totalBase + clientes.length + proveedores.length,
      articulos,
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
    const artNorm = _agenteNormTextoPlano_(articulo);
    const txtNorm = _agenteNormTextoPlano_(texto);
    const hoy = _agenteHoy_(this.reloj);

    const capas = _agenteLeerSeguro_(() => this.repo.getCapasFifo());
    const activas = capas.filter(c => (
      c
      && String(c.estado_capa || 'ACTIVA').trim().toUpperCase() === 'ACTIVA'
      && Number(c.cajas_restantes || 0) > 0
    ));

    const mapearCapa = (c) => {
      const fecha = _agenteFechaNorm_(c.fecha_capa);
      return {
        id_capa: String(c.id_capa || '').trim(),
        articulo: String(c.codigo_articulo || '').trim(),
        articulo_legible: _agenteNombreLegible_(c.codigo_articulo),
        envase: String(c.codigo_envase || '').trim(),
        envase_legible: _agenteNombreLegible_(c.codigo_envase),
        fecha,
        proveedor: String(c.proveedor || '').trim(),
        cajas_iniciales: Number(c.cajas_iniciales || 0),
        cajas_restantes: Number(c.cajas_restantes || 0),
        dias: fecha ? _agenteDiasEntre_(fecha, hoy) : 0,
        documento_ref: String(c.documento_ref || '').trim(),
        partida: String(c.partida || '').trim(),
        referencia: `partida:${String(c.id_capa || '').trim()}`
      };
    };

    // Orden de filtro (T-056c Corrección 1): (a) artículo exacto -> (b) palabras enteras -> (c) trozo solo en campos no-artículo
    let candidatas = activas;
    if (artNorm) {
      const artExacto = _agenteBuscarArticuloExacto_(articulo, candidatas);
      if (artExacto) {
        candidatas = candidatas.filter(c => _agenteHerrNorm_(c.codigo_articulo) === artExacto);
      } else {
        candidatas = candidatas.filter(c => _agenteCoincidePalabrasEnteras_(
          `${c.codigo_articulo || ''} ${_agenteNombreLegible_(c.codigo_articulo)}`,
          articulo
        ));
      }
    }

    if (txtNorm) {
      const artExactoTxt = _agenteBuscarArticuloExacto_(texto, candidatas);
      if (artExactoTxt) {
        candidatas = candidatas.filter(c => _agenteHerrNorm_(c.codigo_articulo) === artExactoTxt);
      } else {
        const porPalabras = candidatas.filter(c => _agenteCoincidePalabrasEnteras_([
          c.id_capa, c.codigo_articulo, _agenteNombreLegible_(c.codigo_articulo),
          c.codigo_envase, _agenteNombreLegible_(c.codigo_envase),
          c.proveedor, c.partida, c.documento_ref, c.fecha_capa
        ].join(' '), texto));
        if (porPalabras.length > 0) {
          candidatas = porPalabras;
        } else {
          candidatas = candidatas.filter(c => _agenteSinAcentos_([
            c.id_capa, c.codigo_envase, _agenteNombreLegible_(c.codigo_envase),
            c.proveedor, c.partida, c.documento_ref, c.fecha_capa
          ].join(' ')).includes(txtNorm));
        }
      }
    }

    const vivas = candidatas.map(mapearCapa);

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
    const pDesde = _agenteParsearFechaOpcional_(desde, this.reloj);
    if (!pDesde.ok) return { error: pDesde.error };
    const pHasta = _agenteParsearFechaOpcional_(hasta, this.reloj);
    if (!pHasta.ok) return { error: pHasta.error };

    const rawMovs = _agenteLeerSeguro_(() => this.repo.getMovimientos());
    const movPorId = new Map();
    const movsPorDoc = new Map();
    for (const m of rawMovs) {
      if (!m) continue;
      if (m.id_movimiento) movPorId.set(String(m.id_movimiento).trim(), m);
      const docRef = String(m.id_documento_ref || '').trim();
      if (docRef) {
        if (!movsPorDoc.has(docRef)) movsPorDoc.set(docRef, []);
        movsPorDoc.get(docRef).push(m);
      }
    }
    const rawRelacionados = (el) => {
      const clave = String((el && el.id) || '').trim();
      if (clave && movPorId.has(clave)) return [movPorId.get(clave)];
      if (clave && movsPorDoc.has(clave)) return movsPorDoc.get(clave);
      if (clave && movsPorDoc.has('REPROCESO:' + clave)) return movsPorDoc.get('REPROCESO:' + clave);
      return [];
    };

    const textoLimpio = typeof texto === 'string' ? texto.trim() : '';
    const textoNorm = _agenteNormTextoPlano_(textoLimpio);
    const tipoLimpio = typeof tipo === 'string' ? tipo.trim() : '';

    const textoDeMov = (m) => {
      const mot = String(m.motivo_ajuste || '').trim();
      return [
        m.codigo_articulo || '', _agenteNombreLegible_(m.codigo_articulo),
        m.codigo_envase || '', _agenteNombreLegible_(m.codigo_envase),
        m.entidad_nombre || '', m.id_documento_ref || '',
        mot, mot ? _agenteMotivoLegible_(mot) : '',
        m.usuario || '', m.observaciones || ''
      ].join(' ');
    };
    const textoNoArticuloMov = (m) => {
      const mot = String(m.motivo_ajuste || '').trim();
      return [
        m.entidad_nombre || '', m.id_documento_ref || '',
        mot, mot ? _agenteMotivoLegible_(mot) : '',
        m.usuario || '', m.observaciones || ''
      ].join(' ');
    };

    // Resolver modo de filtro (a) exacto -> (b) palabras enteras -> (c) trozo solo en cliente/doc/motivo (T-056c Corrección 1)
    const confirmados = rawMovs.filter(m => m && String(m.estado || '').trim().toUpperCase() === 'CONFIRMADO');
    let modoFiltro = 'NINGUNO';
    let articuloExacto = '';
    if (textoNorm) {
      articuloExacto = _agenteBuscarArticuloExacto_(textoLimpio, confirmados);
      if (!articuloExacto) {
        const capas = _agenteLeerSeguro_(() => this.repo.getCapasFifo());
        articuloExacto = _agenteBuscarArticuloExacto_(textoLimpio, capas);
      }
      if (articuloExacto) {
        modoFiltro = 'EXACTO';
      } else if (confirmados.some(m => _agenteCoincidePalabrasEnteras_(textoDeMov(m), textoLimpio))) {
        modoFiltro = 'PALABRAS';
      } else {
        modoFiltro = 'TROZO_NO_ARTICULO';
      }
    }

    const coincideRaw = (m) => {
      if (!m) return false;
      if (modoFiltro === 'NINGUNO') return true;
      if (modoFiltro === 'EXACTO') return _agenteHerrNorm_(m.codigo_articulo) === articuloExacto;
      if (modoFiltro === 'PALABRAS') return _agenteCoincidePalabrasEnteras_(textoDeMov(m), textoLimpio);
      return _agenteSinAcentos_(textoNoArticuloMov(m)).includes(textoNorm);
    };

    // Consultamos OperacionesService y volvemos a filtrar su resultado con la regla (a) -> (b) -> (c), sin tocar OperacionesService
    const res = this._operaciones_().listarMovimientos({
      tipo: tipoLimpio || undefined,
      desde: pDesde.fecha || undefined,
      hasta: pHasta.fecha || undefined,
      limite: textoNorm ? 250 : 50
    });

    const elementosBrutos = [];
    for (const g of (Array.isArray(res && res.grupos) ? res.grupos : [])) {
      for (const el of (Array.isArray(g && g.elementos) ? g.elementos : [])) {
        elementosBrutos.push(el);
      }
    }

    const elementosFiltrados = [];
    for (const el of elementosBrutos) {
      const raws = rawRelacionados(el);
      if (modoFiltro === 'NINGUNO') {
        elementosFiltrados.push({ el, raws });
        continue;
      }
      if (raws.length > 0) {
        const coincidentes = raws.filter(coincideRaw);
        if (coincidentes.length > 0) {
          elementosFiltrados.push({ el, raws: coincidentes });
        }
      } else if (modoFiltro === 'PALABRAS') {
        const hayEl = [el.nombre, el.texto, el.detalle, el.documento, el.usuario].join(' ');
        if (_agenteCoincidePalabrasEnteras_(hayEl, textoLimpio)) {
          elementosFiltrados.push({ el, raws: [] });
        }
      } else if (modoFiltro === 'TROZO_NO_ARTICULO') {
        const hayNoArt = [el.documento, el.usuario].join(' ');
        if (_agenteSinAcentos_(hayNoArt).includes(textoNorm)) {
          elementosFiltrados.push({ el, raws: [] });
        }
      }
    }

    const lista = elementosFiltrados.slice(0, 50).map(({ el, raws }) => {
      const raw = raws[0] || null;
      const motivoRaw = raw ? String(raw.motivo_ajuste || '').trim().toUpperCase() : '';
      const entidad = raw ? String(raw.entidad_nombre || '').trim() : '';
      const articulosUnicos = Array.from(new Set(raws.map(r => String(r.codigo_articulo || '').trim()).filter(Boolean)));
      const articuloStr = articulosUnicos.join(', ');
      const articuloLeg = articulosUnicos.map(a => _agenteNombreLegible_(a)).filter(Boolean).join(', ');
      let cajasElem = Number(el.cajas || 0);
      if (modoFiltro !== 'NINGUNO' && raws.length > 0 && raws.length < rawRelacionados(el).length) {
        cajasElem = raws.reduce((acc, r) => {
          const s = Number(r.signo) || (String(r.tipo_movimiento || '').toUpperCase() === 'ENTRADA' ? 1 : -1);
          return acc + (s * Math.abs(Number(r.cajas || 0)));
        }, 0);
      }
      return {
        id: el.id || '',
        fecha: el.fecha_negocio || '',
        tipo: el.tipo || '',
        nombre: el.nombre || el.texto || '',
        articulo: articuloStr,
        articulo_legible: articuloLeg,
        cajas: cajasElem,
        documento: el.documento || '',
        entidad: entidad || '',
        usuario: el.usuario || '',
        motivo: motivoRaw,
        motivo_legible: motivoRaw ? _agenteMotivoLegible_(motivoRaw) : '',
        anulado: Boolean(el.anulado)
      };
    });

    const filtroRef = [textoLimpio, tipoLimpio, pDesde.fecha, pHasta.fecha].filter(Boolean).join(' ') || 'todos';
    const totales = this._calcularTotalesMovimientos_(rawMovs, movPorId, textoLimpio, tipoLimpio, pDesde.fecha, pHasta.fecha, {
      modoFiltro,
      articuloExacto,
      coincideRaw
    });
    return {
      total: Math.max(elementosFiltrados.length, totales.total_movimientos),
      mostrados: lista.length,
      movimientos: lista,
      totales,
      referencia: `movimientos:${filtroRef}`
    };
  }

  /**
   * Calcula en el servidor los totales de MOVIMIENTOS por día y por tipo (entradas, salidas,
   * ajustes y cambios) con cajas con signo sobre TODO el periodo (aunque la lista visible se
   * recorte a 50). Si el filtro corresponde a un único artículo, añade saldo_inicial y saldo_final (T-056c B3).
   * @private
   */
  _calcularTotalesMovimientos_(rawMovs, movPorId, textoLimpio, tipoLimpio, fechaDesde, fechaHasta, filtroCtx) {
    const docs = _agenteLeerSeguro_(() => this.repo.getDocumentos());
    const diaCargaPorDoc = new Map();
    for (const d of docs) {
      if (!d || !d.id_documento) continue;
      const dc = _agenteFechaNorm_(d.dia_carga);
      if (dc) diaCargaPorDoc.set(String(d.id_documento).trim(), dc);
    }

    const fechaOpMov = (m) => {
      const ref = String(m.id_documento_ref || '').trim();
      if (ref && diaCargaPorDoc.has(ref)) return diaCargaPorDoc.get(ref);
      return _agenteFechaNorm_(m.fecha_negocio || m.fecha_hora);
    };

    const esReprocesoMov = (m) => {
      if (!m) return false;
      const ref = String(m.id_documento_ref || '').trim();
      if (ref.indexOf('REPROCESO:') === 0) return true;
      return String(m.motivo_ajuste || '').trim().toUpperCase().indexOf('REPROCESO') === 0;
    };

    const clasificarBucket = (m) => {
      const tm = String(m.tipo_movimiento || '').trim().toUpperCase();
      if (esReprocesoMov(m)) return 'cambios';
      if (tm === 'ENTRADA') return 'entradas';
      if (tm === 'SALIDA') return 'salidas';
      if (tm === 'AJUSTE') return 'ajustes';
      if (tm === 'ANULACION') {
        const refId = String(m.id_movimiento_ref || '').trim();
        const refMov = refId ? movPorId.get(refId) : null;
        if (esReprocesoMov(refMov)) return 'cambios';
        const refTipo = refMov ? String(refMov.tipo_movimiento || '').trim().toUpperCase() : '';
        const mot = String(m.motivo_ajuste || '').trim().toUpperCase();
        if (refTipo === 'ENTRADA' || (!refTipo && mot === 'ANULAR_ENTRADA')) return 'entradas';
        if (refTipo === 'SALIDA' || (!refTipo && mot === 'ANULAR_SALIDA')) return 'salidas';
        return 'ajustes';
      }
      return 'ajustes';
    };

    const deltaMov = (m) => {
      const tm = String(m.tipo_movimiento || '').trim().toUpperCase();
      const cajasAbs = Math.abs(Number(m.cajas || 0));
      const signoRaw = Number(m.signo);
      const signo = (Number.isFinite(signoRaw) && signoRaw !== 0)
        ? (signoRaw > 0 ? 1 : -1)
        : (tm === 'ENTRADA' ? 1 : -1);
      return signo * cajasAbs;
    };

    const normalizarTipoFiltro = (t) => {
      const s = _agenteSinAcentos_(t);
      if (!s) return '';
      if (s.indexOf('entrad') === 0) return 'entradas';
      if (s.indexOf('salid') === 0) return 'salidas';
      if (s.indexOf('ajust') === 0 || s.indexOf('destri') === 0) return 'ajustes';
      if (s.indexOf('cambi') === 0 || s.indexOf('reproc') === 0) return 'cambios';
      return '';
    };

    const confirmados = (Array.isArray(rawMovs) ? rawMovs : []).filter(m => (
      m && String(m.estado || '').trim().toUpperCase() === 'CONFIRMADO'
    ));

    const textoNorm = _agenteNormTextoPlano_(textoLimpio);
    const tipoBucket = normalizarTipoFiltro(tipoLimpio);
    const ctx = filtroCtx && typeof filtroCtx === 'object' ? filtroCtx : null;
    const articuloExacto = ctx && ctx.articuloExacto ? ctx.articuloExacto : '';

    let filtradosTexto = confirmados;
    if (ctx && typeof ctx.coincideRaw === 'function') {
      filtradosTexto = confirmados.filter(ctx.coincideRaw);
    } else if (textoNorm) {
      const artEx = _agenteBuscarArticuloExacto_(textoLimpio, confirmados);
      if (artEx) {
        filtradosTexto = confirmados.filter(m => _agenteHerrNorm_(m.codigo_articulo) === artEx);
      } else {
        const textoDeMov = (m) => {
          const mot = String(m.motivo_ajuste || '').trim();
          return [
            m.codigo_articulo || '', _agenteNombreLegible_(m.codigo_articulo),
            m.codigo_envase || '', _agenteNombreLegible_(m.codigo_envase),
            m.entidad_nombre || '', m.id_documento_ref || '',
            mot, mot ? _agenteMotivoLegible_(mot) : '',
            m.usuario || '', m.observaciones || ''
          ].join(' ');
        };
        const porPalabras = confirmados.filter(m => _agenteCoincidePalabrasEnteras_(textoDeMov(m), textoLimpio));
        if (porPalabras.length > 0) {
          filtradosTexto = porPalabras;
        } else {
          filtradosTexto = confirmados.filter(m => {
            const mot = String(m.motivo_ajuste || '').trim();
            const noArt = [m.entidad_nombre || '', m.id_documento_ref || '', mot, mot ? _agenteMotivoLegible_(mot) : '', m.usuario || '', m.observaciones || ''].join(' ');
            return _agenteSinAcentos_(noArt).includes(textoNorm);
          });
        }
      }
    }

    const filtradosTipo = tipoBucket
      ? filtradosTexto.filter(m => clasificarBucket(m) === tipoBucket)
      : filtradosTexto;

    const porDiaMap = new Map();
    const porTipo = { entradas: 0, salidas: 0, ajustes: 0, cambios: 0 };
    let totalMovimientos = 0;

    for (const m of filtradosTipo) {
      const f = fechaOpMov(m);
      if (fechaDesde && (!f || f < fechaDesde)) continue;
      if (fechaHasta && (!f || f > fechaHasta)) continue;
      const bucket = clasificarBucket(m);
      const delta = deltaMov(m);
      const claveDia = f || 'sin-fecha';
      const dia = porDiaMap.get(claveDia) || {
        fecha: claveDia,
        entradas: 0,
        salidas: 0,
        ajustes: 0,
        cambios: 0,
        neto: 0,
        movimientos: 0
      };
      dia[bucket] += delta;
      dia.neto += delta;
      dia.movimientos += 1;
      porDiaMap.set(claveDia, dia);

      porTipo[bucket] += delta;
      totalMovimientos += 1;
    }

    const porDia = Array.from(porDiaMap.values()).sort((a, b) => a.fecha.localeCompare(b.fecha));
    const neto = porTipo.entradas + porTipo.salidas + porTipo.ajustes + porTipo.cambios;

    const resultado = {
      desde: fechaDesde || '',
      hasta: fechaHasta || '',
      total_movimientos: totalMovimientos,
      por_tipo: porTipo,
      neto,
      por_dia: porDia
    };

    // Si el filtro corresponde a un único artículo (o caso (a) artículo exacto), añadir saldo al principio y al final del periodo
    const articulosUnicos = articuloExacto
      ? [articuloExacto]
      : Array.from(new Set(filtradosTexto.map(m => _agenteHerrNorm_(m.codigo_articulo)).filter(Boolean)));
    if (articulosUnicos.length === 1) {
      const artUnico = articulosUnicos[0];
      let saldoInicial = 0;
      let saldoFinal = 0;
      for (const m of confirmados) {
        if (_agenteHerrNorm_(m.codigo_articulo) !== artUnico) continue;
        const f = fechaOpMov(m);
        const delta = deltaMov(m);
        if (fechaDesde && f && f < fechaDesde) {
          saldoInicial += delta;
        }
        if (!fechaHasta || (f && f <= fechaHasta)) {
          saldoFinal += delta;
        }
      }
      resultado.articulo = artUnico;
      resultado.articulo_legible = _agenteNombreLegible_(artUnico);
      resultado.saldo_inicial = saldoInicial;
      resultado.saldo_final = saldoFinal;
    }

    return resultado;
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

  /**
   * 11. descuadre(fecha) — T-056b (solo lectura)
   */
  descuadre(fecha) {
    _agenteExigirSesion_();
    const parsed = _agenteParsearFechaOpcional_(fecha);
    if (!parsed.ok) return { error: parsed.error };
    const fechaObjetivo = parsed.fecha || _agenteHoy_(this.reloj);
    const res = this._descuadre_().analizar(fechaObjetivo) || {};
    const recortarPropuesta = (p) => ({
      tipo: p.tipo || '',
      familia: p.familia || '',
      articulo: p.articulo || '',
      articulo_legible: p.articulo_legible || _agenteNombreLegible_(p.articulo),
      envase: p.envase || '',
      envase_legible: p.envase_legible || _agenteNombreLegible_(p.envase),
      diferencia: Number(p.diferencia !== undefined ? p.diferencia : (p.cajas || 0)),
      deberia: p.deberia !== undefined ? Number(p.deberia) : undefined,
      hay: p.hay !== undefined ? Number(p.hay) : undefined,
      texto: String(p.texto || p.titulo || '').slice(0, 200),
      accion_principal: p.accion_principal || '',
      id_capa: p.id_capa || '',
      referencia: p.id_capa ? `partida:${p.id_capa}` : (p.familia ? `ficha:${p.familia}` : '')
    });
    const confeccion = (Array.isArray(res.confeccion) ? res.confeccion : []).slice(0, 25).map(recortarPropuesta);
    const sinExplicacion = (Array.isArray(res.sin_explicacion) ? res.sin_explicacion : []).slice(0, 25).map(recortarPropuesta);
    const avisos = (Array.isArray(res.avisos) ? res.avisos : []).slice(0, 25).map(a => (
      typeof a === 'string'
        ? { texto: a }
        : {
          tipo: a.tipo || '',
          texto: String(a.texto || a.titulo || a.mensaje || '').slice(0, 200),
          articulo: a.articulo || '',
          envase: a.envase || '',
          cajas: a.cajas !== undefined ? Number(a.cajas) : undefined,
          referencia: a.referencia || (a.familia ? `ficha:${a.familia}` : '')
        }
    ));
    return {
      fecha: res.fecha || fechaObjetivo,
      total_lineas_cuadre: Number(res.total_lineas_cuadre || 0),
      confirmadas: Number(res.confirmadas || 0),
      quedan: Number(res.quedan || 0),
      confeccion,
      sin_explicacion: sinExplicacion,
      avisos,
      resumen_confeccion: res.resumen_confeccion ? String(res.resumen_confeccion.texto || '') : ''
    };
  }

  /**
   * 12. vecinos_albaran(serie, numero) — T-056b (solo lectura)
   */
  vecinosAlbaran(serie, numero) {
    _agenteExigirSesion_();
    let s = typeof serie === 'string' ? serie.trim() : '';
    let n = (typeof numero === 'string' || typeof numero === 'number') ? String(numero).trim() : '';
    if (s && !n && s.indexOf('/') > 0) {
      const partes = s.split('/');
      s = partes[0].trim();
      n = partes.slice(1).join('/').trim();
    }
    if (!s || !n) {
      return { error: 'Indica serie y número del albarán para buscar sus vecinos.' };
    }
    const sNorm = _agenteSinAcentos_(s);
    const numOrden = (val) => {
      const m = String(val === null || val === undefined ? '' : val).match(/\d+/);
      return m ? Number(m[0]) : NaN;
    };
    const objetivoNum = numOrden(n);
    const docs = _agenteLeerSeguro_(() => this.repo.getDocumentos());
    const mismaSerie = docs
      .filter(d => d && _agenteSinAcentos_(d.serie) === sNorm)
      .map(d => ({
        id_documento: String(d.id_documento || '').trim(),
        serie: String(d.serie || '').trim(),
        numero: String(d.numero || '').trim(),
        _num: numOrden(d.numero),
        tipo_documento: String(d.tipo_documento || '').trim(),
        fecha_documento: _agenteFechaNorm_(d.fecha_documento),
        dia_carga: _agenteFechaNorm_(d.dia_carga) || _agenteFechaNorm_(d.fecha_documento),
        entidad: String(d.entidad_nombre || '').trim(),
        estado: String(d.estado_proceso || '').trim(),
        total_cajas: Number(d.total_cajas || 0),
        referencia: `doc:${String(d.serie || '').trim()}/${String(d.numero || '').trim()}`
      }))
      .sort((a, b) => {
        if (Number.isFinite(a._num) && Number.isFinite(b._num) && a._num !== b._num) {
          return a._num - b._num;
        }
        return a.numero.localeCompare(b.numero);
      });

    if (mismaSerie.length === 0) {
      return { error: `No hay documentos en la serie «${s}».` };
    }

    const limpiar = (item) => {
      if (!item) return null;
      const copia = Object.assign({}, item);
      delete copia._num;
      return copia;
    };

    const nNorm = _agenteSinAcentos_(n);
    let idx = mismaSerie.findIndex(d => _agenteSinAcentos_(d.numero) === nNorm || (Number.isFinite(objetivoNum) && d._num === objetivoNum));
    let objetivo = null;
    let anteriores = [];
    let posteriores = [];

    if (idx >= 0) {
      objetivo = limpiar(mismaSerie[idx]);
      anteriores = mismaSerie.slice(Math.max(0, idx - 2), idx).map(limpiar);
      posteriores = mismaSerie.slice(idx + 1, idx + 3).map(limpiar);
    } else if (Number.isFinite(objetivoNum)) {
      anteriores = mismaSerie.filter(d => Number.isFinite(d._num) && d._num < objetivoNum).slice(-2).map(limpiar);
      posteriores = mismaSerie.filter(d => Number.isFinite(d._num) && d._num > objetivoNum).slice(0, 2).map(limpiar);
    }

    return {
      serie: mismaSerie[0].serie,
      numero: n,
      encontrado: Boolean(objetivo),
      objetivo,
      anteriores,
      posteriores
    };
  }

  /**
   * 13. cobertura_entrega(fecha) — T-056b (solo lectura)
   */
  coberturaEntrega(fecha) {
    _agenteExigirSesion_();
    const parsed = _agenteParsearFechaOpcional_(fecha);
    if (!parsed.ok) return { error: parsed.error };
    const fechaBase = parsed.fecha || _agenteHoy_(this.reloj);
    const manana = _agenteHerrSumarDias_(fechaBase, 1);
    const pasado = _agenteHerrSumarDias_(fechaBase, 2);

    let clientes = [];
    if (this.propertiesService && typeof this.propertiesService.getProperty === 'function') {
      try {
        const raw = this.propertiesService.getProperty('CLIENTES_FECHA_ENTREGA');
        if (raw && String(raw).trim() !== '') {
          const parsedProp = JSON.parse(raw);
          if (Array.isArray(parsedProp)) {
            clientes = parsedProp.map(x => String(x || '').trim()).filter(Boolean);
          } else {
            clientes = String(raw).split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
          }
        }
      } catch (e) {
        try {
          const rawFallback = this.propertiesService.getProperty('CLIENTES_FECHA_ENTREGA');
          clientes = String(rawFallback || '').split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
        } catch (e2) {
          clientes = [];
        }
      }
    }

    const docs = _agenteLeerSeguro_(() => this.repo.getDocumentos()).filter(d => {
      if (!d) return false;
      const tipo = String(d.tipo_documento || '').trim().toUpperCase();
      return tipo === 'SALIDA' || tipo === 'VENTA';
    });

    const detalle = [];
    const avisos = [];
    for (const cliente of clientes) {
      const cliNorm = _agenteSinAcentos_(cliente);
      const delCliente = docs.filter(d => _agenteSinAcentos_(d.entidad_nombre).includes(cliNorm));
      const docsManana = delCliente.filter(d => _agenteFechaNorm_(d.fecha_documento) === manana);
      const docsPasado = delCliente.filter(d => _agenteFechaNorm_(d.fecha_documento) === pasado);
      const faltaManana = docsManana.length === 0;
      const faltaPasado = docsPasado.length === 0;
      let aviso = '';
      if (faltaManana && faltaPasado) {
        aviso = `Sin albaranes de ${cliente} para mañana (${manana}) ni pasado (${pasado}). ¿Has exportado hasta pasado mañana?`;
      } else if (faltaPasado) {
        aviso = `Sin albaranes de ${cliente} para pasado (${pasado}). ¿Has exportado hasta pasado mañana?`;
      } else if (faltaManana) {
        aviso = `Sin albaranes de ${cliente} para mañana (${manana}). ¿Has exportado hasta pasado mañana?`;
      }
      if (aviso) avisos.push(aviso);
      detalle.push({
        cliente,
        albaranes_manana: docsManana.length,
        albaranes_pasado: docsPasado.length,
        referencias_manana: docsManana.slice(0, 5).map(d => `doc:${d.serie}/${d.numero}`),
        referencias_pasado: docsPasado.slice(0, 5).map(d => `doc:${d.serie}/${d.numero}`),
        aviso
      });
    }

    return {
      fecha: fechaBase,
      manana,
      pasado,
      clientes_configurados: clientes.length,
      clientes: detalle,
      avisos
    };
  }

  /**
   * 14. novedades_catalogo(fecha) — T-056b (solo lectura)
   */
  novedadesCatalogo(fecha) {
    _agenteExigirSesion_();
    const parsed = _agenteParsearFechaOpcional_(fecha);
    if (!parsed.ok) return { error: parsed.error };
    const fechaObjetivo = parsed.fecha || _agenteHoy_(this.reloj);

    const primeraVista = new Map();
    const registrar = (artRaw, envRaw, fechaRaw, ref) => {
      const art = _agenteHerrNorm_(artRaw);
      const env = _agenteHerrNorm_(envRaw);
      const f = _agenteFechaNorm_(fechaRaw);
      if (!art || !env || !f) return;
      const clave = `${art}|${env}`;
      const prev = primeraVista.get(clave);
      if (!prev || f < prev.primera_fecha) {
        primeraVista.set(clave, { articulo: art, envase: env, primera_fecha: f, referencia: ref || '' });
      }
    };

    const movs = _agenteLeerSeguro_(() => this.repo.getMovimientos());
    for (const m of movs) {
      if (!m) continue;
      registrar(m.codigo_articulo, m.codigo_envase, m.fecha_negocio || m.fecha_hora, m.id_documento_ref ? String(m.id_documento_ref) : '');
    }
    const pends = _agenteLeerSeguro_(() => this.repo.getPendientes());
    for (const p of pends) {
      if (!p) continue;
      const ref = (p.serie && p.numero) ? `doc:${p.serie}/${p.numero}` : '';
      registrar(p.articulo, p.envase, p.fecha_negocio || p.fecha_alta, ref);
    }

    let recetasActivas = [];
    try {
      recetasActivas = this._recetas_().listar({ soloActivas: true }) || [];
    } catch (e) {
      recetasActivas = [];
    }
    const clavesConReceta = new Map();
    for (const r of recetasActivas) {
      if (!r) continue;
      const kDest = `${_agenteHerrNorm_(r.destino_articulo)}|${_agenteHerrNorm_(r.destino_envase)}`;
      if (kDest !== '|') clavesConReceta.set(kDest, String(r.id_receta || ''));
    }

    const catSvc = this._catalogo_();
    const novedades = [];
    for (const item of primeraVista.values()) {
      if (item.primera_fecha !== fechaObjetivo) continue;
      let seguimiento = '';
      let grupo = '';
      let tieneDecision = false;
      if (catSvc && typeof catSvc.clasificar === 'function') {
        try {
          const cl = catSvc.clasificar(item.articulo, item.envase) || {};
          seguimiento = String(cl.seguimiento || cl.SEGUIMIENTO || '').trim();
          grupo = String(cl.grupo || cl.FAMILIA || cl.familia || '').trim();
          tieneDecision = Boolean(seguimiento && seguimiento.toUpperCase() !== 'PENDIENTE' && seguimiento.toUpperCase() !== 'SIN_CLASIFICAR');
        } catch (e) {}
      }
      const clave = `${item.articulo}|${item.envase}`;
      const idReceta = clavesConReceta.get(clave) || '';
      novedades.push({
        articulo: item.articulo,
        articulo_legible: _agenteNombreLegible_(item.articulo),
        envase: item.envase,
        envase_legible: _agenteNombreLegible_(item.envase),
        primera_fecha: item.primera_fecha,
        seguimiento: seguimiento || 'SIN_DECISION',
        grupo,
        tiene_decision_catalogo: tieneDecision,
        tiene_receta: Boolean(idReceta),
        id_receta: idReceta,
        referencia: idReceta ? `receta:${idReceta}` : (grupo ? `ficha:${grupo}` : item.referencia)
      });
    }

    return {
      fecha: fechaObjetivo,
      total: novedades.length,
      novedades: novedades.slice(0, 40)
    };
  }

  /**
   * 15. entregar_revision(hallazgos) — T-056b (valida formato de entrega estructurada)
   */
  entregarRevision(hallazgos) {
    _agenteExigirSesion_();
    const validarFn = typeof validarHallazgosRevision_ === 'function'
      ? validarHallazgosRevision_
      : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.nucleo ? AGENTE_HERR_MODS_NODE_.nucleo.validarHallazgosRevision_ : null);
    if (!validarFn) {
      return { ok: true, hallazgos: [], descartados: 0 };
    }
    const validado = validarFn(hallazgos);
    return {
      ok: true,
      hallazgos: validado.hallazgos,
      descartados: validado.descartados
    };
  }

  _contextoOrden_(rolMinimo) {
    _agenteExigirSesion_();
    const usuario = _agenteHerrUsuarioActual_();
    const rol = _agenteHerrRolActual_();
    if (!_agenteHerrRolAlcanza_(rol, rolMinimo)) {
      return {
        permitido: false,
        error: rolMinimo === 'ADMIN'
          ? 'Operación reservada al administrador: solo el propietario puede preparar un cambio de día de carga.'
          : 'Permiso denegado: tu perfil no puede preparar órdenes.'
      };
    }
    return { permitido: true, usuario, rol };
  }

  /**
   * 16. preparar_cambio(args) — T-056b (solo escribe en ORDENES_IA)
   */
  prepararCambio(args) {
    const ctx = this._contextoOrden_('ENCARGADO');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararCambio(args, ctx);
  }

  /**
   * 17. preparar_ajuste(args) — T-056b (solo escribe en ORDENES_IA)
   */
  prepararAjuste(args) {
    const ctx = this._contextoOrden_('ENCARGADO');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararAjuste(args, ctx);
  }

  /**
   * 18. preparar_anular(args) — T-056b (solo escribe en ORDENES_IA)
   */
  prepararAnular(args) {
    const ctx = this._contextoOrden_('ENCARGADO');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararAnular(args, ctx);
  }

  /**
   * 19. preparar_dia_carga(args) — T-056b (solo ADMIN; solo escribe en ORDENES_IA)
   */
  prepararDiaCarga(args) {
    const ctx = this._contextoOrden_('ADMIN');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararDiaCarga(args, ctx);
  }

  /**
   * 21. preparar_equivalencia(args) — T-067 (solo ADMIN; solo escribe en ORDENES_IA)
   */
  prepararEquivalencia(args) {
    const ctx = this._contextoOrden_('ADMIN');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararEquivalencia(args, ctx);
  }

  /**
   * 22. preparar_receta(args) — T-067 (solo ADMIN; solo escribe en ORDENES_IA)
   */
  prepararReceta(args) {
    const ctx = this._contextoOrden_('ADMIN');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararReceta(args, ctx);
  }

  /**
   * 23. preparar_no_seguir(args) — T-067 (solo ADMIN; solo escribe en ORDENES_IA)
   */
  prepararNoSeguir(args) {
    const ctx = this._contextoOrden_('ADMIN');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararNoSeguir(args, ctx);
  }

  /**
   * 24. preparar_saldar_deudas(args) — T-067 (ENCARGADO o ADMIN; solo escribe en ORDENES_IA)
   */
  prepararSaldarDeudas(args) {
    const ctx = this._contextoOrden_('ENCARGADO');
    if (!ctx.permitido) return { error: ctx.error };
    return this._ordenes_().prepararSaldarDeudas(args, ctx);
  }

  _leerClavesDescartadasRevisiones_() {
    const claves = new Set();
    try {
      const ss = this.repo.getSpreadsheet();
      if (!ss || !ss.getSheetByName('REVISIONES_IA')) return claves;
      const filas = this.repo.readTable('REVISIONES_IA') || [];
      for (const fila of filas) {
        if (!fila) continue;
        const esMarcadorDescarte = String(fila.modelo || '').trim().toUpperCase() === 'DESCARTADO';
        let items = [];
        try {
          const parsed = typeof fila.hallazgos === 'string' ? JSON.parse(fila.hallazgos || '[]') : fila.hallazgos;
          if (Array.isArray(parsed)) items = parsed;
        } catch (e) {
          items = [];
        }
        for (const it of items) {
          if (!it || typeof it !== 'object') continue;
          if (!esMarcadorDescarte && it.descartado !== true) continue;
          const tipo = String(it.tipo || '').trim().toUpperCase();
          const art = _agenteHerrNorm_(it.articulo);
          const env = _agenteHerrNorm_(it.envase);
          const envDest = _agenteHerrNorm_(it.envase_destino);
          if (it.clave_descarte) claves.add(String(it.clave_descarte).trim().toUpperCase());
          if (tipo && art) {
            claves.add(`${tipo}|${art}|${env}`);
            if (envDest) claves.add(`${tipo}|${art}|${envDest}`);
            if (!env && !envDest) claves.add(`${tipo}|${art}|`);
          } else if (tipo) {
            claves.add(`${tipo}||`);
          }
        }
      }
    } catch (e) {}
    return claves;
  }

  _estaHallazgoDescartado_(clavesSet, tipo, art, env, extraClave) {
    if (!clavesSet || clavesSet.size === 0) return false;
    const t = String(tipo || '').trim().toUpperCase();
    const a = _agenteHerrNorm_(art);
    const e = _agenteHerrNorm_(env);
    if (extraClave && clavesSet.has(String(extraClave).trim().toUpperCase())) return true;
    if (clavesSet.has(`${t}|${a}|${e}`)) return true;
    if (clavesSet.has(`${t}|${a}|`)) return true;
    return false;
  }

  descartarHallazgo(args = {}) {
    const ctx = this._contextoOrden_('ENCARGADO');
    if (!ctx.permitido) return { error: ctx.error };
    const p = args && typeof args === 'object' ? args : {};
    const tipo = String(p.tipo || '').trim().toUpperCase();
    const art = _agenteHerrNorm_(p.articulo);
    const env = _agenteHerrNorm_(p.envase || p.envase_destino || '');
    const motivo = String(p.motivo || 'Descartado por usuario').trim().slice(0, 240);
    if (!tipo) return { error: 'Se requiere tipo de hallazgo para descartar.' };
    if (!art && tipo !== 'DEUDA_COMPENSABLE') {
      return { error: 'Se requiere artículo del hallazgo para descartar.' };
    }
    const clave = String(p.clave_descarte || `${tipo}|${art}|${env}`).trim().toUpperCase();
    const ahoraDate = this.reloj
      ? (typeof this.reloj === 'function' ? new Date(this.reloj()) : new Date(this.reloj))
      : new Date();
    const ahoraIso = !isNaN(ahoraDate.getTime()) ? ahoraDate.toISOString() : new Date().toISOString();
    const fechaIso = _agenteFechaNorm_(p.fecha) || _agenteHoy_(this.reloj);

    const registro = [{
      tipo,
      articulo: art,
      envase: env,
      clave_descarte: clave,
      motivo,
      descartado: true
    }];

    const escribir = () => {
      const ss = this.repo.getSpreadsheet();
      if (ss && !ss.getSheetByName('REVISIONES_IA')) {
        const schema = (typeof SCHEMA_DEFINITIONS !== 'undefined' && SCHEMA_DEFINITIONS.REVISIONES_IA)
          ? SCHEMA_DEFINITIONS.REVISIONES_IA
          : (AGENTE_HERR_MODS_NODE_ && AGENTE_HERR_MODS_NODE_.repo && AGENTE_HERR_MODS_NODE_.repo.SCHEMA_DEFINITIONS
            ? AGENTE_HERR_MODS_NODE_.repo.SCHEMA_DEFINITIONS.REVISIONES_IA
            : ['fecha', 'fecha_hora', 'usuario', 'modelo', 'hallazgos', 'descartados', 'coste_usd', 'error']);
        const sh = ss.insertSheet('REVISIONES_IA');
        sh.getRange(1, 1, 1, schema.length).setValues([schema]);
        if (typeof sh.setFrozenRows === 'function') sh.setFrozenRows(1);
      }
      this.repo.appendRecords('REVISIONES_IA', [{
        fecha: fechaIso,
        fecha_hora: ahoraIso,
        usuario: ctx.usuario,
        modelo: 'DESCARTADO',
        hallazgos: JSON.stringify(registro),
        descartados: 1,
        coste_usd: 0,
        error: ''
      }]);
    };

    const lockSvc = this.lockService;
    const lock = lockSvc && typeof lockSvc.getScriptLock === 'function'
      ? lockSvc.getScriptLock()
      : (lockSvc && typeof lockSvc.waitLock === 'function' ? lockSvc : null);
    let adquirido = false;
    if (lock && typeof lock.waitLock === 'function') {
      lock.waitLock(30000);
      adquirido = true;
    }
    try {
      escribir();
    } finally {
      if (adquirido && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }

    return {
      ok: true,
      descartado: true,
      tipo,
      articulo: art,
      envase: env,
      clave_descarte: clave
    };
  }

  /**
   * 14b. candidatos_correccion(fecha) — T-067 (solo lectura, detección determinista en servidor)
   * Detecta: ENVASE_CRUZADO, SIN_ENTRADAS y DEUDA_COMPENSABLE.
   */
  candidatosCorreccion(fecha) {
    _agenteExigirSesion_();
    const parsed = _agenteParsearFechaOpcional_(fecha, this.reloj);
    if (!parsed.ok) return { error: parsed.error };
    const fechaObjetivo = parsed.fecha || _agenteHoy_(this.reloj);
    const fechaHace30 = _agenteHerrSumarDias_(fechaObjetivo, -30);

    const descartadas = this._leerClavesDescartadasRevisiones_();
    const capas = _agenteLeerSeguro_(() => this.repo.getCapasFifo());
    const stockRows = _agenteLeerSeguro_(() => this.repo.getStockActual());
    const movs = _agenteLeerSeguro_(() => this.repo.getMovimientos());
    const deudas = _agenteLeerSeguro_(() => this.repo.getConfeccionesPendientes());
    const pends = _agenteLeerSeguro_(() => this.repo.getPendientes());
    const docs = _agenteLeerSeguro_(() => this.repo.getDocumentos());

    const recetasActivas = (() => {
      try { return this._recetas_().listar({ soloActivas: true }) || []; }
      catch (e) { return []; }
    })();

    // 1. Mapa de stock vivo por artículo -> envase -> info
    const stockPorArt = new Map();
    const stockTotalArt = new Map();
    const agregarStock = (artRaw, envRaw, cajasRaw, fechaRaw) => {
      const art = _agenteHerrNorm_(artRaw);
      const env = _agenteHerrNorm_(envRaw);
      const cj = Number(cajasRaw || 0);
      if (!art || !env || cj <= 0) return;
      if (!stockPorArt.has(art)) stockPorArt.set(art, new Map());
      const mEnv = stockPorArt.get(art);
      if (!mEnv.has(env)) mEnv.set(env, { cajas: 0, fechas: new Set() });
      const info = mEnv.get(env);
      info.cajas += cj;
      const f = _agenteFechaNorm_(fechaRaw);
      if (f) info.fechas.add(f);
      stockTotalArt.set(art, (stockTotalArt.get(art) || 0) + cj);
    };

    const tieneCapas = capas.some(c => c && String(c.estado_capa || 'ACTIVA').toUpperCase() === 'ACTIVA' && Number(c.cajas_restantes || 0) > 0);
    if (tieneCapas) {
      for (const c of capas) {
        if (!c || String(c.estado_capa || 'ACTIVA').toUpperCase() !== 'ACTIVA') continue;
        agregarStock(c.codigo_articulo, c.codigo_envase, c.cajas_restantes, c.fecha_capa);
      }
    } else {
      for (const s of stockRows) {
        if (!s) continue;
        agregarStock(s.codigo_articulo, s.codigo_envase, s.cajas_actuales, s.ultima_actualizacion);
      }
    }

    const candidatos = [];

    // Helper recetas entre (art, envA) y (art, envB)
    const existeRecetaEntre = (art, envA, envB) => {
      return recetasActivas.some(r => {
        if (!r || !r.activa) return false;
        const dA = _agenteHerrNorm_(r.destino_articulo);
        const dE = _agenteHerrNorm_(r.destino_envase);
        const origs = Array.isArray(r.origenes) ? r.origenes : [];
        const enlaza = (a1, e1, a2, e2) => dA === a1 && dE === e1 && origs.some(o => (
          o && _agenteHerrNorm_(o.articulo) === a2 && (!_agenteHerrNorm_(o.envase) || _agenteHerrNorm_(o.envase) === e2)
        ));
        return enlaza(art, envA, art, envB) || enlaza(art, envB, art, envA);
      });
    };

    // 2. Regla A: ENVASE_CRUZADO
    // Acumular deudas abiertas y ventas pendientes por falta de stock por (art, envase)
    const faltantesPorClave = new Map();
    const addFaltante = (artRaw, envRaw, cajasRaw, fechaRaw, docRefRaw) => {
      const art = _agenteHerrNorm_(artRaw);
      const env = _agenteHerrNorm_(envRaw);
      const cj = Math.abs(Number(cajasRaw || 0));
      if (!art || !env || cj <= 0) return;
      const clave = `${art}|${env}`;
      if (!faltantesPorClave.has(clave)) {
        faltantesPorClave.set(clave, {
          articulo: art,
          envase: env,
          cajas: 0,
          fechas: new Set(),
          albaranes: new Set()
        });
      }
      const item = faltantesPorClave.get(clave);
      item.cajas += cj;
      const f = _agenteFechaNorm_(fechaRaw);
      if (f) item.fechas.add(f);
      const ref = String(docRefRaw || '').trim();
      if (ref) item.albaranes.add(ref);
    };

    for (const d of deudas) {
      if (!d || String(d.estado || '').trim().toUpperCase() !== 'DEUDA') continue;
      addFaltante(d.destino_articulo, d.destino_envase, d.cajas, d.fecha, d.documento_ref);
    }
    for (const p of pends) {
      if (!p || String(p.estado || 'PENDIENTE').trim().toUpperCase() !== 'PENDIENTE') continue;
      const mot = String(p.motivo || p.tipo_pendiente || '').toUpperCase();
      if (mot.includes('SEGUIMIENTO')) continue;
      const ref = (p.serie && p.numero) ? `${String(p.serie).trim()}/${String(p.numero).trim()}` : '';
      addFaltante(p.articulo, p.envase, p.cajas, p.fecha_negocio, ref);
    }

    for (const falt of faltantesPorClave.values()) {
      const envsConStock = stockPorArt.get(falt.articulo);
      if (!envsConStock) continue;
      for (const [envStock, infoStock] of envsConStock.entries()) {
        if (envStock === falt.envase || infoStock.cajas <= 0) continue;
        if (existeRecetaEntre(falt.articulo, falt.envase, envStock)) continue;
        const claveDesc = `ENVASE_CRUZADO|${falt.articulo}|${falt.envase}`;
        if (this._estaHallazgoDescartado_(descartadas, 'ENVASE_CRUZADO', falt.articulo, falt.envase, claveDesc)) continue;

        const fechasOrdenadas = Array.from(falt.fechas).sort();
        const minFecha = fechasOrdenadas[0] || fechaObjetivo;
        const albaranesLista = Array.from(falt.albaranes);
        const artLeg = _agenteNombreLegible_(falt.articulo);
        const envDeudaLeg = _agenteNombreLegible_(falt.envase);
        const envStockLeg = _agenteNombreLegible_(envStock);
        const ddmm = `${minFecha.slice(8, 10)}/${minFecha.slice(5, 7)}`;
        const fuentes = albaranesLista.slice(0, 3).map(a => `doc:${a}`);

        candidatos.push({
          tipo: 'ENVASE_CRUZADO',
          gravedad: 'ALTA',
          articulo: falt.articulo,
          envase: falt.envase,
          envase_origen: envStock,
          envase_destino: falt.envase,
          desde: minFecha,
          clave_descarte: claveDesc,
          propone: 'preparar_equivalencia',
          titulo: `Envase cruzado: ${artLeg} (${envDeudaLeg} vs ${envStockLeg})`.slice(0, 90),
          detalle: `${falt.cajas} cj con deuda/sin stock en ${envDeudaLeg} desde ${ddmm} (${albaranesLista.join(', ') || 'sin ref.'}) y hay ${infoStock.cajas} cj en ${envStockLeg}. ¿Te preparo la equivalencia?`.slice(0, 400),
          pruebas: {
            albaranes: albaranesLista,
            cajas: falt.cajas,
            cajas_deuda: falt.cajas,
            cajas_stock: infoStock.cajas,
            fechas: fechasOrdenadas,
            envase_origen: envStock,
            envase_destino: falt.envase
          },
          fuentes,
          orden_sugerida: `Pon equivalencia en ${artLeg} de ${envStockLeg} a ${envDeudaLeg} desde ${minFecha}`
        });
      }
    }

    // 3. Regla B: SIN_ENTRADAS (últimos 30 días, seguido, con ventas pero 0 entradas y 0 stock)
    const entradasRecientesArt = new Map();
    const ventasRecientesPorComb = new Map();

    const registrarVenta30 = (artRaw, envRaw, cajasRaw, fechaRaw, docRefRaw) => {
      const art = _agenteHerrNorm_(artRaw);
      const env = _agenteHerrNorm_(envRaw);
      const f = _agenteFechaNorm_(fechaRaw);
      const cj = Math.abs(Number(cajasRaw || 0));
      if (!art || !env || !f || cj <= 0) return;
      if (f < fechaHace30 || f > fechaObjetivo) return;
      const clave = `${art}|${env}`;
      if (!ventasRecientesPorComb.has(clave)) {
        ventasRecientesPorComb.set(clave, {
          articulo: art,
          envase: env,
          cajas: 0,
          fechas: new Set(),
          albaranes: new Set()
        });
      }
      const reg = ventasRecientesPorComb.get(clave);
      reg.cajas += cj;
      reg.fechas.add(f);
      if (docRefRaw) reg.albaranes.add(String(docRefRaw).trim());
    };

    for (const m of movs) {
      if (!m || String(m.estado || 'CONFIRMADO').toUpperCase() !== 'CONFIRMADO') continue;
      const f = _agenteFechaNorm_(m.fecha_negocio || m.fecha_hora);
      if (!f || f < fechaHace30 || f > fechaObjetivo) continue;
      const art = _agenteHerrNorm_(m.codigo_articulo);
      const tipoMov = String(m.tipo_movimiento || '').toUpperCase();
      if (!art) continue;
      if (tipoMov === 'ENTRADA' || tipoMov === 'STOCK_INICIAL' || (tipoMov === 'REPROCESO' && Number(m.signo || 0) > 0)) {
        entradasRecientesArt.set(art, (entradasRecientesArt.get(art) || 0) + Math.abs(Number(m.cajas || 0)));
      } else if (tipoMov === 'SALIDA') {
        const ref = m.documento_ref || (() => {
          const doc = docs.find(d => d && String(d.id_documento || '') === String(m.id_documento_ref || ''));
          return doc ? `${doc.serie || ''}/${doc.numero || ''}` : (m.id_documento_ref || '');
        })();
        registrarVenta30(art, m.codigo_envase, m.cajas, f, ref);
      }
    }
    for (const d of deudas) {
      if (!d || String(d.estado || '').trim().toUpperCase() !== 'DEUDA') continue;
      registrarVenta30(d.destino_articulo, d.destino_envase, d.cajas, d.fecha, d.documento_ref);
    }
    for (const p of pends) {
      if (!p || String(p.estado || 'PENDIENTE').trim().toUpperCase() !== 'PENDIENTE') continue;
      const mot = String(p.motivo || p.tipo_pendiente || '').toUpperCase();
      if (mot.includes('SEGUIMIENTO')) continue;
      const ref = (p.serie && p.numero) ? `${String(p.serie).trim()}/${String(p.numero).trim()}` : '';
      registrarVenta30(p.articulo, p.envase, p.cajas, p.fecha_negocio, ref);
    }

    const catSvc = this._catalogo_();
    for (const v of ventasRecientesPorComb.values()) {
      if ((stockTotalArt.get(v.articulo) || 0) > 0) continue;
      if ((entradasRecientesArt.get(v.articulo) || 0) > 0) continue;
      let esSeguido = true;
      if (catSvc && typeof catSvc.clasificar === 'function') {
        try {
          const cl = catSvc.clasificar(v.articulo, v.envase) || {};
          esSeguido = cl.seguimiento !== false;
        } catch (e) {}
      }
      if (!esSeguido) continue;
      const claveDesc = `SIN_ENTRADAS|${v.articulo}|${v.envase}`;
      if (this._estaHallazgoDescartado_(descartadas, 'SIN_ENTRADAS', v.articulo, v.envase, claveDesc)) continue;

      const fechasOrd = Array.from(v.fechas).sort();
      const albaranesLista = Array.from(v.albaranes);
      const artLeg = _agenteNombreLegible_(v.articulo);
      const envLeg = _agenteNombreLegible_(v.envase);
      const ultFecha = fechasOrd[fechasOrd.length - 1] || fechaObjetivo;
      const ddmm = `${ultFecha.slice(8, 10)}/${ultFecha.slice(5, 7)}`;

      candidatos.push({
        tipo: 'SIN_ENTRADAS',
        gravedad: 'MEDIA',
        articulo: v.articulo,
        envase: v.envase,
        clave_descarte: claveDesc,
        propone: 'preparar_no_seguir',
        titulo: `Sin entradas en 30 días: ${artLeg} · ${envLeg}`.slice(0, 90),
        detalle: `Ventas de ${v.cajas} cj (${albaranesLista.join(', ') || ddmm}) sin ninguna entrada ni stock en los últimos 30 días. ¿Lo dejamos de seguir?`.slice(0, 400),
        pruebas: {
          albaranes: albaranesLista,
          cajas: v.cajas,
          fechas: fechasOrd
        },
        fuentes: albaranesLista.slice(0, 3).map(a => `doc:${a}`),
        orden_sugerida: `Deja de seguir ${v.articulo} (${v.envase})`
      });
    }

    // 4. Regla C: DEUDA_COMPENSABLE (conciliarDeudas simular:true saldaría deudas abiertas)
    const abiertasAntes = deudas.filter(d => d && String(d.estado || '').trim().toUpperCase() === 'DEUDA');
    if (abiertasAntes.length > 0) {
      try {
        const simRes = this._recetas_().conciliarDeudas({ simular: true });
        if (simRes && (Number(simRes.deudas_saldadas || 0) > 0 || Number(simRes.deudas_parciales || 0) > 0)) {
          const despuesIdsRestantes = new Map(
            (Array.isArray(simRes.deudas_abiertas) ? simRes.deudas_abiertas : [])
              .map(d => [String(d.id || ''), Number(d.cajas || 0)])
          );
          const compensables = [];
          for (const d of abiertasAntes) {
            const idD = String(d.id || '');
            const cjAntes = Math.abs(Number(d.cajas || 0));
            const cjDesp = despuesIdsRestantes.has(idD) ? despuesIdsRestantes.get(idD) : 0;
            if (cjDesp < cjAntes) {
              const artD = _agenteHerrNorm_(d.destino_articulo);
              const envD = _agenteHerrNorm_(d.destino_envase);
              if (!this._estaHallazgoDescartado_(descartadas, 'DEUDA_COMPENSABLE', artD, envD, `DEUDA_COMPENSABLE|${artD}|${envD}`)) {
                compensables.push({
                  id: idD,
                  articulo: artD,
                  envase: envD,
                  cajas: cjAntes - cjDesp,
                  fecha: _agenteFechaNorm_(d.fecha),
                  documento_ref: String(d.documento_ref || '').trim()
                });
              }
            }
          }
          if (compensables.length > 0) {
            const prin = compensables[0];
            const totalCjComp = compensables.reduce((s, c) => s + c.cajas, 0);
            const albs = Array.from(new Set(compensables.map(c => c.documento_ref).filter(Boolean)));
            const fchs = Array.from(new Set(compensables.map(c => c.fecha).filter(Boolean))).sort();
            const claveDesc = `DEUDA_COMPENSABLE|${prin.articulo}|${prin.envase}`;
            if (!this._estaHallazgoDescartado_(descartadas, 'DEUDA_COMPENSABLE', prin.articulo, prin.envase, claveDesc)) {
              candidatos.push({
                tipo: 'DEUDA_COMPENSABLE',
                gravedad: 'MEDIA',
                articulo: prin.articulo,
                envase: prin.envase,
                desde: fchs[0] || '',
                clave_descarte: claveDesc,
                propone: 'preparar_saldar_deudas',
                titulo: `${compensables.length} ${compensables.length === 1 ? 'deuda ya tiene' : 'deudas ya tienen'} stock/receta para saldarse`.slice(0, 90),
                detalle: `Se pueden saldar ${totalCjComp} cj (${albs.join(', ') || fchs.join(', ')}) con el stock y recetas actuales. ¿Te preparo el saldado?`.slice(0, 400),
                pruebas: {
                  albaranes: albs,
                  cajas: totalCjComp,
                  fechas: fchs,
                  deudas_saldadas: Number(simRes.deudas_saldadas || 0)
                },
                fuentes: albs.slice(0, 3).map(a => `doc:${a}`),
                orden_sugerida: 'Salda las deudas abiertas que ya tienen origen'
              });
            }
          }
        }
      } catch (e) {}
    }

    return {
      fecha: fechaObjetivo,
      total: candidatos.length,
      candidatos
    };
  }

  /**
   * 20. fiabilidad(dias?) — T-060 (solo lectura)
   */
  fiabilidad(dias) {
    _agenteExigirSesion_();
    const res = this._fiabilidad_().obtenerFiabilidad({ dias });
    return {
      racha: res.racha,
      umbrales: res.umbrales,
      dias: res.dias,
      noches: (res.noches || []).map(n => ({
        fecha: n.fecha,
        cumple: Boolean(n.cumple),
        pct: n.pct,
        cajas_contadas: n.cajas_contadas,
        cajas_diferencia: n.cajas_diferencia,
        pendientes_viejos: n.pendientes_viejos,
        duracion_cierre_min: n.duracion_cierre_min,
        familias_con_diferencia: (n.familias || []).filter(f => f.cajas_diferencia > 0).map(f => ({
          familia: f.familia,
          cajas_diferencia: f.cajas_diferencia,
          cajas_sin_causa: f.cajas_sin_causa
        })),
        condiciones: n.condiciones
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
