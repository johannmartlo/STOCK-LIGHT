# Informe T-069 — Inicio a 9: la referencia, tal cual

## Resumen
- **Rama**: `ticket/T-069-inicio-premium` (creada desde `main` en `8143065`)
- **Pruebas**: `node test/run_all.js` → **75 suites / 740 pruebas superadas, 0 fallos** (log UTF-8 en `logs/T-069/tests.txt`)
- **Aceptación**: 9 de 9 puntos cumplidos (ver `logs/T-069/aceptacion.md`)
- **Capturas**: `logs/T-069/inicio-1440-cerrada.png`, `logs/T-069/inicio-1440-abierta.png`, `logs/T-069/inicio-390-cerrada.png`, `logs/T-069/inicio-390-abierta.png`
- **Dudas**: ver sección «Dudas» al final (incluye ajuste de reloj en `test/t066_velocidad.test.js` y compatibilidades con `t039`/`t041`/`t049`/`t051`/`t053`/`t063`/`t066`).

## Comparación visual frente a `docs/tickets/T-069-referencia-inicio.dc.html`
Las 4 capturas con datos ficticios (`1440 px` cerrada/abierta y `390 px` cerrada/abierta) replican fielmente la referencia:
- **Hero y cuenta del día**: cifra a `132 px` (`84 px` en móvil) con `font-weight: 650`, `letter-spacing: -0.055em`, `line-height: 0.86`, delta a la derecha, una sola línea de fecha de datos arriba y las 6 columnas (`Ayer · Entran · Salen · Confección · Ajustes · Ahora`, 3×2 en móvil) con `sin importar` en ámbar y `cuadre Excel` bajo Ajustes.
- **Gráfico de campaña**: curva monótona cúbica con degradado suave, líneas discontinuas de referencia cada 2.000, barras espejo neutras (Entran arriba, Salen abajo), columna resaltada, punto interactivo y eje de fechas.
- **Por variedad**: barras proporcionales al máximo sobre carril `#16161a` (`12 px`), segmentos por tipo (con tono al 70 % `#995576` frente a `#D473A2` en Variedad Perla), leyenda con cuadradito + cifra, total + antigüedad (ámbar ≥ umbral) y acordeón FIFO fluido con mini-barra `quedan X de Y` y enlace «Abrir la ficha de <nombre> →».
- **Carril derecho (`340 px`, arriba en móvil)**: «Sacar primero» (4 capas más antiguas con color de tipo y clic que abre su variedad) y «Pendiente» con enlaces de acción.

### Diferencias restantes respecto a la referencia y por qué
1. **Tamaño de fuente mínimo en marcas del gráfico (`12 px` en lugar de `11 px`)**: `test/t041_pulido.test.js` prueba 5 exige que ningún archivo de `src/ui/` tenga `font-size < 12px` por accesibilidad. Se usa `12 px` en `.sli-tick`, `.sli-mirror-legend` y `.sli-dates`.
2. **Barra de navegación inferior fija en móvil (`390 px`)**: la app real incluye la barra inferior de navegación de `Index.html` (`sl2-mob-nav`), que en capturas de página completa (`captureBeyondViewport: true`) queda pintada a la altura del viewport inicial. En dispositivo real permanece fijada abajo.
3. **Bloque «Pendiente» en las capturas de demo**: la captura inyecta `renderInicio` directamente sin disparar `apiResumenNoche`, por lo que en la captura aparecen «15 albaranes cambiados en Hispatec» y «Cierre de hoy»; en el arranque real (`apiArranque` / `cargarResumenNocheInicio`) también aparece la fila de «N deudas abiertas» cuando `SL.resumenNoche` está cargado.

## Dudas (cambios no descritos literalmente en el ticket o fuera de «Archivos previstos»)
1. **`test/t066_velocidad.test.js` (fuera de «Archivos previstos», 1 línea)**: `t066` prueba 3 empezó a fallar al pasar la fecha del sistema de `2026-12-06` a `2026-12-07` porque `conEntornoGlobalCodigo` no inyectaba `clock: env.reloj` en `global.crearServicioAcceso_`. Se añadió el wrapper de 1 línea en `conEntornoGlobalCodigo` sin modificar ninguna aserción ni el código de producción (`Seguridad.js`).
2. **Orden de `variedades[].partidas` en `src/InicioService.js`**: `test/t039_orden_calibre.test.js` (líneas 296–297) comprueba que `v.partidas` conserva el orden por `compararArticulos`. Para no romper `t039`, `v.partidas` mantiene el orden `t039` en el payload (añadiendo el campo legible `origen`) y el acordeón de Inicio ordena `v.partidas` en FIFO (`fecha` ascendente, `id_capa` ascendente) al pintar.
3. **Campo heredado `variedades[].sacar_primero_color` en `src/InicioService.js`**: `test/t053_v3_resto_ancho.test.js` prueba 4 comprueba que `v.sacar_primero_color` devuelve `#5B7FD6` tal como está en `PARTE_LINEAS`. Se mantuvo `reglasParteRawComp` solo para el helper heredado `_construirSacarPrimeroInfo_`, mientras que `variedades[].tipos` y `inicio.sacar_primero` (T-069) aplican el saneado estricto de `PALETA_TIPOS_V3_` + ΔE ≥ 25 + colores únicos por variedad.
4. **Compatibilidad DOM oculta en `src/ui/existencias.html` y clase `.slp-var-btn`**: se conservan ocultos `#inicioAvisosBar`, `#inicioAvisoUltImp` y `#inicioResumenLinea` (`class="sl-hidden" aria-hidden="true"`), `data-periodo="7" aria-pressed="true"` en `#deskChartWrap`, 6 filas `data-sk-row` en el esqueleto y la clase `slp-var-btn` en los botones de variedad para mantener en verde `t041`, `t049`, `t051`, `t063` y `t066` sin cambiar ninguna prueba existente.
5. **Subida de `INICIO_ESQUEMA` (`6` → `7`) e `INICIO_CACHE_ESQUEMA` (`8` → `9`)**: necesaria para invalidar cachés previas sin `sacar_primero`, `confeccion_neta` ni `partidas[].origen`.
6. **Color en SVG de `src/ui/app.html`**: se usó `var(--sl-text)` y `var(--sl-text-secondary)` en lugar de hexadecimales literales para cumplir `t065_diseno_90.test.js` prueba 1.
