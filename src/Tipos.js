/**
 * STOCK-LIGHT — Tipos.js (T-052)
 *
 * Clasificación única de tipos de producto y colores V3 a partir de PARTE_LINEAS.
 * Reutilizada por ParteService, InicioService y FichaVariedadService.
 * Lógica pura: no toca hojas ni servicios de Google.
 */

if (typeof require !== 'undefined') {
  try {
    const calMod = require('./CalibreCategoria');
    global.extraerCalibreYCategoria = global.extraerCalibreYCategoria || calMod.extraerCalibreYCategoria;
  } catch (e) {}
  try {
    const ordenMod = require('./OrdenExistencias');
    global.compararArticulos = global.compararArticulos || ordenMod.compararArticulos;
  } catch (e) {}
}

const COLOR_OTROS_TIPO_ = '#71757E';
const COLOR_FONDO_TIPO_ = '#0E0E10';
const COLORES_PROHIBIDOS_DELTAE_ = ['#F2553D', '#E5533D', '#F2C36B'];

const PALETA_TIPOS_V3_ = [
  '#4FA37C',
  '#5B8DEF',
  '#D473A2',
  '#2EC4B6',
  '#A78BFA',
  '#7DD3FC',
  '#B87D5B',
  '#3E8E63',
  '#818CF8',
  '#C084FC',
  '#6EE7B7'
];

const PALETA_TIPOS_V3_SET_ = new Set(PALETA_TIPOS_V3_.map(c => c.toUpperCase()));

function _hexARgbTipo_(hex) {
  const norm = normalizarColorTipo_(hex);
  if (!norm) return null;
  const h = norm.slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

function _rgbALabTipo_(r, g, b) {
  const lin = c => {
    const v = c / 255;
    return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  };
  const rl = lin(r);
  const gl = lin(g);
  const bl = lin(b);
  const x = (rl * 0.4124564 + gl * 0.3575761 + bl * 0.1804375) / 0.95047;
  const y = (rl * 0.2126729 + gl * 0.7151522 + bl * 0.0721750) / 1.00000;
  const z = (rl * 0.0193339 + gl * 0.1191920 + bl * 0.9503041) / 1.08883;
  const f = t => (t > 0.008856 ? Math.cbrt(t) : (7.787 * t) + (16 / 116));
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

function deltaECie76Tipo_(hexA, hexB) {
  const a = _hexARgbTipo_(hexA);
  const b = _hexARgbTipo_(hexB);
  if (!a || !b) return 0;
  const la = _rgbALabTipo_(a[0], a[1], a[2]);
  const lb = _rgbALabTipo_(b[0], b[1], b[2]);
  return Math.sqrt(
    Math.pow(la[0] - lb[0], 2) +
    Math.pow(la[1] - lb[1], 2) +
    Math.pow(la[2] - lb[2], 2)
  );
}

function mezclarColorSobreFondo_(hex, peso, fondoHex) {
  const rgb = _hexARgbTipo_(hex);
  const bg = _hexARgbTipo_(fondoHex || COLOR_FONDO_TIPO_) || [14, 14, 16];
  if (!rgb) return COLOR_OTROS_TIPO_;
  const p = Number.isFinite(Number(peso)) ? Number(peso) : 0.7;
  const comp = (c, b) => Math.max(0, Math.min(255, Math.round(c * p + b * (1 - p))));
  const toHex = n => n.toString(16).padStart(2, '0').toUpperCase();
  return '#' + toHex(comp(rgb[0], bg[0])) + toHex(comp(rgb[1], bg[1])) + toHex(comp(rgb[2], bg[2]));
}

function colorPermitidoTipo_(color) {
  const norm = normalizarColorTipo_(color);
  if (!norm || !PALETA_TIPOS_V3_SET_.has(norm)) return false;
  for (let i = 0; i < COLORES_PROHIBIDOS_DELTAE_.length; i++) {
    if (deltaECie76Tipo_(norm, COLORES_PROHIBIDOS_DELTAE_[i]) < 25) return false;
  }
  return true;
}

function sanearColorTipo_(color, nombreTipo) {
  const clave = _normTextoTipo_(nombreTipo);
  if (clave === 'otros') return COLOR_OTROS_TIPO_;
  if (colorPermitidoTipo_(color)) return normalizarColorTipo_(color);
  const estable = colorEstableTipo_(nombreTipo);
  if (colorPermitidoTipo_(estable)) return estable;
  for (let i = 0; i < PALETA_TIPOS_V3_.length; i++) {
    if (colorPermitidoTipo_(PALETA_TIPOS_V3_[i])) return PALETA_TIPOS_V3_[i];
  }
  return PALETA_TIPOS_V3_[0];
}

function asegurarColoresUnicosTipos_(tipos) {
  const lista = Array.isArray(tipos) ? tipos : [];
  const usados = new Set();
  return lista.map((t) => {
    if (!t) return t;
    const esOtros = Boolean(t.es_otros) || _normTextoTipo_(t.tipo) === 'otros';
    if (esOtros) {
      return Object.assign({}, t, { color: COLOR_OTROS_TIPO_ });
    }
    let col = sanearColorTipo_(t.color, t.tipo);
    if (usados.has(col)) {
      const tono70 = mezclarColorSobreFondo_(col, 0.7, COLOR_FONDO_TIPO_);
      if (!usados.has(tono70) && COLORES_PROHIBIDOS_DELTAE_.every(p => deltaECie76Tipo_(tono70, p) >= 25)) {
        col = tono70;
      } else {
        const libre = PALETA_TIPOS_V3_.find(c => !usados.has(c) && colorPermitidoTipo_(c));
        col = libre || mezclarColorSobreFondo_(col, 0.55, COLOR_FONDO_TIPO_);
      }
    }
    usados.add(col);
    return Object.assign({}, t, { color: col });
  });
}

function _normTextoTipo_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function _claveFamiliaTipo_(valor) {
  return _normTextoTipo_(valor).replace(/^tomate\s+/i, '').trim();
}

function _esActivoTipo_(valor) {
  if (valor === undefined || valor === null || valor === '') return true;
  if (typeof valor === 'boolean') return valor;
  const norm = _normTextoTipo_(valor);
  return norm !== 'no' && norm !== 'false' && norm !== '0' && norm !== 'inactivo';
}

function normalizarColorTipo_(color) {
  const raw = String(color === null || color === undefined ? '' : color).trim();
  if (!raw) return '';
  const m6 = raw.match(/^#([0-9a-fA-F]{6})$/);
  if (m6) return '#' + m6[1].toUpperCase();
  const m3 = raw.match(/^#([0-9a-fA-F]{3})$/);
  if (m3) {
    const c = m3[1].toUpperCase();
    return '#' + c[0] + c[0] + c[1] + c[1] + c[2] + c[2];
  }
  return '';
}

function colorEstableTipo_(nombreTipo) {
  const clave = _normTextoTipo_(nombreTipo);
  if (!clave || clave === 'otros') return COLOR_OTROS_TIPO_;
  let hash = 2166136261;
  for (let i = 0; i < clave.length; i++) {
    hash ^= clave.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const idx = (hash >>> 0) % PALETA_TIPOS_V3_.length;
  return PALETA_TIPOS_V3_[idx];
}

function _stripPrefijoInsensible_(texto, prefijo) {
  const raw = String(texto || '').trim();
  const pref = String(prefijo || '').trim();
  if (!raw || !pref) return raw;
  const wordsRaw = raw.split(/\s+/);
  const wordsPref = pref.split(/\s+/);
  if (wordsRaw.length <= wordsPref.length) return raw;
  for (let i = 0; i < wordsPref.length; i++) {
    if (_normTextoTipo_(wordsRaw[i]) !== _normTextoTipo_(wordsPref[i])) return raw;
  }
  return wordsRaw.slice(wordsPref.length).join(' ').replace(/^[-·:]+\s*/, '').trim() || raw;
}

/**
 * Deriva el nombre corto de `tipo` desde `etiqueta` quitando la familia y «Tomate ».
 * @param {string} etiqueta
 * @param {string} familia
 * @returns {string}
 */
function derivarTipoDeEtiqueta_(etiqueta, familia) {
  let res = String(etiqueta || '').trim();
  if (!res) return '';
  if (familia) {
    res = _stripPrefijoInsensible_(res, familia);
    const famSinTomate = String(familia).trim().replace(/^tomate\s+/i, '').trim();
    if (famSinTomate && _normTextoTipo_(famSinTomate) !== _normTextoTipo_(familia)) {
      res = _stripPrefijoInsensible_(res, famSinTomate);
    }
  }
  res = res.replace(/^tomate\s+/i, '').trim();
  return res || String(etiqueta || '').trim();
}

function _categoriaCortaTipo_(articulo) {
  const fn = typeof extraerCalibreYCategoria === 'function' ? extraerCalibreYCategoria : null;
  if (!fn) return '';
  const ext = fn(String(articulo || ''));
  const cat = _normTextoTipo_(ext && ext.categoria);
  if (!cat || cat === 's/c') return 'S/C';
  if (cat.includes('extra')) return 'EXTRA';
  if (cat.includes('(ii)') || cat.startsWith('2a')) return 'II';
  if (cat.includes('(i)') || cat.startsWith('1a')) return 'I';
  if (cat.includes('estandar')) return 'ESTANDAR';
  return cat.toUpperCase();
}

function _normalizarFiltroCategoriaTipo_(valor) {
  const norm = _normTextoTipo_(valor).replace(/^cat\.?\s*/i, '').trim();
  if (!norm) return '';
  if (norm === 'extra') return 'EXTRA';
  if (norm === 'i' || norm === '1' || norm === '1a' || norm === '1ª' || norm.startsWith('1a ')) return 'I';
  if (norm === 'ii' || norm === '2' || norm === '2a' || norm === '2ª' || norm.startsWith('2a ')) return 'II';
  if (norm === 'estandar') return 'ESTANDAR';
  if (norm === 's/c' || norm === 'sc') return 'S/C';
  return norm.toUpperCase();
}

function _categoriaCoincideTipo_(articulo, condicionCategoria) {
  const filtro = _normalizarFiltroCategoriaTipo_(condicionCategoria);
  if (!filtro) return true;
  const corta = _categoriaCortaTipo_(articulo);
  if (corta === filtro) return true;
  const fn = typeof extraerCalibreYCategoria === 'function' ? extraerCalibreYCategoria : null;
  if (!fn) return false;
  const ext = fn(String(articulo || ''));
  return _normTextoTipo_(ext && ext.categoria) === _normTextoTipo_(condicionCategoria);
}

/**
 * Compila las filas de PARTE_LINEAS en un mapa por familia con `tipo` y `color` resueltos.
 * Varias líneas con el mismo `tipo` comparten exactamente el mismo `color`.
 *
 * @param {Array<Object>} rawLineas
 * @returns {{ __compiladoTipos: boolean, hayConfiguracion: boolean, porFamilia: Map, ordenFamilias: Array<string>, colorPorTipo: Map }}
 */
function compilarReglasParte_(rawLineas, opciones) {
  const sanear = Boolean(opciones && opciones.sanearPaleta);
  if (rawLineas && rawLineas.__compiladoTipos && (!sanear || rawLineas.__sanearPaleta)) return rawLineas;
  const lista = Array.isArray(rawLineas) ? rawLineas : [];
  const activas = lista
    .map((row, idx) => ({ row, idx }))
    .filter(({ row }) => row && _esActivoTipo_(row.activo) && String(row.familia || '').trim() && String(row.etiqueta || '').trim());

  const porFamilia = new Map();
  const ordenFamilias = [];
  const colorExplicitoPorTipo = new Map();

  for (const { row, idx } of activas) {
    const famRaw = String(row.familia || '').trim();
    const famKey = _claveFamiliaTipo_(famRaw);
    const etiqueta = String(row.etiqueta || '').trim();
    const tipoNombre = String(row.tipo || '').trim() || derivarTipoDeEtiqueta_(etiqueta, famRaw);
    const tipoKey = _normTextoTipo_(tipoNombre);
    const colorNorm = normalizarColorTipo_(row.color);
    const colorValido = sanear ? (colorPermitidoTipo_(colorNorm) ? colorNorm : '') : colorNorm;
    if (colorValido && tipoKey && !colorExplicitoPorTipo.has(tipoKey)) {
      colorExplicitoPorTipo.set(tipoKey, colorValido);
    }
    if (!porFamilia.has(famKey)) {
      porFamilia.set(famKey, { nombreRaw: famRaw, reglas: [] });
      ordenFamilias.push(famKey);
    }
    const ordenNum = Number(row.orden);
    porFamilia.get(famKey).reglas.push({
      orden: Number.isFinite(ordenNum) ? ordenNum : (idx + 1),
      idx,
      etiqueta,
      formato: String(row.formato || '').trim(),
      tipo: tipoNombre,
      tipoKey,
      color: '',
      articulo_contiene: _normTextoTipo_(row.articulo_contiene),
      envase_contiene: _normTextoTipo_(row.envase_contiene),
      categoria: String(row.categoria || '').trim()
    });
  }

  const colorPorTipo = new Map();
  for (const entry of porFamilia.values()) {
    entry.reglas.sort((a, b) => (a.orden - b.orden) || (a.idx - b.idx));
    for (let i = 0; i < entry.reglas.length; i++) {
      const r = entry.reglas[i];
      r.reglaIndex = i;
      const colRaw = colorExplicitoPorTipo.get(r.tipoKey) || colorEstableTipo_(r.tipo);
      const col = sanear ? sanearColorTipo_(colRaw, r.tipo) : colRaw;
      r.color = col;
      if (r.tipoKey && !colorPorTipo.has(r.tipoKey)) colorPorTipo.set(r.tipoKey, col);
    }
  }

  return {
    __compiladoTipos: true,
    __sanearPaleta: sanear,
    hayConfiguracion: activas.length > 0,
    porFamilia,
    ordenFamilias,
    colorPorTipo
  };
}

/**
 * Determina el tipo, color y línea de parte correspondiente a un artículo y envase.
 *
 * @param {string} familia
 * @param {string} articulo
 * @param {string} envase
 * @param {Array<Object>|Object} reglas - Filas de PARTE_LINEAS o resultado de compilarReglasParte_
 * @returns {{ tipo: string, color: string, etiqueta: string, formato: string, orden: number, reglaIndex: number, esOtros: boolean }}
 */
function tipoDeArticulo_(familia, articulo, envase, reglas) {
  const comp = compilarReglasParte_(reglas);
  const famKey = _claveFamiliaTipo_(familia);
  const cfg = comp.porFamilia.get(famKey);
  const listaReglas = cfg ? cfg.reglas : [];
  const artNorm = _normTextoTipo_(articulo);
  const envNorm = _normTextoTipo_(envase);

  for (let i = 0; i < listaReglas.length; i++) {
    const regla = listaReglas[i];
    if (regla.articulo_contiene && !artNorm.includes(regla.articulo_contiene)) continue;
    if (regla.envase_contiene && !envNorm.includes(regla.envase_contiene)) continue;
    if (regla.categoria && !_categoriaCoincideTipo_(articulo, regla.categoria)) continue;
    return {
      tipo: regla.tipo,
      color: regla.color,
      etiqueta: regla.etiqueta,
      formato: regla.formato,
      orden: regla.orden,
      reglaIndex: i,
      esOtros: false
    };
  }

  return {
    tipo: 'Otros',
    color: COLOR_OTROS_TIPO_,
    etiqueta: 'Otros',
    formato: 'Sin clasificar',
    orden: Number.MAX_SAFE_INTEGER,
    reglaIndex: -1,
    esOtros: true
  };
}

/**
 * Agrupa las partidas vivas de una familia por tipo (ordenado según PARTE_LINEAS),
 * con sus calibres y fecha `sale_primero`.
 *
 * @param {string} familia
 * @param {Array<Object>} partidas
 * @param {Array<Object>|Object} reglas
 * @returns {Array<{ tipo: string, color: string, cajas: number, calibres: Array<{ calibre: string, cajas: number }>, sale_primero: string, es_otros?: boolean }>}
 */
function agruparTiposDePartidas_(familia, partidas, reglas, opciones) {
  const sanear = Boolean(opciones && opciones.sanearPaleta);
  const comp = compilarReglasParte_(reglas, sanear ? { sanearPaleta: true } : undefined);
  const coloresUnicos = Boolean((opciones && opciones.coloresUnicos) || comp.__sanearPaleta);
  const mapaTipos = new Map();
  const extraerCal = typeof extraerCalibreYCategoria === 'function' ? extraerCalibreYCategoria : null;
  const comparar = typeof compararArticulos === 'function' ? compararArticulos : null;

  for (const p of (Array.isArray(partidas) ? partidas : [])) {
    if (!p) continue;
    const cajas = Number(p.cajas || 0);
    if (cajas <= 0) continue;
    const art = String(p.articulo || '').trim();
    const env = String(p.envase || '').trim();
    const res = tipoDeArticulo_(familia, art, env, comp);
    const tipoKey = _normTextoTipo_(res.tipo) || 'otros';

    if (!mapaTipos.has(tipoKey)) {
      mapaTipos.set(tipoKey, {
        tipo: res.tipo,
        color: res.color,
        cajas: 0,
        orden: res.orden,
        reglaIndex: res.reglaIndex,
        es_otros: Boolean(res.esOtros),
        sale_primero: '',
        calibresMap: new Map()
      });
    }
    const entry = mapaTipos.get(tipoKey);
    entry.cajas += cajas;
    const fecha = String(p.fecha || '').trim();
    if (fecha && (!entry.sale_primero || fecha < entry.sale_primero)) {
      entry.sale_primero = fecha;
    }

    const ext = extraerCal ? extraerCal(art) : { categoria: '', calibre: 'S/C' };
    const cal = String((ext && ext.calibre) || 'S/C');
    const cat = String((ext && ext.categoria) || '');
    const calKey = `${cat}\u0000${cal}`;
    if (!entry.calibresMap.has(calKey)) {
      entry.calibresMap.set(calKey, { calibre: cal, categoria: cat, articulo: art, envase: env, cajas: 0 });
    }
    entry.calibresMap.get(calKey).cajas += cajas;
  }

  const lista = Array.from(mapaTipos.values()).sort((a, b) => {
    if (a.es_otros !== b.es_otros) return a.es_otros ? 1 : -1;
    if (a.orden !== b.orden) return a.orden - b.orden;
    if (a.reglaIndex !== b.reglaIndex) return a.reglaIndex - b.reglaIndex;
    return a.tipo.localeCompare(b.tipo, 'es');
  });

  const salida = lista.map((t) => {
    const cals = Array.from(t.calibresMap.values());
    if (comparar) cals.sort((a, b) => comparar(a, b));
    const variasCats = new Set(cals.map(x => x.categoria)).size > 1;
    const calibres = cals.map((c) => {
      const cat = String(c.categoria || '').trim();
      const etqCat = /EXTRA/i.test(cat) ? 'Extra' : /(?:\bII\b|\(II\))/i.test(cat) ? 'II' : /(?:\bI\b|\(I\))/i.test(cat) ? 'I' : '';
      const etiqueta = (variasCats && etqCat) ? `${etqCat} ${c.calibre}` : c.calibre;
      return { calibre: etiqueta, cajas: c.cajas };
    });
    return {
      tipo: t.tipo,
      color: t.color,
      cajas: t.cajas,
      calibres,
      sale_primero: t.sale_primero
    };
  });
  return coloresUnicos ? asegurarColoresUnicosTipos_(salida) : salida;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    COLOR_OTROS_TIPO_,
    PALETA_TIPOS_V3_,
    normalizarColorTipo_,
    colorEstableTipo_,
    deltaECie76Tipo_,
    mezclarColorSobreFondo_,
    colorPermitidoTipo_,
    sanearColorTipo_,
    asegurarColoresUnicosTipos_,
    derivarTipoDeEtiqueta_,
    compilarReglasParte_,
    tipoDeArticulo_,
    agruparTiposDePartidas_
  };
}
