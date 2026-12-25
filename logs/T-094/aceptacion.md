# Aceptación — T-094 (Inicio en el móvil: primero las variedades y sus cajas)

Comprobación punto por punto de `docs/tickets/T-094-inicio-movil-variedades.md`:

1. **CSS de 760 px pone las variedades antes que «Sacar primero», «Por decidir» y el gráfico, sin `order: -1` en `.sli-rail`.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 1): `.sli-page` usa `display: flex; flex-direction: column`, `.sli-top-grid`, `.sli-hero`, `.sli-lower` y `.sli-rail` usan `display: contents`, los `order` siguen el orden `1` (cabecera) → `2` (`#secPorDecidir.is-critico`) → `3` (variedades) → `4` (Sacar primero) → `5` (Por decidir) → `6..9` (Cuenta del día y gráfico), y ya no existe `.sli-rail { order: -1 }`.
2. **Ningún `id` repetido en `existencias.html`.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 2): 0 ids duplicados en `src/ui/existencias.html` y todos los `aria-controls` de los tres botones plegables apuntan a ids existentes.
3. **Los tres bloques nacen cerrados, con `aria-expanded` correcto, y se abren y se cierran.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 3) y en las capturas `360-entrada.png`, `375-entrada.png`, `390-entrada.png` y `*-bloques.png` (los tres botones miden 48 px de alto y nacen con `aria-expanded="false"`).
4. **Cuenta de partidas antiguas: con varias variedades de avisos distintos, ninguna y todas.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 4): `contarPartidasAntiguasInicio` usa la misma regla que `renderFamiliaV3` (`p.fecha && Math.max(0, Math.round(Number(p.dias || 0))) >= umbral`) sobre `variedades[].partidas`; muestra `«N partidas»` / `«1 partida»` en ámbar o `«Nada antiguo»` en gris.
5. **Auditoría en rojo: «Por decidir» sale abierto y delante.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 5): con `ultima_auditoria.estado === 'ROJO'`, `#secPorDecidir` recibe `.is-critico` (`order: 2`, delante de `.sli-vars-sec` con `order: 3`), `.is-mob-open` y `aria-expanded="true"`, y no se cierra al pulsar el botón. «Cierre de hoy» no se cuenta en el número de avisos (`«Todo al día»` en gris cuando es el único elemento).
6. **Cerrar el movimiento con otro día elegido devuelve el total de hoy.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 6): al elegir un día anterior en el gráfico (`1.200`) y cerrar el bloque, `SL.diaEvoIdx` vuelve a `null`, `#deskTotalNum` vuelve a `1.428` y `#btnVolverHoy` se oculta.
7. **Tras refrescar los datos, se mantiene lo abierto.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 7): `SL.inicioBloquesMob` vive en memoria (no en `localStorage`/`sessionStorage`), por lo que se mantiene al volver a llamar a `renderInicio` y se reinicia al recargar la página.
8. **Las reglas nuevas están todas dentro de `max-width: 760px`.**
   - Verificado en `test/t094_inicio_movil.test.js` (prueba 8): fuera del bloque `@media (max-width: 760px)` de Inicio, `src/ui/estilos.html` es idéntico a `main`.
9. **Objetivo medible a `375 × 812` y capturas (`360`, `375`, `390` y `1440` antes/después).**
   - Medido en Chrome headless a `375 × 812` con 8 variedades inventadas: **8 variedades enteras visibles** por encima de la barra inferior (objetivo ≥ 6), cabecera de **53 px** (máximo 96 px), filas cerradas de **57 px** (rango 56–64 px), y **0 px de desplazamiento horizontal** a `320`, `360`, `375` y `390` px.
   - `logs/T-094/1440-antes.png` y `logs/T-094/1440-despues.png` son **idénticos byte a byte** (`143.166` bytes).
10. **Suites completas y archivos previstos.**
    - `node test/run_all.js`: 89/89 suites, 872 pruebas, 0 fallos (`logs/T-094/tests.txt`).
    - `node test/run_all_fechas.js`: +1d, +7d y +30d con 0 fallos (`logs/T-094/tests_fechas.txt`).
    - Ningún `.js` de `src/` modificado.
