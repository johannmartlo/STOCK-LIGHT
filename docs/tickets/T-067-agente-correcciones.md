# T-067 — Agente de correcciones: lo que no cuadra se arregla hablando

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-067-agente-correcciones`, desde `main` (`dea8549`, con T-066)
Sensible: **alta**. El agente prepara cambios de **configuración** (recetas, equivalencias, seguimiento), y estos cambian cómo se calcula el stock hacia atrás. Solo se aplican cuando el responsable pulsa «Confirmar». Especificación: 07/12/2026, 20:45.

## Por qué
El proceso diario es subir entradas y salidas de Hispatec **sin depurar**. Lo que no cuadra casi siempre es **configuración**, no stock: un envase cruzado en Hispatec (Volley, Rosa Sabor I MM 40x30x8/x11, Cocktails de ensayo), un artículo que no se sigue (Odoriko, Japi, Yari), una equivalencia que falta (Primagusto Gemma = Extra). El 07/12 todo esto se arregló con funciones temporales en el editor. A partir de ahora lo arregla el responsable hablando con el asistente: **la IA propone, el servidor calcula y el responsable confirma**.

## Reglas que no se negocian (además de las de T-056a y T-056b)
- La IA **no calcula**. Toda cifra de la tarjeta (deudas que se saldan, cajas antes y después) sale de una **simulación del servidor**.
- Ninguna `preparar_*` escribe nada salvo su fila PREPARADA en `ORDENES_IA`. Se confirma por `apiConfirmarOrdenAgente(id_orden)`, con la huella y la caducidad de siempre (15 min).
- Recetas, equivalencias y seguimiento: **solo ADMIN** (como `apiGuardarReceta` y `apiDecidirSeguimiento`). Saldar deudas: ENCARGADO.
- Si la orden es ambigua (dos envases posibles, dos recetas vigentes, fecha sin decir), la herramienta devuelve `{ necesita, opciones }` y el agente pregunta. No elige él.
- Nunca se borra una receta: una corrección crea versión nueva con `desde` o desactiva la anterior, como hoy.

## A. Órdenes nuevas (`OrdenesAgente.js` + esquemas en `HerramientasAgente.js`)

| Herramienta | Prepara | Al confirmar ejecuta |
|---|---|---|
| `preparar_equivalencia(articulo, envase_origen, envase_destino, desde)` | receta EQUIVALENTE 1:1 del mismo artículo entre dos envases | `RecetasService.guardar` y después `conciliarDeudas({desde, simular:false})` |
| `preparar_receta(destino {articulo, envase}, origenes [{articulo, envase, cantidad}], desde, sustituye?)` | receta FIJO nueva; si `sustituye`, desactiva la anterior | `guardar` (+ `desactivar`) y después `conciliarDeudas({desde, simular:false})` |
| `preparar_no_seguir(articulo, envase?)` | que un artículo (o artículo + envase) deje de seguirse | `decidirSeguimiento(…, 'IGNORAR')` |
| `preparar_saldar_deudas(desde?)` | saldar las deudas que ya tienen origen | `conciliarDeudas({desde, simular:false})` |

- **Tarjeta** (la de T-056b, ampliada): `resumen` en castellano («Equivalencia · Volley: 60x40x11 = 40x30x11 · desde 03/12»), y `efecto` calculado con `conciliarDeudas({simular:true})` en un repositorio en memoria con la receta ya aplicada: deudas que se saldan, deudas que quedan y cajas antes y después de cada artículo afectado.
- **Huella:** recetas vigentes del destino + deudas abiertas afectadas + stock de los artículos de la tarjeta. Si cambia algo entre preparar y confirmar, la orden se rechaza con «los datos han cambiado, vuelve a pedírmelo».
- **Validaciones**: las de `Recetas.js` (modo, orígenes, EQUIVALENTE con un único origen, sin ciclos). `desde` no puede ser futura ni anterior a la fecha de corte. Artículo y envase deben existir en el catálogo; si el texto se parece a varios, `necesita` con las opciones.
- **Rehacer una confección ya deducida** queda **fuera**: para un caso suelto vale `preparar_anular` + `preparar_cambio`. Si al implementar ves que no basta, dilo en «Dudas».

## B. Revisión del día: propuestas automáticas
`revisarDia` añade tres tipos de hallazgo. **Los candidatos los detecta el servidor** con reglas fijas; la IA solo los explica y ofrece «¿Te lo preparo?».

| Tipo | Lo detecta el servidor cuando… | Propone |
|---|---|---|
| `ENVASE_CRUZADO` | hay deuda o venta sin stock de un artículo en un envase, y el **mismo artículo** tiene stock en otro envase sin receta entre ambos | `preparar_equivalencia` |
| `SIN_ENTRADAS` | un artículo seguido tiene ventas pero ninguna entrada ni stock en los últimos 30 días | `preparar_no_seguir` |
| `DEUDA_COMPENSABLE` | `conciliarDeudas({simular:true})` saldaría deudas abiertas | `preparar_saldar_deudas` |

- Cada hallazgo lleva los datos de prueba (albaranes, cajas, fechas) para que el responsable vea **por qué**.
- Un hallazgo rechazado («no, eso está bien») se guarda en `REVISIONES_IA` como descartado y **no vuelve a salir** para el mismo artículo y envase.

## C. Pantalla
- Las tarjetas nuevas usan el mismo bloque que las de T-056b, con una fila «Efecto»: «Salda 12 deudas · quedan 0» y la tabla corta de antes y después.
- En el bloque de revisión del Cierre, cada hallazgo de B lleva un botón **«Prepáralo»** que pide la orden al agente con los datos del hallazgo (sin escribir).

## Aceptación (`test/t067_agente_correcciones.test.js`, con el modelo simulado)
1. **Volley real, reducido:** entrada en 60x40x11, ventas en 40x30x11 que dejan deuda → la revisión da `ENVASE_CRUZADO` → `preparar_equivalencia` → la tarjeta dice cuántas deudas salda → al confirmar se saldan exactamente esas y `comprobarConsistencia()` es verdadero.
2. **Pepino:** `preparar_receta` con `sustituye` crea la receta FIJO ×2, desactiva la vieja y concilia desde la fecha indicada.
3. **Ambigüedad:** «pon el Rosa igual en los dos envases» con dos envases candidatos → `necesita` con opciones; no se guarda orden.
4. **Huella:** entre preparar y confirmar entra una venta que cambia las deudas → la confirmación falla, no escribe nada, la orden queda en ERROR.
5. **Rol:** un ENCARGADO no puede preparar ni confirmar recetas, equivalencias ni seguimiento; sí `preparar_saldar_deudas`. Un COMERCIAL no ve tarjetas.
6. **Sin entradas:** un artículo con ventas y sin entradas en 30 días sale como `SIN_ENTRADAS`; tras confirmar `preparar_no_seguir`, la siguiente importación lo cuenta como no seguido.
7. **Descartado:** un hallazgo rechazado no vuelve a salir en la revisión siguiente.
8. **Simulación = realidad:** en 25 semillas aleatorias, el `efecto` de la tarjeta coincide con lo que pasa al confirmar (deudas saldadas y stock por artículo).
9. **Seguridad:** todas las API nuevas o cambiadas, sin sesión → «Acceso no autorizado».
10. Las pruebas anteriores siguen pasando sin tocarlas (salvo añadir casos).

## Archivos previstos
- **Nuevos:** `test/t067_agente_correcciones.test.js`.
- **Existentes:**
  - `src/agente/OrdenesAgente.js`: las cuatro `preparar_*` nuevas y sus ramas en `confirmarOrden`;
  - `src/agente/HerramientasAgente.js`: esquemas y despacho;
  - `src/agente/AgenteNucleo.js`: el prompt (cuándo proponer cada orden; nunca dar cifras que no vengan de una herramienta) y el filtro por rol;
  - `src/agente/AgenteService.js`: los tres hallazgos de `revisarDia` y el descarte;
  - `src/ui/comun.html` (fila «Efecto») y `src/ui/cierre.html` (botón «Prepáralo»);
  - `docs/API_PUBLICA.md` y `docs/GUIA_USO.md` (cómo se corrige hablando, con el ejemplo del Volley).
- **Solo lectura**: `Recetas.js`, `RecetasService`, `SeguimientoService`, `MotorConciliacion.js`. Si necesitas cambiarlos (por ejemplo, para simular sobre un repositorio en memoria), dilo en «Dudas» antes de hacerlo.
- **No toques** `MovementService`, `InventoryEngine`, `CierreService` ni la caché de T-066 (las escrituras nuevas pasan por `_adjuntarRespuestaEscritura_`, como el resto).
- **Informe y pruebas:** `logs/T-067/*`.

Si al terminar `main` ha avanzado, rebasa, resuelve conflictos y repite las pruebas.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-067/informe.md` y sigue por donde ibas.

`logs/T-067/informe.md` lleva:
- un resumen de 5 líneas;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-067-agente-correcciones`. No fusiones ni despliegues.

## Fuera de este ticket (T-068)
Confecciones hechas por adelantado (el agente propone «¿hiciste ayer X cajas de Pepino EPS?») y el recuento semanal de 3-4 variedades elegidas por el servidor.
