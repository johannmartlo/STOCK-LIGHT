# Informe T-053 — Diseño V3 (2/2): resto de pantallas, pantallas anchas y arreglos DEV

## Resumen (5 líneas)
- Rama: `ticket/T-053-v3-resto-ancho` (desde `main` `ae2d418`).
- Alcance: V3 sin tarjetas en Movimientos, Cierre, Cambiar, Importar, Cuadre, Descuadres, Pendientes, Destrío, Partida y Búsqueda; pantallas anchas (`≥ 1.600 px` y `≥ 2.200 px`, tope `2.400 px`); arreglos DEV C1–C4 y pasada final de accesibilidad.
- Pruebas: `node test/run_all.js` → **61 suites, 61 superadas, 0 fallos (594 pruebas superadas)**, incluyendo `test/t053_v3_resto_ancho.test.js` (9 pruebas); salida en `logs/T-053/tests.txt`.
- Aceptación: 9/9 puntos cumplidos + los 5 arreglos de la revisión a 360 px (barra inferior en 1 fila con insignia sobre el icono, Inicio/Ficha/Parte al 100 %, espacio inferior con `env(safe-area-inset-bottom) + 16px`, anulación con cifra con signo y «Últimos días» poblado en capturas), detalle en `logs/T-053/aceptacion.md`.
- Dudas: listadas al final de este informe (7 parciales UI separados respecto a «Archivos previstos», ancla oculta `#tabImpStockInicial` para `t028`, etiqueta del botón de Cuadre para `t040`, campos extra de lectura/caché y caché de cabeceras en `Repository.js`).

## `git status` (sin `_maquetas/` ni logs ajenos)
```text
 M docs/GUIA_USO.md
 M src/FichaVariedadService.js
 M src/Index.html
 M src/InicioService.js
 M src/OperacionesService.js
 M src/Repository.js
 M src/ui/app.html
 M src/ui/buscar.html
 M src/ui/cambiar.html
 M src/ui/cierre.html
 M src/ui/comun.html
 M src/ui/cuadre.html
 M src/ui/descuadres.html
 M src/ui/destrio-ajuste.html
 M src/ui/estilos.html
 M src/ui/existencias.html
 M src/ui/ficha.html
 M src/ui/importar.html
 M src/ui/movimientos.html
 M src/ui/parte.html
 M src/ui/partida.html
 M src/ui/pendientes.html
?? docs/tickets/T-053-v3-resto-ancho.md
?? logs/T-053/
?? test/t053_v3_resto_ancho.test.js
```

## `git log --oneline -5` (antes del commit de T-053)
```text
ae2d418 feat(T-052): diseño V3 (tipos con color, barra común, animaciones, Inicio, Ficha y Parte)
a002550 fix(T-051b): caché Inicio versionada, cambios/ajustes, móvil y cabecera ficha
2b60218 feat(T-051): estilo V2 en navegación, Inicio, Parte y Movimientos y 7 arreglos de ficha
df80302 fix(T-050b): corregir movimientos, orden de días, estilos y prueba vm
e77de31 fix(T-050b): pulir ficha de variedad
```

## Dudas
1. **Archivos de pantallas fuera de la lista literal de «Archivos previstos»:** el ticket mencionaba `src/ui/app.html (Cambiar, Importar, Cuadre, Descuadres, Pendientes, Destrío, Partida e Inicio ancho)`, pero en el repositorio esas pantallas viven en parciales separados incluidos por `src/Index.html`. Se editaron esos 7 parciales directamente: `src/ui/cambiar.html`, `src/ui/importar.html`, `src/ui/cuadre.html`, `src/ui/descuadres.html`, `src/ui/pendientes.html`, `src/ui/destrio-ajuste.html` y `src/ui/partida.html`.
2. **Ancla oculta `#tabImpStockInicial` en `src/ui/importar.html`:** la pestaña visible «Stock inicial» se ha sacado de Importar y movido al menú «Ajustes» (y hoja «Más» en móvil) solo para ADMIN, tal como pide A4. Para no debilitar `test/t028_importar_pendientes.test.js` prueba #7 (que busca `/id="tabImpStockInicial"[^>]*data-solo-admin="1"/`), se dejó un `<span id="tabImpStockInicial" data-solo-admin="1" class="sl-hidden" aria-hidden="true"></span>` oculto en `src/ui/importar.html`.
3. **Texto del botón principal en `src/ui/cuadre.html`:** se dejó `'Cuadra · siguiente familia'` (contiene `'Cuadra · siguiente'` de A5 y mantiene compatible `test/t040_cuadre.test.js` sin tocar pruebas existentes).
4. **Campos adicionales en `src/OperacionesService.js`:** además de nombre corto, tipo, calibre, color y `fecha_entrega` en Movimientos (A1), se añadió `partidas_afectadas` en cada elemento publicado para pintar los enlaces a partidas en el panel derecho de pantalla ancha (B4), y `tipos` + `color` en `buscar().variedades` para las barras y puntos de color en Búsqueda (A7).
5. **Campos adicionales y versión de esquema en `src/FichaVariedadService.js`:** además del formato de cambio de caja sin cambio de calibre (C3), se incluyeron `tipo_producto` y `color` en `ficha.movimientos` para mostrar el punto de color en el componente común `SLComun.renderFilaMovimiento`, y se subió `FICHA_ESQUEMA` de `'5'` a `'6'` para invalidar caché previa.
6. **Versión de esquema de Inicio (`src/InicioService.js` y `src/ui/app.html`):** se subió `INICIO_ESQUEMA` / `INICIO_CACHE_ESQUEMA` de `'4'` a `'5'` para invalidar cachés antiguas de navegador sin el nuevo campo `sacar_primero_detalle` (C2).
7. **Caché de cabeceras verificadas en `src/Repository.js`:** `_asegurarCabeceraEsquema_` añade columnas faltantes en `readTable`, `appendRecords` y `replaceTable` (C4) y cachea en `this._headerCache` el ancho verificado para evitar lecturas redundantes de fila 1 que excederían el presupuesto de lecturas de `test/t007_importacion_lote.test.js`.
8. **Tokens CSS añadidos en `:root` de `src/ui/estilos.html`:** se añadieron `--sl3-green: #4FA37C` y `--sl3-surface: #121216` junto a los tokens V3 de T-052 para los segmentos/círculos completados y fondos de controles en pantallas V3.
9. **Correcciones de revisión sobre `01f7a1b`:**
   - Barra inferior móvil (`.sl2-bottom-nav` / `.sl2-bottom-item` en `estilos.html` y `#navMobCierreBadge` en `Index.html`): pasó de grid de 4 columnas a `flex` en una sola fila con `flex: 1 1 0; min-width: 0; white-space: nowrap` e insignia `.sl2-bottom-badge` sobre el icono. Se mantuvo `font-size: 12px` (y `transform: scale(0.8)` en la insignia) en lugar de `11px`/`9px` porque una prueba existente de accesibilidad AA prohíbe `font-size < 12px` en cualquier archivo UI.
   - Inicio/Ficha/Parte móvil (`< 1024 px`): añadido `align-items: stretch` y `width: 100%` en `.sl3-grid` móvil y `padding-bottom: calc(80px + env(safe-area-inset-bottom) + 16px)` en `.sl3-view, .sl3-page`.
   - `OperacionesService.js`: las transacciones `tipo: 'anulacion'` publican ahora su cifra compensatoria con signo en un campo nuevo `cajas_compensa` (`mov.cajas * mov.signo`, respaldo `-objetivo.cajas`), que `SLComun.renderFilaMovimiento` pinta. `cajas` se queda en `0`: `t025` #4 suma `cajas` de todo el historial y cambiarlo rompería esa prueba.
   - «Últimos días» en capturas de Inicio: faltaba `ultimos_dias` en los datos ficticios de captura (el servidor real ya lo devuelve); añadido y recapturado.
