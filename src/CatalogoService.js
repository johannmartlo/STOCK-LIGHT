/**
 * STOCK-LIGHT — CatalogoService.js
 * Servicio de lectura con caché por ejecución de las 4 hojas del catálogo (D-029).
 */

let _catalogoPuroMod = null;
let _repoModCatalogo = null;

if (typeof require !== 'undefined') {
  try {
    _catalogoPuroMod = require('./Catalogo');
  } catch (e) {
    // Fallback entorno Apps Script V8
  }
  try {
    _repoModCatalogo = require('./Repository');
  } catch (e) {
    // Fallback entorno Apps Script V8
  }
}

function obtenerFuncionesCatalogoPuro_() {
  if (_catalogoPuroMod && typeof _catalogoPuroMod.clasificarCombinacion === 'function') {
    return _catalogoPuroMod;
  }
  return {
    clasificarCombinacion: typeof clasificarCombinacion === 'function' ? clasificarCombinacion : null,
    explicarCombinacion: typeof explicarCombinacion === 'function' ? explicarCombinacion : null,
    cumpleFiltro: typeof cumpleFiltro === 'function' ? cumpleFiltro : null,
    obtenerConfigBajoPedido_: typeof obtenerConfigBajoPedido_ === 'function' ? obtenerConfigBajoPedido_ : null,
    listarReglasBajoPedido_: typeof listarReglasBajoPedido_ === 'function' ? listarReglasBajoPedido_ : null
  };
}

class CatalogoService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository] - Instancia de SheetsRepository
   * @param {Object} [options.config] - Configuración en memoria `{ atributos, reglas, catalogo, agrupaciones }`
   */
  constructor(options = {}) {
    this.repo = options.repository || null;
    this._staticConfig = options.config || null;
    this._configCache = null;
    this._cachedRepoVersion = -1;

    this.clasificar = this.clasificar.bind(this);
    this.explicar = this.explicar.bind(this);
    this.esCombinacionSeguida = this.esCombinacionSeguida.bind(this);
  }

  /**
   * Invalida la caché en memoria para forzar relectura desde el repositorio.
   */
  invalidarCache() {
    this._configCache = null;
    this._cachedRepoVersion = -1;
  }

  /**
   * Obtiene o construye el repositorio de persistencia.
   * @returns {Object|null}
   * @private
   */
  _obtenerRepositorio() {
    if (this.repo) return this.repo;
    const RepoClass = (_repoModCatalogo && _repoModCatalogo.SheetsRepository)
      ? _repoModCatalogo.SheetsRepository
      : (typeof SheetsRepository !== 'undefined' ? SheetsRepository : null);
    if (RepoClass) {
      this.repo = new RepoClass();
    }
    return this.repo;
  }

  /**
   * Devuelve la configuración de las cuatro tablas del catálogo usando caché por ejecución.
   * @returns {{ atributos: Array<Object>, reglas: Array<Object>, catalogo: Array<Object>, agrupaciones: Array<Object> }}
   */
  obtenerConfiguracion() {
    if (this._staticConfig) {
      return {
        atributos: Array.isArray(this._staticConfig.atributos) ? this._staticConfig.atributos : [],
        reglas: Array.isArray(this._staticConfig.reglas) ? this._staticConfig.reglas : [],
        catalogo: Array.isArray(this._staticConfig.catalogo) ? this._staticConfig.catalogo : [],
        agrupaciones: Array.isArray(this._staticConfig.agrupaciones) ? this._staticConfig.agrupaciones : []
      };
    }

    const repo = this._obtenerRepositorio();
    if (!repo) {
      return { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };
    }

    const repoVersion = typeof repo._catalogoVersion === 'number' ? repo._catalogoVersion : 0;
    if (this._configCache && this._cachedRepoVersion === repoVersion) {
      return this._configCache;
    }

    let atributos = [];
    let reglas = [];
    let catalogo = [];
    let agrupaciones = [];

    try {
      atributos = typeof repo.getAtributos === 'function' ? repo.getAtributos() : [];
      reglas = typeof repo.getReglasClasificacion === 'function' ? repo.getReglasClasificacion() : [];
      catalogo = typeof repo.getCatalogo === 'function' ? repo.getCatalogo() : [];
      agrupaciones = typeof repo.getAgrupaciones === 'function' ? repo.getAgrupaciones() : [];
    } catch (e) {
      return { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };
    }

    this._configCache = {
      atributos,
      reglas,
      catalogo,
      agrupaciones
    };
    this._cachedRepoVersion = repoVersion;

    return this._configCache;
  }

  /**
   * Clasifica una combinación artículo + envase.
   * @param {string} articulo
   * @param {string} envase
   * @returns {{ seguimiento: string, atributos: Object, agrupaciones: Object }}
   */
  clasificar(articulo, envase) {
    const fns = obtenerFuncionesCatalogoPuro_();
    const config = this.obtenerConfiguracion();
    return fns.clasificarCombinacion(articulo, envase, config);
  }

  /**
   * Explica la clasificación de una combinación artículo + envase.
   * @param {string} articulo
   * @param {string} envase
   * @returns {{
   *   seguimiento: string,
   *   atributos: Object,
   *   agrupaciones: Object,
   *   origenPorAtributo: Object,
   *   filaPorAgrupacion: Object
   * }}
   */
  explicar(articulo, envase) {
    const fns = obtenerFuncionesCatalogoPuro_();
    const config = this.obtenerConfiguracion();
    return fns.explicarCombinacion(articulo, envase, config);
  }

  /**
   * Determina el estado de seguimiento de la combinación (articulo, envase) en el inventario.
   * Compatible con la firma `(articulo, envase) => 'SEGUIDA' | 'NO_SEGUIDA' | 'PENDIENTE'`
   * que espera `clasificar` de ClasificadorLineas (T-006B).
   * @param {string} articulo
   * @param {string} envase
   * @returns {'SEGUIDA'|'NO_SEGUIDA'|'PENDIENTE'}
   */
  esCombinacionSeguida(articulo, envase) {
    const res = this.clasificar(articulo, envase);
    return (res && res.seguimiento) ? res.seguimiento : 'PENDIENTE';
  }

  /**
   * Indica si una combinación tiene CONFECCION = BAJO_PEDIDO (T-046).
   * @param {string} articulo
   * @param {string} envase
   * @returns {boolean}
   */
  esBajoPedido(articulo, envase) {
    return this.obtenerConfigBajoPedido(articulo, envase).bajoPedido;
  }

  /**
   * Devuelve la configuración bajo pedido y sus orígenes para (articulo, envase) (T-046).
   * @param {string} articulo
   * @param {string} envase
   * @returns {{ bajoPedido: boolean, articulo: string, envase: string, origenes: Array<{articulo: string, envase: string}>, reglaId: string }}
   */
  obtenerConfigBajoPedido(articulo, envase) {
    const fns = obtenerFuncionesCatalogoPuro_();
    const config = this.obtenerConfiguracion();
    if (typeof fns.obtenerConfigBajoPedido_ === 'function') {
      return fns.obtenerConfigBajoPedido_(articulo, envase, config);
    }
    const res = this.clasificar(articulo, envase);
    return {
      bajoPedido: Boolean(res && res.atributos && res.atributos.CONFECCION === 'BAJO_PEDIDO'),
      articulo: String(articulo || ''),
      envase: String(envase || ''),
      origenes: [],
      reglaId: ''
    };
  }

  /**
   * Lista todas las reglas activas CONFECCION = BAJO_PEDIDO (T-046).
   * @returns {Array<{ id: string, articulo: string, envase: string, origenes: Array<{articulo: string, envase: string}> }>}
   */
  listarBajoPedido() {
    const fns = obtenerFuncionesCatalogoPuro_();
    const config = this.obtenerConfiguracion();
    if (typeof fns.listarReglasBajoPedido_ === 'function') {
      return fns.listarReglasBajoPedido_(config);
    }
    return [];
  }

  /**
   * Sugiere familia, tipo, color y si el producto nunca entró (para ofrecer receta o bajo pedido)
   * en el alta guiada de Pendientes (T-055 D1).
   *
   * @param {string} articulo
   * @param {string} envase
   * @returns {Object}
   */
  sugerirAltaProducto(articulo, envase) {
    const repo = this._obtenerRepositorio();
    const artRaw = String(articulo === null || articulo === undefined ? '' : articulo).trim();
    const envRaw = String(envase === null || envase === undefined ? '' : envase).trim();
    const artNorm = _normCatTexto_(artRaw);
    const envNorm = _normCatTexto_(envRaw);
    const artSinTilde = _normSinTildeCat_(artRaw);
    const envSinTilde = _normSinTildeCat_(envRaw);

    const agrupaciones = (repo && typeof repo.getAgrupaciones === 'function') ? (repo.getAgrupaciones() || []) : [];
    const parteLineas = (repo && typeof repo.getParteLineas === 'function') ? (repo.getParteLineas() || []) : [];
    const movimientos = (repo && typeof repo.getMovimientos === 'function') ? (repo.getMovimientos() || []) : [];
    const pendientes = (repo && typeof repo.getPendientes === 'function') ? (repo.getPendientes() || []) : [];
    const recetas = (repo && typeof repo.getRecetas === 'function') ? (repo.getRecetas() || []) : [];

    // Mapa de familias activas y sus tipos
    const familiasMap = new Map();
    const agrupCom = agrupaciones
      .filter(a => a && _esActivoCat_(a.activo !== undefined ? a.activo : a.activa) && _normCatTexto_(a.agrupacion) === 'COMERCIAL')
      .sort((a, b) => (Number(a.orden) || 999) - (Number(b.orden) || 999));

    for (const a of agrupCom) {
      const nombre = String(a.grupo || '').trim();
      if (!nombre) continue;
      const clave = _claveFamiliaCat_(nombre);
      if (!familiasMap.has(clave)) {
        familiasMap.set(clave, {
          nombre,
          orden: Number(a.orden) || 999,
          color: _normalizarHexCat_(a.color) || '',
          tiposMap: new Map()
        });
      }
    }

    const reglasActivas = parteLineas.filter(r => r && _esActivoCat_(r.activo) && String(r.familia || '').trim());
    for (const r of reglasActivas) {
      const fam = String(r.familia || '').trim();
      const claveFam = _claveFamiliaCat_(fam);
      if (!familiasMap.has(claveFam)) {
        familiasMap.set(claveFam, {
          nombre: fam,
          orden: 999,
          color: '',
          tiposMap: new Map()
        });
      }
      const famObj = familiasMap.get(claveFam);
      const tipo = String(r.tipo || '').trim() || String(r.etiqueta || '').trim();
      const color = _normalizarHexCat_(r.color) || '';
      if (tipo) {
        const claveTipo = _normSinTildeCat_(tipo);
        if (!famObj.tiposMap.has(claveTipo)) {
          famObj.tiposMap.set(claveTipo, { tipo, color: color || PALETA_COLORES_V3_CATALOGO_[famObj.tiposMap.size % PALETA_COLORES_V3_CATALOGO_.length] });
        } else if (color && !famObj.tiposMap.get(claveTipo).color) {
          famObj.tiposMap.get(claveTipo).color = color;
        }
      }
    }

    // Buscar mejor coincidencia en PARTE_LINEAS por texto
    let mejor = null;
    let mejorScore = 0;
    for (const r of reglasActivas) {
      const artCont = _normSinTildeCat_(r.articulo_contiene);
      const envCont = _normSinTildeCat_(r.envase_contiene);
      const etq = _normSinTildeCat_(r.etiqueta);
      const tipo = _normSinTildeCat_(r.tipo);
      const fam = _normSinTildeCat_(r.familia);

      let score = 0;
      if (artCont && artSinTilde.includes(artCont)) {
        score += 100 + artCont.length;
        if (envCont && envSinTilde.includes(envCont)) score += 40;
      } else {
        const palabrasClave = [etq, tipo, fam].join(' ').split(/\s+/).filter(w => w.length >= 3 && !PALABRAS_GENERICAS_CAT_.has(w));
        for (const w of palabrasClave) {
          if (artSinTilde.includes(w)) score += 10 + w.length;
        }
      }

      if (score > mejorScore) {
        mejorScore = score;
        mejor = r;
      }
    }

    // Si no hubo coincidencia en PARTE_LINEAS, buscar por nombre de familia en AGRUPACIONES
    let familiaSugerida = mejor ? String(mejor.familia || '').trim() : '';
    let tipoSugerido = mejor ? (String(mejor.tipo || '').trim() || String(mejor.etiqueta || '').trim()) : '';
    let colorSugerido = mejor ? (_normalizarHexCat_(mejor.color) || '') : '';

    if (!familiaSugerida) {
      for (const famObj of familiasMap.values()) {
        const palabras = _normSinTildeCat_(famObj.nombre).split(/\s+/).filter(w => w.length >= 3 && !PALABRAS_GENERICAS_CAT_.has(w));
        if (palabras.some(w => artSinTilde.includes(w))) {
          familiaSugerida = famObj.nombre;
          break;
        }
      }
    }

    // Comprobar si la combinación nunca entró (se vende sin haber entrado nunca)
    const tieneEntrada = movimientos.some(m => (
      m
      && String(m.estado || '').trim().toUpperCase() === 'CONFIRMADO'
      && String(m.tipo_movimiento || '').trim().toUpperCase() === 'ENTRADA'
      && _normCatTexto_(m.codigo_articulo) === artNorm
      && _normCatTexto_(m.codigo_envase) === envNorm
    ));
    const tieneVentaMov = movimientos.some(m => (
      m
      && String(m.estado || '').trim().toUpperCase() === 'CONFIRMADO'
      && String(m.tipo_movimiento || '').trim().toUpperCase() === 'SALIDA'
      && _normCatTexto_(m.codigo_articulo) === artNorm
      && _normCatTexto_(m.codigo_envase) === envNorm
    ));
    const tieneVentaPend = pendientes.some(p => (
      p
      && String(p.estado || '').trim().toUpperCase() === 'PENDIENTE'
      && String(p.tipo_doc || '').trim().toUpperCase() === 'SALIDA'
      && _normCatTexto_(p.articulo) === artNorm
      && _normCatTexto_(p.envase) === envNorm
    ));
    const nuncaEntro = !tieneEntrada && (tieneVentaMov || tieneVentaPend);
    const primeraRecepcion = esPrimeraAparicionRecepcion_(artNorm, movimientos, pendientes);
    const avisoPlantilla = primeraRecepcion
      ? 'Añádelo también a la plantilla del informe de salidas de Hispatec; si no, sus ventas no llegarán a la app'
      : '';
    const opcionesSinEntrada = nuncaEntro
      ? [
        { id: 'RECETA', etiqueta: 'Crear receta' },
        { id: 'BAJO_PEDIDO', etiqueta: 'Marcar como bajo pedido sin origen (preguntará en el cierre)' },
        {
          id: 'FALTA_RECEPCION',
          etiqueta: 'Falta la recepción en Hispatec',
          texto_confirmacion: 'Queda pendiente de la recepción; se salda sola cuando la importes'
        }
      ]
      : [];

    const tieneReceta = recetas.some(r => (
      r
      && _esActivoCat_(r.activa)
      && _normCatTexto_(r.destino_articulo) === artNorm
      && _normCatTexto_(r.destino_envase) === envNorm
    ));

    const familias = Array.from(familiasMap.values())
      .sort((a, b) => (a.orden - b.orden) || a.nombre.localeCompare(b.nombre, 'es'))
      .map(f => ({
        nombre: f.nombre,
        orden: f.orden,
        color: f.color,
        tipos: Array.from(f.tiposMap.values())
      }));

    return {
      articulo: artRaw,
      envase: envRaw,
      familias,
      familia_sugerida: familiaSugerida,
      tipo_sugerido: tipoSugerido,
      color_sugerido: colorSugerido,
      paleta_colores: PALETA_COLORES_V3_CATALOGO_.slice(),
      nunca_entro: nuncaEntro,
      opciones_sin_entrada: opcionesSinEntrada,
      primera_aparicion_recepcion: primeraRecepcion,
      aviso_plantilla: avisoPlantilla,
      tiene_receta: tieneReceta
    };
  }

  /**
   * Indica si la primera aparición registrada de `articulo` corresponde a una recepción (T-079).
   *
   * @param {string} articulo
   * @returns {boolean}
   */
  esPrimeraAparicionRecepcion(articulo) {
    const repo = this._obtenerRepositorio();
    const movimientos = (repo && typeof repo.getMovimientos === 'function') ? (repo.getMovimientos() || []) : [];
    const pendientes = (repo && typeof repo.getPendientes === 'function') ? (repo.getPendientes() || []) : [];
    return esPrimeraAparicionRecepcion_(articulo, movimientos, pendientes);
  }

  /**
   * Garantiza que existe una familia en AGRUPACIONES (agrupación COMERCIAL).
   * Si no existe, la crea con `VARIEDAD=<FAMILIA_NORM>` y asegura el atributo VARIEDAD.
   *
   * @param {string} nombreFamilia
   * @param {Object} [opciones={}]
   * @returns {Object}
   */
  asegurarFamiliaComercial(nombreFamilia, opciones = {}) {
    const repo = this._obtenerRepositorio();
    if (!repo) throw new Error('Repositorio no disponible.');
    const nombre = String(nombreFamilia === null || nombreFamilia === undefined ? '' : nombreFamilia).trim();
    if (!nombre) throw new Error('El nombre de la familia es obligatorio.');

    const normNombre = _normCatTexto_(nombre);
    const existentes = typeof repo.getAgrupaciones === 'function' ? (repo.getAgrupaciones() || []) : [];
    const ya = existentes.find(a => (
      a
      && _esActivoCat_(a.activo !== undefined ? a.activo : a.activa)
      && _normCatTexto_(a.agrupacion) === 'COMERCIAL'
      && _normCatTexto_(a.grupo) === normNombre
    ));
    if (ya) return ya;

    // Asegurar atributo VARIEDAD activo en ATRIBUTOS
    const atributos = typeof repo.getAtributos === 'function' ? (repo.getAtributos() || []) : [];
    const existeVar = atributos.some(a => _normCatTexto_(a && a.nombre) === 'VARIEDAD' && _esActivoCat_(a.activo));
    if (!existeVar && typeof repo.upsertAtributo === 'function') {
      repo.upsertAtributo({
        nombre: 'VARIEDAD',
        descripcion: 'Variedad o familia comercial del producto',
        activo: true
      });
    }

    const coms = existentes.filter(a => a && _normCatTexto_(a.agrupacion) === 'COMERCIAL');
    const maxOrden = coms.reduce((acc, a) => {
      const n = Number(a.orden);
      return Number.isFinite(n) && n > acc ? n : acc;
    }, 0);
    const orden = Number.isFinite(Number(opciones.orden)) && Number(opciones.orden) > 0
      ? Number(opciones.orden)
      : maxOrden + 1;
    const valorFiltro = _normSinTildeCat_(nombre).replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '') || normNombre;
    const color = _normalizarHexCat_(opciones.color) || '';

    const nueva = {
      agrupacion: 'COMERCIAL',
      orden,
      grupo: nombre,
      subgrupo: '',
      filtro: `VARIEDAD=${valorFiltro}`,
      activo: true,
      color,
      dias_aviso: opciones.dias_aviso !== undefined ? opciones.dias_aviso : '',
      stock_bajo: opciones.stock_bajo !== undefined ? opciones.stock_bajo : ''
    };
    existentes.push(nueva);
    repo.saveAgrupaciones(existentes);
    this.invalidarCache();
    return nueva;
  }

  /**
   * Registra los metadatos del alta guiada de un producto desde Pendientes (T-055 D1):
   * familia (si es nueva), regla de PARTE_LINEAS con tipo y color, y marca opcional bajo pedido.
   *
   * @param {Object} datos
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  registrarAltaGuiada(datos, usuario = 'SISTEMA') {
    const repo = this._obtenerRepositorio();
    if (!repo) throw new Error('Repositorio no disponible.');
    const d = datos && typeof datos === 'object' ? datos : {};
    const art = String(d.articulo || '').trim();
    const env = String(d.envase || '').trim();
    const familia = String(d.familia || d.grupo || '').trim();
    const tipo = String(d.tipo || '').trim();
    const etiqueta = String(d.etiqueta || tipo || art).trim();
    const formato = String(d.formato || env).trim();
    const incluirEnvase = Boolean(d.incluir_envase || d.envase_contiene);
    const envaseContiene = d.envase_contiene !== undefined && String(d.envase_contiene).trim() !== ''
      ? String(d.envase_contiene).trim()
      : (incluirEnvase ? env : '');

    let color = _normalizarHexCat_(d.color);
    if (d.color && !color) {
      throw new Error(`Color no válido: '${d.color}'. Use un código hexadecimal (#RRGGBB).`);
    }

    let familiaCreada = null;
    if (familia && _normCatTexto_(familia) !== 'SIN AGRUPAR') {
      familiaCreada = this.asegurarFamiliaComercial(familia, { color: color || '' });
    }

    let reglaParteGuardada = null;
    if (familia && _normCatTexto_(familia) !== 'SIN AGRUPAR' && (tipo || etiqueta)) {
      const lineas = typeof repo.getParteLineas === 'function' ? (repo.getParteLineas() || []) : [];
      const claveFam = _claveFamiliaCat_(familia);
      const artExacto = _normCatTexto_(art);
      const envExacto = _normCatTexto_(envaseContiene);

      // Si no se especificó color, heredar el del mismo tipo si existe o asignar uno de la paleta segura V3
      if (!color) {
        const tipoKey = _normSinTildeCat_(tipo || etiqueta);
        const mismaTipo = lineas.find(l => l && _esActivoCat_(l.activo) && _normSinTildeCat_(l.tipo || l.etiqueta) === tipoKey && _normalizarHexCat_(l.color));
        color = mismaTipo
          ? _normalizarHexCat_(mismaTipo.color)
          : PALETA_COLORES_V3_CATALOGO_[lineas.length % PALETA_COLORES_V3_CATALOGO_.length];
      }

      const existenteIdx = lineas.findIndex(l => (
        l
        && _claveFamiliaCat_(l.familia) === claveFam
        && _normCatTexto_(l.articulo_contiene) === artExacto
        && _normCatTexto_(l.envase_contiene) === envExacto
      ));

      const maxOrdenFam = lineas
        .filter(l => l && _claveFamiliaCat_(l.familia) === claveFam)
        .reduce((acc, l) => {
          const n = Number(l.orden);
          return Number.isFinite(n) && n > acc ? n : acc;
        }, 0);

      const registro = {
        familia,
        orden: existenteIdx >= 0 ? (Number(lineas[existenteIdx].orden) || maxOrdenFam + 1) : (maxOrdenFam + 1),
        etiqueta,
        formato,
        articulo_contiene: artExacto,
        envase_contiene: envExacto,
        categoria: '',
        activo: true,
        tipo: tipo || etiqueta,
        color
      };
      if (existenteIdx >= 0) {
        lineas[existenteIdx] = registro;
      } else {
        lineas.push(registro);
      }
      if (typeof repo.saveParteLineas === 'function') {
        repo.saveParteLineas(lineas);
      }
      reglaParteGuardada = registro;
    }

    let reglaBajoPedido = null;
    if (d.es_bajo_pedido && art) {
      const atributos = typeof repo.getAtributos === 'function' ? (repo.getAtributos() || []) : [];
      const existeConf = atributos.some(a => _normCatTexto_(a && a.nombre) === 'CONFECCION' && _esActivoCat_(a.activo));
      if (!existeConf && typeof repo.upsertAtributo === 'function') {
        repo.upsertAtributo({
          nombre: 'CONFECCION',
          descripcion: 'Modo de confección del artículo (BAJO_PEDIDO para confeccionados bajo pedido)',
          activo: true
        });
      }
      if (typeof repo.upsertReglaClasificacion === 'function') {
        const artNorm = _normCatTexto_(art);
        const envNorm = _normCatTexto_(env);
        const reglas = typeof repo.getReglasClasificacion === 'function' ? (repo.getReglasClasificacion() || []) : [];
        const existe = reglas.find(r => (
          r
          && _normCatTexto_(r.atributo) === 'CONFECCION'
          && _normCatTexto_(r.valor) === 'BAJO_PEDIDO'
          && _normCatTexto_(r.articulo_contiene) === artNorm
          && _normCatTexto_(r.envase_contiene) === envNorm
        ));
        reglaBajoPedido = repo.upsertReglaClasificacion({
          id: existe ? existe.id : undefined,
          atributo: 'CONFECCION',
          valor: 'BAJO_PEDIDO',
          prioridad: envNorm ? 10 : 20,
          articulo_contiene: artNorm,
          articulo_excluye: '',
          envase_contiene: envNorm,
          envase_excluye: '',
          activo: true,
          observaciones: JSON.stringify({ origenes: [] })
        });
      }
    }

    this.invalidarCache();
    return {
      ok: true,
      familia: familiaCreada,
      regla_parte: reglaParteGuardada,
      regla_bajo_pedido: reglaBajoPedido
    };
  }

  /**
   * Devuelve todos los datos para la pestaña Ajustes · «Productos y recetas» (T-055 E):
   * familias, tipos y colores, reglas de PARTE_LINEAS, paleta V3 segura, y artículos/envases
   * existentes en stock y documentos (para los selectores de recetas sin texto libre).
   *
   * @returns {Object}
   */
  obtenerProductosAjustes() {
    const repo = this._obtenerRepositorio();
    const agrupaciones = (repo && typeof repo.getAgrupaciones === 'function') ? (repo.getAgrupaciones() || []) : [];
    const parteLineas = (repo && typeof repo.getParteLineas === 'function') ? (repo.getParteLineas() || []) : [];
    const stockActual = (repo && typeof repo.getStockActual === 'function') ? (repo.getStockActual() || []) : [];
    const capas = (repo && typeof repo.getCapasFifo === 'function') ? (repo.getCapasFifo() || []) : [];
    const movimientos = (repo && typeof repo.getMovimientos === 'function') ? (repo.getMovimientos() || []) : [];
    const pendientes = (repo && typeof repo.getPendientes === 'function') ? (repo.getPendientes() || []) : [];

    const familias = [];
    for (let i = 0; i < agrupaciones.length; i++) {
      const a = agrupaciones[i];
      if (!a || _normCatTexto_(a.agrupacion) !== 'COMERCIAL') continue;
      familias.push({
        index: i,
        grupo: String(a.grupo || '').trim(),
        orden: Number(a.orden) || (i + 1),
        filtro: String(a.filtro || '').trim(),
        color: _normalizarHexCat_(a.color) || '',
        activo: _esActivoCat_(a.activo !== undefined ? a.activo : a.activa)
      });
    }
    familias.sort((a, b) => (a.orden - b.orden) || a.grupo.localeCompare(b.grupo, 'es'));

    const reglasParte = parteLineas.map((r, idx) => ({
      index: idx,
      familia: String((r && r.familia) || '').trim(),
      orden: Number(r && r.orden) || (idx + 1),
      etiqueta: String((r && r.etiqueta) || '').trim(),
      formato: String((r && r.formato) || '').trim(),
      articulo_contiene: String((r && r.articulo_contiene) || '').trim(),
      envase_contiene: String((r && r.envase_contiene) || '').trim(),
      categoria: String((r && r.categoria) || '').trim(),
      tipo: String((r && r.tipo) || '').trim() || String((r && r.etiqueta) || '').trim(),
      color: _normalizarHexCat_(r && r.color) || '',
      activo: _esActivoCat_(r && r.activo)
    }));

    // Tipos agregados por familia
    const tiposMap = new Map();
    for (const r of reglasParte) {
      if (!r.familia || !r.tipo) continue;
      const clave = `${_claveFamiliaCat_(r.familia)}|${_normSinTildeCat_(r.tipo)}`;
      if (!tiposMap.has(clave)) {
        tiposMap.set(clave, {
          familia: r.familia,
          tipo: r.tipo,
          color: r.color || PALETA_COLORES_V3_CATALOGO_[tiposMap.size % PALETA_COLORES_V3_CATALOGO_.length],
          orden: r.orden,
          activo: r.activo,
          reglas_count: 0
        });
      }
      const entry = tiposMap.get(clave);
      entry.reglas_count += 1;
      if (r.activo) entry.activo = true;
      if (r.color && !entry.color) entry.color = r.color;
      if (r.orden < entry.orden) entry.orden = r.orden;
    }

    // Artículos y envases existentes en stock y documentos (movimientos + capas + stock + pendientes)
    const artsSet = new Set();
    const envsSet = new Set();
    const combosMap = new Map();
    const registrarCombo = (artRaw, envRaw) => {
      const a = _normCatTexto_(artRaw);
      const e = _normCatTexto_(envRaw);
      if (a) artsSet.add(a);
      if (e) envsSet.add(e);
      if (a && e) {
        const k = `${a}|${e}`;
        if (!combosMap.has(k)) combosMap.set(k, { articulo: a, envase: e });
      }
    };
    for (const s of stockActual) if (s) registrarCombo(s.codigo_articulo, s.codigo_envase);
    for (const c of capas) if (c) registrarCombo(c.codigo_articulo, c.codigo_envase);
    for (const m of movimientos) if (m) registrarCombo(m.codigo_articulo, m.codigo_envase);
    for (const p of pendientes) if (p) registrarCombo(p.articulo, p.envase);

    return {
      familias,
      tipos: Array.from(tiposMap.values()).sort((a, b) => (a.familia.localeCompare(b.familia, 'es')) || (a.orden - b.orden)),
      reglas_parte: reglasParte,
      paleta_colores: PALETA_COLORES_V3_CATALOGO_.slice(),
      articulos_existentes: Array.from(artsSet).sort((a, b) => a.localeCompare(b, 'es')),
      envases_existentes: Array.from(envsSet).sort((a, b) => a.localeCompare(b, 'es')),
      combinaciones_existentes: Array.from(combosMap.values()).sort((a, b) => (a.articulo.localeCompare(b.articulo, 'es')) || (a.envase.localeCompare(b.envase, 'es')))
    };
  }

  /**
   * Ejecuta ediciones de familias, tipos y reglas de PARTE_LINEAS desde Ajustes · Productos (T-055 E1).
   *
   * @param {string} accion - GUARDAR_FAMILIA | DESACTIVAR_FAMILIA | GUARDAR_TIPO | GUARDAR_REGLA_PARTE | DESACTIVAR_REGLA_PARTE
   * @param {Object} payload
   * @param {string} [usuario='ADMIN']
   * @returns {Object}
   */
  guardarProductoAjustes(accion, payload, usuario = 'ADMIN') {
    const repo = this._obtenerRepositorio();
    if (!repo) throw new Error('Repositorio no disponible.');
    const act = String(accion || '').trim().toUpperCase();
    const p = payload && typeof payload === 'object' ? payload : {};

    if (act === 'GUARDAR_FAMILIA') {
      const nombre = String(p.grupo || p.nombre || '').trim();
      if (!nombre) throw new Error('El nombre de la familia es obligatorio.');
      const color = p.color ? _normalizarHexCat_(p.color) : '';
      if (p.color && !color) throw new Error(`Color no válido: '${p.color}'.`);
      const ordenNum = Number(p.orden);

      const lista = typeof repo.getAgrupaciones === 'function' ? (repo.getAgrupaciones() || []) : [];
      if (p.index !== undefined && p.index !== null && Number.isInteger(Number(p.index)) && lista[Number(p.index)]) {
        const fila = lista[Number(p.index)];
        const nombreAnterior = String(fila.grupo || '').trim();
        fila.grupo = nombre;
        if (Number.isFinite(ordenNum) && ordenNum > 0) fila.orden = ordenNum;
        if (p.color !== undefined) fila.color = color;
        if (p.activo !== undefined) fila.activo = Boolean(p.activo);
        repo.saveAgrupaciones(lista);

        // Si cambió el nombre de la familia, actualizar también las referencias en PARTE_LINEAS
        if (nombreAnterior && _claveFamiliaCat_(nombreAnterior) !== _claveFamiliaCat_(nombre) && typeof repo.getParteLineas === 'function' && typeof repo.saveParteLineas === 'function') {
          const lineas = repo.getParteLineas() || [];
          let cambio = false;
          for (const l of lineas) {
            if (l && _claveFamiliaCat_(l.familia) === _claveFamiliaCat_(nombreAnterior)) {
              l.familia = nombre;
              cambio = true;
            }
          }
          if (cambio) repo.saveParteLineas(lineas);
        }
        this.invalidarCache();
        return { ok: true, accion: act, familia: fila };
      }

      const creada = this.asegurarFamiliaComercial(nombre, { orden: ordenNum, color });
      return { ok: true, accion: act, familia: creada };
    }

    if (act === 'DESACTIVAR_FAMILIA') {
      const lista = typeof repo.getAgrupaciones === 'function' ? (repo.getAgrupaciones() || []) : [];
      let fila = null;
      if (p.index !== undefined && p.index !== null && lista[Number(p.index)]) {
        fila = lista[Number(p.index)];
      } else if (p.grupo || p.nombre) {
        const norm = _normCatTexto_(p.grupo || p.nombre);
        fila = lista.find(a => a && _normCatTexto_(a.agrupacion) === 'COMERCIAL' && _normCatTexto_(a.grupo) === norm);
      }
      if (!fila) throw new Error('No se encontró la familia indicada.');
      fila.activo = false;
      repo.saveAgrupaciones(lista);
      this.invalidarCache();
      return { ok: true, accion: act, familia: fila };
    }

    if (act === 'GUARDAR_TIPO') {
      const familia = String(p.familia || '').trim();
      const tipoNuevo = String(p.tipo || '').trim();
      const tipoAnterior = String(p.tipo_anterior || tipoNuevo).trim();
      if (!familia || !tipoNuevo) throw new Error('Se requieren familia y nombre del tipo.');
      const color = p.color ? _normalizarHexCat_(p.color) : '';
      if (p.color && !color) throw new Error(`Color no válido: '${p.color}'.`);
      const ordenNum = Number(p.orden);

      const lineas = typeof repo.getParteLineas === 'function' ? (repo.getParteLineas() || []) : [];
      const claveFam = _claveFamiliaCat_(familia);
      const claveTipoAnt = _normSinTildeCat_(tipoAnterior);
      let actualizadas = 0;

      for (const l of lineas) {
        if (!l) continue;
        if (_claveFamiliaCat_(l.familia) !== claveFam) continue;
        const tipoFila = _normSinTildeCat_(l.tipo || l.etiqueta);
        if (tipoFila === claveTipoAnt) {
          l.tipo = tipoNuevo;
          if (color) l.color = color;
          if (Number.isFinite(ordenNum) && ordenNum > 0) l.orden = ordenNum;
          if (p.activo !== undefined) l.activo = Boolean(p.activo);
          actualizadas++;
        }
      }

      if (actualizadas === 0) {
        lineas.push({
          familia,
          orden: Number.isFinite(ordenNum) && ordenNum > 0 ? ordenNum : (lineas.length + 1),
          etiqueta: String(p.etiqueta || tipoNuevo).trim(),
          formato: String(p.formato || '').trim(),
          articulo_contiene: _normCatTexto_(p.articulo_contiene || ''),
          envase_contiene: _normCatTexto_(p.envase_contiene || ''),
          categoria: String(p.categoria || '').trim(),
          activo: p.activo !== undefined ? Boolean(p.activo) : true,
          tipo: tipoNuevo,
          color: color || PALETA_COLORES_V3_CATALOGO_[lineas.length % PALETA_COLORES_V3_CATALOGO_.length]
        });
      }

      repo.saveParteLineas(lineas);
      this.invalidarCache();
      return { ok: true, accion: act, actualizadas };
    }

    if (act === 'GUARDAR_REGLA_PARTE') {
      const familia = String(p.familia || '').trim();
      const etiqueta = String(p.etiqueta || p.tipo || '').trim();
      if (!familia || !etiqueta) throw new Error('La regla de producto requiere familia y etiqueta.');
      const color = p.color ? _normalizarHexCat_(p.color) : '';
      if (p.color && !color) throw new Error(`Color no válido: '${p.color}'.`);
      const lineas = typeof repo.getParteLineas === 'function' ? (repo.getParteLineas() || []) : [];
      const ordenNum = Number(p.orden);

      const registro = {
        familia,
        orden: Number.isFinite(ordenNum) && ordenNum > 0 ? ordenNum : (lineas.length + 1),
        etiqueta,
        formato: String(p.formato || '').trim(),
        articulo_contiene: _normCatTexto_(p.articulo_contiene || ''),
        envase_contiene: _normCatTexto_(p.envase_contiene || ''),
        categoria: String(p.categoria || '').trim(),
        activo: p.activo !== undefined ? Boolean(p.activo) : true,
        tipo: String(p.tipo || etiqueta).trim(),
        color: color || PALETA_COLORES_V3_CATALOGO_[lineas.length % PALETA_COLORES_V3_CATALOGO_.length]
      };

      if (p.index !== undefined && p.index !== null && Number.isInteger(Number(p.index)) && lineas[Number(p.index)]) {
        lineas[Number(p.index)] = registro;
      } else {
        lineas.push(registro);
      }
      repo.saveParteLineas(lineas);
      this.invalidarCache();
      return { ok: true, accion: act, regla: registro };
    }

    if (act === 'DESACTIVAR_REGLA_PARTE') {
      const lineas = typeof repo.getParteLineas === 'function' ? (repo.getParteLineas() || []) : [];
      const idx = Number(p.index);
      if (!Number.isInteger(idx) || !lineas[idx]) {
        throw new Error('No se encontró la regla de producto indicada.');
      }
      lineas[idx].activo = false;
      repo.saveParteLineas(lineas);
      this.invalidarCache();
      return { ok: true, accion: act, regla: lineas[idx] };
    }

    throw new Error(`Acción de ajustes de productos no reconocida: '${accion || ''}'.`);
  }
}

// Paleta única de tipos de producto (T-065 · docs/DISENO_PALETA.md)
const PALETA_COLORES_V3_CATALOGO_ = (typeof PALETA_TIPOS_V3_ !== 'undefined' && Array.isArray(PALETA_TIPOS_V3_))
  ? PALETA_TIPOS_V3_.concat([typeof COLOR_OTROS_TIPO_ !== 'undefined' ? COLOR_OTROS_TIPO_ : '#71757E'])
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
      '#6EE7B7',
      '#71757E'
    ];

const PALABRAS_GENERICAS_CAT_ = new Set([
  'EXTRA', 'CAT', 'CON', 'SIN', 'DEL', 'LAS', 'LOS', 'PARA', 'POR', 'UNA', 'UNO'
]);

function _normCatTexto_(valor) {
  if (valor === null || valor === undefined) return '';
  return String(valor).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _normSinTildeCat_(valor) {
  return _normCatTexto_(valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function _claveFamiliaCat_(valor) {
  return _normSinTildeCat_(valor).trim();
}

function _esActivoCat_(valor) {
  if (valor === undefined || valor === null || valor === '') return true;
  if (typeof valor === 'boolean') return valor;
  const s = _normCatTexto_(valor);
  return s !== 'FALSE' && s !== 'NO' && s !== '0' && s !== 'INACTIVO';
}

function _normalizarHexCat_(color) {
  const raw = String(color === null || color === undefined ? '' : color).trim();
  if (!raw) return '';
  const m6 = raw.match(/^#([0-9a-fA-F]{6})$/);
  if (m6) return '#' + m6[1].toUpperCase();
  const m3 = raw.match(/^#([0-9a-fA-F]{3})$/);
  if (m3) {
    const c = m3[1].toUpperCase();
    return '#' + c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  }
  return '';
}

function _fechaCat_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(valor);
    } catch (e) {
      return valor.toISOString().slice(0, 10);
    }
  }
  const s = String(valor).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}/.test(s)) {
    const dt = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
    if (!isNaN(dt.getTime())) return _fechaCat_(dt);
    return s.slice(0, 10);
  }
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m) return `${m[3]}-${String(Number(m[2])).padStart(2, '0')}-${String(Number(m[1])).padStart(2, '0')}`;
  return '';
}

/**
 * Función pura compartida: indica si la primera aparición de `articulo`
 * entre movimientos confirmados y pendientes es una recepción (ENTRADA / COMPRA).
 * A igualdad de fecha aplica D-007 (entradas antes que salidas).
 *
 * @param {string} articulo
 * @param {Array<Object>} movimientos
 * @param {Array<Object>} pendientes
 * @returns {boolean}
 */
function esPrimeraAparicionRecepcion_(articulo, movimientos, pendientes) {
  const artNorm = _normCatTexto_(articulo);
  if (!artNorm) return false;

  const eventos = [];
  for (const m of (Array.isArray(movimientos) ? movimientos : [])) {
    if (!m || _normCatTexto_(m.codigo_articulo) !== artNorm) continue;
    if (_normCatTexto_(m.estado) !== 'CONFIRMADO') continue;
    const tipo = _normCatTexto_(m.tipo_movimiento);
    const motivo = _normCatTexto_(m.motivo_ajuste);
    const origen = _normCatTexto_(m.origen_dato);
    if (tipo === 'ENTRADA') {
      if (motivo === 'STOCK_INICIAL' || origen === 'STOCK_INICIAL') continue;
      eventos.push({ fecha: _fechaCat_(m.fecha_negocio) || _fechaCat_(m.fecha_hora) || '9999-99-99', fase: 0, esRecepcion: true });
    } else if (tipo === 'SALIDA') {
      eventos.push({ fecha: _fechaCat_(m.fecha_negocio) || _fechaCat_(m.fecha_hora) || '9999-99-99', fase: 1, esRecepcion: false });
    }
  }

  for (const p of (Array.isArray(pendientes) ? pendientes : [])) {
    if (!p || _normCatTexto_(p.articulo) !== artNorm) continue;
    const est = _normCatTexto_(p.estado);
    if (est === 'DESCARTADA' || est === 'IGNORADA') continue;
    const tDoc = _normCatTexto_(p.tipo_doc);
    if (tDoc === 'ENTRADA' || tDoc === 'COMPRA' || tDoc === 'RECEPCION' || tDoc === 'RECEPCIONES') {
      eventos.push({ fecha: _fechaCat_(p.fecha_negocio) || _fechaCat_(p.fecha_alta) || '9999-99-99', fase: 0, esRecepcion: true });
    } else if (tDoc === 'SALIDA' || tDoc === 'VENTA' || tDoc === 'VENTAS') {
      eventos.push({ fecha: _fechaCat_(p.fecha_negocio) || _fechaCat_(p.fecha_alta) || '9999-99-99', fase: 1, esRecepcion: false });
    }
  }

  if (eventos.length === 0) return false;
  eventos.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.fase - b.fase));
  return Boolean(eventos[0].esRecepcion);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CatalogoService,
    PALETA_COLORES_V3_CATALOGO_,
    esPrimeraAparicionRecepcion_
  };
}
