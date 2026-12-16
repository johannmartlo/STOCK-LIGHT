/**
 * STOCK-LIGHT — Suite de pruebas T-068:
 * Autoauditoría diaria (5 ROJO, 6 ÁMBAR, sin falsos positivos en 25 semillas,
 * solo escritura en AUDITORIA, aislamiento de fallos, correo, disparadores,
 * seguridad y UI en Resumen de la noche e Inicio).
 *
 * Datos 100 % inventados (D-015). Ejecutable: node test/t068_autoauditoria.test.js
 */

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const { crearEntorno } = require('./helpers/mockSheets');
const { AuditoriaService, enviarCorreoAuditoria_ } = require('../src/AuditoriaService');
const { SheetsRepository } = require('../src/Repository');
const { MovementService } = require('../src/MovementService');
const { CatalogoService } = require('../src/CatalogoService');
const { InicioService } = require('../src/InicioService');
const { ImportacionLoteService } = require('../src/importacion/ImportacionLoteService');
const ModSeg = require('../src/Seguridad');
const Codigo = require('../src/Código');

const ROOT = path.resolve(__dirname, '..');
const UI_DIR = path.join(ROOT, 'src', 'ui');

let passed = 0;
let failed = 0;

function runTest(nombre, fn) {
  try {
    fn();
    console.log(`  ✅ [PASS] ${nombre}`);
    passed++;
  } catch (err) {
    console.error(`  ❌ [FAIL] ${nombre}`);
    console.error('     Error:', err && err.stack ? err.stack : err);
    failed++;
  }
}

function crearPropsMock(init = {}) {
  const map = new Map(Object.entries(init));
  return {
    getProperty: k => (map.has(k) ? map.get(k) : null),
    setProperty: (k, v) => map.set(k, String(v)),
    deleteProperty: k => map.delete(k)
  };
}

function crearCacheMock() {
  const map = new Map();
  return {
    get: k => (map.has(k) ? map.get(k) : null),
    getAll: keys => { const o = {}; for (const k of (keys || [])) if (map.has(k)) o[k] = map.get(k); return o; },
    put: (k, v) => map.set(k, String(v)),
    putAll: obj => { for (const k of Object.keys(obj || {})) map.set(k, String(obj[k])); },
    remove: k => map.delete(k)
  };
}

function crearEntornoBase() {
  const env = crearEntorno();
  env.repo.saveAtributos([
    { nombre: 'SEGUIMIENTO', descripcion: 'Se sigue', activo: true },
    { nombre: 'FAMILIA', descripcion: 'Familia', activo: true }
  ]);
  env.repo.saveReglasClasificacion([
    { id: 'R1', prioridad: 1, atributo: 'SEGUIMIENTO', articulo_contiene: 'TOMATE', valor: 'SI', activo: true },
    { id: 'R2', prioridad: 2, atributo: 'FAMILIA', articulo_contiene: 'SOLAR', valor: 'SOLAR', activo: true }
  ]);
  env.repo.saveAgrupaciones([
    { agrupacion: 'COMERCIAL', orden: 1, grupo: 'SOLAR', subgrupo: '', filtro: 'FAMILIA=SOLAR', color: '#4FA37C', dias_aviso: 4, activo: true }
  ]);
  return env;
}

const HEADER_VENTAS = fs.readFileSync(path.join(__dirname, 'fixtures', 'csv', 'ventas_t007.csv'), 'utf8').split(/\r?\n/)[0];

function csvVentasFicticio(filas) {
  return [HEADER_VENTAS].concat(filas.map(f => {
    const serie = f.serie || 'AVT99';
    const num = String(f.numero);
    const cj = String(f.cajas);
    return [
      f.fecha, `REF-${serie}-${num}`, num, `${serie}/${num} (1)`,
      f.cliente || 'CLIENTE FICTICIO', f.articulo, `${cj},000`, cj, '0', '50,000', f.envase, '0', ''
    ].join(';');
  })).join('\n');
}

console.log('================================================================');
console.log(' TEST SUITE T-068 — AUTOAUDITORÍA DIARIA');
console.log('================================================================\n');

// ---------------------------------------------------------------------------
// Aceptación 1: Sin falsos positivos en 25 semillas
// ---------------------------------------------------------------------------
runTest('1. Sin falsos positivos (25 semillas): entradas, ventas, deudas saldadas, reprocesos, ajustes y anulaciones -> 5 ROJAS en OK', () => {
  for (let seed = 1; seed <= 25; seed++) {
    let s = seed * 1103515245 + 12345;
    const rand = max => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return s % max; };

    const env = crearEntornoBase();
    const artA = 'TOMATE SOLAR RUBI I G';
    const artB = 'TOMATE SOLAR RUBI I M';
    const envA = 'CAJA FICTICIA 5KG';
    const envB = 'CAJA FICTICIA 7KG';

    const rEnt1 = env.movService.registrarEntrada({
      tipo_documento: 'COMPRA', serie: 'C1', numero: String(100 + seed),
      fecha_documento: '2026-12-01', entidad_nombre: 'FINCA ALFA'
    }, [{ codigo_articulo: artA, codigo_envase: envA, cajas: 60 + rand(40), kg_informativo: 350 }], 'Ana');

    const dias = ['2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-07'];
    for (let d = 0; d < dias.length; d++) {
      const fecha = dias[d];
      env.movService.registrarEntrada({
        tipo_documento: 'COMPRA', serie: 'C1', numero: String(200 + seed * 10 + d),
        fecha_documento: fecha, entidad_nombre: 'FINCA ALFA'
      }, [{ codigo_articulo: artA, codigo_envase: envA, cajas: 20 + rand(20), kg_informativo: 120 }], 'Ana');

      const sal = 5 + rand(10);
      const resSal = env.movService.registrarSalida({
        tipo_documento: 'SALIDA', serie: 'V1', numero: String(300 + seed * 10 + d),
        fecha_documento: fecha, entidad_nombre: 'CLIENTE BETA'
      }, [{ codigo_articulo: artA, codigo_envase: envA, cajas: sal, kg_informativo: sal * 5 }], 'Ana');

      // Anular ocasionalmente una salida
      if (d === 1 && rand(2) === 0 && resSal && resSal.movimientos && resSal.movimientos[0]) {
        env.movService.anularMovimiento(resSal.movimientos[0].id_movimiento, 'Anulacion prueba', 'Ana');
      }

      // Reproceso ocasional
      if (d === 2 && env.reprocesoService) {
        const capasVivas = env.repo.getCapasFifo().filter(c => c.estado_capa !== 'ANULADA' && Number(c.cajas_restantes || 0) >= 8);
        if (capasVivas.length > 0) {
          env.reprocesoService.registrarReproceso({
            fecha,
            origenes: [{ id_capa: capasVivas[0].id_capa, cajas: 8 }],
            destinos: [{ codigo_articulo: artB, codigo_envase: envB, cajas: 6 }],
            destrio_cajas: 2
          }, 'Ana');
        }
      }

      // Ajuste ocasional
      if (d === 3 && rand(2) === 0) {
        env.movService.registrarAjuste({
          codigo_articulo: artA, codigo_envase: envA,
          cajas: 2, signo: 1, motivo: 'ANCLAJE', fecha_negocio: fecha
        }, 'Ana');
      }
    }

    // Deuda saldada (estado SALDADA -> no es error ni deuda abierta)
    env.repo.appendConfeccionesPendientes([{
      id: `CP-${seed}`, fecha: '2026-12-04', destino_articulo: artB, destino_envase: envB,
      cajas: 10, id_receta: 'REC-1', documento_ref: 'AVT99/1', candidatos: '[]',
      estado: 'SALDADA', resuelta_por: 'Ana', resuelta_en: '2026-12-05T10:00:00Z', ids_movimientos: '', nota: ''
    }]);

    assert.ok(rEnt1 && rEnt1.success !== false);
    const audSvc = new AuditoriaService({
      repository: env.repo,
      movementService: env.movService,
      reloj: () => new Date('2026-12-07T22:30:00Z')
    });
    const res = audSvc.auditar('2026-12-07', { origen: 'DIARIA' });
    const rojas = res.comprobaciones.filter(c => c.nivel === 'ROJO');
    assert.strictEqual(rojas.length, 5, 'Debe haber exactamente 5 comprobaciones ROJO');
    for (const r of rojas) {
      assert.strictEqual(r.estado, 'OK', `seed ${seed}: ${r.id} dio FALLO en datos legales: ${r.detalle}`);
    }
  }
});

// ---------------------------------------------------------------------------
// Aceptación 2: Cada ROJO detecta su fallo específico
// ---------------------------------------------------------------------------
runTest('2. Cada ROJO detecta su fallo (capa mal, consumo borrado, STOCK_ACTUAL cambiado, R4 cuenta día, R5 importación)', () => {
  const reloj = () => new Date('2026-12-07T22:30:00Z');
  const crearConDatos = () => {
    const env = crearEntornoBase();
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA', serie: 'C1', numero: '101',
      fecha_documento: '2026-12-05', entidad_nombre: 'FINCA ALFA'
    }, [{ codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG', cajas: 50 }], 'Ana');
    env.movService.registrarSalida({
      tipo_documento: 'SALIDA', serie: 'V1', numero: '201',
      fecha_documento: '2026-12-06', entidad_nombre: 'CLIENTE BETA'
    }, [{ codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG', cajas: 20 }], 'Ana');
    return env;
  };

  // 2a. Capa con cajas_restantes mal -> R2_CAPAS falla, R3/R4/R5 OK
  {
    const env = crearConDatos();
    const capas = env.repo.getCapasFifo();
    capas[0].cajas_restantes = 99;
    env.repo.saveCapasFifo(capas);
    const res = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07');
    const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));
    assert.strictEqual(byId.R2_CAPAS.estado, 'FALLO');
    assert.strictEqual(byId.R1_CONSISTENCIA.estado, 'FALLO');
    assert.strictEqual(byId.R3_LIBRO.estado, 'OK');
    assert.strictEqual(byId.R5_IMPORTACIONES.estado, 'OK');
  }

  // 2b. Consumo borrado en CONSUMOS_FIFO -> R2_CAPAS falla, R3/R4/R5 OK
  {
    const env = crearConDatos();
    env.repo.replaceTable('CONSUMOS_FIFO', []);
    const res = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07');
    const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));
    assert.strictEqual(byId.R2_CAPAS.estado, 'FALLO');
    assert.strictEqual(byId.R3_LIBRO.estado, 'OK');
    assert.strictEqual(byId.R4_CUENTA_DIA.estado, 'OK');
    assert.strictEqual(byId.R5_IMPORTACIONES.estado, 'OK');
  }

  // 2c. Fila de STOCK_ACTUAL cambiada -> R3_LIBRO y R1_CONSISTENCIA fallan, R2/R4/R5 OK
  {
    const env = crearConDatos();
    const st = env.repo.getStockActual();
    st[0].cajas_actuales = 999;
    env.repo.saveStockActual(st);
    const res = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07');
    const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));
    assert.strictEqual(byId.R3_LIBRO.estado, 'FALLO');
    assert.strictEqual(byId.R1_CONSISTENCIA.estado, 'FALLO');
    assert.strictEqual(byId.R2_CAPAS.estado, 'OK');
    assert.strictEqual(byId.R4_CUENTA_DIA.estado, 'OK');
    assert.strictEqual(byId.R5_IMPORTACIONES.estado, 'OK');
  }

  // 2d. Cuenta diaria rota (R4_CUENTA_DIA) -> solo R4 falla
  {
    const env = crearConDatos();
    const iniMock = {
      obtenerInicio: () => ({
        serie_campana: [
          { fecha: '2026-12-06', stock: 50, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 0 },
          { fecha: '2026-12-07', stock: 99, entradas: 10, salidas: 5, confeccion_neta: 0, ajustes: 0 }
        ]
      })
    };
    const res = new AuditoriaService({ repository: env.repo, inicioService: iniMock, reloj }).auditar('2026-12-07');
    const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));
    assert.strictEqual(byId.R4_CUENTA_DIA.estado, 'FALLO');
    assert.strictEqual(byId.R1_CONSISTENCIA.estado, 'OK');
    assert.strictEqual(byId.R2_CAPAS.estado, 'OK');
    assert.strictEqual(byId.R3_LIBRO.estado, 'OK');
    assert.strictEqual(byId.R5_IMPORTACIONES.estado, 'OK');
  }

  // 2e. Importación con contadores que no suman lineas_csv -> solo R5 falla
  {
    const env = crearConDatos();
    env.repo.appendRecords('IMPORTACIONES', [{
      id_importacion: 'IMP-ROTA',
      fecha_hora: '2026-12-07T06:00:00Z',
      usuario: 'Ana',
      tipo_csv: 'VENTAS',
      hash: 'abc',
      lineas_ok: 5,
      lineas_no_seguidas: 1,
      lineas_abono: 0,
      lineas_series_ignoradas: 0,
      lineas_pendientes: 0,
      lineas_cliente_excluido: 0,
      lineas_anteriores_corte: 0,
      lineas_error: 0,
      lineas_csv: 10,
      estado: 'CONFIRMADA'
    }]);
    const res = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07');
    const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));
    assert.strictEqual(byId.R5_IMPORTACIONES.estado, 'FALLO');
    assert.strictEqual(byId.R1_CONSISTENCIA.estado, 'OK');
    assert.strictEqual(byId.R2_CAPAS.estado, 'OK');
    assert.strictEqual(byId.R3_LIBRO.estado, 'OK');
    assert.strictEqual(byId.R4_CUENTA_DIA.estado, 'OK');
  }
});

// ---------------------------------------------------------------------------
// Aceptación 3: Cada ÁMBAR detecta su señal
// ---------------------------------------------------------------------------
runTest('3. Cada ÁMBAR detecta su señal (A1 deuda 3d, A2 doble kg/caja, A3 3 ajustes, A4 mod ERP 3d, A5 65% celdas, A6 >30h sin ventas)', () => {
  const env = crearEntornoBase();
  const reloj = () => new Date('2026-12-07T22:30:00Z'); // lunes (laborable)

  // A1: deuda de 3 días
  env.repo.appendConfeccionesPendientes([{
    id: 'CP-VIEJA', fecha: '2026-12-04', destino_articulo: 'TOMATE SOLAR RUBI I G', destino_envase: 'CAJA 5KG',
    cajas: 25, id_receta: 'REC-1', documento_ref: 'AVT99/501', candidatos: '[]',
    estado: 'DEUDA', resuelta_por: '', resuelta_en: '', ids_movimientos: '', nota: ''
  }]);

  // A2: 5 líneas previas a 5 kg/caja + 1 línea de hoy a 10 kg/caja (doble)
  for (let i = 1; i <= 5; i++) {
    env.movService.registrarEntrada({
      tipo_documento: 'COMPRA', serie: 'C1', numero: String(500 + i),
      fecha_documento: `2026-12-0${i}`, entidad_nombre: 'FINCA ALFA'
    }, [{ codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG', cajas: 10, kg_informativo: 50 }], 'Ana');
  }
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C1', numero: '599',
    fecha_documento: '2026-12-07', entidad_nombre: 'FINCA ALFA'
  }, [{ codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG', cajas: 10, kg_informativo: 100 }], 'Ana');

  // A3: 3 ajustes manuales en SOLAR en 7 días
  for (let k = 1; k <= 3; k++) {
    env.movService.registrarAjuste({
      codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG',
      cajas: 1, signo: 1, motivo: 'CUADRE', fecha_negocio: `2026-12-0${k + 3}`
    }, 'Ana');
  }

  // A4: albarán modificado en Hispatec hace 3 días
  env.repo.appendRecords('PENDIENTES', [{
    id_pendiente: 'P-MOD-1', id_documento: 'DOC-99', documento_ref: 'AVT99/777',
    motivo: 'MODIFICADO_EN_ERP', estado: 'PENDIENTE', fecha_alta: '2026-12-04T08:00:00Z'
  }]);

  // A5: simular 65 % de celdas (6.500.000) vía opciones; A6: ninguna importación de ventas en últimas 30h
  const res = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07', { celdasUsadas: 6500000 });
  const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));

  assert.strictEqual(res.estado, 'AMBAR', 'Sin rojas y con ámbares el estado global debe ser AMBAR');
  assert.strictEqual(byId.A1_DEUDAS_VIEJAS.estado, 'FALLO');
  assert.ok(byId.A1_DEUDAS_VIEJAS.detalle.includes('AVT99/501') && byId.A1_DEUDAS_VIEJAS.detalle.includes('25'));
  assert.strictEqual(byId.A2_KG_POR_CAJA.estado, 'FALLO');
  assert.strictEqual(byId.A3_AJUSTES_REPETIDOS.estado, 'FALLO');
  assert.strictEqual(byId.A4_MODIFICADOS_ERP.estado, 'FALLO');
  assert.strictEqual(byId.A5_CELDAS.estado, 'FALLO');
  assert.ok(byId.A5_CELDAS.detalle.includes('65 %'));
  assert.strictEqual(byId.A6_SIN_IMPORTAR.estado, 'FALLO');
});

// ---------------------------------------------------------------------------
// Corrección 1: A3_AJUSTES_REPETIDOS ignora PENDIENTE_ORIGEN / SALDO_DEUDA / CSV
// ---------------------------------------------------------------------------
runTest('3b. A3_AJUSTES_REPETIDOS: 3 deudas PENDIENTE_ORIGEN (CSV) + 1 RECUENTO manual -> OK; 3 ajustes manuales -> FALLO', () => {
  const env = crearEntornoBase();
  const reloj = () => new Date('2026-12-07T22:30:00Z');
  const art = 'TOMATE SOLAR RUBI I G';
  const envase = 'CAJA 5KG';

  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C1', numero: '801',
    fecha_documento: '2026-12-03', entidad_nombre: 'FINCA ALFA'
  }, [{ codigo_articulo: art, codigo_envase: envase, cajas: 60 }], 'Ana');

  // 3 deudas PENDIENTE_ORIGEN (origen_dato = CSV) en 3 días distintos + 1 SALDO_DEUDA
  for (let d = 4; d <= 6; d++) {
    env.movService.registrarAjuste({
      codigo_articulo: art, codigo_envase: envase,
      cajas: 5, signo: 1, motivo: 'PENDIENTE_ORIGEN', origen_dato: 'CSV',
      fecha_negocio: `2026-12-0${d}`
    }, 'SISTEMA');
  }
  env.movService.registrarAjuste({
    codigo_articulo: art, codigo_envase: envase,
    cajas: 5, signo: -1, motivo: 'SALDO_DEUDA', origen_dato: 'CSV',
    fecha_negocio: '2026-12-06'
  }, 'SISTEMA');

  // 1 ajuste RECUENTO manual -> A3 debe salir OK
  env.movService.registrarAjuste({
    codigo_articulo: art, codigo_envase: envase,
    cajas: 2, signo: 1, motivo: 'RECUENTO', origen_dato: 'MANUAL',
    fecha_negocio: '2026-12-07'
  }, 'Ana');

  const resOk = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07');
  const a3Ok = resOk.comprobaciones.find(c => c.id === 'A3_AJUSTES_REPETIDOS');
  assert.strictEqual(a3Ok.estado, 'OK', `Con 3 PENDIENTE_ORIGEN + 1 RECUENTO manual A3 debe ser OK (obtenido: ${a3Ok.detalle})`);

  // Añadir 2 ajustes manuales más (total 3 manuales en 7 días) -> A3 debe salir FALLO
  env.movService.registrarAjuste({
    codigo_articulo: art, codigo_envase: envase,
    cajas: 1, signo: -1, motivo: 'DESTRIO', origen_dato: 'MANUAL',
    fecha_negocio: '2026-12-07'
  }, 'Ana');
  env.movService.registrarAjuste({
    codigo_articulo: art, codigo_envase: envase,
    cajas: 1, signo: 1, motivo: 'RECUENTO', origen_dato: 'MANUAL',
    fecha_negocio: '2026-12-07'
  }, 'Ana');

  const resFallo = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07');
  const a3Fallo = resFallo.comprobaciones.find(c => c.id === 'A3_AJUSTES_REPETIDOS');
  assert.strictEqual(a3Fallo.estado, 'FALLO', 'Con 3 ajustes manuales en 7 días A3 debe salir FALLO');
});

// ---------------------------------------------------------------------------
// Aceptación 4: Solo escribe en AUDITORIA (todas las demás hojas intactas)
// ---------------------------------------------------------------------------
runTest('4. La auditoría no escribe en ninguna hoja salvo AUDITORIA', () => {
  const env = crearEntornoBase();
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C1', numero: '101',
    fecha_documento: '2026-12-06', entidad_nombre: 'FINCA ALFA'
  }, [{ codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG', cajas: 30 }], 'Ana');

  const snapshot = () => {
    const out = {};
    const hojas = typeof env.ss.getSheets === 'function'
      ? env.ss.getSheets()
      : (env.ss.sheets instanceof Map ? Array.from(env.ss.sheets.values()) : Object.values(env.ss.sheets || {}));
    for (const sh of hojas) {
      const nom = sh.getName();
      if (nom === 'AUDITORIA') continue;
      out[nom] = JSON.stringify(typeof sh.getDataRange === 'function' ? sh.getDataRange().getValues() : sh.rows);
    }
    return out;
  };
  const antes = snapshot();
  const res = new AuditoriaService({ repository: env.repo, reloj: () => new Date('2026-12-07T22:30:00Z') }).auditar('2026-12-07');
  const despues = snapshot();

  assert.deepStrictEqual(despues, antes, 'Ninguna hoja distinta de AUDITORIA debe cambiar');
  assert.strictEqual(env.repo.getAuditoria().length, 1, 'Debe haberse añadido exactamente 1 fila a AUDITORIA');
  assert.ok(res && typeof res.duracion_ms === 'number');
});

// ---------------------------------------------------------------------------
// Aceptación 5: Excepción en comprobación o en auditoría durante importación
// ---------------------------------------------------------------------------
runTest('5. Excepción en comprobación no tumba las demás; excepción en auditoría no tumba la importación', () => {
  const env = crearEntornoBase();
  const reloj = () => new Date('2026-12-07T18:00:00Z');
  env.movService.registrarEntrada({
    tipo_documento: 'COMPRA', serie: 'C1', numero: '101',
    fecha_documento: '2026-12-06', entidad_nombre: 'FINCA ALFA'
  }, [{ codigo_articulo: 'TOMATE SOLAR RUBI I G', codigo_envase: 'CAJA 5KG', cajas: 50 }], 'Ana');

  // 5a. Excepción inyectada en R3_LIBRO -> R3 FALLO, las otras 10 siguen
  const res = new AuditoriaService({ repository: env.repo, reloj }).auditar('2026-12-07', { inyectarFalloEn: 'R3_LIBRO' });
  assert.strictEqual(res.comprobaciones.length, 11);
  const byId = Object.fromEntries(res.comprobaciones.map(c => [c.id, c]));
  assert.strictEqual(byId.R3_LIBRO.estado, 'FALLO');
  assert.strictEqual(byId.R1_CONSISTENCIA.estado, 'OK');
  assert.strictEqual(byId.R2_CAPAS.estado, 'OK');

  // 5b. Excepción en auditoriaService durante ImportacionLoteService.confirmar -> importación queda confirmada
  let intentoAuditoria = 0;
  const audRota = {
    auditar: () => { intentoAuditoria++; throw new Error('Explosión simulada en auditoría'); }
  };
  const loteSvc = new ImportacionLoteService({
    repository: env.repo,
    movementService: env.movService,
    catalogoService: new CatalogoService({ repository: env.repo }),
    lockService: env.lockService,
    auditoriaService: audRota,
    reloj
  });
  const csv = csvVentasFicticio([{ fecha: '07/12/2026', numero: '9001', articulo: 'TOMATE SOLAR RUBI I G', envase: 'CAJA 5KG', cajas: 10 }]);
  const prev = loteSvc.previsualizar([csv]);
  const conf = loteSvc.confirmar([csv], prev.hash_lote, 'Ana');
  assert.strictEqual(conf.success, true, 'La importación debe confirmarse aunque falle la auditoría');
  assert.strictEqual(conf.status, 'CONFIRMADO');
  assert.strictEqual(intentoAuditoria, 1, 'Debe haber intentado ejecutar la auditoría');
});

// ---------------------------------------------------------------------------
// Aceptación 6: Correo (ROJO envía, VERDE no, AMBAR repetido no, fallback PARTE_DESTINATARIOS)
// ---------------------------------------------------------------------------
runTest('6. Correo de la mañana: envía en ROJO, calla en VERDE, no repite ÁMBAR de ayer y usa PARTE_DESTINATARIOS como respaldo', () => {
  const env = crearEntornoBase();
  const enviados = [];
  const mailApp = { sendEmail: opts => enviados.push(opts) };
  const props = crearPropsMock({ PARTE_DESTINATARIOS: 'resp@ejemplo.test' });

  const guardarAud = (fecha, estado, comps) => {
    const rojos = comps.filter(c => c.nivel === 'ROJO' && c.estado === 'FALLO').length;
    const ambares = comps.filter(c => c.nivel === 'AMBAR' && c.estado === 'FALLO').length;
    env.repo.appendAuditoria([{
      fecha, fecha_hora: `${fecha}T22:30:00Z`, origen: 'DIARIA', estado, rojos, ambares, duracion_ms: 15,
      json: JSON.stringify({ fecha, fecha_hora: `${fecha}T22:30:00Z`, hora: '23:30', estado, rojos, ambares, comprobaciones: comps })
    }]);
  };

  // Caso 1: VERDE -> no envía nada
  guardarAud('2026-12-05', 'VERDE', []);
  const rVerde = enviarCorreoAuditoria_({ repository: env.repo, propertiesService: props, mailApp, urlApp: 'https://app.test' });
  assert.strictEqual(rVerde.enviado, false);
  assert.strictEqual(enviados.length, 0);

  // Caso 2: ÁMBAR ayer y mismo ÁMBAR hoy -> no repite
  guardarAud('2026-12-06', 'AMBAR', [{ id: 'A1_DEUDAS_VIEJAS', nivel: 'AMBAR', estado: 'FALLO', titulo: 'Deudas', detalle: '1 deuda' }]);
  guardarAud('2026-12-07', 'AMBAR', [{ id: 'A1_DEUDAS_VIEJAS', nivel: 'AMBAR', estado: 'FALLO', titulo: 'Deudas', detalle: '1 deuda' }]);
  const rRep = enviarCorreoAuditoria_({ repository: env.repo, propertiesService: props, mailApp });
  assert.strictEqual(rRep.enviado, false);
  assert.strictEqual(rRep.motivo, 'AMBAR_REPETIDO');
  assert.strictEqual(enviados.length, 0);

  // Caso 3: ROJO hoy -> envía usando PARTE_DESTINATARIOS porque AUDITORIA_DESTINATARIOS está vacía
  guardarAud('2026-12-07', 'ROJO', [
    { id: 'R3_LIBRO', nivel: 'ROJO', estado: 'FALLO', titulo: 'Stock vs libro', detalle: 'Solar: stock distinto' },
    { id: 'A1_DEUDAS_VIEJAS', nivel: 'AMBAR', estado: 'FALLO', titulo: 'Deudas', detalle: '1 deuda' }
  ]);
  const rRojo = enviarCorreoAuditoria_({ repository: env.repo, propertiesService: props, mailApp, urlApp: 'https://app.test' });
  assert.strictEqual(rRojo.enviado, true);
  assert.strictEqual(enviados.length, 1);
  assert.strictEqual(enviados[0].to, 'resp@ejemplo.test');
  assert.ok(enviados[0].subject.includes('Stock Light · autoauditoría 07/12: 1 error, 1 aviso'));
  assert.ok(enviados[0].body.includes('https://app.test'));
  assert.ok(env.repo.getLogOperaciones().some(l => l.operacion === 'CORREO_AUDITORIA' && l.estado === 'OK'));
});

// ---------------------------------------------------------------------------
// Aceptación 7: Disparadores idempotentes
// ---------------------------------------------------------------------------
runTest('7. adminInstalarAuditoriaDiaria dos veces deja un solo disparador de cada (23:30 y 07:30)', () => {
  const triggers = [];
  const scriptApp = {
    getProjectTriggers: () => triggers.slice(),
    deleteTrigger: t => { const i = triggers.indexOf(t); if (i >= 0) triggers.splice(i, 1); },
    newTrigger: handler => {
      const rec = { handler, hora: null, minuto: null, getHandlerFunction: () => handler };
      const b = {
        timeBased: () => b,
        atHour: h => { rec.hora = h; return b; },
        nearMinute: m => { rec.minuto = m; return b; },
        everyDays: () => b,
        create: () => { triggers.push(rec); return rec; }
      };
      return b;
    }
  };
  const session = { getEffectiveUser: () => ({ getEmail: () => 'admin@test' }), getActiveUser: () => ({ getEmail: () => 'admin@test' }) };

  Codigo.adminInstalarAuditoriaDiaria({ scriptApp, session });
  Codigo.adminInstalarAuditoriaDiaria({ scriptApp, session });

  assert.strictEqual(triggers.length, 2, 'Debe quedar exactamente 1 disparador de cada (2 en total)');
  assert.strictEqual(triggers.filter(t => t.handler === 'ejecutarAuditoriaDiaria_' && t.hora === 23 && t.minuto === 30).length, 1);
  assert.strictEqual(triggers.filter(t => t.handler === 'enviarCorreoAuditoria_' && t.hora === 7 && t.minuto === 30).length, 1);
});

// ---------------------------------------------------------------------------
// Aceptación 8: Seguridad (sin sesión -> Acceso no autorizado; apiAuditarAhora solo ADMIN)
// ---------------------------------------------------------------------------
runTest('8. Seguridad: sin sesión -> Acceso no autorizado; apiAuditarAhora con ENCARGADO -> reservada al administrador', () => {
  const env = crearEntornoBase();
  const props = crearPropsMock();
  const cache = crearCacheMock();
  const acc = ModSeg.crearServicioAcceso_({
    repository: env.repo, propertiesService: props, cache, lock: env.lockService,
    urlImplementacion: 'https://script.google.com/macros/s/demo/exec'
  });
  const admin = acc.crearUsuario('Elena Admin', 'ADMIN');
  const adminSes = acc.establecerPin(decodeURIComponent(admin.enlace.split('k=')[1]), '1234').sesion;
  const enc = acc.crearUsuario('Carlos Enc', 'ENCARGADO');
  const encSes = acc.establecerPin(decodeURIComponent(enc.enlace.split('k=')[1]), '1234').sesion;

  const prevRepo = global.SheetsRepository;
  const prevProps = global.PropertiesService;
  const prevCache = global.CacheService;
  const prevAud = global.AuditoriaService;
  const prevSeg = {};
  for (const k of Object.keys(ModSeg)) { prevSeg[k] = global[k]; global[k] = ModSeg[k]; }
  const prevCod = {};
  for (const k of ['apiUltimaAuditoria', 'apiAuditarAhora']) { prevCod[k] = global[k]; global[k] = Codigo[k]; }
  const RepoWrap = class extends SheetsRepository {
    constructor(opts) { super(Object.assign({ spreadsheet: env.ss, propertiesService: props, cacheService: cache }, opts || {})); }
  };
  global.SheetsRepository = RepoWrap;
  global.PropertiesService = { getScriptProperties: () => props };
  global.CacheService = { getScriptCache: () => cache };
  global.AuditoriaService = AuditoriaService;

  try {
    // Sin sesión -> Acceso no autorizado
    assert.throws(() => Codigo.apiUltimaAuditoria(), /Acceso no autorizado/);
    assert.throws(() => Codigo.apiAuditarAhora(), /Acceso no autorizado/);

    // ENCARGADO en apiAuditarAhora -> PERMISO_DENEGADO vía apiLlamar y «reservada al administrador» en llamada directa
    const resEncAud = Codigo.apiLlamar(encSes, 'apiAuditarAhora', [{}]);
    assert.strictEqual(resEncAud.errorCode, 'PERMISO_DENEGADO');
    assert.throws(() => ModSeg.conContextoDePrueba_('Carlos Enc', 'ENCARGADO', () => Codigo.apiAuditarAhora({})), /reservada al administrador/i);

    // ADMIN en apiAuditarAhora -> OK
    const resAdmin = Codigo.apiLlamar(adminSes, 'apiAuditarAhora', [{ fecha: '2026-12-07' }]);
    assert.ok(resAdmin && Array.isArray(resAdmin.comprobaciones) && resAdmin.comprobaciones.length === 11);

    // ENCARGADO en apiUltimaAuditoria -> OK
    const resEncUlt = Codigo.apiLlamar(encSes, 'apiUltimaAuditoria', [{}]);
    assert.ok(resEncUlt && resEncUlt.auditoria && resEncUlt.auditoria.fecha === '2026-12-07');
  } finally {
    global.SheetsRepository = prevRepo;
    global.PropertiesService = prevProps;
    global.CacheService = prevCache;
    global.AuditoriaService = prevAud;
    for (const k of Object.keys(prevCod)) global[k] = prevCod[k];
    for (const k of Object.keys(prevSeg)) global[k] = prevSeg[k];
  }
});

// ---------------------------------------------------------------------------
// Aceptación 9 (UI): Resumen de la noche (verde y con avisos) e Inicio Pendiente (solo ROJO)
// ---------------------------------------------------------------------------
runTest('9. UI: Resumen de la noche pinta bloque de autoauditoría; Inicio solo muestra ROJO en Pendiente (nunca ÁMBAR)', () => {
  const extraer = nom => fs.readFileSync(path.join(UI_DIR, nom), 'utf8').match(/<script>([\s\S]*?)<\/script>/)[1];
  const nodos = new Map();
  const crearNodo = id => ({
    id, innerHTML: '', textContent: '', style: {},
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    setAttribute() {}, getAttribute() { return null; }, addEventListener() {}, querySelectorAll: () => []
  });
  const doc = {
    readyState: 'loading', body: { classList: { toggle() {}, contains() { return false; } } },
    getElementById: id => { if (!nodos.has(id)) nodos.set(id, crearNodo(id)); return nodos.get(id); },
    querySelector: () => null, querySelectorAll: () => [], addEventListener() {}
  };
  const win = { innerWidth: 1440, matchMedia: () => ({ matches: true }), performance: { now: () => 0 }, requestAnimationFrame: fn => fn(999), cancelAnimationFrame() {}, addEventListener() {} };
  const sb = { window: win, document: doc, navigator: { onLine: true }, performance: win.performance, requestAnimationFrame: win.requestAnimationFrame, cancelAnimationFrame: win.cancelAnimationFrame, setTimeout, clearTimeout, Date, Math, Number, String, Object, Array, Set, Map, JSON, Promise, console, Intl };
  vm.createContext(sb);
  vm.runInContext(extraer('comun.html'), sb);
  vm.runInContext(extraer('cierre.html'), sb);
  vm.runInContext(extraer('app.html'), sb);

  // Resumen de la noche en VERDE
  const htmlVerde = win.SLCierre.renderResumenNocheHtml({
    fecha: '2026-12-07', estado: 'EN_BALANCE',
    auditoria: { estado: 'VERDE', hora: '23:30', rojos: 0, ambares: 0, comprobaciones: [] }
  });
  assert.ok(htmlVerde.includes('Comprobación del día: todo en orden · 23:30'), 'Debe mostrar mensaje verde con hora');

  // Resumen de la noche con ROJO + ÁMBAR
  const htmlErr = win.SLCierre.renderResumenNocheHtml({
    fecha: '2026-12-07', estado: 'CON_AVISOS',
    auditoria: {
      estado: 'ROJO', hora: '23:30', rojos: 1, ambares: 2,
      comprobaciones: [
        { id: 'R3_LIBRO', nivel: 'ROJO', estado: 'FALLO', titulo: 'Stock vs libro', detalle: 'Rosa EPS 104 no cuadra' },
        { id: 'A1_DEUDAS_VIEJAS', nivel: 'AMBAR', estado: 'FALLO', titulo: 'Deudas viejas', detalle: '1 deuda > 48h' },
        { id: 'A5_CELDAS', nivel: 'AMBAR', estado: 'FALLO', titulo: 'Capacidad', detalle: '65 % del límite' }
      ]
    }
  });
  assert.ok(htmlErr.includes('1 importante · 2 para revisar'), 'Debe mostrar recuento 1 importante · 2 para revisar');
  assert.ok(htmlErr.includes('slp-rn-row is-err') && htmlErr.includes('slp-rn-row is-amber'), 'Rojo con is-err y ámbar con is-amber');

  // Inicio Pendiente: con ROJO aparece primero; con AMBAR no aparece
  win.SLApp.renderInicio({
    total: 500, fecha_referencia: '2026-12-07',
    serie_campana: [{ fecha: '2026-12-07', stock: 500, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 0 }],
    variedades: [{ grupo: 'SOLAR', color: '#4FA37C', cajas: 500, dias: 1, dias_aviso: 4, sale_primero: '2026-12-06', tipos: [{ tipo: 'Rubi', color: '#4FA37C', cajas: 500 }], partidas: [] }],
    sacar_primero: [],
    ultima_auditoria: { estado: 'ROJO', rojos: 1, ambares: 0 }
  }, { sinAnim: true });
  assert.ok(doc.getElementById('inicioPendienteList').innerHTML.includes('Aviso importante'), 'ROJO debe salir en Pendiente de Inicio');

  win.SLApp.renderInicio({
    total: 500, fecha_referencia: '2026-12-07',
    serie_campana: [{ fecha: '2026-12-07', stock: 500, entradas: 0, salidas: 0, confeccion_neta: 0, ajustes: 0 }],
    variedades: [{ grupo: 'SOLAR', color: '#4FA37C', cajas: 500, dias: 1, dias_aviso: 4, sale_primero: '2026-12-06', tipos: [{ tipo: 'Rubi', color: '#4FA37C', cajas: 500 }], partidas: [] }],
    sacar_primero: [],
    ultima_auditoria: { estado: 'AMBAR', rojos: 0, ambares: 2 }
  }, { sinAnim: true });
  assert.ok(!doc.getElementById('inicioPendienteList').innerHTML.includes('Aviso importante'), 'ÁMBAR no debe salir en Pendiente de Inicio');
});

console.log('\n================================================================');
console.log(` RESULTADOS SUITE T-068: ${passed} SUPERADAS | ${failed} FALLIDAS`);
console.log('================================================================\n');
if (failed > 0) process.exitCode = 1;
