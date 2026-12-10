# Aceptación T-078 — Origen por disponibilidad

Fecha: 2026-12-10
Rama: `ticket/T-078-origen-disponibilidad` (desde `main` = `7c9b43a`)
Suite principal: `node test/run_all.js` → 81/81 suites, 787 pruebas superadas, 0 fallidas (`logs/T-078/tests.txt`).
Suite fechas: `node test/run_all_fechas.js` → +1d, +7d, +30d TODO EN VERDE, 0 fallos (`logs/T-078/tests_fechas.txt`).

## Comprobación punto por punto (`test/t078_reparto_disponibilidad.test.js`)

1. **Cuatro ejemplos del punto 3.2 y equivalencia caja a caja**:
   - Verificado en prueba 1 (`test/t078_reparto_disponibilidad.test.js`): los cuatro casos (`300/100 → 150`, `300/100 → 250`, `140/130 → 60`, `100/100 → 5`) producen exactamente `GG 150`, `GG 225 / G 25`, `GG 35 / G 25` y `GG 3 / G 2`. Además, `_repartirPorDisponibilidadMotor_` (cálculo directo sin bucle por caja) coincide en 200 casos aleatorios de 2 a 5 orígenes con la simulación caja a caja, y la vista previa muestra el texto con el reparto y stock previo (`recetasAplicadas` y `RECETA:...` intactos).
2. **Stock propio del destino + reparto por disponibilidad del resto**:
   - Verificado en prueba 2: con 20 cajas de M y venta de 50, se gastan las 20 de M y las 30 faltantes se reparten por disponibilidad (`20 de GG y 10 de G` partiendo de `GG 140 y G 130`).
3. **FIFO respetado dentro de cada origen**:
   - Verificado en prueba 3: con dos partidas en cada origen (`GG` 40 antiguas + 100 nuevas; `G` 15 antiguas + 115 nuevas) y venta de 60 de M, se consumen 35 de la partida más antigua de `GG` y los 15 de la más antigua de `G` más 10 de la siguiente de `G`.
4. **Stock directo insuficiente con cascada**:
   - Verificado en prueba 4: con `GG 10`, `G 20`, `GGG 50` y receta `GG <- GGG`, una venta de 50 de M consume primero los stocks directos (`10 GG + 20 G`) y resuelve los 20 restantes por prioridad + cascada desde `GGG`.
5. **Regresión frente a `main`**:
   - Verificado en prueba 5: cargando `src/importacion/MotorConciliacion.js` de `main` (`7c9b43a`) en un sandbox VM y ejecutando las mismas ventas (con rendimiento 1,2, múltiples orígenes y stock propio), las recetas sin `reparto` y con `reparto: 'PRIORIDAD'` devuelven exactamente el mismo estado, movimientos, deudas y `recetasAplicadas` que `main`.
6. **Validaciones en `Recetas.js` y cabecera `reparto` en `Repository.js`**:
   - Verificado en prueba 6: `validarRecetaPura_` rechaza `DISPONIBILIDAD` con 1 origen, en modo `EQUIVALENTE`, con `origenes[].rendimiento` o con un valor distinto de `PRIORIDAD`/`DISPONIBILIDAD`, y `Repository` añade la columna `reparto` si la hoja `RECETAS` antigua solo tiene 11 cabeceras (tratando celdas vacías como `PRIORIDAD`).
7. **Saldar deudas con reparto `DISPONIBILIDAD`**:
   - Verificado en prueba 7: tras dejar una deuda de 60 de M y recibir `GG 140` y `G 130`, el saldado automático aplica el mismo reparto por disponibilidad (`35 GG y 25 G`), marca la deuda `SALDADA` y mantiene la consistencia.
8. **Invariantes con 20 semillas aleatorias**:
   - Verificado en prueba 8: en 20 semillas deterministas con modos `FIJO`/`PREGUNTAR`, rendimiento `1`/`1,2`, 3 orígenes y cascada opcional, se cumplen `comprobarConsistencia().consistente === true`, `SUM(CONSUMOS_FIFO por capa) === cajas_consumidas`, balance global de stock e idempotencia al reimportar el CSV.
9. **T-073 (`ConfiguracionService`), pantalla (`src/ui/app.html`) y baterías completas**:
   - Verificado en prueba 9: `ConfiguracionService` exporta e importa `reparto: 'DISPONIBILIDAD'` en `RECETAS`, y en `src/ui/app.html` el selector `#selRecetaReparto` («Elegir origen»: *Por orden* / *Por disponibilidad*) solo aparece con 2 o más orígenes y guarda `reparto`.
   - `node test/run_all.js`: 81 suites / 787 pruebas / 0 fallos.
   - `node test/run_all_fechas.js`: +1d, +7d, +30d / 0 fallos.
