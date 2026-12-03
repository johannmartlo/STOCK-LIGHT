# Paleta de diseño de STOCK-LIGHT (`docs/DISENO_PALETA.md`)

Especificación única de color para toda la app (T-065, regla 1.2 · rúbrica regla 20 «Color = dato»).

## 1. Colores base y semánticos (definidos en `src/ui/estilos.html`)

Todo el color de la interfaz vive como variable CSS en `:root` dentro de `src/ui/estilos.html`.

| Token CSS | Hex | Uso exclusivo | Contraste sobre `#0e0e10` |
| --- | --- | --- | ---: |
| `--sl-bg` | `#0e0e10` | Fondo principal (desde el primer byte, sin parpadeo blanco) | 1,00 : 1 |
| `--sl-surface` | `#151518` | Superficie secundaria (modales, hojas inferiores, controles) | 1,06 : 1 |
| `--sl-elevated` | `#1d1d21` | Estado elevado / hover sutil | 1,14 : 1 |
| `--sl-border` | `#1e1e22` | Líneas divisorias de 1 px (regla «sin tarjetas») | 1,16 : 1 |
| `--sl-border-strong` | `#26262b` | Bordes de controles, foco base y separadores principales | 1,26 : 1 |
| `--sl-text` | `#ecebe8` | Texto principal y cifras protagonistas | **16,13 : 1** (AAA) |
| `--sl-text-secondary` | `#b4b2ad` | Texto secundario, etiquetas y metadatos | **9,08 : 1** (AAA) |
| `--sl-green` | `#4ade80` | Estado «en balance», confirmación positiva y entradas | **11,13 : 1** (AAA) |
| `--sl-amber` | `#f2c36b` | **Solo** «sacar u ofrecer primero» y avisos | **11,83 : 1** (AAA) |
| `--sl-red` | `#f87171` | **Solo** destrío y errores | **6,96 : 1** (AA+) |

> **Regla estricta (rúbrica 20):** el rojo (`#f87171`) queda reservado en exclusiva para **destrío y error**; el ámbar (`#f2c36b`) queda reservado en exclusiva para **«sacar u ofrecer primero» y avisos**. Ningún tipo de producto ni variedad puede usar rojo ni ámbar.

---

## 2. Paleta única de tipos de producto

Fuente única de verdad:
- **Servidor:** `PALETA_TIPOS_V3_` y `COLOR_OTROS_TIPO_` en `src/Tipos.js` (reutilizada por `InicioService.js`, `FichaVariedadService.js`, `ParteService.js`, `CatalogoService.js` y `CuadreService.js`).
- **Cliente:** `window.SLComun.PALETA_COLORES_SEGUROS_V3` en `src/ui/comun.html` (reutilizada por Inicio, Ficha, Parte, Búsqueda, Cambiar, Disponible y la imagen compartida).

Todos los colores de la paleta cumplen:
1. **Separación respecto al rojo de error (`#f87171`):** distancia perceptual **ΔE CIE76 ≥ 25** (mínimo real: **31,6**). Ningún producto rojo (como Huevo de Toro) usa rojo de error: se asigna a **Terracota cálido (`#B87D5B`)** o **Malva rosa (`#D473A2`)**.
2. **Separación respecto al ámbar de aviso (`#f2c36b`):** distancia perceptual **ΔE CIE76 ≥ 35**.
3. **Distinguibles en luminosidad (daltonismo):** rango de luminosidad perceptual `L*` escalonado de `53` a `84`, además de tonos bien separados.
4. **Contraste alto sobre `#0e0e10`:** todos los colores de tipo superan **4,8 : 1** sobre el fondo principal.

| # | Nombre | Hex | Luminosidad `L*` | Contraste vs `#0e0e10` | ΔE vs error `#f87171` | ΔE vs ámbar `#f2c36b` |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| 1 | Verde salvia | `#4FA37C` | 61,1 | 6,30 : 1 | 87,6 | 59,5 |
| 2 | Azul cobalto | `#5B8DEF` | 59,4 | 5,97 : 1 | 88,8 | 106,8 |
| 3 | Malva rosa | `#D473A2` | 60,7 | 6,22 : 1 | 34,8 | 71,9 |
| 4 | Turquesa | `#2EC4B6` | 71,8 | 8,90 : 1 | 97,4 | 72,6 |
| 5 | Lavanda | `#A78BFA` | 64,6 | 7,09 : 1 | 79,2 | 106,9 |
| 6 | Cielo claro | `#7DD3FC` | 80,7 | 11,57 : 1 | 87,2 | 81,1 |
| 7 | Terracota cálido | `#B87D5B` | 57,0 | 5,45 : 1 | 31,6 | 35,8 |
| 8 | Verde bosque claro | `#3E8E63` | 53,2 | 4,82 : 1 | 87,9 | 60,8 |
| 9 | Índigo suave | `#818CF8` | 61,8 | 6,46 : 1 | 85,5 | 108,6 |
| 10 | Ciruela clara | `#C084FC` | 65,5 | 7,30 : 1 | 77,1 | 109,7 |
| 11 | Menta clara | `#6EE7B7` | 83,9 | 12,65 : 1 | 99,6 | 63,7 |
| — | Neutro (`Otros`, solo barras/puntos) | `#71757E` | 49,3 | 4,17 : 1 | 64,9 | 68,6 |

## 3. Reglas de uso en barras

- Una sola barra horizontal por fila en todas las pantallas (Inicio, Ficha, Parte, Búsqueda): largo proporcional a las cajas, color = tipo de producto, tonos = calibre o fecha de entrada (opacidades `1`, `0.7`, `0.5`, `0.36`), máximo 4 trozos (el resto se agrupa en `Otros`).
- Toda barra incluye `role="img"` y `aria-label` con sus cifras exactas.
