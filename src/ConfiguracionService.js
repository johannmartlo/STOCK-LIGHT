/**
 * STOCK-LIGHT — ConfiguracionService.js (T-073)
 *
 * Exportación, previsualización e importación de la configuración de una
 * instalación (DEV -> PROD o nueva empresa).
 *
 * Regla de oro:
 * - Solo hojas y propiedades de configuración de negocio.
 * - Nunca movimientos, capas, consumos, stock, documentos, importaciones,
 *   pendientes, cuadres, cierres, reprocesos, logs, USUARIOS, sesiones,
 *   identificadores de entorno ni la clave de API de la IA.
 * - Previsualizar nunca escribe.
 * - Antes de importar, exige huella coincidente y crea copia de seguridad
 *   PRE_CONFIGURACION; si la copia falla, no escribe nada.
 *
 * Sin campos estáticos/privados de clase (T-045b) y auxiliares terminados en `_`
 * para no ampliar la superficie pública de Apps Script (T-023).
 */

if (typeof require !== 'undefined') {
  try {
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
    global.SCHEMA_DEFINITIONS = global.SCHEMA_DEFINITIONS || repoMod.SCHEMA_DEFINITIONS;
  } catch (e) {}
  try {
    const segMod = require('./Seguridad');
    global.usuarioActual_ = global.usuarioActual_ || segMod.usuarioActual_;
    global._sha256Hex_ = global._sha256Hex_ || segMod._sha256Hex_;
  } catch (e) {}
  try {
    const backupMod = require('./BackupService');
    global.crearCopiaSeguridad_ = global.crearCopiaSeguridad_ || backupMod.crearCopiaSeguridad_;
  } catch (e) {}
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const idsMod = require('./Ids');
    global.nuevoId = global.nuevoId || idsMod.nuevoId;
  } catch (e) {}
}

const CONFIG_ESQUEMA_VERSION_ = 1;

const HOJAS_CONFIGURACION_ = Object.freeze([
  'GRUPOS_ENVASE',
  'MAESTRO',
  'MAESTRO_ARTICULOS',
  'MAESTRO_ENVASES',
  'GRUPOS_COMERCIALES',
  'MATRIZ_ARTICULO_ENVASE',
  'ATRIBUTOS',
  'REGLAS_CLASIFICACION',
  'CATALOGO',
  'AGRUPACIONES',
  'CLIENTES_EXCLUIDOS',
  'EQUIVALENCIAS_ARTICULO',
  'PARTE_LINEAS',
  'RECETAS',
  'AGRICULTORES'
]);

const PROPIEDADES_CONFIGURACION_ = Object.freeze([
  'FUENTE_ENTRADAS',
  'CLIENTES_FECHA_ENTREGA',
  'FIABILIDAD_UMBRALES',
  'PARTE_DESTINATARIOS',
  'PARTE_HORA',
  'PARTE_OCULTAR_FAMILIAS_VACIAS',
  'PARTE_DIAS_AVISO',
  'AUDITORIA_DESTINATARIOS',
  'LECTURA_EN_BLOQUE',
  'AGENTE_ACTIVO',
  'AGENTE_MODELO',
  'AGENTE_MODELO_REVISION',
  'AGENTE_TOPE_USD_MES',
  'AGENTE_MAX_PREGUNTAS_HORA',
  'AGENTE_PRECIOS'
]);

const PROPIEDADES_PROHIBIDAS_CFG_ = new Set([
  'ANTHROPIC_API_KEY',
  'CLAVE_SECRETO_APP',
  'SPREADSHEET_ID',
  'DRIVE_FOLDER_ID',
  'BACKUP_FOLDER_ID',
  'URL_APP',
  'APP_ENV',
  'DATOS_VERSION',
  'SESIONES_VERSION',
  'FECHA_CORTE_IMPORTACION'
]);

function _cfgNorm_(texto) {
  if (typeof normalizarNombre === 'function') {
    return normalizarNombre(texto);
  }
  return String(texto === null || texto === undefined ? '' : texto)
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function _cfgTexto_(valor) {
  return String(valor === null || valor === undefined ? '' : valor).trim();
}

function _cfgSchemaCols_(sheetName) {
  const defs = (typeof SCHEMA_DEFINITIONS !== 'undefined' && SCHEMA_DEFINITIONS)
    ? SCHEMA_DEFINITIONS
    : (typeof global !== 'undefined' && global.SCHEMA_DEFINITIONS ? global.SCHEMA_DEFINITIONS : null);
  return defs && Array.isArray(defs[sheetName]) ? defs[sheetName] : null;
}

function _cfgNormalizarCelda_(valor) {
  if (valor === undefined || valor === null) return '';
  if (valor instanceof Date) {
    return isNaN(valor.getTime()) ? '' : valor.toISOString();
  }
  if (typeof valor === 'boolean' || typeof valor === 'number') {
    return Number.isNaN(valor) ? '' : valor;
  }
  return String(valor);
}

function _cfgNormalizarFilasHoja_(sheetName, filas) {
  const lista = Array.isArray(filas) ? filas : [];
  const cols = _cfgSchemaCols_(sheetName);
  return lista.map((fila) => {
    const src = (fila && typeof fila === 'object' && !Array.isArray(fila)) ? fila : {};
    const out = {};
    if (cols) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        out[c] = _cfgNormalizarCelda_(src[c]);
      }
    } else {
      const keys = Object.keys(src).sort();
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        out[k] = _cfgNormalizarCelda_(src[k]);
      }
    }
    return out;
  });
}

function _cfgNormalizarPropiedades_(propsEntrada) {
  const src = (propsEntrada && typeof propsEntrada === 'object' && !Array.isArray(propsEntrada))
    ? propsEntrada
    : {};
  const out = {};
  for (let i = 0; i < PROPIEDADES_CONFIGURACION_.length; i++) {
    const clave = PROPIEDADES_CONFIGURACION_[i];
    if (PROPIEDADES_PROHIBIDAS_CFG_.has(clave)) continue;
    const raw = src[clave];
    out[clave] = (raw === undefined || raw === null) ? '' : String(raw);
  }
  return out;
}

function _cfgJsonCanonico_(valor) {
  if (valor === null || valor === undefined) return 'null';
  if (Array.isArray(valor)) {
    return '[' + valor.map(_cfgJsonCanonico_).join(',') + ']';
  }
  if (typeof valor === 'object') {
    const claves = Object.keys(valor).sort();
    return '{' + claves.map(k => JSON.stringify(k) + ':' + _cfgJsonCanonico_(valor[k])).join(',') + '}';
  }
  return JSON.stringify(valor);
}

function _cfgSha256_(texto) {
  if (typeof _sha256Hex_ === 'function') {
    return _sha256Hex_(texto);
  }
  if (typeof global !== 'undefined' && typeof global._sha256Hex_ === 'function') {
    return global._sha256Hex_(texto);
  }
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.computeDigest === 'function') {
    const charset = (Utilities.Charset && Utilities.Charset.UTF_8) ? Utilities.Charset.UTF_8 : 'UTF-8';
    const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(texto), charset);
    return bytes.map(b => (b < 0 ? b + 256 : b).toString(16).padStart(2, '0')).join('');
  }
  if (typeof require !== 'undefined') {
    return require('crypto').createHash('sha256').update(String(texto), 'utf8').digest('hex');
  }
  throw new Error('No hay generador SHA-256 disponible para calcular la huella de configuración.');
}

function _cfgCalcularHuella_(versionEsquema, hojas, propiedades) {
  const canonico = _cfgJsonCanonico_({
    version_esquema: Number(versionEsquema || CONFIG_ESQUEMA_VERSION_),
    hojas,
    propiedades
  });
  return _cfgSha256_(canonico);
}

function _cfgNombreArchivoExport_(fecha) {
  const d = fecha instanceof Date ? fecha : new Date(fecha);
  if (isNaN(d.getTime())) {
    throw new Error('Fecha no válida para nombrar el archivo de configuración.');
  }
  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(d);
  const val = (t) => {
    const p = partes.find(item => item.type === t);
    return p ? p.value : '';
  };
  return `configuracion-${val('year')}${val('month')}${val('day')}-${val('hour')}${val('minute')}.json`;
}

function _cfgParsearOrigenesReceta_(raw) {
  if (Array.isArray(raw)) return raw;
  const txt = _cfgTexto_(raw);
  if (!txt) return [];
  try {
    const parsed = JSON.parse(txt);
    return Array.isArray(parsed) ? parsed : [];
  } catch (e) {
    return [];
  }
}

/**
 * Comprueba si las recetas o equivalencias del paquete apuntan a artículos
 * o envases ausentes del catálogo copiado. Función pura.
 *
 * @param {Object} hojas
 * @returns {Array<Object>}
 */
function _cfgValidarReferencias_(hojas) {
  const h = hojas && typeof hojas === 'object' ? hojas : {};
  const articulosConocidos = new Set();
  const envasesConocidos = new Set();

  const agregarArt = (v) => {
    const n = _cfgNorm_(v);
    if (n) articulosConocidos.add(n);
  };
  const agregarEnv = (v) => {
    const n = _cfgNorm_(v);
    if (n) envasesConocidos.add(n);
  };

  for (const r of (Array.isArray(h.CATALOGO) ? h.CATALOGO : [])) {
    if (!r) continue;
    agregarArt(r.articulo);
    agregarEnv(r.envase);
  }
  for (const r of (Array.isArray(h.MAESTRO) ? h.MAESTRO : [])) {
    if (!r) continue;
    agregarArt(r.codigo_articulo);
    agregarArt(r.nombre_articulo);
    agregarEnv(r.codigo_envase);
    agregarEnv(r.descripcion_envase);
  }
  for (const r of (Array.isArray(h.MAESTRO_ARTICULOS) ? h.MAESTRO_ARTICULOS : [])) {
    if (!r) continue;
    agregarArt(r.nombre);
    agregarArt(r.id);
  }
  for (const r of (Array.isArray(h.MAESTRO_ENVASES) ? h.MAESTRO_ENVASES : [])) {
    if (!r) continue;
    agregarEnv(r.nombre);
    agregarEnv(r.id);
  }
  for (const r of (Array.isArray(h.GRUPOS_ENVASE) ? h.GRUPOS_ENVASE : [])) {
    if (!r) continue;
    agregarEnv(r.codigo_envase);
    agregarEnv(r.descripcion_envase);
  }
  for (const r of (Array.isArray(h.MATRIZ_ARTICULO_ENVASE) ? h.MATRIZ_ARTICULO_ENVASE : [])) {
    if (!r) continue;
    agregarArt(r.articulo);
    agregarEnv(r.envase);
  }

  const avisos = [];

  for (const rec of (Array.isArray(h.RECETAS) ? h.RECETAS : [])) {
    if (!rec) continue;
    const ref = _cfgTexto_(rec.id_receta) || _cfgNorm_(rec.destino_articulo) || 'RECETA';
    const destArt = _cfgNorm_(rec.destino_articulo);
    const destEnv = _cfgNorm_(rec.destino_envase);
    if (destArt && !articulosConocidos.has(destArt)) {
      avisos.push({
        tipo: 'REFERENCIA_NO_EN_CATALOGO',
        nivel: 'AVISO',
        hoja: 'RECETAS',
        referencia: ref,
        campo: 'destino_articulo',
        valor: destArt,
        mensaje: `Receta ${ref}: el artículo destino '${destArt}' no está en el catálogo copiado.`
      });
    }
    if (destEnv && !envasesConocidos.has(destEnv)) {
      avisos.push({
        tipo: 'REFERENCIA_NO_EN_CATALOGO',
        nivel: 'AVISO',
        hoja: 'RECETAS',
        referencia: ref,
        campo: 'destino_envase',
        valor: destEnv,
        mensaje: `Receta ${ref}: el envase destino '${destEnv}' no está en el catálogo copiado.`
      });
    }
    const origenes = _cfgParsearOrigenesReceta_(rec.origenes);
    for (let i = 0; i < origenes.length; i++) {
      const orig = origenes[i];
      if (!orig || typeof orig !== 'object') continue;
      const origArt = _cfgNorm_(orig.articulo !== undefined ? orig.articulo : orig.codigo_articulo);
      const origEnv = _cfgNorm_(orig.envase !== undefined ? orig.envase : orig.codigo_envase);
      if (origArt && origArt !== '*NO_CONTROLADO*' && !articulosConocidos.has(origArt)) {
        avisos.push({
          tipo: 'REFERENCIA_NO_EN_CATALOGO',
          nivel: 'AVISO',
          hoja: 'RECETAS',
          referencia: ref,
          campo: 'origen_articulo',
          valor: origArt,
          mensaje: `Receta ${ref}: el artículo origen '${origArt}' no está en el catálogo copiado.`
        });
      }
      if (origEnv && !envasesConocidos.has(origEnv)) {
        avisos.push({
          tipo: 'REFERENCIA_NO_EN_CATALOGO',
          nivel: 'AVISO',
          hoja: 'RECETAS',
          referencia: ref,
          campo: 'origen_envase',
          valor: origEnv,
          mensaje: `Receta ${ref}: el envase origen '${origEnv}' no está en el catálogo copiado.`
        });
      }
    }
  }

  for (const eq of (Array.isArray(h.EQUIVALENCIAS_ARTICULO) ? h.EQUIVALENCIAS_ARTICULO : [])) {
    if (!eq) continue;
    const desc = _cfgNorm_(eq.descripcion);
    const dest = _cfgNorm_(eq.nombre_articulo);
    if (dest && !articulosConocidos.has(dest)) {
      avisos.push({
        tipo: 'REFERENCIA_NO_EN_CATALOGO',
        nivel: 'AVISO',
        hoja: 'EQUIVALENCIAS_ARTICULO',
        referencia: desc || dest,
        campo: 'nombre_articulo',
        valor: dest,
        mensaje: `Equivalencia '${desc}': el artículo '${dest}' no está en el catálogo copiado.`
      });
    }
  }

  return avisos;
}

class ConfiguracionService {
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass({
      spreadsheet: opts.spreadsheet,
      propertiesService: opts.propertiesService
    }) : null);
    if (!this.repo) {
      throw new Error('SheetsRepository no está disponible en ConfiguracionService.');
    }
    this.propertiesService = opts.propertiesService || null;
    this.driveApp = opts.driveApp || null;
    this.lockService = opts.lockService || null;
    this.crearCopiaSeguridad = typeof opts.crearCopiaSeguridad === 'function' ? opts.crearCopiaSeguridad : null;
    this.backupFolderId = opts.backupFolderId ? String(opts.backupFolderId).trim() : '';
    this.reloj = opts.reloj || opts.clock || null;
    this.timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 30000;
  }

  _ahora_() {
    const r = this.reloj;
    if (typeof r === 'function') {
      const d = new Date(r());
      if (!isNaN(d.getTime())) return d;
    } else if (r instanceof Date && !isNaN(r.getTime())) {
      return r;
    }
    return new Date();
  }

  _props_() {
    if (this.propertiesService) return this.propertiesService;
    if (this.repo && typeof this.repo._getPropertiesService_ === 'function') {
      const p = this.repo._getPropertiesService_();
      if (p) return p;
    }
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      return PropertiesService.getScriptProperties();
    }
    return null;
  }

  _drive_() {
    if (this.driveApp) return this.driveApp;
    if (typeof DriveApp !== 'undefined') return DriveApp;
    throw new Error('DriveApp no está disponible.');
  }

  _lock_() {
    if (this.lockService) return this.lockService;
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      return LockService.getScriptLock();
    }
    return null;
  }

  _nuevoIdLog_() {
    if (typeof nuevoId === 'function') return nuevoId('LOG');
    if (typeof global !== 'undefined' && typeof global.nuevoId === 'function') return global.nuevoId('LOG');
    if (typeof Utilities !== 'undefined' && typeof Utilities.getUuid === 'function') {
      return 'LOG-' + Utilities.getUuid();
    }
    if (typeof require !== 'undefined') {
      return 'LOG-' + require('crypto').randomUUID();
    }
    throw new Error('No hay generador de IDs disponible.');
  }

  _leerHojaSoloLectura_(sheetName) {
    if (typeof this.repo.readTableSoloLectura_ === 'function') {
      return this.repo.readTableSoloLectura_(sheetName);
    }
    const ss = typeof this.repo.getSpreadsheet === 'function' ? this.repo.getSpreadsheet() : null;
    if (!ss || typeof ss.getSheetByName !== 'function') return [];
    const sheet = ss.getSheetByName(sheetName);
    if (!sheet) return [];
    const lastRow = sheet.getLastRow();
    const lastCol = sheet.getLastColumn();
    if (lastRow <= 1 || lastCol === 0) return [];
    const matrix = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    if (typeof this.repo._parseMatrixToRecords_ === 'function') {
      return this.repo._parseMatrixToRecords_(matrix);
    }
    const headers = (matrix[0] || []).map(h => String(h === undefined || h === null ? '' : h).trim());
    const out = [];
    for (let i = 1; i < matrix.length; i++) {
      const row = matrix[i] || [];
      if (row.every(v => v === '' || v === null || v === undefined)) continue;
      const obj = {};
      for (let j = 0; j < headers.length; j++) {
        if (headers[j]) obj[headers[j]] = row[j] !== undefined && row[j] !== null ? row[j] : '';
      }
      out.push(obj);
    }
    return out;
  }

  _leerPropiedadesConfig_() {
    const props = this._props_();
    const out = {};
    for (let i = 0; i < PROPIEDADES_CONFIGURACION_.length; i++) {
      const clave = PROPIEDADES_CONFIGURACION_[i];
      if (PROPIEDADES_PROHIBIDAS_CFG_.has(clave)) continue;
      let val = '';
      if (props && typeof props.getProperty === 'function') {
        const raw = props.getProperty(clave);
        if (raw !== null && raw !== undefined) val = String(raw);
      }
      out[clave] = val;
    }
    return out;
  }

  _resolverCarpetaCopias_() {
    const props = this._props_();
    const folderId = this.backupFolderId
      || (props && typeof props.getProperty === 'function' ? _cfgTexto_(props.getProperty('BACKUP_FOLDER_ID')) : '');
    if (!folderId) {
      throw new Error(
        'No se ha configurado la carpeta de copias (BACKUP_FOLDER_ID) en ScriptProperties. ' +
        'Ejecuta adminConfigurarCarpetaCopias(<id de la carpeta>) antes de exportar.'
      );
    }
    const drive = this._drive_();
    if (!drive || typeof drive.getFolderById !== 'function') {
      throw new Error('DriveApp.getFolderById no está disponible.');
    }
    const carpeta = drive.getFolderById(folderId);
    if (!carpeta) {
      throw new Error(`No se encontró la carpeta de copias '${folderId}'.`);
    }
    return { folderId, carpeta };
  }

  _leerArchivoJson_(idArchivo) {
    const id = _cfgTexto_(idArchivo);
    if (!id) {
      throw new Error('Debes indicar el id del archivo JSON en Drive.');
    }
    const drive = this._drive_();
    if (!drive || typeof drive.getFileById !== 'function') {
      throw new Error('DriveApp.getFileById no está disponible.');
    }
    const archivo = drive.getFileById(id);
    if (!archivo) {
      throw new Error(`No se encontró ningún archivo en Drive con id '${id}'.`);
    }

    let texto = '';
    if (typeof archivo.getBlob === 'function') {
      const blob = archivo.getBlob();
      if (blob && typeof blob.getDataAsString === 'function') {
        texto = blob.getDataAsString('UTF-8');
      }
    } else if (typeof archivo.getDataAsString === 'function') {
      texto = archivo.getDataAsString('UTF-8');
    }

    let parsed;
    try {
      parsed = JSON.parse(String(texto || ''));
    } catch (err) {
      throw new Error(`El archivo '${id}' no contiene JSON válido: ${err.message}`);
    }
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`El archivo '${id}' no tiene la estructura esperada de configuración.`);
    }
    if (!parsed.hojas || typeof parsed.hojas !== 'object' || Array.isArray(parsed.hojas)) {
      throw new Error(`El archivo '${id}' no incluye el bloque 'hojas'.`);
    }
    if (!parsed.propiedades || typeof parsed.propiedades !== 'object' || Array.isArray(parsed.propiedades)) {
      throw new Error(`El archivo '${id}' no incluye el bloque 'propiedades'.`);
    }
    return parsed;
  }

  _extraerPaqueteImportacion_(parsed) {
    const versionEsquema = parsed.version_esquema !== undefined && parsed.version_esquema !== null
      ? Number(parsed.version_esquema)
      : CONFIG_ESQUEMA_VERSION_;

    // Lista blanca estricta: ignora cualquier hoja de datos/USUARIOS o propiedad prohibida
    const hojas = {};
    for (let i = 0; i < HOJAS_CONFIGURACION_.length; i++) {
      const nombre = HOJAS_CONFIGURACION_[i];
      const filasRaw = Object.prototype.hasOwnProperty.call(parsed.hojas, nombre)
        ? parsed.hojas[nombre]
        : [];
      hojas[nombre] = _cfgNormalizarFilasHoja_(nombre, filasRaw);
    }

    const propiedades = _cfgNormalizarPropiedades_(parsed.propiedades);
    const huella = _cfgCalcularHuella_(versionEsquema, hojas, propiedades);

    return {
      version_esquema: versionEsquema,
      origen: parsed.origen || '',
      fecha: parsed.fecha || '',
      hojas,
      propiedades,
      huella,
      huella_archivo: _cfgTexto_(parsed.huella)
    };
  }

  /**
   * Exporta toda la configuración de negocio a un archivo JSON en la carpeta de copias de Drive.
   * No lee ni exporta movimientos, stock, USUARIOS ni ANTHROPIC_API_KEY.
   *
   * @returns {Object}
   */
  exportar() {
    const ahora = this._ahora_();
    const hojas = {};
    const filasPorHoja = {};
    let totalFilas = 0;

    for (let i = 0; i < HOJAS_CONFIGURACION_.length; i++) {
      const hoja = HOJAS_CONFIGURACION_[i];
      const filas = _cfgNormalizarFilasHoja_(hoja, this._leerHojaSoloLectura_(hoja));
      hojas[hoja] = filas;
      filasPorHoja[hoja] = filas.length;
      totalFilas += filas.length;
    }

    const propiedades = this._leerPropiedadesConfig_();
    const huella = _cfgCalcularHuella_(CONFIG_ESQUEMA_VERSION_, hojas, propiedades);

    const ss = typeof this.repo.getSpreadsheet === 'function' ? this.repo.getSpreadsheet() : null;
    const props = this._props_();
    const origenNombre = ss && typeof ss.getName === 'function' ? _cfgTexto_(ss.getName()) : '';
    const origenEnv = props && typeof props.getProperty === 'function' ? _cfgTexto_(props.getProperty('APP_ENV')) : '';

    const payload = {
      version_esquema: CONFIG_ESQUEMA_VERSION_,
      origen: {
        nombre: origenNombre,
        env: origenEnv
      },
      fecha: ahora.toISOString(),
      hojas,
      propiedades,
      huella
    };

    const nombreArchivo = _cfgNombreArchivoExport_(ahora);
    const { carpeta } = this._resolverCarpetaCopias_();
    const jsonTexto = JSON.stringify(payload, null, 2);

    let archivo;
    if (typeof carpeta.createFile === 'function') {
      archivo = carpeta.createFile(nombreArchivo, jsonTexto, 'application/json');
    } else {
      throw new Error('La carpeta de copias no admite createFile().');
    }
    const idArchivo = archivo && typeof archivo.getId === 'function' ? _cfgTexto_(archivo.getId()) : '';
    if (!idArchivo) {
      throw new Error(`No se pudo obtener el id del archivo '${nombreArchivo}' creado en Drive.`);
    }

    return {
      ok: true,
      id: idArchivo,
      nombre: nombreArchivo,
      fecha: payload.fecha,
      version_esquema: CONFIG_ESQUEMA_VERSION_,
      huella,
      filas_por_hoja: filasPorHoja,
      total_filas: totalFilas,
      propiedades,
      resumen: {
        hojas: filasPorHoja,
        total_filas: totalFilas,
        propiedades
      }
    };
  }

  /**
   * Previsualiza la importación de un archivo JSON sin escribir nada en el destino.
   *
   * @param {string} idArchivo
   * @returns {Object}
   */
  previsualizar(idArchivo) {
    const res = this._previsualizarConPaquete_(idArchivo);
    delete res._paquete;
    return res;
  }

  _previsualizarConPaquete_(idArchivo) {
    const parsed = this._leerArchivoJson_(idArchivo);
    const paquete = this._extraerPaqueteImportacion_(parsed);

    const hojasDetalle = [];
    const hojasResumen = {};
    let algunaHojaCambia = false;

    for (let i = 0; i < HOJAS_CONFIGURACION_.length; i++) {
      const nombre = HOJAS_CONFIGURACION_[i];
      const actuales = _cfgNormalizarFilasHoja_(nombre, this._leerHojaSoloLectura_(nombre));
      const nuevas = paquete.hojas[nombre];
      const coincide = _cfgJsonCanonico_(actuales) === _cfgJsonCanonico_(nuevas);
      if (!coincide) algunaHojaCambia = true;

      const detalle = {
        hoja: nombre,
        filas_actuales: actuales.length,
        filas_archivo: nuevas.length,
        coincide,
        accion: coincide ? 'SIN_CAMBIOS' : 'SUSTITUIR'
      };
      hojasDetalle.push(detalle);
      hojasResumen[nombre] = detalle;
    }

    const propsActuales = this._leerPropiedadesConfig_();
    const propiedadesDetalle = [];
    const propiedadesResumen = {};
    let algunaPropCambia = false;

    for (let i = 0; i < PROPIEDADES_CONFIGURACION_.length; i++) {
      const clave = PROPIEDADES_CONFIGURACION_[i];
      const actual = propsActuales[clave] !== undefined ? String(propsActuales[clave]) : '';
      const nuevo = paquete.propiedades[clave] !== undefined ? String(paquete.propiedades[clave]) : '';
      const coincide = actual === nuevo;
      if (!coincide) algunaPropCambia = true;

      const detalle = {
        clave,
        actual,
        nuevo,
        coincide,
        accion: coincide ? 'SIN_CAMBIOS' : 'ACTUALIZAR'
      };
      propiedadesDetalle.push(detalle);
      propiedadesResumen[clave] = detalle;
    }

    const avisos = [];

    if (paquete.version_esquema !== CONFIG_ESQUEMA_VERSION_) {
      avisos.push({
        tipo: 'ESQUEMA_DISTINTO',
        nivel: 'AVISO',
        esperado: CONFIG_ESQUEMA_VERSION_,
        archivo: paquete.version_esquema,
        mensaje: `El archivo tiene version_esquema=${paquete.version_esquema} y esta instalación usa version_esquema=${CONFIG_ESQUEMA_VERSION_}.`
      });
    }

    if (paquete.huella_archivo && paquete.huella_archivo.toLowerCase() !== paquete.huella.toLowerCase()) {
      avisos.push({
        tipo: 'HUELLA_ARCHIVO_MODIFICADA',
        nivel: 'AVISO',
        mensaje: 'La huella guardada en el archivo no coincide con su contenido actual; se usará la huella recalculada.'
      });
    }

    const refs = _cfgValidarReferencias_(paquete.hojas);
    for (let i = 0; i < refs.length; i++) {
      avisos.push(refs[i]);
    }

    const movsDestino = this._leerHojaSoloLectura_('MOVIMIENTOS');
    const tieneMovimientos = movsDestino.length > 0;
    if (tieneMovimientos) {
      avisos.push({
        tipo: 'DESTINO_CON_MOVIMIENTOS',
        nivel: 'AVISO_IMPORTANTE',
        movimientos: movsDestino.length,
        mensaje: `ATENCIÓN: EL DESTINO YA TIENE ${movsDestino.length} MOVIMIENTO(S) REGISTRADO(S). IMPORTAR NO TOCA MOVIMIENTOS NI STOCK, PERO SUSTITUIRÁ REGLAS, CATÁLOGO Y RECETAS EN PRODUCCIÓN.`
      });
    }

    const sinCambios = !algunaHojaCambia && !algunaPropCambia;

    return {
      ok: true,
      archivo: _cfgTexto_(idArchivo),
      version_esquema: paquete.version_esquema,
      origen: paquete.origen,
      fecha_archivo: paquete.fecha,
      huella: paquete.huella,
      sin_cambios: sinCambios,
      tiene_movimientos_destino: tieneMovimientos,
      movimientos_destino: movsDestino.length,
      hojas: hojasDetalle,
      hojas_por_nombre: hojasResumen,
      propiedades: propiedadesDetalle,
      propiedades_por_clave: propiedadesResumen,
      avisos,
      _paquete: paquete
    };
  }

  _ejecutarCopiaSeguridad_(backupOptions = {}) {
    const fn = this.crearCopiaSeguridad
      || (typeof crearCopiaSeguridad_ === 'function' ? crearCopiaSeguridad_ : null)
      || (typeof global !== 'undefined' && typeof global.crearCopiaSeguridad_ === 'function' ? global.crearCopiaSeguridad_ : null)
      || (typeof require !== 'undefined' ? require('./BackupService').crearCopiaSeguridad_ : null);

    if (typeof fn !== 'function') {
      throw new Error('No está disponible crearCopiaSeguridad_ para realizar la copia previa.');
    }

    const opts = Object.assign({}, backupOptions);
    if (!opts.spreadsheet && this.repo && typeof this.repo.getSpreadsheet === 'function') {
      try { opts.spreadsheet = this.repo.getSpreadsheet(); } catch (e) {}
    }
    if (!opts.propertiesService) {
      const p = this._props_();
      if (p) opts.propertiesService = p;
    }
    if (!opts.driveApp && this.driveApp) {
      opts.driveApp = this.driveApp;
    }
    if (!opts.repository && this.repo) {
      opts.repository = this.repo;
    }
    if (!opts.lockService && this.lockService) {
      opts.lockService = this.lockService;
    }
    if (!opts.backupFolderId && this.backupFolderId) {
      opts.backupFolderId = this.backupFolderId;
    }

    const copia = fn('PRE_CONFIGURACION', opts);
    if (!copia || copia.ok === false || !copia.id) {
      throw new Error('La copia de seguridad PRE_CONFIGURACION no devolvió un archivo válido.');
    }
    return copia;
  }

  /**
   * Importa la configuración de un archivo JSON en Drive tras verificar la huella
   * y crear una copia de seguridad PRE_CONFIGURACION. Es idempotente.
   *
   * @param {string} idArchivo
   * @param {string} huella
   * @param {Object} [options]
   * @returns {Object}
   */
  importar(idArchivo, huella, options = {}) {
    const huellaRecibida = _cfgTexto_(huella).toLowerCase();
    if (!huellaRecibida) {
      throw new Error('Debes indicar la huella devuelta por adminPrevisualizarImportacionConfiguracion.');
    }

    const preview = this._previsualizarConPaquete_(idArchivo);
    const huellaEsperada = String(preview.huella || '').toLowerCase();
    if (huellaRecibida !== huellaEsperada) {
      throw new Error(
        `La huella no coincide: recibida '${huellaRecibida}', esperada '${huellaEsperada}'. No se ha escrito nada.`
      );
    }

    const filasPorHoja = {};
    for (let i = 0; i < preview.hojas.length; i++) {
      const h = preview.hojas[i];
      filasPorHoja[h.hoja] = h.filas_archivo;
    }

    if (preview.sin_cambios) {
      return {
        ok: true,
        sin_cambios: true,
        mensaje: 'Sin cambios: la configuración del destino ya coincide con el archivo.',
        archivo: _cfgTexto_(idArchivo),
        huella: preview.huella,
        hojas_actualizadas: [],
        propiedades_actualizadas: [],
        filas_por_hoja: filasPorHoja
      };
    }

    // Copia de seguridad obligatoria antes de escribir; si falla, aborta sin tocar nada.
    let copia;
    try {
      copia = this._ejecutarCopiaSeguridad_(options.backupOptions || {});
    } catch (err) {
      throw new Error(`Abortado: falló la copia de seguridad PRE_CONFIGURACION (${err.message}). No se ha escrito nada.`);
    }

    const paquete = preview._paquete;
    const hojasCambiadas = preview.hojas.filter(h => !h.coincide).map(h => h.hoja);
    const propsCambiadas = preview.propiedades.filter(p => !p.coincide).map(p => p.clave);

    const lock = this._lock_();
    let bloqueado = false;
    try {
      if (lock && typeof lock.waitLock === 'function') {
        const resLock = lock.waitLock(this.timeoutMs);
        if (resLock === false) {
          throw new Error('No se pudo adquirir el bloqueo para importar la configuración.');
        }
        bloqueado = true;
      } else if (lock && typeof lock.tryLock === 'function') {
        const resLock = lock.tryLock(this.timeoutMs);
        if (resLock === false) {
          throw new Error('No se pudo adquirir el bloqueo para importar la configuración.');
        }
        bloqueado = true;
      }

      const ss = typeof this.repo.getSpreadsheet === 'function' ? this.repo.getSpreadsheet() : null;
      const faltaHoja = HOJAS_CONFIGURACION_.some(nombre => !ss || typeof ss.getSheetByName !== 'function' || !ss.getSheetByName(nombre));
      if (faltaHoja && typeof this.repo.provisionDatabase === 'function') {
        this.repo.provisionDatabase();
      }

      for (let i = 0; i < HOJAS_CONFIGURACION_.length; i++) {
        const hoja = HOJAS_CONFIGURACION_[i];
        const filas = paquete.hojas[hoja];
        if (typeof this.repo.replaceTableConfiguracion_ === 'function') {
          this.repo.replaceTableConfiguracion_(hoja, filas);
        } else {
          this.repo.replaceTable(hoja, filas);
          if (typeof this.repo._incrementarVersionCatalogo === 'function') {
            this.repo._incrementarVersionCatalogo();
          }
        }
      }

      const props = this._props_();
      if (!props || typeof props.setProperty !== 'function') {
        throw new Error('PropertiesService no está disponible para guardar las propiedades de configuración.');
      }
      const datosVerAntes = typeof props.getProperty === 'function'
        ? Number(props.getProperty('DATOS_VERSION') || 0)
        : 0;
      for (let i = 0; i < PROPIEDADES_CONFIGURACION_.length; i++) {
        const clave = PROPIEDADES_CONFIGURACION_[i];
        if (PROPIEDADES_PROHIBIDAS_CFG_.has(clave)) continue;
        const valor = paquete.propiedades[clave] !== undefined ? String(paquete.propiedades[clave]) : '';
        props.setProperty(clave, valor);
      }

      // Asegurar invalidación de caché global (T-066) aunque solo cambien propiedades o el repo no comparta props.
      if (typeof this.repo._marcarEscritura_ === 'function') {
        this.repo._marcarEscritura_(null);
      }
      const datosVerDespues = typeof props.getProperty === 'function'
        ? Number(props.getProperty('DATOS_VERSION') || 0)
        : 0;
      if (datosVerDespues <= datosVerAntes) {
        const baseVer = Number.isFinite(datosVerAntes) && datosVerAntes >= 0 ? datosVerAntes : 0;
        props.setProperty('DATOS_VERSION', String(baseVer + 1));
      }
      if (typeof this.repo.clearCache === 'function') {
        this.repo.clearCache();
      }

      const usuario = typeof usuarioActual_ === 'function' ? usuarioActual_(options.session) : 'SISTEMA';
      if (typeof this.repo.appendLogOperacion === 'function') {
        const ssLog = typeof this.repo.getSpreadsheet === 'function' ? this.repo.getSpreadsheet() : null;
        if (ssLog && typeof ssLog.getSheetByName === 'function' && !ssLog.getSheetByName('LOG_OPERACIONES') && typeof this.repo.provisionDatabase === 'function') {
          this.repo.provisionDatabase();
        }
        this.repo.appendLogOperacion({
          id_log: this._nuevoIdLog_(),
          fecha_hora: this._ahora_().toISOString(),
          usuario,
          operacion: 'IMPORTAR_CONFIGURACION',
          motivo: 'IMPORTACION',
          referencia: _cfgTexto_(idArchivo),
          estado: 'CORRECTA',
          observaciones: JSON.stringify({
            archivo: _cfgTexto_(idArchivo),
            huella: preview.huella,
            copia_seguridad: copia.id,
            filas_por_hoja: filasPorHoja,
            propiedades_actualizadas: propsCambiadas
          })
        });
      }
    } finally {
      if (bloqueado && lock && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }

    return {
      ok: true,
      sin_cambios: false,
      mensaje: 'Configuración importada correctamente.',
      archivo: _cfgTexto_(idArchivo),
      huella: preview.huella,
      copia_seguridad: copia,
      hojas_actualizadas: hojasCambiadas,
      propiedades_actualizadas: propsCambiadas,
      filas_por_hoja: filasPorHoja
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONFIG_ESQUEMA_VERSION_,
    HOJAS_CONFIGURACION_,
    PROPIEDADES_CONFIGURACION_,
    PROPIEDADES_PROHIBIDAS_CFG_,
    _cfgValidarReferencias_,
    _cfgNombreArchivoExport_,
    _cfgCalcularHuella_,
    ConfiguracionService
  };
}
