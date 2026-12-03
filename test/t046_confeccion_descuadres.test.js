/**
 * STOCK-LIGHT — Suite de pruebas T-046:
 * Confección bajo pedido y revisión de descuadres de la noche.
 *
 * Todos los nombres de artículos, envases, clientes y proveedores son inventados (D-015).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { crearEntorno: crearEntornoBase } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { CorreccionService } = require('../src/CorreccionService');
const { CuadreService } = require('../src/CuadreService');
const { DescuadreService } = require('../src/DescuadreService');
const { CierreService } = require('../src/CierreService');
const { ParteService } = require('../src/ParteService');
const { OperacionesService } = require('../src/OperacionesService');
const { InicioService } = require('../src/InicioService');
const { motivoLegible_ } = require('../src/NombresLegibles');
const { reconstruir } = require('../src/Libro');
const { conContextoDePrueba_, PERMISOS_API, rolAlcanza_ } = require('../src/Seguridad');
const Codigo = require('../src/Código');

// ---------------------------------------------------------------------------
// Utilidades de prueba (datos 100% ficticios)
// ---------------------------------------------------------------------------

function crearLockFalso() {
  return {
    getScriptLock: () => ({
      waitLock: () => {},
      releaseLock: () => {}
    })
  };
}

function crearEntorno(fechaIso = '2026-11-29') {
  const base = crearEntornoBase();
  const ss = base.ss;
  const repo = base.repo;

  // Atributos y catálogo base 100% ficticio
  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Control de stock', activo: true },
    { nombre: 'VARIEDAD', descripcion: 'Familia comercial', activo: true },
    { nombre: 'CONFECCION', descripcion: 'Modo de confección', activo: true }
  ]);

  repo.saveReglasClasificacion([
    { id: 'REG-SEG-1', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'TOMATE FICTICIO', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true, observaciones: '' },
    { id: 'REG-VAR-1', atributo: 'VARIEDAD', valor: 'BRISA', prioridad: 10, articulo_contiene: 'BRISA', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true, observaciones: '' },
    { id: 'REG-VAR-2', atributo: 'VARIEDAD', valor: 'PRIMA', prioridad: 10, articulo_contiene: 'PRIMA', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true, observaciones: '' },
    { id: 'REG-VAR-3', atributo: 'VARIEDAD', valor: 'SOLERA', prioridad: 10, articulo_contiene: 'SOLERA', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true, observaciones: '' },
    { id: 'REG-VAR-4', atributo: 'VARIEDAD', valor: 'CIELO', prioridad: 10, articulo_contiene: 'CIELO', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true, observaciones: '' },
    { id: 'REG-VAR-5', atributo: 'VARIEDAD', valor: 'RAMA FICTICIA', prioridad: 10, articulo_contiene: 'RAMA FICTICIA', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true, observaciones: '' }
  ]);

  repo.saveAgrupaciones([
    { id: 'AGR-1', nombre: 'Variedades ficticias', nivel: 1, atributo_agrupacion: 'VARIEDAD', filtro_json: '', orden: 1, color: '#EC4899', activo: true }
  ]);

  const lockService = crearLockFalso();
  const reloj = () => new Date(`${fechaIso}T20:30:00+01:00`);
  const movementService = new MovementService({ repository: repo, lockService });
  const catalogoService = new CatalogoService({ repository: repo });
  const importacionService = new ImportacionService({
    repository: repo,
    movementService,
    catalogoService,
    lockService
  });
  const correccionService = new CorreccionService({
    repository: repo,
    movementService,
    catalogoService,
    lockService
  });
  const cuadreService = new CuadreService({
    repository: repo,
    movementService,
    catalogoService,
    lockService,
    reloj
  });
  const descuadreService = new DescuadreService({
    repository: repo,
    movementService,
    catalogoService,
    correccionService,
    lockService,
    reloj
  });
  const cierreService = new CierreService({
    repository: repo,
    movementService,
    catalogoService,
    cuadreService,
    descuadreService,
    lockService,
    reloj
  });
  const inicioService = new InicioService({
    repository: repo,
    catalogoService,
    cierreService,
    reloj
  });
  const parteService = new ParteService({
    repository: repo,
    inicioService,
    reloj
  });
  const operacionesService = new OperacionesService({
    repository: repo,
    movementService,
    catalogoService,
    lockService
  });

  const sessionOwner = {
    getActiveUser: () => ({ getEmail: () => 'admin@ficticio.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
  };

  return {
    ss,
    repo,
    lockService,
    reloj,
    fechaIso,
    movementService,
    catalogoService,
    importacionService,
    correccionService,
    cuadreService,
    descuadreService,
    cierreService,
    inicioService,
    parteService,
    operacionesService,
    sessionOwner
  };
}

const FIXTURE_VENTAS_HEADER = fs.readFileSync(
  path.join(__dirname, 'fixtures', 'csv', 'ventas_t007.csv'),
  'utf8'
).split(/\r?\n/)[0];

function csvVentas(filas) {
  const cuerpo = filas.map((f, idx) => {
    const serie = f.serie || 'AVT26';
    const numero = String(f.numero || '1001');
    const fecha = f.fecha || '29/11/2026';
    const cliente = f.cliente || 'CLIENTE FICTICIO NORTE';
    const linea = f.linea !== undefined ? f.linea : (idx + 1);
    const cajas = Number(f.cajas || 0);
    const cajasTexto = `${String(cajas).replace('.', ',')},000`;
    const kg = f.kg !== undefined ? f.kg : cajas * 5;
    return [
      fecha,
      `REF-${serie}-${numero}`,
      numero,
      `${serie}/${numero} (${linea})`,
      cliente,
      f.articulo,
      cajasTexto,
      String(cajas),
      '0',
      String(kg).replace('.', ','),
      f.envase,
      '0',
      ''
    ].join(';');
  });
  return [FIXTURE_VENTAS_HEADER].concat(cuerpo).join('\n');
}

let _contadorEntradasFicticias = 1;
function registrarEntradaFicticia(env, opts) {
  const num = String(_contadorEntradasFicticias++);
  const res = env.movementService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'ACT26',
    numero: num,
    fecha_documento: opts.fecha_negocio || '2026-11-28',
    entidad_nombre: opts.entidad_nombre || 'PROVEEDOR FICTICIO'
  }, [
    {
      codigo_articulo: opts.codigo_articulo,
      codigo_envase: opts.codigo_envase,
      cajas: opts.cajas,
      partida_origen: opts.partida_origen || `P-${num}`
    }
  ], opts.usuario || 'admin@ficticio.test');
  const capas = env.repo.getCapasFifo();
  const movEntradaId = res && Array.isArray(res.movimientos) && res.movimientos[0]
    ? res.movimientos[0].id_movimiento
    : '';
  const capa = capas.find(c => c.id_movimiento_entrada === movEntradaId) || capas[capas.length - 1] || null;
  return Object.assign({}, res, { capa_creada: capa });
}

function stockDe(repo, articulo, envase) {
  const filas = repo.getStockActual();
  const a = String(articulo).trim().replace(/\s+/g, ' ').toUpperCase();
  const e = String(envase).trim().replace(/\s+/g, ' ').toUpperCase();
  const hit = filas.find(r => String(r.codigo_articulo).toUpperCase() === a && String(r.codigo_envase).toUpperCase() === e);
  return hit ? Number(hit.cajas_actuales || 0) : 0;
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

// ---------------------------------------------------------------------------
// Ejecutor de pruebas
// ---------------------------------------------------------------------------

let passed = 0;
let failed = 0;

function test(nombre, fn) {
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

console.log('================================================================');
console.log(' TEST SUITE T-046 — CONFECCIÓN BAJO PEDIDO Y DESCUADRES');
console.log('================================================================\n');

function registrarConfeccionSinOrigenFicticia(env, {
  articulo, envase, cajasConfeccion, cajasVenta, fecha = '2026-11-29', serie = 'AVT26', numero = '900', linea = 1, usuario = 'encargado@ficticio.test'
}) {
  const venta = cajasVenta !== undefined ? cajasVenta : cajasConfeccion;
  if (cajasConfeccion > 0) {
    env.movementService.registrarAjustePositivo({
      codigo_articulo: articulo,
      codigo_envase: envase,
      cajas: cajasConfeccion,
      motivo: 'CONFECCION',
      fecha,
      observaciones: `CONFECCION ${serie}/${numero} L${linea}`
    }, usuario);
  }
  env.movementService.registrarSalida({
    id_documento: `DOC-CONF-${serie}-${numero}-${linea}`,
    tipo_documento: 'SALIDA',
    serie,
    numero,
    fecha_documento: fecha,
    entidad_nombre: 'CLIENTE FICTICIO'
  }, [{ codigo_articulo: articulo, codigo_envase: envase, cajas: venta }], usuario);
}

// 1. Aceptación 1 (actualizado por T-062): bajo pedido con origen disponible confecciona y descuenta origen; sin origen crea PENDIENTE_ORIGEN + DEUDA
test('1. Venta de 100 bajo pedido: sin origen crea PENDIENTE_ORIGEN + DEUDA; con granel confecciona desde origen y muestra vista previa', () => {
  const env = crearEntorno('2026-11-29');

  const cfg = Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      envase: 'EPS 106',
      origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  assert.strictEqual(cfg.ok, true);
  assert.strictEqual(cfg.total, 1);
  assert.strictEqual(env.catalogoService.esBajoPedido('TOMATE FICTICIO BRISA 500', 'EPS 106'), true);

  // A) Sin stock en el origen -> PENDIENTE_ORIGEN +100, SALIDA -100, DEUDA 100, stock = 0
  const csvSinGranel = csvVentas([
    { serie: 'AVT26', numero: '101', fecha: '29/11/2026', articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: 100 }
  ]);
  const prevSin = env.importacionService.previsualizar(csvSinGranel);
  assert.strictEqual(prevSin.documentos.length, 1);
  assert.strictEqual(prevSin.documentos[0].estado, 'NUEVO');
  assert.strictEqual(prevSin.cajas_con_deuda, 100);

  const confSin = env.importacionService.confirmar(csvSinGranel, prevSin.hash, 'encargado@ficticio.test');
  assert.strictEqual(confSin.conteos.nuevos, 1);
  assert.strictEqual(confSin.conteos.pendientes, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 0);
  assert.strictEqual(env.repo.getPendientes().length, 0);
  assert.strictEqual(env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA').length, 1);

  const movsSin = env.repo.getMovimientos();
  const movsPendOrig = movsSin.filter(m => m.tipo_movimiento === 'AJUSTE' && m.motivo_ajuste === 'PENDIENTE_ORIGEN');
  const movsSal = movsSin.filter(m => m.tipo_movimiento === 'SALIDA');
  assert.strictEqual(movsPendOrig.length, 1);
  assert.strictEqual(Number(movsPendOrig[0].cajas), 100);
  assert.strictEqual(Number(movsPendOrig[0].signo), 1);
  assert.strictEqual(movsPendOrig[0].partida_origen, 'CONFECCIÓN 29/11');
  assert.strictEqual(movsSal.length, 1);
  assert.strictEqual(Number(movsSal[0].cajas), 100);
  assert.strictEqual(Number(movsSal[0].signo), -1);
  assert.strictEqual(env.movementService.comprobarConsistencia().consistente, true);

  // B) Con stock en el origen -> descuenta granel (A_CONFECCION -100), CONFECCION +100, SALIDA -100 y vista previa
  const envCon = crearEntorno('2026-11-29');
  Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      envase: 'EPS 106',
      origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA' }]
    }
  ], { repository: envCon.repo, session: envCon.sessionOwner, lockService: envCon.lockService });
  registrarEntradaFicticia(envCon, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 100,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  const prevCon = envCon.importacionService.previsualizar(csvSinGranel);
  assert.ok(prevCon.confeccionadoTexto.includes('Confeccionado para pedidos:'), `Texto esperado, recibido: ${prevCon.confeccionadoTexto}`);
  assert.ok(prevCon.confeccionadoTexto.includes('100'), `Debe indicar 100 cajas: ${prevCon.confeccionadoTexto}`);
  envCon.importacionService.confirmar(csvSinGranel, prevCon.hash, 'encargado@ficticio.test');
  assert.strictEqual(stockDe(envCon.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 0);
  assert.strictEqual(stockDe(envCon.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 0);
  assert.strictEqual(envCon.repo.getMovimientos().filter(m => m.motivo_ajuste === 'CONFECCION').length, 1);
  assert.strictEqual(envCon.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION').length, 1);
  assert.strictEqual(envCon.movementService.comprobarConsistencia().consistente, true);
});

// 2. Aceptación 2 (actualizado por T-062): stock previo 10 y venta 25 → consume 10 FIFO y 15 desde granel o PENDIENTE_ORIGEN
test('2. Bajo pedido con 10 en stock y venta de 25: consume 10 FIFO y cubre 15 con deuda (sin granel) o confección (con granel)', () => {
  const env = crearEntorno('2026-11-29');

  Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO PRIMA',
      origenes: [{ articulo: 'TOMATE FICTICIO PRIMA GRANEL' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  const entrada = registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO PRIMA',
    codigo_envase: 'EPS 106',
    cajas: 10,
    fecha_negocio: '2026-11-28',
    entidad_nombre: 'PROVEEDOR FICTICIO SUR',
    usuario: 'admin@ficticio.test'
  });
  assert.strictEqual(entrada.success, true);
  const idCapaInicial = entrada.capa_creada.id_capa;

  const csv = csvVentas([
    { serie: 'AVT26', numero: '202', fecha: '29/11/2026', articulo: 'TOMATE FICTICIO PRIMA', envase: 'EPS 106', cajas: 25 }
  ]);

  const prev = env.importacionService.previsualizar(csv);
  assert.strictEqual(prev.documentos[0].estado, 'NUEVO');
  assert.strictEqual(prev.cajas_con_deuda, 15);

  const conf = env.importacionService.confirmar(csv, prev.hash, 'encargado@ficticio.test');
  assert.strictEqual(conf.conteos.nuevos, 1);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO PRIMA', 'EPS 106'), 0);

  const movsPend = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'PENDIENTE_ORIGEN');
  assert.strictEqual(movsPend.length, 1);
  assert.strictEqual(Number(movsPend[0].cajas), 15);

  const consumos = env.repo.getConsumosFifo();
  const cInicial = consumos.find(c => c.id_capa === idCapaInicial);
  const cPend = consumos.find(c => c.id_capa === movsPend[0].id_capa_creada);
  assert.ok(cInicial && Number(cInicial.cajas) === 10, 'Debe consumir primero las 10 cajas existentes por FIFO');
  assert.ok(cPend && Number(cPend.cajas) === 15, 'Debe consumir las 15 cajas de PENDIENTE_ORIGEN');
  assert.strictEqual(env.movementService.comprobarConsistencia().consistente, true);
});

// 3. Aceptación 3 (actualizado por T-062): sin stock ni receta crea DEUDA; al configurar bajo pedido + entrar granel se salda
test('3. Sin configurar bajo pedido aplica con DEUDA; al configurar y llegar granel se salda vía reintento (T-062)', () => {
  const env = crearEntorno('2026-11-29');

  const csv = csvVentas([
    { serie: 'AVT26', numero: '303', fecha: '29/11/2026', articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: 25 }
  ]);

  const confAntes = env.importacionService.confirmar(csv, '', 'encargado@ficticio.test');
  assert.strictEqual(confAntes.conteos.nuevos, 1);
  assert.strictEqual(confAntes.conteos.pendientes, 0);
  assert.strictEqual(env.repo.getPendientes().filter(p => p.estado === 'PENDIENTE').length, 0);
  const deudasAntes = env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA');
  assert.strictEqual(deudasAntes.length, 1);
  assert.strictEqual(Number(deudasAntes[0].cajas), 25);

  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 30,
    fecha_negocio: '2026-11-29',
    usuario: 'admin@ficticio.test'
  });

  const cfg = Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  assert.strictEqual(cfg.ok, true);
  assert.ok(cfg.reintentoPendientes && cfg.reintentoPendientes.deudasSaldadas === 1, 'El reintento debe saldar la deuda con el granel disponible');
  assert.strictEqual(env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA').length, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 5);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 0);
  assert.strictEqual(env.movementService.comprobarConsistencia().consistente, true);
});

// 4. Aceptación 4: reimportar no duplica; versión nueva T-027 (80 en vez de 100) deja un solo CONFECCION vigente de 80
test('4. Reimportar no duplica y versión nueva T-027 (80 vs 100) anula y recrea un único CONFECCION vigente de 80', () => {
  const env = crearEntorno('2026-11-29');

  Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });
  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 100,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });

  const csv100 = csvVentas([
    { serie: 'AVT26', numero: '404', fecha: '29/11/2026', articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: 100 }
  ]);

  const c1 = env.importacionService.confirmar(csv100, '', 'encargado@ficticio.test');
  assert.strictEqual(c1.conteos.nuevos, 1);

  // Reimportar exacto: 0 duplicados
  const movsTrasC1 = env.repo.getMovimientos().length;
  const cDup = env.importacionService.confirmar(csv100, '', 'encargado@ficticio.test');
  assert.ok(cDup.status === 'YA_IMPORTADO' || (cDup.conteos && cDup.conteos.nuevos === 0));
  assert.strictEqual(env.repo.getMovimientos().length, movsTrasC1);

  // Versión modificada en ERP: 80 en vez de 100
  const csv80 = csvVentas([
    { serie: 'AVT26', numero: '404', fecha: '29/11/2026', articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: 80 }
  ]);
  const cMod = env.importacionService.confirmar(csv80, '', 'encargado@ficticio.test');
  assert.strictEqual(cMod.conteos.modificados, 1);

  const versiones = env.correccionService.listarVersionesPendientes();
  assert.strictEqual(versiones.length, 1);

  const aplicado = env.correccionService.aplicarVersion(versiones[0].id_pendiente, 'Corrección de albarán a 80 cajas', 'encargado@ficticio.test');
  assert.strictEqual(aplicado.success, true);

  const movs = env.repo.getMovimientos();
  const anulados = new Set(movs.filter(m => m.tipo_movimiento === 'ANULACION' && m.id_movimiento_ref).map(m => m.id_movimiento_ref));
  const confVigentes = movs.filter(m => (
    m.tipo_movimiento === 'AJUSTE'
    && m.motivo_ajuste === 'CONFECCION'
    && !anulados.has(m.id_movimiento)
  ));
  assert.strictEqual(confVigentes.length, 1, 'Debe quedar exactamente un CONFECCION vigente');
  assert.strictEqual(Number(confVigentes[0].cajas), 80);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 0);
  assert.strictEqual(env.movementService.comprobarConsistencia().consistente, true);
});

// 5. Aceptación 5: ejemplo del responsable (200 granel → 100 500 confeccionadas sin origen → cuadre hay=140 → A_CONFECCION -60 FIFO, sin doble ajuste)
test('5. Ejemplo del responsable: 200 granel, 100 500 vendidas, cuadre 140 → A_CONFECCION -60 FIFO sin doble ajuste', () => {
  const env = crearEntorno('2026-11-29');

  Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  // Dos capas FIFO de granel (40 del 27/11 y 160 del 28/11 = 200)
  const e1 = registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 40,
    fecha_negocio: '2026-11-27',
    entidad_nombre: 'PROVEEDOR FICTICIO UNO',
    usuario: 'admin@ficticio.test'
  });
  const e2 = registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 160,
    fecha_negocio: '2026-11-28',
    entidad_nombre: 'PROVEEDOR FICTICIO DOS',
    usuario: 'admin@ficticio.test'
  });

  // Confección sin origen descontado aún (para probar la propuesta de DescuadreService al cuadrar por la noche)
  registrarConfeccionSinOrigenFicticia(env, {
    articulo: 'TOMATE FICTICIO BRISA 500',
    envase: 'EPS 106',
    cajasConfeccion: 100,
    fecha: '2026-11-29',
    numero: '505'
  });

  // Cuadre de la noche: hay 140 de granel (faltan 60)
  const cuadre = env.cuadreService.obtenerCuadre();
  const resCuadre = env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'BRISA',
    lineas: [
      { articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', deberia: 200, hay: 140 }
    ]
  }, 'encargado@ficticio.test');

  assert.strictEqual(resCuadre.success, true);
  assert.strictEqual(resCuadre.ajustes_diferidos, true, 'El cuadre debe diferir el RECUENTO para evitar doble apunte');
  assert.strictEqual(resCuadre.ajustes, 0);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 200, 'El stock sigue en 200 hasta confirmar la revisión');

  // Revisión de descuadres
  const analisis = env.descuadreService.analizar('2026-11-29');
  assert.strictEqual(analisis.confeccion.length, 1);
  assert.strictEqual(analisis.sin_explicacion.length, 0);
  assert.ok(analisis.confeccion[0].explicacion.includes('−60'));
  assert.ok(analisis.confeccion[0].explicacion.includes('100'));

  const confRes = env.descuadreService.confirmarPropuesta(analisis.confeccion[0], 'encargado@ficticio.test');
  assert.strictEqual(confRes.success, true);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 140, 'Granel debe quedar exactamente en 140, sin doble ajuste');

  const movsAConf = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'A_CONFECCION');
  const movsRecuento = env.repo.getMovimientos().filter(m => m.motivo_ajuste === 'RECUENTO');
  assert.strictEqual(movsAConf.length, 1);
  assert.strictEqual(Number(movsAConf[0].cajas), 60);
  assert.strictEqual(Number(movsAConf[0].signo), -1);
  assert.strictEqual(movsRecuento.length, 0, 'No debe haber ningún ajuste RECUENTO duplicado');

  // Verificar FIFO: agota capa de 40 y toma 20 de capa de 160
  const capas = env.repo.getCapasFifo();
  const c1 = capas.find(c => c.id_capa === e1.capa_creada.id_capa);
  const c2 = capas.find(c => c.id_capa === e2.capa_creada.id_capa);
  assert.strictEqual(Number(c1.cajas_restantes), 0);
  assert.strictEqual(Number(c2.cajas_restantes), 140);

  // Además: comprobar defensa anti-doble-ajuste incluso si el cuadre creó un RECUENTO provisional (diferir_ajustes: false)
  const envProv = crearEntorno('2026-11-29');
  Codigo.adminConfigurarBajoPedido([
    { articulo: 'TOMATE FICTICIO BRISA 500', origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }] }
  ], { repository: envProv.repo, session: envProv.sessionOwner, lockService: envProv.lockService });
  registrarEntradaFicticia(envProv, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 200,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarConfeccionSinOrigenFicticia(envProv, {
    articulo: 'TOMATE FICTICIO BRISA 500',
    envase: 'EPS 106',
    cajasConfeccion: 100,
    fecha: '2026-11-29',
    numero: '505'
  });
  const cProv = envProv.cuadreService.obtenerCuadre();
  const rProv = envProv.cuadreService.confirmarFamilia({
    id_cuadre: cProv.id_cuadre,
    familia: 'BRISA',
    diferir_ajustes: false,
    lineas: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', deberia: 200, hay: 140 }]
  }, 'encargado@ficticio.test');
  assert.strictEqual(rProv.ajustes, 1, 'Con diferir_ajustes: false crea RECUENTO provisional');
  assert.strictEqual(stockDe(envProv.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 140);
  const anProv = envProv.descuadreService.analizar('2026-11-29');
  assert.strictEqual(anProv.confeccion.length, 1);
  envProv.descuadreService.confirmarPropuesta(anProv.confeccion[0], 'encargado@ficticio.test');
  assert.strictEqual(stockDe(envProv.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 140, 'Anula RECUENTO provisional y crea A_CONFECCION sin bajar a 80');
  assert.strictEqual(envProv.movementService.comprobarConsistencia().consistente, true);
});

// 6. Aceptación 6: dos orígenes (-60 y -20) + parte de la noche + origen compartido + aviso sin granel + bajo pedido sobrante
test('6. Dos orígenes en una propuesta, línea en Parte de la noche, origen compartido, aviso sin granel y sobrante bajo pedido', () => {
  const env = crearEntorno('2026-11-29');

  Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      origenes: [
        { articulo: 'TOMATE FICTICIO BRISA GRANEL' },
        { articulo: 'TOMATE FICTICIO BRISA SABOR' }
      ]
    },
    {
      articulo: 'TOMATE FICTICIO RAMA 500',
      origenes: [{ articulo: 'TOMATE FICTICIO RAMA GRANEL' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 200,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA SABOR',
    codigo_envase: 'CAJA MADERA',
    cajas: 100,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO RAMA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 50,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });

  // Confecciones sin origen descontado (para probar propuestas de DescuadreService al cuadrar por la noche)
  registrarConfeccionSinOrigenFicticia(env, {
    articulo: 'TOMATE FICTICIO BRISA 500',
    envase: 'EPS 106',
    cajasConfeccion: 100,
    fecha: '2026-11-29',
    numero: '601',
    linea: 1
  });
  registrarConfeccionSinOrigenFicticia(env, {
    articulo: 'TOMATE FICTICIO RAMA 500',
    envase: 'EPS 106',
    cajasConfeccion: 16,
    fecha: '2026-11-29',
    numero: '601',
    linea: 2
  });

  // Cuadre: Brisa Granel -60, Brisa Sabor -20, Rama Granel SIN diferencia (50=50)
  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'BRISA',
    lineas: [
      { articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', deberia: 200, hay: 140 },
      { articulo: 'TOMATE FICTICIO BRISA SABOR', envase: 'CAJA MADERA', deberia: 100, hay: 80 }
    ]
  }, 'encargado@ficticio.test');
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'RAMA FICTICIA',
    lineas: [
      { articulo: 'TOMATE FICTICIO RAMA GRANEL', envase: 'CAJA MADERA', deberia: 50, hay: 50 }
    ]
  }, 'encargado@ficticio.test');

  const analisis = env.descuadreService.analizar('2026-11-29');
  assert.strictEqual(analisis.confeccion.length, 1);
  assert.strictEqual(analisis.confeccion[0].origenes.length, 2, 'Debe agrupar los dos orígenes en una sola propuesta');
  assert.strictEqual(analisis.confeccion[0].cajas_total_origen, 80);

  // Aviso porque se vendieron 16 Rama 500 y no faltó Rama Granel
  assert.strictEqual(analisis.avisos.length, 1);
  assert.ok(analisis.avisos[0].explicacion.includes('no falta granel'), `Aviso esperado, recibido: ${analisis.avisos[0].explicacion}`);

  // Confirmar todas las de confección y comprobar Parte de la noche
  const resTodas = env.descuadreService.confirmarTodasConfecciones('2026-11-29', {}, 'encargado@ficticio.test');
  assert.strictEqual(resTodas.confirmadas, 1);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 140);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA SABOR', 'CAJA MADERA'), 80);

  const parte = env.parteService.generarParte({ hoy: '2026-11-29' });
  assert.ok(parte.texto.includes('Confección: 80 cj de granel'), `Parte texto sin línea de confección:\n${parte.texto}`);
  assert.ok(parte.texto.includes('→ 100 cj'), `Parte texto sin destino 100 cj:\n${parte.texto}`);
  assert.ok(parte.html.includes('Confección: 80 cj de granel'), 'Parte HTML debe incluir la línea de confección');

  // Caso adicional: bajo pedido con stock > 0 al cuadrar → propuesta de destrío; y origen compartido
  const envComp = crearEntorno('2026-11-29');
  Codigo.adminConfigurarBajoPedido([
    { articulo: 'TOMATE FICTICIO BRISA 500', origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }] },
    { articulo: 'TOMATE FICTICIO BRISA 750', origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }] }
  ], { repository: envComp.repo, session: envComp.sessionOwner, lockService: envComp.lockService });
  registrarEntradaFicticia(envComp, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 100,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarEntradaFicticia(envComp, {
    codigo_articulo: 'TOMATE FICTICIO BRISA 500',
    codigo_envase: 'EPS 106',
    cajas: 5,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarConfeccionSinOrigenFicticia(envComp, {
    articulo: 'TOMATE FICTICIO BRISA 500',
    envase: 'EPS 106',
    cajasConfeccion: 60,
    cajasVenta: 65,
    fecha: '2026-11-29',
    numero: '602',
    linea: 1
  });
  registrarConfeccionSinOrigenFicticia(envComp, {
    articulo: 'TOMATE FICTICIO BRISA 750',
    envase: 'EPS 106',
    cajasConfeccion: 30,
    fecha: '2026-11-29',
    numero: '602',
    linea: 2
  });
  // Reponemos 4 cajas sobrantes de Brisa 500 para probar bajo pedido con stock > 0 al cuadrar
  envComp.movementService.registrarAjustePositivo({
    codigo_articulo: 'TOMATE FICTICIO BRISA 500',
    codigo_envase: 'EPS 106',
    cajas: 4,
    motivo_ajuste: 'RECUENTO',
    fecha_negocio: '2026-11-29',
    usuario: 'admin@ficticio.test'
  });
  const cComp = envComp.cuadreService.obtenerCuadre();
  envComp.cuadreService.confirmarFamilia({
    id_cuadre: cComp.id_cuadre,
    familia: 'BRISA',
    lineas: [
      { articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', deberia: 100, hay: 55 },
      { articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', deberia: 4, hay: 4 }
    ]
  }, 'encargado@ficticio.test');
  const anComp = envComp.descuadreService.analizar('2026-11-29');
  assert.strictEqual(anComp.confeccion.length, 2, 'Dos bajo pedido compartiendo origen deben generar 2 propuestas');
  assert.strictEqual(anComp.confeccion[0].reparto_compartido, true);
  assert.strictEqual(anComp.confeccion[1].reparto_compartido, true);
  const sumaReparto = anComp.confeccion.reduce((acc, p) => acc + p.cajas_total_origen, 0);
  assert.strictEqual(sumaReparto, 45, 'El reparto proporcional entre ambos debe sumar exactamente las 45 cajas faltantes');
  const propSobrante = anComp.sin_explicacion.find(p => p.tipo === 'BAJO_PEDIDO_SOBRANTE');
  assert.ok(propSobrante, 'Debe proponer destrío para bajo pedido con stock > 0 al cuadrar');
  assert.strictEqual(propSobrante.cajas, 4);
});

// 7. Aceptación 7: Solera GG -2 → destrío o error; Cielo cartón +34 / madera -60 → caja mal puesta (reproceso 34 + destrío 26)
test('7. Diferencia sin explicación (-2) y caja mal puesta (+34 cartón / -60 madera → reproceso 34 + destrío 26)', () => {
  const env = crearEntorno('2026-11-29');

  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO SOLERA GG',
    codigo_envase: 'CAJA MADERA',
    cajas: 20,
    fecha_negocio: '2026-11-28',
    entidad_nombre: 'PROVEEDOR FICTICIO SOL',
    usuario: 'admin@ficticio.test'
  });
  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO CIELO',
    codigo_envase: 'CAJA CARTON',
    cajas: 10,
    fecha_negocio: '2026-11-28',
    entidad_nombre: 'PROVEEDOR FICTICIO MAR',
    usuario: 'admin@ficticio.test'
  });
  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO CIELO',
    codigo_envase: 'CAJA MADERA',
    cajas: 100,
    fecha_negocio: '2026-11-27',
    entidad_nombre: 'PROVEEDOR FICTICIO MAR',
    usuario: 'admin@ficticio.test'
  });

  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'SOLERA',
    diferir_ajustes: true,
    lineas: [
      { articulo: 'TOMATE FICTICIO SOLERA GG', envase: 'CAJA MADERA', deberia: 20, hay: 18 }
    ]
  }, 'encargado@ficticio.test');
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'CIELO',
    diferir_ajustes: true,
    lineas: [
      { articulo: 'TOMATE FICTICIO CIELO', envase: 'CAJA CARTON', deberia: 10, hay: 44 },
      { articulo: 'TOMATE FICTICIO CIELO', envase: 'CAJA MADERA', deberia: 100, hay: 40 }
    ]
  }, 'encargado@ficticio.test');

  const analisis = env.descuadreService.analizar('2026-11-29');
  const propSolera = analisis.sin_explicacion.find(p => p.tipo === 'SIN_EXPLICACION' && p.articulo === 'TOMATE FICTICIO SOLERA GG');
  const propCielo = analisis.sin_explicacion.find(p => p.tipo === 'CAJA_MAL_PUESTA' && p.articulo === 'TOMATE FICTICIO CIELO');

  assert.ok(propSolera, 'Debe detectar Solera GG -2 como diferencia sin explicación');
  assert.ok(propSolera.explicacion.includes('Destrío o error de conteo'));
  assert.ok(propCielo, 'Debe detectar Cielo cartón +34 / madera -60 como caja mal puesta');
  assert.strictEqual(propCielo.cajas_reproceso, 34);
  assert.strictEqual(propCielo.sobrante_negativo, 26);

  // Confirmar Solera como DESTRIO
  const rSol = env.descuadreService.confirmarPropuesta(Object.assign({}, propSolera, { accion: 'DESTRIO' }), 'encargado@ficticio.test');
  assert.strictEqual(rSol.success, true);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO SOLERA GG', 'CAJA MADERA'), 18);

  // Confirmar Cielo como CAJA_MAL_PUESTA
  const rCielo = env.descuadreService.confirmarPropuesta(propCielo, 'encargado@ficticio.test');
  assert.strictEqual(rCielo.success, true);
  assert.ok(rCielo.id_reproceso, 'Debe devolver el id del reproceso creado');

  const repros = env.repo.getReprocesos();
  assert.strictEqual(repros.length, 1);
  assert.strictEqual(Number(repros[0].total_destinos), 34);
  assert.strictEqual(Number(repros[0].destrio_cajas), 0, 'Caja mal puesta hace reproceso sin destrío');

  const movDestrioCielo = env.repo.getMovimientos().find(m => (
    m.codigo_articulo === 'TOMATE FICTICIO CIELO'
    && m.codigo_envase === 'CAJA MADERA'
    && m.motivo_ajuste === 'DESTRIO'
  ));
  assert.ok(movDestrioCielo && Number(movDestrioCielo.cajas) === 26, 'El sobrante de 26 cajas se apunta como DESTRIO');

  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO CIELO', 'CAJA CARTON'), 44);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO CIELO', 'CAJA MADERA'), 40);
  assert.strictEqual(env.movementService.comprobarConsistencia().consistente, true);
});

// 8. Aceptación 8: Deshacer, seguridad (sin sesión, CONSULTA, ADMIN), cierre, nombres legibles y UI
test('8. Deshacer anula exactamente lo creado; seguridad, cierre guiado, nombres legibles y UI descuadres.html', () => {
  const env = crearEntorno('2026-11-29');

  Codigo.adminConfigurarBajoPedido([
    { articulo: 'TOMATE FICTICIO BRISA 500', origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }] }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  const entGranel = registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 200,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarConfeccionSinOrigenFicticia(env, {
    articulo: 'TOMATE FICTICIO BRISA 500',
    envase: 'EPS 106',
    cajasConfeccion: 100,
    fecha: '2026-11-29',
    numero: '801'
  });

  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'BRISA',
    lineas: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', deberia: 200, hay: 140 }]
  }, 'encargado@ficticio.test');

  // Cierre debe mostrar paso «Revisar descuadres · quedan 1» tras el cuadre
  const cierreAntes = env.cierreService.obtenerCierre('2026-11-29');
  const pasoDescAntes = cierreAntes.pasos.find(p => p.clave === 'descuadres');
  assert.ok(pasoDescAntes, 'El cierre debe incluir el paso de revisar descuadres');
  assert.strictEqual(pasoDescAntes.n, 6);
  assert.strictEqual(pasoDescAntes.estado, 'PENDIENTE');
  assert.ok(pasoDescAntes.detalle.includes('quedan 1'), `Detalle esperado, recibido: ${pasoDescAntes.detalle}`);

  // Confirmar confección vía API autenticada
  const analisis = conContextoDePrueba_(
    'Encargado Test',
    'ENCARGADO',
    () => Codigo.apiAnalizarDescuadres('2026-11-29', { repository: env.repo, descuadreService: env.descuadreService })
  );
  const resConf = conContextoDePrueba_(
    'Encargado Test',
    'ENCARGADO',
    () => Codigo.apiConfirmarDescuadre(analisis.confeccion[0], { repository: env.repo, descuadreService: env.descuadreService })
  );
  assert.strictEqual(resConf.success, true);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 140);

  // Cierre pasa a HECHO en paso descuadres
  const cierreDespues = env.cierreService.obtenerCierre('2026-11-29');
  const pasoDescDespues = cierreDespues.pasos.find(p => p.clave === 'descuadres');
  assert.strictEqual(pasoDescDespues.estado, 'HECHO');

  // Nombres legibles en NombresLegibles, Movimientos e historial de partida
  assert.strictEqual(motivoLegible_('CONFECCION'), 'Confeccionado para pedido');
  assert.strictEqual(motivoLegible_('A_CONFECCION'), 'Granel a confección');
  const hist = env.operacionesService.listarMovimientos({ limite: 50 });
  const todosItems = hist.grupos.reduce((acc, g) => acc.concat(g.elementos || []), []);
  assert.ok(
    todosItems.some(it => String(it.detalle || '').includes('Confeccionado para pedido') || String(it.texto || '').includes('Confeccionado para pedido')),
    'Movimientos debe mostrar «Confeccionado para pedido»'
  );
  assert.ok(
    todosItems.some(it => String(it.detalle || '').includes('Granel a confección') || String(it.texto || '').includes('Granel a confección')),
    'Movimientos debe mostrar «Granel a confección»'
  );
  const partidaGranel = env.inicioService.obtenerPartida(entGranel.capa_creada.id_capa);
  assert.ok(partidaGranel.consumos.some(c => c.tipo === 'A_CONFECCION' && Number(c.cajas) === 60), 'El historial de la partida debe incluir el consumo A_CONFECCION');

  // Deshacer confirmación
  const resDes = conContextoDePrueba_(
    'Encargado Test',
    'ENCARGADO',
    () => Codigo.apiDeshacerDescuadre(resConf.id_confirmacion, { repository: env.repo, descuadreService: env.descuadreService })
  );
  assert.strictEqual(resDes.success, true);
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), 200, 'Deshacer debe restaurar el stock a 200');
  const analisisTrasDes = env.descuadreService.analizar('2026-11-29');
  assert.strictEqual(analisisTrasDes.confeccion.length, 1, 'Tras deshacer, la propuesta vuelve a estar pendiente');
  assert.strictEqual(env.movementService.comprobarConsistencia().consistente, true);

  // Seguridad: sin sesión → «Acceso no autorizado»
  assert.throws(() => Codigo.apiAnalizarDescuadres('2026-11-29', { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => Codigo.apiConfirmarDescuadre({}, { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => Codigo.apiConfirmarTodasConfecciones('2026-11-29', {}, { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => Codigo.apiDeshacerDescuadre('CONF-1', { repository: env.repo }), /Acceso no autorizado/);

  // Seguridad: adminConfigurarBajoPedido exige propietario
  assert.throws(() => Codigo.adminConfigurarBajoPedido([], {
    repository: env.repo,
    session: {
      getActiveUser: () => ({ getEmail: () => 'otro@ficticio.test' }),
      getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
    }
  }), /Operación reservada al administrador/);

  // Seguridad: PERMISOS_API exige ENCARGADO (CONSULTA rechazado, ENCARGADO permitido)
  for (const fnNombre of ['apiAnalizarDescuadres', 'apiConfirmarDescuadre', 'apiConfirmarTodasConfecciones', 'apiDeshacerDescuadre']) {
    assert.strictEqual(PERMISOS_API[fnNombre], 'ENCARGADO', `${fnNombre} debe exigir rol ENCARGADO`);
    assert.strictEqual(rolAlcanza_('CONSULTA', PERMISOS_API[fnNombre]), false, `CONSULTA no debe poder llamar a ${fnNombre}`);
    assert.strictEqual(rolAlcanza_('ENCARGADO', PERMISOS_API[fnNombre]), true, `ENCARGADO debe poder llamar a ${fnNombre}`);
  }
  const sinSesApiLlamar = Codigo.apiLlamar('sesion-invalida', 'apiAnalizarDescuadres', ['2026-11-29']);
  assert.strictEqual(sinSesApiLlamar.success, false);
  assert.strictEqual(sinSesApiLlamar.errorCode, 'SESION_INVALIDA');

  // Deshacer en CAJA_MAL_PUESTA también anula reproceso + destrío y restaura stock exacto
  const envCaja = crearEntorno('2026-11-29');
  registrarEntradaFicticia(envCaja, {
    codigo_articulo: 'TOMATE FICTICIO CIELO',
    codigo_envase: 'CAJA CARTON',
    cajas: 10,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  registrarEntradaFicticia(envCaja, {
    codigo_articulo: 'TOMATE FICTICIO CIELO',
    codigo_envase: 'CAJA MADERA',
    cajas: 100,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });
  const cCaja = envCaja.cuadreService.obtenerCuadre();
  envCaja.cuadreService.confirmarFamilia({
    id_cuadre: cCaja.id_cuadre,
    familia: 'CIELO',
    diferir_ajustes: true,
    lineas: [
      { articulo: 'TOMATE FICTICIO CIELO', envase: 'CAJA CARTON', deberia: 10, hay: 44 },
      { articulo: 'TOMATE FICTICIO CIELO', envase: 'CAJA MADERA', deberia: 100, hay: 40 }
    ]
  }, 'encargado@ficticio.test');
  const anCaja = envCaja.descuadreService.analizar('2026-11-29');
  const rCaja = envCaja.descuadreService.confirmarPropuesta(anCaja.sin_explicacion[0], 'encargado@ficticio.test');
  assert.strictEqual(rCaja.success, true);
  assert.strictEqual(stockDe(envCaja.repo, 'TOMATE FICTICIO CIELO', 'CAJA CARTON'), 44);
  assert.strictEqual(stockDe(envCaja.repo, 'TOMATE FICTICIO CIELO', 'CAJA MADERA'), 40);
  const rDesCaja = envCaja.descuadreService.deshacerConfirmacion(rCaja.id_confirmacion, 'encargado@ficticio.test');
  assert.strictEqual(rDesCaja.success, true);
  assert.strictEqual(stockDe(envCaja.repo, 'TOMATE FICTICIO CIELO', 'CAJA CARTON'), 10);
  assert.strictEqual(stockDe(envCaja.repo, 'TOMATE FICTICIO CIELO', 'CAJA MADERA'), 100);
  assert.strictEqual(envCaja.movementService.comprobarConsistencia().consistente, true);

  // Verificación estática de UI descuadres.html (sin inline style, con textos exigidos)
  const uiPath = path.join(__dirname, '..', 'src', 'ui', 'descuadres.html');
  const uiHtml = fs.readFileSync(uiPath, 'utf8');
  assert.strictEqual(/\sstyle=/.test(uiHtml), false, 'src/ui/descuadres.html no debe usar style="" en línea');
  assert.ok(uiHtml.includes('Confirmar todas las de confección'));
  assert.ok(uiHtml.includes('Sin explicar'));
  assert.ok(uiHtml.includes('Deshacer'));
  assert.ok(uiHtml.includes('sl-descuadres-ambar'));
});

// 9. Aceptación 9: Invariantes en 30 semillas aleatorias deterministas
test('9. Invariantes (30 semillas): consistencia, FIFO, bajo pedido >= 0, stock = contado tras confirmar, idempotencia por trozos', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const rng = crearPrng(seed * 7919);
    const env = crearEntorno('2026-11-29');

    Codigo.adminConfigurarBajoPedido([
      {
        articulo: 'TOMATE FICTICIO BRISA 500',
        origenes: [
          { articulo: 'TOMATE FICTICIO BRISA GRANEL' },
          { articulo: 'TOMATE FICTICIO BRISA SABOR' }
        ]
      },
      {
        articulo: 'TOMATE FICTICIO PRIMA',
        origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }]
      }
    ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

    // Entradas iniciales multi-capa en granel, suelto y caja mal puesta
    const granelIni1 = randInt(rng, 40, 120);
    const granelIni2 = randInt(rng, 40, 120);
    const saborIni = randInt(rng, 30, 100);
    const primaIni = randInt(rng, 0, 20);
    const soleraIni = randInt(rng, 15, 60);
    const cieloCartonIni = randInt(rng, 5, 30);
    const cieloMaderaIni = randInt(rng, 40, 120);

    registrarEntradaFicticia(env, {
      codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
      codigo_envase: 'CAJA MADERA',
      cajas: granelIni1,
      fecha_negocio: '2026-11-27',
      usuario: 'admin@ficticio.test'
    });
    registrarEntradaFicticia(env, {
      codigo_articulo: 'TOMATE FICTICIO BRISA GRANEL',
      codigo_envase: 'CAJA MADERA',
      cajas: granelIni2,
      fecha_negocio: '2026-11-28',
      usuario: 'admin@ficticio.test'
    });
    registrarEntradaFicticia(env, {
      codigo_articulo: 'TOMATE FICTICIO BRISA SABOR',
      codigo_envase: 'CAJA MADERA',
      cajas: saborIni,
      fecha_negocio: '2026-11-28',
      usuario: 'admin@ficticio.test'
    });
    if (primaIni > 0) {
      registrarEntradaFicticia(env, {
        codigo_articulo: 'TOMATE FICTICIO PRIMA',
        codigo_envase: 'EPS 106',
        cajas: primaIni,
        fecha_negocio: '2026-11-28',
        usuario: 'admin@ficticio.test'
      });
    }
    registrarEntradaFicticia(env, {
      codigo_articulo: 'TOMATE FICTICIO SOLERA GG',
      codigo_envase: 'CAJA MADERA',
      cajas: soleraIni,
      fecha_negocio: '2026-11-28',
      usuario: 'admin@ficticio.test'
    });
    registrarEntradaFicticia(env, {
      codigo_articulo: 'TOMATE FICTICIO CIELO',
      codigo_envase: 'CAJA CARTON',
      cajas: cieloCartonIni,
      fecha_negocio: '2026-11-28',
      usuario: 'admin@ficticio.test'
    });
    registrarEntradaFicticia(env, {
      codigo_articulo: 'TOMATE FICTICIO CIELO',
      codigo_envase: 'CAJA MADERA',
      cajas: cieloMaderaIni,
      fecha_negocio: '2026-11-28',
      usuario: 'admin@ficticio.test'
    });

    // Ventas de artículos bajo pedido en 2 albaranes (probamos idempotencia por trozos)
    const ventaBrisa500 = randInt(rng, 20, 80);
    const ventaPrima = randInt(rng, 10, 45);
    const filasV = [
      { serie: 'AVT26', numero: `${seed}01`, fecha: '29/11/2026', articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: ventaBrisa500 },
      { serie: 'AVT26', numero: `${seed}02`, fecha: '29/11/2026', articulo: 'TOMATE FICTICIO PRIMA', envase: 'EPS 106', cajas: ventaPrima }
    ];
    const csvCompleto = csvVentas(filasV);

    // Confirmar por trozos (1 documento por tramo) + reintentar el mismo CSV completo
    const impPorTrozos = new ImportacionService({
      repository: env.repo,
      movementService: env.movementService,
      catalogoService: env.catalogoService,
      lockService: env.lockService,
      umbralTramos: 1
    });
    const rTramo = impPorTrozos.confirmar(csvCompleto, '', 'encargado@ficticio.test');
    assert.strictEqual(rTramo.conteos.nuevos, 2, `Semilla ${seed}: deben aplicarse los 2 albaranes`);
    assert.strictEqual(rTramo.tramos, 2, `Semilla ${seed}: con umbralTramos=1 debe ejecutarse en 2 tramos`);
    const movsTrasTramo = env.repo.getMovimientos().length;
    const rIdemp = impPorTrozos.confirmar(csvCompleto, '', 'encargado@ficticio.test');
    assert.ok(rIdemp.status === 'YA_IMPORTADO' || (rIdemp.conteos && rIdemp.conteos.nuevos === 0), `Semilla ${seed}: reimportar por trozos debe ser idempotente`);
    assert.strictEqual(env.repo.getMovimientos().length, movsTrasTramo, `Semilla ${seed}: 0 movimientos duplicados`);

    // Invariante: bajo pedido nunca negativo
    assert.ok(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106') >= 0, `Semilla ${seed}: Brisa 500 >= 0`);
    assert.ok(stockDe(env.repo, 'TOMATE FICTICIO PRIMA', 'EPS 106') >= 0, `Semilla ${seed}: Prima >= 0`);

    // Cuadre de la noche con diferencias aleatorias sobre el stock actual tras el descuento automático T-062
    const stockGranelActual = stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA');
    const stockSaborActual = stockDe(env.repo, 'TOMATE FICTICIO BRISA SABOR', 'CAJA MADERA');
    const faltaGranel = stockGranelActual > 1 ? randInt(rng, 1, Math.min(stockGranelActual - 1, 70)) : 0;
    const faltaSabor = stockSaborActual > 1 ? randInt(rng, 0, Math.min(stockSaborActual - 1, 30)) : 0;
    const difSolera = randInt(rng, -Math.min(soleraIni - 1, 10), 8);
    const cajaMovida = randInt(rng, 1, Math.min(cieloMaderaIni - 5, 25));
    const extraDestrioMadera = randInt(rng, 0, Math.min(cieloMaderaIni - cajaMovida - 1, 15));

    const hayGranel = stockGranelActual - faltaGranel;
    const haySabor = stockSaborActual - faltaSabor;
    const haySolera = soleraIni + difSolera;
    const hayCieloCarton = cieloCartonIni + cajaMovida;
    const hayCieloMadera = cieloMaderaIni - cajaMovida - extraDestrioMadera;

    const cuadre = env.cuadreService.obtenerCuadre();
    env.cuadreService.confirmarFamilia({
      id_cuadre: cuadre.id_cuadre,
      familia: 'BRISA',
      lineas: [
        { articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', deberia: stockGranelActual, hay: hayGranel },
        { articulo: 'TOMATE FICTICIO BRISA SABOR', envase: 'CAJA MADERA', deberia: stockSaborActual, hay: haySabor }
      ]
    }, 'encargado@ficticio.test');
    env.cuadreService.confirmarFamilia({
      id_cuadre: cuadre.id_cuadre,
      familia: 'SOLERA',
      lineas: [
        { articulo: 'TOMATE FICTICIO SOLERA GG', envase: 'CAJA MADERA', deberia: soleraIni, hay: haySolera }
      ]
    }, 'encargado@ficticio.test');
    env.cuadreService.confirmarFamilia({
      id_cuadre: cuadre.id_cuadre,
      familia: 'CIELO',
      lineas: [
        { articulo: 'TOMATE FICTICIO CIELO', envase: 'CAJA CARTON', deberia: cieloCartonIni, hay: hayCieloCarton },
        { articulo: 'TOMATE FICTICIO CIELO', envase: 'CAJA MADERA', deberia: cieloMaderaIni, hay: hayCieloMadera }
      ]
    }, 'encargado@ficticio.test');

    // Confirmar todas las propuestas de confección + todas las sin explicación
    env.descuadreService.confirmarTodasConfecciones('2026-11-29', {}, 'encargado@ficticio.test');
    let guard = 0;
    while (guard < 20) {
      guard++;
      const an = env.descuadreService.analizar('2026-11-29');
      if (an.confeccion.length === 0 && an.sin_explicacion.length === 0) break;
      const sig = an.confeccion[0] || an.sin_explicacion[0];
      env.descuadreService.confirmarPropuesta(sig, 'encargado@ficticio.test');
    }
    const anFinal = env.descuadreService.analizar('2026-11-29');
    assert.strictEqual(anFinal.total_pendientes, 0, `Semilla ${seed}: deben quedar 0 descuadres pendientes`);

    // Invariante 1: consistencia del libro (estado vivo === reconstruir(MOVIMIENTOS))
    const cons = env.movementService.comprobarConsistencia();
    assert.strictEqual(cons.consistente, true, `Semilla ${seed}: inconsistencia detectada: ${JSON.stringify(cons.diferencias)}`);

    // Invariante 2: consumos por capa en reconstrucción === cajas_consumidas de CAPAS_FIFO
    const movs = env.repo.getMovimientos();
    const rec = reconstruir(movs);
    assert.strictEqual(rec.isConsistent, true, `Semilla ${seed}: reconstruir(movs).isConsistent debe ser true`);
    const anulados = new Set(movs.filter(m => m.tipo_movimiento === 'ANULACION' && m.id_movimiento_ref).map(m => m.id_movimiento_ref));
    const consumoNetoPorCapa = new Map();
    const mapaConsumos = (rec.estado && rec.estado.consumosPorMovimiento) || {};
    const entradasConsumo = mapaConsumos instanceof Map
      ? Array.from(mapaConsumos.entries())
      : Object.entries(mapaConsumos);
    for (const [idMov, lista] of entradasConsumo) {
      if (anulados.has(idMov)) continue;
      for (const item of (Array.isArray(lista) ? lista : [])) {
        consumoNetoPorCapa.set(item.id_capa, (consumoNetoPorCapa.get(item.id_capa) || 0) + Number(item.cajas || 0));
      }
    }
    for (const capa of env.repo.getCapasFifo()) {
      if (capa.estado_capa === 'ANULADA') continue;
      const esperado = Number(consumoNetoPorCapa.get(capa.id_capa) || 0);
      assert.strictEqual(
        Number(capa.cajas_consumidas),
        esperado,
        `Semilla ${seed}: capa ${capa.id_capa} cajas_consumidas=${capa.cajas_consumidas} != consumos=${esperado}`
      );
    }

    // Invariante 3: bajo pedido nunca negativo (exactamente max(0, stockInicial - venta))
    assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 0, `Semilla ${seed}: Brisa 500 = 0`);
    assert.strictEqual(
      stockDe(env.repo, 'TOMATE FICTICIO PRIMA', 'EPS 106'),
      Math.max(0, primaIni - ventaPrima),
      `Semilla ${seed}: Prima === max(0, primaIni - ventaPrima) y nunca negativo`
    );

    // Invariante 4: tras confirmar todas las propuestas, stock === hay en TODAS las líneas contadas del cuadre
    assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA GRANEL', 'CAJA MADERA'), hayGranel, `Semilla ${seed}: Brisa Granel === hay`);
    assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA SABOR', 'CAJA MADERA'), haySabor, `Semilla ${seed}: Brisa Sabor === hay`);
    assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO SOLERA GG', 'CAJA MADERA'), haySolera, `Semilla ${seed}: Solera GG === hay`);
    assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO CIELO', 'CAJA CARTON'), hayCieloCarton, `Semilla ${seed}: Cielo Cartón === hay`);
    assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO CIELO', 'CAJA MADERA'), hayCieloMadera, `Semilla ${seed}: Cielo Madera === hay`);
  }
});

// 10. Corrección 1: BAJO_PEDIDO_SOBRANTE con acción «Se quedan en cámara» (SE_QUEDAN) + Deshacer
test('10. Bajo pedido con 15 en stock y contadas 15: SE_QUEDAN no crea movimientos, total_pendientes = 0 y deshacer la restaura', () => {
  const env = crearEntorno('2026-11-29');

  Codigo.adminConfigurarBajoPedido([
    {
      articulo: 'TOMATE FICTICIO BRISA 500',
      origenes: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL' }]
    }
  ], { repository: env.repo, session: env.sessionOwner, lockService: env.lockService });

  registrarEntradaFicticia(env, {
    codigo_articulo: 'TOMATE FICTICIO BRISA 500',
    codigo_envase: 'EPS 106',
    cajas: 15,
    fecha_negocio: '2026-11-28',
    usuario: 'admin@ficticio.test'
  });

  const cuadre = env.cuadreService.obtenerCuadre();
  env.cuadreService.confirmarFamilia({
    id_cuadre: cuadre.id_cuadre,
    familia: 'BRISA',
    lineas: [
      { articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', deberia: 15, hay: 15 }
    ]
  }, 'encargado@ficticio.test');

  const anAntes = env.descuadreService.analizar('2026-11-29');
  assert.strictEqual(anAntes.total_pendientes, 1);
  const prop = anAntes.sin_explicacion.find(p => p.tipo === 'BAJO_PEDIDO_SOBRANTE');
  assert.ok(prop, 'Debe aparecer la propuesta BAJO_PEDIDO_SOBRANTE');
  assert.ok(Array.isArray(prop.acciones) && prop.acciones.includes('DESTRIO') && prop.acciones.includes('SE_QUEDAN'));

  const movsAntes = env.repo.getMovimientos().length;
  const resSeQuedan = env.descuadreService.confirmarPropuesta(
    Object.assign({}, prop, { accion: 'SE_QUEDAN' }),
    'encargado@ficticio.test'
  );
  assert.strictEqual(resSeQuedan.success, true);
  assert.strictEqual(resSeQuedan.tipo, 'SE_QUEDAN');
  assert.strictEqual(resSeQuedan.ids_movimientos.length, 0);
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes, 'SE_QUEDAN no debe crear ningún movimiento');
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 15, 'El stock debe seguir en 15');

  const lineasCuadre = env.repo.getCuadreLineas();
  const linea = lineasCuadre.find(l => l.id_linea_cuadre === prop.id_linea_cuadre);
  assert.ok(linea);
  assert.strictEqual(linea.estado_revision, 'REVISADA');
  assert.strictEqual(linea.tipo_resolucion, 'SE_QUEDAN');

  const anDespues = env.descuadreService.analizar('2026-11-29');
  assert.strictEqual(anDespues.total_pendientes, 0, 'Tras SE_QUEDAN no debe contar en quedan N');
  assert.strictEqual(anDespues.quedan, 0);

  // Deshacer la devuelve a pendiente
  const resDes = env.descuadreService.deshacerConfirmacion(resSeQuedan.id_confirmacion, 'encargado@ficticio.test');
  assert.strictEqual(resDes.success, true);
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes, 'Deshacer SE_QUEDAN tampoco crea movimientos');
  assert.strictEqual(stockDe(env.repo, 'TOMATE FICTICIO BRISA 500', 'EPS 106'), 15);

  const anTrasDes = env.descuadreService.analizar('2026-11-29');
  assert.strictEqual(anTrasDes.total_pendientes, 1, 'Tras deshacer vuelve a aparecer como pendiente');
  assert.ok(anTrasDes.sin_explicacion.some(p => p.tipo === 'BAJO_PEDIDO_SOBRANTE'));

  // Verificar botón en src/ui/descuadres.html
  const uiHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'descuadres.html'), 'utf8');
  assert.ok(uiHtml.includes('Se quedan en cámara'));
  assert.ok(uiHtml.includes('data-desc-accion="SE_QUEDAN"'));
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-046: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) process.exit(1);
