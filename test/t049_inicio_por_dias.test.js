/**
 * STOCK-LIGHT — Suite de pruebas T-049:
 * Inicio por días, historial por día de operación y fecha de entrega en ventas.
 *
 * Todos los nombres de artículos, envases, clientes y proveedores son inventados (D-015).
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { crearEntorno: crearEntornoBase } = require('./helpers/mockSheets');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { InicioService } = require('../src/InicioService');
const { OperacionesService } = require('../src/OperacionesService');
const { conContextoDePrueba_ } = require('../src/Seguridad');
const Codigo = require('../src/Código');

const FIXTURE_VENTAS_HEADER = fs.readFileSync(
  path.join(__dirname, 'fixtures', 'csv', 'ventas_t007.csv'),
  'utf8'
).split(/\r?\n/)[0];

function crearPropsFalso() {
  const store = new Map();
  return {
    getProperty: k => (store.has(k) ? store.get(k) : null),
    setProperty: (k, v) => { store.set(k, String(v)); },
    deleteProperty: k => { store.delete(k); }
  };
}

function crearEntorno(fechaHoy = '2026-11-29') {
  const base = crearEntornoBase();
  const repo = base.repo;
  const props = crearPropsFalso();

  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R-SEG', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 1, articulo_contiene: 'TOMATE FICTICIO', activo: true },
    { id: 'R-BRISA', atributo: 'FAMILIA', valor: 'BRISA', prioridad: 10, articulo_contiene: 'BRISA', activo: true },
    { id: 'R-SOLERA', atributo: 'FAMILIA', valor: 'SOLERA', prioridad: 20, articulo_contiene: 'SOLERA', activo: true }
  ]);
  repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'Brisa', subgrupo: '', filtro: 'FAMILIA=BRISA', activo: true, color: '#EC4899', dias_aviso: 4, stock_bajo: '' },
    { agrupacion: 'COMERCIAL', orden: 2, grupo: 'Solera', subgrupo: '', filtro: 'FAMILIA=SOLERA', activo: true, color: '#4FA37C', dias_aviso: 4, stock_bajo: '' }
  ]);

  const reloj = () => new Date(`${fechaHoy}T20:00:00+01:00`);
  const catalogoService = new CatalogoService({ repository: repo });
  const importacionService = new ImportacionService({
    repository: repo,
    movementService: base.movService,
    catalogoService,
    lockService: base.lock,
    propertiesService: props
  });
  const operacionesService = new OperacionesService({
    repository: repo,
    movementService: base.movService,
    catalogoService,
    lockService: base.lock
  });
  const inicioService = new InicioService({
    repository: repo,
    catalogoService,
    operacionesService,
    reloj
  });

  const sessionOwner = {
    getActiveUser: () => ({ getEmail: () => 'admin@ficticio.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
  };

  return {
    repo,
    props,
    lock: base.lock,
    movService: base.movService,
    catalogoService,
    importacionService,
    operacionesService,
    inicioService,
    reloj,
    fechaHoy,
    sessionOwner
  };
}

let _docSeq = 1;
function registrarEntrada(env, { articulo, envase, cajas, fecha, proveedor }) {
  const num = String(_docSeq++);
  const res = env.movService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'ACT26',
    numero: num,
    fecha_documento: fecha,
    entidad_nombre: proveedor || 'PROVEEDOR FICTICIO'
  }, [{ codigo_articulo: articulo, codigo_envase: envase, cajas, partida: `P-${num}` }], 'admin@ficticio.test');
  assert.strictEqual(res.success, true);
  const capas = env.repo.getCapasFifo();
  return capas[capas.length - 1];
}

function csvVentas(filas) {
  const cuerpo = filas.map((f, idx) => {
    const serie = f.serie || 'AVT26';
    const numero = String(f.numero || (1000 + idx));
    const fecha = f.fecha || '29/11/2026';
    const cliente = f.cliente || 'CLIENTE FICTICIO NORMAL';
    const linea = f.linea !== undefined ? f.linea : (idx + 1);
    const cajas = Number(f.cajas || 0);
    return [
      fecha,
      `REF-${serie}-${numero}`,
      numero,
      `${serie}/${numero} (${linea})`,
      cliente,
      f.articulo,
      `${cajas},000`,
      String(cajas),
      '0',
      String(cajas * 5),
      f.envase,
      '0',
      ''
    ].join(';');
  });
  return [FIXTURE_VENTAS_HEADER].concat(cuerpo).join('\n');
}

function crearPrng(semilla) {
  let s = (Number(semilla) || 1) >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

let passed = 0;
let failed = 0;

function conRelojFijo(fechaIso, fn) {
  const FechaNativa = global.Date;
  const instante = `${fechaIso}T20:00:00+01:00`;
  class FechaFija extends FechaNativa {
    constructor(...args) {
      super(...(args.length ? args : [instante]));
    }
    static now() {
      return new FechaNativa(instante).getTime();
    }
  }
  global.Date = FechaFija;
  try {
    return fn();
  } finally {
    global.Date = FechaNativa;
  }
}

function test(nombre, fn) {
  try {
    conRelojFijo('2026-11-29', fn);
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error('     Error:', err && err.stack ? err.stack : err);
    failed++;
  }
}

console.log('================================================================');
console.log(' TEST SUITE T-049 — INICIO POR DÍAS, HISTORIAL Y FECHA ENTREGA');
console.log('================================================================\n');

// 1. Aceptación 1: reproceso del 28/11 con origen del 23/11 cuenta el 28/11; destino conserva fecha_negocio 23/11
test('1. Reproceso del 28/11 con origen del 23/11 cuenta el 28/11 en serie/tabla/resumen; destino conserva fecha_negocio 23/11', () => {
  const env = crearEntorno('2026-11-29');

  const capaOrig = registrarEntrada(env, {
    articulo: 'TOMATE FICTICIO BRISA GRANEL',
    envase: 'CAJA MADERA',
    cajas: 200,
    fecha: '2026-11-23'
  });

  const rep = env.movService.registrarReproceso({
    origenes: [{ id_capa: capaOrig.id_capa, cajas: 100 }],
    destinos: [{ articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: 168 }],
    destrio_cajas: 2,
    fecha: '2026-11-28'
  }, 'encargado@ficticio.test');
  assert.strictEqual(rep.success, true);

  // Verificar que el libro NO cambió la fecha_negocio heredada del destino (sigue 2026-11-23)
  const movDest = env.repo.getMovimientos().find(m => m.id_documento_ref === `REPROCESO:${rep.id_reproceso}` && Number(m.signo) === 1);
  assert.ok(movDest);
  assert.strictEqual(movDest.fecha_negocio, '2026-11-23', 'La fecha_negocio heredada del destino debe seguir siendo 23/11');

  const inicio = env.inicioService.obtenerInicio({ sinCache: true });
  const dia23 = inicio.serie.find(p => p.fecha === '2026-11-23');
  const dia28 = inicio.serie.find(p => p.fecha === '2026-11-28');
  assert.strictEqual(dia23.entradas, 200);
  assert.strictEqual(dia23.cambios, 0, 'El 23/11 no debe cargar los cambios del reproceso del 28/11');
  assert.strictEqual(dia23.stock, 200);

  // El 28/11: origen -100 + destino +168 = +68 en cambios y cuadre
  assert.strictEqual(dia28.cambios, 68, 'El 28/11 debe reflejar origen (-100) + destino (+168) = +68');
  assert.strictEqual(dia28.destrio, 2);
  assert.strictEqual(dia28.stock, 268);

  const fila28 = inicio.ultimos_dias.find(f => f.fecha === '2026-11-28');
  assert.ok(fila28 && fila28.cambios === 68 && fila28.quedan === 268);
});

// 2. Aceptación 2: venta con fecha 30/11 importada el 29/11 → serie termina el 29/11, cabecera hoy 29/11, cuenta hoy con marca fecha_entrega
test('2. Venta futura (30/11) el día 29/11: serie termina el 29/11, cuenta hoy y lleva marca de fecha de entrega', () => {
  const env = crearEntorno('2026-11-29');

  registrarEntrada(env, {
    articulo: 'TOMATE FICTICIO BRISA GRANEL',
    envase: 'CAJA MADERA',
    cajas: 100,
    fecha: '2026-11-28'
  });

  const csv = csvVentas([
    { serie: 'AVT26', numero: '201', fecha: '30/11/2026', cliente: 'CLIENTE FICTICIO FUTURO', articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', cajas: 35 }
  ]);
  const conf = env.importacionService.confirmar(csv, '', 'encargado@ficticio.test');
  assert.strictEqual(conf.conteos.nuevos, 1);

  const inicio = env.inicioService.obtenerInicio({ sinCache: true });
  assert.strictEqual(inicio.fecha_referencia, '2026-11-29', 'fecha_referencia nunca debe estirarse al 30/11');
  assert.strictEqual(inicio.serie[inicio.serie.length - 1].fecha, '2026-11-29');
  assert.ok(inicio.serie.every(p => p.fecha <= '2026-11-29'), 'Ninguna fecha de la serie puede ser posterior a hoy');

  assert.strictEqual(inicio.resumen_hoy.salen, 35, 'La venta futura debe contar hoy');
  assert.ok(inicio.resumen_hoy.texto.includes('salen 35'), `Resumen hoy esperado: ${inicio.resumen_hoy.texto}`);
  assert.deepStrictEqual(inicio.resumen_hoy.fecha_entrega, ['2026-11-30']);

  const filaHoy = inicio.ultimos_dias[0];
  assert.strictEqual(filaHoy.fecha, '2026-11-29');
  assert.strictEqual(filaHoy.salen, 35);
  assert.strictEqual(filaHoy.quedan, 65);
  assert.deepStrictEqual(filaHoy.fecha_entrega, ['2026-11-30']);

  // Corrección 1 (a): listarMovimientos({ fecha: '2026-11-29' }) incluye esa venta y coincide resumen_dia.salen === fila.salen
  const movs29 = env.operacionesService.listarMovimientos({ fecha: '2026-11-29' });
  assert.strictEqual(movs29.total, 1, 'listarMovimientos del 29/11 debe incluir la venta futura importada el 29/11');
  assert.strictEqual(movs29.grupos[0].fecha, '2026-11-29');
  assert.strictEqual(movs29.resumen_dia.salen, filaHoy.salen);

  // Corrección 1 (b): con el reloj en el 30/11, la fila del 29/11 NO cambia (no se mueve al 30/11)
  const inicioDiaSiguiente = new InicioService({
    repository: env.repo,
    catalogoService: env.catalogoService,
    operacionesService: env.operacionesService,
    reloj: () => new Date('2026-11-30T10:00:00+01:00')
  }).obtenerInicio({ sinCache: true });
  const fila29AlDiaSig = inicioDiaSiguiente.ultimos_dias.find(f => f.fecha === '2026-11-29');
  const fila30AlDiaSig = inicioDiaSiguiente.ultimos_dias.find(f => f.fecha === '2026-11-30');
  assert.ok(fila29AlDiaSig, 'La fila del 29/11 debe seguir presente el 30/11');
  assert.strictEqual(fila29AlDiaSig.salen, 35, 'La venta futura no debe moverse de fila al pasar al 30/11');
  assert.strictEqual(fila29AlDiaSig.quedan, 65);
  assert.deepStrictEqual(fila29AlDiaSig.fecha_entrega, ['2026-11-30']);
  assert.strictEqual(fila30AlDiaSig.salen, 0, 'El 30/11 no debe duplicar ni heredar la venta ya contada el 29/11');
  assert.strictEqual(fila30AlDiaSig.quedan, 65);
});

// 3. Aceptación 3: CLIENTES_FECHA_ENTREGA (martes->lunes, lunes->sábado, otro cliente sin cambios, preview=confirm, idempotente)
test('3. CLIENTES_FECHA_ENTREGA: martes->lunes, lunes->sábado (salta domingo), otro cliente igual, preview=confirm, sin duplicar', () => {
  const env = crearEntorno('2026-11-29');

  const cfg = Codigo.adminConfigurarClientesFechaEntrega(['CLIENTE FICTICIO ENTREGA'], {
    session: env.sessionOwner,
    propertiesService: env.props
  });
  assert.strictEqual(cfg.ok, true);
  assert.strictEqual(cfg.total, 1);

  registrarEntrada(env, {
    articulo: 'TOMATE FICTICIO BRISA GRANEL',
    envase: 'CAJA MADERA',
    cajas: 200,
    fecha: '2026-11-27'
  });

  // Martes 01/12/2026 -> lunes 30/11; Lunes 30/11/2026 -> sábado 28/11 (salta domingo 29/11); otro cliente 30/11 -> 30/11
  const csv = csvVentas([
    { serie: 'AVT26', numero: '301', fecha: '01/12/2026', cliente: 'SUPER CLIENTE FICTICIO ENTREGA S.A.', articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', cajas: 20 },
    { serie: 'AVT26', numero: '302', fecha: '30/11/2026', cliente: 'cliente ficticio entrega', articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', cajas: 30 },
    { serie: 'AVT26', numero: '303', fecha: '30/11/2026', cliente: 'OTRO CLIENTE FICTICIO', articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', cajas: 15 }
  ]);

  const prev = env.importacionService.previsualizar(csv);
  assert.strictEqual(prev.documentosFechaEntrega, 2);
  assert.strictEqual(prev.fechaEntregaTexto, '2 albaranes con fecha de entrega: se apuntan el día anterior');

  const conf = env.importacionService.confirmar(csv, prev.hash, 'encargado@ficticio.test');
  assert.strictEqual(conf.conteos.nuevos, 3);
  assert.strictEqual(conf.documentosFechaEntrega, 2);

  const docs = env.repo.getDocumentos();
  const movs = env.repo.getMovimientos().filter(m => m.tipo_movimiento === 'SALIDA');
  const doc301 = docs.find(d => d.numero === '301');
  const doc302 = docs.find(d => d.numero === '302');
  const doc303 = docs.find(d => d.numero === '303');
  const mov301 = movs.find(m => m.id_documento_ref === doc301.id_documento);
  const mov302 = movs.find(m => m.id_documento_ref === doc302.id_documento);
  const mov303 = movs.find(m => m.id_documento_ref === doc303.id_documento);

  // Documentos conservan fecha original del albarán
  assert.strictEqual(doc301.fecha_documento, '2026-12-01');
  assert.strictEqual(doc302.fecha_documento, '2026-11-30');
  assert.strictEqual(doc303.fecha_documento, '2026-11-30');

  // Movimientos llevan fecha_negocio ajustada (o intacta para el otro cliente)
  assert.strictEqual(mov301.fecha_negocio, '2026-11-30', 'Martes 01/12 -> lunes 30/11');
  assert.strictEqual(mov302.fecha_negocio, '2026-11-28', 'Lunes 30/11 -> sábado 28/11 (salta domingo)');
  assert.strictEqual(mov303.fecha_negocio, '2026-11-30', 'Otro cliente no cambia su fecha');

  // Reimportar no duplica
  const movsCount = env.repo.getMovimientos().length;
  const confDup = env.importacionService.confirmar(csv, prev.hash, 'encargado@ficticio.test');
  assert.strictEqual(confDup.status, 'YA_IMPORTADO');
  assert.strictEqual(env.repo.getMovimientos().length, movsCount);
});

// 4. Aceptación 4: cuadre con -255 el día D → «cambios y cuadre −255» en fila D y cabecera si D es hoy
test('4. Cuadre con -255 el día D: «cambios y cuadre −255» en la fila D y en la cabecera si D es hoy', () => {
  const env = crearEntorno('2026-11-29');

  registrarEntrada(env, {
    articulo: 'TOMATE FICTICIO SOLERA GRANEL',
    envase: 'CAJA MADERA',
    cajas: 500,
    fecha: '2026-11-28'
  });

  const aj = env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE FICTICIO SOLERA GRANEL',
    codigo_envase: 'CAJA MADERA',
    cajas: 255,
    signo: -1,
    motivo: 'RECUENTO',
    fecha: '2026-11-29',
    observaciones: 'Cuadre nocturno ficticio'
  }, 'encargado@ficticio.test');
  assert.strictEqual(aj.success, true);

  const inicio = env.inicioService.obtenerInicio({ sinCache: true });
  const filaHoy = inicio.ultimos_dias.find(f => f.fecha === '2026-11-29');
  assert.strictEqual(filaHoy.cambios, -255);
  assert.strictEqual(filaHoy.quedan, 245);
  assert.strictEqual(inicio.resumen_hoy.cambios, -255);
  assert.ok(inicio.resumen_hoy.texto.includes('cambios y cuadre −255'), `Cabecera esperada: ${inicio.resumen_hoy.texto}`);
});

// 5. Aceptación 5: Invariante (30 semillas)
test('5. Invariante (30 semillas): quedan(d)=quedan(d-1)+entran-salen+cambios, quedan(hoy)=total, fechas<=hoy, suma desde inicio=total', () => {
  const hoy = '2026-11-29';
  const fechasPool = [
    '2026-11-20', '2026-11-22', '2026-11-24', '2026-11-25',
    '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29',
    '2026-11-30' // futura
  ];

  for (let seed = 1; seed <= 30; seed++) {
    const rng = crearPrng(seed * 6151);
    const env = crearEntorno(hoy);

    // Entradas iniciales
    const arts = [
      { a: 'TOMATE FICTICIO BRISA GRANEL', e: 'CAJA MADERA' },
      { a: 'TOMATE FICTICIO SOLERA GRANEL', e: 'CAJA CARTON' }
    ];
    for (let i = 0; i < 6; i++) {
      const p = arts[i % arts.length];
      const f = fechasPool[randInt(rng, 0, 7)];
      registrarEntrada(env, { articulo: p.a, envase: p.e, cajas: randInt(rng, 40, 120), fecha: f });
    }

    // Salidas (incluyendo alguna futura 30/11) y una anulación de salida
    const salidasHechas = [];
    for (let i = 0; i < 4; i++) {
      const p = arts[randInt(rng, 0, arts.length - 1)];
      const f = i === 3 ? '2026-11-30' : fechasPool[randInt(rng, 3, 7)];
      const num = String(_docSeq++);
      const rSal = env.movService.registrarSalida({
        tipo_documento: 'SALIDA',
        serie: 'AVT26',
        numero: num,
        fecha_documento: f,
        entidad_nombre: 'CLIENTE FICTICIO'
      }, [{ codigo_articulo: p.a, codigo_envase: p.e, cajas: randInt(rng, 5, 25) }], 'encargado@ficticio.test');
      if (rSal.success) salidasHechas.push({ serie: 'AVT26', numero: num });
    }
    if (salidasHechas.length > 0 && rng() < 0.7) {
      env.movService.anularSalida(salidasHechas[0], 'encargado@ficticio.test');
    }

    // Reprocesos (con y sin destrío)
    const capasActivas = env.repo.getCapasFifo().filter(c => Number(c.cajas_restantes) >= 20);
    if (capasActivas.length > 0) {
      const c = capasActivas[0];
      const ret = randInt(rng, 10, 18);
      const destrio = rng() < 0.5 ? randInt(rng, 1, 3) : 0;
      const destCajas = Math.max(1, ret - destrio + randInt(rng, 0, 6));
      const fRep = fechasPool[randInt(rng, 5, 7)];
      const rRep = env.movService.registrarReproceso({
        origenes: [{ id_capa: c.id_capa, cajas: ret }],
        destinos: [{ articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: destCajas }],
        destrio_cajas: destrio,
        fecha: fRep
      }, 'encargado@ficticio.test');
      if (rRep.success && rng() < 0.35) {
        env.movService.anularReproceso(rRep.id_reproceso, 'encargado@ficticio.test');
      }
    }

    // Ajustes + y - (recuento y destrío)
    const pAj = arts[0];
    env.movService.registrarAjuste({
      codigo_articulo: pAj.a,
      codigo_envase: pAj.e,
      cajas: randInt(rng, 2, 12),
      signo: rng() < 0.5 ? -1 : 1,
      motivo: rng() < 0.5 ? 'RECUENTO' : 'DESTRIO',
      fecha: fechasPool[randInt(rng, 4, 7)]
    }, 'encargado@ficticio.test');

    const inicio = env.inicioService.obtenerInicio({ sinCache: true });

    // Ninguna fecha > hoy
    assert.ok(inicio.serie.every(p => p.fecha <= hoy), `Semilla ${seed}: serie sin fechas > hoy`);
    assert.ok(inicio.serie_campana.every(p => p.fecha <= hoy), `Semilla ${seed}: serie_campana sin fechas > hoy`);
    assert.strictEqual(inicio.fecha_referencia, hoy);

    // quedan(hoy) === total de capas vivas
    const totalCapas = env.repo.getCapasFifo()
      .filter(c => c.estado_capa !== 'ANULADA')
      .reduce((acc, c) => acc + Number(c.cajas_restantes || 0), 0);
    assert.strictEqual(inicio.total, totalCapas, `Semilla ${seed}: inicio.total === totalCapas`);
    assert.strictEqual(inicio.serie[inicio.serie.length - 1].stock, totalCapas, `Semilla ${seed}: serie[hoy].stock === totalCapas`);
    assert.strictEqual(inicio.ultimos_dias[0].quedan, totalCapas, `Semilla ${seed}: ultimos_dias[0].quedan === totalCapas`);

    // Invariante fila a fila en serie_campana + suma desde el inicio === total
    let sumaAcumulada = 0;
    for (let i = 0; i < inicio.serie_campana.length; i++) {
      const f = inicio.serie_campana[i];
      const prevStock = i === 0 ? 0 : inicio.serie_campana[i - 1].stock;
      const esperado = prevStock + f.entradas - f.salidas + f.cambios;
      assert.strictEqual(f.stock, esperado, `Semilla ${seed} fecha ${f.fecha}: ${f.stock} !== ${esperado}`);
      sumaAcumulada += (f.entradas - f.salidas + f.cambios);
    }
    assert.strictEqual(sumaAcumulada, totalCapas, `Semilla ${seed}: suma desde inicio (${sumaAcumulada}) === total (${totalCapas})`);

    // Corrección 1 (c): para cada fila de ultimos_dias, listarMovimientos({fecha}).resumen_dia coincide en entran, salen, cambios
    // y todos sus grupos son de esa fecha
    for (const fila of inicio.ultimos_dias) {
      const lm = env.operacionesService.listarMovimientos({ fecha: fila.fecha, limite: 200 });
      assert.ok(lm.resumen_dia, `Semilla ${seed} fecha ${fila.fecha}: resumen_dia requerido`);
      assert.strictEqual(lm.resumen_dia.entran, fila.entran, `Semilla ${seed} ${fila.fecha}: resumen_dia.entran === fila.entran`);
      assert.strictEqual(lm.resumen_dia.salen, fila.salen, `Semilla ${seed} ${fila.fecha}: resumen_dia.salen === fila.salen`);
      assert.strictEqual(lm.resumen_dia.cambios, fila.cambios, `Semilla ${seed} ${fila.fecha}: resumen_dia.cambios === fila.cambios`);
      for (const g of lm.grupos) {
        assert.strictEqual(g.fecha, fila.fecha, `Semilla ${seed} ${fila.fecha}: todos los grupos deben ser de esa fecha`);
      }
    }
  }
});

// 6. Aceptación 6: apiListarMovimientos({ fecha }) por día de operación, sin sesión y guarda ADMIN
test('6. apiListarMovimientos({ fecha }) filtra por día de operación y devuelve resumen_dia; guardas de sesión y ADMIN', () => {
  const env = crearEntorno('2026-11-29');

  const capaOrig = registrarEntrada(env, {
    articulo: 'TOMATE FICTICIO BRISA GRANEL',
    envase: 'CAJA MADERA',
    cajas: 100,
    fecha: '2026-11-23'
  });
  env.movService.registrarReproceso({
    origenes: [{ id_capa: capaOrig.id_capa, cajas: 40 }],
    destinos: [{ articulo: 'TOMATE FICTICIO BRISA 500', envase: 'EPS 106', cajas: 60 }],
    destrio_cajas: 1,
    fecha: '2026-11-28'
  }, 'encargado@ficticio.test');

  const res28 = conContextoDePrueba_('Consulta Ficticia', 'CONSULTA', () =>
    Codigo.apiListarMovimientos({ fecha: '2026-11-28' }, { repository: env.repo, operacionesService: env.operacionesService })
  );
  assert.strictEqual(res28.total, 1, 'Solo debe aparecer el cambio operado el 28/11');
  assert.strictEqual(res28.grupos[0].fecha, '2026-11-28');
  assert.strictEqual(res28.grupos[0].elementos[0].tipo, 'cambio');
  assert.ok(res28.resumen_dia);
  assert.strictEqual(res28.resumen_dia.fecha, '2026-11-28');
  assert.strictEqual(res28.resumen_dia.cambios, 20);
  assert.strictEqual(res28.resumen_dia.destrio, 1);

  const res23 = conContextoDePrueba_('Consulta Ficticia', 'CONSULTA', () =>
    Codigo.apiListarMovimientos({ fecha: '2026-11-23' }, { repository: env.repo, operacionesService: env.operacionesService })
  );
  assert.strictEqual(res23.total, 1, 'El 23/11 solo debe aparecer la entrada, no el reproceso del 28/11');
  assert.strictEqual(res23.grupos[0].elementos[0].tipo, 'entrada');
  assert.strictEqual(res23.resumen_dia.entran, 100);
  assert.strictEqual(res23.resumen_dia.cambios, 0);

  // Sin sesión → «Acceso no autorizado»
  assert.throws(() => Codigo.apiListarMovimientos({ fecha: '2026-11-28' }, { repository: env.repo }), /Acceso no autorizado/);

  // adminConfigurarClientesFechaEntrega sin propietario → «reservada al administrador»
  assert.throws(() => Codigo.adminConfigurarClientesFechaEntrega(['CLIENTE FICTICIO'], {
    propertiesService: env.props,
    session: {
      getActiveUser: () => ({ getEmail: () => 'otro@ficticio.test' }),
      getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
    }
  }), /reservada al administrador/);
});

// 7. Aceptación 7 (estructura UI y tipografía mínima)
test('7. UI existencias.html, movimientos.html y estilos.html: 7d por defecto, sin barras, tabla Últimos días y filtro Día', () => {
  const existHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'existencias.html'), 'utf8');
  const movHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'movimientos.html'), 'utf8');
  const cssHtml = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'estilos.html'), 'utf8');

  assert.ok(existHtml.includes('data-periodo="7" aria-pressed="true"'), '7 d debe estar activo por defecto');
  assert.strictEqual(existHtml.includes('id="deskBarsWrap"'), false, 'Las barras deben haberse sustituido por la tabla Últimos días');
  assert.ok(existHtml.includes('id="deskUltimosDiasBody"'));
  assert.ok(existHtml.includes('id="mobUltimosDiasBody"'));
  assert.ok(existHtml.includes('Cambios y cuadre'));

  assert.ok(movHtml.includes('id="histDia"'));
  assert.ok(movHtml.includes('id="btnHistHoy"'));
  assert.ok(movHtml.includes('id="btnHistAyer"'));
  assert.ok(movHtml.includes('id="histResumenDia"'));

  assert.ok(cssHtml.includes('.sl-dias-btn-mob .sl-dias-num') && cssHtml.includes('font-size: 15px;'), 'Cifras de tabla móvil >= 15px');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-049: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) process.exit(1);
