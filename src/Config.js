/**
 * STOCK-LIGHT — Config.js
 * 
 * Gestión de Configuración y Resolución Determinista de Persistencia.
 * Permite resolver el Google Spreadsheet tanto en ejecuciones vinculadas (container-bound)
 * como en ejecuciones independientes de Web App (standalone), sin hardcodear IDs sensibles.
 */

const CONFIG_KEYS = {
  SPREADSHEET_ID: 'SPREADSHEET_ID',
  DRIVE_FOLDER_ID: 'DRIVE_FOLDER_ID',
  APP_ENV: 'APP_ENV',
  FUENTE_ENTRADAS: 'FUENTE_ENTRADAS',
  FECHA_CORTE_IMPORTACION: 'FECHA_CORTE_IMPORTACION'
};

// Prefijos ERP que cuentan para la importación de entradas y salidas (D-002).
const PREFIJOS_SERIES_IMPORTACION = {
  prefijosEntrada: Object.freeze(['ACT', 'NT']),
  prefijosSalida: Object.freeze(['AVT'])
};
// Lista propia de recepciones (T-032). No es enumerable para no cambiar el
// contrato histórico de PREFIJOS_SERIES_IMPORTACION que usan las pruebas T-006B.
Object.defineProperty(PREFIJOS_SERIES_IMPORTACION, 'prefijosRecepciones', {
  value: Object.freeze(['REC', 'NT', 'RNT']),
  enumerable: false,
  configurable: false,
  writable: false
});
Object.freeze(PREFIJOS_SERIES_IMPORTACION);

const FUENTE_ENTRADAS = Object.freeze({
  COMPRAS: 'COMPRAS',
  RECEPCIONES: 'RECEPCIONES'
});
// Compatibilidad: las instalaciones antiguas no tienen la propiedad y siguen
// importando COMPRAS. Las instalaciones nuevas deben fijar RECEPCIONES en el
// paso de puesta en marcha.
const FUENTE_ENTRADAS_POR_DEFECTO = FUENTE_ENTRADAS.COMPRAS;

// Número máximo de documentos aplicables por tramo en una importación en lote (T-007).
const UMBRAL_DOCUMENTOS_POR_TRAMO = 150;

/**
 * Obtiene el SPREADSHEET_ID desde las propiedades del script (PropertiesService)
 * o desde las opciones inyectadas.
 * 
 * @param {Object} [options]
 * @returns {string|null}
 */
function getSpreadsheetIdConfig_(options = {}) {
  // 1. Inyección explícita en opciones (útil para pruebas y entornos controlados)
  if (options.spreadsheetId && typeof options.spreadsheetId === 'string' && options.spreadsheetId.trim() !== '') {
    return options.spreadsheetId.trim();
  }

  // 2. Consulta a PropertiesService de Google Apps Script
  const propService = options.propertiesService || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (propService && typeof propService.getProperty === 'function') {
    const propVal = propService.getProperty(CONFIG_KEYS.SPREADSHEET_ID);
    if (propVal && typeof propVal === 'string' && propVal.trim() !== '') {
      return propVal.trim();
    }
  }

  // 3. Fallback de variables de entorno en entornos Node.js
  if (typeof process !== 'undefined' && process.env && process.env.SPREADSHEET_ID) {
    return process.env.SPREADSHEET_ID.trim();
  }

  return null;
}

/**
 * Establece de forma segura el SPREADSHEET_ID en las propiedades persistentes del script.
 * No requiere editar código fuente ni almacenar secretos en el repositorio.
 * 
 * @param {string} spreadsheetId 
 * @param {Object} [options]
 * @returns {boolean}
 */
function setSpreadsheetIdConfig_(spreadsheetId, options = {}) {
  exigirPropietario_(options.session);
  if (!spreadsheetId || typeof spreadsheetId !== 'string' || spreadsheetId.trim() === '') {
    throw new Error('El SPREADSHEET_ID proporcionado no es válido (debe ser una cadena no vacía).');
  }

  const cleanId = spreadsheetId.trim();
  // Validación de formato básico de Google Spreadsheet ID (mínimo 15 caracteres sin espacios)
  if (cleanId.length < 15 || /\s/.test(cleanId)) {
    throw new Error(`El formato del SPREADSHEET_ID ('${cleanId}') no parece un identificador válido de Google Sheets.`);
  }

  const propService = options.propertiesService || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para persistir la configuración.');
  }

  propService.setProperty(CONFIG_KEYS.SPREADSHEET_ID, cleanId);
  return true;
}

/**
 * Obtiene el DRIVE_FOLDER_ID desde las propiedades del script (PropertiesService)
 * o desde las opciones inyectadas.
 * 
 * @param {Object} [options]
 * @returns {string|null}
 */
function getDriveFolderIdConfig_(options = {}) {
  // 1. Inyección explícita en opciones (útil para pruebas)
  if (options.driveFolderId && typeof options.driveFolderId === 'string' && options.driveFolderId.trim() !== '') {
    return options.driveFolderId.trim();
  }

  // 2. Consulta a PropertiesService de Google Apps Script
  const propService = options.propertiesService || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (propService && typeof propService.getProperty === 'function') {
    const propVal = propService.getProperty(CONFIG_KEYS.DRIVE_FOLDER_ID);
    if (propVal && typeof propVal === 'string' && propVal.trim() !== '') {
      return propVal.trim();
    }
  }

  // 3. Fallback de variables de entorno en entornos Node.js
  if (typeof process !== 'undefined' && process.env && process.env.DRIVE_FOLDER_ID) {
    return process.env.DRIVE_FOLDER_ID.trim();
  }

  return null;
}

/**
 * Establece de forma segura el DRIVE_FOLDER_ID en las propiedades persistentes del script.
 * 
 * @param {string} driveFolderId 
 * @param {Object} [options]
 * @returns {boolean}
 */
function setDriveFolderIdConfig_(driveFolderId, options = {}) {
  exigirPropietario_(options.session);
  if (!driveFolderId || typeof driveFolderId !== 'string' || driveFolderId.trim() === '') {
    throw new Error('El DRIVE_FOLDER_ID proporcionado no es válido (debe ser una cadena no vacía).');
  }

  const cleanId = driveFolderId.trim();
  if (cleanId.length < 10 || /\s/.test(cleanId)) {
    throw new Error(`El formato del DRIVE_FOLDER_ID ('${cleanId}') no parece un identificador válido de Google Drive.`);
  }

  const propService = options.propertiesService || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para persistir la configuración.');
  }

  propService.setProperty(CONFIG_KEYS.DRIVE_FOLDER_ID, cleanId);
  return true;
}

/**
 * Resuelve determinísticamente la instancia de Google Spreadsheet según la jerarquía:
 * 1. Objeto Spreadsheet explícitamente inyectado (options.spreadsheet)
 * 2. Spreadsheet activo en contexto container-bound (SpreadsheetApp.getActiveSpreadsheet())
 * 3. Apertura por ID vía SPREADSHEET_ID configurado en ScriptProperties (SpreadsheetApp.openById(id))
 * 
 * Si no se puede resolver, lanza una excepción clara y guiada.
 * 
 * @param {Object} [options]
 * @returns {GoogleAppsScript.Spreadsheet.Spreadsheet}
 */
function resolveDatabaseSpreadsheet_(options = {}) {
  // 1. Spreadsheet inyectado directamente
  if (options.spreadsheet && typeof options.spreadsheet.getSheetByName === 'function') {
    return options.spreadsheet;
  }

  const ssApp = options.spreadsheetApp || (typeof SpreadsheetApp !== 'undefined' ? SpreadsheetApp : null);
  if (!ssApp) {
    throw new Error('SpreadsheetApp no está disponible en este entorno de ejecución y no se proporcionó una instancia de Spreadsheet.');
  }

  // 2. Comprobar si existe Spreadsheet activo en el contexto actual
  if (typeof ssApp.getActiveSpreadsheet === 'function') {
    try {
      const activeSS = ssApp.getActiveSpreadsheet();
      if (activeSS && typeof activeSS.getSheetByName === 'function') {
        return activeSS;
      }
    } catch (e) {
      // getActiveSpreadsheet puede lanzar error en ciertos contextos de ejecución autónoma
    }
  }

  // 3. Resolver mediante SPREADSHEET_ID configurado
  const configuredId = getSpreadsheetIdConfig_(options);
  if (!configuredId) {
    throw new Error(
      'Configuración de persistencia no encontrada: No existe un Spreadsheet activo en el contexto actual ' +
      'y no se ha configurado la propiedad "SPREADSHEET_ID" en ScriptProperties. ' +
      'Para resolver este problema en Web App, configure el ID ejecutando configurarSpreadsheetId("TU_ID") ' +
      'o agregue "SPREADSHEET_ID" en la configuración del proyecto de Apps Script.'
    );
  }

  // Validación básica del formato antes de llamar a openById
  if (configuredId.length < 15 || /\s/.test(configuredId)) {
    throw new Error(`Configuración inválida: El SPREADSHEET_ID configurado ('${configuredId}') no tiene un formato válido.`);
  }

  try {
    const openedSS = ssApp.openById(configuredId);
    if (!openedSS || typeof openedSS.getSheetByName !== 'function') {
      throw new Error(`No se pudo obtener una instancia válida de Spreadsheet con ID: ${configuredId}`);
    }
    return openedSS;
  } catch (err) {
    throw new Error(`Configuración inválida o error de acceso: No se pudo abrir el Spreadsheet con ID '${configuredId}'. Detalle: ${err.message}`);
  }
}

function normalizarFuenteEntradas_(valor) {
  const texto = String(valor === null || valor === undefined ? '' : valor).trim().toUpperCase();
  if (texto === FUENTE_ENTRADAS.COMPRAS) return FUENTE_ENTRADAS.COMPRAS;
  if (texto === FUENTE_ENTRADAS.RECEPCIONES) return FUENTE_ENTRADAS.RECEPCIONES;
  throw new Error(`FUENTE_ENTRADAS debe ser ${FUENTE_ENTRADAS.COMPRAS} o ${FUENTE_ENTRADAS.RECEPCIONES}.`);
}

/**
 * Devuelve de dónde se importan las entradas: COMPRAS o RECEPCIONES.
 * Si no hay propiedad configurada se mantiene COMPRAS para no romper
 * instalaciones anteriores; las nuevas deben fijar RECEPCIONES.
 * @param {Object} [options]
 * @returns {'COMPRAS'|'RECEPCIONES'}
 */
function getFuenteEntradasConfig_(options = {}) {
  if (options.fuenteEntradas !== undefined && options.fuenteEntradas !== null && String(options.fuenteEntradas).trim() !== '') {
    return normalizarFuenteEntradas_(options.fuenteEntradas);
  }
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (propService && typeof propService.getProperty === 'function') {
    const valor = propService.getProperty(CONFIG_KEYS.FUENTE_ENTRADAS);
    if (valor !== null && valor !== undefined && String(valor).trim() !== '') {
      return normalizarFuenteEntradas_(valor);
    }
  }
  return FUENTE_ENTRADAS_POR_DEFECTO;
}

/**
 * Guarda FUENTE_ENTRADAS en ScriptProperties.
 * @param {'COMPRAS'|'RECEPCIONES'} fuente
 * @param {Object} [options]
 * @returns {boolean}
 */
function setFuenteEntradasConfig_(fuente, options = {}) {
  const normalizada = normalizarFuenteEntradas_(fuente);
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para guardar FUENTE_ENTRADAS.');
  }
  propService.setProperty(CONFIG_KEYS.FUENTE_ENTRADAS, normalizada);
  return true;
}

/**
 * Normaliza y valida una fecha de corte en formato yyyy-MM-dd. La cadena vacía
 * significa «sin corte».
 * @param {*} fecha
 * @returns {string}
 */
function normalizarFechaCorteImportacion_(fecha) {
  const valor = String(fecha === null || fecha === undefined ? '' : fecha).trim();
  if (valor === '') return '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    throw new Error('FECHA_CORTE_IMPORTACION debe estar vacía o tener formato yyyy-MM-dd.');
  }
  const [anio, mes, dia] = valor.split('-').map(Number);
  const fechaUtc = new Date(Date.UTC(anio, mes - 1, dia));
  if (
    fechaUtc.getUTCFullYear() !== anio
    || fechaUtc.getUTCMonth() !== mes - 1
    || fechaUtc.getUTCDate() !== dia
  ) {
    throw new Error('FECHA_CORTE_IMPORTACION no es una fecha válida.');
  }
  return valor;
}

/**
 * Lee FECHA_CORTE_IMPORTACION. Vacía = sin corte.
 * @param {Object} [options]
 * @returns {string}
 */
function getFechaCorteImportacionConfig_(options = {}) {
  if (options.fechaCorte !== undefined && options.fechaCorte !== null && String(options.fechaCorte).trim() !== '') {
    return normalizarFechaCorteImportacion_(options.fechaCorte);
  }
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (propService && typeof propService.getProperty === 'function') {
    const valor = propService.getProperty(CONFIG_KEYS.FECHA_CORTE_IMPORTACION);
    if (valor !== null && valor !== undefined && String(valor).trim() !== '') {
      return normalizarFechaCorteImportacion_(valor);
    }
  }
  return '';
}

/**
 * Guarda FECHA_CORTE_IMPORTACION. La cadena vacía quita el corte.
 * @param {string} fecha
 * @param {Object} [options]
 * @returns {string}
 */
function setFechaCorteImportacionConfig_(fecha, options = {}) {
  const normalizada = normalizarFechaCorteImportacion_(fecha);
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.setProperty !== 'function') {
    throw new Error('PropertiesService no está disponible para guardar FECHA_CORTE_IMPORTACION.');
  }
  propService.setProperty(CONFIG_KEYS.FECHA_CORTE_IMPORTACION, normalizada);
  return normalizada;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CONFIG_KEYS,
    PREFIJOS_SERIES_IMPORTACION,
    UMBRAL_DOCUMENTOS_POR_TRAMO,
    FUENTE_ENTRADAS,
    FUENTE_ENTRADAS_POR_DEFECTO,
    normalizarFuenteEntradas_,
    getFuenteEntradasConfig_,
    setFuenteEntradasConfig_,
    normalizarFechaCorteImportacion_,
    getFechaCorteImportacionConfig_,
    setFechaCorteImportacionConfig_,
    getSpreadsheetIdConfig_,
    setSpreadsheetIdConfig_,
    getDriveFolderIdConfig_,
    setDriveFolderIdConfig_,
    resolveDatabaseSpreadsheet_,
    // Alias para compatibilidad de pruebas Node existentes
    getFuenteEntradasConfig: getFuenteEntradasConfig_,
    setFuenteEntradasConfig: setFuenteEntradasConfig_,
    getFechaCorteImportacionConfig: getFechaCorteImportacionConfig_,
    setFechaCorteImportacionConfig: setFechaCorteImportacionConfig_,
    getSpreadsheetIdConfig: getSpreadsheetIdConfig_,
    setSpreadsheetIdConfig: setSpreadsheetIdConfig_,
    getDriveFolderIdConfig: getDriveFolderIdConfig_,
    setDriveFolderIdConfig: setDriveFolderIdConfig_,
    resolveDatabaseSpreadsheet: resolveDatabaseSpreadsheet_
  };
}
