# Informe T-051 — Estilo V2 en Inicio, Parte, Movimientos y barra de navegación + 7 arreglos de la ficha

## Resumen (5 líneas)
- **Rama:** `ticket/T-051-v2-pantallas` (desde `main` `df80302`)
- **Commit:** ver `git log --oneline -5` abajo (se incluye `docs/tickets/T-051-v2-resto-pantallas.md` sin editar)
- **Pruebas:** 59 suites, 576 pruebas superadas, 0 fallos (`logs/T-051/tests.txt`)
- **Aceptación:** cumplidos 1, 2, 3, 4, 5 y 7 con pruebas automatizadas; punto 6 (capturas) no generado en entorno headless sin servidor local de render (se deja al director en DEV según permite el criterio 6)
- **Dudas:** ver sección «Dudas» al final (incluye 2 ajustes en `test/t050_ficha_variedad.test.js` exigidos por E3 y E5, mantenimiento de la clave de caché de `InicioService.js` por T-045 y limpieza de `style="..."` heredados en `src/ui/app.html` para cumplir F19 / criterio 5)

## Comprobación de criterios de aceptación
1. **Invariantes (30 semillas, `test/t051_v2_pantallas.test.js` prueba 1):** `FichaVariedadService._ultimosDias_` separa `cambios` (solo reprocesos) y `ajustes` (recuentos, cuadres, destríos y sus anulaciones, sin `STOCK_INICIAL`), encadena con `quedan(d) = quedan(d−1) + entran − salen + cambios + ajustes` y cumple `quedan(hoy) === total`.
2. **Anulación de recuento y cambio de caja (`test/t051_v2_pantallas.test.js` prueba 2):** anulación de recuento de −34 produce `{ nombre: 'Anulación de recuento', calibre: 'S/C', cajas: +34 }`; cambio de caja produce `{ nombre: 'Cambio G → M', cajas: 18 }` sin número en el título; proveedor legible en `partidas_por_dia` (E6) y `0 días` → `Hoy` (E7).
3. **Clave de caché con `FICHA_ESQUEMA` (`test/t051_v2_pantallas.test.js` prueba 3):** `FICHA_ESQUEMA = '3'` encabeza la clave de caché de `FichaVariedadService`; con otro valor de esquema no se reutiliza la entrada guardada.
4. **Render en `vm` (`test/t051_v2_pantallas.test.js` prueba 4):** cargando `comun.html`, `ficha.html`, `movimientos.html`, `parte.html` y `app.html` en el mismo contexto, se verifica `.txt-corte`, signo menos `−` (U+2212), `—` para cero en Movimientos, Parte y Sacar primero, y que `SLMov.renderFilaMovimiento === SLFicha.renderFilaMovimiento` (función única en `src/ui/comun.html`).
5. **Sin estilos sueltos F19 (`test/t051_v2_pantallas.test.js` prueba 5):** comprobado que `app.html`, `existencias.html`, `parte.html`, `movimientos.html` y `ficha.html` no contienen `style="..."` con colores hexadecimales ni `font-size` en píxeles.
6. **Capturas (360, 390 y 1280 px):** no se han generado capturas en este entorno sin navegador automatizado montado sobre la app de Apps Script; conforme al criterio 6 del ticket, se deja constancia aquí para verificación en DEV.
7. **Apps Script y suite completa (`test/t051_v2_pantallas.test.js` prueba 7 y `logs/T-051/tests.txt`):** sin campos estáticos de clase (`t045b` en verde), `node test/run_all.js` con 59/59 suites y 576 pruebas en verde (0 fallos).

## `git status` (sin `_maquetas/` ni logs ajenos)
```
 M docs/GUIA_USO.md
 M src/FichaVariedadService.js
 M src/Index.html
 M src/InicioService.js
 M src/ui/app.html
 M src/ui/buscar.html
 M src/ui/estilos.html
 M src/ui/existencias.html
 M src/ui/ficha.html
 M src/ui/movimientos.html
 M src/ui/parte.html
 M test/t050_ficha_variedad.test.js
?? docs/tickets/T-051-v2-resto-pantallas.md
?? logs/T-051/
?? src/ui/comun.html
?? test/t051_v2_pantallas.test.js
```

## `git log --oneline -5` (base antes del commit de T-051)
```
df80302 fix(T-050b): corregir movimientos, orden de días, estilos y prueba vm
e77de31 fix(T-050b): pulir ficha de variedad
b51037e fix(T-050): fechas dd/mm en la imagen de compartir
ec1d6f1 docs(T-050): aclarar límites de medición
4d7d4a3 docs(T-050): informe de entrega
```

## Dudas
1. **`test/t050_ficha_variedad.test.js` (fuera de «Archivos previstos», 2 líneas actualizadas):** las pruebas 1 (línea 106) y 8 (línea 309) de T-050 comprobaban el comportamiento anterior que T-051 sustituye expresamente: (a) en la prueba 1, el encadenamiento de `ultimos_dias` no sumaba `hoy.ajustes` porque antes `RECUENTO` iba en `cambios` (E5); se actualizó a `+ hoy.cambios + (hoy.ajustes || 0)`; (b) en la prueba 8, comprobaba `Cambio M → GG · 14 cajas` (E3 ordena quitar `· 14 cajas` del título); se actualizó a comprobar `Cambio M → GG` y ausencia de `· 14 cajas`. Ninguna aserción se ha debilitado.
2. **Clave de caché en `src/InicioService.js`:** se añadieron los campos aditivos `cambios_caja` y `ajustes` a `serie` y `ultimos_dias` manteniendo intacto `cambios` para no romper T-049. Se mantuvo el prefijo de clave `inicio:...` en `CacheService` porque `test/t045_velocidad.test.js` (línea 413) comprueba literalmente `inicio:${datosVersion}:${FECHA}:CONSULTA`; en el cliente (`app.html`) sí se subió la caché de `localStorage` a `sl_inicio_v2_`. Si el director prefiere prefijar también `CacheService` de `InicioService` con `INICIO_ESQUEMA`, habría que ajustar esa línea en `t045_velocidad.test.js`.
3. **Limpieza de `style="..."` heredados en `src/ui/app.html`:** para cumplir estrictamente el criterio 5 (F19: ningún `style="..."` con hex ni `font-size` en px en `app.html`), se sustituyeron los hex sueltos (`#FCA5A5`, `#71717A`, `#F5A3B5`, `#A4ACB9`) por variables `var(--sl-...)` y se retiraron los `font-size:...px` en línea de los bloques heredados de Importar, Pendientes y Partida que viven dentro de `app.html`.
4. **Capturas (criterio 6):** no se han generado PNG en `logs/T-051/` por falta de navegador con render de la web app en este entorno; pendiente de verificación visual en DEV.
