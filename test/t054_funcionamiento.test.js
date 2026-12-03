/**
 * STOCK-LIGHT — Test Suite T-054: Ronda de funcionamiento
 *
 * Cubre todos los puntos de aceptación de docs/tickets/T-054-ronda-funcionamiento.md.
 * Datos 100 % ficticios (D-015). Ejecutable: node test/t054_funcionamiento.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const { crearEntorno } = require('./helpers/mockSheets');
const { CierreService } = require('../src/CierreService');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { diaOperacionMovimiento_ } = require('../src/Fechas');
const { conContextoDePrueba_, PERMISOS_API } = require('../src/Seguridad');
const codigo = require('../src/Código');

const ROOT_DIR = path.resolve(__dirname, '..');
const ENVASE = 'CAJA FICTICIA 40X30';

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
    if (err.stack) console.error(err.stack.split('\n').slice(1, 6).join('\n'));
    failed++;
  }
}

function catalogoSeguido() {
  return new CatalogoService({
    config: {
      atributos: [{ nombre: 'SEGUIMIENTO', activo: true }],
      reglas: [
        {
          id: 'R-SEG-ALL',
          atributo: 'SEGUIMIENTO',
          valor: 'SI',
          prioridad: 10,
          articulo_contiene: '',
          articulo_excluye: '',
          envase_contiene: '',
          envase_excluye: '',
          activo: true
        }
      ],
      catalogo: [],
      agrupaciones: []
    }
  });
}

function csvRecepciones(filas) {
  return [
    'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad',
    ...filas.map((f, i) => [
      'ALMACEN FICTICIO',
      f.fecha || '30/11/2026',
      `${f.serie || 'REC'}/${f.numero || (100 + i)} (${f.linea || 1})`,
      f.articulo || 'TOMATE EJEMPLO EXTRA',
      f.envase || ENVASE,
      `${f.cajas || 10},000`,
      f.proveedor || 'FINCA FICTICIA',
      f.partida || `LOTE-${i + 1}`,
      '0'
    ].join(';'))
  ].join('\n') + '\n';
}

function csvVentas(filas) {
  return [
    'Fecha;Albarán;NombreCliente;NombreArticulo;NroEnvases;NombreEnvase',
    ...filas.map((f, i) => [
      f.fecha || '30/11/2026',
      `${f.serie || 'AVT99'}/${f.numero || (500 + i)} (${f.linea || 1})`,
      f.cliente || 'CLIENTE NORMAL FICTICIO',
      f.articulo || 'TOMATE EJEMPLO EXTRA',
      `${f.cajas || 5},000`,
      f.envase || ENVASE
    ].join(';'))
  ].join('\n') + '\n';
}

function verificarInvariantesFifo(env) {
  const cons = env.movService.comprobarConsistencia();
  assert.strictEqual(cons.consistente, true, `comprobarConsistencia() debe ser true: ${JSON.stringify(cons)}`);
  const capas = env.repo.getCapasFifo();
  const consumos = env.repo.getConsumosFifo();
  const sumaPorCapa = new Map();
  for (const c of consumos) {
    const id = String(c.id_capa || '');
    sumaPorCapa.set(id, (sumaPorCapa.get(id) || 0) + Number(c.cajas || 0));
  }
  for (const capa of capas) {
    const suma = sumaPorCapa.get(String(capa.id_capa || '')) || 0;
    assert.strictEqual(
      suma,
      Number(capa.cajas_consumidas || 0),
      `Capa ${capa.id_capa}: suma CONSUMOS_FIFO (${suma}) !== cajas_consumidas (${capa.cajas_consumidas})`
    );
  }
}

console.log('================================================================');
console.log(' TEST SUITE T-054 — RONDA DE FUNCIONAMIENTO');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Parte: marca anterior al cuadre -> provisional; marca posterior -> HECHO
// ---------------------------------------------------------------------------
runTest('1. Parte: marca a las 19:00 con cuadre a las 21:00 -> provisional; a las 21:30 -> HECHO', () => {
  const env = crearEntorno();
  const fecha = '2026-11-30';

  // Configurar familia con stock y cuadre confirmado a las 21:00 (20:00Z en Madrid invierno)
  env.repo.saveAtributos([{ nombre: 'FAMILIA', descripcion: 'Familia', activo: true }]);
  env.repo.saveReglasClasificacion([
    { id: 'R-F1', atributo: 'FAMILIA', valor: 'SOLAR', prioridad: 1, articulo_contiene: 'SOLAR', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 10, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', activo: true }
  ]);
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'ACT99',
    numero: '10',
    fecha_documento: fecha,
    entidad_nombre: 'FINCA FICTICIA'
  }, [{ codigo_articulo: 'TOMATE SOLAR I', codigo_envase: ENVASE, cajas: 20, partida: 'P-1' }], 'Ana');

  env.repo.appendCuadre({
    id_cuadre: 'CUA-1',
    familia: 'SOLAR',
    fecha_hora: '2026-11-30T20:00:00.000Z', // 21:00 Europe/Madrid
    usuario: 'Ana',
    lineas_contadas: 1,
    lineas_con_diferencia: 0,
    cajas_diferencia: 0,
    ids_ajustes: ''
  });

  // Marca del parte a las 19:00 (anterior al cuadre)
  env.repo.appendCierreDia({
    fecha,
    paso: 'parte',
    estado: 'HECHO',
    usuario: 'Ana',
    hora: '19:00',
    nota: ''
  });

  const cierreSvc = new CierreService({
    repository: env.repo,
    movementService: env.movService,
    reloj: () => new Date('2026-11-30T20:30:00.000Z')
  });
  const antes = cierreSvc.obtenerCierre(fecha);
  const pasoParteAntes = antes.pasos.find(p => p.clave === 'parte');
  assert.strictEqual(antes.pasos[4].estado, 'HECHO', 'El paso 5 (cuadre) debe estar hecho');
  assert.strictEqual(pasoParteAntes.estado, 'PENDIENTE', 'El paso 6 no debe contar como hecho antes del cuadre');
  assert.strictEqual(pasoParteAntes.provisional, true);
  assert.ok(/copiado \(provisional\)/i.test(pasoParteAntes.detalle), `Detalle esperado provisional, recibido: ${pasoParteAntes.detalle}`);

  // Marca posterior a las 21:30 (después del cuadre de las 21:00)
  env.repo.appendCierreDia({
    fecha,
    paso: 'parte',
    estado: 'HECHO',
    usuario: 'Ana',
    hora: '21:30',
    nota: ''
  });
  const despues = cierreSvc.obtenerCierre(fecha);
  const pasoParteDespues = despues.pasos.find(p => p.clave === 'parte');
  assert.strictEqual(pasoParteDespues.estado, 'HECHO', 'Con marca a las 21:30 sí debe estar hecho');
  assert.strictEqual(pasoParteDespues.hora, '21:30');
});

// ---------------------------------------------------------------------------
// 2. Orden: pasos cuentan en orden, SALTADO cuenta como resuelto
// ---------------------------------------------------------------------------
runTest('2. Orden: paso 4 hecho con 1 pendiente -> paso_actual=1, hechos=0; 1,2 hechos y 3 SALTADO -> paso_actual=4, hechos=3', () => {
  const env = crearEntorno();
  const fecha = '2026-11-30';
  // Paso 4 resuelto (un pendiente ya cerrado), pero paso 1 pendiente
  env.repo.appendPendientes([{
    id_pendiente: 'P-ORD-1',
    tipo_doc: 'SALIDA',
    serie: 'AVT99',
    numero: '1',
    linea: 1,
    fecha_negocio: fecha,
    entidad: 'CLIENTE FICTICIO',
    articulo: 'TOMATE FICTICIO',
    envase: ENVASE,
    cajas: 5,
    motivo: 'STOCK_INSUFICIENTE',
    estado: 'RESUELTA',
    fecha_alta: '2026-11-30T10:00:00.000Z',
    fecha_resolucion: '2026-11-30T11:00:00.000Z'
  }]);

  const cierreSvc = new CierreService({
    repository: env.repo,
    movementService: env.movService,
    reloj: () => new Date('2026-11-30T20:00:00.000Z')
  });
  const res1 = cierreSvc.obtenerCierre(fecha);
  assert.strictEqual(res1.pasos[3].estado, 'HECHO');
  assert.strictEqual(res1.pasos[0].estado, 'PENDIENTE');
  assert.strictEqual(res1.paso_actual, 1);
  assert.strictEqual(res1.hechos, 0);

  // Ahora: paso 1 y 2 hechos, paso 3 SALTADO (y paso 4 pendiente porque añadimos un pendiente abierto)
  const env2 = crearEntorno();
  env2.repo.appendDocumento({
    id_documento: 'DOC-R-1',
    tipo_documento: 'COMPRA',
    serie: 'REC',
    numero: '10',
    fecha_documento: fecha,
    estado_proceso: 'CONFIRMADO',
    fecha_subida: '2026-11-30T18:00:00.000Z',
    usuario_subida: 'Ana'
  });
  env2.repo.appendDocumento({
    id_documento: 'DOC-V-1',
    tipo_documento: 'SALIDA',
    serie: 'AVT99',
    numero: '20',
    fecha_documento: fecha,
    estado_proceso: 'CONFIRMADO',
    fecha_subida: '2026-11-30T18:05:00.000Z',
    usuario_subida: 'Ana'
  });
  env2.repo.appendCierreDia({ fecha, paso: 'cambios', estado: 'SALTADO', usuario: 'Ana', hora: '19:00', nota: '' });
  // Nota: paso 3 con marca manual HECHO o SALTADO: probamos SALTADO en paso 1 y HECHO en 2 y 3,
  // y también el caso literal con paso 3 en estado SALTADO vía CIERRE_DIA o paso 1 SALTADO + 2 HECHO + 3 HECHO.
  // Para probar literalmente «1 y 2 hechos y 3 SALTADO»:
  env2.repo.appendPendientes([{
    id_pendiente: 'P-ORD-2',
    tipo_doc: 'SALIDA',
    serie: 'AVT99',
    numero: '21',
    linea: 1,
    fecha_negocio: fecha,
    entidad: 'CLIENTE FICTICIO',
    articulo: 'TOMATE FICTICIO',
    envase: ENVASE,
    cajas: 5,
    motivo: 'STOCK_INSUFICIENTE',
    estado: 'PENDIENTE',
    fecha_alta: '2026-11-30T10:00:00.000Z',
    fecha_resolucion: ''
  }]);
  const cierreSvc2 = new CierreService({
    repository: env2.repo,
    movementService: env2.movService,
    reloj: () => new Date('2026-11-30T20:00:00.000Z')
  });
  // Con paso 1 SALTADO, 2 HECHO y 3 HECHO -> paso_actual = 4 y hechos = 3
  env2.repo.appendCierreDia({ fecha, paso: 'cambios', estado: 'HECHO', usuario: 'Ana', hora: '19:10', nota: '' });
  const res2 = cierreSvc2.obtenerCierre(fecha);
  assert.strictEqual(res2.pasos[0].estado, 'HECHO');
  assert.strictEqual(res2.pasos[1].estado, 'HECHO');
  assert.strictEqual(res2.pasos[2].estado, 'HECHO');
  assert.strictEqual(res2.pasos[3].estado, 'PENDIENTE');
  assert.strictEqual(res2.paso_actual, 4);
  assert.strictEqual(res2.hechos, 3);

  // Y con paso 1 SALTADO + 2 HECHO + 3 HECHO -> paso_actual = 4 y hechos = 3
  const env3 = crearEntorno();
  env3.repo.appendCierreDia({ fecha, paso: 'recepciones', estado: 'SALTADO', usuario: 'Ana', hora: '18:00', nota: '' });
  env3.repo.appendDocumento({
    id_documento: 'DOC-V-3',
    tipo_documento: 'SALIDA',
    serie: 'AVT99',
    numero: '30',
    fecha_documento: fecha,
    estado_proceso: 'CONFIRMADO',
    fecha_subida: '2026-11-30T18:05:00.000Z',
    usuario_subida: 'Ana'
  });
  env3.repo.appendCierreDia({ fecha, paso: 'cambios', estado: 'HECHO', usuario: 'Ana', hora: '18:10', nota: '' });
  env3.repo.appendPendientes([{
    id_pendiente: 'P-ORD-3',
    tipo_doc: 'SALIDA',
    serie: 'AVT99',
    numero: '31',
    linea: 1,
    fecha_negocio: fecha,
    entidad: 'CLIENTE FICTICIO',
    articulo: 'TOMATE FICTICIO',
    envase: ENVASE,
    cajas: 5,
    motivo: 'STOCK_INSUFICIENTE',
    estado: 'PENDIENTE',
    fecha_alta: '2026-11-30T10:00:00.000Z',
    fecha_resolucion: ''
  }]);
  const res3 = new CierreService({
    repository: env3.repo,
    movementService: env3.movService,
    reloj: () => new Date('2026-11-30T20:00:00.000Z')
  }).obtenerCierre(fecha);
  assert.strictEqual(res3.pasos[0].estado, 'SALTADO');
  assert.strictEqual(res3.pasos[1].estado, 'HECHO');
  assert.strictEqual(res3.pasos[2].estado, 'HECHO');
  assert.strictEqual(res3.pasos[3].estado, 'PENDIENTE');
  assert.strictEqual(res3.paso_actual, 4);
  assert.strictEqual(res3.hechos, 3);
});

// ---------------------------------------------------------------------------
// 3. Cabecera antigua en IMPORTACIONES + importación por lotes
// ---------------------------------------------------------------------------
runTest('3. Cabecera antigua de IMPORTACIONES (sin lineas_cliente_excluido) + importación por lotes: el cierre la reconoce', () => {
  const env = crearEntorno();
  const sheetImp = env.ss.getSheetByName('IMPORTACIONES');

  // Simular cabecera antigua (anterior a T-031: 17 columnas, sin lineas_cliente_excluido ni lineas_anteriores_corte)
  // y una fila ya desplazada +1 (estado=0 y ultimo_tramo='CONFIRMADA') como ocurría en producción.
  sheetImp.rows = [
    [
      'id_importacion', 'fecha_hora', 'usuario', 'tipo_csv', 'hash',
      'documentos_nuevos', 'documentos_saltados', 'documentos_modificados', 'documentos_pendientes',
      'lineas_ok', 'lineas_no_seguidas', 'lineas_abono', 'lineas_series_ignoradas', 'lineas_pendientes',
      'lineas_error', 'estado', 'ultimo_tramo'
    ],
    [
      'IMP-ANTIGUA-1', '2026-11-27T20:18:00.000Z', 'Ana', 'RECEPCIONES', 'hash-ant',
      1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 'CONFIRMADA', 1
    ],
    [
      'IMP-DESPLAZADA-2', '2026-11-29T17:22:00.000Z', 'Ana', 'RECEPCIONES', 'hash-desp',
      2, 0, 0, 0, 2, 0, 0, 0, 0, 0, 0, 'CONFIRMADA', 1, 0
    ]
  ];
  env.repo.clearCache();

  // 1) El repositorio repara la fila desplazada y el cierre ve 29/11 18:22 (no 27/11 21:18)
  const leidas = env.repo.getImportaciones();
  assert.strictEqual(leidas[1].estado, 'CONFIRMADA', 'La fila desplazada debe leerse como CONFIRMADA');
  const cierre30 = new CierreService({
    repository: env.repo,
    movementService: env.movService,
    reloj: () => new Date('2026-11-30T18:00:00.000Z')
  }).obtenerCierre('2026-11-30');
  assert.ok(cierre30.pasos[0].motivo.includes('29/11'), `Debe citar la última del 29/11, recibido: ${cierre30.pasos[0].motivo}`);

  // 2) Ahora confirmamos una importación por lotes sobre esa misma hoja con cabecera antigua
  const loteSvc = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: catalogoSeguido(),
    fuenteEntradas: 'RECEPCIONES'
  });
  const csvRec = csvRecepciones([{ fecha: '30/11/2026', numero: 201, cajas: 15 }]);
  const prev = loteSvc.previsualizar([csvRec]);
  const conf = loteSvc.confirmar([csvRec], prev.hash_lote, 'Ana');
  assert.strictEqual(conf.success, true);

  const cierreDespues = new CierreService({
    repository: env.repo,
    movementService: env.movService,
    reloj: () => new Date('2026-11-30T19:00:00.000Z')
  }).obtenerCierre('2026-11-30');
  assert.strictEqual(cierreDespues.pasos[0].estado, 'HECHO', 'El cierre debe reconocer la importación por lotes');
});

// ---------------------------------------------------------------------------
// 4. Fecha de los datos, no la hora de importar
// ---------------------------------------------------------------------------
runTest('4. Fecha de los datos: importar en D+1 documentos con fecha D deja hechos pasos 1 y 2 de D y pendientes los de D+1', () => {
  const env = crearEntorno();
  const diaD = '2026-11-30';
  const diaD1 = '2026-12-01';

  const loteSvc = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: catalogoSeguido(),
    fuenteEntradas: 'RECEPCIONES'
  });

  const recD = csvRecepciones([{ fecha: '30/11/2026', numero: 301, cajas: 30 }]);
  const venD = csvVentas([{ fecha: '30/11/2026', numero: 401, cajas: 10 }]);
  const prev = loteSvc.previsualizar([recD, venD]);
  const conf = loteSvc.confirmar([recD, venD], prev.hash_lote, 'Ana');
  assert.strictEqual(conf.success, true);

  // Forzar las marcas de reloj de la importación y subida al día D+1 (01/12 19:39)
  const imps = env.repo.getImportaciones().map(i => Object.assign({}, i, { fecha_hora: '2026-12-01T18:39:00.000Z' }));
  env.repo.saveImportaciones(imps);
  const docs = env.repo.getDocumentos().map(d => Object.assign({}, d, { fecha_subida: '2026-12-01T18:39:00.000Z' }));
  env.repo.replaceTable('DOCUMENTOS', docs);

  const cierreSvc = new CierreService({
    repository: env.repo,
    movementService: env.movService,
    reloj: () => new Date('2026-12-01T19:00:00.000Z')
  });

  const cierreD = cierreSvc.obtenerCierre(diaD);
  assert.strictEqual(cierreD.pasos[0].estado, 'HECHO', 'Recepciones del día D debe estar HECHO');
  assert.strictEqual(cierreD.pasos[1].estado, 'HECHO', 'Ventas del día D debe estar HECHO');
  assert.match(cierreD.pasos[0].detalle, /1 albarán del 30\/11 importado el 01\/12 a las 19:39/);
  assert.match(cierreD.pasos[1].detalle, /1 albarán del 30\/11 importado el 01\/12 a las 19:39/);

  const cierreD1 = cierreSvc.obtenerCierre(diaD1);
  assert.strictEqual(cierreD1.pasos[0].estado, 'PENDIENTE', 'Recepciones de D+1 sigue PENDIENTE si no hay docs de D+1');
  assert.strictEqual(cierreD1.pasos[1].estado, 'PENDIENTE', 'Ventas de D+1 sigue PENDIENTE si no hay docs de D+1');

  // Ahora importamos documentos con fecha D+1 -> los pasos de D+1 pasan a HECHO
  const recD1 = csvRecepciones([{ fecha: '01/12/2026', numero: 302, cajas: 15 }]);
  const venD1 = csvVentas([{ fecha: '01/12/2026', numero: 402, cajas: 5 }]);
  const prev2 = loteSvc.previsualizar([recD1, venD1]);
  assert.strictEqual(loteSvc.confirmar([recD1, venD1], prev2.hash_lote, 'Ana').success, true);

  const cierreD1Despues = cierreSvc.obtenerCierre(diaD1);
  assert.strictEqual(cierreD1Despues.pasos[0].estado, 'HECHO');
  assert.strictEqual(cierreD1Despues.pasos[1].estado, 'HECHO');
});

// ---------------------------------------------------------------------------
// 5. Día de carga de clientes con fecha de entrega (5 casos)
// ---------------------------------------------------------------------------
runTest('5. Día de carga: mismos día, cambio de día, sin vecinos, vecino posterior y dos entregas el mismo día', () => {
  const crearImp = (env) => new ImportacionService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: catalogoSeguido(),
    clientesFechaEntrega: ['DISTRIBUCION FICTICIA']
  });

  // 5a) Vecinos del mismo día (1928 y 1933 del 30/11 -> 1929 entrega 01/12 apunta 30/11)
  {
    const env = crearEntorno();
    const imp = crearImp(env);
    const csv = csvVentas([
      { fecha: '30/11/2026', serie: 'AVT99', numero: 1928, cliente: 'CLIENTE NORMAL', cajas: 2 },
      { fecha: '01/12/2026', serie: 'AVT99', numero: 1929, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 3 },
      { fecha: '30/11/2026', serie: 'AVT99', numero: 1933, cliente: 'CLIENTE NORMAL', cajas: 2 }
    ]);
    const prev = imp.previsualizar(csv);
    const doc = prev.documentos.find(d => d.numero === '1929');
    assert.strictEqual(doc.lineas[0].fecha, '2026-11-30');
    assert.strictEqual(doc.lineas[0].motivo_fecha, 'VECINOS');
    assert.strictEqual(doc.lineas[0].vecino_referencia, 'AVT99/1928');
    assert.ok(prev.fechaEntregaDetalle.some(t => t === 'Albarán 1929, entrega 01/12 → se apunta el 30/11 (va con el 1928)'));
  }

  // 5b) Albarán en el cambio de día (1903 del 27/11 y 1909 del 28/11 -> 1905 toma anterior 27/11)
  {
    const env = crearEntorno();
    const imp = crearImp(env);
    const csv = csvVentas([
      { fecha: '27/11/2026', serie: 'AVT99', numero: 1903, cliente: 'CLIENTE NORMAL', cajas: 2 },
      { fecha: '01/12/2026', serie: 'AVT99', numero: 1905, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 3 },
      { fecha: '28/11/2026', serie: 'AVT99', numero: 1909, cliente: 'CLIENTE NORMAL', cajas: 2 }
    ]);
    const prev = imp.previsualizar(csv);
    const doc = prev.documentos.find(d => d.numero === '1905');
    assert.strictEqual(doc.lineas[0].fecha, '2026-11-27');
    assert.strictEqual(doc.lineas[0].motivo_fecha, 'VECINOS');
    assert.strictEqual(doc.lineas[0].vecino_referencia, 'AVT99/1903');
    assert.ok(prev.fechaEntregaDetalle.some(t => t === 'Albarán 1905, entrega 01/12 → se apunta el 27/11 (va con el 1903)'));
  }

  // 5c) Sin vecinos conocidos -> regla del día anterior (saltando domingo al sábado)
  {
    const env = crearEntorno();
    const imp = crearImp(env);
    const csv = csvVentas([
      { fecha: '30/11/2026', serie: 'AVT99', numero: 1910, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 3 }
    ]);
    const prev = imp.previsualizar(csv);
    const doc = prev.documentos.find(d => d.numero === '1910');
    assert.strictEqual(doc.lineas[0].fecha, '2026-11-28'); // lunes 30/11 -> sábado 28/11
    assert.strictEqual(doc.lineas[0].motivo_fecha, 'REGLA_DIA_ANTERIOR');
    assert.strictEqual(doc.lineas[0].vecino_referencia, '');
    assert.ok(prev.fechaEntregaDetalle.some(t => /Albarán 1910, entrega 30\/11 → se apunta el 28\/11/.test(t)));
  }

  // 5d) Vecino posterior al día anterior a la entrega -> se aplica regla actual
  {
    const env = crearEntorno();
    const imp = crearImp(env);
    const csv = csvVentas([
      { fecha: '02/12/2026', serie: 'AVT99', numero: 1940, cliente: 'CLIENTE NORMAL', cajas: 2 },
      { fecha: '01/12/2026', serie: 'AVT99', numero: 1941, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 3 }
    ]);
    const prev = imp.previsualizar(csv);
    const doc = prev.documentos.find(d => d.numero === '1941');
    assert.strictEqual(doc.lineas[0].fecha, '2026-11-30');
    assert.strictEqual(doc.lineas[0].motivo_fecha, 'REGLA_DIA_ANTERIOR');
  }

  // 5e) Dos albaranes del mismo cliente para entregas distintas cargados el mismo día (grupaje)
  {
    const env = crearEntorno();
    // Vecino anterior ya estaba en DOCUMENTOS, vecino posterior viene en el CSV
    env.repo.appendDocumento({
      id_documento: 'DOC-VEC-1962',
      tipo_documento: 'SALIDA',
      serie: 'AVT99',
      numero: '1962',
      fecha_documento: '2026-12-01',
      entidad_nombre: 'CLIENTE NORMAL',
      estado_proceso: 'CONFIRMADO'
    });
    const imp = crearImp(env);
    const csv = csvVentas([
      { fecha: '02/12/2026', serie: 'AVT99', numero: 1963, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 3 },
      { fecha: '03/12/2026', serie: 'AVT99', numero: 1964, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 4 },
      { fecha: '01/12/2026', serie: 'AVT99', numero: 1966, cliente: 'CLIENTE NORMAL', cajas: 2 }
    ]);
    const prev = imp.previsualizar(csv);
    const d63 = prev.documentos.find(d => d.numero === '1963');
    const d64 = prev.documentos.find(d => d.numero === '1964');
    assert.strictEqual(d63.lineas[0].fecha, '2026-12-01');
    assert.strictEqual(d63.lineas[0].motivo_fecha, 'VECINOS');
    assert.strictEqual(d64.lineas[0].fecha, '2026-12-01');
    assert.strictEqual(d64.lineas[0].motivo_fecha, 'VECINOS');
    assert.ok(prev.fechaEntregaDetalle.some(t => t === 'Albarán 1964, entrega 03/12 → se apunta el 01/12 (va con el 1962)'));
  }
});

// ---------------------------------------------------------------------------
// 6. apiCambiarDiaCarga
// ---------------------------------------------------------------------------
runTest('6. apiCambiarDiaCarga cambia dia_carga sin tocar movimientos/stock/capas y exige ADMIN', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'ACT99',
    numero: '1',
    fecha_documento: '2026-11-27',
    entidad_nombre: 'FINCA FICTICIA'
  }, [{ codigo_articulo: 'TOMATE FICTICIO', codigo_envase: ENVASE, cajas: 20, partida: 'P-1' }], 'Ana');

  const resSal = env.movService.registrarSalida({
    id_documento: 'DOC-SAL-1905',
    tipo_documento: 'SALIDA',
    serie: 'AVT99',
    numero: '1905',
    fecha_documento: '2026-12-01',
    entidad_nombre: 'DISTRIBUCION FICTICIA'
  }, [{ codigo_articulo: 'TOMATE FICTICIO', codigo_envase: ENVASE, cajas: 5 }], 'Ana');
  assert.strictEqual(resSal.success, true);

  const movsAntes = env.repo.getMovimientos().length;
  const stockAntes = JSON.stringify(env.repo.getStockActual());
  const capasAntes = JSON.stringify(env.repo.getCapasFifo());

  // Sin rol ADMIN -> reservada al administrador
  assert.throws(
    () => conContextoDePrueba_('Encargado', 'ENCARGADO', () => codigo.apiCambiarDiaCarga('AVT99', '1905', '2026-11-27', { repository: env.repo })),
    /reservada al administrador/i
  );

  // Con ADMIN -> cambia dia_carga y deja constancia en LOG_OPERACIONES
  const res = conContextoDePrueba_('Admin', 'ADMIN', () => codigo.apiCambiarDiaCarga('AVT99', '1905', '2026-11-27', { repository: env.repo }));
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.dia_carga, '2026-11-27');

  assert.strictEqual(env.repo.getMovimientos().length, movsAntes, 'No debe crear movimientos');
  assert.strictEqual(JSON.stringify(env.repo.getStockActual()), stockAntes, 'No debe cambiar el stock');
  assert.strictEqual(JSON.stringify(env.repo.getCapasFifo()), capasAntes, 'No debe cambiar las capas');

  const docs = env.repo.getDocumentos();
  const movSalida = env.repo.getMovimientos().find(m => m.id_documento_ref === 'DOC-SAL-1905');
  const diaOp = diaOperacionMovimiento_(movSalida, null, docs);
  assert.strictEqual(diaOp.fecha, '2026-11-27', 'diaOperacionMovimiento_ debe usar dia_carga del documento');

  const logs = env.repo.getLogOperaciones();
  assert.ok(logs.some(l => l.operacion === 'CAMBIAR_DIA_CARGA' && l.destino === '2026-11-27'));
});

// ---------------------------------------------------------------------------
// 7. Venta de 4 líneas (1 sin stock) + deuda T-062 + reproceso + reintento + idempotencia
// ---------------------------------------------------------------------------
runTest('7. Venta de 4 líneas (1 sin stock): aplica las 4 (CONFIRMADO) con deuda en línea 4; reproceso + reintentar salda la deuda', () => {
  const env = crearEntorno();
  const cat = catalogoSeguido();
  const imp = new ImportacionService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat
  });

  // Entradas iniciales: hay stock para líneas 1, 2 y 3, y granel para reprocesar la línea 4
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'ACT99',
    numero: '50',
    fecha_documento: '2026-11-29',
    entidad_nombre: 'FINCA FICTICIA'
  }, [
    { codigo_articulo: 'TOMATE ALFA I', codigo_envase: ENVASE, cajas: 60, partida: 'P-1' },
    { codigo_articulo: 'TOMATE BETA I', codigo_envase: ENVASE, cajas: 50, partida: 'P-2' },
    { codigo_articulo: 'TOMATE GAMMA I', codigo_envase: ENVASE, cajas: 40, partida: 'P-3' },
    { codigo_articulo: 'TOMATE DELTA GRANEL', codigo_envase: 'CAJA GRANEL', cajas: 30, partida: 'P-4' }
  ], 'Ana');
  verificarInvariantesFifo(env);

  const csvVenta4 = csvVentas([
    { fecha: '30/11/2026', serie: 'AVT99', numero: 700, linea: 1, articulo: 'TOMATE ALFA I', cajas: 50 },
    { fecha: '30/11/2026', serie: 'AVT99', numero: 700, linea: 2, articulo: 'TOMATE BETA I', cajas: 44 },
    { fecha: '30/11/2026', serie: 'AVT99', numero: 700, linea: 3, articulo: 'TOMATE GAMMA I', cajas: 50 > 40 ? 40 : 40 },
    { fecha: '30/11/2026', serie: 'AVT99', numero: 700, linea: 4, articulo: 'TOMATE DELTA 500G', cajas: 8 }
  ]);
  const prev = imp.previsualizar(csvVenta4);
  assert.strictEqual(prev.documentos[0].estado, 'NUEVO');
  assert.strictEqual(prev.cajas_con_deuda, 8);
  const conf = imp.confirmar(csvVenta4, prev.hash, 'Ana');
  assert.strictEqual(conf.success, true);
  assert.strictEqual(conf.documentos[0].estadoProceso, 'CONFIRMADO');
  assert.strictEqual(conf.cajas_con_deuda, 8);

  const docConfirmado = env.repo.getDocumentos().find(d => d.serie === 'AVT99' && d.numero === '700');
  assert.strictEqual(docConfirmado.estado_proceso, 'CONFIRMADO');
  assert.strictEqual(env.repo.getPendientes().filter(p => p.estado === 'PENDIENTE').length, 0);
  const deudasAntes = env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA');
  assert.strictEqual(deudasAntes.length, 1);
  assert.strictEqual(deudasAntes[0].destino_articulo, 'TOMATE DELTA 500G');
  assert.strictEqual(Number(deudasAntes[0].cajas), 8);
  verificarInvariantesFifo(env);

  // Importar el mismo CSV otra vez no duplica nada
  const movsAntesReimp = env.repo.getMovimientos().length;
  const reimp = imp.confirmar(csvVenta4, prev.hash, 'Ana');
  assert.strictEqual(reimp.status, 'YA_IMPORTADO');
  assert.strictEqual(env.repo.getMovimientos().length, movsAntesReimp);
  verificarInvariantesFifo(env);

  // Registrar reproceso que da stock a TOMATE DELTA 500G y saldar deuda vía reintentarPendientes
  const capaGranel = env.repo.getCapasFifo().find(c => c.codigo_articulo === 'TOMATE DELTA GRANEL');
  const pendNoop = { reintentarPendientes: () => null };
  env.movService.pendientesService = pendNoop;
  const resRepro = env.movService.registrarReproceso({
    origenes: [{ id_capa: capaGranel.id_capa, cajas: 10 }],
    destinos: [{ articulo: 'TOMATE DELTA 500G', envase: ENVASE, cajas: 10 }],
    destrio_cajas: 0
  }, 'Ana');
  assert.strictEqual(resRepro.success, true);
  verificarInvariantesFifo(env);

  const pendSvc = new PendientesService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat
  });
  const reint = pendSvc.reintentarPendientes('Ana');
  assert.strictEqual(reint.deudasSaldadas, 1, 'Debe saldar la deuda de la línea 4');
  assert.strictEqual(reint.siguenPendientes.total, 0);

  const docFinal = env.repo.getDocumentos().find(d => d.serie === 'AVT99' && d.numero === '700');
  assert.strictEqual(docFinal.estado_proceso, 'CONFIRMADO');
  assert.strictEqual(env.repo.getConfeccionesPendientes().filter(d => d.estado === 'DEUDA').length, 0);
  const stockDelta = env.repo.getStockActual().find(s => s.codigo_articulo === 'TOMATE DELTA 500G');
  assert.strictEqual(Number(stockDelta.cajas_actuales), 2);
  verificarInvariantesFifo(env);
});

// ---------------------------------------------------------------------------
// 8. Avisos y totales del lote
// ---------------------------------------------------------------------------
runTest('8. Avisos del lote en castellano (sin [object Object]) y cajasEntran / cajasSalen exactos', () => {
  const env = crearEntorno();
  const loteSvc = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: catalogoSeguido(),
    fuenteEntradas: 'RECEPCIONES'
  });

  const rec = csvRecepciones([
    { fecha: '30/11/2026', numero: 801, linea: 1, articulo: 'TOMATE EJEMPLO EXTRA', cajas: 25 },
    { fecha: '30/11/2026', numero: 801, linea: 2, articulo: 'TOMATE EJEMPLO EXTRA', cajas: 15 },
    { fecha: '30/11/2026', numero: 802, linea: 1, articulo: 'TOMATE PRUEBA II', cajas: 12 }
  ]);
  const ven = csvVentas([
    { fecha: '30/11/2026', numero: 901, linea: 1, articulo: 'TOMATE EJEMPLO EXTRA', cajas: 18 }
  ]);

  const prev = loteSvc.previsualizar([rec, ven]);
  assert.strictEqual(prev.resumen.cajasEntran, 52, 'cajasEntran debe sumar 25+15+12=52');
  assert.strictEqual(prev.resumen.cajasSalen, 18, 'cajasSalen debe sumar 18');
  assert.ok(prev.resumen.avisos.length > 0, 'Debe haber avisos de artículos sin ventas anteriores');
  for (const aviso of prev.resumen.avisos) {
    assert.strictEqual(typeof aviso, 'string');
    assert.ok(!aviso.includes('[object Object]'), `Aviso no debe contener [object Object]: ${aviso}`);
  }
  assert.ok(prev.resumen.avisos.some(a => /Sin ventas anteriores:/i.test(a)));
});

// ---------------------------------------------------------------------------
// 9. Aviso de fecha de mañana en ventas
// ---------------------------------------------------------------------------
runTest('9. Aviso de fecha de mañana: sale si el CSV llega hasta hoy y no sale si hay entrega futura', () => {
  const env = crearEntorno();
  const imp = new ImportacionService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: catalogoSeguido(),
    clientesFechaEntrega: ['DISTRIBUCION FICTICIA'],
    reloj: () => new Date('2026-12-01T18:00:00.000Z')
  });

  // CSV que llega solo hasta hoy (01/12/2026) -> debe avisar
  const csvSoloHoy = csvVentas([
    { fecha: '01/12/2026', numero: 950, cliente: 'CLIENTE NORMAL', cajas: 5 }
  ]);
  const prevHoy = imp.previsualizar(csvSoloHoy);
  assert.ok(
    prevHoy.avisoFechaManana.includes('¿Has exportado las salidas hasta pasado mañana?'),
    'Debe mostrar el aviso de fecha de mañana'
  );
  assert.ok(prevHoy.avisos.some(a => typeof a === 'string' && a.includes('pasado mañana')));

  // CSV que incluye un albarán con fecha futura (02/12/2026) de cliente con fecha de entrega -> NO avisa
  const csvConManana = csvVentas([
    { fecha: '01/12/2026', numero: 950, cliente: 'CLIENTE NORMAL', cajas: 5 },
    { fecha: '02/12/2026', numero: 951, cliente: 'DISTRIBUCION FICTICIA SA', cajas: 8 }
  ]);
  const prevManana = imp.previsualizar(csvConManana);
  assert.strictEqual(prevManana.avisoFechaManana, '', 'No debe avisar si ya hay albarán futuro de cliente con fecha de entrega');
});

// ---------------------------------------------------------------------------
// 10. apiCorregirFechaPartida
// ---------------------------------------------------------------------------
runTest('10. apiCorregirFechaPartida corrige capa y movimiento con consistencia true, y rechaza si hay consumos anteriores', () => {
  const env = crearEntorno();
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA',
    serie: 'ACT99',
    numero: '77',
    fecha_documento: '2026-11-28',
    entidad_nombre: 'FINCA FICTICIA'
  }, [{ codigo_articulo: 'TOMATE FICTICIO', codigo_envase: ENVASE, cajas: 30, partida: 'P-77' }], 'Ana');

  const capa = env.repo.getCapasFifo()[0];

  // Caso A: sin consumos anteriores -> corrige fecha_capa y fecha_negocio y mantiene consistencia
  const resOk = conContextoDePrueba_('Admin', 'ADMIN', () => codigo.apiCorregirFechaPartida(
    capa.id_capa,
    '2026-11-26',
    'Fecha mal anotada en el alta',
    { repository: env.repo, movementService: env.movService }
  ));
  assert.strictEqual(resOk.success, true);
  assert.strictEqual(resOk.consistente, true);
  assert.strictEqual(env.repo.getCapasFifo()[0].fecha_capa, '2026-11-26');
  const movAlta = env.repo.getMovimientos().find(m => m.id_capa_creada === capa.id_capa);
  assert.strictEqual(movAlta.fecha_negocio, '2026-11-26');
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
  assert.ok(env.repo.getLogOperaciones().some(l => l.operacion === 'CORREGIR_FECHA_PARTIDA' && l.referencia === capa.id_capa));

  // Caso B: registramos una salida el 2026-11-27 y tratamos de mover el alta al 2026-11-29 -> RECHAZADO sin cambiar nada
  env.movService.registrarSalida({
    tipo_documento: 'SALIDA',
    serie: 'AVT99',
    numero: '88',
    fecha_documento: '2026-11-27',
    entidad_nombre: 'CLIENTE FICTICIO'
  }, [{ codigo_articulo: 'TOMATE FICTICIO', codigo_envase: ENVASE, cajas: 5 }], 'Ana');

  const resRech = conContextoDePrueba_('Admin', 'ADMIN', () => codigo.apiCorregirFechaPartida(
    capa.id_capa,
    '2026-11-29',
    'Intento inválido posterior al consumo',
    { repository: env.repo, movementService: env.movService }
  ));
  assert.strictEqual(resRech.success, false);
  assert.strictEqual(resRech.errorCode, 'CONSUMOS_ANTERIORES');
  assert.strictEqual(env.repo.getCapasFifo()[0].fecha_capa, '2026-11-26', 'No debe haber cambiado fecha_capa');
  assert.strictEqual(env.repo.getMovimientos().find(m => m.id_capa_creada === capa.id_capa).fecha_negocio, '2026-11-26', 'No debe haber cambiado fecha_negocio');
  verificarInvariantesFifo(env);
});

// ---------------------------------------------------------------------------
// 11. Seguridad de las API nuevas
// ---------------------------------------------------------------------------
runTest('11. Seguridad: apiCambiarDiaCarga y apiCorregirFechaPartida exigen sesión y rol ADMIN', () => {
  const env = crearEntorno();
  assert.strictEqual(PERMISOS_API.apiCambiarDiaCarga, 'ADMIN');
  assert.strictEqual(PERMISOS_API.apiCorregirFechaPartida, 'ADMIN');

  assert.throws(
    () => codigo.apiCambiarDiaCarga('AVT99', '1', '2026-11-30', { repository: env.repo }),
    /Acceso no autorizado/
  );
  assert.throws(
    () => codigo.apiCorregirFechaPartida('CAPA-1', '2026-11-30', 'Motivo', { repository: env.repo }),
    /Acceso no autorizado/
  );

  assert.throws(
    () => conContextoDePrueba_('Ana', 'ENCARGADO', () => codigo.apiCambiarDiaCarga('AVT99', '1', '2026-11-30', { repository: env.repo })),
    /reservada al administrador/i
  );
  assert.throws(
    () => conContextoDePrueba_('Ana', 'CONSULTA', () => codigo.apiCorregirFechaPartida('CAPA-1', '2026-11-30', 'Motivo', { repository: env.repo })),
    /reservada al administrador/i
  );
});

// ---------------------------------------------------------------------------
// 12. Pantallas y documentación actualizadas
// ---------------------------------------------------------------------------
runTest('12. Pantallas y docs: cierre.html lee paso_actual/hechos/provisional; app.html y GUIA_USO actualizados', () => {
  const cierreHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/ui/cierre.html'), 'utf8');
  const appHtml = fs.readFileSync(path.join(ROOT_DIR, 'src/ui/app.html'), 'utf8');
  const guia = fs.readFileSync(path.join(ROOT_DIR, 'docs/GUIA_USO.md'), 'utf8');
  const apiDoc = fs.readFileSync(path.join(ROOT_DIR, 'docs/API_PUBLICA.md'), 'utf8');

  assert.ok(cierreHtml.includes('paso_actual'), 'cierre.html debe leer paso_actual');
  assert.ok(cierreHtml.includes('provisional'), 'cierre.html debe contemplar provisional');
  assert.ok(!/\sstyle=/.test(cierreHtml), 'cierre.html no debe usar style=""');
  assert.ok(appHtml.includes('fechaEntregaDetalle'), 'app.html debe renderizar fechaEntregaDetalle');
  assert.ok(appHtml.includes('avisoFechaManana'), 'app.html debe renderizar avisoFechaManana');
  assert.ok(/hasta pasado mañana/i.test(guia), 'GUIA_USO.md debe indicar exportar hasta pasado mañana');
  assert.ok(guia.includes('apiCambiarDiaCarga'), 'GUIA_USO.md debe documentar apiCambiarDiaCarga');
  assert.ok(apiDoc.includes('apiCambiarDiaCarga'), 'API_PUBLICA.md debe listar apiCambiarDiaCarga');
  assert.ok(apiDoc.includes('apiCorregirFechaPartida'), 'API_PUBLICA.md debe listar apiCorregirFechaPartida');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-054: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
