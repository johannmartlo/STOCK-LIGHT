/**
 * STOCK-LIGHT — OrdenesAgente.js (T-056b)
 *
 * Preparación, validación por huella y confirmación humana de órdenes del asistente:
 * - prepararCambio      (CAMBIO / reproceso, rol ENCARGADO)
 * - prepararAjuste      (AJUSTE de partida, rol ENCARGADO)
 * - prepararAnular      (ANULAR_AJUSTE o ANULAR_REPROCESO, rol ENCARGADO)
 * - prepararDiaCarga    (DIA_CARGA, solo ADMIN)
 * - confirmarOrden      (solo recibe id_orden; ejecuta exactamente lo guardado)
 * - rechazarOrden       (marca RECHAZADA solo para quien la pidió)
 *
 * Reglas innegociables:
 * - Ninguna preparar_* escribe stock; solo añade una fila PREPARADA en ORDENES_IA.
 * - confirmarOrden comprueba usuario, estado, caducidad (15 min), rol y huella antes
 *   de invocar las funciones de servicio de siempre bajo LockService.
 */

const AGENTE_ORD_MODS_NODE_ = (typeof module !== 'undefined' && module.exports) ? {
  repo: require('../Repository'),
  seguridad: require('../Seguridad'),
  fechas: require('../Fechas'),
  norm: require('../Normalizacion'),
  nombres: require('../NombresLegibles'),
  ids: require('../Ids'),
  reproceso: require('../Reproceso'),
  movement: require('../MovementService'),
  operaciones: require('../OperacionesService'),
  correccion: require('../CorreccionService')
} : null;

const AGENTE_ORDEN_CADUCIDAD_MS_ = 15 * 60 * 1000;
const AGENTE_MOTIVOS_AJUSTE_ORDEN_ = ['DESTRIO', 'RECUENTO', 'ERROR_CARGA', 'OTRO'];

function _ordRelojValido_(reloj) {
  if (typeof reloj === 'function') return reloj;
  if (reloj instanceof Date && !isNaN(reloj.getTime())) return reloj;
  return null;
}

function _ordAhoraDate_(reloj) {
  const valido = _ordRelojValido_(reloj);
  if (!valido) return new Date();
  const val = typeof valido === 'function' ? valido() : valido;
  const d = val instanceof Date ? val : new Date(val);
  return isNaN(d.getTime()) ? new Date() : d;
}

function _ordHoy_(reloj) {
  const valido = _ordRelojValido_(reloj);
  const fn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.fechas ? AGENTE_ORD_MODS_NODE_.fechas.hoyMadrid : null);
  if (fn) return fn(valido || undefined);
  return _ordAhoraDate_(valido).toISOString().slice(0, 10);
}

function _ordNormNombre_(valor) {
  const fn = typeof normalizarNombre === 'function'
    ? normalizarNombre
    : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.norm ? AGENTE_ORD_MODS_NODE_.norm.normalizarNombre : null);
  if (fn) return fn(valor);
  return String(valor === null || valor === undefined ? '' : valor).trim().replace(/\s+/g, ' ').toUpperCase();
}

function _ordSinAcentos_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function _ordLegible_(valor) {
  const fn = typeof nombreLegible_ === 'function'
    ? nombreLegible_
    : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.nombres ? AGENTE_ORD_MODS_NODE_.nombres.nombreLegible_ : null);
  return fn ? fn(valor) : String(valor || '').trim();
}

function _ordDdMm_(iso) {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[3]}/${m[2]}` : String(iso || '');
}

function _ordNuevoId_(prefijo) {
  if (typeof nuevoId === 'function') return nuevoId(prefijo);
  if (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.ids && typeof AGENTE_ORD_MODS_NODE_.ids.nuevoId === 'function') {
    return AGENTE_ORD_MODS_NODE_.ids.nuevoId(prefijo);
  }
  return `${prefijo}-${Math.random().toString(36).slice(2, 10)}`;
}

function _ordSha256_(texto) {
  if (typeof _sha256Hex_ === 'function') return _sha256Hex_(texto);
  if (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.seguridad && typeof AGENTE_ORD_MODS_NODE_.seguridad._sha256Hex_ === 'function') {
    return AGENTE_ORD_MODS_NODE_.seguridad._sha256Hex_(texto);
  }
  if (typeof require !== 'undefined') {
    return require('crypto').createHash('sha256').update(String(texto || ''), 'utf8').digest('hex');
  }
  return String(texto || '');
}

function _ordRolAlcanza_(rolActual, rolMinimo) {
  if (typeof rolAlcanza_ === 'function') return rolAlcanza_(rolActual, rolMinimo);
  if (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.seguridad && typeof AGENTE_ORD_MODS_NODE_.seguridad.rolAlcanza_ === 'function') {
    return AGENTE_ORD_MODS_NODE_.seguridad.rolAlcanza_(rolActual, rolMinimo);
  }
  const mapa = { CONSULTA: 1, ENCARGADO: 2, ADMIN: 3 };
  return (mapa[String(rolActual || '').toUpperCase()] || 0) >= (mapa[String(rolMinimo || '').toUpperCase()] || 99);
}

function _ordFechaIso_(valor) {
  if (valor === undefined || valor === null || valor === '') return '';
  if (typeof valor !== 'string') return '';
  const s = valor.trim();
  const mIso = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (mIso) {
    const dt = new Date(Date.UTC(Number(mIso[1]), Number(mIso[2]) - 1, Number(mIso[3])));
    if (dt.getUTCFullYear() === Number(mIso[1]) && dt.getUTCMonth() + 1 === Number(mIso[2]) && dt.getUTCDate() === Number(mIso[3])) {
      return s;
    }
    return '';
  }
  const mEs = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (mEs) {
    const d = Number(mEs[1]);
    const m = Number(mEs[2]);
    const y = Number(mEs[3]);
    const dt = new Date(Date.UTC(y, m - 1, d));
    if (dt.getUTCFullYear() === y && dt.getUTCMonth() + 1 === m && dt.getUTCDate() === d) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return '';
}

function _ordRolMinimoTipo_(tipo) {
  const t = String(tipo || '').trim().toUpperCase();
  if (t === 'DIA_CARGA') return 'ADMIN';
  return 'ENCARGADO';
}

function _ordPlanificarReproceso_(params, capas) {
  if (typeof planificarReproceso === 'function') return planificarReproceso(params, capas);
  if (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.reproceso && typeof AGENTE_ORD_MODS_NODE_.reproceso.planificarReproceso === 'function') {
    return AGENTE_ORD_MODS_NODE_.reproceso.planificarReproceso(params, capas);
  }
  throw new Error('planificarReproceso no está disponible.');
}

function _ordLockEsValido_(lock) {
  return Boolean(lock && (typeof lock.waitLock === 'function' || typeof lock.tryLock === 'function'));
}

function _ordResolverLock_(lockInyectado) {
  if (lockInyectado !== undefined && lockInyectado !== null) {
    const candidato = typeof lockInyectado.getScriptLock === 'function'
      ? lockInyectado.getScriptLock()
      : lockInyectado;
    if (_ordLockEsValido_(candidato)) return candidato;
  }
  try {
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      const real = LockService.getScriptLock();
      if (_ordLockEsValido_(real)) return real;
    }
  } catch (e) {}
  return null;
}

class OrdenesAgente {
  constructor(options = {}) {
    const opts = options || {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.repo ? AGENTE_ORD_MODS_NODE_.repo.SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass() : null);
    if (!this.repo) {
      throw new Error('SheetsRepository no está disponible en OrdenesAgente.');
    }
    this.lockService = _ordResolverLock_(opts.lockService);
    this.reloj = _ordRelojValido_(opts.reloj !== undefined ? opts.reloj : opts.clock);
    this._movementService = opts.movementService || null;
    this._operacionesService = opts.operacionesService || null;
    this._correccionService = opts.correccionService || null;
  }

  _movement_() {
    if (this._movementService) return this._movementService;
    const Cls = typeof MovementService !== 'undefined'
      ? MovementService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.movement ? AGENTE_ORD_MODS_NODE_.movement.MovementService : null);
    if (!Cls) throw new Error('MovementService no está disponible.');
    this._movementService = new Cls({ repository: this.repo, lockService: this.lockService });
    return this._movementService;
  }

  _operaciones_() {
    if (this._operacionesService) return this._operacionesService;
    const Cls = typeof OperacionesService !== 'undefined'
      ? OperacionesService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.operaciones ? AGENTE_ORD_MODS_NODE_.operaciones.OperacionesService : null);
    if (!Cls) throw new Error('OperacionesService no está disponible.');
    this._operacionesService = new Cls({ repository: this.repo, movementService: this._movement_() });
    return this._operacionesService;
  }

  _correccion_() {
    if (this._correccionService) return this._correccionService;
    const Cls = typeof CorreccionService !== 'undefined'
      ? CorreccionService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.correccion ? AGENTE_ORD_MODS_NODE_.correccion.CorreccionService : null);
    if (!Cls) throw new Error('CorreccionService no está disponible.');
    this._correccionService = new Cls({ repository: this.repo, movementService: this._movement_(), lockService: this.lockService });
    return this._correccionService;
  }

  _conBloqueo_(fn) {
    const lock = _ordResolverLock_(this.lockService);
    if (!lock) return fn();
    let adquirido = false;
    try {
      if (typeof lock.waitLock === 'function') {
        lock.waitLock(30000);
        adquirido = true;
      } else if (typeof lock.tryLock === 'function') {
        adquirido = lock.tryLock(30000);
        if (!adquirido) throw new Error('No se pudo obtener el bloqueo de órdenes.');
      }
      return fn();
    } finally {
      if (adquirido && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  _asegurarHojaOrdenes_() {
    const ss = this.repo.getSpreadsheet();
    if (!ss) return false;
    let sheet = ss.getSheetByName('ORDENES_IA');
    if (sheet) return true;
    const schema = (typeof SCHEMA_DEFINITIONS !== 'undefined' && SCHEMA_DEFINITIONS.ORDENES_IA)
      ? SCHEMA_DEFINITIONS.ORDENES_IA
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.repo && AGENTE_ORD_MODS_NODE_.repo.SCHEMA_DEFINITIONS
        ? AGENTE_ORD_MODS_NODE_.repo.SCHEMA_DEFINITIONS.ORDENES_IA
        : ['id_orden', 'fecha_hora', 'usuario', 'rol', 'tipo', 'parametros', 'resumen', 'huella', 'estado', 'confirmada_en', 'resultado', 'ids_movimientos']);
    sheet = ss.insertSheet('ORDENES_IA');
    sheet.getRange(1, 1, 1, schema.length).setValues([schema]);
    if (typeof sheet.setFrozenRows === 'function') sheet.setFrozenRows(1);
    return true;
  }

  _leerOrdenes_() {
    try {
      const ss = this.repo.getSpreadsheet();
      if (!ss || !ss.getSheetByName('ORDENES_IA')) return [];
      return this.repo.readTable('ORDENES_IA') || [];
    } catch (e) {
      return [];
    }
  }

  _guardarNuevaOrden_(fila) {
    this._conBloqueo_(() => {
      this._asegurarHojaOrdenes_();
      this.repo.appendRecords('ORDENES_IA', [fila]);
    });
  }

  _actualizarOrden_(filas) {
    this._asegurarHojaOrdenes_();
    this.repo.replaceTable('ORDENES_IA', filas);
  }

  _stockActualMapa_() {
    const capas = typeof this.repo.getCapasFifo === 'function' ? (this.repo.getCapasFifo() || []) : [];
    const mapa = new Map();
    for (const c of capas) {
      if (!c) continue;
      if (String(c.estado_capa || 'ACTIVA').trim().toUpperCase() !== 'ACTIVA') continue;
      const rest = Number(c.cajas_restantes || 0);
      if (rest <= 0) continue;
      const clave = `${_ordNormNombre_(c.codigo_articulo)}|${_ordNormNombre_(c.codigo_envase)}`;
      mapa.set(clave, (mapa.get(clave) || 0) + rest);
    }
    return mapa;
  }

  _calcularHuella_(tipo, parametros) {
    const t = String(tipo || '').trim().toUpperCase();
    const p = parametros || {};
    const capas = typeof this.repo.getCapasFifo === 'function' ? (this.repo.getCapasFifo() || []) : [];
    const capasPorId = new Map(capas.map(c => [String(c.id_capa || '').trim(), c]));

    if (t === 'CAMBIO') {
      const origs = (Array.isArray(p.origenes) ? p.origenes : []).map(o => {
        const c = capasPorId.get(String(o.id_capa || '').trim()) || null;
        return {
          id_capa: String(o.id_capa || '').trim(),
          art: c ? _ordNormNombre_(c.codigo_articulo) : '',
          env: c ? _ordNormNombre_(c.codigo_envase) : '',
          rest: c ? Number(c.cajas_restantes || 0) : -1,
          est: c ? String(c.estado_capa || '').trim().toUpperCase() : 'FALTA'
        };
      });
      return _ordSha256_(JSON.stringify({ t, origs }));
    }

    if (t === 'AJUSTE') {
      const idCapa = String(p.id_capa || '').trim();
      const c = capasPorId.get(idCapa) || null;
      return _ordSha256_(JSON.stringify({
        t,
        id_capa: idCapa,
        art: c ? _ordNormNombre_(c.codigo_articulo) : '',
        env: c ? _ordNormNombre_(c.codigo_envase) : '',
        rest: c ? Number(c.cajas_restantes || 0) : -1,
        est: c ? String(c.estado_capa || '').trim().toUpperCase() : 'FALTA'
      }));
    }

    if (t === 'ANULAR_AJUSTE') {
      const idMov = String(p.id || '').trim();
      const movs = typeof this.repo.getMovimientos === 'function' ? (this.repo.getMovimientos() || []) : [];
      const mov = movs.find(m => String(m.id_movimiento || '').trim() === idMov) || null;
      const yaAnul = movs.some(m => String(m.id_movimiento_ref || '').trim() === idMov && (
        String(m.tipo_movimiento || '').toUpperCase() === 'ANULACION'
        || String(m.motivo_ajuste || '').toUpperCase() === 'ANULACION_AJUSTE'
      ));
      const idsCapas = new Set();
      if (mov && mov.id_capa_objetivo) idsCapas.add(String(mov.id_capa_objetivo).trim());
      if (mov && mov.id_capa_creada) idsCapas.add(String(mov.id_capa_creada).trim());
      const consumos = typeof this.repo.getConsumosFifo === 'function' ? (this.repo.getConsumosFifo() || []) : [];
      for (const co of consumos) {
        if (String(co.id_movimiento || '').trim() === idMov && co.id_capa) idsCapas.add(String(co.id_capa).trim());
      }
      const estadoCapas = Array.from(idsCapas).sort().map(idC => {
        const c = capasPorId.get(idC) || null;
        return {
          id_capa: idC,
          rest: c ? Number(c.cajas_restantes || 0) : -1,
          cons: c ? Number(c.cajas_consumidas || 0) : -1,
          est: c ? String(c.estado_capa || '').trim().toUpperCase() : 'FALTA'
        };
      });
      return _ordSha256_(JSON.stringify({
        t,
        id: idMov,
        est: mov ? String(mov.estado || '').trim().toUpperCase() : 'FALTA',
        yaAnul,
        estadoCapas
      }));
    }

    if (t === 'ANULAR_REPROCESO') {
      const idRep = String(p.id || '').trim();
      const reps = typeof this.repo.getReprocesos === 'function' ? (this.repo.getReprocesos() || []) : [];
      const rep = reps.find(r => String(r.id_reproceso || '').trim() === idRep) || null;
      const lineas = typeof this.repo.getReprocesoLineas === 'function' ? (this.repo.getReprocesoLineas(idRep) || []) : [];
      const estadoLineas = lineas.map(l => {
        const c = capasPorId.get(String(l.id_capa || '').trim()) || null;
        return {
          tipo: String(l.tipo || '').toUpperCase(),
          id_capa: String(l.id_capa || '').trim(),
          rest: c ? Number(c.cajas_restantes || 0) : -1,
          cons: c ? Number(c.cajas_consumidas || 0) : -1,
          est: c ? String(c.estado_capa || '').trim().toUpperCase() : 'FALTA'
        };
      });
      return _ordSha256_(JSON.stringify({
        t,
        id: idRep,
        est: rep ? String(rep.estado || '').trim().toUpperCase() : 'FALTA',
        estadoLineas
      }));
    }

    if (t === 'DIA_CARGA') {
      const docs = typeof this.repo.getDocumentos === 'function' ? (this.repo.getDocumentos() || []) : [];
      const doc = docs.find(d => String(d.id_documento || '').trim() === String(p.id_documento || '').trim()) || null;
      return _ordSha256_(JSON.stringify({
        t,
        id_documento: String(p.id_documento || '').trim(),
        serie: doc ? String(doc.serie || '').trim() : '',
        numero: doc ? String(doc.numero || '').trim() : '',
        dia_carga: doc ? String(doc.dia_carga || '').trim() : 'FALTA',
        estado: doc ? String(doc.estado_proceso || '').trim() : 'FALTA'
      }));
    }

    return _ordSha256_(JSON.stringify({ t, p }));
  }

  _guardarYDevolverTarjeta_(tipo, parametros, resumen, antes, despues, ctx, extra) {
    const ahora = _ordAhoraDate_(this.reloj);
    const caduca = new Date(ahora.getTime() + AGENTE_ORDEN_CADUCIDAD_MS_);
    const idOrden = _ordNuevoId_('ORD');
    const huella = this._calcularHuella_(tipo, parametros);

    const fila = {
      id_orden: idOrden,
      fecha_hora: ahora.toISOString(),
      usuario: String(ctx.usuario || ''),
      rol: String(ctx.rol || ''),
      tipo,
      parametros: JSON.stringify(parametros),
      resumen,
      huella,
      estado: 'PREPARADA',
      confirmada_en: '',
      resultado: '',
      ids_movimientos: ''
    };
    this._guardarNuevaOrden_(fila);

    const tarjeta = Object.assign({
      id_orden: idOrden,
      tipo,
      resumen,
      antes,
      despues,
      caduca: caduca.toISOString(),
      estado: 'PREPARADA'
    }, extra || {});

    return { ok: true, tarjeta };
  }

  // -------------------------------------------------------------------------
  // 1. preparar_cambio(origen, destinos, ...)
  // -------------------------------------------------------------------------
  prepararCambio(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ENCARGADO')) {
      return { error: 'Tu rol no permite preparar cambios.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const origenIn = p.origen !== undefined ? p.origen : p.origenes;
    const destinosIn = Array.isArray(p.destinos) ? p.destinos : (p.destino ? [p.destino] : []);
    if (!origenIn) {
      return { necesita: 'Indica la partida de origen y cuántas cajas quieres cambiar.', opciones: [] };
    }
    if (destinosIn.length === 0) {
      return { necesita: 'Indica al menos un destino (artículo, envase y cajas).', opciones: [] };
    }

    const capas = typeof this.repo.getCapasFifo === 'function' ? (this.repo.getCapasFifo() || []) : [];
    const capasVivas = capas.filter(c => c && String(c.estado_capa || 'ACTIVA').toUpperCase() === 'ACTIVA' && Number(c.cajas_restantes || 0) > 0);
    const origListaIn = Array.isArray(origenIn) ? origenIn : [origenIn];
    const origenesResueltos = [];

    for (const o of origListaIn) {
      if (!o || typeof o !== 'object') {
        return { error: 'Formato de origen no válido.' };
      }
      const cajas = Number(o.cajas);
      if (!Number.isInteger(cajas) || cajas <= 0) {
        return { necesita: 'Indica un número entero positivo de cajas de origen.', opciones: [] };
      }
      const idCapa = String(o.id_capa || o.idCapa || '').trim();
      if (idCapa) {
        const capa = capasVivas.find(c => String(c.id_capa || '').trim() === idCapa);
        if (!capa) return { error: `No se encontró la partida viva ${idCapa}.` };
        if (cajas > Number(capa.cajas_restantes || 0)) {
          return { error: `La partida ${idCapa} solo tiene ${capa.cajas_restantes} cajas disponibles.` };
        }
        origenesResueltos.push({ id_capa: idCapa, cajas, _capa: capa });
      } else {
        const artTxt = _ordSinAcentos_(o.articulo || o.codigo_articulo || '');
        const envTxt = _ordSinAcentos_(o.envase || o.codigo_envase || '');
        if (!artTxt) {
          return { necesita: 'Indica la partida (id_capa) o el artículo de origen.', opciones: [] };
        }
        const candidatas = capasVivas.filter(c => {
          const okArt = _ordSinAcentos_(`${c.codigo_articulo || ''} ${_ordLegible_(c.codigo_articulo)}`).includes(artTxt);
          const okEnv = !envTxt || _ordSinAcentos_(`${c.codigo_envase || ''} ${_ordLegible_(c.codigo_envase)}`).includes(envTxt);
          return okArt && okEnv;
        });
        if (candidatas.length === 0) {
          return { error: `No hay partidas vivas que coincidan con «${o.articulo || o.codigo_articulo}».` };
        }
        if (candidatas.length > 1) {
          return {
            necesita: 'Hay varias partidas posibles para ese origen. Indica cuál quieres usar.',
            opciones: candidatas.slice(0, 8).map(c => ({
              id_capa: c.id_capa,
              articulo: _ordLegible_(c.codigo_articulo),
              envase: _ordLegible_(c.codigo_envase),
              fecha: _ordDdMm_(c.fecha_capa),
              proveedor: c.proveedor || '',
              cajas_restantes: Number(c.cajas_restantes || 0)
            }))
          };
        }
        const unica = candidatas[0];
        if (cajas > Number(unica.cajas_restantes || 0)) {
          return { error: `La partida ${unica.id_capa} solo tiene ${unica.cajas_restantes} cajas disponibles.` };
        }
        origenesResueltos.push({ id_capa: String(unica.id_capa).trim(), cajas, _capa: unica });
      }
    }

    const destinosNorm = [];
    for (const d of destinosIn) {
      if (!d || typeof d !== 'object') return { error: 'Formato de destino no válido.' };
      const art = _ordNormNombre_(d.articulo !== undefined ? d.articulo : d.codigo_articulo);
      const env = _ordNormNombre_(d.envase !== undefined ? d.envase : d.codigo_envase);
      const cajas = Number(d.cajas);
      if (!art || !env || !Number.isInteger(cajas) || cajas <= 0) {
        return { necesita: 'Cada destino requiere artículo, envase y cajas (entero > 0).', opciones: [] };
      }
      destinosNorm.push({ codigo_articulo: art, codigo_envase: env, cajas });
    }

    const hoy = _ordHoy_(this.reloj);
    const fechaNorm = p.fecha ? _ordFechaIso_(p.fecha) : hoy;
    if (!fechaNorm) return { error: `Fecha no válida: «${p.fecha}».` };
    if (fechaNorm > hoy) return { error: 'La fecha del cambio no puede ser futura.' };

    const totalRetirado = origenesResueltos.reduce((s, o) => s + o.cajas, 0);
    const totalDestinos = destinosNorm.reduce((s, d) => s + d.cajas, 0);
    const destrioCajas = p.destrio !== undefined && p.destrio !== null && p.destrio !== ''
      ? Number(p.destrio)
      : Math.max(0, totalRetirado - totalDestinos);
    if (!Number.isFinite(destrioCajas) || destrioCajas < 0) {
      return { error: 'El destrío debe ser un número mayor o igual que 0.' };
    }

    const parametros = {
      origenes: origenesResueltos.map(o => ({ id_capa: o.id_capa, cajas: o.cajas })),
      destinos: destinosNorm,
      destrio_cajas: destrioCajas,
      fecha: fechaNorm,
      observacion_usuario: String(p.observacion || p.nota || '').trim().slice(0, 200)
    };

    const plan = _ordPlanificarReproceso_(Object.assign({}, parametros, { usuario: ctx.usuario }), capas);
    if (!plan || !plan.ok) {
      return { error: (plan && plan.error) || 'El cambio no supera la validación.' };
    }

    // Misma evaluación que apiEvaluarCambio
    const ops = this._operaciones_();
    const primeraCapa = origenesResueltos[0]._capa;
    const sugerencias = ops.sugerenciasCambio(primeraCapa.codigo_articulo, primeraCapa.codigo_envase) || [];
    const evaluacion = ops.evaluarCambio_(totalRetirado, destinosNorm, sugerencias[0] || null);

    // Calcular antes / después
    const stockMapa = this._stockActualMapa_();
    const deltas = new Map();
    const nombresClave = new Map();
    for (const o of origenesResueltos) {
      const k = `${_ordNormNombre_(o._capa.codigo_articulo)}|${_ordNormNombre_(o._capa.codigo_envase)}`;
      deltas.set(k, (deltas.get(k) || 0) - o.cajas);
      nombresClave.set(k, { articulo: _ordLegible_(o._capa.codigo_articulo), envase: _ordLegible_(o._capa.codigo_envase) });
    }
    for (const d of destinosNorm) {
      const k = `${d.codigo_articulo}|${d.codigo_envase}`;
      deltas.set(k, (deltas.get(k) || 0) + d.cajas);
      nombresClave.set(k, { articulo: _ordLegible_(d.codigo_articulo), envase: _ordLegible_(d.codigo_envase) });
    }

    const antes = [];
    const despues = [];
    for (const [k, delta] of deltas.entries()) {
      const n = nombresClave.get(k);
      const valAntes = Number(stockMapa.get(k) || 0);
      antes.push({ articulo: n.articulo, envase: n.envase, cajas: valAntes });
      despues.push({ articulo: n.articulo, envase: n.envase, cajas: Math.max(0, valAntes + delta) });
    }

    const origTxt = `${_ordLegible_(primeraCapa.codigo_articulo)} (partida ${_ordDdMm_(primeraCapa.fecha_capa)})`;
    const destTxt = destinosNorm.map(d => `${d.cajas} cj ${_ordLegible_(d.codigo_articulo)}`).join(' + ');
    const fechaTxt = fechaNorm === hoy ? 'hoy' : _ordDdMm_(fechaNorm);
    const resumen = `Cambiar ${totalRetirado} cj · ${origTxt} → ${destTxt} · ${fechaTxt}`;

    return this._guardarYDevolverTarjeta_('CAMBIO', parametros, resumen, antes, despues, ctx, { evaluacion });
  }

  // -------------------------------------------------------------------------
  // 2. preparar_ajuste(id_capa, signo, cajas, motivo, nota?, fecha?)
  // -------------------------------------------------------------------------
  prepararAjuste(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ENCARGADO')) {
      return { error: 'Tu rol no permite preparar ajustes.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const signo = Number(p.signo);
    if (signo !== 1 && signo !== -1) {
      return { necesita: 'Indica si el ajuste suma (+1) o resta (-1) cajas.', opciones: [] };
    }
    const cajas = Number(p.cajas);
    if (!Number.isInteger(cajas) || cajas <= 0) {
      return { necesita: 'Indica un número entero de cajas mayor que 0.', opciones: [] };
    }
    const motivo = String(p.motivo || '').trim().toUpperCase();
    if (AGENTE_MOTIVOS_AJUSTE_ORDEN_.indexOf(motivo) < 0) {
      return { necesita: 'Indica el motivo: DESTRIO, RECUENTO, ERROR_CARGA u OTRO.', opciones: AGENTE_MOTIVOS_AJUSTE_ORDEN_ };
    }
    const nota = String(p.nota !== undefined ? p.nota : (p.observaciones || '')).trim().slice(0, 200);
    if (motivo === 'OTRO' && !nota) {
      return { necesita: 'Cuando el motivo es OTRO hace falta una nota explicativa.', opciones: [] };
    }

    const hoy = _ordHoy_(this.reloj);
    const fechaNorm = p.fecha ? _ordFechaIso_(p.fecha) : hoy;
    if (!fechaNorm) return { error: `Fecha no válida: «${p.fecha}».` };
    if (fechaNorm > hoy) return { error: 'La fecha del ajuste no puede ser futura.' };

    const capas = typeof this.repo.getCapasFifo === 'function' ? (this.repo.getCapasFifo() || []) : [];
    let idCapa = String(p.id_capa || p.idCapa || '').trim();
    let capa = idCapa ? capas.find(c => String(c.id_capa || '').trim() === idCapa) : null;

    if (!idCapa) {
      const artTxt = _ordSinAcentos_(p.articulo || '');
      if (!artTxt) {
        return { necesita: 'Indica la partida (id_capa) sobre la que aplicar el ajuste.', opciones: [] };
      }
      const candidatas = capas.filter(c => (
        c && String(c.estado_capa || 'ACTIVA').toUpperCase() === 'ACTIVA'
        && Number(c.cajas_restantes || 0) > 0
        && _ordSinAcentos_(`${c.codigo_articulo || ''} ${_ordLegible_(c.codigo_articulo)}`).includes(artTxt)
      ));
      if (candidatas.length === 0) return { error: `No se encontraron partidas activas para «${p.articulo}».` };
      if (candidatas.length > 1) {
        return {
          necesita: 'Hay varias partidas activas para ese artículo. Indica cuál quieres ajustar.',
          opciones: candidatas.slice(0, 8).map(c => ({
            id_capa: c.id_capa,
            articulo: _ordLegible_(c.codigo_articulo),
            envase: _ordLegible_(c.codigo_envase),
            fecha: _ordDdMm_(c.fecha_capa),
            proveedor: c.proveedor || '',
            cajas_restantes: Number(c.cajas_restantes || 0)
          }))
        };
      }
      capa = candidatas[0];
      idCapa = String(capa.id_capa).trim();
    }

    if (!capa) return { error: `No se encontró la partida ${idCapa}.` };

    const disponibles = Number(capa.cajas_restantes || 0);
    if (signo === -1 && cajas > disponibles) {
      return { error: `No se pueden restar ${cajas} cajas: en la partida ${idCapa} solo quedan ${disponibles}.` };
    }

    const parametros = {
      id_capa: idCapa,
      codigo_articulo: _ordNormNombre_(capa.codigo_articulo),
      codigo_envase: _ordNormNombre_(capa.codigo_envase),
      signo,
      cajas,
      motivo,
      nota,
      fecha: fechaNorm
    };

    const stockMapa = this._stockActualMapa_();
    const clave = `${parametros.codigo_articulo}|${parametros.codigo_envase}`;
    const totalAntes = Number(stockMapa.get(clave) || 0);
    const totalDespues = Math.max(0, totalAntes + (signo * cajas));
    const artLeg = _ordLegible_(capa.codigo_articulo);
    const envLeg = _ordLegible_(capa.codigo_envase);

    const antes = [{ articulo: artLeg, envase: envLeg, cajas: totalAntes, partida_cajas: disponibles }];
    const despues = [{ articulo: artLeg, envase: envLeg, cajas: totalDespues, partida_cajas: Math.max(0, disponibles + (signo * cajas)) }];
    const signoTxt = signo > 0 ? `+${cajas}` : `−${cajas}`;
    const resumen = `Ajuste ${motivo} ${signoTxt} cj · ${artLeg} (partida ${_ordDdMm_(capa.fecha_capa)}) · ${fechaNorm === hoy ? 'hoy' : _ordDdMm_(fechaNorm)}`;

    return this._guardarYDevolverTarjeta_('AJUSTE', parametros, resumen, antes, despues, ctx);
  }

  // -------------------------------------------------------------------------
  // 3. preparar_anular(id, motivo?)
  // -------------------------------------------------------------------------
  prepararAnular(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ENCARGADO')) {
      return { error: 'Tu rol no permite preparar anulaciones.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const id = String(p.id || p.id_movimiento || p.id_reproceso || '').trim();
    if (!id) {
      return { necesita: 'Indica el identificador del ajuste o del cambio que quieres anular.', opciones: [] };
    }

    // 1. Comprobar si corresponde a un reproceso
    const reps = typeof this.repo.getReprocesos === 'function' ? (this.repo.getReprocesos() || []) : [];
    const rep = reps.find(r => String(r.id_reproceso || '').trim() === id);
    if (rep) {
      if (String(rep.estado || '').trim().toUpperCase() === 'ANULADO') {
        return { error: `El cambio ${id} ya está anulado.` };
      }
      const lineas = typeof this.repo.getReprocesoLineas === 'function' ? (this.repo.getReprocesoLineas(id) || []) : [];
      const capas = typeof this.repo.getCapasFifo === 'function' ? (this.repo.getCapasFifo() || []) : [];
      const capasPorId = new Map(capas.map(c => [String(c.id_capa || '').trim(), c]));
      const destinos = lineas.filter(l => String(l.tipo || '').toUpperCase() === 'DESTINO');
      const origenes = lineas.filter(l => String(l.tipo || '').toUpperCase() === 'ORIGEN');

      for (const d of destinos) {
        const c = capasPorId.get(String(d.id_capa || '').trim());
        if (c && Number(c.cajas_consumidas || 0) > 0) {
          return { error: `No se puede anular el cambio ${id}: la partida destino ${d.id_capa} ya tiene ${c.cajas_consumidas} cajas consumidas.` };
        }
      }

      const stockMapa = this._stockActualMapa_();
      const deltas = new Map();
      const nombres = new Map();
      for (const o of origenes) {
        const k = `${_ordNormNombre_(o.codigo_articulo)}|${_ordNormNombre_(o.codigo_envase)}`;
        deltas.set(k, (deltas.get(k) || 0) + Number(o.cajas || 0));
        nombres.set(k, { articulo: _ordLegible_(o.codigo_articulo), envase: _ordLegible_(o.codigo_envase) });
      }
      for (const d of destinos) {
        const k = `${_ordNormNombre_(d.codigo_articulo)}|${_ordNormNombre_(d.codigo_envase)}`;
        deltas.set(k, (deltas.get(k) || 0) - Number(d.cajas || 0));
        nombres.set(k, { articulo: _ordLegible_(d.codigo_articulo), envase: _ordLegible_(d.codigo_envase) });
      }
      const antes = [];
      const despues = [];
      for (const [k, delta] of deltas.entries()) {
        const n = nombres.get(k);
        const valAntes = Number(stockMapa.get(k) || 0);
        antes.push({ articulo: n.articulo, envase: n.envase, cajas: valAntes });
        despues.push({ articulo: n.articulo, envase: n.envase, cajas: Math.max(0, valAntes + delta) });
      }

      const parametros = { id, motivo: String(p.motivo || 'Anulación solicitada al asistente').trim().slice(0, 200) };
      const resumen = `Anular cambio ${id} (${_ordDdMm_(rep.fecha)})`;
      return this._guardarYDevolverTarjeta_('ANULAR_REPROCESO', parametros, resumen, antes, despues, ctx);
    }

    // 2. Comprobar si corresponde a un ajuste (apiPrevisualizarAnularAjuste)
    const prev = this._correccion_().previsualizarAnularAjuste(id);
    if (!prev || !prev.posible) {
      return { error: `No se puede anular «${id}»: ${(prev && prev.motivo) || 'no encontrado'}.` };
    }

    const movs = typeof this.repo.getMovimientos === 'function' ? (this.repo.getMovimientos() || []) : [];
    const mov = movs.find(m => String(m.id_movimiento || '').trim() === id) || {};
    const stockMapa = this._stockActualMapa_();
    const clave = `${_ordNormNombre_(mov.codigo_articulo)}|${_ordNormNombre_(mov.codigo_envase)}`;
    const valAntes = Number(stockMapa.get(clave) || 0);
    const delta = -1 * Number(mov.signo || 1) * Math.abs(Number(mov.cajas || 0));
    const artLeg = _ordLegible_(mov.codigo_articulo);
    const envLeg = _ordLegible_(mov.codigo_envase);

    const antes = [{ articulo: artLeg, envase: envLeg, cajas: valAntes }];
    const despues = [{ articulo: artLeg, envase: envLeg, cajas: Math.max(0, valAntes + delta) }];
    const motivoLimpio = String(p.motivo || 'Anulación solicitada al asistente').trim();
    const motivoFinal = motivoLimpio.length >= 5 ? motivoLimpio.slice(0, 200) : 'Anulación solicitada al asistente';
    const parametros = { id, motivo: motivoFinal };
    const resumen = `Anular ajuste ${mov.motivo_ajuste || ''} de ${Math.abs(Number(mov.cajas || 0))} cj · ${artLeg} (${_ordDdMm_(mov.fecha_negocio)})`;

    return this._guardarYDevolverTarjeta_('ANULAR_AJUSTE', parametros, resumen, antes, despues, ctx);
  }

  // -------------------------------------------------------------------------
  // 4. preparar_dia_carga(serie, numero, dia) — SOLO ADMIN
  // -------------------------------------------------------------------------
  prepararDiaCarga(params, ctx) {
    if (String(ctx.rol || '').trim().toUpperCase() !== 'ADMIN') {
      return { error: 'Cambiar el día de carga está reservado al administrador.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const serie = String(p.serie || '').trim();
    const numero = String(p.numero !== undefined && p.numero !== null ? p.numero : '').trim();
    const dia = _ordFechaIso_(p.dia);
    if (!serie || !numero) {
      return { necesita: 'Indica serie y número del albarán.', opciones: [] };
    }
    if (!dia) {
      return { necesita: 'Indica el nuevo día de carga con formato AAAA-MM-DD.', opciones: [] };
    }

    const docs = typeof this.repo.getDocumentos === 'function' ? (this.repo.getDocumentos() || []) : [];
    const candidatos = docs.filter(d => (
      d
      && String(d.serie || '').trim().toUpperCase() === serie.toUpperCase()
      && String(d.numero || '').trim() === numero
    ));
    const doc = candidatos.find(d => String(d.tipo_documento || '').trim().toUpperCase() === 'SALIDA')
      || candidatos[0]
      || null;
    if (!doc) {
      return { error: `No se encontró el albarán ${serie}/${numero} en DOCUMENTOS.` };
    }

    const diaAnterior = String(doc.dia_carga || doc.fecha_documento || '').trim();
    const parametros = {
      id_documento: String(doc.id_documento || '').trim(),
      serie: String(doc.serie || serie).trim(),
      numero: String(doc.numero || numero).trim(),
      dia
    };
    const antes = [{ documento: `${parametros.serie}/${parametros.numero}`, dia_carga: diaAnterior }];
    const despues = [{ documento: `${parametros.serie}/${parametros.numero}`, dia_carga: dia }];
    const resumen = `Cambiar día de carga · Albarán ${parametros.serie}/${parametros.numero} de ${_ordDdMm_(diaAnterior)} a ${_ordDdMm_(dia)}`;

    return this._guardarYDevolverTarjeta_('DIA_CARGA', parametros, resumen, antes, despues, ctx);
  }

  // -------------------------------------------------------------------------
  // Confirmar orden (SOLO recibe id_orden; ignora cualquier parámetro externo)
  // -------------------------------------------------------------------------
  confirmarOrden(idOrden, ctx) {
    const id = String(idOrden === null || idOrden === undefined ? '' : idOrden).trim();
    if (!id) {
      return { ok: false, error: 'Se requiere id_orden para confirmar.' };
    }

    return this._conBloqueo_(() => {
      const filas = this._leerOrdenes_();
      const idx = filas.findIndex(r => String(r && r.id_orden || '').trim() === id);
      if (idx < 0) {
        return { ok: false, error: `No se encontró la orden ${id}.` };
      }

      const orden = filas[idx];
      const usuarioActual = String(ctx.usuario || '').trim();
      const rolActual = String(ctx.rol || '').trim().toUpperCase();

      // 1. Mismo usuario que la pidió
      if (String(orden.usuario || '').trim() !== usuarioActual) {
        return { ok: false, error: 'Solo puede confirmar esta orden la persona que la pidió.' };
      }

      // 2. Estado
      const estado = String(orden.estado || '').trim().toUpperCase();
      if (estado === 'CONFIRMADA') {
        return {
          ok: false,
          ya_confirmada: true,
          estado: 'CONFIRMADA',
          error: 'Esta orden ya confirmada no se ejecuta dos veces.',
          ids_movimientos: String(orden.ids_movimientos || '').split(',').filter(Boolean)
        };
      }
      if (estado === 'RECHAZADA') {
        return { ok: false, estado: 'RECHAZADA', error: 'Esta orden fue rechazada.' };
      }
      if (estado === 'CADUCADA') {
        return { ok: false, caducada: true, estado: 'CADUCADA', error: 'La orden ha caducado; vuelve a pedirla.' };
      }
      if (estado !== 'PREPARADA') {
        return { ok: false, estado, error: 'La orden no está pendiente de confirmación.' };
      }

      // 3. Caducidad (15 minutos)
      const ahora = _ordAhoraDate_(this.reloj);
      const creadaMs = Date.parse(String(orden.fecha_hora || ''));
      if (Number.isFinite(creadaMs) && (ahora.getTime() - creadaMs) > AGENTE_ORDEN_CADUCIDAD_MS_) {
        orden.estado = 'CADUCADA';
        orden.resultado = 'Caducada (> 15 min)';
        this._actualizarOrden_(filas);
        return { ok: false, caducada: true, estado: 'CADUCADA', error: 'La orden ha caducado; vuelve a pedirla.' };
      }

      // 4. Rol suficiente para el tipo de orden
      const tipo = String(orden.tipo || '').trim().toUpperCase();
      const rolMinimo = _ordRolMinimoTipo_(tipo);
      if (!_ordRolAlcanza_(rolActual, rolMinimo)) {
        if (rolMinimo === 'ADMIN') {
          throw new Error('Operación reservada al administrador');
        }
        throw new Error('Permiso denegado');
      }

      // 5. Parsear parámetros guardados en servidor (nunca vienen del navegador)
      let parametros;
      try {
        parametros = JSON.parse(String(orden.parametros || '{}'));
      } catch (e) {
        orden.estado = 'ERROR';
        orden.resultado = 'Parámetros corruptos';
        this._actualizarOrden_(filas);
        return { ok: false, estado: 'ERROR', error: 'Los parámetros guardados de la orden no son válidos.' };
      }

      // 6. Huella de datos actuales
      const huellaActual = this._calcularHuella_(tipo, parametros);
      if (huellaActual !== String(orden.huella || '').trim()) {
        orden.estado = 'ERROR';
        orden.resultado = 'Los datos han cambiado; vuelve a pedirla';
        this._actualizarOrden_(filas);
        return {
          ok: false,
          estado: 'ERROR',
          datos_cambiados: true,
          error: 'Los datos han cambiado; vuelve a pedirla'
        };
      }

      // 7. Ejecutar con las funciones de servicio de siempre
      const rastro = `AGENTE:${id} · pedido al agente · confirmado por ${usuarioActual}`;
      let resEjecucion = null;
      let idsMovs = [];
      let tocaStock = true;

      try {
        if (tipo === 'CAMBIO') {
          const obsCambio = parametros.observacion_usuario
            ? `${parametros.observacion_usuario} · ${rastro}`
            : rastro;
          resEjecucion = this._movement_().registrarReproceso({
            origenes: parametros.origenes,
            destinos: parametros.destinos,
            destrio_cajas: parametros.destrio_cajas,
            fecha: parametros.fecha,
            observaciones: obsCambio
          }, usuarioActual);
          if (!resEjecucion || resEjecucion.success !== true) {
            throw new Error((resEjecucion && (resEjecucion.message || resEjecucion.error)) || 'No se pudo registrar el cambio.');
          }
          if (Array.isArray(resEjecucion.movimientos)) {
            idsMovs = resEjecucion.movimientos.map(m => String(m && m.id_movimiento || m || '')).filter(Boolean);
          } else if (Array.isArray(resEjecucion.movimientosIds)) {
            idsMovs = resEjecucion.movimientosIds.map(String).filter(Boolean);
          } else {
            // Recuperar los movimientos creados con el id_reproceso o rastro AGENTE:<id>
            const idRep = String(resEjecucion.id_reproceso || resEjecucion.reprocesoId || '').trim();
            const movsAct = this.repo.getMovimientos() || [];
            idsMovs = movsAct
              .filter(m => String(m.observaciones || '').includes(`AGENTE:${id}`) || (idRep && String(m.id_documento_ref || '') === `REPROCESO:${idRep}`))
              .map(m => String(m.id_movimiento || ''))
              .filter(Boolean);
          }
        } else if (tipo === 'AJUSTE') {
          const obsAjuste = parametros.nota ? `${parametros.nota} · ${rastro}` : rastro;
          resEjecucion = this._movement_().registrarAjuste({
            codigo_articulo: parametros.codigo_articulo,
            codigo_envase: parametros.codigo_envase,
            cajas: parametros.cajas,
            signo: parametros.signo,
            motivo: parametros.motivo,
            observaciones: obsAjuste,
            fecha: parametros.fecha,
            id_capa_objetivo: parametros.id_capa
          }, usuarioActual);
          if (!resEjecucion || resEjecucion.success !== true) {
            throw new Error((resEjecucion && (resEjecucion.message || resEjecucion.error)) || 'No se pudo registrar el ajuste.');
          }
          if (resEjecucion.movimientoId) idsMovs = [String(resEjecucion.movimientoId)];
        } else if (tipo === 'ANULAR_AJUSTE') {
          const motivoConRastro = `${parametros.motivo || 'Anulación'} · ${rastro}`;
          resEjecucion = this._correccion_().anularAjuste(parametros.id, motivoConRastro, usuarioActual);
          if (!resEjecucion || resEjecucion.success !== true) {
            throw new Error((resEjecucion && (resEjecucion.message || resEjecucion.error)) || 'No se pudo anular el ajuste.');
          }
          if (resEjecucion.anulacion) idsMovs = [String(resEjecucion.anulacion)];
        } else if (tipo === 'ANULAR_REPROCESO') {
          resEjecucion = this._movement_().anularReproceso(parametros.id, usuarioActual);
          if (!resEjecucion || resEjecucion.success !== true) {
            throw new Error((resEjecucion && (resEjecucion.message || resEjecucion.error)) || 'No se pudo anular el cambio.');
          }
          if (Array.isArray(resEjecucion.movimientosAnulacion)) {
            idsMovs = resEjecucion.movimientosAnulacion.map(m => String(m && m.id_movimiento || m || '')).filter(Boolean);
          } else {
            const movsAct = this.repo.getMovimientos() || [];
            idsMovs = movsAct
              .filter(m => String(m.tipo_movimiento || '').toUpperCase() === 'ANULACION' && String(m.id_documento_ref || '') === `REPROCESO:${parametros.id}`)
              .map(m => String(m.id_movimiento || ''))
              .filter(Boolean);
          }
        } else if (tipo === 'DIA_CARGA') {
          tocaStock = false;
          const docs = this.repo.getDocumentos() || [];
          const doc = docs.find(d => String(d.id_documento || '').trim() === String(parametros.id_documento || '').trim());
          if (!doc) throw new Error(`No se encontró el albarán ${parametros.serie}/${parametros.numero}.`);
          const diaAnterior = String(doc.dia_carga || doc.fecha_documento || '').trim();
          this.repo.actualizarCampo_('DOCUMENTOS', 'id_documento', doc.id_documento, 'dia_carga', parametros.dia);
          resEjecucion = {
            success: true,
            id_documento: doc.id_documento,
            serie: doc.serie,
            numero: doc.numero,
            dia_anterior: diaAnterior,
            dia_carga: parametros.dia
          };
        } else {
          throw new Error(`Tipo de orden no soportado: ${tipo}`);
        }

        // Registrar rastro en LOG_OPERACIONES
        if (typeof this.repo.appendLogOperacion === 'function') {
          this.repo.appendLogOperacion({
            id_log: _ordNuevoId_('LOG'),
            fecha_hora: ahora.toISOString(),
            usuario: usuarioActual,
            operacion: `AGENTE_${tipo}`,
            motivo: `pedido al agente · confirmado por ${usuarioActual}`,
            referencia: id,
            estado: 'CONFIRMADA',
            observaciones: `${rastro} · ${orden.resumen || ''}`.slice(0, 400)
          });
        }

        // 8. Comprobar consistencia del libro tras mutaciones de stock
        let consistente = true;
        if (tocaStock) {
          const check = this._movement_().comprobarConsistencia();
          consistente = Boolean(check && check.consistente);
          if (!consistente) {
            throw new Error('La comprobación de consistencia del libro detectó diferencias tras la operación.');
          }
        }

        orden.estado = 'CONFIRMADA';
        orden.confirmada_en = ahora.toISOString();
        orden.resultado = 'OK';
        orden.ids_movimientos = idsMovs.join(',');
        this._actualizarOrden_(filas);

        return {
          ok: true,
          id_orden: id,
          estado: 'CONFIRMADA',
          tipo,
          resumen: String(orden.resumen || ''),
          ids_movimientos: idsMovs,
          consistente,
          resultado: resEjecucion
        };
      } catch (errEjec) {
        const msgErr = errEjec && errEjec.message ? String(errEjec.message) : String(errEjec);
        orden.estado = 'ERROR';
        orden.resultado = msgErr.slice(0, 400);
        this._actualizarOrden_(filas);
        return {
          ok: false,
          id_orden: id,
          estado: 'ERROR',
          error: msgErr
        };
      }
    });
  }

  // -------------------------------------------------------------------------
  // Rechazar orden (solo quien la creó)
  // -------------------------------------------------------------------------
  rechazarOrden(idOrden, ctx) {
    const id = String(idOrden === null || idOrden === undefined ? '' : idOrden).trim();
    if (!id) return { ok: false, error: 'Se requiere id_orden para rechazar.' };

    return this._conBloqueo_(() => {
      const filas = this._leerOrdenes_();
      const idx = filas.findIndex(r => String(r && r.id_orden || '').trim() === id);
      if (idx < 0) return { ok: false, error: `No se encontró la orden ${id}.` };

      const orden = filas[idx];
      const usuarioActual = String(ctx.usuario || '').trim();
      if (String(orden.usuario || '').trim() !== usuarioActual) {
        return { ok: false, error: 'Solo puede rechazar esta orden la persona que la pidió.' };
      }

      const estado = String(orden.estado || '').trim().toUpperCase();
      if (estado !== 'PREPARADA') {
        return { ok: false, estado, error: `La orden ya está en estado ${estado}.` };
      }

      orden.estado = 'RECHAZADA';
      orden.resultado = `Rechazada por ${usuarioActual}`;
      this._actualizarOrden_(filas);

      return { ok: true, id_orden: id, estado: 'RECHAZADA' };
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    OrdenesAgente,
    AGENTE_ORDEN_CADUCIDAD_MS_,
    AGENTE_MOTIVOS_AJUSTE_ORDEN_
  };
}
