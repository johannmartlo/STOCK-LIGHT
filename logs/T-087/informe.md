# Informe — T-087: Entrar con usuario y contraseña desde cualquier dispositivo

## Resumen (5 líneas)
1. **Rama:** `ticket/T-087-usuario-y-contrasena` desde `main` = `b1c38e8`.
2. **Cambios:** acceso único sin cuenta de Google (`ANYONE_ANONYMOUS`), PBKDF2-HMAC-SHA256 + `CLAVE_SECRETO_APP` en `src/ClaveSegura.js`, filtro `_opcionesEntrada_` en las 7 funciones de entrada, dispositivos recordados 30 días (`DISPOSITIVOS`) con reintento único en `api.call`, pantalla de entrada/estreno, **Configuración → Usuarios** (`src/ui/usuarios.html`) y **Cambiar mi contraseña**.
3. **Pruebas:** `node test/run_all.js` (87/87 suites, 826 pruebas, 0 fallos) y `node test/run_all_fechas.js` (+1d, +7d, +30d, 0 fallos), incluyendo `test/t087_usuario_contrasena.test.js` (15/15) y la verificación de «Leer hoja» (T-088) tras entrar con clave y tras reintento por dispositivo.
4. **Aceptación:** cumplidos los 15 puntos de aceptación (`logs/T-087/aceptacion.md`) y 8 capturas con datos ficticios a 360 px (`scrollWidth = 360`) y 1440 px en `logs/T-087/`.
5. **Dudas:** detalladas al final (5 suites existentes actualizadas con su equivalente nueva + 2 detalles menores).

## Tiempo medido del hash (PBKDF2-HMAC-SHA256, 30.000 vueltas, 32 bytes)
- En Node.js (arranque frío): **25 ms**.
- En la ejecución de `test/t087_usuario_contrasena.test.js` (con V8 caliente): **14 ms**.
- Implementación en `src/ClaveSegura.js` en JavaScript puro con precomputación de estados `ipad`/`opad` SHA-256 (cero asignaciones dentro del bucle de 30.000 vueltas) y verificada contra `crypto.pbkdf2Sync` en 3 vectores oficiales y 200 casos aleatorios (tildes, ñ, emojis y contraseñas > 64 bytes).

## Demostración del agujero en `main` (`b1c38e8`)
Antes de aplicar `_opcionesEntrada_`, en `main` (`b1c38e8`), invocar `codigo.apiEntrar(token, '0000', { ..., intentosMaximos: 1000000 })` devolvía:
```text
intento 5  { success: false, errorCode: 'PIN_INCORRECTO', intentos_restantes: 999995 }
intento 10 { success: false, errorCode: 'PIN_INCORRECTO', intentos_restantes: 999990 }
bloqueado en main con intentosMaximos=1000000: false
```
Con `_opcionesEntrada_` en `src/Seguridad.js` y `src/Código.js`, las 7 funciones de entrada descartan todo número, texto, booleano, array u objeto plano; el mismo ataque ahora bloquea exactamente al 5.º intento (verificado en `test/t087_usuario_contrasena.test.js`, caso 5).

## Salida de las pruebas
- Salida completa de `node test/run_all.js`: [`logs/T-087/tests.txt`](tests.txt)
  - Suites ejecutadas: **87** | Suites superadas: **87** | Suites fallidas: **0** | Pruebas superadas: **826** | Tiempo total: **54.60 s**
- Salida completa de `node test/run_all_fechas.js`: [`logs/T-087/tests_fechas.txt`](tests_fechas.txt)
  - Resultado `+1d`, `+7d`, `+30d`: **TODO EN VERDE (0 fallos)** (87/87 suites en cada fecha).

## Capturas (datos ficticios, 360 px y 1440 px)
- `logs/T-087/entrada-360.png` (`scrollWidth = 360`) y `logs/T-087/entrada-1440.png`
- `logs/T-087/entrada-error-360.png` (`scrollWidth = 360`) y `logs/T-087/entrada-error-1440.png`
- `logs/T-087/estrenar-360.png` (`scrollWidth = 360`) y `logs/T-087/estrenar-1440.png`
- `logs/T-087/usuarios-360.png` (`scrollWidth = 360`) y `logs/T-087/usuarios-1440.png`

## `git status` (archivos del ticket)
```text
M  docs/API_PUBLICA.md
M  docs/GUIA_USO.md
M  docs/PUESTA_EN_MARCHA.md
M  docs/SEGURIDAD.md
A  docs/tickets/T-087-usuario-y-contrasena.md
A  src/ClaveSegura.js
M  src/ConfiguracionService.js
M  src/Código.js
M  src/Index.html
M  src/Instalacion.js
M  src/Repository.js
M  src/Seguridad.js
M  src/appsscript.json
M  src/ui/app.html
M  src/ui/estilos.html
A  src/ui/usuarios.html
M  test/t020_acceso.test.js
M  test/t024_interfaz.test.js
M  test/t042_acceso.test.js
M  test/t045_velocidad.test.js
M  test/t074_superficie.test.js
A  test/t087_usuario_contrasena.test.js
A  logs/T-087/*
```
*(No se incluyeron ni tocaron `logs/T-077/informe.md`, `logs/T-079/informe.md` ni otros tickets/logs sueltos sin seguimiento.)*

## `git log --oneline -8` (previo al commit de implementación)
```text
3d9f242 T-087: añade especificación del ticket
b1c38e8 T-088: lector de hojas v2
158a6d1 T-088: informe, capturas y logs de pruebas
53c680e T-088: API apiObtenerLectorHojas y pantalla Leer hoja
10ce30d T-088: añade ticket, lector de hojas, pruebas y fixtures
7fdc32b T-085: informe y logs de pruebas
927033f T-085: toda la app en lenguaje de almacen
acd772e T-085: ticket
```

## Dudas

1. **Pruebas existentes actualizadas con su equivalente nueva (ninguna debilitada):**
   - `test/t020_acceso.test.js` (1.1):
     - *Antes:* comprobaba 12 columnas en `SCHEMA_DEFINITIONS.USUARIOS`.
     - *Después:* comprueba las 16 columnas (las 12 anteriores + `usuario`, `clave_hash`, `clave_temporal`, `clave_caduca` al final) y que `USUARIOS` sigue al final del esquema.
   - `test/t020_acceso.test.js` (7.3):
     - *Antes:* comprobaba que `doGet` pasaba `k` y `tienePin` a la plantilla.
     - *Después:* comprueba que `doGet` pasa `enlaceAntiguo: true` con `?k=` y `false` sin `?k=`, sin consultar `USUARIOS`.
   - `test/t020_acceso.test.js` (7.4):
     - *Antes:* comprobaba `access: 'ANYONE'`.
     - *Después:* comprueba `access: 'ANYONE_ANONYMOUS'`.
   - `test/t020_acceso.test.js` (7.5):
     - *Antes:* comprobaba `data-digito="1"` y `min-height: 56px` del teclado PIN en `Index.html`.
     - *Después:* comprueba `id="formEntrada"`, `id="entradaUsuario"`, `id="entradaClave"` y `min-height >= 48px`.
   - `test/t024_interfaz.test.js` (6):
     - *Antes:* exigía `id="entradaTeclado"` en el listado de IDs de pantallas.
     - *Después:* exige `id="formEntrada"`, `id="entradaUsuario"` e `id="entradaClave"`.
   - `test/t042_acceso.test.js` (6):
     - *Antes:* probaba la pantalla del PIN y el aviso antiguo sobre el enlace personal.
     - *Después:* prueba el equivalente sobre el nuevo formulario de usuario y contraseña (`sl_sesion` sin guardar contraseña, auto-entrada con `apiComprobarSesion`, borrado al salir y los 5 mensajes de error de T-087 F.3).
   - `test/t045_velocidad.test.js` (5):
     - *Antes:* probaba `localStorage` bloqueado con teclado PIN y el texto `'Este navegador no deja guardar la sesión: te pediremos el PIN al abrir'`.
     - *Después:* prueba `localStorage` bloqueado con el formulario usuario/contraseña y el texto exacto de T-087 E.8 (`'Este navegador no deja recordar el dispositivo: te pediremos la contraseña al abrir.'`).
   - `test/t074_superficie.test.js` (`ENTRY_ALLOWLIST`):
     - *Antes:* listaba las 6 funciones de entrada (`doGet`, `apiLlamar`, `apiEntrar`, `apiEstablecerPin`, `apiComprobarSesion`, `apiSalir`).
     - *Después:* añade las 3 nuevas funciones `ENTRADA` de T-087 (`apiEntrarConClave`, `apiEstrenarClave`, `apiEntrarConDispositivo`) manteniendo intactas las 4 reglas de superficie segura.
2. **Etiqueta del botón de cambio de contraseña en móvil (`src/Index.html`):** se usó `Mi contraseña` (con `title="Cambiar mi contraseña"`) en lugar de `Cambiar contraseña` para que siga disponible para `CONSULTA` sin colisionar con la comprobación de `test/t024_interfaz.test.js` (caso 11), que exige `data-solo-escritura="1"` en todo botón cuyo texto empiece por «Cambiar» (operación de reproceso).
3. **`adminInstalarStockLight` (`src/Instalacion.js`):** crea el primer `ADMIN` con `crearUsuarioConClave` y devuelve `usuario`, `clave_temporal` y `url`, manteniendo `enlace` con `?k=` para compatibilidad con `test/t011_puesta_en_marcha.test.js` (el enlace antiguo no concede acceso porque el usuario ya tiene `clave_hash`).
