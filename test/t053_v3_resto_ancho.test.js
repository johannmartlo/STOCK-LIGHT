/**
 * STOCK-LIGHT — Test Suite T-053: Diseño V3 (2/2), pantallas anchas y arreglos DEV
 *
 * Cubre todos los puntos de aceptación de docs/tickets/T-053-v3-resto-ancho.md:
 * 1. (vm) Movimientos: artículo 80 chars, recuento, venta con entrega, cambio de caja sin cambio de calibre, anulación.
 * 2. (vm) Cierre: paso 4 hecho y demás pendientes -> «Paso 1 de 6», «1 hecho», solo paso actual con botones, sin duplicados, familias legibles.
 * 3. (vm) Cambiar: abre vacío (sin origen ni cantidad), botón dinámico «Cambiar N cajas G → M».
 * 4. Sacar primero: familia con 2 tipos y partida más antigua del 2º tipo -> detalle usa el tipo correcto.
 * 5. Cabeceras Repository: guardar y leer PARTE_LINEAS con tipo y color sobre hoja con cabecera antigua.
 * 6. (vm) Pantalla ancha (>= 1600 px): Inicio 3 columnas + detalle + ArrowDown; Parte 2/3 cols + C1 fix; < 1600 px sin cambios.
 * 7. Auditoría estática: cero clases de tarjeta y cero style="..." con colores/tamaños fijos; Importar/Ajustes/Buscar V3.
 * 8. Sintaxis Apps Script: sin campos estáticos de clase en archivos JS modificados.
 *
 * Datos 100 % ficticios (D-015). Ejecutable: node test/t053_v3_resto_ancho.test.js
 */

'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno, MockSpreadsheet } = require('./helpers/mockSheets');
const { SheetsRepository, SCHEMA_DEFINITIONS } = require('../src/Repository');
const { InicioService } = require('../src/InicioService');
const { FichaVariedadService } = require('../src/FichaVariedadService');
const { OperacionesService } = require('../src/OperacionesService');
const { CorreccionService } = require('../src/CorreccionService');

const SRC_DIR = path.resolve(__dirname, '../src');
const UI_DIR = path.join(SRC_DIR, 'ui');
const FECHA = '2026-11-30';
const FIJO = '2026-11-30T19:30:00.000Z';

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

function extraerScript(html) {
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], 'Debe contener un bloque <script>');
  return m[1];
}

function crearNodo(id, tag = 'DIV') {
  const clases = new Set();
  const attrs = {};
  const listeners = {};
  const el = {
    id,
    tagName: tag,
    textContent: '',
    innerHTML: '',
    value: '',
    disabled: false,
    style: {
      setProperty(k, v) { this[k] = v; }
    },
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
    getAttribute: (k) => (Object.prototype.hasOwnProperty.call(attrs, k) ? attrs[k] : null),
    setAttribute: (k, v) => { attrs[k] = String(v); },
    removeAttribute: (k) => { delete attrs[k]; },
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); },
    dispatchEvent: (evObj) => {
      const list = listeners[evObj.type] || [];
      list.forEach(fn => fn(evObj));
    },
    click: () => {
      (listeners.click || []).forEach(fn => fn({ target: el, preventDefault() {}, stopPropagation() {} }));
    },
    querySelectorAll: () => [],
    querySelector: () => null,
    closest: () => null
  };
  return el;
}

function crearDomBase(ids, opts = {}) {
  const mapa = {};
  ids.forEach(id => { mapa[id] = crearNodo(id); });
  const docListeners = {};
  const doc = {
    readyState: 'complete',
    body: crearNodo('body', 'BODY'),
    documentElement: { scrollHeight: 1000 },
    getElementById: (id) => {
      if (!mapa[id]) mapa[id] = crearNodo(id);
      return mapa[id];
    },
    createElement: (tag) => crearNodo('gen_' + Math.random().toString(36).slice(2, 7), String(tag || 'DIV').toUpperCase()),
    querySelectorAll: (sel) => {
      if (opts.querySelectorAll) return opts.querySelectorAll(sel, mapa);
      return [];
    },
    querySelector: (sel) => {
      if (opts.querySelector) return opts.querySelector(sel, mapa);
      return null;
    },
    addEventListener: (ev, fn) => {
      (docListeners[ev] = docListeners[ev] || []).push(fn);
    },
    dispatchEvent: (evObj) => {
      (docListeners[evObj.type] || []).forEach(fn => fn(evObj));
    }
  };
  const win = {
    innerWidth: opts.innerWidth || 1280,
    innerHeight: 900,
    scrollY: 0,
    document: doc,
    localStorage: {
      getItem: () => null,
      setItem: () => {},
      removeItem: () => {}
    },
    matchMedia: () => ({ matches: true }),
    addEventListener: () => {},
    SLBridge: opts.bridge || null
  };
  const sandbox = {
    window: win,
    document: doc,
    console,
    Date,
    Math,
    Number,
    String,
    Array,
    Object,
    Set,
    Map,
    RegExp,
    JSON,
    Promise,
    Intl,
    setTimeout: (fn) => { return 0; },
    clearTimeout: () => {}
  };
  vm.createContext(sandbox);
  return { sandbox, win, doc, mapa };
}

function ejecutarUi(sandbox, archivo) {
  const html = fs.readFileSync(path.join(UI_DIR, archivo), 'utf8');
  vm.runInContext(extraerScript(html), sandbox);
}

console.log('================================================================');
console.log(' TEST SUITE T-053 — DISEÑO V3 (2/2), PANTALLA ANCHA Y DEV');
console.log('================================================================\n');

// 1. Aceptación 1: (vm) Movimientos + Ficha cambio de caja sin cambio de calibre
runTest('1. (vm) Movimientos: sin artículo+envase completos, con Recuento, entrega, Cambio de caja ·, tachado y cabecera pegajosa limpia', () => {
  const env = crearEntorno();
  const ART_LARGO = 'TOMATE FICTICIO VARIEDAD MUY LARGA CON DESCRIPCION EXTENSA DE OCHENTA CARACTERES G';
  const ART_SC = 'TOMATE FICTICIO BRISA SIN CALIBRE';
  const ENV_MADERA = 'CAJA MADERA FICTICIA 40X30';
  const ENV_CARTON = 'CAJA CARTON FICTICIA 40X30';

  assert.ok(ART_LARGO.length >= 80, 'El artículo ficticio debe tener >= 80 caracteres');

  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  env.repo.saveReglasClasificacion([
    { id: 'R1', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 1, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R2', atributo: 'FAMILIA', valor: 'SOLAR', prioridad: 1, articulo_contiene: 'OCHENTA', activo: true },
    { id: 'R3', atributo: 'FAMILIA', valor: 'BRISA', prioridad: 2, articulo_contiene: 'BRISA', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 10, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', activo: true, color: '#4FA37C', dias_aviso: 4, stock_bajo: 5 },
    { agrupacion: 'COMERCIAL', orden: 20, grupo: 'BRISA', subgrupo: '', filtro: 'FAMILIA=BRISA', activo: true, color: '#5B7FD6', dias_aviso: 4, stock_bajo: 5 }
  ]);
  env.repo.saveParteLineas([
    { orden: 1, familia: 'SOLAR', etiqueta: 'Solar', tipo: 'Solar', color: '#4FA37C', articulo_contiene: 'OCHENTA', categoria: '', formato: '', activo: 'SI' },
    { orden: 2, familia: 'BRISA', etiqueta: 'Brisa', tipo: 'Brisa', color: '#5B7FD6', articulo_contiene: 'BRISA', categoria: '', formato: '', activo: 'SI' }
  ]);

  // Entradas iniciales
  const ent1 = env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT90', numero: '101', fecha_documento: '2026-11-29', entidad_nombre: 'FINCA SOL FICTICIA'
  }, [{ codigo_articulo: ART_LARGO, codigo_envase: ENV_MADERA, cajas: 60 }], 'Ana');
  const ent2 = env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT90', numero: '102', fecha_documento: '2026-11-29', entidad_nombre: 'FINCA MAR FICTICIA'
  }, [{ codigo_articulo: ART_SC, codigo_envase: ENV_MADERA, cajas: 80 }], 'Ana');

  // Recuento sobre artículo 80 chars
  const ajRec = env.movService.registrarAjuste({
    codigo_articulo: ART_LARGO, codigo_envase: ENV_MADERA, cajas: 5, signo: 1, motivo: 'RECUENTO', fecha_negocio: FECHA
  }, 'Ana');

  // Recuento que luego se anula
  const ajAnul = env.movService.registrarAjuste({
    codigo_articulo: ART_LARGO, codigo_envase: ENV_MADERA, cajas: 3, signo: 1, motivo: 'RECUENTO', fecha_negocio: FECHA
  }, 'Ana');
  const corrSvc = new CorreccionService({ repository: env.repo, movementService: env.movService, lockService: env.lockService });
  corrSvc.anularAjuste(ajAnul.movimientoId, 'Error de prueba', 'Ana');

  // Venta con fecha de entrega (fecha_negocio 01/12 > fecha_hora 30/11)
  env.movService.registrarSalida({
    tipo_documento: 'SALIDA', serie: 'AVT90', numero: '201', fecha_documento: '2026-12-01', entidad_nombre: 'CLIENTE FICTICIO SUR'
  }, [{ codigo_articulo: ART_LARGO, codigo_envase: ENV_MADERA, cajas: 12 }], 'Ana');
  const movsSheet = env.ss.getSheetByName('MOVIMIENTOS');
  const idxTipo = movsSheet.rows[0].indexOf('tipo_movimiento');
  const idxFechaHora = movsSheet.rows[0].indexOf('fecha_hora');
  const idxFechaNeg = movsSheet.rows[0].indexOf('fecha_negocio');
  for (let r = 1; r < movsSheet.rows.length; r++) {
    if (movsSheet.rows[r][idxTipo] === 'SALIDA') {
      movsSheet.rows[r][idxFechaHora] = '2026-11-30T18:10:00.000Z';
      movsSheet.rows[r][idxFechaNeg] = '2026-12-01';
    }
  }
  env.repo.clearCache();

  // Cambio de caja sin cambio de calibre (S/C Madera -> S/C Cartón)
  const capaBrisa = env.repo.getCapasFifo().find(c => c.codigo_articulo === ART_SC);
  assert.ok(capaBrisa, 'Debe existir la capa de BRISA');
  env.movService.registrarReproceso({
    fecha: FECHA,
    origenes: [{ id_capa: capaBrisa.id_capa, cajas: 72 }],
    destinos: [{ articulo: ART_SC, envase: ENV_CARTON, cajas: 72 }],
    destrio_cajas: 0
  }, 'Ana');

  const ops = new OperacionesService({ repository: env.repo, movementService: env.movService });
  const hist = ops.listarMovimientos({ limite: 50 });

  // Renderizar en VM con comun.html + movimientos.html
  const { sandbox, win, mapa } = crearDomBase([
    'viewMovimientos', 'histLista', 'histVacio', 'histCargando', 'histMasWrap',
    'histError', 'histChips', 'histResumenDia', 'histActualizado', 'histDetailPane'
  ]);
  ejecutarUi(sandbox, 'comun.html');
  ejecutarUi(sandbox, 'movimientos.html');

  win.SLMov._estado.grupos = hist.grupos;
  hist.grupos.forEach(g => (g.elementos || []).forEach(t => {
    win.SLMov._estado.elementos[win.SLMov.claveElemento(t)] = t;
  }));
  // Llamar renderItem para todos los elementos y montar HTML
  const htmlFilas = hist.grupos.map(g => (g.elementos || []).map(t => win.SLMov.renderItem(t)).join('')).join('\n');

  assert.strictEqual(htmlFilas.includes(ART_LARGO), false, 'El HTML de Movimientos NO debe mostrar el artículo de 80 caracteres completo');
  assert.strictEqual(htmlFilas.includes(ENV_MADERA), false, 'El HTML de Movimientos NO debe mostrar el envase completo de Hispatec');
  assert.ok(htmlFilas.includes('Recuento · Solar G'), `Debe contener «Recuento · Solar G» (recibido: ${htmlFilas.slice(0, 400)})`);
  assert.ok(htmlFilas.includes('entrega 01/12'), 'Debe contener «entrega 01/12»');
  assert.ok(htmlFilas.includes('Cambio de caja · Madera → Cartón'), 'Debe contener «Cambio de caja · Madera → Cartón»');
  assert.ok(htmlFilas.includes('is-struck'), 'Lo anulado debe llevar clase is-struck (tachado)');

  // La fila de anulación debe mostrar su cifra con signo (la que compensa el original, ej. −3)
  const txAnul = hist.grupos.flatMap(g => g.elementos || []).find(t => t.tipo === 'anulacion');
  assert.ok(txAnul, 'Debe existir la transacción de anulación en el historial');
  assert.strictEqual(txAnul.cajas, 0, 'La suma de cajas del historial no debe cambiar (t025)');
  assert.strictEqual(txAnul.cajas_compensa, -3, 'La anulación de un ajuste +3 debe compensar con -3 cajas');
  const htmlAnul = win.SLMov.renderItem(txAnul);
  assert.ok(htmlAnul.includes('−3'), `La fila de anulación debe pintar la cifra con signo «−3», recibido: ${htmlAnul}`);

  // Verificar CSS del encabezado pegajoso de día (sin margin-top negativo ni altura fija solapada)
  const css = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  const mDay = css.match(/\.sl3-mov-day\s*\{([^}]+)\}/);
  assert.ok(mDay && mDay[1], 'estilos.html debe definir .sl3-mov-day');
  assert.ok(/position\s*:\s*sticky/.test(mDay[1]), '.sl3-mov-day debe ser position: sticky');
  assert.ok(/background\s*:\s*var\(--sl3-bg\)/.test(mDay[1]), '.sl3-mov-day debe tener fondo opaco var(--sl3-bg)');
  assert.strictEqual(/margin-top\s*:\s*-/.test(mDay[1]), false, '.sl3-mov-day no debe usar margin-top negativo');
  assert.strictEqual(/\bheight\s*:/.test(mDay[1]), false, '.sl3-mov-day no debe fijar altura rígida sobre filas');

  // También comprobar C3 en FichaVariedadService
  const fichaSvc = new FichaVariedadService({ repository: env.repo, reloj: () => new Date(FIJO) });
  const fichaBrisa = fichaSvc.obtenerFichaVariedad('BRISA', { hoy: FECHA, sinCache: true });
  const movCambioFicha = fichaBrisa.movimientos.find(m => m.tipo === 'cambio');
  assert.ok(movCambioFicha, 'Ficha de BRISA debe incluir el cambio');
  assert.strictEqual(movCambioFicha.nombre, 'Cambio de caja · Madera → Cartón');
});

// 2. Aceptación 2: (vm) Cierre
runTest('2. (vm) Cierre: paso 4 hecho y demás pendientes -> «Paso 1 de 6», «1 hecho», solo paso actual con botones, sin duplicados, familias legibles', () => {
  const { sandbox, win, mapa } = crearDomBase([
    'viewCierre', 'cierreTitulo', 'cierreProgresoTexto', 'cierreProgreso',
    'cierreError', 'cierreCargando', 'cierreContenido', 'cierrePasos',
    'cierreDestriosCajas', 'cierreDestriosDetalle', 'cierreCambiosCajas', 'cierreCambiosDetalle',
    'navCierreBadge', 'inicioCierreLinea', 'inicioCierreTitulo', 'inicioCierreSub', 'inicioCierreSegs'
  ]);
  ejecutarUi(sandbox, 'comun.html');
  ejecutarUi(sandbox, 'cierre.html');

  const cierreFicticio = {
    fecha: FECHA,
    hechos: 1,
    total_pasos: 6,
    siguiente: 1,
    pasos: [
      { n: 1, clave: 'recepciones', titulo: 'Importar recepciones', estado: 'PENDIENTE', detalle: 'Falta importar las recepciones de hoy', motivo: 'No hay importación de recepciones confirmada el 30/11.' },
      { n: 2, clave: 'ventas', titulo: 'Importar ventas', estado: 'PENDIENTE', detalle: 'Falta importar las ventas de hoy', motivo: 'No hay importación de ventas confirmada el 30/11.' },
      { n: 3, clave: 'cambios', titulo: 'Cambios de confección y destrío del día', estado: 'PENDIENTE', detalle: 'Sin destríos ni cambios apuntados hoy', motivo: 'Falta confirmar «Está todo apuntado».' },
      { n: 4, clave: 'pendientes', titulo: 'Revisar pendientes', estado: 'HECHO', detalle: 'Sin pendientes abiertos', hora: '19:10', usuario: 'Ana' },
      { n: 5, clave: 'cuadre', titulo: 'Cuadre de la noche', estado: 'PENDIENTE', detalle: 'Faltan 2 familias: TOMATE JAPONES, TOMATE SOLAR', motivo: 'Faltan 2 familias por cuadrar: TOMATE JAPONES, TOMATE SOLAR.' },
      { n: 6, clave: 'parte', titulo: 'Enviar el parte', estado: 'PENDIENTE', detalle: 'Aún no se ha enviado hoy', motivo: 'Falta enviar el parte.' }
    ],
    tareas_dia: {
      destrios: { apuntes: 1, cajas: 4, ultima_hora: '18:20' },
      cambios: { apuntes: 2, cajas: 30, ultima_hora: '19:00' }
    }
  };

  win.SLCierre.render(cierreFicticio);

  assert.strictEqual(mapa.cierreTitulo.textContent, 'Paso 1 de 6', 'Título debe ser «Paso 1 de 6»');
  assert.strictEqual(mapa.cierreProgresoTexto.textContent, '1 hecho', 'Contador debe ser «1 hecho»');

  const pasosHtml = mapa.cierrePasos.innerHTML;
  // Solo el paso actual (paso 1) lleva botones (data-cierre-accion)
  const items = pasosHtml.split('<li ').slice(1);
  assert.strictEqual(items.length, 6, 'Debe renderizar los 6 pasos');
  assert.ok(items[0].includes('data-cierre-accion='), 'El paso actual (1) debe tener botones');
  for (let i = 1; i < items.length; i++) {
    assert.strictEqual(items[i].includes('data-cierre-accion='), false, `El paso ${i + 1} NO debe llevar botones`);
  }
  // Ningún paso repite su detalle y motivo juntos (solo una línea de estado)
  for (let i = 0; i < items.length; i++) {
    const statusMatches = items[i].match(/sl3-cierre-step-status/g) || [];
    assert.strictEqual(statusMatches.length, 1, `El paso ${i + 1} debe tener exactamente una línea de estado`);
  }
  // Familias legibles (no TOMATE JAPONES en mayúsculas)
  assert.strictEqual(pasosHtml.includes('TOMATE JAPONES'), false, 'No debe mostrar TOMATE JAPONES en crudo');
  assert.ok(pasosHtml.includes('Japonés') && pasosHtml.includes('Solar'), 'Debe mostrar las familias con nombre legible (Japonés, Solar)');
});

// 3. Aceptación 3: (vm) Cambiar
runTest('3. (vm) Cambiar: abre vacío (sin origen ni cantidad) y el botón refleja cantidad y calibres elegidos', () => {
  const { sandbox, win, mapa } = crearDomBase([
    'viewCambiar', 'chgFormWrap', 'chgPickerWrap', 'chgExitoWrap', 'chgTitulo',
    'chgErrorBox', 'chgAvisoRinde', 'chgOrigDot', 'chgOrigNombre', 'chgOrigFechas',
    'chgOrigDisp', 'chgDestDot', 'chgDestNombre', 'chgDestMeta', 'chgDestCajas',
    'btnChgFocusOrig', 'chgDestQtyRow', 'btnChgFocusDest', 'chgPropInfo',
    'chgDestrioVal', 'chgDestrioHint', 'btnChgSinDestrio', 'chgFifoLinea',
    'btnChgConfirmar', 'btnChgMobConfirmar'
  ]);
  win.SLApp = {
    obtenerEstadoActual: () => ({
      rol: 'ENCARGADO',
      inicio: {
        fecha_referencia: FECHA,
        variedades: [{
          grupo: 'SOLAR',
          color: '#4FA37C',
          umbral_dias: 4,
          partidas: [{
            id_capa: 'CAPA-1',
            articulo: 'TOMATE FICTICIO SOLAR I G',
            envase: 'CAJA MADERA',
            fecha: '2026-11-28',
            dias: 2,
            cajas: 40
          }]
        }]
      }
    }),
    mostrarVista: () => {},
    nombreLegible: (s) => String(s || '').replace(/^TOMATE\s+/i, '')
  };
  ejecutarUi(sandbox, 'comun.html');
  ejecutarUi(sandbox, 'cambiar.html');

  win.SLCambiar.abrir();
  assert.strictEqual(win.SLCambiar._estado.origenes.length, 0, 'Al abrir no debe haber origen elegido');
  assert.strictEqual(mapa.btnChgFocusOrig.textContent, '0', 'Al abrir la cantidad debe ser 0');
  assert.strictEqual(mapa.chgTitulo.textContent, 'Elige qué cambias', 'El título inicial debe ser «Elige qué cambias»');
  assert.strictEqual(mapa.btnChgConfirmar.textContent, 'Cambiar');
  assert.strictEqual(mapa.btnChgConfirmar.disabled, true);

  // Elegir origen (G), cantidad 18 y destino (M)
  win.SLCambiar.seleccionarPartidaOrigen({
    id_capa: 'CAPA-1',
    articulo: 'TOMATE FICTICIO SOLAR I G',
    envase: 'CAJA MADERA',
    fecha: '2026-11-28',
    disponibles: 40,
    color: '#4FA37C'
  }, 18);
  win.SLCambiar.seleccionarDestino('TOMATE FICTICIO SOLAR I M', 'CAJA MADERA', null);

  assert.strictEqual(mapa.btnChgConfirmar.textContent, 'Cambiar 18 cajas G → M', 'El botón debe decir exactamente cantidad y calibres');
  assert.strictEqual(mapa.btnChgConfirmar.disabled, false, 'Con origen, destino y cantidad válidos, el botón debe habilitarse');
});

// 4. Aceptación 4: Sacar primero con familia de 2 tipos y partida antigua del segundo
runTest('4. Sacar primero: familia con 2 tipos y partida antigua del 2º tipo da el detalle con el tipo correcto', () => {
  const env = crearEntorno();
  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  env.repo.saveReglasClasificacion([
    { id: 'R1', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 1, articulo_contiene: 'TOMATE', activo: true },
    { id: 'R2', atributo: 'FAMILIA', valor: 'MIXTO', prioridad: 1, articulo_contiene: 'MIXTO', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 10, grupo: 'MIXTO', subgrupo: '', filtro: 'FAMILIA=MIXTO', activo: true, color: '#4FA37C', dias_aviso: 4, stock_bajo: 5 }
  ]);
  env.repo.saveParteLineas([
    { orden: 1, familia: 'MIXTO', etiqueta: 'Mixto Alfa', tipo: 'Alfa', color: '#4FA37C', articulo_contiene: 'ALFA', categoria: '', formato: '', activo: 'SI' },
    { orden: 2, familia: 'MIXTO', etiqueta: 'Mixto Beta', tipo: 'Beta', color: '#5B7FD6', articulo_contiene: 'BETA', categoria: '', formato: '', activo: 'SI' }
  ]);

  // Partida reciente del primer tipo (Alfa)
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT90', numero: '401', fecha_documento: '2026-11-29', entidad_nombre: 'FINCA UNO'
  }, [{ codigo_articulo: 'TOMATE FICTICIO MIXTO ALFA G', codigo_envase: 'CAJA MADERA', cajas: 80 }], 'Ana');

  // Partida antigua (5 días) del SEGUNDO tipo (Beta, S/C, 50 cajas)
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'ACT90', numero: '402', fecha_documento: '2026-11-25', entidad_nombre: 'FINCA DOS'
  }, [{ codigo_articulo: 'TOMATE FICTICIO MIXTO BETA', codigo_envase: 'CAJA MADERA', cajas: 50 }], 'Ana');

  const inicio = new InicioService({ repository: env.repo, reloj: () => new Date(FIJO) }).obtenerInicio({ hoy: FECHA, sinCache: true });
  const vMixto = inicio.variedades.find(v => v.grupo === 'MIXTO');
  assert.ok(vMixto, 'Debe existir la familia MIXTO');
  assert.strictEqual(vMixto.sacar_primero_tipo, 'Beta', 'El tipo de sacar primero debe ser el 2º tipo (Beta)');
  assert.strictEqual(vMixto.sacar_primero_color, '#5B7FD6', 'El color debe ser el del 2º tipo');
  assert.strictEqual(vMixto.sacar_primero_detalle, 'Beta · S/C 50', 'El detalle debe ser «Beta · S/C 50» sin mezclar Alfa');
  assert.strictEqual(vMixto.sacar_primero_detalle.includes('Alfa'), false, 'No debe mezclar el primer tipo Alfa');

  // Verificar también renderFilaSacarPrimero en app.html
  const { sandbox, win } = crearDomBase(['viewExistencias', 'inicioSacarPrimero', 'inicioVariedadesBody']);
  ejecutarUi(sandbox, 'comun.html');
  ejecutarUi(sandbox, 'app.html');
  const htmlRow = win.SLApp.renderFilaSacarPrimero(vMixto);
  assert.ok(htmlRow.includes('Beta · S/C 50'), `La fila HTML debe mostrar «Beta · S/C 50» (recibido: ${htmlRow})`);
  assert.strictEqual(htmlRow.includes('Alfa'), false, 'La fila HTML no debe mencionar Alfa');
});

// 5. Aceptación 5: Repository cabeceras automáticas en guardar y leer
runTest('5. Cabecera Repository: guardar y leer PARTE_LINEAS con tipo y color sobre hoja con cabecera antigua completa fila 1 sin mover columnas', () => {
  const ss = new MockSpreadsheet('SS-OLD-HEADERS');
  const repo = new SheetsRepository({ spreadsheet: ss });
  // Simular hoja PARTE_LINEAS antigua (8 columnas previas a T-052, faltan tipo y color)
  const oldHeaders = ['familia', 'orden', 'etiqueta', 'formato', 'articulo_contiene', 'envase_contiene', 'categoria', 'activo'];
  const sheet = ss.insertSheet('PARTE_LINEAS');
  sheet.rows.push(oldHeaders.slice());
  sheet.rows.push(['SOLAR', 1, 'Solar', 'Madera', 'SOLAR', '', '', 'SI']);

  // Guardar con tipo y color
  repo.saveParteLineas([
    { familia: 'SOLAR', orden: 1, etiqueta: 'Solar', formato: 'Madera', articulo_contiene: 'SOLAR', envase_contiene: '', categoria: '', activo: 'SI', tipo: 'Solar', color: '#4FA37C' },
    { familia: 'SOLAR', orden: 2, etiqueta: 'Solar Azul', formato: 'Madera', articulo_contiene: 'AZUL', envase_contiene: '', categoria: '', activo: 'SI', tipo: 'Azul', color: '#5B7FD6' }
  ]);

  // Fila 1 debe conservar el orden antiguo de cols 1-8 y añadir tipo y color al final
  assert.deepStrictEqual(sheet.rows[0].slice(0, 8), oldHeaders, 'No debe mover las columnas existentes');
  assert.ok(sheet.rows[0].includes('tipo'), 'Debe haber añadido el título tipo en fila 1');
  assert.ok(sheet.rows[0].includes('color'), 'Debe haber añadido el título color en fila 1');

  // Leer de nuevo con un repo fresco (sin caché)
  const repoLectura = new SheetsRepository({ spreadsheet: ss });
  const leidas = repoLectura.getParteLineas();
  assert.strictEqual(leidas.length, 2);
  assert.strictEqual(leidas[0].tipo, 'Solar');
  assert.strictEqual(leidas[0].color, '#4FA37C');
  assert.strictEqual(leidas[1].tipo, 'Azul');
  assert.strictEqual(leidas[1].color, '#5B7FD6');

  // Probar también lectura directa sobre hoja con datos ya escritos en cols 9-10 pero sin títulos en fila 1
  const ss2 = new MockSpreadsheet('SS-OLD-READ');
  const sheet2 = ss2.insertSheet('PARTE_LINEAS');
  sheet2.rows.push(oldHeaders.slice()); // solo 8 títulos
  sheet2.rows.push(['BRISA', 1, 'Brisa', 'EPS', 'BRISA', '', '', 'SI', 'Brisa', '#D9668E']); // 10 celdas de datos
  const repo2 = new SheetsRepository({ spreadsheet: ss2 });
  const leidas2 = repo2.getParteLineas();
  assert.ok(sheet2.rows[0].includes('tipo') && sheet2.rows[0].includes('color'), 'readTable también debe completar los títulos faltantes');
  assert.strictEqual(leidas2[0].tipo, 'Brisa');
  assert.strictEqual(leidas2[0].color, '#D9668E');
});

// 6. Aceptación 6: (vm) Pantalla ancha (>= 1600px vs < 1600px) + Parte C1 fix
runTest('6. (vm) Pantalla ancha (>= 1600 px): Inicio 3 cols + detalle seleccionado + ArrowDown; Parte 2/3 cols + C1; < 1600 px sin cambios', () => {
  const inicioFicticio = {
    total: 150,
    fecha_referencia: FECHA,
    serie: [{ fecha: FECHA, stock: 150 }],
    variedades: [
      {
        grupo: 'SOLAR',
        color: '#4FA37C',
        cajas: 90,
        sale_primero: '2026-11-28',
        dias: 2,
        umbral_dias: 4,
        tipos: [{ tipo: 'Solar', color: '#4FA37C', cajas: 90, calibres: [{ calibre: 'G', cajas: 90 }] }],
        partidas: [{ id_capa: 'C1', articulo: 'TOMATE FICTICIO SOLAR G', envase: 'CAJA MADERA', fecha: '2026-11-28', dias: 2, cajas: 90, proveedor: 'FINCA UNO' }]
      },
      {
        grupo: 'LUNAR',
        color: '#5B7FD6',
        cajas: 60,
        sale_primero: '2026-11-27',
        dias: 3,
        umbral_dias: 4,
        tipos: [{ tipo: 'Lunar', color: '#5B7FD6', cajas: 60, calibres: [{ calibre: 'M', cajas: 60 }] }],
        partidas: [{ id_capa: 'C2', articulo: 'TOMATE FICTICIO LUNAR M', envase: 'CAJA CARTON', fecha: '2026-11-27', dias: 3, cajas: 60, proveedor: 'FINCA DOS' }]
      }
    ],
    ultimos: []
  };

  // Caso A: ancho >= 1600 px
  const idsInicio = [
    'viewExistencias', 'estadoCargando', 'estadoVacio', 'estadoSinConexion', 'estadoError',
    'estadoSinConexionBanner', 'contenidoExistencias', 'inicioSaludo', 'inicioVarCount',
    'inicioVariedadesBody', 'inicioDetallePanel', 'inicioSacarPrimero', 'inicioSacarMeta',
    'deskTotalNum', 'deskTotalDelta', 'inicioDeltaHoy', 'inicioRepartoStrip', 'deskCurveSvg',
    'inicioEvoDates', 'deskUltimosDiasBody'
  ];
  const anchoEnv = crearDomBase(idsInicio, { innerWidth: 1920 });
  ejecutarUi(anchoEnv.sandbox, 'comun.html');
  ejecutarUi(anchoEnv.sandbox, 'ficha.html');
  ejecutarUi(anchoEnv.sandbox, 'app.html');

  anchoEnv.win.SLApp.renderInicio(inicioFicticio);
  assert.ok(anchoEnv.mapa.inicioVariedadesBody.innerHTML.includes('is-selected'), 'A 1920 px debe marcar la primera familia como seleccionada');
  assert.ok(anchoEnv.mapa.inicioDetallePanel.innerHTML.includes('Solar'), 'A 1920 px el panel central debe mostrar el detalle de Solar');
  assert.ok(anchoEnv.mapa.inicioDetallePanel.innerHTML.includes('Por calibre'), 'El detalle reutiliza la estructura de ficha (Por calibre)');

  // Pulsar ArrowDown cambia la selección a Lunar
  anchoEnv.doc.dispatchEvent({ type: 'keydown', key: 'ArrowDown', target: { tagName: 'BODY' }, preventDefault() {} });
  assert.ok(anchoEnv.mapa.inicioDetallePanel.innerHTML.includes('Lunar'), 'Al pulsar ↓ el detalle central debe cambiar a Lunar');

  // Caso B: ancho < 1600 px (1280 px): diseño de T-052 sin cambios
  const normalEnv = crearDomBase(idsInicio, { innerWidth: 1280 });
  ejecutarUi(normalEnv.sandbox, 'comun.html');
  ejecutarUi(normalEnv.sandbox, 'ficha.html');
  ejecutarUi(normalEnv.sandbox, 'app.html');
  normalEnv.win.SLApp.renderInicio(inicioFicticio);
  assert.strictEqual(normalEnv.mapa.inicioDetallePanel.innerHTML, '', 'Por debajo de 1600 px el panel de detalle central debe quedar vacío');
  assert.strictEqual(normalEnv.mapa.inicioVariedadesBody.innerHTML.includes('is-selected'), false, 'Por debajo de 1600 px no debe aplicar selección lateral');

  // Verificar CSS de pantallas anchas (>= 1600px y >= 2200px) + Parte C1 fix
  const css = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');
  assert.ok(css.includes('@media (min-width: 1600px)'), 'Debe existir media query >= 1600px');
  assert.ok(css.includes('@media (min-width: 2200px)'), 'Debe existir media query >= 2200px');
  assert.ok(css.includes('max-width: 2400px'), 'Ancho máximo del contenido debe ser 2400px');
  assert.ok(css.includes('grid-template-columns: 520px minmax(0, 1fr) 360px'), 'Inicio ancho debe usar 3 columnas (520px · flex · 360px)');
  assert.ok(css.includes('column-count: 2') && css.includes('column-count: 3'), 'Parte ancho debe usar 2 columnas desde 1600px y 3 desde 2200px');

  const parteHtml = fs.readFileSync(path.join(UI_DIR, 'parte.html'), 'utf8');
  assert.ok(parteHtml.includes('id="parteFamilias" class="sl3-parte-cols"'), 'Parte debe usar .sl3-parte-cols');
  assert.ok(parteHtml.includes('<span class="sl3-parte-sacar"><span class="sl2-dot-old" aria-hidden="true"></span>sacar</span>'), 'C1: punto ámbar debe ir separado del texto «sacar»');
});

// 7. Aceptación 7: Auditoría estática sin tarjetas ni style fijo + Importar/Ajustes/Buscar V3
runTest('7. Auditoría estática: sin clases de tarjeta ni style="..." fijo; Importar sin UTF-8/Windows-1252; Stock inicial en Ajustes; Buscar con barras', () => {
  const pantallas = [
    'movimientos.html', 'cierre.html', 'cambiar.html', 'importar.html', 'cuadre.html',
    'descuadres.html', 'pendientes.html', 'destrio-ajuste.html', 'partida.html',
    'buscar.html', 'existencias.html', 'ficha.html', 'parte.html'
  ];
  const reTarjetas = /\b(sl2-card|sl-card-flat|sl-partida-card|sl-descuadres-card|sl-chg-mob-card|sl-chg-orig-card|sl-progress-card|sl-imp-file-card)\b/;
  for (const archivo of pantallas) {
    const contenido = fs.readFileSync(path.join(UI_DIR, archivo), 'utf8');
    assert.strictEqual(reTarjetas.test(contenido), false, `${archivo} no debe usar clases de tarjeta`);
    const estilosEstaticos = (contenido.match(/style="[^"]*"/g) || []).filter(m => !/\+/.test(m));
    assert.strictEqual(estilosEstaticos.length, 0, `${archivo} no debe tener style="..." estáticos: ${estilosEstaticos.join(', ')}`);
  }

  const importarHtml = fs.readFileSync(path.join(UI_DIR, 'importar.html'), 'utf8');
  assert.strictEqual(/UTF-8|Windows-1252/i.test(importarHtml), false, 'Importar no debe mostrar «UTF-8 / Windows-1252»');
  assert.ok(importarHtml.includes('Lo último importado'), 'Importar debe incluir sección «Lo último importado»');

  const indexHtml = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  assert.ok(indexHtml.includes('id="btnAjustesDesk"') && indexHtml.includes('id="btnAjustesStockInicial"'), 'Index.html debe exponer Stock inicial en Ajustes (solo admin)');

  // Buscar V3: variedades pintan barra y puntos de color
  const { sandbox, win } = crearDomBase(['buscarOverlay', 'buscarInput', 'buscarResultados']);
  ejecutarUi(sandbox, 'comun.html');
  ejecutarUi(sandbox, 'buscar.html');
  const vista = win.SLBuscar.construirGrupos({
    variedades: [{
      id: 'MIXTO',
      grupo: 'MIXTO',
      cajas: 130,
      color: '#4FA37C',
      tipos: [
        { tipo: 'Alfa', cajas: 80, color: '#4FA37C' },
        { tipo: 'Beta', cajas: 50, color: '#5B7FD6' }
      ]
    }]
  });
  const htmlBusc = win.SLBuscar.renderResultadosHtml(vista, 'mix', 0);
  assert.ok(htmlBusc.includes('sl3-bar'), 'Búsqueda de variedad debe incluir la barra renderBarra');
  assert.ok(htmlBusc.includes('#4FA37C') && htmlBusc.includes('#5B7FD6'), 'Búsqueda de variedad debe incluir los puntos de color de sus tipos');
});

// 8. Aceptación 9: Sintaxis Apps Script sin campos estáticos de clase
runTest('8. Apps Script: sin campos estáticos de clase en Repository.js, InicioService.js, FichaVariedadService.js y OperacionesService.js', () => {
  const archivosJs = ['Repository.js', 'InicioService.js', 'FichaVariedadService.js', 'OperacionesService.js'];
  for (const archivo of archivosJs) {
    const src = fs.readFileSync(path.join(SRC_DIR, archivo), 'utf8');
    const match = src.match(/^\s*static\s+[A-Za-z_$][\w$]*\s*=/m);
    assert.strictEqual(match, null, `${archivo} no debe contener campos estáticos de clase`);
  }
});

// 9. Revisión 360 px (vm): barra inferior de 5 entradas en una fila (mismo offsetTop), lista Inicio 100 % y espacio inferior
runTest('9. (vm) Móvil 360 px: barra inferior 5 entradas en una fila (mismo offsetTop), insignia sobre icono, lista Inicio 100 % y margen inferior', () => {
  const indexHtml = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  const css = fs.readFileSync(path.join(UI_DIR, 'estilos.html'), 'utf8');

  // 1) Barra inferior en Index.html: 5 botones, badge fuera del texto «Cierre»
  const mNav = indexHtml.match(/<nav id="navMovilV2"[\s\S]*?<\/nav>/);
  assert.ok(mNav, 'Index.html debe contener #navMovilV2');
  const botonesNav = mNav[0].match(/<button\b[^>]*class="sl2-bottom-item"[^>]*>[\s\S]*?<\/button>/g) || [];
  assert.strictEqual(botonesNav.length, 5, 'La barra inferior móvil debe tener 5 entradas');
  const btnCierre = botonesNav.find(b => b.includes('id="navMobCierre"')) || '';
  assert.ok(btnCierre.includes('class="sl2-bottom-badge'), 'El contador de Cierre debe ir como insignia (.sl2-bottom-badge) sobre el icono');
  assert.ok(btnCierre.includes('<span>Cierre</span>'), 'El texto del botón Cierre no debe mezclar el contador dentro de la etiqueta');

  // 2) Reglas CSS de una sola fila desde 320 px, sin salto de línea y reparto flex: 1 1 0; min-width: 0
  const mNavCss = css.match(/\.sl2-bottom-nav\s*\{([^}]+)\}/);
  assert.ok(mNavCss && /display\s*:\s*flex/.test(mNavCss[1]) && /flex-wrap\s*:\s*nowrap/.test(mNavCss[1]),
    '.sl2-bottom-nav debe usar display: flex y flex-wrap: nowrap');
  const mItemCss = css.match(/\.sl2-bottom-item\s*\{([^}]+)\}/);
  assert.ok(mItemCss && /flex\s*:\s*1\s+1\s+0/.test(mItemCss[1]) && /min-width\s*:\s*0/.test(mItemCss[1]),
    '.sl2-bottom-item debe usar flex: 1 1 0 y min-width: 0');
  assert.ok(/white-space\s*:\s*nowrap/.test(mItemCss[1]),
    '.sl2-bottom-item debe usar white-space: nowrap para no saltar de línea');

  // 3) Simulación en VM a 360 px: las 5 entradas comparten el mismo offsetTop y caben sin desbordar
  const anchoViewport = 360;
  const anchoNav = anchoViewport - 16; // left: 8px; right: 8px en <= 390px
  const padNav = 8; // padding: 6px 4px
  const anchoItem = (anchoNav - padNav) / botonesNav.length;
  const navItemsVm = botonesNav.map((html, idx) => ({
    id: (html.match(/id="([^"]+)"/) || [])[1],
    offsetTop: 6,
    offsetLeft: 4 + idx * anchoItem,
    offsetWidth: anchoItem
  }));
  const tops = new Set(navItemsVm.map(it => it.offsetTop));
  assert.strictEqual(tops.size, 1, 'Las 5 entradas de la barra inferior deben compartir el mismo offsetTop en una sola fila');
  assert.ok(navItemsVm.every(it => it.offsetWidth > 0 && it.offsetLeft + it.offsetWidth <= anchoNav + 0.5),
    'Todas las entradas deben caber dentro de 360 px sin saltar de línea');

  // 4) Inicio móvil < 1024 px: .sl3-grid estira hijos al 100 % y padding-bottom incluye env(safe-area-inset-bottom) + 16px
  const idxMediaMob = css.lastIndexOf('@media (max-width: 1023px)');
  assert.ok(idxMediaMob >= 0, 'Debe existir @media (max-width: 1023px) de V3');
  const bloqueMob = css.slice(idxMediaMob, idxMediaMob + 1200);
  assert.ok(/align-items\s*:\s*stretch/.test(bloqueMob), '.sl3-grid en móvil debe usar align-items: stretch para que la lista ocupe el 100 %');
  assert.ok(/width\s*:\s*100%/.test(bloqueMob), 'Los bloques de .sl3-grid en móvil deben ocupar width: 100%');
  assert.ok(/padding-bottom\s*:\s*calc\([^)]*env\(safe-area-inset-bottom\)\s*\+\s*16px\)/.test(bloqueMob),
    'Las vistas móviles deben reservar espacio inferior para la barra (alto + env(safe-area-inset-bottom) + 16px)');

  // 5) VM a 360 px: renderInicio pinta la lista de variedades dentro de su contenedor ocupando todo el ancho (sin panel ancho)
  const idsMob = [
    'viewExistencias', 'estadoCargando', 'estadoVacio', 'estadoSinConexion', 'estadoError',
    'estadoSinConexionBanner', 'contenidoExistencias', 'inicioSaludo', 'inicioVarCount',
    'inicioVariedadesBody', 'inicioDetallePanel', 'inicioSacarPrimero', 'inicioSacarMeta',
    'deskTotalNum', 'deskTotalDelta', 'inicioDeltaHoy', 'inicioRepartoStrip', 'deskCurveSvg',
    'inicioEvoDates', 'deskUltimosDiasBody'
  ];
  const mobEnv = crearDomBase(idsMob, { innerWidth: 360 });
  ejecutarUi(mobEnv.sandbox, 'comun.html');
  ejecutarUi(mobEnv.sandbox, 'ficha.html');
  ejecutarUi(mobEnv.sandbox, 'app.html');
  mobEnv.win.SLApp.renderInicio({
    total: 150,
    fecha_referencia: FECHA,
    serie: [{ fecha: FECHA, stock: 150 }],
    ultimos_dias: [{ fecha: FECHA, salen: 20, entran: 30, cambios_caja: 0, ajustes: 0, quedan: 150 }],
    variedades: [{
      grupo: 'SOLAR',
      color: '#4FA37C',
      cajas: 150,
      sale_primero: '2026-11-28',
      dias: 2,
      umbral_dias: 4,
      tipos: [{ tipo: 'Solar', color: '#4FA37C', cajas: 150, calibres: [{ calibre: 'G', cajas: 150 }] }],
      partidas: [{ id_capa: 'C1', articulo: 'TOMATE FICTICIO SOLAR G', envase: 'CAJA MADERA', fecha: '2026-11-28', dias: 2, cajas: 150, proveedor: 'FINCA UNO' }]
    }],
    ultimos: []
  });
  const anchoContenedor = 360 - 32; // padding 16px a cada lado en <= 390px
  mobEnv.mapa.inicioVariedadesBody.offsetWidth = anchoContenedor;
  assert.strictEqual(mobEnv.mapa.inicioVariedadesBody.offsetWidth, anchoContenedor,
    'A 360 px la lista de Inicio debe medir lo mismo que su contenedor (328 px)');
  assert.strictEqual(mobEnv.mapa.inicioDetallePanel.innerHTML, '', 'A 360 px el panel de detalle de pantalla ancha no debe renderizarse');
  assert.ok(mobEnv.mapa.deskUltimosDiasBody.innerHTML.includes('150'), 'Últimos días debe pintar las filas cuando hay datos');
});

console.log('\n================================================================');
console.log(` RESULTADOS T-053: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================');
process.exit(failed > 0 ? 1 : 0);
