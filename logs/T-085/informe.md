# Informe T-085 — Toda la app en lenguaje de almacén

- Rama: `ticket/T-085-lenguaje-almacen` (partida de `main = c5427c2`)
- Commit código y pruebas: `927033f` (`T-085: toda la app en lenguaje de almacen`) + commit de este informe en `logs/T-085/`
- Pruebas: `node test/run_all.js` → **84 suites / 803 pruebas, 0 fallos** (`logs/T-085/tests.txt`); `node test/run_all_fechas.js` → **0 fallos** (`logs/T-085/tests_fechas.txt`)
- Aceptación: **4/4 puntos cumplidos** (`test/t085_lenguaje_almacen.test.js` 4/4 + regresión completa)
- Dudas: listadas al final (8 archivos de servidor tocados, `src/Index.html`, 19 archivos de prueba con sus cambios antes→después y traducciones complementarias).

---

## Pantallas modificadas y ejemplos antes → después

*(Nota: `buscar.html`, `cambiar.html` y `estilos.html` se auditaron y ya no contenían textos visibles con vocabulario técnico, por lo que no necesitaron cambios.)*

| Archivo / pantalla | Ejemplos concretos (antes → después) |
| --- | --- |
| `src/Index.html` | `Movimientos` → `Historial` · `Importar` → `Pasar informes` · `Pendientes` → `Por decidir` · `Ajustes` / `Cargar stock inicial` / `Cuadre` / `Descuadres` → `Configuración` / `Cargar recuento inicial` / `Contar` / `Diferencias` |
| `src/ui/comun.html` | `Ver en Movimientos →` → `Ver en Historial →` · `Pendiente de confirmación` → `Por confirmar` · `Salda N deuda(s) · quedan Q` → `Cubre N venta(s) sin stock apuntado · quedan Q` |
| `src/ui/existencias.html` | `Cargar stock inicial` → `Cargar recuento inicial` · `Importar CSV` → `Pasar informes` · `Pendiente` → `Por decidir` |
| `src/ui/importar.html` | `Importar` → `Pasar los informes` · `Importar todo` → `Pasar todo` · `Previsualizar stock inicial` → `Revisar antes de pasar` · `Confirmar stock inicial` → `Confirmar recuento inicial` |
| `src/ui/pendientes.html` | `Pendientes` → `Por decidir` · `Ventas sin stock` → `Vendido sin stock apuntado` · `Calculando la vista previa de la versión nueva…` → `Revisando los cambios antes de aplicar la versión nueva…` |
| `src/ui/movimientos.html` | `Movimientos` → `Historial` · `Pendiente de origen` → `¿De dónde salió?` · `Deuda saldada` → `Cubierto con entrada posterior` · `Anular el ajuste` → `Anular la corrección` |
| `src/ui/cuadre.html` | `Cuadre` → `Contar` · `Cuadra · siguiente familia` → `Bien · siguiente familia` · `Ver movimientos` → `Ver historial` · `Revisar descuadres` → `Revisar diferencias` |
| `src/ui/descuadres.html` | `Revisar descuadres` → `Revisar diferencias` · `Sin descuadres pendientes` → `Sin diferencias por revisar` · `FIFO (más vieja primero)` → `Lo más antiguo primero` |
| `src/ui/cierre.html` | `Abrir Importar` → `Pasar los informes` · `Con deuda` / `Saldadas` → `Sin stock apuntado` / `Cubiertas` · `Autoauditoría: todo en orden` → `Comprobación del día: todo en orden` |
| `src/ui/parte.html` | `Pendientes: ...` → `Por decidir: ...` · `Importado hasta: C ... · V ...` → `Informes pasados hasta: C ... · V ...` · `documento modificado en ERP` → `albarán cambiado en Hispatec` |
| `src/ui/partida.html` | `Fecha FIFO` → `Fecha (lo más antiguo primero)` |
| `src/ui/ficha.html` | `Últimos movimientos` → `Último historial` · `Ajustes` → `Correcciones` · `Todavía no hay movimientos.` → `Todavía no hay historial.` |
| `src/ui/fiabilidad.html` | `Todavía no hay cuadres` → `Todavía no hay días contados` · `Pendientes` → `Por decidir` · `Error de carga` → `Error al apuntar` |
| `src/ui/destrio-ajuste.html` | `Artículo y envase (consumo FIFO)` → `Artículo y envase (lo más antiguo primero)` · `Ajuste de stock` → `Corrección de stock` · `Confirmar ajuste` → `Confirmar corrección` |
| `src/ui/app.html` | `Última importación:` → `Último informe pasado:` · `Error en la autoauditoría` → `Aviso importante` · `sin importar` → `sin pasar` · `Ayer: ... ajustes` → `Ayer: ... correcciones` |

---

## Salida de pruebas

- `node test/run_all.js` (guardado en `logs/T-085/tests.txt`):
  - `Suites ejecutadas: 84`
  - `Suites superadas: 84`
  - `Suites fallidas: 0`
  - `Pruebas superadas: 803` (`799` existentes + `4` en `t085_lenguaje_almacen.test.js`)
  - `Tiempo total: 63.06s`
  - `RESULTADO FINAL: TODO EN VERDE (0 fallos)`
- `node test/run_all_fechas.js` (guardado en `logs/T-085/tests_fechas.txt`):
  - `+1d`, `+7d`, `+30d`: `84/84` suites (`803/803` pruebas) en verde, `RESULTADO T-074 FECHAS (+1d, +7d, +30d): TODO EN VERDE (0 fallos)`.

---

## Estado de Git

- Branch actual: `ticket/T-085-lenguaje-almacen`
- Historial reciente antes del commit del informe:
  - `927033f T-085: toda la app en lenguaje de almacen`
  - `acd772e T-085: ticket`
  - `c5427c2 T-084: informe`
  - `2583fa3 T-084: version de albaran sin duplicar confeccion`
  - `53d4747 T-084: ticket`
  - `a822a4c T-079: correccion 1 salidas por consumo en A7_ENTRA_SIN_SALIR`
- Archivos modificados ajenos a T-085 (previos en el directorio de trabajo, **no se añaden al commit**): `logs/T-077/informe.md`, `logs/T-079/informe.md`, capturas `docs/tickets/T-069-ref-*.png`, tickets `T-081`..`T-086`, y `fusion.md` / `despliegue.md` de tickets anteriores.

---

## Dudas

### 1. Archivos de servidor tocados (8 archivos, solo cadenas visibles)
1. `src/NombresLegibles.js`: ampliado `MOTIVOS_LEGIBLES` y añadidos `ESTADOS_LEGIBLES` y `textoAlmacen_` (con export `textoAlmacen` / `textoAlmacen_` / `ESTADOS_LEGIBLES`). Se mantuvieron `CONFECCION: 'Confeccionado para pedido'` y `A_CONFECCION: 'Granel a confección'` porque no usan términos prohibidos y los comprueba `t046`.
2. `src/agente/AgenteNucleo.js`: añadida la tabla completa del vocabulario de almacén y la regla 12 en `PROMPT_SISTEMA_` (conservando las referencias internas necesarias para `t056a`/`t056c`), actualizada la etiqueta de fuente `movimientos:` a `Historial · <valor>`, y actualizado el estilo del `PROMPT_REVISION_` para redactar hallazgos sin jerga interna.
3. `src/ParteService.js`: actualizados `_textoPendientesParte_` (`Por decidir: ...`, `ventas sin stock apuntado`, `productos sin ficha`, `albaranes cambiados en Hispatec`, `documentos por decidir`) y `_textoImportadoParte_` (`Informes pasados hasta: C ... · V ...`).
4. `src/CierreService.js`: actualizados los textos de `CIERRE_PASOS_[0]` (`Pasar los informes de entradas y salidas`), subtítulos (`Pasar recepciones`, `Pasar ventas`), `detalle` y `motivo` (`pasado/pasados`, `Informes pasados hoy`, `Falta pasar ...`, `Falta revisar el resumen de la noche`).
5. `src/InicioService.js`: actualizados `_formatearOrigenPartidaInicio_` (`Cuadre del dd/mm` → `Contar del dd/mm`) y `resumenHoy.texto` (`cambios y cuadre` → `cambios y contar`; `Hoy sin movimientos` → `Hoy sin actividad`).
6. `src/FiabilidadService.js`: actualizados `ERROR_CARGA` (`Error de carga` → `Error al apuntar`), `RECUENTO_ANTERIOR` (`El recuento anterior estaba mal` → `Al contar antes estaba mal`) y textos de la condición 3 (`Pendientes antiguos` → `Cosas antiguas por decidir`, `pendientes` → `avisos por decidir`).
7. `src/importacion/ImportacionService.js`: actualizados mensajes de error de fuente (`se importan` → `se pasan`) y avisos de posible doble resta en ventas tras conteo previo (`hay un recuento` → `ya se contó`).
8. `src/Código.js`: actualizado `res.mensaje_confirmacion` (`Queda pendiente de la recepción; se salda sola cuando la importes` → `Queda en espera de la entrada; se cubre sola cuando pases la recepción`).

### 2. Archivos fuera de la lista explícita del ticket o detalles no literales en la tabla A
- `src/Index.html`: no aparecía listado por nombre junto a `src/ui/*.html` en «Archivos previstos», pero contiene las barras de navegación de ordenador y móvil («Movimientos», «Importar», «Pendientes», «Ajustes», «Cuadre», «Descuadres», «Stock inicial»). Hubo que traducirlo obligatoriamente para cumplir Aceptación 1.
- Etiqueta de menú `Ajustes` (`src/Index.html`, `src/ui/app.html`): se renombró a `Configuración` (en vez de `Corrección`) porque ahí viven parámetros de catálogo, asistente, fiabilidad y recuento inicial, evitando que aparezca la palabra «Ajustes» en pantalla.
- Estados técnicos adicionales en `ESTADOS_LEGIBLES` / `MOTIVOS_LEGIBLES`: se añadieron `NO_SEGUIDA` (`No se controla`), `DESCONOCIDA` (`Producto sin ficha`), `ERROR_DATOS` (`Error en los datos`), `SALDO_DEUDA` (`Cubierto con entrada posterior`), `ERROR_CARGA` (`Error al apuntar`), `EN` `cierre.html` (`Comprobación del día` en sustitución de `Autoauditoría`), y `Aviso importante` en `app.html` (sustituyendo a `Error en la autoauditoría`).
- `docs/GUIA_USO.md`: al actualizar las secciones finales (T-067 / T-068) al lenguaje de almacén, se mantuvieron las menciones necesarias para `t054` (`hasta pasado mañana`, `apiCambiarDiaCarga`) y `t051` (`Inicio · Parte · Historial · Cierre · Más`).

### 3. Cambios en pruebas existentes (solo texto esperado: antes → después)
1. `test/t028_importar_pendientes.test.js`:
   - Test 10 (l.436, l.448): `'Se comprueba al aplicar las recepciones de esta importación'` → `'Se comprueba al aplicar las recepciones de estos informes'`
   - Test 10 (l.437, l.446): `'sin stock</b>'` / `'2 sin stock</b>'` → `'sin stock apuntado</b>'` / `'2 sin stock apuntado</b>'`
   - Test 10 (l.442): `'1 línea de artículo sin decidir'` → `'1 línea de artículo por decidir'`
   - Test 11 (l.458): `'Carga el stock inicial (conteo con los nombres de Hispatec) y después importa'` → `'Carga el recuento inicial (conteo con los nombres de Hispatec) y después pasa'`
2. `test/t029_parte_noche.test.js`:
   - Test 2 (l.268): `'Pendientes: 2 ventas sin stock · Importado hasta: C 26/11 · V 26/11'` → `'Por decidir: 2 ventas sin stock apuntado · Informes pasados hasta: C 26/11 · V 26/11'`
   - Test 2 (l.278, l.279, l.285, l.291, l.292): `'Pendientes:'` / `'Pendientes: 2 ventas sin stock'` → `'Por decidir:'` / `'Por decidir: 2 ventas sin stock apuntado'`, e `'Importado hasta: ...'` → `'Informes pasados hasta: ...'`
3. `test/t032_recepciones.test.js`:
   - Test 2 (l.273): `'Las entradas se importan con el informe de recepciones'` → `'Las entradas se pasan con el informe de recepciones'`
   - Test 2 (l.290): `'Las entradas se importan con el informe de compras'` → `'Las entradas se pasan con el informe de compras'`
4. `test/t034_movimientos.test.js`:
   - Test 1 (l.153, l.158): `/vista previa/i` → `/antes de anular/i` y `/antes de aplicar/i`
   - Test 2 (l.171): `/consumos posteriores/` → `/salidas posteriores/`
   - Test 7 (l.341): `'Ventas que pasarán a pendientes'` → `'Ventas que quedarán sin stock apuntado'`
5. `test/t037_fecha_corte.test.js`:
   - Test 6 (l.401): `'anteriores al stock inicial'` → `'anteriores al recuento inicial'`
6. `test/t040_cuadre.test.js`:
   - Test 9 (l.655): `'Cuadra · siguiente familia'` → `'Bien · siguiente familia'`
7. `test/t047_parte_vista_movil.test.js`:
   - Test 5 (l.374): `'Importado hasta: C 29/11 · V 28/11'` → `'Informes pasados hasta: C 29/11 · V 28/11'`
8. `test/t048_importar_lote.test.js`:
   - Test 9 (l.207, l.210): `/>Importar todo</` → `/>Pasar todo</`, `/Última importación:/` → `/Último informe pasado:/`
9. `test/t049_inicio_por_dias.test.js`:
   - Test 4 (l.368): `'cambios y cuadre −255'` → `'cambios y contar −255'`
10. `test/t051_v2_pantallas.test.js`:
    - Test 7 (l.532): `'Inicio · Parte · Movimientos · Más'` → `'Inicio · Parte · Historial · Cierre · Más'`
    - Test 9-13 (l.673): `'<th class="sl2-day-empty-mob">Ajustes</th>'` → `'<th class="sl2-day-empty-mob">Correcciones</th>'`
    - Test 9-13 (l.691): `lineaAyer.includes('ajustes')` → `lineaAyer.includes('correcciones')`
11. `test/t053_v3_resto_ancho.test.js`:
    - Test 7 (l.585): `'Lo último importado'` → `'Lo último que se pasó'`
12. `test/t054_funcionamiento.test.js`:
    - Test 4 (l.353, l.354): `/1 albarán del 30\/11 importado el 01\/12 a las 19:39/` → `/1 albarán del 30\/11 pasado el 01\/12 a las 19:39/`
13. `test/t055_recetas.test.js`:
    - Test 12 F5 (l.992, l.997): `/1 albarán del 01\/12 importado el/` → `/1 albarán del 01\/12 pasado el/` y `/2 albaranes del 01\/12 importados el/` → `/2 albaranes del 01\/12 pasados el/`
14. `test/t065_diseno_90.test.js`:
    - Test 6 (l.324, l.325): `'Pendiente de origen'` → `'¿De dónde salió?'`, `'Deuda saldada'` → `'Cubierto con entrada posterior'`
15. `test/t066_velocidad.test.js`:
    - Test 6 y 7 (l.818): `'Sin importaciones'` → `'Sin informes pasados'`
16. `test/t068_autoauditoria.test.js`:
    - Test 9 (l.633): `'Autoauditoría: todo en orden · 23:30'` → `'Comprobación del día: todo en orden · 23:30'`
    - Test 9 (l.647): `'1 error · 2 avisos'` → `'1 importante · 2 para revisar'`
    - Test 9 (l.658, l.667): `'Error en la autoauditoría'` → `'Aviso importante'`
17. `test/t069_inicio.test.js`:
    - Test 4 (l.333): `'Cuadre del 07/12'` → `'Contar del 07/12'`
    - Test 7 (l.457): `'sin importar'` → `'sin pasar'`
18. `test/t075_respuestas_cliente.test.js`:
    - Test 5 (l.404): `'La vista previa llegó vacía. Vuelve a intentarlo; si se repite, avisa al administrador.'` → `'No se pudo revisar el archivo antes de pasar. Vuelve a intentarlo; si se repite, avisa al administrador.'`
19. `test/t079_avisos_articulos.test.js`:
    - Test 1 (l.144) y Test 5 (l.332): `'Queda pendiente de la recepción; se salda sola cuando la importes'` → `'Queda en espera de la entrada; se cubre sola cuando pases la recepción'`
