/** Pruebas T-048 con CSV inventados y la infraestructura común de Sheets. */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { crearEntorno } = require('./helpers/mockSheets');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { InicioService } = require('../src/InicioService');
const { conContextoDePrueba_, PERMISOS_API, rolAlcanza_ } = require('../src/Seguridad');
const codigo = require('../src/Código');

const DIR = path.join(__dirname, '..');
const recepciones = filas => [
  'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad',
  ...filas.map((f, i) => `ALMACEN FICTICIO;29/11/2026;REC/${f.numero || 900 + i} (1);${f.articulo || 'TOMATE FICTICIO'};${f.envase || 'CAJA FICTICIA'};${f.cajas},000;FINCA FICTICIA;LOTE-${f.numero || 900 + i};0`)
].join('\n') + '\n';
const ventas = filas => [
  'Fecha;Albarán;NombreCliente;NombreArticulo;NroEnvases;NombreEnvase',
  ...filas.map((f, i) => `29/11/2026;AVT27/${f.numero || 800 + i} (1);${f.cliente || 'CLIENTE FICTICIO'};${f.articulo || 'TOMATE FICTICIO'};${f.cajas},000;${f.envase || 'CAJA FICTICIA'}`)
].join('\n') + '\n';

function catalogo(options = {}) {
  const rules = [
    { id: 'R-SEG', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: '', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true },
    ...(options.reglas || [])
  ];
  return new CatalogoService({ config: {
    atributos: [{ nombre: 'SEGUIMIENTO', activo: true }, { nombre: 'CONFECCION', activo: true }],
    reglas: rules, catalogo: [], agrupaciones: []
  } });
}
function setup(opts = {}) {
  const env = crearEntorno();
  const cat = catalogo(opts);
  const service = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat,
    fuenteEntradas: 'RECEPCIONES',
    clientesFechaEntrega: opts.clientesFechaEntrega || []
  });
  return { env, cat, service };
}
function stock(repo) {
  return repo.getStockActual().map(x => [x.stock_key, Number(x.cajas_actuales || 0)]).sort((a, b) => a[0].localeCompare(b[0]));
}
function confirmarComoLote(service, texts, preview) {
  return service.confirmar(texts, preview.hash_lote, 'ENCARGADO FICTICIO');
}
function test(description, fn) {
  try { fn(); console.log(`  ✅ ${description}`); }
  catch (error) { console.error(`  ❌ [FAIL] ${description}\n${error.stack || error}`); process.exitCode = 1; }
}

test('1. Ventas soltadas primero se simulan tras recepciones del mismo lote', () => {
  const { env, service } = setup();
  const texts = [ventas([{ numero: 801, cajas: 25 }]), recepciones([{ numero: 901, cajas: 30 }])];
  const preview = service.previsualizar(texts);
  assert.deepStrictEqual(preview.archivos.map(x => x.tipoCsv), ['RECEPCIONES', 'VENTAS']);
  assert.deepStrictEqual(preview.archivos.map(x => x.indice), [1, 0]);
  assert.strictEqual(preview.archivos[1].preview.documentos[0].estado, 'NUEVO');
  const result = confirmarComoLote(service, texts, preview);
  assert.strictEqual(result.success, true);
  assert.strictEqual(env.repo.getMovimientos().length, 2);
  assert.strictEqual(stock(env.repo)[0][1], 5);
});

test('2. Lote y dos importaciones separadas (recepción y luego venta) producen el mismo stock', () => {
  const rec = recepciones([{ numero: 902, cajas: 40 }]);
  const ven = ventas([{ numero: 802, cajas: 16 }]);
  const a = setup();
  const prevA = a.service.previsualizar([ven, rec]);
  assert.strictEqual(confirmarComoLote(a.service, [ven, rec], prevA).success, true);
  const b = setup();
  const importService = new ImportacionService({ repository: b.env.repo, movementService: b.env.movService, catalogoService: b.cat, fuenteEntradas: 'RECEPCIONES' });
  const prevRec = importService.previsualizar(rec);
  assert.strictEqual(importService.confirmar(rec, prevRec.hash, 'ENCARGADO FICTICIO').success, true);
  const prevVen = importService.previsualizar(ven);
  assert.strictEqual(importService.confirmar(ven, prevVen.hash, 'ENCARGADO FICTICIO').success, true);
  assert.deepStrictEqual(stock(a.env.repo), stock(b.env.repo));
});

test('3. Repetir el lote no altera el stock y se informa que no hay cambios', () => {
  const { env, service } = setup();
  const texts = [recepciones([{ numero: 903, cajas: 11 }])];
  const first = service.previsualizar(texts);
  assert.strictEqual(confirmarComoLote(service, texts, first).success, true);
  const before = stock(env.repo);
  const second = service.previsualizar(texts);
  assert.strictEqual(second.resumen.hayAlgoConfirmable, false);
  assert.strictEqual(second.resumen.yaImportados.RECEPCIONES, 1);
  const repeated = confirmarComoLote(service, texts, second);
  assert.strictEqual(repeated.status, 'SIN_CAMBIOS');
  assert.deepStrictEqual(stock(env.repo), before);
});

test('4. Hash de lote distinto rechaza sin escribir', () => {
  const { env, service } = setup();
  const texts = [recepciones([{ numero: 904, cajas: 7 }])];
  const preview = service.previsualizar(texts);
  const result = service.confirmar([texts[0] + '\n'], preview.hash_lote, 'ENCARGADO FICTICIO');
  assert.strictEqual(result.status, 'HASH_LOTE_NO_COINCIDE');
  assert.strictEqual(env.repo.getMovimientos().length, 0);
  assert.strictEqual(env.repo.getDocumentos().length, 0);
});

test('5. CSV no reconocido queda señalado y no impide confirmar los reconocidos', () => {
  const { env, service } = setup();
  const texts = ['Columna;Rara\nA;B\n', recepciones([{ numero: 905, cajas: 9 }])];
  const preview = service.previsualizar(texts);
  assert.ok(preview.archivos.some(a => a.indice === 0 && a.error));
  assert.ok(preview.archivos.some(a => a.indice === 1 && a.preview));
  const result = confirmarComoLote(service, texts, preview);
  assert.strictEqual(result.success, true);
  assert.strictEqual(result.importados.length, 1);
  assert.strictEqual(env.repo.getDocumentos().length, 1);
});

test('5b. CSV de stock inicial se identifica y dirige a su pestaña sin frenar el lote', () => {
  const { service } = setup();
  const texts = ['Fecha;Proveedor;Articulo;Envase;Cajas;Kg\n29/11/2026;FINCA FICTICIA;TOMATE FICTICIO;CAJA FICTICIA;8;0\n', recepciones([{ numero: 915, cajas: 2 }])];
  const preview = service.previsualizar(texts);
  assert.ok(preview.archivos.some(a => a.tipoCsv === 'STOCK_INICIAL' && /pestaña «Stock inicial»/.test(a.error)));
  assert.ok(preview.archivos.some(a => a.tipoCsv === 'RECEPCIONES' && a.preview));
});

test('6. Las APIs nuevas exigen ENCARGADO y bloquean llamadas sin sesión', () => {
  assert.strictEqual(PERMISOS_API.apiPrevisualizarLote, 'ENCARGADO');
  assert.strictEqual(PERMISOS_API.apiConfirmarLote, 'ENCARGADO');
  assert.strictEqual(rolAlcanza_('CONSULTA', PERMISOS_API.apiPrevisualizarLote), false);
  assert.throws(() => codigo.apiPrevisualizarLote([recepciones([{ numero: 906, cajas: 1 }])], {}), /Acceso no autorizado/);
  assert.throws(() => codigo.apiConfirmarLote([], '', {}), /Acceso no autorizado/);
});

test('7. El resumen conjunto incluye confección bajo pedido y fecha de entrega', () => {
  const { service, env } = setup({
    reglas: [{
      id: 'R-CONF',
      atributo: 'CONFECCION',
      valor: 'BAJO_PEDIDO',
      prioridad: 1,
      articulo_contiene: 'FORMATO FICTICIO',
      articulo_excluye: '',
      envase_contiene: '',
      envase_excluye: '',
      activo: true,
      observaciones: JSON.stringify({ origenes: [{ articulo: 'TOMATE FICTICIO', envase: 'CAJA FICTICIA' }] })
    }],
    clientesFechaEntrega: ['CLIENTE ENTREGA FICTICIO']
  });
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'REC',
    numero: '700',
    fecha_documento: '2026-11-28',
    entidad_nombre: 'PROVEEDOR FICTICIO'
  }, [{ codigo_articulo: 'TOMATE FICTICIO', codigo_envase: 'CAJA FICTICIA', cajas: 10 }], 'test@ficticio');
  const textos = [
    ventas([
      { numero: 807, articulo: 'FORMATO FICTICIO', envase: 'CAJA FORMATO FICTICIO', cajas: 3 },
      { numero: 808, cliente: 'CLIENTE ENTREGA FICTICIO', articulo: 'TOMATE FICTICIO', cajas: 1 }
    ])
  ];
  const preview = service.previsualizar(textos);
  assert.match(preview.resumen.confeccionadoTexto, /Confeccionado para pedidos/);
  assert.match(preview.resumen.fechaEntregaTexto, /1 albarán con fecha de entrega/);
});

test('8. Treinta semillas: CSV únicos y CSV troceados/reordenados dejan el mismo stock', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let n = seed;
    const rand = max => { n = (n * 48271) % 2147483647; return n % max; };
    const nRec = 2 + rand(4);
    const recRows = Array.from({ length: nRec }, (_, i) => ({ numero: seed * 100 + i, cajas: 1 + rand(12) }));
    const disponibles = recRows.reduce((s, r) => s + r.cajas, 0);
    let restante = disponibles;
    const nVen = 1 + rand(Math.min(3, disponibles));
    const venRows = Array.from({ length: nVen }, (_, i) => {
      const maximo = restante - (nVen - i - 1);
      const cajas = 1 + rand(maximo);
      restante -= cajas;
      return { numero: seed * 100 + 50 + i, cajas };
    });
    const once = setup();
    const textOnce = [recepciones(recRows), ventas(venRows)];
    const prevOnce = once.service.previsualizar(textOnce);
    assert.strictEqual(confirmarComoLote(once.service, textOnce, prevOnce).success, true, `lote seed ${seed}`);

    const pieces = recRows.map(row => recepciones([row])).concat(venRows.map(row => ventas([row])));
    for (let i = pieces.length - 1; i > 0; i--) {
      const j = rand(i + 1); [pieces[i], pieces[j]] = [pieces[j], pieces[i]];
    }
    const split = setup();
    const prevSplit = split.service.previsualizar(pieces);
    assert.strictEqual(confirmarComoLote(split.service, pieces, prevSplit).success, true, `lote troceado seed ${seed}`);
    assert.deepStrictEqual(stock(split.env.repo), stock(once.env.repo), `stock distinto seed ${seed}`);
    assert.strictEqual(split.env.repo.getMovimientos().length, once.env.repo.getMovimientos().length, `movimientos distintos seed ${seed}`);
  }
});

test('9. Interfaz presenta una confirmación única y conserva las señales de T-046 y T-049', () => {
  const html = fs.readFileSync(path.join(DIR, 'src/ui/importar.html'), 'utf8');
  const app = fs.readFileSync(path.join(DIR, 'src/ui/app.html'), 'utf8');
  const api = fs.readFileSync(path.join(DIR, 'docs/API_PUBLICA.md'), 'utf8');
  assert.match(html, /Suelta aquí las recepciones y las ventas \(puedes soltar las dos a la vez\)/);
  assert.match(html, />Importar todo</);
  assert.match(app, /apiPrevisualizarLote/);
  assert.match(app, /apiConfirmarLote/);
  assert.match(app, /Última importación:/);
  assert.match(api, /apiPrevisualizarLote/);
  assert.match(api, /apiConfirmarLote/);
});

test('10. Inicio devuelve la hora de la última importación y señala si es de otro día', () => {
  const env = crearEntorno();
  env.repo.saveImportaciones([
    { id_importacion: 'IMP-FICTICIA', estado: 'CONFIRMADA', fecha_hora: '2026-11-28T21:00:00.000Z' }
  ]);
  const inicio = new InicioService({ repository: env.repo, reloj: () => new Date('2026-11-29T12:00:00Z') });
  const result = inicio.obtenerInicio({ hoy: '2026-11-29', sinCache: true, incluirCierre: false });
  assert.deepStrictEqual(result.ultima_importacion, {
    fecha_hora: '2026-11-28T21:00:00.000Z', fecha: '2026-11-28', hora: '22:00', otro_dia: true
  });
});

console.log('T-048: 11 pruebas completadas (incluye 30 semillas deterministas).');
