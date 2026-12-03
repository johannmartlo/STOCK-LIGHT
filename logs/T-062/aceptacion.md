# Aceptación — T-062: Motor autosuficiente

Verificación punto por punto de los criterios de aceptación de `docs/tickets/T-062-motor-autosuficiente.md` tras ejecutar `node test/run_all.js` (70 suites, 698 pruebas, 0 fallos; salida completa en `logs/T-062/tests.txt`).

## Criterios de aceptación

1. **Rosa 500 ← granel (`FIJO`, rendimiento 1):**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 1: venta de 30 cajas con 0 en stock y 50 en granel genera `A_CONFECCION -30` (con formato exacto `RECETA:<id>;DOC:AVT99/101;LINEA:1;DESTINO:TOMATE FICTICIO 500|CAJA 500;CONFECCION:30`), `CONFECCION +30` y `SALIDA -30`; granel queda en 20, destino en 0, 0 deudas y 0 preguntas.
2. **`PREGUNTAR` automático con dos orígenes por prioridad:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 2 (y `t055_recetas.test.js` prueba 4): prioridad 1 con 12 cajas + prioridad 2 con 40 cajas ante venta de 30 consume 12 del 1 y 18 del 2 automáticamente sin crear filas `PENDIENTE`.
3. **Redondeo a cajas enteras:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 3: 53 con rendimiento 2 consume 27 de origen, fabrica 54 y deja 1 en stock del destino; 37 con rendimiento 1,2 consume 31 de origen, fabrica 37 y deja 0 de sobrante.
4. **Cascada, ciclos y límite de 3 niveles:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 4:
     - `A ← B ← C` (solo C tiene stock) consume C, fabrica B, consume B y fabrica A sin deudas;
     - ciclo `A ← B ← A` no entra en bucle y deja deuda de 10;
     - 4 niveles (`N1 ← N2 ← N3 ← N4 ← N5`, solo N5 con stock) respeta el límite de 3 niveles, deja N5 intacto y registra la deuda en N1.
5. **Sin receta ni stock:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 5: venta de 10 sin stock ni receta aplica la línea, genera `AJUSTE +10 PENDIENTE_ORIGEN` (`CONFECCIÓN 02/12`), registra fila `DEUDA` de 10 (`id_receta = ''`, `nota = 'LINEA:1'`), confirma el documento (`CONFIRMADO`, no `CONFIRMADO_PARCIAL`) y no crea filas en `PENDIENTES`.
6. **Deuda que se salda con stock propio:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 6: tras la venta de 10, una recepción de 6 baja la deuda a 4 creando `AJUSTE -6 SALDO_DEUDA` (stock 0); otra recepción de 10 la salda (`estado = 'SALDADA'`, `resuelta_por = 'SISTEMA'`) y deja 6 en stock. También se verifica `listarDeudas({ abiertas: true })` con `antiguedad_dias`, y `resolverConfeccion`/`descartarConfeccion` sobre `DEUDA` en `t055_recetas.test.js` prueba 4.
7. **Deuda saldada por receta:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 7: deuda de 25 cajas de formato 500 se salda automáticamente al importar recepción de 40 cajas de granel mediante `A_CONFECCION -25`, dejando 15 en granel y 0 deudas abiertas.
8. **`EQUIVALENTE` parcial:**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 8: con 6 cajas en envase equivalente y venta de 15, consume 6 del equivalente y registra deuda por las 9 restantes sin aparcar la línea (`CONFIRMADO`, 0 `PENDIENTES`).
9. **Origen no controlado (`*NO_CONTROLADO*`):**
   - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 9: `validarRecetaPura_` acepta 1 origen `*NO_CONTROLADO*` con `rendimiento > 0` y rechaza múltiples orígenes o modo `EQUIVALENTE`; receta `*NO_CONTROLADO*` con `rendimiento = 2` fabrica las cajas necesarias sin consumir origen ni crear deuda y devuelve el texto `← origen no controlado`.
10. **Integridad de cajas y aborto antes de escribir:**
    - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 10:
      - CSV con líneas en los 9 estados (`OK`, `NO_SEGUIDA`, `CLIENTE_EXCLUIDO`, `ANTERIOR_CORTE`, `SERIE_IGNORADA`, `ABONO`, `PENDIENTE`, `YA_IMPORTADO`, `ERROR`) cumple `cajas_csv === suma(9 estados)`, persiste las nuevas columnas al final de `IMPORTACIONES` y se suma correctamente en `ImportacionLoteService`;
      - descuadre forzado (estado no contabilizado) lanza `Error de integridad en la importación` con detalle por documento y realiza 0 escrituras en hojas (`blindarEscrituras`).
11. **`apiConciliar`:**
    - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 11 y `t023_superficie.test.js` / `t061_limpieza.test.js`:
      - sin sesión lanza `Acceso no autorizado`; `CONSULTA` rechazado; `PERMISOS_API.apiConciliar === 'ENCARGADO'` y clasificada como `ESCRITURA` en `docs/API_PUBLICA.md`;
      - `simular: true` (por defecto) no escribe nada (`0` escrituras) y respeta filtro `desde`/`hasta`;
      - `simular: false` opera en 1 lock y 1 `_persistir`, y una segunda ejecución consecutiva crea 0 movimientos (idempotente).
12. **Reintento de pendientes con el mismo motor:**
    - Verificado en `test/t062_motor_autosuficiente.test.js` prueba 12: `PendientesService.reintentarPendientes` delega en `MotorConciliacion.resolverSalida_` y `saldarDeudas_`, produciendo exactamente el mismo stock, movimientos y deudas que `ImportacionService` para el mismo caso.

## Invariantes (30 semillas aleatorias deterministas)

Verificadas en `test/t062_motor_autosuficiente.test.js` prueba 14 (entradas, salidas, recetas `FIJO` rend 1 y 2, `PREGUNTAR` 2 orígenes, `EQUIVALENTE`, cascada 2 niveles y artículos con deuda):
- `comprobarConsistencia().consistente === true` tras cada operación;
- ningún stock negativo en `STOCK_ACTUAL` ni `CAPAS_FIFO`;
- suma de `CONSUMOS_FIFO` por capa === `cajas_consumidas`;
- `stockTotal === entradas - salidas + fabricadas(CONFECCION) - consumidas(A_CONFECCION) + PENDIENTE_ORIGEN - SALDO_DEUDA`;
- cajas vendidas (`SALIDA`) === cajas aplicables del CSV;
- importar todo de una vez frente a lote troceado/barajado y frente a ventas-antes-que-recepciones por trozos deja exactamente el mismo stock final y las mismas deudas abiertas (incluyendo receta con dos rendimientos 1 y 0,78 y origen sin envase en dos envases distintos).

## Anexo 1 (rendimiento por origen y origen sin envase)

- **Rendimiento por origen:** verificado en `test/t062_motor_autosuficiente.test.js` prueba 15 (`validarRecetaPura_` valida `rendimiento > 0` por origen; receta con orígenes de rendimiento `1` y `0,78` consume primero el de prioridad 1 y el resto del 2 con su rendimiento; sobrante por redondeo queda en el destino; `saldarDeudas_` aplica el mismo cálculo origen a origen).
- **Origen sin envase:** verificado en `test/t062_motor_autosuficiente.test.js` prueba 16 (`validarRecetaPura_` admite `envase` vacío en `FIJO` y `PREGUNTAR`, sigue exigiéndolo en `EQUIVALENTE`, y admite dos orígenes con el mismo artículo uno con envase y otro sin envase; con stock en dos envases y fechas intercaladas consume primero la partida más antigua sea del envase que sea).
- **Compatibilidad receta antigua sin `rendimiento` por origen:** verificado en `test/t062_motor_autosuficiente.test.js` prueba 17 (receta sin `rendimiento` por origen mantiene el comportamiento exacto previo).

