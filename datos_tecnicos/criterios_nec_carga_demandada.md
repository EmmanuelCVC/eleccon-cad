# Criterios NEC (Art. 220, Parte III) — Cálculo Automático de Carga Demandada en Tabla de Tablero

Este documento registra la metodología y el flujo de interfaz implementados en **ELECCON CAD** para calcular automáticamente la **Carga Demandada (kW)**, el **Factor de Demanda (%)**, la **Carga Total (kW)** y la **Corriente Total por Fase (A)** en la **Tabla Tablero de Distribución (TA)** aplicando el **Método Estándar para Unidades de Vivienda del NEC (Artículo 220, Parte III)**.

---

## Fórmula Matemática Aplicada (Método Estándar NEC Art. 220 Parte III)

$$P_{\text{dem}} = \underbrace{\Big[3000 + 0.35 \cdot (P_{\text{gen}} - 3000)\Big]}_{\text{Tabla 220.42 y Art. 220.52}} + \underbrace{D_{\text{cocina}}}_{\text{Tabla 220.55}} + \underbrace{D_{\text{fijos}}}_{\text{Art. 220.53}} + \underbrace{D_{\text{secadora}}}_{\text{Art. 220.54}} + \underbrace{D_{\text{clima}}}_{\text{Art. 220.60}} + \underbrace{P_{100\%}}_{\text{Especiales}}$$

- **Bloque General (Tabla 220.42 y Art. 220.52):**
  - Si $P_{\text{gen}} \le 3000\text{ W}$: $D_{\text{gen}} = P_{\text{gen}}$ (100%).
  - Si $3000\text{ W} < P_{\text{gen}} \le 120\,000\text{ W}$: $D_{\text{gen}} = 3000 + 0.35 \cdot (P_{\text{gen}} - 3000)$.
  - Si $P_{\text{gen}} > 120\,000\text{ W}$: $D_{\text{gen}} = 43\,950 + 0.25 \cdot (P_{\text{gen}} - 120\,000)$.
- **Bloque Cocina Eléctrica Residencial (Tabla 220.55, Columna C):**
  - Para 1 cocina eléctrica doméstica de hasta 12 kW: si la potencia instalada es $\le 8000\text{ W}$, entra al 100%; si está entre $8001\text{ W}$ y $12\,000\text{ W}$, se asigna $8000\text{ W}$ (Columna C); si supera $12\,000\text{ W}$, se incrementa $+5\%$ por cada kW (o fracción mayor) sobre $12\text{ kW}$ (Nota 1).
  - Si existen varias cocinas (2 o más unidades), se aplica la Columna C de la Tabla 220.55 (2 → 11 kW, 3 → 14 kW, 4 → 17 kW, 5 → 20 kW, etc., ajustando por Nota 1 cuando el promedio supera 12 kW, y sin exceder la suma instalada cuando las potencias son menores).
- **Bloque Electrodomésticos Fijos en su Sitio (Art. 220.53):**
  - Agrupa equipos fijos (calentador de agua, lavavajillas, triturador, bomba de agua, portón, etc.), excluyendo cocina eléctrica, secadora y climatización.
  - Con **menos de 4 equipos** activos ($W > 0$): entran al **100%**.
  - Con **4 o más equipos** activos: se aplica un factor de demanda del **75%** ($0.75 \cdot P_{\text{fijos}}$).
- **Bloque Secadora Eléctrica (Art. 220.54 y Tabla 220.54):**
  - Para cada secadora activa se considera como mínimo $5000\text{ W}$ o su potencia de placa (la mayor), aplicando el factor de la Tabla 220.54 (1–4 unidades: 100%; 5: 85%; 6: 75%; etc.).
- **Bloque Climatización — A/C y Calefacción (Art. 220.60):**
  - Cargas al 100% (en cargas no coincidentes de aire acondicionado vs. calefacción de espacio, se toma la mayor).
- **Cargas Especiales al 100%:**
  - Cargadores de vehículo eléctrico (Art. 220.57), subtableros u otras cargas continuas/especiales que entran al 100%.
- **Reserva / No computa:**
  - No suma carga ($0\text{ W}$).

### Ejemplo de verificación (Tablero TA base)
- **General (Circuitos 1, 2, 3, 5 y 7):** $5 \times 1500\text{ W} = 7500\text{ W}$ → $3000 + 0.35 \times (7500 - 3000) = \mathbf{4575\text{ W}}$.
- **Cocina eléctrica (Circuito 4–6):** $8000\text{ W}$ → $\mathbf{8000\text{ W}}$.
- **Electrodomésticos fijos (Circuito 8–10, Calentador):** $6000\text{ W}$ (1 equipo $< 4$ → 100%) → $\mathbf{6000\text{ W}}$.
- **Baño (Circuito 9):** $0\text{ W}$ (Nota 10) → $0\text{ W}$.
- **Reserva (Circuito 11–12):** excluida → $0\text{ W}$.
- **Suma final:** $4575 + 8000 + 6000 = 18\,575\text{ W} \approx \mathbf{18.58\text{ kW}}$.
- **Factor de Demanda:** $18.58 / 21.50 \times 100 = \mathbf{86.42\%}$.

---

## 1. Catálogo de Tipos de Circuito (`necCircuitType` — ID numérico interno → Bloque NEC)

Cada fila de circuito almacena un **ID numérico interno (`necCircuitType`)** directamente en sus celdas dentro del archivo `.ple`.

> **Regla de persistencia:** Aunque el usuario edite o cambie el texto de la columna `DESCRIPCIÓN` de la fila, **el ID interno (`necCircuitType`) se mantiene intacto** y únicamente cambia si el usuario selecciona otro tipo en el desplegable de la barra flotante. Al duplicar un circuito con **Poner Circuito**, el nuevo circuito hereda el mismo ID interno.

| ID | Tipo de circuito (barra flotante) | Bloque NEC (Art. 220 Parte III) | Regla de demanda |
|---:|---|---|---|
| **1** | Iluminación general | **General** (Tabla 220.42) | Se suma en $P_{\text{gen}}$ |
| **2** | Tomacorrientes generales | **General** (Tabla 220.42) | Se suma en $P_{\text{gen}}$ |
| **3** | Tomacorrientes cocina (peq. electrodom.) | **General** (Art. 220.52(A)) | Se suma en $P_{\text{gen}}$ |
| **4** | Lavandería | **General** (Art. 220.52(B)) | Se suma en $P_{\text{gen}}$ |
| **5** | Baño | **General** (Tabla 220.42) | Se suma en $P_{\text{gen}}$ |
| **6** | Cocina eléctrica residencial | **Cocina** (Tabla 220.55) | 1 unidad ≤ 12 kW: ≤ 8000 W al 100%, 8–12 kW → 8000 W, >12 kW +5%/kW |
| **7** | Electrodoméstico fijo (Calentador, bomba, lavavajillas, etc.) | **Fijos** (Art. 220.53) | `< 4` equipos → **100%**; `≥ 4` equipos → **75%** |
| **8** | Secadora eléctrica | **Secadora** (Art. 220.54) | $\max(5000\text{ W},\, P_{\text{sec}})$ (y Tabla 220.54 si hay varias) |
| **9** | Aire acondicionado / Calefacción | **Climatización** (Art. 220.60) | 100% (no coincidentes si aplica) |
| **10** | Carga especial al 100% (EV, subtablero, etc.) | **100% directo** | Entra al 100% |
| **0** | Reserva / No computa | **Excluido** | `0 W` |

---

## 2. Flujo en la Interfaz (Barra Flotante de la Tabla de Tablero)

1. **Asignación inicial y compatibilidad con proyectos anteriores:**
   - Al crear una **Tabla Tablero de Distribución (TA)** nueva, cada fila predeterminada nace con su `necCircuitType` asignado explícitamente (`1, 2, 3, 6, 3, 4, 7, 5, 0`).
   - En proyectos `.ple` guardados anteriormente (que aún no tenían `necCircuitType`), al seleccionar la tabla, editar una celda o ejecutar un cálculo, se infiere y fija automáticamente una única vez según la `DESCRIPCIÓN` inicial; a partir de ese momento queda bloqueado aunque se renombre la descripción.
2. **Selector `Tipo:` en la barra flotante al seleccionar una fila:**
   - Al hacer clic sobre cualquier fila de circuito del Tablero (`Tablero (TA) (Fila #N):`), la barra flotante muestra un selector desplegable **`Tipo:`** con el ID y nombre (ej. `3 · Tomas cocina`) que permite consultar o cambiar el tipo NEC de esa fila con un clic.
3. **Botones en la sección `Cálculos:` del Tablero:**
   - **Todo:** Ejecuta en secuencia automática:
     1. **Carga Total (kW)** — suma las cargas de todos los circuitos.
     2. **Carga Demandada (kW)** — aplica el Método Estándar del NEC (Art. 220 Parte III) usando el ID `necCircuitType` de cada fila y muestra el desglose por bloque.
     3. **Factor de Demanda (%)** — calcula $(\text{Carga Demandada} / \text{Carga Total}) \times 100$.
     4. **Corriente por Fase — columna `FASE (A)` y `CORRIENTE TOTAL POR FASE (A)`:**
        - Determina automáticamente la(s) fase(s) de cada circuito según el número en `CIRCUITO` (barras 120/240 V: `1, 2, 5, 6, 9, 10...` → Fase A; `3, 4, 7, 8, 11, 12...` → Fase B; bifásicos 240 V como `4 - 6` u `8 - 10` → ambas fases A y B).
        - Calcula la corriente individual $I = W / (V \cdot \text{FP})$ usando el `FACTOR DE POTENCIA` del pie de tabla (`0.95` por defecto; `1.0` si el ingeniero lo cambia) y la escribe a **2 decimales** en `A` y/o `B` (reemplazando las `X`).
        - Suma los totales exactos en `CORRIENTE TOTAL POR FASE (A)` a 2 decimales (ej. `100.88 A` y `87.72 A`), calcula el porcentaje de desbalance entre fases y alerta si un circuito de 240 V ocupa dos espacios en la misma fase.
   - **Carga Total:** Calcula y rellena únicamente `CARGA TOTAL (kW)`.
   - **Carga Demandada:** Calcula y rellena únicamente `CARGA DEMANDADA (kW)` según el NEC.
   - **Factor Demanda:** Calcula y rellena únicamente `FACTOR DE DEMANDA (%)`.
   - **Corriente Fase:** Calcula y rellena la columna `FASE (A)` (2 decimales por fila) y `CORRIENTE TOTAL POR FASE (A)`.
