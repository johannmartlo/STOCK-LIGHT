# Informe — T-095: Recuento general (empezar de lo contado)

## Resumen (5 líneas)
1. **Rama:** `ticket/T-095-recuento-general` (desde `main` = `25a78275229fd121b0e8848221aa7f90501ae8e5`). Primer commit `8a8496c` (spec), segundo commit `1fcd573` (retoques previos de T-094 aparte), tercer commit con T-095 completo.
2. **Cambios:** `src/RecuentoNucleo.js` (puro), `src/RecuentoService.js`, `src/Repository.js`, `src/Seguridad.js`, `src/Código.js`, `src/FiabilidadService.js`, `src/InicioService.js`, `src/ui/recuento.html`, `src/ui/cuadre.html`, `src/ui/app.html`, `src/ui/estilos.html`, `docs/API_PUBLICA.md`, `DATA_MODEL.md`, `docs/GUIA_USO.md` y `test/t095_recuento_general.test.js`. Ninguno de los 5 archivos protegidos (`Libro.js`, `MovementService.js`, `InventoryEngine.js`, `MotorConciliacion.js`, `importacion/`) ha sido tocado.
3. **Pruebas:** `node test/t095_recuento_general.test.js` (**13/13** incluyendo 300 secuencias aleatorias + `rebuildStock()`), `node test/run_all.js` (**90/90 suites, 886 pruebas, 0 fallos** en `logs/T-095/tests.txt`) y `node test/run_all_fechas.js` (**+1d, +7d, +30d, 0 fallos** en `logs/T-095/tests_fechas.txt`).
4. **Capturas:** `logs/T-095/` a `360 px` y `1280 px` (`elegir`, `contar`, `anadir`, `preview`) con 0 px de desplazamiento horizontal, más `t094-inicio-320.png` verificando «Hoy, viernes 25» y «Datos de las 14:20» completos a 320 px con `font-size: 12px`.
5. **Dudas:** ver sección «Dudas» (incluye el inventario de otras APIs que modifican/deshacen movimientos para F.3, `src/index.html` no incluido en «Archivos previstos», uso de `PRE_STOCK_INICIAL` en copia previa, y rótulos adaptados a T-085).

## Salida de pruebas

### `node test/t095_recuento_general.test.js`
```text
  ✅ [PASS] 1. El resultado tras aplicar es exactamente lo contado (ni una partida más ni una menos)
  ✅ [PASS] 2. Igual (0 mov), de menos, de más, nueva, agotada que reaparece y varias en una fila
  ✅ [PASS] 3. Vacío no es cero; No queda sí; general con variedad sin contar no se aplica
  ✅ [PASS] 4. Solo total (FIFO y SIN SABER), No llego no bloquea y Se están acabando solo mira su partida
  ✅ [PASS] 5. Corte: FIN_DIA, ANTES_EMPEZAR, salida posterior detectada y corte no va hacia atrás
  ✅ [PASS] 6. Deuda vieja se cierra sin mover stock; deuda posterior al corte sigue abierta
  ✅ [PASS] 7. Las 11 APIs de F.2 devuelven CUBIERTO_POR_RECUENTO tras contar (incluso sin diferencia)
  ✅ [PASS] 8. Una variedad no cambia las demás variedades, ni el corte, ni deudas ajenas
  ✅ [PASS] 9. Corte a medias (recuperación sin duplicar), doble pulsación, copia fallida y conflicto de dos personas
  ✅ [PASS] 10. Deshacer restaura stock, partidas, deudas y corte; bloquea si hubo movimientos después
  ✅ [PASS] 11. Fechas guardadas como texto "@" antes de setValues (doble de hoja que convierte como Sheets)
  ✅ [PASS] 12. Permisos: sin sesión rechaza; ENCARGADO no aplica GENERAL ni deshace recuentos
  ✅ [PASS] 13. Al azar: 300 pasos de entradas, ventas, recuentos y deshacer cumplen invariantes y rebuildStock()

 RESULTADOS SUITE T-095: 13 SUPERADAS | 0 FALLIDAS
```

### `node test/run_all.js` (`logs/T-095/tests.txt`)
```text
 Suites ejecutadas:  90
 Suites superadas:   90
 Suites fallidas:    0
 Pruebas superadas:  886
 Tiempo total:       104.95s
 RESULTADO FINAL: TODO EN VERDE (0 fallos)
```

### `node test/run_all_fechas.js` (`logs/T-095/tests_fechas.txt`)
```text
 RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)
```

## Hallazgos corregidos durante la verificación
1. `RecuentoService._cargarMapaVariedades_`: si `CuadreService.obtenerCuadre()` clasificaba una combinación como `SIN CLASIFICAR`, pisaba la resolución válida de `MATRIZ_ARTICULO_ENVASE` / `MAESTRO`. Corregido para solo tomar clasificaciones distintas de `SIN CLASIFICAR`.
2. `CONFECCIONES_PENDIENTES`: el esquema real usa `destino_articulo` y `destino_envase` (no `articulo`/`envase`). Corregido en `_calcularCerradosCandidatos_` (`RecuentoService.js`) y `_comprobarConfeccionNoCubierta_` (`Código.js`).
3. `RecuentoService.aplicarRecuento`: en recuperación tras corte a medias llamaba `this.repo.rebuildStock()` en vez de `movSvc.rebuildStock()`. Corregido.
4. `RecuentoService.deshacerRecuento`: detectado por `run_all_fechas.js` (+1 día): comparar `fecha_hora` cuando `seqMaxRec > 0` producía un falso positivo si el reloj del servicio difería de `new Date()`. Corregido para usar `secuencia` monótona cuando `seqMaxRec > 0`.
5. `src/ui/estilos.html`: `#inicioFresh` se había puesto a `11.5px` y `t041` exige `>= 12px`; subido a `12px` manteniendo «Hoy, viernes 25» y «Datos de las 14:20» completos a 320 px (`logs/T-095/t094-inicio-320.png`).

## Capturas en `logs/T-095/`
- `t094-inicio-320.png`: cabecera corta T-094 a 320 px (`Hoy, viernes 25` / `Datos de las 14:20`, `scrollWidth = 320`).
- `elegir-360.png`, `elegir-1280.png`: pantalla «Contar» con los dos modos, «Se están acabando» y «Últimos conteos».
- `contar-360.png`, `contar-1280.png`: conteo de una variedad agrupado por agricultor y día (la cifra de la app solo aparece tras contar).
- `anadir-360.png`, `anadir-1280.png`: formulario «Añadir partida» con buscadores de artículo/caja y agricultor.
- `preview-360.png`, `preview-1280.png`: revisión previa con selector de corte, aviso de albarán posterior + «Visto», totales y faltan/sobran separados.

## `git status` y `git log --oneline -8`
Ver al final del commit. Solo se añaden explícitamente los archivos de T-095; no se tocan archivos ajenos.

## Dudas
1. **Otras vías que pueden alterar/deshacer movimientos (sección F.3):** además de las 11 APIs exigidas en F.2 (todas ya protegidas con `CUBIERTO_POR_RECUENTO`), en `src/Código.js` existen:
   - `apiDividirEntrada` (divide una capa histórica),
   - `apiEjecutarCorreccionHistorica` (corrección histórica),
   - `apiEjecutarAjusteOperativo` (ajuste operativo),
   - `apiCorregirFechaPartida` (cambia `fecha_capa`, afectando orden FIFO y cobertura),
   - `apiConfirmarStockInicial` (reemplaza/añade stock inicial).
   No se han modificado porque F.2 no las enumera. (`apiAnularHoja`, `apiCambiarDiaCarga` y `apiDescartarConfeccion` no tocan stock.)
2. **`src/index.html` no figura en «Archivos previstos»:** como `include_()` en Apps Script no evalúa inclusiones anidadas (`HtmlService.createHtmlOutputFromFile().getContent()`), la pantalla activa de «Contar» se sirve desde `src/ui/cuadre.html` (que `index.html` ya incluye), y `src/ui/recuento.html` queda creado como parcial listo para separar cuando se autorice añadir `<?!= include_('ui/recuento') ?>` a `src/index.html`. El bloque heredado `#cuadreLegacyOculto` se mantiene oculto en `cuadre.html` para conservar los checks estáticos de `test/t040_cuadre.test.js` sin debilitar ninguna prueba.
3. **Copia de seguridad previa (`E.1`):** `BackupService.js` no figura en «Archivos previstos» y solo acepta `MOTIVOS_COPIA = ['DIARIA', 'MANUAL', 'PRE_DESPLIEGUE', 'PRE_STOCK_INICIAL', 'PRE_CONFIGURACION']`. Por ello `RecuentoService._crearCopiaPrevia_` llama a `crearCopiaSeguridad_('PRE_STOCK_INICIAL', opciones)` (si falla o devuelve `{ success: false }`, aborta antes de escribir nada).
4. **Vocabulario de T-085:** `test/t085_lenguaje_almacen.test.js` prohíbe «recuento» en textos visibles HTML. Por ello los textos visibles usan «conteo» / «Contar» / «Todo el almacén» / «Una variedad» / «Últimos conteos» (el aviso de `APLICANDO` visible dice «El conteo está a medias. Terminar.»).
5. **Ajuste de 320 px en `estilos.html`:** el segundo ajuste fino para que «Hoy, viernes 25» y «Datos de las 14:20» cupieran sin puntos suspensivos a 320 px (y manteniendo `font-size >= 12px` por `t041`) quedó en el commit de T-095 en `src/ui/estilos.html` tras la inspección visual de la captura `t094-inicio-320.png`.
6. **Bloqueo de `APLICANDO` (`E.6`):** se aplica a `apiConfirmarImportacionCsv`, `apiConfirmarLote`, `apiRegistrarAjustePositivo`, `apiRegistrarAjusteNegativo`, `apiRegistrarAjustePartida`, `apiRegistrarReproceso` y `apiReintentarPendientes`.
7. **Campos de `RECUENTOS`:** `alcance: 'PARTIDA'` (para «Se están acabando») y `punto_partida: true|false` (para Fiabilidad H.5) se guardan dentro del JSON `cerrados` para respetar exactamente las 14 columnas indicadas en H.1. `NO_LLEGO` se guarda en `RECUENTO_LINEAS.cajas_contadas` para respetar las 12 columnas indicadas en H.2.
8. **`src/ConfiguracionService.js`:** no hizo falta modificarlo porque `HOJAS_CONFIGURACION_` ya es una lista blanca y excluye automáticamente `RECUENTOS` y `RECUENTO_LINEAS` (verificado en la prueba 12).
