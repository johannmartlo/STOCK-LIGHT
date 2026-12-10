# T-078 — Origen por disponibilidad (Moresco M)

**Estado:** listo, 10/12/2026.
**Rama:** `ticket/T-078-origen-disponibilidad`, sacada de `main` = `7c9b43a`.
**Sensible:** sí, porque toca el motor de recetas. Hay que hacer la verificación completa.

## Por qué
Hoy, cuando se vende Moresco M sin stock de M, la receta saca lo que falta de sus orígenes **por prioridad fija**: primero GG y, si no alcanza, G. En el almacén no se hace así. El responsable lo explicó el 10/12:
- primero se usa el M que haya;
- después, el calibre del que **más cajas haya**;
- si los dos tienen cantidades parecidas, se usan mezclados.

Con la prioridad fija, el cuadre sale descompensado entre calibres (más GG y menos G, o al revés) aunque el total esté bien.

## Lo que ya existe (verificado en `7c9b43a`; no lo rehagas)
- **Hoja `RECETAS`** (columnas en `Repository.js`, ~l. 372): `modo` puede ser FIJO, PREGUNTAR o EQUIVALENTE. FIJO y PREGUNTAR se aplican los dos automáticamente (`MotorConciliacion.js`, ~l. 755).
- **`_consumirOrigenesConCascadaMotor_`** (`MotorConciliacion.js`, ~l. 364): ordena los orígenes por `prioridad` y los consume en ese orden. Si a uno le falta stock, tira de su propia receta (cascada). Lo llaman la venta y el saldo de deudas.
- **Las recetas son datos**: se validan en `Recetas.js`, se guardan con `apiGuardarReceta` y se editan en «Ajustes · Productos y recetas». T-073 las copia a PROD (`ConfiguracionService.js`, ~l. 290).
- **La venta gasta primero el stock que haya del destino.** La receta solo cubre lo que falta (`faltan`).

## Qué hay que hacer
1. **Columna nueva `reparto` en `RECETAS`.**
   - Valores: `PRIORIDAD`, que es el de por defecto y el que vale si la celda está vacía, o `DISPONIBILIDAD`.
   - El repositorio añade la cabecera si falta.
   - Las recetas existentes no cambian de comportamiento.
2. **Validación en `Recetas.js`.**
   - `DISPONIBILIDAD` solo vale con `modo` FIJO o PREGUNTAR y con dos orígenes o más.
   - No se admite junto con un rendimiento por origen (`origenes[].rendimiento`). Ese camino (`_consumirOrigenesPorRendimientoMotor_`) se queda como está.
   - Cualquier otro valor da un error claro en castellano.
3. **Reparto por disponibilidad en `_consumirOrigenesConCascadaMotor_`.** Cuando `receta.reparto === 'DISPONIBILIDAD'`:
   1. Lee el stock disponible ahora mismo de cada origen directo (sin cascada).
   2. **Reparte caja a caja:** cada caja de origen necesaria sale del origen que más stock tiene en ese momento, teniendo en cuenta lo que ya se ha asignado. Si hay empate, gana la `prioridad` de la receta. Esto nivela solo:
      - GG 300 y G 100, faltan 150 → GG 150.
      - GG 300 y G 100, faltan 250 → GG 225 y G 25.
      - GG 140 y G 130, faltan 60 → GG 35 y G 25.
      - GG 100 y G 100, faltan 5 → GG 3 y G 2 (el empate lo decide la prioridad).

      Hazlo con un cálculo directo, no con un bucle de una vuelta por caja. El resultado tiene que ser exactamente el del caja a caja.
   3. Consume cada origen por la cantidad que le ha tocado, con la misma función de hoy (`_consumirUnOrigenConCascadaMotor_`), que dentro de cada origen respeta el FIFO.
   4. **Si el stock directo no llega**, lo que falta se resuelve como hoy: por prioridad y con cascada.
   5. Los movimientos, las observaciones `RECETA:…` y `recetasAplicadas` mantienen el mismo formato. El texto de la vista previa dice cómo se ha repartido, por ejemplo: «56 Moresco M: 31 de G y 25 de GG (había G 442 y GG 138)».
4. **Saldar deudas** usa el mismo reparto, porque pasa por la misma función.
5. **Pantalla.** En «Ajustes · Productos y recetas», un selector «Elegir origen: por orden / por disponibilidad» que guarda `reparto`. Solo se muestra cuando la receta tiene dos orígenes o más.
6. **T-073.** Comprueba que copiar la configuración a PROD incluye la columna `reparto`. Si copia todas las columnas, no hay que tocar nada; si no, añádela.
7. **Nada de datos reales.** La receta de DEV la cambia el responsable desde Ajustes después del despliegue.

## Aceptación (pruebas nuevas en `test/t078_reparto_disponibilidad.test.js`)
1. Los cuatro ejemplos del punto 3.2 dan exactamente esos repartos.
2. Hay 20 cajas de M y se venden 50: se gastan las 20 de M y las 30 restantes se reparten por disponibilidad.
3. Dentro de cada origen se respeta el FIFO: se consume antes la partida más antigua.
4. Si el stock directo no llega y un origen tiene receta propia, lo que falta va por cascada, como hoy.
5. Una receta sin `reparto` o con `PRIORIDAD` da exactamente lo mismo que en `main`. Pruébalo con las mismas ventas en las dos versiones.
6. La validación rechaza `DISPONIBILIDAD` con un solo origen, con EQUIVALENTE, con rendimiento por origen o con un valor desconocido.
7. Al saldar una deuda con una receta `DISPONIBILIDAD`, se reparte igual.
8. **Invariantes con 20 semillas aleatorias**:
   - `comprobarConsistencia().consistente === true`;
   - la suma de CONSUMOS_FIFO por capa es igual a `cajas_consumidas`;
   - stock total = entradas − ventas + destino creado − origen consumido;
   - reimportar el mismo CSV no cambia nada.
9. Ninguna prueba existente se debilita. `node test/run_all.js` y `node test/run_all_fechas.js` terminan con 0 fallos.

## Archivos previstos
- **Código:** `src/importacion/MotorConciliacion.js`, `src/Recetas.js`, `src/Repository.js` (columna `reparto`), `src/ConfiguracionService.js` (solo si hace falta para el punto 6) y `src/ui/app.html` (el selector en Ajustes).
- **Documentación:** `DATA_MODEL.md` y `docs/GUIA_USO.md`.
- **Pruebas e informe:** `test/t078_reparto_disponibilidad.test.js`, `logs/T-078/*` y `docs/tickets/T-078-origen-por-disponibilidad.md` (ya está en la carpeta; añádelo a la rama en el primer commit).

## Entrega
`logs/T-078/informe.md` lleva:
- un resumen de 5 líneas;
- la salida de las dos baterías de pruebas;
- `git status`;
- `git log --oneline -8`;
- **«Dudas»**, con todo cambio que no se pidió o que queda fuera de «Archivos previstos».

Commit y push de la rama. No fusiones ni despliegues.
