/**
 * STOCK-LIGHT — Ejecución de toda la suite con el reloj adelantado +1, +7 y +30 días (T-074).
 *
 * Garantiza que ninguna suite depende de la fecha real del sistema.
 * Uso: node test/run_all_fechas.js
 */

const path = require('path');
const { spawnSync } = require('child_process');

const ROOT_DIR = path.resolve(__dirname, '..');
const DESPLAZAMIENTOS = [1, 7, 30];

console.log('================================================================');
console.log(' T-074 — EJECUCIÓN DE PRUEBAS CON DESPLAZAMIENTO DE FECHA');
console.log('================================================================\n');

for (const dias of DESPLAZAMIENTOS) {
  console.log(`\n>>> Ejecutando node test/run_all.js con Date adelantado +${dias} día(s)...\n`);
  const prevNodeOpts = process.env.NODE_OPTIONS ? `${process.env.NODE_OPTIONS} ` : '';
  const env = Object.assign({}, process.env, {
    SL_DATE_OFFSET_DAYS: String(dias),
    NODE_OPTIONS: `${prevNodeOpts}--require ./test/helpers/fake_date_preload.js`
  });

  const res = spawnSync(process.execPath, [path.join('test', 'run_all.js')], {
    cwd: ROOT_DIR,
    env,
    stdio: 'inherit'
  });

  if (res.status !== 0) {
    console.error(`\n❌ FALLO con Date adelantado +${dias} día(s) (código ${res.status}).`);
    process.exit(res.status || 1);
  }
}

console.log('\n================================================================');
console.log(' RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)');
console.log('================================================================\n');
