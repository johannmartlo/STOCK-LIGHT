/**
 * STOCK-LIGHT — Suite de pruebas T-062 (Motor autosuficiente)
 *
 * Verifica las 12 pruebas de aceptación de T-062, la pureza de MotorConciliacion.js
 * y las 6 invariantes sobre 30 semillas aleatorias deterministas (importación de una vez
 * frente a importación por trozos y en distinto orden).
 *
 * Usa exclusivamente test/helpers/mockSheets.js y datos inventados (D-015).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { crearEntorno: crearEntornoMock } = require('./helpers/mockSheets');
const { normalizarNombre } = require('../src/Normalizacion');
const { CatalogoService } = require('../src/CatalogoService');
const { RecetasService, validarRecetaPura_, ORIGEN_NO_CONTROLADO_ } = require('../src/Recetas');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { resolverSalida_, saldarDeudas_ } = require('../src/importacion/MotorConciliacion');
const { reconstruir } = require('../src/Libro');
const { conContextoDePrueba_, PERMISOS_API, rolAlcanza_ } = require('../src/Seguridad');
const codigo = require('../src/Código');

const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'csv');
const HEADER_RECEPCIONES = 'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad';
const HEADER_VENTAS = fs.readFileSync(path.join(FIXTURE_DIR, 'ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];

let passed = 0;
let failed = 0;
let entradaSeq = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error('     Error:', err && err.stack ? err.stack : err);
    failed++;
  }
}

function crearPrng(semilla) {
  let s = (Number(semilla) || 1) >>> 0;
  return function next() {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function numeroEs(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  return String(valor).replace('.', ',');
}

function cajasEs(valor) {
  const texto = numeroEs(valor);
  return texto.includes(',') ? texto : `${texto},000`;
}

function crearCsv(header, filas) {
  return [header, ...filas].join('\n');
}

function filaRecepcion({
  serie = 'REC',
  fecha = '01/12/2026',
  numero = '100',
  emisor = 'PROVEEDOR FICTICIO',
  articulo = 'TOMATE FICTICIO GRANEL',
  envase = 'CAJA G',
  cajas = 10
}) {
  return [
    'ALMACEN FICTICIO',
    fecha,
    `${serie}/${numero} (1)`,
    articulo,
    envase,
    cajasEs(cajas),
    emisor,
    `LOTE-${numero}`,
    '0'
  ].join(';');
}

function filaVenta({
  serie = 'AVT99',
  fecha = '02/12/2026',
  numero = '200',
  linea = 1,
  cliente = 'CLIENTE FICTICIO',
  articulo = 'TOMATE FICTICIO 500',
  envase = 'CAJA 500',
  cajas = 10,
  kg = 50
}) {
  return [
    fecha, `REF-${serie}-${numero}`, String(numero), `${serie}/${numero} (${linea})`,
    cliente, articulo, cajasEs(cajas), String(cajas), '0', numeroEs(kg), envase, '0', ''
  ].join(';');
}

function entradaFicticia(env, { codigo_articulo, codigo_envase, cajas, fecha = '2026-12-01', entidad_nombre = 'PROVEEDOR FICTICIO' }, usuario = 'Ana') {
  entradaSeq++;
  return env.movService.registrarEntrada({
    id_documento: `DOC-ENT-T062-${entradaSeq}`,
    tipo_documento: 'COMPRA',
    serie: 'ACT99',
    numero: String(90000 + entradaSeq),
    fecha_documento: fecha,
    entidad_nombre
  }, [{
    codigo_articulo,
    codigo_envase,
    cajas
  }], usuario);
}

function crearEntorno(opciones = {}) {
  const base = crearEntornoMock();
  const repo = base.repo;

  // Regla base: todo TOMATE / ARTICULO FICTICIO seguido; NO_SEGUIDO excluido
  const reglas = [
    {
      id: 'R-SEG-TOMATE',
      atributo: 'SEGUIMIENTO',
      valor: 'SI',
      prioridad: 10,
      articulo_contiene: 'TOMATE',
      articulo_excluye: '',
      envase_contiene: '',
      envase_excluye: '',
      activo: true
    },
    {
      id: 'R-SEG-PROD',
      atributo: 'SEGUIMIENTO',
      valor: 'SI',
      prioridad: 10,
      articulo_contiene: 'PRODUCTO',
      articulo_excluye: '',
      envase_contiene: '',
      envase_excluye: '',
      activo: true
    },
    {
      id: 'R-NOSEG',
      atributo: 'SEGUIMIENTO',
      valor: 'NO',
      prioridad: 5,
      articulo_contiene: 'NO_SEGUIDO',
      articulo_excluye: '',
      envase_contiene: '',
      envase_excluye: '',
      activo: true
    }
  ];
  for (const r of (opciones.reglasExtra || [])) reglas.push(r);
  for (const r of reglas) repo.upsertReglaClasificacion(r);

  const catalogo = new CatalogoService({ repository: repo });
  const recetas = new RecetasService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    lockService: base.lockService,
    clock: opciones.clock || (() => new Date('2026-12-05T10:00:00Z'))
  });
  const pend = new PendientesService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    recetasService: recetas,
    lockService: base.lockService
  });
  base.movService.pendientesService = pend;

  const imp = new ImportacionService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    pendientesService: pend,
    recetasService: recetas,
    lockService: base.lockService,
    umbralTramos: opciones.umbralTramos,
    fuenteEntradas: 'RECEPCIONES',
    fechaCorte: opciones.fechaCorte !== undefined ? opciones.fechaCorte : null,
    clientesExcluidos: Array.isArray(opciones.clientesExcluidos) ? opciones.clientesExcluidos : null
  });
  const lote = new ImportacionLoteService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    pendientesService: pend,
    recetasService: recetas,
    importacionService: imp,
    fuenteEntradas: 'RECEPCIONES',
    lockService: base.lockService
  });

  return {
    ss: base.ss,
    repo,
    movService: base.movService,
    lockService: base.lockService,
    catalogo,
    recetas,
    pend,
    imp,
    lote
  };
}

function stockDe(repo, articulo, envase) {
  const art = normalizarNombre(articulo);
  const env = normalizarNombre(envase);
  const fila = repo.getStockActual().find(s =>
    normalizarNombre(s.codigo_articulo) === art && normalizarNombre(s.codigo_envase) === env
  );
  return fila ? Number(fila.cajas_actuales || 0) : 0;
}

function mapaStock(repo) {
  const mapa = {};
  for (const s of repo.getStockActual()) {
    const val = Number(s.cajas_actuales || 0);
    if (val === 0) continue;
    mapa[`${normalizarNombre(s.codigo_articulo)}|${normalizarNombre(s.codigo_envase)}`] = val;
  }
  return Object.keys(mapa).sort().reduce((acc, k) => {
    acc[k] = mapa[k];
    return acc;
  }, {});
}

function resumenDeudasAbiertas(repo) {
  const mapa = {};
  for (const d of repo.getConfeccionesPendientes()) {
    if (String(d.estado || '').trim().toUpperCase() !== 'DEUDA') continue;
    const clave = `${normalizarNombre(d.destino_articulo)}|${normalizarNombre(d.destino_envase)}`;
    mapa[clave] = (mapa[clave] || 0) + Number(d.cajas || 0);
  }
  return Object.keys(mapa).sort().reduce((acc, k) => {
    acc[k] = mapa[k];
    return acc;
  }, {});
}

function blindarEscrituras(ss) {
  let intentos = 0;
  let bloqueado = true;
  for (const hoja of ss.sheets.values()) {
    const origGetRange = hoja.getRange.bind(hoja);
    hoja.getRange = (...args) => {
      const rango = origGetRange(...args);
      const origSet = rango.setValues.bind(rango);
      const origClear = rango.clearContent.bind(rango);
      rango.setValues = (v) => {
        if (bloqueado) {
          intentos++;
          throw new Error('Escritura bloqueada: setValues');
        }
        return origSet(v);
      };
      rango.clearContent = () => {
        if (bloqueado) {
          intentos++;
          throw new Error('Escritura bloqueada: clearContent');
        }
        return origClear();
      };
      return rango;
    };
    const origClearSheet = hoja.clear.bind(hoja);
    hoja.clear = () => {
      if (bloqueado) {
        intentos++;
        throw new Error('Escritura bloqueada: clear');
      }
      return origClearSheet();
    };
  }
  return {
    intentos: () => intentos,
    desbloquear: () => { bloqueado = false; }
  };
}

function verificarInvariantesEstado(env, etiqueta) {
  // Invariante 1: consistencia del libro
  const cons = env.movService.comprobarConsistencia();
  assert.strictEqual(cons.consistente, true, `${etiqueta}: inconsistencia ${JSON.stringify(cons.diferencias)}`);

  // Invariante 2: ningún stock negativo
  for (const fila of env.repo.getStockActual()) {
    assert.ok(Number(fila.cajas_actuales || 0) >= 0, `${etiqueta}: stock negativo en ${fila.codigo_articulo}|${fila.codigo_envase}: ${fila.cajas_actuales}`);
  }
  for (const capa of env.repo.getCapasFifo()) {
    assert.ok(Number(capa.cajas_restantes || 0) >= 0, `${etiqueta}: capa negativa ${capa.id_capa}: ${capa.cajas_restantes}`);
  }

  // Invariante 3: suma de CONSUMOS_FIFO por capa === cajas_consumidas
  const movs = env.repo.getMovimientos();
  const anulados = new Set(movs.filter(m => m.tipo_movimiento === 'ANULACION' && m.id_movimiento_ref).map(m => m.id_movimiento_ref));
  const consumoPorCapa = new Map();
  for (const c of env.repo.getConsumosFifo()) {
    if (anulados.has(c.id_movimiento)) continue;
    consumoPorCapa.set(c.id_capa, (consumoPorCapa.get(c.id_capa) || 0) + Number(c.cajas || 0));
  }
  for (const capa of env.repo.getCapasFifo()) {
    if (capa.estado_capa === 'ANULADA') continue;
    const sumCons = consumoPorCapa.get(capa.id_capa) || 0;
    assert.strictEqual(
      Number(capa.cajas_consumidas || 0),
      sumCons,
      `${etiqueta}: capa ${capa.id_capa} cajas_consumidas=${capa.cajas_consumidas} != CONSUMOS_FIFO=${sumCons}`
    );
  }

  // Invariante 4: stock total === entradas - salidas + fabricadas(CONFECCION) - consumidas(A_CONFECCION) + PENDIENTE_ORIGEN - SALDO_DEUDA
  const rec = reconstruir(movs);
  assert.strictEqual(rec.isConsistent, true, `${etiqueta}: reconstruir(movs).isConsistent false`);

  let entradas = 0;
  let salidas = 0;
  let fabricadas = 0;
  let consumidasReceta = 0;
  let pendienteOrigen = 0;
  let saldoDeuda = 0;
  for (const m of movs) {
    if (String(m.estado || '').toUpperCase() !== 'CONFIRMADO') continue;
    if (anulados.has(m.id_movimiento)) continue;
    const tipo = String(m.tipo_movimiento || '').toUpperCase();
    const motivo = String(m.motivo_ajuste || '').toUpperCase();
    const cajas = Math.abs(Number(m.cajas || 0));
    if (tipo === 'ENTRADA') entradas += cajas;
    else if (tipo === 'SALIDA') salidas += cajas;
    else if (tipo === 'AJUSTE') {
      if (motivo === 'CONFECCION') fabricadas += cajas;
      else if (motivo === 'A_CONFECCION') consumidasReceta += cajas;
      else if (motivo === 'PENDIENTE_ORIGEN') pendienteOrigen += cajas;
      else if (motivo === 'SALDO_DEUDA') saldoDeuda += cajas;
    }
  }
  const stockTotal = env.repo.getStockActual().reduce((s, r) => s + Number(r.cajas_actuales || 0), 0);
  const esperado = entradas - salidas + fabricadas - consumidasReceta + pendienteOrigen - saldoDeuda;
  assert.strictEqual(
    stockTotal,
    esperado,
    `${etiqueta}: balance stockTotal=${stockTotal} != esperado=${esperado} (E=${entradas}, S=${salidas}, F=${fabricadas}, AC=${consumidasReceta}, PO=${pendienteOrigen}, SD=${saldoDeuda})`
  );
}

console.log('================================================================');
console.log(' TEST SUITE T-062 — MOTOR AUTOSUFICIENTE');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Aceptación 1: Rosa 500 <- granel (FIJO rendimiento 1)
// ---------------------------------------------------------------------------
runTest('1. Rosa 500 <- granel: FIJO rend 1 (30 vendidas, 50 granel) -> -30 granel, +30 dest, -30 venta, 0 deudas/preguntas', () => {
  const env = crearEntorno();
  entradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO GRANEL',
    codigo_envase: 'CAJA G',
    cajas: 50,
    fecha: '2026-12-01'
  }, 'Ana');

  const rec = env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '101', articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 30 })
  ]);
  const prev = env.imp.previsualizar(csv);
  const conf = env.imp.confirmar(csv, prev.hash, 'Ana');

  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.cajas_csv, 30);
  assert.strictEqual(conf.cajas_aplicadas, 30);
  assert.strictEqual(conf.cajas_con_deuda, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA G'), 20);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO 500', 'CAJA 500'), 0);
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true }).length, 0);
  assert.strictEqual(env.recetas.listarConfeccionesPendientes('2026-12-02').length, 0);
  assert.strictEqual(env.repo.getPendientes().length, 0);

  const movAConf = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'A_CONFECCION');
  const movConf = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'CONFECCION');
  const movSal = env.repo.getMovimientos().find(m => m.tipo_movimiento === 'SALIDA');
  assert.ok(movAConf && Number(movAConf.cajas) === 30 && Number(movAConf.signo) === -1);
  assert.strictEqual(
    movAConf.observaciones,
    `RECETA:${rec.id_receta};DOC:AVT99/101;LINEA:1;DESTINO:TOMATE FICTICIO 500|CAJA 500;CONFECCION:30`
  );
  assert.ok(movConf && Number(movConf.cajas) === 30 && Number(movConf.signo) === 1);
  assert.ok(movSal && Number(movSal.cajas) === 30 && Number(movSal.signo) === -1);
  verificarInvariantesEstado(env, 'A1');
});

// ---------------------------------------------------------------------------
// 2. Aceptación 2: PREGUNTAR automático con dos orígenes por prioridad
// ---------------------------------------------------------------------------
runTest('2. PREGUNTAR automático: prioridad 1 insuficiente + prioridad 2 cubre el resto, sin crear filas PENDIENTE', () => {
  const env = crearEntorno();
  entradaFicticia(env, { codigo_articulo: 'TOMATE FICTICIO G', codigo_envase: 'CAJA G', cajas: 12, fecha: '2026-12-01' }, 'Ana');
  entradaFicticia(env, { codigo_articulo: 'TOMATE FICTICIO GG', codigo_envase: 'CAJA G', cajas: 40, fecha: '2026-12-01' }, 'Ana');

  env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO M',
    destino_envase: 'CAJA M',
    modo: 'PREGUNTAR',
    origenes: [
      { articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', prioridad: 1 },
      { articulo: 'TOMATE FICTICIO GG', envase: 'CAJA G', prioridad: 2 }
    ],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '102', articulo: 'TOMATE FICTICIO M', envase: 'CAJA M', cajas: 30 })
  ]);
  const prev = env.imp.previsualizar(csv);
  const conf = env.imp.confirmar(csv, prev.hash, 'Ana');

  assert.strictEqual(conf.success, true);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO G', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GG', 'CAJA G'), 22);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO M', 'CAJA M'), 0);
  assert.strictEqual(env.repo.getConfeccionesPendientes().length, 0, 'No debe crear ni PENDIENTE ni DEUDA');
  verificarInvariantesEstado(env, 'A2');
});

// ---------------------------------------------------------------------------
// 3. Aceptación 3: Redondeo a cajas enteras (53 con rend 2; 37 con rend 1,2)
// ---------------------------------------------------------------------------
runTest('3. Redondeo: 53 con rend 2 -> -27 origen, +54 dest, sobra 1 en stock; 37 con rend 1,2 -> -31, +37, sobra 0', () => {
  const env = crearEntorno();
  entradaFicticia(env, { codigo_articulo: 'TOMATE ORIG DOS', codigo_envase: 'CAJA G', cajas: 40, fecha: '2026-12-01' }, 'Ana');
  entradaFicticia(env, { codigo_articulo: 'TOMATE ORIG UNO_DOS', codigo_envase: 'CAJA G', cajas: 40, fecha: '2026-12-01' }, 'Ana');

  env.recetas.guardar({
    destino_articulo: 'TOMATE DEST DOS',
    destino_envase: 'CAJA D',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE ORIG DOS', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 2,
    desde: '2026-12-01'
  }, 'Admin');
  env.recetas.guardar({
    destino_articulo: 'TOMATE DEST UNO_DOS',
    destino_envase: 'CAJA D',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE ORIG UNO_DOS', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1.2,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '103', linea: 1, articulo: 'TOMATE DEST DOS', envase: 'CAJA D', cajas: 53 }),
    filaVenta({ numero: '103', linea: 2, articulo: 'TOMATE DEST UNO_DOS', envase: 'CAJA D', cajas: 37 })
  ]);
  const prev = env.imp.previsualizar(csv);
  const conf = env.imp.confirmar(csv, prev.hash, 'Ana');
  assert.strictEqual(conf.success, true);

  // Caso 53 con rend 2: ceil(53/2)=27 origen -> floor(27*2)=54 fabricadas -> queda 1 en stock del destino
  assert.strictEqual(stockDe(env.repo, 'TOMATE ORIG DOS', 'CAJA G'), 13);
  assert.strictEqual(stockDe(env.repo, 'TOMATE DEST DOS', 'CAJA D'), 1);
  const confDos = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'CONFECCION' && m.codigo_articulo === 'TOMATE DEST DOS');
  assert.strictEqual(Number(confDos.cajas), 54);

  // Caso 37 con rend 1,2: ceil(37/1.2)=31 origen -> floor(31*1.2)=37 fabricadas -> sobra 0
  assert.strictEqual(stockDe(env.repo, 'TOMATE ORIG UNO_DOS', 'CAJA G'), 9);
  assert.strictEqual(stockDe(env.repo, 'TOMATE DEST UNO_DOS', 'CAJA D'), 0);
  const confUnoDos = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'CONFECCION' && m.codigo_articulo === 'TOMATE DEST UNO_DOS');
  assert.strictEqual(Number(confUnoDos.cajas), 37);

  verificarInvariantesEstado(env, 'A3');
});

// ---------------------------------------------------------------------------
// 4. Aceptación 4: Cascada (A <- B <- C), ciclo (A <- B <- A) y 4 niveles
// ---------------------------------------------------------------------------
runTest('4. Cascada A<-B<-C funciona; ciclo A<-B<-A no entra en bucle y deja deuda; 4 niveles deja el 4º en deuda', () => {
  // A) Cascada de 2 saltos (A <- B <- C, dentro del límite de 3 niveles)
  const envCasc = crearEntorno();
  entradaFicticia(envCasc, { codigo_articulo: 'TOMATE NIVEL C', codigo_envase: 'CAJA C', cajas: 50, fecha: '2026-12-01' }, 'Ana');
  envCasc.recetas.guardar({
    destino_articulo: 'TOMATE NIVEL B',
    destino_envase: 'CAJA B',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE NIVEL C', envase: 'CAJA C', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');
  envCasc.recetas.guardar({
    destino_articulo: 'TOMATE NIVEL A',
    destino_envase: 'CAJA A',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE NIVEL B', envase: 'CAJA B', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csvA = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '104', articulo: 'TOMATE NIVEL A', envase: 'CAJA A', cajas: 20 })
  ]);
  envCasc.imp.confirmar(csvA, envCasc.imp.previsualizar(csvA).hash, 'Ana');
  assert.strictEqual(stockDe(envCasc.repo, 'TOMATE NIVEL C', 'CAJA C'), 30);
  assert.strictEqual(stockDe(envCasc.repo, 'TOMATE NIVEL B', 'CAJA B'), 0);
  assert.strictEqual(stockDe(envCasc.repo, 'TOMATE NIVEL A', 'CAJA A'), 0);
  assert.strictEqual(envCasc.recetas.listarDeudas({ abiertas: true }).length, 0);
  const movsCasc = envCasc.repo.getMovimientos();
  assert.ok(movsCasc.some(m => m.motivo_ajuste === 'A_CONFECCION' && m.codigo_articulo === 'TOMATE NIVEL C' && Number(m.cajas) === 20));
  assert.ok(movsCasc.some(m => m.motivo_ajuste === 'CONFECCION' && m.codigo_articulo === 'TOMATE NIVEL B' && Number(m.cajas) === 20));
  assert.ok(movsCasc.some(m => m.motivo_ajuste === 'A_CONFECCION' && m.codigo_articulo === 'TOMATE NIVEL B' && Number(m.cajas) === 20));
  assert.ok(movsCasc.some(m => m.motivo_ajuste === 'CONFECCION' && m.codigo_articulo === 'TOMATE NIVEL A' && Number(m.cajas) === 20));
  verificarInvariantesEstado(envCasc, 'A4-cascada');

  // B) Ciclo A <- B <- A: no entra en bucle y deja deuda de 10
  const envCiclo = crearEntorno();
  envCiclo.recetas.guardar({
    destino_articulo: 'TOMATE CICLO A',
    destino_envase: 'CAJA A',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE CICLO B', envase: 'CAJA B', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');
  envCiclo.recetas.guardar({
    destino_articulo: 'TOMATE CICLO B',
    destino_envase: 'CAJA B',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE CICLO A', envase: 'CAJA A', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');
  const csvCiclo = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '105', articulo: 'TOMATE CICLO A', envase: 'CAJA A', cajas: 10 })
  ]);
  const confCiclo = envCiclo.imp.confirmar(csvCiclo, envCiclo.imp.previsualizar(csvCiclo).hash, 'Ana');
  assert.strictEqual(confCiclo.success, true);
  assert.strictEqual(confCiclo.cajas_con_deuda, 10);
  const deudasCiclo = envCiclo.recetas.listarDeudas({ abiertas: true });
  assert.strictEqual(deudasCiclo.length, 1);
  assert.strictEqual(deudasCiclo[0].cajas, 10);
  verificarInvariantesEstado(envCiclo, 'A4-ciclo');

  // C) Cuatro niveles: N1 <- N2 <- N3 <- N4 <- N5 (solo N5 tiene stock) -> supera 3 niveles y queda en deuda
  const env4 = crearEntorno();
  entradaFicticia(env4, { codigo_articulo: 'TOMATE N5', codigo_envase: 'CAJA', cajas: 50, fecha: '2026-12-01' }, 'Ana');
  for (let i = 1; i <= 4; i++) {
    env4.recetas.guardar({
      destino_articulo: `TOMATE N${i}`,
      destino_envase: 'CAJA',
      modo: 'FIJO',
      origenes: [{ articulo: `TOMATE N${i + 1}`, envase: 'CAJA', prioridad: 1 }],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');
  }
  const csv4 = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '106', articulo: 'TOMATE N1', envase: 'CAJA', cajas: 15 })
  ]);
  const conf4 = env4.imp.confirmar(csv4, env4.imp.previsualizar(csv4).hash, 'Ana');
  assert.strictEqual(conf4.success, true);
  assert.strictEqual(stockDe(env4.repo, 'TOMATE N5', 'CAJA'), 50, 'El 4º nivel no debe tocarse');
  assert.strictEqual(conf4.cajas_con_deuda, 15);
  assert.strictEqual(env4.recetas.listarDeudas({ abiertas: true })[0].cajas, 15);
  verificarInvariantesEstado(env4, 'A4-4niveles');
});

// ---------------------------------------------------------------------------
// 5. Aceptación 5: Sin receta -> se aplica, +10 PENDIENTE_ORIGEN, DEUDA 10, CONFIRMADO, 0 PENDIENTES
// ---------------------------------------------------------------------------
runTest('5. Sin receta: venta de 10 sin stock ni receta -> +10 PENDIENTE_ORIGEN, DEUDA 10, CONFIRMADO y 0 PENDIENTES', () => {
  const env = crearEntorno();
  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '107', articulo: 'TOMATE SIN RECETA', envase: 'CAJA S', cajas: 10 })
  ]);
  const prev = env.imp.previsualizar(csv);
  const conf = env.imp.confirmar(csv, prev.hash, 'Ana');

  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.cajas_con_deuda, 10);
  const doc = env.repo.getDocumentos().find(d => d.numero === '107');
  assert.strictEqual(doc.estado_proceso, 'CONFIRMADO');
  assert.strictEqual(env.repo.getPendientes().length, 0);

  const movPO = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'PENDIENTE_ORIGEN');
  assert.ok(movPO && Number(movPO.cajas) === 10 && Number(movPO.signo) === 1);
  assert.strictEqual(movPO.partida_origen, 'CONFECCIÓN 02/12');

  const deudas = env.recetas.listarDeudas({ abiertas: true, hoy: '2026-12-05' });
  assert.strictEqual(deudas.length, 1);
  assert.strictEqual(deudas[0].estado, 'DEUDA');
  assert.strictEqual(deudas[0].cajas, 10);
  assert.strictEqual(deudas[0].id_receta, '');
  assert.strictEqual(deudas[0].nota, 'LINEA:1');
  assert.strictEqual(deudas[0].antiguedad_dias, 3);
  verificarInvariantesEstado(env, 'A5');
});

// ---------------------------------------------------------------------------
// 6. Aceptación 6: Deuda que se salda con stock propio (parcial 6 -> queda 4; luego 10 -> SALDADA y stock 6)
// ---------------------------------------------------------------------------
runTest('6. Deuda que se salda: entrada de 6 -> deuda en 4 (AJUSTE -6 SALDO_DEUDA); entrada de 10 -> SALDADA y stock 6', () => {
  const env = crearEntorno();
  const csvVenta = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '108', articulo: 'TOMATE DEUDA PROPIA', envase: 'CAJA P', cajas: 10 })
  ]);
  env.imp.confirmar(csvVenta, env.imp.previsualizar(csvVenta).hash, 'Ana');
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true })[0].cajas, 10);

  // Entrada de 6 -> deuda baja a 4, AJUSTE -6 SALDO_DEUDA
  const csvEnt1 = crearCsv(HEADER_RECEPCIONES, [
    filaRecepcion({ numero: '201', fecha: '03/12/2026', articulo: 'TOMATE DEUDA PROPIA', envase: 'CAJA P', cajas: 6 })
  ]);
  const conf1 = env.imp.confirmar(csvEnt1, env.imp.previsualizar(csvEnt1).hash, 'Ana');
  assert.strictEqual(conf1.deudas_saldadas, 0, 'Aún queda abierta con 4 cajas');
  const deudasTras6 = env.recetas.listarDeudas({ abiertas: true });
  assert.strictEqual(deudasTras6.length, 1);
  assert.strictEqual(deudasTras6[0].cajas, 4);
  assert.strictEqual(stockDe(env.repo, 'TOMATE DEUDA PROPIA', 'CAJA P'), 0);
  const movSaldo1 = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'SALDO_DEUDA');
  assert.ok(movSaldo1 && Number(movSaldo1.cajas) === 6 && Number(movSaldo1.signo) === -1);
  verificarInvariantesEstado(env, 'A6-parcial');

  // Entrada de 10 -> salda las 4 restantes (SALDADA) y deja 6 en stock
  const csvEnt2 = crearCsv(HEADER_RECEPCIONES, [
    filaRecepcion({ numero: '202', fecha: '04/12/2026', articulo: 'TOMATE DEUDA PROPIA', envase: 'CAJA P', cajas: 10 })
  ]);
  const conf2 = env.imp.confirmar(csvEnt2, env.imp.previsualizar(csvEnt2).hash, 'Ana');
  assert.strictEqual(conf2.deudas_saldadas, 1);
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true }).length, 0);
  const todas = env.recetas.listarDeudas({ abiertas: false });
  assert.strictEqual(todas.length, 1);
  assert.strictEqual(todas[0].estado, 'SALDADA');
  assert.strictEqual(todas[0].resuelta_por, 'SISTEMA');
  assert.ok(todas[0].ids_movimientos);
  assert.strictEqual(stockDe(env.repo, 'TOMATE DEUDA PROPIA', 'CAJA P'), 6);
  verificarInvariantesEstado(env, 'A6-total');
});

// ---------------------------------------------------------------------------
// 7. Aceptación 7: Deuda saldada por receta cuando llega el granel
// ---------------------------------------------------------------------------
runTest('7. Deuda saldada por receta: deuda de Rosa 500 y llega granel -> se salda consumiendo granel (A_CONFECCION)', () => {
  const env = crearEntorno();
  env.recetas.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csvVenta = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '109', articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 25 })
  ]);
  env.imp.confirmar(csvVenta, env.imp.previsualizar(csvVenta).hash, 'Ana');
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true })[0].cajas, 25);

  const csvGranel = crearCsv(HEADER_RECEPCIONES, [
    filaRecepcion({ numero: '203', fecha: '03/12/2026', articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', cajas: 40 })
  ]);
  const conf = env.imp.confirmar(csvGranel, env.imp.previsualizar(csvGranel).hash, 'Ana');
  assert.strictEqual(conf.deudas_saldadas, 1);
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true }).length, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA G'), 15);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO 500', 'CAJA 500'), 0);
  const movAConf = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'A_CONFECCION');
  assert.ok(movAConf && Number(movAConf.cajas) === 25 && movAConf.codigo_articulo === 'TOMATE FICTICIO GRANEL');
  verificarInvariantesEstado(env, 'A7');
});

// ---------------------------------------------------------------------------
// 8. Aceptación 8: EQUIVALENTE parcial -> equivalente cubre parte, el resto a deuda sin aparcar
// ---------------------------------------------------------------------------
runTest('8. EQUIVALENTE parcial: equivalente cubre 6 de 15 -> 9 van a deuda, línea aplicada y 0 PENDIENTES', () => {
  const env = crearEntorno();
  entradaFicticia(env, { codigo_articulo: 'TOMATE EQ', codigo_envase: 'CAJA GEN', cajas: 6, fecha: '2026-12-01' }, 'Ana');
  env.recetas.guardar({
    destino_articulo: 'TOMATE EQ',
    destino_envase: 'CAJA X',
    modo: 'EQUIVALENTE',
    origenes: [{ articulo: 'TOMATE EQ', envase: 'CAJA GEN', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '110', articulo: 'TOMATE EQ', envase: 'CAJA X', cajas: 15 })
  ]);
  const conf = env.imp.confirmar(csv, env.imp.previsualizar(csv).hash, 'Ana');
  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.cajas_con_deuda, 9);
  assert.strictEqual(stockDe(env.repo, 'TOMATE EQ', 'CAJA GEN'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE EQ', 'CAJA X'), 0);
  assert.strictEqual(env.repo.getPendientes().length, 0);
  assert.strictEqual(env.repo.getDocumentos().find(d => d.numero === '110').estado_proceso, 'CONFIRMADO');
  const deudas = env.recetas.listarDeudas({ abiertas: true });
  assert.strictEqual(deudas.length, 1);
  assert.strictEqual(deudas[0].cajas, 9);
  verificarInvariantesEstado(env, 'A8');
});

// ---------------------------------------------------------------------------
// 9. Aceptación 9: Origen no controlado (*NO_CONTROLADO*)
// ---------------------------------------------------------------------------
runTest('9. Origen no controlado (*NO_CONTROLADO*): validación y fabricación con rend 2 sin consumir ni dejar deuda', () => {
  // Validaciones de validarRecetaPura_
  assert.strictEqual(ORIGEN_NO_CONTROLADO_, '*NO_CONTROLADO*');
  const valOk = validarRecetaPura_({
    destino_articulo: 'TOMATE NC',
    destino_envase: 'CAJA NC',
    modo: 'FIJO',
    origenes: [{ articulo: '*NO_CONTROLADO*', envase: '', prioridad: 1 }],
    rendimiento: 2,
    desde: '2026-12-01'
  }, [], '2026-12-01');
  assert.strictEqual(valOk.origenes[0].articulo, '*NO_CONTROLADO*');
  assert.strictEqual(valOk.rendimiento, 2);

  assert.throws(() => validarRecetaPura_({
    destino_articulo: 'TOMATE NC',
    destino_envase: 'CAJA NC',
    modo: 'FIJO',
    origenes: [
      { articulo: '*NO_CONTROLADO*', envase: '', prioridad: 1 },
      { articulo: 'TOMATE OTRO', envase: 'CAJA', prioridad: 2 }
    ],
    rendimiento: 2,
    desde: '2026-12-01'
  }, [], '2026-12-01'), /único origen/i);

  assert.throws(() => validarRecetaPura_({
    destino_articulo: 'TOMATE NC',
    destino_envase: 'CAJA NC',
    modo: 'EQUIVALENTE',
    origenes: [{ articulo: '*NO_CONTROLADO*', envase: 'CAJA', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, [], '2026-12-01'), /EQUIVALENTE/i);

  const env = crearEntorno();
  env.recetas.guardar({
    destino_articulo: 'TOMATE NC',
    destino_envase: 'CAJA NC',
    modo: 'FIJO',
    origenes: [{ articulo: '*NO_CONTROLADO*', envase: '', prioridad: 1 }],
    rendimiento: 2,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '111', articulo: 'TOMATE NC', envase: 'CAJA NC', cajas: 15 })
  ]);
  const prev = env.imp.previsualizar(csv);
  assert.ok(prev.recetasLineas.some(t => t.includes('← origen no controlado')), `Texto esperado en ${JSON.stringify(prev.recetasLineas)}`);
  const conf = env.imp.confirmar(csv, prev.hash, 'Ana');
  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.cajas_con_deuda, 0);
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true }).length, 0);
  assert.strictEqual(env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION').length, 0);
  const movConf = env.repo.getMovimientos().find(m => m.motivo_ajuste === 'CONFECCION');
  assert.ok(movConf && Number(movConf.cajas) === 15);
  assert.strictEqual(stockDe(env.repo, 'TOMATE NC', 'CAJA NC'), 0);
  verificarInvariantesEstado(env, 'A9');
});

// ---------------------------------------------------------------------------
// 10. Aceptación 10: Integridad de cajas (9 estados) y aborto antes de escribir si hay descuadre
// ---------------------------------------------------------------------------
runTest('10. Integridad: CSV con todos los estados cuadra cajas_csv === suma(9 estados), se guarda en IMPORTACIONES y aborta sin escribir ante descuadre', () => {
  const env = crearEntorno({
    fechaCorte: '2026-11-15',
    clientesExcluidos: ['CLIENTE EXCLUIDO FICTICIO']
  });

  // Pre-importar un documento para tener YA_IMPORTADO en el segundo CSV
  const csvPrevio = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '300', fecha: '01/12/2026', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 7 })
  ]);
  env.imp.confirmar(csvPrevio, env.imp.previsualizar(csvPrevio).hash, 'Ana');

  // CSV con todos los estados:
  // OK (10), NO_SEGUIDA (11), CLIENTE_EXCLUIDO (12), ANTERIOR_CORTE (13),
  // SERIE_IGNORADA (14), ABONO (-5 -> abs 5), PENDIENTE_CATALOGO (16), YA_IMPORTADO (7), ERROR (0 en cajas no válidas o línea con error)
  const csvMixto = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '301', fecha: '02/12/2026', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 10 }),
    filaVenta({ numero: '302', fecha: '02/12/2026', articulo: 'NO_SEGUIDO FICTICIO', envase: 'CAJA', cajas: 11 }),
    filaVenta({ numero: '303', fecha: '02/12/2026', cliente: 'CLIENTE EXCLUIDO FICTICIO', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 12 }),
    filaVenta({ numero: '304', fecha: '01/11/2026', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 13 }),
    filaVenta({ serie: 'ACA99', numero: '305', fecha: '02/12/2026', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 14 }),
    filaVenta({ numero: '306', fecha: '02/12/2026', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: -5 }),
    filaVenta({ numero: '307', fecha: '02/12/2026', articulo: 'ARTICULO DESCONOCIDO XYZ', envase: 'CAJA', cajas: 16 }),
    filaVenta({ numero: '300', fecha: '01/12/2026', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 7 }),
    filaVenta({ numero: '308', fecha: 'FECHA_MALA', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 18 })
  ]);

  const prev = env.imp.previsualizar(csvMixto);
  const sumaPrev = prev.cajas_aplicadas + prev.cajas_no_seguidas + prev.cajas_cliente_excluido +
    prev.cajas_anteriores_corte + prev.cajas_serie_ignorada + prev.cajas_abono +
    prev.cajas_pendiente_catalogo + prev.cajas_ya_importadas + prev.cajas_error;
  assert.strictEqual(prev.cajas_csv, sumaPrev);
  assert.strictEqual(prev.cajas_aplicadas, 10);
  assert.strictEqual(prev.cajas_no_seguidas, 11);
  assert.strictEqual(prev.cajas_cliente_excluido, 12);
  assert.strictEqual(prev.cajas_anteriores_corte, 13);
  assert.strictEqual(prev.cajas_serie_ignorada, 14);
  assert.strictEqual(prev.cajas_abono, 5);
  assert.strictEqual(prev.cajas_pendiente_catalogo, 16);
  assert.strictEqual(prev.cajas_ya_importadas, 7);
  assert.strictEqual(prev.cajas_error, 18);

  const conf = env.imp.confirmar(csvMixto, prev.hash, 'Ana');
  assert.strictEqual(conf.cajas_csv, prev.cajas_csv);
  assert.strictEqual(conf.cajas_aplicadas, 10);
  assert.strictEqual(conf.cajas_con_deuda, 10);

  // Guardado en IMPORTACIONES
  const regImp = env.repo.getImportaciones().find(r => r.hash === prev.hash);
  assert.ok(regImp);
  assert.strictEqual(Number(regImp.cajas_csv), prev.cajas_csv);
  assert.strictEqual(Number(regImp.cajas_aplicadas), 10);
  assert.strictEqual(Number(regImp.cajas_no_seguidas), 11);
  assert.strictEqual(Number(regImp.cajas_cliente_excluido), 12);
  assert.strictEqual(Number(regImp.cajas_anteriores_corte), 13);
  assert.strictEqual(Number(regImp.cajas_serie_ignorada), 14);
  assert.strictEqual(Number(regImp.cajas_abono), 5);
  assert.strictEqual(Number(regImp.cajas_pendiente_catalogo), 16);
  assert.strictEqual(Number(regImp.cajas_ya_importadas), 7);
  assert.strictEqual(Number(regImp.cajas_error), 18);
  assert.strictEqual(Number(regImp.cajas_con_deuda), 10);

  // ImportacionLoteService suma todos los archivos
  const envLote = crearEntorno();
  const csvC = crearCsv(HEADER_RECEPCIONES, [filaRecepcion({ numero: '1', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 20 })]);
  const csvV = crearCsv(HEADER_VENTAS, [filaVenta({ numero: '2', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 15 })]);
  const prevLote = envLote.lote.previsualizar([csvV, csvC]);
  assert.strictEqual(prevLote.cajas_csv, 35);
  assert.strictEqual(prevLote.cajas_aplicadas, 35);
  const confLote = envLote.lote.confirmar([csvV, csvC], prevLote.hash_lote, 'Ana');
  assert.strictEqual(confLote.cajas_csv, 35);
  assert.strictEqual(confLote.cajas_aplicadas, 35);
  assert.strictEqual(confLote.cajas_con_deuda, 0);

  // Descuadre forzado (línea con estado desconocido que el clasificador no cuenta) -> error y 0 escrituras
  const envFail = crearEntorno();
  const origClasificar = envFail.imp._clasificar_.bind(envFail.imp);
  envFail.imp._clasificar_ = (...args) => {
    const lista = origClasificar(...args);
    if (Array.isArray(lista) && lista[0]) {
      lista[0].estado = 'ESTADO_FANTASMA';
    }
    return lista;
  };
  const escudo = blindarEscrituras(envFail.ss);
  const csvErr = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '999', articulo: 'TOMATE FICTICIO', envase: 'CAJA', cajas: 25 })
  ]);
  assert.throws(() => envFail.imp.confirmar(csvErr, null, 'Ana'), /Error de integridad.*AVT99\/999/i);
  assert.strictEqual(escudo.intentos(), 0, 'Ante descuadre de integridad no debe escribir en ninguna hoja');
  escudo.desbloquear();
});

// ---------------------------------------------------------------------------
// 11. Aceptación 11: apiConciliar (seguridad, simular: true sin escribir, filtro fechas, idempotencia, 1 lock + 1 _persistir)
// ---------------------------------------------------------------------------
runTest('11. apiConciliar: sin sesión rechaza; CONSULTA rechaza; simular=true no escribe; simular=false es idempotente en 1 lock + 1 _persistir', () => {
  const env = crearEntorno();
  const opts = {
    repository: env.repo,
    movementService: env.movService,
    catalogoService: env.catalogo,
    recetasService: env.recetas,
    lockService: env.lockService
  };

  // Permisos
  assert.strictEqual(PERMISOS_API.apiConciliar, 'ENCARGADO');
  assert.strictEqual(rolAlcanza_('CONSULTA', PERMISOS_API.apiConciliar), false);
  assert.strictEqual(rolAlcanza_('ENCARGADO', PERMISOS_API.apiConciliar), true);
  assert.strictEqual(rolAlcanza_('ADMIN', PERMISOS_API.apiConciliar), true);

  // Sin sesión -> Acceso no autorizado
  assert.throws(() => codigo.apiConciliar({}, opts), /Acceso no autorizado/);

  // CONSULTA -> permiso denegado
  assert.throws(() => conContextoDePrueba_('consulta@test', 'CONSULTA', () =>
    codigo.apiConciliar({ simular: false }, opts)
  ), /encargado|administrador|permiso/i);

  // Crear dos deudas en días distintos y luego meter stock directamente (sin disparar reintento automático)
  const csvV1 = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '401', fecha: '02/12/2026', articulo: 'TOMATE CONC', envase: 'CAJA', cajas: 10 })
  ]);
  const csvV2 = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '402', fecha: '05/12/2026', articulo: 'TOMATE CONC', envase: 'CAJA', cajas: 10 })
  ]);
  env.imp.confirmar(csvV1, env.imp.previsualizar(csvV1).hash, 'Ana');
  env.imp.confirmar(csvV2, env.imp.previsualizar(csvV2).hash, 'Ana');

  env.movService.pendientesService = null;
  entradaFicticia(env, { codigo_articulo: 'TOMATE CONC', codigo_envase: 'CAJA', cajas: 25, fecha: '2026-12-06' }, 'Ana');

  // simular: true (por defecto) NO escribe nada
  const escudo = blindarEscrituras(env.ss);
  const sim = conContextoDePrueba_('encargado@test', 'ENCARGADO', () =>
    codigo.apiConciliar({ desde: '2026-12-01', hasta: '2026-12-03' }, opts)
  );
  assert.strictEqual(escudo.intentos(), 0, 'simular: true no debe escribir nada');
  escudo.desbloquear();
  assert.strictEqual(sim.simulado, true);
  assert.strictEqual(sim.deudas_abiertas_antes, 1);
  assert.strictEqual(sim.deudas_abiertas_despues, 0);
  assert.strictEqual(sim.movimientos_creados, 1);
  assert.strictEqual(env.recetas.listarDeudas({ abiertas: true }).length, 2, 'La simulación no modificó la hoja');

  // simular: false en 1 lock + 1 _persistir salda ambas deudas
  let locks = 0;
  let persistirs = 0;
  const origLock = env.movService._acquireLock.bind(env.movService);
  const origPers = env.movService._persistir.bind(env.movService);
  env.movService._acquireLock = (...a) => { locks++; return origLock(...a); };
  env.movService._persistir = (...a) => { persistirs++; return origPers(...a); };

  const real1 = conContextoDePrueba_('encargado@test', 'ENCARGADO', () =>
    codigo.apiConciliar({ simular: false }, opts)
  );
  env.movService._acquireLock = origLock;
  env.movService._persistir = origPers;

  assert.strictEqual(locks, 1);
  assert.strictEqual(persistirs, 1);
  assert.strictEqual(real1.simulado, false);
  assert.strictEqual(real1.deudas_abiertas_antes, 2);
  assert.strictEqual(real1.deudas_abiertas_despues, 0);
  assert.strictEqual(real1.deudas_saldadas, 2);
  assert.strictEqual(real1.movimientos_creados, 2);
  assert.strictEqual(stockDe(env.repo, 'TOMATE CONC', 'CAJA'), 5);

  // Segunda ejecución seguida con simular: false -> 0 movimientos (idempotente)
  const movsAntes = env.repo.getMovimientos().length;
  const real2 = conContextoDePrueba_('encargado@test', 'ENCARGADO', () =>
    codigo.apiConciliar({ simular: false }, opts)
  );
  assert.strictEqual(real2.movimientos_creados, 0);
  assert.strictEqual(real2.deudas_abiertas_despues, 0);
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes);
  verificarInvariantesEstado(env, 'A11');
});

// ---------------------------------------------------------------------------
// 12. Aceptación 12: reintentarPendientes usa el mismo motor que ImportacionService
// ---------------------------------------------------------------------------
runTest('12. Reintento de pendientes usa el mismo motor que ImportacionService (mismo stock, movimientos y deudas)', () => {
  // Entorno A: venta conocida importada directamente por ImportacionService
  const envA = crearEntorno();
  entradaFicticia(envA, { codigo_articulo: 'TOMATE GRANEL M', codigo_envase: 'CAJA G', cajas: 10, fecha: '2026-12-01' }, 'Ana');
  envA.recetas.guardar({
    destino_articulo: 'TOMATE FORMATO M',
    destino_envase: 'CAJA F',
    modo: 'PREGUNTAR',
    origenes: [{ articulo: 'TOMATE GRANEL M', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 2,
    desde: '2026-12-01'
  }, 'Admin');
  const csvA = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '501', articulo: 'TOMATE FORMATO M', envase: 'CAJA F', cajas: 25 })
  ]);
  envA.imp.confirmar(csvA, envA.imp.previsualizar(csvA).hash, 'Ana');

  // Entorno B: misma venta inicialmente en PENDIENTES (SEGUIMIENTO_DESCONOCIDO), luego pasa a SEGUIDA y la resuelve PendientesService
  const envB = crearEntorno();
  entradaFicticia(envB, { codigo_articulo: 'TOMATE GRANEL M', codigo_envase: 'CAJA G', cajas: 10, fecha: '2026-12-01' }, 'Ana');
  envB.recetas.guardar({
    destino_articulo: 'DESCONOCIDO FORMATO M',
    destino_envase: 'CAJA F',
    modo: 'PREGUNTAR',
    origenes: [{ articulo: 'TOMATE GRANEL M', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 2,
    desde: '2026-12-01'
  }, 'Admin');
  const csvB = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '501', articulo: 'DESCONOCIDO FORMATO M', envase: 'CAJA F', cajas: 25 })
  ]);
  envB.imp.confirmar(csvB, envB.imp.previsualizar(csvB).hash, 'Ana');
  assert.strictEqual(envB.repo.getPendientes().length, 1);

  envB.repo.upsertReglaClasificacion({
    id: 'R-DESC-M',
    atributo: 'SEGUIMIENTO',
    valor: 'SI',
    prioridad: 1,
    articulo_contiene: 'DESCONOCIDO FORMATO M',
    activo: true
  });
  envB.catalogo.invalidarCache();
  const reint = envB.pend.reintentarPendientes('Ana');
  assert.strictEqual(reint.aplicados.SEGUIMIENTO_DESCONOCIDO, 1);

  // Ambos motores producen exactamente: -10 granel, +20 CONFECCION, +5 PENDIENTE_ORIGEN, -25 SALIDA, 5 en DEUDA
  assert.strictEqual(stockDe(envA.repo, 'TOMATE GRANEL M', 'CAJA G'), 0);
  assert.strictEqual(stockDe(envB.repo, 'TOMATE GRANEL M', 'CAJA G'), 0);
  assert.strictEqual(stockDe(envA.repo, 'TOMATE FORMATO M', 'CAJA F'), 0);
  assert.strictEqual(stockDe(envB.repo, 'DESCONOCIDO FORMATO M', 'CAJA F'), 0);
  assert.strictEqual(envA.recetas.listarDeudas({ abiertas: true })[0].cajas, 5);
  assert.strictEqual(envB.recetas.listarDeudas({ abiertas: true })[0].cajas, 5);

  const tiposA = envA.repo.getMovimientos().map(m => `${m.tipo_movimiento}:${m.motivo_ajuste}:${m.cajas}`).sort();
  const tiposB = envB.repo.getMovimientos().map(m => `${m.tipo_movimiento}:${m.motivo_ajuste}:${m.cajas}`).sort();
  assert.deepStrictEqual(tiposA, tiposB);
  verificarInvariantesEstado(envA, 'A12-A');
  verificarInvariantesEstado(envB, 'A12-B');
});

// ---------------------------------------------------------------------------
// 13. Pureza de MotorConciliacion.js (sin Sheets/PropertiesService, funciones terminadas en _)
// ---------------------------------------------------------------------------
runTest('13. MotorConciliacion.js es puro (sin Sheets/PropertiesService) y todas sus funciones globales terminan en _', () => {
  const codigoMotor = fs.readFileSync(path.join(__dirname, '..', 'src', 'importacion', 'MotorConciliacion.js'), 'utf8');
  const sinComentarios = codigoMotor.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  for (const prohibido of ['SpreadsheetApp', 'PropertiesService', 'DriveApp', 'UrlFetchApp', 'Session.']) {
    assert.strictEqual(sinComentarios.includes(prohibido), false, `MotorConciliacion.js no debe referenciar ${prohibido}`);
  }
  const fns = [...codigoMotor.matchAll(/^function\s+([A-Za-z0-9_$]+)\s*\(/gm)].map(m => m[1]);
  assert.ok(fns.includes('resolverSalida_'));
  assert.ok(fns.includes('saldarDeudas_'));
  for (const nombre of fns) {
    assert.ok(nombre.endsWith('_'), `Función global ${nombre} en MotorConciliacion.js debe terminar en _`);
  }
  assert.strictEqual(typeof resolverSalida_, 'function');
  assert.strictEqual(typeof saldarDeudas_, 'function');
});

// ---------------------------------------------------------------------------
// 14. Invariantes en 30 semillas aleatorias (todo de una vez vs por trozos / reordenado)
// ---------------------------------------------------------------------------
runTest('14. Invariantes (30 semillas aleatorias): consistencia, stock >= 0, FIFO, balance, ventas exactas e idempotencia por trozos/orden', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rng = crearPrng(seed * 104729);

    function configurarRecetas(env) {
      // Receta FIJO (rendimiento 1 o 2 según semilla)
      const rendFijo = seed % 2 === 0 ? 2 : 1;
      env.recetas.guardar({
        destino_articulo: 'TOMATE PACK FIJO',
        destino_envase: 'CAJA P',
        modo: 'FIJO',
        origenes: [{ articulo: 'TOMATE GRANEL UNO', envase: 'CAJA G', prioridad: 1 }],
        rendimiento: rendFijo,
        desde: '2026-12-01'
      }, 'Admin');

      // Receta PREGUNTAR con 2 orígenes por prioridad
      env.recetas.guardar({
        destino_articulo: 'TOMATE PACK PREG',
        destino_envase: 'CAJA P',
        modo: 'PREGUNTAR',
        origenes: [
          { articulo: 'TOMATE GRANEL DOS', envase: 'CAJA G', prioridad: 1 },
          { articulo: 'TOMATE GRANEL TRES', envase: 'CAJA G', prioridad: 2 }
        ],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');

      // Receta EQUIVALENTE
      env.recetas.guardar({
        destino_articulo: 'TOMATE EQUIV',
        destino_envase: 'CAJA EQ',
        modo: 'EQUIVALENTE',
        origenes: [{ articulo: 'TOMATE EQUIV', envase: 'CAJA GEN', prioridad: 1 }],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');

      // Cascada 2 niveles: TOMATE CASC A <- TOMATE CASC B <- TOMATE CASC C
      env.recetas.guardar({
        destino_articulo: 'TOMATE CASC B',
        destino_envase: 'CAJA B',
        modo: 'FIJO',
        origenes: [{ articulo: 'TOMATE CASC C', envase: 'CAJA C', prioridad: 1 }],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');
      env.recetas.guardar({
        destino_articulo: 'TOMATE CASC A',
        destino_envase: 'CAJA A',
        modo: 'FIJO',
        origenes: [{ articulo: 'TOMATE CASC B', envase: 'CAJA B', prioridad: 1 }],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');

      // Anexo 1: receta con dos rendimientos distintos (1 y 0,78)
      env.recetas.guardar({
        destino_articulo: 'TOMATE DOS REND',
        destino_envase: 'CAJA DR',
        modo: 'FIJO',
        origenes: [
          { articulo: 'TOMATE GRANEL DR', envase: 'CAJA G', prioridad: 1, rendimiento: 1 },
          { articulo: 'TOMATE SABOR DR', envase: 'CAJA S', prioridad: 2, rendimiento: 0.78 }
        ],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');

      // Anexo 1: receta con origen sin envase (cualquier envase de TOMATE MULTIENV, partida más antigua)
      env.recetas.guardar({
        destino_articulo: 'TOMATE SIN ENV',
        destino_envase: 'CAJA SE',
        modo: 'PREGUNTAR',
        origenes: [
          { articulo: 'TOMATE MULTIENV', envase: '', prioridad: 1 }
        ],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');
    }

    // Generar compras y ventas aleatorias (incluyendo artículos con y sin receta, y deudas)
    const comprasDocs = [];
    const ventasDocs = [];
    let numC = seed * 1000;
    let numV = seed * 1000 + 500;

    const articulosEntrada = [
      { articulo: 'TOMATE GRANEL UNO', envase: 'CAJA G' },
      { articulo: 'TOMATE GRANEL DOS', envase: 'CAJA G' },
      { articulo: 'TOMATE GRANEL TRES', envase: 'CAJA G' },
      { articulo: 'TOMATE EQUIV', envase: 'CAJA GEN' },
      { articulo: 'TOMATE CASC C', envase: 'CAJA C' },
      { articulo: 'TOMATE DIRECTO', envase: 'CAJA D' }
    ];

    for (const item of articulosEntrada) {
      const nCompras = randInt(rng, 1, 2);
      for (let i = 0; i < nCompras; i++) {
        numC++;
        comprasDocs.push(filaRecepcion({
          numero: String(numC),
          fecha: `0${randInt(rng, 1, 3)}/12/2026`,
          articulo: item.articulo,
          envase: item.envase,
          cajas: randInt(rng, 5, 35)
        }));
      }
    }

    // Entradas para Anexo 1 (dos rendimientos + origen sin envase con 2 envases en fechas distintas)
    numC++;
    comprasDocs.push(filaRecepcion({
      numero: String(numC),
      fecha: '01/12/2026',
      articulo: 'TOMATE GRANEL DR',
      envase: 'CAJA G',
      cajas: randInt(rng, 4, 15)
    }));
    numC++;
    comprasDocs.push(filaRecepcion({
      numero: String(numC),
      fecha: '02/12/2026',
      articulo: 'TOMATE SABOR DR',
      envase: 'CAJA S',
      cajas: randInt(rng, 10, 35)
    }));
    numC++;
    comprasDocs.push(filaRecepcion({
      numero: String(numC),
      fecha: '01/12/2026',
      articulo: 'TOMATE MULTIENV',
      envase: 'CAJA M1',
      cajas: randInt(rng, 5, 18)
    }));
    numC++;
    comprasDocs.push(filaRecepcion({
      numero: String(numC),
      fecha: '02/12/2026',
      articulo: 'TOMATE MULTIENV',
      envase: 'CAJA M2',
      cajas: randInt(rng, 5, 18)
    }));

    const articulosVenta = [
      { articulo: 'TOMATE PACK FIJO', envase: 'CAJA P' },
      { articulo: 'TOMATE PACK PREG', envase: 'CAJA P' },
      { articulo: 'TOMATE EQUIV', envase: 'CAJA EQ' },
      { articulo: 'TOMATE CASC A', envase: 'CAJA A' },
      { articulo: 'TOMATE DIRECTO', envase: 'CAJA D' },
      { articulo: 'TOMATE SOLO DEUDA', envase: 'CAJA Z' },
      { articulo: 'TOMATE DOS REND', envase: 'CAJA DR' },
      { articulo: 'TOMATE SIN ENV', envase: 'CAJA SE' }
    ];

    let totalCajasVentaCsv = 0;
    for (const item of articulosVenta) {
      const nVentas = randInt(rng, 1, 2);
      for (let i = 0; i < nVentas; i++) {
        numV++;
        const cajas = randInt(rng, 3, 28);
        totalCajasVentaCsv += cajas;
        ventasDocs.push(filaVenta({
          numero: String(numV),
          fecha: `0${2 + i}/12/2026`,
          articulo: item.articulo,
          envase: item.envase,
          cajas
        }));
      }
    }

    // 1) Importar TODO DE UNA VEZ (lote: recepciones + ventas)
    const envTodo = crearEntorno();
    configurarRecetas(envTodo);
    const csvComprasTodo = crearCsv(HEADER_RECEPCIONES, comprasDocs);
    const csvVentasTodo = crearCsv(HEADER_VENTAS, ventasDocs);
    const prevTodo = envTodo.lote.previsualizar([csvComprasTodo, csvVentasTodo]);
    const confTodo = envTodo.lote.confirmar([csvComprasTodo, csvVentasTodo], prevTodo.hash_lote, 'Ana');
    assert.strictEqual(confTodo.success, true, `Semilla ${seed} todo: error`);
    verificarInvariantesEstado(envTodo, `Semilla ${seed} todo`);

    // Invariante 5: cajas vendidas === cajas de las salidas del CSV aplicables
    const movsSalidaTodo = envTodo.repo.getMovimientos().filter(m => m.tipo_movimiento === 'SALIDA');
    const sumSalidasTodo = movsSalidaTodo.reduce((s, m) => s + Number(m.cajas || 0), 0);
    assert.strictEqual(sumSalidasTodo, totalCajasVentaCsv, `Semilla ${seed} todo: salidas ${sumSalidasTodo} != CSV ${totalCajasVentaCsv}`);

    // 2A) Importar POR TROZOS Y REORDENADO en lote (1 doc por CSV, recepciones barajadas y entrelazadas con ventas)
    const envLoteTrozos = crearEntorno();
    configurarRecetas(envLoteTrozos);
    const comprasPiezasLote = comprasDocs.map(f => crearCsv(HEADER_RECEPCIONES, [f]));
    const ventasPiezasLote = ventasDocs.map(f => crearCsv(HEADER_VENTAS, [f]));
    for (let i = comprasPiezasLote.length - 1; i > 0; i--) {
      const j = randInt(rng, 0, i);
      [comprasPiezasLote[i], comprasPiezasLote[j]] = [comprasPiezasLote[j], comprasPiezasLote[i]];
    }
    const piezasBarajadas = [];
    let idxC = 0;
    let idxV = 0;
    while (idxC < comprasPiezasLote.length || idxV < ventasPiezasLote.length) {
      if (idxV < ventasPiezasLote.length && (idxC >= comprasPiezasLote.length || rng() < 0.5)) {
        piezasBarajadas.push(ventasPiezasLote[idxV++]);
      } else {
        piezasBarajadas.push(comprasPiezasLote[idxC++]);
      }
    }
    const prevLoteTrozos = envLoteTrozos.lote.previsualizar(piezasBarajadas);
    const confLoteTrozos = envLoteTrozos.lote.confirmar(piezasBarajadas, prevLoteTrozos.hash_lote, 'Ana');
    assert.strictEqual(confLoteTrozos.success, true, `Semilla ${seed} lote trozos: error`);
    verificarInvariantesEstado(envLoteTrozos, `Semilla ${seed} lote trozos`);
    assert.deepStrictEqual(
      mapaStock(envLoteTrozos.repo),
      mapaStock(envTodo.repo),
      `Semilla ${seed}: stock final distinto entre todo de una vez y lote troceado/barajado`
    );
    assert.deepStrictEqual(
      resumenDeudasAbiertas(envLoteTrozos.repo),
      resumenDeudasAbiertas(envTodo.repo),
      `Semilla ${seed}: deudas abiertas distintas entre todo de una vez y lote troceado/barajado`
    );

    // 2B) Importar POR TROZOS SEPARADOS EN ORDEN INVERTIDO (todas las ventas primero creando deudas,
    // y después las recepciones una a una saldando las deudas automáticamente)
    const envInvertido = crearEntorno();
    configurarRecetas(envInvertido);
    const ordenInvertido = ventasDocs.map(f => crearCsv(HEADER_VENTAS, [f]))
      .concat(comprasDocs.map(f => crearCsv(HEADER_RECEPCIONES, [f])));

    for (let k = 0; k < ordenInvertido.length; k++) {
      const texto = ordenInvertido[k];
      const p = envInvertido.imp.previsualizar(texto);
      const c = envInvertido.imp.confirmar(texto, p.hash, 'Ana');
      assert.strictEqual(c.success, true, `Semilla ${seed} invertido ${k}: error`);
      const sumEstados = c.cajas_aplicadas + c.cajas_no_seguidas + c.cajas_cliente_excluido +
        c.cajas_anteriores_corte + c.cajas_serie_ignorada + c.cajas_abono +
        c.cajas_pendiente_catalogo + c.cajas_ya_importadas + c.cajas_error;
      assert.strictEqual(c.cajas_csv, sumEstados, `Semilla ${seed} invertido ${k}: integridad`);
      verificarInvariantesEstado(envInvertido, `Semilla ${seed} invertido ${k}`);
    }

    const sumSalidasInv = envInvertido.repo.getMovimientos()
      .filter(m => m.tipo_movimiento === 'SALIDA')
      .reduce((s, m) => s + Number(m.cajas || 0), 0);
    assert.strictEqual(sumSalidasInv, totalCajasVentaCsv, `Semilla ${seed} invertido: salidas ${sumSalidasInv} != CSV ${totalCajasVentaCsv}`);

    // Invariante 6: ventas primero + recepciones por trozos deja exactamente el mismo stock final y las mismas deudas abiertas
    assert.deepStrictEqual(
      mapaStock(envInvertido.repo),
      mapaStock(envTodo.repo),
      `Semilla ${seed}: stock final distinto entre todo de una vez y ventas-antes-que-entradas por trozos`
    );
    assert.deepStrictEqual(
      resumenDeudasAbiertas(envInvertido.repo),
      resumenDeudasAbiertas(envTodo.repo),
      `Semilla ${seed}: deudas abiertas distintas entre todo de una vez y ventas-antes-que-entradas por trozos`
    );
  }
});

// ---------------------------------------------------------------------------
// 15. Anexo 1 (prueba 1): Receta con dos orígenes de rendimiento distinto (1 y 0,78) + sobrante en destino
// ---------------------------------------------------------------------------
runTest('15. Anexo 1: receta con dos orígenes de rendimiento distinto (1 y 0,78) consume en orden con su rendimiento y deja sobrante en destino', () => {
  // Validación en validarRecetaPura_
  const valOk = validarRecetaPura_({
    destino_articulo: 'TOMATE ROSA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    rendimiento: 1,
    origenes: [
      { articulo: 'TOMATE ROSA GRANEL', envase: 'CAJA G', prioridad: 1, rendimiento: 1 },
      { articulo: 'TOMATE ROSA SABOR', envase: 'CAJA S', prioridad: 2, rendimiento: 0.78 }
    ],
    desde: '2026-12-01'
  }, [], '2026-12-01');
  assert.strictEqual(valOk.origenes[0].rendimiento, 1);
  assert.strictEqual(valOk.origenes[1].rendimiento, 0.78);

  assert.throws(() => validarRecetaPura_({
    destino_articulo: 'TOMATE ROSA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    rendimiento: 1,
    origenes: [{ articulo: 'TOMATE ROSA SABOR', envase: 'CAJA S', prioridad: 1, rendimiento: 0 }],
    desde: '2026-12-01'
  }, [], '2026-12-01'), /rendimiento del origen/i);

  // Caso A: prio 1 (rend 1, stock 10) + prio 2 (rend 0,78, stock 50), venta de 20
  // -> 10 de prio 1 (fabrica 10), faltan 10 -> ceil(10/0.78)=13 de prio 2 (floor(13*0.78)=10), total 20
  const env = crearEntorno();
  entradaFicticia(env, { codigo_articulo: 'TOMATE ROSA GRANEL', codigo_envase: 'CAJA G', cajas: 10, fecha: '2026-12-01' }, 'Ana');
  entradaFicticia(env, { codigo_articulo: 'TOMATE ROSA SABOR', codigo_envase: 'CAJA S', cajas: 50, fecha: '2026-12-01' }, 'Ana');
  env.recetas.guardar({
    destino_articulo: 'TOMATE ROSA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    rendimiento: 1,
    origenes: [
      { articulo: 'TOMATE ROSA GRANEL', envase: 'CAJA G', prioridad: 1, rendimiento: 1 },
      { articulo: 'TOMATE ROSA SABOR', envase: 'CAJA S', prioridad: 2, rendimiento: 0.78 }
    ],
    desde: '2026-12-01'
  }, 'Admin');

  const csvA = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '1501', articulo: 'TOMATE ROSA 500', envase: 'EPS 106', cajas: 20 })
  ]);
  const confA = env.imp.confirmar(csvA, env.imp.previsualizar(csvA).hash, 'Ana');
  assert.strictEqual(confA.success, true);
  assert.strictEqual(confA.cajas_con_deuda, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE ROSA GRANEL', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE ROSA SABOR', 'CAJA S'), 37);
  assert.strictEqual(stockDe(env.repo, 'TOMATE ROSA 500', 'EPS 106'), 0);
  verificarInvariantesEstado(env, 'A15-A');

  // Caso B: sobrante por redondeo en destino con dos orígenes de rendimiento distinto (1 y 2)
  // prio 1 (rend 1, stock 5) + prio 2 (rend 2, stock 20), venta de 10
  // -> 5 de prio 1 (fabrica 5), faltan 5 -> ceil(5/2)=3 de prio 2 (fabrica 6) -> total 11, sobra 1 en destino
  const envSobra = crearEntorno();
  entradaFicticia(envSobra, { codigo_articulo: 'TOMATE ORIG 1', codigo_envase: 'CAJA G', cajas: 5, fecha: '2026-12-01' }, 'Ana');
  entradaFicticia(envSobra, { codigo_articulo: 'TOMATE ORIG 2', codigo_envase: 'CAJA G', cajas: 20, fecha: '2026-12-01' }, 'Ana');
  envSobra.recetas.guardar({
    destino_articulo: 'TOMATE DEST SOBRA',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    rendimiento: 1,
    origenes: [
      { articulo: 'TOMATE ORIG 1', envase: 'CAJA G', prioridad: 1, rendimiento: 1 },
      { articulo: 'TOMATE ORIG 2', envase: 'CAJA G', prioridad: 2, rendimiento: 2 }
    ],
    desde: '2026-12-01'
  }, 'Admin');
  const csvB = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '1502', articulo: 'TOMATE DEST SOBRA', envase: 'EPS 106', cajas: 10 })
  ]);
  envSobra.imp.confirmar(csvB, envSobra.imp.previsualizar(csvB).hash, 'Ana');
  assert.strictEqual(stockDe(envSobra.repo, 'TOMATE ORIG 1', 'CAJA G'), 0);
  assert.strictEqual(stockDe(envSobra.repo, 'TOMATE ORIG 2', 'CAJA G'), 17);
  assert.strictEqual(stockDe(envSobra.repo, 'TOMATE DEST SOBRA', 'EPS 106'), 1, 'La caja sobrante debe quedar en stock del destino');
  verificarInvariantesEstado(envSobra, 'A15-B');

  // Caso C: saldarDeudas_ también usa rendimiento por origen (1 y 0,78)
  const envDeuda = crearEntorno();
  envDeuda.recetas.guardar({
    destino_articulo: 'TOMATE ROSA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    rendimiento: 1,
    origenes: [
      { articulo: 'TOMATE ROSA GRANEL', envase: 'CAJA G', prioridad: 1, rendimiento: 1 },
      { articulo: 'TOMATE ROSA SABOR', envase: 'CAJA S', prioridad: 2, rendimiento: 0.78 }
    ],
    desde: '2026-12-01'
  }, 'Admin');
  envDeuda.imp.confirmar(csvA, envDeuda.imp.previsualizar(csvA).hash, 'Ana');
  assert.strictEqual(envDeuda.recetas.listarDeudas({ abiertas: true })[0].cajas, 20);
  const csvRec = crearCsv(HEADER_RECEPCIONES, [
    filaRecepcion({ numero: '1510', fecha: '03/12/2026', articulo: 'TOMATE ROSA GRANEL', envase: 'CAJA G', cajas: 10 }),
    filaRecepcion({ numero: '1511', fecha: '03/12/2026', articulo: 'TOMATE ROSA SABOR', envase: 'CAJA S', cajas: 20 })
  ]);
  const confRec = envDeuda.imp.confirmar(csvRec, envDeuda.imp.previsualizar(csvRec).hash, 'Ana');
  assert.strictEqual(confRec.deudas_saldadas, 1);
  assert.strictEqual(stockDe(envDeuda.repo, 'TOMATE ROSA GRANEL', 'CAJA G'), 0);
  assert.strictEqual(stockDe(envDeuda.repo, 'TOMATE ROSA SABOR', 'CAJA S'), 7);
  verificarInvariantesEstado(envDeuda, 'A15-C');
});

// ---------------------------------------------------------------------------
// 16. Anexo 1 (prueba 2): Origen sin envase consume primero la partida más antigua, sea del envase que sea
// ---------------------------------------------------------------------------
runTest('16. Anexo 1: origen sin envase con stock en dos envases consume la partida más antigua sea del envase que sea', () => {
  // Validaciones de validarRecetaPura_: sin envase permitido en FIJO y PREGUNTAR, rechazado en EQUIVALENTE;
  // dos orígenes con el mismo artículo (uno sin envase y otro con envase) son válidos.
  const valMix = validarRecetaPura_({
    destino_articulo: 'TOMATE ROSA 500',
    destino_envase: 'EPS 106',
    modo: 'PREGUNTAR',
    rendimiento: 1,
    origenes: [
      { articulo: 'TOMATE ROSA SABOR', envase: 'CAJA MADERA', prioridad: 1, rendimiento: 0.8 },
      { articulo: 'TOMATE ROSA SABOR', envase: '', prioridad: 2, rendimiento: 0.78 }
    ],
    desde: '2026-12-01'
  }, [], '2026-12-01');
  assert.strictEqual(valMix.origenes.length, 2);
  assert.strictEqual(valMix.origenes[0].envase, 'CAJA MADERA');
  assert.strictEqual(valMix.origenes[1].envase, '');

  assert.throws(() => validarRecetaPura_({
    destino_articulo: 'TOMATE EQ',
    destino_envase: 'CAJA X',
    modo: 'EQUIVALENTE',
    rendimiento: 1,
    origenes: [{ articulo: 'TOMATE EQ', envase: '', prioridad: 1 }],
    desde: '2026-12-01'
  }, [], '2026-12-01'), /EQUIVALENTE/i);

  // Stock en dos envases con fechas intercaladas:
  // 01/12 CAJA CARTON (8) -> 02/12 CAJA MADERA (10) -> 03/12 CAJA CARTON (12)
  const env = crearEntorno();
  entradaFicticia(env, { codigo_articulo: 'TOMATE SABOR G', codigo_envase: 'CAJA CARTON', cajas: 8, fecha: '2026-12-01' }, 'Ana');
  entradaFicticia(env, { codigo_articulo: 'TOMATE SABOR G', codigo_envase: 'CAJA MADERA', cajas: 10, fecha: '2026-12-02' }, 'Ana');
  entradaFicticia(env, { codigo_articulo: 'TOMATE SABOR G', codigo_envase: 'CAJA CARTON', cajas: 12, fecha: '2026-12-03' }, 'Ana');

  env.recetas.guardar({
    destino_articulo: 'TOMATE ROSA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    rendimiento: 1,
    origenes: [{ articulo: 'TOMATE SABOR G', envase: '', prioridad: 1 }],
    desde: '2026-12-01'
  }, 'Admin');

  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '1601', articulo: 'TOMATE ROSA 500', envase: 'EPS 106', cajas: 15 })
  ]);
  const conf = env.imp.confirmar(csv, env.imp.previsualizar(csv).hash, 'Ana');
  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.cajas_con_deuda, 0);

  // Debe consumir primero los 8 de CAJA CARTON (01/12) y luego 7 de CAJA MADERA (02/12),
  // sin tocar los 12 de CAJA CARTON del 03/12.
  assert.strictEqual(stockDe(env.repo, 'TOMATE SABOR G', 'CAJA CARTON'), 12);
  assert.strictEqual(stockDe(env.repo, 'TOMATE SABOR G', 'CAJA MADERA'), 3);
  assert.strictEqual(stockDe(env.repo, 'TOMATE ROSA 500', 'EPS 106'), 0);

  const capas = env.repo.getCapasFifo().filter(c => c.codigo_articulo === 'TOMATE SABOR G');
  const capa01 = capas.find(c => c.fecha_capa === '2026-12-01');
  const capa02 = capas.find(c => c.fecha_capa === '2026-12-02');
  const capa03 = capas.find(c => c.fecha_capa === '2026-12-03');
  assert.strictEqual(Number(capa01.cajas_restantes), 0);
  assert.strictEqual(Number(capa02.cajas_restantes), 3);
  assert.strictEqual(Number(capa03.cajas_restantes), 12);
  verificarInvariantesEstado(env, 'A16');
});

// ---------------------------------------------------------------------------
// 17. Anexo 1 (prueba 3): Receta antigua sin rendimiento por origen se comporta exactamente igual que antes
// ---------------------------------------------------------------------------
runTest('17. Anexo 1: receta antigua sin rendimiento por origen se comporta exactamente igual que antes', () => {
  const env = crearEntorno();
  entradaFicticia(env, { codigo_articulo: 'TOMATE ANT 1', codigo_envase: 'CAJA G', cajas: 2, fecha: '2026-12-01' }, 'Ana');
  entradaFicticia(env, { codigo_articulo: 'TOMATE ANT 2', codigo_envase: 'CAJA G', cajas: 3, fecha: '2026-12-01' }, 'Ana');

  const rec = env.recetas.guardar({
    destino_articulo: 'TOMATE DEST ANT',
    destino_envase: 'CAJA D',
    modo: 'FIJO',
    rendimiento: 1.2,
    origenes: [
      { articulo: 'TOMATE ANT 1', envase: 'CAJA G', prioridad: 1 },
      { articulo: 'TOMATE ANT 2', envase: 'CAJA G', prioridad: 2 }
    ],
    desde: '2026-12-01'
  }, 'Admin');
  // Los orígenes guardados no añaden campo rendimiento si no se proporcionó
  assert.strictEqual(rec.origenes[0].rendimiento, undefined);
  assert.strictEqual(rec.origenes[1].rendimiento, undefined);

  // Venta de 6 con rend 1.2: ceil(6/1.2)=5 cajas totales de origen (2 de ANT 1 + 3 de ANT 2) -> floor(5*1.2)=6 fabricadas
  const csv = crearCsv(HEADER_VENTAS, [
    filaVenta({ numero: '1701', articulo: 'TOMATE DEST ANT', envase: 'CAJA D', cajas: 6 })
  ]);
  const conf = env.imp.confirmar(csv, env.imp.previsualizar(csv).hash, 'Ana');
  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.cajas_con_deuda, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE ANT 1', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE ANT 2', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE DEST ANT', 'CAJA D'), 0);
  verificarInvariantesEstado(env, 'A17');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-062: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
