# T-074 — Informe de entrega: Endurecer para producción

## Resumen
- Rama `ticket/T-074-endurecer-produccion` creada desde `main` (`d2980ac`, tras `T-074: ticket` sobre `a887619`) y subida a `origin` sin fusionar ni desplegar.
- Privatizadas con sufijo `_` todas las funciones internas/de configuración que quedaban expuestas en Apps Script y protegida `copiaDiariaProgramada` comprobando que no hay usuario activo distinto del propietario antes de delegar en `copiaDiariaProgramada_()`.
- Corregidos `MovementService.registrarAjuste` (respeta `fecha_negocio` y `this.reloj`), `FichaVariedadService` (acepta `options.clock` además de `options.reloj`) e `ImportacionService` (usa `this._ahoraIso_()` ligado a `this.reloj`).
- Añadido `[inicio] <nombreApi>` en `apiLlamar` (`src/Código.js`), descarte a los 60 s de la precarga en segundo plano (`src/ui/app.html`) y completado `docs/PUESTA_EN_MARCHA.md`.
- Pruebas: `node test/run_all.js` (**78/78 suites, 764 pruebas, 0 fallos**) y `node test/run_all_fechas.js` (+1d, +7d, +30d: **78/78 suites, 764 pruebas, 0 fallos**).

## Lista de funciones renombradas
| Antes | Después | Archivo |
| :--- | :--- | :--- |
| `getSpreadsheetIdConfig` | `getSpreadsheetIdConfig_` | `src/Config.js` |
| `setSpreadsheetIdConfig` | `setSpreadsheetIdConfig_` | `src/Config.js` |
| `getDriveFolderIdConfig` | `getDriveFolderIdConfig_` | `src/Config.js` |
| `setDriveFolderIdConfig` | `setDriveFolderIdConfig_` | `src/Config.js` |
| `resolveDatabaseSpreadsheet` | `resolveDatabaseSpreadsheet_` | `src/Config.js` |
| `getFuenteEntradasConfig` | `getFuenteEntradasConfig_` | `src/Config.js` |
| `setFuenteEntradasConfig` | `setFuenteEntradasConfig_` | `src/Config.js` |
| `getFechaCorteImportacionConfig` | `getFechaCorteImportacionConfig_` | `src/Config.js` |
| `setFechaCorteImportacionConfig` | `setFechaCorteImportacionConfig_` | `src/Config.js` |
| `_resolveOperationalSafetyService` | `_resolveOperationalSafetyService_` | `src/Código.js` |
| `extractViaDriveDocsOcr` | `extractViaDriveDocsOcr_` | `src/DriveService.js` |
| `copiaDiariaProgramada` (cuerpo directo) | `copiaDiariaProgramada()` (guarda `Session`) → `copiaDiariaProgramada_()` | `src/Código.js` |

*(En `Config.js` y `DriveService.js`, `module.exports` en Node conserva alias con los nombres anteriores únicamente para mantener intactas las pruebas Node existentes sin debilitar ninguna, sin exponer símbolos globales en Apps Script V8.)*

## `git status`
```text
On branch ticket/T-074-endurecer-produccion
Untracked files:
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
  logs/T-074/informe.md
```
*(Los ficheros previos de `docs/tickets/T-069-ref-*.png` y `logs/T-*/{fusion,despliegue}.md` ya estaban sin seguimiento antes de empezar y no se han tocado.)*

## `git log --oneline -5`
```text
727cdc9 T-074: endurecer superficie, reloj de pruebas, precarga y puesta en marcha
d2980ac T-074: ticket
a887619 T-073: informe
157519b T-073: exportar, previsualizar e importar configuracion
ddc6211 T-073: ticket
```

## Dudas
1. **Archivo fuera de «Archivos previstos» — `docs/API_PUBLICA.md`:** actualizado para retirar las funciones privatizadas con `_` (`*Config_`, `resolveDatabaseSpreadsheet_`, `_resolveOperationalSafetyService_`, `extractViaDriveDocsOcr_`) y documentar la guarda de `copiaDiariaProgramada`.
2. **Archivo nuevo auxiliar fuera de «Archivos previstos» — `test/helpers/fake_date_preload.js`:** script mínimo cargado con `NODE_OPTIONS=--require ./test/helpers/fake_date_preload.js` desde `test/run_all_fechas.js` para desplazar `Date` (+1, +7 y +30 días) en todos los subprocesos que lanza `test/run_all.js`.
3. **Funciones privatizadas adicionales no nombradas explícitamente en el texto del ticket — `_resolveOperationalSafetyService_` (`src/Código.js`) y `extractViaDriveDocsOcr_` (`src/DriveService.js`):** no tenían sufijo `_` aunque eran auxiliares internos (el segundo usa `Drive` y `DocumentApp`); se renombraron junto con `setSpreadsheetIdConfig_` y `setDriveFolderIdConfig_` (`src/Config.js`) para que la prueba estática de superficie (`test/t074_superficie.test.js`) cubra todo `src/`.
4. **Alias solo en `module.exports` de Node (`src/Config.js` y `src/DriveService.js`):** exportados los nombres anteriores apuntando a las funciones `*_` para que `test/t023_superficie.test.js`, `test/persistence_runtime.test.js` y `test/fase8_1_prueba_real_aislada.test.js` sigan pasando sin modificar ni debilitar pruebas existentes; en Google Apps Script V8 (`module` no definido) no existen como funciones globales.
5. **Lista de `ADMIN_EDITOR_LEGACY` y `PURE_WHITELIST` en `test/t074_superficie.test.js`:** las funciones de editor existentes que ya exigen `exigirPropietario_()` pero no empiezan por `admin` (`initDatabase`, `crearUsuario`, `sembrarCatalogo`, etc.) y las funciones puras sin efectos de estado (`InventoryEngine`, `Libro`, `Catalogo`, parsers, normalizadores) se listan explícitamente; cualquier función nueva fuera de esas listas falla la prueba.
6. **Correcciones de reloj en `src/` fuera de la lista corta inicial:** además de `MovementService.registrarAjuste` (`fecha_negocio` y `this.reloj`) y `FichaVariedadService` (`options.clock`), se añadió `_ahoraIso_()` basado en `this.reloj` en `ImportacionService.js` (usado en `_aplicarLoteConConfeccion_`, `_registrarVersionesModificadas_`, `confirmar` y documentos solo excluidos).
7. **Nota sobre `copiaDiariaProgramada()` en apps con `access: ANYONE`:** la comprobación implementada sigue literalmente la especificación del ticket (`Session.getActiveUser().getEmail()` vacío o igual al propietario); en Apps Script con `access: ANYONE` (cualquier cuenta de Google), un usuario distinto del propietario autenticado en navegador tendrá `active` distinto de vacío y del propietario y será rechazado.

## Corrección

Privatización completa del disparador diario de copias (`copiaDiariaProgramada_`), sustituyendo la guarda con `Session` en una función pública `copiaDiariaProgramada()` (ineficaz en cuentas Gmail sin Workspace con `executeAs: USER_DEPLOYING`, donde `Session.getActiveUser().getEmail()` devuelve `""` para otros usuarios).

### Cambios por archivo (commit `0444b73`)
- `src/BackupService.js` (L460–490): actualizado JSDoc; `instalarCopiaDiaria_` borra los disparadores cuyo `getHandlerFunction()` sea `'copiaDiariaProgramada'` o `'copiaDiariaProgramada_'`, crea el disparador diario con `'copiaDiariaProgramada_'` a las 23:00 y devuelve `{ ok: true, handler: 'copiaDiariaProgramada_', hora: 23 }`.
- `src/Instalacion.js` (L185): en `adminInstalarStockLight`, `yaInstalada` solo se cumple si existe un disparador con handler `'copiaDiariaProgramada_'`; si solo existe el antiguo `'copiaDiariaProgramada'`, se invoca `instalarCopiaDiaria_` para sustituirlo.
- `src/Código.js` (L420, L589–611 anteriores, L4929): actualizado el comentario de `adminInstalarCopiaDiaria`; eliminada la función pública `copiaDiariaProgramada()` (queda únicamente `copiaDiariaProgramada_()`); en `module.exports` se exporta `copiaDiariaProgramada_` en lugar de `copiaDiariaProgramada`.
- `docs/PUESTA_EN_MARCHA.md` (L180–182): actualizado el handler mostrado a `copiaDiariaProgramada_` y añadida la nota: «Tras desplegar esta versión en un entorno que ya tenía la copia diaria, ejecutar una vez `adminInstalarCopiaDiaria()` desde el editor.»
- `docs/API_PUBLICA.md` (L23–25, L266): actualizada la nota de cabecera indicando que `doGet` es la única excepción sin sesión y que `copiaDiariaProgramada_` es interna privada; retirada la fila pública `ESCRITURA` de `copiaDiariaProgramada` y documentada `copiaDiariaProgramada_` como `INTERNA` en `src/Código.js`.
- `logs/T-074/tests.txt`: salida completa de `node test/run_all.js` tras la corrección (77/78 suites OK, 759 pruebas superadas, 1 fallo de rendimiento en `t024_inicio.test.js` #3).

### Pruebas cambiadas línea a línea
- `test/t018_copias.test.js`:
  - L284: `assert.strictEqual(mocks.triggers[0].getHandlerFunction(), 'copiaDiariaProgramada');` → `'copiaDiariaProgramada_'`.
  - L336: `codigo.copiaDiariaProgramada()` → `codigo.copiaDiariaProgramada_()`.
  - L351: `codigo.copiaDiariaProgramada()` → `codigo.copiaDiariaProgramada_()`.
  - L367: `codigo.copiaDiariaProgramada()` → `codigo.copiaDiariaProgramada_()`.
  - L389: `codigo.copiaDiariaProgramada()` → `codigo.copiaDiariaProgramada_()`.
  - L390: `codigo.copiaDiariaProgramada()` → `codigo.copiaDiariaProgramada_()`.
  - L408 (prueba 9): `'copiaDiariaProgramada'` → `'copiaDiariaProgramada_'` en la lista exigida en `docs/API_PUBLICA.md`.
- `test/t020_acceso.test.js`:
  - L203–210: actualizado el comentario sobre `doGet` y la privacidad de `copiaDiariaProgramada_`, y cambiado `FUNCIONES_SIN_SESION_DE_DISENO = ['doGet', 'copiaDiariaProgramada']` → `['doGet']`.
  - L558–564 (prueba 5.3): renombrada a `'5.3 La única función LECTURA/ESCRITURA exenta de sesión es doGet'`, mantiene `clasificaciones.doGet === 'LECTURA'`, exige `assert.strictEqual(clasificaciones.copiaDiariaProgramada, undefined)` y `assert.deepStrictEqual([...FUNCIONES_SIN_SESION_DE_DISENO].sort(), ['doGet'])`.
- `test/t074_superficie.test.js`:
  - L7–9: actualizado el comentario descriptivo de la prueba 3.
  - L35–41 (`ENTRY_ALLOWLIST`): eliminada `'copiaDiariaProgramada'`.
  - L204–207 (`analizarSuperficieSegura`): eliminada la excepción de comprobación de `Session` para `'copiaDiariaProgramada'`.
  - L276–363 (prueba 3): sustituye la comprobación con `Session` por:
    - L296–303: añade un disparador antiguo simulado (`'copiaDiariaProgramada'`) e implementa `deleteTrigger` real sobre `triggers`;
    - L337–345 (3a): verifica que `adminInstalarCopiaDiaria()` devuelve `handler: 'copiaDiariaProgramada_'`, borra el disparador antiguo y deja `triggers.length === 1` con `'copiaDiariaProgramada_'`;
    - L347–351 (3b): verifica en todos los `.js` de `src/` que no existe ninguna función global `copiaDiariaProgramada` ni `codigo.copiaDiariaProgramada`;
    - L353–356 (3c): ejecuta `codigo.copiaDiariaProgramada_()` con los servicios simulados y comprueba que crea la copia (`copiasCreadas === 1`).

### `git log --oneline -5`
```text
0444b73 T-074: copia diaria con disparador privado
97622b1 T-074: informe
727cdc9 T-074: endurecer superficie, reloj de pruebas, precarga y puesta en marcha
d2980ac T-074: ticket
a887619 T-073: informe
```

### `git status`
```text
On branch ticket/T-074-endurecer-produccion
Your branch is ahead of 'origin/ticket/T-074-endurecer-produccion' by 1 commit.
  (use "git push" to publish your local commits)

Changes not staged for commit:
  (use "git add <file>..." to include in what will be committed)
  (commit or discard)

	modified:   logs/T-074/informe.md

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
```

### Dudas
1. **Fallo de umbral de rendimiento en `test/t024_inicio.test.js` #3 (`Rendimiento: con 5.000 movimientos apiObtenerInicio tarda < 2 s`):** sin haber tocado `InicioService.js` ni `t024_inicio.test.js` (ni su umbral de 2000 ms), la prueba #3 superó el límite de `2000 ms` en todas las ejecuciones de esta sesión:
   - `node test/run_all.js` (primera ejecución): **2568 ms** (`apiObtenerInicio` 2566 ms); 77/78 suites OK (759 pruebas superadas de 764 totales).
   - `node test/run_all.js` (segunda ejecución, guardada en `logs/T-074/tests.txt`): **2324 ms** (`apiObtenerInicio` 2324 ms); 77/78 suites OK (759 pruebas superadas de 764 totales, tiempo total 122.52 s frente a 42.90 s en `97622b1`, donde `t024_inicio.test.js` tardó 0.82 s).
   - `node test/t024_inicio.test.js` en solitario: **2194 ms** en el primer intento y **2379 ms** en el segundo.
   - `node test/run_all_fechas.js` (+1 día): **2334 ms** en `t024_inicio.test.js` #3; las otras 77 suites de esa pasada completaron sin fallos y el script se detuvo al fallar la primera iteración (+1d).
   - **Causa de entorno:** el equipo operó durante esta sesión bajo el plan de energía `Equilibrado` (`381b4222-f694-41f0-9685-ff5bb260df2e`) con reloj de CPU limitado a `2400 MHz` (`CurrentClockSpeed: 2400`, `MaxClockSpeed: 2400`), lo que ralentizó la ejecución completa de Node ~2.85× respecto a `97622b1`.
2. **Alcance adicional autorizado en esta corrección:** `src/Instalacion.js`, `test/t018_copias.test.js` y `test/t020_acceso.test.js` se modificaron según las reglas expresas recibidas para mantener coherente la eliminación de `copiaDiariaProgramada` y la transición al disparador privado `copiaDiariaProgramada_`.
3. **Clasificación `INTERNA` de `copiaDiariaProgramada_` en `docs/API_PUBLICA.md`:** registrada en la tabla de funciones con clasificación `INTERNA` (y documentada en el encabezado) para que `t018_copias.test.js` prueba 9 y `t020_acceso.test.js` prueba 5.3 + cobertura pasen sin añadir nuevas excepciones.
