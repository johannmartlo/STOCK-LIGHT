/**
 * STOCK-LIGHT — Suite de pruebas T-078 (Origen por disponibilidad)
 *
 * Verifica los 9 puntos de aceptación de T-078, la equivalencia directa con el
 * reparto caja a caja, la copia de configuración T-073 y el selector de Ajustes
 * en src/ui/app.html.
 *
 * Usa exclusivamente test/helpers/mockSheets.js y datos inventados (D-015).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const { crearEntorno: crearEntornoMock } = require('./helpers/mockSheets');
const { normalizarNombre } = require('../src/Normalizacion');
const { SCHEMA_DEFINITIONS } = require('../src/Repository');
const { CatalogoService } = require('../src/CatalogoService');
const { RecetasService, validarRecetaPura_ } = require('../src/Recetas');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { ConfiguracionService } = require('../src/ConfiguracionService');
const { _repartirPorDisponibilidadMotor_ } = require('../src/importacion/MotorConciliacion');

const ROOT_DIR = path.resolve(__dirname, '..');
const HEADER_RECEPCIONES = 'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad';
const HEADER_VENTAS = fs.readFileSync(path.join(__dirname, 'fixtures', 'csv', 'ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];

let passed = 0;
let failed = 0;
let seqEnt = 0;

async function runTest(nombre, fn) {
  try {
    await fn();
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

function cajasEs(valor) {
  const s = String(valor).replace('.', ',');
  return s.includes(',') ? s : `${s},000`;
}

function filaRecepcion({
  serie = 'REC',
  fecha = '01/12/2026',
  numero = '100',
  linea = 1,
  emisor = 'PROVEEDOR FICTICIO',
  articulo = 'TOMATE VARIEDAD X GG',
  envase = 'CAJA CARTON',
  cajas = 10,
  partida = ''
}) {
  return [
    'ALMACEN FICTICIO',
    fecha,
    `${serie}/${numero} (${linea})`,
    articulo,
    envase,
    cajasEs(cajas),
    emisor,
    partida || `LOTE-${numero}-${linea}`,
    '0'
  ].join(';');
}

function filaVenta({
  serie = 'AVT99',
  fecha = '02/12/2026',
  numero = '200',
  linea = 1,
  cliente = 'CLIENTE FICTICIO',
  articulo = 'TOMATE VARIEDAD X M',
  envase = 'CAJA CARTON',
  cajas = 10,
  kg = 50
}) {
  return [
    fecha, `REF-${serie}-${numero}`, String(numero), `${serie}/${numero} (${linea})`,
    cliente, articulo, cajasEs(cajas), String(cajas), '0', String(kg).replace('.', ','), envase, '0', ''
  ].join(';');
}

function crearCsv(header, filas) {
  return [header, ...filas].join('\n');
}

function crearEntorno(opciones = {}) {
  const base = crearEntornoMock();
  const repo = base.repo;
  repo.provisionDatabase();

  repo.upsertReglaClasificacion({
    id: 'R-SEG-TOMATE',
    atributo: 'SEGUIMIENTO',
    valor: 'SI',
    prioridad: 10,
    articulo_contiene: 'TOMATE',
    articulo_excluye: '',
    envase_contiene: '',
    envase_excluye: '',
    activo: true
  });

  const reloj = opciones.reloj || (() => new Date('2026-12-05T10:00:00Z'));
  const catalogo = new CatalogoService({ repository: repo });
  const recetas = new RecetasService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    lockService: base.lockService,
    reloj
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
    fuenteEntradas: 'RECEPCIONES',
    clientesExcluidos: [],
    clientesFechaEntrega: []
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
    reloj
  };
}

function confirmarCsv(imp, csv, usuario = 'Ana') {
  const prev = imp.previsualizar(csv);
  return imp.confirmar(csv, prev.hash, usuario);
}

function entrada(env, { codigo_articulo, codigo_envase, cajas, fecha = '2026-12-01', proveedor = 'PROVEEDOR FICTICIO', partida = '' }) {
  seqEnt++;
  return env.movService.registrarEntrada({
    id_documento: `DOC-T078-${seqEnt}`,
    tipo_documento: 'COMPRA',
    serie: 'REC',
    numero: String(1000 + seqEnt),
    fecha_documento: fecha,
    entidad_nombre: proveedor
  }, [{
    codigo_articulo,
    codigo_envase,
    cajas,
    partida
  }], 'Ana');
}

function stockDe(repo, articulo, envase) {
  const art = normalizarNombre(articulo);
  const env = normalizarNombre(envase);
  const fila = repo.getStockActual().find(s =>
    normalizarNombre(s.codigo_articulo) === art && normalizarNombre(s.codigo_envase) === env
  );
  return fila ? Number(fila.cajas_actuales || 0) : 0;
}

function repartirCajaACajaFuerzaBruta_(stocks, cantidad) {
  const rem = stocks.slice();
  const asignado = new Array(stocks.length).fill(0);
  for (let b = 0; b < cantidad; b++) {
    let bestIdx = -1;
    let bestVal = 0;
    for (let i = 0; i < rem.length; i++) {
      if (rem[i] > bestVal) {
        bestVal = rem[i];
        bestIdx = i;
      }
    }
    if (bestIdx < 0) break;
    rem[bestIdx]--;
    asignado[bestIdx]++;
  }
  return asignado;
}

async function main() {
  console.log('\n================================================================');
  console.log(' TEST SUITE T-078 — ORIGEN POR DISPONIBILIDAD');
  console.log('================================================================\n');

  // ---------------------------------------------------------------------------
  // 1. Cuatro ejemplos exactos del punto 3.2, equivalencia caja a caja y vista previa
  // ---------------------------------------------------------------------------
  await runTest('1. Cuatro ejemplos exactos (300/100->150, 300/100->250, 140/130->60, 100/100->5), cálculo directo = caja a caja y vista previa', () => {
    const casos = [
      { gg: 300, g: 100, venta: 150, espGG: 150, espG: 0, textoEsp: '150 Variedad X M: 150 de GG (había GG 300 y G 100)' },
      { gg: 300, g: 100, venta: 250, espGG: 225, espG: 25, textoEsp: '250 Variedad X M: 225 de GG y 25 de G (había GG 300 y G 100)' },
      { gg: 140, g: 130, venta: 60, espGG: 35, espG: 25, textoEsp: '60 Variedad X M: 35 de GG y 25 de G (había GG 140 y G 130)' },
      { gg: 100, g: 100, venta: 5, espGG: 3, espG: 2, textoEsp: '5 Variedad X M: 3 de GG y 2 de G (había GG 100 y G 100)' }
    ];

    for (const c of casos) {
      const env = crearEntorno();
      entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X GG', codigo_envase: 'CAJA CARTON', cajas: c.gg, fecha: '2026-12-01' });
      entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X G', codigo_envase: 'CAJA CARTON', cajas: c.g, fecha: '2026-12-01' });

      const rec = env.recetas.guardar({
        destino_articulo: 'TOMATE VARIEDAD X M',
        destino_envase: 'CAJA CARTON',
        modo: 'FIJO',
        reparto: 'DISPONIBILIDAD',
        origenes: [
          { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
          { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
        ],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');

      const csv = crearCsv(HEADER_VENTAS, [
        filaVenta({ numero: '101', articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA CARTON', cajas: c.venta })
      ]);
      const prev = env.imp.previsualizar(csv);
      assert.strictEqual(prev.recetasAplicadas.length, 1);
      assert.strictEqual(prev.recetasAplicadas[0].texto, c.textoEsp);
      assert.deepStrictEqual(prev.recetasLineas, [c.textoEsp]);

      const conf = env.imp.confirmar(csv, prev.hash, 'Ana');
      assert.strictEqual(conf.success, true);
      assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X GG', 'CAJA CARTON'), c.gg - c.espGG);
      assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X G', 'CAJA CARTON'), c.g - c.espG);
      assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X M', 'CAJA CARTON'), 0);
      assert.strictEqual(conf.recetasAplicadas[0].texto, c.textoEsp);
      assert.strictEqual(conf.recetasAplicadas[0].id_receta, rec.id_receta);

      const movsAConf = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION');
      for (const m of movsAConf) {
        assert.ok(String(m.observaciones || '').startsWith(`RECETA:${rec.id_receta};`), 'Observación RECETA:... intacta');
      }
      assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
    }

    // Verificar equivalencia exacta contra caja a caja en 200 casos aleatorios de 2 a 5 orígenes
    const rng = crearPrng(78001);
    for (let i = 0; i < 200; i++) {
      const k = randInt(rng, 2, 5);
      const stocks = [];
      for (let j = 0; j < k; j++) {
        stocks.push(randInt(rng, 0, 120));
      }
      const suma = stocks.reduce((a, b) => a + b, 0);
      const demanda = randInt(rng, 0, suma + 20);
      const esperado = repartirCajaACajaFuerzaBruta_(stocks, demanda);
      const directo = _repartirPorDisponibilidadMotor_(stocks.map(s => ({ disponibleInicial: s })), demanda);
      assert.deepStrictEqual(directo, esperado, `Fallo equivalencia semilla i=${i} stocks=${stocks} demanda=${demanda}`);
    }
  });

  // ---------------------------------------------------------------------------
  // 2. Stock propio del destino + reparto por disponibilidad del resto
  // ---------------------------------------------------------------------------
  await runTest('2. Hay 20 cajas de M y se venden 50: gasta las 20 de M y reparte las 30 restantes por disponibilidad', () => {
    const env = crearEntorno();
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X M', codigo_envase: 'CAJA CARTON', cajas: 20, fecha: '2026-12-01' });
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X GG', codigo_envase: 'CAJA CARTON', cajas: 140, fecha: '2026-12-01' });
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X G', codigo_envase: 'CAJA CARTON', cajas: 130, fecha: '2026-12-01' });

    env.recetas.guardar({
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      reparto: 'DISPONIBILIDAD',
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');

    const csv = crearCsv(HEADER_VENTAS, [
      filaVenta({ numero: '201', articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA CARTON', cajas: 50 })
    ]);
    const conf = confirmarCsv(env.imp, csv, 'Ana');
    assert.strictEqual(conf.success, true);
    // 20 propias + 30 faltan -> 20 de GG (baja de 140 a 120) y 10 de G (baja de 130 a 120)
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X M', 'CAJA CARTON'), 0);
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X GG', 'CAJA CARTON'), 120);
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X G', 'CAJA CARTON'), 120);
    assert.strictEqual(conf.recetasAplicadas[0].cajas, 30);
    assert.strictEqual(conf.recetasAplicadas[0].texto, '30 Variedad X M: 20 de GG y 10 de G (había GG 140 y G 130)');
    assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
  });

  // ---------------------------------------------------------------------------
  // 3. FIFO respetado dentro de cada origen
  // ---------------------------------------------------------------------------
  await runTest('3. Dentro de cada origen se respeta el FIFO: se consume antes la partida más antigua', () => {
    const env = crearEntorno();
    // GG: 40 del 01/12 (PROV A) + 100 del 03/12 (PROV B) = 140
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X GG', codigo_envase: 'CAJA CARTON', cajas: 40, fecha: '2026-12-01', proveedor: 'PROV A', partida: 'GG-ANTIGUA' });
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X GG', codigo_envase: 'CAJA CARTON', cajas: 100, fecha: '2026-12-03', proveedor: 'PROV B', partida: 'GG-NUEVA' });
    // G: 15 del 02/12 (PROV C) + 115 del 04/12 (PROV D) = 130
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X G', codigo_envase: 'CAJA CARTON', cajas: 15, fecha: '2026-12-02', proveedor: 'PROV C', partida: 'G-ANTIGUA' });
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X G', codigo_envase: 'CAJA CARTON', cajas: 115, fecha: '2026-12-04', proveedor: 'PROV D', partida: 'G-NUEVA' });

    env.recetas.guardar({
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      reparto: 'DISPONIBILIDAD',
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');

    // Faltan 60 -> 35 de GG y 25 de G
    const csv = crearCsv(HEADER_VENTAS, [
      filaVenta({ numero: '301', fecha: '05/12/2026', articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA CARTON', cajas: 60 })
    ]);
    const conf = confirmarCsv(env.imp, csv, 'Ana');
    assert.strictEqual(conf.success, true);

    const capas = env.repo.getCapasFifo();
    const cGg1 = capas.find(c => c.partida === 'GG-ANTIGUA');
    const cGg2 = capas.find(c => c.partida === 'GG-NUEVA');
    const cG1 = capas.find(c => c.partida === 'G-ANTIGUA');
    const cG2 = capas.find(c => c.partida === 'G-NUEVA');

    assert.strictEqual(Number(cGg1.cajas_restantes), 5, 'GG antigua (40) debe quedar en 5');
    assert.strictEqual(Number(cGg2.cajas_restantes), 100, 'GG nueva (100) intacta');
    assert.strictEqual(Number(cG1.cajas_restantes), 0, 'G antigua (15) agotada antes que la nueva');
    assert.strictEqual(Number(cG2.cajas_restantes), 105, 'G nueva (115) consume los 10 restantes');
    assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
  });

  // ---------------------------------------------------------------------------
  // 4. Stock directo insuficiente + cascada por prioridad
  // ---------------------------------------------------------------------------
  await runTest('4. Si el stock directo no llega y un origen tiene receta propia, lo que falta va por prioridad y cascada', () => {
    const env = crearEntorno();
    // Stock directo: GG=10, G=20. Cascada: GG <- GGG (GGG tiene 50).
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X GG', codigo_envase: 'CAJA CARTON', cajas: 10, fecha: '2026-12-01' });
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X G', codigo_envase: 'CAJA CARTON', cajas: 20, fecha: '2026-12-01' });
    entrada(env, { codigo_articulo: 'TOMATE VARIEDAD X GGG', codigo_envase: 'CAJA CARTON', cajas: 50, fecha: '2026-12-01' });

    env.recetas.guardar({
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      reparto: 'DISPONIBILIDAD',
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');

    env.recetas.guardar({
      destino_articulo: 'TOMATE VARIEDAD X GG',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      origenes: [{ articulo: 'TOMATE VARIEDAD X GGG', envase: 'CAJA CARTON', prioridad: 1 }],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');

    const csv = crearCsv(HEADER_VENTAS, [
      filaVenta({ numero: '401', articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA CARTON', cajas: 50 })
    ]);
    const conf = confirmarCsv(env.imp, csv, 'Ana');
    assert.strictEqual(conf.success, true);
    // Directo: 10 GG + 20 G = 30. Faltan 20 -> prioridad 1 (GG) tira de cascada GGG -> 20 GGG consumidas
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X GG', 'CAJA CARTON'), 0);
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X G', 'CAJA CARTON'), 0);
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X GGG', 'CAJA CARTON'), 30);
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X M', 'CAJA CARTON'), 0);
    assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
  });

  // ---------------------------------------------------------------------------
  // 5. Regresión frente a main: receta sin reparto o con PRIORIDAD == main
  // ---------------------------------------------------------------------------
  await runTest('5. Una receta sin reparto o con PRIORIDAD da exactamente lo mismo que en main con las mismas ventas', () => {
    const motorMainSrc = execSync('git show main:src/importacion/MotorConciliacion.js', { cwd: ROOT_DIR, encoding: 'utf8' });
    const libroMod = require('../src/Libro');
    const normMod = require('../src/Normalizacion');
    const nombresMod = require('../src/NombresLegibles');
    const recetasMod = require('../src/Recetas');
    const idsMod = require('../src/Ids');
    const sandbox = {
      console,
      Math,
      Number,
      String,
      Array,
      Object,
      Set,
      Map,
      JSON,
      Date,
      Error,
      RegExp,
      module: { exports: {} },
      require: (reqPath) => {
        if (reqPath.endsWith('Libro')) return libroMod;
        if (reqPath.endsWith('Normalizacion')) return normMod;
        if (reqPath.endsWith('NombresLegibles')) return nombresMod;
        if (reqPath.endsWith('Recetas')) return recetasMod;
        if (reqPath.endsWith('Ids')) return idsMod;
        throw new Error('Require inesperado en sandbox main: ' + reqPath);
      }
    };
    sandbox.exports = sandbox.module.exports;
    vm.runInNewContext(motorMainSrc, sandbox, { filename: 'main_MotorConciliacion.js' });
    const motorMain = sandbox.module.exports;
    const motorActual = require('../src/importacion/MotorConciliacion');

    const crearEstadoInicial = () => {
      const movs = [
        { id_movimiento: 'M1', tipo_movimiento: 'ENTRADA', codigo_articulo: 'TOMATE FICTICIO GG', codigo_envase: 'CAJA', cajas: 60, signo: 1, fecha_negocio: '2026-12-01', id_capa_creada: 'C1', estado: 'CONFIRMADO' },
        { id_movimiento: 'M2', tipo_movimiento: 'ENTRADA', codigo_articulo: 'TOMATE FICTICIO G', codigo_envase: 'CAJA', cajas: 150, signo: 1, fecha_negocio: '2026-12-01', id_capa_creada: 'C2', estado: 'CONFIRMADO' },
        { id_movimiento: 'M3', tipo_movimiento: 'ENTRADA', codigo_articulo: 'TOMATE FICTICIO M', codigo_envase: 'CAJA', cajas: 10, signo: 1, fecha_negocio: '2026-12-01', id_capa_creada: 'C3', estado: 'CONFIRMADO' }
      ];
      return libroMod.reconstruir(movs).estado;
    };

    const recetaSinReparto = {
      id_receta: 'REC-BASE',
      destino_articulo: 'TOMATE FICTICIO M',
      destino_envase: 'CAJA',
      modo: 'FIJO',
      origenes: [
        { articulo: 'TOMATE FICTICIO GG', envase: 'CAJA', prioridad: 1 },
        { articulo: 'TOMATE FICTICIO G', envase: 'CAJA', prioridad: 2 }
      ],
      rendimiento: 1.2,
      activa: true,
      desde: '2026-12-01'
    };
    const recetaPrioridad = Object.assign({}, recetaSinReparto, { reparto: 'PRIORIDAD' });

    const ejecutarVentas = (motor, recetaObj) => {
      let estado = crearEstadoInicial();
      let seq = 0;
      const ctx = {
        recetas: [recetaObj],
        simulado: true,
        ahora: '2026-12-05T10:00:00Z',
        nextSeq: () => ++seq
      };
      const res1 = motor.resolverSalida_(estado, { articulo: 'TOMATE FICTICIO M', envase: 'CAJA', cajas: 95, fecha: '2026-12-02', linea: 1 }, ctx);
      estado = res1.estado;
      const res2 = motor.resolverSalida_(estado, { articulo: 'TOMATE FICTICIO M', envase: 'CAJA', cajas: 180, fecha: '2026-12-03', linea: 1 }, ctx);
      // Normalizar prototipos entre contextos vm para deepStrictEqual
      return JSON.parse(JSON.stringify({ res1, res2 }));
    };

    const outMain = ejecutarVentas(motorMain, recetaSinReparto);
    const outSinReparto = ejecutarVentas(motorActual, recetaSinReparto);
    const outPrioridad = ejecutarVentas(motorActual, recetaPrioridad);

    assert.deepStrictEqual(outSinReparto, outMain, 'Receta sin reparto debe coincidir exactamente con main');
    assert.deepStrictEqual(outPrioridad, outMain, 'Receta con PRIORIDAD debe coincidir exactamente con main');
  });

  // ---------------------------------------------------------------------------
  // 6. Validación en Recetas.js y migración de cabecera en Repository.js
  // ---------------------------------------------------------------------------
  await runTest('6. Validación rechaza DISPONIBILIDAD inválida y Repository añade cabecera reparto si falta', () => {
    const baseValido = {
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      reparto: 'DISPONIBILIDAD',
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ],
      rendimiento: 1,
      desde: '2026-12-01'
    };

    const okFijo = validarRecetaPura_(baseValido);
    assert.strictEqual(okFijo.reparto, 'DISPONIBILIDAD');
    const okPreg = validarRecetaPura_(Object.assign({}, baseValido, { modo: 'PREGUNTAR' }));
    assert.strictEqual(okPreg.reparto, 'DISPONIBILIDAD');
    const okDef = validarRecetaPura_({
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      origenes: [{ articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 }],
      rendimiento: 1,
      desde: '2026-12-01'
    });
    assert.strictEqual(okDef.reparto, 'PRIORIDAD');

    // Un solo origen
    assert.throws(() => validarRecetaPura_(Object.assign({}, baseValido, {
      origenes: [{ articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 }]
    })), /dos orígenes/i);

    // EQUIVALENTE
    assert.throws(() => validarRecetaPura_(Object.assign({}, baseValido, {
      modo: 'EQUIVALENTE',
      origenes: [{ articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA B', prioridad: 1 }]
    })), /FIJO o PREGUNTAR/i);

    // Con rendimiento por origen
    assert.throws(() => validarRecetaPura_(Object.assign({}, baseValido, {
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1, rendimiento: 1.2 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ]
    })), /rendimiento por origen/i);

    // Valor desconocido
    assert.throws(() => validarRecetaPura_(Object.assign({}, baseValido, {
      reparto: 'ALEATORIO'
    })), /PRIORIDAD o DISPONIBILIDAD/i);

    // Migración de cabecera en hoja RECETAS antigua de 11 columnas
    const env = crearEntorno();
    const sheetRecetas = env.ss.getSheetByName('RECETAS');
    const colsAntiguas = SCHEMA_DEFINITIONS.RECETAS.filter(c => c !== 'reparto');
    sheetRecetas.clear();
    sheetRecetas.rows = [
      colsAntiguas,
      [
        'REC-ANT', 'TOMATE ANT M', 'CAJA', 'FIJO',
        JSON.stringify([{ articulo: 'TOMATE ANT G', envase: 'CAJA', prioridad: 1 }]),
        1, true, '2026-12-01', '', 'Ana', '2026-12-01T10:00:00Z'
      ]
    ];
    env.repo.clearCache();

    const leidas = env.repo.getRecetas();
    assert.strictEqual(leidas.length, 1);
    const cabeceras = sheetRecetas.getRange(1, 1, 1, sheetRecetas.getLastColumn()).getValues()[0];
    assert.ok(cabeceras.includes('reparto'), 'Repository debe añadir la cabecera reparto si falta');
    const hid = env.recetas.obtenerReceta('TOMATE ANT M', 'CAJA', '2026-12-05');
    assert.strictEqual(hid.reparto, 'PRIORIDAD');
  });

  // ---------------------------------------------------------------------------
  // 7. Saldar deudas con reparto DISPONIBILIDAD
  // ---------------------------------------------------------------------------
  await runTest('7. Al saldar una deuda con receta DISPONIBILIDAD, se reparte igual por disponibilidad', () => {
    const env = crearEntorno();
    env.recetas.guardar({
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      reparto: 'DISPONIBILIDAD',
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');

    // Venta de 60 sin stock -> deja DEUDA de 60
    const csvVenta = crearCsv(HEADER_VENTAS, [
      filaVenta({ numero: '701', fecha: '02/12/2026', articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA CARTON', cajas: 60 })
    ]);
    const confVenta = confirmarCsv(env.imp, csvVenta, 'Ana');
    assert.strictEqual(confVenta.success, true);
    assert.strictEqual(env.recetas.listarDeudas().length, 1);

    // Llegan 140 GG y 130 G en recepción -> al confirmar se saldan deudas automáticamente
    const csvRec = crearCsv(HEADER_RECEPCIONES, [
      filaRecepcion({ numero: '702', fecha: '03/12/2026', linea: 1, articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', cajas: 140 }),
      filaRecepcion({ numero: '702', fecha: '03/12/2026', linea: 2, articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', cajas: 130 })
    ]);
    const confRec = confirmarCsv(env.imp, csvRec, 'Ana');
    assert.strictEqual(confRec.success, true);

    assert.strictEqual(env.recetas.listarDeudas().length, 0, 'La deuda debe quedar SALDADA');
    // 60 repartidas entre GG=140 y G=130 -> 35 GG y 25 G
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X GG', 'CAJA CARTON'), 105);
    assert.strictEqual(stockDe(env.repo, 'TOMATE VARIEDAD X G', 'CAJA CARTON'), 105);
    assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
  });

  // ---------------------------------------------------------------------------
  // 8. Invariantes con 20 semillas aleatorias
  // ---------------------------------------------------------------------------
  await runTest('8. Invariantes con 20 semillas aleatorias: consistencia, CONSUMOS_FIFO == consumidas, balance e idempotencia CSV', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const rng = crearPrng(78100 + seed);
      const env = crearEntorno();

      const usarRend = seed % 3 === 0 ? 1.2 : 1;
      const modo = seed % 2 === 0 ? 'PREGUNTAR' : 'FIJO';
      env.recetas.guardar({
        destino_articulo: 'TOMATE VARIEDAD X M',
        destino_envase: 'CAJA CARTON',
        modo,
        reparto: 'DISPONIBILIDAD',
        origenes: [
          { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
          { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 },
          { articulo: 'TOMATE VARIEDAD X G2', envase: 'CAJA CARTON', prioridad: 3 }
        ],
        rendimiento: usarRend,
        desde: '2026-12-01'
      }, 'Admin');

      if (seed % 4 === 0) {
        env.recetas.guardar({
          destino_articulo: 'TOMATE VARIEDAD X GG',
          destino_envase: 'CAJA CARTON',
          modo: 'FIJO',
          origenes: [{ articulo: 'TOMATE VARIEDAD X GGG', envase: 'CAJA CARTON', prioridad: 1 }],
          rendimiento: 1,
          desde: '2026-12-01'
        }, 'Admin');
      }

      const filasRec = [];
      let numRec = 100;
      const dias = ['01/12/2026', '02/12/2026', '03/12/2026'];
      for (const fecha of dias) {
        numRec++;
        filasRec.push(filaRecepcion({ numero: String(numRec), fecha, linea: 1, articulo: 'TOMATE VARIEDAD X GG', cajas: randInt(rng, 0, 80) + 1 }));
        filasRec.push(filaRecepcion({ numero: String(numRec), fecha, linea: 2, articulo: 'TOMATE VARIEDAD X G', cajas: randInt(rng, 0, 80) + 1 }));
        filasRec.push(filaRecepcion({ numero: String(numRec), fecha, linea: 3, articulo: 'TOMATE VARIEDAD X G2', cajas: randInt(rng, 0, 80) + 1 }));
        if (seed % 4 === 0) {
          filasRec.push(filaRecepcion({ numero: String(numRec), fecha, linea: 4, articulo: 'TOMATE VARIEDAD X GGG', cajas: randInt(rng, 10, 60) }));
        }
        if (rng() < 0.5) {
          filasRec.push(filaRecepcion({ numero: String(numRec), fecha, linea: 5, articulo: 'TOMATE VARIEDAD X M', cajas: randInt(rng, 1, 25) }));
        }
      }
      const csvR = crearCsv(HEADER_RECEPCIONES, filasRec);
      confirmarCsv(env.imp, csvR, 'Ana');

      const filasVen = [];
      for (let v = 1; v <= 6; v++) {
        filasVen.push(filaVenta({
          numero: String(500 + v),
          fecha: v <= 3 ? '02/12/2026' : '04/12/2026',
          articulo: 'TOMATE VARIEDAD X M',
          envase: 'CAJA CARTON',
          cajas: randInt(rng, 5, 70)
        }));
      }
      const csvV = crearCsv(HEADER_VENTAS, filasVen);
      confirmarCsv(env.imp, csvV, 'Ana');

      // Recepción adicional posterior para saldar posibles deudas
      const csvR2 = crearCsv(HEADER_RECEPCIONES, [
        filaRecepcion({ numero: '999', fecha: '05/12/2026', linea: 1, articulo: 'TOMATE VARIEDAD X GG', cajas: 50 }),
        filaRecepcion({ numero: '999', fecha: '05/12/2026', linea: 2, articulo: 'TOMATE VARIEDAD X G', cajas: 40 })
      ]);
      confirmarCsv(env.imp, csvR2, 'Ana');

      // Invariante 1: comprobarConsistencia().consistente === true
      const cons = env.movService.comprobarConsistencia();
      assert.strictEqual(cons.consistente, true, `Seed ${seed}: inconsistencia ${JSON.stringify(cons.diferencias)}`);

      // Invariante 2: suma de CONSUMOS_FIFO por capa === cajas_consumidas
      const consumosPorCapa = new Map();
      for (const c of env.repo.getConsumosFifo()) {
        consumosPorCapa.set(c.id_capa, (consumosPorCapa.get(c.id_capa) || 0) + Number(c.cajas || 0));
      }
      for (const capa of env.repo.getCapasFifo()) {
        const sumC = consumosPorCapa.get(capa.id_capa) || 0;
        assert.strictEqual(sumC, Number(capa.cajas_consumidas || 0), `Seed ${seed}: CONSUMOS_FIFO != cajas_consumidas en ${capa.id_capa}`);
      }

      // Invariante 3: stock total = entradas - ventas + destino creado - origen consumido
      const movs = env.repo.getMovimientos().filter(m => m.estado === 'CONFIRMADO');
      let entradasTot = 0;
      let ventasTot = 0;
      let destinoCreadoTot = 0;
      let origenConsumidoTot = 0;
      for (const m of movs) {
        const cj = Math.abs(Number(m.cajas || 0));
        if (m.tipo_movimiento === 'ENTRADA') entradasTot += cj;
        else if (m.tipo_movimiento === 'SALIDA') ventasTot += cj;
        else if (m.tipo_movimiento === 'AJUSTE' && m.signo === 1) destinoCreadoTot += cj;
        else if (m.tipo_movimiento === 'AJUSTE' && m.signo === -1) origenConsumidoTot += cj;
      }
      const stockTotal = env.repo.getStockActual().reduce((acc, s) => acc + Number(s.cajas_actuales || 0), 0);
      assert.strictEqual(
        stockTotal,
        entradasTot - ventasTot + destinoCreadoTot - origenConsumidoTot,
        `Seed ${seed}: balance global de stock no cuadra`
      );

      // Invariante 4: reimportar el mismo CSV no cambia nada
      const movsAntes = env.repo.getMovimientos().length;
      const stockAntes = JSON.stringify(env.repo.getStockActual());
      const reimpV = confirmarCsv(env.imp, csvV, 'Ana');
      assert.strictEqual(reimpV.yaImportado, true, `Seed ${seed}: reimportar ventas debe devolver yaImportado=true`);
      assert.strictEqual(reimpV.status, 'YA_IMPORTADO');
      assert.strictEqual(env.repo.getMovimientos().length, movsAntes);
      assert.strictEqual(JSON.stringify(env.repo.getStockActual()), stockAntes);
    }
  });

  // ---------------------------------------------------------------------------
  // 9. T-073 ConfiguracionService + UI selector en src/ui/app.html
  // ---------------------------------------------------------------------------
  await runTest('9. T-073 copia reparto a PROD y selector «Elegir origen» en app.html solo sale con >= 2 orígenes', async () => {
    // Parte A: T-073 exporta e importa reparto === 'DISPONIBILIDAD'
    const origenBase = crearEntornoMock();
    const destinoBase = crearEntornoMock();
    origenBase.repo.provisionDatabase();
    destinoBase.repo.provisionDatabase();

    const recOrigSvc = new RecetasService({
      repository: origenBase.repo,
      lockService: origenBase.lockService,
      reloj: () => new Date('2026-12-05T10:00:00Z')
    });
    recOrigSvc.guardar({
      destino_articulo: 'TOMATE VARIEDAD X M',
      destino_envase: 'CAJA CARTON',
      modo: 'FIJO',
      reparto: 'DISPONIBILIDAD',
      origenes: [
        { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
        { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
      ],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'Admin');

    const propsOrig = {
      getProperty: (k) => (k === 'BACKUP_FOLDER_ID' ? 'CARPETA_COPIAS' : ''),
      setProperty: () => {}
    };
    const propsDest = {
      store: { BACKUP_FOLDER_ID: 'CARPETA_COPIAS' },
      getProperty(k) { return this.store[k] || ''; },
      setProperty(k, v) { this.store[k] = String(v); }
    };
    const files = {};
    let seqFile = 0;
    const drive = {
      getFolderById: () => ({
        createFile: (nombre, contenido) => {
          const id = 'FILE_' + (++seqFile);
          files[id] = { nombre, contenido, getId: () => id, getBlob: () => ({ getDataAsString: () => contenido }) };
          return files[id];
        }
      }),
      getFileById: (id) => files[id] || null
    };

    const cfgOrig = new ConfiguracionService({
      repository: origenBase.repo,
      propertiesService: propsOrig,
      driveApp: drive,
      backupFolderId: 'CARPETA_COPIAS',
      reloj: () => new Date('2026-12-05T10:00:00Z')
    });
    const exp = cfgOrig.exportar();
    const cfgDest = new ConfiguracionService({
      repository: destinoBase.repo,
      propertiesService: propsDest,
      driveApp: drive,
      lockService: destinoBase.lockService,
      crearCopiaSeguridad: () => ({ ok: true, id: 'BACKUP_1' }),
      reloj: () => new Date('2026-12-05T10:05:00Z')
    });
    const prevCfg = cfgDest.previsualizar(exp.id);
    const impCfg = cfgDest.importar(exp.id, prevCfg.huella);
    assert.strictEqual(impCfg.ok, true);

    const recDest = new RecetasService({ repository: destinoBase.repo }).obtenerReceta('TOMATE VARIEDAD X M', 'CAJA CARTON', '2026-12-05');
    assert.ok(recDest);
    assert.strictEqual(recDest.reparto, 'DISPONIBILIDAD', 'T-073 debe copiar reparto=DISPONIBILIDAD a PROD');

    // Parte B: UI en src/ui/app.html
    const appHtml = fs.readFileSync(path.join(ROOT_DIR, 'src', 'ui', 'app.html'), 'utf8');
    assert.ok(appHtml.includes('id="selRecetaReparto"'), 'app.html debe definir #selRecetaReparto');
    assert.ok(appHtml.includes('Por orden') && appHtml.includes('Por disponibilidad'), 'app.html debe ofrecer Por orden y Por disponibilidad');
    assert.ok(appHtml.includes('origsValidos.length >= 2'), 'El selector reparto solo se muestra con 2 o más orígenes');

    // Comprobar flujo real de renderAjustesRecetas en VM mediante SLApp.abrirProductosYRecetas
    const match = appHtml.match(/<script>([\s\S]*?)<\/script>/);
    assert.ok(match && match[1]);

    const reg = {};
    const crearEl = (tag, idOpt) => {
      const attrs = {};
      const listeners = {};
      let html = '';
      const el = {
        tagName: String(tag).toUpperCase(),
        id: idOpt || '',
        className: '',
        value: '',
        disabled: false,
        style: {},
        children: [],
        classList: {
          _set: new Set(),
          add(c) { this._set.add(c); },
          remove(c) { this._set.delete(c); },
          toggle(c, f) { if (f === undefined) { if (this._set.has(c)) this._set.delete(c); else this._set.add(c); } else if (f) this._set.add(c); else this._set.delete(c); },
          contains(c) { return this._set.has(c); }
        },
        setAttribute(k, v) { attrs[k] = String(v); if (k === 'id') { this.id = String(v); reg[this.id] = this; } },
        getAttribute(k) { return Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null; },
        addEventListener(ev, fn) { (listeners[ev] = listeners[ev] || []).push(fn); },
        dispatch(ev) { (listeners[ev] || []).forEach(fn => fn({ target: el })); },
        appendChild(child) { el.children.push(child); return child; },
        querySelector() { return null; },
        querySelectorAll(sel) {
          if (sel === '[data-rec-orig-idx]') {
            const matches = [...html.matchAll(/data-rec-orig-idx="(\d+)"/g)];
            return matches.map(m => {
              const idS = `__recOrig_${m[1]}`;
              if (!reg[idS]) reg[idS] = crearEl('select', idS);
              reg[idS].setAttribute('data-rec-orig-idx', m[1]);
              return reg[idS];
            });
          }
          return [];
        },
        set innerHTML(val) {
          html = String(val);
          if (this === reg.panelAjRecetas) {
            const ids = ['selRecetaDestino', 'selRecetaReparto', 'btnGuardarRecetaAj', 'btnNuevaRecetaAj', 'btnRecAnadirOrigen', 'inpRecetaRend', 'inpRecetaDesde', 'btnCancelarRecetaAj'];
            for (const id of ids) {
              if (html.includes(`id="${id}"`)) {
                if (!reg[id]) reg[id] = crearEl(id.startsWith('sel') ? 'select' : 'button', id);
              } else {
                delete reg[id];
              }
            }
          } else {
            // Al inyectar viewAjustesProductos
            ['btnVolverAjustesProd', 'tabAjProductos', 'tabAjRecetas', 'ajProdError', 'ajProdOk', 'ajProdCargando', 'panelAjProductos', 'panelAjRecetas'].forEach(id => {
              if (html.includes(`id="${id}"`) && !reg[id]) reg[id] = crearEl('div', id);
            });
          }
        },
        get innerHTML() { return html; }
      };
      if (idOpt) reg[idOpt] = el;
      return el;
    };

    reg.menuAjustesDesk = crearEl('div', 'menuAjustesDesk');
    reg.hojaMasList = crearEl('div', 'hojaMasList');
    reg.mainWrap = crearEl('main', 'mainWrap');
    reg.app = crearEl('div', 'app');

    const doc = {
      readyState: 'complete',
      createElement: (t) => crearEl(t),
      getElementById: (id) => reg[id] || null,
      querySelector: (s) => (s === 'main.sl-main-wrap' ? reg.mainWrap : (s === '#hojaMas .sl2-more-list' ? reg.hojaMasList : null)),
      querySelectorAll: () => [],
      addEventListener: () => {}
    };

    const llamadasBridge = [];
    const win = {
      document: doc,
      location: { search: '', hash: '' },
      history: { replaceState: () => {} },
      addEventListener: () => {},
      SLBridge: {
        call: (fnName, payload) => {
          llamadasBridge.push({ fnName, payload });
          if (fnName === 'apiObtenerProductosAjustes') {
            return Promise.resolve({
              version_datos: '1',
              familias: [],
              tipos: [],
              reglas_parte: [],
              combinaciones_existentes: [
                { articulo: 'TOMATE VARIEDAD X M', envase: 'CAJA CARTON' },
                { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON' },
                { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON' }
              ]
            });
          }
          if (fnName === 'apiListarRecetas') {
            return Promise.resolve([
              {
                id_receta: 'REC-1',
                destino_articulo: 'TOMATE VARIEDAD X M',
                destino_envase: 'CAJA CARTON',
                modo: 'FIJO',
                reparto: 'DISPONIBILIDAD',
                origenes: [
                  { articulo: 'TOMATE VARIEDAD X GG', envase: 'CAJA CARTON', prioridad: 1 },
                  { articulo: 'TOMATE VARIEDAD X G', envase: 'CAJA CARTON', prioridad: 2 }
                ],
                rendimiento: 1,
                desde: '2026-12-01',
                activa: true
              }
            ]);
          }
          return Promise.resolve({ ok: true });
        }
      }
    };
    win.window = win;
    const sb = Object.assign({
      window: win,
      document: doc,
      console,
      setTimeout,
      clearTimeout,
      URLSearchParams,
      Intl,
      Promise
    }, win);
    vm.runInNewContext(match[1], sb, { filename: 'app_t078.js' });

    win.SLApp.aplicarRol('ADMIN');
    win.SLApp.abrirProductosYRecetas({ tab: 'recetas' });
    await new Promise(resolve => setImmediate(resolve));

    assert.ok(reg.panelAjRecetas.innerHTML.includes('Por disponibilidad'), 'La lista debe indicar Por disponibilidad');

    // Abrir formulario de nueva receta
    reg.btnNuevaRecetaAj.dispatch('click');
    reg.selRecetaDestino.value = 'TOMATE VARIEDAD X M|||CAJA CARTON';
    reg.selRecetaDestino.dispatch('change');

    // Con 1 origen seleccionado -> selector NO visible
    reg.__recOrig_0.value = 'TOMATE VARIEDAD X GG|||CAJA CARTON';
    reg.__recOrig_0.dispatch('change');
    assert.strictEqual(reg.selRecetaReparto, undefined, 'Con 1 origen no debe mostrarse #selRecetaReparto');

    // Añadir 2º origen y seleccionarlo -> selector SÍ visible
    reg.btnRecAnadirOrigen.dispatch('click');
    reg.__recOrig_1.value = 'TOMATE VARIEDAD X G|||CAJA CARTON';
    reg.__recOrig_1.dispatch('change');
    assert.ok(reg.selRecetaReparto, 'Con 2 orígenes debe mostrarse #selRecetaReparto');

    // Seleccionar Por disponibilidad y guardar
    reg.selRecetaReparto.value = 'DISPONIBILIDAD';
    reg.selRecetaReparto.dispatch('change');
    reg.btnGuardarRecetaAj.dispatch('click');
    await new Promise(resolve => setImmediate(resolve));

    const llamadaGuardar = llamadasBridge.find(l => l.fnName === 'apiGuardarReceta');
    assert.ok(llamadaGuardar, 'Debe llamar a apiGuardarReceta');
    assert.strictEqual(llamadaGuardar.payload.reparto, 'DISPONIBILIDAD');
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-078: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  process.exit(failed > 0 ? 1 : 0);
}

main();
