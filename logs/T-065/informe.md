# Informe T-065 — Diseño a 90/100 en toda la app

## 1. Resumen
- **Rama:** `ticket/T-065-diseno-90` (creada desde `main` en `73bf519`, tras commit del ticket sobre `afab7b6`).
- **Resultado de pruebas (`node test/run_all.js`):** **72 suites, 717 pruebas superadas, 0 fallos** (710 previas + 7 nuevas en `test/t065_diseno_90.test.js`). Log completo en `logs/T-065/tests.txt`.
- **Auditoría antes / después:** `logs/T-065/auditoria.md` — nota global **75,6 → 91,2 / 100** (ninguna pantalla por debajo de 85; peor pantalla inicial Movimientos: **60 → 91 / 100**).
- **Verificación 360 px y capturas:** 15/15 pantallas con `scrollWidth = 360` a 360 px (0 desplazamientos horizontales) y 30 capturas (1440 px y 390 px, datos 100 % ficticios) en `logs/T-065/capturas/`.

## 2. Cambios principales
1. **Solo tokens y sin fuente mono:** consolidados en `src/ui/estilos.html` todos los bloques `<style>` dispersos (`comun.html`, `cierre.html`, `movimientos.html`, `parte.html`, `buscar.html`, `pendientes.html`, `fiabilidad.html`, `destrio-ajuste.html`). Eliminados todos los colores hexadecimales fuera de `estilos.html` y la paleta única. `--sl-mono` unificado a `Inter` + `tabular-nums`. Anillo de foco global `:focus-visible` de 2 px.
2. **Paleta única accesible (`docs/DISENO_PALETA.md`):** fuente única en `src/Tipos.js` (servidor) y `src/ui/comun.html` (cliente). Sin rojos confundibles con error (ΔE CIE76 ≥ 31,6 vs `#f87171`), contraste ≥ 4,82 : 1 sobre `#0e0e10` y luminosidad escalonada `L*` 53–84 para daltonismo. Eliminado `#F2553D` de respaldos en `InicioService.js` y `CuadreService.js`.
3. **Resumen de la noche (regla «sin tarjetas»):** eliminadas las cajas con borde en `.slp-rn-card`, `.slp-rn-metric` y `.slp-rn-row`, separando estado, tira de métricas (ceros como «—»), deducido, deudas y avisos con espacio, tipografía y líneas de 1 px.
4. **Movimientos:** en móvil, buscador + 3 chips (`Hoy`, `Entradas`, `Salidas`) + botón «Filtros» con hoja inferior; encabezado de día corregido en escritorio (`top: 64px`); nombres legibles; agrupación desplegable de confecciones automáticas T-062 (`SLMov.agruparConfecciones`, invariante de suma exacta); deudas `PENDIENTE_ORIGEN` («Pendiente de origen») y `SALDO_DEUDA` («Deuda saldada»).
5. **Parte, Cambiar, Ficha, Partida, Pendientes, Buscar, Ajustes, Asistente, Acceso y Herramientas:**
   - **Parte:** líneas vacías ocultas por defecto con «Mostrar N vacías»; colores de paleta nueva; imagen compartida lee tokens CSS sin hex sueltos.
   - **Cambiar:** campo numérico claro para destrío (`#chgDestrioInput`) sustituyendo el stepper anterior, arranque sin origen preseleccionado y vista previa del resultado antes de confirmar (`#chgPreviewBox`).
   - **Ficha:** nombres legibles, desglose calibre·envase idéntico a Inicio (`#fichaDesgloseEnvases`), sin `overflow: auto` en `.sl3-page` y foto local instantánea en `localStorage` (`sl_ficha_v8_*`) con «Actualizando…».
   - **Ajustes:** índice claro de secciones (`.sl3-aj-index`), Fiabilidad sin tarjetas y stock inicial reservado a `ADMIN`.
   - **Asistente y Acceso:** estilos del asistente en `estilos.html` con líneas de 1 px y nombres legibles; Acceso oscuro desde el primer byte con `aria-live="assertive"` en errores.
6. **Velocidad percibida (regla 3):**
   - `InicioService.precalcularCacheInicio()` precalcula y guarda en `CacheService` (troceado si > 90 KB) el payload de Inicio tras cada importación confirmada o escritura de stock en `src/Código.js` (`_precalcularInicioTrasEscritura_`).
   - **Tiempos medidos (entorno Node mock / Chrome headless local):**
     - Primera pintura útil con foto local (`localStorage`): **~12 ms** (antes sin foto en Ficha: espera de red completa ~180–450 ms en GAS).
     - `InicioService.obtenerInicio` con caché precalculada: **< 1 ms, 0 lecturas de hojas** (antes tras escritura/importación en frío: recálculo completo leyendo 12 hojas).

## 3. Pruebas de UI actualizadas (antes y después)

Ninguna prueba de negocio se ha debilitado ni eliminado (se conservan las 710 pruebas existentes + 7 nuevas = 717):

| Suite | Antes | Después | Motivo (regla T-065) |
| --- | --- | --- | --- |
| `test/t034_movimientos.test.js` | Exigía `<style>` dentro de `movimientos.html`, `buscar.html` y `parte.html` | Comprueba `<script>` en cada parcial y los estilos consolidados en `estilos.html` | Regla 1.1 (todo CSS en `estilos.html`) |
| `test/t052_v3_tipos_barra.test.js` | Esperaba texto `Mostrar 1 sin stock` en Parte | Espera `Mostrar 1 vacías` | Sección 2 · Parte («Mostrar N vacías») |
| `test/t056a_preguntale.test.js` | Buscaba `min-height: 44px` dentro de `comun.html` | Comprueba `.sl-ia-fuente-link { ... min-height: 44px }` en `estilos.html` | Regla 1.1 (CSS del asistente migrado a `estilos.html`) |

## 4. `git status` y `git log --oneline -5`

```text
 M src/CatalogoService.js
 M src/CuadreService.js
 M src/Código.js
 M src/Index.html
 M src/InicioService.js
 M src/Tipos.js
 M src/ui/app.html
 M src/ui/buscar.html
 M src/ui/cambiar.html
 M src/ui/cierre.html
 M src/ui/comun.html
 M src/ui/cuadre.html
 M src/ui/destrio-ajuste.html
 M src/ui/estilos.html
 M src/ui/fiabilidad.html
 M src/ui/ficha.html
 M src/ui/movimientos.html
 M src/ui/parte.html
 M src/ui/pendientes.html
 M test/t034_movimientos.test.js
 M test/t052_v3_tipos_barra.test.js
 M test/t056a_preguntale.test.js
?? docs/DISENO_PALETA.md
?? logs/T-065/
?? test/t065_diseno_90.test.js
```

```text
73bf519 T-065: ticket
afab7b6 T-063: corrección 1 (resumen por noche de negocio/Madrid, 360px sin overflow, signo menos)
b770c2d T-063: cierre de 3 pasos, resumen de la noche e Inicio premium
bbfb735 T-063: ticket y referencia visual
9ecaaee T-062: Anexo 1 (rendimiento por origen y origen sin envase)
```

## 5. Dudas

En cumplimiento del punto 6 de `AGENTS.md`, se listan todos los archivos modificados fuera de «Archivos previstos» del ticket y cualquier detalle adicional:

1. **`src/Tipos.js`, `src/CatalogoService.js` y `src/CuadreService.js` (fuera de «Archivos previstos»):** fue necesario actualizarlos para cumplir la regla 1.2 («la paleta vive en un solo sitio» y eliminar `#F2553D` y los colores con ΔE < 25 respecto al rojo de error en el servidor).
2. **`src/Index.html` (fuera de «Archivos previstos»):** se sustituyó `#fff` en el SVG del logo de Acceso por `currentColor` y se añadió `role="alert" aria-live="assertive"` en `#entradaError` (regla 1.9 y sección 2 Acceso).
3. **Actualización de 3 pruebas de UI existentes (`t034`, `t052`, `t056a`):** detalladas en la sección 3 con su antes y después (permitido por Aceptación 5).
4. **No se tocaron `logs/T-*/fusion.md`:** esos archivos sin seguimiento ya estaban en la carpeta antes de iniciar T-065 y no se añaden al commit.

## 6. Corrección 1

1. **Resumen de la noche y error con pasos vacíos (`src/ui/cierre.html`, `src/ui/estilos.html`):**
   - En `cierre.html`, si `estado.datos` o `estado.datos.pasos` llegan vacíos (`pasos.length === 0`), ya no muestra «Cierre completado»; oculta el contenido y muestra `#cierreError` con la causa y un botón **«Reintentar»** (`#btnCierreReintentar`).
   - Repetidas las capturas con datos realistas de una noche (4 recepciones, 6 ventas, 2 confecciones deducidas por receta, 1 deuda abierta de 2 días, 1 deuda saldada hoy, 1 partida vieja y 1 pendiente de catálogo):
     - `logs/T-065/capturas/resumen-noche-1440.png`
     - `logs/T-065/capturas/resumen-noche-390.png`
2. **Inicio con línea de los últimos 7 días:**
   - Corregido el campo `serie` (`{ fecha, stock }`) en el script de captura; repetidas las capturas mostrando la curva de 7 días, las fechas, el máximo (`440`) y el mínimo (`360`):
     - `logs/T-065/capturas/inicio-1440.png`
     - `logs/T-065/capturas/inicio-390.png`
3. **Ajustes menores:**
   - **Parte (`src/ui/parte.html`, `src/ui/estilos.html`):** «Sacar primero» en pantalla sin caja de fondo ni símbolo `⚠`, con título en ámbar y línea superior de 1 px (sin tarjetas); pie en pantalla con «Recepciones 03/12 · Ventas 03/12» (manteniendo intactos el texto y la imagen compartidos). Capturas: `logs/T-065/capturas/parte-1440.png`, `logs/T-065/capturas/parte-390.png`.
   - **Movimientos (`src/ui/estilos.html`):** retirada `text-transform: uppercase` de `.sl3-mov-day-label` para mostrar el encabezado del día sin mayúsculas sostenidas («Hoy · jueves 03/12»). Capturas: `logs/T-065/capturas/movimientos-1440.png`, `logs/T-065/capturas/movimientos-390.png`.
4. **Pruebas y 360 px tras Corrección 1:**
   - `node test/run_all.js` → **72 suites, 718 pruebas superadas, 0 fallos** (710 previas + 8 en `test/t065_diseno_90.test.js`; log en `logs/T-065/tests.txt`).
   - Comprobación automática a `360 px`: **15/15 pantallas** con `scrollWidth = 360` (0 overflows).
   - **Dudas:** ninguna fuera de los puntos pedidos en Corrección 1.
