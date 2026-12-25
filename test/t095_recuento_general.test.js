/**
 * STOCK-LIGHT — Suite de pruebas T-095:
 * Recuento general y por variedad: empezar de lo contado.
 *
 * Cubre los 13 puntos de aceptación (incluyendo 300 secuencias aleatorias con
 * comprobarConsistencia, CONSUMOS_FIFO === cajas_consumidas y rebuildStock,
 * las 11 APIs de F.2, corte de importación, doble de hoja estilo Sheets,
 * fallo a medias, deshacer, permisos y exportación de configuración).
 *
 * Datos 100 % inventados (D-015). Ejecutable: node test/t095_recuento_general.test.js
 */

'use strict';

const assert = require('assert');
const { crearEntorno } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { RecuentoService } = require('../src/RecuentoService');
const { conContextoDePrueba_ } = require('../src/Seguridad');
const {
  estaCubiertoPorRecuento_,
  calcularCorteRecuento_,
  calcularSeEstanAcabando_,
  esDiferenciaGrandeRecuento_,
  sanearTextoRecuento_
} = require('../src/RecuentoNucleo');
const { calcularRachaFiabilidadPuro_ } = require('../src/FiabilidadService');
const cfgMod = require('../src/ConfiguracionService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const {
  apiObtenerEstadoRecuento,
  apiAbrirRecuento,
  apiObtenerHojaRecuento,
  apiGuardarVariedadRecuento,
  apiAplicarSeEstanAcabando,
  apiPrevisualizarRecuento,
  apiAplicarRecuento,
  apiDeshacerRecuento,
  apiAnularEntrada,
  apiAnularSalida,
  apiCorregirEntrada,
  apiCorregirSalida,
  apiAnularAjuste,
  apiAnularReproceso,
  apiAplicarVersion,
  apiAnularEntradaDesaparecida,
  apiReintentarPendientes,
  apiResolverConfeccion,
  apiDeshacerDescuadre
} = require('../src/Código');

let passed = 0;
let failed = 0;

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

function crearProps() {
  const m = new Map();
  return {
    getProperty: k => (m.has(k) ? m.get(k) : null),
    setProperty: (k, v) => m.set(k, String(v)),
    deleteProperty: k => m.delete(k),
    getProperties: () => Object.fromEntries(m.entries())
  };
}

function crearLock() {
  return {
    tryLock: () => true,
    waitLock: () => true,
    releaseLock: () => {}
  };
}

function crearEnvBase(opts) {
  const env = crearEntorno();
  const repo = env.repo;
  repo.provisionDatabase();
  const props = crearProps();
  const lock = crearLock();
  let tickMs = Date.parse((opts && opts.ahora) || '2026-12-25T16:00:00Z');
  const clock = () => {
    const d = new Date(tickMs);
    tickMs += 1000;
    return d;
  };
  let backupFalla = false;
  let copias = 0;
  const crearCopiaSeguridad = (motivo) => {
    if (backupFalla) return { success: false, error: 'Fallo simulado de copia' };
    copias++;
    return { success: true, nombre: `COPIA_${motivo}_${copias}` };
  };

  // Sembrar catálogo y agricultores ficticios
  repo.replaceTable('AGRUPACIONES', [
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'ROSA', subgrupo: '', filtro: 'ROSA', activo: 'TRUE', color: '#e06c75', dias_aviso: 4, stock_bajo: 10 },
    { agrupacion: 'COMERCIAL', orden: 2, grupo: 'CHERRY', subgrupo: '', filtro: 'CHERRY', activo: 'TRUE', color: '#98c379', dias_aviso: 4, stock_bajo: 10 }
  ]);
  repo.replaceTable('MAESTRO', [
    { codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', nombre_articulo: 'Tomate Rosa G', descripcion_envase: 'Madera', es_predeterminado: 'TRUE', grupo_comercial: 'ROSA', activo: 'TRUE', tenant_id: 'T1', fecha_alta: '2026-12-01' },
    { codigo_articulo: 'TOMATE ROSA M', codigo_envase: 'CARTON', nombre_articulo: 'Tomate Rosa M', descripcion_envase: 'Cartón', es_predeterminado: 'TRUE', grupo_comercial: 'ROSA', activo: 'TRUE', tenant_id: 'T1', fecha_alta: '2026-12-01' },
    { codigo_articulo: 'CHERRY RAMA', codigo_envase: 'EPS', nombre_articulo: 'Cherry Rama', descripcion_envase: 'EPS', es_predeterminado: 'TRUE', grupo_comercial: 'CHERRY', activo: 'TRUE', tenant_id: 'T1', fecha_alta: '2026-12-01' }
  ]);
  repo.replaceTable('CATALOGO', [
    { articulo: 'TOMATE ROSA G', envase: 'MADERA', atributo: 'GRUPO', valor: 'ROSA', activo: 'TRUE', observaciones: '' },
    { articulo: 'TOMATE ROSA M', envase: 'CARTON', atributo: 'GRUPO', valor: 'ROSA', activo: 'TRUE', observaciones: '' },
    { articulo: 'CHERRY RAMA', envase: 'EPS', atributo: 'GRUPO', valor: 'CHERRY', activo: 'TRUE', observaciones: '' }
  ]);
  repo.replaceTable('AGRICULTORES', [
    { numero: '101', nombre: 'Finca Norte', activo: 'TRUE' },
    { numero: '102', nombre: 'Finca Sur', activo: 'TRUE' },
    { numero: '103', nombre: 'Finca Este', activo: 'TRUE' }
  ]);

  const movSvc = new MovementService({ repository: repo, lockService: lock });
  const recSvc = new RecuentoService({
    repository: repo,
    lockService: lock,
    propertiesService: props,
    clock,
    crearCopiaSeguridad,
    movementService: movSvc
  });

  const apiOpts = {
    repository: repo,
    lockService: lock,
    propertiesService: props,
    clock,
    crearCopiaSeguridad,
    movementService: movSvc,
    recuentoService: recSvc
  };

  const entrada = (art, env, cajas, proveedor, fecha, docId) => {
    const res = movSvc.registrarEntrada(
      { id_documento: docId || `DOC-${Math.random().toString(36).slice(2, 8)}`, tipo_documento: 'ENTRADA', fecha_documento: fecha, entidad_nombre: proveedor, serie: 'REC', numero: String(Math.floor(Math.random() * 9000 + 1000)) },
      [{ codigo_articulo: art, codigo_envase: env, cajas }],
      'Ana'
    );
    assert.ok(res && res.success !== false, 'Entrada fallida: ' + JSON.stringify(res));
    return res;
  };

  const salida = (art, env, cajas, cliente, fecha, docId) => {
    const res = movSvc.registrarSalida(
      { id_documento: docId || `SAL-${Math.random().toString(36).slice(2, 8)}`, tipo_documento: 'SALIDA', fecha_documento: fecha, entidad_nombre: cliente, serie: 'AVT', numero: String(Math.floor(Math.random() * 9000 + 1000)) },
      [{ codigo_articulo: art, codigo_envase: env, cajas }],
      'Ana'
    );
    assert.ok(res && res.success !== false, 'Salida fallida: ' + JSON.stringify(res));
    return res;
  };

  const snapshotActivas = () => {
    const map = new Map();
    for (const c of repo.getCapasFifo()) {
      if (String(c.estado_capa).toUpperCase() !== 'ACTIVA' || Number(c.cajas_restantes || 0) <= 0) continue;
      const k = `${c.codigo_articulo}|${c.codigo_envase}|${c.proveedor}|${c.fecha_capa}`;
      map.set(k, (map.get(k) || 0) + Number(c.cajas_restantes));
    }
    return Object.fromEntries(Array.from(map.entries()).sort());
  };

  const setBackupFalla = (v) => { backupFalla = Boolean(v); };
  const getCopias = () => copias;

  return { env, repo, props, lock, movSvc, recSvc, apiOpts, entrada, salida, snapshotActivas, setBackupFalla, getCopias, clock };
}

function verificarInvariantes(repo, descripcion) {
  const movSvcCheck = new MovementService({ repository: repo });
  const capas = repo.getCapasFifo();
  const consumos = repo.getConsumosFifo();
  const stock = repo.getStockActual();

  // 1) CONSUMOS_FIFO por capa === cajas_consumidas
  const sumCons = new Map();
  for (const c of consumos) {
    const id = String(c.id_capa || '');
    sumCons.set(id, (sumCons.get(id) || 0) + Number(c.cajas || 0));
  }
  for (const l of capas) {
    const cons = sumCons.get(String(l.id_capa)) || 0;
    assert.strictEqual(
      cons,
      Number(l.cajas_consumidas || 0),
      `[${descripcion}] CONSUMOS_FIFO (${cons}) != cajas_consumidas (${l.cajas_consumidas}) en capa ${l.id_capa}`
    );
  }

  // 2) STOCK_ACTUAL por art|env === suma de cajas_restantes activas
  const calc = new Map();
  for (const l of capas) {
    if (String(l.estado_capa).toUpperCase() === 'ACTIVA' && Number(l.cajas_restantes || 0) > 0) {
      const k = `${l.codigo_articulo}|${l.codigo_envase}`;
      calc.set(k, (calc.get(k) || 0) + Number(l.cajas_restantes));
    }
  }
  for (const s of stock) {
    const k = `${s.codigo_articulo}|${s.codigo_envase}`;
    assert.strictEqual(
      Number(s.cajas_actuales || 0),
      calc.get(k) || 0,
      `[${descripcion}] STOCK_ACTUAL (${s.cajas_actuales}) != capas activas (${calc.get(k) || 0}) en ${k}`
    );
  }

  // 3) comprobarConsistencia()
  const consRes = movSvcCheck.comprobarConsistencia();
  assert.strictEqual(
    consRes.consistente,
    true,
    `[${descripcion}] comprobarConsistencia fallo: ${JSON.stringify(consRes.errores || consRes)}`
  );
}

console.log('\n================================================================');
console.log(' SUITE T-095: Recuento general y por variedad');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. El resultado es lo contado (exactamente artículo, caja, agricultor, día y cajas)
// ---------------------------------------------------------------------------
runTest('1. El resultado tras aplicar es exactamente lo contado (ni una partida más ni una menos)', () => {
  const ctx = crearEnvBase();
  ctx.entrada('TOMATE ROSA G', 'MADERA', 100, 'Finca Norte', '2026-12-20');
  ctx.entrada('TOMATE ROSA G', 'MADERA', 40, 'Finca Sur', '2026-12-22');
  ctx.entrada('CHERRY RAMA', 'EPS', 60, 'Finca Este', '2026-12-21');

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  // Contar ROSA: Finca Norte -> 88 (-12), Finca Sur -> 0 (No queda), añadir Finca Este 2026-12-23 -> 25 (nueva)
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 88 },
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Sur', fecha_entrada: '2026-12-22', cajas_contadas: 0 },
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Este', fecha_entrada: '2026-12-23', cajas_contadas: 25 }
  ], 'Ana');
  // Contar CHERRY: igual (60)
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'CHERRY', [
    { variedad: 'CHERRY', articulo: 'CHERRY RAMA', envase: 'EPS', agricultor: 'Finca Este', fecha_entrada: '2026-12-21', cajas_contadas: 60 }
  ], 'Ana');

  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  assert.strictEqual(prev.puede_aplicar, true);
  assert.strictEqual(prev.cajas_app, 200);
  assert.strictEqual(prev.cajas_contadas, 173);
  assert.strictEqual(prev.cajas_faltan, 52); // 12 + 40
  assert.strictEqual(prev.cajas_sobran, 25); // nueva partida

  const res = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, prev.corte, 'Admin');
  assert.strictEqual(res.success, true);
  assert.strictEqual(ctx.getCopias(), 1, 'Debe haber hecho copia de seguridad previa en GENERAL');

  assert.deepStrictEqual(ctx.snapshotActivas(), {
    'CHERRY RAMA|EPS|Finca Este|2026-12-21': 60,
    'TOMATE ROSA G|MADERA|Finca Este|2026-12-23': 25,
    'TOMATE ROSA G|MADERA|Finca Norte|2026-12-20': 88
  });
  verificarInvariantes(ctx.repo, 'T1');
});

// ---------------------------------------------------------------------------
// 2. Partida igual (sin mov), de menos, de más, nueva, agotada que reaparece y varias en una fila
// ---------------------------------------------------------------------------
runTest('2. Igual (0 mov), de menos, de más, nueva, agotada que reaparece y varias en una fila', () => {
  const ctx = crearEnvBase();
  // Dos capas de la misma partida (Finca Norte 2026-12-20): 30 y 20 = 50
  ctx.entrada('TOMATE ROSA G', 'MADERA', 30, 'Finca Norte', '2026-12-20', 'D1');
  ctx.entrada('TOMATE ROSA G', 'MADERA', 20, 'Finca Norte', '2026-12-20', 'D2');
  // Una agotada (Finca Sur 2026-12-18)
  ctx.entrada('TOMATE ROSA G', 'MADERA', 15, 'Finca Sur', '2026-12-18', 'D3');
  ctx.salida('TOMATE ROSA G', 'MADERA', 15, 'Cliente X', '2026-12-19', 'S1');
  // Una igual (CHERRY)
  ctx.entrada('CHERRY RAMA', 'EPS', 40, 'Finca Este', '2026-12-21', 'D4');
  const movsAntes = ctx.repo.getMovimientos().length;

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  // Comprobar que obtenerHojaRecuento NO revela cajas_app antes de contar
  const hojaPre = ctx.recSvc.obtenerHojaRecuento(ab.id_recuento, 'ROSA');
  assert.strictEqual(hojaPre.lineas[0].cajas_app, null, 'B.2: no debe revelar cajas_app antes de contar');

  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 40 }, // -10 (quita de la más antigua)
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Sur', fecha_entrada: '2026-12-18', cajas_contadas: 7 }     // agotada que reaparece (+7)
  ], 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'CHERRY', [
    { variedad: 'CHERRY', articulo: 'CHERRY RAMA', envase: 'EPS', agricultor: 'Finca Este', fecha_entrada: '2026-12-21', cajas_contadas: 40 }      // igual (0 movs)
  ], 'Ana');

  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  const res = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, prev.corte, 'Admin');
  assert.strictEqual(res.success, true);

  const movsNuevos = ctx.repo.getMovimientos().slice(movsAntes);
  assert.strictEqual(movsNuevos.filter(m => m.codigo_articulo === 'CHERRY RAMA').length, 0, 'Igual no crea movimientos');
  assert.strictEqual(movsNuevos.filter(m => m.codigo_articulo === 'TOMATE ROSA G').length, 2, '1 menos + 1 reactivación');
  verificarInvariantes(ctx.repo, 'T2');

  // Ahora una de más en partida con 2 capas -> añade a la más nueva
  const ab2 = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-26' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab2.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 52 }, // +12
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Sur', fecha_entrada: '2026-12-18', cajas_contadas: 7 }
  ], 'Ana');
  const prev2 = ctx.recSvc.previsualizarRecuento(ab2.id_recuento, {});
  const res2 = ctx.recSvc.aplicarRecuento(ab2.id_recuento, prev2.huella_previa, '', 'Ana');
  assert.strictEqual(res2.success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-20'], 52);
  verificarInvariantes(ctx.repo, 'T2b');
});

// ---------------------------------------------------------------------------
// 3. Vacío no es cero; No queda sí. General con una variedad sin contar no se aplica
// ---------------------------------------------------------------------------
runTest('3. Vacío no es cero; No queda sí; general con variedad sin contar no se aplica', () => {
  const ctx = crearEnvBase();
  ctx.entrada('TOMATE ROSA G', 'MADERA', 50, 'Finca Norte', '2026-12-20');
  ctx.entrada('CHERRY RAMA', 'EPS', 30, 'Finca Este', '2026-12-21');

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: '' } // vacío!
  ], 'Ana');
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  assert.strictEqual(prev.puede_aplicar, false);
  assert.ok(prev.variedades_sin_contar.includes('ROSA'));
  assert.ok(prev.variedades_sin_contar.includes('CHERRY'));

  const intento = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, prev.corte, 'Admin');
  assert.strictEqual(intento.success, false);
  assert.strictEqual(intento.errorCode, 'VARIEDADES_SIN_CONTAR');
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-20'], 50, 'Vacío no cambia el stock a 0');

  // «No queda» (0) sí deja en 0
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 0 }
  ], 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'CHERRY', [
    { variedad: 'CHERRY', articulo: 'CHERRY RAMA', envase: 'EPS', agricultor: 'Finca Este', fecha_entrada: '2026-12-21', cajas_contadas: 30 }
  ], 'Ana');
  const prev2 = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  assert.strictEqual(prev2.puede_aplicar, true);
  assert.strictEqual(ctx.recSvc.aplicarRecuento(ab.id_recuento, prev2.huella_previa, prev2.corte, 'Admin').success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-20'], undefined);
  verificarInvariantes(ctx.repo, 'T3');
});

// ---------------------------------------------------------------------------
// 4. Solo el total (de menos y de más), No llego y Se están acabando (3 respuestas)
// ---------------------------------------------------------------------------
runTest('4. Solo total (FIFO y SIN SABER), No llego no bloquea y Se están acabando solo mira su partida', () => {
  const ctx = crearEnvBase();
  const e1 = ctx.entrada('TOMATE ROSA G', 'MADERA', 8, 'Finca Norte', '2026-12-18');
  const e2 = ctx.entrada('TOMATE ROSA G', 'MADERA', 40, 'Finca Sur', '2026-12-22');

  // B.10: Se están acabando solo incluye la de 8 cajas
  const acab = ctx.recSvc.obtenerEstadoRecuento().se_estan_acabando;
  assert.strictEqual(acab.length, 1);
  assert.strictEqual(acab[0].cajas, 8);

  // Respuesta 1: IGUAL (8) -> solo cubre e1, NO e2!
  const rAc1 = ctx.recSvc.aplicarSeEstanAcabando(acab[0], { tipo: 'IGUAL' }, 'Ana');
  assert.strictEqual(rAc1.success, true);
  const chkE1 = ctx.recSvc.comprobarCubiertoPorRecuento({ codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', fecha_negocio: '2026-12-18', proveedor: 'Finca Norte', fecha_capa: '2026-12-18' });
  const chkE2 = ctx.recSvc.comprobarCubiertoPorRecuento({ codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', fecha_negocio: '2026-12-22', proveedor: 'Finca Sur', fecha_capa: '2026-12-22' });
  assert.strictEqual(chkE1.cubierto, true, 'Se están acabando debe cubrir su propia partida');
  assert.strictEqual(chkE2.cubierto, false, 'Se están acabando NO debe cubrir otra partida del mismo artículo');

  // Respuesta 2: CANTIDAD (5)
  const rAc2 = ctx.recSvc.aplicarSeEstanAcabando(acab[0], { tipo: 'CANTIDAD', cajas: 5 }, 'Ana');
  assert.strictEqual(rAc2.success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-18'], 5);

  // Respuesta 3: NO_QUEDA (0)
  const rAc3 = ctx.recSvc.aplicarSeEstanAcabando(acab[0], { tipo: 'NO_QUEDA' }, 'Ana');
  assert.strictEqual(rAc3.success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-18'], undefined);

  // B.9: No llego en VARIEDAD -> no cambia e2 ni la cubre
  const abV = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(abV.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Sur', fecha_entrada: '2026-12-22', cajas_contadas: 'NO_LLEGO' }
  ], 'Ana');
  const prevV = ctx.recSvc.previsualizarRecuento(abV.id_recuento, {});
  assert.strictEqual(ctx.recSvc.aplicarRecuento(abV.id_recuento, prevV.huella_previa, '', 'Ana').success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Sur|2026-12-22'], 40);
  const chkE2TrasNoLlego = ctx.recSvc.comprobarCubiertoPorRecuento({ codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', fecha_negocio: '2026-12-22', proveedor: 'Finca Sur', fecha_capa: '2026-12-22' });
  assert.strictEqual(chkE2TrasNoLlego.cubierto, false, 'NO_LLEGO no debe bloquear cambios anteriores');

  // Solo el total: de más (+10 -> entra con SIN SABER)
  const abST = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-26' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(abST.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', solo_total: 'SI', cajas_contadas: 50 }
  ], 'Ana');
  const prevST = ctx.recSvc.previsualizarRecuento(abST.id_recuento, {});
  assert.strictEqual(ctx.recSvc.aplicarRecuento(abST.id_recuento, prevST.huella_previa, '', 'Ana').success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|SIN SABER|2026-12-26'], 10);

  // Solo el total: de menos (-15 -> quita primero de Finca Sur 2026-12-22)
  const abST2 = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-26' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(abST2.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', solo_total: 'SI', cajas_contadas: 35 }
  ], 'Ana');
  const prevST2 = ctx.recSvc.previsualizarRecuento(abST2.id_recuento, {});
  assert.strictEqual(ctx.recSvc.aplicarRecuento(abST2.id_recuento, prevST2.huella_previa, '', 'Ana').success, true);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Sur|2026-12-22'], 25);
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|SIN SABER|2026-12-26'], 10);
  verificarInvariantes(ctx.repo, 'T4');
});

// ---------------------------------------------------------------------------
// 5. Corte: FIN_DIA, ANTES_EMPEZAR, no va atrás, docs posteriores e importación posterior
// ---------------------------------------------------------------------------
runTest('5. Corte: FIN_DIA, ANTES_EMPEZAR, salida posterior detectada y corte no va hacia atrás', () => {
  assert.strictEqual(calcularCorteRecuento_('FIN_DIA', '2026-12-25'), '2026-12-25');
  assert.strictEqual(calcularCorteRecuento_('ANTES_EMPEZAR', '2026-12-25'), '2026-12-24');

  const ctx = crearEnvBase();
  ctx.entrada('TOMATE ROSA G', 'MADERA', 100, 'Finca Norte', '2026-12-20', 'D1');
  ctx.salida('TOMATE ROSA G', 'MADERA', 20, 'Cliente Future', '2026-12-28', 'S-FUT');

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 80 }
  ], 'Ana');

  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  assert.strictEqual(prev.documentos_posteriores.salidas.length, 1);
  assert.strictEqual(prev.documentos_posteriores.salidas[0].fecha_documento, '2026-12-28');

  const apl = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', 'Admin');
  assert.strictEqual(apl.success, true);
  assert.strictEqual(ctx.props.getProperty('FECHA_CORTE_IMPORTACION'), '2026-12-25');

  // El corte nunca va hacia atrás
  const ab2 = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-24' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab2.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 80 }
  ], 'Ana');
  const prevAtras = ctx.recSvc.previsualizarRecuento(ab2.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-24' });
  assert.strictEqual(prevAtras.corte_valido, false);
  const resAtras = ctx.recSvc.aplicarRecuento(ab2.id_recuento, prevAtras.huella_previa, '2026-12-24', 'Admin');
  assert.strictEqual(resAtras.errorCode, 'CORTE_HACIA_ATRAS');
});

// ---------------------------------------------------------------------------
// 6. Deuda vieja se cierra sin mover stock; deuda posterior sigue abierta
// ---------------------------------------------------------------------------
runTest('6. Deuda vieja se cierra sin mover stock; deuda posterior al corte sigue abierta', () => {
  const ctx = crearEnvBase();
  ctx.entrada('TOMATE ROSA G', 'MADERA', 50, 'Finca Norte', '2026-12-20');
  ctx.repo.saveConfeccionesPendientes([
    { id: 'CF-VIEJA', fecha: '2026-12-22', estado: 'PENDIENTE', destino_articulo: 'TOMATE ROSA G', destino_envase: 'MADERA', cajas: 10 },
    { id: 'CF-NUEVA', fecha: '2026-12-27', estado: 'PENDIENTE', destino_articulo: 'TOMATE ROSA G', destino_envase: 'MADERA', cajas: 5 }
  ]);

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 50 }
  ], 'Ana');
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  assert.strictEqual(prev.a_cerrar.deudas, 1);
  assert.strictEqual(ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', 'Admin').success, true);

  const confs = ctx.repo.getConfeccionesPendientes();
  assert.strictEqual(confs.find(c => c.id === 'CF-VIEJA').estado, 'DESCARTADA');
  assert.ok(String(confs.find(c => c.id === 'CF-VIEJA').nota).includes('Cubierto por el recuento del 25/12'));
  assert.strictEqual(confs.find(c => c.id === 'CF-NUEVA').estado, 'PENDIENTE');

  // Entrada nueva suma entera (no se salda CF-VIEJA)
  ctx.entrada('TOMATE ROSA G', 'MADERA', 20, 'Finca Sur', '2026-12-26');
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Sur|2026-12-26'], 20);
  verificarInvariantes(ctx.repo, 'T6');
});

// ---------------------------------------------------------------------------
// 7. Cubierto por recuento: las 11 APIs de F.2 (incluye artículo contado sin diferencia)
// ---------------------------------------------------------------------------
runTest('7. Las 11 APIs de F.2 devuelven CUBIERTO_POR_RECUENTO tras contar (incluso sin diferencia)', () => {
  const ctx = crearEnvBase();
  const e = ctx.entrada('TOMATE ROSA G', 'MADERA', 60, 'Finca Norte', '2026-12-20', 'DOC-E1');
  const s = ctx.salida('TOMATE ROSA G', 'MADERA', 10, 'Cliente A', '2026-12-21', 'DOC-S1');
  const movsInit = ctx.repo.getMovimientos();
  const idMovE = movsInit.find(m => m.id_documento_ref === 'DOC-E1' || m.tipo_movimiento === 'ENTRADA').id_movimiento;
  const idMovS = movsInit.find(m => m.id_documento_ref === 'DOC-S1' || m.tipo_movimiento === 'SALIDA').id_movimiento;
  const aj = ctx.movSvc.registrarAjuste({ codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', signo: 1, cajas: 5, motivo: 'OTRO', fecha_negocio: '2026-12-22', entidad_nombre: 'Finca Norte' }, 'Ana');
  const movsPostAj = ctx.repo.getMovimientos();
  const idMovAj = (aj && aj.movimiento && aj.movimiento.id_movimiento) || (aj && (aj.id_movimiento || aj.idMovimiento)) || movsPostAj[movsPostAj.length - 1].id_movimiento;

  // Reproceso previo
  ctx.repo.appendReproceso({ id_reproceso: 'REP-1', fecha: '2026-12-22', fecha_hora: '2026-12-22T10:00:00Z', usuario: 'Ana', total_retirado: 5, total_destinos: 5, destrio_cajas: 0, destrio_kg: 0, cambio_envase: 'NO', estado: 'CONFIRMADO', observaciones: '' });
  ctx.repo.appendReprocesoLineas([{ id_reproceso: 'REP-1', tipo: 'ORIGEN', id_capa: '', codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', cajas: 5, proveedor: 'Finca Norte', fecha_capa: '2026-12-20', destrio_prorrateado: 0, id_movimiento: '' }]);

  // Pendiente, confección y cuadre_linea previos
  ctx.repo.savePendientes([{ id_pendiente: 'PND-1', id_importacion: 'IMP-1', tipo_doc: 'ENTRADA', serie: 'REC', numero: '1', linea: 1, fecha_negocio: '2026-12-21', entidad: 'Finca Norte', articulo: 'TOMATE ROSA G', envase: 'MADERA', cajas: 5, kg: 0, motivo: 'STOCK_INSUFICIENTE', estado: 'PENDIENTE', fecha_alta: '2026-12-21T10:00:00Z', fecha_resolucion: '' }]);
  ctx.repo.saveConfeccionesPendientes([{ id: 'CNF-1', fecha: '2026-12-21', estado: 'PENDIENTE', destino_articulo: 'TOMATE ROSA G', destino_envase: 'MADERA', cajas: 5 }]);
  ctx.repo.appendCuadreLineas([{ id_linea_cuadre: 'CL-1', id_cuadre: 'C-1', fecha: '2026-12-21', familia: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', deberia: 50, hay: 50, diferencia: 0, id_ajuste_cuadre: '', estado_revision: 'CONFIRMADO', id_confirmacion: 'DESC-1', tipo_resolucion: 'AJUSTE', ids_movimientos: '', id_reproceso: '', fecha_hora: '2026-12-21T10:00:00Z', usuario: 'Ana', causa: '', nota_causa: '' }]);

  // Antes de contar: estaCubiertoPorRecuento_ es false
  assert.strictEqual(ctx.recSvc.comprobarCubiertoPorRecuento({ codigo_articulo: 'TOMATE ROSA G', codigo_envase: 'MADERA', fecha_negocio: '2026-12-20' }).cubierto, false);

  // Contar VARIEDAD ROSA sin diferencia (exactamente 55 cajas = 50 + 5)
  const ab = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-25' }, 'Ana');
  const hoja = ctx.recSvc.obtenerHojaRecuento(ab.id_recuento, 'ROSA');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 50 },
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-22', cajas_contadas: 5 }
  ], 'Ana');
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, {});
  assert.strictEqual(prev.cajas_faltan, 0);
  assert.strictEqual(prev.cajas_sobran, 0);
  assert.strictEqual(ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '', 'Ana').success, true);
  assert.ok(hoja.lineas.length > 0);

  // Después (incluso ADMIN y sin diferencia): las 11 APIs devuelven CUBIERTO_POR_RECUENTO
  conContextoDePrueba_('Admin', 'ADMIN', () => {
    const llamadas = [
      ['apiAnularEntrada', () => apiAnularEntrada({ idMovimiento: idMovE }, 'Admin', ctx.apiOpts)],
      ['apiAnularSalida', () => apiAnularSalida({ idMovimiento: idMovS }, 'Admin', ctx.apiOpts)],
      ['apiCorregirEntrada', () => apiCorregirEntrada({ idMovimiento: idMovE, cajas: 50 }, 'Admin', ctx.apiOpts)],
      ['apiCorregirSalida', () => apiCorregirSalida({ idMovimiento: idMovS, cajas: 8 }, 'Admin', ctx.apiOpts)],
      ['apiAnularAjuste', () => apiAnularAjuste(idMovAj, 'test', ctx.apiOpts)],
      ['apiAnularReproceso', () => apiAnularReproceso('REP-1', ctx.apiOpts)],
      ['apiAplicarVersion', () => apiAplicarVersion('PND-1', 'test', ctx.apiOpts)],
      ['apiAnularEntradaDesaparecida', () => apiAnularEntradaDesaparecida('PND-1', 'test', ctx.apiOpts)],
      ['apiReintentarPendientes', () => apiReintentarPendientes(ctx.apiOpts)],
      ['apiResolverConfeccion', () => apiResolverConfeccion('CNF-1', [], ctx.apiOpts)],
      ['apiDeshacerDescuadre', () => apiDeshacerDescuadre('DESC-1', ctx.apiOpts)]
    ];
    for (const [nombre, fn] of llamadas) {
      const r = fn();
      assert.strictEqual(r && r.errorCode, 'CUBIERTO_POR_RECUENTO', `${nombre} debe devolver CUBIERTO_POR_RECUENTO (devolvió ${JSON.stringify(r)})`);
      assert.ok(String(r.error || '').includes('se contó el 25/12'), `${nombre} debe mostrar el mensaje exacto`);
    }
  });
});

// ---------------------------------------------------------------------------
// 8. Una variedad no cambia las demás, ni el corte, ni sus deudas
// ---------------------------------------------------------------------------
runTest('8. Una variedad no cambia las demás variedades, ni el corte, ni deudas ajenas', () => {
  const ctx = crearEnvBase();
  ctx.props.setProperty('FECHA_CORTE_IMPORTACION', '2026-12-10');
  ctx.entrada('TOMATE ROSA G', 'MADERA', 50, 'Finca Norte', '2026-12-20');
  ctx.entrada('CHERRY RAMA', 'EPS', 40, 'Finca Este', '2026-12-21');
  ctx.repo.saveConfeccionesPendientes([
    { id: 'CF-CHERRY', fecha: '2026-12-22', estado: 'PENDIENTE', destino_articulo: 'CHERRY RAMA', destino_envase: 'EPS', cajas: 5 }
  ]);

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 45 }
  ], 'Ana');
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, {});
  assert.strictEqual(ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '', 'Ana').success, true);

  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-20'], 45);
  assert.strictEqual(ctx.snapshotActivas()['CHERRY RAMA|EPS|Finca Este|2026-12-21'], 40);
  assert.strictEqual(ctx.props.getProperty('FECHA_CORTE_IMPORTACION'), '2026-12-10', 'No cambia corte');
  assert.strictEqual(ctx.repo.getConfeccionesPendientes()[0].estado, 'PENDIENTE', 'No toca deudas ajenas');
  verificarInvariantes(ctx.repo, 'T8');
});

// ---------------------------------------------------------------------------
// 9. Corte a medias (recuperación sin duplicar), doble pulsación, copia falla y dos personas
// ---------------------------------------------------------------------------
runTest('9. Corte a medias (recuperación sin duplicar), doble pulsación, copia fallida y conflicto de dos personas', () => {
  const ctx = crearEnvBase();
  ctx.entrada('TOMATE ROSA G', 'MADERA', 50, 'Finca Norte', '2026-12-20');
  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');

  // Dos personas contando la misma variedad
  const hAna = ctx.recSvc.obtenerHojaRecuento(ab.id_recuento, 'ROSA');
  const hLuis = ctx.recSvc.obtenerHojaRecuento(ab.id_recuento, 'ROSA');
  const gAna = ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 40 }
  ], 'Ana', { versionVista: hAna.version_vista });
  assert.strictEqual(gAna.success, true);
  const gLuis = ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 42 }
  ], 'Luis', { versionVista: hLuis.version_vista });
  assert.strictEqual(gLuis.errorCode, 'CONFLICTO_VARIEDAD');
  assert.ok(String(gLuis.error).includes('Ana ya la contó a las'));

  // Copia de seguridad falla -> no aplica
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  ctx.setBackupFalla(true);
  assert.throws(() => ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', 'Admin'));
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-20'], 50);
  ctx.setBackupFalla(false);

  // Simular fallo después de guardar estado APLICANDO + movimientos:
  const recs = ctx.repo.getRecuentos();
  recs[0].estado = 'APLICANDO';
  recs[0].corte = '2026-12-25';
  ctx.repo.saveRecuentos(recs);
  // Con APLICANDO, importar está bloqueado
  conContextoDePrueba_('Admin', 'ADMIN', () => {
    const rImp = require('../src/Código').apiConfirmarImportacionCsv('x', 'h', ctx.apiOpts);
    assert.strictEqual(rImp.errorCode, 'RECUENTO_APLICANDO');
  });

  // Repetir aplicar termina el recuento y deja estado APLICADO
  const rec1 = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', 'Admin');
  assert.strictEqual(rec1.success, true);
  assert.strictEqual(rec1.estado, 'APLICADO');
  assert.strictEqual(ctx.snapshotActivas()['TOMATE ROSA G|MADERA|Finca Norte|2026-12-20'], 40);
  const nMovs = ctx.repo.getMovimientos().length;

  // Doble pulsación -> idempotente, no duplica movimientos
  const rec2 = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', 'Admin');
  assert.strictEqual(rec2.success, true);
  assert.strictEqual(rec2.idempotente, true);
  assert.strictEqual(ctx.repo.getMovimientos().length, nMovs);
  verificarInvariantes(ctx.repo, 'T9');
});

// ---------------------------------------------------------------------------
// 10. Deshacer: stock, partidas, deudas y corte idénticos a antes; bloquea con movimientos posteriores
// ---------------------------------------------------------------------------
runTest('10. Deshacer restaura stock, partidas, deudas y corte; bloquea si hubo movimientos después', () => {
  const ctx = crearEnvBase();
  ctx.props.setProperty('FECHA_CORTE_IMPORTACION', '2026-12-10');
  ctx.entrada('TOMATE ROSA G', 'MADERA', 50, 'Finca Norte', '2026-12-20');
  ctx.repo.saveConfeccionesPendientes([
    { id: 'CF-1', fecha: '2026-12-21', estado: 'PENDIENTE', destino_articulo: 'TOMATE ROSA G', destino_envase: 'MADERA', cajas: 5 }
  ]);
  const snapAntes = ctx.snapshotActivas();

  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 35 },
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Sur', fecha_entrada: '2026-12-23', cajas_contadas: 12 }
  ], 'Ana');
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });
  assert.strictEqual(ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', 'Admin').success, true);

  const undo = ctx.recSvc.deshacerRecuento(ab.id_recuento, 'Error al contar', 'Admin');
  assert.strictEqual(undo.success, true);
  assert.deepStrictEqual(ctx.snapshotActivas(), snapAntes);
  assert.strictEqual(ctx.props.getProperty('FECHA_CORTE_IMPORTACION'), '2026-12-10');
  assert.strictEqual(ctx.repo.getConfeccionesPendientes()[0].estado, 'PENDIENTE');
  verificarInvariantes(ctx.repo, 'T10a');

  // Si hay movimientos después, no deja deshacer
  const ab2 = ctx.recSvc.abrirRecuento({ tipo: 'VARIEDAD', variedad: 'ROSA', fecha: '2026-12-26' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab2.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 48 }
  ], 'Ana');
  const prev2 = ctx.recSvc.previsualizarRecuento(ab2.id_recuento, {});
  assert.strictEqual(ctx.recSvc.aplicarRecuento(ab2.id_recuento, prev2.huella_previa, '', 'Ana').success, true);
  ctx.entrada('TOMATE ROSA G', 'MADERA', 10, 'Finca Este', '2026-12-26');
  const undoBlq = ctx.recSvc.deshacerRecuento(ab2.id_recuento, 'Intentar', 'Admin');
  assert.strictEqual(undoBlq.success, false);
  assert.strictEqual(undoBlq.errorCode, 'MOVIMIENTOS_POSTERIORES');
  verificarInvariantes(ctx.repo, 'T10b');
});

// ---------------------------------------------------------------------------
// 11. Fechas con doble de hoja que convierte como Sheets (si no hay '@' antes de setValues)
// ---------------------------------------------------------------------------
runTest('11. Fechas guardadas como texto "@" antes de setValues (doble de hoja que convierte como Sheets)', () => {
  const ctx = crearEnvBase();
  // Envolver sheet.getRange para simular Google Sheets: sin setNumberFormat('@'), 'YYYY-MM-DD' se convierte en Date
  const origGetSheetByName = ctx.repo.getSpreadsheet().getSheetByName.bind(ctx.repo.getSpreadsheet());
  const formatosPorHoja = new Map();
  ctx.repo.getSpreadsheet().getSheetByName = (nombre) => {
    const sh = origGetSheetByName(nombre);
    if (!sh || sh._envueltaT095) return sh;
    const origGetRange = sh.getRange.bind(sh);
    const fmtCols = new Set();
    formatosPorHoja.set(nombre, fmtCols);
    sh.getRange = (row, col, numRows, numCols) => {
      const rng = origGetRange(row, col, numRows, numCols);
      const origSetFmt = rng.setNumberFormat ? rng.setNumberFormat.bind(rng) : null;
      rng.setNumberFormat = (f) => {
        if (f === '@') {
          for (let c = col; c < col + (numCols || 1); c++) fmtCols.add(c);
        }
        return origSetFmt ? origSetFmt(f) : rng;
      };
      const origSetValues = rng.setValues.bind(rng);
      rng.setValues = (vals) => {
        const conv = vals.map(r => r.map((v, j) => {
          const cIdx = col + j;
          if (!fmtCols.has(cIdx) && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) {
            return new Date(`${v}T00:00:00Z`);
          }
          return v;
        }));
        return origSetValues(conv);
      };
      return rng;
    };
    sh._envueltaT095 = true;
    return sh;
  };

  ctx.repo.saveRecuentos([{
    id_recuento: 'REC-F1', tipo: 'GENERAL', estado: 'APLICADO', fecha: '2026-12-25', corte: '2026-12-25', corte_anterior: '2026-12-10',
    creado_por: 'Ana', aplicado_por: 'Admin', fecha_hora: '2026-12-25T16:00:00Z', cajas_app: 10, cajas_contadas: 10, cajas_faltan: 0, cajas_sobran: 0, cerrados: '{}'
  }]);
  ctx.repo.saveRecuentoLineas([{
    id_linea: 'RL-1', id_recuento: 'REC-F1', variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: '012', fecha_entrada: '2026-12-20',
    cajas_app: 10, cajas_contadas: '0', solo_total: 'NO', contado_por: 'Ana', fecha_hora: '2026-12-25T16:00:00Z'
  }]);

  const rs = ctx.repo.getRecuentos();
  const ls = ctx.repo.getRecuentoLineas();
  assert.strictEqual(rs[0].fecha, '2026-12-25');
  assert.strictEqual(typeof rs[0].fecha, 'string');
  assert.strictEqual(rs[0].corte, '2026-12-25');
  assert.strictEqual(rs[0].corte_anterior, '2026-12-10');
  assert.strictEqual(ls[0].fecha_entrada, '2026-12-20');
  assert.strictEqual(ls[0].agricultor, '012');
  assert.strictEqual(String(ls[0].cajas_contadas), '0');
});

// ---------------------------------------------------------------------------
// 12. Permisos: sin sesión, CONSULTA, ENCARGADO aplicando general y deshaciendo
// ---------------------------------------------------------------------------
runTest('12. Permisos: sin sesión rechaza; ENCARGADO no aplica GENERAL ni deshace recuentos', () => {
  const ctx = crearEnvBase();
  // Sin sesión
  assert.throws(() => apiObtenerEstadoRecuento(ctx.apiOpts), /Acceso no autorizado/);
  assert.throws(() => apiAbrirRecuento({ tipo: 'GENERAL' }, ctx.apiOpts), /Acceso no autorizado/);
  assert.throws(() => apiAplicarRecuento('X', 'H', '2026-12-25', ctx.apiOpts), /Acceso no autorizado/);
  assert.throws(() => apiDeshacerRecuento('X', 'm', ctx.apiOpts), /Acceso no autorizado/);

  ctx.entrada('TOMATE ROSA G', 'MADERA', 20, 'Finca Norte', '2026-12-20');
  const ab = ctx.recSvc.abrirRecuento({ tipo: 'GENERAL', fecha: '2026-12-25' }, 'Ana');
  ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, 'ROSA', [
    { variedad: 'ROSA', articulo: 'TOMATE ROSA G', envase: 'MADERA', agricultor: 'Finca Norte', fecha_entrada: '2026-12-20', cajas_contadas: 20 }
  ], 'Ana');
  const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, { modoCorte: 'FIN_DIA', fechaCorteRef: '2026-12-25' });

  // ENCARGADO no puede aplicar GENERAL ni deshacer
  conContextoDePrueba_('Ana', 'ENCARGADO', () => {
    const rApl = apiAplicarRecuento(ab.id_recuento, prev.huella_previa, '2026-12-25', ctx.apiOpts);
    assert.strictEqual(rApl.success, false);
    assert.strictEqual(rApl.errorCode, 'PERMISO_DENEGADO');
    const rUnd = apiDeshacerRecuento(ab.id_recuento, 'm', ctx.apiOpts);
    assert.strictEqual(rUnd.success, false);
    assert.strictEqual(rUnd.errorCode, 'PERMISO_DENEGADO');
  });

  // H.6: RECUENTOS y RECUENTO_LINEAS NO se exportan con la configuración
  assert.strictEqual(cfgMod.HOJAS_CONFIGURACION_.includes('RECUENTOS'), false);
  assert.strictEqual(cfgMod.HOJAS_CONFIGURACION_.includes('RECUENTO_LINEAS'), false);

  // H.5: punto_partida corta la racha sin penalizar la semana faltante
  const racha = calcularRachaFiabilidadPuro_(
    [
      { fecha: '2026-12-27', cumple: true },
      { fecha: '2026-12-26', cumple: true },
      { fecha: '2026-12-25', cumple: false }
    ],
    [{ dia_carga: '2026-12-20' }],
    { noches: 7 },
    [{ tipo: 'GENERAL', estado: 'APLICADO', fecha: '2026-12-25', cerrados: JSON.stringify({ punto_partida: true }) }]
  );
  assert.strictEqual(racha.noches_seguidas, 2);
});

// ---------------------------------------------------------------------------
// 13. Al azar: 300 secuencias con invariantes y rebuildStock()
// ---------------------------------------------------------------------------
runTest('13. Al azar: 300 pasos de entradas, ventas, recuentos y deshacer cumplen invariantes y rebuildStock()', () => {
  const ctx = crearEnvBase({ ahora: '2026-12-30T16:00:00Z' });
  let seed = 9512345;
  const rnd = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
  const arts = [
    { a: 'TOMATE ROSA G', e: 'MADERA', v: 'ROSA' },
    { a: 'TOMATE ROSA M', e: 'CARTON', v: 'ROSA' },
    { a: 'CHERRY RAMA', e: 'EPS', v: 'CHERRY' }
  ];
  const agrs = ['Finca Norte', 'Finca Sur', 'Finca Este'];
  let dia = 1;
  let ultAplicado = null;

  for (let i = 0; i < 300; i++) {
    if (i % 10 === 0 && dia < 28) dia++;
    const fecha = `2026-12-${String(dia).padStart(2, '0')}`;
    const op = rnd();

    if (op < 0.35) {
      const it = pick(arts);
      ctx.entrada(it.a, it.e, 10 + Math.floor(rnd() * 40), pick(agrs), fecha);
      ultAplicado = null;
    } else if (op < 0.60) {
      const it = pick(arts);
      const disp = ctx.repo.getCapasFifo()
        .filter(c => String(c.estado_capa).toUpperCase() === 'ACTIVA' && c.codigo_articulo === it.a && c.codigo_envase === it.e)
        .reduce((s, c) => s + Number(c.cajas_restantes || 0), 0);
      if (disp > 0) {
        ctx.salida(it.a, it.e, Math.max(1, Math.min(disp, 1 + Math.floor(rnd() * 15))), 'Cli', fecha);
        ultAplicado = null;
      }
    } else if (op < 0.85) {
      const tipo = rnd() < 0.5 ? 'VARIEDAD' : 'GENERAL';
      const vElegida = pick(['ROSA', 'CHERRY']);
      const ab = ctx.recSvc.abrirRecuento({ tipo, variedad: tipo === 'VARIEDAD' ? vElegida : '', fecha }, 'Ana');
      const varsAContar = tipo === 'GENERAL' ? ['ROSA', 'CHERRY'] : [vElegida];
      for (const vn of varsAContar) {
        const hoja = ctx.recSvc.obtenerHojaRecuento(ab.id_recuento, vn);
        const lns = hoja.lineas.map(l => ({
          variedad: vn,
          articulo: l.articulo,
          envase: l.envase,
          agricultor: l.agricultor,
          fecha_entrada: l.fecha_entrada,
          cajas_contadas: Math.max(0, Math.floor(rnd() * 35))
        }));
        if (lns.length > 0) {
          ctx.recSvc.guardarVariedadRecuento(ab.id_recuento, vn, lns, 'Ana');
        }
      }
      const prev = ctx.recSvc.previsualizarRecuento(ab.id_recuento, tipo === 'GENERAL' ? { modoCorte: 'FIN_DIA', fechaCorteRef: fecha } : {});
      if (prev.puede_aplicar) {
        const r = ctx.recSvc.aplicarRecuento(ab.id_recuento, prev.huella_previa, prev.corte, 'Admin');
        if (r.success) ultAplicado = ab.id_recuento;
      }
    } else if (ultAplicado) {
      ctx.recSvc.deshacerRecuento(ultAplicado, 'Deshacer azar', 'Admin');
      ultAplicado = null;
    }

    if (i % 15 === 0 || i === 299) {
      verificarInvariantes(ctx.repo, `AZAR-${i}`);
    }
  }

  // rebuildStock() debe dar exactamente el mismo stock y capas activas
  const snapAntes = ctx.snapshotActivas();
  const rb = ctx.movSvc.rebuildStock();
  assert.strictEqual(rb.success !== false, true);
  assert.deepStrictEqual(ctx.snapshotActivas(), snapAntes);
  verificarInvariantes(ctx.repo, 'AZAR-REBUILD');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-095: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');
if (failed > 0) process.exitCode = 1;
