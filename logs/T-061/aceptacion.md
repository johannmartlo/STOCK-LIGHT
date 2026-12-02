# T-061 — Comprobación de aceptación

1. **Reintento FIJO con `LINEA`:** `test/t061_limpieza.test.js`, prueba 1. Se crean dos pendientes del mismo albarán y destino, entra el origen, se reintentan; ambas observaciones tienen su número de línea y `DescuadreService` no vuelve a proponer la confección.
2. **IMPORTACIONES:** prueba 2. `_persistir` escribe usando cabeceras reordenadas y se verifican `replaceTable`/`appendRecords`. La reparación detecta una fila ficticia, la simulación no escribe y `{ simular: false }` corrige solo `IMPORTACIONES`; además se comprueban ADMIN y bloqueo.
3. **Origen exacto de receta:** prueba 3. Con `TOMATE ROSA I`, `TOMATE ROSA I M` y `TOMATE ROSA II`, el origen sin envase solo devuelve el artículo exacto normalizado.
4. **Opciones de infraestructura:** prueba 4. Opciones JSON planas se descartan y los parámetros operativos se conservan; una escritura de `apiRegistrarAjustePartida` por `apiLlamar` produce el mismo delta con y sin los campos inyectados. Revisión estática comprueba la cobertura de `PERMISOS_API` por la frontera común.
5. **Buscador general:** prueba 5 y regresión T-050. `moresco gg` y `gg moresco` devuelven GG, `moresco g` devuelve G; las partidas siguen distinguiendo calibres y cliente/documento aceptan fragmentos.
6. **Progreso del asistente:** prueba 6. El usuario A ve su progreso y el usuario B recibe `sin_datos` al consultar el mismo id, incluso mediante `apiProgresoAgente`.

**Aceptación general:** `node test/run_all.js`; 68 suites, 674 pruebas superadas, 0 fallidas. Salida completa en `logs/T-061/tests.txt`.

**No se ejecutó la reparación sobre DEV.** Se probó únicamente con filas ficticias; la reparación real queda para el director técnico, como ordena el ticket.
