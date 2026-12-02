/**
 * STOCK-LIGHT — Test Suite T-056c: Pulido del asistente y tamaños en pantalla ancha
 *
 * Pruebas de aceptación completas con datos inventados y UrlFetchApp simulado:
 * 1. Markdown seguro en el panel: **negrita**, *cursiva*, listas con `- `, escape HTML previo
 *    (nada de <img> ni <script>) y enlaces Markdown [x](http://...) no convertidos a <a>.
 * 2. Búsqueda por palabras enteras en HerramientasAgente.buscar: «variedad-x gg» y «gg variedad-x»
 *    encuentran solo GG con sus cajas; «variedad-x g» solo G; consulta vacía -> { error }.
 * 3. Fuentes legibles desde AgenteService: partida (dd/mm + proveedor / ajuste), doc (entidad + dd/mm),
 *    partida inexistente -> «no encontrada», cero identificadores CAPA- en etiquetas, y pintado en VM
 *    (también en Revisión del día).
 * 4. Pantalla ancha (>= 1600 px) en estilos.html: .sl2-nav-link = 15px, sin tamaños < 13px dentro
 *    del media query; fuera de >= 1600 px sin cambios.
 * 5. Controles oscuros V3 en Ajustes: clase común .sl3-control en Asistente y en toda sección de Ajustes
 *    sin select ni input huérfanos.
 * 6. Solo lectura: preguntar con fuentes legibles y buscar por palabras deja todas las hojas salvo LOG_IA
 *    idénticas byte a byte.
 * 7. Pruebas de pantalla en VM con objetos reales devueltos por servicios + Inicio y Cierre con cierre: null.
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno } = require('./helpers/mockSheets');
const { MovementService } = require('../src/MovementService');
const { InicioService } = require('../src/InicioService');
const { RecetasService } = require('../src/Recetas');
const { conContextoDePrueba_ } = require('../src/Seguridad');
const { HerramientasAgente } = require('../src/agente/HerramientasAgente');
const codigo = require('../src/Código');

const UI_DIR = path.resolve(__dirname, '..', 'src', 'ui');

let passed = 0;
let failed = 0;
const promesas = [];

function runTest(name, fn) {
  const p = Promise.resolve().then(() => fn()).then(() => {
    console.log(`  ✅ ${name}`);
    passed++;
  }).catch(err => {
    console.error(`  ❌ ${name}: ${err.message}`);
    failed++;
  });
  promesas.push(p);
  return p;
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

function sembrarEscenario() {
  const env = crearEntorno();
  const repo = env.repo;
  const mov = new MovementService({ repository: repo, lockService: env.lock });

  repo.saveAtributos([
    { nombre: 'FAMILIA', descripcion: 'Variedad', activo: true },
    { nombre: 'SEGUIMIENTO', descripcion: 'Seguimiento', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R1', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 10, articulo_contiene: 'VARIEDAD-X', activo: true },
    { id: 'R2', atributo: 'FAMILIA', valor: 'VARIEDAD-X', prioridad: 10, articulo_contiene: 'VARIEDAD-X', activo: true }
  ]);

  // Dos calibres distintos del mismo artículo inventado: GG (60 cj en dos entradas) y G (25 cj)
  mov.registrarEntrada(
    {
      tipo_documento: 'ENTRADA',
      serie: 'REC',
      numero: '201',
      fecha_documento: '2026-11-30',
      entidad_nombre: 'HUERTA FICTICIA NORTE',
      total_cajas: 40
    },
    [{ codigo_articulo: 'TOMATE VARIEDAD-X I GG', codigo_envase: 'CAJA GENERICA', cajas: 40 }],
    'ENCARGADO_TEST'
  );
  mov.registrarEntrada(
    {
      tipo_documento: 'ENTRADA',
      serie: 'REC',
      numero: '202',
      fecha_documento: '2026-12-01',
      entidad_nombre: 'COOPERATIVA SUR FICTICIA',
      total_cajas: 20
    },
    [{ codigo_articulo: 'TOMATE VARIEDAD-X I GG', codigo_envase: 'CAJA MADERA', cajas: 20 }],
    'ENCARGADO_TEST'
  );
  mov.registrarEntrada(
    {
      tipo_documento: 'ENTRADA',
      serie: 'REC',
      numero: '203',
      fecha_documento: '2026-12-01',
      entidad_nombre: 'FINCA ESTE FICTICIA',
      total_cajas: 25
    },
    [{ codigo_articulo: 'TOMATE VARIEDAD-X I G', codigo_envase: 'CAJA GENERICA', cajas: 25 }],
    'ENCARGADO_TEST'
  );

  // Ajuste positivo sin proveedor para probar la etiqueta «Partida dd/mm · ajuste»
  mov.registrarAjuste({
    codigo_articulo: 'TOMATE VARIEDAD-X I G',
    codigo_envase: 'CAJA GENERICA',
    cajas: 5,
    signo: 1,
    motivo: 'RECUENTO',
    observaciones: 'Recuento inventado',
    fecha: '2026-12-01'
  }, 'ENCARGADO_TEST');

  // Albarán de salida inventado
  mov.registrarSalida(
    {
      tipo_documento: 'SALIDA',
      serie: 'AVT27',
      numero: '500',
      fecha_documento: '2026-12-02',
      dia_carga: '2026-12-02',
      entidad_nombre: 'MERCADO CENTRAL FICTICIO',
      total_cajas: 10
    },
    [{ codigo_articulo: 'TOMATE VARIEDAD-X I GG', codigo_envase: 'CAJA GENERICA', cajas: 10 }],
    'ENCARGADO_TEST'
  );

  // Receta activa inventada
  const recetasSvc = new RecetasService({ repository: repo });
  const recGuardada = recetasSvc.guardar({
    destino_articulo: 'TOMATE VARIEDAD-X 500G',
    destino_envase: 'ENVASE 9X500',
    modo: 'FIJO',
    origenes: [{ articulo: 'TOMATE VARIEDAD-X I GG', envase: 'CAJA GENERICA', prioridad: 1 }],
    rendimiento: 1,
    desde: '2026-11-01'
  }, 'ADMIN_TEST');

  const capas = repo.getCapasFifo();
  const capaProveedor = capas.find(c => String(c.proveedor || '').includes('HUERTA FICTICIA NORTE'));
  const capaAjuste = capas.find(c => !String(c.proveedor || '').trim());

  const props = crearPropsMock({
    AGENTE_ACTIVO: 'SI',
    ANTHROPIC_API_KEY: 'sk-ant-prueba-t056c',
    AGENTE_MODELO: 'claude-haiku-5-5',
    AGENTE_MODELO_REVISION: 'claude-sonnet-5-5',
    AGENTE_TOPE_USD_MES: '20'
  });
  const cache = crearCacheMock();
  const reloj = new Date('2026-12-02T16:15:00Z');

  return {
    env,
    repo,
    mov,
    props,
    cache,
    reloj,
    capaProveedor,
    capaAjuste,
    idReceta: recGuardada.id_receta
  };
}

function extraerScriptsHtml(nombreArchivo) {
  const html = fs.readFileSync(path.join(UI_DIR, nombreArchivo), 'utf8');
  const scripts = [];
  const re = /<script[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  while ((m = re.exec(html)) !== null) scripts.push(m[1]);
  return scripts;
}

function crearEntornoVm(bridgeHandler) {
  const nodos = new Map();
  const storage = new Map();
  function crearNodo(id) {
    const clases = new Set();
    const attrs = new Map();
    return {
      id,
      innerHTML: '',
      textContent: '',
      value: '',
      checked: false,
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
      addEventListener() {},
      querySelector: () => null,
      querySelectorAll: () => [],
      appendChild() {},
      insertBefore() {},
      focus() {},
      parentNode: null
    };
  }

  const sandbox = {
    window: {
      innerWidth: 1680,
      localStorage: {
        getItem: k => (storage.has(String(k)) ? storage.get(String(k)) : null),
        setItem: (k, v) => { storage.set(String(k), String(v)); },
        removeItem: k => { storage.delete(String(k)); },
        clear: () => { storage.clear(); }
      },
      matchMedia: () => ({ matches: true }),
      performance: { now: () => 0 },
      requestAnimationFrame: fn => fn(16),
      addEventListener() {},
      SLBridge: {
        call: (api, ...args) => Promise.resolve(bridgeHandler ? bridgeHandler(api, args) : null)
      }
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
    console: { log() {}, warn() {}, error() {} },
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
    Promise,
    JSON,
    Intl,
    Error,
    RegExp,
    parseInt,
    parseFloat,
    isNaN,
    isFinite
  };
  sandbox.window.document = sandbox.document;
  sandbox.globalThis = sandbox;
  sandbox.self = sandbox.window;
  const ctx = vm.createContext(sandbox);

  for (const archivo of ['comun.html', 'cierre.html', 'app.html']) {
    for (const src of extraerScriptsHtml(archivo)) {
      vm.runInContext(src, ctx, { filename: archivo });
    }
  }

  return { sandbox, nodos };
}

console.log('\n🧪 Suite T-056c — Pulido del asistente y tamaños en pantalla ancha');

// ---------------------------------------------------------------------------
// 1. Markdown seguro en respuestas del asistente (con respuesta devuelta por apiPreguntarAgente)
// ---------------------------------------------------------------------------
runTest('1. Markdown seguro: negrita sin asteriscos, lista con -, XSS escapado y enlaces Markdown no convertidos', () => {
  const { env, repo, props, cache, reloj, capaProveedor } = sembrarEscenario();
  const respuestaModelo = [
    'Quedan **117 cj** de *Variedad-X* en cámara:',
    '- Partida 30/11: **30 cj**',
    '- Prueba XSS: <img src=x onerror=alert(1)> y <script>alert(2)</script>',
    '- Enlace prohibido: [pulsar aquí](http://sitio-falso.test)',
    '',
    `FUENTES: partida:${capaProveedor.id_capa}`
  ].join('\n');

  const uf = crearUrlFetchSecuencia([{
    model: 'claude-haiku-5-5',
    stop_reason: 'end_turn',
    usage: { input_tokens: 120, output_tokens: 80 },
    content: [{ type: 'text', text: respuestaModelo }]
  }]);

  const resReal = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () =>
    codigo.apiPreguntarAgente('¿Cuántas cajas hay de Variedad-X?', [], {
      repository: repo,
      propertiesService: props,
      cacheService: cache,
      lockService: env.lock,
      urlFetchApp: uf,
      reloj
    })
  );

  const vmEnv = crearEntornoVm();
  const html = vmEnv.sandbox.window.SLAgente.renderPanelHtml({
    estado: 'ok',
    pregunta: '¿Cuántas cajas hay de Variedad-X?',
    respuesta: resReal.texto,
    fuentes: resReal.fuentes
  });

  // Negrita sin asteriscos y cursiva
  assert.ok(html.includes('<strong>117 cj</strong>'), 'Debe pintar **117 cj** como <strong>117 cj</strong>');
  assert.strictEqual(html.includes('**117 cj**'), false, 'No deben quedar asteriscos literales en **117 cj**');
  assert.ok(html.includes('<em>Variedad-X</em>'), 'Debe pintar *cursiva* como <em>');

  // Lista con -
  assert.ok(html.includes('<ul class="sl-ia-lista">'), 'Debe pintar listas con - como <ul>');
  assert.ok(html.includes('<li>Partida 30/11: <strong>30 cj</strong></li>'), 'Debe renderizar elementos <li> con negritas internas');

  // XSS: escapado como texto, CERO nodos <img> ni <script>
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), 'La etiqueta img debe salir escapada como texto');
  assert.ok(html.includes('&lt;script&gt;alert(2)&lt;/script&gt;'), 'La etiqueta script debe salir escapada como texto');
  assert.strictEqual(/<img\b/i.test(html), false, 'Nunca debe existir una etiqueta <img> real en el HTML');
  assert.strictEqual(/<script\b/i.test(html), false, 'Nunca debe existir una etiqueta <script> real en el HTML');

  // Enlace Markdown del modelo NO convertido a <a> (los únicos <a> son las fuentes)
  assert.ok(html.includes('[pulsar aquí](http://sitio-falso.test)'), 'El enlace Markdown debe quedar como texto plano');
  const bloqueRespuesta = html.match(/<div class="sl-ia-respuesta"[^>]*>([\s\S]*?)<\/div>/);
  assert.ok(bloqueRespuesta, 'Debe existir el bloque de respuesta');
  assert.strictEqual(/<a\b/i.test(bloqueRespuesta[1]), false, 'No debe haber ningún enlace <a> dentro del texto de la respuesta');
});

// ---------------------------------------------------------------------------
// 2. Búsqueda por palabras enteras en HerramientasAgente.buscar
// ---------------------------------------------------------------------------
runTest('2. Buscar por palabras enteras: «variedad-x gg» y «gg variedad-x» solo GG con cajas; «variedad-x g» solo G; vacía -> { error }', () => {
  const { env, repo, reloj } = sembrarEscenario();
  const herr = new HerramientasAgente({ repository: repo, lockService: env.lock, reloj });

  // Consulta vacía -> { error }
  const rVacia = conContextoDePrueba_('ComercialUno', 'CONSULTA', () => herr.buscar('   '));
  assert.ok(rVacia && rVacia.error, 'Una consulta vacía debe seguir devolviendo { error }');

  // «variedad-x gg» -> solo GG (30 + 20 = 50 cj tras salida de 10 cj)
  const rGG1 = conContextoDePrueba_('ComercialUno', 'CONSULTA', () => herr.buscar('variedad-x gg'));
  assert.ok(rGG1.articulos.length === 1, `Debe devolver exactamente 1 artículo GG, devolvió: ${JSON.stringify(rGG1.articulos)}`);
  assert.strictEqual(rGG1.articulos[0].articulo, 'TOMATE VARIEDAD-X I GG');
  assert.strictEqual(rGG1.articulos[0].cajas, 50, 'Debe sumar las 50 cajas reales (30 + 20) del GG');
  assert.strictEqual(rGG1.partidas.every(p => p.articulo === 'TOMATE VARIEDAD-X I GG'), true, 'No debe mezclar partidas de G');

  // Orden inverso «gg variedad-x» -> mismo resultado
  const rGG2 = conContextoDePrueba_('ComercialUno', 'CONSULTA', () => herr.buscar('gg variedad-x'));
  assert.strictEqual(rGG2.articulos.length, 1);
  assert.strictEqual(rGG2.articulos[0].articulo, 'TOMATE VARIEDAD-X I GG');
  assert.strictEqual(rGG2.articulos[0].cajas, 50);

  // «variedad-x g» -> solo G (25 + 5 = 30 cj), nunca GG
  const rG = conContextoDePrueba_('ComercialUno', 'CONSULTA', () => herr.buscar('variedad-x g'));
  assert.strictEqual(rG.articulos.length, 1, `Debe devolver solo el artículo G, devolvió: ${JSON.stringify(rG.articulos)}`);
  assert.strictEqual(rG.articulos[0].articulo, 'TOMATE VARIEDAD-X I G');
  assert.strictEqual(rG.articulos[0].cajas, 30, 'Debe sumar las 30 cajas reales (25 + 5) del G');
  assert.strictEqual(rG.partidas.every(p => p.articulo === 'TOMATE VARIEDAD-X I G'), true, 'No debe mezclar partidas de GG');
});

// ---------------------------------------------------------------------------
// 2b. Búsqueda por palabras en movimientos y partidas, fechas dd/mm sin año y regla de prompt
// ---------------------------------------------------------------------------
runTest('2b. Movimientos y partidas por palabras enteras, fechas dd/mm sin año y recuperación con buscar', () => {
  const { env, repo, props, cache, reloj } = sembrarEscenario();
  const herr = new HerramientasAgente({ repository: repo, lockService: env.lock, reloj });

  // movimientos({ texto: 'variedad-x gg', desde: '30/11' }) devuelve los movimientos del GG desde 2026-11-30
  const rMovGG = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    herr.ejecutar('movimientos', { texto: 'variedad-x gg', desde: '30/11' })
  );
  assert.strictEqual(rMovGG.movimientos.length, 3, `Debe encontrar exactamente los 3 movimientos del GG desde 30/11 (obtuvo ${rMovGG.movimientos.length})`);
  assert.strictEqual(rMovGG.movimientos.every(m => String(m.fecha) >= '2026-11-30'), true, 'Todos deben ser >= 2026-11-30');
  assert.strictEqual(rMovGG.movimientos.every(m => m.articulo === 'TOMATE VARIEDAD-X I GG'), true, 'Solo debe devolver movimientos del calibre GG');

  // partidas por palabras enteras (en cualquier orden)
  const rPartGG = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    herr.ejecutar('partidas', { articulo: 'gg variedad-x' })
  );
  assert.strictEqual(rPartGG.total_partidas, 2, 'Debe encontrar las 2 partidas activas de GG');
  assert.strictEqual(rPartGG.total_cajas, 50);
  assert.strictEqual(rPartGG.partidas.every(p => p.articulo === 'TOMATE VARIEDAD-X I GG'), true);

  // Fecha dd/mm que caería en el futuro respecto al reloj se interpreta del año anterior
  const herrEnero = new HerramientasAgente({ repository: repo, lockService: env.lock, reloj: new Date('2027-01-10T10:00:00Z') });
  const rMovAnioAnt = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    herrEnero.ejecutar('movimientos', { texto: 'variedad-x gg', desde: '30/11', hasta: '02/12' })
  );
  assert.ok(rMovAnioAnt.movimientos.length >= 3, 'En enero 2027, 30/11..02/12 debe resolver a nov-dic 2026');
  assert.ok(rMovAnioAnt.referencia.includes('2026-11-30') && rMovAnioAnt.referencia.includes('2026-12-02'));

  // Modelo simulado que primero recibe vacío de movimientos, llama a buscar y repite con el nombre exacto
  const ufRecupera = crearUrlFetchSecuencia([
    {
      model: 'claude-haiku-5-5',
      stop_reason: 'tool_use',
      usage: { input_tokens: 120, output_tokens: 50 },
      content: [{ type: 'tool_use', id: 'm1', name: 'movimientos', input: { texto: 'variedad-inexistente-qq', desde: '30/11' } }]
    },
    {
      model: 'claude-haiku-5-5',
      stop_reason: 'tool_use',
      usage: { input_tokens: 180, output_tokens: 50 },
      content: [{ type: 'tool_use', id: 'b1', name: 'buscar', input: { texto: 'variedad-x gg' } }]
    },
    (cuerpo) => {
      // Comprobar que el resultado de buscar le entregó el nombre exacto TOMATE VARIEDAD-X I GG
      const txtPrevio = JSON.stringify(cuerpo.messages);
      assert.ok(txtPrevio.includes('TOMATE VARIEDAD-X I GG'), 'buscar debe devolver el nombre exacto al modelo');
      return {
        model: 'claude-haiku-5-5',
        stop_reason: 'tool_use',
        usage: { input_tokens: 240, output_tokens: 60 },
        content: [{ type: 'tool_use', id: 'm2', name: 'movimientos', input: { texto: 'TOMATE VARIEDAD-X I GG', desde: '30/11' } }]
      };
    },
    (cuerpo) => {
      const txtPrevio = JSON.stringify(cuerpo.messages);
      assert.ok(txtPrevio.includes('MERCADO CENTRAL FICTICIO'), 'El segundo movimientos con nombre exacto debe traer los movimientos');
      return {
        model: 'claude-haiku-5-5',
        stop_reason: 'end_turn',
        usage: { input_tokens: 300, output_tokens: 60 },
        content: [{ type: 'text', text: 'Se registraron entradas y una salida a Mercado Central Ficticio.\nFUENTES: movimientos:TOMATE VARIEDAD-X I GG 2026-11-30' }]
      };
    }
  ]);

  const resRec = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    codigo.apiPreguntarAgente('¿Qué movimientos ha tenido variedad-x gg desde el 30/11?', [], {
      repository: repo,
      propertiesService: props,
      cacheService: cache,
      lockService: env.lock,
      urlFetchApp: ufRecupera,
      reloj
    })
  );
  assert.ok(resRec.texto.includes('Mercado Central Ficticio'));
  assert.ok(resRec.herramientas_usadas.includes('buscar') && resRec.herramientas_usadas.includes('movimientos'));

  // PROMPT_SISTEMA_ contiene la regla B2
  const { PROMPT_SISTEMA_ } = require('../src/agente/AgenteNucleo');
  assert.ok(/buscar/i.test(PROMPT_SISTEMA_) && /vac[ií]o/i.test(PROMPT_SISTEMA_), 'PROMPT_SISTEMA_ debe indicar usar buscar cuando una herramienta devuelve vacío');
});

// ---------------------------------------------------------------------------
// 2c. Totales calculados en servidor en movimientos (>50 filas), saldos = CAPAS_FIFO y 3 reglas del prompt (B3)
// ---------------------------------------------------------------------------
runTest('2c. B3: totales por día y tipo con >50 movimientos cuadran con MOVIMIENTOS, saldo_final = CAPAS_FIFO y 3 reglas en PROMPT_SISTEMA_', () => {
  const env = crearEntorno();
  const repo = env.repo;
  const mov = new MovementService({ repository: repo, lockService: env.lock });

  const artGG = 'TOMATE VARIEDAD-X I GG';
  const artOtro = 'TOMATE VARIEDAD-X I G';
  const envGen = 'CAJA GENERICA';
  const envMad = 'CAJA MADERA';

  // Día previo al periodo (2026-11-29): genera saldo inicial previo (FIFO)
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '10', fecha_documento: '2026-11-29', entidad_nombre: 'HUERTA PREVIA', total_cajas: 200 },
    [{ codigo_articulo: artGG, codigo_envase: envGen, cajas: 200 }],
    'ENCARGADO_TEST'
  );
  // Otro artículo para verificar que un albarán mixto NO contamina los totales del GG
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '11', fecha_documento: '2026-11-29', entidad_nombre: 'HUERTA PREVIA', total_cajas: 300 },
    [{ codigo_articulo: artOtro, codigo_envase: envGen, cajas: 300 }],
    'ENCARGADO_TEST'
  );

  // Día 1 del periodo (2026-11-30): 1 entrada de 100, 35 salidas de 5 cj (175 cj > 100 cj entrada, normal por FIFO),
  // 1 salida mixta (50 cj GG + 120 cj artOtro -> total GG salido el 30/11 = 225 cj), 1 ajuste -5 cj y 1 cambio -10 cj GG -> artOtro
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '20', fecha_documento: '2026-11-30', entidad_nombre: 'HUERTA DIA UNO', total_cajas: 100 },
    [{ codigo_articulo: artGG, codigo_envase: envGen, cajas: 100 }],
    'ENCARGADO_TEST'
  );
  for (let i = 1; i <= 35; i++) {
    mov.registrarSalida(
      { tipo_documento: 'SALIDA', serie: 'AVT27', numero: String(1000 + i), fecha_documento: '2026-11-30', dia_carga: '2026-11-30', entidad_nombre: `CLIENTE ${i}`, total_cajas: 5 },
      [{ codigo_articulo: artGG, codigo_envase: envGen, cajas: 5 }],
      'ENCARGADO_TEST'
    );
  }
  mov.registrarSalida(
    { tipo_documento: 'SALIDA', serie: 'AVT27', numero: '1099', fecha_documento: '2026-11-30', dia_carga: '2026-11-30', entidad_nombre: 'CLIENTE MIXTO', total_cajas: 170 },
    [
      { codigo_articulo: artGG, codigo_envase: envGen, cajas: 50 },
      { codigo_articulo: artOtro, codigo_envase: envGen, cajas: 120 }
    ],
    'ENCARGADO_TEST'
  );
  const capaGG30 = repo.getCapasFifo().find(c => c.codigo_articulo === artGG && Number(c.cajas_restantes) >= 20);
  mov.registrarAjuste({
    codigo_articulo: artGG,
    codigo_envase: envGen,
    cajas: 5,
    signo: -1,
    motivo: 'DESTRIO',
    observaciones: 'Destrío 30/11',
    fecha: '2026-11-30',
    id_capa_objetivo: capaGG30.id_capa
  }, 'ENCARGADO_TEST');
  mov.registrarReproceso({
    origenes: [{ id_capa: capaGG30.id_capa, cajas: 10 }],
    destinos: [{ codigo_articulo: artOtro, codigo_envase: envMad, cajas: 10 }],
    destrio_cajas: 0,
    fecha: '2026-11-30',
    observaciones: 'Cambio de prueba'
  }, 'ENCARGADO_TEST');

  // Día 2 del periodo (2026-12-01): 1 entrada de 80 cj y 25 salidas de 2 cj (50 cj) -> total > 60 movimientos en el periodo
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '30', fecha_documento: '2026-12-01', entidad_nombre: 'HUERTA DIA DOS', total_cajas: 80 },
    [{ codigo_articulo: artGG, codigo_envase: envGen, cajas: 80 }],
    'ENCARGADO_TEST'
  );
  for (let i = 1; i <= 25; i++) {
    mov.registrarSalida(
      { tipo_documento: 'SALIDA', serie: 'AVT27', numero: String(2000 + i), fecha_documento: '2026-12-01', dia_carga: '2026-12-01', entidad_nombre: `CLIENTE B${i}`, total_cajas: 2 },
      [{ codigo_articulo: artGG, codigo_envase: envGen, cajas: 2 }],
      'ENCARGADO_TEST'
    );
  }

  const herr = new HerramientasAgente({ repository: repo, lockService: env.lock, reloj: new Date('2026-12-02T16:40:00Z') });
  const res = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    herr.ejecutar('movimientos', { texto: 'variedad-x gg', desde: '30/11' })
  );

  // Lista recortada a 50, pero totales cubren los 65 movimientos del periodo
  assert.strictEqual(res.mostrados, 50, 'La lista visible se recorta a 50');
  assert.ok(res.totales && res.totales.total_movimientos > 50, `totales debe cubrir >50 movimientos (obtuvo ${res.totales && res.totales.total_movimientos})`);
  assert.strictEqual(res.totales.total_movimientos, 65, 'Debe contar 1+35+1+1+1 (30/11) + 1+25 (01/12) = 65 movimientos del GG');

  // Suma directa independiente sobre la hoja MOVIMIENTOS para verificar que cuadra al céntimo
  const movsDirectos = repo.getMovimientos().filter(m =>
    m && String(m.estado || '').toUpperCase() === 'CONFIRMADO' && m.codigo_articulo === artGG && String(m.fecha_negocio || '').slice(0, 10) >= '2026-11-30'
  );
  const esperadoPorDia = new Map();
  const esperadoPorTipo = { entradas: 0, salidas: 0, ajustes: 0, cambios: 0 };
  for (const m of movsDirectos) {
    const f = String(m.fecha_negocio).slice(0, 10);
    const d = esperadoPorDia.get(f) || { fecha: f, entradas: 0, salidas: 0, ajustes: 0, cambios: 0, neto: 0, movimientos: 0 };
    const delta = Number(m.signo) * Math.abs(Number(m.cajas));
    const esRep = String(m.id_documento_ref || '').startsWith('REPROCESO:');
    const b = esRep ? 'cambios' : (m.tipo_movimiento === 'ENTRADA' ? 'entradas' : (m.tipo_movimiento === 'SALIDA' ? 'salidas' : 'ajustes'));
    d[b] += delta;
    d.neto += delta;
    d.movimientos += 1;
    esperadoPorDia.set(f, d);
    esperadoPorTipo[b] += delta;
  }

  assert.deepStrictEqual(res.totales.por_tipo, esperadoPorTipo, 'totales.por_tipo debe cuadrar exactamente con la suma directa sobre MOVIMIENTOS');
  assert.deepStrictEqual(res.totales.por_dia, Array.from(esperadoPorDia.values()).sort((a, b) => a.fecha.localeCompare(b.fecha)), 'totales.por_dia debe cuadrar día a día con MOVIMIENTOS');

  // Verificar cifras exactas del 30/11 (sin contaminar por las 120 cj de artOtro en el albarán mixto!)
  const dia30 = res.totales.por_dia.find(d => d.fecha === '2026-11-30');
  assert.strictEqual(dia30.entradas, 100);
  assert.strictEqual(dia30.salidas, -225, 'Salidas del 30/11 deben ser -225 (35*5 + 50), sin sumar artOtro');
  assert.strictEqual(dia30.ajustes, -5);
  assert.strictEqual(dia30.cambios, -10);

  // Saldo inicial, saldo final y cuadre exacto con CAPAS_FIFO
  const saldoCapasFifo = repo.getCapasFifo()
    .filter(c => c && c.codigo_articulo === artGG && String(c.estado_capa || '').toUpperCase() === 'ACTIVA')
    .reduce((acc, c) => acc + Number(c.cajas_restantes || 0), 0);
  assert.strictEqual(res.totales.saldo_inicial, 200, 'saldo_inicial debe reflejar las 200 cj previas al 30/11');
  assert.strictEqual(res.totales.saldo_inicial + res.totales.neto, res.totales.saldo_final, 'saldo_inicial + neto === saldo_final');
  assert.strictEqual(res.totales.saldo_final, saldoCapasFifo, `saldo_final (${res.totales.saldo_final}) debe coincidir con CAPAS_FIFO (${saldoCapasFifo})`);

  // PROMPT_SISTEMA_ contiene las 3 reglas de B3
  const { PROMPT_SISTEMA_ } = require('../src/agente/AgenteNucleo');
  assert.ok(/no sumes ni restes/i.test(PROMPT_SISTEMA_), 'PROMPT_SISTEMA_ debe incluir regla de no sumar ni restar por su cuenta');
  assert.ok(/cada pregunta es independiente/i.test(PROMPT_SISTEMA_), 'PROMPT_SISTEMA_ debe incluir regla de que cada pregunta es independiente');
  assert.ok(/salida mayor que la entrada/i.test(PROMPT_SISTEMA_) && /fifo/i.test(PROMPT_SISTEMA_), 'PROMPT_SISTEMA_ debe explicar que salida > entrada del día es normal por el FIFO');
});

// ---------------------------------------------------------------------------
// 2d. Corrección 1: aislamiento exacto entre «… I G», «… I GG» y «… II G» en movimientos (lista y totales) y partidas
// ---------------------------------------------------------------------------
runTest('2d. Corrección 1: «… I G», «… I GG» y «… II G» no se mezclan en movimientos (lista y totales), partidas ni saldo_final', () => {
  const env = crearEntorno();
  const repo = env.repo;
  const mov = new MovementService({ repository: repo, lockService: env.lock });

  const artIG = 'TOMATE VARIEDAD-X I G';
  const artIGG = 'TOMATE VARIEDAD-X I GG';
  const artIIG = 'TOMATE VARIEDAD-X II G';
  const envGen = 'CAJA GENERICA';

  // Día previo (2026-11-29): saldo inicial distinto para cada uno
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '1', fecha_documento: '2026-11-29', entidad_nombre: 'HUERTA A', total_cajas: 100 },
    [{ codigo_articulo: artIG, codigo_envase: envGen, cajas: 100 }],
    'ENC'
  );
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '2', fecha_documento: '2026-11-29', entidad_nombre: 'HUERTA B', total_cajas: 250 },
    [{ codigo_articulo: artIGG, codigo_envase: envGen, cajas: 250 }],
    'ENC'
  );
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '3', fecha_documento: '2026-11-29', entidad_nombre: 'HUERTA C', total_cajas: 80 },
    [{ codigo_articulo: artIIG, codigo_envase: envGen, cajas: 80 }],
    'ENC'
  );

  // Día 1 del periodo (2026-11-30): entradas, salidas (incluyendo albarán mixto con los 3) y ajustes
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '4', fecha_documento: '2026-11-30', entidad_nombre: 'HUERTA A', total_cajas: 40 },
    [{ codigo_articulo: artIG, codigo_envase: envGen, cajas: 40 }],
    'ENC'
  );
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '5', fecha_documento: '2026-11-30', entidad_nombre: 'HUERTA B', total_cajas: 90 },
    [{ codigo_articulo: artIGG, codigo_envase: envGen, cajas: 90 }],
    'ENC'
  );
  mov.registrarEntrada(
    { tipo_documento: 'ENTRADA', serie: 'REC', numero: '6', fecha_documento: '2026-11-30', entidad_nombre: 'HUERTA C', total_cajas: 30 },
    [{ codigo_articulo: artIIG, codigo_envase: envGen, cajas: 30 }],
    'ENC'
  );
  // Albarán mixto con los 3 artículos a la vez
  mov.registrarSalida(
    { tipo_documento: 'SALIDA', serie: 'AVT27', numero: '701', fecha_documento: '2026-11-30', dia_carga: '2026-11-30', entidad_nombre: 'MERCADO MIXTO SUR', total_cajas: 195 },
    [
      { codigo_articulo: artIG, codigo_envase: envGen, cajas: 25 },
      { codigo_articulo: artIGG, codigo_envase: envGen, cajas: 150 },
      { codigo_articulo: artIIG, codigo_envase: envGen, cajas: 20 }
    ],
    'ENC'
  );

  // Día 2 del periodo (2026-12-01): salidas individuales + ajustes distintos por artículo
  mov.registrarSalida(
    { tipo_documento: 'SALIDA', serie: 'AVT27', numero: '702', fecha_documento: '2026-12-01', dia_carga: '2026-12-01', entidad_nombre: 'CLIENTE UNO', total_cajas: 15 },
    [{ codigo_articulo: artIG, codigo_envase: envGen, cajas: 15 }],
    'ENC'
  );
  mov.registrarSalida(
    { tipo_documento: 'SALIDA', serie: 'AVT27', numero: '703', fecha_documento: '2026-12-01', dia_carga: '2026-12-01', entidad_nombre: 'CLIENTE DOS', total_cajas: 60 },
    [{ codigo_articulo: artIGG, codigo_envase: envGen, cajas: 60 }],
    'ENC'
  );
  mov.registrarSalida(
    { tipo_documento: 'SALIDA', serie: 'AVT27', numero: '704', fecha_documento: '2026-12-01', dia_carga: '2026-12-01', entidad_nombre: 'CLIENTE TRES', total_cajas: 12 },
    [{ codigo_articulo: artIIG, codigo_envase: envGen, cajas: 12 }],
    'ENC'
  );

  for (const [art, cjAj] of [[artIG, 4], [artIGG, 7], [artIIG, 3]]) {
    const capa = repo.getCapasFifo().find(c => c.codigo_articulo === art && Number(c.cajas_restantes) >= cjAj);
    mov.registrarAjuste({
      codigo_articulo: art,
      codigo_envase: envGen,
      cajas: cjAj,
      signo: -1,
      motivo: 'DESTRIO',
      observaciones: `Destrío ${art}`,
      fecha: '2026-12-01',
      id_capa_objetivo: capa.id_capa
    }, 'ENC');
  }

  const herr = new HerramientasAgente({ repository: repo, lockService: env.lock, reloj: new Date('2026-12-02T17:50:00Z') });

  const comprobarArticulo = (artNombre, consulta) => {
    const resMov = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
      herr.ejecutar('movimientos', { texto: consulta, desde: '30/11' })
    );

    // Suma directa sobre MOVIMIENTOS únicamente de ese artículo
    const filasPeriodo = repo.getMovimientos().filter(m =>
      m && String(m.estado || '').toUpperCase() === 'CONFIRMADO' && m.codigo_articulo === artNombre && String(m.fecha_negocio || '').slice(0, 10) >= '2026-11-30'
    );
    const esperadoTipo = { entradas: 0, salidas: 0, ajustes: 0, cambios: 0 };
    const esperadoDiaMap = new Map();
    for (const m of filasPeriodo) {
      const f = String(m.fecha_negocio).slice(0, 10);
      const d = esperadoDiaMap.get(f) || { fecha: f, entradas: 0, salidas: 0, ajustes: 0, cambios: 0, neto: 0, movimientos: 0 };
      const delta = Number(m.signo) * Math.abs(Number(m.cajas));
      const b = m.tipo_movimiento === 'ENTRADA' ? 'entradas' : (m.tipo_movimiento === 'SALIDA' ? 'salidas' : 'ajustes');
      d[b] += delta;
      d.neto += delta;
      d.movimientos += 1;
      esperadoDiaMap.set(f, d);
      esperadoTipo[b] += delta;
    }

    assert.deepStrictEqual(resMov.totales.por_tipo, esperadoTipo, `[${consulta}] totales.por_tipo no cuadra con MOVIMIENTOS de ${artNombre}`);
    assert.deepStrictEqual(
      resMov.totales.por_dia,
      Array.from(esperadoDiaMap.values()).sort((a, b) => a.fecha.localeCompare(b.fecha)),
      `[${consulta}] totales.por_dia no cuadra con MOVIMIENTOS de ${artNombre}`
    );

    const saldoCapas = repo.getCapasFifo()
      .filter(c => c && c.codigo_articulo === artNombre && String(c.estado_capa || '').toUpperCase() === 'ACTIVA')
      .reduce((acc, c) => acc + Number(c.cajas_restantes || 0), 0);
    assert.strictEqual(typeof resMov.totales.saldo_inicial, 'number', `[${consulta}] debe incluir saldo_inicial`);
    assert.strictEqual(typeof resMov.totales.saldo_final, 'number', `[${consulta}] debe incluir saldo_final`);
    assert.strictEqual(resMov.totales.saldo_inicial + resMov.totales.neto, resMov.totales.saldo_final, `[${consulta}] saldo_inicial + neto === saldo_final`);
    assert.strictEqual(resMov.totales.saldo_final, saldoCapas, `[${consulta}] saldo_final (${resMov.totales.saldo_final}) !== CAPAS_FIFO (${saldoCapas})`);

    // La lista visible solo contiene movimientos de ESE artículo (sin mezclar G, GG ni II G)
    assert.strictEqual(resMov.movimientos.length, filasPeriodo.length, `[${consulta}] la lista visible debe contener exactamente los movimientos de ${artNombre}`);
    for (const item of resMov.movimientos) {
      assert.strictEqual(item.articulo, artNombre, `[${consulta}] movimiento contaminado con otro artículo: ${item.articulo}`);
    }

    // partidas con el mismo filtro solo devuelve capas de ESE artículo
    const resPart = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
      herr.ejecutar('partidas', { articulo: consulta })
    );
    assert.strictEqual(resPart.total_cajas, saldoCapas, `[${consulta}] partidas.total_cajas debe igualar CAPAS_FIFO`);
    assert.strictEqual(resPart.partidas.every(p => p.articulo === artNombre), true, `[${consulta}] partidas no debe mezclar otros calibres`);

    const resPartTxt = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
      herr.ejecutar('partidas', { texto: consulta })
    );
    assert.strictEqual(resPartTxt.total_cajas, saldoCapas, `[${consulta}] partidas(texto) debe igualar CAPAS_FIFO`);
    assert.strictEqual(resPartTxt.partidas.every(p => p.articulo === artNombre), true);
  };

  // Caso (a): nombre exacto (incluso con espacios de más o sin mayúsculas)
  comprobarArticulo(artIG, 'TOMATE VARIEDAD-X I G');
  comprobarArticulo(artIG, '  tomate   variedad-x  i  g  ');
  comprobarArticulo(artIGG, 'TOMATE VARIEDAD-X I GG');
  comprobarArticulo(artIIG, 'TOMATE VARIEDAD-X II G');

  // Caso (b): búsqueda por palabras enteras sin «TOMATE»
  comprobarArticulo(artIG, 'variedad-x i g');
  comprobarArticulo(artIGG, 'variedad-x i gg');
  comprobarArticulo(artIIG, 'variedad-x ii g');

  // Caso (c): trozo solo para cliente/documento/motivo (p. ej. 'MIXTO' -> cliente MERCADO MIXTO SUR)
  const resCli = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    herr.ejecutar('movimientos', { texto: 'MIXTO', desde: '30/11' })
  );
  assert.strictEqual(resCli.movimientos.length, 1, 'El caso (c) debe seguir encontrando por trozo de cliente');
  assert.strictEqual(resCli.movimientos[0].documento, 'AVT27/701');
});

// ---------------------------------------------------------------------------
// 3. Fuentes legibles (preguntar, revisión del día y panel VM)
// ---------------------------------------------------------------------------
runTest('3. Fuentes legibles: partida con dd/mm+proveedor, ajuste, doc con entidad+dd/mm, no encontrada, sin CAPA- y pintadas en VM', () => {
  const { env, repo, props, cache, reloj, capaProveedor, capaAjuste, idReceta } = sembrarEscenario();

  const uf = crearUrlFetchSecuencia([{
    model: 'claude-haiku-5-5',
    stop_reason: 'end_turn',
    usage: { input_tokens: 150, output_tokens: 90 },
    content: [{
      type: 'text',
      text: [
        'Resumen de fuentes comprobadas.',
        `FUENTES: partida:${capaProveedor.id_capa}, partida:${capaAjuste.id_capa}, partida:CAPA-9999-no-existe, doc:AVT27/500, ficha:VARIEDAD-X, receta:${idReceta}, movimientos:2026-12-01`
      ].join('\n')
    }]
  }]);

  const resReal = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () =>
    codigo.apiPreguntarAgente('Dame las fuentes', [], {
      repository: repo,
      propertiesService: props,
      cacheService: cache,
      lockService: env.lock,
      urlFetchApp: uf,
      reloj
    })
  );

  assert.strictEqual(resReal.fuentes.length, 7);
  const fProv = resReal.fuentes.find(f => f.valor === capaProveedor.id_capa);
  const fAj = resReal.fuentes.find(f => f.valor === capaAjuste.id_capa);
  const fNoExiste = resReal.fuentes.find(f => f.valor === 'CAPA-9999-no-existe');
  const fDoc = resReal.fuentes.find(f => f.tipo === 'doc');
  const fFicha = resReal.fuentes.find(f => f.tipo === 'ficha');
  const fRec = resReal.fuentes.find(f => f.tipo === 'receta');
  const fMov = resReal.fuentes.find(f => f.tipo === 'movimientos');

  assert.ok(fProv.etiqueta.includes('30/11'), `Etiqueta de partida debe incluir dd/mm: ${fProv.etiqueta}`);
  assert.ok(fProv.etiqueta.includes('HUERTA FICTICIA NORTE'), `Etiqueta de partida debe incluir proveedor: ${fProv.etiqueta}`);
  assert.ok(fAj.etiqueta.includes('01/12') && /ajuste/i.test(fAj.etiqueta), `Partida sin proveedor debe indicar ajuste: ${fAj.etiqueta}`);
  assert.ok(/no encontrada/i.test(fNoExiste.etiqueta), `Partida inexistente debe decir «no encontrada»: ${fNoExiste.etiqueta}`);
  assert.ok(fDoc.etiqueta.includes('AVT27/500') && fDoc.etiqueta.includes('MERCADO CENTRAL FICTICIO') && fDoc.etiqueta.includes('02/12'), `Etiqueta de doc: ${fDoc.etiqueta}`);
  assert.ok(fFicha.etiqueta.startsWith('Ficha · '), `Etiqueta de ficha: ${fFicha.etiqueta}`);
  assert.ok(fRec.etiqueta.startsWith('Receta · ') && !fRec.etiqueta.includes(idReceta), `Etiqueta de receta no debe exponer el ID: ${fRec.etiqueta}`);
  assert.ok(fMov.etiqueta.includes('01/12'), `Etiqueta de movimientos debe legibilizar fecha: ${fMov.etiqueta}`);

  // Ninguna etiqueta puede contener CAPA-
  for (const f of resReal.fuentes) {
    assert.strictEqual(f.etiqueta.includes('CAPA-'), false, `Ninguna etiqueta debe contener CAPA-: ${f.etiqueta}`);
  }

  // El panel en VM pinta las etiquetas legibles y NO el ID CAPA- en el texto visible de los enlaces
  const vmEnv = crearEntornoVm();
  const htmlPanel = vmEnv.sandbox.window.SLAgente.renderPanelHtml({
    estado: 'ok',
    pregunta: 'Dame las fuentes',
    respuesta: resReal.texto,
    fuentes: resReal.fuentes
  });
  assert.ok(htmlPanel.includes(fProv.etiqueta), 'El panel debe pintar la etiqueta legible de la partida');
  assert.ok(htmlPanel.includes(fDoc.etiqueta), 'El panel debe pintar la etiqueta legible del albarán');
  assert.ok(htmlPanel.includes('Partida · no encontrada'), 'El panel debe pintar «Partida · no encontrada»');
  const textosEnlaces = [...htmlPanel.matchAll(/<a\b[^>]*>([\s\S]*?)<\/a>/g)].map(m => m[1]);
  assert.strictEqual(textosEnlaces.length, 7);
  for (const txt of textosEnlaces) {
    assert.strictEqual(txt.includes('CAPA-'), false, `Texto visible de enlace no debe incluir CAPA-: ${txt}`);
  }

  // También en Revisión del día (T-056b)
  const ufRev = crearUrlFetchSecuencia([{
    model: 'claude-sonnet-5-5',
    stop_reason: 'tool_use',
    usage: { input_tokens: 200, output_tokens: 80 },
    content: [{
      type: 'tool_use',
      id: 'rev1',
      name: 'entregar_revision',
      input: {
        hallazgos: [{
          gravedad: 'MEDIA',
          tipo: 'PARTIDA_VIEJA',
          titulo: 'Partida antigua en cámara',
          detalle: 'Revisar partida del 30/11.',
          fuentes: [`partida:${capaProveedor.id_capa}`, 'doc:AVT27/500']
        }]
      }
    }]
  }]);
  const revReal = conContextoDePrueba_('EncargadoUno', 'ENCARGADO', () =>
    codigo.apiRevisarDiaAgente('2026-12-02', {
      repository: repo,
      propertiesService: props,
      cacheService: cache,
      lockService: env.lock,
      urlFetchApp: ufRev,
      reloj
    })
  );
  const fRevPartida = revReal.hallazgos[0].fuentes.find(f => f.tipo === 'partida');
  assert.ok(fRevPartida.etiqueta.includes('30/11') && fRevPartida.etiqueta.includes('HUERTA FICTICIA NORTE'));
  assert.strictEqual(fRevPartida.etiqueta.includes('CAPA-'), false);
});

// ---------------------------------------------------------------------------
// 4. Pantalla ancha (>= 1600 px) en src/ui/estilos.html
// ---------------------------------------------------------------------------
runTest('4. Pantalla ancha (>= 1600 px): .sl2-nav-link = 15px, sin tamaños < 13px dentro; fuera sin cambios', () => {
  const css = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  const idxMedia = css.indexOf('@media (min-width: 1600px)');
  assert.ok(idxMedia >= 0, 'Debe existir la regla @media (min-width: 1600px)');

  // Extraer el cuerpo balanceado de llaves del bloque @media (min-width: 1600px)
  const idxAbre = css.indexOf('{', idxMedia);
  let nivel = 0;
  let idxCierra = -1;
  for (let i = idxAbre; i < css.length; i++) {
    if (css[i] === '{') nivel++;
    else if (css[i] === '}') {
      nivel--;
      if (nivel === 0) { idxCierra = i; break; }
    }
  }
  assert.ok(idxCierra > idxAbre, 'El bloque @media (min-width: 1600px) debe estar bien balanceado');
  const bloque1600 = css.slice(idxAbre + 1, idxCierra);

  assert.ok(/\.sl2-nav-link\s*\{[^}]*font-size\s*:\s*15px/i.test(bloque1600), 'Dentro de >= 1600px, .sl2-nav-link debe tener font-size: 15px');

  const tamanosEn1600 = [...bloque1600.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)].map(m => Number(m[1]));
  assert.ok(tamanosEn1600.length >= 2, 'Debe haber reglas tipográficas dentro de >= 1600px');
  for (const px of tamanosEn1600) {
    assert.ok(px >= 13, `No debe haber font-size < 13px dentro de >= 1600px (encontrado ${px}px)`);
  }

  // Fuera de >= 1600 px, .sl2-nav-link mantiene su tamaño base (13px)
  const fuera1600 = css.slice(0, idxMedia) + css.slice(idxCierra + 1);
  assert.ok(/\.sl2-nav-link\s*\{[^}]*font-size\s*:\s*13px/i.test(fuera1600), 'Por debajo de 1600px .sl2-nav-link debe conservar su font-size base (13px)');
});

// ---------------------------------------------------------------------------
// 5. Controles oscuros V3 en Ajustes (CSS + auditoría estática + VM con apiEstadoAgente real)
// ---------------------------------------------------------------------------
runTest('5. Controles oscuros V3: .sl3-control en estilos.html, en Ajustes·Asistente (VM real) y en todo <select>/<input> de Ajustes', async () => {
  const css = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  assert.ok(/\.sl3-control\s*\{[^}]*color-scheme\s*:\s*dark/i.test(css), '.sl3-control debe fijar color-scheme: dark');
  assert.ok(/\.sl3-control\s*\{[^}]*min-height\s*:\s*44px/i.test(css), '.sl3-control debe tener min-height: 44px');
  assert.ok(/\.sl3-control:focus-visible\s*\{/i.test(css), '.sl3-control debe tener foco visible');

  // Auditoría estática de todas las secciones de Ajustes en src/ui/app.html
  const appSrc = fs.readFileSync(path.join(UI_DIR, 'app.html'), 'utf8');
  const funcionesAjustes = [
    ['renderAjustesAsistente', 'function guardarAjustesAsistente'],
    ['renderAjustesProductos', 'function renderAjustesRecetas'],
    ['renderAjustesRecetas', 'function cargarVista']
  ];
  let totalControlesAuditados = 0;
  for (const [inicioFn, finMarcador] of funcionesAjustes) {
    const start = appSrc.indexOf('function ' + inicioFn);
    assert.ok(start >= 0, `Debe existir ${inicioFn} en app.html`);
    const end = appSrc.indexOf(finMarcador, start + 1);
    const cuerpo = end > start ? appSrc.slice(start, end) : appSrc.slice(start, start + 9000);
    const tags = [...cuerpo.matchAll(/<(?:select|input)\b[^>]*>/gi)].map(m => m[0]);
    for (const tag of tags) {
      totalControlesAuditados++;
      assert.ok(/\bclass="[^"]*\bsl3-control\b[^"]*"/.test(tag), `Control en ${inicioFn} sin clase sl3-control: ${tag}`);
      assert.strictEqual(/\bstyle="/i.test(tag), false, `Control en ${inicioFn} no debe llevar style inline: ${tag}`);
    }
  }
  assert.ok(totalControlesAuditados >= 15, `Debe auditar todos los select/input de Ajustes (auditados: ${totalControlesAuditados})`);

  // VM con objeto real devuelto por apiEstadoAgente (incluyendo gasto < 1$ con 4 decimales)
  const { env: envAj, repo, props, cache, reloj } = sembrarEscenario();
  props.setProperty('AGENTE_TOPE_USD_MES', '5');
  // Simulamos una pregunta real para generar un gasto real < 1$ en LOG_IA
  const ufCoste = crearUrlFetchSecuencia([{
    model: 'claude-haiku-5-5',
    stop_reason: 'end_turn',
    usage: { input_tokens: 16000, output_tokens: 4000 }, // 16k*0.10/1M + 4k*0.50/1M = $0.0036
    content: [{ type: 'text', text: 'Respuesta de prueba.\nFUENTES: ficha:VARIEDAD-X' }]
  }]);
  conContextoDePrueba_('PropietarioUno', 'ADMIN', () =>
    codigo.apiPreguntarAgente('¿Cuánto hay?', [], {
      repository: repo,
      propertiesService: props,
      cacheService: cache,
      lockService: envAj.lock,
      urlFetchApp: ufCoste,
      reloj
    })
  );
  const estadoReal = conContextoDePrueba_('PropietarioUno', 'ADMIN', () =>
    codigo.apiEstadoAgente({ repository: repo, propertiesService: props, reloj })
  );
  assert.strictEqual(estadoReal.gasto_mes_usd, 0.0036);
  const panelAsistenteMatch = appSrc.slice(appSrc.indexOf('function renderAjustesAsistente'), appSrc.indexOf('function guardarAjustesAsistente'));
  assert.ok(panelAsistenteMatch.includes('id="ajIaActivo" class="sl3-control sl3-control-check"'));
  assert.ok(panelAsistenteMatch.includes('id="ajIaModelo" class="sl3-control"'));
  assert.ok(panelAsistenteMatch.includes('id="ajIaModeloRevision" class="sl3-control"'));
  assert.ok(panelAsistenteMatch.includes('id="ajIaTope" class="sl3-control"'));

  // Ejecutar renderAjustesAsistente en VM mediante SLApp.aplicarRol('ADMIN') + SLApp.abrirAjustesAsistente()
  const vmEnvAj = crearEntornoVm((api) => (api === 'apiEstadoAgente' ? estadoReal : null));
  vmEnvAj.sandbox.window.SLApp.aplicarRol('ADMIN');
  vmEnvAj.sandbox.window.SLApp.abrirAjustesAsistente();
  await new Promise(r => setTimeout(r, 0));
  const htmlPanelAj = vmEnvAj.nodos.get('panelAjAsistente').innerHTML;
  assert.ok(htmlPanelAj.includes('$0.0036 / $5.00'), `Con gasto < 1$ debe mostrar 4 decimales ($0.0036 / $5.00), obtuvo: ${htmlPanelAj}`);
  assert.ok(htmlPanelAj.includes('class="sl3-control"'), 'El panel real pintado en VM debe usar .sl3-control');

  // Y con gasto >= 1$, vuelve a 2 decimales
  const estadoMayor = Object.assign({}, estadoReal, { gasto_mes_usd: 1.25 });
  const vmEnvAj2 = crearEntornoVm((api) => (api === 'apiEstadoAgente' ? estadoMayor : null));
  vmEnvAj2.sandbox.window.SLApp.aplicarRol('ADMIN');
  vmEnvAj2.sandbox.window.SLApp.abrirAjustesAsistente();
  await new Promise(r => setTimeout(r, 0));
  const htmlPanelAjMayor = vmEnvAj2.nodos.get('panelAjAsistente').innerHTML;
  assert.ok(htmlPanelAjMayor.includes('$1.25 / $5.00'), `Con gasto >= 1$ debe mostrar 2 decimales ($1.25 / $5.00), obtuvo: ${htmlPanelAjMayor}`);

  // Misma regla para el coste aproximado por respuesta del propietario en comun.html
  const htmlCosteBajo = vmEnvAj.sandbox.window.SLAgente.renderPanelHtml({
    estado: 'ok', pregunta: 'P1', respuesta: 'R1', fuentes: [], coste_usd: 0.0036
  }, { esAdmin: true });
  assert.ok(htmlCosteBajo.includes('$0.0036'), 'Coste de respuesta < 1$ debe mostrarse con 4 decimales');
  const htmlCosteAlto = vmEnvAj.sandbox.window.SLAgente.renderPanelHtml({
    estado: 'ok', pregunta: 'P2', respuesta: 'R2', fuentes: [], coste_usd: 1.5
  }, { esAdmin: true });
  assert.ok(htmlCosteAlto.includes('$1.50') && !htmlCosteAlto.includes('$1.5000'), 'Coste de respuesta >= 1$ debe mostrarse con 2 decimales');
});

// ---------------------------------------------------------------------------
// 6. Solo lectura: preguntar con buscar por palabras + fuentes legibles solo escribe LOG_IA
// ---------------------------------------------------------------------------
runTest('6. Solo lectura: preguntar con buscar por palabras y fuentes legibles deja todas las hojas salvo LOG_IA idénticas byte a byte', () => {
  const { env, repo, props, cache, reloj, capaProveedor } = sembrarEscenario();
  const antes = snapshotLibro(env.ss, ['LOG_IA']);

  const uf = crearUrlFetchSecuencia([
    {
      model: 'claude-haiku-5-5',
      stop_reason: 'tool_use',
      usage: { input_tokens: 180, output_tokens: 60 },
      content: [{ type: 'tool_use', id: 'b1', name: 'buscar', input: { texto: 'variedad-x gg' } }]
    },
    {
      model: 'claude-haiku-5-5',
      stop_reason: 'end_turn',
      usage: { input_tokens: 260, output_tokens: 80 },
      content: [{
        type: 'text',
        text: `Hay **50 cj** de Variedad-X I GG.\nFUENTES: partida:${capaProveedor.id_capa}, doc:AVT27/500`
      }]
    }
  ]);

  const res = conContextoDePrueba_('ComercialUno', 'CONSULTA', () =>
    codigo.apiPreguntarAgente('¿Cuántas cajas de variedad-x gg?', [], {
      repository: repo,
      propertiesService: props,
      cacheService: cache,
      lockService: env.lock,
      urlFetchApp: uf,
      reloj
    })
  );

  assert.strictEqual(snapshotLibro(env.ss, ['LOG_IA']), antes, 'Solo LOG_IA puede cambiar');
  assert.strictEqual(res.fuentes.length, 2);
  assert.strictEqual(repo.readTable('LOG_IA').length, 1);
});

// ---------------------------------------------------------------------------
// 7. Regresión: Inicio y Cierre siguen pintándose en VM con objetos reales y cierre: null
// ---------------------------------------------------------------------------
runTest('7. Pantalla (vm) con objetos reales: Inicio y Cierre siguen pintándose sin error con cierre: null', () => {
  const { repo, reloj } = sembrarEscenario();
  const inicioSvc = new InicioService({ repository: repo, reloj });
  const inicioReal = inicioSvc.obtenerInicio({ incluirCierre: false });
  inicioReal.cierre = null;

  const vmEnv = crearEntornoVm();
  assert.doesNotThrow(() => vmEnv.sandbox.window.SLCierre.renderInicio(inicioReal));
  assert.doesNotThrow(() => vmEnv.sandbox.window.SLCierre.render(null));
  assert.doesNotThrow(() => vmEnv.sandbox.window.SLApp.renderInicio(inicioReal));
  assert.ok(vmEnv.nodos.get('inicioVariedadesBody').innerHTML.length > 0, 'Inicio debe pintar las variedades reales con cierre: null');
});

Promise.all(promesas).then(() => {
  console.log(`\nResultado T-056c: ${passed} superadas, ${failed} fallidas.\n`);
  if (failed > 0) process.exit(1);
});
