# Aceptación T-063 — Cierre de 3 pasos, resumen de la noche e Inicio premium

Comprobación punto por punto de los criterios de aceptación definidos en `docs/tickets/T-063-cierre-e-inicio.md`.

1. **Cierre de 3 pasos (regla 1)** — **CUMPLIDO**
   - `src/CierreService.js`: `CIERRE_PASOS_` contiene exactamente `['importar', 'resumen', 'parte']`.
   - El paso 1 (`importar`) solo pasa a `HECHO` cuando existen tanto recepciones como ventas importadas del día.
   - El paso 2 (`resumen`) se marca `HECHO` con `apiMarcarPasoCierre(fecha, 'resumen')` y nunca bloquea aunque existan deudas abiertas o avisos.
   - Compatibilidad hacia atrás verificada con filas legadas de 6 pasos en `CIERRE_DIA`.
   - Comprobado en `test/t063_cierre_e_inicio.test.js` (prueba 1) y `test/t043_cierre.test.js` (11 pruebas).

2. **Resumen de la noche e invariantes (regla 3)** — **CUMPLIDO**
   - `src/ResumenNocheService.js`: función pura `calcularResumenNochePuro_` y `ResumenNocheService.resumen(fecha)`.
   - Devuelve `importado`, `deducido`, `deudas` (`abiertas` con `antiguedad_dias` y `ambar: dias >= 2`, `saldadas_hoy`), `avisos` (`modificados_erp`, `partidas_viejas`, `catalogo_pendiente`), `estado` (`EN_BALANCE` | `CON_AVISOS`) y `recuentos`.
   - Comprobadas ambas invariantes matemáticas en escenario completo (`FIJO`, `PREGUNTAR`, cascada, deuda abierta y deuda saldada) y en **25 semillas aleatorias** deterministas en `test/t063_cierre_e_inicio.test.js` (pruebas 2a y 2b).

3. **InicioService: antigüedad por variedad y calibre·envase, límite 3 vs 4 días y separación de confección/ajustes en «Ayer» (regla 4)** — **CUMPLIDO**
   - `src/InicioService.js`: calcula `fecha_mas_antigua`, `dias` y `aviso_antiguedad` (`dias >= dias_aviso || 4`) por variedad y por cada calibre·envase (`desglose_envases`), manteniendo `desglose` compatible con T-039.
   - `resumen_ayer` separa `confeccion` (`CONFECCION`, excluyendo `A_CONFECCION` de ajustes) de `ajustes`.
   - Comprobado en `test/t063_cierre_e_inicio.test.js` (prueba 3).

4. **Descartar líneas antiguas de cuadre (regla 7)** — **CUMPLIDO**
   - `src/CuadreService.js`: `descartarLineas(fecha, nota, usuario)` bajo `LockService`, pasa `PENDIENTE` de esa fecha a `DESCARTADA` con `nota_causa`, registra auditoría, crea 0 movimientos de stock, mantiene `comprobarConsistencia().consistente === true` y es idempotente.
   - UI en `src/ui/descuadres.html` restringida a `data-solo-admin="1"`.
   - Comprobado en `test/t063_cierre_e_inicio.test.js` (prueba 4).

5. **Seguridad y permisos (reglas 3 y 7)** — **CUMPLIDO**
   - `src/Seguridad.js` y `src/Código.js`: `apiResumenNoche` (`CONSULTA`) y `apiDescartarLineasCuadre` (`ADMIN`) exigen sesión activa (`Acceso no autorizado` sin sesión); `apiDescartarLineasCuadre` rechaza `ENCARGADO` con `Operación reservada al administrador`.
   - Ambas funciones globales documentadas en `docs/API_PUBLICA.md`.
   - Comprobado en `test/t063_cierre_e_inicio.test.js` (prueba 5) y `test/t023_api_publica.test.js`.

6. **Importar: suma de dos archivos y escape XSS (regla 6)** — **CUMPLIDO**
   - `src/ui/app.html`: `resumirResultadoImportacionLote` suma recepciones y ventas de los dos archivos + rango de fechas + contadores de T-062 (`cajasCsv`, `cajasConDeuda`, `deudasSaldadas`); `construirHtmlResumenConjunto` escapa todo texto proveniente de CSV sin emitir etiquetas `<b>` ni HTML crudo.
   - Comprobado en `test/t063_cierre_e_inicio.test.js` (prueba 6).

7. **UI estática, menú limpio y estilo premium (reglas 2, 4 y 5)** — **CUMPLIDO**
   - `src/Index.html`: eliminados `Cuadre` y `Descuadres` del menú principal (desktop y móvil), reubicados en Ajustes → «Herramientas».
   - `src/ui/existencias.html`: barra de avisos fina, hero con cifra `120px`, «Ayer», gráfico SVG 7 días interactivo, lista «Por variedad» a todo el ancho con botones `<button aria-expanded>` (una sola abierta a la vez, teclado `↑/↓` y `/`), sin columna derecha, sin panel fijo central y sin `overflow: auto` interno.
   - `src/ui/estilos.html`: paleta `#0e0e10`, `#151518`, `#1e1e22`, `#26262b`, `#ecebe8`, `#b4b2ad`, `#f2c36b`, fuente Inter, escala cerrada, radios `10px`/`16px`, transiciones `140ms`, `prefers-reduced-motion`, foco visible `2px` y objetivos táctiles `>= 44px`.
   - Comprobado en `test/t063_cierre_e_inicio.test.js` (prueba 7) y capturas en `logs/T-063/`.
