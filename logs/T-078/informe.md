# Informe T-078 — Origen por disponibilidad

## Resumen
- Rama `ticket/T-078-origen-disponibilidad` desde `main` = `7c9b43a` (commit ticket `00f14b8`, implementación `f6032c0`).
- Añadida la columna `reparto` (`PRIORIDAD` por defecto / `DISPONIBILIDAD`) en `SCHEMA_DEFINITIONS.RECETAS`, validación en `src/Recetas.js` y verificación de copia en T-073 (`ConfiguracionService.js` ya copia todas las columnas del esquema).
- Implementado en `_consumirOrigenesConCascadaMotor_` (`src/importacion/MotorConciliacion.js`) el reparto directo equivalente al caja a caja (`_repartirPorDisponibilidadMotor_`), consumo FIFO por origen, cascada por prioridad si no alcanza el stock directo, texto de vista previa y soporte heredado en `saldarDeudas_`.
- Añadido el selector «Elegir origen» (`#selRecetaReparto`) en `src/ui/app.html` (visible solo con `>= 2` orígenes) y actualizada la documentación en `DATA_MODEL.md` y `docs/GUIA_USO.md`.
- Pruebas: `node test/run_all.js` (81 suites, 787 pruebas, 0 fallos) y `node test/run_all_fechas.js` (+1d, +7d, +30d, 0 fallos), con `test/t078_reparto_disponibilidad.test.js` (9/9) y sin debilitar ninguna prueba existente.

---

## Batería principal (`node test/run_all.js`)

Salida completa guardada en `logs/T-078/tests.txt`:

```text
================================================================
 EJECUTOR ÚNICO DE PRUEBAS — STOCK-LIGHT
================================================================

Suites detectadas (81):
  1. articulo_envase_persistence.test.js
  ...
  77. t073_copiar_configuracion.test.js
  78. t074_superficie.test.js
  79. t075_respuestas_cliente.test.js
  80. t077_importacion_segura.test.js
  81. t078_reparto_disponibilidad.test.js

----------------------------------------------------------------

[1/81] Ejecutando articulo_envase_persistence.test.js... ✅ OK (20 pruebas, 0.16s)
...
[55/81] Ejecutando t047_parte_vista_movil.test.js... ✅ OK (15 pruebas, 1.66s)
...
[64/81] Ejecutando t055_recetas.test.js... ✅ OK (16 pruebas, 0.39s)
...
[70/81] Ejecutando t062_motor_autosuficiente.test.js... ✅ OK (17 pruebas, 14.37s)
...
[77/81] Ejecutando t073_copiar_configuracion.test.js... ✅ OK (8 pruebas, 0.17s)
[78/81] Ejecutando t074_superficie.test.js... ✅ OK (6 pruebas, 0.17s)
[79/81] Ejecutando t075_respuestas_cliente.test.js... ✅ OK (5 pruebas, 0.18s)
[80/81] Ejecutando t077_importacion_segura.test.js... ✅ OK (9 pruebas, 0.25s)
[81/81] Ejecutando t078_reparto_disponibilidad.test.js... ✅ OK (9 pruebas, 0.97s)

================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  81
 Suites superadas:   81
 Suites fallidas:    0
 Pruebas superadas:  787
 Tiempo total:       51.70s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)
```

---

## Batería con desplazamiento de fecha (`node test/run_all_fechas.js`)

Salida completa guardada en `logs/T-078/tests_fechas.txt`:

```text
================================================================
 T-074 — EJECUCIÓN DE PRUEBAS CON DESPLAZAMIENTO DE FECHA
================================================================

>>> Ejecutando node test/run_all.js con Date adelantado +1 día(s)...
...
================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  81
 Suites superadas:   81
 Suites fallidas:    0
 Pruebas superadas:  787
 Tiempo total:       52.44s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)


================================================================
 RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)
================================================================
```

---

## `git status`

```text
On branch ticket/T-078-origen-disponibilidad
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	despliegue-dev.txt
	logs/despliegue/

nothing added to commit but untracked files present (use "git add" to track)
```

*(Nota: `despliegue-dev.txt` y `logs/despliegue/` ya estaban presentes sin seguimiento en `STOCK LIGHT DESPLIEGUE` antes de iniciar T-078 y no se han incluido en ningún commit.)*

## `git log --oneline -8`

```text
f6032c0 T-078: origen por disponibilidad
00f14b8 T-078: ticket
7c9b43a T-077: informe
50fc206 T-077: importacion a prueba de errores
a63c1d1 T-077: ticket
36ccc52 T-075: informe
40f2466 T-075: sanear respuestas de apiLlamar y estado de lectura en Importar
a5d29aa T-074: informe de correccion
```

---

## Dudas
1. **`src/Recetas.js` (`BAJO_PEDIDO` y exportación Node):** el fallback de compatibilidad `CONFECCION = BAJO_PEDIDO` en `obtenerReceta()` incluye `reparto: 'PRIORIDAD'` por coherencia de forma, y `REPARTOS_RECETA_` se añade al `module.exports` de Node.
2. **`src/importacion/MotorConciliacion.js` (`_repartirPorDisponibilidadMotor_` y formato de vista previa):**
   - Se exporta `_repartirPorDisponibilidadMotor_` en `module.exports` para poder contrastar el cálculo directo con la simulación caja a caja en `test/t078_reparto_disponibilidad.test.js` (termina en `_`, no amplía la superficie pública de Apps Script).
   - En `_formatearTextoRepartoDisponibilidadMotor_`, para reproducir el estilo del ejemplo («56 Moresco M: 31 de G y 25 de GG (había G 442 y GG 138)»), se recorta el prefijo de palabras común entre el destino y todos los orígenes, se desambigua con `(<envase>)` solo si dos orígenes comparten el mismo artículo, y cuando `rendimiento !== 1` se añade `, rendimiento X` al final del paréntesis.
3. **`src/ui/app.html` (listado de recetas configuradas):** además del selector `#selRecetaReparto` en el formulario de nueva receta (oculto si hay `< 2` orígenes o modo `EQUIVALENTE`), el listado de recetas configuradas muestra ` · Por disponibilidad` en el subtítulo cuando `r.reparto === 'DISPONIBILIDAD'`.
4. **`DATA_MODEL.md` (sección `3.15. Tabla: RECETAS`):** la tabla `RECETAS` aún no figuraba documentada en `DATA_MODEL.md`, por lo que se añadió la sección completa con sus 12 columnas y no solo la nueva columna `reparto`.
5. **Archivos previos sin seguimiento en el directorio de trabajo:** `despliegue-dev.txt` y `logs/despliegue/` existían antes de crear la rama y quedan fuera de los commits.
