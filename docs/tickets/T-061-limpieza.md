# T-061 — Limpieza: los ámbar acumulados

**Agente:** Codex · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO-B` (carpeta B) · **Rama:** `ticket/T-061-limpieza`, desde `main` (`bba0682`)
Sensible: **media-alta**. Toca la importación, los pendientes y la seguridad de las `api*`. Cada punto lleva su prueba.
Especificación: 02/12/2026, 18:35.
**Trabaja a la vez que Antigravity**, que hace T-060 en la carpeta A. No toques lo de T-060: `FiabilidadService`, `CUADRE_LINEAS`, `cierre.html` ni la herramienta `fiabilidad`.

## Por qué
En las verificaciones de T-055, T-056a, T-056b y T-056c se han ido apuntando defectos «ámbar»: no bloqueaban, pero pueden dar descuadres o agujeros. Ahora que el objetivo es **dejar el Excel** (`analisis/SALIR_DEL_EXCEL.md`), hay que cerrarlos.

## Los 6 puntos

### 1. Reintentar pendientes con recetas: falta `;LINEA:n`
- **Dónde:** `src/importacion/PendientesService.js`, alrededor de las líneas 390-520 (aplica recetas FIJO, PREGUNTAR y EQUIVALENTE al reintentar).
- **Problema:** `ImportacionService` (línea 1071) escribe en las observaciones de la confección `RECETA:…;DOC:serie/numero;LINEA:n;DESTINO:…;CONFECCION:n`. `PendientesService` no pone `;LINEA:n`, así que con dos líneas FIJO del mismo albarán que entran por reintento, el descuadre vuelve a proponer la confección (el rojo de T-055).
- **Arreglo:** que escriba exactamente el mismo formato que `ImportacionService`. Mejor si los dos usan **una sola función** que construya las observaciones.
- **Prueba:** un albarán con dos líneas del mismo destino FIJO entra como pendiente por falta de origen. Después entra el origen y se reintenta. Las dos confecciones llevan su `LINEA` y `DescuadreService` no propone nada.

### 2. Filas desplazadas en `IMPORTACIONES`
- **Datos reales (DEV):** las filas del 27/11 (VENTAS) y del 29/11 (RECEPCIONES y VENTAS) tienen las columnas corridas. En la columna `estado` hay un número, no «CONFIRMADA». Las tres tienen `documentos_pendientes` mayor que 0. Las del 01/12 están bien.
- **Pista:** `src/MovementService.js`, línea 450, hace `replaceTable('IMPORTACIONES', …)`. Si el orden de columnas de la hoja (que ha ido creciendo: `ultimo_tramo`, `lineas_cliente_excluido`, `lineas_anteriores_corte`…) no coincide con el orden del esquema o de las claves del objeto, `replaceTable` las escribe descolocadas. Compruébalo también en `Repository.replaceTable` y `appendRecords`.
- **Arreglo:**
  - **(a)** que la escritura use siempre **la cabecera real de la hoja**: cada valor en la columna con su nombre, y las columnas que falten, añadidas al final;
  - **(b)** función de administrador `adminRepararImportaciones({ simular: true })`: detecta las filas desplazadas, propone cómo recolocarlas y, con `simular: false`, las recoloca. **No toca nada más.**
- **Prueba:**
  - con una hoja `IMPORTACIONES` cuyas columnas están en otro orden que el esquema, después de una importación con pendientes y de su `replaceTable`, todas las filas tienen cada valor en su columna;
  - la reparación, con una fila desplazada de ejemplo, la deja bien, y con `simular: true` no escribe.
- **En DEV la reparación la ejecuta el director técnico**, no tú.

### 3. Orígenes de receta por coincidencia parcial
- **Dónde:** `src/importacion/ImportacionService.js`, alrededor de la línea 790 (`_origenesDisponiblesEnEstado_`): `if (cArt !== oArt && !cArt.includes(oArt)) continue;`.
- **Problema:** un origen «TOMATE ROSA I» acepta también «TOMATE ROSA I M» o «TOMATE ROSA II», que contienen el texto. Hoy no pasa porque la receta exige envase, pero es el mismo fallo que el G y el GG de T-056c.
- **Arreglo:** comparar el artículo **exacto** (normalizado). Si hace falta un comodín, que sea explícito en la receta, no por contener el texto.
- **Prueba:** con «TOMATE ROSA I» y «TOMATE ROSA I M» en stock y una receta con origen «TOMATE ROSA I», la confección solo consume de «TOMATE ROSA I».

### 4. Opciones de infraestructura enviadas por el navegador en las demás `api*`
- **Problema:** el navegador puede llamar a cualquier `api*` con un último argumento `options` en JSON. En T-056a y T-056b se demostró que, si una `api*` pasa `options` a un servicio, el navegador puede colar `reloj: "2020-01-01"`, `limites`, `lockService: {}`, `repository: {}`… T-056b lo arregló solo para el asistente, con `_extraerOpcionesInfraAgente_`.
- **Arreglo:**
  - una función común, por ejemplo `_opcionesSeguras_(options)` en un archivo nuevo, `src/OpcionesSeguras.js`, con la misma regla de T-056b:
    - solo se aceptan funciones, objetos con métodos, o `Date`/función en `reloj` y `clock`;
    - los objetos planos, los textos y los números se ignoran;
    - lo que sí son **parámetros de la operación** (filtros, fechas de la consulta, ids) se deja pasar;
  - aplícala a **todas** las `api*` de `Código.js` que pasen `options` a un servicio. Empieza por las que escriben stock.
- **Prueba (la importante):** una prueba que **recorre todas las funciones `api*` exportadas**. A cada una la llama con sesión de ADMIN y un `options` del navegador `{ lockService: {}, repository: {}, reloj: '2020-01-01', clock: '2020-01-01', propertiesService: {}, cacheService: {}, movementService: {} }`, y comprueba que **no usa** ninguno: con un `LockService` y un `SpreadsheetApp` espías globales, el resultado es el mismo que sin esas opciones. Las que necesiten argumentos de verdad, con argumentos mínimos válidos o, si no se pueden llamar así, con una revisión estática de que pasan por `_opcionesSeguras_`. Lista en el informe las que han cambiado.

### 5. El buscador general no entiende «variedad + calibre»
- **Dónde:** `src/OperacionesService.js`, función `buscar` (la que usa la tecla `/` y la lupa).
- **Problema:** «moresco gg» no encuentra «TOMATE MORESCO I GG».
- **Arreglo:** la misma regla que la herramienta `buscar` del asistente en T-056c:
  - **(a)** nombre exacto;
  - **(b)** todas las palabras como **palabras enteras**, en cualquier orden y sin tildes;
  - **(c)** el trozo de texto, solo para cliente, proveedor o documento.

  «moresco g» **no** debe traer el GG. Reutiliza la función de palabras enteras de `HerramientasAgente.js` (o muévela a un sitio común y haz que las dos la usen, sin cambiar su comportamiento).
- **Prueba:** «moresco gg» y «gg moresco» traen solo el GG; «moresco g» trae solo el G; las búsquedas de cliente y de documento siguen igual que antes.

### 6. El progreso del asistente lo puede leer otro usuario
- **Dónde:** `apiProgresoAgente(id)`.
- **Arreglo:** la clave de la caché incluye el usuario que hizo la pregunta. Otro usuario con el mismo `id` recibe «sin progreso».
- **Prueba:** el usuario A pregunta y el usuario B pide el progreso con el id de A: no recibe nada.

## Aceptación general
- Cada punto con su prueba, en `test/t061_limpieza.test.js` (y la del punto 4 puede ir aparte, en `test/t061_opciones_api.test.js`).
- **Ninguna prueba existente se debilita.** Si una prueba antigua contaba con la coincidencia parcial (puntos 3 y 5), dilo en «Dudas» con el motivo antes de cambiarla.
- `node test/run_all.js` con 0 fallos (hoy 668) y la salida en `logs/T-061/tests.txt`.
- Nada de campos estáticos de clase (t045b).

## Archivos previstos
- `src/importacion/PendientesService.js`, `src/importacion/ImportacionService.js` (puntos 1 y 3; si haces la función común de observaciones, donde la pongas).
- `src/MovementService.js` (solo la escritura de `IMPORTACIONES`) y `src/Repository.js` (solo `replaceTable` y `appendRecords`, para respetar la cabecera real).
- `src/OperacionesService.js` (solo `buscar`) y, si mueves la función de palabras, `src/agente/HerramientasAgente.js` (solo para usarla).
- **Nuevo:** `src/OpcionesSeguras.js`. Además, `src/Código.js`: aplicar `_opcionesSeguras_` en las `api*`, añadir `adminRepararImportaciones` **al final** y el cambio de `apiProgresoAgente`.
- `src/agente/AgenteService.js`: solo la clave del progreso.
- `src/Seguridad.js`: el registro de `adminRepararImportaciones`.
- Pruebas nuevas y `logs/T-061/*`.

## Si `main` avanza mientras trabajas
Antigravity hará T-060 a la vez y tocará el final de `Código.js`, `Seguridad.js` y `Repository.js`. Cuando termines, haz `git fetch origin`. Si `origin/main` ha avanzado, **rebasa tu rama sobre `origin/main`**, resuelve los conflictos **sin quitar nada de T-060** y repite todas las pruebas.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-061/informe.md` y sigue por donde ibas.

`logs/T-061/informe.md` lleva:
- un resumen de 5 líneas;
- la causa confirmada del punto 2;
- la lista de `api*` cambiadas en el punto 4;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-061-limpieza`. No fusiones ni despliegues.
