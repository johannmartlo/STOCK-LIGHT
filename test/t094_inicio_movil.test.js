/**
 * STOCK-LIGHT — Suite de pruebas T-094:
 * Inicio en el móvil (<= 760 px): primero las variedades y sus cajas,
 * bloques plegados, auditoría crítica delante, vuelta a hoy y cero cambios en escritorio.
 *
 * Datos 100 % inventados (D-015). Ejecutable: node test/t094_inicio_movil.test.js
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ROOT = path.resolve(__dirname, '..');
const UI_DIR = path.join(ROOT, 'src', 'ui');

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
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

function extraerBloqueMedia760(css) {
  // Localiza el bloque @media (max-width: 760px) de Inicio (que contiene .sli-page)
  const re = /@media\s*\(max-width:\s*760px\)\s*\{/g;
  let m;
  while ((m = re.exec(css)) !== null) {
    let depth = 1;
    let i = m.index + m[0].length;
    while (i < css.length && depth > 0) {
      if (css[i] === '{') depth++;
      else if (css[i] === '}') depth--;
      i++;
    }
    const cuerpo = css.slice(m.index + m[0].length, i - 1);
    if (cuerpo.includes('.sli-page')) return cuerpo;
  }
  return '';
}

function obtenerOrderDeSelector(bloqueCss, selectorBuscado) {
  const escSel = selectorBuscado.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp(escSel + '\\s*\\{([^}]*)\\}', 'm');
  const m = bloqueCss.match(re);
  if (!m) return null;
  const mo = m[1].match(/order\s*:\s*(-?\d+)/);
  return mo ? Number(mo[1]) : null;
}

function crearDomMinimo() {
  const nodos = new Map();
  const crearNodo = (id) => {
    const clases = new Set();
    const attrs = new Map();
    const listeners = {};
    const nodo = {
      id,
      value: '',
      innerHTML: '',
      textContent: '',
      className: '',
      style: { _props: {}, setProperty(k, v) { this._props[k] = v; } },
      classList: {
        toggle(c, f) {
          if (f === undefined) {
            if (clases.has(c)) clases.delete(c);
            else clases.add(c);
          } else if (f) clases.add(c);
          else clases.delete(c);
        },
        add(c) { clases.add(c); },
        remove(c) { clases.delete(c); },
        contains(c) { return clases.has(c); }
      },
      setAttribute(k, v) { attrs.set(k, String(v)); },
      getAttribute(k) { return attrs.has(k) ? attrs.get(k) : null; },
      removeAttribute(k) { attrs.delete(k); },
      addEventListener(ev, fn) { if (!listeners[ev]) listeners[ev] = []; listeners[ev].push(fn); },
      dispatch(ev) { (listeners[ev] || []).forEach(fn => fn({ target: nodo, preventDefault() {}, stopPropagation() {} })); },
      querySelectorAll: () => []
    };
    return nodo;
  };
  const doc = {
    readyState: 'complete',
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
  return { doc, nodos };
}

function cargarAppVm() {
  const { doc, nodos } = crearDomMinimo();
  const ses = new Map();
  const win = {
    innerWidth: 375,
    matchMedia: () => ({ matches: true }),
    performance: { now: () => 0 },
    requestAnimationFrame: fn => { fn(9999); return 1; },
    cancelAnimationFrame() {},
    addEventListener() {},
    sessionStorage: {
      getItem: k => (ses.has(k) ? ses.get(k) : null),
      setItem: (k, v) => ses.set(k, String(v)),
      removeItem: k => ses.delete(k)
    }
  };
  const sandbox = {
    window: win,
    document: doc,
    navigator: { onLine: true },
    sessionStorage: win.sessionStorage,
    performance: win.performance,
    requestAnimationFrame: win.requestAnimationFrame,
    cancelAnimationFrame: win.cancelAnimationFrame,
    setTimeout, clearTimeout, Date, Math, Number, String, Object, Array, Set, Map, JSON, Promise, console, Intl
  };
  vm.createContext(sandbox);
  vm.runInContext(extraerScript('comun.html'), sandbox);
  vm.runInContext(extraerScript('app.html'), sandbox);
  return { win, doc, nodos };
}

function datosInicioBase(overrides) {
  return Object.assign({
    total: 1428,
    fecha_referencia: '2026-12-25',
    ultima_importacion: { fecha: '2026-12-25', hora: '14:20' },
    importado_hasta: { compras: '2026-12-25', ventas: '2026-12-25' },
    serie_campana: [
      { fecha: '2026-12-23', stock: 1200, entradas: 150, salidas: 90, confeccion_neta: 0, ajustes: 0 },
      { fecha: '2026-12-24', stock: 1386, entradas: 220, salidas: 34, confeccion_neta: 0, ajustes: 0 },
      { fecha: '2026-12-25', stock: 1428, entradas: 180, salidas: 138, confeccion_neta: 0, ajustes: 0 }
    ],
    variedades: [
      {
        grupo: 'Rosa Sabor', cajas: 369, dias: 11, dias_aviso: 5, fecha_mas_antigua: '2026-12-14', aviso_antiguedad: true, color: '#e06c75',
        tipos: [{ tipo: 'Rosa Sabor G', cajas: 316, color: '#e06c75' }, { tipo: 'Primagusto', cajas: 53, color: '#d19a66' }],
        partidas: [
          { id_capa: 'C1', fecha: '2026-12-14', dias: 11, articulo: 'Rosa Sabor G', envase: 'Madera', cajas: 64, cajas_iniciales: 120, origen: 'Finca Norte' },
          { id_capa: 'C2', fecha: '2026-12-19', dias: 6, articulo: 'Primagusto', envase: 'Cartón', cajas: 53, cajas_iniciales: 53, origen: 'Finca Sur' },
          { id_capa: 'C3', fecha: '2026-12-24', dias: 1, articulo: 'Rosa Sabor G', envase: 'Madera', cajas: 252, cajas_iniciales: 252, origen: 'Finca Este' }
        ]
      },
      {
        grupo: 'Naturfresh Cartón', cajas: 284, dias: 4, dias_aviso: 4, fecha_mas_antigua: '2026-12-21', aviso_antiguedad: true, color: '#61afef',
        tipos: [{ tipo: 'Naturfresh M', cajas: 284, color: '#61afef' }],
        partidas: [
          { id_capa: 'C4', fecha: '2026-12-21', dias: 4, articulo: 'Naturfresh M', envase: 'Cartón', cajas: 84, cajas_iniciales: 100, origen: 'Finca Oeste' },
          { id_capa: 'C5', fecha: '2026-12-25', dias: 0, articulo: 'Naturfresh M', envase: 'Cartón', cajas: 200, cajas_iniciales: 200, origen: 'Finca Oeste' }
        ]
      }
    ],
    sacar_primero: [
      { id_capa: 'C1', tipo: 'Rosa Sabor G', color: '#e06c75', variedad: 'Rosa Sabor', articulo: 'Rosa Sabor G', envase: 'Madera', cajas: 64, fecha: '2026-12-14', dias: 11, vieja: true }
    ],
    pendientes: { total: 2 },
    cierre: { hechos: 1, total_pasos: 3 },
    ultima_auditoria: { estado: 'VERDE' }
  }, overrides || {});
}

console.log('\n================================================================');
console.log(' SUITE T-094: Inicio en el móvil (variedades primero)');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Orden CSS a <= 760 px y desaparición de .sli-rail { order: -1 }
// ---------------------------------------------------------------------------
runTest('1. CSS <= 760 px pone variedades antes que Sacar primero, Por decidir y gráfico, sin order: -1 en .sli-rail', () => {
  const estilos = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  const bloque = extraerBloqueMedia760(estilos);
  assert.ok(bloque.length > 0, 'Debe existir @media (max-width: 760px) de Inicio');
  assert.ok(!/\.sli-rail\s*\{[^}]*order\s*:\s*-1/.test(estilos), 'No debe existir .sli-rail { order: -1 }');

  const oHero = obtenerOrderDeSelector(bloque, '.sli-hero-head');
  const oCritico = obtenerOrderDeSelector(bloque, '#secPorDecidir.is-critico');
  const oVars = obtenerOrderDeSelector(bloque, '.sli-vars-sec');
  const oSp = obtenerOrderDeSelector(bloque, '#secSacarPrimero');
  const oPd = obtenerOrderDeSelector(bloque, '#secPorDecidir');
  const oMov = obtenerOrderDeSelector(bloque, '#btnToggleMovDia');
  const oChart = obtenerOrderDeSelector(bloque, '.sli-chart-sec');

  assert.ok(oHero !== null && oVars !== null && oSp !== null && oPd !== null && oMov !== null && oChart !== null, 'Todos los bloques deben tener order en <= 760px');
  assert.ok(oHero < oVars, 'Cabecera debe ir antes que variedades');
  assert.ok(oVars < oSp, 'Variedades debe ir antes que Sacar primero');
  assert.ok(oSp < oPd, 'Sacar primero debe ir antes que Por decidir');
  assert.ok(oPd < oMov, 'Por decidir debe ir antes que Movimiento del día');
  assert.ok(oMov < oChart, 'Botón de Movimiento del día debe ir antes que el gráfico');
  assert.ok(oCritico !== null && oHero < oCritico && oCritico < oVars, 'Por decidir crítico debe ir entre cabecera y variedades');
  assert.ok(bloque.includes('display: contents'), 'Debe usar display: contents para reordenar sin duplicar HTML');
  assert.ok(/\.sli-skel-chart[\s\S]*?display:\s*none/.test(bloque), 'El esqueleto móvil debe ocultar el gráfico');
});

// ---------------------------------------------------------------------------
// 2. Ningún id repetido en existencias.html
// ---------------------------------------------------------------------------
runTest('2. Ningún id repetido en existencias.html y aria-controls válidos', () => {
  const html = fs.readFileSync(path.join(UI_DIR, 'existencias.html'), 'utf8');
  const ids = [];
  const re = /\bid="([^"]+)"/g;
  let m;
  while ((m = re.exec(html)) !== null) ids.push(m[1]);
  const vistos = new Set();
  const repetidos = [];
  for (const id of ids) {
    if (vistos.has(id)) repetidos.push(id);
    vistos.add(id);
  }
  assert.deepStrictEqual(repetidos, [], 'No debe haber ids duplicados en existencias.html: ' + repetidos.join(', '));

  // Verificar aria-controls de los 3 botones plegables
  const ctrlRe = /id="(btnToggle(?:SacarPrimero|PorDecidir|MovDia))"[^>]*aria-controls="([^"]+)"/g;
  let cm;
  let encontrados = 0;
  while ((cm = ctrlRe.exec(html)) !== null) {
    encontrados++;
    const targets = cm[2].trim().split(/\s+/);
    for (const t of targets) {
      assert.ok(vistos.has(t), `${cm[1]} apunta a aria-controls="${t}" que no existe en existencias.html`);
    }
  }
  assert.strictEqual(encontrados, 3, 'Los 3 botones plegables deben declarar aria-controls');
});

// ---------------------------------------------------------------------------
// 3. Los tres bloques nacen cerrados, con aria-expanded correcto, y abren/cierran
// ---------------------------------------------------------------------------
runTest('3. Los tres bloques nacen cerrados con aria-expanded="false" y se abren/cierran', () => {
  const { win, doc } = cargarAppVm();
  win.SLApp.renderInicio(datosInicioBase(), { sinAnim: true });

  const btnSp = doc.getElementById('btnToggleSacarPrimero');
  const btnPd = doc.getElementById('btnTogglePorDecidir');
  const btnMov = doc.getElementById('btnToggleMovDia');
  const secSp = doc.getElementById('secSacarPrimero');
  const secPd = doc.getElementById('secPorDecidir');
  const cont = doc.getElementById('contenidoExistencias');

  assert.strictEqual(btnSp.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(btnPd.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(btnMov.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(secSp.classList.contains('is-mob-open'), false);
  assert.strictEqual(secPd.classList.contains('is-mob-open'), false);
  assert.strictEqual(cont.classList.contains('is-mov-open'), false);

  // Abrir y cerrar cada uno
  win.SLApp.toggleBloqueInicioMob('sacarPrimero');
  assert.strictEqual(btnSp.getAttribute('aria-expanded'), 'true');
  assert.strictEqual(secSp.classList.contains('is-mob-open'), true);
  win.SLApp.toggleBloqueInicioMob('sacarPrimero');
  assert.strictEqual(btnSp.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(secSp.classList.contains('is-mob-open'), false);

  win.SLApp.toggleBloqueInicioMob('porDecidir');
  assert.strictEqual(btnPd.getAttribute('aria-expanded'), 'true');
  assert.strictEqual(secPd.classList.contains('is-mob-open'), true);
  win.SLApp.toggleBloqueInicioMob('porDecidir');
  assert.strictEqual(btnPd.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(secPd.classList.contains('is-mob-open'), false);

  win.SLApp.toggleBloqueInicioMob('movDia');
  assert.strictEqual(btnMov.getAttribute('aria-expanded'), 'true');
  assert.strictEqual(cont.classList.contains('is-mov-open'), true);
  assert.ok(doc.getElementById('deskCurveSvg').innerHTML.includes('sli-line'), 'Al abrir movimiento el gráfico debe quedar pintado');
  win.SLApp.toggleBloqueInicioMob('movDia');
  assert.strictEqual(btnMov.getAttribute('aria-expanded'), 'false');
  assert.strictEqual(cont.classList.contains('is-mov-open'), false);
});

// ---------------------------------------------------------------------------
// 4. Cuenta de partidas antiguas: varias variedades con avisos distintos, ninguna y todas
// ---------------------------------------------------------------------------
runTest('4. Cuenta de partidas antiguas con avisos distintos, ninguna y todas', () => {
  const { win, doc } = cargarAppVm();

  // Caso A: varias variedades con avisos distintos (umbral 5 y umbral 4)
  // Rosa Sabor (umbral 5): 11d (>=5), 6d (>=5), 1d (<5) -> 2
  // Naturfresh (umbral 4): 4d (>=4), 0d (<4) -> 1
  // Total = 3
  const dMixto = datosInicioBase();
  assert.strictEqual(win.SLApp.contarPartidasAntiguasInicio(dMixto), 3);
  win.SLApp.renderInicio(dMixto, { sinAnim: true });
  assert.strictEqual(doc.getElementById('metaSacarPrimeroMob').textContent, '3 partidas');
  assert.ok(doc.getElementById('metaSacarPrimeroMob').className.includes('is-amber'));

  // Caso B: ninguna antigua
  const dNinguna = datosInicioBase({
    variedades: [
      { grupo: 'A', cajas: 100, dias: 2, dias_aviso: 5, partidas: [{ id_capa: 'P1', fecha: '2026-12-23', dias: 2, cajas: 100 }] },
      { grupo: 'B', cajas: 80, dias: 3, dias_aviso: 4, partidas: [{ id_capa: 'P2', fecha: '2026-12-22', dias: 3, cajas: 80 }] }
    ]
  });
  assert.strictEqual(win.SLApp.contarPartidasAntiguasInicio(dNinguna), 0);
  win.SLApp.renderInicio(dNinguna, { sinAnim: true });
  assert.strictEqual(doc.getElementById('metaSacarPrimeroMob').textContent, 'Nada antiguo');
  assert.ok(doc.getElementById('metaSacarPrimeroMob').className.includes('is-muted'));

  // Caso C: todas antiguas (incluyendo 1 sola para singular)
  const dTodas = datosInicioBase({
    variedades: [
      { grupo: 'A', cajas: 100, dias: 6, dias_aviso: 6, partidas: [{ id_capa: 'P1', fecha: '2026-12-19', dias: 6, cajas: 50 }, { id_capa: 'P2', fecha: '2026-12-18', dias: 7, cajas: 50 }] },
      { grupo: 'B', cajas: 80, dias: 3, dias_aviso: 3, partidas: [{ id_capa: 'P3', fecha: '2026-12-22', dias: 3, cajas: 80 }] }
    ]
  });
  assert.strictEqual(win.SLApp.contarPartidasAntiguasInicio(dTodas), 3);
  const dUna = datosInicioBase({
    variedades: [
      { grupo: 'A', cajas: 50, dias: 4, dias_aviso: 4, partidas: [{ id_capa: 'P1', fecha: '2026-12-21', dias: 4, cajas: 50 }] }
    ]
  });
  assert.strictEqual(win.SLApp.contarPartidasAntiguasInicio(dUna), 1);
  win.SLApp.renderInicio(dUna, { sinAnim: true });
  assert.strictEqual(doc.getElementById('metaSacarPrimeroMob').textContent, '1 partida');
});

// ---------------------------------------------------------------------------
// 5. Auditoría en rojo: Por decidir sale abierto y delante; conteo sin Cierre de hoy
// ---------------------------------------------------------------------------
runTest('5. Auditoría en rojo abre Por decidir delante de variedades; Cierre de hoy no cuenta como aviso', () => {
  const { win, doc } = cargarAppVm();

  // Sin avisos (solo Cierre de hoy) -> «Todo al día», cerrado y no crítico
  win.SLApp.renderInicio(datosInicioBase({ pendientes: { total: 0 }, ultima_auditoria: { estado: 'VERDE' } }), { sinAnim: true });
  assert.strictEqual(doc.getElementById('metaPorDecidirMob').textContent, 'Todo al día');
  assert.ok(doc.getElementById('metaPorDecidirMob').className.includes('is-muted'));
  assert.strictEqual(doc.getElementById('secPorDecidir').classList.contains('is-critico'), false);
  assert.strictEqual(doc.getElementById('secPorDecidir').classList.contains('is-mob-open'), false);
  assert.strictEqual(doc.getElementById('btnTogglePorDecidir').getAttribute('aria-expanded'), 'false');

  // Con auditoría en ROJO -> sale abierto, crítico y no se esconde al pulsar
  win.SLApp.renderInicio(datosInicioBase({ pendientes: { total: 0 }, ultima_auditoria: { estado: 'ROJO' } }), { sinAnim: true });
  assert.strictEqual(doc.getElementById('metaPorDecidirMob').textContent, '1 aviso');
  assert.ok(doc.getElementById('metaPorDecidirMob').className.includes('is-err'));
  assert.strictEqual(doc.getElementById('secPorDecidir').classList.contains('is-critico'), true);
  assert.strictEqual(doc.getElementById('secPorDecidir').classList.contains('is-mob-open'), true);
  assert.strictEqual(doc.getElementById('btnTogglePorDecidir').getAttribute('aria-expanded'), 'true');

  // Intentar cerrarlo con auditoría en rojo lo mantiene abierto
  win.SLApp.toggleBloqueInicioMob('porDecidir');
  assert.strictEqual(doc.getElementById('secPorDecidir').classList.contains('is-mob-open'), true);
  assert.strictEqual(doc.getElementById('btnTogglePorDecidir').getAttribute('aria-expanded'), 'true');
});

// ---------------------------------------------------------------------------
// 6. Cerrar el movimiento con otro día elegido devuelve el total de hoy
// ---------------------------------------------------------------------------
runTest('6. Cerrar el movimiento con otro día elegido devuelve el total de hoy', () => {
  const { win, doc } = cargarAppVm();
  const data = datosInicioBase();

  // Capturar botones creados en #inicioChartCols para simular click en el día 0 (stock 1200)
  const colsEl = doc.getElementById('inicioChartCols');
  const botonesEvo = [];
  colsEl.querySelectorAll = () => botonesEvo;
  const origRender = win.SLApp.renderInicio;

  // Inyectamos botones simulados en colsEl cuando se pinte
  const origInnerDesc = Object.getOwnPropertyDescriptor(colsEl, 'innerHTML') || null;
  let _html = '';
  Object.defineProperty(colsEl, 'innerHTML', {
    get() { return _html; },
    set(v) {
      _html = String(v);
      botonesEvo.length = 0;
      const re = /data-evo-idx="(\d+)"/g;
      let m;
      while ((m = re.exec(_html)) !== null) {
        const idx = m[1];
        const l = {};
        botonesEvo.push({
          getAttribute: (k) => (k === 'data-evo-idx' ? idx : null),
          addEventListener: (ev, fn) => { l[ev] = fn; },
          click: () => { if (l.click) l.click(); }
        });
      }
    }
  });

  origRender(data, { sinAnim: true });
  assert.strictEqual(doc.getElementById('deskTotalNum').textContent, '1.428');

  // Abrir movimiento y elegir el primer día (2026-12-23, stock 1.200)
  win.SLApp.toggleBloqueInicioMob('movDia');
  assert.ok(botonesEvo.length === 3, 'Debe haber 3 columnas en la serie de prueba');
  botonesEvo[0].click();
  assert.strictEqual(doc.getElementById('deskTotalNum').textContent, '1.200');
  assert.strictEqual(doc.getElementById('btnVolverHoy').classList.contains('sl-hidden'), false);

  // Cerrar el bloque de movimiento -> debe volver a hoy (1.428) y ocultar Volver a hoy
  win.SLApp.toggleBloqueInicioMob('movDia');
  assert.strictEqual(doc.getElementById('deskTotalNum').textContent, '1.428');
  assert.strictEqual(doc.getElementById('btnVolverHoy').classList.contains('sl-hidden'), true);
});

// ---------------------------------------------------------------------------
// 7. Tras refrescar los datos, se mantiene lo abierto
// ---------------------------------------------------------------------------
runTest('7. Tras refrescar los datos se mantiene lo abierto (bloques)', () => {
  const { win, doc } = cargarAppVm();
  win.SLApp.renderInicio(datosInicioBase(), { sinAnim: true });

  win.SLApp.toggleBloqueInicioMob('sacarPrimero');
  win.SLApp.toggleBloqueInicioMob('movDia');
  assert.strictEqual(doc.getElementById('btnToggleSacarPrimero').getAttribute('aria-expanded'), 'true');
  assert.strictEqual(doc.getElementById('btnToggleMovDia').getAttribute('aria-expanded'), 'true');
  assert.strictEqual(doc.getElementById('btnTogglePorDecidir').getAttribute('aria-expanded'), 'false');

  // Refrescar con nuevos datos
  win.SLApp.renderInicio(datosInicioBase({ total: 1500 }), { sinAnim: true });
  assert.strictEqual(doc.getElementById('deskTotalNum').textContent, '1.500');
  assert.strictEqual(doc.getElementById('btnToggleSacarPrimero').getAttribute('aria-expanded'), 'true');
  assert.strictEqual(doc.getElementById('secSacarPrimero').classList.contains('is-mob-open'), true);
  assert.strictEqual(doc.getElementById('btnToggleMovDia').getAttribute('aria-expanded'), 'true');
  assert.strictEqual(doc.getElementById('contenidoExistencias').classList.contains('is-mov-open'), true);
  assert.strictEqual(doc.getElementById('btnTogglePorDecidir').getAttribute('aria-expanded'), 'false');
});

// ---------------------------------------------------------------------------
// 8. Todas las reglas CSS nuevas están dentro de @media (max-width: 760px)
// ---------------------------------------------------------------------------
runTest('8. Todas las reglas CSS nuevas en estilos.html están dentro de @media (max-width: 760px)', () => {
  const cssActual = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');

  const quitarBloque760Inicio = (css) => {
    const re = /@media\s*\(max-width:\s*760px\)\s*\{/g;
    let m;
    while ((m = re.exec(css)) !== null) {
      let depth = 1;
      let i = m.index + m[0].length;
      while (i < css.length && depth > 0) {
        if (css[i] === '{') depth++;
        else if (css[i] === '}') depth--;
        i++;
      }
      const cuerpo = css.slice(m.index + m[0].length, i - 1);
      if (cuerpo.includes('.sli-page')) {
        return css.slice(0, m.index) + css.slice(i);
      }
    }
    return css;
  };

  const fuera = quitarBloque760Inicio(cssActual);
  const selectoresNuevosT094 = [
    '.sli-hero-head',
    '#secPorDecidir',
    '#secSacarPrimero',
    '#btnToggleMovDia',
    '.sli-mob-acc-btn',
    '.sli-mob-acc-title',
    '.sli-mob-acc-meta',
    '.sli-mob-acc-chev',
    '.sli-mob-panel',
    '.is-critico',
    '.is-mob-open',
    '.is-mov-open'
  ];
  for (const sel of selectoresNuevosT094) {
    assert.ok(
      !fuera.includes(sel),
      `El selector nuevo de T-094 "${sel}" no debe aparecer fuera de @media (max-width: 760px)`
    );
  }
});

// ---------------------------------------------------------------------------
// 9. Fecha y hora cortas en el móvil (<= 760 px), completas en ordenador
// ---------------------------------------------------------------------------
runTest('9. Cabecera móvil muestra fecha y hora cortas; ordenador mantiene formato largo', () => {
  const { win, doc } = cargarAppVm();
  win.innerWidth = 320;
  win.SLApp.renderInicio(datosInicioBase(), { sinAnim: true });
  assert.strictEqual(doc.getElementById('inicioSaludo').textContent, 'Hoy, viernes 25');
  assert.strictEqual(doc.getElementById('inicioFresh').textContent, 'Datos de las 14:20');

  win.innerWidth = 1440;
  win.SLApp.renderInicio(datosInicioBase(), { sinAnim: true });
  assert.strictEqual(doc.getElementById('inicioSaludo').textContent, 'Hoy, viernes 25 de diciembre');
  assert.strictEqual(doc.getElementById('inicioFresh').textContent, 'Datos de las 14:20 · compras hasta el 25/12');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-094: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');
if (failed > 0) process.exitCode = 1;
