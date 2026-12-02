# T-060 — Panel «Fiabilidad»: medir cuándo se puede dejar el Excel

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-060-fiabilidad`, desde `main` (`bba0682`: T-056b y T-056c ya fusionados)
Sensible: **media**. No toca stock: lee cuadres, cierres y pendientes y **solo escribe la causa de una diferencia** en `CUADRE_LINEAS`. Especificación: 02/12/2026, 18:30.

## Por qué
Decisión del responsable (02/12): **la app tiene que ser fiable sin el Excel** (`analisis/SALIR_DEL_EXCEL.md`). El Excel se deja cuando se cumplan **4 condiciones durante 7 noches seguidas**:
1. diferencia total del cuadre **menor del 1 %**;
2. **ninguna familia con más de 5 cajas de diferencia sin causa** explicada;
3. **ningún pendiente abierto más de un día**;
4. **cierre en menos de 10 minutos**.

Hoy nadie puede ver si se cumplen. Este panel lo mide cada noche y lleva la cuenta de las noches seguidas.

## Lo que ya existe y hay que aprovechar (no lo cambies)
- `CUADRE_LINEAS`: `fecha`, `familia`, `articulo`, `envase`, `deberia`, `hay`, `diferencia`, `estado_revision` y `tipo_resolucion` (CAJA_MAL_PUESTA, CONFECCION, SE_QUEDAN…), entre otras.
- `CUADRES`: un registro por familia cuadrada, con `fecha_hora` y `cajas_diferencia`.
- `CIERRE_DIA`: `fecha`, `paso`, `estado`, `usuario` y `hora` de cada paso.
- `PENDIENTES`: `estado`, `fecha_alta` y `fecha_resolucion`.

## A. Causa de cada diferencia
- **Dos columnas nuevas al final de `CUADRE_LINEAS`**: `causa` y `nota_causa`. Se añaden a la cabecera de la hoja existente sin mover nada, igual que se hizo con `dia_carga` en `DOCUMENTOS` (T-055).
- **Causas**, una lista cerrada en `src/FiabilidadService.js` con nombres legibles:
  - `ENVASE_HISPATEC`: envase o artículo mal puesto en Hispatec;
  - `GRUPAJE_DIA_CARGA`: grupaje o día de carga;
  - `CONFECCION_SIN_APUNTAR`: confección sin apuntar;
  - `ERROR_CARGA`: error de carga;
  - `RECUENTO_ANTERIOR`: el recuento anterior estaba mal;
  - `CONFIG_APP`: configuración de la app (por ejemplo, el «bajo pedido» del Primagusto);
  - `OTRA`, con nota obligatoria.
- **Causa automática** (solo al leer; no se escribe): si la línea tiene `tipo_resolucion` CAJA_MAL_PUESTA → `ENVASE_HISPATEC`; si es CONFECCION → `CONFECCION_SIN_APUNTAR`. Si tiene `causa` escrita a mano, manda la escrita.
- **API `apiExplicarDiferencia(id_linea_cuadre, causa, nota)`** (ENCARGADO): valida la causa (y la nota si es OTRA, como mucho 200 caracteres), escribe **solo** `causa` y `nota_causa` de esa línea y lo deja en `LOG_OPERACIONES`. **No toca el stock.**

## B. Cálculo (`src/FiabilidadService.js`, nuevo)
- **`calcularNoches({ desde, hasta })`** devuelve una noche por fecha con cuadre, con:
  - `cajas_contadas` (suma de `deberia` de las líneas contadas) y `cajas_diferencia` (suma de `|diferencia|`);
  - `pct = cajas_diferencia / cajas_contadas × 100`. El % va sobre **lo contado**, para que siga valiendo cuando el cuadre sea rotativo;
  - `familias`: por familia, la suma de `|diferencia|` y si **toda** la diferencia de la familia tiene causa (escrita o automática);
  - `pendientes_viejos`: pendientes que esa noche llevaban abiertos más de `horas_pendiente`. Se reconstruye con `fecha_alta` y `fecha_resolucion`, contando a las 23:59 de esa fecha;
  - `duracion_cierre_min`: de la primera a la última `hora` de los pasos de `CIERRE_DIA` de esa fecha. Si hay menos de 2 pasos con hora, `null` y la condición queda «sin dato»;
  - `condiciones`: las 4, cada una `CUMPLE`, `NO_CUMPLE` o `SIN_DATO`, con el motivo en castellano;
  - `cumple`: `true` solo si las 4 son `CUMPLE`.
- **`racha()`**: cuántas noches seguidas cumplen, contando hacia atrás desde la última noche con cuadre.
  - Una noche **sin cuadre** (un día con documentos importados pero sin `CUADRE_LINEAS`) **rompe la racha**.
  - Un día sin documentos ni cuadre (por ejemplo, domingo) **no la rompe ni suma**.
  - Devuelve `{ noches_seguidas, objetivo, ultima_fecha, listo_para_dejar_excel }`.
- **Umbrales** en la propiedad `FIABILIDAD_UMBRALES` (JSON). Por defecto: `{ "pct": 1, "cajas_familia": 5, "horas_pendiente": 24, "minutos_cierre": 10, "noches": 7 }`.
- Todo de **solo lectura**, salvo `apiExplicarDiferencia`.

## C. API
- `apiObtenerFiabilidad({ dias })` (ENCARGADO; `dias` entre 1 y 60, por defecto 30): devuelve `{ racha, noches: [...], umbrales, causas: [{ id, etiqueta }] }`. **Ningún parámetro de infraestructura** del navegador (aplica el filtro de opciones de T-056b).
- `apiExplicarDiferencia`: ver A.
- Las dos, al final de `Código.js`, registradas en `Seguridad.js`.

## D. Pantalla
- **Cierre:** arriba, una línea fija: **«Fiabilidad · 3 de 7 noches»**, con un puntito por noche (verde = cumple, rojo = no cumple, gris = sin dato), y un enlace a la pantalla de detalle. Si `listo_para_dejar_excel`: «7 de 7: ya podéis dejar el Excel».
- **Pantalla de detalle `#fiabilidad`** (sin botón nuevo en el menú: se entra desde el Cierre y desde Ajustes):
  - una fila por noche, la más reciente arriba: fecha, % de diferencia, cajas, duración del cierre, pendientes viejos y las 4 condiciones con su icono y su motivo;
  - al abrir una noche: las familias con diferencia y sus líneas (artículo legible, debería, hay, diferencia y causa). Una línea **sin causa** tiene un selector de causa, un campo de nota y el botón «Guardar causa» (`apiExplicarDiferencia`);
  - **gráfico pequeño** del % de diferencia por noche, con la línea del 1 %. Usa el patrón de los gráficos que ya hay en Inicio, sin librerías nuevas.
- Tokens V3, controles oscuros (la clase común de T-056c), 44 px y `aria-live` en los resultados. **Inicio y Cierre siguen pintándose con `cierre: null`.**

## E. Asistente
- Herramienta nueva de solo lectura **`fiabilidad(dias?)`** en `HerramientasAgente.js`, con su esquema en `AgenteNucleo.js`. Devuelve la racha y las últimas noches, con sus condiciones. Así el responsable puede preguntar «¿cuántas noches llevamos sin descuadre?».
- La Revisión del día (T-056b) puede usarla para avisar de qué condición está en peligro.

## Aceptación (`test/t060_fiabilidad.test.js`)
1. **Cálculo**, con un historial inventado de 10 noches con cuadres, cierres y pendientes:
   - `pct`, `cajas_contadas` y `cajas_diferencia` cuadran con la suma directa de `CUADRE_LINEAS`;
   - una familia con 6 cajas de diferencia sin causa da `NO_CUMPLE`, y con causa escrita o automática da `CUMPLE`;
   - un pendiente abierto 30 horas antes de esa noche da `NO_CUMPLE`, y uno resuelto antes no cuenta;
   - un cierre de 12 minutos da `NO_CUMPLE`, y uno con un solo paso con hora da `SIN_DATO` (y esa noche no cumple).
2. **Racha:**
   - 7 noches que cumplen dan `listo_para_dejar_excel: true`;
   - una noche que no cumple en medio deja la racha en las que hay después;
   - un día con documentos y sin cuadre rompe la racha;
   - un día sin documentos ni cuadre no la rompe.
3. **Causa:**
   - `apiExplicarDiferencia` solo cambia `causa` y `nota_causa` de esa línea: las demás hojas quedan idénticas byte a byte, salvo `LOG_OPERACIONES`;
   - con `OTRA` y sin nota da error;
   - con una causa que no existe da error;
   - con CONSULTA da error de permisos.
4. **Hoja existente:** con una `CUADRE_LINEAS` sin las columnas nuevas y con datos, se añaden al final y las filas existentes no se mueven.
5. **Umbrales:** con `FIABILIDAD_UMBRALES` cambiado (por ejemplo, `pct: 2`), el resultado cambia en consecuencia. Un JSON roto usa los valores por defecto.
6. **Solo lectura:** `apiObtenerFiabilidad` y la herramienta `fiabilidad` no cambian ninguna hoja.
7. **Seguridad:**
   - sin sesión, «Acceso no autorizado»;
   - con rol insuficiente, el error de permisos;
   - `apiObtenerFiabilidad({ dias: 1000 })` se queda en 60;
   - las opciones de infraestructura del navegador se ignoran.
8. **Pantalla (vm), con datos devueltos por el servicio** en la prueba: la línea del Cierre con 3 de 7 y con 7 de 7, el detalle con una noche abierta, el selector de causa en una línea sin causa y la pantalla vacía («Todavía no hay cuadres»). Inicio y Cierre siguen pintándose con `cierre: null`.
9. Nada de campos estáticos de clase (t045b). Ninguna prueba existente se debilita. `node test/run_all.js` con 0 fallos (hoy 668) y la salida en `logs/T-060/tests.txt`.

## Archivos previstos
- **Nuevos:** `src/FiabilidadService.js`, `src/ui/fiabilidad.html` (si las pantallas van en archivos aparte; sigue el patrón de `descuadres.html`) y `test/t060_fiabilidad.test.js`.
- **Existentes:**
  - `src/Repository.js`: solo las 2 columnas de `CUADRE_LINEAS` y añadirlas a una hoja existente;
  - `src/Código.js`: solo las 2 API, **al final del archivo**;
  - `src/Seguridad.js`: su registro;
  - `src/ui/cierre.html`: solo la línea de Fiabilidad;
  - `src/ui/app.html`: solo la ruta `#fiabilidad` y el enlace desde Ajustes;
  - `src/Index.html`: solo si hace falta incluir `fiabilidad.html`;
  - `src/agente/HerramientasAgente.js` y `src/agente/AgenteNucleo.js`: solo la herramienta `fiabilidad`;
  - `docs/API_PUBLICA.md` y `docs/GUIA_USO.md` (cómo leer el panel y explicar una diferencia).
- **No toques** `CuadreService`, `CierreService`, `MovementService`, `DescuadreService`, `PendientesService` ni las `api*` existentes. Si te hace falta una lectura nueva en alguno, dilo en «Dudas».
- `logs/T-060/*`.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-060/informe.md` y sigue por donde ibas.

`logs/T-060/informe.md` lleva:
- un resumen de 5 líneas;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio fuera de «Archivos previstos».

Commit y push de la rama `ticket/T-060-fiabilidad`. No fusiones ni despliegues.
