/**
 * STOCK-LIGHT — ResumenNocheService.js (T-063)
 *
 * Servicio de solo lectura para el paso 2 del cierre («Resumen de la noche»):
 * resume para una fecha de negocio:
 * - importado (entradas, salidas, documentos y contadores de integridad de T-062);
 * - lo que el sistema dedujo solo (confecciones del día: CONFECCION + A_CONFECCION);
 * - deudas abiertas (con antigüedad y marca ámbar si ≥ 2 días) y saldadas hoy;
 * - avisos (MODIFICADO_EN_ERP pendientes, partidas viejas ≥ dias_aviso/4, SEGUIMIENTO_DESCONOCIDO);
 * - estado global (EN_BALANCE | CON_AVISOS con recuentos).
 *
 * Lógica pura separada de la persistencia para pruebas en Node sin Google Sheets.
 * Todas las funciones auxiliares terminan en `_` (T-023).
 */

if (typeof require !== 'undefined') {
  try {
    const fechasMod = require('./Fechas');
    global.hoyMadrid = global.hoyMadrid || fechasMod.hoyMadrid;
    global.normalizarFechaNegocio = global.normalizarFechaNegocio || fechasMod.normalizarFechaNegocio;
    global.diaOperacionMovimiento_ = global.diaOperacionMovimiento_ || fechasMod.diaOperacionMovimiento_;
  } catch (e) {}
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const legMod = require('./NombresLegibles');
    global.nombreLegible_ = global.nombreLegible_ || legMod.nombreLegible_;
  } catch (e) {}
  try {
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
  } catch (e) {}
  try {
    const catMod = require('./CatalogoService');
    global.CatalogoService = global.CatalogoService || catMod.CatalogoService;
    if (catMod.esPrimeraAparicionRecepcion_) {
      global.esPrimeraAparicionRecepcion_ = global.esPrimeraAparicionRecepcion_ || catMod.esPrimeraAparicionRecepcion_;
    }
  } catch (e) {}
  try {
    const catPuro = require('./Catalogo');
    global.clasificarCombinacion = global.clasificarCombinacion || catPuro.clasificarCombinacion;
  } catch (e) {}
}

function _normResumen_(texto) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _legibleResumen_(texto) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (typeof global !== 'undefined' && typeof global.nombreLegible_ === 'function' ? global.nombreLegible_ : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim();
}

function _fechaResumen_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    try {
      const fn = typeof hoyMadrid === 'function' ? hoyMadrid : (typeof global !== 'undefined' ? global.hoyMadrid : null);
      if (typeof fn === 'function') return fn(valor);
    } catch (e) {}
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
  if (!s) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  // Cualquier fecha y hora se pasa a fecha de Madrid (hoyMadrid), nunca cortando el texto ISO UTC
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{1,2}:\d{2}/.test(s)) {
    const dtIso = new Date(s.includes('T') ? s : s.replace(' ', 'T'));
    if (!isNaN(dtIso.getTime())) return _fechaResumen_(dtIso);
  }
  const mBarras = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (mBarras) {
    return `${mBarras[3]}-${String(Number(mBarras[2])).padStart(2, '0')}-${String(Number(mBarras[1])).padStart(2, '0')}`;
  }
  const dt = new Date(s);
  if (!isNaN(dt.getTime())) return _fechaResumen_(dt);
  try {
    const fn = typeof normalizarFechaNegocio === 'function'
      ? normalizarFechaNegocio
      : (typeof global !== 'undefined' ? global.normalizarFechaNegocio : null);
    if (typeof fn === 'function') return fn(s);
  } catch (e) {}
  return '';
}

function _diasEntreResumen_(fechaDesde, fechaHasta) {
  const a = String(fechaDesde || '').split('-').map(Number);
  const b = String(fechaHasta || '').split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  if (a.some(n => !Number.isFinite(n)) || b.some(n => !Number.isFinite(n))) return 0;
  const msA = Date.UTC(a[0], a[1] - 1, a[2]);
  const msB = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.max(0, Math.round((msB - msA) / 86400000));
}

function _parsearObsRecetaResumen_(obs) {
  const texto = String(obs || '').trim();
  const out = { receta: '', doc: '', linea: '', destino: '' };
  if (!texto) return out;
  const partes = texto.split(';');
  for (let i = 0; i < partes.length; i++) {
    const p = partes[i].trim();
    const idx = p.indexOf(':');
    if (idx <= 0) continue;
    const k = p.slice(0, idx).trim().toUpperCase();
    const v = p.slice(idx + 1).trim();
    if (k === 'RECETA') out.receta = v;
    else if (k === 'DOC') out.doc = v;
    else if (k === 'LINEA') out.linea = v;
    else if (k === 'DESTINO') out.destino = v;
  }
  return out;
}

function _esActivaResumen_(val) {
  if (val === false) return false;
  const s = String(val === undefined || val === null ? 'TRUE' : val).trim().toUpperCase();
  return s !== 'FALSE' && s !== 'NO' && s !== '0';
}

function _definirUmbralesGruposResumen_(agrupaciones) {
  const filas = (Array.isArray(agrupaciones) ? agrupaciones : [])
    .filter(f => f && _esActivaResumen_(f.activo !== undefined ? f.activo : f.activa))
    .filter(f => _normResumen_(f.agrupacion) === 'COMERCIAL');
  const mapa = new Map();
  for (const f of filas) {
    const grupo = String(f.grupo || '').trim() || 'SIN CLASIFICAR';
    const clave = _normResumen_(grupo);
    if (!mapa.has(clave)) {
      mapa.set(clave, { grupo, dias_aviso: 4 });
    }
    const def = mapa.get(clave);
    if (f.dias_aviso !== undefined && f.dias_aviso !== null && String(f.dias_aviso).trim() !== '') {
      const d = Number(f.dias_aviso);
      if (Number.isFinite(d) && d >= 0) def.dias_aviso = d;
    }
  }
  return mapa;
}

function _formatearParResumen_(articulo, envase) {
  const a = _legibleResumen_(articulo);
  const e = _legibleResumen_(envase);
  return [a, e].filter(Boolean).join(' ');
}

/**
 * Cálculo puro del Resumen de la noche para una fecha de negocio (T-063 regla 3).
 *
 * Invariantes garantizados:
 * - sum(deducido.cajas_destino) === suma de cajas de los movimientos CONFECCION del día;
 * - sum(deudas.abiertas.cajas) === suma de cajas de CONFECCIONES_PENDIENTES en estado DEUDA.
 *
 * @param {string} fecha - YYYY-MM-DD
 * @param {Object} datos
 * @returns {Object}
 */
function calcularResumenNochePuro_(fecha, datos) {
  const fechaObj = _fechaResumen_(fecha);
  const src = datos && typeof datos === 'object' ? datos : {};
  const importaciones = Array.isArray(src.importaciones) ? src.importaciones : [];
  const documentos = Array.isArray(src.documentos) ? src.documentos : [];
  const movimientos = Array.isArray(src.movimientos) ? src.movimientos : [];
  const capas = Array.isArray(src.capas) ? src.capas : [];
  const pendientes = Array.isArray(src.pendientes) ? src.pendientes : [];
  const logOperaciones = Array.isArray(src.logOperaciones) ? src.logOperaciones : [];
  const deudasFilas = Array.isArray(src.confeccionesPendientes) ? src.confeccionesPendientes : [];
  const catalogoConfig = src.catalogoConfig || { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };

  // Mapa dia_carga por documento para fecha de operación de movimientos
  const diaCargaPorDoc = new Map();
  for (const d of documentos) {
    if (!d || !d.dia_carga) continue;
    const dc = _fechaResumen_(d.dia_carga);
    if (!dc) continue;
    const idDoc = String(d.id_documento || '').trim();
    if (idDoc) diaCargaPorDoc.set(idDoc, dc);
    if (d.serie !== undefined && d.numero !== undefined) {
      const ref = `${String(d.serie || '').trim()}/${String(d.numero || '').trim()}`;
      if (ref !== '/') diaCargaPorDoc.set(ref, dc);
    }
  }

  const fechaMovDe = (m) => {
    if (!m) return '';
    const refId = String(m.id_documento_ref || '').trim();
    const refDoc = String(m.documento_ref || '').trim();
    if (refId && diaCargaPorDoc.has(refId)) return diaCargaPorDoc.get(refId);
    if (refDoc && diaCargaPorDoc.has(refDoc)) return diaCargaPorDoc.get(refDoc);
    return _fechaResumen_(m.fecha_negocio) || _fechaResumen_(m.fecha_hora);
  };

  // 1. IMPORTADO: entradas, salidas, documentos y contadores de integridad T-062
  let cajasEntran = 0;
  let cajasSalen = 0;
  for (const m of movimientos) {
    if (!m) continue;
    if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
    if (fechaMovDe(m) !== fechaObj) continue;
    const tipo = String(m.tipo_movimiento || '').trim().toUpperCase();
    const motivo = String(m.motivo_ajuste || '').trim().toUpperCase();
    const origen = String(m.origen_dato || '').trim().toUpperCase();
    const cajas = Math.abs(Number(m.cajas || 0));
    if (tipo === 'ENTRADA' && motivo !== 'STOCK_INICIAL' && origen !== 'STOCK_INICIAL') {
      cajasEntran += cajas;
    } else if (tipo === 'SALIDA') {
      cajasSalen += cajas;
    }
  }

  let docsRecepciones = 0;
  let docsVentas = 0;
  for (const d of documentos) {
    if (!d) continue;
    const est = String(d.estado_proceso || '').trim().toUpperCase();
    if (est !== 'CONFIRMADO' && est !== 'CONFIRMADO_PARCIAL') continue;
    const fDoc = _fechaResumen_(d.dia_carga) || _fechaResumen_(d.fecha_documento);
    if (fDoc !== fechaObj) continue;
    const tDoc = String(d.tipo_documento || '').trim().toUpperCase();
    if (tDoc === 'COMPRA' || tDoc === 'ENTRADA' || tDoc === 'RECEPCION' || tDoc === 'RECEPCIONES') {
      docsRecepciones++;
    } else if (tDoc === 'SALIDA' || tDoc === 'VENTA' || tDoc === 'VENTAS') {
      docsVentas++;
    }
  }

  // Atribuir cada importación al día de negocio (dia_carga || fecha_documento) de los documentos que importó
  const fechasPorHashImp = new Map();
  for (const d of documentos) {
    if (!d) continue;
    const h = String(d.sha256_hash || '').trim();
    if (!h) continue;
    const fDoc = _fechaResumen_(d.dia_carga) || _fechaResumen_(d.fecha_documento);
    if (!fDoc) continue;
    if (!fechasPorHashImp.has(h)) fechasPorHashImp.set(h, new Map());
    const porFecha = fechasPorHashImp.get(h);
    const cajasDoc = Math.abs(Number(d.total_cajas || 0)) || 1;
    porFecha.set(fDoc, (porFecha.get(fDoc) || 0) + cajasDoc);
  }

  const fechasPorIdImpPend = new Map();
  for (const p of pendientes) {
    if (!p) continue;
    const idImp = String(p.id_importacion || '').trim();
    if (!idImp) continue;
    const fPend = _fechaResumen_(p.fecha_negocio);
    if (!fPend) continue;
    if (!fechasPorIdImpPend.has(idImp)) fechasPorIdImpPend.set(idImp, new Map());
    const porFecha = fechasPorIdImpPend.get(idImp);
    porFecha.set(fPend, (porFecha.get(fPend) || 0) + (Math.abs(Number(p.cajas || 0)) || 1));
  }

  const fechaNegocioImportacion = (imp) => {
    const h = String(imp.hash || '').trim();
    if (h && fechasPorHashImp.has(h)) {
      const porFecha = fechasPorHashImp.get(h);
      let mejorFecha = '';
      let mejorPeso = -1;
      for (const [f, peso] of porFecha.entries()) {
        if (peso > mejorPeso || (peso === mejorPeso && f > mejorFecha)) {
          mejorPeso = peso;
          mejorFecha = f;
        }
      }
      if (mejorFecha) return mejorFecha;
    }
    const idImp = String(imp.id_importacion || '').trim();
    if (idImp && fechasPorIdImpPend.has(idImp)) {
      const porFecha = fechasPorIdImpPend.get(idImp);
      let mejorFecha = '';
      let mejorPeso = -1;
      for (const [f, peso] of porFecha.entries()) {
        if (peso > mejorPeso || (peso === mejorPeso && f > mejorFecha)) {
          mejorPeso = peso;
          mejorFecha = f;
        }
      }
      if (mejorFecha) return mejorFecha;
    }
    return _fechaResumen_(imp.fecha_hora);
  };

  let cajasCsv = 0;
  let cajasConDeuda = 0;
  let deudasSaldadasImp = 0;
  for (const imp of importaciones) {
    if (!imp) continue;
    const est = String(imp.estado || '').trim().toUpperCase();
    if (est !== 'CONFIRMADA') continue;
    const fImp = fechaNegocioImportacion(imp);
    if (fImp !== fechaObj) continue;
    cajasCsv += Number(imp.cajas_csv || 0);
    cajasConDeuda += Number(imp.cajas_con_deuda || 0);
    deudasSaldadasImp += Number(imp.deudas_saldadas || 0);
  }

  const importado = {
    cajas_entran: cajasEntran,
    cajas_salen: cajasSalen,
    documentos: docsRecepciones + docsVentas,
    documentos_recepciones: docsRecepciones,
    documentos_ventas: docsVentas,
    cajas_csv: cajasCsv,
    cajas_con_deuda: cajasConDeuda,
    deudas_saldadas: deudasSaldadasImp
  };

  // 2. LO QUE EL SISTEMA DEDUJO SOLO: movimientos CONFECCION + A_CONFECCION del día
  const gruposDeducido = new Map();
  const asegurarGrupoDeducido = (idReceta, destArt, destEnv) => {
    const clave = `${idReceta}|${destArt}|${destEnv}`;
    if (!gruposDeducido.has(clave)) {
      gruposDeducido.set(clave, {
        id_receta: idReceta,
        destino_articulo: destArt,
        destino_envase: destEnv,
        cajas_destino: 0,
        origenesMap: new Map(),
        docsMap: new Map()
      });
    }
    return gruposDeducido.get(clave);
  };

  // Primera pasada: CONFECCION (+1) para fijar exactamente cada grupo receta + destino
  let totalCajasConfeccion = 0;
  for (const m of movimientos) {
    if (!m) continue;
    if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
    if (fechaMovDe(m) !== fechaObj) continue;
    const tipo = String(m.tipo_movimiento || '').trim().toUpperCase();
    const motivo = String(m.motivo_ajuste || '').trim().toUpperCase();
    if (tipo !== 'AJUSTE' || motivo !== 'CONFECCION') continue;
    const cajas = Math.abs(Number(m.cajas || 0));
    if (cajas <= 0) continue;

    const meta = _parsearObsRecetaResumen_(m.observaciones);
    const idReceta = String(meta.receta || '').trim();
    const destArt = _normResumen_(m.codigo_articulo);
    const destEnv = _normResumen_(m.codigo_envase);
    const docRef = String(meta.doc || m.documento_ref || '').trim();
    const linea = String(meta.linea || '').trim();

    const grp = asegurarGrupoDeducido(idReceta, destArt, destEnv);
    grp.cajas_destino += cajas;
    totalCajasConfeccion += cajas;

    const docClave = `${docRef}|${linea}`;
    if (!grp.docsMap.has(docClave)) {
      grp.docsMap.set(docClave, { documento: docRef, linea, cajas: 0 });
    }
    grp.docsMap.get(docClave).cajas += cajas;
  }

  // Segunda pasada: A_CONFECCION (-1) para asociar orígenes consumidos a su grupo receta + destino
  for (const m of movimientos) {
    if (!m) continue;
    if (String(m.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
    if (fechaMovDe(m) !== fechaObj) continue;
    const tipo = String(m.tipo_movimiento || '').trim().toUpperCase();
    const motivo = String(m.motivo_ajuste || '').trim().toUpperCase();
    if (tipo !== 'AJUSTE' || motivo !== 'A_CONFECCION') continue;
    const cajas = Math.abs(Number(m.cajas || 0));
    if (cajas <= 0) continue;

    const meta = _parsearObsRecetaResumen_(m.observaciones);
    const idReceta = String(meta.receta || '').trim();
    let destArt = '';
    let destEnv = '';
    if (meta.destino && meta.destino.includes('|')) {
      const partes = meta.destino.split('|');
      destArt = _normResumen_(partes[0]);
      destEnv = _normResumen_(partes[1]);
    }
    const clave = `${idReceta}|${destArt}|${destEnv}`;
    let grp = gruposDeducido.get(clave) || null;
    if (!grp && idReceta) {
      for (const cand of gruposDeducido.values()) {
        if (cand.id_receta === idReceta) {
          grp = cand;
          break;
        }
      }
    }
    if (!grp) continue;

    const origArt = _normResumen_(m.codigo_articulo);
    const origEnv = _normResumen_(m.codigo_envase);
    const claveOrig = `${origArt}|${origEnv}`;
    if (!grp.origenesMap.has(claveOrig)) {
      grp.origenesMap.set(claveOrig, { articulo: origArt, envase: origEnv, cajas: 0 });
    }
    grp.origenesMap.get(claveOrig).cajas += cajas;
  }

  const deducido = Array.from(gruposDeducido.values()).map(g => {
    const origenes = Array.from(g.origenesMap.values());
    const docs = Array.from(g.docsMap.values());
    const destTxt = `${g.cajas_destino} ${_formatearParResumen_(g.destino_articulo, g.destino_envase)}`;
    const origTxt = origenes.length > 0
      ? origenes.map(o => `${o.cajas} ${_formatearParResumen_(o.articulo, o.envase)}`).join(' + ')
      : 'sin descuento de origen';
    const primerDoc = docs[0] || { documento: '', linea: '' };
    return {
      id_receta: g.id_receta,
      destino_articulo: g.destino_articulo,
      destino_envase: g.destino_envase,
      cajas_destino: g.cajas_destino,
      origenes,
      documentos: docs,
      documento: primerDoc.documento,
      linea: primerDoc.linea,
      texto: `${destTxt} ← ${origTxt}`
    };
  });

  // 3. DEUDAS: abiertas (todas en estado DEUDA) y saldadas hoy
  const deudasAbiertas = [];
  const deudasSaldadasHoy = [];
  let totalCajasDeudaAbierta = 0;
  let totalCajasSaldadasHoy = 0;

  for (const fila of deudasFilas) {
    if (!fila) continue;
    const estado = String(fila.estado || '').trim().toUpperCase();
    const cajas = Math.abs(Number(fila.cajas || 0));
    const fechaFila = _fechaResumen_(fila.fecha);
    const art = _normResumen_(fila.destino_articulo);
    const env = _normResumen_(fila.destino_envase);

    if (estado === 'DEUDA') {
      const dias = fechaFila && fechaObj ? _diasEntreResumen_(fechaFila, fechaObj) : 0;
      totalCajasDeudaAbierta += cajas;
      deudasAbiertas.push({
        id: String(fila.id || '').trim(),
        fecha: fechaFila,
        articulo: art,
        envase: env,
        cajas,
        antiguedad_dias: dias,
        dias,
        ambar: dias >= 2,
        documento_ref: String(fila.documento_ref || '').trim(),
        id_receta: String(fila.id_receta || '').trim(),
        nota: String(fila.nota || '').trim()
      });
    } else if (estado === 'SALDADA') {
      const fechaRes = _fechaResumen_(fila.resuelta_en) || fechaFila;
      if (fechaRes === fechaObj) {
        totalCajasSaldadasHoy += cajas;
        deudasSaldadasHoy.push({
          id: String(fila.id || '').trim(),
          fecha: fechaFila,
          articulo: art,
          envase: env,
          cajas,
          resuelta_en: String(fila.resuelta_en || '').trim(),
          resuelta_por: String(fila.resuelta_por || '').trim(),
          documento_ref: String(fila.documento_ref || '').trim()
        });
      }
    }
  }

  deudasAbiertas.sort((a, b) => (b.antiguedad_dias - a.antiguedad_dias) || a.fecha.localeCompare(b.fecha) || a.id.localeCompare(b.id));

  // 4. AVISOS: MODIFICADO_EN_ERP pendientes, partidas viejas (regla 4.5), SEGUIMIENTO_DESCONOCIDO
  const modificadosMap = new Map();
  const catalogoPendiente = [];
  for (const p of pendientes) {
    if (!p) continue;
    if (String(p.estado || '').trim().toUpperCase() !== 'PENDIENTE') continue;
    const motivo = String(p.motivo || '').trim().toUpperCase();
    if (motivo === 'MODIFICADO_EN_ERP') {
      const claveDoc = `${String(p.tipo_doc || '').trim().toUpperCase()}|${String(p.serie || '').trim()}|${String(p.numero || '').trim()}`;
      if (!modificadosMap.has(claveDoc)) {
        modificadosMap.set(claveDoc, {
          tipo_doc: String(p.tipo_doc || '').trim().toUpperCase(),
          serie: String(p.serie || '').trim(),
          numero: String(p.numero || '').trim(),
          documento: [String(p.serie || '').trim(), String(p.numero || '').trim()].filter(Boolean).join('/'),
          fecha_negocio: _fechaResumen_(p.fecha_negocio),
          entidad: String(p.entidad || '').trim(),
          lineas: 0,
          cajas: 0
        });
      }
      const docItem = modificadosMap.get(claveDoc);
      docItem.lineas += 1;
      docItem.cajas += Math.abs(Number(p.cajas || 0));
    } else if (motivo === 'SEGUIMIENTO_DESCONOCIDO') {
      catalogoPendiente.push({
        id_pendiente: String(p.id_pendiente || '').trim(),
        articulo: _normResumen_(p.articulo),
        envase: _normResumen_(p.envase),
        cajas: Math.abs(Number(p.cajas || 0)),
        documento: [String(p.serie || '').trim(), String(p.numero || '').trim()].filter(Boolean).join('/'),
        fecha_negocio: _fechaResumen_(p.fecha_negocio)
      });
    }
  }
  const modificadosErp = Array.from(modificadosMap.values());

  // Partidas viejas por variedad (regla 4.5: dias >= dias_aviso || 4)
  const clasificarFn = typeof clasificarCombinacion === 'function'
    ? clasificarCombinacion
    : (typeof global !== 'undefined' && typeof global.clasificarCombinacion === 'function' ? global.clasificarCombinacion : null);
  const defsGrupos = _definirUmbralesGruposResumen_(catalogoConfig.agrupaciones);
  const porVariedad = new Map();
  for (const capa of capas) {
    if (!capa) continue;
    const estCapa = String(capa.estado_capa || '').trim().toUpperCase();
    const cajasRest = Number(capa.cajas_restantes || 0);
    if (estCapa === 'ANULADA' || cajasRest <= 0) continue;
    const art = _normResumen_(capa.codigo_articulo);
    const env = _normResumen_(capa.codigo_envase);
    let grupo = 'SIN CLASIFICAR';
    if (typeof clasificarFn === 'function') {
      const res = clasificarFn(art, env, catalogoConfig);
      if (res && res.cajones && res.cajones.COMERCIAL && res.cajones.COMERCIAL.grupo) {
        grupo = String(res.cajones.COMERCIAL.grupo).trim() || 'SIN CLASIFICAR';
      }
    }
    const claveGrupo = _normResumen_(grupo);
    const def = defsGrupos.get(claveGrupo) || { grupo, dias_aviso: 4 };
    const fCapa = _fechaResumen_(capa.fecha_capa);
    if (!porVariedad.has(claveGrupo)) {
      porVariedad.set(claveGrupo, {
        grupo: def.grupo,
        dias_aviso: def.dias_aviso,
        fecha_mas_antigua: fCapa,
        cajas: 0
      });
    }
    const bucket = porVariedad.get(claveGrupo);
    bucket.cajas += cajasRest;
    if (fCapa && (!bucket.fecha_mas_antigua || fCapa < bucket.fecha_mas_antigua)) {
      bucket.fecha_mas_antigua = fCapa;
    }
  }

  const partidasViejas = [];
  for (const bucket of porVariedad.values()) {
    if (!bucket.fecha_mas_antigua || !fechaObj) continue;
    const dias = _diasEntreResumen_(bucket.fecha_mas_antigua, fechaObj);
    if (dias >= bucket.dias_aviso) {
      partidasViejas.push({
        grupo: bucket.grupo,
        fecha_mas_antigua: bucket.fecha_mas_antigua,
        dias,
        dias_aviso: bucket.dias_aviso,
        cajas: bucket.cajas
      });
    }
  }
  partidasViejas.sort((a, b) => b.dias - a.dias || a.grupo.localeCompare(b.grupo));

  // Artículos nuevos dados de alta hoy cuya primera aparición fue una recepción (T-079)
  const primeraRecFn = typeof esPrimeraAparicionRecepcion_ === 'function'
    ? esPrimeraAparicionRecepcion_
    : (typeof global !== 'undefined' && typeof global.esPrimeraAparicionRecepcion_ === 'function'
      ? global.esPrimeraAparicionRecepcion_
      : null);
  const candidatosPlantilla = new Map();
  if (fechaObj && typeof primeraRecFn === 'function') {
    for (const p of pendientes) {
      if (!p) continue;
      if (String(p.motivo || '').trim().toUpperCase() !== 'SEGUIMIENTO_DESCONOCIDO') continue;
      if (String(p.estado || '').trim().toUpperCase() !== 'APLICADA') continue;
      if (_fechaResumen_(p.fecha_resolucion) !== fechaObj) continue;
      const tDoc = String(p.tipo_doc || '').trim().toUpperCase();
      if (tDoc !== 'ENTRADA' && tDoc !== 'COMPRA' && tDoc !== 'RECEPCION' && tDoc !== 'RECEPCIONES') continue;
      const artNorm = _normResumen_(p.articulo);
      if (artNorm && !candidatosPlantilla.has(artNorm)) {
        candidatosPlantilla.set(artNorm, String(p.articulo || artNorm).trim());
      }
    }
    for (const l of logOperaciones) {
      if (!l) continue;
      if (String(l.operacion || '').trim().toUpperCase() !== 'DECIDIR_SEGUIMIENTO') continue;
      if (String(l.motivo || '').trim().toUpperCase() !== 'SEGUIR') continue;
      if (_fechaResumen_(l.fecha_hora) !== fechaObj) continue;
      const artNorm = _normResumen_(l.codigo_articulo || l.articulo);
      if (artNorm && !candidatosPlantilla.has(artNorm)) {
        candidatosPlantilla.set(artNorm, String(l.codigo_articulo || l.articulo || artNorm).trim());
      }
    }
  }
  const plantillaSalidas = [];
  for (const [artNorm, artRaw] of candidatosPlantilla.entries()) {
    if (!primeraRecFn(artNorm, movimientos, pendientes)) continue;
    const artLegible = _legibleResumen_(artRaw || artNorm) || artNorm;
    plantillaSalidas.push({
      articulo: artNorm,
      articulo_legible: artLegible,
      texto: `Nuevo: ${artLegible}. Comprueba que está en la plantilla de salidas`
    });
  }

  const totalAvisos = modificadosErp.length + partidasViejas.length + catalogoPendiente.length + plantillaSalidas.length;
  const enBalance = deudasAbiertas.length === 0 && totalAvisos === 0;

  return {
    fecha: fechaObj,
    estado: enBalance ? 'EN_BALANCE' : 'CON_AVISOS',
    recuentos: {
      deudas_abiertas: deudasAbiertas.length,
      cajas_deuda_abierta: totalCajasDeudaAbierta,
      deudas_saldadas_hoy: deudasSaldadasHoy.length,
      modificados_erp: modificadosErp.length,
      partidas_viejas: partidasViejas.length,
      catalogo_pendiente: catalogoPendiente.length,
      plantilla_salidas: plantillaSalidas.length,
      total_avisos: totalAvisos
    },
    importado,
    deducido,
    total_cajas_deducidas: totalCajasConfeccion,
    deudas: {
      abiertas: deudasAbiertas,
      total_cajas_abiertas: totalCajasDeudaAbierta,
      saldadas_hoy: deudasSaldadasHoy,
      total_cajas_saldadas_hoy: totalCajasSaldadasHoy
    },
    avisos: {
      modificados_erp: modificadosErp,
      partidas_viejas: partidasViejas,
      catalogo_pendiente: catalogoPendiente,
      plantilla_salidas: plantillaSalidas,
      total: totalAvisos
    }
  };
}

class ResumenNocheService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.catalogoService]
   * @param {Function|Date|string} [options.reloj]
   * @param {Function|Date|string} [options.clock]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en ResumenNocheService');
    }
    this.repo = options.repository || new RepoClass();

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({
        repository: this.repo,
        config: options.configCatalogo || options.config || null
      })
      : null);

    this.reloj = options.reloj !== undefined ? options.reloj : options.clock;
    this.cacheService = options.cacheService || null;
  }

  _hoy_() {
    const fn = typeof hoyMadrid === 'function' ? hoyMadrid : (typeof global !== 'undefined' ? global.hoyMadrid : null);
    if (typeof fn === 'function') return fn(this.reloj);
    const valor = typeof this.reloj === 'function' ? this.reloj() : (this.reloj || new Date());
    const d = valor instanceof Date ? valor : new Date(valor);
    return isNaN(d.getTime()) ? new Date().toISOString().slice(0, 10) : d.toISOString().slice(0, 10);
  }

  _leerTabla_(metodo) {
    try {
      if (!this.repo || typeof this.repo[metodo] !== 'function') return [];
      const filas = this.repo[metodo]();
      return Array.isArray(filas) ? filas : [];
    } catch (e) {
      return [];
    }
  }

  /**
   * Devuelve el resumen de la noche para una fecha de negocio (YYYY-MM-DD).
   * Si no se indica fecha, usa hoy en Europe/Madrid.
   *
   * @param {string|Date} [fecha]
   * @returns {Object}
   */
  resumen(fecha, options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const fechaCanonica = _fechaResumen_(fecha) || this._hoy_();
    const rolClave = String(
      opts.rol
      || (typeof rolActual_ === 'function' ? rolActual_() : '')
      || 'GENERAL'
    ).trim().toUpperCase() || 'GENERAL';
    const datosVersion = (this.repo && typeof this.repo.getDatosVersion === 'function')
      ? this.repo.getDatosVersion()
      : '0';
    const cacheMod = typeof _resolverCacheInicio_ === 'function'
      ? { resolver: _resolverCacheInicio_, leer: _leerCacheTroceadaInicio_, guardar: _guardarCacheTroceadaInicio_ }
      : (typeof require !== 'undefined'
        ? (() => {
            try {
              const m = require('./InicioService');
              return { resolver: m._resolverCacheInicio_, leer: m._leerCacheTroceadaInicio_, guardar: m._guardarCacheTroceadaInicio_ };
            } catch (e) { return null; }
          })()
        : null);
    const cache = cacheMod && typeof cacheMod.resolver === 'function'
      ? cacheMod.resolver(opts.cacheService || this.cacheService)
      : null;
    const puedeUsarCache = Boolean(cache && !opts.sinCache);
    const claveResumenNoche = `resumen_noche:v1:${datosVersion}:${fechaCanonica}:${rolClave}`;
    if (puedeUsarCache && typeof cacheMod.leer === 'function') {
      const enCache = cacheMod.leer(cache, claveResumenNoche);
      if (enCache) return enCache;
    }

    if (this.repo && typeof this.repo.preloadTables === 'function') {
      this.repo.preloadTables([
        'IMPORTACIONES',
        'DOCUMENTOS',
        'MOVIMIENTOS',
        'CAPAS_FIFO',
        'PENDIENTES',
        'CONFECCIONES_PENDIENTES',
        'ATRIBUTOS',
        'REGLAS_CLASIFICACION',
        'CATALOGO',
        'AGRUPACIONES',
        'LOG_OPERACIONES',
        'AUDITORIA'
      ]);
    }

    const catalogoConfig = (this.catalogoService && typeof this.catalogoService.obtenerConfiguracion === 'function')
      ? this.catalogoService.obtenerConfiguracion()
      : { atributos: [], reglas: [], catalogo: [], agrupaciones: [] };

    const res = calcularResumenNochePuro_(fechaCanonica, {
      importaciones: this._leerTabla_('getImportaciones'),
      documentos: this._leerTabla_('getDocumentos'),
      movimientos: this._leerTabla_('getMovimientos'),
      capas: this._leerTabla_('getCapasFifo'),
      pendientes: this._leerTabla_('getPendientes'),
      logOperaciones: this._leerTabla_('getLogOperaciones'),
      confeccionesPendientes: this._leerTabla_('getConfeccionesPendientes'),
      catalogoConfig
    });

    // T-068: última autoauditoría arriba del todo del Resumen de la noche
    let ultimaAud = null;
    try {
      const filasAud = this._leerTabla_('getAuditoria');
      if (filasAud.length > 0) {
        const parserAud = typeof _parsearFilaAuditoria_ === 'function'
          ? _parsearFilaAuditoria_
          : (typeof require !== 'undefined' ? require('./AuditoriaService')._parsearFilaAuditoria_ : null);
        if (typeof parserAud === 'function') {
          ultimaAud = parserAud(filasAud[filasAud.length - 1]);
        }
      }
    } catch (e) {
      ultimaAud = null;
    }
    res.auditoria = ultimaAud;
    if (puedeUsarCache && typeof cacheMod.guardar === 'function') {
      cacheMod.guardar(cache, claveResumenNoche, res, 21600);
    }
    return res;
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ResumenNocheService,
    calcularResumenNochePuro_
  };
}
