/**
 * T-065 — Diseño a 90/100 en toda la app
 *
 * Verifica:
 * 1. Pruebas estáticas: sin hex sueltos fuera de estilos.html y la paleta, sin onclick en div/span,
 *    sin overflow(-y): auto en contenedores internos de pantallas.
 * 2. Paleta de tipos: ΔE CIE76 >= 25 respecto al rojo de error (#f87171 y #ef4444) y contraste >= 4,5:1.
 * 3. Resumen de la noche sin tarjetas (sin cajas con borde alrededor de métricas ni filas).
 * 4. Caché precalculada de Inicio (CacheService + versión): hit tras importación, recálculo tras
 *    cambio de versión o movimiento, e invariante total caché === getStockActual() tras cada operación.
 * 5. Movimientos: agrupación de confecciones automáticas suma exactamente los movimientos que agrupa,
 *    y deudas PENDIENTE_ORIGEN / SALDO_DEUDA con nombres legibles.
 * 6. Pantallas clave: Cambiar (campo numérico destrío + vista previa), Ficha (foto local + nombres legibles),
 *    Ajustes (índice de secciones + stock inicial solo ADMIN).
 */
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno: crearEntornoMock } = require('./helpers/mockSheets');
const { PALETA_TIPOS_V3_, COLOR_OTROS_TIPO_ } = require('../src/Tipos');
const { PALETA_COLORES_V3_CATALOGO_ } = require('../src/CatalogoService');

const ROOT = path.join(__dirname, '..');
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
    console.error('    ', err && err.stack ? err.stack : err);
    failed++;
  }
}

// Utilidades de color (CIE76 ΔE y contraste WCAG)
function hexToRgb(hex) {
  const clean = String(hex || '').replace('#', '').trim();
  const full = clean.length === 3
    ? clean[0] + clean[0] + clean[1] + clean[1] + clean[2] + clean[2]
    : clean;
  return [
    parseInt(full.slice(0, 2), 16),
    parseInt(full.slice(2, 4), 16),
    parseInt(full.slice(4, 6), 16)
  ];
}

function srgbToLinear(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrastRatio(h1, h2) {
  const l1 = relativeLuminance(h1);
  const l2 = relativeLuminance(h2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function hexToLab(hex) {
  const [r, g, b] = hexToRgb(hex).map(srgbToLinear);
  let x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  let y = (r * 0.2126729 + g * 0.7151522 + b * 0.0721750) / 1.00000;
  let z = (r * 0.0193339 + g * 0.1191920 + b * 0.9503041) / 1.08883;
  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : (7.787 * t + 16 / 116));
  x = f(x); y = f(y); z = f(z);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}

function deltaECIE76(h1, h2) {
  const [L1, a1, b1] = hexToLab(h1);
  const [L2, a2, b2] = hexToLab(h2);
  return Math.hypot(L1 - L2, a1 - a2, b1 - b2);
}

function crearMockCache() {
  const store = new Map();
  let gets = 0;
  let puts = 0;
  return {
    get(k) { gets++; return store.has(k) ? store.get(k) : null; },
    getAll(keys) {
      gets++;
      const out = {};
      for (const k of (keys || [])) {
        if (store.has(k)) out[k] = store.get(k);
      }
      return out;
    },
    put(k, v) { puts++; store.set(k, String(v)); },
    putAll(obj) {
      puts++;
      for (const [k, v] of Object.entries(obj || {})) store.set(k, String(v));
    },
    remove(k) { store.delete(k); },
    _store: store,
    _stats: () => ({ gets, puts, size: store.size })
  };
}

console.log('================================================================');
console.log(' TEST SUITE T-065 — DISEÑO A 90/100 EN TODA LA APP');
console.log('================================================================\n');

runTest('1. Estática: ningún color hexadecimal fuera de estilos.html y la paleta única', () => {
  const uiFiles = fs.readdirSync(UI_DIR).filter(f => f.endsWith('.html') && f !== 'estilos.html');
  for (const file of uiFiles) {
    let txt = fs.readFileSync(path.join(UI_DIR, file), 'utf8');
    if (file === 'comun.html') {
      txt = txt
        .replace(/var PALETA_COLORES_SEGUROS_V3 = \[[\s\S]*?\];/, '')
        .replace(/var COLOR_OTROS_V3 = '#71757E';/, '');
    }
    const hexes = (txt.match(/#[0-9a-fA-F]{3,8}\b/g) || []).filter(h => h !== '#039');
    assert.strictEqual(
      hexes.length,
      0,
      `src/ui/${file} contiene hexadecimales fuera de estilos.html y la paleta: ${hexes.join(', ')}`
    );
  }
});

runTest('2. Estática: ningún onclick en div o span en toda la UI', () => {
  const files = [
    path.join(ROOT, 'src', 'Index.html'),
    ...fs.readdirSync(UI_DIR).filter(f => f.endsWith('.html')).map(f => path.join(UI_DIR, f))
  ];
  for (const fp of files) {
    const txt = fs.readFileSync(fp, 'utf8');
    const matches = txt.match(/<(div|span)\b[^>]*\bonclick\s*=/gi) || [];
    assert.strictEqual(matches.length, 0, `${path.basename(fp)} tiene onclick en div/span: ${matches.join(', ')}`);
  }
});

runTest('3. Estática: sin overflow:auto ni overflow-y:auto en contenedores internos de pantallas', () => {
  const css = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  // Comprobar que los contenedores de pantalla (.sl3-page, .sl2-page, .sl3-inicio-detail, .sl-sidebar) no tienen overflow(-y): auto
  const bloquesProhibidos = [
    { sel: '.sl3-page', re: /\.sl3-page\s*\{[^}]*overflow(?:-y)?\s*:\s*auto/i },
    { sel: '.sl2-page', re: /\.sl2-page\s*\{[^}]*overflow(?:-y)?\s*:\s*auto/i },
    { sel: '.sl3-inicio-detail', re: /\.sl3-inicio-detail\s*\{[^}]*overflow(?:-y)?\s*:\s*auto/i },
    { sel: '.sl-sidebar', re: /\.sl-sidebar\s*\{[^}]*overflow(?:-y)?\s*:\s*auto/i }
  ];
  for (const b of bloquesProhibidos) {
    assert.ok(!b.re.test(css), `El contenedor de pantalla ${b.sel} no debe tener overflow(-y): auto`);
  }
  // Verificar que Resumen de la noche cumple «sin tarjetas» (sin cajas con borde alrededor de métricas/filas)
  assert.ok(/\.slp-rn-metric\s*\{[^}]*border\s*:\s*0/i.test(css), '.slp-rn-metric no debe ser una caja con borde');
  assert.ok(/\.slp-rn-row\s*\{[^}]*background\s*:\s*transparent/i.test(css), '.slp-rn-row debe ser una fila plana sin fondo de tarjeta');
});

runTest('4. Paleta de tipos: ΔE CIE76 >= 25 del rojo de error y contraste >= 4,5:1 sobre #0e0e10', () => {
  const ROJO_ERROR = '#f87171';
  const ROJO_PELIGRO = '#ef4444';
  const FONDO = '#0e0e10';

  const comunHtml = fs.readFileSync(path.join(UI_DIR, 'comun.html'), 'utf8');
  const mPal = comunHtml.match(/var PALETA_COLORES_SEGUROS_V3 = \[([\s\S]*?)\];/);
  assert.ok(mPal, 'comun.html debe definir PALETA_COLORES_SEGUROS_V3');
  const paletaComun = (mPal[1].match(/#[0-9a-fA-F]{6}/g) || []).map(x => x.toUpperCase());

  const todas = new Set([
    ...PALETA_TIPOS_V3_.map(x => x.toUpperCase()),
    ...PALETA_COLORES_V3_CATALOGO_.map(x => x.toUpperCase()),
    ...paletaComun
  ]);

  assert.ok(todas.size >= 10, 'La paleta debe tener al menos 10 colores diferenciados');
  for (const hex of todas) {
    const d1 = deltaECIE76(hex, ROJO_ERROR);
    const d2 = deltaECIE76(hex, ROJO_PELIGRO);
    assert.ok(d1 >= 25, `Color ${hex} demasiado cerca del rojo de error ${ROJO_ERROR}: ΔE=${d1.toFixed(1)} (< 25)`);
    assert.ok(d2 >= 25, `Color ${hex} demasiado cerca del rojo ${ROJO_PELIGRO}: ΔE=${d2.toFixed(1)} (< 25)`);
    if (hex !== COLOR_OTROS_TIPO_.toUpperCase()) {
      const cr = contrastRatio(hex, FONDO);
      assert.ok(cr >= 4.5, `Color ${hex} tiene contraste insuficiente sobre ${FONDO}: ${cr.toFixed(2)} (< 4,5)`);
    }
  }
  assert.ok(fs.existsSync(path.join(ROOT, 'docs', 'DISENO_PALETA.md')), 'Debe existir docs/DISENO_PALETA.md');
});

runTest('5. Caché precalculada: apiObtenerInicio sirve precalculado tras importación, recalcula al cambiar versión/movimiento y cumple invariante', () => {
  const env = crearEntornoMock({
    ATRIBUTOS: [{ nombre: 'FAMILIA', descripcion: 'Familia', activo: true }],
    REGLAS_CLASIFICACION: [
      { atributo: 'SEGUIMIENTO', prioridad: 1, articulo_contiene: 'TOMATE', articulo_excluye: '', envase_contiene: '', envase_excluye: '', valor: 'SI', activo: true },
      { atributo: 'FAMILIA', prioridad: 1, articulo_contiene: 'SOLAR', articulo_excluye: '', envase_contiene: '', envase_excluye: '', valor: 'SOLAR', activo: true }
    ],
    AGRUPACIONES: [
      { agrupacion: 'COMERCIAL', orden: 1, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', color: '#4FA37C', dias_aviso: 4, activo: true }
    ]
  });
  try {
    const cache = crearMockCache();
    const { SheetsRepository } = require('../src/Repository');
    const { InicioService } = require('../src/InicioService');
    const { MovementService } = require('../src/MovementService');
    const { CatalogoService } = require('../src/CatalogoService');
    const repo = new SheetsRepository({ spreadsheet: env.spreadsheet, propertiesService: env.propertiesService });
    const movSvc = new MovementService({ repository: repo, lockService: env.lockService });
    const catSvc = new CatalogoService({ repository: repo });
    const inicioSvc = new InicioService({
      repository: repo,
      catalogoService: catSvc,
      cacheService: cache,
      reloj: () => new Date('2026-12-03T22:00:00Z')
    });

    const sumaStockActual = () => repo.getStockActual().reduce((s, r) => s + Number(r.cajas_actuales || 0), 0);

    // 1) Registrar entrada (simula importación) y precalcular caché
    const rEnt = movSvc.registrarEntrada({
      tipo_documento: 'COMPRA',
      serie: 'ACT27',
      numero: '101',
      fecha_documento: '2026-12-03',
      proveedor: 'FINCA NORTE'
    }, [
      { codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 100, fecha_negocio: '2026-12-03' }
    ], 'Elena');
    assert.strictEqual(rEnt.success, true);

    const pre1 = inicioSvc.precalcularCacheInicio({ hoy: '2026-12-03', cacheService: cache });
    assert.strictEqual(pre1.total, 100);
    assert.strictEqual(pre1.total, sumaStockActual(), 'Invariante tras entrada: caché === getStockActual()');

    // 2) Segunda lectura debe salir de caché con 0 lecturas nuevas de hojas
    const lectAntes = SheetsRepository.getLecturasGlobales();
    const hit = inicioSvc.obtenerInicio({ hoy: '2026-12-03', rol: 'ADMIN', cacheService: cache });
    const lectDespues = SheetsRepository.getLecturasGlobales();
    assert.strictEqual(hit.total, 100);
    assert.strictEqual(lectDespues - lectAntes, 0, 'obtenerInicio debe devolver el JSON precalculado sin leer hojas');

    // 3) Nuevo movimiento (salida de 35 cajas) -> incrementa datosVersion -> jamás devuelve 100
    const rSal = movSvc.registrarSalida({
      tipo_documento: 'VENTA',
      serie: 'AVT27',
      numero: '201',
      fecha_documento: '2026-12-03',
      cliente: 'CLIENTE SUR'
    }, [
      { codigo_articulo: 'TOMATE SOLAR I G', codigo_envase: 'CARTON MADERA', cajas: 35, fecha_negocio: '2026-12-03' }
    ], 'Elena');
    assert.strictEqual(rSal.success, true);

    const trasSalida = inicioSvc.obtenerInicio({ hoy: '2026-12-03', rol: 'ADMIN', cacheService: cache });
    assert.strictEqual(trasSalida.total, 65, 'Nunca debe devolver datos previos a un movimiento confirmado');
    assert.strictEqual(trasSalida.total, sumaStockActual(), 'Invariante tras salida: caché === getStockActual()');

    // 4) Cambio de versión de esquema fuerza recálculo (nueva petición / nuevo repo)
    const putsAntes = cache._stats().puts;
    const repoFresco = new SheetsRepository({ spreadsheet: env.spreadsheet, propertiesService: env.propertiesService });
    const inicioFresco = new InicioService({
      repository: repoFresco,
      catalogoService: new CatalogoService({ repository: repoFresco }),
      cacheService: cache,
      reloj: () => new Date('2026-12-03T22:00:00Z')
    });
    const lectAntesEsq = SheetsRepository.getLecturasGlobales();
    const conOtroEsquema = inicioFresco.obtenerInicio({ hoy: '2026-12-03', rol: 'ADMIN', esquema: '999', cacheService: cache });
    const lectDespuesEsq = SheetsRepository.getLecturasGlobales();
    assert.strictEqual(conOtroEsquema.total, 65);
    assert.ok(lectDespuesEsq > lectAntesEsq, 'Cambiar la versión del esquema debe recalcular desde las hojas');
    assert.ok(cache._stats().puts > putsAntes, 'El recálculo con nueva versión debe guardarse en CacheService');
  } finally {
    if (env && typeof env.restaurar === 'function') env.restaurar();
    else if (env && typeof env.limpiar === 'function') env.limpiar();
  }
});

runTest('6. Movimientos: agrupación de confecciones suma exactamente los movimientos que agrupa y traduce deudas', () => {
  const html = fs.readFileSync(path.join(UI_DIR, 'movimientos.html'), 'utf8');
  const scriptMatch = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(scriptMatch && scriptMatch[1], 'movimientos.html debe tener <script>');

  const sandbox = {
    window: {
      innerWidth: 390,
      SLApp: {
        nombreLegible: (s) => String(s || '').replace(/^TOMATE\s+/i, '').trim()
      }
    },
    document: undefined,
    console
  };
  vm.runInNewContext(scriptMatch[1], sandbox);
  const mov = sandbox.window.SLMov;
  assert.ok(mov && typeof mov.agruparConfecciones === 'function', 'SLMov debe exponer agruparConfecciones');

  const elementos = [
    { id: 'M1', tipo: 'entrada', nombre: 'TOMATE SOLAR I G', cajas: 80, fecha_hora: '2026-12-03T18:00:00' },
    { id: 'M2', tipo: 'cambio', subtipo: 'CONFECCION', id_operacion: 'CONF-1', nombre: 'TOMATE ROSA', envase: 'EPS 104', cajas: 54, fecha_hora: '2026-12-03T20:00:00', documento: 'AVT27/1' },
    { id: 'M3', tipo: 'cambio', subtipo: 'A_CONFECCION', id_operacion: 'CONF-1', nombre: 'TOMATE ROSA I', envase: 'CARTON MADERA', cajas: -27, fecha_hora: '2026-12-03T20:00:00', documento: 'AVT27/1' },
    { id: 'M4', tipo: 'ajuste', motivo: 'PENDIENTE_ORIGEN', nombre: 'TOMATE LUNAR I G', cajas: 12, fecha_hora: '2026-12-03T20:10:00' },
    { id: 'M5', tipo: 'ajuste', motivo: 'SALDO_DEUDA', nombre: 'TOMATE SOLAR I M', cajas: -8, fecha_hora: '2026-12-03T20:12:00' }
  ];

  const agrupados = mov.agruparConfecciones(elementos);
  assert.strictEqual(agrupados.length, 4, 'M2 y M3 deben agruparse en una sola fila de confección');
  const grupo = agrupados.find(x => x.es_grupo_confeccion);
  assert.ok(grupo, 'Debe existir el grupo de confección');
  assert.ok(grupo.texto.includes('54') && grupo.texto.includes('←') && grupo.texto.includes('27') && grupo.texto.includes('receta'),
    `Texto agrupado inesperado: ${grupo.texto}`);

  // Invariante: suma neta de todos los elementos agrupados === suma neta original
  const sumaOriginal = elementos.reduce((s, e) => s + Number(e.cajas || 0), 0);
  const sumaAgrupada = agrupados.reduce((s, x) => s + Number(x.es_grupo_confeccion ? x.cajas_neto : x.cajas || 0), 0);
  assert.strictEqual(sumaAgrupada, sumaOriginal, 'La suma de cajas tras agrupar confecciones debe ser exacta');
  assert.strictEqual(grupo.cajas_neto, 54 - 27, 'cajas_neto del grupo debe igualar la suma de sus movimientos');

  // Nombres legibles de deudas
  assert.strictEqual(mov.nombreLegibleMov('PENDIENTE_ORIGEN'), '¿De dónde salió?');
  assert.strictEqual(mov.nombreLegibleMov('SALDO_DEUDA'), 'Cubierto con entrada posterior');
});

runTest('7. Cambiar, Ficha y Ajustes: controles nuevos y permisos ADMIN', () => {
  const cambiarHtml = fs.readFileSync(path.join(UI_DIR, 'cambiar.html'), 'utf8');
  assert.ok(cambiarHtml.includes('id="chgDestrioInput"'), 'Cambiar debe usar un campo numérico claro para destrío');
  assert.ok(!cambiarHtml.includes('btnChgDestrioMenos'), 'Cambiar no debe conservar el stepper raro de destrío');
  assert.ok(cambiarHtml.includes('id="chgPreviewBox"'), 'Cambiar debe tener vista previa del resultado antes de confirmar');

  const fichaHtml = fs.readFileSync(path.join(UI_DIR, 'ficha.html'), 'utf8');
  assert.ok(fichaHtml.includes('FICHA_CACHE_ESQUEMA') && fichaHtml.includes('Actualizando…'), 'Ficha debe mostrar foto local instantánea y Actualizando…');
  assert.ok(fichaHtml.includes('id="fichaDesgloseEnvases"'), 'Ficha debe incluir el desglose por calibre y envase de Inicio');

  const appHtml = fs.readFileSync(path.join(UI_DIR, 'app.html'), 'utf8');
  assert.ok(appHtml.includes('class="sl3-aj-index"'), 'Ajustes debe incluir índice claro de secciones');
  const indexHtml = fs.readFileSync(path.join(ROOT, 'src', 'Index.html'), 'utf8');
  assert.ok(/id="btnAjustesStockInicial"[^>]*data-solo-admin="1"/.test(indexHtml), 'Stock inicial debe seguir reservado a ADMIN');
  assert.ok(indexHtml.includes('background:#0e0e10'), 'Acceso debe tener fondo oscuro desde el primer byte');
});

runTest('8. Corrección 1: Cierre vacío muestra error+Reintentar, Parte sin caja/⚠ y con Recepciones/Ventas, Movimientos sin mayúsculas', () => {
  // 8a. Cierre con pasos vacíos o nulos NO muestra «Cierre completado» y enseña error + Reintentar
  const cierreHtml = fs.readFileSync(path.join(UI_DIR, 'cierre.html'), 'utf8');
  const scriptCierre = cierreHtml.match(/<script>([\s\S]*?)<\/script>/)[1];
  const nodos = {};
  const crearNodo = (id) => ({
    id,
    textContent: '',
    innerHTML: '',
    classList: {
      set: new Set(['sl-hidden']),
      add(c) { this.set.add(c); },
      remove(c) { this.set.delete(c); },
      toggle(c, f) { if (f === undefined) { if (this.set.has(c)) this.set.delete(c); else this.set.add(c); } else if (f) this.set.add(c); else this.set.delete(c); },
      contains(c) { return this.set.has(c); }
    },
    addEventListener() {},
    querySelector() { return null; },
    querySelectorAll() { return []; }
  });
  ['cierreCargando', 'cierreContenido', 'cierreError', 'cierreTitulo', 'cierreProgresoTexto', 'cierrePasos', 'cierreProgreso', 'btnCierreReintentar', 'navCierreBadge', 'inicioCierreLinea'].forEach(id => {
    nodos[id] = crearNodo(id);
  });
  const sandboxCierre = {
    window: { innerWidth: 1280, SLApp: {} },
    document: { getElementById: (id) => nodos[id] || null, readyState: 'complete', addEventListener() {} },
    console
  };
  vm.runInNewContext(scriptCierre, sandboxCierre);
  sandboxCierre.window.SLCierre.render({ fecha: '2026-12-03', pasos: [] });
  assert.notStrictEqual(nodos.cierreTitulo.textContent, 'Cierre completado', 'Con pasos vacíos no debe decir Cierre completado');
  assert.ok(!nodos.cierreError.classList.contains('sl-hidden'), 'Debe mostrar el error de cierre');
  assert.ok(nodos.cierreError.innerHTML.includes('btnCierreReintentar') && nodos.cierreError.innerHTML.includes('Reintentar'), 'Debe ofrecer botón Reintentar');

  // 8b. Parte en pantalla sin ⚠ ni caja de fondo y con «Recepciones ... · Ventas ...»
  const estilosCss = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  assert.ok(/\.sl-parte-sacar\s*\{[^}]*background\s*:\s*transparent/i.test(estilosCss), '.sl-parte-sacar no debe llevar caja de fondo');
  assert.ok(/\.sl-parte-sacar-title\s*\{[^}]*color\s*:\s*var\(--sl-amber\)/i.test(estilosCss), 'Título Sacar primero en ámbar');
  const parteHtml = fs.readFileSync(path.join(UI_DIR, 'parte.html'), 'utf8');
  assert.ok(parteHtml.includes('Recepciones $1 · Ventas $2'), 'Pie en pantalla debe mostrar Recepciones · Ventas');

  // 8c. Movimientos encabezado de día sin text-transform: uppercase
  const mMovLabel = estilosCss.match(/\.sl3-mov-day-label\s*\{([^}]+)\}/);
  assert.ok(mMovLabel && !/text-transform\s*:\s*uppercase/i.test(mMovLabel[1]), '.sl3-mov-day-label no debe forzar mayúsculas sostenidas');
});

console.log('\n================================================================');
console.log(` RESULTADOS T-065: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

process.exit(failed > 0 ? 1 : 0);
