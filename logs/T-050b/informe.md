# T-050b — Informe

## Cambios
- Corregí el origen de capas de STOCK_INICIAL y distingo recuentos de otros ajustes.
- Añadí formato corto de calibre al servicio de ficha y a los resultados de búsqueda; lo usa el render de ficha, búsqueda y Canvas.
- Limité últimos días mediante fecha_inicio_datos y cambié la presentación a tabla por filas con ceros como raya.
- Añadí almacenamiento fragmentado para valores de caché superiores a 90 KB.
- Acorté textos de movimientos y apliqué recortes/min-width en filas de ficha; la tabla oculta Entran en móvil.
- Pruebas nuevas comprueban origen, caché grande y requisitos estructurales con nombres ficticios.

## Pruebas
node test/run_all.js: 58 suites, 570 pruebas, 0 fallos. Salida completa en tests.txt.
La cobertura de nombres largos es estructural; no se automatizó render de DOM de Parte y Movimientos con fixture largo.

## Capturas y desbordamientos
No generé capturas a 360, 390 ni 1280 px ni medí scrollWidth: no hay sesión de navegador configurada para esta ficha en el checkout.

## git status --short --branch (antes del commit)
```text
## ticket/T-050b-ficha-pulido
 M src/FichaVariedadService.js
 M src/OperacionesService.js
 M src/ui/buscar.html
 M src/ui/estilos.html
 M src/ui/ficha.html
 M src/ui/parte.html
 M test/t050_ficha_variedad.test.js
?? logs/T-008/fusion.md
?? logs/T-009/fusion.md
?? logs/T-024/fusion.md
?? logs/T-050b/
```

## git log --oneline -3
```text
b51037e fix(T-050): fechas dd/mm en la imagen de compartir
ec1d6f1 docs(T-050): aclarar límites de medición
4d7d4a3 docs(T-050): informe de entrega
```

## Dudas
- Queda pendiente la verificación visual y DOM exacta de los tres viewports, incluida la prueba integral del punto 10 solicitada.
- La etiqueta corta se calcula en OperacionesService además del helper de ficha; ambos aplican la misma regla, pero no comparten una única función común.
- Se añadieron estilos de recorte a clases de fila comunes y ficha; no hice auditoría visual exhaustiva de todas las pantallas enumeradas.
