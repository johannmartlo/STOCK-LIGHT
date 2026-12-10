/**
 * Encadena la vista previa y la confirmación de varios CSV de Hispatec (T-048).
 * La clasificación y escritura de cada documento siguen perteneciendo a ImportacionService.
 */
const LOTE_CRYPTO_NODE = typeof module !== 'undefined' && module.exports ? require('crypto') : null;
const LOTE_NOMBRES_NODE = typeof module !== 'undefined' && module.exports ? require('../NombresLegibles') : null;

const LOTE_CAMPOS_INTEGRIDAD_ = [
  'cajas_csv',
  'cajas_aplicadas',
  'cajas_no_seguidas',
  'cajas_cliente_excluido',
  'cajas_anteriores_corte',
  'cajas_serie_ignorada',
  'cajas_abono',
  'cajas_pendiente_catalogo',
  'cajas_ya_importadas',
  'cajas_error',
  'cajas_con_deuda',
  'deudas_saldadas'
];

class ImportacionLoteService {
  constructor(options = {}) {
    const ImportacionClass = typeof ImportacionService !== 'undefined'
      ? ImportacionService
      : (typeof require !== 'undefined' ? require('./ImportacionService').ImportacionService : null);
    if (!ImportacionClass) throw new Error('ImportacionService no está disponible.');
    this.ImportacionClass = ImportacionClass;
    this.options = options;
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('../Repository').SheetsRepository : null);
    this.repository = options.repository || (RepoClass ? new RepoClass() : null);
    if (!this.repository) throw new Error('SheetsRepository no está disponible.');
    this.importacion = new ImportacionClass({
      ...options,
      repository: this.repository
    });
    this.movementService = this.importacion.movementService;
    this.auditoriaService = options.auditoriaService || null;
  }

  _textos_(textos) {
    if (!Array.isArray(textos) || textos.length === 0) throw new Error('Suelta al menos un archivo CSV.');
    return textos.map(texto => String(texto === null || texto === undefined ? '' : texto));
  }

  _hashLote_(textos) {
    const contenido = JSON.stringify(textos.map(texto => [texto.length, texto]));
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.computeDigest === 'function') {
      const bytes = Utilities.computeDigest(
        Utilities.DigestAlgorithm.SHA_256,
        contenido,
        Utilities.Charset ? Utilities.Charset.UTF_8 : undefined
      );
      return bytes.map(byte => (byte < 0 ? byte + 256 : byte).toString(16).padStart(2, '0')).join('');
    }
    if (LOTE_CRYPTO_NODE) return LOTE_CRYPTO_NODE.createHash('sha256').update(contenido, 'utf8').digest('hex');
    throw new Error('No hay SHA-256 disponible en este entorno.');
  }

  _prepararOrden_(textos) {
    const items = textos.map((texto, indice) => {
      const cabecera = String(texto || '').replace(/^\uFEFF/, '').split(/\r?\n/, 1)[0] || '';
      const columnas = new Set(cabecera.split(';').map(valor => String(valor || '').trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '').toUpperCase()));
      if (['FECHA', 'PROVEEDOR', 'ARTICULO', 'ENVASE', 'CAJAS'].every(col => columnas.has(col))) {
        return { texto, indice, tipoCsv: 'STOCK_INICIAL', error: 'Este archivo se carga desde la pestaña «Stock inicial».' };
      }
      try {
        const parsed = this.importacion._parsear_(texto);
        const tipo = String(parsed && parsed.tipo || '').trim().toUpperCase();
        if (tipo !== 'RECEPCIONES' && tipo !== 'VENTAS') {
          return { texto, indice, tipoCsv: tipo || 'DESCONOCIDO', error: 'El CSV no es un informe de recepciones ni de ventas.' };
        }
        return { texto, indice, tipoCsv: tipo, error: '' };
      } catch (error) {
        return { texto, indice, tipoCsv: 'DESCONOCIDO', error: error && error.message ? error.message : String(error) };
      }
    });
    return items.sort((a, b) => {
      const prioridad = item => item.tipoCsv === 'RECEPCIONES' ? 0 : (item.tipoCsv === 'VENTAS' ? 1 : 2);
      return prioridad(a) - prioridad(b) || a.indice - b.indice;
    });
  }

  _nombreLegible_(texto) {
    if (LOTE_NOMBRES_NODE && typeof LOTE_NOMBRES_NODE.nombreLegible_ === 'function') {
      return LOTE_NOMBRES_NODE.nombreLegible_(texto);
    }
    if (typeof nombreLegible_ === 'function') return nombreLegible_(texto);
    return String(texto || '').trim();
  }

  _cajasAplicablesDoc_(doc) {
    if (!doc) return 0;
    if (typeof doc.cajasAplicadas === 'number' && Number.isFinite(doc.cajasAplicadas)) {
      return doc.cajasAplicadas;
    }
    if (doc.resumen && typeof doc.resumen.cajasOk === 'number' && Number.isFinite(doc.resumen.cajasOk)) {
      return doc.resumen.cajasOk;
    }
    const lineas = Array.isArray(doc.lineas) ? doc.lineas : [];
    return lineas.reduce((acc, linea) => (
      linea && linea.estado === 'OK' ? acc + Math.abs(Number(linea.cajas) || 0) : acc
    ), 0);
  }

  _formatearAvisos_(avisosRaw) {
    const etiquetasTipo = {
      SIN_PAREJA_EN_VENTAS: 'Sin ventas anteriores'
    };
    const porTipo = new Map();
    const textosDirectos = [];
    const textosVistos = new Set();

    for (const aviso of (Array.isArray(avisosRaw) ? avisosRaw : [])) {
      if (!aviso) continue;
      if (typeof aviso === 'string') {
        const limpio = aviso.trim();
        if (limpio && !textosVistos.has(limpio)) {
          textosVistos.add(limpio);
          textosDirectos.push(limpio);
        }
        continue;
      }
      if (typeof aviso === 'object') {
        const tipo = String(aviso.tipo || 'AVISO').trim().toUpperCase();
        const art = String(aviso.articulo || '').trim();
        const nombre = art ? this._nombreLegible_(art) : (aviso.serie && aviso.numero ? `${aviso.serie}/${aviso.numero}` : 'Sin detalle');
        if (!porTipo.has(tipo)) porTipo.set(tipo, new Map());
        const mapaArt = porTipo.get(tipo);
        mapaArt.set(nombre, (mapaArt.get(nombre) || 0) + 1);
      }
    }

    const salida = [];
    for (const [tipo, mapaArt] of porTipo.entries()) {
      const etiqueta = etiquetasTipo[tipo] || (tipo.charAt(0) + tipo.slice(1).toLowerCase().replace(/_/g, ' '));
      const items = Array.from(mapaArt.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      const detalle = items.map(([nombre, count], idx) => (
        idx === 0
          ? `${nombre} (${count} ${count === 1 ? 'línea' : 'líneas'})`
          : `${nombre} (${count})`
      )).join(', ');
      salida.push(`${etiqueta}: ${detalle}`);
    }
    for (const texto of textosDirectos) {
      salida.push(texto);
    }
    return salida;
  }

  _sumarIntegridad_(fuentes) {
    const totales = {};
    for (const campo of LOTE_CAMPOS_INTEGRIDAD_) totales[campo] = 0;
    for (const f of (Array.isArray(fuentes) ? fuentes : [])) {
      if (!f || typeof f !== 'object') continue;
      for (const campo of LOTE_CAMPOS_INTEGRIDAD_) {
        totales[campo] += Number(f[campo] || 0);
      }
    }
    return totales;
  }

  _resumen_(archivos) {
    const resumen = {
      documentosNuevos: { RECEPCIONES: 0, VENTAS: 0 },
      yaImportados: { RECEPCIONES: 0, VENTAS: 0 },
      cajasEntran: 0,
      cajasSalen: 0,
      documentosPendientes: 0,
      lineasPendientes: 0,
      modificadosEnErp: 0,
      documentosIncompletos: 0,
      recepcionesDesaparecidas: 0,
      confeccionado: [],
      recetasLineas: [],
      documentosFechaEntrega: 0,
      lineasClienteExcluido: 0,
      fechaEntregaTexto: '',
      fechaEntregaDetalle: [],
      avisoFechaManana: '',
      avisos: []
    };
    for (const campo of LOTE_CAMPOS_INTEGRIDAD_) resumen[campo] = 0;
    const avisosRaw = [];
    for (const archivo of archivos) {
      const prev = archivo.preview;
      if (!prev) continue;
      const tipo = archivo.tipoCsv === 'RECEPCIONES' ? 'RECEPCIONES' : 'VENTAS';
      const docs = Array.isArray(prev.documentos) ? prev.documentos : [];
      for (const doc of docs) {
        const cajas = this._cajasAplicablesDoc_(doc);
        const excluidas = Number(doc && doc.resumen && doc.resumen.porEstado && doc.resumen.porEstado.CLIENTE_EXCLUIDO || 0);
        const soloExcluidas = excluidas > 0 && excluidas === Number(doc.totalLineas || 0);
        if (doc.estado === 'NUEVO' || doc.estado === 'CONFIRMADO_PARCIAL' || doc.estado === 'STOCK_INSUFICIENTE' || soloExcluidas) {
          resumen.documentosNuevos[tipo]++;
        }
        if (doc.estado === 'NUEVO' || doc.estado === 'CONFIRMADO_PARCIAL') {
          if (tipo === 'RECEPCIONES') resumen.cajasEntran += cajas;
          else resumen.cajasSalen += cajas;
          if (doc.estado === 'CONFIRMADO_PARCIAL') {
            resumen.documentosPendientes++;
            resumen.lineasPendientes += Number(doc.lineasSinStock || 0);
          }
        } else if (doc.estado === 'YA_IMPORTADO') {
          resumen.yaImportados[tipo]++;
        } else if (doc.estado === 'STOCK_INSUFICIENTE') {
          resumen.documentosPendientes++;
          resumen.lineasPendientes += Number(doc.lineasSinStock || 0);
        } else if (doc.estado === 'MODIFICADO_EN_ERP') {
          resumen.modificadosEnErp++;
        } else if (doc.estado === 'FALTA_EN_INFORME') {
          resumen.documentosIncompletos++;
        }
      }
      resumen.recepcionesDesaparecidas += Number(prev.recepcionesDesaparecidas || 0);
      for (const campo of LOTE_CAMPOS_INTEGRIDAD_) {
        resumen[campo] += Number(prev[campo] || 0);
      }
      resumen.lineasPendientes += Number(prev.resumen && prev.resumen.porEstado && prev.resumen.porEstado.PENDIENTE || 0);
      resumen.lineasClienteExcluido += Number(prev.lineasClienteExcluido || prev.resumen && prev.resumen.porEstado && prev.resumen.porEstado.CLIENTE_EXCLUIDO || 0);
      resumen.documentosFechaEntrega += Number(prev.documentosFechaEntrega || 0);
      if (Array.isArray(prev.fechaEntregaDetalle)) resumen.fechaEntregaDetalle.push(...prev.fechaEntregaDetalle);
      if (prev.avisoFechaManana && !resumen.avisoFechaManana) resumen.avisoFechaManana = prev.avisoFechaManana;
      if (prev.confeccionadoTexto) resumen.confeccionado.push(prev.confeccionadoTexto);
      if (Array.isArray(prev.recetasLineas)) resumen.recetasLineas.push(...prev.recetasLineas);
      if (Array.isArray(prev.avisos)) avisosRaw.push(...prev.avisos);
    }
    resumen.confeccionadoTexto = resumen.confeccionado.join(' · ');
    resumen.fechaEntregaTexto = resumen.documentosFechaEntrega === 1
      ? '1 albarán con fecha de entrega: se apunta el día anterior'
      : (resumen.documentosFechaEntrega > 1
        ? `${resumen.documentosFechaEntrega} albaranes con fecha de entrega: se apuntan el día anterior`
        : '');
    resumen.avisos = this._formatearAvisos_(avisosRaw);
    resumen.hayAlgoConfirmable = Object.values(resumen.documentosNuevos).some(n => n > 0)
      || resumen.documentosPendientes > 0 || resumen.modificadosEnErp > 0 || resumen.lineasPendientes > 0
      || resumen.recepcionesDesaparecidas > 0;
    resumen.hayAlgoConfirmable = resumen.hayAlgoConfirmable || resumen.lineasClienteExcluido > 0;
    return resumen;
  }

  previsualizar(textos) {
    const lista = this._textos_(textos);
    const hashLote = this._hashLote_(lista);
    const ordenados = this._prepararOrden_(lista);
    let estado = this.movementService._cargarEstado().estado;
    let documentosSimulados = this.importacion._documentos_().slice();
    let deudasSimuladas = (this.repository && typeof this.repository.getConfeccionesPendientes === 'function')
      ? this.repository.getConfeccionesPendientes().map(d => Object.assign({}, d))
      : [];
    const archivos = [];

    for (const item of ordenados) {
      if (item.error) {
        archivos.push({ indice: item.indice, tipoCsv: item.tipoCsv, error: item.error, preview: null });
        continue;
      }
      const movementSimulado = Object.create(this.movementService);
      movementSimulado._cargarEstado = () => ({ estado: this.importacion._clonarEstado_(estado) });
      const repoSimulado = Object.create(this.repository);
      repoSimulado.getConfeccionesPendientes = () => deudasSimuladas.map(d => Object.assign({}, d));
      const service = new this.ImportacionClass({ ...this.options, repository: repoSimulado, movementService: movementSimulado });
      service._documentos_ = () => documentosSimulados.slice();
      let preview;
      let preparado;
      try {
        preview = service.previsualizar(item.texto);
        preparado = service._preparar_(item.texto);
      } catch (error) {
        archivos.push({ indice: item.indice, tipoCsv: item.tipoCsv, error: error && error.message ? error.message : String(error), preview: null });
        continue;
      }

      if (preview && preview._estadoSimulado) {
        estado = preview._estadoSimulado;
      }
      if (preview && Array.isArray(preview._deudasSimuladas)) {
        deudasSimuladas = preview._deudasSimuladas.map(d => Object.assign({}, d));
      }

      const docsPrev = Array.isArray(preview.documentos) ? preview.documentos : [];
      for (let i = 0; i < preparado.documentos.length; i++) {
        const documento = preparado.documentos[i];
        const docPreview = docsPrev[i] || {};
        if (docPreview.estado === 'NUEVO' || docPreview.estado === 'CONFIRMADO_PARCIAL' || docPreview.estado === 'STOCK_INSUFICIENTE') {
          documentosSimulados.push({
            tipo_documento: documento.tipoDoc === 'ENTRADA' ? 'COMPRA' : 'SALIDA',
            serie: documento.serie, numero: documento.numero,
            fecha_documento: documento.fecha || '',
            dia_carga: documento.fechaEntregaAjustada ? (documento.fechaCarga || '') : '',
            firma_lineas: documento.firma, entidad_nombre: documento.entidad || ''
          });
        }
      }
      archivos.push({ indice: item.indice, tipoCsv: item.tipoCsv, error: '', preview });
    }

    const resumen = this._resumen_(archivos);
    const totalesIntegridad = this._sumarIntegridad_(archivos.map(a => a.preview));
    return Object.assign({ hash_lote: hashLote, archivos, resumen }, totalesIntegridad);
  }

  confirmar(textos, hashLote, usuario = 'SISTEMA') {
    const lista = this._textos_(textos);
    const hashCalculado = this._hashLote_(lista);
    if (String(hashLote || '').trim().toLowerCase() !== hashCalculado) {
      return { success: false, status: 'HASH_LOTE_NO_COINCIDE', hash_lote: hashCalculado, importados: [], error: 'Los archivos han cambiado desde la vista previa. Repítela antes de importar.' };
    }
    const previa = this.previsualizar(lista);
    const importados = [];
    const fuentesIntegridad = [];
    const avisosRaw = [];
    for (const archivo of previa.archivos) {
      if (archivo.error || !archivo.preview) continue;
      const docs = Array.isArray(archivo.preview.documentos) ? archivo.preview.documentos : [];
      const nuevos = docs.some(doc => doc.estado !== 'YA_IMPORTADO' && doc.estado !== 'ANTERIOR_AL_CORTE' && doc.estado !== 'SIN_LINEAS_APLICABLES' && doc.estado !== 'FALTA_EN_INFORME')
        || Number(archivo.preview.recepcionesDesaparecidas || 0) > 0;
      if (!nuevos) {
        fuentesIntegridad.push(archivo.preview);
        if (Array.isArray(archivo.preview.avisos)) avisosRaw.push(...archivo.preview.avisos);
        continue;
      }
      let resultado;
      try {
        resultado = this.importacion.confirmar(lista[archivo.indice], archivo.preview.hash, usuario, { omitirAuditoria: true });
        let intentos = 0;
        while (resultado && resultado.status === 'EN_CURSO' && intentos++ < 25) {
          resultado = this.importacion.confirmar(lista[archivo.indice], archivo.preview.hash, usuario, { omitirAuditoria: true });
        }
        if (resultado && resultado.status === 'EN_CURSO') throw new Error('La importación sigue en curso tras 25 tramos.');
        if (!resultado || resultado.success === false) {
          return { success: false, status: resultado && resultado.status || 'ERROR', importados, archivo: archivo.indice, resultado, error: resultado && (resultado.error || resultado.message) || 'No se pudo confirmar este archivo.' };
        }
        importados.push({ indice: archivo.indice, tipoCsv: archivo.tipoCsv, resultado });
        fuentesIntegridad.push(resultado);
        if (Array.isArray(resultado.avisos)) avisosRaw.push(...resultado.avisos);
      } catch (error) {
        return { success: false, status: 'ERROR_PARCIAL', importados, archivo: archivo.indice, error: error && error.message ? error.message : String(error) };
      }
    }
    if (importados.length > 0) {
      try {
        const AudClass = (typeof AuditoriaService !== 'undefined')
          ? AuditoriaService
          : (typeof require !== 'undefined' ? require('../AuditoriaService').AuditoriaService : null);
        const audSvc = this.auditoriaService || (AudClass ? new AudClass({ repository: this.importacion && this.importacion.repo, movementService: this.importacion && this.importacion.movementService, catalogoService: this.importacion && this.importacion.catalogoService, reloj: this.importacion && this.importacion.reloj }) : null);
        if (audSvc && typeof audSvc.auditar === 'function') {
          audSvc.auditar(null, { origen: 'IMPORTACION' });
        }
      } catch (audErr) {
        // Un fallo de la auditoría nunca rompe la importación
      }
    }
    const totalesIntegridad = this._sumarIntegridad_(fuentesIntegridad);
    const avisos = this._formatearAvisos_(avisosRaw);
    const salida = Object.assign({ success: true, status: importados.length ? 'CONFIRMADO' : 'SIN_CAMBIOS', hash_lote: hashCalculado, importados }, totalesIntegridad);
    if (avisos.length > 0) salida.avisos = avisos;
    return salida;
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ImportacionLoteService };
