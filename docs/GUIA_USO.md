# Guía de uso diario

Esta guía explica lo que se hace cada día en Stock Light. Está pensada para el administrativo (ordenador) y para los comerciales (móvil). Las imágenes corresponden a pantallas con datos inventados: no hay ningún dato real.

## 1. Entrar

1. Abre el enlace de Stock Light desde cualquier dispositivo (móvil, ordenador o tableta). El
   enlace es el mismo para todos y se puede guardar en favoritos o en la pantalla de inicio.
2. Escribe tu **usuario** y tu **contraseña** y pulsa **Entrar**. La primera vez que entras
   con una contraseña provisional, la app te pedirá elegir tu contraseña definitiva (mínimo
   8 caracteres).
3. Si estás en tu propio móvil u ordenador, puedes marcar **Recordar este dispositivo 30 días**
   para no escribir la contraseña cada vez. No la marques en un ordenador compartido.
4. Para cambiar tu contraseña en cualquier momento, pulsa **Contraseña** en la barra superior
   (o **Cambiar contraseña** en **Más** desde el móvil).
5. Si olvidas tu contraseña, pide al responsable que te ponga una nueva desde
   **Configuración → Usuarios**.

![Pantalla para escribir el PIN](guia/01-entrar-390.png)

## 2. Cada mañana (administrativo, ordenador)

1. En Hispatec, exporta el informe de **RECEPCIONES** (no el de entradas o compras) **del día** y el de **ventas hasta pasado mañana**: los albaranes de clientes con fecha de entrega llevan fecha de mañana o de pasado, y la app salta lo que ya se ha pasado. No los abras ni los cambies: se pasan tal cual. El responsable deja el archivo de ventas **depurado de ventas de otros almacenes** antes de pasarlo.
2. En Stock Light, entra en **Pasar informes**. Arrastra los dos archivos a la vez o pulsa **Elegir archivos**.
3. La app pone solas las recepciones antes que las ventas. Espera a que termine de leerlos y revisa la pantalla de **Revisar antes de pasar**.
4. Revisa el resumen conjunto y pulsa **Pasar todo** una sola vez. Si te has equivocado de archivo, pulsa **Limpiar** y vuelve a empezar.

![Revisar antes de pasar recepciones y ventas](guia/02-importar-1440.png)

La pantalla conjunta de **Revisar antes de pasar** muestra los documentos nuevos y los ya pasados, las cajas que entran y salen, lo que queda **Por decidir**, los albaranes cambiados en Hispatec y los avisos. Las ventas se simulan después de las recepciones del lote, aunque hayas soltado primero el archivo de ventas.

Qué significa cada fila al revisar antes de pasar:

- **Albaranes nuevos / líneas listas:** se van a aplicar. El número grande indica las cajas que entran o salen.
- **Ya pasados:** ese albarán ya estaba en la app y se salta. No se duplica.
- **Cambiados en Hispatec:** el albarán ya existía, pero ahora trae otras líneas o cajas. Pasará a **Por decidir** para que decidas con la versión nueva.
- **Informes incompletos (No viene en el informe):** el albarán ya existía y ahora viene con menos líneas pero sin cambios ni líneas nuevas. Se mantienen las líneas pasadas y se avisa; si de verdad se borraron en Hispatec, corrígelo desde **Historial**.
- **Avisos de comprobación:** se avisa si faltan albaranes de venta ya pasados dentro del rango del informe (posible informe filtrado), si una recepción ya pasada dentro del rango de fechas ha sido **borrada en Hispatec**, o si ya se contó antes en una fecha igual o posterior a una venta nueva (riesgo de restar dos veces).
- **Vendido sin stock apuntado:** la venta no tiene cajas suficientes. Queda a la espera y se aplicará sola cuando entre la recepción o el cambio que falta. En la imagen de abajo se ve una venta sin stock apuntado.
- **No se controla:** la serie no cuenta, el artículo no se controla o es un abono. No mueve stock.
- **Cliente excluido:** las ventas de ese cliente no pasan por el almacén. No cuentan.
- **Artículo por decidir:** es la primera vez que aparece ese artículo. Irá a **Por decidir** para que elijas **Se controla** o **Ignorar**.

![Venta sin stock apuntado](guia/02b-ventas-sin-stock-1440.png)

## 3. Cambios (confección, calibre y caja)

Los cambios se registran **el mismo día**, sobre todo cuando se pasa de granel a 500 g. Así el stock y las partidas coinciden.

1. En la barra lateral, entra en **Cambiar**. La pantalla se llama **Cambiar** (confección, cambio de calibre, cambio de caja o destrío).
2. En **1. Origen**, busca y elige la partida que vas a gastar. La app enseña primero las más antiguas (**lo más antiguo primero**): son las que deben salir antes.
3. En **2. Destino**, elige una **sugerencia habitual** si aparece (por ejemplo, «Rosa 500g · EPS 106 9x500»). La app calcula las cajas de destino con la proporción de veces anteriores. Puedes corregir las cajas a mano.
4. En **3. Destrío y fecha**, escribe las cajas que se pierden. Si no se pierde ninguna, pulsa **Sin destrío (0)**. Si cambias de envase, el destrío es obligatorio, pero **0 es un valor válido**.
5. Revisa la fecha y pulsa **Confirmar cambio**.
6. Si te has equivocado, en la pantalla de resultado pulsa **Deshacer**. Antes de deshacer se enseña qué cajas vuelven y qué partidas desaparecen.

![Cambiar con una sugerencia habitual](guia/03-cambiar-1440.png)

## 4. Destrío y correcciones

- **Desde una partida:** abre la partida y pulsa **Destrío**. El descuento se hace sobre esa partida concreta. En la misma pantalla tienes **Corrección** para sumar o restar cajas al contar.
- **Desde la barra:** en el móvil, pulsa **Destrío** en la barra de acciones. Si no eliges partida, la app descuenta primero la más antigua (**lo más antiguo primero**).
- Elige el **motivo** (Rotura, Podrido, Calidad, Contar, Error al apuntar u Otro). Si eliges **Otro**, escribe una nota.
- Pulsa **Revisar** y, cuando esté correcto, **Confirmar destrío** o **Confirmar corrección**.

![Registrar un destrío desde la barra](guia/04-destrio-390.png)

## 5. Por decidir

En **Por decidir** hay cuatro bloques:

1. **Vendido sin stock apuntado.** Se aplican solas cuando entra el stock que falta (una recepción o un cambio). Si acaba de entrar, pulsa **Reintentar ahora**.
2. **Artículos nuevos por decidir.** Elige **Seguir este artículo** si quieres controlar su stock (y di en qué variedad va) o **Ignorarlo** si **No se controla**.
3. **Albaranes cambiados en Hispatec.** Pulsa **Aplicar la versión nueva**. Se abre **Revisar antes de pasar** con lo que se deshace, lo que se rehace y las ventas que quedarán sin stock apuntado. Escribe el **motivo** y confirma. Si la versión no mueve stock, la app lo avisa en gris.
4. **Recepciones borradas en Hispatec.** Recepciones ya pasadas que dejan de venir dentro del rango del informe. Si ninguna partida tiene cajas vendidas, pulsa **Anular entrada**; si ya tiene cajas vendidas, revisa el aviso y pulsa **Marcar revisado** tras corregirla a mano.

![Por decidir con sus bloques](guia/05-pendientes-1440.png)

## 6. Corregir un error

- **Si el error está en Hispatec** (una recepción o una venta): corrígelo en Hispatec y vuelve a pasar el archivo. La app detecta el albarán como **Cambiado en Hispatec** y te deja aplicar la versión nueva desde **Por decidir**, revisando antes los cambios y poniendo motivo.
- **Si el error es de una operación hecha en la app** (un cambio, un destrío o una corrección): entra en **Historial**, abre el apunte y pulsa **Anular el cambio**, **Anular el destrío** o **Anular la corrección**. Antes de confirmar se enseña qué vuelve y qué desaparece, y el motivo es obligatorio.
- No uses **Historial** para “arreglar” una recepción o una venta de Hispatec: para esas, corrige el archivo y vuelve a pasar el informe.

![Revisar antes de anular un cambio](guia/06-movimientos-1440.png)

## 7. Parte de la noche

1. Entra en **Parte** desde la barra lateral, desde el icono de luna del móvil o desde el botón **Parte de la noche** que hay junto a **Pasar informes** en el ordenador.
2. Revisa la tarjeta: arriba la fecha, la hora y el **gran total**; debajo cada familia con su subtotal y una línea por artículo y categoría (sin calibres). Las líneas a 0 salen en gris. Al final, **⚠ Sacar primero** si alguna familia lleva 4 días o más.
3. Pulsa **Compartir**:
   - en el **móvil** se abre la lista de aplicaciones (WhatsApp) con la **imagen** del parte y un texto corto;
   - en el **ordenador** se copia la imagen: pégala en WhatsApp Web (Ctrl+V);
   - si el navegador no deja ninguna de las dos, se **descarga la imagen** y la envías a mano.
4. **Copiar texto** copia el detalle por familia en texto, por si alguien prefiere texto. Compartir, copiar o descargar marcan el paso **Enviar el parte** del cierre.
5. Si aparece un aviso amarillo (**Para revisar**) de **artículos sin línea configurada**, ese stock está contado en «Otros»: avisa al responsable para añadir la línea.
6. El correo del parte se envía solo por la noche (por defecto, a las 21:00) con la misma estructura.

![Parte de la noche en el móvil](guia/07-parte-390.png)

## 8. Comerciales (móvil)

1. Abre el enlace de Stock Light y entra con tu usuario y contraseña.
2. En **Inicio** (móvil) ves arriba el día, la hora de los datos y el total, y justo debajo las variedades con sus cajas y barra de color. Pulsa una variedad para ver su reparto por tipo, antigüedad y partidas, o pulsa **Abrir la ficha** para ver el detalle completo. Debajo de las variedades quedan plegados **Sacar primero**, **Por decidir** (que sube arriba y se abre solo si hay un aviso importante) y **Cuenta del día y gráfico**.
3. Pulsa una variedad para abrir su ficha. El total, el reparto por calibre, el cuadro de días y la línea de partidas explican cuánto hay y de cuándo es. Pulsa una partida para abrir su detalle.
4. En el móvil, **Cambiar** y **Destrío** abren las operaciones para esa variedad. **Compartir** prepara una imagen y un texto breve.
5. Para buscar, escribe en el campo de Inicio o usa la búsqueda. Los resultados separan variedades, calibres, partidas y albaranes; en el ordenador, `/` abre la búsqueda y las flechas, Intro y Esc permiten recorrerla.

![Detalle de una variedad en el móvil](guia/08-comerciales-390.png)

## 9. Preguntas frecuentes

- **«La venta no descuenta.»** Mira en **Por decidir → Vendido sin stock apuntado**. Suele faltar la recepción o el cambio que la abastece. Cuando entre, se aplica sola; si ya ha entrado, pulsa **Reintentar ahora**.
- **«Sale un artículo raro.»** Está en **Por decidir → Artículos nuevos por decidir**. Pulsa **Seguir este artículo** si lo vas a controlar o **Ignorarlo** si no. Así dejará de salir las próximas veces que pases informes.
- **«El stock no coincide con la cámara.»** Abre la partida y pulsa **Corrección**, o abre la variedad en el ordenador y usa **Corrección**. Elige **Contar**, escribe las cajas que faltan o sobran, revisa y confirma. El motivo **Contar** deja claro que es una diferencia al contar en cámara.

![Corrección de stock con motivo Contar](guia/09-ajuste-390.png)

## 10. Cierre del día guiado

La tarjeta **Cierre de hoy · N de 3** de Existencias y la entrada **Cierre** del menú abren la pantalla de cierre. Los pasos van en orden:

1. **Pasar los informes de entradas y salidas.** Se marca solo cuando están pasadas las recepciones y las ventas de hoy. Si hoy no hubo entradas, pulsa **Hoy no hubo entradas**.
2. **Resumen de la noche.** Muestra los totales del día, las ventas **sin stock apuntado** abiertas y cubiertas hoy, las confesiones deducidas y los avisos. Al revisarlo, pulsa **Revisado** (también tienes **Revisión del día (IA)**).
3. **Enviar el parte.** Copia el texto del parte, compártelo o espera al correo de las 21:00. Si hubo confección confirmada ese día, el parte incluye la línea de resumen de granel confeccionado.
- Además, en **Durante el día** puedes anotar destríos y resolver dudas de **¿De dónde salió?** (confecciones que **se hacen para el pedido**).
- En **Configuración → Herramientas** tienes **Contar** (contar artículo por artículo en cada familia) y **Diferencias** (revisar diferencias al contar y salidas de granel para pedidos). Al confirmar desde **Diferencias**, aparece una barra de **Deshacer** durante 10 segundos.

### Confección que se hace para el pedido y recetas

Los artículos con **receta de confección** descuentan el origen de forma controlada al pasar el informe de ventas, según el modo configurado:

- **Fijo:** al pasar una venta sin stock suficiente, la app descuenta automáticamente los orígenes por prioridad y **lo más antiguo primero** aplicando las **cajas que salen de una** configuradas, crea las cajas de destino y aplica la venta. Si los orígenes no llegan, consume lo disponible y deja un aviso **¿De dónde salió?** por lo que falte.
- **Preguntar:** la venta entra y genera un aviso **¿De dónde salió?** que se pregunta en el **cierre** con una propuesta **lo más antiguo primero** por prioridad y botones **Confirmar**, **Corregir** y **Descartar** (con motivo obligatorio). Los artículos marcados como **Se hace para el pedido** sin receta siguen este mismo comportamiento para que nada se cree de la nada en silencio.
- **Misma mercancía, otra caja:** cuando un producto se factura con otra caja pero sale de la caja habitual, la venta consume primero el envase facturado y el resto 1:1 del envase equivalente sin crear confecciones artificiales.
- **Elegir origen (con 2 o más orígenes):** por defecto los orígenes se consumen en el orden configurado (*Por orden*). Si eliges **Por disponibilidad**, la app reparte las cajas necesarias entre los orígenes directos sacando primero del que más stock tiene en ese momento hasta nivelarlos (desempatando por orden); si el stock directo no llega, lo que falte sigue por orden.

Al **Revisar antes de pasar** se explica cada receta aplicada (incluido el reparto por disponibilidad y el stock previo de cada origen).

### Alta guiada de artículos y Configuración · Productos y recetas

- **Alta guiada en Por decidir:** cuando entra un artículo nuevo (**Artículos nuevos por decidir**) y pulsas **Seguir este artículo**, la app sugiere familia y tipo por coincidencia con las reglas existentes y permite crear un tipo nuevo con color seguro (sin ámbar ni rojo). Si su primera aparición es una recepción, avisa al darlo de alta y en el **Resumen de la noche** de ese día para añadirlo a la plantilla del informe de salidas de Hispatec; si se vende sin haber entrado nunca, ofrece tres opciones sin marcar ninguna por defecto: crear una receta, marcarlo como **Se hace para el pedido** sin origen o **Falta la recepción en Hispatec** (deja la venta en espera y se cubre sola al pasar la recepción).
- **Configuración → Productos y recetas (solo administrador):** desde **Configuración → Productos y recetas** (o **Más → Productos y recetas** en móvil), el administrador puede gestionar familias, tipos con su color, reglas del parte y recetas. **Nueva receta** guía con cuatro preguntas (*¿Qué sale?*, *¿De qué sale?*, *¿Cuántas cajas salen de una?* y *¿Siempre del mismo origen o te pregunto?*) eligiendo siempre artículos y envases existentes; cuando añades dos o más orígenes, aparece el selector **Elegir origen** (*Por orden* / *Por disponibilidad*).

### Asistente del almacén («Pregúntale», revisión del día y órdenes con confirmación)

Desde la búsqueda global (`/` en el ordenador o el botón **Buscar** en el móvil), cualquier usuario con sesión puede hacer preguntas en lenguaje natural, por ejemplo «¿cuánto hay de Variedad Alfa GG?» o «¿de dónde ha salido el Producto Beta ayer?». Si el texto parece una pregunta, la primera fila ofrece **Preguntar al asistente**; al pulsar **Intro**, el panel muestra el avance («Mirando partidas…»), responde con los datos reales de las herramientas en lenguaje de almacén y añade debajo enlaces directos a la Ficha, la Partida, Historial, el albarán o Recetas.

**Revisión del día (en Cierre · Resumen de la noche):**
- Encargados y propietarios disponen del botón **Revisión del día (IA)**.
- El asistente analiza en modo solo lectura las diferencias, lo que está **Por decidir**, los albaranes vecinos de la misma serie (grupajes), la cobertura de entregas para mañana y pasado, las confecciones **¿De dónde salió?** y las novedades de catálogo, y guarda los hallazgos en el historial de revisiones ordenados por importancia (**ALTA**, **MEDIA**, **BAJA**).
- Cada hallazgo muestra enlaces directos a sus fuentes y, si sugiere una acción, el botón **Pedir esto** o **Prepáralo**, que envía la frase al panel del asistente como si la hubiera escrito la persona (nunca ejecuta cambios por sí solo). Si el asistente está desactivado, el bloque lo indica y no estorba al cierre.

**Órdenes con confirmación (encargados y propietarios):**
- En el panel **Pregúntale**, el encargado puede pedir en lenguaje normal un **cambio**, una **corrección de partida** (destrío, contar, error al apuntar u otro) o una **anulación** de corrección o cambio; el propietario puede pedir además un **cambio de día de carga** de un albarán. El perfil comercial es siempre de solo lectura y no ve tarjetas de órdenes.
- **El asistente nunca modifica el stock por sí solo** (aunque se le diga «hazlo sin preguntar»): solo deja la propuesta preparada y muestra una tarjeta con el resumen y la tabla **Antes / Después**.
- Solo la persona que pidió la orden puede pulsar **Confirmar** o **Rechazar**, una sola vez y en un plazo de **15 minutos**. Al confirmar, el servidor vuelve a comprobar que los datos no hayan cambiado y ejecuta la operación exacta con un enlace directo a **Historial**. Si algo cambió entre medias, la confirmación se detiene con «Los datos han cambiado; vuelve a pedirla».

**Cómo activarlo (solo propietario/administrador):**
1. Abre el proyecto en el **editor de Google Apps Script** → **Configuración del proyecto** (rueda dentada) → **Propiedades de secuencia de comandos**.
2. Añade la propiedad `ANTHROPIC_API_KEY` con la clave de tu cuenta de Anthropic y guarda. La clave nunca se guarda desde la pantalla de la app ni se sube al repositorio.
3. En Stock Light, abre **Configuración → Asistente** (o **Más → Asistente** en el móvil), activa el interruptor **Activar asistente**, elige el **Modelo** de consultas, el **Modelo de revisión del día** (por defecto Sonnet) y revisa el **tope mensual** en USD (por defecto, 20 USD; mientras esté desactivado, el asistente responde «El asistente no está activado» sin realizar llamadas externas).
4. En la misma pantalla puedes consultar en todo momento el **gasto del mes** y el número de preguntas registradas. Si se alcanza el tope mensual, el asistente deja de llamar a la API automáticamente hasta el mes siguiente o hasta que subas el tope.

### Panel «Fiabilidad» (cuándo dejar el Excel)

En la parte superior de **Cierre** aparece una línea fija con la racha actual (**«Fiabilidad · N de 7 noches»**) y un punto por cada noche (verde si cumple, rojo si falla, gris si no hay dato). Cuando se alcanzan **7 noches seguidas en regla**, muestra **«7 de 7: ya podéis dejar el Excel»**.

Al tocar **Ver detalle** (o desde **Configuración → Fiabilidad** / **Más → Fiabilidad**), se abre el histórico diario (hasta 60 días) con el gráfico del porcentaje de diferencia frente al umbral del 1 % y el estado de las cuatro condiciones de cada noche:
1. **Diferencia total** menor o igual al **1 %** sobre las cajas contadas.
2. **Familias**: ninguna familia con más de **5 cajas** de diferencia sin causa explicada.
3. **Por decidir**: nada antiguo por decidir con más de **24 horas** al final de ese día.
4. **Duración del cierre**: **10 minutos** o menos entre el primer y el último paso del cierre (si faltan horas, aparece como *sin dato* y la noche no suma a la racha).

Los días con albaranes pasados pero sin haber contado rompen la racha; los festivos o domingos sin albaranes ni conteo no la rompen ni la suman.

Para explicar una diferencia, despliega cualquier noche y, en las líneas sin causa, elige una de las causas de la lista (**Envase o artículo mal puesto en Hispatec**, **Grupaje o día de carga**, **Confección sin apuntar**, **Error al apuntar**, **Al contar antes estaba mal**, **Configuración de la app** u **Otra** con nota obligatoria) y pulsa **Guardar causa**. Esto solo anota el motivo y nunca modifica el stock.

### Leer hoja del muelle (en pruebas)

Desde **Configuración → Leer hoja** (en el ordenador) o **Más → Leer hoja** (en el móvil), encargados y administradores pueden fotografiar o elegir varias hojas de papel del muelle a la vez:

1. **Lectura en dos pasos:** el navegador endereza cada hoja, prepara las láminas de recortes y la hoja completa y las envía a **Claude** (doble lectura en paralelo). Si eliges varias fotos mezcladas, se leen todas seguidas y un fallo en una no detiene a las demás; si una foto está repetida, se lee una sola vez.
2. **Orden automático de revisión:** al terminar de leer, la app ordena las hojas por **fecha** (las que no tienen fecha legible al final), dentro del día en orden **Entrada → Cambios → Carga** (según el QR) y después por **número de hoja**.
3. **Revisión guiada:** arriba aparecen los avisos, la cabecera (fecha, agricultor con su nombre y número de hoja) y **lo dudoso primero en ámbar**, con su recorte y botones de un toque para elegir entre las dos lecturas. Mientras quede un dato dudoso sin tocar, el botón **Guardar hoja** permanece desactivado. Puedes corregir cualquier casilla, quitar una fila tachada (**No contar esta fila**) o añadir una fila manual mientras ves la suma de cajas al día.
4. **Confirmación y comprobaciones:** al pulsar **Guardar hoja**, el servidor repite todas las comprobaciones. Si hay avisos (por ejemplo agricultor fuera de la chuleta, kilos por caja fuera de lo normal o hoja repetida), los enseña con **Guardar de todos modos**. Si la IA está apagada, sin clave o al tope mensual, la pantalla muestra los recortes con las casillas vacías para escribir a mano y guardar igual.
5. **Hojas guardadas (7 días):** debajo se ven las hojas confirmadas de los últimos 7 días con el botón **Anular** (con motivo obligatorio) y la métrica de acierto, errores sin aviso y coste medio por hoja. El modelo de lectura de hojas (`HOJAS_MODELO`) se elige en **Configuración → Asistente** (**Modelo para leer hojas**).

Esta pantalla **no cambia las existencias**: las hojas confirmadas se guardan aparte para compararlas con Hispatec.

El contador del menú se actualiza solo. Si un dato cambia (por ejemplo, entra un aviso nuevo por decidir), el paso vuelve a **Por hacer**. Los pasos automáticos no se marcan a mano; solo se marcan **Hoy no hubo entradas**, **Está todo apuntado** y el envío del parte.

- **Navegación (V2):** en el móvil tienes una barra inferior de cristal con destinos directos: **Inicio · Parte · Historial · Cierre · Más** (donde **Más** abre la hoja inferior con Pasar los informes, Cierre del día, Cambiar, Destrío, Por decidir, Buscar, Recuento inicial, Contar, Diferencias y Salir). En la ficha de una variedad, la barra inferior se oculta para dejar sitio a las acciones rápidas (**Cambiar · Destrío · Compartir**). En el ordenador, la barra superior muestra la marca a la izquierda, los destinos en el centro y el acceso rápido a la búsqueda (`/` o `Ctrl+K`), **Configuración** y usuario a la derecha.
- **Diseño V3 (Inicio, Ficha y Parte):** sin tarjetas, con color propio por tipo de producto y la barra común (largo proporcional, color por tipo y tonos por calibre o fecha). En Inicio, las familias con varios tipos se despliegan en el sitio para ver cada tipo con sus calibres; en el Parte solo se muestran por defecto las líneas con cajas (con botón «Mostrar N sin stock»), mientras que el texto copiado y la imagen compartida siguen saliendo completos.
- **Resto de pantallas y monitores panorámicos:** Historial, Cierre, Cambiar, Pasar los informes, Contar, Diferencias, Por decidir, Destrío, Partida y Búsqueda usan el mismo diseño plano sin tarjetas, nombres cortos y legibles, y color por tipo. La carga de **Recuento inicial** está en el menú **Configuración** (solo para el administrador). En pantallas anchas (`≥ 1.600 px`), Inicio muestra tres columnas con la ficha de la familia seleccionada en el centro (navegable con `↑`, `↓` e `Intro`), Ficha muestra tres columnas, Historial abre el detalle fijo a la derecha, y el Parte se organiza en 2 columnas (`3` desde `2.200 px`).
- **Existencias (Inicio por días):** arriba ves la fecha del día, la hora del dato («Datos de las HH:MM»), la cifra total de cajas con su variación del día y la línea de stock. Debajo tienes el buscador, los accesos recientes, **Sacar primero** (variedades con partidas más antiguas), la lista de **Variedades** y la tabla **Últimos días** (con columnas separadas para **Cambios** y **Correcciones**). Tocar cualquier fila de la tabla abre **Historial** filtrado por ese día con su resumen arriba.
- **Ventas con fecha de entrega (día de carga):** para clientes configurados con entrega en otro día, la app deduce el día de carga mirando los albaranes vecinos de la misma serie; si no hay vecinos válidos, aplica la regla del día anterior (saltando el domingo al sábado). Al **Revisar antes de pasar** se muestra una línea por albarán afectado («Albarán N, entrega dd/mm → se apunta el dd/mm (va con el M)») y avisa si el archivo solo llega hasta hoy. Para cambiar el día de carga de un albarán ya pasado sin rehacer las entradas, el administrador dispone de `apiCambiarDiaCarga(serie, numero, dia)`.
- Las recepciones y las ventas se pasan juntas; la app pone el orden.
- Un albarán no se borra: se corrige en Hispatec y se aplica la versión nueva.
- Los cambios, destríos y correcciones se pueden deshacer desde **Historial**, siempre revisando antes qué cambia y con motivo.
- El parte se copia tal cual; no hace falta retocarlo.

### Arreglar lo que no coincide hablando con el asistente

Las entradas y salidas de Hispatec se pasan sin depurar. Cuando algo no coincide suele ser una configuración (misma mercancía en otra caja, receta o artículo que no se controla). En lugar de editar hojas, puedes resolverlo hablando con el asistente (**la IA propone, el servidor simula las cifras y tú confirmas**):

- **Revisión automática (en Cierre → Revisión del día):** el servidor detecta candidatos con sus albaranes, cajas y fechas de prueba:
  - **Misma mercancía, otra caja:** venta **sin stock apuntado** en un envase cuando el mismo artículo tiene cajas en otro envase sin receta entre ambos → pulsa **Prepáralo** para que el asistente prepare una regla de **misma mercancía, otra caja** 1:1.
  - **Sin entradas en 30 días:** artículo que **se controla** con ventas recientes pero sin entradas ni stock → pulsa **Prepáralo** para marcarlo como **No se controla**.
  - **Ventas sin stock cubribles:** ventas **sin stock apuntado** que ya tienen stock o receta para cubrirse → pulsa **Prepáralo** para preparar el cobro/cobertura.
  - Si un aviso es normal («no, eso está bien»), pulsa **No, está bien** (o pídeselo al asistente) y quedará descartado para ese artículo y envase.
- **Ejemplo real (Volley):**
  1. Entran 40 cajas de *Volley* en envase `60x40x11` y las ventas llegan facturadas en `40x30x11`, dejando 12 cajas **vendidas sin stock apuntado**.
  2. La **Revisión del día** detecta la diferencia mostrando los albaranes y cajas afectadas. Pulsas **Prepáralo** (o escribes: *«Pon que Volley de 60x40x11 es la misma mercancía que 40x30x11 desde el 03/12»*).
  3. El asistente simula en memoria y enseña una tarjeta con el resumen, la fila **Efecto: Cubre 1 venta sin stock apuntado · quedan 0** y la tabla **Antes / Después** con las cajas reales de cada envase.
  4. Al pulsar **Confirmar**, el servidor guarda la regla y cubre esas ventas exactamente como indicaba la simulación.
- **Permisos:** crear reglas de **misma mercancía, otra caja**, recetas nuevas o marcar artículos como **No se controla** está reservado al administrador. Encargados y administradores pueden preparar la cobertura de ventas **sin stock apuntado** que ya tienen origen y descartar hallazgos de revisión. El perfil comercial nunca ve tarjetas ni botones de escritura.

## Comprobación diaria del sistema

La app comprueba sola la coherencia del inventario al terminar de pasar los informes y todas las noches a las **23:30**, sin tocar el stock. El resultado aparece arriba del todo en el **Resumen de la noche** y, si hay un aviso **Importante**, también como primera línea en el bloque **Por decidir** de **Inicio** y por correo a las **07:30**.

### Avisos importantes — qué hacer
No hagas correcciones manuales hasta revisar la causa con el responsable:
- **Revisión interna del inventario y partidas**: las partidas o el stock actual no coinciden con la reconstrucción desde el historial.
- **Integridad de partidas**: alguna partida tiene totales que no cuadran o salidas inconsistentes.
- **Stock actual frente al historial**: un artículo + envase tiene en el stock actual una cifra distinta a la suma con signo de sus apuntes confirmados.
- **Cuenta diaria de campaña**: en algún día de la serie de campaña no coincide el balance del día.
- **Contadores al pasar informes**: un informe pasado reciente tiene un número distinto al de sus contadores por estado.

### Avisos para revisar — qué hacer
No son errores del programa, pero avisan de posibles diferencias con el almacén:
- **Vendido sin stock apuntado desde hace más de 48 h**: revisa si falta pasar compras o asignar el origen de la confección en el cierre.
- **Peso por caja anómalo**: el peso medio por caja se desvía más de un 35 % de lo habitual; revisa el albarán por si tiene un envase equivocado en Hispatec.
- **Correcciones repetidas**: una variedad acumula 3 o más correcciones manuales en 7 días; revisa si falta una receta, una regla de misma mercancía u otro paso de carga.
- **Albaranes cambiados en Hispatec**: albaranes **por decidir** desde hace más de 2 días; ábrelos en **Pasar informes → Por decidir**.
- **Capacidad de la hoja**: la hoja supera el 60 % del límite de 10.000.000 de celdas; avisa al responsable para archivar histórico antiguo.
- **Sin pasar ventas**: en día laborable, han pasado más de 30 horas sin pasar ningún informe de ventas; comprueba si falta el informe de Hispatec.

## 11. Contar (todo el almacén o una variedad)

En **Contar** puedes elegir:

1. **Todo el almacén** (solo el administrador lo aplica): empieza de lo contado, actualiza el corte y cierra deudas, avisos y versiones anteriores al corte sin mover stock.
2. **Una variedad**: para contar 2 o 3 al día. Si no llegas a una partida, pulsa **No llego** (no la cambia ni la bloquea).
3. **Se están acabando**: hasta 8 partidas con 10 cajas o menos (más antigua primero) para confirmar en un toque.
4. La cifra de la app no se enseña hasta escribir la contada. **Imprimir hoja** genera una hoja sin cifras con filas vacías.
5. Antes de aplicar se enseñan los totales, lo que falta y lo que sobra por separado, y los albaranes posteriores al corte ya aplicados.
