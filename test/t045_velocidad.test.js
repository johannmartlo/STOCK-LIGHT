/**
 * STOCK-LIGHT — Test Suite T-045: velocidad, sesión en Chrome y cierre que cuenta bien
 *
 * Cubre todos los puntos de aceptación de docs/tickets/T-045-velocidad-y-arreglos.md:
 * 1. Caché por petición: 2 lecturas de la misma hoja = 1 lectura real; tras escritura, vuelve a leer y sube DATOS_VERSION.
 * 2. obtenerInicio con caché da exactamente el mismo JSON que sin caché en 3 escenarios (incl. troceado > 90 KB) y se invalida al escribir.
 * 3. Con batchGet simulado y sin él, mismo resultado; lecturas de Inicio <= 2 con batchGet.
 * 4. obtenerInicio ya no llama a obtenerCuadre.
 * 5. Interfaz: con localStorage roto aparece el aviso y funciona con PIN; con localStorage normal guarda sesión como T-042.
 * 6. Cierre: importaciones de hoy en texto ISO y en Date → pasos 1 y 2 HECHO; fallo en IMPORTACIONES → aviso y motivo sin romper.
 * 7. appsscript.json declara Sheets v4 y adminMedirVelocidad mide las 5 consultas (exige propietario).
 *
 * Datos 100 % ficticios (D-015). Ejecutable: node test/t045_velocidad.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno, MockSpreadsheet } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { InicioService, INICIO_ESQUEMA } = require('../src/InicioService');
const { CierreService } = require('../src/CierreService');
const { CuadreService } = require('../src/CuadreService');
const codigo = require('../src/Código');

const SRC_DIR = path.resolve(__dirname, '../src');
const FECHA = '2026-11-27';
const FIJO = '2026-11-27T21:30:00.000Z';
const ENVASE = 'CAJA FICTICIA 10X500';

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

async function runAsyncTest(nombre, fn) {
  try {
    await fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     Error: ${err.message}`);
    if (err.stack) console.error(err.stack.split('\n').slice(1, 6).join('\n'));
    failed++;
  }
}

class PropertiesMock {
  constructor() {
    this.map = new Map();
  }
  getProperty(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  setProperty(k, v) {
    this.map.set(k, String(v));
  }
}

class CacheMock {
  constructor() {
    this.map = new Map();
    this.puts = 0;
  }
  get(k) {
    return this.map.has(k) ? this.map.get(k) : null;
  }
  getAll(keys) {
    const out = {};
    for (const k of keys) {
      if (this.map.has(k)) out[k] = this.map.get(k);
    }
    return out;
  }
  put(k, v) {
    this.puts++;
    this.map.set(k, String(v));
  }
  putAll(obj) {
    for (const k of Object.keys(obj)) {
      this.put(k, obj[k]);
    }
  }
  remove(k) {
    this.map.delete(k);
  }
}

function crearSheetsApiSimulada(ss) {
  let llamadas = 0;
  return {
    getLlamadas: () => llamadas,
    Spreadsheets: {
      Values: {
        batchGet(spreadsheetId, params) {
          llamadas++;
          assert.strictEqual(spreadsheetId, ss.getId());
          const ranges = (params && params.ranges) || [];
          const valueRanges = ranges.map(r => {
            const nombre = String(r).split('!')[0];
            const sheet = ss.getSheetByName(nombre);
            const values = sheet ? sheet.rows.map(row => row.slice()) : [];
            return { range: r, values };
          });
          return { spreadsheetId, valueRanges };
        }
      }
    }
  };
}

function poblarCatalogoBasico(repo) {
  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R-SEG', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 1, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R-SOLAR', atributo: 'FAMILIA', valor: 'SOLAR', prioridad: 1, articulo_contiene: 'SOLAR', activo: true },
    { id: 'R-LUNAR', atributo: 'FAMILIA', valor: 'LUNAR', prioridad: 2, articulo_contiene: 'LUNAR', activo: true }
  ]);
  repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 10, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', activo: true, color: '#4FA37C', dias_aviso: 4, stock_bajo: 5 },
    { agrupacion: 'COMERCIAL', orden: 20, grupo: 'LUNAR', subgrupo: '', filtro: 'FAMILIA=LUNAR', activo: true, color: '#F2553D', dias_aviso: 4, stock_bajo: 5 }
  ]);
}

// ---------------------------------------------------------------------------
// Harness ligero para probar src/Index.html (similar a T-042)
// ---------------------------------------------------------------------------
function extraerScriptIndex() {
  const html = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  const match = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(match && match[1], 'src/Index.html debe contener el script principal');
  return match[1];
}

function crearElementoDom(id, attrs = {}) {
  const clases = new Set(attrs.clases || []);
  const listeners = {};
  const el = {
    id,
    textContent: '',
    innerHTML: '',
    title: '',
    disabled: false,
    style: {},
    dataset: Object.assign({}, attrs.dataset || {}),
    _attrs: Object.assign({}, attrs.attrs || {}),
    classList: {
      add: (...cs) => cs.forEach(c => clases.add(c)),
      remove: (...cs) => cs.forEach(c => clases.delete(c)),
      contains: (c) => clases.has(c),
      toggle: (c, force) => {
        if (force === undefined) {
          if (clases.has(c)) clases.delete(c); else clases.add(c);
        } else if (force) clases.add(c); else clases.delete(c);
      }
    },
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(el._attrs, k) ? el._attrs[k] : null),
    setAttribute: (k, v) => { el._attrs[k] = String(v); },
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    click: () => { (listeners.click || []).forEach(fn => fn({ target: el, preventDefault: () => {} })); },
    submit: () => { (listeners.submit || []).forEach(fn => fn({ target: el, preventDefault: () => {} })); }
  };
  return el;
}

function cargarIndexEnDom({ enlaceAntiguo = false, localStorageMock, requestStorageAccessMock = null, apiRespuestas = {} }) {
  const elementos = {
    pantallaEntrada: crearElementoDom('pantallaEntrada', {
      attrs: { 'data-enlace-antiguo': enlaceAntiguo ? '1' : '0' }
    }),
    entradaTitulo: crearElementoDom('entradaTitulo'),
    entradaTexto: crearElementoDom('entradaTexto'),
    entradaAvisoEnlaceAntiguo: crearElementoDom('entradaAvisoEnlaceAntiguo', { clases: ['entrada-oculta'] }),
    formEntrada: crearElementoDom('formEntrada'),
    entradaUsuario: crearElementoDom('entradaUsuario'),
    entradaClave: crearElementoDom('entradaClave'),
    btnVerClave: crearElementoDom('btnVerClave'),
    entradaRecordar: crearElementoDom('entradaRecordar'),
    btnEntradaConfirmar: crearElementoDom('btnEntradaConfirmar'),
    formEstrenar: crearElementoDom('formEstrenar', { clases: ['entrada-oculta'] }),
    estrenarClaveNueva: crearElementoDom('estrenarClaveNueva'),
    estrenarClaveRepite: crearElementoDom('estrenarClaveRepite'),
    btnVerEstrenarNueva: crearElementoDom('btnVerEstrenarNueva'),
    btnVerEstrenarRepite: crearElementoDom('btnVerEstrenarRepite'),
    btnEstrenarConfirmar: crearElementoDom('btnEstrenarConfirmar'),
    btnVolverEntrada: crearElementoDom('btnVolverEntrada'),
    entradaError: crearElementoDom('entradaError'),
    entradaAvisoAlmacen: crearElementoDom('entradaAvisoAlmacen', { clases: ['entrada-oculta'] }),
    app: crearElementoDom('app'),
    lblUsuario: crearElementoDom('lblUsuario'),
    lblUsuarioAvatar: crearElementoDom('lblUsuarioAvatar'),
    lblUsuarioAvatarMob: crearElementoDom('lblUsuarioAvatarMob'),
    btnSalir: crearElementoDom('btnSalir'),
    btnSalirMob: crearElementoDom('btnSalirMob'),
    btnCambiarMiClaveDesk: crearElementoDom('btnCambiarMiClaveDesk'),
    btnCambiarMiClaveMob: crearElementoDom('btnCambiarMiClaveMob')
  };

  const warnings = [];
  let cargasInicio = 0;

  const doc = {
    readyState: 'complete',
    title: 'Stock Light',
    body: crearElementoDom('body'),
    getElementById: (id) => elementos[id] || null,
    querySelectorAll: () => [],
    querySelector: () => null,
    addEventListener: () => {}
  };
  if (requestStorageAccessMock) {
    doc.hasStorageAccess = () => Promise.resolve(false);
    doc.requestStorageAccess = requestStorageAccessMock;
  }

  const win = {
    localStorage: localStorageMock,
    location: { href: 'https://script.google.com/macros/s/TEST/exec', search: '' },
    history: { replaceState: () => {} },
    SLApp: {
      aplicarRol: () => {},
      establecerUsuario: () => {},
      cargarInicio: () => { cargasInicio++; }
    },
    localApiBridge: (fnName, args, resolve, reject) => {
      if (Object.prototype.hasOwnProperty.call(apiRespuestas, fnName)) {
        const val = typeof apiRespuestas[fnName] === 'function' ? apiRespuestas[fnName](...args) : apiRespuestas[fnName];
        Promise.resolve(val).then(resolve, reject);
      } else {
        resolve({ ok: false });
      }
    }
  };

  const sandbox = {
    window: win,
    document: doc,
    navigator: { userAgent: 'Mozilla/5.0' },
    URL,
    URLSearchParams,
    Promise,
    Date,
    console: {
      log: () => {},
      warn: (...args) => warnings.push(args.join(' ')),
      error: (...args) => warnings.push(args.join(' '))
    }
  };
  vm.createContext(sandbox);
  vm.runInContext(extraerScriptIndex(), sandbox);

  return {
    elementos,
    win,
    warnings,
    getCargasInicio: () => cargasInicio
  };
}

// ===========================================================================
// EJECUCIÓN DE PRUEBAS
// ===========================================================================
(async () => {
  console.log('================================================================');
  console.log(' TEST SUITE T-045 — VELOCIDAD, SESIÓN EN CHROME Y CIERRE');
  console.log('================================================================\n');

  // 1. Caché por petición e invalidación en escritura
  runTest('1. Caché por petición: 2 lecturas = 1 lectura real; tras escritura vuelve a leer y sube DATOS_VERSION', () => {
    const ss = new MockSpreadsheet('SS-CACHE-PETICION');
    const props = new PropertiesMock();
    const repo = new SheetsRepository({ spreadsheet: ss, propertiesService: props });
    repo.provisionDatabase();

    repo.appendPendientes([{
      id_pendiente: 'P-1',
      tipo_doc: 'SALIDA',
      serie: 'AVT27',
      numero: '10',
      linea: 1,
      fecha_negocio: FECHA,
      entidad: 'CLIENTE FICTICIO',
      articulo: 'TOMATE FICTICIO SOLAR I G',
      envase: ENVASE,
      cajas: 5,
      motivo: 'STOCK_INSUFICIENTE',
      estado: 'PENDIENTE',
      fecha_alta: FIJO
    }]);

    const versionAntes = Number(repo.getDatosVersion());
    assert.ok(versionAntes >= 1, 'DATOS_VERSION debe haber subido tras escribir');

    repo.resetLecturasReales();
    const l1 = repo.readTable('PENDIENTES');
    const l2 = repo.readTable('PENDIENTES');
    assert.strictEqual(l1.length, 1);
    assert.strictEqual(l2.length, 1);
    assert.strictEqual(repo.getLecturasReales(), 1, 'Dos lecturas seguidas de la misma hoja = 1 lectura real');

    // Mutar el objeto devuelto no debe contaminar la caché
    l1[0].estado = 'MUTADO_EN_MEMORIA';
    const l3 = repo.readTable('PENDIENTES');
    assert.strictEqual(l3[0].estado, 'PENDIENTE', 'La caché debe devolver copias seguras');
    assert.strictEqual(repo.getLecturasReales(), 1);

    // Tras escritura en PENDIENTES, invalida la caché y sube DATOS_VERSION
    repo.appendPendientes([{
      id_pendiente: 'P-2',
      tipo_doc: 'SALIDA',
      serie: 'AVT27',
      numero: '11',
      linea: 1,
      fecha_negocio: FECHA,
      entidad: 'CLIENTE FICTICIO',
      articulo: 'TOMATE FICTICIO SOLAR I G',
      envase: ENVASE,
      cajas: 3,
      motivo: 'STOCK_INSUFICIENTE',
      estado: 'PENDIENTE',
      fecha_alta: FIJO
    }]);

    const versionDespues = Number(repo.getDatosVersion());
    assert.strictEqual(versionDespues, versionAntes + 1, 'DATOS_VERSION debe subir exactamente en 1 tras escritura');

    const l4 = repo.readTable('PENDIENTES');
    assert.strictEqual(l4.length, 2, 'La lectura tras escritura debe ver el nuevo registro');
    assert.strictEqual(repo.getLecturasReales(), 2, 'Tras escritura la siguiente lectura debe ir a la hoja');
  });

  // 2. obtenerInicio con caché == sin caché en 3 escenarios + invalidación por DATOS_VERSION + troceado > 90 KB
  runTest('2. obtenerInicio con caché da exactamente el mismo JSON que sin caché en 3 escenarios y se invalida al escribir', () => {
    const ss = new MockSpreadsheet('SS-CACHE-INICIO');
    const props = new PropertiesMock();
    const cache = new CacheMock();
    const repo = new SheetsRepository({ spreadsheet: ss, propertiesService: props });
    const env = crearEntorno({ spreadsheet: ss, repository: repo });
    const reloj = () => new Date(FIJO);

    // Escenario A: base vacía
    const svc = new InicioService({ repository: repo, cacheService: cache, reloj });
    const sinCacheA = svc.obtenerInicio({ hoy: FECHA, rol: 'ENCARGADO', sinCache: true });
    const frioA = svc.obtenerInicio({ hoy: FECHA, rol: 'ENCARGADO' });
    repo.clearCache();
    repo.resetLecturasReales();
    const calienteA = svc.obtenerInicio({ hoy: FECHA, rol: 'ENCARGADO' });
    assert.strictEqual(JSON.stringify(calienteA), JSON.stringify(sinCacheA), 'Escenario A: caché debe igualar sin caché');
    assert.strictEqual(JSON.stringify(frioA), JSON.stringify(sinCacheA));
    assert.strictEqual(repo.getLecturasReales(), 0, 'Con caché en CacheService no debe leer ninguna hoja');

    // Escenario B: catálogo + entradas + salida + reproceso + pendiente
    poblarCatalogoBasico(repo);
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'ACT90',
      numero: '101',
      fecha_documento: FECHA,
      entidad_nombre: 'PROVEEDOR FICTICIO'
    }, [
      { codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: ENVASE, cajas: 40, partida: 'P-101' },
      { codigo_articulo: 'TOMATE FICTICIO LUNAR I G', codigo_envase: ENVASE, cajas: 25, partida: 'P-102' }
    ], 'Ana');
    env.movService.registrarSalida({
      tipo_documento: 'SALIDA',
      serie: 'AVT90',
      numero: '201',
      fecha_documento: FECHA,
      entidad_nombre: 'CLIENTE FICTICIO'
    }, [{ codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: ENVASE, cajas: 10 }], 'Ana');

    // Al escribir subió DATOS_VERSION → la caché del escenario A ya no se sirve
    const sinCacheB = svc.obtenerInicio({ hoy: FECHA, rol: 'ENCARGADO', sinCache: true });
    const frioB = svc.obtenerInicio({ hoy: FECHA, rol: 'ENCARGADO' });
    assert.strictEqual(frioB.total, 55, 'Tras escribir, la caché vieja se descarta automáticamente');
    repo.clearCache();
    repo.resetLecturasReales();
    const calienteB = svc.obtenerInicio({ hoy: FECHA, rol: 'ENCARGADO' });
    assert.strictEqual(JSON.stringify(calienteB), JSON.stringify(sinCacheB), 'Escenario B: caché debe igualar sin caché');
    assert.strictEqual(repo.getLecturasReales(), 0, 'Escenario B en caliente: 0 lecturas');

    // Escenario C: payload grande (> 90 KB) para probar troceado en CacheService + nueva escritura
    const capasExtra = [];
    for (let i = 0; i < 420; i++) {
      capasExtra.push({
        id_capa: `CAPA-GRANDE-${i}`,
        id_movimiento_entrada: `MOV-GRANDE-${i}`,
        fecha_capa: FECHA,
        codigo_articulo: `TOMATE FICTICIO SOLAR I G ${i}`,
        codigo_envase: ENVASE,
        cajas_iniciales: 2,
        cajas_consumidas: 0,
        cajas_restantes: 2,
        estado_capa: 'ACTIVA',
        partida: `PARTIDA-LARGA-DE-PRUEBA-${i}-XXXXXXXXXXXX`,
        documento_ref: `DOC-GRANDE-${i}`,
        proveedor: `PROVEEDOR FICTICIO MUY LARGO NUMERO ${i}`,
        origen_dato: 'CSV'
      });
    }
    repo.saveCapasFifo(capasExtra);

    const sinCacheC = svc.obtenerInicio({ hoy: FECHA, rol: 'CONSULTA', sinCache: true });
    assert.ok(JSON.stringify(sinCacheC).length > 90000, 'El escenario C debe superar 90 KB para ejercitar troceado');
    svc.obtenerInicio({ hoy: FECHA, rol: 'CONSULTA' });
    const claveIndice = `${INICIO_ESQUEMA}:inicio:${repo.getDatosVersion()}:${FECHA}:CONSULTA`;
    const metaIndice = JSON.parse(cache.get(claveIndice));
    assert.ok(metaIndice && metaIndice.__chunks > 1, 'Debe haber guardado en varios trozos');

    repo.clearCache();
    repo.resetLecturasReales();
    const calienteC = svc.obtenerInicio({ hoy: FECHA, rol: 'CONSULTA' });
    assert.strictEqual(JSON.stringify(calienteC), JSON.stringify(sinCacheC), 'Escenario C troceado: JSON idéntico');
    assert.strictEqual(repo.getLecturasReales(), 0, 'Escenario C troceado en caliente: 0 lecturas');
  });

  // 3. batchGet simulado vs sin él: mismo resultado y <= 2 lecturas
  runTest('3. Con batchGet simulado y sin él, mismo resultado; lecturas de Inicio <= 2 con batchGet', () => {
    const ss = new MockSpreadsheet('SS-BATCHGET');
    const props = new PropertiesMock();
    const env = crearEntorno({ spreadsheet: ss, repository: new SheetsRepository({ spreadsheet: ss, propertiesService: props }) });
    poblarCatalogoBasico(env.repo);
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'ACT90',
      numero: '301',
      fecha_documento: FECHA,
      entidad_nombre: 'PROVEEDOR FICTICIO'
    }, [{ codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: ENVASE, cajas: 30, partida: 'P-301' }], 'Ana');

    const reloj = () => new Date(FIJO);

    // Sin batchGet
    const repoSinBatch = new SheetsRepository({ spreadsheet: ss, propertiesService: props });
    const inicioSinBatch = new InicioService({ repository: repoSinBatch, reloj }).obtenerInicio({ hoy: FECHA, sinCache: true });

    // Por defecto (LECTURA_EN_BLOQUE apagado), aunque exista Sheets API no llama a batchGet
    const sheetsApiApagado = crearSheetsApiSimulada(ss);
    const repoApagado = new SheetsRepository({ spreadsheet: ss, propertiesService: props, sheetsApi: sheetsApiApagado });
    new InicioService({ repository: repoApagado, reloj }).obtenerInicio({ hoy: FECHA, sinCache: true });
    assert.strictEqual(sheetsApiApagado.getLlamadas(), 0, 'Con LECTURA_EN_BLOQUE apagado (defecto) no debe usar batchGet');

    // Con LECTURA_EN_BLOQUE = 'SI' y batchGet simulado
    props.setProperty('LECTURA_EN_BLOQUE', 'SI');
    const sheetsApi = crearSheetsApiSimulada(ss);
    const repoConBatch = new SheetsRepository({ spreadsheet: ss, propertiesService: props, sheetsApi });
    const inicioConBatch = new InicioService({ repository: repoConBatch, reloj }).obtenerInicio({ hoy: FECHA, sinCache: true });

    assert.strictEqual(JSON.stringify(inicioConBatch), JSON.stringify(inicioSinBatch), 'batchGet y lecturas sueltas deben dar exactamente el mismo JSON');
    assert.strictEqual(sheetsApi.getLlamadas(), 1, 'Debe usar exactamente 1 llamada batchGet');
    assert.ok(repoConBatch.getLecturasReales() <= 2, `Lecturas con batchGet deben ser <= 2 (obtenido: ${repoConBatch.getLecturasReales()})`);
  });

  // 4. obtenerInicio ya no llama a obtenerCuadre
  runTest('4. obtenerInicio ya no llama a obtenerCuadre', () => {
    const env = crearEntorno();
    poblarCatalogoBasico(env.repo);
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'ACT90',
      numero: '401',
      fecha_documento: FECHA,
      entidad_nombre: 'PROVEEDOR FICTICIO'
    }, [{ codigo_articulo: 'TOMATE FICTICIO SOLAR I G', codigo_envase: ENVASE, cajas: 15, partida: 'P-401' }], 'Ana');

    let llamadasCuadre = 0;
    const origObtenerCuadre = CuadreService.prototype.obtenerCuadre;
    CuadreService.prototype.obtenerCuadre = function () {
      llamadasCuadre++;
      return origObtenerCuadre.apply(this, arguments);
    };
    try {
      const inicio = new InicioService({ repository: env.repo, reloj: () => new Date(FIJO) }).obtenerInicio({ hoy: FECHA });
      assert.strictEqual(inicio.total, 15);
      assert.strictEqual(llamadasCuadre, 0, 'obtenerInicio no debe invocar CuadreService.obtenerCuadre()');
    } finally {
      CuadreService.prototype.obtenerCuadre = origObtenerCuadre;
    }
  });

  // 5. Interfaz: localStorage que lanza error vs almacenamiento normal
  await runAsyncTest('5. Interfaz: con localStorage roto muestra aviso y permite entrar con usuario/contraseña; normal guarda sesión', async () => {
    // Caso A: localStorage lanza SecurityError (simula navegador bloqueando almacenamiento de terceros)
    const lsRoto = {
      getItem: () => { throw new Error('SecurityError: storage blocked'); },
      setItem: () => { throw new Error('SecurityError: storage blocked'); },
      removeItem: () => { throw new Error('SecurityError: storage blocked'); }
    };
    let pidioPermiso = 0;
    const domRoto = cargarIndexEnDom({
      localStorageMock: lsRoto,
      requestStorageAccessMock: () => {
        pidioPermiso++;
        return Promise.reject(new Error('Permission denied'));
      },
      apiRespuestas: {
        apiEntrarConClave: () => ({ sesion: 'SES-ROTO-1', nombre: 'Ana', rol: 'ENCARGADO' })
      }
    });

    assert.strictEqual(
      domRoto.elementos.entradaAvisoAlmacen.textContent,
      'Este navegador no deja recordar el dispositivo: te pediremos la contraseña al abrir.',
      'Debe mostrar el aviso discreto de T-087 E.8'
    );
    assert.ok(!domRoto.elementos.entradaAvisoAlmacen.classList.contains('entrada-oculta'), 'El aviso debe estar visible');
    assert.ok(domRoto.warnings.some(w => w.includes('localStorage no disponible')), 'Debe registrar el motivo en la consola');

    // Introducir usuario/clave y enviar -> funciona igual
    domRoto.elementos.entradaUsuario.value = 'ana.demo';
    domRoto.elementos.entradaClave.value = 'ClavePrueba2026!';
    domRoto.elementos.formEntrada.submit();
    await new Promise(r => setImmediate(r));

    assert.strictEqual(pidioPermiso, 1, 'Debe intentar requestStorageAccess al pulsar Entrar');
    assert.strictEqual(domRoto.elementos.app.style.display, 'flex', 'La app debe abrir normalmente tras entrar');
    assert.strictEqual(domRoto.getCargasInicio(), 1, 'Debe cargar Inicio tras entrar');

    // Caso B: localStorage normal → sin aviso y guarda sesión
    const store = new Map();
    const lsNormal = {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => { store.set(k, String(v)); },
      removeItem: (k) => { store.delete(k); }
    };
    const domNormal = cargarIndexEnDom({
      localStorageMock: lsNormal,
      apiRespuestas: {
        apiEntrarConClave: () => ({ sesion: 'SES-OK-1', nombre: 'Ana', rol: 'ENCARGADO' })
      }
    });

    assert.ok(domNormal.elementos.entradaAvisoAlmacen.classList.contains('entrada-oculta'), 'Con almacenamiento normal no debe mostrar aviso');
    domNormal.elementos.entradaUsuario.value = 'ana.demo';
    domNormal.elementos.entradaClave.value = 'ClavePrueba2026!';
    domNormal.elementos.formEntrada.submit();
    await new Promise(r => setImmediate(r));

    const sesionGuardada = JSON.parse(store.get('sl_sesion'));
    assert.strictEqual(sesionGuardada.sesion, 'SES-OK-1', 'Debe guardar la sesión en localStorage');
    assert.strictEqual(sesionGuardada.nombre, 'Ana');
  });

  // 6. Cierre: texto ISO y Date → pasos 1 y 2 HECHO; fallo en IMPORTACIONES → aviso y motivo sin romper
  runTest('6. Cierre con importaciones de hoy en texto ISO y en Date → pasos 1 y 2 HECHO; fallo IMPORTACIONES → aviso y motivo', () => {
    // 6a: datos como DEV (texto ISO, objeto Date de Sheets, tipo_csv en mayúsculas, usuario Juan Alberto)
    const env = crearEntorno();
    env.repo.appendImportaciones([
      {
        id_importacion: 'IMP-DEV-1',
        fecha_hora: '2026-11-27T20:18:00.000Z', // texto ISO (21:18 Europe/Madrid)
        usuario: 'Juan Alberto',
        tipo_csv: 'RECEPCIONES',
        estado: 'CONFIRMADA',
        documentos_nuevos: 5
      },
      {
        id_importacion: 'IMP-DEV-2',
        fecha_hora: new Date('2026-11-27T20:18:30.000Z'), // objeto Date (Sheets convierte)
        usuario: 'Juan Alberto',
        tipo_csv: 'VENTAS',
        estado: 'CONFIRMADA',
        documentos_nuevos: 4
      }
    ]);
    const cierreOk = new CierreService({
      repository: env.repo,
      movementService: env.movService,
      reloj: () => new Date(FIJO)
    }).obtenerCierre(FECHA);

    assert.strictEqual(cierreOk.pasos[0].estado, 'HECHO', 'Paso 1 (importar: recepciones ISO + ventas Date) debe ser HECHO');
    assert.strictEqual(cierreOk.pasos[0].hora, '21:18');
    assert.strictEqual(cierreOk.pasos[0].usuario, 'Juan Alberto');
    assert.strictEqual(cierreOk.pasos[0].recepciones.estado, 'HECHO');
    assert.strictEqual(cierreOk.pasos[0].ventas.estado, 'HECHO');

    // 6b: importación solo de ayer → paso PENDIENTE con motivo legible que cita la última
    const envAyer = crearEntorno();
    envAyer.repo.appendImportaciones([{
      id_importacion: 'IMP-AYER',
      fecha_hora: '2026-11-26T17:02:00.000Z', // 18:02 Europe/Madrid
      usuario: 'Juan Alberto',
      tipo_csv: 'RECEPCIONES',
      estado: 'CONFIRMADA',
      documentos_nuevos: 3
    }]);
    const cierreAyer = new CierreService({
      repository: envAyer.repo,
      movementService: envAyer.movService,
      reloj: () => new Date(FIJO)
    }).obtenerCierre(FECHA);

    assert.strictEqual(cierreAyer.pasos[0].estado, 'PENDIENTE');
    assert.ok(
      cierreAyer.pasos[0].motivo.includes('27/11') && cierreAyer.pasos[0].motivo.includes('26/11') && cierreAyer.pasos[0].motivo.includes('18:02'),
      `El motivo debe indicar la fecha actual y la última importación (obtenido: ${cierreAyer.pasos[0].motivo})`
    );

    // 6c: fallo al leer IMPORTACIONES → aviso y motivo, sin romper
    const envFallo = crearEntorno();
    const repoConFallo = Object.create(envFallo.repo);
    repoConFallo.getImportaciones = () => {
      throw new Error('Permiso denegado en hoja IMPORTACIONES');
    };
    const cierreFallo = new CierreService({
      repository: repoConFallo,
      movementService: envFallo.movService,
      reloj: () => new Date(FIJO)
    }).obtenerCierre(FECHA);

    assert.strictEqual(cierreFallo.pasos.length, 3, 'No debe romper aunque falle IMPORTACIONES');
    assert.ok(
      cierreFallo.avisos.some(a => a.includes('No se pudo leer IMPORTACIONES') && a.includes('Permiso denegado')),
      'Debe añadir aviso de error de lectura en avisos'
    );
    assert.ok(
      cierreFallo.pasos[0].motivo.includes('No se pudo leer IMPORTACIONES'),
      'Paso 1 debe mostrar el error en motivo'
    );
  });

  // 7. appsscript.json + adminMedirVelocidad
  runTest('7. appsscript.json activa Sheets v4 y adminMedirVelocidad exige propietario y mide las 5 consultas', () => {
    const manifest = JSON.parse(fs.readFileSync(path.join(SRC_DIR, 'appsscript.json'), 'utf8'));
    const services = (manifest.dependencies && manifest.dependencies.enabledAdvancedServices) || [];
    assert.ok(
      services.some(s => s.userSymbol === 'Sheets' && s.serviceId === 'sheets' && s.version === 'v4'),
      'appsscript.json debe habilitar Sheets v4'
    );

    const env = crearEntorno();
    assert.throws(
      () => codigo.adminMedirVelocidad({
        spreadsheet: env.ss,
        session: {
          getActiveUser: () => ({ getEmail: () => 'otro@ficticio.test' }),
          getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
        }
      }),
      /administrador/i
    );

    const res = codigo.adminMedirVelocidad({
      spreadsheet: env.ss,
      session: {
        getActiveUser: () => ({ getEmail: () => 'admin@ficticio.test' }),
        getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
      },
      fecha: FECHA,
      reloj: () => new Date(FIJO)
    });
    assert.strictEqual(res.ok, true);
    for (const k of ['obtenerInicio', 'obtenerCuadre', 'obtenerCierre', 'listarMovimientos', 'listarPendientes']) {
      assert.ok(res.resultados[k] && typeof res.resultados[k].ms === 'number' && typeof res.resultados[k].lecturas === 'number', `Falta métrica de ${k}`);
    }
  });

  // 8. Interruptor LECTURA_EN_BLOQUE, adminCompararLecturas y fechas dd/mm/aaaa + dd/mm/aaaa HH:mm:ss vs Date
  runTest('8. LECTURA_EN_BLOQUE, adminCompararLecturas y batchGet con 27/11/2026 + 27/11/2026 21:18:55 == lectura normal con Date', () => {
    const props = new PropertiesMock();
    const sessionAdmin = {
      getActiveUser: () => ({ getEmail: () => 'admin@ficticio.test' }),
      getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
    };
    const sessionOtro = {
      getActiveUser: () => ({ getEmail: () => 'otro@ficticio.test' }),
      getEffectiveUser: () => ({ getEmail: () => 'admin@ficticio.test' })
    };

    // Guardas ADMIN
    assert.throws(() => codigo.adminConfigurarLecturaEnBloque(true, { propertiesService: props, session: sessionOtro }), /administrador/i);
    assert.throws(() => codigo.adminCompararLecturas({ session: sessionOtro }), /administrador/i);

    const cfgOn = codigo.adminConfigurarLecturaEnBloque(true, { propertiesService: props, session: sessionAdmin });
    assert.strictEqual(cfgOn.anterior, 'NO');
    assert.strictEqual(cfgOn.lectura_en_bloque, 'SI');
    assert.strictEqual(props.getProperty('LECTURA_EN_BLOQUE'), 'SI');

    const cfgOff = codigo.adminConfigurarLecturaEnBloque(false, { propertiesService: props, session: sessionAdmin });
    assert.strictEqual(cfgOff.anterior, 'SI');
    assert.strictEqual(cfgOff.lectura_en_bloque, 'NO');
    assert.strictEqual(props.getProperty('LECTURA_EN_BLOQUE'), 'NO');

    // Construir base donde la hoja almacena objetos Date (simula getValues() de Sheets)
    const ss = new MockSpreadsheet('SS-FECHAS-BLOQUE');
    const repoBase = new SheetsRepository({ spreadsheet: ss, propertiesService: props });
    const env = crearEntorno({ spreadsheet: ss, repository: repoBase });
    poblarCatalogoBasico(repoBase);

    const fechaDate = new Date('2026-11-27T00:00:00.000Z');
    const fechaHoraDate = new Date('2026-11-27T20:18:55.000Z'); // 21:18:55 en Europe/Madrid (UTC+1)

    // Escribir directamente filas con objetos Date en las celdas como hace Google Sheets
    const pushRaw = (sheetName, obj) => {
      const sheet = ss.getSheetByName(sheetName);
      const headers = sheet.rows[0];
      sheet.rows.push(headers.map(h => (obj[h] !== undefined ? obj[h] : '')));
    };

    pushRaw('DOCUMENTOS', {
      id_documento: 'DOC-DATE-1',
      tipo_documento: 'COMPRA',
      serie: 'ACT27',
      numero: '501',
      fecha_documento: fechaDate,
      entidad_nombre: 'PROVEEDOR FICTICIO',
      total_lineas: 1,
      total_cajas: 20,
      estado_proceso: 'CONFIRMADO',
      fecha_subida: fechaHoraDate,
      usuario_subida: 'Juan Alberto',
      firma_lineas: 'SIG-1'
    });
    pushRaw('MOVIMIENTOS', {
      id_movimiento: 'MOV-DATE-1',
      fecha_hora: fechaHoraDate,
      tipo_movimiento: 'ENTRADA',
      id_documento_ref: 'DOC-DATE-1',
      codigo_articulo: 'TOMATE FICTICIO SOLAR I G',
      codigo_envase: ENVASE,
      cajas: 20,
      signo: 1,
      usuario: 'Juan Alberto',
      estado: 'CONFIRMADO',
      fecha_negocio: fechaDate,
      entidad_nombre: 'PROVEEDOR FICTICIO',
      secuencia: 1,
      origen_dato: 'CSV',
      id_capa_creada: 'CAPA-DATE-1'
    });
    pushRaw('CAPAS_FIFO', {
      id_capa: 'CAPA-DATE-1',
      id_movimiento_entrada: 'MOV-DATE-1',
      fecha_capa: fechaDate,
      codigo_articulo: 'TOMATE FICTICIO SOLAR I G',
      codigo_envase: ENVASE,
      cajas_iniciales: 20,
      cajas_consumidas: 0,
      cajas_restantes: 20,
      estado_capa: 'ACTIVA',
      partida: 'P-501',
      documento_ref: 'DOC-DATE-1',
      proveedor: 'PROVEEDOR FICTICIO',
      origen_dato: 'CSV'
    });
    pushRaw('STOCK_ACTUAL', {
      stock_key: `TOMATE FICTICIO SOLAR I G|${ENVASE}`,
      codigo_articulo: 'TOMATE FICTICIO SOLAR I G',
      nombre_articulo: 'TOMATE FICTICIO SOLAR I G',
      codigo_envase: ENVASE,
      descripcion_envase: ENVASE,
      cajas_actuales: 20,
      fecha_ultima_actualizacion: fechaHoraDate,
      ultimo_movimiento_id: 'MOV-DATE-1'
    });
    pushRaw('IMPORTACIONES', {
      id_importacion: 'IMP-DATE-1',
      fecha_hora: fechaHoraDate,
      usuario: 'Juan Alberto',
      tipo_csv: 'RECEPCIONES',
      estado: 'CONFIRMADA',
      documentos_nuevos: 1
    });
    pushRaw('IMPORTACIONES', {
      id_importacion: 'IMP-DATE-2',
      fecha_hora: fechaHoraDate,
      usuario: 'Juan Alberto',
      tipo_csv: 'VENTAS',
      estado: 'CONFIRMADA',
      documentos_nuevos: 1
    });

    // batchGet simulado que devuelve fechas en "27/11/2026" y fecha_hora en "27/11/2026 21:18:55" (FORMATTED_STRING de Sheets)
    const sheetsApiFormateado = {
      Spreadsheets: {
        Values: {
          batchGet(spreadsheetId, params) {
            const ranges = (params && params.ranges) || [];
            const valueRanges = ranges.map(r => {
              const nombre = String(r).split('!')[0];
              const sheet = ss.getSheetByName(nombre);
              if (!sheet) return { range: r, values: [] };
              const headers = sheet.rows[0] || [];
              const values = sheet.rows.map((row, rowIdx) => {
                if (rowIdx === 0) return row.slice();
                return row.map((cell, colIdx) => {
                  const col = headers[colIdx];
                  if (cell instanceof Date) {
                    if (col === 'fecha_negocio' || col === 'fecha_capa' || col === 'fecha_documento') {
                      return '27/11/2026';
                    }
                    if (col === 'fecha_hora') {
                      return '27/11/2026 21:18:55';
                    }
                  }
                  return cell;
                });
              });
              return { range: r, values };
            });
            return { spreadsheetId, valueRanges };
          }
        }
      }
    };

    const reloj = () => new Date(FIJO);

    // Lectura normal (LECTURA_EN_BLOQUE = NO)
    const repoNormal = new SheetsRepository({ spreadsheet: ss, propertiesService: props, sheetsApi: sheetsApiFormateado });
    const inicioNormal = new InicioService({ repository: repoNormal, reloj }).obtenerInicio({ hoy: FECHA, sinCache: true });
    const cierreNormal = new CierreService({ repository: repoNormal, reloj }).obtenerCierre(FECHA);

    // Lectura en bloque (LECTURA_EN_BLOQUE = SI)
    codigo.adminConfigurarLecturaEnBloque(true, { propertiesService: props, session: sessionAdmin });
    const repoBloque = new SheetsRepository({ spreadsheet: ss, propertiesService: props, sheetsApi: sheetsApiFormateado });
    const inicioBloque = new InicioService({ repository: repoBloque, reloj }).obtenerInicio({ hoy: FECHA, sinCache: true });
    const cierreBloque = new CierreService({ repository: repoBloque, reloj }).obtenerCierre(FECHA);

    assert.strictEqual(JSON.stringify(inicioBloque), JSON.stringify(inicioNormal), 'obtenerInicio con batchGet (27/11/2026 y 27/11/2026 21:18:55) debe ser idéntico al normal con Date');
    assert.strictEqual(JSON.stringify(cierreBloque), JSON.stringify(cierreNormal), 'obtenerCierre con batchGet (27/11/2026 y 27/11/2026 21:18:55) debe ser idéntico al normal con Date');
    assert.strictEqual(cierreBloque.pasos[0].estado, 'HECHO');
    assert.strictEqual(cierreBloque.pasos[0].recepciones.estado, 'HECHO');
    assert.strictEqual(cierreBloque.pasos[0].ventas.estado, 'HECHO');
    assert.strictEqual(cierreBloque.pasos[0].hora, '21:18');

    // adminCompararLecturas sobre esas mismas hojas → IGUALES (0 diferencias)
    const cmpOk = codigo.adminCompararLecturas({
      spreadsheet: ss,
      propertiesService: props,
      sheetsApi: sheetsApiFormateado,
      session: sessionAdmin,
      hojas: ['MOVIMIENTOS', 'CAPAS_FIFO', 'IMPORTACIONES']
    });
    assert.strictEqual(cmpOk.ok, true);
    assert.strictEqual(cmpOk.iguales, true, 'MOVIMIENTOS, CAPAS_FIFO e IMPORTACIONES deben resultar IGUALES');
    assert.strictEqual(cmpOk.total_diferencias, 0);

    // adminCompararLecturas detecta diferencias campo a campo cuando divergen
    const sheetsApiConDiff = {
      Spreadsheets: {
        Values: {
          batchGet(spreadsheetId, params) {
            const res = sheetsApiFormateado.Spreadsheets.Values.batchGet(spreadsheetId, params);
            const vrMov = res.valueRanges.find(v => v.range === 'MOVIMIENTOS');
            if (vrMov && vrMov.values[1]) {
              const idxCajas = vrMov.values[0].indexOf('cajas');
              vrMov.values[1][idxCajas] = '20'; // string en vez de number
            }
            return res;
          }
        }
      }
    };
    const cmpDiff = codigo.adminCompararLecturas({
      spreadsheet: ss,
      propertiesService: props,
      sheetsApi: sheetsApiConDiff,
      session: sessionAdmin,
      hojas: ['MOVIMIENTOS']
    });
    assert.strictEqual(cmpDiff.ok, true);
    assert.strictEqual(cmpDiff.iguales, false);
    assert.strictEqual(cmpDiff.total_diferencias, 1);
    assert.strictEqual(cmpDiff.diferencias[0].hoja, 'MOVIMIENTOS');
    assert.strictEqual(cmpDiff.diferencias[0].columna, 'cajas');
    assert.strictEqual(cmpDiff.diferencias[0].tipo_normal, 'number');
    assert.strictEqual(cmpDiff.diferencias[0].tipo_bloque, 'string');
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-045: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  if (failed > 0) {
    process.exit(1);
  }
})();
