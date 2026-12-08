/**
 * Preload para test/run_all_fechas.js (T-074):
 * Desplaza `new Date()` (sin argumentos) y `Date.now()` en `SL_DATE_OFFSET_DAYS` días
 * sin alterar `new Date(arg)` ni `Date.UTC` / `Date.parse`.
 */
const offsetDays = Number(process.env.SL_DATE_OFFSET_DAYS || 0);
if (Number.isFinite(offsetDays) && offsetDays !== 0) {
  const offsetMs = offsetDays * 86400000;
  const RealDate = global.Date;
  class ShiftedDate extends RealDate {
    constructor(...args) {
      if (args.length === 0) {
        super(RealDate.now() + offsetMs);
      } else {
        super(...args);
      }
    }

    static now() {
      return RealDate.now() + offsetMs;
    }
  }
  global.Date = ShiftedDate;
}
