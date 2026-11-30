# Informe T-052 — Diseño V3 (1/2): tipos con color, la barra común, y V3 en Inicio, Ficha y Parte

## Resumen (5 líneas)
- **Rama:** `ticket/T-052-v3-tipos-barra` (desde `main` `a002550`, tras fusionar T-051 + T-051b en avance rápido)
- **Commit:** ver `git log --oneline -5` abajo (incluye `docs/tickets/T-052-v3-tipos-barra.md` sin editar)
- **Pruebas:** 60 suites, 585 pruebas superadas, 0 fallos (`logs/T-052/tests.txt`)
- **Aceptación:** cumplidos 1, 2, 3, 4, 5, 7 y 8 con pruebas automatizadas; punto 6 (capturas) pendiente en DEV según permite el criterio 6
- **Dudas:** ver sección «Dudas» al final (incluye los 3 archivos tocados fuera de «Archivos previstos»: `src/Index.html` por C8, `src/ui/cierre.html` por C1/C5, y 1 línea en `test/t048_importar_lote.test.js` y `test/t051_v2_pantallas.test.js` por C1 y C6)

## Comprobación de criterios de aceptación
1. **Tipos (`test/t052_v3_tipos_barra.test.js` prueba 1):** `src/Tipos.js` (`tipoDeArticulo_`, `compilarReglasParte_`, `derivarTipoDeEtiqueta_`, `agruparTiposDePartidas_`) coincide con `ParteService`, comparte color entre líneas con el mismo `tipo`, deriva `tipo` de `etiqueta` si está vacío, asigna color estable si no hay color configurado y devuelve «Otros» en `#71757E` cuando no hay línea.
2. **Invariantes (30 semillas, `test/t052_v3_tipos_barra.test.js` prueba 2):** en Inicio y Ficha, `sum(tipos[].cajas) === total === sum(calibres del tipo) === STOCK_ACTUAL`; `por_dia` incluye `tipo` y `color`; `ParteService.obtenerParteMovil` da las mismas cifras que antes (`t047` 15/15 en verde). Subidos `INICIO_ESQUEMA = '4'` y `FICHA_ESQUEMA = '5'`.
3. **Componente `renderBarra` (`test/t052_v3_tipos_barra.test.js` prueba 3):** con 6 partes junta las sobrantes en «Otros», ancho proporcional a `cajas / maxCajas`, leyenda con todas las cifras, `role="img"` con `aria-label`, y fecha antigua marcada en ámbar (`.is-old`).
4. **Inicio y Parte V3 sin tarjetas (`test/t052_v3_tipos_barra.test.js` prueba 4):** familia con 2 tipos pinta 2 colores y se despliega en el sitio; Parte oculta líneas con 0 cajas hasta pulsar «Mostrar N sin stock» y muestra familias vacías en una línea gris (`sin stock`); ninguna pantalla de T-052 (`existencias.html`, `ficha.html`, `parte.html`) tiene clases de tarjeta (`sl2-card`) ni `style="..."` con colores o tamaños fijos.
5. **Contraste WCAG 4,5:1 (`test/t052_v3_tipos_barra.test.js` prueba 5):** verificado por función de luminancia relativa que todos los tokens de texto V3 (`#EDEDEF`, `#8A8F98`, `#7D828C`, `#FBBF24`, `#F87171`) cumplen ≥ 4,5:1 sobre `#09090B`.
6. **Capturas (360, 390 y 1280 px):** no se han generado PNG en este entorno sin navegador automatizado montado sobre la app de Apps Script; conforme al criterio 6, se deja constancia para verificación en DEV.
7. **Animaciones `SLAnim` (`test/t052_v3_tipos_barra.test.js` prueba 7):** con `prefers-reduced-motion: reduce`, `SLAnim.contar` fija la cifra final al momento sin usar `requestAnimationFrame`; sin él, anima con ease-out y termina en la cifra exacta final, ejecutándose solo una vez por sesión.
8. **Apps Script y suite completa (`test/t052_v3_tipos_barra.test.js` prueba 8 y `logs/T-052/tests.txt`):** sin campos estáticos de clase (`t045b` en verde), 60/60 suites y 585 pruebas en verde (0 fallos).

## `git status` (sin `_maquetas/` ni logs ajenos)
```
 M DATA_MODEL.md
 M docs/GUIA_USO.md
 M src/FichaVariedadService.js
 M src/Index.html
 M src/InicioService.js
 M src/ParteService.js
 M src/Repository.js
 M src/ui/app.html
 M src/ui/buscar.html
 M src/ui/cierre.html
 M src/ui/comun.html
 M src/ui/estilos.html
 M src/ui/existencias.html
 M src/ui/ficha.html
 M src/ui/parte.html
 M test/t048_importar_lote.test.js
 M test/t051_v2_pantallas.test.js
?? docs/tickets/T-052-v3-tipos-barra.md
?? logs/T-052/
?? src/Tipos.js
?? test/t052_v3_tipos_barra.test.js
```

## `git log --oneline -5` (base antes del commit de T-052)
```
a002550 fix(T-051b): caché Inicio versionada, cambios/ajustes, móvil y cabecera ficha
2b60218 feat(T-051): estilo V2 en navegación, Inicio, Parte y Movimientos y 7 arreglos de ficha
df80302 fix(T-050b): corregir movimientos, orden de días, estilos y prueba vm
e77de31 fix(T-050b): pulir ficha de variedad
b51037e fix(T-050): fechas dd/mm en la imagen de compartir
```

## Dudas
1. **`src/Index.html` (fuera de «Archivos previstos», exigido por C8):** añadido el destino `Cierre` con contador (`#navMobCierre` + `#navMobCierreBadge`) en la barra inferior móvil para tener los 5 destinos pedidos en C8 (`Inicio · Parte · Movimientos · Cierre · Más`).
2. **`src/ui/cierre.html` (fuera de «Archivos previstos», exigido por C1 y C5):** (a) `renderSello` deja de inyectar «Actualizado a las…» cuando está el encabezado V3 de Inicio (para dejar una sola hora del dato, C1), manteniendo intacta `SLCierre.textoSello` (T-043 en verde); (b) `actualizarTarjetas` actualiza también la línea de cierre de Inicio V3 (`#inicioCierreLinea` con 6 segmentos) y el contador `#navMobCierreBadge` (C5/C8).
3. **`test/t048_importar_lote.test.js` (línea 192, fuera de «Archivos previstos»):** actualizada la regex `/Última importación a las/` a `/Última importación:/` para reflejar el nuevo formato del aviso ámbar de importación atrasada (> 12 h) pedido en C1 / T-051b punto 5; sigue verificando que `app.html` mantiene esa señal.
4. **`test/t051_v2_pantallas.test.js` (prueba 9-13, fuera de «Archivos previstos»):** retirada la comprobación sobre la etiqueta flotante `#deskCurveOverlay` de V2, porque C explicitly indica «en V3 no hay etiqueta flotante: la fecha y la cifra del punto tocado se muestran en la línea "Hoy … · ayer …"». La comprobación de separación `cambios −6` / `ajustes +1` en el resumen sigue intacta.
5. **Capturas (criterio 6):** no se han generado PNG en `logs/T-052/` por falta de navegador con render de la web app en este entorno; pendiente de verificación visual en DEV.
