# Informe T-077 — Importación a prueba de errores

## Resumen
- Rama `ticket/T-077-importacion-segura` (desde `main` = `36ccc52`), commit principal `50fc206`.
- A: `FALTA_EN_INFORME` en salidas subconjunto estricto multiconjunto con igual entidad usando `CorreccionService.extraerLineasActivasDocumento_`, sin pendientes/versiones ni cambios de stock, con aviso y contador `IMPORTACIONES.documentos_incompletos`.
- B y C: aviso por serie ante ventas ya importadas omitidas dentro del rango CSV (sin avisar por números nunca vistos), pendientes idempotentes `DESAPARECIDO_EN_ERP` con «Anular entrada» (`apiAnularEntradaDesaparecida`) o «Marcar revisado», aviso por recuento/anclaje previo en ventas nuevas y aviso no bloqueante en Cuadre (`aviso_ventas_hoy`).
- Pruebas: `node test/run_all.js` (80 suites, 778 pruebas, 0 fallos) y `node test/run_all_fechas.js` (+1d, +7d, +30d, 0 fallos), con `t077_importacion_segura.test.js` (9/9) y sin debilitar pruebas existentes.
- Dudas: 6 puntos detallados abajo (`src/Seguridad.js`, alcance de `FALTA_EN_INFORME` a `SALIDA`, sufijo `_` en `extraerLineasActivasDocumento_`, ampliación de `PendientesService`/`ImportacionLoteService`, compactación en `src/ui/app.html` y logs auxiliares).

---

## Batería principal (`node test/run_all.js`)

Salida completa guardada en `logs/T-077/tests.txt`:

```text
================================================================
 EJECUTOR ÚNICO DE PRUEBAS — STOCK-LIGHT
================================================================

Suites detectadas (80):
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

----------------------------------------------------------------

[1/80] Ejecutando articulo_envase_persistence.test.js... ✅ OK (20 pruebas, 0.13s)
[2/80] Ejecutando commercial_group_resolver.test.js... ✅ OK (23 pruebas, 0.12s)
[3/80] Ejecutando compra_packaging_resolution.test.js... ✅ OK (9 pruebas, 0.08s)
[4/80] Ejecutando fase5_configuracion_persistencia.test.js... ✅ OK (18 pruebas, 0.13s)
[5/80] Ejecutando fase6_1_correcciones_historicas.test.js... ✅ OK (21 pruebas, 0.15s)
[6/80] Ejecutando fase6_seguridad_operativa.test.js... ✅ OK (20 pruebas, 0.13s)
[7/80] Ejecutando fase8_1_prueba_real_aislada.test.js... ✅ OK (8 pruebas, 0.12s)
[8/80] Ejecutando fase8_2_apps_script_v8_loading.test.js... ✅ OK (7 pruebas, 0.28s)
[9/80] Ejecutando fase8_auditoria_maestros_inicializacion.test.js... ✅ OK (10 pruebas, 0.12s)
[10/80] Ejecutando helpers_mock.test.js... ✅ OK (2 pruebas, 0.07s)
[11/80] Ejecutando inventory_engine.test.js... ✅ OK (11 pruebas, 0.06s)
[12/80] Ejecutando maestro_envases_import.test.js... ✅ OK (22 pruebas, 0.05s)
[13/80] Ejecutando movement_service.test.js... ✅ OK (4 pruebas, 0.07s)
[14/80] Ejecutando persistence_runtime.test.js... ✅ OK (9 pruebas, 0.09s)
[15/80] Ejecutando stock_query.test.js... ✅ OK (10 pruebas, 0.08s)
[16/80] Ejecutando t002_fecha_negocio.test.js... ✅ OK (9 pruebas, 0.13s)
[17/80] Ejecutando t003_consumos_fifo.test.js... ✅ OK (9 pruebas, 0.09s)
[18/80] Ejecutando t004_clave_nombre.test.js... ✅ OK (6 pruebas, 0.14s)
[19/80] Ejecutando t005_catalogo.test.js... ✅ OK (8 pruebas, 0.14s)
[20/80] Ejecutando t006_parser_csv.test.js... ✅ OK (5 pruebas, 0.05s)
[21/80] Ejecutando t006b_clasificador.test.js... ✅ OK (5 pruebas, 0.06s)
[22/80] Ejecutando t007_importacion_lote.test.js... ✅ OK (13 pruebas, 0.39s)
[23/80] Ejecutando t008_pendientes.test.js... ✅ OK (12 pruebas, 0.22s)
[24/80] Ejecutando t009_reproceso.test.js... ✅ OK (10 pruebas, 0.15s)
[25/80] Ejecutando t011_puesta_en_marcha.test.js... ✅ OK (10 pruebas, 0.20s)
[26/80] Ejecutando t018_copias.test.js... ✅ OK (12 pruebas, 0.15s)
[27/80] Ejecutando t020_acceso.test.js... ✅ OK (18 pruebas, 0.17s)
[28/80] Ejecutando t022_libro.test.js... ✅ OK (5 pruebas, 0.09s)
[29/80] Ejecutando t022_propiedades.test.js... ✅ OK (1 pruebas, 0.84s)
[30/80] Ejecutando t023_superficie.test.js... ✅ OK (8 pruebas, 0.19s)
[31/80] Ejecutando t024_inicio.test.js... ✅ OK (5 pruebas, 0.97s)
[32/80] Ejecutando t024_interfaz.test.js... ✅ OK (11 pruebas, 0.17s)
[33/80] Ejecutando t025_operaciones.test.js... ✅ OK (8 pruebas, 0.62s)
[34/80] Ejecutando t026_deuda_menor.test.js... ✅ OK (3 pruebas, 0.69s)
[35/80] Ejecutando t027_correcciones.test.js... ✅ OK (12 pruebas, 2.30s)
[36/80] Ejecutando t028_importar_pendientes.test.js... ✅ OK (13 pruebas, 0.21s)
[37/80] Ejecutando t029_parte_noche.test.js... ✅ OK (5 pruebas, 0.17s)
[38/80] Ejecutando t030_lector_por_columnas.test.js... ✅ OK (4 pruebas, 0.15s)
[39/80] Ejecutando t031_exclusiones.test.js... ✅ OK (10 pruebas, 0.94s)
[40/80] Ejecutando t032_recepciones.test.js... ✅ OK (7 pruebas, 0.34s)
[41/80] Ejecutando t033_cambiar.test.js... ✅ OK (12 pruebas, 0.17s)
[42/80] Ejecutando t034_movimientos.test.js... ✅ OK (10 pruebas, 0.08s)
[43/80] Ejecutando t035_recepciones_columna.test.js... ✅ OK (4 pruebas, 0.15s)
[44/80] Ejecutando t037_fecha_corte.test.js... ✅ OK (6 pruebas, 0.49s)
[45/80] Ejecutando t038_bloqueo.test.js... ✅ OK (17 pruebas, 0.20s)
[46/80] Ejecutando t039_orden_calibre.test.js... ✅ OK (6 pruebas, 0.43s)
[47/80] Ejecutando t040_cuadre.test.js... ✅ OK (10 pruebas, 0.33s)
[48/80] Ejecutando t041_pulido.test.js... ✅ OK (7 pruebas, 0.13s)
[49/80] Ejecutando t042_acceso.test.js... ✅ OK (7 pruebas, 0.19s)
[50/80] Ejecutando t043_cierre.test.js... ✅ OK (11 pruebas, 0.17s)
[51/80] Ejecutando t044_recepciones_agrupado.test.js... ✅ OK (6 pruebas, 0.13s)
[52/80] Ejecutando t045_velocidad.test.js... ✅ OK (8 pruebas, 0.21s)
[53/80] Ejecutando t045b_sintaxis_apps_script.test.js... ✅ OK (4 pruebas, 0.11s)
[54/80] Ejecutando t046_confeccion_descuadres.test.js... ✅ OK (10 pruebas, 0.53s)
[55/80] Ejecutando t047_parte_vista_movil.test.js... ✅ OK (15 pruebas, 1.66s)
[56/80] Ejecutando t048_importar_lote.test.js... ✅ OK (11 pruebas, 0.54s)
[57/80] Ejecutando t049_inicio_por_dias.test.js... ✅ OK (7 pruebas, 0.83s)
[58/80] Ejecutando t050_ficha_variedad.test.js... ✅ OK (16 pruebas, 0.18s)
[59/80] Ejecutando t051_v2_pantallas.test.js... ✅ OK (8 pruebas, 0.17s)
[60/80] Ejecutando t052_v3_tipos_barra.test.js... ✅ OK (7 pruebas, 0.41s)
[61/80] Ejecutando t053_v3_resto_ancho.test.js... ✅ OK (9 pruebas, 0.17s)
[62/80] Ejecutando t054_funcionamiento.test.js... ✅ OK (12 pruebas, 0.22s)
[63/80] Ejecutando t054b_inicio_sin_cierre.test.js... ✅ OK (5 pruebas, 0.08s)
[64/80] Ejecutando t055_recetas.test.js... ✅ OK (16 pruebas, 0.48s)
[65/80] Ejecutando t056a_preguntale.test.js... ✅ OK (14 pruebas, 0.19s)
[66/80] Ejecutando t056b_revision_ordenes.test.js... ✅ OK (17 pruebas, 0.26s)
[67/80] Ejecutando t056c_pulido_asistente.test.js... ✅ OK (10 pruebas, 0.27s)
[68/80] Ejecutando t060_fiabilidad.test.js... ✅ OK (10 pruebas, 0.18s)
[69/80] Ejecutando t061_limpieza.test.js... ✅ OK (6 pruebas, 0.17s)
[70/80] Ejecutando t062_motor_autosuficiente.test.js... ✅ OK (17 pruebas, 14.59s)
[71/80] Ejecutando t063_cierre_e_inicio.test.js... ✅ OK (9 pruebas, 0.45s)
[72/80] Ejecutando t065_diseno_90.test.js... ✅ OK (8 pruebas, 0.12s)
[73/80] Ejecutando t066_velocidad.test.js... ✅ OK (6 pruebas, 13.27s)
[74/80] Ejecutando t067_agente_correcciones.test.js... ✅ OK (9 pruebas, 0.43s)
[75/80] Ejecutando t068_autoauditoria.test.js... ✅ OK (10 pruebas, 0.31s)
[76/80] Ejecutando t069_inicio.test.js... ✅ OK (7 pruebas, 0.28s)
[77/80] Ejecutando t073_copiar_configuracion.test.js... ✅ OK (8 pruebas, 0.16s)
[78/80] Ejecutando t074_superficie.test.js... ✅ OK (6 pruebas, 0.19s)
[79/80] Ejecutando t075_respuestas_cliente.test.js... ✅ OK (5 pruebas, 0.18s)
[80/80] Ejecutando t077_importacion_segura.test.js... ✅ OK (9 pruebas, 0.27s)

================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  80
 Suites superadas:   80
 Suites fallidas:    0
 Pruebas superadas:  778
 Tiempo total:       50.62s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)
```

---

## Batería con desplazamiento de fecha (`node test/run_all_fechas.js`)

Salida completa guardada en `logs/T-077/tests_fechas.txt`:

```text
>>> Ejecutando node test/run_all.js con Date adelantado +1 día(s)...
 Suites ejecutadas:  80
 Suites superadas:   80
 Suites fallidas:    0
 Pruebas superadas:  778
 Tiempo total:       51.30s
RESULTADO FINAL: TODO EN VERDE (0 fallos)

>>> Ejecutando node test/run_all.js con Date adelantado +7 día(s)...
 Suites ejecutadas:  80
 Suites superadas:   80
 Suites fallidas:    0
 Pruebas superadas:  778
 Tiempo total:       54.52s
RESULTADO FINAL: TODO EN VERDE (0 fallos)

>>> Ejecutando node test/run_all.js con Date adelantado +30 día(s)...
 Suites ejecutadas:  80
 Suites superadas:   80
 Suites fallidas:    0
 Pruebas superadas:  778
 Tiempo total:       53.34s
RESULTADO FINAL: TODO EN VERDE (0 fallos)

================================================================
 RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)
================================================================
```

---

## `git status`

```text
On branch ticket/T-077-importacion-segura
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

nothing added to commit but untracked files present (use "git add" to track)
```

---

## `git log --oneline -8`

```text
50fc206 T-077: importacion a prueba de errores
a63c1d1 T-077: ticket
36ccc52 T-075: informe
40f2466 T-075: sanear respuestas de apiLlamar y estado de lectura en Importar
a5d29aa T-074: informe de correccion
0444b73 T-074: copia diaria con disparador privado
97622b1 T-074: informe
727cdc9 T-074: endurecer superficie, reloj de pruebas, precarga y puesta en marcha
```

---

## Dudas
1. **`src/Seguridad.js` modificado fuera de «Archivos previstos»:** se registró `'apiAnularEntradaDesaparecida': 'ENCARGADO'` en `PERMISOS_API` porque `t020_acceso.test.js` y `t074_superficie.test.js` exigen permiso explícito para toda nueva `api*`.
2. **Alcance de `FALTA_EN_INFORME` limitado a `SALIDA` (`VENTAS`):** tras consultarlo con el usuario, en `_estadoDocumento_` y `confirmar` solo las salidas aplican `FALTA_EN_INFORME` cuando llega un subconjunto estricto con la misma entidad; las entradas (`COMPRA`) mantienen `MODIFICADO_EN_ERP` para no romper `test/t027_correcciones.test.js` #5 y #11.
3. **Nombre privado `extraerLineasActivasDocumento_`:** la función pura compartida extraída desde `CorreccionService._lineasViejas_` se nombró con guion bajo final para no quedar expuesta en la superficie pública de Apps Script (`t023_superficie` / `t074_superficie`).
4. **Ajustes complementarios de coordinación:** `PendientesService.marcarPendienteResuelto` acepta también `'DESAPARECIDO_EN_ERP'`; `PendientesService.anularEntradaDesaparecida` (y `apiAnularEntradaDesaparecida`) anulan cada capa activa fuera de lock antes de cerrar el pendiente; `ImportacionService.confirmar` expone `conteos.incompletos` y `avisos`; y `ImportacionLoteService` expone `documentosIncompletos` / `recepcionesDesaparecidas` permitiendo confirmar lotes cuyo único efecto sea registrar pendientes `DESAPARECIDO_EN_ERP`.
5. **Compactación de código en `src/ui/app.html`:** los bloques nuevos en `app.html` (`instalarAvisoCuadreVentas` y `pendBloqueDesaparecidos`) se escribieron de forma compacta para mantener el delta neto respecto a `main` por debajo de `8192` bytes, como exige `test/t069_inicio.test.js` #8.
6. **Archivos adicionales en `logs/T-077/`:** junto con este `informe.md` se crearon `tests.txt`, `tests_fechas.txt` y `aceptacion.md` (sin capturas manuales al haberse verificado la UI de forma estática).
