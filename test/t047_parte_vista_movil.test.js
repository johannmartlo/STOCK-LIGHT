/**
 * STOCK-LIGHT — Test Suite T-047: parte de la noche como «VISTA MÓVIL»
 *
 * Cubre los puntos de aceptación 1 a 7 de docs/tickets/T-047-parte-vista-movil.md.
 * Todos los datos son inventados (D-015).
 * Ejecutable: node test/t047_parte_vista_movil.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno } = require('./helpers/mockSheets');
const { ParteService, enviarParteDiario_ } = require('../src/ParteService');
const { PERMISOS_API } = require('../src/Seguridad');
const codigo = require('../src/Código');

const SRC_DIR = path.resolve(__dirname, '../src');
const RELOJ = () => new Date('2026-11-29T17:40:00Z'); // 18:40 en Madrid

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

async function runTestAsync(nombre, fn) {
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

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------

function sesionPropietario() {
  return {
    getActiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' })
  };
}

function sesionAjena() {
  return {
    getActiveUser: () => ({ getEmail: () => 'otra@stocklight.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' })
  };
}

function crearProperties(valores = {}) {
  const store = Object.assign({}, valores);
  return {
    getProperty: (clave) => (Object.prototype.hasOwnProperty.call(store, clave) ? store[clave] : null),
    setProperty: (clave, valor) => { store[clave] = String(valor); },
    _store: store
  };
}

function inicioFalso(datos, repo) {
  const inicio = JSON.parse(JSON.stringify(datos));
  return {
    repo: repo || null,
    obtenerInicio: () => inicio
  };
}

/** Stock inventado: tres familias, una a cero. Total = 450. */
function inicioEjemplo() {
  return {
    fecha_referencia: '2026-11-29',
    total: 450,
    variedades: [
      {
        grupo: 'FICTICIO ALBA',
        cajas: 220,
        sale_primero: '2026-11-27',
        dias: 2,
        partidas: [
          { articulo: 'TOMATE FICTICIO ALBA I GG', envase: 'CARTON 40X30', cajas: 100 },
          { articulo: 'TOMATE FICTICIO ALBA I G', envase: 'CARTON 40X30', cajas: 50 },
          { articulo: 'TOMATE FICTICIO ALBA II M', envase: 'CARTON 40X30', cajas: 70 }
        ]
      },
      {
        grupo: 'FICTICIO BRISA',
        cajas: 230,
        sale_primero: '2026-11-23',
        dias: 6,
        partidas: [
          { articulo: 'TOMATE FICTICIO BRISA 6X350', envase: 'BANDEJA', cajas: 30 },
          { articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', cajas: 200 }
        ]
      },
      {
        grupo: 'FICTICIO VACIA',
        cajas: 0,
        sale_primero: '',
        dias: 0,
        partidas: []
      }
    ],
    pendientes: { total: 0, totalDocumentos: 0, totalFilas: 0, porMotivo: {}, filasPorMotivo: {} },
    importado_hasta: { compras: '2026-11-29', ventas: '2026-11-29' }
  };
}

const LINEAS_EJEMPLO = [
  { familia: 'Ficticio Alba', orden: 1, etiqueta: 'Alba', formato: 'Cat. I', categoria: 'I', articulo_contiene: 'alba' },
  { familia: 'Ficticio Alba', orden: 2, etiqueta: 'Alba', formato: 'Cat. II', categoria: 'II', articulo_contiene: 'alba' },
  { familia: 'Ficticio Alba', orden: 3, etiqueta: 'Alba', formato: 'Extra', categoria: 'EXTRA', articulo_contiene: 'alba' },
  { familia: 'TOMATE FICTICIO BRISA', orden: 1, etiqueta: 'Brisa 6x350', formato: '6x350g', articulo_contiene: '6X350' },
  { familia: 'Ficticio Brisa', orden: 2, etiqueta: 'Brisa granel', formato: 'Granel', articulo_contiene: 'granel' },
  { familia: 'Ficticio Vacia', orden: 1, etiqueta: 'Vacía', formato: '' }
];

function crearServicio(inicio) {
  const env = crearEntorno();
  const servicio = new ParteService({
    inicioService: inicioFalso(inicio, env.repo),
    repository: env.repo,
    clock: RELOJ
  });
  return { env, servicio };
}

function sumaLineas(familia) {
  return familia.lineas.reduce((acc, l) => acc + l.cajas, 0);
}

function leerUi(nombre) {
  return fs.readFileSync(path.join(SRC_DIR, 'ui', nombre), 'utf8');
}

console.log('\n================================================================');
console.log(' TEST SUITE T-047 — PARTE DE LA NOCHE «VISTA MÓVIL»');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// Aceptación 1: cada combinación cae en una sola línea y todo cuadra
// ---------------------------------------------------------------------------

runTest('1. Con líneas configuradas, cada combinación cae en una sola línea y las sumas cuadran con el stock total', () => {
  const inicio = inicioEjemplo();
  const { env, servicio } = crearServicio(inicio);

  const res = codigo.adminConfigurarLineasParte(LINEAS_EJEMPLO, { session: sesionPropietario(), repository: env.repo });
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.total, LINEAS_EJEMPLO.length);
  assert.strictEqual(env.repo.getParteLineas().length, LINEAS_EJEMPLO.length, 'La hoja PARTE_LINEAS debe quedar cargada');

  const parte = servicio.obtenerParteMovil();
  assert.strictEqual(parte.configurado, true);
  assert.deepStrictEqual(
    parte.familias.map(f => f.nombre),
    ['Ficticio Alba', 'Ficticio Brisa', 'Ficticio Vacia'],
    'Las familias salen en el orden de las variedades de Inicio (AGRUPACIONES)'
  );

  const alba = parte.familias[0];
  assert.deepStrictEqual(
    alba.lineas.map(l => [l.etiqueta, l.formato, l.cajas]),
    [['Alba', 'Cat. I', 150], ['Alba', 'Cat. II', 70], ['Alba', 'Extra', 0]],
    'I GG + I G caen en Cat. I; II M en Cat. II; Extra a 0 (se muestra)'
  );
  const brisa = parte.familias[1];
  assert.deepStrictEqual(
    brisa.lineas.map(l => [l.etiqueta, l.formato, l.cajas]),
    [['Brisa 6x350', '6x350g', 30], ['Brisa granel', 'Granel', 200]]
  );

  for (const fam of parte.familias) {
    assert.strictEqual(sumaLineas(fam), fam.total, `La suma de las líneas de ${fam.nombre} es su total`);
  }
  const sumaFamilias = parte.familias.reduce((acc, f) => acc + f.total, 0);
  assert.strictEqual(sumaFamilias, parte.total, 'La suma de las familias es el gran total');
  assert.strictEqual(parte.total, inicio.total, 'El gran total es el stock total');
  assert.strictEqual(parte.avisos.length, 0, 'Sin combinaciones sueltas no hay avisos');

  // Una línea a 0 se muestra, y la familia entera a 0 también (por defecto NO se ocultan).
  const vacia = parte.familias[2];
  assert.strictEqual(vacia.total, 0);
  assert.strictEqual(vacia.lineas.length, 1);
  assert.strictEqual(vacia.lineas[0].cajas, 0);

  // «La primera línea de su familia cuyas condiciones cumple»: una línea comodín posterior no roba cajas.
  const conComodin = LINEAS_EJEMPLO.concat([{ familia: 'Ficticio Alba', orden: 9, etiqueta: 'Comodín', formato: '' }]);
  const parte2 = servicio.obtenerParteMovil({ lineasParte: conComodin });
  const albaComodin = parte2.familias[0].lineas.find(l => l.etiqueta === 'Comodín');
  assert.strictEqual(albaComodin.cajas, 0, 'Lo que ya casó con una línea anterior no pasa a la siguiente');

  // Con PARTE_OCULTAR_FAMILIAS_VACIAS = SI se oculta la familia entera a 0; las líneas a 0 de las demás se quedan.
  const props = crearProperties({ PARTE_OCULTAR_FAMILIAS_VACIAS: 'SI' });
  const parte3 = servicio.obtenerParteMovil({ propertiesService: props });
  assert.deepStrictEqual(parte3.familias.map(f => f.nombre), ['Ficticio Alba', 'Ficticio Brisa']);
  assert.strictEqual(parte3.familias[0].lineas.length, 3, 'Las líneas a 0 de una familia con stock se siguen mostrando');
  assert.strictEqual(parte3.total, inicio.total);
});

// ---------------------------------------------------------------------------
// Aceptación 2: lo que no casa va a «Otros» con aviso
// ---------------------------------------------------------------------------

runTest('2. Una combinación sin línea va a «Otros» y genera aviso; nada se pierde', () => {
  const inicio = inicioEjemplo();
  const { servicio } = crearServicio(inicio);
  const lineas = [
    { familia: 'Ficticio Alba', orden: 1, etiqueta: 'Alba', formato: 'Cat. I', categoria: 'I', articulo_contiene: 'alba' },
    { familia: 'Ficticio Brisa', orden: 1, etiqueta: 'Brisa granel', formato: 'Granel', articulo_contiene: 'granel' }
  ];
  const parte = servicio.obtenerParteMovil({ lineasParte: lineas });

  const alba = parte.familias.find(f => f.nombre === 'Ficticio Alba');
  const otrosAlba = alba.lineas.find(l => l.etiqueta === 'Otros');
  assert.ok(otrosAlba, 'Alba II M no casa con ninguna línea: debe ir a Otros');
  assert.strictEqual(otrosAlba.cajas, 70);
  assert.strictEqual(alba.total, 220, 'La familia conserva todas sus cajas');

  const brisa = parte.familias.find(f => f.nombre === 'Ficticio Brisa');
  const otrosBrisa = brisa.lineas.find(l => l.etiqueta === 'Otros');
  assert.ok(otrosBrisa, 'Brisa 6x350 no casa con ninguna línea: debe ir a Otros');
  assert.strictEqual(otrosBrisa.cajas, 30);
  assert.strictEqual(brisa.total, 230);

  assert.strictEqual(parte.avisos.length, 2, 'Un aviso por cada combinación sin línea');
  assert.ok(parte.avisos.some(a => a.includes('Ficticio Alba') && a.includes('70')));
  assert.ok(parte.avisos.some(a => a.includes('Ficticio Brisa') && a.includes('30')));
  assert.strictEqual(parte.total, inicio.total, 'Nada se pierde ni se oculta');
});

// ---------------------------------------------------------------------------
// Aceptación 3: sin configuración, por artículo y categoría, sin calibres
// ---------------------------------------------------------------------------

runTest('3. Sin configuración agrupa por familia, artículo sin calibre y categoría', () => {
  const inicio = inicioEjemplo();
  inicio.variedades[0].partidas.push({ articulo: 'TOMATE FICTICIO ALBA EXTRA G', envase: 'MADERA 50X30', cajas: 10 });
  inicio.variedades[0].cajas += 10;
  inicio.total += 10;
  const { servicio } = crearServicio(inicio);

  const parte = servicio.obtenerParteMovil();
  assert.strictEqual(parte.configurado, false);
  assert.strictEqual(parte.total, inicio.total);

  const alba = parte.familias.find(f => f.nombre === 'Ficticio Alba');
  assert.deepStrictEqual(
    alba.lineas.map(l => [l.etiqueta, l.formato, l.cajas]),
    [['Ficticio Alba', 'Cat. I', 150], ['Ficticio Alba', 'Cat. II', 70], ['Ficticio Alba', 'Extra', 10]],
    'I GG + I G se juntan en una sola línea de Cat. I'
  );

  for (const fam of parte.familias) {
    for (const lin of fam.lineas) {
      assert.ok(!/\b(GGG|GG|G|MMM|MM|M)\b/.test(lin.etiqueta), `La etiqueta «${lin.etiqueta}» no debe llevar calibre`);
    }
    assert.strictEqual(sumaLineas(fam), fam.total);
  }
  assert.strictEqual(parte.avisos.length, 0, 'Sin configuración no hay avisos de «Otros»');
});

// ---------------------------------------------------------------------------
// Aceptación 4: sacar primero
// ---------------------------------------------------------------------------

runTest('4. sacar_primero con umbral de 4 días incluye la familia de 6 días y excluye la de 2', () => {
  const { servicio } = crearServicio(inicioEjemplo());
  const parte = servicio.obtenerParteMovil();
  assert.deepStrictEqual(parte.sacar_primero, [{ familia: 'Ficticio Brisa', fecha: '23/11', dias: 6 }]);

  // Con la propiedad PARTE_DIAS_AVISO = 7 ya no sale ninguna; con 2 salen las dos.
  assert.deepStrictEqual(servicio.obtenerParteMovil({ propertiesService: crearProperties({ PARTE_DIAS_AVISO: '7' }) }).sacar_primero, []);
  const con2 = servicio.obtenerParteMovil({ propertiesService: crearProperties({ PARTE_DIAS_AVISO: '2' }) });
  assert.deepStrictEqual(con2.sacar_primero.map(s => s.familia), ['Ficticio Brisa', 'Ficticio Alba']);

  // Justo en el umbral (4 días) entra.
  const inicio = inicioEjemplo();
  inicio.variedades[0].dias = 4;
  inicio.variedades[0].sale_primero = '2026-11-25';
  const { servicio: s2 } = crearServicio(inicio);
  assert.deepStrictEqual(
    s2.obtenerParteMovil().sacar_primero.map(s => [s.familia, s.dias]),
    [['Ficticio Brisa', 6], ['Ficticio Alba', 4]]
  );
});

// ---------------------------------------------------------------------------
// Aceptación 5: texto corto y texto largo
// ---------------------------------------------------------------------------

runTest('5. Texto corto y texto largo con fecha, hora y total con punto de miles', () => {
  const inicio = {
    fecha_referencia: '2026-11-29',
    total: 4258,
    variedades: [
      {
        grupo: 'FICTICIO ALBA',
        cajas: 3000,
        sale_primero: '2026-11-27',
        dias: 2,
        partidas: [{ articulo: 'TOMATE FICTICIO ALBA I GG', envase: 'CARTON 40X30', cajas: 3000 }]
      },
      {
        grupo: 'FICTICIO BRISA',
        cajas: 1258,
        sale_primero: '2026-11-23',
        dias: 6,
        partidas: [{ articulo: 'TOMATE FICTICIO BRISA GRANEL', envase: 'CAJA MADERA', cajas: 1258 }]
      },
      {
        grupo: 'FICTICIO AZUL',
        cajas: 0,
        sale_primero: '',
        dias: 0,
        partidas: []
      }
    ],
    pendientes: { total: 0, totalDocumentos: 0, porMotivo: {} },
    importado_hasta: { compras: '2026-11-29', ventas: '2026-11-28' }
  };
  const { servicio } = crearServicio(inicio);
  const parte = servicio.obtenerParteMovil();

  assert.strictEqual(
    parte.texto_corto,
    'Stock 29/11 · 18:40 · 4.258 cajas\n⚠ Sacar primero: Ficticio Brisa (23/11, 6 días)'
  );

  // Dos familias con la misma fecha y días se unen: «Moresco y Azul (23/11, 6 días)».
  const inicio2 = JSON.parse(JSON.stringify(inicio));
  inicio2.variedades[0].dias = 6;
  inicio2.variedades[0].sale_primero = '2026-11-23';
  const { servicio: s2 } = crearServicio(inicio2);
  assert.strictEqual(
    s2.obtenerParteMovil().texto_corto,
    'Stock 29/11 · 18:40 · 4.258 cajas\n⚠ Sacar primero: Ficticio Alba y Ficticio Brisa (23/11, 6 días)'
  );

  // Sin nada que sacar primero, el texto corto es de una sola línea.
  const inicio3 = JSON.parse(JSON.stringify(inicio));
  inicio3.variedades[1].dias = 1;
  const { servicio: s3 } = crearServicio(inicio3);
  assert.strictEqual(s3.obtenerParteMovil().texto_corto, 'Stock 29/11 · 18:40 · 4.258 cajas');

  const largo = parte.texto_largo.split('\n');
  assert.strictEqual(largo[0], 'STOCK · 29/11 · 18:40');
  assert.strictEqual(largo[1], 'Total: 4.258 cajas');
  const posAlba = largo.indexOf('FICTICIO ALBA · 3.000');
  assert.ok(posAlba > 0, `Debe haber una línea por familia con su total:\n${parte.texto_largo}`);
  assert.strictEqual(largo[posAlba + 1], '  Ficticio Alba (Cat. I): 3.000');
  const posBrisa = largo.indexOf('FICTICIO BRISA · 1.258');
  assert.ok(posBrisa > posAlba);
  assert.strictEqual(largo[posBrisa + 1], '  Ficticio Brisa Granel: 1.258');
  assert.ok(!parte.texto_largo.includes('FICTICIO AZUL'), 'La familia a 0 no sale en el texto largo');
  assert.ok(parte.texto_largo.includes('⚠ Sacar primero: Ficticio Brisa (23/11, 6 días)'));
  assert.ok(parte.texto_largo.includes('Informes pasados hasta: C 29/11 · V 28/11'));
  assert.strictEqual(parte.texto, parte.texto_largo, '`texto` es el detalle largo para «Copiar texto» y el correo');
});

runTest('5b. El texto largo solo lista las líneas con cajas > 0', () => {
  const { servicio } = crearServicio(inicioEjemplo());
  const parte = servicio.obtenerParteMovil({ lineasParte: LINEAS_EJEMPLO });
  assert.ok(parte.texto_largo.includes('  Alba (Cat. I): 150'));
  assert.ok(parte.texto_largo.includes('  Alba (Cat. II): 70'));
  assert.ok(!parte.texto_largo.includes('Extra'), 'La línea Extra está a 0 y no sale en texto');
  assert.ok(!parte.texto_largo.includes('Vacía'));
});

// ---------------------------------------------------------------------------
// Correo de las 21:00 (regla 6) y paso del cierre
// ---------------------------------------------------------------------------

runTest('6. El correo lleva la misma estructura en HTML (tabla por familias) sin imágenes', () => {
  const inicio = inicioEjemplo();
  const env = crearEntorno();
  const servicio = new ParteService({ inicioService: inicioFalso(inicio, env.repo), repository: env.repo, clock: RELOJ });
  codigo.adminConfigurarLineasParte(LINEAS_EJEMPLO, { session: sesionPropietario(), repository: env.repo });

  const enviados = [];
  const resultado = enviarParteDiario_({
    parteService: servicio,
    propertiesService: crearProperties({ PARTE_DESTINATARIOS: 'uno@ficticio.test' }),
    mailApp: { sendEmail: (o) => { enviados.push(o); } },
    repository: env.repo,
    usuario: 'prueba@ficticio.test',
    reloj: RELOJ
  });
  assert.strictEqual(resultado.ok, true);
  assert.strictEqual(enviados.length, 1);
  assert.strictEqual(enviados[0].subject, 'Stock 29/11 · 450 cajas');
  const html = enviados[0].htmlBody;
  assert.ok(html.includes('<table'));
  assert.ok(html.includes('GRAN TOTAL ALMACÉN'));
  assert.ok(html.includes('Ficticio Alba') && html.includes('Ficticio Brisa'));
  assert.ok(html.includes('Brisa granel') && html.includes('Granel'));
  assert.ok(html.includes('Sacar primero: Ficticio Brisa (23/11, 6 días)'));
  assert.ok(!/<img\b/i.test(html), 'El correo no lleva imágenes');
  assert.ok(enviados[0].body.includes('STOCK · 29/11 · 18:40'));
  assert.ok(enviados[0].body.includes('FICTICIO BRISA · 230'));
  assert.strictEqual(resultado.cierreMarcado, true, 'El envío por correo marca el paso «parte» del cierre');
});

// ---------------------------------------------------------------------------
// Aceptación 6 (interfaz): estructura estática de parte.html
// ---------------------------------------------------------------------------

runTest('7. parte.html tiene Compartir con las tres ramas, marca el paso del cierre y no tiene estilos sueltos', () => {
  const html = leerUi('parte.html');
  const estilos = leerUi('estilos.html');

  assert.ok(/id="btnCompartirParte"[^>]*>\s*Compartir\s*</.test(html), 'Falta el botón principal «Compartir»');
  assert.ok(/id="btnCopiarParte"[^>]*>\s*Copiar texto\s*</.test(html), 'Falta «Copiar texto»');
  assert.ok(/id="btnDescargarParte"[^>]*>\s*Descargar imagen\s*</.test(html), 'Falta «Descargar imagen»');

  // Rama 1: navigator.share con archivos.
  assert.ok(html.includes('navigator.share') && html.includes('navigator.canShare') && html.includes('files:'));
  // Rama 2: portapapeles de imagen.
  assert.ok(html.includes('ClipboardItem') && html.includes('navigator.clipboard.write('));
  // Rama 3: descarga.
  assert.ok(html.includes('URL.createObjectURL') && html.includes('.download ='));
  // Marca el paso del cierre.
  assert.ok(html.includes('apiMarcarPasoCierre') && html.includes("'parte', 'HECHO'"));
  // Canvas a 2×, sin librerías externas.
  assert.ok(html.includes("getContext('2d')") && /ESCALA_CANVAS\s*=\s*2/.test(html) && /MAX_ALTO_PX\s*=\s*2400/.test(html));
  assert.ok(!/<script[^>]*\bsrc=/i.test(html), 'No debe cargar librerías externas');
  assert.ok(!/html2canvas|dom-to-image|canvg/i.test(html));

  // Sin colores ni tamaños sueltos en style="…".
  const estilosEnLinea = html.match(/style="[^"]*"/g) || [];
  for (const est of estilosEnLinea) {
    assert.ok(!/(#[0-9a-f]{3,8}\b|rgba?\(|\bpx\b|\bem\b|\brem\b|font-size|color)/i.test(est), `Estilo suelto: ${est}`);
  }
  assert.strictEqual(estilosEnLinea.length, 0, 'parte.html no debe llevar style="…"');
  assert.ok(!/\.style\.cssText\s*=/.test(html), 'Nada de cssText suelto en el JS');

  // Clases .sl-parte-* en estilos.html, después de las de otras pantallas (al final).
  assert.ok(estilos.includes('.sl-parte-tarjeta') && estilos.includes('.sl-parte-linea-cero'));
  const posParte = estilos.indexOf('T-047 · Parte de la noche');
  assert.ok(posParte > 0 && posParte > estilos.indexOf('.sl-hist-resumen-dia-nums'), 'Las clases .sl-parte-* van al final de estilos.html');
  assert.ok(estilos.slice(posParte).includes('var(--sl-amber)') && estilos.slice(posParte).includes('var(--sl-mono)'));

  // La imagen usa los tokens de color de estilos.html.
  ['--sl-panel', '--sl-text', '--sl-text-secondary', '--sl-amber', '--sl-mono'].forEach((token) => {
    assert.ok(html.includes(`'${token}'`), `La imagen debe leer el token ${token}`);
  });
});

// ---------------------------------------------------------------------------
// Comportamiento de las tres ramas de Compartir (con navegador simulado)
// ---------------------------------------------------------------------------

function crearCtx2d() {
  const registro = [];
  return new Proxy({ _registro: registro }, {
    get(target, prop) {
      if (prop in target) return target[prop];
      if (prop === 'measureText') return (txt) => ({ width: String(txt).length * 6 });
      return (...args) => { registro.push([prop, ...args]); };
    },
    set(target, prop, valor) { target[prop] = valor; return true; }
  });
}

function cargarParteEnVm(opciones = {}) {
  const html = leerUi('parte.html');
  const m = html.match(/<script>([\s\S]*?)<\/script>/);
  assert.ok(m && m[1], 'parte.html debe llevar su script');

  const lienzos = [];
  const enlaces = [];
  const llamadasBridge = [];
  const crearNodo = (tag) => {
    const nodo = {
      tagName: String(tag).toUpperCase(),
      style: {},
      classList: { add() {}, remove() {}, toggle() {} },
      setAttribute() {},
      getAttribute() { return null; },
      appendChild() {},
      removeChild() {},
      parentNode: null,
      click() { enlaces.push({ href: nodo.href, download: nodo.download }); },
      select() {}
    };
    if (tag === 'canvas') {
      const ctx = crearCtx2d();
      nodo._ctx = ctx;
      nodo.getContext = () => ctx;
      nodo.toBlob = (cb) => cb({ size: 1234, type: 'image/png', _canvas: nodo });
      nodo.toDataURL = () => 'data:image/png;base64,AAAA';
      lienzos.push(nodo);
    }
    return nodo;
  };
  const sandbox = {
    window: {
      SLBridge: { call: (fn, ...args) => { llamadasBridge.push([fn, ...args]); return Promise.resolve({}); } },
      SLApp: { mostrarAviso() {} },
      getComputedStyle: () => ({ getPropertyValue: () => '' })
    },
    document: {
      readyState: 'complete',
      body: { appendChild() {}, removeChild() {} },
      documentElement: { appendChild() {}, removeChild() {} },
      createElement: crearNodo,
      getElementById: () => null,
      querySelector: () => null,
      addEventListener() {}
    },
    navigator: opciones.navigator || {},
    URL: { createObjectURL: () => 'blob:prueba', revokeObjectURL() {} },
    Blob: function Blob(partes, o) { this.size = 1; this.type = (o && o.type) || ''; },
    File: opciones.File,
    ClipboardItem: opciones.ClipboardItem,
    atob: (s) => Buffer.from(s, 'base64').toString('binary'),
    Uint8Array,
    console,
    setTimeout,
    clearTimeout,
    Promise,
    Date, JSON, Math, Number, String, Object, Array, Set, Map
  };
  vm.createContext(sandbox);
  vm.runInContext(m[1], sandbox);
  return { SLParte: sandbox.window.SLParte, lienzos, enlaces, llamadasBridge };
}

function parteParaVm() {
  const inicio = inicioEjemplo();
  const env = crearEntorno();
  const servicio = new ParteService({ inicioService: inicioFalso(inicio, env.repo), repository: env.repo, clock: RELOJ });
  return JSON.parse(JSON.stringify(servicio.obtenerParteMovil({ lineasParte: LINEAS_EJEMPLO })));
}

(async () => {
  await runTestAsync('8d. Imagen de ficha y texto corto compartido no contienen fechas ISO', async () => {
    const { SLParte, lienzos } = cargarParteEnVm();
    const ficha = { nombre: 'Variedad Ficticia', total: 8, actualizado: '2026-11-30T10:42:00.000Z', sale_primero: '2026-11-23', dias: 7, calibres: [{ categoria: 'Ficticia', calibre: 'G', cajas: 8, por_dia: [{ fecha: '2026-11-23', cajas: 8 }] }] };
    await SLParte.dibujarImagenFicha(ficha);
    const textos = lienzos.flatMap(c => c._ctx._registro.filter(x => x[0] === 'fillText').map(x => String(x[1])));
    assert.ok(textos.includes('30/11 · 10:42'));
    assert.ok(textos.includes('Sale primero 23/11 · hace 7 días'));
    assert.ok(textos.includes('desde 23/11'));
    const imagenCompartida = await SLParte.compartirFicha(ficha);
    assert.ok(!String(imagenCompartida).match(/\b\d{4}-\d{2}-\d{2}\b/));
    assert.ok(!textos.join(' ').match(/\b\d{4}-\d{2}-\d{2}\b/));
  });

  await runTestAsync('8. Compartir rama 1: navigator.share con la imagen PNG y el texto corto; marca el cierre', async () => {
    const compartidos = [];
    function FileSim(partes, nombre, o) { this.name = nombre; this.type = o.type; }
    const { SLParte, llamadasBridge } = cargarParteEnVm({
      File: FileSim,
      navigator: {
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel) Mobile Safari/537.36',
        canShare: (d) => Boolean(d && d.files && d.files.length),
        share: (d) => { compartidos.push(d); return Promise.resolve(); }
      }
    });
    const parte = parteParaVm();
    const res = await SLParte.compartir(parte);
    assert.strictEqual(res.metodo, 'share');
    assert.strictEqual(compartidos.length, 1);
    assert.strictEqual(compartidos[0].files.length, 1);
    assert.strictEqual(compartidos[0].files[0].type, 'image/png');
    assert.ok(/^stock-29-11\.png$/.test(compartidos[0].files[0].name), compartidos[0].files[0].name);
    assert.strictEqual(compartidos[0].text, parte.texto_corto);
    assert.ok(llamadasBridge.some(c => c[0] === 'apiMarcarPasoCierre' && c[1] === 'parte' && c[2] === 'HECHO'));
  });

  await runTestAsync('8b. Compartir rama 2: en ordenador (aunque haya share) copia la imagen al portapapeles', async () => {
    const escritos = [];
    const compartidos = [];
    function ClipboardItemSim(datos) { this.datos = datos; }
    function FileSim(partes, nombre, o) { this.name = nombre; this.type = o.type; }
    const { SLParte, enlaces, llamadasBridge } = cargarParteEnVm({
      File: FileSim,
      ClipboardItem: ClipboardItemSim,
      navigator: {
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130 Safari/537.36',
        canShare: () => true,
        share: (d) => { compartidos.push(d); return Promise.resolve(); },
        clipboard: { write: (items) => { escritos.push(items); return Promise.resolve(); } }
      }
    });
    const res = await SLParte.compartir(parteParaVm());
    assert.strictEqual(res.metodo, 'portapapeles');
    assert.strictEqual(compartidos.length, 0, 'En ordenador no se abre el menú de compartir');
    assert.strictEqual(escritos.length, 1);
    assert.ok(escritos[0][0].datos['image/png'], 'Debe copiar un image/png');
    assert.strictEqual(enlaces.length, 0, 'No debe descargar si el portapapeles funciona');
    assert.ok(llamadasBridge.some(c => c[0] === 'apiMarcarPasoCierre'));
  });

  await runTestAsync('8c. Compartir rama 3: si el navegador no deja share ni portapapeles, descarga la imagen', async () => {
    const { SLParte, enlaces, llamadasBridge } = cargarParteEnVm({
      ClipboardItem: function () {},
      navigator: { clipboard: { write: () => Promise.reject(new Error('Bloqueado por el iframe')) } }
    });
    const res = await SLParte.compartir(parteParaVm());
    assert.strictEqual(res.metodo, 'descarga');
    assert.strictEqual(enlaces.length, 1);
    assert.strictEqual(enlaces[0].download, 'stock-29-11.png');
    assert.ok(llamadasBridge.some(c => c[0] === 'apiMarcarPasoCierre'));

    // Y sin ninguna API del navegador, también descarga.
    const sin = cargarParteEnVm({ navigator: {} });
    const res2 = await sin.SLParte.compartir(parteParaVm());
    assert.strictEqual(res2.metodo, 'descarga');
    assert.strictEqual(sin.enlaces.length, 1);
  });

  await runTestAsync('8d. Si la imagen pasa de ~2.400 px de alto, se parte en dos imágenes', async () => {
    const familias = [];
    for (let i = 1; i <= 40; i++) {
      familias.push({
        nombre: `Familia ${i}`,
        total: 10 * i,
        lineas: [
          { etiqueta: 'Línea A', formato: 'Cat. I', cajas: 5 * i },
          { etiqueta: 'Línea B', formato: 'Cat. II', cajas: 5 * i }
        ]
      });
    }
    const parte = {
      fecha: '29/11',
      hora: '18:40',
      total: familias.reduce((a, f) => a + f.total, 0),
      familias,
      sacar_primero: [],
      texto_corto: 'Stock 29/11 · 18:40'
    };
    const { SLParte, lienzos } = cargarParteEnVm({ navigator: {} });
    const imagenes = await SLParte.dibujarImagenesParte(parte);
    assert.ok(imagenes.length >= 2, `Debe partirse en varias imágenes (salieron ${imagenes.length})`);
    for (const img of imagenes) {
      assert.ok(img.canvas.height <= 2400, `Cada imagen ≤ 2.400 px de alto (tiene ${img.canvas.height})`);
      assert.strictEqual(img.canvas.width, 780, 'Ancho 390 a 2×');
    }
    assert.strictEqual(lienzos.length, imagenes.length);
    assert.ok(/-1\.png$/.test(imagenes[0].nombre) && /-2\.png$/.test(imagenes[1].nombre));

    // Contenido corto: una sola imagen.
    const una = await SLParte.dibujarImagenesParte(parteParaVm());
    assert.strictEqual(una.length, 1);
    assert.strictEqual(una[0].canvas.width, 780);
  });

  // -------------------------------------------------------------------------
  // Aceptación 7: permisos y sintaxis de Apps Script
  // -------------------------------------------------------------------------

  runTest('9. adminConfigurarLineasParte sin ser propietario → «reservada al administrador»', () => {
    const env = crearEntorno();
    assert.throws(
      () => codigo.adminConfigurarLineasParte(LINEAS_EJEMPLO, { repository: env.repo }),
      /reservada al administrador/
    );
    assert.throws(
      () => codigo.adminConfigurarLineasParte(LINEAS_EJEMPLO, { session: sesionAjena(), repository: env.repo }),
      /reservada al administrador/
    );
    assert.strictEqual(env.repo.getParteLineas().length, 0, 'Sin ser propietario no se escribe nada');

    // Validaciones: lista, familia y etiqueta obligatorias.
    assert.throws(() => codigo.adminConfigurarLineasParte('x', { session: sesionPropietario(), repository: env.repo }), /lista/);
    assert.throws(() => codigo.adminConfigurarLineasParte([{ etiqueta: 'A' }], { session: sesionPropietario(), repository: env.repo }), /familia/);
    assert.throws(() => codigo.adminConfigurarLineasParte([{ familia: 'A' }], { session: sesionPropietario(), repository: env.repo }), /etiqueta/);
    assert.strictEqual(env.repo.getParteLineas().length, 0);

    // Volver a cargar reemplaza (no acumula).
    codigo.adminConfigurarLineasParte(LINEAS_EJEMPLO, { session: sesionPropietario(), repository: env.repo });
    codigo.adminConfigurarLineasParte(LINEAS_EJEMPLO.slice(0, 2), { session: sesionPropietario(), repository: env.repo });
    assert.strictEqual(env.repo.getParteLineas().length, 2);
  });

  runTest('10. Documentación, permisos de la API y sin campos de clase (Apps Script)', () => {
    assert.strictEqual(PERMISOS_API.apiObtenerParte, 'CONSULTA');
    assert.throws(() => codigo.apiObtenerParte(), (err) => err instanceof Error && err.message === 'Acceso no autorizado');

    const api = fs.readFileSync(path.join(__dirname, '..', 'docs', 'API_PUBLICA.md'), 'utf8');
    assert.ok(api.includes('`adminConfigurarLineasParte`'));
    const modelo = fs.readFileSync(path.join(__dirname, '..', 'DATA_MODEL.md'), 'utf8');
    assert.ok(modelo.includes('PARTE_LINEAS'), 'DATA_MODEL.md debe describir PARTE_LINEAS');
    const guia = fs.readFileSync(path.join(__dirname, '..', 'docs', 'GUIA_USO.md'), 'utf8');
    assert.ok(guia.includes('Compartir'), 'La guía debe explicar «Compartir»');

    const fuente = fs.readFileSync(path.join(SRC_DIR, 'ParteService.js'), 'utf8');
    assert.ok(!/^\s*(static\s+)?#?[A-Za-z_$][\w$]*\s*=\s*[^=>(]/m.test(
      fuente.split('\n').filter(l => /^\s{2}(static\s+)?#?[A-Za-z_$][\w$]*\s*=/.test(l)).join('\n')
    ), 'ParteService no debe declarar campos de clase');
    assert.ok(!/^\s{2}static\s+[A-Za-z_$][\w$]*\s*=/m.test(fuente), 'Nada de static x = ...');
  });

  console.log('\n================================================================');
  console.log(` RESULTADOS SUITE T-047: ${passed} SUPERADAS | ${failed} FALLIDAS`);
  console.log('================================================================\n');

  if (failed > 0) process.exit(1);
})();
