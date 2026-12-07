/**
 * STOCK-LIGHT — Suite de pruebas T-069:
 * Inicio a 9: la referencia visual, cuenta del día exacta, campaña 14d,
 * barras proporcionales, sacar primero, paleta saneada, movimiento y accesibilidad.
 *
 * Datos 100 % inventados (D-015). Ejecutable: node test/t069_inicio.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { execSync } = require('child_process');

const { crearEntorno } = require('./helpers/mockSheets');
const {
  PALETA_TIPOS_V3_,
  COLOR_OTROS_TIPO_,
  deltaECie76Tipo_,
  mezclarColorSobreFondo_
} = require('../src/Tipos');
const { InicioService, INICIO_ESQUEMA } = require('../src/InicioService');
const { normalizarLineasParte_ } = require('../src/ParteService');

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
      style: { _props: {}, setProperty(k, v) { this._props[k] = v; } },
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
  return { doc, nodos };
}

function cargarAppVm(reducedMotion) {
  const { doc, nodos } = crearDomMinimo();
  const ses = new Map();
  const win = {
    innerWidth: 1440,
    matchMedia: () => ({ matches: Boolean(reducedMotion) }),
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
  return { win, doc, nodos, ses };
}

function contrastRatio(hex1, hex2) {
  const lum = (hex) => {
    const h = hex.replace('#', '');
    const rgb = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (
      c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)
    ));
    return 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  };
  const l1 = lum(hex1);
  const l2 = lum(hex2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

console.log('================================================================');
console.log(' TEST SUITE T-069 — INICIO PREMIUM (REFERENCIA VISUAL)');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// Aceptación 2: Invariante de cuenta del día (25 semillas)
// ---------------------------------------------------------------------------
runTest('2. Invariante de cuenta del día (25 semillas): prev.stock + entradas - salidas + confeccion_neta + ajustes === stock', () => {
  for (let seed = 1; seed <= 25; seed++) {
    let s = seed * 1664525 + 1013904223;
    const rand = (max) => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s % max; };

    const env = crearEntorno();
    env.repo.saveAtributos([
      { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
      { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
    ]);
    env.repo.saveReglasClasificacion([
      { id: 'R1', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE', valor: 'SI', activo: true },
      { id: 'R2', prioridad: 2, atributo: 'FAMILIA', articulo_contiene: 'SOLAR', valor: 'SOLAR', activo: true }
    ]);
    env.repo.saveAgrupaciones([
      { agrupacion: 'COMERCIAL', orden: 1, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', color: '#4FA37C', dias_aviso: 4, activo: true }
    ]);

    const artA = 'TOMATE SOLAR RUBI I G';
    const artB = 'TOMATE SOLAR RUBI I M';
    const envA = 'CAJA FICTICIA 5KG';
    const envB = 'CAJA FICTICIA 7KG';

    // Día 0 (2026-12-01): entrada inicial
    const cIni = 40 + rand(60);
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA', serie: 'C1', numero: String(1000 + seed),
      fecha_documento: '2026-12-01', entidad_nombre: 'PROVEEDOR ALFA SL'
    }, [{ codigo_articulo: artA, codigo_envase: envA, cajas: cIni }], 'Ana');

    // Días 2..7: entradas, salidas, ajustes (positivos/negativos) y reprocesos
    const dias = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06', '2026-12-07'];
    for (let d = 0; d < dias.length; d++) {
      const fecha = dias[d];
      const ent = 10 + rand(30);
      env.movService.registrarEntrada({
        tipo_documento: 'COMPRA', serie: 'C1', numero: String(2000 + seed * 10 + d),
        fecha_documento: fecha, entidad_nombre: 'PROVEEDOR ALFA SL'
      }, [{ codigo_articulo: artA, codigo_envase: envA, cajas: ent }], 'Ana');

      const sal = rand(12);
      if (sal > 0) {
        env.movService.registrarSalida({
          tipo_documento: 'SALIDA', serie: 'V1', numero: String(3000 + seed * 10 + d),
          fecha_documento: fecha, entidad_nombre: 'CLIENTE BETA'
        }, [{ codigo_articulo: artA, codigo_envase: envA, cajas: sal }], 'Ana');
      }

      if (rand(2) === 0) {
        const aj = 1 + rand(5);
        env.movService.registrarAjuste({
          codigo_articulo: artA, codigo_envase: envA,
          cajas: aj, signo: rand(2) === 0 ? 1 : -1,
          motivo: rand(2) === 0 ? 'ANCLAJE' : 'DESTRIO',
          fecha_negocio: fecha
        }, 'Ana');
      }

      if (rand(2) === 0 && env.reprocesoService) {
        const capasVivas = env.repo.getCapasFifo().filter(c => c.estado_capa !== 'ANULADA' && Number(c.cajas_restantes || 0) >= 6);
        if (capasVivas.length > 0) {
          const destC = 4 + rand(2);
          env.reprocesoService.registrarReproceso({
            fecha,
            origenes: [{ id_capa: capasVivas[0].id_capa, cajas: 6 }],
            destinos: [{ codigo_articulo: artB, codigo_envase: envB, cajas: destC }],
            destrio_cajas: 6 - destC
          }, 'Ana');
        }
      }
    }

    const svc = new InicioService({ repository: env.repo, reloj: () => new Date('2026-12-07T18:00:00Z') });
    const ini = svc.obtenerInicio({ hoy: '2026-12-07', sinCache: true, incluirCierre: false });
    assert.ok(Array.isArray(ini.serie_campana) && ini.serie_campana.length >= 2, `seed ${seed}: serie_campana debe tener >= 2 días`);
    for (let i = 1; i < ini.serie_campana.length; i++) {
      const prev = ini.serie_campana[i - 1];
      const cur = ini.serie_campana[i];
      const calc = prev.stock + cur.entradas - cur.salidas + cur.confeccion_neta + cur.ajustes;
      assert.strictEqual(calc, cur.stock, `seed ${seed} día ${cur.fecha}: ${prev.stock} + ${cur.entradas} - ${cur.salidas} + ${cur.confeccion_neta} + ${cur.ajustes} !== ${cur.stock}`);
    }
  }
  assert.ok(Number(INICIO_ESQUEMA) >= 7, 'INICIO_ESQUEMA debe haberse subido en T-069');
});

// ---------------------------------------------------------------------------
// Aceptación 3: Barras proporcionales y aria-label con cifras
// ---------------------------------------------------------------------------
runTest('3. Barras proporcionales: ancho = cajas / max_cajas * 100%, tipos dentro y aria-label con cifras', () => {
  const { win, doc } = cargarAppVm(true);
  assert.strictEqual(win.SLApp.calcularAnchoBarraVariedad(2000, 2000), 100);
  assert.strictEqual(win.SLApp.calcularAnchoBarraVariedad(1000, 2000), 50);
  assert.strictEqual(win.SLApp.calcularAnchoBarraVariedad(500, 2000), 25);
  assert.strictEqual(win.SLApp.calcularAnchoBarraVariedad(0, 2000), 0);

  win.SLApp.renderInicio({
    total: 3500,
    fecha_referencia: '2026-12-07',
    serie_campana: [{ fecha: '2026-12-07', stock: 3500, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 0 }],
    variedades: [
      {
        grupo: 'VARIEDAD ALFA', color: '#4FA37C', cajas: 2000, dias: 2, dias_aviso: 4, sale_primero: '2026-12-05',
        tipos: [{ tipo: 'Rama', color: '#4FA37C', cajas: 1500 }, { tipo: 'Suelto', color: '#5B8DEF', cajas: 500 }],
        partidas: []
      },
      {
        grupo: 'VARIEDAD BETA', color: '#D473A2', cajas: 1000, dias: 5, dias_aviso: 4, sale_primero: '2026-12-02',
        tipos: [{ tipo: 'Tipo B', color: '#D473A2', cajas: 1000 }],
        partidas: []
      },
      {
        grupo: 'VARIEDAD GAMMA', color: '#2EC4B6', cajas: 500, dias: 0, dias_aviso: 4, sale_primero: '2026-12-07',
        tipos: [{ tipo: 'Tipo G', color: '#2EC4B6', cajas: 500 }],
        partidas: []
      }
    ],
    sacar_primero: []
  }, { sinAnim: true });

  const html = doc.getElementById('inicioVariedadesBody').innerHTML;
  assert.ok(html.includes('style="width:100%"'), 'Mayor variedad debe medir 100%');
  assert.ok(html.includes('style="width:50%"'), 'Mitad de cajas debe medir 50%');
  assert.ok(html.includes('style="width:25%"'), 'Cuarta parte de cajas debe medir 25%');
  assert.ok(html.includes('#4FA37C') && html.includes('#5B8DEF'), 'Segmentos de tipos deben pintarse dentro de la barra');
  assert.ok(html.includes('role="img"') && html.includes('aria-label="Variedad Alfa: 2.000 cajas (Rama 1.500, Suelto 500)"'), 'Track debe llevar role=img y aria-label con cifras');
});

// ---------------------------------------------------------------------------
// Aceptación 4: Sacar primero (4 capas más antiguas) + origen legible en partidas
// ---------------------------------------------------------------------------
runTest('4. Sacar primero: 4 capas activas más antiguas (fecha asc, cajas desc) y origen legible en partidas', () => {
  const env = crearEntorno();
  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  env.repo.saveReglasClasificacion([
    { id: 'R1', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE', valor: 'SI', activo: true },
    { id: 'R2', prioridad: 2, atributo: 'FAMILIA', articulo_contiene: 'ALFA', valor: 'ALFA', activo: true },
    { id: 'R3', prioridad: 3, atributo: 'FAMILIA', articulo_contiene: 'BETA', valor: 'BETA', activo: true },
    { id: 'R4', prioridad: 4, atributo: 'FAMILIA', articulo_contiene: 'GAMMA', valor: 'GAMMA', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'ALFA', subgrupo: '', filtro: 'FAMILIA=ALFA', color: '#4FA37C', dias_aviso: 4, activo: true },
    { agrupacion: 'COMERCIAL', orden: 2, grupo: 'BETA', subgrupo: '', filtro: 'FAMILIA=BETA', color: '#5B8DEF', dias_aviso: 5, activo: true },
    { agrupacion: 'COMERCIAL', orden: 3, grupo: 'GAMMA', subgrupo: '', filtro: 'FAMILIA=GAMMA', color: '#D473A2', dias_aviso: 4, activo: true }
  ]);

  const entradas = [
    { f: '2026-12-01', art: 'TOMATE ALFA I G', cj: 20, prov: 'FINCA NORTE SL' },
    { f: '2026-12-01', art: 'TOMATE BETA I G', cj: 80, prov: 'COOPERATIVA SUR' },
    { f: '2026-12-02', art: 'TOMATE GAMMA I M', cj: 35, prov: 'HUERTA ESTE' },
    { f: '2026-12-03', art: 'TOMATE ALFA I M', cj: 50, prov: 'FINCA OESTE' },
    { f: '2026-12-03', art: 'TOMATE BETA I M', cj: 10, prov: 'FINCA CENTRO' },
    { f: '2026-12-05', art: 'TOMATE GAMMA I G', cj: 90, prov: 'FINCA NUEVA' },
    { f: '2026-12-06', art: 'TOMATE ALFA I GG', cj: 60, prov: 'FINCA RECIENTE' }
  ];
  entradas.forEach((e, i) => {
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA', serie: 'C9', numero: String(100 + i),
      fecha_documento: e.f, entidad_nombre: e.prov
    }, [{ codigo_articulo: e.art, codigo_envase: 'CAJA FICTICIA', cajas: e.cj }], 'Ana');
  });
  // Capa 8: ajuste positivo (origen esperado «Cuadre del 07/12»)
  env.movService.registrarAjuste({
    codigo_articulo: 'TOMATE GAMMA I GG', codigo_envase: 'CAJA FICTICIA',
    cajas: 15, signo: 1, motivo: 'ANCLAJE', fecha_negocio: '2026-12-07'
  }, 'Ana');

  const svc = new InicioService({ repository: env.repo, reloj: () => new Date('2026-12-07T18:00:00Z') });
  const ini = svc.obtenerInicio({ hoy: '2026-12-07', sinCache: true, incluirCierre: false });

  assert.strictEqual(ini.sacar_primero.length, 4, 'sacar_primero debe devolver 4 capas');
  // Orden esperado: 01/12 (80 cj BETA), 01/12 (20 cj ALFA), 02/12 (35 cj GAMMA), 03/12 (50 cj ALFA)
  assert.deepStrictEqual(
    ini.sacar_primero.map(s => `${s.fecha}:${s.variedad}:${s.cajas}`),
    ['2026-12-01:BETA:80', '2026-12-01:ALFA:20', '2026-12-02:GAMMA:35', '2026-12-03:ALFA:50']
  );
  for (const sp of ini.sacar_primero) {
    assert.ok(sp.id_capa && sp.tipo && sp.color && sp.variedad && sp.articulo && sp.envase);
    assert.strictEqual(typeof sp.vieja, 'boolean');
  }
  assert.strictEqual(ini.sacar_primero[0].vieja, true, 'BETA 6 días >= umbral 5 es vieja');
  assert.strictEqual(ini.sacar_primero[3].vieja, true, 'ALFA 4 días >= umbral 4 es vieja');

  // Origen legible en partidas: proveedor legible y «Cuadre del 07/12»
  const vGamma = ini.variedades.find(v => v.grupo === 'GAMMA');
  const pCuadre = vGamma.partidas.find(p => p.fecha === '2026-12-07');
  assert.strictEqual(pCuadre.origen, 'Cuadre del 07/12', 'Capa de ajuste debe llevar «Cuadre del dd/mm»');
  const pProv = vGamma.partidas.find(p => p.fecha === '2026-12-02');
  assert.ok(pProv.origen && !pProv.origen.includes('CUADRE') && pProv.origen.toLowerCase().includes('huerta'), 'Capa de compra debe llevar proveedor legible');
});

// ---------------------------------------------------------------------------
// Aceptación 5: Paleta saneada, ΔE >= 25 de rojo/ámbar y sin repetidos en variedad
// ---------------------------------------------------------------------------
runTest('5. Paleta y colores únicos: sustituye rojo/ámbar/fuera de paleta y evita repetidos en misma variedad', () => {
  const env = crearEntorno();
  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  env.repo.saveReglasClasificacion([
    { id: 'R1', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE', valor: 'SI', activo: true },
    { id: 'R2', prioridad: 2, atributo: 'FAMILIA', articulo_contiene: 'SOLAR', valor: 'SOLAR', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', activo: true }
  ]);
  env.repo.saveParteLineas(normalizarLineasParte_([
    { familia: 'SOLAR', orden: 1, etiqueta: 'Solar Rojo', formato: 'Cat. I', articulo_contiene: 'ROJO', tipo: 'Rojo', color: '#E5533D', activo: 'SI' },
    { familia: 'SOLAR', orden: 2, etiqueta: 'Solar Ambar', formato: 'Cat. I', articulo_contiene: 'AMBAR', tipo: 'Ambar', color: '#F2C36B', activo: 'SI' },
    { familia: 'SOLAR', orden: 3, etiqueta: 'Solar Rosa Uno', formato: 'Cat. I', articulo_contiene: 'ROSA1', tipo: 'Rosa Uno', color: '#D473A2', activo: 'SI' },
    { familia: 'SOLAR', orden: 4, etiqueta: 'Solar Rosa Dos', formato: 'Cat. I', articulo_contiene: 'ROSA2', tipo: 'Rosa Dos', color: '#D473A2', activo: 'SI' }
  ]));

  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C5', numero: '501',
    fecha_documento: '2026-12-06', entidad_nombre: 'PROVEEDOR TEST'
  }, [
    { codigo_articulo: 'TOMATE SOLAR ROJO I G', codigo_envase: 'CAJA M', cajas: 40 },
    { codigo_articulo: 'TOMATE SOLAR AMBAR I G', codigo_envase: 'CAJA M', cajas: 30 },
    { codigo_articulo: 'TOMATE SOLAR ROSA1 I G', codigo_envase: 'CAJA M', cajas: 25 },
    { codigo_articulo: 'TOMATE SOLAR ROSA2 I G', codigo_envase: 'CAJA M', cajas: 20 }
  ], 'Ana');

  const svc = new InicioService({ repository: env.repo, reloj: () => new Date('2026-12-07T18:00:00Z') });
  const ini = svc.obtenerInicio({ hoy: '2026-12-07', sinCache: true, incluirCierre: false });
  const v = ini.variedades[0];
  assert.strictEqual(v.tipos.length, 4);

  const permitidos = new Set([
    ...PALETA_TIPOS_V3_.map(c => c.toUpperCase()),
    ...PALETA_TIPOS_V3_.map(c => mezclarColorSobreFondo_(c, 0.7, '#0E0E10').toUpperCase()),
    COLOR_OTROS_TIPO_.toUpperCase()
  ]);

  const vistos = new Set();
  for (const t of v.tipos) {
    const col = String(t.color || '').toUpperCase();
    assert.ok(permitidos.has(col), `Color ${col} de tipo ${t.tipo} debe pertenecer a PALETA_TIPOS_V3_ o su tono al 70%`);
    assert.ok(deltaECie76Tipo_(col, '#F2553D') >= 25, `${col} demasiado cerca de #F2553D`);
    assert.ok(deltaECie76Tipo_(col, '#E5533D') >= 25, `${col} demasiado cerca de #E5533D`);
    assert.ok(deltaECie76Tipo_(col, '#F2C36B') >= 25, `${col} demasiado cerca de #F2C36B`);
    assert.ok(!vistos.has(col), `Color repetido ${col} dentro de la misma variedad`);
    vistos.add(col);
  }
});

// ---------------------------------------------------------------------------
// Aceptación 6: Movimiento (1ª pintura, 2ª pintura, prefers-reduced-motion)
// ---------------------------------------------------------------------------
runTest('6. Movimiento: anima 1ª pintura (incluso desde caché), no repite entrada en 2ª, respeta reduced-motion', () => {
  const { win } = cargarAppVm(false);
  const fn = o => Object.assign({}, win.SLApp.decidirAnimacionInicio(o));
  assert.deepStrictEqual(fn({ yaPintadoSesion: false, prefersReducedMotion: false }), { entrada: true, numeros: true });
  assert.deepStrictEqual(fn({ yaPintadoSesion: true, prefersReducedMotion: false, cambioNumero: false }), { entrada: false, numeros: false });
  assert.deepStrictEqual(fn({ yaPintadoSesion: true, prefersReducedMotion: false, cambioNumero: true }), { entrada: false, numeros: true });
  assert.deepStrictEqual(fn({ yaPintadoSesion: false, prefersReducedMotion: true }), { entrada: false, numeros: false });
  assert.deepStrictEqual(fn({ yaPintadoSesion: false, prefersReducedMotion: false, forzarSinAnim: true }), { entrada: false, numeros: false });

  // Verificar en DOM real que 1ª pintura añade .is-enter y 2ª la quita
  const { win: w2, doc: d2 } = cargarAppVm(false);
  const payload = {
    total: 500, fecha_referencia: '2026-12-07',
    serie_campana: [{ fecha: '2026-12-07', stock: 500, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 0 }],
    variedades: [{ grupo: 'ALFA', color: '#4FA37C', cajas: 500, dias: 1, dias_aviso: 4, sale_primero: '2026-12-06', tipos: [{ tipo: 'A', color: '#4FA37C', cajas: 500 }], partidas: [] }],
    sacar_primero: []
  };
  w2.SLApp.renderInicio(payload);
  assert.strictEqual(d2.getElementById('contenidoExistencias').classList.contains('is-enter'), true, '1ª pintura de sesión debe llevar .is-enter');
  w2.SLApp.renderInicio(payload);
  assert.strictEqual(d2.getElementById('contenidoExistencias').classList.contains('is-enter'), false, '2ª pintura de sesión no debe repetir .is-enter');
});

// ---------------------------------------------------------------------------
// Aceptación 7: Accesibilidad (botones, ARIA, contraste >= 4.5:1)
// ---------------------------------------------------------------------------
runTest('7. Accesibilidad: columnas <button>, filas <button aria-expanded>, barras role=img, contraste >= 4.5:1', () => {
  const { win, doc } = cargarAppVm(true);
  win.SLApp.renderInicio({
    total: 800, fecha_referencia: '2026-12-07',
    serie_campana: [
      { fecha: '2026-12-06', stock: 700, entradas: 100, salidas: 0, confeccion_neta: 0, ajustes: 0 },
      { fecha: '2026-12-07', stock: 800, entradas: 200, salidas: 100, confeccion_neta: 0, ajustes: 0 }
    ],
    variedades: [{
      grupo: 'SOLAR', color: '#4FA37C', cajas: 800, dias: 2, dias_aviso: 4, sale_primero: '2026-12-05',
      tipos: [{ tipo: 'Rubi', color: '#4FA37C', cajas: 800 }],
      partidas: [{ id_capa: 'C1', fecha: '2026-12-05', dias: 2, articulo: 'TOMATE SOLAR RUBI I G', envase: 'CAJA M', cajas: 800, cajas_iniciales: 800, origen: 'Finca Sol' }]
    }],
    sacar_primero: [{ id_capa: 'C1', tipo: 'Rubi', color: '#4FA37C', variedad: 'SOLAR', articulo: 'TOMATE SOLAR RUBI I G', envase: 'CAJA M', cajas: 800, fecha: '2026-12-05', dias: 2, vieja: false }]
  }, { sinAnim: true });

  const colsHtml = doc.getElementById('inicioChartCols').innerHTML;
  assert.ok(/<button type="button" class="sli-col"[^>]*aria-label=/.test(colsHtml), 'Columnas del gráfico deben ser <button> con aria-label');

  // Corrección 1: eje de fechas solo número de día + «Hoy» (sin barras /) y «sin importar» en gris (sin is-amber)
  const datesHtml = doc.getElementById('inicioEvoDates').innerHTML;
  const datesTxt = datesHtml.replace(/<[^>]+>/g, ' ');
  assert.ok(datesHtml.includes('>6<') && datesHtml.includes('>Hoy<') && !datesTxt.includes('/'), 'Eje de fechas debe mostrar solo número de día y Hoy');
  win.SLApp.renderInicio({
    total: 800, fecha_referencia: '2026-12-07',
    importado_hasta: { compras: '2026-12-04', ventas: '2026-12-07' },
    serie_campana: [
      { fecha: '2026-12-06', stock: 700, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 0 },
      { fecha: '2026-12-07', stock: 800, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 100 }
    ],
    variedades: [{ grupo: 'SOLAR', color: '#4FA37C', cajas: 800, dias: 1, dias_aviso: 4, sale_primero: '2026-12-06', tipos: [{ tipo: 'Rubi', color: '#4FA37C', cajas: 800 }], partidas: [] }],
    sacar_primero: []
  }, { sinAnim: true });
  const ledgerHtml = doc.getElementById('inicioLedger').innerHTML;
  assert.ok(ledgerHtml.includes('sin importar') && !ledgerHtml.includes('sli-l-note is-amber'), '«sin importar» debe ir en gris neutro, no en ámbar');

  const varsHtml = doc.getElementById('inicioVariedadesBody').innerHTML;
  assert.ok(/<button type="button" class="slp-var-btn"[^>]*aria-expanded="false"/.test(varsHtml), 'Filas de variedad deben ser <button> con aria-expanded');
  assert.ok(/role="img" aria-label="[^"]*800/.test(varsHtml), 'Barras deben llevar role=img y aria-label con cifras');

  const existHtml = fs.readFileSync(path.join(UI_DIR, 'existencias.html'), 'utf8');
  assert.ok(existHtml.includes('aria-pressed="true"') && existHtml.includes('aria-pressed="false"'), 'Botones de orden deben llevar aria-pressed');

  const estilos = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  assert.ok(/@media\s*\(prefers-reduced-motion:\s*reduce\)/.test(estilos), 'estilos.html debe incluir prefers-reduced-motion');

  const textosSobreFondo = ['#ecebe8', '#b4b2ad', '#8c8a85', '#f2c36b', '#5eb88a'];
  for (const hex of textosSobreFondo) {
    const cr = contrastRatio(hex, '#0e0e10');
    assert.ok(cr >= 4.5, `Contraste de ${hex} sobre #0e0e10 es ${cr.toFixed(2)} (< 4.5)`);
  }
});

// ---------------------------------------------------------------------------
// Aceptación 8: Rendimiento (0 RPCs nuevas, JS nuevo < 8 KB)
// ---------------------------------------------------------------------------
runTest('8. Rendimiento: 0 llamadas RPC nuevas en Inicio y delta JS en app.html < 8 KB', () => {
  const appHtml = fs.readFileSync(path.join(UI_DIR, 'app.html'), 'utf8');
  const mBloque = appHtml.match(/\/\* === INICIO T-069 START === \*\/([\s\S]*?)\/\* === INICIO T-069 END === \*\//);
  assert.ok(mBloque && mBloque[1], 'Debe existir el bloque INICIO T-069 en app.html');
  const rpcs = mBloque[1].match(/SLBridge\.call\(\s*['"]([^'"]+)['"]/g) || [];
  const nombresRpc = rpcs.map(s => s.match(/['"]([^'"]+)['"]/)[1]);
  // Solo apiResumenNoche (ya existente en cargarResumenNocheInicio), ninguna nueva
  for (const r of nombresRpc) {
    assert.strictEqual(r, 'apiResumenNoche', `No deben añadirse RPCs nuevas en Inicio (encontrada ${r})`);
  }

  // Delta neto de app.html respecto a main < 8192 bytes (8 KB)
  let oldBytes = null;
  try {
    const oldApp = execSync('git show main:src/ui/app.html', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    oldBytes = Buffer.byteLength(oldApp, 'utf8');
  } catch (e) {}
  if (oldBytes !== null) {
    const delta = Buffer.byteLength(appHtml, 'utf8') - oldBytes;
    assert.ok(delta < 8192, `El JS nuevo de Inicio en app.html debe ser < 8192 B (actual: ${delta} B)`);
  }
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-069: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');
if (failed > 0) process.exitCode = 1;
