# Guía de uso diario

Esta guía explica lo que se hace cada día en Stock Light. Está pensada para el administrativo (ordenador) y para los comerciales (móvil). Las imágenes son de la vista previa con datos inventados: no hay ningún dato real.

## 1. Entrar

1. Abre en el móvil el **enlace personal** que te ha enviado el responsable. Es tuyo y no se comparte.
2. La primera vez, elige un **PIN de 4 a 6 cifras**. Después, escribe ese PIN cada vez que entres.
3. Para tenerlo a mano, abre el menú del navegador y elige **Añadir a pantalla de inicio**. Así entras como una app, sin buscar el enlace.
4. Si olvidas el PIN, pide al responsable un **enlace nuevo**. No hay forma de recuperar el PIN antiguo.

![Pantalla para escribir el PIN](guia/01-entrar-390.png)

## 2. Cada mañana (administrativo, ordenador)

1. En Hispatec, exporta el informe de **RECEPCIONES** (no el de entradas o compras) **del día** y el de **ventas hasta pasado mañana**: los albaranes de clientes con fecha de entrega llevan fecha de mañana o de pasado, y la app salta lo que ya está importado. No los abras ni los cambies: se importan tal cual. El responsable deja el CSV de ventas **depurado de ventas de otros almacenes** antes de pasarlo.
2. En Stock Light, entra en **Importar**. Arrastra los dos archivos a la vez o pulsa **Elegir archivos CSV**.
3. La app pone sola las recepciones antes que las ventas. Espera a que termine de leerlos y revisa la vista previa.
4. Revisa el resumen conjunto y pulsa **Importar todo** una sola vez. Si te has equivocado de archivo, pulsa **Limpiar** y vuelve a empezar.

![Vista previa de recepciones y ventas](guia/02-importar-1440.png)

La vista previa conjunta muestra los documentos nuevos y ya importados, las cajas que entran y salen, los pendientes, los albaranes modificados y los avisos. Las ventas se simulan después de las recepciones del lote, aunque hayas soltado primero el CSV de ventas.

Qué significa cada fila de la vista previa:

- **Albaranes nuevos / líneas listas:** se van a aplicar. El número grande indica las cajas que entran o salen.
- **Ya importados:** ese albarán ya estaba en la app y se salta. No se duplica.
- **Modificados en Hispatec:** el albarán ya existía, pero ahora trae otras líneas o cajas. Pasará a **Pendientes** para que decidas con la versión nueva.
- **Informes incompletos (`FALTA_EN_INFORME`):** el albarán ya existía y ahora viene con menos líneas pero sin cambios ni líneas nuevas. Se mantienen las líneas importadas y se avisa; si de verdad se borraron en Hispatec, corrígelo desde **Correcciones**.
- **Avisos de comprobación:** en la vista previa se avisa si faltan albaranes de venta ya importados dentro del rango del informe (posible informe filtrado), si una recepción ya importada dentro del rango de fechas ha desaparecido del informe, o si hay un recuento previo en una fecha igual o posterior a una venta nueva (riesgo de doble resta).
- **Sin stock:** la venta no tiene cajas suficientes. Queda pendiente y se aplicará sola cuando entre la recepción o el cambio que falta. En la imagen de abajo se ve una venta sin stock.
- **No se lleva:** la serie no cuenta, el artículo no se sigue o es un abono. No mueve stock.
- **Cliente excluido:** las ventas de ese cliente no pasan por el almacén. No cuentan.
- **Artículo sin decidir:** es la primera vez que aparece ese artículo. Irá a **Pendientes** para que elijas **Seguir** o **Ignorar**.

![Venta que queda pendiente por falta de stock](guia/02b-ventas-sin-stock-1440.png)

## 3. Cambios de confección (Cambiar)

Los cambios se registran **el mismo día**, sobre todo cuando se pasa de granel a 500 g. Así el stock y las partidas cuadran.

1. En la barra lateral, entra en **Cambios**. La pantalla se llama **Cambiar confección**.
2. En **1. Origen**, busca y elige la partida que vas a gastar. La app enseña primero las más antiguas: son las que deben salir antes.
3. En **2. Destino**, elige una **sugerencia habitual** si aparece (por ejemplo, «Rosa 500g · EPS 106 9x500»). La app calcula las cajas de destino con la proporción de veces anteriores. Puedes corregir las cajas a mano.
4. En **3. Destrío y fecha**, escribe las cajas que se pierden. Si no se pierde ninguna, pulsa **Sin destrío (0)**. Si cambias de envase, el destrío es obligatorio, pero **0 es un valor válido**.
5. Revisa la fecha y pulsa **Confirmar cambio**.
6. Si te has equivocado, en la pantalla de resultado pulsa **Deshacer**. Antes de deshacer se enseña qué cajas vuelven y qué partidas desaparecen.

![Cambiar confección con una sugerencia habitual](guia/03-cambiar-1440.png)

## 4. Destrío y ajustes

- **Desde una partida:** abre la partida y pulsa **Destrío**. El descuento se hace sobre esa partida concreta. En la misma pantalla tienes **Ajuste** para sumar o restar cajas por un recuento.
- **Desde la barra:** en el móvil, pulsa **Destrío** en la barra de acciones. Si no eliges partida, la app descuenta primero la más antigua (la que sale antes).
- Elige el **motivo** (Rotura, Podrido, Calidad, Recuento, Error de carga u Otro). Si eliges **Otro**, escribe una nota.
- Pulsa **Revisar** y, cuando esté correcto, **Confirmar destrío** o **Confirmar ajuste**.

![Registrar un destrío desde la barra](guia/04-destrio-390.png)

## 5. Pendientes

En **Pendientes** hay cuatro bloques:

1. **Ventas sin stock.** Se aplican solas cuando entra el stock que falta (una recepción o un cambio). Si acaba de entrar, pulsa **Reintentar ahora**.
2. **Artículos nuevos sin decidir.** Elige **Seguir este artículo** si quieres llevar su stock (y di en qué variedad va) o **Ignorarlo** si no se va a seguir.
3. **Albaranes cambiados en Hispatec.** Pulsa **Aplicar la versión nueva**. Se abre una vista previa con lo que se deshace, lo que se rehace y las ventas que pasarán a pendientes. Escribe el **motivo** y confirma. Si la versión no mueve stock, la app lo avisa en gris.
4. **Recepciones desaparecidas en Hispatec.** Recepciones ya importadas que dejan de aparecer dentro del rango del informe. Si ninguna partida tiene cajas vendidas, pulsa **Anular entrada**; si ya tiene cajas vendidas, revisa el aviso y pulsa **Marcar revisado** tras corregirla a mano.

![Pendientes con los tres bloques](guia/05-pendientes-1440.png)

## 6. Corregir un error

- **Si el error está en Hispatec** (una recepción o una venta): corrígelo en Hispatec y vuelve a importar el archivo. La app detecta el albarán como **Modificado en Hispatec** y te deja aplicar la versión nueva desde **Pendientes** con su vista previa y su motivo.
- **Si el error es de una operación hecha en la app** (un cambio, un destrío o un ajuste): entra en **Movimientos**, abre la operación y pulsa **Anular el cambio**, **Anular el destrío** o **Anular el ajuste**. Antes de confirmar se enseña qué vuelve y qué desaparece, y el motivo es obligatorio.
- No uses **Movimientos** para “arreglar” una recepción o una venta de Hispatec: para esas, corrige el archivo y reimporta.

![Vista previa antes de anular un cambio](guia/06-movimientos-1440.png)

## 7. Parte de la noche

1. Entra en **Parte** desde la barra lateral, desde el icono de luna del móvil o desde el botón **Parte de la noche** que hay junto a **Importar CSV** en el ordenador.
2. Revisa la tarjeta: arriba la fecha, la hora y el **gran total**; debajo cada familia con su subtotal y una línea por artículo y categoría (sin calibres). Las líneas a 0 salen en gris. Al final, **⚠ Sacar primero** si alguna familia lleva 4 días o más.
3. Pulsa **Compartir**:
   - en el **móvil** se abre la lista de aplicaciones (WhatsApp) con la **imagen** del parte y un texto corto;
   - en el **ordenador** se copia la imagen: pégala en WhatsApp Web (Ctrl+V);
   - si el navegador no deja ninguna de las dos, se **descarga la imagen** y la envías a mano.
4. **Copiar texto** copia el detalle por familia en texto, por si alguien prefiere texto. Compartir, copiar o descargar marcan el paso **Enviar el parte** del cierre.
5. Si aparece un aviso amarillo de **artículos sin línea configurada**, ese stock está contado en «Otros»: avisa al responsable para añadir la línea.
6. El correo del parte se envía solo por la noche (por defecto, a las 21:00) con la misma estructura.

![Parte de la noche en el móvil](guia/07-parte-390.png)

## 8. Comerciales (móvil)

1. Abre tu enlace y entra con el PIN.
2. En **Existencias** ves el total y las variedades. La fila muestra los calibres y una barra de antigüedad; el aviso **Sale primero** usa el umbral configurado.
3. Pulsa una variedad para abrir su ficha. El total, el reparto por calibre, el cuadro de días y la línea de partidas explican cuánto hay y de cuándo es. Pulsa una partida para abrir su detalle.
4. En el móvil, **Cambiar** y **Destrío** abren las operaciones para esa variedad. **Compartir** prepara una imagen y un texto breve.
5. Para buscar, escribe en el campo de Inicio o usa la búsqueda. Los resultados separan variedades, calibres, partidas y albaranes; en el ordenador, `/` abre la búsqueda y las flechas, Intro y Esc permiten recorrerla.

![Detalle de una variedad en el móvil](guia/08-comerciales-390.png)

## 9. Preguntas frecuentes

- **«La venta no descuenta.»** Mira en **Pendientes → Ventas sin stock**. Suele faltar la recepción o el cambio que la abastece. Cuando entre, se aplica sola; si ya ha entrado, pulsa **Reintentar ahora**.
- **«Sale un artículo raro.»** Está en **Pendientes → Artículos nuevos sin decidir**. Pulsa **Seguir este artículo** si lo vas a llevar o **Ignorarlo** si no. Así dejará de aparecer en futuras importaciones.
- **«El stock no cuadra con la cámara.»** Abre la partida y pulsa **Ajuste**, o abre la variedad en el ordenador y usa **Ajuste**. Elige **Recuento**, escribe las cajas que faltan o sobran, revisa y confirma. El motivo **Recuento** deja claro que es una diferencia de inventario.

![Ajuste de stock con motivo Recuento](guia/09-ajuste-390.png)

## 10. Cierre del día guiado

La tarjeta **Cierre del día · N de 6 · Siguiente: …** de Existencias y la entrada **Cierre del día** del menú abren la pantalla de cierre. Son seis pasos, en orden:

1. **Importar recepciones.** Se marca solo si hay una importación de recepciones confirmada hoy. Si hoy no hubo entradas, pulsa **Hoy no hubo entradas**.
2. **Importar ventas.** Igual, con el CSV de ventas.
3. **Cambios de confección y destrío del día.** Apunta los destríos y cambios en **Cambiar** o **Destrío**. Cuando estén todos, pulsa **Está todo apuntado**.
4. **Revisar pendientes.** No debe quedar ningún pendiente abierto. Si hay un albarán en espera, el panel dice qué artículo falta y cuántas cajas; suele resolverse apuntando el cambio de confección. El albarán entero espera, también sus líneas con stock.
5. **Cuadre de la noche.** Cuenta artículo por artículo en cada familia y confirma todas. Si llegas aquí con cambios o pendientes sin hacer, la app avisa: el cuadre saldría falso.
6. **Revisar descuadres (si hubo diferencias o confección bajo pedido).** La app cruza lo confeccionado para pedidos del día con lo que falta en cámara y propone confirmar las salidas de granel («Granel a confección»), avisos si falta conteo, posibles cajas mal puestas o diferencias sin explicar (destrío o error de conteo). Al confirmar no hay ventana extra: aparece una barra de **Deshacer** durante 10 segundos.
7. **Enviar el parte.** Copia el texto del parte o espera al correo de las 21:00. Si hubo confección confirmada ese día, el parte incluye la línea de resumen de granel confeccionado.

### Confección bajo pedido y recetas

Los artículos con **receta de confección** descuentan el origen de forma controlada al importar el CSV de ventas, según el modo configurado:

- **Fijo (`FIJO`):** al importar una venta sin stock suficiente, la app descuenta automáticamente los orígenes por prioridad y FIFO (`A_CONFECCION`) aplicando el rendimiento configurado (cajas de destino por caja de origen), crea las cajas de destino (`CONFECCION`) y aplica la venta. Si los orígenes no llegan, consume lo disponible y deja una **confección pendiente de origen** por lo que falte.
- **Preguntar (`PREGUNTAR`):** la venta entra y genera una **confección pendiente de origen** que se pregunta en el **paso 3 del cierre** («Cambios de confección») con una propuesta FIFO por prioridad y botones **Confirmar**, **Corregir** y **Descartar** (con motivo obligatorio). Los artículos marcados solo como `BAJO_PEDIDO` sin receta siguen este mismo comportamiento para que nada se cree de la nada en silencio.
- **Equivalente (`EQUIVALENTE`):** cuando un producto se factura con otra caja pero sale de la caja habitual, la venta consume primero el envase facturado y el resto 1:1 del envase equivalente sin crear confecciones artificiales.
- **Elegir origen (`PRIORIDAD` / `DISPONIBILIDAD`, con 2 o más orígenes):** por defecto los orígenes se consumen en el orden configurado (`Por orden`). Si eliges **Por disponibilidad**, la app reparte las cajas necesarias entre los orígenes directos sacando primero del que más stock tiene en ese momento hasta nivelarlos (desempatando por orden); si el stock directo no llega, lo que falte sigue por orden y cascada.

La vista previa de importación explica cada receta aplicada (incluido el reparto por disponibilidad y el stock previo de cada origen). El **paso 3 del cierre** no se puede dar por hecho mientras queden confecciones pendientes de ese día, y **Revisar descuadres** solo propone confección para cajas sin origen cubierto.

### Alta guiada de artículos y Ajustes · Productos y recetas

- **Alta guiada en Pendientes:** cuando entra un artículo nuevo (`Artículos nuevos sin decidir`) y pulsas **Seguir este artículo**, la app sugiere familia y tipo por coincidencia con las reglas existentes, permite crear un tipo nuevo con color de la paleta V3 (sin ámbar ni rojo). Si su primera aparición es una recepción, avisa al darlo de alta y en el **Resumen de la noche** de ese día para añadirlo a la plantilla del informe de salidas de Hispatec; si se vende sin haber entrado nunca, ofrece tres opciones sin marcar ninguna por defecto: crear una receta, marcarlo como bajo pedido sin origen o **Falta la recepción en Hispatec** (deja la venta como deuda que se salda sola al importar la recepción).
- **Ajustes · Productos y recetas (solo administrador):** desde **Ajustes → Productos y recetas** (o **Más → Productos y recetas** en móvil), el administrador puede gestionar familias, tipos con su color, reglas del parte y recetas. **Nueva receta** guía con cuatro preguntas (*¿Qué sale?*, *¿De qué sale?*, *¿Cuántas cajas salen de una?* y *¿Siempre del mismo origen o te pregunto?*) eligiendo siempre artículos y envases existentes; cuando añades dos o más orígenes, aparece el selector **Elegir origen** (*Por orden* / *Por disponibilidad*).

### Asistente del almacén («Pregúntale», revisión del día y órdenes con confirmación)

Desde la búsqueda global (`/` en el ordenador o el botón **Buscar** en el móvil), cualquier usuario con sesión puede hacer preguntas en lenguaje natural, por ejemplo «¿cuánto hay de Variedad Alfa GG?» o «¿de dónde ha salido el Producto Beta ayer?». Si el texto parece una pregunta, la primera fila ofrece **Preguntar al asistente**; al pulsar **Intro**, el panel muestra el avance («Mirando partidas…»), responde con los datos reales de las herramientas y añade debajo enlaces directos a la Ficha, la Partida, Movimientos, el albarán o Recetas.

**Revisión del día (en Cierre · paso 5 «Cuadre de la noche»):**
- Antes de hacer el cuadre, encargados y propietarios disponen del bloque **Revisión del día** con el botón **Revisar el día**.
- El asistente analiza en modo solo lectura los descuadres, los pendientes, los albaranes vecinos de la misma serie (grupajes), la cobertura de entregas para mañana y pasado, las confecciones pendientes y las novedades de catálogo, y guarda los hallazgos en `REVISIONES_IA` ordenados por gravedad (**ALTA**, **MEDIA**, **BAJA**).
- Cada hallazgo muestra enlaces directos a sus fuentes y, si sugiere una acción, el botón **Pedir esto**, que envía la frase al panel del asistente como si la hubiera escrito la persona (nunca ejecuta cambios por sí solo). Si el asistente está desactivado, el bloque lo indica y no estorba al cuadre.

**Órdenes con confirmación (encargados y propietarios):**
- En el panel **Pregúntale**, el encargado puede pedir en lenguaje normal un **cambio de confección**, un **ajuste de partida** (destrío, recuento, error de carga u otro) o una **anulación** de ajuste o cambio; el propietario (**ADMIN**) puede pedir además un **cambio de día de carga** de un albarán. El perfil comercial (**CONSULTA**) es siempre de solo lectura y no ve tarjetas de órdenes.
- **El asistente nunca modifica el stock por sí solo** (aunque se le diga «hazlo sin preguntar»): solo guarda una propuesta pendiente en `ORDENES_IA` y muestra una tarjeta con el resumen y la tabla **Antes / Después**.
- Solo la persona que pidió la orden puede pulsar **Confirmar** o **Rechazar**, una sola vez y en un plazo de **15 minutos**. Al confirmar, el servidor vuelve a comprobar que los datos de partida no hayan cambiado y ejecuta la operación exacta guardada en el servidor con el rastro `AGENTE:<id_orden>` en las observaciones y un enlace directo a **Movimientos**. Si algo cambió entre medias, la confirmación se detiene con «Los datos han cambiado; vuelve a pedirla».

**Cómo activarlo (solo propietario/administrador):**
1. Abre el proyecto en el **editor de Google Apps Script** → **Configuración del proyecto** (rueda dentada) → **Propiedades de secuencia de comandos**.
2. Añade la propiedad `ANTHROPIC_API_KEY` con la clave de tu cuenta de Anthropic y guarda. La clave nunca se guarda desde la pantalla de la app ni se sube al repositorio.
3. En Stock Light, abre **Ajustes → Asistente** (o **Más → Asistente** en el móvil), activa el interruptor **Activar asistente**, elige el **Modelo** de consultas, el **Modelo de revisión del día** (por defecto Sonnet) y revisa el **tope mensual** en USD (por defecto, 20 USD; mientras esté en `NO`, el asistente responde «El asistente no está activado» sin realizar llamadas externas).
4. En la misma pantalla puedes consultar en todo momento el **gasto del mes** y el número de preguntas registradas. Si se alcanza el tope mensual, el asistente deja de llamar a la API automáticamente hasta el mes siguiente o hasta que subas el tope.

### Panel «Fiabilidad» (cuándo dejar el Excel)

En la parte superior de **Cierre** aparece una línea fija con la racha actual (**«Fiabilidad · N de 7 noches»**) y un punto por cada noche (verde si cumple, rojo si falla, gris si no hay dato). Cuando se alcanzan **7 noches seguidas en regla**, muestra **«7 de 7: ya podéis dejar el Excel»**.

Al tocar **Ver detalle** (o desde **Ajustes → Fiabilidad** / **Más → Fiabilidad**), se abre el histórico diario (hasta 60 días) con el gráfico del porcentaje de diferencia frente al umbral del 1 % y el estado de las cuatro condiciones de cada noche:
1. **Diferencia total** menor o igual al **1 %** sobre las cajas contadas.
2. **Familias**: ninguna familia con más de **5 cajas** de diferencia sin causa explicada.
3. **Pendientes**: ningún pendiente abierto con más de **24 horas** al final de ese día.
4. **Duración del cierre**: **10 minutos** o menos entre el primer y el último paso del cierre (si faltan horas, aparece como *sin dato* y la noche no suma a la racha).

Los días con albaranes importados pero sin cuadre rompen la racha; los festivos o domingos sin albaranes ni cuadre no la rompen ni la suman.

Para explicar una diferencia, despliega cualquier noche y, en las líneas sin causa, elige una de las causas de la lista (**Envase o artículo mal puesto en Hispatec**, **Grupaje o día de carga**, **Confección sin apuntar**, **Error de carga**, **El recuento anterior estaba mal**, **Configuración de la app** u **Otra** con nota obligatoria) y pulsa **Guardar causa**. Esto solo anota el motivo en el cuadre y nunca modifica el stock.

El contador del menú se actualiza solo. Si un dato cambia (por ejemplo, entra un pendiente nuevo), el paso vuelve a **Pendiente**. Los pasos automáticos no se marcan a mano; solo se marcan **Hoy no hubo entradas**, **Está todo apuntado** y el envío del parte.


- **Navegación (V2):** en el móvil tienes una barra inferior de cristal con 4 destinos: **Inicio · Parte · Movimientos · Más** (donde **Más** abre la hoja inferior con Importar, Cierre del día, Cuadre, Revisar descuadres, Cambiar, Destrío, Pendientes, Buscar y Salir). En la ficha de una variedad, la barra inferior se oculta para dejar sitio a las acciones rápidas (**Cambiar · Destrío · Compartir**). En el ordenador, la barra superior muestra la marca a la izquierda, los destinos en el centro y el acceso rápido a la búsqueda (`/` o `Ctrl+K`) a la derecha.
- **Diseño V3 (Inicio, Ficha y Parte):** sin tarjetas, con color propio por tipo de producto y la barra común (largo proporcional, color por tipo y tonos por calibre o fecha). En el móvil la barra inferior incluye acceso directo a **Cierre** con su contador (`N/6`): **Inicio · Parte · Movimientos · Cierre · Más**. En Inicio, las familias con varios tipos se despliegan en el sitio para ver cada tipo con sus calibres; en el Parte solo se muestran por defecto las líneas con cajas (con botón «Mostrar N sin stock»), mientras que el texto copiado y la imagen compartida siguen saliendo completos.
- **Diseño V3 (resto de pantallas y monitores panorámicos):** Movimientos, Cierre, Cambiar, Importar, Cuadre, Descuadres, Pendientes, Destrío, Partida y Búsqueda usan el mismo diseño plano sin tarjetas, nombres cortos y legibles, y color por tipo. La carga de **Stock inicial** pasa al menú **Ajustes** (solo para el administrador). En pantallas anchas (`≥ 1.600 px`), Inicio muestra tres columnas con la ficha de la familia seleccionada en el centro (navegable con `↑`, `↓` e `Intro`), Ficha muestra tres columnas, Movimientos abre el detalle fijo a la derecha, y el Parte se organiza en 2 columnas (`3` desde `2.200 px`). Las tareas de una sola columna (Cuadre, Cambiar e Importar) siguen centradas para facilitar la lectura.
- **Existencias (Inicio por días):** arriba ves la fecha del día, la hora del dato («Datos de las HH:MM»), la cifra total de cajas con su variación del día y la línea de stock (7 d por defecto, 30 d y Campaña). Debajo tienes el buscador, los accesos recientes, **Sacar primero** (variedades con partidas ≥ umbral de días), la lista de **Variedades** y la tabla **Últimos días** (con columnas separadas para **Cambios** y **Ajustes**). Tocar cualquier fila de la tabla abre **Movimientos** filtrado por ese día con su resumen arriba.
- **Ventas con fecha de entrega (día de carga):** para los clientes configurados en `CLIENTES_FECHA_ENTREGA`, la app deduce el día de carga mirando los albaranes vecinos de la misma serie (en el mismo CSV y en `DOCUMENTOS`); si no hay vecinos válidos, aplica la regla del día anterior (saltando el domingo al sábado). La vista previa muestra una línea por albarán afectado («Albarán N, entrega dd/mm → se apunta el dd/mm (va con el M)») y avisa si el CSV solo llega hasta hoy. Para corregir un albarán ya importado sin tocar el FIFO, el administrador dispone de `apiCambiarDiaCarga(serie, numero, dia)`.
- Las recepciones y las ventas se importan juntas; la app pone el orden.
- Un albarán no se borra: se corrige en Hispatec y se aplica la versión nueva.
- Los cambios, destríos y ajustes se pueden deshacer desde **Movimientos**, siempre con vista previa y motivo.
- El parte se copia tal cual; no hace falta retocarlo.

### Arreglar lo que no cuadra hablando con el asistente (T-067)

Las entradas y salidas de Hispatec se suben sin depurar. Cuando algo no cuadra suele ser un ajuste de configuración (envase cruzado, receta o artículo que no se sigue). En lugar de editar hojas, puedes resolverlo hablando con el asistente (**la IA propone, el servidor simula las cifras y tú confirmas**):

- **Revisión automática de desajustes (en Cierre → Revisión del día):** el servidor detecta candidatos con sus albaranes, cajas y fechas de prueba:
  - **Envase cruzado:** deuda o venta sin stock en un envase cuando el mismo artículo tiene cajas en otro envase sin receta entre ambos → pulsa **Prepáralo** para que el asistente prepare una equivalencia 1:1.
  - **Sin entradas en 30 días:** artículo seguido con ventas recientes pero sin entradas ni stock → pulsa **Prepáralo** para marcarlo como no seguido (`IGNORAR`).
  - **Deuda compensable:** deudas abiertas que ya tienen stock o receta para saldarse → pulsa **Prepáralo** para preparar el saldado.
  - Si un aviso es normal («no, eso está bien»), pulsa **No, está bien** (o pídeselo al asistente) y quedará descartado para ese artículo y envase.
- **Ejemplo real (Volley):**
  1. Entran 40 cajas de *Volley* en envase `60x40x11` y las ventas llegan facturadas en `40x30x11`, dejando 12 cajas de deuda.
  2. La **Revisión del día** detecta `ENVASE_CRUZADO` mostrando los albaranes y cajas de deuda. Pulsas **Prepáralo** (o escribes: *«Pon equivalencia en Volley de 60x40x11 a 40x30x11 desde el 03/12»*).
  3. El asistente simula en memoria y enseña una tarjeta con el resumen, la fila **Efecto: Salda 1 deuda · quedan 0** y la tabla **Antes / Después** con las cajas reales de cada envase.
  4. Al pulsar **Confirmar**, el servidor crea la receta equivalente y concilia esas deudas exactamente como indicaba la simulación.
- **Permisos:** crear equivalencias, recetas nuevas o dejar de seguir artículos (`NO_SEGUIR`) está reservado al administrador (**ADMIN**). Encargados (**ENCARGADO**) y administradores pueden preparar el saldado de deudas que ya tienen origen y descartar hallazgos de revisión. El perfil comercial (**CONSULTA**) nunca ve tarjetas ni botones de escritura.

## Autoauditoría diaria (T-068)

La app revisa sola la coherencia del inventario al terminar cada importación confirmada y todas las noches a las **23:30**, sin tocar el stock (solo escribe su historial en la hoja `AUDITORIA`). El resultado aparece arriba del todo en el **Resumen de la noche** y, si hay un error grave (**ROJO**), también como primera línea en el bloque **Pendiente** de **Inicio** y por correo a las **07:30**.

### Errores del sistema (**ROJO**) — qué hacer
No hagas ajustes manuales hasta revisar la causa con el responsable:
- **Consistencia del libro y capas (`R1_CONSISTENCIA`)**: las capas FIFO o el stock actual no coinciden con la reconstrucción desde `MOVIMIENTOS`.
- **Integridad de capas FIFO (`R2_CAPAS`)**: alguna capa tiene `iniciales − consumidas ≠ restantes`, restantes negativos o consumos que no suman `cajas_consumidas`.
- **Stock actual frente al libro (`R3_LIBRO`)**: un artículo + envase tiene en `STOCK_ACTUAL` una cifra distinta a la suma con signo de sus movimientos confirmados.
- **Cuenta diaria de campaña (`R4_CUENTA_DIA`)**: en algún día de `serie_campana`, `stock anterior + entradas − salidas + confección neta + ajustes ≠ stock`.
- **Contadores de importaciones (`R5_IMPORTACIONES`)**: una importación reciente tiene un número de líneas distinto a la suma de sus contadores por estado.

### Avisos para mirar (**ÁMBAR**) — qué hacer
No son errores del programa, pero avisan de posibles descuadres con el almacén:
- **Deudas de más de 48 h (`A1_DEUDAS_VIEJAS`)**: revisa si falta importar compras o asignar el origen de la confección en el cierre.
- **Peso por caja anómalo (`A2_KG_POR_CAJA`)**: el peso medio por caja se desvía más de un 35 % de lo habitual; revisa el albarán por si tiene un envase equivocado en Hispatec.
- **Ajustes repetidos (`A3_AJUSTES_REPETIDOS`)**: una variedad acumula 3 o más ajustes manuales en 7 días; revisa si falta una receta, equivalencia o paso de carga.
- **Albaranes cambiados en Hispatec (`A4_MODIFICADOS_ERP`)**: albaranes pendientes de revisar desde hace más de 2 días; ábrelos en **Importar → Pendientes**.
- **Capacidad del libro (`A5_CELDAS`)**: el libro de Google Sheets supera el 60 % del límite de 10.000.000 de celdas; avisa al responsable para archivar histórico antiguo.
- **Sin importar ventas (`A6_SIN_IMPORTAR`)**: en día laborable, han pasado más de 30 horas sin importar ningún CSV de ventas; comprueba si falta la carga de Hispatec.

