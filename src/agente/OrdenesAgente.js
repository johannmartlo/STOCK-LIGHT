/**
 * STOCK-LIGHT — OrdenesAgente.js (T-056b, ampliado T-067)
 *
 * Preparación, validación por huella y confirmación humana de órdenes del asistente:
 * - prepararCambio        (CAMBIO / reproceso, rol ENCARGADO)
 * - prepararAjuste        (AJUSTE de partida, rol ENCARGADO)
 * - prepararAnular        (ANULAR_AJUSTE o ANULAR_REPROCESO, rol ENCARGADO)
 * - prepararDiaCarga      (DIA_CARGA, solo ADMIN)
 * - prepararEquivalencia  (EQUIVALENCIA, solo ADMIN)
 * - prepararReceta        (RECETA, solo ADMIN)
 * - prepararNoSeguir      (NO_SEGUIR, solo ADMIN)
 * - prepararSaldarDeudas  (SALDAR_DEUDAS, rol ENCARGADO)
 * - confirmarOrden        (solo recibe id_orden; ejecuta exactamente lo guardado)
 * - rechazarOrden         (marca RECHAZADA solo para quien la pidió)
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
  correccion: require('../CorreccionService'),
  recetas: require('../Recetas'),
  seguimiento: require('../SeguimientoService'),
  catalogo: require('../CatalogoService'),
  config: require('../Config')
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
  if (t === 'DIA_CARGA' || t === 'EQUIVALENCIA' || t === 'RECETA' || t === 'NO_SEGUIR') {
    return 'ADMIN';
  }
  return 'ENCARGADO';
}

function _ordClonarFilaTabla_(fila) {
  return fila && typeof fila === 'object' ? Object.assign({}, fila) : fila;
}

function _ordRecetasMod_() {
  if (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.recetas) return AGENTE_ORD_MODS_NODE_.recetas;
  return null;
}

function _ordValidarReceta_(receta, existentes, fechaDefecto) {
  const mod = _ordRecetasMod_();
  const fn = typeof validarRecetaPura_ === 'function'
    ? validarRecetaPura_
    : (mod && mod.validarRecetaPura_);
  if (typeof fn === 'function') return fn(receta, existentes, fechaDefecto);
  throw new Error('validarRecetaPura_ no está disponible.');
}

function _ordHidratarReceta_(fila) {
  const mod = _ordRecetasMod_();
  const fn = typeof _hidratarReceta_ === 'function'
    ? _hidratarReceta_
    : (mod && mod._hidratarReceta_);
  if (typeof fn === 'function') return fn(fila);
  const origRaw = fila && fila.origenes;
  let origenes = [];
  if (Array.isArray(origRaw)) origenes = origRaw.map(o => Object.assign({}, o));
  else if (typeof origRaw === 'string' && origRaw.trim()) {
    try { const p = JSON.parse(origRaw); if (Array.isArray(p)) origenes = p; } catch (e) {}
  }
  return {
    id_receta: String((fila && fila.id_receta) || '').trim(),
    destino_articulo: _ordNormNombre_(fila && fila.destino_articulo),
    destino_envase: _ordNormNombre_(fila && fila.destino_envase),
    modo: String((fila && fila.modo) || '').trim().toUpperCase(),
    origenes,
    rendimiento: Number((fila && fila.rendimiento) || 1) || 1,
    activa: fila && fila.activa !== false && String(fila.activa).toUpperCase() !== 'FALSE' && String(fila.activa).toUpperCase() !== 'NO',
    desde: _ordFechaIso_(fila && fila.desde) || String((fila && fila.desde) || '').slice(0, 10),
    notas: String((fila && fila.notas) || '').trim()
  };
}

function _ordListarDeudasPuro_(params) {
  const mod = _ordRecetasMod_();
  const fn = typeof listarDeudasPuro_ === 'function'
    ? listarDeudasPuro_
    : (mod && mod.listarDeudasPuro_);
  if (typeof fn === 'function') return fn(params);
  return [];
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
    this.propertiesService = opts.propertiesService || null;
    this.reloj = _ordRelojValido_(opts.reloj !== undefined ? opts.reloj : opts.clock);
    this._movementService = opts.movementService || null;
    this._operacionesService = opts.operacionesService || null;
    this._correccionService = opts.correccionService || null;
    this._recetasService = opts.recetasService || null;
    this._seguimientoService = opts.seguimientoService || null;
    this._catalogoService = opts.catalogoService || null;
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

  _catalogo_() {
    if (this._catalogoService) return this._catalogoService;
    const Cls = typeof CatalogoService !== 'undefined'
      ? CatalogoService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.catalogo ? AGENTE_ORD_MODS_NODE_.catalogo.CatalogoService : null);
    if (!Cls) return null;
    this._catalogoService = new Cls({ repository: this.repo });
    return this._catalogoService;
  }

  _recetas_() {
    if (this._recetasService) return this._recetasService;
    const Cls = typeof RecetasService !== 'undefined'
      ? RecetasService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.recetas ? AGENTE_ORD_MODS_NODE_.recetas.RecetasService : null);
    if (!Cls) throw new Error('RecetasService no está disponible.');
    this._recetasService = new Cls({
      repository: this.repo,
      catalogoService: this._catalogo_(),
      movementService: this._movement_(),
      lockService: this.lockService,
      reloj: this.reloj
    });
    return this._recetasService;
  }

  _seguimiento_() {
    if (this._seguimientoService) return this._seguimientoService;
    const Cls = typeof SeguimientoService !== 'undefined'
      ? SeguimientoService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.seguimiento ? AGENTE_ORD_MODS_NODE_.seguimiento.SeguimientoService : null);
    if (!Cls) throw new Error('SeguimientoService no está disponible.');
    this._seguimientoService = new Cls({
      repository: this.repo,
      movementService: this._movement_(),
      catalogoService: this._catalogo_(),
      lockService: this.lockService
    });
    return this._seguimientoService;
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

    if (t === 'EQUIVALENCIA' || t === 'RECETA' || t === 'SALDAR_DEUDAS') {
      const desde = String(p.desde || '').trim();
      const clavesSet = new Set(Array.isArray(p.articulos_huella) ? p.articulos_huella.map(String) : []);
      if (p.receta && p.receta.destino_articulo && p.receta.destino_envase) {
        clavesSet.add(`${_ordNormNombre_(p.receta.destino_articulo)}|${_ordNormNombre_(p.receta.destino_envase)}`);
      }
      if (p.receta && Array.isArray(p.receta.origenes)) {
        for (const o of p.receta.origenes) {
          if (o && o.articulo && o.articulo !== '*NO_CONTROLADO*') {
            clavesSet.add(`${_ordNormNombre_(o.articulo)}|${_ordNormNombre_(o.envase)}`);
          }
        }
      }
      const recetasFilas = typeof this.repo.getRecetas === 'function' ? (this.repo.getRecetas() || []) : [];
      const recetasDest = recetasFilas
        .map(r => _ordHidratarReceta_(r))
        .filter(r => {
          if (!r) return false;
          if (p.sustituye && r.id_receta === String(p.sustituye)) return true;
          const kDest = `${r.destino_articulo}|${r.destino_envase}`;
          if (clavesSet.size === 0 || clavesSet.has(kDest)) return r.activa;
          return false;
        })
        .map(r => ({
          id: r.id_receta,
          dest: `${r.destino_articulo}|${r.destino_envase}`,
          modo: r.modo,
          rend: r.rendimiento,
          desde: r.desde,
          act: r.activa,
          origs: r.origenes
        }))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));

      const pendFilas = typeof this.repo.getConfeccionesPendientes === 'function'
        ? (this.repo.getConfeccionesPendientes() || [])
        : [];
      const deudasEstado = pendFilas
        .filter(d => {
          if (!d) return false;
          const est = String(d.estado || '').trim().toUpperCase();
          if (est !== 'DEUDA' && est !== 'PENDIENTE') return false;
          if (t === 'SALDAR_DEUDAS') {
            const fd = _ordFechaIso_(d.fecha) || String(d.fecha || '').slice(0, 10);
            return !desde || !fd || fd >= desde;
          }
          const kDest = `${_ordNormNombre_(d.destino_articulo)}|${_ordNormNombre_(d.destino_envase)}`;
          if (clavesSet.has(kDest)) return true;
          const fd = _ordFechaIso_(d.fecha) || String(d.fecha || '').slice(0, 10);
          return !desde || !fd || fd >= desde;
        })
        .map(d => ({
          id: String(d.id || ''),
          f: String(d.fecha || '').slice(0, 10),
          dest: `${_ordNormNombre_(d.destino_articulo)}|${_ordNormNombre_(d.destino_envase)}`,
          c: Number(d.cajas || 0),
          est: String(d.estado || '').toUpperCase()
        }))
        .sort((a, b) => String(a.id).localeCompare(String(b.id)));

      const stockMapa = this._stockActualMapa_();
      const stockHuella = {};
      const clavesStock = (t === 'SALDAR_DEUDAS' && clavesSet.size === 0)
        ? Array.from(stockMapa.keys()).sort()
        : Array.from(clavesSet).sort();
      for (const k of clavesStock) {
        if (k.endsWith('|') && t !== 'SALDAR_DEUDAS') {
          const pref = k;
          for (const [sk, sv] of stockMapa.entries()) {
            if (sk.startsWith(pref)) stockHuella[sk] = Number(sv || 0);
          }
        } else {
          stockHuella[k] = Number(stockMapa.get(k) || 0);
        }
      }

      return _ordSha256_(JSON.stringify({
        t,
        desde,
        sustituye: String(p.sustituye || ''),
        recetasDest,
        deudasEstado,
        stockHuella
      }));
    }

    if (t === 'NO_SEGUIR') {
      const artNorm = _ordNormNombre_(p.articulo);
      const envs = Array.isArray(p.envases) ? p.envases.map(_ordNormNombre_).filter(Boolean).sort() : [];
      const catFilas = typeof this.repo.getCatalogo === 'function' ? (this.repo.getCatalogo() || []) : [];
      const excSeg = catFilas
        .filter(c => c && _ordNormNombre_(c.articulo) === artNorm && _ordNormNombre_(c.atributo) === 'SEGUIMIENTO')
        .filter(c => envs.length === 0 || envs.includes(_ordNormNombre_(c.envase)))
        .map(c => ({ env: _ordNormNombre_(c.envase), val: _ordNormNombre_(c.valor) }))
        .sort((a, b) => a.env.localeCompare(b.env));
      const pendFilas = typeof this.repo.getPendientes === 'function' ? (this.repo.getPendientes() || []) : [];
      const pendsArt = pendFilas
        .filter(x => x && _ordNormNombre_(x.articulo) === artNorm && String(x.estado || 'PENDIENTE').toUpperCase() === 'PENDIENTE')
        .filter(x => envs.length === 0 || envs.includes(_ordNormNombre_(x.envase)))
        .map(x => `${String(x.id || '')}:${_ordNormNombre_(x.envase)}:${Number(x.cajas || 0)}`)
        .sort();
      const stockMapa = this._stockActualMapa_();
      const stockArt = {};
      for (const e of envs) stockArt[e] = Number(stockMapa.get(`${artNorm}|${e}`) || 0);
      return _ordSha256_(JSON.stringify({ t, artNorm, envs, excSeg, pendsArt, stockArt }));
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
  // Helpers de catálogo, validación y simulación in-memory (T-067)
  // -------------------------------------------------------------------------
  _recolectarCatalogoConocido_() {
    const leer = (fnName) => {
      try {
        return typeof this.repo[fnName] === 'function' ? (this.repo[fnName]() || []) : [];
      } catch (e) {
        return [];
      }
    };
    const articulos = new Set();
    const envases = new Set();
    const envasesPorArt = new Map();

    const addArt = (raw) => {
      const n = _ordNormNombre_(raw);
      if (n && n !== '*NO_CONTROLADO*') articulos.add(n);
      return n;
    };
    const addEnv = (raw) => {
      const n = _ordNormNombre_(raw);
      if (n) envases.add(n);
      return n;
    };
    const addPar = (artRaw, envRaw) => {
      const a = addArt(artRaw);
      const e = addEnv(envRaw);
      if (a && e) {
        if (!envasesPorArt.has(a)) envasesPorArt.set(a, new Set());
        envasesPorArt.get(a).add(e);
      }
    };

    for (const r of leer('getMaestroArticulos')) {
      if (r && r.activo !== false && String(r.activo || '').toUpperCase() !== 'FALSE') {
        addArt(r.codigo_articulo !== undefined ? r.codigo_articulo : (r.articulo || r.nombre));
      }
    }
    for (const r of leer('getMaestroEnvases')) {
      if (r && r.activo !== false && String(r.activo || '').toUpperCase() !== 'FALSE') {
        addEnv(r.codigo_envase !== undefined ? r.codigo_envase : (r.envase || r.nombre));
      }
    }
    for (const r of leer('getMaestro')) {
      if (!r || r.activo === false || String(r.activo || '').toUpperCase() === 'FALSE') continue;
      addPar(r.codigo_articulo, r.codigo_envase);
    }
    for (const r of leer('getCatalogo')) {
      if (r) addPar(r.articulo, r.envase);
    }
    for (const r of leer('getCapasFifo')) {
      if (r) addPar(r.codigo_articulo, r.codigo_envase);
    }
    for (const r of leer('getStockActual')) {
      if (r) addPar(r.codigo_articulo, r.codigo_envase);
    }
    for (const r of leer('getMovimientos')) {
      if (r) addPar(r.codigo_articulo, r.codigo_envase);
    }
    for (const r of leer('getConfeccionesPendientes')) {
      if (r) addPar(r.destino_articulo, r.destino_envase);
    }
    for (const r of leer('getPendientes')) {
      if (r) addPar(r.articulo, r.envase);
    }
    for (const r of leer('getRecetas')) {
      const hid = _ordHidratarReceta_(r);
      addPar(hid.destino_articulo, hid.destino_envase);
      for (const o of (hid.origenes || [])) {
        if (o && o.articulo !== '*NO_CONTROLADO*') addPar(o.articulo, o.envase);
      }
    }

    return {
      articulos: Array.from(articulos).sort(),
      envases: Array.from(envases).sort(),
      envasesPorArt
    };
  }

  _resolverNombreCatalogo_(consultaRaw, candidatos, etiquetaTipo) {
    const raw = String(consultaRaw === null || consultaRaw === undefined ? '' : consultaRaw).trim();
    if (!raw) {
      return { vacio: true };
    }
    const norm = _ordNormNombre_(raw);
    const sinAc = _ordSinAcentos_(raw);

    const exact = candidatos.filter(c => c === norm || _ordSinAcentos_(c) === sinAc);
    if (exact.length === 1) {
      return { ok: true, valor: exact[0] };
    }

    const palabras = sinAc.split(/\s+/).filter(Boolean);
    const matches = candidatos.filter(c => {
      const hay = `${_ordSinAcentos_(c)} ${_ordSinAcentos_(_ordLegible_(c))}`;
      if (hay.includes(sinAc)) return true;
      return palabras.length > 0 && palabras.every(w => hay.includes(w));
    });

    if (matches.length === 1) {
      return { ok: true, valor: matches[0] };
    }
    if (matches.length > 1) {
      return {
        ambigua: true,
        necesita: `El texto «${raw}» coincide con varios ${etiquetaTipo}s. Indica exactamente cuál quieres usar.`,
        opciones: matches.slice(0, 10).map(m => ({
          valor: m,
          nombre_legible: _ordLegible_(m)
        }))
      };
    }
    return {
      no_encontrado: true,
      error: `No existe en el catálogo ningún ${etiquetaTipo} que coincida con «${raw}».`
    };
  }

  _obtenerFechaCorteSeguro_() {
    try {
      const fn = typeof getFechaCorteImportacionConfig_ === 'function'
        ? getFechaCorteImportacionConfig_
        : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.config ? AGENTE_ORD_MODS_NODE_.config.getFechaCorteImportacionConfig_ : null);
      if (typeof fn === 'function') {
        return fn({ propertiesService: this.propertiesService, repository: this.repo }) || '';
      }
    } catch (e) {}
    return '';
  }

  _validarDesdeReceta_(desdeRaw, obligatoria = true) {
    const raw = String(desdeRaw === null || desdeRaw === undefined ? '' : desdeRaw).trim();
    const hoy = _ordHoy_(this.reloj);
    if (!raw) {
      if (!obligatoria) return { ok: true, desde: '' };
      return {
        ambigua: true,
        necesita: 'Indica desde qué fecha (YYYY-MM-DD o dd/mm/yyyy) quieres aplicar la regla.',
        opciones: [{ desde: hoy, etiqueta: `Desde hoy (${_ordDdMm_(hoy)})` }]
      };
    }
    const iso = _ordFechaIso_(raw);
    if (!iso) {
      return { error: `Fecha 'desde' no válida: «${raw}». Usa formato YYYY-MM-DD o dd/mm/yyyy.` };
    }
    if (iso > hoy) {
      return { error: `La fecha desde (${iso}) no puede ser futura.` };
    }
    const corte = this._obtenerFechaCorteSeguro_();
    if (corte && iso < corte) {
      return { error: `La fecha desde (${iso}) no puede ser anterior a la fecha de corte (${corte}).` };
    }
    return { ok: true, desde: iso };
  }

  _detectarCicloRecetas_(recetaNueva, recetasExistentes, sustituyeId) {
    const grafo = new Map();
    const agregarArista = (destKey, origKey) => {
      if (!destKey || !origKey || destKey === origKey) return;
      if (!grafo.has(destKey)) grafo.set(destKey, new Set());
      grafo.get(destKey).add(origKey);
    };

    for (const r of (Array.isArray(recetasExistentes) ? recetasExistentes : [])) {
      const hid = _ordHidratarReceta_(r);
      if (!hid.activa) continue;
      if (sustituyeId && hid.id_receta === sustituyeId) continue;
      const dKey = `${hid.destino_articulo}|${hid.destino_envase}`;
      for (const o of (hid.origenes || [])) {
        if (!o || !o.articulo || o.articulo === '*NO_CONTROLADO*') continue;
        const oEnv = o.envase || hid.destino_envase;
        agregarArista(dKey, `${_ordNormNombre_(o.articulo)}|${_ordNormNombre_(oEnv)}`);
      }
    }

    const dNueva = `${_ordNormNombre_(recetaNueva.destino_articulo)}|${_ordNormNombre_(recetaNueva.destino_envase)}`;
    for (const o of (recetaNueva.origenes || [])) {
      if (!o || !o.articulo || o.articulo === '*NO_CONTROLADO*') continue;
      const oEnv = o.envase || recetaNueva.destino_envase;
      agregarArista(dNueva, `${_ordNormNombre_(o.articulo)}|${_ordNormNombre_(oEnv)}`);
    }

    // Buscar si partiendo de dNueva se vuelve a dNueva siguiendo orígenes
    const visitado = new Set();
    const pila = [dNueva];
    while (pila.length > 0) {
      const actual = pila.pop();
      const vecinos = grafo.get(actual);
      if (!vecinos) continue;
      for (const sig of vecinos) {
        if (sig === dNueva) return true;
        if (!visitado.has(sig)) {
          visitado.add(sig);
          pila.push(sig);
        }
      }
    }
    return false;
  }

  _crearRepoEnMemoriaSimulacion_() {
    const leer = (fnName) => {
      try {
        return typeof this.repo[fnName] === 'function'
          ? (this.repo[fnName]() || []).map(_ordClonarFilaTabla_)
          : [];
      } catch (e) {
        return [];
      }
    };
    const tablas = {
      RECETAS: leer('getRecetas'),
      CONFECCIONES_PENDIENTES: leer('getConfeccionesPendientes'),
      CAPAS_FIFO: leer('getCapasFifo'),
      STOCK_ACTUAL: leer('getStockActual'),
      MOVIMIENTOS: leer('getMovimientos'),
      CONSUMOS_FIFO: leer('getConsumosFifo'),
      CATALOGO: leer('getCatalogo'),
      MAESTRO: leer('getMaestro'),
      AGRUPACIONES: leer('getAgrupaciones'),
      ATRIBUTOS: leer('getAtributos'),
      PENDIENTES: leer('getPendientes')
    };
    const ssReal = typeof this.repo.getSpreadsheet === 'function' ? this.repo.getSpreadsheet() : null;
    const sheetStub = {
      getSheetByName: (name) => (ssReal && typeof ssReal.getSheetByName === 'function' ? ssReal.getSheetByName(name) : (tablas[name] ? true : null))
    };

    const cloneList = (key) => (tablas[key] || []).map(_ordClonarFilaTabla_);
    return {
      getSpreadsheet: () => sheetStub,
      readTable: (name) => cloneList(name),
      replaceTable: (name, recs) => { tablas[name] = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      appendRecords: (name, recs) => {
        if (!tablas[name]) tablas[name] = [];
        for (const r of (Array.isArray(recs) ? recs : [])) tablas[name].push(_ordClonarFilaTabla_(r));
      },
      preloadTables: () => {},
      getRecetas: () => cloneList('RECETAS'),
      saveRecetas: (recs) => { tablas.RECETAS = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      appendRecetas: (recs) => { for (const r of (Array.isArray(recs) ? recs : [])) tablas.RECETAS.push(_ordClonarFilaTabla_(r)); },
      getConfeccionesPendientes: () => cloneList('CONFECCIONES_PENDIENTES'),
      saveConfeccionesPendientes: (recs) => { tablas.CONFECCIONES_PENDIENTES = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      getCapasFifo: () => cloneList('CAPAS_FIFO'),
      replaceCapasFifo: (recs) => { tablas.CAPAS_FIFO = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      getStockActual: () => cloneList('STOCK_ACTUAL'),
      replaceStockActual: (recs) => { tablas.STOCK_ACTUAL = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      getMovimientos: () => cloneList('MOVIMIENTOS'),
      appendMovimientos: (recs) => { for (const r of (Array.isArray(recs) ? recs : [])) tablas.MOVIMIENTOS.push(_ordClonarFilaTabla_(r)); },
      getConsumosFifo: () => cloneList('CONSUMOS_FIFO'),
      replaceConsumosFifo: (recs) => { tablas.CONSUMOS_FIFO = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      getCatalogo: () => cloneList('CATALOGO'),
      saveCatalogo: (recs) => { tablas.CATALOGO = (Array.isArray(recs) ? recs : []).map(_ordClonarFilaTabla_); },
      getMaestro: () => cloneList('MAESTRO'),
      getAgrupaciones: () => cloneList('AGRUPACIONES'),
      getAtributos: () => cloneList('ATRIBUTOS'),
      getPendientes: () => cloneList('PENDIENTES'),
      appendLogOperacion: () => {}
    };
  }

  _simularEfectoConciliacion_({ recetaNueva = null, sustituyeId = '', desde = '', clavesBase = [] }, ctx) {
    const RecetasClass = typeof RecetasService !== 'undefined'
      ? RecetasService
      : (_ordRecetasMod_() && _ordRecetasMod_().RecetasService);
    if (!RecetasClass) {
      throw new Error('RecetasService no está disponible para simular.');
    }
    const memRepo = this._crearRepoEnMemoriaSimulacion_();
    const lockNoOp = { getScriptLock: () => ({ waitLock() {}, tryLock: () => true, releaseLock() {} }) };
    const CatClass = typeof CatalogoService !== 'undefined'
      ? CatalogoService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.catalogo ? AGENTE_ORD_MODS_NODE_.catalogo.CatalogoService : null);
    const simCat = CatClass ? new CatClass({ repository: memRepo }) : null;
    const MovClass = typeof MovementService !== 'undefined'
      ? MovementService
      : (AGENTE_ORD_MODS_NODE_ && AGENTE_ORD_MODS_NODE_.movement ? AGENTE_ORD_MODS_NODE_.movement.MovementService : null);
    const simMov = MovClass ? new MovClass({ repository: memRepo, lockService: lockNoOp }) : null;

    const stockAntesMap = new Map();
    if (simMov) {
      const { estado } = simMov._cargarEstado();
      const stockObj = (estado && estado.stock) || {};
      for (const [k, v] of Object.entries(stockObj)) {
        stockAntesMap.set(k, Number(v || 0));
      }
    } else {
      for (const [k, v] of this._stockActualMapa_().entries()) stockAntesMap.set(k, v);
    }

    const simRec = new RecetasClass({
      repository: memRepo,
      catalogoService: simCat,
      movementService: simMov,
      lockService: lockNoOp,
      reloj: this.reloj
    });

    if (sustituyeId) {
      simRec.desactivar(sustituyeId, ctx.usuario);
    }
    if (recetaNueva) {
      simRec.guardar(recetaNueva, ctx.usuario);
    }

    const resSim = simRec.conciliarDeudas({ desde, simular: true }, ctx.usuario);

    const deltas = new Map();
    const keysSet = new Set();
    for (const kb of (Array.isArray(clavesBase) ? clavesBase : [])) {
      const s = String(kb || '').trim();
      if (s && s.includes('|') && !s.endsWith('|')) keysSet.add(s);
    }
    for (const m of (resSim.movimientos || [])) {
      if (!m) continue;
      const art = _ordNormNombre_(m.codigo_articulo);
      const env = _ordNormNombre_(m.codigo_envase);
      if (!art || !env) continue;
      const key = `${art}|${env}`;
      const delta = Number(m.cajas || 0) * Number(m.signo || 0);
      deltas.set(key, (deltas.get(key) || 0) + delta);
      keysSet.add(key);
    }

    const claves = Array.from(keysSet).sort();
    const antes = [];
    const despues = [];
    const articulos = [];
    for (const k of claves) {
      const partes = k.split('|');
      const codArt = partes[0];
      const codEnv = partes.slice(1).join('|');
      const vAntes = Number(stockAntesMap.get(k) || 0);
      const vDesp = vAntes + Number(deltas.get(k) || 0);
      const artLeg = _ordLegible_(codArt);
      const envLeg = _ordLegible_(codEnv);
      antes.push({ articulo: artLeg, envase: envLeg, codigo_articulo: codArt, codigo_envase: codEnv, cajas: vAntes });
      despues.push({ articulo: artLeg, envase: envLeg, codigo_articulo: codArt, codigo_envase: codEnv, cajas: vDesp });
      articulos.push({
        codigo_articulo: codArt,
        codigo_envase: codEnv,
        articulo: artLeg,
        envase: envLeg,
        cajas_antes: vAntes,
        cajas_despues: vDesp
      });
    }

    const saldadas = Number(resSim.deudas_saldadas || 0);
    const parciales = Number(resSim.deudas_parciales || 0);
    const quedan = Number(resSim.deudas_abiertas_despues || 0);
    const deudasTexto = saldadas === 1 ? '1 deuda' : `${saldadas} deudas`;
    const parcialTxt = parciales > 0 ? ` · ${parciales} parcial${parciales === 1 ? '' : 'es'}` : '';

    return {
      simRes: resSim,
      clavesHuella: claves,
      antes,
      despues,
      efecto: {
        deudas_saldadas: saldadas,
        deudas_parciales: parciales,
        deudas_abiertas_antes: Number(resSim.deudas_abiertas_antes || 0),
        deudas_abiertas_despues: quedan,
        cajas_deuda_antes: Number(resSim.cajas_deuda_antes || 0),
        cajas_deuda_despues: Number(resSim.cajas_deuda_despues || 0),
        texto: `Salda ${deudasTexto}${parcialTxt} · quedan ${quedan}`,
        articulos
      }
    };
  }

  _resolverEnvaseConFallback_(consultaRaw, candidatosArticulo, todosCatalogo, etiquetaTipo) {
    if (Array.isArray(candidatosArticulo) && candidatosArticulo.length > 0) {
      const r1 = this._resolverNombreCatalogo_(consultaRaw, candidatosArticulo, etiquetaTipo);
      if (!r1.no_encontrado) return r1;
    }
    return this._resolverNombreCatalogo_(consultaRaw, todosCatalogo, etiquetaTipo);
  }

  // -------------------------------------------------------------------------
  // 5. preparar_equivalencia(articulo, envase_origen, envase_destino, desde) — SOLO ADMIN
  // -------------------------------------------------------------------------
  prepararEquivalencia(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ADMIN')) {
      return { error: 'Operación reservada al administrador: solo el propietario puede preparar equivalencias.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const cat = this._recolectarCatalogoConocido_();

    const artRes = this._resolverNombreCatalogo_(p.articulo, cat.articulos, 'artículo');
    if (artRes.vacio) {
      return {
        necesita: 'Indica el artículo para el que quieres crear la equivalencia.',
        opciones: cat.articulos.slice(0, 10).map(a => ({ articulo: a, nombre_legible: _ordLegible_(a) }))
      };
    }
    if (artRes.ambigua) return { necesita: artRes.necesita, opciones: artRes.opciones };
    if (artRes.no_encontrado) return { error: artRes.error };
    const artNorm = artRes.valor;

    const envsArt = cat.envasesPorArt.has(artNorm)
      ? Array.from(cat.envasesPorArt.get(artNorm)).sort()
      : [];
    const envCandidatos = envsArt.length > 0 ? envsArt : cat.envases;

    const origRaw = p.envase_origen !== undefined ? p.envase_origen : p.origen;
    const destRaw = p.envase_destino !== undefined ? p.envase_destino : p.destino;

    if (!origRaw || !destRaw) {
      const opcionesEnv = envCandidatos.slice(0, 10).map(e => ({
        envase: e,
        nombre_legible: _ordLegible_(e)
      }));
      return {
        necesita: `Indica los dos envases (origen con stock y destino con venta/deuda) para ${_ordLegible_(artNorm)}.`,
        opciones: opcionesEnv
      };
    }

    const origRes = this._resolverEnvaseConFallback_(origRaw, envCandidatos, cat.envases, 'envase de origen');
    if (origRes.ambigua) return { necesita: origRes.necesita, opciones: origRes.opciones };
    if (origRes.no_encontrado) return { error: origRes.error };

    const destRes = this._resolverEnvaseConFallback_(destRaw, envCandidatos, cat.envases, 'envase de destino');
    if (destRes.ambigua) return { necesita: destRes.necesita, opciones: destRes.opciones };
    if (destRes.no_encontrado) return { error: destRes.error };

    const envOrigNorm = origRes.valor;
    const envDestNorm = destRes.valor;
    if (envOrigNorm === envDestNorm) {
      return { error: 'El envase de origen y el de destino no pueden ser iguales.' };
    }

    const valFecha = this._validarDesdeReceta_(p.desde, true);
    if (valFecha.ambigua) return { necesita: valFecha.necesita, opciones: valFecha.opciones };
    if (valFecha.error) return { error: valFecha.error };
    const desde = valFecha.desde;

    const recetaNueva = {
      destino_articulo: artNorm,
      destino_envase: envDestNorm,
      modo: 'EQUIVALENTE',
      origenes: [{ articulo: artNorm, envase: envOrigNorm, prioridad: 1 }],
      rendimiento: 1,
      activa: true,
      desde,
      notas: String(p.notas || 'Equivalencia preparada con asistente').trim()
    };

    const recetasExistentes = typeof this.repo.getRecetas === 'function' ? (this.repo.getRecetas() || []) : [];
    const hoy = _ordHoy_(this.reloj);
    try {
      _ordValidarReceta_(recetaNueva, recetasExistentes, hoy);
    } catch (e) {
      return { error: e && e.message ? String(e.message) : String(e) };
    }

    if (this._detectarCicloRecetas_(recetaNueva, recetasExistentes, '')) {
      return { error: `La equivalencia entre ${_ordLegible_(envOrigNorm)} y ${_ordLegible_(envDestNorm)} crearía un ciclo entre recetas.` };
    }

    const clavesBase = [`${artNorm}|${envOrigNorm}`, `${artNorm}|${envDestNorm}`];
    const sim = this._simularEfectoConciliacion_({ recetaNueva, desde, clavesBase }, ctx);

    const parametros = {
      articulo: artNorm,
      envase_origen: envOrigNorm,
      envase_destino: envDestNorm,
      desde,
      receta: recetaNueva,
      articulos_huella: sim.clavesHuella
    };
    const resumen = `Equivalencia · ${_ordLegible_(artNorm)}: ${_ordLegible_(envOrigNorm)} = ${_ordLegible_(envDestNorm)} · desde ${_ordDdMm_(desde)}`;

    return this._guardarYDevolverTarjeta_('EQUIVALENCIA', parametros, resumen, sim.antes, sim.despues, ctx, {
      efecto: sim.efecto
    });
  }

  // -------------------------------------------------------------------------
  // 6. preparar_receta(destino, origenes, desde, sustituye?) — SOLO ADMIN
  // -------------------------------------------------------------------------
  prepararReceta(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ADMIN')) {
      return { error: 'Operación reservada al administrador: solo el propietario puede preparar recetas.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const destIn = p.destino && typeof p.destino === 'object' ? p.destino : null;
    if (!destIn) {
      return { necesita: 'Indica el destino de la receta (artículo y envase).', opciones: [] };
    }
    const origenesIn = Array.isArray(p.origenes) ? p.origenes : [];
    if (origenesIn.length === 0) {
      return { necesita: 'Indica al menos un origen (artículo, envase y cantidad/rendimiento).', opciones: [] };
    }

    const cat = this._recolectarCatalogoConocido_();
    const dArtRes = this._resolverNombreCatalogo_(
      destIn.articulo !== undefined ? destIn.articulo : destIn.codigo_articulo,
      cat.articulos,
      'artículo de destino'
    );
    if (dArtRes.vacio) return { necesita: 'Indica el artículo de destino de la receta.', opciones: [] };
    if (dArtRes.ambigua) return { necesita: dArtRes.necesita, opciones: dArtRes.opciones };
    if (dArtRes.no_encontrado) return { error: dArtRes.error };
    const destArt = dArtRes.valor;

    const dEnvCandidates = cat.envasesPorArt.has(destArt)
      ? Array.from(cat.envasesPorArt.get(destArt)).sort()
      : cat.envases;
    const dEnvRes = this._resolverEnvaseConFallback_(
      destIn.envase !== undefined ? destIn.envase : destIn.codigo_envase,
      dEnvCandidates,
      cat.envases,
      'envase de destino'
    );
    if (dEnvRes.vacio) {
      return {
        necesita: `Indica el envase de destino para ${_ordLegible_(destArt)}.`,
        opciones: dEnvCandidates.slice(0, 10).map(e => ({ envase: e, nombre_legible: _ordLegible_(e) }))
      };
    }
    if (dEnvRes.ambigua) return { necesita: dEnvRes.necesita, opciones: dEnvRes.opciones };
    if (dEnvRes.no_encontrado) return { error: dEnvRes.error };
    const destEnv = dEnvRes.valor;

    const origsNorm = [];
    const clavesBase = [`${destArt}|${destEnv}`];
    for (let i = 0; i < origenesIn.length; i++) {
      const o = origenesIn[i];
      if (!o || typeof o !== 'object') {
        return { error: `Origen ${i + 1} no válido.` };
      }
      const oArtRaw = String(o.articulo !== undefined ? o.articulo : (o.codigo_articulo || '')).trim();
      let oArt = '';
      if (_ordNormNombre_(oArtRaw) === '*NO_CONTROLADO*') {
        oArt = '*NO_CONTROLADO*';
      } else {
        const oArtRes = this._resolverNombreCatalogo_(oArtRaw, cat.articulos, `artículo de origen ${i + 1}`);
        if (oArtRes.vacio) return { necesita: `Indica el artículo del origen ${i + 1}.`, opciones: [] };
        if (oArtRes.ambigua) return { necesita: oArtRes.necesita, opciones: oArtRes.opciones };
        if (oArtRes.no_encontrado) return { error: oArtRes.error };
        oArt = oArtRes.valor;
      }

      const oEnvRaw = String(o.envase !== undefined ? o.envase : (o.codigo_envase || '')).trim();
      let oEnv = '';
      if (oEnvRaw) {
        const oEnvCands = (oArt !== '*NO_CONTROLADO*' && cat.envasesPorArt.has(oArt))
          ? Array.from(cat.envasesPorArt.get(oArt)).sort()
          : cat.envases;
        const oEnvRes = this._resolverEnvaseConFallback_(oEnvRaw, oEnvCands, cat.envases, `envase de origen ${i + 1}`);
        if (oEnvRes.ambigua) return { necesita: oEnvRes.necesita, opciones: oEnvRes.opciones };
        if (oEnvRes.no_encontrado) return { error: oEnvRes.error };
        oEnv = oEnvRes.valor;
      }

      const cantVal = o.rendimiento !== undefined ? Number(o.rendimiento)
        : (o.cantidad !== undefined ? Number(o.cantidad) : NaN);
      if (o.cantidad !== undefined && (!Number.isFinite(cantVal) || cantVal <= 0)) {
        return { error: `La cantidad/rendimiento del origen ${i + 1} debe ser mayor que 0.` };
      }

      const item = { articulo: oArt, envase: oEnv, prioridad: i + 1 };
      if (Number.isFinite(cantVal) && cantVal > 0) item.rendimiento = cantVal;
      origsNorm.push(item);
      if (oArt !== '*NO_CONTROLADO*') {
        clavesBase.push(`${oArt}|${oEnv || destEnv}`);
      }
    }

    const valFecha = this._validarDesdeReceta_(p.desde, true);
    if (valFecha.ambigua) return { necesita: valFecha.necesita, opciones: valFecha.opciones };
    if (valFecha.error) return { error: valFecha.error };
    const desde = valFecha.desde;

    let rendimientoReceta = p.rendimiento !== undefined && p.rendimiento !== null && p.rendimiento !== ''
      ? Number(p.rendimiento)
      : NaN;
    if (!Number.isFinite(rendimientoReceta)) {
      if (origsNorm.length === 1 && origsNorm[0].rendimiento !== undefined) {
        rendimientoReceta = origsNorm[0].rendimiento;
        delete origsNorm[0].rendimiento;
      } else {
        rendimientoReceta = 1;
      }
    }

    const recetasExistentes = typeof this.repo.getRecetas === 'function' ? (this.repo.getRecetas() || []) : [];
    const activasDestino = recetasExistentes
      .map(_ordHidratarReceta_)
      .filter(r => r.activa && r.destino_articulo === destArt && r.destino_envase === destEnv);

    let sustituyeId = '';
    if (p.sustituye === true) {
      if (activasDestino.length === 0) {
        return { error: `No hay ninguna receta activa para ${_ordLegible_(destArt)} · ${_ordLegible_(destEnv)} que sustituir.` };
      }
      if (activasDestino.length > 1) {
        return {
          necesita: `Hay varias recetas vigentes para ${_ordLegible_(destArt)} · ${_ordLegible_(destEnv)}. Indica cuál sustituye.`,
          opciones: activasDestino.map(r => ({
            id_receta: r.id_receta,
            modo: r.modo,
            rendimiento: r.rendimiento,
            desde: r.desde
          }))
        };
      }
      sustituyeId = activasDestino[0].id_receta;
    } else if (typeof p.sustituye === 'string' && p.sustituye.trim()) {
      const idBusq = p.sustituye.trim();
      const encontrada = recetasExistentes.map(_ordHidratarReceta_).find(r => r.id_receta === idBusq);
      if (!encontrada || !encontrada.activa) {
        return { error: `No se encontró ninguna receta activa con id «${idBusq}».` };
      }
      sustituyeId = encontrada.id_receta;
    }

    const recetaNueva = {
      destino_articulo: destArt,
      destino_envase: destEnv,
      modo: 'FIJO',
      origenes: origsNorm,
      rendimiento: rendimientoReceta,
      activa: true,
      desde,
      notas: String(p.notas || 'Receta preparada con asistente').trim()
    };

    const hoy = _ordHoy_(this.reloj);
    const existentesSinSust = sustituyeId
      ? recetasExistentes.filter(r => String(r && r.id_receta || '').trim() !== sustituyeId)
      : recetasExistentes;
    try {
      _ordValidarReceta_(recetaNueva, existentesSinSust, hoy);
    } catch (e) {
      if (activasDestino.length > 1 && !sustituyeId) {
        return {
          necesita: `Ya existe más de una receta activa para ${_ordLegible_(destArt)} · ${_ordLegible_(destEnv)}. Indica cuál sustituye.`,
          opciones: activasDestino.map(r => ({ id_receta: r.id_receta, modo: r.modo, rendimiento: r.rendimiento, desde: r.desde }))
        };
      }
      return { error: e && e.message ? String(e.message) : String(e) };
    }

    if (this._detectarCicloRecetas_(recetaNueva, recetasExistentes, sustituyeId)) {
      return { error: `La receta para ${_ordLegible_(destArt)} · ${_ordLegible_(destEnv)} crearía un ciclo con otras recetas activas.` };
    }

    const sim = this._simularEfectoConciliacion_({ recetaNueva, sustituyeId, desde, clavesBase }, ctx);
    const parametros = {
      receta: recetaNueva,
      sustituye: sustituyeId,
      desde,
      articulos_huella: sim.clavesHuella
    };
    const rendTxt = rendimientoReceta !== 1 ? ` ×${rendimientoReceta}` : '';
    const origResumen = origsNorm.map(o => `${_ordLegible_(o.articulo)}${o.envase ? ' · ' + _ordLegible_(o.envase) : ''}`).join(' + ');
    const sustTxt = sustituyeId ? ` · sustituye ${sustituyeId}` : '';
    const resumen = `Receta FIJO${rendTxt} · ${_ordLegible_(destArt)} · ${_ordLegible_(destEnv)} ← ${origResumen} · desde ${_ordDdMm_(desde)}${sustTxt}`;

    return this._guardarYDevolverTarjeta_('RECETA', parametros, resumen, sim.antes, sim.despues, ctx, {
      efecto: sim.efecto
    });
  }

  // -------------------------------------------------------------------------
  // 7. preparar_no_seguir(articulo, envase?) — SOLO ADMIN
  // -------------------------------------------------------------------------
  prepararNoSeguir(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ADMIN')) {
      return { error: 'Operación reservada al administrador: solo el propietario puede dejar de seguir artículos.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const cat = this._recolectarCatalogoConocido_();
    const artRes = this._resolverNombreCatalogo_(p.articulo, cat.articulos, 'artículo');
    if (artRes.vacio) {
      return {
        necesita: 'Indica qué artículo quieres dejar de seguir.',
        opciones: cat.articulos.slice(0, 10).map(a => ({ articulo: a, nombre_legible: _ordLegible_(a) }))
      };
    }
    if (artRes.ambigua) return { necesita: artRes.necesita, opciones: artRes.opciones };
    if (artRes.no_encontrado) return { error: artRes.error };
    const artNorm = artRes.valor;

    const envsArt = cat.envasesPorArt.has(artNorm)
      ? Array.from(cat.envasesPorArt.get(artNorm)).sort()
      : [];

    let envasesObjetivo = [];
    const envRaw = String(p.envase !== undefined ? p.envase : (p.codigo_envase || '')).trim();
    if (envRaw) {
      const envRes = this._resolverNombreCatalogo_(envRaw, envsArt.length > 0 ? envsArt : cat.envases, 'envase');
      if (envRes.ambigua) return { necesita: envRes.necesita, opciones: envRes.opciones };
      if (envRes.no_encontrado) return { error: envRes.error };
      envasesObjetivo = [envRes.valor];
    } else if (envsArt.length > 0) {
      envasesObjetivo = envsArt;
    } else {
      return { error: `No se encontraron envases asociados en el catálogo para ${_ordLegible_(artNorm)}.` };
    }

    const stockMapa = this._stockActualMapa_();
    const catSvc = this._catalogo_();
    const pendientes = typeof this.repo.getPendientes === 'function' ? (this.repo.getPendientes() || []) : [];

    let pendientesAfectados = 0;
    const antes = [];
    const despues = [];
    const articulosEfecto = [];

    for (const e of envasesObjetivo) {
      const k = `${artNorm}|${e}`;
      const cajas = Number(stockMapa.get(k) || 0);
      let estadoSeg = 'SEGUIR';
      if (catSvc && typeof catSvc.clasificar === 'function') {
        try {
          const cl = catSvc.clasificar(artNorm, e) || {};
          estadoSeg = cl.seguimiento === false ? 'IGNORADO' : 'SEGUIR';
        } catch (err) {}
      }
      const pendEnv = pendientes.filter(x => (
        x && _ordNormNombre_(x.articulo) === artNorm
        && _ordNormNombre_(x.envase) === e
        && String(x.estado || 'PENDIENTE').toUpperCase() === 'PENDIENTE'
      )).length;
      pendientesAfectados += pendEnv;

      const artLeg = _ordLegible_(artNorm);
      const envLeg = _ordLegible_(e);
      antes.push({ articulo: artLeg, envase: envLeg, valor: `${estadoSeg} (${cajas} cj)` });
      despues.push({ articulo: artLeg, envase: envLeg, valor: `IGNORAR (${cajas} cj)` });
      articulosEfecto.push({
        codigo_articulo: artNorm,
        codigo_envase: e,
        articulo: artLeg,
        envase: envLeg,
        cajas_antes: cajas,
        cajas_despues: cajas
      });
    }

    const parametros = {
      articulo: artNorm,
      envases: envasesObjetivo
    };
    const envDesc = envasesObjetivo.length === 1 ? ` · ${_ordLegible_(envasesObjetivo[0])}` : ` (${envasesObjetivo.length} envases)`;
    const resumen = `No seguir · ${_ordLegible_(artNorm)}${envDesc}`;

    return this._guardarYDevolverTarjeta_('NO_SEGUIR', parametros, resumen, antes, despues, ctx, {
      efecto: {
        deudas_saldadas: 0,
        deudas_parciales: 0,
        deudas_abiertas_antes: pendientesAfectados,
        deudas_abiertas_despues: 0,
        texto: `Marca IGNORAR (${envasesObjetivo.length} ${envasesObjetivo.length === 1 ? 'envase' : 'envases'}); ${pendientesAfectados} pendientes afectados`,
        articulos: articulosEfecto
      }
    });
  }

  // -------------------------------------------------------------------------
  // 8. preparar_saldar_deudas(desde?) — ENCARGADO
  // -------------------------------------------------------------------------
  prepararSaldarDeudas(params, ctx) {
    if (!_ordRolAlcanza_(ctx.rol, 'ENCARGADO')) {
      return { error: 'Tu rol no permite preparar el saldado de deudas.' };
    }
    const p = params && typeof params === 'object' ? params : {};
    const valFecha = this._validarDesdeReceta_(p.desde, false);
    if (valFecha.error) return { error: valFecha.error };
    const desde = valFecha.desde;

    const sim = this._simularEfectoConciliacion_({ desde, clavesBase: [] }, ctx);
    if (sim.efecto.deudas_saldadas === 0 && sim.efecto.deudas_parciales === 0) {
      return { error: 'No hay deudas abiertas que se puedan saldar con el stock y las recetas actuales.' };
    }

    const parametros = {
      desde,
      articulos_huella: sim.clavesHuella
    };
    const desdeTxt = desde ? ` · desde ${_ordDdMm_(desde)}` : '';
    const resumen = `Saldar deudas${desdeTxt} · ${sim.efecto.texto}`;

    return this._guardarYDevolverTarjeta_('SALDAR_DEUDAS', parametros, resumen, sim.antes, sim.despues, ctx, {
      efecto: sim.efecto
    });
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
        } else if (tipo === 'EQUIVALENCIA') {
          const recSvc = this._recetas_();
          const guardada = recSvc.guardar(parametros.receta, usuarioActual);
          const conc = recSvc.conciliarDeudas({ desde: parametros.desde, simular: false }, usuarioActual);
          idsMovs = Array.isArray(conc.ids_movimientos) ? conc.ids_movimientos.map(String).filter(Boolean) : [];
          resEjecucion = {
            success: true,
            receta: guardada,
            conciliacion: conc
          };
        } else if (tipo === 'RECETA') {
          const recSvc = this._recetas_();
          let desactivada = null;
          if (parametros.sustituye) {
            desactivada = recSvc.desactivar(parametros.sustituye, usuarioActual);
          }
          const guardada = recSvc.guardar(parametros.receta, usuarioActual);
          const conc = recSvc.conciliarDeudas({ desde: parametros.desde, simular: false }, usuarioActual);
          idsMovs = Array.isArray(conc.ids_movimientos) ? conc.ids_movimientos.map(String).filter(Boolean) : [];
          resEjecucion = {
            success: true,
            desactivada,
            receta: guardada,
            conciliacion: conc
          };
        } else if (tipo === 'NO_SEGUIR') {
          tocaStock = false;
          const segSvc = this._seguimiento_();
          const envs = Array.isArray(parametros.envases) ? parametros.envases : [];
          const aplicadas = [];
          for (const e of envs) {
            const rSeg = segSvc.decidirSeguimiento(parametros.articulo, e, 'IGNORAR', '', usuarioActual);
            aplicadas.push(rSeg);
          }
          resEjecucion = {
            success: true,
            articulo: parametros.articulo,
            envases: envs,
            decisiones: aplicadas
          };
        } else if (tipo === 'SALDAR_DEUDAS') {
          const recSvc = this._recetas_();
          const conc = recSvc.conciliarDeudas({ desde: parametros.desde || '', simular: false }, usuarioActual);
          idsMovs = Array.isArray(conc.ids_movimientos) ? conc.ids_movimientos.map(String).filter(Boolean) : [];
          resEjecucion = {
            success: true,
            conciliacion: conc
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
