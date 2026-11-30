/** Pruebas T-050 con nombres y cantidades inventados. */
const assert = require('assert');
const { FichaVariedadService } = require('../src/FichaVariedadService');
const { OperacionesService } = require('../src/OperacionesService');
const { PERMISOS_API, conContextoDePrueba_ } = require('../src/Seguridad');
const codigo = require('../src/Código');
const fs = require('fs');
const vm = require('vm');

function prueba(nombre, fn) {
  try { fn(); console.log(`  ✅ [PASS] ${nombre}`); }
  catch (e) { console.error(`  ❌ [FAIL] ${nombre}\n${e.stack || e}`); process.exitCode = 1; }
}

function fechaOffset(offset) {
  const date = new Date(Date.UTC(2026, 10, 30 + offset));
  return date.toISOString().slice(0, 10);
}

function entornoFicticio(capitas, movimientos = [], transacciones = [], opciones = {}) {
  const grupo = opciones.grupo || 'Tomate Morado Ficticio';
  const capas = capitas.map((c, i) => ({
    id_capa: c.id || `CAPA-FICT-${i}`,
    id_movimiento_entrada: c.movId || '',
    codigo_articulo: c.articulo || 'TOMATE FICTICIO I G',
    codigo_envase: c.envase || 'CAJA FICTICIA',
    cajas_restantes: c.cajas,
    cajas_iniciales: c.cajas,
    fecha_capa: c.fecha,
    estado_capa: 'ACTIVA',
    proveedor: c.proveedor || 'FINCA FICTICIA',
    origen_dato: c.origenDato || '',
    documento_ref: c.documentoRef || ''
  }));
  const repo = {
    getDatosVersion: () => String(opciones.version || 'test'),
    preloadTables() {},
    getCapasFifo: () => capas,
    getMovimientos: () => movimientos,
    getReprocesos: () => opciones.reprocesos || [],
    getReprocesoLineas: () => opciones.reprocesoLineas || [],
    getStockActual: () => [{ codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA', cajas_actuales: capas.reduce((s, c) => s + c.cajas_restantes, 0) }],
    getConsumosFifo: () => [],
    getDocumentos: () => [],
    getMaestro: () => [],
    getUsuarios: () => []
  };
  const resumenVariedad = {
    grupo,
    color: '#55AABB',
    cajas: capas.reduce((s, c) => s + Number(c.cajas_restantes || 0), 0),
    partidas: capas.map(c => ({
      id_capa: c.id_capa,
      fecha: c.fecha_capa,
      articulo: c.codigo_articulo,
      envase: c.codigo_envase,
      cajas: c.cajas_restantes,
      proveedor: c.proveedor,
      dias: Math.max(0, Math.round((Date.parse('2026-11-30T12:00:00Z') - Date.parse(`${c.fecha_capa}T12:00:00Z`)) / 86400000))
    }))
  };
  const inicioService = { obtenerInicio: () => ({ variedades: [resumenVariedad], ultimo_movimiento_hora: '2026-11-30T12:00:00.000Z' }) };
  const catalogoService = { clasificar: () => ({ cajones: { COMERCIAL: { grupo } } }) };
  const operacionesService = {
    _cacheVariedad: new Map(),
    _cargarHistorial_: () => ({ movimientos, capas, consumos: [], documentos: [], maestro: [], usuarios: [], reprocesos: [], lineas: [], config: {} }),
    _construirTransacciones_: () => transacciones
  };
  return { repo, capas, service: new FichaVariedadService({ repository: repo, inicioService, operacionesService, catalogoService, reloj: () => '2026-11-30T12:00:00.000Z' }) };
}

prueba('1. Treinta semillas: totales, calibres, matriz, partidas y evolución diaria conservan sus invariantes', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let n = seed;
    const rand = max => { n = (n * 48271) % 2147483647; return n % max; };
    let saldo = 20 + rand(40);
    const movimientos = [];
    for (let d = -6; d <= 0; d++) {
      const entradas = 1 + rand(7);
      const salidas = rand(Math.min(entradas + saldo, 6));
      const cambios = rand(3) - 1;
      saldo += entradas - salidas + cambios;
      movimientos.push({ id_movimiento: `MOV-${seed}-${d}-E`, tipo_movimiento: 'ENTRADA', signo: 1, cajas: entradas, estado: 'CONFIRMADO', fecha_negocio: fechaOffset(d), fecha_hora: `${fechaOffset(d)}T09:00:00.000Z`, codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA' });
      if (salidas) movimientos.push({ id_movimiento: `MOV-${seed}-${d}-S`, tipo_movimiento: 'SALIDA', signo: -1, cajas: salidas, estado: 'CONFIRMADO', fecha_negocio: fechaOffset(d), fecha_hora: `${fechaOffset(d)}T10:00:00.000Z`, codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA' });
      if (cambios) movimientos.push({ id_movimiento: `MOV-${seed}-${d}-A`, tipo_movimiento: 'AJUSTE', signo: Math.sign(cambios), cajas: Math.abs(cambios), estado: 'CONFIRMADO', fecha_negocio: fechaOffset(d), fecha_hora: `${fechaOffset(d)}T11:00:00.000Z`, codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA', motivo_ajuste: 'RECUENTO' });
    }
    const piezas = [
      { id: `A-${seed}`, fecha: fechaOffset(-5), cajas: Math.floor(saldo / 2), articulo: 'TOMATE FICTICIO I G' },
      { id: `B-${seed}`, fecha: fechaOffset(-2), cajas: saldo - Math.floor(saldo / 2), articulo: 'TOMATE FICTICIO II M' }
    ].filter(x => x.cajas > 0);
    const { service } = entornoFicticio(piezas, movimientos, [], { version: `seed-${seed}` });
    const ficha = service.obtenerFichaVariedad('Tomate Morado Ficticio', { hoy: '2026-11-30', sinCache: true });
    const sumaCalibres = ficha.calibres.reduce((s, x) => s + x.cajas, 0);
    const sumaMatriz = ficha.matriz.filas.reduce((s, x) => s + x.cajas, 0);
    const sumaPartidas = ficha.partidas_por_dia.reduce((s, x) => s + x.cajas, 0);
    assert.strictEqual(ficha.total, saldo, `total seed ${seed}`);
    assert.strictEqual(sumaCalibres, saldo, `calibres seed ${seed}`);
    assert.strictEqual(sumaMatriz, saldo, `matriz seed ${seed}`);
    assert.strictEqual(sumaPartidas, saldo, `partidas seed ${seed}`);
    assert.strictEqual(saldo, service.repo.getStockActual()[0].cajas_actuales, `stock seed ${seed}`);
    for (const calibre of ficha.calibres) assert.strictEqual(calibre.por_dia.reduce((s, x) => s + x.cajas, 0), calibre.cajas);
    assert.strictEqual(ficha.sale_primero, fechaOffset(-5));
    for (let i = 0; i < ficha.ultimos_dias.length - 1; i++) {
      const hoy = ficha.ultimos_dias[i];
      const ayer = ficha.ultimos_dias[i + 1];
      assert.strictEqual(hoy.quedan, ayer.quedan + hoy.entran - hoy.salen + hoy.cambios + (hoy.ajustes || 0));
    }
    assert.strictEqual(ficha.ultimos_dias[0].quedan, ficha.total);
  }
});

prueba('2. Umbral ámbar incluye el día límite y permite cambiarse', () => {
  const { service } = entornoFicticio([{ fecha: fechaOffset(-4), cajas: 4 }]);
  const limite = service.obtenerFichaVariedad('Tomate Morado Ficticio', { hoy: '2026-11-30', umbral_dias: 4, sinCache: true });
  const antes = service.obtenerFichaVariedad('Tomate Morado Ficticio', { hoy: '2026-11-30', umbral_dias: 5, sinCache: true });
  assert.strictEqual(limite.dias, 4);
  assert.strictEqual(limite.umbral_dias, 4);
  assert.strictEqual(limite.dias >= limite.umbral_dias, true);
  assert.strictEqual(antes.dias >= antes.umbral_dias, false);
  assert.strictEqual(limite.calibres[0].por_dia[0].dias, 4);
});

prueba('3. Partidas de ajuste y cambio de caja indican su procedencia', () => {
  const movimientos = [
    { id_movimiento: 'MOV-AJUSTE-FICT', tipo_movimiento: 'AJUSTE', motivo_ajuste: 'RECUENTO', signo: 1, cajas: 3, estado: 'CONFIRMADO', fecha_negocio: '2026-11-29', codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA' },
    { id_movimiento: 'MOV-CAMBIO-FICT', tipo_movimiento: 'AJUSTE', motivo_ajuste: 'REPROCESO', signo: 1, cajas: 2, estado: 'CONFIRMADO', fecha_negocio: '2026-11-30', codigo_articulo: 'TOMATE FICTICIO II M', codigo_envase: 'CAJA NUEVA FICTICIA' }
  ];
  const { service } = entornoFicticio([
    { fecha: '2026-11-29', cajas: 3, movId: 'MOV-AJUSTE-FICT' },
    { fecha: '2026-11-30', cajas: 2, movId: 'MOV-CAMBIO-FICT', documentoRef: 'REPROCESO:REP-FICT' }
  ], movimientos);
  const ficha = service.obtenerFichaVariedad('Tomate Morado Ficticio', { hoy: '2026-11-30', sinCache: true });
  assert.strictEqual(ficha.partidas_por_dia[0].origen, 'Ajuste del cuadre');
  assert.strictEqual(ficha.partidas_por_dia[1].origen, 'Cambio de caja');
});

prueba('4. Búsqueda devuelve calibres, grupos vacíos y coincidencia sin acentos ni mayúsculas', () => {
  const repo = {
    getCapasFifo: () => [{ id_capa: 'CAPA-SEARCH-FICT', cajas_restantes: 7, fecha_capa: '2026-11-27', codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA', proveedor: 'FINCA FICTICIA' }],
    getStockActual: () => [{ codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA FICTICIA', cajas_actuales: 7 }],
    getDocumentos: () => [], getReprocesos: () => [], getReprocesoLineas: () => []
  };
  const catalogoService = { clasificar: () => ({ cajones: { COMERCIAL: { grupo: 'Tomate Morado Ficticio' } } }) };
  const ops = new OperacionesService({ repository: repo, movementService: {}, catalogoService });
  const res = ops.buscar('MOR');
  assert.strictEqual(res.variedades[0].grupo, 'Tomate Morado Ficticio');
  assert.ok(res.variedades[0].calibres.some(x => x.calibre === 'G'));
  assert.strictEqual(res.calibres[0].grupo, 'Tomate Morado Ficticio');
  const sin = ops.buscar('sin coincidencia ficticia');
  assert.strictEqual(sin.total, 0);
  assert.deepStrictEqual(sin.calibres || [], []);
  assert.strictEqual(ops.buscar('morado').total, ops.buscar('MÓRADO').total);
});

prueba('5. API protegida para CONSULTA y bloquea llamadas sin sesión', () => {
  assert.strictEqual(PERMISOS_API.apiObtenerFichaVariedad, 'CONSULTA');
  assert.throws(() => codigo.apiObtenerFichaVariedad('Tomate Ficticio'), /Acceso no autorizado/);
  const respuesta = conContextoDePrueba_('CONSULTA FICTICIA', 'CONSULTA', () =>
    codigo.apiObtenerFichaVariedad('Tomate Ficticio', { fichaVariedadService: { obtenerFichaVariedad: grupo => ({ grupo }) } })
  );
  assert.deepStrictEqual(respuesta, { grupo: 'Tomate Ficticio' });
});

prueba('6. STOCK_INICIAL conserva proveedor sin romper sin movimiento y otros ajustes se distinguen', () => {
  const { service } = entornoFicticio([]);
  const map = new Map([['MOV-INICIAL', { tipo_movimiento: 'AJUSTE', motivo_ajuste: 'STOCK_INICIAL', entidad_nombre: 'PROVEEDOR FICTICIO' }], ['MOV-REC', { tipo_movimiento: 'AJUSTE', motivo_ajuste: 'RECUENTO' }], ['MOV-OTRO', { tipo_movimiento: 'AJUSTE', motivo_ajuste: 'OTRO' }]]);
  assert.strictEqual(service._origenPartida_({ id_movimiento_entrada: 'MOV-INICIAL', proveedor: 'FINCA FICTICIA' }, map), 'FINCA FICTICIA');
  assert.strictEqual(service._origenPartida_({ origen_dato: 'STOCK_INICIAL' }, new Map()), '');
  assert.strictEqual(service._origenPartida_({ origen_dato: 'STOCK_INICIAL', proveedor: 'FINCA INICIAL FICTICIA' }, new Map()), 'FINCA INICIAL FICTICIA');
  assert.strictEqual(service._origenPartida_({ id_movimiento_entrada: 'MOV-REC' }, map), 'Ajuste del cuadre');
  assert.strictEqual(service._origenPartida_({ id_movimiento_entrada: 'MOV-OTRO' }, map), 'Ajuste');
});

prueba('7. Caché fragmentada recupera JSON mayor de 100 KB', () => {
  const store = new Map();
  const cacheService = { get: k => store.get(k) || null, put: (k,v) => { if (v.length > 100000) throw Error('límite'); store.set(k,v); } };
  const service = new FichaVariedadService({ repository: {}, cacheService });
  const valor = { blob: 'X'.repeat(120000) };
  service._guardarCache_('ficticia', valor);
  assert.deepStrictEqual(service._cache_('ficticia'), valor);
});

prueba('8. Render real en vm de ficha.html: cambio 14 cajas, entrega, recorte, orden de días y singular', () => {
  const articuloLargo = 'TOMATE FICTICIO VARIEDAD LARGA ' + 'Z'.repeat(55) + ' I GG';
  const envaseLargo = 'CAJA CARTON FICTICIA 40X30';
  const nombreLargoCompleto = `${articuloLargo} ${envaseLargo}`;
  assert.ok(nombreLargoCompleto.length > 80);

  const movimientos = [
    {
      id_movimiento: 'MOV-SAL-ENT',
      tipo_movimiento: 'SALIDA',
      signo: -1,
      cajas: 8,
      estado: 'CONFIRMADO',
      fecha_negocio: '2026-11-30',
      fecha_hora: '2026-11-29T18:15:00.000Z',
      codigo_articulo: articuloLargo,
      codigo_envase: envaseLargo,
      entidad_nombre: 'CLIENTE FICTICIO NORTE'
    }
  ];
  const reprocesos = [
    { id_reproceso: 'REP-FICT-14', fecha: '2026-11-30', fecha_hora: '2026-11-30T09:00:00.000Z', total_retirado: 14, total_destinos: 14 }
  ];
  const reprocesoLineas = [
    { id_reproceso: 'REP-FICT-14', tipo: 'ORIGEN', codigo_articulo: 'TOMATE FICTICIO I M', codigo_envase: 'CAJA FICTICIA', cajas: 14 },
    { id_reproceso: 'REP-FICT-14', tipo: 'DESTINO', codigo_articulo: 'TOMATE FICTICIO I GG', codigo_envase: 'CAJA FICTICIA', cajas: 14 }
  ];
  const transacciones = [
    {
      id: 'REP-FICT-14',
      _rep_id: 'REP-FICT-14',
      tipo: 'cambio',
      texto: '14 TOMATE FICTICIO I M CAJA FICTICIA → 14 TOMATE FICTICIO I GG CAJA FICTICIA',
      detalle: 'destrío 0',
      cajas: 0,
      variedad: 'Tomate Morado Ficticio',
      variedades: ['Tomate Morado Ficticio'],
      fecha_negocio: '2026-11-30',
      fecha_hora: '2026-11-30T09:00:00.000Z',
      _mov_ids: []
    },
    {
      id: 'ALB-FICT-1',
      tipo: 'salida',
      texto: `Salida · ${nombreLargoCompleto} · CLIENTE FICTICIO NORTE`,
      detalle: 'V/101',
      cajas: -8,
      variedad: 'Tomate Morado Ficticio',
      variedades: ['Tomate Morado Ficticio'],
      fecha_negocio: '2026-11-29',
      fecha_hora: '2026-11-29T18:15:00.000Z',
      _mov_ids: ['MOV-SAL-ENT']
    },
    {
      id: 'MOV-SIN-CAL',
      tipo: 'entrada',
      texto: 'FINCA SIN CALIBRE FICTICIA',
      detalle: '',
      cajas: 5,
      variedad: 'Tomate Morado Ficticio',
      variedades: ['Tomate Morado Ficticio'],
      fecha_negocio: '2026-11-28',
      fecha_hora: '2026-11-28T08:00:00.000Z',
      _mov_ids: []
    }
  ];

  const { service } = entornoFicticio(
    [{ fecha: '2026-11-29', cajas: 20, articulo: articuloLargo, envase: envaseLargo }],
    movimientos,
    transacciones,
    { reprocesos, reprocesoLineas, version: 'vm-test' }
  );
  const ficha = service.obtenerFichaVariedad('Tomate Morado Ficticio', { hoy: '2026-11-30', sinCache: true });

  const movCambio = ficha.movimientos.find(m => m.tipo === 'cambio');
  assert.strictEqual(movCambio.nombre, 'Cambio M → GG');
  assert.strictEqual(movCambio.cajas, 14);
  const movSalida = ficha.movimientos.find(m => m.tipo === 'salida');
  assert.strictEqual(movSalida.fecha, '2026-11-29');
  assert.strictEqual(movSalida.fecha_entrega, '2026-11-30');

  const html = fs.readFileSync(require.resolve('../src/ui/ficha.html'), 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'ficha.html debe contener bloque <script>');

  const nodos = new Map();
  const crearNodo = id => ({
    id,
    innerHTML: '',
    textContent: '',
    style: { setProperty() {} },
    classList: { toggle() {}, add() {}, remove() {} },
    addEventListener() {},
    querySelectorAll: () => []
  });
  const doc = {
    readyState: 'complete',
    getElementById(id) {
      if (!nodos.has(id)) nodos.set(id, crearNodo(id));
      return nodos.get(id);
    },
    addEventListener() {}
  };
  const win = {
    matchMedia: () => ({ matches: true }),
    performance: { now: () => 0 },
    requestAnimationFrame: fn => fn(999)
  };
  const sandbox = { window: win, document: doc, performance: win.performance, requestAnimationFrame: win.requestAnimationFrame };
  vm.runInNewContext(scriptMatch[1], sandbox);

  win.SLFicha.pintarMovimientos(ficha);
  win.SLFicha.pintarDias(ficha);
  win.SLFicha.pintarPartidas(ficha);
  win.SLFicha.render(ficha);

  const movHtml = doc.getElementById('fichaMovimientos').innerHTML;
  const diasHtml = doc.getElementById('fichaDias').innerHTML;
  const partidasHtml = doc.getElementById('fichaPartidas').innerHTML;
  const chipTexto = doc.getElementById('fichaAntiguedad').textContent;

  assert.ok(movHtml.includes('txt-corte'), 'movimientos debe usar txt-corte');
  assert.ok(!movHtml.includes(nombreLargoCompleto), 'no debe mostrar el nombre largo artículo+envase');
  assert.ok(!movHtml.includes('+0'), 'no debe contener +0');
  assert.ok(!movHtml.includes('· 0 cajas'), 'no debe contener · 0 cajas');
  assert.ok(movHtml.includes('Cambio M → GG'), 'debe mostrar Cambio M → GG sin número repetido');
  assert.ok(!movHtml.includes('· 14 cajas'), 'no debe repetir · 14 cajas en el título del cambio');
  assert.ok(movHtml.includes('<span class="sl2-movement-amount">14</span>'), 'debe mostrar 14 neutro a la derecha');
  assert.ok(movHtml.includes('29/11 · entrega 30/11'), 'debe mostrar fecha de entrega');
  assert.ok(!movHtml.includes('· 29/11'), 'no debe llevar punto delante de la fecha');
  assert.ok(!movHtml.includes('Finca Sin Calibre Ficticia · <'), 'no debe dejar separador colgando sin calibre');

  const firstDayMatch = diasHtml.match(/<tbody><tr><td>([^<]+)<\/td>/);
  assert.ok(firstDayMatch, 'tabla de días debe tener filas');
  assert.strictEqual(firstDayMatch[1], '30/11', 'el primer día de la tabla debe ser el más reciente');

  assert.ok(partidasHtml.includes('1 día'), 'partidas debe usar 1 día en singular');
  assert.ok(!partidasHtml.includes('1 días'), 'partidas no debe usar 1 días');
  assert.ok(chipTexto.includes('hace 1 día'), 'cabecera debe usar hace 1 día en singular');

  const css = fs.readFileSync(require.resolve('../src/ui/estilos.html'), 'utf8');
  assert.ok(!css.includes('`n'), 'estilos.html no debe tener restos `n de PowerShell');
  assert.strictEqual((css.match(/\.txt-corte\s*\{/g) || []).length, 1, 'solo debe haber una definición de .txt-corte');
});

console.log('\nRESULTADO T-050: suite terminada.');
