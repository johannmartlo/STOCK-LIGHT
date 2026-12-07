# Informe T-066 — Velocidad: cambiar de pantalla al instante

## 0. Estado inicial encontrado al retomar (`ticket/T-066-velocidad`)

### git status inicial (03/12 antes de preservar WIP)
```text
On branch ticket/T-066-velocidad
Changes not staged for commit:
	modified:   src/Repository.js
	modified:   src/Seguridad.js

Untracked files:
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
	logs/T-066/
```
*(Nota: el WIP del 03/12 quedó guardado primero en el commit `2f82c1c` `T-066: WIP sesión en caché (03/12)` junto con `logs/T-066/baseline.txt`, manteniendo intactos los stashes antiguos y los `logs/T-*/fusion.md` sin seguimiento.)*

### git branch -a inicial
- `main` + ramas `ticket/T-007`..`T-065`, rama activa `ticket/T-066-velocidad`.

### git stash list inicial
```text
stash@{0}: On ticket/T-043-cierre-guiado: preservar T-056a local antes de T-061
stash@{1}: On ticket/T-051-v2-pantallas: T-051b 1-7 descartado
stash@{2}: On ticket/T-042-acceso-sin-friccion: notas de fusion antiguas T-038
```

---

## 1. Qué se ha hecho por puntos

### Punto 0 — Medición e instrumentación
- En [src/Código.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Código.js), `apiLlamar` adjunta `meta: { ms, lecturas, version_datos }` a las respuestas de lectura (véase excepción de `apiObtenerFiabilidad` en «Dudas») y mantiene el log `[tiempo] <api> <ms> lecturas=<n>`.
- En [src/ui/app.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/app.html), `window.SL_TIEMPOS` y `SLApp.registrarTiempoPantalla()` registran cada cambio de pantalla (`pantalla`, `origen`: `'memoria'|'servidor'`, `ms`, `version_datos`).

### Punto 1 — Datos en el navegador: pintar primero, actualizar después
1. **Almacén único (`SL.datos` / `window.SLDatos`)**: persistido en `localStorage` bajo clave con esquema (`sl_datos_v8_<usuario>_<clave>`), `INICIO_CACHE_ESQUEMA = '8'` y limpieza ante cuota llena.
2. **Cambio instantáneo y sin saltos**: Inicio, Movimientos, Parte, Cierre, Resumen de la noche, Ficha, Fiabilidad y Productos/Recetas pintan de inmediato desde `SLDatos` (o esqueleto si no hay foto previa), consultan en segundo plano enviando `version_conocida`, no repintan ante `{ sin_cambios: true }`, evitan animación en repintados en segundo plano (`sinAnim`) y muestran la píldora fija `.sl-sync-pill` («Actualizando…») en [src/ui/estilos.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/estilos.html) sin desplazar el layout.
3. **`apiArranque()` + precarga**: implementada `apiArranque(options)` en [src/Código.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Código.js) y declarada en [src/Seguridad.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Seguridad.js) (`PERMISOS_API`) y [docs/API_PUBLICA.md](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/docs/API_PUBLICA.md) como `CONSULTA` / `LECTURA`. Devuelve en una llamada `{ inicio, parte, cierre, resumen_noche, resumen_noche_fecha, movimientos_hoy, version_datos }` (con `cierre: null` y `resumen_noche: null` para `CONSULTA`). Tras pintar Inicio, `precargarEnSegundoPlano()` en [src/ui/app.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/app.html) precarga Movimientos, Productos/Recetas (si ADMIN) y Fiabilidad sin bloquear.
4. **Al volver a la pestaña (`visibilitychange`)**: `comprobarCambiosEnSegundoPlano()` comprueba `apiObtenerInicio` con `version_conocida`; si no cambia no hace nada, y si cambia invalida/actualiza la vista activa.

### Punto 2 — Servidor barato y sesión segura en caché
1. **«Sin cambios» a 0 lecturas**: las APIs de lectura aceptan `{ version_conocida }`. Cuando coincide con `DATOS_VERSION` (`SheetsRepository.getDatosVersion()`), `_lecturaConMeta_` / `apiLlamar` responden `{ sin_cambios: true, version_datos }` sin leer ninguna hoja de datos.
2. **Resúmenes preparados en `CacheService`**: caché troceada keyed por `DATOS_VERSION` y rol para Inicio ([src/InicioService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/InicioService.js)), Parte ([src/ParteService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ParteService.js)), Cierre ([src/CierreService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/CierreService.js)), Resumen de la noche ([src/ResumenNocheService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ResumenNocheService.js)) y Movimientos sin filtros complejos ([src/OperacionesService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/OperacionesService.js)).
3. **Sesión en `CacheService` (máx. 60 s) + `SESIONES_VERSION`**: completada sobre el WIP inicial en [src/Repository.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Repository.js) y [src/Seguridad.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Seguridad.js). La clave incluye `SESIONES_VERSION` (`ses:v1:<sesión_ver>:<hash_token>`), `CacheService` y `PropertiesService` son inyectables en Node, toda revocación (`_guardarUsuarios_`, `desactivarUsuario`, `regenerarEnlace`, `establecerPin`, `salir`) borra las entradas del usuario e incrementa `SESIONES_VERSION`, y ante fallo o JSON corrupto en caché se valida leyendo `USUARIOS`.
4. **Lecturas por petición**: verificado que `SheetsRepository` cachea cada hoja en la petición; para Movimientos se documenta en «Dudas» por qué se mantiene la lectura completa en frío y se acelera vía caché troceada por `DATOS_VERSION`.

### Punto 3 — Escrituras inmediatas y sin segunda llamada
- Al pulsar guardar en Destrío/Ajuste ([src/ui/destrio-ajuste.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/destrio-ajuste.html)), Cambiar ([src/ui/cambiar.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/cambiar.html)), Cierre ([src/ui/cierre.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/cierre.html)), Ajustes/Recetas e Importar/Stock inicial ([src/ui/app.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/app.html)), el botón se desactiva al instante mostrando `«Guardando…»` y restaura su texto si hay error.
- En servidor ([src/Código.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Código.js)), `_adjuntarRespuestaEscritura_` adjunta `version_datos` y los bloques actualizados (`inicio`, `cierre`, `resumen_noche`, `movimientos`, `productos_ajustes`); en cliente [src/Index.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Index.html) llama a `SLApp.aplicarRespuestaEscritura(fnName, res)` (filtrando `apiArranque` y `apiObtenerFichaVariedad` para no confundir `FICHA.movimientos` array con el libro de movimientos).

### Añadidos de interfaz procedentes de T-065
- **a)** Títulos pequeños del Resumen de la noche en tipo frase (sin `text-transform: uppercase` en `.slp-rn-block-title` dentro de [src/ui/estilos.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/estilos.html), verificado en `logs/T-066/cierre-resumen-1280.png` y `cierre-resumen-360.png`).
- **b)** Línea de avisos `#inicioAvisoUltImp`: cuando `ultima_importacion` es nula/vacía muestra `«Sin importaciones»` ([src/ui/existencias.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/existencias.html) y `renderBarraAvisosInicio` en [src/ui/app.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/app.html)).

---

## 2. Tabla antes / después (fuentes: `logs/T-066/baseline.txt` vs `logs/T-066/after.txt`)

### Servidor (mocks Node)

| API | Antes ms (1ª / 2ª) | Antes lecturas (1ª / 2ª) | Después frío ms / lect. | Después caché ms / lect. | Después `version_conocida` ms / lect. |
|---|---:|---:|---:|---:|---:|
| `apiArranque` (nueva) | — | — | 29 ms / 11 | 0 ms / 0 | 1 ms / 0 |
| `apiObtenerInicio` | 13 / 0 ms | 11 / 1 | 0 ms / 0* | 0 ms / 0 | 0 ms / 0 |
| `apiListarMovimientos` | 1 / 1 ms | 11 / 11 | 2 ms / 11 | 0 ms / 0 | 0 ms / 0 |
| `apiObtenerParte` | 3 / 1 ms | 4 / 4 | 1 ms / 0* | 0 ms / 0 | 0 ms / 0 |
| `apiObtenerCierre` | 2 / 1 ms | 3 / 3 | 0 ms / 0* | 1 ms / 0 | 0 ms / 0 |
| `apiResumenNoche` | 1 / 0 ms | 8 / 8 | 0 ms / 0* | 0 ms / 0 | 0 ms / 0 |
| `apiObtenerFichaVariedad` | 4 / 0 ms | 11 / 1 | 5 ms / 11 | 1 ms / 0 | 0 ms / 0 |
| `apiObtenerProductosAjustes` | 0 / 0 ms | 6 / 6 | 1 ms / 5 | 0 ms / 5 | 0 ms / 0 |

*\*Nota: en `after.txt`, `apiArranque` se midió primero calentando la caché compartida de `Inicio`, `Parte`, `Cierre` y `ResumenNoche`, por lo que las llamadas posteriores en ese guion ya encontraban la caché en `0` lecturas.*

### Cliente en Chrome sin cabeza (latencia simulada 1.500 ms por RPC)

| Pantalla / momento | Antes (`baseline.txt`) | Después (`after.txt`) |
|---|---:|---:|
| Inicio | *(pantalla de entrada)* | Foto local / `apiArranque` |
| Movimientos (1ª visita / precargado) | 1.533 ms | 16 ms |
| Parte (1ª visita / arranque) | 1.515 ms | 4 ms |
| Cierre + Resumen de la noche (arranque) | 3.035 ms | 6 ms |
| Ficha de variedad (1ª vez, no precargada) | 1.519 ms | 1.521 ms |
| Cambiar (desde memoria) | 2 ms | 4 ms |
| Ajustes Productos/Recetas (precargado) | 1.514 ms | 4 ms |
| Ficha de variedad (2ª vez) | — | 4 ms |
| Movimientos (2ª vez) | 1.523 ms | 3 ms |
| Parte (2ª vez) | 1.511 ms | 5 ms |

### Medición de `MovementService.registrarAjuste` (SOLO MEDIR — sin modificar su código)

| Operación medida (`baseline.txt`) | Tiempo (mocks) | Lecturas de hoja (`getLecturasGlobales`) | Resultado |
|---|---:|---:|---|
| `MovementService.registrarAjuste (+1 RECUENTO)` | 1 ms | 3 | `ok: true` |
| `MovementService.registrarAjuste (-1 DESTRIO)` | 19 ms | 3 | `ok: true` |

**Causa de los ~15 s medidos en DEV por ajuste:** en [src/MovementService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/MovementService.js), `_cargarEstado()` lee las 4 hojas completas (`CAPAS_FIFO`, `STOCK_ACTUAL`, `MOVIMIENTOS`, `CONSUMOS_FIFO`), después `_persistir()` vuelve a leer `MAESTRO` y ejecuta `replaceTable()` completo (`clearContent()` + `setValues()` de toda la tabla) sobre `CAPAS_FIFO`, `CONSUMOS_FIFO` y `STOCK_ACTUAL` además de `appendMovimientos`. En Apps Script real contra Google Sheets, cada escritura completa de tabla y `SpreadsheetApp.flush()` cuesta varios segundos, y además `_adjuntarRespuestaEscritura_` / `_precalcularInicioTrasEscritura_` en [src/Código.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/Código.js) recalcula y guarda de forma síncrona las cachés tras la escritura dentro de la misma llamada RPC.

---

## 3. Comprobación de Aceptación (1 al 8)

Ver detalle completo en [logs/T-066/aceptacion.md](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/logs/T-066/aceptacion.md):
1. **30 semillas aleatorias (cachés == cálculo directo y sube `version_datos`)**: PASS (`test/t066_velocidad.test.js` #1).
2. **`version_conocida` = actual → `{ sin_cambios: true }` con 0 lecturas**: PASS (`test/t066_velocidad.test.js` #2).
3. **Sesión en caché <=60s, revocación inmediata con `SESIONES_VERSION` y caída segura ante `CacheService` roto**: PASS (`test/t066_velocidad.test.js` #3 + `t020` 18/18 + `t023` 8/8).
4. **Aislamiento de roles (`CONSULTA` no recibe Cierre/Resumen de otro rol)**: PASS (`test/t066_velocidad.test.js` #4).
5. **`apiArranque` (sin sesión → error; con sesión → coincide con cada API)**: PASS (`test/t066_velocidad.test.js` #5).
6. **Chrome headless (1.500 ms latencia): pintado < 150 ms y salto de altura <= 4 px**: PASS (`test/t066_velocidad.test.js` #6 y `logs/T-066/after.txt`). Capturas en `logs/T-066/{inicio,movimientos,parte,cierre-resumen,ficha,ajustes}-{360,1280}.png`.
7. **Escrituras con `Guardando…`, sin doble clic y 0 lecturas extra**: PASS (`test/t066_velocidad.test.js` #6/7).
8. **`node test/run_all.js` con 0 fallos**: PASS — **73/73 suites superadas, 724 pruebas superadas, 0 fallos** ([logs/T-066/tests.txt](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/logs/T-066/tests.txt)).

---

## 4. `git status` y `git log --oneline -5` previos al commit final

### `git status`
```text
On branch ticket/T-066-velocidad
Changes not staged for commit:
	modified:   docs/API_PUBLICA.md
	modified:   logs/T-066/baseline.txt
	modified:   src/CierreService.js
	modified:   src/Código.js
	modified:   src/Index.html
	modified:   src/InicioService.js
	modified:   src/OperacionesService.js
	modified:   src/ParteService.js
	modified:   src/Repository.js
	modified:   src/ResumenNocheService.js
	modified:   src/Seguridad.js
	modified:   src/ui/app.html
	modified:   src/ui/cambiar.html
	modified:   src/ui/cierre.html
	modified:   src/ui/destrio-ajuste.html
	modified:   src/ui/estilos.html
	modified:   src/ui/existencias.html
	modified:   src/ui/fiabilidad.html
	modified:   src/ui/ficha.html
	modified:   src/ui/movimientos.html
	modified:   src/ui/parte.html
	modified:   test/t063_cierre_e_inicio.test.js

Untracked files (sin añadir logs/T-*/fusion.md):
	logs/T-066/aceptacion.md
	logs/T-066/after.txt
	logs/T-066/ajustes-1280.png
	logs/T-066/ajustes-360.png
	logs/T-066/cierre-resumen-1280.png
	logs/T-066/cierre-resumen-360.png
	logs/T-066/ficha-1280.png
	logs/T-066/ficha-360.png
	logs/T-066/informe.md
	logs/T-066/inicio-1280.png
	logs/T-066/inicio-360.png
	logs/T-066/movimientos-1280.png
	logs/T-066/movimientos-360.png
	logs/T-066/parte-1280.png
	logs/T-066/parte-360.png
	logs/T-066/tests.txt
	test/t066_velocidad.test.js
```

### `git log --oneline -5`
```text
2f82c1c T-066: WIP sesión en caché (03/12)
22bb3f5 T-066: ticket
163496c T-065: corrección 1 (resumen noche, gráfico 7 días Inicio, Parte y Movimientos)
768f08d T-065: diseño a 90/100 en toda la app, paleta accesible y caché precalculada
73bf519 T-065: ticket
```

---

## 5. Dudas (todo cambio o decisión fuera de la especificación literal del ticket)

1. **Archivos tocados fuera de la lista «Archivos previstos» del ticket**:
   - [src/OperacionesService.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/OperacionesService.js): caché troceada por `DATOS_VERSION` + rol para `movimientos`.
   - [src/ui/estilos.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/estilos.html): clase `.sl-sync-pill` (indicador fijo «Actualizando…») y retirada de `text-transform: uppercase` en `.slp-rn-block-title` (añadido T-065 2a).
   - [src/ui/existencias.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/existencias.html): texto inicial `Sin importaciones` en `#inicioAvisoUltImp` (añadido T-065 2b).
   - [src/ui/parte.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/parte.html), [src/ui/cierre.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/cierre.html), [src/ui/movimientos.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/movimientos.html), [src/ui/ficha.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/ficha.html), [src/ui/fiabilidad.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/fiabilidad.html), [src/ui/destrio-ajuste.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/destrio-ajuste.html), [src/ui/cambiar.html](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/ui/cambiar.html): integración del almacén `SLDatos`, `version_conocida`, omisión de animación en repintados en segundo plano y estados `«Guardando…»` / bloqueo de doble envío.
2. **WIP del 03/12 reutilizado y completado (`src/Repository.js`, `src/Seguridad.js`)**: se conservó el planteamiento inicial y se completó añadiendo clave con `SESIONES_VERSION`, invalidación explícita e incremento de `SESIONES_VERSION` en `_guardarUsuarios_`, `desactivarUsuario`, `regenerarEnlace`, `establecerPin` y `salir()`, más caída segura a hoja `USUARIOS` y compatibilidad de inyección en Node (`cacheService`/`propertiesService`).
3. **`OperacionesService._cargarHistorial_()` mantiene lectura completa de `MOVIMIENTOS` en cálculo en frío (punto 2.4)**: en vez de recortar solo las últimas N filas de `MOVIMIENTOS`, se mantuvo la lectura completa porque en el libro pueden coexistir movimientos recientes con `fecha_negocio` distinta o anulaciones con `id_movimiento_ref` apuntando a movimientos anteriores; la aceleración se logra igualmente sirviendo el listado desde `CacheService` (keyed con `DATOS_VERSION`) y con `apiArranque` / `version_conocida`.
4. **Excepción `meta` en `apiObtenerFiabilidad` (`_APIS_LECTURA_SIN_META_` en `src/Código.js`)**: la prueba preexistente [test/t061_limpieza.test.js#L199](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/test/t061_limpieza.test.js#L199) compara dos llamadas consecutivas a `apiLlamar(..., 'apiObtenerFiabilidad', ...)` con `assert.deepStrictEqual`. Si `apiObtenerFiabilidad` devolviera `meta: { ms, lecturas, version_datos }` con un `ms` distinto entre la 1ª y 2ª llamada, rompería esa aserción existente; por ello `apiObtenerFiabilidad` sí soporta `version_conocida` (`{ sin_cambios: true }`) y escribe el `[tiempo]` en log, pero omite `meta` de su objeto respuesta.
5. **Orden de cálculo en `_adjuntarRespuestaEscritura_` (`src/Código.js`) y protección en `SLApp.aplicarRespuestaEscritura` (`src/Index.html` / `src/ui/app.html`)**: en `_adjuntarRespuestaEscritura_` se calcula `cierre` antes que `inicio` para que `Inicio.cierre` refleje el mismo estado precalculado; y en cliente se excluyen `apiArranque` y `apiObtenerFichaVariedad` en `aplicarRespuestaEscritura` (además de exigir `!Array.isArray(res.movimientos) && Array.isArray(res.movimientos.grupos)`) porque `apiObtenerFichaVariedad` devuelve una propiedad `movimientos: [...]` que sobrescribiría la caché global de Movimientos si se tratase como respuesta de escritura.
6. **Arreglo de reloj fijo en [test/t063_cierre_e_inicio.test.js](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/test/t063_cierre_e_inicio.test.js) (prueba `2a`)**: fallaba previamente en `main` a partir de otro día del calendario porque `ImportacionService._aplicarLoteConConfeccion_` ([src/importacion/ImportacionService.js#L1140](file:///c:/Users/juani/PROYECTOS/STOCK%20LIGHT%20NUEVO/src/importacion/ImportacionService.js#L1140)) usa `new Date().toISOString()` en lugar de `this.reloj`. Según lo pedido, sin tocar producción ni modificar ninguna aserción, se envolvió la prueba `2a` con un `RelojFijoDate` fijado en `'2026-12-03T21:00:00.000Z'` y restaurado en `finally`.
7. **`INICIO_CACHE_ESQUEMA = '8'` y píldora `Actualizando…` en capturas**: se subió la versión de esquema local para invalidar fotos antiguas previas a T-066; en las capturas inmediatas tras cambiar de vista (<15 ms), la píldora fija `Actualizando…` aparece visible arriba a la derecha durante los `1.500 ms` de latencia simulada del servidor en segundo plano sin alterar la altura ni el layout de la pantalla.
