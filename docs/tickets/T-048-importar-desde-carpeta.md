# T-048 — Importación automática desde una carpeta de Google Drive

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-048-importar-desde-carpeta`, desde `main` **después de fusionar T-047**
Sensible: **SÍ** (escribe stock sin que nadie pulse «Confirmar»). Especificación: 29/11/2026. Rúbrica: A3, B6, B8.

## Por qué
- El responsable exporta los informes de recepciones y ventas de Hispatec **desde el servidor Windows** donde trabaja con el ERP. Hoy tiene que exportarlos, abrir la app, soltarlos y confirmar. Para que el stock esté al día durante el día (los comerciales consultan antes de vender cada palé) tendría que hacerlo varias veces.
- Plan: en el servidor se instala **Google Drive para ordenadores** con una carpeta sincronizada; el responsable **exporta los CSV a esa carpeta** y la app los importa sola cada 15 minutos.
- La importación ya es segura para esto: lo ya importado se salta (dedup por albarán), las ventas sin stock quedan en Pendientes y se aplican solas (T-026), los albaranes cambiados en Hispatec quedan para revisar (T-027), la fecha de corte (T-037), las exclusiones (T-031) y el formato agrupado (T-044) se respetan.

## Reglas
1. **Configuración:**
   - propiedad `CARPETA_IMPORTACION_ID`; `adminConfigurarCarpetaImportacion(idOUrl)` (ADMIN) acepta el id o la URL de la carpeta, comprueba que existe y que el script puede leerla, y crea dentro las subcarpetas **«Importados»** y **«Con avisos»** si no existen;
   - `adminInstalarImportacionAutomatica()` (ADMIN) crea **un único** activador de tiempo cada 15 minutos que llama a `importarDesdeCarpeta_()`; si ya existe, no crea otro. `adminQuitarImportacionAutomatica()` lo borra.
2. **`importarDesdeCarpeta_()`** (sin sesión de usuario: solo la llama el activador o la API del punto 6):
   - toma el **bloqueo de importación** (el mismo que la importación manual, `LockService`); si está ocupado, sale sin hacer nada;
   - lista los archivos `.csv` de la carpeta raíz (no de las subcarpetas);
   - **orden:** primero todos los de RECEPCIONES y después los de VENTAS (detectados por cabecera, no por nombre); dentro de cada tipo, del más antiguo al más nuevo;
   - lectura del texto: UTF-8; si aparece el carácter de sustitución (`�`), reintenta como `Windows-1252`;
   - para cada archivo: `previsualizar` y `confirmar` con el mismo `ImportacionService` que la pantalla, usuario `Importación automática`;
   - **después** mueve el archivo a «Importados» con el nombre `AAAA-MM-DD_HHMM_<nombre original>`; si la vista previa da error de lectura o la confirmación falla, lo mueve a «Con avisos» y **no escribe nada** de ese archivo;
   - un archivo con 0 documentos nuevos (todo ya importado) va a «Importados» sin error.
3. **Registro** en la hoja nueva `IMPORTACION_AUTO` (solo añadir): `fecha_hora, archivo, tipo_csv, resultado (OK|SIN_CAMBIOS|CON_AVISOS|ERROR), documentos_nuevos, pendientes, modificados_en_erp, mensaje, id_importacion`.
4. **Lo que nunca hace sola:** aplicar versiones nuevas de albaranes cambiados (siguen en Pendientes para revisar), resolver pendientes por su cuenta (solo el reintento normal de T-026), ni tocar la configuración.
5. **Avisos visibles:**
   - Inicio: línea discreta «Importado automáticamente a las HH:MM» (última fila OK o SIN_CAMBIOS) y, si la última ejecución dejó algo en «Con avisos» o con albaranes cambiados, un aviso ámbar con enlace a Importar.
   - Pantalla Importar: bloque «Carpeta de importación» con las últimas 10 filas de `IMPORTACION_AUTO` y el botón **«Importar ahora desde la carpeta»**.
   - Cierre (T-043): los pasos 1 y 2 se marcan igual que con la importación manual (ya leen IMPORTACIONES).
6. **API** `apiImportarDesdeCarpeta()` (ESCRITURA, ENCARGADO) para el botón; `apiListarImportacionAuto()` (LECTURA). Guardas de T-020.
7. **Permisos de Google:** acceder a la carpeta necesita el permiso de Drive. Usa `DriveApp` y documenta en `docs/PUESTA_EN_MARCHA.md` que, tras desplegar, el propietario debe ejecutar una vez `adminConfigurarCarpetaImportacion` desde el editor para autorizarlo.
8. **Guía para el servidor** (`docs/GUIA_USO.md`, sección nueva «Importación automática»): instalar Google Drive para ordenadores en el servidor Windows con la cuenta del propietario, crear la carpeta «Stock Light · Importar» en Mi unidad, exportar desde Hispatec los informes de **recepciones del día** y **ventas de hoy a mañana** a esa carpeta (el nombre del archivo da igual), y no tocar las subcarpetas.

## Aceptación
1. **Prueba nueva** (DriveApp simulado): carpeta con un CSV de ventas y otro de recepciones (datos inventados) → se importan **primero las recepciones** aunque el de ventas sea más antiguo; ambos acaban en «Importados» con el prefijo de fecha; dos filas OK en `IMPORTACION_AUTO`.
2. **Prueba nueva:** el mismo CSV dejado dos veces → la segunda vez `SIN_CAMBIOS`, sin documentos nuevos y stock igual.
3. **Prueba nueva:** CSV ilegible → «Con avisos», fila ERROR, **ninguna escritura** en MOVIMIENTOS ni DOCUMENTOS.
4. **Prueba nueva:** CSV en Windows-1252 con Ñ y tildes → se lee igual que en UTF-8.
5. **Prueba nueva:** con el bloqueo ocupado, la ejecución sale sin tocar nada.
6. **Prueba nueva:** albarán cambiado respecto a lo importado → queda como modificado para revisar; la ejecución automática no aplica la versión nueva.
7. **Prueba nueva:** `adminInstalarImportacionAutomatica` dos veces → un solo activador. Funciones admin sin ser propietario → «reservada al administrador»; API sin sesión → «Acceso no autorizado».
8. **Invariantes (30 semillas):** trocear un día real inventado en varios CSV y dejarlos en distinto orden y en varias rondas da **el mismo stock** que importarlo de una vez; consistencia del libro.
9. Apps Script: nada de campos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-048/tests.txt`.

## Archivos previstos
`src/importacion/ImportacionCarpetaService.js` (nuevo), `src/Código.js`, `src/Repository.js` (hoja `IMPORTACION_AUTO`), `src/InicioService.js` (solo la línea y el aviso), `src/ui/importar.html`, `src/ui/app.html`, `src/appsscript.json` (si hace falta declarar el permiso), `docs/API_PUBLICA.md`, `docs/PUESTA_EN_MARCHA.md`, `docs/GUIA_USO.md`, `DATA_MODEL.md`, `test/helpers/` (DriveApp simulado), `test/t048_importar_carpeta.test.js` (nuevo), `docs/tickets/T-048-importar-desde-carpeta.md`, `logs/T-048/*`.

**No cambies** `ImportacionService` (se usa tal cual), el motor ni el cuadre. **Nada de datos reales.**

## Entrega
`logs/T-048/informe.md`: resumen de 5 líneas, `git status`, `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido.
