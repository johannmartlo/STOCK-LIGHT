# Informe T-051 + T-051b — Estilo V2 en Inicio, Parte, Movimientos y barra de navegación + arreglos de ficha y revisión DEV (8–13)

## Resumen (5 líneas)
- **Rama:** `ticket/T-051-v2-pantallas` (desde `main` `df80302`, sobre `2b60218`)
- **Commit:** ver `git log --oneline -5` abajo (añadido T-051b puntos 8–13 en la misma rama)
- **Pruebas:** 59 suites, 578 pruebas superadas, 0 fallos (`logs/T-051/tests.txt`)
- **Aceptación:** cumplidos T-051 (1–5, 7) y T-051b (8–13) con pruebas automatizadas nuevas para 8 y 11; punto 6 (capturas) pendiente en DEV como en T-051
- **Dudas:** ver sección «Dudas» al final (`FICHA_ESQUEMA` subido a `'4'` por el cambio de formato de cabecera del punto 13; campos aditivos `cambios_caja`/`ajustes` en `serie_campana` para coherencia del gráfico en Campaña; y las dudas previas de T-051)

## Comprobación de criterios de aceptación (T-051 + añadido T-051b)
1. **Invariantes (30 semillas, `test/t051_v2_pantallas.test.js` prueba 1):** `FichaVariedadService._ultimosDias_` separa `cambios` (solo reprocesos) y `ajustes` (recuentos, cuadres, destríos y sus anulaciones, sin `STOCK_INICIAL`), encadena con `quedan(d) = quedan(d−1) + entran − salen + cambios + ajustes` y cumple `quedan(hoy) === total`.
2. **Anulación de recuento y cambio de caja (`test/t051_v2_pantallas.test.js` prueba 2):** anulación de recuento de −34 produce `{ nombre: 'Anulación de recuento', calibre: 'S/C', cajas: +34 }`; cambio de caja produce `{ nombre: 'Cambio G → M', cajas: 18 }` sin número en el título; proveedor legible en `partidas_por_dia` (E6) y `0 días` → `Hoy` (E7).
3. **Clave de caché con `FICHA_ESQUEMA` (`test/t051_v2_pantallas.test.js` prueba 3):** `FICHA_ESQUEMA = '4'` encabeza la clave de caché de `FichaVariedadService`; con otro valor de esquema no se reutiliza la entrada guardada.
4. **Render en `vm` (`test/t051_v2_pantallas.test.js` prueba 4):** cargando `comun.html`, `ficha.html`, `movimientos.html`, `parte.html` y `app.html` en el mismo contexto, se verifica `.txt-corte`, signo menos `−` (U+2212), `—` para cero en Movimientos, Parte y Sacar primero, y que `SLMov.renderFilaMovimiento === SLFicha.renderFilaMovimiento` (función única en `src/ui/comun.html`).
5. **Sin estilos sueltos F19 (`test/t051_v2_pantallas.test.js` prueba 5):** comprobado que `app.html`, `existencias.html`, `parte.html`, `movimientos.html` y `ficha.html` no contienen `style="..."` con colores hexadecimales ni `font-size` en píxeles.
6. **Capturas (360, 390 y 1280 px):** no se han generado capturas en este entorno sin navegador con render de la web app; pendiente de verificación visual en DEV.
7. **Apps Script y suite completa (`test/t051_v2_pantallas.test.js` prueba 7 y `logs/T-051/tests.txt`):** sin campos estáticos de clase (`t045b` en verde), `node test/run_all.js` con 59/59 suites y 578 pruebas en verde (0 fallos).
8. **Caché de Inicio versionada (`test/t051_v2_pantallas.test.js` prueba 8 y `test/t045_velocidad.test.js`):** `INICIO_ESQUEMA = '3'` prefija la clave de `CacheService` (`${esquema}:inicio:...`) en `src/InicioService.js` y `INICIO_CACHE_ESQUEMA = '3'` prefija la clave de `localStorage` (`sl_inicio_3_...`) en `src/ui/app.html`. Comprobado que otra versión de esquema no reutiliza la entrada en servidor ni en `localStorage`. Ajustada la clave esperada en `test/t045_velocidad.test.js` (línea 413) usando `INICIO_ESQUEMA` sin debilitar la aserción de troceado.
9. **Chip y etiqueta del gráfico en Inicio (`test/t051_v2_pantallas.test.js` prueba 9-13):** `InicioService` añade `cambios_caja` y `ajustes` a `resumen_hoy` y `serie_campana` (manteniendo `cambios` y `texto` intactos para T-049); `app.html` separa «cambios −6» y «ajustes +1» tanto en el chip (`#deskTotalDelta`) como en la etiqueta del gráfico (`.sl2-chart-tip`).
10. **Inicio móvil — «Sacar primero» (`src/ui/existencias.html` y `src/ui/estilos.html`):** en `@media (max-width: 1023px)` `.sl2-inicio-grid > .sl2-column { display: contents }` ordena Hero (1) → Búsqueda (2) → Recientes (3) → Sacar primero (4) → Variedades (5) → Últimos días (6), manteniendo intactas las 2 columnas en escritorio.
11. **«Últimos días» en móvil (`src/ui/comun.html`, `src/ui/estilos.html`, `src/ui/ficha.html`, `src/ui/app.html` y `test/t051_v2_pantallas.test.js` prueba 9-13):** `Entran` (`.sl2-day-in`) se muestra siempre; `SLComun.visibilidadColumnasUltimosDias` marca con `.sl2-day-empty-mob` (`display: none` en `max-width: 1023px`) `Cambios` o `Ajustes` cuando están vacíos en todos los días visibles, sin ocultar nunca `Entran`.
12. **Movimientos móvil (`src/ui/movimientos.html`, `src/ui/estilos.html` y `test/t051_v2_pantallas.test.js` prueba 9-13):** en móvil encima de la lista solo aparecen buscador, botón «Filtros» con contador de filtros activos (`#histFiltrosBadge`) y una sola fila deslizable de chips de tipo; Variedad, Día, Desde y Hasta viven en la hoja inferior `#histFiltrosSheet` (en escritorio se muestran en línea sin cambios).
13. **Ficha — cabecera legible (`src/FichaVariedadService.js` y `test/t051_v2_pantallas.test.js` prueba 9-13):** `nombre` y `envase_principal` de la ficha pasan por `this._legible_(...)` (`nombreLegible_`), convirtiendo p. ej. «HUEVO DE TORO» en «Huevo de Toro» y «CAJA CARTON 40X30» en «Caja Cartón 40x30».

## `git status` (sin `_maquetas/` ni logs ajenos)
```
 M logs/T-051/informe.md
 M logs/T-051/tests.txt
 M src/FichaVariedadService.js
 M src/InicioService.js
 M src/ui/app.html
 M src/ui/comun.html
 M src/ui/estilos.html
 M src/ui/existencias.html
 M src/ui/ficha.html
 M src/ui/movimientos.html
 M test/t045_velocidad.test.js
 M test/t051_v2_pantallas.test.js
```

## `git log --oneline -5` (antes del commit de T-051b)
```
2b60218 feat(T-051): estilo V2 en navegación, Inicio, Parte y Movimientos y 7 arreglos de ficha
df80302 fix(T-050b): corregir movimientos, orden de días, estilos y prueba vm
e77de31 fix(T-050b): pulir ficha de variedad
b51037e fix(T-050): fechas dd/mm en la imagen de compartir
ec1d6f1 docs(T-050): aclarar límites de medición
```

## Dudas
1. **`FICHA_ESQUEMA` subido de `'3'` a `'4'` en `src/FichaVariedadService.js`:** al cambiar el formato de `nombre` y `envase_principal` en la respuesta de la ficha (punto 13), se subió `FICHA_ESQUEMA` para que las fichas ya cacheadas en DEV no sigan mostrando el nombre en mayúsculas tras desplegar.
2. **Campos aditivos `cambios_caja` y `ajustes` en `serie_campana` (`src/InicioService.js`):** además de `resumen_hoy` y `serie` (30 días), se añadieron `cambios_caja` y `ajustes` a `serie_campana` para que la etiqueta del gráfico en modo «Campaña» también separe cambios y ajustes (punto 9), sin alterar el campo `cambios` existente.
3. **Ajuste en `test/t045_velocidad.test.js` (autorizado en punto 8):** se actualizó la línea 413 para construir `claveIndice` con `${INICIO_ESQUEMA}:inicio:...`; la comprobación de troceado (`__chunks > 1`) y resto de aserciones permanecen idénticas.
4. **Dudas previas de T-051 ya recogidas en `2b60218`:** 2 líneas actualizadas en `test/t050_ficha_variedad.test.js` por E3/E5, limpieza de `style="..."` heredados en `src/ui/app.html` por F19, y capturas del punto 6 pendientes en DEV.
