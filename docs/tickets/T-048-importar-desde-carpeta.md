# T-048 — Importar en un solo paso (sustituye a «importación desde carpeta de Drive», descartada)

**Agente:** Codex (carpeta A, sustituye a Antigravity) · **Rama:** `ticket/T-048-importar-un-paso`, desde `main` **después de fusionar T-047** (`226b7aa`)
Sensible: **SÍ** (confirma importaciones). Especificación: 29/11/2026, revisada 21:25 (la versión «carpeta de Drive» queda descartada entera: **nada automático, nada de Drive, nada de disparadores**). Rúbrica: A3, A5, B6, B8.

## Por qué
- El responsable **no quiere instalar nada en el servidor de Hispatec** (descartada la carpeta de Drive). Exportará los informes y los pasará él a la app, **varias veces al día** para que el stock esté al día cuando los comerciales consultan (ver `analisis/MAPA_DEL_DIA.md`).
- Por eso cada importación tiene que costar lo mínimo: **arrastrar los archivos y un clic**. La confirmación sigue siendo **manual** (el botón «Importar todo»).
- Deuda conocida: con recepciones y ventas en la misma importación, la vista previa de ventas no tiene en cuenta las recepciones nuevas y puede anunciar faltas de stock que no existirán.

## Lo que ya está en main y hay que respetar
- T-046: la vista previa de ventas dice «Confeccionado para pedidos: …» (artículos bajo pedido). La vista previa del lote lo enseña.
- T-049: la vista previa dice «N albaranes con fecha de entrega: se apuntan el día anterior» (`CLIENTES_FECHA_ENTREGA`). La vista previa del lote lo enseña.
- No se cambia la lógica de importación: el lote solo encadena lo que ya hace `ImportacionService`.

## Reglas
1. **Lo primero:** revisa cómo funciona hoy `src/ui/importar.html` con dos archivos y descríbelo en el informe (qué pasos y clics hay ahora).
2. **Soltar varios archivos a la vez** (arrastrar o elegir): 1, 2 o más CSV. Cada uno se identifica por su cabecera (RECEPCIONES, VENTAS, stock inicial…), no por el nombre. Un archivo que no se reconoce se muestra con su motivo y no impide el resto.
3. **Vista previa conjunta** (API nueva `apiPrevisualizarLote(textos[])`, ENCARGADO, solo lectura):
   - orden: **todas las recepciones primero, después las ventas**; dentro de cada tipo, en el orden en que se soltaron;
   - la simulación de las ventas **parte del stock con las recepciones del lote ya aplicadas** (mismo estado simulado encadenado);
   - un resumen único: documentos nuevos y ya importados por tipo, cajas que entran y salen, pendientes que quedarán, albaranes cambiados en Hispatec, confeccionado para pedidos, albaranes con fecha de entrega, avisos;
   - devuelve un `hash_lote` que cubre todos los textos en su orden.
4. **«Importar todo»** (API `apiConfirmarLote(textos[], hash_lote)`, ESCRITURA, ENCARGADO):
   - confirma los archivos en el mismo orden con `ImportacionService.confirmar` (sin cambiar ese servicio);
   - si el `hash_lote` no coincide (algo cambió desde la vista previa), no escribe nada y pide repetir la vista previa;
   - si un archivo falla, los ya confirmados quedan (cada uno es atómico, como hoy) y se informa claramente de cuál falló y qué quedó importado;
   - usa el mismo bloqueo de importación que hoy.
5. **Pantalla Importar:**
   - zona para soltar grande, con el texto «Suelta aquí las recepciones y las ventas (puedes soltar las dos a la vez)»;
   - tras soltar: lista de archivos detectados (tipo, fechas, documentos nuevos) y el resumen conjunto;
   - botón principal **«Importar todo»**; si no hay nada nuevo, el botón dice «Nada nuevo que importar» y está desactivado;
   - al terminar: resumen de lo importado con enlace a Pendientes si quedó algo, y la pantalla queda lista para soltar de nuevo.
6. **Inicio:** junto al sello de hora, «Última importación a las HH:MM» (de IMPORTACIONES); si la última es de otro día, en ámbar.
7. La importación de un solo archivo sigue funcionando igual (mismas API de hoy, sin romper nada).

## Aceptación
1. **Prueba nueva:** lote [ventas, recepciones] (ventas soltadas primero) donde una venta solo tiene stock gracias a una recepción del mismo lote → la vista previa **no** la anuncia como pendiente; al confirmar, queda aplicada.
2. **Prueba nueva:** el mismo resultado de stock confirmando el lote que confirmando los dos archivos por separado (recepciones y luego ventas).
3. **Prueba nueva:** repetir el mismo lote → «Nada nuevo», stock igual.
4. **Prueba nueva:** `hash_lote` distinto → no escribe nada.
5. **Prueba nueva:** un archivo no reconocido en el lote → se informa y el resto se importa.
6. **Prueba nueva:** sin sesión → «Acceso no autorizado»; rol CONSULTA → sin permiso.
7. **Prueba nueva:** un lote con una venta de un artículo bajo pedido y una venta de un cliente con fecha de entrega → la vista previa del lote enseña las dos cosas, igual que la vista previa de un solo archivo.
8. **Invariantes (30 semillas):** trocear un día inventado en varios CSV y soltarlos en lotes de distinto orden y tamaño da el mismo stock que importarlo de una vez; consistencia del libro.
9. Apps Script: nada de campos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos, salida en `logs/T-048/tests.txt`.

## Archivos previstos
`src/importacion/ImportacionLoteService.js` (nuevo; usa `ImportacionService` sin cambiarlo), `src/Código.js`, `src/Seguridad.js` (permisos de las API nuevas), `src/ui/importar.html`, `src/ui/app.html`, `src/InicioService.js` (solo «Última importación»), `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`, `test/t048_importar_lote.test.js` (nuevo), `docs/tickets/T-048-importar-desde-carpeta.md`, `logs/T-048/*`.

**No cambies** `ImportacionService`, el motor ni el cuadre. **Nada de Drive ni de disparadores. Nada de datos reales.**

## Entrega
`logs/T-048/informe.md`: cómo era la importación antes (punto 1), resumen de 5 líneas, `git status`, `git log --oneline -5` y **«Dudas»** con TODO cambio no pedido.
