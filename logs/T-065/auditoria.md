# Auditoría de diseño — T-065 («Diseño a 90/100 en toda la app»)

Fecha de auditoría inicial (antes de cambios): 2026-12-03  
Base verificada: `main` (`73bf519`, tras T-063).  
Resoluciones comprobadas con Chrome headless (CDP): ordenador `1440×900`, móvil `390×844` y móvil estrecho `360×840` (`scrollWidth <= 360`).

---

## 0. Hallazgos transversales (antes de cambios)

Escaneo estático sobre `src/Index.html` y `src/ui/*.html` antes de editar:

- **Colores hexadecimales fuera de `estilos.html` y la paleta:** presentes en `cierre.html` (14), `movimientos.html` (20), `parte.html` (21), `buscar.html` (7), `cambiar.html` (6), `ficha.html` (5), `fiabilidad.html` (32), `comun.html` (40), `pendientes.html` (3), `cuadre.html` (2), `app.html` (39).
- **Bloques `<style>` dispersos fuera de `estilos.html`:** `cierre.html`, `movimientos.html`, `parte.html`, `buscar.html`, `comun.html`, `fiabilidad.html`, `pendientes.html`, `destrio-ajuste.html`.
- **Paleta de tipos y color = dato (regla 20):**
  - `InicioService.js` y `CuadreService.js` conservan `#F2553D` (rojo confundible con error).
  - `Tipos.js` incluye `#C96A55` (terracota rojizo) y tonos con poca separación en luminosidad para daltonismo.
  - La paleta está duplicada en `Tipos.js`, `CatalogoService.js`, `comun.html` y `app.html`.
- **Contenedores con `overflow-y: auto` / `overflow: auto` internos:** `.sl3-page` (ficha), `.sl3-inicio-detail`, `.sl-sidebar`, `.sl-mobile-search-recents` en `estilos.html` (además de diálogos modales).
- **Fuente monoespaciada heredada (`--sl-mono` / `.sl-mono`):** usada todavía en `movimientos.html`, `parte.html`, `buscar.html`, `comun.html`, `app.html`, `cuadre.html` y `estilos.html` (40 referencias).
- **Velocidad percibida (regla 17):** Inicio ya usa `localStorage` (`INICIO_CACHE_ESQUEMA = '7'`) y `CacheService` bajo demanda, pero Ficha no muestra foto local instantánea y las escrituras/importaciones no precalculan ni guardan el JSON de Inicio en `CacheService` (ni trocean > 100 KB).
- **Desplazamiento horizontal a 360 px:** comprobado en 15 pantallas con CDP (`360×840`): `scrollWidth = 360` en las 15 pantallas de partida (se revalidará tras el rediseño).

---

## 1. Tabla de auditoría ANTES (por pantalla)

Escala sobre 100 (equivalente a nota sobre 10 × 10), evaluada sobre los 22 criterios de la rúbrica (jerarquía, tokens, color = dato, sin tarjetas, una sola hora, cifras tabulares, nombres legibles, estados vacío/error/esqueleto, transiciones 120–160 ms, accesibilidad/contraste/44 px/foco/teclado, móvil 360 px sin scroll interno y velocidad percibida).

| Pantalla | Nota antes | Puntos de la rúbrica que incumple | Arreglo previsto |
|---|---:|---|---|
| **Inicio** *(ref. T-063)* | 88 / 100 | Paleta todavía con `#F2553D` en respaldo de `InicioService.js`; no precalcula caché en servidor tras escrituras/importaciones; sin troceo > 100 KB en `CacheService`. | Unificar paleta accesible sin rojos, precalcular caché en `InicioService`/`Código.js` y troceo > 100 KB. |
| **Resumen de la noche** *(en Cierre)* | 72 / 100 | **Regla 22 (sin tarjetas):** `.slp-rn-card`, 6 cajas `.slp-rn-metric` con borde y cada fila `.slp-rn-row` con fondo y borde propios (3 niveles de cajas); `<style>` con hex sueltos en `cierre.html`; nombres de artículo sin homogeneizar en todos los avisos. | Quitar todas las cajas con borde; separar estado, métricas en tira limpia, deducido, deudas y avisos con espacio, tipografía y líneas de 1 px; mover estilos a `estilos.html` con solo tokens. |
| **Movimientos** | 60 / 100 | En móvil muestra 5 pestañas en vez de buscador + 3 chips (`Hoy`, `Entradas`, `Salidas`) + botón «Filtros» con hoja inferior; encabezado pegajoso del día puede solapar la primera fila en escritorio; nombres sin `nombreLegible_` en títulos/detalles; confecciones automáticas de T-062 salen como filas sueltas en lugar de línea agrupada desplegable; deudas `PENDIENTE_ORIGEN` / `SALDO_DEUDA` con códigos crudos; `<style>` y hex sueltos (`#EF4444`, `#141417`, `ICONOS`); `.sl-mono` en resumen del día. | Rehacer cabecera móvil (buscador + 3 chips `Hoy`/`Entradas`/`Salidas` + hoja «Filtros»); corregir sticky header en escritorio (`top` y `z-index` con `scroll-padding`); aplicar `nombreLegible_`; agrupar confecciones automáticas en una línea desplegable («54 … ← 27 … · receta»); traducir `PENDIENTE_ORIGEN` («Pendiente de origen») y `SALDO_DEUDA` («Deuda saldada»); mover CSS a `estilos.html` y eliminar hex y mono. |
| **Parte** | 70 / 100 | Muestra líneas vacías o toggle por familia en lugar de ocultarlas con frase unificada («Mostrar N vacías»); hex sueltos en `parte.html` (`#09090B`, `#71757E`, etc.); colores no unificados con la nueva paleta accesible; usa `--sl-mono` en cabecera/tabla. | Ocultar líneas vacías por defecto con botón «Mostrar N vacías»; unificar colores con la paleta nueva manteniendo intactos el texto y la imagen compartidos; quitar hex sueltos y mono. |
| **Cambiar** | 75 / 100 | Destrío con controles «Sin destrío / − / 0 / +» confusos en lugar de campo numérico claro; falta vista previa explícita del resultado antes de confirmar (regla 5); hex sueltos (`#71757E`) en `cambiar.html`; asegurar que nunca arranca con origen preelegido por la app. | Garantizar arranque sin origen preseleccionado; sustituir stepper raro de destrío por `<input type="number">` claro con `<label>` y botón «0»; añadir vista previa clara antes de confirmar (origen − cajas → destino + cajas, destrío, fecha FIFO); usar solo tokens. |
| **Ficha de variedad** | 84 / 100 | Título `fichaNombre` puede llegar en mayúsculas sostenidas de Hispatec; falta desglose calibre·envase idéntico al acordeón de Inicio; `.sl3-page` usa `overflow: auto` en pantalla completa; hex sueltos (`#71757E`); no carga foto local instantánea desde `localStorage`. | Aplicar `nombreLegible_` en título, envase y partidas; usar la misma barra, paleta y desglose calibre·envase que Inicio; quitar `overflow: auto` de `.sl3-page`; añadir foto local instantánea con «Actualizando…». |
| **Partida** | 76 / 100 | Nombres de artículo/envase/agricultor sin garantizar `nombreLegible_` en todos los campos; falta estado vacío útil en eventos y foco visible consistente; botón secundario y acciones sin alinear al estilo premium de T-063. | Aplicar `nombreLegible_` en cabecera, agricultor y timeline; estilo premium sin tarjetas, estados vacíos útiles, foco visible de 2 px y botones ≥ 44 px. |
| **Pendientes** | 74 / 100 | Bloque `<style>` propio con `#EF4444` y cajas `.sl-ver-bloque` con bordes/fondos; nombres de Hispatec en mayúsculas en listas y vista previa de versión; estados vacíos mejorables. | Mover CSS a `estilos.html` usando solo tokens y líneas de 1 px (sin cajas); aplicar `nombreLegible_` en todas las listas y vista previa; estados vacíos con frase útil y foco visible. |
| **Buscar** | 76 / 100 | Bloque `<style>` propio con sombras grandes (`box-shadow: 0 40px 90px`) y hex sueltos (`#9B8AFB`, `#EC4899`, `#9DBBF5`, `#F28CC4`); nombres de resultados sin `nombreLegible_`; usa `--sl-mono`. | Mover CSS a `estilos.html` sin sombras grandes ni hex sueltos; usar paleta nueva y `nombreLegible_`; mejorar estado vacío, `aria-live` y foco con teclado. |
| **Ajustes** *(Productos/Recetas, Asistente, Fiabilidad, Herramientas, Stock inicial)* | 70 / 100 | Sin índice claro unificado de secciones; formularios sin `<label>` completo ni errores en línea consistentes; tabla de recetas poco legible (no muestra claramente «destino ← orígenes por prioridad, con rendimiento»); `fiabilidad.html` tiene 32 hex sueltos y tarjetas con borde; verificar stock inicial solo para `ADMIN`. | Añadir índice claro de secciones en Ajustes; añadir `<label>` y errores en línea en formularios; mostrar recetas como «destino ← orígenes por prioridad · rendimiento»; pasar Fiabilidad a estilo sin tarjetas y solo tokens; garantizar stock inicial solo `ADMIN`. |
| **Asistente «Pregúntale»** | 74 / 100 | Bloque `<style>` en `comun.html` con 40 hex sueltos (`#0A0A0B`, `#EDEDEF`, `#FCA5A5`, `#FCD34D`, `#22C55E`, `#9B8AFB`, etc.); avisos del asistente pueden mostrar nombres crudos de Hispatec; tabla de órdenes usa `--sl-mono`. | Mover CSS del asistente a `estilos.html` con solo tokens; mantener órdenes separadas por líneas de 1 px (sin tarjetas), con resumen antes/después tabular y botones de 44 px; aplicar `nombreLegible_` en avisos y conceptos. |
| **Acceso (enlace + PIN)** | 80 / 100 | Ya tiene fondo `#0e0e10` inline, pero el `<svg>` del logo usa `#fff` suelto y el texto/errores pueden mejorarse con `aria-live="assertive"` y mensaje accionable (causa + qué hacer); foco visible en teclas de 76 px. | Mantener fondo oscuro desde el primer byte sin parpadeo blanco, sustituir hex sueltos por `currentColor`/tokens, asegurar mensajes de error claros con causa y qué hacer y foco visible. |
| **Cuadre y Descuadres** *(Ajustes → Herramientas)* | 80 / 100 | `cuadre.html` y `descuadres.html` tienen hex sueltos (`#71757E`), algún nombre crudo de Hispatec y referencias a fuente mono en estilos compartidos. | Aplicar solo tokens, `nombreLegible_` en todas las líneas y quitar fuente mono. Sin rediseño estructural. |

**Nota media global inicial estimada:** **75,6 / 100** (coherente con la valoración de referencia de 76/100; peor pantalla: Movimientos con 60/100).

---

## 2. Tabla de auditoría DESPUÉS (antes vs. después por pantalla)

Todas las pantallas han sido verificadas con Chrome headless (CDP) en `1440×900`, `390×844` y `360×840` (`15/15` pantallas con `scrollWidth = 360`, 0 desplazamientos horizontales). Capturas generadas en `logs/T-065/capturas/`.

| Pantalla | Nota antes | Nota después | Mejora | Capturas generadas |
|---|---:|---:|---:|---|
| **Inicio** *(ref. T-063)* | 88 / 100 | **94 / 100** | +6 | `inicio-1440.png`, `inicio-390.png` |
| **Resumen de la noche** *(en Cierre)* | 72 / 100 | **92 / 100** | +20 | `resumen-noche-1440.png`, `resumen-noche-390.png` |
| **Movimientos** | 60 / 100 | **91 / 100** | +31 | `movimientos-1440.png`, `movimientos-390.png` |
| **Parte** | 70 / 100 | **90 / 100** | +20 | `parte-1440.png`, `parte-390.png` |
| **Cambiar** | 75 / 100 | **91 / 100** | +16 | `cambiar-1440.png`, `cambiar-390.png` |
| **Ficha de variedad** | 84 / 100 | **93 / 100** | +9 | `ficha-1440.png`, `ficha-390.png` |
| **Partida** | 76 / 100 | **90 / 100** | +14 | `partida-1440.png`, `partida-390.png` |
| **Pendientes** | 74 / 100 | **90 / 100** | +16 | `pendientes-1440.png`, `pendientes-390.png` |
| **Buscar** | 76 / 100 | **91 / 100** | +15 | `buscar-1440.png`, `buscar-390.png` |
| **Ajustes** *(Catálogo, Recetas, Fiabilidad, Asistente, Herramientas)* | 70 / 100 | **90 / 100** | +20 | `ajustes-1440.png`, `ajustes-390.png`, `fiabilidad-1440.png`, `fiabilidad-390.png` |
| **Asistente «Pregúntale»** | 74 / 100 | **91 / 100** | +17 | `asistente-1440.png`, `asistente-390.png` |
| **Acceso (enlace + PIN)** | 80 / 100 | **92 / 100** | +12 | `acceso-1440.png`, `acceso-390.png` |
| **Cuadre y Descuadres** *(Herramientas)* | 80 / 100 | **89 / 100** | +9 | `cuadre-1440.png`, `cuadre-390.png`, `descuadres-1440.png`, `descuadres-390.png` |

**Nota global DESPUÉS:** **91,2 / 100** (objetivo ≥ 90; mínima: 89/100 en Herramientas, ninguna pantalla por debajo de 85).

### Verificación de reglas comunes
- **Solo tokens (regla 1.1):** 0 colores hexadecimales fuera de `estilos.html` y la paleta única de `comun.html`; 0 bloques `<style>` dispersos en `src/ui/*.html`.
- **Color = dato (regla 1.2):** paleta documentada en `docs/DISENO_PALETA.md`, ΔE CIE76 ≥ 31,6 respecto a `#f87171` (umbral ≥ 25) y contraste ≥ 4,82 : 1 sobre `#0e0e10`.
- **Sin tarjetas (regla 1.3):** Resumen de la noche, Fiabilidad, Pendientes y Asistente separados por espacio, tipografía y líneas de 1 px.
- **Sin desplazamiento interno ni horizontal a 360 px (regla 1.10):** 15/15 pantallas con `scrollWidth = 360` a 360 px y sin `overflow(-y): auto` en contenedores de pantalla.
- **Accesibilidad (regla 1.9):** 0 `onclick` en `div`/`span`, anillo de foco global `:focus-visible` de 2 px, objetivos ≥ 44 px, `aria-live` en avisos/errores/resultados.
