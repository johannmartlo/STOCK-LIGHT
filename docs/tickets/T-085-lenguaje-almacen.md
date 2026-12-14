# T-085 — Toda la app en lenguaje de almacén

**Estado:** redactado el 14/12/2026. Se lanza **ya**.
**Rama:** `ticket/T-085-lenguaje-almacen` desde `main` = `c5427c2`.
**Sensible:** **no** para el stock: solo cambian textos que ve el usuario. **Prohibido** tocar lógica, nombres internos, estados, hojas o API. La verificación comprueba que el comportamiento no cambia.

## Por qué

El 10/12 el responsable decidió «todo traducirlo a lenguaje de almacén». El 14/12 confirmó el vocabulario de `analisis/LENGUAJE_ALMACEN.md` (proyecto). La app sigue enseñando términos internos:
- «Importar» aparece 5 veces, «Deuda» 4, «Pendientes» 7, «Cuadre» 3, «Ajuste» 4 y «FIFO» 4, contando solo los textos visibles de `src/ui`.
- Hay pantallas que pintan códigos tal cual (`MODIFICADO_EN_ERP`, `FALTA_EN_INFORME`).

Lo va a usar también el jefe de almacén. Ese mismo vocabulario pasará a CCO V2.

## Lo que ya existe (no lo rehagas)

- `src/NombresLegibles.js`: nombres legibles en el servidor, incluido `MOTIVOS_LEGIBLES` (~l.28), con las mismas reglas que `nombreLegible` del cliente (`src/ui/app.html`, T-024). **Ampliar aquí**, no crear otro diccionario paralelo.
- Pantallas: `src/ui/*.html` (app, existencias, importar, cambiar, cuadre, cierre, parte, pendientes, descuadres, destrio-ajuste, movimientos, partida, ficha, fiabilidad, buscar, comun).
- Textos que genera el servidor y se pintan tal cual, sobre todo en `ResumenNocheService.js`, `ParteService.js`, `InicioService.js`, `DescuadreService.js`, `CierreService.js`, `FiabilidadService.js`, `ImportacionService.js` (avisos de la vista previa) y `Código.js` (mensajes `message` y el texto del sistema del asistente «Pregúntale»).
- Pruebas que leen textos de pantalla: t024, t028, t029, t033, t034, t040, t041, t042, t043 y t046, entre otras.

## Qué hay que hacer

### A. Vocabulario (obligatorio en todo texto visible)

| Ahora | En pantalla |
|---|---|
| Importar / Importación / Confirmar importación | **Pasar los informes** / **Pasar** |
| Vista previa / Previsualizar | **Revisar antes de pasar** |
| Deuda / Deudas / Stock insuficiente | **Vendido sin stock apuntado** |
| Pendiente(s) | **Por decidir** |
| Capa / Lote | **Partida** (agricultor + fecha) |
| Movimientos | **Historial** |
| Reproceso / Reclasificación / Cambiar | **Cambio** (pantalla «Cambiar»; tipos: Confección, Cambio de calibre, Cambio de caja, Destrío) |
| Ajuste | **Corrección** (siempre con motivo) |
| Cuadre / Recuento | **Contar** |
| Descuadre(s) | **Diferencia(s)** |
| `MODIFICADO_EN_ERP` | **Cambiado en Hispatec** |
| `FALTA_EN_INFORME` | **No viene en el informe** |
| `DESAPARECIDO_EN_ERP` | **Borrado en Hispatec** |
| Seguimiento SÍ / NO | **Se controla / No se controla** |
| Rendimiento | **Cajas que salen de una** |
| Equivalencia / `EQUIVALENTE` | **Misma mercancía, otra caja** |
| Bajo pedido | **Se hace para el pedido** |
| Confección pendiente de origen | **¿De dónde salió?** |
| FIFO | **Lo más antiguo primero** |
| Aviso ROJO / ÁMBAR | **Importante / Para revisar** |
| Stock inicial | **Recuento inicial** |
| Consistencia, anclaje, autoauditoría, `id_capa` | **No se muestran** |

### B. Reglas

1. **Solo textos visibles:** contenido de etiquetas, `placeholder`, `title`, `aria-label`, textos que el JavaScript de la pantalla pinta (`textContent` o `innerHTML`), confirmaciones y toasts, y los mensajes del servidor que se pintan tal cual (`message`, `mensaje`, `aviso`, `texto`, títulos de bloques del parte y del cierre).
2. **No se toca:**
   - nombres de funciones, `api*`, rutas de pantalla (`'cuadre'`, `'importar'`…), ids y clases CSS, atributos `data-*`;
   - hojas y columnas;
   - estados y códigos internos (`DEUDA`, `PENDIENTE`, `MODIFICADO_EN_ERP`, `motivo_ajuste`…), `LOG_OPERACIONES` y los registros técnicos.
3. **Los códigos que hoy se enseñan tal cual** pasan por una única función de traducción:
   - servidor: `NombresLegibles.js`, ampliado con `ESTADOS_LEGIBLES` y una función `textoAlmacen(codigo)`;
   - cliente: su equivalente en `comun.html`, con **las mismas tablas** (una prueba compara que coinciden).
4. **El asistente «Pregúntale»:** su texto del sistema incluye la tabla de A y la orden de usar solo ese vocabulario con el usuario.
5. Frases cortas y en tono de almacén. Si una frase no se entiende al cambiar la palabra, se reescribe, pero no cambia lo que dice.
6. `docs/GUIA_USO.md` se actualiza con el mismo vocabulario.

## Aceptación

- **Prueba nueva** `test/t085_lenguaje_almacen.test.js`:
  1. Recorre todos los `src/ui/*.html` y extrae el texto visible (nodos de texto fuera de `<script>`/`<style>`, más `placeholder`/`title`/`aria-label`) y las cadenas que el JS pinta con `textContent`/`innerHTML`/`showToast`/`confirm`. Comprueba que no aparece ningún término prohibido de la columna izquierda de A, sin distinguir mayúsculas ni tildes: Importar, Importación, Vista previa, Previsualizar, Deuda, Pendientes, Capa, Movimientos, Reproceso, Reclasificación, Ajuste, Cuadre, Descuadre, FIFO, `MODIFICADO_EN_ERP`, `FALTA_EN_INFORME`, `DESAPARECIDO_EN_ERP`, `STOCK_INSUFICIENTE`, anclaje, autoauditoría.
  2. Con el entorno simulado (`test/helpers/mockSheets.js`), genera el parte de la noche, el resumen del cierre, el Inicio y la vista previa de una importación con un albarán modificado, una venta sin stock y una deuda. Comprueba que sus textos no contienen esos términos ni códigos en mayúsculas con guion bajo.
  3. `textoAlmacen(codigo)` del servidor y la del cliente dan lo mismo para todos los códigos.
  4. El texto del sistema del asistente contiene el vocabulario.
- **El comportamiento no cambia:** `node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos, y el número de pruebas es 799 + las nuevas.
- **En las pruebas existentes solo se cambia el texto esperado** cuando comprueban un texto visible. Ninguna aserción de lógica, stock o seguridad se toca. Cada prueba cambiada va en «Dudas» con su antes y después.
- **Ninguna `api*` nueva.**

## Archivos previstos

- `src/ui/*.html` (solo textos).
- `src/NombresLegibles.js`.
- Servicios que generan textos visibles: `ResumenNocheService.js`, `ParteService.js`, `InicioService.js`, `DescuadreService.js`, `CierreService.js`, `FiabilidadService.js`, `importacion/ImportacionService.js` y `Código.js`. **Solo cadenas de texto visibles; cada archivo tocado, en «Dudas».**
- `docs/GUIA_USO.md`.
- `test/t085_lenguaje_almacen.test.js`, más las pruebas existentes cuyo texto esperado cambie (en «Dudas»).
- `docs/tickets/T-085-lenguaje-almacen.md`: ya está en la carpeta; añádelo a la rama en el primer commit.

## Entrega

`logs/T-085/informe.md` con:
- resumen de 5 líneas;
- **tabla de pantallas tocadas** con 2 o 3 ejemplos de antes → después por pantalla;
- salida de las pruebas;
- `git status` y `git log --oneline -8`;
- **«Dudas»**: todo archivo de servidor tocado, toda prueba existente cambiada y toda frase reescrita en la que no estés seguro del sentido.

Commit y push de la rama. **No fusionar ni desplegar.**
