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
