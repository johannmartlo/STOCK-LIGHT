/**
 * STOCK-LIGHT — CalibreCategoria.js
 * Extracción de categoría comercial y calibre a partir de la denominación del artículo (D-029).
 */

/**
 * Normaliza cadenas de texto para extracción de calibre y categoría:
 * Mayúsculas, sin acentos (NFD), signos de puntuación a espacio y espacios colapsados.
 * @param {string} text
 * @returns {string}
 * @private
 */
function normalizarTextoCalibre_(text) {
  if (!text) return '';
  return String(text)
    .toUpperCase()
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .replace(/(\d)[,.](\d)/g, '$1.$2')
    .replace(/[,;]/g, ' ')
    .replace(/\.(?!\d)/g, ' ')
    .replace(/(^|\s)\./g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Comprueba si un token individual sigue una forma válida de calibre (T-055 D2):
 * `S/C`, `G+`, `M+`, combinaciones con barra (`GG/GGG`, `M/MM`), `UND`/`UNID` o `\d+G`/`\d+KG`.
 * @param {string} token
 * @returns {boolean}
 * @private
 */
function _esTokenCalibre_(token) {
  if (!token) return false;
  if (token === 'S/C') return true;
  if (/^(?:G+|M+)(?:\/(?:G+|M+))*$/.test(token)) return true;
  if (/^(?:UND|UNID)$/.test(token)) return true;
  if (/^\d+(?:\.\d+)?(?:G|KG)$/.test(token)) return true;
  return false;
}

/**
 * Extrae categoría comercial y calibre a partir de la denominación del artículo (T-055 D2).
 * Sin reglas por nombre de producto: la categoría sale solo de EXTRA, II o I como palabras sueltas,
 * y el calibre por forma del token.
 * @param {string} nombreArticulo
 * @returns {{ categoria: string, calibre: string, calibreCategoria: string }}
 */
function extraerCalibreYCategoria(nombreArticulo) {
  const norm = normalizarTextoCalibre_(nombreArticulo);
  if (!norm) {
    return { categoria: 'S/C', calibre: 'S/C', calibreCategoria: 'S/C' };
  }

  // 1. Detección de Categoría (solo palabras sueltas EXTRA, II o I; sin nombres de producto)
  let categoria = 'ESTÁNDAR';
  if (/\bEXTRA\b/.test(norm)) {
    categoria = 'EXTRA';
  } else if (/\bII\b/.test(norm)) {
    categoria = '2ª CATEGORÍA (II)';
  } else if (/\bI\b/.test(norm)) {
    categoria = '1ª CATEGORÍA (I)';
  }

  // 2. Detección de Calibre por patrón (de derecha a izquierda)
  let calibre = '';
  const tokens = norm.split(' ');
  for (let i = tokens.length - 1; i >= 0; i--) {
    const t = tokens[i].replace(/[(),;]/g, '');
    if (_esTokenCalibre_(t)) {
      calibre = t;
      break;
    }
  }

  if (!calibre) {
    const matchKg = norm.match(/\b(\d+(?:\.\d+)?\s*(?:KG|G))\b/);
    if (matchKg) {
      calibre = matchKg[1];
    } else {
      calibre = 'S/C';
    }
  }

  const calibreCategoria = (categoria && calibre !== 'S/C') ? `${categoria} - ${calibre}` : categoria;

  return { categoria, calibre, calibreCategoria };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    extraerCalibreYCategoria
  };
}
