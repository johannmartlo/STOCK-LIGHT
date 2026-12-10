/**
 * STOCK-LIGHT — MotorConciliacion.js (T-062)
 *
 * Motor puro y único de conciliación de salidas, recetas, cascada y deudas.
 * Lo comparten ImportacionService, PendientesService y apiConciliar.
 *
 * DOMINIO PURO: No lee hojas ni llama a SpreadsheetApp, DriveApp, Session,
 * PropertiesService ni UrlFetchApp. Toda función global termina en `_` para
 * no ampliar la superficie pública de Apps Script (T-023). Sin campos de clase
 * ES2022 (T-045b).
 */

const MOTOR_CONCILIACION_LIBRO_NODE_ = typeof module !== 'undefined' && module.exports
  ? require('../Libro')
  : null;
const MOTOR_CONCILIACION_NORM_NODE_ = typeof module !== 'undefined' && module.exports
  ? require('../Normalizacion')
  : null;
const MOTOR_CONCILIACION_NOMBRES_NODE_ = typeof module !== 'undefined' && module.exports
  ? require('../NombresLegibles')
  : null;
const MOTOR_CONCILIACION_RECETAS_NODE_ = typeof module !== 'undefined' && module.exports
  ? require('../Recetas')
  : null;
const MOTOR_CONCILIACION_IDS_NODE_ = typeof module !== 'undefined' && module.exports
  ? require('../Ids')
  : null;

const ORIGEN_NO_CONTROLADO_MOTOR_ = '*NO_CONTROLADO*';
const MAX_NIVELES_CASCADA_MOTOR_ = 3;
const TOLERANCIA_REDONDEO_MOTOR_ = 1e-9;

function _normMotor_(texto) {
  if (MOTOR_CONCILIACION_NORM_NODE_ && typeof MOTOR_CONCILIACION_NORM_NODE_.normalizarNombre === 'function') {
    return MOTOR_CONCILIACION_NORM_NODE_.normalizarNombre(texto);
  }
  if (typeof normalizarNombre === 'function') return normalizarNombre(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _nombreLegibleMotor_(texto, ctx) {
  if (ctx && typeof ctx.nombreLegible === 'function') {
    return ctx.nombreLegible(texto);
  }
  if (MOTOR_CONCILIACION_NOMBRES_NODE_ && typeof MOTOR_CONCILIACION_NOMBRES_NODE_.nombreLegible_ === 'function') {
    return MOTOR_CONCILIACION_NOMBRES_NODE_.nombreLegible_(texto);
  }
  if (typeof nombreLegible_ === 'function') return nombreLegible_(texto);
  return String(texto === null || texto === undefined ? '' : texto).trim();
}

function _formatearRendimientoMotor_(valor) {
  const n = Number(valor || 1);
  if (!Number.isFinite(n)) return '1';
  return Number.isInteger(n) ? String(n) : String(n).replace('.', ',');
}

function _partidaConfeccionMotor_(fecha) {
  const m = String(fecha || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `CONFECCIÓN ${m[3]}/${m[2]}` : 'CONFECCIÓN';
}

function _aplicarMovMotor_(estado, mov, ctx) {
  if (ctx && typeof ctx.aplicarMovimiento === 'function') {
    return ctx.aplicarMovimiento(estado, mov);
  }
  if (MOTOR_CONCILIACION_LIBRO_NODE_ && typeof MOTOR_CONCILIACION_LIBRO_NODE_.aplicarMovimiento === 'function') {
    return MOTOR_CONCILIACION_LIBRO_NODE_.aplicarMovimiento(estado, mov);
  }
  if (typeof aplicarMovimiento === 'function') {
    return aplicarMovimiento(estado, mov);
  }
  throw new Error('aplicarMovimiento no está disponible en MotorConciliacion');
}

function _nuevoIdMotor_(prefijo, seq, ctx) {
  if (ctx && ctx.simulado) {
    return `SIM-${prefijo}-${seq}`;
  }
  if (ctx && typeof ctx.nuevoId === 'function') {
    return ctx.nuevoId(prefijo);
  }
  if (MOTOR_CONCILIACION_IDS_NODE_ && typeof MOTOR_CONCILIACION_IDS_NODE_.nuevoId === 'function') {
    return MOTOR_CONCILIACION_IDS_NODE_.nuevoId(prefijo);
  }
  if (typeof nuevoId === 'function') return nuevoId(prefijo);
  if (typeof global !== 'undefined' && typeof global.nuevoId === 'function') return global.nuevoId(prefijo);
  throw new Error('nuevoId no está disponible en MotorConciliacion');
}

function _obtenerRecetaMotor_(articulo, envase, fecha, ctx) {
  if (ctx && typeof ctx.obtenerReceta === 'function') {
    return ctx.obtenerReceta(articulo, envase, fecha);
  }
  const recetas = ctx && Array.isArray(ctx.recetas) ? ctx.recetas : null;
  if (recetas) {
    const selFn = (MOTOR_CONCILIACION_RECETAS_NODE_ && typeof MOTOR_CONCILIACION_RECETAS_NODE_.seleccionarRecetaVigentePura_ === 'function')
      ? MOTOR_CONCILIACION_RECETAS_NODE_.seleccionarRecetaVigentePura_
      : (typeof seleccionarRecetaVigentePura_ === 'function' ? seleccionarRecetaVigentePura_ : null);
    if (selFn) {
      return selFn(recetas, articulo, envase, fecha);
    }
  }
  return null;
}

function _esOrigenNoControladoMotor_(receta) {
  if (!receta || !Array.isArray(receta.origenes) || receta.origenes.length !== 1) return false;
  return _normMotor_(receta.origenes[0] && receta.origenes[0].articulo) === ORIGEN_NO_CONTROLADO_MOTOR_;
}

function _calcularNecesariasOrigenMotor_(faltan, rendimiento) {
  return Math.max(1, Math.ceil((faltan / rendimiento) - TOLERANCIA_REDONDEO_MOTOR_));
}

function _calcularFabricadasMotor_(consumidas, rendimiento) {
  if (consumidas <= 0) return 0;
  return Math.floor((consumidas * rendimiento) + TOLERANCIA_REDONDEO_MOTOR_);
}

function _extraerLineaDeNotaMotor_(nota) {
  const m = String(nota || '').match(/LINEA:([^;\s]+)/i);
  return m ? m[1] : '1';
}

function _normalizarFechaMotor_(fecha) {
  const s = String(fecha === null || fecha === undefined ? '' : fecha).trim();
  const m = s.match(/^(\d{4}-\d{2}-\d{2})/);
  return m ? m[1] : s;
}

/**
 * Resuelve qué combinaciones `(articulo, envase)` en `estado` corresponden a un origen
 * de receta y tienen stock disponible > 0, ordenadas por capa FIFO más antigua si el envase está vacío.
 * Coincidencia exacta por nombre normalizado de artículo (T-061).
 *
 * @param {Object} estado
 * @param {{ articulo: string, envase?: string }} origSpec
 * @returns {Array<{ articulo: string, envase: string, disponible: number, fechaMin?: string }>}
 */
function origenesDisponiblesEnEstado_(estado, origSpec) {
  const oArt = _normMotor_(origSpec && origSpec.articulo);
  const oEnv = _normMotor_(origSpec && origSpec.envase);
  if (!oArt) return [];
  const stock = (estado && estado.stock) || {};
  if (oEnv) {
    const clave = `${oArt}|${oEnv}`;
    const disp = Math.max(0, Number(stock[clave] || 0));
    return disp > 0 ? [{ articulo: oArt, envase: oEnv, disponible: disp }] : [];
  }
  const capas = Array.isArray(estado && estado.capas) ? estado.capas : [];
  const fechaMinPorClave = new Map();
  for (let i = 0; i < capas.length; i++) {
    const capa = capas[i];
    if (!capa || String(capa.estado_capa || '').toUpperCase() !== 'ACTIVA') continue;
    if (Number(capa.cajas_restantes || 0) <= 0) continue;
    const cArt = _normMotor_(capa.codigo_articulo);
    const cEnv = _normMotor_(capa.codigo_envase);
    if (cArt !== oArt) continue;
    const clave = `${cArt}|${cEnv}`;
    const f = String(capa.fecha_capa || '');
    if (!fechaMinPorClave.has(clave) || f < fechaMinPorClave.get(clave)) {
      fechaMinPorClave.set(clave, f);
    }
  }
  const resultados = [];
  const claves = Object.keys(stock);
  for (let i = 0; i < claves.length; i++) {
    const clave = claves[i];
    const disp = Math.max(0, Number(stock[clave] || 0));
    if (disp <= 0) continue;
    const sep = clave.indexOf('|');
    const cArt = sep >= 0 ? clave.slice(0, sep) : clave;
    const cEnv = sep >= 0 ? clave.slice(sep + 1) : '';
    if (cArt !== oArt) continue;
    resultados.push({
      articulo: cArt,
      envase: cEnv,
      disponible: disp,
      fechaMin: fechaMinPorClave.get(clave) || '9999-99-99'
    });
  }
  resultados.sort((a, b) => a.fechaMin.localeCompare(b.fechaMin) || a.envase.localeCompare(b.envase));
  return resultados;
}

/**
 * Consume hasta `topeOrigen` cajas de un único origen (`origSpec`):
 * - si `envase` viene vacío, recorre las capas activas de cualquier envase del artículo por fecha FIFO más antigua;
 * - si `envase` viene informado y falta stock, intenta cascada (hasta `maxNiveles`, sin ciclos).
 * @private
 */
function _consumirUnOrigenConCascadaMotor_(estadoInicial, origSpec, destArt, destEnv, topeOrigen, nivel, visitadas, params) {
  let estado = estadoInicial;
  const ctx = params.ctx;
  const movimientos = [];
  const movsAConfNivel = [];
  const recetasAplicadas = [];
  const confeccionado = [];
  const consumosDetalle = [];
  let restanteOrigen = topeOrigen;
  let consumidoOrigen = 0;

  if (!origSpec || restanteOrigen <= 0) {
    return { estado, movimientos, movsAConfNivel, recetasAplicadas, confeccionado, consumosDetalle, consumidoOrigen };
  }
  const oArt = _normMotor_(origSpec.articulo);
  const oEnv = _normMotor_(origSpec.envase);
  if (!oArt) {
    return { estado, movimientos, movsAConfNivel, recetasAplicadas, confeccionado, consumosDetalle, consumidoOrigen };
  }

  const consumirDeItem = (art, env, cantidad) => {
    if (cantidad <= 0) return;
    const seqOrig = params.nextSeq();
    const movOrig = {
      id_movimiento: _nuevoIdMotor_('MOV', seqOrig, ctx),
      fecha_hora: params.ahora,
      tipo_movimiento: 'AJUSTE',
      id_documento_ref: params.docId,
      documento_ref: params.docRef,
      codigo_articulo: art,
      codigo_envase: env,
      cajas: cantidad,
      signo: -1,
      partida_origen: '',
      motivo_ajuste: 'A_CONFECCION',
      usuario: params.usuario,
      observaciones: '', // Se rellena al conocer `fabricadas` exactas
      estado: 'CONFIRMADO',
      fecha_negocio: params.fechaLinea,
      entidad_nombre: '',
      secuencia: '',
      origen_dato: params.origenDato,
      kg_informativo: '',
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: ''
    };
    const resOrig = _aplicarMovMotor_(estado, movOrig, ctx);
    if (!resOrig.ok) {
      throw new Error(`Error inesperado al descontar origen ${art}|${env} de receta en ${params.docRef} L${params.numLinea}: ${resOrig.error}`);
    }
    estado = resOrig.estado;
    movimientos.push(movOrig);
    movsAConfNivel.push(movOrig);
    consumidoOrigen += cantidad;
    restanteOrigen -= cantidad;
    const existenteDet = consumosDetalle.find(d => d.articulo === art && d.envase === env);
    if (existenteDet) {
      existenteDet.cajas += cantidad;
    } else {
      consumosDetalle.push({ articulo: art, envase: env, cajas: cantidad });
    }
  };

  // 1. Stock directo disponible del origen
  if (!oEnv) {
    // T-062 Anexo 1: origen sin envase -> consume capa a capa por partida más antigua, sea del envase que sea
    const capas = Array.isArray(estado && estado.capas) ? estado.capas : [];
    const capasCandidatas = [];
    for (let i = 0; i < capas.length; i++) {
      const capa = capas[i];
      if (!capa || String(capa.estado_capa || '').toUpperCase() !== 'ACTIVA') continue;
      const rest = Number(capa.cajas_restantes || 0);
      if (rest <= 0) continue;
      const cArt = _normMotor_(capa.codigo_articulo);
      if (cArt !== oArt) continue;
      const cEnv = _normMotor_(capa.codigo_envase);
      capasCandidatas.push({
        articulo: cArt,
        envase: cEnv,
        cajas: rest,
        fecha: String(capa.fecha_capa || '9999-99-99'),
        idx: i
      });
    }
    if (capasCandidatas.length > 0) {
      capasCandidatas.sort((a, b) => a.fecha.localeCompare(b.fecha) || (a.idx - b.idx));
      // Agrupar tramos contiguos del mismo envase para emitir el mínimo de movimientos respetando el orden exacto de partidas
      const tramos = [];
      let porTomar = restanteOrigen;
      for (let i = 0; i < capasCandidatas.length && porTomar > 0; i++) {
        const c = capasCandidatas[i];
        const tomar = Math.min(porTomar, c.cajas);
        if (tomar <= 0) continue;
        const ult = tramos.length > 0 ? tramos[tramos.length - 1] : null;
        if (ult && ult.articulo === c.articulo && ult.envase === c.envase) {
          ult.cajas += tomar;
        } else {
          tramos.push({ articulo: c.articulo, envase: c.envase, cajas: tomar });
        }
        porTomar -= tomar;
      }
      for (let j = 0; j < tramos.length; j++) {
        consumirDeItem(tramos[j].articulo, tramos[j].envase, tramos[j].cajas);
      }
    } else {
      const disponibles = origenesDisponiblesEnEstado_(estado, origSpec);
      for (let j = 0; j < disponibles.length; j++) {
        if (restanteOrigen <= 0) break;
        const dispItem = disponibles[j];
        const aConsumir = Math.min(restanteOrigen, dispItem.disponible);
        consumirDeItem(dispItem.articulo, dispItem.envase, aConsumir);
      }
    }
  } else {
    const disponibles = origenesDisponiblesEnEstado_(estado, origSpec);
    for (let j = 0; j < disponibles.length; j++) {
      if (restanteOrigen <= 0) break;
      const dispItem = disponibles[j];
      const aConsumir = Math.min(restanteOrigen, dispItem.disponible);
      consumirDeItem(dispItem.articulo, dispItem.envase, aConsumir);
    }
  }

  // 2. Cascada si falta origen y el origen tiene envase exacto y receta vigente (máx 3 niveles, sin ciclos)
  if (restanteOrigen > 0 && oEnv && nivel < params.maxNiveles) {
    const claveOrig = `${oArt}|${oEnv}`;
    if (!visitadas.has(claveOrig)) {
      const recetaOrig = _obtenerRecetaMotor_(oArt, oEnv, params.fechaReceta || params.fechaLinea, ctx);
      if (recetaOrig) {
        const nextVisitadas = new Set(visitadas);
        nextVisitadas.add(claveOrig);
        const resCascada = _resolverDesdeRecetaMotor_(
          estado,
          oArt,
          oEnv,
          restanteOrigen,
          nivel + 1,
          nextVisitadas,
          Object.assign({}, params, { modoSaldarDeuda: false })
        );
        if (resCascada.fabricadas > 0) {
          estado = resCascada.estado;
          for (let k = 0; k < resCascada.movimientos.length; k++) movimientos.push(resCascada.movimientos[k]);
          for (let k = 0; k < resCascada.recetasAplicadas.length; k++) recetasAplicadas.push(resCascada.recetasAplicadas[k]);
          for (let k = 0; k < resCascada.confeccionado.length; k++) confeccionado.push(resCascada.confeccionado[k]);

          const dispTrasCascada = Math.max(0, Number((estado.stock && estado.stock[claveOrig]) || 0));
          const aConsumirCascada = Math.min(restanteOrigen, dispTrasCascada);
          consumirDeItem(oArt, oEnv, aConsumirCascada);
        }
      }
    }
  }

  return {
    estado,
    movimientos,
    movsAConfNivel,
    recetasAplicadas,
    confeccionado,
    consumosDetalle,
    consumidoOrigen
  };
}

/**
 * Reparte `cantidad` cajas entre los orígenes disponibles de forma equivalente al
 * reparto caja a caja (en cada paso se toma del que más stock tiene, desempatando
 * por prioridad ascendente = `idx` menor), mediante cálculo directo sin bucle por caja.
 *
 * @param {Array<{ disponibleInicial?: number, disponible?: number }>} items
 * @param {number} cantidad
 * @returns {Array<number>}
 * @private
 */
function _repartirPorDisponibilidadMotor_(items, cantidad) {
  const n = Math.max(0, Math.floor(Number(cantidad || 0)));
  const lista = Array.isArray(items) ? items : [];
  const asignaciones = new Array(lista.length).fill(0);
  if (n <= 0 || lista.length === 0) return asignaciones;

  const stocks = lista.map((it, idx) => ({
    idx,
    stock: Math.max(0, Math.floor(Number((it && (it.disponibleInicial !== undefined ? it.disponibleInicial : it.disponible)) || 0)))
  }));
  const totalDirecto = stocks.reduce((acc, s) => acc + s.stock, 0);
  if (totalDirecto <= 0) return asignaciones;

  if (n >= totalDirecto) {
    for (let i = 0; i < stocks.length; i++) {
      asignaciones[stocks[i].idx] = stocks[i].stock;
    }
    return asignaciones;
  }

  const orden = stocks.slice().sort((a, b) => (b.stock - a.stock) || (a.idx - b.idx));
  let restante = n;
  for (let k = 0; k < orden.length && restante > 0; k++) {
    const nivelActual = orden[k].stock;
    const siguienteNivel = (k + 1 < orden.length) ? orden[k + 1].stock : 0;
    const diff = nivelActual - siguienteNivel;
    if (diff <= 0) continue;

    const grupo = k + 1;
    const capacidad = grupo * diff;
    if (restante > capacidad) {
      restante -= capacidad;
      continue;
    }

    const q = Math.floor(restante / grupo);
    const rem = restante % grupo;
    const baseRemanente = nivelActual - q;
    const top = orden.slice(0, grupo).sort((a, b) => a.idx - b.idx);
    for (let j = 0; j < top.length; j++) {
      const remanenteFinal = baseRemanente - (j < rem ? 1 : 0);
      asignaciones[top[j].idx] = top[j].stock - remanenteFinal;
    }
    restante = 0;
    break;
  }
  return asignaciones;
}

function _palabrasLegiblesMotor_(texto, ctx) {
  const leg = _nombreLegibleMotor_(texto, ctx);
  return leg ? leg.split(/\s+/).filter(Boolean) : [];
}

function _etiquetarOrigenesDisponibilidadMotor_(destArt, stockDirectoInicial, consumosDetalle, ctx) {
  const destPalabras = _palabrasLegiblesMotor_(destArt, ctx);
  const todosItems = [];
  const clavesVistas = new Set();
  const registrar = (art, env) => {
    const aNorm = _normMotor_(art);
    const eNorm = _normMotor_(env);
    const k = `${aNorm}|${eNorm}`;
    if (!aNorm || clavesVistas.has(k)) return;
    clavesVistas.add(k);
    todosItems.push({ articulo: aNorm, envase: eNorm, palabras: _palabrasLegiblesMotor_(aNorm, ctx) });
  };
  for (let i = 0; i < (stockDirectoInicial || []).length; i++) {
    registrar(stockDirectoInicial[i].articulo, stockDirectoInicial[i].envase);
  }
  for (let i = 0; i < (consumosDetalle || []).length; i++) {
    registrar(consumosDetalle[i].articulo, consumosDetalle[i].envase);
  }

  const envasesPorArt = new Map();
  for (let i = 0; i < todosItems.length; i++) {
    const it = todosItems[i];
    if (!envasesPorArt.has(it.articulo)) envasesPorArt.set(it.articulo, new Set());
    envasesPorArt.get(it.articulo).add(it.envase);
  }

  let prefijoComun = 0;
  if (destPalabras.length > 1 && todosItems.length > 0) {
    const minLen = todosItems.reduce((m, it) => Math.min(m, it.palabras.length), destPalabras.length);
    for (let w = 0; w < minLen - 1; w++) {
      const palabraDest = _normMotor_(destPalabras[w]);
      if (todosItems.every(it => _normMotor_(it.palabras[w]) === palabraDest)) {
        prefijoComun++;
      } else {
        break;
      }
    }
  }

  return function etiquetaDe(articulo, envase) {
    const artNorm = _normMotor_(articulo);
    const envNorm = _normMotor_(envase);
    const palabras = _palabrasLegiblesMotor_(artNorm, ctx);
    const artCorto = (prefijoComun > 0 && palabras.length > prefijoComun)
      ? palabras.slice(prefijoComun).join(' ')
      : _nombreLegibleMotor_(artNorm, ctx);
    const envs = envasesPorArt.get(artNorm);
    if (envs && envs.size > 1 && envNorm) {
      return `${artCorto} (${_nombreLegibleMotor_(envNorm, ctx)})`;
    }
    return artCorto;
  };
}

function _unirListaEsMotor_(partes) {
  if (!partes || partes.length === 0) return '';
  if (partes.length === 1) return partes[0];
  if (partes.length === 2) return `${partes[0]} y ${partes[1]}`;
  return `${partes.slice(0, -1).join(', ')} y ${partes[partes.length - 1]}`;
}

function _formatearTextoRepartoDisponibilidadMotor_(destArt, fabricadas, rendimiento, stockDirectoInicial, consumosDetalle, ctx) {
  const etiquetaDe = _etiquetarOrigenesDisponibilidadMotor_(destArt, stockDirectoInicial, consumosDetalle, ctx);
  const destLeg = _nombreLegibleMotor_(destArt, ctx);
  const consumosTxt = _unirListaEsMotor_(
    (consumosDetalle || []).map(c => `${c.cajas} de ${etiquetaDe(c.articulo, c.envase)}`)
  );
  const habiaTxt = _unirListaEsMotor_(
    (stockDirectoInicial || []).map(o => `${etiquetaDe(o.articulo, o.envase)} ${o.disponibleInicial}`)
  );
  const rendTxt = Number(rendimiento || 1) !== 1
    ? `, rendimiento ${_formatearRendimientoMotor_(rendimiento)}`
    : '';
  if (habiaTxt) {
    return `${fabricadas} ${destLeg}: ${consumosTxt} (había ${habiaTxt}${rendTxt})`;
  }
  return `${fabricadas} ${destLeg}: ${consumosTxt}${rendTxt ? ` (${rendTxt.slice(2)})` : ''}`;
}

/**
 * Consume orígenes por prioridad o disponibilidad y FIFO (con cascada hasta `maxNiveles`, sin ciclos)
 * cuando la receta usa un rendimiento único compartido por todos los orígenes.
 * @private
 */
function _consumirOrigenesConCascadaMotor_(estadoInicial, receta, destArt, destEnv, necesariasOrigen, nivel, visitadas, params) {
  let estado = estadoInicial;
  const movimientos = [];
  const movsAConfNivel = [];
  const recetasAplicadas = [];
  const confeccionado = [];
  const consumosDetalle = [];
  let restanteOrigen = necesariasOrigen;
  let consumidoOrigen = 0;

  const origenesOrdenados = (Array.isArray(receta.origenes) ? receta.origenes : [])
    .map((o, idx) => ({ o, idx }))
    .sort((a, b) => (Number((a.o && a.o.prioridad) || 999) - Number((b.o && b.o.prioridad) || 999)) || (a.idx - b.idx))
    .map(x => x.o);

  const acumular = (resOrig) => {
    if (!resOrig || resOrig.consumidoOrigen <= 0) return;
    estado = resOrig.estado;
    for (let k = 0; k < resOrig.movimientos.length; k++) movimientos.push(resOrig.movimientos[k]);
    for (let k = 0; k < resOrig.movsAConfNivel.length; k++) movsAConfNivel.push(resOrig.movsAConfNivel[k]);
    for (let k = 0; k < resOrig.recetasAplicadas.length; k++) recetasAplicadas.push(resOrig.recetasAplicadas[k]);
    for (let k = 0; k < resOrig.confeccionado.length; k++) confeccionado.push(resOrig.confeccionado[k]);
    for (let k = 0; k < resOrig.consumosDetalle.length; k++) {
      const det = resOrig.consumosDetalle[k];
      const existente = consumosDetalle.find(d => d.articulo === det.articulo && d.envase === det.envase);
      if (existente) existente.cajas += det.cajas;
      else consumosDetalle.push({ articulo: det.articulo, envase: det.envase, cajas: det.cajas });
    }
    consumidoOrigen += resOrig.consumidoOrigen;
    restanteOrigen -= resOrig.consumidoOrigen;
  };

  const esDisponibilidad = String((receta && receta.reparto) || '').trim().toUpperCase() === 'DISPONIBILIDAD';
  let stockDirectoInicial = null;

  if (esDisponibilidad) {
    stockDirectoInicial = origenesOrdenados.map(orig => {
      const disponibles = origenesDisponiblesEnEstado_(estado, orig);
      const disp = disponibles.reduce((acc, item) => acc + Math.max(0, Number(item.disponible || 0)), 0);
      return {
        orig,
        articulo: _normMotor_(orig && orig.articulo),
        envase: _normMotor_(orig && orig.envase),
        disponibleInicial: disp
      };
    });

    const asignaciones = _repartirPorDisponibilidadMotor_(stockDirectoInicial, necesariasOrigen);
    for (let i = 0; i < stockDirectoInicial.length; i++) {
      const topeDirecto = asignaciones[i];
      if (topeDirecto <= 0) continue;
      const resOrig = _consumirUnOrigenConCascadaMotor_(
        estado,
        stockDirectoInicial[i].orig,
        destArt,
        destEnv,
        topeDirecto,
        nivel,
        visitadas,
        params
      );
      acumular(resOrig);
    }

    if (restanteOrigen > 0) {
      for (let i = 0; i < origenesOrdenados.length; i++) {
        if (restanteOrigen <= 0) break;
        const resOrig = _consumirUnOrigenConCascadaMotor_(
          estado,
          origenesOrdenados[i],
          destArt,
          destEnv,
          restanteOrigen,
          nivel,
          visitadas,
          params
        );
        acumular(resOrig);
      }
    }
  } else {
    for (let i = 0; i < origenesOrdenados.length; i++) {
      if (restanteOrigen <= 0) break;
      const resOrig = _consumirUnOrigenConCascadaMotor_(
        estado,
        origenesOrdenados[i],
        destArt,
        destEnv,
        restanteOrigen,
        nivel,
        visitadas,
        params
      );
      acumular(resOrig);
    }
  }

  return {
    estado,
    movimientos,
    movsAConfNivel,
    recetasAplicadas,
    confeccionado,
    consumosDetalle,
    consumidoOrigen,
    stockDirectoInicial
  };
}

/**
 * Consume orígenes origen a origen aplicando el rendimiento de cada origen (T-062 Anexo 1):
 * para cada origen, `consumidas = ceil(faltan / rendimiento_origen)` y
 * `fabricadas = floor(consumidas * rendimiento_origen)`, reduciendo `faltan` antes de pasar al siguiente.
 * @private
 */
function _consumirOrigenesPorRendimientoMotor_(estadoInicial, receta, destArt, destEnv, faltan, nivel, visitadas, params) {
  let estado = estadoInicial;
  const movimientos = [];
  const movsAConfNivel = [];
  const recetasAplicadas = [];
  const confeccionado = [];
  const consumosDetalle = [];
  let faltanRestantes = faltan;
  let consumidoOrigenTotal = 0;
  let fabricadasTotal = 0;

  const rendimientoReceta = Number(receta.rendimiento || 1) > 0 ? Number(receta.rendimiento || 1) : 1;
  const origenesOrdenados = (Array.isArray(receta.origenes) ? receta.origenes.slice() : [])
    .sort((a, b) => (Number(a.prioridad || 999) - Number(b.prioridad || 999)));

  for (let i = 0; i < origenesOrdenados.length; i++) {
    if (faltanRestantes <= 0) break;
    const origSpec = origenesOrdenados[i];
    if (!origSpec) continue;
    const rendRaw = origSpec.rendimiento !== undefined && origSpec.rendimiento !== null && String(origSpec.rendimiento).trim() !== ''
      ? Number(origSpec.rendimiento)
      : rendimientoReceta;
    const rendOrig = Number.isFinite(rendRaw) && rendRaw > 0 ? rendRaw : rendimientoReceta;
    const necesariasOrig = _calcularNecesariasOrigenMotor_(faltanRestantes, rendOrig);

    let resOrig = _consumirUnOrigenConCascadaMotor_(
      estado,
      origSpec,
      destArt,
      destEnv,
      necesariasOrig,
      nivel,
      visitadas,
      params
    );
    let fabOrig = _calcularFabricadasMotor_(resOrig.consumidoOrigen, rendOrig);
    if (resOrig.consumidoOrigen <= 0 || fabOrig <= 0) continue;

    // Protección cuando rendimiento_origen < 1: no gastar cajas que no alcancen para una caja entera más
    if (rendOrig < 1) {
      const consumoUtil = Math.min(resOrig.consumidoOrigen, _calcularNecesariasOrigenMotor_(fabOrig, rendOrig));
      if (consumoUtil < resOrig.consumidoOrigen) {
        resOrig = _consumirUnOrigenConCascadaMotor_(
          estado,
          origSpec,
          destArt,
          destEnv,
          consumoUtil,
          nivel,
          visitadas,
          params
        );
        fabOrig = _calcularFabricadasMotor_(resOrig.consumidoOrigen, rendOrig);
        if (fabOrig <= 0) continue;
      }
    }

    estado = resOrig.estado;
    for (let k = 0; k < resOrig.movimientos.length; k++) movimientos.push(resOrig.movimientos[k]);
    for (let k = 0; k < resOrig.movsAConfNivel.length; k++) movsAConfNivel.push(resOrig.movsAConfNivel[k]);
    for (let k = 0; k < resOrig.recetasAplicadas.length; k++) recetasAplicadas.push(resOrig.recetasAplicadas[k]);
    for (let k = 0; k < resOrig.confeccionado.length; k++) confeccionado.push(resOrig.confeccionado[k]);
    for (let k = 0; k < resOrig.consumosDetalle.length; k++) {
      const det = resOrig.consumosDetalle[k];
      const existente = consumosDetalle.find(d => d.articulo === det.articulo && d.envase === det.envase && d.rendimiento === rendOrig);
      if (existente) existente.cajas += det.cajas;
      else consumosDetalle.push({ articulo: det.articulo, envase: det.envase, cajas: det.cajas, rendimiento: rendOrig });
    }
    consumidoOrigenTotal += resOrig.consumidoOrigen;
    fabricadasTotal += fabOrig;
    faltanRestantes = Math.max(0, faltanRestantes - fabOrig);
  }

  return {
    estado,
    movimientos,
    movsAConfNivel,
    recetasAplicadas,
    confeccionado,
    consumosDetalle,
    consumidoOrigen: consumidoOrigenTotal,
    fabricadas: fabricadasTotal
  };
}

/**
 * Resuelve la fabricación (o cobertura de deuda) de `(destArt, destEnv)` usando su receta vigente,
 * soportando FIJO, PREGUNTAR (ambos automáticos), *NO_CONTROLADO*, EQUIVALENTE y cascada (máx 3 niveles).
 * Nunca crea PENDIENTE_ORIGEN ni DEUDA: devuelve lo que consiguió fabricar/cubrir.
 * @private
 */
function _resolverDesdeRecetaMotor_(estadoInicial, destArt, destEnv, faltan, nivel, visitadas, params) {
  const vacio = {
    estado: estadoInicial,
    movimientos: [],
    recetasAplicadas: [],
    confeccionado: [],
    fabricadas: 0,
    cubiertas: 0,
    sobra: 0,
    noControlado: false
  };
  if (faltan <= 0 || nivel > params.maxNiveles) return vacio;

  const ctx = params.ctx;
  const fechaPrincipal = params.fechaReceta || params.fechaLinea;
  let receta = _obtenerRecetaMotor_(destArt, destEnv, fechaPrincipal, ctx);
  if (!receta && params.fechaRecetaFallback && params.fechaRecetaFallback !== fechaPrincipal) {
    receta = _obtenerRecetaMotor_(destArt, destEnv, params.fechaRecetaFallback, ctx);
  }
  if (!receta) return vacio;

  const modo = String(receta.modo || '').trim().toUpperCase();
  const esSaldarTop = Boolean(params.modoSaldarDeuda && nivel === 1);

  // Caso 1: Origen no controlado (*NO_CONTROLADO*)
  if (_esOrigenNoControladoMotor_(receta)) {
    const textoNC = `${faltan} ${destArt} ${destEnv} ← origen no controlado`;
    if (esSaldarTop) {
      return {
        estado: estadoInicial,
        movimientos: [],
        recetasAplicadas: [{
          tipo: 'NO_CONTROLADO',
          id_receta: receta.id_receta,
          destino_articulo: destArt,
          destino_envase: destEnv,
          cajas: faltan,
          texto: textoNC
        }],
        confeccionado: [],
        fabricadas: faltan,
        cubiertas: faltan,
        sobra: 0,
        noControlado: true
      };
    }

    const seqConf = params.nextSeq();
    const movConf = {
      id_movimiento: _nuevoIdMotor_('MOV', seqConf, ctx),
      fecha_hora: params.ahora,
      tipo_movimiento: 'AJUSTE',
      id_documento_ref: params.docId,
      documento_ref: params.docRef,
      codigo_articulo: destArt,
      codigo_envase: destEnv,
      cajas: faltan,
      signo: 1,
      partida_origen: _partidaConfeccionMotor_(params.fechaLinea),
      motivo_ajuste: 'CONFECCION',
      usuario: params.usuario,
      observaciones: `CONFECCION ${params.docRef} L${params.numLinea} (ORIGEN_NO_CONTROLADO)`,
      estado: 'CONFIRMADO',
      fecha_negocio: params.fechaLinea,
      entidad_nombre: '',
      secuencia: '',
      origen_dato: params.origenDato,
      kg_informativo: '',
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: _nuevoIdMotor_('CAPA', seqConf, ctx)
    };
    const resConf = _aplicarMovMotor_(estadoInicial, movConf, ctx);
    if (!resConf.ok) {
      throw new Error(`Error inesperado al confeccionar origen no controlado en ${params.docRef} L${params.numLinea}: ${resConf.error}`);
    }
    return {
      estado: resConf.estado,
      movimientos: [movConf],
      recetasAplicadas: [{
        tipo: 'NO_CONTROLADO',
        id_receta: receta.id_receta,
        destino_articulo: destArt,
        destino_envase: destEnv,
        cajas: faltan,
        rendimiento: Number(receta.rendimiento || 1),
        texto: textoNC
      }],
      confeccionado: [{
        articulo: destArt,
        envase: destEnv,
        cajas: faltan,
        serie: params.serie || '',
        numero: params.numero || '',
        linea: params.numLinea
      }],
      fabricadas: faltan,
      cubiertas: faltan,
      sobra: 0,
      noControlado: true
    };
  }

  // Caso 2: EQUIVALENTE en cascada o al saldar deudas (el caso EQUIVALENTE en venta directa lo maneja resolverSalida_)
  if (modo === 'EQUIVALENTE') {
    const origEq = Array.isArray(receta.origenes) && receta.origenes[0] ? receta.origenes[0] : null;
    if (!origEq || !origEq.envase) return vacio;
    const origArt = _normMotor_(origEq.articulo || destArt);
    const origEnv = _normMotor_(origEq.envase);
    if (!origArt || !origEnv) return vacio;

    const claveOrig = `${origArt}|${origEnv}`;
    let estado = estadoInicial;
    const movimientos = [];
    const recetasAplicadas = [];
    const confeccionado = [];

    let dispOrig = Math.max(0, Number((estado.stock && estado.stock[claveOrig]) || 0));
    if (dispOrig < faltan && nivel < params.maxNiveles && !visitadas.has(claveOrig)) {
      const recetaOrig = _obtenerRecetaMotor_(origArt, origEnv, params.fechaReceta || params.fechaLinea, ctx);
      if (recetaOrig) {
        const nextVisitadas = new Set(visitadas);
        nextVisitadas.add(claveOrig);
        const resCasc = _resolverDesdeRecetaMotor_(
          estado,
          origArt,
          origEnv,
          faltan - dispOrig,
          nivel + 1,
          nextVisitadas,
          Object.assign({}, params, { modoSaldarDeuda: false })
        );
        if (resCasc.fabricadas > 0) {
          estado = resCasc.estado;
          for (let k = 0; k < resCasc.movimientos.length; k++) movimientos.push(resCasc.movimientos[k]);
          for (let k = 0; k < resCasc.recetasAplicadas.length; k++) recetasAplicadas.push(resCasc.recetasAplicadas[k]);
          for (let k = 0; k < resCasc.confeccionado.length; k++) confeccionado.push(resCasc.confeccionado[k]);
          dispOrig = Math.max(0, Number((estado.stock && estado.stock[claveOrig]) || 0));
        }
      }
    }

    const tomar = Math.min(faltan, dispOrig);
    if (tomar <= 0) return vacio;

    const seqOrig = params.nextSeq();
    const movOrig = {
      id_movimiento: _nuevoIdMotor_('MOV', seqOrig, ctx),
      fecha_hora: params.ahora,
      tipo_movimiento: 'AJUSTE',
      id_documento_ref: params.docId,
      documento_ref: params.docRef,
      codigo_articulo: origArt,
      codigo_envase: origEnv,
      cajas: tomar,
      signo: -1,
      partida_origen: '',
      motivo_ajuste: 'A_CONFECCION',
      usuario: params.usuario,
      observaciones: `RECETA:${receta.id_receta};DOC:${params.docRef};LINEA:${params.numLinea};DESTINO:${destArt}|${destEnv};CONFECCION:${tomar}`,
      estado: 'CONFIRMADO',
      fecha_negocio: params.fechaLinea,
      entidad_nombre: '',
      secuencia: '',
      origen_dato: params.origenDato,
      kg_informativo: '',
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: ''
    };
    const resOrig = _aplicarMovMotor_(estado, movOrig, ctx);
    if (!resOrig.ok) {
      throw new Error(`Error inesperado al descontar equivalente ${origArt}|${origEnv}: ${resOrig.error}`);
    }
    estado = resOrig.estado;
    movimientos.push(movOrig);

    if (!esSaldarTop) {
      const seqConf = params.nextSeq();
      const movConf = {
        id_movimiento: _nuevoIdMotor_('MOV', seqConf, ctx),
        fecha_hora: params.ahora,
        tipo_movimiento: 'AJUSTE',
        id_documento_ref: params.docId,
        documento_ref: params.docRef,
        codigo_articulo: destArt,
        codigo_envase: destEnv,
        cajas: tomar,
        signo: 1,
        partida_origen: _partidaConfeccionMotor_(params.fechaLinea),
        motivo_ajuste: 'CONFECCION',
        usuario: params.usuario,
        observaciones: `CONFECCION ${params.docRef} L${params.numLinea}`,
        estado: 'CONFIRMADO',
        fecha_negocio: params.fechaLinea,
        entidad_nombre: '',
        secuencia: '',
        origen_dato: params.origenDato,
        kg_informativo: '',
        id_movimiento_ref: '',
        id_capa_objetivo: '',
        id_capa_creada: _nuevoIdMotor_('CAPA', seqConf, ctx)
      };
      const resConf = _aplicarMovMotor_(estado, movConf, ctx);
      if (!resConf.ok) {
        throw new Error(`Error inesperado al confeccionar equivalente ${destArt}|${destEnv}: ${resConf.error}`);
      }
      estado = resConf.estado;
      movimientos.push(movConf);
      confeccionado.push({
        articulo: destArt,
        envase: destEnv,
        cajas: tomar,
        serie: params.serie || '',
        numero: params.numero || '',
        linea: params.numLinea
      });
    }

    const textoEq = `${tomar} ${_nombreLegibleMotor_(destArt, ctx)} facturadas en ${_nombreLegibleMotor_(destEnv, ctx)} → descontadas de ${_nombreLegibleMotor_(origEnv, ctx)}`;
    recetasAplicadas.push({
      tipo: 'EQUIVALENTE',
      id_receta: receta.id_receta,
      destino_articulo: destArt,
      destino_envase: destEnv,
      origen_articulo: origArt,
      origen_envase: origEnv,
      cajas: tomar,
      texto: textoEq
    });

    return {
      estado,
      movimientos,
      recetasAplicadas,
      confeccionado,
      fabricadas: tomar,
      cubiertas: tomar,
      sobra: 0,
      noControlado: false
    };
  }

  // Caso 3: FIJO y PREGUNTAR (ambos automáticos)
  if (modo !== 'FIJO' && modo !== 'PREGUNTAR') return vacio;

  const rendimiento = Number(receta.rendimiento || 1) > 0 ? Number(receta.rendimiento || 1) : 1;
  const origenesLista = Array.isArray(receta.origenes) ? receta.origenes : [];
  const tieneRendimientoPorOrigen = origenesLista.some(o => (
    o && o.rendimiento !== undefined && o.rendimiento !== null && String(o.rendimiento).trim() !== '' && Number(o.rendimiento) > 0
  ));

  let consumoRes;
  let fabricadas;
  if (tieneRendimientoPorOrigen) {
    consumoRes = _consumirOrigenesPorRendimientoMotor_(
      estadoInicial,
      receta,
      destArt,
      destEnv,
      faltan,
      nivel,
      visitadas,
      params
    );
    fabricadas = consumoRes.fabricadas;
    if (consumoRes.consumidoOrigen <= 0 || fabricadas <= 0) {
      return vacio;
    }
  } else {
    const necesariasOrigen = _calcularNecesariasOrigenMotor_(faltan, rendimiento);
    consumoRes = _consumirOrigenesConCascadaMotor_(
      estadoInicial,
      receta,
      destArt,
      destEnv,
      necesariasOrigen,
      nivel,
      visitadas,
      params
    );
    fabricadas = _calcularFabricadasMotor_(consumoRes.consumidoOrigen, rendimiento);
    if (consumoRes.consumidoOrigen <= 0 || fabricadas <= 0) {
      return vacio;
    }

    // Protección cuando rendimiento < 1: no gastar cajas de origen que no alcancen a producir una caja entera más
    if (rendimiento < 1) {
      const consumoUtil = Math.min(consumoRes.consumidoOrigen, _calcularNecesariasOrigenMotor_(fabricadas, rendimiento));
      if (consumoUtil < consumoRes.consumidoOrigen) {
        consumoRes = _consumirOrigenesConCascadaMotor_(
          estadoInicial,
          receta,
          destArt,
          destEnv,
          consumoUtil,
          nivel,
          visitadas,
          params
        );
        fabricadas = _calcularFabricadasMotor_(consumoRes.consumidoOrigen, rendimiento);
        if (fabricadas <= 0) return vacio;
      }
    }
  }

  let estado = consumoRes.estado;
  const movimientos = consumoRes.movimientos.slice();
  const recetasAplicadas = consumoRes.recetasAplicadas.slice();
  const confeccionado = consumoRes.confeccionado.slice();

  // Rellenar observaciones exactas (formato T-055 / DescuadreService) en los A_CONFECCION de este nivel
  const obsReceta = `RECETA:${receta.id_receta};DOC:${params.docRef};LINEA:${params.numLinea};DESTINO:${destArt}|${destEnv};CONFECCION:${fabricadas}`;
  for (let i = 0; i < consumoRes.movsAConfNivel.length; i++) {
    consumoRes.movsAConfNivel[i].observaciones = obsReceta;
  }

  const cubiertas = Math.min(faltan, fabricadas);
  const sobra = Math.max(0, fabricadas - faltan);

  // En venta/cascada se fabrican TODAS (`fabricadas`). Al saldar deuda el destino ya tenía PENDIENTE_ORIGEN,
  // así que solo se añade a stock el sobrante por redondeo (`sobra > 0`).
  const cajasACrearDestino = esSaldarTop ? sobra : fabricadas;
  if (cajasACrearDestino > 0) {
    const seqConf = params.nextSeq();
    const movConf = {
      id_movimiento: _nuevoIdMotor_('MOV', seqConf, ctx),
      fecha_hora: params.ahora,
      tipo_movimiento: 'AJUSTE',
      id_documento_ref: params.docId,
      documento_ref: params.docRef,
      codigo_articulo: destArt,
      codigo_envase: destEnv,
      cajas: cajasACrearDestino,
      signo: 1,
      partida_origen: _partidaConfeccionMotor_(params.fechaLinea),
      motivo_ajuste: 'CONFECCION',
      usuario: params.usuario,
      observaciones: `CONFECCION ${params.docRef} L${params.numLinea}`,
      estado: 'CONFIRMADO',
      fecha_negocio: params.fechaLinea,
      entidad_nombre: '',
      secuencia: '',
      origen_dato: params.origenDato,
      kg_informativo: '',
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: _nuevoIdMotor_('CAPA', seqConf, ctx)
    };
    const resConf = _aplicarMovMotor_(estado, movConf, ctx);
    if (!resConf.ok) {
      throw new Error(`Error inesperado al confeccionar ${destArt}|${destEnv} en ${params.docRef} L${params.numLinea}: ${resConf.error}`);
    }
    estado = resConf.estado;
    movimientos.push(movConf);
    confeccionado.push({
      articulo: destArt,
      envase: destEnv,
      cajas: cajasACrearDestino,
      serie: params.serie || '',
      numero: params.numero || '',
      linea: params.numLinea
    });
  }

  const origTxt = consumoRes.consumosDetalle
    .map(c => `${c.cajas} ${_nombreLegibleMotor_(c.articulo, ctx)}`)
    .join(' + ');
  const esDisponibilidad = !tieneRendimientoPorOrigen
    && String((receta && receta.reparto) || '').trim().toUpperCase() === 'DISPONIBILIDAD';
  const textoRec = esDisponibilidad
    ? _formatearTextoRepartoDisponibilidadMotor_(
      destArt,
      fabricadas,
      rendimiento,
      consumoRes.stockDirectoInicial,
      consumoRes.consumosDetalle,
      ctx
    )
    : `${fabricadas} ${_nombreLegibleMotor_(destArt, ctx)} ← ${origTxt} (receta, rendimiento ${_formatearRendimientoMotor_(rendimiento)})`;
  recetasAplicadas.push({
    tipo: modo,
    id_receta: receta.id_receta,
    destino_articulo: destArt,
    destino_envase: destEnv,
    cajas: fabricadas,
    cubiertas,
    sobra,
    origenes: consumoRes.consumosDetalle,
    rendimiento,
    texto: textoRec
  });

  return {
    estado,
    movimientos,
    recetasAplicadas,
    confeccionado,
    fabricadas,
    cubiertas,
    sobra,
    noControlado: false
  };
}

/**
 * Resuelve una línea de SALIDA sobre el estado en memoria de forma 100% pura (T-062).
 *
 * Cadena de deducción:
 * 1. Stock propio FIFO.
 * 2. Receta vigente del destino (EQUIVALENTE, FIJO, PREGUNTAR — los dos últimos automáticos; *NO_CONTROLADO*).
 * 3. Cascada hasta 3 niveles sin ciclos.
 * 4. Deuda (`PENDIENTE_ORIGEN` + fila `DEUDA` en CONFECCIONES_PENDIENTES) por lo que falte.
 *
 * Toda venta se aplica siempre: nunca devuelve STOCK_INSUFICIENTE.
 *
 * @param {Object} estadoInicial
 * @param {Object} linea
 * @param {Object} [contexto={}]
 * @returns {{ estado: Object, movimientos: Array<Object>, deudas: Array<Object>, recetasAplicadas: Array<Object>, texto: string, confeccionado: Array<Object> }}
 */
function resolverSalida_(estadoInicial, linea, contexto = {}) {
  const ctx = contexto || {};
  let seqInterno = 0;
  const nextSeq = typeof ctx.nextSeq === 'function' ? ctx.nextSeq : (() => ++seqInterno);
  const simulado = Boolean(ctx.simulado);
  const ahora = ctx.ahora !== undefined ? String(ctx.ahora) : (simulado ? '' : new Date().toISOString());
  const usuario = String(ctx.usuario || 'SISTEMA').trim() || 'SISTEMA';
  const origenDato = String(ctx.origen_dato || ctx.origenDato || (linea && linea.origenDato) || 'CSV').trim() || 'CSV';
  const maxNiveles = Number(ctx.maxNiveles) > 0 ? Number(ctx.maxNiveles) : MAX_NIVELES_CASCADA_MOTOR_;

  const serie = String(ctx.serie !== undefined ? ctx.serie : (linea && linea.serie || '')).trim();
  const numero = String(ctx.numero !== undefined ? ctx.numero : (linea && linea.numero || '')).trim();
  const docRef = String(ctx.documento_ref || (serie || numero ? `${serie}/${numero}` : '')).trim();
  const docId = String(ctx.docId || (simulado ? 'SIM-DOC' : 'DOC')).trim();
  const numLinea = (linea && linea.linea !== undefined && linea.linea !== null && String(linea.linea).trim() !== '')
    ? String(linea.linea).trim()
    : String(ctx.numLinea || '1');
  const fechaLinea = _normalizarFechaMotor_((linea && (linea.fecha || linea.fecha_negocio)) || ctx.fecha || '');
  const entidad = String((linea && linea.entidad) || ctx.entidad || '').trim();
  const partida = String((linea && linea.partida) || '').trim();
  const cajas = Math.abs(Number(linea && linea.cajas));
  const kgLinea = (linea && linea.kg !== undefined && linea.kg !== null && linea.kg !== '')
    ? Number(linea.kg)
    : '';

  if (!Number.isInteger(cajas) || cajas <= 0) {
    throw new Error(`Cantidad de cajas inválida en resolverSalida_: ${linea && linea.cajas}`);
  }

  const destArt = _normMotor_(linea && (linea.articulo !== undefined ? linea.articulo : linea.codigo_articulo));
  const destEnv = _normMotor_(linea && (linea.envase !== undefined ? linea.envase : linea.codigo_envase));
  if (!destArt || !destEnv) {
    throw new Error('resolverSalida_ requiere artículo y envase válidos.');
  }
  const claveDest = `${destArt}|${destEnv}`;

  let estado = estadoInicial;
  const movimientos = [];
  const deudas = [];
  const recetasAplicadas = [];
  const confeccionado = [];

  const stockPropio = Math.max(0, Number((estado && estado.stock && estado.stock[claveDest]) || 0));
  const faltan = Math.max(0, cajas - stockPropio);

  const crearMovSalida = (art, env, cant, kg, observaciones = '') => {
    const seqSal = nextSeq();
    const movSal = {
      id_movimiento: _nuevoIdMotor_('MOV', seqSal, ctx),
      fecha_hora: ahora,
      tipo_movimiento: 'SALIDA',
      id_documento_ref: docId,
      documento_ref: docRef,
      codigo_articulo: art,
      codigo_envase: env,
      cajas: cant,
      signo: -1,
      partida_origen: partida,
      motivo_ajuste: '',
      usuario,
      observaciones,
      estado: 'CONFIRMADO',
      fecha_negocio: fechaLinea,
      entidad_nombre: entidad,
      secuencia: '',
      origen_dato: origenDato,
      kg_informativo: kg,
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: ''
    };
    const resSal = _aplicarMovMotor_(estado, movSal, ctx);
    if (!resSal.ok) {
      throw new Error(`Error inesperado al aplicar salida ${art}|${env} (${cant}) en ${docRef} L${numLinea}: ${resSal.error}`);
    }
    estado = resSal.estado;
    movimientos.push(movSal);
    return movSal;
  };

  const crearPendienteOrigenYDeuda = (cantDeuda, recetaOpt) => {
    if (cantDeuda <= 0) return;
    const seqPo = nextSeq();
    const movPo = {
      id_movimiento: _nuevoIdMotor_('MOV', seqPo, ctx),
      fecha_hora: ahora,
      tipo_movimiento: 'AJUSTE',
      id_documento_ref: docId,
      documento_ref: docRef,
      codigo_articulo: destArt,
      codigo_envase: destEnv,
      cajas: cantDeuda,
      signo: 1,
      partida_origen: _partidaConfeccionMotor_(fechaLinea),
      motivo_ajuste: 'PENDIENTE_ORIGEN',
      usuario,
      observaciones: `PENDIENTE_ORIGEN ${docRef} L${numLinea}`,
      estado: 'CONFIRMADO',
      fecha_negocio: fechaLinea,
      entidad_nombre: '',
      secuencia: '',
      origen_dato: origenDato,
      kg_informativo: '',
      id_movimiento_ref: '',
      id_capa_objetivo: '',
      id_capa_creada: _nuevoIdMotor_('CAPA', seqPo, ctx)
    };
    const resPo = _aplicarMovMotor_(estado, movPo, ctx);
    if (!resPo.ok) {
      throw new Error(`Error inesperado al crear PENDIENTE_ORIGEN en ${docRef} L${numLinea}: ${resPo.error}`);
    }
    estado = resPo.estado;
    movimientos.push(movPo);

    const seqDeuda = nextSeq();
    deudas.push({
      id: _nuevoIdMotor_('CPEND', seqDeuda, ctx),
      fecha: fechaLinea,
      destino_articulo: destArt,
      destino_envase: destEnv,
      cajas: cantDeuda,
      id_receta: (recetaOpt && recetaOpt.id_receta) ? String(recetaOpt.id_receta) : '',
      documento_ref: docRef,
      candidatos: JSON.stringify(recetaOpt && Array.isArray(recetaOpt.origenes) ? recetaOpt.origenes : []),
      estado: 'DEUDA',
      resuelta_por: '',
      resuelta_en: '',
      ids_movimientos: '',
      nota: `LINEA:${numLinea}`
    });
    recetasAplicadas.push({
      tipo: 'DEUDA',
      id_receta: (recetaOpt && recetaOpt.id_receta) ? String(recetaOpt.id_receta) : '',
      destino_articulo: destArt,
      destino_envase: destEnv,
      cajas: cantDeuda,
      texto: `${cantDeuda} ${_nombreLegibleMotor_(destArt, ctx)} sin origen: queda como deuda`
    });
  };

  // Paso 1 suficiente: hay stock propio para cubrir toda la venta
  if (faltan === 0) {
    crearMovSalida(destArt, destEnv, cajas, kgLinea, '');
    return {
      estado,
      movimientos,
      deudas,
      recetasAplicadas,
      confeccionado,
      texto: ''
    };
  }

  // Paso 2 y 3: comprobar receta vigente del destino
  const receta = _obtenerRecetaMotor_(destArt, destEnv, fechaLinea, ctx);
  const modo = receta ? String(receta.modo || '').trim().toUpperCase() : '';
  const paramsComunes = {
    ctx,
    nextSeq,
    fechaLinea,
    fechaReceta: fechaLinea,
    docId,
    docRef,
    serie,
    numero,
    numLinea,
    ahora,
    usuario,
    simulado,
    origenDato,
    maxNiveles,
    modoSaldarDeuda: false
  };

  // Caso EQUIVALENTE: consume stock propio + lo que haya del envase equivalente (con cascada si el equivalente tiene receta); lo que falte -> deuda
  if (receta && modo === 'EQUIVALENTE') {
    const origEq = Array.isArray(receta.origenes) && receta.origenes[0] ? receta.origenes[0] : null;
    const origArt = origEq ? _normMotor_(origEq.articulo || destArt) : '';
    const origEnv = origEq ? _normMotor_(origEq.envase) : '';

    let kgRestante = kgLinea;
    const asignarKg = (cant, esUltimoTramo) => {
      if (kgLinea === '' || cajas <= 0) return '';
      if (esUltimoTramo) return Math.round(kgRestante * 1000) / 1000;
      const parte = Math.round((kgLinea * cant / cajas) * 1000) / 1000;
      kgRestante = Math.max(0, kgRestante - parte);
      return parte;
    };

    if (stockPropio > 0) {
      crearMovSalida(destArt, destEnv, stockPropio, asignarKg(stockPropio, false), '');
    }

    let tomarEq = 0;
    if (origArt && origEnv) {
      const claveOrig = `${origArt}|${origEnv}`;
      let dispOrig = Math.max(0, Number((estado.stock && estado.stock[claveOrig]) || 0));

      // Si el envase equivalente no cubre todo y tiene receta propia, aplicar cascada (nivel 2)
      if (dispOrig < faltan && maxNiveles >= 2 && claveOrig !== claveDest) {
        const recetaOrig = _obtenerRecetaMotor_(origArt, origEnv, fechaLinea, ctx);
        if (recetaOrig) {
          const visitadas = new Set([claveDest, claveOrig]);
          const resCasc = _resolverDesdeRecetaMotor_(
            estado,
            origArt,
            origEnv,
            faltan - dispOrig,
            2,
            visitadas,
            paramsComunes
          );
          if (resCasc.fabricadas > 0) {
            estado = resCasc.estado;
            for (let k = 0; k < resCasc.movimientos.length; k++) movimientos.push(resCasc.movimientos[k]);
            for (let k = 0; k < resCasc.recetasAplicadas.length; k++) recetasAplicadas.push(resCasc.recetasAplicadas[k]);
            for (let k = 0; k < resCasc.confeccionado.length; k++) confeccionado.push(resCasc.confeccionado[k]);
            dispOrig = Math.max(0, Number((estado.stock && estado.stock[claveOrig]) || 0));
          }
        }
      }

      tomarEq = Math.min(faltan, dispOrig);
      const sinCubrirDespuesEq = faltan - tomarEq;
      if (tomarEq > 0) {
        crearMovSalida(
          origArt,
          origEnv,
          tomarEq,
          asignarKg(tomarEq, sinCubrirDespuesEq === 0),
          `FACTURADO_COMO:${destEnv}`
        );
        const textoEq = `${tomarEq} ${_nombreLegibleMotor_(destArt, ctx)} facturadas en ${_nombreLegibleMotor_(destEnv, ctx)} → descontadas de ${_nombreLegibleMotor_(origEnv, ctx)}`;
        recetasAplicadas.push({
          tipo: 'EQUIVALENTE',
          id_receta: receta.id_receta,
          destino_articulo: destArt,
          destino_envase: destEnv,
          origen_articulo: origArt,
          origen_envase: origEnv,
          cajas: tomarEq,
          texto: textoEq
        });
      }
    }

    const sinCubrir = faltan - tomarEq;
    if (sinCubrir > 0) {
      crearPendienteOrigenYDeuda(sinCubrir, receta);
      crearMovSalida(destArt, destEnv, sinCubrir, asignarKg(sinCubrir, true), '');
    }

    return {
      estado,
      movimientos,
      deudas,
      recetasAplicadas,
      confeccionado,
      texto: recetasAplicadas.map(r => r.texto).filter(Boolean).join(' · ')
    };
  }

  // Caso FIJO o PREGUNTAR (ambos automáticos) o *NO_CONTROLADO*
  let sinCubrir = faltan;
  if (receta && (modo === 'FIJO' || modo === 'PREGUNTAR')) {
    const resRec = _resolverDesdeRecetaMotor_(
      estado,
      destArt,
      destEnv,
      faltan,
      1,
      new Set([claveDest]),
      paramsComunes
    );
    if (resRec.fabricadas > 0) {
      estado = resRec.estado;
      for (let k = 0; k < resRec.movimientos.length; k++) movimientos.push(resRec.movimientos[k]);
      for (let k = 0; k < resRec.recetasAplicadas.length; k++) recetasAplicadas.push(resRec.recetasAplicadas[k]);
      for (let k = 0; k < resRec.confeccionado.length; k++) confeccionado.push(resRec.confeccionado[k]);
      sinCubrir = Math.max(0, faltan - resRec.fabricadas);
    }
  }

  // Paso 4: deuda por lo que quede sin cubrir (con o sin receta)
  if (sinCubrir > 0) {
    crearPendienteOrigenYDeuda(sinCubrir, receta);
  }

  // Aplicar la venta completa del destino
  crearMovSalida(destArt, destEnv, cajas, kgLinea, '');

  return {
    estado,
    movimientos,
    deudas,
    recetasAplicadas,
    confeccionado,
    texto: recetasAplicadas.map(r => r.texto).filter(Boolean).join(' · ')
  };
}

/**
 * Recorre las deudas abiertas (`estado === 'DEUDA'`) por fecha y orden de alta y las salda
 * usando la misma cadena de deducción (paso 1 stock propio del destino -> receta -> cascada).
 * Función 100% pura: no muta `estado` ni `deudas`.
 *
 * @param {Object} estadoInicial
 * @param {Array<Object>} deudasIniciales
 * @param {Object} [contexto={}]
 * @returns {{
 *   estado: Object,
 *   deudas: Array<Object>,
 *   movimientos: Array<Object>,
 *   saldadas: number,
 *   parciales: number,
 *   cajasSaldadas: number,
 *   huboCambiosDeudas: boolean
 * }}
 */
function saldarDeudas_(estadoInicial, deudasIniciales, contexto = {}) {
  const ctx = contexto || {};
  let seqInterno = 0;
  const nextSeq = typeof ctx.nextSeq === 'function' ? ctx.nextSeq : (() => ++seqInterno);
  const simulado = Boolean(ctx.simulado);
  const ahora = ctx.ahora !== undefined ? String(ctx.ahora) : (simulado ? '' : new Date().toISOString());
  const usuario = String(ctx.usuario || 'SISTEMA').trim() || 'SISTEMA';
  const origenDato = String(ctx.origen_dato || ctx.origenDato || 'CSV').trim() || 'CSV';
  const maxNiveles = Number(ctx.maxNiveles) > 0 ? Number(ctx.maxNiveles) : MAX_NIVELES_CASCADA_MOTOR_;
  const desde = _normalizarFechaMotor_(ctx.desde || '');
  const hasta = _normalizarFechaMotor_(ctx.hasta || '');

  const deudas = (Array.isArray(deudasIniciales) ? deudasIniciales : []).map(d => Object.assign({}, d));
  let estado = estadoInicial;
  const movimientos = [];
  let saldadas = 0;
  let parciales = 0;
  let cajasSaldadas = 0;
  let huboCambiosDeudas = false;

  // Seleccionar índices de filas DEUDA abiertas dentro del rango de fechas y ordenar por fecha ASC y orden de alta
  const indicesElegibles = [];
  for (let i = 0; i < deudas.length; i++) {
    const d = deudas[i];
    if (!d) continue;
    if (String(d.estado || '').trim().toUpperCase() !== 'DEUDA') continue;
    const cajas = Math.abs(Number(d.cajas || 0));
    if (!Number.isFinite(cajas) || cajas <= 0) continue;
    const fechaDeuda = _normalizarFechaMotor_(d.fecha || '');
    if (desde && fechaDeuda && fechaDeuda < desde) continue;
    if (hasta && fechaDeuda && fechaDeuda > hasta) continue;
    indicesElegibles.push({ idx: i, fecha: fechaDeuda });
  }

  indicesElegibles.sort((a, b) => {
    if (a.fecha !== b.fecha) return a.fecha < b.fecha ? -1 : 1;
    return a.idx - b.idx;
  });

  for (let k = 0; k < indicesElegibles.length; k++) {
    const deuda = deudas[indicesElegibles[k].idx];
    const destArt = _normMotor_(deuda.destino_articulo);
    const destEnv = _normMotor_(deuda.destino_envase);
    if (!destArt || !destEnv) continue;

    const claveDest = `${destArt}|${destEnv}`;
    const cajasDeuda = Math.abs(Number(deuda.cajas || 0));
    let restante = cajasDeuda;
    const movsDeuda = [];
    const fechaDeuda = _normalizarFechaMotor_(deuda.fecha || '');
    const fechaMov = _normalizarFechaMotor_(ctx.fecha || '') || fechaDeuda;
    const docRef = String(deuda.documento_ref || '').trim();
    const numLinea = _extraerLineaDeNotaMotor_(deuda.nota);
    const deudaId = String(deuda.id || '').trim();
    let resueltaPorNoControlado = false;

    // Paso 1: Stock propio del destino -> AJUSTE - con motivo SALDO_DEUDA
    const dispPropio = Math.max(0, Number((estado && estado.stock && estado.stock[claveDest]) || 0));
    const tomarPropio = Math.min(restante, dispPropio);
    if (tomarPropio > 0) {
      const seqSaldo = nextSeq();
      const movSaldo = {
        id_movimiento: _nuevoIdMotor_('MOV', seqSaldo, ctx),
        fecha_hora: ahora,
        tipo_movimiento: 'AJUSTE',
        id_documento_ref: deudaId ? `DEUDA:${deudaId}` : docRef,
        documento_ref: docRef,
        codigo_articulo: destArt,
        codigo_envase: destEnv,
        cajas: tomarPropio,
        signo: -1,
        partida_origen: '',
        motivo_ajuste: 'SALDO_DEUDA',
        usuario,
        observaciones: `DEUDA:${deudaId};DOC:${docRef};LINEA:${numLinea}`,
        estado: 'CONFIRMADO',
        fecha_negocio: fechaMov,
        entidad_nombre: '',
        secuencia: '',
        origen_dato: origenDato,
        kg_informativo: '',
        id_movimiento_ref: '',
        id_capa_objetivo: '',
        id_capa_creada: ''
      };
      const resSaldo = _aplicarMovMotor_(estado, movSaldo, ctx);
      if (!resSaldo.ok) {
        throw new Error(`Error inesperado al saldar deuda ${deudaId} con stock propio de ${claveDest}: ${resSaldo.error}`);
      }
      estado = resSaldo.estado;
      movsDeuda.push(movSaldo);
      restante -= tomarPropio;
    }

    // Paso 2 y 3: Receta vigente del destino + cascada -> AJUSTE - A_CONFECCION en origen(es)
    if (restante > 0) {
      const resRec = _resolverDesdeRecetaMotor_(
        estado,
        destArt,
        destEnv,
        restante,
        1,
        new Set([claveDest]),
        {
          ctx,
          nextSeq,
          fechaLinea: fechaMov,
          fechaReceta: fechaDeuda || fechaMov,
          fechaRecetaFallback: fechaMov,
          docId: deudaId ? `DEUDA:${deudaId}` : docRef,
          docRef,
          serie: '',
          numero: '',
          numLinea,
          ahora,
          usuario,
          simulado,
          origenDato,
          maxNiveles,
          modoSaldarDeuda: true
        }
      );
      if (resRec.cubiertas > 0) {
        estado = resRec.estado;
        for (let m = 0; m < resRec.movimientos.length; m++) movsDeuda.push(resRec.movimientos[m]);
        restante = Math.max(0, restante - resRec.cubiertas);
        if (resRec.noControlado) resueltaPorNoControlado = true;
      }
    }

    const cubiertasTotal = cajasDeuda - restante;
    if (cubiertasTotal > 0 || resueltaPorNoControlado) {
      const idsPrevios = String(deuda.ids_movimientos || '')
        .split(',')
        .map(s => s.trim())
        .filter(Boolean);
      const idsNuevos = movsDeuda.map(m => String(m.id_movimiento || '').trim()).filter(Boolean);
      deuda.ids_movimientos = idsPrevios.concat(idsNuevos).join(',');

      if (restante === 0) {
        deuda.estado = 'SALDADA';
        deuda.resuelta_por = 'SISTEMA';
        deuda.resuelta_en = ahora;
        saldadas++;
      } else {
        deuda.cajas = restante;
        parciales++;
      }
      cajasSaldadas += cubiertasTotal;
      huboCambiosDeudas = true;
      for (let m = 0; m < movsDeuda.length; m++) movimientos.push(movsDeuda[m]);
    }
  }

  return {
    estado,
    deudas,
    movimientos,
    saldadas,
    parciales,
    cajasSaldadas,
    huboCambiosDeudas
  };
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ORIGEN_NO_CONTROLADO_MOTOR_,
    MAX_NIVELES_CASCADA_MOTOR_,
    origenesDisponiblesEnEstado_,
    _repartirPorDisponibilidadMotor_,
    resolverSalida_,
    saldarDeudas_
  };
}
