/**
 * T-045b — Prueba de compatibilidad de sintaxis con Google Apps Script
 *
 * Google Apps Script (clasp push) no admite campos de clase ES2022
 * (`static nombre = ...`, campos privados `#nombre`, etc.).
 * Esta prueba recorre todos los archivos `.js` de `src/` y falla si detecta
 * campos de clase no admitidos.
 */

const fs = require('fs');
const path = require('path');

const SRC_DIR = path.resolve(__dirname, '..', 'src');

function listarJsRecursivo(dir) {
  const resultado = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      resultado.push(...listarJsRecursivo(fullPath));
    } else if (entry.isFile() && entry.name.endsWith('.js')) {
      resultado.push(fullPath);
    }
  }
  return resultado.sort((a, b) => a.localeCompare(b));
}

/**
 * Busca campos de clase no admitidos por Apps Script dentro de declaraciones `class`:
 *  - `static nombre = ...`
 *  - `#nombre` (campos o métodos privados)
 *
 * @param {string} codigo
 * @returns {Array<{linea: number, texto: string, motivo: string}>}
 */
function detectarCamposDeClase(codigo) {
  const lineas = String(codigo || '').split(/\r?\n/);
  const hallazgos = [];

  // Pila de profundidades de llaves donde empieza cada clase
  const clasesActivas = [];
  let braceDepth = 0;
  let esperandoLlaveClase = false;
  let enComentarioBloque = false;

  const reInicioClase = /(?:^|[^\w$.])class(?:\s+[A-Za-z_$][\w$]*)?(?:\s+extends\s+[^\s{]+)?\s*(?=\{|$)/;
  const reStaticField = /^\s*static\s+[A-Za-z_$][\w$]*\s*=/;
  const rePrivateMember = /^\s*(?:static\s+)?#[A-Za-z_$][\w$]*/;

  for (let i = 0; i < lineas.length; i++) {
    const raw = lineas[i];
    let sinComentarios = '';
    let idx = 0;

    // Quitar comentarios /* ... */ y // ... conservando la estructura de líneas
    while (idx < raw.length) {
      if (enComentarioBloque) {
        const fin = raw.indexOf('*/', idx);
        if (fin === -1) {
          idx = raw.length;
        } else {
          enComentarioBloque = false;
          idx = fin + 2;
        }
      } else {
        const ch = raw[idx];
        const next = raw[idx + 1];
        if (ch === '/' && next === '*') {
          enComentarioBloque = true;
          idx += 2;
        } else if (ch === '/' && next === '/') {
          break;
        } else {
          sinComentarios += ch;
          idx++;
        }
      }
    }

    const limpia = sinComentarios.trim();

    // Si estamos dentro de una clase (y en el nivel directo del cuerpo de la clase), comprobar campos
    const dentroDeClase = clasesActivas.length > 0;
    const nivelCuerpoClase = dentroDeClase && braceDepth === clasesActivas[clasesActivas.length - 1];

    if (nivelCuerpoClase && limpia.length > 0) {
      if (reStaticField.test(sinComentarios)) {
        hallazgos.push({
          linea: i + 1,
          texto: raw.trim(),
          motivo: 'Campo estático de clase (static nombre = ...) no admitido por Apps Script'
        });
      } else if (rePrivateMember.test(sinComentarios)) {
        hallazgos.push({
          linea: i + 1,
          texto: raw.trim(),
          motivo: 'Campo o miembro privado de clase (#nombre) no admitido por Apps Script'
        });
      }
    }

    // Detectar inicio de clase en esta línea
    if (reInicioClase.test(sinComentarios)) {
      esperandoLlaveClase = true;
    }

    // Actualizar conteo de llaves ignorando literales de cadena simples/dobles/backticks en la línea
    let quote = null;
    let escape = false;
    for (let k = 0; k < sinComentarios.length; k++) {
      const c = sinComentarios[k];
      if (quote) {
        if (escape) {
          escape = false;
        } else if (c === '\\') {
          escape = true;
        } else if (c === quote) {
          quote = null;
        }
        continue;
      }
      if (c === '"' || c === "'" || c === '`') {
        quote = c;
      } else if (c === '{') {
        braceDepth++;
        if (esperandoLlaveClase) {
          clasesActivas.push(braceDepth);
          esperandoLlaveClase = false;
        }
      } else if (c === '}') {
        if (clasesActivas.length > 0 && braceDepth === clasesActivas[clasesActivas.length - 1]) {
          clasesActivas.pop();
        }
        braceDepth = Math.max(0, braceDepth - 1);
      }
    }
  }

  return hallazgos;
}

// ============================================================================
// EJECUCIÓN DE PRUEBAS
// ============================================================================

let passed = 0;
let failed = 0;

function test(nombre, fn) {
  try {
    fn();
    console.log(`✅ ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`❌ ${nombre}: ${err.message}`);
    failed++;
  }
}

console.log('=== T-045b: Compatibilidad de sintaxis Apps Script ===\n');

test('Detector identifica campos estáticos (static x = ...)', () => {
  const muestra = [
    'class Ejemplo {',
    '  static _contador = 0;',
    '  static ok() { return 1; }',
    '}'
  ].join('\n');
  const h = detectarCamposDeClase(muestra);
  if (h.length !== 1 || h[0].linea !== 2) {
    throw new Error(`Esperado 1 hallazgo en línea 2, obtenido: ${JSON.stringify(h)}`);
  }
});

test('Detector identifica campos privados (#nombre)', () => {
  const muestra = [
    'class Ejemplo {',
    '  #secreto = 42;',
    '  static #otro = 1;',
    '  metodo() { return 0; }',
    '}'
  ].join('\n');
  const h = detectarCamposDeClase(muestra);
  if (h.length !== 2 || h[0].linea !== 2 || h[1].linea !== 3) {
    throw new Error(`Esperados 2 hallazgos en líneas 2 y 3, obtenido: ${JSON.stringify(h)}`);
  }
});

test('Detector permite métodos estáticos y asignaciones fuera de la clase', () => {
  const muestra = [
    'class Ejemplo {',
    '  constructor() { this.a = 1; }',
    '  static getValor() { return Ejemplo._valor; }',
    '}',
    'Ejemplo._valor = 0;'
  ].join('\n');
  const h = detectarCamposDeClase(muestra);
  if (h.length !== 0) {
    throw new Error(`Esperados 0 hallazgos, obtenido: ${JSON.stringify(h)}`);
  }
});

test('Todos los .js de src/ están libres de campos de clase no admitidos por Apps Script', () => {
  const archivos = listarJsRecursivo(SRC_DIR);
  if (archivos.length === 0) {
    throw new Error('No se encontraron archivos .js en src/');
  }
  const errores = [];
  for (const archivo of archivos) {
    const contenido = fs.readFileSync(archivo, 'utf8');
    const hallazgos = detectarCamposDeClase(contenido);
    for (const h of hallazgos) {
      const rel = path.relative(path.resolve(__dirname, '..'), archivo);
      errores.push(`${rel}:${h.linea} — ${h.motivo}: ${h.texto}`);
    }
  }
  if (errores.length > 0) {
    throw new Error(`Se encontraron ${errores.length} campo(s) de clase no admitido(s):\n  - ${errores.join('\n  - ')}`);
  }
});

console.log(`\nResumen T-045b: ${passed} SUPERADAS, ${failed} FALLIDAS`);
if (failed > 0) {
  process.exit(1);
}
