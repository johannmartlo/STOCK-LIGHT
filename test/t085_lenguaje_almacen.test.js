/**
 * T-085 — Toda la app en lenguaje de almacén.
 * Ejecutable: node test/t085_lenguaje_almacen.test.js
 */
'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const SRC = path.join(ROOT, 'src');

const NombresLegibles = require('../src/NombresLegibles');
const { ParteService } = require('../src/ParteService');
const { CierreService } = require('../src/CierreService');
const { InicioService } = require('../src/InicioService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { PendientesService } = require('../src/importacion/PendientesService');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { ResumenNocheService } = require('../src/ResumenNocheService');
const { crearEntorno } = require('./helpers/mockSheets');

let passed = 0;
let failed = 0;

function runTest(name, fn) {
  try {
    fn();
    passed++;
    console.log(`  ✅ [PASS] ${name}`);
  } catch (err) {
    failed++;
    console.error(`  ❌ [FAIL] ${name}`);
    console.error(`     Error: ${err && err.stack ? err.stack : err}`);
  }
}

// Expresión regular de términos prohibidos en textos visibles al usuario (insensible a mayúsculas y tildes).
// Excepción explícita de la tabla A: «Recuento inicial» (para Stock inicial).
const RE_PROHIBIDOS_VISIBLES = /\b(importar|importaci[oó]n|importado|importados|importada|importadas|vista\s+previa|previsualizar|previsualizaci[oó]n|deuda|deudas|stock\s+insuficiente|pendiente|pendientes|capa|capas|lote|lotes|movimiento|movimientos|reproceso|reprocesos|reclasificaci[oó]n|reclasificar|ajuste|ajustes|cuadre|cuadres|descuadre|descuadres|fifo|anclaje|autoauditor[ií]a|consistencia|rendimiento|bajo\s+pedido|seguimiento|recuento|recuentos)\b|MODIFICADO_EN_ERP|FALTA_EN_INFORME|DESAPARECIDO_EN_ERP|\bEQUIVALENTE\b/i;

function normalizarExcepcionesPermitidas(texto) {
  // «Recuento inicial» está explicitado en la tabla A de T-085 («Stock inicial → Recuento inicial»).
  return String(texto || '').replace(/\brecuento\s+inicial\b/gi, '');
}

function textoVisibleTieneProhibidos(texto) {
  const limpio = normalizarExcepcionesPermitidas(texto);
  const m = limpio.match(RE_PROHIBIDOS_VISIBLES);
  return m ? m[0] : null;
}

function escanearHtmlVisible(relPath) {
  const src = fs.readFileSync(path.join(SRC, relPath), 'utf8');
  const hits = [];

  let noStyle = src.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, m => m.replace(/[^\n]/g, ' '));
  noStyle = noStyle.replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, ' '));

  const scriptRe = /<script\b[^>]*>([\s\S]*?)<\/script>/gi;
  const htmlRanges = [];
  const jsRanges = [];
  let last = 0;
  let m;
  while ((m = scriptRe.exec(noStyle)) !== null) {
    htmlRanges.push([last, m.index]);
    jsRanges.push([m.index + m[0].indexOf('>') + 1, scriptRe.lastIndex - '</script>'.length]);
    last = scriptRe.lastIndex;
  }
  htmlRanges.push([last, noStyle.length]);
  const lineAt = pos => noStyle.slice(0, pos).split('\n').length;

  for (const [s, e] of htmlRanges) {
    const chunk = noStyle.slice(s, e);
    const attrRe = /\b(placeholder|title|aria-label)\s*=\s*"([^"]*)"/gi;
    let am;
    while ((am = attrRe.exec(chunk)) !== null) {
      const p = textoVisibleTieneProhibidos(am[2]);
      if (p) hits.push({ line: lineAt(s + am.index), type: `attr:${am[1]}`, match: p, text: am[2] });
    }
    const stripped = chunk.replace(/<[^>]+>/g, tag => tag.replace(/[^\n]/g, ' '));
    const baseLine = lineAt(s);
    stripped.split('\n').forEach((ln, idx) => {
      const clean = ln.trim();
      if (!clean) return;
      const p = textoVisibleTieneProhibidos(clean);
      if (p) hits.push({ line: baseLine + idx, type: 'html', match: p, text: clean });
    });
  }

  for (const [s, e] of jsRanges) {
    const chunk = noStyle.slice(s, e);
    const baseLine = lineAt(s);
    chunk.split('\n').forEach((ln, idx) => {
      const codeOnly = ln.replace(/\/\/.*$/, '');
      if (codeOnly.includes('registrarTiempoPantalla(')) return;
      const strs = codeOnly.match(/(["'`])(?:\\.|(?!\1).)*\1/g) || [];
      for (const st of strs) {
        const inner = st.slice(1, -1);
        if (!inner) continue;
        // Ignorar selectores, atributos DOM parciales y claves en MAYUSCULAS_CON_GUION salvo las prohibidas en UI
        if (/^(#[a-zA-Z0-9_-]+|\.[a-zA-Z0-9_-]+|\[[^\]]+\]|[a-z][a-zA-Z0-9_-]*)$/.test(inner)) continue;
        if (/^[A-Z0-9_]+$/.test(inner) && !/^(MODIFICADO_EN_ERP|FALTA_EN_INFORME|DESAPARECIDO_EN_ERP|EQUIVALENTE)$/.test(inner)) continue;
        if (/^(MODIFICADO_EN_ERP|FALTA_EN_INFORME|DESAPARECIDO_EN_ERP|EQUIVALENTE|STOCK_INICIAL|RECUENTO|REPROCESO|DEUDA|PENDIENTE)$/.test(inner) && /===|!==|\.get\(|value=|clave|tipo\s*:|accion/.test(codeOnly)) continue;
        if (relPath === 'ui/comun.html' && /ESTADOS_LEGIBLES|MOTIVOS_LEGIBLES/.test(src.slice(0, s + chunk.indexOf(ln))) && /^\s*[A-Z_]+\s*:/.test(codeOnly)) continue;

        // Comprobar atributos visibles dentro de cadenas HTML en JS (placeholder, title, aria-label)
        const jsAttrRe = /\b(placeholder|title|aria-label)\s*=\s*"([^"]*)"/gi;
        let jam;
        while ((jam = jsAttrRe.exec(inner)) !== null) {
          const pa = textoVisibleTieneProhibidos(jam[2]);
          if (pa) hits.push({ line: baseLine + idx, type: `js-attr:${jam[1]}`, match: pa, text: jam[2] });
        }

        // Quitar etiquetas HTML completas Y colas parciales de apertura (<tag attr="... ) o atributos iniciales (...=">)
        let visiblePart = inner
          .replace(/<[^>]+>/g, ' ')
          .replace(/<[a-zA-Z][a-zA-Z0-9-]*\b[^>]*$/g, ' ')
          .replace(/^[^<]*>/g, ' ')
          .trim();
        // Si es un fragmento puro de atributos sin texto real tras cerrar etiqueta (e.g. '" class="sl-cuadre-..." type="text" ...')
        if (/^[^<>]*\b(class|id|for|name|value|type|data-[a-z0-9-]+|aria-[a-z0-9-]+)\s*=/.test(inner) && !/>[^<]+$/.test(inner) && !/^[^<=]+</.test(inner)) {
          visiblePart = '';
        }
        const p = textoVisibleTieneProhibidos(visiblePart);
        if (p) {
          hits.push({ line: baseLine + idx, type: 'js-visible', match: p, text: visiblePart.slice(0, 120) });
        }
      }
    });
  }

  return hits;
}

console.log('================================================================');
console.log(' TEST SUITE T-085 — TODA LA APP EN LENGUAJE DE ALMACÉN');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Aceptación 1: HTML y textos visibles de pantallas sin términos prohibidos
// ---------------------------------------------------------------------------
runTest('1. Todas las pantallas HTML y JS visibles usan lenguaje de almacén sin términos prohibidos', () => {
  const archivos = [
    'Index.html',
    ...fs.readdirSync(path.join(SRC, 'ui')).filter(f => f.endsWith('.html')).sort().map(f => `ui/${f}`)
  ];

  const todosLosFallos = [];
  for (const rel of archivos) {
    const hits = escanearHtmlVisible(rel);
    for (const h of hits) {
      todosLosFallos.push(`${rel}:${h.line} [${h.type}] (${h.match}): ${h.text}`);
    }
  }

  assert.strictEqual(
    todosLosFallos.length,
    0,
    `Se encontraron términos prohibidos en textos visibles:\n${todosLosFallos.join('\n')}`
  );

  // Comprobar términos positivos obligatorios en pantallas clave
  const indexHtml = fs.readFileSync(path.join(SRC, 'Index.html'), 'utf8');
  assert.ok(indexHtml.includes('Pasar informes'), 'Index debe mostrar Pasar informes');
  assert.ok(indexHtml.includes('Por decidir'), 'Index debe mostrar Por decidir');
  assert.ok(indexHtml.includes('Historial'), 'Index debe mostrar Historial');
  assert.ok(indexHtml.includes('Contar'), 'Index debe mostrar Contar');
  assert.ok(indexHtml.includes('Diferencias'), 'Index debe mostrar Diferencias');
  assert.ok(indexHtml.includes('Recuento inicial'), 'Index debe mostrar Recuento inicial');

  const descHtml = fs.readFileSync(path.join(SRC, 'ui', 'descuadres.html'), 'utf8');
  assert.ok(descHtml.includes('Lo más antiguo primero'), 'descuadres.html debe decir Lo más antiguo primero');

  const daHtml = fs.readFileSync(path.join(SRC, 'ui', 'destrio-ajuste.html'), 'utf8');
  assert.ok(daHtml.includes('Corrección'), 'destrio-ajuste.html debe usar Corrección');
  assert.ok(daHtml.includes('lo más antiguo primero'), 'destrio-ajuste.html debe decir lo más antiguo primero');
});

// ---------------------------------------------------------------------------
// 2. Aceptación 2: Salidas de servidor (Parte, Cierre, Resumen, Inicio, Previsualización)
// ---------------------------------------------------------------------------
runTest('2. Parte, Cierre, Resumen, Inicio y Previsualización devuelven textos limpios sin códigos ni términos técnicos', () => {
  const ctx = crearEntorno();
  const repo = ctx.repo;
  const cat = new CatalogoService({ repository: repo });
  const movSvc = ctx.movService;
  const pendSvc = new PendientesService({ repository: repo, lockService: ctx.lockService, movementService: movSvc, catalogoService: cat });
  const impSvc = new ImportacionService({
    repository: repo,
    lockService: ctx.lockService,
    movementService: movSvc,
    catalogoService: cat,
    pendientesService: pendSvc
  });

  repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', activo: true },
    { nombre: 'FAMILIA', activo: true },
    { nombre: 'TIPO', activo: true },
    { nombre: 'COLOR', activo: true }
  ]);
  repo.saveReglasClasificacion([
    { id: 'R1', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE ALFA', valor: 'SI', activo: true },
    { id: 'R2', prioridad: 2, atributo: 'FAMILIA', articulo_contiene: 'TOMATE ALFA', valor: 'ALFA', activo: true },
    { id: 'R3', prioridad: 3, atributo: 'TIPO', articulo_contiene: 'TOMATE ALFA', valor: 'Rama', activo: true },
    { id: 'R4', prioridad: 4, atributo: 'COLOR', articulo_contiene: 'TOMATE ALFA', valor: '#4FA37C', activo: true }
  ]);

  // Movimiento manual de recuento (cuadre) -> capa de ajuste
  movSvc.registrarAjuste({
    codigo_articulo: 'TOMATE ALFA',
    codigo_envase: 'CAJA 40X30',
    cajas: 10,
    signo: 1,
    motivo: 'RECUENTO',
    fecha: '2026-12-10',
    observaciones: 'Conteo de cámara'
  }, 'ana@test');

  // Pendientes ficticios: MODIFICADO_EN_ERP y STOCK_INSUFICIENTE
  repo.savePendientes([
    {
      id_pendiente: 'P-MOD-1',
      tipo_doc: 'SALIDA',
      serie: 'AVT1',
      numero: '100',
      fecha_negocio: '2026-12-10',
      articulo: 'TOMATE ALFA',
      envase: 'CAJA 40X30',
      cajas: 4,
      motivo: 'MODIFICADO_EN_ERP',
      estado: 'PENDIENTE'
    },
    {
      id_pendiente: 'P-STK-1',
      tipo_doc: 'SALIDA',
      serie: 'AVT1',
      numero: '101',
      fecha_negocio: '2026-12-10',
      articulo: 'TOMATE ALFA',
      envase: 'CAJA 40X30',
      cajas: 6,
      motivo: 'STOCK_INSUFICIENTE',
      estado: 'PENDIENTE'
    }
  ]);

  // Deuda abierta en CONFECCIONES_PENDIENTES
  repo.appendConfeccionesPendientes([{
    id: 'CP-1',
    fecha: '2026-12-10',
    serie: 'AVT1',
    numero: '102',
    linea: 1,
    destino_articulo: 'TOMATE ALFA 500G',
    destino_envase: 'EPS 106',
    cajas: 5,
    estado: 'DEUDA',
    resuelta_por: '',
    resuelta_en: '',
    ids_movimientos: '',
    nota: ''
  }]);

  // Previsualización de ventas con posible doble resta tras recuento
  const csvVentas = [
    'Fecha;Albarán;NombreCliente;NombreArticulo;NroEnvases;NombreEnvase',
    '10/12/2026;AVT1/200 (1);CLIENTE UNO;TOMATE ALFA;2,000;CAJA 40X30'
  ].join('\n') + '\n';
  const prev = impSvc.previsualizar(csvVentas);

  const reloj = () => new Date('2026-12-10T20:00:00Z');
  const inicioSvc = new InicioService({ repository: repo, reloj });
  const inicio = inicioSvc.obtenerInicio({ hoy: '2026-12-10', sinCache: true });

  const cierreSvc = new CierreService({ repository: repo, movementService: movSvc, reloj });
  const cierre = cierreSvc.obtenerCierre('2026-12-10');

  const resumenSvc = new ResumenNocheService({ repository: repo, catalogoService: cat, reloj });
  const resumen = resumenSvc.resumen('2026-12-10');

  const parteSvc = new ParteService({ inicioService: inicioSvc, cierreService: cierreSvc, repository: repo, clock: reloj });
  const parte = parteSvc.generarParte('2026-12-10');
  const parteMovil = parteSvc.obtenerParteMovil({ fecha: '2026-12-10' });

  const textosVisibles = [
    parte.texto,
    parteMovil.texto_largo,
    parteMovil.texto_corto,
    parteMovil.pendientes_texto,
    parteMovil.importado_texto,
    cierre.siguiente_titulo,
    ...(cierre.pasos || []).flatMap(p => [
      p.titulo,
      p.detalle,
      p.motivo,
      p.recepciones && p.recepciones.titulo,
      p.recepciones && p.recepciones.detalle,
      p.recepciones && p.recepciones.motivo,
      p.ventas && p.ventas.titulo,
      p.ventas && p.ventas.detalle,
      p.ventas && p.ventas.motivo
    ]),
    inicio.resumen_hoy && inicio.resumen_hoy.texto,
    ...((inicio.variedades || []).flatMap(v => (v.partidas || []).map(p => p.origen))),
    ...((resumen.avisos && resumen.avisos.plantilla_salidas) || []).map(x => x.texto),
    ...(prev.avisos || [])
  ].filter(Boolean);

  for (const txt of textosVisibles) {
    const prohibido = textoVisibleTieneProhibidos(txt);
    assert.strictEqual(prohibido, null, `Texto de servidor con término prohibido (${prohibido}): "${txt}"`);
    assert.strictEqual(
      /\b(MODIFICADO_EN_ERP|FALTA_EN_INFORME|DESAPARECIDO_EN_ERP|STOCK_INSUFICIENTE|SEGUIMIENTO_DESCONOCIDO|ENVASE_CRUZADO|DEUDA_COMPENSABLE)\b/.test(txt),
      false,
      `Texto de servidor expone código interno: "${txt}"`
    );
  }

  assert.ok(parte.texto.includes('Informes pasados hasta:'), 'Parte debe incluir «Informes pasados hasta:»');
  assert.ok(parte.texto.includes('Cambiados en Hispatec'.toLowerCase()) || parte.texto.includes('cambiado en Hispatec') || parte.texto.includes('cambiados en Hispatec'),
    'Parte debe traducir MODIFICADO_EN_ERP a Cambiado(s) en Hispatec');
});

// ---------------------------------------------------------------------------
// 3. Aceptación 3: Paridad servidor / cliente para textoAlmacen y motivos
// ---------------------------------------------------------------------------
runTest('3. Servidor (NombresLegibles) y cliente (SLComun) devuelven el mismo textoAlmacen para todos los códigos', () => {
  const comunJs = fs.readFileSync(path.join(SRC, 'ui', 'comun.html'), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const sb = { window: {}, Date, Math, Number, String, Object, Array, Set, Map, JSON };
  vm.createContext(sb);
  vm.runInContext(comunJs, sb);
  const SLComun = sb.window.SLComun;

  const codigos = [
    ...Object.keys(NombresLegibles.ESTADOS_LEGIBLES),
    ...Object.keys(NombresLegibles.MOTIVOS_LEGIBLES),
    'codigo_desconocido',
    ''
  ];

  for (const c of codigos) {
    const srv = NombresLegibles.textoAlmacen_(c);
    const cli = SLComun.textoAlmacen(c);
    assert.strictEqual(srv, cli, `Diferencia en textoAlmacen('${c}'): servidor="${srv}" vs cliente="${cli}"`);
  }

  assert.strictEqual(SLComun.textoAlmacen('MODIFICADO_EN_ERP'), 'Cambiado en Hispatec');
  assert.strictEqual(SLComun.textoAlmacen('FALTA_EN_INFORME'), 'No viene en el informe');
  assert.strictEqual(SLComun.textoAlmacen('DESAPARECIDO_EN_ERP'), 'Borrado en Hispatec');
  assert.strictEqual(SLComun.textoAlmacen('EQUIVALENTE'), 'Misma mercancía, otra caja');
  assert.strictEqual(SLComun.textoAlmacen('DEUDA'), 'Vendido sin stock apuntado');
  assert.strictEqual(SLComun.textoAlmacen('STOCK_INSUFICIENTE'), 'Vendido sin stock apuntado');
  assert.strictEqual(SLComun.textoAlmacen('PENDIENTE'), 'Por decidir');
  assert.strictEqual(SLComun.textoAlmacen('PENDIENTE_ORIGEN'), '¿De dónde salió?');
  assert.strictEqual(SLComun.textoAlmacen('BAJO_PEDIDO'), 'Se hace para el pedido');
  assert.strictEqual(SLComun.textoAlmacen('SEGUIMIENTO_SI'), 'Se controla');
  assert.strictEqual(SLComun.textoAlmacen('SEGUIMIENTO_NO'), 'No se controla');
  assert.strictEqual(SLComun.textoAlmacen('ROJO'), 'Importante');
  assert.strictEqual(SLComun.textoAlmacen('AMBAR'), 'Para revisar');
  assert.strictEqual(SLComun.textoAlmacen('STOCK_INICIAL'), 'Recuento inicial');
  assert.strictEqual(SLComun.textoAlmacen('FIFO'), 'Lo más antiguo primero');
  assert.strictEqual(SLComun.textoAlmacen('RENDIMIENTO'), 'Cajas que salen de una');

  for (const k of Object.keys(NombresLegibles.MOTIVOS_LEGIBLES)) {
    assert.strictEqual(NombresLegibles.motivoLegible_(k), SLComun.motivoLegible(k), `Paridad motivoLegible('${k}')`);
  }
});

// ---------------------------------------------------------------------------
// 4. Aceptación 4: Prompt del asistente y GUIA_USO.md
// ---------------------------------------------------------------------------
runTest('4. El asistente incluye la tabla de vocabulario de almacén y la orden de usarla siempre', () => {
  const agenteJs = fs.readFileSync(path.join(SRC, 'agente', 'AgenteNucleo.js'), 'utf8');
  const matchSys = agenteJs.match(/const PROMPT_SISTEMA_\s*=\s*\[([\s\S]*?)\]\.join\('\\n'\);/);
  assert.ok(matchSys, 'Debe existir PROMPT_SISTEMA_ en AgenteNucleo.js');
  const prompt = matchSys[1];

  const terminosEsperados = [
    'Pasar los informes',
    'Revisar antes de pasar',
    'Vendido sin stock apuntado',
    'Por decidir',
    'Partida',
    'Historial',
    'Cambio',
    'Corrección',
    'Contar',
    'Diferencia(s)',
    'Cambiado en Hispatec',
    'No viene en el informe',
    'Borrado en Hispatec',
    'Se controla / No se controla',
    'Cajas que salen de una',
    'Misma mercancía, otra caja',
    'Se hace para el pedido',
    '¿De dónde salió?',
    'Lo más antiguo primero',
    'Importante / Para revisar',
    'Recuento inicial'
  ];

  for (const termino of terminosEsperados) {
    assert.ok(prompt.includes(termino), `PROMPT_SISTEMA_ debe incluir el término «${termino}»`);
  }
  assert.ok(/LENGUAJE DE ALMACÉN OBLIGATORIO/i.test(prompt) && /NUNCA uses los términos técnicos/i.test(prompt),
    'PROMPT_SISTEMA_ debe ordenar al asistente usar solo el vocabulario de almacén con el usuario');

  const guia = fs.readFileSync(path.join(ROOT, 'docs', 'GUIA_USO.md'), 'utf8');
  assert.ok(guia.includes('Pasar informes'), 'GUIA_USO.md debe usar Pasar informes');
  assert.ok(guia.includes('Por decidir'), 'GUIA_USO.md debe usar Por decidir');
  assert.ok(guia.includes('Historial'), 'GUIA_USO.md debe usar Historial');
  assert.ok(guia.includes('Lo más antiguo primero') || guia.includes('lo más antiguo primero'), 'GUIA_USO.md debe usar lo más antiguo primero');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-085: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
