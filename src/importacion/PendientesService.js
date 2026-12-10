/**
 * STOCK-LIGHT — PendientesService.js
 *
 * Gestión de líneas y documentos pendientes (T-008, D-006, D-009, D-029, D-030):
 * - `reintentarPendientes(usuario, opciones)`: reintenta STOCK_INSUFICIENTE y SEGUIMIENTO_DESCONOCIDO
 *   en orden D-007, dentro de un único lock y persistencia en lote.
 * - `listarPendientes(filtros)`: lista agrupada por motivo y por documento.
 * - `marcarPendienteResuelto(idPendiente, nota, usuario)`: marca un pendiente como RESUELTA
 *   (usado para MODIFICADO_EN_ERP) sin tocar stock, registrando la nota en LOG_OPERACIONES.
 *
 * Regla de consumo tardío (T-008): un pendiente que se aplica tarde consume FIFO sobre las capas
 * tal como están en ese momento; nunca se rehacen consumos de salidas posteriores.
 */

const PENDIENTES_LIBRO_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Libro')
  : null;
const PENDIENTES_RECETAS_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Recetas')
  : null;
const PENDIENTES_MOTOR_NODE = typeof module !== 'undefined' && module.exports
  ? require('./MotorConciliacion')
  : null;
const PENDIENTES_FECHAS_NODE = typeof module !== 'undefined' && module.exports
  ? require('../Fechas')
  : null;
const PENDIENTES_CORRECCION_NODE = typeof module !== 'undefined' && module.exports
  ? require('../CorreccionService')
  : null;

class PendientesService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.repository]
   * @param {Object} [options.movementService]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.configCatalogo]
   * @param {Object} [options.lockService]
   */
  constructor(options = {}) {
    const RepoClass = (typeof SheetsRepository !== 'undefined')
      ? SheetsRepository
      : (typeof require !== 'undefined' ? require('../Repository').SheetsRepository : null);
    if (!RepoClass && !options.repository) {
      throw new Error('SheetsRepository no está disponible en PendientesService');
    }
    this.repo = options.repository || new RepoClass();

    const MovementClass = (typeof MovementService !== 'undefined')
      ? MovementService
      : (typeof require !== 'undefined' ? require('../MovementService').MovementService : null);
    this.movementService = options.movementService || (MovementClass
      ? new MovementClass({ repository: this.repo, lockService: options.lockService })
      : null);
    if (!this.movementService) {
      throw new Error('MovementService no está disponible en PendientesService');
    }

    const CatalogoClass = (typeof CatalogoService !== 'undefined')
      ? CatalogoService
      : (typeof require !== 'undefined' ? require('../CatalogoService').CatalogoService : null);
    this.catalogoService = options.catalogoService || (CatalogoClass
      ? new CatalogoClass({
        repository: this.repo,
        config: options.configCatalogo || options.config || null
      })
      : null);

    const RecetasClass = (typeof RecetasService !== 'undefined')
      ? RecetasService
      : (PENDIENTES_RECETAS_NODE ? PENDIENTES_RECETAS_NODE.RecetasService : null);
    this.recetasService = options.recetasService !== undefined
      ? options.recetasService
      : (RecetasClass
        ? new RecetasClass({
          repository: this.repo,
          catalogoService: this.catalogoService,
          movementService: this.movementService,
          lockService: options.lockService
        })
        : null);
  }

  _nuevoId_(prefijo) {
    if (this.movementService && typeof this.movementService._nuevoId === 'function') {
      return this.movementService._nuevoId(prefijo);
    }
    const fn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof global !== 'undefined' && typeof global.nuevoId === 'function' ? global.nuevoId : null);
    if (!fn) throw new Error('nuevoId no está disponible en PendientesService');
    return fn(prefijo);
  }

  _clonarEstado_(estado) {
    const clonarFn = (this.movementService && this.movementService.libro && typeof this.movementService.libro.clonarEstadoLibro === 'function')
      ? this.movementService.libro.clonarEstadoLibro
      : (PENDIENTES_LIBRO_NODE && typeof PENDIENTES_LIBRO_NODE.clonarEstadoLibro === 'function'
        ? PENDIENTES_LIBRO_NODE.clonarEstadoLibro
        : (typeof clonarEstadoLibro === 'function' ? clonarEstadoLibro : null));
    if (typeof clonarFn === 'function') {
      return clonarFn(estado);
    }
    return {
      capas: Array.isArray(estado && estado.capas) ? estado.capas.map(c => ({ ...c })) : [],
      stock: estado && estado.stock ? { ...estado.stock } : {},
      consumosPorMovimiento: JSON.parse(JSON.stringify(
        estado && estado.consumosPorMovimiento ? estado.consumosPorMovimiento : {}
      ))
    };
  }

  _claveDocumento_(tipoDoc, serie, numero) {
    const tipo = String(tipoDoc || '').trim().toUpperCase();
    const grupo = (tipo === 'ENTRADA' || tipo === 'COMPRA') ? 'E' : 'S';
    return JSON.stringify([grupo, String(serie || '').trim(), String(numero || '').trim()]);
  }

  _normalizar_(texto) {
    if (typeof normalizarNombre === 'function') return normalizarNombre(texto);
    if (typeof global !== 'undefined' && typeof global.normalizarNombre === 'function') return global.normalizarNombre(texto);
    return String(texto === null || texto === undefined ? '' : texto).trim().replace(/\s+/g, ' ').toUpperCase();
  }

  _esBajoPedido_(articulo, envase) {
    if (!this.catalogoService) return false;
    if (typeof this.catalogoService.esBajoPedido === 'function') {
      return Boolean(this.catalogoService.esBajoPedido(articulo, envase));
    }
    if (typeof this.catalogoService.clasificar === 'function') {
      const res = this.catalogoService.clasificar(articulo, envase);
      return Boolean(res && res.atributos && res.atributos.CONFECCION === 'BAJO_PEDIDO');
    }
    return false;
  }

  _obtenerReceta_(articulo, envase, fecha) {
    if (this.recetasService && typeof this.recetasService.obtenerReceta === 'function') {
      return this.recetasService.obtenerReceta(articulo, envase, fecha);
    }
    if (this._esBajoPedido_(articulo, envase)) {
      const cfg = this.catalogoService && typeof this.catalogoService.obtenerConfigBajoPedido === 'function'
        ? this.catalogoService.obtenerConfigBajoPedido(articulo, envase)
        : { origenes: [] };
      const origenes = (Array.isArray(cfg && cfg.origenes) ? cfg.origenes : []).map((o, idx) => ({
        articulo: this._normalizar_(o && o.articulo),
        envase: this._normalizar_(o && o.envase),
        prioridad: idx + 1
      })).filter(o => o.articulo);
      return {
        id_receta: 'BAJO_PEDIDO',
        destino_articulo: this._normalizar_(articulo),
        destino_envase: this._normalizar_(envase),
        modo: 'PREGUNTAR',
        origenes,
        rendimiento: 1,
        activa: true,
        desde: ''
      };
    }
    return null;
  }

  _partidaConfeccion_(fecha) {
    const m = String(fecha || '').trim().match(/^(\d{4})-(\d{2})-(\d{2})/);
    return m ? `CONFECCIÓN ${m[3]}/${m[2]}` : 'CONFECCIÓN';
  }

  _compararTextoNumerico_(a, b) {
    const sa = String(a === null || a === undefined ? '' : a).trim();
    const sb = String(b === null || b === undefined ? '' : b).trim();
    const na = Number(sa);
    const nb = Number(sb);
    if (sa !== '' && sb !== '' && Number.isFinite(na) && Number.isFinite(nb) && na !== nb) {
      return na - nb;
    }
    if (sa === sb) return 0;
    return sa < sb ? -1 : 1;
  }

  /**
   * Orden D-007: fecha ASC; el mismo día, ENTRADA antes que SALIDA; serie ASC; numero ASC.
   * @private
   */
  _compararDocumentosD007_(a, b) {
    const fa = String(a.fecha_negocio || a.fecha || '').trim();
    const fb = String(b.fecha_negocio || b.fecha || '').trim();
    if (fa !== fb) {
      if (!fa) return 1;
      if (!fb) return -1;
      return fa < fb ? -1 : 1;
    }
    const ta = String(a.tipo_doc || a.tipoDoc || '').trim().toUpperCase() === 'ENTRADA' ? 0 : 1;
    const tb = String(b.tipo_doc || b.tipoDoc || '').trim().toUpperCase() === 'ENTRADA' ? 0 : 1;
    if (ta !== tb) return ta - tb;

    const cmpSerie = this._compararTextoNumerico_(a.serie, b.serie);
    if (cmpSerie !== 0) return cmpSerie;

    return this._compararTextoNumerico_(a.numero, b.numero);
  }

  _compararLineas_(a, b) {
    const cmpLinea = this._compararTextoNumerico_(a.linea, b.linea);
    if (cmpLinea !== 0) return cmpLinea;
    return this._compararTextoNumerico_(a.id_pendiente, b.id_pendiente);
  }

  _motor_() {
    const resolverSalida = (PENDIENTES_MOTOR_NODE && typeof PENDIENTES_MOTOR_NODE.resolverSalida_ === 'function')
      ? PENDIENTES_MOTOR_NODE.resolverSalida_
      : (typeof resolverSalida_ === 'function' ? resolverSalida_ : null);
    const saldarDeudas = (PENDIENTES_MOTOR_NODE && typeof PENDIENTES_MOTOR_NODE.saldarDeudas_ === 'function')
      ? PENDIENTES_MOTOR_NODE.saldarDeudas_
      : (typeof saldarDeudas_ === 'function' ? saldarDeudas_ : null);
    if (!resolverSalida || !saldarDeudas) {
      throw new Error('MotorConciliacion no está disponible en PendientesService');
    }
    return { resolverSalida_: resolverSalida, saldarDeudas_: saldarDeudas };
  }

  _hoy_() {
    const fn = (PENDIENTES_FECHAS_NODE && typeof PENDIENTES_FECHAS_NODE.hoyMadrid === 'function')
      ? PENDIENTES_FECHAS_NODE.hoyMadrid
      : (typeof hoyMadrid === 'function' ? hoyMadrid : null);
    if (fn) return fn();
    return new Date().toISOString().slice(0, 10);
  }

  /**
   * Reintenta todas las filas de PENDIENTES con `estado = PENDIENTE` en un único lock (T-008, T-062):
   * - `STOCK_INSUFICIENTE`: usa MotorConciliacion.resolverSalida_ (toda salida se aplica siempre).
   * - `SEGUIMIENTO_DESCONOCIDO`: reevalúa `esCombinacionSeguida`; si es SEGUIDA aplica (con el motor
   *   para salidas), si es NO_SEGUIDA pasa a IGNORADA.
   * - `MODIFICADO_EN_ERP`: nunca se aplica automáticamente; permanece PENDIENTE.
   * - Al final ejecuta `saldarDeudas_` sobre las deudas abiertas de CONFECCIONES_PENDIENTES
   *   dentro del mismo lock y el mismo `_persistir` (T-062 regla 4).
   *
   * @param {string} [usuario='SISTEMA']
   * @param {Object} [opciones={}]
   * @returns {Object}
   */
  reintentarPendientes(usuario = 'SISTEMA', opciones = {}) {
    const opcionesSeguras = opciones || {};
    const ahoraIso = new Date().toISOString();
    const motor = this._motor_();

    this.movementService._acquireLock(opcionesSeguras.timeoutMs || 30000);
    try {
      const todasPendientes = (this.repo && typeof this.repo.getPendientes === 'function')
        ? this.repo.getPendientes()
        : [];
      const todasConfeccionesInicial = (this.repo && typeof this.repo.getConfeccionesPendientes === 'function')
        ? this.repo.getConfeccionesPendientes()
        : [];
      const hayDeudasAbiertasInicial = todasConfeccionesInicial.some(d =>
        d && String(d.estado || '').trim().toUpperCase() === 'DEUDA' && Number(d.cajas || 0) > 0
      );

      const aplicados = {
        STOCK_INSUFICIENTE: 0,
        SEGUIMIENTO_DESCONOCIDO: 0
      };
      const ignorados = {
        SEGUIMIENTO_DESCONOCIDO: 0
      };
      const contarSiguenPendientes = () => {
        const conteo = {
          STOCK_INSUFICIENTE: 0,
          SEGUIMIENTO_DESCONOCIDO: 0,
          MODIFICADO_EN_ERP: 0
        };
        for (const fila of todasPendientes) {
          if (String(fila.estado || '').trim().toUpperCase() !== 'PENDIENTE') continue;
          const m = String(fila.motivo || '').trim().toUpperCase();
          conteo[m] = (conteo[m] || 0) + 1;
        }
        const total = Object.values(conteo).reduce((acc, n) => acc + n, 0);
        return { total, ...conteo };
      };

      const pendientesActivas = todasPendientes.filter(
        fila => String(fila.estado || '').trim().toUpperCase() === 'PENDIENTE'
      );

      if (pendientesActivas.length === 0 && !hayDeudasAbiertasInicial) {
        return {
          aplicados: { total: 0, ...aplicados },
          lineasAplicadas: 0,
          ignorados: { total: 0, ...ignorados },
          siguenPendientes: contarSiguenPendientes(),
          documentosConfirmados: 0,
          movimientosGenerados: [],
          deudasGeneradas: 0,
          deudasSaldadas: 0,
          deudasParciales: 0
        };
      }

      // Invalidar caché del catálogo para leer reglas o excepciones recién añadidas
      if (this.catalogoService && typeof this.catalogoService.invalidarCache === 'function') {
        this.catalogoService.invalidarCache();
      }

      let pendientesModificadas = false;
      const candidatosAplicar = [];
      const docsAfectados = new Set();
      const cajasNuevasPorClave = new Map();

      for (const fila of pendientesActivas) {
        const motivo = String(fila.motivo || '').trim().toUpperCase();
        const clave = this._claveDocumento_(fila.tipo_doc, fila.serie, fila.numero);

        if (motivo === 'MODIFICADO_EN_ERP') {
          continue;
        }

        if (motivo === 'SEGUIMIENTO_DESCONOCIDO') {
          const seguimiento = (this.catalogoService && typeof this.catalogoService.esCombinacionSeguida === 'function')
            ? this.catalogoService.esCombinacionSeguida(fila.articulo, fila.envase)
            : 'PENDIENTE';

          if (seguimiento === 'NO_SEGUIDA') {
            fila.estado = 'IGNORADA';
            fila.fecha_resolucion = ahoraIso;
            ignorados.SEGUIMIENTO_DESCONOCIDO++;
            pendientesModificadas = true;
            docsAfectados.add(clave);
          } else if (seguimiento === 'SEGUIDA') {
            cajasNuevasPorClave.set(
              clave,
              (cajasNuevasPorClave.get(clave) || 0) + Math.abs(Number(fila.cajas) || 0)
            );
            docsAfectados.add(clave);
            candidatosAplicar.push({ fila, motivo: 'SEGUIMIENTO_DESCONOCIDO', clave });
          }
          continue;
        }

        if (motivo === 'STOCK_INSUFICIENTE') {
          candidatosAplicar.push({ fila, motivo: 'STOCK_INSUFICIENTE', clave });
          continue;
        }
      }

      // Agrupar candidatos a aplicar por documento (tipo_doc + serie + numero)
      const gruposMap = new Map();
      for (const item of candidatosAplicar) {
        const { fila, motivo, clave } = item;
        if (!gruposMap.has(clave)) {
          const tipoDoc = String(fila.tipo_doc || '').trim().toUpperCase() === 'ENTRADA' ? 'ENTRADA' : 'SALIDA';
          gruposMap.set(clave, {
            clave,
            tipo_doc: tipoDoc,
            serie: String(fila.serie || '').trim(),
            numero: String(fila.numero || '').trim(),
            fecha_negocio: String(fila.fecha_negocio || '').trim(),
            entidad: String(fila.entidad || '').trim(),
            items: []
          });
        }
        const grupo = gruposMap.get(clave);
        grupo.items.push({ fila, motivo });
        const fechaFila = String(fila.fecha_negocio || '').trim();
        if (fechaFila && (!grupo.fecha_negocio || fechaFila < grupo.fecha_negocio)) {
          grupo.fecha_negocio = fechaFila;
        }
        if (!grupo.entidad && fila.entidad) {
          grupo.entidad = String(fila.entidad).trim();
        }
      }

      const gruposOrdenados = Array.from(gruposMap.values());
      gruposOrdenados.sort((a, b) => this._compararDocumentosD007_(a, b));
      for (const grupo of gruposOrdenados) {
        grupo.items.sort((a, b) => this._compararLineas_(a.fila, b.fila));
      }

      let estado = null;
      let movimientosExistentes = null;
      let documentosExistentes = null;
      const generatedMovements = [];
      const generatedDeudas = [];
      const aplicadasPorClave = new Set();
      let secuenciaLocal = 0;
      let fechaMaxReintento = '';

      if (gruposOrdenados.length > 0 || docsAfectados.size > 0) {
        documentosExistentes = (this.repo && typeof this.repo.getDocumentos === 'function')
          ? this.repo.getDocumentos()
          : [];
      }

      if (gruposOrdenados.length > 0 || hayDeudasAbiertasInicial) {
        const cargado = this.movementService._cargarEstado();
        estado = cargado.estado;
        movimientosExistentes = cargado.movimientos;
      }

      if (gruposOrdenados.length > 0) {
        for (const grupo of gruposOrdenados) {
          const docExistente = documentosExistentes.find(
            d => this._claveDocumento_(d.tipo_documento, d.serie, d.numero) === grupo.clave
          );
          const docId = (docExistente && docExistente.id_documento)
            ? docExistente.id_documento
            : this._nuevoId_('DOC');

          for (let idxItem = 0; idxItem < grupo.items.length; idxItem++) {
            const item = grupo.items[idxItem];
            const { fila, motivo } = item;
            const esEntrada = grupo.tipo_doc === 'ENTRADA';
            const cajasLinea = Number(fila.cajas);
            const fechaLinea = fila.fecha_negocio || grupo.fecha_negocio || '';
            if (/^\d{4}-\d{2}-\d{2}$/.test(fechaLinea) && (!fechaMaxReintento || fechaLinea > fechaMaxReintento)) {
              fechaMaxReintento = fechaLinea;
            }
            const numLinea = (fila.linea !== undefined && fila.linea !== null && String(fila.linea).trim() !== '')
              ? String(fila.linea).trim()
              : String(idxItem + 1);
            const kgLinea = (fila.kg !== undefined && fila.kg !== null && fila.kg !== '')
              ? Number(fila.kg)
              : '';

            if (esEntrada) {
              const mov = {
                id_movimiento: this._nuevoId_('MOV'),
                fecha_hora: ahoraIso,
                tipo_movimiento: 'ENTRADA',
                id_documento_ref: docId,
                documento_ref: `${grupo.serie}/${grupo.numero}`,
                codigo_articulo: fila.articulo,
                codigo_envase: fila.envase,
                cajas: cajasLinea,
                signo: 1,
                partida_origen: '',
                motivo_ajuste: '',
                usuario: usuario || 'SISTEMA',
                observaciones: '',
                estado: 'CONFIRMADO',
                fecha_negocio: fechaLinea,
                entidad_nombre: String(fila.entidad || grupo.entidad || '').trim(),
                secuencia: '',
                origen_dato: 'CSV',
                kg_informativo: kgLinea,
                id_movimiento_ref: '',
                id_capa_objetivo: '',
                id_capa_creada: this._nuevoId_('CAPA')
              };
              const res = this.movementService._aplicar(estado, mov);
              if (!res.ok) {
                throw new Error(
                  `Error inesperado al reintentar la línea ${fila.linea} de ${grupo.serie}/${grupo.numero}: ${res.error}`
                );
              }
              estado = res.estado;
              generatedMovements.push(mov);
            } else {
              const resSalida = motor.resolverSalida_(estado, {
                articulo: fila.articulo,
                envase: fila.envase,
                cajas: cajasLinea,
                fecha: fechaLinea,
                linea: numLinea,
                entidad: String(fila.entidad || grupo.entidad || '').trim(),
                kg: kgLinea,
                origenDato: 'CSV'
              }, {
                obtenerReceta: (art, env, f) => this._obtenerReceta_(art, env, f),
                fecha: fechaLinea,
                usuario: usuario || 'SISTEMA',
                nextSeq: () => ++secuenciaLocal,
                docId,
                serie: grupo.serie,
                numero: grupo.numero,
                documento_ref: `${grupo.serie}/${grupo.numero}`,
                numLinea,
                ahora: ahoraIso,
                simulado: false,
                nuevoId: (prefijo) => this._nuevoId_(prefijo),
                aplicarMovimiento: (est, mov) => this.movementService._aplicar(est, mov),
                origen_dato: 'CSV'
              });
              estado = resSalida.estado;
              for (const m of resSalida.movimientos) generatedMovements.push(m);
              for (const d of (resSalida.deudas || [])) generatedDeudas.push(d);
            }

            fila.estado = 'APLICADA';
            fila.fecha_resolucion = ahoraIso;
            aplicados[motivo] = (aplicados[motivo] || 0) + 1;
            pendientesModificadas = true;
            docsAfectados.add(grupo.clave);
            aplicadasPorClave.add(grupo.clave);
          }
        }
      }

      // Ejecutar saldarDeudas_ dentro del mismo lock y el mismo _persistir (T-062 regla 4)
      let deudasSaldadas = 0;
      let deudasParciales = 0;
      let deudasFinalesGuardar = null;
      const todasDeudas = todasConfeccionesInicial.concat(generatedDeudas);
      const hayAbiertas = todasDeudas.some(d =>
        d && String(d.estado || '').trim().toUpperCase() === 'DEUDA' && Number(d.cajas || 0) > 0
      );
      if (hayAbiertas && estado) {
        const resSaldo = motor.saldarDeudas_(estado, todasDeudas, {
          obtenerReceta: (art, env, f) => this._obtenerReceta_(art, env, f),
          fecha: fechaMaxReintento || this._hoy_(),
          usuario: 'SISTEMA',
          ahora: ahoraIso,
          simulado: false,
          nextSeq: () => ++secuenciaLocal,
          nuevoId: (prefijo) => this._nuevoId_(prefijo),
          aplicarMovimiento: (est, mov) => this.movementService._aplicar(est, mov),
          origen_dato: 'CSV'
        });
        estado = resSaldo.estado;
        for (const m of resSaldo.movimientos) generatedMovements.push(m);
        deudasSaldadas = resSaldo.saldadas;
        deudasParciales = resSaldo.parciales;
        if (generatedDeudas.length > 0 || resSaldo.huboCambiosDeudas) {
          deudasFinalesGuardar = resSaldo.deudas;
        }
      } else if (generatedDeudas.length > 0) {
        deudasFinalesGuardar = todasDeudas;
      }

      // Actualizar estado_proceso en DOCUMENTOS para documentos afectados
      let documentosModificados = false;
      let documentosConfirmados = 0;

      if (docsAfectados.size > 0) {
        const docsLista = Array.isArray(documentosExistentes) ? documentosExistentes : [];
        for (const clave of docsAfectados) {
          const doc = docsLista.find(
            d => this._claveDocumento_(d.tipo_documento, d.serie, d.numero) === clave
          );

          const quedanLineasPendientes = todasPendientes.some(fila =>
            String(fila.estado || '').trim().toUpperCase() === 'PENDIENTE' &&
            String(fila.motivo || '').trim().toUpperCase() !== 'MODIFICADO_EN_ERP' &&
            this._claveDocumento_(fila.tipo_doc, fila.serie, fila.numero) === clave
          );

          if (!doc) {
            if (!quedanLineasPendientes && aplicadasPorClave.has(clave)) {
              documentosConfirmados++;
            }
            continue;
          }

          const estadoActualDoc = String(doc.estado_proceso || '').trim().toUpperCase();
          if (estadoActualDoc !== 'PENDIENTE_REVISION' && estadoActualDoc !== 'CONFIRMADO_PARCIAL' && estadoActualDoc !== '') {
            continue;
          }

          const cajasNuevas = cajasNuevasPorClave.get(clave) || 0;
          if (cajasNuevas > 0) {
            doc.total_cajas = Number(doc.total_cajas || 0) + cajasNuevas;
            documentosModificados = true;
          }

          if (!quedanLineasPendientes) {
            doc.estado_proceso = 'CONFIRMADO';
            documentosModificados = true;
            documentosConfirmados++;
          } else if (estadoActualDoc === 'PENDIENTE_REVISION' && aplicadasPorClave.has(clave)) {
            doc.estado_proceso = 'CONFIRMADO_PARCIAL';
            documentosModificados = true;
          }
        }
      }

      // Persistencia en lote dentro del mismo lock (orden canónico de _persistir)
      if (generatedMovements.length > 0 || documentosModificados) {
        this.movementService._persistir({
          movimientos: generatedMovements,
          movimientosExistentes,
          estado: generatedMovements.length > 0 ? estado : null,
          documentos: documentosModificados ? { replace: documentosExistentes } : null
        });
      }

      if (pendientesModificadas && this.repo && typeof this.repo.savePendientes === 'function') {
        this.repo.savePendientes(todasPendientes);
      }

      if (deudasFinalesGuardar !== null && this.repo && typeof this.repo.saveConfeccionesPendientes === 'function') {
        this.repo.saveConfeccionesPendientes(deudasFinalesGuardar);
      }

      const totalAplicados = Object.values(aplicados).reduce((acc, n) => acc + n, 0);
      const totalIgnorados = Object.values(ignorados).reduce((acc, n) => acc + n, 0);

      return {
        aplicados: { total: totalAplicados, ...aplicados },
        lineasAplicadas: totalAplicados,
        ignorados: { total: totalIgnorados, ...ignorados },
        siguenPendientes: contarSiguenPendientes(),
        documentosConfirmados,
        movimientosGenerados: generatedMovements.map(m => m.id_movimiento),
        deudasGeneradas: generatedDeudas.length,
        deudasSaldadas,
        deudasParciales
      };
    } finally {
      this.movementService._releaseLock();
    }
  }

  /**
   * Lista los pendientes agrupados por motivo y por documento, con cajas totales, fechas y entidad (T-008).
   *
   * @param {Object} [filtros={}]
   * @param {string} [filtros.estado='PENDIENTE'] - 'PENDIENTE', 'APLICADA', 'IGNORADA', 'RESUELTA' o 'TODOS'
   * @param {string} [filtros.motivo] - Filtro opcional por motivo
   * @param {string} [filtros.tipo_doc] - Filtro opcional por ENTRADA / SALIDA
   * @returns {Object}
   */
  listarPendientes(filtros = {}) {
    const f = filtros && typeof filtros === 'object' ? filtros : {};
    const estadoFiltro = f.estado !== undefined && f.estado !== null && String(f.estado).trim() !== ''
      ? String(f.estado).trim().toUpperCase()
      : 'PENDIENTE';
    const motivoFiltro = f.motivo ? String(f.motivo).trim().toUpperCase() : '';
    const tipoFiltro = (f.tipo_doc || f.tipoDoc)
      ? String(f.tipo_doc || f.tipoDoc).trim().toUpperCase()
      : '';

    const todas = (this.repo && typeof this.repo.getPendientes === 'function')
      ? this.repo.getPendientes()
      : [];

    const filtradas = todas.filter(fila => {
      const est = String(fila.estado || '').trim().toUpperCase();
      const mot = String(fila.motivo || '').trim().toUpperCase();
      const tip = String(fila.tipo_doc || '').trim().toUpperCase();

      if (estadoFiltro !== 'TODOS' && est !== estadoFiltro) return false;
      if (motivoFiltro && mot !== motivoFiltro) return false;
      if (tipoFiltro && tip !== tipoFiltro) return false;
      return true;
    });

    const porMotivo = {};
    let totalDocumentos = 0;

    for (const fila of filtradas) {
      const motivo = String(fila.motivo || 'OTRO').trim().toUpperCase();
      if (!porMotivo[motivo]) {
        porMotivo[motivo] = {
          motivo,
          totalFilas: 0,
          totalDocumentos: 0,
          totalCajas: 0,
          _docsMap: new Map()
        };
      }
      const bloque = porMotivo[motivo];
      const cajasFila = Number(fila.cajas || 0);
      bloque.totalFilas++;
      bloque.totalCajas += cajasFila;

      const clave = this._claveDocumento_(fila.tipo_doc, fila.serie, fila.numero);
      if (!bloque._docsMap.has(clave)) {
        bloque._docsMap.set(clave, {
          clave,
          tipo_doc: String(fila.tipo_doc || '').trim().toUpperCase(),
          serie: String(fila.serie || '').trim(),
          numero: String(fila.numero || '').trim(),
          fecha_negocio: String(fila.fecha_negocio || '').trim(),
          fecha_alta: String(fila.fecha_alta || '').trim(),
          fecha_resolucion: String(fila.fecha_resolucion || '').trim(),
          entidad: String(fila.entidad || '').trim(),
          motivo,
          estado: String(fila.estado || '').trim().toUpperCase(),
          totalCajas: 0,
          totalLineas: 0,
          lineas: []
        });
        bloque.totalDocumentos++;
        totalDocumentos++;
      }

      const doc = bloque._docsMap.get(clave);
      doc.totalCajas += cajasFila;
      doc.totalLineas++;
      doc.lineas.push({ ...fila });
      if (!doc.entidad && fila.entidad) {
        doc.entidad = String(fila.entidad).trim();
      }
      if (fila.fecha_negocio && (!doc.fecha_negocio || String(fila.fecha_negocio) < doc.fecha_negocio)) {
        doc.fecha_negocio = String(fila.fecha_negocio).trim();
      }
    }

    for (const motivo of Object.keys(porMotivo)) {
      const bloque = porMotivo[motivo];
      const docs = Array.from(bloque._docsMap.values());
      docs.sort((a, b) => this._compararDocumentosD007_(a, b));
      for (const doc of docs) {
        doc.lineas.sort((a, b) => this._compararLineas_(a, b));
      }
      bloque.documentos = docs;
      delete bloque._docsMap;
    }

    if (porMotivo.DESAPARECIDO_EN_ERP && Array.isArray(porMotivo.DESAPARECIDO_EN_ERP.documentos)) {
      this._enriquecerDesaparecidos_(porMotivo.DESAPARECIDO_EN_ERP.documentos);
    }

    return {
      totalFilas: filtradas.length,
      totalDocumentos,
      porMotivo
    };
  }

  _extraerLineasActivas_(datos, doc, tipo) {
    const fn = (PENDIENTES_CORRECCION_NODE && typeof PENDIENTES_CORRECCION_NODE.extraerLineasActivasDocumento_ === 'function')
      ? PENDIENTES_CORRECCION_NODE.extraerLineasActivasDocumento_
      : (typeof extraerLineasActivasDocumento_ === 'function' ? extraerLineasActivasDocumento_ : null);
    if (!fn) return { lineas: [], movimientos: [] };
    return fn(datos, doc, tipo);
  }

  _capasActivasDocumento_(docRefObj) {
    const docs = (this.repo && typeof this.repo.getDocumentos === 'function') ? this.repo.getDocumentos() : [];
    const movimientos = (this.repo && typeof this.repo.getMovimientos === 'function') ? this.repo.getMovimientos() : [];
    const capas = (this.repo && typeof this.repo.getCapasFifo === 'function') ? this.repo.getCapasFifo() : [];
    const claveObj = this._claveDocumento_(docRefObj.tipo_doc || 'ENTRADA', docRefObj.serie, docRefObj.numero);
    const doc = docs.find(d => {
      if (!d) return false;
      const t = String(d.tipo_documento || '').trim().toUpperCase();
      const tipoNorm = (t === 'COMPRA' || t === 'RECEPCION' || t === 'ENTRADA') ? 'ENTRADA' : 'SALIDA';
      return this._claveDocumento_(tipoNorm, d.serie, d.numero) === claveObj;
    }) || null;
    if (!doc) return { doc: null, lineasActivas: [], capasActivas: [], cajasConsumidas: 0 };
    const res = this._extraerLineasActivas_({ movimientos, estado: { capas } }, doc, 'ENTRADA');
    const capasPorId = new Map(capas.map(c => [String(c && c.id_capa || ''), c]));
    const capasActivas = [];
    let cajasConsumidas = 0;
    for (const l of (res.lineas || [])) {
      const c = capasPorId.get(String(l && l.id_capa || ''));
      if (!c) continue;
      capasActivas.push(c);
      cajasConsumidas += Number(c.cajas_consumidas || 0);
    }
    return { doc, lineasActivas: res.lineas || [], capasActivas, cajasConsumidas };
  }

  _enriquecerDesaparecidos_(docsDesap) {
    for (const docItem of docsDesap) {
      if (!docItem) continue;
      const info = this._capasActivasDocumento_(docItem);
      docItem.id_documento = info.doc ? String(info.doc.id_documento || '') : '';
      docItem.cajas_consumidas = Number(info.cajasConsumidas || 0);
      docItem.puede_anular = info.capasActivas.length > 0 && info.cajasConsumidas === 0;
      docItem.capas = info.capasActivas.map(c => ({
        id_capa: c.id_capa,
        articulo: c.codigo_articulo,
        envase: c.codigo_envase,
        cajas_iniciales: Number(c.cajas_iniciales || 0),
        cajas_consumidas: Number(c.cajas_consumidas || 0),
        cajas_restantes: Number(c.cajas_restantes || 0)
      }));
      if (info.lineasActivas.length > 0) {
        docItem.totalCajas = info.lineasActivas.reduce((s, l) => s + Math.abs(Number(l.cajas) || 0), 0);
        docItem.totalLineas = info.lineasActivas.length;
        const idPend = docItem.lineas && docItem.lineas[0] ? docItem.lineas[0].id_pendiente : '';
        docItem.lineas = info.lineasActivas.map(l => ({
          id_pendiente: idPend,
          articulo: l.articulo,
          envase: l.envase,
          cajas: Number(l.cajas || 0),
          id_capa: l.id_capa || ''
        }));
      }
    }
  }

  /**
   * Marca un pendiente como `RESUELTA` y registra la nota en `LOG_OPERACIONES` (T-008, Regla 4).
   * No toca el stock, ni `MOVIMIENTOS`, ni `CAPAS_FIFO`, ni `STOCK_ACTUAL`.
   *
   * @param {string} idPendiente
   * @param {string} [nota='']
   * @param {string} [usuario='SISTEMA']
   * @returns {Object}
   */
  marcarPendienteResuelto(idPendiente, nota = '', usuario = 'SISTEMA') {
    const idLimpio = String(idPendiente === null || idPendiente === undefined ? '' : idPendiente).trim();
    if (!idLimpio) {
      throw new Error('Se requiere id_pendiente para marcar un pendiente como resuelto.');
    }
    const notaLimpia = String(nota === null || nota === undefined ? '' : nota).trim();
    const ahoraIso = new Date().toISOString();

    this.movementService._acquireLock(30000);
    try {
      const todas = (this.repo && typeof this.repo.getPendientes === 'function')
        ? this.repo.getPendientes()
        : [];
      const fila = todas.find(p => String(p.id_pendiente || '').trim() === idLimpio);

      if (!fila) {
        return {
          success: false,
          errorCode: 'PENDIENTE_NO_ENCONTRADO',
          message: `No se encontró el pendiente '${idLimpio}'.`
        };
      }

      const motivoActual = String(fila.motivo || '').trim().toUpperCase();
      if (motivoActual !== 'MODIFICADO_EN_ERP' && motivoActual !== 'DESAPARECIDO_EN_ERP') {
        return {
          success: false,
          errorCode: 'SOLO_MODIFICADO_EN_ERP',
          message: `Solo se pueden marcar como resueltos los pendientes con motivo MODIFICADO_EN_ERP o DESAPARECIDO_EN_ERP (motivo actual: '${motivoActual}').`,
          motivo: motivoActual
        };
      }

      const estadoActual = String(fila.estado || '').trim().toUpperCase();
      if (estadoActual === 'RESUELTA' || estadoActual === 'APLICADA' || estadoActual === 'IGNORADA') {
        return {
          success: false,
          errorCode: 'PENDIENTE_YA_RESUELTO',
          message: `El pendiente '${idLimpio}' ya está en estado '${estadoActual}'.`,
          estado: estadoActual
        };
      }

      fila.estado = 'RESUELTA';
      fila.fecha_resolucion = ahoraIso;

      if (this.repo && typeof this.repo.savePendientes === 'function') {
        this.repo.savePendientes(todas);
      }

      if (this.repo && typeof this.repo.appendLogOperacion === 'function') {
        this.repo.appendLogOperacion({
          id_log: this._nuevoId_('LOG'),
          fecha_hora: ahoraIso,
          usuario: usuario || 'SISTEMA',
          operacion: 'RESOLVER_PENDIENTE',
          codigo_articulo: fila.articulo || '',
          codigo_envase: fila.envase || '',
          cantidad_cajas: Number(fila.cajas || 0),
          destino: `${fila.tipo_doc || ''} ${fila.serie || ''}/${fila.numero || ''}`.trim(),
          motivo: fila.motivo || '',
          referencia: fila.id_pendiente,
          estado: 'RESUELTA',
          observaciones: notaLimpia
        });
      }

      return {
        success: true,
        id_pendiente: fila.id_pendiente,
        estado: 'RESUELTA',
        fecha_resolucion: ahoraIso,
        nota: notaLimpia
      };
    } finally {
      this.movementService._releaseLock();
    }
  }

  /**
   * Anula una recepción marcada como `DESAPARECIDO_EN_ERP` usando la anulación
   * de entrada existente (si ninguna capa tiene cajas consumidas) y marca el
   * pendiente como `RESUELTA` (T-077).
   *
   * @param {string} idPendiente
   * @param {string} [nota='']
   * @param {string} [usuario='SISTEMA']
   * @param {Object} [options={}]
   * @returns {Object}
   */
  anularEntradaDesaparecida(idPendiente, nota = '', usuario = 'SISTEMA', options = {}) {
    const idLimpio = String(idPendiente === null || idPendiente === undefined ? '' : idPendiente).trim();
    if (!idLimpio) {
      throw new Error('Se requiere id_pendiente para anular la entrada desaparecida.');
    }
    const notaLimpia = String(nota === null || nota === undefined ? '' : nota).trim() || 'Recepción desaparecida en Hispatec';
    const todas = (this.repo && typeof this.repo.getPendientes === 'function') ? this.repo.getPendientes() : [];
    const fila = todas.find(p => String(p.id_pendiente || '').trim() === idLimpio);
    if (!fila) {
      return { success: false, errorCode: 'PENDIENTE_NO_ENCONTRADO', message: `No se encontró el pendiente '${idLimpio}'.` };
    }
    const motivoActual = String(fila.motivo || '').trim().toUpperCase();
    if (motivoActual !== 'DESAPARECIDO_EN_ERP') {
      return { success: false, errorCode: 'SOLO_DESAPARECIDO_EN_ERP', message: `El pendiente '${idLimpio}' no es de tipo DESAPARECIDO_EN_ERP.` };
    }
    const estadoActual = String(fila.estado || '').trim().toUpperCase();
    if (estadoActual === 'RESUELTA' || estadoActual === 'APLICADA' || estadoActual === 'IGNORADA') {
      return { success: false, errorCode: 'PENDIENTE_YA_RESUELTO', message: `El pendiente '${idLimpio}' ya está resuelto.` };
    }

    const info = this._capasActivasDocumento_(fila);
    if (info.capasActivas.length === 0) {
      return { success: false, errorCode: 'CAPA_NO_ENCONTRADA', message: 'La recepción ya no tiene capas activas para anular.' };
    }
    if (info.cajasConsumidas > 0) {
      return {
        success: false,
        errorCode: 'ENTRADA_CON_CONSUMOS',
        cajas_consumidas: info.cajasConsumidas,
        message: `Tiene ${info.cajasConsumidas} cajas ya vendidas: hay que corregirla a mano`
      };
    }

    const anularFn = (options && typeof options.anularFn === 'function')
      ? options.anularFn
      : ((params) => this.movementService.anularEntrada(params, usuario));

    const anulaciones = [];
    let totalCajasAnuladas = 0;
    for (const capa of info.capasActivas) {
      const resAnul = anularFn({
        id_capa: capa.id_capa,
        motivo: 'ANULAR_ENTRADA',
        observaciones: notaLimpia
      });
      if (!resAnul || resAnul.success === false) {
        return {
          success: false,
          errorCode: (resAnul && resAnul.errorCode) || 'ERROR_ANULACION',
          message: (resAnul && (resAnul.message || resAnul.mensaje)) || 'No se pudo anular la entrada.',
          detalle: resAnul || null
        };
      }
      anulaciones.push(resAnul);
      totalCajasAnuladas += Number(resAnul.cajasAnuladas || capa.cajas_restantes || capa.cajas_iniciales || 0);
    }

    const ahoraIso = new Date().toISOString();
    this.movementService._acquireLock(30000);
    try {
      const todasActual = (this.repo && typeof this.repo.getPendientes === 'function') ? this.repo.getPendientes() : [];
      const filaActual = todasActual.find(p => String(p.id_pendiente || '').trim() === idLimpio);
      if (filaActual) {
        filaActual.estado = 'RESUELTA';
        filaActual.fecha_resolucion = ahoraIso;
        if (this.repo && typeof this.repo.savePendientes === 'function') {
          this.repo.savePendientes(todasActual);
        }
      }
      if (this.repo && typeof this.repo.appendLogOperacion === 'function') {
        this.repo.appendLogOperacion({
          id_log: this._nuevoId_('LOG'),
          fecha_hora: ahoraIso,
          usuario: usuario || 'SISTEMA',
          operacion: 'RESOLVER_PENDIENTE',
          codigo_articulo: fila.articulo || '',
          codigo_envase: fila.envase || '',
          cantidad_cajas: totalCajasAnuladas,
          destino: `${fila.tipo_doc || ''} ${fila.serie || ''}/${fila.numero || ''}`.trim(),
          motivo: 'DESAPARECIDO_EN_ERP',
          referencia: fila.id_pendiente,
          estado: 'RESUELTA',
          observaciones: notaLimpia
        });
      }
      return {
        success: true,
        id_pendiente: fila.id_pendiente,
        estado: 'RESUELTA',
        fecha_resolucion: ahoraIso,
        capas_anuladas: anulaciones.length,
        cajas_anuladas: totalCajasAnuladas
      };
    } finally {
      this.movementService._releaseLock();
    }
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    PendientesService
  };
}
