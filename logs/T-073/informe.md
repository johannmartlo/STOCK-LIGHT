# T-073 — Informe de entrega: Copiar configuración (DEV -> PROD)

## Resumen
- Rama `ticket/T-073-copiar-configuracion` desde `main` (`ddc6211`, tras `T-073: ticket` sobre `15e8484`), implementada y subida sin fusionar ni desplegar.
- Implementado `src/ConfiguracionService.js` y expuestas en `src/Código.js` `adminExportarConfiguracion`, `adminPrevisualizarImportacionConfiguracion` y `adminImportarConfiguracion` protegidas con `exigirPropietario_`.
- Previsualización estrictamente de solo lectura (`readTableSoloLectura_`), cálculo de `huella` SHA-256 canónica, copia previa obligatoria `PRE_CONFIGURACION`, escritura bajo `LockService`, incremento de `DATOS_VERSION`, registro en `LOG_OPERACIONES` e idempotencia.
- Pruebas nuevas: `test/t073_copiar_configuracion.test.js` (**8/8 superadas**, 0 fallos); en `node test/run_all.js` pasan **74/77 suites (725 pruebas)** y persisten **3 fallos preexistentes en `main` (`15e8484`)** por el cambio de día a `2026-12-08` (detallados en «Dudas»).
- Documentado el procedimiento en `docs/PUESTA_EN_MARCHA.md` y clasificadas las 3 funciones `ADMIN` en `docs/API_PUBLICA.md`.

## Lista exacta de hojas y propiedades que se copian

### Hojas copiadas (`HOJAS_CONFIGURACION_`, 14 hojas)
1. `GRUPOS_ENVASE`
2. `MAESTRO` *(añadida por ser tabla maestra de configuración; ver «Dudas»)*
3. `MAESTRO_ARTICULOS`
4. `MAESTRO_ENVASES`
5. `GRUPOS_COMERCIALES`
6. `MATRIZ_ARTICULO_ENVASE`
7. `ATRIBUTOS`
8. `REGLAS_CLASIFICACION`
9. `CATALOGO`
10. `AGRUPACIONES`
11. `CLIENTES_EXCLUIDOS`
12. `EQUIVALENCIAS_ARTICULO`
13. `PARTE_LINEAS`
14. `RECETAS`

### Propiedades copiadas (`PROPIEDADES_CONFIGURACION_`, 15 propiedades)
1. `FUENTE_ENTRADAS` (`adminConfigurarFuenteEntradas`)
2. `CLIENTES_FECHA_ENTREGA` (`adminConfigurarClientesFechaEntrega`)
3. `FIABILIDAD_UMBRALES` (`FiabilidadService`)
4. `PARTE_DESTINATARIOS` (`adminConfigurarParte`)
5. `PARTE_HORA` (`adminConfigurarParte`)
6. `PARTE_OCULTAR_FAMILIAS_VACIAS` (`ParteService`)
7. `PARTE_DIAS_AVISO` (`ParteService` / `FichaVariedadService`)
8. `AUDITORIA_DESTINATARIOS` (`adminConfigurarAuditoria`)
9. `LECTURA_EN_BLOQUE` (`adminConfigurarLecturaEnBloque`)
10. `AGENTE_ACTIVO` (`apiConfigurarAgente`)
11. `AGENTE_MODELO` (`apiConfigurarAgente`)
12. `AGENTE_MODELO_REVISION` (`apiConfigurarAgente`)
13. `AGENTE_TOPE_USD_MES` (`apiConfigurarAgente`)
14. `AGENTE_MAX_PREGUNTAS_HORA` (`AgenteService`)
15. `AGENTE_PRECIOS` (`AgenteService`)

### Nunca se copian (bloqueados por lista blanca y `PROPIEDADES_PROHIBIDAS_CFG_`)
- Hojas de datos, operativos y seguridad: `MOVIMIENTOS`, `CAPAS_FIFO`, `CONSUMOS_FIFO`, `STOCK_ACTUAL`, `DOCUMENTOS`, `IMPORTACIONES`, `PENDIENTES`, `VERSIONES_DOCUMENTO`, `REPROCESOS`, `REPROCESO_LINEAS`, `CUADRES`, `CUADRE_LINEAS`, `CIERRE_DIA`, `CONFECCIONES_PENDIENTES`, `STOCK_INICIAL_ENTRADA`, `LOG_OPERACIONES`, `LOG_IA`, `REVISIONES_IA`, `ORDENES_IA`, `AUDITORIA`, `USUARIOS`.
- Propiedades de entorno, versión y secretos: `ANTHROPIC_API_KEY`, `SPREADSHEET_ID`, `DRIVE_FOLDER_ID`, `BACKUP_FOLDER_ID`, `URL_APP`, `APP_ENV`, `DATOS_VERSION`, `SESIONES_VERSION`, `FECHA_CORTE_IMPORTACION`.

## `git status`
```text
On branch ticket/T-073-copiar-configuracion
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
  logs/T-073/informe.md
```
*(Nota: los ficheros previos de `docs/tickets/T-069-ref-*.png` y `logs/T-*/{fusion,despliegue}.md` ya estaban sin seguimiento en el árbol de trabajo al iniciar y no se han tocado ni añadido.)*

## `git log --oneline -5`
```text
157519b T-073: exportar, previsualizar e importar configuracion
ddc6211 T-073: ticket
15e8484 T-068 correccion 1: A3 solo cuenta ajustes manuales de personas
7173674 T-068: autoauditoria diaria (5 ROJO, 6 AMBAR, correo 07:30, Resumen e Inicio)
f67aaf1 T-068: ticket
```

## Dudas
1. **Archivo fuera de «Archivos previstos» — `src/BackupService.js`:** `MOTIVOS_COPIA` solo aceptaba `['DIARIA', 'MANUAL', 'PRE_DESPLIEGUE', 'PRE_STOCK_INICIAL']` y rechazaba `'PRE_CONFIGURACION'`, exigido por `crearCopiaSeguridad_('PRE_CONFIGURACION')` en el ticket. Se añadió `'PRE_CONFIGURACION'` a `MOTIVOS_COPIA` y a sus mensajes de error.
2. **Archivo fuera de «Archivos previstos» — `docs/API_PUBLICA.md`:** requerido por `AGENTS.md` y por `test/t023_superficie.test.js` (prueba 7) para clasificar las 3 nuevas funciones globales (`adminExportarConfiguracion`, `adminPrevisualizarImportacionConfiguracion`, `adminImportarConfiguracion`) como `ADMIN`.
3. **Hoja adicional añadida a la lista — `MAESTRO`:** incluida en `HOJAS_CONFIGURACION_` además de las 13 hojas listadas en el ticket porque es la tabla maestra de pares artículo/envase (`codigo_articulo`, `codigo_envase`, `nombre_articulo`, `descripcion_envase`, `es_predeterminado`, `grupo_comercial`, `activo`), consultada por `MovementService`, `OperacionesService`, `ArticuloEnvaseIngestionService` y `OrdenesAgente`.
4. **Propiedades incluidas / excluidas:** se incluyeron `PARTE_DESTINATARIOS`, `PARTE_HORA`, `PARTE_OCULTAR_FAMILIAS_VACIAS`, `PARTE_DIAS_AVISO`, `AUDITORIA_DESTINATARIOS`, `LECTURA_EN_BLOQUE`, `FIABILIDAD_UMBRALES`, `AGENTE_MAX_PREGUNTAS_HORA` y `AGENTE_PRECIOS` además de `FUENTE_ENTRADAS`, `CLIENTES_FECHA_ENTREGA`, `AGENTE_ACTIVO`, `AGENTE_MODELO`, `AGENTE_MODELO_REVISION` y `AGENTE_TOPE_USD_MES`. Se excluyó explícitamente `FECHA_CORTE_IMPORTACION` (además de `ANTHROPIC_API_KEY`, `SPREADSHEET_ID`, `DRIVE_FOLDER_ID`, `BACKUP_FOLDER_ID`, `URL_APP`, `APP_ENV`, `DATOS_VERSION` y `SESIONES_VERSION`) porque la fecha de corte depende del stock inicial de cada instalación.
5. **Métodos en `src/Repository.js`:** se añadieron `readTableSoloLectura_(sheetName)` (para leer sin escribir cabeceras durante exportar/previsualizar) y `replaceTableConfiguracion_(sheetName, records)` (sustituye la tabla e invalida `_catalogoVersion`).
6. **3 fallos preexistentes en `main` (`15e8484`) en `node test/run_all.js` al llegar a `2026-12-08` (sin tocar esos archivos ni sus pruebas):**
   - `test/t055_recetas.test.js` (prueba 12): `FichaVariedadService.js:124` solo lee `options.reloj` y no `options.clock`, por lo que `t055_recetas.test.js:944` (`clock: env.reloj`) usó la fecha real `2026-12-08` y `2026-12-01` salió de la ventana de 7 días.
   - `test/t068_autoauditoria.test.js` (pruebas 3 y 3b) y `test/t069_inicio.test.js` (prueba 4): `MovementService.registrarAjuste` (`src/MovementService.js:1318`) lee `ajusteInput.fecha` e ignora `ajusteInput.fecha_negocio`, por lo que esas pruebas (escritas el `2026-12-07` pasando `fecha_negocio: '2026-12-07'`) pasaron a registrar `fecha_negocio = '2026-12-08'` hoy, quedando fuera de las consultas de `2026-12-07`. No se modificaron `src/MovementService.js`, `src/FichaVariedadService.js` ni las pruebas existentes para respetar la prohibición de tocar el motor y las aserciones de pruebas existentes sin autorización.
