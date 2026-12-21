# Criterios NEC (Art. 220, Parte III) — Cálculo Automático de Carga Demandada en Tabla de Tablero

Este documento registra la metodología, el catálogo de códigos NEC, los valores predeterminados por circuito y el flujo de interfaz implementados en **ELECCON CAD** para calcular automáticamente la **Carga Total (kW)**, la **Carga Demandada (kW)**, el **Factor de Demanda (%)** y la **Corriente por Fase — `FASE (A)` y `CORRIENTE TOTAL POR FASE (A)`** en la **Tabla Tablero de Distribución (TA)** aplicando el **Método Estándar para Unidades de Vivienda del NEC (Artículo 220, Parte III)**.

---

## Fórmula Matemática Aplicada (Método Estándar NEC Art. 220 Parte III)

$$P_{\text{dem}} = \underbrace{\Big[3000 + 0.35 \cdot (P_{\text{gen}} - 3000)\Big]}_{\text{Tabla 220.42 y Art. 220.52}} + \underbrace{D_{\text{cocina}}}_{\text{Tabla 220.55}} + \underbrace{D_{\text{fijos}}}_{\text{Art. 220.53}} + \underbrace{D_{\text{secadora}}}_{\text{Art. 220.54}} + \underbrace{D_{\text{clima}}}_{\text{Art. 220.51 / 220.60}} + \underbrace{P_{100\%}}_{\text{Especiales}}$$

- **Bloque General (Tabla 220.42 y Art. 220.52):**
  - Si $P_{\text{gen}} \le 3000\text{ W}$: $D_{\text{gen}} = P_{\text{gen}}$ (100%).
  - Si $3000\text{ W} < P_{\text{gen}} \le 120\,000\text{ W}$: $D_{\text{gen}} = 3000 + 0.35 \cdot (P_{\text{gen}} - 3000)$.
  - Si $P_{\text{gen}} > 120\,000\text{ W}$: $D_{\text{gen}} = 43\,950 + 0.25 \cdot (P_{\text{gen}} - 120\,000)$.
- **Bloque Cocina Eléctrica Residencial (Tabla 220.55, Columna C):**
  - Para 1 cocina eléctrica doméstica de hasta 12 kW: si la potencia instalada es $\le 8000\text{ W}$, entra al 100%; si está entre $8001\text{ W}$ y $12\,000\text{ W}$, se asigna $8000\text{ W}$ (Columna C); si supera $12\,000\text{ W}$, se incrementa $+5\%$ por cada kW (o fracción mayor) sobre $12\text{ kW}$ (Nota 1).
  - Si existen varias cocinas (2 o más unidades), se aplica la Columna C de la Tabla 220.55 (2 → 11 kW, 3 → 14 kW, 4 → 17 kW, 5 → 20 kW, etc., ajustando por Nota 1 cuando el promedio supera 12 kW, y sin exceder la suma instalada cuando las potencias son menores).
- **Bloque Electrodomésticos Fijos en su Sitio (Art. 220.53):**
  - Agrupa equipos fijos sujetos en su lugar (termoducha / calentador de agua de paso o tanque, bomba de agua o hidroneumático, portón eléctrico, lavavajillas, triturador, extractor, microondas empotrado, etc.), excluyendo cocina eléctrica, secadora de ropa, aire acondicionado y calefacción eléctrica de espacio.
  - Con **menos de 4 equipos** activos ($W > 0$): entran al **100%**.
  - Con **4 o más equipos** activos: se aplica un factor de demanda del **75%** ($0.75 \cdot P_{\text{fijos}}$).
  - *Nota técnica sobre termoduchas / calentadores de paso:* Según el NEC, el calentador de agua (de paso o de tanque) sí pertenece a **Art. 220.53 (ID `7`)**. Con 1 a 3 aparatos fijos entra al 100% automáticamente; si hay 4 o más aparatos fijos pero el ingeniero prefiere un criterio más conservador (100% sin reducción del 75% para una termoducha de alta potencia), puede clasificar esa fila como **ID `10 · Carga especial (100%)`**.
- **Bloque Secadora Eléctrica (Art. 220.54 y Tabla 220.54):**
  - Para cada secadora activa se considera como mínimo $5000\text{ W}$ o su potencia de placa (la mayor), aplicando el factor de la Tabla 220.54 (1–4 unidades: 100%; 5: 85%; 6: 75%; etc.).
- **Bloque Climatización — A/C (Art. 220.60) y Calefacción eléctrica de espacio (Art. 220.51):**
  - Se suman por separado todos los circuitos **ID `9` (Aire acondicionado)** y todos los circuitos **ID `11` (Calefacción eléctrica)** al 100%, y por **cargas no coincidentes (Art. 220.60)** se toma automáticamente la mayor de las dos: $D_{\text{clima}} = \max(P_{\text{AC}},\, P_{\text{calef}})$ (100% independiente del texto de la descripción).
- **Cargas Especiales al 100%:**
  - Cargadores de vehículo eléctrico (Art. 220.57), subtableros, alimentadores secundarios, jacuzzi/sauna o cualquier carga que deba entrar siempre al 100% directo.
- **Reserva / No computa:**
  - Excluida del cálculo de carga total, demanda y corrientes por fase ($0\text{ W}$).

### Ejemplo de verificación (Tablero TA base)
- **General (Circuitos 1, 2, 3, 5 y 7):** $5 \times 1500\text{ W} = 7500\text{ W}$ → $3000 + 0.35 \times (7500 - 3000) = \mathbf{4575\text{ W}}$.
- **Cocina eléctrica (Circuito 4–6):** $8000\text{ W}$ → $\mathbf{8000\text{ W}}$.
- **Electrodomésticos fijos (Circuito 8–10, Calentador de agua):** $6000\text{ W}$ (1 equipo $< 4$ → 100%) → $\mathbf{6000\text{ W}}$.
- **Baño (Circuito 9):** $0\text{ W}$ (Nota 10) → $0\text{ W}$.
- **Reserva (Circuito 11–12):** excluida → $0\text{ W}$.
- **Carga Total:** $\mathbf{21.50\text{ kW}}$.
- **Carga Demandada:** $4575 + 8000 + 6000 = 18\,575\text{ W} \approx \mathbf{18.58\text{ kW}}$.
- **Factor de Demanda:** $18.58 / 21.50 \times 100 = \mathbf{86.42\%}$.
- **Corriente Total por Fase ($\text{FP} = 0.95$):** Fase A = **100.88 A**, Fase B = **87.72 A**.

---

## 1. Catálogo de Tipos de Circuito (`necCircuitType` — ID numérico interno → Bloque NEC)

Cada fila de circuito almacena un **ID numérico interno (`necCircuitType`)** directamente en sus celdas dentro del archivo `.ple`.

> **Regla de persistencia:** Aunque el usuario edite o cambie el texto de la columna `DESCRIPCIÓN` de la fila, **el ID interno (`necCircuitType`) se mantiene intacto** y únicamente cambia si el usuario selecciona otro código en el desplegable **`Tipo NEC:`** de la barra flotante. Al duplicar un circuito con **Poner Circuito**, la fila nueva copia todos los campos y hereda el mismo ID interno.

| ID | Etiqueta en lista `Tipo NEC:` | Referencia NEC | Ejemplos de aparatos (tooltip de ayuda) | Regla de demanda |
|---:|---|---|---|---|
| **1** | `1 · Iluminación general` | Tabla 220.42 | Lámparas de techo, bombillos LED, ojos de buey, apliques de pared, iluminación de pasillos/exterior y ventiladores de techo con luz. | Se suma al Bloque General ($P_{\text{gen}}$). |
| **2** | `2 · Tomacorrientes generales` | Tabla 220.42 | Tomacorrientes de sala, dormitorios, oficina, TV, computadoras, lámparas de mesa, cargadores y aparatos portátiles comunes. | Se suma al Bloque General ($P_{\text{gen}}$). |
| **3** | `3 · Tomas cocina (peq. electrodom.)` | Art. 220.52(A) | Licuadora, cafetera, tostadora, olla arrocera, freidora de aire, batidora, microondas de sobre, refrigeradora y tomas de desayunador/comedor. | Pequeños electrodomésticos (1500 VA c/u); entra al Bloque General. |
| **4** | `4 · Lavandería` | Art. 220.52(B) | Lavadora de ropa, plancha y tomacorrientes del cuarto de pilas o área de lavado. | Circuito de lavandería (1500 VA); entra al Bloque General. |
| **5** | `5 · Baño` | Tabla 220.42 | Tomacorrientes GFCI del lavatorio, secadora de cabello, rasuradora eléctrica y cepillo dental eléctrico. | Entra al Bloque General (usualmente `0 (Nota 10)` si ya se incluyó en el cálculo general). |
| **6** | `6 · Cocina eléctrica` | Tabla 220.55 | Cocina eléctrica residencial, plantilla de inducción o vitrocerámica, horno eléctrico empotrado y cocina doméstica 240 V. | Tabla 220.55 Col. C (1 unidad ≤ 12 kW → hasta 8000 W; >12 kW +5% por kW adicional). |
| **7** | `7 · Electrodoméstico fijo` | Art. 220.53 | Termoducha / calentador de agua (de paso o tanque), bomba de agua o hidroneumático, portón eléctrico, lavavajillas, triturador, extractor o microondas empotrado. | `< 4` equipos → **100%**; `≥ 4` equipos → **75%**. |
| **8** | `8 · Secadora eléctrica` | Art. 220.54 | Secadora de ropa eléctrica doméstica de 240 V. | $\max(5000\text{ W},\, P_{\text{sec}})$ por unidad (Tabla 220.54 si hay 5 o más). |
| **9** | `9 · Aire acondicionado` | Art. 220.60 | Equipos Mini-Split, aire acondicionado de ventana, unidades condensadoras centrales y sistemas de enfriamiento. | 100% en $P_{\text{AC}}$ (compite contra ID `11` → $\max(P_{\text{AC}}, P_{\text{calef}})$). |
| **10** | `10 · Carga especial (100%)` | 100% directo | Cargador de vehículo eléctrico (EV), subtablero o alimentador secundario, jacuzzi/sauna, soldadora o equipo que se desee computar al 100% sin reducción. | Entra siempre al **100%** directo. |
| **11** | `11 · Calefacción eléctrica` | Art. 220.51 | Calefactores eléctricos fijos de espacio, radiadores eléctricos de pared, piso radiante eléctrico y resistencias de calefacción ambiental. | 100% en $P_{\text{calef}}$ (compite contra ID `9` → $\max(P_{\text{AC}}, P_{\text{calef}})$). |
| **0** | `0 · Reserva / No computa` | Excluido | Espacio libre de reserva en el tablero para futuras ampliaciones (sin carga conectada). | Excluido del cálculo (`0 W`). |

---

## 2. Valores Predeterminados Aplicados al Cambiar `Tipo NEC:`

Cuando el usuario selecciona un nuevo código en el desplegable **`Tipo NEC:`** de una fila del Tablero:
1. Se conserva intacto el número de **`CIRCUITO`** de la fila.
2. Se rellenan automáticamente los campos técnicos predeterminados correspondientes al código NEC elegido (ver tabla inferior).
3. Se calcula de inmediato la corriente individual en **`FASE (A)`** (a 2 decimales, usando el número de circuito y el `FACTOR DE POTENCIA` del tablero) y se limpia cualquier valor previo de **`CAIDA VOLTAJE %`** para evitar datos obsoletos.
4. La acción queda registrada en el historial de deshacer (**`Ctrl+Z`**). Si el usuario edita posteriormente `DESCRIPCIÓN` o cualquier valor manual, el `necCircuitType` interno no cambia.

| ID | Descripción | Carga (W) | Voltaje (V) | F/N | T | Aislamiento | Protección | Polos | Amperios | Canalización |
|---:|---|---:|---:|---:|---:|---|---|---:|---:|---|
| **1** | `LUCES GENERALES` | `1500` | `120` | `12` | `12` | `THHN` | `AFCI` | `1` | `20` | `PVC - 13` |
| **2** | `TOMAS GENERALES` | `1500` | `120` | `12` | `12` | `THHN` | `AFCI` | `1` | `20` | `PVC - 13` |
| **3** | `TOMAS COCINA` | `1500` | `120` | `12` | `12` | `THHN` | `GFCI` | `1` | `20` | `PVC - 13` |
| **4** | `LAVANDERIA` | `1500` | `120` | `12` | `12` | `THHN` | `GFCI` | `1` | `20` | `PVC - 13` |
| **5** | `BAÑO` | `0 (Nota 10)` | `120` | `12` | `12` | `THHN` | `GFCI` | `1` | `20` | `PVC - 13` |
| **6** | `COCINA` | `8000` | `240` | `6` | `8` | `THHN` | `GFCI` | `2` | `50` | `PVC - 25` |
| **7** | `CALENTADOR DE AGUA` | `6000` | `240` | `6` | `8` | `THHN` | `GFCI` | `2` | `50` | `PVC - 25` |
| **8** | `SECADORA ELECTRICA` | `5000` | `240` | `10` | `10` | `THHN` | `GFCI` | `2` | `30` | `PVC - 19` |
| **9** | `AIRE ACONDICIONADO` | `2400` | `240` | `12` | `12` | `THHN` | `ESTÁNDAR` | `2` | `20` | `PVC - 13` |
| **10** | `CARGA ESPECIAL` | `3600` | `240` | `10` | `10` | `THHN` | `GFCI` | `2` | `30` | `PVC - 19` |
| **11** | `CALEFACCION ELECTRICA` | `3000` | `240` | `10` | `10` | `THHN` | `ESTÁNDAR` | `2` | `20` | `PVC - 19` |
| **0** | `RESERVA` | *(vacío)* | *(vacío)* | *(vacío)* | *(vacío)* | *(vacío)* | *(vacío)* | *(vacío)* | *(vacío)* | *(vacío)* |

---

## 3. Flujo en la Interfaz (Barra Flotante de la Tabla de Tablero)

1. **Asignación inicial y compatibilidad con proyectos anteriores:**
   - Al crear una **Tabla Tablero de Distribución (TA)** nueva, cada fila predeterminada nace con su `necCircuitType` asignado explícitamente (`1, 2, 3, 6, 3, 4, 7, 5, 0`).
   - En proyectos `.ple` guardados anteriormente (que aún no tenían `necCircuitType`), al seleccionar la tabla, editar una celda o ejecutar un cálculo, se infiere y fija automáticamente una única vez según la `DESCRIPCIÓN` inicial; a partir de ese momento queda bloqueado aunque se renombre la descripción.
2. **Duplicar circuitos con `Poner Circuito`:**
   - Si hay una fila de circuito seleccionada en el tablero, al presionar **`Poner Circuito`** se inserta una nueva fila justo debajo copiando todos los campos de la fila seleccionada y heredando su `necCircuitType`. Si no hay ninguna fila seleccionada, se agrega una fila nueva al final.
3. **Desplegable personalizado `Tipo NEC:` y tooltip de ayuda (1 segundo):**
   - Al hacer clic sobre cualquier fila de circuito del Tablero (`Tablero (TA) (Fila #N):`), la barra flotante muestra el desplegable **`Tipo NEC:`** que se despliega hacia arriba y lista **únicamente el número y nombre** del código (ej. `7 · Electrodoméstico fijo`), evitando redundar el artículo/tabla en el menú.
   - Al mantener el puntero del ratón durante **1 segundo (`1000 ms`)** sobre cualquier código de la lista desplegable (o sobre el botón del código seleccionado cuando la lista está cerrada), aparece un **tooltip flotante** con:
     - Nombre del código y su referencia normativa (`Art.` / `Tabla NEC`).
     - **Ejemplos de aparatos** que corresponden a esa categoría.
     - Resumen de la regla de demanda aplicada.
   - Al hacer clic en un código, se asigna el `necCircuitType` a la fila y se rellenan automáticamente sus valores predeterminados (Sección 2).
4. **Botones en la sección `Cálculos:` del Tablero:**
   - **Todo:** Ejecuta en secuencia automática:
     1. **Carga Total (kW)** — suma las cargas de todos los circuitos activos.
     2. **Carga Demandada (kW)** — aplica el Método Estándar del NEC (Art. 220 Parte III) usando el ID `necCircuitType` de cada fila y muestra el desglose por bloque.
     3. **Factor de Demanda (%)** — calcula $(\text{Carga Demandada} / \text{Carga Total}) \times 100$.
     4. **Corriente por Fase — columna `FASE (A)` y `CORRIENTE TOTAL POR FASE (A)`:**
        - Actualiza automáticamente el encabezado `FASE` a `FASE (A)` en tableros heredados.
        - Determina automáticamente la(s) fase(s) de cada circuito según el número en `CIRCUITO` (regla de barras 120/240 V: $\lfloor(n - 1)/2\rfloor \bmod 2$: `1, 2, 5, 6, 9, 10...` → Fase A; `3, 4, 7, 8, 11, 12...` → Fase B; circuitos bifásicos 240 V como `4 - 6` u `8 - 10` → ambas fases A y B).
        - Calcula la corriente individual $I = W / (V \cdot \text{FP})$ usando el `FACTOR DE POTENCIA` del pie de tabla (`0.95` por defecto; `1.0` si el ingeniero lo modifica) y la escribe a **2 decimales** en `A` y/o `B` (reemplazando las `X`; las filas de reserva quedan vacías).
        - Suma los totales exactos en `CORRIENTE TOTAL POR FASE (A)` a 2 decimales (ej. `100.88 A` y `87.72 A`), reporta el porcentaje de desbalance entre fases y alerta si un circuito de 240 V ocupa dos espacios en la misma fase (ej. `1 - 2`).
   - **Carga Total:** Calcula y rellena únicamente `CARGA TOTAL (kW)`.
   - **Carga Demandada:** Calcula y rellena únicamente `CARGA DEMANDADA (kW)` según el NEC.
   - **Factor Demanda:** Calcula y rellena únicamente `FACTOR DE DEMANDA (%)`.
   - **Corriente Fase:** Calcula y rellena la columna `FASE (A)` (2 decimales por fila) y `CORRIENTE TOTAL POR FASE (A)`.
