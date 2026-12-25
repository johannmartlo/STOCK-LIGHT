/**
 * STOCK-LIGHT — RecuentoService.js (T-095)
 *
 * Orquestación con bloqueo y persistencia del recuento general y por variedad.
 * Reutiliza:
 * - `src/RecuentoNucleo.js` (lógica pura)
 * - `src/Libro.js` (`aplicarMovimiento` — nunca se modifica)
 * - `src/MovementService.js` (`_acquireLock`, `_cargarEstado`, `_persistir` — nunca se modifica)
 * - `src/Config.js` (`getFechaCorteImportacionConfig_`, `setFechaCorteImportacionConfig_`)
 * - `src/BackupService.js` (`crearCopiaSeguridad_`)
 *
 * No toca SpreadsheetApp directamente: todo pasa por `SheetsRepository`.
 * Sin campos estáticos/privados de clase (T-045b).
 */

if (typeof require !== 'undefined') {
  try {
    const repoMod = require('./Repository');
    global.SheetsRepository = global.SheetsRepository || repoMod.SheetsRepository;
  } catch (e) {}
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
  } catch (e) {}
  try {
    const confMod = require('./Config');
    global.getFechaCorteImportacionConfig_ = global.getFechaCorteImportacionConfig_ || confMod.getFechaCorteImportacionConfig_;
    global.setFechaCorteImportacionConfig_ = global.setFechaCorteImportacionConfig_ || confMod.setFechaCorteImportacionConfig_;
  } catch (e) {}
  try {
    const libroMod = require('./Libro');
    global.aplicarMovimiento = global.aplicarMovimiento || libroMod.aplicarMovimiento;
    global.clonarEstadoLibro = global.clonarEstadoLibro || libroMod.clonarEstadoLibro;
  } catch (e) {}
  try {
    const movMod = require('./MovementService');
    global.MovementService = global.MovementService || movMod.MovementService;
  } catch (e) {}
  try {
    const cuadreMod = require('./CuadreService');
    global.CuadreService = global.CuadreService || cuadreMod.CuadreService;
  } catch (e) {}
  try {
    const nucMod = require('./RecuentoNucleo');
    Object.keys(nucMod).forEach(k => {
      if (global[k] === undefined) global[k] = nucMod[k];
    });
  } catch (e) {}
}

class RecuentoService {
  constructor(options = {}) {
    const opts = options || {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('./Repository').SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass() : null);
    this.lockService = opts.lockService || null;
    this.propertiesService = opts.propertiesService || null;
    this.clock = typeof opts.clock === 'function' ? opts.clock : (() => new Date());
    this.crearCopiaSeguridad = typeof opts.crearCopiaSeguridad === 'function' ? opts.crearCopiaSeguridad : null;
    this.backupOptions = opts.backupOptions || {};
    this.movementService = opts.movementService || null;
    this.cuadreService = opts.cuadreService || null;
    this.nuevoIdFn = typeof opts.nuevoId === 'function' ? opts.nuevoId : null;
    this.timeoutMs = Number(opts.timeoutMs) > 0 ? Number(opts.timeoutMs) : 30000;
  }

  _ahoraDate_() {
    const d = this.clock();
    return d instanceof Date ? d : new Date(d);
  }

  _ahoraIso_() {
    return this._ahoraDate_().toISOString();
  }

  _hoyIso_() {
    const d = this._ahoraDate_();
    const fn = typeof hoyMadrid === 'function'
      ? hoyMadrid
      : (typeof global !== 'undefined' && typeof global.hoyMadrid === 'function' ? global.hoyMadrid : null);
    if (fn) {
      try { return fn(d); } catch (e) {}
    }
    try {
      return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Europe/Madrid',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit'
      }).format(d);
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  _horaMadrid_(iso) {
    const d = iso ? new Date(iso) : this._ahoraDate_();
    if (isNaN(d.getTime())) return '';
    try {
      return new Intl.DateTimeFormat('es-ES', {
        timeZone: 'Europe/Madrid',
        hour: '2-digit',
        minute: '2-digit',
        hourCycle: 'h23'
      }).format(d);
    } catch (e) {
      return d.toISOString().slice(11, 16);
    }
  }

  _id_(prefijo) {
    if (this.nuevoIdFn) return this.nuevoIdFn(prefijo);
    const fn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof global !== 'undefined' && typeof global.nuevoId === 'function' ? global.nuevoId : null);
    if (fn) return fn(prefijo);
    throw new Error('nuevoId no está disponible.');
  }

  _getMovementService_() {
    if (this.movementService) return this.movementService;
    const Svc = typeof MovementService !== 'undefined'
      ? MovementService
      : (typeof require !== 'undefined' ? require('./MovementService').MovementService : null);
    if (!Svc) throw new Error('MovementService no está disponible.');
    return new Svc({ repository: this.repo, lockService: this.lockService });
  }

  _getLock_() {
    if (this.lockService) return this.lockService;
    if (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function') {
      return LockService.getScriptLock();
    }
    return null;
  }

  _conBloqueo_(fn) {
    const lock = this._getLock_();
    if (!lock) return fn();
    const ok = typeof lock.tryLock === 'function'
      ? lock.tryLock(this.timeoutMs)
      : (typeof lock.waitLock === 'function' ? (lock.waitLock(this.timeoutMs), true) : true);
    if (!ok) {
      throw new Error('Otro usuario está guardando un recuento ahora mismo. Inténtalo en unos segundos.');
    }
    try {
      return fn();
    } finally {
      try {
        if (typeof lock.releaseLock === 'function') lock.releaseLock();
      } catch (e) {}
    }
  }

  _getCorte_() {
    const fn = typeof getFechaCorteImportacionConfig_ === 'function'
      ? getFechaCorteImportacionConfig_
      : (typeof global !== 'undefined' && typeof global.getFechaCorteImportacionConfig_ === 'function' ? global.getFechaCorteImportacionConfig_ : null);
    if (!fn) return '';
    try {
      return String(fn({ propertiesService: this.propertiesService }) || '');
    } catch (e) {
      return '';
    }
  }

  _setCorte_(fecha) {
    const fn = typeof setFechaCorteImportacionConfig_ === 'function'
      ? setFechaCorteImportacionConfig_
      : (typeof global !== 'undefined' && typeof global.setFechaCorteImportacionConfig_ === 'function' ? global.setFechaCorteImportacionConfig_ : null);
    if (!fn) throw new Error('setFechaCorteImportacionConfig_ no está disponible.');
    return fn(fecha, { propertiesService: this.propertiesService });
  }

  _crearCopiaPrevia_() {
    const fn = this.crearCopiaSeguridad
      || (typeof crearCopiaSeguridad_ === 'function' ? crearCopiaSeguridad_ : null)
      || (typeof require !== 'undefined' ? require('./BackupService').crearCopiaSeguridad_ : null);
    if (typeof fn !== 'function') {
      throw new Error('No está disponible crearCopiaSeguridad_ para la copia previa.');
    }
    const opciones = Object.assign({}, this.backupOptions);
    if (!opciones.spreadsheet && this.repo && typeof this.repo.getSpreadsheet === 'function') {
      try { opciones.spreadsheet = this.repo.getSpreadsheet(); } catch (e) {}
    }
    const res = fn('PRE_STOCK_INICIAL', opciones);
    if (res && typeof res === 'object' && res.success === false) {
      throw new Error(res.error || 'No se pudo crear la copia de seguridad previa.');
    }
    return res;
  }

  _leerTabla_(metodo, fallback) {
    if (this.repo && typeof this.repo[metodo] === 'function') {
      try {
        const val = this.repo[metodo]();
        return Array.isArray(val) ? val : fallback;
      } catch (e) {
        return fallback;
      }
    }
    return fallback;
  }

  _cargarMapaVariedades_() {
    const mapa = new Map();
    const orden = [];
    const colores = {};

    // Reutilizar CuadreService.obtenerCuadre si existe para el orden y color de Inicio
    try {
      let cuadre = null;
      if (this.cuadreService && typeof this.cuadreService.obtenerCuadre === 'function') {
        cuadre = this.cuadreService.obtenerCuadre();
      } else {
        const Svc = typeof CuadreService !== 'undefined'
          ? CuadreService
          : (typeof require !== 'undefined' ? require('./CuadreService').CuadreService : null);
        if (Svc) cuadre = new Svc({ repository: this.repo }).obtenerCuadre();
      }
      if (cuadre && Array.isArray(cuadre.familias)) {
        for (const f of cuadre.familias) {
          const fam = String(f.familia || f.grupo || '').trim();
          if (!fam) continue;
          if (orden.indexOf(fam) === -1) orden.push(fam);
          if (f.color) colores[fam] = String(f.color);
          for (const a of (Array.isArray(f.articulos) ? f.articulos : [])) {
            const k = `${_recNorm_(a.articulo)}|${_recNorm_(a.envase)}`;
            if (fam !== 'SIN CLASIFICAR') mapa.set(k, fam);
          }
        }
      }
    } catch (e) {}

    // Completar desde MATRIZ_ARTICULO_ENVASE y MAESTRO para artículos sin stock reciente
    const matriz = this._leerTabla_('getMatrizArticuloEnvase', []);
    for (const m of matriz) {
      if (!m || m.activo === false || String(m.activo).toUpperCase() === 'FALSE') continue;
      const fam = String(m.grupo_comercial || '').trim();
      const art = _recNorm_(m.articulo);
      const env = _recNorm_(m.envase);
      if (fam && art && env) {
        const k = `${art}|${env}`;
        if (!mapa.has(k)) mapa.set(k, fam);
        if (orden.indexOf(fam) === -1) orden.push(fam);
      }
    }
    const maestro = this._leerTabla_('getMaestro', []);
    for (const m of maestro) {
      if (!m || m.activo === false || String(m.activo).toUpperCase() === 'FALSE') continue;
      const fam = String(m.grupo_comercial || '').trim();
      const art = _recNorm_(m.codigo_articulo);
      const env = _recNorm_(m.codigo_envase);
      if (fam && art && env) {
        const k = `${art}|${env}`;
        if (!mapa.has(k)) mapa.set(k, fam);
        if (orden.indexOf(fam) === -1) orden.push(fam);
      }
    }

    const resolver = (art, env) => {
      const k = `${_recNorm_(art)}|${_recNorm_(env)}`;
      if (mapa.has(k)) return mapa.get(k);
      // Fallback por artículo si existe otro envase en el mismo grupo
      const artN = _recNorm_(art);
      for (const [key, fam] of mapa.entries()) {
        if (key.startsWith(`${artN}|`)) return fam;
      }
      return 'SIN CLASIFICAR';
    };

    return { resolver, orden, colores };
  }

  _listarAgricultoresValidos_(capas) {
    const mapa = new Map();
    const agregar = (val) => {
      const limpio = String(val || '').trim();
      if (!limpio) return;
      const clave = _recNorm_(limpio);
      if (!mapa.has(clave)) mapa.set(clave, limpio);
    };
    for (const a of this._leerTabla_('getAgricultores', [])) {
      if (!a) continue;
      if (a.activo === false || String(a.activo).toUpperCase() === 'FALSE' || String(a.activo).toUpperCase() === 'NO') continue;
      const nombre = String(a.nombre || '').trim();
      const num = String(a.numero || '').trim();
      agregar(nombre || num);
    }
    for (const c of (Array.isArray(capas) ? capas : this._leerTabla_('getCapasFifo', []))) {
      if (!c) continue;
      agregar(c.proveedor);
    }
    return Array.from(mapa.values()).sort((a, b) => a.localeCompare(b, 'es'));
  }

  _listarCombinaciones_(capas) {
    const mapa = new Map();
    const reg = (artRaw, envRaw) => {
      const articulo = _recNorm_(artRaw);
      const envase = _recNorm_(envRaw);
      if (!articulo || !envase) return;
      const k = `${articulo}|${envase}`;
      if (!mapa.has(k)) mapa.set(k, { articulo, envase });
    };
    for (const c of this._leerTabla_('getCatalogo', [])) reg(c.articulo, c.envase);
    for (const m of this._leerTabla_('getMovimientos', [])) reg(m.codigo_articulo, m.codigo_envase);
    for (const c of (Array.isArray(capas) ? capas : this._leerTabla_('getCapasFifo', []))) reg(c.codigo_articulo, c.codigo_envase);
    for (const s of this._leerTabla_('getStockActual', [])) reg(s.codigo_articulo, s.codigo_envase);
    for (const h of this._leerTabla_('getHojasCasillas', [])) reg(h.articulo, h.envase);
    return Array.from(mapa.values()).sort((a, b) => (a.articulo + '|' + a.envase).localeCompare(b.articulo + '|' + b.envase, 'es'));
  }

  hayRecuentoAplicando() {
    const recuentos = this._leerTabla_('getRecuentos', []);
    const act = recuentos.find(r => r && String(r.estado || '').trim().toUpperCase() === 'APLICANDO');
    if (!act) return null;
    return {
      id_recuento: String(act.id_recuento || ''),
      tipo: String(act.tipo || 'GENERAL'),
      fecha: String(act.fecha || ''),
      corte: String(act.corte || ''),
      mensaje: 'El recuento está a medias. Terminar.'
    };
  }

  comprobarCubiertoPorRecuento(movimiento) {
    const recuentos = this._leerTabla_('getRecuentos', []);
    if (!recuentos.length) return { cubierto: false };
    const lineas = this._leerTabla_('getRecuentoLineas', []);
    return estaCubiertoPorRecuento_(movimiento, recuentos, lineas);
  }

  obtenerEstadoRecuento() {
    const recuentos = this._leerTabla_('getRecuentos', []);
    const lineas = this._leerTabla_('getRecuentoLineas', []);
    const capas = this._leerTabla_('getCapasFifo', []);
    const { resolver, orden, colores } = this._cargarMapaVariedades_();
    const hoy = this._hoyIso_();

    const lineasPorRec = new Map();
    for (const l of lineas) {
      const idR = String(l.id_recuento || '').trim();
      if (!lineasPorRec.has(idR)) lineasPorRec.set(idR, []);
      lineasPorRec.get(idR).push(l);
    }

    // Última fecha contada por variedad (excluye NO_LLEGO y vacías)
    const ultimaPorVar = new Map();
    const aplicados = recuentos.filter(r => r && r.estado === 'APLICADO');
    for (const r of aplicados) {
      const f = String(r.fecha || '');
      for (const l of (lineasPorRec.get(r.id_recuento) || [])) {
        if (parsearValorContadoRecuento_(l.cajas_contadas).tipo !== 'NUMERO') continue;
        const v = String(l.variedad || '').trim();
        if (!v) continue;
        if (!ultimaPorVar.has(v) || f > ultimaPorVar.get(v)) {
          ultimaPorVar.set(v, f);
        }
      }
    }

    // Variedades activas + conocidas
    const partidasActivas = agruparCapasPorPartidaRecuento_(capas);
    const varsSet = new Set(orden);
    const partidasPorVar = new Map();
    for (const p of partidasActivas) {
      const v = resolver(p.articulo, p.envase);
      varsSet.add(v);
      partidasPorVar.set(v, (partidasPorVar.get(v) || 0) + 1);
    }

    const variedades = Array.from(varsSet)
      .filter(v => (partidasPorVar.get(v) || 0) > 0 || orden.indexOf(v) !== -1)
      .map(v => ({
        variedad: v,
        color: colores[v] || '',
        partidas: partidasPorVar.get(v) || 0,
        ultima_fecha: ultimaPorVar.get(v) || ''
      }));

    // Borradores / aplicando
    const borradorGen = recuentos.find(r => r && r.tipo === 'GENERAL' && (r.estado === 'BORRADOR' || r.estado === 'APLICANDO')) || null;
    const borradoresVar = recuentos.filter(r => r && r.tipo === 'VARIEDAD' && (r.estado === 'BORRADOR' || r.estado === 'APLICANDO'));

    const aplicando = this.hayRecuentoAplicando();

    // Historial (aplicados y deshechos, más reciente primero)
    const historial = recuentos
      .filter(r => r && (r.estado === 'APLICADO' || r.estado === 'DESHECHO'))
      .slice()
      .sort((a, b) => String(b.fecha_hora || '').localeCompare(String(a.fecha_hora || '')))
      .slice(0, 30)
      .map(r => {
        const cerr = _recParseCerrados_(r.cerrados);
        return {
          id_recuento: r.id_recuento,
          tipo: r.tipo,
          alcance: cerr.alcance || r.tipo,
          estado: r.estado,
          fecha: r.fecha,
          corte: r.corte,
          creado_por: r.creado_por,
          aplicado_por: r.aplicado_por,
          fecha_hora: r.fecha_hora,
          cajas_app: Number(r.cajas_app || 0),
          cajas_contadas: Number(r.cajas_contadas || 0),
          cajas_faltan: Number(r.cajas_faltan || 0),
          cajas_sobran: Number(r.cajas_sobran || 0),
          punto_partida: Boolean(cerr.punto_partida)
        };
      });

    // Último aplicado para poder ofrecer «Deshacer» solo en el último (G.1)
    const ultimoAplicado = historial.find(h => h.estado === 'APLICADO') || null;

    return {
      success: true,
      fecha_hoy: hoy,
      corte_actual: this._getCorte_(),
      hay_aplicando: aplicando,
      borrador_general: borradorGen ? {
        id_recuento: borradorGen.id_recuento,
        estado: borradorGen.estado,
        fecha: borradorGen.fecha,
        creado_por: borradorGen.creado_por,
        lineas_totales: (lineasPorRec.get(borradorGen.id_recuento) || []).length,
        lineas_contadas: (lineasPorRec.get(borradorGen.id_recuento) || []).filter(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO').length
      } : null,
      borradores_variedad: borradoresVar.map(r => ({
        id_recuento: r.id_recuento,
        estado: r.estado,
        fecha: r.fecha,
        variedad: ((lineasPorRec.get(r.id_recuento) || [])[0] || {}).variedad || ''
      })),
      variedades,
      se_estan_acabando: calcularSeEstanAcabando_(capas, resolver),
      historial,
      ultimo_aplicado_id: ultimoAplicado ? ultimoAplicado.id_recuento : '',
      agricultores: this._listarAgricultoresValidos_(capas),
      combinaciones: this._listarCombinaciones_(capas)
    };
  }

  abrirRecuento(params, usuario) {
    const p = params && typeof params === 'object' ? params : {};
    const tipo = String(p.tipo || 'GENERAL').trim().toUpperCase();
    if (tipo !== 'GENERAL' && tipo !== 'VARIEDAD') {
      throw new Error('Tipo de recuento no válido. Usa GENERAL o VARIEDAD.');
    }
    const variedadPedida = String(p.variedad || '').trim();
    if (tipo === 'VARIEDAD' && !variedadPedida) {
      throw new Error('Debes elegir una variedad.');
    }
    const fecha = _recFechaIso_(p.fecha) || this._hoyIso_();
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';

    return this._conBloqueo_(() => {
      const recuentos = this._leerTabla_('getRecuentos', []);
      const lineas = this._leerTabla_('getRecuentoLineas', []);
      const capas = this._leerTabla_('getCapasFifo', []);
      const { resolver } = this._cargarMapaVariedades_();

      if (tipo === 'GENERAL') {
        const existente = recuentos.find(r => r && r.tipo === 'GENERAL' && (r.estado === 'BORRADOR' || r.estado === 'APLICANDO'));
        if (existente) {
          return {
            success: true,
            reutilizado: true,
            id_recuento: existente.id_recuento,
            tipo: 'GENERAL',
            estado: existente.estado,
            fecha: existente.fecha
          };
        }
      } else {
        const existente = recuentos.find(r => {
          if (!r || r.tipo !== 'VARIEDAD' || r.estado !== 'BORRADOR') return false;
          const cerr = _recParseCerrados_(r.cerrados);
          if (cerr.alcance === 'PARTIDA') return false;
          const ls = lineas.filter(l => l.id_recuento === r.id_recuento);
          return ls.some(l => String(l.variedad || '') === variedadPedida);
        });
        if (existente) {
          return {
            success: true,
            reutilizado: true,
            id_recuento: existente.id_recuento,
            tipo: 'VARIEDAD',
            variedad: variedadPedida,
            estado: existente.estado,
            fecha: existente.fecha
          };
        }
      }

      const idRec = this._id_('REC');
      const ahora = this._ahoraIso_();
      const partidas = agruparCapasPorPartidaRecuento_(capas);
      const nuevasLineas = [];
      for (const pt of partidas) {
        const varPt = resolver(pt.articulo, pt.envase);
        if (tipo === 'VARIEDAD' && varPt !== variedadPedida) continue;
        nuevasLineas.push({
          id_linea: this._id_('RL'),
          id_recuento: idRec,
          variedad: varPt,
          articulo: pt.articulo,
          envase: pt.envase,
          agricultor: pt.agricultor,
          fecha_entrada: pt.fecha_entrada,
          cajas_app: pt.cajas_app,
          cajas_contadas: '',
          solo_total: 'NO',
          contado_por: '',
          fecha_hora: ''
        });
      }

      const nuevoRec = {
        id_recuento: idRec,
        tipo,
        estado: 'BORRADOR',
        fecha,
        corte: '',
        corte_anterior: '',
        creado_por: user,
        aplicado_por: '',
        fecha_hora: ahora,
        cajas_app: 0,
        cajas_contadas: 0,
        cajas_faltan: 0,
        cajas_sobran: 0,
        cerrados: JSON.stringify({ alcance: tipo, deudas: [], pendientes: [], versiones: [], punto_partida: false })
      };

      this.repo.saveRecuentos(recuentos.concat([nuevoRec]));
      if (nuevasLineas.length > 0) {
        this.repo.saveRecuentoLineas(lineas.concat(nuevasLineas));
      }

      return {
        success: true,
        reutilizado: false,
        id_recuento: idRec,
        tipo,
        variedad: variedadPedida,
        estado: 'BORRADOR',
        fecha,
        lineas_creadas: nuevasLineas.length
      };
    });
  }

  obtenerHojaRecuento(idRecuento, variedad) {
    const idR = String(idRecuento || '').trim();
    const recuentos = this._leerTabla_('getRecuentos', []);
    const rec = recuentos.find(r => r && r.id_recuento === idR);
    if (!rec) throw new Error('No se encontró el recuento indicado.');

    const todasLineas = this._leerTabla_('getRecuentoLineas', []).filter(l => l.id_recuento === idR);
    const vPedida = String(variedad || '').trim();
    const filtradas = vPedida ? todasLineas.filter(l => String(l.variedad || '') === vPedida) : todasLineas;

    // B.2: NO enviar cajas_app mientras cajas_contadas esté vacío.
    const lineasSeguras = filtradas.map(l => {
      const parsed = parsearValorContadoRecuento_(l.cajas_contadas);
      const revelada = parsed.tipo === 'NUMERO';
      const cajasApp = Number(l.cajas_app || 0);
      return {
        id_linea: l.id_linea,
        variedad: l.variedad,
        articulo: l.articulo,
        envase: l.envase,
        agricultor: l.agricultor,
        fecha_entrada: l.fecha_entrada,
        cajas_contadas: l.cajas_contadas,
        solo_total: l.solo_total,
        contado_por: l.contado_por,
        fecha_hora: l.fecha_hora,
        cajas_app: revelada ? cajasApp : null,
        diferencia: revelada ? (parsed.valor - cajasApp) : null
      };
    });

    // Última edición de esta variedad para detección de conflicto (B.7)
    let ultimaEd = null;
    for (const l of filtradas) {
      if (l.fecha_hora && (!ultimaEd || l.fecha_hora > ultimaEd.fecha_hora)) {
        ultimaEd = { contado_por: l.contado_por || '', fecha_hora: l.fecha_hora };
      }
    }

    return {
      success: true,
      recuento: {
        id_recuento: rec.id_recuento,
        tipo: rec.tipo,
        estado: rec.estado,
        fecha: rec.fecha
      },
      variedad: vPedida,
      version_vista: ultimaEd ? ultimaEd.fecha_hora : '',
      ultimo_editor: ultimaEd,
      lineas: lineasSeguras
    };
  }

  guardarVariedadRecuento(idRecuento, variedad, lineasInput, usuario, opciones) {
    const idR = String(idRecuento || '').trim();
    const vPedida = String(variedad || '').trim();
    const opts = opciones && typeof opciones === 'object' ? opciones : {};
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';
    const hoy = this._hoyIso_();
    const entrada = Array.isArray(lineasInput) ? lineasInput : [];

    return this._conBloqueo_(() => {
      const recuentos = this._leerTabla_('getRecuentos', []);
      const rec = recuentos.find(r => r && r.id_recuento === idR);
      if (!rec) throw new Error('No se encontró el recuento indicado.');
      if (rec.estado !== 'BORRADOR') {
        return { success: false, errorCode: 'ESTADO_NO_EDITABLE', error: 'Este recuento ya no está en borrador.' };
      }

      const todasLineas = this._leerTabla_('getRecuentoLineas', []);
      const deEstaVar = todasLineas.filter(l => l.id_recuento === idR && (!vPedida || String(l.variedad || '') === vPedida));

      // B.7: control de concurrencia entre dos personas contando la misma variedad
      let ultimaActual = null;
      for (const l of deEstaVar) {
        if (l.fecha_hora && (!ultimaActual || l.fecha_hora > ultimaActual.fecha_hora)) {
          ultimaActual = { contado_por: String(l.contado_por || ''), fecha_hora: String(l.fecha_hora) };
        }
      }
      if (
        !opts.sobrescribir &&
        opts.versionVista !== undefined &&
        ultimaActual &&
        ultimaActual.fecha_hora &&
        ultimaActual.fecha_hora !== String(opts.versionVista || '') &&
        ultimaActual.contado_por &&
        ultimaActual.contado_por !== user
      ) {
        const hhmm = this._horaMadrid_(ultimaActual.fecha_hora);
        return {
          success: false,
          errorCode: 'CONFLICTO_VARIEDAD',
          contado_por: ultimaActual.contado_por,
          hora: hhmm,
          version_actual: ultimaActual.fecha_hora,
          error: `${ultimaActual.contado_por} ya la contó a las ${hhmm}.`
        };
      }

      const capas = this._leerTabla_('getCapasFifo', []);
      const agricultoresValidos = new Set(this._listarAgricultoresValidos_(capas).map(a => _recNorm_(a)));
      agricultoresValidos.add(_recNorm_(RECUENTO_SIN_SABER_));

      const ahora = this._ahoraIso_();
      const mapLineas = new Map();
      const otrasLineas = [];
      for (const l of todasLineas) {
        if (l.id_recuento === idR && (!vPedida || String(l.variedad || '') === vPedida)) {
          const clave = String(l.solo_total || '').toUpperCase() === 'SI'
            ? `SOLO|${_recClaveArtEnv_(l.articulo, l.envase)}`
            : `PART|${_recClavePartida_(l.articulo, l.envase, l.agricultor, l.fecha_entrada)}`;
          mapLineas.set(clave, Object.assign({}, l));
        } else {
          otrasLineas.push(l);
        }
      }

      // Validar y aplicar cada línea recibida (B.4: si ya existe la partida, se actualiza su fila)
      const reveladas = {};
      for (const raw of entrada) {
        if (!raw || typeof raw !== 'object') continue;
        const art = _recNorm_(raw.articulo);
        const env = _recNorm_(raw.envase);
        if (!art || !env) throw new Error('Falta artículo o envase en una línea del recuento.');

        const soloTotal = String(raw.solo_total || '').trim().toUpperCase() === 'SI' || raw.solo_total === true;
        const parsed = parsearValorContadoRecuento_(raw.cajas_contadas);
        if (parsed.tipo === 'INVALIDO') {
          throw new Error(`Cantidad no válida en ${_recNombreLegible_(art)}: "${raw.cajas_contadas}".`);
        }
        if (parsed.tipo === 'NO_LLEGO' && rec.tipo === 'GENERAL') {
          throw new Error('«No llego» solo se permite al contar una variedad, no en el recuento general.');
        }

        let agr = '';
        let fe = '';
        let clave = '';
        if (soloTotal) {
          agr = RECUENTO_SIN_SABER_;
          fe = rec.fecha;
          clave = `SOLO|${_recClaveArtEnv_(art, env)}`;
        } else {
          agr = sanearTextoRecuento_(raw.agricultor, 80);
          fe = _recFechaIso_(raw.fecha_entrada);
          if (!fe || fe > hoy) {
            throw new Error(`El día de entrada no es válido o es futuro (${raw.fecha_entrada || ''}).`);
          }
          if (!agr || !agricultoresValidos.has(_recNorm_(agr))) {
            throw new Error(`El agricultor "${agr}" no está en la lista. Elígelo del buscador.`);
          }
          clave = `PART|${_recClavePartida_(art, env, agr, fe)}`;
        }

        const valorGuardar = parsed.tipo === 'VACIO'
          ? ''
          : (parsed.tipo === 'NO_LLEGO' ? RECUENTO_NO_LLEGO_ : String(parsed.valor));

        const existente = mapLineas.get(clave);
        if (existente) {
          existente.cajas_contadas = valorGuardar;
          existente.contado_por = user;
          existente.fecha_hora = ahora;
          mapLineas.set(clave, existente);
        } else {
          // Calcular cajas_app actual solo para la nueva fila
          const appCalc = soloTotal
            ? capas.filter(c => String(c.estado_capa || '').toUpperCase() === 'ACTIVA' && _recNorm_(c.codigo_articulo) === art && _recNorm_(c.codigo_envase) === env)
                .reduce((s, c) => s + Number(c.cajas_restantes || 0), 0)
            : capas.filter(c => String(c.estado_capa || '').toUpperCase() === 'ACTIVA' && _recClavePartida_(c.codigo_articulo, c.codigo_envase, c.proveedor, c.fecha_capa) === _recClavePartida_(art, env, agr, fe))
                .reduce((s, c) => s + Number(c.cajas_restantes || 0), 0);
          mapLineas.set(clave, {
            id_linea: this._id_('RL'),
            id_recuento: idR,
            variedad: sanearTextoRecuento_(raw.variedad || vPedida || 'SIN CLASIFICAR', 80),
            articulo: art,
            envase: env,
            agricultor: agr,
            fecha_entrada: fe,
            cajas_app: appCalc,
            cajas_contadas: valorGuardar,
            solo_total: soloTotal ? 'SI' : 'NO',
            contado_por: user,
            fecha_hora: ahora
          });
        }

        if (parsed.tipo === 'NUMERO') {
          const objL = mapLineas.get(clave);
          reveladas[clave] = {
            cajas_app: Number(objL.cajas_app || 0),
            cajas_contadas: parsed.valor,
            diferencia: parsed.valor - Number(objL.cajas_app || 0)
          };
        }
      }

      const varLineasFinal = Array.from(mapLineas.values());
      this.repo.saveRecuentoLineas(otrasLineas.concat(varLineasFinal));

      const plan = construirPlanRecuento_({
        idRecuento: idR,
        tipo: rec.tipo,
        fechaRecuento: rec.fecha,
        usuario: user,
        ahoraIso: ahora,
        lineas: varLineasFinal,
        capas
      });

      return {
        success: true,
        id_recuento: idR,
        variedad: vPedida,
        version_vista: ahora,
        cajas_app_por_clave: reveladas,
        sin_contar: plan.sin_contar,
        diferencias_grandes: plan.diferencias_grandes
      };
    });
  }

  /**
   * «Se están acabando» (T-095 B.10): aplica al instante un recuento de alcance PARTIDA.
   * No toca otras partidas del mismo artículo ni cierra deudas de artículo completo.
   */
  aplicarSeEstanAcabando(partida, respuesta, usuario) {
    const p = partida && typeof partida === 'object' ? partida : {};
    const r = respuesta && typeof respuesta === 'object' ? respuesta : {};
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';
    const art = _recNorm_(p.articulo);
    const env = _recNorm_(p.envase);
    const agr = String(p.agricultor || '').trim();
    const fe = _recFechaIso_(p.fecha_entrada);
    if (!art || !env || !fe) throw new Error('Faltan datos de la partida.');

    const tipoResp = String(r.tipo || '').trim().toUpperCase();
    const capas = this._leerTabla_('getCapasFifo', []);
    const matched = capas.filter(c =>
      c && String(c.estado_capa || '').toUpperCase() === 'ACTIVA' &&
      _recClavePartida_(c.codigo_articulo, c.codigo_envase, c.proveedor, c.fecha_capa) === _recClavePartida_(art, env, agr, fe)
    );
    const appActual = matched.reduce((s, c) => s + Number(c.cajas_restantes || 0), 0);

    let cajasContadas;
    if (tipoResp === 'IGUAL') {
      cajasContadas = appActual;
    } else if (tipoResp === 'NO_QUEDA') {
      cajasContadas = 0;
    } else if (tipoResp === 'CANTIDAD') {
      const parsed = parsearValorContadoRecuento_(r.cajas);
      if (parsed.tipo !== 'NUMERO') throw new Error('Cantidad contada no válida.');
      cajasContadas = parsed.valor;
    } else {
      throw new Error('Respuesta no válida para «Se están acabando».');
    }

    const { resolver } = this._cargarMapaVariedades_();
    const variedad = String(p.variedad || resolver(art, env) || 'SIN CLASIFICAR');
    const idRec = this._id_('REC');
    const hoy = this._hoyIso_();
    const ahora = this._ahoraIso_();

    this._conBloqueo_(() => {
      const recuentos = this._leerTabla_('getRecuentos', []);
      const lineas = this._leerTabla_('getRecuentoLineas', []);
      const nuevoRec = {
        id_recuento: idRec,
        tipo: 'VARIEDAD',
        estado: 'BORRADOR',
        fecha: hoy,
        corte: '',
        corte_anterior: '',
        creado_por: user,
        aplicado_por: '',
        fecha_hora: ahora,
        cajas_app: appActual,
        cajas_contadas: cajasContadas,
        cajas_faltan: 0,
        cajas_sobran: 0,
        cerrados: JSON.stringify({ alcance: 'PARTIDA', deudas: [], pendientes: [], versiones: [], punto_partida: false })
      };
      const nuevaLinea = {
        id_linea: this._id_('RL'),
        id_recuento: idRec,
        variedad,
        articulo: art,
        envase: env,
        agricultor: agr,
        fecha_entrada: fe,
        cajas_app: appActual,
        cajas_contadas: String(cajasContadas),
        solo_total: 'NO',
        contado_por: user,
        fecha_hora: ahora
      };
      this.repo.saveRecuentos(recuentos.concat([nuevoRec]));
      this.repo.saveRecuentoLineas(lineas.concat([nuevaLinea]));
    });

    const prev = this.previsualizarRecuento(idRec, {});
    return this.aplicarRecuento(idRec, prev.huella_previa, '', user);
  }

  _calcularCerradosCandidatos_(rec, corte, plan) {
    const cerrPrev = _recParseCerrados_(rec.cerrados);
    if (cerrPrev.alcance === 'PARTIDA') {
      return { deudas: [], pendientes: [], versiones: [] };
    }
    const confs = this._leerTabla_('getConfeccionesPendientes', []);
    const pends = this._leerTabla_('getPendientes', []);
    const vers = this._leerTabla_('getVersionesDocumento', []);
    const artSet = new Set(plan.articulos_contados || []);

    const deudas = [];
    for (const c of confs) {
      if (!c) continue;
      const est = String(c.estado || 'PENDIENTE').trim().toUpperCase();
      if (est !== 'PENDIENTE') continue;
      if (rec.tipo === 'GENERAL') {
        const fc = _recFechaIso_(c.fecha || c.fecha_negocio || c.creada_en);
        if (!corte || !fc || fc <= corte) deudas.push(String(c.id || ''));
      } else {
        // Solo las deudas de los artículos contados en esta variedad
        const dests = Array.isArray(c.destinos) ? c.destinos : (() => { try { return JSON.parse(c.destinos_json || '[]'); } catch (e) { return []; } })();
        const toca = dests.some(d => artSet.has(_recClaveArtEnv_(d.articulo || d.codigo_articulo || d.destino_articulo, d.envase || d.codigo_envase || d.destino_envase)))
          || artSet.has(_recClaveArtEnv_(c.destino_articulo || c.articulo || c.codigo_articulo, c.destino_envase || c.envase || c.codigo_envase));
        const fc = _recFechaIso_(c.fecha || c.fecha_negocio || c.creada_en);
        if (toca && (!fc || fc <= _recFechaIso_(rec.fecha))) deudas.push(String(c.id || ''));
      }
    }

    const pendientes = [];
    const versiones = [];
    if (rec.tipo === 'GENERAL') {
      for (const p of pends) {
        if (!p) continue;
        const est = String(p.estado || 'PENDIENTE').trim().toUpperCase();
        if (est !== 'PENDIENTE' && est !== 'ABIERTA' && est !== 'ABIERTO') continue;
        const fp = _recFechaIso_(p.fecha_negocio || p.fecha_alta);
        if (!corte || !fp || fp <= corte) pendientes.push(String(p.id_pendiente || ''));
      }
      for (const v of vers) {
        if (!v) continue;
        const est = String(v.estado || 'PENDIENTE').trim().toUpperCase();
        if (est !== 'PENDIENTE' && est !== 'ABIERTA' && est !== 'ABIERTO') continue;
        const fv = _recFechaIso_(v.fecha_alta);
        if (!corte || !fv || fv <= corte) versiones.push(String(v.id_version || ''));
      }
    }

    return {
      deudas: deudas.filter(Boolean),
      pendientes: pendientes.filter(Boolean),
      versiones: versiones.filter(Boolean)
    };
  }

  previsualizarRecuento(idRecuento, opciones) {
    const idR = String(idRecuento || '').trim();
    const opts = opciones && typeof opciones === 'object' ? opciones : {};
    const recuentos = this._leerTabla_('getRecuentos', []);
    const rec = recuentos.find(r => r && r.id_recuento === idR);
    if (!rec) throw new Error('No se encontró el recuento indicado.');

    const lineas = this._leerTabla_('getRecuentoLineas', []).filter(l => l.id_recuento === idR);
    const capas = this._leerTabla_('getCapasFifo', []);
    const docs = this._leerTabla_('getDocumentos', []);
    const { resolver } = this._cargarMapaVariedades_();

    const corteActual = this._getCorte_();
    let corte = '';
    if (rec.tipo === 'GENERAL') {
      const modo = String(opts.modoCorte || 'FIN_DIA').trim().toUpperCase();
      const fechaRef = _recFechaIso_(opts.fechaCorteRef || opts.corte || rec.fecha || this._hoyIso_());
      corte = opts.corte && !opts.modoCorte ? _recFechaIso_(opts.corte) : calcularCorteRecuento_(modo, fechaRef);
    }

    const corteValido = rec.tipo !== 'GENERAL' || !corteActual || !corte || corte >= corteActual;

    const variedadesConocidas = rec.tipo === 'GENERAL'
      ? Array.from(new Set(agruparCapasPorPartidaRecuento_(capas).map(p => resolver(p.articulo, p.envase))))
      : [];

    const plan = construirPlanRecuento_({
      idRecuento: idR,
      tipo: rec.tipo,
      fechaRecuento: rec.fecha,
      lineas,
      capas,
      variedadesConocidas
    });

    const cerrados = this._calcularCerradosCandidatos_(rec, corte, plan);
    const docsPost = rec.tipo === 'GENERAL' && corte
      ? detectarDocumentosPosterioresAlCorte_(docs, corte)
      : { salidas: [], entradas: [] };
    const huella = calcularHuellaRecuento_(rec, lineas, capas, corte);

    return {
      success: true,
      id_recuento: idR,
      tipo: rec.tipo,
      estado: rec.estado,
      fecha: rec.fecha,
      corte,
      corte_actual: corteActual,
      corte_valido: corteValido,
      cajas_app: plan.cajas_app,
      cajas_contadas: plan.cajas_contadas,
      cajas_faltan: plan.cajas_faltan,
      cajas_sobran: plan.cajas_sobran,
      por_variedad: plan.por_variedad,
      diferencias_partidas: plan.diferencias_partidas,
      diferencias_grandes: plan.diferencias_grandes,
      variedades_sin_contar: plan.variedades_sin_contar,
      sin_contar: plan.sin_contar,
      a_cerrar: {
        deudas: cerrados.deudas.length,
        pendientes: cerrados.pendientes.length,
        versiones: cerrados.versiones.length
      },
      documentos_posteriores: docsPost,
      huella_previa: huella,
      puede_aplicar: corteValido && (rec.tipo !== 'GENERAL' || plan.variedades_sin_contar.length === 0)
    };
  }

  _hayHuecoAntesDeCorte_(docs, corte) {
    if (!corte) return false;
    const fechas = [];
    for (const d of (Array.isArray(docs) ? docs : [])) {
      if (!d) continue;
      const est = String(d.estado_proceso || '').toUpperCase();
      if (est === 'ANULADO' || est === 'ERROR') continue;
      const f = _recFechaIso_(d.fecha_documento || d.dia_carga);
      if (f && f <= corte) fechas.push(f);
    }
    if (fechas.length === 0) return true;
    fechas.sort();
    const ultima = fechas[fechas.length - 1];
    const msDiff = Date.parse(`${corte}T12:00:00Z`) - Date.parse(`${ultima}T12:00:00Z`);
    return msDiff > 24 * 60 * 60 * 1000;
  }

  aplicarRecuento(idRecuento, huellaPrevia, corteInput, usuario, opciones) {
    const idR = String(idRecuento || '').trim();
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';
    const opts = opciones && typeof opciones === 'object' ? opciones : {};

    return this._conBloqueo_(() => {
      const recuentos = this._leerTabla_('getRecuentos', []);
      const idxRec = recuentos.findIndex(r => r && r.id_recuento === idR);
      if (idxRec < 0) throw new Error('No se encontró el recuento indicado.');
      const rec = recuentos[idxRec];

      if (rec.estado === 'APLICADO') {
        return {
          success: true,
          idempotente: true,
          id_recuento: idR,
          estado: 'APLICADO',
          corte: rec.corte,
          cajas_app: Number(rec.cajas_app || 0),
          cajas_contadas: Number(rec.cajas_contadas || 0),
          cajas_faltan: Number(rec.cajas_faltan || 0),
          cajas_sobran: Number(rec.cajas_sobran || 0)
        };
      }
      if (rec.estado === 'DESHECHO') {
        return { success: false, errorCode: 'RECUENTO_DESHECHO', error: 'Este recuento ya fue deshecho.' };
      }

      const movSvc = this._getMovementService_();
      const lineas = this._leerTabla_('getRecuentoLineas', []).filter(l => l.id_recuento === idR);
      const { estado: estadoActual, movimientos: movsExistentes } = movSvc._cargarEstado();
      const docs = this._leerTabla_('getDocumentos', []);
      const corteActual = this._getCorte_();
      const corte = rec.tipo === 'GENERAL'
        ? _recFechaIso_(corteInput || rec.corte || rec.fecha || this._hoyIso_())
        : '';

      const { resolver } = this._cargarMapaVariedades_();
      const variedadesConocidas = rec.tipo === 'GENERAL'
        ? Array.from(new Set(agruparCapasPorPartidaRecuento_(estadoActual.capas).map(p => resolver(p.articulo, p.envase))))
        : [];

      const ahora = this._ahoraIso_();
      const docRef = `RECUENTO:${idR}`;
      const yaHayMovs = (Array.isArray(movsExistentes) ? movsExistentes : []).some(m => m && String(m.id_documento_ref || '') === docRef);
      const recuperando = rec.estado === 'APLICANDO';

      let plan = construirPlanRecuento_({
        idRecuento: idR,
        tipo: rec.tipo,
        fechaRecuento: rec.fecha,
        usuario: user,
        ahoraIso: ahora,
        lineas,
        capas: estadoActual.capas,
        variedadesConocidas
      });

      if (!recuperando) {
        // Comprobaciones estrictas antes de empezar (D.4, D.5, C.3)
        if (rec.tipo === 'GENERAL' && corteActual && corte && corte < corteActual) {
          return {
            success: false,
            errorCode: 'CORTE_HACIA_ATRAS',
            error: `El corte no puede ir hacia atrás. Ya existe un corte en el ${_recFmtDdMm_(corteActual)}.`
          };
        }
        if (rec.tipo === 'GENERAL' && plan.variedades_sin_contar.length > 0) {
          return {
            success: false,
            errorCode: 'VARIEDADES_SIN_CONTAR',
            variedades_sin_contar: plan.variedades_sin_contar,
            error: `Faltan variedades por contar: ${plan.variedades_sin_contar.join(', ')}.`
          };
        }
        const huellaActual = calcularHuellaRecuento_(rec, lineas, estadoActual.capas, corte);
        if (huellaPrevia && String(huellaPrevia) !== huellaActual) {
          return {
            success: false,
            errorCode: 'RECUENTO_CAMBIADO',
            huella_actual: huellaActual,
            error: 'Algo cambió en lo contado o en el stock antes de confirmar. Vuelve a revisar.'
          };
        }

        // E.1: copia de seguridad previa en GENERAL (si falla, NO se escribe nada)
        if (rec.tipo === 'GENERAL') {
          this._crearCopiaPrevia_();
        }

        // E.6: marcar APLICANDO antes de tocar movimientos
        rec.estado = 'APLICANDO';
        rec.corte = corte;
        rec.corte_anterior = corteActual;
        rec.aplicado_por = user;
        rec.fecha_hora = ahora;
        rec.cajas_app = plan.cajas_app;
        rec.cajas_contadas = plan.cajas_contadas;
        rec.cajas_faltan = plan.cajas_faltan;
        rec.cajas_sobran = plan.cajas_sobran;
        this.repo.saveRecuentos(recuentos);
      }

      // Paso 2: aplicar movimientos en memoria y persistir en UN solo _persistir
      // (Si recuperando && yaHayMovs, NO se vuelven a crear los movimientos; solo se rehacen los derivados)
      let estadoFinal = estadoActual;
      if (!yaHayMovs && plan.movimientos.length > 0) {
        const movsConCapas = [];
        for (const mov of plan.movimientos) {
          const res = aplicarMovimiento(estadoFinal, mov);
          if (!res.ok) {
            throw new Error(`No se pudo aplicar el recuento: ${res.error}`);
          }
          if (res.capaCreada && res.capaCreada.id_capa) {
            mov.id_capa_creada = res.capaCreada.id_capa;
          }
          estadoFinal = res.estado;
          movsConCapas.push(mov);
        }
        movSvc._persistir({
          movimientos: movsConCapas,
          movimientosExistentes: movsExistentes,
          estado: estadoFinal,
          ultimoMovimientoId: movsConCapas[movsConCapas.length - 1].id_movimiento
        });
      } else if (recuperando && yaHayMovs && typeof movSvc.rebuildStock === 'function') {
        try {
          movSvc.rebuildStock();
        } catch (e) {}
      }

      // Paso 4: cerrar deudas, pendientes y versiones viejas SIN mover stock (NO llamar a saldarDeudas_)
      const cerradosPrev = _recParseCerrados_(rec.cerrados);
      const cerradosCand = this._calcularCerradosCandidatos_(rec, corte, plan);
      const cerradosFinal = {
        alcance: cerradosPrev.alcance || rec.tipo,
        deudas: Array.from(new Set((cerradosPrev.deudas || []).concat(cerradosCand.deudas))),
        pendientes: Array.from(new Set((cerradosPrev.pendientes || []).concat(cerradosCand.pendientes))),
        versiones: Array.from(new Set((cerradosPrev.versiones || []).concat(cerradosCand.versiones))),
        punto_partida: rec.tipo === 'GENERAL' ? this._hayHuecoAntesDeCorte_(docs, corte) : false
      };
      const notaCierre = `Cubierto por el recuento del ${_recFmtDdMm_(rec.fecha)}`;

      if (cerradosFinal.deudas.length > 0 && this.repo && typeof this.repo.saveConfeccionesPendientes === 'function') {
        const setD = new Set(cerradosFinal.deudas);
        const confs = this._leerTabla_('getConfeccionesPendientes', []);
        let mod = false;
        for (const c of confs) {
          if (c && setD.has(String(c.id || '')) && String(c.estado || 'PENDIENTE').toUpperCase() === 'PENDIENTE') {
            c.estado = 'DESCARTADA';
            c.resuelta_por = user;
            c.resuelta_en = ahora;
            c.nota = notaCierre;
            mod = true;
          }
        }
        if (mod) this.repo.saveConfeccionesPendientes(confs);
      }

      if (cerradosFinal.pendientes.length > 0 && this.repo && typeof this.repo.savePendientes === 'function') {
        const setP = new Set(cerradosFinal.pendientes);
        const pends = this._leerTabla_('getPendientes', []);
        let mod = false;
        for (const p of pends) {
          if (p && setP.has(String(p.id_pendiente || '')) && String(p.estado || '').toUpperCase() !== 'RESUELTA') {
            p.estado = 'RESUELTA';
            p.fecha_resolucion = ahora;
            p.motivo = p.motivo ? `${p.motivo} · ${notaCierre}` : notaCierre;
            mod = true;
          }
        }
        if (mod) this.repo.savePendientes(pends);
      }

      if (cerradosFinal.versiones.length > 0 && this.repo && typeof this.repo.saveVersionesDocumento === 'function') {
        const setV = new Set(cerradosFinal.versiones);
        const vers = this._leerTabla_('getVersionesDocumento', []);
        let mod = false;
        for (const v of vers) {
          if (v && setV.has(String(v.id_version || '')) && String(v.estado || '').toUpperCase() !== 'DESCARTADA') {
            v.estado = 'DESCARTADA';
            v.fecha_resolucion = ahora;
            v.usuario = user;
            v.motivo = notaCierre;
            mod = true;
          }
        }
        if (mod) this.repo.saveVersionesDocumento(vers);
      }

      // H.4: añadir CUADRES y CUADRE_LINEAS por artículo con estado_revision cerrado (no van a Revisar diferencias)
      const cuadresExist = this._leerTabla_('getCuadres', []);
      const yaHayCuadre = cuadresExist.some(c => c && String(c.id_cuadre || '') === `C-${idR}`);
      if (!yaHayCuadre && plan.lineas_cuadre.length > 0) {
        if (this.repo && typeof this.repo.appendCuadre === 'function') {
          this.repo.appendCuadre({
            id_cuadre: `C-${idR}`,
            familia: rec.tipo === 'GENERAL' ? 'RECUENTO_GENERAL' : String((plan.por_variedad[0] && plan.por_variedad[0].variedad) || 'VARIEDAD'),
            fecha_hora: ahora,
            usuario: user,
            lineas_contadas: plan.lineas_cuadre.length,
            lineas_con_diferencia: plan.lineas_cuadre.filter(x => x.diferencia !== 0).length,
            cajas_diferencia: plan.cajas_sobran - plan.cajas_faltan,
            ids_ajustes: plan.movimientos.map(m => m.id_movimiento).join(',')
          });
        }
        if (this.repo && typeof this.repo.appendCuadreLineas === 'function') {
          const filasCL = plan.lineas_cuadre.map(lc => ({
            id_linea_cuadre: this._id_('CL'),
            id_cuadre: `C-${idR}`,
            fecha: rec.fecha,
            familia: lc.variedad,
            articulo: lc.articulo,
            envase: lc.envase,
            deberia: lc.cajas_app,
            hay: lc.cajas_contadas,
            diferencia: lc.diferencia,
            id_ajuste_cuadre: '',
            estado_revision: 'CERRADO',
            id_confirmacion: idR,
            tipo_resolucion: 'RECUENTO',
            ids_movimientos: '',
            id_reproceso: '',
            fecha_hora: ahora,
            usuario: user,
            causa: '',
            nota_causa: ''
          }));
          this.repo.appendCuadreLineas(filasCL);
        }
      }

      // Cerrar registro como APLICADO
      rec.estado = 'APLICADO';
      rec.corte = corte;
      rec.corte_anterior = rec.corte_anterior || corteActual;
      rec.cerrados = JSON.stringify(cerradosFinal);
      rec.aplicado_por = user;
      rec.fecha_hora = rec.fecha_hora || ahora;
      this.repo.saveRecuentos(recuentos);

      // Paso 5 (E.5): guardar el corte LO ÚLTIMO DE TODO en GENERAL
      if (rec.tipo === 'GENERAL' && corte) {
        this._setCorte_(corte);
      }

      return {
        success: true,
        idempotente: false,
        recuperado: recuperando,
        id_recuento: idR,
        tipo: rec.tipo,
        estado: 'APLICADO',
        fecha: rec.fecha,
        corte,
        cajas_app: Number(rec.cajas_app || 0),
        cajas_contadas: Number(rec.cajas_contadas || 0),
        cajas_faltan: Number(rec.cajas_faltan || 0),
        cajas_sobran: Number(rec.cajas_sobran || 0),
        movimientos_creados: yaHayMovs ? 0 : plan.movimientos.length,
        cerrados: {
          deudas: cerradosFinal.deudas.length,
          pendientes: cerradosFinal.pendientes.length,
          versiones: cerradosFinal.versiones.length
        },
        punto_partida: cerradosFinal.punto_partida
      };
    });
  }

  deshacerRecuento(idRecuento, motivo, usuario) {
    const idR = String(idRecuento || '').trim();
    const user = String(usuario || 'SISTEMA').trim() || 'SISTEMA';
    const motivoLimpio = sanearTextoRecuento_(motivo || 'Deshecho por el responsable', 150);

    return this._conBloqueo_(() => {
      const recuentos = this._leerTabla_('getRecuentos', []);
      const idx = recuentos.findIndex(r => r && r.id_recuento === idR);
      if (idx < 0) throw new Error('No se encontró el recuento indicado.');
      const rec = recuentos[idx];
      if (rec.estado !== 'APLICADO') {
        return { success: false, errorCode: 'NO_APLICADO', error: 'Solo se puede deshacer un recuento aplicado.' };
      }

      // G.1: solo el último aplicado
      const aplicados = recuentos
        .filter(r => r && r.estado === 'APLICADO')
        .sort((a, b) => String(b.fecha_hora || '').localeCompare(String(a.fecha_hora || '')));
      if (aplicados[0] && aplicados[0].id_recuento !== idR) {
        return { success: false, errorCode: 'NO_ES_ULTIMO', error: 'Solo se puede deshacer el último recuento.' };
      }

      const movSvc = this._getMovementService_();
      const { estado, movimientos } = movSvc._cargarEstado();
      const docRef = `RECUENTO:${idR}`;
      const movsRec = movimientos.filter(m => m && String(m.id_documento_ref || '') === docRef);

      const lineas = this._leerTabla_('getRecuentoLineas', []).filter(l => l.id_recuento === idR);
      const artSet = new Set(lineas
        .filter(l => parsearValorContadoRecuento_(l.cajas_contadas).tipo === 'NUMERO')
        .map(l => _recClaveArtEnv_(l.articulo, l.envase)));

      // G.1: comprobar si hubo movimientos después para cualquiera de sus artículos.
      // Se prioriza `secuencia` (orden monótono del libro) para evitar falsos positivos por desfase de reloj.
      const seqMaxRec = movsRec.reduce((mx, m) => Math.max(mx, Number(m.secuencia || 0)), 0);
      const seqMaxAntes = movimientos.reduce((mx, m) => {
        if (!m || String(m.id_documento_ref || '') === docRef) return mx;
        return Math.max(mx, Number(m.secuencia || 0));
      }, 0);
      const fechaHoraRec = String(rec.fecha_hora || '');
      const movPosterior = movimientos.some(m => {
        if (!m) return false;
        if (String(m.id_documento_ref || '') === docRef) return false;
        if (String(m.id_documento_ref || '') === `DESHACER_RECUENTO:${idR}`) return false;
        if (!artSet.has(_recClaveArtEnv_(m.codigo_articulo, m.codigo_envase))) return false;
        if (seqMaxRec > 0) return Number(m.secuencia || 0) > seqMaxRec;
        if (seqMaxAntes > 0 && fechaHoraRec && String(m.fecha_hora || '') > fechaHoraRec) return true;
        return false;
      });
      if (movPosterior) {
        return {
          success: false,
          errorCode: 'MOVIMIENTOS_POSTERIORES',
          error: 'Ya ha habido movimientos. Cuenta otra vez.'
        };
      }

      // G.2: movimientos contrarios en un solo _persistir
      const ahora = this._ahoraIso_();
      const hoy = this._hoyIso_();
      const invMovs = construirMovimientosDeshacerRecuento_(movsRec, idR, motivoLimpio, user, ahora, hoy);
      let estadoFinal = estado;
      for (const m of invMovs) {
        const res = aplicarMovimiento(estadoFinal, m);
        if (!res.ok) {
          throw new Error(`No se pudo deshacer el recuento: ${res.error}`);
        }
        estadoFinal = res.estado;
      }
      if (invMovs.length > 0) {
        movSvc._persistir({
          movimientos: invMovs,
          movimientosExistentes: movimientos,
          estado: estadoFinal,
          ultimoMovimientoId: invMovs[invMovs.length - 1].id_movimiento
        });
      }

      // Reabrir lo que cerró
      const cerrados = _recParseCerrados_(rec.cerrados);
      if (Array.isArray(cerrados.deudas) && cerrados.deudas.length > 0 && this.repo && typeof this.repo.saveConfeccionesPendientes === 'function') {
        const setD = new Set(cerrados.deudas);
        const confs = this._leerTabla_('getConfeccionesPendientes', []);
        let mod = false;
        for (const c of confs) {
          if (c && setD.has(String(c.id || '')) && String(c.estado || '').toUpperCase() === 'DESCARTADA') {
            c.estado = 'PENDIENTE';
            c.resuelta_por = '';
            c.resuelta_en = '';
            c.nota = '';
            mod = true;
          }
        }
        if (mod) this.repo.saveConfeccionesPendientes(confs);
      }
      if (Array.isArray(cerrados.pendientes) && cerrados.pendientes.length > 0 && this.repo && typeof this.repo.savePendientes === 'function') {
        const setP = new Set(cerrados.pendientes);
        const pends = this._leerTabla_('getPendientes', []);
        let mod = false;
        for (const p of pends) {
          if (p && setP.has(String(p.id_pendiente || '')) && String(p.estado || '').toUpperCase() === 'RESUELTA') {
            p.estado = 'PENDIENTE';
            p.fecha_resolucion = '';
            mod = true;
          }
        }
        if (mod) this.repo.savePendientes(pends);
      }
      if (Array.isArray(cerrados.versiones) && cerrados.versiones.length > 0 && this.repo && typeof this.repo.saveVersionesDocumento === 'function') {
        const setV = new Set(cerrados.versiones);
        const vers = this._leerTabla_('getVersionesDocumento', []);
        let mod = false;
        for (const v of vers) {
          if (v && setV.has(String(v.id_version || '')) && String(v.estado || '').toUpperCase() === 'DESCARTADA') {
            v.estado = 'PENDIENTE';
            v.fecha_resolucion = '';
            v.usuario = '';
            v.motivo = '';
            mod = true;
          }
        }
        if (mod) this.repo.saveVersionesDocumento(vers);
      }

      // Devolver el corte anterior (si fue GENERAL)
      if (rec.tipo === 'GENERAL') {
        this._setCorte_(String(rec.corte_anterior || ''));
      }

      rec.estado = 'DESHECHO';
      this.repo.saveRecuentos(recuentos);

      return {
        success: true,
        id_recuento: idR,
        estado: 'DESHECHO',
        corte_restaurado: rec.tipo === 'GENERAL' ? String(rec.corte_anterior || '') : '',
        movimientos_inversos: invMovs.length
      };
    });
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = { RecuentoService };
}
