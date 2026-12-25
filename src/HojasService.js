/**
 * STOCK-LIGHT — HojasService.js (T-089)
 *
 * Servicio de lectura y confirmación de hojas del muelle:
 * - Prepara las 4 hojas (AGRICULTORES, HOJAS_LECTURAS, HOJAS_MUELLE, HOJAS_LINEAS)
 *   y la carpeta privada de Drive «STOCK LIGHT HOJAS».
 * - Ejecuta dos lecturas en paralelo con UrlFetchApp.fetchAll (láminas + hoja entera).
 * - Registra cada lectura en HOJAS_LECTURAS y su gasto en LOG_IA bajo LockService.
 * - Confirma, lista, anula (solo añadir filas) y resume métricas sin tocar el stock.
 *
 * Sin campos estáticos/privados de clase (T-045b) y auxiliares terminados en "_".
 */

const HOJAS_SVC_MODS_NODE_ = (typeof module !== 'undefined' && module.exports) ? {
  nucleo: require('./HojasNucleo'),
  agente: require('./agente/AgenteService'),
  repo: require('./Repository'),
  seguridad: require('./Seguridad'),
  fechas: require('./Fechas'),
  ids: require('./Ids')
} : null;

const HOJAS_CARPETA_DRIVE_ = 'STOCK LIGHT HOJAS';
const HOJAS_DRIVE_FOLDER_PROP_ = 'HOJAS_DRIVE_FOLDER_ID';
const HOJAS_TABLAS_REQUERIDAS_ = ['AGRICULTORES', 'HOJAS_LECTURAS', 'HOJAS_MUELLE', 'HOJAS_LINEAS'];

function _hojasNucleo_() {
  if (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.nucleo) return HOJAS_SVC_MODS_NODE_.nucleo;
  return {
    sanearCeldaHoja_,
    sanearEstructuraHoja_,
    tipoHojaPorCodigo_,
    validarEntradaLeerHoja_,
    construirPayloadLecturaA_,
    construirPayloadLecturaB_,
    extraerCamposRespuestaIa_,
    normalizarValorCampoHoja_,
    esValorValidoTipoHoja_,
    juntarLecturasHoja_,
    HOJAS_SIN_KILOS_POR_PLANTILLA_,
    HOJAS_NOMBRES_PLANTILLA_,
    HOJAS_CAMPOS_CABECERA_PLANTILLA_,
    obtenerEsquemaCabeceraPlantilla_,
    completarCabeceraFaltanteHoja_,
    nombreLegiblePlantillaHoja_,
    esProductoSinKilosHoja_,
    formatearFechaHoraMadridHoja_,
    normalizarFechaIsoHoja_,
    normalizarFechaDdMmHoja_,
    esFechaCalendarioIso_,
    reconstruirCabeceraHoja_,
    calcularHuellaHoja_,
    ultimosEstadosHojasMuelle_,
    comprobarHojaConfirmacion_,
    ordenarHojasParaRevisar_,
    resumenLecturasHojas_
  };
}

function _hojasAgenteMod_() {
  if (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.agente) return HOJAS_SVC_MODS_NODE_.agente;
  return {
    AgenteService,
    HOJAS_MODELO_DEFECTO_,
    HOJAS_MODELOS_DISPONIBLES_,
    calcularCosteAgente_,
    prepararPeticionModelo_,
    interpretarRespuestaModelo_,
    _agenteSanitizarSinClave_
  };
}

function _hojasUsuarioActual_() {
  if (typeof usuarioActual_ === 'function') return usuarioActual_();
  if (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.seguridad) return HOJAS_SVC_MODS_NODE_.seguridad.usuarioActual_();
  return 'SIN_IDENTIFICAR';
}

function _hojasRolActual_() {
  if (typeof rolActual_ === 'function') return rolActual_();
  if (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.seguridad) return HOJAS_SVC_MODS_NODE_.seguridad.rolActual_();
  return '';
}

function _hojasNuevoId_(prefijo) {
  if (typeof nuevoId === 'function') return nuevoId(prefijo);
  if (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.ids) return HOJAS_SVC_MODS_NODE_.ids.nuevoId(prefijo);
  return prefijo + '-' + Math.random().toString(36).slice(2, 10);
}

function _hojasHoyIso_(reloj) {
  const fn = typeof hoyMadrid === 'function'
    ? hoyMadrid
    : (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.fechas ? HOJAS_SVC_MODS_NODE_.fechas.hoyMadrid : null);
  if (fn) {
    try { return String(fn(reloj || undefined) || '').slice(0, 10); } catch (e) {}
  }
  const d = typeof reloj === 'function' ? new Date(reloj()) : (reloj instanceof Date ? reloj : new Date());
  return (isNaN(d.getTime()) ? new Date() : d).toISOString().slice(0, 10);
}

function _hojasAhoraDate_(reloj) {
  if (typeof reloj === 'function') {
    const d = new Date(reloj());
    if (!isNaN(d.getTime())) return d;
  } else if (reloj instanceof Date && !isNaN(reloj.getTime())) {
    return reloj;
  }
  return new Date();
}

function _hojasNombreFoto_(fechaDate, codigo, idLectura) {
  const nucleo = _hojasNucleo_();
  const d = fechaDate instanceof Date ? fechaDate : new Date();
  const f = nucleo.formatearFechaHoraMadridHoja_(d);
  return `${f.iso}_${f.hhmmArchivo}_${codigo}_${idLectura}.jpg`;
}

class HojasService {
  constructor(options = {}) {
    const opts = options && typeof options === 'object' ? options : {};
    const RepoClass = typeof SheetsRepository !== 'undefined'
      ? SheetsRepository
      : (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.repo ? HOJAS_SVC_MODS_NODE_.repo.SheetsRepository : null);
    this.repo = opts.repository || (RepoClass ? new RepoClass() : null);
    if (!this.repo) {
      throw new Error('SheetsRepository no está disponible en HojasService.');
    }
    this.propertiesService = opts.propertiesService
      || (typeof PropertiesService !== 'undefined' && PropertiesService && typeof PropertiesService.getScriptProperties === 'function'
        ? PropertiesService.getScriptProperties()
        : null);
    this.lockService = opts.lockService
      || (typeof LockService !== 'undefined' && LockService && typeof LockService.getScriptLock === 'function'
        ? LockService.getScriptLock()
        : null);
    this.driveApp = opts.driveApp || (typeof DriveApp !== 'undefined' ? DriveApp : null);
    this.urlFetchApp = opts.urlFetchApp || (typeof UrlFetchApp !== 'undefined' ? UrlFetchApp : null);
    this.utilities = opts.utilities || (typeof Utilities !== 'undefined' ? Utilities : null);
    this.reloj = opts.reloj || opts.clock || null;

    const agenteMod = _hojasAgenteMod_();
    this.agenteService = opts.agenteService || new agenteMod.AgenteService({
      repository: this.repo,
      propertiesService: this.propertiesService,
      lockService: this.lockService,
      urlFetchApp: this.urlFetchApp,
      reloj: this.reloj
    });
  }

  _conBloqueo_(fn) {
    const lock = this.lockService && typeof this.lockService.getScriptLock === 'function'
      ? this.lockService.getScriptLock()
      : this.lockService;
    if (!lock) return fn();
    let adquirido = false;
    try {
      if (typeof lock.waitLock === 'function') {
        const res = lock.waitLock(30000);
        if (res === false) throw new Error('No se pudo obtener el bloqueo de hojas del muelle.');
        adquirido = true;
      } else if (typeof lock.tryLock === 'function') {
        adquirido = lock.tryLock(30000);
        if (!adquirido) throw new Error('No se pudo obtener el bloqueo de hojas del muelle.');
      }
      return fn();
    } finally {
      if (adquirido && typeof lock.releaseLock === 'function') {
        try { lock.releaseLock(); } catch (e) {}
      }
    }
  }

  _schemaDefs_() {
    if (typeof SCHEMA_DEFINITIONS !== 'undefined' && SCHEMA_DEFINITIONS) return SCHEMA_DEFINITIONS;
    if (HOJAS_SVC_MODS_NODE_ && HOJAS_SVC_MODS_NODE_.repo) return HOJAS_SVC_MODS_NODE_.repo.SCHEMA_DEFINITIONS;
    return {};
  }

  /**
   * Crea las 4 hojas nuevas si faltan y la carpeta privada de Drive «STOCK LIGHT HOJAS» (B.5).
   * Es idempotente: repetirla no cambia nada.
   */
  prepararHojasMuelle() {
    const ss = this.repo.getSpreadsheet();
    if (!ss) throw new Error('No se pudo abrir la hoja de cálculo.');
    const defs = this._schemaDefs_();
    const hojasCreadas = [];
    const yaEstaban = [];

    for (let i = 0; i < HOJAS_TABLAS_REQUERIDAS_.length; i++) {
      const nombre = HOJAS_TABLAS_REQUERIDAS_[i];
      if (ss.getSheetByName(nombre)) {
        yaEstaban.push(nombre);
      } else {
        const cols = defs[nombre];
        const sheet = ss.insertSheet(nombre);
        if (Array.isArray(cols) && cols.length > 0) {
          sheet.getRange(1, 1, 1, cols.length).setValues([cols]);
          if (typeof sheet.setFrozenRows === 'function') sheet.setFrozenRows(1);
        }
        hojasCreadas.push(nombre);
      }
    }

    let carpetaId = '';
    let carpetaCreada = false;
    if (this.propertiesService && typeof this.propertiesService.getProperty === 'function') {
      carpetaId = String(this.propertiesService.getProperty(HOJAS_DRIVE_FOLDER_PROP_) || '').trim();
    }

    if (this.driveApp) {
      let folder = null;
      if (carpetaId && typeof this.driveApp.getFolderById === 'function') {
        try { folder = this.driveApp.getFolderById(carpetaId); } catch (e) { folder = null; }
      }
      if (!folder && typeof this.driveApp.getFoldersByName === 'function') {
        const it = this.driveApp.getFoldersByName(HOJAS_CARPETA_DRIVE_);
        if (it && typeof it.hasNext === 'function' && it.hasNext()) {
          folder = it.next();
        }
      }
      if (!folder && typeof this.driveApp.createFolder === 'function') {
        folder = this.driveApp.createFolder(HOJAS_CARPETA_DRIVE_);
        carpetaCreada = true;
      }
      if (folder && typeof folder.getId === 'function') {
        carpetaId = String(folder.getId() || '').trim();
        if (carpetaId && this.propertiesService && typeof this.propertiesService.setProperty === 'function') {
          this.propertiesService.setProperty(HOJAS_DRIVE_FOLDER_PROP_, carpetaId);
        }
      }
    }

    return {
      ok: true,
      hojas_creadas: hojasCreadas,
      ya_estaban: yaEstaban,
      carpeta_nombre: HOJAS_CARPETA_DRIVE_,
      carpeta_id: carpetaId,
      carpeta_creada: carpetaCreada,
      sin_cambios: hojasCreadas.length === 0 && !carpetaCreada
    };
  }

  _verificarPreparado_() {
    const ss = this.repo.getSpreadsheet();
    if (!ss) throw new Error('Falta preparar las hojas del muelle.');
    for (let i = 0; i < HOJAS_TABLAS_REQUERIDAS_.length; i++) {
      if (!ss.getSheetByName(HOJAS_TABLAS_REQUERIDAS_[i])) {
        throw new Error('Falta preparar las hojas del muelle.');
      }
    }
  }

  _guardarFotoDrive_(hojaBase64, nombreArchivo) {
    if (!this.driveApp) throw new Error('DriveApp no disponible');
    let folder = null;
    const propId = this.propertiesService && typeof this.propertiesService.getProperty === 'function'
      ? String(this.propertiesService.getProperty(HOJAS_DRIVE_FOLDER_PROP_) || '').trim()
      : '';
    if (propId && typeof this.driveApp.getFolderById === 'function') {
      try { folder = this.driveApp.getFolderById(propId); } catch (e) { folder = null; }
    }
    if (!folder && typeof this.driveApp.getFoldersByName === 'function') {
      const it = this.driveApp.getFoldersByName(HOJAS_CARPETA_DRIVE_);
      if (it && typeof it.hasNext === 'function' && it.hasNext()) {
        folder = it.next();
      }
    }
    if (!folder) throw new Error('No se encontró la carpeta de fotos en Drive.');

    let file = null;
    if (this.utilities && typeof this.utilities.base64Decode === 'function' && typeof this.utilities.newBlob === 'function') {
      const bytes = this.utilities.base64Decode(hojaBase64);
      const blob = this.utilities.newBlob(bytes, 'image/jpeg', nombreArchivo);
      file = folder.createFile(blob);
    } else if (typeof folder.createFile === 'function') {
      file = folder.createFile(nombreArchivo, hojaBase64, 'image/jpeg');
    }
    return file && typeof file.getId === 'function' ? String(file.getId() || '') : '';
  }

  _mapaAgricultores_() {
    const lista = this.repo.getAgricultores ? this.repo.getAgricultores() : [];
    const mapa = {};
    for (let i = 0; i < lista.length; i++) {
      const a = lista[i];
      if (!a) continue;
      const act = a.activo === undefined || a.activo === null || a.activo === '' ? true
        : (a.activo !== false && String(a.activo).trim().toUpperCase() !== 'NO' && String(a.activo).trim().toUpperCase() !== 'FALSE' && String(a.activo).trim() !== '0');
      if (!act) continue;
      const num = String(a.numero === undefined || a.numero === null ? '' : a.numero).trim();
      if (num) {
        mapa[num] = String(a.nombre || '').trim();
        mapa[String(Number(num))] = String(a.nombre || '').trim();
      }
    }
    return { lista, mapa };
  }

  /**
   * Lee una hoja del muelle con doble lectura en paralelo (C + D + E).
   *
   * @param {Object} datosEntrada
   * @returns {Object}
   */
  leerHoja(datosEntrada) {
    const nucleo = _hojasNucleo_();
    const agenteMod = _hojasAgenteMod_();

    // 1. Validar entrada ANTES de gastar ni tocar Drive (C.2)
    const val = nucleo.validarEntradaLeerHoja_(datosEntrada);
    if (!val.ok) {
      throw new Error(val.error || 'Datos de hoja no válidos.');
    }
    const datos = val.datos;
    this._verificarPreparado_();

    const inicioMs = _hojasAhoraDate_(this.reloj).getTime();
    const ahora = _hojasAhoraDate_(this.reloj);
    const hoyIso = _hojasHoyIso_(this.reloj);
    const idLectura = _hojasNuevoId_('LEC');
    const usuario = _hojasUsuarioActual_();
    const rol = _hojasRolActual_();
    const avisosSalida = datos.avisos.slice();

    // 2. Guardar hoja enderezada en Drive (sin compartir); si falla, avisar y seguir (C.3)
    let idFoto = '';
    try {
      const nombreFoto = _hojasNombreFoto_(ahora, datos.codigo, idLectura);
      idFoto = this._guardarFotoDrive_(datos.hoja, nombreFoto);
    } catch (errDrive) {
      avisosSalida.push('No se pudo guardar la foto en Drive.');
    }

    // 3. Configuración del servidor (nunca del navegador) (A.1, A.3)
    const cfg = this.agenteService._leerConfig_();
    const modelo = cfg.modelo_hojas || agenteMod.HOJAS_MODELO_DEFECTO_;
    const resumenMes = this.agenteService._resumenMesLog_();

    let motivoSinIa = '';
    if (!cfg.activo) {
      motivoSinIa = 'La lectura con IA está desactivada en Configuración → Asistente. Puedes escribir los números a mano.';
    } else if (!cfg.tiene_clave) {
      motivoSinIa = 'No hay clave de IA configurada. Puedes escribir los números a mano.';
    } else if (resumenMes.gasto_mes_usd >= cfg.tope_usd_mes) {
      motivoSinIa = 'Se ha alcanzado el tope de gasto mensual de la IA. Puedes escribir los números a mano.';
    }

    let resA = null;
    let resB = null;
    let errorIa = '';
    let tokEnt = 0;
    let tokSal = 0;
    let costeUsd = 0;

    if (motivoSinIa) {
      errorIa = motivoSinIa;
      avisosSalida.push(motivoSinIa);
    } else {
      // 4. Dos lecturas en paralelo con UrlFetchApp.fetchAll (C.4)
      const payloadA = nucleo.construirPayloadLecturaA_(modelo, datos.laminas, datos.campos);
      const payloadB = nucleo.construirPayloadLecturaB_(modelo, datos.hoja, datos.campos, datos.filas);
      const prepA = agenteMod.prepararPeticionModelo_(payloadA, { propertiesService: this.propertiesService });
      const prepB = agenteMod.prepararPeticionModelo_(payloadB, { propertiesService: this.propertiesService });

      const apiKey = prepA.apiKey;
      let httpResps = [null, null];
      try {
        if (this.urlFetchApp && typeof this.urlFetchApp.fetchAll === 'function') {
          httpResps = this.urlFetchApp.fetchAll([prepA.request, prepB.request]);
        } else if (this.urlFetchApp && typeof this.urlFetchApp.fetch === 'function') {
          httpResps = [
            this.urlFetchApp.fetch(prepA.url, prepA.request),
            this.urlFetchApp.fetch(prepB.url, prepB.request)
          ];
        } else {
          throw new Error('UrlFetchApp no disponible.');
        }
      } catch (errRed) {
        const msg = agenteMod._agenteSanitizarSinClave_(errRed && errRed.message ? errRed.message : String(errRed), apiKey);
        errorIa = 'No se pudo conectar con la IA: ' + msg;
      }

      const erroresLlamada = [];
      if (!errorIa) {
        try {
          const jsonA = agenteMod.interpretarRespuestaModelo_(httpResps[0], apiKey);
          resA = nucleo.extraerCamposRespuestaIa_(jsonA, datos.campos);
          tokEnt += resA.tokens_entrada;
          tokSal += resA.tokens_salida;
          if (!resA.ok) erroresLlamada.push('A:' + resA.error);
        } catch (errA) {
          erroresLlamada.push('A:' + agenteMod._agenteSanitizarSinClave_(errA && errA.mensajePersona ? errA.mensajePersona : 'ERROR', apiKey));
          resA = null;
        }

        try {
          const jsonB = agenteMod.interpretarRespuestaModelo_(httpResps[1], apiKey);
          resB = nucleo.extraerCamposRespuestaIa_(jsonB, datos.campos);
          tokEnt += resB.tokens_entrada;
          tokSal += resB.tokens_salida;
          if (!resB.ok) erroresLlamada.push('B:' + resB.error);
        } catch (errB) {
          erroresLlamada.push('B:' + agenteMod._agenteSanitizarSinClave_(errB && errB.mensajePersona ? errB.mensajePersona : 'ERROR', apiKey));
          resB = null;
        }

        if (erroresLlamada.length > 0) {
          errorIa = erroresLlamada.join('; ');
          if ((!resA || !resA.ok) && (!resB || !resB.ok)) {
            avisosSalida.push('La IA no pudo leer esta hoja. Puedes escribir los números a mano.');
          } else {
            avisosSalida.push('Solo completó una de las dos lecturas: revisa todos los números.');
          }
        }
      } else {
        avisosSalida.push('La IA no pudo leer esta hoja. Puedes escribir los números a mano.');
      }

      costeUsd = agenteMod.calcularCosteAgente_(modelo, tokEnt, tokSal, cfg.precios);
    }

    // 5. Fusionar lecturas A y B (D) + marcar dígitos de cabecera que el lector no vio (T-089 R2 P1)
    const fusionBase = nucleo.juntarLecturasHoja_(datos.campos, resA, resB);
    const fusion = nucleo.completarCabeceraFaltanteHoja_(datos.codigo, datos.campos, fusionBase);
    const camposSaneados = nucleo.sanearEstructuraHoja_(fusion.campos);

    const valoresPropuestos = {};
    for (const id of Object.keys(camposSaneados)) {
      valoresPropuestos[id] = camposSaneados[id].p;
    }
    const cabecera = nucleo.reconstruirCabeceraHoja_(datos.codigo, datos.campos, valoresPropuestos, hoyIso);
    const agInfo = this._mapaAgricultores_();
    const nombreAgricultor = cabecera.agricultor ? (agInfo.mapa[cabecera.agricultor] || '') : '';

    const duracionMs = Math.max(0, _hojasAhoraDate_(this.reloj).getTime() - inicioMs);

    // 6. Registrar en HOJAS_LECTURAS y en LOG_IA bajo bloqueo (A.4, B.2)
    const filaLectura = {
      id_lectura: idLectura,
      fecha_hora: ahora.toISOString(),
      usuario: nucleo.sanearCeldaHoja_(usuario, 120),
      codigo: datos.codigo,
      version_lector: datos.version_lector,
      modelo: motivoSinIa ? 'manual' : modelo,
      campos: JSON.stringify(camposSaneados),
      avisos: nucleo.sanearCeldaHoja_(avisosSalida.join(' | '), 500),
      id_foto: nucleo.sanearCeldaHoja_(idFoto, 120),
      tokens_entrada: tokEnt,
      tokens_salida: tokSal,
      coste_usd: costeUsd,
      duracion_ms: duracionMs,
      error: nucleo.sanearCeldaHoja_(agenteMod._agenteSanitizarSinClave_(errorIa, cfg._apiKey), 400)
    };

    this._conBloqueo_(() => {
      this.repo.appendHojasLecturas([filaLectura]);
    });

    if (!motivoSinIa) {
      this.agenteService._registrarLogIa_({
        fecha_hora: ahora.toISOString(),
        usuario,
        rol,
        pregunta: 'HOJA ' + datos.codigo,
        respuesta: idLectura + ' · dudas=' + fusion.dudas,
        herramientas: 'HOJAS_LECTURA_DOBLE',
        vueltas: 2,
        tokens_entrada: tokEnt,
        tokens_salida: tokSal,
        coste_usd: costeUsd,
        modelo,
        duracion_ms: duracionMs,
        error: filaLectura.error
      }, cfg._apiKey);
    }

    return {
      ok: true,
      id_lectura: idLectura,
      codigo: datos.codigo,
      nombre_plantilla: nucleo.nombreLegiblePlantillaHoja_(datos.codigo),
      tipo: nucleo.tipoHojaPorCodigo_(datos.codigo),
      modelo: filaLectura.modelo,
      sin_ia: Boolean(motivoSinIa || ((!resA || !resA.ok) && (!resB || !resB.ok))),
      motivo_sin_ia: motivoSinIa || '',
      id_foto: idFoto,
      campos: camposSaneados,
      filas_tachadas: fusion.filas_tachadas,
      dudas: fusion.dudas,
      cabecera: Object.assign({}, cabecera, { agricultor_nombre: nombreAgricultor }),
      avisos: avisosSalida,
      agricultores: agInfo.mapa,
      tokens_entrada: tokEnt,
      tokens_salida: tokSal,
      coste_usd: costeUsd,
      duracion_ms: duracionMs
    };
  }

  /**
   * Confirma una hoja revisada por una persona y guarda HOJAS_MUELLE + HOJAS_LINEAS (F.1, F.2).
   *
   * @param {string} idLectura
   * @param {Object} valores - { codigo, fecha, agricultor, numero_hoja, sigue, campos, lineas, avisos_lector, filas_doble_columna }
   * @param {Object} [opciones={}] - { aceptar_avisos?: boolean }
   * @returns {Object}
   */
  confirmarHoja(idLectura, valores, opciones = {}) {
    const nucleo = _hojasNucleo_();
    this._verificarPreparado_();

    const idLec = String(idLectura || '').trim();
    if (!idLec) throw new Error('Falta el identificador de lectura.');
    if (!valores || typeof valores !== 'object') throw new Error('Faltan los valores confirmados.');

    const aceptarAvisos = Boolean(opciones && opciones.aceptar_avisos);
    const usuario = nucleo.sanearCeldaHoja_(_hojasUsuarioActual_(), 120);
    const hoyIso = _hojasHoyIso_(this.reloj);
    const ahora = _hojasAhoraDate_(this.reloj);

    return this._conBloqueo_(() => {
      const lecturas = this.repo.getHojasLecturas();
      const lec = lecturas.find(l => String(l.id_lectura || '') === idLec) || null;
      if (!lec) throw new Error('No se encontró la lectura indicada.');

      const codigo = nucleo.sanearCeldaHoja_(lec.codigo || valores.codigo || '', 60);
      const tipoHoja = nucleo.tipoHojaPorCodigo_(codigo);
      const fecha = nucleo.sanearCeldaHoja_(nucleo.normalizarFechaIsoHoja_(valores.fecha), 20);
      const agricultor = nucleo.sanearCeldaHoja_(valores.agricultor, 20);
      const numeroHoja = nucleo.sanearCeldaHoja_(valores.numero_hoja || '1', 10) || '1';
      const sigue = String(valores.sigue || 'NO').trim().toUpperCase() === 'SI' ? 'SI' : 'NO';
      const avisosLector = Array.isArray(valores.avisos_lector)
        ? valores.avisos_lector.map(a => nucleo.sanearCeldaHoja_(a, 120))
        : (lec.avisos ? String(lec.avisos).split('|').map(s => s.trim()).filter(Boolean) : []);

      const lineasLimpias = (Array.isArray(valores.lineas) ? valores.lineas : []).map((l, idx) => {
        const rawCj = l && l.cajas_raw !== undefined ? l.cajas_raw : (l ? l.cajas : '');
        const numCj = Number(String(rawCj === undefined || rawCj === null ? '' : rawCj).replace(',', '.'));
        const rawKg = l && l.kilos !== undefined && l.kilos !== null ? String(l.kilos).replace(',', '.') : '';
        const numKg = rawKg ? Number(rawKg) : 0;
        const rawHechas = l && l.cajas_hechas !== undefined && l.cajas_hechas !== null ? String(l.cajas_hechas).replace(',', '.') : '';
        const rawDestrio = l && l.destrio !== undefined && l.destrio !== null ? String(l.destrio).replace(',', '.') : '';
        return {
          fila: Number(l && l.fila) || (idx + 1),
          producto: nucleo.sanearCeldaHoja_(l && l.producto, 120),
          columna: nucleo.sanearCeldaHoja_(l && l.columna, 80),
          agricultor: nucleo.sanearCeldaHoja_(l && l.agricultor !== undefined && l.agricultor !== '' ? l.agricultor : agricultor, 20),
          fecha,
          cajas_raw: rawCj,
          cajas: Number.isInteger(numCj) && numCj >= 1 && numCj <= 999 ? numCj : 0,
          kilos: Number.isFinite(numKg) && numKg > 0 ? numKg : 0,
          pale: nucleo.sanearCeldaHoja_(l && l.pale, 40),
          marcas: nucleo.sanearCeldaHoja_(Array.isArray(l && l.marcas) ? l.marcas.join(', ') : (l && l.marcas), 200),
          fecha_entrada: nucleo.sanearCeldaHoja_(nucleo.normalizarFechaDdMmHoja_(l && l.fecha_entrada), 20),
          cajas_hechas: rawHechas && Number.isFinite(Number(rawHechas)) ? Number(rawHechas) : 0,
          destrio: rawDestrio && Number.isFinite(Number(rawDestrio)) ? Number(rawDestrio) : 0,
          sin_kilos_gris: Boolean(l && l.sin_kilos_gris)
        };
      });

      const muellePrev = this.repo.getHojasMuelle();
      const ultimasMuelle = nucleo.ultimosEstadosHojasMuelle_(muellePrev);
      const confirmadas = ultimasMuelle.filter(h => String(h.estado || '').toUpperCase() === 'CONFIRMADA');
      const idsConfirmadas = new Set(confirmadas.map(h => String(h.id_hoja)));
      const lineasConfirmadas = this.repo.getHojasLineas().filter(l => idsConfirmadas.has(String(l.id_hoja)));
      const agInfo = this._mapaAgricultores_();

      // Idempotencia por doble pulsación sobre la misma id_lectura + misma huella
      const huellaPre = nucleo.calcularHuellaHoja_(codigo, fecha, agricultor, numeroHoja, lineasLimpias);
      const yaMismaLectura = confirmadas.find(h => String(h.id_lectura || '') === idLec && String(h.huella || '') === huellaPre);
      if (yaMismaLectura) {
        return {
          ok: true,
          id_hoja: String(yaMismaLectura.id_hoja),
          estado: 'CONFIRMADA',
          ya_guardada: true,
          huella: huellaPre,
          avisos_aceptados: String(yaMismaLectura.avisos_aceptados || ''),
          lineas_guardadas: lineasLimpias.length
        };
      }

      // Repetir todas las comprobaciones en servidor (E, F.1)
      const comp = nucleo.comprobarHojaConfirmacion_({
        codigo,
        fecha,
        agricultor,
        numero_hoja: numeroHoja,
        sigue,
        lineas: lineasLimpias,
        avisos_lector: avisosLector,
        filas_doble_columna: valores.filas_doble_columna
      }, {
        hoyIso,
        agricultores: agInfo.lista,
        hojasConfirmadas: confirmadas,
        lineasConfirmadas
      });

      if (comp.bloqueantes.length > 0) {
        return {
          success: false,
          errorCode: 'HOJA_BLOQUEADA',
          errores: comp.bloqueantes,
          avisos: comp.avisos
        };
      }

      if (comp.avisos.length > 0 && !aceptarAvisos) {
        return {
          success: false,
          errorCode: 'HOJA_CON_AVISOS',
          avisos: comp.avisos
        };
      }

      const idHoja = _hojasNuevoId_('HOJA');
      const valoresSaneados = nucleo.sanearEstructuraHoja_(valores.campos || {});
      const filasNoContadas = Array.isArray(valores.filas_no_contadas)
        ? Array.from(new Set(valores.filas_no_contadas.map(n => Number(n)).filter(n => Number.isInteger(n) && n > 0)))
        : [];
      if (filasNoContadas.length > 0) {
        valoresSaneados._filas_no_contadas = filasNoContadas;
      }
      const nManuales = Math.max(0, Math.floor(Number(valores.filas_manuales_count || 0)));
      if (nManuales > 0) {
        valoresSaneados._filas_manuales = nManuales;
      }
      const filaMuelle = {
        id_hoja: idHoja,
        id_lectura: idLec,
        fecha_hora: ahora.toISOString(),
        usuario,
        estado: 'CONFIRMADA',
        codigo,
        fecha,
        agricultor,
        numero_hoja: numeroHoja,
        sigue,
        valores: JSON.stringify(valoresSaneados),
        avisos_aceptados: nucleo.sanearCeldaHoja_(comp.avisos.join(' | '), 500),
        motivo: '',
        huella: comp.huella
      };

      const filasLineas = lineasLimpias.map(l => ({
        id_hoja: idHoja,
        fila: l.fila,
        producto: l.producto,
        columna: l.columna,
        agricultor: l.agricultor,
        fecha: l.fecha,
        cajas: l.cajas,
        kilos: l.kilos,
        pale: l.pale,
        marcas: tipoHoja === 'CARGA' ? l.marcas : '',
        fecha_entrada: (tipoHoja === 'CARGA' || tipoHoja === 'CAMBIOS') ? l.fecha_entrada : '',
        cajas_hechas: tipoHoja === 'CAMBIOS' ? l.cajas_hechas : 0,
        destrio: tipoHoja === 'CAMBIOS' ? l.destrio : 0
      }));

      this.repo.appendHojasMuelle([filaMuelle]);
      if (filasLineas.length > 0) {
        this.repo.appendHojasLineas(filasLineas);
      }

      return {
        ok: true,
        id_hoja: idHoja,
        estado: 'CONFIRMADA',
        ya_guardada: false,
        huella: comp.huella,
        avisos_aceptados: filaMuelle.avisos_aceptados,
        lineas_guardadas: filasLineas.length
      };
    });
  }

  /**
   * Lista las hojas guardadas en HOJAS_MUELLE (último estado por id_hoja) (F.3).
   *
   * @param {{ desde?: string, hasta?: string }} [filtros={}]
   * @returns {Array<Object>}
   */
  listarHojas(filtros = {}) {
    const nucleo = _hojasNucleo_();
    const f = filtros && typeof filtros === 'object' ? filtros : {};
    const hoyIso = _hojasHoyIso_(this.reloj);
    const desdeDefault = new Date(Date.parse(hoyIso + 'T00:00:00Z') - 7 * 24 * 3600 * 1000).toISOString().slice(0, 10);
    const desde = f.desde && nucleo.esFechaCalendarioIso_(f.desde) ? String(f.desde) : desdeDefault;
    const hasta = f.hasta && nucleo.esFechaCalendarioIso_(f.hasta) ? String(f.hasta) : hoyIso;

    const ultimas = nucleo.ultimosEstadosHojasMuelle_(this.repo.getHojasMuelle());
    const lineas = this.repo.getHojasLineas();
    const cajasPorHoja = {};
    for (let i = 0; i < lineas.length; i++) {
      const l = lineas[i];
      if (!l || !l.id_hoja) continue;
      const id = String(l.id_hoja);
      cajasPorHoja[id] = (cajasPorHoja[id] || 0) + (Number(l.cajas) || 0);
    }
    const agInfo = this._mapaAgricultores_();

    return ultimas
      .filter(h => {
        const fh = nucleo.normalizarFechaIsoHoja_(h.fecha || h.fecha_hora);
        if (!fh) return true;
        return fh >= desde && fh <= hasta;
      })
      .sort((a, b) => String(b.fecha_hora || '').localeCompare(String(a.fecha_hora || '')))
      .map(h => {
        const agTxt = String(h.agricultor === undefined || h.agricultor === null ? '' : h.agricultor).trim();
        const numHojaTxt = String(h.numero_hoja === undefined || h.numero_hoja === null || String(h.numero_hoja).trim() === '' ? '1' : h.numero_hoja).trim();
        return {
          id_hoja: String(h.id_hoja || ''),
          id_lectura: String(h.id_lectura || ''),
          fecha_hora: String(h.fecha_hora || ''),
          usuario: String(h.usuario || ''),
          estado: String(h.estado || ''),
          codigo: String(h.codigo || ''),
          nombre_plantilla: nucleo.nombreLegiblePlantillaHoja_(h.codigo),
          tipo: nucleo.tipoHojaPorCodigo_(h.codigo),
          fecha: nucleo.normalizarFechaIsoHoja_(h.fecha),
          agricultor: agTxt,
          agricultor_nombre: agTxt ? (agInfo.mapa[agTxt] || '') : '',
          numero_hoja: numHojaTxt,
          sigue: String(h.sigue || 'NO'),
          cajas: cajasPorHoja[String(h.id_hoja)] || 0,
          motivo: String(h.motivo || '')
        };
      });
  }

  /**
   * Anula una hoja confirmada añadiendo una fila ANULADA (solo añadir, nunca modifica filas previas) (F.3).
   *
   * @param {string} idHoja
   * @param {string} motivo
   * @returns {Object}
   */
  anularHoja(idHoja, motivo) {
    const nucleo = _hojasNucleo_();
    this._verificarPreparado_();

    const id = String(idHoja || '').trim();
    const mot = nucleo.sanearCeldaHoja_(motivo, 300);
    if (!id) throw new Error('Falta el identificador de hoja.');
    if (!mot) throw new Error('El motivo de anulación es obligatorio.');

    const usuario = nucleo.sanearCeldaHoja_(_hojasUsuarioActual_(), 120);
    const ahora = _hojasAhoraDate_(this.reloj);

    return this._conBloqueo_(() => {
      const ultimas = nucleo.ultimosEstadosHojasMuelle_(this.repo.getHojasMuelle());
      const actual = ultimas.find(h => String(h.id_hoja || '') === id) || null;
      if (!actual) throw new Error('Hoja no encontrada.');
      if (String(actual.estado || '').toUpperCase() === 'ANULADA') {
        throw new Error('Esa hoja ya está anulada.');
      }

      const filaAnulada = {
        id_hoja: id,
        id_lectura: String(actual.id_lectura || ''),
        fecha_hora: ahora.toISOString(),
        usuario,
        estado: 'ANULADA',
        codigo: String(actual.codigo || ''),
        fecha: String(actual.fecha || ''),
        agricultor: String(actual.agricultor || ''),
        numero_hoja: String(actual.numero_hoja || '1'),
        sigue: String(actual.sigue || 'NO'),
        valores: String(actual.valores || '{}'),
        avisos_aceptados: String(actual.avisos_aceptados || ''),
        motivo: mot,
        huella: String(actual.huella || '')
      };
      this.repo.appendHojasMuelle([filaAnulada]);
      return { ok: true, id_hoja: id, estado: 'ANULADA', motivo: mot };
    });
  }

  /**
   * Resumen de lecturas confirmadas en los últimos N días (F.4).
   *
   * @param {{ dias?: number }} [opciones={}]
   * @returns {Object}
   */
  resumenLecturas(opciones = {}) {
    const nucleo = _hojasNucleo_();
    const dias = Math.max(1, Math.min(365, Number(opciones && opciones.dias) || 7));
    const hoyIso = _hojasHoyIso_(this.reloj);
    const lecturas = this.repo.getHojasLecturas();
    const muelle = this.repo.getHojasMuelle();
    return nucleo.resumenLecturasHojas_(lecturas, muelle, { dias, hoyIso });
  }
}

function crearHojasService_(options) {
  return new HojasService(options || {});
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    HojasService,
    crearHojasService_,
    HOJAS_CARPETA_DRIVE_,
    HOJAS_DRIVE_FOLDER_PROP_
  };
}
