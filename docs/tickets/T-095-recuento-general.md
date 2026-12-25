# T-095 — Recuento general: empezar de lo contado

**Estado:** redactado el 25/12/2026. Se lanza **cuando T-094 esté fusionado** y antes de T-090.
**Rama:** `ticket/T-095-recuento-general` desde `main` = el hash que quede tras fusionar T-094. Referencias de línea tomadas en `2a6361b`: busca por el nombre de la función.
**Sensible:** **SÍ, mueve stock.** Verificación completa.

## Por qué

El responsable, el 25/12: «¿Cómo hacemos para ajustar las existencias cada X días con recuentos? Por ejemplo, como ahora, que han pasado días que no se ha actualizado. ¿Qué se te ocurre para hacer un "reset" con las existencias reales?»

La app lleva más de una semana sin datos. El «Contar» actual no lo arregla:
1. **Cuenta por artículo, no por partida.** Lo que falta sale de la partida más antigua, y lo que sobra entra con fecha de hoy y sin agricultor. Las hojas de carga necesitan agricultor y día de entrada.
2. **Solo enseña** lo que tiene stock o movimiento en 7 días (`CUADRE_DIAS_RECIENTES_`) y no deja añadir nada: lo que entró sin pasar no se puede contar.
3. **No ajusta al confirmar:** la pantalla manda `diferir_ajustes: true` y deja cada diferencia para revisar.
4. **Lo viejo sigue vivo:** una deuda de antes se cobraría de la siguiente entrada, y un albarán antiguo volvería a restar.

## Lo que ya existe (no lo rehagas)

- `src/Libro.js`, `aplicarMovimiento` (~l.260): hace falta todo lo que ya hay y **nada más**: `AJUSTE −` con `id_capa_objetivo` (caso 5), `AJUSTE +` con `id_capa_objetivo` (caso 2) y `AJUSTE +` sin él, que crea partida con `fecha_capa = fecha_negocio` y `proveedor = entidad_nombre` (caso 1).
- `src/MovementService.js`: `_acquireLock`, `_cargarEstado`, `_aplicar` y `_persistir`. `registrarAjuste` (~l.1312) guarda de uno en uno: **no lo llames en bucle**, el recuento podría quedarse a medias.
- `src/CuadreService.js`: `obtenerCuadre` (familias, orden y color) y las hojas `CUADRES` y `CUADRE_LINEAS`, que lee `FiabilidadService`.
- `src/Config.js`: `getFechaCorteImportacionConfig_` y `setFechaCorteImportacionConfig_`. `ImportacionService` ya deja fuera los documentos con fecha igual o anterior (`ANTERIOR_AL_CORTE`).
- `src/Recetas.js`: `descartarConfeccion` (~l.985), el modelo para cerrar una deuda sin mover stock.
- `src/BackupService.js`: `crearCopiaSeguridad_`. `StockInicialService` ya la usa antes de escribir.
- `AGRICULTORES` (T-089) y `apiListarCombinacionesCatalogo`.
- `src/ui/cuadre.html`: pantalla «Contar».

## Antes de empezar: dos retoques de T-094 (primer commit, aparte)
1. **La prueba 8 de `test/t094_inicio_movil.test.js` compara `estilos.html` con `git show main:`** (~l.451). Falla si el `main` local está atrasado y fallará en cuanto otro ticket, como este, cambie estilos fuera de ese bloque. Cámbiala para que compruebe lo que importa sin mirar git: los selectores nuevos de T-094 solo aparecen dentro de `max-width: 760px`.
2. **La fecha sale cortada en el móvil** («Hoy, viernes 25 de …»). A 760 px o menos: «Hoy, viernes 25», y debajo solo «Datos de las 14:20». Entero a 320 px. El ordenador, igual que ahora.

## Qué hay que hacer

### A. Dos maneras de contar, una sola pantalla
«Contar» abre con dos botones:
- **Todo el almacén**: es el «reset». Solo ADMIN puede aplicarlo; ENCARGADO puede contar y dejarlo listo.
- **Una variedad**: para contar 2 o 3 al día. La aplica ENCARGADO.

La cuenta por artículo de antes deja de abrirse desde la pantalla. Sus API y sus pruebas se quedan.

### B. Contar
1. Por variedad, en el orden de Inicio. **Dentro, por partida, no por artículo:** una fila por agricultor y día («Finca Norte · entró el 14/12») y, dentro, sus calibres y cajas con su casilla. Una entrada suele traer varios calibres: así agricultor y día se leen una vez. **Sin límite de partidas.**
   - Móvil: una tarjeta por partida, con una casilla por calibre. Ordenador: tabla, con una columna por calibre y caja.
   - Si varias partidas internas comparten artículo, caja, agricultor y día, es **una sola casilla**.
2. **La cifra de la app no se enseña hasta escribir la contada.** Si se ve antes, se copia. Al escribirla aparece «La app dice 60 · faltan 12».
3. **Vacío no es cero.** Fila vacía = sin contar. Junto a cada fila, un botón «No queda». Al acabar la variedad: «3 partidas sin número. ¿No queda ninguna?», con **Volver** y **No quedan**.
4. **Añadir partida:** artículo y caja (lista con buscador: catálogo, `MOVIMIENTOS` y `HOJAS_CASILLAS` si existe), agricultor (de `AGRICULTORES` y de los proveedores de `CAPAS_FIFO`, nunca texto libre), día de entrada (no futuro) y cajas. Si ya existe esa partida, se escribe en su fila, no se crea otra.
5. **«No sé de qué partida es»**, por artículo: se escribe solo el total. Si hay menos que en la app, se quita de las más antiguas. Si hay más, el sobrante entra con el día del recuento y agricultor `SIN SABER`.
6. **Diferencia grande** (más de 5 cajas y más del 10 % del artículo): «Cuéntala otra vez», con **La he vuelto a contar**. Avisa, no bloquea.
7. **Se guarda solo** al pasar de variedad, en el servidor (`BORRADOR`). Se puede cerrar el móvil y seguir otro día, y dos personas pueden contar variedades distintas a la vez. Si dos guardan la misma, la segunda ve «Ana ya la contó a las 17:10» y elige. Solo hay un recuento general abierto.
8. Botón **Imprimir hoja**: tabla por variedad, una fila por partida y una columna por calibre y caja. Salen las partidas que la app conoce, sin su cifra, y al menos 8 filas vacías. Arriba, «Contado» y «No queda nada».
9. **La cámara muchas veces está abarrotada** (responsable, 25/12) y no se llega a todo. En «Una variedad», cada partida tiene también **«No llego»**: se queda con la cifra de la app, no crea movimiento y no cuenta como contada en F. En «Todo el almacén» no se ofrece: tras días sin datos, la cifra de la app no vale.
10. **«Se están acabando»:** lista corta al abrir «Contar», con las partidas a las que les quedan 10 cajas o menos (y más de 0), la más antigua primero, 8 como mucho. Se responde ahí mismo: «Sí, quedan 6», «Quedan…» o «No queda». Son las fáciles de contar aunque la cámara esté llena. Se aplica como un recuento de variedad, solo sobre esa partida: `estaCubiertoPorRecuento_` mira la partida, no el artículo entero.

### C. Hasta cuándo cuenta (solo «Todo el almacén»)
1. Antes de aplicar se pregunta: «¿Cuándo has contado?»
   - **Al acabar el día DD/MM** → corte = ese día.
   - **Antes de empezar el día DD/MM** → corte = el día anterior.
2. Se explica: «Todo lo del DD/MM o antes ya está dentro de lo contado. No volverá a sumar ni a restar.»
3. El corte nunca va hacia atrás. Si ya hay uno posterior, no se aplica y se explica.
4. **Salidas posteriores al corte que ya están restadas** (hay clientes que se pasan con fecha de reparto): se enseñan. «El albarán 9001 es del 28/12 y ya está restado. Si sus 50 cajas siguen en la cámara, no las cuentes.» Hay que marcar «Visto». Lo mismo con entradas posteriores ya sumadas.
5. En «Una variedad» no cambia el corte.

### D. Ver antes de aplicar
`apiPrevisualizarRecuento(idRecuento, opciones)` no escribe nada. Devuelve:
1. Por variedad: app, contado y diferencia. Al abrirla, las partidas que cambian.
2. Totales: «La app dice 1.200. Has contado 1.310.» y también lo que falta y lo que sobra **por separado**: +100 y −100 no es «sin diferencias».
3. Lo que se cierra: deudas, avisos y albaranes cambiados.
4. Variedades sin contar. **Con «Todo el almacén» no se aplica si falta alguna.**
5. `huella_previa` de lo contado y del stock usado. Si algo cambia antes de confirmar: `RECUENTO_CAMBIADO`, sin escribir nada.

### E. Aplicar
`apiAplicarRecuento(idRecuento, huellaPrevia, corte)`:
1. «Todo el almacén»: `crearCopiaSeguridad_` antes. Si la copia falla, no se aplica.
2. Todo en un lock, en memoria y con **un solo `_persistir`**. Por cada partida, **solo la diferencia**:
   - de menos: `AJUSTE −` dirigido a esa partida;
   - de más: `AJUSTE +` dirigido a esa partida;
   - no estaba: `AJUSTE +` nuevo, con `fecha_negocio` = día de entrada, `entidad_nombre` = agricultor y `partida` vacía;
   - igual: nada. Una partida bien contada conserva su historia entera.
   - Si una fila junta varias partidas: se quita de la más antigua y se añade a la más nueva.
3. Todos llevan motivo `RECUENTO`, `id_documento_ref` = `RECUENTO:<id>`, el usuario de la sesión y la nota del día del recuento.
4. **Se cierra lo viejo sin mover stock**, con la nota «Cubierto por el recuento del DD/MM»:
   - general: deudas de `CONFECCIONES_PENDIENTES`, `PENDIENTES` y versiones de albarán abiertas con fecha igual o anterior al corte;
   - una variedad: solo las deudas de sus artículos.
   - Lo posterior al corte sigue abierto. **No se llama a `saldarDeudas_`.**
5. General: guarda el corte con `setFechaCorteImportacionConfig_`, lo último de todo.
6. **Si se corta a medias:** el estado pasa de `BORRADOR` a `APLICANDO` y a `APLICADO`. Al repetir, si ya hay movimientos con esa referencia, no se crean otra vez: se rehace lo derivado y se terminan los pasos 4 y 5. Con `APLICANDO`, Inicio avisa: «El recuento está a medias. Terminar.» y no se puede importar ni guardar otro movimiento.
7. Usa `_adjuntarRespuestaEscritura_`.

### F. Lo anterior a un recuento no se toca
Después de contar, deshacer algo de antes metería cajas que ya se contaron.
1. Función pura `estaCubiertoPorRecuento_(movimiento, recuentos)`: verdadera si ese artículo y caja se contaron **después** de ese movimiento. Cuenta también cuando no hubo diferencia, por eso se mira `RECUENTOS`, no `MOVIMIENTOS`.
2. La usan `apiAnularEntrada`, `apiAnularSalida`, `apiCorregirEntrada`, `apiCorregirSalida`, `apiAnularAjuste`, `apiAnularReproceso`, `apiAplicarVersion`, `apiAnularEntradaDesaparecida`, `apiReintentarPendientes`, `apiResolverConfeccion` y `apiDeshacerDescuadre`. Respuesta: `CUBIERTO_POR_RECUENTO`, «Rosa se contó el 26/12. Esto es de antes y ya está dentro de lo contado. Si la cifra está mal, cuéntala otra vez.»
3. Sin excepción para el ADMIN. Mira si hay otra vía que deshaga movimientos y dilo en «Dudas».

### G. Deshacer un recuento
1. `apiDeshacerRecuento(idRecuento, motivo)`, ADMIN. Solo el último, y solo si después no se ha movido ninguno de sus artículos. Si se ha movido: «Ya ha habido movimientos. Cuenta otra vez.»
2. Movimientos contrarios, partida a partida, en un solo `_persistir`. Reabre lo que cerró y devuelve el corte anterior. El stock y las partidas quedan como estaban.

### H. Lo que se guarda
1. `RECUENTOS`: `id_recuento`, `tipo` (GENERAL/VARIEDAD), `estado`, `fecha`, `corte`, `corte_anterior`, `creado_por`, `aplicado_por`, `fecha_hora`, `cajas_app`, `cajas_contadas`, `cajas_faltan`, `cajas_sobran`, `cerrados` (JSON con los id que cerró).
2. `RECUENTO_LINEAS`: `id_linea`, `id_recuento`, `variedad`, `articulo`, `envase`, `agricultor`, `fecha_entrada`, `cajas_app`, `cajas_contadas` (vacío = sin contar), `solo_total`, `contado_por`, `fecha_hora`.
3. **Fechas como texto** (`'@'` antes de `setValues`) y normalizadas al leer. Usa el doble de hoja que convierte fechas, hecho en la ronda 1 de T-089.
4. Al aplicar, añade también `CUADRES` y `CUADRE_LINEAS` por artículo, para que Fiabilidad siga midiendo. Las líneas nacen con `estado_revision` cerrado: **no** van a «Revisar diferencias».
5. **La semana que falta no puede contar como una mala noche:** si en el general hay días sin datos antes del corte, el recuento es «punto de partida» y no entra en la racha.
6. `RECUENTOS` y `RECUENTO_LINEAS` no se exportan con la configuración.

### I. Lista de recuentos
En «Contar», debajo de los botones: «26/12 · Todo · app 1.200, contado 1.310 · faltaban 40, sobraban 150 · Ana». Al tocar, las diferencias por variedad. En Inicio no hay aviso por no haber hecho el recuento completo: no siempre se puede. En «Contar», cada variedad dice cuándo se contó por última vez.

## Aceptación

`test/t095_recuento_general.test.js`, con datos inventados:
1. **El resultado es lo contado:** tras aplicar, las partidas con cajas son exactamente las contadas (artículo, caja, agricultor, día y cajas), ni una más ni una menos.
2. Partida igual: ningún movimiento y misma historia. De menos, de más, nueva, agotada que reaparece, y varias en una fila.
3. Vacío no es cero; «No queda» sí. General con una variedad sin contar: no se aplica.
4. Solo el total: de menos y de más. «No llego»: la partida no cambia y lo anterior a ella se puede seguir corrigiendo. «Se están acabando»: las tres respuestas, sin tocar otras partidas del mismo artículo.
5. **Corte:** importar después albaranes de antes no cambia nada; los de después sí suman y restan; las dos respuestas de C.1; salida posterior ya restada.
6. **Deuda vieja:** con una deuda abierta, recuento y entrada nueva, la entrada suma entera. Con una deuda posterior al corte, se salda.
7. **Cubierto por recuento:** cada API de F.2, antes y después; también en un artículo contado sin diferencia.
8. **Una variedad** no cambia las demás, ni el corte, ni sus deudas.
9. **Corte a medias:** fallo simulado en cada escritura y repetición. Doble pulsación. Dos personas.
10. **Deshacer:** stock, partidas, deudas y corte idénticos a antes. Con movimientos después, no deja.
11. Fechas con el doble de hoja que convierte como Sheets.
12. Permisos: sin sesión, CONSULTA, ENCARGADO aplicando el general y ENCARGADO deshaciendo.
13. **Al azar:** 300 secuencias de entradas, ventas, recuentos de los dos tipos, deshacer e importar documentos viejos. Tras cada paso, `comprobarConsistencia().consistente === true`, `CONSUMOS_FIFO` por partida igual a `cajas_consumidas` y stock igual a un cálculo aparte. `rebuildStock()` da lo mismo.

Generales:
- `node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos. Ninguna prueba existente se debilita.
- Capturas en `logs/T-095/` a 360 px y 1280 px: elegir, contar una variedad, añadir partida, ver antes de aplicar y lista.
- 48 px, sin desplazamiento horizontal a 360 px, vocabulario de T-085, textos con `textContent`.

## Archivos previstos

- Nuevos: `src/RecuentoNucleo.js` (funciones puras), `src/RecuentoService.js`, `src/ui/recuento.html`, `test/t095_recuento_general.test.js`.
- Cambian: `src/Repository.js`, `src/ConfiguracionService.js`, `src/Código.js`, `src/Seguridad.js`, `src/InicioService.js`, `src/FiabilidadService.js`, `src/ui/cuadre.html`, `src/ui/app.html`, `src/ui/estilos.html`, `docs/API_PUBLICA.md`, `docs/GUIA_USO.md`, `DATA_MODEL.md`.
- `docs/tickets/T-095-recuento-general.md`: ya está en la carpeta; añádelo en el primer commit.

**No toques** `Libro.js`, `MovementService.js`, `InventoryEngine.js`, `MotorConciliacion.js` ni `importacion/`. Si crees que hace falta, para y pregunta.

## Entrega

`logs/T-095/informe.md` con resumen de 5 líneas, salida de las pruebas, `git status`, `git log --oneline -8` y **«Dudas»**. Commit y push de la rama. **No fusionar ni desplegar.**
