/**
 * STOCK-LIGHT — Test Suite T-079: Avisos de artículos nuevos
 *
 * Cubre todos los puntos de aceptación de docs/tickets/T-079-avisos-articulos-nuevos.md:
 * 1. Venta sin entrada previa -> sugerencia ofrece las 3 opciones sin ninguna marcada;
 *    «Falta la recepción en Hispatec» deja seguido al artículo, sin receta ni bajo pedido,
 *    con deuda abierta y mensaje esperado; al importar luego la recepción la deuda se salda.
 * 2. Artículo nuevo que aparece primero en recepciones -> alta devuelve aviso de plantilla
 *    de salidas y Resumen de la noche del día muestra la línea ámbar (no al día siguiente).
 * 3. Autoauditoría -> artículo seguido >= 7 días con entradas en 7 días, 0 salidas y stock
 *    creciendo -> ÁMBAR; con alguna salida -> sin aviso; < 7 días de historia -> sin aviso.
 * 4. Seguridad sin sesión -> «Acceso no autorizado».
 * 5. UI estática/VM de las 3 opciones en app.html y línea ámbar en Resumen de la noche.
 *
 * Ejecutable: node test/t079_avisos_articulos.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const codigo = require('../src/Código');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { AuditoriaService, enviarCorreoAuditoria_ } = require('../src/AuditoriaService');
const { ResumenNocheService } = require('../src/ResumenNocheService');
const { conContextoDePrueba_ } = require('../src/Seguridad');
const { crearEntorno } = require('./helpers/mockSheets');

const ROOT_DIR = path.resolve(__dirname, '..');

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

const recepcionesCsv = (filas) => [
  'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad',
  ...filas.map((f, i) => [
    'ALMACEN FICTICIO',
    f.fecha || '10/12/2026',
    `REC/${f.numero || 21960 + i} (1)`,
    f.articulo || 'TOMATE NUEVO PRUEBA',
    f.envase || 'CAJA FICTICIA',
    `${f.cajas},000`,
    f.proveedor || 'FINCA FICTICIA',
    f.partida || `LOTE-${f.numero || 21960 + i}`,
    '0'
  ].join(';'))
].join('\n') + '\n';

const ventasCsv = (filas) => [
  'Fecha;RefAV;Numero;Albarán;NombreCliente;NombreArticulo;NroEnvases;Cantidad;Piezas;PesoNetoEnviado;NombreEnvase;NroPalets;Palet',
  ...filas.map((f, i) => [
    f.fecha || '10/12/2026',
    `REF-${f.numero || 3000 + i}`,
    String(f.numero || 3000 + i),
    `${f.serie || 'AVT27'}/${f.numero || 3000 + i} (${f.linea || 1})`,
    f.cliente || 'CLIENTE FICTICIO',
    f.articulo || 'TOMATE SIN ENTRADA',
    `${f.cajas},000`,
    String(f.cajas),
    '72,000',
    '60,000',
    f.envase || 'CAJA FICTICIA',
    '0',
    ''
  ].join(';'))
].join('\n') + '\n';

function crearSetup(fechaIso = '2026-12-10T18:00:00Z') {
  const env = crearEntorno({ conRepo: true, conLibro: true, conLock: true });
  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', activo: true },
    { nombre: 'FAMILIA', activo: true },
    { nombre: 'CONFECCION', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'VARIEDAD PRUEBA', filtro: 'FAMILIA=PRUEBA', color: '#4FA37C', dias_aviso: 4, activo: true }
  ]);
  const reloj = () => new Date(fechaIso);
  const cat = new CatalogoService({ repository: env.repo });
  const lote = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat,
    lockService: env.lockService,
    fuenteEntradas: 'RECEPCIONES',
    reloj
  });
  return { env, cat, lote, reloj };
}

console.log('================================================================');
console.log(' TEST SUITE T-079 — AVISOS DE ARTÍCULOS NUEVOS');
console.log('================================================================\n');

runTest('1. Venta sin entrada previa: 3 opciones, «Falta la recepción» crea deuda y al importar recepción se salda', () => {
  const { env, cat, lote, reloj } = crearSetup('2026-12-10T18:00:00Z');
  const art = 'TOMATE SIN ENTRADA';
  const envase = 'CAJA FICTICIA';

  const csvVenta = ventasCsv([{ fecha: '10/12/2026', serie: 'AVT27', numero: 3001, articulo: art, envase, cajas: 15 }]);
  const prev = lote.previsualizar([csvVenta]);
  const conf = lote.confirmar([csvVenta], prev.hash_lote, 'enc@test');
  assert.strictEqual(conf.success, true);

  const sug = conContextoDePrueba_('Enc Test', 'ENCARGADO', () => codigo.apiSugerirAltaProducto(art, envase, { repository: env.repo, catalogoService: cat }));
  assert.strictEqual(sug.nunca_entro, true, 'Debe detectar nunca_entro');
  assert.strictEqual(sug.primera_aparicion_recepcion, false, 'Su primera aparición es salida, no recepción');
  assert.strictEqual(sug.aviso_plantilla, '', 'No debe emitir aviso de plantilla de salidas');
  assert.ok(Array.isArray(sug.opciones_sin_entrada) && sug.opciones_sin_entrada.length === 3, 'Debe ofrecer exactamente 3 opciones');
  const ids = sug.opciones_sin_entrada.map(o => o.id);
  assert.deepStrictEqual(ids, ['RECETA', 'BAJO_PEDIDO', 'FALTA_RECEPCION']);

  // Elegir «Falta la recepción en Hispatec»
  const resDec = conContextoDePrueba_('Enc Test', 'ENCARGADO', () => codigo.apiDecidirSeguimiento(
    art,
    envase,
    'SEGUIR',
    {
      familia: 'VARIEDAD PRUEBA',
      tipo: 'Sin entrada',
      falta_recepcion: true,
      opcion_nunca_entro: 'FALTA_RECEPCION'
    },
    { repository: env.repo, lockService: env.lockService, movementService: env.movService, catalogoService: cat }
  ));

  assert.strictEqual(resDec.success, true);
  assert.strictEqual(resDec.falta_recepcion, true);
  assert.strictEqual(resDec.mensaje_confirmacion, 'Queda en espera de la entrada; se cubre sola cuando pases la recepción');
  assert.strictEqual(resDec.aviso_plantilla, '');

  // Queda seguido, sin receta, sin regla BAJO_PEDIDO y con deuda abierta de 15 cajas
  assert.strictEqual(cat.esCombinacionSeguida(art, envase), 'SEGUIDA');
  assert.strictEqual(env.repo.getRecetas().length, 0);
  const reglasBp = env.repo.getReglasClasificacion().filter(r => String(r.valor || '').toUpperCase() === 'BAJO_PEDIDO');
  assert.strictEqual(reglasBp.length, 0, 'No debe crear regla BAJO_PEDIDO');
  const deudasAntes = env.repo.getConfeccionesPendientes().filter(d => String(d.estado || '').toUpperCase() === 'DEUDA');
  assert.strictEqual(deudasAntes.length, 1);
  assert.strictEqual(Number(deudasAntes[0].cajas), 15);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);

  // Al importar después la recepción de 20 cajas, la deuda se salda sola y sobran 5 cajas
  const csvRec = recepcionesCsv([{ fecha: '10/12/2026', numero: 21980, articulo: art, envase, cajas: 20 }]);
  const prevRec = lote.previsualizar([csvRec]);
  const confRec = lote.confirmar([csvRec], prevRec.hash_lote, 'enc@test');
  assert.strictEqual(confRec.success, true);

  const deudasDespues = env.repo.getConfeccionesPendientes();
  assert.strictEqual(deudasDespues.filter(d => d.estado === 'DEUDA').length, 0, 'No deben quedar deudas abiertas');
  assert.strictEqual(deudasDespues.filter(d => d.estado === 'SALDADA').length, 1, 'La deuda debe quedar SALDADA');
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

runTest('2. Artículo nuevo en recepciones: alta devuelve aviso de plantilla y Resumen de la noche lo muestra ese día (no al siguiente)', () => {
  const fechaHoy = '2026-12-10';
  const fechaManana = '2026-12-11';
  const { env, cat, lote, reloj } = crearSetup(`${fechaHoy}T19:00:00Z`);
  const art = 'TOMATE NUEVO PRUEBA';
  const envase = 'CAJA FICTICIA';

  const csvRec = recepcionesCsv([{ fecha: '10/12/2026', numero: 22001, articulo: art, envase, cajas: 30 }]);
  const prevRec = lote.previsualizar([csvRec]);
  lote.confirmar([csvRec], prevRec.hash_lote, 'enc@test');

  const sug = conContextoDePrueba_('Enc Test', 'ENCARGADO', () => codigo.apiSugerirAltaProducto(art, envase, { repository: env.repo, catalogoService: cat }));
  assert.strictEqual(sug.primera_aparicion_recepcion, true);
  assert.strictEqual(sug.aviso_plantilla, 'Añádelo también a la plantilla del informe de salidas de Hispatec; si no, sus ventas no llegarán a la app');

  // Asegurar que la resolución en PENDIENTES y LOG_OPERACIONES usa fecha de hoy (10/12/2026)
  const realNow = Date.now;
  const origToIso = Date.prototype.toISOString;
  const fakeDate = new Date(`${fechaHoy}T19:05:00Z`);
  let resDec;
  const OrigDate = Date;
  global.Date = class extends OrigDate {
    constructor(...args) {
      if (args.length === 0) return new OrigDate(fakeDate.getTime());
      return new OrigDate(...args);
    }
    static now() { return fakeDate.getTime(); }
  };
  try {
    resDec = conContextoDePrueba_('Enc Test', 'ENCARGADO', () => codigo.apiDecidirSeguimiento(
      art,
      envase,
      'SEGUIR',
      { familia: 'VARIEDAD PRUEBA', tipo: 'Nuevo Prueba' },
      { repository: env.repo, lockService: env.lockService, movementService: env.movService, catalogoService: cat }
    ));
  } finally {
    global.Date = OrigDate;
  }

  assert.strictEqual(resDec.primera_aparicion_recepcion, true);
  assert.strictEqual(resDec.aviso_plantilla, 'Añádelo también a la plantilla del informe de salidas de Hispatec; si no, sus ventas no llegarán a la app');
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);

  const rnHoy = new ResumenNocheService({ repository: env.repo, catalogoService: cat, reloj }).resumen(fechaHoy, { sinCache: true });
  assert.strictEqual(rnHoy.estado, 'CON_AVISOS');
  const avisosPlan = (rnHoy.avisos && rnHoy.avisos.plantilla_salidas) || [];
  assert.strictEqual(avisosPlan.length, 1, 'Debe haber 1 línea de aviso plantilla en Resumen de la noche');
  assert.strictEqual(avisosPlan[0].texto, 'Nuevo: Nuevo Prueba. Comprueba que está en la plantilla de salidas');

  // Al día siguiente ya NO aparece
  const rnManana = new ResumenNocheService({ repository: env.repo, catalogoService: cat, reloj: () => new Date(`${fechaManana}T19:00:00Z`) }).resumen(fechaManana, { sinCache: true });
  const avisosManana = (rnManana.avisos && rnManana.avisos.plantilla_salidas) || [];
  assert.strictEqual(avisosManana.length, 0, 'El aviso solo debe salir el día del alta');
});

runTest('3. Autoauditoría: entra y no sale desde hace 7 días con stock creciendo -> AMBAR; con salida o <7 días -> sin aviso', () => {
  const env = crearEntorno({ conRepo: true, conLibro: true, conLock: true });
  env.repo.saveAtributos([{ nombre: 'SEGUIMIENTO', activo: true }]);
  env.repo.saveReglasClasificacion([
    { id: 'R-SEG', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE', valor: 'SI', activo: true },
    { id: 'R-NOSEG', prioridad: 0, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE NO SEGUIDO', valor: 'NO', activo: true }
  ]);
  const reloj = () => new Date('2026-12-10T22:30:00Z');

  // A) TOMATE PARADO: entra 01/12 (50) y 06/12 (30), 0 salidas en últimos 7 días, historia >= 7 días -> AMBAR
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9001',
    fecha_documento: '2026-12-01', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE PARADO TEST', codigo_envase: 'CAJA FICTICIA', cajas: 50 }], 'Ana');
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9002',
    fecha_documento: '2026-12-06', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE PARADO TEST', codigo_envase: 'CAJA FICTICIA', cajas: 30 }], 'Ana');

  // B) TOMATE ACTIVO: entra 01/12 (40) y 06/12 (20), y sale 08/12 (5) -> SIN AVISO
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9003',
    fecha_documento: '2026-12-01', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE ACTIVO TEST', codigo_envase: 'CAJA FICTICIA', cajas: 40 }], 'Ana');
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9004',
    fecha_documento: '2026-12-06', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE ACTIVO TEST', codigo_envase: 'CAJA FICTICIA', cajas: 20 }], 'Ana');
  env.movService.registrarSalida({
    tipo_documento: 'SALIDA', serie: 'AVT27', numero: '9010',
    fecha_documento: '2026-12-08', entidad_nombre: 'CLIENTE B'
  }, [{ codigo_articulo: 'TOMATE ACTIVO TEST', codigo_envase: 'CAJA FICTICIA', cajas: 5 }], 'Ana');

  // C) TOMATE RECIENTE: entra solo el 05/12 (5 días de historia < 7) -> SIN AVISO
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9005',
    fecha_documento: '2026-12-05', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE RECIENTE TEST', codigo_envase: 'CAJA FICTICIA', cajas: 25 }], 'Ana');

  // D) TOMATE GRANEL RECETA: entra 01/12 (40) y 06/12 (30), sin ventas, pero consumido por receta (A_CONFECCION) con stock creciente -> SIN AVISO
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9006',
    fecha_documento: '2026-12-01', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE GRANEL RECETA', codigo_envase: 'GRANEL', cajas: 40 }], 'Ana');
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9007',
    fecha_documento: '2026-12-06', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE GRANEL RECETA', codigo_envase: 'GRANEL', cajas: 30 }], 'Ana');
  env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE GRANEL RECETA', codigo_envase: 'GRANEL',
    cajas: 10, signo: -1, motivo: 'A_CONFECCION', fecha_negocio: '2026-12-08'
  }, 'Ana');

  // E) TOMATE SOLO RECUENTO: entra 01/12 (40) y 06/12 (30), solo ajuste RECUENTO negativo (5) -> CON AVISO
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9008',
    fecha_documento: '2026-12-01', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE SOLO RECUENTO', codigo_envase: 'CAJA FICTICIA', cajas: 40 }], 'Ana');
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT27', numero: '9009',
    fecha_documento: '2026-12-06', entidad_nombre: 'FINCA A'
  }, [{ codigo_articulo: 'TOMATE SOLO RECUENTO', codigo_envase: 'CAJA FICTICIA', cajas: 30 }], 'Ana');
  env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE SOLO RECUENTO', codigo_envase: 'CAJA FICTICIA',
    cajas: 5, signo: -1, motivo: 'RECUENTO', fecha_negocio: '2026-12-08'
  }, 'Ana');

  // Registrar importación de ventas reciente para que A6 no interfiera
  env.repo.appendImportaciones([{
    id_importacion: 'IMP-V-HOY', fecha_hora: '2026-12-10T20:00:00Z',
    tipo_csv: 'VENTAS', estado: 'CONFIRMADA'
  }]);

  const res = new AuditoriaService({ repository: env.repo, movementService: env.movService, reloj }).auditar('2026-12-10');
  assert.strictEqual(res.comprobaciones.length, 11, 'Mantiene 11 comprobaciones base para compatibilidad T-068');
  assert.strictEqual(res.estado, 'AMBAR');
  assert.ok(res.ambares >= 1);

  const a7 = (res.avisos_adicionales || []).find(c => c.id === 'A7_ENTRA_SIN_SALIR');
  assert.ok(a7 && a7.estado === 'FALLO', 'A7_ENTRA_SIN_SALIR debe estar en FALLO');
  assert.ok(a7.detalle.includes('Parado Test: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?'), a7.detalle);
  assert.ok(a7.detalle.includes('Solo Recuento: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?'), `RECUENTO negativo no cuenta como salida: ${a7.detalle}`);
  assert.ok(!a7.detalle.includes('Activo Test'), 'Artículo con salida no debe avisarse');
  assert.ok(!a7.detalle.includes('Reciente Test'), 'Artículo con < 7 días de historia no debe avisarse');
  assert.ok(!a7.detalle.includes('Granel Receta'), 'Artículo consumido por A_CONFECCION no debe avisarse');

  // Correo de la mañana incluye A7_ENTRA_SIN_SALIR
  const enviados = [];
  const props = { getProperty: k => (k === 'AUDITORIA_DESTINATARIOS' ? 'dir@test.com' : '') };
  const mailApp = { sendEmail: msg => enviados.push(msg) };
  const resMail = enviarCorreoAuditoria_({ repository: env.repo, propertiesService: props, mailApp, reloj });
  assert.strictEqual(resMail.enviado, true);
  assert.ok(enviados[0].body.includes('Parado Test: entra pero no sale desde hace 7 días'));
});

runTest('4. Seguridad: APIs implicadas sin sesión devuelven «Acceso no autorizado»', () => {
  const { env } = crearSetup();
  assert.throws(() => codigo.apiSugerirAltaProducto('TOMATE X', 'CAJA', { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => codigo.apiDecidirSeguimiento('TOMATE X', 'CAJA', 'SEGUIR', '', { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => codigo.apiResumenNoche('2026-12-10', { repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => codigo.apiAuditarAhora({ repository: env.repo }), /Acceso no autorizado/);
  assert.throws(() => codigo.apiUltimaAuditoria({ repository: env.repo }), /Acceso no autorizado/);
});

runTest('5. UI en app.html: 3 opciones sin marcar por defecto, mensaje confirmación y Resumen de la noche ámbar', () => {
  const appHtml = fs.readFileSync(path.join(ROOT_DIR, 'src', 'ui', 'app.html'), 'utf8');
  assert.ok(appHtml.includes('Falta la recepción en Hispatec'), 'Debe mostrar la tercera opción');
  assert.ok(appHtml.includes('Queda en espera de la entrada; se cubre sola cuando pases la recepción'), 'Debe incluir el texto de confirmación');
  assert.ok(appHtml.includes('name="origenNuncaEntro"'), 'Las tres opciones usan radios sin marcar');
  const radiosTags = appHtml.match(/<input type="radio" name="origenNuncaEntro"[^>]*>/g) || [];
  assert.strictEqual(radiosTags.length, 3, 'Debe haber exactamente 3 radios origenNuncaEntro');
  assert.ok(radiosTags.every(t => !/\bchecked\b/i.test(t)), 'Ninguna opción debe venir marcada por defecto');
  assert.ok(appHtml.includes('Añádelo también a la plantilla del informe de salidas de Hispatec'), 'Alta debe mostrar aviso de plantilla');
  assert.ok(appHtml.includes('instalarAvisosPlantillaResumen'), 'Debe instalar wrapper de Resumen de la noche');

  // Probar renderResumenNocheHtml junto con cierre.html + wrapper de app.html en VM
  const comunJs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'ui', 'comun.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const cierreJs = fs.readFileSync(path.join(ROOT_DIR, 'src', 'ui', 'cierre.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const matchFn = appHtml.match(/function instalarAvisosPlantillaResumen\(\)\s*\{[\s\S]*?\n    \}/);
  assert.ok(matchFn, 'Debe existir instalarAvisosPlantillaResumen');

  const win = { addEventListener() {} };
  const doc = { getElementById: () => null, querySelectorAll: () => [], addEventListener() {} };
  const sb = { window: win, document: doc, Date, Math, Number, String, Object, Array, Set, Map, JSON };
  vm.createContext(sb);
  vm.runInContext(comunJs, sb);
  vm.runInContext(cierreJs, sb);
  vm.runInContext(`const esc = window.SLComun.esc; const nombreLegible = window.SLComun.nombreLegible; ${matchFn[0]}; instalarAvisosPlantillaResumen();`, sb);

  const html = win.SLCierre.renderResumenNocheHtml({
    fecha: '2026-12-10',
    estado: 'CON_AVISOS',
    recuentos: { total_avisos: 1 },
    importado: {},
    deducido: [],
    deudas: { abiertas: [], saldadas_hoy: [] },
    avisos: {
      modificados_erp: [],
      partidas_viejas: [],
      catalogo_pendiente: [],
      plantilla_salidas: [
        { articulo: 'TOMATE NUEVO PRUEBA', texto: 'Nuevo: Tomate Nuevo Prueba. Comprueba que está en la plantilla de salidas' }
      ]
    },
    auditoria: {
      estado: 'VERDE',
      hora: '23:30',
      comprobaciones: [],
      avisos_adicionales: [
        { id: 'A7_ENTRA_SIN_SALIR', nivel: 'AMBAR', estado: 'FALLO', titulo: 'Entra sin salir 7d', detalle: 'Tomate Parado: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?' }
      ]
    }
  });
  assert.ok(html.includes('Nuevo: Tomate Nuevo Prueba. Comprueba que está en la plantilla de salidas'));
  assert.ok(html.includes('Tomate Parado: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?'));
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-079: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================');
process.exit(failed > 0 ? 1 : 0);
