/**
 * STOCK-LIGHT — Test Suite T-075: Respuestas al cliente sin Date ni claves privadas
 *
 * Verifica:
 * 1. _saneadoParaCliente_: Date->ISO, Date inválido->null, funciones/undefined eliminados,
 *    arrays, objetos anidados, referencias compartidas, límite de profundidad y ciclos.
 * 2. Con un mock que devuelve Date en columnas de fecha (como Google Sheets) y deudas
 *    abiertas, apiLlamar(..., 'apiPrevisualizarLote', ...) no contiene ningún Date
 *    (recorrido completo) y conserva archivos, resumen y hash_lote.
 * 3. Ni apiPrevisualizarLote ni apiPrevisualizarImportacionCsv envían claves que empiecen
 *    por "_" (_estadoSimulado, _deudasSimuladas...); apiConfirmarLote con el mismo lote
 *    funciona y comprobarConsistencia().consistente es true.
 * 4. Las API de lectura con fechas (apiListarMovimientos, apiObtenerFichaVariedad,
 *    apiObtenerCierre, apiResumenNoche, apiUltimaAuditoria) pasan por apiLlamar y salen sin Date.
 * 5. Prueba estática en src/ui/app.html del estado de carga ("Leyendo archivos…", indicador
 *    y zona desactivada) y del mensaje de respuesta vacía en impErrorBox.
 *
 * Ejecutable: node test/t075_respuestas_cliente.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const codigo = require('../src/Código');
const { crearServicioAcceso_ } = require('../src/Seguridad');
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

function esDate(valor) {
  return valor instanceof Date || Object.prototype.toString.call(valor) === '[object Date]';
}

function buscarDates(valor, ruta = '$', vistos = new Set()) {
  if (valor === null || valor === undefined || typeof valor !== 'object') return [];
  if (esDate(valor)) return [ruta];
  if (vistos.has(valor)) return [];
  vistos.add(valor);
  let hallados = [];
  if (Array.isArray(valor)) {
    for (let i = 0; i < valor.length; i++) {
      hallados = hallados.concat(buscarDates(valor[i], `${ruta}[${i}]`, vistos));
    }
  } else {
    for (const k of Object.keys(valor)) {
      hallados = hallados.concat(buscarDates(valor[k], `${ruta}.${k}`, vistos));
    }
  }
  return hallados;
}

function buscarClavesPrivadas(valor, ruta = '$', vistos = new Set()) {
  if (valor === null || valor === undefined || typeof valor !== 'object' || esDate(valor)) return [];
  if (vistos.has(valor)) return [];
  vistos.add(valor);
  let halladas = [];
  if (Array.isArray(valor)) {
    for (let i = 0; i < valor.length; i++) {
      halladas = halladas.concat(buscarClavesPrivadas(valor[i], `${ruta}[${i}]`, vistos));
    }
  } else {
    for (const k of Object.keys(valor)) {
      if (k.startsWith('_')) halladas.push(`${ruta}.${k}`);
      halladas = halladas.concat(buscarClavesPrivadas(valor[k], `${ruta}.${k}`, vistos));
    }
  }
  return halladas;
}

function buscarFuncionesOUndefined(valor, ruta = '$', vistos = new Set()) {
  if (valor === undefined || typeof valor === 'function') return [ruta];
  if (valor === null || typeof valor !== 'object' || esDate(valor)) return [];
  if (vistos.has(valor)) return [];
  vistos.add(valor);
  let hallados = [];
  if (Array.isArray(valor)) {
    for (let i = 0; i < valor.length; i++) {
      hallados = hallados.concat(buscarFuncionesOUndefined(valor[i], `${ruta}[${i}]`, vistos));
    }
  } else {
    for (const k of Object.keys(valor)) {
      hallados = hallados.concat(buscarFuncionesOUndefined(valor[k], `${ruta}.${k}`, vistos));
    }
  }
  return hallados;
}

function convertirColumnasFechaEnHoja(sheet, columnasFecha) {
  if (!sheet || !Array.isArray(sheet.rows) || sheet.rows.length < 2) return;
  const headers = sheet.rows[0];
  const indices = columnasFecha
    .map(col => headers.indexOf(col))
    .filter(idx => idx >= 0);
  for (let r = 1; r < sheet.rows.length; r++) {
    for (const idx of indices) {
      const val = sheet.rows[r][idx];
      if (typeof val === 'string' && /^\d{4}-\d{2}-\d{2}/.test(val)) {
        const dt = new Date(val.length === 10 ? `${val}T00:00:00.000Z` : val);
        if (!isNaN(dt.getTime())) sheet.rows[r][idx] = dt;
      }
    }
  }
}

function conEntornoApi(fn) {
  const entorno = crearEntorno();
  const prevRepo = global.SheetsRepository;
  const prevProps = global.PropertiesService;
  const prevCache = global.CacheService;
  const store = {
    URL_APP: 'https://script.google.com/macros/s/TEST/exec',
    FUENTE_ENTRADAS: 'RECEPCIONES'
  };
  const cacheMap = new Map();
  const cacheSvc = {
    get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
    put: (k, v) => { cacheMap.set(k, String(v)); },
    remove: (k) => { cacheMap.delete(k); }
  };
  global.SheetsRepository = function () { return entorno.repo; };
  global.PropertiesService = {
    getScriptProperties: () => ({
      getProperty: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setProperty: (k, v) => { store[k] = String(v); }
    })
  };
  global.CacheService = { getScriptCache: () => cacheSvc };

  try {
    const acceso = crearServicioAcceso_({ repository: entorno.repo, almacenSesiones: cacheSvc });
    const usuario = acceso.crearUsuario('EncargadoT075', 'ENCARGADO');
    const token = usuario.enlace.split('k=')[1];
    const sesion = acceso.establecerPin(token, '1234');
    return fn({ entorno, sesion: sesion.sesion, store, cacheSvc });
  } finally {
    if (prevRepo === undefined) delete global.SheetsRepository;
    else global.SheetsRepository = prevRepo;
    if (prevProps === undefined) delete global.PropertiesService;
    else global.PropertiesService = prevProps;
    if (prevCache === undefined) delete global.CacheService;
    else global.CacheService = prevCache;
  }
}

const recepcionesCsv = (filas) => [
  'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad',
  ...filas.map((f, i) => `ALMACEN FICTICIO;${f.fecha || '29/11/2026'};REC/${f.numero || 900 + i} (1);${f.articulo || 'TOMATE FICTICIO'};${f.envase || 'CAJA FICTICIA'};${f.cajas},000;FINCA FICTICIA;LOTE-${f.numero || 900 + i};0`)
].join('\n') + '\n';

const ventasCsv = (filas) => [
  'Fecha;Albarán;NombreCliente;NombreArticulo;NroEnvases;NombreEnvase',
  ...filas.map((f, i) => `${f.fecha || '29/11/2026'};AVT27/${f.numero || 800 + i} (1);${f.cliente || 'CLIENTE FICTICIO'};${f.articulo || 'TOMATE FICTICIO'};${f.cajas},000;${f.envase || 'CAJA FICTICIA'}`)
].join('\n') + '\n';

console.log('\n================================================================');
console.log(' TEST SUITE T-075 — RESPUESTAS AL CLIENTE SIN DATE NI "_"');
console.log('================================================================\n');

runTest('1. _saneadoParaCliente_ convierte Date a ISO, inválido a null, quita funciones/undefined y corta ciclos/profundidad', () => {
  const fnSaneado = codigo._saneadoParaCliente_;
  assert.strictEqual(typeof fnSaneado, 'function', '_saneadoParaCliente_ debe exportarse para pruebas');

  const fechaValida = new Date('2026-12-01T08:30:00.000Z');
  const fechaInvalida = new Date('no-es-una-fecha');
  const compartida = { fecha: fechaValida, nota: 'ok' };

  const entrada = {
    ok: true,
    num: 42,
    nulo: null,
    indef: undefined,
    fn: function () { return 1; },
    fecha: fechaValida,
    fechaMala: fechaInvalida,
    lista: [1, undefined, () => {}, fechaValida, fechaInvalida, { dentro: fechaValida, fnDentro: () => {} }],
    refA: compartida,
    refB: compartida
  };

  const salida = fnSaneado(entrada);
  assert.strictEqual(salida.ok, true);
  assert.strictEqual(salida.num, 42);
  assert.strictEqual(salida.nulo, null);
  assert.strictEqual('indef' in salida, false, 'undefined debe eliminarse de objetos');
  assert.strictEqual('fn' in salida, false, 'funciones deben eliminarse de objetos');
  assert.strictEqual(salida.fecha, '2026-12-01T08:30:00.000Z');
  assert.strictEqual(salida.fechaMala, null);
  assert.deepStrictEqual(salida.lista, [
    1,
    '2026-12-01T08:30:00.000Z',
    null,
    { dentro: '2026-12-01T08:30:00.000Z' }
  ]);
  assert.deepStrictEqual(salida.refA, { fecha: '2026-12-01T08:30:00.000Z', nota: 'ok' });
  assert.deepStrictEqual(salida.refB, { fecha: '2026-12-01T08:30:00.000Z', nota: 'ok' });

  // Ciclos en objeto y en array
  const ciclico = { nombre: 'raiz', fecha: fechaValida };
  ciclico.self = ciclico;
  ciclico.otro = { padre: ciclico };
  const arrCiclico = ['inicio'];
  arrCiclico.push(arrCiclico);
  ciclico.arr = arrCiclico;

  const saneadoCiclo = fnSaneado(ciclico);
  assert.strictEqual(saneadoCiclo.nombre, 'raiz');
  assert.strictEqual(saneadoCiclo.fecha, '2026-12-01T08:30:00.000Z');
  assert.strictEqual(saneadoCiclo.self, null);
  assert.strictEqual(saneadoCiclo.otro.padre, null);
  assert.deepStrictEqual(saneadoCiclo.arr, ['inicio', null]);

  // Límite de profundidad
  let profundo = { hoja: new Date('2026-12-02T00:00:00.000Z') };
  for (let i = 0; i < 30; i++) {
    profundo = { nivel: profundo };
  }
  const saneadoProfundo = fnSaneado(profundo);
  assert.strictEqual(buscarDates(saneadoProfundo).length, 0);
  let cursor = saneadoProfundo;
  let pasos = 0;
  while (cursor && typeof cursor === 'object' && 'nivel' in cursor) {
    cursor = cursor.nivel;
    pasos++;
  }
  assert.ok(pasos <= 21 && cursor === null, 'Debe cortar por límite de profundidad devolviendo null');
});

runTest('2. Con mock que devuelve Date en columnas de fecha y deudas abiertas, apiPrevisualizarLote via apiLlamar no contiene Date ni claves "_"', () => {
  conEntornoApi(({ entorno, sesion }) => {
    entorno.repo.saveAtributos([{ nombre: 'SEGUIMIENTO', activo: true }]);
    entorno.repo.saveReglasClasificacion([{
      id: 'R-SEG', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10,
      articulo_contiene: '', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true
    }]);

    // Registrar movimiento previo y deuda abierta
    entorno.movService.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '501',
      fecha_documento: '2026-11-27',
      entidad_nombre: 'FINCA PREVIA'
    }, [{ codigo_articulo: 'TOMATE FICTICIO', codigo_envase: 'CAJA FICTICIA', cajas: 10 }], 'test@t075');

    entorno.repo.saveConfeccionesPendientes([{
      id_deuda: 'DEUDA-T075-1',
      fecha: new Date('2026-11-28T00:00:00.000Z'),
      articulo: 'TOMATE CONFECCION',
      envase: 'CAJA CONF',
      cajas: 4,
      estado: 'DEUDA',
      documento_venta: 'AVT27/401',
      origen_articulo: 'TOMATE FICTICIO',
      origen_envase: 'CAJA FICTICIA',
      fecha_saldado: new Date('invalid-date')
    }]);

    // Simular Google Sheets devolviendo Date en las columnas de fecha de tablas existentes
    convertirColumnasFechaEnHoja(entorno.ss.getSheetByName('MOVIMIENTOS'), ['fecha_negocio', 'fecha_hora']);
    convertirColumnasFechaEnHoja(entorno.ss.getSheetByName('CAPAS_FIFO'), ['fecha_negocio', 'fecha_hora_creacion']);
    convertirColumnasFechaEnHoja(entorno.ss.getSheetByName('DOCUMENTOS'), ['fecha_documento', 'fecha_importacion']);
    convertirColumnasFechaEnHoja(entorno.ss.getSheetByName('CONFECCIONES_PENDIENTES'), ['fecha', 'fecha_saldado']);

    const textos = [
      ventasCsv([{ numero: 801, cajas: 6 }]),
      recepcionesCsv([{ numero: 901, cajas: 12 }])
    ];

    const prev = codigo.apiLlamar(sesion, 'apiPrevisualizarLote', [textos]);
    assert.ok(prev && typeof prev === 'object', 'Debe devolver objeto de vista previa');
    assert.strictEqual(buscarDates(prev).length, 0, `No debe haber ningún Date en la respuesta: ${buscarDates(prev).join(', ')}`);
    assert.strictEqual(buscarFuncionesOUndefined(prev).length, 0, 'No debe haber funciones ni undefined');
    assert.strictEqual(buscarClavesPrivadas(prev).length, 0, `No debe haber claves "_": ${buscarClavesPrivadas(prev).join(', ')}`);

    assert.ok(Array.isArray(prev.archivos) && prev.archivos.length === 2, 'Conserva archivos');
    assert.ok(prev.resumen && typeof prev.resumen === 'object', 'Conserva resumen');
    assert.strictEqual(typeof prev.hash_lote, 'string', 'Conserva hash_lote');
    assert.strictEqual(prev.hash_lote.length, 64, 'hash_lote válido de 64 caracteres');
    assert.strictEqual(prev.resumen.hayAlgoConfirmable, true);

    // También la previsualización de un archivo (apiPrevisualizarImportacionCsv) omite claves "_" y Date
    const prevIndividual = codigo.apiLlamar(sesion, 'apiPrevisualizarImportacionCsv', [recepcionesCsv([{ numero: 701, cajas: 5 }])]);
    assert.strictEqual(buscarDates(prevIndividual).length, 0, 'apiPrevisualizarImportacionCsv sin Date');
    assert.strictEqual(buscarClavesPrivadas(prevIndividual).length, 0, 'apiPrevisualizarImportacionCsv sin claves "_"');
    assert.strictEqual(typeof prevIndividual.hash, 'string');
  });
});

runTest('3. apiConfirmarLote funciona con el mismo lote tras la vista previa saneada y comprobarConsistencia() es true', () => {
  conEntornoApi(({ entorno, sesion }) => {
    entorno.repo.saveAtributos([{ nombre: 'SEGUIMIENTO', activo: true }]);
    entorno.repo.saveReglasClasificacion([{
      id: 'R-SEG', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10,
      articulo_contiene: '', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true
    }]);

    entorno.repo.saveConfeccionesPendientes([{
      id_deuda: 'DEUDA-T075-CONF',
      fecha: new Date('2026-11-28T00:00:00.000Z'),
      articulo: 'TOMATE FICTICIO',
      envase: 'CAJA FICTICIA',
      cajas: 2,
      estado: 'DEUDA',
      documento_venta: 'AVT27/402'
    }]);

    const textos = [
      ventasCsv([{ numero: 810, cajas: 8 }]),
      recepcionesCsv([{ numero: 910, cajas: 15 }])
    ];

    const previa = codigo.apiLlamar(sesion, 'apiPrevisualizarLote', [textos]);
    assert.strictEqual(buscarClavesPrivadas(previa).length, 0);
    assert.strictEqual(buscarDates(previa).length, 0);

    const confirmacion = codigo.apiLlamar(sesion, 'apiConfirmarLote', [textos, previa.hash_lote]);
    assert.strictEqual(confirmacion.success, true, `Confirmación falló: ${JSON.stringify(confirmacion)}`);
    assert.strictEqual(confirmacion.status, 'CONFIRMADO');
    assert.strictEqual(buscarDates(confirmacion).length, 0, 'Confirmación tampoco devuelve Date');

    const consistencia = entorno.movService.comprobarConsistencia();
    assert.strictEqual(consistencia.consistente, true, `Inconsistencia detectada: ${JSON.stringify(consistencia)}`);
    assert.strictEqual(consistencia.totalDiferencias, 0);
  });
});

runTest('4. APIs de lectura con fechas (movimientos, ficha, cierre, resumen noche, auditoría) pasan por apiLlamar y salen sin Date', () => {
  conEntornoApi(({ entorno, sesion }) => {
    entorno.repo.saveAtributos([{ nombre: 'SEGUIMIENTO', activo: true }]);
    entorno.repo.saveReglasClasificacion([{
      id: 'R-SEG', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10,
      articulo_contiene: '', articulo_excluye: '', envase_contiene: '', envase_excluye: '', activo: true
    }]);
    entorno.repo.saveAgrupaciones([{
      agrupacion: 'COMERCIAL', orden: 1, cajon: 'TOMATE', filtro: '', color: '#22c55e', activo: true
    }]);

    entorno.movService.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'ACT27',
      numero: '101',
      fecha_documento: '2026-11-29',
      entidad_nombre: 'FINCA PRUEBA'
    }, [{ codigo_articulo: 'TOMATE PRUEBA', codigo_envase: 'CAJA PRUEBA', cajas: 10 }], 'test@t075');

    // Inyectar Date como haría Google Sheets al leer
    convertirColumnasFechaEnHoja(entorno.ss.getSheetByName('MOVIMIENTOS'), ['fecha_negocio', 'fecha_hora']);
    convertirColumnasFechaEnHoja(entorno.ss.getSheetByName('CAPAS_FIFO'), ['fecha_negocio', 'fecha_hora_creacion']);

    const movs = codigo.apiLlamar(sesion, 'apiListarMovimientos', [{ limite: 20 }]);
    assert.strictEqual(buscarDates(movs).length, 0, 'apiListarMovimientos sin Date');

    const inicio = codigo.apiLlamar(sesion, 'apiObtenerInicio', [{}]);
    assert.strictEqual(buscarDates(inicio).length, 0, 'apiObtenerInicio sin Date');
    const grupo = inicio && Array.isArray(inicio.variedades) && inicio.variedades.length > 0
      ? inicio.variedades[0].grupo
      : 'SIN CLASIFICAR';

    const ficha = codigo.apiLlamar(sesion, 'apiObtenerFichaVariedad', [grupo]);
    assert.strictEqual(buscarDates(ficha).length, 0, 'apiObtenerFichaVariedad sin Date');

    const cierre = codigo.apiLlamar(sesion, 'apiObtenerCierre', [{ fecha: '2026-11-29' }]);
    assert.strictEqual(buscarDates(cierre).length, 0, 'apiObtenerCierre sin Date');

    const rn = codigo.apiLlamar(sesion, 'apiResumenNoche', ['2026-11-29']);
    assert.strictEqual(buscarDates(rn).length, 0, 'apiResumenNoche sin Date');

    const aud = codigo.apiLlamar(sesion, 'apiUltimaAuditoria', [{}]);
    assert.strictEqual(buscarDates(aud).length, 0, 'apiUltimaAuditoria sin Date');
  });
});

runTest('5. Prueba estática en src/ui/app.html: estado "Leyendo archivos…" con zona desactivada y mensaje en impErrorBox si respuesta vacía', () => {
  const appHtml = fs.readFileSync(path.join(ROOT_DIR, 'src', 'ui', 'app.html'), 'utf8');
  const ini = appHtml.indexOf('function setEstadoLecturaImportacion(');
  const fin = appHtml.indexOf('function confirmarImportacionTodos(');
  assert.ok(ini > 0 && fin > ini, 'Debe existir setEstadoLecturaImportacion y procesarArchivosCsv');
  const bloque = appHtml.slice(ini, fin);

  assert.ok(bloque.includes('Leyendo archivos…'), 'Debe mostrar "Leyendo archivos…"');
  assert.ok(bloque.includes('sl-spin'), 'Debe incluir indicador visual (spinner sl-spin)');
  assert.ok(bloque.includes("aria-disabled") && bloque.includes("pointerEvents = 'none'") && bloque.includes('fileInput.disabled'),
    'Debe desactivar impDropZone y el input de archivos mientras espera');
  assert.ok(bloque.includes('SLImp.leyendo'), 'Debe controlar el estado SLImp.leyendo y evitar reentrada');
  assert.ok(bloque.includes('!respuesta || !Array.isArray(respuesta.archivos) || respuesta.archivos.length === 0'),
    'Debe comprobar si la respuesta llega null o sin archivos');
  assert.ok(bloque.includes('No se pudo revisar el archivo antes de pasar. Vuelve a intentarlo; si se repite, avisa al administrador.'),
    'Debe mostrar el mensaje exacto en impErrorBox cuando la respuesta llega vacía');
  assert.ok(bloque.includes('.finally(') && bloque.includes('setEstadoLecturaImportacion(false)'),
    'Debe restaurar la zona en finally');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-075: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
