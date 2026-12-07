# T-068 — Autoauditoría diaria: la app se revisa sola y avisa

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-068-autoauditoria`, desde `main` (`d0030f9`, con T-069).
Sensible: **media**. No cambia el stock ni la configuración; solo **lee** y escribe su propia hoja `AUDITORIA`. Es imprescindible para pasar a producción (plan del 07/12).

## Por qué
Hasta hoy, la coherencia del stock solo se comprobaba cuando el director técnico verificaba un ticket. En producción, la app tiene que vigilarse sola cada día y avisar antes de que un error se arrastre. Hay que distinguir dos cosas:
- **errores del sistema** (ROJO): nunca deberían ocurrir;
- **señales de descuadre con la realidad** (ÁMBAR): la app no ve la cámara, pero puede detectar lo que «huele mal».

**Sin IA.** Son reglas fijas del servidor. La revisión del día con IA (T-056b/T-067) podrá leer el resultado, pero esta auditoría no depende de ella.

## A. `src/AuditoriaService.js` (nuevo): `auditar(fecha)`
Devuelve:
```
{ fecha, estado: 'VERDE'|'AMBAR'|'ROJO', duracion_ms,
  comprobaciones: [{ id, nivel: 'ROJO'|'AMBAR', estado: 'OK'|'FALLO', titulo, detalle, datos }] }
```
El estado global es el peor de sus comprobaciones. Cada `detalle` va en castellano, con nombres legibles y la causa y qué hacer (regla 8 de la rúbrica), por ejemplo: «Rosa EPS 104: el stock (259) no coincide con la suma de sus movimientos (262). Avisa al responsable; no hagas ajustes hasta revisarlo».

**ROJO: errores del sistema**

| id | Comprueba |
|---|---|
| `R1_CONSISTENCIA` | `movService.comprobarConsistencia().consistente` |
| `R2_CAPAS` | En cada capa: `cajas_iniciales − cajas_consumidas = cajas_restantes`; suma de CONSUMOS_FIFO no anulados por capa = `cajas_consumidas`; ninguna capa con restantes < 0 |
| `R3_LIBRO` | Para cada artículo + envase: STOCK_ACTUAL = suma con signo de sus MOVIMIENTOS confirmados no anulados |
| `R4_CUENTA_DIA` | En `serie_campana` de InicioService: `stock anterior + entradas − salidas + confeccion_neta + ajustes = stock` cada día |
| `R5_IMPORTACIONES` | En cada fila de IMPORTACIONES de los últimos 14 días, los contadores de líneas cuadran con el total del CSV. Si hoy no se guarda el total de líneas del CSV, añádelo como columna nueva y compruébalo solo en las filas que lo tengan |

**ÁMBAR: señales para mirar**

| id | Señal |
|---|---|
| `A1_DEUDAS_VIEJAS` | Deudas abiertas (CONFECCIONES_PENDIENTES en estado DEUDA) de más de 48 h, con albarán y cajas |
| `A2_KG_POR_CAJA` | Líneas de los últimos 3 días cuyo `kg_informativo / cajas` se desvía más de un 35 % de la mediana de esa combinación artículo + envase (con al menos 5 líneas previas). Posible envase equivocado en Hispatec (caso Volley) |
| `A3_AJUSTES_REPETIDOS` | Variedades con 3 o más ajustes manuales en 7 días |
| `A4_MODIFICADOS_ERP` | Albaranes «cambiados en Hispatec» pendientes desde hace más de 2 días |
| `A5_CELDAS` | Celdas usadas del libro (suma de filas × columnas de cada hoja) frente al límite de 10.000.000. Ámbar desde el 60 % |
| `A6_SIN_IMPORTAR` | Ningún CSV de ventas importado en las últimas 30 horas en un día laborable |

Cada comprobación va dentro de su propio `try/catch`. Si una falla por un error de código, sale como `FALLO` con el mensaje y las demás siguen.

## B. Cuándo se ejecuta
1. **Al final de cada importación confirmada** (`ImportacionLoteService.confirmar` e `ImportacionService`). Se llama dentro de `try/catch`: **un fallo de la auditoría nunca rompe ni deshace una importación**.
2. **Cada noche a las 23:30**, aunque nadie importe. Se instala con `adminInstalarAuditoriaDiaria()`, igual que `adminInstalarParteDiario`, sin duplicar disparadores.
3. **A mano:** `apiAuditarAhora()` (ADMIN), que devuelve el resultado.

Lectura de cada hoja **una sola vez** (`preloadTables`). Objetivo: **menos de 20 s** con el volumen de DEV, medido en el informe.

## C. Dónde se guarda y se ve
- **Hoja `AUDITORIA`** (en el esquema de `Repository.js`): `fecha`, `fecha_hora`, `origen` (IMPORTACION, DIARIA o MANUAL), `estado`, `rojos`, `ambares`, `duracion_ms`, `json`. Solo añade filas.
- **Resumen de la noche:** bloque arriba del todo.
  - En verde: «Autoauditoría: todo en orden · 23:30».
  - Si no: «1 error · 2 avisos», con la lista de las comprobaciones que fallan, su detalle y la hora.
  - El rojo, con el color de error; el ámbar, con el de avisos.
- **Inicio, bloque «Pendiente» (T-069):** si la última auditoría está en ROJO, primera línea «Error en la autoauditoría», que lleva al Resumen de la noche. El ámbar no sale en el Inicio, para no hacer ruido.
- `apiUltimaAuditoria()` (ENCARGADO) devuelve la última, para las pantallas. Se cachea como el resto (T-066).

## D. Correo de la mañana
- A las **07:30**, si la última auditoría tiene algún ROJO, o algún ÁMBAR que no estaba en la del día anterior: correo «Stock Light · autoauditoría dd/mm: 1 error, 2 avisos», con la lista y el enlace a la app.
- Destinatarios: propiedad `AUDITORIA_DESTINATARIOS`. Si está vacía, se usa `PARTE_DESTINATARIOS`.
- Se configura con `adminConfigurarAuditoria(destinatarios)`. Mismo patrón que `enviarParteDiario_`: nunca lanza y deja constancia en LOG_OPERACIONES.
- Si todo está en verde, **no se envía nada**.

## Archivos previstos
- **Nuevos:** `src/AuditoriaService.js` y `test/t068_autoauditoria.test.js`.
- **Existentes:**
  - `src/Repository.js`: solo la hoja `AUDITORIA` y, si hace falta, la columna del total de líneas en IMPORTACIONES;
  - `src/Código.js`: las API y funciones `admin*` nuevas, al final;
  - `src/Seguridad.js`: el registro de las API;
  - `src/importacion/ImportacionLoteService.js` y `src/importacion/ImportacionService.js`: solo la llamada al final;
  - `src/ResumenNocheService.js`: el bloque;
  - `src/InicioService.js`: la línea de «Pendiente»;
  - las pantallas del Resumen de la noche y del Inicio, solo para pintar esos bloques;
  - `docs/API_PUBLICA.md` y `docs/GUIA_USO.md` (qué significa cada aviso y qué hacer).
- **No toques** MovementService, InventoryEngine, MotorConciliacion, Recetas ni la lógica del T-069 más allá de la línea de «Pendiente».
- **Informe y pruebas:** `logs/T-068/*`.

## Aceptación (`test/t068_autoauditoria.test.js`)
1. **Sin falsos positivos:** en 25 semillas con entradas, ventas, deudas que se saldan, reprocesos, ajustes y anulaciones aleatorias, todo legal, la auditoría sale **VERDE** en las cinco ROJAS.
2. **Cada ROJO detecta su fallo:** se estropea a propósito una cosa cada vez (una capa con restantes mal, un consumo borrado, una fila de STOCK_ACTUAL cambiada, una importación con contadores que no suman) → sale ROJO **esa** comprobación y no las demás.
3. **Cada ÁMBAR detecta su señal:**
   - una deuda de 3 días;
   - una línea con el doble de kg por caja de lo normal;
   - 3 ajustes en una variedad;
   - un albarán cambiado en Hispatec hace 3 días;
   - un libro simulado al 65 % de celdas.
4. **La auditoría no escribe** en ninguna hoja salvo `AUDITORIA` (y LOG_OPERACIONES en el correo): se comprueba con una captura de las hojas antes y después.
5. **Una excepción dentro de una comprobación** no tumba las demás. **Una excepción en la auditoría** no tumba la importación: se simula y la importación queda confirmada.
6. **Correo** con MailApp simulado:
   - se envía con un rojo;
   - no se envía en verde;
   - no se repite un ámbar que ya estaba ayer;
   - usa `PARTE_DESTINATARIOS` si `AUDITORIA_DESTINATARIOS` está vacía.
7. **Disparadores:** `adminInstalarAuditoriaDiaria` dos veces deja un solo disparador de cada.
8. **Seguridad:** las API nuevas, sin sesión → «Acceso no autorizado»; `apiAuditarAhora` con ENCARGADO → «reservada al administrador».
9. `node test/run_all.js` con 0 fallos y sin debilitar ninguna prueba. Captura del bloque del Resumen de la noche (en verde y con avisos), a 1440 y 390 px.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-068/informe.md` y sigue por donde ibas.

`logs/T-068/informe.md` lleva:
- un resumen de 5 líneas;
- el tiempo medido de `auditar`;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-068-autoauditoria`. No fusiones ni despliegues.
