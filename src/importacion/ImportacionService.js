/**
 * STOCK-LIGHT — ImportacionService.js
 *
 * Servicio de importación en lote de los CSV de Hispatec (T-007).
 * - `previsualizar(textoCsv)` no escribe nada: parsea, clasifica, cruza con DOCUMENTOS y simula.
 * - `confirmar(textoCsv, hashEsperado, usuario)` vuelve a parsear el archivo, comprueba el hash
 *   y aplica por tramos de documentos completos sobre `MovementService.aplicarDocumentosEnLote`.
 *
 * La lógica de parseo, clasificación y agrupación es pura; la escritura vive en MovementService
 * dentro del único lock y del único `_persistir` por tramo (D-022).
 */

const IMPORTACIONES_CONFIG_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Config')
  : null;
const IMPORTACIONES_PARSER_NODE = typeof module !== 'undefined' && module.exports
  ? require('./CsvHispatecParser')
  : null;
const IMPORTACIONES_CLASIFICADOR_NODE = typeof module !== 'undefined' && module.exports
  ? require('./ClasificadorLineas')
  : null;
const IMPORTACIONES_NORMALIZACION_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Normalizacion')
  : null;
const IMPORTACIONES_EXCLUSIONES_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Exclusiones')
  : null;
const IMPORTACIONES_EQUIVALENCIAS_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Equivalencias')
  : null;
const IMPORTACIONES_NOMBRES_NODE = typeof module !== 'undefined' && module.exports
  ? require('../NombresLegibles')
  : null;
const IMPORTACIONES_LIBRO_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Libro')
  : null;
const IMPORTACIONES_FECHAS_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Fechas')
  : null;
const IMPORTACIONES_RECETAS_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Recetas')
  : null;
const IMPORTACIONES_MOTOR_NODE = typeof module !== 'undefined' && module.exports
  ? require('./MotorConciliacion')
  : null;
const IMPORTACIONES_CORRECCION_NODE = typeof module !== 'undefined' && module.exports
  ? require('../CorreccionService')
  : null;
const IMPORTACIONES_CRYPTO_NODE = typeof module !== 'undefined' && module.exports
  ? require('crypto')
  : null;

class ImportacionService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.movementService]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.configCatalogo] - Configuración estática del catálogo para pruebas o entornos controlados.
   * @param {number} [options.umbralTramos]
   * @param {Object} [options.lockService]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('../Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en ImportacionService');
    }
    this.repo = options.repository || new RepoClass();

    const MovementClass = (typeof MovementService !== 'undefined')
      ? MovementService
      : (typeof require !== 'undefined' ? require('../MovementService').MovementService : null);
    this.movementService = options.movementService || (MovementClass
      ? new MovementClass({ repository: this.repo, lockService: options.lockService })
      : null);
    if (!this.movementService) {
      throw new Error('MovementService no está disponible en ImportacionService');
    }

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('../CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({
        repository: this.repo,
        config: options.configCatalogo || options.config || null
      })
      : null);
    if (!this.catalogoService || typeof this.catalogoService.esCombinacionSeguida !== 'function') {
      throw new Error('CatalogoService no está disponible en ImportacionService');
    }

    const umbralPredeterminado = (IMPORTACIONES_CONFIG_NODE && IMPORTACIONES_CONFIG_NODE.UMBRAL_DOCUMENTOS_POR_TRAMO)
      ? IMPORTACIONES_CONFIG_NODE.UMBRAL_DOCUMENTOS_POR_TRAMO
      : (typeof UMBRAL_DOCUMENTOS_POR_TRAMO !== 'undefined' ? UMBRAL_DOCUMENTOS_POR_TRAMO : 150);
    const umbral = Number(options.umbralTramos || umbralPredeterminado);
    this.umbralTramos = Number.isFinite(umbral) && umbral > 0 ? Math.floor(umbral) : 150;
    this.pendientesService = options.pendientesService || null;
    this.clientesExcluidos = options.clientesExcluidos !== undefined ? options.clientesExcluidos : null;
    this.fuenteEntradas = options.fuenteEntradas !== undefined ? options.fuenteEntradas : null;
    this.fechaCorte = options.fechaCorte !== undefined ? options.fechaCorte : null;
    this.clientesFechaEntrega = options.clientesFechaEntrega !== undefined ? options.clientesFechaEntrega : null;
    this.propertiesService = options.propertiesService || null;
    this.reloj = options.reloj !== undefined ? options.reloj : options.clock;
    this.auditoriaService = options.auditoriaService || null;

    const RecetasClass = (typeof RecetasService !== 'undefined')
      ? RecetasService
      : (IMPORTACIONES_RECETAS_NODE ? IMPORTACIONES_RECETAS_NODE.RecetasService : null);
    this.recetasService = options.recetasService !== undefined
      ? options.recetasService
      : (RecetasClass
        ? new RecetasClass({
          repository: this.repo,
          catalogoService: this.catalogoService,
          movementService: this.movementService,
          lockService: options.lockService,
          reloj: this.reloj
        })
        : null);
  }

  _hoy_() {
    const fn = (IMPORTACIONES_FECHAS_NODE && typeof IMPORTACIONES_FECHAS_NODE.hoyMadrid === 'function')
      ? IMPORTACIONES_FECHAS_NODE.hoyMadrid
      : (typeof hoyMadrid === 'function' ? hoyMadrid : null);
    if (fn) return fn(this.reloj);
    const d = typeof this.reloj === 'function'
      ? new Date(this.reloj())
      : (this.reloj ? new Date(this.reloj) : new Date());
    return isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
  }

  _ahoraIso_() {
    if (typeof this.reloj === 'function') {
      const d = new Date(this.reloj());
      if (!isNaN(d.getTime())) return d.toISOString();
    } else if (this.reloj instanceof Date && !isNaN(this.reloj.getTime())) {
      return this.reloj.toISOString();
    }
    return new Date().toISOString();
  }

  _ddMm_(fechaIso) {
    const m = String(fechaIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `${m[3]}/${m[2]}` : String(fechaIso || '');
  }

  _restarUnDia_(fechaIso) {
    const m = String(fechaIso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return '';
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const da = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${mo}-${da}`;
  }

  _indiceVecinosPorSerie_(documentosCsv, documentosExistentes, patronesEntrega) {
    const porSerie = new Map();
    const agregar = (serieRaw, numeroRaw, fechaRaw, entidadRaw) => {
      const serie = String(serieRaw || '').trim().toUpperCase();
      const numStr = String(numeroRaw === null || numeroRaw === undefined ? '' : numeroRaw).trim();
      const num = Number(numStr);
      const fecha = String(fechaRaw || '').trim().slice(0, 10);
      if (!serie || !numStr || !Number.isFinite(num) || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return;
      if (this._esClienteFechaEntrega_(entidadRaw, patronesEntrega)) return;
      if (!porSerie.has(serie)) porSerie.set(serie, new Map());
      porSerie.get(serie).set(num, { serie, numero: numStr, num, fecha });
    };

    for (const doc of (Array.isArray(documentosExistentes) ? documentosExistentes : [])) {
      if (!doc) continue;
      const tipo = String(doc.tipo_documento || '').trim().toUpperCase();
      if (tipo !== 'SALIDA' && tipo !== 'VENTA') continue;
      agregar(doc.serie, doc.numero, doc.dia_carga || doc.fecha_documento, doc.entidad_nombre);
    }
    for (const doc of (Array.isArray(documentosCsv) ? documentosCsv : [])) {
      if (!doc || doc.tipoDoc !== 'SALIDA') continue;
      agregar(doc.serie, doc.numero, doc.fecha, doc.entidad);
    }

    const resultado = new Map();
    for (const [serie, mapa] of porSerie.entries()) {
      const lista = Array.from(mapa.values()).sort((a, b) => a.num - b.num);
      resultado.set(serie, lista);
    }
    return resultado;
  }

  _calcularDiaCarga_(documento, fechaOriginal, indiceVecinos) {
    const serie = String(documento && documento.serie || '').trim().toUpperCase();
    const numStr = String(documento && documento.numero !== undefined && documento.numero !== null ? documento.numero : '').trim();
    const num = Number(numStr);
    const fechaRegla = this._fechaAnteriorSaltandoDomingo_(fechaOriginal);
    const limiteDiaAnterior = this._restarUnDia_(fechaOriginal);

    if (serie && numStr && Number.isFinite(num) && indiceVecinos && indiceVecinos.has(serie)) {
      const lista = indiceVecinos.get(serie);
      let anterior = null;
      let posterior = null;
      for (const item of lista) {
        if (item.num < num) anterior = item;
        else if (item.num > num) {
          posterior = item;
          break;
        }
      }

      let elegido = null;
      if (anterior && posterior) {
        // Si son del mismo día, ese día; si son distintos, el del vecino anterior (T-054 punto 6).
        elegido = anterior;
      } else if (anterior) {
        elegido = anterior;
      } else if (posterior) {
        elegido = posterior;
      }

      if (elegido && limiteDiaAnterior && elegido.fecha <= limiteDiaAnterior) {
        return {
          fecha: elegido.fecha,
          motivo_fecha: 'VECINOS',
          vecino_referencia: `${documento.serie}/${elegido.numero}`,
          vecino_numero: elegido.numero
        };
      }
    }

    return {
      fecha: fechaRegla,
      motivo_fecha: 'REGLA_DIA_ANTERIOR',
      vecino_referencia: '',
      vecino_numero: ''
    };
  }

  /**
   * Lee los patrones de clientes cuyas ventas traen fecha de entrega (T-049 reglas 4-5).
   * @returns {Array<string>}
   * @private
   */
  _clientesFechaEntrega_() {
    if (Array.isArray(this.clientesFechaEntrega)) {
      return this.clientesFechaEntrega.map(x => String(x || '').trim()).filter(Boolean);
    }
    const props = this.propertiesService
      || (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function'
        ? PropertiesService.getScriptProperties()
        : null);
    if (!props || typeof props.getProperty !== 'function') return [];
    try {
      const raw = props.getProperty('CLIENTES_FECHA_ENTREGA');
      if (!raw || String(raw).trim() === '') return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map(x => String(x || '').trim()).filter(Boolean);
      }
      return String(raw).split(/[\n,;]+/).map(x => x.trim()).filter(Boolean);
    } catch (e) {
      return [];
    }
  }

  /**
   * Comprueba si una entidad coincide (sin distinguir mayúsculas) con CLIENTES_FECHA_ENTREGA (T-049).
   * @param {string} entidad
   * @param {Array<string>} patrones
   * @returns {boolean}
   * @private
   */
  _esClienteFechaEntrega_(entidad, patrones) {
    if (!Array.isArray(patrones) || patrones.length === 0) return false;
    const entNorm = this._normalizar_(entidad);
    if (!entNorm) return false;
    return patrones.some(p => {
      const pNorm = this._normalizar_(p);
      return Boolean(pNorm) && entNorm.includes(pNorm);
    });
  }

  /**
   * Resta 1 día a una fecha ISO YYYY-MM-DD; si cae en domingo, retrocede al sábado (T-049 regla 5).
   * @param {string} fechaIso
   * @returns {string}
   * @private
   */
  _fechaAnteriorSaltandoDomingo_(fechaIso) {
    const s = String(fechaIso || '').trim();
    const m = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return s;
    const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
    if (dt.getUTCDay() === 0) {
      dt.setUTCDate(dt.getUTCDate() - 1);
    }
    const y = dt.getUTCFullYear();
    const mo = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const da = String(dt.getUTCDate()).padStart(2, '0');
    return `${y}-${mo}-${da}`;
  }

  /**
   * Texto resumen de albaranes con fecha de entrega (T-049 regla 5).
   * @param {number} count
   * @returns {string}
   * @private
   */
  _textoFechaEntrega_(count) {
    const n = Number(count || 0);
    if (n <= 0) return '';
    if (n === 1) return '1 albarán con fecha de entrega: se apunta el día anterior';
    return `${n} albaranes con fecha de entrega: se apuntan el día anterior`;
  }

  _resolverPendientesService_() {
    if (this.pendientesService) return this.pendientesService;
    const PendClass = (typeof PendientesService !== 'undefined')
      ? PendientesService
      : (typeof require !== 'undefined' ? require('./PendientesService').PendientesService : null);
    if (!PendClass) return null;
    return new PendClass({
      repository: this.repo,
      movementService: this.movementService,
      catalogoService: this.catalogoService,
      lockService: this.movementService && this.movementService.lock
    });
  }

  /**
   * Hash SHA-256 en hexadecimal del texto del CSV.
   * @param {string} texto
   * @returns {string}
   * @private
   */
  _hash_(texto) {
    const contenido = String(texto === null || texto === undefined ? '' : texto);
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.computeDigest === 'function') {
      const digest = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        contenido,
        Utilities.Charset ? Utilities.Charset.UTF_8 : undefined
      );
      return digest.map(byte => {
        const positivo = byte < 0 ? byte + 256 : byte;
        return positivo.toString(16).padStart(2, '0');
      }).join('');
    }
    if (IMPORTACIONES_CRYPTO_NODE) {
      return IMPORTACIONES_CRYPTO_NODE.createHash('sha256').update(contenido, 'utf8').digest('hex');
    }
    if (typeof require !== 'undefined') {
      return require('crypto').createHash('sha256').update(contenido, 'utf8').digest('hex');
    }
    throw new Error('No hay SHA-256 disponible en este entorno');
  }

  _normalizar_(texto) {
    if (IMPORTACIONES_NORMALIZACION_NODE) {
      return IMPORTACIONES_NORMALIZACION_NODE.normalizarNombre(texto);
    }
    if (typeof normalizarNombre === 'function') return normalizarNombre(texto);
    return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
  }

  _fuenteEntradas_() {
    const normalizarFn = (IMPORTACIONES_CONFIG_NODE && typeof IMPORTACIONES_CONFIG_NODE.normalizarFuenteEntradas_ === 'function')
      ? IMPORTACIONES_CONFIG_NODE.normalizarFuenteEntradas_
      : (typeof normalizarFuenteEntradas_ === 'function' ? normalizarFuenteEntradas_ : null);
    if (this.fuenteEntradas !== null && this.fuenteEntradas !== undefined && String(this.fuenteEntradas).trim() !== '') {
      return normalizarFn ? normalizarFn(this.fuenteEntradas) : String(this.fuenteEntradas).trim().toUpperCase();
    }
    const getter = (IMPORTACIONES_CONFIG_NODE && typeof IMPORTACIONES_CONFIG_NODE.getFuenteEntradasConfig_ === 'function')
      ? IMPORTACIONES_CONFIG_NODE.getFuenteEntradasConfig_
      : (typeof getFuenteEntradasConfig_ === 'function' ? getFuenteEntradasConfig_ : null);
    if (getter) return getter({ propertiesService: this.propertiesService });
    return 'COMPRAS';
  }

  _fechaCorte_() {
    const getter = (IMPORTACIONES_CONFIG_NODE && typeof IMPORTACIONES_CONFIG_NODE.getFechaCorteImportacionConfig_ === 'function')
      ? IMPORTACIONES_CONFIG_NODE.getFechaCorteImportacionConfig_
      : (typeof getFechaCorteImportacionConfig_ === 'function' ? getFechaCorteImportacionConfig_ : null);
    if (this.fechaCorte !== null && this.fechaCorte !== undefined) {
      const normalizarFn = (IMPORTACIONES_CONFIG_NODE && typeof IMPORTACIONES_CONFIG_NODE.normalizarFechaCorteImportacion_ === 'function')
        ? IMPORTACIONES_CONFIG_NODE.normalizarFechaCorteImportacion_
        : (typeof normalizarFechaCorteImportacion_ === 'function' ? normalizarFechaCorteImportacion_ : null);
      return normalizarFn ? normalizarFn(this.fechaCorte) : String(this.fechaCorte).trim();
    }
    if (getter) return getter({ propertiesService: this.propertiesService });
    return '';
  }

  _documentoAnteriorCorte_(documento) {
    const lineas = documento && Array.isArray(documento.lineasTodas) ? documento.lineasTodas : [];
    return lineas.length > 0 && lineas.every(linea => linea.estado === 'ANTERIOR_AL_CORTE');
  }

  _normalizarArticulosRecepcion_(lineas) {
    const leerFn = (IMPORTACIONES_EQUIVALENCIAS_NODE && typeof IMPORTACIONES_EQUIVALENCIAS_NODE.leerEquivalencias_ === 'function')
      ? IMPORTACIONES_EQUIVALENCIAS_NODE.leerEquivalencias_
      : (typeof leerEquivalencias_ === 'function' ? leerEquivalencias_ : null);
    const normalizarDescripcion = (IMPORTACIONES_EQUIVALENCIAS_NODE && typeof IMPORTACIONES_EQUIVALENCIAS_NODE.normalizarDescripcionEquivalencia_ === 'function')
      ? IMPORTACIONES_EQUIVALENCIAS_NODE.normalizarDescripcionEquivalencia_
      : (typeof normalizarDescripcionEquivalencia_ === 'function' ? normalizarDescripcionEquivalencia_ : this._normalizar_.bind(this));
    const mapa = new Map();
    if (leerFn) {
      for (const equivalencia of leerFn(this.repo)) {
        if (equivalencia && equivalencia.descripcion && equivalencia.nombre_articulo) {
          mapa.set(equivalencia.descripcion, equivalencia.nombre_articulo);
        }
      }
    }
    for (const linea of lineas) {
      const descripcion = normalizarDescripcion(linea.articulo);
      linea.articulo = mapa.get(descripcion) || descripcion || null;
    }
  }

  _articulosConVenta_() {
    const articulos = new Set();
    const catalogo = this.repo && typeof this.repo.getCatalogo === 'function' ? this.repo.getCatalogo() : [];
    for (const fila of catalogo) {
      if (fila && fila.articulo) articulos.add(this._normalizar_(fila.articulo));
    }
    const movimientos = this.repo && typeof this.repo.getMovimientos === 'function' ? this.repo.getMovimientos() : [];
    for (const movimiento of movimientos) {
      if (String(movimiento.tipo_movimiento || '').toUpperCase() !== 'SALIDA') continue;
      if (movimiento.codigo_articulo) articulos.add(this._normalizar_(movimiento.codigo_articulo));
    }
    // T-035: una venta pendiente también cuenta como pareja, aunque todavía no
    // haya generado movimiento.
    const pendientes = this.repo && typeof this.repo.getPendientes === 'function' ? this.repo.getPendientes() : [];
    for (const pendiente of pendientes) {
      if (String(pendiente.tipo_doc || '').toUpperCase() !== 'SALIDA') continue;
      if (pendiente.articulo) articulos.add(this._normalizar_(pendiente.articulo));
    }
    return articulos;
  }

  _parsear_(texto) {
    if (IMPORTACIONES_PARSER_NODE && typeof IMPORTACIONES_PARSER_NODE.parsear === 'function') {
      return IMPORTACIONES_PARSER_NODE.parsear(texto);
    }
    if (typeof parsear === 'function') return parsear(texto);
    throw new Error('El parser CSV de Hispatec no está disponible');
  }

  _clasificar_(lineas, tipo) {
    const clasificarFn = (IMPORTACIONES_CLASIFICADOR_NODE && typeof IMPORTACIONES_CLASIFICADOR_NODE.clasificar === 'function')
      ? IMPORTACIONES_CLASIFICADOR_NODE.clasificar
      : (typeof clasificar === 'function' ? clasificar : null);
    if (!clasificarFn) throw new Error('El clasificador de líneas no está disponible');
    const prefijosBase = (IMPORTACIONES_CONFIG_NODE && IMPORTACIONES_CONFIG_NODE.PREFIJOS_SERIES_IMPORTACION)
      ? IMPORTACIONES_CONFIG_NODE.PREFIJOS_SERIES_IMPORTACION
      : (typeof PREFIJOS_SERIES_IMPORTACION !== 'undefined' ? PREFIJOS_SERIES_IMPORTACION : undefined);
    const prefijos = (tipo === 'RECEPCIONES' && prefijosBase && prefijosBase.prefijosRecepciones)
      ? Object.assign({}, prefijosBase, { prefijosEntrada: prefijosBase.prefijosRecepciones })
      : prefijosBase;

    let excluidos = this.clientesExcluidos;
    if (excluidos === null || excluidos === undefined) {
      const leerFn = (IMPORTACIONES_EXCLUSIONES_NODE && typeof IMPORTACIONES_EXCLUSIONES_NODE.leerClientesExcluidos_ === 'function')
        ? IMPORTACIONES_EXCLUSIONES_NODE.leerClientesExcluidos_
        : (typeof leerClientesExcluidos_ === 'function' ? leerClientesExcluidos_ : null);
      excluidos = leerFn ? leerFn(this.repo) : [];
    }

    const clasificadas = clasificarFn(
      lineas,
      prefijos,
      (articulo, envase) => this.catalogoService.esCombinacionSeguida(articulo, envase),
      excluidos
    );
    if (tipo !== 'RECEPCIONES') return clasificadas;

    const articulosConVenta = this._articulosConVenta_();
    return clasificadas.map(linea => {
      const conError = linea.errorDatos
        ? Object.assign({}, linea, { estado: 'ERROR_DATOS', mensaje: linea.errorDatos })
        : linea;
      if (conError.estado !== 'OK') return conError;
      const articulo = this._normalizar_(conError.articulo);
      if (articulosConVenta.has(articulo)) return conError;
      const avisos = Array.isArray(conError.avisos) ? conError.avisos.slice() : [];
      if (!avisos.includes('SIN_PAREJA_EN_VENTAS')) avisos.push('SIN_PAREJA_EN_VENTAS');
      const conAviso = Object.assign({}, conError, { avisos });
      if (avisos.length === 1) conAviso.aviso = avisos[0];
      return conAviso;
    });
  }

  _agrupar_(lineasClasificadas) {
    const agruparFn = (IMPORTACIONES_CLASIFICADOR_NODE && typeof IMPORTACIONES_CLASIFICADOR_NODE.agruparEnDocumentos === 'function')
      ? IMPORTACIONES_CLASIFICADOR_NODE.agruparEnDocumentos
      : (typeof agruparEnDocumentos === 'function' ? agruparEnDocumentos : null);
    if (!agruparFn) throw new Error('agruparEnDocumentos no está disponible');
    return agruparFn(lineasClasificadas);
  }

  _resumen_(lineasClasificadas, documentos) {
    const resumenFn = (IMPORTACIONES_CLASIFICADOR_NODE && typeof IMPORTACIONES_CLASIFICADOR_NODE.resumenImportacion === 'function')
      ? IMPORTACIONES_CLASIFICADOR_NODE.resumenImportacion
      : (typeof resumenImportacion === 'function' ? resumenImportacion : null);
    if (!resumenFn) throw new Error('resumenImportacion no está disponible');
    return resumenFn(lineasClasificadas, documentos);
  }

  _nuevoId_(prefijo) {
    const fn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof global !== 'undefined' && typeof global.nuevoId === 'function' ? global.nuevoId : null);
    if (!fn) throw new Error('nuevoId no está disponible en ImportacionService');
    return fn(prefijo);
  }

  _claveDocumento_(tipoDoc, serie, numero) {
    const tipo = String(tipoDoc || '').trim().toUpperCase();
    const grupo = (tipo === 'ENTRADA' || tipo === 'COMPRA') ? 'E' : 'S';
    return JSON.stringify([grupo, String(serie || '').trim(), String(numero || '').trim()]);
  }

  _claveDocumentoExistente_(doc) {
    return this._claveDocumento_(
      doc && doc.tipo_documento,
      doc && doc.serie,
      doc && doc.numero
    );
  }

  /**
   * Firma de las líneas tal como vienen en el CSV (D-010, T-007):
   * línea, artículo y envase normalizados y cajas, ordenadas. No depende de la clasificación.
   * @param {Array<Object>} lineas
   * @returns {string}
   * @private
   */
  _firmaDocumento_(lineas) {
    const filas = (Array.isArray(lineas) ? lineas : []).map(linea => {
      const cajas = (linea.cajas === null || linea.cajas === undefined || linea.cajas === '')
        ? ''
        : Number(linea.cajas);
      return [
        linea.linea === null || linea.linea === undefined ? '' : String(linea.linea).trim(),
        this._normalizar_(linea.articulo),
        this._normalizar_(linea.envase),
        cajas
      ];
    });
    filas.sort((a, b) => {
      const numeroA = Number(a[0]);
      const numeroB = Number(b[0]);
      const esNumeroA = a[0] !== '' && Number.isFinite(numeroA);
      const esNumeroB = b[0] !== '' && Number.isFinite(numeroB);
      if (esNumeroA && esNumeroB && numeroA !== numeroB) return numeroA - numeroB;
      const textoA = JSON.stringify(a);
      const textoB = JSON.stringify(b);
      if (textoA === textoB) return 0;
      return textoA < textoB ? -1 : 1;
    });
    return this._hash_(JSON.stringify(filas));
  }

  /**
   * Parsea, clasifica y agrupa el CSV, y deja cada documento con su firma y sus líneas completas.
   * @param {string} textoCsv
   * @returns {Object}
   * @private
   */
  _preparar_(textoCsv) {
    const parseado = this._parsear_(textoCsv);
    const fuenteEntradas = this._fuenteEntradas_();
    if (parseado.tipo === 'COMPRAS' && fuenteEntradas === 'RECEPCIONES') {
      throw new Error('Las entradas se importan con el informe de recepciones');
    }
    if (parseado.tipo === 'RECEPCIONES' && fuenteEntradas === 'COMPRAS') {
      throw new Error('Las entradas se importan con el informe de compras');
    }
    // T-037: el corte se aplica antes de normalizar equivalencias y clasificar.
    const fechaCorte = this._fechaCorte_();
    const lineasAnteriores = new Set();
    const lineasProcesables = [];
    for (const linea of parseado.lineas) {
      if (fechaCorte && linea.fecha && String(linea.fecha) <= fechaCorte) {
        linea.estado = 'ANTERIOR_AL_CORTE';
        lineasAnteriores.add(linea);
      } else {
        lineasProcesables.push(linea);
      }
    }
    if (parseado.tipo === 'RECEPCIONES') this._normalizarArticulosRecepcion_(lineasProcesables);
    const clasificadasProcesables = lineasProcesables.length > 0
      ? this._clasificar_(lineasProcesables, parseado.tipo)
      : [];
    let indiceClasificada = 0;
    const clasificadas = parseado.lineas.map(linea => (
      lineasAnteriores.has(linea) ? linea : clasificadasProcesables[indiceClasificada++]
    ));
    const documentos = this._agrupar_(clasificadas);

    const lineasPorClave = new Map();
    for (const linea of clasificadas) {
      const clave = JSON.stringify([linea.tipoDoc || null, linea.serie || null, linea.numero || null]);
      if (!lineasPorClave.has(clave)) lineasPorClave.set(clave, []);
      lineasPorClave.get(clave).push(linea);
    }

    const patronesEntrega = this._clientesFechaEntrega_();
    documentos.forEach(documento => {
      documento.clave = this._claveDocumento_(documento.tipoDoc, documento.serie, documento.numero);
      documento.lineasTodas = lineasPorClave.get(JSON.stringify([
        documento.tipoDoc || null,
        documento.serie || null,
        documento.numero || null
      ])) || [];
      documento.firma = this._firmaDocumento_(documento.lineasTodas);
      documento.totalLineas = documento.lineasTodas.length;
      const primeraConEntidad = documento.lineasTodas.find(linea => linea.entidad);
      documento.entidad = primeraConEntidad ? primeraConEntidad.entidad : null;
      if (!documento.fecha && documento.lineasTodas.length > 0) {
        documento.fecha = documento.lineasTodas[0].fecha || null;
      }
      documento.fechaEntregaAjustada = false;
      documento.motivoFecha = '';
      documento.vecinoReferencia = '';
      documento.fechaCarga = '';
      documento.fechaEntregaLinea = '';
    });

    // T-054 punto 6: día de carga de clientes en CLIENTES_FECHA_ENTREGA por vecinos
    // de la misma serie (en el mismo CSV y en DOCUMENTOS) o regla del día anterior.
    const tieneEntrega = patronesEntrega.length > 0 && documentos.some(
      d => d && d.tipoDoc === 'SALIDA' && this._esClienteFechaEntrega_(d.entidad, patronesEntrega)
    );
    if (tieneEntrega) {
      const documentosExistentes = this._documentos_();
      const indiceVecinos = this._indiceVecinosPorSerie_(documentos, documentosExistentes, patronesEntrega);

      documentos.forEach(documento => {
        if (!documento || documento.tipoDoc !== 'SALIDA') return;
        if (!this._esClienteFechaEntrega_(documento.entidad, patronesEntrega)) return;
        documento.fechaEntregaAjustada = true;

        const fechaDocOrig = documento.fecha || (documento.lineasTodas[0] && documento.lineasTodas[0].fecha) || '';
        const calculoDoc = fechaDocOrig ? this._calcularDiaCarga_(documento, fechaDocOrig, indiceVecinos) : null;

        if (calculoDoc) {
          documento.fechaCarga = calculoDoc.fecha;
          documento.motivoFecha = calculoDoc.motivo_fecha;
          documento.vecinoReferencia = calculoDoc.vecino_referencia;
          documento.fechaEntregaLinea = calculoDoc.motivo_fecha === 'VECINOS'
            ? `Albarán ${documento.numero}, entrega ${this._ddMm_(fechaDocOrig)} → se apunta el ${this._ddMm_(calculoDoc.fecha)} (va con el ${calculoDoc.vecino_numero})`
            : `Albarán ${documento.numero}, entrega ${this._ddMm_(fechaDocOrig)} → se apunta el ${this._ddMm_(calculoDoc.fecha)} (regla del día anterior)`;
        }

        const listas = [
          documento.lineasTodas,
          Array.isArray(documento.lineasOk) ? documento.lineasOk : [],
          Array.isArray(documento.lineasPendiente) ? documento.lineasPendiente : [],
          Array.isArray(documento.lineasPendientes) ? documento.lineasPendientes : []
        ];
        const vistas = new Set();
        for (const lista of listas) {
          for (const linea of lista) {
            if (!linea || vistas.has(linea)) continue;
            vistas.add(linea);
            const fOrig = linea.fecha || fechaDocOrig || '';
            if (fOrig) {
              const calc = fOrig === fechaDocOrig && calculoDoc
                ? calculoDoc
                : this._calcularDiaCarga_(documento, fOrig, indiceVecinos);
              linea.fecha_documento_original = fOrig;
              linea.fecha = calc.fecha;
              linea.motivo_fecha = calc.motivo_fecha;
              linea.vecino_referencia = calc.vecino_referencia;
            }
          }
        }
      });
    }

    return {
      tipo: parseado.tipo,
      parseado,
      clasificadas,
      documentos,
      resumen: this._resumen_(clasificadas, documentos)
    };
  }

  _documentos_() {
    return (this.repo && typeof this.repo.getDocumentos === 'function') ? this.repo.getDocumentos() : [];
  }

  _importaciones_() {
    return (this.repo && typeof this.repo.getImportaciones === 'function') ? this.repo.getImportaciones() : [];
  }

  _buscarDocumento_(documentos, documento) {
    const clave = documento.clave || this._claveDocumento_(documento.tipoDoc, documento.serie, documento.numero);
    return documentos.find(doc => this._claveDocumentoExistente_(doc) === clave) || null;
  }

  _fechaIso_(valor) {
    if (valor === null || valor === undefined || valor === '') return '';
    const normFn = (IMPORTACIONES_FECHAS_NODE && typeof IMPORTACIONES_FECHAS_NODE.normalizarFechaNegocio === 'function')
      ? IMPORTACIONES_FECHAS_NODE.normalizarFechaNegocio
      : (typeof normalizarFechaNegocio === 'function' ? normalizarFechaNegocio : null);
    if (normFn) {
      try {
        return normFn(valor);
      } catch (e) {}
    }
    if (valor instanceof Date) {
      return isNaN(valor.getTime()) ? '' : valor.toISOString().slice(0, 10);
    }
    const m = String(valor).trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return m ? m[1] : '';
  }

  _horaMadrid_(fechaHora) {
    if (!fechaHora) return '';
    const dt = fechaHora instanceof Date ? fechaHora : new Date(fechaHora);
    if (isNaN(dt.getTime())) return '';
    try {
      const partes = new Intl.DateTimeFormat('es-ES', {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(dt);
      const hh = (partes.find(p => p.type === 'hour') || {}).value;
      const mm = (partes.find(p => p.type === 'minute') || {}).value;
      if (hh && mm) return `${hh === '24' ? '00' : hh}:${mm}`;
    } catch (e) {}
    return dt.toISOString().slice(11, 16);
  }

  _extraerLineasActivas_(datos, doc, tipo) {
    const fn = (IMPORTACIONES_CORRECCION_NODE && typeof IMPORTACIONES_CORRECCION_NODE.extraerLineasActivasDocumento_ === 'function')
      ? IMPORTACIONES_CORRECCION_NODE.extraerLineasActivasDocumento_
      : (typeof extraerLineasActivasDocumento_ === 'function' ? extraerLineasActivasDocumento_ : null);
    if (!fn) throw new Error('extraerLineasActivasDocumento_ no está disponible');
    return fn(datos, doc, tipo);
  }

  _esSubconjuntoEstrictoLineas_(lineasNuevas, lineasViejas) {
    const nuevas = Array.isArray(lineasNuevas) ? lineasNuevas : [];
    const viejas = Array.isArray(lineasViejas) ? lineasViejas : [];
    if (nuevas.length === 0 || viejas.length === 0 || nuevas.length >= viejas.length) {
      return false;
    }
    const conteoViejas = new Map();
    for (const v of viejas) {
      const clave = `${this._normalizar_(v && v.articulo)}|${this._normalizar_(v && v.envase)}|${Math.abs(Number(v && v.cajas) || 0)}`;
      conteoViejas.set(clave, (conteoViejas.get(clave) || 0) + 1);
    }
    for (const n of nuevas) {
      const est = String((n && n.estado) || '').trim().toUpperCase();
      if (est && est !== 'OK') return false;
      const cajas = Math.abs(Number(n && n.cajas) || 0);
      const clave = `${this._normalizar_(n && n.articulo)}|${this._normalizar_(n && n.envase)}|${cajas}`;
      const disp = conteoViejas.get(clave) || 0;
      if (disp <= 0) return false;
      conteoViejas.set(clave, disp - 1);
    }
    return true;
  }

  _avisoIncompleto_(documento, nuevasCount, viejasCount) {
    const alb = [documento && documento.serie, documento && documento.numero].filter(Boolean).join('/');
    return `${alb}: el informe trae ${nuevasCount} de ${viejasCount} líneas. Se mantienen las ${viejasCount}. Si de verdad se borraron en Hispatec, corrígelo desde Correcciones.`;
  }

  _rangoCsv_(preparado) {
    const lineas = (preparado && preparado.parseado && Array.isArray(preparado.parseado.lineas))
      ? preparado.parseado.lineas
      : [];
    let min = '';
    let max = '';
    for (const l of lineas) {
      if (!l) continue;
      const f = this._fechaIso_(l.fecha_documento_original || l.fecha);
      if (!f) continue;
      if (!min || f < min) min = f;
      if (!max || f > max) max = f;
    }
    return { min, max };
  }

  _prefijosSalida_() {
    const prefijosBase = (IMPORTACIONES_CONFIG_NODE && IMPORTACIONES_CONFIG_NODE.PREFIJOS_SERIES_IMPORTACION)
      ? IMPORTACIONES_CONFIG_NODE.PREFIJOS_SERIES_IMPORTACION
      : (typeof PREFIJOS_SERIES_IMPORTACION !== 'undefined' ? PREFIJOS_SERIES_IMPORTACION : { prefijosSalida: ['AVT'] });
    return Array.isArray(prefijosBase && prefijosBase.prefijosSalida) ? prefijosBase.prefijosSalida : ['AVT'];
  }

  _detectarHuecosVentas_(preparado, documentosExistentes) {
    if (!preparado || preparado.tipo !== 'VENTAS') return [];
    const rango = this._rangoCsv_(preparado);
    if (!rango.min || !rango.max) return [];
    const prefijosSalida = this._prefijosSalida_();
    const porSerie = new Map();

    for (const doc of (Array.isArray(preparado.documentos) ? preparado.documentos : [])) {
      if (!doc || doc.tipoDoc !== 'SALIDA') continue;
      const serie = String(doc.serie || '').trim();
      if (!serie) continue;
      const serieUpper = serie.toUpperCase();
      const cuentaSerie = prefijosSalida.some(p => serieUpper.startsWith(String(p || '').trim().toUpperCase()));
      if (!cuentaSerie) continue;

      const lineas = Array.isArray(doc.lineasTodas) ? doc.lineasTodas : [];
      const todasAbonoOIgnoradas = lineas.length > 0 && lineas.every(l => {
        const est = String((l && l.estado) || '').trim().toUpperCase();
        return est === 'ABONO' || est === 'SERIE_IGNORADA';
      });
      const numStr = String(doc.numero === null || doc.numero === undefined ? '' : doc.numero).trim();
      if (!/^\d+$/.test(numStr)) continue;
      const num = Number(numStr);

      if (!porSerie.has(serieUpper)) {
        porSerie.set(serieUpper, { serie, numeros: new Set(), tieneNoAbono: false });
      }
      const entry = porSerie.get(serieUpper);
      entry.numeros.add(num);
      if (!todasAbonoOIgnoradas) entry.tieneNoAbono = true;
    }

    const existentesPorSerie = new Map();
    for (const doc of (Array.isArray(documentosExistentes) ? documentosExistentes : [])) {
      if (!doc) continue;
      const tipo = String(doc.tipo_documento || '').trim().toUpperCase();
      if (tipo !== 'SALIDA' && tipo !== 'VENTA') continue;
      const fDoc = this._fechaIso_(doc.fecha_documento);
      if (!fDoc || fDoc < rango.min || fDoc > rango.max) continue;
      const sUpper = String(doc.serie || '').trim().toUpperCase();
      const nStr = String(doc.numero === null || doc.numero === undefined ? '' : doc.numero).trim();
      if (!sUpper || !/^\d+$/.test(nStr)) continue;
      if (!existentesPorSerie.has(sUpper)) existentesPorSerie.set(sUpper, new Set());
      existentesPorSerie.get(sUpper).add(Number(nStr));
    }

    const avisos = [];
    for (const [serieUpper, info] of porSerie.entries()) {
      if (!info.tieneNoAbono || info.numeros.size < 2) continue;
      let min = Infinity;
      let max = -Infinity;
      for (const n of info.numeros) {
        if (n < min) min = n;
        if (n > max) max = n;
      }
      const existentesSerie = existentesPorSerie.get(serieUpper);
      if (!existentesSerie || existentesSerie.size === 0) continue;

      const faltantes = Array.from(existentesSerie)
        .filter(n => n > min && n < max && !info.numeros.has(n))
        .sort((a, b) => a - b);
      if (faltantes.length === 0) continue;

      const primeros = faltantes.slice(0, 10);
      const resto = faltantes.length - primeros.length;
      const detalle = primeros.join(', ') + (resto > 0 ? ` y ${resto} más` : '');
      const frase = faltantes.length === 1
        ? `no trae 1 albarán de ${info.serie} que ya estaba importado`
        : `no trae ${faltantes.length} albaranes de ${info.serie} que ya estaban importados`;
      avisos.push(`El informe parece incompleto: ${frase} (${detalle}). Revisa el filtro del informe.`);
    }
    return avisos;
  }

  _detectarRecepcionesDesaparecidas_(preparado, documentosExistentes, movimientos, capas) {
    if (!preparado || (preparado.tipo !== 'RECEPCIONES' && preparado.tipo !== 'COMPRAS')) return [];
    const rango = this._rangoCsv_(preparado);
    if (!rango.min || !rango.max) return [];

    const clavesCsv = new Set();
    for (const doc of (Array.isArray(preparado.documentos) ? preparado.documentos : [])) {
      if (!doc) continue;
      clavesCsv.add(doc.clave || this._claveDocumento_(doc.tipoDoc, doc.serie, doc.numero));
    }

    const desaparecidos = [];
    for (const doc of (Array.isArray(documentosExistentes) ? documentosExistentes : [])) {
      if (!doc) continue;
      const tipo = String(doc.tipo_documento || '').trim().toUpperCase();
      if (tipo !== 'COMPRA' && tipo !== 'RECEPCION' && tipo !== 'ENTRADA') continue;
      if (String(doc.estado_proceso || '').trim().toUpperCase() === 'ANULADO') continue;

      const fechaDoc = this._fechaIso_(doc.fecha_documento);
      if (!fechaDoc || fechaDoc < rango.min || fechaDoc > rango.max) continue;

      const clave = this._claveDocumento_('ENTRADA', doc.serie, doc.numero);
      if (clavesCsv.has(clave)) continue;

      const activas = this._extraerLineasActivas_({ movimientos, estado: { capas } }, doc, 'ENTRADA');
      if (!activas || activas.lineas.length === 0) continue;

      const alb = [doc.serie, doc.numero].filter(Boolean).join('/');
      const prov = this._nombreLegible_(doc.entidad_nombre || '') || 'Sin proveedor';
      const ddMm = this._ddMm_(fechaDoc);
      const totalCajas = activas.lineas.reduce((s, l) => s + Math.abs(Number(l.cajas) || 0), 0);
      const detalle = activas.lineas
        .map(l => `${this._nombreLegible_(l.articulo)} ${Math.round(Math.abs(Number(l.cajas) || 0))} cj`)
        .join(', ');
      const aviso = `${alb} (${[prov, ddMm, detalle].filter(Boolean).join(', ')}) ya no está en el informe de Hispatec`;
      desaparecidos.push({
        doc,
        clave,
        fechaDoc,
        lineasActivas: activas.lineas,
        totalCajas,
        aviso
      });
    }
    return desaparecidos;
  }

  _indiceRecuentosPrevios_(movimientos) {
    const anulados = new Set();
    for (const m of (Array.isArray(movimientos) ? movimientos : [])) {
      if (m && String(m.tipo_movimiento || '').toUpperCase() === 'ANULACION' && m.id_movimiento_ref) {
        anulados.add(String(m.id_movimiento_ref).trim());
      }
    }
    const indice = new Map();
    for (const m of (Array.isArray(movimientos) ? movimientos : [])) {
      if (!m) continue;
      if (String(m.tipo_movimiento || '').trim().toUpperCase() !== 'AJUSTE') continue;
      if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
      if (anulados.has(String(m.id_movimiento || '').trim())) continue;
      const motivo = String(m.motivo_ajuste || '').trim().toUpperCase();
      const docRef = String(m.id_documento_ref || '').trim().toUpperCase();
      if (motivo !== 'RECUENTO' && motivo !== 'ANCLAJE' && !docRef.startsWith('ANCLAJE')) continue;

      const fechaRec = this._fechaIso_(m.fecha_negocio);
      if (!fechaRec) continue;
      const key = `${this._normalizar_(m.codigo_articulo)}|${this._normalizar_(m.codigo_envase)}`;
      if (!indice.has(key)) indice.set(key, []);
      indice.get(key).push({
        fechaRec,
        fechaHora: m.fecha_hora || '',
        hora: this._horaMadrid_(m.fecha_hora)
      });
    }
    for (const lista of indice.values()) {
      lista.sort((a, b) => (b.fechaRec.localeCompare(a.fechaRec) || String(b.fechaHora).localeCompare(String(a.fechaHora))));
    }
    return indice;
  }

  _avisoRecuentoPrevioDoc_(documento, indiceRecuentos) {
    if (!documento || documento.tipoDoc !== 'SALIDA' || !indiceRecuentos || indiceRecuentos.size === 0) return '';
    const lineasOk = Array.isArray(documento.lineasOk) ? documento.lineasOk : [];
    const coincidencias = [];
    for (const linea of lineasOk) {
      const fechaLinea = this._fechaIso_(linea && linea.fecha);
      if (!fechaLinea) continue;
      const key = `${this._normalizar_(linea.articulo)}|${this._normalizar_(linea.envase)}`;
      const lista = indiceRecuentos.get(key);
      if (!lista || lista.length === 0) continue;
      const match = lista.find(r => r.fechaRec >= fechaLinea);
      if (!match) continue;
      coincidencias.push({
        artLegible: this._nombreLegible_(linea.articulo),
        cajas: Math.round(Math.abs(Number(linea.cajas) || 0)),
        ddMmLinea: this._ddMm_(fechaLinea),
        ddMmRec: this._ddMm_(match.fechaRec),
        hora: match.hora
      });
    }
    if (coincidencias.length === 0) return '';
    const alb = [documento.serie, documento.numero].filter(Boolean).join('/');
    if (coincidencias.length === 1) {
      const c = coincidencias[0];
      return `${alb} · ${c.artLegible} · ${c.cajas} cj (${c.ddMmLinea}): hay un recuento de ${c.artLegible} del ${c.ddMmRec}${c.hora ? ` a las ${c.hora}` : ''}. Si ese recuento ya tenía esta venta descontada, se restará dos veces.`;
    }
    const detalle = coincidencias.map(c =>
      `${c.artLegible} · ${c.cajas} cj (${c.ddMmLinea}, recuento del ${c.ddMmRec}${c.hora ? ` a las ${c.hora}` : ''})`
    ).join('; ');
    return `${alb}: hay recuentos previos para ${detalle}. Si esos recuentos ya tenían estas ventas descontadas, se restarán dos veces.`;
  }

  _registrarDesaparecidosErp_(desaparecidos, importacion) {
    if (!this.repo || !Array.isArray(desaparecidos) || desaparecidos.length === 0) return;
    const pendientes = typeof this.repo.getPendientes === 'function' ? this.repo.getPendientes() : [];
    const existentes = new Set();
    for (const p of pendientes) {
      if (!p) continue;
      if (String(p.motivo || '').trim().toUpperCase() !== 'DESAPARECIDO_EN_ERP') continue;
      existentes.add(this._claveDocumento_(p.tipo_doc, p.serie, p.numero));
    }
    const ahoraIso = this._ahoraIso_();
    const nuevos = [];
    for (const item of desaparecidos) {
      if (!item || existentes.has(item.clave)) continue;
      existentes.add(item.clave);
      const primera = item.lineasActivas[0] || {};
      nuevos.push({
        id_pendiente: this._nuevoId_('PEND'),
        id_importacion: importacion.id_importacion,
        tipo_doc: 'ENTRADA',
        serie: String(item.doc.serie || '').trim(),
        numero: String(item.doc.numero || '').trim(),
        linea: '',
        fecha_negocio: item.fechaDoc || '',
        entidad: String(item.doc.entidad_nombre || '').trim(),
        articulo: String(primera.articulo || ''),
        envase: String(primera.envase || ''),
        cajas: Number(item.totalCajas || 0),
        kg: '',
        motivo: 'DESAPARECIDO_EN_ERP',
        estado: 'PENDIENTE',
        fecha_alta: ahoraIso,
        fecha_resolucion: ''
      });
    }
    if (nuevos.length === 0) return;
    if (typeof this.repo.appendPendientes === 'function') {
      this.repo.appendPendientes(nuevos);
    } else if (typeof this.repo.savePendientes === 'function') {
      this.repo.savePendientes(pendientes.concat(nuevos));
    }
  }

  _estadoDocumento_(documento, documentos, contexto = null) {
    const existente = this._buscarDocumento_(documentos, documento);
    if (!existente) return { estado: 'NUEVO', existente: null };
    const firmaExistente = String(existente.firma_lineas || '').trim();
    if (!firmaExistente) {
      return { estado: 'YA_IMPORTADO', existente };
    }
    const entidadExistente = this._normalizar_(existente.entidad_nombre);
    const entidadNueva = this._normalizar_(documento.entidad);
    if (firmaExistente === documento.firma) {
      if (entidadNueva && entidadExistente !== entidadNueva) {
        return { estado: 'MODIFICADO_EN_ERP', existente };
      }
      return { estado: 'YA_IMPORTADO', existente };
    }
    if (entidadExistente !== entidadNueva) {
      return { estado: 'MODIFICADO_EN_ERP', existente };
    }
    if (documento.tipoDoc === 'SALIDA' && contexto && Array.isArray(contexto.movimientos)) {
      const viejas = this._extraerLineasActivas_(
        { movimientos: contexto.movimientos, estado: { capas: Array.isArray(contexto.capas) ? contexto.capas : [] } },
        existente,
        'SALIDA'
      );
      const lineasViejas = (viejas && Array.isArray(viejas.lineas)) ? viejas.lineas : [];
      const lineasNuevas = Array.isArray(documento.lineasTodas) ? documento.lineasTodas : [];
      if (this._esSubconjuntoEstrictoLineas_(lineasNuevas, lineasViejas)) {
        return {
          estado: 'FALTA_EN_INFORME',
          existente,
          lineasViejasCount: lineasViejas.length,
          lineasNuevasCount: lineasNuevas.length
        };
      }
    }
    return { estado: 'MODIFICADO_EN_ERP', existente };
  }

  _clonarEstado_(estado) {
    const clonarFn = (this.movementService && this.movementService.libro && typeof this.movementService.libro.clonarEstadoLibro === 'function')
      ? this.movementService.libro.clonarEstadoLibro
      : (IMPORTACIONES_LIBRO_NODE && typeof IMPORTACIONES_LIBRO_NODE.clonarEstadoLibro === 'function'
        ? IMPORTACIONES_LIBRO_NODE.clonarEstadoLibro
        : (typeof clonarEstadoLibro === 'function' ? clonarEstadoLibro : null));
    if (typeof clonarFn === 'function') return clonarFn(estado);
    return {
      capas: Array.isArray(estado && estado.capas) ? estado.capas.map(capa => ({ ...capa })) : [],
      stock: estado && estado.stock ? { ...estado.stock } : {},
      consumosPorMovimiento: JSON.parse(JSON.stringify(
        estado && estado.consumosPorMovimiento ? estado.consumosPorMovimiento : {}
      ))
    };
  }

  _esBajoPedido_(articulo, envase) {
    if (!this.catalogoService) return false;
    if (typeof this.catalogoService.esBajoPedido === 'function') {
      return Boolean(this.catalogoService.esBajoPedido(articulo, envase));
    }
    if (typeof this.catalogoService.clasificar === 'function') {
      const res = this.catalogoService.clasificar(articulo, envase);
      return Boolean(res && res.atributos && res.atributos.CONFECCION === 'BAJO_PEDIDO');
    }
    return false;
  }

  _obtenerReceta_(articulo, envase, fecha) {
    if (this.recetasService && typeof this.recetasService.obtenerReceta === 'function') {
      return this.recetasService.obtenerReceta(articulo, envase, fecha);
    }
    if (this._esBajoPedido_(articulo, envase)) {
      const cfg = this.catalogoService && typeof this.catalogoService.obtenerConfigBajoPedido === 'function'
        ? this.catalogoService.obtenerConfigBajoPedido(articulo, envase)
        : { origenes: [] };
      const origenes = (Array.isArray(cfg && cfg.origenes) ? cfg.origenes : []).map((o, idx) => ({
        articulo: this._normalizar_(o && o.articulo),
        envase: this._normalizar_(o && o.envase),
        prioridad: idx + 1
      })).filter(o => o.articulo);
      return {
        id_receta: 'BAJO_PEDIDO',
        destino_articulo: this._normalizar_(articulo),
        destino_envase: this._normalizar_(envase),
        modo: 'PREGUNTAR',
        origenes,
        rendimiento: 1,
        activa: true,
        desde: '',
        es_compatibilidad_bajo_pedido: true
      };
    }
    return null;
  }

  _formatearRendimiento_(valor) {
    const n = Number(valor || 1);
    if (!Number.isFinite(n)) return '1';
    return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
  }

  _motor_() {
    const resolverSalida = (IMPORTACIONES_MOTOR_NODE && typeof IMPORTACIONES_MOTOR_NODE.resolverSalida_ === 'function')
      ? IMPORTACIONES_MOTOR_NODE.resolverSalida_
      : (typeof resolverSalida_ === 'function' ? resolverSalida_ : null);
    const saldarDeudas = (IMPORTACIONES_MOTOR_NODE && typeof IMPORTACIONES_MOTOR_NODE.saldarDeudas_ === 'function')
      ? IMPORTACIONES_MOTOR_NODE.saldarDeudas_
      : (typeof saldarDeudas_ === 'function' ? saldarDeudas_ : null);
    const origenesDisponibles = (IMPORTACIONES_MOTOR_NODE && typeof IMPORTACIONES_MOTOR_NODE.origenesDisponiblesEnEstado_ === 'function')
      ? IMPORTACIONES_MOTOR_NODE.origenesDisponiblesEnEstado_
      : (typeof origenesDisponiblesEnEstado_ === 'function' ? origenesDisponiblesEnEstado_ : null);
    if (!resolverSalida || !saldarDeudas) {
      throw new Error('MotorConciliacion no está disponible en ImportacionService');
    }
    return {
      resolverSalida_: resolverSalida,
      saldarDeudas_: saldarDeudas,
      origenesDisponiblesEnEstado_: origenesDisponibles
    };
  }

  /**
   * Resuelve qué combinaciones `(articulo, envase)` en `estado` corresponden a un origen
   * de receta y tienen stock disponible > 0 (delegado en MotorConciliacion).
   * @private
   */
  _origenesDisponiblesEnEstado_(estado, origSpec) {
    const motor = this._motor_();
    return motor.origenesDisponiblesEnEstado_(estado, origSpec);
  }

  _partidaConfeccion_(fecha) {
    const m = String(fecha || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `CONFECCIÓN ${m[3]}/${m[2]}` : 'CONFECCIÓN';
  }

  _nombreLegible_(texto) {
    if (IMPORTACIONES_NOMBRES_NODE && typeof IMPORTACIONES_NOMBRES_NODE.nombreLegible_ === 'function') {
      return IMPORTACIONES_NOMBRES_NODE.nombreLegible_(texto);
    }
    if (typeof nombreLegible_ === 'function') return nombreLegible_(texto);
    return String(texto || '').trim();
  }

  _resumirConfeccionado_(items) {
    const mapa = new Map();
    for (const item of (Array.isArray(items) ? items : [])) {
      if (!item || Number(item.cajas || 0) <= 0) continue;
      const art = this._normalizar_(item.articulo);
      const env = this._normalizar_(item.envase);
      const clave = `${art}|${env}`;
      if (!mapa.has(clave)) {
        mapa.set(clave, {
          articulo: art,
          envase: env,
          cajas: 0,
          etiqueta: this._nombreLegible_(art)
        });
      }
      mapa.get(clave).cajas += Number(item.cajas || 0);
    }
    const lista = Array.from(mapa.values());
    const texto = lista.length > 0
      ? `Confeccionado para pedidos: ${lista.map(item => `${item.cajas} ${item.etiqueta}`).join(' · ')}`
      : '';
    return { lista, texto };
  }

  _cajasDeLinea_(linea) {
    if (!linea || linea.cajas === null || linea.cajas === undefined || linea.cajas === '') return 0;
    const n = Number(linea.cajas);
    return Number.isFinite(n) ? Math.abs(n) : 0;
  }

  /**
   * Calcula el desglose completo de cajas del CSV y comprueba la invariante de integridad (T-062 regla 5):
   * `cajas_csv === suma de los 9 estados` (sin incluir `cajas_con_deuda`, que es detalle de aplicadas).
   * @private
   */
  _calcularIntegridadCajas_(preparado, clasificados, cajasAplicadasPorClave, cajasConDeuda = 0, deudasSaldadas = 0) {
    const lineasParseadas = (preparado && preparado.parseado && Array.isArray(preparado.parseado.lineas))
      ? preparado.parseado.lineas
      : [];
    const cajasCsvPorClave = new Map();
    let cajasCsv = 0;
    for (let i = 0; i < lineasParseadas.length; i++) {
      const l = lineasParseadas[i];
      const cj = this._cajasDeLinea_(l);
      cajasCsv += cj;
      const clave = this._claveDocumento_(l && l.tipoDoc, l && l.serie, l && l.numero);
      cajasCsvPorClave.set(clave, (cajasCsvPorClave.get(clave) || 0) + cj);
    }

    const conteos = {
      cajas_csv: cajasCsv,
      cajas_aplicadas: 0,
      cajas_no_seguidas: 0,
      cajas_cliente_excluido: 0,
      cajas_anteriores_corte: 0,
      cajas_serie_ignorada: 0,
      cajas_abono: 0,
      cajas_pendiente_catalogo: 0,
      cajas_ya_importadas: 0,
      cajas_error: 0,
      cajas_con_deuda: Number(cajasConDeuda || 0),
      deudas_saldadas: Number(deudasSaldadas || 0)
    };

    const sumaPorClave = new Map();
    const docInfoPorClave = new Map();
    const listaClasificados = Array.isArray(clasificados) ? clasificados : [];

    for (let i = 0; i < listaClasificados.length; i++) {
      const item = listaClasificados[i];
      const doc = item && item.documento ? item.documento : null;
      if (!doc) continue;
      const clave = doc.clave || this._claveDocumento_(doc.tipoDoc, doc.serie, doc.numero);
      const estadoDoc = String(item.estado || '').trim().toUpperCase();
      const yaExistia = estadoDoc === 'YA_IMPORTADO' || estadoDoc === 'MODIFICADO_EN_ERP' || estadoDoc === 'FALTA_EN_INFORME';
      const lineasTodas = Array.isArray(doc.lineasTodas) ? doc.lineasTodas : [];
      docInfoPorClave.set(clave, { serie: doc.serie || '', numero: doc.numero || '', tipoDoc: doc.tipoDoc || '' });

      let sumaDoc = 0;
      for (let j = 0; j < lineasTodas.length; j++) {
        const linea = lineasTodas[j];
        const cj = this._cajasDeLinea_(linea);
        const est = String((linea && linea.estado) || '').trim().toUpperCase();

        if (est === 'ANTERIOR_AL_CORTE') {
          conteos.cajas_anteriores_corte += cj;
          sumaDoc += cj;
        } else if (est === 'SERIE_IGNORADA') {
          conteos.cajas_serie_ignorada += cj;
          sumaDoc += cj;
        } else if (est === 'CLIENTE_EXCLUIDO') {
          conteos.cajas_cliente_excluido += cj;
          sumaDoc += cj;
        } else if (est === 'NO_SEGUIDA') {
          conteos.cajas_no_seguidas += cj;
          sumaDoc += cj;
        } else if (est === 'ABONO') {
          conteos.cajas_abono += cj;
          sumaDoc += cj;
        } else if (est === 'ERROR_DATOS') {
          conteos.cajas_error += cj;
          sumaDoc += cj;
        } else if (est === 'VACIA') {
          // Una línea vacía tiene 0 cajas; si trajera cajas > 0, quedaría sin sumar y dispararía el descuadre.
        } else if (est === 'PENDIENTE') {
          if (yaExistia) {
            conteos.cajas_ya_importadas += cj;
          } else {
            conteos.cajas_pendiente_catalogo += cj;
          }
          sumaDoc += cj;
        } else if (est === 'OK') {
          if (yaExistia) {
            conteos.cajas_ya_importadas += cj;
            sumaDoc += cj;
          }
          // Si el documento es NUEVO, las cajas OK se suman abajo desde cajasAplicadasPorClave (las realmente aplicadas).
        }
        // Cualquier otro estado no reconocido queda fuera intencionadamente para que salte la invariante.
      }

      if (!yaExistia && cajasAplicadasPorClave && cajasAplicadasPorClave.has(clave)) {
        const aplicadasDoc = Number(cajasAplicadasPorClave.get(clave) || 0);
        conteos.cajas_aplicadas += aplicadasDoc;
        sumaDoc += aplicadasDoc;
      }

      sumaPorClave.set(clave, (sumaPorClave.get(clave) || 0) + sumaDoc);
    }

    const sumaEstados = conteos.cajas_aplicadas
      + conteos.cajas_no_seguidas
      + conteos.cajas_cliente_excluido
      + conteos.cajas_anteriores_corte
      + conteos.cajas_serie_ignorada
      + conteos.cajas_abono
      + conteos.cajas_pendiente_catalogo
      + conteos.cajas_ya_importadas
      + conteos.cajas_error;

    const detallePorDocumento = [];
    const todasClaves = new Set([...cajasCsvPorClave.keys(), ...sumaPorClave.keys()]);
    for (const clave of todasClaves) {
      const esperado = Number(cajasCsvPorClave.get(clave) || 0);
      const contado = Number(sumaPorClave.get(clave) || 0);
      if (Math.abs(esperado - contado) > 1e-9) {
        const info = docInfoPorClave.get(clave) || { serie: '', numero: '', tipoDoc: '' };
        detallePorDocumento.push({
          clave,
          documento: (info.serie || info.numero) ? `${info.serie}/${info.numero}` : clave,
          cajas_csv: esperado,
          cajas_contadas: contado,
          diferencia: esperado - contado
        });
      }
    }

    const cuadra = Math.abs(conteos.cajas_csv - sumaEstados) <= 1e-9 && detallePorDocumento.length === 0;
    return {
      conteos,
      sumaEstados,
      cuadra,
      detallePorDocumento
    };
  }

  _asignarConteosIntegridadImportacion_(importacion, conteos) {
    if (!importacion || !conteos) return;
    importacion.cajas_csv = Number(conteos.cajas_csv || 0);
    importacion.cajas_aplicadas = Number(conteos.cajas_aplicadas || 0);
    importacion.cajas_no_seguidas = Number(conteos.cajas_no_seguidas || 0);
    importacion.cajas_cliente_excluido = Number(conteos.cajas_cliente_excluido || 0);
    importacion.cajas_anteriores_corte = Number(conteos.cajas_anteriores_corte || 0);
    importacion.cajas_serie_ignorada = Number(conteos.cajas_serie_ignorada || 0);
    importacion.cajas_abono = Number(conteos.cajas_abono || 0);
    importacion.cajas_pendiente_catalogo = Number(conteos.cajas_pendiente_catalogo || 0);
    importacion.cajas_ya_importadas = Number(conteos.cajas_ya_importadas || 0);
    importacion.cajas_error = Number(conteos.cajas_error || 0);
    importacion.cajas_con_deuda = Number(conteos.cajas_con_deuda || 0);
    importacion.deudas_saldadas = Number(conteos.deudas_saldadas || 0);
  }

  _lanzarErrorIntegridad_(integridad) {
    const detalle = (integridad.detallePorDocumento || [])
      .map(d => `${d.documento}: csv=${d.cajas_csv}, contadas=${d.cajas_contadas}, dif=${d.diferencia}`)
      .join('; ');
    const err = new Error(
      `Error de integridad en la importación: cajas_csv (${integridad.conteos.cajas_csv}) ≠ suma de estados (${integridad.sumaEstados})` +
      (detalle ? `. Detalle: ${detalle}` : '')
    );
    err.errorCode = 'DESCUADRE_INTEGRIDAD';
    err.detallePorDocumento = integridad.detallePorDocumento || [];
    err.integridad = integridad;
    throw err;
  }

  /**
   * Aplica las líneas OK de un documento sobre el estado en memoria usando el motor único
   * `MotorConciliacion.resolverSalida_` para toda salida (T-062).
   * Toda venta se aplica siempre: nunca devuelve STOCK_INSUFICIENTE ni CONFIRMADO_PARCIAL por stock.
   *
   * @private
   */
  _aplicarDocumentoEnMemoria_(estadoInicial, documento, ctx) {
    let estado = estadoInicial;
    const tipoDoc = documento.tipoDoc === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
    const serie = String(documento.serie || '').trim();
    const numero = String(documento.numero || '').trim();
    const docId = ctx.docId;
    const ahora = ctx.ahora;
    const usuario = ctx.usuario || 'SISTEMA';
    const simulado = Boolean(ctx.simulado);
    const lineasOk = Array.isArray(documento.lineasOk) ? documento.lineasOk : [];
    const movimientosDocumento = [];
    const confeccionadoDocumento = [];
    const deudasDocumento = [];
    const recetasAplicadasDocumento = [];
    const lineasAplicadas = [];
    const motor = this._motor_();

    for (let i = 0; i < lineasOk.length; i++) {
      const linea = lineasOk[i];
      const esEntrada = tipoDoc === 'ENTRADA';
      const cajas = Number(linea.cajas);
      const numLinea = (linea.linea !== undefined && linea.linea !== null && String(linea.linea).trim() !== '')
        ? String(linea.linea).trim()
        : String(i + 1);
      const fechaLinea = linea.fecha || documento.fecha || '';
      const kgLinea = (linea.kg !== undefined && linea.kg !== null && linea.kg !== '')
        ? Number(linea.kg)
        : '';

      if (esEntrada) {
        const seqMov = ctx.nextSeq();
        const mov = {
          id_movimiento: simulado ? `SIM-MOV-${seqMov}` : this._nuevoId_('MOV'),
          fecha_hora: ahora,
          tipo_movimiento: 'ENTRADA',
          id_documento_ref: docId,
          documento_ref: `${serie}/${numero}`,
          codigo_articulo: linea.articulo,
          codigo_envase: linea.envase,
          cajas,
          signo: 1,
          partida_origen: linea.partida || '',
          motivo_ajuste: '',
          usuario,
          observaciones: '',
          estado: 'CONFIRMADO',
          fecha_negocio: fechaLinea,
          entidad_nombre: String(linea.entidad || '').trim(),
          secuencia: '',
          origen_dato: 'CSV',
          kg_informativo: kgLinea,
          id_movimiento_ref: '',
          id_capa_objetivo: '',
          id_capa_creada: simulado ? `SIM-CAPA-${seqMov}` : this._nuevoId_('CAPA')
        };
        const res = this.movementService._aplicar(estado, mov);
        if (!res.ok) {
          throw new Error(`Error inesperado al aplicar la línea ${numLinea} de ${serie}/${numero}: ${res.error}`);
        }
        estado = res.estado;
        movimientosDocumento.push(mov);
        lineasAplicadas.push(linea);
        continue;
      }

      const resSalida = motor.resolverSalida_(estado, linea, {
        obtenerReceta: (art, env, f) => this._obtenerReceta_(art, env, f),
        fecha: fechaLinea,
        usuario,
        nextSeq: ctx.nextSeq,
        docId,
        serie,
        numero,
        documento_ref: `${serie}/${numero}`,
        numLinea,
        ahora,
        simulado,
        nuevoId: (prefijo) => this._nuevoId_(prefijo),
        nombreLegible: (texto) => this._nombreLegible_(texto),
        aplicarMovimiento: (est, mov) => this.movementService._aplicar(est, mov),
        origen_dato: 'CSV'
      });

      estado = resSalida.estado;
      for (const m of resSalida.movimientos) movimientosDocumento.push(m);
      for (const c of (resSalida.confeccionado || [])) confeccionadoDocumento.push(c);
      for (const d of (resSalida.deudas || [])) deudasDocumento.push(d);
      for (const r of (resSalida.recetasAplicadas || [])) recetasAplicadasDocumento.push(r);
      lineasAplicadas.push(linea);
    }

    const cajasConDeuda = deudasDocumento.reduce((acc, d) => acc + Math.abs(Number(d && d.cajas) || 0), 0);

    return {
      ok: true,
      parcial: false,
      faltaStock: false,
      estado,
      movimientos: movimientosDocumento,
      confeccionado: confeccionadoDocumento,
      confeccionesPendientes: deudasDocumento,
      deudas: deudasDocumento,
      cajasConDeuda,
      recetasAplicadas: recetasAplicadasDocumento,
      lineasAplicadas,
      lineasSinStock: []
    };
  }

  /**
   * Aplica un tramo de documentos usando MotorConciliacion (T-062) bajo un único lock
   * y un único `_persistir`. En el último tramo (`saldarDeudas: true`) ejecuta `saldarDeudas_`
   * dentro del mismo lock y la misma persistencia, y comprueba la invariante de integridad
   * antes de escribir nada.
   *
   * @private
   */
  _aplicarLoteConConfeccion_(documentos = [], usuario = 'SISTEMA', opciones = {}) {
    const opcionesSeguras = opciones || {};
    const listaDocumentos = Array.isArray(documentos) ? documentos : [];
    const importaciones = Array.isArray(opcionesSeguras.importaciones) ? opcionesSeguras.importaciones : null;
    const importacion = opcionesSeguras.importacion || null;
    const idImportacion = String(opcionesSeguras.idImportacion || (importacion && importacion.id_importacion) || '').trim();
    const ahora = () => this._ahoraIso_();
    const totalCajasLineas = (lineas) => (Array.isArray(lineas) ? lineas : [])
      .reduce((total, linea) => total + Math.abs(Number(linea.cajas) || 0), 0);
    const motor = this._motor_();

    this.movementService._acquireLock(opcionesSeguras.timeoutMs || 30000);
    try {
      let { estado, movimientos } = this.movementService._cargarEstado();
      const documentosExistentes = Array.isArray(opcionesSeguras.documentosExistentes)
        ? opcionesSeguras.documentosExistentes
        : this.repo.getDocumentos();

      const generatedMovements = [];
      const generatedDocs = [];
      const generatedPendientes = [];
      const generatedConfecciones = [];
      const generatedDeudas = [];
      const generatedRecetas = [];
      const resultados = [];
      const cajasAplicadasTramo = new Map();
      let nuevos = 0;
      let saltados = 0;
      let modificados = 0;
      let pendientesDocs = 0;
      let secuenciaLocal = 0;
      let cajasConDeudaTramo = 0;
      let fechaMaxTramo = '';

      const crearPendiente = (linea, documento, tipoDoc, motivo) => ({
        id_pendiente: this._nuevoId_('PEND'),
        id_importacion: idImportacion,
        tipo_doc: tipoDoc,
        serie: String(documento.serie || '').trim(),
        numero: String(documento.numero || '').trim(),
        linea: linea.linea === null || linea.linea === undefined ? '' : linea.linea,
        fecha_negocio: linea.fecha || documento.fecha || '',
        entidad: String(linea.entidad || documento.entidad || '').trim(),
        articulo: linea.articulo || '',
        envase: linea.envase || '',
        cajas: linea.cajas === null || linea.cajas === undefined ? '' : Number(linea.cajas),
        kg: linea.kg === null || linea.kg === undefined ? '' : Number(linea.kg),
        motivo,
        estado: 'PENDIENTE',
        fecha_alta: ahora(),
        fecha_resolucion: ''
      });

      for (const documento of listaDocumentos) {
        const tipoDoc = documento.tipoDoc === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
        const serie = String(documento.serie || '').trim();
        const numero = String(documento.numero || '').trim();
        const clave = this._claveDocumento_(tipoDoc, serie, numero);
        const lineasOk = Array.isArray(documento.lineasOk) ? documento.lineasOk : [];
        const lineasPendiente = Array.isArray(documento.lineasPendiente) ? documento.lineasPendiente : [];
        const totalLineas = (documento.resumen && documento.resumen.totalLineas !== undefined)
          ? Number(documento.resumen.totalLineas)
          : (lineasOk.length + lineasPendiente.length);
        const fDoc = String(documento.fecha || '').trim().slice(0, 10);
        if (/^\d{4}-\d{2}-\d{2}$/.test(fDoc) && (!fechaMaxTramo || fDoc > fechaMaxTramo)) {
          fechaMaxTramo = fDoc;
        }

        const existente = documentosExistentes.find(d => this._claveDocumentoExistente_(d) === clave);
        if (existente) {
          const firmaExistente = String(existente.firma_lineas || '').trim();
          const firmaNueva = String(documento.firma || '').trim();
          if (!firmaExistente || firmaExistente === firmaNueva) {
            saltados++;
            resultados.push({
              clave,
              tipoDoc,
              serie,
              numero,
              fecha: documento.fecha || null,
              estado: 'YA_IMPORTADO',
              idDocumento: existente.id_documento || ''
            });
          } else {
            modificados++;
            resultados.push({
              clave,
              tipoDoc,
              serie,
              numero,
              fecha: documento.fecha || null,
              estado: 'MODIFICADO_EN_ERP',
              idDocumento: existente.id_documento || ''
            });
          }
          continue;
        }

        if (lineasOk.length === 0 && lineasPendiente.length === 0) {
          resultados.push({
            clave,
            tipoDoc,
            serie,
            numero,
            fecha: documento.fecha || null,
            estado: 'SIN_LINEAS_APLICABLES',
            idDocumento: ''
          });
          continue;
        }

        const docId = this._nuevoId_('DOC');
        const aplicacion = this._aplicarDocumentoEnMemoria_(estado, documento, {
          docId,
          ahora: ahora(),
          usuario: usuario || 'SISTEMA',
          simulado: false,
          nextSeq: () => ++secuenciaLocal
        });

        const diaCargaDoc = documento.fechaEntregaAjustada ? (documento.fechaCarga || '') : '';
        estado = aplicacion.estado;
        for (const mov of aplicacion.movimientos) generatedMovements.push(mov);
        for (const conf of aplicacion.confeccionado) generatedConfecciones.push(conf);
        for (const d of (aplicacion.deudas || [])) generatedDeudas.push(d);
        for (const rec of (aplicacion.recetasAplicadas || [])) generatedRecetas.push(rec);
        for (const linea of lineasPendiente) {
          generatedPendientes.push(crearPendiente(linea, documento, tipoDoc, 'SEGUIMIENTO_DESCONOCIDO'));
        }
        cajasConDeudaTramo += Number(aplicacion.cajasConDeuda || 0);

        const estadoProceso = aplicacion.lineasAplicadas.length > 0
          ? (lineasPendiente.length > 0 ? 'CONFIRMADO_PARCIAL' : 'CONFIRMADO')
          : 'PENDIENTE_REVISION';
        const cajasAplicadasDoc = totalCajasLineas(aplicacion.lineasAplicadas);
        cajasAplicadasTramo.set(clave, cajasAplicadasDoc);

        const docConfirmado = {
          id_documento: docId,
          sha256_hash: opcionesSeguras.hash || '',
          tipo_documento: tipoDoc === 'ENTRADA' ? 'COMPRA' : 'SALIDA',
          serie,
          numero,
          fecha_documento: documento.fecha || '',
          entidad_nombre: String(documento.entidad || '').trim(),
          total_lineas: totalLineas,
          total_cajas: totalCajasLineas(lineasOk),
          drive_file_id: '',
          drive_url: '',
          estado_proceso: estadoProceso,
          fecha_subida: ahora(),
          usuario_subida: usuario || 'SISTEMA',
          firma_lineas: documento.firma || '',
          dia_carga: diaCargaDoc
        };
        generatedDocs.push(docConfirmado);
        documentosExistentes.push(docConfirmado);
        nuevos++;
        resultados.push({
          clave,
          tipoDoc,
          serie,
          numero,
          fecha: documento.fecha || null,
          estado: 'NUEVO',
          estadoProceso,
          idDocumento: docId,
          cajasAplicadas: cajasAplicadasDoc,
          totalCajas: cajasAplicadasDoc,
          cajasConDeuda: Number(aplicacion.cajasConDeuda || 0),
          lineasSinStock: 0,
          confeccionado: aplicacion.confeccionado
        });
      }

      // Saldar deudas abiertas en el último tramo dentro del mismo lock y del mismo _persistir (T-062 regla 4)
      let deudasSaldadas = 0;
      let deudasParciales = 0;
      let deudasFinalesGuardar = null;
      const debeSaldar = opcionesSeguras.saldarDeudas === true;

      if (debeSaldar) {
        const existentesConf = (this.repo && typeof this.repo.getConfeccionesPendientes === 'function')
          ? this.repo.getConfeccionesPendientes()
          : [];
        const todasDeudas = existentesConf.concat(generatedDeudas);
        const hayAbiertas = todasDeudas.some(d =>
          d && String(d.estado || '').trim().toUpperCase() === 'DEUDA' && Number(d.cajas || 0) > 0
        );
        if (hayAbiertas) {
          const fechaSaldo = fechaMaxTramo || this._hoy_();
          const resSaldo = motor.saldarDeudas_(estado, todasDeudas, {
            obtenerReceta: (art, env, f) => this._obtenerReceta_(art, env, f),
            fecha: fechaSaldo,
            usuario: 'SISTEMA',
            ahora: ahora(),
            simulado: false,
            nextSeq: () => ++secuenciaLocal,
            nuevoId: (prefijo) => this._nuevoId_(prefijo),
            nombreLegible: (texto) => this._nombreLegible_(texto),
            aplicarMovimiento: (est, mov) => this.movementService._aplicar(est, mov),
            origen_dato: 'CSV'
          });
          estado = resSaldo.estado;
          for (const mov of resSaldo.movimientos) generatedMovements.push(mov);
          deudasSaldadas = resSaldo.saldadas;
          deudasParciales = resSaldo.parciales;
          if (generatedDeudas.length > 0 || resSaldo.huboCambiosDeudas) {
            deudasFinalesGuardar = resSaldo.deudas;
          }
        } else if (generatedDeudas.length > 0) {
          deudasFinalesGuardar = todasDeudas;
        }
      }

      if (importacion) {
        importacion.documentos_nuevos = Number(importacion.documentos_nuevos || 0) + nuevos;
        importacion.documentos_saltados = Number(importacion.documentos_saltados || 0) + saltados;
        importacion.documentos_modificados = Number(importacion.documentos_modificados || 0) + modificados;
        importacion.documentos_pendientes = Number(importacion.documentos_pendientes || 0) + pendientesDocs;
      }

      // Verificar integridad y actualizar contadores de cajas en IMPORTACIONES antes de escribir (T-062 regla 5)
      if (typeof opcionesSeguras.prepararIntegridadFinal === 'function') {
        const conteosFinales = opcionesSeguras.prepararIntegridadFinal({
          cajasAplicadasTramo,
          cajasConDeudaTramo,
          deudasSaldadas
        });
        if (importacion && conteosFinales) {
          this._asignarConteosIntegridadImportacion_(importacion, conteosFinales);
        }
      }

      this.movementService._persistir({
        movimientos: generatedMovements,
        movimientosExistentes: movimientos,
        estado: generatedMovements.length > 0 ? estado : null,
        documentos: generatedDocs.length > 0 ? { append: generatedDocs } : null,
        pendientes: generatedPendientes,
        importaciones: importaciones ? { records: importaciones } : null
      });

      if (deudasFinalesGuardar !== null && this.repo && typeof this.repo.saveConfeccionesPendientes === 'function') {
        this.repo.saveConfeccionesPendientes(deudasFinalesGuardar);
      } else if (!debeSaldar && generatedDeudas.length > 0 && this.repo && typeof this.repo.appendConfeccionesPendientes === 'function') {
        this.repo.appendConfeccionesPendientes(generatedDeudas);
      }

      return {
        success: true,
        status: generatedMovements.length > 0 ? 'CONFIRMADO' : 'SIN_MOVIMIENTOS',
        documentos: resultados,
        movimientosGenerados: generatedMovements.map(m => m.id_movimiento),
        pendientesGenerados: generatedPendientes.length,
        confeccionado: generatedConfecciones,
        confeccionesPendientes: generatedDeudas,
        deudasGeneradas: generatedDeudas,
        cajasConDeuda: cajasConDeudaTramo,
        deudasSaldadas,
        deudasParciales,
        recetasAplicadas: generatedRecetas,
        conteos: {
          nuevos,
          saltados,
          modificados,
          pendientes: pendientesDocs
        }
      };
    } finally {
      this.movementService._releaseLock();
    }
  }

  _movimientoSimulado_(linea, documento, secuencia) {
    const esEntrada = documento.tipoDoc === 'ENTRADA';
    const kg = (linea.kg !== undefined && linea.kg !== null && linea.kg !== '') ? Number(linea.kg) : '';
    return {
      id_movimiento: `SIM-MOV-${secuencia}`,
      fecha_hora: '',
      tipo_movimiento: esEntrada ? 'ENTRADA' : 'SALIDA',
      id_documento_ref: 'SIM-DOC',
      documento_ref: `${documento.serie || ''}/${documento.numero || ''}`,
      codigo_articulo: linea.articulo,
      codigo_envase: linea.envase,
      cajas: Number(linea.cajas),
      signo: esEntrada ? 1 : -1,
      partida_origen: linea.partida || '',
      motivo_ajuste: '',
      usuario: 'SIMULACION',
      observaciones: '',
      estado: 'CONFIRMADO',
      fecha_negocio: linea.fecha,
      entidad_nombre: String(linea.entidad || '').trim(),
      secuencia: '',
      origen_dato: 'CSV',
      kg_informativo: kg,
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: esEntrada ? `SIM-CAPA-${secuencia}` : ''
    };
  }

  /**
   * Construye las líneas que se guardan en VERSIONES_DOCUMENTO, con el estado
   * real de clasificación. Nunca marca como OK una línea sin clasificar.
   * @param {Object} documento
   * @param {string} tipoDoc
   * @param {string} serie
   * @param {string} numero
   * @returns {Array<Object>}
   * @private
   */
  _lineasVersionDocumento_(documento, tipoDoc, serie, numero) {
    const lineas = (documento && Array.isArray(documento.lineasTodas)) ? documento.lineasTodas : [];
    return lineas.map(linea => {
      const estado = linea.estado || 'ERROR_DATOS';
      return {
        tipoDoc: linea.tipoDoc || tipoDoc,
        serie: linea.serie !== undefined ? linea.serie : serie,
        numero: linea.numero !== undefined ? linea.numero : numero,
        linea: linea.linea === undefined ? '' : linea.linea,
        fecha: linea.fecha || (documento && documento.fecha) || '',
        entidad: linea.entidad || '',
        articulo: linea.articulo || '',
        envase: linea.envase || '',
        cajas: linea.cajas === undefined ? '' : linea.cajas,
        kg: linea.kg === undefined ? '' : linea.kg,
        partida: linea.partida || '',
        estado,
        seguimiento: estado,
        origenDato: linea.origenDato || 'CSV'
      };
    });
  }

  /**
   * Guarda la versión nueva de un documento MODIFICADO_EN_ERP y mantiene una sola
   * fila PENDIENTES por documento (T-027 regla 1).
   * @param {Array<Object>} items
   * @param {Object} importacion
   * @param {string} usuario
   * @private
   */
  _registrarVersionesModificadas_(items, importacion, usuario) {
    const repo = this.repo;
    if (!repo) return;

    const pendientes = typeof repo.getPendientes === 'function' ? repo.getPendientes() : [];
    const versiones = typeof repo.getVersionesDocumento === 'function' ? repo.getVersionesDocumento() : [];
    const ahoraIso = this._ahoraIso_();

    for (const item of items) {
      const doc = item.documento;
      const existente = item.existente || {};
      const tipoDoc = doc.tipoDoc === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
      const serie = String(doc.serie || '').trim();
      const numero = String(doc.numero || '').trim();
      const clave = this._claveDocumento_(tipoDoc, serie, numero);

      let pendiente = pendientes.find(p =>
        String(p.motivo || '').trim().toUpperCase() === 'MODIFICADO_EN_ERP' &&
        String(p.estado || '').trim().toUpperCase() === 'PENDIENTE' &&
        this._claveDocumento_(p.tipo_doc, p.serie, p.numero) === clave
      );
      if (!pendiente) {
        const candidatos = pendientes
          .filter(p =>
            String(p.motivo || '').trim().toUpperCase() === 'MODIFICADO_EN_ERP' &&
            this._claveDocumento_(p.tipo_doc, p.serie, p.numero) === clave
          )
          .sort((a, b) => String(b.fecha_alta || '').localeCompare(String(a.fecha_alta || '')));
        pendiente = candidatos[0] || null;
      }

      const lineasBase = Array.isArray(doc.lineasOk) ? doc.lineasOk : [];
      const cajasNuevo = lineasBase.reduce((acc, linea) => acc + Math.abs(Number(linea.cajas) || 0), 0);
      const cajasImportado = Number(existente.total_cajas || 0);
      const diferencia = cajasNuevo - cajasImportado;

      const estadoAnteriorPendiente = pendiente ? String(pendiente.estado || '').toUpperCase() : '';

      if (!pendiente) {
        pendiente = {
          id_pendiente: this._nuevoId_('PEND'),
          id_importacion: importacion.id_importacion,
          tipo_doc: tipoDoc,
          serie,
          numero,
          linea: '',
          fecha_negocio: doc.fecha || '',
          entidad: String(doc.entidad || '').trim(),
          articulo: '',
          envase: '',
          cajas: diferencia,
          kg: '',
          motivo: 'MODIFICADO_EN_ERP',
          estado: 'PENDIENTE',
          fecha_alta: ahoraIso,
          fecha_resolucion: ''
        };
        pendientes.push(pendiente);
      } else {
        pendiente.id_importacion = importacion.id_importacion;
        pendiente.fecha_negocio = doc.fecha || pendiente.fecha_negocio || '';
        pendiente.entidad = String(doc.entidad || pendiente.entidad || '').trim();
        // T-008 fija la diferencia de la primera reimportación mientras la fila
        // siga PENDIENTE; una nueva versión no debe alterar ese dato ya mostrado.
        if (estadoAnteriorPendiente !== 'PENDIENTE') pendiente.cajas = diferencia;
        pendiente.estado = 'PENDIENTE';
        pendiente.fecha_alta = ahoraIso;
        pendiente.fecha_resolucion = '';
      }

      const lineasVersion = this._lineasVersionDocumento_(doc, tipoDoc, serie, numero);

      const lineasJson = JSON.stringify(lineasVersion);
      const versionesDeEstePendiente = versiones.filter(v =>
        String(v.id_pendiente || '') === String(pendiente.id_pendiente || '') &&
        String(v.estado || '').trim().toUpperCase() === 'PENDIENTE'
      );
      const mismaVersion = versionesDeEstePendiente.find(v =>
        String(v.firma_lineas || '').trim() === String(doc.firma || '').trim() &&
        String(v.lineas_json || '') === lineasJson
      );

      for (const version of versionesDeEstePendiente) {
        if (version !== mismaVersion) {
          version.estado = 'DESCARTADA';
          version.fecha_resolucion = ahoraIso;
        }
      }

      if (mismaVersion) {
        mismaVersion.lineas_json = lineasJson;
        mismaVersion.fecha_alta = ahoraIso;
        mismaVersion.usuario = usuario || 'SISTEMA';
        mismaVersion.motivo = 'MODIFICADO_EN_ERP';
      } else {
        versiones.push({
          id_version: this._nuevoId_('VER'),
          id_pendiente: pendiente.id_pendiente,
          id_documento: existente.id_documento || '',
          firma_lineas: doc.firma || '',
          lineas_json: lineasJson,
          fecha_alta: ahoraIso,
          estado: 'PENDIENTE',
          fecha_resolucion: '',
          usuario: usuario || 'SISTEMA',
          motivo: 'MODIFICADO_EN_ERP'
        });
      }
    }

    if (typeof repo.savePendientes === 'function') {
      repo.savePendientes(pendientes);
    } else if (typeof repo.appendPendientes === 'function') {
      repo.appendPendientes(pendientes);
    }
    if (typeof repo.saveVersionesDocumento === 'function') {
      repo.saveVersionesDocumento(versiones);
    } else if (typeof repo.appendVersionesDocumento === 'function') {
      repo.appendVersionesDocumento(versiones);
    }
  }

  _resultadoDocumento_(documento, estado, existente, avisosExtra = []) {
    const lineas = Array.isArray(documento.lineasTodas) ? documento.lineasTodas : [];
    const avisos = [];
    for (const linea of lineas) {
      for (const tipo of (Array.isArray(linea.avisos) ? linea.avisos : [])) {
        avisos.push({
          tipo,
          serie: documento.serie,
          numero: documento.numero,
          linea: linea.linea,
          articulo: linea.articulo
        });
      }
    }
    for (const av of (Array.isArray(avisosExtra) ? avisosExtra : [])) {
      if (av) avisos.push(av);
    }
    const resDoc = {
      clave: documento.clave,
      tipoDoc: documento.tipoDoc,
      serie: documento.serie,
      numero: documento.numero,
      fecha: documento.fecha || null,
      estado,
      idDocumento: existente ? (existente.id_documento || '') : '',
      totalLineas: documento.totalLineas || 0,
      resumen: documento.resumen,
      lineas,
      avisos
    };
    if (documento.fechaEntregaAjustada) {
      resDoc.fechaEntregaAjustada = true;
      resDoc.fechaCarga = documento.fechaCarga || '';
      resDoc.motivoFecha = documento.motivoFecha || '';
      resDoc.vecinoReferencia = documento.vecinoReferencia || '';
      resDoc.fechaEntregaLinea = documento.fechaEntregaLinea || '';
    }
    return resDoc;
  }

  /**
   * Previsualiza la importación completa sin escribir en ninguna hoja.
   * @param {string} textoCsv
   * @returns {Object}
   */
  previsualizar(textoCsv) {
    const preparado = this._preparar_(textoCsv);
    const hash = this._hash_(textoCsv);
    const documentosExistentes = this._documentos_();
    let estado = this.movementService._cargarEstado().estado;
    const movimientosExistentes = (this.repo && typeof this.repo.getMovimientos === 'function')
      ? this.repo.getMovimientos()
      : [];
    const capasExistentes = (this.repo && typeof this.repo.getCapasFifo === 'function')
      ? this.repo.getCapasFifo()
      : (Array.isArray(estado && estado.capas) ? estado.capas : []);
    const contextoEstadoDoc = { movimientos: movimientosExistentes, capas: capasExistentes };
    const indiceRecuentos = this._indiceRecuentosPrevios_(movimientosExistentes);
    let secuencia = 0;
    const confeccionesPrev = [];
    const recetasPrev = [];
    const deudasPrev = [];
    const cajasAplicadasPorClave = new Map();
    const clasificadosPrev = [];
    let cajasConDeudaPrev = 0;
    let fechaMaxPrev = '';
    const totalCajas = (arr) => (Array.isArray(arr) ? arr : [])
      .reduce((acc, l) => acc + Math.abs(Number(l && l.cajas) || 0), 0);

    const resultados = preparado.documentos.map(documento => {
      if (this._documentoAnteriorCorte_(documento)) {
        clasificadosPrev.push({ documento, estado: 'ANTERIOR_AL_CORTE', existente: null });
        return this._resultadoDocumento_(documento, 'ANTERIOR_AL_CORTE', null);
      }
      const clasificacion = this._estadoDocumento_(documento, documentosExistentes, contextoEstadoDoc);
      clasificadosPrev.push({ documento, estado: clasificacion.estado, existente: clasificacion.existente });
      let estadoDocumento = clasificacion.estado;
      let confeccionadoDoc = [];
      let recetasDoc = [];
      let cajasAplicadasDoc = null;
      let lineasAplicadasDoc = 0;
      let cajasConDeudaDoc = 0;
      const avisosDoc = [];

      const fDoc = String(documento.fecha || '').trim().slice(0, 10);
      if (/^\d{4}-\d{2}-\d{2}$/.test(fDoc) && (!fechaMaxPrev || fDoc > fechaMaxPrev)) {
        fechaMaxPrev = fDoc;
      }

      if (estadoDocumento === 'FALTA_EN_INFORME') {
        avisosDoc.push(this._avisoIncompleto_(documento, clasificacion.lineasNuevasCount, clasificacion.lineasViejasCount));
      }

      if (!clasificacion.existente) {
        if (documento.lineasOk.length === 0 && documento.lineasPendiente.length === 0) {
          estadoDocumento = 'SIN_LINEAS_APLICABLES';
          cajasAplicadasDoc = 0;
        } else if (documento.lineasOk.length === 0) {
          estadoDocumento = 'NUEVO';
          cajasAplicadasDoc = 0;
        } else {
          const avisoRec = this._avisoRecuentoPrevioDoc_(documento, indiceRecuentos);
          if (avisoRec) avisosDoc.push(avisoRec);
          const aplicacion = this._aplicarDocumentoEnMemoria_(estado, documento, {
            docId: 'SIM-DOC',
            ahora: '',
            usuario: 'SIMULACION',
            simulado: true,
            nextSeq: () => ++secuencia
          });
          estado = aplicacion.estado;
          estadoDocumento = 'NUEVO';
          cajasAplicadasDoc = totalCajas(aplicacion.lineasAplicadas);
          cajasAplicadasPorClave.set(documento.clave, cajasAplicadasDoc);
          lineasAplicadasDoc = aplicacion.lineasAplicadas.length;
          cajasConDeudaDoc = Number(aplicacion.cajasConDeuda || 0);
          cajasConDeudaPrev += cajasConDeudaDoc;
          confeccionadoDoc = aplicacion.confeccionado;
          recetasDoc = aplicacion.recetasAplicadas || [];
          for (const item of confeccionadoDoc) confeccionesPrev.push(item);
          for (const rec of recetasDoc) recetasPrev.push(rec);
          for (const d of (aplicacion.deudas || [])) deudasPrev.push(d);
        }
      }

      const resDoc = this._resultadoDocumento_(documento, estadoDocumento, clasificacion.existente, avisosDoc);
      if (cajasAplicadasDoc !== null) resDoc.cajasAplicadas = cajasAplicadasDoc;
      if (lineasAplicadasDoc > 0) resDoc.lineasAplicadas = lineasAplicadasDoc;
      if (cajasConDeudaDoc > 0) resDoc.cajasConDeuda = cajasConDeudaDoc;
      if (confeccionadoDoc.length > 0) resDoc.confeccionado = confeccionadoDoc;
      if (recetasDoc.length > 0) resDoc.recetasAplicadas = recetasDoc;
      return resDoc;
    });

    // Simular saldo de deudas al final de la vista previa (sin escribir nada)
    let deudasSaldadasPrev = 0;
    const existentesConf = (this.repo && typeof this.repo.getConfeccionesPendientes === 'function')
      ? this.repo.getConfeccionesPendientes()
      : [];
    let deudasSimuladas = existentesConf.concat(deudasPrev);
    const hayAbiertasPrev = deudasSimuladas.some(d =>
      d && String(d.estado || '').trim().toUpperCase() === 'DEUDA' && Number(d.cajas || 0) > 0
    );
    if (hayAbiertasPrev) {
      const motor = this._motor_();
      const resSaldoPrev = motor.saldarDeudas_(estado, deudasSimuladas, {
        obtenerReceta: (art, env, f) => this._obtenerReceta_(art, env, f),
        fecha: fechaMaxPrev || this._hoy_(),
        usuario: 'SISTEMA',
        ahora: '',
        simulado: true,
        nextSeq: () => ++secuencia,
        nombreLegible: (texto) => this._nombreLegible_(texto),
        aplicarMovimiento: (est, mov) => this.movementService._aplicar(est, mov),
        origen_dato: 'CSV'
      });
      estado = resSaldoPrev.estado;
      deudasSimuladas = resSaldoPrev.deudas;
      deudasSaldadasPrev = resSaldoPrev.saldadas;
    }

    const integridad = this._calcularIntegridadCajas_(
      preparado,
      clasificadosPrev,
      cajasAplicadasPorClave,
      cajasConDeudaPrev,
      deudasSaldadasPrev
    );

    const totales = {
      documentos: resultados.length,
      nuevos: resultados.filter(doc => doc.estado === 'NUEVO' || doc.estado === 'CONFIRMADO_PARCIAL').length,
      parciales: resultados.filter(doc => doc.estado === 'CONFIRMADO_PARCIAL').length,
      yaImportados: resultados.filter(doc => doc.estado === 'YA_IMPORTADO').length,
      modificados: resultados.filter(doc => doc.estado === 'MODIFICADO_EN_ERP').length,
      incompletos: resultados.filter(doc => doc.estado === 'FALTA_EN_INFORME').length,
      anterioresCorte: resultados.filter(doc => doc.estado === 'ANTERIOR_AL_CORTE').length,
      sinLineas: resultados.filter(doc => doc.estado === 'SIN_LINEAS_APLICABLES').length,
      stockInsuficiente: 0
    };
    const avisos = resultados.reduce((lista, doc) => lista.concat(doc.avisos || []), []);
    if (preparado.tipo === 'VENTAS') {
      const avisosHuecos = this._detectarHuecosVentas_(preparado, documentosExistentes);
      for (const av of avisosHuecos) avisos.push(av);
    }
    let desaparecidosPrev = [];
    if (preparado.tipo === 'RECEPCIONES' || preparado.tipo === 'COMPRAS') {
      desaparecidosPrev = this._detectarRecepcionesDesaparecidas_(preparado, documentosExistentes, movimientosExistentes, capasExistentes);
      for (const item of desaparecidosPrev) {
        if (item && item.aviso) avisos.push(item.aviso);
      }
    }
    const resumenConfeccion = this._resumirConfeccionado_(confeccionesPrev);
    const docsFechaEntregaLista = preparado.documentos.filter((doc, i) => (
      doc && doc.fechaEntregaAjustada
      && resultados[i]
      && resultados[i].estado !== 'YA_IMPORTADO'
      && resultados[i].estado !== 'ANTERIOR_AL_CORTE'
    ));
    const docsFechaEntrega = docsFechaEntregaLista.length;
    const fechaEntregaDetalle = docsFechaEntregaLista
      .map(doc => doc.fechaEntregaLinea)
      .filter(Boolean);
    const fechaEntregaTexto = this._textoFechaEntrega_(docsFechaEntrega);

    // T-054 punto 12: avisar si al previsualizar ventas faltan los albaranes con fecha de mañana.
    let avisoFechaManana = '';
    if (preparado.tipo === 'VENTAS') {
      const patronesEntrega = this._clientesFechaEntrega_();
      if (patronesEntrega.length > 0) {
        const hoy = this._hoy_();
        let fechaMaxCsv = '';
        let hayEntregaFutura = false;
        for (const doc of preparado.documentos) {
          if (!doc) continue;
          const fDoc = String(doc.fecha || '').trim().slice(0, 10);
          if (/^\d{4}-\d{2}-\d{2}$/.test(fDoc)) {
            if (!fechaMaxCsv || fDoc > fechaMaxCsv) fechaMaxCsv = fDoc;
            if (fDoc > hoy && this._esClienteFechaEntrega_(doc.entidad, patronesEntrega)) {
              hayEntregaFutura = true;
            }
          }
        }
        if (fechaMaxCsv && fechaMaxCsv <= hoy && !hayEntregaFutura) {
          avisoFechaManana = 'Los albaranes de clientes con fecha de entrega llevan la fecha de mañana. ¿Has exportado las salidas hasta pasado mañana?';
          avisos.push(avisoFechaManana);
        }
      }
    }

    return Object.assign({
      hash,
      tipoCsv: preparado.tipo,
      resumen: preparado.resumen,
      lineasClienteExcluido: Number(preparado.resumen.porEstado.CLIENTE_EXCLUIDO || 0),
      lineasAnterioresCorte: Number(preparado.resumen.porEstado.ANTERIOR_AL_CORTE || 0),
      documentos: resultados,
      totales,
      avisos,
      avisoFechaManana,
      confeccionado: resumenConfeccion.lista,
      confeccionadoTexto: resumenConfeccion.texto,
      recetasAplicadas: recetasPrev,
      recetasLineas: recetasPrev.map(r => r.texto),
      documentosFechaEntrega: docsFechaEntrega,
      fechaEntregaTexto,
      fechaEntregaDetalle,
      recepcionesDesaparecidas: desaparecidosPrev.length,
      stockSimulado: { ...estado.stock },
      _estadoSimulado: estado,
      _deudasSimuladas: deudasSimuladas
    }, integridad.conteos);
  }

  /**
   * Confirma la importación. El servidor reparsea el archivo, comprueba el hash,
   * valida la integridad de cajas y aplica por tramos.
   * @param {string} textoCsv
   * @param {string} hashEsperado
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  confirmar(textoCsv, hashEsperado, usuario = 'SISTEMA', options = {}) {
    const hash = this._hash_(textoCsv);
    const hashRecibido = (hashEsperado === null || hashEsperado === undefined) ? '' : String(hashEsperado).trim();
    if (hashRecibido !== '' && hashRecibido.toLowerCase() !== hash) {
      return {
        success: false,
        status: 'HASH_NO_COINCIDE',
        hashCalculado: hash,
        hashEsperado: hashRecibido
      };
    }

    const preparado = this._preparar_(textoCsv);
    const importaciones = this._importaciones_();
    const importacionExistente = importaciones.find(fila =>
      String(fila.hash || '').trim().toLowerCase() === hash
    );
    if (importacionExistente && String(importacionExistente.estado || '').trim().toUpperCase() === 'CONFIRMADA') {
      const documentosExistentes = this._documentos_();
      const clasificadosRep = [];
      const documentos = preparado.documentos.map(documento => {
        if (this._documentoAnteriorCorte_(documento)) {
          clasificadosRep.push({ documento, estado: 'ANTERIOR_AL_CORTE', existente: null });
          return this._resultadoDocumento_(documento, 'ANTERIOR_AL_CORTE', null);
        }
        const ex = this._buscarDocumento_(documentosExistentes, documento);
        clasificadosRep.push({ documento, estado: 'YA_IMPORTADO', existente: ex });
        return this._resultadoDocumento_(documento, 'YA_IMPORTADO', ex);
      });
      const integridadRep = this._calcularIntegridadCajas_(preparado, clasificadosRep, new Map(), 0, 0);
      return Object.assign({
        success: true,
        status: 'YA_IMPORTADO',
        yaImportado: true,
        hash,
        idImportacion: importacionExistente.id_importacion || '',
        importacion: importacionExistente,
        resumen: preparado.resumen,
        lineasAnterioresCorte: Number(preparado.resumen.porEstado.ANTERIOR_AL_CORTE || 0),
        documentos
      }, integridadRep.conteos);
    }

    const documentosExistentes = this._documentos_();
    const movimientosConfirmar = (this.repo && typeof this.repo.getMovimientos === 'function')
      ? this.repo.getMovimientos()
      : [];
    const capasConfirmar = (this.repo && typeof this.repo.getCapasFifo === 'function')
      ? this.repo.getCapasFifo()
      : [];
    const contextoConfirmar = { movimientos: movimientosConfirmar, capas: capasConfirmar };
    const clasificados = preparado.documentos.map(documento => {
      if (this._documentoAnteriorCorte_(documento)) {
        return { documento, estado: 'ANTERIOR_AL_CORTE', existente: null };
      }
      return {
        documento,
        ...this._estadoDocumento_(documento, documentosExistentes, contextoConfirmar)
      };
    });
    const desaparecidosConfirmar = (preparado.tipo === 'RECEPCIONES' || preparado.tipo === 'COMPRAS')
      ? this._detectarRecepcionesDesaparecidas_(preparado, documentosExistentes, movimientosConfirmar, capasConfirmar)
      : [];

    // Verificación de integridad ANTES de escribir nada (T-062 regla 5)
    const cajasEsperadasAplicar = new Map();
    for (let i = 0; i < clasificados.length; i++) {
      const item = clasificados[i];
      if (!item || item.existente || item.estado !== 'NUEVO') continue;
      const okLineas = Array.isArray(item.documento.lineasOk) ? item.documento.lineasOk : [];
      if (okLineas.length > 0) {
        const sumOk = okLineas.reduce((acc, l) => acc + this._cajasDeLinea_(l), 0);
        cajasEsperadasAplicar.set(item.documento.clave, sumOk);
      }
    }
    const integridadPre = this._calcularIntegridadCajas_(preparado, clasificados, cajasEsperadasAplicar, 0, 0);
    if (!integridadPre.cuadra) {
      this._lanzarErrorIntegridad_(integridadPre);
    }

    const aplicables = clasificados
      .filter(item => !item.existente && (item.documento.lineasOk.length > 0 || item.documento.lineasPendiente.length > 0))
      .map(item => item.documento);
    const soloExcluidos = clasificados
      .filter(item => {
        if (item.existente || !item.documento.resumen || !item.documento.resumen.porEstado) return false;
        if (item.documento.lineasOk.length > 0 || item.documento.lineasPendiente.length > 0) return false;
        const excluidas = Number(item.documento.resumen.porEstado.CLIENTE_EXCLUIDO || 0);
        const total = Number(item.documento.resumen.totalLineas || 0);
        return excluidas > 0 && excluidas === total;
      })
      .map(item => item.documento);
    const saltados = clasificados.filter(item => item.estado === 'YA_IMPORTADO').length;
    const modificados = clasificados.filter(item => item.estado === 'MODIFICADO_EN_ERP').length;
    const incompletos = clasificados.filter(item => item.estado === 'FALTA_EN_INFORME').length;

    const esReanudacion = Boolean(
      importacionExistente &&
      String(importacionExistente.estado || '').trim().toUpperCase() === 'EN_CURSO'
    );

    const importacion = importacionExistente || {
      id_importacion: this._nuevoId_('IMP'),
      fecha_hora: this._ahoraIso_(),
      usuario: usuario || 'SISTEMA',
      tipo_csv: preparado.tipo,
      hash,
      documentos_nuevos: 0,
      documentos_saltados: 0,
      documentos_modificados: 0,
      documentos_incompletos: 0,
      documentos_pendientes: 0,
      lineas_ok: 0,
      lineas_no_seguidas: 0,
      lineas_abono: 0,
      lineas_series_ignoradas: 0,
      lineas_pendientes: 0,
      lineas_cliente_excluido: 0,
      lineas_anteriores_corte: 0,
      lineas_error: 0,
      estado: 'EN_CURSO',
      ultimo_tramo: 0
    };

    importacion.usuario = usuario || 'SISTEMA';
    importacion.tipo_csv = preparado.tipo;
    const porEstado = preparado.resumen.porEstado || {};
    importacion.lineas_ok = Number(porEstado.OK || 0);
    importacion.lineas_no_seguidas = Number(porEstado.NO_SEGUIDA || 0);
    importacion.lineas_abono = Number(porEstado.ABONO || 0);
    importacion.lineas_series_ignoradas = Number(porEstado.SERIE_IGNORADA || 0);
    importacion.lineas_pendientes = Number(porEstado.PENDIENTE || 0);
    importacion.lineas_cliente_excluido = Number(porEstado.CLIENTE_EXCLUIDO || 0);
    importacion.lineas_anteriores_corte = Number(porEstado.ANTERIOR_AL_CORTE || 0);
    importacion.lineas_error = Number(porEstado.ERROR_DATOS || 0);
    importacion.lineas_csv =
      importacion.lineas_ok +
      importacion.lineas_no_seguidas +
      importacion.lineas_abono +
      importacion.lineas_series_ignoradas +
      importacion.lineas_pendientes +
      importacion.lineas_cliente_excluido +
      importacion.lineas_anteriores_corte +
      importacion.lineas_error;

    if (!esReanudacion) {
      importacion.documentos_saltados = saltados;
      importacion.documentos_modificados = modificados;
      importacion.documentos_incompletos = incompletos;
    }

    let listaImportaciones = importaciones.slice();
    if (listaImportaciones.some(fila => String(fila.id_importacion || '') === String(importacion.id_importacion || ''))) {
      listaImportaciones = listaImportaciones.map(fila =>
        String(fila.id_importacion || '') === String(importacion.id_importacion || '') ? importacion : fila
      );
    } else {
      listaImportaciones.push(importacion);
    }

    const resultadosPorClave = new Map();
    const cajasAplicadasReales = new Map();
    const confeccionesConfirmadas = [];
    const confeccionesPendientesConfirmadas = [];
    const recetasConfirmadas = [];
    let cajasConDeudaTotal = 0;
    let deudasSaldadasTotal = 0;
    let conteosIntegridadFinal = integridadPre.conteos;

    const opcionesBase = {
      hash,
      idImportacion: importacion.id_importacion,
      documentosExistentes,
      importaciones: listaImportaciones,
      importacion
    };

    if (aplicables.length === 0) {
      importacion.estado = 'CONFIRMADA';
      this._asignarConteosIntegridadImportacion_(importacion, integridadPre.conteos);
      const res = this.movementService.aplicarDocumentosEnLote([], usuario, opcionesBase);
      (res.documentos || []).forEach(doc => resultadosPorClave.set(doc.clave, doc));
    } else {
      let tramo = Number(importacion.ultimo_tramo || 0);
      for (let i = 0; i < aplicables.length; i += this.umbralTramos) {
        const lote = aplicables.slice(i, i + this.umbralTramos);
        const esUltimo = (i + this.umbralTramos) >= aplicables.length;
        tramo++;
        importacion.estado = esUltimo ? 'CONFIRMADA' : 'EN_CURSO';
        importacion.ultimo_tramo = tramo;

        const opcionesTramo = Object.assign({}, opcionesBase, {
          saldarDeudas: esUltimo,
          prepararIntegridadFinal: esUltimo
            ? ({ cajasAplicadasTramo, cajasConDeudaTramo, deudasSaldadas }) => {
              const mapaFinal = new Map(cajasAplicadasReales);
              for (const [k, v] of cajasAplicadasTramo.entries()) {
                mapaFinal.set(k, v);
              }
              const integridadFinal = this._calcularIntegridadCajas_(
                preparado,
                clasificados,
                mapaFinal,
                cajasConDeudaTotal + Number(cajasConDeudaTramo || 0),
                deudasSaldadasTotal + Number(deudasSaldadas || 0)
              );
              if (!integridadFinal.cuadra) {
                this._lanzarErrorIntegridad_(integridadFinal);
              }
              conteosIntegridadFinal = integridadFinal.conteos;
              return integridadFinal.conteos;
            }
            : null
        });

        const res = this._aplicarLoteConConfeccion_(lote, usuario, opcionesTramo);
        (res.documentos || []).forEach(doc => {
          resultadosPorClave.set(doc.clave, doc);
          if (doc.estado === 'NUEVO' && typeof doc.cajasAplicadas === 'number') {
            cajasAplicadasReales.set(doc.clave, doc.cajasAplicadas);
          }
        });
        cajasConDeudaTotal += Number(res.cajasConDeuda || 0);
        deudasSaldadasTotal += Number(res.deudasSaldadas || 0);
        if (Array.isArray(res.confeccionado)) {
          for (const item of res.confeccionado) confeccionesConfirmadas.push(item);
        }
        if (Array.isArray(res.confeccionesPendientes)) {
          for (const cp of res.confeccionesPendientes) confeccionesPendientesConfirmadas.push(cp);
        }
        if (Array.isArray(res.recetasAplicadas)) {
          for (const rec of res.recetasAplicadas) recetasConfirmadas.push(rec);
        }
      }
    }

    const resultadosExcluidos = new Map();
    if (soloExcluidos.length > 0) {
      const ahora = this._ahoraIso_();
      const registros = soloExcluidos.map((documento) => {
        const idDocumento = this._nuevoId_('DOC');
        const tipoDoc = documento.tipoDoc === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
        resultadosExcluidos.set(documento.clave, {
          clave: documento.clave,
          tipoDoc,
          serie: documento.serie,
          numero: documento.numero,
          fecha: documento.fecha || null,
          estado: 'CLIENTE_EXCLUIDO',
          estadoProceso: 'CONFIRMADO',
          idDocumento
        });
        return {
          id_documento: idDocumento,
          sha256_hash: hash,
          tipo_documento: tipoDoc === 'ENTRADA' ? 'COMPRA' : 'SALIDA',
          serie: String(documento.serie || '').trim(),
          numero: String(documento.numero || '').trim(),
          fecha_documento: documento.fecha || '',
          entidad_nombre: String(documento.entidad || '').trim(),
          total_lineas: Number(documento.totalLineas || 0),
          total_cajas: 0,
          drive_file_id: '',
          drive_url: '',
          estado_proceso: 'CONFIRMADO',
          fecha_subida: ahora,
          usuario_subida: usuario || 'SISTEMA',
          firma_lineas: documento.firma || ''
        };
      });

      if (typeof this.repo.appendRecords === 'function') {
        this.repo.appendRecords('DOCUMENTOS', registros);
      } else if (typeof this.repo.appendDocumento === 'function') {
        for (const registro of registros) this.repo.appendDocumento(registro);
      }
      importacion.documentos_nuevos = Number(importacion.documentos_nuevos || 0) + registros.length;
      if (typeof this.repo.saveImportaciones === 'function') {
        this.repo.saveImportaciones(listaImportaciones);
      }

      // T-031 × T-027: un documento totalmente excluido guarda también su versión
      // de partida. No tiene movimientos, pero permite corregirlo después.
      if (typeof this.repo.getVersionesDocumento === 'function') {
        const versionesBase = soloExcluidos.map((documento, indice) => {
          const tipoDoc = documento.tipoDoc === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
          return {
            id_version: this._nuevoId_('VER'),
            id_pendiente: '',
            id_documento: registros[indice].id_documento,
            firma_lineas: documento.firma || '',
            lineas_json: JSON.stringify(this._lineasVersionDocumento_(
              documento,
              tipoDoc,
              documento.serie,
              documento.numero
            )),
            fecha_alta: ahora,
            estado: 'BASE',
            fecha_resolucion: '',
            usuario: usuario || 'SISTEMA',
            motivo: 'VERSION_INICIAL'
          };
        });
        const versiones = this.repo.getVersionesDocumento() || [];
        if (typeof this.repo.saveVersionesDocumento === 'function') {
          this.repo.saveVersionesDocumento(versiones.concat(versionesBase));
        } else if (typeof this.repo.appendVersionesDocumento === 'function') {
          this.repo.appendVersionesDocumento(versionesBase);
        }
      }
    }

    const avisosIncompletos = [];
    const documentosResultado = clasificados.map(item => {
      if (item.estado === 'FALTA_EN_INFORME') {
        const av = this._avisoIncompleto_(item.documento, item.lineasNuevasCount, item.lineasViejasCount);
        avisosIncompletos.push(av);
        return this._resultadoDocumento_(item.documento, item.estado, item.existente, [av]);
      }
      if (item.estado !== 'NUEVO') {
        return this._resultadoDocumento_(item.documento, item.estado, item.existente);
      }
      const resultado = resultadosPorClave.get(item.documento.clave) || resultadosExcluidos.get(item.documento.clave);
      return resultado || this._resultadoDocumento_(item.documento, 'SIN_LINEAS_APLICABLES', null);
    });

    // Regla 4 (T-008) y Regla 1 (T-027): una sola fila MODIFICADO_EN_ERP y una
    // versión PENDIENTE por documento; las versiones anteriores se descartan.
    const modificadosItems = clasificados.filter(item => item.estado === 'MODIFICADO_EN_ERP');
    if (modificadosItems.length > 0) {
      this._registrarVersionesModificadas_(modificadosItems, importacion, usuario);
    }

    if (importacion.estado === 'CONFIRMADA' && desaparecidosConfirmar.length > 0) {
      this._registrarDesaparecidosErp_(desaparecidosConfirmar, importacion);
    }

    // Regla 3 (T-008): reintento automático cuando se haya creado al menos una capa
    const seCreoCapa = Array.from(resultadosPorClave.values()).some(doc =>
      doc &&
      doc.tipoDoc === 'ENTRADA' &&
      doc.estado === 'NUEVO' &&
      (doc.estadoProceso === 'CONFIRMADO' || doc.estadoProceso === 'CONFIRMADO_PARCIAL')
    );

    let reintentoPendientes = null;
    const avisos = avisosIncompletos.slice();
    let avisoReintento = '';
    if (seCreoCapa) {
      try {
        const pendientesSvc = this._resolverPendientesService_();
        if (pendientesSvc && typeof pendientesSvc.reintentarPendientes === 'function') {
          reintentoPendientes = pendientesSvc.reintentarPendientes(usuario);
        }
      } catch (err) {
        const msg = err && err.message ? err.message : String(err);
        avisoReintento = `Importación confirmada, pero falló el reintento automático de pendientes: ${msg}`;
        avisos.push(avisoReintento);
        try {
          if (this.repo && typeof this.repo.appendLogOperacion === 'function') {
            this.repo.appendLogOperacion({
              id_log: this._nuevoId_('LOG'),
              usuario: usuario || 'SISTEMA',
              operacion: 'REINTENTO_PENDIENTES_IMPORTACION',
              referencia: importacion.id_importacion,
              estado: 'ERROR',
              observaciones: msg
            });
          }
        } catch (logErr) {
          // Nunca fallar la importación por un error de log
        }
      }
    }

    const resumenConfeccion = this._resumirConfeccionado_(confeccionesConfirmadas);
    const docsFechaEntregaConf = clasificados.filter(item => (
      item && item.documento && item.documento.fechaEntregaAjustada
      && item.estado !== 'YA_IMPORTADO'
      && item.estado !== 'ANTERIOR_AL_CORTE'
    )).length;
    const salida = Object.assign({
      success: true,
      status: importacion.estado,
      hash,
      idImportacion: importacion.id_importacion,
      importacion,
      resumen: preparado.resumen,
      lineasAnterioresCorte: Number(importacion.lineas_anteriores_corte || 0),
      documentos: documentosResultado,
      confeccionado: resumenConfeccion.lista,
      confeccionadoTexto: resumenConfeccion.texto,
      confeccionesPendientes: confeccionesPendientesConfirmadas,
      recetasAplicadas: recetasConfirmadas,
      recetasLineas: recetasConfirmadas.map(r => r.texto),
      documentosFechaEntrega: docsFechaEntregaConf,
      fechaEntregaTexto: this._textoFechaEntrega_(docsFechaEntregaConf),
      tramos: Number(importacion.ultimo_tramo || 0),
      conteos: {
        nuevos: Number(importacion.documentos_nuevos || 0),
        saltados: Number(importacion.documentos_saltados || 0),
        modificados: Number(importacion.documentos_modificados || 0),
        incompletos: Number(importacion.documentos_incompletos || 0),
        pendientes: Number(importacion.documentos_pendientes || 0),
        clienteExcluido: Number(importacion.lineas_cliente_excluido || 0)
      }
    }, conteosIntegridadFinal);
    if (reintentoPendientes) salida.reintentoPendientes = reintentoPendientes;
    if (avisos.length > 0) {
      salida.avisos = avisos;
      salida.avisoReintento = avisoReintento;
    }
    // T-068: autoauditoría al final de cada importación confirmada (nunca rompe ni deshace)
    if (importacion.estado === 'CONFIRMADA' && !(options && options.omitirAuditoria)) {
      try {
        const AudClass = (typeof AuditoriaService !== 'undefined')
          ? AuditoriaService
          : (typeof require !== 'undefined' ? require('../AuditoriaService').AuditoriaService : null);
        const audSvc = this.auditoriaService || (AudClass ? new AudClass({ repository: this.repo, movementService: this.movementService, catalogoService: this.catalogoService, reloj: this.reloj }) : null);
        if (audSvc && typeof audSvc.auditar === 'function') {
          audSvc.auditar(null, { origen: 'IMPORTACION' });
        }
      } catch (audErr) {
        // Un fallo de la auditoría nunca rompe la importación
      }
    }
    return salida;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ImportacionService
  };
}
