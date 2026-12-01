# Informe final — T-055 (Recetas de confección y catálogo abierto)

## Resumen (5 líneas)
- **Rama:** `ticket/T-055-recetas` (creada desde `main` en `fa9beb0`), con un commit separado por cada parte A–F, pruebas/documentación y la corrección de cobertura por línea (`7870a6c`).
- **Commits de código:** `f5978e5` (A), `89a60a9` (B), `4c89529` (C), `27298c0` (D), `a09e68e` (E), `771c247` (F), `82c3cf1` (pruebas/docs/logs), `7870a6c` (fix cobertura `LINEA` en recetas `FIJO`). Motor intacto (`MovementService`, `Libro`, `InventoryEngine`, `Reproceso`: 0 cambios).
- **Pruebas:** `node test/run_all.js` → **63 suites superadas, 622 pruebas superadas, 0 fallos** (incluyendo 16 pruebas en `test/t055_recetas.test.js` y salida completa en `logs/T-055/tests.txt`).
- **Aceptación:** 14/14 puntos cumplidos (ver `logs/T-055/aceptacion.md`) + 2 pruebas adicionales de regresión para albarán con dos líneas `FIJO` (10+6), una línea de 16 y línea `FIJO` con dos orígenes (O1+O2).
- **Dudas:** ver sección «Dudas» más abajo (en la corrección `7870a6c` no hay cambios no pedidos; se mantienen listadas las dudas previas del ticket).

## Resultado de la revisión D3 (restos con catálogo escrito en código)

Se comprobó mediante búsqueda en toda la carpeta `src/` (incluyendo `src/ui/*.html`, `src/Index.html` y todos los servicios activos V3: `InicioService`, `FichaVariedadService`, `ParteService`, `CuadreService`, `CierreService`, `DescuadreService`, `OperacionesService`, `ImportacionService`, `PendientesService`):

1. **`src/StockQueryService.js`** (`DEFAULT_GRUPOS_ENVASE` y respaldo `baseGroups` en `obtenerStockVisualResumen`):
   - **Uso actual:** Ninguna pantalla V3 ni servicio activo de operación diaria lo llama. Solo es instanciado por el servicio heredado `OperationalSafetyService.js` y los endpoints heredados `apiObtenerStock*` cubiertos por pruebas históricas de fases 1–5.
   - **Acción:** Marcados explícitamente como `HEREDADO (revisión T-055 D3)` en comentarios sin borrar código ni romper pruebas heredadas.
2. **`src/MatrizComercialData.js`:**
   - **Uso actual:** Ninguna pantalla V3 ni servicio activo lo llama. Solo es importado por el servicio heredado `MasterInitializationService.js` (pruebas de fase 8).
   - **Acción:** No se ha modificado (no está en «Archivos previstos») ni borrado; queda identificado como archivo heredado.
3. **`src/SemillaCatalogo.js`:**
   - **Uso actual:** Ninguna pantalla V3 ni servicio diario lo llama directamente. Solo se usa en la siembra inicial idempotente (`sembrarCatalogo` / `adminInstalarStockLight` / `MasterInitializationService`) y como respaldo de `CommercialGroupResolver` si el repositorio no tiene tablas de catálogo.
   - **Acción:** No se ha modificado (no está en «Archivos previstos») ni borrado; sigue cumpliendo únicamente el rol de semilla inicial de instalación.

## `git status`

```text
On branch ticket/T-055-recetas
Untracked files:
  (use "git add <file>..." to include in what will be committed)
	docs/tickets/T-056a-preguntale.md
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```

*(Los 4 archivos sin rastrear ya existían o son ajenos a T-055 y no se han añadido a ningún commit.)*

## `git log --oneline -8`

```text
7870a6c fix(T-055): sumar cobertura por LINEA en recetas FIJO con varias lineas por albaran
c7a7992 docs(T-055): informe final, auditoria D3 y dudas
82c3cf1 test(T-055): pruebas de aceptacion, guia de uso y logs de verificacion
771c247 fix(T-055 F): actualizarCampo_, dia_carga en vistas, vista previa parcial, plurales y dia sin actividad
a09e68e feat(T-055 E): ajustes Productos y recetas para administrador
27298c0 feat(T-055 D): catalogo abierto, calibres por patron y alta guiada en pendientes
4c89529 feat(T-055 C): confecciones pendientes, paso 3 del cierre y cruce con descuadres
89a60a9 feat(T-055 B): importacion y reintento con recetas FIJO, PREGUNTAR y EQUIVALENTE
```

## Dudas

1. **`test/t054_funcionamiento.test.js` (fuera de «Archivos previstos», líneas 418–419):**
   - **Qué cambió:** se actualizó la expresión regular en las líneas 418 y 419 de `/1 albaranes del 30\/11 importados el 01\/12 a las 19:39/` a `/1 albarán del 30\/11 importado el 01\/12 a las 19:39/`.
   - **Motivo:** esas dos aserciones de T-054 fijaban literalmente la errata de plural (`1 albaranes ... importados`) que el punto F5 de T-055 pide corregir a singular («1 albarán del dd/mm»). No se debilitó ninguna prueba: sigue comprobando el mismo texto exacto con la concordancia corregida.
2. **`docs/tickets/T-055-recetas-catalogo-abierto.md` (incluido en commit `f5978e5` sin editar):**
   - **Qué cambió:** el archivo del ticket estaba presente sin rastrear en el directorio de trabajo sobre `fa9beb0` y quedó añadido tal cual (sin ninguna edición) en el commit `f5978e5` de la Parte A. Si se prefiere que el ticket no forme parte del diff de la rama, puede sacarse con `git rm --cached` en revisión.
3. **APIs auxiliares añadidas en `src/Código.js`, `src/Seguridad.js` y `docs/API_PUBLICA.md` (dentro de «Archivos previstos»):**
   - Además de las funciones nombradas explícitamente en el ticket (`adminConfigurarRecetas`, `apiListarRecetas`, `apiGuardarReceta`, `apiDesactivarReceta`, `apiListarConfeccionesPendientes`, `apiResolverConfeccion`, `apiDescartarConfeccion`), se añadieron `apiSugerirAltaProducto` (`ENCARGADO`), `apiObtenerProductosAjustes` (`ADMIN`) y `apiGuardarProductoAjustes` (`ADMIN`) para dar soporte servidor al alta guiada en Pendientes (D1) y a la pantalla Ajustes · «Productos y recetas» (E1–E2), todas protegidas con sesión/rol y clasificadas en `docs/API_PUBLICA.md`.
4. **Inyección de la vista y menú de Ajustes · «Productos y recetas» desde `src/ui/app.html`:**
   - Como `src/Index.html` no figuraba en «Archivos previstos», no se modificó `src/Index.html`; la entrada de menú (`#btnAjustesProductosRecetas`, `#masProductosRecetas`) y la sección `#viewAjustesProductos` se inyectan dinámicamente en `src/ui/app.html` (siguiendo el mismo patrón de `inyectarAccionCuadreMovil`).
5. **Criterio de día sin actividad (F6) frente a días en curso:**
   - En `CierreService._pasoImportacion_`, cuando no hay documentos del tipo ni importación confirmada ese día, se devuelve `estado: 'SALTADO'` con `detalle: 'Sin actividad ese día'` para **domingos** y **días pasados** (`fecha < hoy`), manteniendo `PENDIENTE` para un día laborable en curso (`fecha >= hoy` y no domingo) de modo que los pasos 1 y 2 del día actual sigan pidiendo importar recepciones y ventas antes de cerrar y las pruebas existentes de `t043` y `t054` sigan intactas.
6. **Corrección pre-fusión (`7870a6c`):**
   - Ningún cambio fuera de lo pedido (`ImportacionService.js`, `DescuadreService.js`, `test/t055_recetas.test.js` y `logs/T-055/*`). Nota informativa: `PendientesService.js` no se tocó por respeto estricto a «No cambies nada más»; los movimientos antiguos o sin `;LINEA:` mantienen el comportamiento previo.
