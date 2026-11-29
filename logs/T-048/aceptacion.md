# T-048 — Comprobación de aceptación

1. **Recepciones antes que ventas y simulación encadenada:** `test/t048_importar_lote.test.js` verifica que una venta soltada primero se previsualiza después de la recepción del lote y queda aplicada al confirmar.
2. **Mismo stock que la importación separada:** prueba de equivalencia compara los movimientos y stock final del lote contra recepciones y ventas confirmadas por separado.
3. **Repetición sin cambios:** se repite el lote, se comprueba `SIN_CAMBIOS` y se mantiene el número de movimientos.
4. **Hash cambiado:** se altera el hash y se comprueba que no se escriben movimientos.
5. **Archivo desconocido no bloquea el lote:** se muestra el motivo y el archivo reconocido restante puede confirmarse. CSV de stock inicial se identifica y se dirige a su pantalla específica.
6. **Acceso:** se comprueban las API nuevas en Seguridad como `ENCARGADO`, sin sesión y con rol CONSULTA.
7. **T-046 y T-049:** prueba y resumen conjunto verifican «Confeccionado para pedidos» y el aviso de albaranes con fecha de entrega.
8. **Invariantes:** 30 semillas deterministas comparan lotes de distinto orden/tamaño con la importación de referencia y comprueban consistencia de movimientos.
9. **Apps Script, aserciones y suite:** `t045b_sintaxis_apps_script.test.js` sigue pasando; no se modifican pruebas existentes. `tests.txt` registra `node test/run_all.js`: 57 suites, 553 pruebas, 0 fallos.

Pantalla: capturas del resumen conjunto con datos ficticios a 360 px y 1280 px en `importar-360.png` y `importar-1280.png`.
