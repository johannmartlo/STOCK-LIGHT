/**
 * STOCK-LIGHT — NombresLegibles.js
 *
 * Nombres legibles en servidor con las mismas reglas que `nombreLegible` del cliente
 * (`src/ui/app.html`, T-024). Es lógica pura: no toca hojas ni servicios de Google.
 */

const SIGLAS_LEGIBLES = new Set([
  'G', 'GG', 'GGG', 'M', 'MM', 'MMM', 'I', 'II', 'EPS', 'POOL',
  'HD', 'TDA', 'SAT', 'SL', 'SA', 'SLL', 'IFCO', 'LL', 'S/C'
]);

const PALABRAS_ENLACE_LEGIBLES = new Set([
  'de', 'del', 'la', 'las', 'el', 'los', 'y', 'en', 'con', 'para'
]);

const TILDES_LEGIBLES = {
  CARTON: 'Cartón',
  GENERICA: 'Genérica',
  GENERICO: 'Genérico',
  JAPONES: 'Japonés',
  CORAZON: 'Corazón',
  PLASTICO: 'Plástico',
  CAMARA: 'Cámara',
  CONFECCION: 'Confección'
};

const MOTIVOS_LEGIBLES = {
  STOCK_INICIAL: 'Recuento inicial',
  RECUENTO: 'Contar',
  ERROR_CARGA: 'Error al apuntar',
  DESTRIO: 'Destrío',
  OTRO: 'Otro',
  ANULACION_AJUSTE: 'Anulación de corrección',
  REPROCESO: 'Cambio',
  CONFECCION: 'Confeccionado para pedido',
  A_CONFECCION: 'Granel a confección',
  SALDO_DEUDA: 'Cubierto con entrada posterior',
  PENDIENTE_ORIGEN: '¿De dónde salió?'
};

/**
 * Mapa único de estados y términos internos a lenguaje de almacén (T-085).
 * Debe coincidir exactamente con el de `src/ui/comun.html`.
 */
const ESTADOS_LEGIBLES = {
  MODIFICADO_EN_ERP: 'Cambiado en Hispatec',
  FALTA_EN_INFORME: 'No viene en el informe',
  DESAPARECIDO_EN_ERP: 'Borrado en Hispatec',
  EQUIVALENTE: 'Misma mercancía, otra caja',
  DEUDA: 'Vendido sin stock apuntado',
  DEUDAS: 'Vendido sin stock apuntado',
  STOCK_INSUFICIENTE: 'Vendido sin stock apuntado',
  PENDIENTE: 'Por decidir',
  PENDIENTES: 'Por decidir',
  PENDIENTE_ORIGEN: '¿De dónde salió?',
  PENDIENTE_DECISION: 'Por decidir',
  BAJO_PEDIDO: 'Se hace para el pedido',
  SEGUIMIENTO_SI: 'Se controla',
  SEGUIMIENTO_NO: 'No se controla',
  SEGUIMIENTO_DESCONOCIDO: 'Producto sin ficha',
  NO_SEGUIDA: 'No se controla',
  DESCONOCIDA: 'Producto sin ficha',
  ERROR_DATOS: 'Error en los datos',
  ROJO: 'Importante',
  AMBAR: 'Para revisar',
  OK: 'Todo bien',
  CONFIRMADA: 'Confirmada',
  ANULADA: 'Anulada',
  STOCK_INICIAL: 'Recuento inicial',
  RECUENTO: 'Contar',
  CUADRE: 'Contar',
  DESCUADRE: 'Diferencia',
  DESCUADRES: 'Diferencias',
  REPROCESO: 'Cambio',
  AJUSTE: 'Corrección',
  CAPA: 'Partida',
  LOTE: 'Partida',
  MOVIMIENTOS: 'Historial',
  IMPORTAR: 'Pasar los informes',
  IMPORTACION: 'Pasar los informes',
  VISTA_PREVIA: 'Revisar antes de pasar',
  RENDIMIENTO: 'Cajas que salen de una',
  FIFO: 'Lo más antiguo primero',
  ENVASE_CRUZADO: 'Caja distinta'
};

/**
 * Traduce un código interno o estado de negocio a texto en lenguaje de almacén (T-085).
 * @param {*} codigo
 * @returns {string}
 */
function textoAlmacen_(codigo) {
  const raw = String(codigo === null || codigo === undefined ? '' : codigo).trim();
  if (!raw) return '';
  const clave = raw.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(ESTADOS_LEGIBLES, clave)) {
    return ESTADOS_LEGIBLES[clave];
  }
  if (Object.prototype.hasOwnProperty.call(MOTIVOS_LEGIBLES, clave)) {
    return MOTIVOS_LEGIBLES[clave];
  }
  const limpio = raw.replace(/_/g, ' ').toLowerCase();
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

/**
 * Traduce un código de motivo de ajuste a su nombre legible (T-046).
 * @param {*} motivo
 * @returns {string}
 */
function motivoLegible_(motivo) {
  const raw = String(motivo === null || motivo === undefined ? '' : motivo).trim();
  if (!raw) return '';
  const clave = raw.toUpperCase();
  if (Object.prototype.hasOwnProperty.call(MOTIVOS_LEGIBLES, clave)) {
    return MOTIVOS_LEGIBLES[clave];
  }
  const limpio = raw.replace(/_/g, ' ').toLowerCase();
  return limpio.charAt(0).toUpperCase() + limpio.slice(1);
}

/**
 * Normaliza para comparar sin acentos ni mayúsculas (misma regla que el cliente).
 * @param {*} texto
 * @returns {string}
 */
function _normalizarBusquedaParte_(texto) {
  return String(texto === null || texto === undefined ? '' : texto)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

/**
 * Convierte un nombre de artículo, envase o grupo en su forma legible.
 * Réplica exacta de `nombreLegible` de `src/ui/app.html`.
 *
 * @param {*} texto
 * @returns {string}
 */
function nombreLegible_(texto) {
  if (texto === null || texto === undefined) return '';
  const raw = String(texto).trim();
  if (!raw) return '';

  return raw.split(/(\s*[·→]\s*)/).map(function (parte) {
    if (/^\s*[·→]\s*$/.test(parte)) return parte;
    const sinTomate = parte.trim().replace(/^TOMATE\s+/i, '');
    if (!sinTomate) return '';
    return sinTomate.split(/\s+/).map(function (palabra, idx) {
      const upper = palabra.toUpperCase();
      if (SIGLAS_LEGIBLES.has(upper)) return upper;
      if (Object.prototype.hasOwnProperty.call(TILDES_LEGIBLES, upper)) {
        return TILDES_LEGIBLES[upper];
      }
      const lower = palabra.toLowerCase();
      if (idx > 0 && PALABRAS_ENLACE_LEGIBLES.has(lower)) return lower;
      if (/^\d+(?:[.,]\d+)?(?:[xX]\d+(?:[.,]\d+)?)+[a-zA-Z]*$/.test(palabra)) {
        return lower;
      }
      if (/^\d+(?:[.,]\d+)?(?:G|KG|ML|L|CM|MM)$/i.test(palabra)) {
        return lower;
      }
      return palabra.charAt(0).toUpperCase() + palabra.slice(1).toLowerCase();
    }).join(' ');
  }).join('');
}

/**
 * Quita del artículo legible el prefijo que comparte con el nombre de la variedad.
 * Réplica de `etiquetaArticuloEnVariedad` de `src/ui/app.html`.
 *
 * @param {string} articulo
 * @param {string} grupo
 * @returns {string}
 */
function etiquetaArticuloEnVariedad_(articulo, grupo) {
  const artLeg = nombreLegible_(articulo);
  if (!artLeg || !grupo) return artLeg;
  const artWords = artLeg.split(/\s+/);
  const grpWords = nombreLegible_(grupo).split(/\s+/);
  let matchCount = 0;
  while (
    matchCount < artWords.length
    && matchCount < grpWords.length
    && _normalizarBusquedaParte_(artWords[matchCount]) === _normalizarBusquedaParte_(grpWords[matchCount])
  ) {
    matchCount++;
  }
  if (matchCount > 0 && matchCount < artWords.length) {
    return artWords.slice(matchCount).join(' ');
  }
  return artLeg;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    SIGLAS_LEGIBLES,
    MOTIVOS_LEGIBLES,
    ESTADOS_LEGIBLES,
    nombreLegible: nombreLegible_,
    nombreLegible_,
    motivoLegible: motivoLegible_,
    motivoLegible_,
    textoAlmacen: textoAlmacen_,
    textoAlmacen_,
    etiquetaArticuloEnVariedad: etiquetaArticuloEnVariedad_,
    etiquetaArticuloEnVariedad_
  };
}
