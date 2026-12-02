/**
 * STOCK-LIGHT — Test Suite T-054b: Inicio sin cierre y resiliencia de caché local
 *
 * Verifica en VM todos los puntos de aceptación del ticket T-054b:
 * 1. SLCierre.renderInicio sin cierre / cierre: null y actualizarLineaCierreV3(null, false) no lanzan y ocultan la línea y el globo móvil.
 * 2. SLApp.renderInicio con cierre: null y con cierre sin pasos no lanza y pinta variedades.
 * 3. cargarInicio con copia rota en localStorage borra la copia, registra en console.error y llama a apiObtenerInicio.
 * 4. cargarInicio cuando falla pintar datos frescos no los guarda en localStorage y muestra el estado de error, incluso tras pintar copia previa.
 * 5. INICIO_CACHE_ESQUEMA subido: una copia con el esquema anterior ('5') no se lee.
 *
 * Ejecutable: node test/t054b_inicio_sin_cierre.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const UI_DIR = path.resolve(__dirname, '..', 'src', 'ui');

function extraerScripts(nombreArchivo) {
  const html = fs.readFileSync(path.join(UI_DIR, nombreArchivo), 'utf8');
  const scripts = [];
  const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) scripts.push(m[1]);
  return scripts;
}

function crearEntornoVm(opciones = {}) {
  const nodos = new Map();
  const storage = new Map();
  const erroresConsola = [];

  function crearNodo(id) {
    const clases = new Set();
    const attrs = new Map();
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
          } else if (force) {
            clases.add(c);
          } else {
            clases.delete(c);
          }
        },
        contains(c) { return clases.has(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild() {},
      insertBefore() {},
      parentNode: null
    };
  }

  const localStorageMock = {
    _map: storage,
    getItem: k => (storage.has(String(k)) ? storage.get(String(k)) : null),
    setItem: (k, v) => { storage.set(String(k), String(v)); },
    removeItem: k => { storage.delete(String(k)); },
    clear: () => { storage.clear(); }
  };

  const consoleMock = {
    log: () => {},
    warn: () => {},
    error: (...args) => { erroresConsola.push(args); }
  };

  const sandbox = {
    window: {
      innerWidth: opciones.innerWidth || 1280,
      localStorage: localStorageMock,
      matchMedia: () => ({ matches: true }),
      performance: { now: () => 0 },
      requestAnimationFrame: fn => fn(999),
      addEventListener() {},
      SLBridge: opciones.bridge || null
    },
    document: {
      readyState: 'loading',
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
    console: consoleMock
  };
  sandbox.window.window = sandbox.window;
  sandbox.localStorage = localStorageMock;

  vm.createContext(sandbox);
  for (const s of extraerScripts('comun.html')) vm.runInContext(s, sandbox);
  for (const s of extraerScripts('cierre.html')) vm.runInContext(s, sandbox);
  for (const s of extraerScripts('app.html')) vm.runInContext(s, sandbox);

  return { sandbox, nodos, storage, erroresConsola };
}

function inicioValido(overrides = {}) {
  return Object.assign({
    fecha_referencia: '2026-12-02',
    total: 42,
    serie: [{ fecha: '2026-12-02', stock: 42, entradas: 10, salidas: 0, cambios: 0, destrio: 0 }],
    resumen_hoy: { fecha: '2026-12-02', entran: 10, salen: 0, cambios: 0, destrio: 0, quedan: 42, texto: 'Hoy: entran 10' },
    ultimos_dias: [{ fecha: '2026-12-02', entran: 10, salen: 0, cambios: 0, ajustes: 0, destrio: 0, quedan: 42 }],
    variedades: [{
      grupo: 'SOLAR FICTICIO',
      cajas: 42,
      sale_primero: '2026-11-30',
      dias: 2,
      color: '#4FA37C',
      tipos: [{ tipo: 'Granel', cajas: 42, color: '#4FA37C' }],
      partidas: [{ id_capa: 'CAPA-1', articulo: 'SOLAR GG', envase: 'CAJA A', fecha: '2026-11-30', cajas: 42 }]
    }],
    pendientes: { total: 0 },
    destrio7: 0,
    importado_hasta: { compras: '2026-12-02', ventas: '2026-12-02' },
    ultimos: [],
    ultimo_movimiento_hora: '2026-12-02T10:00:00Z',
    cierre: null
  }, overrides);
}

let passed = 0;
let failed = 0;

async function runTest(nombre, fn) {
  try {
    await fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     Error: ${err.message}`);
    if (err.stack) console.error(err.stack.split('\n').slice(1, 5).join('\n'));
    failed++;
  }
}

(async function main() {
  console.log('\n================================================================');
  console.log(' TEST SUITE T-054b — INICIO SIN CIERRE Y CACHÉ LOCAL');
  console.log('================================================================\n');

  // 1. SLCierre.renderInicio sin cierre / cierre: null y actualizarLineaCierreV3(null, false)
  await runTest('1. SLCierre.renderInicio sin cierre / cierre: null y actualizarLineaCierreV3(null, false) no lanzan y ocultan la línea y globo', () => {
    const { sandbox, nodos } = crearEntornoVm();
    const linea = sandbox.document.getElementById('inicioCierreLinea');
    const badgeMob = sandbox.document.getElementById('navMobCierreBadge');
    const badgeDesk = sandbox.document.getElementById('navCierreBadge');

    assert.doesNotThrow(() => sandbox.window.SLCierre.renderInicio({ total: 10 }));
    assert.strictEqual(linea.classList.contains('sl-hidden'), true, 'Línea de cierre debe quedar oculta sin cierre');
    assert.strictEqual(badgeMob.classList.contains('sl-hidden'), true, 'Globo móvil debe quedar oculto sin cierre');
    assert.strictEqual(badgeDesk.classList.contains('sl-hidden'), true, 'Badge de escritorio debe quedar oculto');

    linea.classList.remove('sl-hidden');
    badgeMob.classList.remove('sl-hidden');
    assert.doesNotThrow(() => sandbox.window.SLCierre.renderInicio({ total: 10, cierre: null }));
    assert.strictEqual(linea.classList.contains('sl-hidden'), true, 'Línea de cierre debe quedar oculta con cierre: null');
    assert.strictEqual(badgeMob.classList.contains('sl-hidden'), true, 'Globo móvil debe quedar oculto con cierre: null');

    linea.classList.remove('sl-hidden');
    badgeMob.classList.remove('sl-hidden');
    assert.doesNotThrow(() => sandbox.window.SLCierre.actualizarLineaCierreV3(null, false));
    assert.strictEqual(linea.classList.contains('sl-hidden'), true, 'actualizarLineaCierreV3(null, false) oculta la línea');
    assert.strictEqual(badgeMob.classList.contains('sl-hidden'), true, 'actualizarLineaCierreV3(null, false) oculta el globo móvil');
    assert.ok(nodos.has('inicioCierreLinea'));
  });

  // 2. SLApp.renderInicio con cierre: null y con cierre sin pasos
  await runTest('2. SLApp.renderInicio con cierre: null y con cierre sin pasos no lanza y pinta las variedades', () => {
    const { sandbox } = crearEntornoVm();
    sandbox.window.SLApp.establecerUsuario({ nombre: 'Ana Prueba', rol: 'ENCARGADO' });

    assert.doesNotThrow(() => sandbox.window.SLApp.renderInicio(inicioValido({ cierre: null })));
    const listaVar = sandbox.document.getElementById('inicioVariedadesBody');
    assert.ok(listaVar.innerHTML.includes('Solar Ficticio'), 'Debe pintar las variedades con cierre: null');
    assert.strictEqual(sandbox.document.getElementById('inicioCierreLinea').classList.contains('sl-hidden'), true);

    assert.doesNotThrow(() => sandbox.window.SLApp.renderInicio(inicioValido({
      cierre: { hechos: 2, siguiente: 3, siguiente_titulo: 'Cambios de confección' }
    })));
    assert.strictEqual(sandbox.document.getElementById('inicioCierreLinea').classList.contains('sl-hidden'), false);
    assert.ok(sandbox.document.getElementById('inicioCierreTitulo').textContent.includes('2 de 6'));
  });

  // 3. cargarInicio con copia rota en localStorage borra la copia y llama a apiObtenerInicio
  await runTest('3. cargarInicio con copia rota en localStorage no lanza, borra la copia y llama a apiObtenerInicio', async () => {
    let llamadasApi = 0;
    const frescos = inicioValido({ total: 99, cierre: null });
    const bridge = {
      call(fn) {
        if (fn === 'apiObtenerInicio') {
          llamadasApi++;
          return Promise.resolve(frescos);
        }
        return Promise.resolve(null);
      }
    };
    const { sandbox, storage, erroresConsola } = crearEntornoVm({ bridge });
    sandbox.window.SLApp.establecerUsuario({ nombre: 'Ana Prueba', rol: 'ENCARGADO' });
    const clave = sandbox.window.SLApp.claveCacheInicioLocal();

    // Copia con data rota: variedades contiene null -> renderVariedades() lanza TypeError
    storage.set(clave, JSON.stringify({
      clave,
      guardadoEn: '2026-12-01T10:00:00Z',
      data: { total: 10, variedades: [null] }
    }));

    // Comprobar que al fallar la pintura de caché, se borra antes de resolver la petición
    let borradaAntesDeResolver = false;
    let resolverApi;
    bridge.call = (fn) => {
      if (fn === 'apiObtenerInicio') {
        llamadasApi++;
        borradaAntesDeResolver = !storage.has(clave);
        return new Promise(resolve => { resolverApi = resolve; });
      }
      return Promise.resolve(null);
    };

    const promesa = sandbox.window.SLApp.cargarInicio();
    assert.strictEqual(llamadasApi, 1, 'Debe llamar a apiObtenerInicio pese a la copia rota');
    assert.strictEqual(borradaAntesDeResolver, true, 'Debe haber borrado la copia rota de localStorage');
    assert.ok(erroresConsola.length >= 1, 'Debe registrar el fallo de pintura de la copia en console.error');

    resolverApi(frescos);
    await promesa;
    assert.strictEqual(storage.has(clave), true, 'Tras pintar bien los datos frescos, guarda la copia buena');
    assert.strictEqual(JSON.parse(storage.get(clave)).data.total, 99);
  });

  // 4. cargarInicio cuando falla pintar datos frescos: no guarda en localStorage y muestra error (también tras copia previa)
  await runTest('4. cargarInicio cuando falla pintar datos frescos no los guarda y muestra error, incluso si antes se pintó copia', async () => {
    const bridge = {
      call(fn) {
        if (fn === 'apiObtenerInicio') {
          return Promise.resolve({ total: 55, variedades: [null] });
        }
        return Promise.resolve(null);
      }
    };
    const { sandbox, storage, erroresConsola } = crearEntornoVm({ bridge });
    sandbox.window.SLApp.establecerUsuario({ nombre: 'Ana Prueba', rol: 'ENCARGADO' });
    const clave = sandbox.window.SLApp.claveCacheInicioLocal();

    // 4a. Sin copia previa
    await sandbox.window.SLApp.cargarInicio();
    assert.strictEqual(storage.has(clave), false, 'No debe guardar datos frescos que fallaron al pintar');
    assert.strictEqual(sandbox.document.getElementById('estadoError').classList.contains('sl-hidden'), false, 'Debe mostrar estado de error');
    assert.strictEqual(
      sandbox.document.getElementById('lblErrorMensaje').textContent,
      'No se ha podido mostrar Inicio. Avisa al responsable.'
    );
    assert.ok(erroresConsola.length >= 1, 'Debe registrar detalle en console.error');

    // 4b. Con copia válida pintada antes: también debe mostrar error y NO sobrescribir localStorage con datos rotos
    const copiaBuena = inicioValido({ total: 42, cierre: null });
    storage.set(clave, JSON.stringify({
      clave,
      guardadoEn: '2026-12-01T10:00:00Z',
      data: copiaBuena
    }));
    sandbox.document.getElementById('estadoError').classList.add('sl-hidden');

    await sandbox.window.SLApp.cargarInicio();
    assert.strictEqual(JSON.parse(storage.get(clave)).data.total, 42, 'No debe sobrescribir la copia con datos frescos rotos');
    assert.strictEqual(sandbox.document.getElementById('estadoError').classList.contains('sl-hidden'), false, 'Debe mostrar estado de error aunque ya hubiese copia pintada');
    assert.strictEqual(
      sandbox.document.getElementById('lblErrorMensaje').textContent,
      'No se ha podido mostrar Inicio. Avisa al responsable.'
    );
  });

  // 5. Esquema nuevo en INICIO_CACHE_ESQUEMA: copia con esquema anterior ('5') no se lee
  await runTest('5. INICIO_CACHE_ESQUEMA subido: una copia del esquema anterior no se lee', async () => {
    let llamadasApi = 0;
    const bridge = {
      call(fn) {
        if (fn === 'apiObtenerInicio') {
          llamadasApi++;
          return Promise.resolve(inicioValido({ total: 77, cierre: null }));
        }
        return Promise.resolve(null);
      }
    };
    const { sandbox, storage, erroresConsola } = crearEntornoVm({ bridge });
    sandbox.window.SLApp.establecerUsuario({ nombre: 'Ana Prueba', rol: 'ENCARGADO' });

    const esquemaNuevo = sandbox.window.SLApp.INICIO_CACHE_ESQUEMA;
    assert.ok(Number(esquemaNuevo) > 5, `INICIO_CACHE_ESQUEMA debe ser > 5 (actual: ${esquemaNuevo})`);

    const claveVieja = sandbox.window.SLApp.claveCacheInicioLocal('5');
    const claveNueva = sandbox.window.SLApp.claveCacheInicioLocal();
    assert.notStrictEqual(claveNueva, claveVieja);

    // Guardar copia rota en el esquema antiguo '5'
    storage.set(claveVieja, JSON.stringify({
      clave: claveVieja,
      guardadoEn: '2026-12-01T08:00:00Z',
      data: { total: 10, variedades: 'roto_esquema_5' }
    }));

    await sandbox.window.SLApp.cargarInicio();
    assert.strictEqual(llamadasApi, 1);
    assert.strictEqual(erroresConsola.length, 0, 'La copia del esquema anterior ni siquiera debe intentarse pintar');
    assert.strictEqual(JSON.parse(storage.get(claveNueva)).data.total, 77);
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-054b: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
})();
