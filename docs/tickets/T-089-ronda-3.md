# T-089 — Ronda de corrección 3 (dos puntos)

**Rama:** `ticket/T-089-claude-lee-la-hoja`, HEAD `b79b851`. Las rondas 1 y 2 están verificadas: no las rehagas.

## 1. Una hoja perfecta no se puede guardar (grave)
`leerArchivos` y `leerImageData` llaman a `renderHojaEnRevision` con `estado.ocupado = true`. `actualizarBotonGuardar` apaga «Guardar hoja» por eso, y el `.finally` pone `ocupado = false` y llama a `setBotonesActivos(true)`, que no toca `btnLhGuardarHoja`. Si no hay dudas, nadie vuelve a encenderlo: el botón dice «Guardar hoja» y no se puede pulsar hasta que se edita algo. Lo mismo con la IA apagada (`sin_ia`).

Arreglo: al dejar de estar ocupado, por éxito o por error, llama a `actualizarBotonGuardar(estado.hojaActual)` si hay hoja en revisión. Mientras se está leyendo o guardando, sigue apagado.

## 2. Báscula no vista en la hoja de carga
En CARGA, «BÁSCULA KG (acumulada)» solo sale si el lector vio tinta. Enséñala siempre, con su id `f<fila>c<col>`, como las cajas en la ronda 2, para poder escribirla. Lo mismo en las filas añadidas a mano.

## Pruebas
En `test/t089_claude_lee_hoja.test.js`, entrando por `leerArchivos` y por `leerImageData` (no por `renderHojaEnRevision`), y **mirando `disabled` del botón antes de guardar**:
- hoja sin dudas: encendido nada más leerla;
- hoja con dudas: apagado, y encendido al revisar la última;
- `sin_ia`: encendido;
- varias hojas: encendido también en la segunda, tras guardar la primera;
- guardado con avisos o con error: vuelve a encenderse;
- báscula sin ver: se escribe y se guarda.

Demuestra que la primera y la última fallan en `b79b851` y pasan ahora.

## Entrega
`node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos. Añade «Ronda 3» a `logs/T-089/informe.md`, con «Dudas». Añade este archivo a la rama. Commit y push. **No fusiones ni hagas `clasp push`.**
