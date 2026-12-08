# T-073 — Copiar la configuración de DEV a producción

**Agente:** Antigravity · **Carpeta:** `C:\Users\juani\PROYECTOS\STOCK LIGHT NUEVO` (carpeta A) · **Rama:** `ticket/T-073-copiar-configuracion`, desde `main` (`15e8484`).
Sensible: **alta**. Escribe la configuración de una instalación entera. **Nunca** toca datos de movimientos ni de stock.

## Por qué
Producción arranca esta semana (`PLAN_PRODUCCION_SEMANA_2026-12-07`). Todo lo aprendido en DEV tiene que estar en producción desde el primer día: catálogo, reglas de clasificación y de seguimiento, recetas, equivalencias, clientes excluidos, líneas del parte, agrupaciones, bajo pedido… Hacerlo a mano es lento y da errores. Y lo mismo servirá más adelante para la segunda empresa.

## Qué se copia (configuración) y qué no (datos)
- **Se copia (hojas):**
  - `GRUPOS_ENVASE`, `MAESTRO_ARTICULOS`, `MAESTRO_ENVASES`, `GRUPOS_COMERCIALES`, `MATRIZ_ARTICULO_ENVASE`;
  - `ATRIBUTOS`, `REGLAS_CLASIFICACION`, `CATALOGO`, `AGRUPACIONES`;
  - `CLIENTES_EXCLUIDOS`, `EQUIVALENCIAS_ARTICULO`, `PARTE_LINEAS`, `RECETAS`.

  Si encuentras otra hoja que sea claramente configuración, añádela y dilo en «Dudas».
- **Se copia (propiedades):** las de configuración de negocio que guardan las funciones `adminConfigurar*`:
  - clientes con fecha de entrega, bajo pedido, fuente de entradas, umbrales;
  - modelo del asistente y tope mensual (sin la clave).

  Lista exacta en el informe.
- **NO se copia nunca:**
  - movimientos, capas, consumos, stock, documentos, importaciones, pendientes, deudas, cuadres, cierres, reprocesos y logs;
  - `USUARIOS`, sesiones, PIN y enlaces;
  - **la clave de API** de la IA;
  - las propiedades de identificadores (hoja, carpeta, URL de la app) y `DATOS_VERSION`.

## Funciones (solo el propietario, desde el editor)
1. `adminExportarConfiguracion()`:
   - genera un JSON con `{ version_esquema, origen, fecha, hojas: {nombre: filas}, propiedades: {...}, huella }`;
   - lo guarda como archivo en la carpeta de copias de Drive (`configuracion-AAAAMMDD-HHMM.json`);
   - devuelve el id y un resumen (filas por hoja y propiedades).
2. `adminPrevisualizarImportacionConfiguracion(idArchivo)`. **No escribe nada.** Devuelve:
   - por hoja: filas actuales del destino, filas del archivo, y si coinciden o se van a sustituir;
   - por propiedad: valor actual y valor nuevo;
   - avisos:
     - esquema distinto;
     - una receta o equivalencia que apunta a un artículo o envase que no está en el catálogo copiado;
     - **el destino ya tiene movimientos**. En ese caso no bloquea, pero lo dice en grande;
   - la `huella` que hay que pasar para confirmar.
3. `adminImportarConfiguracion(idArchivo, huella)`:
   - rechaza si la huella no coincide;
   - antes de escribir, hace una copia de seguridad (`crearCopiaSeguridad_('PRE_CONFIGURACION')`); si la copia falla, no escribe;
   - sustituye cada hoja de configuración por la del archivo y escribe las propiedades, todo dentro del lock;
   - incrementa `DATOS_VERSION` para invalidar las cachés (T-066);
   - registra en LOG_OPERACIONES el archivo, la huella y las filas por hoja;
   - **idempotente:** importar dos veces el mismo archivo deja lo mismo y la segunda vez informa de que no hay cambios.

## Archivos previstos
- **Nuevos:** `src/ConfiguracionService.js` y `test/t073_copiar_configuracion.test.js`.
- **Existentes:**
  - `src/Código.js`: las 3 funciones `admin*` al final;
  - `src/Repository.js`: solo si hace falta un método genérico para leer o sustituir una hoja de la lista;
  - `docs/PUESTA_EN_MARCHA.md`: un paso nuevo, «Copiar la configuración desde DEV», con las 3 funciones en orden.
- **No toques** el motor, la importación, las pantallas ni la seguridad de las API.
- **Informe y pruebas:** `logs/T-073/*`.

## Aceptación (`test/t073_copiar_configuracion.test.js`)
1. **Ida y vuelta:** se exporta una instalación con configuración variada y se importa en una vacía. Todas las hojas de la lista y las propiedades quedan iguales, fila a fila.
2. **Nunca datos:** después de importar, las hojas de datos del destino y `USUARIOS` están exactamente como antes (se comprueba con una captura antes y después). El JSON no contiene la clave de API, ni USUARIOS, ni ningún movimiento.
3. **Previsualizar no escribe** nada.
4. Con una **huella** distinta, o con la copia de seguridad fallando, **no se escribe nada**.
5. **Idempotencia:** importar dos veces deja lo mismo, y la segunda vez dice «sin cambios».
6. Una receta que apunta a un artículo que no está en el catálogo sale como **aviso** en la previsualización.
7. Después de importar, la instalación vacía clasifica igual: un CSV de ventas de prueba da la misma clasificación (seguida, no seguida, excluida, receta) en origen y destino.
8. Las 3 funciones exigen ser el **propietario** (`exigirPropietario_`).
9. `node test/run_all.js` con 0 fallos y sin debilitar ninguna prueba.

## Entrega
Trabaja seguido hasta terminar. Si te paras, al volver lee este ticket y `logs/T-073/informe.md` y sigue por donde ibas.

`logs/T-073/informe.md` lleva:
- un resumen de 5 líneas;
- la lista exacta de hojas y propiedades que se copian;
- `git status`;
- `git log --oneline -5`;
- **«Dudas»**, con TODO cambio no pedido o fuera de «Archivos previstos».

Commit y push de la rama. No fusiones ni despliegues.
