# Aceptación — T-049 Inicio por días, historial por día y fecha de entrega

Comprobación punto por punto contra `docs/tickets/T-049-inicio-por-dias.md`:

1. **Reproceso del 28/11 con origen del 23/11 cuenta el 28/11 en serie, tabla y resumen; destino conserva `fecha_negocio` 23/11:**
   - Comprobado en `test/t049_inicio_por_dias.test.js` prueba 1: `InicioService` usa `REPROCESOS.fecha` como día de operación (origen −100 y destino +168 → cambios +68 el 28/11) sin modificar `MOVIMIENTOS.fecha_negocio` (`2026-11-23`) ni la antigüedad de la partida.

2. **Venta con fecha 30/11 importada el 29/11 (reloj) → serie termina el 29/11, cabecera «hoy 29/11», venta cuenta hoy con marca de fecha de entrega:**
   - Comprobado en `test/t049_inicio_por_dias.test.js` prueba 2: `fecha_referencia === '2026-11-29'`, ninguna fecha de `serie` > `2026-11-29`, `salen` de hoy = 35 y `fecha_entrega: ['2026-11-30']`.

3. **Cliente en `CLIENTES_FECHA_ENTREGA`: martes 01/12 → lunes 30/11; lunes 30/11 → sábado 28/11 (salta domingo); otro cliente sin cambios; vista previa = confirmación; reimportar no duplica:**
   - Comprobado en `test/t049_inicio_por_dias.test.js` prueba 3: `adminConfigurarClientesFechaEntrega(['CLIENTE FICTICIO ENTREGA'])` persiste la propiedad de script; `DOCUMENTOS.fecha_documento` conserva la fecha original del albarán; `MOVIMIENTOS.fecha_negocio` aplica el día anterior saltando domingo; vista previa muestra «2 albaranes con fecha de entrega: se apuntan el día anterior»; reimportar devuelve `YA_IMPORTADO` con 0 duplicados.

4. **Cuadre con −255 el día D → «cambios y cuadre −255» en la fila D y en la cabecera si D es hoy:**
   - Comprobado en `test/t049_inicio_por_dias.test.js` prueba 4: ajuste `RECUENTO` −255 aparece en `ultimos_dias[0].cambios === -255` y en `resumen_hoy.texto` («cambios y cuadre −255»).

5. **Invariante (30 semillas):**
   - Comprobado en `test/t049_inicio_por_dias.test.js` prueba 5 (30 semillas con entradas, salidas, reprocesos con y sin destrío, ajustes, anulaciones y ventas futuras): en todas las filas `quedan(d) = quedan(d−1) + entran − salen + cambios`; `quedan(hoy) = total` de capas vivas; ninguna fecha > hoy; la suma de todas las filas desde el inicio = `total`.

6. **`apiListarMovimientos({ fecha })` por día de operación, sin sesión y guarda ADMIN:**
   - Comprobado en `test/t049_inicio_por_dias.test.js` prueba 6: filtra por día de operación (reproceso del 28/11 aparece el 28/11 y no el 23/11) y devuelve `resumen_dia`; sin sesión lanza «Acceso no autorizado»; `adminConfigurarClientesFechaEntrega` sin propietario lanza «Operación reservada al administrador».

7. **Capturas de Inicio a 360 px y 1280 px con datos ficticios en `logs/T-049/`:**
   - Generadas e inspeccionadas en `logs/T-049/inicio-360.png` y `logs/T-049/inicio-1280.png`: sin desplazamiento horizontal a 360 px, cifras ≥ 14 px en ordenador y 15 px en la tabla móvil; comprobación estática adicional en prueba 7.

8. **Suite completa `node test/run_all.js` con 0 fallos y sin debilitar pruebas existentes:**
   - Comprobado: 55/55 suites superadas, 528 pruebas superadas, 0 fallos (salida en `logs/T-049/tests.txt`). Motor (`MovementService`, `Libro`, `InventoryEngine`) sin tocar.
