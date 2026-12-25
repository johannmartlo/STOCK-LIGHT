/**
 * STOCK-LIGHT — ClaveSegura.js (T-087)
 *
 * Primitivas criptográficas en JavaScript puro (SHA-256, HMAC-SHA256 y
 * PBKDF2-HMAC-SHA256) y validación de usuarios y contraseñas.
 *
 * Todas las funciones terminan en "_" para que Apps Script no las exponga
 * como endpoints públicos de google.script.run (T-023 / T-074).
 */

const CLAVE_PBKDF2_ITERACIONES_ = 30000;
const CLAVE_PBKDF2_BYTES_ = 32;
const CLAVE_SECRETO_PROP_ = 'CLAVE_SECRETO_APP';

const SHA256_K_ = new Int32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
]);

const SHA256_INIT_ = new Int32Array([
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
]);

const CLAVES_COMUNES_ = new Set([
  '12345678', '123456789', '1234567890', '87654321', '00000000', '11111111',
  'password', 'password1', 'password123', 'contraseña', 'contrasena', 'contraseñas',
  'qwertyui', 'qwerty123', 'admin123', 'administrador', 'tomates1', 'tomates12',
  'tomates123', 'stocklight', 'stocklight1', 'stocklight123', 'almacen1', 'almacen123',
  'welcome1', 'letmein1', 'abcdef12', 'abcd1234', 'iloveyou', '12341234'
]);

const ALFABETO_PROVISIONAL_ = 'abcdefghjkmnpqrstuvwxyz23456789';

/**
 * Codifica una cadena JS (UTF-16) a Uint8Array UTF-8, incluyendo pares sustitutos (emojis).
 *
 * @param {string|Uint8Array} entrada
 * @returns {Uint8Array}
 */
function _utf8BytesClave_(entrada) {
  if (entrada instanceof Uint8Array) return entrada;
  const str = String(entrada === null || entrada === undefined ? '' : entrada);
  const bytes = [];
  for (let i = 0; i < str.length; i++) {
    let cp = str.charCodeAt(i);
    if (cp >= 0xd800 && cp <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(i + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        cp = ((cp - 0xd800) << 10) + (next - 0xdc00) + 0x10000;
        i++;
      }
    }
    if (cp < 0x80) {
      bytes.push(cp);
    } else if (cp < 0x800) {
      bytes.push(0xc0 | (cp >> 6), 0x80 | (cp & 0x3f));
    } else if (cp < 0x10000) {
      bytes.push(0xe0 | (cp >> 12), 0x80 | ((cp >> 6) & 0x3f), 0x80 | (cp & 0x3f));
    } else {
      bytes.push(
        0xf0 | (cp >> 18),
        0x80 | ((cp >> 12) & 0x3f),
        0x80 | ((cp >> 6) & 0x3f),
        0x80 | (cp & 0x3f)
      );
    }
  }
  return new Uint8Array(bytes);
}

/**
 * Convierte Uint8Array a hexadecimal minúsculas.
 *
 * @param {Uint8Array} bytes
 * @returns {string}
 */
function _bytesAHexClave_(bytes) {
  let out = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    out += (b < 16 ? '0' : '') + b.toString(16);
  }
  return out;
}

/**
 * Comprime un bloque de 64 bytes (16 palabras de 32 bits big-endian en w[0..15])
 * actualizando el estado `h` in-place.
 *
 * @param {Int32Array} h - Estado de 8 palabras
 * @param {Int32Array} w - Buffer de trabajo de 64 palabras (las 16 primeras ya cargadas)
 */
function _sha256CompressWords_(h, w) {
  const K = SHA256_K_;
  for (let i = 16; i < 64; i++) {
    const w15 = w[i - 15];
    const w2 = w[i - 2];
    const s0 = ((w15 >>> 7) | (w15 << 25)) ^ ((w15 >>> 18) | (w15 << 14)) ^ (w15 >>> 3);
    const s1 = ((w2 >>> 17) | (w2 << 15)) ^ ((w2 >>> 19) | (w2 << 13)) ^ (w2 >>> 10);
    w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
  }

  let a = h[0];
  let b = h[1];
  let c = h[2];
  let d = h[3];
  let e = h[4];
  let f = h[5];
  let g = h[6];
  let hh = h[7];

  for (let i = 0; i < 64; i++) {
    const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
    const ch = (e & f) ^ ((~e) & g);
    const t1 = (hh + S1 + ch + K[i] + w[i]) | 0;
    const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
    const maj = (a & b) ^ (a & c) ^ (b & c);
    const t2 = (S0 + maj) | 0;

    hh = g;
    g = f;
    f = e;
    e = (d + t1) | 0;
    d = c;
    c = b;
    b = a;
    a = (t1 + t2) | 0;
  }

  h[0] = (h[0] + a) | 0;
  h[1] = (h[1] + b) | 0;
  h[2] = (h[2] + c) | 0;
  h[3] = (h[3] + d) | 0;
  h[4] = (h[4] + e) | 0;
  h[5] = (h[5] + f) | 0;
  h[6] = (h[6] + g) | 0;
  h[7] = (h[7] + hh) | 0;
}

/**
 * Carga 64 bytes desde `buf` en `offset` a las primeras 16 palabras de `w`.
 */
function _cargarBloqueW_(buf, offset, w) {
  for (let i = 0; i < 16; i++) {
    const j = offset + (i << 2);
    w[i] = (buf[j] << 24) | (buf[j + 1] << 16) | (buf[j + 2] << 8) | buf[j + 3];
  }
}

/**
 * SHA-256 sobre bytes partiendo de un estado inicial dado y un prefijo de longitud en bytes.
 * Devuelve un Int32Array de 8 palabras.
 *
 * @param {Int32Array} estadoBase
 * @param {number} bytesPrevios
 * @param {Uint8Array} datos
 * @param {Int32Array} w
 * @returns {Int32Array}
 */
function _sha256DesdeEstado_(estadoBase, bytesPrevios, datos, w) {
  const h = new Int32Array(estadoBase);
  const len = datos.length;
  let offset = 0;
  while (offset + 64 <= len) {
    _cargarBloqueW_(datos, offset, w);
    _sha256CompressWords_(h, w);
    offset += 64;
  }

  const resto = len - offset;
  const bloque = new Uint8Array(64);
  for (let i = 0; i < resto; i++) bloque[i] = datos[offset + i];
  bloque[resto] = 0x80;

  const totalBits = (bytesPrevios + len) * 8;
  if (resto >= 56) {
    _cargarBloqueW_(bloque, 0, w);
    _sha256CompressWords_(h, w);
    bloque.fill(0);
  }
  const hiBits = Math.floor(totalBits / 4294967296);
  const loBits = totalBits >>> 0;
  bloque[56] = (hiBits >>> 24) & 0xff;
  bloque[57] = (hiBits >>> 16) & 0xff;
  bloque[58] = (hiBits >>> 8) & 0xff;
  bloque[59] = hiBits & 0xff;
  bloque[60] = (loBits >>> 24) & 0xff;
  bloque[61] = (loBits >>> 16) & 0xff;
  bloque[62] = (loBits >>> 8) & 0xff;
  bloque[63] = loBits & 0xff;

  _cargarBloqueW_(bloque, 0, w);
  _sha256CompressWords_(h, w);
  return h;
}

/**
 * Convierte 8 palabras SHA-256 a Uint8Array(32).
 */
function _palabrasABytes32_(h) {
  const out = new Uint8Array(32);
  for (let i = 0; i < 8; i++) {
    const v = h[i];
    const j = i << 2;
    out[j] = (v >>> 24) & 0xff;
    out[j + 1] = (v >>> 16) & 0xff;
    out[j + 2] = (v >>> 8) & 0xff;
    out[j + 3] = v & 0xff;
  }
  return out;
}

/**
 * Precalcula los estados SHA-256 de ipad y opad para HMAC-SHA256 con la clave dada.
 *
 * @param {Uint8Array} keyBytes
 * @param {Int32Array} w
 * @returns {{ ipadState: Int32Array, opadState: Int32Array }}
 */
function _hmacPrecomputarEstados_(keyBytes, w) {
  let k = keyBytes;
  if (k.length > 64) {
    k = _palabrasABytes32_(_sha256DesdeEstado_(SHA256_INIT_, 0, k, w));
  }
  const ipad = new Uint8Array(64);
  const opad = new Uint8Array(64);
  for (let i = 0; i < 64; i++) {
    const kb = i < k.length ? k[i] : 0;
    ipad[i] = kb ^ 0x36;
    opad[i] = kb ^ 0x5c;
  }
  const ipadState = new Int32Array(SHA256_INIT_);
  _cargarBloqueW_(ipad, 0, w);
  _sha256CompressWords_(ipadState, w);

  const opadState = new Int32Array(SHA256_INIT_);
  _cargarBloqueW_(opad, 0, w);
  _sha256CompressWords_(opadState, w);

  return { ipadState, opadState };
}

/**
 * Calcula HMAC-SHA256 en hexadecimal minúsculas (JS puro).
 *
 * @param {string|Uint8Array} clave
 * @param {string|Uint8Array} mensaje
 * @returns {string}
 */
function hmacSha256Hex_(clave, mensaje) {
  const w = new Int32Array(64);
  const keyBytes = _utf8BytesClave_(clave);
  const msgBytes = _utf8BytesClave_(mensaje);
  const { ipadState, opadState } = _hmacPrecomputarEstados_(keyBytes, w);
  const inner = _sha256DesdeEstado_(ipadState, 64, msgBytes, w);

  // Outer: opadState (64 bytes) + inner (32 bytes) -> 96 bytes = 768 bits (0x300)
  const h = new Int32Array(opadState);
  for (let i = 0; i < 8; i++) w[i] = inner[i];
  w[8] = 0x80000000 | 0;
  w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0;
  w[15] = 0x00000300;
  _sha256CompressWords_(h, w);

  return _bytesAHexClave_(_palabrasABytes32_(h));
}

/**
 * Calcula PBKDF2-HMAC-SHA256 en hexadecimal minúsculas (JS puro, sin asignaciones en el bucle).
 *
 * @param {string|Uint8Array} password
 * @param {string|Uint8Array} salt
 * @param {number} [iterations=30000]
 * @param {number} [dkLen=32]
 * @returns {string}
 */
function pbkdf2Sha256Hex_(password, salt, iterations, dkLen) {
  const iters = Math.max(1, Number(iterations) || CLAVE_PBKDF2_ITERACIONES_);
  const outLen = Math.max(1, Number(dkLen) || CLAVE_PBKDF2_BYTES_);
  const passBytes = _utf8BytesClave_(password);
  const saltBytes = _utf8BytesClave_(salt);
  const w = new Int32Array(64);
  const { ipadState, opadState } = _hmacPrecomputarEstados_(passBytes, w);

  const numBlocks = Math.ceil(outLen / 32);
  const derived = new Uint8Array(numBlocks * 32);
  const saltConIndice = new Uint8Array(saltBytes.length + 4);
  saltConIndice.set(saltBytes, 0);

  const u = new Int32Array(8);
  const t = new Int32Array(8);
  const hTmp = new Int32Array(8);

  for (let block = 1; block <= numBlocks; block++) {
    saltConIndice[saltBytes.length] = (block >>> 24) & 0xff;
    saltConIndice[saltBytes.length + 1] = (block >>> 16) & 0xff;
    saltConIndice[saltBytes.length + 2] = (block >>> 8) & 0xff;
    saltConIndice[saltBytes.length + 3] = block & 0xff;

    // U1 = HMAC(password, salt || INT_32_BE(block))
    const inner1 = _sha256DesdeEstado_(ipadState, 64, saltConIndice, w);
    hTmp.set(opadState);
    for (let i = 0; i < 8; i++) w[i] = inner1[i];
    w[8] = 0x80000000 | 0;
    w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0;
    w[15] = 0x00000300;
    _sha256CompressWords_(hTmp, w);

    for (let i = 0; i < 8; i++) {
      u[i] = hTmp[i];
      t[i] = hTmp[i];
    }

    // U2 .. Uc (siempre 32 bytes de entrada -> 1 compresión inner + 1 compresión outer)
    for (let iter = 1; iter < iters; iter++) {
      hTmp.set(ipadState);
      for (let i = 0; i < 8; i++) w[i] = u[i];
      w[8] = 0x80000000 | 0;
      w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0;
      w[15] = 0x00000300;
      _sha256CompressWords_(hTmp, w);

      for (let i = 0; i < 8; i++) w[i] = hTmp[i];
      hTmp.set(opadState);
      w[8] = 0x80000000 | 0;
      w[9] = 0; w[10] = 0; w[11] = 0; w[12] = 0; w[13] = 0; w[14] = 0;
      w[15] = 0x00000300;
      _sha256CompressWords_(hTmp, w);

      for (let i = 0; i < 8; i++) {
        u[i] = hTmp[i];
        t[i] ^= hTmp[i];
      }
    }

    const baseOff = (block - 1) * 32;
    for (let i = 0; i < 8; i++) {
      const v = t[i];
      const j = baseOff + (i << 2);
      derived[j] = (v >>> 24) & 0xff;
      derived[j + 1] = (v >>> 16) & 0xff;
      derived[j + 2] = (v >>> 8) & 0xff;
      derived[j + 3] = v & 0xff;
    }
  }

  return _bytesAHexClave_(derived.subarray(0, outLen));
}

/**
 * Comparación de cadenas en tiempo constante.
 *
 * @param {string} a
 * @param {string} b
 * @returns {boolean}
 */
function _igualConstanteClave_(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

/**
 * Normaliza un nombre de usuario (B.3): minúsculas, sin tildes y sin espacios.
 *
 * @param {string} usuario
 * @returns {string}
 */
function normalizarUsuario_(usuario) {
  return String(usuario === null || usuario === undefined ? '' : usuario)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, '');
}

/**
 * Comprueba si un nombre de usuario ya normalizado cumple B.3 (3-30 chars [a-z0-9._-]).
 *
 * @param {string} usuarioNorm
 * @returns {boolean}
 */
function esUsuarioValido_(usuarioNorm) {
  return /^[a-z0-9._-]{3,30}$/.test(String(usuarioNorm || ''));
}

/**
 * Genera un nombre de usuario único a partir del nombre completo (G.3):
 * «Juan Alberto» -> juan.alberto; si existe, juan.alberto2, juan.alberto3...
 *
 * @param {string} nombre
 * @param {Set<string>|Array<string>} existentes
 * @returns {string}
 */
function generarUsuarioDesdeNombre_(nombre, existentes) {
  const usados = existentes instanceof Set
    ? existentes
    : new Set((Array.isArray(existentes) ? existentes : []).map(normalizarUsuario_).filter(Boolean));

  let base = String(nombre === null || nombre === undefined ? '' : nombre)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/\s+/g, '.')
    .replace(/[^a-z0-9._-]/g, '')
    .replace(/\.{2,}/g, '.')
    .replace(/^\.+|\.+$/g, '');

  if (base.length < 3) {
    base = (base + 'usuario').slice(0, 8);
  }
  if (base.length > 30) {
    base = base.slice(0, 30);
  }

  if (!usados.has(base)) return base;

  let n = 2;
  while (n < 10000) {
    const sufijo = String(n);
    const candidato = base.slice(0, 30 - sufijo.length) + sufijo;
    if (!usados.has(candidato)) return candidato;
    n += 1;
  }
  throw new Error('No se pudo generar un nombre de usuario único.');
}

/**
 * Valida una contraseña nueva según B.4 (sin recortar ni modificar).
 *
 * @param {string} clave
 * @param {string} [usuarioNorm]
 * @returns {{ ok: boolean, motivo?: string }}
 */
function validarContrasena_(clave, usuarioNorm) {
  if (typeof clave !== 'string') {
    return { ok: false, motivo: 'CLAVE_DEBIL' };
  }
  if (clave.length < 8 || clave.length > 64) {
    return { ok: false, motivo: 'CLAVE_DEBIL' };
  }
  if (new Set(clave).size <= 1) {
    return { ok: false, motivo: 'CLAVE_DEBIL' };
  }
  const claveMin = clave.toLowerCase();
  if (CLAVES_COMUNES_.has(claveMin)) {
    return { ok: false, motivo: 'CLAVE_DEBIL' };
  }
  const claveSinTildes = claveMin.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  if (CLAVES_COMUNES_.has(claveSinTildes)) {
    return { ok: false, motivo: 'CLAVE_DEBIL' };
  }
  const uNorm = normalizarUsuario_(usuarioNorm);
  if (uNorm && uNorm.length >= 3) {
    if (claveSinTildes.indexOf(uNorm) >= 0) {
      return { ok: false, motivo: 'CLAVE_DEBIL' };
    }
  }
  return { ok: true };
}

/**
 * Genera una contraseña provisional de 12 caracteres sin caracteres ambiguos (0/O, 1/l/I)
 * en grupos xxxx-xxxx-xxxx (G.2).
 *
 * @param {Function} randomUuidFn - Función que devuelve un UUID (o hex aleatorio)
 * @returns {string}
 */
function generarClaveProvisional_(randomUuidFn) {
  const gen = typeof randomUuidFn === 'function' ? randomUuidFn : function () {
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.getUuid === 'function') {
      return String(Utilities.getUuid());
    }
    if (typeof require !== 'undefined') {
      return String(require('crypto').randomUUID());
    }
    throw new Error('No hay generador aleatorio disponible.');
  };

  let hex = '';
  while (hex.length < 24) {
    hex += String(gen()).replace(/-/g, '').toLowerCase();
  }
  const chars = [];
  for (let i = 0; i < 12; i++) {
    const byteVal = parseInt(hex.slice(i * 2, i * 2 + 2), 16) || 0;
    chars.push(ALFABETO_PROVISIONAL_[byteVal % ALFABETO_PROVISIONAL_.length]);
  }
  return chars.slice(0, 4).join('') + '-' + chars.slice(4, 8).join('') + '-' + chars.slice(8, 12).join('');
}

/**
 * Deriva el hash almacenable `pbkdf2$<vueltas>$<sal>$<hash>` (C.1 + C.2).
 *
 * @param {string} clave
 * @param {string} secretoApp
 * @param {string} salHex - Al menos 32 caracteres hex (16 bytes)
 * @param {number} [iteraciones=30000]
 * @returns {string}
 */
function derivarClaveHash_(clave, secretoApp, salHex, iteraciones) {
  const iters = Math.max(1, Number(iteraciones) || CLAVE_PBKDF2_ITERACIONES_);
  const sal = String(salHex || '').trim().toLowerCase();
  if (sal.length < 32) {
    throw new Error('La sal debe tener al menos 16 bytes (32 caracteres hexadecimales).');
  }
  const secreto = String(secretoApp || '');
  if (!secreto) {
    throw new Error('Falta CLAVE_SECRETO_APP para derivar la contraseña.');
  }
  const pre = hmacSha256Hex_(secreto, String(clave === null || clave === undefined ? '' : clave));
  const hash = pbkdf2Sha256Hex_(pre, sal, iters, CLAVE_PBKDF2_BYTES_);
  return 'pbkdf2$' + iters + '$' + sal + '$' + hash;
}

/**
 * Verifica una contraseña contra un hash almacenado `pbkdf2$<vueltas>$<sal>$<hash>`.
 *
 * @param {string} clave
 * @param {string} hashGuardado
 * @param {string} secretoApp
 * @returns {boolean}
 */
function verificarClaveHash_(clave, hashGuardado, secretoApp) {
  const partes = String(hashGuardado || '').split('$');
  if (partes.length !== 4 || partes[0] !== 'pbkdf2') return false;
  const iters = parseInt(partes[1], 10);
  const sal = partes[2];
  const hashEsperado = partes[3];
  if (!Number.isFinite(iters) || iters < 1 || !sal || !hashEsperado) return false;
  const pre = hmacSha256Hex_(String(secretoApp || ''), String(clave === null || clave === undefined ? '' : clave));
  const calculado = pbkdf2Sha256Hex_(pre, sal, iters, CLAVE_PBKDF2_BYTES_);
  return _igualConstanteClave_(calculado, hashEsperado);
}

/**
 * Ejecuta un cálculo PBKDF2 completo con una sal fija para igualar el tiempo
 * cuando el usuario no existe, está inactivo o no tiene contraseña (D).
 *
 * @param {string} clave
 * @param {string} secretoApp
 * @returns {string}
 */
function calcularHashSimulado_(clave, secretoApp) {
  const salFicticia = '0123456789abcdef'.repeat(2);
  const pre = hmacSha256Hex_(String(secretoApp || 'secreto-simulado'), String(clave === null || clave === undefined ? '' : clave));
  return pbkdf2Sha256Hex_(pre, salFicticia, CLAVE_PBKDF2_ITERACIONES_, CLAVE_PBKDF2_BYTES_);
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    CLAVE_PBKDF2_ITERACIONES_,
    CLAVE_PBKDF2_BYTES_,
    CLAVE_SECRETO_PROP_,
    hmacSha256Hex_,
    pbkdf2Sha256Hex_,
    normalizarUsuario_,
    esUsuarioValido_,
    generarUsuarioDesdeNombre_,
    validarContrasena_,
    generarClaveProvisional_,
    derivarClaveHash_,
    verificarClaveHash_,
    calcularHashSimulado_
  };
}
