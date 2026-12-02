# Informe — T-056a («Pregúntale», solo lectura)

## Resumen
- **Rama:** `ticket/T-056a-preguntale` (desde `main` = `77ac734`).
- **Commits:** `2cdfb83` (ticket revisado) y `2eb82f6` (implementación, pruebas, docs y logs) + este informe.
- **Pruebas:** `node test/run_all.js` → **64 suites superadas, 633 pruebas superadas, 0 fallos** (622 previas + 11 nuevas en `test/t056a_preguntale.test.js`; salida completa en `logs/T-056a/tests.txt`).
- **Aceptación:** 12/12 puntos cumplidos y verificados en `logs/T-056a/aceptacion.md` (núcleo portable sin servicios de Apps Script, 10 herramientas de solo lectura incluidas `recetas` y `confecciones`, `LOG_IA` única hoja escrita bajo `LockService`, topes de gasto/hora, errores HTTP, guardas T-020, UI en buscador/panel/Ajustes).
- **Dudas:** ningún archivo tocado fuera de «Archivos previstos»; ver sección «Dudas» abajo con los 6 matices de implementación.

## Archivos tocados
**Nuevos:**
- `docs/tickets/T-056a-preguntale.md` (primer commit `2cdfb83`)
- `src/agente/AgenteNucleo.js`
- `src/agente/HerramientasAgente.js`
- `src/agente/AgenteService.js`
- `test/t056a_preguntale.test.js`
- `logs/T-056a/tests.txt`
- `logs/T-056a/aceptacion.md`
- `logs/T-056a/informe.md`

**Existentes (todos dentro de «Archivos previstos»):**
- `src/Repository.js` (solo `LOG_IA` en `SCHEMA_DEFINITIONS`)
- `src/Código.js` (solo `_resolveAgenteService_` y las 4 API nuevas al final del archivo + exportaciones)
- `src/Seguridad.js` (registro de las 4 API nuevas en `PERMISOS_API`)
- `src/ui/buscar.html`
- `src/ui/comun.html`
- `src/ui/app.html`
- `docs/API_PUBLICA.md`
- `docs/GUIA_USO.md`

*(Ningún archivo fuera de «Archivos previstos» fue modificado; `src/Recetas.js`, `src/InicioService.js`, `src/FichaVariedadService.js`, `src/OperacionesService.js`, `src/CierreService.js`, `src/importacion/PendientesService.js` y `src/appsscript.json` permanecen intactos.)*

## Número de pruebas
- Suites ejecutadas: **64** (64 superadas, 0 fallidas)
- Pruebas superadas: **633** (0 fallos; 11 nuevas en `test/t056a_preguntale.test.js`)

## `git status`
```text
On branch ticket/T-056a-preguntale
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```
*(Los 3 archivos `logs/T-008/fusion.md`, `logs/T-009/fusion.md` y `logs/T-024/fusion.md` ya existían sin seguimiento en el directorio de trabajo antes de iniciar T-056a y no se han tocado ni subido.)*

## `git log --oneline -5`
```text
2eb82f6 feat(T-056a): asistente Preguntale solo lectura con herramientas recetas y confecciones
2cdfb83 T-056a: ticket revisado tras T-055
77ac734 docs(T-055): actualizar informe con fix de cobertura por linea
7870a6c fix(T-055): sumar cobertura por LINEA en recetas FIJO con varias lineas por albaran
c7a7992 docs(T-055): informe final, auditoria D3 y dudas
```

## Dudas
Ningún archivo fue modificado fuera de «Archivos previstos». Se listan a continuación los detalles de implementación que conviene revisar:
1. **`src/appsscript.json` no modificado:** el manifiesto actual no declara `oauthScopes`, por lo que Google Apps Script deduce automáticamente el permiso `https://www.googleapis.com/auth/script.external_request` al detectar `UrlFetchApp.fetch` en `src/agente/AgenteService.js`. Añadir un bloque `oauthScopes` incompleto habría podido romper permisos existentes de Sheets/Drive/Gmail; si en el futuro se fijan `oauthScopes` explícitos, habrá que incluir `script.external_request`.
2. **Posición de `LOG_IA` en `SCHEMA_DEFINITIONS` (`src/Repository.js`):** se colocó inmediatamente antes de `USUARIOS` (en lugar de al final) para respetar la invariante exigida por `t020_acceso`, `t040_cuadre` y `t043_cierre` de que `USUARIOS` es siempre la última hoja del esquema.
3. **Creación bajo demanda de `LOG_IA` (`AgenteService._asegurarHojaLogIa_`):** si la hoja de cálculo en producción aún no ha ejecutado `initDatabase()` tras desplegar T-056a, `AgenteService` crea únicamente la hoja `LOG_IA` con su cabecera antes de escribir la fila, sin invocar `provisionDatabase()` para no tocar ninguna otra hoja.
4. **Guarda de sesión y rol en `apiEstadoAgente` y `apiConfigurarAgente`:** ambas comprueban primero `exigirSesionApi_()` (exigido por `t020_acceso.test.js` para toda entrada de `PERMISOS_API`) y después `if (rolActual_() !== 'ADMIN') throw new Error('Operación reservada al administrador')`, igual que las API de administración de T-055 (`apiListarRecetas`, `apiGuardarReceta`).
5. **Enriquecimiento de solo lectura en `HerramientasAgente.js`:** `buscar(texto)` complementa `OperacionesService.buscar` con listas cortas de `clientes` y `proveedores` desde `DOCUMENTOS`/`CAPAS_FIFO`, y `movimientos(...)` incluye un respaldo por código crudo de `motivo_ajuste` (`A_CONFECCION`, `CONFECCION`, `RECUENTO`…) cuando el filtro `texto` busca directamente por ese motivo.
6. **Selección móvil en `src/ui/buscar.html`:** se evitó que el filtro móvil (`window.innerWidth < 1024`) sustituyese la fila de tipo `asistente` por la primera variedad, y se aseguró `min-height: 44px` en `.sl-buscar-item`.

## Corrección 1
Endurecimiento frente a datos del navegador en el agente (`ticket/T-056a-preguntale`):
- **`reloj` (`src/agente/AgenteService.js`):** `_agenteRelojValido_`, `_agenteAhoraDate_` y `_agenteHoyMes_` solo aceptan `Date` válido o `function`; cualquier texto o número (únicos tipos serializables por JSON desde el navegador) se ignora y usa la hora real del servidor.
- **`limites` (`src/agente/AgenteNucleo.js`):** `ejecutarConversacion_` acota `maxVueltas`, `maxMs`, `maxCaracteresResultado`, `maxHistorial` y `maxTokensRespuesta` con `Math.min` respecto a `AGENTE_LIMITES_DEFECTO_` (solo pueden reducirse, nunca subirse).
- **Pregunta (`src/agente/AgenteService.js`):** `preguntar` recorta la pregunta a 1.000 caracteres antes de enviarla al modelo y registrarla.
- **Modelo (`src/agente/AgenteService.js`, `src/ui/app.html`, `test/t056a_preguntale.test.js`):** actualizado `claude-sonnet-4-5` a `claude-sonnet-5-5` en `AGENTE_MODELOS_DISPONIBLES_`, `AGENTE_PRECIOS_DEFECTO_`, `app.html` y pruebas; `configurar` rechaza cualquier modelo fuera de `AGENTE_MODELOS_DISPONIBLES_` lanzando exactamente `Modelo no permitido`.
- **Pruebas:** 3 pruebas nuevas (#12 reloj texto/número con tope agotado y recorte a 1.000, #13 límites inflados cortados en 6 vueltas, #14 `apiConfigurarAgente({ modelo: 'otro' })` → `Modelo no permitido`). `node test/run_all.js` → **64 suites, 636 pruebas superadas, 0 fallos** (`logs/T-056a/tests.txt`).
- **Dudas (Corrección 1):** ninguna (todos los cambios corresponden exactamente a los puntos pedidos).
