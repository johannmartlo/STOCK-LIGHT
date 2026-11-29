/**
 * Encadena la vista previa y la confirmación de varios CSV de Hispatec (T-048).
 * La clasificación y escritura de cada documento siguen perteneciendo a ImportacionService.
 */
const LOTE_CRYPTO_NODE = typeof module !== 'undefined' && module.exports ? require('crypto') : null;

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

  _resumen_(archivos) {
    const resumen = {
      documentosNuevos: { RECEPCIONES: 0, VENTAS: 0 },
      yaImportados: { RECEPCIONES: 0, VENTAS: 0 },
      cajasEntran: 0,
      cajasSalen: 0,
      documentosPendientes: 0,
      lineasPendientes: 0,
      modificadosEnErp: 0,
      confeccionado: [],
      documentosFechaEntrega: 0,
      lineasClienteExcluido: 0,
      fechaEntregaTexto: '',
      avisos: []
    };
    for (const archivo of archivos) {
      const prev = archivo.preview;
      if (!prev) continue;
      const tipo = archivo.tipoCsv === 'RECEPCIONES' ? 'RECEPCIONES' : 'VENTAS';
      const docs = Array.isArray(prev.documentos) ? prev.documentos : [];
      for (const doc of docs) {
        const cajas = Number(doc && doc.resumen && doc.resumen.cajasOk || 0);
        const excluidas = Number(doc && doc.resumen && doc.resumen.porEstado && doc.resumen.porEstado.CLIENTE_EXCLUIDO || 0);
        const soloExcluidas = excluidas > 0 && excluidas === Number(doc.totalLineas || 0);
        if (doc.estado === 'NUEVO' || doc.estado === 'STOCK_INSUFICIENTE' || soloExcluidas) {
          resumen.documentosNuevos[tipo]++;
        }
        if (doc.estado === 'NUEVO') {
          if (tipo === 'RECEPCIONES') resumen.cajasEntran += cajas;
          else resumen.cajasSalen += cajas;
        } else if (doc.estado === 'YA_IMPORTADO') {
          resumen.yaImportados[tipo]++;
        } else if (doc.estado === 'STOCK_INSUFICIENTE') {
          resumen.documentosPendientes++;
        } else if (doc.estado === 'MODIFICADO_EN_ERP') {
          resumen.modificadosEnErp++;
        }
      }
      resumen.lineasPendientes += Number(prev.resumen && prev.resumen.porEstado && prev.resumen.porEstado.PENDIENTE || 0);
      resumen.lineasClienteExcluido += Number(prev.lineasClienteExcluido || prev.resumen && prev.resumen.porEstado && prev.resumen.porEstado.CLIENTE_EXCLUIDO || 0);
      resumen.documentosFechaEntrega += Number(prev.documentosFechaEntrega || 0);
      if (prev.confeccionadoTexto) resumen.confeccionado.push(prev.confeccionadoTexto);
      if (Array.isArray(prev.avisos)) resumen.avisos.push(...prev.avisos);
    }
    resumen.confeccionadoTexto = resumen.confeccionado.join(' · ');
    resumen.fechaEntregaTexto = resumen.documentosFechaEntrega === 1
      ? '1 albarán con fecha de entrega: se apunta el día anterior'
      : (resumen.documentosFechaEntrega > 1
        ? `${resumen.documentosFechaEntrega} albaranes con fecha de entrega: se apuntan el día anterior`
        : '');
    resumen.avisos = Array.from(new Set(resumen.avisos.map(String)));
    resumen.hayAlgoConfirmable = Object.values(resumen.documentosNuevos).some(n => n > 0)
      || resumen.documentosPendientes > 0 || resumen.modificadosEnErp > 0 || resumen.lineasPendientes > 0;
    resumen.hayAlgoConfirmable = resumen.hayAlgoConfirmable || resumen.lineasClienteExcluido > 0;
    return resumen;
  }

  previsualizar(textos) {
    const lista = this._textos_(textos);
    const hashLote = this._hashLote_(lista);
    const ordenados = this._prepararOrden_(lista);
    let estado = this.movementService._cargarEstado().estado;
    let documentosSimulados = this.importacion._documentos_().slice();
    let secuencia = 0;
    const archivos = [];

    for (const item of ordenados) {
      if (item.error) {
        archivos.push({ indice: item.indice, tipoCsv: item.tipoCsv, error: item.error, preview: null });
        continue;
      }
      const movementSimulado = Object.create(this.movementService);
      movementSimulado._cargarEstado = () => ({ estado: this.importacion._clonarEstado_(estado) });
      const service = new this.ImportacionClass({ ...this.options, repository: this.repository, movementService: movementSimulado });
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

      const docsPrev = Array.isArray(preview.documentos) ? preview.documentos : [];
      for (let i = 0; i < preparado.documentos.length; i++) {
        const documento = preparado.documentos[i];
        const docPreview = docsPrev[i] || {};
        if (docPreview.estado === 'NUEVO') {
          const aplicado = service._aplicarDocumentoEnMemoria_(estado, documento, {
            docId: `SIM-DOC-${secuencia + 1}`,
            ahora: '', usuario: 'SIMULACION', simulado: true,
            nextSeq: () => ++secuencia
          });
          if (aplicado.ok) estado = aplicado.estado;
        }
        if (docPreview.estado === 'NUEVO' || docPreview.estado === 'STOCK_INSUFICIENTE') {
          documentosSimulados.push({
            tipo_documento: documento.tipoDoc === 'ENTRADA' ? 'COMPRA' : 'SALIDA',
            serie: documento.serie, numero: documento.numero,
            firma_lineas: documento.firma, entidad_nombre: documento.entidad || ''
          });
        }
      }
      archivos.push({ indice: item.indice, tipoCsv: item.tipoCsv, error: '', preview });
    }

    const resumen = this._resumen_(archivos);
    return { hash_lote: hashLote, archivos, resumen };
  }

  confirmar(textos, hashLote, usuario = 'SISTEMA') {
    const lista = this._textos_(textos);
    const hashCalculado = this._hashLote_(lista);
    if (String(hashLote || '').trim().toLowerCase() !== hashCalculado) {
      return { success: false, status: 'HASH_LOTE_NO_COINCIDE', hash_lote: hashCalculado, importados: [], error: 'Los archivos han cambiado desde la vista previa. Repítela antes de importar.' };
    }
    const previa = this.previsualizar(lista);
    const importados = [];
    for (const archivo of previa.archivos) {
      if (archivo.error || !archivo.preview) continue;
      const docs = Array.isArray(archivo.preview.documentos) ? archivo.preview.documentos : [];
      const nuevos = docs.some(doc => doc.estado !== 'YA_IMPORTADO' && doc.estado !== 'ANTERIOR_AL_CORTE' && doc.estado !== 'SIN_LINEAS_APLICABLES');
      if (!nuevos) continue;
      let resultado;
      try {
        resultado = this.importacion.confirmar(lista[archivo.indice], archivo.preview.hash, usuario);
        let intentos = 0;
        while (resultado && resultado.status === 'EN_CURSO' && intentos++ < 25) {
          resultado = this.importacion.confirmar(lista[archivo.indice], archivo.preview.hash, usuario);
        }
        if (resultado && resultado.status === 'EN_CURSO') throw new Error('La importación sigue en curso tras 25 tramos.');
        if (!resultado || resultado.success === false) {
          return { success: false, status: resultado && resultado.status || 'ERROR', importados, archivo: archivo.indice, resultado, error: resultado && (resultado.error || resultado.message) || 'No se pudo confirmar este archivo.' };
        }
        importados.push({ indice: archivo.indice, tipoCsv: archivo.tipoCsv, resultado });
      } catch (error) {
        return { success: false, status: 'ERROR_PARCIAL', importados, archivo: archivo.indice, error: error && error.message ? error.message : String(error) };
      }
    }
    return { success: true, status: importados.length ? 'CONFIRMADO' : 'SIN_CAMBIOS', hash_lote: hashCalculado, importados };
  }
}

if (typeof module !== 'undefined' && module.exports) module.exports = { ImportacionLoteService };
