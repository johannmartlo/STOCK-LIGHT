/**
 * STOCK-LIGHT — DescuadreService.js (T-046)
 *
 * Revisión de descuadres de la noche:
 * - `analizar(fecha)`: cruza las líneas del cuadre (`CUADRE_LINEAS`) del día con los
 *   ajustes `CONFECCION` del día y las reglas `CONFECCION = BAJO_PEDIDO` del catálogo.
 * - `confirmarPropuesta(propuesta, usuario)`: registra los movimientos (`A_CONFECCION`,
 *   `DESTRIO`, `RECUENTO` o reproceso sin destrío + sobrante) sustituyendo sin doble
 *   apunte cualquier ajuste provisional del cuadre.
 * - `confirmarTodasConfecciones(fecha, opciones, usuario)`: confirma en bloque todas
 *   las propuestas de confección pendientes del día.
 * - `deshacerConfirmacion(idConfirmacion, usuario)`: anula exactamente lo creado por
 *   una confirmación y devuelve las líneas a estado PENDIENTE.
 * - `resumenConfeccionDia(fecha)`: resume la confección confirmada para el parte de la noche.
 *
 * El motor (`MovementService`, `Libro`, `InventoryEngine`) solo se usa, nunca se modifica.
 */

if (typeof require !== 'undefined') {
  try {
    const idsMod = require('./Ids');
    global.nuevoId = global.nuevoId || idsMod.nuevoId;
  } catch (e) {}
  try {
    const normMod = require('./Normalizacion');
    global.normalizarNombre = global.normalizarNombre || normMod.normalizarNombre;
  } catch (e) {}
  try {
    const fechasMod = require('./Fechas');
    global.hoyMadrid = global.hoyMadrid || fechasMod.hoyMadrid;
    global.normalizarFechaNegocio = global.normalizarFechaNegocio || fechasMod.normalizarFechaNegocio;
  } catch (e) {}
  try {
    const nombresMod = require('./NombresLegibles');
    global.nombreLegible_ = global.nombreLegible_ || nombresMod.nombreLegible_;
  } catch (e) {}
  try {
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
  } catch (e) {}
  try {
    const movMod = require('./MovementService');
    global.MovementService = global.MovementService || movMod.MovementService;
  } catch (e) {}
  try {
    const catMod = require('./CatalogoService');
    global.CatalogoService = global.CatalogoService || catMod.CatalogoService;
  } catch (e) {}
  try {
    const corrMod = require('./CorreccionService');
    global.CorreccionService = global.CorreccionService || corrMod.CorreccionService;
  } catch (e) {}
  try {
    const recMod = require('./Recetas');
    global.RecetasService = global.RecetasService || recMod.RecetasService;
  } catch (e) {}
}

function _normDescuadre_(texto) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function' ? global.normalizarNombre : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _nombreLegibleDescuadre_(texto) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (typeof global !== 'undefined' && typeof global.nombreLegible_ === 'function' ? global.nombreLegible_ : null);
  if (typeof fn === 'function') return fn(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim();
}

function _fechaDescuadre_(valor) {
  if (valor === null || valor === undefined || valor === '') return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    try {
      const fn = typeof hoyMadrid === 'function' ? hoyMadrid : (typeof global !== 'undefined' ? global.hoyMadrid : null);
      if (typeof fn === 'function') return fn(valor);
    } catch (e) {}
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Europe/Madrid',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).format(valor);
  }
  const texto = String(valor).trim();
  if (!texto) return '';
  if (/^\d{4}-\d{2}-\d{2}/.test(texto)) return texto.slice(0, 10);
  const fn = typeof normalizarFechaNegocio === 'function'
    ? normalizarFechaNegocio
    : (typeof global !== 'undefined' ? global.normalizarFechaNegocio : null);
  if (typeof fn === 'function') {
    try {
      return fn(texto);
    } catch (e) {}
  }
  const d = new Date(texto);
  return isNaN(d.getTime()) ? '' : _fechaDescuadre_(d);
}

function _splitListaDescuadre_(valor) {
  if (Array.isArray(valor)) {
    return valor.map(v => String(v || '').trim()).filter(Boolean);
  }
  return String(valor === null || valor === undefined ? '' : valor)
    .split(',')
    .map(v => v.trim())
    .filter(Boolean);
}

function _anuladosDescuadre_(movimientos) {
  const anulados = new Set();
  for (const mov of (Array.isArray(movimientos) ? movimientos : [])) {
    if (!mov) continue;
    const tipo = String(mov.tipo_movimiento || '').trim().toUpperCase();
    const motivo = String(mov.motivo_ajuste || '').trim().toUpperCase();
    const ref = String(mov.id_movimiento_ref || '').trim();
    if (ref && (tipo === 'ANULACION' || motivo === 'ANULACION_AJUSTE')) {
      anulados.add(ref);
    }
  }
  return anulados;
}

function _coincideOrigenDescuadre_(linea, origenSpec) {
  if (!linea || !origenSpec) return false;
  const artLinea = _normDescuadre_(linea.articulo);
  const envLinea = _normDescuadre_(linea.envase);
  const artSpec = _normDescuadre_(origenSpec.articulo);
  const envSpec = _normDescuadre_(origenSpec.envase);
  if (!artSpec || !artLinea) return false;
  const coincideArt = artLinea === artSpec || artLinea.includes(artSpec);
  if (!coincideArt) return false;
  if (!envSpec) return true;
  return envLinea === envSpec || envLinea.includes(envSpec);
}

/**
 * Reparte un entero total de cajas entre pesos positivos (método de mayores restos),
 * garantizando que la suma de enteros coincida exactamente con `total`.
 * @param {number} total
 * @param {Array<number>} pesos
 * @returns {Array<number>}
 * @private
 */
function _repartirEnterosProporcional_(total, pesos) {
  const n = Array.isArray(pesos) ? pesos.length : 0;
  if (n === 0 || total <= 0) return new Array(n).fill(0);
  const sumaPesos = pesos.reduce((acc, p) => acc + Math.max(0, Number(p || 0)), 0);
  if (sumaPesos <= 0) {
    const base = Math.floor(total / n);
    const resto = total - base * n;
    return pesos.map((_, i) => base + (i < resto ? 1 : 0));
  }
  const exactos = pesos.map(p => (total * Math.max(0, Number(p || 0))) / sumaPesos);
  const enteros = exactos.map(v => Math.floor(v));
  let faltan = total - enteros.reduce((acc, v) => acc + v, 0);
  const restos = exactos.map((v, idx) => ({ idx, resto: v - enteros[idx], peso: pesos[idx] }));
  restos.sort((a, b) => (b.resto !== a.resto ? b.resto - a.resto : (b.peso !== a.peso ? b.peso - a.peso : a.idx - b.idx)));
  for (let i = 0; i < faltan; i++) {
    enteros[restos[i % n].idx] += 1;
  }
  return enteros;
}

function _parsearMetaObservaciones_(observaciones) {
  const texto = String(observaciones || '');
  const meta = {
    idConfirmacion: '',
    idReceta: '',
    docRef: '',
    linea: '',
    idConfeccionPendiente: '',
    destinoArticulo: '',
    destinoEnvase: '',
    confeccionCajas: 0
  };
  const mDesc = texto.match(/DESCUADRE:([^;\s]+)/);
  if (mDesc) meta.idConfirmacion = mDesc[1];
  const mRec = texto.match(/RECETA:([^;\s]+)/);
  if (mRec) meta.idReceta = mRec[1];
  const mDoc = texto.match(/DOC:([^;\s]+)/);
  if (mDoc) meta.docRef = mDoc[1];
  const mLinea = texto.match(/LINEA:([^;\s]+)/);
  if (mLinea) meta.linea = mLinea[1];
  const mPend = texto.match(/CONFECCION_PENDIENTE:([^;\s]+)/);
  if (mPend) meta.idConfeccionPendiente = mPend[1];
  const mDest = texto.match(/DESTINO:([^;|]+)\|([^;]*)/);
  if (mDest) {
    meta.destinoArticulo = _normDescuadre_(mDest[1]);
    meta.destinoEnvase = _normDescuadre_(mDest[2]);
  }
  const mConf = texto.match(/CONFECCION:(\d+)/);
  if (mConf) meta.confeccionCajas = Number(mConf[1] || 0);
  return meta;
}

function _cajasConfirmadasEnLinea_(linea, movById, anulados) {
  const ids = _splitListaDescuadre_(linea && linea.ids_movimientos);
  let total = 0;
  for (const id of ids) {
    if (anulados.has(id)) continue;
    const mov = movById.get(id);
    if (!mov) continue;
    total += Math.abs(Number(mov.cajas || 0));
  }
  return total;
}

/**
 * Análisis puro de descuadres de una fecha a partir de las tablas en memoria (T-046 regla 4).
 * No accede a Google Sheets ni a ningún servicio externo.
 *
 * @param {Object} datos
 * @returns {Object}
 * @private
 */
function analizarDescuadresPuro_(datos) {
  const fecha = _fechaDescuadre_(datos && datos.fecha);
  const movimientos = Array.isArray(datos && datos.movimientos) ? datos.movimientos : [];
  const capas = Array.isArray(datos && datos.capas) ? datos.capas : [];
  const cuadreLineasTodas = Array.isArray(datos && datos.cuadreLineas) ? datos.cuadreLineas : [];
  const confeccionesPendientes = Array.isArray(datos && datos.confeccionesPendientes) ? datos.confeccionesPendientes : [];
  const obtenerConfigBajoPedido = typeof (datos && datos.obtenerConfigBajoPedido) === 'function'
    ? datos.obtenerConfigBajoPedido
    : (() => ({ bajoPedido: false, origenes: [] }));
  const obtenerReceta = typeof (datos && datos.obtenerReceta) === 'function'
    ? datos.obtenerReceta
    : (() => null);

  const anulados = _anuladosDescuadre_(movimientos);
  const movById = new Map();
  for (const mov of movimientos) {
    if (mov && mov.id_movimiento) {
      movById.set(String(mov.id_movimiento).trim(), mov);
    }
  }

  // Capas activas por clave articulo|envase ordenadas por FIFO (para selector opcional de partida)
  const capasPorClave = new Map();
  for (const capa of capas) {
    if (!capa) continue;
    const est = String(capa.estado_capa || '').trim().toUpperCase();
    const rest = Number(capa.cajas_restantes || 0);
    if (est !== 'ACTIVA' || rest <= 0) continue;
    const clave = `${_normDescuadre_(capa.codigo_articulo)}|${_normDescuadre_(capa.codigo_envase)}`;
    if (!capasPorClave.has(clave)) capasPorClave.set(clave, []);
    capasPorClave.get(clave).push({
      id_capa: String(capa.id_capa || '').trim(),
      fecha_capa: _fechaDescuadre_(capa.fecha_capa),
      proveedor: String(capa.proveedor || '').trim(),
      partida: String(capa.partida || '').trim(),
      cajas_restantes: rest
    });
  }
  for (const lista of capasPorClave.values()) {
    lista.sort((a, b) => {
      if (a.fecha_capa !== b.fecha_capa) return a.fecha_capa < b.fecha_capa ? -1 : 1;
      return a.id_capa.localeCompare(b.id_capa);
    });
  }

  // 1. Ajustes CONFECCION activos del día (agrupados por articulo|envase)
  const confeccionMap = new Map();
  for (const mov of movimientos) {
    if (!mov) continue;
    if (String(mov.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
    if (String(mov.tipo_movimiento || '').trim().toUpperCase() !== 'AJUSTE') continue;
    if (Number(mov.signo || 0) !== 1) continue;
    if (String(mov.motivo_ajuste || '').trim().toUpperCase() !== 'CONFECCION') continue;
    const idMov = String(mov.id_movimiento || '').trim();
    if (anulados.has(idMov)) continue;
    const fMov = _fechaDescuadre_(mov.fecha_negocio) || _fechaDescuadre_(mov.fecha_hora);
    if (fecha && fMov !== fecha) continue;

    const art = _normDescuadre_(mov.codigo_articulo);
    const env = _normDescuadre_(mov.codigo_envase);
    const clave = `${art}|${env}`;
    if (!confeccionMap.has(clave)) {
      const cfg = obtenerConfigBajoPedido(art, env) || { bajoPedido: false, origenes: [] };
      let origenesCfg = Array.isArray(cfg.origenes) ? cfg.origenes : [];
      if (origenesCfg.length === 0) {
        const rec = obtenerReceta(art, env, fecha);
        if (rec && Array.isArray(rec.origenes) && rec.origenes.length > 0) {
          origenesCfg = rec.origenes;
        }
      }
      confeccionMap.set(clave, {
        clave,
        articulo: art,
        envase: env,
        cajas: 0,
        origenesConfig: origenesCfg,
        movimientos: []
      });
    }
    const item = confeccionMap.get(clave);
    item.cajas += Math.abs(Number(mov.cajas || 0));
    item.movimientos.push(idMov);
  }

  // Ajustes A_CONFECCION ya confirmados hoy (por destino) y cobertura por receta / pendiente resuelta (T-055 C6)
  const aConfeccionConfirmadosPorDestino = new Map();
  const aConfeccionActivosHoy = [];
  const pendientesSinCubrirPorDestDoc = new Map();
  for (const p of confeccionesPendientes) {
    if (!p) continue;
    if (String(p.estado || 'PENDIENTE').trim().toUpperCase() !== 'PENDIENTE') continue;
    const fP = _fechaDescuadre_(p.fecha);
    if (fecha && fP && fP !== fecha) continue;
    const dArt = _normDescuadre_(p.destino_articulo);
    const dEnv = _normDescuadre_(p.destino_envase);
    const docRef = String(p.documento_ref || '').trim();
    if (!dArt || !docRef) continue;
    const k = `${dArt}|${dEnv}|${docRef}`;
    pendientesSinCubrirPorDestDoc.set(k, (pendientesSinCubrirPorDestDoc.get(k) || 0) + Math.abs(Number(p.cajas || 0)));
  }

  const gruposCoberturaPorDestino = new Map();
  for (const mov of movimientos) {
    if (!mov) continue;
    if (String(mov.estado || '').trim().toUpperCase() !== 'CONFIRMADO') continue;
    if (String(mov.tipo_movimiento || '').trim().toUpperCase() !== 'AJUSTE') continue;
    if (Number(mov.signo || 0) !== -1) continue;
    if (String(mov.motivo_ajuste || '').trim().toUpperCase() !== 'A_CONFECCION') continue;
    const idMov = String(mov.id_movimiento || '').trim();
    if (anulados.has(idMov)) continue;
    const fMov = _fechaDescuadre_(mov.fecha_negocio) || _fechaDescuadre_(mov.fecha_hora);
    if (fecha && fMov !== fecha) continue;

    const meta = _parsearMetaObservaciones_(mov.observaciones);
    const art = _normDescuadre_(mov.codigo_articulo);
    const env = _normDescuadre_(mov.codigo_envase);
    const cajas = Math.abs(Number(mov.cajas || 0));
    aConfeccionActivosHoy.push({
      id_movimiento: idMov,
      articulo: art,
      envase: env,
      cajas,
      idConfirmacion: meta.idConfirmacion,
      idReceta: meta.idReceta,
      docRef: meta.docRef,
      idConfeccionPendiente: meta.idConfeccionPendiente,
      destinoArticulo: meta.destinoArticulo,
      destinoEnvase: meta.destinoEnvase,
      confeccionCajas: meta.confeccionCajas
    });
    if (meta.destinoArticulo) {
      const claveDest = `${meta.destinoArticulo}|${meta.destinoEnvase}`;
      aConfeccionConfirmadosPorDestino.set(
        claveDest,
        (aConfeccionConfirmadosPorDestino.get(claveDest) || 0) + cajas
      );
      if (!gruposCoberturaPorDestino.has(claveDest)) {
        gruposCoberturaPorDestino.set(claveDest, new Map());
      }
      const mapaDest = gruposCoberturaPorDestino.get(claveDest);
      let claveGrupo;
      let tipoGrupo = 'MOV';
      if (meta.idConfeccionPendiente) {
        claveGrupo = `PEND:${meta.idConfeccionPendiente}`;
        tipoGrupo = 'PEND';
      } else if (meta.idReceta) {
        claveGrupo = `REC:${meta.idReceta}|${meta.docRef || idMov}`;
        tipoGrupo = 'REC';
      } else if (meta.idConfirmacion) {
        claveGrupo = `DESC:${meta.idConfirmacion}`;
        tipoGrupo = 'DESC';
      } else {
        claveGrupo = `MOV:${idMov}`;
      }
      if (!mapaDest.has(claveGrupo)) {
        mapaDest.set(claveGrupo, {
          tipo: tipoGrupo,
          docRef: meta.docRef,
          confeccionCajas: 0,
          confeccionPorLinea: new Map(),
          sumaOrigen: 0
        });
      }
      const g = mapaDest.get(claveGrupo);
      g.sumaOrigen += cajas;
      if (tipoGrupo === 'REC' && meta.linea) {
        const prevLin = g.confeccionPorLinea.get(meta.linea) || 0;
        if (meta.confeccionCajas > prevLin) {
          g.confeccionPorLinea.set(meta.linea, Number(meta.confeccionCajas));
        }
      } else if (meta.confeccionCajas > g.confeccionCajas) {
        g.confeccionCajas = Number(meta.confeccionCajas);
      }
    }
  }

  const cubiertasPorDestino = new Map();
  for (const [claveDest, mapaDest] of gruposCoberturaPorDestino.entries()) {
    let totalCubierto = 0;
    for (const g of mapaDest.values()) {
      let cubiertoGrupo = 0;
      if (g.tipo === 'REC' && g.confeccionPorLinea && g.confeccionPorLinea.size > 0) {
        for (const valLin of g.confeccionPorLinea.values()) {
          cubiertoGrupo += valLin;
        }
        if (g.confeccionCajas > 0) {
          cubiertoGrupo += g.confeccionCajas;
        }
        if (cubiertoGrupo === 0) cubiertoGrupo = g.sumaOrigen;
      } else {
        cubiertoGrupo = g.confeccionCajas > 0 ? g.confeccionCajas : g.sumaOrigen;
      }
      if (g.tipo === 'REC' && g.docRef) {
        const pendDoc = pendientesSinCubrirPorDestDoc.get(`${claveDest}|${g.docRef}`) || 0;
        cubiertoGrupo = Math.max(0, cubiertoGrupo - pendDoc);
      }
      totalCubierto += cubiertoGrupo;
    }
    cubiertasPorDestino.set(claveDest, totalCubierto);
  }

  // 2. Última línea de cuadre por (articulo, envase) para la fecha
  const ultimaLineaPorClave = new Map();
  for (const fila of cuadreLineasTodas) {
    if (!fila) continue;
    const fLinea = _fechaDescuadre_(fila.fecha) || _fechaDescuadre_(fila.fecha_hora);
    if (fecha && fLinea !== fecha) continue;
    const art = _normDescuadre_(fila.articulo);
    const env = _normDescuadre_(fila.envase);
    if (!art || !env) continue;
    const clave = `${art}|${env}`;
    ultimaLineaPorClave.set(clave, {
      id_linea_cuadre: String(fila.id_linea_cuadre || '').trim(),
      id_cuadre: String(fila.id_cuadre || '').trim(),
      fecha: fLinea,
      familia: String(fila.familia || '').trim(),
      articulo: art,
      envase: env,
      clave,
      deberia: Number(fila.deberia || 0),
      hay: Number(fila.hay || 0),
      diferencia: Number(fila.diferencia !== undefined && fila.diferencia !== '' ? fila.diferencia : (Number(fila.hay || 0) - Number(fila.deberia || 0))),
      id_ajuste_cuadre: String(fila.id_ajuste_cuadre || '').trim(),
      estado_revision: String(fila.estado_revision || 'PENDIENTE').trim().toUpperCase(),
      id_confirmacion: String(fila.id_confirmacion || '').trim(),
      tipo_resolucion: String(fila.tipo_resolucion || '').trim(),
      ids_movimientos: String(fila.ids_movimientos || '').trim(),
      id_reproceso: String(fila.id_reproceso || '').trim()
    });
  }

  const pendientes = [];
  const confirmadas = [];
  for (const linea of ultimaLineaPorClave.values()) {
    const cfg = obtenerConfigBajoPedido(linea.articulo, linea.envase) || { bajoPedido: false };
    linea.es_bajo_pedido = Boolean(cfg.bajoPedido);

    if (linea.estado_revision === 'CONFIRMADA' || linea.estado_revision === 'REVISADA') {
      confirmadas.push(linea);
      continue;
    }
    if (linea.estado_revision === 'SIN_DIFERENCIA') {
      if (linea.es_bajo_pedido && linea.hay > 0) {
        pendientes.push(Object.assign({}, linea, { diferencia_restante: 0 }));
      }
      continue;
    }

    // Calcular diferencia restante (útil si un origen compartido tiene confirmación PARCIAL)
    let difRestante = linea.diferencia;
    if (linea.estado_revision === 'PARCIAL' && linea.diferencia !== 0) {
      const resueltas = _cajasConfirmadasEnLinea_(linea, movById, anulados);
      const restanteAbs = Math.max(0, Math.abs(linea.diferencia) - resueltas);
      if (restanteAbs === 0) {
        confirmadas.push(linea);
        continue;
      }
      difRestante = linea.diferencia < 0 ? -restanteAbs : restanteAbs;
    }
    if (difRestante !== 0 || (linea.es_bajo_pedido && linea.hay > 0)) {
      pendientes.push(Object.assign({}, linea, { diferencia_restante: difRestante }));
    }
  }

  const propuestasConfeccion = [];
  const avisos = [];
  const propuestasSinExplicacion = [];
  const reclamadas = new Set();

  // 3. Emparejar CONFECCION del día con diferencias negativas de sus orígenes
  const confeccionLista = Array.from(confeccionMap.values());
  const candidatosPorConf = new Map();
  const confsPorOrigenLinea = new Map();

  for (const conf of confeccionLista) {
    // T-055 C6: solo proponer confección para las cajas de destino sin origen cubierto
    const cubiertoEsteDest = cubiertasPorDestino.get(conf.clave) || 0;
    const cajasSinOrigen = Math.max(0, conf.cajas - cubiertoEsteDest);
    conf.cajas_sin_origen = cajasSinOrigen;
    if (cajasSinOrigen <= 0) {
      candidatosPorConf.set(conf.clave, { candidatos: [], yaConfirmadoEsteDest: Math.max(cubiertoEsteDest, 1), cubiertoCompleto: true });
      continue;
    }

    // Si este destino ya tiene A_CONFECCION confirmado hoy y no queda nada pendiente para él, saltarlo si ya está cubierto
    const yaConfirmadoEsteDest = aConfeccionConfirmadosPorDestino.get(conf.clave) || 0;
    const candidatos = [];
    for (const linea of pendientes) {
      if (linea.diferencia_restante >= 0) continue;
      const coincide = conf.origenesConfig.some(orig => _coincideOrigenDescuadre_(linea, orig));
      if (!coincide) continue;
      // Evitar re-proponer si esta confirmación ya se hizo para este destino concreto
      const yaAplicadaADest = aConfeccionActivosHoy.some(m =>
        m.articulo === linea.articulo
        && m.envase === linea.envase
        && m.destinoArticulo === conf.articulo
        && (!m.destinoEnvase || m.destinoEnvase === conf.envase)
        && !m.idReceta
        && !m.idConfeccionPendiente
      );
      if (yaAplicadaADest) continue;
      candidatos.push(linea);
      if (!confsPorOrigenLinea.has(linea.id_linea_cuadre)) {
        confsPorOrigenLinea.set(linea.id_linea_cuadre, []);
      }
      confsPorOrigenLinea.get(linea.id_linea_cuadre).push(conf);
    }
    candidatosPorConf.set(conf.clave, { candidatos, yaConfirmadoEsteDest, cubiertoCompleto: false });
  }

  // Calcular reparto cuando varios artículos bajo pedido comparten una línea de origen
  const asignacionPorLineaYConf = new Map(); // `${id_linea_cuadre}|${conf.clave}` -> cajas
  for (const [idLinea, confs] of confsPorOrigenLinea.entries()) {
    const linea = pendientes.find(l => l.id_linea_cuadre === idLinea);
    if (!linea) continue;
    const totalFalta = Math.abs(linea.diferencia_restante);
    const pesos = confs.map(c => (c.cajas_sin_origen !== undefined ? c.cajas_sin_origen : c.cajas));
    const reparto = _repartirEnterosProporcional_(totalFalta, pesos);
    for (let i = 0; i < confs.length; i++) {
      asignacionPorLineaYConf.set(`${idLinea}|${confs[i].clave}`, reparto[i]);
    }
  }

  for (const conf of confeccionLista) {
    const info = candidatosPorConf.get(conf.clave) || { candidatos: [], yaConfirmadoEsteDest: 0, cubiertoCompleto: false };
    if (info.cubiertoCompleto) continue;
    const cajasDestinoPropuesta = conf.cajas_sin_origen !== undefined ? conf.cajas_sin_origen : conf.cajas;
    const candidatos = info.candidatos;

    if (candidatos.length === 0) {
      if (info.yaConfirmadoEsteDest === 0) {
        const destNombre = _nombreLegibleDescuadre_(conf.articulo);
        avisos.push({
          id: `AVISO-CONF-${conf.clave}`,
          tipo: 'AVISO_SIN_ORIGEN',
          categoria: 'AVISO',
          informativo: true,
          fecha,
          destino: { articulo: conf.articulo, envase: conf.envase, cajas: cajasDestinoPropuesta },
          explicacion: `Se vendieron ${cajasDestinoPropuesta} ${destNombre} y no falta granel: ¿se contó bien?`
        });
      }
      continue;
    }

    const origenesPropuesta = [];
    let compartido = false;
    for (const linea of candidatos) {
      const confsComparten = confsPorOrigenLinea.get(linea.id_linea_cuadre) || [];
      if (confsComparten.length > 1) compartido = true;
      const cajasAsignadas = asignacionPorLineaYConf.get(`${linea.id_linea_cuadre}|${conf.clave}`) || 0;
      if (cajasAsignadas <= 0) continue;
      reclamadas.add(linea.id_linea_cuadre);
      origenesPropuesta.push({
        id_linea_cuadre: linea.id_linea_cuadre,
        articulo: linea.articulo,
        envase: linea.envase,
        deberia: linea.deberia,
        hay: linea.hay,
        diferencia_total: linea.diferencia_restante,
        cajas: cajasAsignadas,
        compartido: confsComparten.length > 1,
        compartido_con: confsComparten.map(c => ({
          articulo: c.articulo,
          envase: c.envase,
          cajas_confeccion: c.cajas_sin_origen !== undefined ? c.cajas_sin_origen : c.cajas,
          cajas_asignadas: asignacionPorLineaYConf.get(`${linea.id_linea_cuadre}|${c.clave}`) || 0
        })),
        id_ajuste_cuadre: linea.id_ajuste_cuadre,
        id_capa: '',
        partidas: capasPorClave.get(linea.clave) || []
      });
    }

    if (origenesPropuesta.length === 0) continue;

    const totalOrigen = origenesPropuesta.reduce((acc, o) => acc + o.cajas, 0);
    const destNombre = _nombreLegibleDescuadre_(conf.articulo);
    const primero = origenesPropuesta[0];
    let textoOrigenes = `${_nombreLegibleDescuadre_(primero.articulo)} −${primero.cajas}`;
    if (origenesPropuesta.length > 1) {
      const resto = origenesPropuesta.slice(1)
        .map(o => `${_nombreLegibleDescuadre_(o.articulo)} −${o.cajas}`)
        .join(', ');
      textoOrigenes += ` (y ${resto})`;
    }
    const explicacion = `${textoOrigenes} → fueron a confección de ${cajasDestinoPropuesta} ${destNombre}`;

    propuestasConfeccion.push({
      id: `PROP-CONF-${conf.clave}`,
      tipo: 'CONFECCION',
      categoria: 'CONFECCION',
      fecha,
      destino: {
        articulo: conf.articulo,
        envase: conf.envase,
        cajas: cajasDestinoPropuesta
      },
      origenes: origenesPropuesta,
      cajas_total_origen: totalOrigen,
      reparto_compartido: compartido,
      cifra: `−${totalOrigen} → ${cajasDestinoPropuesta}`,
      explicacion,
      accion_principal: 'A_CONFECCION',
      etiqueta_boton: 'Confirmar confección'
    });
  }

  // 4. Bajo pedido con stock > 0 al cuadrar → propuesta de destrío
  for (const linea of pendientes) {
    if (reclamadas.has(linea.id_linea_cuadre)) continue;
    if (!linea.es_bajo_pedido) continue;
    if (linea.diferencia_restante === 0 && linea.hay > 0) {
      reclamadas.add(linea.id_linea_cuadre);
      const artLeg = _nombreLegibleDescuadre_(linea.articulo);
      propuestasSinExplicacion.push({
        id: `PROP-BP-${linea.id_linea_cuadre}`,
        tipo: 'BAJO_PEDIDO_SOBRANTE',
        categoria: 'SIN_EXPLICACION',
        fecha,
        id_linea_cuadre: linea.id_linea_cuadre,
        articulo: linea.articulo,
        envase: linea.envase,
        deberia: linea.deberia,
        hay: linea.hay,
        diferencia: -linea.hay,
        cajas: linea.hay,
        id_ajuste_cuadre: linea.id_ajuste_cuadre,
        cifra: `−${linea.hay}`,
        explicacion: `${artLeg} tiene ${linea.hay} cj al cuadrar (bajo pedido) → ¿Destrío?`,
        accion_principal: 'DESTRIO',
        acciones: ['DESTRIO', 'SE_QUEDAN'],
        etiqueta_boton: 'Apuntar destrío'
      });
    }
  }

  // 5. Caja mal puesta: diferencias de signo contrario en el mismo artículo y distinto envase
  const restantes = pendientes.filter(l => !reclamadas.has(l.id_linea_cuadre) && l.diferencia_restante !== 0);
  const porArticulo = new Map();
  for (const linea of restantes) {
    if (!porArticulo.has(linea.articulo)) porArticulo.set(linea.articulo, { pos: [], neg: [] });
    if (linea.diferencia_restante > 0) porArticulo.get(linea.articulo).pos.push(linea);
    else porArticulo.get(linea.articulo).neg.push(linea);
  }

  for (const [articulo, grupo] of porArticulo.entries()) {
    if (grupo.pos.length === 0 || grupo.neg.length === 0) continue;
    // Ordenar de mayor a menor magnitud para emparejar determinísticamente
    grupo.pos.sort((a, b) => b.diferencia_restante - a.diferencia_restante || a.envase.localeCompare(b.envase));
    grupo.neg.sort((a, b) => Math.abs(b.diferencia_restante) - Math.abs(a.diferencia_restante) || a.envase.localeCompare(b.envase));

    const posUsadas = new Set();
    const negUsadas = new Set();
    for (const pos of grupo.pos) {
      if (posUsadas.has(pos.id_linea_cuadre)) continue;
      const neg = grupo.neg.find(n => !negUsadas.has(n.id_linea_cuadre) && n.envase !== pos.envase);
      if (!neg) continue;
      posUsadas.add(pos.id_linea_cuadre);
      negUsadas.add(neg.id_linea_cuadre);
      reclamadas.add(pos.id_linea_cuadre);
      reclamadas.add(neg.id_linea_cuadre);

      const cajasPos = Math.abs(pos.diferencia_restante);
      const cajasNeg = Math.abs(neg.diferencia_restante);
      const cajasReproceso = Math.min(cajasPos, cajasNeg);
      const sobranteNegativo = Math.max(0, cajasNeg - cajasReproceso);
      const sobrantePositivo = Math.max(0, cajasPos - cajasReproceso);

      const artLeg = _nombreLegibleDescuadre_(articulo);
      const envPosLeg = _nombreLegibleDescuadre_(pos.envase);
      const envNegLeg = _nombreLegibleDescuadre_(neg.envase);
      const detalleExtra = sobranteNegativo > 0
        ? ` (reproceso ${cajasReproceso} + destrío ${sobranteNegativo})`
        : (sobrantePositivo > 0 ? ` (reproceso ${cajasReproceso} + recuento +${sobrantePositivo})` : ` (reproceso ${cajasReproceso})`);

      propuestasSinExplicacion.push({
        id: `PROP-CAJA-${pos.id_linea_cuadre}-${neg.id_linea_cuadre}`,
        tipo: 'CAJA_MAL_PUESTA',
        categoria: 'SIN_EXPLICACION',
        fecha,
        articulo,
        origen: {
          id_linea_cuadre: neg.id_linea_cuadre,
          articulo: neg.articulo,
          envase: neg.envase,
          deberia: neg.deberia,
          hay: neg.hay,
          diferencia: neg.diferencia_restante,
          id_ajuste_cuadre: neg.id_ajuste_cuadre
        },
        destino: {
          id_linea_cuadre: pos.id_linea_cuadre,
          articulo: pos.articulo,
          envase: pos.envase,
          deberia: pos.deberia,
          hay: pos.hay,
          diferencia: pos.diferencia_restante,
          id_ajuste_cuadre: pos.id_ajuste_cuadre
        },
        cajas_reproceso: cajasReproceso,
        sobrante_negativo: sobranteNegativo,
        sobrante_positivo: sobrantePositivo,
        cifra: `+${cajasPos} / −${cajasNeg}`,
        explicacion: `${artLeg} ${envPosLeg} +${cajasPos} / ${artLeg} ${envNegLeg} −${cajasNeg} → ¿caja mal puesta?${detalleExtra}`,
        accion_principal: 'CAJA_MAL_PUESTA',
        acciones: ['CAJA_MAL_PUESTA', 'RECUENTO'],
        etiqueta_boton: 'Cambiar caja'
      });
    }
  }

  // 6. Diferencias restantes sin explicación (destrío o error de conteo)
  for (const linea of pendientes) {
    if (reclamadas.has(linea.id_linea_cuadre)) continue;
    if (linea.diferencia_restante === 0) continue;
    const artLeg = _nombreLegibleDescuadre_(linea.articulo);
    const envLeg = _nombreLegibleDescuadre_(linea.envase);
    const absDif = Math.abs(linea.diferencia_restante);
    const esNegativo = linea.diferencia_restante < 0;

    propuestasSinExplicacion.push({
      id: `PROP-DIF-${linea.id_linea_cuadre}`,
      tipo: 'SIN_EXPLICACION',
      categoria: 'SIN_EXPLICACION',
      fecha,
      id_linea_cuadre: linea.id_linea_cuadre,
      articulo: linea.articulo,
      envase: linea.envase,
      deberia: linea.deberia,
      hay: linea.hay,
      diferencia: linea.diferencia_restante,
      cajas: absDif,
      signo: esNegativo ? -1 : 1,
      id_ajuste_cuadre: linea.id_ajuste_cuadre,
      cifra: esNegativo ? `−${absDif}` : `+${absDif}`,
      explicacion: esNegativo
        ? `${artLeg} ${envLeg} −${absDif} → ¿Destrío o error de conteo?`
        : `${artLeg} ${envLeg} +${absDif} → ¿Error de conteo?`,
      accion_principal: esNegativo ? 'DESTRIO' : 'RECUENTO',
      acciones: esNegativo ? ['DESTRIO', 'RECUENTO'] : ['RECUENTO'],
      etiqueta_boton: esNegativo ? 'Apuntar destrío' : 'Error de conteo'
    });
  }

  const propuestasAccionables = propuestasConfeccion.concat(propuestasSinExplicacion);
  const resumenConfeccion = construirResumenConfeccionParte_(fecha, confeccionLista, aConfeccionActivosHoy);

  return {
    fecha,
    propuestas: propuestasAccionables,
    confeccion: propuestasConfeccion,
    avisos,
    sin_explicacion: propuestasSinExplicacion,
    confirmadas: confirmadas.length,
    quedan: propuestasAccionables.length,
    total_pendientes: propuestasAccionables.length,
    total_lineas_cuadre: ultimaLineaPorClave.size,
    resumen_confeccion: resumenConfeccion
  };
}

/**
 * Construye el resumen legible de confección del día para el parte de la noche (T-046 regla 7):
 * «Confección: 80 cj de granel (Rosa granel 60, Rosa sabor 20) → 100 cj Rosa 500»
 * @private
 */
function construirResumenConfeccionParte_(fecha, confeccionLista, aConfeccionActivos) {
  const listaA = Array.isArray(aConfeccionActivos) ? aConfeccionActivos : [];
  if (listaA.length === 0) {
    return { lineas: [], texto: '' };
  }

  const confPorDest = new Map();
  for (const c of (Array.isArray(confeccionLista) ? confeccionLista : [])) {
    confPorDest.set(c.clave, c);
    if (!confPorDest.has(c.articulo)) confPorDest.set(c.articulo, c);
  }

  const porDestino = new Map();
  for (const mov of listaA) {
    const destArt = mov.destinoArticulo || '';
    const destEnv = mov.destinoEnvase || '';
    const clave = destArt ? `${destArt}|${destEnv}` : '__GENERAL__';
    if (!porDestino.has(clave)) {
      const confInfo = confPorDest.get(clave) || confPorDest.get(destArt) || null;
      porDestino.set(clave, {
        destinoArticulo: destArt,
        destinoEnvase: destEnv,
        cajasDestino: confInfo ? Number(confInfo.cajas || 0) : Number(mov.confeccionCajas || 0),
        totalOrigen: 0,
        origenes: new Map()
      });
    }
    const grupo = porDestino.get(clave);
    grupo.totalOrigen += Number(mov.cajas || 0);
    const origKey = mov.articulo;
    grupo.origenes.set(origKey, (grupo.origenes.get(origKey) || 0) + Number(mov.cajas || 0));
  }

  const lineas = [];
  for (const grupo of porDestino.values()) {
    const detalleOrigenes = Array.from(grupo.origenes.entries())
      .map(([art, cj]) => `${_nombreLegibleDescuadre_(art)} ${cj}`)
      .join(', ');
    const parteDestino = grupo.destinoArticulo
      ? ` → ${grupo.cajasDestino > 0 ? `${grupo.cajasDestino} cj ` : ''}${_nombreLegibleDescuadre_(grupo.destinoArticulo)}`
      : '';
    lineas.push(`Confección: ${grupo.totalOrigen} cj de granel (${detalleOrigenes})${parteDestino}`);
  }

  return {
    lineas,
    texto: lineas.join('\n')
  };
}

class DescuadreService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.movementService]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.correccionService]
   * @param {Object} [options.configCatalogo]
   * @param {Function|Date|string} [options.reloj]
   * @param {Function|Date|string} [options.clock]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en DescuadreService');
    }
    this.repo = options.repository || new RepoClass();

    const MovementClass = (typeof MovementService !== 'undefined')
      ? MovementService
      : (typeof require !== 'undefined' ? require('./MovementService').MovementService : null);
    this.movementService = options.movementService || (MovementClass
      ? new MovementClass({ repository: this.repo, lockService: options.lockService })
      : null);
    if (!this.movementService) {
      throw new Error('MovementService no está disponible en DescuadreService');
    }

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('./CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({
        repository: this.repo,
        config: options.configCatalogo || options.config || null
      })
      : null);

    const CorreccionClass = (typeof CorreccionService !== 'undefined')
      ? CorreccionService
      : (typeof require !== 'undefined' ? require('./CorreccionService').CorreccionService : null);
    this.correccionService = options.correccionService || (CorreccionClass
      ? new CorreccionClass({
        repository: this.repo,
        movementService: this.movementService,
        catalogoService: this.catalogoService,
        lockService: options.lockService
      })
      : null);

    const RecetasClass = (typeof RecetasService !== 'undefined')
      ? RecetasService
      : (typeof require !== 'undefined' ? require('./Recetas').RecetasService : null);
    this.recetasService = options.recetasService !== undefined
      ? options.recetasService
      : (RecetasClass
        ? new RecetasClass({
          repository: this.repo,
          catalogoService: this.catalogoService,
          movementService: this.movementService,
          lockService: options.lockService,
          reloj: options.reloj !== undefined ? options.reloj : options.clock
        })
        : null);

    this.reloj = options.reloj !== undefined ? options.reloj : options.clock;
  }

  _nuevoId_(prefijo) {
    const fn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof global !== 'undefined' ? global.nuevoId : null);
    if (typeof fn !== 'function') throw new Error('nuevoId no está disponible en DescuadreService');
    return fn(prefijo);
  }

  _ahora_() {
    const valor = typeof this.reloj === 'function'
      ? this.reloj()
      : (this.reloj !== undefined && this.reloj !== null ? this.reloj : new Date());
    const fecha = valor instanceof Date ? valor : new Date(valor);
    return isNaN(fecha.getTime()) ? new Date() : fecha;
  }

  _hoy_() {
    return _fechaDescuadre_(this._ahora_());
  }

  _fechaPedida_(fecha) {
    return _fechaDescuadre_(fecha) || this._hoy_();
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
   * Analiza las diferencias del cuadre de la noche y las confecciones del día (T-046 regla 4).
   * Solo lectura.
   *
   * @param {string|Date} [fecha]
   * @returns {Object}
   */
  analizar(fecha) {
    const fechaCanonica = this._fechaPedida_(fecha);
    const movimientos = this._leerTabla_('getMovimientos');
    const capas = this._leerTabla_('getCapasFifo');
    const cuadreLineas = this._leerTabla_('getCuadreLineas');
    const confeccionesPendientes = this._leerTabla_('getConfeccionesPendientes');

    return analizarDescuadresPuro_({
      fecha: fechaCanonica,
      movimientos,
      capas,
      cuadreLineas,
      confeccionesPendientes,
      obtenerConfigBajoPedido: (art, env) => (
        this.catalogoService && typeof this.catalogoService.obtenerConfigBajoPedido === 'function'
          ? this.catalogoService.obtenerConfigBajoPedido(art, env)
          : { bajoPedido: false, origenes: [] }
      ),
      obtenerReceta: (art, env, f) => (
        this.recetasService && typeof this.recetasService.obtenerReceta === 'function'
          ? this.recetasService.obtenerReceta(art, env, f)
          : null
      )
    });
  }

  /**
   * Resumen de confección confirmada del día para el parte de la noche (T-046 regla 7).
   * Solo lectura.
   *
   * @param {string|Date} [fecha]
   * @returns {{ lineas: Array<string>, texto: string }}
   */
  resumenConfeccionDia(fecha) {
    const analisis = this.analizar(fecha);
    return analisis.resumen_confeccion || { lineas: [], texto: '' };
  }

  /**
   * Anula un ajuste provisional del cuadre (T-040) si todavía está vigente,
   * garantizando que nunca haya doble ajuste (T-046 punto 5).
   * @private
   */
  _anularAjusteProvisionalSiVigente_(idAjusteCuadre, usuario) {
    const id = String(idAjusteCuadre || '').trim();
    if (!id) return null;
    const movimientos = this._leerTabla_('getMovimientos');
    const anulados = _anuladosDescuadre_(movimientos);
    if (anulados.has(id)) return null;
    const mov = movimientos.find(m => String(m.id_movimiento || '').trim() === id);
    if (!mov) return null;
    if (!this.correccionService || typeof this.correccionService.anularAjuste !== 'function') {
      throw new Error('CorreccionService no está disponible para sustituir el ajuste del cuadre.');
    }
    const res = this.correccionService.anularAjuste(id, 'Sustituido por revisión de descuadres', usuario);
    if (!res || res.success !== true) {
      throw new Error(`No se pudo sustituir el ajuste del cuadre (${id}): ${(res && res.message) || 'error desconocido'}`);
    }
    return res.anulacion || null;
  }

  /**
   * Confirma una propuesta de descuadre y registra los movimientos correspondientes (T-046 regla 5).
   *
   * @param {Object} propuesta
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  confirmarPropuesta(propuesta, usuario = 'SISTEMA') {
    const p = propuesta && typeof propuesta === 'object' ? propuesta : null;
    if (!p) throw new Error('Descuadre: se requiere una propuesta válida.');

    const usuarioLimpio = String(usuario === null || usuario === undefined ? '' : usuario).trim() || 'SISTEMA';
    const fecha = this._fechaPedida_(p.fecha);
    const accion = String(p.accion || p.accion_principal || p.tipo || '').trim().toUpperCase();
    const idConfirmacion = this._nuevoId_('DESC');

    const todasLineas = this._leerTabla_('getCuadreLineas');
    const buscarLinea = (idLinea) => todasLineas.find(l => String(l.id_linea_cuadre || '').trim() === String(idLinea || '').trim()) || null;

    // -----------------------------------------------------------------------
    // 1. CONFECCIÓN → AJUSTE − con motivo A_CONFECCION en cada origen
    // -----------------------------------------------------------------------
    if (accion === 'A_CONFECCION' || accion === 'CONFECCION') {
      const origenes = Array.isArray(p.origenes) ? p.origenes : [];
      if (origenes.length === 0) {
        throw new Error('Descuadre de confección: falta al menos un origen.');
      }
      const destino = p.destino || {};
      const destArt = _normDescuadre_(destino.articulo || p.destino_articulo || '');
      const destEnv = _normDescuadre_(destino.envase || p.destino_envase || '');
      const destCajas = Math.abs(Number(destino.cajas || p.destino_cajas || 0));

      // Comprobar idempotencia: si todas las líneas referenciadas ya están CONFIRMADA
      const lineasObj = origenes.map(o => buscarLinea(o.id_linea_cuadre)).filter(Boolean);
      if (lineasObj.length > 0 && lineasObj.every(l => String(l.estado_revision || '').toUpperCase() === 'CONFIRMADA')) {
        return {
          success: true,
          idempotente: true,
          status: 'CONFIRMADO',
          tipo: 'CONFECCION',
          id_confirmacion: _splitListaDescuadre_(lineasObj[0].id_confirmacion)[0] || '',
          ids_movimientos: lineasObj.reduce((acc, l) => acc.concat(_splitListaDescuadre_(l.ids_movimientos)), []),
          id_reproceso: ''
        };
      }

      const idsMovimientos = [];
      const movsPorLinea = new Map();

      for (const orig of origenes) {
        const cajas = Math.abs(Number(orig.cajas || 0));
        if (!Number.isInteger(cajas) || cajas <= 0) {
          throw new Error(`Descuadre de confección: las cajas de ${orig.articulo || 'origen'} deben ser un entero > 0.`);
        }
        const linea = buscarLinea(orig.id_linea_cuadre);
        const art = _normDescuadre_(orig.articulo || (linea && linea.articulo));
        const env = _normDescuadre_(orig.envase || (linea && linea.envase));
        const idCapaObj = String(orig.id_capa || orig.id_capa_objetivo || '').trim();

        // Sustituir ajuste provisional del cuadre si existía (evita doble ajuste)
        if (linea && linea.id_ajuste_cuadre) {
          this._anularAjusteProvisionalSiVigente_(linea.id_ajuste_cuadre, usuarioLimpio);
          linea.id_ajuste_cuadre = '';
        }

        const obs = `DESCUADRE:${idConfirmacion};DESTINO:${destArt}|${destEnv};CONFECCION:${destCajas}`;
        const res = this.movementService.registrarAjuste({
          codigo_articulo: art,
          codigo_envase: env,
          cajas,
          signo: -1,
          motivo: 'A_CONFECCION',
          fecha,
          id_capa_objetivo: idCapaObj || undefined,
          observaciones: obs
        }, usuarioLimpio);

        if (!res || res.success !== true || !res.movimientoId) {
          throw new Error(`No se pudo registrar A_CONFECCION en ${art}: ${(res && res.message) || 'error'}`);
        }
        const movId = String(res.movimientoId);
        idsMovimientos.push(movId);
        if (linea) {
          if (!movsPorLinea.has(linea.id_linea_cuadre)) movsPorLinea.set(linea.id_linea_cuadre, []);
          movsPorLinea.get(linea.id_linea_cuadre).push({ movId, cajas });
        }
      }

      if (movsPorLinea.size > 0 && typeof this.repo.saveCuadreLineas === 'function') {
        const movimientosActuales = this._leerTabla_('getMovimientos');
        const anulados = _anuladosDescuadre_(movimientosActuales);
        const movById = new Map(movimientosActuales.map(m => [String(m.id_movimiento || '').trim(), m]));

        for (const [idLinea, nuevos] of movsPorLinea.entries()) {
          const linea = buscarLinea(idLinea);
          if (!linea) continue;
          const movsPrevios = _splitListaDescuadre_(linea.ids_movimientos);
          const confsPrevias = _splitListaDescuadre_(linea.id_confirmacion);
          for (const item of nuevos) {
            if (!movsPrevios.includes(item.movId)) movsPrevios.push(item.movId);
          }
          if (!confsPrevias.includes(idConfirmacion)) confsPrevias.push(idConfirmacion);
          linea.ids_movimientos = movsPrevios.join(',');
          linea.id_confirmacion = confsPrevias.join(',');
          linea.tipo_resolucion = 'CONFECCION';

          const totalResuelto = _cajasConfirmadasEnLinea_(linea, movById, anulados);
          const difAbs = Math.abs(Number(linea.diferencia || 0));
          linea.estado_revision = (difAbs === 0 || totalResuelto >= difAbs) ? 'CONFIRMADA' : 'PARCIAL';
        }
        this.repo.saveCuadreLineas(todasLineas);
      }

      // T-055 C6: marcar como RESUELTA las confecciones pendientes de ese destino y día,
      // de la más antigua a la más nueva, hasta cubrir las cajas.
      let confeccionesResueltas = [];
      if (destArt && typeof this.repo.getConfeccionesPendientes === 'function' && typeof this.repo.saveConfeccionesPendientes === 'function') {
        const pendientesConf = this._leerTabla_('getConfeccionesPendientes');
        const totalOrigenCajas = origenes.reduce((acc, o) => acc + Math.abs(Number(o && o.cajas || 0)), 0);
        let porCubrir = destCajas > 0 ? destCajas : totalOrigenCajas;
        const candidatas = [];
        for (let i = 0; i < pendientesConf.length; i++) {
          const filaConf = pendientesConf[i];
          if (!filaConf) continue;
          if (String(filaConf.estado || 'PENDIENTE').trim().toUpperCase() !== 'PENDIENTE') continue;
          if (_fechaDescuadre_(filaConf.fecha) !== fecha) continue;
          if (_normDescuadre_(filaConf.destino_articulo) !== destArt) continue;
          if (destEnv && _normDescuadre_(filaConf.destino_envase) !== destEnv) continue;
          candidatas.push({ filaConf, idx: i });
        }
        candidatas.sort((a, b) => {
          const fa = _fechaDescuadre_(a.filaConf.fecha);
          const fb = _fechaDescuadre_(b.filaConf.fecha);
          if (fa !== fb) return fa < fb ? -1 : 1;
          return a.idx - b.idx;
        });
        const ahoraIso = this._ahora_().toISOString();
        for (const item of candidatas) {
          if (porCubrir <= 0) break;
          item.filaConf.estado = 'RESUELTA';
          item.filaConf.resuelta_por = usuarioLimpio;
          item.filaConf.resuelta_en = ahoraIso;
          item.filaConf.ids_movimientos = idsMovimientos.join(',');
          item.filaConf.nota = `Resuelta desde descuadres (${idConfirmacion})`;
          confeccionesResueltas.push(String(item.filaConf.id || ''));
          porCubrir -= Math.abs(Number(item.filaConf.cajas || 0));
        }
        if (confeccionesResueltas.length > 0) {
          this.repo.saveConfeccionesPendientes(pendientesConf);
        }
      }

      return {
        success: true,
        status: 'CONFIRMADO',
        tipo: 'CONFECCION',
        id_confirmacion: idConfirmacion,
        ids_movimientos: idsMovimientos,
        confecciones_resueltas: confeccionesResueltas,
        id_reproceso: ''
      };
    }

    // -----------------------------------------------------------------------
    // 2. CAJA MAL PUESTA → reproceso sin destrío (T-009) + sobrante
    // -----------------------------------------------------------------------
    if (accion === 'CAJA_MAL_PUESTA') {
      const orig = p.origen || {};
      const dest = p.destino || {};
      const lineaOrig = buscarLinea(orig.id_linea_cuadre);
      const lineaDest = buscarLinea(dest.id_linea_cuadre);

      if (lineaOrig && lineaDest
        && String(lineaOrig.estado_revision || '').toUpperCase() === 'CONFIRMADA'
        && String(lineaDest.estado_revision || '').toUpperCase() === 'CONFIRMADA') {
        return {
          success: true,
          idempotente: true,
          status: 'CONFIRMADO',
          tipo: 'CAJA_MAL_PUESTA',
          id_confirmacion: _splitListaDescuadre_(lineaOrig.id_confirmacion)[0] || '',
          ids_movimientos: _splitListaDescuadre_(lineaOrig.ids_movimientos),
          id_reproceso: String(lineaOrig.id_reproceso || '')
        };
      }

      const art = _normDescuadre_(p.articulo || orig.articulo || (lineaOrig && lineaOrig.articulo));
      const envOrig = _normDescuadre_(orig.envase || (lineaOrig && lineaOrig.envase));
      const envDest = _normDescuadre_(dest.envase || (lineaDest && lineaDest.envase));
      const cajasNeg = Math.abs(Number(orig.diferencia !== undefined ? orig.diferencia : (lineaOrig ? lineaOrig.diferencia : 0)));
      const cajasPos = Math.abs(Number(dest.diferencia !== undefined ? dest.diferencia : (lineaDest ? lineaDest.diferencia : 0)));
      const cajasReproceso = Number(p.cajas_reproceso || Math.min(cajasPos, cajasNeg));
      const sobranteNeg = Math.max(0, cajasNeg - cajasReproceso);
      const sobrantePos = Math.max(0, cajasPos - cajasReproceso);

      if (!art || !envOrig || !envDest || cajasReproceso <= 0) {
        throw new Error('Descuadre de caja mal puesta: datos incompletos.');
      }

      // Sustituir ajustes provisionales del cuadre si existían
      if (lineaOrig && lineaOrig.id_ajuste_cuadre) {
        this._anularAjusteProvisionalSiVigente_(lineaOrig.id_ajuste_cuadre, usuarioLimpio);
        lineaOrig.id_ajuste_cuadre = '';
      }
      if (lineaDest && lineaDest.id_ajuste_cuadre) {
        this._anularAjusteProvisionalSiVigente_(lineaDest.id_ajuste_cuadre, usuarioLimpio);
        lineaDest.id_ajuste_cuadre = '';
      }

      const resRep = this.movementService.registrarReproceso({
        origenes: { articulo: art, envase: envOrig, cajas: cajasReproceso },
        destinos: [{ articulo: art, envase: envDest, cajas: cajasReproceso }],
        destrio_cajas: 0,
        fecha,
        observaciones: `DESCUADRE:${idConfirmacion};CAJA_MAL_PUESTA`
      }, usuarioLimpio);

      if (!resRep || resRep.success !== true) {
        throw new Error(`No se pudo registrar el reproceso de caja mal puesta: ${(resRep && (resRep.message || resRep.error)) || 'error'}`);
      }

      const idReproceso = String(resRep.id_reproceso || resRep.idReproceso || '');
      const idsMovimientos = [];

      if (sobranteNeg > 0) {
        const resDestrio = this.movementService.registrarAjuste({
          codigo_articulo: art,
          codigo_envase: envOrig,
          cajas: sobranteNeg,
          signo: -1,
          motivo: 'DESTRIO',
          fecha,
          observaciones: `DESCUADRE:${idConfirmacion};CAJA_MAL_PUESTA_DESTRIO`
        }, usuarioLimpio);
        if (!resDestrio || resDestrio.success !== true) {
          throw new Error(`No se pudo registrar el destrío sobrante de caja mal puesta: ${(resDestrio && resDestrio.message) || 'error'}`);
        }
        idsMovimientos.push(String(resDestrio.movimientoId));
      }

      if (sobrantePos > 0) {
        const resRec = this.movementService.registrarAjuste({
          codigo_articulo: art,
          codigo_envase: envDest,
          cajas: sobrantePos,
          signo: 1,
          motivo: 'RECUENTO',
          fecha,
          observaciones: `DESCUADRE:${idConfirmacion};CAJA_MAL_PUESTA_RECUENTO`
        }, usuarioLimpio);
        if (!resRec || resRec.success !== true) {
          throw new Error(`No se pudo registrar el recuento sobrante de caja mal puesta: ${(resRec && resRec.message) || 'error'}`);
        }
        idsMovimientos.push(String(resRec.movimientoId));
      }

      if ((lineaOrig || lineaDest) && typeof this.repo.saveCuadreLineas === 'function') {
        for (const l of [lineaOrig, lineaDest]) {
          if (!l) continue;
          l.estado_revision = 'CONFIRMADA';
          l.id_confirmacion = idConfirmacion;
          l.tipo_resolucion = 'CAJA_MAL_PUESTA';
          l.ids_movimientos = idsMovimientos.join(',');
          l.id_reproceso = idReproceso;
        }
        this.repo.saveCuadreLineas(todasLineas);
      }

      return {
        success: true,
        status: 'CONFIRMADO',
        tipo: 'CAJA_MAL_PUESTA',
        id_confirmacion: idConfirmacion,
        id_reproceso: idReproceso,
        cajas_reproceso: cajasReproceso,
        cajas_destrio: sobranteNeg,
        cajas_recuento: sobrantePos,
        ids_movimientos: idsMovimientos
      };
    }

    // -----------------------------------------------------------------------
    // 3. DESTRIO o RECUENTO (diferencia sin explicación o bajo pedido sobrante)
    // -----------------------------------------------------------------------
    if (accion === 'DESTRIO' || accion === 'RECUENTO') {
      // Si viene desde una propuesta de caja mal puesta elegida como RECUENTO, resolver ambas líneas
      if (p.tipo === 'CAJA_MAL_PUESTA' && p.origen && p.destino) {
        const resOrig = this.confirmarPropuesta({
          fecha,
          id_linea_cuadre: p.origen.id_linea_cuadre,
          articulo: p.origen.articulo,
          envase: p.origen.envase,
          diferencia: p.origen.diferencia,
          accion: 'RECUENTO'
        }, usuarioLimpio);
        const resDest = this.confirmarPropuesta({
          fecha,
          id_linea_cuadre: p.destino.id_linea_cuadre,
          articulo: p.destino.articulo,
          envase: p.destino.envase,
          diferencia: p.destino.diferencia,
          accion: 'RECUENTO'
        }, usuarioLimpio);
        return {
          success: true,
          status: 'CONFIRMADO',
          tipo: 'RECUENTO',
          id_confirmacion: resOrig.id_confirmacion,
          ids_confirmaciones: [resOrig.id_confirmacion, resDest.id_confirmacion],
          ids_movimientos: (resOrig.ids_movimientos || []).concat(resDest.ids_movimientos || []),
          id_reproceso: ''
        };
      }

      const linea = buscarLinea(p.id_linea_cuadre);
      if (linea && String(linea.estado_revision || '').toUpperCase() === 'CONFIRMADA') {
        return {
          success: true,
          idempotente: true,
          status: 'CONFIRMADO',
          tipo: String(linea.tipo_resolucion || accion),
          id_confirmacion: _splitListaDescuadre_(linea.id_confirmacion)[0] || '',
          ids_movimientos: _splitListaDescuadre_(linea.ids_movimientos),
          id_reproceso: ''
        };
      }

      const art = _normDescuadre_(p.articulo || (linea && linea.articulo));
      const env = _normDescuadre_(p.envase || (linea && linea.envase));
      const dif = p.diferencia !== undefined ? Number(p.diferencia) : (linea ? Number(linea.diferencia || 0) : 0);
      const signo = dif < 0 ? -1 : (dif > 0 ? 1 : (accion === 'DESTRIO' ? -1 : 1));
      const cajas = Math.abs(Number(p.cajas !== undefined ? p.cajas : dif));
      if (!art || !env || !Number.isInteger(cajas) || cajas <= 0) {
        throw new Error('Descuadre: artículo, envase y cajas > 0 son obligatorios.');
      }
      if (accion === 'DESTRIO' && signo > 0) {
        throw new Error('El destrío solo admite diferencias negativas.');
      }

      let movId = '';
      // Si el cuadre ya creó un RECUENTO provisional exacto y el usuario confirma RECUENTO, reutilizarlo sin duplicar
      if (accion === 'RECUENTO' && linea && linea.id_ajuste_cuadre) {
        const movs = this._leerTabla_('getMovimientos');
        const anulados = _anuladosDescuadre_(movs);
        const movPrevio = movs.find(m => String(m.id_movimiento || '').trim() === String(linea.id_ajuste_cuadre).trim());
        if (movPrevio && !anulados.has(String(movPrevio.id_movimiento))
          && Math.abs(Number(movPrevio.cajas || 0)) === cajas
          && Number(movPrevio.signo || 0) === signo) {
          movId = String(movPrevio.id_movimiento);
        }
      }

      if (!movId) {
        if (linea && linea.id_ajuste_cuadre) {
          this._anularAjusteProvisionalSiVigente_(linea.id_ajuste_cuadre, usuarioLimpio);
          linea.id_ajuste_cuadre = '';
        }
        const res = this.movementService.registrarAjuste({
          codigo_articulo: art,
          codigo_envase: env,
          cajas,
          signo,
          motivo: accion,
          fecha,
          observaciones: `DESCUADRE:${idConfirmacion};${accion}`
        }, usuarioLimpio);
        if (!res || res.success !== true || !res.movimientoId) {
          throw new Error(`No se pudo registrar ${accion} en ${art}: ${(res && res.message) || 'error'}`);
        }
        movId = String(res.movimientoId);
      }

      if (linea && typeof this.repo.saveCuadreLineas === 'function') {
        linea.estado_revision = 'CONFIRMADA';
        linea.id_confirmacion = idConfirmacion;
        linea.tipo_resolucion = accion;
        linea.ids_movimientos = movId;
        this.repo.saveCuadreLineas(todasLineas);
      }

      return {
        success: true,
        status: 'CONFIRMADO',
        tipo: accion,
        id_confirmacion: idConfirmacion,
        ids_movimientos: [movId],
        id_reproceso: ''
      };
    }

    // -----------------------------------------------------------------------
    // 4. SE_QUEDAN (bajo pedido sobrante que se queda en cámara, sin movimientos)
    // -----------------------------------------------------------------------
    if (accion === 'SE_QUEDAN') {
      const linea = buscarLinea(p.id_linea_cuadre);
      if (linea) {
        const estActual = String(linea.estado_revision || '').trim().toUpperCase();
        if (estActual === 'REVISADA' || estActual === 'CONFIRMADA') {
          return {
            success: true,
            idempotente: true,
            status: 'CONFIRMADO',
            tipo: String(linea.tipo_resolucion || 'SE_QUEDAN'),
            id_confirmacion: _splitListaDescuadre_(linea.id_confirmacion)[0] || '',
            ids_movimientos: [],
            id_reproceso: ''
          };
        }
      } else {
        throw new Error('Descuadre SE_QUEDAN: no se encontró la línea de cuadre.');
      }

      if (typeof this.repo.saveCuadreLineas === 'function') {
        linea.estado_revision = 'REVISADA';
        linea.id_confirmacion = idConfirmacion;
        linea.tipo_resolucion = 'SE_QUEDAN';
        linea.ids_movimientos = '';
        this.repo.saveCuadreLineas(todasLineas);
      }

      return {
        success: true,
        status: 'CONFIRMADO',
        tipo: 'SE_QUEDAN',
        id_confirmacion: idConfirmacion,
        ids_movimientos: [],
        id_reproceso: ''
      };
    }

    throw new Error(`Acción de descuadre no soportada: '${accion}'.`);
  }

  /**
   * Confirma todas las propuestas de confección pendientes del día (T-046 regla 6).
   *
   * @param {string|Date} [fecha]
   * @param {Object} [opciones] - Puede incluir `propuestas` con repartos editados por el usuario.
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  confirmarTodasConfecciones(fecha, opciones = {}, usuario = 'SISTEMA') {
    const fechaCanonica = this._fechaPedida_(fecha);
    const analisis = this.analizar(fechaCanonica);
    const personalizadas = opciones && Array.isArray(opciones.propuestas) ? opciones.propuestas : null;
    const lista = personalizadas && personalizadas.length > 0 ? personalizadas : analisis.confeccion;

    const resultados = [];
    const idsConfirmaciones = [];
    for (const prop of lista) {
      const res = this.confirmarPropuesta(
        Object.assign({}, prop, { fecha: fechaCanonica, accion: 'A_CONFECCION' }),
        usuario
      );
      resultados.push(res);
      if (res && res.id_confirmacion) idsConfirmaciones.push(res.id_confirmacion);
    }

    return {
      success: true,
      fecha: fechaCanonica,
      confirmadas: resultados.length,
      ids_confirmaciones: idsConfirmaciones,
      resultados
    };
  }

  /**
   * Deshace exactamente lo creado por una confirmación de descuadre (T-046 regla 5 y aceptación 8).
   *
   * @param {string} idConfirmacion
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  deshacerConfirmacion(idConfirmacion, usuario = 'SISTEMA') {
    const id = String(idConfirmacion === null || idConfirmacion === undefined ? '' : idConfirmacion).trim();
    if (!id) throw new Error('Descuadre: se requiere id_confirmacion para deshacer.');

    const usuarioLimpio = String(usuario === null || usuario === undefined ? '' : usuario).trim() || 'SISTEMA';
    const todasLineas = this._leerTabla_('getCuadreLineas');
    const lineasAfectadas = todasLineas.filter(l => _splitListaDescuadre_(l && l.id_confirmacion).includes(id));

    const movimientos = this._leerTabla_('getMovimientos');
    const anulados = _anuladosDescuadre_(movimientos);

    // Localizar movimientos de ajuste propios de esta confirmación
    const idsMovsAnular = new Set();
    let idReproceso = '';

    for (const mov of movimientos) {
      if (!mov) continue;
      const obs = String(mov.observaciones || '');
      if (!obs.includes(`DESCUADRE:${id}`)) continue;
      const tipo = String(mov.tipo_movimiento || '').trim().toUpperCase();
      const docRef = String(mov.id_documento_ref || '');
      if (docRef.startsWith('REPROCESO:')) {
        idReproceso = docRef.slice('REPROCESO:'.length);
        continue;
      }
      if (tipo === 'AJUSTE' && !anulados.has(String(mov.id_movimiento || '').trim())) {
        idsMovsAnular.add(String(mov.id_movimiento || '').trim());
      }
    }

    for (const linea of lineasAfectadas) {
      if (!idReproceso && linea.id_reproceso) {
        idReproceso = String(linea.id_reproceso).trim();
      }
      // Si la confirmación fue única en esta línea, incluir también sus ids_movimientos (p. ej. RECUENTO reutilizado)
      const confs = _splitListaDescuadre_(linea.id_confirmacion);
      if (confs.length === 1 && confs[0] === id) {
        for (const idMov of _splitListaDescuadre_(linea.ids_movimientos)) {
          if (!anulados.has(idMov)) idsMovsAnular.add(idMov);
        }
      }
    }

    if (idsMovsAnular.size === 0 && !idReproceso && lineasAfectadas.length === 0) {
      return {
        success: false,
        status: 'NO_ENCONTRADA',
        message: `No se encontró la confirmación '${id}'.`
      };
    }

    const anulaciones = [];
    // 1. Anular ajustes creados por esta confirmación
    for (const idMov of idsMovsAnular) {
      if (!this.correccionService || typeof this.correccionService.anularAjuste !== 'function') {
        throw new Error('CorreccionService no está disponible para deshacer el descuadre.');
      }
      const resAnul = this.correccionService.anularAjuste(idMov, `Deshacer descuadre ${id}`, usuarioLimpio);
      if (!resAnul || resAnul.success !== true) {
        return {
          success: false,
          status: 'NO_POSIBLE',
          message: (resAnul && resAnul.message) || `No se pudo anular el movimiento ${idMov}.`
        };
      }
      anulaciones.push(resAnul.anulacion || idMov);
    }

    // 2. Anular reproceso si existía
    let reprocesoAnulado = '';
    if (idReproceso) {
      const resRep = this.movementService.anularReproceso(idReproceso, usuarioLimpio);
      if (!resRep || resRep.success !== true) {
        return {
          success: false,
          status: 'NO_POSIBLE',
          message: (resRep && (resRep.message || resRep.error)) || `No se pudo anular el reproceso ${idReproceso}.`
        };
      }
      reprocesoAnulado = idReproceso;
    }

    // 3. Revertir estado en CUADRE_LINEAS
    if (lineasAfectadas.length > 0 && typeof this.repo.saveCuadreLineas === 'function') {
      const idsAnuladosSet = new Set(idsMovsAnular);
      for (const linea of lineasAfectadas) {
        const confsRestantes = _splitListaDescuadre_(linea.id_confirmacion).filter(c => c !== id);
        const movsRestantes = _splitListaDescuadre_(linea.ids_movimientos).filter(m => !idsAnuladosSet.has(m));
        linea.id_confirmacion = confsRestantes.join(',');
        linea.ids_movimientos = movsRestantes.join(',');
        if (String(linea.id_reproceso || '').trim() === idReproceso) {
          linea.id_reproceso = '';
        }
        if (linea.id_ajuste_cuadre && idsAnuladosSet.has(String(linea.id_ajuste_cuadre).trim())) {
          linea.id_ajuste_cuadre = '';
        }
        if (confsRestantes.length === 0) {
          linea.estado_revision = 'PENDIENTE';
          linea.tipo_resolucion = '';
        } else {
          linea.estado_revision = 'PARCIAL';
        }
      }
      this.repo.saveCuadreLineas(todasLineas);
    }

    return {
      success: true,
      status: 'DESHECHO',
      id_confirmacion: id,
      anulaciones,
      reproceso_anulado: reprocesoAnulado
    };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    DescuadreService,
    analizarDescuadresPuro_,
    construirResumenConfeccionParte_,
    _repartirEnterosProporcional_
  };
}
