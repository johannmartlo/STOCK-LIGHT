/**
 * STOCK-LIGHT — Suite de pruebas T-084:
 * Aplicar la versión de un albarán sin duplicar la confección.
 *
 * Cubre los 7 puntos de aceptación, los 4 invariantes obligatorios
 * y la seguridad (sin nuevas api*). Datos 100% ficticios (D-015).
 *
 * Ejecutable: node test/t084_version_sin_duplicar.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { crearEntorno: crearEntornoBase } = require('./helpers/mockSheets');
const { normalizarNombre } = require('../src/Normalizacion');
const { CatalogoService } = require('../src/CatalogoService');
const { RecetasService } = require('../src/Recetas');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { CorreccionService } = require('../src/CorreccionService');

const HEADER_COMPRAS = fs.readFileSync(path.join(__dirname, 'fixtures/csv/compras_t007.csv'), 'utf8').split(/\r?\n/)[0];
const HEADER_VENTAS = fs.readFileSync(path.join(__dirname, 'fixtures/csv/ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];
const HEADER_RECEPCIONES = 'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad';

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
    if (err.stack) console.error(err.stack.split('\n').slice(1, 5).join('\n'));
    failed++;
  }
}

function cajasTexto(valor) {
  const texto = String(valor).replace('.', ',');
  return texto.includes(',') ? texto : `${texto},000`;
}

function filaCompra({
  fecha = '10/12/2026',
  emisor = 'FINCA FICTICIA A',
  numero = '100',
  serie = 'ACT27',
  linea = 1,
  articulo = 'TOMATE RAMA GRANEL',
  envase = 'CAJA',
  cajas = 100,
  kg = 500
} = {}) {
  return [
    fecha, emisor, String(numero), serie, String(linea), '', '',
    articulo, 'Descripcion ficticia', String(cajas), cajasTexto(cajas), String(cajas), '', '',
    1, 1, 1, '0', String(kg).replace('.', ','), 0, '', '', 'ENV-F', envase, cajasTexto(cajas)
  ].join(';');
}

function filaRecepcion({
  fecha = '10/12/2026',
  serie = 'RNT27',
  numero = '36',
  linea = 1,
  articulo = 'TOMATE MORESCO GG',
  envase = 'CAJA',
  cajas = 140,
  proveedor = 'FINCA FICTICIA MOR',
  partida = ''
} = {}) {
  return [
    'ALMACEN FICTICIO',
    fecha,
    `${serie}/${numero} (${linea})`,
    articulo,
    envase,
    cajasTexto(cajas),
    proveedor,
    partida || `LOT-${numero}-${linea}`,
    '0'
  ].join(';');
}

function filaVenta({
  fecha = '15/12/2026',
  numero = '1162',
  serie = 'AVT27',
  linea = 1,
  articulo = 'TOMATE RAMA 500',
  envase = 'EPS 106',
  cajas = 10,
  kg = 50,
  cliente = 'CLIENTE FICTICIO'
} = {}) {
  return [
    fecha, `REF-${serie}-${numero}`, String(numero), `${serie}/${numero} (${linea})`,
    cliente, articulo, cajasTexto(cajas), String(cajas), '0', String(kg).replace('.', ','), envase, '0', ''
  ].join(';');
}

function csv(header, filas) {
  return [header].concat(filas).join('\n') + '\n';
}

function crearEntorno(opciones = {}) {
  const base = crearEntornoBase();
  const repo = base.repo;
  repo.provisionDatabase();

  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R-SEG-CHERRY-NO', atributo: 'SEGUIMIENTO', valor: 'NO', prioridad: 1, articulo_contiene: 'CHERRY', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true },
    { id: 'R-SEG-TOMATE', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'TOMATE', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true },
    { id: 'R-SEG-PEPINO', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'PEPINO', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true },
    { id: 'R-FAM-MORESCO', atributo: 'FAMILIA', valor: 'MORESCO', prioridad: 1, articulo_contiene: 'MORESCO', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true },
    { id: 'R-FAM-RAMA', atributo: 'FAMILIA', valor: 'RAMA', prioridad: 2, articulo_contiene: 'RAMA', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true },
    { id: 'R-FAM-PEPINO', atributo: 'FAMILIA', valor: 'PEPINO', prioridad: 3, articulo_contiene: 'PEPINO', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true }
  ]);
  repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'MORESCO', subgrupo: '', filtro: 'FAMILIA=MORESCO', activo: true },
    { agrupacion: 'COMERCIAL', orden: 2, grupo: 'RAMA', subgrupo: '', filtro: 'FAMILIA=RAMA', activo: true },
    { agrupacion: 'COMERCIAL', orden: 3, grupo: 'PEPINO', subgrupo: '', filtro: 'FAMILIA=PEPINO', activo: true }
  ]);

  const catalogo = new CatalogoService({ repository: repo });
  const clock = () => new Date('2026-12-15T10:00:00Z');
  const recetas = new RecetasService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    lockService: base.lockService,
    clock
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
    fuenteEntradas: opciones.fuenteEntradas || 'COMPRAS',
    clientesExcluidos: [],
    clientesFechaEntrega: []
  });
  const correccion = new CorreccionService({
    repository: repo,
    movementService: base.movService,
    catalogoService: catalogo,
    pendientesService: pend,
    recetasService: recetas,
    lockService: base.lockService
  });

  return { ss: base.ss, repo, movService: base.movService, catalogo, recetas, pend, imp, correccion };
}

function importar(imp, texto, usuario = 'encargado@ficticio.test') {
  const prev = imp.previsualizar(texto);
  return imp.confirmar(texto, prev.hash, usuario);
}

function pendienteModificado(repo, numero) {
  return repo.getPendientes().find(p =>
    String(p.motivo || '').toUpperCase() === 'MODIFICADO_EN_ERP'
    && String(p.estado || '').toUpperCase() === 'PENDIENTE'
    && (numero === undefined || String(p.numero || '') === String(numero))
  );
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
  const res = {};
  for (const s of repo.getStockActual()) {
    const val = Number(s.cajas_actuales || 0);
    if (val === 0) continue;
    res[`${normalizarNombre(s.codigo_articulo)}|${normalizarNombre(s.codigo_envase)}`] = val;
  }
  return Object.keys(res).sort().reduce((acc, k) => { acc[k] = res[k]; return acc; }, {});
}

function instantanea(env) {
  return JSON.stringify([...env.ss.sheets.entries()].map(([nombre, hoja]) => [nombre, hoja.rows]));
}

function normalizarPartidas(partidas) {
  return (partidas || []).map(p => {
    const copia = { ...p };
    delete copia.id_capa;
    return copia;
  });
}

function extraerLineaMov(mov) {
  const obs = String((mov && mov.observaciones) || '');
  const mLinea = obs.match(/LINEA:([^;\s]+)/i);
  if (mLinea) return mLinea[1];
  const mL = obs.match(/\bL(\d+)\b/i);
  return mL ? mL[1] : '';
}

function comprobarInvariantes(env) {
  // 1. Consistencia del libro (vivo === reconstruido)
  const cons = env.movService.comprobarConsistencia();
  assert.strictEqual(cons.consistente, true, `Inconsistencia detectada: ${JSON.stringify(cons.diferencias)}`);
  assert.strictEqual(cons.totalDiferencias, 0);

  // 2. Suma de CONSUMOS_FIFO por capa === cajas_consumidas y no negativos
  const sumaConsumos = new Map();
  for (const c of env.repo.getConsumosFifo()) {
    sumaConsumos.set(c.id_capa, (sumaConsumos.get(c.id_capa) || 0) + Number(c.cajas || 0));
  }
  for (const capa of env.repo.getCapasFifo()) {
    assert.ok(Number(capa.cajas_restantes || 0) >= 0, `Capa negativa: ${capa.id_capa}`);
    assert.ok(Number(capa.cajas_consumidas || 0) >= 0, `Consumidas negativas: ${capa.id_capa}`);
    assert.strictEqual(
      Number(sumaConsumos.get(capa.id_capa) || 0),
      Number(capa.cajas_consumidas || 0),
      `CONSUMOS_FIFO no cuadra con cajas_consumidas en ${capa.id_capa}`
    );
  }

  // 3. Ninguna A_CONFECCION activa sin su CONFECCION activa del mismo documento y línea, y al revés
  const movs = env.repo.getMovimientos();
  const anulados = new Set(
    movs.filter(m => String(m.tipo_movimiento || '').toUpperCase() === 'ANULACION' && m.id_movimiento_ref)
      .map(m => String(m.id_movimiento_ref))
  );
  const aConfs = new Set();
  const confs = new Set();
  for (const m of movs) {
    if (!m || String(m.tipo_movimiento || '').toUpperCase() !== 'AJUSTE') continue;
    if (String(m.estado || '').toUpperCase() !== 'CONFIRMADO') continue;
    if (anulados.has(String(m.id_movimiento || ''))) continue;
    const docId = String(m.id_documento_ref || '').trim();
    if (!docId || docId.startsWith('DEUDA:')) continue;
    const mot = String(m.motivo_ajuste || '').trim().toUpperCase();
    const linea = extraerLineaMov(m);
    const clave = `${docId}|${linea}`;
    if (mot === 'A_CONFECCION') aConfs.add(clave);
    if (mot === 'CONFECCION' && !String(m.observaciones || '').includes('ORIGEN_NO_CONTROLADO')) {
      confs.add(clave);
    }
  }
  for (const clave of aConfs) {
    assert.ok(confs.has(clave), `A_CONFECCION activa sin CONFECCION activa para ${clave}`);
  }
  for (const clave of confs) {
    assert.ok(aConfs.has(clave), `CONFECCION activa sin A_CONFECCION activa para ${clave}`);
  }
}

console.log('================================================================');
console.log(' TEST SUITE T-084 — VERSIÓN ALBARÁN SIN DUPLICAR CONFECCIÓN');
console.log('================================================================\n');

// --------------------------------------------------------------------------
// 1. Caso 1162: tres líneas confeccionadas + versión nueva añade no seguida
// --------------------------------------------------------------------------
runTest('1. Caso 1162: añadir línea no seguida mantiene idéntico el stock de todos, la deuda y 0 pendientes', () => {
  const env = crearEntorno();

  env.recetas.guardar({
    destino_articulo: 'PEPINO EPS 154',
    destino_envase: 'EPS 154',
    modo: 'FIJO',
    origenes: [{ articulo: 'PEPINO', envase: 'CAJA CAMPO 2', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  });
  env.recetas.guardar({
    destino_articulo: 'TOMATE RAMA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  });
  env.recetas.guardar({
    destino_articulo: 'TOMATE MORESCO M',
    destino_envase: 'CAJA',
    modo: 'FIJO',
    reparto: 'DISPONIBILIDAD',
    origenes: [
      { articulo: 'TOMATE MORESCO GG', envase: 'CAJA', prioridad: 1 },
      { articulo: 'TOMATE MORESCO G', envase: 'CAJA', prioridad: 2 }
    ],
    rendimiento: 1,
    desde: '2026-12-01'
  });

  importar(env.imp, csv(HEADER_COMPRAS, [
    filaCompra({ numero: '10', linea: 1, articulo: 'PEPINO', envase: 'CAJA CAMPO 2', cajas: 50 }),
    filaCompra({ numero: '10', linea: 2, articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', cajas: 200 }),
    filaCompra({ numero: '10', linea: 3, articulo: 'TOMATE MORESCO GG', envase: 'CAJA', cajas: 17 })
  ]));

  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '1162', linea: 1, articulo: 'PEPINO EPS 154', envase: 'EPS 154', cajas: 20 }),
    filaVenta({ numero: '1162', linea: 2, articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 128 }),
    filaVenta({ numero: '1162', linea: 3, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 96 })
  ]));
  comprobarInvariantes(env);

  const stockAntes = mapaStock(env.repo);
  assert.strictEqual(stockAntes['PEPINO|CAJA CAMPO 2'], 30);
  assert.strictEqual(stockAntes['TOMATE RAMA GRANEL|CAJA'], 72);
  assert.strictEqual(stockDe(env.repo, 'TOMATE MORESCO GG', 'CAJA'), 0);

  const deudasAntes = env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA');
  assert.strictEqual(deudasAntes.length, 1);
  assert.strictEqual(Number(deudasAntes[0].cajas), 79);

  // Versión nueva añade dos líneas de cherry (no seguidas)
  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '1162', linea: 1, articulo: 'PEPINO EPS 154', envase: 'EPS 154', cajas: 20 }),
    filaVenta({ numero: '1162', linea: 2, articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 128 }),
    filaVenta({ numero: '1162', linea: 3, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 96 }),
    filaVenta({ numero: '1162', linea: 4, articulo: 'TOMATE CHERRY PERA', envase: 'TARRINA', cajas: 12 }),
    filaVenta({ numero: '1162', linea: 5, articulo: 'TOMATE CHERRY RAMA', envase: 'TARRINA', cajas: 8 })
  ]));
  const pend = pendienteModificado(env.repo, '1162');
  assert.ok(pend);

  const snapAntesPreview = instantanea(env);
  const preview = env.correccion.previsualizarVersion(pend.id_pendiente);
  assert.strictEqual(instantanea(env), snapAntesPreview, 'La vista previa no debe modificar ninguna hoja');
  assert.strictEqual(preview.posible, true);
  assert.strictEqual(preview.mensaje, 'La versión nueva no cambia el stock');
  assert.strictEqual(preview.ventas_a_pendientes.length, 0);
  assert.ok(preview.confeccion && preview.confeccion.totales.a_confeccion_anulado === 165);
  assert.ok(preview.confeccion && preview.confeccion.totales.a_confeccion_rehecho === 165);

  const res = env.correccion.aplicarVersion(pend.id_pendiente, 'Versión completa con líneas de cherry', 'encargado@ficticio.test');
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.mensaje, 'La versión nueva no cambia el stock');
  assert.deepStrictEqual(mapaStock(env.repo), stockAntes, 'El stock de todos los artículos debe ser idéntico al de antes');

  const deudasDespues = env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA');
  assert.strictEqual(deudasDespues.length, 1);
  assert.strictEqual(Number(deudasDespues[0].cajas), 79, 'Las cajas en deuda deben ser idénticas');
  const deudasAnuladas = env.repo.getConfeccionesPendientes().filter(d => d.estado === 'ANULADA');
  assert.strictEqual(deudasAnuladas.length, 1);
  assert.strictEqual(deudasAnuladas[0].nota, 'Versión nueva del albarán');
  assert.ok(deudasAnuladas[0].resuelta_por && deudasAnuladas[0].resuelta_en);

  const pendsStock = env.repo.getPendientes().filter(p => p.motivo === 'STOCK_INSUFICIENTE' && p.estado === 'PENDIENTE');
  assert.strictEqual(pendsStock.length, 0, 'No debe haber ninguna fila nueva en pendientes');

  // Vista previa = aplicación
  assert.deepStrictEqual(res.confeccion, preview.confeccion);
  assert.deepStrictEqual(res.efecto_variedades, preview.efecto_variedades);
  assert.deepStrictEqual(res.ventas_a_pendientes, preview.ventas_a_pendientes);
  assert.deepStrictEqual(normalizarPartidas(res.partidas_cambian), normalizarPartidas(preview.partidas_cambian));

  comprobarInvariantes(env);
});

// --------------------------------------------------------------------------
// 2. Versión que cambia cajas (Rama 96 -> 80)
// --------------------------------------------------------------------------
runTest('2. Versión que cambia cajas (Rama 96 → 80) ajusta el granel consumido en la diferencia exacta sin tocar el resto', () => {
  const env = crearEntorno();

  env.recetas.guardar({
    destino_articulo: 'TOMATE RAMA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  });
  env.recetas.guardar({
    destino_articulo: 'PEPINO EPS 154',
    destino_envase: 'EPS 154',
    modo: 'FIJO',
    origenes: [{ articulo: 'PEPINO', envase: 'CAJA CAMPO 2', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  });

  importar(env.imp, csv(HEADER_COMPRAS, [
    filaCompra({ numero: '20', linea: 1, articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', cajas: 150 }),
    filaCompra({ numero: '20', linea: 2, articulo: 'PEPINO', envase: 'CAJA CAMPO 2', cajas: 40 })
  ]));

  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '2001', linea: 1, articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 96 }),
    filaVenta({ numero: '2001', linea: 2, articulo: 'PEPINO EPS 154', envase: 'EPS 154', cajas: 15 })
  ]));
  assert.strictEqual(stockDe(env.repo, 'TOMATE RAMA GRANEL', 'CAJA'), 54);
  assert.strictEqual(stockDe(env.repo, 'PEPINO', 'CAJA CAMPO 2'), 25);

  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '2001', linea: 1, articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 80 }),
    filaVenta({ numero: '2001', linea: 2, articulo: 'PEPINO EPS 154', envase: 'EPS 154', cajas: 15 })
  ]));
  const pend = pendienteModificado(env.repo, '2001');
  const preview = env.correccion.previsualizarVersion(pend.id_pendiente);
  const res = env.correccion.aplicarVersion(pend.id_pendiente, 'Rama corregida de 96 a 80 cajas', 'encargado@ficticio.test');
  assert.strictEqual(res.success, true);

  assert.strictEqual(stockDe(env.repo, 'TOMATE RAMA GRANEL', 'CAJA'), 70, 'El granel debe subir exactamente 16 cajas (54 + 16 = 70)');
  assert.strictEqual(stockDe(env.repo, 'PEPINO', 'CAJA CAMPO 2'), 25, 'El pepino no debe cambiar');
  assert.strictEqual(stockDe(env.repo, 'TOMATE RAMA 500', 'EPS 106'), 0);
  assert.deepStrictEqual(res.confeccion, preview.confeccion);
  assert.deepStrictEqual(normalizarPartidas(res.partidas_cambian), normalizarPartidas(preview.partidas_cambian));
  comprobarInvariantes(env);
});

// --------------------------------------------------------------------------
// 3. Versión que quita una línea con deuda
// --------------------------------------------------------------------------
runTest('3. Versión que quita una línea con deuda deja la fila DEUDA como ANULADA y anula el PENDIENTE_ORIGEN', () => {
  const env = crearEntorno();

  importar(env.imp, csv(HEADER_COMPRAS, [
    filaCompra({ numero: '30', linea: 1, articulo: 'PEPINO', envase: 'CAJA CAMPO 2', cajas: 30 })
  ]));

  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '3001', linea: 1, articulo: 'PEPINO', envase: 'CAJA CAMPO 2', cajas: 10 }),
    filaVenta({ numero: '3001', linea: 2, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 25 })
  ]));
  assert.strictEqual(env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA').length, 1);

  // Versión nueva quita la línea 2 (la de deuda) y deja Pepino 10 + Cherry (no seguida)
  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '3001', linea: 1, articulo: 'PEPINO', envase: 'CAJA CAMPO 2', cajas: 10 }),
    filaVenta({ numero: '3001', linea: 2, articulo: 'TOMATE CHERRY', envase: 'TARRINA', cajas: 5 })
  ]));
  const pend = pendienteModificado(env.repo, '3001');
  const preview = env.correccion.previsualizarVersion(pend.id_pendiente);
  const res = env.correccion.aplicarVersion(pend.id_pendiente, 'Se elimina línea de Moresco sin stock', 'encargado@ficticio.test');
  assert.strictEqual(res.success, true);

  assert.strictEqual(stockDe(env.repo, 'PEPINO', 'CAJA CAMPO 2'), 20);
  assert.strictEqual(stockDe(env.repo, 'TOMATE MORESCO M', 'CAJA'), 0);
  assert.strictEqual(env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA').length, 0);
  const anuladas = env.repo.getConfeccionesPendientes().filter(d => d.estado === 'ANULADA');
  assert.strictEqual(anuladas.length, 1);
  assert.strictEqual(anuladas[0].nota, 'Versión nueva del albarán');
  assert.strictEqual(anuladas[0].resuelta_por, 'encargado@ficticio.test');
  assert.ok(anuladas[0].resuelta_en);

  const movs = env.repo.getMovimientos();
  const anulSet = new Set(movs.filter(m => m.tipo_movimiento === 'ANULACION').map(m => m.id_movimiento_ref));
  const poActivos = movs.filter(m => m.motivo_ajuste === 'PENDIENTE_ORIGEN' && !anulSet.has(m.id_movimiento));
  assert.strictEqual(poActivos.length, 0, 'El PENDIENTE_ORIGEN debe quedar anulado');
  assert.deepStrictEqual(res.confeccion, preview.confeccion);
  comprobarInvariantes(env);
});

// --------------------------------------------------------------------------
// 4. Deuda ya saldada (total y parcial): NO_POSIBLE y nada cambia
// --------------------------------------------------------------------------
runTest('4. Deuda ya saldada (total o parcial) con SALDO_DEUDA rechaza con NO_POSIBLE sin cambiar nada en las hojas', () => {
  const MSG = 'Esta venta ya se cubrió con una entrada posterior: revísala a mano antes de aplicar la versión';

  for (const cajasEntrada of [20, 50]) {
    const env = crearEntorno();

    importar(env.imp, csv(HEADER_VENTAS, [
      filaVenta({ numero: '4001', linea: 1, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 50 })
    ]));
    // Entrada posterior salda parcial (20) o totalmente (50) la deuda con SALDO_DEUDA
    importar(env.imp, csv(HEADER_COMPRAS, [
      filaCompra({ fecha: '16/12/2026', numero: '41', linea: 1, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: cajasEntrada })
    ]));
    assert.strictEqual(
      env.repo.getMovimientos().some(m => m.motivo_ajuste === 'SALDO_DEUDA'),
      true,
      `Debe existir SALDO_DEUDA con entrada de ${cajasEntrada}`
    );

    importar(env.imp, csv(HEADER_VENTAS, [
      filaVenta({ numero: '4001', linea: 1, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 35 })
    ]));
    const pend = pendienteModificado(env.repo, '4001');
    assert.ok(pend);

    const antes = instantanea(env);
    const preview = env.correccion.previsualizarVersion(pend.id_pendiente);
    assert.strictEqual(preview.posible, false);
    assert.strictEqual(preview.motivo, MSG);
    assert.strictEqual(instantanea(env), antes);

    const res = env.correccion.aplicarVersion(pend.id_pendiente, 'Intento sobre deuda ya saldada', 'encargado@ficticio.test');
    assert.strictEqual(res.success, false);
    assert.strictEqual(res.status, 'NO_POSIBLE');
    assert.strictEqual(res.message, MSG);
    assert.strictEqual(instantanea(env), antes, 'Una operación rechazada no debe cambiar nada en las hojas');
    comprobarInvariantes(env);
  }
});

// --------------------------------------------------------------------------
// 5. Entrada con cambio de calibre (C12)
// --------------------------------------------------------------------------
runTest('5. Recepción Moresco cambia 140 cajas de G a GG con ventas confeccionadas de M: total intacto y sin duplicados', () => {
  const env = crearEntorno({ fuenteEntradas: 'RECEPCIONES' });

  env.recetas.guardar({
    destino_articulo: 'TOMATE MORESCO M',
    destino_envase: 'CAJA',
    modo: 'FIJO',
    reparto: 'DISPONIBILIDAD',
    origenes: [
      { articulo: 'TOMATE MORESCO GG', envase: 'CAJA', prioridad: 1 },
      { articulo: 'TOMATE MORESCO G', envase: 'CAJA', prioridad: 2 }
    ],
    rendimiento: 1,
    desde: '2026-12-01'
  });

  importar(env.imp, csv(HEADER_RECEPCIONES, [
    filaRecepcion({ fecha: '10/12/2026', numero: '36', linea: 1, articulo: 'TOMATE MORESCO GG', envase: 'CAJA', cajas: 140 }),
    filaRecepcion({ fecha: '10/12/2026', numero: '36', linea: 2, articulo: 'TOMATE MORESCO G', envase: 'CAJA', cajas: 411 })
  ]));

  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ fecha: '11/12/2026', numero: '5001', linea: 1, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 120 }),
    filaVenta({ fecha: '12/12/2026', numero: '5002', linea: 1, articulo: 'TOMATE MORESCO M', envase: 'CAJA', cajas: 80 })
  ]));
  comprobarInvariantes(env);

  const totalMorescoAntes = stockDe(env.repo, 'TOMATE MORESCO GG', 'CAJA')
    + stockDe(env.repo, 'TOMATE MORESCO G', 'CAJA')
    + stockDe(env.repo, 'TOMATE MORESCO M', 'CAJA');
  assert.strictEqual(totalMorescoAntes, 351); // 551 - 200

  // Corrección en Hispatec: 140 cajas pasan de G (411 -> 271) a GG (140 -> 280)
  importar(env.imp, csv(HEADER_RECEPCIONES, [
    filaRecepcion({ fecha: '10/12/2026', numero: '36', linea: 1, articulo: 'TOMATE MORESCO GG', envase: 'CAJA', cajas: 280 }),
    filaRecepcion({ fecha: '10/12/2026', numero: '36', linea: 2, articulo: 'TOMATE MORESCO G', envase: 'CAJA', cajas: 271 })
  ]));
  const pend = pendienteModificado(env.repo, '36');
  assert.ok(pend);

  const preview = env.correccion.previsualizarVersion(pend.id_pendiente);
  assert.strictEqual(preview.posible, true);
  assert.strictEqual(preview.ventas_a_pendientes.length, 0);
  assert.strictEqual(preview.confeccion.totales.a_confeccion_anulado, 200);
  assert.strictEqual(preview.confeccion.totales.a_confeccion_rehecho, 200);

  const res = env.correccion.aplicarVersion(pend.id_pendiente, 'Corrección de calibre G a GG en RNT27/36', 'encargado@ficticio.test');
  assert.strictEqual(res.success, true);

  const totalMorescoDespues = stockDe(env.repo, 'TOMATE MORESCO GG', 'CAJA')
    + stockDe(env.repo, 'TOMATE MORESCO G', 'CAJA')
    + stockDe(env.repo, 'TOMATE MORESCO M', 'CAJA');
  assert.strictEqual(totalMorescoDespues, totalMorescoAntes, 'El total de cajas de Moresco no debe cambiar');
  assert.strictEqual(stockDe(env.repo, 'TOMATE MORESCO M', 'CAJA'), 0);

  // Comprobar que no hay consumos duplicados (exactamente 200 cajas activas de A_CONFECCION)
  const movs = env.repo.getMovimientos();
  const anulados = new Set(movs.filter(m => m.tipo_movimiento === 'ANULACION').map(m => m.id_movimiento_ref));
  const aConfsActivos = movs.filter(m => m.motivo_ajuste === 'A_CONFECCION' && !anulados.has(m.id_movimiento));
  const totalAConf = aConfsActivos.reduce((s, m) => s + Number(m.cajas || 0), 0);
  assert.strictEqual(totalAConf, 200, 'No debe haber consumos A_CONFECCION duplicados');

  assert.deepStrictEqual(res.confeccion, preview.confeccion);
  assert.deepStrictEqual(normalizarPartidas(res.partidas_cambian), normalizarPartidas(preview.partidas_cambian));
  comprobarInvariantes(env);
});

// --------------------------------------------------------------------------
// 6. Idempotencia
// --------------------------------------------------------------------------
runTest('6. Idempotencia: aplicar la misma versión dos veces no cambia nada la segunda vez y reimportar da YA_IMPORTADO', () => {
  const env = crearEntorno();

  env.recetas.guardar({
    destino_articulo: 'TOMATE RAMA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-12-01'
  });

  importar(env.imp, csv(HEADER_COMPRAS, [
    filaCompra({ numero: '60', articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', cajas: 100 })
  ]));
  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '6001', articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 40 })
  ]));
  const csvV2 = csv(HEADER_VENTAS, [
    filaVenta({ numero: '6001', articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 30 })
  ]);
  importar(env.imp, csvV2);
  const pend = pendienteModificado(env.repo, '6001');

  const r1 = env.correccion.aplicarVersion(pend.id_pendiente, 'Primera aplicación válida', 'encargado@ficticio.test');
  assert.strictEqual(r1.success, true);
  assert.strictEqual(stockDe(env.repo, 'TOMATE RAMA GRANEL', 'CAJA'), 70);

  const snapDespuesPrimera = instantanea(env);
  const prev2 = env.correccion.previsualizarVersion(pend.id_pendiente);
  assert.strictEqual(prev2.posible, false);
  const r2 = env.correccion.aplicarVersion(pend.id_pendiente, 'Segunda aplicación repetida', 'encargado@ficticio.test');
  assert.strictEqual(r2.success, false);
  assert.strictEqual(r2.status, 'NO_POSIBLE');
  assert.strictEqual(instantanea(env), snapDespuesPrimera, 'La segunda aplicación no debe cambiar nada');

  const reimp = importar(env.imp, csvV2);
  assert.strictEqual(reimp.status, 'YA_IMPORTADO');
  comprobarInvariantes(env);
});

// --------------------------------------------------------------------------
// 7. Vista previa = aplicación (y ninguna api* nueva)
// --------------------------------------------------------------------------
runTest('7. Vista previa coincide con la aplicación (partidas, variedades, confección, líneas y mensajes)', () => {
  const env = crearEntorno();

  env.recetas.guardar({
    destino_articulo: 'TOMATE RAMA 500',
    destino_envase: 'EPS 106',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', prioridad: 1 }],
    rendimiento: 2,
    desde: '2026-12-01'
  });

  importar(env.imp, csv(HEADER_COMPRAS, [
    filaCompra({ numero: '70', articulo: 'TOMATE RAMA GRANEL', envase: 'CAJA', cajas: 50 })
  ]));
  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '7001', articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 20 })
  ]));
  importar(env.imp, csv(HEADER_VENTAS, [
    filaVenta({ numero: '7001', articulo: 'TOMATE RAMA 500', envase: 'EPS 106', cajas: 10 })
  ]));

  const pend = pendienteModificado(env.repo, '7001');
  const antesPrev = instantanea(env);
  const preview = env.correccion.previsualizarVersion(pend.id_pendiente);
  assert.strictEqual(instantanea(env), antesPrev);
  assert.strictEqual(preview.posible, true);

  const res = env.correccion.aplicarVersion(pend.id_pendiente, 'Comprobar paridad preview y real', 'encargado@ficticio.test');
  assert.strictEqual(res.success, true);

  assert.deepStrictEqual(res.lineas_cambian, preview.lineas_cambian);
  assert.deepStrictEqual(res.efecto_variedades, preview.efecto_variedades);
  assert.deepStrictEqual(res.ventas_a_pendientes, preview.ventas_a_pendientes);
  assert.deepStrictEqual(res.confeccion, preview.confeccion);
  assert.deepStrictEqual(normalizarPartidas(res.partidas_cambian), normalizarPartidas(preview.partidas_cambian));
  assert.strictEqual(res.mensaje, preview.mensaje);
  assert.strictEqual(stockDe(env.repo, 'TOMATE RAMA GRANEL', 'CAJA'), 45);
  comprobarInvariantes(env);
});

console.log(`\nRESULTADOS T-084: ${passed} SUPERADAS | ${failed} FALLIDAS`);
if (failed) process.exit(1);
