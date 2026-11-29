# T-049 — Inicio que se entiende: gráfico por días, historial por día y fecha de entrega

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-049-inicio-por-dias`, desde `main` **después de fusionar T-046**
Sensible: **SÍ** (toca la fecha con la que se importan ventas). Especificación: 29/11/2026. Rúbrica: B6, B7, B8b, C11, F20, F21.

## Por qué (lo que vio el responsable el 29/11)
La pantalla de Inicio enseñaba «Cajas en cámara · 30/11», «−2.616 cajas desde el 26/11» y unas barras verdes y grises sin cifras que nadie entiende. El stock (2.034) era correcto; la historia, no:
1. **Cambios de caja en una fecha antigua.** El destino de un reproceso hereda la `fecha_negocio` de la partida de origen (para no perder antigüedad). La serie diaria usa esa fecha, así que las 168 cajas de rama 500 hechas el 28/11 se pintan el 23/11.
2. **Fechas futuras.** Los albaranes de un cliente llevan la **fecha de entrega** (día siguiente) y no la de salida. `fechaFin` se estira hasta la fecha más alta de los movimientos (`InicioService`, `maxFechaMov > fechaFin`), y la cabecera y el gráfico llegan a «mañana».
3. **Los ajustes no se ven.** El cuadre bajó 255 cajas el 29/11 y no hay barra: la línea baja sin explicación.
4. **Barras ilegibles** (entrada encima de la línea, salida debajo, sin cifra ni escala) y vista de 30 días casi vacía (los datos empiezan el 23/11).

Esta semana el responsable comparará cada noche la app con el Excel: necesita leer **qué pasó cada día** de un vistazo.

## Reglas

### A. Fecha de los movimientos para la historia (solo lectura: no cambia el libro)
1. Para la serie diaria, las cifras del día y la tabla, cada movimiento cuenta en su **día de operación**:
   - movimientos de reproceso (origen y destino, `id_documento_ref` = `REPROCESO:<id>`): la `fecha` del reproceso en `REPROCESOS`;
   - todo lo demás: `fecha_negocio`, como hoy.
   La `fecha_negocio` heredada del destino **no se toca** (sigue sirviendo para la antigüedad de la partida).
2. **Nunca después de hoy.** `fechaFin` = hoy (reloj), sin estirarse a la fecha más alta. Un movimiento con fecha futura se cuenta **hoy** y la tabla lo marca con «·fecha de entrega dd/mm».
3. El stock inicial no cuenta como entrada (como hoy, B7).

### B. Fecha de entrega en ventas (importación)
4. Propiedad de script `CLIENTES_FECHA_ENTREGA`: lista de textos (p. ej. `["NOMBRE CLIENTE"]`) que se buscan, sin distinguir mayúsculas, en el nombre del cliente de la venta. Se carga con `adminConfigurarClientesFechaEntrega(lista)` (ADMIN, editor). **Los nombres reales se cargan en DEV con una función temporal, nunca en el repositorio.**
5. Al importar una venta de un cliente de esa lista: `fecha_negocio` = fecha del albarán **− 1 día**; si cae en domingo, el **sábado**. El documento guarda la fecha original del albarán (`fecha_documento`) y la vista previa lo dice: «3 albaranes con fecha de entrega: se apuntan el día anterior».
6. La regla vale igual en vista previa, confirmación, reintento de pendientes y versiones nuevas (T-027). La deduplicación no cambia (serie + número).
7. Lo ya importado no se toca.

### C. Inicio
8. **Cabecera:** «Cajas en cámara · hoy dd/mm» (nunca una fecha futura) y, debajo, en vez de «−N cajas desde el …»:
   «Hoy: entran X · salen Y · cambios y cuadre Z» (Z con signo; se omite cada parte que sea 0; si todo es 0, «Hoy sin movimientos»).
9. **Gráfico:** se mantiene **solo la línea de stock** (sin barras), desde el primer día con datos (`fechaInicioDatos`) o desde el inicio del rango, lo que sea más tarde. Pestaña **7 d por defecto**; 30 d y Campaña siguen. Al pasar el dedo o el ratón: «28/11 · 2.761 cj · entran 529 · salen 2.020 · cambios y cuadre −391».
10. **Tabla «Últimos días»** debajo de la línea (sustituye a las barras), 7 filas, la más reciente arriba:

    | Día | Entran | Salen | Cambios y cuadre | Quedan |
    |---|---|---|---|---|

    - Cifras en mono, alineadas a la derecha; entran en verde, salen en el gris de salidas, cambios y cuadre con signo (rojo si es destrío). Ceros como «—».
    - En el móvil (≤ 480 px): cuatro columnas (Día, Entran, Salen, Quedan) y «cambios y cuadre» en una segunda línea pequeña solo si no es 0.
    - Tocar una fila abre **Movimientos filtrado por ese día**.
    - **Invariante de la tabla:** `quedan(día) = quedan(día anterior) + entran − salen + cambios y cuadre` en todas las filas, y `quedan(hoy)` = total de la cabecera.
11. «Cambios y cuadre» = suma neta de todos los AJUSTE del día (reprocesos origen + destino, con su destrío, recuentos, destrío, confección, a confección, correcciones) y de las anulaciones de ajustes. Las anulaciones de entradas y salidas restan de su columna (como hoy).

### D. Historial (Movimientos)
12. Filtro nuevo **Día** en Movimientos (selector de fecha con «Hoy», «Ayer» y calendario), combinable con los que ya hay (variedad, texto, categoría). Arriba de la lista, el resumen del día filtrado con las mismas cifras de la tabla de Inicio.
13. `apiListarMovimientos` acepta `{ fecha: 'yyyy-mm-dd' }` y filtra por el **día de operación** de la regla 1.

## Aceptación
1. **Prueba nueva:** un reproceso del 28/11 con origen de una partida del 23/11 cuenta el 28/11 (origen y destino) en la serie, la tabla y el resumen; la `fecha_negocio` del movimiento destino sigue siendo la del 23/11.
2. **Prueba nueva:** venta con fecha 30/11 importada el 29/11 (reloj) → la serie termina el 29/11; la cabecera dice «hoy 29/11»; la venta cuenta hoy con la marca de fecha de entrega.
3. **Prueba nueva:** cliente en `CLIENTES_FECHA_ENTREGA`: albarán del martes 01/12/2026 → `fecha_negocio` lunes 30/11; albarán del lunes 30/11 → sábado 28/11 (el domingo se salta); otro cliente con fecha 30/11 → 30/11 sin cambios. Vista previa y confirmación iguales. Reimportar no duplica.
4. **Prueba nueva:** cuadre con −255 el día D → «cambios y cuadre −255» en la fila D y en la cabecera si D es hoy.
5. **Invariante (30 semillas):** entradas, salidas, reprocesos con y sin destrío, ajustes, anulaciones y ventas con fecha futura al azar → en todas las filas `quedan(d) = quedan(d−1) + entran − salen + cambios`; `quedan(hoy)` = total de capas vivas; ninguna fecha de la serie > hoy; la suma de todas las filas desde el inicio = total.
6. **Prueba nueva:** `apiListarMovimientos({ fecha })` devuelve solo los del día de operación; sin sesión → «Acceso no autorizado»; `adminConfigurarClientesFechaEntrega` sin propietario → «reservada al administrador».
7. Capturas de Inicio a 360 px y 1280 px con datos ficticios en `logs/T-049/`. Sin desplazamiento horizontal a 360 px; cifras ≥ 13 px (≥ 15 px en el móvil para las de la tabla).
8. Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-049/tests.txt`.

## Archivos previstos
`src/InicioService.js`, `src/ui/existencias.html`, `src/ui/movimientos.html`, `src/OperacionesService.js`, `src/importacion/ImportacionService.js`, `src/importacion/PendientesService.js` (solo si el reintento necesita la regla 5), `src/Código.js`, `src/Seguridad.js` (permisos de la API nueva, si hace falta), `src/ui/estilos.html`, `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`, `DATA_MODEL.md`, `test/t049_inicio_por_dias.test.js` (nuevo), `docs/tickets/T-049-inicio-por-dias.md`, `logs/T-049/*`.

**El motor** (`MovementService`, `Libro`, `InventoryEngine`) **solo se usa, no se cambia.** Si hace falta tocarlo, **para y pregunta**. **Nada de datos reales** (ni nombres de clientes).

## Entrega
`logs/T-049/informe.md`: resumen de 5 líneas, `git status`, `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido o fuera de «Archivos previstos».
