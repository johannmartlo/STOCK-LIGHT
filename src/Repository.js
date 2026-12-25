/**
 * STOCK-LIGHT — Repository.js
 * 
 * Capa de Persistencia y Acceso a Google Sheets.
 * ÚNICO módulo autorizado para invocar SpreadsheetApp.
 * 
 * Cumple estrictamente con las reglas de rendimiento:
 * - Prohibido getValue(), setValue(), appendRow() en bucles.
 * - Lectura y escritura exclusiva mediante getValues() y setValues() en bloques contiguos.
 * - Cero fórmulas de cálculo en celdas.
 */

// Importaciones condicionales para entorno Node.js / Testing (aisladas sin 'var' para evitar colisiones en Apps Script V8)
if (typeof require !== 'undefined') {
  global.resolveDatabaseSpreadsheet_ = global.resolveDatabaseSpreadsheet_ || require('./Config').resolveDatabaseSpreadsheet_;
  try {
    const fechasMod = require('./Fechas');
    global.normalizarFechaNegocio = global.normalizarFechaNegocio || fechasMod.normalizarFechaNegocio;
  } catch (e) {}
  try {
    const idsMod = require('./Ids');
    global.nuevoId = global.nuevoId || idsMod.nuevoId;
  } catch (e) {}
}

const SCHEMA_DEFINITIONS = {
  MAESTRO: [
    'codigo_articulo',
    'codigo_envase',
    'nombre_articulo',
    'descripcion_envase',
    'es_predeterminado',
    'grupo_comercial',
    'activo',
    'tenant_id',
    'fecha_alta'
  ],
  DOCUMENTOS: [
    'id_documento',
    'sha256_hash',
    'tipo_documento',
    'serie',
    'numero',
    'fecha_documento',
    'entidad_nombre',
    'total_lineas',
    'total_cajas',
    'drive_file_id',
    'drive_url',
    'estado_proceso',
    'fecha_subida',
    'usuario_subida',
    'firma_lineas',
    'dia_carga'
  ],
  PENDIENTES: [
    'id_pendiente',
    'id_importacion',
    'tipo_doc',
    'serie',
    'numero',
    'linea',
    'fecha_negocio',
    'entidad',
    'articulo',
    'envase',
    'cajas',
    'kg',
    'motivo',
    'estado',
    'fecha_alta',
    'fecha_resolucion'
  ],
  IMPORTACIONES: [
    'id_importacion',
    'fecha_hora',
    'usuario',
    'tipo_csv',
    'hash',
    'documentos_nuevos',
    'documentos_saltados',
    'documentos_modificados',
    'documentos_pendientes',
    'lineas_ok',
    'lineas_no_seguidas',
    'lineas_abono',
    'lineas_series_ignoradas',
    'lineas_pendientes',
    'lineas_cliente_excluido',
    'lineas_error',
    'estado',
    'ultimo_tramo',
    'lineas_anteriores_corte',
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
    'deudas_saldadas',
    'lineas_csv',
    'documentos_incompletos'
  ],
  VERSIONES_DOCUMENTO: [
    'id_version',
    'id_pendiente',
    'id_documento',
    'firma_lineas',
    'lineas_json',
    'fecha_alta',
    'estado',
    'fecha_resolucion',
    'usuario',
    'motivo'
  ],
  MOVIMIENTOS: [
    'id_movimiento',
    'fecha_hora',
    'tipo_movimiento',
    'id_documento_ref',
    'codigo_articulo',
    'codigo_envase',
    'cajas',
    'signo',
    'partida_origen',
    'motivo_ajuste',
    'usuario',
    'observaciones',
    'estado',
    'fecha_negocio',
    'entidad_nombre',
    'secuencia',
    'origen_dato',
    'kg_informativo',
    'id_movimiento_ref',
    'id_capa_objetivo',
    'id_capa_creada'
  ],
  CAPAS_FIFO: [
    'id_capa',
    'id_movimiento_entrada',
    'fecha_capa',
    'codigo_articulo',
    'codigo_envase',
    'cajas_iniciales',
    'cajas_consumidas',
    'cajas_restantes',
    'estado_capa',
    'partida',
    'documento_ref',
    'proveedor',
    'id_capa_origen',
    'origen_dato'
  ],
  CONSUMOS_FIFO: [
    'id_movimiento',
    'orden',
    'id_capa',
    'codigo_articulo',
    'codigo_envase',
    'cajas',
    'fecha_negocio'
  ],
  REPROCESOS: [
    'id_reproceso',
    'fecha',
    'fecha_hora',
    'usuario',
    'total_retirado',
    'total_destinos',
    'destrio_cajas',
    'destrio_kg',
    'cambio_envase',
    'estado',
    'observaciones'
  ],
  REPROCESO_LINEAS: [
    'id_reproceso',
    'tipo',
    'id_capa',
    'codigo_articulo',
    'codigo_envase',
    'cajas',
    'proveedor',
    'fecha_capa',
    'destrio_prorrateado',
    'id_movimiento'
  ],
  STOCK_ACTUAL: [
    'stock_key',
    'codigo_articulo',
    'nombre_articulo',
    'codigo_envase',
    'descripcion_envase',
    'cajas_actuales',
    'fecha_ultima_actualizacion',
    'ultimo_movimiento_id'
  ],
  GRUPOS_ENVASE: [
    'codigo_envase',
    'descripcion_envase',
    'grupo_envase',
    'activo'
  ],
  MAESTRO_ARTICULOS: [
    'id',
    'nombre',
    'activo'
  ],
  MAESTRO_ENVASES: [
    'id',
    'nombre',
    'tara_kg',
    'peso_unitario_kg',
    'activo'
  ],
  GRUPOS_COMERCIALES: [
    'id',
    'nombre',
    'orden_visual',
    'activo',
    'tipo'
  ],
  MATRIZ_ARTICULO_ENVASE: [
    'id',
    'articulo',
    'envase',
    'grupo_comercial',
    'subgrupo',
    'prioridad',
    'activo',
    'observaciones'
  ],
  ATRIBUTOS: [
    'nombre',
    'descripcion',
    'activo'
  ],
  REGLAS_CLASIFICACION: [
    'id',
    'atributo',
    'valor',
    'prioridad',
    'articulo_contiene',
    'articulo_excluye',
    'envase_contiene',
    'envase_excluye',
    'activo',
    'observaciones'
  ],
  CATALOGO: [
    'articulo',
    'envase',
    'atributo',
    'valor',
    'activo',
    'observaciones'
  ],
  AGRUPACIONES: [
    'agrupacion',
    'orden',
    'grupo',
    'subgrupo',
    'filtro',
    'activo',
    'color',
    'dias_aviso',
    'stock_bajo'
  ],
  LOG_OPERACIONES: [
    'id_log',
    'fecha_hora',
    'usuario',
    'operacion',
    'codigo_articulo',
    'nombre_articulo',
    'codigo_envase',
    'descripcion_envase',
    'cantidad_cajas',
    'origen',
    'destino',
    'motivo',
    'referencia',
    'estado',
    'observaciones'
  ],
  // Hoja de entrada del stock inicial (T-011). Se crea con solo la cabecera.
  STOCK_INICIAL_ENTRADA: [
    'Fecha',
    'Proveedor',
    'Articulo',
    'Envase',
    'Cajas',
    'Kg'
  ],
  // Patrones de clientes cuyas ventas no pasan por el almacén (T-031).
  CLIENTES_EXCLUIDOS: [
    'patron',
    'activo',
    'nota',
    'fecha_alta',
    'usuario'
  ],
  // Descripción de recepción → nombre de artículo de venta (T-032).
  EQUIVALENCIAS_ARTICULO: [
    'descripcion',
    'nombre_articulo',
    'activo',
    'nota'
  ],
  // Cuadres de la noche por familia (T-040). Solo añadir.
  CUADRES: [
    'id_cuadre',
    'familia',
    'fecha_hora',
    'usuario',
    'lineas_contadas',
    'lineas_con_diferencia',
    'cajas_diferencia',
    'ids_ajustes'
  ],
  // Líneas contadas del cuadre para revisión de descuadres (T-046) y causas de fiabilidad (T-060).
  CUADRE_LINEAS: [
    'id_linea_cuadre',
    'id_cuadre',
    'fecha',
    'familia',
    'articulo',
    'envase',
    'deberia',
    'hay',
    'diferencia',
    'id_ajuste_cuadre',
    'estado_revision',
    'id_confirmacion',
    'tipo_resolucion',
    'ids_movimientos',
    'id_reproceso',
    'fecha_hora',
    'usuario',
    'causa',
    'nota_causa'
  ],
  // Recuentos generales y por variedad (T-095).
  RECUENTOS: [
    'id_recuento',
    'tipo',
    'estado',
    'fecha',
    'corte',
    'corte_anterior',
    'creado_por',
    'aplicado_por',
    'fecha_hora',
    'cajas_app',
    'cajas_contadas',
    'cajas_faltan',
    'cajas_sobran',
    'cerrados'
  ],
  // Líneas por partida de los recuentos (T-095).
  RECUENTO_LINEAS: [
    'id_linea',
    'id_recuento',
    'variedad',
    'articulo',
    'envase',
    'agricultor',
    'fecha_entrada',
    'cajas_app',
    'cajas_contadas',
    'solo_total',
    'contado_por',
    'fecha_hora'
  ],
  // Marcas manuales del cierre del día (T-043). Solo añadir.
  CIERRE_DIA: [
    'fecha',
    'paso',
    'estado',
    'usuario',
    'hora',
    'nota'
  ],
  // Líneas configurables del parte móvil (T-047, ampliado T-052 con tipo y color).
  PARTE_LINEAS: [
    'familia',
    'orden',
    'etiqueta',
    'formato',
    'articulo_contiene',
    'envase_contiene',
    'categoria',
    'activo',
    'tipo',
    'color'
  ],
  // Recetas de confección y envases equivalentes (T-055, T-078 reparto).
  RECETAS: [
    'id_receta',
    'destino_articulo',
    'destino_envase',
    'modo',
    'origenes',
    'rendimiento',
    'activa',
    'desde',
    'notas',
    'actualizado_por',
    'actualizado_en',
    'reparto'
  ],
  // Confecciones pendientes de asignar origen en el cierre o en descuadres (T-055).
  CONFECCIONES_PENDIENTES: [
    'id',
    'fecha',
    'destino_articulo',
    'destino_envase',
    'cajas',
    'id_receta',
    'documento_ref',
    'candidatos',
    'estado',
    'resuelta_por',
    'resuelta_en',
    'ids_movimientos',
    'nota'
  ],
  // Registro de consultas al asistente de IA (T-056a).
  LOG_IA: [
    'fecha_hora',
    'usuario',
    'rol',
    'pregunta',
    'respuesta',
    'herramientas',
    'vueltas',
    'tokens_entrada',
    'tokens_salida',
    'coste_usd',
    'modelo',
    'duracion_ms',
    'error'
  ],
  // Revisiones del día generadas por el asistente de IA (T-056b).
  REVISIONES_IA: [
    'fecha',
    'fecha_hora',
    'usuario',
    'modelo',
    'hallazgos',
    'descartados',
    'coste_usd',
    'error'
  ],
  // Órdenes preparadas por el asistente pendientes de confirmación humana (T-056b).
  ORDENES_IA: [
    'id_orden',
    'fecha_hora',
    'usuario',
    'rol',
    'tipo',
    'parametros',
    'resumen',
    'huella',
    'estado',
    'confirmada_en',
    'resultado',
    'ids_movimientos'
  ],
  // Registro diario y por importación de autoauditoría (T-068). Solo añade filas.
  AUDITORIA: [
    'fecha',
    'fecha_hora',
    'origen',
    'estado',
    'rojos',
    'ambares',
    'duracion_ms',
    'json'
  ],
  AGRICULTORES: [
    'numero',
    'nombre',
    'activo'
  ],
  HOJAS_LECTURAS: [
    'id_lectura',
    'fecha_hora',
    'usuario',
    'codigo',
    'version_lector',
    'modelo',
    'campos',
    'avisos',
    'id_foto',
    'tokens_entrada',
    'tokens_salida',
    'coste_usd',
    'duracion_ms',
    'error'
  ],
  HOJAS_MUELLE: [
    'id_hoja',
    'id_lectura',
    'fecha_hora',
    'usuario',
    'estado',
    'codigo',
    'fecha',
    'agricultor',
    'numero_hoja',
    'sigue',
    'valores',
    'avisos_aceptados',
    'motivo',
    'huella'
  ],
  HOJAS_LINEAS: [
    'id_hoja',
    'fila',
    'producto',
    'columna',
    'agricultor',
    'fecha',
    'cajas',
    'kilos',
    'pale',
    'marcas',
    'fecha_entrada',
    'cajas_hechas',
    'destrio'
  ],
  DISPOSITIVOS: [
    'id_dispositivo',
    'id_usuario',
    'token_hash',
    'descripcion',
    'version_credenciales',
    'creado_en',
    'ultimo_uso',
    'expira_en',
    'revocado'
  ],
  USUARIOS: [
    'id_usuario',
    'nombre',
    'rol',
    'activo',
    'token_hash',
    'pin_hash',
    'pin_salt',
    'intentos_fallidos',
    'bloqueado_hasta',
    'version_credenciales',
    'fecha_alta',
    'ultimo_acceso',
    'usuario',
    'clave_hash',
    'clave_temporal',
    'clave_caduca'
  ]
};

class SheetsRepository {
  /**
   * @param {GoogleAppsScript.Spreadsheet.Spreadsheet|Object} [spreadsheetOrOptions] 
   */
  constructor(spreadsheetOrOptions = null) {
    if (spreadsheetOrOptions && typeof spreadsheetOrOptions.getSheetByName === 'function') {
      this._spreadsheet = spreadsheetOrOptions;
      this._options = {};
    } else {
      this._options = (spreadsheetOrOptions && typeof spreadsheetOrOptions === 'object') ? spreadsheetOrOptions : {};
      this._spreadsheet = this._options.spreadsheet || null;
    }
    this._catalogoVersion = 0;
    this._lecturasReales = 0;
    this._tableCache = new Map();
    this._headerCache = new Map();
    this._propertiesService = this._options.propertiesService || null;
    this._cacheService = this._options.cacheService || null;
    this._sheetsApi = this._options.sheetsApi || null;
    this._datosVersionLocal = 0;
    this._sesionesVersionLocal = 1;
  }

  static getLecturasGlobales() {
    return SheetsRepository._lecturasGlobales || 0;
  }

  static resetLecturasGlobales() {
    SheetsRepository._lecturasGlobales = 0;
  }

  _registrarLecturaReal_(cantidad = 1) {
    const n = Number(cantidad || 1);
    this._lecturasReales = (this._lecturasReales || 0) + n;
    SheetsRepository._lecturasGlobales = (SheetsRepository._lecturasGlobales || 0) + n;
  }

  getLecturasReales() {
    return this._lecturasReales || 0;
  }

  resetLecturasReales() {
    this._lecturasReales = 0;
  }

  /**
   * Limpia la caché de tablas de esta instancia (caché por petición).
   */
  clearCache() {
    if (this._tableCache) this._tableCache.clear();
  }

  /**
   * Invalida una hoja concreta en la caché de esta instancia.
   * @param {string} sheetName
   */
  invalidateSheet(sheetName) {
    if (this._tableCache && sheetName) {
      this._tableCache.delete(sheetName);
    }
  }

  _getPropertiesService_() {
    if (this._propertiesService) return this._propertiesService;
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      return PropertiesService.getScriptProperties();
    }
    return null;
  }

  _claveVersionMemoria_() {
    try {
      const ss = this._spreadsheet;
      if (ss && typeof ss.getId === 'function' && ss.getId()) {
        return String(ss.getId());
      }
    } catch (e) {}
    return '__default__';
  }

  /**
   * Devuelve la versión global de datos (`DATOS_VERSION`) que sube en cada escritura.
   * @returns {string}
   */
  getDatosVersion() {
    const props = this._getPropertiesService_();
    if (props && typeof props.getProperty === 'function') {
      try {
        const val = props.getProperty('DATOS_VERSION');
        if (val !== null && val !== undefined && String(val).trim() !== '') {
          return String(val).trim();
        }
      } catch (e) {}
    }
    const clave = this._claveVersionMemoria_();
    const enMem = SheetsRepository._datosVersionMemoria.get(clave);
    if (enMem !== undefined) return String(enMem);
    return String(this._datosVersionLocal || 0);
  }

  /**
   * Único punto de notificación tras cualquier escritura en una hoja:
   * invalida la hoja en caché por petición y sube `DATOS_VERSION`.
   * @param {string} sheetName
   * @private
   */
  _marcarEscritura_(sheetName) {
    if (sheetName) {
      this.invalidateSheet(sheetName);
    }
    const clave = this._claveVersionMemoria_();
    const actualMem = Number(SheetsRepository._datosVersionMemoria.get(clave) || this._datosVersionLocal || 0);
    let siguiente = actualMem + 1;

    const props = this._getPropertiesService_();
    if (props && typeof props.getProperty === 'function' && typeof props.setProperty === 'function') {
      try {
        const raw = props.getProperty('DATOS_VERSION');
        const actualProp = Number(raw);
        const base = Number.isFinite(actualProp) && actualProp >= 0 ? actualProp : actualMem;
        siguiente = base + 1;
        props.setProperty('DATOS_VERSION', String(siguiente));
      } catch (e) {
        // Si ScriptProperties falla, mantener versión en memoria
      }
    }
    this._datosVersionLocal = siguiente;
    SheetsRepository._datosVersionMemoria.set(clave, siguiente);
    if (String(sheetName || '').trim().toUpperCase() === 'USUARIOS') {
      this.incrementarSesionesVersion();
    }
  }

  _getCacheService_() {
    if (this._cacheService) return this._cacheService;
    if (typeof CacheService !== 'undefined' && CacheService && typeof CacheService.getScriptCache === 'function') {
      try {
        return CacheService.getScriptCache();
      } catch (e) {}
    }
    return null;
  }

  /**
   * Devuelve la versión global de sesiones (`SESIONES_VERSION`).
   * Sube cada vez que cambia la hoja `USUARIOS` para invalidar cachés de sesión (T-066).
   * @returns {string}
   */
  getSesionesVersion() {
    const clave = this._claveVersionMemoria_();
    let maxVer = Number(SheetsRepository._sesionesVersionMemoria.get(clave) || this._sesionesVersionLocal || 1);
    const props = this._getPropertiesService_();
    if (props && typeof props.getProperty === 'function') {
      try {
        const val = Number(props.getProperty('SESIONES_VERSION'));
        if (Number.isFinite(val) && val > maxVer) maxVer = val;
      } catch (e) {}
    }
    const cache = this._getCacheService_();
    if (cache && typeof cache.get === 'function') {
      try {
        const valC = Number(cache.get('SL_SESIONES_VERSION'));
        if (Number.isFinite(valC) && valC > maxVer) maxVer = valC;
      } catch (e) {}
    }
    return String(maxVer);
  }

  /**
   * Incrementa `SESIONES_VERSION` en PropertiesService, CacheService y memoria (T-066).
   * @returns {string}
   */
  incrementarSesionesVersion() {
    const clave = this._claveVersionMemoria_();
    const actual = Number(this.getSesionesVersion() || 1);
    const siguiente = (Number.isFinite(actual) && actual >= 1 ? actual : 1) + 1;
    const props = this._getPropertiesService_();
    if (props && typeof props.setProperty === 'function') {
      try {
        props.setProperty('SESIONES_VERSION', String(siguiente));
      } catch (e) {}
    }
    const cache = this._getCacheService_();
    if (cache && typeof cache.put === 'function') {
      try {
        cache.put('SL_SESIONES_VERSION', String(siguiente), 21600);
      } catch (e) {}
    }
    this._sesionesVersionLocal = siguiente;
    SheetsRepository._sesionesVersionMemoria.set(clave, siguiente);
    return String(siguiente);
  }

  /**
   * Convierte una fecha/hora local de Europe/Madrid (dd/mm/yyyy HH:mm[:ss]) a ISO UTC.
   * @param {string} texto
   * @returns {string|null}
   * @private
   */
  _parseFechaHoraMadridAIso_(texto) {
    const m = String(texto || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!m) return null;
    const d = Number(m[1]);
    const mo = Number(m[2]);
    const y = Number(m[3]);
    const hh = Number(m[4]);
    const mm = Number(m[5]);
    const ss = Number(m[6] || 0);
    if (mo < 1 || mo > 12 || d < 1 || d > 31 || hh > 23 || mm > 59 || ss > 59) return null;

    const utcGuess = Date.UTC(y, mo - 1, d, hh, mm, ss);
    const offsetMadridMs = (ms) => {
      const partes = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23'
      }).formatToParts(new Date(ms));
      const get = (tipo) => Number((partes.find(p => p.type === tipo) || {}).value || 0);
      const localAsUtc = Date.UTC(get('year'), get('month') - 1, get('day'), get('hour'), get('minute'), get('second'));
      return localAsUtc - ms;
    };
    try {
      const off1 = offsetMadridMs(utcGuess);
      let realMs = utcGuess - off1;
      const off2 = offsetMadridMs(realMs);
      if (off2 !== off1) realMs = utcGuess - off2;
      return new Date(realMs).toISOString();
    } catch (e) {
      return null;
    }
  }

  /**
   * Comprueba si el interruptor `LECTURA_EN_BLOQUE` está activo ('SI'). Por defecto apagado.
   * @param {Object} [options={}]
   * @returns {boolean}
   */
  esLecturaEnBloqueActiva_(options = {}) {
    if (options && options.forzarBatchGet === true) return true;
    const props = (options && options.propertiesService) || this._getPropertiesService_();
    if (!props || typeof props.getProperty !== 'function') return false;
    try {
      const val = props.getProperty('LECTURA_EN_BLOQUE');
      return String(val === undefined || val === null ? '' : val).trim().toUpperCase() === 'SI';
    } catch (e) {
      return false;
    }
  }

  /**
   * Convierte una matriz [cabecera, ...filas] en un array de objetos normalizados.
   * @param {Array<Array<*>>} matrix
   * @returns {Array<Object>}
   * @private
   */
  _parseMatrixToRecords_(matrix) {
    if (!Array.isArray(matrix) || matrix.length <= 1) return [];
    const headerRow = Array.isArray(matrix[0]) ? matrix[0] : [];
    const headers = headerRow.map(h => String(h === undefined || h === null ? '' : h).trim());
    if (headers.length === 0) return [];

    const records = [];
    const DATE_COLUMNS = new Set(['fecha_negocio', 'fecha_capa', 'fecha_documento', 'dia_carga', 'desde']);
    const DATETIME_COLUMNS = new Set(['fecha_hora']);
    const normFn = typeof normalizarFechaNegocio === 'function'
      ? normalizarFechaNegocio
      : (typeof global !== 'undefined' && global.normalizarFechaNegocio ? global.normalizarFechaNegocio : (d => d));

    for (let i = 1; i < matrix.length; i++) {
      const row = Array.isArray(matrix[i]) ? matrix[i] : [];
      if (row.length === 0) continue;
      let todaVacia = true;
      for (let k = 0; k < headers.length; k++) {
        const cell = row[k];
        if (cell !== '' && cell !== null && cell !== undefined) {
          todaVacia = false;
          break;
        }
      }
      if (todaVacia) continue;

      const obj = {};
      for (let j = 0; j < headers.length; j++) {
        const colName = headers[j];
        let val = j < row.length ? row[j] : '';
        if (DATE_COLUMNS.has(colName)) {
          if (val instanceof Date) {
            try {
              val = normFn(val);
            } catch (e) {}
          } else if (typeof val === 'string') {
            const trimmed = val.trim();
            const mSlash = trimmed.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);
            if (mSlash) {
              try {
                val = normFn(`${mSlash[1]}/${mSlash[2]}/${mSlash[3]}`);
              } catch (e) {}
            }
          }
        } else if (DATETIME_COLUMNS.has(colName)) {
          if (val instanceof Date && !isNaN(val.getTime())) {
            val = val.toISOString();
          } else if (typeof val === 'string') {
            const iso = this._parseFechaHoraMadridAIso_(val);
            if (iso) val = iso;
          }
        }
        obj[colName] = (val !== undefined && val !== null) ? val : '';
      }
      records.push(obj);
    }
    return records;
  }

  /**
   * Pre-carga en bloque varias hojas con el servicio avanzado de Sheets (`batchGet`)
   * y rellena la caché de esta petición. Solo actúa si `LECTURA_EN_BLOQUE === 'SI'`
   * (o `options.forzarBatchGet === true`). Si está apagado o el servicio no está disponible,
   * no lanza error y las llamadas posteriores usan `readTable` con el mismo resultado.
   *
   * @param {Array<string>} sheetNames
   * @param {Object} [options={}]
   * @returns {{ usedBatchGet: boolean, loaded: Array<string> }}
   */
  preloadTables(sheetNames, options = {}) {
    if (!Array.isArray(sheetNames) || sheetNames.length === 0) {
      return { usedBatchGet: false, loaded: [] };
    }

    if (!this.esLecturaEnBloqueActiva_(options)) {
      return { usedBatchGet: false, loaded: [] };
    }

    const sheetsApi = (options && options.sheetsApi)
      || this._sheetsApi
      || (typeof Sheets !== 'undefined' ? Sheets : null);
    const hasBatchGet = Boolean(
      sheetsApi
      && sheetsApi.Spreadsheets
      && sheetsApi.Spreadsheets.Values
      && typeof sheetsApi.Spreadsheets.Values.batchGet === 'function'
    );
    if (!hasBatchGet) {
      return { usedBatchGet: false, loaded: [] };
    }

    const ss = this.getSpreadsheet();
    const spreadsheetId = ss && typeof ss.getId === 'function' ? String(ss.getId() || '').trim() : '';
    if (!spreadsheetId) {
      return { usedBatchGet: false, loaded: [] };
    }

    const pendientes = [];
    const vistos = new Set();
    for (const nombre of sheetNames) {
      const limpio = String(nombre || '').trim();
      if (!limpio || vistos.has(limpio)) continue;
      vistos.add(limpio);
      if (this._tableCache.has(limpio)) continue;
      if (typeof ss.getSheetByName === 'function') {
        const sheet = ss.getSheetByName(limpio);
        if (!sheet) continue;
      }
      pendientes.push(limpio);
    }

    if (pendientes.length === 0) {
      return { usedBatchGet: false, loaded: [] };
    }

    try {
      this._registrarLecturaReal_(1);
      const response = sheetsApi.Spreadsheets.Values.batchGet(spreadsheetId, {
        ranges: pendientes,
        valueRenderOption: 'UNFORMATTED_VALUE',
        dateTimeRenderOption: 'FORMATTED_STRING'
      });
      const valueRanges = response && Array.isArray(response.valueRanges) ? response.valueRanges : [];
      const loaded = [];
      for (let i = 0; i < pendientes.length; i++) {
        const sheetName = pendientes[i];
        const vr = valueRanges[i];
        const values = vr && Array.isArray(vr.values) ? vr.values : [];
        const records = this._parseMatrixToRecords_(values);
        const sheetObj = typeof ss.getSheetByName === 'function' ? ss.getSheetByName(sheetName) : null;
        this._guardarEnCache_(sheetName, records, sheetObj);
        loaded.push(sheetName);
      }
      return { usedBatchGet: true, loaded };
    } catch (err) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('[SheetsRepository.preloadTables] fallback a lecturas sueltas:', err && err.message ? err.message : String(err));
      }
      return { usedBatchGet: false, loaded: [] };
    }
  }

  /**
   * Obtiene la hoja de cálculo resolviendo determinísticamente según la jerarquía:
   * 1. Inyección explícita
   * 2. SpreadsheetApp.getActiveSpreadsheet() si existe
   * 3. SPREADSHEET_ID desde ScriptProperties o configuración
   */
  getSpreadsheet() {
    if (!this._spreadsheet) {
      if (typeof resolveDatabaseSpreadsheet_ === 'function') {
        this._spreadsheet = resolveDatabaseSpreadsheet_(this._options);
      } else if (typeof SpreadsheetApp !== 'undefined') {
        this._spreadsheet = SpreadsheetApp.getActiveSpreadsheet();
      } else {
        throw new Error('SpreadsheetApp no está disponible en este entorno.');
      }
    }
    return this._spreadsheet;
  }

  /**
   * Provisiona las 5 hojas requeridas si no existen, inicializando sus cabeceras oficiales.
   */
  provisionDatabase() {
    const ss = this.getSpreadsheet();
    const createdSheets = [];

    for (const sheetName in SCHEMA_DEFINITIONS) {
      let sheet = ss.getSheetByName(sheetName);
      const headers = SCHEMA_DEFINITIONS[sheetName];

      if (!sheet) {
        sheet = ss.insertSheet(sheetName);
        sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
        const headerRange = sheet.getRange(1, 1, 1, headers.length);
        if (typeof headerRange.setBackground === 'function') headerRange.setBackground('#1a365d');
        if (typeof headerRange.setFontColor === 'function') headerRange.setFontColor('#ffffff');
        if (typeof headerRange.setFontWeight === 'function') headerRange.setFontWeight('bold');
        createdSheets.push(sheetName);
      } else {
        // Verificar si la fila 1 tiene las cabeceras
        const lastCol = sheet.getLastColumn();
        if (lastCol === 0) {
          sheet.getRange(1, 1, 1, headers.length).setValues([headers]);
          sheet.setFrozenRows(1);
          const headerRange = sheet.getRange(1, 1, 1, headers.length);
          if (typeof headerRange.setBackground === 'function') headerRange.setBackground('#1a365d');
          if (typeof headerRange.setFontColor === 'function') headerRange.setFontColor('#ffffff');
          if (typeof headerRange.setFontWeight === 'function') headerRange.setFontWeight('bold');
        } else {
          // Si la hoja ya existe, comprobar si le faltan columnas del esquema oficial (idempotencia)
          const range = sheet.getRange(1, 1, 1, lastCol);
          if (range && typeof range.getValues === 'function') {
            const rawVals = range.getValues();
            const existingHeaders = (rawVals && rawVals[0] ? rawVals[0] : []).map(h => String(h).trim());
            const missingHeaders = headers.filter(h => !existingHeaders.includes(h));
            if (missingHeaders.length > 0) {
              const addRange = sheet.getRange(1, lastCol + 1, 1, missingHeaders.length);
              if (addRange && typeof addRange.setValues === 'function') {
                addRange.setValues([missingHeaders]);
              }
              if (addRange && typeof addRange.setBackground === 'function') addRange.setBackground('#1a365d');
              if (addRange && typeof addRange.setFontColor === 'function') addRange.setFontColor('#ffffff');
              if (addRange && typeof addRange.setFontWeight === 'function') addRange.setFontWeight('bold');
            }
          }
        }
      }
    }

    return {
      status: 'OK',
      createdSheets,
      allSheets: Object.keys(SCHEMA_DEFINITIONS)
    };
  }

  /**
   * Lee en bloque todos los registros de una hoja como array de objetos.
   * Utiliza una sola llamada getValues().
   * @param {string} sheetName 
   * @returns {Array<Object>}
   */
  _guardarEnCache_(sheetName, records, sheet) {
    if (!this._tableCache) return;
    const isMock = Boolean(sheet && Array.isArray(sheet.rows));
    this._tableCache.set(sheetName, {
      records: records.map(r => Object.assign({}, r)),
      sheet: isMock ? sheet : null,
      mockRowsRef: isMock ? sheet.rows : null,
      mockRowCount: isMock ? sheet.rows.length : -1
    });
  }

  _leerDeCache_(sheetName) {
    if (!this._tableCache || !this._tableCache.has(sheetName)) return null;
    const entry = this._tableCache.get(sheetName);
    if (!entry) return null;
    // En entorno de pruebas (MockSheet), invalidar si alguien modificó sheet.rows directamente (p.ej. sheet.clear())
    if (entry.sheet && (entry.sheet.rows !== entry.mockRowsRef || entry.sheet.rows.length !== entry.mockRowCount)) {
      this._tableCache.delete(sheetName);
      return null;
    }
    return entry.records.map(r => Object.assign({}, r));
  }

  /**
   * Comprueba que la fila de títulos de la hoja contenga todas las columnas
   * definidas en SCHEMA_DEFINITIONS[sheetName]. Si falta alguna, la añade al
   * final de la fila 1 sin mover las columnas existentes (T-053 C4).
   *
   * @param {Object} sheet
   * @param {string} sheetName
   * @param {Array<*>} [existingRowOpt] - Fila 1 ya leída (evita una lectura extra en readTable).
   * @returns {Array<string>} Cabecera activa completa en el orden real de la hoja.
   * @private
   */
  _asegurarCabeceraEsquema_(sheet, sheetName, existingRowOpt) {
    const expected = SCHEMA_DEFINITIONS[sheetName];
    if (!Array.isArray(expected) || expected.length === 0) {
      return Array.isArray(existingRowOpt) ? existingRowOpt.map(h => String(h || '').trim()) : [];
    }

    let rawRow = Array.isArray(existingRowOpt) ? existingRowOpt.slice() : null;
    if (!rawRow) {
      const lastRow = sheet.getLastRow();
      const lastCol = sheet.getLastColumn();
      if (lastRow === 0 || lastCol === 0) {
        sheet.getRange(1, 1, 1, expected.length).setValues([expected]);
        if (this._headerCache) this._headerCache.set(sheetName, expected.slice());
        return expected.slice();
      }
      // Si ya verificamos la cabecera de esta hoja y el número de columnas no ha cambiado,
      // evitamos una lectura extra en cada escritura (preserva presupuesto de lecturas T-007/T-045).
      const cached = this._headerCache ? this._headerCache.get(sheetName) : null;
      if (Array.isArray(cached) && cached.length === lastCol && cached.length >= expected.length) {
        return cached.slice();
      }
      // En MockSheet/Sheets recién aprovisionados donde aún no está en caché, leer fila 1 solo una vez
      if (lastCol >= expected.length && Array.isArray(sheet.rows) && Array.isArray(sheet.rows[0])) {
        rawRow = sheet.rows[0].slice();
      } else {
        rawRow = sheet.getRange(1, 1, 1, lastCol).getValues()[0] || [];
      }
    }

    // Recortar celdas vacías al final para no dejar huecos antes de las nuevas columnas
    let lastNonEmpty = rawRow.length - 1;
    while (lastNonEmpty >= 0 && String(rawRow[lastNonEmpty] === null || rawRow[lastNonEmpty] === undefined ? '' : rawRow[lastNonEmpty]).trim() === '') {
      lastNonEmpty--;
    }

    if (lastNonEmpty < 0) {
      sheet.getRange(1, 1, 1, expected.length).setValues([expected]);
      if (this._headerCache) this._headerCache.set(sheetName, expected.slice());
      return expected.slice();
    }

    const baseHeaders = rawRow.slice(0, lastNonEmpty + 1).map(h => String(h === null || h === undefined ? '' : h).trim());
    const present = new Set(baseHeaders.filter(Boolean));
    const missing = expected.filter(h => !present.has(h));

    if (missing.length > 0) {
      const startCol = baseHeaders.length + 1;
      sheet.getRange(1, startCol, 1, missing.length).setValues([missing]);
      const completed = baseHeaders.concat(missing);
      if (this._headerCache) this._headerCache.set(sheetName, completed.slice());
      return completed;
    }

    if (this._headerCache) this._headerCache.set(sheetName, baseHeaders.slice());
    return baseHeaders;
  }

  readTable(sheetName) {
    const cached = this._leerDeCache_(sheetName);
    if (cached !== null) {
      return cached;
    }

    const ss = this.getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error(`La hoja '${sheetName}' no existe. Ejecuta provisionDatabase() primero.`);
    }

    const expected = SCHEMA_DEFINITIONS[sheetName];
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) {
      if (lastRow === 1 && lastCol > 0 && Array.isArray(expected) && lastCol < expected.length) {
        this._asegurarCabeceraEsquema_(sheet, sheetName);
      }
      this._guardarEnCache_(sheetName, [], sheet);
      return []; // Solo cabecera o vacía
    }

    // 1 única llamada de lectura en bloque (incluye posibles columnas nuevas con datos escritos antes de tener título)
    const colsToRead = Array.isArray(expected) ? Math.max(lastCol, expected.length) : lastCol;
    this._registrarLecturaReal_(1);
    const matrix = sheet.getRange(1, 1, lastRow, colsToRead).getValues();
    if (Array.isArray(expected) && matrix.length > 0) {
      const finalHeaders = this._asegurarCabeceraEsquema_(sheet, sheetName, matrix[0]);
      if (finalHeaders.length > 0) {
        matrix[0] = finalHeaders;
      }
    }
    const records = this._parseMatrixToRecords_(matrix);
    this._guardarEnCache_(sheetName, records, sheet);
    return records;
  }

  /**
   * Lee una hoja en modo estrictamente solo lectura, sin crear la hoja ni
   * modificar su fila de cabeceras (usado por previsualización/exportación de configuración).
   *
   * @param {string} sheetName
   * @returns {Array<Object>}
   */
  readTableSoloLectura_(sheetName) {
    const ss = this.getSpreadsheet();
    if (!ss || typeof ss.getSheetByName !== 'function') return [];
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return [];
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) return [];
    this._registrarLecturaReal_(1);
    const matrix = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    return this._parseMatrixToRecords_(matrix);
  }

  /**
   * Sustituye por completo una hoja de configuración dentro de la importación de configuración (T-073).
   * Crea la hoja si no existe e incrementa las cachés de datos y catálogo.
   *
   * @param {string} sheetName
   * @param {Array<Object>} [records=[]]
   * @returns {number}
   */
  replaceTableConfiguracion_(sheetName, records = []) {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName(sheetName)) {
      this.provisionDatabase();
    }
    const res = this.replaceTable(sheetName, Array.isArray(records) ? records : []);
    this._incrementarVersionCatalogo();
    return res;
  }

  /**
   * Añade en bloque un conjunto de registros al final de la hoja en una sola llamada setValues().
   * @param {string} sheetName 
   * @param {Array<Object>} records 
   */
  appendRecords(sheetName, records) {
    if (!records || records.length === 0) return 0;

    const ss = this.getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error(`La hoja '${sheetName}' no existe.`);
    }

    const schemaHeaders = SCHEMA_DEFINITIONS[sheetName];
    if (!schemaHeaders) {
      throw new Error(`Esquema no definido para '${sheetName}'`);
    }

    const headers = this._asegurarCabeceraEsquema_(sheet, sheetName);

    const DATE_COLUMNS = new Set(['fecha_negocio', 'fecha_capa', 'fecha_documento', 'dia_carga', 'desde']);
    const normFn = typeof normalizarFechaNegocio === 'function' ? normalizarFechaNegocio : (global.normalizarFechaNegocio || (d => d));

    const matrix = records.map(rec => {
      return headers.map(h => {
        let val = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
        if (val instanceof Date && DATE_COLUMNS.has(h)) {
          try {
            val = normFn(val);
          } catch (e) {}
        }
        return val;
      });
    });

    const startRow = sheet.getLastRow() + 1;
    // 1 única llamada de escritura en bloque
    sheet.getRange(startRow, 1, matrix.length, headers.length).setValues(matrix);

    // Escribir columnas de fecha como texto para que Sheets no las convierta a Date
    for (let j = 0; j < headers.length; j++) {
      if (DATE_COLUMNS.has(headers[j])) {
        const colRange = sheet.getRange(startRow, j + 1, matrix.length, 1);
        if (typeof colRange.setNumberFormat === 'function') {
          colRange.setNumberFormat('@');
        }
      }
    }
    this._marcarEscritura_(sheetName);
    return matrix.length;
  }

  /**
   * Actualiza una única celda en `hoja` localizando la fila donde `columnaId === valorId` (T-055 F1).
   * Evita reescribir hojas enteras (MOVIMIENTOS, CAPAS_FIFO, DOCUMENTOS) en correcciones puntuales.
   *
   * @param {string} hoja
   * @param {string} columnaId
   * @param {string|number} valorId
   * @param {string} campo
   * @param {*} valor
   * @returns {{ ok: boolean, fila: number, columna: number }}
   */
  actualizarCampo_(hoja, columnaId, valorId, campo, valor) {
    const ss = this.getSpreadsheet();
    const sheet = ss.getSheetByName(hoja);
    if (!sheet) {
      throw new Error(`La hoja '${hoja}' no existe.`);
    }

    const headers = this._asegurarCabeceraEsquema_(sheet, hoja);
    const colIdIdx = headers.indexOf(columnaId);
    if (colIdIdx < 0) {
      throw new Error(`La columna '${columnaId}' no existe en la hoja '${hoja}'.`);
    }
    const colCampoIdx = headers.indexOf(campo);
    if (colCampoIdx < 0) {
      throw new Error(`La columna '${campo}' no existe en la hoja '${hoja}'.`);
    }

    const lastRow = sheet.getLastRow();
    if (lastRow < 2) {
      throw new Error(`No hay filas en '${hoja}' para actualizar '${columnaId}=${valorId}'.`);
    }

    const objetivo = String(valorId === null || valorId === undefined ? '' : valorId).trim();
    const idValues = sheet.getRange(2, colIdIdx + 1, lastRow - 1, 1).getValues();
    let filaHoja = -1;
    for (let i = 0; i < idValues.length; i++) {
      const actual = String(idValues[i][0] === null || idValues[i][0] === undefined ? '' : idValues[i][0]).trim();
      if (actual === objetivo) {
        filaHoja = i + 2;
        break;
      }
    }
    if (filaHoja < 0) {
      throw new Error(`No se encontró '${columnaId}=${objetivo}' en la hoja '${hoja}'.`);
    }

    const DATE_COLUMNS = new Set(['fecha_negocio', 'fecha_capa', 'fecha_documento', 'dia_carga', 'desde']);
    let valEscribir = valor !== undefined && valor !== null ? valor : '';
    if (valEscribir instanceof Date && DATE_COLUMNS.has(campo)) {
      const normFn = typeof normalizarFechaNegocio === 'function' ? normalizarFechaNegocio : (global.normalizarFechaNegocio || (d => d));
      try {
        valEscribir = normFn(valEscribir);
      } catch (e) {}
    }

    const cell = sheet.getRange(filaHoja, colCampoIdx + 1, 1, 1);
    if (DATE_COLUMNS.has(campo) && typeof cell.setNumberFormat === 'function') {
      cell.setNumberFormat('@');
    }
    cell.setValues([[valEscribir]]);
    this._marcarEscritura_(hoja);
    return { ok: true, fila: filaHoja, columna: colCampoIdx + 1 };
  }

  /**
   * Reemplaza por completo el contenido de una tabla (conservando la fila de cabecera).
   * Especialmente usado para materializar STOCK_ACTUAL y CAPAS_FIFO de forma atómica.
   * @param {string} sheetName 
   * @param {Array<Object>} records 
   */
  replaceTable(sheetName, records = []) {
    const ss = this.getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      throw new Error(`La hoja '${sheetName}' no existe.`);
    }

    const schemaHeaders = SCHEMA_DEFINITIONS[sheetName];
    const lastRow = sheet.getLastRow();
    const lastColPrev = sheet.getLastColumn() || (schemaHeaders ? schemaHeaders.length : 0);

    // Asegurar cabeceras completas (sin mover las existentes) y limpiar datos bajo la cabecera
    const headers = this._asegurarCabeceraEsquema_(sheet, sheetName);
    const clearCols = Math.max(lastColPrev, headers.length);
    if (lastRow > 1 && clearCols > 0) {
      sheet.getRange(2, 1, lastRow - 1, clearCols).clearContent();
    }

    if (!records || records.length === 0) {
      this._marcarEscritura_(sheetName);
      return 0;
    }

    const DATE_COLUMNS = new Set(['fecha_negocio', 'fecha_capa', 'fecha_documento', 'dia_carga', 'desde']);
    const normFn = typeof normalizarFechaNegocio === 'function' ? normalizarFechaNegocio : (global.normalizarFechaNegocio || (d => d));

    const matrix = records.map(rec => {
      return headers.map(h => {
        let val = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
        if (val instanceof Date && DATE_COLUMNS.has(h)) {
          try {
            val = normFn(val);
          } catch (e) {}
        }
        return val;
      });
    });

    // Escribir todas las nuevas filas en un único bloque
    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);

    // Escribir columnas de fecha como texto para que Sheets no las convierta a Date
    for (let j = 0; j < headers.length; j++) {
      if (DATE_COLUMNS.has(headers[j])) {
        const colRange = sheet.getRange(2, j + 1, matrix.length, 1);
        if (typeof colRange.setNumberFormat === 'function') {
          colRange.setNumberFormat('@');
        }
      }
    }
    this._marcarEscritura_(sheetName);
    return matrix.length;
  }

  // --- Métodos Semánticos de Dominio ---

  getDocumentos() {
    return this.readTable('DOCUMENTOS');
  }

  appendDocumento(doc) {
    return this.appendRecords('DOCUMENTOS', [doc]);
  }

  /**
   * Actualiza el estado_proceso de un documento por su ID.
   * @param {string} idDocumento 
   * @param {string} nuevoEstado 
   */
  updateDocumentoEstado(idDocumento, nuevoEstado) {
    const docs = this.getDocumentos();
    const doc = docs.find(d => String(d.id_documento || '').trim() === String(idDocumento).trim());
    if (!doc) {
      throw new Error(`Documento con ID '${idDocumento}' no encontrado.`);
    }
    doc.estado_proceso = nuevoEstado;
    return this.replaceTable('DOCUMENTOS', docs);
  }

  getPendientes() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('PENDIENTES')) return [];
    return this.readTable('PENDIENTES');
  }

  appendPendientes(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    return this.appendRecords('PENDIENTES', records);
  }

  savePendientes(records = []) {
    return this.replaceTable('PENDIENTES', records);
  }

  /**
   * Corrige filas antiguas de IMPORTACIONES desplazadas +1 columna cuando la hoja
   * tenía la cabecera anterior a T-031 (sin `lineas_cliente_excluido` antes de `estado`)
   * y se escribieron filas con el esquema nuevo antes de T-053 C4 (T-054 punto 3).
   *
   * @param {Object} fila
   * @returns {Object}
   * @private
   */
  _normalizarFilaImportacion_(fila) {
    if (!fila || typeof fila !== 'object') return fila;
    const ESTADOS_VALIDOS = new Set(['CONFIRMADA', 'EN_CURSO', 'ERROR', 'CANCELADA']);
    const estadoActual = String(fila.estado === undefined || fila.estado === null ? '' : fila.estado).trim().toUpperCase();
    const tramoActual = String(fila.ultimo_tramo === undefined || fila.ultimo_tramo === null ? '' : fila.ultimo_tramo).trim().toUpperCase();
    if (!ESTADOS_VALIDOS.has(estadoActual) && ESTADOS_VALIDOS.has(tramoActual)) {
      const normalizada = Object.assign({}, fila);
      const valClienteExcluido = fila.lineas_error;
      const valError = fila.estado;
      const valUltimoTramo = fila.lineas_cliente_excluido;
      normalizada.lineas_cliente_excluido = valClienteExcluido !== undefined && valClienteExcluido !== null ? valClienteExcluido : 0;
      normalizada.lineas_error = valError !== undefined && valError !== null ? valError : 0;
      normalizada.estado = tramoActual;
      normalizada.ultimo_tramo = valUltimoTramo !== undefined && valUltimoTramo !== null ? valUltimoTramo : '';
      return normalizada;
    }
    return fila;
  }

  /** Simula o persiste la reparación de filas IMPORTACIONES desplazadas. */
  repararFilasImportaciones_(simular = true) {
    const ss = this.getSpreadsheet();
    const sheet = ss && ss.getSheetByName('IMPORTACIONES');
    if (!sheet) return { simulacion: Boolean(simular), filas_reparadas: 0, cambios: [] };
    this._tableCache.delete('IMPORTACIONES');
    const filas = this.readTable('IMPORTACIONES');
    const cambios = [];
    const corregidas = filas.map((fila, i) => {
      const normalizada = this._normalizarFilaImportacion_(fila);
      if (normalizada !== fila) {
        cambios.push({ fila: i + 2, antes: Object.assign({}, fila), despues: Object.assign({}, normalizada) });
        return normalizada;
      }
      return fila;
    });
    if (!simular && cambios.length > 0) this.replaceTable('IMPORTACIONES', corregidas);
    return { simulacion: Boolean(simular), filas_reparadas: cambios.length, cambios };
  }

  getImportaciones() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('IMPORTACIONES')) return [];
    const filas = this.readTable('IMPORTACIONES');
    return filas.map(fila => this._normalizarFilaImportacion_(fila));
  }

  appendImportaciones(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    return this.appendRecords('IMPORTACIONES', records);
  }

  saveImportaciones(records = []) {
    return this.replaceTable('IMPORTACIONES', records);
  }

  getVersionesDocumento() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('VERSIONES_DOCUMENTO')) return [];
    return this.readTable('VERSIONES_DOCUMENTO');
  }

  appendVersionesDocumento(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    return this.appendRecords('VERSIONES_DOCUMENTO', records);
  }

  saveVersionesDocumento(records = []) {
    return this.replaceTable('VERSIONES_DOCUMENTO', records);
  }

  getMovimientos() {
    return this.readTable('MOVIMIENTOS');
  }

  appendMovimientos(movs, movimientosExistentes = null) {
    if (!movs || movs.length === 0) return 0;
    const existentes = Array.isArray(movimientosExistentes) ? movimientosExistentes : this.getMovimientos();
    let maxSecuencia = 0;
    for (const m of existentes) {
      const s = Number(m.secuencia);
      if (!isNaN(s) && s > maxSecuencia) {
        maxSecuencia = s;
      }
    }
    for (const mov of movs) {
      maxSecuencia++;
      mov.secuencia = maxSecuencia;
    }
    return this.appendRecords('MOVIMIENTOS', movs);
  }

  getCapasFifo() {
    return this.readTable('CAPAS_FIFO');
  }

  saveCapasFifo(capas) {
    return this.replaceTable('CAPAS_FIFO', capas);
  }

  getConsumosFifo() {
    return this.readTable('CONSUMOS_FIFO');
  }

  saveConsumosFifo(consumos) {
    return this.replaceTable('CONSUMOS_FIFO', consumos);
  }

  getReprocesos() {
    return this.readTable('REPROCESOS');
  }

  appendReproceso(reproceso) {
    const list = Array.isArray(reproceso) ? reproceso : [reproceso];
    return this.appendRecords('REPROCESOS', list);
  }

  getReprocesoLineas(idReproceso = null) {
    const all = this.readTable('REPROCESO_LINEAS');
    if (!idReproceso) return all;
    return all.filter(l => String(l.id_reproceso || '').trim() === String(idReproceso).trim());
  }

  appendReprocesoLineas(lineas) {
    const list = Array.isArray(lineas) ? lineas : [lineas];
    return this.appendRecords('REPROCESO_LINEAS', list);
  }

  updateReprocesoEstado(idReproceso, nuevoEstado) {
    const reprocesos = this.getReprocesos();
    const item = reprocesos.find(r => String(r.id_reproceso || '').trim() === String(idReproceso).trim());
    if (item) {
      item.estado = nuevoEstado;
      return this.replaceTable('REPROCESOS', reprocesos);
    }
    return false;
  }

  getStockActual() {
    return this.readTable('STOCK_ACTUAL');
  }

  saveStockActual(stockRecords) {
    return this.replaceTable('STOCK_ACTUAL', stockRecords);
  }

  getMaestro() {
    return this.readTable('MAESTRO');
  }

  saveMaestro(records) {
    return this.replaceTable('MAESTRO', records);
  }

  appendMaestro(records) {
    return this.appendRecords('MAESTRO', records);
  }

  /**
   * Actualiza o inserta un registro en MAESTRO garantizando idempotencia por:
   * (tenant_id, codigo_articulo, codigo_envase)
   * @param {Object} record 
   */
  upsertMaestroRecord(record) {
    if (!record || !record.codigo_articulo || !record.codigo_envase) {
      throw new Error('Registro de MAESTRO inválido: codigo_articulo y codigo_envase son obligatorios.');
    }
    const tenant = String(record.tenant_id || 'DEFAULT').trim();
    const art = String(record.codigo_articulo).trim();
    const env = String(record.codigo_envase).trim();

    const maestro = this.getMaestro();
    const existingIdx = maestro.findIndex(m => 
      String(m.codigo_articulo || '').trim() === art &&
      String(m.codigo_envase || '').trim() === env &&
      String(m.tenant_id || 'DEFAULT').trim() === tenant
    );

    const merged = {
      codigo_articulo: art,
      codigo_envase: env,
      nombre_articulo: record.nombre_articulo !== undefined ? record.nombre_articulo : (existingIdx >= 0 ? maestro[existingIdx].nombre_articulo : ''),
      descripcion_envase: record.descripcion_envase !== undefined ? record.descripcion_envase : (existingIdx >= 0 ? maestro[existingIdx].descripcion_envase : ''),
      es_predeterminado: record.es_predeterminado !== undefined ? record.es_predeterminado : (existingIdx >= 0 ? maestro[existingIdx].es_predeterminado : false),
      grupo_comercial: record.grupo_comercial !== undefined ? record.grupo_comercial : (existingIdx >= 0 ? maestro[existingIdx].grupo_comercial : ''),
      activo: record.activo !== undefined ? record.activo : (existingIdx >= 0 ? maestro[existingIdx].activo : true),
      tenant_id: tenant,
      fecha_alta: (existingIdx >= 0 && maestro[existingIdx].fecha_alta) ? maestro[existingIdx].fecha_alta : (record.fecha_alta || new Date().toISOString())
    };

    if (existingIdx >= 0) {
      maestro[existingIdx] = merged;
      this.saveMaestro(maestro);
    } else {
      maestro.push(merged);
      this.saveMaestro(maestro);
    }
    return merged;
  }

  /**
   * Establece un envase como predeterminado para un artículo, desmarcando otros predeterminados
   * sin eliminar asociaciones existentes ni desactivarlas.
   * @param {string} codigoArticulo 
   * @param {string} codigoEnvase 
   * @param {string} [tenantId='DEFAULT'] 
   */
  setEnvasePredeterminado(codigoArticulo, codigoEnvase, tenantId = 'DEFAULT') {
    const art = String(codigoArticulo || '').trim();
    const env = String(codigoEnvase || '').trim();
    const tenant = String(tenantId || 'DEFAULT').trim();

    if (!art || !env) {
      throw new Error(`setEnvasePredeterminado requiere codigoArticulo y codigoEnvase.`);
    }

    const maestro = this.getMaestro();
    let targetFound = false;

    maestro.forEach(m => {
      const mArt = String(m.codigo_articulo || '').trim();
      const mEnv = String(m.codigo_envase || '').trim();
      const mTenant = String(m.tenant_id || 'DEFAULT').trim();

      if (mArt === art && mTenant === tenant) {
        if (mEnv === env) {
          m.es_predeterminado = true;
          m.activo = true;
          targetFound = true;
        } else {
          m.es_predeterminado = false;
        }
      }
    });

    if (!targetFound) {
      maestro.push({
        codigo_articulo: art,
        codigo_envase: env,
        nombre_articulo: '',
        descripcion_envase: '',
        es_predeterminado: true,
        grupo_comercial: '',
        activo: true,
        tenant_id: tenant,
        fecha_alta: new Date().toISOString()
      });
    }

    this.saveMaestro(maestro);
    return true;
  }

  /**
   * Obtiene todas las asociaciones activas de un artículo para un tenant.
   * @param {string} codigoArticulo 
   * @param {string} [tenantId='DEFAULT'] 
   */
  getAsociacionesArticulo(codigoArticulo, tenantId = 'DEFAULT') {
    const art = String(codigoArticulo || '').trim();
    const tenant = String(tenantId || 'DEFAULT').trim();
    const maestro = this.getMaestro();
    return maestro.filter(m => 
      String(m.codigo_articulo || '').trim() === art &&
      String(m.tenant_id || 'DEFAULT').trim() === tenant &&
      (m.activo === true || String(m.activo).toLowerCase() === 'true' || m.activo === 1)
    );
  }

  getGruposEnvase() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('GRUPOS_ENVASE')) {
      return [];
    }
    return this.readTable('GRUPOS_ENVASE');
  }

  saveGruposEnvase(records) {
    return this.replaceTable('GRUPOS_ENVASE', records);
  }

  // --- MÉTODOS OPERATIVOS FASE 5: CATÁLOGOS COMERCIALES CONFIGURABLES ---

  getMaestroArticulos() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('MAESTRO_ARTICULOS')) return [];
    return this.readTable('MAESTRO_ARTICULOS');
  }

  saveMaestroArticulos(records) {
    return this.replaceTable('MAESTRO_ARTICULOS', records);
  }

  upsertMaestroArticulo(articulo) {
    if (!articulo || (!articulo.id && !articulo.nombre)) {
      throw new Error('upsertMaestroArticulo: Se requiere id o nombre.');
    }
    const id = String(articulo.id || articulo.codigo || articulo.nombre).trim();
    const nombre = String(articulo.nombre || articulo.id).trim();
    const activo = articulo.activo !== false;

    const list = this.getMaestroArticulos();
    const idx = list.findIndex(a => String(a.id || '').trim().toUpperCase() === id.toUpperCase());
    const record = { id, nombre, activo };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveMaestroArticulos(list);
    return record;
  }

  getMaestroEnvases() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('MAESTRO_ENVASES')) return [];
    return this.readTable('MAESTRO_ENVASES');
  }

  saveMaestroEnvases(records) {
    return this.replaceTable('MAESTRO_ENVASES', records);
  }

  upsertMaestroEnvase(envase) {
    if (!envase || (!envase.id && !envase.nombre)) {
      throw new Error('upsertMaestroEnvase: Se requiere id o nombre.');
    }
    const id = String(envase.id || envase.codigo || envase.nombre).trim();
    const nombre = String(envase.nombre || envase.id).trim();
    const taraKg = envase.tara_kg !== undefined ? Number(envase.tara_kg) : 0;
    const pesoUnitarioKg = envase.peso_unitario_kg !== undefined ? Number(envase.peso_unitario_kg) : 0;
    const activo = envase.activo !== false;

    const list = this.getMaestroEnvases();
    const idx = list.findIndex(e => String(e.id || '').trim().toUpperCase() === id.toUpperCase());
    const record = { id, nombre, tara_kg: taraKg, peso_unitario_kg: pesoUnitarioKg, activo };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveMaestroEnvases(list);
    return record;
  }

  getGruposComerciales() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('GRUPOS_COMERCIALES')) return [];
    return this.readTable('GRUPOS_COMERCIALES');
  }

  saveGruposComerciales(records) {
    return this.replaceTable('GRUPOS_COMERCIALES', records);
  }

  upsertGrupoComercial(grupo) {
    if (!grupo || (!grupo.id && !grupo.nombre)) {
      throw new Error('upsertGrupoComercial: Se requiere id o nombre.');
    }
    const id = String(grupo.id || grupo.nombre).trim().toUpperCase();
    const nombre = String(grupo.nombre || grupo.id).trim();
    const ordenVisual = grupo.orden_visual !== undefined ? Number(grupo.orden_visual) : 50;
    const activo = grupo.activo !== false;
    const tipo = String(grupo.tipo || 'COMERCIAL').trim();

    const list = this.getGruposComerciales();
    const idx = list.findIndex(g => String(g.id || '').trim().toUpperCase() === id);
    const record = { id, nombre, orden_visual: ordenVisual, activo, tipo };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveGruposComerciales(list);
    return record;
  }

  getMatrizArticuloEnvase() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('MATRIZ_ARTICULO_ENVASE')) return [];
    return this.readTable('MATRIZ_ARTICULO_ENVASE');
  }

  saveMatrizArticuloEnvase(records) {
    return this.replaceTable('MATRIZ_ARTICULO_ENVASE', records);
  }

  upsertMatrizArticuloEnvase(asoc) {
    if (!asoc || !asoc.articulo) {
      throw new Error('upsertMatrizArticuloEnvase: Se requiere articulo.');
    }
    const art = String(asoc.articulo).trim();
    const env = String(asoc.envase || '').trim();
    const id = asoc.id || `${art}|${env}`;
    const grp = String(asoc.grupo_comercial || '').trim();
    const subgrp = asoc.subgrupo !== undefined && asoc.subgrupo !== null ? String(asoc.subgrupo).trim() : '';
    const prioridad = asoc.prioridad !== undefined ? Number(asoc.prioridad) : 20;
    const activo = asoc.activo !== false;
    const observaciones = String(asoc.observaciones || '').trim();

    const list = this.getMatrizArticuloEnvase();
    const idx = list.findIndex(m => 
      String(m.articulo || '').trim().toUpperCase() === art.toUpperCase() &&
      String(m.envase || '').trim().toUpperCase() === env.toUpperCase()
    );

    const record = {
      id,
      articulo: art,
      envase: env,
      grupo_comercial: grp,
      subgrupo: subgrp,
      prioridad,
      activo,
      observaciones
    };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveMatrizArticuloEnvase(list);
    return record;
  }

  // --- MÉTODOS OPERATIVOS T-005: CATÁLOGO Y CLASIFICACIÓN (D-029) ---

  _incrementarVersionCatalogo() {
    this._catalogoVersion = (this._catalogoVersion || 0) + 1;
  }

  _normalizarClaveCatalogo(texto) {
    if (texto === null || texto === undefined) return '';
    return String(texto)
      .trim()
      .replace(/\s+/g, ' ')
      .toUpperCase();
  }

  getAtributos() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('ATRIBUTOS')) return [];
    return this.readTable('ATRIBUTOS');
  }

  saveAtributos(records) {
    const res = this.replaceTable('ATRIBUTOS', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  appendAtributos(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    const res = this.appendRecords('ATRIBUTOS', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  upsertAtributo(attr) {
    if (!attr || !attr.nombre) {
      throw new Error('upsertAtributo: Se requiere nombre.');
    }
    const nombre = String(attr.nombre).trim().toUpperCase();
    const descripcion = String(attr.descripcion || '').trim();
    const activo = attr.activo !== false && String(attr.activo).toUpperCase() !== 'FALSE' && String(attr.activo).toUpperCase() !== 'NO';

    const list = this.getAtributos();
    const idx = list.findIndex(a => String(a.nombre || '').trim().toUpperCase() === nombre);
    const record = { nombre, descripcion, activo };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveAtributos(list);
    return record;
  }

  getReglasClasificacion() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('REGLAS_CLASIFICACION')) return [];
    return this.readTable('REGLAS_CLASIFICACION');
  }

  saveReglasClasificacion(records) {
    const res = this.replaceTable('REGLAS_CLASIFICACION', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  appendReglasClasificacion(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    const res = this.appendRecords('REGLAS_CLASIFICACION', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  upsertReglaClasificacion(regla) {
    if (!regla || !regla.atributo || regla.valor === undefined || regla.valor === null || String(regla.valor).trim() === '') {
      throw new Error('upsertReglaClasificacion: Se requieren atributo y valor.');
    }
    const genIdFn = typeof nuevoId === 'function' ? nuevoId : (global.nuevoId || (p => `${p}-AUTO`));
    const id = regla.id && String(regla.id).trim() !== '' ? String(regla.id).trim() : genIdFn('REG');
    const atributo = String(regla.atributo).trim().toUpperCase();
    const valor = String(regla.valor).trim().toUpperCase();
    const rawPrio = regla.prioridad !== undefined ? regla.prioridad : regla.orden;
    const prioridad = rawPrio !== undefined && rawPrio !== null && String(rawPrio).trim() !== ''
      ? Number(rawPrio)
      : 50;
    const articuloContiene = String(
      regla.articulo_contiene !== undefined ? regla.articulo_contiene : (regla.patron_articulo || '')
    ).trim();
    const articuloExcluye = String(regla.articulo_excluye || '').trim();
    const envaseContiene = String(
      regla.envase_contiene !== undefined ? regla.envase_contiene : (regla.patron_envase || '')
    ).trim();
    const envaseExcluye = String(regla.envase_excluye || '').trim();
    const rawActivo = regla.activo !== undefined ? regla.activo : regla.activa;
    const activo = rawActivo !== false && String(rawActivo).toUpperCase() !== 'FALSE' && String(rawActivo).toUpperCase() !== 'NO';
    const observaciones = String(
      regla.observaciones !== undefined ? regla.observaciones : (regla.descripcion || '')
    ).trim();

    const list = this.getReglasClasificacion();
    const idx = list.findIndex(r => String(r.id || '').trim().toUpperCase() === id.toUpperCase());

    const record = {
      id,
      atributo,
      valor,
      prioridad,
      articulo_contiene: articuloContiene,
      articulo_excluye: articuloExcluye,
      envase_contiene: envaseContiene,
      envase_excluye: envaseExcluye,
      activo,
      observaciones
    };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveReglasClasificacion(list);
    return record;
  }

  getCatalogo() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CATALOGO')) return [];
    return this.readTable('CATALOGO');
  }

  saveCatalogo(records) {
    const res = this.replaceTable('CATALOGO', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  appendCatalogo(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    const res = this.appendRecords('CATALOGO', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  upsertExcepcionCatalogo(excepcion) {
    if (!excepcion) {
      throw new Error('upsertExcepcionCatalogo: Se requiere un objeto de excepción.');
    }
    const art = String(excepcion.articulo !== undefined ? excepcion.articulo : (excepcion.codigo_articulo || '')).trim();
    const env = String(excepcion.envase !== undefined ? excepcion.envase : (excepcion.codigo_envase || '')).trim();
    const atributo = String(excepcion.atributo || '').trim().toUpperCase();
    const valor = String(excepcion.valor || '').trim().toUpperCase();

    if (!art || !env || !atributo || !valor) {
      throw new Error('upsertExcepcionCatalogo: articulo, envase, atributo y valor son obligatorios.');
    }

    const rawActivo = excepcion.activo !== undefined ? excepcion.activo : excepcion.activa;
    const activo = rawActivo !== false && String(rawActivo).toUpperCase() !== 'FALSE' && String(rawActivo).toUpperCase() !== 'NO';
    const observaciones = String(excepcion.observaciones || '').trim();

    const artKey = this._normalizarClaveCatalogo(art);
    const envKey = this._normalizarClaveCatalogo(env);
    const attrKey = this._normalizarClaveCatalogo(atributo);

    const list = this.getCatalogo();
    const idx = list.findIndex(c =>
      this._normalizarClaveCatalogo(c.articulo) === artKey &&
      this._normalizarClaveCatalogo(c.envase) === envKey &&
      this._normalizarClaveCatalogo(c.atributo) === attrKey
    );

    const record = {
      articulo: this._normalizarClaveCatalogo(art),
      envase: this._normalizarClaveCatalogo(env),
      atributo,
      valor,
      activo,
      observaciones
    };

    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveCatalogo(list);
    return record;
  }

  getAgrupaciones() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('AGRUPACIONES')) return [];
    return this.readTable('AGRUPACIONES');
  }

  saveAgrupaciones(records) {
    const res = this.replaceTable('AGRUPACIONES', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  appendAgrupaciones(records = []) {
    if (!Array.isArray(records) || records.length === 0) return 0;
    const res = this.appendRecords('AGRUPACIONES', records);
    this._incrementarVersionCatalogo();
    return res;
  }

  upsertAgrupacion(agrup) {
    if (!agrup || !agrup.agrupacion || agrup.orden === undefined || agrup.orden === null) {
      throw new Error('upsertAgrupacion: Se requieren agrupacion y orden.');
    }
    const agrupacion = String(agrup.agrupacion).trim().toUpperCase();
    const orden = Number(agrup.orden);
    const grupo = String(agrup.grupo || '').trim();
    const subgrupo = agrup.subgrupo !== undefined && agrup.subgrupo !== null ? String(agrup.subgrupo).trim() : '';
    const filtro = agrup.filtro !== undefined && agrup.filtro !== null ? String(agrup.filtro).trim() : '';
    const rawActivo = agrup.activo !== undefined ? agrup.activo : agrup.activa;
    const activo = rawActivo !== false && String(rawActivo).toUpperCase() !== 'FALSE' && String(rawActivo).toUpperCase() !== 'NO';

    const list = this.getAgrupaciones();
    const idx = list.findIndex(a =>
      String(a.agrupacion || '').trim().toUpperCase() === agrupacion &&
      Number(a.orden) === orden
    );

    const record = {
      agrupacion,
      orden,
      grupo,
      subgrupo,
      filtro,
      activo,
      color: agrup.color !== undefined && agrup.color !== null ? String(agrup.color).trim() : '',
      dias_aviso: agrup.dias_aviso !== undefined && agrup.dias_aviso !== null && agrup.dias_aviso !== '' ? Number(agrup.dias_aviso) : '',
      stock_bajo: agrup.stock_bajo !== undefined && agrup.stock_bajo !== null && agrup.stock_bajo !== '' ? Number(agrup.stock_bajo) : ''
    };
    if (idx >= 0) {
      list[idx] = record;
    } else {
      list.push(record);
    }
    this.saveAgrupaciones(list);
    return record;
  }

  /**
   * Obtiene el registro operativo de trazabilidad simple.
   * @returns {Array<Object>}
   */
  getLogOperaciones() {
    return this.readTable('LOG_OPERACIONES');
  }

  /**
   * Añade registros al log de operaciones.
   * @param {Array<Object>} logs 
   * @returns {number}
   */
  appendLogOperaciones(logs = []) {
    if (!Array.isArray(logs) || logs.length === 0) return 0;
    return this.appendRecords('LOG_OPERACIONES', logs);
  }

  /**
   * Añade un único registro al log de operaciones.
   * @param {Object} log 
   * @returns {Object}
   */
  appendLogOperacion(log) {
    if (!log) return null;
    const record = {
      id_log: log.id_log || `LOG-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
      fecha_hora: log.fecha_hora || new Date().toISOString(),
      usuario: log.usuario || 'SISTEMA',
      operacion: log.operacion || '',
      codigo_articulo: log.codigo_articulo || '',
      nombre_articulo: log.nombre_articulo || '',
      codigo_envase: log.codigo_envase || '',
      descripcion_envase: log.descripcion_envase || '',
      cantidad_cajas: log.cantidad_cajas != null ? Number(log.cantidad_cajas) : (log.cajas != null ? Number(log.cajas) : 0),
      origen: log.origen || '',
      destino: log.destino || '',
      motivo: log.motivo || '',
      referencia: log.referencia || '',
      estado: log.estado || 'CORRECTA',
      observaciones: log.observaciones || ''
    };
    this.appendLogOperaciones([record]);
    return record;
  }

  /**
   * Lee la tabla de cuadres de la noche (T-040).
   * Si la hoja aún no existe (bases anteriores a T-040), devuelve [].
   *
   * @returns {Array<Object>}
   */
  getCuadres() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CUADRES')) return [];
    return this.readTable('CUADRES');
  }

  /**
   * Añade una fila a CUADRES (T-040). La hoja es de solo añadir.
   *
   * @param {Object} registro
   * @returns {number}
   */
  appendCuadre(registro) {
    const lista = Array.isArray(registro) ? registro : [registro];
    if (lista.length === 0) return 0;
    return this.appendRecords('CUADRES', lista);
  }

  /**
   * Lee las líneas del cuadre de la noche (T-046).
   * Si la hoja aún no existe (bases anteriores a T-046), devuelve [].
   *
   * @returns {Array<Object>}
   */
  getCuadreLineas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CUADRE_LINEAS')) return [];
    return this.readTable('CUADRE_LINEAS');
  }

  /**
   * Añade filas a CUADRE_LINEAS (T-046). Crea la hoja si no existe.
   *
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendCuadreLineas(registros) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CUADRE_LINEAS')) {
      this.provisionDatabase();
    }
    return this.appendRecords('CUADRE_LINEAS', lista);
  }

  /**
   * Reemplaza la tabla CUADRE_LINEAS (actualización de estado de revisión, T-046).
   *
   * @param {Array<Object>} registros
   * @returns {number}
   */
  saveCuadreLineas(registros = []) {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CUADRE_LINEAS')) {
      this.provisionDatabase();
    }
    return this.replaceTable('CUADRE_LINEAS', registros);
  }

  /**
   * Lee las marcas manuales del cierre del día (T-043).
   * Si la hoja aún no existe (bases anteriores a T-043), devuelve [].
   *
   * @returns {Array<Object>}
   */
  getCierreDia() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CIERRE_DIA')) return [];
    return this.readTable('CIERRE_DIA');
  }

  /**
   * Añade una marca manual a CIERRE_DIA (T-043). La hoja es de solo añadir.
   *
   * @param {Object} registro
   * @returns {number}
   */
  appendCierreDia(registro) {
    const lista = Array.isArray(registro) ? registro : [registro];
    if (lista.length === 0) return 0;
    return this.appendRecords('CIERRE_DIA', lista);
  }

  /**
   * Lee las líneas configurables del parte móvil (T-047).
   * Si la hoja aún no existe (bases anteriores a T-047), devuelve [].
   *
   * @returns {Array<Object>}
   */
  getParteLineas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('PARTE_LINEAS')) return [];
    return this.readTable('PARTE_LINEAS');
  }

  /**
   * Reemplaza la tabla PARTE_LINEAS (T-047). Crea la hoja si no existe.
   *
   * @param {Array<Object>} registros
   * @returns {number}
   */
  saveParteLineas(registros = []) {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('PARTE_LINEAS')) {
      this.provisionDatabase();
    }
    return this.replaceTable('PARTE_LINEAS', registros);
  }

  /**
   * Lee la tabla RECETAS (T-055). Si la hoja no existe, devuelve [].
   *
   * @returns {Array<Object>}
   */
  getRecetas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('RECETAS')) return [];
    return this.readTable('RECETAS');
  }

  /**
   * Añade filas a RECETAS (T-055). Crea la hoja si no existe.
   *
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendRecetas(registros = []) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('RECETAS')) {
      this.provisionDatabase();
    }
    return this.appendRecords('RECETAS', lista);
  }

  /**
   * Reemplaza la tabla RECETAS (T-055). Crea la hoja si no existe.
   *
   * @param {Array<Object>} registros
   * @returns {number}
   */
  saveRecetas(registros = []) {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('RECETAS')) {
      this.provisionDatabase();
    }
    return this.replaceTable('RECETAS', registros);
  }

  /**
   * Lee la tabla CONFECCIONES_PENDIENTES (T-055). Si la hoja no existe, devuelve [].
   *
   * @returns {Array<Object>}
   */
  getConfeccionesPendientes() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CONFECCIONES_PENDIENTES')) return [];
    return this.readTable('CONFECCIONES_PENDIENTES');
  }

  /**
   * Añade filas a CONFECCIONES_PENDIENTES (T-055). Crea la hoja si no existe.
   *
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendConfeccionesPendientes(registros = []) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CONFECCIONES_PENDIENTES')) {
      this.provisionDatabase();
    }
    return this.appendRecords('CONFECCIONES_PENDIENTES', lista);
  }

  /**
   * Reemplaza la tabla CONFECCIONES_PENDIENTES (T-055). Crea la hoja si no existe.
   *
   * @param {Array<Object>} registros
   * @returns {number}
   */
  saveConfeccionesPendientes(registros = []) {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('CONFECCIONES_PENDIENTES')) {
      this.provisionDatabase();
    }
    return this.replaceTable('CONFECCIONES_PENDIENTES', registros);
  }

  /**
   * Lee la tabla de usuarios de acceso (T-020, D-032).
   * Si la hoja aún no existe (bases anteriores a T-020), devuelve [].
   *
   * @returns {Array<Object>}
   */
  getUsuarios() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('USUARIOS')) return [];
    return this.readTable('USUARIOS');
  }

  /**
   * Reemplaza en bloque el contenido de la tabla de usuarios.
   * Solo la usa la capa de seguridad; nunca se escribe token ni PIN en claro.
   *
   * @param {Array<Object>} usuarios
   * @returns {number}
   */
  saveUsuarios(usuarios = []) {
    return this.replaceTable('USUARIOS', usuarios);
  }

  /**
   * Lee la tabla de dispositivos recordados (T-087).
   * Si la hoja aún no existe, devuelve [].
   *
   * @returns {Array<Object>}
   */
  getDispositivos() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('DISPOSITIVOS')) return [];
    return this.readTable('DISPOSITIVOS');
  }

  /**
   * Reemplaza en bloque la tabla DISPOSITIVOS (T-087). Crea la hoja si no existe.
   *
   * @param {Array<Object>} dispositivos
   * @returns {number}
   */
  saveDispositivos(dispositivos = []) {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('DISPOSITIVOS')) {
      this.provisionDatabase();
    }
    return this.replaceTable('DISPOSITIVOS', dispositivos);
  }

  /**
   * Lee la tabla de agricultores del muelle (T-089). Si no existe, devuelve [].
   * @returns {Array<Object>}
   */
  getAgricultores() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('AGRICULTORES')) return [];
    return this.readTable('AGRICULTORES');
  }

  /**
   * Lee HOJAS_LECTURAS (T-089). Si no existe, devuelve [].
   * @returns {Array<Object>}
   */
  getHojasLecturas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('HOJAS_LECTURAS')) return [];
    return this.readTable('HOJAS_LECTURAS');
  }

  /**
   * Añade filas a HOJAS_LECTURAS (T-089, solo añadir).
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendHojasLecturas(registros = []) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    return this.appendRecords('HOJAS_LECTURAS', lista);
  }

  /**
   * Normaliza una fecha leída de HOJAS_MUELLE / HOJAS_LINEAS a yyyy-MM-dd en Europe/Madrid (T-089 R1 P8).
   */
  _normFechaHojaIso_(val) {
    if (val === undefined || val === null || val === '') return '';
    if (val instanceof Date) {
      if (isNaN(val.getTime())) return '';
      const fn = typeof hoyMadrid === 'function' ? hoyMadrid : (typeof global !== 'undefined' && global.hoyMadrid);
      if (fn) {
        try { return fn(val); } catch (e) {}
      }
      if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
        return Utilities.formatDate(val, 'Europe/Madrid', 'yyyy-MM-dd');
      }
      return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit', day: '2-digit' }).format(val);
    }
    const s = String(val).trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
    const mEs = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (mEs) return `${mEs[3]}-${String(Number(mEs[2])).padStart(2, '0')}-${String(Number(mEs[1])).padStart(2, '0')}`;
    return s;
  }

  /**
   * Normaliza `fecha_entrada` leída de HOJAS_LINEAS a DD/MM en Europe/Madrid (T-089 R1 P8).
   */
  _normFechaHojaDdMm_(val) {
    if (val === undefined || val === null || val === '') return '';
    if (val instanceof Date) {
      if (isNaN(val.getTime())) return '';
      const iso = this._normFechaHojaIso_(val);
      const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      return m ? `${m[3]}/${m[2]}` : '';
    }
    const s = String(val).trim();
    const mDm = s.match(/^(\d{1,2})\/(\d{1,2})(?:\/\d{2,4})?$/);
    if (mDm) return `${String(Number(mDm[1])).padStart(2, '0')}/${String(Number(mDm[2])).padStart(2, '0')}`;
    const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (mIso) return `${mIso[3]}/${mIso[2]}`;
    return s;
  }

  /**
   * Añade filas en bloque aplicando formato '@' ANTES de setValues solo en las columnas
   * indicadas (para HOJAS_MUELLE y HOJAS_LINEAS, sin tocar el trato global de 'fecha' en otras hojas; T-089 R1 P8).
   */
  _appendHojasConTexto_(sheetName, records, columnasTexto) {
    if (!records || records.length === 0) return 0;
    const ss = this.getSpreadsheet();
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) throw new Error(`La hoja '${sheetName}' no existe.`);
    const headers = this._asegurarCabeceraEsquema_(sheet, sheetName);
    const setTexto = new Set(columnasTexto || []);

    const matrix = records.map(rec => headers.map(h => {
      const v = rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
      return setTexto.has(h) ? String(v) : v;
    }));

    const startRow = sheet.getLastRow() + 1;
    // CRÍTICO: formato '@' ANTES de setValues para que Google Sheets no convierta '2026-12-25' ni '16/12' en Date
    for (let j = 0; j < headers.length; j++) {
      if (setTexto.has(headers[j])) {
        const colRange = sheet.getRange(startRow, j + 1, matrix.length, 1);
        if (typeof colRange.setNumberFormat === 'function') {
          colRange.setNumberFormat('@');
        }
      }
    }
    sheet.getRange(startRow, 1, matrix.length, headers.length).setValues(matrix);
    this._marcarEscritura_(sheetName);
    return matrix.length;
  }

  /**
   * Lee HOJAS_MUELLE (T-089, R1 P8: normaliza fecha Date -> yyyy-MM-dd y agricultor/numero_hoja a texto).
   * @returns {Array<Object>}
   */
  getHojasMuelle() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('HOJAS_MUELLE')) return [];
    const filas = this.readTable('HOJAS_MUELLE');
    return filas.map(f => Object.assign({}, f, {
      fecha: this._normFechaHojaIso_(f.fecha),
      agricultor: f.agricultor === undefined || f.agricultor === null ? '' : String(f.agricultor).trim(),
      numero_hoja: f.numero_hoja === undefined || f.numero_hoja === null ? '' : String(f.numero_hoja).trim()
    }));
  }

  /**
   * Añade filas a HOJAS_MUELLE (T-089, solo añadir; formato '@' en fecha ANTES de setValues).
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendHojasMuelle(registros = []) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    return this._appendHojasConTexto_('HOJAS_MUELLE', lista, ['fecha']);
  }

  /**
   * Lee HOJAS_LINEAS (T-089, R1 P8: normaliza fecha -> yyyy-MM-dd, fecha_entrada -> DD/MM y agricultor a texto).
   * @returns {Array<Object>}
   */
  getHojasLineas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('HOJAS_LINEAS')) return [];
    const filas = this.readTable('HOJAS_LINEAS');
    return filas.map(f => Object.assign({}, f, {
      fecha: this._normFechaHojaIso_(f.fecha),
      fecha_entrada: this._normFechaHojaDdMm_(f.fecha_entrada),
      agricultor: f.agricultor === undefined || f.agricultor === null ? '' : String(f.agricultor).trim()
    }));
  }

  /**
   * Añade filas a HOJAS_LINEAS (T-089, solo añadir; formato '@' en fecha y fecha_entrada ANTES de setValues).
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendHojasLineas(registros = []) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    return this._appendHojasConTexto_('HOJAS_LINEAS', lista, ['fecha', 'fecha_entrada']);
  }

  /**
   * Lee el historial de autoauditorías (T-068). Si la hoja aún no existe, devuelve [].
   *
   * @returns {Array<Object>}
   */
  getAuditoria() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('AUDITORIA')) return [];
    return this.readTable('AUDITORIA');
  }

  /**
   * Añade una o más filas a la hoja AUDITORIA (T-068). Solo añade filas.
   *
   * @param {Array<Object>|Object} registros
   * @returns {number}
   */
  appendAuditoria(registros = []) {
    const lista = Array.isArray(registros) ? registros : [registros];
    if (lista.length === 0) return 0;
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('AUDITORIA')) {
      this.provisionDatabase();
    }
    return this.appendRecords('AUDITORIA', lista);
  }

  /**
   * Reemplaza una tabla aplicando formato '@' ANTES de setValues en las columnas indicadas,
   * evitando que Google Sheets convierta fechas yyyy-MM-dd o códigos numéricos (T-095 H.3).
   */
  _replaceTablaConTexto_(sheetName, records = [], columnasTexto = []) {
    const ss = this.getSpreadsheet();
    let sheet = ss.getSheetByName(sheetName);
    if (!sheet) {
      this.provisionDatabase();
      sheet = ss.getSheetByName(sheetName);
    }
    if (!sheet) throw new Error(`La hoja '${sheetName}' no existe.`);
    const headers = this._asegurarCabeceraEsquema_(sheet, sheetName);
    const setTexto = new Set(columnasTexto || []);

    const lastRow = sheet.getLastRow();
    const lastCol = Math.max(sheet.getLastColumn(), headers.length);
    if (lastRow > 1) {
      sheet.getRange(2, 1, lastRow - 1, lastCol).clearContent();
    }

    const lista = Array.isArray(records) ? records : [];
    if (lista.length === 0) {
      this._marcarEscritura_(sheetName);
      return 0;
    }

    const matrix = lista.map(rec => headers.map(h => {
      const v = rec && rec[h] !== undefined && rec[h] !== null ? rec[h] : '';
      return setTexto.has(h) ? String(v) : v;
    }));

    // CRÍTICO: aplicar formato '@' ANTES de setValues para que Sheets no convierta fechas en Date.
    for (let j = 0; j < headers.length; j++) {
      if (setTexto.has(headers[j])) {
        const colRange = sheet.getRange(2, j + 1, matrix.length, 1);
        if (typeof colRange.setNumberFormat === 'function') {
          colRange.setNumberFormat('@');
        }
      }
    }
    sheet.getRange(2, 1, matrix.length, headers.length).setValues(matrix);
    this._marcarEscritura_(sheetName);
    return matrix.length;
  }

  /**
   * Lee RECUENTOS (T-095). Normaliza fecha, corte y corte_anterior a yyyy-MM-dd.
   * @returns {Array<Object>}
   */
  getRecuentos() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('RECUENTOS')) return [];
    const filas = this.readTable('RECUENTOS');
    return filas.map(f => Object.assign({}, f, {
      id_recuento: f.id_recuento === undefined || f.id_recuento === null ? '' : String(f.id_recuento).trim(),
      tipo: f.tipo === undefined || f.tipo === null ? '' : String(f.tipo).trim().toUpperCase(),
      estado: f.estado === undefined || f.estado === null ? '' : String(f.estado).trim().toUpperCase(),
      fecha: this._normFechaHojaIso_(f.fecha),
      corte: this._normFechaHojaIso_(f.corte),
      corte_anterior: this._normFechaHojaIso_(f.corte_anterior),
      cerrados: f.cerrados === undefined || f.cerrados === null ? '' : String(f.cerrados)
    }));
  }

  /**
   * Reemplaza RECUENTOS guardando fecha, corte y corte_anterior como texto '@' (T-095 H.3).
   * @param {Array<Object>} registros
   * @returns {number}
   */
  saveRecuentos(registros = []) {
    return this._replaceTablaConTexto_('RECUENTOS', registros, ['fecha', 'corte', 'corte_anterior']);
  }

  /**
   * Lee RECUENTO_LINEAS (T-095). Normaliza fecha_entrada a yyyy-MM-dd y agricultor a texto.
   * Preserva vacío ('') en cajas_contadas (sin contar) distinto de 0 (No queda).
   * @returns {Array<Object>}
   */
  getRecuentoLineas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('RECUENTO_LINEAS')) return [];
    const filas = this.readTable('RECUENTO_LINEAS');
    return filas.map(f => {
      let cont = f.cajas_contadas;
      if (cont === undefined || cont === null) cont = '';
      else if (typeof cont === 'string') cont = cont.trim();
      return Object.assign({}, f, {
        id_linea: f.id_linea === undefined || f.id_linea === null ? '' : String(f.id_linea).trim(),
        id_recuento: f.id_recuento === undefined || f.id_recuento === null ? '' : String(f.id_recuento).trim(),
        variedad: f.variedad === undefined || f.variedad === null ? '' : String(f.variedad).trim(),
        articulo: f.articulo === undefined || f.articulo === null ? '' : String(f.articulo).trim(),
        envase: f.envase === undefined || f.envase === null ? '' : String(f.envase).trim(),
        agricultor: f.agricultor === undefined || f.agricultor === null ? '' : String(f.agricultor).trim(),
        fecha_entrada: this._normFechaHojaIso_(f.fecha_entrada),
        cajas_contadas: cont,
        solo_total: f.solo_total === undefined || f.solo_total === null ? '' : String(f.solo_total).trim().toUpperCase()
      });
    });
  }

  /**
   * Reemplaza RECUENTO_LINEAS guardando fecha_entrada, agricultor y cajas_contadas como texto '@' (T-095 H.3).
   * @param {Array<Object>} registros
   * @returns {number}
   */
  saveRecuentoLineas(registros = []) {
    return this._replaceTablaConTexto_('RECUENTO_LINEAS', registros, ['fecha_entrada', 'agricultor', 'cajas_contadas']);
  }

  /**
   * Lee HOJAS_CASILLAS si existe en la hoja (opcional, para sugerencias en T-095 B.4).
   * @returns {Array<Object>}
   */
  getHojasCasillas() {
    const ss = this.getSpreadsheet();
    if (!ss.getSheetByName('HOJAS_CASILLAS')) return [];
    return this.readTable('HOJAS_CASILLAS');
  }
}

SheetsRepository._lecturasGlobales = 0;
SheetsRepository._datosVersionMemoria = new Map();
SheetsRepository._sesionesVersionMemoria = new Map();

// Exportación compatible
if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SCHEMA_DEFINITIONS,
    SheetsRepository
  };
}
