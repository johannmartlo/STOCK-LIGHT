/**
 * STOCK-LIGHT — Suite de pruebas T-051:
 * Estilo V2 en Inicio, Parte, Movimientos y navegación, más 7 arreglos de la ficha.
 *
 * Datos 100 % inventados (D-015). Ejecutable: node test/t051_v2_pantallas.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { FichaVariedadService, FICHA_ESQUEMA } = require('../src/FichaVariedadService');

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

function fechaOffset(offset) {
  const date = new Date(Date.UTC(2026, 10, 30 + offset));
  return date.toISOString().slice(0, 10);
}

function crearEntornoFicha(capitas, movimientos = [], transacciones = [], opciones = {}) {
  const grupo = opciones.grupo || 'Tomate Brisa Ficticio';
  const capas = capitas.map((c, i) => ({
    id_capa: c.id || `CAPA-T051-${i}`,
    id_movimiento_entrada: c.movId || '',
    codigo_articulo: c.articulo || 'TOMATE BRISA FICTICIO I G',
    codigo_envase: c.envase || 'CAJA FICTICIA 40X30',
    cajas_restantes: c.cajas,
    cajas_iniciales: c.cajas,
    fecha_capa: c.fecha,
    estado_capa: 'ACTIVA',
    proveedor: c.proveedor || 'FINCA VERDE FICTICIA SL',
    origen_dato: c.origenDato || '',
    documento_ref: c.documentoRef || ''
  }));
  const repo = {
    getDatosVersion: () => String(opciones.version || 'v51'),
    preloadTables() {},
    getCapasFifo: () => capas,
    getMovimientos: () => movimientos,
    getReprocesos: () => opciones.reprocesos || [],
    getReprocesoLineas: () => opciones.reprocesoLineas || [],
    getStockActual: () => [{
      codigo_articulo: 'TOMATE BRISA FICTICIO I G',
      codigo_envase: 'CAJA FICTICIA 40X30',
      cajas_actuales: capas.reduce((s, c) => s + Number(c.cajas_restantes || 0), 0)
    }],
    getConsumosFifo: () => [],
    getDocumentos: () => [],
    getMaestro: () => [],
    getUsuarios: () => []
  };
  const resumenVariedad = {
    grupo,
    color: '#60A5FA',
    cajas: capas.reduce((s, c) => s + Number(c.cajas_restantes || 0), 0),
    partidas: capas.map(c => ({
      id_capa: c.id_capa,
      fecha: c.fecha_capa,
      articulo: c.codigo_articulo,
      envase: c.codigo_envase,
      cajas: c.cajas_restantes,
      proveedor: c.proveedor,
      dias: Math.max(0, Math.round((Date.parse('2026-11-30T12:00:00Z') - Date.parse(`${c.fecha_capa}T12:00:00Z`)) / 86400000))
    }))
  };
  const inicioService = {
    obtenerInicio: () => ({
      variedades: [resumenVariedad],
      ultimo_movimiento_hora: '2026-11-30T09:54:00.000Z'
    })
  };
  const catalogoService = { clasificar: () => ({ cajones: { COMERCIAL: { grupo } } }) };
  const operacionesService = {
    _cacheVariedad: new Map(),
    _cargarHistorial_: () => ({
      movimientos, capas, consumos: [], documentos: [], maestro: [], usuarios: [],
      reprocesos: opciones.reprocesos || [],
      lineas: opciones.reprocesoLineas || [],
      config: {}
    }),
    _construirTransacciones_: () => transacciones
  };
  return {
    repo,
    service: new FichaVariedadService({
      repository: repo,
      inicioService,
      operacionesService,
      catalogoService,
      cacheService: opciones.cacheService || null,
      reloj: () => '2026-11-30T09:54:00.000Z'
    })
  };
}

function extraerScript(nombreUi) {
  const html = fs.readFileSync(path.join(UI_DIR, nombreUi), 'utf8');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], `${nombreUi} debe contener <script>`);
  return m[1];
}

console.log('================================================================');
console.log(' TEST SUITE T-051 — ESTILO V2 Y 7 ARREGLOS DE LA FICHA');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// Aceptación 1: Invariantes (30 semillas) — Cambios y Ajustes separados (E5)
// ---------------------------------------------------------------------------
prueba('1. Invariantes (30 semillas): ultimos_dias encadena con cambios+ajustes, quedan(hoy)=total y Cambios no incluye ajustes', () => {
  for (let seed = 1; seed <= 30; seed++) {
    let n = seed * 7919;
    const rand = max => { n = (n * 48271) % 2147483647; return n % max; };
    let saldo = 40 + rand(30);
    const movimientos = [];
    const esperadoAjustesPorDia = new Map();
    const esperadoCambiosPorDia = new Map();

    for (let d = -6; d <= 0; d++) {
      const f = fechaOffset(d);
      const entran = 2 + rand(8);
      const salen = rand(Math.min(saldo + entran, 7));
      const cambioNeto = rand(5) - 2; // reproceso / cambio de caja
      const recuento = rand(5) - 2;   // ajuste recuento
      const destrio = rand(3);        // ajuste destrío negativo
      let anulRec = 0;

      movimientos.push({
        id_movimiento: `M-${seed}-${d}-E`,
        tipo_movimiento: 'ENTRADA',
        signo: 1,
        cajas: entran,
        estado: 'CONFIRMADO',
        fecha_negocio: f,
        fecha_hora: `${f}T08:00:00.000Z`,
        codigo_articulo: 'TOMATE BRISA FICTICIO I G',
        codigo_envase: 'CAJA FICTICIA 40X30'
      });
      if (salen > 0) {
        movimientos.push({
          id_movimiento: `M-${seed}-${d}-S`,
          tipo_movimiento: 'SALIDA',
          signo: -1,
          cajas: salen,
          estado: 'CONFIRMADO',
          fecha_negocio: f,
          fecha_hora: `${f}T09:00:00.000Z`,
          codigo_articulo: 'TOMATE BRISA FICTICIO I G',
          codigo_envase: 'CAJA FICTICIA 40X30'
        });
      }
      if (cambioNeto !== 0) {
        movimientos.push({
          id_movimiento: `M-${seed}-${d}-REP`,
          tipo_movimiento: 'AJUSTE',
          motivo_ajuste: 'REPROCESO',
          origen_dato: 'REPROCESO',
          id_documento_ref: `REPROCESO:REP-${seed}-${d}`,
          signo: Math.sign(cambioNeto),
          cajas: Math.abs(cambioNeto),
          estado: 'CONFIRMADO',
          fecha_negocio: f,
          fecha_hora: `${f}T10:00:00.000Z`,
          codigo_articulo: 'TOMATE BRISA FICTICIO I G',
          codigo_envase: 'CAJA FICTICIA 40X30'
        });
      }
      if (recuento !== 0) {
        movimientos.push({
          id_movimiento: `M-${seed}-${d}-REC`,
          tipo_movimiento: 'AJUSTE',
          motivo_ajuste: 'RECUENTO',
          signo: Math.sign(recuento),
          cajas: Math.abs(recuento),
          estado: 'CONFIRMADO',
          fecha_negocio: f,
          fecha_hora: `${f}T11:00:00.000Z`,
          codigo_articulo: 'TOMATE BRISA FICTICIO I G',
          codigo_envase: 'CAJA FICTICIA 40X30'
        });
        if (rand(3) === 0) {
          anulRec = -recuento;
          movimientos.push({
            id_movimiento: `M-${seed}-${d}-ANUL`,
            tipo_movimiento: 'ANULACION',
            id_movimiento_ref: `M-${seed}-${d}-REC`,
            signo: Math.sign(anulRec),
            cajas: Math.abs(anulRec),
            estado: 'CONFIRMADO',
            fecha_negocio: f,
            fecha_hora: `${f}T11:30:00.000Z`,
            codigo_articulo: 'TOMATE BRISA FICTICIO I G',
            codigo_envase: 'CAJA FICTICIA 40X30'
          });
        }
      }
      if (destrio > 0) {
        movimientos.push({
          id_movimiento: `M-${seed}-${d}-DES`,
          tipo_movimiento: 'AJUSTE',
          motivo_ajuste: 'DESTRIO',
          signo: -1,
          cajas: destrio,
          estado: 'CONFIRMADO',
          fecha_negocio: f,
          fecha_hora: `${f}T12:00:00.000Z`,
          codigo_articulo: 'TOMATE BRISA FICTICIO I G',
          codigo_envase: 'CAJA FICTICIA 40X30'
        });
      }
      // Stock inicial no debe contar en ajustes ni en cambios
      if (d === -6) {
        movimientos.push({
          id_movimiento: `M-${seed}-SI`,
          tipo_movimiento: 'AJUSTE',
          motivo_ajuste: 'STOCK_INICIAL',
          origen_dato: 'STOCK_INICIAL',
          signo: 1,
          cajas: 20,
          estado: 'CONFIRMADO',
          fecha_negocio: f,
          fecha_hora: `${f}T07:00:00.000Z`,
          codigo_articulo: 'TOMATE BRISA FICTICIO I G',
          codigo_envase: 'CAJA FICTICIA 40X30'
        });
      }

      const ajustesDia = recuento + anulRec - destrio;
      esperadoAjustesPorDia.set(f, ajustesDia);
      esperadoCambiosPorDia.set(f, cambioNeto);
      saldo += entran - salen + cambioNeto + ajustesDia;
    }

    const { service } = crearEntornoFicha(
      [{ fecha: fechaOffset(-3), cajas: Math.max(1, saldo) }],
      movimientos,
      [],
      { version: `seed-${seed}` }
    );
    const ficha = service.obtenerFichaVariedad('Tomate Brisa Ficticio', { hoy: '2026-11-30', sinCache: true });

    assert.strictEqual(ficha.ultimos_dias[0].quedan, ficha.total, `quedan(hoy)=total seed ${seed}`);
    for (let i = 0; i < ficha.ultimos_dias.length; i++) {
      const fila = ficha.ultimos_dias[i];
      assert.strictEqual(fila.ajustes, esperadoAjustesPorDia.get(fila.fecha), `ajustes seed ${seed} ${fila.fecha}`);
      assert.strictEqual(fila.cambios, esperadoCambiosPorDia.get(fila.fecha), `cambios sin ajustes seed ${seed} ${fila.fecha}`);
      if (i < ficha.ultimos_dias.length - 1) {
        const ayer = ficha.ultimos_dias[i + 1];
        assert.strictEqual(
          fila.quedan,
          ayer.quedan + fila.entran - fila.salen + fila.cambios + fila.ajustes,
          `encadenamiento seed ${seed} ${fila.fecha}`
        );
      }
    }
  }
});

// ---------------------------------------------------------------------------
// Aceptación 2: Anulación de recuento de -34 → +34, cambio sin número, E6 y E7
// ---------------------------------------------------------------------------
prueba('2. Anulación de recuento de −34 → «Anulación de recuento · <calibre>» con +34; cambio sin número; proveedor legible y Hoy para 0 días', () => {
  const movimientos = [
    {
      id_movimiento: 'MOV-REC-34',
      tipo_movimiento: 'AJUSTE',
      motivo_ajuste: 'RECUENTO',
      signo: -1,
      cajas: 34,
      estado: 'CONFIRMADO',
      fecha_negocio: '2026-11-30',
      fecha_hora: '2026-11-30T08:00:00.000Z',
      codigo_articulo: 'TOMATE BRISA FICTICIO I',
      codigo_envase: 'CAJA FICTICIA 40X30'
    },
    {
      id_movimiento: 'MOV-ANUL-34',
      tipo_movimiento: 'ANULACION',
      id_movimiento_ref: 'MOV-REC-34',
      signo: 1,
      cajas: 34,
      estado: 'CONFIRMADO',
      fecha_negocio: '2026-11-30',
      fecha_hora: '2026-11-30T09:00:00.000Z',
      codigo_articulo: 'TOMATE BRISA FICTICIO I',
      codigo_envase: 'CAJA FICTICIA 40X30'
    }
  ];
  const reprocesos = [
    { id_reproceso: 'REP-18', fecha: '2026-11-30', fecha_hora: '2026-11-30T09:15:00.000Z', total_retirado: 18, total_destinos: 18 }
  ];
  const reprocesoLineas = [
    { id_reproceso: 'REP-18', tipo: 'ORIGEN', codigo_articulo: 'TOMATE BRISA FICTICIO I G', codigo_envase: 'CAJA FICTICIA 40X30', cajas: 18 },
    { id_reproceso: 'REP-18', tipo: 'DESTINO', codigo_articulo: 'TOMATE BRISA FICTICIO I M', codigo_envase: 'CAJA FICTICIA 40X30', cajas: 18 }
  ];
  const transacciones = [
    {
      id: 'MOV-ANUL-34',
      tipo: 'anulacion',
      texto: 'Anulación de ajuste · Ajuste · TOMATE BRISA FICTICIO I CAJA FICTICIA 40X30',
      detalle: 'Recuento · Admin',
      cajas: 0,
      variedad: 'Tomate Brisa Ficticio',
      variedades: ['Tomate Brisa Ficticio'],
      fecha_negocio: '2026-11-30',
      fecha_hora: '2026-11-30T09:00:00.000Z',
      anula_id: 'MOV-REC-34',
      _mov_ids: ['MOV-ANUL-34']
    },
    {
      id: 'REP-18',
      _rep_id: 'REP-18',
      tipo: 'cambio',
      texto: '18 TOMATE BRISA FICTICIO I G CAJA FICTICIA 40X30 → 18 TOMATE BRISA FICTICIO I M CAJA FICTICIA 40X30',
      detalle: '',
      cajas: 0,
      variedad: 'Tomate Brisa Ficticio',
      variedades: ['Tomate Brisa Ficticio'],
      fecha_negocio: '2026-11-30',
      fecha_hora: '2026-11-30T09:15:00.000Z',
      _mov_ids: []
    }
  ];

  const { service } = crearEntornoFicha(
    [{ fecha: '2026-11-30', cajas: 50, proveedor: 'FINCA VERDE FICTICIA SL' }],
    movimientos,
    transacciones,
    { reprocesos, reprocesoLineas }
  );
  const ficha = service.obtenerFichaVariedad('Tomate Brisa Ficticio', { hoy: '2026-11-30', sinCache: true });

  const movAnul = ficha.movimientos.find(m => m.tipo === 'anulacion');
  assert.ok(movAnul, 'Debe existir movimiento de anulación');
  assert.strictEqual(movAnul.nombre, 'Anulación de recuento');
  assert.strictEqual(movAnul.calibre, 'S/C');
  assert.strictEqual(movAnul.cajas, 34);

  const movCambio = ficha.movimientos.find(m => m.tipo === 'cambio');
  assert.ok(movCambio, 'Debe existir movimiento de cambio');
  assert.strictEqual(movCambio.nombre, 'Cambio G → M');
  assert.ok(!/\d/.test(movCambio.nombre), 'El nombre del cambio no debe llevar número');
  assert.strictEqual(movCambio.cajas, 18);

  // E6: proveedor legible en partidas_por_dia
  assert.strictEqual(ficha.partidas_por_dia[0].origen, 'Finca Verde Ficticia SL');
  // E7: partida de hoy (0 días)
  assert.strictEqual(ficha.partidas_por_dia[0].dias, 0);
});

// ---------------------------------------------------------------------------
// Aceptación 3: Clave de caché empieza por FICHA_ESQUEMA y cambia al subirla
// ---------------------------------------------------------------------------
prueba('3. La clave de caché de la ficha empieza por FICHA_ESQUEMA y otro valor no reutiliza la entrada', () => {
  assert.ok(typeof FICHA_ESQUEMA === 'string' && FICHA_ESQUEMA.length > 0, 'FICHA_ESQUEMA debe ser una constante no vacía');
  const store = new Map();
  const clavesEscritas = [];
  const cacheService = {
    get: k => (store.has(k) ? store.get(k) : null),
    put: (k, v) => { clavesEscritas.push(k); store.set(k, v); }
  };

  let llamadasInicio = 0;
  const { service } = crearEntornoFicha([{ fecha: '2026-11-29', cajas: 15 }], [], [], { cacheService });
  const origObtener = service.inicioService.obtenerInicio;
  service.inicioService.obtenerInicio = (...args) => {
    llamadasInicio++;
    return origObtener(...args);
  };

  service.obtenerFichaVariedad('Tomate Brisa Ficticio', { hoy: '2026-11-30' });
  assert.strictEqual(llamadasInicio, 1);
  assert.ok(clavesEscritas.length >= 1, 'Debe haber escrito en caché');
  assert.ok(clavesEscritas[0].startsWith(`${FICHA_ESQUEMA}:`), `Clave debe empezar por ${FICHA_ESQUEMA}: (obtenido: ${clavesEscritas[0]})`);

  // Mismo esquema reutiliza caché
  service.obtenerFichaVariedad('Tomate Brisa Ficticio', { hoy: '2026-11-30' });
  assert.strictEqual(llamadasInicio, 1, 'Con mismo FICHA_ESQUEMA debe reutilizar caché');

  // Otro valor de esquema NO reutiliza la entrada guardada
  service.obtenerFichaVariedad('Tomate Brisa Ficticio', { hoy: '2026-11-30', esquema: `${FICHA_ESQUEMA}_nuevo` });
  assert.strictEqual(llamadasInicio, 2, 'Con otro esquema no debe reutilizar la entrada vieja');
  assert.ok(clavesEscritas[clavesEscritas.length - 1].startsWith(`${FICHA_ESQUEMA}_nuevo:`));
});

// ---------------------------------------------------------------------------
// Aceptación 4: Render en vm de comun + ficha + movimientos + parte + inicio
// ---------------------------------------------------------------------------
prueba('4. VM: Movimientos, Parte y Sacar primero llevan .txt-corte, «−» para negativos, «—» para cero, y Movimientos usa la misma función de fila que la ficha', () => {
  const nodos = new Map();
  const crearNodo = id => ({
    id,
    innerHTML: '',
    textContent: '',
    style: { setProperty() {} },
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    setAttribute() {},
    removeAttribute() {},
    addEventListener() {},
    querySelectorAll: () => []
  });
  const doc = {
    readyState: 'loading',
    body: { classList: { toggle() {}, contains() { return false; } } },
    documentElement: { scrollHeight: 0 },
    getElementById(id) {
      if (!nodos.has(id)) nodos.set(id, crearNodo(id));
      return nodos.get(id);
    },
    querySelector: () => null,
    querySelectorAll: () => [],
    addEventListener() {}
  };
  const win = {
    innerWidth: 390,
    matchMedia: () => ({ matches: true }),
    performance: { now: () => 0 },
    requestAnimationFrame: fn => fn(999),
    addEventListener() {}
  };
  const sandbox = {
    window: win,
    document: doc,
    navigator: { onLine: true },
    performance: win.performance,
    requestAnimationFrame: win.requestAnimationFrame,
    setTimeout,
    clearTimeout,
    Date, Math, Number, String, Object, Array, Set, Map, JSON, Promise, console
  };
  vm.createContext(sandbox);
  vm.runInContext(extraerScript('comun.html'), sandbox);
  vm.runInContext(extraerScript('ficha.html'), sandbox);
  vm.runInContext(extraerScript('movimientos.html'), sandbox);
  vm.runInContext(extraerScript('parte.html'), sandbox);
  vm.runInContext(extraerScript('app.html'), sandbox);

  assert.strictEqual(
    win.SLMov.renderFilaMovimiento,
    win.SLFicha.renderFilaMovimiento,
    'Movimientos y Ficha deben usar exactamente la misma función renderFilaMovimiento de comun.html'
  );
  assert.strictEqual(win.SLFicha.txtDias(0), 'Hoy', '0 días debe mostrar «Hoy»');

  const nombre80 = 'Tomate Ficticio Variedad Extra Larga ' + 'X'.repeat(50);
  assert.ok(nombre80.length >= 80);

  // Movimientos: nombre largo + negativo + cero
  const htmlMovNeg = win.SLMov.renderItem({
    id: 'MOV-NEG', tipo: 'salida', texto: nombre80, detalle: 'V/1', cajas: -12, fecha_hora: '2026-11-30T10:00:00.000Z'
  });
  const htmlMovCero = win.SLMov.renderItem({
    id: 'MOV-0', tipo: 'ajuste', texto: nombre80, detalle: 'Ajuste', cajas: 0, fecha_hora: '2026-11-30T10:05:00.000Z'
  });
  assert.ok(htmlMovNeg.includes('txt-corte'), 'Fila Movimientos debe llevar txt-corte');
  assert.ok(htmlMovNeg.includes('−12'), 'Movimientos debe usar «−» (U+2212) para negativos');
  assert.ok(!htmlMovNeg.includes('>-12<'), 'Movimientos no debe usar guion ASCII «-» para negativos');
  assert.ok(htmlMovCero.includes('>—<'), 'Movimientos debe pintar «—» para cero');

  // Parte: nombre largo + negativo + cero
  const htmlParteNeg = win.SLParte.renderLineaParte({ etiqueta: nombre80, formato: 'Cat. I', cajas: -5 }, { esAntigua: true });
  const htmlParteCero = win.SLParte.renderLineaParte({ etiqueta: nombre80, formato: 'Cat. II', cajas: 0 });
  assert.ok(htmlParteNeg.includes('txt-corte'), 'Línea del Parte debe llevar txt-corte');
  assert.ok(htmlParteNeg.includes('sl2-dot-old'), 'Línea antigua del Parte debe llevar punto ámbar');
  assert.ok(htmlParteNeg.includes('−5'), 'Parte debe usar «−» (U+2212) para negativos');
  assert.ok(!htmlParteNeg.includes('>-5<'), 'Parte no debe usar «-» ASCII');
  assert.ok(htmlParteCero.includes('>—<'), 'Parte debe pintar «—» para cero');

  // Sacar primero de Inicio: nombre largo + negativo + cero
  const htmlSacarNeg = win.SLApp.renderFilaSacarPrimero({
    grupo: nombre80, color: '#60A5FA', cajas: -7, dias: 5, sale_primero: '2026-11-25',
    partidas: [{ articulo: 'TOMATE FICTICIO I GG', cajas: 10, dias: 5 }]
  });
  const htmlSacarCero = win.SLApp.renderFilaSacarPrimero({
    grupo: nombre80, color: '#60A5FA', cajas: 0, dias: 0, sale_primero: '', partidas: []
  });
  assert.ok(htmlSacarNeg.includes('txt-corte'), 'Fila Sacar primero debe llevar txt-corte');
  assert.ok(htmlSacarNeg.includes('−7'), 'Sacar primero debe usar «−» (U+2212) para negativos');
  assert.ok(!htmlSacarNeg.includes('>-7<'), 'Sacar primero no debe usar «-» ASCII');
  assert.ok(htmlSacarCero.includes('>—<'), 'Sacar primero debe pintar «—» para cero');
});

// ---------------------------------------------------------------------------
// Aceptación 5: Sin style="..." con colores hex o font-size en px (F19)
// ---------------------------------------------------------------------------
prueba('5. Ninguna pantalla de T-051 contiene style="..." con colores hexadecimales o font-size en px (F19)', () => {
  const pantallas = ['app.html', 'existencias.html', 'parte.html', 'movimientos.html', 'ficha.html'];
  const violaciones = [];
  for (const archivo of pantallas) {
    const contenido = fs.readFileSync(path.join(UI_DIR, archivo), 'utf8');
    const estilos = contenido.match(/style="[^"]*"/g) || [];
    for (const est of estilos) {
      if (/#[0-9a-fA-F]{3,8}\b/.test(est) || /font-size\s*:\s*\d+(?:\.\d+)?px/i.test(est)) {
        violaciones.push(`${archivo}: ${est}`);
      }
    }
  }
  assert.strictEqual(violaciones.length, 0, `Estilos sueltos encontrados:\n${violaciones.join('\n')}`);
});

// ---------------------------------------------------------------------------
// Aceptación 7: Apps Script sin campos estáticos de clase y documentación
// ---------------------------------------------------------------------------
prueba('7. Sin campos estáticos de clase en FichaVariedadService/InicioService, Index incluye ui/comun y GUIA_USO documenta navegación V2', () => {
  for (const archivo of ['FichaVariedadService.js', 'InicioService.js']) {
    const src = fs.readFileSync(path.join(SRC_DIR, archivo), 'utf8');
    assert.ok(!/^\s{2}static\s+[A-Za-z_$][\w$]*\s*=/m.test(src), `${archivo} no debe declarar campos estáticos de clase`);
  }
  const indexHtml = fs.readFileSync(path.join(SRC_DIR, 'Index.html'), 'utf8');
  assert.ok(indexHtml.includes("include_('ui/comun')"), 'Index.html debe incluir ui/comun');
  assert.ok(indexHtml.includes('id="navMovilV2"') && indexHtml.includes('id="hojaMas"'), 'Index.html debe tener barra móvil V2 y hoja Más');
  const guia = fs.readFileSync(path.join(__dirname, '..', 'docs', 'GUIA_USO.md'), 'utf8');
  assert.ok(guia.includes('Inicio · Parte · Movimientos · Más'), 'GUIA_USO.md debe documentar la navegación nueva');
});

console.log('\n================================================================');
console.log(` RESULTADOS T-051: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) process.exit(1);
