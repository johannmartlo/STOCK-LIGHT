/**
 * STOCK-LIGHT — Test Suite T-060: Panel «Fiabilidad»
 *
 * Verifica los 9 puntos de aceptación de docs/tickets/T-060-fiabilidad.md:
 * 1. Histórico de 10 noches: pct, cajas, familias (>5 sin causa vs con causa/auto),
 *    pendientes (>24h abierto vs resuelto antes), duración del cierre (>10 min y 1 paso = SIN_DATO).
 * 2. Racha: 7 noches -> listo_para_dejar_excel; fallo en medio reinicia; día con docs sin cuadre rompe;
 *    festivo sin docs ni cuadre no rompe ni suma.
 * 3. apiExplicarDiferencia: solo cambia causa/nota_causa de esa fila, OTRA exige nota,
 *    causa inválida rechazada, CONSULTA rechazado.
 * 4. Hoja CUADRE_LINEAS antigua (17 columnas): lectura intacta; escritura añade 2 columnas al final sin mover filas.
 * 5. Umbrales configurables en FIABILIDAD_UMBRALES y respaldo ante JSON roto.
 * 6. Solo lectura byte a byte en apiObtenerFiabilidad y herramienta `fiabilidad` del asistente.
 * 7. Seguridad: sin sesión, CONSULTA, recorte dias=1000 -> 60, y filtro de opciones de infraestructura JSON.
 * 8. Pantalla (VM) con objetos reales de apiObtenerFiabilidad e InicioService:
 *    línea de Cierre 3/7 y 7/7, detalle con noche desplegada + selector de causa + SVG, vacío,
 *    y Inicio + Cierre con cierre: null.
 * 9. Sin propiedades de clase estáticas y AgenteNucleo sin APIs de Google.
 *
 * Ejecutable: node test/t060_fiabilidad.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno } = require('./helpers/mockSheets');

function crearPropiedadesMock(inicial = {}) {
  const store = Object.assign({}, inicial);
  return {
    getProperty: k => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
    setProperty: (k, v) => { store[k] = String(v); },
    deleteProperty: k => { delete store[k]; },
    getProperties: () => Object.assign({}, store)
  };
}
const { SCHEMA_DEFINITIONS } = require('../src/Repository');
const { FiabilidadService, CAUSAS_FIABILIDAD_ } = require('../src/FiabilidadService');
const { InicioService } = require('../src/InicioService');
const { HerramientasAgente } = require('../src/agente/HerramientasAgente');
const { ESQUEMAS_HERRAMIENTAS_, obtenerEsquemasPorRol_ } = require('../src/agente/AgenteNucleo');
const Codigo = require('../src/Código');
const Seguridad = require('../src/Seguridad');

const SRC_DIR = path.resolve(__dirname, '..', 'src');
const UI_DIR = path.join(SRC_DIR, 'ui');

let pasadas = 0;
function test(nombre, fn) {
  fn();
  pasadas++;
  console.log(`  ✅ ${nombre}`);
}

function ejecutarComo(rol, nombre, fn) {
  return Seguridad.ejecutarConContexto_(nombre || 'Encargado Demo', rol, fn);
}

function snapshotSpreadsheet(ss) {
  const out = {};
  const nombres = new Set(Object.keys(SCHEMA_DEFINITIONS));
  if (ss && ss._sheets) {
    if (ss._sheets instanceof Map) {
      for (const k of ss._sheets.keys()) nombres.add(k);
    } else if (typeof ss._sheets === 'object') {
      for (const k of Object.keys(ss._sheets)) nombres.add(k);
    }
  }
  for (const nombre of Array.from(nombres).sort()) {
    const sh = ss.getSheetByName(nombre);
    if (!sh) continue;
    const lr = sh.getLastRow();
    const lc = sh.getLastColumn();
    out[nombre] = (lr > 0 && lc > 0) ? sh.getRange(1, 1, lr, lc).getValues() : [];
  }
  return JSON.stringify(out);
}

function crearHoja(ss, nombre, cabecera, filas) {
  let sh = ss.getSheetByName(nombre);
  if (!sh) sh = ss.insertSheet(nombre);
  sh.clear();
  const matriz = [cabecera].concat(filas || []);
  if (matriz.length > 0 && cabecera.length > 0) {
    sh.getRange(1, 1, matriz.length, cabecera.length).setValues(matriz);
  }
  return sh;
}

function anadirFilaTabla(env, tabla, obj) {
  const cols = SCHEMA_DEFINITIONS[tabla];
  assert(cols, `Esquema no encontrado: ${tabla}`);
  const sh = env.ss.getSheetByName(tabla) || env.ss.insertSheet(tabla);
  if (sh.getLastRow() === 0) {
    sh.getRange(1, 1, 1, cols.length).setValues([cols]);
  }
  const fila = cols.map(c => (obj[c] !== undefined ? obj[c] : ''));
  const nextRow = sh.getLastRow() + 1;
  sh.getRange(nextRow, 1, 1, cols.length).setValues([fila]);
}

function buscarCond(noche, clave) {
  const cond = (noche.condiciones || []).find(c => c.clave === clave);
  assert(cond, `Condición no encontrada: ${clave}`);
  return cond;
}

function poblarNochePerfecta(env, fecha, sufijo, opts = {}) {
  const idCuadre = `CUA_${sufijo}`;
  const cajasContadas = opts.cajasContadas !== undefined ? opts.cajasContadas : 1000;
  const dif = opts.dif !== undefined ? opts.dif : 0;
  const familia = opts.familia || 'VARIEDAD ALFA';
  const articulo = opts.articulo || 'TOMATE VARIEDAD ALFA I G';
  const envase = opts.envase || 'CAJA GENERICA';
  const causa = opts.causa !== undefined ? opts.causa : '';
  const notaCausa = opts.notaCausa !== undefined ? opts.notaCausa : '';
  const tipoResolucion = opts.tipoResolucion !== undefined ? opts.tipoResolucion : '';
  // Por defecto formato real DEV: IMPORTACIONES CONFIRMADA a las 19:02 Madrid (18:02Z en invierno),
  // CUADRES a las 19:08 Madrid (18:08Z) y CIERRE_DIA solo con parte a las 19:10.
  const horaImp = opts.horaImportacion !== undefined ? opts.horaImportacion : `${fecha}T18:02:00Z`;
  const horaCuadre = opts.horaCuadre !== undefined ? opts.horaCuadre : `${fecha}T18:08:00Z`;
  const horaParte = opts.horaParte !== undefined ? opts.horaParte : '19:10';

  if (opts.sinImportacion !== true && horaImp) {
    anadirFilaTabla(env, 'IMPORTACIONES', {
      id_importacion: `IMP_${sufijo}`,
      fecha_hora: horaImp,
      usuario: 'Encargado Demo',
      tipo_csv: 'VENTAS',
      hash: `HASH_${sufijo}`,
      documentos_nuevos: 1,
      estado: opts.estadoImportacion !== undefined ? opts.estadoImportacion : 'CONFIRMADA'
    });
  }

  anadirFilaTabla(env, 'CUADRES', {
    id_cuadre: idCuadre,
    familia,
    fecha_hora: horaCuadre,
    usuario: 'Encargado Demo',
    lineas_contadas: 1,
    lineas_con_diferencia: dif !== 0 ? 1 : 0,
    cajas_diferencia: dif,
    ids_ajustes: ''
  });

  anadirFilaTabla(env, 'CUADRE_LINEAS', {
    id_linea_cuadre: `CLN_${sufijo}_1`,
    id_cuadre: idCuadre,
    fecha,
    familia,
    articulo,
    envase,
    deberia: cajasContadas,
    hay: cajasContadas + dif,
    diferencia: dif,
    id_ajuste_cuadre: '',
    estado_revision: tipoResolucion ? 'CONFIRMADO' : '',
    id_confirmacion: '',
    tipo_resolucion: tipoResolucion,
    ids_movimientos: '',
    id_reproceso: '',
    fecha_hora: horaCuadre,
    usuario: 'Encargado Demo',
    causa,
    nota_causa: notaCausa
  });

  if (opts.sinCierre !== true && horaParte) {
    anadirFilaTabla(env, 'CIERRE_DIA', {
      fecha,
      paso: 'parte',
      estado: 'HECHO',
      usuario: 'Encargado Demo',
      hora: horaParte,
      nota: ''
    });
  }
}

function extraerScripts(nombreArchivo) {
  const html = fs.readFileSync(path.join(UI_DIR, nombreArchivo), 'utf8');
  const scripts = [];
  const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) scripts.push(m[1]);
  return scripts;
}

function crearEntornoVmUi(bridgeFn) {
  const nodos = new Map();
  const storage = new Map();

  function crearNodo(id) {
    const clases = new Set();
    const attrs = new Map();
    const listeners = {};
    return {
      id,
      innerHTML: '',
      textContent: '',
      value: '',
      children: [],
      style: { setProperty() {} },
      classList: {
        add(c) { clases.add(c); },
        remove(c) { clases.delete(c); },
        toggle(c, force) {
          if (force === undefined) {
            if (clases.has(c)) clases.delete(c);
            else clases.add(c);
          } else if (force) clases.add(c);
          else clases.delete(c);
        },
        contains(c) { return clases.has(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(ev, fn) {
        if (!listeners[ev]) listeners[ev] = [];
        listeners[ev].push(fn);
      },
      click() { (listeners.click || []).forEach(fn => fn({ preventDefault() {}, stopPropagation() {} })); },
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild(child) { this.children.push(child); },
      insertBefore() {},
      parentNode: null
    };
  }

  const localStorageMock = {
    getItem: k => (storage.has(String(k)) ? storage.get(String(k)) : null),
    setItem: (k, v) => { storage.set(String(k), String(v)); },
    removeItem: k => { storage.delete(String(k)); },
    clear: () => { storage.clear(); }
  };

  const sandbox = {
    window: {
      innerWidth: 1280,
      location: { hash: '' },
      localStorage: localStorageMock,
      matchMedia: () => ({ matches: true }),
      performance: { now: () => 0 },
      requestAnimationFrame: fn => fn(999),
      addEventListener() {},
      SLBridge: { call: bridgeFn || (() => Promise.resolve(null)) }
    },
    document: {
      readyState: 'complete',
      body: { classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } },
      getElementById: id => {
        if (!nodos.has(id)) nodos.set(id, crearNodo(id));
        return nodos.get(id);
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      createElement: tag => crearNodo(`el_${tag}`),
      addEventListener() {}
    },
    navigator: { onLine: true },
    setTimeout,
    clearTimeout,
    setInterval,
    clearInterval,
    Date,
    Math,
    Number,
    String,
    Boolean,
    Object,
    Array,
    Set,
    Map,
    JSON,
    Promise,
    Error,
    TypeError,
    RegExp,
    Intl,
    isFinite,
    isNaN,
    console: { log() {}, warn() {}, error() {} }
  };
  sandbox.window.window = sandbox.window;
  sandbox.localStorage = localStorageMock;
  sandbox.globalThis = sandbox;
  return { sandbox, nodos };
}

console.log('\n=== T-060: Panel «Fiabilidad» ===');

// ---------------------------------------------------------------------------
// 1. Histórico de 10 noches
// ---------------------------------------------------------------------------
test('1. Histórico de 10 noches: pct, familias (sin causa / escrita / auto), pendientes y cierre', () => {
  const env = crearEntorno();
  // 10 noches: 2026-11-21 .. 2026-11-30
  // Noche 1 (21): perfecta (0 dif)
  poblarNochePerfecta(env, '2026-11-21', 'N1', { cajasContadas: 1000, dif: 0 });
  // Noche 2 (22): familia con 6 cj dif SIN causa (pct 0.6% < 1%, pero familia falla)
  poblarNochePerfecta(env, '2026-11-22', 'N2', { cajasContadas: 1000, dif: 6, causa: '' });
  // Noche 3 (23): familia con 6 cj dif CON causa escrita -> CUMPLE
  poblarNochePerfecta(env, '2026-11-23', 'N3', { cajasContadas: 1000, dif: 6, causa: 'ERROR_CARGA' });
  // Noche 4 (24): familia con 6 cj dif CON causa automática (tipo_resolucion=CONFECCION) -> CUMPLE
  poblarNochePerfecta(env, '2026-11-24', 'N4', { cajasContadas: 1000, dif: 6, causa: '', tipoResolucion: 'CONFECCION' });
  // Noche 5 (25): pendiente abierto 30h antes del fin del día 25 -> NO_CUMPLE
  poblarNochePerfecta(env, '2026-11-25', 'N5', { cajasContadas: 1000, dif: 0 });
  anadirFilaTabla(env, 'PENDIENTES', {
    id_pendiente: 'PND_30H',
    fecha_negocio: '2026-11-24',
    motivo: 'STOCK_INSUFICIENTE',
    estado: 'RESUELTA',
    fecha_alta: '2026-11-24T17:00:00Z',
    fecha_resolucion: '2026-11-26T10:00:00Z'
  });
  // Noche 6 (26): el pendiente se resolvió el 26 a las 10:00Z (antes de las 23:59 del 26) -> no cuenta (CUMPLE)
  poblarNochePerfecta(env, '2026-11-26', 'N6', { cajasContadas: 1000, dif: 0 });
  // Noche 7 (27): cierre de 12 min (IMPORTACIONES 19:00 Madrid -> parte 19:12) -> NO_CUMPLE
  poblarNochePerfecta(env, '2026-11-27', 'N7', {
    cajasContadas: 1000,
    dif: 0,
    horaImportacion: '2026-11-27T18:00:00Z',
    horaCuadre: '2026-11-27T18:10:00Z',
    horaParte: '19:12'
  });
  // Noche 8 (28): solo parte en CIERRE_DIA y sin IMPORTACIONES -> SIN_DATO y cumple=false
  poblarNochePerfecta(env, '2026-11-28', 'N8', {
    cajasContadas: 1000,
    dif: 0,
    sinImportacion: true,
    horaParte: '19:11'
  });
  // Noche 9 (29): porcentaje >= 1% (20 / 1000 = 2%) -> NO_CUMPLE
  poblarNochePerfecta(env, '2026-11-29', 'N9', { cajasContadas: 1000, dif: 20, causa: 'ERROR_CARGA' });
  // Noche 10 (30): 8 / 1000 = 0.8% (< 1%) con causa -> CUMPLE
  poblarNochePerfecta(env, '2026-11-30', 'N10', { cajasContadas: 1000, dif: 8, causa: 'RECUENTO_ANTERIOR' });

  const svc = new FiabilidadService({
    repository: env.repo,
    propertiesService: crearPropiedadesMock({}),
    reloj: () => new Date('2026-11-30T21:00:00Z')
  });
  const noches = svc.calcularNoches({ desde: '2026-11-21', hasta: '2026-11-30' });
  assert.strictEqual(noches.length, 10, 'Deben aparecer las 10 noches');

  const porFecha = {};
  for (const n of noches) porFecha[n.fecha] = n;

  // Suma directa en N10
  assert.strictEqual(porFecha['2026-11-30'].cajas_contadas, 1000);
  assert.strictEqual(porFecha['2026-11-30'].cajas_diferencia, 8);
  assert.strictEqual(porFecha['2026-11-30'].pct, 0.8);
  assert.strictEqual(porFecha['2026-11-30'].cumple, true);

  // N2: 6 cj sin causa -> NO_CUMPLE
  assert.strictEqual(buscarCond(porFecha['2026-11-22'], 'porcentaje').estado, 'CUMPLE');
  assert.strictEqual(buscarCond(porFecha['2026-11-22'], 'familias').estado, 'NO_CUMPLE');
  assert.strictEqual(porFecha['2026-11-22'].cumple, false);

  // N3: 6 cj con causa escrita -> CUMPLE
  assert.strictEqual(buscarCond(porFecha['2026-11-23'], 'familias').estado, 'CUMPLE');
  assert.strictEqual(porFecha['2026-11-23'].cumple, true);

  // N4: 6 cj con causa automática CONFECCION_SIN_APUNTAR -> CUMPLE
  assert.strictEqual(buscarCond(porFecha['2026-11-24'], 'familias').estado, 'CUMPLE');
  assert.strictEqual(porFecha['2026-11-24'].familias[0].lineas[0].causa, 'CONFECCION_SIN_APUNTAR');
  assert.strictEqual(porFecha['2026-11-24'].familias[0].lineas[0].causa_automatica, true);
  assert.strictEqual(porFecha['2026-11-24'].cumple, true);

  // N5: pendiente abierto >24h el 25 -> NO_CUMPLE
  assert.strictEqual(porFecha['2026-11-25'].pendientes_viejos, 1);
  assert.strictEqual(buscarCond(porFecha['2026-11-25'], 'pendientes').estado, 'NO_CUMPLE');
  assert.strictEqual(porFecha['2026-11-25'].cumple, false);

  // N6: resuelto el 26 a las 10:00Z -> el 26 al final del día no cuenta
  assert.strictEqual(porFecha['2026-11-26'].pendientes_viejos, 0);
  assert.strictEqual(buscarCond(porFecha['2026-11-26'], 'pendientes').estado, 'CUMPLE');
  assert.strictEqual(porFecha['2026-11-26'].cumple, true);

  // N7: cierre de 12 min -> NO_CUMPLE
  assert.strictEqual(porFecha['2026-11-27'].duracion_cierre_min, 12);
  assert.strictEqual(buscarCond(porFecha['2026-11-27'], 'cierre').estado, 'NO_CUMPLE');
  assert.strictEqual(porFecha['2026-11-27'].cumple, false);

  // N8: cierre con 1 solo paso con hora -> SIN_DATO y cumple=false
  assert.strictEqual(porFecha['2026-11-28'].duracion_cierre_min, null);
  assert.strictEqual(buscarCond(porFecha['2026-11-28'], 'cierre').estado, 'SIN_DATO');
  assert.strictEqual(porFecha['2026-11-28'].cumple, false);

  // N9: 2% >= 1% -> NO_CUMPLE
  assert.strictEqual(porFecha['2026-11-29'].pct, 2);
  assert.strictEqual(buscarCond(porFecha['2026-11-29'], 'porcentaje').estado, 'NO_CUMPLE');
  assert.strictEqual(porFecha['2026-11-29'].cumple, false);
});

// ---------------------------------------------------------------------------
// 2. Racha (7 seguidas, fallo en medio, día con docs sin cuadre, festivo)
// ---------------------------------------------------------------------------
test('2. Racha: 7 noches seguidas, fallo en medio, día con docs sin cuadre y festivo sin actividad', () => {
  // Caso A: 7 noches seguidas con un domingo/festivo en medio sin docs ni cuadre
  const envA = crearEntorno();
  const fechasA = [
    '2026-11-22', '2026-11-23', '2026-11-24', // 3 noches
    // 2026-11-25 festivo sin docs ni cuadre -> NO rompe ni suma
    '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29' // 4 noches más = 7
  ];
  fechasA.forEach((f, idx) => poblarNochePerfecta(envA, f, `A${idx}`));
  const svcA = new FiabilidadService({
    repository: envA.repo,
    propertiesService: crearPropiedadesMock({}),
    reloj: () => new Date('2026-11-29T22:00:00Z')
  });
  const rachaA = svcA.racha();
  assert.strictEqual(rachaA.noches_seguidas, 7);
  assert.strictEqual(rachaA.listo_para_dejar_excel, true);

  // Caso B: fallo en medio reinicia la racha
  const envB = crearEntorno();
  poblarNochePerfecta(envB, '2026-11-24', 'B1');
  poblarNochePerfecta(envB, '2026-11-25', 'B2');
  poblarNochePerfecta(envB, '2026-11-26', 'B3');
  poblarNochePerfecta(envB, '2026-11-27', 'B4', { dif: 50, cajasContadas: 1000 }); // falla
  poblarNochePerfecta(envB, '2026-11-28', 'B5');
  poblarNochePerfecta(envB, '2026-11-29', 'B6');
  const svcB = new FiabilidadService({
    repository: envB.repo,
    propertiesService: crearPropiedadesMock({}),
    reloj: () => new Date('2026-11-29T22:00:00Z')
  });
  const rachaB = svcB.racha();
  assert.strictEqual(rachaB.noches_seguidas, 2);
  assert.strictEqual(rachaB.listo_para_dejar_excel, false);

  // Caso C: día con documentos en DOCUMENTOS y sin cuadre rompe la racha
  const envC = crearEntorno();
  poblarNochePerfecta(envC, '2026-11-25', 'C1');
  poblarNochePerfecta(envC, '2026-11-26', 'C2');
  anadirFilaTabla(envC, 'DOCUMENTOS', {
    id_documento: 'DOC_27',
    tipo_documento: 'SALIDA',
    serie: 'AVT27',
    numero: '101',
    fecha_documento: '2026-11-27',
    dia_carga: '2026-11-27',
    estado: 'PROCESADO'
  });
  poblarNochePerfecta(envC, '2026-11-28', 'C3');
  const svcC = new FiabilidadService({
    repository: envC.repo,
    propertiesService: crearPropiedadesMock({}),
    reloj: () => new Date('2026-11-28T22:00:00Z')
  });
  const rachaC = svcC.racha();
  assert.strictEqual(rachaC.noches_seguidas, 1, 'El día 27 con documentos sin cuadre debe romper la racha');
  assert.strictEqual(rachaC.listo_para_dejar_excel, false);
});

// ---------------------------------------------------------------------------
// 3. Causa: apiExplicarDiferencia solo toca causa/nota_causa, valida OTRA y rol
// ---------------------------------------------------------------------------
test('3. apiExplicarDiferencia: solo modifica causa y nota_causa, valida OTRA, lista cerrada y rol', () => {
  const env = crearEntorno();
  poblarNochePerfecta(env, '2026-11-30', 'E1', { cajasContadas: 500, dif: 8, causa: '' });

  const hojasAntes = JSON.parse(snapshotSpreadsheet(env.ss));

  // Causa inválida -> error
  assert.throws(() => ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    Codigo.apiExplicarDiferencia('CLN_E1_1', 'CAUSA_INVENTADA', '', {
      repository: env.repo,
      lockService: env.lock
    });
  }), /Causa no válida/i);

  // OTRA sin nota -> error
  assert.throws(() => ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    Codigo.apiExplicarDiferencia('CLN_E1_1', 'OTRA', '   ', {
      repository: env.repo,
      lockService: env.lock
    });
  }), /nota/i);

  // CONSULTA -> permiso denegado
  assert.throws(() => ejecutarComo('CONSULTA', 'Comercial Demo', () => {
    Codigo.apiExplicarDiferencia('CLN_E1_1', 'ERROR_CARGA', '', {
      repository: env.repo,
      lockService: env.lock
    });
  }), /Permiso denegado/);

  // ENCARGADO con OTRA y nota -> éxito
  const res = ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    return Codigo.apiExplicarDiferencia('CLN_E1_1', 'OTRA', 'Palet apartado en cámara 2', {
      repository: env.repo,
      lockService: env.lock
    });
  });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.causa, 'OTRA');
  assert.strictEqual(res.nota_causa, 'Palet apartado en cámara 2');

  const hojasDespues = JSON.parse(snapshotSpreadsheet(env.ss));
  for (const nombreHoja of Object.keys(hojasAntes)) {
    if (nombreHoja === 'CUADRE_LINEAS' || nombreHoja === 'LOG_OPERACIONES') continue;
    assert.deepStrictEqual(hojasDespues[nombreHoja], hojasAntes[nombreHoja], `Hoja ${nombreHoja} no debe cambiar`);
  }

  // En CUADRE_LINEAS solo cambiaron causa y nota_causa
  const cols = SCHEMA_DEFINITIONS.CUADRE_LINEAS;
  const idxCausa = cols.indexOf('causa');
  const idxNota = cols.indexOf('nota_causa');
  const filaAntes = hojasAntes.CUADRE_LINEAS[1];
  const filaDespues = hojasDespues.CUADRE_LINEAS[1];
  for (let i = 0; i < cols.length; i++) {
    if (i === idxCausa) assert.strictEqual(filaDespues[i], 'OTRA');
    else if (i === idxNota) assert.strictEqual(filaDespues[i], 'Palet apartado en cámara 2');
    else assert.deepStrictEqual(filaDespues[i], filaAntes[i], `Columna ${cols[i]} no debe cambiar`);
  }

  assert.strictEqual(CAUSAS_FIABILIDAD_.length, 7);
});

// ---------------------------------------------------------------------------
// 4. Hoja antigua (17 columnas sin causa ni nota_causa)
// ---------------------------------------------------------------------------
test('4. Hoja CUADRE_LINEAS antigua (17 columnas): lectura intacta y escritura añade las 2 al final sin mover filas', () => {
  const env = crearEntorno();
  const colsAntiguas = SCHEMA_DEFINITIONS.CUADRE_LINEAS.slice(0, 17);
  assert.strictEqual(colsAntiguas.includes('causa'), false);
  assert.strictEqual(colsAntiguas.includes('nota_causa'), false);

  anadirFilaTabla(env, 'CUADRES', {
    id_cuadre: 'CUA_OLD',
    familia: 'VARIEDAD BETA',
    fecha_hora: '2026-11-30T19:05:00Z',
    usuario: 'Encargado'
  });
  const fila1 = ['CLN_OLD_1', 'CUA_OLD', '2026-11-30', 'VARIEDAD BETA', 'TOMATE VARIEDAD BETA I G', 'CAJA A', 100, 92, -8, '', '', '', '', '', '', '2026-11-30T19:05:00Z', 'Encargado'];
  const fila2 = ['CLN_OLD_2', 'CUA_OLD', '2026-11-30', 'VARIEDAD BETA', 'TOMATE VARIEDAD BETA I GG', 'CAJA A', 200, 200, 0, '', '', '', '', '', '', '2026-11-30T19:05:00Z', 'Encargado'];
  crearHoja(env.ss, 'CUADRE_LINEAS', colsAntiguas, [fila1, fila2]);

  const snapAntesLectura = snapshotSpreadsheet(env.ss);
  const leido = ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    return Codigo.apiObtenerFiabilidad({ dias: 7 }, {
      repository: env.repo,
      propertiesService: crearPropiedadesMock({}),
      reloj: () => new Date('2026-11-30T21:00:00Z')
    });
  });
  assert.strictEqual(leido.noches.length, 1);
  assert.strictEqual(snapshotSpreadsheet(env.ss), snapAntesLectura, 'La lectura no debe tocar una hoja antigua');
  assert.strictEqual(env.ss.getSheetByName('CUADRE_LINEAS').getLastColumn(), 17);

  // Ahora escribimos causa en la primera fila
  ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    Codigo.apiExplicarDiferencia('CLN_OLD_1', 'GRUPAJE_DIA_CARGA', 'Albarán del día siguiente', {
      repository: env.repo,
      lockService: env.lock
    });
  });

  const sh = env.ss.getSheetByName('CUADRE_LINEAS');
  assert.strictEqual(sh.getLastColumn(), 19, 'Debe haber añadido exactamente 2 columnas al final');
  const vals = sh.getRange(1, 1, 3, 19).getValues();
  assert.strictEqual(vals[0][17], 'causa');
  assert.strictEqual(vals[0][18], 'nota_causa');
  assert.deepStrictEqual(vals[1].slice(0, 17), fila1);
  assert.strictEqual(vals[1][17], 'GRUPAJE_DIA_CARGA');
  assert.strictEqual(vals[1][18], 'Albarán del día siguiente');
  assert.deepStrictEqual(vals[2].slice(0, 17), fila2);
});

// ---------------------------------------------------------------------------
// 5. Umbrales configurables y respaldo ante JSON roto
// ---------------------------------------------------------------------------
test('5. Umbrales configurables (FIABILIDAD_UMBRALES) y respaldo ante JSON roto', () => {
  const env = crearEntorno();
  // Diferencia de 15 / 1000 = 1.5% con causa -> falla con pct: 1, cumple con pct: 2
  poblarNochePerfecta(env, '2026-11-30', 'U1', { cajasContadas: 1000, dif: 15, causa: 'ERROR_CARGA' });

  const svcDefecto = new FiabilidadService({
    repository: env.repo,
    propertiesService: crearPropiedadesMock({}),
    reloj: () => new Date('2026-11-30T21:00:00Z')
  });
  assert.strictEqual(svcDefecto.obtenerFiabilidad({ dias: 7 }).noches[0].cumple, false);

  const svcPct2 = new FiabilidadService({
    repository: env.repo,
    propertiesService: crearPropiedadesMock({ FIABILIDAD_UMBRALES: JSON.stringify({ pct: 2 }) }),
    reloj: () => new Date('2026-11-30T21:00:00Z')
  });
  const resPct2 = svcPct2.obtenerFiabilidad({ dias: 7 });
  assert.strictEqual(resPct2.umbrales.pct, 2);
  assert.strictEqual(resPct2.noches[0].cumple, true);

  const svcRoto = new FiabilidadService({
    repository: env.repo,
    propertiesService: crearPropiedadesMock({ FIABILIDAD_UMBRALES: '{json_roto' }),
    reloj: () => new Date('2026-11-30T21:00:00Z')
  });
  const resRoto = svcRoto.obtenerFiabilidad({ dias: 7 });
  assert.strictEqual(resRoto.umbrales.pct, 1);
  assert.strictEqual(resRoto.noches[0].cumple, false);
});

// ---------------------------------------------------------------------------
// 6. Solo lectura (apiObtenerFiabilidad y herramienta `fiabilidad` del asistente)
// ---------------------------------------------------------------------------
test('6. Solo lectura byte a byte en apiObtenerFiabilidad y herramienta `fiabilidad` del asistente', () => {
  const env = crearEntorno();
  poblarNochePerfecta(env, '2026-11-29', 'RO1');
  poblarNochePerfecta(env, '2026-11-30', 'RO2');
  const snapAntes = snapshotSpreadsheet(env.ss);

  const props = crearPropiedadesMock({});
  const reloj = () => new Date('2026-11-30T21:00:00Z');

  ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    const rApi = Codigo.apiObtenerFiabilidad({ dias: 14 }, {
      repository: env.repo,
      propertiesService: props,
      reloj
    });
    assert.strictEqual(rApi.noches.length, 2);

    const herr = new HerramientasAgente({
      repository: env.repo,
      propertiesService: props,
      reloj
    });
    const rHerr = herr.ejecutar('fiabilidad', { dias: 100 });
    assert.strictEqual(rHerr.dias, 60, 'La herramienta debe recortar a 60 días');
    assert.strictEqual(rHerr.racha.noches_seguidas, 2);
    assert.strictEqual(rHerr.noches.length, 2);
  });

  assert.strictEqual(snapshotSpreadsheet(env.ss), snapAntes, 'Ninguna lectura debe modificar ninguna hoja');

  // Esquemas: ESQUEMAS_HERRAMIENTAS_ sigue en 10 y obtenerEsquemasPorRol_ incluye fiabilidad
  assert.strictEqual(ESQUEMAS_HERRAMIENTAS_.length, 10);
  const nombresPreg = obtenerEsquemasPorRol_('CONSULTA', 'preguntar').map(e => e.name);
  const nombresRev = obtenerEsquemasPorRol_('ENCARGADO', 'revision').map(e => e.name);
  assert.ok(nombresPreg.includes('fiabilidad'), 'fiabilidad debe estar en preguntar');
  assert.ok(nombresRev.includes('fiabilidad'), 'fiabilidad debe estar en revision');
});

// ---------------------------------------------------------------------------
// 7. Seguridad: sin sesión, CONSULTA, recorte a 60 y filtro infra JSON
// ---------------------------------------------------------------------------
test('7. Seguridad: sin sesión, CONSULTA, dias=1000->60 y opciones JSON de infraestructura ignoradas', () => {
  const env = crearEntorno();
  poblarNochePerfecta(env, '2026-11-30', 'SEC1', { cajasContadas: 500, dif: 7, causa: '' });

  // Sin sesión
  assert.throws(() => Codigo.apiObtenerFiabilidad({ dias: 7 }), /Acceso no autorizado/);
  assert.throws(() => Codigo.apiExplicarDiferencia('CLN_SEC1_1', 'ERROR_CARGA', ''), /Acceso no autorizado/);

  // CONSULTA
  assert.throws(() => ejecutarComo('CONSULTA', 'Comercial', () => {
    Codigo.apiObtenerFiabilidad({ dias: 7 }, { repository: env.repo });
  }), /Permiso denegado/);

  // Recorte dias=1000 -> 60
  const r60 = ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    return Codigo.apiObtenerFiabilidad({ dias: 1000 }, {
      repository: env.repo,
      propertiesService: crearPropiedadesMock({}),
      reloj: () => new Date('2026-11-30T21:00:00Z')
    });
  });
  assert.strictEqual(r60.dias, 60);

  // Opciones planas JSON del navegador ({ lockService: {} }) son ignoradas y se usa LockService global real
  let waitCalls = 0;
  let releaseCalls = 0;
  const prevLock = global.LockService;
  global.LockService = {
    getScriptLock: () => ({
      waitLock: () => { waitCalls++; },
      releaseLock: () => { releaseCalls++; }
    })
  };
  try {
    ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
      Codigo.apiExplicarDiferencia('CLN_SEC1_1', 'ERROR_CARGA', 'Carga revisada', {
        repository: env.repo,
        lockService: {} // objeto plano JSON: debe ignorarse
      });
    });
    assert.strictEqual(waitCalls, 1, 'Debe usar el LockService global real al recibir lockService: {}');
    assert.strictEqual(releaseCalls, 1);
  } finally {
    if (prevLock === undefined) delete global.LockService;
    else global.LockService = prevLock;
  }
});

// ---------------------------------------------------------------------------
// 8. Pantalla (VM) con datos reales devueltos por los servicios + cierre: null
// ---------------------------------------------------------------------------
test('8. Pantalla (VM): Cierre 3/7 y 7/7, detalle con noche desplegada + SVG, vacío e Inicio/Cierre con cierre: null', () => {
  // 8a. Construimos 3 noches seguidas reales tras 1 noche con diferencia sin causa
  const env3 = crearEntorno();
  poblarNochePerfecta(env3, '2026-11-27', 'U3A', { cajasContadas: 500, dif: 8, causa: '' });
  poblarNochePerfecta(env3, '2026-11-28', 'U3B');
  poblarNochePerfecta(env3, '2026-11-29', 'U3C');
  poblarNochePerfecta(env3, '2026-11-30', 'U3D');
  const datos3 = ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    return Codigo.apiObtenerFiabilidad({ dias: 30 }, {
      repository: env3.repo,
      propertiesService: crearPropiedadesMock({}),
      reloj: () => new Date('2026-11-30T21:00:00Z')
    });
  });
  assert.strictEqual(datos3.racha.noches_seguidas, 3);

  // 8b. Construimos 7 noches seguidas reales
  const env7 = crearEntorno();
  ['2026-11-24', '2026-11-25', '2026-11-26', '2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30']
    .forEach((f, i) => poblarNochePerfecta(env7, f, `U7_${i}`));
  const datos7 = ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    return Codigo.apiObtenerFiabilidad({ dias: 7 }, {
      repository: env7.repo,
      propertiesService: crearPropiedadesMock({}),
      reloj: () => new Date('2026-11-30T21:00:00Z')
    });
  });
  assert.strictEqual(datos7.racha.listo_para_dejar_excel, true);

  // 8c. Objeto real vacío (sin cuadres)
  const envVacio = crearEntorno();
  const datosVacio = ejecutarComo('ENCARGADO', 'Encargado Demo', () => {
    return Codigo.apiObtenerFiabilidad({ dias: 30 }, {
      repository: envVacio.repo,
      propertiesService: crearPropiedadesMock({}),
      reloj: () => new Date('2026-11-30T21:00:00Z')
    });
  });
  assert.strictEqual(datosVacio.noches.length, 0);

  // Cargamos fiabilidad.html, cierre.html y app.html en VM
  const { sandbox, nodos } = crearEntornoVmUi();
  const ctx = vm.createContext(sandbox);
  for (const sc of extraerScripts('fiabilidad.html')) vm.runInContext(sc, ctx);
  for (const sc of extraerScripts('cierre.html')) vm.runInContext(sc, ctx);
  for (const sc of extraerScripts('app.html')) vm.runInContext(sc, ctx);

  // Línea de Cierre con 3/7
  sandbox.window.SLCierre.renderFiabilidadLinea(datos3);
  const html3 = nodos.get('cierreFiabilidadLinea').innerHTML;
  assert.ok(html3.includes('Fiabilidad · 3 de 7 noches'), `Debe mostrar 3 de 7 noches: ${html3}`);
  assert.ok(html3.includes('sl3-fiab-dot is-ok'), 'Debe pintar puntos verdes');
  assert.ok(html3.includes('sl3-fiab-dot is-fail'), 'Debe pintar punto rojo para la noche fallida');

  // Línea de Cierre con 7/7
  sandbox.window.SLCierre.renderFiabilidadLinea(datos7);
  const html7 = nodos.get('cierreFiabilidadLinea').innerHTML;
  assert.ok(html7.includes('7 de 7: ya podéis dejar el Excel'), `Debe mostrar mensaje de 7 de 7: ${html7}`);

  // Detalle con noche desplegada (2026-11-27 con línea sin causa) + gráfico SVG
  sandbox.window.SLFiabilidad.render(datos3);
  sandbox.window.SLFiabilidad.abrirNoche('2026-11-27');
  const htmlLista = nodos.get('fiabilidadLista').innerHTML;
  const htmlGrafico = nodos.get('fiabilidadGrafico').innerHTML;
  assert.ok(htmlGrafico.includes('<svg'), 'Debe renderizar gráfico SVG');
  assert.ok(htmlGrafico.includes('1%'), 'El SVG debe mostrar el umbral 1%');
  assert.ok(htmlLista.includes('data-fiab-causa="CLN_U3A_1"'), 'Debe mostrar selector de causa en línea sin causa');
  assert.ok(htmlLista.includes('sl3-control'), 'Los controles deben usar la clase común .sl3-control');
  assert.ok(htmlLista.includes('Guardar causa'), 'Debe mostrar botón Guardar causa');

  // Pantalla vacía
  sandbox.window.SLFiabilidad.render(datosVacio);
  assert.strictEqual(nodos.get('fiabilidadVacio').classList.contains('sl-hidden'), false, 'Debe mostrar bloque vacío');
  assert.strictEqual(nodos.get('fiabilidadLista').innerHTML, '');

  // Regresión: Inicio y Cierre siguen pintándose con cierre: null (objeto real de InicioService)
  const inicioReal = new InicioService({
    repository: envVacio.repo,
    reloj: () => new Date('2026-11-30T21:00:00Z')
  }).obtenerInicio();
  assert.strictEqual(inicioReal.cierre, null);
  assert.doesNotThrow(() => sandbox.window.SLApp.renderInicio(inicioReal));
  assert.doesNotThrow(() => sandbox.window.SLCierre.renderInicio(inicioReal));
  assert.doesNotThrow(() => sandbox.window.SLCierre.renderFiabilidadLinea(null));
});

// ---------------------------------------------------------------------------
// 9. Sin propiedades de clase estáticas y AgenteNucleo sin APIs de Google
// ---------------------------------------------------------------------------
test('9. FiabilidadService sin static fields y AgenteNucleo sin referencias a APIs de Google', () => {
  const srcFiab = fs.readFileSync(path.join(SRC_DIR, 'FiabilidadService.js'), 'utf8');
  assert.strictEqual(/^\s*static\s+[A-Za-z0-9_$]+\s*=/m.test(srcFiab), false, 'No debe haber propiedades de clase estáticas');

  const srcNucleo = fs.readFileSync(path.join(SRC_DIR, 'agente', 'AgenteNucleo.js'), 'utf8');
  const apisGoogle = ['SpreadsheetApp', 'PropertiesService', 'CacheService', 'LockService', 'UrlFetchApp', 'DriveApp', 'Session'];
  for (const api of apisGoogle) {
    assert.strictEqual(srcNucleo.includes(api), false, `AgenteNucleo.js no debe referenciar ${api}`);
  }
});

// ---------------------------------------------------------------------------
// 10. Corrección 1: duración del cierre con horas reales (IMPORTACIONES, CUADRES, CIERRE_DIA en Madrid)
// ---------------------------------------------------------------------------
test('10. Corrección 1: horas reales (IMPORTACIONES 19:02, CUADRES 19:09, parte 19:11 -> 9 min), sin importación -> SIN_DATO, estado != CONFIRMADA ignorado y UTC->Madrid', () => {
  const env = crearEntorno();

  // Caso A (invierno CET = UTC+1): IMPORTACIONES 19:02 (18:02Z), CUADRES 19:09 (18:09Z), CIERRE_DIA solo parte 19:11 -> 9 min y CUMPLE
  poblarNochePerfecta(env, '2026-11-26', 'C1A', {
    horaImportacion: '2026-11-26T18:02:00Z',
    horaCuadre: '2026-11-26T18:09:00Z',
    horaParte: '19:11'
  });

  // Caso B: solo fila de parte en CIERRE_DIA y sin IMPORTACIONES -> SIN_DATO
  poblarNochePerfecta(env, '2026-11-27', 'C1B', {
    sinImportacion: true,
    horaCuadre: '2026-11-27T18:09:00Z',
    horaParte: '19:11'
  });

  // Caso C: importación con estado != CONFIRMADA (fila desplazada/error) se ignora -> si es la única, SIN_DATO
  poblarNochePerfecta(env, '2026-11-28', 'C1C', {
    horaImportacion: '2026-11-28T18:02:00Z',
    estadoImportacion: 'BORRADOR',
    horaCuadre: '2026-11-28T18:09:00Z',
    horaParte: '19:11'
  });

  // Caso D: fila anterior con estado != CONFIRMADA a las 17:00 Madrid se ignora y se usa la CONFIRMADA de las 19:02 Madrid -> 9 min y CUMPLE
  anadirFilaTabla(env, 'IMPORTACIONES', {
    id_importacion: 'IMP_DESPLAZADA',
    fecha_hora: '2026-11-29T16:00:00Z',
    usuario: 'Encargado Demo',
    tipo_csv: 'COMPRAS',
    hash: 'H_DESC',
    documentos_nuevos: 0,
    estado: 'ERROR'
  });
  poblarNochePerfecta(env, '2026-11-29', 'C1D', {
    horaImportacion: '2026-11-29T18:02:00Z',
    horaCuadre: '2026-11-29T18:09:00Z',
    horaParte: '19:11'
  });

  // Caso E (verano CEST = UTC+2): 17:02Z = 19:02 Madrid, 17:09Z = 19:09 Madrid, parte 19:11 -> 9 min y CUMPLE
  poblarNochePerfecta(env, '2026-07-15', 'C1E', {
    horaImportacion: '2026-07-15T17:02:00Z',
    horaCuadre: '2026-07-15T17:09:00Z',
    horaParte: '19:11'
  });

  const snapAntes = snapshotSpreadsheet(env.ss);
  const svc = new FiabilidadService({
    repository: env.repo,
    propertiesService: crearPropiedadesMock({}),
    reloj: () => new Date('2026-11-30T21:00:00Z')
  });
  const noches = svc.calcularNoches();
  const porFecha = {};
  for (const n of noches) porFecha[n.fecha] = n;

  // Caso A
  assert.strictEqual(porFecha['2026-11-26'].duracion_cierre_min, 9);
  assert.strictEqual(buscarCond(porFecha['2026-11-26'], 'cierre').estado, 'CUMPLE');
  assert.strictEqual(porFecha['2026-11-26'].cumple, true);

  // Caso B
  assert.strictEqual(porFecha['2026-11-27'].duracion_cierre_min, null);
  assert.strictEqual(buscarCond(porFecha['2026-11-27'], 'cierre').estado, 'SIN_DATO');
  assert.strictEqual(porFecha['2026-11-27'].cumple, false);

  // Caso C
  assert.strictEqual(porFecha['2026-11-28'].duracion_cierre_min, null);
  assert.strictEqual(buscarCond(porFecha['2026-11-28'], 'cierre').estado, 'SIN_DATO');
  assert.strictEqual(porFecha['2026-11-28'].cumple, false);

  // Caso D
  assert.strictEqual(porFecha['2026-11-29'].duracion_cierre_min, 9);
  assert.strictEqual(buscarCond(porFecha['2026-11-29'], 'cierre').estado, 'CUMPLE');
  assert.strictEqual(porFecha['2026-11-29'].cumple, true);

  // Caso E (verano CEST)
  assert.strictEqual(porFecha['2026-07-15'].duracion_cierre_min, 9);
  assert.strictEqual(buscarCond(porFecha['2026-07-15'], 'cierre').estado, 'CUMPLE');
  assert.strictEqual(porFecha['2026-07-15'].cumple, true);

  // Solo lectura verificada
  assert.strictEqual(snapshotSpreadsheet(env.ss), snapAntes, 'Leer IMPORTACIONES y CUADRES debe ser solo lectura');
});

console.log(`\nT-060 completado: ${pasadas} pruebas superadas.\n`);
