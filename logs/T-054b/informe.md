# Informe — T-054b («Inicio se rompe cuando llega sin cierre»)

## Resumen
- **Rama:** `ticket/T-054b-inicio-sin-cierre` (desde `origin/main` = `7b045e9`).
- **Commits:** `5c2ad74` (ticket), `5c629d5` (arreglo en `cierre.html` y `app.html`, pruebas VM y logs) + este informe.
- **Pruebas:** `node test/run_all.js` → **65 suites superadas, 641 pruebas superadas, 0 fallos** (636 previas + 5 nuevas en `test/t054b_inicio_sin_cierre.test.js`; salida en `logs/T-054b/tests.txt`).
- **Aceptación:** 6/6 puntos cumplidos y verificados en `logs/T-054b/aceptacion.md` (`actualizarLineaCierreV3` y `actualizarBadgeNav` a prueba de `cierre` nulo o sin `pasos`, `cargarInicio` borra copias rotas y muestra error si fallan los datos frescos sin guardarlos, `INICIO_CACHE_ESQUEMA = '6'`).
- **Dudas:** ningún archivo modificado fuera de «Archivos previstos»; ver detalle menor en «Dudas».

## Archivos tocados
- `docs/tickets/T-054b-inicio-sin-cierre.md` (primer commit `5c2ad74`)
- `src/ui/cierre.html`
- `src/ui/app.html`
- `test/t054b_inicio_sin_cierre.test.js`
- `logs/T-054b/tests.txt`
- `logs/T-054b/aceptacion.md`
- `logs/T-054b/informe.md`

*(No se tocó ningún `src/*.js` ni `src/Index.html`.)*

## `git status`
```text
On branch ticket/T-054b-inicio-sin-cierre
Your branch is ahead of 'origin/main' by 2 commits.
  (use "git push" to publish your local commits)

Untracked files:
  (use "git add <file>..." to include in what will be committed)
	logs/T-008/fusion.md
	logs/T-009/fusion.md
	logs/T-024/fusion.md
	logs/T-056a/fusion.md

nothing added to commit but untracked files present (use "git add" to track)
```

## `git log --oneline -5`
```text
5c629d5 fix(T-054b): cierre nulo, cargarInicio resiliente y INICIO_CACHE_ESQUEMA=6
5c2ad74 T-054b: añadir ticket inicio sin cierre
7b045e9 fix(T-056a): endurecer reloj, limites, longitud de pregunta y modelos permitidos
04ac9c3 docs(T-056a): informe final y dudas
2eb82f6 feat(T-056a): asistente Preguntale solo lectura con herramientas recetas y confecciones
```

## Dudas
Ningún archivo fue tocado fuera de «Archivos previstos». Único detalle menor añadido en un archivo previsto:
- En `src/ui/cierre.html`, se expuso `actualizarLineaCierreV3` en `window.SLCierre` para poder invocar `SLCierre.actualizarLineaCierreV3(null, false)` directamente en `test/t054b_inicio_sin_cierre.test.js` (aceptación #1).
