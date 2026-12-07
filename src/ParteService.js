/**
 * STOCK-LIGHT — ParteService.js
 *
 * Parte de stock de la noche (T-029), de solo lectura.
 * Usa InicioService.obtenerInicio() como única fuente de datos para que el parte diga
 * exactamente lo mismo que la pantalla.
 */

if (typeof require !== 'undefined') {
  try {
    const inicioMod = require('./InicioService');
    global.InicioService = global.InicioService || inicioMod.InicioService;
  } catch (e) {}
  try {
    const nombresMod = require('./NombresLegibles');
    global.nombreLegible_ = global.nombreLegible_ || nombresMod.nombreLegible_;
    global.etiquetaArticuloEnVariedad_ = global.etiquetaArticuloEnVariedad_ || nombresMod.etiquetaArticuloEnVariedad_;
  } catch (e) {}
  try {
    const idsMod = require('./Ids');
    global.nuevoId = global.nuevoId || idsMod.nuevoId;
  } catch (e) {}
  try {
    const segMod = require('./Seguridad');
    global.usuarioActual_ = global.usuarioActual_ || segMod.usuarioActual_;
  } catch (e) {}
  try {
    const calMod = require('./CalibreCategoria');
    global.extraerCalibreYCategoria = global.extraerCalibreYCategoria || calMod.extraerCalibreYCategoria;
  } catch (e) {}
  try {
    const fechasMod = require('./Fechas');
    global.diaOperacionMovimiento_ = global.diaOperacionMovimiento_ || fechasMod.diaOperacionMovimiento_;
  } catch (e) {}
  try {
    const tiposMod = require('./Tipos');
    global.compilarReglasParte_ = global.compilarReglasParte_ || tiposMod.compilarReglasParte_;
    global.tipoDeArticulo_ = global.tipoDeArticulo_ || tiposMod.tipoDeArticulo_;
    global.agruparTiposDePartidas_ = global.agruparTiposDePartidas_ || tiposMod.agruparTiposDePartidas_;
    global.normalizarColorTipo_ = global.normalizarColorTipo_ || tiposMod.normalizarColorTipo_;
    global.COLOR_OTROS_TIPO_ = global.COLOR_OTROS_TIPO_ || tiposMod.COLOR_OTROS_TIPO_;
  } catch (e) {}
}

const PARTE_DESTINATARIOS_KEY = 'PARTE_DESTINATARIOS';
const PARTE_HORA_KEY = 'PARTE_HORA';
const PARTE_HORA_DEFECTO = 21;
const PARTE_HANDLER = 'enviarParteDiario_';
const PARTE_OCULTAR_FAMILIAS_VACIAS_KEY = 'PARTE_OCULTAR_FAMILIAS_VACIAS';
const PARTE_DIAS_AVISO_KEY = 'PARTE_DIAS_AVISO';
const PARTE_DIAS_AVISO_DEFECTO = 4;

/**
 * Formatea un número con miles separados por punto.
 * @param {*} valor
 * @returns {string}
 */
function _fmtNumeroParte_(valor) {
  return String(Math.round(Number(valor) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formatea una fecha canónica YYYY-MM-DD como DD/MM.
 * @param {*} valor
 * @returns {string}
 */
function _fmtFechaDdMmParte_(valor) {
  if (valor === null || valor === undefined) return '';
  if (valor instanceof Date) {
    if (isNaN(valor.getTime())) return '';
    const partes = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Madrid',
      day: '2-digit',
      month: '2-digit'
    }).formatToParts(valor);
    const dia = (partes.find(p => p.type === 'day') || {}).value || '';
    const mes = (partes.find(p => p.type === 'month') || {}).value || '';
    return dia && mes ? `${dia}/${mes}` : '';
  }
  const texto = String(valor).trim();
  const iso = /^(\d{4})-(\d{2})-(\d{2})/.exec(texto);
  if (iso) return `${iso[3]}/${iso[2]}`;
  const barras = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(texto);
  if (barras) return `${String(Number(barras[1])).padStart(2, '0')}/${String(Number(barras[2])).padStart(2, '0')}`;
  return texto;
}

/**
 * Formatea una antigüedad en días como en la interfaz.
 * @param {*} valor
 * @returns {string}
 */
function _fmtDiasParte_(valor) {
  const dias = Math.max(0, Math.round(Number(valor) || 0));
  if (dias === 0) return 'hoy';
  if (dias === 1) return '1 día';
  return `${_fmtNumeroParte_(dias)} días`;
}

/**
 * Hora actual en Europe/Madrid, formato HH:mm.
 * @param {Function|Date|string|number} [reloj]
 * @returns {string}
 */
function _horaMadridParte_(reloj) {
  let fecha;
  if (typeof reloj === 'function') {
    const valor = reloj();
    fecha = valor instanceof Date ? valor : new Date(valor);
  } else if (reloj instanceof Date) {
    fecha = reloj;
  } else if (reloj !== undefined && reloj !== null) {
    fecha = new Date(reloj);
  } else {
    fecha = new Date();
  }
  if (isNaN(fecha.getTime())) fecha = new Date();

  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    return Utilities.formatDate(fecha, 'Europe/Madrid', 'HH:mm');
  }

  const partes = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Madrid',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23'
  }).formatToParts(fecha);
  const hora = (partes.find(p => p.type === 'hour') || {}).value || '';
  const minuto = (partes.find(p => p.type === 'minute') || {}).value || '';
  return `${hora}:${minuto}`;
}

/**
 * Fecha de hoy en Europe/Madrid (YYYY-MM-DD), solo como respaldo.
 * @param {Function|Date|string|number} [reloj]
 * @returns {string}
 */
function _hoyMadridParte_(reloj) {
  let fecha;
  if (typeof reloj === 'function') {
    const valor = reloj();
    fecha = valor instanceof Date ? valor : new Date(valor);
  } else if (reloj instanceof Date) {
    fecha = reloj;
  } else if (reloj !== undefined && reloj !== null) {
    fecha = new Date(reloj);
  } else {
    fecha = new Date();
  }
  if (isNaN(fecha.getTime())) fecha = new Date();

  if (typeof Utilities !== 'undefined' && Utilities && typeof Utilities.formatDate === 'function') {
    return Utilities.formatDate(fecha, 'Europe/Madrid', 'yyyy-MM-dd');
  }
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Madrid',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(fecha);
}

/**
 * Escapa texto para insertarlo en HTML.
 * @param {*} valor
 * @returns {string}
 */
function _escHtmlParte_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Agrupa las partidas de una variedad por artículo + envase y las ordena por cajas.
 * @param {Object} variedad
 * @returns {Array<{articulo:string, envase:string, etiqueta:string, cajas:number}>}
 */
function _desgloseVariedadParte_(variedad) {
  const partidas = variedad && Array.isArray(variedad.partidas) ? variedad.partidas : [];
  const mapa = new Map();

  for (const partida of partidas) {
    if (!partida) continue;
    const articulo = String(partida.articulo || '').trim();
    const envase = String(partida.envase || '').trim();
    const clave = `${articulo}|${envase}`;
    if (!mapa.has(clave)) {
      mapa.set(clave, { articulo, envase, cajas: 0 });
    }
    mapa.get(clave).cajas += Number(partida.cajas || 0);
  }

  const desglose = Array.from(mapa.values()).map((item) => ({
    articulo: item.articulo,
    envase: item.envase,
    etiqueta: [
      etiquetaArticuloEnVariedad_(item.articulo, variedad && variedad.grupo),
      nombreLegible_(item.envase)
    ].filter(Boolean).join(' '),
    cajas: item.cajas
  }));

  desglose.sort((a, b) => {
    if (b.cajas !== a.cajas) return b.cajas - a.cajas;
    const cmpArticulo = a.articulo.localeCompare(b.articulo);
    if (cmpArticulo !== 0) return cmpArticulo;
    return a.envase.localeCompare(b.envase);
  });

  return desglose;
}

/**
 * Texto del bloque de pendientes. Vacío si no hay pendientes.
 * @param {Object} pendientes
 * @returns {string}
 */
function _textoPendientesParte_(pendientes) {
  if (!pendientes) return '';
  const total = Number(pendientes.totalDocumentos !== undefined ? pendientes.totalDocumentos : pendientes.total) || 0;
  if (total <= 0) return '';

  const porMotivo = pendientes.porMotivo || {};
  const partes = [];
  const stock = Number(porMotivo.STOCK_INSUFICIENTE || 0);
  const desconocido = Number(porMotivo.SEGUIMIENTO_DESCONOCIDO || 0);
  const modificado = Number(porMotivo.MODIFICADO_EN_ERP || 0);

  if (stock > 0) {
    partes.push(`${stock} ${stock === 1 ? 'venta' : 'ventas'} sin stock`);
  }
  if (desconocido > 0) {
    partes.push(`${desconocido} ${desconocido === 1 ? 'documento' : 'documentos'} con seguimiento desconocido`);
  }
  if (modificado > 0) {
    partes.push(`${modificado} ${modificado === 1 ? 'documento' : 'documentos'} modificado${modificado === 1 ? '' : 's'} en ERP`);
  }
  if (partes.length === 0) {
    partes.push(`${total} ${total === 1 ? 'documento' : 'documentos'} pendiente${total === 1 ? '' : 's'}`);
  }

  return `Pendientes: ${partes.join(' · ')}`;
}

/**
 * Texto de «Importado hasta»; siempre devuelve algo.
 * @param {Object} importadoHasta
 * @returns {string}
 */
function _textoImportadoParte_(importadoHasta) {
  const importado = importadoHasta || {};
  const compras = _fmtFechaDdMmParte_(importado.compras) || '—';
  const ventas = _fmtFechaDdMmParte_(importado.ventas) || '—';
  return `Importado hasta: C ${compras} · V ${ventas}`;
}

/**
 * Línea de cierre incompleto para el parte (T-043). No cuenta el paso 6 (enviar el
 * parte), porque es el propio envío el que se está haciendo.
 * @param {Object} cierre
 * @returns {string}
 */
function _textoCierreIncompletoParte_(cierre) {
  if (!cierre || !Array.isArray(cierre.pasos)) return '';
  const pendientes = cierre.pasos.filter(paso => (
    paso
    && (paso.clave ? String(paso.clave).trim().toLowerCase() !== 'parte' : Number(paso.n) !== 6)
    && String(paso.estado || '').trim().toUpperCase() === 'PENDIENTE'
  ));
  if (pendientes.length === 0) return '';
  const numeros = pendientes.map(paso => Number(paso.n)).filter(n => Number.isFinite(n));
  if (numeros.length === 0) return 'Cierre incompleto.';
  if (numeros.length === 1) return `Cierre incompleto: falta el paso ${numeros[0]}.`;
  const lista = `${numeros.slice(0, -1).join(', ')} y ${numeros[numeros.length - 1]}`;
  return `Cierre incompleto: faltan los pasos ${lista}.`;
}

/**
 * Normaliza texto para comparación sin mayúsculas ni tildes (T-047).
 * @param {*} valor
 * @returns {string}
 */
function _normTextoParte_(valor) {
  return String(valor === null || valor === undefined ? '' : valor)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Clave de comparación de una familia: nombre legible sin tildes ni mayúsculas, de modo que
 * «TOMATE MORESCO» y «Moresco» sean la misma familia (T-047).
 * @param {*} nombre
 * @returns {string}
 */
function _claveFamiliaParte_(nombre) {
  const legible = typeof nombreLegible_ === 'function' ? nombreLegible_(nombre) : String(nombre || '');
  return _normTextoParte_(legible);
}

/**
 * Extrae el código corto de categoría ('I', 'II', 'EXTRA', 'ESTANDAR', 'S/C')
 * usando CalibreCategoria.extraerCalibreYCategoria (T-047).
 * @param {string} articulo
 * @returns {string}
 */
function _categoriaCortaParte_(articulo) {
  const fn = typeof extraerCalibreYCategoria === 'function' ? extraerCalibreYCategoria : null;
  if (!fn) return '';
  const ext = fn(String(articulo || ''));
  const cat = _normTextoParte_(ext && ext.categoria);
  if (!cat || cat === 's/c') return 'S/C';
  if (cat === 'extra') return 'EXTRA';
  if (cat.startsWith('1') || cat.includes('(i)')) return 'I';
  if (cat.startsWith('2') || cat.includes('(ii)')) return 'II';
  if (cat.includes('estandar')) return 'ESTANDAR';
  return cat.toUpperCase();
}

/**
 * Normaliza un filtro de categoría de PARTE_LINEAS a su código corto.
 * @param {*} valor
 * @returns {string}
 */
function _normalizarFiltroCategoriaParte_(valor) {
  const norm = _normTextoParte_(valor).replace(/^cat\.?\s*/i, '').trim();
  if (!norm) return '';
  if (norm === 'extra') return 'EXTRA';
  if (norm === 'i' || norm === '1' || norm === '1a' || norm === '1ª' || norm.startsWith('1a ')) return 'I';
  if (norm === 'ii' || norm === '2' || norm === '2a' || norm === '2ª' || norm.startsWith('2a ')) return 'II';
  if (norm === 'estandar') return 'ESTANDAR';
  if (norm === 's/c' || norm === 'sc') return 'S/C';
  return norm.toUpperCase();
}

/**
 * Comprueba si un artículo cumple la condición de categoría de una línea de parte.
 * @param {string} articulo
 * @param {string} condicionCategoria
 * @returns {boolean}
 */
function _categoriaCoincideParte_(articulo, condicionCategoria) {
  const filtro = _normalizarFiltroCategoriaParte_(condicionCategoria);
  if (!filtro) return true;
  const corta = _categoriaCortaParte_(articulo);
  if (corta === filtro) return true;
  const fn = typeof extraerCalibreYCategoria === 'function' ? extraerCalibreYCategoria : null;
  if (!fn) return false;
  const ext = fn(String(articulo || ''));
  return _normTextoParte_(ext && ext.categoria) === _normTextoParte_(condicionCategoria);
}

/**
 * Etiqueta legible de categoría para el formato por defecto (sin configuración).
 * @param {string} codigoCat
 * @returns {string}
 */
function _etiquetaCategoriaParte_(codigoCat) {
  if (codigoCat === 'I') return 'Cat. I';
  if (codigoCat === 'II') return 'Cat. II';
  if (codigoCat === 'EXTRA') return 'Extra';
  return '';
}

/**
 * Quita el calibre (y la categoría redundante) del nombre legible del artículo
 * para agrupar el parte móvil cuando no hay configuración en PARTE_LINEAS (T-047).
 * @param {string} articulo
 * @returns {string}
 */
function _articuloSinCalibreParte_(articulo) {
  const legible = typeof nombreLegible_ === 'function'
    ? nombreLegible_(articulo)
    : String(articulo || '').trim();
  if (!legible) return '';
  const tokens = legible.split(/\s+/);
  const calibres = new Set(['GGG', 'GG/GGG', 'GG', 'G', 'MMM', 'MM', 'M', 'S/C', 'UND', 'UNID']);
  const categorias = new Set(['I', 'II', 'EXTRA']);
  const filtrados = tokens.filter((t) => {
    const up = t.replace(/[(),;]/g, '').toUpperCase();
    return !calibres.has(up) && !categorias.has(up);
  });
  return (filtrados.join(' ').trim()) || legible;
}

/**
 * Comprueba si un valor de la columna `activo` está activo (vacío = activo).
 * @param {*} valor
 * @returns {boolean}
 */
function _esActivoParte_(valor) {
  if (valor === undefined || valor === null || valor === '') return true;
  if (typeof valor === 'boolean') return valor;
  const norm = _normTextoParte_(valor);
  return norm !== 'no' && norm !== 'false' && norm !== '0' && norm !== 'inactivo';
}

/**
 * Formatea la lista `sacar_primero` en una sola línea legible.
 * Agrupa familias que comparten fecha y días: «Moresco y Azul (23/11, 6 días)».
 * @param {Array<{familia:string, fecha:string, dias:number}>} lista
 * @returns {string}
 */
function _formatearSacarPrimeroParte_(lista) {
  if (!Array.isArray(lista) || lista.length === 0) return '';
  const grupos = [];
  const porClave = new Map();
  for (const item of lista) {
    if (!item || !item.familia) continue;
    const clave = `${item.fecha || ''}|${Number(item.dias || 0)}`;
    if (!porClave.has(clave)) {
      const grp = { familias: [], fecha: item.fecha || '', dias: Number(item.dias || 0) };
      porClave.set(clave, grp);
      grupos.push(grp);
    }
    porClave.get(clave).familias.push(String(item.familia).trim());
  }
  if (grupos.length === 0) return '';
  const partes = grupos.map((g) => {
    let nombres = '';
    if (g.familias.length === 1) {
      nombres = g.familias[0];
    } else if (g.familias.length === 2) {
      nombres = `${g.familias[0]} y ${g.familias[1]}`;
    } else {
      nombres = `${g.familias.slice(0, -1).join(', ')} y ${g.familias[g.familias.length - 1]}`;
    }
    const detalle = g.fecha ? `${g.fecha}, ${_fmtDiasParte_(g.dias)}` : _fmtDiasParte_(g.dias);
    return `${nombres} (${detalle})`;
  });
  return `⚠ Sacar primero: ${partes.join(' · ')}`;
}

/**
 * Texto corto para acompañar la imagen en WhatsApp (T-047 regla 5).
 * @param {string} fecha
 * @param {string} hora
 * @param {number} total
 * @param {Array<Object>} sacarPrimero
 * @returns {string}
 */
function _construirTextoCortoParte_(fecha, hora, total, sacarPrimero) {
  const lineas = [`Stock ${fecha} · ${hora} · ${_fmtNumeroParte_(total)} cajas`];
  const avisoSacar = _formatearSacarPrimeroParte_(sacarPrimero);
  if (avisoSacar) lineas.push(avisoSacar);
  return lineas.join('\n');
}

/**
 * Texto largo en formato VISTA MÓVIL para «Copiar texto» y cuerpo plano del correo (T-047 regla 5).
 * @param {Object} parteMovil
 * @returns {string}
 */
function _construirTextoLargoParte_(parteMovil) {
  const lineas = [
    `STOCK · ${parteMovil.fecha} · ${parteMovil.hora}`,
    `Total: ${_fmtNumeroParte_(parteMovil.total)} cajas`
  ];
  const familias = Array.isArray(parteMovil.familias) ? parteMovil.familias : [];
  for (const fam of familias) {
    if (!fam || Number(fam.total || 0) <= 0) continue;
    lineas.push('');
    lineas.push(`${String(fam.nombre || '').toUpperCase()} · ${_fmtNumeroParte_(fam.total)}`);
    const items = Array.isArray(fam.lineas) ? fam.lineas : [];
    for (const lin of items) {
      if (!lin || Number(lin.cajas || 0) <= 0) continue;
      const fmtStr = lin.formato ? ` (${lin.formato})` : '';
      lineas.push(`  ${lin.etiqueta}${fmtStr}: ${_fmtNumeroParte_(lin.cajas)}`);
    }
  }
  const avisoSacar = _formatearSacarPrimeroParte_(parteMovil.sacar_primero);
  if (avisoSacar) {
    lineas.push('');
    lineas.push(avisoSacar);
  }
  if (parteMovil.confeccion_texto) {
    lineas.push('');
    lineas.push(parteMovil.confeccion_texto);
  }
  if (parteMovil.pendientes_texto || parteMovil.importado_texto) {
    lineas.push('');
    lineas.push(parteMovil.pendientes_texto
      ? `${parteMovil.pendientes_texto} · ${parteMovil.importado_texto}`
      : parteMovil.importado_texto);
  }
  if (parteMovil.cierre_texto) {
    lineas.push(parteMovil.cierre_texto);
  }
  return lineas.join('\n');
}

/**
 * Normaliza y valida una lista de líneas para PARTE_LINEAS (T-047).
 * @param {Array<Object>} lista
 * @returns {Array<Object>}
 */
function normalizarLineasParte_(lista) {
  if (!Array.isArray(lista)) {
    throw new Error('La configuración de líneas del parte debe ser una lista.');
  }
  return lista.map((item, idx) => {
    if (!item || typeof item !== 'object') {
      throw new Error(`Línea de parte inválida en posición ${idx + 1}.`);
    }
    const familia = String(item.familia || '').trim();
    const etiqueta = String(item.etiqueta || '').trim();
    if (!familia) throw new Error(`Falta la familia en la línea ${idx + 1} del parte.`);
    if (!etiqueta) throw new Error(`Falta la etiqueta en la línea ${idx + 1} del parte.`);
    const ordenRaw = item.orden !== undefined && item.orden !== null && String(item.orden).trim() !== ''
      ? Number(item.orden)
      : (idx + 1);
    const orden = Number.isFinite(ordenRaw) ? ordenRaw : (idx + 1);
    const colorRaw = String(item.color === undefined || item.color === null ? '' : item.color).trim();
    const normColorFn = typeof normalizarColorTipo_ === 'function' ? normalizarColorTipo_ : null;
    const colorNorm = colorRaw ? (normColorFn ? normColorFn(colorRaw) : colorRaw) : '';
    if (colorRaw && !colorNorm) {
      throw new Error(`Color inválido en la línea ${idx + 1} del parte (usa formato #RRGGBB).`);
    }
    return {
      familia,
      orden,
      etiqueta,
      formato: String(item.formato || '').trim(),
      articulo_contiene: String(item.articulo_contiene || '').trim(),
      envase_contiene: String(item.envase_contiene || '').trim(),
      categoria: String(item.categoria || '').trim(),
      activo: _esActivoParte_(item.activo) ? 'SI' : 'NO',
      tipo: String(item.tipo === undefined || item.tipo === null ? '' : item.tipo).trim(),
      color: colorNorm
    };
  });
}

/**
 * Construye la estructura de variedades del parte a partir de obtenerInicio().
 * @param {Object} inicio
 * @returns {Array<Object>}
 */
function _variedadesParte_(inicio) {
  const variedades = inicio && Array.isArray(inicio.variedades) ? inicio.variedades : [];
  return variedades
    .filter(variedad => variedad && Number(variedad.cajas || 0) > 0)
    .map((variedad) => {
      const desglose = _desgloseVariedadParte_(variedad);
      return {
        grupo: String(variedad.grupo || '').trim(),
        grupoLegible: nombreLegible_(variedad.grupo).toUpperCase(),
        cajas: Number(variedad.cajas || 0),
        sale_primero: variedad.sale_primero || '',
        dias: variedad.dias,
        desglose,
        textoDesglose: desglose.map(item => `${item.etiqueta} ${_fmtNumeroParte_(item.cajas)}`.trim()).join(' · '),
        textoVentaPrimero: variedad.sale_primero
          ? `Sale primero: ${_fmtFechaDdMmParte_(variedad.sale_primero)} (${_fmtDiasParte_(variedad.dias)})`
          : ''
      };
    });
}

class ParteService {
  /**
   * @param {Object} [options]
   * @param {Object} [options.inicioService]
   * @param {Object} [options.repository]
   * @param {Object} [options.catalogoService]
   * @param {Object} [options.pendientesService]
   * @param {Function|Date|string} [options.clock] - Reloj inyectable para la hora.
   * @param {Function|Date|string} [options.reloj] - Alias de clock.
   */
  constructor(options = {}) {
    const InicioClass = (typeof InicioService !== 'undefined')
      ? InicioService
      : (typeof require !== 'undefined' ? require('./InicioService').InicioService : null);

    this.inicioService = options.inicioService || (InicioClass
      ? new InicioClass({
        repository: options.repository,
        catalogoService: options.catalogoService,
        pendientesService: options.pendientesService,
        configCatalogo: options.configCatalogo,
        cacheService: options.cacheService,
        reloj: options.reloj !== undefined ? options.reloj : options.clock
      })
      : null);
    if (!this.inicioService) throw new Error('InicioService no está disponible en ParteService.');

    this.repo = options.repository || this.inicioService.repo || null;
    this.clock = options.clock !== undefined ? options.clock : options.reloj;
    this.cacheService = options.cacheService || null;
  }

  /**
   * Genera el parte a partir de InicioService.obtenerInicio().
   * @param {Object} [options]
   * @param {string} [options.hoy] - Fecha de referencia YYYY-MM-DD.
   * @returns {{ fecha: string, hora: string, texto: string, html: string, datos: Object }}
   */
  generarParte(options = {}) {
    const opcionesInicio = {};
    if (options && options.hoy !== undefined && options.hoy !== null && String(options.hoy).trim() !== '') {
      opcionesInicio.hoy = options.hoy;
    }
    if (options && options.incluirCierre !== undefined) {
      opcionesInicio.incluirCierre = options.incluirCierre;
    }
    const inicio = this.inicioService.obtenerInicio(opcionesInicio);

    const reloj = options && (options.clock !== undefined ? options.clock : options.reloj);
    const fechaIso = (inicio && inicio.fecha_referencia)
      ? String(inicio.fecha_referencia).trim()
      : _hoyMadridParte_(reloj !== undefined ? reloj : this.clock);
    const fecha = _fmtFechaDdMmParte_(fechaIso);
    const hora = _horaMadridParte_(reloj !== undefined ? reloj : this.clock);
    const variedades = _variedadesParte_(inicio);
    const total = Number(inicio && inicio.total || 0);
    const pendientesTexto = _textoPendientesParte_(inicio && inicio.pendientes);
    const importadoTexto = _textoImportadoParte_(inicio && inicio.importado_hasta);
    const cierreTexto = _textoCierreIncompletoParte_(inicio && inicio.cierre);
    let confeccionResumen = null;
    try {
      const DescuadreClass = (typeof DescuadreService !== 'undefined')
        ? DescuadreService
        : (typeof require !== 'undefined' ? require('./DescuadreService').DescuadreService : null);
      if (DescuadreClass && this.repo) {
        const descSvc = new DescuadreClass({
          repository: this.repo,
          reloj: reloj !== undefined ? reloj : this.clock
        });
        confeccionResumen = descSvc.resumenConfeccionDia(fechaIso);
      }
    } catch (errConf) {}
    const confeccionTexto = confeccionResumen && confeccionResumen.texto ? String(confeccionResumen.texto) : '';

    const lineas = [
      `STOCK · ${fecha} · ${hora}`,
      `Total: ${_fmtNumeroParte_(total)} cajas`
    ];

    for (const variedad of variedades) {
      lineas.push('');
      lineas.push(`${variedad.grupoLegible} · ${_fmtNumeroParte_(variedad.cajas)}`);
      if (variedad.textoDesglose) lineas.push(variedad.textoDesglose);
      if (variedad.textoVentaPrimero) lineas.push(variedad.textoVentaPrimero);
    }

    if (confeccionTexto) {
      lineas.push('');
      lineas.push(confeccionTexto);
    }

    lineas.push('');
    lineas.push(pendientesTexto ? `${pendientesTexto} · ${importadoTexto}` : importadoTexto);
    if (cierreTexto) lineas.push(cierreTexto);

    const texto = lineas.join('\n');
    const html = this._htmlParte_(fecha, hora, total, variedades, pendientesTexto, importadoTexto, cierreTexto, confeccionTexto);
    if (inicio && typeof inicio === 'object' && confeccionTexto) {
      inicio.confeccion_texto = confeccionTexto;
      inicio.confeccion = confeccionResumen;
    }

    return {
      fecha,
      hora,
      texto,
      html,
      confeccion: confeccionResumen,
      datos: inicio
    };
  }

  /**
   * Genera el parte móvil con estructura VISTA MÓVIL (T-047):
   * por familia (en orden de AGRUPACIONES), líneas configurables de PARTE_LINEAS
   * (o agrupación automática por artículo sin calibre y categoría si no hay configuración),
   * subtotales, gran total, `sacar_primero` (>= umbral días) y avisos de combinaciones sin regla.
   *
   * @param {Object} [options]
   * @returns {Object}
   */
  obtenerParteMovil(options = {}) {
    const reloj = options && (options.clock !== undefined ? options.clock : options.reloj);
    const ocultarFamiliasVacias = options && options.ocultarFamiliasVacias !== undefined
      ? Boolean(options.ocultarFamiliasVacias)
      : leerOcultarFamiliasVaciasParte_(options);
    const diasAviso = options && options.diasAviso !== undefined && options.diasAviso !== null
      ? Math.max(0, Number(options.diasAviso))
      : leerDiasAvisoParte_(options);
    const rolClave = String(
      (options && options.rol)
      || (typeof rolActual_ === 'function' ? rolActual_() : '')
      || (options && options.incluirCierre === false ? 'CONSULTA' : 'GENERAL')
    ).trim().toUpperCase() || 'GENERAL';
    const datosVersion = (this.repo && typeof this.repo.getDatosVersion === 'function')
      ? this.repo.getDatosVersion()
      : '0';
    const fechaPrevia = (options && options.hoy && String(options.hoy).trim())
      ? String(options.hoy).trim().slice(0, 10)
      : _hoyMadridParte_(reloj !== undefined ? reloj : this.clock);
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
      ? cacheMod.resolver(options && options.cacheService ? options.cacheService : this.cacheService)
      : null;
    const puedeUsarCache = Boolean(cache && !(options && options.sinCache) && !(options && Array.isArray(options.lineasParte)));
    const claveCache = `parte:v1:${datosVersion}:${fechaPrevia}:${rolClave}:${ocultarFamiliasVacias ? 1 : 0}:${diasAviso}`;
    if (puedeUsarCache && typeof cacheMod.leer === 'function') {
      const enCache = cacheMod.leer(cache, claveCache);
      if (enCache) return enCache;
    }

    const opcionesInicio = {};
    if (options && options.hoy !== undefined && options.hoy !== null && String(options.hoy).trim() !== '') {
      opcionesInicio.hoy = options.hoy;
    }
    if (options && options.incluirCierre !== undefined) {
      opcionesInicio.incluirCierre = options.incluirCierre;
    }
    if (options && options.sinCache) {
      opcionesInicio.sinCache = true;
    }
    const inicio = this.inicioService.obtenerInicio(opcionesInicio);

    const fechaIso = (inicio && inicio.fecha_referencia)
      ? String(inicio.fecha_referencia).trim()
      : _hoyMadridParte_(reloj !== undefined ? reloj : this.clock);
    const fecha = _fmtFechaDdMmParte_(fechaIso);
    const hora = _horaMadridParte_(reloj !== undefined ? reloj : this.clock);

    // 1. Leer configuración de PARTE_LINEAS (inyectable o desde repositorio).
    let rawLineas = [];
    if (options && Array.isArray(options.lineasParte)) {
      rawLineas = options.lineasParte;
    } else if (this.repo && typeof this.repo.getParteLineas === 'function') {
      try {
        rawLineas = this.repo.getParteLineas() || [];
      } catch (e) {
        rawLineas = [];
      }
    }

    const reglasComp = typeof compilarReglasParte_ === 'function'
      ? compilarReglasParte_(rawLineas)
      : { hayConfiguracion: false, porFamilia: new Map(), ordenFamilias: [] };
    const hayConfiguracion = Boolean(reglasComp.hayConfiguracion);
    const configPorFamilia = reglasComp.porFamilia;
    const familiasConfigOrden = reglasComp.ordenFamilias;

    // 2. Construir familias en el orden de AGRUPACIONES (el mismo de inicio.variedades).
    const variedades = inicio && Array.isArray(inicio.variedades) ? inicio.variedades : [];
    const familias = [];
    const avisos = [];
    const familiasVistas = new Set();

    const procesarFamilia = (nombreGrupo, partidas) => {
      const famKey = _claveFamiliaParte_(nombreGrupo);
      familiasVistas.add(famKey);
      const nombreMostrar = typeof nombreLegible_ === 'function'
        ? nombreLegible_(nombreGrupo)
        : String(nombreGrupo || '').trim();

      // Agrupar partidas por (articulo, envase) con cajas > 0.
      const combosMap = new Map();
      for (const p of (Array.isArray(partidas) ? partidas : [])) {
        if (!p) continue;
        const c = Number(p.cajas || 0);
        if (c <= 0) continue;
        const art = String(p.articulo || '').trim();
        const env = String(p.envase || '').trim();
        const key = `${art}|${env}`;
        if (!combosMap.has(key)) combosMap.set(key, { articulo: art, envase: env, cajas: 0, maxDias: 0 });
        const itemCombo = combosMap.get(key);
        itemCombo.cajas += c;
        const dP = Number(p.dias || 0);
        if (dP > itemCombo.maxDias) itemCombo.maxDias = dP;
      }
      const combos = Array.from(combosMap.values());

      let lineasFamilia = [];
      if (hayConfiguracion) {
        const cfg = configPorFamilia.get(famKey);
        const reglas = cfg ? cfg.reglas : [];
        lineasFamilia = reglas.map((r) => ({
          etiqueta: r.etiqueta,
          formato: r.formato,
          tipo: r.tipo,
          color: r.color,
          cajas: 0,
          aviso_antiguedad: false
        }));
        let otrosCajas = 0;
        let otrosAntiguo = false;

        for (const combo of combos) {
          const match = typeof tipoDeArticulo_ === 'function'
            ? tipoDeArticulo_(nombreGrupo, combo.articulo, combo.envase, reglasComp)
            : { esOtros: true, reglaIndex: -1 };
          if (!match.esOtros && match.reglaIndex >= 0 && lineasFamilia[match.reglaIndex]) {
            lineasFamilia[match.reglaIndex].cajas += combo.cajas;
            if (combo.maxDias >= diasAviso) lineasFamilia[match.reglaIndex].aviso_antiguedad = true;
          } else {
            otrosCajas += combo.cajas;
            if (combo.maxDias >= diasAviso) otrosAntiguo = true;
            const artLeg = typeof nombreLegible_ === 'function' ? nombreLegible_(combo.articulo) : combo.articulo;
            const envLeg = typeof nombreLegible_ === 'function' ? nombreLegible_(combo.envase) : combo.envase;
            const desc = envLeg ? `${artLeg} · ${envLeg}` : artLeg;
            avisos.push(`Sin línea configurada en ${nombreMostrar}: ${desc} (${_fmtNumeroParte_(combo.cajas)} cj) → Otros`);
          }
        }
        if (otrosCajas > 0) {
          lineasFamilia.push({
            etiqueta: 'Otros',
            formato: 'Sin clasificar',
            tipo: 'Otros',
            color: typeof COLOR_OTROS_TIPO_ === 'string' ? COLOR_OTROS_TIPO_ : '#71757E',
            cajas: otrosCajas,
            aviso_antiguedad: otrosAntiguo,
            es_otros: true
          });
        }
      } else {
        // Sin configuración: agrupar por artículo sin calibre y categoría (T-047 regla 1).
        const autoMap = new Map();
        for (const combo of combos) {
          const etiq = _articuloSinCalibreParte_(combo.articulo);
          const catCod = _categoriaCortaParte_(combo.articulo);
          const formato = _etiquetaCategoriaParte_(catCod);
          const clave = `${_normTextoParte_(etiq)}|${catCod}`;
          if (!autoMap.has(clave)) {
            autoMap.set(clave, { etiqueta: etiq, formato, cajas: 0, aviso_antiguedad: false });
          }
          const entryAuto = autoMap.get(clave);
          entryAuto.cajas += combo.cajas;
          if (combo.maxDias >= diasAviso) entryAuto.aviso_antiguedad = true;
        }
        lineasFamilia = Array.from(autoMap.values()).sort((a, b) => {
          if (b.cajas !== a.cajas) return b.cajas - a.cajas;
          const cmpEtiq = a.etiqueta.localeCompare(b.etiqueta);
          if (cmpEtiq !== 0) return cmpEtiq;
          return a.formato.localeCompare(b.formato);
        });
      }

      const totalFamilia = lineasFamilia.reduce((acc, l) => acc + Number(l.cajas || 0), 0);
      if (ocultarFamiliasVacias && totalFamilia <= 0) return;
      if (!hayConfiguracion && totalFamilia <= 0 && lineasFamilia.length === 0) {
        if (ocultarFamiliasVacias) return;
        // Sin configuración y sin stock ni líneas, no aporta filas útiles.
        return;
      }

      const tiposFamilia = typeof agruparTiposDePartidas_ === 'function'
        ? agruparTiposDePartidas_(nombreGrupo, partidas, reglasComp)
        : [];
      familias.push({
        nombre: nombreMostrar,
        grupo: String(nombreGrupo || '').trim(),
        total: totalFamilia,
        tipos: tiposFamilia,
        lineas: lineasFamilia
      });
    };

    for (const v of variedades) {
      if (!v) continue;
      procesarFamilia(v.grupo, v.partidas);
    }

    // Familias configuradas en PARTE_LINEAS que no aparecían en inicio.variedades.
    if (hayConfiguracion && !ocultarFamiliasVacias) {
      for (const famKey of familiasConfigOrden) {
        if (familiasVistas.has(famKey)) continue;
        const cfg = configPorFamilia.get(famKey);
        if (!cfg) continue;
        procesarFamilia(cfg.nombreRaw, []);
      }
    }

    const totalCalculado = familias.reduce((acc, f) => acc + Number(f.total || 0), 0);

    // 3. Sacar primero: una sola lista con familias cuya partida más antigua tiene >= diasAviso días.
    const sacarPrimero = [];
    for (const v of variedades) {
      if (!v || Number(v.cajas || 0) <= 0 || !v.sale_primero) continue;
      const dias = Math.max(0, Math.round(Number(v.dias || 0)));
      if (dias >= diasAviso) {
        sacarPrimero.push({
          familia: typeof nombreLegible_ === 'function' ? nombreLegible_(v.grupo) : String(v.grupo || '').trim(),
          fecha: _fmtFechaDdMmParte_(v.sale_primero),
          dias
        });
      }
    }
    sacarPrimero.sort((a, b) => b.dias - a.dias);

    // 4. Confección del día (T-046) y pies informativos.
    let confeccionResumen = null;
    try {
      const DescuadreClass = (typeof DescuadreService !== 'undefined')
        ? DescuadreService
        : (typeof require !== 'undefined' ? require('./DescuadreService').DescuadreService : null);
      if (DescuadreClass && this.repo) {
        const descSvc = new DescuadreClass({
          repository: this.repo,
          reloj: reloj !== undefined ? reloj : this.clock
        });
        confeccionResumen = descSvc.resumenConfeccionDia(fechaIso);
      }
    } catch (errConf) {}
    const confeccionTexto = confeccionResumen && confeccionResumen.texto ? String(confeccionResumen.texto) : '';
    const pendientesTexto = _textoPendientesParte_(inicio && inicio.pendientes);
    const importadoTexto = _textoImportadoParte_(inicio && inicio.importado_hasta);
    const cierreTexto = _textoCierreIncompletoParte_(inicio && inicio.cierre);

    const resultado = {
      fecha,
      fecha_iso: fechaIso,
      hora,
      total: totalCalculado,
      familias,
      sacar_primero: sacarPrimero,
      avisos,
      confeccion: confeccionResumen,
      confeccion_texto: confeccionTexto,
      pendientes_texto: pendientesTexto,
      importado_texto: importadoTexto,
      cierre_texto: cierreTexto,
      resumen_hoy: (inicio && inicio.resumen_hoy) || null,
      configurado: hayConfiguracion,
      ocultar_familias_vacias: ocultarFamiliasVacias,
      dias_aviso: diasAviso,
      datos: inicio
    };

    resultado.texto_corto = _construirTextoCortoParte_(fecha, hora, totalCalculado, sacarPrimero);
    resultado.texto_largo = _construirTextoLargoParte_(resultado);
    resultado.texto = resultado.texto_largo;
    resultado.html = this._htmlParteMovil_(resultado);
    if (puedeUsarCache && typeof cacheMod.guardar === 'function') {
      const claveFinal = `parte:v1:${datosVersion}:${fechaIso}:${rolClave}:${ocultarFamiliasVacias ? 1 : 0}:${diasAviso}`;
      cacheMod.guardar(cache, claveFinal, resultado, 21600);
    }
    return resultado;
  }

  /**
   * HTML en formato tabla por familias (VISTA MÓVIL) para el correo de las 21:00 (T-047 regla 6).
   * Sin imágenes, con estilos en línea compatibles con clientes de correo.
   * @param {Object} parteMovil
   * @returns {string}
   */
  _htmlParteMovil_(parteMovil) {
    const familias = Array.isArray(parteMovil.familias) ? parteMovil.familias : [];
    const filas = [];
    for (const fam of familias) {
      const famCero = Number(fam.total || 0) <= 0;
      const colorFam = famCero ? '#888888' : '#111111';
      filas.push(`
        <tr style="background:#ecece7;">
          <td colspan="2" style="padding:8px 10px;border-top:2px solid #d4d4ce;font-size:13px;font-weight:bold;letter-spacing:0.04em;text-transform:uppercase;color:${colorFam};">${_escHtmlParte_(fam.nombre)}</td>
          <td align="right" style="padding:8px 10px;border-top:2px solid #d4d4ce;font-size:14px;font-weight:bold;font-family:Consolas,Menlo,monospace;color:${colorFam};white-space:nowrap;">${_fmtNumeroParte_(fam.total)}</td>
        </tr>`);
      const lineas = Array.isArray(fam.lineas) ? fam.lineas : [];
      for (const lin of lineas) {
        const esCero = Number(lin.cajas || 0) <= 0;
        const colorTexto = esCero ? '#999999' : '#1f1f1f';
        const colorFmt = esCero ? '#b0b0b0' : '#666666';
        filas.push(`
          <tr>
            <td style="padding:6px 10px 6px 18px;border-top:1px solid #ececec;font-size:13px;color:${colorTexto};">${_escHtmlParte_(lin.etiqueta)}</td>
            <td style="padding:6px 8px;border-top:1px solid #ececec;font-size:12px;color:${colorFmt};">${_escHtmlParte_(lin.formato || '')}</td>
            <td align="right" style="padding:6px 10px;border-top:1px solid #ececec;font-size:13px;font-weight:${esCero ? 'normal' : 'bold'};font-family:Consolas,Menlo,monospace;color:${colorTexto};white-space:nowrap;">${_fmtNumeroParte_(lin.cajas)}</td>
          </tr>`);
      }
    }

    const cuerpoTabla = filas.join('') || `
      <tr>
        <td colspan="3" style="padding:14px 10px;border-top:1px solid #dddddd;color:#666666;">Sin stock.</td>
      </tr>`;

    const avisoSacar = _formatearSacarPrimeroParte_(parteMovil.sacar_primero);
    const bloqueSacar = avisoSacar
      ? `<p style="margin:14px 0 0;padding:10px 12px;background:#fff8e6;border:1px solid #f0c36d;border-radius:6px;font-size:13px;font-weight:bold;color:#7a4a00;">${_escHtmlParte_(avisoSacar)}</p>`
      : '';
    const confeccion = parteMovil.confeccion_texto
      ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.45;color:#1f1f1f;white-space:pre-line;">${_escHtmlParte_(parteMovil.confeccion_texto)}</p>`
      : '';
    const pendientes = parteMovil.pendientes_texto
      ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.4;color:#3f3f3f;">${_escHtmlParte_(parteMovil.pendientes_texto)}</p>`
      : '';
    const importado = parteMovil.importado_texto
      ? `<p style="margin:6px 0 0;font-size:13px;line-height:1.4;color:#3f3f3f;">${_escHtmlParte_(parteMovil.importado_texto)}</p>`
      : '';
    const cierre = parteMovil.cierre_texto
      ? `<p style="margin:12px 0 0;font-size:13px;line-height:1.4;color:#7a4a00;font-weight:bold;">${_escHtmlParte_(parteMovil.cierre_texto)}</p>`
      : '';

    return `
      <div style="margin:0;padding:0;background:#f4f4f2;">
        <div style="max-width:600px;margin:0 auto;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#1f1f1f;">
          <table role="presentation" style="width:100%;border-collapse:collapse;margin-bottom:12px;">
            <tr>
              <td style="vertical-align:bottom;">
                <div style="font-size:11px;font-weight:bold;letter-spacing:0.08em;text-transform:uppercase;color:#666666;">STOCK · ${_escHtmlParte_(parteMovil.fecha)} · ${_escHtmlParte_(parteMovil.hora)}</div>
                <div style="font-size:16px;font-weight:bold;color:#1f1f1f;margin-top:2px;">GRAN TOTAL ALMACÉN</div>
              </td>
              <td align="right" style="vertical-align:bottom;font-size:24px;font-weight:bold;font-family:Consolas,Menlo,monospace;color:#111111;white-space:nowrap;">${_fmtNumeroParte_(parteMovil.total)} <span style="font-size:12px;font-weight:normal;color:#666666;">cajas</span></td>
            </tr>
          </table>
          <table role="presentation" style="width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #dddddd;">
            <tbody>${cuerpoTabla}
            </tbody>
          </table>
          ${bloqueSacar}
          ${confeccion}
          ${pendientes}
          ${importado}
          ${cierre}
        </div>
      </div>`;
  }

  _htmlParte_(fecha, hora, total, variedades, pendientesTexto, importadoTexto, cierreTexto = '', confeccionTexto = '') {
    const filas = variedades.map((variedad) => {
      const detalle = variedad.textoDesglose
        ? `<div style="margin-top:4px;font-size:13px;color:#444444;line-height:1.35;">${_escHtmlParte_(variedad.textoDesglose)}</div>`
        : '';
      const venta = variedad.textoVentaPrimero
        ? `<div style="margin-top:4px;font-size:12px;color:#666666;">${_escHtmlParte_(variedad.textoVentaPrimero)}</div>`
        : '';
      return `
        <tr>
          <td style="padding:10px 8px;border-top:1px solid #dddddd;vertical-align:top;">
            <div style="font-size:14px;font-weight:bold;color:#1f1f1f;">${_escHtmlParte_(variedad.grupoLegible)}</div>
            ${detalle}
            ${venta}
          </td>
          <td align="right" style="padding:10px 8px;border-top:1px solid #dddddd;vertical-align:top;font-size:15px;font-weight:bold;color:#1f1f1f;white-space:nowrap;">${_fmtNumeroParte_(variedad.cajas)}</td>
        </tr>`;
    }).join('');

    const cuerpoTabla = filas || `
      <tr>
        <td colspan="2" style="padding:12px 8px;border-top:1px solid #dddddd;color:#666666;">Sin stock.</td>
      </tr>`;

    const confeccion = confeccionTexto
      ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.45;color:#1f1f1f;white-space:pre-line;">${_escHtmlParte_(confeccionTexto)}</p>`
      : '';
    const pendientes = pendientesTexto
      ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.4;color:#3f3f3f;">${_escHtmlParte_(pendientesTexto)}</p>`
      : '';
    const importado = `<p style="margin:6px 0 0;font-size:13px;line-height:1.4;color:#3f3f3f;">${_escHtmlParte_(importadoTexto)}</p>`;
    const cierre = cierreTexto
      ? `<p style="margin:14px 0 0;font-size:13px;line-height:1.4;color:#7a4a00;font-weight:bold;">${_escHtmlParte_(cierreTexto)}</p>`
      : '';

    return `
      <div style="margin:0;padding:0;background:#f4f4f2;">
        <div style="max-width:640px;margin:0 auto;padding:16px;font-family:Arial,Helvetica,sans-serif;color:#1f1f1f;">
          <h1 style="margin:0 0 4px;font-size:18px;line-height:1.3;color:#1f1f1f;">STOCK · ${_escHtmlParte_(fecha)} · ${_escHtmlParte_(hora)}</h1>
          <p style="margin:0 0 14px;font-size:15px;line-height:1.4;">Total: <strong>${_fmtNumeroParte_(total)} cajas</strong></p>
          <table role="presentation" style="width:100%;border-collapse:collapse;background:#ffffff;border:1px solid #dddddd;">
            <thead>
              <tr style="background:#e9e9e4;">
                <th align="left" style="padding:8px;font-size:12px;color:#555555;text-transform:uppercase;">Variedad</th>
                <th align="right" style="padding:8px;font-size:12px;color:#555555;text-transform:uppercase;">Cajas</th>
              </tr>
            </thead>
            <tbody>${cuerpoTabla}
            </tbody>
          </table>
          ${confeccion}
          ${pendientes}
          ${importado}
          ${cierre}
        </div>
      </div>`;
  }
}

/**
 * Lee los destinatarios configurados en ScriptProperties.
 * @param {Object} [options]
 * @returns {Array<string>}
 */
function leerDestinatariosParte_(options = {}) {
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.getProperty !== 'function') return [];
  const raw = propService.getProperty(PARTE_DESTINATARIOS_KEY);
  if (!raw) return [];
  return String(raw).split(',').map(texto => texto.trim()).filter(Boolean);
}

/**
 * Lee la hora configurada (0-23); 21 si no hay valor válido.
 * @param {Object} [options]
 * @returns {number}
 */
function leerHoraParte_(options = {}) {
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.getProperty !== 'function') return PARTE_HORA_DEFECTO;
  const raw = propService.getProperty(PARTE_HORA_KEY);
  if (raw === null || raw === undefined || String(raw).trim() === '') return PARTE_HORA_DEFECTO;
  const hora = Number(raw);
  return Number.isInteger(hora) && hora >= 0 && hora <= 23 ? hora : PARTE_HORA_DEFECTO;
}

/**
 * Lee si el parte móvil debe ocultar familias enteras a 0 (T-047).
 * Propiedad `PARTE_OCULTAR_FAMILIAS_VACIAS` = `SI` (por defecto `NO`).
 * @param {Object} [options]
 * @returns {boolean}
 */
function leerOcultarFamiliasVaciasParte_(options = {}) {
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.getProperty !== 'function') return false;
  const raw = propService.getProperty(PARTE_OCULTAR_FAMILIAS_VACIAS_KEY);
  if (raw === null || raw === undefined || String(raw).trim() === '') return false;
  const norm = _normTextoParte_(raw);
  return norm === 'si' || norm === 'true' || norm === '1';
}

/**
 * Lee el umbral de días para «Sacar primero» en el parte móvil (T-047).
 * Propiedad `PARTE_DIAS_AVISO` (por defecto 4).
 * @param {Object} [options]
 * @returns {number}
 */
function leerDiasAvisoParte_(options = {}) {
  const propService = options.propertiesService
    || (typeof PropertiesService !== 'undefined' ? PropertiesService.getScriptProperties() : null);
  if (!propService || typeof propService.getProperty !== 'function') return PARTE_DIAS_AVISO_DEFECTO;
  const raw = propService.getProperty(PARTE_DIAS_AVISO_KEY);
  if (raw === null || raw === undefined || String(raw).trim() === '') return PARTE_DIAS_AVISO_DEFECTO;
  const num = Number(raw);
  return Number.isFinite(num) && num >= 0 ? Math.round(num) : PARTE_DIAS_AVISO_DEFECTO;
}

/**
 * Normaliza una lista de destinatarios a un array sin vacíos.
 * @param {string|Array<string>} destinatarios
 * @returns {Array<string>}
 */
function normalizarDestinatariosParte_(destinatarios) {
  const lista = Array.isArray(destinatarios) ? destinatarios : String(destinatarios || '').split(',');
  return lista.map(texto => String(texto === null || texto === undefined ? '' : texto).trim()).filter(Boolean);
}

/**
 * Registra una línea en LOG_OPERACIONES sin lanzar.
 * @param {Object} repo
 * @param {Object} options
 * @param {Object} datos
 * @returns {boolean}
 */
function _registrarLogParte_(repo, options, datos) {
  try {
    if (!repo) return false;
    const nuevoIdFn = typeof nuevoId === 'function'
      ? nuevoId
      : (typeof require !== 'undefined' ? require('./Ids').nuevoId : null);
    if (typeof nuevoIdFn !== 'function') return false;
    const idLog = nuevoIdFn('LOG');
    const usuario = options.usuario
      || (typeof usuarioActual_ === 'function' ? usuarioActual_() : 'SISTEMA');
    const registro = {
      id_log: idLog,
      fecha_hora: new Date().toISOString(),
      usuario: usuario || 'SISTEMA',
      operacion: 'PARTE_DIARIO',
      codigo_articulo: '',
      nombre_articulo: '',
      codigo_envase: '',
      descripcion_envase: '',
      cantidad_cajas: Number(datos && datos.cajas || 0),
      origen: 'PARTE',
      destino: '',
      motivo: datos && datos.motivo || '',
      referencia: datos && datos.referencia || '',
      estado: datos && datos.estado || 'ERROR',
      observaciones: datos && datos.observaciones || ''
    };
    if (typeof repo.appendLogOperaciones === 'function') {
      repo.appendLogOperaciones([registro]);
      return true;
    }
    if (typeof repo.appendLogOperacion === 'function') {
      repo.appendLogOperacion(registro);
      return true;
    }
    return false;
  } catch (e) {
    return false;
  }
}

/**
 * Marca el paso 6 del cierre cuando el parte sale por correo (T-043).
 * No rompe el envío si la hoja CIERRE_DIA no está disponible.
 *
 * @param {Object} repo
 * @param {Object} options
 * @returns {boolean}
 */
function _marcarParteEnviadoParte_(repo, options) {
  try {
    if (!repo || typeof repo.appendCierreDia !== 'function') return false;
    const reloj = options.reloj !== undefined ? options.reloj : options.clock;
    const usuario = options.usuario
      || (typeof usuarioActual_ === 'function' ? usuarioActual_() : 'SISTEMA');
    repo.appendCierreDia({
      fecha: _hoyMadridParte_(reloj),
      paso: 'parte',
      estado: 'HECHO',
      usuario: usuario || 'SISTEMA',
      hora: _horaMadridParte_(reloj),
      nota: 'Correo del parte'
    });
    return true;
  } catch (e) {
    return false;
  }
}

/**
 * Envía el parte diario por correo a los destinatarios configurados.
 * Nunca lanza por un fallo de MailApp o de destinatarios; lo registra en LOG_OPERACIONES.
 *
 * @param {Object} [options]
 * @returns {Object}
 */
function enviarParteDiario_(options = {}) {
  const servicio = options.parteService || new ParteService({
    repository: options.repository,
    inicioService: options.inicioService,
    catalogoService: options.catalogoService,
    pendientesService: options.pendientesService,
    reloj: options.reloj !== undefined ? options.reloj : options.clock,
    clock: options.clock
  });

  const parte = typeof servicio.obtenerParteMovil === 'function'
    ? servicio.obtenerParteMovil(options)
    : servicio.generarParte(options);
  const destinatarios = leerDestinatariosParte_(options);
  const repo = options.repository || servicio.repo || null;
  const cajas = Number((parte.total !== undefined ? parte.total : (parte.datos && parte.datos.total)) || 0);
  const asunto = `Stock ${parte.fecha} · ${_fmtNumeroParte_(cajas)} cajas`;

  if (destinatarios.length === 0) {
    const logRegistrado = _registrarLogParte_(repo, options, {
      motivo: 'SIN_DESTINATARIOS',
      estado: 'OMITIDO',
      referencia: asunto,
      cajas,
      observaciones: 'No hay destinatarios configurados en PARTE_DESTINATARIOS; no se envía el parte.'
    });
    return {
      ok: false,
      motivo: 'SIN_DESTINATARIOS',
      asunto,
      destinatarios: [],
      logRegistrado
    };
  }

  const mailApp = options.mailApp || (typeof MailApp !== 'undefined' ? MailApp : null);
  if (!mailApp || typeof mailApp.sendEmail !== 'function') {
    const mensaje = 'MailApp no está disponible para enviar el parte.';
    const logRegistrado = _registrarLogParte_(repo, options, {
      motivo: 'ERROR_ENVIO',
      estado: 'ERROR',
      referencia: asunto,
      cajas,
      observaciones: mensaje
    });
    return { ok: false, motivo: 'ERROR_ENVIO', error: mensaje, asunto, destinatarios, logRegistrado };
  }

  try {
    mailApp.sendEmail({
      to: destinatarios.join(','),
      subject: asunto,
      body: parte.texto,
      htmlBody: parte.html
    });
    const cierreMarcado = _marcarParteEnviadoParte_(repo, options);
    return { ok: true, asunto, destinatarios, parte, cierreMarcado };
  } catch (err) {
    const mensaje = err && err.message ? err.message : String(err);
    const logRegistrado = _registrarLogParte_(repo, options, {
      motivo: 'ERROR_ENVIO',
      estado: 'ERROR',
      referencia: asunto,
      cajas,
      observaciones: mensaje
    });
    return { ok: false, motivo: 'ERROR_ENVIO', error: mensaje, asunto, destinatarios, logRegistrado };
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ParteService,
    enviarParteDiario_,
    leerDestinatariosParte_,
    leerHoraParte_,
    leerOcultarFamiliasVaciasParte_,
    leerDiasAvisoParte_,
    normalizarDestinatariosParte_,
    normalizarLineasParte_,
    PARTE_DESTINATARIOS_KEY,
    PARTE_HORA_KEY,
    PARTE_HORA_DEFECTO,
    PARTE_OCULTAR_FAMILIAS_VACIAS_KEY,
    PARTE_DIAS_AVISO_KEY,
    PARTE_DIAS_AVISO_DEFECTO,
    PARTE_HANDLER
  };
}
