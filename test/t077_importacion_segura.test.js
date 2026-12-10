/**
 * STOCK-LIGHT — Test Suite T-077: Importación a prueba de errores
 *
 * Cubre todos los puntos de aceptación de docs/tickets/T-077-importacion-segura.md:
 * 1. Documento incompleto (SALIDA subconjunto estricto) -> FALTA_EN_INFORME, sin pendiente ni versión,
 *    aviso «1 de 5», stock intacto y contador documentos_incompletos en IMPORTACIONES.
 * 2. Cajas cambiadas en subconjunto -> MODIFICADO_EN_ERP.
 * 3. Otra entidad en subconjunto -> MODIFICADO_EN_ERP.
 * 4. Ventas ya importadas que faltan en rango (avisa por serie de ya importados omitidos;
 *    no avisa por números nunca vistos, series ignoradas ni abonos; resume > 10 como «y N más»).
 * 5. Recepciones desaparecidas en rango: vista previa, pendiente DESAPARECIDO_EN_ERP idempotente,
 *    anular sin consumo, bloqueo con consumo + marcar revisado, y fuera de rango sin efecto.
 * 6. Recuento/anclaje previo: avisa en venta del mismo día o anterior, sin aviso en día posterior
 *    ni otro artículo; agrupa por documento.
 * 7. Cuadre sin las ventas de hoy importadas -> aviso no bloqueante; con ventas de hoy -> sin aviso.
 * 8. Invariantes: comprobarConsistencia().consistente === true y reimportar mismo CSV no cambia nada.
 * 9. Seguridad: apiAnularEntradaDesaparecida exige sesión («Acceso no autorizado») y rol ENCARGADO.
 * 10. UI (src/ui/app.html) y función pura compartida extraerLineasActivasDocumento_.
 *
 * Ejecutable: node test/t077_importacion_segura.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const codigo = require('../src/Código');
const { PERMISOS_API, conContextoDePrueba_ } = require('../src/Seguridad');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { CuadreService } = require('../src/CuadreService');
const { extraerLineasActivasDocumento_ } = require('../src/CorreccionService');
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
    f.fecha || '07/12/2026',
    `REC/${f.numero || 11960 + i} (1)`,
    f.articulo || 'TOMATE FICTICIO',
    f.envase || 'CAJA FICTICIA',
    `${f.cajas},000`,
    f.proveedor || 'FINCA FICTICIA',
    f.partida || `LOTE-${f.numero || 11960 + i}`,
    '0'
  ].join(';'))
].join('\n') + '\n';

const ventasCsv = (filas) => [
  'Fecha;Albarán;NombreCliente;NombreArticulo;NroEnvases;NombreEnvase;Linea',
  ...filas.map((f, i) => [
    f.fecha || '09/12/2026',
    `${f.serie || 'AVT27'}/${f.numero || 1056} (${f.linea || (i + 1)})`,
    f.cliente || 'CLIENTE FICTICIO',
    f.articulo || 'TOMATE FICTICIO',
    `${f.cajas},000`,
    f.envase || 'CAJA FICTICIA',
    String(f.linea || (i + 1))
  ].join(';'))
].join('\n') + '\n';

function crearCatalogo(reglasExtra = []) {
  return new CatalogoService({
    config: {
      atributos: [
        { nombre: 'SEGUIMIENTO', activo: true },
        { nombre: 'FAMILIA', activo: true }
      ],
      reglas: [
        {
          id: 'R-SEG',
          atributo: 'SEGUIMIENTO',
          valor: 'SI',
          prioridad: 10,
          articulo_contiene: '',
          articulo_excluye: '',
          envase_contiene: '',
          envase_excluye: '',
          activo: true
        },
        {
          id: 'R-FAM',
          atributo: 'FAMILIA',
          valor: 'TOMATE',
          prioridad: 10,
          articulo_contiene: 'TOMATE',
          articulo_excluye: '',
          envase_contiene: '',
          envase_excluye: '',
          activo: true
        },
        ...reglasExtra
      ],
      catalogo: [],
      agrupaciones: [
        { agrupacion: 'COMERCIAL', orden: 1, cajon: 'TOMATE', grupo: 'TOMATE', filtro: 'FAMILIA=TOMATE', color: '#22c55e', activo: true }
      ]
    }
  });
}

function setup(opts = {}) {
  const env = crearEntorno();
  const cat = crearCatalogo(opts.reglas || []);
  const reloj = opts.reloj || (() => new Date('2026-12-09T12:00:00.000Z'));
  const imp = new ImportacionService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat,
    fuenteEntradas: 'RECEPCIONES',
    reloj
  });
  const lote = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat,
    fuenteEntradas: 'RECEPCIONES',
    reloj
  });
  const pend = new PendientesService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat
  });
  const cuadre = new CuadreService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: cat,
    reloj
  });
  return { env, cat, imp, lote, pend, cuadre };
}

function stockTotal(env) {
  return env.repo.getStockActual().reduce((s, r) => s + Number(r.cajas_actuales || 0), 0);
}

console.log('\n================================================================');
console.log(' TEST SUITE T-077 — IMPORTACIÓN A PRUEBA DE ERRORES');
console.log('================================================================\n');

runTest('1. Documento incompleto (5 líneas -> 1): FALTA_EN_INFORME, sin pendiente ni versión, aviso «1 de 5», stock igual y documentos_incompletos', () => {
  const { env, imp } = setup();
  // Quitar la columna documentos_incompletos de la hoja para probar migración automática de cabecera
  const impSheet = env.ss.getSheetByName('IMPORTACIONES');
  const idxCol = impSheet.rows[0].indexOf('documentos_incompletos');
  if (idxCol >= 0) impSheet.rows[0].splice(idxCol, 1);

  const rec = recepcionesCsv([
    { numero: 11900, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 100 },
    { numero: 11901, articulo: 'TOMATE RAMA', envase: 'CAJA 10', cajas: 100 },
    { numero: 11902, articulo: 'TOMATE CHERRY', envase: 'CAJA 10', cajas: 100 },
    { numero: 11903, articulo: 'TOMATE ROSA', envase: 'CAJA 10', cajas: 100 },
    { numero: 11904, articulo: 'TOMATE ENSALADA', envase: 'CAJA 10', cajas: 100 }
  ]);
  assert.strictEqual(imp.confirmar(rec, imp.previsualizar(rec).hash, 'user@test').success, true);

  const venta5 = ventasCsv([
    { numero: 1056, linea: 1, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 10 },
    { numero: 1056, linea: 2, articulo: 'TOMATE RAMA', envase: 'CAJA 10', cajas: 12 },
    { numero: 1056, linea: 3, articulo: 'TOMATE CHERRY', envase: 'CAJA 10', cajas: 8 },
    { numero: 1056, linea: 4, articulo: 'TOMATE ROSA', envase: 'CAJA 10', cajas: 15 },
    { numero: 1056, linea: 5, articulo: 'TOMATE ENSALADA', envase: 'CAJA 10', cajas: 5 }
  ]);
  assert.strictEqual(imp.confirmar(venta5, imp.previsualizar(venta5).hash, 'user@test').success, true);
  const stockTras5 = stockTotal(env);
  assert.strictEqual(stockTras5, 450);

  // Llega informe filtrado con solo 1 de las 5 líneas
  const venta1 = ventasCsv([
    { numero: 1056, linea: 1, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 10 }
  ]);
  const prev = imp.previsualizar(venta1);
  assert.strictEqual(prev.documentos[0].estado, 'FALTA_EN_INFORME');
  assert.strictEqual(prev.totales.incompletos, 1);
  assert.ok(prev.avisos.some(a => typeof a === 'string' && a.includes('AVT27/1056') && a.includes('1 de 5') && a.includes('Se mantienen las 5') && a.includes('Correcciones')),
    `Falta aviso esperado en vista previa: ${JSON.stringify(prev.avisos)}`);

  const res = imp.confirmar(venta1, prev.hash, 'user@test');
  assert.strictEqual(res.success, true);
  assert.strictEqual(res.documentos[0].estado, 'FALTA_EN_INFORME');
  assert.strictEqual(res.conteos.incompletos, 1);
  assert.strictEqual(res.conteos.modificados, 0);
  assert.ok(Array.isArray(res.avisos) && res.avisos.some(a => a.includes('1 de 5') && a.includes('AVT27/1056')));

  assert.strictEqual(stockTotal(env), stockTras5, 'El stock no debe cambiar');
  assert.strictEqual(env.repo.getPendientes().length, 0, 'No debe crear pendiente');
  assert.strictEqual(env.repo.getVersionesDocumento().length, 0, 'No debe crear versión');

  // Cabecera documentos_incompletos añadida y contador guardado en IMPORTACIONES
  assert.ok(impSheet.rows[0].includes('documentos_incompletos'), 'Debe añadir la cabecera documentos_incompletos');
  const ultimaImp = env.repo.getImportaciones().slice(-1)[0];
  assert.strictEqual(Number(ultimaImp.documentos_incompletos), 1);

  // Invariantes
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
  const reimp = imp.confirmar(venta1, prev.hash, 'user@test');
  assert.strictEqual(reimp.status, 'YA_IMPORTADO');
  assert.strictEqual(stockTotal(env), stockTras5);
});

runTest('2. Cajas cambiadas en subconjunto -> MODIFICADO_EN_ERP', () => {
  const { env, imp } = setup();
  const rec = recepcionesCsv([
    { numero: 11910, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 100 },
    { numero: 11911, articulo: 'TOMATE RAMA', envase: 'CAJA 10', cajas: 100 }
  ]);
  imp.confirmar(rec, imp.previsualizar(rec).hash, 'user@test');

  const venta2 = ventasCsv([
    { numero: 2001, linea: 1, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 10 },
    { numero: 2001, linea: 2, articulo: 'TOMATE RAMA', envase: 'CAJA 10', cajas: 12 }
  ]);
  imp.confirmar(venta2, imp.previsualizar(venta2).hash, 'user@test');

  const ventaCajasDistintas = ventasCsv([
    { numero: 2001, linea: 1, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 14 }
  ]);
  const prev = imp.previsualizar(ventaCajasDistintas);
  assert.strictEqual(prev.documentos[0].estado, 'MODIFICADO_EN_ERP');
  const res = imp.confirmar(ventaCajasDistintas, prev.hash, 'user@test');
  assert.strictEqual(res.conteos.modificados, 1);
  assert.strictEqual(env.repo.getPendientes().filter(p => p.motivo === 'MODIFICADO_EN_ERP').length, 1);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

runTest('3. Otra entidad en subconjunto -> MODIFICADO_EN_ERP', () => {
  const { env, imp } = setup();
  const rec = recepcionesCsv([
    { numero: 11920, articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 100 },
    { numero: 11921, articulo: 'TOMATE RAMA', envase: 'CAJA 10', cajas: 100 }
  ]);
  imp.confirmar(rec, imp.previsualizar(rec).hash, 'user@test');

  const venta2 = ventasCsv([
    { numero: 2002, linea: 1, cliente: 'CLIENTE UNO', articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 10 },
    { numero: 2002, linea: 2, cliente: 'CLIENTE UNO', articulo: 'TOMATE RAMA', envase: 'CAJA 10', cajas: 12 }
  ]);
  imp.confirmar(venta2, imp.previsualizar(venta2).hash, 'user@test');

  const ventaOtraEntidad = ventasCsv([
    { numero: 2002, linea: 1, cliente: 'CLIENTE DOS', articulo: 'TOMATE PERA', envase: 'CAJA 10', cajas: 10 }
  ]);
  const prev = imp.previsualizar(ventaOtraEntidad);
  assert.strictEqual(prev.documentos[0].estado, 'MODIFICADO_EN_ERP');
  const res = imp.confirmar(ventaOtraEntidad, prev.hash, 'user@test');
  assert.strictEqual(res.conteos.modificados, 1);
  assert.strictEqual(env.repo.getPendientes().filter(p => p.motivo === 'MODIFICADO_EN_ERP').length, 1);
});

runTest('4. Ventas ya importadas que faltan: avisa por ya importado en rango, ignora nunca visto, serie ignorada, abono y resume >10', () => {
  const { imp } = setup();
  // Importar previamente 100, 102 y 104 (el 103 no se ha visto nunca), y un 101 fuera de rango (05/12)
  const previo = ventasCsv([
    { fecha: '05/12/2026', serie: 'AVT27', numero: 101, cajas: 1 },
    { serie: 'AVT27', numero: 100, cajas: 2 },
    { serie: 'AVT27', numero: 102, cajas: 3 },
    { serie: 'AVT27', numero: 104, cajas: 2 }
  ]);
  imp.confirmar(previo, imp.previsualizar(previo).hash, 'user@test');

  // CSV 09/12 con 100 y 104 en AVT27 (falta 102 ya importado; 103 nunca visto no debe avisar; 101 fuera de rango tampoco)
  // + serie ignorada IGN27 (200, 205)
  const csvHuecos = ventasCsv([
    { serie: 'AVT27', numero: 100, cajas: 2 },
    { serie: 'AVT27', numero: 104, cajas: 2 },
    { serie: 'IGN27', numero: 200, cajas: 2 },
    { serie: 'IGN27', numero: 205, cajas: 2 }
  ]);
  const prev1 = imp.previsualizar(csvHuecos);
  const avisosHueco1 = prev1.avisos.filter(a => typeof a === 'string' && a.includes('AVT27') && a.includes('parece incompleto'));
  assert.strictEqual(avisosHueco1.length, 1, 'Debe haber un solo aviso para AVT27');
  assert.ok(avisosHueco1[0].includes('no trae 1 albarán de AVT27 que ya estaba importado'), avisosHueco1[0]);
  assert.ok(avisosHueco1[0].includes('102'), `Debe mencionar 102: ${avisosHueco1[0]}`);
  assert.ok(!avisosHueco1[0].includes('103'), `No debe avisar por 103 nunca visto: ${avisosHueco1[0]}`);
  assert.ok(!avisosHueco1[0].includes('101'), `No debe avisar por 101 fuera de rango: ${avisosHueco1[0]}`);
  assert.ok(!prev1.avisos.some(a => typeof a === 'string' && a.includes('IGN27')), 'Serie ignorada no debe generar aviso');

  // Si un hueco no tiene ningún ya importado (solo números nunca vistos entre 300 y 305) -> NO debe haber aviso
  const csvSoloNuncaVistos = ventasCsv([
    { serie: 'AVT27', numero: 300, cajas: 1 },
    { serie: 'AVT27', numero: 305, cajas: 1 }
  ]);
  const prevNunca = imp.previsualizar(csvSoloNuncaVistos);
  assert.ok(!prevNunca.avisos.some(a => typeof a === 'string' && a.includes('parece incompleto')), 'No debe avisar por números nunca vistos');

  // Más de 10 ya importados que faltan -> aparece «y N más»
  const prevDocsMuchos = [];
  for (let n = 500; n <= 515; n++) prevDocsMuchos.push({ serie: 'AVT27', numero: n, cajas: 1 });
  const csvPrevMuchos = ventasCsv(prevDocsMuchos);
  imp.confirmar(csvPrevMuchos, imp.previsualizar(csvPrevMuchos).hash, 'user@test');

  const csvMuchos = ventasCsv([
    { serie: 'AVT27', numero: 500, cajas: 1 },
    { serie: 'AVT27', numero: 515, cajas: 1 }
  ]);
  const prev2 = imp.previsualizar(csvMuchos);
  const avisoMuchos = prev2.avisos.find(a => typeof a === 'string' && a.includes('parece incompleto') && a.includes('AVT27'));
  assert.ok(avisoMuchos && avisoMuchos.includes('no trae 14 albaranes de AVT27'), avisoMuchos);
  assert.ok(avisoMuchos.includes('y 4 más'), `Debe resumir los restantes con «y 4 más»: ${avisoMuchos}`);

  // Serie de abonos (solo líneas ABONO con cajas <= 0) no genera aviso aunque falte documento en rango
  const csvSoloAbono = ventasCsv([
    { serie: 'AVT27', numero: 500, cajas: -2 },
    { serie: 'AVT27', numero: 515, cajas: -4 }
  ]);
  const prev3 = imp.previsualizar(csvSoloAbono);
  assert.ok(!prev3.avisos.some(a => typeof a === 'string' && a.includes('parece incompleto')));
});

runTest('5. Recepciones desaparecidas: rango, idempotencia, anular sin consumo, bloqueo con consumo + marcar revisado, fuera de rango', () => {
  const { env, lote, pend } = setup();

  // Día 05/12 (fuera de rango del CSV 07-08/12) y días 07/12, 08/12
  const recInicial = recepcionesCsv([
    { fecha: '05/12/2026', numero: 11950, proveedor: 'FINCA FUERA', articulo: 'TOMATE FUERA', envase: 'CAJA FICTICIA', cajas: 30 },
    { fecha: '07/12/2026', numero: 11962, proveedor: 'PROVEEDOR UNO', articulo: 'TOMATE COCKTAIL', envase: 'CAJA FICTICIA', cajas: 80 },
    { fecha: '07/12/2026', numero: 11963, proveedor: 'PROVEEDOR DOS', articulo: 'TOMATE PERA', envase: 'CAJA FICTICIA', cajas: 50 },
    { fecha: '08/12/2026', numero: 11964, proveedor: 'PROVEEDOR TRES', articulo: 'TOMATE RAMA', envase: 'CAJA FICTICIA', cajas: 40 }
  ]);
  const pInit = lote.previsualizar([recInicial]);
  assert.strictEqual(lote.confirmar([recInicial], pInit.hash_lote, 'user@test').success, true);

  // Consumir 10 cajas de REC/11963
  const venta11963 = ventasCsv([
    { fecha: '08/12/2026', numero: 3001, articulo: 'TOMATE PERA', envase: 'CAJA FICTICIA', cajas: 10 }
  ]);
  const pvV = lote.previsualizar([venta11963]);
  assert.strictEqual(lote.confirmar([venta11963], pvV.hash_lote, 'user@test').success, true);

  // Nuevo CSV de recepciones para 07-08/12 donde faltan REC/11962 (sin consumo) y REC/11963 (con 10 vendidas), pero REC/11950 (05/12) está fuera de rango
  const recSiguiente = recepcionesCsv([
    { fecha: '07/12/2026', numero: 11965, proveedor: 'PROVEEDOR CUATRO', articulo: 'TOMATE CHERRY', envase: 'CAJA FICTICIA', cajas: 20 },
    { fecha: '08/12/2026', numero: 11964, proveedor: 'PROVEEDOR TRES', articulo: 'TOMATE RAMA', envase: 'CAJA FICTICIA', cajas: 40 }
  ]);
  const prevDesap = lote.previsualizar([recSiguiente]);
  const avisosStr = prevDesap.resumen.avisos || [];
  assert.ok(avisosStr.some(a => a.includes('REC/11962') && a.includes('07/12') && a.includes('80 cj') && a.includes('ya no está en el informe de Hispatec')),
    `Falta aviso REC/11962: ${JSON.stringify(avisosStr)}`);
  assert.ok(avisosStr.some(a => a.includes('REC/11963') && a.includes('ya no está en el informe de Hispatec')));
  assert.ok(!avisosStr.some(a => a.includes('REC/11950')), 'REC/11950 fuera de rango no debe aparecer');

  // Confirmar lote: crea un pendiente DESAPARECIDO_EN_ERP por documento
  const confDesap = lote.confirmar([recSiguiente], prevDesap.hash_lote, 'user@test');
  assert.strictEqual(confDesap.success, true);
  let pendsDesap = env.repo.getPendientes().filter(p => p.motivo === 'DESAPARECIDO_EN_ERP');
  assert.strictEqual(pendsDesap.length, 2);

  // Reimportar otro CSV en el mismo rango (con 11964, 11965 y 11966, manteniendo ausentes 11962 y 11963) no duplica
  const recRep = recepcionesCsv([
    { fecha: '07/12/2026', numero: 11965, proveedor: 'PROVEEDOR CUATRO', articulo: 'TOMATE CHERRY', envase: 'CAJA FICTICIA', cajas: 20 },
    { fecha: '08/12/2026', numero: 11964, proveedor: 'PROVEEDOR TRES', articulo: 'TOMATE RAMA', envase: 'CAJA FICTICIA', cajas: 40 },
    { fecha: '08/12/2026', numero: 11966, proveedor: 'PROVEEDOR CINCO', articulo: 'TOMATE CHERRY', envase: 'CAJA FICTICIA', cajas: 10 }
  ]);
  const prevRep = lote.previsualizar([recRep]);
  lote.confirmar([recRep], prevRep.hash_lote, 'user@test');
  pendsDesap = env.repo.getPendientes().filter(p => p.motivo === 'DESAPARECIDO_EN_ERP');
  assert.strictEqual(pendsDesap.length, 2, 'Reimportar no debe duplicar pendientes DESAPARECIDO_EN_ERP');

  // Listar en Pendientes: REC/11962 puede_anular=true; REC/11963 puede_anular=false con cajas_consumidas=10
  const listado = pend.listarPendientes({ estado: 'PENDIENTE' });
  const docsDesap = listado.porMotivo.DESAPARECIDO_EN_ERP.documentos;
  const docSinConsumo = docsDesap.find(d => d.numero === '11962');
  const docConConsumo = docsDesap.find(d => d.numero === '11963');
  assert.ok(docSinConsumo && docSinConsumo.puede_anular === true);
  assert.ok(docConConsumo && docConConsumo.puede_anular === false && docConConsumo.cajas_consumidas === 10);

  // Anular entrada desaparecida sin consumo via apiAnularEntradaDesaparecida
  const stockAntesAnular = stockTotal(env);
  const resAnul = conContextoDePrueba_('encargado@test', 'ENCARGADO', () =>
    codigo.apiAnularEntradaDesaparecida(docSinConsumo.lineas[0].id_pendiente, 'Borrada en Hispatec', {
      repository: env.repo,
      movementService: env.movService,
      catalogoService: env.cat,
      pendientesService: pend
    })
  );
  assert.strictEqual(resAnul.success, true);
  assert.strictEqual(stockTotal(env), stockAntesAnular - 80);
  const pend11962 = env.repo.getPendientes().find(p => p.numero === '11962' && p.motivo === 'DESAPARECIDO_EN_ERP');
  assert.strictEqual(pend11962.estado, 'RESUELTA');

  // Intentar anular entrada desaparecida CON consumo -> rechaza con mensaje claro
  const resRech = conContextoDePrueba_('encargado@test', 'ENCARGADO', () =>
    codigo.apiAnularEntradaDesaparecida(docConConsumo.lineas[0].id_pendiente, 'Intento', {
      repository: env.repo,
      movementService: env.movService,
      catalogoService: env.cat,
      pendientesService: pend
    })
  );
  assert.strictEqual(resRech.success, false);
  assert.strictEqual(resRech.errorCode, 'ENTRADA_CON_CONSUMOS');
  assert.ok(resRech.message.includes('Tiene 10 cajas ya vendidas: hay que corregirla a mano'));

  // Marcar revisado en REC/11963 -> RESUELTA sin tocar stock
  const stockAntesMarcar = stockTotal(env);
  const resMarc = conContextoDePrueba_('encargado@test', 'ENCARGADO', () =>
    codigo.apiMarcarPendienteResuelto(docConConsumo.lineas[0].id_pendiente, 'Corregida manualmente', {
      repository: env.repo,
      movementService: env.movService,
      pendientesService: pend
    })
  );
  assert.strictEqual(resMarc.success, true);
  assert.strictEqual(stockTotal(env), stockAntesMarcar);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

runTest('6. Recuento/anclaje previo: aviso en venta del mismo día o anterior, sin aviso en día posterior ni otro artículo', () => {
  const { env, imp } = setup();
  // Entrada previa + ajuste RECUENTO de TOMATE X el 09/12 a las 16:11 Madrid (15:11Z en invierno)
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'REC', numero: '9001',
    fecha_documento: '2026-12-08', entidad_nombre: 'FINCA X'
  }, [
    { codigo_articulo: 'TOMATE X', codigo_envase: 'CAJA 1', cajas: 100 },
    { codigo_articulo: 'TOMATE Y', codigo_envase: 'CAJA 1', cajas: 100 }
  ], 'user@test');

  env.repo.appendRecords('MOVIMIENTOS', [{
    id_movimiento: 'MOV-REC-0912',
    fecha_hora: '2026-12-09T15:11:00.000Z',
    tipo_movimiento: 'AJUSTE',
    id_documento_ref: 'CUADRE-0912',
    codigo_articulo: 'TOMATE X',
    codigo_envase: 'CAJA 1',
    cajas: 2,
    signo: 1,
    partida_origen: '',
    motivo_ajuste: 'RECUENTO',
    usuario: 'user@test',
    observaciones: '',
    estado: 'CONFIRMADO',
    fecha_negocio: '2026-12-09',
    entidad_nombre: '',
    secuencia: 99,
    origen_dato: 'MANUAL',
    kg_informativo: '',
    id_movimiento_ref: '',
    id_capa_objetivo: '',
    id_capa_creada: ''
  }]);

  // Venta de X del 09/12 -> aviso
  const vX09 = ventasCsv([{ fecha: '09/12/2026', numero: 1058, articulo: 'TOMATE X', envase: 'CAJA 1', cajas: 60 }]);
  const prevX09 = imp.previsualizar(vX09);
  assert.ok(prevX09.avisos.some(a =>
    typeof a === 'string' &&
    a.includes('AVT27/1058') &&
    a.includes('60 cj') &&
    a.includes('09/12') &&
    a.includes('16:11') &&
    a.includes('se restará dos veces')
  ), `Falta aviso de recuento previo: ${JSON.stringify(prevX09.avisos)}`);

  // Venta de X del 10/12 -> sin aviso
  const vX10 = ventasCsv([{ fecha: '10/12/2026', numero: 1059, articulo: 'TOMATE X', envase: 'CAJA 1', cajas: 10 }]);
  const prevX10 = imp.previsualizar(vX10);
  assert.ok(!prevX10.avisos.some(a => typeof a === 'string' && a.includes('se restará dos veces')));

  // Venta de Y del 09/12 -> sin aviso
  const vY09 = ventasCsv([{ fecha: '09/12/2026', numero: 1060, articulo: 'TOMATE Y', envase: 'CAJA 1', cajas: 10 }]);
  const prevY09 = imp.previsualizar(vY09);
  assert.ok(!prevY09.avisos.some(a => typeof a === 'string' && a.includes('se restará dos veces')));

  // Ajuste de ANCLAJE en TOMATE Y el 11/12 + documento con 2 líneas afectadas (TOMATE X y TOMATE Y) -> 1 único aviso agrupado
  env.repo.appendRecords('MOVIMIENTOS', [{
    id_movimiento: 'MOV-ANCL-1112',
    fecha_hora: '2026-12-11T11:00:00.000Z',
    tipo_movimiento: 'AJUSTE',
    id_documento_ref: 'ANCLAJE-1112',
    codigo_articulo: 'TOMATE Y',
    codigo_envase: 'CAJA 1',
    cajas: 1,
    signo: 1,
    partida_origen: '',
    motivo_ajuste: 'ANCLAJE',
    usuario: 'user@test',
    observaciones: '',
    estado: 'CONFIRMADO',
    fecha_negocio: '2026-12-11',
    entidad_nombre: '',
    secuencia: 100,
    origen_dato: 'MANUAL',
    kg_informativo: '',
    id_movimiento_ref: '',
    id_capa_objetivo: '',
    id_capa_creada: ''
  }]);
  const vAgrupada = ventasCsv([
    { fecha: '09/12/2026', numero: 1061, linea: 1, articulo: 'TOMATE X', envase: 'CAJA 1', cajas: 5 },
    { fecha: '09/12/2026', numero: 1061, linea: 2, articulo: 'TOMATE Y', envase: 'CAJA 1', cajas: 7 }
  ]);
  const prevAgr = imp.previsualizar(vAgrupada);
  const avisosDoc = prevAgr.avisos.filter(a => typeof a === 'string' && a.includes('AVT27/1061'));
  assert.strictEqual(avisosDoc.length, 1, 'Los avisos de recuento/anclaje deben agruparse en un único aviso por documento');
  assert.ok(avisosDoc[0].includes('5 cj') && avisosDoc[0].includes('7 cj'));
});

runTest('7. Cuadre sin las ventas de hoy importadas -> aviso no bloqueante; con ventas de hoy -> sin aviso', () => {
  const { env, imp, cuadre } = setup({ reloj: () => new Date('2026-12-09T18:00:00.000Z') });
  const rec = recepcionesCsv([{ fecha: '09/12/2026', numero: 11980, articulo: 'TOMATE PERA', envase: 'CAJA 1', cajas: 20 }]);
  imp.confirmar(rec, imp.previsualizar(rec).hash, 'user@test');

  // Solo hay una importación de ventas de ayer (08/12)
  env.repo.saveImportaciones([{
    id_importacion: 'IMP-AYER',
    fecha_hora: '2026-12-08T18:00:00.000Z',
    tipo_csv: 'VENTAS',
    estado: 'CONFIRMADA'
  }]);

  const cSinHoy = cuadre.obtenerCuadre();
  assert.strictEqual(cSinHoy.ventas_hoy_importadas, false);
  assert.strictEqual(cSinHoy.aviso_ventas_hoy, 'Todavía no has importado las ventas de hoy. Cuenta después de importar; si no, las diferencias saldrán falsas.');
  assert.ok(Array.isArray(cSinHoy.familias) && cSinHoy.familias.length > 0, 'Es aviso no bloqueante: sigue devolviendo familias');

  // Ahora se importa una venta confirmada de hoy (09/12)
  const ven = ventasCsv([{ fecha: '09/12/2026', numero: 1090, articulo: 'TOMATE PERA', envase: 'CAJA 1', cajas: 5 }]);
  imp.confirmar(ven, imp.previsualizar(ven).hash, 'user@test');

  const cConHoy = cuadre.obtenerCuadre();
  assert.strictEqual(cConHoy.ventas_hoy_importadas, true);
  assert.strictEqual(cConHoy.aviso_ventas_hoy, '');
});

runTest('8. Seguridad: apiAnularEntradaDesaparecida sin sesión responde «Acceso no autorizado» y exige ENCARGADO', () => {
  const env = crearEntorno();
  assert.strictEqual(PERMISOS_API.apiAnularEntradaDesaparecida, 'ENCARGADO');
  assert.throws(
    () => codigo.apiAnularEntradaDesaparecida('PEND-1', '', { repository: env.repo }),
    /Acceso no autorizado/
  );
});

runTest('9. Función pura compartida extraerLineasActivasDocumento_ y pantallas en src/ui/app.html', () => {
  assert.strictEqual(typeof extraerLineasActivasDocumento_, 'function');
  const resPura = extraerLineasActivasDocumento_({
    movimientos: [
      { id_movimiento: 'M1', tipo_movimiento: 'SALIDA', id_documento_ref: 'D1', estado: 'CONFIRMADO', codigo_articulo: 'TOMATE A', codigo_envase: 'CAJA', cajas: 5, secuencia: 1 },
      { id_movimiento: 'M2', tipo_movimiento: 'SALIDA', id_documento_ref: 'D1', estado: 'CONFIRMADO', codigo_articulo: 'TOMATE B', codigo_envase: 'CAJA', cajas: 3, secuencia: 2 },
      { id_movimiento: 'MA', tipo_movimiento: 'ANULACION', id_movimiento_ref: 'M2' }
    ],
    estado: { capas: [] }
  }, { id_documento: 'D1' }, 'SALIDA');
  assert.strictEqual(resPura.lineas.length, 1);
  assert.strictEqual(resPura.lineas[0].articulo, 'TOMATE A');

  const appHtml = fs.readFileSync(path.join(ROOT_DIR, 'src', 'ui', 'app.html'), 'utf8');
  assert.ok(appHtml.includes('FALTA_EN_INFORME'), 'UI contempla estado FALTA_EN_INFORME');
  assert.ok(appHtml.includes('DESAPARECIDO_EN_ERP'), 'UI contempla bloque DESAPARECIDO_EN_ERP');
  assert.ok(appHtml.includes('apiAnularEntradaDesaparecida'), 'UI invoca apiAnularEntradaDesaparecida');
  assert.ok(appHtml.includes('Anular entrada'), 'UI muestra botón Anular entrada');
  assert.ok(appHtml.includes('cajas ya vendidas: hay que corregirla a mano'), 'UI muestra aviso cuando hay cajas consumidas');
  assert.ok(appHtml.includes('cuadreAvisoVentas') && appHtml.includes('aviso_ventas_hoy'), 'UI muestra aviso no bloqueante en Cuadre');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-077: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
