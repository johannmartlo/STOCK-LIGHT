# T-074 — Comprobación de criterios de aceptación

| # | Criterio de aceptación | Cómo se ha comprobado | Estado |
| :--- | :--- | :--- | :--- |
| 1 | Prueba estática de superficie pasa, y falla si se añade una función global nueva con `PropertiesService` sin guarda (caso negativo). | Pruebas 1 y 2 de `test/t074_superficie.test.js`: valida las 4 reglas en todo `src/**/*.js` (0 violaciones) y verifica que `leerSecretoSinSesion` con `PropertiesService` sin guarda falla el análisis. | Cumplido |
| 2 | `node test/run_all.js` con 0 fallos con fecha real, y `node test/run_all_fechas.js` (+1, +7 y +30 días) con 0 fallos. | Salidas guardadas en `logs/T-074/tests.txt` y `logs/T-074/fechas.txt`: **78 suites / 764 pruebas superadas, 0 fallos** tanto con fecha real como adelantando `Date` +1, +7 y +30 días. | Cumplido |
| 3 | Ninguna prueba existente se debilita. | No se modificaron aserciones de pruebas existentes; las 3 suites que fallaban en `15e8484` el 08/12 (`t055`, `t068`, `t069`) pasan tras corregir `MovementService.registrarAjuste` (`fecha_negocio`) y `FichaVariedadService` (`options.clock`), además de propagar `this.reloj` en `ImportacionService`. | Cumplido |
| 4 | El disparador `copiaDiariaProgramada` sigue funcionando sin reinstalarlo (prueba con `ScriptApp` y `Session` simulados). | Prueba 3 de `test/t074_superficie.test.js`: instala disparador con `ScriptApp` (`copiaDiariaProgramada`), ejecuta con `Session` sin usuario activo (`''`) y como propietario (ambos crean copia), y verifica que otro usuario logueado lanza error sin crear copia. | Cumplido |
