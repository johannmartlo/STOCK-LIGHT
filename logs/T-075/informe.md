# T-075 — Informe de entrega: Respuestas al cliente sin Date ni claves privadas

## Resumen
- Rama `ticket/T-075-respuestas-con-fechas` creada desde `origin/main` (`a5d29aa`), sin fusionar ni desplegar.
- **`src/Código.js`:**
  - Añadida la función pura `_saneadoParaCliente_(valor, opciones)` que convierte `Date` válido a ISO string (`toISOString()`), `Date` inválido a `null`, elimina funciones, `undefined` y símbolos de objetos y arrays, controla ciclos mediante conjunto de ancestros activos (preservando referencias compartidas en DAG sin ciclo) y corta al alcanzar el límite de profundidad (`maxProfundidad = 20` por defecto).
  - `apiLlamar` sanea el resultado de `ejecutarConContexto_(...)` con `_saneadoParaCliente_(...)` antes de devolverlo al navegador para todas las API autenticadas (tanto respuestas normales como `sin_cambios`).
  - Añadido `_sinClavesPrivadas_(valor)` y aplicado en `apiPrevisualizarLote` y `apiPrevisualizarImportacionCsv` para eliminar recursivamente cualquier clave que empiece por `_` (`_estadoSimulado`, `_deudasSimuladas`, etc.). `ImportacionService.previsualizar` e `ImportacionLoteService.previsualizar` siguen encadenando internamente `_estadoSimulado` y `_deudasSimuladas` en el servidor.
  - Verificado que ni `apiConfirmarLote` ni `apiConfirmarImportacionCsv` reciben ni necesitan esas claves del cliente: `apiConfirmarLote` recibe `(textos, hashLote)` y recalcula `this.previsualizar(lista)` en el servidor; `apiConfirmarImportacionCsv` recibe `(textoCsv, hash)` y reparsea en el servidor.
- **`src/ui/app.html`:**
  - Añadido `SLImp.leyendo` y `setEstadoLecturaImportacion(activo)` en `procesarArchivosCsv`: deshabilita `impDropZone` (`aria-disabled="true"`, `aria-busy="true"`, `pointerEvents = 'none'`, `opacity = '0.6'`) e `impFileInput.disabled = true`, bloquea reentradas en los listeners de `impDropZone`/`impFileInput` y muestra indicador con `.sl-spin` y texto `"Leyendo archivos…"`, restaurando el estado en `.finally(...)`.
  - Si `apiPrevisualizarLote` devuelve `null`, un valor sin `archivos` o con `archivos` vacío, limpia la vista previa y muestra en `impErrorBox`: `"La vista previa llegó vacía. Vuelve a intentarlo; si se repite, avisa al administrador."`.
- **Confirmación sobre otras `api*` de lectura con fechas:**
  - Todas las API de lectura autenticadas invocadas desde la interfaz a través de `window.SLBridge.call` (`src/Index.html`) pasan por `apiLlamar` y quedan cubiertas por `_saneadoParaCliente_`:
    - **Movimientos:** `apiListarMovimientos` (`src/Código.js:1976`, `PERMISOS_API: CONSULTA`, llamada en `movimientos.html:844` y `app.html:4584`).
    - **Ficha:** `apiObtenerFichaVariedad` (`src/Código.js:2926`, `PERMISOS_API: CONSULTA`, llamada en `ficha.html:503` y `app.html:3922`).
    - **Cierre:** `apiObtenerCierre` (`src/Código.js:3444`, `PERMISOS_API: ENCARGADO`, llamada en `cierre.html:1052,1384`; también adjuntado en respuestas de escritura por `_adjuntarRespuestaEscritura_`).
    - **Resumen de la noche:** `apiResumenNoche` (`src/Código.js:3399`, `PERMISOS_API: CONSULTA`, llamada en `cierre.html:399` y `app.html:3471`; también adjuntado por `_adjuntarRespuestaEscritura_`).
    - **Auditoría:** `apiUltimaAuditoria` (`src/Código.js:4611`, `PERMISOS_API: ENCARGADO`), `apiAuditarAhora` (`src/Código.js:4631`, `PERMISOS_API: ADMIN`) y `apiObtenerFiabilidad` (`src/Código.js:4547`, `PERMISOS_API: ENCARGADO`).
  - La prueba 4 de `test/t075_respuestas_cliente.test.js` verifica en ejecución con `Date` inyectados en hojas que `apiListarMovimientos`, `apiObtenerInicio`, `apiObtenerFichaVariedad`, `apiObtenerCierre`, `apiResumenNoche` y `apiUltimaAuditoria` vía `apiLlamar` devuelven 0 objetos `Date`.

## `git status`
```text
On branch ticket/T-075-respuestas-con-fechas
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
```
*(Estos archivos sin seguimiento en `docs/tickets/` y `logs/T-*/{fusion,despliegue}.md` estaban presentes en el directorio de trabajo antes de iniciar T-075 y no se han tocado ni añadido al commit.)*

## `git log --oneline -5`
```text
40f2466 T-075: sanear respuestas de apiLlamar y estado de lectura en Importar
a5d29aa T-074: informe de correccion
0444b73 T-074: copia diaria con disparador privado
97622b1 T-074: informe
727cdc9 T-074: endurecer superficie, reloj de pruebas, precarga y puesta en marcha
```

## Salida de pruebas

### `node test/t075_respuestas_cliente.test.js` y `node test/t074_superficie.test.js`
- `t075_respuestas_cliente.test.js`: **5 SUPERADAS | 0 FALLIDAS** (también a +1d, +7d y +30d con `fake_date_preload.js`).
- `t074_superficie.test.js`: **6 SUPERADAS | 0 FALLIDAS** (también a +1d, +7d y +30d con `fake_date_preload.js`).

### `node test/run_all.js` (log completo en `logs/T-075/tests.txt`)
```text
================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  79
 Suites superadas:   78
 Suites fallidas:    1
 Pruebas superadas:  764
 Tiempo total:       120.42s
================================================================

--- Fallo en: t024_inicio.test.js (Código de salida 1) ---
  ❌ [FAIL] 3. Rendimiento: con 5.000 movimientos apiObtenerInicio tarda < 2 s y lee cada hoja como mucho dos veces
     Error: Demasiado lento: 2254 ms
```
*(El fallo en `t024_inicio.test.js` #3 es preexistente en este equipo sobre `a5d29aa` —registrado ya en `logs/T-074/tests.txt` con 77/78 suites OK— y `t024_inicio.test.js` no llama a `apiLlamar` ni a `_saneadoParaCliente_`; no se ha modificado ni debilitado ninguna prueba.)*

### `node test/run_all_fechas.js` (log completo en `logs/T-075/tests_fechas.txt`)
```text
>>> Ejecutando node test/run_all.js con Date adelantado +1 día(s)...
================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  79
 Suites superadas:   78
 Suites fallidas:    1
 Pruebas superadas:  764
 Tiempo total:       114.93s
================================================================

--- Fallo en: t024_inicio.test.js (Código de salida 1) ---
  ❌ [FAIL] 3. Rendimiento: con 5.000 movimientos apiObtenerInicio tarda < 2 s y lee cada hoja como mucho dos veces
     Error: Demasiado lento: 2165 ms

❌ FALLO con Date adelantado +1 día(s) (código 1).
```
*(Al fallar `t024_inicio.test.js` #3 en +1 día por el mismo umbral de 2000 ms, `run_all_fechas.js` detuvo la ejecución antes de +7d y +30d. Se ejecutaron además `t074_superficie.test.js` y `t075_respuestas_cliente.test.js` directamente con `SL_DATE_OFFSET_DAYS=1, 7, 30` y ambos pasaron al 100 %.)*

## Dudas
1. **Exportación en `module.exports` (`src/Código.js`):** se exportaron `_saneadoParaCliente_` y `_sinClavesPrivadas_` en `module.exports` para poder probarlas desde Node (`test/t075_respuestas_cliente.test.js`); en Apps Script terminan en `_` y no se exponen al cliente.
2. **Función auxiliar `_sinClavesPrivadas_` separada (`src/Código.js`):** el ticket pedía `_saneadoParaCliente_` en `apiLlamar` y que `apiPrevisualizarLote` y la previsualización de un archivo no enviaran claves `_`. Se creó `_sinClavesPrivadas_` (privada, sufijo `_`, límite de profundidad 20 y control de ciclos) llamada directamente desde `apiPrevisualizarLote` y `apiPrevisualizarImportacionCsv`, de forma que incluso llamadas directas sin `apiLlamar` omitan claves `_`, sin alterar `ImportacionService` ni `ImportacionLoteService` (que siguen usando `_estadoSimulado` y `_deudasSimuladas` en servidor) ni quitar posibles claves `_` de otras APIs no relacionadas.
3. **Detalles de `_saneadoParaCliente_` no fijados en el enunciado:**
   - Límite de profundidad por defecto fijado en `20` (configurable con `opciones.maxProfundidad`), devolviendo `null` al superarlo.
   - Control de ciclos con `Set` de ancestros activos (`ancestros.add`/`delete` en `try/finally`), devolviendo `null` cuando hay ciclo, pero conservando las dos ramas cuando un mismo objeto se comparte sin ciclo.
   - En arrays, los elementos `undefined`, `function` o `symbol` se omiten (en lugar de convertirse en `null`); en objetos se omiten esas claves. Los números no finitos (`NaN`, `Infinity`) pasan a `null` y `BigInt` a `Number`. En raíz, `undefined`/`function`/`symbol` devuelven `null`.
4. **Detalles de interfaz en `src/ui/app.html`:**
   - Se añadió `SLImp.leyendo` (estado inicial `false`) y la función auxiliar `setEstadoLecturaImportacion(activo)` en `app.html` para no tocar `importar.html` ni `estilos.html`.
   - Mientras espera, se ocultan los hijos informativos dentro de `#impDropZone` con `.sl-hidden` y se inserta un nodo `#impLeyendoEstado` (`role="status"`, `aria-live="polite"`) con el icono giratorio `.sl-spin` y `"Leyendo archivos…"`, además de aplicar `aria-disabled="true"`, `aria-busy="true"`, `pointerEvents = 'none'`, `opacity = '0.6'` y `impFileInput.disabled = true`, y bloquear clics, teclado (`Enter`/`Espacio`) y `drop` en `#impDropZone` si `SLImp.leyendo` es `true`.
   - En `procesarArchivosCsv`, además de respuesta `null`, se considera vacía cualquier respuesta sin array `archivos` o con `archivos.length === 0`, limpiando `SLImp.archivos`, `SLImp.hashLote` y `SLImp.resumenLote` antes de mostrar el mensaje en `impErrorBox`.
5. **Fallo preexistente de rendimiento en `t024_inicio.test.js` #3:** tanto `node test/run_all.js` (78/79 suites) como `node test/run_all_fechas.js` (+1d) fallan exclusivamente en `t024_inicio.test.js` prueba 3 (`2254 ms` / `2165 ms` frente a `< 2000 ms`), fallo ya presente en `origin/main` (`logs/T-074/tests.txt`). No se ha modificado `t024_inicio.test.js` ni `InicioService.js`.
6. **Archivos adicionales en `logs/T-075/`:** junto a `informe.md`, se guardaron `logs/T-075/tests.txt`, `logs/T-075/tests_fechas.txt` y `logs/T-075/aceptacion.md` siguiendo `AGENTS.md`.
