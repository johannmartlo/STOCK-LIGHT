/**
 * TEST SUITE T-055 — RECETAS DE CONFECCIÓN, CATÁLOGO ABIERTO Y ARREGLOS T-054
 *
 * Cubre los 14 puntos de aceptación del ticket T-055 usando exclusivamente
 * datos inventados (sin nombres reales de productos ni clientes).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno: crearEntornoMock } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService, PALETA_COLORES_V3_CATALOGO_ } = require('../src/CatalogoService');
const { RecetasService } = require('../src/Recetas');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { CierreService } = require('../src/CierreService');
const { CuadreService } = require('../src/CuadreService');
const { DescuadreService } = require('../src/DescuadreService');
const { InicioService } = require('../src/InicioService');
const { FichaVariedadService } = require('../src/FichaVariedadService');
const { OperacionesService } = require('../src/OperacionesService');
const { ParteService } = require('../src/ParteService');
const { extraerCalibreYCategoria } = require('../src/CalibreCategoria');
const { conContextoDePrueba_ } = require('../src/Seguridad');
const api = require('../src/Código');

function ejecutarConContextoUsuario_(usuario, rol, fn) {
  return conContextoDePrueba_(usuario, rol, fn);
}

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error('    ', err && err.stack ? err.stack : err);
    failed++;
  }
}

function crearEntorno(opciones = {}) {
  const base = crearEntornoMock();
  const ss = base.ss;
  const lockService = base.lockService;
  const repo = base.repo;
  repo.provisionDatabase();

  // Atributos base y seguimiento general para nuestros artículos ficticios
  repo.upsertAtributo({ nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true });
  repo.upsertAtributo({ nombre: 'VARIEDAD', descripcion: 'Variedad', activo: true });
  repo.upsertAtributo({ nombre: 'CONFECCION', descripcion: 'Confeccion', activo: true });

  if (opciones.seguirFicticios !== false) {
    repo.upsertReglaClasificacion({
      id: 'R-SEG-FIC',
      atributo: 'SEGUIMIENTO',
      valor: 'SI',
      prioridad: 10,
      articulo_contiene: 'FICTICIO',
      articulo_excluye: '',
      envase_contiene: '',
      envase_excluye: '',
      activo: true
    });
    repo.upsertReglaClasificacion({
      id: 'R-VAR-FIC',
      atributo: 'VARIEDAD',
      valor: 'FICTICIO',
      prioridad: 10,
      articulo_contiene: 'FICTICIO',
      articulo_excluye: '',
      envase_contiene: '',
      envase_excluye: '',
      activo: true
    });
    repo.saveAgrupaciones([
      {
        agrupacion: 'COMERCIAL',
        orden: 1,
        grupo: 'TOMATE FICTICIO',
        subgrupo: '',
        filtro: 'VARIEDAD=FICTICIO',
        activo: true,
        color: '#4FA37C',
        dias_aviso: 4,
        stock_bajo: 10
      }
    ]);
  }

  const reloj = opciones.reloj || (() => new Date('2026-12-02T19:00:00.000Z'));
  const movService = new MovementService({ repository: repo, lockService });
  let _seqEnt = 1;
  const registrarEntradaOrig = movService.registrarEntrada.bind(movService);
  movService.registrarEntrada = function (arg1, arg2, arg3) {
    if (arg1 && typeof arg1 === 'object' && arg1.codigo_articulo && !Array.isArray(arg2)) {
      const n = _seqEnt++;
      return registrarEntradaOrig({
        tipo_documento: 'ENTRADA',
        serie: 'ENT',
        numero: String(1000 + n),
        fecha_documento: arg1.fecha || '2026-12-01',
        entidad_nombre: arg1.proveedor || 'PROVEEDOR FICTICIO'
      }, [{
        codigo_articulo: arg1.codigo_articulo,
        codigo_envase: arg1.codigo_envase,
        cajas: arg1.cajas
      }], typeof arg2 === 'string' ? arg2 : 'Ana');
    }
    return registrarEntradaOrig(arg1, arg2, arg3);
  };
  const catService = new CatalogoService({ repository: repo });
  const recetasService = new RecetasService({
    repository: repo,
    catalogoService: catService,
    movementService: movService,
    lockService,
    reloj
  });
  const impService = new ImportacionService({
    repository: repo,
    movementService: movService,
    catalogoService: catService,
    recetasService,
    lockService,
    fuenteEntradas: 'RECEPCIONES',
    clientesExcluidos: [],
    clientesFechaEntrega: []
  });
  const pendService = new PendientesService({
    repository: repo,
    movementService: movService,
    catalogoService: catService,
    recetasService,
    lockService
  });
  const cuadreService = new CuadreService({
    repository: repo,
    movementService: movService,
    catalogoService: catService,
    reloj
  });
  const descuadreService = new DescuadreService({
    repository: repo,
    movementService: movService,
    catalogoService: catService,
    recetasService,
    lockService,
    reloj
  });
  const cierreService = new CierreService({
    repository: repo,
    movementService: movService,
    catalogoService: catService,
    cuadreService,
    descuadreService,
    recetasService,
    lockService,
    reloj
  });

  return {
    ss,
    repo,
    lockService,
    movService,
    catService,
    recetasService,
    impService,
    pendService,
    cuadreService,
    descuadreService,
    cierreService,
    reloj
  };
}

function csvVentas(filas) {
  const cab = 'Fecha;Albarán;NombreCliente;NombreArticulo;NroEnvases;NombreEnvase';
  const lineas = filas.map((f, i) => [
    f.fecha || '02/12/2026',
    `${f.serie || 'AVT99'}/${f.numero || (500 + i)} (${f.linea || 1})`,
    f.cliente || 'CLIENTE FICTICIO SL',
    f.articulo,
    `${f.cajas},000`,
    f.envase
  ].join(';'));
  return [cab].concat(lineas).join('\n') + '\n';
}

function csvRecepciones(filas) {
  const cab = 'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad';
  const lineas = filas.map((f, i) => [
    'ALMACEN FICTICIO',
    f.fecha || '02/12/2026',
    `${f.serie || 'REC'}/${f.numero || (200 + i)} (${f.linea || 1})`,
    f.articulo,
    f.envase,
    `${f.cajas},000`,
    f.proveedor || 'PROVEEDOR FICTICIO',
    f.partida || `LOTE-${i + 1}`,
    '0'
  ].join(';'));
  return [cab].concat(lineas).join('\n') + '\n';
}

function stockDe(repo, art, env) {
  const fila = repo.getStockActual().find(s =>
    String(s.codigo_articulo || '').toUpperCase() === art.toUpperCase()
    && String(s.codigo_envase || '').toUpperCase() === env.toUpperCase()
  );
  return fila ? Number(fila.cajas_actuales || 0) : 0;
}

function crearPrng(semilla) {
  let s = semilla >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

console.log('\n================================================================');
console.log(' TEST SUITE T-055 — RECETAS, CATÁLOGO ABIERTO Y ARREGLOS T-054');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Receta FIJO con rendimiento 1,2
// ---------------------------------------------------------------------------
runTest('1. Receta FIJO rendimiento 1,2: 156 dest sin stock con 200 origen -> 130 A_CONFECCION FIFO, 156 CONFECCION, origen=70, dest=0', () => {
  const env = crearEntorno();
  // Dos partidas FIFO de origen (80 el 01/12 + 120 el 02/12 = 200)
  env.movService.registrarEntrada({
    codigo_articulo: 'TOMATE FICTICIO GRANEL',
    codigo_envase: 'CAJA FICTICIA',
    cajas: 80,
    fecha: '2026-12-01',
    proveedor: 'PROVEEDOR A'
  }, 'Ana');
  env.movService.registrarEntrada({
    codigo_articulo: 'TOMATE FICTICIO GRANEL',
    codigo_envase: 'CAJA FICTICIA',
    cajas: 120,
    fecha: '2026-12-02',
    proveedor: 'PROVEEDOR B'
  }, 'Ana');

  const rec = env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA FICTICIA', prioridad: 1 }],
    rendimiento: 1.2,
    desde: '2026-12-01'
  }, 'Admin');
  assert.ok(rec.id_receta.startsWith('REC-'));

  const csv = csvVentas([{
    serie: 'AVT99',
    numero: 101,
    fecha: '02/12/2026',
    articulo: 'TOMATE FICTICIO 500',
    envase: 'CAJA 500',
    cajas: 156
  }]);

  const prev = env.impService.previsualizar(csv);
  assert.ok(Array.isArray(prev.recetasLineas) && prev.recetasLineas.length === 1);
  assert.match(prev.recetasLineas[0], /156.*130.*rendimiento 1,2/i);

  const conf = env.impService.confirmar(csv, prev.hash, 'Ana');
  assert.strictEqual(conf.status, 'CONFIRMADA');
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA FICTICIA'), 70);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO 500', 'CAJA 500'), 0);

  // Verificar FIFO: la partida del 01/12 (80) se agota y la del 02/12 queda con 70
  const capasOrig = env.repo.getCapasFifo()
    .filter(c => c.codigo_articulo === 'TOMATE FICTICIO GRANEL')
    .sort((a, b) => String(a.fecha_capa).localeCompare(String(b.fecha_capa)));
  assert.strictEqual(Number(capasOrig[0].cajas_restantes), 0);
  assert.strictEqual(Number(capasOrig[1].cajas_restantes), 70);

  // Verificar movimientos creados
  const movs = env.repo.getMovimientos();
  const aConf = movs.filter(m => m.tipo_movimiento === 'AJUSTE' && m.motivo_ajuste === 'A_CONFECCION' && Number(m.signo) === -1);
  const confDest = movs.filter(m => m.tipo_movimiento === 'AJUSTE' && m.motivo_ajuste === 'CONFECCION' && Number(m.signo) === 1);
  assert.strictEqual(aConf.length, 1);
  assert.strictEqual(Number(aConf[0].cajas), 130);
  assert.ok(String(aConf[0].observaciones).includes(`RECETA:${rec.id_receta}`));
  assert.strictEqual(confDest.length, 1);
  assert.strictEqual(Number(confDest[0].cajas), 156);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 2. Dos orígenes por prioridad
// ---------------------------------------------------------------------------
runTest('2. Dos orígenes por prioridad: 50 + 30 consumidos en orden de prioridad', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO ORIGEN A', codigo_envase: 'CAJA G', cajas: 50, fecha: '2026-12-01' }, 'Ana');
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO ORIGEN B', codigo_envase: 'CAJA G', cajas: 60, fecha: '2026-12-01' }, 'Ana');

  env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [
      { articulo: 'TOMATE FICTICIO ORIGEN B', envase: 'CAJA G', prioridad: 2 },
      { articulo: 'TOMATE FICTICIO ORIGEN A', envase: 'CAJA G', prioridad: 1 }
    ],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = csvVentas([{ numero: 102, articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 80 }]);
  const prev = env.impService.previsualizar(csv);
  env.impService.confirmar(csv, prev.hash, 'Ana');

  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO ORIGEN A', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO ORIGEN B', 'CAJA G'), 30);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO 500', 'CAJA 500'), 0);

  const aConfs = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION');
  assert.strictEqual(aConfs.length, 2);
  assert.strictEqual(aConfs[0].codigo_articulo, 'TOMATE FICTICIO ORIGEN A');
  assert.strictEqual(Number(aConfs[0].cajas), 50);
  assert.strictEqual(aConfs[1].codigo_articulo, 'TOMATE FICTICIO ORIGEN B');
  assert.strictEqual(Number(aConfs[1].cajas), 30);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 3. Origen insuficiente (actualizado por T-062: crea DEUDA en vez de PENDIENTE)
// ---------------------------------------------------------------------------
runTest('3. Origen insuficiente: 20 disponibles y hacen falta 50 -> consume 20 y crea DEUDA de 30 (T-062)', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GRANEL', codigo_envase: 'CAJA G', cajas: 20, fecha: '2026-12-01' }, 'Ana');

  env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = csvVentas([{ numero: 103, articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 50 }]);
  const prev = env.impService.previsualizar(csv);
  const conf = env.impService.confirmar(csv, prev.hash, 'Ana');

  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO 500', 'CAJA 500'), 0);
  assert.strictEqual(conf.cajas_con_deuda, 30);

  // T-062: listarConfeccionesPendientes sigue devolviendo solo PENDIENTE (0), las deudas salen por listarDeudas
  assert.strictEqual(env.recetasService.listarConfeccionesPendientes('2026-12-02').length, 0);
  const deudas = env.recetasService.listarDeudas({ abiertas: true, hoy: '2026-12-02' });
  assert.strictEqual(deudas.length, 1);
  assert.strictEqual(deudas[0].estado, 'DEUDA');
  assert.strictEqual(deudas[0].cajas, 30);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 4. PREGUNTAR automático por prioridad + resolverConfeccion / descartarConfeccion sobre DEUDA (T-062)
// ---------------------------------------------------------------------------
runTest('4. PREGUNTAR automático por prioridad + resolver (idempotente, corregir, sin stock) y descartar con nota', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO G', codigo_envase: 'CAJA G', cajas: 30, fecha: '2026-12-01' }, 'Ana');
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GG', codigo_envase: 'CAJA G', cajas: 40, fecha: '2026-12-02' }, 'Ana');

  env.recetasService.guardar({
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

  // T-062: PREGUNTAR descuenta automáticamente por prioridad (G 30 + GG 26) sin crear PENDIENTE
  const csv1 = csvVentas([{ numero: 104, articulo: 'TOMATE FICTICIO M', envase: 'CAJA M', cajas: 56 }]);
  const prev1 = env.impService.previsualizar(csv1);
  assert.match(prev1.recetasLineas[0], /56.*30.*26/i);
  env.impService.confirmar(csv1, prev1.hash, 'Ana');
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO G', 'CAJA G'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GG', 'CAJA G'), 14);
  assert.strictEqual(env.recetasService.listarConfeccionesPendientes('2026-12-02').length, 0);
  assert.strictEqual(env.recetasService.listarDeudas({ abiertas: true }).length, 0);

  // Venta adicional de 34 cajas: consume las 14 restantes de GG y deja DEUDA de 20 para probar resolverConfeccion
  const csvDeuda1 = csvVentas([{ numero: 1041, articulo: 'TOMATE FICTICIO M', envase: 'CAJA M', cajas: 34 }]);
  env.impService.confirmar(csvDeuda1, env.impService.previsualizar(csvDeuda1).hash, 'Ana');
  const deudas1 = env.recetasService.listarDeudas({ abiertas: true });
  assert.strictEqual(deudas1.length, 1);
  assert.strictEqual(deudas1[0].cajas, 20);

  // Reponer 15 de G y 15 de GG para resolver manualmente la deuda con propuesta corregida
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO G', codigo_envase: 'CAJA G', cajas: 15, fecha: '2026-12-02' }, 'Ana');
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GG', codigo_envase: 'CAJA G', cajas: 15, fecha: '2026-12-02' }, 'Ana');

  // Rechazo sin stock: pedir 50 de G (solo hay 15) -> rechaza y NO cambia nada
  const movsAntes = env.repo.getMovimientos().length;
  const rechazo = ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiResolverConfeccion(deudas1[0].id, [
      { articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', cajas: 50 }
    ], { repository: env.repo, recetasService: env.recetasService })
  );
  assert.strictEqual(rechazo.success, false);
  assert.strictEqual(rechazo.errorCode, 'STOCK_INSUFICIENTE');
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO G', 'CAJA G'), 15);
  assert.strictEqual(env.recetasService.listarDeudas({ abiertas: true }).length, 1);

  // Resolver con propuesta corregida (8 G + 12 GG) + idempotencia
  const res1 = ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiResolverConfeccion(deudas1[0].id, [
      { articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', cajas: 8 },
      { articulo: 'TOMATE FICTICIO GG', envase: 'CAJA G', cajas: 12 }
    ], { repository: env.repo, recetasService: env.recetasService })
  );
  assert.strictEqual(res1.success, true);
  assert.strictEqual(res1.idempotente, false);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO G', 'CAJA G'), 7);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GG', 'CAJA G'), 3);
  assert.strictEqual(env.recetasService.listarDeudas({ abiertas: true }).length, 0);

  const movsTrasRes = env.repo.getMovimientos().length;
  const resDup = ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiResolverConfeccion(deudas1[0].id, [
      { articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', cajas: 8 }
    ], { repository: env.repo, recetasService: env.recetasService })
  );
  assert.strictEqual(resDup.success, true);
  assert.strictEqual(resDup.idempotente, true);
  assert.strictEqual(env.repo.getMovimientos().length, movsTrasRes);

  // Segunda venta sin stock suficiente (20 cajas, quedan 10 en orígenes -> 10 de deuda) para probar descartar con nota
  const csv2 = csvVentas([{ numero: 105, articulo: 'TOMATE FICTICIO M', envase: 'CAJA M', cajas: 20 }]);
  const prev2 = env.impService.previsualizar(csv2);
  env.impService.confirmar(csv2, prev2.hash, 'Ana');
  const deudas2 = env.recetasService.listarDeudas({ abiertas: true });
  assert.strictEqual(deudas2.length, 1);
  assert.strictEqual(deudas2[0].cajas, 10);

  assert.throws(() => ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiDescartarConfeccion(deudas2[0].id, '   ', { repository: env.repo, recetasService: env.recetasService })
  ), /nota es obligatoria/i);

  const movsAntesDesc = env.repo.getMovimientos().length;
  const desc = ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiDescartarConfeccion(deudas2[0].id, 'Salió de mercancía no registrada', { repository: env.repo, recetasService: env.recetasService })
  );
  assert.strictEqual(desc.success, true);
  assert.strictEqual(desc.estado, 'DESCARTADA');
  assert.strictEqual(env.repo.getMovimientos().length, movsAntesDesc);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 5. Compatibilidad BAJO_PEDIDO sin receta -> descuenta origen automático o deja DEUDA (T-062)
// ---------------------------------------------------------------------------
runTest('5. Compatibilidad BAJO_PEDIDO sin receta descuenta origen disponible automáticamente y nunca crea de la nada', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GRANEL', codigo_envase: 'CAJA G', cajas: 100, fecha: '2026-12-01' }, 'Ana');

  env.repo.upsertReglaClasificacion({
    id: 'R-BP-FIC',
    atributo: 'CONFECCION',
    valor: 'BAJO_PEDIDO',
    prioridad: 10,
    articulo_contiene: 'TOMATE FICTICIO LEGACY',
    envase_contiene: 'CAJA 500',
    activo: true,
    observaciones: JSON.stringify({ origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G' }] })
  });
  env.catService.invalidarCache();

  const csv = csvVentas([{ numero: 106, articulo: 'TOMATE FICTICIO LEGACY', envase: 'CAJA 500', cajas: 25 }]);
  const prev = env.impService.previsualizar(csv);
  env.impService.confirmar(csv, prev.hash, 'Ana');

  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA G'), 75);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO LEGACY', 'CAJA 500'), 0);
  assert.strictEqual(env.recetasService.listarConfeccionesPendientes('2026-12-02').length, 0);
  assert.strictEqual(env.recetasService.listarDeudas({ abiertas: true }).length, 0);

  // Si excede el granel (pide 90 con 75 disponibles), consume 75 y crea DEUDA de 15 (nunca crea de la nada)
  const csvExceso = csvVentas([{ numero: 1061, articulo: 'TOMATE FICTICIO LEGACY', envase: 'CAJA 500', cajas: 90 }]);
  env.impService.confirmar(csvExceso, env.impService.previsualizar(csvExceso).hash, 'Ana');
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA G'), 0);
  const deudas = env.recetasService.listarDeudas({ abiertas: true });
  assert.strictEqual(deudas.length, 1);
  assert.strictEqual(deudas[0].cajas, 15);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 6. EQUIVALENTE: 0+108 y 5+108
// ---------------------------------------------------------------------------
runTest('6. EQUIVALENTE: 0 facturada + 108 equiv -> 8 de equiv sin crear nada; 5 facturada -> 5 + 3', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO II', codigo_envase: 'CAJA GENERICA', cajas: 108, fecha: '2026-12-01' }, 'Ana');

  env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO II',
    destino_envase: 'CAJA X',
    modo: 'EQUIVALENTE',
    origenes: [{ articulo: 'TOMATE FICTICIO II', envase: 'CAJA GENERICA', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  // Caso A: 0 en CAJA X, 108 en CAJA GENERICA -> venta de 8
  const csvA = csvVentas([{ numero: 107, articulo: 'TOMATE FICTICIO II', envase: 'CAJA X', cajas: 8 }]);
  const prevA = env.impService.previsualizar(csvA);
  assert.match(prevA.recetasLineas[0], /8.*facturadas en.*descontadas de/i);
  env.impService.confirmar(csvA, prevA.hash, 'Ana');

  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO II', 'CAJA X'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO II', 'CAJA GENERICA'), 100);
  // Nada creado de la nada (0 ajustes CONFECCION)
  const confCreados = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'CONFECCION');
  assert.strictEqual(confCreados.length, 0);
  const salEquiv = env.repo.getMovimientos().find(m => m.tipo_movimiento === 'SALIDA' && m.codigo_envase === 'CAJA GENERICA');
  assert.ok(salEquiv && String(salEquiv.observaciones).includes('FACTURADO_COMO:CAJA X'));

  // Caso B: ahora entran 5 en CAJA X y se venden 8 -> 5 de CAJA X + 3 de CAJA GENERICA
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO II', codigo_envase: 'CAJA X', cajas: 5, fecha: '2026-12-02' }, 'Ana');
  const csvB = csvVentas([{ numero: 108, articulo: 'TOMATE FICTICIO II', envase: 'CAJA X', cajas: 8 }]);
  const prevB = env.impService.previsualizar(csvB);
  env.impService.confirmar(csvB, prevB.hash, 'Ana');

  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO II', 'CAJA X'), 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO II', 'CAJA GENERICA'), 97);
  assert.strictEqual(env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'CONFECCION').length, 0);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 7. Cierre: paso 3 bloqueado con pendientes históricas (PENDIENTE) y liberado al resolver (DEUDA no bloquea)
// ---------------------------------------------------------------------------
runTest('7. Cierre: paso 3 PENDIENTE con confecciones pendientes y HECHO tras resolver/descartar y marcar', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GRANEL', codigo_envase: 'CAJA G', cajas: 60, fecha: '2026-12-02' }, 'Ana');
  const receta = env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO M',
    destino_envase: 'CAJA M',
    modo: 'PREGUNTAR',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  // Sembrar una fila PENDIENTE histórica (T-055) para comprobar que el paso 3 sigue bloqueando PENDIENTE
  env.repo.appendConfeccionesPendientes([{
    id: 'CONFP-HIST-7',
    fecha: '2026-12-02',
    destino_articulo: 'TOMATE FICTICIO M',
    destino_envase: 'CAJA M',
    cajas: 20,
    id_receta: receta.id,
    documento_ref: 'AVT99/109',
    estado: 'PENDIENTE',
    resuelta_por: '',
    resuelta_en: '',
    ids_movimientos: '',
    nota: ''
  }]);

  const cierreAntes = env.cierreService.obtenerCierre('2026-12-02');
  assert.strictEqual(cierreAntes.pasos[2].clave, 'cambios');
  assert.strictEqual(cierreAntes.pasos[2].estado, 'PENDIENTE');
  assert.strictEqual(cierreAntes.pasos[2].confecciones_pendientes.length, 1);

  assert.throws(() => env.cierreService.marcarPaso('2026-12-02', 'cambios', 'HECHO', 'Ana'), /confecciones pendientes/i);

  // Resolver la pendiente y marcar paso 3 como hecho
  const pendId = cierreAntes.pasos[2].confecciones_pendientes[0].id;
  const res = env.recetasService.resolverConfeccion(pendId, [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', cajas: 20 }], 'Ana');
  assert.strictEqual(res.success, true);

  env.cierreService.marcarPaso('2026-12-02', 'cambios', 'HECHO', 'Ana');
  const cierreDespues = env.cierreService.obtenerCierre('2026-12-02');
  assert.strictEqual(cierreDespues.pasos[2].estado, 'HECHO');
  assert.strictEqual(cierreDespues.pasos[2].confecciones_pendientes.length, 0);
});

// ---------------------------------------------------------------------------
// 8. Cuadre / Descuadres: A_CONFECCION de receta no se re-propone; confirmar descuadre resuelve pendientes
// ---------------------------------------------------------------------------
runTest('8. Cuadre/Descuadres: receta FIJO ya cubierta no se re-propone; confirmar descuadre resuelve pendientes del destino', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GRANEL', codigo_envase: 'CAJA G', cajas: 100, fecha: '2026-12-02' }, 'Ana');
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO GRANEL 2', codigo_envase: 'CAJA G', cajas: 100, fecha: '2026-12-02' }, 'Ana');

  // Receta FIJO (cubierta al importar)
  env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  // Receta PREGUNTAR (T-062 también la cubre automáticamente si hay stock; para probar DescuadreService con pendiente
  // histórica, sembramos el CONFECCION sin A_CONFECCION y la fila PENDIENTE).
  const recM = env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO M',
    destino_envase: 'CAJA M',
    modo: 'PREGUNTAR',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL 2', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csv = csvVentas([
    { numero: 110, articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 40 }
  ]);
  const prev = env.impService.previsualizar(csv);
  env.impService.confirmar(csv, prev.hash, 'Ana');

  // Sembrar confección histórica sin origen descontado de TOMATE FICTICIO M + fila PENDIENTE
  env.movService.registrarAjustePositivo({
    codigo_articulo: 'TOMATE FICTICIO M',
    codigo_envase: 'CAJA M',
    cajas: 30,
    motivo: 'CONFECCION',
    fecha: '2026-12-02',
    observaciones: 'CONFECCION AVT99/111 L1'
  }, 'Ana');
  env.movService.registrarSalida({
    id_documento: 'DOC-HIST-111',
    tipo_documento: 'SALIDA',
    serie: 'AVT99',
    numero: '111',
    fecha_documento: '2026-12-02',
    entidad_nombre: 'CLIENTE FICTICIO'
  }, [{ codigo_articulo: 'TOMATE FICTICIO M', codigo_envase: 'CAJA M', cajas: 30 }], 'Ana');
  env.repo.appendConfeccionesPendientes([{
    id: 'CONFP-HIST-8',
    fecha: '2026-12-02',
    destino_articulo: 'TOMATE FICTICIO M',
    destino_envase: 'CAJA M',
    cajas: 30,
    id_receta: recM.id,
    documento_ref: 'AVT99/111',
    estado: 'PENDIENTE',
    resuelta_por: '',
    resuelta_en: '',
    ids_movimientos: '',
    nota: ''
  }]);

  // Cuadre de la noche: GRANEL coincide en 60 (ya descontado por receta), GRANEL 2 faltan 30 (hay 70 vs debería 100)
  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'TOMATE FICTICIO',
    lineas: [
      { articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', deberia: 60, hay: 60 },
      { articulo: 'TOMATE FICTICIO GRANEL 2', envase: 'CAJA G', deberia: 100, hay: 70 }
    ]
  }, 'Ana');

  const analisis = env.descuadreService.analizar('2026-12-02');
  // TOMATE FICTICIO 500 (cubierto por receta FIJO) NO aparece ni en propuestas ni en avisos
  assert.strictEqual(analisis.confeccion.some(p => p.destino.articulo === 'TOMATE FICTICIO 500'), false);
  assert.strictEqual(analisis.avisos.some(a => a.destino && a.destino.articulo === 'TOMATE FICTICIO 500'), false);

  // TOMATE FICTICIO M sí aparece propuesto desde GRANEL 2
  const propM = analisis.confeccion.find(p => p.destino.articulo === 'TOMATE FICTICIO M');
  assert.ok(propM, 'Debe proponer confección para TOMATE FICTICIO M');
  assert.strictEqual(propM.destino.cajas, 30);

  // Al confirmar la propuesta de descuadre, la confección pendiente de TOMATE FICTICIO M queda RESUELTA
  assert.strictEqual(env.recetasService.listarConfeccionesPendientes('2026-12-02').length, 1);
  const confDesc = env.descuadreService.confirmarPropuesta(propM, 'Ana');
  assert.strictEqual(confDesc.success, true);
  assert.strictEqual(env.recetasService.listarConfeccionesPendientes('2026-12-02').length, 0);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ---------------------------------------------------------------------------
// 9. Invariantes con 20 semillas aleatorias de recetas y ventas
// ---------------------------------------------------------------------------
runTest('9. Invariantes (20 semillas aleatorias): consistencia, CONSUMOS_FIFO == cajas_consumidas, balance exacto e idempotencia CSV', () => {
  const modos = ['FIJO', 'PREGUNTAR', 'EQUIVALENTE'];
  for (let seed = 1; seed <= 20; seed++) {
    const rnd = crearPrng(seed * 7919);
    const env = crearEntorno();

    const ent1 = 30 + Math.floor(rnd() * 80);
    const ent2 = 30 + Math.floor(rnd() * 80);
    const entEq = 30 + Math.floor(rnd() * 80);
    env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO ORIG 1', codigo_envase: 'CAJA A', cajas: ent1, fecha: '2026-12-01' }, 'Ana');
    env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO ORIG 2', codigo_envase: 'CAJA A', cajas: ent2, fecha: '2026-12-02' }, 'Ana');
    env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO EQ', codigo_envase: 'CAJA GEN', cajas: entEq, fecha: '2026-12-01' }, 'Ana');
    const entDestIni = Math.floor(rnd() * 15);
    if (entDestIni > 0) {
      env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO DEST', codigo_envase: 'CAJA B', cajas: entDestIni, fecha: '2026-12-01' }, 'Ana');
    }

    const modo = modos[seed % 3];
    const rend = modo === 'EQUIVALENTE' ? 1 : [1, 1.2, 1.5, 2][seed % 4];
    if (modo === 'EQUIVALENTE') {
      env.recetasService.guardar({
        destino_articulo: 'TOMATE FICTICIO EQ',
        destino_envase: 'CAJA ALT',
        modo: 'EQUIVALENTE',
        origenes: [{ articulo: 'TOMATE FICTICIO EQ', envase: 'CAJA GEN', prioridad: 1 }],
        rendimiento: 1,
        desde: '2026-12-01'
      }, 'Admin');
    } else {
      env.recetasService.guardar({
        destino_articulo: 'TOMATE FICTICIO DEST',
        destino_envase: 'CAJA B',
        modo,
        origenes: [
          { articulo: 'TOMATE FICTICIO ORIG 1', envase: 'CAJA A', prioridad: 1 },
          { articulo: 'TOMATE FICTICIO ORIG 2', envase: 'CAJA A', prioridad: 2 }
        ],
        rendimiento: rend,
        desde: '2026-12-01'
      }, 'Admin');
    }

    const ventaCajas = 5 + Math.floor(rnd() * 45);
    const csv = modo === 'EQUIVALENTE'
      ? csvVentas([{ numero: 200 + seed, articulo: 'TOMATE FICTICIO EQ', envase: 'CAJA ALT', cajas: Math.min(ventaCajas, entEq) }])
      : csvVentas([{ numero: 200 + seed, articulo: 'TOMATE FICTICIO DEST', envase: 'CAJA B', cajas: ventaCajas }]);

    const prev = env.impService.previsualizar(csv);
    const conf = env.impService.confirmar(csv, prev.hash, 'Ana');
    assert.strictEqual(conf.status, 'CONFIRMADA', `Semilla ${seed}: confirmar falló`);

    // 9a. comprobarConsistencia().consistente === true
    const cons = env.movService.comprobarConsistencia();
    assert.strictEqual(cons.consistente, true, `Semilla ${seed}: libro inconsistente: ${JSON.stringify(cons)}`);

    // 9b. suma de CONSUMOS_FIFO por capa == cajas_consumidas
    const consumos = env.repo.getConsumosFifo();
    const sumaConsumosPorCapa = new Map();
    for (const c of consumos) {
      const idc = String(c.id_capa || '');
      sumaConsumosPorCapa.set(idc, (sumaConsumosPorCapa.get(idc) || 0) + Number(c.cajas !== undefined ? c.cajas : (c.cajas_consumidas || 0)));
    }
    for (const capa of env.repo.getCapasFifo()) {
      const sumC = sumaConsumosPorCapa.get(String(capa.id_capa || '')) || 0;
      assert.strictEqual(sumC, Number(capa.cajas_consumidas || 0), `Semilla ${seed}: capa ${capa.id_capa}`);
    }

    // 9c. stock total == entradas - ventas + destino creado - origen consumido
    const movs = env.repo.getMovimientos().filter(m => String(m.estado || '').toUpperCase() === 'CONFIRMADO');
    let entradas = 0, ventas = 0, destCreado = 0, origConsumido = 0;
    for (const m of movs) {
      const cj = Math.abs(Number(m.cajas || 0));
      if (m.tipo_movimiento === 'ENTRADA') entradas += cj;
      else if (m.tipo_movimiento === 'SALIDA') ventas += cj;
      else if (m.tipo_movimiento === 'AJUSTE' && m.motivo_ajuste === 'CONFECCION') destCreado += cj;
      else if (m.tipo_movimiento === 'AJUSTE' && m.motivo_ajuste === 'A_CONFECCION') origConsumido += cj;
    }
    const stockTotal = env.repo.getStockActual().reduce((acc, s) => acc + Number(s.cajas_actuales || 0), 0);
    assert.strictEqual(stockTotal, entradas - ventas + destCreado - origConsumido, `Semilla ${seed}: balance`);

    // 9d. Reimportar el mismo CSV no cambia nada
    const movsAntesRe = env.repo.getMovimientos().length;
    const pendAntesRe = env.repo.getConfeccionesPendientes().length;
    const prev2 = env.impService.previsualizar(csv);
    const conf2 = env.impService.confirmar(csv, prev2.hash, 'Ana');
    assert.strictEqual(env.repo.getMovimientos().length, movsAntesRe, `Semilla ${seed}: reimportar creó movimientos`);
    assert.strictEqual(env.repo.getConfeccionesPendientes().length, pendAntesRe, `Semilla ${seed}: reimportar creó pendientes`);
    assert.ok(conf2.status === 'YA_IMPORTADO' || conf2.status === 'YA_IMPORTADA' || conf2.status === 'DUPLICADA' || conf2.status === 'CONFIRMADA' || conf2.status === 'SIN_CAMBIOS', `Semilla ${seed}: status inesperado ${conf2.status}`);
  }
});

// ---------------------------------------------------------------------------
// 10. Catálogo abierto: producto inventado -> Pendientes -> alta guiada -> Inicio, Ficha y Parte
// ---------------------------------------------------------------------------
runTest('10. Catálogo abierto: artículo inventado va a Pendientes, alta guiada con tipo/color y aparece en Inicio, Ficha y Parte', () => {
  const env = crearEntorno({ seguirFicticios: false });
  const artNuevo = 'HORTALIZA FICTICIA ZETA G';
  const envNuevo = 'CAJA FICTICIA ZETA';

  // Comprobar que el código en src/ no contiene ese nombre de producto
  const srcFiles = [];
  const recorrer = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) recorrer(full);
      else if (/\.(js|html)$/.test(entry.name)) srcFiles.push(full);
    }
  };
  recorrer(path.join(__dirname, '..', 'src'));
  for (const f of srcFiles) {
    const txt = fs.readFileSync(f, 'utf8');
    assert.strictEqual(txt.includes('HORTALIZA FICTICIA ZETA'), false, `Nombre encontrado en ${f}`);
  }

  // Importar recepción CSV -> va a Pendientes (SEGUIMIENTO_DESCONOCIDO)
  const csv = csvRecepciones([{ numero: 301, articulo: artNuevo, envase: envNuevo, cajas: 45, fecha: '02/12/2026' }]);
  const prev = env.impService.previsualizar(csv);
  env.impService.confirmar(csv, prev.hash, 'Ana');

  const pendientesAntes = env.repo.getPendientes().filter(p => p.estado === 'PENDIENTE');
  assert.strictEqual(pendientesAntes.length, 1);
  assert.strictEqual(pendientesAntes[0].motivo, 'SEGUIMIENTO_DESCONOCIDO');

  // Sugerencia de alta
  const sug = ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiSugerirAltaProducto(artNuevo, envNuevo, { repository: env.repo })
  );
  assert.ok(Array.isArray(sug.paleta_colores) && sug.paleta_colores.length > 0);
  // Sin ámbar ni rojo en la paleta sugerida
  assert.strictEqual(sug.paleta_colores.some(c => /^#(E8894A|F59E0B|EF4444|DC2626)/i.test(c)), false);

  // Alta guiada con familia nueva, tipo nuevo y color V3
  const colorElegido = PALETA_COLORES_V3_CATALOGO_[2]; // #2BBFAE
  const resAlta = ejecutarConContextoUsuario_('Ana', 'ENCARGADO', () =>
    api.apiDecidirSeguimiento(artNuevo, envNuevo, 'SEGUIR', {
      familia: 'FAMILIA ZETA',
      tipo: 'Zeta Granel',
      color: colorElegido
    }, { repository: env.repo, movementService: env.movService })
  );
  assert.strictEqual(resAlta.success, true);
  assert.strictEqual(stockDe(env.repo, artNuevo, envNuevo), 45);

  // Inicio muestra la familia con su tipo y color
  const inicioSvc = new InicioService({ repository: env.repo, clock: env.reloj });
  const inicio = inicioSvc.obtenerInicio();
  const varZeta = inicio.variedades.find(v => String(v.grupo).toUpperCase() === 'FAMILIA ZETA');
  assert.ok(varZeta, 'FAMILIA ZETA debe aparecer en Inicio');
  const tipoInicio = varZeta.tipos.find(t => t.tipo === 'Zeta Granel');
  assert.ok(tipoInicio, 'Tipo Zeta Granel debe aparecer en Inicio');
  assert.strictEqual(tipoInicio.color, colorElegido);

  // Ficha muestra el tipo y color
  const fichaSvc = new FichaVariedadService({ repository: env.repo, clock: env.reloj });
  const ficha = fichaSvc.obtenerFichaVariedad('FAMILIA ZETA');
  assert.strictEqual(ficha.total, 45);
  const tipoFicha = ficha.tipos.find(t => t.tipo === 'Zeta Granel');
  assert.ok(tipoFicha, 'Tipo Zeta Granel debe aparecer en Ficha');
  assert.strictEqual(tipoFicha.color, colorElegido);

  // Parte muestra la línea con su tipo y color
  const parteSvc = new ParteService({ repository: env.repo, reloj: env.reloj });
  const parte = parteSvc.obtenerParteMovil();
  const famParte = parte.familias.find(f => String(f.nombre).toUpperCase() === 'FAMILIA ZETA');
  assert.ok(famParte, 'FAMILIA ZETA debe aparecer en Parte');
  const lineaParte = famParte.lineas.find(l => l.tipo === 'Zeta Granel');
  assert.ok(lineaParte, 'Línea Zeta Granel debe aparecer en Parte');
  assert.strictEqual(lineaParte.color, colorElegido);
  assert.strictEqual(lineaParte.cajas, 45);
});

// ---------------------------------------------------------------------------
// 11. Calibres D2
// ---------------------------------------------------------------------------
runTest('11. Calibres D2: 650G, GGGG y GG/GGG reconocidos; categoría solo de EXTRA/II/I sueltas sin nombres de producto', () => {
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO 650G').calibre, '650G');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO GGGG').calibre, 'GGGG');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO GG/GGG').calibre, 'GG/GGG');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO MM').calibre, 'MM');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO UNID').calibre, 'UNID');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO S/C').calibre, 'S/C');

  // Categoría solo de EXTRA, II, I como palabras sueltas (sin reglas por nombre de producto)
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO VOLLEY G').categoria, 'ESTÁNDAR');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO JAPI GG').categoria, 'ESTÁNDAR');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO JAPONES M').categoria, 'ESTÁNDAR');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO CORAZON DE BUEY G').categoria, 'ESTÁNDAR');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO EXTRA G').categoria, 'EXTRA');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO I G').categoria, '1ª CATEGORÍA (I)');
  assert.strictEqual(extraerCalibreYCategoria('PRODUCTO FICTICIO II GG').categoria, '2ª CATEGORÍA (II)');
});

// ---------------------------------------------------------------------------
// 12. Arreglos F (T-054)
// ---------------------------------------------------------------------------
runTest('12. Arreglos F: sin replaceTable en corregirFecha/cambiarDiaCarga, dia_carga en 3 vistas, parcial 1 vez, plurales y domingo', () => {
  const env = crearEntorno({ reloj: () => new Date('2026-12-02T19:00:00.000Z') });

  // Entrada + venta por CSV
  const csvRec = csvRecepciones([{ serie: 'REC', numero: 501, fecha: '01/12/2026', articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', cajas: 50 }]);
  const prevR = env.impService.previsualizar(csvRec);
  env.impService.confirmar(csvRec, prevR.hash, 'Ana');

  const csvVen = csvVentas([{ serie: 'AVT99', numero: 601, fecha: '02/12/2026', articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', cajas: 12 }]);
  const prevV = env.impService.previsualizar(csvVen);
  env.impService.confirmar(csvVen, prevV.hash, 'Ana');

  // F1: Espiar replaceTable — NO debe llamarse ni en apiCorregirFechaPartida ni en apiCambiarDiaCarga
  let replaceCalls = 0;
  const origReplace = env.repo.replaceTable.bind(env.repo);
  env.repo.replaceTable = function () {
    replaceCalls++;
    return origReplace.apply(this, arguments);
  };

  const capaEntrada = env.repo.getCapasFifo()[0];
  const resCorr = ejecutarConContextoUsuario_('Admin', 'ADMIN', () =>
    api.apiCorregirFechaPartida(capaEntrada.id_capa, '2026-11-30', 'Error de fecha en entrada', {
      repository: env.repo,
      movementService: env.movService
    })
  );
  assert.strictEqual(resCorr.success, true);
  assert.strictEqual(replaceCalls, 0, 'apiCorregirFechaPartida no debe llamar a replaceTable');
  assert.strictEqual(env.repo.getCapasFifo()[0].fecha_capa, '2026-11-30');

  // F1 + F2: Cambiar dia_carga de la venta AVT99/601 del 02/12 al 01/12 sin replaceTable
  const resDia = ejecutarConContextoUsuario_('Admin', 'ADMIN', () =>
    api.apiCambiarDiaCarga('AVT99', '601', '2026-12-01', { repository: env.repo })
  );
  assert.strictEqual(resDia.success, true);
  assert.strictEqual(replaceCalls, 0, 'apiCambiarDiaCarga no debe llamar a replaceTable');
  env.repo.replaceTable = origReplace;

  // F2: Comprobar que el dia_carga=2026-12-01 se refleja en Inicio, Ficha y Movimientos
  const inicio = new InicioService({ repository: env.repo, clock: env.reloj }).obtenerInicio({ hoy: '2026-12-02', sinCache: true });
  const dia01Inicio = inicio.ultimos_dias.find(d => d.fecha === '2026-12-01');
  const dia02Inicio = inicio.ultimos_dias.find(d => d.fecha === '2026-12-02');
  assert.ok(dia01Inicio, 'Inicio debe incluir 2026-12-01');
  assert.strictEqual(dia01Inicio.salen, 12, 'Inicio debe mostrar las 12 cajas vendidas en 2026-12-01');
  assert.strictEqual(dia02Inicio ? dia02Inicio.salen : 0, 0, 'Inicio no debe mostrar la venta en 2026-12-02');

  const ficha = new FichaVariedadService({ repository: env.repo, clock: env.reloj }).obtenerFichaVariedad('TOMATE FICTICIO');
  const dia01Ficha = ficha.ultimos_dias.find(d => d.fecha === '2026-12-01');
  assert.strictEqual(dia01Ficha.salen, 12, 'Ficha debe mostrar las 12 cajas vendidas en 2026-12-01');

  const movs01 = new OperacionesService({ repository: env.repo }).listarMovimientos({ fecha: '2026-12-01' });
  const items01 = Array.isArray(movs01.grupos)
    ? movs01.grupos.reduce((acc, g) => acc.concat(g.elementos || []), [])
    : [];
  assert.ok(items01.some(it => it.tipo === 'salida' && Math.abs(it.cajas) === 12), 'Movimientos debe mostrar la salida en 2026-12-01');
  assert.strictEqual(movs01.resumen_dia.salen, 12);

  // F3: Vista previa en app.html — un albarán parcial sale UNA sola vez, en «Albaranes a medias»
  const appHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'app.html'), 'utf8');
  const scriptMatch = appHtml.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch);
  const sandbox = {
    window: {},
    document: { readyState: 'loading', addEventListener: () => {}, getElementById: () => null, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: () => null, setItem: () => {}, removeItem: () => {} },
    navigator: { onLine: true },
    console
  };
  sandbox.window = sandbox;
  vm.runInNewContext(scriptMatch[1], sandbox);
  const htmlPrev = sandbox.SLApp.construirHtmlPrevisualizacionImportacion([{
    nombre: 'ventas.csv',
    texto: 'Serie;Numero;Fecha\nV1;777;02/12/2026',
    preview: {
      tipo: 'VENTAS',
      resumen: { totalLineas: 4, porEstado: { OK: 4 } },
      documentos: [{
        serie: 'V1',
        numero: '777',
        fecha: '2026-12-02',
        estado: 'CONFIRMADO_PARCIAL',
        lineasAplicadas: 3,
        lineasPendientes: 1,
        cajasAplicadas: 15
      }]
    }
  }]).html;
  assert.ok(htmlPrev.includes('Albaranes a medias'), 'Debe existir sección Albaranes a medias');
  assert.strictEqual((htmlPrev.match(/V1\/777/g) || []).length, 1, 'El albarán parcial debe salir exactamente una vez');
  assert.strictEqual(htmlPrev.includes('albarán nuevo'), false, 'No debe salir en albaranes nuevos');
  assert.strictEqual(htmlPrev.includes('sin stock'), false, 'No debe salir en sin stock');

  // F5: Plurales del cierre (1 albarán vs 2 albaranes)
  const cierre01 = env.cierreService.obtenerCierre('2026-12-01');
  assert.match(cierre01.pasos[1].detalle, /1 albarán del 01\/12 importado el/);
  const csvVen2 = csvVentas([{ serie: 'AVT99', numero: 602, fecha: '01/12/2026', articulo: 'TOMATE FICTICIO G', envase: 'CAJA G', cajas: 5 }]);
  const prevV2 = env.impService.previsualizar(csvVen2);
  env.impService.confirmar(csvVen2, prevV2.hash, 'Ana');
  const cierre01Dos = env.cierreService.obtenerCierre('2026-12-01');
  assert.match(cierre01Dos.pasos[1].detalle, /2 albaranes del 01\/12 importados el/);

  // F6: Domingo sin actividad (2026-11-29 es domingo) -> SALTADO «Sin actividad ese día» y cuenta como resuelto
  const cierreDom = env.cierreService.obtenerCierre('2026-11-29');
  assert.strictEqual(cierreDom.pasos[0].estado, 'SALTADO');
  assert.strictEqual(cierreDom.pasos[0].detalle, 'Sin actividad ese día');
  assert.strictEqual(cierreDom.pasos[1].estado, 'SALTADO');
  assert.strictEqual(cierreDom.pasos[1].detalle, 'Sin actividad ese día');
  assert.ok(cierreDom.hechos >= 2, 'Los pasos sin actividad deben contar como resueltos en hechos');
});

// ---------------------------------------------------------------------------
// 13. Seguridad de todas las APIs nuevas
// ---------------------------------------------------------------------------
runTest('13. Seguridad: sin sesión lanzan «Acceso no autorizado»; las de ADMIN con ENCARGADO lanzan «reservada al administrador»', () => {
  const env = crearEntorno();
  const opts = { repository: env.repo, recetasService: env.recetasService };

  const todasNuevas = [
    () => api.apiListarRecetas({}, opts),
    () => api.apiGuardarReceta({}, opts),
    () => api.apiDesactivarReceta('REC-1', opts),
    () => api.apiListarConfeccionesPendientes('2026-12-02', opts),
    () => api.apiResolverConfeccion('CONF-1', [], opts),
    () => api.apiDescartarConfeccion('CONF-1', 'nota', opts),
    () => api.apiSugerirAltaProducto('A', 'E', opts),
    () => api.apiObtenerProductosAjustes(opts),
    () => api.apiGuardarProductoAjustes('GUARDAR_FAMILIA', {}, opts)
  ];

  for (const fn of todasNuevas) {
    assert.throws(fn, /Acceso no autorizado/);
  }

  const soloAdmin = [
    () => api.apiListarRecetas({}, opts),
    () => api.apiGuardarReceta({}, opts),
    () => api.apiDesactivarReceta('REC-1', opts),
    () => api.apiObtenerProductosAjustes(opts),
    () => api.apiGuardarProductoAjustes('GUARDAR_FAMILIA', {}, opts)
  ];

  for (const fn of soloAdmin) {
    assert.throws(() => ejecutarConContextoUsuario_('Enc', 'ENCARGADO', fn), /reservada al administrador/);
  }
});

// ---------------------------------------------------------------------------
// 14. Validaciones de RecetasService y versiones por fecha desde
// ---------------------------------------------------------------------------
runTest('14. Validaciones de RecetasService: origen=destino, rendimiento<=0, EQUIVALENTE!=1 origen, solape y versionado por desde', () => {
  const env = crearEntorno();

  assert.throws(() => env.recetasService.guardar({
    destino_articulo: 'A', destino_envase: 'E', modo: 'FIJO',
    origenes: [{ articulo: 'A', envase: 'E', prioridad: 1 }], rendimiento: 1, desde: '2026-12-01'
  }), /no puede ser uno de sus orígenes/i);

  assert.throws(() => env.recetasService.guardar({
    destino_articulo: 'A', destino_envase: 'E', modo: 'FIJO',
    origenes: [{ articulo: 'B', envase: 'E', prioridad: 1 }], rendimiento: 0, desde: '2026-12-01'
  }), /mayor que 0/i);

  assert.throws(() => env.recetasService.guardar({
    destino_articulo: 'A', destino_envase: 'E1', modo: 'EQUIVALENTE',
    origenes: [
      { articulo: 'A', envase: 'E2', prioridad: 1 },
      { articulo: 'A', envase: 'E3', prioridad: 2 }
    ],
    rendimiento: 1, desde: '2026-12-01'
  }), /exactamente un origen/i);

  const v1 = env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500', destino_envase: 'CAJA 500', modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1.2, desde: '2026-12-01'
  }, 'Admin');

  // Misma fecha desde activa -> rechaza solape
  assert.throws(() => env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500', destino_envase: 'CAJA 500', modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1.5, desde: '2026-12-01'
  }, 'Admin'), /Ya existe una receta activa/i);

  // Nueva fecha desde -> crea versión sin reescribir v1
  const v2 = env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500', destino_envase: 'CAJA 500', modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1.5, desde: '2026-12-10'
  }, 'Admin');
  assert.notStrictEqual(v1.id_receta, v2.id_receta);
  assert.strictEqual(env.recetasService.obtenerReceta('TOMATE FICTICIO 500', 'CAJA 500', '2026-12-05').rendimiento, 1.2);
  assert.strictEqual(env.recetasService.obtenerReceta('TOMATE FICTICIO 500', 'CAJA 500', '2026-12-10').rendimiento, 1.5);

  // Desactivar v2 -> vuelve a aplicar v1 en 2026-12-10
  env.recetasService.desactivar(v2.id_receta, 'Admin');
  assert.strictEqual(env.recetasService.obtenerReceta('TOMATE FICTICIO 500', 'CAJA 500', '2026-12-10').rendimiento, 1.2);
});

// ---------------------------------------------------------------------------
// 15. Albarán con dos líneas FIJO del mismo destino (y una línea de 16) no re-propone confección en descuadres
// ---------------------------------------------------------------------------
runTest('15. Albarán con 2 líneas FIJO del mismo destino (10+6) y con 1 línea de 16: DescuadreService no re-propone confección', () => {
  // Caso A: dos líneas en el mismo albarán AVT99/700 (L1 10 cj, L2 6 cj)
  const env = crearEntorno();
  env.movService.registrarEntrada({
    codigo_articulo: 'TOMATE FICTICIO GRANEL',
    codigo_envase: 'CAJA G',
    cajas: 100,
    fecha: '2026-12-01'
  }, 'Ana');
  env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  const csvDosLineas = csvVentas([
    { serie: 'AVT99', numero: 700, linea: 1, fecha: '02/12/2026', articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 10 },
    { serie: 'AVT99', numero: 700, linea: 2, fecha: '02/12/2026', articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 6 }
  ]);
  const prev = env.impService.previsualizar(csvDosLineas);
  const conf = env.impService.confirmar(csvDosLineas, prev.hash, 'Ana');
  assert.strictEqual(conf.status, 'CONFIRMADA');
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO GRANEL', 'CAJA G'), 84);

  const aConfs = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION');
  assert.strictEqual(aConfs.length, 2);
  assert.ok(String(aConfs[0].observaciones).includes(';LINEA:1;'), 'Debe incluir ;LINEA:1;');
  assert.ok(String(aConfs[1].observaciones).includes(';LINEA:2;'), 'Debe incluir ;LINEA:2;');

  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'TOMATE FICTICIO',
    lineas: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', deberia: 84, hay: 80 }]
  }, 'Ana');

  const analisis = env.descuadreService.analizar('2026-12-02');
  assert.strictEqual(
    analisis.confeccion.some(p => p.destino && p.destino.articulo === 'TOMATE FICTICIO 500'),
    false,
    'No debe proponer confección de TOMATE FICTICIO 500 con dos líneas cubiertas por receta FIJO'
  );
  assert.strictEqual(
    analisis.avisos.some(a => a.destino && a.destino.articulo === 'TOMATE FICTICIO 500'),
    false,
    'No debe emitir aviso sin origen cuando las dos líneas ya están cubiertas'
  );

  // Caso B: una sola línea de 16 cajas tampoco la propone
  const envUna = crearEntorno();
  envUna.movService.registrarEntrada({
    codigo_articulo: 'TOMATE FICTICIO GRANEL',
    codigo_envase: 'CAJA G',
    cajas: 100,
    fecha: '2026-12-01'
  }, 'Ana');
  envUna.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');
  const csvUnaLinea = csvVentas([
    { serie: 'AVT99', numero: 700, linea: 1, fecha: '02/12/2026', articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 16 }
  ]);
  const prevUna = envUna.impService.previsualizar(csvUnaLinea);
  envUna.impService.confirmar(csvUnaLinea, prevUna.hash, 'Ana');
  const cuadreUna = envUna.cuadreService.obtenerCuadre();
  envUna.cuadreService.confirmarFamilia({
    id_cuadre: cuadreUna.id_cuadre,
    familia: 'TOMATE FICTICIO',
    lineas: [{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA G', deberia: 84, hay: 80 }]
  }, 'Ana');
  const analisisUna = envUna.descuadreService.analizar('2026-12-02');
  assert.strictEqual(
    analisisUna.confeccion.some(p => p.destino && p.destino.articulo === 'TOMATE FICTICIO 500'),
    false,
    'Con una sola línea de 16 tampoco debe proponer confección'
  );
});

// ---------------------------------------------------------------------------
// 16. Una línea FIJO que consume de dos orígenes (O1 agotado + O2) se cuenta una sola vez
// ---------------------------------------------------------------------------
runTest('16. Una línea FIJO que consume de dos orígenes (O1 + O2) se cuenta una sola vez en la cobertura', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO O1', codigo_envase: 'CAJA G', cajas: 10, fecha: '2026-12-01' }, 'Ana');
  env.movService.registrarEntrada({ codigo_articulo: 'TOMATE FICTICIO O2', codigo_envase: 'CAJA G', cajas: 50, fecha: '2026-12-01' }, 'Ana');
  env.recetasService.guardar({
    destino_articulo: 'TOMATE FICTICIO 500',
    destino_envase: 'CAJA 500',
    modo: 'FIJO',
    origenes: [
      { articulo: 'TOMATE FICTICIO O1', envase: 'CAJA G', prioridad: 1 },
      { articulo: 'TOMATE FICTICIO O2', envase: 'CAJA G', prioridad: 2 }
    ],
    rendimiento: 1,
    desde: '2026-12-01'
  }, 'Admin');

  // L1 de 16 cajas agota O1 (10) y toma 6 de O2 -> dos movimientos A_CONFECCION con LINEA:1 y CONFECCION:16
  const csv1 = csvVentas([
    { serie: 'AVT99', numero: 701, linea: 1, fecha: '02/12/2026', articulo: 'TOMATE FICTICIO 500', envase: 'CAJA 500', cajas: 16 }
  ]);
  const prev1 = env.impService.previsualizar(csv1);
  env.impService.confirmar(csv1, prev1.hash, 'Ana');

  const aConfs = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION');
  assert.strictEqual(aConfs.length, 2);
  assert.ok(String(aConfs[0].observaciones).includes(';LINEA:1;'));
  assert.ok(String(aConfs[1].observaciones).includes(';LINEA:1;'));

  // Añadir además un CONFECCION +10 sin origen ese mismo día (por ejemplo, sin cubrir todavía):
  // si la línea 1 (de 16 con 2 orígenes) se contara dos veces (= 32), taparía indebidamente estas 10 cajas;
  // al contarse una sola vez (= 16), siguen quedando exactamente 10 cajas sin origen.
  env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE FICTICIO 500',
    codigo_envase: 'CAJA 500',
    cajas: 10,
    signo: 1,
    motivo: 'CONFECCION',
    fecha: '2026-12-02',
    observaciones: 'Confección adicional sin origen aún'
  }, 'Ana');

  // Cuadre de O2: debería 44, hay 34 (faltan 10)
  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'TOMATE FICTICIO',
    lineas: [{ articulo: 'TOMATE FICTICIO O2', envase: 'CAJA G', deberia: 44, hay: 34 }]
  }, 'Ana');

  const analisis = env.descuadreService.analizar('2026-12-02');
  const prop = analisis.confeccion.find(p => p.destino && p.destino.articulo === 'TOMATE FICTICIO 500');
  assert.ok(prop, 'Debe proponer confección por las 10 cajas no cubiertas (la línea de 2 orígenes solo cubre 16, no 32)');
  assert.strictEqual(prop.destino.cajas, 10);
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-055: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) process.exit(1);
