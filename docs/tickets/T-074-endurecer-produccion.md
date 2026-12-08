# T-074 — Endurecer para producción (resultado de la auditoría del 08/12)

**Agente:** Antigravity · **Carpeta:** A · **Rama:** `ticket/T-074-endurecer-produccion`, desde `main` **con T-073 fusionado**. Toca `Código.js` y `Config.js`, así que va en fila detrás de T-073.
Sensible: **alta** en seguridad, **baja** en datos (no cambia la lógica del stock).

## 1. Seguridad: funciones globales accesibles sin sesión (ROJO)
La aplicación web se publica con `access: ANYONE` y `executeAs: USER_DEPLOYING`. **Cualquier función global cuyo nombre no termine en `_` se puede llamar desde el navegador con `google.script.run`, sin pasar por `apiLlamar` ni por la sesión.** Hoy hay varias con efectos:
- `setFechaCorteImportacionConfig` y `setFuenteEntradasConfig` (Config.js): **cambian la configuración sin sesión**. Cambiar la fecha de corte haría que una importación salte líneas;
- `copiaDiariaProgramada`: crea copias de seguridad;
- `getSpreadsheetIdConfig`, `getDriveFolderIdConfig`, `getFuenteEntradasConfig`, `getFechaCorteImportacionConfig` y `resolveDatabaseSpreadsheet`: dan información interna.

**Qué hacer:**
1. Renombra a privadas (sufijo `_`) todas las funciones globales que no deban llamarse desde el navegador, y actualiza sus llamadas.
   - Los disparadores **sí** funcionan con nombres privados (comprobado en DEV el 08/12 con `ejecutarAuditoriaDiaria_`). Para `copiaDiariaProgramada`, que ya tiene un disparador instalado con ese nombre, deja una función pública mínima que solo compruebe que la llama un disparador (sin sesión de usuario: `Session.getActiveUser().getEmail()` vacío o igual al propietario; si no, que lance error) y llame a la privada. Así no hay que reinstalar el disparador.
   - Las `admin*` siguen públicas, porque se ejecutan desde el editor, pero todas deben empezar por `exigirPropietario_()`.
   - Las funciones puras (parsers, normalizadores, motor) pueden quedarse públicas solo si no leen ni escriben nada (Spreadsheet, Properties, Drive, Mail, UrlFetch, Cache, Lock, Script).
2. **Prueba estática nueva** (`test/t074_superficie.test.js`): recorre todos los `.js` de `src/` y, para cada `function nombre(` global sin `_`, exige que se cumpla una de estas:
   - está en la lista de API que pasan por la sesión (`PERMISOS_API` o equivalente) y llama a `exigirSesionApi_`;
   - es `admin*` y llama a `exigirPropietario_`;
   - es `doGet`, `apiLlamar`, `apiEntrar`, `apiEstablecerPin`, `apiComprobarSesion` o `apiSalir`;
   - está en una **lista blanca de funciones puras**, y su cuerpo no contiene `SpreadsheetApp|PropertiesService|DriveApp|ScriptApp|MailApp|UrlFetchApp|CacheService|LockService|Session|new SheetsRepository`.

   Una función nueva que no cumpla ninguna hace fallar la prueba.

## 2. Pruebas que dependen de la fecha real (ROJO)
El 08/12 fallan 3 suites en `main` que pasaban el 07/12: `t055` (prueba 12), `t068` (3 y 3b) y `t069` (1). Con el reloj puesto en el 07/12 pasan todas. Así no se puede confiar en la suite.
- **Qué hacer:** que todas las pruebas usen un reloj fijo (inyectado con `reloj`/`clock`, o la fecha explícita en las operaciones), nunca `new Date()` sin argumentos. Allí donde el código de `src/` usa `new Date()` y no el `this.reloj` del servicio (por ejemplo, `ImportacionService._aplicarLoteConConfeccion_`, o la fecha de negocio por defecto de `registrarAjuste`), pásalo al reloj inyectado **sin cambiar el comportamiento en producción**.
- **Aceptación:** `node test/run_all.js` pasa con la fecha real y también con el reloj del sistema adelantado 1, 7 y 30 días. Añade `test/run_all_fechas.js` que lo compruebe forzando `Date` (como en `/tmp/fakedate.js`: una subclase de `Date` con desplazamiento).

## 3. Ejecución larga sin explicar (ÁMBAR)
El 08/12 a las 13:17, una llamada en segundo plano (`apiObtenerProductosAjustes`, la precarga de Ajustes para ADMIN) superó los 6 minutos de Apps Script. Medida a mano, la función tarda 45 ms más 4 s de lecturas. Para poder diagnosticar la próxima vez:
1. `apiLlamar` registra con `console.log` **al empezar** `[inicio] <nombreApi>` y al terminar `[tiempo] <nombreApi> <ms>`. Hoy solo se escribe al terminar, así que una llamada colgada no dice cuál es.
2. En el cliente, las llamadas de precarga en segundo plano se descartan a los 60 s (sin reintentar) y no bloquean nada.

## 4. Guía de puesta en marcha (ÁMBAR)
En `docs/PUESTA_EN_MARCHA.md`, añade en su orden:
- `adminInstalarCopiaDiaria()`;
- `adminInstalarAuditoriaDiaria()`;
- la clave de API del asistente (dónde se pone, nunca en el código);
- el paso de T-073 (copiar la configuración desde DEV);
- un **simulacro de restauración** siguiendo `docs/RESTAURAR_COPIA.md`, sobre una copia y no sobre la hoja viva.

## Archivos previstos
- **Existentes:**
  - `src/Config.js`, `src/Código.js`, `src/BackupService.js`, y los archivos donde se renombren funciones y sus llamadas;
  - `src/ui/app.html`: solo el descarte a los 60 s de la precarga;
  - las pruebas que hoy usan la fecha real;
  - `docs/PUESTA_EN_MARCHA.md`.
- **Nuevos:** `test/t074_superficie.test.js` y `test/run_all_fechas.js`.
- Cualquier otro, en «Dudas».

## Aceptación
1. La prueba estática de superficie pasa, y falla si se añade una función global nueva con `PropertiesService` sin guarda (inclúyelo como caso negativo).
2. `node test/run_all.js` con 0 fallos con la fecha real, y `node test/run_all_fechas.js` con 0 fallos.
3. Ninguna prueba existente se debilita.
4. El disparador `copiaDiariaProgramada` sigue funcionando sin reinstalarlo (prueba con `ScriptApp` y `Session` simulados).

## Entrega
Rama `ticket/T-074-endurecer-produccion`. Informe en `logs/T-074/informe.md`, con:
- la lista de funciones renombradas;
- `git status`;
- `git log --oneline -5`;
- «Dudas».

No fusionar ni desplegar.
