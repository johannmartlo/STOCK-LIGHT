# DATA_MODEL.md — Modelo de Datos y Persistencia

## 1. Estrategia de Persistencia

La persistencia de STOCK-LIGHT se basa en un **Libro de Google Sheets dedicado**, administrado programáticamente por Google Apps Script.

### Principios de Almacenamiento:
1. **Google Sheets como Base de Datos Tabular:** Las pestañas de la hoja funcionan como tablas relacionales normalizadas.
2. **Cero Fórmulas de Negocio en Celdas:** No se utilizan fórmulas de hoja de cálculo (`VLOOKUP`, `SUMIFS`, `QUERY`, `IMPORTRANGE`) para calcular stocks o enlazar movimientos. Las fórmulas dinámicas provocan bloqueos, recálculos lentos e inconsistencias durante escrituras concurrentes. La lógica reside al 100% en Apps Script.
3. **Escritura y Lectura Atómica en Lote:** Todas las interacciones con `SpreadsheetApp` se efectúan mediante rangos contiguos (`getRange(1, 1, rows, cols).getValues()` y `.setValues()`), minimizando el tiempo de conexión con el servicio.
4. **Google Drive como Almacén de Binarios:** Los archivos PDF originales se custodian en una carpeta dedicada de Google Drive, guardando su identificador (`drive_file_id`) y enlace seguro en la tabla `DOCUMENTOS`.

---

## 2. Diagrama Entidad-Relación (ER)

```mermaid
erDiagram
    MAESTRO ||--o{ MOVIMIENTOS : "clasifica"
    MAESTRO ||--o{ STOCK_ACTUAL : "define"
    MAESTRO ||--o{ CAPAS_FIFO : "identifica"
    DOCUMENTOS ||--o{ MOVIMIENTOS : "origina"
    MOVIMIENTOS ||--o| CAPAS_FIFO : "genera_capa_entrada"
    MOVIMIENTOS ||--o{ CONSUMOS_FIFO : "desglosa_consumo"
    CAPAS_FIFO ||--o{ CONSUMOS_FIFO : "soporta_consumo"
    GRUPOS_ENVASE ||--o{ STOCK_ACTUAL : "agrupa_para_consulta"
    REPROCESOS ||--o{ REPROCESO_LINEAS : "desglosa"
    REPROCESOS ||--o{ MOVIMIENTOS : "referencia"

    CUADRES {
        string id_cuadre PK
        string familia
        datetime fecha_hora
        string usuario
        int lineas_contadas
        int lineas_con_diferencia
        int cajas_diferencia
        string ids_ajustes
    }
    
    GRUPOS_ENVASE {
        string codigo_envase PK
        string descripcion_envase
        string grupo_envase
        boolean activo
    }
    
    MAESTRO {
        string codigo_articulo PK
        string codigo_envase PK
        string nombre_articulo
        string descripcion_envase
        boolean es_predeterminado
        string grupo_comercial
        boolean activo
        string tenant_id
        datetime fecha_alta
    }

    DOCUMENTOS {
        string id_documento PK
        string sha256_hash UK
        string tipo_documento
        string serie
        string numero
        date fecha_documento
        string entidad_nombre
        int total_lineas
        int total_cajas
        string drive_file_id
        string drive_url
        string estado_proceso
        datetime fecha_subida
        string usuario_subida
    }

    MOVIMIENTOS {
        string id_movimiento PK
        datetime fecha_hora
        string tipo_movimiento
        string id_documento_ref FK
        string codigo_articulo FK
        string codigo_envase FK
        int cajas
        int signo
        string partida_origen
        string motivo_ajuste
        string usuario
        string observaciones
        string estado
        date fecha_negocio
        string entidad_nombre
        int secuencia UK
        string origen_dato
        decimal kg_informativo
        string id_movimiento_ref FK
        string id_capa_objetivo FK
        string id_capa_creada FK
    }

    CAPAS_FIFO {
        string id_capa PK
        string id_movimiento_entrada FK
        date fecha_capa
        string codigo_articulo FK
        string codigo_envase FK
        int cajas_iniciales
        int cajas_consumidas
        int cajas_restantes
        string estado_capa
        string partida
        string documento_ref
        string proveedor
        string id_capa_origen
        string origen_dato
    }

    CONSUMOS_FIFO {
        string id_movimiento FK
        int orden
        string id_capa FK
        string codigo_articulo FK
        string codigo_envase FK
        int cajas
        date fecha_negocio
    }

    STOCK_ACTUAL {
        string stock_key PK "articulo_cod + '|' + envase_cod"
        string codigo_articulo FK
        string nombre_articulo
        string codigo_envase FK
        string descripcion_envase
        int cajas_actuales
        datetime fecha_ultima_actualizacion
        string ultimo_movimiento_id FK
    }

    REPROCESOS {
        string id_reproceso PK
        date fecha
        datetime fecha_hora
        string usuario
        int total_retirado
        int total_destinos
        int destrio_cajas
        decimal destrio_kg
        string cambio_envase
        string estado
        string observaciones
    }

    REPROCESO_LINEAS {
        string id_reproceso FK
        string tipo
        string id_capa FK
        string codigo_articulo FK
        string codigo_envase FK
        int cajas
        string proveedor
        date fecha_capa
        int destrio_prorrateado
        string id_movimiento FK
    }
```

---

## 3. Especificación Detallada de Tablas

### 3.1. Tabla: `MAESTRO`
Catálogo de referencia para validación y enriquecimiento de nombres de artículos y tipos de envase.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `codigo_articulo` | `VARCHAR(50)` | NO | Código oficial del artículo en Hispatec (PK compuesta). |
| `codigo_envase` | `VARCHAR(50)` | NO | Código o identificador del envase/caja (PK compuesta). |
| `nombre_articulo` | `VARCHAR(150)`| NO | Nombre legible de la variedad o producto. |
| `descripcion_envase` | `VARCHAR(100)`| NO | Descripción del formato (ej. "EPS 104", "Madera 50x30"). |
| `es_predeterminado` | `BOOLEAN` | SÍ | `TRUE` si es el envase predeterminado/habitual de compras para este artículo. |
| `grupo_comercial` | `VARCHAR(100)`| SÍ | Agrupación analítica (ej. "Tomate Rosa", "Calabacín"). Solo para filtros visuales. |
| `activo` | `BOOLEAN` | NO | `TRUE` si se encuentra en uso activo; `FALSE` si está descontinuado. |
| `tenant_id` | `VARCHAR(50)` | NO | Identificador del tenant/empresa (ej. "DEFAULT", "TENANT_PRINCIPAL"). |
| `fecha_alta` | `DATETIME` | NO | Fecha y hora de registro en el catálogo (`YYYY-MM-DD HH:mm:ss`). |

---

### 3.2. Tabla: `DOCUMENTOS`
Bitácora y trazabilidad de todos los archivos importados al sistema.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_documento` | `VARCHAR(50)` | NO | Clave primaria autogenerada (ej. `DOC-20260928-0001`). |
| `sha256_hash` | `VARCHAR(64)` | NO | Hash criptográfico del archivo PDF. Clave única de deduplicación binaria. |
| `tipo_documento` | `ENUM` | NO | `COMPRA`, `SALIDA` (`RECEPCION` reservado/inactivo fuera del MVP). |
| `serie` | `VARCHAR(20)` | NO | Serie del documento en Hispatec (ej. `ACT26`, `AVT26`). |
| `numero` | `VARCHAR(30)` | NO | Número correlativo del albarán en Hispatec. |
| `fecha_documento` | `DATE` | NO | Fecha de expedición del albarán (`YYYY-MM-DD`). |
| `entidad_nombre` | `VARCHAR(200)`| SÍ | Razón social del proveedor o cliente. |
| `total_lineas` | `INTEGER` | NO | Cantidad de líneas de stock reconocidas en el documento. |
| `total_cajas` | `INTEGER` | NO | Sumatorio de cajas de las líneas **seguidas** del documento, aplicadas o pendientes de stock. No incluye líneas ignoradas ni líneas que siguen con seguimiento desconocido (T-026). |
| `drive_file_id` | `VARCHAR(100)`| NO | Identificador único del archivo alojado en Google Drive. |
| `drive_url` | `VARCHAR(255)`| NO | Enlace directo para visualización del PDF en Google Drive. |
| `estado_proceso` | `ENUM` | NO | `SUBIDO`, `PARSEADO`, `CONFIRMADO`, `DUPLICADO`, `ERROR`. |
| `fecha_subida` | `DATETIME` | NO | Marca temporal de la ingesta en el sistema. |
| `usuario_subida` | `VARCHAR(100)`| NO | Email del usuario que realizó la carga. |
| `firma_lineas` | `VARCHAR(64)` | SÍ | Hash SHA-256 de las líneas del documento tal como vienen en el CSV (línea, artículo y envase normalizados, cajas), ordenadas. No depende de la clasificación (T-007, D-010). |

#### 3.2.1. Tabla: `PENDIENTES`
Líneas que no se pueden aplicar todavía y quedan en cuarentena, sin crear movimientos (D-006, D-009, T-007).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_pendiente` | `VARCHAR(50)` | NO | Clave primaria generada con `nuevoId('PEND')`. |
| `id_importacion` | `VARCHAR(50)` | SÍ | Vínculo a `IMPORTACIONES.id_importacion`. |
| `tipo_doc` | `ENUM` | NO | `ENTRADA` o `SALIDA`. |
| `serie` | `VARCHAR(20)` | NO | Serie del albarán. |
| `numero` | `VARCHAR(30)` | NO | Número del albarán. |
| `linea` | `INTEGER` | SÍ | Número de línea del CSV. |
| `fecha_negocio` | `DATE` | NO | Fecha del albarán (`YYYY-MM-DD`). |
| `entidad` | `VARCHAR(200)` | SÍ | Proveedor o cliente del documento. |
| `articulo` | `VARCHAR(150)` | NO | Artículo normalizado. |
| `envase` | `VARCHAR(150)` | NO | Envase normalizado. |
| `cajas` | `DECIMAL` | SÍ | Cajas de la línea. |
| `kg` | `DECIMAL` | SÍ | Kilos informativos (D-025). |
| `motivo` | `ENUM` | NO | `SEGUIMIENTO_DESCONOCIDO`, `STOCK_INSUFICIENTE`, `MODIFICADO_EN_ERP` o `DESAPARECIDO_EN_ERP`. |
| `estado` | `ENUM` | NO | `PENDIENTE`, `APLICADA`, `IGNORADA` o `RESUELTA`. |
| `fecha_alta` | `DATETIME` | NO | Fecha y hora de entrada en cuarentena. |
| `fecha_resolucion` | `DATETIME` | SÍ | Fecha y hora de resolución. |

#### 3.2.2. Tabla: `IMPORTACIONES`
Registro de cada importación de CSV, para comprobar el hash, reanudar tramos y auditar contadores (T-007).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_importacion` | `VARCHAR(50)` | NO | Clave primaria generada con `nuevoId('IMP')`. |
| `fecha_hora` | `DATETIME` | NO | Marca temporal de la importación. |
| `usuario` | `VARCHAR(100)` | NO | Email del usuario que confirma. |
| `tipo_csv` | `ENUM` | NO | `COMPRAS` o `VENTAS`. |
| `hash` | `VARCHAR(64)` | NO | SHA-256 hexadecimal del texto del CSV. |
| `documentos_nuevos` | `INTEGER` | NO | Documentos aplicados o dejados en pendiente. |
| `documentos_saltados` | `INTEGER` | NO | Documentos ya importados con la misma firma. |
| `documentos_modificados` | `INTEGER` | NO | Documentos con firma distinta (MODIFICADO_EN_ERP). |
| `documentos_incompletos` | `INTEGER` | NO | Documentos con firma distinta cuyo informe trae solo un subconjunto estricto de las líneas activas (FALTA_EN_INFORME, T-077). |
| `documentos_pendientes` | `INTEGER` | NO | Documentos dejados en PENDIENTE_REVISION por falta de stock. |
| `lineas_ok` | `INTEGER` | NO | Líneas clasificadas como OK. |
| `lineas_no_seguidas` | `INTEGER` | NO | Líneas NO_SEGUIDA. |
| `lineas_abono` | `INTEGER` | NO | Líneas ABONO (D-031). |
| `lineas_series_ignoradas` | `INTEGER` | NO | Líneas SERIE_IGNORADA. |
| `lineas_pendientes` | `INTEGER` | NO | Líneas PENDIENTE (seguimiento desconocido). |
| `lineas_cliente_excluido` | `INTEGER` | NO | Líneas de venta descartadas por cliente excluido (T-031). |
| `lineas_error` | `INTEGER` | NO | Líneas ERROR_DATOS. |
| `estado` | `ENUM` | NO | `EN_CURSO` o `CONFIRMADA`. |
| `ultimo_tramo` | `INTEGER` | NO | Último tramo aplicado; permite reanudar sin repetir documentos. |
| `lineas_anteriores_corte` | `INTEGER` | NO | Líneas de documentos con fecha ≤ `FECHA_CORTE_IMPORTACION` (T-037). |

#### 3.2.3. Tabla: `VERSIONES_DOCUMENTO`
Versiones nuevas de documentos cuyo albarán ha cambiado en Hispatec (T-027, D-038). Una fila `PENDIENTE` por documento; las versiones anteriores se marcan `DESCARTADA` y, al aplicarse, `APLICADA`.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_version` | `VARCHAR(50)` | NO | Clave primaria generada con `nuevoId('VER')`. |
| `id_pendiente` | `VARCHAR(50)` | NO | Vínculo a `PENDIENTES.id_pendiente` (`MODIFICADO_EN_ERP`). |
| `id_documento` | `VARCHAR(50)` | NO | Documento corregido en `DOCUMENTOS`. |
| `firma_lineas` | `VARCHAR(64)` | NO | Firma de la versión nueva. |
| `lineas_json` | `TEXT` | NO | JSON de las líneas nuevas, con su estado de clasificación. |
| `fecha_alta` | `DATETIME` | NO | Fecha y hora en que se guardó la versión. |
| `estado` | `ENUM` | NO | `PENDIENTE`, `APLICADA` o `DESCARTADA`. |
| `fecha_resolucion` | `DATETIME` | SÍ | Fecha y hora de aplicación o descarte. |
| `usuario` | `VARCHAR(100)` | NO | Usuario que importó la versión. |
| `motivo` | `VARCHAR(200)` | SÍ | Motivo o contexto de la versión. |

---

### 3.3. Tabla: `MOVIMIENTOS`
Libro diario inmutable de eventos de inventario. Cada fila representa un cambio atómico de cajas.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_movimiento` | `VARCHAR(50)` | NO | Clave primaria del movimiento (ej. `MOV-20260928-00001`). |
| `fecha_hora` | `DATETIME` | NO | Marca temporal del evento. |
| `tipo_movimiento` | `ENUM` | NO | `ENTRADA`, `SALIDA`, `AJUSTE`. |
| `id_documento_ref` | `VARCHAR(50)` | SÍ | Vínculo a `DOCUMENTOS.id_documento` (obligatorio en Entrada/Salida). |
| `codigo_articulo` | `VARCHAR(50)` | NO | Nombre normalizado de artículo (`normalizarNombre`, D-003, T-004). |
| `codigo_envase` | `VARCHAR(50)` | NO | Nombre normalizado del envase (`normalizarNombre`, D-003, T-004). |
| `cajas` | `INTEGER` | NO | Cantidad absoluta de cajas (> 0). |
| `signo` | `INTEGER` | NO | `+1` (incrementa stock) o `-1` (decrementa stock). |
| `partida_origen` | `VARCHAR(50)` | SÍ | Partida informada por Hispatec si aplica. |
| `motivo_ajuste` | `VARCHAR(50)` | SÍ | Obligatorio si `tipo_movimiento = AJUSTE` (`STOCK_INICIAL`, `RECUENTO`, `DESTRIO`, `ERROR_CARGA`, `REPROCESO`, `CONFECCION`, `A_CONFECCION`, `ANULACION_AJUSTE`, `OTRO`). `CONFECCION` (+) solo lo crea la importación de ventas de artículos bajo pedido («Confeccionado para pedido»); `A_CONFECCION` (−) solo lo crea la revisión de descuadres («Granel a confección», T-046). |
| `usuario` | `VARCHAR(100)`| NO | Email del usuario que confirma o ejecuta el movimiento. |
| `observaciones` | `TEXT` | SÍ | Notas complementarias o justificación del ajuste. |
| `estado` | `ENUM` | NO | `CONFIRMADO`, `PENDIENTE_REVISION`. |
| `fecha_negocio` | `DATE` | NO | Fecha de negocio del albarán/documento (D-008, formato YYYY-MM-DD en Europe/Madrid). Fija la antigüedad de la capa, no el orden de reproducción. |
| `entidad_nombre`| `VARCHAR(150)`| SÍ | Nombre del emisor/proveedor o cliente del documento. |
| `secuencia` | `INTEGER` | NO | Secuencia estrictamente creciente asignada dentro del lock. Define el orden determinista de reproducción en reconstrucción. |
| `origen_dato` | `ENUM` | NO | Origen documental (`CSV`, `PDF`, `FOTO`, `MANUAL`, `STOCK_INICIAL`; D-023, T-011). Por defecto `MANUAL`. |
| `kg_informativo`| `DECIMAL` | SÍ | Kilos netos del documento para estadísticas y previsiones futuras (D-025). No computa en stock (D-004). |
| `id_movimiento_ref`| `VARCHAR(50)`| SÍ | Vínculo al movimiento original afectado (en anulaciones, correcciones de salida/entrada, divisiones y traspasos; D-022, T-022). |
| `id_capa_objetivo` | `VARCHAR(50)`| SÍ | Identificador de la capa FIFO específica sobre la que opera un ajuste dirigido o una anulación de entrada (D-022, T-022). |
| `id_capa_creada` | `VARCHAR(50)`| SÍ | Identificador de la capa FIFO creada por una entrada o ajuste positivo (garantiza que la reconstrucción preserve los mismos `id_capa` que el estado vivo; D-022, T-022). |

### 3.3.1. Semántica Canónica de Movimientos (Libro de Solo Añadir — D-012, D-022, T-022)
El libro de movimientos (`MOVIMIENTOS`) es **estrictamente de solo añadir** (`append-only`). Queda prohibido modificar o sobrescribir filas existentes. Tanto la operación en vivo como `reconstruir(movimientos)` aplican cada movimiento mediante la función pura `aplicarMovimiento(estado, movimiento)` de `src/Libro.js`, cuya única semántica es:

| Movimiento | Efecto |
| :--- | :--- |
| `ENTRADA`, o `AJUSTE +` sin `id_capa_objetivo` | Crea la capa `id_capa_creada` con `fecha_capa = fecha_negocio` y `proveedor = entidad_nombre` |
| `AJUSTE +` con `id_capa_objetivo` | Devuelve cajas a esa capa (restitución). `cajas_iniciales` no se toca |
| `SALIDA`, o `AJUSTE −` sin `id_capa_objetivo` | Consume por FIFO y anota los consumos en `consumosPorMovimiento` |
| `AJUSTE −` con `id_capa_objetivo` | Consume solo de esa capa (consumo dirigido). `cajas_iniciales` no se toca |
| `ANULACION` con `id_movimiento_ref` = una entrada | Consume todo lo que quede en la capa creada por ella y la marca `ANULADA`. Si la capa ya tiene consumos, error |
| `ANULACION` con `id_movimiento_ref` = una salida o un `AJUSTE −` | Devuelve a cada capa exactamente lo que ese movimiento consumió, según `consumosPorMovimiento` (D-012) |

*(Además, corregir una salida a la baja se registra como `AJUSTE +` con `id_movimiento_ref` apuntando a la salida, devolviendo las cajas a las capas consumidas por esa salida en orden inverso al consumo; corregir una salida al alza se registra como `AJUSTE −` por FIFO con `id_movimiento_ref`).*

---

### 3.4. Tabla: `CAPAS_FIFO`
Estructura de capas vivas e históricas para la asignación y consumo cronológico.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_capa` | `VARCHAR(50)` | NO | Clave primaria secuencial (ej. `CAPA-20260928-0001`). |
| `id_movimiento_entrada` | `VARCHAR(50)` | NO | Vínculo al movimiento de entrada que creó la capa. |
| `fecha_capa` | `DATE` | NO | Fecha de origen de la capa para ordenación FIFO (`YYYY-MM-DD`, coincide con `fecha_negocio`). |
| `codigo_articulo` | `VARCHAR(50)` | NO | Nombre normalizado de artículo (`normalizarNombre`, D-003, T-004). |
| `codigo_envase` | `VARCHAR(50)` | NO | Nombre normalizado de envase (`normalizarNombre`, D-003, T-004). |
| `cajas_iniciales` | `INTEGER` | NO | Saldo original con el que nació la capa. |
| `cajas_consumidas`| `INTEGER` | NO | Cantidad acumulada de cajas deducidas por salidas o mermas. |
| `cajas_restantes` | `INTEGER` | NO | Saldo disponible actual (`cajas_iniciales - cajas_consumidas`). |
| `estado_capa` | `ENUM` | NO | `ACTIVA` (si `cajas_restantes > 0`), `AGOTADA` (si `cajas_restantes = 0`). |
| `partida` | `VARCHAR(50)` | SÍ | Partida documental asociada. |
| `documento_ref` | `VARCHAR(50)` | NO | Serie/Número de albarán de compra o recepción. |
| `proveedor` | `VARCHAR(150)`| SÍ | Nombre del proveedor/emisor de la partida (D-016). |
| `id_capa_origen`| `VARCHAR(50)` | SÍ | ID de la capa previa si procede de reproceso, reclasificación o ajuste. |
| `origen_dato` | `ENUM` | NO | Origen documental (`CSV`, `PDF`, `FOTO`, `MANUAL`, `STOCK_INICIAL`; D-023, T-011). |

---

### 3.5. Tabla: `STOCK_ACTUAL`
Capa de consulta rápida y materialización del saldo vivo por cada par `(codigo_articulo, codigo_envase)`.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `stock_key` | `VARCHAR(100)`| NO | Clave primaria única canónica: `${codigo_articulo}\|${codigo_envase}` por nombres normalizados (`_clave` en `MovementService.js`, D-003, T-004). |
| `codigo_articulo` | `VARCHAR(50)` | NO | Nombre normalizado de artículo (`normalizarNombre`, D-003, T-004). |
| `nombre_articulo` | `VARCHAR(150)`| NO | Nombre descriptivo del artículo (de MAESTRO, o fallback a `codigo_articulo` si no existe; T-004 Regla 4). |
| `codigo_envase` | `VARCHAR(50)` | NO | Nombre normalizado del envase (`normalizarNombre`, D-003, T-004). |
| `descripcion_envase`| `VARCHAR(100)`| NO | Nombre o descripción del envase (de MAESTRO, o fallback a `codigo_envase` si no existe; T-004 Regla 4). |
| `cajas_actuales` | `INTEGER` | NO | Saldo total de cajas disponibles ($\ge 0$). |
| `fecha_ultima_actualizacion` | `DATETIME` | NO | Fecha y hora del último movimiento aplicado. |
| `ultimo_movimiento_id` | `VARCHAR(50)` | NO | Identificador del último movimiento que alteró este saldo. |

---

### 3.6. Tabla: `CONSUMOS_FIFO`
Estructura derivada (D-022, T-003) que materializa la foto viva de consumos sobre capas FIFO (`estado.consumosPorMovimiento`).
Se reescribe íntegramente en `_persistir` y puede reconstruirse en cualquier momento a partir de `MOVIMIENTOS` mediante `reconstruir(movimientos)`. No almacena `FIFO:` como texto ni depende de repartos a ciegas.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_movimiento` | `VARCHAR(50)` | NO | Clave foránea al movimiento que consumió stock (`SALIDA` o `AJUSTE −`). |
| `orden` | `INTEGER` | NO | Posición correlativa (1, 2…) dentro de los consumos del movimiento. |
| `id_capa` | `VARCHAR(50)` | NO | Clave foránea a la capa de `CAPAS_FIFO` de la que se dedujeron las cajas. |
| `codigo_articulo` | `VARCHAR(50)` | NO | Nombre normalizado de artículo (`normalizarNombre`, D-003, T-004). |
| `codigo_envase` | `VARCHAR(50)` | NO | Nombre normalizado de envase (`normalizarNombre`, D-003, T-004). |
| `cajas` | `INTEGER` | NO | Cantidad de cajas que continúan consumidas actualmente por este movimiento sobre esta capa (> 0). |
| `fecha_negocio` | `DATE` | NO | Fecha de negocio del movimiento que consume (`YYYY-MM-DD`, texto con formato `@`). |

---

### 3.7. Tabla: `CONFIG`
Configuración operativa del entorno para evitar valores fijos en el código.

| Clave | Valor Típico | Descripción |
| :--- | :--- | :--- |
| `DRIVE_FOLDER_ID` | `1a2b3c...` | ID de la carpeta de Google Drive donde se depositan los PDFs. |
| `LOCK_TIMEOUT_MS` | `30000` | Tiempo máximo de espera para obtener el bloqueo con LockService (30 seg). |
| `BATCH_SIZE` | `10` | Cantidad de documentos procesados por ciclo para evitar timeout de GAS. |

---

### 3.8. Tabla: `GRUPOS_ENVASE`
Catálogo de clasificación de envases en familias o grupos para agregación visual, filtros y consultas analíticas.
*Nota de Arquitectura:* Los grupos de envase **no intervienen** en el cómputo de saldo, deducciones FIFO ni movimientos. Constituyen una capa puramente consultiva.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `codigo_envase` | `VARCHAR(50)` | NO | Código oficial del envase (PK). |
| `descripcion_envase` | `VARCHAR(100)`| SÍ | Descripción legible del formato o embalaje. |
| `grupo_envase` | `VARCHAR(100)`| NO | Grupo de agregación asignado (ej. `EPS`, `JAPONÉS CARTÓN`, `JAPI`, `OTROS`). |
| `activo` | `BOOLEAN` | NO | `TRUE` si la regla de agrupación está vigente; `FALSE` si está inactiva. |

---

### 3.9. Tablas del Catálogo y Clasificación Configurable (D-029, T-005)
El motor de catálogo (`src/Catalogo.js`, `src/CatalogoService.js`) se alimenta de cuatro hojas configurables provisionadas por `Repository.provisionDatabase()` y sembradas de forma idempotente desde `src/SemillaCatalogo.js` (no se sobrescriben si ya tienen filas de datos). Las antiguas hojas `GRUPOS_COMERCIALES` y `MATRIZ_ARTICULO_ENVASE` no se borran por seguridad (D-022), pero quedan obsoletas y dejan de consultarse en la resolución comercial.

#### A) Tabla: `ATRIBUTOS`
Define los atributos o dimensiones que pueden asignarse a cada par `(articulo, envase)`. Clave de upsert: `normalizarNombre(nombre)`.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `nombre` | `VARCHAR(50)` | NO | Nombre normalizado del atributo (PK; ej. `SEGUIMIENTO`, `FAMILIA`, `MATERIAL`, `PROGRAMA`, `REVISAR`). |
| `descripcion` | `VARCHAR(200)`| SÍ | Explicación funcional del atributo. |
| `activo` | `BOOLEAN` | NO | `TRUE` si el atributo está activo. Las reglas o excepciones de atributos inactivos o inexistentes se ignoran y se reportan en `explicarCombinacion`. |

#### B) Tabla: `REGLAS_CLASIFICACION`
Reglas por patrones de subcadena para asignar el valor de un atributo. Clave de upsert: `id` (o `nuevoId('REGLA')` si no se proporciona).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id` | `VARCHAR(50)` | NO | Identificador único de la regla (PK; ej. `REGLA_CARREFOUR` o `REGLA-<uuid>`). |
| `atributo` | `VARCHAR(50)` | NO | Nombre normalizado del atributo en `ATRIBUTOS`. |
| `valor` | `VARCHAR(100)`| NO | Valor normalizado que asigna la regla cuando encaja. |
| `prioridad` | `INTEGER` | NO | Orden de evaluación dentro del mismo atributo (menor número = mayor prioridad; en empate, por orden de fila). |
| `articulo_contiene` | `VARCHAR(250)`| SÍ | Patrón que debe contener el artículo normalizado (`;` = O, `+` = Y; vacío = cualquiera). |
| `articulo_excluye` | `VARCHAR(250)`| SÍ | Patrón que NO debe contener el artículo normalizado (`;` = O, `+` = Y; vacío = no excluye). |
| `envase_contiene` | `VARCHAR(250)`| SÍ | Patrón que debe contener el envase normalizado (`;` = O, `+` = Y; vacío = cualquiera). |
| `envase_excluye` | `VARCHAR(250)`| SÍ | Patrón que NO debe contener el envase normalizado (`;` = O, `+` = Y; vacío = no excluye). |
| `activo` | `BOOLEAN` | NO | `TRUE` si la regla está activa. |
| `observaciones` | `TEXT` | SÍ | Notas descriptivas. |

#### C) Tabla: `CATALOGO`
Excepciones explícitas por combinación exacta `(articulo, envase)` y `atributo`. Clave compuesta de upsert: `(normalizarNombre(articulo), normalizarNombre(envase), normalizarNombre(atributo))`. Prevalece sobre `REGLAS_CLASIFICACION` solo para ese atributo sin pisar los demás atributos.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `articulo` | `VARCHAR(150)`| NO | Nombre normalizado exacto del artículo (PK compuesta). |
| `envase` | `VARCHAR(150)`| NO | Nombre normalizado exacto del envase (PK compuesta). |
| `atributo` | `VARCHAR(50)` | NO | Nombre normalizado del atributo (PK compuesta). |
| `valor` | `VARCHAR(100)`| NO | Valor normalizado asignado a ese atributo. |
| `activo` | `BOOLEAN` | NO | `TRUE` si la excepción está activa. |
| `observaciones` | `TEXT` | SÍ | Motivo o referencia de la excepción. |

#### D) Tabla: `AGRUPACIONES`
Define vistas de agrupación (como `COMERCIAL`) que proyectan el mapa de atributos de una combinación seguida en `(grupo, subgrupo)`. Clave compuesta de upsert: `(normalizarNombre(agrupacion), normalizarNombre(grupo), normalizarNombre(subgrupo))`.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `agrupacion` | `VARCHAR(50)` | NO | Nombre normalizado de la vista de agrupación (PK compuesta; ej. `COMERCIAL`). |
| `orden` | `INTEGER` | NO | Orden de evaluación ascendente; gana la primera fila activa cuyo `filtro` se cumpla. |
| `grupo` | `VARCHAR(100)`| NO | Identificador normalizado del grupo (PK compuesta; ej. `EPS`, `CARREFOUR`, `CARTON`). |
| `subgrupo` | `VARCHAR(100)`| SÍ | Identificador normalizado del subgrupo (PK compuesta; vacío si el grupo no se subdivide). |
| `filtro` | `VARCHAR(250)`| SÍ | Expresión de condiciones separadas por `;` (Y lógico): `ATRIBUTO=V1\|V2`, `ATRIBUTO!=V1\|V2`, `ATRIBUTO=*`, `ATRIBUTO=`, o vacío `""` (comodín). |
| `activo` | `BOOLEAN` | NO | `TRUE` si la fila de agrupación está activa. |

### 3.10. Tabla: `REPROCESOS` (T-009, D-011, D-030, D-036)
Cabecera documental de reprocesos físicos registrados en el almacén. No es un derivado (D-022, D-030).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_reproceso` | `VARCHAR(50)` | NO | Identificador único del reproceso (PK; generado con `nuevoId('REP')`). |
| `fecha` | `DATE` | NO | Fecha canónica de registro del reproceso (`YYYY-MM-DD`, Europe/Madrid). |
| `fecha_hora` | `DATETIME` | NO | Marca temporal ISO exacta del registro. |
| `usuario` | `VARCHAR(100)`| NO | Usuario del servidor responsable de la operación (`usuarioActual_()`). |
| `total_retirado` | `INTEGER` | NO | Suma total de cajas consumidas de las partidas de origen. |
| `total_destinos` | `INTEGER` | NO | Suma total de cajas generadas en las capas de destino. |
| `destrio_cajas` | `INTEGER` | NO | Cantidad de cajas de destrío (en cajas de origen; D-036). |
| `destrio_kg` | `DECIMAL` | SÍ | Kilos de destrío informativos (D-025, D-036). |
| `cambio_envase` | `VARCHAR(2)` | NO | `'SI'` si algún envase de origen o destino difiere; `'NO'` si todos coinciden. |
| `estado` | `VARCHAR(20)` | NO | `'ACTIVO'` o `'ANULADO'`. |
| `observaciones` | `VARCHAR(250)`| SÍ | Justificación o texto libre explicativo. |

### 3.11. Tabla: `REPROCESO_LINEAS` (T-009, D-011, D-030, D-036)
Detalle de partidas consumidas (ORIGEN) y capas creadas (DESTINO) en cada reproceso.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_reproceso` | `VARCHAR(50)` | NO | Enlace a la cabecera del reproceso (`REPROCESOS.id_reproceso`, FK). |
| `tipo` | `VARCHAR(10)` | NO | `'ORIGEN'` (partida consumida) o `'DESTINO'` (partida creada). |
| `id_capa` | `VARCHAR(50)` | NO | Identificador de la capa objetivo consumida (ORIGEN) o creada (DESTINO). |
| `codigo_articulo`| `VARCHAR(150)`| NO | Nombre normalizado de artículo. |
| `codigo_envase` | `VARCHAR(100)`| NO | Nombre normalizado de envase. |
| `cajas` | `INTEGER` | NO | Cajas consumidas (ORIGEN) o producidas (DESTINO). Entero > 0. |
| `proveedor` | `VARCHAR(150)`| NO | Proveedor de la capa de origen o asignado al destino (común o `'VARIOS'`). |
| `fecha_capa` | `DATE` | NO | Fecha de la capa consumida o heredada por el destino (`YYYY-MM-DD`). |
| `destrio_prorrateado`| `INTEGER` | NO | Cajas de destrío imputadas proporcionalmente a cada origen (D-030). |
| `id_movimiento` | `VARCHAR(50)` | NO | Enlace al movimiento de ajuste aplicado en `MOVIMIENTOS`. |

### 3.12. Copias de seguridad (T-018, T-011)
Las copias de la hoja de datos son archivos de Drive, no filas de una hoja. Se nombran
`STOCK-LIGHT_COPIA_<YYYY-MM-DD_HHmm>_<MOTIVO>`, con estos motivos:

| Motivo | Cuándo se crea | Retención |
| :--- | :--- | :--- |
| `DIARIA` | Disparador diario de las 23:00 (Europe/Madrid); como máximo una por día. | Se conservan las 30 más recientes. |
| `MANUAL` | `adminCrearCopiaManual()` antes de una restauración u operación delicada. | No se borra automáticamente. |
| `PRE_DESPLIEGUE` | Antes de un despliegue, cuando se ejecuta la copia con ese motivo. | No se borra automáticamente. |
| `PRE_STOCK_INICIAL` | Automáticamente antes de confirmar una carga de stock inicial (T-011). Si la copia falla, la carga no se aplica. | No se borra automáticamente. |

### 3.13. Tabla: `CUADRES` (T-040)
Cabecera de cada familia confirmada en el cuadre de la noche. Es una hoja de **solo añadir** y sirve de registro de qué se cuadró, cuándo y quién; los ajustes de stock viven en `MOVIMIENTOS` con motivo `RECUENTO` y `observaciones = CUADRE:<id_cuadre>`.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_cuadre` | `VARCHAR(50)` | NO | Identificador del cuadre abierto (generado con `nuevoId('CUADRE')`). Varias familias comparten el mismo `id_cuadre`. |
| `familia` | `VARCHAR(100)` | NO | Nombre del cajón de la agrupación `COMERCIAL` (D-029) confirmado. |
| `fecha_hora` | `DATETIME` | NO | Marca temporal ISO de la confirmación. |
| `usuario` | `VARCHAR(100)` | NO | Usuario del servidor que confirma (`usuarioActual_()`). |
| `lineas_contadas` | `INTEGER` | NO | Líneas revisadas de la familia (una por artículo + envase). |
| `lineas_con_diferencia` | `INTEGER` | NO | Líneas con `hay` distinto de `deberia`; cada una genera un ajuste `RECUENTO`. |
| `cajas_diferencia` | `INTEGER` | NO | Suma con signo de las diferencias (`hay − deberia`). |
| `ids_ajustes` | `TEXT` | SÍ | Ids de `MOVIMIENTOS` generados, separados por coma; vacío si la familia cuadró entera. |

La clave de idempotencia es `(id_cuadre, familia)`: repetir la confirmación devuelve el resultado guardado y no crea ajustes nuevos.

### 3.13b. Tabla: `CUADRE_LINEAS` (T-046)
Detalle por artículo y envase de cada confirmación del cuadre de la noche, usado por **Revisar descuadres** (`DescuadreService`) para analizar diferencias y evitar ajustes dobles con el cuadre.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_linea_cuadre` | `VARCHAR(50)` | NO | Clave primaria generada con `nuevoId('CLN')`. |
| `id_cuadre` | `VARCHAR(50)` | NO | Vínculo a `CUADRES.id_cuadre`. |
| `fecha` | `DATE` | NO | Fecha del cuadre (`YYYY-MM-DD`, Europe/Madrid). |
| `fecha_hora` | `DATETIME` | NO | Marca temporal de la confirmación de la familia. |
| `familia` | `VARCHAR(100)` | NO | Familia cuadradas. |
| `articulo` | `VARCHAR(150)` | NO | Artículo normalizado. |
| `envase` | `VARCHAR(150)` | NO | Envase normalizado. |
| `deberia` | `INTEGER` | NO | Stock teórico al confirmar la familia. |
| `hay` | `INTEGER` | NO | Stock contado físicamente en cámara. |
| `diferencia` | `INTEGER` | NO | `hay − deberia`. |
| `es_bajo_pedido` | `BOOLEAN` | NO | `TRUE` si el artículo estaba configurado como `CONFECCION = BAJO_PEDIDO`. |
| `id_ajuste_cuadre` | `VARCHAR(50)` | SÍ | ID del ajuste `RECUENTO` provisional si se creó en el cuadre; vacío cuando los ajustes se difieren a la revisión de descuadres. |
| `estado_revision` | `ENUM` | NO | `PENDIENTE`, `PARCIAL`, `CONFIRMADA` o `SIN_DIFERENCIA`. |
| `accion_revision` | `VARCHAR(50)` | SÍ | Acción aplicada (`A_CONFECCION`, `DESTRIO`, `RECUENTO`, `CAJA_MAL_PUESTA`). |
| `cajas_resueltas` | `INTEGER` | NO | Cajas de la diferencia ya explicadas y confirmadas (soporta reparto entre varios destinos). |
| `ids_revision` | `TEXT` | SÍ | JSON con las confirmaciones de revisión (`id_confirmacion`, movimientos/reprocesos creados y cajas), usado por «Deshacer». |
| `usuario_revision` | `VARCHAR(100)` | SÍ | Usuario que confirmó la revisión. |
| `fecha_revision` | `DATETIME` | SÍ | Marca temporal de la última confirmación de revisión. |

### 3.14. Tabla: `CIERRE_DIA` (T-043)
Marcas manuales del cierre del día. Es una hoja de **solo añadir**; la última fila de cada `(fecha, paso)` manda.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `fecha` | `DATE` | NO | Día del cierre (`YYYY-MM-DD`, Europe/Madrid). |
| `paso` | `VARCHAR(20)` | NO | `recepciones` (solo SALTADO), `cambios` (solo HECHO) o `parte` (solo HECHO). |
| `estado` | `VARCHAR(20)` | NO | `SALTADO` o `HECHO`. |
| `usuario` | `VARCHAR(100)` | NO | Usuario del servidor que hace la marca. |
| `hora` | `VARCHAR(5)` | NO | Hora de la marca en `HH:mm` (Europe/Madrid). |
| `nota` | `VARCHAR(250)` | SÍ | Texto libre; vacío en las marcas actuales. |

Los pasos 2, 4 y 5 son automáticos y no admiten fila manual. El paso 6 también se marca solo cuando el parte sale por correo o se copia su texto.

### 3.14b. Tabla: `PARTE_LINEAS` (T-047)
Líneas configurables del parte de la noche («VISTA MÓVIL»). Es una hoja de **configuración** (se reemplaza entera con `adminConfigurarLineasParte`, reservada al propietario); no contiene stock ni movimientos. Los nombres reales los carga el director técnico en DEV, nunca el repositorio.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `familia` | `VARCHAR(100)` | NO | Familia del parte. Se compara con el nombre legible del grupo de `AGRUPACIONES`, sin mayúsculas ni tildes («TOMATE MORESCO» = «Moresco»). |
| `orden` | `INTEGER` | NO | Orden de la línea dentro de su familia. Vacío = posición en la lista cargada. |
| `etiqueta` | `VARCHAR(100)` | NO | Texto a la izquierda de la línea. |
| `formato` | `VARCHAR(100)` | SÍ | Texto en gris (formato o categoría), p. ej. «Cat. I» o «6x350g». |
| `articulo_contiene` | `VARCHAR(100)` | SÍ | La combinación artículo + caja solo cae en la línea si el artículo contiene este texto (sin mayúsculas ni tildes). Vacío = cualquiera. |
| `envase_contiene` | `VARCHAR(100)` | SÍ | Igual, para el envase. |
| `categoria` | `VARCHAR(20)` | SÍ | `I`, `II`, `EXTRA`… según `CalibreCategoria` (D-029). Vacío = cualquiera. |
| `activo` | `BOOLEAN` | NO | `SI`/`NO`. Vacío = activo. |
| `tipo` | `VARCHAR(100)` | SÍ | Nombre corto del tipo de producto para mostrar en V3 (T-052). Vacío = se deriva de `etiqueta` quitando la familia y «Tomate ». Varias líneas con el mismo `tipo` comparten color. |
| `color` | `VARCHAR(7)` | SÍ | Color hexadecimal `#RRGGBB` del tipo (T-052). Vacío = color estable derivado del nombre del tipo; sin línea configurada = `#71757E` («Otros»). |

Cada combinación artículo + caja con stock se asigna a **la primera línea activa** de su familia (por `orden`) cuyas condiciones cumple. Lo que no case con ninguna cae en una línea «Otros» de su familia y genera un aviso en la pantalla: nunca se pierde stock. Sin ninguna línea configurada, el parte agrupa por familia, artículo sin calibre y categoría.

Propiedades de configuración (ScriptProperties): `PARTE_OCULTAR_FAMILIAS_VACIAS` (`SI`/`NO`, por defecto `NO`) y `PARTE_DIAS_AVISO` (días de la partida más antigua para «Sacar primero», por defecto 4).



`crearCopiaSeguridad_(motivo)` es la única función que crea copias y registra el resultado
en `LOG_OPERACIONES`. La restauración se describe en `docs/RESTAURAR_COPIA.md`.

### 3.13. Tabla: `CLIENTES_EXCLUIDOS` (T-031)
Patrones de clientes cuyas ventas no pasan por el almacén. La comparación se hace con la
entidad normalizada (mayúsculas, sin acentos y sin espacios sobrantes).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `patron` | `VARCHAR(200)` | NO | Texto que debe contener la entidad del cliente. Se guarda normalizado. |
| `activo` | `BOOLEAN` | NO | Solo los patrones activos excluyen líneas. |
| `nota` | `VARCHAR(300)` | SÍ | Nota libre para el responsable. |
| `fecha_alta` | `DATETIME` | NO | Fecha y hora de alta. |
| `usuario` | `VARCHAR(100)` | NO | Usuario que dio de alta el patrón. |

Una línea de venta cuya entidad contiene un patrón activo recibe el estado
`CLIENTE_EXCLUIDO`: no genera movimientos, no va a `PENDIENTES` y se cuenta aparte en
`IMPORTACIONES.lineas_cliente_excluido`.

### 3.14. Tabla: `EQUIVALENCIAS_ARTICULO` (T-032)
Traducción de la descripción de artículo del informe de recepciones al nombre que usa el
informe de ventas. Solo afecta al nombre del artículo; el envase no se transforma.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `descripcion` | `VARCHAR(300)` | NO | Descripción de recepción normalizada: mayúsculas, espacios colapsados y sin sufijo `KG`/`UNID`/`UND`. |
| `nombre_articulo` | `VARCHAR(300)` | NO | Nombre de artículo de venta que se usará en la línea. |
| `activo` | `BOOLEAN` | NO | Solo las equivalencias activas se aplican. |
| `nota` | `VARCHAR(300)` | SÍ | Nota libre para el responsable. |

`FECHA_CORTE_IMPORTACION` (ScriptProperties) guarda la fecha de corte `yyyy-MM-dd` o vacía
(sin corte). Los documentos con fecha ≤ corte no se registran en `DOCUMENTOS` y se cuentan en
`IMPORTACIONES.lineas_anteriores_corte` (T-037).

`CLIENTES_FECHA_ENTREGA` (ScriptProperties) guarda un array JSON de patrones de clientes cuyas ventas llegan con fecha de entrega (día siguiente). Al importar una venta de esos clientes, `DOCUMENTOS.fecha_documento` conserva la fecha original del albarán y `MOVIMIENTOS.fecha_negocio` se apunta el día anterior (si cae en domingo, el sábado; T-049).

### 3.15. Tabla: `RECETAS` (T-055, T-078)
Recetas de confección bajo pedido y envases equivalentes. Se edita desde **Ajustes · Productos y recetas** o `adminConfigurarRecetas` (es una hoja de configuración; T-073 la copia completa).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_receta` | `VARCHAR(50)` | NO | Clave primaria generada con `nuevoId('REC')`. |
| `destino_articulo` | `VARCHAR(150)` | NO | Artículo destino normalizado. |
| `destino_envase` | `VARCHAR(150)` | NO | Envase destino normalizado. |
| `modo` | `ENUM` | NO | `FIJO`, `PREGUNTAR` o `EQUIVALENTE`. |
| `origenes` | `TEXT` | NO | JSON de objetos `{ articulo, envase, prioridad, rendimiento? }` ordenados por `prioridad`. |
| `rendimiento` | `DECIMAL` | NO | Cajas de destino por caja de origen (> 0; `1` en `EQUIVALENTE`). |
| `activa` | `BOOLEAN` | NO | `TRUE` si la receta está activa. |
| `desde` | `DATE` | NO | Fecha de entrada en vigor (`YYYY-MM-DD`). |
| `notas` | `TEXT` | SÍ | Observaciones libres. |
| `actualizado_por` | `VARCHAR(100)` | SÍ | Usuario que guardó o desactivó la receta. |
| `actualizado_en` | `DATETIME` | SÍ | Marca temporal ISO de la última modificación. |
| `reparto` | `ENUM` | SÍ | `PRIORIDAD` (por defecto y si está vacía: consume orígenes por orden de prioridad) o `DISPONIBILIDAD` (solo en `FIJO`/`PREGUNTAR` con 2+ orígenes y sin rendimiento por origen: reparte caja a caja según el stock directo disponible, desempatando por prioridad; si no llega, el resto va por prioridad y cascada; T-078). |

### 3.16. Hojas del muelle y lectura asistida por IA (T-089)
Las hojas de papel del muelle se custodian en cuatro hojas adicionales y una carpeta privada de Drive (**«STOCK LIGHT HOJAS»**, sin compartir), provisionadas de forma idempotente por `adminPrepararHojasMuelle()`. **Nunca modifican `MOVIMIENTOS`, `CAPAS_FIFO`, `STOCK_ACTUAL` ni `DOCUMENTOS`.**

#### A) Tabla: `AGRICULTORES` (configuración)
Chuleta configurable de agricultores (incluida en `HOJAS_CONFIGURACION_`; nace vacía y la rellena el responsable).

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `numero` | `VARCHAR(20)` | NO | Número de agricultor en la hoja del muelle. |
| `nombre` | `VARCHAR(150)` | NO | Nombre legible del agricultor. |
| `activo` | `BOOLEAN` | NO | `TRUE`/`SI` si está activo. |

#### B) Tabla: `HOJAS_LECTURAS` (solo añadir)
Registro de cada foto leída (una fila por intento de `apiLeerHoja`), con las dos lecturas de Claude, coste y trazabilidad.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_lectura` | `VARCHAR(50)` | NO | Clave primaria generada con `nuevoId('LEC')`. |
| `fecha_hora` | `DATETIME` | NO | Marca temporal ISO de la lectura. |
| `usuario` | `VARCHAR(100)` | NO | Usuario autenticado del servidor. |
| `codigo` | `VARCHAR(50)` | NO | Código QR de plantilla (ej. `HTORO-v9`). |
| `version_lector` | `INTEGER` | NO | Versión de `LectorHojas` (3). |
| `modelo` | `VARCHAR(60)` | NO | Modelo de Claude usado (`HOJAS_MODELO`) o `manual`. |
| `campos` | `TEXT` | NO | JSON `{ id: { a, b, p, d } }` (lectura A, lectura B, propuesto, dudoso). |
| `avisos` | `TEXT` | SÍ | Avisos del lector, Drive o IA. |
| `id_foto` | `VARCHAR(100)` | SÍ | ID del JPEG enderezado guardado en Drive (`AAAA-MM-DD_HHMM_<codigo>_<id_lectura>.jpg`). |
| `tokens_entrada` | `INTEGER` | NO | Suma de tokens de entrada de A y B. |
| `tokens_salida` | `INTEGER` | NO | Suma de tokens de salida de A y B. |
| `coste_usd` | `DECIMAL` | NO | Coste total en USD (también anotado en `LOG_IA`). |
| `duracion_ms` | `INTEGER` | NO | Duración total en milisegundos. |
| `error` | `TEXT` | SÍ | Error saneado (nunca incluye clave API). |

#### C) Tabla: `HOJAS_MUELLE` (solo añadir)
Registro de cambios de estado de cada hoja confirmada o anulada. Manda la última fila de cada `id_hoja`.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_hoja` | `VARCHAR(50)` | NO | Identificador de la hoja (`nuevoId('HOJ')`). |
| `id_lectura` | `VARCHAR(50)` | NO | Vínculo a `HOJAS_LECTURAS.id_lectura`. |
| `fecha_hora` | `DATETIME` | NO | Marca temporal ISO del cambio de estado. |
| `usuario` | `VARCHAR(100)` | NO | Usuario autenticado del servidor. |
| `estado` | `ENUM` | NO | `CONFIRMADA` o `ANULADA`. |
| `codigo` | `VARCHAR(50)` | NO | Código de plantilla. |
| `fecha` | `DATE` | NO | Fecha de la hoja (`YYYY-MM-DD`). |
| `agricultor` | `VARCHAR(20)` | SÍ | Número de agricultor confirmado. |
| `numero_hoja` | `VARCHAR(10)` | NO | Número de hoja (por defecto `1`). |
| `sigue` | `VARCHAR(5)` | NO | `SI` o `NO`. |
| `valores` | `TEXT` | NO | JSON con los valores confirmados por campo (saneado contra fórmulas). |
| `avisos_aceptados` | `TEXT` | SÍ | Avisos aceptados explícitamente por el responsable. |
| `motivo` | `VARCHAR(250)` | SÍ | Motivo obligatorio en filas `ANULADA`. |
| `huella` | `VARCHAR(64)` | NO | Huella de código, fecha, agricultor, hoja nº y líneas para detectar hojas repetidas. |

#### D) Tabla: `HOJAS_LINEAS` (solo añadir)
Líneas confirmadas de cada hoja del muelle.

| Campo | Tipo | Nulo | Descripción / Regla |
| :--- | :--- | :---: | :--- |
| `id_hoja` | `VARCHAR(50)` | NO | Vínculo a `HOJAS_MUELLE.id_hoja`. |
| `fila` | `INTEGER` | NO | Número de fila en la hoja. |
| `producto` | `VARCHAR(150)` | NO | Producto de la fila. |
| `columna` | `VARCHAR(100)` | SÍ | Columna de cajas/envase de la plantilla. |
| `agricultor` | `VARCHAR(20)` | SÍ | Agricultor de la línea o cabecera. |
| `fecha` | `DATE` | NO | Fecha de la hoja (`YYYY-MM-DD`). |
| `cajas` | `INTEGER` | NO | Cajas confirmadas (1..999). |
| `kilos` | `DECIMAL` | SÍ | Kilos confirmados. |
| `pale` | `VARCHAR(50)` | SÍ | Tipo de palé leído por el lector. |
| `marcas` | `VARCHAR(150)` | SÍ | Marcas X en hojas de carga. |
| `fecha_entrada` | `VARCHAR(20)` | SÍ | Fecha de entrada (DD/MM) en carga o cambios. |
| `cajas_hechas` | `INTEGER` | SÍ | Cajas hechas en hojas de cambios. |
| `destrio` | `INTEGER` | SÍ | Destrío en hojas de cambios. |

---

## 4. Reconciliación y Reconstrucción de Stock

Dado que `STOCK_ACTUAL` es una vista materializada para agilizar consultas inmediatas, STOCK-LIGHT cuenta con un procedimiento determinista de **Reconstrucción Integral**:

$$\text{Saldo Reconstruido}_{(art, env)} = \sum_{\text{capas activas}} \text{cajas\_restantes} \equiv \sum \text{MOVIMIENTOS.cajas} \times \text{signo}$$

### 4.1. Regla Clave sobre el Orden de Reconstrucción y Antigüedad FIFO
1. **Orden de Reproducción:** La reconstrucción reproduce los movimientos **en el orden exacto en que fueron registrados**, determinado por la columna `secuencia` (entero estrictamente creciente asignado bajo lock, D-022). Esto garantiza reproducir la disponibilidad de partidas que existía al momento de registrar cada venta o ajuste. Las filas históricas sin secuencia se ordenan por `fecha_hora` y `id_movimiento`.
2. **Fecha de Negocio y Antigüedad FIFO:** La columna `fecha_negocio` asigna la `fecha_capa` de las capas creadas y define la antigüedad de cada lote para el orden de consumo FIFO. **No** altera el orden de reproducción de los movimientos.
3. **Zona Horaria y Normalización (D-008):** Todas las fechas de negocio se interpretan y normalizan en `Europe/Madrid`. En Google Sheets se almacenan como texto explícito (`YYYY-MM-DD`, formato `@`) y se normalizan al leer para evitar desordenaciones por conversión automática a objetos Date.

Si se detectara alguna discrepancia física o técnica:
1. Se adquiere el bloqueo exclusivo con `LockService`.
2. Se limpian los registros de `STOCK_ACTUAL`.
3. Se recalcula el saldo a partir de la suma de `cajas_restantes` de las capas en estado `ACTIVA` en `CAPAS_FIFO` o reejecutando `rebuildStockFromMovements`.
4. Se actualizan en lote todas las filas de `STOCK_ACTUAL`.
5. Se libera el bloqueo.

## Hojas de recuento general y por variedad (T-095)

Las fechas (`fecha`, `corte`, `corte_anterior`, `fecha_entrada`) se guardan con formato de texto (`'@'`), **antes** de `setValues`, y se normalizan a `YYYY-MM-DD` al leer. `RECUENTOS` y `RECUENTO_LINEAS` no se exportan con la configuración.

### `RECUENTOS`
`id_recuento`, `tipo` (`GENERAL` | `VARIEDAD`), `estado` (`BORRADOR` | `APLICANDO` | `APLICADO` | `DESHECHO`), `fecha`, `corte`, `corte_anterior`, `creado_por`, `aplicado_por`, `fecha_hora`, `cajas_app`, `cajas_contadas`, `cajas_faltan`, `cajas_sobran`, `cerrados` (JSON con `alcance`, `deudas`, `pendientes`, `versiones` y `punto_partida`).

### `RECUENTO_LINEAS`
`id_linea`, `id_recuento`, `variedad`, `articulo`, `envase`, `agricultor`, `fecha_entrada`, `cajas_app`, `cajas_contadas` (vacío = sin contar, `0` = No queda, `NO_LLEGO` = No llego solo en `VARIEDAD`), `solo_total` (`SI` | `NO`), `contado_por`, `fecha_hora`.
