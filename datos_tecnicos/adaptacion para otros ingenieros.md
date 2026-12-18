Para que otros ingenieros eléctricos lo adopten como herramienta principal frente a AutoCAD, las mejoras de mayor impacto se dividen en 4 grupos:

1. Herramientas CAD esenciales de AutoCAD (productividad diaria)

Son las que cualquier usuario de AutoCAD busca en los primeros 5 minutos:

Desfase (OFFSET): duplicar líneas, rectángulos, círculos o arcos a una distancia exacta (indispensable para paredes de 15 cm, ductos paralelos, canalizaciones y retiros).
Recortar y Alargar (TRIM / EXTEND): cortar o extender trazos exactamente hasta la intersección con otro elemento (vanos de puertas, cruces de tubería, barras en unifilares).
Empalme y Chaflán (FILLET / CHAMFER): unir esquinas limpias con radio 0 o curvo (muros y curvas de conduit).
Igualar Propiedades (MATCHPROP / brocha): copiar en un clic capa, estilo continuo/discontinuo, espacio, grosor y transparencia de un objeto a otros.
Matriz Rectangular y Polar (ARRAY): distribuir luminarias o tomas en cuadrícula (N × M con separación exacta en metros) o en círculo.
Imanes avanzados (OSNAP) + Rastreo Polar: sumar imán a intersección, perpendicular, centro y cuadrantes (hoy solo hay extremos y puntos medios), más ángulos guía configurables (15°, 30°, 45°).
Selección Ventana vs. Cruce (Azul vs. Verde) y STRETCH: arrastrar izquierda→derecha selecciona solo lo contenido; derecha→izquierda lo que cruza; y STRETCH permite alargar cuartos o tablas sin romper uniones.
Calco arquitectónico de fondo en Plano (PDF/Imagen calibrable): cargar el plano arquitectónico del cliente en Plano, calibrar su escala marcando 2 puntos con medida conocida (ej. "esta pared mide 4.50 m"), bajarle opacidad y bloquearlo para diseñar toda la parte eléctrica encima.

2. Inteligencia Eléctrica (lo que AutoCAD normal NO trae)

Aquí es donde el programa puede superar a AutoCAD para ingenieros eléctricos:

Cuadro de Cargas (TA) con cálculos automáticos (NEC / Código Eléctrico CR):
Balanceo automático de fases (L1 / L2 / L3) con cálculo de % de desbalance.
Suma automática de VA, corriente por circuito, factor de demanda, calibre sugerido (AWG THHN), conductor de puesta a tierra (EGC) y diámetro de tubería EMT/PVC según llenado.
Alertas visuales si un circuito supera el 80% de carga continua o el calibre no corresponde al disyuntor.
Conteo automático de simbología y Lista de Materiales (BOM):
Contar automáticamente cuántos bloques de cada tipo hay en el Plano (tomacorrientes, interruptores, luminarias, paneles) y sumar metros lineales aproximados de tubería/cableado por capa, con exportación a CSV/Excel y sincronización con la tabla de simbología.
Calculadora integrada de Caída de Tensión (%ΔV): seleccionar una ruta o ingresar longitud, carga, tensión (120/240/208/480 V, 1Φ/3Φ) y calibre para validar < 3% ramal / < 5% total.
Medición de Área (AREA) con cálculo de carga por m²: útil para verificar área de construcción y carga mínima de iluminación (VA/m² según NEC Art. 220) en cada recinto.
Etiquetado incremental de circuitos (C-1, C-2, C-3...): clic tras clic incrementa automáticamente el número o letra del circuito sin editar texto uno por uno.
Generador base de Diagrama Unifilar desde el Tablero (TA): a partir de acometida, medidor, disyuntor principal, barras y subtableros ya llenados en la tabla TA, dibujar automáticamente el esqueleto del unifilar en Vista.

3. Láminas y Documentación Profesional

Múltiples láminas en Vista dentro del mismo .ple: por ejemplo Lámina 1/3: Iluminación, 2/3: Tomacorrientes, 3/3: Unifilar y Detalles, con exportación a un solo PDF multipágina conservando capas OCG.

Ventanas gráficas vivas (Viewports) en Vista: en lugar de copiar/pegar estático desde Plano, colocar un recorte a escala (1:50, 1:75, 1:100) que se actualice solo al editar el Plano y permita encender/apagar capas de forma independiente por lámina (ej. ocultar tomas en la lámina de iluminación).

Directriz con texto (MLEADER): flecha + codo horizontal + nota multilínea como una sola entidad editable (muy usada en notas de planos eléctricos y detalles).
Cotas encadenadas (DIMCONTINUE), angulares y de radio/diámetro.

4. Flujo de trabajo para otros ingenieros

Barra de comandos corta estilo AutoCAD (opcional abajo): escribir L, C, O, TR, M, CO, RO, MI + Enter y coordenadas relativas (@4.5,0 o @3<45). Hace que cualquier ingeniero que venga de AutoCAD se sienta en casa de inmediato.
Plantillas de proyecto (.ple base): guardar configuraciones iniciales (capas, cajetín, notas CFIA estándar, bloques frecuentes) para crear proyectos nuevos listos en un clic.
Paleta rápida de símbolos eléctricos en texto: botones de un clic para Φ, Ω, Ø, ±, °, ², ³ al editar textos o celdas de tablas.
Mi "Top 5" recomendado para empezar (mayor impacto real)
Calco arquitectónico calibrable en Plano (subir PDF/imagen del arquitecto y dibujar encima a escala real).
OFFSET + TRIM / EXTEND + OSNAP de intersección/perpendicular (resuelve el 80% de la fricción al dibujar).
Conteo automático de bloques + metros de cableado (BOM a CSV/tabla).
Cálculos automáticos en la tabla de Tablero TA (balance de fases, totales VA/A y alertas NEC).
Múltiples láminas en Vista + PDF multipágina (clave para proyectos medianos/grandes de CFIA).

Si te interesa implementar alguno (o armar una hoja de ruta por fases), dime por cuál quieres empezar y lo diseñamos a detalle.