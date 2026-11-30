Rama: `ticket/T-050-ficha-variedad`.
Commit de funcionalidad: `e4a67b4`.
Pruebas: 58 suites, 563 superadas, 0 fallos; salida completa en `tests.txt`.
Aceptación: 1–5 y 8 cumplidas; 6 no medida en DEV; 7 parcial (PNG de compartir guardado).
Dudas: amplié `InicioService.js` y estabilicé el reloj de la suite T-049 con autorización del usuario.

## Medida de velocidad
No medí en DEV: falta `.clasp.json` local; solo está `.clasp.json.example` con `<DEV_SCRIPT_ID>` de marcador. Añadí `adminMedirVelocidad({ grupoFicha })`, que usa el método existente con la caché caliente; falta ejecutarla allí.

## `git status --short --branch`
Salida tomada después del commit de funcionalidad:

```text
## ticket/T-050-ficha-variedad
?? logs/T-008/fusion.md
?? logs/T-009/fusion.md
?? logs/T-024/fusion.md
```

`_maquetas/` está en `.git/info/exclude` y no aparece en `git status`.

## `git log --oneline -5`
Salida tomada después del commit de funcionalidad:

```text
e4a67b4 feat(T-050): ficha de variedad y búsqueda
49400dd docs(T-050): añadir ticket ficha variedad
5a0764c feat(T-048): importar recepciones y ventas en un paso
eef2a17 docs(T-048): ticket sustituido por importar en un solo paso
be02cea docs(T-048): añade ticket de importación automática
```

## Dudas
- Añadí `umbral_dias` a la respuesta de `InicioService.js`, fuera de «Archivos previstos», para que Inicio pinte la antigüedad con el umbral configurable. El usuario lo autorizó.
- Añadí un reloj fijo a `test/t049_inicio_por_dias.test.js`, fuera de «Archivos previstos», porque la suite asumía una fecha del proceso que ya había pasado. Conservé todas las aserciones; el usuario autorizó corregirlo.
- La suite visual no está completa: el navegador bloqueó la exportación de capturas de ficha y búsqueda. Solo quedó `compartir.png`; la vista se revisó con datos inventados a 390 y 1280 px, y se midió `scrollWidth` de 360 px a 360. Las capturas de las maquetas aún no se han recibido.
- La medición de velocidad en DEV sigue pendiente porque este checkout no tiene `.clasp.json` con el proyecto DEV.

## Corrección 1
- Cambié las fechas de la imagen Canvas a formato dd/mm en la cabecera (`dd/mm · hh:mm`), «Sale primero …» y «desde …»; el texto corto que acompaña a la imagen sigue sin fechas ISO.
- Añadí una prueba que verifica las fechas dibujadas y que ni el texto dibujado ni el valor devuelto por compartir contienen fechas `yyyy-mm-dd`.
- No regeneré `compartir.png`: el navegador ya había bloqueado la exportación y, siguiendo la instrucción, no insistí. El PNG existente queda sin cambios.
