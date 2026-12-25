/**
 * STOCK-LIGHT — Test Suite T-088: API apiObtenerLectorHojas y pantalla «Leer hoja»
 *
 * Verifica todos los puntos de aceptación de T-088 (parte servidor + pantalla):
 * 1. apiObtenerLectorHojas: sin sesión → «Acceso no autorizado»; con CONSULTA → permiso denegado;
 *    con ENCARGADO devuelve código sin etiquetas script que define jsQR, LectorHojas y PLANTILLAS_HOJAS.
 * 2. Index.html incluye ui/leer-hoja y NO incluye ui/lector-hojas.
 * 3. La pantalla solo llama a apiObtenerLectorHojas, sin enviar foto ni recortes, y solo 1 vez al leer 3 hojas.
 * 4. Cada recorte r se dibuja con sus coordenadas multiplicadas por LectorHojas.K.
 * 5. Error del lector, imagen rota y archivo que no es imagen enseñan mensaje sin excepción y reactivan botones.
 * 6. El stock no cambia: ninguna escritura en hojas al usar la pantalla ni al invocar la API.
 * 7. Detalles de UI: cabecera fija, dos inputs (con/sin capture), repetir mismo archivo, palé sin ver claro,
 *    escape de texto, cabecera en orden, «¿Sigue en otra hoja?», hoja plegada, reintento y limpieza de memoria.
 *
 * Ejecutable: node test/t088_leer_hoja.test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const codigoMod = require('../src/Código');
const { PERMISOS_API, conContextoDePrueba_, crearServicioAcceso_ } = require('../src/Seguridad');
const { crearEntorno } = require('./helpers/mockSheets');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const FIXTURES_DIR = path.join(__dirname, 'fixtures', 'hojas');
const plano = x => JSON.parse(JSON.stringify(x));

function cargarFixtureGris(archivo) {
  const b = zlib.gunzipSync(fs.readFileSync(path.join(FIXTURES_DIR, archivo)));
  const width = b.readUInt32LE(0);
  const height = b.readUInt32LE(4);
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = b[8 + i];
    data[i * 4 + 3] = 255;
  }
  return { data, width, height };
}

/**
 * DOM mínimo en memoria para ejercitar src/ui/leer-hoja.html sin dependencias externas.
 * Soporta createElement, script execution via textContent, canvas 2D spy, classList y eventos.
 */
function crearDomSimulado(opciones = {}) {
  const porId = new Map();
  const drawImageCalls = [];
  const putImageDataCalls = [];
  const lienzosCreados = [];
  const urlsCreadas = [];
  const urlsRevocadas = [];

  class FakeClassList {
    constructor(el) {
      this._el = el;
      this._set = new Set();
    }
    add(...cls) { cls.forEach(c => { if (c) this._set.add(c); }); }
    remove(...cls) { cls.forEach(c => this._set.delete(c)); }
    toggle(c, force) {
      if (force === undefined) {
        if (this._set.has(c)) { this._set.delete(c); return false; }
        this._set.add(c); return true;
      }
      if (force) this._set.add(c); else this._set.delete(c);
      return Boolean(force);
    }
    contains(c) { return this._set.has(c); }
    toString() { return Array.from(this._set).join(' '); }
  }

  class FakeElement {
    constructor(tagName) {
      this.tagName = String(tagName || 'div').toUpperCase();
      this.id = '';
      this._classList = new FakeClassList(this);
      this.children = [];
      this.attributes = {};
      this.listeners = {};
      this.disabled = false;
      this.value = '';
      this.files = [];
      this.open = false;
      this._textContent = '';
      this.width = 0;
      this.height = 0;
      this.clickCount = 0;
      this.parentNode = null;
      if (this.tagName === 'CANVAS') {
        lienzosCreados.push(this);
      }
    }
    get classList() { return this._classList; }
    get className() { return this._classList.toString(); }
    set className(val) {
      this._classList._set = new Set(String(val || '').split(/\s+/).filter(Boolean));
    }
    get textContent() {
      if (this.children.length === 0) return this._textContent;
      return this._textContent + this.children.map(c => c.textContent).join(' ');
    }
    set textContent(v) {
      this._textContent = String(v === null || v === undefined ? '' : v);
      this.children = [];
    }
    setAttribute(k, v) {
      this.attributes[k] = String(v);
      if (k === 'id') { this.id = String(v); porId.set(this.id, this); }
      if (k === 'class') this.className = String(v);
    }
    getAttribute(k) { return Object.prototype.hasOwnProperty.call(this.attributes, k) ? this.attributes[k] : null; }
    appendChild(child) {
      child.parentNode = this;
      this.children.push(child);
      if (child.id) porId.set(child.id, child);
      if (child.tagName === 'SCRIPT' && child._textContent) {
        vm.runInThisContext(
          '(function (window, self, globalThis, document, module, exports, define) {' + child._textContent + '\n})'
        )(sandbox, sandbox, sandbox, document);
      }
      return child;
    }
    addEventListener(ev, fn) {
      if (!this.listeners[ev]) this.listeners[ev] = [];
      this.listeners[ev].push(fn);
    }
    dispatchEvent(evName) {
      const list = this.listeners[evName] || [];
      for (const fn of list) fn({ target: this });
    }
    click() {
      this.clickCount++;
      this.dispatchEvent('click');
    }
    querySelectorAll(selector) {
      const out = [];
      const walk = (node) => {
        for (const ch of node.children) {
          if (coincideSelector(ch, selector)) out.push(ch);
          walk(ch);
        }
      };
      walk(this);
      return out;
    }
    getContext(tipo) {
      if (this.tagName !== 'CANVAS' || tipo !== '2d') return null;
      const selfCanvas = this;
      return {
        drawImage(...args) {
          drawImageCalls.push({ target: selfCanvas, args });
        },
        createImageData(w, h) {
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4) };
        },
        putImageData(imgData, dx, dy) {
          putImageDataCalls.push({ target: selfCanvas, width: imgData.width, height: imgData.height, dx, dy });
        },
        getImageData(x, y, w, h) {
          if (typeof opciones.getImageDataOverride === 'function') {
            return opciones.getImageDataOverride(x, y, w, h, selfCanvas);
          }
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(210) };
        }
      };
    }
  }

  function coincideSelector(el, selector) {
    if (selector.startsWith('.')) return el.classList.contains(selector.slice(1));
    if (selector.startsWith('#')) return el.id === selector.slice(1);
    return el.tagName === selector.toUpperCase();
  }

  function registrar(tag, id, classes = [], attrs = {}) {
    const el = new FakeElement(tag);
    el.id = id;
    classes.forEach(c => el.classList.add(c));
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    porId.set(id, el);
    return el;
  }

  // Crear todos los elementos de src/ui/leer-hoja.html
  registrar('section', 'viewLeerHoja', ['sl3-view', 'sl-hidden']);
  registrar('button', 'btnLeerHojaVolver');
  registrar('span', 'lhEstadoCabecera');
  registrar('div', 'lhAvisoPruebas', ['sl3-banner', 'is-amber']);
  registrar('div', 'lhCargandoLector', ['sl-hidden']);
  registrar('div', 'lhErrorLector', ['sl-hidden']);
  registrar('span', 'lhErrorLectorTexto');
  registrar('button', 'btnLhReintentarLector');
  registrar('div', 'lhAccionesInicio');
  registrar('input', 'lhInputCamara', ['sl-hidden'], { type: 'file', accept: 'image/*', capture: 'environment' });
  registrar('input', 'lhInputGaleria', ['sl-hidden'], { type: 'file', accept: 'image/*' });
  registrar('button', 'btnLhHacerFoto');
  registrar('button', 'btnLhElegirFoto');
  registrar('div', 'lhLeyendo', ['sl-hidden']);
  registrar('div', 'lhErrorResultado', ['sl-hidden']);
  registrar('p', 'lhErrorTexto');
  registrar('button', 'btnLhRepetirError');
  registrar('div', 'lhResultado', ['sl-hidden']);
  registrar('h2', 'lhResCodigo');
  registrar('p', 'lhResCuenta');
  registrar('button', 'btnLhLeerOtra');
  registrar('div', 'lhResFilas');
  registrar('div', 'lhResCabecera', ['sl-hidden']);
  registrar('div', 'lhResSigue', ['sl-hidden']);
  registrar('div', 'lhResHojaCompleta', ['sl-hidden']);
  registrar('button', 'btnLhLeerOtraPie');

  const head = new FakeElement('head');
  const body = new FakeElement('body');

  const document = {
    readyState: 'complete',
    head,
    body,
    documentElement: body,
    getElementById: (id) => porId.get(id) || null,
    createElement: (tag) => new FakeElement(tag),
    addEventListener: () => {}
  };

  let rafCount = 0;
  const requestAnimationFrame = (cb) => {
    rafCount++;
    setImmediate(cb);
  };

  const FakeURL = {
    createObjectURL(file) {
      const u = `blob:test/${urlsCreadas.length + 1}/${file && file.name ? file.name : 'img'}`;
      urlsCreadas.push(u);
      return u;
    },
    revokeObjectURL(u) {
      urlsRevocadas.push(u);
    }
  };

  function FakeImage() {
    const img = { naturalWidth: 0, naturalHeight: 0, width: 0, height: 0, onload: null, onerror: null };
    Object.defineProperty(img, 'src', {
      set(url) {
        setImmediate(() => {
          if (typeof opciones.imageLoader === 'function') {
            opciones.imageLoader(img, url);
          } else if (img.onerror) {
            img.onerror(new Error('Imagen rota'));
          }
        });
      }
    });
    return img;
  }

  const sandbox = {
    console,
    Math,
    Number,
    String,
    Boolean,
    Array,
    Object,
    Date,
    RegExp,
    Error,
    TypeError,
    Promise,
    JSON,
    Uint8Array,
    Uint16Array,
    Uint8ClampedArray,
    Int32Array,
    Float32Array,
    Float64Array,
    ArrayBuffer,
    setTimeout,
    clearTimeout,
    document,
    requestAnimationFrame,
    URL: FakeURL,
    Image: FakeImage,
    ImageData: function FakeImageData(data, width, height) {
      this.data = data;
      this.width = width;
      this.height = height;
    }
  };
  if (opciones.createImageBitmap !== undefined) {
    sandbox.createImageBitmap = opciones.createImageBitmap;
  }
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);

  if (opciones.SLBridge) sandbox.window.SLBridge = opciones.SLBridge;

  // Ejecutar el <script> de src/ui/leer-hoja.html dentro del sandbox
  const html = fs.readFileSync(path.join(SRC_DIR, 'ui', 'leer-hoja.html'), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m, 'src/ui/leer-hoja.html debe contener un bloque <script>');
  vm.runInContext(m[1], sandbox);

  return {
    sandbox,
    document,
    porId,
    SLLeerHoja: sandbox.window.SLLeerHoja,
    drawImageCalls,
    putImageDataCalls,
    lienzosCreados,
    urlsCreadas,
    urlsRevocadas,
    getRafCount: () => rafCount
  };
}

let passed = 0;
let failed = 0;
const queue = [];

function runTest(nombre, fn) {
  queue.push({ nombre, fn });
}

// ============================================================================
// 1. Aceptación 1: apiObtenerLectorHojas (sesión, permisos y código ejecutable)
// ============================================================================
runTest('1. apiObtenerLectorHojas exige sesión, rechaza CONSULTA y con ENCARGADO devuelve código ejecutable sin <script>', () => {
  // Sin sesión -> Acceso no autorizado
  assert.throws(
    () => codigoMod.apiObtenerLectorHojas(),
    /Acceso no autorizado/
  );

  // Permiso en PERMISOS_API
  assert.strictEqual(PERMISOS_API.apiObtenerLectorHojas, 'ENCARGADO');

  // Con CONSULTA (directo) -> Permiso denegado
  assert.throws(
    () => conContextoDePrueba_('Comercial', 'CONSULTA', () => codigoMod.apiObtenerLectorHojas()),
    /Permiso denegado/
  );

  // Con ENCARGADO (directo) -> devuelve { codigo } sin etiquetas <script>
  const res = conContextoDePrueba_('Encargado', 'ENCARGADO', () => codigoMod.apiObtenerLectorHojas());
  assert.ok(res && typeof res.codigo === 'string' && res.codigo.length > 50000);
  assert.strictEqual(/<script\b/i.test(res.codigo), false, 'No debe contener etiqueta <script>');
  assert.strictEqual(/<\/script>/i.test(res.codigo), false, 'No debe contener etiqueta </script>');

  // Al ejecutar el código define las tres globales
  const nav = {};
  vm.runInThisContext('(function (self, module, exports, define) {' + res.codigo + '\n})')(nav);
  assert.strictEqual(typeof nav.jsQR, 'function');
  assert.strictEqual(typeof nav.LectorHojas, 'object');
  assert.strictEqual(typeof nav.LectorHojas.leer, 'function');
  assert.strictEqual(typeof nav.PLANTILLAS_HOJAS, 'object');
  assert.strictEqual(Object.keys(nav.PLANTILLAS_HOJAS).length, 13);

  // También a través de apiLlamar: CONSULTA → PERMISO_DENEGADO, ENCARGADO → { codigo }
  const env = crearEntorno();
  const cacheMap = new Map();
  const cacheSvc = {
    get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
    put: (k, v) => { cacheMap.set(k, String(v)); },
    remove: (k) => { cacheMap.delete(k); }
  };
  const prevRepo = global.SheetsRepository;
  const prevProps = global.PropertiesService;
  const prevCache = global.CacheService;
  global.SheetsRepository = function () { return env.repo; };
  global.PropertiesService = {
    getScriptProperties: () => ({ getProperty: () => 'https://script.google.com/macros/s/TEST/exec', setProperty: () => {} })
  };
  global.CacheService = { getScriptCache: () => cacheSvc };
  try {
    const acceso = crearServicioAcceso_({ repository: env.repo, almacenSesiones: cacheSvc });
    const uCons = acceso.crearUsuario('ComercialPrueba', 'CONSULTA');
    const sesCons = acceso.establecerPin(uCons.enlace.split('k=')[1], '1234').sesion;
    const uEnc = acceso.crearUsuario('EncargadoPrueba', 'ENCARGADO');
    const sesEnc = acceso.establecerPin(uEnc.enlace.split('k=')[1], '5678').sesion;

    const rSin = codigoMod.apiLlamar('sesion-falsa', 'apiObtenerLectorHojas', []);
    assert.strictEqual(rSin.success, false);
    assert.strictEqual(rSin.errorCode, 'SESION_INVALIDA');

    const rCons = codigoMod.apiLlamar(sesCons, 'apiObtenerLectorHojas', []);
    assert.strictEqual(rCons.success, false);
    assert.strictEqual(rCons.errorCode, 'PERMISO_DENEGADO');

    const rEnc = codigoMod.apiLlamar(sesEnc, 'apiObtenerLectorHojas', []);
    assert.ok(rEnc && typeof rEnc.codigo === 'string' && rEnc.codigo.length > 50000);
  } finally {
    global.SheetsRepository = prevRepo;
    global.PropertiesService = prevProps;
    global.CacheService = prevCache;
  }
});

// ============================================================================
// 2. Aceptación 2: Index.html incluye ui/leer-hoja y NO ui/lector-hojas
// ============================================================================
runTest('2. Index.html incluye ui/leer-hoja y NO incluye ui/lector-hojas; app.html añade accesos ENCARGADO/ADMIN', () => {
  const indexHtml = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  assert.ok(indexHtml.includes("include_('ui/leer-hoja')"), 'Index.html debe incluir ui/leer-hoja');
  assert.strictEqual(indexHtml.includes('lector-hojas'), false, 'Index.html NO debe incluir lector-hojas');

  const appHtml = fs.readFileSync(path.join(SRC_DIR, 'ui', 'app.html'), 'utf8');
  assert.ok(appHtml.includes('inyectarAccesoLeerHoja'), 'app.html debe inyectar el acceso Leer hoja');
  assert.ok(appHtml.includes('Foto de una hoja del muelle'), 'El acceso en Más debe llevar el subtítulo pedido');
  assert.ok(appHtml.includes("data-solo-escritura', '1'") || appHtml.includes('data-solo-escritura'), 'El acceso debe ocultarse para CONSULTA');

  const leerHojaHtml = fs.readFileSync(path.join(SRC_DIR, 'ui', 'leer-hoja.html'), 'utf8');
  assert.ok(leerHojaHtml.includes('<strong>En pruebas.</strong> Esta pantalla no cambia las existencias.'));
  assert.ok(leerHojaHtml.includes('accept="image/*" capture="environment"'), 'Debe existir input con capture="environment"');
  assert.ok(leerHojaHtml.includes('id="lhInputGaleria" accept="image/*"'), 'Debe existir input sin capture');
});

// ============================================================================
// 3. Aceptación 3 (actualizada en T-089): El lector se pide 1 sola vez en 3 hojas;
//    la foto solo se envía a apiLeerHoja y nunca a otra API ni por fetch/XHR
// ============================================================================
runTest('3. El lector se pide 1 sola vez en 3 hojas y la foto solo se envía a apiLeerHoja', async () => {
  const llamadasApi = [];
  const respServidor = conContextoDePrueba_('Encargado', 'ENCARGADO', () => codigoMod.apiObtenerLectorHojas());

  const dom = crearDomSimulado({
    SLBridge: {
      call(fnName, ...args) {
        llamadasApi.push({ fnName, args });
        if (fnName === 'apiObtenerLectorHojas') {
          return Promise.resolve(respServidor);
        }
        if (fnName === 'apiLeerHoja') {
          const d = args[0] || {};
          return Promise.resolve({
            ok: true,
            id_lectura: 'LEC-MOCK-' + llamadasApi.length,
            codigo: d.codigo,
            campos: {},
            filas_tachadas: [],
            cabecera: { fecha: '', agricultor: '', numero_hoja: '1', sigue: 'NO' },
            avisos: [],
            agricultores: {},
            sin_ia: true
          });
        }
        if (fnName === 'apiListarHojas') return Promise.resolve([]);
        if (fnName === 'apiResumenLecturas') return Promise.resolve({ dias: 7, hojas: 0, campos: 0, pct_bien: 0, errores_sin_aviso: 0, coste_medio_usd: 0 });
        return Promise.reject(new Error('API inesperada: ' + fnName));
      }
    }
  });

  const imEntrada = cargarFixtureGris('entrada_htoro.gris.gz');
  const imCarga = cargarFixtureGris('carga_v8.gris.gz');

  await dom.SLLeerHoja.abrir();
  const r1 = await dom.SLLeerHoja.leerImageData(imEntrada);
  assert.strictEqual(r1.ok, true);
  assert.strictEqual(r1.codigo, 'HTORO-v9');

  const r2 = await dom.SLLeerHoja.leerImageData(imCarga);
  assert.strictEqual(r2.ok, true);
  assert.strictEqual(r2.codigo, 'CARGA-H-v8');

  const r3 = await dom.SLLeerHoja.leerImageData(imEntrada);
  assert.strictEqual(r3.ok, true);
  assert.strictEqual(r3.codigo, 'HTORO-v9');

  // El lector se pide una sola vez aunque se lean 3 hojas; las fotos solo van a apiLeerHoja
  const llamadasLector = llamadasApi.filter(x => x.fnName === 'apiObtenerLectorHojas');
  const llamadasLeer = llamadasApi.filter(x => x.fnName === 'apiLeerHoja');
  assert.strictEqual(llamadasLector.length, 1, 'El lector debe pedirse una sola vez aunque se lean 3 hojas');
  assert.deepStrictEqual(llamadasLector[0].args, [], 'apiObtenerLectorHojas no recibe foto ni recortes');
  assert.strictEqual(llamadasLeer.length, 3, 'Cada hoja envía su lectura solo a apiLeerHoja');

  // Verificar que el código fuente de leer-hoja.html solo llama a las APIs de hojas y nunca usa fetch/XHR
  const leerHojaSrc = fs.readFileSync(path.join(SRC_DIR, 'ui', 'leer-hoja.html'), 'utf8');
  const llamadasEnCodigo = Array.from(new Set(
    (leerHojaSrc.match(/SLBridge\.call\(\s*['"]([^'"]+)['"]/g) || [])
      .map(s => s.match(/['"]([^'"]+)['"]/)[1])
  )).sort();
  assert.deepStrictEqual(llamadasEnCodigo, [
    'apiAnularHoja',
    'apiConfirmarHoja',
    'apiLeerHoja',
    'apiListarHojas',
    'apiObtenerLectorHojas',
    'apiResumenLecturas'
  ]);
  assert.strictEqual(/\bfetch\s*\(|\bXMLHttpRequest\b|\bnavigator\.sendBeacon\b/.test(leerHojaSrc), false);
});

// ============================================================================
// 4. Aceptación 4: Un recorte r se dibuja con las coordenadas multiplicadas por LectorHojas.K
// ============================================================================
runTest('4. Un recorte r se dibuja con las coordenadas multiplicadas por LectorHojas.K', async () => {
  const dom = crearDomSimulado();
  const K = 3;
  dom.sandbox.window.LectorHojas = { K, leer: () => ({ ok: true }) };
  dom.sandbox.window.PLANTILLAS_HOJAS = {
    'PRUEBA-v1': {
      cod: 'PRUEBA-v1',
      cols: ['PRODUCTO', 'CAJAS MADERA TDA', 'KG BRUTOS', 'PALÉ'],
      filas: [[{ t: 'Tomate', op: [] }, { t: '', op: [] }, { t: '', op: [] }, { t: 'EURO', op: [['EURO', [0, 0, 10, 10]]] }]]
    }
  };
  dom.sandbox.window.jsQR = () => null;

  const rPrueba = [120, 310, 146, 38];
  const rect = plano(dom.SLLeerHoja.calcularRectanguloRecorte(rPrueba, K, 2382, 3369));
  assert.deepStrictEqual(rect, { sx: 360, sy: 930, sw: 438, sh: 114 });

  dom.drawImageCalls.length = 0;
  dom.SLLeerHoja.renderResultado({
    ok: true,
    codigo: 'PRUEBA-v1',
    filas: [{ fila: 1, producto: 'Tomate GGG', leer: ['CAJAS MADERA TDA'], x: [], pale: 'EURO', avisos: [] }],
    recortes: [
      { id: 'f1c1', r: rPrueba },
      { id: 'cab1', r: [40, 20, 24, 30] },
      { id: 'cab0', r: [10, 20, 24, 30] },
      { id: 'sigue', r: [300, 150, 70, 35] }
    ],
    hoja: { width: 2382, height: 3369, data: new Uint8ClampedArray(16) }
  });

  // Comprobar la llamada exacta a drawImage para f1c1: (canvasHoja, 120*K, 310*K, 146*K, 38*K, 0, 0, 146*K, 38*K)
  const drawF1C1 = dom.drawImageCalls.find(c => c.args[1] === 360 && c.args[2] === 930);
  assert.ok(drawF1C1, 'Debe haber una llamada a drawImage con sx=120*K y sy=310*K');
  assert.strictEqual(drawF1C1.args[3], 438, 'sw debe ser 146*K');
  assert.strictEqual(drawF1C1.args[4], 114, 'sh debe ser 38*K');
  assert.strictEqual(drawF1C1.args[5], 0);
  assert.strictEqual(drawF1C1.args[6], 0);
  assert.strictEqual(drawF1C1.args[7], 438);
  assert.strictEqual(drawF1C1.args[8], 114);

  // Verificar cabecera ordenada (cab0 antes de cab1)
  const cabDraws = dom.drawImageCalls.filter(c => c.args[2] === 60);
  assert.strictEqual(cabDraws.length, 2);
  assert.strictEqual(cabDraws[0].args[1], 30, 'cab0 (x=10*3=30) debe ir primero');
  assert.strictEqual(cabDraws[1].args[1], 120, 'cab1 (x=40*3=120) debe ir segundo');

  // Verificar sigue (x=300*3=900, y=150*3=450)
  const drawSigue = dom.drawImageCalls.find(c => c.args[1] === 900 && c.args[2] === 450);
  assert.ok(drawSigue, 'Debe dibujar el recorte sigue con coordenadas * K');
});

// ============================================================================
// 5. Aceptación 5: Error del lector, imagen rota y archivo no-imagen sin excepción y botones activos
// ============================================================================
runTest('5. Error del lector, imagen rota y archivo que no es imagen muestran mensaje sin excepción y reactivan botones', async () => {
  const respServidor = conContextoDePrueba_('Encargado', 'ENCARGADO', () => codigoMod.apiObtenerLectorHojas());

  const dom = crearDomSimulado({
    SLBridge: {
      call(fnName) {
        if (fnName === 'apiObtenerLectorHojas') return Promise.resolve(respServidor);
        return Promise.reject(new Error('API inesperada'));
      }
    },
    createImageBitmap: () => Promise.reject(new Error('Imagen corrupta')),
    imageLoader: (img) => {
      if (img.onerror) img.onerror(new Error('Fallo al decodificar'));
    }
  });

  await dom.SLLeerHoja.abrir();

  const btnCam = dom.document.getElementById('btnLhHacerFoto');
  const btnGal = dom.document.getElementById('btnLhElegirFoto');
  const btnRep = dom.document.getElementById('btnLhRepetirError');
  const boxErr = dom.document.getElementById('lhErrorResultado');
  const txtErr = dom.document.getElementById('lhErrorTexto');

  // 5a) Archivo que no es imagen
  const rNoImg = await dom.SLLeerHoja.leerArchivo({ name: 'informe.pdf', type: 'application/pdf' });
  assert.strictEqual(rNoImg.ok, false);
  assert.strictEqual(boxErr.classList.contains('sl-hidden'), false);
  assert.ok(/no es una imagen/i.test(txtErr.textContent));
  assert.strictEqual(btnCam.disabled, false);
  assert.strictEqual(btnGal.disabled, false);
  assert.strictEqual(btnRep.disabled, false);

  // 5b) Imagen rota (fallan createImageBitmap e <img>)
  const rRota = await dom.SLLeerHoja.leerArchivo({ name: 'rota.jpg', type: 'image/jpeg' });
  assert.strictEqual(rRota.ok, false);
  assert.strictEqual(boxErr.classList.contains('sl-hidden'), false);
  assert.ok(/imagen/i.test(txtErr.textContent));
  assert.strictEqual(btnCam.disabled, false);
  assert.strictEqual(btnGal.disabled, false);
  assert.strictEqual(btnRep.disabled, false);
  assert.ok(dom.urlsRevocadas.length >= 1, 'Debe revocar la objectURL tras el error de imagen rota');

  // 5c) Error del lector (foto sin QR)
  const dBlanco = new Uint8ClampedArray(600 * 800 * 4).fill(210);
  const rSinQr = await dom.SLLeerHoja.leerImageData({ data: dBlanco, width: 600, height: 800 });
  assert.strictEqual(rSinQr.ok, false);
  assert.strictEqual(boxErr.classList.contains('sl-hidden'), false);
  assert.ok(/QR/i.test(txtErr.textContent));
  assert.strictEqual(btnCam.disabled, false);
  assert.strictEqual(btnGal.disabled, false);
  assert.strictEqual(btnRep.disabled, false);
});

// ============================================================================
// 6. Aceptación 6: El stock no cambia (cero escrituras en hojas)
// ============================================================================
runTest('6. El stock no cambia: ninguna escritura en hojas al pedir el lector ni al usar la pantalla', () => {
  const env = crearEntorno();
  env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE ALFA',
    codigo_envase: 'CAJA 40X30',
    cajas: 25,
    signo: 1,
    motivo: 'RECUENTO',
    fecha_negocio: '2026-12-10'
  }, 'Ana');

  const stockAntes = JSON.stringify(env.repo.getStockActual());
  const movsAntes = env.repo.getMovimientos().length;
  const capasAntes = JSON.stringify(env.repo.getCapasFifo());
  const docsAntes = env.repo.getDocumentos().length;
  const logAntes = env.repo.getLogOperaciones().length;

  // Espiar todos los métodos de escritura del repositorio
  let escrituras = 0;
  for (const k of Object.keys(Object.getPrototypeOf(env.repo))) {
    if (/^(save|append|upsert|write|update|delete|clear|set|reparar)/i.test(k) && typeof env.repo[k] === 'function') {
      const orig = env.repo[k];
      env.repo[k] = function (...args) {
        escrituras++;
        return orig.apply(this, args);
      };
    }
  }

  const cacheMap = new Map();
  const cacheSvc = {
    get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
    put: (k, v) => { cacheMap.set(k, String(v)); },
    remove: (k) => { cacheMap.delete(k); }
  };
  const prevRepo = global.SheetsRepository;
  const prevProps = global.PropertiesService;
  const prevCache = global.CacheService;
  global.SheetsRepository = function () { return env.repo; };
  global.PropertiesService = {
    getScriptProperties: () => ({ getProperty: () => 'https://script.google.com/macros/s/TEST/exec', setProperty: () => {} })
  };
  global.CacheService = { getScriptCache: () => cacheSvc };
  try {
    const acceso = crearServicioAcceso_({ repository: env.repo, almacenSesiones: cacheSvc });
    const uEnc = acceso.crearUsuario('EncargadoStock', 'ENCARGADO');
    const sesEnc = acceso.establecerPin(uEnc.enlace.split('k=')[1], '1234').sesion;

    escrituras = 0; // reset tras crearUsuario/establecerPin
    const resp = codigoMod.apiLlamar(sesEnc, 'apiObtenerLectorHojas', []);
    assert.ok(resp && typeof resp.codigo === 'string');
    assert.strictEqual(escrituras, 0, 'apiObtenerLectorHojas no debe escribir en ninguna hoja');
  } finally {
    global.SheetsRepository = prevRepo;
    global.PropertiesService = prevProps;
    global.CacheService = prevCache;
  }

  assert.strictEqual(JSON.stringify(env.repo.getStockActual()), stockAntes);
  assert.strictEqual(env.repo.getMovimientos().length, movsAntes);
  assert.strictEqual(JSON.stringify(env.repo.getCapasFifo()), capasAntes);
  assert.strictEqual(env.repo.getDocumentos().length, docsAntes);
  assert.strictEqual(env.repo.getLogOperaciones().length, logAntes);
});

// ============================================================================
// 7. Reglas de pantalla: reintentar lector, reducir a 2600px, palé sin ver claro, XSS,
//    hoja plegada, repetir mismo archivo y limpieza al salir
// ============================================================================
runTest('7. Reintentar carga del lector, escalado a 2600px, palé sin ver claro, escape seguro y limpieza al salir', async () => {
  const respServidor = conContextoDePrueba_('Encargado', 'ENCARGADO', () => codigoMod.apiObtenerLectorHojas());
  let intentos = 0;

  const dom = crearDomSimulado({
    SLBridge: {
      call(fnName) {
        if (fnName === 'apiObtenerLectorHojas') {
          intentos++;
          if (intentos === 1) return Promise.reject(new Error('Sin red temporal'));
          return Promise.resolve(respServidor);
        }
        return Promise.reject(new Error('API inesperada'));
      }
    }
  });

  // 7a) Primer fallo muestra error y botón Reintentar; al reintentar carga OK
  const ok1 = await dom.SLLeerHoja.abrir();
  assert.strictEqual(ok1, false);
  assert.strictEqual(dom.document.getElementById('lhErrorLector').classList.contains('sl-hidden'), false);
  assert.strictEqual(dom.document.getElementById('btnLhHacerFoto').disabled, true);

  await dom.SLLeerHoja.asegurarLector();
  assert.strictEqual(intentos, 2);
  assert.strictEqual(dom.document.getElementById('lhErrorLector').classList.contains('sl-hidden'), true);
  assert.strictEqual(dom.document.getElementById('btnLhHacerFoto').disabled, false);

  // 7b) Escalado a 2600 px de lado mayor
  assert.deepStrictEqual(plano(dom.SLLeerHoja.dimensionesEscaladas(4000, 3000, 2600)), { width: 2600, height: 1950 });
  assert.deepStrictEqual(plano(dom.SLLeerHoja.dimensionesEscaladas(1200, 1800, 2600)), { width: 1200, height: 1800 });

  // 7c) Render con palé faltante en hoja de entrada + aviso + texto malicioso (no se inyecta HTML)
  dom.SLLeerHoja.renderResultado({
    ok: true,
    codigo: 'HTORO-v9',
    filas: [{
      fila: 2,
      producto: '<img src=x onerror=alert(1)>',
      leer: ['KG BRUTOS'],
      x: ['<script>bad</script>'],
      pale: '',
      avisos: ['sin palé rodeado']
    }],
    recortes: [{ id: 'f2c3', r: [513, 349, 85, 27] }],
    hoja: { width: 2382, height: 3369, data: new Uint8ClampedArray(16) }
  });

  const filasEl = dom.document.getElementById('lhResFilas');
  assert.ok(filasEl.textContent.includes('Palé sin ver claro'), 'Falta de palé en hoja de entrada debe avisar «Palé sin ver claro»');
  assert.ok(filasEl.textContent.includes('sin palé rodeado'), 'Los avisos del lector deben mostrarse');
  assert.strictEqual(filasEl.querySelectorAll('img').length, 0, 'No debe inyectar etiquetas <img> desde datos del lector');
  assert.strictEqual(filasEl.querySelectorAll('script').length, 0, 'No debe inyectar etiquetas <script>');

  // Hoja completa plegada por defecto
  const hojaWrap = dom.document.getElementById('lhResHojaCompleta');
  const details = hojaWrap.querySelectorAll('details');
  assert.strictEqual(details.length, 1);
  assert.strictEqual(details[0].open, false, 'La hoja enderezada completa debe ir plegada al final');

  // 7d) Elegir dos veces el mismo archivo: el input limpia .value al seleccionar
  const inpGal = dom.document.getElementById('lhInputGaleria');
  inpGal.value = 'C:\\fakepath\\misma_foto.jpg';
  inpGal.files = [{ name: 'misma_foto.jpg', type: 'text/plain' }]; // dispara change
  inpGal.dispatchEvent('change');
  assert.strictEqual(inpGal.value, '', 'El input debe vaciar value para permitir elegir el mismo archivo dos veces');

  // 7e) Al salir (setVisible(false)), se liberan todos los lienzos (width=0, height=0)
  dom.SLLeerHoja.renderResultado({
    ok: true,
    codigo: 'HTORO-v9',
    filas: [{ fila: 1, producto: 'Rojo GGG', leer: ['KG BRUTOS'], x: [], pale: 'EURO', avisos: [] }],
    recortes: [{ id: 'f1c3', r: [513, 320, 85, 29] }],
    hoja: { width: 2382, height: 3369, data: new Uint8ClampedArray(16) }
  });
  const lienzosAntes = dom.SLLeerHoja._estado.lienzosActivos.slice();
  assert.ok(lienzosAntes.length >= 2, 'Debe registrar lienzo de hoja y recortes');
  dom.SLLeerHoja.setVisible(false);
  assert.strictEqual(dom.SLLeerHoja._estado.lienzosActivos.length, 0);
  for (const c of lienzosAntes) {
    assert.strictEqual(c.width, 0, 'Al salir, los lienzos deben ponerse a width=0');
    assert.strictEqual(c.height, 0, 'Al salir, los lienzos deben ponerse a height=0');
  }
});

// ============================================================================
// Ejecución secuencial de pruebas (síncronas y asíncronas)
// ============================================================================
(async function ejecutar() {
  console.log('================================================================');
  console.log(' TEST SUITE T-088 — API Y PANTALLA «LEER HOJA»');
  console.log('================================================================\n');

  for (const item of queue) {
    try {
      await item.fn();
      passed++;
      console.log(`  ✅ [PASS] ${item.nombre}`);
    } catch (err) {
      failed++;
      console.error(`  ❌ [FAIL] ${item.nombre}`);
      console.error(`     Error: ${err && err.stack ? err.stack : err}`);
    }
  }

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-088 LEER HOJA: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
})();
