# T-061 — Comprobación de aceptación

1. **Reintento FIJO con `LINEA`:** `test/t061_limpieza.test.js`, prueba 1. Se crean dos pendientes del mismo albarán y destino, entra el origen, se reintentan; ambas observaciones tienen su número de línea y `DescuadreService` no vuelve a proponer la confección.
2. **IMPORTACIONES:** prueba 2. `_persistir` escribe usando cabeceras reordenadas y se verifican `replaceTable`/`appendRecords`. La reparación detecta una fila ficticia, la simulación no escribe y `{ simular: false }` corrige solo `IMPORTACIONES`; además se comprueban ADMIN y bloqueo.
3. **Origen exacto de receta:** prueba 3. Con `TOMATE ROSA I`, `TOMATE ROSA I M` y `TOMATE ROSA II`, el origen sin envase solo devuelve el artículo exacto normalizado.
4. **Opciones de infraestructura:** prueba 4. Opciones JSON planas se descartan y los parámetros operativos se conservan; `apiRegistrarAjustePartida`, `apiObtenerFiabilidad` y `apiExplicarDiferencia` por `apiLlamar` conservan su resultado con y sin los campos inyectados. Revisión estática comprueba la cobertura de `PERMISOS_API` por la frontera común.
5. **Buscador general:** prueba 5. `moresco gg` y `gg moresco` devuelven GG; `moresco g` devuelve solo G; `mor` usa prefijos y devuelve los calibres Moresco; `gg mor` devuelve GG. Cliente, proveedor y documento conservan la coincidencia parcial. `test/t050_ficha_variedad.test.js` está restaurada desde `origin/main` y `ops.buscar('MOR')` encuentra «Tomate Morado Ficticio».
6. **Progreso del asistente:** prueba 6. El usuario A ve su progreso y el usuario B recibe `sin_datos` al consultar el mismo id, incluso mediante `apiProgresoAgente`.

**Corrección 1:** rebase sobre `origin/main` (`38236bd`). Los cambios de T-060 en `Código.js`, `Seguridad.js` y `Repository.js` se conservaron; también se probó la sanitización de opciones en `apiObtenerFiabilidad` y `apiExplicarDiferencia` mediante `apiLlamar`. La herramienta de búsqueda del asistente mantiene palabras enteras.

**Aceptación general:** `node test/run_all.js`; 69 suites, 684 pruebas superadas, 0 fallidas. Salida completa en `logs/T-061/tests.txt`.

**No se ejecutó la reparación sobre DEV.** Se probó únicamente con filas ficticias; la reparación real queda para el director técnico, como ordena el ticket.
