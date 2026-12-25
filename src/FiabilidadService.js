/**
 * STOCK-LIGHT — FiabilidadService.js (T-060)
 *
 * Panel «Fiabilidad»: mide noche a noche si se cumplen las 4 condiciones para dejar el Excel:
 *  1. Diferencia total del cuadre menor del umbral `pct` (por defecto 1 %) sobre lo contado.
 *  2. Ninguna familia con más de `cajas_familia` (por defecto 5) cajas de diferencia sin causa explicada.
 *  3. Ningún pendiente abierto más de `horas_pendiente` (por defecto 24 h) a las 23:59 de esa noche.
 *  4. Cierre completado en menos de `minutos_cierre` (por defecto 10 min) según `CIERRE_DIA`.
 *
 * Lógica pura separada de la persistencia para poder probarla en Node sin Google Sheets.
 * Solo lectura en consultas; `explicarDiferencia` escribe únicamente `causa` y `nota_causa`
 * en `CUADRE_LINEAS` (más rastro en `LOG_OPERACIONES`) bajo bloqueo, sin tocar stock.
 */

const FIAB_MODS_NODE_ = (typeof module !== 'undefined' && module.exports) ? {
  repo: require('./Repository'),
  fechas: require('./Fechas'),
  nombres: require('./NombresLegibles'),
  ids: require('./Ids')
} : null;

const CAUSAS_FIABILIDAD_ = [
  { id: 'ENVASE_HISPATEC', etiqueta: 'Envase o artículo mal puesto en Hispatec' },
  { id: 'GRUPAJE_DIA_CARGA', etiqueta: 'Grupaje o día de carga' },
  { id: 'CONFECCION_SIN_APUNTAR', etiqueta: 'Confección sin apuntar' },
  { id: 'ERROR_CARGA', etiqueta: 'Error al apuntar' },
  { id: 'RECUENTO_ANTERIOR', etiqueta: 'Al contar antes estaba mal' },
  { id: 'CONFIG_APP', etiqueta: 'Configuración de la app' },
  { id: 'OTRA', etiqueta: 'Otra (con nota obligatoria)' }
];

const UMBRALES_FIABILIDAD_DEFECTO_ = {
  pct: 1,
  cajas_familia: 5,
  horas_pendiente: 24,
  minutos_cierre: 10,
  noches: 7
};

function _fiabNombreLegible_(valor) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (FIAB_MODS_NODE_ && FIAB_MODS_NODE_.nombres ? FIAB_MODS_NODE_.nombres.nombreLegible_ : null);
  return fn ? fn(valor) : String(valor || '').trim();
}

function _fiabFechaNorm_(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  if (valor instanceof Date && !isNaN(valor.getTime())) {
    const fn = typeof normalizarFechaNegocio === 'function'
      ? normalizarFechaNegocio
      : (FIAB_MODS_NODE_ && FIAB_MODS_NODE_.fechas ? FIAB_MODS_NODE_.fechas.normalizarFechaNegocio : null);
    if (fn) {
      try { return String(fn(valor) || '').slice(0, 10); } catch (e) {}
    }
    return valor.toISOString().slice(0, 10);
  }
  const fn = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (FIAB_MODS_NODE_ && FIAB_MODS_NODE_.fechas ? FIAB_MODS_NODE_.fechas.normalizarFechaNegocio : null);
  if (fn) {
    try {
      const n = String(fn(valor) || '').trim();
      if (/^\d{4}-\d{2}-\d{2}$/.test(n)) return n;
    } catch (e) {}
  }
  const m = String(valor).trim().match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : '';
}

function _fiabRestarDia_(iso) {
  const m = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return '';
  const dt = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) - 1));
  return dt.toISOString().slice(0, 10);
}

function _fiabFechaMadrid_(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
      return Utilities.formatDate(valor, 'Europe/Madrid', 'yyyy-MM-dd');
    }
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(valor);
    } catch (e) {
      return _fiabFechaNorm_(valor);
    }
  }
  const s = String(valor).trim();
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  const mEsp = s.match(/^(\d{4})-(\d{2})-(\d{2})[ T]\d{1,2}:\d{2}(?::\d{2})?$/);
  if (mEsp) return `${mEsp[1]}-${mEsp[2]}-${mEsp[3]}`;
  const mBarras = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+\d{1,2}:\d{2}(?::\d{2})?)?$/);
  if (mBarras) {
    return `${mBarras[3]}-${String(Number(mBarras[2])).padStart(2, '0')}-${String(Number(mBarras[1])).padStart(2, '0')}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) return _fiabFechaMadrid_(dt);
  return _fiabFechaNorm_(s);
}

function _fiabMinutosHora_(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (typeof valor === 'string') {
    const s = valor.trim();
    if (!s) return null;
    const mHm = s.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (mHm) {
      const hh = Number(mHm[1]);
      const mm = Number(mHm[2]);
      const ss = Number(mHm[3] || 0);
      if (hh >= 0 && hh <= 23 && mm >= 0 && mm <= 59 && ss >= 0 && ss <= 59) {
        return hh * 60 + mm + ss / 60;
      }
      return null;
    }
    const mEsp = s.match(/^\d{4}-\d{2}-\d{2}\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (mEsp) {
      return Number(mEsp[1]) * 60 + Number(mEsp[2]) + Number(mEsp[3] || 0) / 60;
    }
    const mBarras = s.match(/^\d{1,2}\/\d{1,2}\/\d{4}\s+(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (mBarras) {
      return Number(mBarras[1]) * 60 + Number(mBarras[2]) + Number(mBarras[3] || 0) / 60;
    }
  }
  const dt = valor instanceof Date ? valor : new Date(valor);
  if (isNaN(dt.getTime())) return null;
  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    const hms = Utilities.formatDate(dt, 'Europe/Madrid', 'HH:mm:ss');
    const p = hms.split(':');
    return Number(p[0]) * 60 + Number(p[1]) + Number(p[2] || 0) / 60;
  }
  try {
    const partes = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23'
    }).formatToParts(dt);
    const get = t => Number((partes.find(p => p.type === t) || {}).value || 0);
    return (get('hour') % 24) * 60 + get('minute') + get('second') / 60;
  } catch (e) {
    return null;
  }
}

function _fiabTimestamp_(valor, finDeDiaSiFechaSola) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (valor instanceof Date) {
    const t = valor.getTime();
    return isNaN(t) ? null : t;
  }
  const s = String(valor).trim();
  if (!s) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const suffix = finDeDiaSiFechaSola ? 'T23:59:59Z' : 'T00:00:00Z';
    const t = Date.parse(s + suffix);
    return isNaN(t) ? null : t;
  }
  const t = Date.parse(s);
  return isNaN(t) ? null : t;
}

function _fiabNuevoId_(prefijo) {
  if (typeof nuevoId === 'function') return nuevoId(prefijo);
  if (FIAB_MODS_NODE_ && FIAB_MODS_NODE_.ids && typeof FIAB_MODS_NODE_.ids.nuevoId === 'function') {
    return FIAB_MODS_NODE_.ids.nuevoId(prefijo);
  }
  return `${prefijo}-${Math.random().toString(36).slice(2, 10)}`;
}

function _fiabLockValido_(lock) {
  return Boolean(lock && (typeof lock.waitLock === 'function' || typeof lock.tryLock === 'function'));
}

function _fiabResolverLock_(lockInyectado) {
  if (lockInyectado !== undefined && lockInyectado !== null) {
    const cand = typeof lockInyectado.getScriptLock === 'function'
      ? lockInyectado.getScriptLock()
      : lockInyectado;
    if (_fiabLockValido_(cand)) return cand;
  }
  try {
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      const real = LockService.getScriptLock();
      if (_fiabLockValido_(real)) return real;
    }
  } catch (e) {}
  return null;
}

function _fiabResolverProps_(propsInyectadas) {
  if (propsInyectadas && typeof propsInyectadas.getProperty === 'function') {
    return propsInyectadas;
  }
  try {
    if (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function') {
      return PropertiesService.getScriptProperties();
    }
  } catch (e) {}
  return null;
}

function _fiabEtiquetaCausa_(idCausa) {
  const id = String(idCausa || '').trim().toUpperCase();
  const found = CAUSAS_FIABILIDAD_.find(c => c.id === id);
  return found ? found.etiqueta : '';
}

/**
 * Parsea los umbrales de `FIABILIDAD_UMBRALES` (JSON) con respaldo seguro a valores por defecto.
 *
 * @param {string|Object|null} raw
 * @returns {{ pct: number, cajas_familia: number, horas_pendiente: number, minutos_cierre: number, noches: number }}
 */
function parsearUmbralesFiabilidad_(raw) {
  const base = Object.assign({}, UMBRALES_FIABILIDAD_DEFECTO_);
  if (!raw) return base;
  let parsed = raw;
  if (typeof raw === 'string') {
    try {
      parsed = JSON.parse(raw);
    } catch (e) {
      return base;
    }
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return base;
  const numPos = (val, def, allowZero) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return def;
    if (allowZero ? n < 0 : n <= 0) return def;
    return n;
  };
  return {
    pct: numPos(parsed.pct, base.pct, false),
    cajas_familia: numPos(parsed.cajas_familia, base.cajas_familia, true),
    horas_pendiente: numPos(parsed.horas_pendiente, base.horas_pendiente, false),
    minutos_cierre: numPos(parsed.minutos_cierre, base.minutos_cierre, false),
    noches: Math.max(1, Math.floor(numPos(parsed.noches, base.noches, false)))
  };
}

/**
 * Resuelve la causa de una línea de `CUADRE_LINEAS`:
 * - si tiene `causa` escrita a mano válida, manda la escrita;
 * - si no, deduce causa automática desde `tipo_resolucion` (solo lectura).
 *
 * @param {Object} linea
 * @returns {{ causa: string, etiqueta: string, nota_causa: string, automatica: boolean }}
 */
function resolverCausaLineaFiabilidad_(linea) {
  const l = linea || {};
  const escrita = String(l.causa || '').trim().toUpperCase();
  const nota = String(l.nota_causa || '').trim();
  if (escrita && _fiabEtiquetaCausa_(escrita)) {
    return {
      causa: escrita,
      etiqueta: _fiabEtiquetaCausa_(escrita),
      nota_causa: nota,
      automatica: false
    };
  }
  const tipoRes = String(l.tipo_resolucion || '').trim().toUpperCase();
  if (tipoRes === 'CAJA_MAL_PUESTA') {
    return {
      causa: 'ENVASE_HISPATEC',
      etiqueta: _fiabEtiquetaCausa_('ENVASE_HISPATEC'),
      nota_causa: nota,
      automatica: true
    };
  }
  if (tipoRes === 'CONFECCION') {
    return {
      causa: 'CONFECCION_SIN_APUNTAR',
      etiqueta: _fiabEtiquetaCausa_('CONFECCION_SIN_APUNTAR'),
      nota_causa: nota,
      automatica: true
    };
  }
  return { causa: '', etiqueta: '', nota_causa: nota, automatica: false };
}

/**
 * Cálculo puro de las noches con cuadre y sus 4 condiciones de fiabilidad (T-060 B).
 *
 * @param {Object} datos
 * @param {Array<Object>} datos.cuadreLineas
 * @param {Array<Object>} datos.cierreDia
 * @param {Array<Object>} datos.pendientes
 * @param {Object} [opciones={}]
 * @returns {Array<Object>} Noches ordenadas de más reciente a más antigua
 */
function calcularNochesFiabilidadPuro_(datos, opciones = {}) {
  const src = datos || {};
  const opts = opciones || {};
  const umbrales = parsearUmbralesFiabilidad_(opts.umbrales);
  const desde = _fiabFechaNorm_(opts.desde);
  const hasta = _fiabFechaNorm_(opts.hasta);

  const lineasPorFecha = new Map();
  for (const l of (Array.isArray(src.cuadreLineas) ? src.cuadreLineas : [])) {
    if (!l) continue;
    const f = _fiabFechaNorm_(l.fecha || l.fecha_hora);
    if (!f) continue;
    if (desde && f < desde) continue;
    if (hasta && f > hasta) continue;
    if (!lineasPorFecha.has(f)) lineasPorFecha.set(f, []);
    lineasPorFecha.get(f).push(l);
  }

  const cierrePorFecha = new Map();
  for (const c of (Array.isArray(src.cierreDia) ? src.cierreDia : [])) {
    if (!c) continue;
    const f = _fiabFechaNorm_(c.fecha);
    if (!f) continue;
    if (!cierrePorFecha.has(f)) cierrePorFecha.set(f, []);
    cierrePorFecha.get(f).push(c);
  }

  const importacionesPorFecha = new Map();
  for (const imp of (Array.isArray(src.importaciones) ? src.importaciones : [])) {
    if (!imp) continue;
    const estadoImp = String(imp.estado || '').trim().toUpperCase();
    if (estadoImp !== 'CONFIRMADA') continue;
    const f = _fiabFechaMadrid_(imp.fecha_hora);
    if (!f) continue;
    const m = _fiabMinutosHora_(imp.fecha_hora);
    if (m === null) continue;
    if (!importacionesPorFecha.has(f)) importacionesPorFecha.set(f, []);
    importacionesPorFecha.get(f).push(m);
  }

  const cuadresPorFecha = new Map();
  for (const cu of (Array.isArray(src.cuadres) ? src.cuadres : [])) {
    if (!cu) continue;
    const f = _fiabFechaMadrid_(cu.fecha_hora);
    if (!f) continue;
    const m = _fiabMinutosHora_(cu.fecha_hora);
    if (m === null) continue;
    if (!cuadresPorFecha.has(f)) cuadresPorFecha.set(f, []);
    cuadresPorFecha.get(f).push(m);
  }

  const pendientesLista = Array.isArray(src.pendientes) ? src.pendientes : [];
  const noches = [];

  for (const [fecha, lineas] of lineasPorFecha.entries()) {
    let cajasContadas = 0;
    let cajasDiferencia = 0;
    const familiasMap = new Map();

    for (const l of lineas) {
      const deberia = Number(l.deberia || 0);
      const hay = Number(l.hay || 0);
      const dif = Number(l.diferencia !== undefined && l.diferencia !== '' ? l.diferencia : (hay - deberia));
      const absDif = Math.abs(dif);
      cajasContadas += deberia;
      cajasDiferencia += absDif;

      const fam = String(l.familia || 'Sin familia').trim() || 'Sin familia';
      const bloqueFam = familiasMap.get(fam) || {
        familia: fam,
        familia_legible: _fiabNombreLegible_(fam) || fam,
        cajas_diferencia: 0,
        cajas_sin_causa: 0,
        toda_con_causa: true,
        lineas: []
      };
      const causaInfo = resolverCausaLineaFiabilidad_(l);
      bloqueFam.cajas_diferencia += absDif;
      if (absDif > 0 && !causaInfo.causa) {
        bloqueFam.cajas_sin_causa += absDif;
        bloqueFam.toda_con_causa = false;
      }
      if (absDif > 0) {
        bloqueFam.lineas.push({
          id_linea_cuadre: String(l.id_linea_cuadre || '').trim(),
          articulo: String(l.articulo || '').trim(),
          articulo_legible: _fiabNombreLegible_(l.articulo),
          envase: String(l.envase || '').trim(),
          envase_legible: _fiabNombreLegible_(l.envase),
          deberia,
          hay,
          diferencia: dif,
          causa: causaInfo.causa,
          causa_etiqueta: causaInfo.etiqueta,
          causa_automatica: causaInfo.automatica,
          nota_causa: causaInfo.nota_causa
        });
      }
      familiasMap.set(fam, bloqueFam);
    }

    const pctRaw = cajasContadas > 0
      ? (cajasDiferencia / cajasContadas) * 100
      : (cajasDiferencia > 0 ? 100 : 0);
    const pct = Math.round((pctRaw + Number.EPSILON) * 100) / 100;

    const familias = Array.from(familiasMap.values())
      .sort((a, b) => b.cajas_diferencia - a.cajas_diferencia || a.familia.localeCompare(b.familia));

    // Condición 1: diferencia total < umbrales.pct %
    const okPct = pct < umbrales.pct;
    const condPct = {
      clave: 'porcentaje',
      titulo: 'Diferencia total',
      estado: okPct ? 'CUMPLE' : 'NO_CUMPLE',
      motivo: okPct
        ? `${pct.toFixed(2).replace('.', ',')} % (< ${umbrales.pct} %)`
        : `${pct.toFixed(2).replace('.', ',')} % (supera el ${umbrales.pct} %)`
    };

    // Condición 2: ninguna familia con > cajas_familia de diferencia sin causa explicada
    const familiasSinCausa = familias.filter(f => f.cajas_diferencia > umbrales.cajas_familia && !f.toda_con_causa);
    const okFam = familiasSinCausa.length === 0;
    const condFam = {
      clave: 'familias',
      titulo: 'Familias sin causa',
      estado: okFam ? 'CUMPLE' : 'NO_CUMPLE',
      motivo: okFam
        ? `Ninguna familia con más de ${umbrales.cajas_familia} cj sin causa`
        : `${familiasSinCausa.length} ${familiasSinCausa.length === 1 ? 'familia' : 'familias'} con más de ${umbrales.cajas_familia} cj sin causa (${familiasSinCausa.map(f => f.familia_legible).join(', ')})`
    };

    // Condición 3: pendientes abiertos > horas_pendiente a las 23:59 de esa noche
    const tNoche = Date.parse(`${fecha}T23:59:59Z`);
    let pendientesViejos = 0;
    for (const p of pendientesLista) {
      if (!p) continue;
      const tAlta = _fiabTimestamp_(p.fecha_alta || p.fecha_negocio, false);
      if (tAlta === null || tAlta > tNoche) continue;
      const tRes = _fiabTimestamp_(p.fecha_resolucion, false);
      const est = String(p.estado || '').trim().toUpperCase();
      let abiertoEsaNoche = false;
      if (tRes !== null) {
        abiertoEsaNoche = tRes > tNoche;
      } else {
        abiertoEsaNoche = est === 'PENDIENTE' || est === '';
      }
      if (!abiertoEsaNoche) continue;
      const horas = (tNoche - tAlta) / 3600000;
      if (horas > umbrales.horas_pendiente) {
        pendientesViejos++;
      }
    }
    const okPend = pendientesViejos === 0;
    const condPend = {
      clave: 'pendientes',
      titulo: 'Cosas antiguas por decidir',
      estado: okPend ? 'CUMPLE' : 'NO_CUMPLE',
      motivo: okPend
        ? `Sin nada por decidir de más de ${umbrales.horas_pendiente} h`
        : `${pendientesViejos} ${pendientesViejos === 1 ? 'aviso por decidir' : 'avisos por decidir'} con más de ${umbrales.horas_pendiente} h`
    };

    // Condición 4: duración del cierre en hora de Madrid
    // inicio = primera IMPORTACIONES CONFIRMADA de esa fecha;
    // fin = último entre CUADRES.fecha_hora y CIERRE_DIA.hora de esa fecha.
    const minutosInicio = importacionesPorFecha.get(fecha) || [];
    const minutosFin = (cuadresPorFecha.get(fecha) || []).slice();
    const pasosCierre = cierrePorFecha.get(fecha) || [];
    for (const pc of pasosCierre) {
      const m = _fiabMinutosHora_(pc && pc.hora);
      if (m !== null) minutosFin.push(m);
    }
    let duracionCierreMin = null;
    let condCierre;
    if (minutosInicio.length === 0 || minutosFin.length === 0) {
      condCierre = {
        clave: 'cierre',
        titulo: 'Duración del cierre',
        estado: 'SIN_DATO',
        motivo: 'Sin dato suficiente de horas en el cierre'
      };
    } else {
      const inicioM = Math.min.apply(null, minutosInicio);
      const finM = Math.max.apply(null, minutosFin);
      duracionCierreMin = Math.max(0, Math.round(((finM - inicioM) + Number.EPSILON) * 10) / 10);
      const okCierre = duracionCierreMin < umbrales.minutos_cierre;
      condCierre = {
        clave: 'cierre',
        titulo: 'Duración del cierre',
        estado: okCierre ? 'CUMPLE' : 'NO_CUMPLE',
        motivo: okCierre
          ? `${duracionCierreMin} min (< ${umbrales.minutos_cierre} min)`
          : `${duracionCierreMin} min (supera ${umbrales.minutos_cierre} min)`
      };
    }

    const condiciones = [condPct, condFam, condPend, condCierre];
    const cumple = condiciones.every(c => c.estado === 'CUMPLE');

    noches.push({
      fecha,
      cajas_contadas: cajasContadas,
      cajas_diferencia: cajasDiferencia,
      pct,
      familias,
      pendientes_viejos: pendientesViejos,
      duracion_cierre_min: duracionCierreMin,
      condiciones,
      cumple
    });
  }

  noches.sort((a, b) => b.fecha.localeCompare(a.fecha));
  return noches;
}

/**
 * Calcula la racha de noches seguidas que cumplen contando hacia atrás desde la última noche con cuadre.
 * - Un día con documentos importados y sin `CUADRE_LINEAS` rompe la racha.
 * - Un día sin documentos ni cuadre (p. ej. domingo) no la rompe ni suma.
 *
 * @param {Array<Object>} noches - Ordenadas de más reciente a más antigua
 * @param {Array<Object>} documentos
 * @param {Object} [umbrales]
 * @returns {{ noches_seguidas: number, objetivo: number, ultima_fecha: string, listo_para_dejar_excel: boolean }}
 */
function calcularRachaFiabilidadPuro_(noches, documentos, umbrales, recuentos) {
  const umb = parsearUmbralesFiabilidad_(umbrales);
  const lista = Array.isArray(noches) ? noches.slice().sort((a, b) => b.fecha.localeCompare(a.fecha)) : [];
  if (lista.length === 0) {
    return {
      noches_seguidas: 0,
      objetivo: umb.noches,
      ultima_fecha: '',
      listo_para_dejar_excel: false
    };
  }

  // T-095 H.5: fechas de recuento general marcados como «punto de partida» (no entran en la racha ni penalizan días sin datos previos).
  const fechasPuntoPartida = new Set();
  for (const r of (Array.isArray(recuentos) ? recuentos : [])) {
    if (!r || String(r.tipo || '').toUpperCase() !== 'GENERAL' || String(r.estado || '').toUpperCase() !== 'APLICADO') continue;
    let cerr = {};
    try { cerr = typeof r.cerrados === 'object' ? r.cerrados : JSON.parse(String(r.cerrados || '{}')); } catch (e) {}
    if (cerr && cerr.punto_partida === true) {
      const fr = _fiabFechaNorm_(r.fecha);
      if (fr) fechasPuntoPartida.add(fr);
    }
  }

  const nochePorFecha = new Map();
  for (const n of lista) {
    if (n && n.fecha) nochePorFecha.set(n.fecha, n);
  }
  const fechasConDocs = new Set();
  for (const d of (Array.isArray(documentos) ? documentos : [])) {
    if (!d) continue;
    const f = _fiabFechaNorm_(d.dia_carga || d.fecha_documento);
    if (f) fechasConDocs.add(f);
  }

  const ultimaFecha = lista[0].fecha;
  const primeraFecha = lista[lista.length - 1].fecha;
  let seguidas = 0;
  let cursor = ultimaFecha;
  let guardia = 0;

  while (cursor && cursor >= primeraFecha && guardia < 400) {
    guardia++;
    if (fechasPuntoPartida.has(cursor)) {
      break;
    }
    if (nochePorFecha.has(cursor)) {
      if (nochePorFecha.get(cursor).cumple === true) {
        seguidas++;
      } else {
        break;
      }
    } else if (fechasConDocs.has(cursor)) {
      break;
    }
    cursor = _fiabRestarDia_(cursor);
  }

  return {
    noches_seguidas: seguidas,
    objetivo: umb.noches,
    ultima_fecha: ultimaFecha,
    listo_para_dejar_excel: seguidas >= umb.noches
  };
}

class FiabilidadService {
  constructor(options = {}) {
    const opts = options || {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (FIAB_MODS_NODE_ && FIAB_MODS_NODE_.repo ? FIAB_MODS_NODE_.repo.SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass() : null);
    if (!this.repo) {
      throw new Error('SheetsRepository no está disponible en FiabilidadService.');
    }
    this.propertiesService = _fiabResolverProps_(opts.propertiesService);
    this.lockService = _fiabResolverLock_(opts.lockService);
  }

  _leerUmbrales_() {
    let raw = '';
    if (this.propertiesService && typeof this.propertiesService.getProperty === 'function') {
      try {
        raw = this.propertiesService.getProperty('FIABILIDAD_UMBRALES') || '';
      } catch (e) {
        raw = '';
      }
    }
    return parsearUmbralesFiabilidad_(raw);
  }

  /**
   * Lee una hoja en modo estrictamente solo lectura (sin alterar cabeceras si faltan columnas nuevas).
   * @private
   */
  _leerSoloLectura_(nombreHoja) {
    try {
      const ss = this.repo.getSpreadsheet();
      if (!ss) return [];
      const sheet = ss.getSheetByName(nombreHoja);
      if (!sheet) return [];
      const lastRow = sheet.getLastRow();
      const lastCol = sheet.getLastColumn();
      if (lastRow <= 1 || lastCol === 0) return [];
      const matrix = sheet.getRange(1, 1, lastRow, lastCol).getValues();
      if (typeof this.repo._parseMatrixToRecords_ === 'function') {
        return this.repo._parseMatrixToRecords_(matrix);
      }
      const headers = matrix[0].map(h => String(h || '').trim());
      const out = [];
      for (let i = 1; i < matrix.length; i++) {
        const obj = {};
        for (let j = 0; j < headers.length; j++) {
          if (headers[j]) obj[headers[j]] = matrix[i][j];
        }
        out.push(obj);
      }
      return out;
    } catch (e) {
      return [];
    }
  }

  _conBloqueo_(fn) {
    const lock = _fiabResolverLock_(this.lockService);
    if (!lock) return fn();
    let adquirido = false;
    try {
      if (typeof lock.waitLock === 'function') {
        lock.waitLock(30000);
        adquirido = true;
      } else if (typeof lock.tryLock === 'function') {
        adquirido = lock.tryLock(30000);
        if (!adquirido) throw new Error('No se pudo obtener el bloqueo para guardar la causa.');
      }
      return fn();
    } finally {
      if (adquirido && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  /**
   * Calcula las noches con cuadre en el rango opcional `{ desde, hasta }`. Solo lectura.
   */
  calcularNoches(opciones = {}) {
    const opts = opciones || {};
    const umbrales = this._leerUmbrales_();
    return calcularNochesFiabilidadPuro_({
      cuadreLineas: this._leerSoloLectura_('CUADRE_LINEAS'),
      cierreDia: this._leerSoloLectura_('CIERRE_DIA'),
      pendientes: this._leerSoloLectura_('PENDIENTES'),
      importaciones: this._leerSoloLectura_('IMPORTACIONES'),
      cuadres: this._leerSoloLectura_('CUADRES')
    }, {
      umbrales,
      desde: opts.desde,
      hasta: opts.hasta
    });
  }

  /**
   * Calcula la racha de noches seguidas que cumplen. Solo lectura.
   */
  racha() {
    const umbrales = this._leerUmbrales_();
    const noches = calcularNochesFiabilidadPuro_({
      cuadreLineas: this._leerSoloLectura_('CUADRE_LINEAS'),
      cierreDia: this._leerSoloLectura_('CIERRE_DIA'),
      pendientes: this._leerSoloLectura_('PENDIENTES'),
      importaciones: this._leerSoloLectura_('IMPORTACIONES'),
      cuadres: this._leerSoloLectura_('CUADRES')
    }, { umbrales });
    const docs = this._leerSoloLectura_('DOCUMENTOS');
    const recuentos = this._leerSoloLectura_('RECUENTOS');
    return calcularRachaFiabilidadPuro_(noches, docs, umbrales, recuentos);
  }

  /**
   * Devuelve `{ racha, noches, umbrales, causas, dias }` en modo solo lectura.
   * `dias` se acota siempre entre 1 y 60 (por defecto 30).
   */
  obtenerFiabilidad(params = {}) {
    const p = params && typeof params === 'object' ? params : {};
    const diasNum = Number(p.dias);
    const dias = Number.isFinite(diasNum) && diasNum > 0
      ? Math.max(1, Math.min(60, Math.floor(diasNum)))
      : 30;
    const umbrales = this._leerUmbrales_();
    const todasNoches = calcularNochesFiabilidadPuro_({
      cuadreLineas: this._leerSoloLectura_('CUADRE_LINEAS'),
      cierreDia: this._leerSoloLectura_('CIERRE_DIA'),
      pendientes: this._leerSoloLectura_('PENDIENTES'),
      importaciones: this._leerSoloLectura_('IMPORTACIONES'),
      cuadres: this._leerSoloLectura_('CUADRES')
    }, { umbrales });
    const docs = this._leerSoloLectura_('DOCUMENTOS');
    const recuentos = this._leerSoloLectura_('RECUENTOS');
    const rachaInfo = calcularRachaFiabilidadPuro_(todasNoches, docs, umbrales, recuentos);
    const noches = todasNoches.slice(0, dias);

    return {
      racha: rachaInfo,
      noches,
      umbrales,
      causas: CAUSAS_FIABILIDAD_.slice(),
      dias
    };
  }

  /**
   * Guarda únicamente `causa` y `nota_causa` de una línea de `CUADRE_LINEAS` y deja rastro en `LOG_OPERACIONES`.
   * Si la hoja `CUADRE_LINEAS` aún no tiene las dos columnas nuevas, las añade al final sin mover filas.
   * No toca el stock.
   *
   * @param {string} idLineaCuadre
   * @param {string} causa
   * @param {string} [nota='']
   * @param {string} [usuario='']
   */
  explicarDiferencia(idLineaCuadre, causa, nota, usuario) {
    const idLinea = String(idLineaCuadre === null || idLineaCuadre === undefined ? '' : idLineaCuadre).trim();
    if (!idLinea) {
      throw new Error('Se requiere id_linea_cuadre para explicar la diferencia.');
    }
    const causaId = String(causa === null || causa === undefined ? '' : causa).trim().toUpperCase();
    const etiqueta = _fiabEtiquetaCausa_(causaId);
    if (!etiqueta) {
      throw new Error(`Causa no válida: «${causaId || '(vacía)'}».`);
    }
    const notaCruda = nota === null || nota === undefined ? '' : String(nota).trim();
    if (causaId === 'OTRA' && !notaCruda) {
      throw new Error('La causa OTRA requiere una nota explicativa.');
    }
    if (notaCruda.length > 200) {
      throw new Error('La nota de causa no puede superar los 200 caracteres.');
    }
    const usuarioLimpio = String(usuario || 'SISTEMA').trim();

    return this._conBloqueo_(() => {
      this.repo.actualizarCampo_('CUADRE_LINEAS', 'id_linea_cuadre', idLinea, 'causa', causaId);
      this.repo.actualizarCampo_('CUADRE_LINEAS', 'id_linea_cuadre', idLinea, 'nota_causa', notaCruda);

      if (typeof this.repo.appendLogOperacion === 'function') {
        this.repo.appendLogOperacion({
          id_log: _fiabNuevoId_('LOG'),
          fecha_hora: new Date().toISOString(),
          usuario: usuarioLimpio,
          operacion: 'EXPLICAR_DIFERENCIA',
          motivo: causaId,
          referencia: idLinea,
          estado: 'OK',
          observaciones: notaCruda || etiqueta
        });
      }

      return {
        ok: true,
        id_linea_cuadre: idLinea,
        causa: causaId,
        causa_etiqueta: etiqueta,
        nota_causa: notaCruda
      };
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    FiabilidadService,
    CAUSAS_FIABILIDAD_,
    UMBRALES_FIABILIDAD_DEFECTO_,
    parsearUmbralesFiabilidad_,
    resolverCausaLineaFiabilidad_,
    calcularNochesFiabilidadPuro_,
    calcularRachaFiabilidadPuro_
  };
}
