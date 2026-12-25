# T-087 — Entrar con usuario y contraseña desde cualquier dispositivo

**Estado:** redactado el 16/12/2026 y puesto al día a las 23:00. **Listo para lanzar.** T-085 y T-088 ya están en `main`.
**Rama:** `ticket/T-087-usuario-y-contrasena` desde `main` = `b1c38e8`. Referencias de línea tomadas en `c5427c2` y repasadas en `b1c38e8`: pueden bailar unas pocas líneas; búscalas por el nombre de la función.
**Sensible:** **SÍ, seguridad.** Verificación completa: clon limpio, pruebas y ataque propio al acceso.

## Por qué

El 16/12 el responsable dijo que le cuesta mucho entrar: el enlace no le vale en otro ordenador, en el móvil ni en el navegador de Claude. Pidió «un enlace y poniendo usuario y contraseña, entrar desde cualquier dispositivo».

Causas, comprobadas en el código:
1. La identidad es una clave secreta en el enlace (`?k=`), que se guarda solo en el `localStorage` de ese navegador (`Index.html`, `LS_TOKEN`, ~l.210).
2. Al abrirlo, `quitarTokenDeUrl()` (~l.417) borra la clave de la barra. Copiar la dirección o guardarla en favoritos da un enlace que no sirve.
3. `src/appsscript.json` publica la app con `access: ANYONE`, que exige tener iniciada una cuenta de Google.

**Agujero que hay que cerrar en este ticket.** `apiEntrar(token, pin, options)` y las otras funciones de entrada (`Código.js`, ~l.2586-2650) reciben `options` **del navegador** y las pasan al constructor de `ServicioAcceso`, que acepta `intentosMaximos`, `bloqueoMinutos` y `sessionTtlSeconds`. Con `{ intentosMaximos: 1000000 }` se probaron 4.822 PIN seguidos sin bloqueo en una prueba local. Hoy lo frena el enlace secreto; con usuario y contraseña no habría freno.

## Lo que ya existe (no lo rehagas)

- `src/Seguridad.js`: `ServicioAcceso` (~l.535), con usuarios, sesiones en `CacheService` (6 h renovables, que es el máximo de la caché), `version_credenciales` (subirla invalida las sesiones), bloqueo de 5 intentos y 15 min, `_sha256Hex_`, `_hashesIguales_` (tiempo constante), `_aleatorioHex_`, `_leerUrlApp_` (propiedad `URL_APP`), `PERMISOS_API`, `ejecutarConContexto_` y `exigirPropietario_`.
- `src/Código.js`: `apiLlamar` (despachador único), `apiEntrar`, `apiEstablecerPin`, `apiComprobarSesion`, `apiSalir`, `_respuestaErrorEntrada_`, `apiListarUsuarios`, `apiCrearUsuario`, `apiRegenerarEnlace`, `apiDesactivarUsuario` (sin pantalla) y `doGet` (~l.2774).
- `src/Repository.js`: esquema `USUARIOS` (~l.455). Al leer una hoja, `_asegurarCabeceraEsquema_` añade las columnas nuevas que falten.
- `src/Index.html`: pantalla de entrada, `api.entrada`, `api.call`, `entrarEnApp`, `cerrarSesionLocal` y `solicitarPermisoAlmacenamiento`.
- `src/Instalacion.js`: `adminInstalarStockLight` crea el primer ADMIN.
- `src/ui/app.html`: índice de Configuración (~l.1129; antes «Ajustes»).
- **T-088 (nuevo en `main`):** `apiObtenerLectorHojas` y la pantalla «Leer hoja» usan `SLBridge.call` y el permiso ENCARGADO. Tienen que seguir funcionando igual con el acceso nuevo, también tras el reintento con dispositivo (sección E.4).

## Qué hay que hacer

### A. Un solo enlace, sin cuenta de Google
1. `src/appsscript.json`: `access` pasa a `ANYONE_ANONYMOUS`. `executeAs` no cambia.
2. El enlace es siempre la URL `/exec` (`URL_APP`), igual para todos. Se puede copiar y guardar en favoritos.
3. Si llega un enlace antiguo con `?k=`, se enseña la misma pantalla de usuario y contraseña con la línea: «Ahora se entra con usuario y contraseña. Si no los tienes, pídelos al responsable.» `doGet` ya no consulta usuarios. La clave se quita de la barra y se borran del navegador `sl_token` y todas las `sl_pin_*`.

### B. Datos
1. `USUARIOS`, columnas nuevas **al final**: `usuario`, `clave_hash`, `clave_temporal` (SI/NO) y `clave_caduca`.
2. Hoja nueva `DISPOSITIVOS`: `id_dispositivo`, `id_usuario`, `token_hash`, `descripcion`, `version_credenciales`, `creado_en`, `ultimo_uso`, `expira_en`, `revocado`.
3. **Usuario:** se guarda en minúsculas, sin tildes y sin espacios; de 3 a 30 caracteres (`a-z`, `0-9`, `.`, `-`, `_`); único. Al entrar se normaliza igual: «Juan.Alberto » vale.
4. **Contraseña:** de 8 a 64 caracteres, sin obligar a mezclar símbolos. Se rechaza si contiene el usuario, si repite un solo carácter o si está en una lista corta de las más usadas (`12345678`, `contraseña`, `tomates1`, `stocklight`…). No se recorta ni se cambia lo que escribe la persona.

### C. Cómo se guarda la contraseña
1. **PBKDF2-HMAC-SHA256**, 32 bytes, 30.000 vueltas y sal aleatoria de 16 bytes o más por usuario. Formato: `pbkdf2$30000$<sal>$<hash>`, para poder subir las vueltas más adelante.
2. Antes del PBKDF2, la contraseña pasa por HMAC-SHA256 con un **secreto de la instalación** guardado en las propiedades del script (`CLAVE_SECRETO_APP`). Se crea solo la primera vez. Así, quien consiga una copia de la hoja no puede probar contraseñas.
3. Implementación en JavaScript puro en un archivo nuevo, `src/ClaveSegura.js`, porque llamar a `Utilities` 30.000 veces sería lento. Se valida contra `crypto` de Node (ver Aceptación). Referencia: 30.000 vueltas tardan unos 80 ms en Node.
4. `CLAVE_SECRETO_APP` se añade a lo que `ConfiguracionService` **nunca** exporta. Si ya existen contraseñas y falta el secreto, **no se crea otro**: error claro en el registro del servidor.
5. Nunca se escribe una contraseña, ni temporal ni definitiva, en hojas, en `LOG_OPERACIONES` ni en `console.log`. Única excepción: el registro del editor en la sección G.

### D. Funciones de entrada (sin sesión)
Tres nuevas, clasificadas como ENTRADA en `docs/API_PUBLICA.md`:
1. `apiEntrarConClave(usuario, clave, recordar, descripcion)` → `{ sesion, nombre, rol, dispositivo? }`. Si la contraseña es temporal, **no abre sesión**: devuelve `{ success:false, errorCode:'CAMBIAR_CLAVE' }`.
2. `apiEstrenarClave(usuario, claveTemporal, claveNueva, recordar, descripcion)` → comprueba otra vez la temporal, guarda la nueva y abre sesión. La nueva no puede ser igual a la temporal.
3. `apiEntrarConDispositivo(token)` → abre sesión si el dispositivo es válido; si no, `{ success:false, errorCode:'DISPOSITIVO_NO_VALIDO' }`.

Reglas:
- **Las opciones del navegador no cuentan.** Ninguna función de entrada, ni nueva ni antigua (`apiEntrar`, `apiEstablecerPin`, `apiComprobarSesion`, `apiSalir`), acepta del navegador límites, duraciones ni infraestructura. Filtro único `_opcionesEntrada_`: solo deja pasar objetos con métodos o funciones, que son los que inyectan las pruebas y `google.script.run` no puede enviar. Todo número, texto u objeto plano se descarta.
- **Mismo mensaje siempre:** usuario inexistente, desactivado, sin contraseña o contraseña mala → `CREDENCIALES_INVALIDAS`. Con un usuario inexistente se hace también el cálculo del hash, para que no se note en el tiempo. No se dice cuántos intentos quedan.
- **Bloqueo:** 5 fallos seguidos → `BLOQUEADO` 15 minutos, **también para usuarios que no existen**, para que no se distingan.
  - El contador va en las propiedades del script si el usuario existe y en la caché si no existe. **Un fallo no escribe en `USUARIOS` ni sube `SESIONES_VERSION`**: si no, cualquiera desde internet podría frenar la app.
  - Vale igual para `apiEstrenarClave`.
  - Un dispositivo recordado **sigue entrando** aunque el usuario esté bloqueado. Así nadie puede dejar fuera al responsable fallando a propósito.
- **El hash se calcula antes de pedir el bloqueo del script** (`LockService` lo comparte con las importaciones). Una entrada correcta no puede esperar 30 s porque haya una importación en marcha.

### E. «Recordar este dispositivo»
1. Casilla **sin marcar** por defecto. Texto: «Recordar este dispositivo 30 días» y debajo: «No la marques en un ordenador compartido.»
2. Si se marca: clave aleatoria de 64 hexadecimales; en el navegador la clave (`sl_dispositivo`) y en `DISPOSITIVOS` solo su hash. Caduca a los 30 días exactos, sin renovarse.
3. Al abrir la app: primero la sesión guardada; si no vale, el dispositivo; si tampoco, la pantalla de entrada.
4. Si la sesión caduca mientras se usa, `api.call` intenta **una sola vez** `apiEntrarConDispositivo` y repite la llamada. Es seguro porque `SESION_INVALIDA` se devuelve **antes** de ejecutar nada. Varias llamadas a la vez comparten el mismo reintento.
5. **Salir** cierra la sesión y revoca ese dispositivo en el servidor.
6. Máximo 10 dispositivos por usuario: al pasar de 10 se revoca el más antiguo. Los caducados se borran al crear uno nuevo. `ultimo_uso` se escribe como mucho una vez al día.
7. Cambiar la contraseña, restablecerla, cerrar sesiones o desactivar al usuario anula **todos** sus dispositivos (por `version_credenciales`).
8. Si el navegador no deja guardar datos (pasa en algunos iPhone), se entra igual y se avisa: «Este navegador no deja recordar el dispositivo: te pediremos la contraseña al abrir.»

### F. Pantallas
1. **Entrada** (`Index.html`): sustituye al teclado de PIN.
   - Formulario de verdad, con `autocomplete="username"` y `autocomplete="current-password"`, para que el navegador ofrezca guardarla. Se envía con Intro y no recarga la página.
   - Usuario con `autocapitalize="none"` y `spellcheck="false"`. Botón **Ver** en la contraseña.
   - Campos de 16 px o más (si no, el iPhone hace zoom) y zonas táctiles de 48 px o más. Sin desplazamiento horizontal a 360 px.
   - Bloquea el botón mientras entra: «Entrando…».
   - Textos: «Usuario», «Contraseña», «Entrar». Pie: «¿No te acuerdas? Pide al responsable que te ponga una nueva.»
2. **Estrenar contraseña:** «Elige tu contraseña», nueva y repetida, «Mínimo 8 caracteres».
3. **Mensajes:**

| Código | Texto |
|---|---|
| `CREDENCIALES_INVALIDAS` | «Usuario o contraseña incorrectos.» |
| `BLOQUEADO` | «Demasiados intentos. Prueba otra vez a las HH:MM.» |
| `CLAVE_CADUCADA` | «Esa contraseña provisional ha caducado. Pide otra al responsable.» (solo si la provisional era correcta) |
| `CLAVE_DEBIL` | «Esa contraseña es fácil de adivinar. Prueba con otra más larga.» |
| `ERROR_SERVIDOR` | «No se pudo conectar. Inténtalo en un momento.» |

4. **Configuración → Usuarios** (`src/ui/usuarios.html`, nueva, solo ADMIN): nombre, usuario, permiso, último acceso y número de dispositivos. Acciones: **Nuevo usuario**, **Poner contraseña nueva**, **Cerrar sus sesiones** y **Desactivar**, todas con confirmación.
   - Las dos primeras enseñan **una sola vez** la contraseña provisional, con botón Copiar y el enlace de la app.
   - Nadie puede desactivarse a sí mismo ni dejar la app sin ningún ADMIN.
5. **Cambiar mi contraseña**, en el menú del usuario, para todos: actual, nueva y repetida.

### G. Funciones del servidor para usuarios
1. En `PERMISOS_API` y con `exigirSesionApi_()`:
   - ADMIN: `apiCrearUsuarioConClave(nombre, usuario, rol)`, `apiRestablecerClave(idUsuario)` y `apiCerrarSesionesUsuario(idUsuario)`.
   - CONSULTA: `apiCambiarMiClave(claveActual, claveNueva)`. Identifica a la persona por la **sesión**, nunca por un dato del navegador. Hoy el contexto lleva `id_usuario: null` (`ejecutarConContexto_`, ~l.194): hay que pasarle el id desde `apiLlamar`. Fallar la actual cuenta para el bloqueo. Al cambiarla, se cierran las demás sesiones y se devuelve una nueva para esta.
2. **Contraseña provisional:** 12 caracteres sin los que se confunden (0/O, 1/l/I), en grupos `xxxx-xxxx-xxxx`. Caduca a las 72 h y obliga a cambiarla.
3. Desde el editor, **sin parámetros** y con `exigirPropietario_`:
   - `adminPrepararAccesos()`: a cada usuario activo sin contraseña le pone usuario (a partir del nombre: «Juan Alberto» → `juan.alberto`; si está repetido, `juan.alberto2`) y una provisional. Los escribe en el registro del editor. Ejecutarla otra vez no cambia a quien ya tiene contraseña.
   - `adminRecuperarAcceso()`: provisional nueva para el ADMIN activo más antiguo, por si el responsable se queda fuera.
4. `adminInstalarStockLight` crea el primer ADMIN con usuario y provisional. Su resultado añade `usuario`, `clave_temporal` y `url` sin quitar `enlace`.
5. **El acceso antiguo muere por usuario:** en cuanto alguien tiene `clave_hash`, `apiEntrar` y `apiEstablecerPin` le devuelven `ENLACE_NO_VALIDO`. No se borra ese código en este ticket.
6. `LOG_OPERACIONES` registra entrada, bloqueo, cambio y restablecimiento de contraseña, cierre de sesiones, alta y baja. Sin contraseñas ni claves. Los fallos sueltos no se registran, solo el bloqueo.

### H. Documentación
`docs/SEGURIDAD.md` reescrito con el acceso nuevo: alta, olvido, móvil perdido, baja y pasos tras desplegar. También `docs/PUESTA_EN_MARCHA.md`, `docs/GUIA_USO.md` y `docs/API_PUBLICA.md`.

**Textos:** con el vocabulario de T-085.

## Aceptación

Prueba nueva `test/t087_usuario_contrasena.test.js`, con datos inventados:
1. **PBKDF2:** coincide con `crypto.pbkdf2Sync` en 200 casos al azar (incluidos tildes, ñ, emojis, y contraseñas de más de 64 bytes) y en al menos 2 vectores oficiales.
2. **Entrar:** correcto con mayúsculas o espacios en el usuario; la contraseña sí distingue mayúsculas.
3. **No se distingue un usuario que existe:** misma respuesta, campo a campo, para inexistente, desactivado, sin contraseña y contraseña mala, del intento 1 al 6. En todos se calcula un hash.
4. **Bloqueo:** al quinto fallo; con la contraseña buena sigue bloqueado; a los 15 min entra. Un dispositivo recordado entra durante el bloqueo. Ningún fallo escribe en `USUARIOS` ni cambia `SESIONES_VERSION`.
5. **Opciones hostiles:** las 7 funciones de entrada con `{ intentosMaximos: 1e6 }`, `{ bloqueoMinutos: 0.001 }`, `{ sessionTtlSeconds: 1e9 }`, `{ clock: "x" }`, `{ repository: {} }` y `{ cache: {} }`, en el último argumento y en un argumento de más: se comportan igual que sin opciones. **Demuestra que el caso de `apiEntrar` falla en `main`.**
6. **Provisional:** no abre sesión; caduca a las 72 h; una vez estrenada ya no sirve; `apiEstrenarClave` también bloquea.
7. **Dispositivo:** en la hoja solo está el hash; caduca a los 30 días; se anula al salir, al cambiar o restablecer la contraseña, al cerrar sesiones y al desactivar; el undécimo revoca el más antiguo.
8. **Reintento del cliente:** con `SESION_INVALIDA`, una escritura se ejecuta **una sola vez** en el servidor; si el dispositivo tampoco vale, va a la entrada sin bucle.
9. **`apiCambiarMiClave`:** un CONSULTA solo cambia la suya aunque mande otro id; las otras sesiones mueren.
10. **Permisos:** las API de usuarios sin sesión → «Acceso no autorizado»; con CONSULTA o ENCARGADO → `PERMISO_DENEGADO`. No se puede desactivar al último ADMIN ni a uno mismo.
11. **Sin sesión solo responden** `doGet`, `apiLlamar` y las 7 funciones de entrada. La prueba recorre **todas** las funciones globales públicas de `src/`, y las de propietario rechazan una sesión con correo vacío, que es la de un visitante anónimo.
12. **Nada de contraseñas a la vista:** tras todos los casos, ninguna contraseña, provisional ni clave de dispositivo aparece en hojas, registros ni respuestas, salvo donde este ticket lo permite. En el navegador, ningún `setItem` guarda una contraseña.
13. **Preparar accesos:** crea usuarios y resuelve repetidos; la segunda vez no cambia nada; `adminRecuperarAcceso` solo toca a un ADMIN. Ambas exigen propietario.
14. **Enlace antiguo:** con `clave_hash`, `apiEntrar` da `ENLACE_NO_VALIDO`; sin ella, sigue como hoy.
15. **Exportar la configuración** no incluye `USUARIOS`, `DISPOSITIVOS` ni `CLAVE_SECRETO_APP`.

Generales:
- Ninguna prueba se debilita. Solo cambian las que comprueban la pantalla del PIN, `access: 'ANYONE'` (t020, 7.4) o lo que `doGet` pasa a la plantilla (t020, 7.3), **y cada una se sustituye por su equivalente nueva**. Todas en «Dudas», con antes y después.
- `node test/run_all.js` y `node test/run_all_fechas.js` con 0 fallos.
- Capturas en `logs/T-087/` a 360 px y 1440 px: entrada, error, estrenar contraseña y Usuarios.

## Archivos previstos

- `src/appsscript.json`, `src/ClaveSegura.js` (nuevo), `src/Seguridad.js`, `src/Código.js`, `src/Repository.js` (esquemas y lectura/escritura de `DISPOSITIVOS`), `src/Instalacion.js` y `src/ConfiguracionService.js` (solo la lista de lo que no se exporta).
- `src/Index.html`, `src/ui/usuarios.html` (nuevo), `src/ui/app.html` (entrada en Configuración y menú del usuario) y `src/ui/estilos.html`.
- `docs/SEGURIDAD.md`, `docs/PUESTA_EN_MARCHA.md`, `docs/GUIA_USO.md` y `docs/API_PUBLICA.md`.
- `test/t087_usuario_contrasena.test.js` (nuevo), más las pruebas citadas en «Generales».
- `docs/tickets/T-087-usuario-y-contrasena.md`: ya está en la carpeta; añádelo a la rama en el primer commit.

**No toques** el motor (`MovementService`, `Libro`, `InventoryEngine`), `importacion/`, `Recetas.js` ni ningún dato de stock. Nada de usuarios ni contraseñas reales en pruebas, capturas o informe.

## Entrega

`logs/T-087/informe.md` con resumen de 5 líneas, salida de las pruebas, tiempo medido del hash, `git status`, `git log --oneline -8` y **«Dudas»** (todo cambio no pedido, todo archivo fuera de la lista y toda prueba existente tocada).

Commit y push de la rama. **No fusionar ni desplegar.**

## Pasos tras desplegar (los guía Claude, no el agente)
1. Comprobar que la nueva implementación quedó publicada para «Cualquier usuario», sin cuenta de Google.
2. El responsable ejecuta `adminPrepararAccesos()` en el editor y copia su usuario y su provisional. **No los pega en el chat.**
3. Entra con ellos, elige su contraseña y prueba en el ordenador del trabajo, en el móvil y en el navegador de Claude.
4. Hasta terminar el paso 2 nadie puede entrar: desplegar fuera de la hora de cargar.
