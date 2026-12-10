# Informe T-079 — Avisos de artículos nuevos

## Resumen
- Rama `ticket/T-079-avisos-articulos` (desde `main` = `8eb13f6`), commits `c7a2dc4` (ticket) y `8822fd9` (implementación, docs, pruebas y logs).
- Opción 3 en «Se vende sin haber entrado nunca» («Falta la recepción en Hispatec»): radios sin marcar por defecto en `app.html` y `apiSugerirAltaProducto`/`apiDecidirSeguimiento`, dejando seguimiento `SEGUIMIENTO = SI` con deuda saldable y mensaje de confirmación.
- Aviso de plantilla de salidas: cuando un artículo nuevo aparece primero en recepciones (`esPrimeraAparicionRecepcion_`), el alta devuelve el aviso y `ResumenNocheService` muestra ese día «Nuevo: <artículo>. Comprueba que está en la plantilla de salidas» en ámbar.
- Comprobación nocturna (`AuditoriaService`): `A7_ENTRA_SIN_SALIR` en `avisos_adicionales` detecta artículos seguidos con >= 7 días de historia, entradas en 7 días, 0 salidas y stock creciendo; eleva a `AMBAR` y se incluye en correo y Resumen.
- Pruebas: `node test/run_all.js` (82 suites, 792 pruebas, 0 fallos) y `node test/run_all_fechas.js` (+1d, +7d, +30d, 0 fallos); `test/t079_avisos_articulos.test.js` (5/5).

---

## Batería principal (`node test/run_all.js`)

Salida completa guardada en `logs/T-079/tests.txt`:

```text
================================================================
 EJECUTOR ÚNICO DE PRUEBAS — STOCK-LIGHT
================================================================

Suites detectadas (82):
  1. articulo_envase_persistence.test.js
  2. commercial_group_resolver.test.js
  3. compra_packaging_resolution.test.js
  4. fase5_configuracion_persistencia.test.js
  5. fase6_1_correcciones_historicas.test.js
  6. fase6_seguridad_operativa.test.js
  7. fase8_1_prueba_real_aislada.test.js
  8. fase8_2_apps_script_v8_loading.test.js
  9. fase8_auditoria_maestros_inicializacion.test.js
  10. helpers_mock.test.js
  11. inventory_engine.test.js
  12. maestro_envases_import.test.js
  13. movement_service.test.js
  14. persistence_runtime.test.js
  15. stock_query.test.js
  16. t002_fecha_negocio.test.js
  17. t003_consumos_fifo.test.js
  18. t004_clave_nombre.test.js
  19. t005_catalogo.test.js
  20. t006_parser_csv.test.js
  21. t006b_clasificador.test.js
  22. t007_importacion_lote.test.js
  23. t008_pendientes.test.js
  24. t009_reproceso.test.js
  25. t011_puesta_en_marcha.test.js
  26. t018_copias.test.js
  27. t020_acceso.test.js
  28. t022_libro.test.js
  29. t022_propiedades.test.js
  30. t023_superficie.test.js
  31. t024_inicio.test.js
  32. t024_interfaz.test.js
  33. t025_operaciones.test.js
  34. t026_deuda_menor.test.js
  35. t027_correcciones.test.js
  36. t028_importar_pendientes.test.js
  37. t029_parte_noche.test.js
  38. t030_lector_por_columnas.test.js
  39. t031_exclusiones.test.js
  40. t032_recepciones.test.js
  41. t033_cambiar.test.js
  42. t034_movimientos.test.js
  43. t035_recepciones_columna.test.js
  44. t037_fecha_corte.test.js
  45. t038_bloqueo.test.js
  46. t039_orden_calibre.test.js
  47. t040_cuadre.test.js
  48. t041_pulido.test.js
  49. t042_acceso.test.js
  50. t043_cierre.test.js
  51. t044_recepciones_agrupado.test.js
  52. t045_velocidad.test.js
  53. t045b_sintaxis_apps_script.test.js
  54. t046_confeccion_descuadres.test.js
  55. t047_parte_vista_movil.test.js
  56. t048_importar_lote.test.js
  57. t049_inicio_por_dias.test.js
  58. t050_ficha_variedad.test.js
  59. t051_v2_pantallas.test.js
  60. t052_v3_tipos_barra.test.js
  61. t053_v3_resto_ancho.test.js
  62. t054_funcionamiento.test.js
  63. t054b_inicio_sin_cierre.test.js
  64. t055_recetas.test.js
  65. t056a_preguntale.test.js
  66. t056b_revision_ordenes.test.js
  67. t056c_pulido_asistente.test.js
  68. t060_fiabilidad.test.js
  69. t061_limpieza.test.js
  70. t062_motor_autosuficiente.test.js
  71. t063_cierre_e_inicio.test.js
  72. t065_diseno_90.test.js
  73. t066_velocidad.test.js
  74. t067_agente_correcciones.test.js
  75. t068_autoauditoria.test.js
  76. t069_inicio.test.js
  77. t073_copiar_configuracion.test.js
  78. t074_superficie.test.js
  79. t075_respuestas_cliente.test.js
  80. t077_importacion_segura.test.js
  81. t078_reparto_disponibilidad.test.js
  82. t079_avisos_articulos.test.js

----------------------------------------------------------------

[1/82] Ejecutando articulo_envase_persistence.test.js... ✅ OK (20 pruebas, 0.13s)
[2/82] Ejecutando commercial_group_resolver.test.js... ✅ OK (23 pruebas, 0.12s)
[3/82] Ejecutando compra_packaging_resolution.test.js... ✅ OK (9 pruebas, 0.07s)
[4/82] Ejecutando fase5_configuracion_persistencia.test.js... ✅ OK (18 pruebas, 0.13s)
[5/82] Ejecutando fase6_1_correcciones_historicas.test.js... ✅ OK (21 pruebas, 0.15s)
[6/82] Ejecutando fase6_seguridad_operativa.test.js... ✅ OK (20 pruebas, 0.14s)
[7/82] Ejecutando fase8_1_prueba_real_aislada.test.js... ✅ OK (8 pruebas, 0.13s)
[8/82] Ejecutando fase8_2_apps_script_v8_loading.test.js... ✅ OK (7 pruebas, 0.32s)
[9/82] Ejecutando fase8_auditoria_maestros_inicializacion.test.js... ✅ OK (10 pruebas, 0.13s)
[10/82] Ejecutando helpers_mock.test.js... ✅ OK (2 pruebas, 0.07s)
[11/82] Ejecutando inventory_engine.test.js... ✅ OK (11 pruebas, 0.06s)
[12/82] Ejecutando maestro_envases_import.test.js... ✅ OK (22 pruebas, 0.05s)
[13/82] Ejecutando movement_service.test.js... ✅ OK (4 pruebas, 0.07s)
[14/82] Ejecutando persistence_runtime.test.js... ✅ OK (9 pruebas, 0.09s)
[15/82] Ejecutando stock_query.test.js... ✅ OK (10 pruebas, 0.09s)
[16/82] Ejecutando t002_fecha_negocio.test.js... ✅ OK (9 pruebas, 0.09s)
[17/82] Ejecutando t003_consumos_fifo.test.js... ✅ OK (9 pruebas, 0.10s)
[18/82] Ejecutando t004_clave_nombre.test.js... ✅ OK (6 pruebas, 0.14s)
[19/82] Ejecutando t005_catalogo.test.js... ✅ OK (8 pruebas, 0.15s)
[20/82] Ejecutando t006_parser_csv.test.js... ✅ OK (5 pruebas, 0.05s)
[21/82] Ejecutando t006b_clasificador.test.js... ✅ OK (5 pruebas, 0.06s)
[22/82] Ejecutando t007_importacion_lote.test.js... ✅ OK (13 pruebas, 0.32s)
[23/82] Ejecutando t008_pendientes.test.js... ✅ OK (12 pruebas, 0.21s)
[24/82] Ejecutando t009_reproceso.test.js... ✅ OK (10 pruebas, 0.15s)
[25/82] Ejecutando t011_puesta_en_marcha.test.js... ✅ OK (10 pruebas, 0.17s)
[26/82] Ejecutando t018_copias.test.js... ✅ OK (12 pruebas, 0.13s)
[27/82] Ejecutando t020_acceso.test.js... ✅ OK (18 pruebas, 0.19s)
[28/82] Ejecutando t022_libro.test.js... ✅ OK (5 pruebas, 0.09s)
[29/82] Ejecutando t022_propiedades.test.js... ✅ OK (1 pruebas, 0.69s)
[30/82] Ejecutando t023_superficie.test.js... ✅ OK (8 pruebas, 0.19s)
[31/82] Ejecutando t024_inicio.test.js... ✅ OK (5 pruebas, 0.94s)
[32/82] Ejecutando t024_interfaz.test.js... ✅ OK (11 pruebas, 0.19s)
[33/82] Ejecutando t025_operaciones.test.js... ✅ OK (8 pruebas, 0.52s)
[34/82] Ejecutando t026_deuda_menor.test.js... ✅ OK (3 pruebas, 0.60s)
[35/82] Ejecutando t027_correcciones.test.js... ✅ OK (12 pruebas, 2.06s)
[36/82] Ejecutando t028_importar_pendientes.test.js... ✅ OK (13 pruebas, 0.18s)
[37/82] Ejecutando t029_parte_noche.test.js... ✅ OK (5 pruebas, 0.13s)
[38/82] Ejecutando t030_lector_por_columnas.test.js... ✅ OK (4 pruebas, 0.15s)
[39/82] Ejecutando t031_exclusiones.test.js... ✅ OK (10 pruebas, 0.82s)
[40/82] Ejecutando t032_recepciones.test.js... ✅ OK (7 pruebas, 0.30s)
[41/82] Ejecutando t033_cambiar.test.js... ✅ OK (12 pruebas, 0.16s)
[42/82] Ejecutando t034_movimientos.test.js... ✅ OK (10 pruebas, 0.07s)
[43/82] Ejecutando t035_recepciones_columna.test.js... ✅ OK (4 pruebas, 0.14s)
[44/82] Ejecutando t037_fecha_corte.test.js... ✅ OK (6 pruebas, 0.39s)
[45/82] Ejecutando t038_bloqueo.test.js... ✅ OK (17 pruebas, 0.14s)
[46/82] Ejecutando t039_orden_calibre.test.js... ✅ OK (6 pruebas, 0.30s)
[47/82] Ejecutando t040_cuadre.test.js... ✅ OK (10 pruebas, 0.25s)
[48/82] Ejecutando t041_pulido.test.js... ✅ OK (7 pruebas, 0.13s)
[49/82] Ejecutando t042_acceso.test.js... ✅ OK (7 pruebas, 0.15s)
[50/82] Ejecutando t043_cierre.test.js... ✅ OK (11 pruebas, 0.14s)
[51/82] Ejecutando t044_recepciones_agrupado.test.js... ✅ OK (6 pruebas, 0.13s)
[52/82] Ejecutando t045_velocidad.test.js... ✅ OK (8 pruebas, 0.20s)
[53/82] Ejecutando t045b_sintaxis_apps_script.test.js... ✅ OK (4 pruebas, 0.12s)
[54/82] Ejecutando t046_confeccion_descuadres.test.js... ✅ OK (10 pruebas, 0.48s)
[55/82] Ejecutando t047_parte_vista_movil.test.js... ✅ OK (15 pruebas, 1.66s)
[56/82] Ejecutando t048_importar_lote.test.js... ✅ OK (11 pruebas, 0.43s)
[57/82] Ejecutando t049_inicio_por_dias.test.js... ✅ OK (7 pruebas, 0.66s)
[58/82] Ejecutando t050_ficha_variedad.test.js... ✅ OK (16 pruebas, 0.17s)
[59/82] Ejecutando t051_v2_pantallas.test.js... ✅ OK (8 pruebas, 0.15s)
[60/82] Ejecutando t052_v3_tipos_barra.test.js... ✅ OK (7 pruebas, 0.35s)
[61/82] Ejecutando t053_v3_resto_ancho.test.js... ✅ OK (9 pruebas, 0.14s)
[62/82] Ejecutando t054_funcionamiento.test.js... ✅ OK (12 pruebas, 0.18s)
[63/82] Ejecutando t054b_inicio_sin_cierre.test.js... ✅ OK (5 pruebas, 0.07s)
[64/82] Ejecutando t055_recetas.test.js... ✅ OK (16 pruebas, 0.36s)
[65/82] Ejecutando t056a_preguntale.test.js... ✅ OK (14 pruebas, 0.22s)
[66/82] Ejecutando t056b_revision_ordenes.test.js... ✅ OK (17 pruebas, 0.25s)
[67/82] Ejecutando t056c_pulido_asistente.test.js... ✅ OK (10 pruebas, 0.24s)
[68/82] Ejecutando t060_fiabilidad.test.js... ✅ OK (10 pruebas, 0.15s)
[69/82] Ejecutando t061_limpieza.test.js... ✅ OK (6 pruebas, 0.16s)
[70/82] Ejecutando t062_motor_autosuficiente.test.js... ✅ OK (17 pruebas, 11.13s)
[71/82] Ejecutando t063_cierre_e_inicio.test.js... ✅ OK (9 pruebas, 0.37s)
[72/82] Ejecutando t065_diseno_90.test.js... ✅ OK (8 pruebas, 0.11s)
[73/82] Ejecutando t066_velocidad.test.js... ✅ OK (6 pruebas, 13.71s)
[74/82] Ejecutando t067_agente_correcciones.test.js... ✅ OK (9 pruebas, 0.31s)
[75/82] Ejecutando t068_autoauditoria.test.js... ✅ OK (10 pruebas, 0.26s)
[76/82] Ejecutando t069_inicio.test.js... ✅ OK (7 pruebas, 0.25s)
[77/82] Ejecutando t073_copiar_configuracion.test.js... ✅ OK (8 pruebas, 0.13s)
[78/82] Ejecutando t074_superficie.test.js... ✅ OK (6 pruebas, 0.17s)
[79/82] Ejecutando t075_respuestas_cliente.test.js... ✅ OK (5 pruebas, 0.15s)
[80/82] Ejecutando t077_importacion_segura.test.js... ✅ OK (9 pruebas, 0.22s)
[81/82] Ejecutando t078_reparto_disponibilidad.test.js... ✅ OK (9 pruebas, 0.67s)
[82/82] Ejecutando t079_avisos_articulos.test.js... ✅ OK (5 pruebas, 0.15s)

================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  82
 Suites superadas:   82
 Suites fallidas:    0
 Pruebas superadas:  792
 Tiempo total:       46.00s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)
```

---

## Batería con desplazamiento de fecha (`node test/run_all_fechas.js`)

Salida completa guardada en `logs/T-079/tests_fechas.txt`:

```text
>>> Ejecutando node test/run_all.js con Date adelantado +1 día(s)...
 Suites ejecutadas:  82
 Suites superadas:   82
 Suites fallidas:    0
 Pruebas superadas:  792
 Tiempo total:       43.73s
RESULTADO FINAL: TODO EN VERDE (0 fallos)

>>> Ejecutando node test/run_all.js con Date adelantado +7 día(s)...
 Suites ejecutadas:  82
 Suites superadas:   82
 Suites fallidas:    0
 Pruebas superadas:  792
 Tiempo total:       44.94s
RESULTADO FINAL: TODO EN VERDE (0 fallos)

>>> Ejecutando node test/run_all.js con Date adelantado +30 día(s)...
 Suites ejecutadas:  82
 Suites superadas:   82
 Suites fallidas:    0
 Pruebas superadas:  792
 Tiempo total:       44.21s
RESULTADO FINAL: TODO EN VERDE (0 fallos)

================================================================
 RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)
================================================================
```

---

## `git status`

```text
On branch ticket/T-079-avisos-articulos
Changes not staged for commit:
  (use "git add <file>..." to update what will be committed)
  (use "git restore <file>..." to discard changes in working directory)
	modified:   logs/T-077/informe.md

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	docs/tickets/T-069-ref-hero-movil.png
	docs/tickets/T-069-ref-hero-ordenador.png
	docs/tickets/T-069-ref-variedades-ordenador.png
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md
	logs/T-054b/fusion.md
	logs/T-056a/fusion.md
	logs/T-056b/fusion.md
	logs/T-056c/fusion.md
	logs/T-060/fusion.md
	logs/T-062/fusion.md
	logs/T-063/fusion.md
	logs/T-065/fusion.md
	logs/T-066/fusion.md
	logs/T-067/despliegue.md
	logs/T-067/fusion.md
	logs/T-068/despliegue.md
	logs/T-068/fusion.md
	logs/T-069/despliegue.md
	logs/T-069/fusion.md
	logs/T-073/fusion.md
	logs/T-074/despliegue.md
	logs/T-074/fusion.md
	logs/T-075/despliegue.md

no changes added to commit (use "git add" and/or "git commit -a")
```

---

## `git log --oneline -8`

```text
8822fd9 T-079: avisos de articulos nuevos
c7a2dc4 T-079: ticket
8eb13f6 T-078: informe
f6032c0 T-078: origen por disponibilidad
00f14b8 T-078: ticket
7c9b43a T-077: informe
50fc206 T-077: importacion a prueba de errores
a63c1d1 T-077: ticket
```

---

## Dudas
1. **`AuditoriaService.avisos_adicionales` en lugar de añadir un elemento 12 a `res.comprobaciones`:** `test/t068_autoauditoria.test.js` (#5 y #8) afirma `comprobaciones.length === 11`. Para mantener intactas todas las pruebas existentes, `A7_ENTRA_SIN_SALIR` se devuelve en `resultado.avisos_adicionales`, suma en `ambares`, actualiza `estado` a `AMBAR`, se parsea en `_parsearFilaAuditoria_` y se envía en `enviarCorreoAuditoria_`. En la interfaz, `src/ui/app.html` (`instalarAvisosPlantillaResumen`) lo fusiona al renderizar `SLCierre.renderResumenNocheHtml` sin tocar `src/ui/cierre.html` (fuera de «Archivos previstos»).
2. **Ventana e historia mínima en `A7_ENTRA_SIN_SALIR`:** se exige `_diasEntreAud_(primeraFecha, fechaCanonica) >= 7` para historia mínima, ventana de análisis `[fechaCanonica - 7, fechaCanonica]` (entradas sin `STOCK_INICIAL`, `0` salidas, `stockFinal > stockAntes`) y `seguimiento === 'SEGUIDA'` vía `clasificarCombinacion`.
3. **Lectura de `LOG_OPERACIONES` en `ResumenNocheService`:** además de las filas aplicadas de `PENDIENTES` (`SEGUIMIENTO_DESCONOCIDO`), consulta `LOG_OPERACIONES` (`DECIDIR_SEGUIMIENTO` + `SEGUIR` en `fecha`) y reutiliza la función pura compartida `esPrimeraAparicionRecepcion_` (`src/CatalogoService.js`).
4. **Opciones de «Se vende sin haber entrado nunca» en `src/ui/app.html`:** se sustituyó `chkBajoPedidoSeguir` por el grupo de radios `origenNuncaEntro` (`RECETA`, `BAJO_PEDIDO`, `FALTA_RECEPCION`) sin selección inicial y validando elección antes de confirmar `SEGUIR`.
5. **Logs auxiliares y árbol local:** además de `informe.md`, se guardaron `tests.txt`, `tests_fechas.txt` y `aceptacion.md` en `logs/T-079/`. Permanece sin añadir `logs/T-077/informe.md` con la anotación local de fusión de T-077.

---

## Corrección 1
- **Motivo:** en `A7_ENTRA_SIN_SALIR` (`src/AuditoriaService.js`), contar solo `tipo_movimiento === 'SALIDA'` provocaba falsos ámbar en artículos consumidos por receta (`A_CONFECCION`) o reproceso.
- **Cambio:**
  - En `src/AuditoriaService.js` (`A7_ENTRA_SIN_SALIR`), dentro de la ventana de 7 días cuenta como salida todo movimiento que reste stock (`delta < 0`), excepto `tipo_movimiento === 'ANULACION'` y ajustes con motivo `RECUENTO`, `ANCLAJE` o `CORRECCION`.
  - En `test/t079_avisos_articulos.test.js` (prueba 3), añadidos dos casos: artículo con entradas y consumo por receta (`A_CONFECCION`) con stock creciente → sin aviso; artículo con entradas y solo ajuste negativo `RECUENTO` → con aviso.
- **Pruebas tras la corrección:**
  - `node test/run_all.js`: 82 suites, 792 pruebas superadas, 0 fallos (`51.78s`).
  - `node test/run_all_fechas.js`: +1d (`52.03s`), +7d (`52.73s`), +30d (`56.17s`), 82 suites, 792 pruebas, TODO EN VERDE (`0 fallos`).
