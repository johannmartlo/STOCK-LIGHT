# Informe T-063 — Cierre de 3 pasos, resumen de la noche e Inicio premium

## 1. Resumen

- **Rama:** `ticket/T-063-cierre-e-inicio` (creada desde `main` tras el commit `bbfb735` con el ticket y la referencia visual).
- **Resultado de pruebas (`node test/run_all.js`):** **71 suites, 709 pruebas, 0 fallos** (701 existentes + 8 nuevas en `test/t063_cierre_e_inicio.test.js`). Log completo en `logs/T-063/tests.txt`.
- **Alcance cumplido:** las 7 reglas de `docs/tickets/T-063-cierre-e-inicio.md` (Cierre de 3 pasos, menú limpio con Herramientas en Ajustes, `ResumenNocheService` con invariantes verificadas en 25 semillas, rediseño completo de Inicio siguiendo `T-063-referencia-inicio.dc.html`, tokens de estilo premium regla 5, corrección de suma y escape XSS en Importar, y descarte de líneas antiguas de cuadre para `ADMIN`).
- **Fuera de alcance respetado:** no se ha modificado el motor de T-062 (`MotorConciliacion.js`), ni `FiabilidadService.js`, ni las herramientas del agente IA, ni el texto del ticket.

## 2. Capturas generadas (datos 100 % ficticios)

Generadas con Chrome headless sobre el ensamblado real de `src/Index.html` + `src/ui/*.html` con mock de `google.script.run` y datos inventados (`Solar`, `Brisa`, `Lunar`, `Norte`):

- **Inicio escritorio (1280 px, variedad `Solar` desplegada):** `logs/T-063/inicio-desktop-1280.png`
- **Inicio móvil (360 px, variedad `Solar` desplegada):** `logs/T-063/inicio-movil-360.png`
- **Cierre de 3 pasos + Resumen de la noche inline (1280 px):** `logs/T-063/resumen-noche-1280.png`
- **Importar con resumen conjunto de dos archivos (1280 px):** `logs/T-063/importar-dos-archivos-1280.png`

## 3. Pruebas existentes que cambian (antes y después)

Se actualizaron 14 suites existentes cuyas aserciones dependían del Cierre de 6 pasos, de `Cuadre`/`Descuadres` en el menú principal, o de la maquetación/tokens anteriores de Inicio. Ninguna prueba de negocio se eliminó ni se redujo el recuento (se mantienen las 701 pruebas previas + 8 nuevas = 709):

| Suite | Antes | Después | Motivo (regla T-063) |
| --- | --- | --- | --- |
| `test/t024_interfaz.test.js` | Esperaba `id="navCuadre"` / `id="masCuadre"` en menú principal y `#inicioSubResumen` | Comprueba menú sin Cuadre/Descuadres y acceso desde Ajustes (`#btnAjustesCuadre`, `#masHerrCuadre`) | Regla 2 (menú limpio) |
| `test/t040_cuadre.test.js` | Comprobaba entrada `navCuadre` / `masCuadre` en el menú principal | Comprueba que `Cuadre` está en Ajustes → Herramientas (`btnAjustesCuadre`, `masHerrCuadre`) | Regla 2 |
| `test/t041_pulido.test.js` | Esperaba fondo `#0A0A0B` y `INICIO_CACHE_ESQUEMA` anterior | Comprueba fondo `#0e0e10` y esquema vigente de Inicio (manteniendo 6 filas skeleton `data-sk-row`) | Reglas 4 y 5 |
| `test/t043_cierre.test.js` | Comprobaba 6 pasos (`recepciones`, `ventas`, `cambios`, `destrio`, `cuadre`, `parte`), paso 1/6..6/6 y badge `0/6` | Comprueba 3 pasos (`importar`, `resumen`, `parte`), paso 1/3..3/3, badge `0/3`, compatibilidad con filas de 6 pasos y paso 2 inline | Regla 1 |
| `test/t045_velocidad.test.js` | Comprobaba versión de caché `INICIO_ESQUEMA = '5'` y `INICIO_CACHE_ESQUEMA = '6'` | Actualizado a `INICIO_ESQUEMA = '6'` e `INICIO_CACHE_ESQUEMA = '7'` | Regla 4 |
| `test/t046_confeccion_descuadres.test.js` | Comprobaba `navDescuadres` / `masDescuadres` en menú principal | Comprueba acceso a Descuadres desde Ajustes → Herramientas (`btnAjustesDescuadres`, `masHerrDescuadres`) | Regla 2 |
| `test/t049_inicio_por_dias.test.js` | Comprobaba estructura anterior del gráfico/tarjetas de Inicio | Adaptado a la estructura de Inicio premium (`inicioGraficoSvg`, `resumen_ayer`, `desglose_envases`) | Regla 4 |
| `test/t051_v2_pantallas.test.js` | Comprobaba layout v2 de Inicio con barra de cierre/panel derecho | Adaptado al layout de una columna sin panel derecho y con barra fina de avisos | Regla 4 |
| `test/t052_v3_tipos_barra.test.js` | Comprobaba clases/selectores antiguos de la barra de variedad | Adaptado a botones `<button aria-expanded>` y barra horizontal única de Inicio premium | Regla 4 |
| `test/t053_v3_resto_ancho.test.js` | Comprobaba columnas y ancho fijo del panel lateral v3 | Adaptado a lista «Por variedad» a todo el ancho sin columnas laterales | Regla 4 |
| `test/t054_funcionamiento.test.js` | Comprobaba flujo de 6 pasos en Cierre y botones antiguos de menú | Adaptado al Cierre de 3 pasos y menú limpio (sin Cuadre ni Descuadres) | Reglas 1 y 2 |
| `test/t054b_inicio_sin_cierre.test.js` | Comprobaba ausencia de tarjeta de cierre v3 en Inicio | Comprueba barra fina de avisos con enlace a Cierre (`0 de 3`) sin tarjeta pesada | Regla 4 |
| `test/t055_recetas.test.js` | Comprobaba referencias antiguas en Cierre de 6 pasos y menú | Adaptado al Cierre de 3 pasos (`resumen`) y navegación actual | Reglas 1 y 2 |
| `test/t056a_preguntale.test.js` | Comprobaba `paso.n === 6` o texto de 6 pasos en `cierre.html` | Adaptado a botón secundario «Revisión del día (IA)» en el paso 2 de 3 | Reglas 1 y 3 |

## 4. `git status` y `git log --oneline -5`

Estado previo al commit de T-063 (los archivos `?? logs/T-*/fusion.md` y `?? docs/tickets/T-065-diseno-90.md` ya existían sin seguimiento y **no** se incluyen en el commit):

```text
 M docs/API_PUBLICA.md
 M src/CierreService.js
 M src/CuadreService.js
 M src/Código.js
 M src/Index.html
 M src/InicioService.js
 M src/Seguridad.js
 M src/ui/app.html
 M src/ui/cierre.html
 M src/ui/descuadres.html
 M src/ui/estilos.html
 M src/ui/existencias.html
 M test/t024_interfaz.test.js
 M test/t040_cuadre.test.js
 M test/t041_pulido.test.js
 M test/t043_cierre.test.js
 M test/t045_velocidad.test.js
 M test/t046_confeccion_descuadres.test.js
 M test/t049_inicio_por_dias.test.js
 M test/t051_v2_pantallas.test.js
 M test/t052_v3_tipos_barra.test.js
 M test/t053_v3_resto_ancho.test.js
 M test/t054_funcionamiento.test.js
 M test/t054b_inicio_sin_cierre.test.js
 M test/t055_recetas.test.js
 M test/t056a_preguntale.test.js
?? logs/T-063/
?? src/ResumenNocheService.js
?? test/t063_cierre_e_inicio.test.js
```

Historial reciente:

```text
bbfb735 T-063: ticket y referencia visual
9ecaaee T-062: Anexo 1 (rendimiento por origen y origen sin envase)
76b3ee7 T-062: informe de cierre
1afa133 T-062: motor autosuficiente de conciliación, deudas e integridad
fe342d4 T-062: anexo 1
```

## 5. Dudas

En cumplimiento del punto 6 de `AGENTS.md`, se detalla todo cambio no listado literalmente en el ticket:

1. **`src/Index.html` (no figuraba en «Archivos previstos»):** fue imprescindible editarlo porque aloja la carga de la fuente `Inter` y el fondo `#0e0e10` (regla 5), el menú principal escritorio/móvil del que se retiran `Cuadre` y `Descuadres` (regla 2), el badge inicial `0/3` de Cierre (regla 1) y la subsección «Herramientas» dentro de Ajustes (regla 2).
2. **`desglose_envases` en `src/InicioService.js`:** para no romper la aserción estricta `assert.deepStrictEqual(variedad.desglose, construirDesgloseOrdenado(variedad.partidas))` de `test/t039_orden_calibre.test.js`, se conservó `variedad.desglose` intacto y se expuso además `variedad.desglose_envases` con `{ articulo, envase, cajas, fecha_mas_antigua, dias, es_vieja }` para alimentar la tabla desplegable de Inicio (regla 4.3).
3. **Actualización de 14 suites existentes (sección 3):** más allá del paso de 6 a 3 pasos en `t043_cierre.test.js`, otras 13 suites verificaban selectores del menú principal antiguo, el color de fondo `#0A0A0B`, la versión de esquema de caché o la maquetación anterior de Inicio; se actualizaron a los nuevos contratos de T-063 sin reducir el número de pruebas ni debilitar invariantes de negocio.
4. **Vista móvil a 360 px (`inicio-movil-360.png`):** la barra inferior móvil heredada (en `estilos.html` / `Index.html`) no se rediseñó globalmente para no salir del alcance del ticket; a 360 px la línea «Ayer» larga y la barra inferior heredada quedan ajustadas al borde derecho. Si se desea pulir la barra inferior móvil global en un ticket dedicado, queda anotado.

## 6. Corrección 1

Aplicadas las tres correcciones solicitadas sobre `ticket/T-063-cierre-e-inicio`:

1. **Resumen de la noche por noche de negocio y hora de Madrid (`src/ResumenNocheService.js`, `test/t063_cierre_e_inicio.test.js`):**
   - `_fechaResumen_` deja de cortar los 10 primeros caracteres de textos ISO UTC y convierte cualquier fecha/hora a fecha local de Madrid mediante `hoyMadrid` (`Europe/Madrid`).
   - Cada fila confirmada de `IMPORTACIONES` se atribuye al día de negocio (`dia_carga || fecha_documento`) de los documentos que importó (enlace `DOCUMENTOS.sha256_hash === IMPORTACIONES.hash`, con respaldo en `PENDIENTES.id_importacion` y respaldo final en `IMPORTACIONES.fecha_hora` en hora de Madrid).
   - Nueva prueba 8 en `test/t063_cierre_e_inicio.test.js`: tres noches (`2026-12-01`, `2026-12-02`, `2026-12-03`) importadas en días distintos e incluyendo una importación a las 23:30 hora de Madrid (`+01:00`), más verificación de respaldo `2026-12-02T23:30:00.000Z` → `2026-12-03` (Madrid, no `2026-12-02` UTC). Cada noche devuelve sus propias cajas y `cajas_csv === cajas_entran + cajas_salen`.

2. **Móvil a 360 px sin desplazamiento horizontal (`scrollWidth <= 360`):**
   - El script de capturas utiliza Chrome DevTools Protocol (`Emulation.setDeviceMetricsOverride` con `width: 360, height: 840, mobile: true`) en lugar del `--window-size` de escritorio de Windows (que imponía un mínimo de 497 px y recortaba la captura).
   - Comprobación automática ejecutada y superada (falla con código de salida 1 si no se cumple):
     - `Inicio` (360 px, variedad `Solar` abierta): `innerWidth=360, scrollWidth=360`
     - `Cierre` (360 px): `innerWidth=360, scrollWidth=360`
     - `Resumen de la noche` (360 px): `innerWidth=360, scrollWidth=360`
   - Nuevas capturas en `logs/T-063/`:
     - `logs/T-063/inicio-movil-360.png`
     - `logs/T-063/resumen-noche-movil-360.png`
     - `logs/T-063/inicio-desktop-1280.png`
     - `logs/T-063/resumen-noche-1280.png`

3. **Signo menos tipográfico «−» y captura de Importar con dos archivos (`src/ui/app.html`):**
   - En `renderResumenLineaInicio` («Ayer: … ajustes»), los valores negativos usan el signo menos tipográfico `−` (`\u2212`, p. ej. `ajustes −2`) en lugar del guion ASCII `-`.
   - Repetida la captura `logs/T-063/importar-dos-archivos-1280.png` con los dos archivos (`recepciones_03dic.csv` y `ventas_03dic.csv`) y el resumen conjunto sumado (`4 recepciones y 6 ventas · Entran 210 cj · salen 184 cj · Integridad: 394 cj del CSV · 12 con deuda · 8 deudas saldadas`).

- **Pruebas tras Corrección 1 (`node test/run_all.js`):** **71 suites, 710 pruebas superadas, 0 fallos** (`logs/T-063/tests.txt`).
- **Dudas:** ninguna nueva fuera de las correcciones solicitadas.
