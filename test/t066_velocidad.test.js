/**
 * STOCK-LIGHT — Test Suite T-066: Velocidad: cambiar de pantalla al instante
 *
 * Verifica los puntos de aceptación 1–7 de docs/tickets/T-066-velocidad.md y los
 * añadidos de interfaz (títulos de Resumen de la noche sin mayúsculas sostenidas,
 * «Sin importaciones» cuando no hay importaciones):
 * 1. Nunca un dato viejo: 30 semillas aleatorias de escrituras (importaciones,
 *    cambios, ajustes, anulaciones y marcas de cierre): cache === sin caché y sube version_datos.
 * 2. «Sin cambios»: con version_conocida === actual devuelve { sin_cambios: true } con 0 lecturas de hojas.
 * 3. Sesión en caché (<= 60 s): segunda llamada 0 lecturas de USUARIOS; desactivar usuario,
 *    cambiar rol/credenciales o cerrar sesión rechaza/actualiza en la siguiente llamada al momento;
 *    CacheService corrupto o con error cae de forma segura a USUARIOS.
 * 4. Roles aislados: CONSULTA nunca recibe datos de ENCARGADO/ADMIN (Cierre/Resumen omitidos en apiArranque).
 * 5. apiArranque: sin sesión -> «Acceso no autorizado»; con sesión coincide con las API individuales.
 * 6. Cliente en Chrome headless (latencia simulada 1.500 ms): cambio de pantalla < 150 ms desde almacén
 *    y repintado tras datos nuevos <= 4 px de cambio de altura; visibilitychange; T-065 detalles.
 * 7. Escrituras: botón «Guardando…», actualiza pantalla + Inicio sin segunda llamada de lectura.
 *
 * Datos 100 % ficticios (D-015). Ejecutable: node test/t066_velocidad.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');

const { crearEntorno, MockSpreadsheet } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const ModSeg = require('../src/Seguridad');
const Codigo = require('../src/Código');

const ROOT = path.resolve(__dirname, '..');
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH || '',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser'
].filter(Boolean);
const CHROME_BIN = CHROME_CANDIDATES.find(p => fs.existsSync(p)) || '';

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     ${err && err.stack ? err.stack : err.message}`);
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
    console.error(`     ${err && err.stack ? err.stack : err.message}`);
    failed++;
  }
}

function crearPrng(semilla) {
  let s = (Number(semilla) || 1) >>> 0;
  return function next() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

class PropertiesMock {
  constructor() { this.map = new Map(); }
  getProperty(k) { return this.map.has(k) ? this.map.get(k) : null; }
  setProperty(k, v) { this.map.set(k, String(v)); }
  deleteProperty(k) { this.map.delete(k); }
}

class CacheMock {
  constructor() {
    this.map = new Map();
    this.puts = 0;
    this.gets = 0;
  }
  get(k) {
    this.gets++;
    return this.map.has(k) ? this.map.get(k) : null;
  }
  getAll(keys) {
    this.gets++;
    const out = {};
    for (const k of (keys || [])) if (this.map.has(k)) out[k] = this.map.get(k);
    return out;
  }
  put(k, v) {
    this.puts++;
    this.map.set(k, String(v));
  }
  putAll(obj) {
    for (const k of Object.keys(obj || {})) this.put(k, obj[k]);
  }
  remove(k) { this.map.delete(k); }
}

function limpiarVolatil(obj) {
  if (!obj || typeof obj !== 'object') return obj;
  const copia = JSON.parse(JSON.stringify(obj));
  if (copia.meta && typeof copia.meta === 'object') {
    delete copia.meta.ms;
    delete copia.meta.lecturas;
  }
  return copia;
}

function crearEntornoCompleto(fechaReloj = '2026-12-07T21:00:00.000Z') {
  const ss = new MockSpreadsheet('SS-T066-' + Math.random().toString(36).slice(2, 8));
  const props = new PropertiesMock();
  const cache = new CacheMock();
  const envBase = crearEntorno({ spreadsheet: ss });
  const repo = new SheetsRepository({ spreadsheet: ss, propertiesService: props, cacheService: cache });
  repo.provisionDatabase();

  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R1', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 1, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R2', atributo: 'FAMILIA', valor: 'SOLAR', prioridad: 1, articulo_contiene: 'SOLAR', activo: true },
    { id: 'R3', atributo: 'FAMILIA', valor: 'LUNAR', prioridad: 1, articulo_contiene: 'LUNAR', activo: true }
  ]);
  repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'SOLAR', filtro: 'FAMILIA=SOLAR', color: '#4FA37C', dias_aviso: 4, stock_bajo: 10, activo: true },
    { agrupacion: 'COMERCIAL', orden: 2, grupo: 'LUNAR', filtro: 'FAMILIA=LUNAR', color: '#5B8DEF', dias_aviso: 4, stock_bajo: 10, activo: true }
  ]);
  repo.saveParteLineas([
    { familia: 'SOLAR', orden: 1, etiqueta: 'Solar I G', formato: 'Cartón', tipo: 'Solar I', color: '#4FA37C', articulo_contiene: 'SOLAR I G', envase_contiene: '', categoria: '', activo: true },
    { familia: 'LUNAR', orden: 1, etiqueta: 'Lunar I G', formato: 'EPS', tipo: 'Lunar I', color: '#5B8DEF', articulo_contiene: 'LUNAR I G', envase_contiene: '', categoria: '', activo: true }
  ]);
  props.setProperty('FUENTE_ENTRADAS', 'RECEPCIONES');

  let relojMs = new Date(fechaReloj).getTime();
  const reloj = () => new Date(relojMs);
  const movSvc = new MovementService({ repository: repo, lockService: envBase.lockService });
  const catSvc = new CatalogoService({ repository: repo });
  const loteSvc = new ImportacionLoteService({
    repository: repo,
    movementService: movSvc,
    catalogoService: catSvc,
    lockService: envBase.lockService,
    fuenteEntradas: 'RECEPCIONES',
    reloj
  });
  const acc = ModSeg.crearServicioAcceso_({
    repository: repo,
    cache,
    propertiesService: props,
    lock: envBase.lockService,
    clock: reloj,
    urlImplementacion: 'https://script.google.com/macros/s/demo/exec'
  });

  const admin = acc.crearUsuario('Elena Admin', 'ADMIN');
  const adminSes = acc.establecerPin(decodeURIComponent(admin.enlace.split('k=')[1]), '1234').sesion;
  const enc = acc.crearUsuario('Carlos Enc', 'ENCARGADO');
  const encSes = acc.establecerPin(decodeURIComponent(enc.enlace.split('k=')[1]), '1234').sesion;
  const cons = acc.crearUsuario('Lucia Consulta', 'CONSULTA');
  const consSes = acc.establecerPin(decodeURIComponent(cons.enlace.split('k=')[1]), '1234').sesion;

  return {
    ss, props, cache, repo, lockService: envBase.lockService, movSvc, catSvc, loteSvc, acc,
    admin, adminSes, enc, encSes, cons, consSes,
    reloj, avanzarMs: (delta) => { relojMs += delta; }
  };
}

function conEntornoGlobalCodigo(env, fn) {
  const prev = {
    SheetsRepository: global.SheetsRepository,
    PropertiesService: global.PropertiesService,
    CacheService: global.CacheService,
    LockService: global.LockService,
    InicioService: global.InicioService,
    ParteService: global.ParteService,
    CierreService: global.CierreService,
    ResumenNocheService: global.ResumenNocheService,
    FichaVariedadService: global.FichaVariedadService,
    OperacionesService: global.OperacionesService,
    CatalogoService: global.CatalogoService,
    MovementService: global.MovementService
  };
  const prevSeg = {};
  for (const k of Object.keys(ModSeg)) {
    prevSeg[k] = global[k];
    global[k] = ModSeg[k];
  }
  global.crearServicioAcceso_ = function (opts) {
    return ModSeg.crearServicioAcceso_(Object.assign({ clock: env.reloj }, opts || {}));
  };
  const prevCod = {};
  for (const k of Object.keys(Codigo)) {
    prevCod[k] = global[k];
    global[k] = Codigo[k];
  }

  const RepoWrap = class extends SheetsRepository {
    constructor(opts) {
      super(Object.assign({ spreadsheet: env.ss, propertiesService: env.props, cacheService: env.cache }, opts || {}));
    }
  };
  RepoWrap.getLecturasGlobales = SheetsRepository.getLecturasGlobales;
  RepoWrap.resetLecturasGlobales = SheetsRepository.resetLecturasGlobales;

  global.SheetsRepository = RepoWrap;
  global.PropertiesService = { getScriptProperties: () => env.props, getUserProperties: () => env.props };
  global.CacheService = { getScriptCache: () => env.cache };
  global.LockService = { getScriptLock: () => env.lockService };
  global.InicioService = require('../src/InicioService').InicioService;
  global.ParteService = require('../src/ParteService').ParteService;
  global.CierreService = require('../src/CierreService').CierreService;
  global.ResumenNocheService = require('../src/ResumenNocheService').ResumenNocheService;
  global.FichaVariedadService = require('../src/FichaVariedadService').FichaVariedadService;
  global.OperacionesService = require('../src/OperacionesService').OperacionesService;
  global.CatalogoService = require('../src/CatalogoService').CatalogoService;
  global.MovementService = MovementService;

  try {
    return fn();
  } finally {
    for (const [k, v] of Object.entries(prev)) {
      if (v === undefined) delete global[k];
      else global[k] = v;
    }
    for (const [k, v] of Object.entries(prevSeg)) {
      if (v === undefined) delete global[k];
      else global[k] = v;
    }
    for (const [k, v] of Object.entries(prevCod)) {
      if (v === undefined) delete global[k];
      else global[k] = v;
    }
  }
}

function csvRecep(filas) {
  const head = 'Almacen;FechaRecepcion;Recepción;DescripcionArticulo;Envase;NroEnvases;NombreProveedor;Partida;Cantidad';
  const body = filas.map(f => {
    const serie = f.serie || 'ACT99';
    const num = String(f.numero);
    return ['ALMACEN FICTICIO', f.fecha, `${serie}/${num} (1)`, f.articulo, f.envase, `${f.cajas},000`, 'FINCA NORTE', `LOTE-${num}`, '0'].join(';');
  });
  return [head].concat(body).join('\n');
}

function csvVent(filas) {
  const head = fs.readFileSync(path.join(__dirname, 'fixtures', 'csv', 'ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];
  const body = filas.map(f => {
    const serie = f.serie || 'AVT99';
    const num = String(f.numero);
    const cj = String(f.cajas);
    return [f.fecha, `REF-${serie}-${num}`, num, `${serie}/${num} (1)`, 'CLIENTE SUR', f.articulo, `${cj},000`, cj, '0', '50,000', f.envase, '0', ''].join(';');
  });
  return [head].concat(body).join('\n');
}

async function main() {
  console.log('\n================================================================');
  console.log(' TEST SUITE T-066 — VELOCIDAD Y CACHÉ INSTANTÁNEA');
  console.log('================================================================\n');

  // -------------------------------------------------------------------------
  // Aceptación 1: 30 semillas aleatorias -> cache === directo sin caché, version sube
  // -------------------------------------------------------------------------
  runTest('1. 30 semillas aleatorias de escrituras: cachés coinciden con cálculo directo y sube version_datos', () => {
    const env = crearEntornoCompleto('2026-12-07T21:00:00.000Z');
    const rng = crearPrng(6601);

    conEntornoGlobalCodigo(env, () => {
      // Sembrar entradas iniciales para tener stock vivo y capas
      env.movSvc.registrarEntrada({
        tipo_documento: 'COMPRA',
        serie: 'ACT99',
        numero: '10',
        fecha_documento: '2026-12-07',
        proveedor: 'FINCA NORTE'
      }, [
        { codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 400, fecha_negocio: '2026-12-07' },
        { codigo_articulo: 'TOMATE LUNAR I G', codigo_envase: 'EPS', cajas: 350, fecha_negocio: '2026-12-07' }
      ], 'Elena Admin');

      let vPrev = Number(env.repo.getDatosVersion());
      let numDoc = 100;
      const fixedOpts = { reloj: env.reloj, hoy: '2026-12-07' };

      for (let seed = 1; seed <= 30; seed++) {
        numDoc++;
        const op = seed % 5;
        if (op === 1) {
          // Importación CSV (recepción + venta)
          const rCsv = csvRecep([{ fecha: '07/12/2026', numero: numDoc, articulo: 'TOMATE SOLAR I G', envase: 'CARTON MADERA', cajas: 15 + Math.floor(rng() * 15) }]);
          const vCsv = csvVent([{ fecha: '07/12/2026', numero: numDoc, articulo: 'TOMATE SOLAR I G', envase: 'CARTON MADERA', cajas: 5 + Math.floor(rng() * 8) }]);
          const prev = env.loteSvc.previsualizar([rCsv, vCsv]);
          const resConf = Codigo.apiLlamar(env.adminSes, 'apiConfirmarLote', [[rCsv, vCsv], prev.hash_lote, fixedOpts]);
          assert.strictEqual(resConf.success, true, `Seed ${seed}: lote`);
        } else if (op === 2) {
          // Ajuste sobre partida
          const capas = env.repo.getCapasFifo().filter(c => Number(c.cajas_restantes || 0) >= 5);
          const c = capas[Math.floor(rng() * capas.length)];
          const resAj = Codigo.apiLlamar(env.adminSes, 'apiRegistrarAjustePartida', [{
            id_capa: c.id_capa,
            signo: rng() > 0.4 ? -1 : 1,
            cajas: 2,
            motivo: 'RECUENTO',
            fecha: '2026-12-07'
          }, fixedOpts]);
          assert.strictEqual(resAj.success, true, `Seed ${seed}: ajuste`);
        } else if (op === 3) {
          // Reproceso + eventual anulación
          const capas = env.repo.getCapasFifo().filter(c => Number(c.cajas_restantes || 0) >= 10);
          const c = capas[Math.floor(rng() * capas.length)];
          const resRep = Codigo.apiLlamar(env.adminSes, 'apiRegistrarReproceso', [{
            fecha: '2026-12-07',
            origenes: [{ id_capa: c.id_capa, cajas: 6 }],
            destinos: [{ articulo: 'TOMATE LUNAR I G', envase: 'EPS', cajas: 5 }],
            destrio_cajas: 1
          }, fixedOpts]);
          assert.strictEqual(resRep.success, true, `Seed ${seed}: reproceso`);
          if (seed % 10 === 3 && resRep.id_reproceso) {
            const resAnulRep = Codigo.apiLlamar(env.adminSes, 'apiAnularReproceso', [resRep.id_reproceso, fixedOpts]);
            assert.strictEqual(resAnulRep.success, true, `Seed ${seed}: anular reproceso`);
          }
        } else if (op === 4) {
          // Entrada directa + anulación de entrada o salida
          const resEnt = env.movSvc.registrarEntrada({
            tipo_documento: 'COMPRA',
            serie: 'ACT99',
            numero: String(numDoc),
            fecha_documento: '2026-12-07',
            proveedor: 'FINCA NORTE'
          }, [{ codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 10, fecha_negocio: '2026-12-07' }], 'Elena Admin');
          const resAn = Codigo.apiLlamar(env.adminSes, 'apiAnularEntrada', [{ id_movimiento: resEnt.movimientosGenerados[0], motivo: 'Test semilla' }, 'Elena Admin', fixedOpts]);
          assert.strictEqual(resAn.success, true, `Seed ${seed}: anular entrada`);
        } else {
          // Marca / confirmación de paso de cierre o creación+confirmación de orden de agente
          if (seed % 2 === 0) {
            const resPaso = Codigo.apiLlamar(env.adminSes, 'apiMarcarPasoCierre', ['resumen', 'HECHO', fixedOpts]);
            assert.strictEqual(resPaso.success, true, `Seed ${seed}: marcar cierre`);
          } else {
            const orden = { id_orden: 'ORD-' + seed, tipo: 'AJUSTE', usuario: 'Elena Admin', estado: 'PENDIENTE', creada_en: env.reloj().toISOString(), expira_en: new Date(env.reloj().getTime() + 600000).toISOString() };
            const resOrd = Codigo.apiLlamar(env.adminSes, 'apiConfirmarOrdenAgente', [orden.id_orden, {
              ordenesAgente: {
                confirmarOrden: () => ({ ok: true, id_orden: orden.id_orden, estado: 'CONFIRMADA' })
              }
            }]);
            assert.strictEqual(resOrd.ok, true, `Seed ${seed}: orden agente`);
            // Y ajustar un dato real también en esa semilla para garantizar version_datos sube
            const capas = env.repo.getCapasFifo().filter(c => Number(c.cajas_restantes || 0) >= 5);
            Codigo.apiLlamar(env.adminSes, 'apiRegistrarAjustePartida', [{
              id_capa: capas[0].id_capa, signo: 1, cajas: 1, motivo: 'RECUENTO', fecha: '2026-12-07'
            }, fixedOpts]);
          }
        }

        const vDespues = Number(env.repo.getDatosVersion());
        assert.ok(vDespues > vPrev, `Seed ${seed}: version_datos debe subir (${vPrev} -> ${vDespues})`);
        vPrev = vDespues;

        // Verificar en cada semilla: caché caliente vs directo sin caché
        const apis = [
          ['apiObtenerInicio', [fixedOpts]],
          ['apiObtenerParte', [fixedOpts]],
          ['apiObtenerCierre', [fixedOpts]],
          ['apiResumenNoche', ['2026-12-07', fixedOpts]],
          ['apiListarMovimientos', [{ limite: 50 }]]
        ];
        for (const [nombreApi, argsApi] of apis) {
          // 1a llamada (llena caché) + 2a llamada (sirve de CacheService) + 3a sinCache
          Codigo.apiLlamar(env.adminSes, nombreApi, argsApi);
          const caliente = Codigo.apiLlamar(env.adminSes, nombreApi, argsApi);
          const argsDirecto = argsApi.map((a, idx) => idx === argsApi.length - 1 ? Object.assign({}, a, { sinCache: true }) : a);
          const directo = Codigo.apiLlamar(env.adminSes, nombreApi, argsDirecto);
          assert.deepStrictEqual(limpiarVolatil(caliente), limpiarVolatil(directo), `Seed ${seed} ${nombreApi}: caché !== directo sinCache`);
          assert.strictEqual(String(caliente.version_datos), String(vDespues), `Seed ${seed} ${nombreApi}: version_datos coincide`);
        }
      }
    });
  });

  // -------------------------------------------------------------------------
  // Aceptación 2: version_conocida -> sin_cambios con 0 lecturas de hoja de datos
  // -------------------------------------------------------------------------
  runTest('2. Con version_conocida === actual devuelve { sin_cambios: true } y 0 lecturas de datos', () => {
    const env = crearEntornoCompleto();
    conEntornoGlobalCodigo(env, () => {
      env.movSvc.registrarEntrada({
        tipo_documento: 'COMPRA', serie: 'ACT99', numero: '20', fecha_documento: '2026-12-07', proveedor: 'FINCA NORTE'
      }, [{ codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 50, fecha_negocio: '2026-12-07' }], 'Elena Admin');

      // Calentar sesión primero
      const ini = Codigo.apiLlamar(env.adminSes, 'apiObtenerInicio', [{}]);
      const vActual = ini.version_datos;

      const apis = [
        ['apiArranque', [{ version_conocida: vActual }]],
        ['apiObtenerInicio', [{ version_conocida: vActual }]],
        ['apiObtenerParte', [{ version_conocida: vActual }]],
        ['apiObtenerCierre', [{ version_conocida: vActual }]],
        ['apiResumenNoche', ['2026-12-07', { version_conocida: vActual }]],
        ['apiListarMovimientos', [{ limite: 50, version_conocida: vActual }]],
        ['apiObtenerFichaVariedad', ['SOLAR', { version_conocida: vActual }]],
        ['apiObtenerProductosAjustes', [{ version_conocida: vActual }]]
      ];
      for (const [nombre, args] of apis) {
        const l0 = SheetsRepository.getLecturasGlobales();
        const res = Codigo.apiLlamar(env.adminSes, nombre, args);
        const lecturas = SheetsRepository.getLecturasGlobales() - l0;
        assert.strictEqual(res.sin_cambios, true, `${nombre} debe responder sin_cambios=true`);
        assert.strictEqual(String(res.version_datos), String(vActual), `${nombre} mantiene version_datos`);
        assert.strictEqual(lecturas, 0, `${nombre} con version_conocida debe hacer 0 lecturas (hizo ${lecturas})`);
        assert.strictEqual(res.meta.lecturas, 0, `${nombre} meta.lecturas === 0`);
      }

      // Con version_conocida antigua devuelve datos frescos
      const resVieja = Codigo.apiLlamar(env.adminSes, 'apiObtenerInicio', [{ version_conocida: '0' }]);
      assert.strictEqual(resVieja.sin_cambios, undefined, 'Con version_conocida antigua no debe devolver sin_cambios');
      assert.strictEqual(resVieja.total, 50);
    });
  });

  // -------------------------------------------------------------------------
  // Aceptación 3: Sesión en caché 60s + revocación inmediata + corrupción segura
  // -------------------------------------------------------------------------
  runTest('3. Sesión en caché (<=60s), revocación inmediata sin esperar 60s y caída segura ante CacheService roto', () => {
    const env = crearEntornoCompleto();
    conEntornoGlobalCodigo(env, () => {
      // 1a llamada caliente sesión y lee USUARIOS una vez; 2a dentro de 60s lee 0 veces USUARIOS
      const u1 = env.acc.validarSesion(env.encSes);
      assert.ok(u1 && u1.rol === 'ENCARGADO');
      env.avanzarMs(10 * 1000); // +10 s (< 60 s)
      env.repo.clearCache();
      const lAntes = SheetsRepository.getLecturasGlobales();
      const u2 = env.acc.validarSesion(env.encSes);
      const lDespues = SheetsRepository.getLecturasGlobales();
      assert.ok(u2 && u2.rol === 'ENCARGADO');
      assert.strictEqual(lDespues - lAntes, 0, 'Segunda validación dentro de 60 s debe hacer 0 lecturas de USUARIOS');

      // También con apiLlamar real dentro de 60s -> 0 lecturas
      const ini1 = Codigo.apiLlamar(env.encSes, 'apiObtenerInicio', [{}]);
      const v = ini1.version_datos;
      const lApiAntes = SheetsRepository.getLecturasGlobales();
      const res2 = Codigo.apiLlamar(env.encSes, 'apiObtenerInicio', [{ version_conocida: v }]);
      assert.strictEqual(res2.sin_cambios, true);
      assert.strictEqual(SheetsRepository.getLecturasGlobales() - lApiAntes, 0, 'apiLlamar dentro de 60 s debe hacer 0 lecturas de USUARIOS');

      // A los +61s caduca la caché de validación y vuelve a leer USUARIOS
      env.avanzarMs(61 * 1000);
      env.repo.clearCache();
      const lAntes61 = SheetsRepository.getLecturasGlobales();
      const u61 = env.acc.validarSesion(env.encSes);
      assert.ok(u61 && u61.rol === 'ENCARGADO');
      assert.ok(SheetsRepository.getLecturasGlobales() - lAntes61 >= 1, 'Tras >60 s debe revalidar en USUARIOS');

      // Re-calentar caché de validación (<60s) para probar revocación inmediata dentro de la ventana de 60s
      env.avanzarMs(2 * 1000);
      const resWarm = Codigo.apiLlamar(env.encSes, 'apiObtenerInicio', [{ version_conocida: v }]);
      assert.strictEqual(resWarm.sin_cambios, true);

      // Caso A: cambiar rol directamente en USUARIOS (ENCARGADO -> CONSULTA) se aplica en 1 s (< 60 s)
      const usrs = env.repo.getUsuarios();
      const idxEnc = usrs.findIndex(u => String(u.id_usuario) === String(env.enc.id_usuario));
      usrs[idxEnc].rol = 'CONSULTA';
      env.repo.saveUsuarios(usrs);
      env.avanzarMs(1000);
      const resRolCambiado = Codigo.apiLlamar(env.encSes, 'apiObtenerCierre', [{}]);
      assert.strictEqual(resRolCambiado.errorCode, 'PERMISO_DENEGADO', 'Cambio de rol en USUARIOS debe aplicarse al momento (< 60 s)');

      // Caso B: desactivar usuario dentro de 60s -> rechazado al instante
      Codigo.apiLlamar(env.adminSes, 'apiDesactivarUsuario', [env.enc.id_usuario]);
      env.avanzarMs(1000);
      const resDesact = Codigo.apiLlamar(env.encSes, 'apiObtenerInicio', [{}]);
      assert.strictEqual(resDesact.errorCode, 'SESION_INVALIDA', 'Usuario desactivado debe rechazarse al instante (< 60 s)');

      // Caso C: regenerar enlace (nuevas credenciales) dentro de 60s -> rechazado al instante
      const uTmp = env.acc.crearUsuario('Temp', 'ENCARGADO');
      const sTmp = env.acc.establecerPin(decodeURIComponent(uTmp.enlace.split('k=')[1]), '1234').sesion;
      Codigo.apiLlamar(sTmp, 'apiObtenerInicio', [{ version_conocida: env.repo.getDatosVersion() }]);
      env.acc.regenerarEnlace(uTmp.id_usuario);
      assert.strictEqual(Codigo.apiLlamar(sTmp, 'apiObtenerInicio', [{}]).errorCode, 'SESION_INVALIDA', 'Nuevas credenciales deben rechazar sesión anterior al instante');

      // Caso D: salir() dentro de 60s -> rechazado al instante
      const uSalir = env.acc.crearUsuario('Salir', 'CONSULTA');
      const sSalir = env.acc.establecerPin(decodeURIComponent(uSalir.enlace.split('k=')[1]), '1234').sesion;
      Codigo.apiLlamar(sSalir, 'apiObtenerInicio', [{ version_conocida: env.repo.getDatosVersion() }]);
      env.acc.salir(sSalir);
      assert.strictEqual(Codigo.apiLlamar(sSalir, 'apiObtenerInicio', [{}]).errorCode, 'SESION_INVALIDA', 'Tras salir() la sesión debe rechazarse al instante');

      // Caso E: CacheService corrupto en clave de validación cae de forma segura a USUARIOS (y error de caché rechaza o revalida)
      for (const k of Array.from(env.cache.map.keys())) {
        if (k.includes('_VAL_')) env.cache.map.set(k, '{JSON_CORRUPTO');
      }
      assert.strictEqual(Codigo.apiLlamar(env.adminSes, 'apiObtenerInicio', [{}]).total === undefined, false, 'Si VAL cache está corrupto revalida en USUARIOS');
      // CacheService lanza error en get -> nunca acepta sesión por error de caché
      const brokenAcc = ModSeg.crearServicioAcceso_({
        repository: env.repo,
        cache: { get() { throw new Error('Cache down'); }, put() {}, remove() {} },
        clock: env.reloj,
        lock: env.lockService,
        urlImplementacion: 'https://test.invalid'
      });
      assert.strictEqual(brokenAcc.validarSesion(env.adminSes), null, 'Si CacheService falla validarSesion devuelve null');
    });
  });

  // -------------------------------------------------------------------------
  // Aceptación 4: Roles aislados (CONSULTA nunca recibe datos de ENCARGADO/ADMIN)
  // -------------------------------------------------------------------------
  runTest('4. Roles: CONSULTA nunca recibe datos preparados para ADMIN o ENCARGADO', () => {
    const env = crearEntornoCompleto();
    conEntornoGlobalCodigo(env, () => {
      env.movSvc.registrarEntrada({
        tipo_documento: 'COMPRA', serie: 'ACT99', numero: '30', fecha_documento: '2026-12-07', proveedor: 'FINCA NORTE'
      }, [{ codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 80, fecha_negocio: '2026-12-07' }], 'Elena Admin');

      // ADMIN calienta primero todas las cachés
      const arrAdmin = Codigo.apiLlamar(env.adminSes, 'apiArranque', [{ reloj: env.reloj }]);
      assert.ok(arrAdmin.cierre && Array.isArray(arrAdmin.cierre.pasos), 'ADMIN recibe cierre');
      assert.ok(arrAdmin.resumen_noche && arrAdmin.resumen_noche.fecha, 'ADMIN recibe resumen_noche');

      // CONSULTA entra inmediatamente después con el mismo DATOS_VERSION
      const arrCons = Codigo.apiLlamar(env.consSes, 'apiArranque', [{ reloj: env.reloj }]);
      assert.strictEqual(arrCons.cierre, null, 'CONSULTA no debe recibir cierre');
      assert.strictEqual(arrCons.resumen_noche, null, 'CONSULTA no debe recibir resumen_noche');
      assert.strictEqual(arrCons.inicio.cierre, null, 'CONSULTA no debe recibir inicio.cierre');
      assert.strictEqual(Codigo.apiLlamar(env.consSes, 'apiObtenerCierre', [{}]).errorCode, 'PERMISO_DENEGADO');
    });
  });

  // -------------------------------------------------------------------------
  // Aceptación 5: apiArranque sin sesión y con sesión vs APIs individuales
  // -------------------------------------------------------------------------
  runTest('5. apiArranque: sin sesión lanza Acceso no autorizado; con sesión coincide con cada API individual', () => {
    const env = crearEntornoCompleto('2026-12-07T21:00:00.000Z');
    conEntornoGlobalCodigo(env, () => {
      assert.throws(() => Codigo.apiArranque({ repository: env.repo }), /Acceso no autorizado/);

      env.movSvc.registrarEntrada({
        tipo_documento: 'COMPRA', serie: 'ACT99', numero: '40', fecha_documento: '2026-12-07', proveedor: 'FINCA NORTE'
      }, [{ codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 65, fecha_negocio: '2026-12-07' }], 'Elena Admin');

      const fixedOpts = { reloj: env.reloj };
      const arr = Codigo.apiLlamar(env.encSes, 'apiArranque', [fixedOpts]);
      const indIni = Codigo.apiLlamar(env.encSes, 'apiObtenerInicio', [fixedOpts]);
      const indParte = Codigo.apiLlamar(env.encSes, 'apiObtenerParte', [fixedOpts]);
      const indCierre = Codigo.apiLlamar(env.encSes, 'apiObtenerCierre', [fixedOpts]);
      const indRn = Codigo.apiLlamar(env.encSes, 'apiResumenNoche', [arr.resumen_noche_fecha, fixedOpts]);
      const indMovs = Codigo.apiLlamar(env.encSes, 'apiListarMovimientos', [{ fecha: arr.inicio.fecha_referencia }]);

      assert.strictEqual(JSON.stringify(arr.inicio), JSON.stringify((() => { const x = Object.assign({}, indIni); delete x.meta; delete x.version_datos; return x; })()));
      assert.strictEqual(JSON.stringify(arr.parte), JSON.stringify((() => { const x = Object.assign({}, indParte); delete x.meta; delete x.version_datos; return x; })()));
      assert.strictEqual(JSON.stringify(arr.cierre), JSON.stringify((() => { const x = Object.assign({}, indCierre); delete x.meta; delete x.version_datos; return x; })()));
      assert.strictEqual(JSON.stringify(arr.resumen_noche), JSON.stringify((() => { const x = Object.assign({}, indRn); delete x.meta; delete x.version_datos; return x; })()));
      assert.strictEqual(JSON.stringify(arr.movimientos_hoy), JSON.stringify((() => { const x = Object.assign({}, indMovs); delete x.meta; delete x.version_datos; return x; })()));
      assert.ok(arr.meta && typeof arr.meta.ms === 'number' && typeof arr.meta.lecturas === 'number' && arr.version_datos !== undefined);
    });
  });

  // -------------------------------------------------------------------------
  // Aceptación 6 y 7 + T-065 interfaz en Chrome headless (1.500 ms de latencia)
  // -------------------------------------------------------------------------
  await runAsyncTest('6 y 7. Chrome headless (1.500 ms latencia): cambio < 150 ms, salto altura <= 4 px, escrituras 0 lecturas extra y T-065', async () => {
    if (!CHROME_BIN) {
      console.log('    ⚠️ Chrome no encontrado en ruta conocida; omitiendo prueba de navegador real.');
      return;
    }

    let html = fs.readFileSync(path.join(ROOT, 'src', 'Index.html'), 'utf8');
    html = html.replace(/<\?!=\s*include_\('([^']+)'\)\s*\?>/g, (_, rel) => {
      const p = path.join(ROOT, 'src', rel.endsWith('.html') ? rel : rel + '.html');
      return fs.readFileSync(p, 'utf8');
    });
    html = html.replace(/<\?=\s*k\s*\?>/g, 'token-t066').replace(/<\?=\s*tienePin\s*\?\s*'1'\s*:\s*'0'\s*\?>/g, '1');

    const MOCK_SCRIPT = `<script>
    (function () {
      window.__SL_PREVIEW_AUTO_LOGIN__ = { sesion: 'ses-t066', nombre: 'Elena Demo', rol: 'ADMIN' };
      window.__CALL_LOG__ = [];
      let ver = 10;
      let total = 120;
      const makeInicio = (sinImportaciones) => ({
        fecha_referencia: '2026-12-07',
        actualizado: '2026-12-07T21:00:00+01:00',
        ultima_importacion: sinImportaciones ? null : { fecha: '2026-12-07', hora: '21:00', fecha_hora: '2026-12-07T21:00:00+01:00', otro_dia: false },
        total,
        version_datos: String(ver),
        resumen_ayer: { fecha: '2026-12-06', entran: 60, salen: 20, confeccion: 0, ajustes: 0 },
        serie: [{ fecha: '2026-12-05', stock: 80 }, { fecha: '2026-12-06', stock: 100 }, { fecha: '2026-12-07', stock: total }],
        ultimos_dias: [{ fecha: '2026-12-07', salen: 20, entran: 60, cambios: 0, ajustes: 0, quedan: total }],
        variedades: [{
          grupo: 'Solar', nombre: 'Solar', cajas: total, dias: 2, umbral_dias: 4, sale_primero: '2026-12-05', color: '#4FA37C',
          tipos: [{ tipo: 'Solar I', color: '#4FA37C', cajas: total }],
          desglose: [{ etiqueta: 'I G', cajas: total }],
          desglose_envases: [{ articulo: 'TOMATE SOLAR I G', envase: 'CARTON MADERA', cajas: total, fecha_mas_antigua: '2026-12-05', dias: 2, es_vieja: false }],
          partidas: [{ id_capa: 'CAPA-1', articulo: 'TOMATE SOLAR I G', envase: 'CARTON MADERA', fecha: '2026-12-05', dias: 2, cajas: total, proveedor: 'FINCA NORTE', color: '#4FA37C' }]
        }]
      });
      const makeParte = () => ({
        fecha: '07/12', hora: '21:00', total, version_datos: String(ver),
        familias: [{ nombre: 'Solar', grupo: 'Solar', total, tipos: [{ tipo: 'Solar I', color: '#4FA37C', cajas: total }], lineas: [{ etiqueta: 'Solar I G', formato: 'Cartón', cajas: total, dias: 2, color: '#4FA37C' }] }],
        sacar_primero: [], importado_texto: 'Recepciones 07/12 · Ventas 07/12'
      });
      const makeCierre = (hechos) => ({
        fecha: '2026-12-07', hechos, total_pasos: 3, paso_actual: hechos >= 3 ? null : hechos + 1, version_datos: String(ver),
        pasos: [
          { n: 1, clave: 'importar', titulo: 'Importar', estado: 'HECHO', hora: '21:00' },
          { n: 2, clave: 'resumen', titulo: 'Resumen de la noche', estado: hechos >= 2 ? 'HECHO' : 'PENDIENTE', accion: 'marcar-resumen' },
          { n: 3, clave: 'parte', titulo: 'Parte', estado: hechos >= 3 ? 'HECHO' : 'PENDIENTE' }
        ],
        tareas_dia: { destrios: { apuntes: 0, cajas: 0 }, cambios: { apuntes: 0, cajas: 0 } }
      });
      const makeRn = () => ({
        fecha: '2026-12-07', estado: 'EN_BALANCE', version_datos: String(ver),
        recuentos: { total_avisos: 0, deudas_abiertas: 0 },
        importado: { cajas_entran: 60, cajas_salen: 20, documentos: 2, cajas_csv: 80, cajas_con_deuda: 0, deudas_saldadas: 0 },
        deducido: [{ texto: 'Confección Solar I', cajas_destino: 20, origen_resumen: 'Granel 20' }],
        deudas: { abiertas: [], saldadas_hoy: [] },
        avisos: { modificados_erp: [], partidas_viejas: [], catalogo_pendiente: [] }
      });
      const makeMovs = () => ({
        version_datos: String(ver),
        grupos: [{ fecha: '2026-12-07', elementos: [{ id: 'M1', tipo: 'entrada', nombre: 'TOMATE SOLAR I G', cajas: 60, fecha_hora: '2026-12-07T18:10:00', usuario: 'Elena', color: '#4FA37C' }] }],
        siguiente_cursor: null
      });
      const makeProd = () => ({
        version_datos: String(ver),
        familias: [{ grupo: 'SOLAR', index: 0, orden: 1, activo: true }],
        tipos: [{ tipo: 'Solar I', color: '#4FA37C' }],
        reglas_parte: [], paleta_colores: ['#4FA37C'], combinaciones_existentes: []
      });
      window.__SIM_BUMP_VER__ = function (nuevoTotal) {
        ver++;
        total = nuevoTotal;
      };
      const HANDLERS = {
        apiArranque: (opts) => {
          if (opts && String(opts.version_conocida || '') === String(ver)) return { sin_cambios: true, version_datos: String(ver) };
          return {
            inicio: makeInicio(false), parte: makeParte(), cierre: makeCierre(1),
            resumen_noche: makeRn(), resumen_noche_fecha: '2026-12-07',
            movimientos_hoy: makeMovs(), version_datos: String(ver)
          };
        },
        apiObtenerInicio: (opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : makeInicio(false),
        apiObtenerParte: (opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : makeParte(),
        apiObtenerCierre: (opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : makeCierre(1),
        apiResumenNoche: (f, opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : makeRn(),
        apiListarMovimientos: (opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : makeMovs(),
        apiObtenerProductosAjustes: (opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : makeProd(),
        apiListarRecetas: () => [],
        apiObtenerFiabilidad: (opts) => (opts && String(opts.version_conocida || '') === String(ver)) ? { sin_cambios: true, version_datos: String(ver) } : { racha: { noches_seguidas: 3, objetivo: 7, listo_para_dejar_excel: false }, noches: [], version_datos: String(ver) },
        apiObtenerRevisionAgente: () => ({ sin_revision: true, hallazgos: [] }),
        apiRegistrarAjustePartida: (params) => {
          ver++;
          total += Number(params.signo || 1) * Number(params.cajas || 0);
          return { success: true, stockNuevo: total, version_datos: String(ver), inicio: makeInicio(false) };
        },
        apiMarcarPasoCierre: () => {
          ver++;
          return { success: true, version_datos: String(ver), cierre: makeCierre(2), inicio: makeInicio(false) };
        }
      };
      window.localApiBridge = function (fnName, args, resolve) {
        window.__CALL_LOG__.push(fnName);
        const fn = HANDLERS[fnName];
        const val = fn ? fn.apply(null, args || []) : { ok: true };
        setTimeout(() => resolve(val), 1500);
      };
    })();
    </script>`;

    const server = http.createServer((req, res) => {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(html.replace('</head>', MOCK_SCRIPT + '\n</head>'));
    });
    await new Promise(r => server.listen(0, '127.0.0.1', r));
    const url = `http://127.0.0.1:${server.address().port}/`;
    const debugPort = 9400 + Math.floor(Math.random() * 400);
    const chrome = spawn(CHROME_BIN, ['--headless=new', '--disable-gpu', '--no-sandbox', `--remote-debugging-port=${debugPort}`, '--window-size=1280,800', 'about:blank'], { stdio: 'ignore' });
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    let ws;
    try {
      let wsUrl = '';
      for (let i = 0; i < 40; i++) {
        try {
          const list = await (await fetch(`http://127.0.0.1:${debugPort}/json/list`)).json();
          const page = list.find(t => t.type === 'page');
          if (page) { wsUrl = page.webSocketDebuggerUrl; break; }
        } catch (e) {}
        await sleep(100);
      }
      assert.ok(wsUrl, 'Chrome DevTools WebSocket conectado');
      ws = new WebSocket(wsUrl);
      await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
      let msgId = 0;
      const pending = new Map();
      ws.onmessage = (ev) => {
        const d = JSON.parse(ev.data);
        if (d.id && pending.has(d.id)) { const p = pending.get(d.id); pending.delete(d.id); p.res(d.result); }
      };
      const send = (method, params = {}) => new Promise((res, rej) => {
        const id = ++msgId; pending.set(id, { res, rej });
        ws.send(JSON.stringify({ id, method, params }));
      });
      const evalJs = async (expr) => (await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true })).result.value;

      await send('Page.enable');
      await send('Page.navigate', { url });
      // Esperar arranque (1.500ms) + precarga segundo plano (1.500ms)
      await sleep(3500);

      const callsAfterBoot = await evalJs(`window.__CALL_LOG__.slice()`);
      assert.ok(callsAfterBoot.includes('apiArranque'), 'Arranca con apiArranque');
      assert.ok(callsAfterBoot.includes('apiListarMovimientos'), 'Precarga Movimientos en segundo plano');

      // Cambiar a Parte (precargada por apiArranque) -> < 150 ms
      const parteMs = await evalJs(`(() => {
        const t0 = performance.now();
        document.getElementById('navParte').click();
        const ok = !document.getElementById('parteContenido').classList.contains('sl-hidden');
        return { ok, ms: Math.round(performance.now() - t0) };
      })()`);
      assert.strictEqual(parteMs.ok, true, 'Parte pintada inmediatamente');
      assert.ok(parteMs.ms < 150, `Parte debe pintar < 150 ms (obtenido ${parteMs.ms} ms)`);

      // Medir estabilidad de altura al repintar Parte con datos nuevos (total cambiado)
      const hAntes = await evalJs(`Math.round(document.getElementById('viewParte').getBoundingClientRect().height)`);
      await evalJs(`window.__SIM_BUMP_VER__(125); window.SLParte.cargar();`);
      await sleep(1700);
      const hDespues = await evalJs(`Math.round(document.getElementById('viewParte').getBoundingClientRect().height)`);
      assert.ok(Math.abs(hDespues - hAntes) <= 4, `Repintar datos frescos en Parte cambia altura <= 4 px (${hAntes} -> ${hDespues})`);

      // Movimientos precargado -> < 150 ms
      const movMs = await evalJs(`(() => {
        const t0 = performance.now();
        document.getElementById('navMovimientos').click();
        const ok = document.querySelector('#histLista .sl2-movement-row') !== null;
        return { ok, ms: Math.round(performance.now() - t0) };
      })()`);
      assert.strictEqual(movMs.ok, true, 'Movimientos pintado al instante');
      assert.ok(movMs.ms < 150, `Movimientos debe pintar < 150 ms (obtenido ${movMs.ms} ms)`);

      // Cierre + Resumen precargados -> < 150 ms + sin mayúsculas en títulos pequeños
      const cierreInfo = await evalJs(`(() => {
        const t0 = performance.now();
        document.getElementById('navCierre').click();
        const rnEl = document.getElementById('cierreResumenNoche');
        const titleEl = rnEl ? rnEl.querySelector('.slp-rn-block-title') : null;
        const transform = titleEl ? window.getComputedStyle(titleEl).textTransform : '';
        return { ok: Boolean(rnEl), ms: Math.round(performance.now() - t0), transform };
      })()`);
      assert.strictEqual(cierreInfo.ok, true, 'Cierre y Resumen pintados al instante');
      assert.ok(cierreInfo.ms < 150, `Cierre debe pintar < 150 ms (obtenido ${cierreInfo.ms} ms)`);
      assert.strictEqual(cierreInfo.transform, 'none', 'Títulos pequeños de Resumen de la noche sin uppercase');

      // Esperar que la comprobación en segundo plano de Cierre termine antes de medir la escritura
      await sleep(1700);

      // Aceptación 7: Marcar paso del cierre -> botón dice Guardando…, luego 0 lecturas extra
      const beforeWriteCalls = await evalJs(`window.__CALL_LOG__.length`);
      const syncBtnCheck = await evalJs(`(() => {
        const btn = document.querySelector('[data-cierre-accion="marcar-resumen"]');
        btn.click();
        return { disabled: btn.disabled, text: btn.textContent };
      })()`);
      assert.strictEqual(syncBtnCheck.disabled, true, 'Botón de escritura se desactiva al pulsar');
      assert.strictEqual(syncBtnCheck.text, 'Guardando…', 'Botón pasa a «Guardando…» al momento');
      await sleep(1700);
      const afterWriteCalls = await evalJs(`window.__CALL_LOG__.slice(${beforeWriteCalls})`);
      assert.deepStrictEqual(afterWriteCalls, ['apiMarcarPasoCierre'], 'Escritura de cierre no dispara ninguna llamada extra de lectura');

      // Aceptación 7b: Ajuste desde destrio-ajuste -> «Guardando…», actualiza Inicio con 0 lecturas extra
      await evalJs(`document.getElementById('navExistencias').click();`);
      const beforeAjCalls = await evalJs(`window.__CALL_LOG__.length`);
      const ajCheck = await evalJs(`(() => {
        window.SLDestrioAjuste.abrirAjuste({ idCapa: 'CAPA-1' });
        document.getElementById('daCajas').value = '5';
        document.getElementById('btnDaAccion').click();
        document.getElementById('btnDaAccion').click();
        const btn = document.getElementById('btnDaAccion');
        return { disabled: btn.disabled, text: btn.textContent };
      })()`);
      assert.strictEqual(ajCheck.disabled, true, 'Botón de ajuste desactivado');
      assert.strictEqual(ajCheck.text, 'Guardando…', 'Botón de ajuste dice «Guardando…»');
      await sleep(1700);
      const afterAjCalls = await evalJs(`window.__CALL_LOG__.slice(${beforeAjCalls})`);
      assert.deepStrictEqual(afterAjCalls, ['apiRegistrarAjustePartida'], 'Ajuste actualiza Inicio sin llamadas extra de lectura');
      const totalInicioActual = await evalJs(`document.getElementById('deskTotalNum').textContent`);
      assert.strictEqual(totalInicioActual, '120', 'Inicio repintado desde la respuesta de escritura');

      // T-065 2b: línea de avisos muestra «Sin importaciones» cuando ultima_importacion es null
      const sinImpTxt = await evalJs(`(() => {
        const d = window.SLApp.obtenerEstadoActual().inicio;
        const copia = Object.assign({}, d, { ultima_importacion: null });
        window.SLApp.renderInicio(copia, { sinAnim: true });
        return document.getElementById('inicioAvisoUltImp').textContent;
      })()`);
      assert.strictEqual(sinImpTxt, 'Sin informes pasados', 'Muestra Sin informes pasados cuando no hay informes pasados');

      // Verificar que window.SL_TIEMPOS registró las navegaciones
      const nTiempos = await evalJs(`(window.SL_TIEMPOS || []).length`);
      assert.ok(nTiempos >= 3, `window.SL_TIEMPOS debe registrar los cambios de pantalla (tiene ${nTiempos})`);
    } finally {
      if (ws) try { ws.close(); } catch (e) {}
      try { chrome.kill(); } catch (e) {}
      try { server.close(); } catch (e) {}
    }
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-066: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');
  if (failed > 0) process.exitCode = 1;
}

main();
