# T-054b — Arreglo urgente: Inicio se rompe cuando llega sin cierre

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-054b-inicio-sin-cierre`, desde `main` **después de fusionar T-056a** (`7b045e9`)
Sensible: **alta** (la app no deja entrar), pero el cambio es pequeño y solo de pantalla. Especificación: 02/12/2026, 14:15.

## Qué pasa
En DEV (@23), desde el 01/12, la app no deja entrar: se teclea el PIN y vuelve a la pantalla del PIN, o se queda con los datos de otro día. El servidor responde bien.

Error real, sacado de la consola del navegador del responsable:
```
TypeError: Cannot read properties of null (reading 'hechos')
    at actualizarLineaCierreV3 (cierre.html)
    at Object.renderInicio (cierre.html)
    at Object.renderInicio (app.html)
```

Causas:
1. `src/ui/cierre.html`, `actualizarLineaCierreV3(cierre, consulta)`: hace `typeof cierre.hechos` sin comprobar antes si `cierre` existe. Pero `renderInicio` de `cierre.html` la llama a propósito con `actualizarLineaCierreV3(null, false)` cuando `data.cierre` no viene. Esto entró en T-054 (`a57a351`).
2. `src/ui/app.html`, `cargarInicio`: pinta la copia guardada en `localStorage` **antes** de pedir datos. Si esa pintura lanza una excepción, se corta todo, nunca se llama a `apiObtenerInicio` y el error sube hasta `entrarEnApp` (`Index.html`), que acaba en la pantalla del PIN. Además, si lo que falla es pintar los datos frescos, el `.catch` se calla el error cuando ya había copia pintada (`pintoCache`), y el usuario se queda viendo datos viejos sin ningún aviso.

## Qué hay que hacer (solo esto)
1. **`cierre.html`:** `actualizarLineaCierreV3` funciona con `cierre` nulo o sin `pasos`: no lanza, oculta la línea de cierre y el globo del móvil. Revisa en el mismo archivo cualquier otro acceso a `cierre.` sin comprobar antes, y protégelo igual.
2. **`app.html`, `cargarInicio`:**
   - si al pintar la copia guardada salta una excepción, **se borra esa copia** (`localStorage`), se registra con `console.error` y se sigue como si no hubiera copia: se muestra «cargando» y se pide `apiObtenerInicio`;
   - si lo que falla es pintar los datos frescos, **no se guardan** en `localStorage` (guarda la copia solo cuando se hayan pintado bien) y se muestra el estado de error con un texto para personas («No se ha podido mostrar Inicio. Avisa al responsable.»), también cuando ya había copia pintada. El detalle va a `console.error`.
3. **Esquema de la copia:** sube `INICIO_CACHE_ESQUEMA` (cliente) para que se descarten solas las copias rotas que ya tienen los navegadores. No hace falta tocar `INICIO_ESQUEMA` del servidor.

## Aceptación (`test/t054b_inicio_sin_cierre.test.js`, en vm como t051/t053)
1. `SLCierre.renderInicio({ ...sin cierre })`, `SLCierre.renderInicio({ cierre: null })` y `actualizarLineaCierreV3(null, false)` no lanzan, y la línea de cierre queda oculta.
2. `SLApp.renderInicio(inicio)` con `cierre: null` (y con `cierre` sin `pasos`) no lanza y pinta las variedades.
3. `cargarInicio` con una copia en `localStorage` cuyo `data` hace fallar la pintura (por ejemplo, `variedades: 'roto'`): no lanza, borra la copia y **llama a `apiObtenerInicio`**.
4. `cargarInicio` cuando falla pintar los datos frescos: no los guarda en `localStorage` y muestra el estado de error, también si antes se pintó una copia.
5. La clave de la copia lleva el esquema nuevo: una copia con el esquema anterior no se lee.
6. Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos (hoy 636) y la salida en `logs/T-054b/tests.txt`.

## Archivos previstos
- `src/ui/cierre.html`, `src/ui/app.html` (solo `cargarInicio`, sus copias en `localStorage` y `INICIO_CACHE_ESQUEMA`).
- **Nuevo:** `test/t054b_inicio_sin_cierre.test.js`.
- `logs/T-054b/*`.

No toques el servidor (`*.js` de `src/`) ni `Index.html`, salvo que sea imprescindible; si lo haces, dilo en «Dudas».

## Entrega
`logs/T-054b/informe.md` con: resumen de 5 líneas, `git status`, `git log --oneline -5` y **«Dudas»** (todo cambio fuera de «Archivos previstos»). Commit y push de la rama `ticket/T-054b-inicio-sin-cierre`. No fusiones ni despliegues.
