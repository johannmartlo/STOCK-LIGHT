/** T-061: regresiones de limpieza con datos inventados. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { crearEntorno } = require('./helpers/mockSheets');
const { SCHEMA_DEFINITIONS } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { RecetasService } = require('../src/Recetas');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { DescuadreService } = require('../src/DescuadreService');
const { OperacionesService } = require('../src/OperacionesService');
const { AgenteService } = require('../src/agente/AgenteService');
const { conContextoDePrueba_, PERMISOS_API } = require('../src/Seguridad');
const { _opcionesSeguras_ } = require('../src/OpcionesSeguras');
const Codigo = require('../src/Código');

let passed = 0;
let failed = 0;
function runTest(name, fn) {
  try { fn(); console.log(`  ✅ [PASS] ${name}`); passed++; }
  catch (err) { console.error(`  ❌ [FAIL] ${name}\n${err.stack || err}`); failed++; }
}
function csv(header, rows) { return [header, ...rows].join('\n') + '\n'; }
function cajas(n) { return `${n},000`; }
function venta({ numero, linea, articulo, envase, cajas: qty }) {
  return ['02/12/2026', `REF-AVT99-${numero}`, String(numero), `AVT99/${numero} (${linea})`,
    'CLIENTE FICTICIO', articulo, cajas(qty), String(qty), '0', '50', envase, '0', ''].join(';');
}

function crearEscenarioRecetaPendiente() {
  const env = crearEntorno();
  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true },
    { nombre: 'VARIEDAD', descripcion: 'Variedad', activo: true }
  ]);
  env.repo.saveReglasClasificacion([
    { id: 'R-TOMATE', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 1, articulo_contiene: 'TOMATE FICTICIO', activo: true },
    { id: 'R-VAR', atributo: 'VARIEDAD', valor: 'TOMATE FICTICIO', prioridad: 1, articulo_contiene: 'TOMATE FICTICIO', activo: true }
  ]);
  env.repo.saveAgrupaciones([{ agrupacion: 'COMERCIAL', orden: 1, grupo: 'TOMATE FICTICIO', filtro: 'VARIEDAD=TOMATE FICTICIO', activo: true }]);
  const catalogo = new CatalogoService({ repository: env.repo });
  const recetas = new RecetasService({ repository: env.repo, catalogoService: catalogo, movementService: env.movService, lockService: env.lockService });
  const ventasPath = path.join(__dirname, 'fixtures/csv/ventas_t007.csv');
  const header = fs.readFileSync(ventasPath, 'utf8').split(/\r?\n/)[0];
  const imp = new ImportacionService({ repository: env.repo, movementService: env.movService, catalogoService: catalogo, recetasService: recetas, lockService: env.lockService });
  const pend = new PendientesService({ repository: env.repo, movementService: env.movService, catalogoService: catalogo, recetasService: recetas, lockService: env.lockService });
  return { env, catalogo, recetas, imp, pend, header };
}

runTest('1. Reintento de dos líneas FIJO conserva LINEA y DescuadreService no las duplica', () => {
  const { env, imp, pend, header } = crearEscenarioRecetaPendiente();
  const text = csv(header, [
    venta({ numero: 610, linea: 1, articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 10 }),
    venta({ numero: 610, linea: 2, articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 6 })
  ]);
  const preview = imp.previsualizar(text);
  imp.confirmar(text, preview.hash, 'USUARIO FICTICIO');
  assert.strictEqual(env.repo.getPendientes().filter(p => p.estado === 'PENDIENTE').length, 0);
  assert.strictEqual(env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA').length, 2);
  imp.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500', destino_envase: 'CAJA 500', modo: 'FIJO', rendimiento: 1,
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }], desde: '2026-12-01'
  }, 'ADMIN FICTICIO');
  env.movService.registrarEntrada({ tipo_documento: 'ENTRADA', serie: 'REC', numero: '901', fecha_documento: '2026-12-01', entidad_nombre: 'PROVEEDOR FICTICIO' }, [
    { codigo_articulo: 'TOMATE FICTICIO GRANEL', codigo_envase: 'CAJA G', cajas: 100 }
  ], 'USUARIO FICTICIO');
  pend.reintentarPendientes('USUARIO FICTICIO');
  const origenes = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION');
  assert.strictEqual(origenes.length, 2);
  assert.ok(origenes.some(m => m.observaciones.includes(';LINEA:1;')));
  assert.ok(origenes.some(m => m.observaciones.includes(';LINEA:2;')));
  const cuadre = new (require('../src/CuadreService').CuadreService)({ repository: env.repo });
  const id = cuadre.obtenerCuadre().id_cuadre;
  cuadre.confirmarFamilia({ id_cuadre: id, familia: 'TOMATE FICTICIO', lineas: [
    { articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', deberia: 84, hay: 84 }
  ] }, 'USUARIO FICTICIO');
  const descuadres = new DescuadreService({ repository: env.repo, movementService: env.movService, lockService: env.lockService });
  const result = descuadres.analizar('2026-12-02');
  assert.strictEqual(result.confeccion.some(x => x.destino && x.destino.articulo === 'TOMATE FICTICIO 500'), false);
});

runTest('2. IMPORTACIONES respeta cabecera reordenada y repara solo filas detectadas', () => {
  const env = crearEntorno();
  const sheet = env.ss.getSheetByName('IMPORTACIONES');
  const headers = SCHEMA_DEFINITIONS.IMPORTACIONES.slice().reverse();
  sheet.rows[0] = headers.slice();
  const repo = new (require('../src/Repository').SheetsRepository)({ spreadsheet: env.ss });
  const record = { id_importacion: 'IMP-FICTICIA', estado: 'CONFIRMADA', documentos_pendientes: 2, lineas_cliente_excluido: 1, lineas_error: 0, ultimo_tramo: 'FIN', lineas_anteriores_corte: 0 };
  new MovementService({ repository: repo })._persistir({ importaciones: { records: [record] } });
  repo.appendRecords('IMPORTACIONES', [{ ...record, id_importacion: 'IMP-ANEXA' }]);
  const rows = repo.readTable('IMPORTACIONES');
  assert.strictEqual(rows[0].estado, 'CONFIRMADA');
  assert.strictEqual(rows[0].documentos_pendientes, 2);
  assert.strictEqual(rows[1].id_importacion, 'IMP-ANEXA');
  assert.strictEqual(rows[1].ultimo_tramo, 'FIN');

  const rawSheet = env.ss.getSheetByName('IMPORTACIONES');
  const freshRepo = new (require('../src/Repository').SheetsRepository)({ spreadsheet: env.ss });
  const recHeaders = rawSheet.rows[0];
  const idx = Object.fromEntries(recHeaders.map((h, i) => [h, i]));
  rawSheet.rows[1][idx.lineas_error] = 4;
  rawSheet.rows[1][idx.estado] = 2;
  rawSheet.rows[1][idx.ultimo_tramo] = 'CONFIRMADA';
  rawSheet.rows[1][idx.lineas_cliente_excluido] = 'CORTE ANTERIOR';
  const before = JSON.stringify(rawSheet.rows);
  const simulated = freshRepo.repararFilasImportaciones_(true);
  assert.strictEqual(simulated.filas_reparadas, 1);
  assert.strictEqual(JSON.stringify(rawSheet.rows), before, 'simular no escribe');
  const saved = freshRepo.repararFilasImportaciones_(false);
  assert.strictEqual(saved.filas_reparadas, 1);
  const repaired = freshRepo.readTable('IMPORTACIONES')[0];
  assert.strictEqual(repaired.estado, 'CONFIRMADA');
  assert.strictEqual(Number(repaired.lineas_cliente_excluido), 4);
  assert.strictEqual(Number(repaired.lineas_error), 2);
  assert.strictEqual(repaired.ultimo_tramo, 'CORTE ANTERIOR');
  assert.strictEqual(freshRepo.readTable('IMPORTACIONES')[1].estado, 'CONFIRMADA');

  const locks = { waited: 0, released: 0, getScriptLock() { return { waitLock: () => { this.waited++; }, releaseLock: () => { this.released++; } }; } };
  conContextoDePrueba_('ADMIN FICTICIO', 'ADMIN', () => {
    rawSheet.rows[2][idx.lineas_error] = 3;
    rawSheet.rows[2][idx.estado] = 1;
    rawSheet.rows[2][idx.ultimo_tramo] = 'CONFIRMADA';
    rawSheet.rows[2][idx.lineas_cliente_excluido] = 'OTRO CORTE';
    const beforeApiSimulation = JSON.stringify(rawSheet.rows);
    const previewApi = Codigo.adminRepararImportaciones({ simular: true }, { repository: freshRepo, lockService: locks });
    assert.strictEqual(previewApi.filas_reparadas, 1);
    assert.strictEqual(JSON.stringify(rawSheet.rows), beforeApiSimulation, 'la API tampoco escribe al simular');
    const res = Codigo.adminRepararImportaciones({ simular: false }, { repository: freshRepo, lockService: locks });
    assert.strictEqual(res.filas_reparadas, 1);
    assert.strictEqual(freshRepo.readTable('IMPORTACIONES')[1].estado, 'CONFIRMADA');
  });
  assert.strictEqual(locks.waited, 2);
  assert.strictEqual(locks.released, 2);
});

runTest('3. Origen sin envase solo acepta artículo exacto normalizado', () => {
  const imp = new ImportacionService({ repository: { getCapasFifo: () => [], getStockActual: () => [] }, movementService: {} });
  const estado = {
    capas: [
      { estado_capa: 'ACTIVA', cajas_restantes: 3, codigo_articulo: 'TOMATE ROSA I', codigo_envase: 'CAJA G', fecha_capa: '2026-12-01' },
      { estado_capa: 'ACTIVA', cajas_restantes: 4, codigo_articulo: 'TOMATE ROSA I M', codigo_envase: 'CAJA G', fecha_capa: '2026-12-01' },
      { estado_capa: 'ACTIVA', cajas_restantes: 5, codigo_articulo: 'TOMATE ROSA II', codigo_envase: 'CAJA G', fecha_capa: '2026-12-01' }
    ],
    stock: { 'TOMATE ROSA I|CAJA G': 3, 'TOMATE ROSA I M|CAJA G': 4, 'TOMATE ROSA II|CAJA G': 5 }
  };
  const found = imp._origenesDisponiblesEnEstado_(estado, { articulo: ' tomate  rosa i ', envase: '' });
  assert.deepStrictEqual(found.map(x => x.articulo), ['TOMATE ROSA I']);
});

runTest('4. Opciones JSON no inyectan infraestructura en ninguna API del despachador', () => {
  const unsafe = { lockService: {}, repository: {}, reloj: '2020-01-01', clock: '2020-01-01', propertiesService: {}, cacheService: {}, movementService: {}, limites: { maxVueltas: 90 }, desde: '2026-12-01', id: 'DOC-FICTICIO' };
  const safe = _opcionesSeguras_(unsafe);
  for (const key of ['lockService', 'repository', 'reloj', 'clock', 'propertiesService', 'cacheService', 'movementService', 'limites']) assert.strictEqual(Object.hasOwn(safe, key), false, key);
  assert.strictEqual(safe.desde, '2026-12-01');
  assert.strictEqual(safe.id, 'DOC-FICTICIO');
  const dependency = { ejecutar() {} };
  assert.strictEqual(_opcionesSeguras_({ repository: dependency }).repository, dependency);
  const publicApis = Object.keys(Codigo).filter(k => /^api[A-Z]/.test(k));
  for (const name of Object.keys(PERMISOS_API).filter(k => /^api[A-Z]/.test(k))) assert.strictEqual(typeof Codigo[name], 'function', `PERMISOS_API sin export ${name}`);
  for (const name of publicApis) assert.strictEqual(typeof Codigo[name], 'function', `API exportada no es función ${name}`);
  const source = fs.readFileSync(path.join(__dirname, '../src/Código.js'), 'utf8');
  const dispatcher = source.slice(source.indexOf('function apiLlamar('), source.indexOf('function _respuestaErrorEntrada_'));
  assert.match(dispatcher, /_opcionesSeguras_/, 'apiLlamar debe sanitizar las opciones antes de invocar cualquier api*');
  assert.match(dispatcher, /opcionesSeguras\(ultimo\)/);
  assert.match(dispatcher, /fn\.apply\(null, argumentos\)/);

  const env = crearEntorno();
  env.movService.registrarEntrada({ tipo_documento: 'ENTRADA', serie: 'REC', numero: '990', fecha_documento: '2026-12-01', entidad_nombre: 'PROVEEDOR FICTICIO' }, [
    { codigo_articulo: 'ARTICULO FICTICIO', codigo_envase: 'ENVASE FICTICIO', cajas: 4 }
  ], 'ADMIN T061');
  const cacheMap = new Map();
  const cache = { get: k => cacheMap.get(k) || null, put: (k, v) => cacheMap.set(k, v), remove: k => cacheMap.delete(k) };
  const { ServicioAcceso } = require('../src/Seguridad');
  const acceso = new ServicioAcceso({ repository: env.repo, cache, clock: () => new Date(), lock: env.lockService, urlImplementacion: 'https://test.invalid' });
  const alta = acceso.crearUsuario('ADMIN T061', 'ADMIN');
  const token = decodeURIComponent(String(alta.enlace).split('k=')[1]);
  const sesion = acceso.establecerPin(token, '1234').sesion;
  const anteriores = { SheetsRepository: global.SheetsRepository, CacheService: global.CacheService, LockService: global.LockService, SpreadsheetApp: global.SpreadsheetApp };
  let spreadsheetReads = 0;
  global.SheetsRepository = function RepositorioT061() { return env.repo; };
  global.CacheService = { getScriptCache: () => cache };
  let lockCalls = 0;
  global.LockService = { getScriptLock: () => ({ waitLock() { lockCalls++; }, releaseLock() {} }) };
  global.SpreadsheetApp = { openById() { spreadsheetReads++; throw new Error('No debe abrir una hoja inyectada'); } };
  try {
    const capa = env.repo.getCapasFifo()[0];
    const params = { id_capa: capa.id_capa, signo: 1, cajas: 1, motivo: 'RECUENTO', fecha: '2026-12-02' };
    const baseAntes = Number(env.repo.getStockActual()[0].cajas_actuales);
    const rBase = Codigo.apiLlamar(sesion, 'apiRegistrarAjustePartida', [params, {}]);
    const baseDelta = Number(env.repo.getStockActual()[0].cajas_actuales) - baseAntes;
    const ataqueAntes = Number(env.repo.getStockActual()[0].cajas_actuales);
    const rAtaque = Codigo.apiLlamar(sesion, 'apiRegistrarAjustePartida', [params, unsafe]);
    const ataqueDelta = Number(env.repo.getStockActual()[0].cajas_actuales) - ataqueAntes;
    assert.strictEqual(ataqueDelta, baseDelta, 'el options JSON no cambia el efecto de la API de escritura');
    const fiabilidadBase = Codigo.apiLlamar(sesion, 'apiObtenerFiabilidad', [{ dias: 1 }, {}]);
    const fiabilidadAtaque = Codigo.apiLlamar(sesion, 'apiObtenerFiabilidad', [{ dias: 1 }, unsafe]);
    assert.deepStrictEqual(fiabilidadAtaque, fiabilidadBase, 'apiObtenerFiabilidad también pasa por la limpieza de apiLlamar');
    env.repo.appendCuadreLineas({ id_linea_cuadre: 'LINEA-T061-FICTICIA', causa: '', nota_causa: '' });
    const explicarArgs = ['LINEA-T061-FICTICIA', 'ERROR_CARGA', 'nota ficticia'];
    const explicarBase = Codigo.apiLlamar(sesion, 'apiExplicarDiferencia', explicarArgs.concat([{}]));
    const explicarAtaque = Codigo.apiLlamar(sesion, 'apiExplicarDiferencia', explicarArgs.concat([unsafe]));
    assert.deepStrictEqual(explicarAtaque, explicarBase, 'apiExplicarDiferencia también pasa por la limpieza de apiLlamar');
    assert.strictEqual(lockCalls, 4, 'las escrituras usan el LockService global');
    assert.strictEqual(spreadsheetReads, 0);
  } finally {
    global.SheetsRepository = anteriores.SheetsRepository;
    global.CacheService = anteriores.CacheService;
    global.LockService = anteriores.LockService;
    global.SpreadsheetApp = anteriores.SpreadsheetApp;
  }
});

runTest('5. Búsqueda distingue «moresco gg» de «moresco g» y conserva cliente/documento', () => {
  const capas = [
    { id_capa: 'CAPA-GG', estado_capa: 'ACTIVA', cajas_restantes: 10, codigo_articulo: 'TOMATE MORESCO I GG', codigo_envase: 'CAJA FICTICIA', proveedor: 'PROVEEDOR FICTICIO', fecha_capa: '2026-12-01' },
    { id_capa: 'CAPA-G', estado_capa: 'ACTIVA', cajas_restantes: 8, codigo_articulo: 'TOMATE MORESCO I G', codigo_envase: 'CAJA FICTICIA', proveedor: 'PROVEEDOR FICTICIO', fecha_capa: '2026-12-01' }
  ];
  const repo = {
    getCapasFifo: () => capas, getStockActual: () => capas.map(c => ({ codigo_articulo: c.codigo_articulo, codigo_envase: c.codigo_envase, cajas_actuales: c.cajas_restantes })),
    getDocumentos: () => [{ id_documento: 'DOC-FICTICIO', serie: 'AVT99', numero: '7712', entidad_nombre: 'MERCADO MORESCO FICTICIO', fecha_documento: '2026-12-01' }],
    getParteLineas: () => [], getReprocesos: () => [], getReprocesoLineas: () => []
  };
  const catalogo = { clasificar: () => ({ cajones: { COMERCIAL: { grupo: 'TOMATE MORESCO' } } }) };
  const ops = new OperacionesService({ repository: repo, movementService: {}, catalogoService: catalogo });
  const gg = ops.buscar('moresco gg');
  const ggReverse = ops.buscar('gg moresco');
  const g = ops.buscar('moresco g');
  const prefijo = ops.buscar('mor');
  const prefijoReordenado = ops.buscar('gg mor');
  assert.deepStrictEqual(gg.calibres.map(c => c.calibre), ['GG']);
  assert.deepStrictEqual(ggReverse.calibres.map(c => c.calibre), ['GG']);
  assert.deepStrictEqual(g.calibres.map(c => c.calibre), ['G']);
  assert.deepStrictEqual(prefijo.calibres.map(c => c.calibre).sort(), ['G', 'GG']);
  assert.deepStrictEqual(prefijoReordenado.calibres.map(c => c.calibre), ['GG']);
  assert.deepStrictEqual(gg.variedades[0].calibres.map(c => c.calibre), ['GG']);
  assert.strictEqual(gg.variedades[0].cajas, 10);
  assert.strictEqual(g.variedades[0].cajas, 8);
  assert.ok(gg.partidas.every(p => /\bGG\b/.test(p.articulo)));
  assert.ok(g.partidas.every(p => /\bG\b/.test(p.articulo) && !/\bGG\b/.test(p.articulo)));
  assert.ok(ops.buscar('MERCADO MORESCO').albaranes.some(d => d.numero === '7712'));
  assert.ok(ops.buscar('771').albaranes.some(d => d.numero === '7712'), 'el documento mantiene coincidencia parcial');
  assert.ok(ops.buscar('PROVEEDOR FICTICIO').partidas.length > 0);
});

runTest('6. Progreso del asistente queda aislado por usuario', () => {
  const cacheMap = new Map();
  const cache = { get: k => cacheMap.get(k) || null, put: (k, v) => cacheMap.set(k, v) };
  const svc = new AgenteService({ repository: {}, cacheService: cache, reloj: () => new Date('2026-12-02T10:00:00Z') });
  conContextoDePrueba_('USUARIO A', 'ADMIN', () => svc._guardarProgreso_('ID-FICTICIO', 'pensando', 'paso A'));
  const vistoA = conContextoDePrueba_('USUARIO A', 'ADMIN', () => svc.obtenerProgreso('ID-FICTICIO'));
  const vistoB = conContextoDePrueba_('USUARIO B', 'ADMIN', () => svc.obtenerProgreso('ID-FICTICIO'));
  assert.strictEqual(vistoA.paso, 'paso A');
  assert.strictEqual(vistoB.estado, 'sin_datos');
  const vistoPorApi = conContextoDePrueba_('USUARIO B', 'ADMIN', () => Codigo.apiProgresoAgente('ID-FICTICIO', { cacheService: cache }));
  assert.strictEqual(vistoPorApi.estado, 'sin_datos');
});

console.log(`\nResultado T-061: ${passed} superadas, ${failed} fallidas.`);
if (failed > 0) process.exitCode = 1;
