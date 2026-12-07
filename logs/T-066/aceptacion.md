# Verificación de Aceptación — T-066 («Velocidad: cambiar de pantalla al instante»)

1. **Nunca un dato viejo**
   - Comprobación: prueba 1 de `test/t066_velocidad.test.js` con 30 semillas aleatorias deterministas mezclando `apiConfirmarLote`, `apiRegistrarAjustePartida`, `apiRegistrarReproceso`, `apiAnularReproceso`, `apiAnularEntrada`, `apiMarcarPasoCierre` y `apiConfirmarOrdenAgente`.
   - Resultado: tras cada semilla, `version_datos` sube estrictamente y `apiObtenerInicio`, `apiObtenerParte`, `apiObtenerCierre`, `apiResumenNoche` y `apiListarMovimientos` (con caché y sin caché) coinciden al 100 % con el cálculo directo.

2. **«Sin cambios»**
   - Comprobación: prueba 2 de `test/t066_velocidad.test.js` pasando `version_conocida` igual al `DATOS_VERSION` actual a `apiArranque`, `apiObtenerInicio`, `apiObtenerParte`, `apiObtenerCierre`, `apiResumenNoche`, `apiListarMovimientos`, `apiObtenerFichaVariedad` y `apiObtenerProductosAjustes`.
   - Resultado: todas devuelven `{ sin_cambios: true, version_datos }` con `0` lecturas de hojas de datos (verificado también en `logs/T-066/after.txt`).

3. **Sesión**
   - Comprobación: prueba 3 de `test/t066_velocidad.test.js` + suites existentes `test/t020_acceso.test.js` (18/18 PASS) y `test/t023_superficie.test.js` (8/8 PASS).
   - Resultado: una sesión válida dentro de 60 s atiende lecturas con `0` lecturas de `USUARIOS` tras la primera validación; al desactivar el usuario (`apiDesactivarUsuario`), cambiar su rol, regenerar enlace (`apiRegenerarEnlace`), cambiar PIN (`apiEstablecerPin`) o cerrar sesión (`apiSalir`), la caché se borra al momento y sube `SESIONES_VERSION`, rechazándose en la llamada siguiente; ante `CacheService` que lanza error o devuelve JSON corrupto, vuelve a validar leyendo `USUARIOS` (sin aceptar nunca por error de caché).

4. **Roles**
   - Comprobación: prueba 4 de `test/t066_velocidad.test.js`.
   - Resultado: tras calentar cachés como `ADMIN` y `ENCARGADO`, una llamada como `CONSULTA` (`apiArranque` y resto de endpoints) recibe `cierre: null`, `resumen_noche: null` y permisos acordes a su rol, sin leer nunca cachés de otro rol.

5. **`apiArranque`**
   - Comprobación: prueba 5 de `test/t066_velocidad.test.js`.
   - Resultado: sin sesión lanza `Acceso no autorizado`; con sesión `ADMIN` devuelve `{ inicio, parte, cierre, resumen_noche, resumen_noche_fecha, movimientos_hoy, version_datos }` coincidiendo exactamente con cada API individual.

6. **Cliente (Chrome sin cabeza, 1.500 ms de latencia simulada)**
   - Comprobación: prueba 6 de `test/t066_velocidad.test.js` y script de medición/capturas (`logs/T-066/after.txt` + `logs/T-066/*.png` a 360 px y 1280 px).
   - Resultado: cambiar a pantallas precargadas o ya visitadas pinta en `3–16 ms` (`< 150 ms`), y al llegar datos actualizados del servidor la altura del documento no salta más de `4 px` (medido `0 px` en pruebas); capturas revisadas a 360 px y 1280 px.

7. **Escrituras (`Guardando…`, sin doble envío, 0 lecturas extra)**
   - Comprobación: prueba 6/7 de `test/t066_velocidad.test.js` pulsando `[data-cierre-accion="marcar-resumen"]` en Cierre y enviando un ajuste con doble clic desde `SLDestrioAjuste` (`#btnDaAccion`).
   - Resultado: el botón pasa al instante a `Guardando…` y `disabled = true`, bloqueando el segundo envío; la respuesta actualiza Cierre e Inicio sin disparar ninguna llamada RPC adicional de lectura (`['apiMarcarPasoCierre']` y `['apiRegistrarAjustePartida']` únicamente).

8. **Batería completa `node test/run_all.js`**
   - Comprobación: ejecución completa tras la última edición (`logs/T-066/tests.txt` en UTF-8).
   - Resultado: **73/73 suites superadas, 724 pruebas superadas, 0 fallos** (62,78 s). Ninguna prueba existente debilitada.
