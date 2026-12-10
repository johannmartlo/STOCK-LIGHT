# T-079 — Avisos de artículos nuevos

**Estado:** listo el 10/12/2026. Va **después de T-078**, en la misma carpeta y en fila.
**Rama:** `ticket/T-079-avisos-articulos`, desde el `main` que haya cuando T-078 esté fusionado.
**Sensible:** media. No cambia cómo se calcula el stock, pero sí lo que decide el usuario en Pendientes.

## Por qué
A partir del 10/12, el responsable exporta las salidas con una **plantilla de Hispatec** que solo trae los artículos que salen del almacén. Esto tiene dos riesgos:
1. **Entra un artículo nuevo y no se añade a la plantilla de salidas.** Sus ventas no llegan a la app y su stock se queda inflado sin que nadie lo note.
2. **Se vende un artículo que nunca ha entrado.** Puede ser una reconfección, un producto bajo pedido o una venta cuya recepción todavía no se ha importado. Hoy el alta guiada solo ofrece las dos primeras opciones.

## Lo que ya existe (no lo rehagas)
- **Alta guiada en Pendientes** (`SEGUIMIENTO_DESCONOCIDO`):
  - `apiSugerirAltaProducto` (`Código.js`, ~l. 1277) usa `CatalogoService`, que ya calcula `nunca_entro` (~l. 323).
  - En `app.html` (~l. 2874) el bloque «Se vende sin haber entrado nunca · ¿Se hace con algo?» ofrece «Crear receta» y «bajo pedido sin origen».
- **`apiDecidirSeguimiento`** (`Código.js`, ~l. 1199).
- **Deudas:** una venta sin stock se aplica igualmente y deja una deuda que se salda sola cuando entra la mercancía (T-062).

## Qué hay que hacer
1. **Tercera opción en «Se vende sin haber entrado nunca»: «Falta la recepción en Hispatec».**
   - Se sigue el artículo (seguimiento SÍ), sin receta ni bajo pedido, y la venta queda como deuda.
   - Texto de confirmación: «Queda pendiente de la recepción; se salda sola cuando la importes».
   - Las tres opciones aparecen sin ninguna marcada. El usuario elige una.
2. **Aviso de la plantilla de salidas.** Cuando se da de alta (seguimiento SÍ) un artículo cuya primera aparición es una **recepción**:
   - en el alta se muestra: «Añádelo también a la plantilla del informe de salidas de Hispatec; si no, sus ventas no llegarán a la app»;
   - en el Resumen de la noche, una línea ámbar ese día: «Nuevo: <artículo legible>. Comprueba que está en la plantilla de salidas».
3. **Comprobación nocturna (autoauditoría):** aviso ámbar si un artículo seguido cumple las tres condiciones:
   - tiene entradas en los últimos 7 días;
   - **no tiene ninguna salida** en esos 7 días;
   - su stock ha crecido en ese tiempo.

   Texto: «<artículo>: entra pero no sale desde hace 7 días. ¿Está en la plantilla de salidas?». Es solo un aviso. No sale si el artículo tiene menos de 7 días de historia.

## Aceptación (pruebas nuevas en `test/t079_avisos_articulos.test.js`)
1. Un artículo vendido sin entrada previa:
   - la sugerencia ofrece las tres opciones;
   - «Falta la recepción» lo deja seguido, sin receta, con la deuda abierta;
   - al importar después la recepción, la deuda se salda.
2. Un artículo nuevo que aparece primero en recepciones: el alta devuelve el aviso de la plantilla y el Resumen de la noche lleva la línea ámbar ese día.
3. Autoauditoría:
   - un artículo con entradas en 7 días, sin salidas y con el stock creciendo → ámbar;
   - con alguna salida → sin aviso;
   - con menos de 7 días de historia → sin aviso.
4. Las API nuevas o cambiadas, llamadas sin sesión, devuelven «Acceso no autorizado».
5. Ninguna prueba existente se debilita. `node test/run_all.js` y `node test/run_all_fechas.js` terminan con 0 fallos.

## Archivos previstos
- `src/CatalogoService.js`
- `src/Código.js`
- `src/AuditoriaService.js`
- `src/ResumenNocheService.js`
- `src/ui/app.html`
- `docs/GUIA_USO.md`
- `docs/API_PUBLICA.md`
- `test/t079_avisos_articulos.test.js`
- `logs/T-079/*`
- `docs/tickets/T-079-avisos-articulos-nuevos.md` (ya está en la carpeta; añádelo a la rama en el primer commit)

## Entrega
`logs/T-079/informe.md` lleva:
- un resumen de 5 líneas;
- la salida de las pruebas;
- `git status`;
- `git log --oneline -8`;
- «Dudas».

Haz commit y push de la rama. No fusiones ni despliegues.
