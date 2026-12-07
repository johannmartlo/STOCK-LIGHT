/**
 * STOCK-LIGHT — Suite de pruebas T-063:
 * Cierre de 3 pasos, Resumen de la noche, Inicio premium, Descartar líneas de cuadre e Importar.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno: crearEntornoMock } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { RecetasService } = require('../src/Recetas');
const { CierreService, CIERRE_PASOS_ } = require('../src/CierreService');
const { ResumenNocheService, calcularResumenNochePuro_ } = require('../src/ResumenNocheService');
const { InicioService } = require('../src/InicioService');
const { CuadreService } = require('../src/CuadreService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { PERMISOS_API, conContextoDePrueba_ } = require('../src/Seguridad');
const Codigo = require('../src/Código');

const SRC_DIR = path.join(__dirname, '..', 'src');
const UI_DIR = path.join(SRC_DIR, 'ui');

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     ${err.stack || err.message}`);
    failed++;
  }
}

function crearPrng(semilla) {
  let s = (Number(semilla) || 1) >>> 0;
  return function next() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function crearEntorno(fechaReloj = '2026-12-03T21:00:00.000Z') {
  const { ss } = crearEntornoMock();
  const lockService = { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) };
  const repo = new SheetsRepository({ spreadsheet: ss });
  repo.provisionDatabase();

  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R-SEG-TOMATE', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R-FAM-SOLAR', atributo: 'FAMILIA', valor: 'SOLAR', prioridad: 20, articulo_contiene: 'SOLAR', activo: true }
  ]);
  repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', grupo: 'SOLAR', orden: 1, filtro: 'FAMILIA=SOLAR', color: '#4FA37C', dias_aviso: 4, activo: true },
    { agrupacion: 'COMERCIAL', grupo: 'LUNAR', orden: 2, filtro: 'FAMILIA=LUNAR', color: '#F2553D', dias_aviso: '', activo: true }
  ]);

  const catalogo = new CatalogoService({ repository: repo });

  const reloj = () => new Date(fechaReloj);
  const movService = new MovementService({ repository: repo, lockService });
  const recetas = new RecetasService({ repository: repo, catalogoService: catalogo, movementService: movService, lockService, reloj });
  const cierreService = new CierreService({ repository: repo, movementService: movService, catalogoService: catalogo, recetasService: recetas, lockService, reloj });
  const resumenService = new ResumenNocheService({ repository: repo, catalogoService: catalogo, reloj });
  const inicioService = new InicioService({ repository: repo, catalogoService: catalogo, reloj });
  const cuadreService = new CuadreService({ repository: repo, movementService: movService, catalogoService: catalogo, reloj });
  const impService = new ImportacionService({ repository: repo, movementService: movService, catalogoService: catalogo, recetasService: recetas, lockService, fuenteEntradas: 'RECEPCIONES', reloj });
  const loteService = new ImportacionLoteService({ repository: repo, movementService: movService, catalogoService: catalogo, recetasService: recetas, lockService, fuenteEntradas: 'RECEPCIONES', reloj });

  return { ss, repo, lockService, catalogo, reloj, movService, recetas, cierreService, resumenService, inicioService, cuadreService, impService, loteService };
}

const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'csv');
const HEADER_RECEPCIONES = 'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad';
const HEADER_VENTAS = fs.readFileSync(path.join(FIXTURE_DIR, 'ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];
let entradaSeq = 0;

function entradaFicticia(env, { codigo_articulo, codigo_envase, cajas, fecha = '2026-12-01' }, usuario = 'Ana') {
  entradaSeq++;
  return env.movService.registrarEntrada({
    id_documento: `DOC-ENT-T063-${entradaSeq}`,
    tipo_documento: 'COMPRA',
    serie: 'ACT99',
    numero: String(80000 + entradaSeq),
    fecha_documento: fecha,
    entidad_nombre: 'PROVEEDOR FICTICIO',
    origen_dato: 'CSV'
  }, [{
    codigo_articulo,
    codigo_envase,
    cajas
  }], usuario);
}

function csvVentas(filas) {
  return [HEADER_VENTAS].concat(filas.map(f => {
    const serie = f.serie || 'AVT99';
    const num = String(f.numero);
    const linea = f.linea || 1;
    const cj = String(f.cajas);
    return [
      f.fecha, `REF-${serie}-${num}`, num, `${serie}/${num} (${linea})`,
      f.cliente || 'CLIENTE FICTICIO', f.articulo, `${cj},000`, cj, '0', '50,000', f.envase, '0', ''
    ].join(';');
  })).join('\n');
}

function csvRecepciones(filas) {
  return [HEADER_RECEPCIONES].concat(filas.map(f => {
    const serie = f.serie || 'REC';
    const num = String(f.numero);
    return [
      'ALMACEN FICTICIO', f.fecha, `${serie}/${num} (1)`,
      f.articulo, f.envase, `${f.cajas},000`,
      f.proveedor || 'PROVEEDOR FICTICIO', `LOTE-${num}`, '0'
    ].join(';');
  })).join('\n');
}

function cargarSLAppVm() {
  const appHtml = fs.readFileSync(path.join(UI_DIR, 'app.html'), 'utf8');
  const m = appHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], 'app.html debe tener bloque <script>');
  const win = {
    innerWidth: 1280,
    addEventListener() {},
    removeEventListener() {}
  };
  const doc = {
    readyState: 'complete',
    body: { classList: { toggle() {}, contains() { return false; } } },
    getElementById: () => null,
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const sandbox = {
    window: win, document: doc, navigator: { onLine: true },
    setTimeout, clearTimeout, Date, Math, Number, String, Object, Array, Set, Map, JSON, Promise, console, Intl
  };
  vm.createContext(sandbox);
  vm.runInContext(m[1], sandbox);
  return win.SLApp;
}

console.log('\n================================================================');
console.log(' TEST SUITE T-063 — CIERRE 3 PASOS, RESUMEN E INICIO PREMIUM');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Aceptación 1: Cierre de 3 pasos + compatibilidad 6 pasos
// ---------------------------------------------------------------------------
runTest('1. Cierre: 3 pasos (importar, resumen, parte); importar exige rec+ven; resumen no bloquea por deudas; legado 6 pasos OK', () => {
  const env = crearEntorno('2026-12-03T21:00:00.000Z');
  const fecha = '2026-12-03';

  assert.deepStrictEqual(CIERRE_PASOS_.map(p => p.clave), ['importar', 'resumen', 'parte']);

  // Día vacío
  const c0 = env.cierreService.obtenerCierre(fecha);
  assert.strictEqual(c0.pasos.length, 3);
  assert.deepStrictEqual(c0.pasos.map(p => p.clave), ['importar', 'resumen', 'parte']);
  assert.strictEqual(c0.pasos[0].estado, 'PENDIENTE');
  assert.strictEqual(c0.hechos, 0);

  // Solo recepciones → importar sigue PENDIENTE
  env.repo.appendImportaciones([{
    id_importacion: 'IMP-REC-1', fecha_hora: '2026-12-03T18:00:00.000Z',
    usuario: 'Ana', tipo_csv: 'RECEPCIONES', estado: 'CONFIRMADA', documentos_nuevos: 2
  }]);
  const cSoloRec = env.cierreService.obtenerCierre(fecha);
  assert.strictEqual(cSoloRec.pasos[0].estado, 'PENDIENTE', 'Con solo recepciones, importar sigue PENDIENTE');

  // Añadimos ventas → importar pasa a HECHO
  env.repo.appendImportaciones([{
    id_importacion: 'IMP-VEN-1', fecha_hora: '2026-12-03T18:05:00.000Z',
    usuario: 'Ana', tipo_csv: 'VENTAS', estado: 'CONFIRMADA', documentos_nuevos: 3
  }]);
  const cAmbos = env.cierreService.obtenerCierre(fecha);
  assert.strictEqual(cAmbos.pasos[0].estado, 'HECHO', 'Con recepciones y ventas, importar es HECHO');
  assert.strictEqual(cAmbos.hechos, 1);
  assert.strictEqual(cAmbos.siguiente, 2);

  // Con una deuda abierta en CONFECCIONES_PENDIENTES, marcar «resumen» NO se bloquea
  env.repo.appendConfeccionesPendientes([{
    id: 'DEUDA-T63-1', fecha, destino_articulo: 'TOMATE FICTICIO EPS', destino_envase: 'EPS 104',
    cajas: 12, id_receta: '', documento_ref: 'AVT99/1', estado: 'DEUDA',
    resuelta_por: '', resuelta_en: '', ids_movimientos: '', nota: 'LINEA:1'
  }]);
  const marcaRes = env.cierreService.marcarPaso(fecha, 'resumen', 'HECHO', 'Ana');
  assert.strictEqual(marcaRes.success, true);
  const cRev = env.cierreService.obtenerCierre(fecha);
  assert.strictEqual(cRev.pasos[1].estado, 'HECHO', 'resumen pasa a HECHO aunque haya deudas abiertas');
  assert.strictEqual(cRev.hechos, 2);

  // Cierre antiguo de 6 pasos con parte enviado → se lee sin error y cuenta como cerrado
  env.repo.appendCierreDia({ fecha: '2026-11-28', paso: 'recepciones', estado: 'SALTADO', usuario: 'Ana', hora: '19:00', nota: '' });
  env.repo.appendCierreDia({ fecha: '2026-11-28', paso: 'cambios', estado: 'HECHO', usuario: 'Ana', hora: '19:15', nota: '' });
  env.repo.appendCierreDia({ fecha: '2026-11-28', paso: 'parte', estado: 'HECHO', usuario: 'Ana', hora: '21:00', nota: '' });
  const cAntiguo = env.cierreService.obtenerCierre('2026-11-28');
  assert.strictEqual(cAntiguo.pasos.length, 3);
  assert.strictEqual(cAntiguo.hechos, 3);
  assert.strictEqual(cAntiguo.cerrado, true);
});

// ---------------------------------------------------------------------------
// 2. Aceptación 2a: Resumen de la noche — escenario real completo
// ---------------------------------------------------------------------------
runTest('2a. ResumenNocheService: escenario con FIJO, PREGUNTAR, cascada, deuda abierta y deuda saldada cumple invariantes', () => {
  const RealDate = global.Date;
  class RelojFijoDate extends RealDate {
    constructor(...args) {
      super(...(args.length === 0 ? ['2026-12-03T21:00:00.000Z'] : args));
    }
    static now() {
      return RealDate.parse('2026-12-03T21:00:00.000Z');
    }
  }
  global.Date = RelojFijoDate;
  try {
  const env = crearEntorno('2026-12-03T21:00:00.000Z');
  const fecha = '2026-12-03';

  // Recetas: FIJO (rend 2), PREGUNTAR (rend 1), y cascada C -> B -> A
  env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO EPS', destino_envase: 'EPS 104', modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'MADERA', prioridad: 1 }],
    rendimiento: 2, desde: '2026-12-01'
  }, 'Admin');
  env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO PREG', destino_envase: 'EPS 106', modo: 'PREGUNTAR',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'MADERA', prioridad: 1 }],
    rendimiento: 1, desde: '2026-12-01'
  }, 'Admin');
  env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO CASC B', destino_envase: 'CAJA B', modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO CASC A', envase: 'CAJA A', prioridad: 1 }],
    rendimiento: 1, desde: '2026-12-01'
  }, 'Admin');
  env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO CASC C', destino_envase: 'CAJA C', modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO CASC B', envase: 'CAJA B', prioridad: 1 }],
    rendimiento: 1, desde: '2026-12-01'
  }, 'Admin');

  // Stock inicial / entradas para cubrir FIJO (20), PREGUNTAR (10) y cascada (15), dejando deuda abierta en SIN RECETA (8)
  const recCsv = csvRecepciones([
    { fecha: '03/12/2026', numero: 1, articulo: 'TOMATE FICTICIO GRANEL', envase: 'MADERA', cajas: 50 },
    { fecha: '03/12/2026', numero: 2, articulo: 'TOMATE FICTICIO CASC A', envase: 'CAJA A', cajas: 20 }
  ]);
  // Primero creamos una deuda previa de hace 2 días que hoy se saldará con entrada
  env.repo.appendConfeccionesPendientes([{
    id: 'DEUDA-PREVIA', fecha: '2026-12-01', destino_articulo: 'TOMATE FICTICIO SALDABLE', destino_envase: 'CAJA S',
    cajas: 5, id_receta: '', documento_ref: 'AVT99/50', estado: 'DEUDA',
    resuelta_por: '', resuelta_en: '', ids_movimientos: '', nota: 'LINEA:1'
  }]);
  const recSalda = csvRecepciones([
    { fecha: '03/12/2026', numero: 3, articulo: 'TOMATE FICTICIO SALDABLE', envase: 'CAJA S', cajas: 10 }
  ]);
  const venCsv = csvVentas([
    { numero: 101, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO EPS', envase: 'EPS 104', cajas: 20 },
    { numero: 102, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO PREG', envase: 'EPS 106', cajas: 10 },
    { numero: 103, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO CASC C', envase: 'CAJA C', cajas: 15 },
    { numero: 104, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO DEUDA', envase: 'CAJA D', cajas: 8 }
  ]);

  const prev = env.loteService.previsualizar([recCsv, recSalda, venCsv]);
  const conf = env.loteService.confirmar([recCsv, recSalda, venCsv], prev.hash_lote, 'Ana');
  assert.strictEqual(conf.success, true);

  const resumen = env.resumenService.resumen(fecha);

  // Invariante 1: cajas deducidas === suma de movimientos CONFECCION del día
  const movsConfDia = env.repo.getMovimientos().filter(m =>
    m && String(m.estado).toUpperCase() === 'CONFIRMADO'
    && String(m.motivo_ajuste).toUpperCase() === 'CONFECCION'
    && String(m.fecha_negocio).slice(0, 10) === fecha
  );
  const sumaMovsConf = movsConfDia.reduce((acc, m) => acc + Math.abs(Number(m.cajas || 0)), 0);
  const sumaResumenConf = resumen.deducido.reduce((acc, d) => acc + Number(d.cajas_destino || 0), 0);
  assert.strictEqual(sumaResumenConf, sumaMovsConf, 'Invariante confecciones: resumen === suma CONFECCION del día');
  assert.strictEqual(resumen.total_cajas_deducidas, sumaMovsConf);
  assert.ok(sumaMovsConf >= 45, `Debe incluir FIJO (20) + PREGUNTAR (10) + cascada B/C (30), obtenido ${sumaMovsConf}`);

  // Invariante 2: deudas abiertas === suma de CONFECCIONES_PENDIENTES en DEUDA
  const deudasHoja = env.repo.getConfeccionesPendientes().filter(d => String(d.estado || '').toUpperCase() === 'DEUDA');
  const sumaDeudasHoja = deudasHoja.reduce((acc, d) => acc + Math.abs(Number(d.cajas || 0)), 0);
  const sumaDeudasResumen = resumen.deudas.abiertas.reduce((acc, d) => acc + Number(d.cajas || 0), 0);
  assert.strictEqual(sumaDeudasResumen, sumaDeudasHoja, 'Invariante deudas: resumen === suma DEUDA en hoja');
  assert.strictEqual(resumen.deudas.total_cajas_abiertas, 8);
  assert.strictEqual(resumen.deudas.saldadas_hoy.length, 1, 'Debe registrar la deuda saldada hoy');
  assert.strictEqual(resumen.estado, 'CON_AVISOS', 'Con deuda abierta el estado es CON_AVISOS');
  } finally {
    global.Date = RealDate;
  }
});

// ---------------------------------------------------------------------------
// 3. Aceptación 2b: 25 semillas aleatorias cumpliendo siempre ambos invariantes
// ---------------------------------------------------------------------------
runTest('2b. ResumenNocheService: invariantes en 25 semillas aleatorias (reutilizando PRNG determinista de T-062)', () => {
  for (let seed = 1; seed <= 25; seed++) {
    const rng = crearPrng(seed * 7919);
    const env = crearEntorno('2026-12-03T21:00:00.000Z');
    const fecha = '2026-12-03';

    env.recetas.guardar({
      destino_articulo: 'TOMATE FICTICIO CONF1', destino_envase: 'EPS 104', modo: 'FIJO',
      origenes: [{ articulo: 'TOMATE FICTICIO GR1', envase: 'MADERA', prioridad: 1 }],
      rendimiento: randInt(rng, 1, 2), desde: '2026-12-01'
    }, 'Admin');
    env.recetas.guardar({
      destino_articulo: 'TOMATE FICTICIO CONF2', destino_envase: 'EPS 106', modo: 'PREGUNTAR',
      origenes: [{ articulo: 'TOMATE FICTICIO GR1', envase: 'MADERA', prioridad: 1 }],
      rendimiento: 1, desde: '2026-12-01'
    }, 'Admin');

    const cGr1 = randInt(rng, 5, 40);
    const cV1 = randInt(rng, 2, 30);
    const cV2 = randInt(rng, 2, 20);
    const cSinRec = randInt(rng, 0, 10);

    const recCsv = csvRecepciones([
      { fecha: '03/12/2026', numero: seed * 10 + 1, articulo: 'TOMATE FICTICIO GR1', envase: 'MADERA', cajas: cGr1 }
    ]);
    const filasVen = [
      { numero: seed * 10 + 2, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO CONF1', envase: 'EPS 104', cajas: cV1 },
      { numero: seed * 10 + 3, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO CONF2', envase: 'EPS 106', cajas: cV2 }
    ];
    if (cSinRec > 0) {
      filasVen.push({ numero: seed * 10 + 4, fecha: '03/12/2026', articulo: 'TOMATE FICTICIO EXTRA', envase: 'CAJA X', cajas: cSinRec });
    }
    const venCsv = csvVentas(filasVen);
    const prev = env.loteService.previsualizar([recCsv, venCsv]);
    const conf = env.loteService.confirmar([recCsv, venCsv], prev.hash_lote, 'Ana');
    assert.strictEqual(conf.success, true, `Semilla ${seed}: importación falló`);

    const resumen = env.resumenService.resumen(fecha);
    const movsConf = env.repo.getMovimientos().filter(m =>
      m && String(m.estado).toUpperCase() === 'CONFIRMADO'
      && String(m.motivo_ajuste).toUpperCase() === 'CONFECCION'
      && String(m.fecha_negocio).slice(0, 10) === fecha
    );
    const sumaConfMov = movsConf.reduce((s, m) => s + Math.abs(Number(m.cajas || 0)), 0);
    const sumaConfRes = resumen.deducido.reduce((s, d) => s + Number(d.cajas_destino || 0), 0);
    assert.strictEqual(sumaConfRes, sumaConfMov, `Semilla ${seed}: confecciones ${sumaConfRes} !== ${sumaConfMov}`);

    const deudasHoja = env.repo.getConfeccionesPendientes().filter(d => String(d.estado || '').toUpperCase() === 'DEUDA');
    const sumaDeudaHoja = deudasHoja.reduce((s, d) => s + Math.abs(Number(d.cajas || 0)), 0);
    const sumaDeudaRes = resumen.deudas.abiertas.reduce((s, d) => s + Number(d.cajas || 0), 0);
    assert.strictEqual(sumaDeudaRes, sumaDeudaHoja, `Semilla ${seed}: deudas ${sumaDeudaRes} !== ${sumaDeudaHoja}`);
  }
});

// ---------------------------------------------------------------------------
// 4. Aceptación 3: InicioService — partida más antigua por variedad y calibre·envase, límite 3 vs 4 días, Ayer separa confección de ajustes
// ---------------------------------------------------------------------------
runTest('3. InicioService: fecha más antigua por variedad y calibre·envase; límite 3 días NO / 4 días SÍ; Ayer separa confección de ajustes', () => {
  const env = crearEntorno('2026-12-05T10:00:00.000Z');
  // 2026-12-05 - 3 días = 2026-12-02 (NO vieja); 2026-12-05 - 4 días = 2026-12-01 (SÍ vieja)
  entradaFicticia(env, { codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: 'CAJA M', cajas: 20, fecha: '2026-12-02' });
  entradaFicticia(env, { codigo_articulo: 'TOMATE FICTICIO SOLAR I GG', codigo_envase: 'CAJA M', cajas: 15, fecha: '2026-12-04' });

  const inicio3 = env.inicioService.obtenerInicio({ hoy: '2026-12-05', sinCache: true });
  const v3 = inicio3.variedades.find(v => v.grupo === 'SOLAR');
  assert.ok(v3, 'Debe existir variedad SOLAR');
  assert.strictEqual(v3.fecha_mas_antigua, '2026-12-02');
  assert.strictEqual(v3.dias, 3);
  assert.strictEqual(v3.aviso_antiguedad, false, '3 días NO debe marcarse como vieja (umbral 4)');
  assert.strictEqual(inicio3.partidas_viejas_count, 0);

  const lineaG = v3.desglose_envases.find(l => l.articulo === 'TOMATE FICTICIO SOLAR I G');
  const lineaGG = v3.desglose_envases.find(l => l.articulo === 'TOMATE FICTICIO SOLAR I GG');
  assert.strictEqual(lineaG.fecha_mas_antigua, '2026-12-02');
  assert.strictEqual(lineaGG.fecha_mas_antigua, '2026-12-04');

  // Al día siguiente (hoy = 2026-12-06): 2026-12-02 tiene 4 días -> SÍ vieja
  const inicio4 = env.inicioService.obtenerInicio({ hoy: '2026-12-06', sinCache: true });
  const v4 = inicio4.variedades.find(v => v.grupo === 'SOLAR');
  assert.strictEqual(v4.dias, 4);
  assert.strictEqual(v4.aviso_antiguedad, true, '4 días SÍ debe marcarse como vieja');
  assert.strictEqual(inicio4.partidas_viejas_count, 1);

  // «Ayer» (día de operación de los ajustes) con CONFECCION (+12), A_CONFECCION (-6) y RECUENTO (+3) -> confeccion = 12, ajustes = 3
  env.movService.registrarAjuste({ codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: 'CAJA M', cajas: 12, signo: 1, motivo: 'CONFECCION' }, 'Ana');
  env.movService.registrarAjuste({ codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: 'CAJA M', cajas: 6, signo: -1, motivo: 'A_CONFECCION' }, 'Ana');
  env.movService.registrarAjuste({ codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: 'CAJA M', cajas: 3, signo: 1, motivo: 'RECUENTO' }, 'Ana');
  const ultMov = env.repo.getMovimientos().slice(-1)[0];
  const diaAjuste = String(ultMov.fecha_negocio || ultMov.fecha_hora || '').slice(0, 10);
  const dtManana = new Date(`${diaAjuste}T12:00:00Z`);
  dtManana.setUTCDate(dtManana.getUTCDate() + 1);
  const hoySiguiente = dtManana.toISOString().slice(0, 10);

  const inicioAyer = env.inicioService.obtenerInicio({ hoy: hoySiguiente, sinCache: true });
  assert.strictEqual(inicioAyer.resumen_ayer.fecha, diaAjuste);
  assert.strictEqual(inicioAyer.resumen_ayer.confeccion, 12, 'Ayer debe separar confección (12)');
  assert.strictEqual(inicioAyer.resumen_ayer.ajustes, 3, 'Ayer debe separar ajustes (3, sin CONFECCION ni A_CONFECCION)');
});

// ---------------------------------------------------------------------------
// 5. Aceptación 4: CuadreService.descartarLineas — DESCARTADA, 0 movimientos, consistente, idempotente
// ---------------------------------------------------------------------------
runTest('4. Descartar: descartarLineas deja DESCARTADA, 0 movimientos, consistente e idempotente', () => {
  const env = crearEntorno('2026-12-03T21:00:00.000Z');
  entradaFicticia(env, { codigo_articulo: 'TOMATE FICTICIO A', codigo_envase: 'CAJA M', cajas: 30, fecha: '2026-12-02' });
  const movsAntes = env.repo.getMovimientos().length;

  env.repo.appendCuadreLineas([
    { id_linea_cuadre: 'CLN-1', id_cuadre: 'C1', fecha: '2026-12-02', familia: 'SOLAR', articulo: 'TOMATE FICTICIO A', envase: 'CAJA M', deberia: 30, hay: 25, diferencia: -5, estado_revision: 'PENDIENTE' },
    { id_linea_cuadre: 'CLN-2', id_cuadre: 'C1', fecha: '2026-12-02', familia: 'SOLAR', articulo: 'TOMATE FICTICIO B', envase: 'CAJA M', deberia: 10, hay: 12, diferencia: 2, estado_revision: 'PENDIENTE' },
    { id_linea_cuadre: 'CLN-3', id_cuadre: 'C2', fecha: '2026-12-03', familia: 'SOLAR', articulo: 'TOMATE FICTICIO A', envase: 'CAJA M', deberia: 30, hay: 28, diferencia: -2, estado_revision: 'PENDIENTE' }
  ]);

  const r1 = env.cuadreService.descartarLineas('2026-12-02', 'Cuadre de cabeza 02/12', 'Admin');
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r1.descartadas, 2);
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes, 'No debe crear ningún movimiento de stock');
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true, 'comprobarConsistencia() debe seguir true');

  const lineas = env.repo.getCuadreLineas();
  assert.strictEqual(lineas.find(l => l.id_linea_cuadre === 'CLN-1').estado_revision, 'DESCARTADA');
  assert.strictEqual(lineas.find(l => l.id_linea_cuadre === 'CLN-1').nota_causa, 'Cuadre de cabeza 02/12');
  assert.strictEqual(lineas.find(l => l.id_linea_cuadre === 'CLN-2').estado_revision, 'DESCARTADA');
  assert.strictEqual(lineas.find(l => l.id_linea_cuadre === 'CLN-3').estado_revision, 'PENDIENTE', 'Otra fecha no se toca');

  // Repetir es idempotente
  const r2 = env.cuadreService.descartarLineas('2026-12-02', 'Otra nota', 'Admin');
  assert.strictEqual(r2.descartadas, 0);
  assert.strictEqual(r2.ya_descartadas, 2);
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes);
});

// ---------------------------------------------------------------------------
// 6. Aceptación 5: Seguridad — sin sesión y roles
// ---------------------------------------------------------------------------
runTest('5. Seguridad: apiResumenNoche y apiDescartarLineasCuadre sin sesión -> Acceso no autorizado; ENCARGADO -> reservada al administrador', () => {
  const env = crearEntorno();
  assert.strictEqual(PERMISOS_API.apiResumenNoche, 'CONSULTA');
  assert.strictEqual(PERMISOS_API.apiDescartarLineasCuadre, 'ADMIN');

  assert.throws(() => Codigo.apiResumenNoche('2026-12-03', { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => Codigo.apiDescartarLineasCuadre('2026-12-02', 'nota', { repository: env.repo }), /Acceso no autorizado/);

  assert.throws(
    () => conContextoDePrueba_('Encargado', 'ENCARGADO', () =>
      Codigo.apiDescartarLineasCuadre('2026-12-02', 'nota', { repository: env.repo })
    ),
    /reservada al administrador/i
  );

  // Con CONSULTA, apiResumenNoche funciona; con ADMIN, apiDescartarLineasCuadre funciona
  const rn = conContextoDePrueba_('Consulta', 'CONSULTA', () =>
    Codigo.apiResumenNoche('2026-12-03', { repository: env.repo, catalogoService: env.catalogo })
  );
  assert.strictEqual(rn.fecha, '2026-12-03');
  const desc = conContextoDePrueba_('Admin', 'ADMIN', () =>
    Codigo.apiDescartarLineasCuadre('2026-12-02', 'nota', { repository: env.repo })
  );
  assert.strictEqual(desc.ok, true);
});

// ---------------------------------------------------------------------------
// 7. Aceptación 6: Importar — suma dos archivos y escapa XSS/HTML del CSV
// ---------------------------------------------------------------------------
runTest('6. Importar: resumen de dos archivos suma entradas y salidas; escapa <b> y <img onerror> sin insertar HTML crudo', () => {
  const SLApp = cargarSLAppVm();

  // Suma de dos archivos (recepciones + ventas) con contadores T-062
  const respLote = {
    success: true,
    cajas_csv: 150,
    cajas_con_deuda: 8,
    deudas_saldadas: 5,
    importados: [
      {
        indice: 0, tipoCsv: 'RECEPCIONES',
        resultado: {
          documentos: [{ estado: 'NUEVO', estadoProceso: 'CONFIRMADO', tipoDoc: 'COMPRA', fecha: '2026-12-02', cajasAplicadas: 100 }]
        }
      },
      {
        indice: 1, tipoCsv: 'VENTAS',
        resultado: {
          documentos: [{ estado: 'NUEVO', estadoProceso: 'CONFIRMADO', tipoDoc: 'SALIDA', fecha: '2026-12-03', cajasAplicadas: 50 }]
        }
      }
    ]
  };
  const tot = SLApp.resumirResultadoImportacionLote(respLote);
  assert.strictEqual(tot.cajasEntran, 100, 'Debe sumar las 100 cajas que entran');
  assert.strictEqual(tot.cajasSalen, 50, 'Debe sumar las 50 cajas que salen');
  assert.strictEqual(tot.documentosAplicados, 2);
  assert.strictEqual(tot.rangoFechas, '02/12 – 03/12', 'Debe enseñar el rango de fechas de ambos archivos');
  assert.strictEqual(tot.cajasCsv, 150);
  assert.strictEqual(tot.cajasConDeuda, 8);
  assert.strictEqual(tot.deudasSaldadas, 5);

  // Resumen conjunto sin <b> literal y escapando payload malicioso del CSV
  const htmlResumen = SLApp.construirHtmlResumenConjunto({
    documentosNuevos: { RECEPCIONES: 1, VENTAS: 1 },
    yaImportados: { RECEPCIONES: 0, VENTAS: 0 },
    cajasEntran: 100,
    cajasSalen: 50,
    cajas_csv: 150,
    cajas_con_deuda: 8,
    deudas_saldadas: 5,
    avisos: ['<b>TOMATE</b> <img src=x onerror=alert(1)>']
  });
  assert.ok(!htmlResumen.includes('&lt;b&gt;Resumen conjunto'), 'No debe mostrar <b>Resumen conjunto</b> como texto');
  assert.ok(htmlResumen.includes('Resumen conjunto'), 'Debe mostrar el título Resumen conjunto');
  assert.ok(!htmlResumen.includes('<img '), 'Ningún <img del CSV puede insertarse sin escapar');
  assert.ok(htmlResumen.includes('&lt;img src=x onerror=alert(1)&gt;'), 'El payload del CSV debe quedar escapado');
  assert.ok(htmlResumen.includes('&lt;b&gt;TOMATE&lt;/b&gt;'), 'El <b> del CSV debe quedar escapado');
});

// ---------------------------------------------------------------------------
// 8. Aceptación 7: UI estática (menú, sin scroll interno, <button aria-expanded>, tokens regla 5)
// ---------------------------------------------------------------------------
runTest('7. UI estática: menú sin Cuadre/Descuadres, existencias sin overflow auto, filas <button aria-expanded>, tokens regla 5', () => {
  const indexHtml = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  const existHtml = fs.readFileSync(path.join(UI_DIR, 'existencias.html'), 'utf8');
  const appHtml = fs.readFileSync(path.join(UI_DIR, 'app.html'), 'utf8');
  const estilosHtml = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');

  // Menú principal sin Cuadre ni Descuadres
  assert.strictEqual(indexHtml.includes('id="navCuadre"'), false, 'Menú principal no debe tener Cuadre');
  assert.strictEqual(indexHtml.includes('id="navDescuadres"'), false, 'Menú principal no debe tener Descuadres');
  assert.strictEqual(indexHtml.includes('id="masCuadre"'), false, 'Menú móvil principal no debe tener masCuadre');
  assert.strictEqual(indexHtml.includes('id="masDescuadres"'), false, 'Menú móvil principal no debe tener masDescuadres');
  assert.ok(indexHtml.includes('id="btnAjustesCuadre"') && indexHtml.includes('id="btnAjustesDescuadres"'), 'Ajustes -> Herramientas debe tener Cuadre y Descuadres');
  assert.ok(indexHtml.includes('0/3'), 'El contador del menú debe ser 0/3');

  // existencias.html sin overflow-y: auto ni overflow: auto
  assert.strictEqual(/overflow-y\s*:\s*auto/i.test(existHtml), false, 'existencias.html no debe tener overflow-y: auto');
  assert.strictEqual(/overflow\s*:\s*auto/i.test(existHtml), false, 'existencias.html no debe tener overflow: auto');

  // Filas de variedad son <button con aria-expanded
  assert.ok(/<button\s+type="button"\s+class="slp-var-btn"[^>]*aria-expanded=/.test(appHtml), 'Las filas de variedad deben ser <button con aria-expanded');

  // estilos.html define variables de color y escala tipográfica de la regla 5
  const tokensColor = ['#0e0e10', '#151518', '#1e1e22', '#26262b', '#ecebe8', '#b4b2ad', '#f2c36b'];
  for (const hex of tokensColor) {
    assert.ok(estilosHtml.toLowerCase().includes(hex), `Falta variable de color ${hex} en estilos.html`);
  }
  const escala = ['--sl-fs-12: 12px', '--sl-fs-13: 13px', '--sl-fs-15: 15px', '--sl-fs-18: 18px', '--sl-fs-20: 20px', '--sl-fs-26: 26px', '--sl-fs-34: 34px', '--sl-fs-120: 120px'];
  for (const tok of escala) {
    assert.ok(estilosHtml.includes(tok), `Falta variable de escala tipográfica ${tok} en estilos.html`);
  }
});

// ---------------------------------------------------------------------------
// 9. Corrección 1: Resumen de la noche por noche de negocio + hora Madrid (23:30)
// ---------------------------------------------------------------------------
runTest('8. ResumenNocheService: tres noches importadas en días distintos (incl. 23:30 Madrid) -> cada noche da sus cajas_csv = entradas + salidas', () => {
  const env = crearEntorno('2026-12-04T10:00:00+01:00');
  const importarConReloj = (isoReloj, tipo, csv) => {
    const lote = new ImportacionLoteService({
      repository: env.repo,
      movementService: env.movService,
      catalogoService: env.catalogo,
      recetasService: env.recetas,
      lockService: env.lockService,
      fuenteEntradas: 'RECEPCIONES',
      reloj: () => new Date(isoReloj)
    });
    const prev = lote.previsualizar([csv]);
    const conf = lote.confirmar([csv], prev.hash_lote, 'Ana');
    assert.strictEqual(conf.success, true, `Importación ${tipo} (${isoReloj}) debe tener éxito`);
    return conf;
  };

  // Noche 1 (2026-12-01): importada tres días después (04/12 a las 10:00 Madrid)
  importarConReloj('2026-12-04T10:00:00+01:00', 'RECEPCIONES', csvRecepciones([
    { fecha: '01/12/2026', numero: 9101, articulo: 'TOMATE FICTICIO SOLAR I G', envase: 'CAJA M', cajas: 50 }
  ]));
  importarConReloj('2026-12-04T10:05:00+01:00', 'VENTAS', csvVentas([
    { fecha: '01/12/2026', numero: 9201, articulo: 'TOMATE FICTICIO SOLAR I G', envase: 'CAJA M', cajas: 30 }
  ]));

  // Noche 2 (2026-12-02): importada al día siguiente (03/12 a las 09:00 Madrid)
  importarConReloj('2026-12-03T09:00:00+01:00', 'RECEPCIONES', csvRecepciones([
    { fecha: '02/12/2026', numero: 9102, articulo: 'TOMATE FICTICIO SOLAR I G', envase: 'CAJA M', cajas: 80 }
  ]));
  importarConReloj('2026-12-03T09:05:00+01:00', 'VENTAS', csvVentas([
    { fecha: '02/12/2026', numero: 9202, articulo: 'TOMATE FICTICIO SOLAR I G', envase: 'CAJA M', cajas: 45 }
  ]));

  // Noche 3 (2026-12-03): importada a las 23:30 hora de Madrid (22:30 UTC)
  importarConReloj('2026-12-03T23:30:00+01:00', 'RECEPCIONES', csvRecepciones([
    { fecha: '03/12/2026', numero: 9103, articulo: 'TOMATE FICTICIO SOLAR I G', envase: 'CAJA M', cajas: 60 }
  ]));
  importarConReloj('2026-12-03T23:30:00+01:00', 'VENTAS', csvVentas([
    { fecha: '03/12/2026', numero: 9203, articulo: 'TOMATE FICTICIO SOLAR I G', envase: 'CAJA M', cajas: 25 }
  ]));

  const esperados = [
    { fecha: '2026-12-01', entran: 50, salen: 30 },
    { fecha: '2026-12-02', entran: 80, salen: 45 },
    { fecha: '2026-12-03', entran: 60, salen: 25 }
  ];
  for (const esp of esperados) {
    const r = env.resumenService.resumen(esp.fecha);
    assert.strictEqual(r.importado.cajas_entran, esp.entran, `${esp.fecha}: entran`);
    assert.strictEqual(r.importado.cajas_salen, esp.salen, `${esp.fecha}: salen`);
    assert.strictEqual(
      r.importado.cajas_csv,
      esp.entran + esp.salen,
      `${esp.fecha}: cajas_csv (${r.importado.cajas_csv}) debe ser entradas+salidas (${esp.entran + esp.salen})`
    );
  }

  // Fallback por fecha_hora sin documentos: 2026-12-02T23:30:00.000Z es 2026-12-03 00:30 en Madrid (nunca corta el texto ISO UTC)
  const soloFechaHora = calcularResumenNochePuro_('2026-12-03', {
    importaciones: [
      { id_importacion: 'IMP-UTC-MADRID', estado: 'CONFIRMADA', hash: '', fecha_hora: '2026-12-02T23:30:00.000Z', cajas_csv: 19, cajas_con_deuda: 4, deudas_saldadas: 2 }
    ]
  });
  assert.strictEqual(soloFechaHora.importado.cajas_csv, 19, '23:30Z debe caer en 03/12 hora de Madrid');
  assert.strictEqual(soloFechaHora.importado.cajas_con_deuda, 4);
  assert.strictEqual(soloFechaHora.importado.deudas_saldadas, 2);

  const diaPrevioUtc = calcularResumenNochePuro_('2026-12-02', {
    importaciones: [
      { id_importacion: 'IMP-UTC-MADRID', estado: 'CONFIRMADA', hash: '', fecha_hora: '2026-12-02T23:30:00.000Z', cajas_csv: 19, cajas_con_deuda: 4, deudas_saldadas: 2 }
    ]
  });
  assert.strictEqual(diaPrevioUtc.importado.cajas_csv, 0, '23:30Z NO debe atribuirse al 02/12 UTC');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-063: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) process.exit(1);
