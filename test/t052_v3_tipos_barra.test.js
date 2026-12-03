/**
 * STOCK-LIGHT — Suite de pruebas T-052:
 * Diseño V3 (1/2): tipos con color, barra común, animaciones y V3 en Inicio, Ficha y Parte.
 *
 * Datos 100 % inventados (D-015). Ejecutable: node test/t052_v3_tipos_barra.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno } = require('./helpers/mockSheets');
const {
  COLOR_OTROS_TIPO_,
  derivarTipoDeEtiqueta_,
  compilarReglasParte_,
  tipoDeArticulo_
} = require('../src/Tipos');
const { InicioService, INICIO_ESQUEMA } = require('../src/InicioService');
const { FichaVariedadService, FICHA_ESQUEMA } = require('../src/FichaVariedadService');
const { ParteService, normalizarLineasParte_ } = require('../src/ParteService');

const SRC_DIR = path.resolve(__dirname, '../src');
const UI_DIR = path.join(SRC_DIR, 'ui');

let passed = 0;
let failed = 0;

function prueba(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error('     Error:', err && err.stack ? err.stack : err);
    failed++;
  }
}

function extraerScript(nombreUi) {
  const html = fs.readFileSync(path.join(UI_DIR, nombreUi), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], `${nombreUi} debe contener <script>`);
  return m[1];
}

function crearDomMinimo() {
  const nodos = new Map();
  const crearNodo = id => {
    const clases = new Set();
    const attrs = new Map();
    const listeners = {};
    const nodo = {
      id,
      value: '',
      innerHTML: '',
      textContent: '',
      children: [],
      parentNode: null,
      style: {
        _props: {},
        setProperty(k, v) { this._props[k] = v; }
      },
      classList: {
        toggle(c, f) { if (f === undefined) { if (clases.has(c)) clases.delete(c); else clases.add(c); } else if (f) clases.add(c); else clases.delete(c); },
        add(c) { clases.add(c); },
        remove(c) { clases.delete(c); },
        contains(c) { return clases.has(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(ev, fn) { if (!listeners[ev]) listeners[ev] = []; listeners[ev].push(fn); },
      dispatch(ev) { (listeners[ev] || []).forEach(fn => fn({ target: nodo, preventDefault() {} })); },
      appendChild(ch) { ch.parentNode = this; this.children.push(ch); },
      querySelectorAll: () => []
    };
    return nodo;
  };
  const doc = {
    readyState: 'loading',
    body: { classList: { toggle() {}, contains() { return false; } } },
    documentElement: { scrollHeight: 0 },
    createElement: tag => crearNodo(tag),
    getElementById(id) {
      if (!nodos.has(id)) nodos.set(id, crearNodo(id));
      return nodos.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  return { doc, nodos, crearNodo };
}

function contrasteWcag(hex1, hex2) {
  const aLum = hex => {
    const h = hex.replace('#', '');
    const rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    ));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const l1 = aLum(hex1);
  const l2 = aLum(hex2);
  const max = Math.max(l1, l2);
  const min = Math.min(l1, l2);
  return (max + 0.05) / (min + 0.05);
}

console.log('================================================================');
console.log(' TEST SUITE T-052 — DISEÑO V3: TIPOS, BARRA COMÚN Y PANTALLAS');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// Aceptación 1: Tipos de producto (src/Tipos.js)
// ---------------------------------------------------------------------------
prueba('1. Tipos: tipoDeArticulo_ coincide con el parte, comparte color por tipo, deriva de etiqueta, asigna color estable y devuelve Otros en gris', () => {
  const lineas = normalizarLineasParte_([
    { familia: 'Familia Alfa', orden: 1, etiqueta: 'Familia Alfa Carmesi', formato: 'Cat. I', articulo_contiene: 'CARMESI', categoria: 'I', tipo: 'Carmesi', color: '#E5533D' },
    { familia: 'Familia Alfa', orden: 2, etiqueta: 'Familia Alfa Carmesi', formato: 'Cat. II', articulo_contiene: 'CARMESI', categoria: 'II', tipo: 'Carmesi' },
    { familia: 'Familia Alfa', orden: 3, etiqueta: 'Familia Alfa Dorado', formato: 'Cat. I', articulo_contiene: 'DORADO', categoria: 'I' },
    { familia: 'Familia Beta', orden: 1, etiqueta: 'Tomate Brisa Granel', formato: 'Granel', articulo_contiene: 'BRISA' }
  ]);
  const comp = compilarReglasParte_(lineas);

  // Mismo tipo en 2 líneas (Cat I y Cat II) -> mismo color configurado
  const r1 = tipoDeArticulo_('Familia Alfa', 'TOMATE FAMILIA ALFA CARMESI I G', 'CAJA FICTICIA', comp);
  const r2 = tipoDeArticulo_('Familia Alfa', 'TOMATE FAMILIA ALFA CARMESI II M', 'CAJA FICTICIA', comp);
  assert.strictEqual(r1.tipo, 'Carmesi');
  assert.strictEqual(r2.tipo, 'Carmesi');
  assert.strictEqual(r1.color, '#E5533D');
  assert.strictEqual(r2.color, '#E5533D', 'Dos líneas con el mismo tipo deben compartir color');

  // tipo vacío se deriva de etiqueta quitando familia y «Tomate »
  assert.strictEqual(derivarTipoDeEtiqueta_('Familia Alfa Dorado', 'Familia Alfa'), 'Dorado');
  assert.strictEqual(derivarTipoDeEtiqueta_('Tomate Brisa Granel', 'Familia Beta'), 'Brisa Granel');
  const r3 = tipoDeArticulo_('Familia Alfa', 'TOMATE FAMILIA ALFA DORADO I GG', 'CAJA FICTICIA', comp);
  assert.strictEqual(r3.tipo, 'Dorado');
  assert.match(r3.color, /^#[0-9A-F]{6}$/, 'Sin color configurado debe recibir uno estable de la paleta V3');
  const r3b = tipoDeArticulo_('Familia Alfa', 'TOMATE FAMILIA ALFA DORADO I G', 'CAJA FICTICIA', comp);
  assert.strictEqual(r3.color, r3b.color, 'El color sin configurar debe ser estable para el mismo tipo');

  const r4 = tipoDeArticulo_('Familia Beta', 'TOMATE BRISA GRANEL I G', 'CAJA FICTICIA', comp);
  assert.strictEqual(r4.tipo, 'Brisa Granel');

  // Sin línea coincidente -> Otros en gris #71757E
  const rOtros = tipoDeArticulo_('Familia Alfa', 'TOMATE DESCONOCIDO Z I M', 'CAJA FICTICIA', comp);
  assert.strictEqual(rOtros.tipo, 'Otros');
  assert.strictEqual(rOtros.color, COLOR_OTROS_TIPO_);
  assert.strictEqual(rOtros.color, '#71757E');
});

// ---------------------------------------------------------------------------
// Aceptación 2: Invariantes (30 semillas) Inicio, Ficha, Parte y STOCK_ACTUAL
// ---------------------------------------------------------------------------
prueba('2. Invariantes (30 semillas): sum(tipos[].cajas) = total = sum(calibres) = STOCK_ACTUAL en Inicio y Ficha; Parte coincide exactamente', () => {
  const lineasParte = [
    { familia: 'FAMILIA SOLAR', orden: 1, etiqueta: 'Solar Rubi', formato: 'Cat. I', articulo_contiene: 'RUBI', categoria: 'I', tipo: 'Rubi', color: '#4FA37C', activo: 'SI' },
    { familia: 'FAMILIA SOLAR', orden: 2, etiqueta: 'Solar Ambar', formato: 'Cat. I', articulo_contiene: 'AMBAR', categoria: 'I', tipo: 'Ambar', color: '#5B7FD6', activo: 'SI' },
    { familia: 'FAMILIA LUNAR', orden: 1, etiqueta: 'Lunar Perla', formato: 'Cat. I', articulo_contiene: 'PERLA', categoria: 'I', tipo: 'Perla', color: '#D9668E', activo: 'SI' }
  ];

  for (let seed = 1; seed <= 30; seed++) {
    let n = seed * 9973;
    const rand = max => { n = (n * 48271) % 2147483647; return n % max; };

    const env = crearEntorno();
    env.repo.saveAtributos([
      { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
      { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
    ]);
    env.repo.saveReglasClasificacion([
      { id: 'R-SEG', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE', valor: 'SI', activo: true },
      { id: 'R-SOL', prioridad: 2, atributo: 'FAMILIA', articulo_contiene: 'SOLAR', valor: 'SOLAR', activo: true },
      { id: 'R-LUN', prioridad: 3, atributo: 'FAMILIA', articulo_contiene: 'LUNAR', valor: 'LUNAR', activo: true }
    ]);
    env.repo.saveAgrupaciones([
      { agrupacion: 'COMERCIAL', orden: 1, grupo: 'FAMILIA SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', activo: true },
      { agrupacion: 'COMERCIAL', orden: 2, grupo: 'FAMILIA LUNAR', subgrupo: '', filtro: 'FAMILIA=LUNAR', activo: true }
    ]);
    env.repo.saveParteLineas(normalizarLineasParte_(lineasParte));

    const c1 = 5 + rand(25);
    const c2 = 4 + rand(20);
    const c3 = 3 + rand(18);
    const c4 = 2 + rand(15);
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'ACT99',
      numero: String(100 + seed),
      fecha_documento: '2026-11-28',
      entidad_nombre: 'PROVEEDOR FICTICIO SL'
    }, [
      { codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA FICTICIA', cajas: c1 },
      { codigo_articulo: 'TOMATE SOLAR RUBI I M', codigo_envase: 'CAJA FICTICIA', cajas: c2 },
      { codigo_articulo: 'TOMATE SOLAR AMBAR I GG', codigo_envase: 'CAJA FICTICIA', cajas: c3 },
      { codigo_articulo: 'TOMATE LUNAR PERLA I G', codigo_envase: 'CAJA FICTICIA', cajas: c4 }
    ], 'Ana');

    const sal = rand(Math.min(c1, 5));
    if (sal > 0) {
      env.movService.registrarSalida({
        tipo_documento: 'SALIDA',
        serie: 'AVT99',
        numero: String(200 + seed),
        fecha_documento: '2026-11-30',
        entidad_nombre: 'CLIENTE FICTICIO'
      }, [
        { codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA FICTICIA', cajas: sal }
      ], 'Ana');
    }

    const reloj = () => new Date('2026-11-30T19:00:00.000Z');
    const inicioSvc = new InicioService({ repository: env.repo, reloj });
    const inicio = inicioSvc.obtenerInicio({ hoy: '2026-11-30', sinCache: true, incluirCierre: false });
    const stockActualTotal = env.repo.getStockActual().reduce((s, r) => s + Number(r.cajas_actuales || 0), 0);
    assert.strictEqual(inicio.total, stockActualTotal, `seed ${seed}: total Inicio = STOCK_ACTUAL`);

    const fichaSvc = new FichaVariedadService({ repository: env.repo, inicioService: inicioSvc, reloj });
    for (const v of inicio.variedades) {
      const sumTipos = (v.tipos || []).reduce((s, t) => s + Number(t.cajas || 0), 0);
      assert.strictEqual(sumTipos, v.cajas, `seed ${seed} ${v.grupo}: sum(tipos) = total variedad`);
      for (const t of v.tipos) {
        const sumCal = (t.calibres || []).reduce((s, c) => s + Number(c.cajas || 0), 0);
        assert.strictEqual(sumCal, t.cajas, `seed ${seed} ${v.grupo}/${t.tipo}: sum(calibres) = tipo.cajas`);
      }
      const ficha = fichaSvc.obtenerFichaVariedad(v.grupo, { hoy: '2026-11-30', sinCache: true });
      const sumTiposFicha = (ficha.tipos || []).reduce((s, t) => s + Number(t.cajas || 0), 0);
      assert.strictEqual(sumTiposFicha, ficha.total, `seed ${seed} ficha ${v.grupo}: sum(tipos) = ficha.total`);
      assert.strictEqual(ficha.total, v.cajas);
      for (const cal of ficha.calibres) {
        for (const d of cal.por_dia) {
          assert.ok(typeof d.tipo === 'string' && d.tipo.length > 0, `seed ${seed}: por_dia debe incluir tipo`);
        }
      }
    }

    const parteSvc = new ParteService({ repository: env.repo, inicioService: inicioSvc, clock: reloj });
    const parte = parteSvc.obtenerParteMovil({ hoy: '2026-11-30', incluirCierre: false });
    assert.strictEqual(parte.total, stockActualTotal, `seed ${seed}: Parte.total = STOCK_ACTUAL`);
    const famSolar = parte.familias.find(f => f.grupo === 'FAMILIA SOLAR');
    assert.strictEqual(famSolar.total, c1 + c2 + c3 - sal, `seed ${seed}: total familia en Parte exacto`);
  }
  assert.ok(Number(INICIO_ESQUEMA) >= 4 && Number(FICHA_ESQUEMA) >= 5, 'Esquemas de caché subidos en T-052');
});

// ---------------------------------------------------------------------------
// Aceptación 3: renderBarra (vm)
// ---------------------------------------------------------------------------
prueba('3. VM renderBarra: 6 partes -> Otros; ancho proporcional; leyenda con cifras; role="img" + aria-label; fecha antigua en ámbar', () => {
  const sandbox = { window: {}, Number, String, Math, Array, Object, Boolean };
  vm.createContext(sandbox);
  vm.runInContext(extraerScript('comun.html'), sandbox);
  const renderBarra = sandbox.window.SLComun.renderBarra;

  const html6 = renderBarra([
    { etiqueta: 'A', cajas: 100, color: '#4FA37C', tono: 0 },
    { etiqueta: 'B', cajas: 80, color: '#5B7FD6', tono: 0 },
    { etiqueta: 'C', cajas: 60, color: '#D9668E', tono: 0 },
    { etiqueta: 'D', cajas: 30, color: '#E8894A', tono: 0 },
    { etiqueta: 'E', cajas: 20, color: '#2BBFAE', tono: 0 },
    { etiqueta: 'F', cajas: 10, color: '#9B8AFB', tono: 0 }
  ], { maxCajas: 600 });

  assert.ok(html6.includes('role="img"'), 'Debe llevar role="img"');
  assert.ok(html6.includes('aria-label="A 100, B 80, C 60, Otros 60"'), `aria-label esperado (obtenido: ${html6})`);
  assert.ok(html6.includes('Otros 60'), 'Con 6 partes debe juntar las 3 sobrantes en Otros 60');
  assert.ok(html6.includes('width:50.0%'), 'Ancho proporcional 300/600 = 50.0%');
  assert.strictEqual((html6.match(/class="sl3-bar-seg"/g) || []).length, 4, 'Como mucho 4 trozos');

  const htmlAnt = renderBarra([
    { etiqueta: '25/11', cajas: 45, color: '#4FA37C', tono: 0, antiguo: true },
    { etiqueta: '29/11', cajas: 55, color: '#4FA37C', tono: 1, antiguo: false }
  ], { maxCajas: 100 });
  assert.ok(htmlAnt.includes('class="sl3-bar-leg-item is-old"'), 'Una fecha antigua debe salir en ámbar (.is-old)');
  assert.ok(htmlAnt.includes('25/11 45') && htmlAnt.includes('29/11 55'), 'Leyenda contiene todas las cifras');
});

// ---------------------------------------------------------------------------
// Aceptación 4: Inicio y Parte (vm) + sin tarjetas ni estilos fijos
// ---------------------------------------------------------------------------
prueba('4. VM Inicio y Parte: familia con 2 tipos pinta 2 colores y se despliega; Parte oculta 0 cajas hasta Mostrar; sin tarjetas ni estilos fijos', () => {
  const { doc } = crearDomMinimo();
  const win = {
    innerWidth: 390,
    matchMedia: () => ({ matches: true }),
    performance: { now: () => 0 },
    requestAnimationFrame: fn => fn(999),
    addEventListener() {}
  };
  const sandbox = {
    window: win, document: doc, navigator: { onLine: true },
    performance: win.performance, requestAnimationFrame: win.requestAnimationFrame,
    setTimeout, clearTimeout, Date, Math, Number, String, Object, Array, Set, Map, JSON, Promise, console, Intl
  };
  vm.createContext(sandbox);
  vm.runInContext(extraerScript('comun.html'), sandbox);
  vm.runInContext(extraerScript('parte.html'), sandbox);
  vm.runInContext(extraerScript('app.html'), sandbox);

  // Inicio: familia con 2 tipos -> pinta 2 colores y se despliega
  const datosInicio = {
    total: 150,
    fecha_referencia: '2026-11-30',
    ultimo_movimiento_hora: '2026-11-30T18:00:00.000Z',
    resumen_hoy: { entran: 10, salen: 0, cambios: 0, cambios_caja: 0, ajustes: 0 },
    serie: [{ fecha: '2026-11-30', stock: 150, entradas: 10, salidas: 0, cambios: 0, cambios_caja: 0, ajustes: 0 }],
    ultimos_dias: [{ fecha: '2026-11-30', entran: 10, salen: 0, cambios: 0, cambios_caja: 0, ajustes: 0, quedan: 150 }],
    variedades: [{
      grupo: 'FAMILIA SOLAR',
      color: '#4FA37C',
      cajas: 150,
      dias: 2,
      umbral_dias: 4,
      sale_primero: '2026-11-28',
      tipos: [
        { tipo: 'Rubi', color: '#4FA37C', cajas: 100, calibres: [{ calibre: 'G', cajas: 100 }] },
        { tipo: 'Ambar', color: '#5B7FD6', cajas: 50, calibres: [{ calibre: 'GG', cajas: 50 }] }
      ],
      partidas: []
    }]
  };
  win.SLApp.renderInicio(datosInicio);
  const bodyVar = doc.getElementById('inicioVariedadesBody');
  assert.ok(bodyVar.innerHTML.includes('#4FA37C') && bodyVar.innerHTML.includes('#5B7FD6'), 'Familia con 2 tipos debe pintar 2 colores');
  assert.ok(bodyVar.innerHTML.includes('data-acordeon-grupo="FAMILIA SOLAR"') && bodyVar.innerHTML.includes('aria-expanded="false"'), 'Familia debe ser un botón desplegable con aria-expanded');
  assert.ok(!bodyVar.innerHTML.includes('slp-var-panel'), 'Cerrada inicialmente');

  // Simular despliegue
  const htmlParteAntes = (() => {
    win.SLParte.render({
      fecha: '30/11',
      hora: '19:00',
      total: 100,
      familias: [
        {
          nombre: 'Solar',
          grupo: 'FAMILIA SOLAR',
          total: 100,
          tipos: [{ tipo: 'Rubi', color: '#4FA37C', cajas: 100 }],
          lineas: [
            { etiqueta: 'Solar Rubi', formato: 'Cat. I', cajas: 100, color: '#4FA37C' },
            { etiqueta: 'Solar Vacia', formato: 'Cat. II', cajas: 0, color: '#5B7FD6' }
          ]
        },
        { nombre: 'Lunar', grupo: 'FAMILIA LUNAR', total: 0, tipos: [], lineas: [] }
      ],
      sacar_primero: []
    });
    return doc.getElementById('parteFamilias').innerHTML;
  })();

  assert.ok(htmlParteAntes.includes('Solar Rubi'), 'Parte debe pintar líneas con cajas > 0');
  assert.ok(!htmlParteAntes.includes('Solar Vacia'), 'Parte NO debe pintar líneas con 0 cajas por defecto');
  assert.ok(htmlParteAntes.includes('Mostrar 1 vacías'), 'Parte debe ofrecer botón Mostrar 1 vacías (T-065)');
  assert.ok(htmlParteAntes.includes('Lunar') && htmlParteAntes.includes('sin stock'), 'Familia vacía en una línea gris');

  // Al pulsar «Mostrar» se muestran las líneas vacías
  win.SLParte._estado.vaciasAbiertas['FAMILIA SOLAR'] = true;
  win.SLParte.render(win.SLParte._estado.parte);
  const htmlParteDespues = doc.getElementById('parteFamilias').innerHTML;
  assert.ok(htmlParteDespues.includes('Solar Vacia'), 'Al pulsar Mostrar deben aparecer las líneas con 0 cajas');

  // Sin clases de tarjeta ni style="..." fijos con hex o font-size en las pantallas de T-052
  for (const archivo of ['existencias.html', 'ficha.html', 'parte.html']) {
    const src = fs.readFileSync(path.join(UI_DIR, archivo), 'utf8');
    assert.ok(!/sl2-card\b/.test(src), `${archivo} no debe contener la clase de tarjeta sl2-card`);
    const estilos = src.match(/style="[^"]*"/g) || [];
    for (const est of estilos) {
      assert.ok(!/#[0-9a-fA-F]{3,8}\b/.test(est) && !/font-size\s*:\s*\d+(?:\.\d+)?px/i.test(est), `${archivo} tiene estilo fijo: ${est}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Aceptación 5: Contraste WCAG >= 4.5:1 de todos los tokens de texto V3 sobre #09090B
// ---------------------------------------------------------------------------
prueba('5. Contraste: todos los colores de texto de los tokens V3 cumplen >= 4,5:1 sobre #09090B', () => {
  const fondo = '#09090B';
  const textosV3 = {
    texto: '#EDEDEF',
    secundario: '#8A8F98',
    terciario: '#7D828C',
    ambar: '#FBBF24',
    rojo: '#F87171'
  };
  for (const [nombre, hex] of Object.entries(textosV3)) {
    const ratio = contrasteWcag(hex, fondo);
    assert.ok(ratio >= 4.5, `Token V3 ${nombre} (${hex}) sobre ${fondo} tiene contraste ${ratio.toFixed(2)}:1 (< 4.5:1)`);
  }
});

// ---------------------------------------------------------------------------
// Aceptación 7: SLAnim.contar con y sin prefers-reduced-motion
// ---------------------------------------------------------------------------
prueba('7. VM SLAnim.contar: con prefers-reduced-motion deja cifra al momento; sin él termina en la cifra exacta y solo anima una vez por sesión', () => {
  // Caso A: prefers-reduced-motion: reduce
  const sbRed = {
    window: { matchMedia: () => ({ matches: true }) },
    performance: { now: () => 0 },
    requestAnimationFrame: () => { throw new Error('No debe usar rAF con reduced-motion'); },
    setTimeout, clearTimeout, Number, String, Math, Array, Object, Boolean
  };
  vm.createContext(sbRed);
  vm.runInContext(extraerScript('comun.html'), sbRed);
  const elRed = { textContent: '' };
  sbRed.window.SLAnim.contar(elRed, 2069, 'test-red');
  assert.strictEqual(elRed.textContent, '2.069', 'Con reduced-motion debe poner la cifra final al instante');

  // Caso B: sin reduced-motion, simular varios frames hasta > 700ms
  const colaRaf = [];
  let tiempo = 100;
  const sbAnim = {
    window: { matchMedia: () => ({ matches: false }) },
    performance: { now: () => tiempo },
    requestAnimationFrame: fn => { colaRaf.push(fn); },
    setTimeout, clearTimeout, Number, String, Math, Array, Object, Boolean
  };
  vm.createContext(sbAnim);
  vm.runInContext(extraerScript('comun.html'), sbAnim);
  const elAnim = { textContent: '' };
  sbAnim.window.SLAnim.contar(elAnim, 1543, 'test-anim');
  assert.strictEqual(colaRaf.length, 1, 'Debe haber programado un frame');
  // Frame intermedio (350ms)
  colaRaf.shift()(450);
  assert.ok(elAnim.textContent !== '1.543', 'En frame intermedio debe estar contando');
  // Frame final (>= 800ms)
  colaRaf.shift()(900);
  assert.strictEqual(elAnim.textContent, '1.543', 'Al terminar debe quedar en la cifra exacta final');
  assert.strictEqual(colaRaf.length, 0, 'No debe programar más frames al llegar a t >= 1');

  // Segunda vez en la misma sesión: sin animación
  sbAnim.window.SLAnim.contar(elAnim, 1600, 'test-anim');
  assert.strictEqual(elAnim.textContent, '1.600', 'Al volver en la misma sesión debe fijar la cifra directa');
  assert.strictEqual(colaRaf.length, 0);
});

// ---------------------------------------------------------------------------
// Aceptación 8: Sin campos estáticos de clase en Apps Script
// ---------------------------------------------------------------------------
prueba('8. Apps Script: sin campos estáticos de clase en Tipos.js, ParteService.js, InicioService.js y FichaVariedadService.js', () => {
  for (const archivo of ['Tipos.js', 'ParteService.js', 'InicioService.js', 'FichaVariedadService.js']) {
    const src = fs.readFileSync(path.join(SRC_DIR, archivo), 'utf8');
    assert.ok(!/^\s{2}static\s+[A-Za-z_$][\w$]*\s*=/m.test(src), `${archivo} no debe declarar campos estáticos de clase`);
  }
});

console.log('\n================================================================');
console.log(` RESULTADOS T-052: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) process.exit(1);
