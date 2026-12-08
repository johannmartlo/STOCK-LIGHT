/**
 * STOCK-LIGHT — Test Suite T-073: Copiar configuración (DEV -> PROD)
 *
 * Verifica los 8 criterios de aceptación de T-073:
 * 1. Ida y vuelta: exportar configuración variada e importar en vacía -> hojas y propiedades idénticas fila a fila.
 * 2. Nunca datos: hojas de datos y USUARIOS intactas antes/después; el JSON no contiene API key, USUARIOS ni movimientos;
 *    propiedades de entorno/versión intactas; lista blanca ignora claves prohibidas aunque vengan en el JSON.
 * 3. Previsualizar no escribe nada (hojas, propiedades ni Drive).
 * 4. Huella distinta o copia de seguridad fallando -> aborta y no escribe nada.
 * 5. Idempotencia: importar dos veces deja lo mismo y la segunda vez informa «sin cambios».
 * 6. Aviso en previsualización cuando una receta o equivalencia apunta a artículo/envase fuera del catálogo.
 * 7. Misma clasificación tras importar: CSV de ventas de prueba da exactamente la misma clasificación
 *    (seguida, no seguida, excluida, receta) en origen y destino.
 * 8. Las 3 funciones exigen ser propietario (`exigirPropietario_`).
 *
 * Ejecutable: node test/t073_copiar_configuracion.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');

const codigo = require('../src/Código');
const {
  HOJAS_CONFIGURACION_,
  PROPIEDADES_CONFIGURACION_
} = require('../src/ConfiguracionService');
const { CatalogoService } = require('../src/CatalogoService');
const { ImportacionService } = require('../src/importacion/ImportacionService');
const { RecetasService } = require('../src/Recetas');
const { crearEntorno } = require('./helpers/mockSheets');

const MENSAJE_ADMIN = 'Operación reservada al administrador';

const SESIONES = {
  propietario: {
    getActiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' })
  },
  visitante: {
    getActiveUser: () => ({ getEmail: () => '' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' })
  },
  otro: {
    getActiveUser: () => ({ getEmail: () => 'otro@empresa.test' }),
    getEffectiveUser: () => ({ getEmail: () => 'dueno@stocklight.test' })
  }
};

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error(`     Error: ${err.message}`);
    if (err.stack) console.error(err.stack.split('\n').slice(1, 5).join('\n'));
    failed++;
  }
}

function crearPropsMock(inicial = {}) {
  const store = Object.assign({}, inicial);
  return {
    store,
    service: {
      getProperty: (k) => (Object.prototype.hasOwnProperty.call(store, k) ? store[k] : null),
      setProperty: (k, v) => { store[k] = String(v); }
    }
  };
}

function crearDriveMock(opts = {}) {
  const archivos = new Map();
  const copias = [];
  let seq = 0;

  const carpeta = {
    archivos: [],
    createFile(nombre, contenido, mimeType) {
      if (opts.fallarEscrituraDrive) throw new Error('Drive solo lectura');
      seq += 1;
      const id = `FILE_${seq}`;
      const archivo = {
        id,
        nombre,
        contenido: String(contenido),
        mimeType,
        getId: () => id,
        getName: () => nombre,
        getBlob: () => ({ getDataAsString: () => String(contenido) })
      };
      archivos.set(id, archivo);
      carpeta.archivos.push(archivo);
      return archivo;
    },
    getFiles() {
      let i = 0;
      const lista = copias.slice();
      return {
        hasNext: () => i < lista.length,
        next: () => lista[i++]
      };
    }
  };

  const driveApp = {
    archivos,
    copias,
    carpeta,
    getFolderById(id) {
      if (id !== (opts.folderId || 'CARPETA_COPIAS')) {
        throw new Error(`Carpeta desconocida: ${id}`);
      }
      return carpeta;
    },
    getFileById(id) {
      if (id === (opts.spreadsheetId || 'SS_TEST')) {
        return {
          makeCopy(nombre) {
            if (opts.fallarCopia) throw new Error('Error simulado en makeCopy');
            seq += 1;
            const copia = {
              id: `COPIA_${seq}`,
              nombre,
              getId: () => `COPIA_${seq}`,
              getName: () => nombre,
              getDateCreated: () => new Date()
            };
            copias.push(copia);
            return copia;
          }
        };
      }
      const f = archivos.get(id);
      if (!f) throw new Error(`Archivo no encontrado: ${id}`);
      return f;
    },
    agregarArchivoJson(id, obj) {
      const texto = typeof obj === 'string' ? obj : JSON.stringify(obj);
      const archivo = {
        id,
        nombre: `${id}.json`,
        contenido: texto,
        getId: () => id,
        getName: () => `${id}.json`,
        getBlob: () => ({ getDataAsString: () => texto })
      };
      archivos.set(id, archivo);
      return archivo;
    }
  };

  return driveApp;
}

function sembrarInstalacionCompleta(env, propsStore) {
  const r = env.repo;
  r.replaceTable('GRUPOS_ENVASE', [
    { codigo_envase: 'CAJA CARTON 5KG', descripcion_envase: 'Caja cartón 5 kg', grupo_envase: 'CARTON', activo: true },
    { codigo_envase: 'EPS 106 9X500', descripcion_envase: 'EPS 106 9x500g', grupo_envase: 'EPS', activo: true }
  ]);
  r.replaceTable('MAESTRO', [
    {
      codigo_articulo: 'TOMATE FICTICIO I G',
      codigo_envase: 'CAJA CARTON 5KG',
      nombre_articulo: 'TOMATE FICTICIO I G',
      descripcion_envase: 'Caja cartón 5 kg',
      es_predeterminado: true,
      grupo_comercial: 'FICTICIO',
      activo: true,
      tenant_id: 'DEFAULT',
      fecha_alta: '2026-11-01T10:00:00.000Z'
    }
  ]);
  r.replaceTable('MAESTRO_ARTICULOS', [
    { id: 'ART-1', nombre: 'TOMATE FICTICIO I G', activo: true },
    { id: 'ART-2', nombre: 'TOMATE FICTICIO GRANEL', activo: true },
    { id: 'ART-3', nombre: 'TOMATE CONFECCIONADO 9X500', activo: true },
    { id: 'ART-4', nombre: 'PEPINO FICTICIO', activo: true }
  ]);
  r.replaceTable('MAESTRO_ENVASES', [
    { id: 'ENV-1', nombre: 'CAJA CARTON 5KG', tara_kg: 0.45, peso_unitario_kg: 5, activo: true },
    { id: 'ENV-2', nombre: 'EPS 106 9X500', tara_kg: 0.5, peso_unitario_kg: 4.5, activo: true }
  ]);
  r.replaceTable('GRUPOS_COMERCIALES', [
    { id: 'GC-1', nombre: 'FICTICIO', orden_visual: 1, activo: true, tipo: 'COMERCIAL' }
  ]);
  r.replaceTable('MATRIZ_ARTICULO_ENVASE', [
    { id: 'MAE-1', articulo: 'TOMATE FICTICIO I G', envase: 'CAJA CARTON 5KG', grupo_comercial: 'FICTICIO', subgrupo: '', prioridad: 1, activo: true, observaciones: '' }
  ]);
  r.replaceTable('ATRIBUTOS', [
    { nombre: 'SEGUIMIENTO', descripcion: 'Se lleva stock', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Variedad', activo: true },
    { nombre: 'MATERIAL', descripcion: 'Material', activo: true }
  ]);
  r.replaceTable('REGLAS_CLASIFICACION', [
    {
      id: 'REG-OUT-1', atributo: 'SEGUIMIENTO', valor: 'NO', prioridad: 1,
      articulo_contiene: 'PEPINO', articulo_excluye: '', envase_contiene: '', envase_excluye: '',
      activo: true, observaciones: 'T-031 nombre comercial fuera'
    },
    {
      id: 'REG-SEG-1', atributo: 'SEGUIMIENTO', valor: 'SI', prioridad: 20,
      articulo_contiene: 'TOMATE', articulo_excluye: '', envase_contiene: '', envase_excluye: '',
      activo: true, observaciones: 'Solo tomate'
    },
    {
      id: 'REG-FAM-1', atributo: 'FAMILIA', valor: 'FICTICIO', prioridad: 10,
      articulo_contiene: 'FICTICIO', articulo_excluye: '', envase_contiene: '', envase_excluye: '',
      activo: true, observaciones: ''
    },
    {
      id: 'REG-MAT-1', atributo: 'MATERIAL', valor: 'CARTON', prioridad: 10,
      articulo_contiene: '', articulo_excluye: '', envase_contiene: 'CARTON', envase_excluye: '',
      activo: true, observaciones: ''
    }
  ]);
  r.replaceTable('CATALOGO', [
    { articulo: 'TOMATE FICTICIO I G', envase: 'CAJA CARTON 5KG', atributo: 'FAMILIA', valor: 'FICTICIO', activo: true, observaciones: 'Excepción' },
    { articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA CARTON 5KG', atributo: 'FAMILIA', valor: 'FICTICIO', activo: true, observaciones: '' },
    { articulo: 'TOMATE CONFECCIONADO 9X500', envase: 'EPS 106 9X500', atributo: 'FAMILIA', valor: 'CONFECCION', activo: true, observaciones: '' }
  ]);
  r.replaceTable('AGRUPACIONES', [
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'FICTICIO', subgrupo: '', filtro: 'FAMILIA=FICTICIO', activo: true, color: '#4FA37C', dias_aviso: 4, stock_bajo: 10 },
    { agrupacion: 'COMERCIAL', orden: 99, grupo: 'SIN CLASIFICAR', subgrupo: '', filtro: '', activo: true, color: '#71757E', dias_aviso: 4, stock_bajo: 0 }
  ]);
  r.replaceTable('CLIENTES_EXCLUIDOS', [
    { patron: 'CLIENTE EXCLUIDO FICTICIO SL', activo: true, nota: 'No pasa por almacén', fecha_alta: '2026-11-10T09:00:00.000Z', usuario: 'dueno@stocklight.test' }
  ]);
  r.replaceTable('EQUIVALENCIAS_ARTICULO', [
    { descripcion: 'TOMATE FICTICIO RECEPCION', nombre_articulo: 'TOMATE FICTICIO I G', activo: true, nota: 'Recepción' }
  ]);
  r.replaceTable('PARTE_LINEAS', [
    { familia: 'Ficticio', orden: 1, etiqueta: 'Ficticio G', formato: 'Cat. I', articulo_contiene: 'FICTICIO', envase_contiene: 'CARTON', categoria: 'I', activo: true, tipo: 'Ficticio', color: '#4FA37C' }
  ]);
  r.replaceTable('RECETAS', [
    {
      id_receta: 'REC-FICT-1',
      destino_articulo: 'TOMATE CONFECCIONADO 9X500',
      destino_envase: 'EPS 106 9X500',
      modo: 'FIJO',
      origenes: JSON.stringify([{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA CARTON 5KG', prioridad: 1 }]),
      rendimiento: 1,
      activa: true,
      desde: '2026-11-01',
      notas: 'Confección fija',
      actualizado_por: 'dueno@stocklight.test',
      actualizado_en: '2026-11-01T10:00:00.000Z'
    }
  ]);

  Object.assign(propsStore, {
    SPREADSHEET_ID: 'SS_ORIGEN_SECRETO_123456',
    DRIVE_FOLDER_ID: 'DRIVE_ORIGEN_123456',
    BACKUP_FOLDER_ID: 'CARPETA_COPIAS',
    URL_APP: 'https://script.google.com/macros/s/ORIGEN/exec',
    APP_ENV: 'DEV',
    DATOS_VERSION: '42',
    SESIONES_VERSION: '7',
    FECHA_CORTE_IMPORTACION: '2026-11-15',
    ANTHROPIC_API_KEY: 'sk-ant-clave-super-secreta-origen',
    FUENTE_ENTRADAS: 'RECEPCIONES',
    CLIENTES_FECHA_ENTREGA: JSON.stringify(['SUPERMERCADO FICTICIO']),
    FIABILIDAD_UMBRALES: JSON.stringify({ margen: 3, noches: 5 }),
    PARTE_DESTINATARIOS: 'encargado@ejemplo.test',
    PARTE_HORA: '21',
    PARTE_OCULTAR_FAMILIAS_VACIAS: 'SI',
    PARTE_DIAS_AVISO: '4',
    AUDITORIA_DESTINATARIOS: 'auditoria@ejemplo.test',
    LECTURA_EN_BLOQUE: 'SI',
    AGENTE_ACTIVO: 'SI',
    AGENTE_MODELO: 'claude-sonnet-4-5',
    AGENTE_MODELO_REVISION: 'claude-haiku-4-5',
    AGENTE_TOPE_USD_MES: '15',
    AGENTE_MAX_PREGUNTAS_HORA: '20',
    AGENTE_PRECIOS: ''
  });
}

function capturarDatosYUsuarios(repo) {
  const hojasDatos = [
    'MOVIMIENTOS', 'CAPAS_FIFO', 'CONSUMOS_FIFO', 'STOCK_ACTUAL',
    'DOCUMENTOS', 'IMPORTACIONES', 'PENDIENTES', 'VERSIONES_DOCUMENTO',
    'REPROCESOS', 'REPROCESO_LINEAS', 'CUADRES', 'CUADRE_LINEAS',
    'CIERRE_DIA', 'CONFECCIONES_PENDIENTES', 'LOG_IA', 'REVISIONES_IA',
    'ORDENES_IA', 'AUDITORIA', 'USUARIOS'
  ];
  const snap = {};
  for (const h of hojasDatos) {
    snap[h] = repo.readTableSoloLectura_(h);
  }
  return snap;
}

function capturarHojasConfiguracion(repo) {
  const snap = {};
  for (const h of HOJAS_CONFIGURACION_) {
    snap[h] = repo.readTableSoloLectura_(h);
  }
  return snap;
}

function blindarTodo(spreadsheet, propService, driveApp) {
  let escrituras = 0;
  const marcar = (op) => {
    escrituras += 1;
    throw new Error(`Escritura prohibida en previsualización: ${op}`);
  };
  const origInsert = spreadsheet.insertSheet.bind(spreadsheet);
  spreadsheet.insertSheet = () => marcar('insertSheet');
  for (const hoja of spreadsheet.sheets.values()) {
    const origGetRange = hoja.getRange.bind(hoja);
    hoja.getRange = (...args) => {
      const r = origGetRange(...args);
      r.setValues = () => marcar('setValues');
      r.clearContent = () => marcar('clearContent');
      return r;
    };
    hoja.clear = () => marcar('clear');
  }
  const origSetProp = propService.setProperty;
  propService.setProperty = () => marcar('setProperty');
  const origCreateFile = driveApp.carpeta.createFile;
  driveApp.carpeta.createFile = () => marcar('createFile');

  return {
    escrituras: () => escrituras,
    restaurar() {
      spreadsheet.insertSheet = origInsert;
      propService.setProperty = origSetProp;
      driveApp.carpeta.createFile = origCreateFile;
    }
  };
}

console.log('\n================================================================');
console.log(' TEST SUITE T-073 — COPIAR CONFIGURACIÓN (DEV -> PROD)');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// 1. Ida y vuelta completa (hojas y propiedades fila a fila)
// ---------------------------------------------------------------------------
runTest('1. Ida y vuelta: exporta instalación variada e importa en vacía con todas las hojas y propiedades iguales', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);

  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO' });
  const relojFijo = () => new Date('2026-12-08T12:30:00.000Z'); // 13:30 Europe/Madrid

  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive,
    reloj: relojFijo
  });

  assert.strictEqual(exp.ok, true);
  assert.ok(exp.id);
  assert.strictEqual(exp.nombre, 'configuracion-20261208-1330.json');
  assert.ok(exp.huella && exp.huella.length === 64);

  const destino = crearEntorno({ id: 'SS_DESTINO' });
  const propsDestino = crearPropsMock({
    SPREADSHEET_ID: 'SS_DESTINO',
    BACKUP_FOLDER_ID: 'CARPETA_COPIAS',
    DATOS_VERSION: '1'
  });

  const prev = codigo.adminPrevisualizarImportacionConfiguracion(exp.id, {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive
  });
  assert.strictEqual(prev.ok, true);
  assert.strictEqual(prev.huella, exp.huella);
  assert.strictEqual(prev.sin_cambios, false);
  assert.strictEqual(prev.tiene_movimientos_destino, false);

  const imp = codigo.adminImportarConfiguracion(exp.id, prev.huella, {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive,
    lockService: destino.lockService
  });

  assert.strictEqual(imp.ok, true);
  assert.strictEqual(imp.sin_cambios, false);
  assert.ok(imp.copia_seguridad && /^STOCK-LIGHT_COPIA_.*_PRE_CONFIGURACION$/.test(imp.copia_seguridad.nombre));

  // Todas las hojas de configuración iguales fila a fila
  const snapOrig = capturarHojasConfiguracion(origen.repo);
  const snapDest = capturarHojasConfiguracion(destino.repo);
  assert.deepStrictEqual(snapDest, snapOrig);

  // Todas las propiedades de configuración iguales
  for (const clave of PROPIEDADES_CONFIGURACION_) {
    assert.strictEqual(propsDestino.store[clave], propsOrigen.store[clave], `Propiedad ${clave} debe coincidir`);
  }

  // DATOS_VERSION incrementada y LOG_OPERACIONES registrado
  assert.ok(Number(propsDestino.store.DATOS_VERSION) > 1, 'DATOS_VERSION debe incrementarse');
  const logs = destino.repo.getLogOperaciones();
  assert.strictEqual(logs.length, 2, 'Debe registrar copia PRE_CONFIGURACION e IMPORTAR_CONFIGURACION');
  assert.strictEqual(logs[1].operacion, 'IMPORTAR_CONFIGURACION');
  assert.strictEqual(logs[1].referencia, exp.id);
  assert.ok(logs[1].observaciones.includes(exp.huella));
});

// ---------------------------------------------------------------------------
// 2. Nunca datos, USUARIOS, clave de API ni identificadores de entorno
// ---------------------------------------------------------------------------
runTest('2. Nunca datos: datos, USUARIOS, API key e IDs de entorno quedan intactos y fuera del JSON', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);
  // Datos en origen que jamás deben exportarse
  origen.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C1', numero: '9001',
    fecha_documento: '2026-12-01', entidad_nombre: 'PROVEEDOR ORIGEN'
  }, [{ codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA CARTON 5KG', cajas: 40 }], 'AdminOrigen');
  origen.repo.saveUsuarios([{
    id_usuario: 'USR-ORIG', nombre: 'Usuario Origen', rol: 'ADMIN', activo: true,
    token_hash: 'hash_orig', pin_hash: 'pin_orig', pin_salt: 'salt_orig',
    intentos_fallidos: 0, bloqueado_hasta: '', version_credenciales: 1,
    fecha_alta: '2026-11-01T00:00:00Z', ultimo_acceso: ''
  }]);

  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO' });
  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive
  });

  const jsonArchivo = JSON.parse(drive.archivos.get(exp.id).contenido);
  const textoBruto = drive.archivos.get(exp.id).contenido;
  assert.ok(!textoBruto.includes('sk-ant-clave-super-secreta-origen'), 'El JSON nunca debe contener ANTHROPIC_API_KEY');
  assert.ok(!textoBruto.includes('PROVEEDOR ORIGEN'), 'El JSON nunca debe contener movimientos');
  assert.ok(!textoBruto.includes('Usuario Origen'), 'El JSON nunca debe contener USUARIOS');
  assert.strictEqual(jsonArchivo.hojas.USUARIOS, undefined);
  assert.strictEqual(jsonArchivo.hojas.MOVIMIENTOS, undefined);
  assert.strictEqual(jsonArchivo.propiedades.ANTHROPIC_API_KEY, undefined);
  assert.strictEqual(jsonArchivo.propiedades.SPREADSHEET_ID, undefined);
  assert.strictEqual(jsonArchivo.propiedades.FECHA_CORTE_IMPORTACION, undefined);

  // Destino con sus propios movimientos, USUARIOS, API key e IDs
  const destino = crearEntorno({ id: 'SS_DESTINO' });
  destino.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C2', numero: '77',
    fecha_documento: '2026-12-05', entidad_nombre: 'PROVEEDOR DESTINO'
  }, [{ codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA CARTON 5KG', cajas: 15 }], 'AdminDestino');
  destino.repo.saveUsuarios([{
    id_usuario: 'USR-DEST', nombre: 'Usuario Destino', rol: 'ADMIN', activo: true,
    token_hash: 'hash_dest', pin_hash: 'pin_dest', pin_salt: 'salt_dest',
    intentos_fallidos: 0, bloqueado_hasta: '', version_credenciales: 1,
    fecha_alta: '2026-12-01T00:00:00Z', ultimo_acceso: ''
  }]);

  const propsDestino = crearPropsMock({
    SPREADSHEET_ID: 'SS_DESTINO',
    DRIVE_FOLDER_ID: 'DRIVE_DESTINO',
    BACKUP_FOLDER_ID: 'CARPETA_COPIAS',
    URL_APP: 'https://script.google.com/macros/s/DESTINO/exec',
    APP_ENV: 'PROD',
    DATOS_VERSION: '10',
    SESIONES_VERSION: '3',
    FECHA_CORTE_IMPORTACION: '2026-12-04',
    ANTHROPIC_API_KEY: 'sk-ant-clave-real-destino'
  });

  const capturaAntes = capturarDatosYUsuarios(destino.repo);

  // Manipular archivo para intentar colar claves prohibidas (defensa en profundidad)
  jsonArchivo.hojas.USUARIOS = [{ id_usuario: 'HACK', nombre: 'Inyectado' }];
  jsonArchivo.hojas.MOVIMIENTOS = [{ id_movimiento: 'MOV-HACK' }];
  jsonArchivo.propiedades.ANTHROPIC_API_KEY = 'sk-ant-hackeada';
  jsonArchivo.propiedades.SPREADSHEET_ID = 'OTRA_HOJA';
  drive.agregarArchivoJson('MANIPULADO', jsonArchivo);

  const prev = codigo.adminPrevisualizarImportacionConfiguracion('MANIPULADO', {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive
  });
  assert.strictEqual(prev.tiene_movimientos_destino, true);
  assert.strictEqual(prev.movimientos_destino, 1);
  const avisoMov = prev.avisos.find(a => a.tipo === 'DESTINO_CON_MOVIMIENTOS');
  assert.ok(avisoMov && avisoMov.nivel === 'AVISO_IMPORTANTE', 'Debe avisar en grande cuando el destino tiene movimientos');

  const imp = codigo.adminImportarConfiguracion('MANIPULADO', prev.huella, {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive,
    lockService: destino.lockService
  });
  assert.strictEqual(imp.ok, true);

  const capturaDespues = capturarDatosYUsuarios(destino.repo);
  assert.deepStrictEqual(capturaDespues, capturaAntes, 'Todas las hojas de datos y USUARIOS deben quedar intactas');
  assert.strictEqual(propsDestino.store.ANTHROPIC_API_KEY, 'sk-ant-clave-real-destino');
  assert.strictEqual(propsDestino.store.SPREADSHEET_ID, 'SS_DESTINO');
  assert.strictEqual(propsDestino.store.DRIVE_FOLDER_ID, 'DRIVE_DESTINO');
  assert.strictEqual(propsDestino.store.BACKUP_FOLDER_ID, 'CARPETA_COPIAS');
  assert.strictEqual(propsDestino.store.URL_APP, 'https://script.google.com/macros/s/DESTINO/exec');
  assert.strictEqual(propsDestino.store.SESIONES_VERSION, '3');
  assert.strictEqual(propsDestino.store.FECHA_CORTE_IMPORTACION, '2026-12-04');
});

// ---------------------------------------------------------------------------
// 3. Previsualizar no escribe nada
// ---------------------------------------------------------------------------
runTest('3. Previsualizar no escribe absolutamente nada en hojas, propiedades ni Drive', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);
  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO' });
  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive
  });

  const destino = crearEntorno({ id: 'SS_DESTINO' });
  const propsDestino = crearPropsMock({ BACKUP_FOLDER_ID: 'CARPETA_COPIAS', DATOS_VERSION: '5' });
  const sonda = blindarTodo(destino.ss, propsDestino.service, drive);

  try {
    const prev = codigo.adminPrevisualizarImportacionConfiguracion(exp.id, {
      session: SESIONES.propietario,
      repository: destino.repo,
      propertiesService: propsDestino.service,
      driveApp: drive
    });
    assert.strictEqual(prev.ok, true);
    assert.strictEqual(prev.huella, exp.huella);
    assert.strictEqual(sonda.escrituras(), 0);
    assert.strictEqual(propsDestino.store.DATOS_VERSION, '5');
    assert.strictEqual(drive.copias.length, 0);
  } finally {
    sonda.restaurar();
  }
});

// ---------------------------------------------------------------------------
// 4. Huella distinta o copia de seguridad fallando: no escribe nada
// ---------------------------------------------------------------------------
runTest('4. Con huella distinta o copia de seguridad fallando, rechaza y no escribe nada', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);
  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO', fallarCopia: true });
  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive
  });

  const destino = crearEntorno({ id: 'SS_DESTINO' });
  const propsDestino = crearPropsMock({
    SPREADSHEET_ID: 'SS_DESTINO',
    BACKUP_FOLDER_ID: 'CARPETA_COPIAS',
    DATOS_VERSION: '1'
  });
  const snapAntes = capturarHojasConfiguracion(destino.repo);

  // 4a) Huella distinta
  assert.throws(() => {
    codigo.adminImportarConfiguracion(exp.id, 'huella_incorrecta_0000', {
      session: SESIONES.propietario,
      repository: destino.repo,
      propertiesService: propsDestino.service,
      driveApp: drive,
      lockService: destino.lockService
    });
  }, /huella/i);
  assert.deepStrictEqual(capturarHojasConfiguracion(destino.repo), snapAntes);
  assert.strictEqual(propsDestino.store.DATOS_VERSION, '1');
  assert.strictEqual(destino.repo.getLogOperaciones().length, 0);

  // 4b) Copia de seguridad fallando
  assert.throws(() => {
    codigo.adminImportarConfiguracion(exp.id, exp.huella, {
      session: SESIONES.propietario,
      repository: destino.repo,
      propertiesService: propsDestino.service,
      driveApp: drive,
      lockService: destino.lockService
    });
  }, /copia de seguridad|PRE_CONFIGURACION/i);
  assert.deepStrictEqual(capturarHojasConfiguracion(destino.repo), snapAntes);
  assert.strictEqual(propsDestino.store.DATOS_VERSION, '1');
  assert.strictEqual(destino.repo.getLogOperaciones().length, 0);
});

// ---------------------------------------------------------------------------
// 5. Idempotencia: segunda importación informa "sin cambios" y no toca nada
// ---------------------------------------------------------------------------
runTest('5. Idempotencia: importar dos veces deja lo mismo y la segunda vez dice "sin cambios"', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);
  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO' });
  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive
  });

  const destino = crearEntorno({ id: 'SS_DESTINO' });
  const propsDestino = crearPropsMock({
    SPREADSHEET_ID: 'SS_DESTINO',
    BACKUP_FOLDER_ID: 'CARPETA_COPIAS',
    DATOS_VERSION: '1'
  });

  const imp1 = codigo.adminImportarConfiguracion(exp.id, exp.huella, {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive,
    lockService: destino.lockService
  });
  assert.strictEqual(imp1.sin_cambios, false);
  const copiasTras1 = drive.copias.length;
  const logsTras1 = destino.repo.getLogOperaciones().length;
  const verTras1 = propsDestino.store.DATOS_VERSION;
  const snapTras1 = capturarHojasConfiguracion(destino.repo);

  const imp2 = codigo.adminImportarConfiguracion(exp.id, exp.huella, {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive,
    lockService: destino.lockService
  });
  assert.strictEqual(imp2.ok, true);
  assert.strictEqual(imp2.sin_cambios, true);
  assert.ok(/sin cambios/i.test(imp2.mensaje));
  assert.strictEqual(drive.copias.length, copiasTras1, 'No debe crear otra copia si no hay cambios');
  assert.strictEqual(destino.repo.getLogOperaciones().length, logsTras1);
  assert.strictEqual(propsDestino.store.DATOS_VERSION, verTras1);
  assert.deepStrictEqual(capturarHojasConfiguracion(destino.repo), snapTras1);
});

// ---------------------------------------------------------------------------
// 6. Aviso en previsualización si receta/equivalencia apunta fuera del catálogo
// ---------------------------------------------------------------------------
runTest('6. Previsualización avisa cuando una receta o equivalencia apunta a un artículo fuera del catálogo y si cambia el esquema', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);

  const recetas = origen.repo.getRecetas();
  recetas.push({
    id_receta: 'REC-ROTA',
    destino_articulo: 'TOMATE INEXISTENTE EN CATALOGO',
    destino_envase: 'CAJA CARTON 5KG',
    modo: 'FIJO',
    origenes: JSON.stringify([{ articulo: 'TOMATE FICTICIO GRANEL', envase: 'CAJA CARTON 5KG', prioridad: 1 }]),
    rendimiento: 1,
    activa: true,
    desde: '2026-11-01',
    notas: '',
    actualizado_por: 'dueno@stocklight.test',
    actualizado_en: '2026-11-01T10:00:00.000Z'
  });
  origen.repo.replaceTable('RECETAS', recetas);

  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO' });
  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive
  });

  // Alterar version_esquema para verificar también el aviso de esquema distinto
  const jsonMod = JSON.parse(drive.archivos.get(exp.id).contenido);
  jsonMod.version_esquema = 99;
  drive.agregarArchivoJson('ESQUEMA_99', jsonMod);

  const destino = crearEntorno({ id: 'SS_DESTINO' });
  const prev = codigo.adminPrevisualizarImportacionConfiguracion('ESQUEMA_99', {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: crearPropsMock({ BACKUP_FOLDER_ID: 'CARPETA_COPIAS' }).service,
    driveApp: drive
  });

  const avisoRef = prev.avisos.find(a => a.tipo === 'REFERENCIA_NO_EN_CATALOGO' && a.valor === 'TOMATE INEXISTENTE EN CATALOGO');
  assert.ok(avisoRef, 'Debe salir aviso por receta con artículo fuera de catálogo');
  const avisoEsq = prev.avisos.find(a => a.tipo === 'ESQUEMA_DISTINTO');
  assert.ok(avisoEsq, 'Debe salir aviso por version_esquema distinta');
});

// ---------------------------------------------------------------------------
// 7. Misma clasificación tras importar (CSV de ventas: seguida, no seguida, excluida, receta)
// ---------------------------------------------------------------------------
runTest('7. Tras importar, un CSV de ventas da exactamente la misma clasificación (seguida, no seguida, excluida, receta)', () => {
  const origen = crearEntorno({ id: 'SS_ORIGEN' });
  const propsOrigen = crearPropsMock();
  sembrarInstalacionCompleta(origen, propsOrigen.store);

  const drive = crearDriveMock({ spreadsheetId: 'SS_DESTINO' });
  const exp = codigo.adminExportarConfiguracion({
    session: SESIONES.propietario,
    repository: origen.repo,
    propertiesService: propsOrigen.service,
    driveApp: drive
  });

  const destino = crearEntorno({ id: 'SS_DESTINO' });
  const propsDestino = crearPropsMock({
    SPREADSHEET_ID: 'SS_DESTINO',
    BACKUP_FOLDER_ID: 'CARPETA_COPIAS'
  });
  codigo.adminImportarConfiguracion(exp.id, exp.huella, {
    session: SESIONES.propietario,
    repository: destino.repo,
    propertiesService: propsDestino.service,
    driveApp: drive,
    lockService: destino.lockService
  });

  // Dar el mismo stock inicial en ambos para que las líneas seguidas y con receta apliquen igual
  for (const env of [origen, destino]) {
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA', serie: 'C1', numero: '1',
      fecha_documento: '2026-12-01', entidad_nombre: 'FINCA PRUEBA'
    }, [
      { codigo_articulo: 'TOMATE FICTICIO I G', codigo_envase: 'CAJA CARTON 5KG', cajas: 50 },
      { codigo_articulo: 'TOMATE FICTICIO GRANEL', codigo_envase: 'CAJA CARTON 5KG', cajas: 50 }
    ], 'Test');
  }

  const csvVentas = [
    'Fecha;RefAV;Numero;Albarán;NombreCliente;NombreArticulo;NroEnvases;Cantidad;Piezas;PesoNetoEnviado;NombreEnvase;NroPalets;Palet',
    '05/12/2026;REF-AV-101;101;AVT27/101 (1);SUPERMERCADO FICTICIO;TOMATE FICTICIO I G;10,000;10;0;50,000;CAJA CARTON 5KG;0;',
    '05/12/2026;REF-AV-102;102;AVT27/102 (1);FRUTERIA NORMAL;PEPINO FICTICIO;5,000;5;0;25,000;CAJA CARTON 5KG;0;',
    '05/12/2026;REF-AV-103;103;AVT27/103 (1);CLIENTE EXCLUIDO FICTICIO SL;TOMATE FICTICIO I G;8,000;8;0;40,000;CAJA CARTON 5KG;0;',
    '05/12/2026;REF-AV-104;104;AVT27/104 (1);FRUTERIA RECETA;TOMATE CONFECCIONADO 9X500;4,000;4;36,000;18,000;EPS 106 9X500;0;'
  ].join('\n');

  const impOrig = new ImportacionService({
    repository: origen.repo,
    movementService: origen.movService,
    propertiesService: propsOrigen.service,
    catalogoService: new CatalogoService({ repository: origen.repo }),
    recetasService: new RecetasService({ repository: origen.repo })
  }).previsualizar(csvVentas);

  const impDest = new ImportacionService({
    repository: destino.repo,
    movementService: destino.movService,
    propertiesService: propsDestino.service,
    catalogoService: new CatalogoService({ repository: destino.repo }),
    recetasService: new RecetasService({ repository: destino.repo })
  }).previsualizar(csvVentas);

  assert.strictEqual(impDest.resumen.porEstado.OK, 2, 'Seguida + receta deben ser OK');
  assert.strictEqual(impDest.resumen.porEstado.NO_SEGUIDA, 1, 'PEPINO FICTICIO debe ser NO_SEGUIDA');
  assert.strictEqual(impDest.resumen.porEstado.CLIENTE_EXCLUIDO, 1, 'CLIENTE EXCLUIDO FICTICIO SL debe ser CLIENTE_EXCLUIDO');
  assert.strictEqual(impDest.recetasAplicadas.length, 1, 'La venta con receta debe resolver la receta importada');
  assert.strictEqual(impDest.documentosFechaEntrega, 1, 'El cliente con fecha de entrega debe conservarse');
  assert.deepStrictEqual(impDest.resumen, impOrig.resumen);
  assert.deepStrictEqual(impDest.recetasAplicadas, impOrig.recetasAplicadas);
  assert.deepStrictEqual(
    impDest.documentos.map(d => ({ serie: d.serie, numero: d.numero, fecha: d.fecha, estado: d.estado })),
    impOrig.documentos.map(d => ({ serie: d.serie, numero: d.numero, fecha: d.fecha, estado: d.estado }))
  );

  // Confirmar que la receta también se resuelve idéntica en origen y destino
  const recOrig = new RecetasService({ repository: origen.repo }).obtenerReceta('TOMATE CONFECCIONADO 9X500', 'EPS 106 9X500', '2026-12-05');
  const recDest = new RecetasService({ repository: destino.repo }).obtenerReceta('TOMATE CONFECCIONADO 9X500', 'EPS 106 9X500', '2026-12-05');
  assert.ok(recDest && recDest.id_receta === 'REC-FICT-1');
  assert.deepStrictEqual(recDest, recOrig);
});

// ---------------------------------------------------------------------------
// 8. Guardia exigirPropietario_ y clasificación en docs/API_PUBLICA.md
// ---------------------------------------------------------------------------
runTest('8. Las 3 funciones exigen propietario (exigirPropietario_) y están clasificadas en docs/API_PUBLICA.md', () => {
  const env = crearEntorno();
  const drive = crearDriveMock();
  const props = crearPropsMock({ BACKUP_FOLDER_ID: 'CARPETA_COPIAS' });

  for (const sesion of [SESIONES.visitante, SESIONES.otro]) {
    assert.throws(() => codigo.adminExportarConfiguracion({
      session: sesion, repository: env.repo, propertiesService: props.service, driveApp: drive
    }), (e) => e.message === MENSAJE_ADMIN);

    assert.throws(() => codigo.adminPrevisualizarImportacionConfiguracion('FILE_1', {
      session: sesion, repository: env.repo, propertiesService: props.service, driveApp: drive
    }), (e) => e.message === MENSAJE_ADMIN);

    assert.throws(() => codigo.adminImportarConfiguracion('FILE_1', 'h', {
      session: sesion, repository: env.repo, propertiesService: props.service, driveApp: drive
    }), (e) => e.message === MENSAJE_ADMIN);
  }

  const apiDoc = fs.readFileSync(path.join(__dirname, '..', 'docs', 'API_PUBLICA.md'), 'utf8');
  for (const fn of [
    'adminExportarConfiguracion',
    'adminPrevisualizarImportacionConfiguracion',
    'adminImportarConfiguracion'
  ]) {
    assert.ok(apiDoc.includes('`' + fn + '`'), `Falta ${fn} en docs/API_PUBLICA.md`);
  }

  const puesta = fs.readFileSync(path.join(__dirname, '..', 'docs', 'PUESTA_EN_MARCHA.md'), 'utf8');
  assert.ok(puesta.includes('Copiar la configuración desde DEV'), 'Falta sección en PUESTA_EN_MARCHA.md');
  assert.ok(puesta.includes('adminExportarConfiguracion'));
  assert.ok(puesta.includes('adminPrevisualizarImportacionConfiguracion'));
  assert.ok(puesta.includes('adminImportarConfiguracion'));
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-073: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');

if (failed > 0) {
  process.exit(1);
}
