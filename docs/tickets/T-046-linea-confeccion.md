# T-046 — Confección bajo pedido y revisión de descuadres de la noche

**Agente:** Antigravity (carpeta A) · **Rama:** `ticket/T-046-confeccion-descuadres`, desde `main` **después de fusionar T-045**
Sensible: **SÍ** (toca la importación de ventas y crea ajustes). Especificación: 29/11/2026 (versión simplificada a petición del responsable; sustituye a la del «A línea»). Rúbrica: A3, A4, A5, B8.

## Por qué (proceso real, contado por el responsable el 29/11)
- **Rosa 500, rama 500 y Primagusto (cuando falta)** se confeccionan **bajo pedido** en la línea, con palets de granel (rosa granel, rosa sabor, rama granel…). **Nunca sobra** producto confeccionado.
- Hispatec no sabe nada de la línea: **en recepciones entra granel y en ventas sale 500**. Hoy la app deja esos albaranes **enteros** en espera (27/11: dos albaranes esperaron por 16 rama 500 y 25 rosa 500) y el granel nunca baja.
- El responsable **no quiere apuntar nada durante el día**. Su forma de trabajar: **importar entradas y salidas, contar cada noche y cuadrar**. La app debe **entender** los descuadres: si ayer había 200 de rosa granel y 0 de rosa 500, y hoy se han vendido 100 de rosa 500 y al contar faltan 60 de granel, esos 60 fueron a confección.

## Flujo de la noche
1. Importar recepciones y ventas (como hoy).
2. Cuadre: contar y escribir lo que hay, familia por familia (T-040, con todo ya rellenado con lo que debería haber).
3. **Revisión de descuadres** (pantalla nueva): todas las diferencias del día juntas, con lo que la app cree que pasó y un botón para confirmarlo.
4. Confirmar → la app registra los movimientos y el día queda cuadrado.

## Reglas

### A. Ventas de artículos bajo pedido: nunca quedan en espera
1. **Atributo de catálogo `CONFECCION = BAJO_PEDIDO`**, configurable con `adminConfigurarBajoPedido(lista)` (ADMIN, editor; lista de `{ articulo, envase?, origenes: [{ articulo, envase? }] }`). `origenes` son los granel con los que se hace (p. ej. rosa 500 ← rosa granel, rosa sabor). Se guarda como regla de catálogo. **Los nombres reales se cargan en DEV con una función temporal, nunca en el repositorio.**
2. **Importación de ventas** (`ImportacionService`, vista previa y confirmación con la misma lógica): en una línea de un artículo bajo pedido, lo que haya en stock se consume normal (FIFO); **lo que falte se da por confeccionado**: justo antes de la venta se registra un **ajuste + con motivo `CONFECCION`** por la diferencia (partida `CONFECCIÓN dd/mm`, `observaciones` = `CONFECCION <serie>/<numero> L<linea>`) y la venta lo consume.
   - La vista previa lo dice: «Confeccionado para pedidos: 100 rosa 500 · 16 rama 500 · 30 Primagusto».
   - Reimportar el mismo albarán no crea nada nuevo.
   - **Versiones (T-027):** al aplicar la versión nueva de un albarán, sus ajustes `CONFECCION` se anulan y se rehacen con ella.
   - Al configurar artículos bajo pedido, el reintento de pendientes (T-026) aplica las ventas que ya esperaban.
3. Así el stock de los bajo pedido **queda en 0** y el granel queda **de más** hasta el cuadre: es lo esperado.

### B. Revisión de descuadres
4. **Servicio** `DescuadreService.analizar(fecha)` sobre el cuadre de la noche (filas de `CUADRES` del día con `deberia` y `hay`) y los ajustes `CONFECCION` del día. Devuelve propuestas:
   - **Confección:** para cada artículo bajo pedido con `CONFECCION` hoy, empareja las diferencias **negativas** de sus `origenes` en el cuadre. Propuesta: «Rosa granel −60 (y rosa sabor −20) → fueron a confección de 100 rosa 500». Si varios bajo pedido comparten origen, se reparte entre ellos y se muestra el reparto para poder cambiarlo.
   - **Origen que no llega:** si se confeccionó y ningún origen tiene diferencia negativa: aviso «Se vendieron 100 rosa 500 y no falta granel: ¿se contó bien?».
   - **Diferencias sin explicación:** «Moresco GG −2 → ¿Destrío o error de conteo?» y «Azul cartón +34 / azul madera −60 → ¿caja mal puesta?» (diferencias de signo contrario en el mismo artículo y otra caja).
   - Bajo pedido con stock > 0 al cuadrar: propuesta de destrío.
5. **Confirmar una propuesta** registra los movimientos:
   - Confección: **ajuste − con motivo `A_CONFECCION`** en el granel por FIFO (o en la partida que elija el usuario). Es un ajuste normal.
   - Destrío / error: ajuste − o + con `DESTRIO` o `RECUENTO`.
   - Caja mal puesta: reproceso sin destrío entre las dos cajas (T-009).
   - Cada confirmación sale con **«Deshacer»** durante 10 s; ninguna ventana de confirmar.
   - Atención: **el cuadre de T-040 ya crea ajustes al confirmar una familia.** Aquí no puede haber doble apunte: la revisión **sustituye** a los ajustes automáticos del cuadre para las líneas que explica (las diferencias del cuadre se guardan y los movimientos se crean en la revisión). Diseña cómo y explícalo en el informe; si para ello hay que cambiar `CuadreService` más allá de esto, **para y pregunta**.
6. **Pantalla** `src/ui/descuadres.html`:
   - lista de propuestas con la cifra y la explicación en una línea;
   - botón principal por propuesta y «Confirmar todas las de confección»;
   - lo que queda sin explicar, abajo y en ámbar.
   - Es el paso siguiente al cuadre en el **cierre guiado** (T-043): «Revisar descuadres · quedan N».
7. **Parte de la noche:** «Confección: 80 cj de granel (rosa granel 60, rosa sabor 20) → 100 cj rosa 500».

### C. Motivos y nombres
8. Motivos nuevos `CONFECCION` (+, solo lo crea la importación) y `A_CONFECCION` (−, solo lo crea la revisión). Nombres legibles: «Confeccionado para pedido» y «Granel a confección». Visibles en Movimientos y en el historial de cada partida.

## Aceptación
1. **Prueba nueva:** venta de 100 rosa 500 sin stock, artículo bajo pedido → documento `NUEVO` (no espera); un `CONFECCION` +100 y una salida −100; rosa 500 = 0.
2. **Prueba nueva:** Primagusto con 10 en stock y venta de 25 → consume 10 por FIFO y confecciona 15.
3. **Prueba nueva:** el mismo artículo **sin** configurar → `STOCK_INSUFICIENTE` como hoy.
4. **Prueba nueva:** reimportar no duplica; versión nueva con 80 en vez de 100 deja un solo `CONFECCION` vigente de 80.
5. **Prueba nueva (ejemplo del responsable):** ayer rosa granel 200 y rosa 500 0; hoy se venden 100 rosa 500; cuadre con rosa granel `hay` = 140 → propuesta «rosa granel −60 → confección de 100 rosa 500»; al confirmarla, `A_CONFECCION` −60 por FIFO y rosa granel = 140; **sin doble ajuste del cuadre**.
6. **Prueba nueva:** dos orígenes (rosa granel −60, rosa sabor −20) para 100 rosa 500 → una propuesta con los dos.
7. **Prueba nueva:** Moresco GG −2 sin confección → propuesta «destrío o error»; azul cartón +34 / azul madera −60 → «caja mal puesta» y, al confirmar, reproceso de 34 y destrío de 26.
8. **Prueba nueva:** «Deshacer» anula exactamente lo creado; sin sesión → «Acceso no autorizado».
9. **Invariantes (30 semillas):** consistencia del libro, consumos por capa = cajas consumidas, bajo pedido nunca negativo, tras confirmar todas las propuestas el stock = lo contado en el cuadre en todas las líneas, idempotencia por trozos.
10. Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-046/tests.txt`.

## Archivos previstos
`src/importacion/ImportacionService.js`, `src/CorreccionService.js`, `src/DescuadreService.js` (nuevo), `src/CuadreService.js` (solo lo del punto 5), `src/CierreService.js`, `src/ParteService.js`, `src/Código.js`, `src/Catalogo.js` / `src/CatalogoService.js` (atributo `CONFECCION`), `src/NombresLegibles.js`, `src/Repository.js` (si hace falta una hoja), `src/ui/descuadres.html` (nuevo), `src/ui/cierre.html`, `src/ui/app.html`, `src/Index.html`, `src/ui/estilos.html`, `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`, `DATA_MODEL.md`, `test/t046_confeccion_descuadres.test.js` (nuevo), `docs/tickets/T-046-linea-confeccion.md`, `logs/T-046/*`.

**El motor** (`MovementService`, `Libro`, `InventoryEngine`) **solo se usa, no se cambia.** Si hace falta tocarlo, **para y pregunta**. **Nada de datos reales.**

## Entrega
`logs/T-046/informe.md`: resumen de 5 líneas, cómo se evita el doble apunte con el cuadre, `git status`, `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido.
