# T-050 — Comprobación de aceptación

1. **Invariantes y 30 semillas:** `node test/t050_ficha_variedad.test.js` prueba sumas entre total, calibres, matriz, partidas y stock, saldos diarios y fecha mínima con fixtures inventados. La suite completa pasa.
2. **Umbral:** la prueba verifica el día límite, el día anterior y el cambio de `umbral_dias`.
3. **Procedencia:** la prueba verifica las etiquetas «Ajuste del cuadre» y «Cambio de caja» con movimientos inventados.
4. **Búsqueda:** prueba variedad, calibres, ausencia de coincidencias y búsqueda sin acentos/mayúsculas. Se mantiene la forma vacía heredada que exige T-025; el cliente interpreta `calibres` ausente como lista vacía.
5. **API y acceso:** la prueba comprueba rechazo sin sesión y acceso CONSULTA.
6. **Velocidad DEV:** no se midió: falta `.clasp.json` local; solo está el ejemplo con el identificador DEV de marcador. Se añadió `grupoFicha` opcional a `adminMedirVelocidad` para medir con el mismo método y caché caliente.
7. **Pantallas y capturas:** revisión visual con fixture inventado en viewport móvil y escritorio; el documento mide 360 px a 360 px de viewport. El PNG de compartir está en `compartir.png`. No se pudieron guardar en `logs/T-050` las capturas de ficha y búsqueda: el navegador bloqueó la navegación de exportación de imagen. Las capturas de las maquetas aún no se han recibido; no se abrió el HTML local ni se intentó otra vía.
8. **Apps Script y pruebas:** `node test/run_all.js`: 58 suites, 563 pruebas superadas, 0 fallos; la compatibilidad de sintaxis de Apps Script también pasa. No se tocaron motor, importación ni cuadre y no se cambiaron aserciones existentes.
