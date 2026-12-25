/**
 * STOCK-LIGHT — Test Suite T-074: Superficie segura, disparador, precarga, log y reloj
 *
 * Verifica:
 * 1. Toda función global sin `_` en `src/` cumple una de las 4 reglas de seguridad T-074.
 * 2. Caso negativo: una función global nueva con `PropertiesService` sin guarda falla el análisis.
 * 3. `instalarCopiaDiaria_` crea un único disparador con handler `copiaDiariaProgramada_`
 *    y borra cualquier disparador previo llamado `copiaDiariaProgramada`; no existe función
 *    global `copiaDiariaProgramada` en `src/` y `copiaDiariaProgramada_()` crea la copia.
 * 4. `apiLlamar` registra `[inicio] <nombreApi>` antes que `[tiempo] <nombreApi>`,
 *    y `src/ui/app.html` descarta la precarga en segundo plano a los 60 s sin reintentar.
 * 5. `MovementService.registrarAjuste` respeta `fecha_negocio`, `FichaVariedadService` respeta
 *    `options.clock`, e `ImportacionService` usa `this.reloj`.
 * 6. `docs/PUESTA_EN_MARCHA.md` documenta los pasos de T-074 en orden.
 *
 * Ejecutable: node test/t074_superficie.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const codigo = require('../src/Código');
const { PERMISOS_API } = require('../src/Seguridad');
const { FichaVariedadService } = require('../src/FichaVariedadService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { crearEntorno } = require('./helpers/mockSheets');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');

const SIDE_EFFECT_RE = /\b(SpreadsheetApp|PropertiesService|DriveApp|ScriptApp|MailApp|UrlFetchApp|CacheService|LockService|Session)\b|new\s+SheetsRepository\b/;

const ENTRY_ALLOWLIST = new Set([
  'doGet',
  'apiLlamar',
  'apiEntrar',
  'apiEstablecerPin',
  'apiEntrarConClave',
  'apiEstrenarClave',
  'apiEntrarConDispositivo',
  'apiComprobarSesion',
  'apiSalir'
]);

const ADMIN_EDITOR_LEGACY = new Set([
  'initDatabase',
  'ejecutarReconstruccionStock',
  'registrarAjusteManual',
  'testNucleoAppsScript',
  'configurarSpreadsheetId',
  'configurarDriveFolderId',
  'apiIngestarMatrizArticuloEnvase',
  'apiCambiarEnvasePredeterminado',
  'apiCargarCatalogoHistorico',
  'sembrarCatalogo',
  'apiConciliarStock',
  'crearUsuario',
  'regenerarEnlace',
  'desactivarUsuario',
  'listarUsuarios',
  'apiEjecutarPruebaAisladaInicializacion'
]);

const PURE_WHITELIST = new Set([
  // ArticuloEnvaseValidator.js / MaestroEnvasesValidator.js (getters puros)
  '_getResolveHeaderMappingAE',
  '_getParseCSVAE',
  '_getArticuloEnvaseHeaderSynonyms',
  '_getArticuloEnvaseSchemaSpec',
  '_getDiagnosticCodesAE',
  '_getDiagnosticReportClassAE',
  '_getResolveHeaderMappingME',
  '_getParseCSVME',
  '_getEnvasesHeaderSynonyms',
  '_getEnvasesSchemaSpec',
  '_getDiagnosticCodesME',
  '_getDiagnosticReportClassME',
  // BackupService.js (puras)
  'nombreCopiaSeguridad',
  'existeCopiaDiariaDeHoy',
  'seleccionarCopiasABorrar',
  // CalibreCategoria.js
  'extraerCalibreYCategoria',
  // Catalogo.js
  'cumpleFiltro',
  'explicarCombinacion',
  'clasificarCombinacion',
  // CommercialGroupResolver.js
  'normalizeCommercialText',
  // DeduplicationService.js
  'normalizeDocKey',
  'buildDocumentIdentityKey',
  'buildLineIdentityKey',
  'checkDocumentDuplicate',
  'filterBatchForOverlaps',
  // DriveService.js (solo bytes en memoria)
  'extractPdfVectorialStreams',
  // Fechas.js
  'hoyMadrid',
  'normalizarFechaNegocio',
  // Ids.js
  'nuevoId',
  // ImportSchema.js
  'normalizeHeaderName',
  'resolveHeaderMapping',
  'parseCSV',
  // InventoryEngine.js
  'buildStockKey',
  'validateMovementInput',
  'sortFifoLayers',
  'calculateAvailableStock',
  'processMovement',
  'rebuildStockFromMovements',
  // Libro.js
  'extraerConsumosFifoDeObservaciones',
  'anexarConsumosFifoAObservaciones',
  'clonarEstadoLibro',
  '_keyLibro',
  '_ordenarCapasFifo',
  '_resolverFechaNegocioMovimiento',
  '_generarIdLibro',
  '_calcularDisponibleCapas',
  'aplicarMovimiento',
  'ordenarMovimientosPorSecuencia',
  'reconstruir',
  // Normalizacion.js
  'normalizarNombre',
  'parsearNumeroEs',
  'parsearFechaDdMmYyyy',
  // NormalizedDocument.js
  'createNormalizedLine',
  'createNormalizedDocument',
  // OrdenExistencias.js
  'claveOrdenArticulo',
  'compararArticulos',
  'construirDesgloseOrdenado',
  // Reproceso.js
  'planificarReproceso',
  // importacion/ClasificadorLineas.js
  'clasificadorPrefijosPredeterminados',
  'clasificadorTieneValor',
  'clasificadorSerieCuenta',
  'clasificadorEstado',
  'clasificar',
  'clasificadorCompararNumerosTexto',
  'clasificadorCompararLineas',
  'clasificadorClaveDocumento',
  'clasificadorCompararDocumentos',
  'agruparEnDocumentos',
  'resumenImportacion',
  // importacion/CsvHispatecParser.js
  'csvNormalizarNombre',
  'csvParsearNumeroEs',
  'csvParsearFecha',
  'csvSinBom',
  'filaCabecera',
  'detectarTipo',
  'leerRegistrosCsv',
  'parsear'
]);

function listarJsRecursivo(dir) {
  let out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out = out.concat(listarJsRecursivo(full));
    else if (entry.isFile() && entry.name.endsWith('.js')) out.push(full);
  }
  return out.sort();
}

function extraerFuncionesGlobalesConCuerpo(codigoFuente) {
  const lineas = String(codigoFuente || '').split(/\r?\n/);
  const funciones = [];
  for (let i = 0; i < lineas.length; i++) {
    const m = lineas[i].match(/^function\s+([A-Za-z0-9_$]+)\s*\(/);
    if (!m) continue;
    const nombre = m[1];
    if (nombre.endsWith('_')) continue;
    let depth = 0;
    let started = false;
    const bodyLines = [];
    for (let j = i; j < lineas.length; j++) {
      bodyLines.push(lineas[j]);
      for (const ch of lineas[j]) {
        if (ch === '{') {
          depth++;
          started = true;
        } else if (ch === '}') {
          depth--;
        }
      }
      if (started && depth <= 0) break;
    }
    funciones.push({ nombre, linea: i + 1, cuerpo: bodyLines.join('\n') });
  }
  return funciones;
}

function analizarSuperficieSegura(fuentes, permisosApi) {
  const errores = [];
  for (const fuente of fuentes) {
    const fns = extraerFuncionesGlobalesConCuerpo(fuente.contenido);
    for (const fn of fns) {
      const { nombre, linea, cuerpo } = fn;
      if (ENTRY_ALLOWLIST.has(nombre)) {
        continue;
      }
      if (Object.prototype.hasOwnProperty.call(permisosApi, nombre)) {
        if (!/\bexigirSesionApi_\s*\(/.test(cuerpo)) {
          errores.push(`${fuente.archivo}:${linea} ${nombre}: está en PERMISOS_API pero no llama a exigirSesionApi_()`);
        }
        continue;
      }
      if (nombre.startsWith('admin') || ADMIN_EDITOR_LEGACY.has(nombre)) {
        if (!/\bexigirPropietario_\s*\(/.test(cuerpo)) {
          errores.push(`${fuente.archivo}:${linea} ${nombre}: función admin sin exigirPropietario_()`);
        }
        continue;
      }
      if (PURE_WHITELIST.has(nombre)) {
        if (SIDE_EFFECT_RE.test(cuerpo)) {
          errores.push(`${fuente.archivo}:${linea} ${nombre}: en lista blanca pura pero usa servicios con estado/efectos`);
        }
        continue;
      }
      errores.push(`${fuente.archivo}:${linea} ${nombre}: función global sin '_' fuera de PERMISOS_API, admin*, entrada y lista blanca pura`);
    }
  }
  return errores;
}

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     Error: ${err.message}`);
    if (err.stack) console.error(err.stack.split('\n').slice(1, 4).join('\n'));
    failed++;
  }
}

console.log('\n================================================================');
console.log(' TEST SUITE T-074 — ENDURECIMIENTO DE PRODUCCIÓN');
console.log('================================================================\n');

runTest('1. Toda función global sin "_" en src/ cumple las reglas de superficie segura', () => {
  const fuentes = listarJsRecursivo(SRC_DIR).map((f) => ({
    archivo: path.relative(SRC_DIR, f),
    contenido: fs.readFileSync(f, 'utf8')
  }));
  const errores = analizarSuperficieSegura(fuentes, PERMISOS_API);
  assert.deepStrictEqual(errores, []);
});

runTest('2. Caso negativo: una función global nueva con PropertiesService sin guarda falla el análisis', () => {
  const fuentesFalsas = [
    {
      archivo: 'Inseguro.js',
      contenido: [
        'function leerSecretoSinSesion() {',
        "  return PropertiesService.getScriptProperties().getProperty('ANTHROPIC_API_KEY');",
        '}'
      ].join('\n')
    }
  ];
  const errores = analizarSuperficieSegura(fuentesFalsas, PERMISOS_API);
  assert.strictEqual(errores.length, 1);
  assert.ok(errores[0].includes('leerSecretoSinSesion'));
});

runTest('3. copiaDiariaProgramada_ es privada, instala su disparador limpiando el antiguo y crea copia', () => {
  const entorno = crearEntorno();
  const store = { SPREADSHEET_ID: 'SS_TRIG', BACKUP_FOLDER_ID: 'CARP_TRIG' };
  const propsSvc = {
    getProperty: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setProperty: (k, v) => { store[k] = String(v); }
  };
  let copiasCreadas = 0;
  const carpeta = {
    getFiles: () => ({ hasNext: () => false, next: () => null })
  };
  const driveMock = {
    getFolderById: () => carpeta,
    getFileById: () => ({
      makeCopy: (nombre) => {
        copiasCreadas += 1;
        return { getId: () => `CP_${copiasCreadas}`, getName: () => nombre, getDateCreated: () => new Date() };
      }
    })
  };
  const triggerAntiguo = { getHandlerFunction: () => 'copiaDiariaProgramada' };
  const triggers = [triggerAntiguo];
  const scriptAppMock = {
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger: (t) => {
      const idx = triggers.indexOf(t);
      if (idx >= 0) triggers.splice(idx, 1);
    },
    newTrigger: (h) => ({
      timeBased: () => ({
        atHour: () => ({
          everyDays: () => ({
            create: () => {
              const t = { getHandlerFunction: () => h };
              triggers.push(t);
              return t;
            }
          })
        })
      })
    })
  };

  const prevGlobals = {
    Session: global.Session,
    PropertiesService: global.PropertiesService,
    DriveApp: global.DriveApp,
    ScriptApp: global.ScriptApp,
    SpreadsheetApp: global.SpreadsheetApp,
    SheetsRepository: global.SheetsRepository
  };
  global.PropertiesService = { getScriptProperties: () => propsSvc };
  global.DriveApp = driveMock;
  global.ScriptApp = scriptAppMock;
  global.SpreadsheetApp = {
    getActiveSpreadsheet: () => ({ getId: () => 'SS_TRIG', getSheetByName: () => null }),
    openById: () => ({ getId: () => 'SS_TRIG', getSheetByName: () => null })
  };
  global.SheetsRepository = function () { return entorno.repo; };

  try {
    // 3a) El instalador crea un único disparador con handler 'copiaDiariaProgramada_' y borra el antiguo
    global.Session = {
      getActiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' }),
      getEffectiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' })
    };
    const inst = codigo.adminInstalarCopiaDiaria();
    assert.strictEqual(inst.handler, 'copiaDiariaProgramada_');
    assert.strictEqual(triggers.length, 1);
    assert.strictEqual(triggers[0].getHandlerFunction(), 'copiaDiariaProgramada_');

    // 3b) No existe ninguna función global 'copiaDiariaProgramada' en src/
    const fuentes = listarJsRecursivo(SRC_DIR).map((f) => fs.readFileSync(f, 'utf8'));
    const tieneGlobalPublica = fuentes.some((src) => /^function\s+copiaDiariaProgramada\s*\(/m.test(src));
    assert.strictEqual(tieneGlobalPublica, false, 'No debe existir ninguna función global copiaDiariaProgramada en src/');
    assert.strictEqual(codigo.copiaDiariaProgramada, undefined);

    // 3c) copiaDiariaProgramada_() crea la copia con los servicios simulados
    const resTrig = codigo.copiaDiariaProgramada_();
    assert.ok(resTrig && resTrig.id, 'copiaDiariaProgramada_() debe crear la copia');
    assert.strictEqual(copiasCreadas, 1);
  } finally {
    for (const k of Object.keys(prevGlobals)) {
      if (prevGlobals[k] === undefined) delete global[k];
      else global[k] = prevGlobals[k];
    }
  }
});

runTest('4. apiLlamar registra [inicio] antes que [tiempo] y app.html descarta la precarga a los 60 s', () => {
  const logs = [];
  const origLog = console.log;
  console.log = (...args) => logs.push(args.join(' '));
  try {
    const entorno = crearEntorno();
    const { crearServicioAcceso_ } = require('../src/Seguridad');
    const prevRepo = global.SheetsRepository;
    const prevProps = global.PropertiesService;
    const prevCache = global.CacheService;
    const store = { URL_APP: 'https://script.google.com/macros/s/TEST/exec' };
    const cacheMap = new Map();
    const cacheSvc = {
      get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
      put: (k, v) => { cacheMap.set(k, String(v)); },
      remove: (k) => { cacheMap.delete(k); }
    };
    global.SheetsRepository = function () { return entorno.repo; };
    global.PropertiesService = {
      getScriptProperties: () => ({
        getProperty: (k) => (store[k] !== undefined ? store[k] : null),
        setProperty: (k, v) => { store[k] = String(v); }
      })
    };
    global.CacheService = { getScriptCache: () => cacheSvc };
    try {
      const acceso = crearServicioAcceso_({ repository: entorno.repo, almacenSesiones: cacheSvc });
      const u = acceso.crearUsuario('AdminLog', 'ADMIN');
      const token = u.enlace.split('k=')[1];
      const ses = acceso.establecerPin(token, '1234');
      codigo.apiLlamar(ses.sesion, 'apiObtenerStockActual', []);
    } finally {
      global.SheetsRepository = prevRepo;
      global.PropertiesService = prevProps;
      global.CacheService = prevCache;
    }
  } finally {
    console.log = origLog;
  }

  const idxInicio = logs.findIndex(l => l === '[inicio] apiObtenerStockActual');
  const idxTiempo = logs.findIndex(l => l.startsWith('[tiempo] apiObtenerStockActual '));
  assert.ok(idxInicio >= 0, 'Debe registrar [inicio] apiObtenerStockActual');
  assert.ok(idxTiempo > idxInicio, 'Debe registrar [tiempo] después de [inicio]');

  const appHtml = fs.readFileSync(path.join(SRC_DIR, 'ui', 'app.html'), 'utf8');
  const bloque = appHtml.slice(appHtml.indexOf('function precargarEnSegundoPlano()'), appHtml.indexOf('function comprobarCambiosEnSegundoPlano()'));
  assert.ok(bloque.includes('60000'), 'La precarga en segundo plano debe descartar a los 60 s (60000 ms)');
  assert.ok(bloque.includes('descartada = true'), 'La precarga descartada no debe guardar ni reintentar');
});

runTest('5. registrarAjuste respeta fecha_negocio, FichaVariedadService respeta clock e ImportacionService usa reloj', () => {
  const env = crearEntorno();
  const relojFijo = () => new Date('2026-11-10T18:00:00.000Z');
  const aj = env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE PRUEBA G',
    codigo_envase: 'CAJA 5KG',
    cajas: 10,
    signo: 1,
    motivo: 'RECUENTO',
    fecha_negocio: '2026-11-08'
  }, 'Ana');
  assert.strictEqual(aj.success, true);
  assert.strictEqual(env.repo.getMovimientos()[0].fecha_negocio, '2026-11-08');

  const fichaSvc = new FichaVariedadService({ repository: env.repo, clock: relojFijo });
  assert.strictEqual(fichaSvc._hoy_(), '2026-11-10');

  const impSvc = new ImportacionService({ repository: env.repo, movementService: env.movService, reloj: relojFijo });
  assert.strictEqual(impSvc._ahoraIso_(), '2026-11-10T18:00:00.000Z');
});

runTest('6. docs/PUESTA_EN_MARCHA.md incluye copia diaria, auditoría diaria, clave IA, T-073 y simulacro de restauración', () => {
  const doc = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'PUESTA_EN_MARCHA.md'), 'utf8');
  const iCopia = doc.indexOf('adminInstalarCopiaDiaria()');
  const iAud = doc.indexOf('adminInstalarAuditoriaDiaria()');
  const iClave = doc.indexOf('ANTHROPIC_API_KEY');
  const iT073 = doc.indexOf('adminExportarConfiguracion()');
  const iSim = doc.indexOf('Simulacro de restauración');
  assert.ok(iCopia > 0 && iAud > iCopia && iClave > iAud && iT073 > iClave && iSim > iT073,
    'Los pasos de puesta en marcha deben aparecer en el orden esperado');
  assert.ok(doc.includes('RESTAURAR_COPIA.md'));
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-074: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
