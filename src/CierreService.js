/**
 * STOCK-LIGHT — CierreService.js (T-043)
 *
 * Cierre del día guiado: calcula el estado de los seis pasos de la noche a partir de
 * los datos existentes (importaciones, pendientes, cuadres, movimientos y reprocesos)
 * y guarda las marcas manuales en la hoja CIERRE_DIA.
 *
 * No crea movimientos de stock ni modifica el libro: solo lee y anota pasos.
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
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
  } catch (e) {}
  try {
    const movMod = require('./MovementService');
    global.MovementService = global.MovementService || movMod.MovementService;
  } catch (e) {}
  try {
    const catMod = require('./CatalogoService');
    global.CatalogoService = global.CatalogoService || catMod.CatalogoService;
  } catch (e) {}
  try {
    const cuadreMod = require('./CuadreService');
    global.CuadreService = global.CuadreService || cuadreMod.CuadreService;
  } catch (e) {}
  try {
    const recMod = require('./Recetas');
    global.RecetasService = global.RecetasService || recMod.RecetasService;
  } catch (e) {}
}

const CIERRE_PASOS_ = [
  { n: 1, clave: 'recepciones', titulo: 'Importar recepciones' },
  { n: 2, clave: 'ventas', titulo: 'Importar ventas' },
  { n: 3, clave: 'cambios', titulo: 'Cambios de confección y destrío del día' },
  { n: 4, clave: 'pendientes', titulo: 'Revisar pendientes' },
  { n: 5, clave: 'cuadre', titulo: 'Cuadre de la noche' },
  { n: 6, clave: 'parte', titulo: 'Enviar el parte' }
];

// Paso → estado que admite la marca manual. El resto son automáticos.
const CIERRE_MARCAS_MANUALES_ = {
  recepciones: 'SALTADO',
  cambios: 'HECHO',
  parte: 'HECHO'
};

const CIERRE_MOTIVOS_DESTRIO_ = new Set(['DESTRIO', 'DESTRÍO', 'MERMA', 'ROTURA', 'DETERIORO']);

/**
 * Normaliza un nombre como las claves de stock (D-003).
 * @param {*} texto
 * @returns {string}
 */
function _normalizarCierre_(texto) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

/**
 * Fecha canónica YYYY-MM-DD en Europe/Madrid.
 * @param {*} valor
 * @returns {string}
 */
function _fechaCierre_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    try {
      const fn = typeof hoyMadrid === 'function' ? hoyMadrid : (global.hoyMadrid || null);
      if (typeof fn === 'function') return fn(valor);
    } catch (e) {}
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(valor);
    } catch (e) {
      return '';
    }
  }
  const texto = String(valor).trim();
  if (!texto) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(texto)) return texto;
  // Formato YYYY-MM-DD HH:mm(:ss)? sin zona horaria
  const mIsoEspacio = texto.match(/^(\d{4})-(\d{2})-(\d{2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (mIsoEspacio) {
    return `${mIsoEspacio[1]}-${mIsoEspacio[2]}-${mIsoEspacio[3]}`;
  }
  // Formato dd/mm/yyyy HH:mm(:ss)? (Google Sheets FORMATTED_STRING)
  const mBarrasHora = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);
  if (mBarrasHora) {
    const dd = String(Number(mBarrasHora[1])).padStart(2, '0');
    const mm = String(Number(mBarrasHora[2])).padStart(2, '0');
    return `${mBarrasHora[3]}-${mm}-${dd}`;
  }
  try {
    const fn = typeof normalizarFechaNegocio === 'function'
      ? normalizarFechaNegocio
      : (global.normalizarFechaNegocio || null);
    if (typeof fn === 'function') return fn(texto);
  } catch (e) {}
  // Último intento para cadenas de fecha parseables por Date (p.ej. toString() de Date)
  const parsed = new Date(texto);
  if (!isNaN(parsed.getTime())) {
    return _fechaCierre_(parsed);
  }
  return '';
}

/**
 * Timestamp en milisegundos para ordenar fechas de forma fiable (Date o texto).
 * @param {*} valor
 * @returns {number}
 */
function _timestampCierre_(valor) {
  if (valor === null || valor === undefined || valor === '') return 0;
  if (valor instanceof Date) {
    return isNaN(valor.getTime()) ? 0 : valor.getTime();
  }
  const texto = String(valor).trim();
  if (!texto) return 0;
  const mBarras = texto.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?$/);
  if (mBarras) {
    const dt = new Date(
      Number(mBarras[3]),
      Number(mBarras[2]) - 1,
      Number(mBarras[1]),
      Number(mBarras[4] || 0),
      Number(mBarras[5] || 0),
      Number(mBarras[6] || 0)
    );
    return isNaN(dt.getTime()) ? 0 : dt.getTime();
  }
  const ms = Date.parse(texto);
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Formatea una fecha YYYY-MM-DD como DD/MM para mensajes legibles.
 * @param {string} fechaIso
 * @returns {string}
 */
function _ddMmCierre_(fechaIso) {
  const m = String(fechaIso || '').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(fechaIso || '');
}

/**
 * Hora HH:mm en Europe/Madrid. Devuelve '' si no se puede interpretar.
 * @param {*} valor
 * @returns {string}
 */
function _horaCierre_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (typeof valor === 'string') {
    const texto = valor.trim();
    const mEsp = texto.match(/^\d{4}-\d{2}-\d{2}\s+(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (mEsp) return `${String(Number(mEsp[1])).padStart(2, '0')}:${mEsp[2]}`;
    const mBarras = texto.match(/^\d{1,2}\/\d{1,2}\/\d{4}\s+(\d{1,2}):(\d{2})(?::\d{2})?$/);
    if (mBarras) return `${String(Number(mBarras[1])).padStart(2, '0')}:${mBarras[2]}`;
  }
  const fecha = valor instanceof Date ? valor : new Date(valor);
  if (isNaN(fecha.getTime())) return '';
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    return Utilities.formatDate(fecha, 'Europe/Madrid', 'HH:mm');
  }
  try {
    const partes = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(fecha);
    const hora = (partes.find(p => p.type === 'hour') || {}).value || '';
    const minuto = (partes.find(p => p.type === 'minute') || {}).value || '';
    return hora && minuto ? `${hora}:${minuto}` : '';
  } catch (e) {
    return '';
  }
}

/**
 * Lee una tabla del repositorio registrando cualquier error en el log y en el array de avisos (T-045).
 * No traga errores en silencio: devuelve { filas, error }.
 *
 * @param {Object} repo
 * @param {string} metodo
 * @param {string} [nombreHoja]
 * @param {Array<string>} [erroresLectura]
 * @returns {{ filas: Array<Object>, error: string }}
 */
function _leerTablaCierre_(repo, metodo, nombreHoja, erroresLectura) {
  const tabla = nombreHoja || metodo;
  try {
    if (!repo || typeof repo[metodo] !== 'function') {
      return { filas: [], error: '' };
    }
    const filas = repo[metodo]();
    return { filas: Array.isArray(filas) ? filas : [], error: '' };
  } catch (e) {
    const detalle = e && e.message ? e.message : String(e);
    const aviso = `No se pudo leer ${tabla}: ${detalle}`;
    try {
      if (typeof Logger !== 'undefined' && Logger && typeof Logger.log === 'function') {
        Logger.log('[CierreService] ' + aviso);
      } else if (typeof console !== 'undefined' && typeof console.error === 'function') {
        console.error('[CierreService]', aviso);
      }
    } catch (logErr) {}
    if (Array.isArray(erroresLectura)) {
      erroresLectura.push(aviso);
    }
    return { filas: [], error: aviso };
  }
}

function _minutosHoraCierre_(valor) {
  if (valor === null || valor === undefined || valor === '') return -1;
  const texto = String(valor).trim();
  const mDirecta = texto.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
  if (mDirecta) {
    const h = Number(mDirecta[1]);
    const mi = Number(mDirecta[2]);
    const s = Number(mDirecta[3] || 0);
    if (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) return h * 60 + mi + (s / 60);
  }
  const hhmm = _horaCierre_(valor);
  if (!hhmm) return -1;
  const m = hhmm.match(/^(\d{1,2}):(\d{2})$/);
  return m ? (Number(m[1]) * 60 + Number(m[2])) : -1;
}

function _estadoImportacionCierre_(fila) {
  if (!fila || typeof fila !== 'object') return '';
  const ESTADOS_VALIDOS = new Set(['CONFIRMADA', 'EN_CURSO', 'ERROR', 'CANCELADA']);
  const estado = String(fila.estado === undefined || fila.estado === null ? '' : fila.estado).trim().toUpperCase();
  if (ESTADOS_VALIDOS.has(estado)) return estado;
  const tramo = String(fila.ultimo_tramo === undefined || fila.ultimo_tramo === null ? '' : fila.ultimo_tramo).trim().toUpperCase();
  if (ESTADOS_VALIDOS.has(tramo)) return tramo;
  return estado;
}

function _coincideTipoDocCierre_(tipoDoc, tipoCsv) {
  const actual = String(tipoDoc || '').trim().toUpperCase();
  if (tipoCsv === 'RECEPCIONES') {
    return actual === 'COMPRA' || actual === 'ENTRADA' || actual === 'RECEPCION' || actual === 'RECEPCIONES';
  }
  if (tipoCsv === 'VENTAS') {
    return actual === 'SALIDA' || actual === 'VENTA' || actual === 'VENTAS';
  }
  return false;
}

function _coincideTipoImportacionCierre_(valorTipo, tipoEsperado) {
  const actual = String(valorTipo || '').trim().toUpperCase();
  if (tipoEsperado === 'RECEPCIONES') {
    return actual === 'RECEPCIONES' || actual === 'RECEPCION' || actual === 'COMPRAS' || actual === 'COMPRA';
  }
  if (tipoEsperado === 'VENTAS') {
    return actual === 'VENTAS' || actual === 'VENTA' || actual === 'SALIDAS' || actual === 'SALIDA';
  }
  return actual === tipoEsperado;
}

class CierreService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.movementService]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.cuadreService]
   * @param {Function|Date|string} [options.reloj]
   * @param {Function|Date|string} [options.clock]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en CierreService');
    }
    this.repo = options.repository || new RepoClass();

    const MovementClass = (typeof MovementService !== 'undefined')
      ? MovementService
      : (typeof require !== 'undefined' ? require('./MovementService').MovementService : null);
    this.movementService = options.movementService || (MovementClass
      ? new MovementClass({ repository: this.repo, lockService: options.lockService })
      : null);

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({
        repository: this.repo,
        config: options.configCatalogo || options.config || null
      })
      : null);

    const CuadreClass = (typeof CuadreService !== 'undefined')
      ? CuadreService
      : (typeof require !== 'undefined' ? require('./CuadreService').CuadreService : null);
    this._cuadreClass_ = CuadreClass;
    this._cuadreServiceInyectado_ = options.cuadreService !== undefined;
    this.cuadreService = this._cuadreServiceInyectado_
      ? options.cuadreService
      : (CuadreClass && this.movementService
        ? new CuadreClass({
          repository: this.repo,
          movementService: this.movementService,
          catalogoService: this.catalogoService,
          reloj: options.reloj !== undefined ? options.reloj : options.clock
        })
        : null);

    this.lockService = options.lockService !== undefined
      ? options.lockService
      : (typeof LockService !== 'undefined' ? LockService : null);
    this.cacheService = options.cacheService || null;
    this.reloj = options.reloj !== undefined ? options.reloj : options.clock;

    const DescuadreClass = (typeof DescuadreService !== 'undefined')
      ? DescuadreService
      : (typeof require !== 'undefined' ? require('./DescuadreService').DescuadreService : null);
    this._descuadreClass_ = DescuadreClass;
    this.descuadreService = options.descuadreService !== undefined
      ? options.descuadreService
      : (DescuadreClass
        ? new DescuadreClass({
          repository: this.repo,
          movementService: this.movementService,
          catalogoService: this.catalogoService,
          lockService: this.lockService,
          reloj: this.reloj
        })
        : null);

    const RecetasClass = (typeof RecetasService !== 'undefined')
      ? RecetasService
      : (typeof require !== 'undefined' ? require('./Recetas').RecetasService : null);
    this.recetasService = options.recetasService !== undefined
      ? options.recetasService
      : (RecetasClass
        ? new RecetasClass({
          repository: this.repo,
          catalogoService: this.catalogoService,
          movementService: this.movementService,
          lockService: this.lockService,
          reloj: this.reloj
        })
        : null);
  }

  /**
   * @returns {Date}
   * @private
   */
  _ahora_() {
    const valor = typeof this.reloj === 'function'
      ? this.reloj()
      : (this.reloj !== undefined && this.reloj !== null ? this.reloj : new Date());
    const fecha = valor instanceof Date ? valor : new Date(valor);
    return isNaN(fecha.getTime()) ? new Date() : fecha;
  }

  /**
   * @returns {string}
   * @private
   */
  _hoy_() {
    const fn = typeof hoyMadrid === 'function' ? hoyMadrid : (global.hoyMadrid || null);
    if (typeof fn === 'function') return fn(this.reloj);
    return this._ahora_().toISOString().slice(0, 10);
  }

  /**
   * @param {*} fecha
   * @returns {string}
   * @private
   */
  _fechaPedida_(fecha) {
    const canonica = _fechaCierre_(fecha);
    return canonica || this._hoy_();
  }

  /**
   * Última marca manual de cada paso para una fecha.
   * @param {Array<Object>} filas
   * @param {string} fecha
   * @returns {Object}
   * @private
   */
  _marcasPorPaso_(filas, fecha) {
    const mapa = {};
    for (const fila of filas) {
      if (!fila) continue;
      if (_fechaCierre_(fila.fecha) !== fecha) continue;
      const paso = String(fila.paso || '').trim().toLowerCase();
      if (!paso) continue;
      mapa[paso] = fila;
    }
    return mapa;
  }

  /**
   * Estado de una importación del día (pasos 1 y 2).
   * Mira la fecha de operación de los documentos/movimientos (T-054 punto 4),
   * no solo la fecha de reloj de la importación.
   * @private
   */
  _pasoImportacion_(n, clave, titulo, tipoCsv, fecha, importaciones, marca, errorLectura, documentos = [], movimientos = []) {
    const confirmadasTipo = importaciones
      .filter(fila => fila && _estadoImportacionCierre_(fila) === 'CONFIRMADA')
      .filter(fila => _coincideTipoImportacionCierre_(fila.tipo_csv, tipoCsv));
    const delDia = confirmadasTipo.filter(fila => _fechaCierre_(fila.fecha_hora) === fecha);
    const elegirMasReciente = (lista, campoFecha) => lista.reduce((elegida, fila) => {
      if (!elegida) return fila;
      const msFila = _timestampCierre_(fila[campoFecha]);
      const msElegida = _timestampCierre_(elegida[campoFecha]);
      if (msFila && msElegida) return msFila >= msElegida ? fila : elegida;
      return String(fila[campoFecha] || '') >= String(elegida[campoFecha] || '') ? fila : elegida;
    }, null);
    const ultima = elegirMasReciente(delDia, 'fecha_hora');

    const etiquetaTipo = tipoCsv === 'RECEPCIONES' ? 'recepciones' : 'ventas';

    // T-054 punto 4: comprobar documentos/movimientos con fecha de operación = fecha
    const docsTipo = (Array.isArray(documentos) ? documentos : []).filter(
      doc => doc && _coincideTipoDocCierre_(doc.tipo_documento, tipoCsv)
    );
    const movsTipo = (Array.isArray(movimientos) ? movimientos : []).filter(mov => {
      if (!mov) return false;
      if (String(mov.estado || '').trim().toUpperCase() === 'ANULADO') return false;
      const tm = String(mov.tipo_movimiento || '').trim().toUpperCase();
      return tipoCsv === 'RECEPCIONES' ? tm === 'ENTRADA' : tm === 'SALIDA';
    });

    const movsPorDocId = new Map();
    for (const mov of movsTipo) {
      const ref = String(mov.id_documento_ref || '').trim();
      if (!ref) continue;
      if (!movsPorDocId.has(ref)) movsPorDocId.set(ref, []);
      movsPorDocId.get(ref).push(mov);
    }

    const albaranesDelDia = [];
    const docIdsVistos = new Set();
    for (const doc of docsTipo) {
      const idDoc = String(doc.id_documento || '').trim();
      if (idDoc) docIdsVistos.add(idDoc);
      const movsDoc = idDoc ? (movsPorDocId.get(idDoc) || []) : [];
      const movRef = movsDoc[0] || null;
      const fechaOp = _fechaCierre_(doc.dia_carga)
        || (movRef ? _fechaCierre_(movRef.fecha_negocio) : '')
        || _fechaCierre_(doc.fecha_documento);
      if (fechaOp === fecha) {
        const fechaImp = doc.fecha_subida || (movRef ? movRef.fecha_hora : '') || '';
        const usuarioImp = String(doc.usuario_subida || (movRef ? movRef.usuario : '') || '');
        albaranesDelDia.push({ fecha_imp: fechaImp, usuario: usuarioImp });
      }
    }

    const movsSinDocPorClave = new Map();
    for (const mov of movsTipo) {
      const ref = String(mov.id_documento_ref || '').trim();
      if (ref && docIdsVistos.has(ref)) continue;
      const fechaOp = _fechaCierre_(mov.dia_carga) || _fechaCierre_(mov.fecha_negocio);
      if (fechaOp !== fecha) continue;
      const claveMov = ref || String(mov.documento_ref || '').trim() || String(mov.id_movimiento || '').trim();
      if (!movsSinDocPorClave.has(claveMov)) {
        movsSinDocPorClave.set(claveMov, {
          fecha_imp: mov.fecha_hora || '',
          usuario: String(mov.usuario || '')
        });
      }
    }
    for (const item of movsSinDocPorClave.values()) {
      albaranesDelDia.push(item);
    }

    if (albaranesDelDia.length > 0) {
      const ultimoAlb = elegirMasReciente(albaranesDelDia, 'fecha_imp');
      const fechaImpRaw = (ultimoAlb && ultimoAlb.fecha_imp) || (ultima && ultima.fecha_hora) || '';
      const fechaImpIso = _fechaCierre_(fechaImpRaw) || fecha;
      const horaImp = _horaCierre_(fechaImpRaw);
      const usuarioImp = (ultimoAlb && ultimoAlb.usuario) || (ultima ? String(ultima.usuario || '') : '');
      const nAlb = albaranesDelDia.length;
      const palabraAlb = nAlb === 1 ? 'albarán' : 'albaranes';
      const palabraImp = nAlb === 1 ? 'importado' : 'importados';
      const detalle = `${nAlb} ${palabraAlb} del ${_ddMmCierre_(fecha)} ${palabraImp} el ${_ddMmCierre_(fechaImpIso)}${horaImp ? ` a las ${horaImp}` : ''}`;
      return {
        n,
        clave,
        titulo,
        estado: 'HECHO',
        detalle,
        hora: horaImp,
        usuario: usuarioImp
      };
    }

    if (ultima) {
      const docsNuevosImp = Number(ultima.documentos_nuevos || 0);
      const documentosImp = docsNuevosImp
        + Number(ultima.documentos_saltados || 0)
        + Number(ultima.documentos_pendientes || 0)
        + Number(ultima.documentos_modificados || 0);
      if (docsNuevosImp === 0) {
        return {
          n,
          clave,
          titulo,
          estado: 'HECHO',
          detalle: 'Importación confirmada hoy',
          hora: _horaCierre_(ultima.fecha_hora),
          usuario: String(ultima.usuario || '')
        };
      }
      if (docsTipo.length === 0 && movsTipo.length === 0) {
        return {
          n,
          clave,
          titulo,
          estado: 'HECHO',
          detalle: documentosImp > 0 ? `${documentosImp} documentos de ${etiquetaTipo} importados` : 'Importación confirmada hoy',
          hora: _horaCierre_(ultima.fecha_hora),
          usuario: String(ultima.usuario || '')
        };
      }
    }

    if (marca && String(marca.estado || '').trim().toUpperCase() === 'SALTADO') {
      return {
        n,
        clave,
        titulo,
        estado: 'SALTADO',
        detalle: 'Hoy no hubo entradas',
        hora: String(marca.hora || ''),
        usuario: String(marca.usuario || '')
      };
    }

    // T-055 F6: día sin actividad (domingo o día pasado sin documentos de este tipo ni importación confirmada)
    if (!errorLectura) {
      const mFecha = String(fecha || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
      const esDomingo = mFecha
        ? (new Date(Date.UTC(Number(mFecha[1]), Number(mFecha[2]) - 1, Number(mFecha[3]))).getUTCDay() === 0)
        : false;
      const hoyIso = this._hoy_();
      const esDiaPasado = Boolean(hoyIso && fecha && fecha < hoyIso);
      if (esDomingo || esDiaPasado) {
        return {
          n,
          clave,
          titulo,
          estado: 'SALTADO',
          detalle: 'Sin actividad ese día',
          hora: '',
          usuario: ''
        };
      }
    }

    let motivo;
    if (errorLectura) {
      motivo = errorLectura;
    } else {
      const ultimaAnterior = elegirMasReciente(confirmadasTipo, 'fecha_hora');
      if (ultimaAnterior) {
        const fechaAnt = _ddMmCierre_(_fechaCierre_(ultimaAnterior.fecha_hora));
        const horaAnt = _horaCierre_(ultimaAnterior.fecha_hora);
        motivo = `No hay importación de ${etiquetaTipo} confirmada el ${_ddMmCierre_(fecha)}; la última es del ${fechaAnt}${horaAnt ? ` a las ${horaAnt}` : ''}.`;
      } else {
        motivo = `No hay importación de ${etiquetaTipo} confirmada el ${_ddMmCierre_(fecha)}.`;
      }
    }

    return {
      n,
      clave,
      titulo,
      estado: 'PENDIENTE',
      detalle: tipoCsv === 'RECEPCIONES' ? 'Falta importar las recepciones de hoy' : 'Falta importar las ventas de hoy',
      motivo,
      hora: '',
      usuario: ''
    };
  }

  /**
   * Cuenta destríos y cambios de confección registrados hoy.
   * @private
   */
  _tareasDia_(fecha, movimientos, reprocesos) {
    const destrios = { apuntes: 0, cajas: 0, ultima_hora: '' };
    const cambios = { apuntes: 0, cajas: 0, ultima_hora: '' };
    let ultimaDestrioMs = 0;
    let ultimaCambioMs = 0;

    for (const movimiento of movimientos) {
      if (!movimiento) continue;
      const fechaMov = _fechaCierre_(movimiento.fecha_hora) || _fechaCierre_(movimiento.fecha_negocio);
      if (fechaMov !== fecha) continue;
      const tipo = String(movimiento.tipo_movimiento || '').trim().toUpperCase();
      const signo = Number(movimiento.signo || 0);
      const motivo = String(movimiento.motivo_ajuste || '').trim().toUpperCase();
      if (tipo !== 'AJUSTE' || signo !== -1 || !CIERRE_MOTIVOS_DESTRIO_.has(motivo)) continue;
      destrios.apuntes++;
      destrios.cajas += Math.abs(Number(movimiento.cajas || 0));
      const ms = Date.parse(String(movimiento.fecha_hora || movimiento.fecha_negocio || ''));
      const hora = _horaCierre_(movimiento.fecha_hora || movimiento.fecha_negocio);
      if (hora && (!ultimaDestrioMs || (Number.isFinite(ms) && ms >= ultimaDestrioMs))) {
        destrios.ultima_hora = hora;
        ultimaDestrioMs = Number.isFinite(ms) ? ms : ultimaDestrioMs;
      }
    }

    for (const reproceso of reprocesos) {
      if (!reproceso) continue;
      if (String(reproceso.estado || '').trim().toUpperCase() === 'ANULADO') continue;
      const fechaRep = _fechaCierre_(reproceso.fecha_hora) || _fechaCierre_(reproceso.fecha);
      if (fechaRep !== fecha) continue;
      cambios.apuntes++;
      cambios.cajas += Math.abs(Number(reproceso.total_retirado || 0));
      const ms = Date.parse(String(reproceso.fecha_hora || reproceso.fecha || ''));
      const hora = _horaCierre_(reproceso.fecha_hora || reproceso.fecha);
      if (hora && (!ultimaCambioMs || (Number.isFinite(ms) && ms >= ultimaCambioMs))) {
        cambios.ultima_hora = hora;
        ultimaCambioMs = Number.isFinite(ms) ? ms : ultimaCambioMs;
      }
    }

    return { destrios, cambios };
  }

  /**
   * Construye los albaranes en espera del paso 4.
   * @private
   */
  _albaranesEnEspera_(pendientes, stockRows) {
    const stock = new Map();
    for (const fila of stockRows) {
      if (!fila) continue;
      const articulo = String(fila.codigo_articulo || '').trim();
      const envase = String(fila.codigo_envase || '').trim();
      if (!articulo || !envase) continue;
      stock.set(`${_normalizarCierre_(articulo)}|${_normalizarCierre_(envase)}`, Number(fila.cajas_actuales || 0));
    }

    const grupos = new Map();
    for (const pendiente of pendientes) {
      if (!pendiente) continue;
      if (String(pendiente.estado || '').trim().toUpperCase() !== 'PENDIENTE') continue;
      if (String(pendiente.motivo || '').trim().toUpperCase() !== 'STOCK_INSUFICIENTE') continue;
      const tipo = String(pendiente.tipo_doc || '').trim().toUpperCase();
      const serie = String(pendiente.serie || '').trim();
      const numero = String(pendiente.numero || '').trim();
      const clave = [tipo, serie, numero].join('|');
      if (!grupos.has(clave)) {
        grupos.set(clave, {
          tipo_doc: tipo,
          serie,
          numero,
          entidad: String(pendiente.entidad || '').trim(),
          fecha_negocio: _fechaCierre_(pendiente.fecha_negocio),
          lineas: []
        });
      }
      grupos.get(clave).lineas.push({
        articulo: String(pendiente.articulo || '').trim(),
        envase: String(pendiente.envase || '').trim(),
        cajas: Math.abs(Number(pendiente.cajas || 0)),
        linea: pendiente.linea === null || pendiente.linea === undefined ? '' : pendiente.linea,
        motivo: String(pendiente.motivo || '').trim()
      });
    }

    const documentos = [];
    for (const documento of grupos.values()) {
      const necesitado = new Map();
      for (const linea of documento.lineas) {
        const clave = `${_normalizarCierre_(linea.articulo)}|${_normalizarCierre_(linea.envase)}`;
        if (!necesitado.has(clave)) {
          necesitado.set(clave, { articulo: linea.articulo, envase: linea.envase, cajas: 0 });
        }
        necesitado.get(clave).cajas += linea.cajas;
      }
      const faltantes = [];
      for (const [clave, item] of necesitado.entries()) {
        const disponible = Number(stock.get(clave) || 0);
        if (disponible < item.cajas) {
          faltantes.push({
            articulo: item.articulo,
            envase: item.envase,
            cajas: item.cajas,
            disponible,
            faltan: item.cajas - disponible
          });
        }
      }
      documentos.push({
        tipo_doc: documento.tipo_doc,
        serie: documento.serie,
        numero: documento.numero,
        entidad: documento.entidad,
        fecha_negocio: documento.fecha_negocio,
        lineas: documento.lineas,
        faltantes,
        espera_entera: true
      });
    }

    documentos.sort((a, b) => {
      const fechaA = String(a.fecha_negocio || '');
      const fechaB = String(b.fecha_negocio || '');
      if (fechaA !== fechaB) return fechaA < fechaB ? -1 : 1;
      const serieA = `${a.serie}/${a.numero}`;
      const serieB = `${b.serie}/${b.numero}`;
      return serieA.localeCompare(serieB);
    });

    return documentos;
  }

  /**
   * Devuelve el cierre de una fecha.
   *
  * @param {string|Date} [fecha] - YYYY-MM-DD; si falta, hoy en Europe/Madrid.
   * @param {Object} [datos] - Datos ya cargados por InicioService para no releer MOVIMIENTOS/REPROCESOS.
   * @returns {Object}
   */
  obtenerCierre(fecha, datos = {}) {
    const fechaCanonica = this._fechaPedida_(fecha);
    const datosPrevios = datos && typeof datos === 'object' ? datos : {};
    const erroresLectura = [];

    // Pre-carga en bloque con batchGet si el servicio avanzado de Sheets está disponible (T-045 regla 4)
    if (this.repo && typeof this.repo.preloadTables === 'function') {
      this.repo.preloadTables([
        'IMPORTACIONES',
        'DOCUMENTOS',
        'PENDIENTES',
        'CUADRES',
        'CUADRE_LINEAS',
        'MOVIMIENTOS',
        'REPROCESOS',
        'STOCK_ACTUAL',
        'CIERRE_DIA',
        'ATRIBUTOS',
        'REGLAS_CLASIFICACION',
        'CATALOGO',
        'AGRUPACIONES',
        'CAPAS_FIFO',
        'RECETAS',
        'CONFECCIONES_PENDIENTES'
      ]);
    }

    const resImportaciones = _leerTablaCierre_(this.repo, 'getImportaciones', 'IMPORTACIONES', erroresLectura);
    const resDocumentos = Array.isArray(datosPrevios.documentos)
      ? { filas: datosPrevios.documentos, error: '' }
      : _leerTablaCierre_(this.repo, 'getDocumentos', 'DOCUMENTOS', erroresLectura);
    const resPendientes = _leerTablaCierre_(this.repo, 'getPendientes', 'PENDIENTES', erroresLectura);
    const resCuadres = _leerTablaCierre_(this.repo, 'getCuadres', 'CUADRES', erroresLectura);
    const resMovimientos = Array.isArray(datosPrevios.movimientos)
      ? { filas: datosPrevios.movimientos, error: '' }
      : _leerTablaCierre_(this.repo, 'getMovimientos', 'MOVIMIENTOS', erroresLectura);
    const resReprocesos = Array.isArray(datosPrevios.reprocesos)
      ? { filas: datosPrevios.reprocesos, error: '' }
      : _leerTablaCierre_(this.repo, 'getReprocesos', 'REPROCESOS', erroresLectura);
    const resStockRows = Array.isArray(datosPrevios.stockRows)
      ? { filas: datosPrevios.stockRows, error: '' }
      : _leerTablaCierre_(this.repo, 'getStockActual', 'STOCK_ACTUAL', erroresLectura);
    const resFilasCierre = _leerTablaCierre_(this.repo, 'getCierreDia', 'CIERRE_DIA', erroresLectura);

    const importaciones = resImportaciones.filas;
    const documentos = resDocumentos.filas;
    const pendientes = resPendientes.filas;
    const cuadres = resCuadres.filas;
    const movimientos = resMovimientos.filas;
    const reprocesos = resReprocesos.filas;
    const stockRows = resStockRows.filas;
    const filasCierre = resFilasCierre.filas;
    const marcas = this._marcasPorPaso_(filasCierre, fechaCanonica);

    const tareasDia = this._tareasDia_(fechaCanonica, movimientos, reprocesos);
    const paso1 = this._pasoImportacion_(1, 'recepciones', CIERRE_PASOS_[0].titulo, 'RECEPCIONES', fechaCanonica, importaciones, marcas.recepciones, resImportaciones.error, documentos, movimientos);
    const paso2 = this._pasoImportacion_(2, 'ventas', CIERRE_PASOS_[1].titulo, 'VENTAS', fechaCanonica, importaciones, marcas.ventas, resImportaciones.error, documentos, movimientos);

    let confeccionesPendientesDia = [];
    if (this.recetasService && typeof this.recetasService.listarConfeccionesPendientes === 'function') {
      try {
        confeccionesPendientesDia = this.recetasService.listarConfeccionesPendientes(fechaCanonica) || [];
      } catch (errConf) {
        erroresLectura.push(`No se pudo leer CONFECCIONES_PENDIENTES: ${errConf && errConf.message ? errConf.message : String(errConf)}`);
      }
    }

    let paso3;
    if (confeccionesPendientesDia.length > 0) {
      const nConf = confeccionesPendientesDia.length;
      const detalleConf = nConf === 1
        ? '1 confección pendiente de origen'
        : `${nConf} confecciones pendientes de origen`;
      paso3 = {
        n: 3,
        clave: 'cambios',
        titulo: CIERRE_PASOS_[2].titulo,
        estado: 'PENDIENTE',
        detalle: detalleConf,
        motivo: `Quedan ${detalleConf} el ${_ddMmCierre_(fechaCanonica)}.`,
        hora: tareasDia.cambios.ultima_hora || tareasDia.destrios.ultima_hora || '',
        usuario: '',
        confecciones_pendientes: confeccionesPendientesDia
      };
    } else if (marcas.cambios && String(marcas.cambios.estado || '').trim().toUpperCase() === 'HECHO') {
      paso3 = {
        n: 3,
        clave: 'cambios',
        titulo: CIERRE_PASOS_[2].titulo,
        estado: 'HECHO',
        detalle: 'Está todo apuntado',
        hora: String(marcas.cambios.hora || ''),
        usuario: String(marcas.cambios.usuario || ''),
        confecciones_pendientes: []
      };
    } else {
      const apuntes = tareasDia.destrios.apuntes + tareasDia.cambios.apuntes;
      const motivoPaso3 = resFilasCierre.error || resMovimientos.error || resReprocesos.error || (
        apuntes > 0
          ? `Hay ${apuntes} apuntes hoy, pero falta confirmar «Está todo apuntado».`
          : `Falta confirmar «Está todo apuntado» para el ${_ddMmCierre_(fechaCanonica)}.`
      );
      paso3 = {
        n: 3,
        clave: 'cambios',
        titulo: CIERRE_PASOS_[2].titulo,
        estado: 'PENDIENTE',
        detalle: apuntes > 0
          ? `${tareasDia.destrios.apuntes} destríos y ${tareasDia.cambios.apuntes} cambios apuntados`
          : 'Sin destríos ni cambios apuntados hoy',
        motivo: motivoPaso3,
        hora: tareasDia.cambios.ultima_hora || tareasDia.destrios.ultima_hora || '',
        usuario: '',
        confecciones_pendientes: []
      };
    }

    const pendientesAbiertos = pendientes.filter(fila => fila && String(fila.estado || '').trim().toUpperCase() === 'PENDIENTE');
    const albaranesEspera = this._albaranesEnEspera_(pendientes, stockRows);
    const movimientosHoy = movimientos.some(fila => fila && _fechaCierre_(fila.fecha_hora) === fechaCanonica);
    const cuadresHoy = cuadres.filter(fila => fila && _fechaCierre_(fila.fecha_hora) === fechaCanonica);
    const hayContextoPaso4 = pendientes.length > 0
      || filasCierre.some(fila => fila && _fechaCierre_(fila.fecha) === fechaCanonica)
      || paso1.estado !== 'PENDIENTE'
      || paso2.estado !== 'PENDIENTE'
      || paso3.estado !== 'PENDIENTE'
      || movimientosHoy
      || cuadresHoy.length > 0;
    const estadoPaso4 = !resPendientes.error && pendientesAbiertos.length === 0 && hayContextoPaso4 ? 'HECHO' : 'PENDIENTE';
    const paso4 = {
      n: 4,
      clave: 'pendientes',
      titulo: CIERRE_PASOS_[3].titulo,
      estado: estadoPaso4,
      detalle: pendientesAbiertos.length > 0
        ? `${pendientesAbiertos.length} pendientes abiertos`
        : (estadoPaso4 === 'HECHO' ? 'Sin pendientes abiertos' : 'Pendiente de revisar'),
      hora: '',
      usuario: '',
      espera: albaranesEspera
    };
    if (estadoPaso4 === 'PENDIENTE') {
      paso4.motivo = resPendientes.error || (
        pendientesAbiertos.length > 0
          ? `Quedan ${pendientesAbiertos.length} pendientes abiertos por resolver.`
          : `Aún no hay importaciones ni movimientos registrados el ${_ddMmCierre_(fechaCanonica)}.`
      );
    }

    let paso5;
    let familias = [];
    let errorCuadre = '';
    if (Array.isArray(datosPrevios.familias)) {
      familias = datosPrevios.familias.map(familia => ({
        familia: typeof familia === 'string' ? familia : String((familia && familia.familia) || '')
      }));
    } else {
      let cuadre = null;
      try {
        let cuadreSvc = this.cuadreService;
        const usaCache = !this._cuadreServiceInyectado_
          && this._cuadreClass_
          && this.movementService
          && (Array.isArray(datosPrevios.movimientos) || Array.isArray(datosPrevios.stockRows));
        if (usaCache) {
          const repoCache = Object.create(this.repo);
          if (Array.isArray(datosPrevios.movimientos)) repoCache.getMovimientos = () => movimientos;
          if (Array.isArray(datosPrevios.stockRows)) repoCache.getStockActual = () => stockRows;
          cuadreSvc = new this._cuadreClass_({
            repository: repoCache,
            movementService: this.movementService,
            catalogoService: this.catalogoService,
            reloj: this.reloj
          });
        }
        cuadre = cuadreSvc && typeof cuadreSvc.obtenerCuadre === 'function'
          ? cuadreSvc.obtenerCuadre()
          : null;
        if (!cuadre) errorCuadre = 'El cuadre no está disponible.';
      } catch (err) {
        errorCuadre = err && err.message ? err.message : String(err);
      }
      familias = cuadre && Array.isArray(cuadre.familias) ? cuadre.familias : [];
    }

    const familiasCuadradas = new Set(cuadresHoy.map(fila => _normalizarCierre_(fila.familia)));
    const faltanFamilias = familias.filter(familia => !familiasCuadradas.has(_normalizarCierre_(familia.familia)));
    const ultimaCuadre = cuadresHoy.reduce((elegida, fila) => {
      if (!elegida) return fila;
      const msFila = _timestampCierre_(fila.fecha_hora);
      const msElegida = _timestampCierre_(elegida.fecha_hora);
      if (msFila && msElegida) return msFila >= msElegida ? fila : elegida;
      return String(fila.fecha_hora || '') >= String(elegida.fecha_hora || '') ? fila : elegida;
    }, null);

    if (errorCuadre) {
      paso5 = {
        n: 5,
        clave: 'cuadre',
        titulo: CIERRE_PASOS_[4].titulo,
        estado: 'PENDIENTE',
        detalle: errorCuadre,
        motivo: errorCuadre,
        hora: '',
        usuario: ''
      };
    } else if (resCuadres.error) {
      paso5 = {
        n: 5,
        clave: 'cuadre',
        titulo: CIERRE_PASOS_[4].titulo,
        estado: 'PENDIENTE',
        detalle: resCuadres.error,
        motivo: resCuadres.error,
        hora: '',
        usuario: ''
      };
    } else if (familias.length === 0) {
      paso5 = {
        n: 5,
        clave: 'cuadre',
        titulo: CIERRE_PASOS_[4].titulo,
        estado: 'PENDIENTE',
        detalle: 'No hay familias que cuadrar',
        motivo: 'No hay familias con stock activo para cuadrar hoy.',
        hora: '',
        usuario: ''
      };
    } else if (faltanFamilias.length === 0) {
      paso5 = {
        n: 5,
        clave: 'cuadre',
        titulo: CIERRE_PASOS_[4].titulo,
        estado: 'HECHO',
        detalle: `Cuadre completo · ${familias.length} familias`,
        hora: ultimaCuadre ? _horaCierre_(ultimaCuadre.fecha_hora) : '',
        usuario: ultimaCuadre ? String(ultimaCuadre.usuario || '') : ''
      };
    } else {
      const nombresFaltan = faltanFamilias.slice(0, 3).map(fila => fila.familia).join(', ');
      paso5 = {
        n: 5,
        clave: 'cuadre',
        titulo: CIERRE_PASOS_[4].titulo,
        estado: 'PENDIENTE',
        detalle: `Faltan ${faltanFamilias.length} familias: ${nombresFaltan}`,
        motivo: `Faltan ${faltanFamilias.length} familias por cuadrar el ${_ddMmCierre_(fechaCanonica)}: ${faltanFamilias.map(fila => fila.familia).join(', ')}.`,
        hora: '',
        usuario: ''
      };
    }

    // Revisión de descuadres de la noche (T-046): paso tras el cuadre cuando hay descuadres o confección hoy.
    let analisisDescuadres = null;
    const hayConfeccionHoy = movimientos.some(m => (
      m
      && String(m.estado || 'ACTIVO').trim().toUpperCase() === 'ACTIVO'
      && String(m.motivo_ajuste || '').trim().toUpperCase() === 'CONFECCION'
      && _fechaCierre_(m.fecha_negocio || m.fecha_hora) === fechaCanonica
    ));
    if (this.descuadreService && typeof this.descuadreService.analizar === 'function') {
      const lineasCuadreHoy = (this.repo && typeof this.repo.getCuadreLineas === 'function')
        ? (this.repo.getCuadreLineas() || []).filter(l => l && _fechaCierre_(l.fecha || l.fecha_hora) === fechaCanonica)
        : [];
      if (cuadresHoy.length > 0 || lineasCuadreHoy.length > 0 || hayConfeccionHoy) {
        try {
          analisisDescuadres = this.descuadreService.analizar(fechaCanonica);
        } catch (errDesc) {}
      }
    }

    const quedanDescuadres = analisisDescuadres ? Number(analisisDescuadres.total_pendientes || 0) : 0;
    const confirmadasDescuadres = analisisDescuadres ? Number(analisisDescuadres.confirmadas || 0) : 0;
    const avisosDescuadres = analisisDescuadres && Array.isArray(analisisDescuadres.avisos)
      ? analisisDescuadres.avisos.length
      : 0;
    const mostrarPasoDescuadres = Boolean(
      analisisDescuadres && (quedanDescuadres > 0 || confirmadasDescuadres > 0 || avisosDescuadres > 0)
    );
    const resumenDescuadres = {
      quedan: quedanDescuadres,
      confirmadas: confirmadasDescuadres,
      avisos: avisosDescuadres,
      total: quedanDescuadres + confirmadasDescuadres,
      estado: quedanDescuadres > 0 ? 'PENDIENTE' : 'HECHO'
    };

    const numPasoParte = mostrarPasoDescuadres ? 7 : 6;
    let pasoParte;
    if (marcas.parte && String(marcas.parte.estado || '').trim().toUpperCase() === 'HECHO') {
      // T-054 punto 1: el paso 6 solo cuenta como hecho si la marca es posterior
      // a que el paso 5 (cuadre) esté hecho ese día.
      const horaParte = String(marcas.parte.hora || '').trim();
      const minParte = _minutosHoraCierre_(horaParte);
      const minCuadre = ultimaCuadre ? _minutosHoraCierre_(ultimaCuadre.fecha_hora) : -1;
      const esPosteriorAlCuadre = paso5.estado === 'HECHO'
        && (minCuadre < 0 || (minParte >= 0 && minParte >= minCuadre));

      if (esPosteriorAlCuadre) {
        pasoParte = {
          n: numPasoParte,
          clave: 'parte',
          titulo: CIERRE_PASOS_[5].titulo,
          estado: 'HECHO',
          detalle: 'Parte copiado o enviado',
          hora: horaParte,
          usuario: String(marcas.parte.usuario || '')
        };
      } else {
        pasoParte = {
          n: numPasoParte,
          clave: 'parte',
          titulo: CIERRE_PASOS_[5].titulo,
          estado: 'PENDIENTE',
          provisional: true,
          detalle: 'copiado (provisional)',
          motivo: paso5.estado === 'HECHO'
            ? `El parte se copió a las ${horaParte || '—'}, antes de terminar el cuadre.`
            : 'El parte se copió antes de terminar el cuadre de hoy.',
          hora: horaParte,
          usuario: String(marcas.parte.usuario || '')
        };
      }
    } else {
      pasoParte = {
        n: numPasoParte,
        clave: 'parte',
        titulo: CIERRE_PASOS_[5].titulo,
        estado: 'PENDIENTE',
        detalle: 'Falta copiar o enviar el parte',
        motivo: resFilasCierre.error || `No consta el parte copiado ni enviado el ${_ddMmCierre_(fechaCanonica)}.`,
        hora: '',
        usuario: ''
      };
    }

    const pasos = [paso1, paso2, paso3, paso4, paso5];
    if (mostrarPasoDescuadres) {
      const estadoDesc = quedanDescuadres > 0 ? 'PENDIENTE' : 'HECHO';
      const pasoDescuadres = {
        n: 6,
        clave: 'descuadres',
        titulo: 'Revisar descuadres',
        estado: estadoDesc,
        detalle: quedanDescuadres > 0
          ? `Revisar descuadres · quedan ${quedanDescuadres}`
          : (avisosDescuadres > 0 && confirmadasDescuadres === 0
            ? `${avisosDescuadres} ${avisosDescuadres === 1 ? 'aviso' : 'avisos'} por revisar`
            : 'Descuadres revisados'),
        quedan: quedanDescuadres,
        confirmadas: confirmadasDescuadres,
        avisos: avisosDescuadres,
        hora: '',
        usuario: ''
      };
      if (estadoDesc === 'PENDIENTE') {
        pasoDescuadres.motivo = `Quedan ${quedanDescuadres} descuadres por revisar el ${_ddMmCierre_(fechaCanonica)}.`;
      }
      pasos.push(pasoDescuadres);
    }
    pasos.push(pasoParte);

    const avisos = erroresLectura.slice();
    if (paso5.estado !== 'HECHO' && (paso3.estado === 'PENDIENTE' || paso4.estado === 'PENDIENTE')) {
      const numeros = [];
      if (paso3.estado === 'PENDIENTE') numeros.push(3);
      if (paso4.estado === 'PENDIENTE') numeros.push(4);
      const aviso = `Antes de cuadrar faltan pasos: ${numeros.join(' y ')}. Si cuadras ahora, las diferencias saldrán falsas.`;
      avisos.push(aviso);
      paso5.aviso = aviso;
    }

    // T-054 punto 2: los pasos cuentan en orden. Un paso no cuenta como hecho
    // mientras haya un paso anterior pendiente (SALTADO sí cuenta como resuelto).
    let hechos = 0;
    let siguiente = null;
    for (const paso of pasos) {
      if (paso.estado === 'HECHO' || paso.estado === 'SALTADO') {
        hechos++;
      } else {
        siguiente = paso;
        break;
      }
    }
    const pasoActual = siguiente ? siguiente.n : null;

    const resultado = {
      fecha: fechaCanonica,
      pasos,
      hechos,
      paso_actual: pasoActual,
      siguiente: pasoActual,
      tareas_dia: tareasDia,
      confecciones_pendientes: confeccionesPendientesDia,
      descuadres: resumenDescuadres,
      avisos
    };

    // Guardar resumen mínimo en CacheService para la tarjeta de Inicio (T-045 regla 7)
    try {
      const cache = this.cacheService
        || (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function'
          ? CacheService.getScriptCache()
          : null);
      if (cache && typeof cache.put === 'function') {
        const datosVersion = (this.repo && typeof this.repo.getDatosVersion === 'function')
          ? this.repo.getDatosVersion()
          : '0';
        const claveResumen = `cierre_resumen:${datosVersion}:${fechaCanonica}`;
        cache.put(claveResumen, JSON.stringify({
          fecha: fechaCanonica,
          hechos,
          paso_actual: pasoActual,
          total_pasos: pasos.length,
          siguiente: resultado.siguiente,
          siguiente_titulo: siguiente ? siguiente.titulo : ''
        }), 21600);
      }
    } catch (e) {}

    return resultado;
  }

  /**
   * Guarda una marca manual del cierre. Solo admite los pasos con marca manual y el 6.
   *
   * @param {string|Date} fecha
   * @param {string} clave
   * @param {string} estado
   * @param {string} [usuario]
   * @returns {Object}
   */
  marcarPaso(fecha, clave, estado, usuario = 'SISTEMA') {
    const claveLimpia = String(clave === null || clave === undefined ? '' : clave).trim().toLowerCase();
    const estadoLimpio = String(estado === null || estado === undefined ? '' : estado).trim().toUpperCase();
    const fechaCanonica = this._fechaPedida_(fecha);

    if (!Object.prototype.hasOwnProperty.call(CIERRE_MARCAS_MANUALES_, claveLimpia)) {
      throw new Error(`El paso '${claveLimpia || ''}' es automático y no se puede marcar a mano.`);
    }
    const estadoPermitido = CIERRE_MARCAS_MANUALES_[claveLimpia];
    if (estadoLimpio !== estadoPermitido) {
      throw new Error(`El paso '${claveLimpia}' solo admite el estado ${estadoPermitido}.`);
    }
    if (!this.repo || typeof this.repo.appendCierreDia !== 'function') {
      throw new Error('El repositorio no permite guardar en CIERRE_DIA.');
    }

    if (claveLimpia === 'cambios' && estadoLimpio === 'HECHO' && this.recetasService && typeof this.recetasService.listarConfeccionesPendientes === 'function') {
      const pendConf = this.recetasService.listarConfeccionesPendientes(fechaCanonica) || [];
      if (pendConf.length > 0) {
        throw new Error(`Quedan ${pendConf.length} confecciones pendientes de origen el ${_ddMmCierre_(fechaCanonica)}. Resuélvelas o descártalas antes de cerrar el paso 3.`);
      }
    }

    const ahora = this._ahora_();
    const fila = {
      fecha: fechaCanonica,
      paso: claveLimpia,
      estado: estadoLimpio,
      usuario: String(usuario === null || usuario === undefined ? '' : usuario).trim() || 'SISTEMA',
      hora: _horaCierre_(ahora),
      nota: ''
    };
    const lock = this.lockService && typeof this.lockService.getScriptLock === 'function'
      ? this.lockService.getScriptLock()
      : null;
    if (lock) lock.waitLock(10000);
    try {
      this.repo.appendCierreDia(fila);
    } finally {
      if (lock && typeof lock.releaseLock === 'function') lock.releaseLock();
    }
    return {
      success: true,
      fecha: fila.fecha,
      paso: fila.paso,
      estado: fila.estado,
      usuario: fila.usuario,
      hora: fila.hora
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CierreService,
    CIERRE_PASOS_,
    CIERRE_MARCAS_MANUALES_
  };
}
