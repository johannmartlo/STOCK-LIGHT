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

const PALETA_TIPOS_V3_ = [
  '#4FA37C',
  '#5B7FD6',
  '#D9668E',
  '#E8894A',
  '#2BBFAE',
  '#9B8AFB',
  '#C96A55',
  '#E58FA8',
  '#D29A5C',
  '#3F9A62',
  '#B7794A',
  '#60A5FA'
];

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
function compilarReglasParte_(rawLineas) {
  if (rawLineas && rawLineas.__compiladoTipos) return rawLineas;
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
    if (colorNorm && tipoKey && !colorExplicitoPorTipo.has(tipoKey)) {
      colorExplicitoPorTipo.set(tipoKey, colorNorm);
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
      const col = colorExplicitoPorTipo.get(r.tipoKey) || colorEstableTipo_(r.tipo);
      r.color = col;
      if (r.tipoKey && !colorPorTipo.has(r.tipoKey)) colorPorTipo.set(r.tipoKey, col);
    }
  }

  return {
    __compiladoTipos: true,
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
function agruparTiposDePartidas_(familia, partidas, reglas) {
  const comp = compilarReglasParte_(reglas);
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

  return lista.map((t) => {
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
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    COLOR_OTROS_TIPO_,
    PALETA_TIPOS_V3_,
    normalizarColorTipo_,
    colorEstableTipo_,
    derivarTipoDeEtiqueta_,
    compilarReglasParte_,
    tipoDeArticulo_,
    agruparTiposDePartidas_
  };
}
