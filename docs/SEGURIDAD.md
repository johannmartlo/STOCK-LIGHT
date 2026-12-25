# Seguridad de acceso — STOCK-LIGHT

Guía para el responsable (T-087). La web app se ejecuta como el propietario y la hoja de
cálculo **no se comparte** con nadie. Se entra desde cualquier dispositivo con **un solo
enlace** (`/exec`), sin necesidad de cuenta de Google, usando **usuario y contraseña**.

## Roles

| Rol | Puede |
| :--- | :--- |
| `CONSULTA` | Ver existencias, historial, parte y por decidir. No modifica nada. Puede cambiar su propia contraseña. |
| `ENCARGADO` | Todo lo de CONSULTA y las operaciones diarias: pasar informes, cambiar, destrío, cierre, contar, diferencias y leer hoja. |
| `ADMIN` | Todo lo anterior y, además, configuración y gestión de usuarios. |

El rol mínimo de cada llamada está en `PERMISOS_API` (`src/Seguridad.js`). Se comprueba en el
servidor en cada petición; el navegador no decide permisos.

## Dar de alta a una persona

Desde la app (solo `ADMIN`):

1. Abre **Configuración → Usuarios** y pulsa **Nuevo usuario**.
2. Escribe el nombre, el usuario (minúsculas, sin tildes ni espacios, de 3 a 30 caracteres) y
   elige el permiso (`Consulta`, `Encargado` o `Administrador`).
3. Confirma el alta. La app muestra **una sola vez** el enlace común, el usuario y una
   **contraseña provisional** (`xxxx-xxxx-xxxx`) que caduca a las 72 horas.
4. Pulsa **Copiar** y envíaselo por un canal privado.
5. Al entrar por primera vez, la persona elige su propia contraseña (de 8 a 64 caracteres).
   La provisional deja de valer en ese momento.

## Entrar, recordar dispositivo y salir

- El enlace es siempre la URL `/exec` de la aplicación, igual para todos. Se puede copiar y
  guardar en favoritos o en la pantalla de inicio del móvil.
- Al entrar, el usuario puede marcar **Recordar este dispositivo 30 días** (desmarcada por
  defecto; no marcar en ordenadores compartidos). Si la sesión de 6 horas caduca mientras usa
  la app, el dispositivo recordado la renueva automáticamente sin perder la pantalla.
- Máximo 10 dispositivos activos por persona (el undécimo revoca el más antiguo).
- Pulsar **Salir** cierra la sesión y revoca ese dispositivo en el servidor.
- Tras 5 intentos fallidos seguidos, la cuenta se bloquea 15 minutos. Los dispositivos ya
  recordados siguen pudiendo entrar para que nadie desde internet pueda dejar fuera al
  responsable fallando a propósito.

## Olvido de contraseña

- Si una persona olvida su contraseña, un `ADMIN` entra en **Configuración → Usuarios** y
  pulsa **Poner contraseña nueva** en su fila. Se cierran todas sus sesiones y dispositivos y
  se muestra una provisional nueva (72 h) una sola vez.
- Si el propio responsable (`ADMIN`) se queda fuera, abre el editor de Apps Script y ejecuta:

  ```text
  adminRecuperarAcceso()
  ```

  Genera una contraseña provisional nueva para el `ADMIN` activo más antiguo y la escribe en el
  registro del editor.

## Si se pierde un móvil

1. Entra en **Configuración → Usuarios**.
2. Pulsa **Cerrar sus sesiones** (o **Poner contraseña nueva** si sospechas que conocen la
   contraseña). Eso sube `version_credenciales` y anula inmediatamente todas sus sesiones y
   todos sus dispositivos recordados.
3. Revisa `LOG_OPERACIONES` y el Historial para comprobar la actividad reciente.

## Dar de baja a una persona

1. Entra en **Configuración → Usuarios** y pulsa **Desactivar**.
2. Sus sesiones y dispositivos dejan de valer al instante. La fila se conserva en `USUARIOS`
   con `activo = FALSE` para mantener la trazabilidad.
3. Nadie puede desactivarse a sí mismo ni dejar la app sin ningún `ADMIN` activo.

## Pasos tras desplegar (migración desde enlace y PIN)

1. Comprobar que la implementación está publicada para **Cualquier usuario**
   (`access: ANYONE_ANONYMOUS`), sin cuenta de Google, y ejecutada como **el propietario**
   (`executeAs: USER_DEPLOYING`).
2. Ejecutar una vez `adminPrepararAccesos()` desde el editor de Apps Script: asigna usuario y
   contraseña provisional a cada persona activa que aún no tenga contraseña y los escribe en el
   registro del editor. Ejecutarla otra vez no cambia a quien ya tiene contraseña.
3. Entrar con el usuario y la provisional, elegir contraseña definitiva y probar desde el
   ordenador y el móvil.
4. En cuanto un usuario tiene contraseña, su enlace antiguo con `?k=` deja de funcionar.

## Reglas técnicas que no se deben romper

- La hoja de cálculo no se comparte con nadie: solo la abre la app con la cuenta del propietario.
- Las contraseñas se guardan como `pbkdf2$30000$<sal>$<hash>` (PBKDF2-HMAC-SHA256, 32 bytes,
  sal ≥ 16 bytes) tras pasar por HMAC-SHA256 con el secreto de la instalación
  (`CLAVE_SECRETO_APP` en `ScriptProperties`).
- `CLAVE_SECRETO_APP`, `USUARIOS` y `DISPOSITIVOS` nunca se exportan con
  `adminExportarConfiguracion()`.
- En `DISPOSITIVOS` nunca se guarda el token en claro, solo su hash SHA-256.
- Ninguna función de entrada acepta límites ni opciones de infraestructura desde el navegador
  (filtro único `_opcionesEntrada_`).
- Ningún fallo de contraseña escribe en `USUARIOS` ni sube `SESIONES_VERSION`.
- Nunca se registra ninguna contraseña, provisional ni token de dispositivo en hojas,
  `LOG_OPERACIONES`, `console.log` ni `localStorage`.
