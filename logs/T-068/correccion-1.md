# T-068 — Informe de Corrección 1

## Cambio aplicado
- **`A3_AJUSTES_REPETIDOS` (`src/AuditoriaService.js`)**: ahora solo cuenta ajustes hechos por una persona (`origen_dato === 'MANUAL'` o vacío `''` en movimientos antiguos) y excluye explícitamente `PENDIENTE_ORIGEN`, `SALDO_DEUDA`, `A_CONFECCION`, `CONFECCION`, `REPROCESO` y `STOCK_INICIAL`.
- **Prueba añadida (`test/t068_autoauditoria.test.js`, prueba 3b)**: verifica que 3 deudas `PENDIENTE_ORIGEN` (`origen_dato: 'CSV'`) en 3 días + 1 `SALDO_DEUDA` + 1 ajuste `RECUENTO` manual dejan `A3_AJUSTES_REPETIDOS` en `OK`, y que al sumar 2 ajustes manuales más (3 en total en 7 días) pasa a `FALLO`.

## Pruebas
- `node test/run_all.js`: **76 suites / 750 pruebas superadas, 0 fallos** (salida UTF-8 en `logs/T-068/tests.txt`).

## Dudas
- Ninguna.
