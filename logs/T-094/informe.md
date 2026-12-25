# Informe — T-094: Inicio en el móvil (primero las variedades y sus cajas)

## Resumen (5 líneas)
1. **Rama:** `ticket/T-094-inicio-movil-variedades` (creada desde `main` = `d450dcf3509fa2b39e0f3fc87d05572b6fcafe1a`).
2. **Cambios:** solo pantalla (`src/ui/existencias.html`, `src/ui/app.html`, `src/ui/estilos.html`, `docs/GUIA_USO.md` y `test/t094_inicio_movil.test.js`); ningún `.js` de `src/` modificado; 100 % de las reglas CSS nuevas dentro de `@media (max-width: 760px)`.
3. **Pruebas:** `node test/run_all.js` (89/89 suites, 872 pruebas, 0 fallos) y `node test/run_all_fechas.js` (+1d, +7d, +30d, 0 fallos).
4. **Aceptación:** 8/8 pruebas de `t094_inicio_movil.test.js` y todos los puntos A–F cumplidos; a `375 × 812` se ven **8 de 8 variedades enteras** sin mover la pantalla (objetivo ≥ 6), y `1440-antes.png` y `1440-despues.png` son **idénticos byte a byte** (`143.166` bytes).
5. **Dudas:** ver sección «Dudas» al final (texto del botón plegable adaptado a T-085 y exposición de dos helpers en `window.SLApp`).

## Mediciones en navegador real (Chrome headless)
Con datos 100 % inventados (8 variedades, incluyendo nombres largos como «Naturfresh Cartón»):
- **375 × 812 al entrar (sin mover la pantalla):**
  - Variedades enteras visibles por encima de la barra inferior (`limiteInferior: 736 px`): **8 de 8** (objetivo: al menos 6).
  - Alto de la cabecera corta (`.sli-hero-head`): **53 px** (máximo permitido: 96 px).
  - Alto de cada fila cerrada de variedad (`.slp-var-btn`): **57 px** en las 8 filas (rango pedido: 56–64 px).
  - Alto de los tres botones plegables: **48 px** cada uno (`aria-expanded="false"` al entrar).
- **Sin desplazamiento horizontal (`scrollWidth <= innerWidth`):**
  - 320 px: `scrollWidth = 320`
  - 360 px: `scrollWidth = 360`
  - 375 px: `scrollWidth = 375`
  - 390 px: `scrollWidth = 390`
- **Escritorio 1440 px antes vs después:**
  - `logs/T-094/1440-antes.png`: `143.166` bytes
  - `logs/T-094/1440-despues.png`: `143.166` bytes
  - Comparación byte a byte (`Buffer.equals`): **`true` (idénticos píxel a píxel)**.

## Capturas guardadas en `logs/T-094/`
- Escritorio: `1440-antes.png`, `1440-despues.png`
- 360 px: `360-entrada.png`, `360-variedad.png`, `360-bloques.png`
- 375 px: `375-entrada.png`, `375-variedad.png`, `375-bloques.png`
- 390 px: `390-entrada.png`, `390-variedad.png`, `390-bloques.png`

## Salida de pruebas

### `node test/t094_inicio_movil.test.js`
```text
================================================================
 SUITE T-094: Inicio en el móvil (variedades primero)
================================================================

  ✅ [PASS] 1. CSS <= 760 px pone variedades antes que Sacar primero, Por decidir y gráfico, sin order: -1 en .sli-rail
  ✅ [PASS] 2. Ningún id repetido en existencias.html y aria-controls válidos
  ✅ [PASS] 3. Los tres bloques nacen cerrados con aria-expanded="false" y se abren/cierran
  ✅ [PASS] 4. Cuenta de partidas antiguas con avisos distintos, ninguna y todas
  ✅ [PASS] 5. Auditoría en rojo abre Por decidir delante de variedades; Cierre de hoy no cuenta como aviso
  ✅ [PASS] 6. Cerrar el movimiento con otro día elegido devuelve el total de hoy
  ✅ [PASS] 7. Tras refrescar los datos se mantiene lo abierto (bloques)
  ✅ [PASS] 8. Todas las reglas CSS nuevas en estilos.html están dentro de @media (max-width: 760px)

================================================================
 RESULTADOS SUITE T-094: 8 SUPERADAS | 0 FALLIDAS
================================================================
```

### `node test/run_all.js` (log completo en `logs/T-094/tests.txt`)
```text
================================================================
 RESUMEN GLOBAL DE EJECUCIÓN
================================================================
 Suites ejecutadas:  89
 Suites superadas:   89
 Suites fallidas:    0
 Pruebas superadas:  872
 Tiempo total:       90.68s
================================================================

RESULTADO FINAL: TODO EN VERDE (0 fallos)
```

### `node test/run_all_fechas.js` (log completo en `logs/T-094/tests_fechas.txt`)
```text
================================================================
 RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)
================================================================
```

## `git status` (archivos de T-094)
- `docs/tickets/T-094-inicio-movil-variedades.md` (primer commit)
- `src/ui/existencias.html`
- `src/ui/app.html`
- `src/ui/estilos.html`
- `docs/GUIA_USO.md`
- `test/t094_inicio_movil.test.js`
- `logs/T-094/*`

(No se han tocado ni añadido archivos preexistentes ajenos al ticket.)

## `git log --oneline -8` (antes del commit final de implementación)
```text
6df2376 T-094: añadir especificación del ticket
d450dcf T-089 (Ronda 3): enciende Guardar tras leer/guardar y muestra Bascula KG siempre en CARGA
b79b851 T-089 (Ronda 2): cabecera por posicion, columnas completas, metrica sin recorte, destino CAMBIOS y filas manuales
c53283e T-089 (Ronda 1): corrige 12 hallazgos (fuente única valores, fechas Sheets, Madrid, métricas y pruebas DOM + fuzz 200)
2a6361b T-089: informe, capturas y logs de pruebas
89f97b1 T-089: lectura doble con Claude, revisión en pantalla, persistencia y pruebas
d7784c9 T-089: añade especificación del ticket
081df77 T-087 (Ronda 1): cierra 5 hallazgos de seguridad (fórmulas, log/DATOS_VERSION, apiSalir, concurrencia y opciones en api*)
```

## Dudas
1. **Etiqueta del botón del punto E («Cuenta del día y gráfico» vs «Movimiento del día y gráfico»):** el apartado E del ticket titula el bloque «Movimiento del día y gráfico», pero el punto F.5 exige respetar el vocabulario de T-085 y la suite existente `test/t085_lenguaje_almacen.test.js` prohíbe expresamente la palabra «Movimiento» en textos visibles HTML. Para no debilitar T-085 y mantener coherencia con el propio `existencias.html` (`aria-label="Cuenta del día"`), el botón se ha rotulado **«Cuenta del día y gráfico»**.
2. **Exposición en `window.SLApp`:** se han añadido `contarPartidasAntiguasInicio` y `toggleBloqueInicioMob` al objeto interno `window.SLApp` en `src/ui/app.html` para poder probar la lógica desde `test/t094_inicio_movil.test.js` sin tocar ninguna función global de Apps Script.
3. **Bloqueo de cierre con auditoría en rojo:** cuando `ultima_auditoria.estado === 'ROJO'`, pulsar el botón de «Por decidir» lo mantiene abierto (`aria-expanded="true"`) para cumplir «eso no se puede esconder».
