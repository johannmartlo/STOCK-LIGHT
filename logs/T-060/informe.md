# Informe — T-060: Panel «Fiabilidad»

## Resumen
- **Rama:** `ticket/T-060-fiabilidad` (creada desde `origin/main` = `bba0682`, con primer commit `770b0fc` solo con el ticket).
- **Alcance implementado:** columnas `causa` y `nota_causa` al final de `CUADRE_LINEAS`, `FiabilidadService` (cálculo puro de noches, racha, umbrales y guardado de causa bajo bloqueo), `apiObtenerFiabilidad` y `apiExplicarDiferencia` (ENCARGADO, filtro de opciones de infraestructura), línea fija en Cierre + pantalla `#fiabilidad` con gráfico SVG y controles oscuros `.sl3-control`, y herramienta de solo lectura `fiabilidad(dias?)` para el asistente.
- **Pruebas:** `node test/run_all.js` → **68/68 suites, 677/677 pruebas superadas, 0 fallos** (salida completa en `logs/T-060/tests.txt`).
- **Puntos de aceptación:** 9/9 cumplidos (ver `logs/T-060/aceptacion.md`).
- **Dudas:** ver sección «Dudas» abajo (ningún archivo fuera de «Archivos previstos» ni toque a `CuadreService`, `CierreService`, `MovementService`, `DescuadreService`, `PendientesService` o `api*` existentes).

## `git status` (antes del commit final)
```
 M docs/API_PUBLICA.md
 M docs/GUIA_USO.md
 M src/Código.js
 M src/Index.html
 M src/Repository.js
 M src/Seguridad.js
 M src/agente/AgenteNucleo.js
 M src/agente/HerramientasAgente.js
 M src/ui/app.html
 M src/ui/cierre.html
?? logs/T-060/
?? src/FiabilidadService.js
?? src/ui/fiabilidad.html
?? test/t060_fiabilidad.test.js
```
*(No se suben ni se tocan los `logs/T-*/fusion.md` previos sin seguimiento.)*

## `git log --oneline -5` (antes del commit de implementación)
```
770b0fc T-060: añadir ticket panel de fiabilidad
bba0682 fix(T-056c): Corrección 1 — orden de filtro (a) exacto -> (b) palabras -> (c) trozo no-artículo y ticket con B3
fe1be9f T-056c (B3): totales y saldos de servidor en movimientos + 3 reglas en PROMPT_SISTEMA_
858c2db T-056c (D): misma regla de 4/2 decimales en coste por respuesta y actualización de informe
4abed0d T-056c (D): Gasto del mes con 4 decimales por debajo de 1 USD
```

## Dudas
No se ha tocado ningún archivo fuera de «Archivos previstos». Pequeños detalles de implementación a tener en cuenta:
1. **`src/agente/AgenteNucleo.js`:** para no alterar `ESQUEMAS_HERRAMIENTAS_.length === 10` (aserciones existentes en `t056a_preguntale.test.js`), el esquema de `fiabilidad` se define aparte como `ESQUEMA_HERRAMIENTA_FIABILIDAD_` y se añade en `obtenerEsquemasPorRol_` tanto para `preguntar` como para `revision`. Además se añadió `fiabilidad` a la lista de herramientas mencionadas en `PROMPT_REVISION_`.
2. **`src/FiabilidadService.js`:** para garantizar que `apiObtenerFiabilidad` y la herramienta `fiabilidad` sean 100 % solo lectura incluso sobre una hoja `CUADRE_LINEAS` antigua de 17 columnas (sin escribir cabeceras), las lecturas usan `_leerSoloLectura_` en lugar de `readTable`; al escribir con `explicarDiferencia`, `Repository.actualizarCampo_` añade las 2 columnas al final de la fila 1 sin mover las filas existentes.
3. **`src/ui/app.html`:** el acceso a «Fiabilidad» se inyecta tanto en el menú «Ajustes» de escritorio (`#menuAjustesDesk`) como en la hoja móvil «Más» (`#hojaMas`) con `data-solo-escritura="1"` (visible para `ENCARGADO` y `ADMIN`, oculto para `CONSULTA`), además de la ruta `#fiabilidad` y el enlace «Ver detalle» de la línea fija en Cierre.

## Corrección 1
- **Motivo:** en DEV, `CIERRE_DIA` solo guarda la fila manual del paso `parte`, mientras que las horas de importación y cuadre están en `IMPORTACIONES.fecha_hora` y `CUADRES.fecha_hora`.
- **Cambio en `src/FiabilidadService.js`:**
  - Añadido `_fiabFechaMadrid_` y adaptado `_fiabMinutosHora_` a `Europe/Madrid` (reutilizando la misma lógica de `Utilities.formatDate` / `Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Madrid' })` que `CierreService`, sin tocar `CierreService.js`).
  - `calcularNoches`, `racha` y `obtenerFiabilidad` leen `IMPORTACIONES` y `CUADRES` en solo lectura mediante `_leerSoloLectura_`.
  - La condición `cierre` calcula `inicio` como la primera fila de `IMPORTACIONES` con `estado === 'CONFIRMADA'` de esa fecha (en hora de Madrid) y `fin` como la última hora entre `CUADRES.fecha_hora` y `CIERRE_DIA.hora` de esa fecha. Las filas de `IMPORTACIONES` cuyo estado no sea `CONFIRMADA` se ignoran; si falta el inicio o el fin, devuelve `SIN_DATO`.
- **Cambio en `test/t060_fiabilidad.test.js`:**
  - Actualizado `poblarNochePerfecta` y las noches 7 y 8 de la prueba 1 para usar el formato real (`IMPORTACIONES` `CONFIRMADA`, `CUADRES` y `CIERRE_DIA` solo con `parte`).
  - Añadida prueba 10 con los 4 casos exigidos: 19:02/19:09/19:11 → 9 min y `CUMPLE`; solo `parte` sin importación → `SIN_DATO`; `estado !== 'CONFIRMADA'` ignorado; horas en UTC (`...Z`) convertidas a hora de Madrid tanto en invierno (CET) como en verano (CEST).
- **Pruebas:** `node test/run_all.js` → **68/68 suites, 678/678 pruebas superadas, 0 fallos** (`logs/T-060/tests.txt`).
- **Dudas (Corrección 1):** ninguna; solo se tocaron `src/FiabilidadService.js`, `test/t060_fiabilidad.test.js` y `logs/T-060/*`.
