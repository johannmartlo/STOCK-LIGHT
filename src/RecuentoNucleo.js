/**
 * STOCK-LIGHT — RecuentoNucleo.js (T-095)
 *
 * Lógica 100 % pura del recuento general y por variedad.
 * NO llama a SpreadsheetApp, DriveApp, Session, PropertiesService ni UrlFetchApp.
 *
 * Reglas clave:
 * - Agrupación por partida: artículo + envase + agricultor + día de entrada.
 * - Vacío ('') = sin contar; '0' = No queda (0 cajas); 'NO_LLEGO' = No llego
 *   (solo permitido en VARIEDAD; no crea movimiento y no cubre en estaCubiertoPorRecuento_).
 * - Diferencia grande: > 5 cajas y > 10 % del artículo.
 * - Corte: FIN_DIA = ese día; ANTES_EMPEZAR = día anterior.
 * - Huella previa: cubre lo contado y el snapshot de capas/stock usado.
 * - `estaCubiertoPorRecuento_(movimiento, recuentos, lineas)` es pura y protege
 *   lo contado incluso cuando no hubo diferencia.
 */

if (typeof require !== 'undefined') {
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const nomMod = require('./NombresLegibles');
    global.nombreLegible_ = global.nombreLegible_ || nomMod.nombreLegible_;
  } catch (e) {}
}

const RECUENTO_SIN_SABER_ = 'SIN SABER';
const RECUENTO_MOTIVO_ = 'RECUENTO';
const RECUENTO_NO_LLEGO_ = 'NO_LLEGO';
const RECUENTO_MAX_ACABANDO_ = 8;
const RECUENTO_UMBRAL_ACABANDO_ = 10;
const RECUENTO_UMBRAL_DIF_CAJAS_ = 5;
const RECUENTO_UMBRAL_DIF_PCT_ = 0.10;

/**
 * Normaliza un texto usando `normalizarNombre` si existe.
 * @param {*} valor
 * @returns {string}
 */
function _recNorm_(valor) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(valor);
  return String(valor === undefined || valor === null ? '' : valor).trim().replace(/\s+/g, ' ').toUpperCase();
}

/**
 * Nombre legible seguro para mensajes al usuario.
 * @param {*} valor
 * @returns {string}
 */
function _recNombreLegible_(valor) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (typeof global !== 'undefined' && typeof global.nombreLegible_ === 'function' ? global.nombreLegible_ : null);
  if (typeof fn === 'function') return fn(valor);
  return String(valor === undefined || valor === null ? '' : valor).replace(/_/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Sanea un texto para guardarlo en una hoja sin que pueda interpretarse como fórmula.
 * @param {*} valor
 * @param {number} [maxLen=200]
 * @returns {string}
 */
function sanearTextoRecuento_(valor, maxLen) {
  let s = String(valor === undefined || valor === null ? '' : valor).replace(/[\r\n\t]+/g, ' ').trim();
  while (s && /^[=+\-@]/.test(s)) {
    s = s.slice(1).trim();
  }
  const lim = Number(maxLen) > 0 ? Number(maxLen) : 200;
  return s.length > lim ? s.slice(0, lim) : s;
}

/**
 * Normaliza una fecha ISO YYYY-MM-DD (acepta Date o string YYYY-MM-DD / DD/MM/YYYY).
 * @param {*} valor
 * @returns {string}
 */
function _recFechaIso_(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(valor);
    } catch (e) {
      return valor.toISOString().slice(0, 10);
    }
  }
  const s = String(valor).trim();
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (mIso) return `${mIso[1]}-${mIso[2]}-${mIso[3]}`;
  const mEs = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (mEs) return `${mEs[3]}-${String(Number(mEs[2])).padStart(2, '0')}-${String(Number(mEs[1])).padStart(2, '0')}`;
  return '';
}

/**
 * Formatea YYYY-MM-DD a DD/MM.
 * @param {string} iso
 * @returns {string}
 */
function _recFmtDdMm_(iso) {
  const m = _recFechaIso_(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}` : String(iso || '');
}

/**
 * Formatea YYYY-MM-DD a DD/MM/YYYY.
 * @param {string} iso
 * @returns {string}
 */
function _recFmtDdMmYyyy_(iso) {
  const m = _recFechaIso_(iso).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : String(iso || '');
}

/**
 * Valida que una cadena sea una fecha calendario real YYYY-MM-DD.
 * @param {string} iso
 * @returns {boolean}
 */
function _recEsFechaValida_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

/**
 * Resta N días a una fecha YYYY-MM-DD en UTC.
 * @param {string} iso
 * @param {number} [dias=1]
 * @returns {string}
 */
function _recRestarDiasIso_(iso, dias) {
  const f = _recFechaIso_(iso);
  if (!_recEsFechaValida_(f)) return '';
  const m = f.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - (Number(dias) || 1)));
  return dt.toISOString().slice(0, 10);
}

/**
 * Clave canónica artículo|envase.
 * @param {*} articulo
 * @param {*} envase
 * @returns {string}
 */
function _recClaveArtEnv_(articulo, envase) {
  return `${_recNorm_(articulo)}|${_recNorm_(envase)}`;
}

/**
 * Clave canónica partida: artículo|envase|agricultor|fecha_entrada.
 * @param {*} articulo
 * @param {*} envase
 * @param {*} agricultor
 * @param {*} fechaEntrada
 * @returns {string}
 */
function _recClavePartida_(articulo, envase, agricultor, fechaEntrada) {
  return `${_recNorm_(articulo)}|${_recNorm_(envase)}|${_recNorm_(agricultor)}|${_recFechaIso_(fechaEntrada)}`;
}

/**
 * Interpreta un valor `cajas_contadas` de RECUENTO_LINEAS:
 * - { tipo: 'VACIO' } cuando es '' / null / undefined
 * - { tipo: 'NO_LLEGO' } cuando es 'NO_LLEGO'
 * - { tipo: 'NUMERO', valor: N } cuando es entero >= 0
 * - { tipo: 'INVALIDO' } en cualquier otro caso
 * @param {*} valor
 * @returns {{ tipo: string, valor?: number }}
 */
function parsearValorContadoRecuento_(valor) {
  if (valor === undefined || valor === null) return { tipo: 'VACIO' };
  if (typeof valor === 'number') {
    if (Number.isSafeInteger(valor) && valor >= 0) return { tipo: 'NUMERO', valor };
    return { tipo: 'INVALIDO' };
  }
  const s = String(valor).trim().toUpperCase();
  if (s === '') return { tipo: 'VACIO' };
  if (s === RECUENTO_NO_LLEGO_) return { tipo: 'NO_LLEGO' };
  if (!/^\d+$/.test(s)) return { tipo: 'INVALIDO' };
  const n = Number(s);
  if (!Number.isSafeInteger(n) || n < 0) return { tipo: 'INVALIDO' };
  return { tipo: 'NUMERO', valor: n };
}

/**
 * Agrupa capas activas que comparten artículo, envase, agricultor y día de entrada.
 * Ordena las capas internas de más antigua a más nueva.
 * @param {Array<Object>} capas
 * @returns {Array<Object>}
 */
function agruparCapasPorPartidaRecuento_(capas) {
  const mapa = new Map();
  for (const c of (Array.isArray(capas) ? capas : [])) {
    if (!c) continue;
    const estado = String(c.estado_capa || '').trim().toUpperCase();
    const rest = Math.max(0, Number(c.cajas_restantes || 0));
    if (estado !== 'ACTIVA' || rest <= 0) continue;
    const art = _recNorm_(c.codigo_articulo);
    const env = _recNorm_(c.codigo_envase);
    const agr = String(c.proveedor || '').trim();
    const fecha = _recFechaIso_(c.fecha_capa);
    if (!art || !env) continue;
    const clave = _recClavePartida_(art, env, agr, fecha);
    if (!mapa.has(clave)) {
      mapa.set(clave, {
        clave,
        articulo: art,
        envase: env,
        agricultor: agr,
        fecha_entrada: fecha,
        cajas_app: 0,
        capas: []
      });
    }
    const g = mapa.get(clave);
    g.cajas_app += rest;
    g.capas.push(c);
  }
  const lista = Array.from(mapa.values());
  for (const g of lista) {
    g.capas.sort((a, b) => {
      const fa = _recFechaIso_(a.fecha_capa);
      const fb = _recFechaIso_(b.fecha_capa);
      if (fa !== fb) return fa < fb ? -1 : 1;
      return String(a.id_capa || '').localeCompare(String(b.id_capa || ''));
    });
  }
  lista.sort((a, b) => {
    if (a.fecha_entrada !== b.fecha_entrada) {
      if (!a.fecha_entrada) return 1;
      if (!b.fecha_entrada) return -1;
      return a.fecha_entrada < b.fecha_entrada ? -1 : 1;
    }
    if (a.agricultor !== b.agricultor) return a.agricultor.localeCompare(b.agricultor);
    if (a.articulo !== b.articulo) return a.articulo.localeCompare(b.articulo);
    return a.envase.localeCompare(b.envase);
  });
  return lista;
}

/**
 * Calcula las partidas «Se están acabando» (T-095 B.10):
 * 0 < cajas <= umbral (10), más antigua primero, máximo 8.
 * @param {Array<Object>} capas
 * @param {Function} resolverVariedad - (articulo, envase) => nombreVariedad
 * @param {number} [maxItems=8]
 * @param {number} [umbral=10]
 * @returns {Array<Object>}
 */
function calcularSeEstanAcabando_(capas, resolverVariedad, maxItems, umbral) {
  const max = Number(maxItems) > 0 ? Number(maxItems) : RECUENTO_MAX_ACABANDO_;
  const umb = Number(umbral) > 0 ? Number(umbral) : RECUENTO_UMBRAL_ACABANDO_;
  const partidas = agruparCapasPorPartidaRecuento_(capas);
  return partidas
    .filter(p => p.cajas_app > 0 && p.cajas_app <= umb)
    .sort((a, b) => {
      if (a.fecha_entrada !== b.fecha_entrada) {
        if (!a.fecha_entrada) return 1;
        if (!b.fecha_entrada) return -1;
        return a.fecha_entrada < b.fecha_entrada ? -1 : 1;
      }
      if (a.cajas_app !== b.cajas_app) return a.cajas_app - b.cajas_app;
      return a.clave.localeCompare(b.clave);
    })
    .slice(0, max)
    .map(p => ({
      clave: p.clave,
      variedad: typeof resolverVariedad === 'function' ? resolverVariedad(p.articulo, p.envase) : '',
      articulo: p.articulo,
      envase: p.envase,
      agricultor: p.agricultor,
      fecha_entrada: p.fecha_entrada,
      cajas: p.cajas_app,
      ids_capas: p.capas.map(c => String(c.id_capa || ''))
    }));
}

/**
 * Indica si la diferencia es grande: > 5 cajas y > 10 % del artículo (T-095 B.6).
 * @param {number} cajasApp
 * @param {number} cajasContadas
 * @returns {boolean}
 */
function esDiferenciaGrandeRecuento_(cajasApp, cajasContadas) {
  const app = Math.max(0, Number(cajasApp || 0));
  const cont = Math.max(0, Number(cajasContadas || 0));
  const diff = Math.abs(cont - app);
  if (diff <= RECUENTO_UMBRAL_DIF_CAJAS_) return false;
  if (app === 0) return true;
  return (diff / app) > RECUENTO_UMBRAL_DIF_PCT_;
}

/**
 * Calcula la fecha de corte según la respuesta de «¿Cuándo has contado?» (T-095 C.1).
 * - FIN_DIA («Al acabar el día DD/MM») -> ese día
 * - ANTES_EMPEZAR («Antes de empezar el día DD/MM») -> el día anterior
 * @param {string} modo - 'FIN_DIA' | 'ANTES_EMPEZAR'
 * @param {string} fechaIso - YYYY-MM-DD
 * @returns {string}
 */
function calcularCorteRecuento_(modo, fechaIso) {
  const f = _recFechaIso_(fechaIso);
  if (!_recEsFechaValida_(f)) {
    throw new Error('La fecha del recuento no es válida (YYYY-MM-DD).');
  }
  const m = String(modo || 'FIN_DIA').trim().toUpperCase();
  if (m === 'ANTES_EMPEZAR') {
    return _recRestarDiasIso_(f, 1);
  }
  if (m === 'FIN_DIA') {
    return f;
  }
  throw new Error('Modo de corte no válido. Usa FIN_DIA o ANTES_EMPEZAR.');
}

/**
 * Hash determinista puro (FNV-1a doble de 64 bits en hex) para `huella_previa`.
 * Funciona idéntico en Node y en Apps Script V8 sin dependencias externas.
 * @param {string} texto
 * @returns {string}
 */
function _recHashTexto_(texto) {
  const s = String(texto || '');
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < s.length; i++) {
    const ch = s.charCodeAt(i);
    h1 ^= ch;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= (ch + i) & 0xffff;
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

/**
 * Calcula `huella_previa` de lo contado y del stock/capas usado (T-095 D.5).
 * @param {Object} recuento
 * @param {Array<Object>} lineas
 * @param {Array<Object>} capas
 * @param {string} [corte='']
 * @returns {string}
 */
function calcularHuellaRecuento_(recuento, lineas, capas, corte) {
  const normLineas = (Array.isArray(lineas) ? lineas : [])
    .map(l => [
      String(l.variedad || ''),
      _recNorm_(l.articulo),
      _recNorm_(l.envase),
      _recNorm_(l.agricultor),
      _recFechaIso_(l.fecha_entrada),
      String(l.cajas_contadas === undefined || l.cajas_contadas === null ? '' : l.cajas_contadas).trim(),
      String(l.solo_total || '').trim().toUpperCase()
    ].join('~'))
    .sort();

  const normCapas = (Array.isArray(capas) ? capas : [])
    .filter(c => c && String(c.estado_capa || '').toUpperCase() === 'ACTIVA' && Number(c.cajas_restantes || 0) > 0)
    .map(c => [
      String(c.id_capa || ''),
      _recNorm_(c.codigo_articulo),
      _recNorm_(c.codigo_envase),
      _recNorm_(c.proveedor),
      _recFechaIso_(c.fecha_capa),
      String(Number(c.cajas_restantes || 0))
    ].join('~'))
    .sort();

  const payload = JSON.stringify({
    id: String(recuento && recuento.id_recuento || ''),
    tipo: String(recuento && recuento.tipo || ''),
    fecha: _recFechaIso_(recuento && recuento.fecha),
    corte: _recFechaIso_(corte || ''),
    lineas: normLineas,
    capas: normCapas
  });
  return `HR-${_recHashTexto_(payload)}`;
}

/**
 * Construye los movimientos diferenciales y el resumen completo de un recuento (T-095 D y E).
 * NO modifica `capas` ni persiste nada.
 *
 * @param {Object} params
 * @param {string} params.idRecuento
 * @param {string} params.tipo - 'GENERAL' | 'VARIEDAD'
 * @param {string} params.fechaRecuento - YYYY-MM-DD
 * @param {string} [params.usuario='SISTEMA']
 * @param {string} [params.ahoraIso='']
 * @param {Array<Object>} params.lineas - Líneas de este recuento
 * @param {Array<Object>} params.capas - Todas las capas de CAPAS_FIFO
 * @param {Array<string>} [params.variedadesConocidas=[]] - Variedades con stock (para GENERAL)
 * @param {boolean} [params.soloPartida=false] - True para «Se están acabando»
 * @returns {Object}
 */
function construirPlanRecuento_(params) {
  const p = params || {};
  const idRecuento = String(p.idRecuento || '').trim();
  const tipo = String(p.tipo || 'GENERAL').trim().toUpperCase();
  const fechaRecuento = _recFechaIso_(p.fechaRecuento);
  const usuario = String(p.usuario || 'SISTEMA').trim() || 'SISTEMA';
  const ahoraIso = String(p.ahoraIso || new Date().toISOString());
  const lineas = Array.isArray(p.lineas) ? p.lineas : [];
  const capas = Array.isArray(p.capas) ? p.capas : [];
  const notaBase = `Recuento del ${_recFmtDdMmYyyy_(fechaRecuento)}`;
  const docRef = `RECUENTO:${idRecuento}`;

  // Índice de capas por partida (incluyendo agotadas para poder reactivar si reaparecen)
  const capasPorPartida = new Map();
  const capasPorArtEnv = new Map();
  for (const c of capas) {
    if (!c) continue;
    const est = String(c.estado_capa || '').trim().toUpperCase();
    if (est === 'ANULADA') continue;
    const art = _recNorm_(c.codigo_articulo);
    const env = _recNorm_(c.codigo_envase);
    const agr = String(c.proveedor || '').trim();
    const fc = _recFechaIso_(c.fecha_capa);
    if (!art || !env) continue;
    const cp = _recClavePartida_(art, env, agr, fc);
    if (!capasPorPartida.has(cp)) capasPorPartida.set(cp, []);
    capasPorPartida.get(cp).push(c);

    const ca = _recClaveArtEnv_(art, env);
    if (!capasPorArtEnv.has(ca)) capasPorArtEnv.set(ca, []);
    capasPorArtEnv.get(ca).push(c);
  }
  const ordenarCapas = (arr) => arr.sort((a, b) => {
    const fa = _recFechaIso_(a.fecha_capa);
    const fb = _recFechaIso_(b.fecha_capa);
    if (fa !== fb) return fa < fb ? -1 : 1;
    return String(a.id_capa || '').localeCompare(String(b.id_capa || ''));
  });
  for (const arr of capasPorPartida.values()) ordenarCapas(arr);
  for (const arr of capasPorArtEnv.values()) ordenarCapas(arr);

  // Detectar artículos en modo «No sé de qué partida es» (solo_total === 'SI')
  const articulosSoloTotal = new Set();
  for (const l of lineas) {
    if (String(l.solo_total || '').trim().toUpperCase() === 'SI') {
      const parsed = parsearValorContadoRecuento_(l.cajas_contadas);
      if (parsed.tipo === 'NUMERO') {
        articulosSoloTotal.add(_recClaveArtEnv_(l.articulo, l.envase));
      }
    }
  }

  const movimientos = [];
  let seqMov = 0;
  const pushMov = (obj) => {
    seqMov++;
    const idMov = `RMOV-${_recHashTexto_(idRecuento)}-${String(seqMov).padStart(4, '0')}`;
    movimientos.push(Object.assign({
      id_movimiento: idMov,
      fecha_hora: ahoraIso,
      tipo_movimiento: 'AJUSTE',
      id_documento_ref: docRef,
      partida_origen: '',
      motivo_ajuste: RECUENTO_MOTIVO_,
      usuario,
      observaciones: notaBase,
      estado: 'CONFIRMADO',
      origen_dato: 'RECUENTO',
      kg_informativo: 0,
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: ''
    }, obj));
  };

  let cajasAppTotal = 0;
  let cajasContadasTotal = 0;
  let cajasFaltan = 0;
  let cajasSobran = 0;
  const porVariedadMap = new Map();
  const diferenciasPartidas = [];
  const lineasCuadre = [];
  const lineasContadasArtEnv = new Map();
  const sinContar = [];
  const diferenciasGrandes = [];

  const ensureVar = (v) => {
    const k = String(v || 'SIN CLASIFICAR').trim() || 'SIN CLASIFICAR';
    if (!porVariedadMap.has(k)) {
      porVariedadMap.set(k, { variedad: k, cajas_app: 0, cajas_contadas: 0, diferencia: 0, faltan: 0, sobran: 0, partidas: [], sin_contar: 0 });
    }
    return porVariedadMap.get(k);
  };

  const partidasProcesadas = new Set();

  // 1) Artículos con `solo_total === 'SI'` (por artículo completo)
  const soloTotalVistos = new Set();
  for (const l of lineas) {
    if (String(l.solo_total || '').trim().toUpperCase() !== 'SI') continue;
    const ca = _recClaveArtEnv_(l.articulo, l.envase);
    if (soloTotalVistos.has(ca)) continue;
    const parsed = parsearValorContadoRecuento_(l.cajas_contadas);
    if (parsed.tipo !== 'NUMERO') continue;
    soloTotalVistos.add(ca);

    const art = _recNorm_(l.articulo);
    const env = _recNorm_(l.envase);
    const todasCapas = capasPorArtEnv.get(ca) || [];
    const activas = todasCapas.filter(c => String(c.estado_capa || '').toUpperCase() === 'ACTIVA' && Number(c.cajas_restantes || 0) > 0);
    const appActual = activas.reduce((s, c) => s + Number(c.cajas_restantes || 0), 0);
    const cont = parsed.valor;
    const diff = cont - appActual;

    const vObj = ensureVar(l.variedad);
    vObj.cajas_app += appActual;
    vObj.cajas_contadas += cont;
    vObj.diferencia += diff;
    cajasAppTotal += appActual;
    cajasContadasTotal += cont;
    if (diff < 0) {
      cajasFaltan += -diff;
      vObj.faltan += -diff;
    } else if (diff > 0) {
      cajasSobran += diff;
      vObj.sobran += diff;
    }

    if (esDiferenciaGrandeRecuento_(appActual, cont)) {
      diferenciasGrandes.push({ variedad: l.variedad, articulo: art, envase: env, cajas_app: appActual, cajas_contadas: cont, diferencia: diff });
    }

    lineasContadasArtEnv.set(ca, { variedad: l.variedad, articulo: art, envase: env, cajas_app: appActual, cajas_contadas: cont, diferencia: diff });

    if (diff < 0) {
      // Quitar de las más antiguas (FIFO)
      let restante = -diff;
      for (const capa of activas) {
        if (restante <= 0) break;
        const disp = Number(capa.cajas_restantes || 0);
        const quitar = Math.min(restante, disp);
        if (quitar > 0) {
          pushMov({
            codigo_articulo: art,
            codigo_envase: env,
            cajas: quitar,
            signo: -1,
            fecha_negocio: fechaRecuento,
            entidad_nombre: String(capa.proveedor || ''),
            id_capa_objetivo: String(capa.id_capa || '')
          });
          restante -= quitar;
        }
      }
    } else if (diff > 0) {
      // Sobrante entra con día del recuento y agricultor SIN SABER
      pushMov({
        codigo_articulo: art,
        codigo_envase: env,
        cajas: diff,
        signo: 1,
        fecha_negocio: fechaRecuento,
        entidad_nombre: RECUENTO_SIN_SABER_,
        id_capa_objetivo: '',
        partida_origen: ''
      });
    }

    if (diff !== 0) {
      const itemDiff = {
        variedad: l.variedad,
        articulo: art,
        envase: env,
        agricultor: RECUENTO_SIN_SABER_,
        fecha_entrada: fechaRecuento,
        cajas_app: appActual,
        cajas_contadas: cont,
        diferencia: diff,
        solo_total: true
      };
      diferenciasPartidas.push(itemDiff);
      vObj.partidas.push(itemDiff);
    }
  }

  // 2) Líneas por partida (agrupando duplicados de la misma partida)
  for (const l of lineas) {
    if (String(l.solo_total || '').trim().toUpperCase() === 'SI') continue;
    const art = _recNorm_(l.articulo);
    const env = _recNorm_(l.envase);
    if (!art || !env) continue;
    const ca = _recClaveArtEnv_(art, env);
    if (articulosSoloTotal.has(ca)) continue;

    const agr = String(l.agricultor || '').trim();
    const fe = _recFechaIso_(l.fecha_entrada);
    const cp = _recClavePartida_(art, env, agr, fe);
    if (partidasProcesadas.has(cp)) continue;
    partidasProcesadas.add(cp);

    const parsed = parsearValorContadoRecuento_(l.cajas_contadas);
    const vObj = ensureVar(l.variedad);

    if (parsed.tipo === 'VACIO') {
      vObj.sin_contar++;
      sinContar.push({ variedad: l.variedad, articulo: art, envase: env, agricultor: agr, fecha_entrada: fe });
      continue;
    }
    if (parsed.tipo === 'NO_LLEGO') {
      // B.9: se queda con la cifra de la app, sin movimiento y sin contar en F
      continue;
    }
    if (parsed.tipo === 'INVALIDO') {
      throw new Error(`Cantidad no válida en ${_recNombreLegible_(art)} (${l.cajas_contadas}).`);
    }

    const matched = capasPorPartida.get(cp) || [];
    const activas = matched.filter(c => String(c.estado_capa || '').toUpperCase() === 'ACTIVA' && Number(c.cajas_restantes || 0) > 0);
    const appActual = activas.reduce((s, c) => s + Number(c.cajas_restantes || 0), 0);
    const cont = parsed.valor;
    const diff = cont - appActual;

    vObj.cajas_app += appActual;
    vObj.cajas_contadas += cont;
    vObj.diferencia += diff;
    cajasAppTotal += appActual;
    cajasContadasTotal += cont;
    if (diff < 0) {
      cajasFaltan += -diff;
      vObj.faltan += -diff;
    } else if (diff > 0) {
      cajasSobran += diff;
      vObj.sobran += diff;
    }

    // Acumular por artículo para CUADRE_LINEAS (H.4)
    if (!lineasContadasArtEnv.has(ca)) {
      lineasContadasArtEnv.set(ca, { variedad: l.variedad, articulo: art, envase: env, cajas_app: 0, cajas_contadas: 0, diferencia: 0 });
    }
    const lc = lineasContadasArtEnv.get(ca);
    lc.cajas_app += appActual;
    lc.cajas_contadas += cont;
    lc.diferencia += diff;

    if (diff < 0) {
      // De menos: quitar de la más antigua (E.2)
      let restante = -diff;
      for (const capa of activas) {
        if (restante <= 0) break;
        const disp = Number(capa.cajas_restantes || 0);
        const quitar = Math.min(restante, disp);
        if (quitar > 0) {
          pushMov({
            codigo_articulo: art,
            codigo_envase: env,
            cajas: quitar,
            signo: -1,
            fecha_negocio: fechaRecuento,
            entidad_nombre: String(capa.proveedor || agr),
            id_capa_objetivo: String(capa.id_capa || '')
          });
          restante -= quitar;
        }
      }
    } else if (diff > 0) {
      if (matched.length > 0) {
        // De más en partida existente (activa o agotada que reaparece): añadir a la más nueva (E.2)
        const target = matched[matched.length - 1];
        pushMov({
          codigo_articulo: art,
          codigo_envase: env,
          cajas: diff,
          signo: 1,
          fecha_negocio: fechaRecuento,
          entidad_nombre: String(target.proveedor || agr),
          id_capa_objetivo: String(target.id_capa || '')
        });
      } else {
        // No estaba: AJUSTE + nuevo con fecha_negocio = día de entrada, entidad_nombre = agricultor, partida vacía
        pushMov({
          codigo_articulo: art,
          codigo_envase: env,
          cajas: diff,
          signo: 1,
          fecha_negocio: fe || fechaRecuento,
          entidad_nombre: agr || RECUENTO_SIN_SABER_,
          id_capa_objetivo: '',
          partida_origen: ''
        });
      }
    }

    if (diff !== 0) {
      const itemDiff = {
        variedad: l.variedad,
        articulo: art,
        envase: env,
        agricultor: agr,
        fecha_entrada: fe,
        cajas_app: appActual,
        cajas_contadas: cont,
        diferencia: diff,
        solo_total: false
      };
      diferenciasPartidas.push(itemDiff);
      vObj.partidas.push(itemDiff);
    }
  }

  // Diferencias grandes por artículo (cuando no es solo_total)
  for (const lc of lineasContadasArtEnv.values()) {
    const ca = _recClaveArtEnv_(lc.articulo, lc.envase);
    if (articulosSoloTotal.has(ca)) continue;
    if (esDiferenciaGrandeRecuento_(lc.cajas_app, lc.cajas_contadas)) {
      diferenciasGrandes.push(Object.assign({}, lc));
    }
  }

  // Comprobar variedades sin contar en GENERAL (D.4)
  const variedadesSinContar = [];
  if (tipo === 'GENERAL' && Array.isArray(p.variedadesConocidas)) {
    for (const v of p.variedadesConocidas) {
      const vn = String(v || '').trim();
      if (!vn) continue;
      const obj = porVariedadMap.get(vn);
      if (!obj || obj.sin_contar > 0 || (obj.cajas_app === 0 && obj.cajas_contadas === 0 && !lineas.some(l => String(l.variedad || '').trim() === vn && parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO'))) {
        variedadesSinContar.push(vn);
      }
    }
  }

  for (const lc of lineasContadasArtEnv.values()) {
    lineasCuadre.push(lc);
  }

  return {
    movimientos,
    cajas_app: cajasAppTotal,
    cajas_contadas: cajasContadasTotal,
    cajas_faltan: cajasFaltan,
    cajas_sobran: cajasSobran,
    por_variedad: Array.from(porVariedadMap.values()),
    diferencias_partidas: diferenciasPartidas,
    diferencias_grandes: diferenciasGrandes,
    lineas_cuadre: lineasCuadre,
    sin_contar: sinContar,
    variedades_sin_contar: variedadesSinContar,
    articulos_contados: Array.from(lineasContadasArtEnv.keys())
  };
}

/**
 * Parsea el JSON `cerrados` de una fila de RECUENTOS de forma segura.
 * @param {*} raw
 * @returns {Object}
 */
function _recParseCerrados_(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    const o = JSON.parse(String(raw || '{}'));
    return o && typeof o === 'object' ? o : {};
  } catch (e) {
    return {};
  }
}

/**
 * Determina si un movimiento anterior quedó cubierto por un recuento aplicado (T-095 F.1).
 * 100 % pura. Cuenta también cuando no hubo diferencia (mira RECUENTOS / RECUENTO_LINEAS).
 *
 * @param {Object} movimiento - `{ codigo_articulo, codigo_envase, fecha_negocio, fecha_hora, id_documento_ref, proveedor, entidad_nombre, fecha_capa }`
 * @param {Array<Object>} recuentos - Filas de RECUENTOS
 * @param {Array<Object>} lineas - Filas de RECUENTO_LINEAS
 * @returns {{ cubierto: boolean, id_recuento?: string, fecha?: string, variedad?: string, mensaje?: string }}
 */
function estaCubiertoPorRecuento_(movimiento, recuentos, lineas) {
  if (!movimiento || typeof movimiento !== 'object') return { cubierto: false };
  const art = _recNorm_(movimiento.codigo_articulo || movimiento.articulo);
  const env = _recNorm_(movimiento.codigo_envase || movimiento.envase);
  if (!art || !env) return { cubierto: false };

  const movFecha = _recFechaIso_(movimiento.fecha_negocio || movimiento.fecha || movimiento.fecha_capa);
  const movFechaHora = String(movimiento.fecha_hora || '');
  const movDocRef = String(movimiento.id_documento_ref || '');
  const movAgr = _recNorm_(movimiento.agricultor || movimiento.proveedor || movimiento.entidad_nombre || '');
  const movFechaEnt = _recFechaIso_(movimiento.fecha_entrada || movimiento.fecha_capa || movimiento.fecha_negocio || '');
  const tienePartidaExplicita = Boolean(movAgr && movFechaEnt);

  const lineasPorRec = new Map();
  for (const l of (Array.isArray(lineas) ? lineas : [])) {
    if (!l || !l.id_recuento) continue;
    const idR = String(l.id_recuento).trim();
    if (!lineasPorRec.has(idR)) lineasPorRec.set(idR, []);
    lineasPorRec.get(idR).push(l);
  }

  const aplicados = (Array.isArray(recuentos) ? recuentos : [])
    .filter(r => r && String(r.estado || '').trim().toUpperCase() === 'APLICADO')
    .slice()
    .sort((a, b) => {
      const fa = _recFechaIso_(a.fecha);
      const fb = _recFechaIso_(b.fecha);
      if (fa !== fb) return fb.localeCompare(fa);
      return String(b.fecha_hora || '').localeCompare(String(a.fecha_hora || ''));
    });

  for (const rec of aplicados) {
    const idRec = String(rec.id_recuento || '').trim();
    if (movDocRef && movDocRef === `RECUENTO:${idRec}`) continue;

    const fechaRef = rec.tipo === 'GENERAL' && rec.corte
      ? _recFechaIso_(rec.corte)
      : _recFechaIso_(rec.fecha);
    if (!fechaRef) continue;

    // Solo cubre movimientos anteriores o del día (creados antes de aplicar el recuento)
    if (movFecha) {
      if (movFecha > fechaRef) continue;
      if (movFecha === _recFechaIso_(rec.fecha) && movFechaHora && rec.fecha_hora && movFechaHora > String(rec.fecha_hora)) {
        continue;
      }
    } else if (movFechaHora && rec.fecha_hora && movFechaHora > String(rec.fecha_hora)) {
      continue;
    }

    const rLineas = lineasPorRec.get(idRec) || [];
    const lineasArt = rLineas.filter(l => _recNorm_(l.articulo) === art && _recNorm_(l.envase) === env);
    if (lineasArt.length === 0) continue;

    const cerrados = _recParseCerrados_(rec.cerrados);
    const esSoloPartida = cerrados && cerrados.alcance === 'PARTIDA';

    const tieneSoloTotalContado = lineasArt.some(l => {
      if (String(l.solo_total || '').trim().toUpperCase() !== 'SI') return false;
      return parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO';
    });

    let lineaMatch = null;
    if (tieneSoloTotalContado && !esSoloPartida) {
      lineaMatch = lineasArt.find(l => String(l.solo_total || '').trim().toUpperCase() === 'SI');
    } else if (esSoloPartida) {
      // B.10: «Se están acabando» solo cubre su propia partida, nunca el artículo entero.
      if (!tienePartidaExplicita) continue;
      lineaMatch = lineasArt.find(l =>
        parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO' &&
        _recNorm_(l.agricultor) === movAgr &&
        _recFechaIso_(l.fecha_entrada) === movFechaEnt
      );
    } else {
      const hayNoLlego = lineasArt.some(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NO_LLEGO');
      if (tienePartidaExplicita) {
        const exacta = lineasArt.find(l =>
          _recNorm_(l.agricultor) === movAgr &&
          _recFechaIso_(l.fecha_entrada) === movFechaEnt
        );
        if (exacta) {
          // Si esa partida concreta fue «No llego» o vacía, NO está cubierta.
          if (parsearValorContadoRecuento_(exacta.cajas_contadas).tipo === 'NUMERO') {
            lineaMatch = exacta;
          }
        } else if (!hayNoLlego && lineasArt.some(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO')) {
          lineaMatch = lineasArt.find(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO');
        }
      } else {
        // Movimiento sin partida explícita (p. ej. salida): solo cubierto si el artículo se contó completo (sin NO_LLEGO).
        if (!hayNoLlego && lineasArt.some(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO')) {
          lineaMatch = lineasArt.find(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO');
        }
      }
    }

    if (lineaMatch) {
      const etiqueta = _recNombreLegible_(lineaMatch.variedad || art);
      const fechaMostrar = _recFmtDdMm_(rec.fecha);
      return {
        cubierto: true,
        id_recuento: idRec,
        fecha: _recFechaIso_(rec.fecha),
        variedad: String(lineaMatch.variedad || ''),
        articulo: art,
        envase: env,
        mensaje: `${etiqueta} se contó el ${fechaMostrar}. Esto es de antes y ya está dentro de lo contado. Si la cifra está mal, cuéntala otra vez.`
      };
    }
  }

  return { cubierto: false };
}

/**
 * Construye los movimientos contrarios exactos para deshacer un recuento (T-095 G.2).
 * @param {Array<Object>} movsRecuento - Movimientos con `id_documento_ref === 'RECUENTO:' + idRecuento`
 * @param {string} idRecuento
 * @param {string} motivo
 * @param {string} usuario
 * @param {string} ahoraIso
 * @param {string} fechaHoy
 * @returns {Array<Object>}
 */
function construirMovimientosDeshacerRecuento_(movsRecuento, idRecuento, motivo, usuario, ahoraIso, fechaHoy) {
  const lista = Array.isArray(movsRecuento) ? movsRecuento.slice() : [];
  const docRef = `DESHACER_RECUENTO:${idRecuento}`;
  const obs = `Deshacer recuento ${idRecuento}: ${sanearTextoRecuento_(motivo || 'Sin motivo', 120)}`;
  const out = [];
  let seq = 0;

  for (let i = lista.length - 1; i >= 0; i--) {
    const m = lista[i];
    if (!m) continue;
    seq++;
    const idMov = `RUND-${_recHashTexto_(idRecuento)}-${String(seq).padStart(4, '0')}`;
    const signoOrig = Number(m.signo || 0);
    const idCapaObj = String(m.id_capa_objetivo || '').trim();
    const idCapaCreada = String(m.id_capa_creada || '').trim();
    const cajas = Math.abs(Number(m.cajas || 0));
    if (cajas <= 0) continue;

    if (signoOrig === -1 && idCapaObj) {
      // Original: AJUSTE − dirigido a capa -> ANULACION signo +1 que restituye cajas_consumidas y cajas_restantes
      out.push({
        id_movimiento: idMov,
        fecha_hora: ahoraIso,
        tipo_movimiento: 'ANULACION',
        id_documento_ref: docRef,
        codigo_articulo: _recNorm_(m.codigo_articulo),
        codigo_envase: _recNorm_(m.codigo_envase),
        cajas,
        signo: 1,
        partida_origen: '',
        motivo_ajuste: RECUENTO_MOTIVO_,
        usuario,
        observaciones: obs,
        estado: 'CONFIRMADO',
        fecha_negocio: fechaHoy,
        entidad_nombre: String(m.entidad_nombre || ''),
        origen_dato: 'RECUENTO',
        kg_informativo: 0,
        id_movimiento_ref: String(m.id_movimiento || ''),
        id_capa_objetivo: idCapaObj,
        id_capa_creada: ''
      });
    } else if (signoOrig === 1 && idCapaObj) {
      // Original: AJUSTE + dirigido a capa -> AJUSTE − dirigido a esa capa
      out.push({
        id_movimiento: idMov,
        fecha_hora: ahoraIso,
        tipo_movimiento: 'AJUSTE',
        id_documento_ref: docRef,
        codigo_articulo: _recNorm_(m.codigo_articulo),
        codigo_envase: _recNorm_(m.codigo_envase),
        cajas,
        signo: -1,
        partida_origen: '',
        motivo_ajuste: RECUENTO_MOTIVO_,
        usuario,
        observaciones: obs,
        estado: 'CONFIRMADO',
        fecha_negocio: fechaHoy,
        entidad_nombre: String(m.entidad_nombre || ''),
        origen_dato: 'RECUENTO',
        kg_informativo: 0,
        id_movimiento_ref: String(m.id_movimiento || ''),
        id_capa_objetivo: idCapaObj,
        id_capa_creada: ''
      });
    } else if (signoOrig === 1 && idCapaCreada) {
      // Original: AJUSTE + que creó partida -> ANULACION signo -1 de la capa creada
      out.push({
        id_movimiento: idMov,
        fecha_hora: ahoraIso,
        tipo_movimiento: 'ANULACION',
        id_documento_ref: docRef,
        codigo_articulo: _recNorm_(m.codigo_articulo),
        codigo_envase: _recNorm_(m.codigo_envase),
        cajas,
        signo: -1,
        partida_origen: '',
        motivo_ajuste: RECUENTO_MOTIVO_,
        usuario,
        observaciones: obs,
        estado: 'CONFIRMADO',
        fecha_negocio: fechaHoy,
        entidad_nombre: String(m.entidad_nombre || ''),
        origen_dato: 'RECUENTO',
        kg_informativo: 0,
        id_movimiento_ref: String(m.id_movimiento || ''),
        id_capa_objetivo: idCapaCreada,
        id_capa_creada: ''
      });
    }
  }
  return out;
}

/**
 * Busca documentos ya aplicados con fecha posterior al corte (T-095 C.4).
 * @param {Array<Object>} documentos
 * @param {string} corteIso - YYYY-MM-DD
 * @returns {Array<Object>}
 */
function detectarDocumentosPosterioresAlCorte_(documentos, corteIso) {
  const corte = _recFechaIso_(corteIso);
  if (!corte) return [];
  const salidas = [];
  const entradas = [];
  for (const d of (Array.isArray(documentos) ? documentos : [])) {
    if (!d) continue;
    const est = String(d.estado_proceso || '').trim().toUpperCase();
    if (est === 'ANULADO' || est === 'ERROR' || est === 'PENDIENTE') continue;
    const fd = _recFechaIso_(d.fecha_documento);
    if (!fd || fd <= corte) continue;
    const tipo = String(d.tipo_documento || '').trim().toUpperCase();
    const item = {
      id_documento: String(d.id_documento || ''),
      serie: String(d.serie || ''),
      numero: String(d.numero || ''),
      fecha_documento: fd,
      fecha_ddmm: _recFmtDdMm_(fd),
      entidad_nombre: String(d.entidad_nombre || ''),
      total_cajas: Number(d.total_cajas || 0),
      tipo_documento: tipo
    };
    if (tipo === 'SALIDA') salidas.push(item);
    else if (tipo === 'ENTRADA') entradas.push(item);
  }
  salidas.sort((a, b) => a.fecha_documento.localeCompare(b.fecha_documento));
  entradas.sort((a, b) => a.fecha_documento.localeCompare(b.fecha_documento));
  return { salidas, entradas };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    RECUENTO_SIN_SABER_,
    RECUENTO_MOTIVO_,
    RECUENTO_NO_LLEGO_,
    RECUENTO_MAX_ACABANDO_,
    RECUENTO_UMBRAL_ACABANDO_,
    RECUENTO_UMBRAL_DIF_CAJAS_,
    RECUENTO_UMBRAL_DIF_PCT_,
    sanearTextoRecuento_,
    parsearValorContadoRecuento_,
    agruparCapasPorPartidaRecuento_,
    calcularSeEstanAcabando_,
    esDiferenciaGrandeRecuento_,
    calcularCorteRecuento_,
    calcularHuellaRecuento_,
    construirPlanRecuento_,
    estaCubiertoPorRecuento_,
    construirMovimientosDeshacerRecuento_,
    detectarDocumentosPosterioresAlCorte_,
    _recNorm_,
    _recNombreLegible_,
    _recFechaIso_,
    _recFmtDdMm_,
    _recFmtDdMmYyyy_,
    _recEsFechaValida_,
    _recRestarDiasIso_,
    _recClaveArtEnv_,
    _recClavePartida_,
    _recParseCerrados_
  };
}
