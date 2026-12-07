/**
 * STOCK-LIGHT — Suite de pruebas T-067:
 * Agente de correcciones: equivalencias, recetas, no seguir, saldar deudas,
 * detección automática de configuraciones, descarte en REVISIONES_IA, simulación = realidad y UI.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno: crearEntornoMock } = require('./helpers/mockSheets');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { RecetasService } = require('../src/Recetas');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { conContextoDePrueba_, rolAlcanza_ } = require('../src/Seguridad');
const { OrdenesAgente } = require('../src/agente/OrdenesAgente');
const { HerramientasAgente } = require('../src/agente/HerramientasAgente');
const { AgenteService } = require('../src/agente/AgenteService');
const { obtenerEsquemasPorRol_, PROMPT_SISTEMA_, PROMPT_REVISION_ } = require('../src/agente/AgenteNucleo');
const codigo = require('../src/Código');

const UI_DIR = path.join(__dirname, '..', 'src', 'ui');
const FIXTURE_DIR = path.join(__dirname, 'fixtures', 'csv');
const HEADER_VENTAS = fs.readFileSync(path.join(FIXTURE_DIR, 'ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];

let passed = 0;
let failed = 0;

async function runTest(name, fn) {
  try {
    await fn();
    console.log(`  ✅ [PASS] ${name}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     ${err && err.stack ? err.stack : err}`);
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

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function crearPropsMock(inicial = {}) {
  const mapa = new Map(Object.entries(inicial));
  return {
    getProperty: k => (mapa.has(k) ? mapa.get(k) : null),
    setProperty: (k, v) => { mapa.set(String(k), String(v)); },
    deleteProperty: k => { mapa.delete(String(k)); },
    getProperties: () => Object.fromEntries(mapa.entries())
  };
}

function crearCacheMock() {
  const mapa = new Map();
  return {
    get: k => (mapa.has(k) ? mapa.get(k) : null),
    put: (k, v) => { mapa.set(String(k), String(v)); },
    remove: k => { mapa.delete(String(k)); }
  };
}

function crearUrlFetchSecuencia(respuestas) {
  let idx = 0;
  const llamadas = [];
  return {
    llamadas,
    fetch(url, params) {
      const cuerpo = params && params.payload ? JSON.parse(params.payload) : null;
      llamadas.push({ url, params, cuerpo });
      const siguiente = respuestas[Math.min(idx, respuestas.length - 1)];
      idx++;
      const res = typeof siguiente === 'function' ? siguiente(cuerpo, idx - 1) : siguiente;
      const status = res && res.status !== undefined ? res.status : 200;
      const bodyStr = typeof res.body === 'string' ? res.body : JSON.stringify(res.body !== undefined ? res.body : res);
      return {
        getResponseCode: () => status,
        getContentText: () => bodyStr
      };
    }
  };
}

function snapshotLibro(ss, excluir = []) {
  const excl = new Set(excluir);
  const out = {};
  const sheets = typeof ss.getSheets === 'function' ? ss.getSheets() : Object.values(ss.sheets || {});
  for (const sheet of sheets) {
    const name = sheet.getName();
    if (excl.has(name)) continue;
    const rows = sheet.getLastRow();
    const cols = sheet.getLastColumn();
    out[name] = (rows > 0 && cols > 0) ? sheet.getRange(1, 1, rows, cols).getValues() : [];
  }
  return JSON.stringify(out);
}

function csvVentas(filas) {
  return [HEADER_VENTAS].concat(filas.map(f => {
    const serie = f.serie || 'AVT99';
    const num = String(f.numero);
    const linea = f.linea || 1;
    const cj = String(f.cajas);
    return [
      f.fecha, `REF-${serie}-${num}`, num, `${serie}/${num} (${linea})`,
      f.cliente || 'CLIENTE FICTICIO', f.articulo, `${cj},000`, cj, '0', '50,000', f.envase, '0', ''
    ].join(';');
  })).join('\n');
}

function sembrarBase(fechaReloj = '2026-12-07T20:00:00.000Z') {
  const { ss, lockService } = crearEntornoMock();
  const repo = new SheetsRepository({ spreadsheet: ss });
  repo.provisionDatabase();
  const reloj = () => new Date(fechaReloj);

  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R-SEG-TOM', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R-FAM-SOL', atributo: 'FAMILIA', valor: 'SOLAR', prioridad: 20, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R-SEG-PEP', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'PEPINO', activo: true },
    { id: 'R-FAM-PEP', atributo: 'FAMILIA', valor: 'PEPINO', prioridad: 20, articulo_contiene: 'PEPINO', activo: true },
    { id: 'R-SEG-ROS', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'ROSA', activo: true },
    { id: 'R-FAM-ROS', atributo: 'FAMILIA', valor: 'ROSA', prioridad: 20, articulo_contiene: 'ROSA', activo: true }
  ]);

  const props = crearPropsMock({
    AGENTE_ACTIVO: 'SI',
    ANTHROPIC_API_KEY: 'sk-ant-test-t067',
    AGENTE_MODELO: 'claude-haiku-5-5',
    AGENTE_MODELO_REVISION: 'claude-sonnet-5-5',
    AGENTE_TOPE_USD_MES: '20'
  });
  const cache = crearCacheMock();
  const catalogo = new CatalogoService({ repository: repo });
  const mov = new MovementService({ repository: repo, lockService });
  const recetas = new RecetasService({ repository: repo, catalogoService: catalogo, movementService: mov, lockService, reloj });
  const lote = new ImportacionLoteService({ repository: repo, movementService: mov, catalogoService: catalogo, recetasService: recetas, lockService, fuenteEntradas: 'RECEPCIONES', reloj });
  const imp = new ImportacionService({ repository: repo, movementService: mov, catalogoService: catalogo, recetasService: recetas, lockService, fuenteEntradas: 'RECEPCIONES', reloj });

  return { ss, repo, lock: lockService, props, cache, reloj, catalogo, mov, recetas, lote, imp };
}

function mapaStockDesdeRepo(repo) {
  const mapa = new Map();
  for (const s of (repo.getStockActual() || [])) {
    mapa.set(`${s.codigo_articulo}|${s.codigo_envase}`, Number(s.cajas_actuales || 0));
  }
  return mapa;
}

function crearEntornoVmUi(opciones = {}) {
  const nodos = new Map();
  const llamadasBridge = [];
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
      style: { setProperty() {} },
      classList: {
        add(c) { clases.add(c); },
        remove(c) { clases.delete(c); },
        toggle(c, f) { if (f === undefined) { if (clases.has(c)) clases.delete(c); else clases.add(c); } else if (f) clases.add(c); else clases.delete(c); },
        contains(c) { return clases.has(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(ev, fn) { listeners[ev] = listeners[ev] || []; listeners[ev].push(fn); },
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild() {},
      focus() {}
    };
  }

  const sandbox = {
    window: {
      innerWidth: 1280,
      localStorage: {
        getItem: k => (storage.has(String(k)) ? storage.get(String(k)) : null),
        setItem: (k, v) => storage.set(String(k), String(v)),
        removeItem: k => storage.delete(String(k)),
        clear: () => storage.clear()
      },
      matchMedia: () => ({ matches: true }),
      performance: { now: () => 0 },
      requestAnimationFrame: fn => fn(16),
      addEventListener() {},
      SLBridge: {
        call(nombreApi, ...args) {
          llamadasBridge.push({ nombreApi, args });
          if (typeof opciones.onBridgeCall === 'function') {
            return Promise.resolve(opciones.onBridgeCall(nombreApi, args));
          }
          return Promise.resolve({ ok: true });
        }
      },
      SLApp: {
        obtenerRolActual: () => opciones.rol || 'ADMIN',
        nombreLegible: x => String(x || ''),
        mostrarAviso() {}
      }
    },
    document: {
      readyState: 'complete',
      body: { classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } } },
      getElementById(id) {
        if (!nodos.has(id)) nodos.set(id, crearNodo(id));
        return nodos.get(id);
      },
      querySelector: () => null,
      querySelectorAll: () => [],
      addEventListener() {}
    },
    console,
    setTimeout,
    clearTimeout,
    Date,
    Math,
    JSON
  };
  sandbox.window.window = sandbox.window;
  sandbox.globalThis = sandbox.window;
  sandbox.window.document = sandbox.document;
  vm.createContext(sandbox);

  for (const archivo of ['comun.html', 'cierre.html']) {
    const html = fs.readFileSync(path.join(UI_DIR, archivo), 'utf8');
    const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
    let m;
    while ((m = re.exec(html)) !== null) {
      vm.runInContext(m[1], sandbox, { filename: archivo });
    }
  }
  return { sandbox, llamadasBridge, nodos };
}

(async () => {
  console.log('\n================================================================');
  console.log(' TEST SUITE T-067 — AGENTE DE CORRECCIONES (EQUIV, RECETA, NO SEGUIR, SALDAR)');
  console.log('================================================================\n');

  // -------------------------------------------------------------------------
  // Aceptación 1: Envase cruzado -> revisión detecta ENVASE_CRUZADO -> preparar_equivalencia -> confirmar
  // -------------------------------------------------------------------------
  await runTest('1. Envase cruzado (modelo ficticio): revisión detecta ENVASE_CRUZADO, preparar_equivalencia simula efecto y confirmar salda deudas', () => {
    const base = sembrarBase();
    // Entrada en 60X40X11 y venta en 40X30X11 que deja deuda
    base.mov.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '100',
      fecha_documento: '2026-12-03',
      entidad_nombre: 'PROVEEDOR FICTICIO'
    }, [{ codigo_articulo: 'TOMATE VOLLEY FICTICIO', codigo_envase: 'CAJA 60X40X11', cajas: 40 }], 'AdminUno');

    const confVenta = base.lote.confirmar(
      [csvVentas([{ fecha: '03/12/2026', numero: 501, articulo: 'TOMATE VOLLEY FICTICIO', envase: 'CAJA 40X30X11', cajas: 12 }])],
      base.lote.previsualizar([csvVentas([{ fecha: '03/12/2026', numero: 501, articulo: 'TOMATE VOLLEY FICTICIO', envase: 'CAJA 40X30X11', cajas: 12 }])]).hash_lote,
      'AdminUno'
    );
    assert.strictEqual(confVenta.success, true);

    const ufRev = crearUrlFetchSecuencia([
      {
        model: 'claude-sonnet-5-5',
        stop_reason: 'tool_use',
        usage: { input_tokens: 400, output_tokens: 80 },
        content: [{ type: 'tool_use', id: 'c1', name: 'candidatos_correccion', input: { fecha: '2026-12-07' } }]
      },
      {
        model: 'claude-sonnet-5-5',
        stop_reason: 'tool_use',
        usage: { input_tokens: 500, output_tokens: 100 },
        content: [{ type: 'tool_use', id: 'c2', name: 'entregar_revision', input: { hallazgos: [] } }]
      }
    ]);

    const rev = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiRevisarDiaAgente('2026-12-07', {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        urlFetchApp: ufRev,
        reloj: base.reloj
      })
    );
    const hallEnvCruz = (rev.hallazgos || []).find(h => h.tipo === 'ENVASE_CRUZADO');
    assert.ok(hallEnvCruz, 'La revisión del día debe detectar ENVASE_CRUZADO');
    assert.strictEqual(hallEnvCruz.articulo, 'TOMATE VOLLEY FICTICIO');
    assert.strictEqual(hallEnvCruz.envase_origen, 'CAJA 60X40X11');
    assert.strictEqual(hallEnvCruz.envase_destino, 'CAJA 40X30X11');
    assert.ok(hallEnvCruz.pruebas && hallEnvCruz.pruebas.cajas === 12, 'El hallazgo debe llevar pruebas verificables');
    assert.ok(hallEnvCruz.pruebas.albaranes.includes('AVT99/501'), 'El hallazgo debe incluir el albarán de prueba');

    // Snapshot antes de preparar_equivalencia (ninguna hoja salvo ORDENES_IA / LOG_IA debe mutar)
    const snapAntesPrep = snapshotLibro(base.ss, ['ORDENES_IA', 'LOG_IA']);

    const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });
    const resPrep = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_equivalencia', {
        articulo: 'TOMATE VOLLEY FICTICIO',
        envase_origen: 'CAJA 60X40X11',
        envase_destino: 'CAJA 40X30X11',
        desde: '2026-12-03'
      })
    );
    assert.strictEqual(resPrep.ok, true, 'preparar_equivalencia debe devolver tarjeta ok');
    assert.ok(resPrep.tarjeta && resPrep.tarjeta.efecto, 'La tarjeta debe incluir bloque efecto');
    assert.strictEqual(resPrep.tarjeta.efecto.deudas_saldadas, 1, 'Simulación debe prever 1 deuda saldada');
    assert.strictEqual(resPrep.tarjeta.efecto.deudas_abiertas_despues, 0, 'Simulación debe prever 0 deudas restantes');
    assert.strictEqual(snapshotLibro(base.ss, ['ORDENES_IA', 'LOG_IA']), snapAntesPrep, 'preparar_* no modifica stock ni recetas');

    // Confirmar la orden
    const resConf = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiConfirmarOrdenAgente(resPrep.tarjeta.id_orden, {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        reloj: base.reloj
      })
    );
    assert.strictEqual(resConf.ok, true, 'La confirmación debe tener éxito');
    assert.strictEqual(resConf.consistente, true, 'El libro debe quedar consistente');
    assert.strictEqual(base.mov.comprobarConsistencia().consistente, true);

    const pendientes = base.repo.getConfeccionesPendientes();
    assert.strictEqual(pendientes.filter(d => String(d.estado).toUpperCase() === 'DEUDA').length, 0, 'No deben quedar deudas abiertas');
    assert.strictEqual(pendientes.filter(d => String(d.estado).toUpperCase() === 'SALDADA').length, 1, 'Debe quedar 1 deuda saldada');
    assert.strictEqual(mapaStockDesdeRepo(base.repo).get('TOMATE VOLLEY FICTICIO|CAJA 60X40X11'), 28, 'Stock origen descontado 40 -> 28');
  });

  // -------------------------------------------------------------------------
  // Aceptación 2: Receta FIJO x2 con sustituye + validaciones (fecha corte, futura, ciclos)
  // -------------------------------------------------------------------------
  await runTest('2. preparar_receta con sustituye: crea FIJO x2, desactiva la vieja, concilia y valida ciclos/fechas', () => {
    const base = sembrarBase();
    base.mov.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '200',
      fecha_documento: '2026-12-03',
      entidad_nombre: 'PROVEEDOR PEPINO'
    }, [{ codigo_articulo: 'PEPINO FICTICIO GRANEL', codigo_envase: 'CAJA CAMPO', cajas: 15 }], 'AdminUno');

    // Receta FIJO previa con otro origen sin stock que deja la venta en DEUDA
    const vieja = base.recetas.guardar({
      destino_articulo: 'PEPINO FICTICIO ENVASADO',
      destino_envase: 'EPS 106',
      modo: 'FIJO',
      origenes: [{ articulo: 'PEPINO OTRO SIN STOCK', envase: 'CAJA OTRO', prioridad: 1 }],
      rendimiento: 1,
      desde: '2026-12-01'
    }, 'AdminUno');

    // Venta pendiente en destino
    const prevV = base.lote.previsualizar([csvVentas([{ fecha: '03/12/2026', numero: 502, articulo: 'PEPINO FICTICIO ENVASADO', envase: 'EPS 106', cajas: 20 }])]);
    base.lote.confirmar([csvVentas([{ fecha: '03/12/2026', numero: 502, articulo: 'PEPINO FICTICIO ENVASADO', envase: 'EPS 106', cajas: 20 }])], prevV.hash_lote, 'AdminUno');

    const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });

    // Validaciones: fecha futura, fecha < fechaCorte, artículo inexistente, ciclo
    const propsCorte = crearPropsMock(Object.assign({}, base.props.getProperties(), { FECHA_CORTE_IMPORTACION: '2026-12-02' }));
    const herrCorte = new HerramientasAgente({ repository: base.repo, propertiesService: propsCorte, lockService: base.lock, reloj: base.reloj });
    const errFutura = conContextoDePrueba_('AdminUno', 'ADMIN', () => herrCorte.ejecutar('preparar_receta', {
      destino: { articulo: 'PEPINO FICTICIO ENVASADO', envase: 'EPS 106' },
      origenes: [{ articulo: 'PEPINO FICTICIO GRANEL', envase: 'CAJA CAMPO', cantidad: 2 }],
      desde: '2026-12-10'
    }));
    assert.ok(errFutura.error && /futur/i.test(errFutura.error), 'Debe rechazar desde futura');

    const errCorte = conContextoDePrueba_('AdminUno', 'ADMIN', () => herrCorte.ejecutar('preparar_receta', {
      destino: { articulo: 'PEPINO FICTICIO ENVASADO', envase: 'EPS 106' },
      origenes: [{ articulo: 'PEPINO FICTICIO GRANEL', envase: 'CAJA CAMPO', cantidad: 2 }],
      desde: '2026-12-01'
    }));
    assert.ok(errCorte.error && /corte/i.test(errCorte.error), 'Debe rechazar desde anterior a la fecha de corte');

    const errArtInex = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.ejecutar('preparar_receta', {
      destino: { articulo: 'PEPINO QUE NO EXISTE', envase: 'EPS 106' },
      origenes: [{ articulo: 'PEPINO FICTICIO GRANEL', envase: 'CAJA CAMPO', cantidad: 2 }],
      desde: '2026-12-03'
    }));
    assert.ok(errArtInex.error, 'Debe exigir que destino exista en catálogo');

    // Válida con sustituye: true
    const prepRec = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.ejecutar('preparar_receta', {
      destino: { articulo: 'PEPINO FICTICIO ENVASADO', envase: 'EPS 106' },
      origenes: [{ articulo: 'PEPINO FICTICIO GRANEL', envase: 'CAJA CAMPO', cantidad: 2 }],
      desde: '2026-12-03',
      sustituye: true
    }));
    assert.strictEqual(prepRec.ok, true);
    assert.strictEqual(prepRec.tarjeta.efecto.deudas_saldadas, 1);

    const confRec = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiConfirmarOrdenAgente(prepRec.tarjeta.id_orden, {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        reloj: base.reloj
      })
    );
    assert.strictEqual(confRec.ok, true);
    const recetasAhora = base.recetas.listar();
    const recVieja = recetasAhora.find(r => r.id_receta === vieja.id_receta);
    const recNueva = recetasAhora.find(r => r.id_receta !== vieja.id_receta && r.activa);
    assert.strictEqual(recVieja.activa, false, 'La receta sustituida debe quedar desactivada');
    assert.strictEqual(recNueva.modo, 'FIJO');
    assert.strictEqual(recNueva.rendimiento, 2);
    assert.strictEqual(recNueva.desde, '2026-12-03');
    // Con rendimiento x2, 20 cajas de deuda consumen 10 cajas de origen (15 -> 5)
    assert.strictEqual(mapaStockDesdeRepo(base.repo).get('PEPINO FICTICIO GRANEL|CAJA CAMPO'), 5);

    // Ciclo: intentar que GRANEL dependa de ENVASADO ahora que ENVASADO depende de GRANEL
    const errCiclo = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.ejecutar('preparar_receta', {
      destino: { articulo: 'PEPINO FICTICIO GRANEL', envase: 'CAJA CAMPO' },
      origenes: [{ articulo: 'PEPINO FICTICIO ENVASADO', envase: 'EPS 106', cantidad: 1 }],
      desde: '2026-12-03'
    }));
    assert.ok(errCiclo.error && /ciclo/i.test(errCiclo.error), 'Debe rechazar recetas con ciclos');
  });

  // -------------------------------------------------------------------------
  // Aceptación 3: Ambigüedad -> { necesita, opciones } y 0 filas en ORDENES_IA
  // -------------------------------------------------------------------------
  await runTest('3. Ambigüedad: dos envases candidatos para Rosa o fecha sin decir -> { necesita, opciones }, sin guardar orden', () => {
    const base = sembrarBase();
    base.mov.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '300',
      fecha_documento: '2026-12-04',
      entidad_nombre: 'PROVEEDOR ROSA'
    }, [
      { codigo_articulo: 'TOMATE ROSA FICTICIO', codigo_envase: 'MADERA 40X30X8', cajas: 10 },
      { codigo_articulo: 'TOMATE ROSA FICTICIO', codigo_envase: 'MADERA 40X30X11', cajas: 5 }
    ], 'AdminUno');

    const snapAntes = snapshotLibro(base.ss);
    const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });

    // Caso A: sin indicar los dos envases cuando hay varios candidatos
    const rAmbEnv = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_equivalencia', {
        articulo: 'TOMATE ROSA FICTICIO',
        desde: '2026-12-04'
      })
    );
    assert.ok(rAmbEnv.necesita, 'Debe devolver necesita cuando faltan envases');
    assert.ok(Array.isArray(rAmbEnv.opciones) && rAmbEnv.opciones.length >= 2, 'Debe listar los envases candidatos');
    assert.strictEqual(rAmbEnv.ok, undefined);

    // Caso B: texto parcial ambiguo que coincide con los dos envases
    const rAmbParcial = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_equivalencia', {
        articulo: 'TOMATE ROSA FICTICIO',
        envase_origen: 'MADERA 40X30',
        envase_destino: 'MADERA 40X30X11',
        desde: '2026-12-04'
      })
    );
    assert.ok(rAmbParcial.necesita, 'Debe devolver necesita ante envase ambiguo');
    assert.strictEqual(rAmbParcial.opciones.length, 2);

    // Caso C: fecha sin decir
    const rSinFecha = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_equivalencia', {
        articulo: 'TOMATE ROSA FICTICIO',
        envase_origen: 'MADERA 40X30X8',
        envase_destino: 'MADERA 40X30X11'
      })
    );
    assert.ok(rSinFecha.necesita, 'Debe preguntar cuando no se indica desde');

    assert.strictEqual(snapshotLibro(base.ss), snapAntes, 'Ante ambigüedad NO se guarda ninguna orden ni se toca ninguna hoja');
  });

  // -------------------------------------------------------------------------
  // Aceptación 4: Huella -> entra una venta que cambia las deudas entre preparar y confirmar
  // -------------------------------------------------------------------------
  await runTest('4. Huella: venta intermedia cambia deudas -> confirmación rechazada (ERROR) sin cambios', () => {
    const base = sembrarBase();
    base.mov.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '400',
      fecha_documento: '2026-12-03',
      entidad_nombre: 'PROVEEDOR'
    }, [{ codigo_articulo: 'TOMATE HUELLA', codigo_envase: 'ENV A', cajas: 30 }], 'AdminUno');

    const v1 = [csvVentas([{ fecha: '03/12/2026', numero: 401, articulo: 'TOMATE HUELLA', envase: 'ENV B', cajas: 5 }])];
    base.lote.confirmar(v1, base.lote.previsualizar(v1).hash_lote, 'AdminUno');

    const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });
    const prep = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_equivalencia', {
        articulo: 'TOMATE HUELLA',
        envase_origen: 'ENV A',
        envase_destino: 'ENV B',
        desde: '2026-12-03'
      })
    );
    assert.strictEqual(prep.ok, true);

    // Entra una nueva venta entre preparar y confirmar creando una nueva deuda
    const v2 = [csvVentas([{ fecha: '04/12/2026', numero: 402, articulo: 'TOMATE HUELLA', envase: 'ENV B', cajas: 7 }])];
    base.lote.confirmar(v2, base.lote.previsualizar(v2).hash_lote, 'AdminUno');

    const snapAntesConf = snapshotLibro(base.ss, ['ORDENES_IA']);
    const resConf = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiConfirmarOrdenAgente(prep.tarjeta.id_orden, {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        reloj: base.reloj
      })
    );
    assert.strictEqual(resConf.ok, false);
    assert.strictEqual(resConf.estado, 'ERROR');
    assert.strictEqual(resConf.datos_cambiados, true);
    assert.strictEqual(snapshotLibro(base.ss, ['ORDENES_IA']), snapAntesConf, 'No debe escribir stock ni recetas tras fallo de huella');
  });

  // -------------------------------------------------------------------------
  // Aceptación 5: Roles (ENCARGADO bloqueado en config pero sí saldar_deudas; CONSULTA solo lectura)
  // -------------------------------------------------------------------------
  await runTest('5. Roles: ENCARGADO bloqueado en recetas/equivalencias/no_seguir pero sí saldar_deudas; CONSULTA solo lectura', () => {
    const base = sembrarBase();
    base.mov.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '500',
      fecha_documento: '2026-12-03',
      entidad_nombre: 'PROVEEDOR'
    }, [{ codigo_articulo: 'TOMATE ROL', codigo_envase: 'ENV A', cajas: 20 }], 'AdminUno');
    base.recetas.guardar({
      destino_articulo: 'TOMATE ROL',
      destino_envase: 'ENV B',
      modo: 'EQUIVALENTE',
      origenes: [{ articulo: 'TOMATE ROL', envase: 'ENV A', prioridad: 1 }],
      desde: '2026-12-03'
    }, 'AdminUno');
    base.repo.appendConfeccionesPendientes([{
      id: 'D-ROL-1',
      fecha: '2026-12-04',
      destino_articulo: 'TOMATE ROL',
      destino_envase: 'ENV B',
      cajas: 6,
      estado: 'DEUDA',
      documento_ref: 'AVT99/510'
    }]);

    const toolsConsulta = obtenerEsquemasPorRol_('CONSULTA', 'preguntar').map(t => t.name);
    const toolsEncargado = obtenerEsquemasPorRol_('ENCARGADO', 'preguntar').map(t => t.name);
    const toolsAdmin = obtenerEsquemasPorRol_('ADMIN', 'preguntar').map(t => t.name);

    assert.strictEqual(toolsConsulta.some(n => n.startsWith('preparar_')), false, 'CONSULTA no ve preparar_*');
    assert.strictEqual(toolsEncargado.includes('preparar_equivalencia'), false, 'ENCARGADO no ve preparar_equivalencia');
    assert.strictEqual(toolsEncargado.includes('preparar_receta'), false, 'ENCARGADO no ve preparar_receta');
    assert.strictEqual(toolsEncargado.includes('preparar_no_seguir'), false, 'ENCARGADO no ve preparar_no_seguir');
    assert.strictEqual(toolsEncargado.includes('preparar_saldar_deudas'), true, 'ENCARGADO sí ve preparar_saldar_deudas');
    assert.strictEqual(toolsAdmin.includes('preparar_equivalencia'), true, 'ADMIN sí ve preparar_equivalencia');

    const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });
    for (const fnErr of [
      ['preparar_equivalencia', { articulo: 'TOMATE ROL', envase_origen: 'ENV A', envase_destino: 'ENV C', desde: '2026-12-03' }],
      ['preparar_receta', { destino: { articulo: 'TOMATE ROL', envase: 'ENV C' }, origenes: [{ articulo: 'TOMATE ROL', envase: 'ENV A', cantidad: 1 }], desde: '2026-12-03' }],
      ['preparar_no_seguir', { articulo: 'TOMATE ROL' }]
    ]) {
      const rEnc = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () => herr.ejecutar(fnErr[0], fnErr[1]));
      assert.ok(rEnc && rEnc.error, `ENCARGADO no puede ejecutar ${fnErr[0]}`);
    }

    // Registrar ENV DEST en el maestro para probar orden RECETA de ADMIN bloqueada para ENCARGADO
    base.repo.saveMaestroEnvases([{ id: 'ENV-A', nombre: 'ENV A', activo: true }, { id: 'ENV-B', nombre: 'ENV B', activo: true }, { id: 'ENV-DEST', nombre: 'ENV DEST', activo: true }]);
    // Si existiera una orden EQUIVALENCIA creada por ADMIN, ENCARGADO tampoco puede confirmarla
    const rAdminEq = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_receta', {
        destino: { articulo: 'TOMATE ROL', envase: 'ENV DEST' },
        origenes: [{ articulo: 'TOMATE ROL', envase: 'ENV A', cantidad: 1 }],
        desde: '2026-12-03'
      })
    );
    assert.strictEqual(rAdminEq.ok, true);
    const ordRows = base.repo.readTable('ORDENES_IA');
    const ordTest = ordRows[ordRows.length - 1];
    assert.ok(ordTest);
    // Comprobar rechazo por rol incluso con mismo usuario degradado a ENCARGADO
    assert.throws(() => {
      new OrdenesAgente({ repository: base.repo, lockService: base.lock, propertiesService: base.props, reloj: base.reloj })
        .confirmarOrden(ordTest.id_orden, { usuario: 'AdminUno', rol: 'ENCARGADO' });
    }, /administrador|permiso/i);

    // ENCARGADO sí prepara y confirma saldar_deudas
    const rSaldarEnc = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () => herr.ejecutar('preparar_saldar_deudas', {}));
    assert.strictEqual(rSaldarEnc.ok, true);
    const rConfEnc = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () =>
      codigo.apiConfirmarOrdenAgente(rSaldarEnc.tarjeta.id_orden, {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        reloj: base.reloj
      })
    );
    assert.strictEqual(rConfEnc.ok, true);
    assert.strictEqual(rConfEnc.consistente, true);
  });

  // -------------------------------------------------------------------------
  // Aceptación 6: SIN_ENTRADAS + preparar_no_seguir -> próxima importación cuenta como no seguido
  // -------------------------------------------------------------------------
  await runTest('6. Sin entradas 30d -> SIN_ENTRADAS en revisión -> confirmar preparar_no_seguir -> siguiente importación ignora', () => {
    const base = sembrarBase('2026-12-07T20:00:00.000Z');
    // Regla seguimiento = SI para TOMATE ODO, con venta en últimos 30 días y 0 entradas/stock
    base.repo.saveReglasClasificacion(base.repo.getReglasClasificacion().concat([
      { id: 'R-ODO', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 5, articulo_contiene: 'ODO', activo: true }
    ]));
    base.repo.appendConfeccionesPendientes([{
      id: 'D-ODO-1',
      fecha: '2026-12-05',
      destino_articulo: 'TOMATE ODO FICTICIO',
      destino_envase: 'CAJA ODO',
      cajas: 9,
      estado: 'DEUDA',
      documento_ref: 'AVT99/601'
    }]);

    const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });
    const det = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.candidatosCorreccion('2026-12-07'));
    const hallSinEnt = det.candidatos.find(c => c.tipo === 'SIN_ENTRADAS' && c.articulo === 'TOMATE ODO FICTICIO');
    assert.ok(hallSinEnt, 'Debe detectar SIN_ENTRADAS para TOMATE ODO FICTICIO');
    assert.strictEqual(hallSinEnt.pruebas.cajas, 9);

    const prepNs = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      herr.ejecutar('preparar_no_seguir', { articulo: 'TOMATE ODO FICTICIO', envase: 'CAJA ODO' })
    );
    assert.strictEqual(prepNs.ok, true);

    const confNs = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiConfirmarOrdenAgente(prepNs.tarjeta.id_orden, {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        reloj: base.reloj
      })
    );
    assert.strictEqual(confNs.ok, true);

    // Siguiente importación de ese artículo lo cuenta como no seguido (sin movimientos ni pendientes)
    const movsAntes = base.repo.getMovimientos().length;
    const pendAntes = base.repo.getPendientes().length;
    const csvSig = csvVentas([{ fecha: '07/12/2026', numero: 602, articulo: 'TOMATE ODO FICTICIO', envase: 'CAJA ODO', cajas: 4 }]);
    const prevSig = base.lote.previsualizar([csvSig]);
    const confSig = base.lote.confirmar([csvSig], prevSig.hash_lote, 'AdminUno');
    assert.strictEqual(confSig.success, true);
    assert.strictEqual(base.repo.getMovimientos().length, movsAntes, 'No seguido no crea movimientos');
    assert.strictEqual(base.repo.getPendientes().length, pendAntes, 'No seguido no crea líneas en PENDIENTES');
  });

  // -------------------------------------------------------------------------
  // Aceptación 7 + UI C: Descartado no vuelve a salir y UI muestra Efecto / Prepáralo / No, está bien
  // -------------------------------------------------------------------------
  await runTest('7. Descartado en REVISIONES_IA no vuelve a salir + UI Efecto / Prepáralo / No, está bien', () => {
    const base = sembrarBase();
    base.mov.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'REC',
      numero: '700',
      fecha_documento: '2026-12-03',
      entidad_nombre: 'PROVEEDOR'
    }, [{ codigo_articulo: 'TOMATE DESC FICTICIO', codigo_envase: 'ENV 1', cajas: 20 }], 'AdminUno');
    base.repo.appendConfeccionesPendientes([{
      id: 'D-DESC-1',
      fecha: '2026-12-05',
      destino_articulo: 'TOMATE DESC FICTICIO',
      destino_envase: 'ENV 2',
      cajas: 4,
      estado: 'DEUDA',
      documento_ref: 'AVT99/701'
    }]);

    const ufRev = () => crearUrlFetchSecuencia([
      {
        model: 'claude-sonnet-5-5',
        stop_reason: 'tool_use',
        usage: { input_tokens: 300, output_tokens: 50 },
        content: [{ type: 'tool_use', id: 'd1', name: 'candidatos_correccion', input: { fecha: '2026-12-07' } }]
      },
      {
        model: 'claude-sonnet-5-5',
        stop_reason: 'tool_use',
        usage: { input_tokens: 300, output_tokens: 50 },
        content: [{ type: 'tool_use', id: 'd2', name: 'entregar_revision', input: { hallazgos: [] } }]
      }
    ]);

    const rev1 = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiRevisarDiaAgente('2026-12-07', {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        urlFetchApp: ufRev(),
        reloj: base.reloj
      })
    );
    const hall1 = rev1.hallazgos.find(h => h.tipo === 'ENVASE_CRUZADO' && h.articulo === 'TOMATE DESC FICTICIO');
    assert.ok(hall1, 'Antes de descartar debe aparecer');

    // UI VM real: render tarjeta con fila Efecto y cierre con botón Prepáralo + No, está bien
    const ui = crearEntornoVmUi({ rol: 'ADMIN' });
    const htmlCard = ui.sandbox.window.SLAgente.renderOrdenesHtml([{
      id_orden: 'ORD-UI-1',
      resumen: 'Equivalencia · Tomate Desc: Env 1 = Env 2 · desde 05/12',
      efecto: { texto: 'Salda 1 deuda · quedan 0', deudas_saldadas: 1, deudas_abiertas_despues: 0 },
      antes: [{ articulo: 'TOMATE DESC', envase: 'ENV 1', cajas: 20 }],
      despues: [{ articulo: 'TOMATE DESC', envase: 'ENV 1', cajas: 16 }],
      estado: 'PREPARADA'
    }], { rol: 'ADMIN', ahoraMs: base.reloj().getTime() });
    assert.ok(htmlCard.includes('Efecto:'), 'La tarjeta debe mostrar fila Efecto:');
    assert.ok(htmlCard.includes('Salda 1 deuda · quedan 0'));

    const htmlRev = ui.sandbox.window.SLCierre.renderRevisionDiaHtml(rev1, { rol: 'ADMIN' });
    assert.ok(htmlRev.includes('>Prepáralo<'), 'Los hallazgos de B deben llevar botón «Prepáralo»');
    assert.ok(htmlRev.includes('>No, está bien<'), 'Los hallazgos de B deben llevar botón «No, está bien»');

    // Descartar hallazgo via API
    const rDesc = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiDescartarHallazgoRevision({
        tipo: hall1.tipo,
        articulo: hall1.articulo,
        envase: hall1.envase,
        clave_descarte: hall1.clave_descarte,
        fecha: '2026-12-07'
      }, { repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj })
    );
    assert.strictEqual(rDesc.ok, true);

    // apiObtenerRevisionAgente ya no lo devuelve y siguiente apiRevisarDiaAgente tampoco
    const revGuardada = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiObtenerRevisionAgente('2026-12-07', { repository: base.repo, propertiesService: base.props, reloj: base.reloj })
    );
    assert.strictEqual(revGuardada.hallazgos.some(h => h.articulo === 'TOMATE DESC FICTICIO'), false, 'apiObtenerRevisionAgente filtra descartado');

    const rev2 = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
      codigo.apiRevisarDiaAgente('2026-12-07', {
        repository: base.repo,
        propertiesService: base.props,
        cacheService: base.cache,
        lockService: base.lock,
        urlFetchApp: ufRev(),
        reloj: base.reloj
      })
    );
    assert.strictEqual(rev2.hallazgos.some(h => h.tipo === 'ENVASE_CRUZADO' && h.articulo === 'TOMATE DESC FICTICIO'), false, 'Hallazgo descartado NO debe volver a salir');
  });

  // -------------------------------------------------------------------------
  // Aceptación 8: 25 semillas aleatorias: efecto simulado == realidad al confirmar
  // -------------------------------------------------------------------------
  await runTest('8. Simulación = realidad en 25 semillas aleatorias (equivalencias, recetas y saldar deudas)', () => {
    for (let sem = 1; sem <= 25; sem++) {
      const rng = crearPrng(1000 + sem);
      const base = sembrarBase('2026-12-07T20:00:00.000Z');
      const modoCaso = sem % 3; // 0: EQUIVALENCIA, 1: RECETA FIJO xR, 2: SALDAR_DEUDAS

      const stockOrig = randInt(rng, 8, 35);
      const stockDest = randInt(rng, 0, 5);
      const rend = modoCaso === 1 ? randInt(rng, 1, 3) : 1;

      base.mov.registrarEntrada({
        tipo_documento: 'COMPRA',
        serie: 'REC',
        numero: String(800 + sem),
        fecha_documento: '2026-12-02',
        entidad_nombre: 'PROVEEDOR SEMILLA'
      }, [
        { codigo_articulo: 'TOMATE SEMILLA GRANEL', codigo_envase: 'CAJA ORIGEN', cajas: stockOrig },
        ...(stockDest > 0 ? [{ codigo_articulo: 'TOMATE SEMILLA DEST', codigo_envase: 'CAJA DEST', cajas: stockDest }] : [])
      ], 'AdminUno');

      const nDeudas = randInt(rng, 1, 4);
      const filasDeuda = [];
      for (let d = 1; d <= nDeudas; d++) {
        filasDeuda.push({
          id: `D-S${sem}-${d}`,
          fecha: d % 2 === 0 ? '2026-12-04' : '2026-12-05',
          destino_articulo: modoCaso === 0 ? 'TOMATE SEMILLA GRANEL' : 'TOMATE SEMILLA DEST',
          destino_envase: 'CAJA DEST',
          cajas: randInt(rng, 2, 12),
          estado: 'DEUDA',
          documento_ref: `AVT99/${sem}0${d}`
        });
      }
      base.repo.appendConfeccionesPendientes(filasDeuda);

      if (modoCaso === 2) {
        base.recetas.guardar({
          destino_articulo: 'TOMATE SEMILLA DEST',
          destino_envase: 'CAJA DEST',
          modo: 'FIJO',
          origenes: [{ articulo: 'TOMATE SEMILLA GRANEL', envase: 'CAJA ORIGEN', prioridad: 1 }],
          rendimiento: rend,
          desde: '2026-12-02'
        }, 'AdminUno');
      }

      const herr = new HerramientasAgente({ repository: base.repo, propertiesService: base.props, lockService: base.lock, reloj: base.reloj });
      let resPrep;
      if (modoCaso === 0) {
        resPrep = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.ejecutar('preparar_equivalencia', {
          articulo: 'TOMATE SEMILLA GRANEL',
          envase_origen: 'CAJA ORIGEN',
          envase_destino: 'CAJA DEST',
          desde: '2026-12-04'
        }));
      } else if (modoCaso === 1) {
        resPrep = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.ejecutar('preparar_receta', {
          destino: { articulo: 'TOMATE SEMILLA DEST', envase: 'CAJA DEST' },
          origenes: [{ articulo: 'TOMATE SEMILLA GRANEL', envase: 'CAJA ORIGEN', cantidad: rend }],
          desde: '2026-12-04'
        }));
      } else {
        resPrep = conContextoDePrueba_('AdminUno', 'ADMIN', () => herr.ejecutar('preparar_saldar_deudas', {
          desde: '2026-12-04'
        }));
      }
      assert.strictEqual(resPrep.ok, true, `Semilla ${sem}: preparar debe devolver tarjeta ok`);
      const efecto = resPrep.tarjeta.efecto;

      const abiertasAntes = base.repo.getConfeccionesPendientes().filter(x => String(x.estado).toUpperCase() === 'DEUDA').length;
      const resConf = conContextoDePrueba_('AdminUno', 'ADMIN', () =>
        codigo.apiConfirmarOrdenAgente(resPrep.tarjeta.id_orden, {
          repository: base.repo,
          propertiesService: base.props,
          cacheService: base.cache,
          lockService: base.lock,
          reloj: base.reloj
        })
      );
      assert.strictEqual(resConf.ok, true, `Semilla ${sem}: confirmar debe triunfar`);

      const abiertasDespues = base.repo.getConfeccionesPendientes().filter(x => String(x.estado).toUpperCase() === 'DEUDA').length;
      const saldadasReales = abiertasAntes - abiertasDespues;
      assert.strictEqual(efecto.deudas_saldadas, saldadasReales, `Semilla ${sem}: deudas saldadas simuladas == reales`);
      assert.strictEqual(efecto.deudas_abiertas_despues, abiertasDespues, `Semilla ${sem}: deudas restantes simuladas == reales`);

      const stockReal = mapaStockDesdeRepo(base.repo);
      for (const artItem of efecto.articulos) {
        const key = `${artItem.codigo_articulo}|${artItem.codigo_envase}`;
        assert.strictEqual(
          Number(stockReal.get(key) || 0),
          artItem.cajas_despues,
          `Semilla ${sem}: stock final de ${key} simulado == real`
        );
      }
    }
  });

  // -------------------------------------------------------------------------
  // Aceptación 9: Seguridad sin sesión y roles insuficientes en API nuevas/cambiadas
  // -------------------------------------------------------------------------
  await runTest('9. Seguridad: todas las API nuevas o cambiadas sin sesión lanzan «Acceso no autorizado» y CONSULTA -> «Permiso denegado»', () => {
    const base = sembrarBase();
    const apis = [
      () => codigo.apiDescartarHallazgoRevision({ tipo: 'ENVASE_CRUZADO', articulo: 'X' }, { repository: base.repo }),
      () => codigo.apiConfirmarOrdenAgente('ORD-NO', { repository: base.repo }),
      () => codigo.apiRechazarOrdenAgente('ORD-NO', { repository: base.repo }),
      () => codigo.apiRevisarDiaAgente('2026-12-07', { repository: base.repo }),
      () => codigo.apiObtenerRevisionAgente('2026-12-07', { repository: base.repo }),
      () => codigo.apiPreguntarAgente('hola', [], { repository: base.repo })
    ];
    for (const callFn of apis) {
      assert.throws(callFn, /Acceso no autorizado/);
    }
    assert.throws(() => conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
      codigo.apiDescartarHallazgoRevision({ tipo: 'ENVASE_CRUZADO', articulo: 'X' }, { repository: base.repo, lockService: base.lock })
    ), /Permiso denegado/);
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-067: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');
  process.exit(failed > 0 ? 1 : 0);
})();
