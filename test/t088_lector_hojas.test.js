/**
 * T-088 — Lector de hojas de muelle (parte sin IA).
 * Hojas sintéticas: datos inventados, perspectiva, sombra y papel curvado. Sin dependencias.
 */
'use strict';
const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const zlib = require('zlib');

const DIR = path.join(__dirname, 'fixtures', 'hojas');
const html = fs.readFileSync(path.join(__dirname, '..', 'src', 'ui', 'lector-hojas.html'), 'utf8');
const codigo = html.replace(/^\s*<script>/, '').replace(/<\/script>\s*$/, '');
const nav = {};
vm.runInThisContext('(function (self, module, exports, define) {' + codigo + '\n})')(nav); // como en el navegador: sin module ni require

let ok = 0, mal = 0;
function prueba(nombre, fn) {
  try { fn(); ok++; console.log('  ✓ ' + nombre); } catch (e) { mal++; console.error('  ✗ ' + nombre + '\n    ' + e.message); }
}
function imagen(archivo) {
  const b = zlib.gunzipSync(fs.readFileSync(path.join(DIR, archivo)));
  const width = b.readUInt32LE(0), height = b.readUInt32LE(4), data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < width * height; i++) { data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = b[8 + i]; data[i * 4 + 3] = 255; }
  return { data, width, height };
}
const leer = im => nav.LectorHojas.leer(im, nav.PLANTILLAS_HOJAS, nav.jsQR);
const plano = x => JSON.parse(JSON.stringify(x));

prueba('El paquete define jsQR, LectorHojas y 13 plantillas con 4 esquinas', () => {
  assert.strictEqual(typeof nav.jsQR, 'function');
  const P = nav.PLANTILLAS_HOJAS; assert.strictEqual(Object.keys(P).length, 13);
  Object.keys(P).forEach(k => { assert.strictEqual(P[k].esq.length, 4, k); assert.strictEqual(P[k].cod, k); });
});
JSON.parse(fs.readFileSync(path.join(DIR, 'esperado.json'), 'utf8')).forEach(c => {
  prueba(c.codigo + ': filas, casillas, X y palé exactos', () => {
    const r = leer(imagen(c.archivo)); assert.ok(r.ok, r.error); assert.strictEqual(r.codigo, c.codigo);
    const real = {}; r.filas.forEach(f => { real[f.fila] = { leer: plano(f.leer), x: plano(f.x), pale: f.pale || '' }; });
    assert.deepStrictEqual(real, c.filas);
    if (c.cabecera) { assert.strictEqual(r.cabecera.map(Number).join(''), c.cabecera, 'cabecera corrida'); assert.ok(r.encaje_cabecera > 0.45); }
    r.recortes.forEach(q => assert.ok(q.r[2] > 5 && q.r[3] > 5 && q.r[0] >= 0 && q.r[1] >= 0, q.id));
  });
});
prueba('Las láminas llevan todos los recortes, una vez, dentro de la hoja y sin pisarse', () => {
  const r = leer(imagen('entrada_htoro.gris.gz')), pags = nav.LectorHojas.componerLaminas(r), c = pags.flatMap(p => p.celdas);
  assert.deepStrictEqual(plano(c.map(q => q.id)), plano(r.recortes.map(q => q.id)));
  pags.forEach(p => { assert.ok(p.alto <= 1500 && p.ancho === 1500); p.celdas.forEach(q => {
    assert.ok(q.origen.x + q.origen.w <= r.hoja.width && q.origen.y + q.origen.h <= r.hoja.height, q.id);
    assert.ok(q.destino.x + q.destino.w <= p.ancho && q.destino.h <= 84, q.id); }); });
  const ag = r.recortes.filter(q => q.campo === 'agricultor').map(q => q.posicion); assert.deepStrictEqual(plano(ag), [0, 1, 2]);
  assert.ok(r.recortes.filter(q => /^f/.test(q.id)).every(q => q.tipo === 'cajas' || q.tipo === 'kilos'));
});
prueba('Foto sin hoja: error claro, sin excepción', () => {
  const d = new Uint8ClampedArray(600 * 800 * 4).fill(200), r = leer({ data: d, width: 600, height: 800 });
  assert.strictEqual(r.ok, false); assert.ok(/QR/.test(r.error));
});
prueba('Hoja cortada (falta una esquina): no se inventa nada', () => {
  const im = imagen('entrada_htoro.gris.gz'), h = Math.round(im.height * 0.8);
  const r = leer({ data: im.data.slice(0, im.width * h * 4), width: im.width, height: h });
  assert.strictEqual(r.ok, false); assert.ok(/esquina/i.test(r.error));
});
console.log(`\nT-088 lector: ${ok} bien, ${mal} mal`);
if (mal) process.exit(1);
