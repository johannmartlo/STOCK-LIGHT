# Aceptación — T-095 (Recuento general: empezar de lo contado)

Comprobación punto por punto de `docs/tickets/T-095-recuento-general.md`:

- **Retoques previos de T-094 (commit aparte `1fcd573` + ajuste final 320 px en `estilos.html`):**
  - Prueba 8 de `test/t094_inicio_movil.test.js` ya no usa `git show main:`.
  - Cabecera móvil a `<= 760 px` muestra «Hoy, viernes 25» y «Datos de las 14:20», verificados completos sin recorte a **320 px** (`logs/T-095/t094-inicio-320.png`).

1. **Resultado exacto tras aplicar:** `test/t095_recuento_general.test.js` (prueba 1). Las partidas activas resultantes son exactamente artículo, caja, agricultor, día y cajas contadas.
2. **Partida igual (0 movimientos), de menos, de más, nueva, agotada que reaparece y varias en una fila:** prueba 2.
3. **Vacío no es cero; «No queda» sí; general con variedad sin contar no se aplica:** prueba 3.
4. **Solo el total (FIFO / `SIN SABER`), «No llego» no cambia ni bloquea, «Se están acabando» (3 respuestas, alcance `PARTIDA`):** prueba 4.
5. **Corte (`FIN_DIA` / `ANTES_EMPEZAR`, salida posterior detectada, corte no va hacia atrás):** prueba 5.
6. **Deuda vieja se cierra sin mover stock (`Cubierto por el recuento del DD/MM`); deuda posterior sigue abierta:** prueba 6.
7. **Cubierto por recuento en las 11 APIs de F.2 (`CUBIERTO_POR_RECUENTO`), incluso en artículo contado sin diferencia y con ADMIN:** prueba 7.
8. **Una variedad no cambia las demás, ni el corte, ni deudas ajenas:** prueba 8.
9. **Corte a medias (`APLICANDO` bloquea importar/movimientos y al repetir recupera sin duplicar), doble pulsación idempotente, copia fallida aborta, conflicto entre dos personas (`CONFLICTO_VARIEDAD`):** prueba 9.
10. **Deshacer restaura stock, partidas, deudas y corte; bloquea con movimientos posteriores (`MOVIMIENTOS_POSTERIORES`):** prueba 10.
11. **Fechas como texto `'@'` antes de `setValues` con doble de hoja estilo Sheets:** prueba 11.
12. **Permisos (sin sesión, `ENCARGADO` aplicando `GENERAL`, `ENCARGADO` deshaciendo), `HOJAS_CONFIGURACION_` excluye `RECUENTOS` y `RECUENTO_LINEAS`, `punto_partida` en Fiabilidad:** prueba 12.
13. **300 secuencias aleatorias:** prueba 13 — `comprobarConsistencia().consistente === true`, `CONSUMOS_FIFO` por capa === `cajas_consumidas`, stock === cálculo independiente y `rebuildStock()` idéntico.
14. **Archivos prohibidos intactos:** `Libro.js`, `MovementService.js`, `InventoryEngine.js`, `MotorConciliacion.js` e `importacion/` **no** se han tocado.
15. **Suites completas:** `node test/run_all.js` (90/90 suites, 886 pruebas, 0 fallos). Capturas en `logs/T-095/` a 360 px y 1280 px (`elegir`, `contar`, `anadir`, `preview`, más `t094-inicio-320.png`).
