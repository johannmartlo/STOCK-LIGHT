/**
 * Filtra opciones inyectables de infraestructura en la frontera de la API.
 * Los parámetros de operación permanecen intactos; las dependencias solo se
 * admiten si son objetos no serializables con métodos o funciones.
 */
function _opcionesSeguras_(options) {
  if (!options || typeof options !== 'object' || Array.isArray(options)) return {};
  const infra = new Set([
    'repository', 'spreadsheet', 'spreadsheetApp', 'propertiesService', 'cacheService',
    'lockService', 'urlFetchApp', 'session', 'reloj', 'clock', 'limites',
    'agenteService', 'herramientas', 'ordenesAgente', 'catalogoService',
    'inicioService', 'fichaVariedadService', 'operacionesService', 'pendientesService',
    'cierreService', 'recetasService', 'movementService', 'descuadreService',
    'correccionService', 'inventoryEngine', 'deduplicationService', 'maestroResolver',
    'validator', 'registry', 'driveService', 'backupService', 'operationalSafetyService',
    'spreadsheetId', 'spreadsheetApp', 'scriptApp'
  ]);
  const safe = {};
  for (const [key, value] of Object.entries(options)) {
    if (!infra.has(key)) {
      safe[key] = value;
      continue;
    }
    if (key === 'reloj' || key === 'clock') {
      if (typeof value === 'function' || (value instanceof Date && !Number.isNaN(value.getTime()))) safe[key] = value;
      continue;
    }
    if (_opcionesTieneMetodo_(value)) safe[key] = value;
  }
  return safe;
}

function _opcionesTieneMetodo_(value) {
  if (typeof value === 'function') return true;
  if (!value || typeof value !== 'object' || Array.isArray(value) || value instanceof Date) return false;
  let obj = value;
  while (obj && obj !== Object.prototype) {
    for (const name of Object.getOwnPropertyNames(obj)) {
      if (name === 'constructor') continue;
      const desc = Object.getOwnPropertyDescriptor(obj, name);
      if (desc && typeof desc.value === 'function') return true;
    }
    obj = Object.getPrototypeOf(obj);
  }
  return false;
}

if (typeof module !== 'undefined' && module.exports) module.exports = { _opcionesSeguras_ };
