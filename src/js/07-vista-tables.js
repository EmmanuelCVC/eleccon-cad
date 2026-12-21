// =========================================================================
// 7. INTERACCIÓN CON EL MOUSE Y TECLADO
// =========================================================================
function isVistaPresetTableTool(toolName) {
  return (
    toolName === 'vistaSummaryTable' ||
    toolName === 'vistaBoardTable' ||
    toolName === 'vistaNotesTable' ||
    toolName === 'vistaSymbolsTable'
  );
}

function setTool(toolName) {
  closeInlineCellEditor(true);
  closeBoardCircuitPicker();
  state.activeTool = toolName;
  state.drawPoints = [];
  if (toolName === 'wiring') {
    state.wiringTickCount = 2;
  }
  if (toolName === 'wiringBoard') {
    state.wiringBoardTickCount = 2;
  }
  state.wiringBoardCurvature = 0.14;
  state.activeWiringBoardAdjust = null;
  state.selectionBox = null;
  state.moveBasePoint = null;
  state.scaleBasePoint = null;
  state.cotaHoverTarget = null;
  state.trimPreview = null;
  state.trimDragging = false;
  state.trimDragChanged = false;
  state.gripMoveBase = null;
  state.directBodyDrag = null;
  hideDynamicInput();
  if (toolName === 'trim') {
    state.selectedIds.clear();
    if (typeof updateVistaTableQuickBarUI === 'function') updateVistaTableQuickBarUI();
  }

  const dynLbl = document.getElementById('dynamicDistLabel');
  if (dynLbl) dynLbl.textContent = toolName === 'scale' ? 'Escala (×):' : 'Dist (m):';
  if (dynamicDistInput) {
    dynamicDistInput.placeholder = toolName === 'scale' ? 'Ej: 2.0 o 0.5' : 'Ej: 3.50';
  }

  if (toolName !== 'placeBlock') {
    state.placingBlockId = null;
  }

  if (toolName === 'vistaPaste') {
    ensureVectorClipboardReady(false);
    if (typeof syncVistaPasteScaleUI === 'function') syncVistaPasteScaleUI('scale');
  }

  if (toolName === 'scale' && state.selectedIds.size === 0) {
    showToast('⚠️ Primero selecciona un objeto en el plano (o haz clic sobre uno)');
  }

  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.tool === toolName);
  });

  const wallBox = document.getElementById('wallThicknessBox');
  if (wallBox) wallBox.style.display = 'none';
  document.getElementById('wiringOptionsBox').style.display =
    (toolName === 'wiring' || toolName === 'wiringBoard') ? 'block' : 'none';
  const catetosWrap = document.getElementById('wiringCatetosOptionsWrap');
  if (catetosWrap) {
    catetosWrap.style.display = (toolName === 'wiring' || toolName === 'wiringBoard') ? 'block' : 'none';
  }
  const cornerOrderSel = document.getElementById('wiringCornerOrderSelect');
  if (cornerOrderSel) {
    cornerOrderSel.value = getWiringCornerOrder();
  }
  document.getElementById('textOptionsBox').style.display =
    toolName === 'text' ? 'block' : 'none';
  const sumBox = document.getElementById('vistaSummaryOptionsBox');
  if (sumBox) sumBox.style.display = isVistaPresetTableTool(toolName) ? 'block' : 'none';
  if (isVistaPresetTableTool(toolName)) {
    const inp = document.getElementById('vistaSummaryScaleInput');
    if (inp) inp.value = String(getVistaTableDisplaySize());
  }
  if (typeof syncVistaNotesWidthUI === 'function') syncVistaNotesWidthUI();
  const pasteBox = document.getElementById('vistaPasteOptionsBox');
  if (pasteBox) pasteBox.style.display = toolName === 'vistaPaste' ? 'block' : 'none';

  if (toolName === 'cableCalc' && state.workspaceMode === 'plano') {
    cableCalcState.pickingBoard = false;
    if (!hasActiveCableCalcSelection() && state.selectedIds.size > 0) {
      for (const sid of state.selectedIds) {
        const ent = state.entities.find(e => e && e.id === sid);
        if (!ent) continue;
        const comp = ent.type === 'wiring'
          ? traceConnectedWiringComponent({ wiringId: ent.id })
          : traceConnectedWiringComponent({ entityId: ent.id });
        if (comp.wiringIds.size > 0 || comp.boardRefIds.size > 0) {
          selectCableCalcComponent(comp);
          break;
        }
      }
    }
    renderCableCalcPanel();
  } else {
    cableCalcState.pickingBoard = false;
    const ccPanel = document.getElementById('cableCalcPanel');
    if (ccPanel) ccPanel.classList.remove('open');
  }

  renderBlocksLibrary();
  updateHudInstruction();
  if (typeof updateStatusUI === 'function') updateStatusUI();
}

let _activeToolTooltipBtn = null;
let _toolTooltipShowTimer = null;

function getToolInstructionHtml(toolKey) {
  if (!toolKey) return '';
  const wLines = state.wiringTickCount === 3 ? 3 : 2;
  const wCornerLbl = getWiringCornerOrderLabel(getActiveWiringCornerOrder(), true);
  const wbLines = state.wiringBoardTickCount === 3 ? 3 : 2;
  const map = {
    select: state.workspaceMode === 'vista'
      ? `${msIcon('arrow_selector_tool', 'ms-sm')} <b>Selección:</b> Clic sobre un dibujo o tabla para moverlo (mantén <b>Ctrl</b> para seleccionar varios); clic en la cuadrícula y mueve el puntero para crear área de selección. <b>Doble clic en cualquier casilla de tabla</b> edita el texto directamente (<b>Tab</b> pasa a la siguiente).`
      : `${msIcon('arrow_selector_tool', 'ms-sm')} <b>Selección:</b> Clic sobre un objeto para sombrearlo (mantén <b>Ctrl</b> para seleccionar varios); clic en la cuadrícula y mueve el puntero para crear área de selección. <b>Clic derecho (o tecla T)</b> rota 90°; <b>clic en un vértice</b> mueve desde ese vértice y <b>doble clic en texto</b> edita tamaño y fuente.`,
    line: `${msIcon('polyline', 'ms-sm')} <b>Línea:</b> Clic en puntos para trazar. Mantén <b>Ctrl</b> o <b>Alt</b> para forzar línea recta; escribe medida + <b>Enter</b> para longitud exacta. Al seleccionarla puedes ajustar <b>Continua / Discontinua</b>, espacio y transparencia.`,
    arrow: `${msIcon('line_end_arrow', 'ms-sm')} <b>Flecha:</b> <b>1)</b> Clic donde inicia la línea → <b>2)</b> Clic donde apunta la flecha (o escribe la longitud + <b>Enter</b>). Usa la <b>rueda del ratón</b> para ajustar el tamaño de la punta. Una vez colocada, selecciónala y mueve cualquiera de sus dos extremos para <b>acortar o agrandar</b> la línea.`,
    arc: `${msIcon('line_curve', 'ms-sm')} <b>Arco:</b> <b>1)</b> Clic en punto inicial → <b>2)</b> Clic en punto intermedio del arco → <b>3)</b> Clic en punto final. Al seleccionarlo puedes ajustar <b>Continua / Discontinua</b>, transparencia y <b>grosor absoluto (mm)</b>.`,
    rect: `${msIcon('rectangle', 'ms-sm')} <b>Rectángulo:</b> Clic en la primera esquina y clic en la esquina opuesta (crea los 4 lados independientes).`,
    circle: `${msIcon('radio_button_unchecked', 'ms-sm')} <b>Círculo:</b> Clic en el centro y luego clic para definir el radio (o escribe el radio + <b>Enter</b>).`,
    ellipse: `<svg class="ms-icon ms-sm" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><ellipse cx="12" cy="12" rx="9.5" ry="6"/></svg> <b>Elipse:</b> <b>1)</b> Clic en el centro → <b>2)</b> Clic en el extremo del primer semieje (o escribe medida + <b>Enter</b>) → <b>3)</b> Clic para definir el segundo semieje. Al seleccionarla puedes ajustar sus 4 cuadrantes, estilo discontinuo y transparencia.`,
    fill: `${msIcon('format_color_fill', 'ms-sm')} <b>Área:</b> Haz clic dentro de cualquier figura cerrada (rectángulo, polígono de líneas, círculo o elipse) para rellenarla.`,
    wiring: `${msIcon('cable', 'ms-sm')} <b>Cableado automático (${wLines} líneas — Clic derecho: 2/3 líneas | Tab/T: invertir esquina ${wCornerLbl}):</b> <b>1)</b> Clic en 1er Elemento → <b>2)</b> Clic en 2do Elemento (o clic en la <b>cuadrícula</b> para dar una vuelta; <b>Backspace</b> deshace la última vuelta).`,
    wiringBoard: `${msIcon('bolt', 'ms-sm')} <b>Referencia a TA automática (${wbLines} líneas — Clic derecho: 2/3 líneas | Tab/T: invertir esquina ${wCornerLbl}):</b> <b>1)</b> Clic en Elemento → <b>2)</b> Clic donde quedará el texto <b>T${getWiringBoardLetter()}/N</b>.`,
    cableCalc: `${msIcon('calculate', 'ms-sm')} <b>Calculador de Cable:</b> Haz clic en cualquier luz o cableado para sumar la distancia total de tubería y conductores (2/3 hilos) de todo el conjunto conectado. Mantén <b>Ctrl</b> + clic para agregar o quitar tramos individuales.`,
    vistaSummaryTable: `${msIcon('table_chart', 'ms-sm')} <b>Tabla Resumen del Proyecto:</b> Usa la <b>rueda del ratón</b> para ajustar tamaño (<b>1 = mínimo</b>) y <b>haz clic</b> en la hoja para colocarla. Cada casilla es una entrada de texto editable con doble clic.`,
    vistaBoardTable: `${msIcon('bolt', 'ms-sm')} <b>Tabla Tablero de Distribución (TA):</b> Usa la <b>rueda del ratón</b> para ajustar tamaño (<b>1 = mínimo</b>) y <b>haz clic</b> en la hoja para colocarla. Cada casilla es una entrada de texto editable con doble clic.`,
    vistaNotesTable: `${msIcon('edit_note', 'ms-sm')} <b>Tabla Notas Eléctricas Generales:</b> Usa la <b>rueda del ratón</b> para ajustar tamaño (<b>1 = mínimo</b>) y <b>haz clic</b> en la hoja para colocarla. Cada casilla es una entrada de texto editable con doble clic.`,
    vistaSymbolsTable: `${msIcon('category', 'ms-sm')} <b>Tabla de Simbología Eléctrica:</b> Usa la <b>rueda del ratón</b> para ajustar tamaño (<b>1 = mínimo</b>) y <b>haz clic</b> en la hoja para colocarla. Cada casilla es una entrada de texto editable con doble clic.`,
    vistaImageFrame: `${msIcon('image', 'ms-sm')} <b>Cuadro de Imagen:</b> Usa la <b>rueda del ratón</b> para ajustar tamaño inicial y <b>haz clic</b> en la hoja para colocarlo. Luego haz <b>doble clic sobre el cuadro</b> para cargar un PNG o JPEG; al seleccionarlo puedes <b>Recortar/Rotar</b>, ajustar marco y pie independiente.`,
    vistaPaste: `${msIcon('content_paste', 'ms-sm')} <b>Pegar Dibujo Vectorial:</b> Mueve el cursor sobre la hoja (usa la <b>rueda del ratón</b> o la casilla de escala para ajustar tamaño) y <b>haz clic</b> donde quieras colocar el dibujo copiado desde Plano.`,
    text: `${msIcon('text_fields', 'ms-sm')} <b>Casilla de Texto:</b> Elige texto, fuente AutoCAD y altura en el panel izquierdo y haz clic para colocarlo. <b>Clic derecho (o T)</b> rota 90°. <b>Doble clic</b> en un texto edita tamaño y fuente.`,
    move: `${msIcon('open_with', 'ms-sm')} <b>Mover:</b> Haz clic en el punto base de referencia y luego clic en el punto destino. Mantén <b>Ctrl</b> para mover ortogonalmente en línea.`,
    copy: `${msIcon('content_copy', 'ms-sm')} <b>Copiar:</b> Haz clic en el punto base y luego clic en cada punto donde quieras pegar una copia. Mantén <b>Ctrl</b> para mover y pegar ortogonalmente en línea.`,
    scale: `${msIcon('open_in_full', 'ms-sm')} <b>Escalar:</b> Haz clic en un punto base del objeto seleccionado y mueve el puntero para escalar en vivo (o escribe el factor + <b>Enter</b>).`,
    trim: `${msIcon('content_cut', 'ms-sm')} <b>Recortar (estilo AutoCAD):</b> Pasa el puntero sobre cualquier segmento de línea, círculo, arco o elipse y haz clic (o arrastra) para cortar únicamente el tramo entre intersecciones.`,
    measure: `${msIcon('straighten', 'ms-sm')} <b>Medir:</b> Haz clic en dos puntos para ver su distancia y ángulo.`,
    cota: `${msIcon('width', 'ms-sm')} <b>Cota:</b> <b>1)</b> Clic en el 1er objeto → <b>2)</b> Clic en el 2do objeto (agrega <b>+</b> en sus centros) → <b>3)</b> Mueve el puntero para elegir la distancia de la cota y haz clic. <b>Doble clic en la cota</b> cambia su tamaño (1 = estándar).`,
    pan: `${msIcon('pan_tool', 'ms-sm')} <b>Mover Vista:</b> Arrastra con el ratón para desplazarte por el plano (o mantén <b>Espacio</b> / botón central del ratón).`,
    placeBlock: `${msIcon('deployed_code', 'ms-sm')} <b>Insertar Bloque:</b> Haz clic en el plano para colocarlo. Pulsa <b>Clic Derecho</b> o <b>T</b> (o <b>R</b> / <b>Espacio</b>) para rotarlo 90°. <b>Esc</b> para salir.`,
    createBlock: state.workspaceMode === 'vista'
      ? `${msIcon('add_box', 'ms-sm')} <b>Crear Bloque de Vista:</b> Selecciona elementos en la hoja de Vista (mm) y guárdalos como un bloque reutilizable.`
      : `${msIcon('add_box', 'ms-sm')} <b>Crear Bloque:</b> Selecciona líneas en el plano y pulsa el botón para guardarlas como un bloque reutilizable.`,
    modePlano: `${msIcon('design_services', 'ms-sm')} <b>Pestaña Plano (en metros):</b> Creación del plano eléctrico y bloques.`,
    modeVista: `${msIcon('view_quilt', 'ms-sm')} <b>Pestaña Vista (en milímetros):</b> Configura el papel, agrega tablas o pega dibujos desde Plano.`
  };
  return map[toolKey] || '';
}

function getToolKeyForButton(btn) {
  if (!btn) return '';
  if (btn.dataset && btn.dataset.tool) return btn.dataset.tool;
  if (btn.id === 'btnCreateBlock') return 'createBlock';
  if (btn.id === 'btnModePlano') return 'modePlano';
  if (btn.id === 'btnModeVista') return 'modeVista';
  return '';
}

function showToolHoverTooltip(btn) {
  const tip = document.getElementById('toolHoverTooltip');
  if (!tip || !btn) return;
  const toolKey = getToolKeyForButton(btn);
  const html = getToolInstructionHtml(toolKey);
  if (!html) {
    hideToolHoverTooltip();
    return;
  }
  _activeToolTooltipBtn = btn;
  tip.innerHTML = html;
  tip.style.display = 'block';

  const rect = btn.getBoundingClientRect();
  const tipW = tip.offsetWidth || 340;
  const tipH = tip.offsetHeight || 60;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;

  let left, top;
  if (toolKey === 'modePlano' || toolKey === 'modeVista') {
    left = Math.max(8, Math.min(vw - tipW - 8, rect.left));
    top = Math.min(vh - tipH - 8, rect.bottom + 8);
  } else {
    left = rect.right + 10;
    if (left + tipW > vw - 10) {
      left = Math.max(8, rect.left - tipW - 10);
    }
    top = rect.top + (rect.height - tipH) * 0.5;
    top = Math.max(8, Math.min(vh - tipH - 8, top));
  }

  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  tip.classList.add('visible');
}

function scheduleToolHoverTooltip(btn, delayMs = 2000) {
  if (_toolTooltipShowTimer) {
    clearTimeout(_toolTooltipShowTimer);
    _toolTooltipShowTimer = null;
  }
  _toolTooltipShowTimer = setTimeout(() => {
    _toolTooltipShowTimer = null;
    showToolHoverTooltip(btn);
  }, delayMs);
}

function hideToolHoverTooltip() {
  if (_toolTooltipShowTimer) {
    clearTimeout(_toolTooltipShowTimer);
    _toolTooltipShowTimer = null;
  }
  _activeToolTooltipBtn = null;
  const tip = document.getElementById('toolHoverTooltip');
  if (!tip) return;
  tip.classList.remove('visible');
  tip.style.display = 'none';
}

function updateHudInstruction() {
  // Ya no se muestra barra fija sobre la cuadrícula; solo actualiza el tooltip si el puntero está sobre un botón
  if (_activeToolTooltipBtn) {
    showToolHoverTooltip(_activeToolTooltipBtn);
  }
}

function measureWorldTextWidth(text, fontKey, heightUnits, bold = undefined, italic = undefined) {
  if (!text) return 0;
  ctx.save();
  ctx.font = getCanvasCssFont(fontKey || 'Arial', 100, bold, italic);
  const wPx = ctx.measureText(String(text)).width;
  ctx.restore();
  return (wPx / 100) * heightUnits;
}

const MIN_VISTA_TABLE_SIZE = 1;
const MAX_VISTA_TABLE_SIZE = 20;
const DEFAULT_VISTA_TABLE_SIZE = 2;
const MIN_VISTA_TABLE_SCALE = 0.5;

function getVistaTableDisplaySize() {
  const inp = document.getElementById('vistaSummaryScaleInput');
  const raw = inp ? parseFloat(inp.value) : DEFAULT_VISTA_TABLE_SIZE;
  if (!Number.isFinite(raw)) return DEFAULT_VISTA_TABLE_SIZE;
  return Math.max(MIN_VISTA_TABLE_SIZE, Math.min(MAX_VISTA_TABLE_SIZE, Number(raw.toFixed(2))));
}

function formatVistaTableDisplaySize(sz = getVistaTableDisplaySize()) {
  const clamped = Math.max(MIN_VISTA_TABLE_SIZE, Math.min(MAX_VISTA_TABLE_SIZE, Number(sz || DEFAULT_VISTA_TABLE_SIZE)));
  if (clamped <= MIN_VISTA_TABLE_SIZE + 0.0001) return `${MIN_VISTA_TABLE_SIZE} (Mín.)`;
  return String(Number(clamped.toFixed(2)));
}

function adjustVistaTableSizeByWheel(deltaY) {
  const curSize = getVistaTableDisplaySize();
  const dir = deltaY < 0 ? 1 : -1;
  const step = (curSize > 4 || (curSize === 4 && dir > 0)) ? 0.5 : 0.25;
  let nextSize = curSize + dir * step;
  nextSize = Math.round(nextSize / step) * step;
  nextSize = Math.max(MIN_VISTA_TABLE_SIZE, Math.min(MAX_VISTA_TABLE_SIZE, Number(nextSize.toFixed(2))));
  const inp = document.getElementById('vistaSummaryScaleInput');
  if (inp) inp.value = String(Number(nextSize.toFixed(2)));
  if (typeof syncVistaNotesWidthUI === 'function') syncVistaNotesWidthUI();
  if (typeof updateStatusUI === 'function') updateStatusUI();
  return nextSize;
}

function getVistaSummaryScale() {
  return roundCoord(getVistaTableDisplaySize() * MIN_VISTA_TABLE_SCALE);
}

const DEFAULT_VISTA_NOTES_BASE_W = 240;

function getVistaNotesMinWidth(scale = 1.0, titleText = 'NOTAS ELÉCTRICAS GENERALES') {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const titleFontH = roundCoord(4.8 * s);
  const padX = roundCoord(1.8 * s);
  const measuredTitleW = measureWorldTextWidth(titleText || 'NOTAS ELÉCTRICAS GENERALES', 'Arial', titleFontH);
  return roundCoord(Math.max(40 * s, measuredTitleW + padX * 2 + 2.5 * s));
}

function getVistaNotesMaxWidth(scale = 1.0) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const paperW = (typeof state.vistaPaperWidth === 'number' && state.vistaPaperWidth >= 100) ? state.vistaPaperWidth : 900;
  const usableSheetW = Math.max(200, paperW - 20);
  return roundCoord(Math.max(usableSheetW, 350 * s));
}

function getVistaNotesEffectiveWidth(scale = 1.0, overrideW = undefined) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const minW = getVistaNotesMinWidth(s);
  const maxW = getVistaNotesMaxWidth(s);
  const rawDesired = (typeof overrideW === 'number' && Number.isFinite(overrideW) && overrideW > 0)
    ? overrideW
    : ((typeof state.vistaNotesCustomWidthMm === 'number' && Number.isFinite(state.vistaNotesCustomWidthMm) && state.vistaNotesCustomWidthMm > 0)
      ? state.vistaNotesCustomWidthMm
      : roundCoord(DEFAULT_VISTA_NOTES_BASE_W * s));
  return roundCoord(Math.max(minW, Math.min(maxW, rawDesired)));
}

function syncVistaNotesWidthUI() {
  const box = document.getElementById('vistaNotesWidthOptionsBox');
  if (box) box.style.display = state.activeTool === 'vistaNotesTable' ? 'block' : 'none';
  const inp = document.getElementById('vistaNotesWidthInput');
  const hint = document.getElementById('vistaNotesWidthHint');
  if (inp || hint) {
    const s = getVistaSummaryScale();
    const minW = getVistaNotesMinWidth(s);
    const maxW = getVistaNotesMaxWidth(s);
    const effW = getVistaNotesEffectiveWidth(s);
    if (inp) {
      inp.min = String(Number(minW.toFixed(1)));
      inp.max = String(Math.round(maxW));
      inp.value = String(Number(effW.toFixed(1)));
    }
    if (hint) {
      hint.textContent = `Mín: ${Math.round(minW)} mm (título) · Máx: ${Math.round(maxW)} mm`;
    }
  }
  if (typeof syncVistaSymbolsWidthUI === 'function') syncVistaSymbolsWidthUI();
}

const VISTA_SYMBOLS_COL1_BASE_W = 28;
const DEFAULT_VISTA_SYMBOLS_DESC_BASE_W = 160;

function getVistaSymbolsMinDescWidth(scale = 1.0, hdrText = 'DESCRIPCIÓN DE ELEMENTO') {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const hdrFontH = roundCoord(3.0 * s);
  const padX = roundCoord(1.8 * s);
  const measuredHdrW = measureWorldTextWidth(hdrText || 'DESCRIPCIÓN DE ELEMENTO', 'Arial', hdrFontH);
  return roundCoord(Math.max(40 * s, measuredHdrW + padX * 2 + 3.0 * s));
}

function getVistaSymbolsMaxDescWidth(scale = 1.0, col1WOverride = null) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const col1W = (typeof col1WOverride === 'number' && col1WOverride > 0) ? col1WOverride : roundCoord(VISTA_SYMBOLS_COL1_BASE_W * s);
  const paperW = (typeof state.vistaPaperWidth === 'number' && state.vistaPaperWidth >= 100) ? state.vistaPaperWidth : 900;
  const usableSheetW = Math.max(200, paperW - 20);
  return roundCoord(Math.max(usableSheetW - col1W, 246 * s));
}

function getVistaSymbolsEffectiveDescWidth(scale = 1.0, overrideW = undefined, col1WOverride = null) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const minW = getVistaSymbolsMinDescWidth(s);
  const maxW = getVistaSymbolsMaxDescWidth(s, col1WOverride);
  const rawDesired = (typeof overrideW === 'number' && Number.isFinite(overrideW) && overrideW > 0)
    ? overrideW
    : ((typeof state.vistaSymbolsCustomDescWidthMm === 'number' && Number.isFinite(state.vistaSymbolsCustomDescWidthMm) && state.vistaSymbolsCustomDescWidthMm > 0)
      ? state.vistaSymbolsCustomDescWidthMm
      : roundCoord(DEFAULT_VISTA_SYMBOLS_DESC_BASE_W * s));
  return roundCoord(Math.max(minW, Math.min(maxW, rawDesired)));
}

function syncVistaSymbolsWidthUI() {
  const box = document.getElementById('vistaSymbolsWidthOptionsBox');
  if (box) box.style.display = state.activeTool === 'vistaSymbolsTable' ? 'block' : 'none';
  const inp = document.getElementById('vistaSymbolsDescWidthInput');
  const hint = document.getElementById('vistaSymbolsWidthHint');
  if (!inp && !hint) return;
  const s = getVistaSummaryScale();
  const minW = getVistaSymbolsMinDescWidth(s);
  const maxW = getVistaSymbolsMaxDescWidth(s);
  const effW = getVistaSymbolsEffectiveDescWidth(s);
  if (inp) {
    inp.min = String(Number(minW.toFixed(1)));
    inp.max = String(Math.round(maxW));
    inp.value = String(Number(effW.toFixed(1)));
  }
  if (hint) {
    hint.textContent = `Mín: ${Math.round(minW)} mm · Máx: ${Math.round(maxW)} mm`;
  }
}

// Crea una casilla de texto (cellBox) para que CADA celda de cualquier tabla (incluso vacía) sea una entrada de texto editable
function makeTableCellEntity({ x, y, w, h, text = '', font = 'Arial', fontH = 3.2, align = 'left', valign = 'middle', padX = undefined, padY = undefined, bold = undefined, boldFirstLine = false, boldBeforeColon = false, layer = 'MUROS', groupId = null, extra = null }) {
  const cellX = roundCoord(x);
  const cellY = roundCoord(y);
  const cellW = roundCoord(w);
  const cellH = roundCoord(h);
  const fh = roundCoord(fontH);
  const effPadX = padX !== undefined ? roundCoord(padX) : roundCoord(fh * 0.45);
  const effPadY = padY !== undefined ? roundCoord(padY) : roundCoord(fh * 0.65);
  const ent = {
    id: uid(),
    type: 'text',
    x: align === 'center' ? roundCoord(cellX + cellW * 0.5) : roundCoord(cellX + effPadX),
    y: roundCoord(cellY + (cellH - fh) * 0.5),
    text: text !== undefined && text !== null ? String(text) : '',
    font,
    height: fh,
    rotation: 0,
    layer,
    groupId,
    cellBox: {
      x: cellX,
      y: cellY,
      w: cellW,
      h: cellH,
      align,
      valign,
      padX: effPadX,
      padY: effPadY
    }
  };
  if (bold !== undefined) ent.bold = bold;
  if (boldFirstLine) ent.boldFirstLine = true;
  if (boldBeforeColon) ent.boldBeforeColon = true;
  if (extra && typeof extra === 'object') Object.assign(ent, extra);
  return ent;
}

// =========================================================================
// CAJETÍN DE LÁMINA CFIA EN VISTA (MARCO, COORDENADAS A-G / 1-10 Y DATOS)
// =========================================================================
const VISTA_CAJETIN_INPUT_MAP = [
  ['proyecto', 'cajetinProyectoInput'],
  ['propietario', 'cajetinPropietarioInput'],
  ['identificacion', 'cajetinIdentificacionInput'],
  ['catastro', 'cajetinCatastroInput'],
  ['profesional', 'cajetinProfesionalInput'],
  ['contenido', 'cajetinContenidoInput'],
  ['distrito', 'cajetinDistritoInput'],
  ['canton', 'cajetinCantonInput'],
  ['provincia', 'cajetinProvinciaInput'],
  ['fecha', 'cajetinFechaInput'],
  ['lamina', 'cajetinLaminaInput']
];

function wrapTextToWidth(rawText, fontKey, fontH, maxW, bold = undefined) {
  const paragraphs = String(rawText || '').replace(/\r\n/g, '\n').split('\n');
  const wrapped = [];
  const pushSplitLongWord = (longWord) => {
    let chunk = '';
    for (const ch of Array.from(longWord)) {
      const nextChunk = chunk + ch;
      if (chunk && measureWorldTextWidth(nextChunk, fontKey, fontH, bold) > maxW) {
        wrapped.push(chunk);
        chunk = ch;
      } else {
        chunk = nextChunk;
      }
    }
    return chunk;
  };
  for (const para of paragraphs) {
    const trimmed = para.trimEnd();
    if (!trimmed) {
      wrapped.push('');
      continue;
    }
    if (measureWorldTextWidth(trimmed, fontKey, fontH, bold) <= maxW) {
      wrapped.push(trimmed);
      continue;
    }
    const words = trimmed.split(/\s+/);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measureWorldTextWidth(candidate, fontKey, fontH, bold) <= maxW) {
        current = candidate;
      } else {
        if (current) wrapped.push(current);
        if (measureWorldTextWidth(word, fontKey, fontH, bold) > maxW) {
          current = pushSplitLongWord(word);
        } else {
          current = word;
        }
      }
    }
    if (current) wrapped.push(current);
  }
  return wrapped;
}

function getVistaCajetinEntities(entitiesList = state.entities) {
  if (!Array.isArray(entitiesList)) return [];
  return entitiesList.filter(e => e && e.isVistaCajetin);
}

function hasVistaCajetinOnSheet(entitiesList = state.entities) {
  return getVistaCajetinEntities(entitiesList).length > 0;
}

function findVistaCajetinGroupId(entitiesList = state.entities) {
  const found = getVistaCajetinEntities(entitiesList).find(e => e.groupId);
  return found ? found.groupId : null;
}

function saveVistaCajetinToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY_VISTA_CAJETIN, JSON.stringify({
      ...state.vistaCajetin,
      dismissed: !!state.vistaCajetinDismissed
    }));
  } catch (e) { }
}

function readVistaCajetinFromInputs() {
  const next = { ...state.vistaCajetin };
  const chkVis = document.getElementById('chkVistaCajetinVisible');
  const chkCoords = document.getElementById('chkVistaCajetinCoords');
  if (chkVis) next.visible = !!chkVis.checked;
  if (chkCoords) next.showCoords = !!chkCoords.checked;
  for (const [key, domId] of VISTA_CAJETIN_INPUT_MAP) {
    const el = document.getElementById(domId);
    if (el) next[key] = el.value.replace(/\r\n/g, '\n');
  }
  state.vistaCajetin = next;
  saveVistaCajetinToStorage();
  return next;
}

function syncVistaCajetinInputsFromState() {
  const data = state.vistaCajetin || DEFAULT_VISTA_CAJETIN;
  for (const [key, domId] of VISTA_CAJETIN_INPUT_MAP) {
    const el = document.getElementById(domId);
    if (el && el.value !== (data[key] || '')) {
      el.value = data[key] || '';
    }
  }
  const chkCoords = document.getElementById('chkVistaCajetinCoords');
  if (chkCoords) chkCoords.checked = data.showCoords !== false;
  updateVistaCajetinUIState();
}

function updateVistaCajetinUIState() {
  const inVista = state.workspaceMode === 'vista';
  const onSheet = inVista
    ? hasVistaCajetinOnSheet(state.entities)
    : hasVistaCajetinOnSheet(state.vistaScene && state.vistaScene.entities);
  const chkVis = document.getElementById('chkVistaCajetinVisible');
  if (chkVis) {
    chkVis.checked = inVista ? onSheet : !!state.vistaCajetin.visible;
  }
  const btnRemove = document.getElementById('btnRemoveVistaCajetin');
  if (btnRemove) {
    btnRemove.disabled = !onSheet;
    btnRemove.style.opacity = onSheet ? '1' : '0.45';
  }
}

function syncCajetinStateFromCellEntity(ent) {
  if (!ent || !ent.cajetinField) return;
  const raw = String(ent.text || '').replace(/\r\n/g, '\n');
  const lines = raw.split('\n');
  const field = ent.cajetinField;
  const next = { ...state.vistaCajetin };

  if (field === 'proyecto') {
    const body = lines.filter((l, i) => !(i === 0 && /^PROYECTO\s*:?\s*$/i.test(l.trim())));
    next.proyecto = body.join(' ').replace(/^PROYECTO\s*:\s*/i, '').trim();
  } else if (field === 'propietario') {
    const body = lines.filter((l, i) => !(i === 0 && /^PROPIETARIO\s*:?\s*$/i.test(l.trim())));
    const idIdx = body.findIndex(l => /^IDENTIFICACI[ÓO]N\s*:/i.test(l.trim()));
    if (idIdx >= 0) {
      const nameLines = body.slice(0, idIdx).join(' ').replace(/^NOMBRE\s*:\s*/i, '').trim();
      const idLines = body.slice(idIdx).join(' ').replace(/^IDENTIFICACI[ÓO]N\s*:\s*/i, '').trim();
      next.propietario = nameLines;
      next.identificacion = idLines;
    } else {
      next.propietario = body.join(' ').replace(/^NOMBRE\s*:\s*/i, '').trim();
    }
  } else if (field === 'catastro') {
    const body = lines.filter((l, i) => !(i === 0 && /^PLANO\s+CATASTRO\s*:?\s*$/i.test(l.trim())));
    next.catastro = body.join(' ').replace(/^PLANO\s+CATASTRO\s*:\s*/i, '').trim();
  } else if (field === 'profesional') {
    const body = lines.filter((l, i) => !(i === 0 && /^PROFESIONAL\s+RESPONSABLE\s*:?\s*$/i.test(l.trim())));
    next.profesional = body.join(' ').replace(/^PROFESIONAL\s+RESPONSABLE\s*:\s*/i, '').trim();
  } else if (field === 'contenido') {
    const body = lines.filter((l, i) => !(i === 0 && /^CONTENIDO\s*:?\s*$/i.test(l.trim())));
    next.contenido = body.join('\n').replace(/^CONTENIDO\s*:\s*/i, '');
  } else if (field === 'ubicacion') {
    for (const l of lines) {
      if (/^DISTRITO\s*:/i.test(l.trim())) next.distrito = l.replace(/^DISTRITO\s*:\s*/i, '').trim();
      else if (/^CANT[ÓO]N\s*:/i.test(l.trim())) next.canton = l.replace(/^CANT[ÓO]N\s*:\s*/i, '').trim();
      else if (/^PROVINCIA\s*:/i.test(l.trim())) next.provincia = l.replace(/^PROVINCIA\s*:\s*/i, '').trim();
    }
  } else if (field === 'fecha') {
    next.fecha = raw.trim();
  } else if (field === 'lamina') {
    next.lamina = raw.trim();
  } else if (field === 'bottomNote') {
    next.bottomNote = raw;
  }

  state.vistaCajetin = next;
  saveVistaCajetinToStorage();
  syncVistaCajetinInputsFromState();
}

function syncVistaCajetinStateFromEntities(entitiesList = state.entities) {
  const cells = getVistaCajetinEntities(entitiesList).filter(e => e.type === 'text' && e.cajetinField);
  if (cells.length === 0) return false;
  const hasCoordTexts = getVistaCajetinEntities(entitiesList).some(e => e.type === 'text' && !e.cellBox && /^[A-G]$|^10$/.test(String(e.text || '').trim()));
  state.vistaCajetin.showCoords = hasCoordTexts;
  for (const c of cells) {
    syncCajetinStateFromCellEntity(c);
  }
  return true;
}

function buildVistaCajetinEntities(paperW, paperH, rawData = state.vistaCajetin, assignGroupId = null) {
  const W = Math.max(50, Number(paperW) || 900);
  const H = Math.max(50, Number(paperH) || 600);
  const s = Math.min(W / 900, H / 600);
  const data = { ...DEFAULT_VISTA_CAJETIN, ...(rawData || {}) };
  const showCoords = data.showCoords !== false;
  const layer = 'MUROS';
  const font = 'Arial';
  const gid = assignGroupId || ('grp_cajetin_' + uid());
  const out = [];

  const addLine = (x1, y1, x2, y2) => {
    out.push({
      id: uid(),
      type: 'line',
      x1: roundCoord(x1),
      y1: roundCoord(y1),
      x2: roundCoord(x2),
      y2: roundCoord(y2),
      layer,
      groupId: gid,
      isVistaCajetin: true
    });
  };

  const addCenteredLabel = (cx, boxB, boxH, txt, fh, bold = false) => {
    const tw = measureWorldTextWidth(txt, font, fh, bold);
    out.push({
      id: uid(),
      type: 'text',
      x: roundCoord(cx - tw * 0.5),
      y: roundCoord(boxB + boxH * 0.5 - fh * 0.36),
      alignCenterOnX: roundCoord(cx),
      text: txt,
      font,
      height: roundCoord(fh),
      rotation: 0,
      bold,
      layer,
      groupId: gid,
      isVistaCajetin: true
    });
  };

  const outerMargin = roundCoord(Math.min(10.0, Math.min(W, H) * 0.1));
  const xStripL = outerMargin;
  const yStripB = outerMargin;
  const xOuterL = roundCoord(outerMargin + (showCoords ? 6.5 * s : 0));
  const yOuterB = roundCoord(outerMargin + (showCoords ? 4.5 * s : 0));
  const xOuterR = roundCoord(W - outerMargin);
  const yOuterT = roundCoord(H - outerMargin);
  const borderGap = roundCoord(3.2 * s);
  const xInnerL = roundCoord(xOuterL + borderGap);
  const yInnerB = roundCoord(yOuterB + borderGap);
  const xInnerR = roundCoord(xOuterR - borderGap);
  const yInnerT = roundCoord(yOuterT - borderGap);

  // Marco exterior doble
  addLine(xOuterL, yOuterB, xOuterR, yOuterB);
  addLine(xOuterR, yOuterB, xOuterR, yOuterT);
  addLine(xOuterR, yOuterT, xOuterL, yOuterT);
  addLine(xOuterL, yOuterT, xOuterL, yOuterB);

  addLine(xInnerL, yInnerB, xInnerR, yInnerB);
  addLine(xInnerR, yInnerB, xInnerR, yInnerT);
  addLine(xInnerR, yInnerT, xInnerL, yInnerT);
  addLine(xInnerL, yInnerT, xInnerL, yInnerB);

  // Tira de coordenadas (A-G izquierda, 1-10 abajo) idéntica a PE-3.pdf
  if (showCoords) {
    const coordFontH = roundCoord(2.8 * s);
    addLine(xStripL, yStripB, xStripL, yOuterT);
    addLine(xStripL, yOuterT, xOuterL, yOuterT);
    addLine(xStripL, yStripB, xOuterR, yStripB);
    addLine(xOuterR, yStripB, xOuterR, yOuterB);
    addLine(xOuterL, yStripB, xOuterL, yOuterB);

    const rowLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
    const zoneH = (yOuterT - yOuterB) / rowLetters.length;
    const stripW = xOuterL - xStripL;
    for (let i = 0; i < rowLetters.length; i++) {
      const zB = yOuterB + i * zoneH;
      if (i > 0) addLine(xStripL, zB, xOuterL, zB);
      addCenteredLabel(xStripL + stripW * 0.5, zB, zoneH, rowLetters[i], coordFontH, false);
    }

    const zoneW = (xOuterR - xOuterL) / 10;
    const stripH = yOuterB - yStripB;
    for (let j = 0; j < 10; j++) {
      const zL = xOuterL + j * zoneW;
      if (j > 0) addLine(zL, yStripB, zL, yOuterB);
      addCenteredLabel(zL + zoneW * 0.5, yStripB, stripH, String(j + 1), coordFontH, false);
    }
  }

  // Columna derecha del Cajetín
  const innerW = Math.max(20, xInnerR - xInnerL);
  const innerH = Math.max(20, yInnerT - yInnerB);
  const colW = roundCoord(Math.min(82.0 * s, innerW * 0.38));
  const xDiv = roundCoord(xInnerR - colW);
  addLine(xDiv, yInnerB, xDiv, yInnerT);

  const basePadX = 2.6 * s;
  const basePadY = 1.8 * s;
  const maxTextW = Math.max(8, colW - 2 * basePadX);
  const baseFontH = 2.95 * s;
  const baseHdrFontH = 3.05 * s;

  const buildBoxTextAndMinH = (header, bodyLines, minH) => {
    const hdrWrapped = wrapTextToWidth(header, font, baseFontH, maxTextW, true);
    const bodyWrapped = [];
    for (const bl of bodyLines) {
      bodyWrapped.push(...wrapTextToWidth(bl, font, baseFontH, maxTextW, false));
    }
    const allLines = [...hdrWrapped, ...bodyWrapped];
    const lineStep = baseFontH * 1.28;
    const blockH = allLines.length * baseFontH + Math.max(0, allLines.length - 1) * (lineStep - baseFontH);
    const reqH = Math.max(minH, basePadY * 2 + blockH + 0.6 * s);
    return { text: allLines.join('\n'), h: reqH };
  };

  const ubicSpec = buildBoxTextAndMinH('UBICACIÓN:', [
    `DISTRITO: ${data.distrito || ''}`,
    `CANTON: ${data.canton || ''}`,
    `PROVINCIA: ${data.provincia || ''}`
  ], 32.0 * s);

  const contRawLines = String(data.contenido || '').replace(/\r\n/g, '\n').split('\n');
  const contSpec = buildBoxTextAndMinH('CONTENIDO:', contRawLines, 27.0 * s);
  const profSpec = buildBoxTextAndMinH('PROFESIONAL RESPONSABLE:', [data.profesional || ''], 12.5 * s);
  const catSpec = buildBoxTextAndMinH('PLANO CATASTRO:', [data.catastro || ''], 13.5 * s);
  const propSpec = buildBoxTextAndMinH('PROPIETARIO:', [
    `NOMBRE: ${data.propietario || ''}`,
    `IDENTIFICACIÓN: ${data.identificacion || ''}`
  ], 26.5 * s);
  const proySpec = buildBoxTextAndMinH('PROYECTO:', [data.proyecto || ''], 16.0 * s);

  const bottomH0 = 27.5 * s;
  const fechaValH0 = 13.0 * s;
  const fechaHdrH0 = 8.5 * s;
  const rawTotalBoxesH = bottomH0 + fechaValH0 + fechaHdrH0 + ubicSpec.h + contSpec.h + profSpec.h + catSpec.h + propSpec.h + proySpec.h;
  const vScale = rawTotalBoxesH > innerH * 0.94 ? (innerH * 0.94) / rawTotalBoxesH : 1.0;

  const fontH = roundCoord(baseFontH * vScale);
  const hdrFontH = roundCoord(baseHdrFontH * vScale);
  const padX = roundCoord(basePadX);
  const padY = roundCoord(basePadY * vScale);

  let curY = yInnerB;

  // 1) Casilla inferior en blanco (editable si el usuario desea anotar algo)
  const bottomH = roundCoord(bottomH0 * vScale);
  const yAfterBottom = roundCoord(curY + bottomH);
  addLine(xDiv, yAfterBottom, xInnerR, yAfterBottom);
  out.push(makeTableCellEntity({
    x: xDiv, y: curY, w: colW, h: bottomH,
    text: data.bottomNote || '', font, fontH, align: 'center', bold: false,
    layer, groupId: gid, extra: { isVistaCajetin: true, cajetinField: 'bottomNote' }
  }));
  curY = yAfterBottom;

  // 2) FECHA | LAMINA (valores y encabezados)
  const fechaW = roundCoord(colW * 0.36);
  const laminaW = roundCoord(colW - fechaW);
  const xSplit = roundCoord(xDiv + fechaW);
  const valH = roundCoord(fechaValH0 * vScale);
  const hdrH = roundCoord(fechaHdrH0 * vScale);
  const yAfterVal = roundCoord(curY + valH);
  const yAfterHdr = roundCoord(yAfterVal + hdrH);

  addLine(xDiv, yAfterVal, xInnerR, yAfterVal);
  addLine(xDiv, yAfterHdr, xInnerR, yAfterHdr);
  addLine(xSplit, curY, xSplit, yAfterHdr);

  out.push(makeTableCellEntity({
    x: xDiv, y: curY, w: fechaW, h: valH,
    text: data.fecha || '', font, fontH: hdrFontH, align: 'center', bold: false,
    layer, groupId: gid, extra: { isVistaCajetin: true, cajetinField: 'fecha' }
  }));
  out.push(makeTableCellEntity({
    x: xSplit, y: curY, w: laminaW, h: valH,
    text: data.lamina || '', font, fontH: hdrFontH, align: 'center', bold: false,
    layer, groupId: gid, extra: { isVistaCajetin: true, cajetinField: 'lamina' }
  }));
  addCenteredLabel(xDiv + fechaW * 0.5, yAfterVal, hdrH, 'FECHA', hdrFontH, true);
  addCenteredLabel(xSplit + laminaW * 0.5, yAfterVal, hdrH, 'LAMINA', hdrFontH, true);
  curY = yAfterHdr;

  // 3..8) UBICACIÓN, CONTENIDO, PROFESIONAL RESPONSABLE, PLANO CATASTRO, PROPIETARIO, PROYECTO
  const stackedBoxes = [
    { field: 'ubicacion', spec: ubicSpec },
    { field: 'contenido', spec: contSpec },
    { field: 'profesional', spec: profSpec },
    { field: 'catastro', spec: catSpec },
    { field: 'propietario', spec: propSpec },
    { field: 'proyecto', spec: proySpec }
  ];

  for (const item of stackedBoxes) {
    const bh = roundCoord(item.spec.h * vScale);
    const nextY = roundCoord(curY + bh);
    addLine(xDiv, nextY, xInnerR, nextY);
    out.push(makeTableCellEntity({
      x: xDiv, y: curY, w: colW, h: bh,
      text: item.spec.text, font, fontH, align: 'left', valign: 'top',
      padX, padY, boldFirstLine: true,
      layer, groupId: gid, extra: { isVistaCajetin: true, cajetinField: item.field }
    }));
    curY = nextY;
  }

  return out;
}

function upsertVistaCajetinOnSheet({ pushToHistory = true, selectGroup = false, showToastMsg = false } = {}) {
  const targetEntities = state.workspaceMode === 'vista' ? state.entities : state.vistaScene.entities;
  const existingGid = findVistaCajetinGroupId(targetEntities);
  const wasSelected = existingGid && state.workspaceMode === 'vista' &&
    targetEntities.some(e => e.groupId === existingGid && state.selectedIds.has(e.id));

  const data = { ...state.vistaCajetin, visible: true };
  state.vistaCajetin = data;
  state.vistaCajetinDismissed = false;
  saveVistaCajetinToStorage();

  const gid = existingGid || ('grp_cajetin_' + uid());
  const cajetinEnts = buildVistaCajetinEntities(state.vistaPaperWidth, state.vistaPaperHeight, data, gid);
  const filtered = targetEntities.filter(e => !e.isVistaCajetin);
  const nextEntities = [...cajetinEnts, ...filtered];

  if (state.workspaceMode === 'vista') {
    state.entities = nextEntities;
    state.vistaScene.entities = nextEntities;
    if (selectGroup || wasSelected) {
      state.selectedIds.clear();
      cajetinEnts.forEach(e => state.selectedIds.add(e.id));
      state.lastActiveTableGroupId = gid;
    }
    if (pushToHistory) {
      pushHistory();
    } else {
      saveSceneToStorage();
    }
    updateVistaTableQuickBarUI();
  } else {
    state.vistaScene.entities = nextEntities;
    saveInactiveSceneToStorage();
  }

  updateVistaCajetinUIState();
  if (showToastMsg) {
    showToast('🏷️ Cajetín aplicado y ajustado a la hoja de Vista');
  }
  return gid;
}

function removeVistaCajetinFromSheet({ pushToHistory = true, showToastMsg = false } = {}) {
  const targetEntities = state.workspaceMode === 'vista' ? state.entities : state.vistaScene.entities;
  const hadAny = hasVistaCajetinOnSheet(targetEntities);
  const filtered = targetEntities.filter(e => !e.isVistaCajetin);
  state.vistaCajetin.visible = false;
  state.vistaCajetinDismissed = true;
  saveVistaCajetinToStorage();

  if (hadAny) {
    if (state.workspaceMode === 'vista') {
      const validIds = new Set(filtered.map(e => e.id));
      state.selectedIds = new Set([...state.selectedIds].filter(id => validIds.has(id)));
      state.entities = filtered;
      state.vistaScene.entities = filtered;
      if (pushToHistory) {
        pushHistory();
      } else {
        saveSceneToStorage();
      }
      updateVistaTableQuickBarUI();
    } else {
      state.vistaScene.entities = filtered;
      saveInactiveSceneToStorage();
    }
  }

  updateVistaCajetinUIState();
  if (showToastMsg) {
    showToast('🗑️ Cajetín quitado de la hoja de Vista');
  }
}

function setVistaCajetinDateToday() {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  const formatted = `${dd}/${mm}/${yyyy}`;
  const inp = document.getElementById('cajetinFechaInput');
  if (inp) inp.value = formatted;
  state.vistaCajetin.fecha = formatted;
  saveVistaCajetinToStorage();
  if (state.workspaceMode === 'vista' && hasVistaCajetinOnSheet(state.entities)) {
    upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: false });
  }
  showToast(`📅 Fecha del cajetín actualizada a ${formatted}`);
}

function buildVistaActiveTableByTool(toolName, originX, originY, scale = 1.0, assignGroupId = null) {
  if (toolName === 'vistaSummaryTable') {
    return buildVistaSummaryTableEntities(originX, originY, scale, assignGroupId);
  }
  if (toolName === 'vistaBoardTable') {
    return buildVistaBoardTableEntities(originX, originY, scale, assignGroupId);
  }
  if (toolName === 'vistaNotesTable') {
    return buildVistaNotesTableEntities(originX, originY, scale, assignGroupId, getVistaNotesEffectiveWidth(scale));
  }
  if (toolName === 'vistaSymbolsTable') {
    return buildVistaSymbolsTableEntities(originX, originY, scale, assignGroupId, getVistaSymbolsEffectiveDescWidth(scale));
  }
  return buildVistaTableEntities(originX, originY, assignGroupId);
}

// 1) TABLA RESUMEN DEL PROYECTO (en mm para Vista; soporta 1 o múltiples tableros + columna Total automática)
const VISTA_SUMMARY_BASE_W = 100;
const VISTA_SUMMARY_LABEL_BASE_W = 64;
const VISTA_SUMMARY_BOARD_BASE_W = 36;
const VISTA_SUMMARY_ROW_SPECS = [
  { key: 'title', h: 6.2, fullSpan: true, isTitle: true, defaultText: 'TABLA RESUMEN DEL PROYECTO' },
  { key: 'header', h: 8.5, fullSpan: false, isHeader: true, defaultLeft: '' },
  { key: 'kva_totales', h: 4.9, fullSpan: false, isSummable: true, defaultLeft: 'kVA totales' },
  { key: 'kva_demandados', h: 4.9, fullSpan: false, isSummable: true, defaultLeft: 'kVA demandados' },
  { key: 'factor_demanda', h: 4.9, fullSpan: false, defaultLeft: 'Factor de demanda (%)' },
  { key: 'factor_potencia', h: 4.9, fullSpan: false, defaultLeft: 'Factor de potencia (PU)' },
  { key: 'section_acometida', h: 5.2, fullSpan: true, isSection: true, defaultText: 'Acometida' },
  { key: 'fases', h: 8.5, fullSpan: false, defaultLeft: 'Calibre de conductor(es) de Fases' },
  { key: 'neutro', h: 8.5, fullSpan: false, defaultLeft: 'Calibre de conductor(es) de Neutro' },
  { key: 'tierra', h: 8.5, fullSpan: false, defaultLeft: 'Calibre de conductor(es) de Tierra' },
  { key: 'longitud', h: 4.9, fullSpan: false, defaultLeft: 'Longitud (m)' },
  { key: 'voltaje_nominal', h: 4.9, fullSpan: false, defaultLeft: 'Voltaje Nominal (V)' },
  { key: 'voltaje_calculado', h: 4.9, fullSpan: false, defaultLeft: 'Voltaje calculado (V)' },
  { key: 'caida_voltios', h: 4.9, fullSpan: false, defaultLeft: 'Caída de voltaje (V)' },
  { key: 'caida_pct', h: 4.9, fullSpan: false, defaultLeft: 'Caida de voltaje (%)' }
];

function getVistaSummaryBaseWidth(boardCount = 1) {
  const n = Math.max(1, boardCount | 0);
  const dataCols = n >= 2 ? (n + 1) : 1; // Cuando hay >=2 tableros aparece la columna Total (Todos los Tableros)
  return VISTA_SUMMARY_LABEL_BASE_W + dataCols * VISTA_SUMMARY_BOARD_BASE_W;
}

function getDefaultSummaryBoardData(boardIdx = 0, customCode = null) {
  const letter = String.fromCharCode(65 + (boardIdx % 26));
  const suffix = boardIdx >= 26 ? String(Math.floor(boardIdx / 26)) : '';
  const code = customCode || `T${letter}${suffix}`;
  /* if (boardIdx === 0) {
    return {
      header: `Tablero : ${code}`,
      values: {
        kva_totales: '22.63 kVA',
        kva_demandados: '19.56 kVA',
        factor_demanda: '86.40 %',
        factor_potencia: '0.95',
        fases: 'No. 4 AWG Cu,\nTHHN/THWN-2',
        neutro: 'No. 4 AWG Cu,\nTHHN/THWN-2',
        tierra: 'No. 8 AWG Cu,\nTHHN/THWN-2',
        longitud: '22 m',
        voltaje_nominal: '240 V',
        voltaje_calculado: '236.59 V',
        caida_voltios: '3.41 V',
        caida_pct: '1.42 %'
      }
    };
  }
  if (boardIdx === 1) {
    return {
      header: `Tablero : ${code}`,
      values: {
        kva_totales: '16.46 kVA',
        kva_demandados: '15.64 kVA',
        factor_demanda: '95.02 %',
        factor_potencia: '0.95',
        fases: 'No. 4 AWG Cu,\nTHHN/THWN-2',
        neutro: 'No. 4 AWG Cu,\nTHHN/THWN-2',
        tierra: 'No. 8 AWG Cu,\nTHHN/THWN-2',
        longitud: '5 m',
        voltaje_nominal: '240 V',
        voltaje_calculado: '238.98 V',
        caida_voltios: '1.02 V',
        caida_pct: '0.43 %'
      }
    };
  } */
  return {
    header: `Tablero : ${code} (Medidor Nuevo)`,
    values: {
      kva_totales: '-',
      kva_demandados: '-',
      factor_demanda: '-',
      factor_potencia: '-',
      fases: 'No. 4 AWG Cu, THHN/THWN-2',
      neutro: 'No. 4 AWG Cu, THHN/THWN-2',
      tierra: 'No. 8 AWG Cu, THHN/THWN-2',
      longitud: '15',
      voltaje_nominal: '240',
      voltaje_calculado: '-',
      caida_voltios: '-',
      caida_pct: '-'
    }
  };
}

function getNextSummaryBoardCode(existingBoards) {
  const used = new Set();
  for (const b of (existingBoards || [])) {
    const m = String((b && b.header) || '').match(/\bT([A-Z]\d*)\b/i);
    if (m) used.add(`T${m[1].toUpperCase()}`);
  }
  for (let i = 0; i < 100; i++) {
    const letter = String.fromCharCode(65 + (i % 26));
    const suffix = i >= 26 ? String(Math.floor(i / 26)) : '';
    const candidate = `T${letter}${suffix}`;
    if (!used.has(candidate)) return candidate;
  }
  return `T${(existingBoards ? existingBoards.length : 0) + 1}`;
}

function parseSummaryKvaNumber(str) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim();
  if (!clean || clean === '-') return null;
  const m = clean.match(/[-+]?\d+(?:[.,]\d+)?/);
  if (!m) return null;
  const val = parseFloat(m[0].replace(',', '.'));
  return Number.isFinite(val) ? val : null;
}

function computeSummaryTotalCellText(rowKey, boardsList) {
  if (rowKey === 'header') return 'Total (Todos los\nTableros)';
  if (rowKey !== 'kva_totales' && rowKey !== 'kva_demandados') return '-';
  let sum = 0;
  let hasNum = false;
  let hasKvaSuffix = false;
  for (const b of (boardsList || [])) {
    const raw = b && b.values ? String(b.values[rowKey] || '') : '';
    if (/\bkVA\b/i.test(raw)) hasKvaSuffix = true;
    const val = parseSummaryKvaNumber(raw);
    if (val !== null) {
      sum += val;
      hasNum = true;
    }
  }
  if (!hasNum) return '-';
  const formatted = sum.toFixed(2);
  return hasKvaSuffix ? `${formatted} kVA` : formatted;
}

function buildVistaSummaryTableEntities(originX, originY, scale = 1.0, assignGroupId = null, customSummaryData = null) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const boards = (customSummaryData && Array.isArray(customSummaryData.boards) && customSummaryData.boards.length >= 1)
    ? customSummaryData.boards
    : [getDefaultSummaryBoardData(0)];
  const hasTotalCol = boards.length >= 2;
  const dataColCount = hasTotalCol ? (boards.length + 1) : 1;

  const colLabelW = roundCoord(VISTA_SUMMARY_LABEL_BASE_W * s);
  const colBoardW = roundCoord(VISTA_SUMMARY_BOARD_BASE_W * s);
  const totalW = roundCoord(colLabelW + dataColCount * colBoardW);
  const layer = (customSummaryData && customSummaryData.layer) || state.activeLayer || 'MUROS';
  const font = 'Arial';
  const baseFontH = roundCoord(2.85 * s);
  const titleFontH = roundCoord(3.8 * s);
  const sectionFontH = roundCoord(3.15 * s);
  const padXLabel = roundCoord(1.6 * s);
  const padXData = roundCoord(1.2 * s);
  const usableLabelW = Math.max(10 * s, (colLabelW - 2 * padXLabel) * 0.96);
  const usableDataW = Math.max(8 * s, (colBoardW - 2 * padXData) * 0.96);

  const titleText = (customSummaryData && typeof customSummaryData.titleText === 'string')
    ? customSummaryData.titleText
    : 'TABLA RESUMEN DEL PROYECTO';
  const sectionText = (customSummaryData && typeof customSummaryData.sectionText === 'string')
    ? customSummaryData.sectionText
    : 'Acometida';
  const rowLabels = (customSummaryData && customSummaryData.rowLabels) || {};
  const cellIds = (customSummaryData && customSummaryData.cellIds) || {};
  const manualTotalKey = (customSummaryData && customSummaryData.manualTotalKey) || null;
  const manualTotalText = (customSummaryData && customSummaryData.manualTotalText) || null;
  const prevTotalTexts = (customSummaryData && customSummaryData.totalTexts) || {};

  const out = [];
  let curY = originY;

  out.push({
    id: uid(),
    type: 'line',
    x1: roundCoord(originX),
    y1: roundCoord(curY),
    x2: roundCoord(originX + totalW),
    y2: roundCoord(curY),
    layer,
    groupId: assignGroupId
  });

  for (const spec of VISTA_SUMMARY_ROW_SPECS) {
    if (spec.fullSpan) {
      const rawTxt = spec.key === 'title' ? titleText : sectionText;
      const fh = spec.isTitle ? titleFontH : sectionFontH;
      const wrapFull = wrapTextToWidth(rawTxt, font, fh, (totalW - 2 * padXLabel) * 0.98, true);
      const lCnt = Math.max(1, wrapFull.length);
      const blockH = lCnt * fh + Math.max(0, lCnt - 1) * (fh * 0.28);
      const rowH = roundCoord(Math.max(spec.h * s, blockH + 2.0 * s));
      const nextY = roundCoord(curY - rowH);

      out.push({
        id: uid(),
        type: 'line',
        x1: roundCoord(originX),
        y1: nextY,
        x2: roundCoord(originX + totalW),
        y2: nextY,
        layer,
        groupId: assignGroupId
      });

      const fullEnt = makeTableCellEntity({
        x: originX,
        y: nextY,
        w: totalW,
        h: rowH,
        text: wrapFull.join('\n'),
        font,
        fontH: fh,
        align: 'center',
        padX: padXLabel,
        bold: true,
        layer,
        groupId: assignGroupId,
        extra: spec.isTitle
          ? { isSummaryTableTitle: true, summaryRowKey: spec.key, summaryRawText: rawTxt }
          : { isSummaryTableCell: true, summaryRowKey: spec.key, summaryRawText: rawTxt }
      });
      if (cellIds.full && cellIds.full[spec.key]) fullEnt.id = cellIds.full[spec.key];
      out.push(fullEnt);
      curY = nextY;
      continue;
    }

    // Fila multi-columna: [Etiqueta izquierda, Tablero 1..N, (Total si N>=2)]
    const rowCols = [];
    const rawLeft = typeof rowLabels[spec.key] === 'string' ? rowLabels[spec.key] : (spec.defaultLeft || '');
    rowCols.push({
      x: originX,
      w: colLabelW,
      align: 'left',
      padX: padXLabel,
      usableW: usableLabelW,
      bold: undefined,
      rawText: rawLeft,
      keepId: cellIds.labels ? cellIds.labels[spec.key] : null,
      extra: {
        isSummaryTableCell: true,
        isSummaryLabelCell: true,
        summaryRowKey: spec.key,
        summaryRawText: rawLeft
      }
    });

    for (let bi = 0; bi < boards.length; bi++) {
      const b = boards[bi];
      const rawB = spec.isHeader
        ? (typeof b.header === 'string' ? b.header : `Tablero : T${String.fromCharCode(65 + bi)}`)
        : (b.values && typeof b.values[spec.key] === 'string' ? b.values[spec.key] : '');
      rowCols.push({
        x: roundCoord(originX + colLabelW + bi * colBoardW),
        w: colBoardW,
        align: 'center',
        padX: padXData,
        usableW: usableDataW,
        bold: spec.isHeader ? true : undefined,
        rawText: rawB,
        keepId: (cellIds.boards && cellIds.boards[bi]) ? cellIds.boards[bi][spec.key] : null,
        extra: {
          isSummaryTableCell: true,
          isSummaryBoardHeader: Boolean(spec.isHeader),
          summaryRowKey: spec.key,
          summaryBoardIndex: bi,
          summaryRawText: rawB
        }
      });
    }

    if (hasTotalCol) {
      let rawTot;
      if (manualTotalKey === spec.key && typeof manualTotalText === 'string') {
        rawTot = manualTotalText;
      } else if (customSummaryData && customSummaryData.preserveExistingTotal && typeof prevTotalTexts[spec.key] === 'string') {
        rawTot = prevTotalTexts[spec.key];
      } else {
        rawTot = computeSummaryTotalCellText(spec.key, boards);
      }
      rowCols.push({
        x: roundCoord(originX + colLabelW + boards.length * colBoardW),
        w: colBoardW,
        align: 'center',
        padX: padXData,
        usableW: usableDataW,
        bold: spec.isHeader ? true : undefined,
        rawText: rawTot,
        keepId: cellIds.totals ? cellIds.totals[spec.key] : null,
        extra: {
          isSummaryTableCell: true,
          isSummaryTotalCol: true,
          summaryRowKey: spec.key,
          summaryRawText: rawTot
        }
      });
    }

    let maxBlockH = baseFontH;
    for (const col of rowCols) {
      const wrapped = wrapTextToWidth(col.rawText, font, baseFontH, col.usableW, col.bold);
      col.wrappedText = wrapped.join('\n');
      const lc = Math.max(1, wrapped.length);
      const bH = lc * baseFontH + Math.max(0, lc - 1) * (baseFontH * 0.28);
      if (bH > maxBlockH) maxBlockH = bH;
    }
    const rowH = roundCoord(Math.max(spec.h * s, maxBlockH + 2.0 * s));
    const nextY = roundCoord(curY - rowH);

    out.push({
      id: uid(),
      type: 'line',
      x1: roundCoord(originX),
      y1: nextY,
      x2: roundCoord(originX + totalW),
      y2: nextY,
      layer,
      groupId: assignGroupId
    });

    for (let ci = 1; ci <= dataColCount; ci++) {
      const divX = roundCoord(originX + colLabelW + (ci - 1) * colBoardW);
      out.push({
        id: uid(),
        type: 'line',
        x1: divX,
        y1: roundCoord(curY),
        x2: divX,
        y2: nextY,
        layer,
        groupId: assignGroupId
      });
    }

    for (const col of rowCols) {
      const cellEnt = makeTableCellEntity({
        x: col.x,
        y: nextY,
        w: col.w,
        h: rowH,
        text: col.wrappedText,
        font,
        fontH: baseFontH,
        align: col.align,
        padX: col.padX,
        bold: col.bold,
        layer,
        groupId: assignGroupId,
        extra: col.extra
      });
      if (col.keepId) cellEnt.id = col.keepId;
      out.push(cellEnt);
    }

    curY = nextY;
  }

  out.push(
    { id: uid(), type: 'line', x1: roundCoord(originX), y1: roundCoord(originY), x2: roundCoord(originX), y2: roundCoord(curY), layer, groupId: assignGroupId },
    { id: uid(), type: 'line', x1: roundCoord(originX + totalW), y1: roundCoord(originY), x2: roundCoord(originX + totalW), y2: roundCoord(curY), layer, groupId: assignGroupId }
  );

  return out;
}

function extractVistaSummaryTableData(groupId, entitiesList = state.entities) {
  const info = analyzeVistaTableGroup(groupId, entitiesList);
  if (!info || info.kind !== 'summary') return null;

  const cellEnts = entitiesList.filter(e => e.groupId === groupId && e.type === 'text' && e.cellBox);
  const bands = [];
  const sorted = cellEnts.slice().sort((a, b) => (b.cellBox.y + b.cellBox.h * 0.5) - (a.cellBox.y + a.cellBox.h * 0.5));
  for (const c of sorted) {
    const midY = c.cellBox.y + c.cellBox.h * 0.5;
    const lastBand = bands[bands.length - 1];
    if (lastBand && Math.abs(lastBand.midY - midY) < 1.2) {
      lastBand.cells.push(c);
    } else {
      bands.push({ midY, cells: [c] });
    }
  }
  bands.forEach(b => b.cells.sort((a, b2) => a.cellBox.x - b2.cellBox.x));

  const rawColXs = [];
  for (const c of cellEnts) {
    if (c.cellBox.w < info.totalW * 0.85) rawColXs.push(c.cellBox.x);
  }
  rawColXs.sort((a, b) => a - b);
  const colXs = [];
  for (const xVal of rawColXs) {
    if (colXs.length === 0 || Math.abs(xVal - colXs[colXs.length - 1]) > 1.2) {
      colXs.push(xVal);
    }
  }
  if (colXs.length < 2) {
    colXs.length = 0;
    colXs.push(info.minX, roundCoord(info.minX + VISTA_SUMMARY_LABEL_BASE_W * (info.scale || 1.0)));
  }

  const rightColXs = colXs.slice(1);
  const hdrBand = bands.find(b => b.cells.some(c => c.summaryRowKey === 'header' || /Tablero\s*:/i.test(c.text || ''))) || bands[1] || null;
  const lastRightX = rightColXs[rightColXs.length - 1];
  const lastHdrCell = hdrBand
    ? hdrBand.cells.find(c => Math.abs(c.cellBox.x - lastRightX) < 1.5)
    : null;
  const hasTotalCol = rightColXs.length >= 3 && Boolean(
    lastHdrCell && (lastHdrCell.isSummaryTotalCol || /^\s*Total\b/i.test(lastHdrCell.text || ''))
  );
  const boardColXs = hasTotalCol ? rightColXs.slice(0, -1) : rightColXs;
  const totalColX = hasTotalCol ? lastRightX : null;

  const inferSummaryRowKey = (bandCells, bandIdx) => {
    const tagged = bandCells.find(c => c.summaryRowKey);
    if (tagged) return tagged.summaryRowKey;
    const txtJoined = bandCells.map(c => c.text || '').join(' ').trim();
    if (/RESUMEN DEL PROYECTO/i.test(txtJoined)) return 'title';
    if (/^\s*Acometida\s*$/i.test(txtJoined)) return 'section_acometida';
    if (/kVA totales/i.test(txtJoined)) return 'kva_totales';
    if (/kVA demandados/i.test(txtJoined)) return 'kva_demandados';
    if (/Factor de demanda/i.test(txtJoined)) return 'factor_demanda';
    if (/Factor de potencia/i.test(txtJoined)) return 'factor_potencia';
    if (/Fases/i.test(txtJoined)) return 'fases';
    if (/Neutro/i.test(txtJoined)) return 'neutro';
    if (/Tierra/i.test(txtJoined)) return 'tierra';
    if (/Longitud/i.test(txtJoined)) return 'longitud';
    if (/Voltaje Nominal/i.test(txtJoined)) return 'voltaje_nominal';
    if (/Voltaje calculado/i.test(txtJoined)) return 'voltaje_calculado';
    if (/Voltios|Ca[ií]da de voltaje\s*\(\s*V\s*\)/i.test(txtJoined)) return 'caida_voltios';
    if (/Ca[ií]da de voltaje.*%/i.test(txtJoined)) return 'caida_pct';
    if (bandIdx === 1) return 'header';
    return VISTA_SUMMARY_ROW_SPECS[bandIdx] ? VISTA_SUMMARY_ROW_SPECS[bandIdx].key : null;
  };

  const readRawCellText = c => (typeof c.summaryRawText === 'string' ? c.summaryRawText : (c.text || ''));
  const findColCell = (bandCells, xTarget) => bandCells.find(c => Math.abs(c.cellBox.x - xTarget) < 1.5) || null;

  let titleText = 'TABLA RESUMEN DEL PROYECTO';
  let sectionText = 'Acometida';
  const rowLabels = {};
  const totalTexts = {};
  const cellIds = {
    full: {},
    labels: {},
    boards: boardColXs.map(() => ({})),
    totals: {}
  };
  const boards = boardColXs.map((_, bi) => ({
    header: `Tablero : T${String.fromCharCode(65 + bi)}`,
    values: {}
  }));

  bands.forEach((b, bIdx) => {
    const rKey = inferSummaryRowKey(b.cells, bIdx);
    if (!rKey) return;
    if (rKey === 'title' || rKey === 'section_acometida') {
      const fc = b.cells[0];
      if (fc) {
        if (rKey === 'title') titleText = readRawCellText(fc);
        else sectionText = readRawCellText(fc);
        cellIds.full[rKey] = fc.id;
      }
      return;
    }
    const lblCell = findColCell(b.cells, colXs[0]);
    if (lblCell) {
      rowLabels[rKey] = readRawCellText(lblCell);
      cellIds.labels[rKey] = lblCell.id;
    }
    for (let bi = 0; bi < boardColXs.length; bi++) {
      const bc = findColCell(b.cells, boardColXs[bi]);
      if (bc) {
        const valTxt = readRawCellText(bc);
        if (rKey === 'header') boards[bi].header = valTxt;
        else boards[bi].values[rKey] = valTxt;
        cellIds.boards[bi][rKey] = bc.id;
      }
    }
    if (hasTotalCol && totalColX !== null) {
      const tc = findColCell(b.cells, totalColX);
      if (tc) {
        totalTexts[rKey] = readRawCellText(tc);
        cellIds.totals[rKey] = tc.id;
      }
    }
  });

  return {
    layer: info.layer || state.activeLayer || 'MUROS',
    titleText,
    sectionText,
    rowLabels,
    boards,
    totalTexts,
    cellIds
  };
}

function rebuildPlacedVistaSummaryTable(groupId, { targetScale = null, pushHistoryFlag = true, overrideData = null, preserveEditingFocus = false, manualTotalKey = null, manualTotalText = null, preserveExistingTotal = false } = {}) {
  if (!groupId) return false;
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'summary') return false;

  const s = Math.max(MIN_VISTA_TABLE_SCALE, targetScale !== null ? targetScale : (info.scale || 1.0));
  const data = overrideData || extractVistaSummaryTableData(groupId, state.entities);
  if (!data) return false;
  data.manualTotalKey = manualTotalKey;
  data.manualTotalText = manualTotalText;
  data.preserveExistingTotal = preserveExistingTotal;

  const hadSelection = state.selectedIds.size > 0 && Array.from(state.selectedIds).some(id => {
    const ent = state.entities.find(e => e.id === id);
    return ent && ent.groupId === groupId;
  });
  const wasOnlyGroupSelected = hadSelection && Array.from(state.selectedIds).every(id => {
    const ent = state.entities.find(e => e.id === id);
    return ent && ent.groupId === groupId;
  });

  const firstIdx = state.entities.findIndex(e => e.groupId === groupId || e.parentTableGroupId === groupId);
  const removedIds = new Set();
  state.entities = state.entities.filter(e => {
    if (e.groupId === groupId || e.parentTableGroupId === groupId) {
      removedIds.add(e.id);
      return false;
    }
    return true;
  });

  const rebuilt = buildVistaSummaryTableEntities(info.minX, info.maxY, s, groupId, data);
  const insertAt = firstIdx >= 0 ? Math.min(firstIdx, state.entities.length) : state.entities.length;
  state.entities.splice(insertAt, 0, ...rebuilt);

  if (hadSelection) {
    if (wasOnlyGroupSelected) state.selectedIds.clear();
    else {
      for (const rid of removedIds) state.selectedIds.delete(rid);
    }
    for (const ent of rebuilt) state.selectedIds.add(ent.id);
  }
  state.lastActiveTableGroupId = groupId;
  if (pushHistoryFlag) pushHistory();
  if (!preserveEditingFocus) {
    updateVistaTableQuickBarUI();
    if (typeof updateStatusUI === 'function') updateStatusUI();
  }
  return true;
}

function addTableroToVistaSummaryTable() {
  if (state.workspaceMode !== 'vista') return false;
  closeInlineCellEditor(true);
  const info = findTargetVistaTableInfo('summary');
  if (!info) {
    showToast('⚠️ Haz clic en la Tabla Resumen del Proyecto primero');
    return false;
  }
  const data = extractVistaSummaryTableData(info.groupId, state.entities);
  if (!data) return false;
  const newIdx = data.boards.length;
  const nextCode = getNextSummaryBoardCode(data.boards);
  data.boards.push(getDefaultSummaryBoardData(newIdx, nextCode));
  rebuildPlacedVistaSummaryTable(info.groupId, { overrideData: data, pushHistoryFlag: true });
  const msg = data.boards.length === 2
    ? `➕ Tablero ${nextCode} agregado con columna Total (Todos los Tableros)`
    : `➕ Tablero ${nextCode} agregado y Total actualizado (${data.boards.length} tableros)`;
  showToast(msg);
  return true;
}

function removeTableroFromVistaSummaryTable() {
  if (state.workspaceMode !== 'vista') return false;
  closeInlineCellEditor(true);
  const info = findTargetVistaTableInfo('summary');
  if (!info) {
    showToast('⚠️ Haz clic en la Tabla Resumen del Proyecto primero');
    return false;
  }
  const data = extractVistaSummaryTableData(info.groupId, state.entities);
  if (!data) return false;
  if (data.boards.length <= 1) {
    showToast('⚠️ La Tabla Resumen debe mantener al menos 1 tablero');
    return false;
  }
  const removed = data.boards.pop();
  if (data.cellIds && Array.isArray(data.cellIds.boards)) {
    data.cellIds.boards.pop();
  }
  rebuildPlacedVistaSummaryTable(info.groupId, { overrideData: data, pushHistoryFlag: true });
  const label = (removed && removed.header) ? removed.header.replace(/\n+/g, ' ').trim() : 'último tablero';
  showToast(data.boards.length === 1
    ? `➖ ${label} eliminado (columna Total oculta con 1 tablero)`
    : `➖ ${label} eliminado (${data.boards.length} tableros restantes)`);
  return true;
}

function extractBoardCodeFromSummaryHeader(headerText) {
  const raw = String(headerText || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  if (!raw) return '';
  const mColon = raw.match(/Tablero\s*:\s*([A-Z0-9_-]+)/i);
  if (mColon) return mColon[1].toUpperCase();
  const mCode = raw.match(/\b(T[A-Z]\d*|T\d+)\b/i);
  if (mCode) return mCode[1].toUpperCase();
  return '';
}

function findVistaBoardTableDataByCode(boardCode, entitiesList = state.entities) {
  const targetCode = String(boardCode || '').trim().toUpperCase();
  if (!targetCode || !Array.isArray(entitiesList)) return null;

  const groupIds = new Set();
  for (const ent of entitiesList) {
    if (ent && ent.groupId) groupIds.add(ent.groupId);
  }

  for (const gid of groupIds) {
    const info = analyzeVistaTableGroup(gid, entitiesList);
    if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) continue;

    const groupCells = entitiesList.filter(e => e.groupId === gid && e.type === 'text' && e.cellBox);
    const titleCell = groupCells.find(c => /TABLERO DE DISTRIBUCI/i.test(c.text || ''))
      || groupCells.slice().sort((a, b) => b.cellBox.y - a.cellBox.y)[0];
    const titleTxt = titleCell ? String(titleCell.text || '').replace(/\r?\n/g, ' ').trim() : '';
    const parenMatch = titleTxt.match(/\(\s*([^)]+?)\s*\)/);
    const fallbackMatch = titleTxt.match(/TABLERO(?:\s+DE\s+DISTRIBUCI[ÓO]N)?\s*[:\-]?\s*([A-Z0-9_-]+)/i);
    const foundCode = (parenMatch ? parenMatch[1] : (fallbackMatch ? fallbackMatch[1] : 'TA')).trim().toUpperCase();
    if (foundCode !== targetCode) continue;

    const summaryCells = findVistaBoardSummaryCells(gid, entitiesList);
    const readCellNum = ref => {
      if (!ref || !ref.cell) return { val: NaN, text: '' };
      const raw = String(ref.cell.text || '').trim();
      const val = parseNumericBoardCellValue(raw);
      return { val, text: raw };
    };

    const pfRead = readCellNum(summaryCells && summaryCells.powerFactor);
    const dfRead = readCellNum(summaryCells && summaryCells.demandFactor);
    const demRead = readCellNum(summaryCells && summaryCells.demandLoad);
    const totRead = readCellNum(summaryCells && summaryCells.totalLoad);

    let totalLoadKw = totRead.val;
    if (!Number.isFinite(totalLoadKw) || totalLoadKw <= 0) {
      let sumW = 0;
      for (const row of info.dataRows) {
        const loadCell = row.cells && row.cells[2];
        if (!loadCell) continue;
        const wVal = parseNumericBoardCellValue(loadCell.text);
        if (Number.isFinite(wVal) && wVal > 0) sumW += wVal;
      }
      if (sumW > 0) totalLoadKw = sumW / 1000;
    }

    let demandFactor = dfRead.val;
    let demandFactorText = Number.isFinite(dfRead.val) ? dfRead.val.toFixed(2) : '';
    if (!Number.isFinite(demandFactor) && Number.isFinite(demRead.val) && Number.isFinite(totalLoadKw) && totalLoadKw > 0) {
      demandFactor = (demRead.val / totalLoadKw) * 100;
      demandFactorText = demandFactor.toFixed(2);
    }

    const powerFactor = (Number.isFinite(pfRead.val) && pfRead.val > 0 && pfRead.val <= 1) ? pfRead.val : NaN;
    let powerFactorText = '';
    if (Number.isFinite(powerFactor)) {
      const mPf = pfRead.text.replace(/,/g, '.').match(/\d+(?:\.\d+)?/);
      powerFactorText = mPf ? mPf[0] : powerFactor.toFixed(2);
    }

    const charsCell = groupCells.find(c => /CARACTER[ÍI]STICAS/i.test(c.text || ''));
    const charsText = charsCell ? String(charsCell.text || '') : '';
    const isThreePhase = /TRIF[ÁA]SIC|3\s*FASES|3\s*[ØΦ]/i.test(charsText);

    return {
      groupId: gid,
      code: foundCode,
      powerFactor,
      powerFactorText,
      demandFactor,
      demandFactorText,
      demandLoadKw: demRead.val,
      totalLoadKw,
      isThreePhase
    };
  }

  return null;
}

function parseSummaryAcometidaConductor(fasesText) {
  const raw = String(fasesText || '').replace(/\r?\n/g, ' ').replace(/\s+/g, ' ').trim();
  // Prioridad 1: patrón explícito "No. <N> [AWG|kcmil|MCM] [Cu|Al]"
  const explicitMatch = raw.match(/(?:N(?:[o°]\.?|\.)|#)\s*([0-9]+(?:\/0)?)\s*(?:AWG|KCMIL|MCM)?\s*(?:(CU|COBRE|COPPER|AL|ALUMINIO|ALUMINUM)\b)?/i);
  let awg = explicitMatch ? explicitMatch[1].toUpperCase() : '';
  if (!awg) {
    awg = typeof parseAwgGaugeFromBoardCell === 'function'
      ? parseAwgGaugeFromBoardCell(raw)
      : ((raw.match(/\b([0-9]+(?:\/0)?)\s*(?:AWG|KCMIL|MCM)\b/i) || raw.match(/\b([0-9]+(?:\/0)?)\b/))?.[1] || '');
  }
  let material = 'cu';
  const explicitMat = explicitMatch && explicitMatch[2] ? explicitMatch[2].toUpperCase() : '';
  if (explicitMat) {
    material = explicitMat.startsWith('AL') ? 'al' : 'cu';
  } else if (/\b(?:AL|ALUMINIO|ALUMINUM)\b/i.test(raw)) {
    material = 'al';
  } else if (/\b(?:CU|COBRE|COPPER)\b/i.test(raw)) {
    material = 'cu';
  }
  const conduit = /EMT|IMC|RMC|ACERO|STEEL|RIGID/i.test(raw) ? 'steel' : 'pvc';
  const parMatch = raw.match(/(\d+)\s*(?:por\s*fase|\/\s*fase|en\s*paralelo)/i);
  const parallelPerPhase = parMatch ? Math.max(1, parseInt(parMatch[1], 10) || 1) : 1;
  return { awg, material, conduit, parallelPerPhase };
}

async function calculateVistaSummaryTableAll(groupId = null) {
  if (state.workspaceMode !== 'vista') {
    showToast('Cambia a la pestaña Vista para calcular en la Tabla Resumen', 'warning');
    return null;
  }
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('summary');
  if (!info || info.kind !== 'summary') {
    showToast('Primero selecciona una Tabla Resumen del Proyecto en Vista', 'warning');
    return null;
  }

  const data = extractVistaSummaryTableData(info.groupId, state.entities);
  if (!data || !Array.isArray(data.boards) || data.boards.length === 0) {
    showToast('No se pudieron leer los tableros de la Tabla Resumen', 'warning');
    return null;
  }

  if (typeof loadAwgResistanceTable === 'function') {
    try {
      await loadAwgResistanceTable(false);
    } catch (err) {
      console.warn('No se pudo cargar la tabla de resistencias AWG:', err);
    }
  }

  const updatedBoards = [];
  const missingBoards = [];
  const warnings = [];
  const results = [];

  for (let bi = 0; bi < data.boards.length; bi++) {
    const b = data.boards[bi];
    if (!b.values) b.values = {};
    const code = extractBoardCodeFromSummaryHeader(b.header) || `T${String.fromCharCode(65 + bi)}`;
    const boardData = findVistaBoardTableDataByCode(code, state.entities);

    let exactKvaDem = null;
    let boardUpdated = false;

    if (boardData) {
      const pf = boardData.powerFactor;
      if (Number.isFinite(pf) && pf > 0) {
        b.values.factor_potencia = boardData.powerFactorText || pf.toFixed(2);
        boardUpdated = true;
      } else {
        warnings.push(`${code}: Factor de potencia inválido en Tabla ${code}`);
      }

      if (Number.isFinite(boardData.demandFactor)) {
        b.values.factor_demanda = boardData.demandFactorText || boardData.demandFactor.toFixed(2);
        boardUpdated = true;
      }

      if (Number.isFinite(boardData.totalLoadKw) && boardData.totalLoadKw >= 0 && Number.isFinite(pf) && pf > 0) {
        const kvaTot = boardData.totalLoadKw / pf;
        b.values.kva_totales = kvaTot.toFixed(2);
        boardUpdated = true;
      }

      if (Number.isFinite(boardData.demandLoadKw) && boardData.demandLoadKw >= 0 && Number.isFinite(pf) && pf > 0) {
        exactKvaDem = boardData.demandLoadKw / pf;
        b.values.kva_demandados = exactKvaDem.toFixed(2);
        boardUpdated = true;
      }
    } else {
      missingBoards.push(code);
    }

    // Cálculo de caída de voltaje de la Acometida usando datos de la Tabla Resumen y/o Tabla del Tablero
    const sDemKva = (exactKvaDem !== null && Number.isFinite(exactKvaDem))
      ? exactKvaDem
      : parseSummaryKvaNumber(b.values.kva_demandados);
    const lengthM = parseSummaryKvaNumber(b.values.longitud);
    const vNom = parseSummaryKvaNumber(b.values.voltaje_nominal);
    const cond = parseSummaryAcometidaConductor(b.values.fases);
    const rInfo = (typeof lookupNecTable9ResistanceOhmKm === 'function' && cond.awg)
      ? lookupNecTable9ResistanceOhmKm(cond.awg, { material: cond.material, conduit: cond.conduit })
      : null;

    let acometidaUpdated = false;
    let deltaVPct = null;
    let vDropV = null;
    let vCalc = null;

    if (Number.isFinite(sDemKva) && sDemKva > 0 && Number.isFinite(lengthM) && lengthM > 0 && Number.isFinite(vNom) && vNom > 0 && rInfo && rInfo.rOhmKm > 0) {
      const rEff = rInfo.rOhmKm / cond.parallelPerPhase;
      const kPhase = (boardData && boardData.isThreePhase) ? 100 : 200;
      deltaVPct = (kPhase * lengthM * sDemKva * rEff) / (vNom * vNom);
      vDropV = Number((vNom * (deltaVPct / 100)).toFixed(2));
      vCalc = Number((vNom - vDropV).toFixed(2));

      b.values.voltaje_calculado = vCalc.toFixed(2);
      b.values.caida_voltios = vDropV.toFixed(2);
      b.values.caida_pct = deltaVPct.toFixed(2);
      acometidaUpdated = true;
    } else if (boardData || Number.isFinite(sDemKva)) {
      if (!rInfo) warnings.push(`${code}: Calibre de fases "${cond.awg || '?'}" sin resistencia en resistencias_awg.js`);
      else if (!(Number.isFinite(lengthM) && lengthM > 0)) warnings.push(`${code}: Falta Longitud (m)`);
      else if (!(Number.isFinite(vNom) && vNom > 0)) warnings.push(`${code}: Falta Voltaje Nominal (V)`);
      else if (!(Number.isFinite(sDemKva) && sDemKva > 0)) warnings.push(`${code}: Falta kVA demandados`);
    }

    if (boardUpdated || acometidaUpdated) {
      updatedBoards.push(code);
    }
    results.push({
      code,
      boardFound: Boolean(boardData),
      kvaTotales: b.values.kva_totales,
      kvaDemandados: b.values.kva_demandados,
      factorDemanda: b.values.factor_demanda,
      factorPotencia: b.values.factor_potencia,
      voltajeCalculado: b.values.voltaje_calculado,
      caidaVoltios: b.values.caida_voltios,
      caidaPct: b.values.caida_pct,
      rOhmKm: rInfo ? rInfo.rOhmKm : null
    });
  }

  if (updatedBoards.length === 0) {
    const detail = missingBoards.length > 0
      ? `No se encontró la Tabla de Tablero en Vista para: ${missingBoards.join(', ')}`
      : (warnings[0] || 'No hay datos suficientes para calcular');
    showToast(detail, 'warning');
    return { updatedBoards, missingBoards, warnings, results };
  }

  rebuildPlacedVistaSummaryTable(info.groupId, { overrideData: data, pushHistoryFlag: true });

  let msg = `Tabla Resumen calculada (${updatedBoards.join(', ')})`;
  if (missingBoards.length > 0) msg += ` · Sin tabla en Vista: ${missingBoards.join(', ')}`;
  if (warnings.length > 0) msg += ` · ${warnings[0]}`;
  showToast(msg, (missingBoards.length > 0 || warnings.length > 0) ? 'warning' : 'calculate');
  return { updatedBoards, missingBoards, warnings, results };
}

// 2) TABLA TABLERO DE DISTRIBUCIÓN (TA) (en mm; cada casilla es una entrada de texto cellBox compacta)
function buildVistaBoardTableEntities(originX, originY, scale = 1.0, assignGroupId = null) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  // 14 columnas (310 mm base): CALIBRE (AWG) - AISLAMIENTO -> F/N (4), T (5), AISLAMIENTO (6); POLOS - AMPERIOS (A) -> POLOS (8), AMPERIOS (9); FASE -> A (11), B (12)
  const colW = [20, 48, 23, 19, 15, 13, 22, 26, 15, 19, 34, 16, 16, 24].map(w => roundCoord(w * s));
  const colX = [roundCoord(originX)];
  for (let i = 0; i < colW.length; i++) {
    colX.push(roundCoord(colX[i] + colW[i]));
  }
  const totalW = roundCoord(colX[colX.length - 1] - originX);
  const layer = state.activeLayer || 'MUROS';
  const font = 'Arial';
  const titleFontH = roundCoord(4.6 * s);
  const hdrFontH = roundCoord(2.85 * s);
  const subHdrFontH = roundCoord(2.35 * s);
  const cellFontH = roundCoord(2.95 * s);
  const footerFontH = roundCoord(2.75 * s);
  const out = [];

  const addLine = (x1, y1, x2, y2) => {
    out.push({
      id: uid(),
      type: 'line',
      x1: roundCoord(x1),
      y1: roundCoord(y1),
      x2: roundCoord(x2),
      y2: roundCoord(y2),
      layer,
      groupId: assignGroupId
    });
  };

  // Separación de doble línea entre bloques principales de la tabla
  const dblGap = roundCoord(Math.max(0.45, 0.7 * s));
  const halfDbl = roundCoord(dblGap * 0.5);

  let curY = originY;

  // Fila 0: Título "TABLERO DE DISTRIBUCIÓN (TA)" (en negrita)
  const titleH = roundCoord(8.0 * s);
  const yAfterTitle = roundCoord(curY - titleH);
  addLine(originX, curY, originX + totalW, curY);
  addLine(originX, yAfterTitle, originX + totalW, yAfterTitle);
  out.push(makeTableCellEntity({
    x: originX, y: yAfterTitle, w: totalW, h: titleH,
    text: 'TABLERO DE DISTRIBUCIÓN (TA)', font, fontH: titleFontH, align: 'center', bold: true, layer, groupId: assignGroupId
  }));
  // Doble línea horizontal entre Título y Cuerpo de Circuitos
  const yHdrTop = roundCoord(yAfterTitle - dblGap);
  addLine(originX, yHdrTop, originX + totalW, yHdrTop);
  curY = yHdrTop;

  // Fila 1: Encabezados de columnas (en negrita; CALIBRE (AWG) - AISLAMIENTO -> F/N | T | AISLAMIENTO; POLOS - AMPERIOS (A) -> POLOS | AMPERIOS; FASE -> A | B)
  const hdrH = roundCoord(12.2 * s);
  const yAfterHdr = roundCoord(curY - hdrH);
  const ySubMid = roundCoord(curY - hdrH * 0.52);
  addLine(originX, yAfterHdr, originX + totalW, yAfterHdr);
  // Línea horizontal intermedia entre CALIBRE (AWG) - AISLAMIENTO y F/N | T | AISLAMIENTO
  addLine(colX[4], ySubMid, colX[7], ySubMid);
  // Línea horizontal intermedia entre POLOS - AMPERIOS (A) y POLOS | AMPERIOS
  addLine(colX[8], ySubMid, colX[10], ySubMid);
  // Línea horizontal intermedia entre FASE y A | B
  addLine(colX[11], ySubMid, colX[13], ySubMid);

  const mainHeaders = [
    { col: 0, text: 'CIRCUITO' },
    { col: 1, text: 'DESCRIPCIÓN' },
    { col: 2, text: 'CARGA (W)' },
    { col: 3, text: 'VOLTAJE\n(V)' },
    { col: 7, text: 'PROTECCIÓN' },
    { col: 10, text: 'TIPO - TAMAÑO\nCANALIZACIÓN\n(mm)', fontH: roundCoord(2.55 * s) },
    { col: 13, text: 'CAIDA\nVOLTAJE %' }
  ];
  for (const mh of mainHeaders) {
    out.push(makeTableCellEntity({
      x: colX[mh.col], y: yAfterHdr, w: colW[mh.col], h: hdrH,
      text: mh.text, font, fontH: mh.fontH || hdrFontH, align: 'center', padX: 1.0 * s, bold: true, layer, groupId: assignGroupId
    }));
  }
  // Casilla superior "CALIBRE (AWG) - AISLAMIENTO"
  out.push(makeTableCellEntity({
    x: colX[4], y: ySubMid, w: colW[4] + colW[5] + colW[6], h: curY - ySubMid,
    text: 'CALIBRE (AWG) - AISLAMIENTO', font, fontH: roundCoord(2.55 * s), align: 'center', padX: 0.7 * s, bold: true, layer, groupId: assignGroupId
  }));
  // Subcolumnas inferiores: F/N | T | AISLAMIENTO
  out.push(makeTableCellEntity({
    x: colX[4], y: yAfterHdr, w: colW[4], h: ySubMid - yAfterHdr,
    text: 'F/N', font, fontH: subHdrFontH, align: 'center', padX: 0.5 * s, bold: true, layer, groupId: assignGroupId
  }));
  out.push(makeTableCellEntity({
    x: colX[5], y: yAfterHdr, w: colW[5], h: ySubMid - yAfterHdr,
    text: 'T', font, fontH: subHdrFontH, align: 'center', padX: 0.5 * s, bold: true, layer, groupId: assignGroupId
  }));
  out.push(makeTableCellEntity({
    x: colX[6], y: yAfterHdr, w: colW[6], h: ySubMid - yAfterHdr,
    text: 'AISLAMIENTO', font, fontH: subHdrFontH, align: 'center', padX: 0.5 * s, bold: true, layer, groupId: assignGroupId
  }));
  // Casilla superior "POLOS - AMPERIOS (A)"
  out.push(makeTableCellEntity({
    x: colX[8], y: ySubMid, w: colW[8] + colW[9], h: curY - ySubMid,
    text: 'POLOS - AMPERIOS (A)', font, fontH: roundCoord(2.5 * s), align: 'center', padX: 0.6 * s, bold: true, layer, groupId: assignGroupId
  }));
  // Subcolumnas inferiores: POLOS | AMPERIOS
  out.push(makeTableCellEntity({
    x: colX[8], y: yAfterHdr, w: colW[8], h: ySubMid - yAfterHdr,
    text: 'POLOS', font, fontH: subHdrFontH, align: 'center', padX: 0.5 * s, bold: true, layer, groupId: assignGroupId
  }));
  out.push(makeTableCellEntity({
    x: colX[9], y: yAfterHdr, w: colW[9], h: ySubMid - yAfterHdr,
    text: 'AMPERIOS', font, fontH: subHdrFontH, align: 'center', padX: 0.5 * s, bold: true, layer, groupId: assignGroupId
  }));
  // Casilla superior "FASE (A)"
  out.push(makeTableCellEntity({
    x: colX[11], y: ySubMid, w: colW[11] + colW[12], h: curY - ySubMid,
    text: 'FASE (A)', font, fontH: hdrFontH, align: 'center', padX: 0.8 * s, bold: true, layer, groupId: assignGroupId
  }));
  // Casillas inferiores "A" y "B"
  out.push(makeTableCellEntity({
    x: colX[11], y: yAfterHdr, w: colW[11], h: ySubMid - yAfterHdr,
    text: 'A', font, fontH: hdrFontH, align: 'center', padX: 0.6 * s, bold: true, layer, groupId: assignGroupId
  }));
  out.push(makeTableCellEntity({
    x: colX[12], y: yAfterHdr, w: colW[12], h: ySubMid - yAfterHdr,
    text: 'B', font, fontH: hdrFontH, align: 'center', padX: 0.6 * s, bold: true, layer, groupId: assignGroupId
  }));

  // Divisiones verticales en fila de encabezado
  for (let c = 1; c <= 13; c++) {
    if (c === 5 || c === 6 || c === 9 || c === 12) {
      addLine(colX[c], ySubMid, colX[c], yAfterHdr);
    } else {
      addLine(colX[c], curY, colX[c], yAfterHdr);
    }
  }
  curY = yAfterHdr;

  // Filas de circuitos (9 filas con F/N, T, AISLAMIENTO, POLOS, AMPERIOS, FASE (A) y tipo interno NEC Art. 220)
  const dataRows = [
    { h: 8.0 * s, necType: 1, cells: ['1', 'LUCES GENERALES', '1500', '120', '12', '12', 'THHN', 'AFCI', '1', '20', 'PVC - 13', '13.16', '', '2.21'] },
    { h: 8.0 * s, necType: 2, cells: ['2', 'TOMAS GENERALES', '1500', '120', '12', '12', 'THHN', 'AFCI', '1', '20', 'PVC - 13', '13.16', '', '1.99'] },
    { h: 8.0 * s, necType: 3, cells: ['3', 'TOMAS COCINA', '1500', '120', '12', '12', 'THHN', 'GFCI', '1', '20', 'PVC - 13', '', '13.16', '0.93'] },
    { h: 8.0 * s, necType: 6, cells: ['4 - 6', 'COCINA', '8000', '240', '6', '8', 'THHN', 'GFCI', '2', '50', 'PVC - 25', '35.09', '35.09', '0.45'] },
    { h: 8.0 * s, necType: 3, cells: ['5', 'TOMAS COCINA 2', '1500', '120', '12', '12', 'THHN', 'GFCI', '1', '20', 'PVC - 13', '13.16', '', '1.07'] },
    { h: 8.0 * s, necType: 4, cells: ['7', 'LAVANDERIA', '1500', '120', '12', '12', 'THHN', 'GFCI', '1', '20', 'PVC - 13', '', '13.16', '1.92'] },
    { h: 8.0 * s, necType: 7, cells: ['8 - 10', 'CALENTADOR DE AGUA', '6000', '240', '6', '8', 'THHN', 'GFCI', '2', '50', 'PVC - 25', '26.32', '26.32', '0.37'] },
    { h: 8.0 * s, necType: 5, cells: ['9', 'BAÑO', '0 (Nota 10)', '120', '12', '12', 'THHN', 'GFCI', '1', '20', 'PVC - 13', '0.00', '', '1.21'] },
    { h: 5.8 * s, necType: 0, cells: ['11 - 12', 'RESERVA', '', '', '', '', '', '', '', '', '', '', '', ''] }
  ];

  const yStartData = curY;
  for (const dr of dataRows) {
    const nextY = roundCoord(curY - dr.h);
    addLine(originX, nextY, originX + totalW, nextY);
    for (let c = 0; c < colW.length; c++) {
      out.push(makeTableCellEntity({
        x: colX[c], y: nextY, w: colW[c], h: dr.h,
        text: dr.cells[c] || '', font, fontH: cellFontH, align: 'center', padX: 0.7 * s, layer, groupId: assignGroupId,
        extra: { necCircuitType: dr.necType }
      }));
    }
    curY = nextY;
  }
  // Líneas verticales de las 14 columnas a través de las filas de circuitos
  for (let c = 1; c < colW.length; c++) {
    addLine(colX[c], yStartData, colX[c], curY);
  }

  // Doble línea horizontal separando el cuerpo de circuitos de la Fila Resumen 1
  const ySum1Top = roundCoord(curY - dblGap);
  addLine(originX, ySum1Top, originX + totalW, ySum1Top);
  curY = ySum1Top;

  // Fila Resumen 1 con doble línea vertical entre bloques:
  // [FACTOR DE POTENCIA | 0.95] || [FACTOR DE DEMANDA (%) | 86.42] || [CORRIENTE TOTAL POR FASE (A) | 100.9 A | 87.7 A] || [vacía]
  const sum1H = roundCoord(6.4 * s);
  const yAfterSum1 = roundCoord(curY - sum1H);
  addLine(originX, yAfterSum1, originX + totalW, yAfterSum1);
  const sum1DoubleSplits = new Set([3, 8, 13]);
  const sum1Spans = [
    { cStart: 0, cEnd: 2, text: 'FACTOR DE POTENCIA', bold: true },
    { cStart: 2, cEnd: 3, text: '0.95', extra: { boardField: 'powerFactor' } },
    { cStart: 3, cEnd: 7, text: 'FACTOR DE DEMANDA (%)', bold: true },
    { cStart: 7, cEnd: 8, text: '86.42', extra: { boardField: 'demandFactor' } },
    { cStart: 8, cEnd: 11, text: 'CORRIENTE TOTAL POR FASE (A)', bold: true },
    { cStart: 11, cEnd: 12, text: '100.88 A', extra: { boardField: 'phaseACurrent' } },
    { cStart: 12, cEnd: 13, text: '87.72 A', extra: { boardField: 'phaseBCurrent' } },
    { cStart: 13, cEnd: 14, text: '' }
  ];
  for (const sp of sum1Spans) {
    const leftPad = sum1DoubleSplits.has(sp.cStart) ? halfDbl : 0;
    const rightPad = sum1DoubleSplits.has(sp.cEnd) ? halfDbl : 0;
    const sx = roundCoord(colX[sp.cStart] + leftPad);
    const ex = roundCoord(colX[sp.cEnd] - rightPad);
    const sw = roundCoord(ex - sx);
    if (sp.cStart > 0) {
      if (sum1DoubleSplits.has(sp.cStart)) {
        addLine(colX[sp.cStart] - halfDbl, curY, colX[sp.cStart] - halfDbl, yAfterSum1);
        addLine(colX[sp.cStart] + halfDbl, curY, colX[sp.cStart] + halfDbl, yAfterSum1);
      } else {
        addLine(colX[sp.cStart], curY, colX[sp.cStart], yAfterSum1);
      }
    }
    out.push(makeTableCellEntity({
      x: sx, y: yAfterSum1, w: sw, h: sum1H,
      text: sp.text, font, fontH: footerFontH, align: 'center', padX: 0.7 * s,
      bold: sp.bold, boldBeforeColon: Boolean(sp.boldBeforeColon), layer, groupId: assignGroupId,
      extra: sp.extra || null
    }));
  }
  curY = yAfterSum1;

  // Doble línea horizontal separando la Fila Resumen 1 de la Fila Resumen 2
  const ySum2Top = roundCoord(curY - dblGap);
  addLine(originX, ySum2Top, originX + totalW, ySum2Top);
  curY = ySum2Top;

  // Fila Resumen 2 (Inferior) con doble línea vertical entre bloques:
  // [CARACTERÍSTICAS] || [CARGA DEMANDADA (kW) / 18.58] || [CARGA TOTAL (kW) / 21.50]
  const sum2H = roundCoord(11.0 * s);
  const yAfterSum2 = roundCoord(curY - sum2H);
  const ySum2Mid = roundCoord(curY - sum2H * 0.50);
  addLine(originX, yAfterSum2, originX + totalW, yAfterSum2);

  // Doble línea vertical entre Características y Carga Demandada (colX[10]) y entre Carga Demandada y Carga Total (colX[12])
  const x10L = roundCoord(colX[10] - halfDbl);
  const x10R = roundCoord(colX[10] + halfDbl);
  const x12L = roundCoord(colX[12] - halfDbl);
  const x12R = roundCoord(colX[12] + halfDbl);
  addLine(x10L, curY, x10L, yAfterSum2);
  addLine(x10R, curY, x10R, yAfterSum2);
  addLine(x12L, curY, x12L, yAfterSum2);
  addLine(x12R, curY, x12R, yAfterSum2);

  // Líneas horizontales internas (una por cada bloque, sin cruzar el hueco de la doble línea vertical)
  addLine(x10R, ySum2Mid, x12L, ySum2Mid);
  addLine(x12R, ySum2Mid, colX[14], ySum2Mid);

  // Características (cols 0..10, altura completa)
  out.push(makeTableCellEntity({
    x: colX[0], y: yAfterSum2, w: roundCoord(x10L - colX[0]), h: sum2H,
    text: 'CARACTERÍSTICAS: CENTRO DE CARGA MONOFÁSICO 120/240 V, 3 HILOS + TIERRA, 12 ESPACIOS, BARRAS DE 100 A,\nGABINETE NEMA 1 EMPOTRADO, CON BARRA DE TIERRA AISLADA DE BARRA DE NEUTRO.',
    font, fontH: footerFontH, align: 'center', padX: 0.9 * s,
    boldBeforeColon: true, layer, groupId: assignGroupId
  }));
  // Carga Demandada (kW): etiqueta superior + subcelda de valor inferior
  const sum2SubHdrH = roundCoord(curY - ySum2Mid);
  const sum2SubValH = roundCoord(ySum2Mid - yAfterSum2);
  out.push(makeTableCellEntity({
    x: x10R, y: ySum2Mid, w: roundCoord(x12L - x10R), h: sum2SubHdrH,
    text: 'CARGA DEMANDADA (kW)', font, fontH: roundCoord(2.55 * s), align: 'center', padX: 0.6 * s,
    bold: true, layer, groupId: assignGroupId
  }));
  out.push(makeTableCellEntity({
    x: x10R, y: yAfterSum2, w: roundCoord(x12L - x10R), h: sum2SubValH,
    text: '18.58', font, fontH: footerFontH, align: 'center', padX: 0.6 * s,
    layer, groupId: assignGroupId, extra: { boardField: 'demandLoadKw' }
  }));
  // Carga Total (kW): etiqueta superior + subcelda de valor inferior
  out.push(makeTableCellEntity({
    x: x12R, y: ySum2Mid, w: roundCoord(colX[14] - x12R), h: sum2SubHdrH,
    text: 'CARGA TOTAL (kW)', font, fontH: roundCoord(2.55 * s), align: 'center', padX: 0.6 * s,
    bold: true, layer, groupId: assignGroupId
  }));
  out.push(makeTableCellEntity({
    x: x12R, y: yAfterSum2, w: roundCoord(colX[14] - x12R), h: sum2SubValH,
    text: '21.50', font, fontH: footerFontH, align: 'center', padX: 0.6 * s,
    layer, groupId: assignGroupId, extra: { boardField: 'totalLoadKw' }
  }));
  curY = yAfterSum2;

  // Bordes verticales exteriores izquierdo y derecho
  addLine(originX, originY, originX, curY);
  addLine(originX + totalW, originY, originX + totalW, curY);

  return out;
}

function getEntityCenterPoint(ent) {
  if (!ent) return null;
  if (ent.type === 'line') {
    return { x: (ent.x1 + ent.x2) * 0.5, y: (ent.y1 + ent.y2) * 0.5 };
  } else if (ent.type === 'circle') {
    return { x: ent.cx, y: ent.cy };
  } else if (ent.type === 'ellipse') {
    return { x: ent.cx, y: ent.cy };
  } else if (ent.type === 'arc') {
    const ag = computeArcGeometry(ent);
    return ag ? { x: ag.midPoint.x, y: ag.midPoint.y } : { x: ent.mx, y: ent.my };
  } else if (ent.type === 'fill') {
    if (ent.shape === 'circle') return { x: ent.cx, y: ent.cy };
    if (ent.points && ent.points.length > 0) {
      let sx = 0, sy = 0;
      ent.points.forEach(p => { sx += p.x; sy += p.y; });
      return { x: sx / ent.points.length, y: sy / ent.points.length };
    }
  } else if (ent.type === 'text') {
    if (ent.cellBox) {
      return { x: ent.cellBox.x + ent.cellBox.w * 0.5, y: ent.cellBox.y + ent.cellBox.h * 0.5 };
    }
    return { x: ent.x, y: ent.y };
  } else if (ent.type === 'blockRef') {
    return { x: ent.x, y: ent.y };
  } else if (ent.type === 'imageFrame') {
    return { x: ent.x + ent.w * 0.5, y: ent.y + ent.h * 0.5 };
  }
  return null;
}

function analyzeVistaTableGroup(groupId, entitiesList = state.entities) {
  if (!groupId || !Array.isArray(entitiesList)) return null;
  const members = entitiesList.filter(e => e.groupId === groupId);
  if (members.length === 0) return null;
  const cellEnts = members.filter(e => e.type === 'text' && e.cellBox && typeof e.cellBox.x === 'number');
  if (cellEnts.length === 0) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const c of cellEnts) {
    const cb = c.cellBox;
    minX = Math.min(minX, cb.x);
    minY = Math.min(minY, cb.y);
    maxX = Math.max(maxX, cb.x + cb.w);
    maxY = Math.max(maxY, cb.y + cb.h);
  }
  const totalW = roundCoord(maxX - minX);
  const layer = cellEnts[0].layer || 'MUROS';

  if (members.some(e => e.isVistaCajetin)) {
    return {
      groupId,
      kind: 'cajetin',
      minX: roundCoord(minX),
      maxX: roundCoord(maxX),
      minY: roundCoord(minY),
      maxY: roundCoord(maxY),
      totalW,
      layer,
      dataRows: []
    };
  }

  // Detectar tipo de tabla por título o estructura
  const hasSimbologiaTitle = cellEnts.some(c =>
    /SIMBOLOG/i.test(c.text || '') || (c.text || '').trim().toUpperCase() === 'SIMBOLO'
  );
  const hasBoardTitle = cellEnts.some(c =>
    /TABLERO DE DISTRIBUCI/i.test(c.text || '') || (c.text || '').trim().toUpperCase() === 'CIRCUITO'
  );
  const hasNotesTitle = cellEnts.some(c =>
    Boolean(c.isNotesTableTitle) || Boolean(c.isNotesTableCell) || /NOTAS EL[EÉ]CTRICAS/i.test(c.text || '')
  );
  const hasSummaryTitle = cellEnts.some(c =>
    /TABLA RESUMEN DEL PROYECTO/i.test(c.text || '') || /RESUMEN DEL PROYECTO/i.test(c.text || '')
  ) || (cellEnts.some(c => /KVA TOTALES/i.test(c.text || '')) && cellEnts.some(c => /FACTOR DE DEMANDA/i.test(c.text || '')));

  if (hasSimbologiaTitle) {
    const sortedHdrCells = cellEnts.slice().sort((a, b) => b.cellBox.y - a.cellBox.y);
    const titleCell = sortedHdrCells.find(c => Boolean(c.isSymbolsTableTitle) || /SIMBOLOG/i.test(c.text || '')) || sortedHdrCells[0];
    const simboloHeader = cellEnts.find(c => Boolean(c.isSymbolsTableHdr) && (c.text || '').trim().toUpperCase() === 'SIMBOLO')
      || cellEnts.find(c => (c.text || '').trim().toUpperCase() === 'SIMBOLO');
    const descHeaderCell = cellEnts.find(c => /DESCRIPCI[OÓ]N/i.test(c.text || '') && Math.abs(c.cellBox.y - (simboloHeader ? simboloHeader.cellBox.y : 0)) < 1.0);
    const isCompactSym = cellEnts.some(c => Boolean(c.isSymbolsTableTitle) || Boolean(c.isSymbolsTableHdr) || Boolean(c.isSymbolsDescCell));
    const baseCol1W = isCompactSym ? VISTA_SYMBOLS_COL1_BASE_W : 44;
    const col1W = simboloHeader ? simboloHeader.cellBox.w : roundCoord(totalW * (baseCol1W / (baseCol1W + (isCompactSym ? DEFAULT_VISTA_SYMBOLS_DESC_BASE_W : 246))));
    const col2W = roundCoord(totalW - col1W);
    const divX = roundCoord(minX + col1W);
    const yAfterHdr = simboloHeader ? simboloHeader.cellBox.y : roundCoord(maxY - 12 * (col1W / baseCol1W));
    const scale = Math.max(0.1, roundCoord(col1W / baseCol1W));

    // Filas de datos: casillas de descripción en la columna derecha (debajo del encabezado)
    const descCells = cellEnts
      .filter(c => c.cellBox.x >= divX - 1.5 && c.cellBox.y < yAfterHdr - 0.5)
      .sort((a, b) => b.cellBox.y - a.cellBox.y);

    const dataRows = descCells.map((dc, idx) => ({
      index: idx,
      descCell: dc,
      cells: [dc],
      bottomY: roundCoord(dc.cellBox.y),
      topY: roundCoord(dc.cellBox.y + dc.cellBox.h),
      h: roundCoord(dc.cellBox.h)
    }));

    return {
      groupId,
      kind: 'symbols',
      minX: roundCoord(minX),
      maxX: roundCoord(maxX),
      minY: roundCoord(minY),
      maxY: roundCoord(maxY),
      totalW,
      col1W,
      col2W,
      divX,
      symCX: roundCoord(minX + col1W * 0.5),
      yAfterHdr: roundCoord(yAfterHdr),
      scale,
      layer,
      titleCell,
      simboloHeader,
      descHeaderCell,
      dataRows
    };
  }

  if (hasBoardTitle) {
    // Agrupar celdas por coordenada Y inferior redondeada a 0.1 mm
    const byY = new Map();
    for (const c of cellEnts) {
      const yKey = Math.round(c.cellBox.y * 10) / 10;
      if (!byY.has(yKey)) byY.set(yKey, []);
      byY.get(yKey).push(c);
    }
    // Una fila de circuito tiene exactamente 14 columnas (actual con F/N, T, AISLAMIENTO y POLOS, AMPERIOS), 13 u 11 columnas (formatos anteriores) de igual altura cb.h
    const circuitRows = [];
    for (const [, rowCells] of byY.entries()) {
      if (rowCells.length === 14 || rowCells.length === 13 || rowCells.length === 11) {
        const h0 = rowCells[0].cellBox.h;
        const sameHeight = rowCells.every(rc => Math.abs(rc.cellBox.h - h0) < Math.max(0.02, h0 * 0.05));
        const isHeaderRow = rowCells.some(rc => (rc.text || '').trim().toUpperCase() === 'CIRCUITO');
        if (sameHeight && !isHeaderRow) {
          const sortedCols = rowCells.slice().sort((a, b) => a.cellBox.x - b.cellBox.x);
          circuitRows.push({
            cells: sortedCols,
            bottomY: roundCoord(sortedCols[0].cellBox.y),
            topY: roundCoord(sortedCols[0].cellBox.y + sortedCols[0].cellBox.h),
            h: roundCoord(sortedCols[0].cellBox.h)
          });
        }
      }
    }
    const baseBoardW = circuitRows.some(r => r.cells.length === 14)
      ? 310
      : (circuitRows.some(r => r.cells.length === 13) ? 300 : 296);
    const scale = Math.max(0.1, roundCoord(totalW / baseBoardW));
    circuitRows.sort((a, b) => b.bottomY - a.bottomY);
    circuitRows.forEach((cr, idx) => { cr.index = idx; });

    return {
      groupId,
      kind: 'board',
      minX: roundCoord(minX),
      maxX: roundCoord(maxX),
      minY: roundCoord(minY),
      maxY: roundCoord(maxY),
      totalW,
      scale,
      layer,
      dataRows: circuitRows
    };
  }

  if (hasNotesTitle) {
    const sortedCells = cellEnts.slice().sort((a, b) => b.cellBox.y - a.cellBox.y);
    const titleCell = sortedCells.find(c => Boolean(c.isNotesTableTitle) || /NOTAS EL[EÉ]CTRICAS/i.test(c.text || '')) || sortedCells[0];
    const noteCells = sortedCells.filter(c => c.id !== titleCell.id);
    const rawScale = titleCell && titleCell.height
      ? (titleCell.height / 4.8)
      : (noteCells[0] && noteCells[0].height ? noteCells[0].height / 2.75 : totalW / DEFAULT_VISTA_NOTES_BASE_W);
    const scale = Math.max(0.1, roundCoord(rawScale));
    const dataRows = noteCells.map((nc, idx) => ({
      index: idx,
      cell: nc,
      cells: [nc],
      bottomY: roundCoord(nc.cellBox.y),
      topY: roundCoord(nc.cellBox.y + nc.cellBox.h),
      h: roundCoord(nc.cellBox.h)
    }));
    return {
      groupId,
      kind: 'notes',
      minX: roundCoord(minX),
      maxX: roundCoord(maxX),
      minY: roundCoord(minY),
      maxY: roundCoord(maxY),
      totalW,
      scale,
      layer,
      titleCell,
      noteCells,
      dataRows
    };
  }

  if (hasSummaryTitle) {
    const isCompact = cellEnts.some(c => Boolean(c.isSummaryTableTitle) || Boolean(c.isSummaryTableCell));
    let boardCount = 1;
    let hasTotalCol = false;
    const taggedIndices = cellEnts
      .filter(c => typeof c.summaryBoardIndex === 'number')
      .map(c => c.summaryBoardIndex);
    if (taggedIndices.length > 0) {
      boardCount = Math.max(1, Math.max(...taggedIndices) + 1);
      hasTotalCol = boardCount >= 2 || cellEnts.some(c => Boolean(c.isSummaryTotalCol));
    } else {
      const splitXs = [];
      cellEnts
        .filter(c => c.cellBox.w < totalW * 0.85)
        .map(c => c.cellBox.x)
        .sort((a, b) => a - b)
        .forEach(xv => {
          if (splitXs.length === 0 || Math.abs(xv - splitXs[splitXs.length - 1]) > 1.2) splitXs.push(xv);
        });
      const rightColsCount = Math.max(1, splitXs.length - 1);
      const hasTotalTagOrHdr = rightColsCount >= 3 && cellEnts.some(c =>
        Boolean(c.isSummaryTotalCol) || /^\s*Total\s*\(/i.test(c.text || '')
      );
      hasTotalCol = hasTotalTagOrHdr;
      boardCount = hasTotalCol ? Math.max(1, rightColsCount - 1) : rightColsCount;
    }
    const baseW = isCompact ? getVistaSummaryBaseWidth(boardCount) : 180;
    const scale = Math.max(0.1, roundCoord(totalW / baseW));
    return {
      groupId,
      kind: 'summary',
      minX: roundCoord(minX),
      maxX: roundCoord(maxX),
      minY: roundCoord(minY),
      maxY: roundCoord(maxY),
      totalW,
      scale,
      layer,
      boardCount,
      hasTotalCol,
      dataRows: []
    };
  }

  return {
    groupId,
    kind: 'other',
    minX: roundCoord(minX),
    maxX: roundCoord(maxX),
    minY: roundCoord(minY),
    maxY: roundCoord(maxY),
    totalW,
    layer,
    dataRows: []
  };
}

// Actualiza automáticamente tablas de simbología existentes (por ejemplo cargadas de localStorage)
// para que las líneas/círculos de los símbolos en la columna SIMBOLO sean editables independientemente.
function upgradeExistingVistaSymbolsTables(entitiesList) {
  if (!Array.isArray(entitiesList) || entitiesList.length === 0) return entitiesList;
  const groupIds = new Set();
  entitiesList.forEach(e => { if (e.groupId) groupIds.add(e.groupId); });

  const toRemoveIds = new Set();
  const toAddEntities = [];

  for (const gid of groupIds) {
    const info = analyzeVistaTableGroup(gid, entitiesList);
    if (!info || info.kind !== 'symbols') continue;

    for (const ent of entitiesList) {
      if (ent.groupId !== gid) continue;
      // 1) Si es una casilla cellBox en la columna izquierda SIMBOLO debajo del encabezado:
      if (ent.type === 'text' && ent.cellBox) {
        const cb = ent.cellBox;
        const isLeftCol = Math.abs(cb.x - info.minX) < 1.2 && Math.abs(cb.w - info.col1W) < 1.5;
        const isBelowHdr = cb.y < info.yAfterHdr - 0.5;
        if (isLeftCol && isBelowHdr) {
          toRemoveIds.add(ent.id);
          const rawTxt = (ent.text || '').trim();
          if (rawTxt) {
            const midY = roundCoord(cb.y + cb.h * 0.5);
            const lines = rawTxt.split('\n');
            if (lines.length === 2 && lines[0].trim() === 'M') {
              const h1 = roundCoord(2.55 * info.scale);
              const w1 = measureWorldTextWidth('M', 'Arial', h1);
              toAddEntities.push({
                id: uid(), type: 'text',
                x: roundCoord(info.symCX - w1 * 0.5),
                y: roundCoord(midY + 1.35 * info.scale - h1 * 0.36),
                alignCenterOnX: info.symCX,
                text: 'M', font: 'Arial', height: h1, rotation: 0,
                layer: ent.layer || info.layer, parentTableGroupId: gid, isSymbolGraphic: true
              });
              const h2 = roundCoord(1.85 * info.scale);
              const w2 = measureWorldTextWidth('kWh', 'Arial', h2);
              toAddEntities.push({
                id: uid(), type: 'text',
                x: roundCoord(info.symCX - w2 * 0.5),
                y: roundCoord(midY - 1.85 * info.scale - h2 * 0.36),
                alignCenterOnX: info.symCX,
                text: 'kWh', font: 'Arial', height: h2, rotation: 0,
                layer: ent.layer || info.layer, parentTableGroupId: gid, isSymbolGraphic: true
              });
            } else {
              const h = roundCoord(ent.height || 2.6 * info.scale);
              const w = measureWorldTextWidth(rawTxt, 'Arial', h);
              toAddEntities.push({
                id: uid(), type: 'text',
                x: roundCoord(info.symCX - w * 0.5),
                y: roundCoord(midY - h * 0.36),
                alignCenterOnX: info.symCX,
                text: rawTxt, font: 'Arial', height: h, rotation: 0,
                layer: ent.layer || info.layer, parentTableGroupId: gid, isSymbolGraphic: true
              });
            }
          }
          continue;
        }
      }

      // 2) Si es una línea, círculo o relleno dentro de la columna SIMBOLO (no borde de la tabla):
      if (ent.type === 'line') {
        const lxMin = Math.min(ent.x1, ent.x2);
        const lxMax = Math.max(ent.x1, ent.x2);
        const lyMax = Math.max(ent.y1, ent.y2);
        if (lxMin > info.minX + 0.5 && lxMax < info.divX - 0.5 && lyMax < info.yAfterHdr - 0.2) {
          delete ent.groupId;
          ent.parentTableGroupId = gid;
          ent.isSymbolGraphic = true;
        }
      } else if (ent.type === 'circle') {
        if (ent.cx - ent.r > info.minX + 0.3 && ent.cx + ent.r < info.divX - 0.3 && ent.cy < info.yAfterHdr - 0.2) {
          delete ent.groupId;
          ent.parentTableGroupId = gid;
          ent.isSymbolGraphic = true;
        }
      } else if (ent.type === 'fill') {
        const cp = getEntityCenterPoint(ent);
        if (cp && cp.x > info.minX + 0.5 && cp.x < info.divX - 0.5 && cp.y < info.yAfterHdr - 0.2) {
          delete ent.groupId;
          ent.parentTableGroupId = gid;
          ent.isSymbolGraphic = true;
        }
      }
    }
  }

  if (toRemoveIds.size > 0 || toAddEntities.length > 0) {
    const filtered = entitiesList.filter(e => !toRemoveIds.has(e.id));
    filtered.push(...toAddEntities);
    entitiesList.length = 0;
    entitiesList.push(...filtered);
  }
  return entitiesList;
}

function getTableGroupAllMemberIds(groupId) {
  if (!groupId) return [];
  const info = analyzeVistaTableGroup(groupId, state.entities);
  const ids = new Set();
  for (const el of state.entities) {
    if (el.groupId === groupId || el.parentTableGroupId === groupId) {
      ids.add(el.id);
    } else if (!el.groupId && info && info.kind === 'symbols') {
      const cp = getEntityCenterPoint(el);
      if (cp &&
        cp.x >= info.minX + 0.2 && cp.x <= info.divX - 0.2 &&
        cp.y >= info.minY + 0.2 && cp.y <= info.yAfterHdr - 0.2) {
        el.parentTableGroupId = groupId;
        el.isSymbolGraphic = true;
        ids.add(el.id);
      }
    }
  }
  return Array.from(ids);
}

function attachNewEntityToSymbolsTableIfInside(ent) {
  if (!ent || state.workspaceMode !== 'vista' || ent.groupId) return;
  const cp = getEntityCenterPoint(ent);
  if (!cp) return;
  const groupIds = new Set();
  state.entities.forEach(e => { if (e.groupId) groupIds.add(e.groupId); });
  for (const gid of groupIds) {
    const info = analyzeVistaTableGroup(gid, state.entities);
    if (!info || info.kind !== 'symbols') continue;
    if (cp.x >= info.minX && cp.x <= info.divX &&
      cp.y >= info.minY && cp.y <= info.yAfterHdr) {
      ent.parentTableGroupId = gid;
      ent.isSymbolGraphic = true;
      state.lastActiveTableGroupId = gid;
      state.lastActiveTableRowY = cp.y;
      return;
    }
  }
}

function findTargetVistaTableInfo(expectedKind) {
  const candidateGroupIds = [];
  if (state.editingInlineCellId) {
    const ed = state.entities.find(e => e.id === state.editingInlineCellId);
    if (ed && (ed.groupId || ed.parentTableGroupId)) {
      candidateGroupIds.push(ed.groupId || ed.parentTableGroupId);
    }
  }
  for (const sid of state.selectedIds) {
    const ent = state.entities.find(e => e.id === sid);
    if (ent && (ent.groupId || ent.parentTableGroupId)) {
      candidateGroupIds.push(ent.groupId || ent.parentTableGroupId);
    }
  }
  if (state.lastActiveTableGroupId) {
    candidateGroupIds.push(state.lastActiveTableGroupId);
  }
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const gid = state.entities[i].groupId;
    if (gid && !candidateGroupIds.includes(gid)) {
      candidateGroupIds.push(gid);
    }
  }

  for (const gid of candidateGroupIds) {
    const info = analyzeVistaTableGroup(gid, state.entities);
    if (info && (!expectedKind || info.kind === expectedKind)) {
      return info;
    }
  }
  return null;
}

function findSelectedDataRowInTable(info) {
  if (!info || !info.dataRows || info.dataRows.length === 0) return null;
  const testYs = [];
  if (state.editingInlineCellId) {
    const ed = state.entities.find(e => e.id === state.editingInlineCellId);
    const cp = getEntityCenterPoint(ed);
    if (cp) testYs.push(cp.y);
  }
  // Si solo hay algunos elementos seleccionados (no toda la tabla entera), usar su coordenada Y
  if (state.selectedIds.size > 0 && state.selectedIds.size < 18) {
    for (const sid of state.selectedIds) {
      const ent = state.entities.find(e => e.id === sid);
      if (!ent) continue;
      if (ent.groupId === info.groupId || ent.parentTableGroupId === info.groupId || !ent.groupId) {
        const cp = getEntityCenterPoint(ent);
        if (cp) testYs.push(cp.y);
      }
    }
  }
  if (typeof state.lastActiveTableRowY === 'number' && state.lastActiveTableGroupId === info.groupId) {
    testYs.push(state.lastActiveTableRowY);
  }
  for (const y of testYs) {
    const match = info.dataRows.find(r => y >= r.bottomY - 0.15 && y <= r.topY + 0.15);
    if (match) return match;
  }
  return null;
}

function getVistaBoardRowAtEntity(ent) {
  if (!ent) return null;
  if (ent.isSymbolGraphic && ent.parentTableGroupId) {
    const info = analyzeVistaTableGroup(ent.parentTableGroupId, state.entities);
    if (!info || info.kind !== 'symbols' || !info.dataRows || info.dataRows.length === 0) return null;
    const cp = getEntityCenterPoint(ent);
    if (!cp) return null;
    const matchedRow = info.dataRows.find(r => cp.y >= r.bottomY - 0.15 && cp.y <= r.topY + 0.15);
    return matchedRow ? { info, row: matchedRow } : null;
  }
  if (!ent.groupId || !ent.cellBox || typeof ent.cellBox.x !== 'number') return null;
  const info = analyzeVistaTableGroup(ent.groupId, state.entities);
  if (!info || (info.kind !== 'board' && info.kind !== 'notes' && info.kind !== 'symbols') || !info.dataRows || info.dataRows.length === 0) return null;
  const midY = roundCoord(ent.cellBox.y + ent.cellBox.h * 0.5);
  const matchedRow = info.dataRows.find(r => midY >= r.bottomY - 0.15 && midY <= r.topY + 0.15);
  if (!matchedRow) return null;
  return { info, row: matchedRow };
}

function findVistaSymbolsCellAtPoint(wx, wy) {
  if (state.workspaceMode !== 'vista') return null;
  const seen = new Set();
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const gid = state.entities[i].groupId;
    if (!gid || seen.has(gid)) continue;
    seen.add(gid);
    const info = analyzeVistaTableGroup(gid, state.entities);
    if (!info || info.kind !== 'symbols' || !info.dataRows || info.dataRows.length === 0) continue;
    if (wx < info.minX || wx > info.maxX || wy < info.minY || wy > info.yAfterHdr) continue;
    const matchedRow = info.dataRows.find(r => wy >= r.bottomY - 0.05 && wy <= r.topY + 0.05);
    if (matchedRow) {
      return {
        info,
        row: matchedRow,
        column: wx < info.divX ? 'symbol' : 'desc'
      };
    }
  }
  return null;
}

function getActiveSelectedBoardRow() {
  if (state.selectedIds.size === 0 || state.selectedIds.size > 15) return null;
  let firstRowInfo = null;
  for (const sid of state.selectedIds) {
    const ent = state.entities.find(e => e.id === sid);
    if (!ent || !ent.cellBox || !ent.groupId) return null;
    if (!firstRowInfo) {
      firstRowInfo = getVistaBoardRowAtEntity(ent);
      if (!firstRowInfo) return null;
    } else {
      if (ent.groupId !== firstRowInfo.info.groupId) return null;
      const midY = roundCoord(ent.cellBox.y + ent.cellBox.h * 0.5);
      if (midY < firstRowInfo.row.bottomY - 0.15 || midY > firstRowInfo.row.topY + 0.15) return null;
    }
  }
  return firstRowInfo;
}

// =========================================================================
// CÁLCULOS AUTOMÁTICOS DE TABLA DE TABLERO (CARGA TOTAL Y FACTOR DE DEMANDA)
// =========================================================================
function findVistaBoardSummaryCells(groupId, entitiesList = state.entities) {
  if (!groupId || !Array.isArray(entitiesList)) return null;
  const cells = entitiesList.filter(e => e && e.groupId === groupId && e.type === 'text' && e.cellBox);
  if (cells.length === 0) return null;

  const findRightValueCell = (labelRegex, fieldName) => {
    const tagged = cells.find(c => c.boardField === fieldName);
    if (tagged) return { cell: tagged, isCombined: false };
    const lbl = cells.find(c => labelRegex.test(c.text || ''));
    if (!lbl) return null;
    const rightX = lbl.cellBox.x + lbl.cellBox.w;
    const rightCell = cells.find(c =>
      c.id !== lbl.id &&
      Math.abs(c.cellBox.y - lbl.cellBox.y) < Math.max(0.8, lbl.cellBox.h * 0.25) &&
      Math.abs(c.cellBox.x - rightX) < Math.max(1.5, lbl.cellBox.w * 0.08)
    );
    if (rightCell) return { cell: rightCell, isCombined: false };
    return { cell: lbl, isCombined: true };
  };

  const findBelowValueCell = (labelRegex, fieldName) => {
    const tagged = cells.find(c => c.boardField === fieldName);
    if (tagged) return { cell: tagged, isCombined: false };
    const lbl = cells.find(c => labelRegex.test(c.text || ''));
    if (!lbl) return null;
    const belowCell = cells.find(c =>
      c.id !== lbl.id &&
      Math.abs(c.cellBox.x - lbl.cellBox.x) < Math.max(1.5, lbl.cellBox.w * 0.08) &&
      Math.abs((c.cellBox.y + c.cellBox.h) - lbl.cellBox.y) < Math.max(1.5, lbl.cellBox.h * 0.35)
    );
    if (belowCell) return { cell: belowCell, isCombined: false };
    return { cell: lbl, isCombined: true };
  };

  const findPhaseCurrentCells = () => {
    const taggedA = cells.find(c => c.boardField === 'phaseACurrent');
    const taggedB = cells.find(c => c.boardField === 'phaseBCurrent');
    if (taggedA && taggedB) return { phaseA: taggedA, phaseB: taggedB };
    const lbl = cells.find(c => /CORRIENTE\s+TOTAL\s+POR\s+FASE/i.test(c.text || ''));
    if (!lbl) return { phaseA: taggedA || null, phaseB: taggedB || null };
    const sameRowRight = cells
      .filter(c =>
        c.id !== lbl.id &&
        Math.abs(c.cellBox.y - lbl.cellBox.y) < Math.max(0.8, lbl.cellBox.h * 0.25) &&
        c.cellBox.x >= lbl.cellBox.x + lbl.cellBox.w - Math.max(1.5, lbl.cellBox.w * 0.08)
      )
      .sort((a, b) => a.cellBox.x - b.cellBox.x);
    return {
      phaseA: taggedA || sameRowRight[0] || null,
      phaseB: taggedB || sameRowRight[1] || null
    };
  };

  const phaseCells = findPhaseCurrentCells();
  return {
    powerFactor: findRightValueCell(/FACTOR DE POTENCIA/i, 'powerFactor'),
    demandFactor: findRightValueCell(/FACTOR DE DEMANDA/i, 'demandFactor'),
    demandLoad: findBelowValueCell(/CARGA DEMANDADA/i, 'demandLoadKw'),
    totalLoad: findBelowValueCell(/CARGA TOTAL/i, 'totalLoadKw'),
    phaseACurrent: phaseCells.phaseA,
    phaseBCurrent: phaseCells.phaseB
  };
}

// =========================================================================
// CATÁLOGO NEC (ART. 220 PARTE III) Y CÁLCULOS DEL TABLERO DE DISTRIBUCIÓN
// =========================================================================
const NEC_CIRCUIT_TYPES = [
  {
    id: 1, shortLabel: 'Iluminación general', label: '1 · Iluminación general', group: 'general', necRef: 'Tabla 220.42',
    examples: 'Lámparas de techo, bombillos LED, ojos de buey, apliques de pared, iluminación de pasillos/exterior y ventiladores de techo con luz.',
    ruleSummary: 'Se suma al Bloque General (primeros 3000 W al 100%, resto hasta 120 kW al 35%).',
    defaults: { desc: 'LUCES GENERALES', watts: '1500', volts: '120', fn: '12', t: '12', insul: 'THHN', prot: 'AFCI', poles: '1', amps: '20', conduit: 'PVC - 13' }
  },
  {
    id: 2, shortLabel: 'Tomacorrientes generales', label: '2 · Tomacorrientes generales', group: 'general', necRef: 'Tabla 220.42',
    examples: 'Tomacorrientes de sala, dormitorios, oficina, TV, computadoras, lámparas de mesa, cargadores y aparatos portátiles comunes.',
    ruleSummary: 'Se suma al Bloque General (Tabla 220.42).',
    defaults: { desc: 'TOMAS GENERALES', watts: '1500', volts: '120', fn: '12', t: '12', insul: 'THHN', prot: 'AFCI', poles: '1', amps: '20', conduit: 'PVC - 13' }
  },
  {
    id: 3, shortLabel: 'Tomas cocina (peq. electrodom.)', label: '3 · Tomas cocina (peq. electrodom.)', group: 'general', necRef: 'Art. 220.52(A)',
    examples: 'Licuadora, cafetera, tostadora, olla arrocera, freidora de aire, batidora, microondas de sobre, refrigeradora y tomas de desayunador/comedor.',
    ruleSummary: 'Pequeños electrodomésticos de cocina (1500 VA c/u); entra al Bloque General (Tabla 220.42).',
    defaults: { desc: 'TOMAS COCINA', watts: '1500', volts: '120', fn: '12', t: '12', insul: 'THHN', prot: 'GFCI', poles: '1', amps: '20', conduit: 'PVC - 13' }
  },
  {
    id: 4, shortLabel: 'Lavandería', label: '4 · Lavandería', group: 'general', necRef: 'Art. 220.52(B)',
    examples: 'Lavadora de ropa, plancha y tomacorrientes del cuarto de pilas o área de lavado.',
    ruleSummary: 'Circuito de lavandería (1500 VA); entra al Bloque General (Tabla 220.42).',
    defaults: { desc: 'LAVANDERIA', watts: '1500', volts: '120', fn: '12', t: '12', insul: 'THHN', prot: 'GFCI', poles: '1', amps: '20', conduit: 'PVC - 13' }
  },
  {
    id: 5, shortLabel: 'Baño', label: '5 · Baño', group: 'general', necRef: 'Tabla 220.42',
    examples: 'Tomacorrientes GFCI del lavatorio, secadora de cabello, rasuradora eléctrica y cepillo dental eléctrico.',
    ruleSummary: 'Entra al Bloque General (usualmente 0 W si ya se contabilizó en el cálculo general).',
    defaults: { desc: 'BAÑO', watts: '0 (Nota 10)', volts: '120', fn: '12', t: '12', insul: 'THHN', prot: 'GFCI', poles: '1', amps: '20', conduit: 'PVC - 13' }
  },
  {
    id: 6, shortLabel: 'Cocina eléctrica', label: '6 · Cocina eléctrica', group: 'range', necRef: 'Tabla 220.55',
    examples: 'Cocina eléctrica residencial, plantilla de inducción o vitrocerámica, horno eléctrico empotrado y cocina doméstica 240 V.',
    ruleSummary: 'Tabla 220.55 Columna C (1 unidad ≤ 12 kW → hasta 8000 W; >12 kW +5% por kW adicional).',
    defaults: { desc: 'COCINA', watts: '8000', volts: '240', fn: '6', t: '8', insul: 'THHN', prot: 'GFCI', poles: '2', amps: '50', conduit: 'PVC - 25' }
  },
  {
    id: 7, shortLabel: 'Electrodoméstico fijo', label: '7 · Electrodoméstico fijo', group: 'fixed', necRef: 'Art. 220.53',
    examples: 'Termoducha / calentador de agua (de paso o tanque), bomba de agua o hidroneumático, portón eléctrico, lavavajillas, triturador, extractor o microondas empotrado.',
    ruleSummary: 'Con menos de 4 equipos fijos entra al 100%; con 4 o más equipos se aplica 75%.',
    defaults: { desc: 'CALENTADOR DE AGUA', watts: '6000', volts: '240', fn: '6', t: '8', insul: 'THHN', prot: 'GFCI', poles: '2', amps: '50', conduit: 'PVC - 25' }
  },
  {
    id: 8, shortLabel: 'Secadora eléctrica', label: '8 · Secadora eléctrica', group: 'dryer', necRef: 'Art. 220.54',
    examples: 'Secadora de ropa eléctrica doméstica de 240 V.',
    ruleSummary: 'Mínimo 5000 W o potencia de placa (la mayor) por unidad; Tabla 220.54 si hay 5 o más.',
    defaults: { desc: 'SECADORA ELECTRICA', watts: '5000', volts: '240', fn: '10', t: '10', insul: 'THHN', prot: 'GFCI', poles: '2', amps: '30', conduit: 'PVC - 19' }
  },
  {
    id: 9, shortLabel: 'Aire acondicionado', label: '9 · Aire acondicionado', group: 'hvac_cooling', necRef: 'Art. 220.60',
    examples: 'Equipos Mini-Split, aire acondicionado de ventana, unidades condensadoras centrales y sistemas de enfriamiento.',
    ruleSummary: '100% (cargas no coincidentes: se toma el mayor entre el total de A/C y el total de Calefacción).',
    defaults: { desc: 'AIRE ACONDICIONADO', watts: '2400', volts: '240', fn: '12', t: '12', insul: 'THHN', prot: 'ESTÁNDAR', poles: '2', amps: '20', conduit: 'PVC - 13' }
  },
  {
    id: 10, shortLabel: 'Carga especial (100%)', label: '10 · Carga especial (100%)', group: 'direct100', necRef: '100% directo',
    examples: 'Cargador de vehículo eléctrico (EV), subtablero o alimentador secundario, jacuzzi/sauna, soldadora o equipo que se desee computar al 100% sin reducción.',
    ruleSummary: 'Entra siempre al 100% directo en la carga demandada.',
    defaults: { desc: 'CARGA ESPECIAL', watts: '3600', volts: '240', fn: '10', t: '10', insul: 'THHN', prot: 'GFCI', poles: '2', amps: '30', conduit: 'PVC - 19' }
  },
  {
    id: 11, shortLabel: 'Calefacción eléctrica', label: '11 · Calefacción eléctrica', group: 'hvac_heating', necRef: 'Art. 220.51',
    examples: 'Calefactores eléctricos fijos de espacio, radiadores eléctricos de pared, piso radiante eléctrico y resistencias de calefacción ambiental.',
    ruleSummary: '100% (cargas no coincidentes Art. 220.60: compite contra el total de A/C y entra la mayor).',
    defaults: { desc: 'CALEFACCION ELECTRICA', watts: '3000', volts: '240', fn: '10', t: '10', insul: 'THHN', prot: 'ESTÁNDAR', poles: '2', amps: '20', conduit: 'PVC - 19' }
  },
  {
    id: 0, shortLabel: 'Reserva / No computa', label: '0 · Reserva / No computa', group: 'exclude', necRef: 'Excluido',
    examples: 'Espacio libre de reserva en el tablero para futuras ampliaciones (sin carga conectada).',
    ruleSummary: 'Excluido del cálculo de carga total, demanda y corrientes por fase (0 W).',
    defaults: { desc: 'RESERVA', watts: '', volts: '', fn: '', t: '', insul: '', prot: '', poles: '', amps: '', conduit: '' }
  }
];

let _necTypeTooltipTimer = null;

function hideNecTypeHoverTooltip() {
  if (_necTypeTooltipTimer) {
    clearTimeout(_necTypeTooltipTimer);
    _necTypeTooltipTimer = null;
  }
  const tip = document.getElementById('toolHoverTooltip');
  if (tip && tip.dataset && tip.dataset.mode === 'necType') {
    tip.classList.remove('visible');
    tip.style.display = 'none';
    delete tip.dataset.mode;
  }
}

function showNecTypeHoverTooltip(anchorEl, typeId) {
  const tip = document.getElementById('toolHoverTooltip');
  if (!tip || !anchorEl) return;
  const meta = getNecCircuitTypeMeta(typeId);
  if (!meta) return;

  if (typeof hideToolHoverTooltip === 'function') hideToolHoverTooltip();
  tip.dataset.mode = 'necType';
  tip.innerHTML =
    `<div style="margin-bottom:4px;">${msIcon('bolt', 'ms-sm')} <b>${escapeHtml(meta.label)}</b> <span style="color:var(--accent-light);font-size:11px;">(${escapeHtml(meta.necRef)})</span></div>` +
    `<div style="margin-bottom:4px;"><b>Ejemplos:</b> ${escapeHtml(meta.examples || '')}</div>` +
    `<div style="color:var(--text-muted);font-size:11px;">${escapeHtml(meta.ruleSummary || '')}</div>`;
  tip.style.display = 'block';

  const rect = anchorEl.getBoundingClientRect();
  const tipW = tip.offsetWidth || 340;
  const tipH = tip.offsetHeight || 84;
  const vw = window.innerWidth || 1280;
  const vh = window.innerHeight || 720;

  let left = rect.right + 10;
  if (left + tipW > vw - 10) {
    left = Math.max(8, rect.left - tipW - 10);
  }
  let top = rect.top + (rect.height - tipH) * 0.5;
  top = Math.max(8, Math.min(vh - tipH - 8, top));

  tip.style.left = `${Math.round(left)}px`;
  tip.style.top = `${Math.round(top)}px`;
  tip.classList.add('visible');
}

function scheduleNecTypeHoverTooltip(anchorEl, typeId, delayMs = 1000) {
  if (_necTypeTooltipTimer) {
    clearTimeout(_necTypeTooltipTimer);
    _necTypeTooltipTimer = null;
  }
  _necTypeTooltipTimer = setTimeout(() => {
    _necTypeTooltipTimer = null;
    showNecTypeHoverTooltip(anchorEl, typeId);
  }, delayMs);
}

function closeNecTypeDropdownMenu() {
  hideNecTypeHoverTooltip();
  const menu = document.getElementById('qbBoardCircuitTypeMenu');
  const btn = document.getElementById('qbBoardCircuitTypeBtn');
  if (menu) menu.classList.remove('open');
  if (btn) btn.classList.remove('open');
}

if (typeof window !== 'undefined' && !window._necTypeDropdownOutsideBound) {
  window._necTypeDropdownOutsideBound = true;
  window.addEventListener('mousedown', e => {
    const menu = document.getElementById('qbBoardCircuitTypeMenu');
    if (!menu || !menu.classList.contains('open')) return;
    if (e.target && typeof e.target.closest === 'function' && e.target.closest('.nec-type-dropdown')) return;
    closeNecTypeDropdownMenu();
  });
}

function normalizeNecCircuitTypeId(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  if (!Number.isInteger(n)) return null;
  return NEC_CIRCUIT_TYPES.some(t => t.id === n) ? n : null;
}

function getNecCircuitTypeMeta(typeId) {
  const valid = normalizeNecCircuitTypeId(typeId);
  return NEC_CIRCUIT_TYPES.find(t => t.id === valid) || NEC_CIRCUIT_TYPES[1];
}

function normalizeNecMatchText(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function inferNecCircuitTypeFromDescription(descText, wattsText = '') {
  const s = normalizeNecMatchText(descText);
  const wStr = String(wattsText || '').trim();
  if (!s && !wStr) return 0;
  if (/\b(RESERVA|SPARE|VACIO|VACIA|LIBRE|DISPONIBLE)\b/.test(s)) return 0;
  if ((/\bTOMA/.test(s) || /\bPEQ/.test(s)) && /\b(COCINA|DESAYUNADOR|ISLA|COMEDOR)\b/.test(s)) return 3;
  if (/\b(COCINA|ESTUFA|PLANTILLA|HORNO|VITROCERAM|INDUCCION)\b/.test(s)) return 6;
  if (/\b(SECADORA|DRYER)\b/.test(s)) return 8;
  if (/\b(LAVANDER|PILAS|LAVADORA)\b/.test(s)) return 4;
  if (/\b(BANO|BANOS|SANITAR)\b/.test(s)) return 5;
  if (/\b(LUZ|LUCES|ILUMIN|ALUMBR|LAMPARA|LUMINAR)\b/.test(s)) return 1;
  if (/\b(CALEFACC|CALEFACTOR|HEATER|RADIADOR)/.test(s)) return 11;
  if (/\b(AIRE|A\/C|MINI\s*SPLIT|MINISPLIT|CLIMAT|HVAC)/.test(s) || /(^|\s)AC(\s|$)/.test(s)) return 9;
  if (/\b(CALENTADOR|TERMODUCHA|DUCHA|BOMBA|HIDRONEUM|PORTON|LAVAVAJILL|TRITURADOR|EXTRACTOR|TANQUE|FIJO|MICROONDAS|REFRIG|CONGELADOR)\b/.test(s)) return 7;
  if (/\b(CARGADOR|VEHICULO|EV|SUBTABLERO|ALIMENTADOR|PANEL|TABLERO)\b/.test(s)) return 10;
  if (/\b(TOMA|RECEPT|OUTLET)\b/.test(s)) return 2;
  return 2;
}

function getBoardRowExplicitNecCircuitType(row) {
  if (!row || !Array.isArray(row.cells)) return null;
  for (const c of row.cells) {
    if (!c) continue;
    const id = normalizeNecCircuitTypeId(c.necCircuitType);
    if (id !== null) return id;
  }
  return null;
}

function applyNecCircuitTypeToBoardRow(row, typeId) {
  const validId = normalizeNecCircuitTypeId(typeId);
  if (validId === null || !row || !Array.isArray(row.cells)) return false;
  for (const c of row.cells) {
    if (c) c.necCircuitType = validId;
  }
  return true;
}

function ensureBoardTableRowNecTypes(info) {
  if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows)) return false;
  let updated = false;
  for (const row of info.dataRows) {
    if (!row || !Array.isArray(row.cells) || row.cells.length === 0) continue;
    let id = getBoardRowExplicitNecCircuitType(row);
    if (id === null) {
      const descTxt = (row.cells[1] && row.cells[1].text) || '';
      const wattsTxt = (row.cells[2] && row.cells[2].text) || '';
      id = inferNecCircuitTypeFromDescription(descTxt, wattsTxt);
      updated = true;
    }
    for (const c of row.cells) {
      if (c && normalizeNecCircuitTypeId(c.necCircuitType) !== id) {
        c.necCircuitType = id;
      }
    }
  }
  return updated;
}

function lockBoardRowNecTypeForCell(cellEntity) {
  if (!cellEntity || !cellEntity.groupId || !cellEntity.cellBox) return;
  const info = analyzeVistaTableGroup(cellEntity.groupId, state.entities);
  if (!info || info.kind !== 'board') return;
  ensureBoardTableRowNecTypes(info);
}

function applyDefaultFieldsForNecCircuitTypeToRow(row, typeId, info = null) {
  if (!row || !Array.isArray(row.cells) || row.cells.length < 11) return false;
  const meta = getNecCircuitTypeMeta(typeId);
  const d = meta && meta.defaults;
  if (!d) return false;

  const cols = row.cells;
  const nCols = cols.length;
  const setTxt = (idx, val) => {
    if (cols[idx]) cols[idx].text = val !== undefined && val !== null ? String(val) : '';
  };

  // Mantener intacto el número de CIRCUITO (cols[0]) y actualizar los demás campos con los predeterminados del tipo NEC
  setTxt(1, d.desc);
  setTxt(2, d.watts);
  setTxt(3, d.volts);

  if (nCols >= 14) {
    setTxt(4, d.fn);
    setTxt(5, d.t);
    setTxt(6, d.insul);
    setTxt(7, d.prot);
    setTxt(8, d.poles);
    setTxt(9, d.amps);
    setTxt(10, d.conduit);
  } else if (nCols === 13) {
    setTxt(4, d.fn);
    setTxt(5, d.t);
    setTxt(6, d.insul);
    setTxt(7, d.prot);
    setTxt(8, d.poles && d.amps ? `${d.poles}x${d.amps}A` : '');
    setTxt(9, d.conduit);
  } else {
    const calTxt = d.fn
      ? `2 # ${d.fn}${d.t ? ` (1 # ${d.t} TIERRA)` : ''}${d.insul ? ` - ${d.insul}` : ''}`
      : '';
    setTxt(4, calTxt);
    setTxt(5, d.prot);
    setTxt(6, d.poles && d.amps ? `${d.poles}x${d.amps}A` : '');
    setTxt(7, d.conduit);
  }

  // Calcular corriente individual en FASE (A) (A y/o B) según el número de circuito y FP del tablero, y limpiar caída anterior
  const phaseACol = nCols - 3;
  const phaseBCol = nCols - 2;
  const dvCol = nCols - 1;
  setTxt(dvCol, '');

  const wVal = parseNumericBoardCellValue(d.watts);
  const vVal = parseNumericBoardCellValue(d.volts);
  const polesVal = parseNumericBoardCellValue(d.poles);
  if (meta.id === 0 || !String(d.watts || '').trim() || !Number.isFinite(wVal) || wVal < 0 || !Number.isFinite(vVal) || vVal <= 0) {
    setTxt(phaseACol, '');
    setTxt(phaseBCol, '');
  } else {
    let pf = 0.95;
    if (info && info.groupId) {
      const summaryCells = findVistaBoardSummaryCells(info.groupId, state.entities);
      if (summaryCells && summaryCells.powerFactor && summaryCells.powerFactor.cell) {
        const parsedPf = parseNumericBoardCellValue(summaryCells.powerFactor.cell.text);
        if (Number.isFinite(parsedPf) && parsedPf > 0 && parsedPf <= 1) pf = parsedPf;
      }
    }
    const phaseInfo = typeof inferBoardCircuitPhasesFromNumber === 'function'
      ? inferBoardCircuitPhasesFromNumber(cols[0] && cols[0].text, vVal, polesVal, false, false)
      : { hasA: true, hasB: vVal >= 200 || polesVal >= 2 };
    const amps = wVal > 0 ? (wVal / (vVal * pf)) : 0;
    const ampsStr = (Math.round(amps * 100 + 1e-9) / 100).toFixed(2);
    setTxt(phaseACol, phaseInfo.hasA ? ampsStr : '');
    setTxt(phaseBCol, phaseInfo.hasB ? ampsStr : '');
  }
  return true;
}

function setSelectedBoardRowNecCircuitType(typeId, groupId = null) {
  if (state.workspaceMode !== 'vista') return false;
  const validId = normalizeNecCircuitTypeId(typeId);
  if (validId === null) return false;
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('board');
  if (!info || info.kind !== 'board') return false;
  ensureBoardTableRowNecTypes(info);
  const selRow = findSelectedDataRowInTable(info);
  if (!selRow) {
    showToast('Selecciona una fila de circuito para asignar su tipo NEC', 'warning');
    return false;
  }
  const prevId = getBoardRowExplicitNecCircuitType(selRow);
  applyNecCircuitTypeToBoardRow(selRow, validId);
  applyDefaultFieldsForNecCircuitTypeToRow(selRow, validId, info);
  state.lastActiveTableGroupId = info.groupId;
  pushHistory();
  updateVistaTableQuickBarUI();
  const meta = getNecCircuitTypeMeta(validId);
  showToast(`Fila #${selRow.index + 1} → ${meta.label} (${meta.necRef}) · valores predeterminados aplicados`, 'bolt');
  return true;
}

function parseNumericBoardCellValue(text) {
  const raw = String(text || '').replace(/,/g, '.');
  const m = raw.match(/-?\d+(?:\.\d+)?/);
  if (!m) return NaN;
  const v = parseFloat(m[0]);
  return Number.isFinite(v) ? v : NaN;
}

function calculateBoardTableTotalLoad(groupId = null, opts = null) {
  const silent = Boolean(opts && opts.silent);
  const recordHistory = !(opts && opts.recordHistory === false);
  if (state.workspaceMode !== 'vista') {
    if (!silent) showToast('Cambia a la pestaña Vista para calcular en la Tabla de Tablero', 'warning');
    return null;
  }
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('board');
  if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) {
    if (!silent) showToast('Primero selecciona una Tabla de Tablero de Distribución en Vista', 'warning');
    return null;
  }
  ensureBoardTableRowNecTypes(info);
  const summaryCells = findVistaBoardSummaryCells(info.groupId, state.entities);
  if (!summaryCells || !summaryCells.totalLoad || !summaryCells.totalLoad.cell) {
    if (!silent) showToast('No se encontró la casilla de CARGA TOTAL (kW) en esta tabla', 'warning');
    return null;
  }

  let totalWatts = 0;
  let countedRows = 0;
  for (const row of info.dataRows) {
    if (!row || !row.cells || row.cells.length < 3) continue;
    const typeId = getBoardRowExplicitNecCircuitType(row);
    if (typeId === 0) continue;
    const rawCarga = String((row.cells[2] && row.cells[2].text) || '').trim();
    if (!rawCarga) continue;
    const wVal = parseNumericBoardCellValue(rawCarga);
    if (Number.isFinite(wVal) && wVal >= 0) {
      totalWatts += wVal;
      countedRows++;
    }
  }

  const totalKw = totalWatts / 1000;
  const totalKwStr = (Math.round(totalKw * 100 + 1e-9) / 100).toFixed(2);
  const target = summaryCells.totalLoad;
  target.cell.text = target.isCombined
    ? `CARGA TOTAL:\n${totalKwStr} kW`
    : totalKwStr;

  state.lastActiveTableGroupId = info.groupId;
  if (recordHistory) {
    pushHistory();
    updateVistaTableQuickBarUI();
  }
  if (!silent) {
    showToast(`Carga Total calculada: ${totalKwStr} kW (${totalWatts} W en ${countedRows} circuito(s))`, 'calculate');
  }
  return { totalWatts, totalKw, totalKwStr, countedRows };
}

function computeNecRangeDemandWatts(rangeWattsList) {
  const loads = (rangeWattsList || []).filter(w => Number.isFinite(w) && w > 0);
  const n = loads.length;
  if (n === 0) return 0;
  const installedSum = loads.reduce((a, b) => a + b, 0);
  if (n === 1) {
    const w = loads[0];
    if (w <= 8000) return w;
    if (w <= 12000) return 8000;
    const extraKw = Math.round((w - 12000) / 1000);
    return 8000 * (1 + 0.05 * extraKw);
  }
  const colCKwTable = { 1: 8, 2: 11, 3: 14, 4: 17, 5: 20, 6: 21, 7: 22, 8: 23, 9: 24, 10: 25 };
  const baseKw = colCKwTable[n] || (15 + n);
  const avgKw = loads.reduce((a, w) => a + Math.max(12000, w), 0) / n / 1000;
  const extraKw = avgKw > 12 ? Math.round(avgKw - 12) : 0;
  const colCDemand = baseKw * 1000 * (1 + 0.05 * extraKw);
  return Math.min(installedSum, colCDemand);
}

function computeNecDryerDemandWatts(dryerWattsList) {
  const loads = (dryerWattsList || []).filter(w => Number.isFinite(w) && w > 0);
  const n = loads.length;
  if (n === 0) return 0;
  const baseSum = loads.reduce((a, w) => a + Math.max(5000, w), 0);
  const factors = { 1: 1, 2: 1, 3: 1, 4: 1, 5: 0.85, 6: 0.75, 7: 0.65, 8: 0.60, 9: 0.55, 10: 0.50 };
  const factor = factors[n] !== undefined ? factors[n] : 0.47;
  return baseSum * factor;
}

function calculateBoardTableDemandLoad(groupId = null, opts = null) {
  const silent = Boolean(opts && opts.silent);
  const recordHistory = !(opts && opts.recordHistory === false);
  if (state.workspaceMode !== 'vista') {
    if (!silent) showToast('Cambia a la pestaña Vista para calcular en la Tabla de Tablero', 'warning');
    return null;
  }
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('board');
  if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) {
    if (!silent) showToast('Primero selecciona una Tabla de Tablero de Distribución en Vista', 'warning');
    return null;
  }
  ensureBoardTableRowNecTypes(info);
  const summaryCells = findVistaBoardSummaryCells(info.groupId, state.entities);
  if (!summaryCells || !summaryCells.demandLoad || !summaryCells.demandLoad.cell) {
    if (!silent) showToast('No se encontró la casilla de CARGA DEMANDADA (kW) en esta tabla', 'warning');
    return null;
  }

  let generalWatts = 0;
  const rangeLoads = [];
  const fixedLoads = [];
  const dryerLoads = [];
  let hvacCoolingWatts = 0;
  let hvacHeatingWatts = 0;
  let direct100Watts = 0;

  for (const row of info.dataRows) {
    if (!row || !row.cells || row.cells.length < 3) continue;
    const typeId = getBoardRowExplicitNecCircuitType(row);
    const meta = getNecCircuitTypeMeta(typeId);
    if (meta.group === 'exclude') continue;
    const rawCarga = String((row.cells[2] && row.cells[2].text) || '').trim();
    if (!rawCarga) continue;
    const wVal = parseNumericBoardCellValue(rawCarga);
    if (!Number.isFinite(wVal) || wVal <= 0) continue;

    if (meta.group === 'general') {
      generalWatts += wVal;
    } else if (meta.group === 'range') {
      rangeLoads.push(wVal);
    } else if (meta.group === 'fixed') {
      fixedLoads.push(wVal);
    } else if (meta.group === 'dryer') {
      dryerLoads.push(wVal);
    } else if (meta.group === 'hvac_cooling') {
      hvacCoolingWatts += wVal;
    } else if (meta.group === 'hvac_heating') {
      hvacHeatingWatts += wVal;
    } else if (meta.group === 'direct100') {
      direct100Watts += wVal;
    }
  }

  let generalDemand = 0;
  if (generalWatts <= 3000) {
    generalDemand = generalWatts;
  } else if (generalWatts <= 120000) {
    generalDemand = 3000 + 0.35 * (generalWatts - 3000);
  } else {
    generalDemand = 3000 + 0.35 * 117000 + 0.25 * (generalWatts - 120000);
  }

  const rangeDemand = computeNecRangeDemandWatts(rangeLoads);
  const fixedInstalled = fixedLoads.reduce((a, b) => a + b, 0);
  const fixedFactor = fixedLoads.length >= 4 ? 0.75 : 1.0;
  const fixedDemand = fixedInstalled * fixedFactor;
  const dryerDemand = computeNecDryerDemandWatts(dryerLoads);
  const hvacDemand = Math.max(hvacCoolingWatts, hvacHeatingWatts);
  const direct100Demand = direct100Watts;

  const totalDemandWatts = generalDemand + rangeDemand + fixedDemand + dryerDemand + hvacDemand + direct100Demand;
  const demandKw = totalDemandWatts / 1000;
  const demandKwStr = (Math.round(demandKw * 100 + 1e-9) / 100).toFixed(2);

  const target = summaryCells.demandLoad;
  target.cell.text = target.isCombined
    ? `CARGA DEMANDADA:\n${demandKwStr} kW`
    : demandKwStr;

  state.lastActiveTableGroupId = info.groupId;
  if (recordHistory) {
    pushHistory();
    updateVistaTableQuickBarUI();
  }

  if (!silent) {
    const parts = [];
    if (generalDemand > 0) parts.push(`Gen ${Math.round(generalDemand)}W`);
    if (rangeDemand > 0) parts.push(`Cocina ${Math.round(rangeDemand)}W`);
    if (fixedDemand > 0) parts.push(`Fijos(${fixedLoads.length}, ${Math.round(fixedFactor * 100)}%) ${Math.round(fixedDemand)}W`);
    if (dryerDemand > 0) parts.push(`Secadora ${Math.round(dryerDemand)}W`);
    if (hvacDemand > 0) {
      const hvacLbl = hvacHeatingWatts > hvacCoolingWatts ? 'Calef.' : 'A/C';
      parts.push(`${hvacLbl} ${Math.round(hvacDemand)}W`);
    }
    if (direct100Demand > 0) parts.push(`Esp.100% ${Math.round(direct100Demand)}W`);
    const breakdown = parts.length > 0 ? ` (${parts.join(' + ')})` : '';
    showToast(`Carga Demandada NEC: ${demandKwStr} kW${breakdown}`, 'calculate');
  }

  return {
    generalWatts,
    generalDemand,
    rangeDemand,
    fixedCount: fixedLoads.length,
    fixedFactor,
    fixedDemand,
    dryerDemand,
    hvacDemand,
    direct100Demand,
    totalDemandWatts,
    demandKw,
    demandKwStr
  };
}

function calculateBoardTableDemandFactor(groupId = null, opts = null) {
  const silent = Boolean(opts && opts.silent);
  const recordHistory = !(opts && opts.recordHistory === false);
  if (state.workspaceMode !== 'vista') {
    if (!silent) showToast('Cambia a la pestaña Vista para calcular en la Tabla de Tablero', 'warning');
    return null;
  }
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('board');
  if (!info || info.kind !== 'board') {
    if (!silent) showToast('Primero selecciona una Tabla de Tablero de Distribución en Vista', 'warning');
    return null;
  }
  const summaryCells = findVistaBoardSummaryCells(info.groupId, state.entities);
  if (!summaryCells || !summaryCells.demandFactor || !summaryCells.demandFactor.cell) {
    if (!silent) showToast('No se encontró la casilla de FACTOR DE DEMANDA (%) en esta tabla', 'warning');
    return null;
  }
  if (!summaryCells.demandLoad || !summaryCells.demandLoad.cell) {
    if (!silent) showToast('No se encontró la casilla de CARGA DEMANDADA (kW) en esta tabla', 'warning');
    return null;
  }
  if (!summaryCells.totalLoad || !summaryCells.totalLoad.cell) {
    if (!silent) showToast('No se encontró la casilla de CARGA TOTAL (kW) en esta tabla', 'warning');
    return null;
  }

  const demandKw = parseNumericBoardCellValue(summaryCells.demandLoad.cell.text);
  const totalKw = parseNumericBoardCellValue(summaryCells.totalLoad.cell.text);

  if (!Number.isFinite(demandKw) || demandKw < 0) {
    if (!silent) showToast('Ingresa primero un valor numérico válido en CARGA DEMANDADA (kW)', 'warning');
    return null;
  }
  if (!Number.isFinite(totalKw) || totalKw <= 0) {
    if (!silent) showToast('Calcula o ingresa primero un valor mayor a 0 en CARGA TOTAL (kW)', 'warning');
    return null;
  }

  const demandPct = (demandKw / totalKw) * 100;
  const demandPctStr = (Math.round(demandPct * 100 + 1e-9) / 100).toFixed(2);
  const target = summaryCells.demandFactor;
  target.cell.text = target.isCombined
    ? `FACTOR DE DEMANDA: ${demandPctStr}%`
    : demandPctStr;

  state.lastActiveTableGroupId = info.groupId;
  if (recordHistory) {
    pushHistory();
    updateVistaTableQuickBarUI();
  }
  if (!silent) {
    showToast(`Factor de Demanda calculado: ${demandPctStr}% (${demandKw} kW / ${totalKw} kW)`, 'calculate');
  }
  return { demandKw, totalKw, demandPct, demandPctStr };
}

function inferBoardCircuitPhasesFromNumber(circuitText, voltsVal, polesVal, fallbackHasA = false, fallbackHasB = false) {
  const nums = (String(circuitText || '').match(/\d+/g) || [])
    .map(n => parseInt(n, 10))
    .filter(n => Number.isFinite(n) && n >= 1);
  const isTwoPole = (Number.isFinite(voltsVal) && voltsVal >= 200) || (Number.isFinite(polesVal) && polesVal >= 2);
  const spacePhase = n => (Math.floor((n - 1) / 2) % 2 === 0 ? 'A' : 'B');

  if (nums.length > 0) {
    let hasA = nums.some(n => spacePhase(n) === 'A');
    let hasB = nums.some(n => spacePhase(n) === 'B');
    let warning = null;
    if (isTwoPole) {
      if (nums.length >= 2 && !(hasA && hasB)) {
        warning = `Circuito "${String(circuitText || '').trim()}" (${voltsVal || 240}V) usa espacios en la misma fase`;
      }
      hasA = true;
      hasB = true;
    }
    return { hasA, hasB, warning };
  }

  if (isTwoPole) {
    return { hasA: true, hasB: true, warning: null };
  }
  if (fallbackHasA || fallbackHasB) {
    return { hasA: fallbackHasA, hasB: fallbackHasB, warning: null };
  }
  return { hasA: true, hasB: false, warning: null };
}

function calculateBoardTablePhaseCurrents(groupId = null, opts = null) {
  const silent = Boolean(opts && opts.silent);
  const recordHistory = !(opts && opts.recordHistory === false);
  if (state.workspaceMode !== 'vista') {
    if (!silent) showToast('Cambia a la pestaña Vista para calcular en la Tabla de Tablero', 'warning');
    return null;
  }
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('board');
  if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) {
    if (!silent) showToast('Primero selecciona una Tabla de Tablero de Distribución en Vista', 'warning');
    return null;
  }
  ensureBoardTableRowNecTypes(info);
  const summaryCells = findVistaBoardSummaryCells(info.groupId, state.entities);
  if (!summaryCells || (!summaryCells.phaseACurrent && !summaryCells.phaseBCurrent)) {
    if (!silent) showToast('No se encontraron las casillas de CORRIENTE TOTAL POR FASE (A)', 'warning');
    return null;
  }

  // Actualizar encabezado "FASE" antiguo a "FASE (A)" si aplica
  const topDataY = info.dataRows[0].topY;
  for (const ent of state.entities) {
    if (ent.groupId !== info.groupId || ent.type !== 'text' || !ent.cellBox) continue;
    if (ent.cellBox.y >= topDataY - 0.5 && String(ent.text || '').trim().toUpperCase() === 'FASE') {
      ent.text = 'FASE (A)';
    }
  }

  let pf = 0.95;
  if (summaryCells.powerFactor && summaryCells.powerFactor.cell) {
    const parsedPf = parseNumericBoardCellValue(summaryCells.powerFactor.cell.text);
    if (Number.isFinite(parsedPf) && parsedPf > 0 && parsedPf <= 1) {
      pf = parsedPf;
    }
  }

  let phaseAAmps = 0;
  let phaseBAmps = 0;
  const warnings = [];
  for (const row of info.dataRows) {
    if (!row || !row.cells || row.cells.length < 11) continue;
    const phaseACol = row.cells.length - 3;
    const phaseBCol = row.cells.length - 2;
    const cellA = row.cells[phaseACol];
    const cellB = row.cells[phaseBCol];
    const typeId = getBoardRowExplicitNecCircuitType(row);
    const rawCarga = String((row.cells[2] && row.cells[2].text) || '').trim();
    const wVal = parseNumericBoardCellValue(rawCarga);
    const vVal = parseNumericBoardCellValue(row.cells[3] && row.cells[3].text);

    if (typeId === 0 || !rawCarga || !Number.isFinite(wVal) || wVal < 0 || !Number.isFinite(vVal) || vVal <= 0) {
      if (cellA) cellA.text = '';
      if (cellB) cellB.text = '';
      continue;
    }

    const polesCol = row.cells.length >= 14 ? 8 : (row.cells.length === 13 ? 8 : 6);
    const polesVal = parseNumericBoardCellValue(row.cells[polesCol] && row.cells[polesCol].text);
    const fallbackA = Boolean(String((cellA && cellA.text) || '').trim());
    const fallbackB = Boolean(String((cellB && cellB.text) || '').trim());
    const phaseInfo = inferBoardCircuitPhasesFromNumber(
      row.cells[0] && row.cells[0].text,
      vVal,
      polesVal,
      fallbackA,
      fallbackB
    );
    if (phaseInfo.warning) warnings.push(phaseInfo.warning);

    const amps = wVal > 0 ? (wVal / (vVal * pf)) : 0;
    const ampsStr = (Math.round(amps * 100 + 1e-9) / 100).toFixed(2);
    if (cellA) cellA.text = phaseInfo.hasA ? ampsStr : '';
    if (cellB) cellB.text = phaseInfo.hasB ? ampsStr : '';
    if (phaseInfo.hasA) phaseAAmps += amps;
    if (phaseInfo.hasB) phaseBAmps += amps;
  }

  const phaseAStr = `${(Math.round(phaseAAmps * 100 + 1e-9) / 100).toFixed(2)} A`;
  const phaseBStr = `${(Math.round(phaseBAmps * 100 + 1e-9) / 100).toFixed(2)} A`;
  const maxPhase = Math.max(phaseAAmps, phaseBAmps);
  const imbalancePct = maxPhase > 0 ? ((Math.abs(phaseAAmps - phaseBAmps) / maxPhase) * 100) : 0;
  const imbalanceStr = `${imbalancePct.toFixed(1)}%`;

  if (summaryCells.phaseACurrent) summaryCells.phaseACurrent.text = phaseAStr;
  if (summaryCells.phaseBCurrent) summaryCells.phaseBCurrent.text = phaseBStr;

  state.lastActiveTableGroupId = info.groupId;
  if (recordHistory) {
    pushHistory();
    updateVistaTableQuickBarUI();
  }
  if (!silent) {
    const warnSuffix = warnings.length > 0 ? ` · ⚠ ${warnings[0]}` : '';
    showToast(`Corrientes por fase (FP ${pf}): A ${phaseAStr} · B ${phaseBStr} · Desbalance ${imbalanceStr}${warnSuffix}`, warnings.length > 0 ? 'warning' : 'calculate');
  }
  return { pf, phaseAAmps, phaseBAmps, phaseAStr, phaseBStr, imbalancePct, imbalanceStr, warnings };
}

function calculateBoardTableAll(groupId = null) {
  if (state.workspaceMode !== 'vista') {
    showToast('Cambia a la pestaña Vista para calcular en la Tabla de Tablero', 'warning');
    return null;
  }
  closeInlineCellEditor(true);
  const info = groupId ? analyzeVistaTableGroup(groupId, state.entities) : findTargetVistaTableInfo('board');
  if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) {
    showToast('Primero selecciona una Tabla de Tablero de Distribución en Vista', 'warning');
    return null;
  }
  const gid = info.groupId;
  ensureBoardTableRowNecTypes(info);
  const totalRes = calculateBoardTableTotalLoad(gid, { silent: true, recordHistory: false });
  const demandRes = calculateBoardTableDemandLoad(gid, { silent: true, recordHistory: false });
  const factorRes = calculateBoardTableDemandFactor(gid, { silent: true, recordHistory: false });
  const phaseRes = calculateBoardTablePhaseCurrents(gid, { silent: true, recordHistory: false });

  state.lastActiveTableGroupId = gid;
  pushHistory();
  updateVistaTableQuickBarUI();

  const summaryParts = [];
  if (totalRes) summaryParts.push(`Total ${totalRes.totalKwStr} kW`);
  if (demandRes) summaryParts.push(`Dem. ${demandRes.demandKwStr} kW`);
  if (factorRes) summaryParts.push(`FD ${factorRes.demandPctStr}%`);
  if (phaseRes) summaryParts.push(`A ${phaseRes.phaseAStr} / B ${phaseRes.phaseBStr} (Desb. ${phaseRes.imbalanceStr})`);
  const hasWarn = Boolean(phaseRes && phaseRes.warnings && phaseRes.warnings.length > 0);
  const warnText = hasWarn ? ` · ⚠ ${phaseRes.warnings[0]}` : '';
  showToast(`Tablero calculado: ${summaryParts.join(' · ')}${warnText}`, hasWarn ? 'warning' : 'calculate');
  return { totalRes, demandRes, factorRes, phaseRes };
}

// =========================================================================
// PONER Y QUITAR CIRCUITOS EN TABLA DE TABLERO DE DISTRIBUCIÓN (TA)
// =========================================================================
function addCircuitRowToVistaBoardTable() {
  if (state.workspaceMode !== 'vista') {
    showToast('⚠️ Cambia a la pestaña Vista para editar la Tabla de Tablero');
    return;
  }
  closeInlineCellEditor(true);
  const info = findTargetVistaTableInfo('board');
  if (!info || info.dataRows.length === 0) {
    showToast('⚠️ Primero coloca una "⚡ Tabla Tablero (TA)" en la hoja de Vista');
    return;
  }
  ensureBoardTableRowNecTypes(info);

  const selRow = findSelectedDataRowInTable(info);
  const refRow = selRow || info.dataRows[info.dataRows.length - 1];
  const stdRow = info.dataRows[0];
  const newH = roundCoord(stdRow.h || 8.2 * info.scale);
  const yInsert = roundCoord(refRow.bottomY);
  const gid = info.groupId;
  const inheritedNecType = selRow ? getBoardRowExplicitNecCircuitType(selRow) : 2;
  const rowNecType = inheritedNecType !== null ? inheritedNecType : 2;

  // 1) Desplazar hacia abajo (-newH) todas las filas y líneas por debajo de yInsert y extender bordes verticales
  for (const ent of state.entities) {
    if (ent.groupId !== gid) continue;
    if (ent.type === 'text' && ent.cellBox) {
      if (ent.cellBox.y < yInsert - 0.2) {
        translateEntityByOffset(ent, 0, -newH);
      }
    } else if (ent.type === 'line') {
      const isHoriz = Math.abs(ent.y1 - ent.y2) < 0.25;
      const isVert = Math.abs(ent.x1 - ent.x2) < 0.25;
      if (isHoriz) {
        if (ent.y1 < yInsert - 0.2) {
          ent.y1 = roundCoord(ent.y1 - newH);
          ent.y2 = roundCoord(ent.y2 - newH);
        }
      } else if (isVert) {
        const topY = Math.max(ent.y1, ent.y2);
        const botY = Math.min(ent.y1, ent.y2);
        if (topY <= yInsert + 0.25) {
          ent.y1 = roundCoord(ent.y1 - newH);
          ent.y2 = roundCoord(ent.y2 - newH);
        } else if (topY > yInsert + 0.25 && botY <= yInsert + 0.25) {
          if (ent.y1 < ent.y2) ent.y1 = roundCoord(ent.y1 - newH);
          else ent.y2 = roundCoord(ent.y2 - newH);
        }
      }
    }
  }

  // 2) Crear línea divisoria horizontal inferior y las casillas de texto de la nueva fila de circuito
  const newBottomY = roundCoord(yInsert - newH);
  state.entities.push({
    id: uid(), type: 'line',
    x1: info.minX, y1: newBottomY,
    x2: info.maxX, y2: newBottomY,
    layer: info.layer, groupId: gid
  });

  const nextCircuitNumber = String(info.dataRows.length + 1);
  const newCellIds = [];
  const sourceRowCells = selRow && Array.isArray(selRow.cells) ? selRow.cells : null;
  for (let c = 0; c < stdRow.cells.length; c++) {
    const tmpl = stdRow.cells[c];
    const cb = tmpl.cellBox;
    const srcCell = sourceRowCells
      ? (sourceRowCells[c] || sourceRowCells.find(rc => rc && rc.cellBox && Math.abs(rc.cellBox.x - cb.x) < 0.5) || null)
      : null;
    const cellText = srcCell
      ? (srcCell.text !== undefined && srcCell.text !== null ? String(srcCell.text) : '')
      : (c === 0 ? nextCircuitNumber : (c === 1 ? 'NUEVO CIRCUITO' : ''));
    const srcCb = srcCell && srcCell.cellBox ? srcCell.cellBox : null;
    const newCell = makeTableCellEntity({
      x: cb.x,
      y: newBottomY,
      w: cb.w,
      h: newH,
      text: cellText,
      font: (srcCell && srcCell.font) || tmpl.font || 'Arial',
      fontH: (srcCell && srcCell.height) || tmpl.height || roundCoord(2.55 * info.scale),
      align: (srcCb && srcCb.align) || cb.align || 'center',
      padX: srcCb && srcCb.padX !== undefined ? srcCb.padX : cb.padX,
      padY: srcCb && srcCb.padY !== undefined ? srcCb.padY : cb.padY,
      bold: srcCell && srcCell.bold !== undefined ? srcCell.bold : undefined,
      layer: (srcCell && srcCell.layer) || info.layer,
      groupId: gid,
      extra: { necCircuitType: rowNecType }
    });
    if (srcCell && srcCell.italic) newCell.italic = true;
    if (srcCell && typeof srcCell.opacity === 'number') newCell.opacity = srcCell.opacity;
    state.entities.push(newCell);
    newCellIds.push(newCell.id);
  }

  state.selectedIds.clear();
  newCellIds.forEach(id => state.selectedIds.add(id));
  state.lastActiveTableGroupId = gid;
  state.lastActiveTableRowY = roundCoord(newBottomY + newH * 0.5);
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast(selRow
    ? `➕ Circuito duplicado debajo de la fila #${selRow.index + 1} (${info.dataRows.length + 1} filas de circuitos)`
    : `➕ Circuito agregado al Tablero (${info.dataRows.length + 1} filas de circuitos)`);
}

function removeCircuitRowFromVistaBoardTable() {
  if (state.workspaceMode !== 'vista') {
    showToast('⚠️ Cambia a la pestaña Vista para editar la Tabla de Tablero');
    return;
  }
  closeInlineCellEditor(true);
  const info = findTargetVistaTableInfo('board');
  if (!info || info.dataRows.length === 0) {
    showToast('⚠️ Primero coloca una "⚡ Tabla Tablero (TA)" en la hoja de Vista');
    return;
  }
  if (info.dataRows.length <= 1) {
    showToast('⚠️ La tabla del tablero debe conservar al menos 1 fila de circuito');
    return;
  }

  const targetRow = findSelectedDataRowInTable(info) || info.dataRows[info.dataRows.length - 1];
  const rowBottomY = targetRow.bottomY;
  const rowH = targetRow.h;
  const gid = info.groupId;

  // 1) Identificar y eliminar las 11 casillas de esa fila y su línea horizontal inferior
  const removeIds = new Set(targetRow.cells.map(c => c.id));
  const horizLine = state.entities.find(ent =>
    ent.groupId === gid &&
    ent.type === 'line' &&
    Math.abs(ent.y1 - rowBottomY) < 0.3 &&
    Math.abs(ent.y2 - rowBottomY) < 0.3 &&
    Math.abs(Math.min(ent.x1, ent.x2) - info.minX) < 1.0 &&
    Math.abs(Math.max(ent.x1, ent.x2) - info.maxX) < 1.0
  );
  if (horizLine) removeIds.add(horizLine.id);

  state.entities = state.entities.filter(e => !removeIds.has(e.id));

  // 2) Subir (+rowH) todas las celdas y líneas inferiores y acortar las líneas verticales de columnas y bordes
  for (const ent of state.entities) {
    if (ent.groupId !== gid) continue;
    if (ent.type === 'text' && ent.cellBox) {
      if (ent.cellBox.y < rowBottomY - 0.2) {
        translateEntityByOffset(ent, 0, rowH);
      }
    } else if (ent.type === 'line') {
      const isHoriz = Math.abs(ent.y1 - ent.y2) < 0.25;
      const isVert = Math.abs(ent.x1 - ent.x2) < 0.25;
      if (isHoriz) {
        if (ent.y1 < rowBottomY - 0.2) {
          ent.y1 = roundCoord(ent.y1 + rowH);
          ent.y2 = roundCoord(ent.y2 + rowH);
        }
      } else if (isVert) {
        const topY = Math.max(ent.y1, ent.y2);
        const botY = Math.min(ent.y1, ent.y2);
        if (topY <= rowBottomY + 0.25) {
          ent.y1 = roundCoord(ent.y1 + rowH);
          ent.y2 = roundCoord(ent.y2 + rowH);
        } else if (topY > rowBottomY + 0.25 && botY <= rowBottomY + 0.25) {
          if (ent.y1 < ent.y2) ent.y1 = roundCoord(ent.y1 + rowH);
          else ent.y2 = roundCoord(ent.y2 + rowH);
        }
      }
    }
  }

  state.selectedIds.clear();
  const updatedInfo = analyzeVistaTableGroup(gid, state.entities);
  let nextActiveY = null;
  if (updatedInfo && updatedInfo.kind === 'board' && updatedInfo.dataRows.length > 0) {
    const nextIdx = Math.min(targetRow.index, updatedInfo.dataRows.length - 1);
    const nextRow = updatedInfo.dataRows[nextIdx];
    if (nextRow) {
      nextRow.cells.forEach(c => state.selectedIds.add(c.id));
      nextActiveY = roundCoord((nextRow.bottomY + nextRow.topY) * 0.5);
    }
  }
  state.lastActiveTableGroupId = gid;
  state.lastActiveTableRowY = nextActiveY;
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast(`➖ Circuito eliminado del Tablero (${info.dataRows.length - 1} filas restantes)`);
}

// =========================================================================
// AGREGAR, QUITAR Y EDITAR SÍMBOLOS EN TABLA DE SIMBOLOGÍA
// =========================================================================
function getEntitiesInSymbolCell(info, rowBottomY, rowTopY) {
  return state.entities.filter(ent => {
    if (ent.cellBox) return false;
    if (ent.groupId === info.groupId) return false; // No borrar bordes de la tabla
    const cp = getEntityCenterPoint(ent);
    if (!cp) return false;
    return (
      cp.x >= info.minX + 0.25 &&
      cp.x <= info.divX - 0.25 &&
      cp.y >= rowBottomY + 0.2 &&
      cp.y <= rowTopY - 0.2
    );
  });
}

function buildBlankSymbolRowText() {
  return '';
}

function addSymbolRowToVistaTable() {
  if (state.workspaceMode !== 'vista') {
    showToast('⚠️ Cambia a la pestaña Vista para editar la Tabla de Simbología');
    return false;
  }
  closeInlineCellEditor(true);
  upgradeExistingVistaSymbolsTables(state.entities);
  const info = findTargetVistaTableInfo('symbols');
  if (!info || info.dataRows.length === 0) {
    showToast('⚠️ Primero coloca una "🔣 Tabla Simbología" en la hoja de Vista');
    return false;
  }

  const selRow = findSelectedDataRowInTable(info);
  const refRow = selRow || info.dataRows[info.dataRows.length - 1];
  const newH = roundCoord(10 * info.scale);
  const yInsert = roundCoord(refRow.bottomY);
  const gid = info.groupId;

  // 1) Desplazar hacia abajo (-newH) todas las filas, líneas y símbolos por debajo de yInsert
  for (const ent of state.entities) {
    if (ent.groupId === gid) {
      if (ent.type === 'text' && ent.cellBox) {
        if (ent.cellBox.y < yInsert - 0.2) {
          translateEntityByOffset(ent, 0, -newH);
        }
      } else if (ent.type === 'line') {
        const isHoriz = Math.abs(ent.y1 - ent.y2) < 0.25;
        const isVert = Math.abs(ent.x1 - ent.x2) < 0.25;
        if (isHoriz) {
          if (ent.y1 < yInsert - 0.2) {
            ent.y1 = roundCoord(ent.y1 - newH);
            ent.y2 = roundCoord(ent.y2 - newH);
          }
        } else if (isVert) {
          const topY = Math.max(ent.y1, ent.y2);
          const botY = Math.min(ent.y1, ent.y2);
          if (topY <= yInsert + 0.25) {
            ent.y1 = roundCoord(ent.y1 - newH);
            ent.y2 = roundCoord(ent.y2 - newH);
          } else if (topY > yInsert + 0.25 && botY <= yInsert + 0.25) {
            if (ent.y1 < ent.y2) ent.y1 = roundCoord(ent.y1 - newH);
            else ent.y2 = roundCoord(ent.y2 - newH);
          }
        }
      }
    } else {
      // Si es un vector de símbolo en una fila inferior a yInsert, bajarlo junto con su fila
      const cp = getEntityCenterPoint(ent);
      if (cp &&
        cp.x >= info.minX && cp.x <= info.divX &&
        cp.y < yInsert - 0.15 && cp.y >= info.minY - 1.0) {
        translateEntityByOffset(ent, 0, -newH);
      }
    }
  }

  // 2) Agregar fila EN BLANCO (borde inferior, divisor central y casilla de descripción vacía)
  const newBottomY = roundCoord(yInsert - newH);
  const midY = roundCoord((yInsert + newBottomY) * 0.5);

  state.entities.push(
    {
      id: uid(), type: 'line',
      x1: info.minX, y1: newBottomY,
      x2: info.maxX, y2: newBottomY,
      layer: info.layer, groupId: gid
    },
    {
      id: uid(), type: 'line',
      x1: info.divX, y1: yInsert,
      x2: info.divX, y2: newBottomY,
      layer: info.layer, groupId: gid
    }
  );

  const tmplDesc = refRow.descCell;
  const newDescCell = makeTableCellEntity({
    x: info.divX,
    y: newBottomY,
    w: info.col2W,
    h: newH,
    text: buildBlankSymbolRowText(),
    font: tmplDesc.font || 'Arial',
    fontH: tmplDesc.height || roundCoord(2.85 * info.scale),
    align: 'left',
    padX: (tmplDesc.cellBox && tmplDesc.cellBox.padX) || roundCoord(1.8 * info.scale),
    layer: info.layer,
    groupId: gid,
    extra: {
      isSymbolsDescCell: true,
      symbolRawDesc: '',
      symbolGlyphMinH: 10
    }
  });
  state.entities.push(newDescCell);

  // Resaltar únicamente la fila recién agregada (igual que en Tablero)
  state.selectedIds.clear();
  state.selectedIds.add(newDescCell.id);
  state.lastActiveTableGroupId = gid;
  state.lastActiveTableRowY = midY;
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast('➕ Fila en blanco agregada: haz doble clic en la casilla SÍMBOLO (izquierda) para elegir un bloque');
  return true;
}

function removeSymbolRowFromVistaTable() {
  if (state.workspaceMode !== 'vista') {
    showToast('⚠️ Cambia a la pestaña Vista para editar la Tabla de Simbología');
    return false;
  }
  closeInlineCellEditor(true);
  upgradeExistingVistaSymbolsTables(state.entities);
  const info = findTargetVistaTableInfo('symbols');
  if (!info || info.dataRows.length === 0) {
    showToast('⚠️ Primero coloca una "🔣 Tabla Simbología" en la hoja de Vista');
    return false;
  }
  if (info.dataRows.length <= 1) {
    showToast('⚠️ La tabla de simbología debe conservar al menos 1 fila');
    return false;
  }

  const targetRow = findSelectedDataRowInTable(info) || info.dataRows[info.dataRows.length - 1];
  const targetIdx = targetRow.index;
  const rowBottomY = targetRow.bottomY;
  const rowTopY = targetRow.topY;
  const rowH = targetRow.h;
  const gid = info.groupId;

  const removeIds = new Set([targetRow.descCell.id]);
  const symEnts = getEntitiesInSymbolCell(info, rowBottomY, rowTopY);
  symEnts.forEach(se => removeIds.add(se.id));

  for (const ent of state.entities) {
    if (ent.groupId !== gid || ent.type !== 'line') continue;
    const isRowBottomHoriz =
      Math.abs(ent.y1 - rowBottomY) < 0.3 &&
      Math.abs(ent.y2 - rowBottomY) < 0.3 &&
      Math.abs(Math.min(ent.x1, ent.x2) - info.minX) < 1.0 &&
      Math.abs(Math.max(ent.x1, ent.x2) - info.maxX) < 1.0;
    const isRowMidVert =
      Math.abs(ent.x1 - info.divX) < 0.3 &&
      Math.abs(ent.x2 - info.divX) < 0.3 &&
      Math.min(ent.y1, ent.y2) >= rowBottomY - 0.3 &&
      Math.max(ent.y1, ent.y2) <= rowTopY + 0.3;
    if (isRowBottomHoriz || isRowMidVert) {
      removeIds.add(ent.id);
    }
  }

  state.entities = state.entities.filter(e => !removeIds.has(e.id));

  for (const ent of state.entities) {
    if (ent.groupId === gid) {
      if (ent.type === 'text' && ent.cellBox) {
        if (ent.cellBox.y < rowBottomY - 0.2) {
          translateEntityByOffset(ent, 0, rowH);
        }
      } else if (ent.type === 'line') {
        const isHoriz = Math.abs(ent.y1 - ent.y2) < 0.25;
        const isVert = Math.abs(ent.x1 - ent.x2) < 0.25;
        if (isHoriz) {
          if (ent.y1 < rowBottomY - 0.2) {
            ent.y1 = roundCoord(ent.y1 + rowH);
            ent.y2 = roundCoord(ent.y2 + rowH);
          }
        } else if (isVert) {
          const topY = Math.max(ent.y1, ent.y2);
          const botY = Math.min(ent.y1, ent.y2);
          if (topY <= rowBottomY + 0.25) {
            ent.y1 = roundCoord(ent.y1 + rowH);
            ent.y2 = roundCoord(ent.y2 + rowH);
          } else if (topY > rowBottomY + 0.25 && botY <= rowBottomY + 0.25) {
            if (ent.y1 < ent.y2) ent.y1 = roundCoord(ent.y1 + rowH);
            else ent.y2 = roundCoord(ent.y2 + rowH);
          }
        }
      }
    } else {
      const cp = getEntityCenterPoint(ent);
      if (cp &&
        cp.x >= info.minX && cp.x <= info.divX &&
        cp.y < rowBottomY - 0.15 && cp.y >= info.minY - 1.0) {
        translateEntityByOffset(ent, 0, rowH);
      }
    }
  }

  // Mantener seleccionada la fila adyacente restante igual que en Tablero
  const updatedInfo = analyzeVistaTableGroup(gid, state.entities);
  state.selectedIds.clear();
  state.lastActiveTableGroupId = gid;
  if (updatedInfo && updatedInfo.dataRows.length > 0) {
    const nextRow = updatedInfo.dataRows[Math.min(targetIdx, updatedInfo.dataRows.length - 1)];
    state.selectedIds.add(nextRow.descCell.id);
    state.lastActiveTableRowY = roundCoord((nextRow.bottomY + nextRow.topY) * 0.5);
  } else {
    state.lastActiveTableRowY = null;
  }
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast(`➖ Símbolo eliminado de la Tabla Simbología (${info.dataRows.length - 1} filas restantes)`);
  return true;
}

function clearSymbolInSelectedVistaRow() {
  if (state.workspaceMode !== 'vista') return;
  upgradeExistingVistaSymbolsTables(state.entities);
  const info = findTargetVistaTableInfo('symbols');
  if (!info || info.dataRows.length === 0) return;
  const targetRow = findSelectedDataRowInTable(info) || info.dataRows[info.dataRows.length - 1];
  applyChosenSymbolToVistaRow(info.groupId, targetRow.index, 'vacio');
}

function applyChosenSymbolToVistaRow(groupId, rowIndex, chosenKind = 'vacio') {
  if (state.workspaceMode !== 'vista' || !groupId) return false;
  closeInlineCellEditor(true);
  upgradeExistingVistaSymbolsTables(state.entities);
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'symbols' || rowIndex < 0 || rowIndex >= info.dataRows.length) return false;

  const targetRow = info.dataRows[rowIndex];
  const prevSymEnts = getEntitiesInSymbolCell(info, targetRow.bottomY, targetRow.topY);
  const removeIds = new Set(prevSymEnts.map(e => e.id));
  state.entities = state.entities.filter(e => !removeIds.has(e.id));

  const midY = roundCoord((targetRow.bottomY + targetRow.topY) * 0.5);
  let suggestedDesc = null;
  const presetObj = VISTA_SYMBOL_PRESETS.find(p => p.kind === chosenKind);

  const dc = targetRow.descCell;
  if (chosenKind && chosenKind !== 'vacio') {
    const stdDim = Math.min(VISTA_SYMBOL_BLOCK_STD_SIZE * info.scale, Math.max(6 * info.scale, info.col1W - 4 * info.scale));
    const newSymEnts = buildSymbolGraphicPrimitives(
      chosenKind, info.symCX, midY, info.scale, info.layer, info.groupId, presetObj ? presetObj.symText : null, stdDim, stdDim
    );
    for (const se of newSymEnts) {
      state.entities.push(se);
    }
    if (presetObj) {
      suggestedDesc = presetObj.desc;
      dc.symbolGlyphMinH = presetObj.baseH;
    } else if (chosenKind.startsWith('block:')) {
      const blk = findBlockDefById(chosenKind.slice(6));
      if (blk) suggestedDesc = `${blk.name.toUpperCase()} — ESPECIFICACIÓN TÉCNICA`;
      dc.symbolGlyphMinH = Math.max(dc.symbolGlyphMinH || 0, 11.0);
    }
  }

  const curRawDesc = (typeof dc.symbolRawDesc === 'string' ? dc.symbolRawDesc : (dc.text || '')).trim();
  if (suggestedDesc && (!curRawDesc || curRawDesc === 'DESCRIPCIÓN DEL NUEVO SÍMBOLO ELÉCTRICO')) {
    dc.symbolRawDesc = suggestedDesc;
    dc.text = suggestedDesc;
  }

  // Reajustar el texto/altura de fila si se llenó la descripción
  state.selectedIds.clear();
  state.selectedIds.add(dc.id);
  state.lastActiveTableGroupId = info.groupId;
  state.lastActiveTableRowY = midY;

  rebuildPlacedVistaSymbolsTable(info.groupId, info.col2W, info.scale, { pushHistoryFlag: true, selectRowIndex: rowIndex });
  showToast(chosenKind === 'vacio'
    ? '🧹 Casilla de símbolo limpiada'
    : '🔣 Bloque / símbolo insertado en la fila');
  return true;
}

let pendingSymbolPickTarget = null;

function buildSymbolPickerMiniPreviewSVG(kindOrBlock) {
  let ents = [];
  if (kindOrBlock.startsWith('block:')) {
    ents = buildSymbolGraphicPrimitives(kindOrBlock, 0, 0, 1.0, 'MUROS', null, null, 24, 18);
  } else {
    const p = VISTA_SYMBOL_PRESETS.find(pr => pr.kind === kindOrBlock);
    ents = buildSymbolGraphicPrimitives(kindOrBlock, 0, 0, 1.0, 'MUROS', null, p ? p.symText : null, 24, 18);
  }
  if (!ents || ents.length === 0) {
    return '<svg viewBox="-14 -11 28 22" width="44" height="34"><rect x="-10" y="-7" width="20" height="14" fill="none" stroke="#64748b" stroke-dasharray="2 2"/></svg>';
  }
  let parts = [];
  for (const e of ents) {
    if (e.type === 'line') {
      parts.push(`<line x1="${e.x1.toFixed(2)}" y1="${(-e.y1).toFixed(2)}" x2="${e.x2.toFixed(2)}" y2="${(-e.y2).toFixed(2)}" stroke="#e2e8f0" stroke-width="0.65" stroke-linecap="round"/>`);
    } else if (e.type === 'circle') {
      parts.push(`<circle cx="${e.cx.toFixed(2)}" cy="${(-e.cy).toFixed(2)}" r="${e.r.toFixed(2)}" fill="none" stroke="#e2e8f0" stroke-width="0.65"/>`);
    } else if (e.type === 'fill' && e.shape === 'polygon' && e.points) {
      const ptsStr = e.points.map(pt => `${pt.x.toFixed(2)},${(-pt.y).toFixed(2)}`).join(' ');
      parts.push(`<polygon points="${ptsStr}" fill="#e2e8f0"/>`);
    } else if (e.type === 'fill' && e.shape === 'circle') {
      parts.push(`<circle cx="${e.cx.toFixed(2)}" cy="${(-e.cy).toFixed(2)}" r="${e.r.toFixed(2)}" fill="#e2e8f0"/>`);
    } else if (e.type === 'text') {
      parts.push(`<text x="${(e.alignCenterOnX || 0).toFixed(2)}" y="${(-e.y).toFixed(2)}" fill="#e2e8f0" font-size="${(e.height || 2.5).toFixed(2)}" font-family="Arial" font-weight="600" text-anchor="middle">${escapeHtml(e.text)}</text>`);
    }
  }
  return `<svg viewBox="-14 -11 28 22" width="44" height="34" style="display:block;">${parts.join('')}</svg>`;
}

function renderSymbolBlockPickerList(filterStr = '') {
  const grid = document.getElementById('symbolBlockPickerList');
  if (!grid) return;
  const q = String(filterStr || '').trim().toLowerCase();
  grid.innerHTML = '';

  const addSectionTitle = (iconName, txt) => {
    const hdr = document.createElement('div');
    hdr.style.cssText = 'grid-column:1 / -1; display:flex; align-items:center; gap:5px; font-size:11px; font-weight:700; color:#38bdf8; padding:4px 2px 2px; border-bottom:1px solid var(--border);';
    hdr.innerHTML = `${msIcon(iconName, 'ms-sm')} <span>${escapeHtml(txt)}</span>`;
    grid.appendChild(hdr);
  };

  const addCard = (label, value, svgHtml) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'display:flex; flex-direction:column; align-items:center; justify-content:center; gap:5px; padding:8px 6px; border:1px solid var(--border); border-radius:6px; background:var(--bg-dark); color:var(--text); cursor:pointer; min-height:76px;';
    btn.innerHTML = `${svgHtml}<span style="font-size:10.5px; line-height:1.2; text-align:center; word-break:break-word;">${escapeHtml(label)}</span>`;
    btn.onclick = () => {
      const target = pendingSymbolPickTarget;
      closePickSymbolBlockModal();
      if (target) {
        applyChosenSymbolToVistaRow(target.groupId, target.rowIndex, value);
      }
    };
    grid.appendChild(btn);
  };

  const blocks = (Array.isArray(state.library) ? state.library : []).filter(b =>
    !q || String(b.name || '').toLowerCase().includes(q) || String(b.category || '').toLowerCase().includes(q)
  );
  if (blocks.length > 0) {
    addSectionTitle('deployed_code', 'Bloques Existentes en tu Biblioteca');
    for (const blk of blocks) {
      addCard(blk.name, `block:${blk.id}`, buildSymbolPickerMiniPreviewSVG(`block:${blk.id}`));
    }
  }

  const vistaBlocks = (Array.isArray(state.vistaLibrary) ? state.vistaLibrary : []).filter(b =>
    !q || String(b.name || '').toLowerCase().includes(q) || String(b.category || '').toLowerCase().includes(q)
  );
  if (vistaBlocks.length > 0 || !q) {
    addSectionTitle('view_quilt', 'Bloques de Vista');
    if (vistaBlocks.length > 0) {
      for (const vblk of vistaBlocks) {
        addCard(vblk.name, `block:${vblk.id}`, buildSymbolPickerMiniPreviewSVG(`block:${vblk.id}`));
      }
    } else {
      const noVistaMsg = document.createElement('div');
      noVistaMsg.style.cssText = 'grid-column:1 / -1; text-align:center; padding:10px; color:var(--text-muted); font-size:11.5px;';
      noVistaMsg.textContent = 'No hay bloques de Vista guardados todavía.';
      grid.appendChild(noVistaMsg);
    }
  }

  if (blocks.length === 0 && vistaBlocks.length === 0 && q) {
    const emptyMsg = document.createElement('div');
    emptyMsg.style.cssText = 'grid-column:1 / -1; text-align:center; padding:18px; color:var(--text-muted); font-size:12px;';
    emptyMsg.textContent = 'No se encontraron bloques que coincidan.';
    grid.appendChild(emptyMsg);
  }
}

function openPickSymbolBlockModal(groupId, rowIndex) {
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'symbols' || !info.dataRows[rowIndex]) return;
  pendingSymbolPickTarget = { groupId, rowIndex };
  const sub = document.getElementById('pickSymbolRowSubtitle');
  if (sub) {
    sub.textContent = `Fila #${rowIndex + 1} — Selecciona un bloque de tu biblioteca o de Bloques de Vista para insertarlo en esta casilla de Símbolo.`;
  }
  const filterInp = document.getElementById('inputFilterSymbolBlock');
  if (filterInp) filterInp.value = '';
  renderSymbolBlockPickerList('');
  const modal = document.getElementById('modalPickSymbolBlock');
  if (modal) modal.classList.add('open');
  if (filterInp) setTimeout(() => filterInp.focus(), 20);
}

function closePickSymbolBlockModal() {
  const modal = document.getElementById('modalPickSymbolBlock');
  if (modal) modal.classList.remove('open');
  pendingSymbolPickTarget = null;
}

function refreshVistaSymbolPresetOptions() {
  const modal = document.getElementById('modalPickSymbolBlock');
  if (modal && modal.classList.contains('open')) {
    const filterInp = document.getElementById('inputFilterSymbolBlock');
    renderSymbolBlockPickerList(filterInp ? filterInp.value : '');
  }
}

function rebuildPlacedVistaSymbolsTable(groupId, targetDescWidthMm, targetScale = null, { pushHistoryFlag = true, selectRowIndex = null, preserveEditingFocus = false } = {}) {
  if (!groupId) return false;
  upgradeExistingVistaSymbolsTables(state.entities);
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'symbols') return false;

  const s = Math.max(MIN_VISTA_TABLE_SCALE, targetScale !== null ? targetScale : (info.scale || 1.0));
  const oldScale = Math.max(0.05, info.scale || 1.0);
  const factor = s / oldScale;
  const layer = info.layer || state.activeLayer || 'MUROS';
  const font = 'Arial';
  const isCompact = Boolean(
    (info.titleCell && info.titleCell.isSymbolsTableTitle) ||
    (info.simboloHeader && info.simboloHeader.isSymbolsTableHdr) ||
    info.dataRows.some(r => r.descCell && r.descCell.isSymbolsDescCell)
  );
  const baseCol1W = isCompact ? VISTA_SYMBOLS_COL1_BASE_W : 44;
  const col1W = roundCoord(baseCol1W * s);

  const hdrText = (info.descHeaderCell && info.descHeaderCell.text) || 'DESCRIPCIÓN DE ELEMENTO';
  const minDescW = getVistaSymbolsMinDescWidth(s, hdrText);
  const maxDescW = getVistaSymbolsMaxDescWidth(s, col1W);
  const col2W = roundCoord(Math.max(minDescW, Math.min(maxDescW, Number(targetDescWidthMm || info.col2W))));
  const totalW = roundCoord(col1W + col2W);
  const divX = roundCoord(info.minX + col1W);
  const symCX = roundCoord(info.minX + col1W * 0.5);

  const titleFontH = roundCoord(4.2 * s);
  const hdrFontH = roundCoord(3.0 * s);
  const descFontH = roundCoord(2.85 * s);
  const padX = roundCoord(1.8 * s);
  const usableDescW = Math.max(10 * s, (col2W - 2 * padX) * 0.94);

  const selRowBefore = findSelectedDataRowInTable(info);
  const prevSingleRowOnly = state.selectedIds.size > 0 && state.selectedIds.size < 18 && selRowBefore !== null;
  const hadSelection = state.selectedIds.size > 0 && Array.from(state.selectedIds).some(id => {
    const ent = state.entities.find(e => e.id === id);
    return ent && (ent.groupId === groupId || ent.parentTableGroupId === groupId);
  });
  const wasOnlyGroupSelected = hadSelection && Array.from(state.selectedIds).every(id => {
    const ent = state.entities.find(e => e.id === id);
    return ent && (ent.groupId === groupId || ent.parentTableGroupId === groupId);
  });

  const titleText = (info.titleCell && info.titleCell.text) || 'SIMBOLOGIA';
  const symHdrText = (info.simboloHeader && info.simboloHeader.text) || 'SIMBOLO';
  const titleId = info.titleCell ? info.titleCell.id : null;
  const symHdrId = info.simboloHeader ? info.simboloHeader.id : null;
  const descHdrId = info.descHeaderCell ? info.descHeaderCell.id : null;

  // Recolectar filas existentes con sus gráficos de símbolo relativos al centro de celda
  const oldRowsData = info.dataRows.map(row => {
    const dc = row.descCell;
    const rawDesc = typeof dc.symbolRawDesc === 'string'
      ? dc.symbolRawDesc
      : String(dc.text || '').replace(/\r?\n+/g, ' ').replace(/ {2,}/g, ' ').trim();
    const oldSymEnts = getEntitiesInSymbolCell(info, row.bottomY, row.topY);
    const oldMidY = roundCoord((row.bottomY + row.topY) * 0.5);
    const oldCenter = { x: info.symCX, y: oldMidY };

    let symMinY = Infinity, symMaxY = -Infinity;
    for (const se of oldSymEnts) {
      if (se.type === 'line') { symMinY = Math.min(symMinY, se.y1, se.y2); symMaxY = Math.max(symMaxY, se.y1, se.y2); }
      else if (se.type === 'circle') { symMinY = Math.min(symMinY, se.cy - se.r); symMaxY = Math.max(symMaxY, se.cy + se.r); }
      else if (se.type === 'fill' && se.points) { se.points.forEach(p => { symMinY = Math.min(symMinY, p.y); symMaxY = Math.max(symMaxY, p.y); }); }
      else if (se.type === 'text') { symMinY = Math.min(symMinY, se.y); symMaxY = Math.max(symMaxY, se.y + (se.height || 2.5)); }
    }
    const actualSymH = isFinite(symMinY) ? Math.max(0, symMaxY - symMinY) * factor : 0;
    const metaMinH = typeof dc.symbolGlyphMinH === 'number' ? dc.symbolGlyphMinH * s : (oldSymEnts.length === 0 && !rawDesc ? 10 * s : 6.4 * s);
    const minRowSymH = Math.max(6.4 * s, metaMinH, actualSymH + 2.2 * s);

    return {
      descId: dc.id,
      rawDesc,
      glyphMinH: dc.symbolGlyphMinH || (minRowSymH / s),
      minRowSymH,
      oldSymEnts,
      oldCenter
    };
  });

  const firstIdx = state.entities.findIndex(e => e.groupId === groupId || e.parentTableGroupId === groupId);
  const removedIds = new Set();
  state.entities = state.entities.filter(e => {
    if (e.groupId === groupId || e.parentTableGroupId === groupId) {
      removedIds.add(e.id);
      return false;
    }
    return true;
  });

  const rebuilt = [];
  const addLine = (x1, y1, x2, y2) => {
    rebuilt.push({
      id: uid(), type: 'line',
      x1: roundCoord(x1), y1: roundCoord(y1),
      x2: roundCoord(x2), y2: roundCoord(y2),
      layer, groupId
    });
  };

  let curY = info.maxY;
  // Fila 0: Título
  const titleH = roundCoord(titleFontH + 2.4 * s);
  const yAfterTitle = roundCoord(curY - titleH);
  addLine(info.minX, curY, info.minX + totalW, curY);
  addLine(info.minX, yAfterTitle, info.minX + totalW, yAfterTitle);
  const tCell = makeTableCellEntity({
    x: info.minX, y: yAfterTitle, w: totalW, h: titleH,
    text: titleText, font, fontH: titleFontH, align: 'center', padX, bold: true, layer, groupId,
    extra: { isSymbolsTableTitle: true }
  });
  if (titleId) tCell.id = titleId;
  rebuilt.push(tCell);
  curY = yAfterTitle;

  // Fila 1: Encabezados
  const hdrH = roundCoord(hdrFontH + 2.2 * s);
  const yAfterHdr = roundCoord(curY - hdrH);
  addLine(info.minX, yAfterHdr, info.minX + totalW, yAfterHdr);
  addLine(divX, curY, divX, yAfterHdr);
  const sHdr = makeTableCellEntity({
    x: info.minX, y: yAfterHdr, w: col1W, h: hdrH,
    text: symHdrText, font, fontH: hdrFontH, align: 'center', padX, bold: true, layer, groupId,
    extra: { isSymbolsTableHdr: true }
  });
  if (symHdrId) sHdr.id = symHdrId;
  rebuilt.push(sHdr);
  const dHdr = makeTableCellEntity({
    x: divX, y: yAfterHdr, w: col2W, h: hdrH,
    text: hdrText, font, fontH: hdrFontH, align: 'center', padX, bold: true, layer, groupId,
    extra: { isSymbolsTableHdr: true }
  });
  if (descHdrId) dHdr.id = descHdrId;
  rebuilt.push(dHdr);
  curY = yAfterHdr;

  const rebuiltDescCells = [];
  for (const rd of oldRowsData) {
    const lines = wrapTextToWidth(rd.rawDesc, font, descFontH, usableDescW, undefined);
    const lineCnt = Math.max(1, lines.length);
    const textBlockH = lineCnt * descFontH + Math.max(0, lineCnt - 1) * (descFontH * 0.28);
    const rowH = roundCoord(Math.max(rd.minRowSymH, textBlockH + 2.0 * s));
    const nextY = roundCoord(curY - rowH);
    const newMidY = roundCoord((curY + nextY) * 0.5);
    addLine(info.minX, nextY, info.minX + totalW, nextY);
    addLine(divX, curY, divX, nextY);

    for (const se of rd.oldSymEnts) {
      const clone = JSON.parse(JSON.stringify(se));
      if (Math.abs(factor - 1) > 1e-4) {
        scaleEntityByFactor(clone, rd.oldCenter.x, rd.oldCenter.y, factor);
      }
      translateEntityByOffset(clone, symCX - rd.oldCenter.x, newMidY - rd.oldCenter.y);
      clone.parentTableGroupId = groupId;
      clone.isSymbolGraphic = true;
      rebuilt.push(clone);
    }

    const descEnt = makeTableCellEntity({
      x: divX, y: nextY, w: col2W, h: rowH,
      text: lines.join('\n'), font, fontH: descFontH, align: 'left', padX, layer, groupId,
      extra: {
        isSymbolsDescCell: true,
        symbolRawDesc: rd.rawDesc,
        symbolGlyphMinH: rd.glyphMinH
      }
    });
    descEnt.id = rd.descId;
    rebuilt.push(descEnt);
    rebuiltDescCells.push(descEnt);
    curY = nextY;
  }

  addLine(info.minX, info.maxY, info.minX, curY);
  addLine(info.minX + totalW, info.maxY, info.minX + totalW, curY);

  const insertAt = firstIdx >= 0 ? Math.min(firstIdx, state.entities.length) : state.entities.length;
  state.entities.splice(insertAt, 0, ...rebuilt);

  const targetRowIdx = typeof selectRowIndex === 'number'
    ? Math.max(0, Math.min(rebuiltDescCells.length - 1, selectRowIndex))
    : (prevSingleRowOnly && selRowBefore ? Math.min(selRowBefore.index, rebuiltDescCells.length - 1) : null);

  if (targetRowIdx !== null && rebuiltDescCells[targetRowIdx]) {
    state.selectedIds.clear();
    const chosenCell = rebuiltDescCells[targetRowIdx];
    state.selectedIds.add(chosenCell.id);
    state.lastActiveTableRowY = roundCoord(chosenCell.cellBox.y + chosenCell.cellBox.h * 0.5);
  } else if (hadSelection) {
    if (wasOnlyGroupSelected) state.selectedIds.clear();
    else {
      for (const rid of removedIds) state.selectedIds.delete(rid);
    }
    for (const ent of rebuilt) {
      if (ent.groupId === groupId) state.selectedIds.add(ent.id);
    }
  }
  state.lastActiveTableGroupId = groupId;
  if (pushHistoryFlag) pushHistory();
  if (!preserveEditingFocus) {
    updateVistaTableQuickBarUI();
    if (typeof updateStatusUI === 'function') updateStatusUI();
  }
  return true;
}

function resizePlacedVistaSymbolsDescWidth(groupId, dirOrTargetWidth) {
  if (!groupId) return false;
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'symbols') return false;

  const s = Math.max(MIN_VISTA_TABLE_SCALE, info.scale || 1.0);
  const hdrText = (info.descHeaderCell && info.descHeaderCell.text) || 'DESCRIPCIÓN DE ELEMENTO';
  const minDescW = getVistaSymbolsMinDescWidth(s, hdrText);
  const maxDescW = getVistaSymbolsMaxDescWidth(s, info.col1W);
  let desiredW;
  if (dirOrTargetWidth && typeof dirOrTargetWidth === 'object' && dirOrTargetWidth.targetWidth !== undefined) {
    const raw = Number(dirOrTargetWidth.targetWidth);
    if (!Number.isFinite(raw)) return false;
    desiredW = raw;
  } else {
    const dir = Number(dirOrTargetWidth) >= 0 ? 1 : -1;
    desiredW = info.col2W + dir * 20;
  }
  const clampedW = roundCoord(Math.max(minDescW, Math.min(maxDescW, desiredW)));
  if (Math.abs(clampedW - info.col2W) < 0.05) {
    if (desiredW < minDescW - 0.1) {
      showToast(`📏 Ancho mínimo de descripción: ${Math.round(minDescW)} mm`);
    }
    updateVistaTableQuickBarUI();
    return false;
  }
  return rebuildPlacedVistaSymbolsTable(groupId, clampedW, s, { pushHistoryFlag: true });
}

function isQuickBarSupportedTableKind(kind) {
  return kind === 'board' || kind === 'symbols' || kind === 'notes' || kind === 'summary' || kind === 'cajetin';
}

function getPlacedVistaTableDisplaySize(scale) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  return Math.max(MIN_VISTA_TABLE_SIZE, Math.min(MAX_VISTA_TABLE_SIZE, Number((s / MIN_VISTA_TABLE_SCALE).toFixed(2))));
}

function computeNextSteppedTableSize(curSize, dir) {
  const step = (curSize > 4 || (curSize === 4 && dir > 0)) ? 0.5 : 0.25;
  const next = curSize + dir * step;
  const snapped = Math.round(next / step) * step;
  return Math.max(MIN_VISTA_TABLE_SIZE, Math.min(MAX_VISTA_TABLE_SIZE, Number(snapped.toFixed(2))));
}

function getNotesTableEditableRawRows(info) {
  if (!info || info.kind !== 'notes') return null;
  const titleRaw = (info.titleCell && (typeof info.titleCell.noteRawText === 'string' ? info.titleCell.noteRawText : info.titleCell.text)) || 'NOTAS ELÉCTRICAS GENERALES';
  const sortedNotes = (info.noteCells || []).slice().sort((a, b) => b.cellBox.y - a.cellBox.y);
  const notes = sortedNotes.map(c => {
    if (typeof c.noteRawText === 'string') return c.noteRawText;
    return String(c.text || '').replace(/\r?\n+/g, ' ').replace(/ {2,}/g, ' ').trim();
  });
  return {
    titleText: titleRaw,
    titleId: info.titleCell ? info.titleCell.id : null,
    notes,
    noteCellIds: sortedNotes.map(c => c.id),
    layer: info.layer
  };
}

function rebuildPlacedVistaNotesTable(groupId, targetWidthMm, targetScale = null, { pushHistoryFlag = true, overrideRowsData = null, selectNoteIndex = null, preserveEditingFocus = false } = {}) {
  if (!groupId) return false;
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'notes') return false;

  const s = Math.max(MIN_VISTA_TABLE_SCALE, targetScale !== null ? targetScale : (info.scale || 1.0));
  const rowsData = overrideRowsData || getNotesTableEditableRawRows(info);
  const minW = getVistaNotesMinWidth(s, rowsData.titleText);
  const maxW = getVistaNotesMaxWidth(s);
  const clampedW = roundCoord(Math.max(minW, Math.min(maxW, Number(targetWidthMm || info.totalW))));

  const selRowBefore = findSelectedDataRowInTable(info);
  const prevSingleRowOnly = state.selectedIds.size === 1 && info.dataRows.some(r => state.selectedIds.has(r.cell.id));
  const hadSelection = state.selectedIds.size > 0 && Array.from(state.selectedIds).some(id => {
    const ent = state.entities.find(e => e.id === id);
    return ent && ent.groupId === groupId;
  });
  const wasOnlyGroupSelected = hadSelection && Array.from(state.selectedIds).every(id => {
    const ent = state.entities.find(e => e.id === id);
    return ent && ent.groupId === groupId;
  });

  const firstIdx = state.entities.findIndex(e => e.groupId === groupId || e.parentTableGroupId === groupId);
  const removedIds = new Set();
  state.entities = state.entities.filter(e => {
    if (e.groupId === groupId || e.parentTableGroupId === groupId) {
      removedIds.add(e.id);
      return false;
    }
    return true;
  });

  const rebuilt = buildVistaNotesTableEntities(info.minX, info.maxY, s, groupId, clampedW, rowsData);
  const insertAt = firstIdx >= 0 ? Math.min(firstIdx, state.entities.length) : state.entities.length;
  state.entities.splice(insertAt, 0, ...rebuilt);

  const rebuiltNotes = rebuilt.filter(e => e.isNotesTableCell);
  const targetRowIdx = typeof selectNoteIndex === 'number'
    ? Math.max(0, Math.min(rebuiltNotes.length - 1, selectNoteIndex))
    : (prevSingleRowOnly && selRowBefore ? Math.min(selRowBefore.index, rebuiltNotes.length - 1) : null);

  if (targetRowIdx !== null && rebuiltNotes[targetRowIdx]) {
    state.selectedIds.clear();
    const chosenCell = rebuiltNotes[targetRowIdx];
    state.selectedIds.add(chosenCell.id);
    state.lastActiveTableRowY = roundCoord(chosenCell.cellBox.y + chosenCell.cellBox.h * 0.5);
  } else if (hadSelection) {
    if (wasOnlyGroupSelected) state.selectedIds.clear();
    else {
      for (const rid of removedIds) state.selectedIds.delete(rid);
    }
    for (const ent of rebuilt) state.selectedIds.add(ent.id);
  }
  state.lastActiveTableGroupId = groupId;
  if (pushHistoryFlag) pushHistory();
  if (!preserveEditingFocus) {
    updateVistaTableQuickBarUI();
    if (typeof updateStatusUI === 'function') updateStatusUI();
  }
  return true;
}

function addNoteRowToVistaNotesTable() {
  if (state.workspaceMode !== 'vista') return false;
  closeInlineCellEditor(true);
  const info = findTargetVistaTableInfo('notes');
  if (!info) {
    showToast('⚠️ Primero coloca o selecciona una tabla de "📝 Notas Eléctricas"');
    return false;
  }
  const selRow = findSelectedDataRowInTable(info);
  const rowsData = getNotesTableEditableRawRows(info);
  const insertIdx = selRow ? selRow.index + 1 : rowsData.notes.length;
  const numLabel = rowsData.notes.length + 1;
  const newNoteText = `${numLabel}. NOTA ADICIONAL: Especificar detalle técnico.`;

  rowsData.notes.splice(insertIdx, 0, newNoteText);
  rowsData.noteCellIds.splice(insertIdx, 0, null);
  rebuildPlacedVistaNotesTable(info.groupId, info.totalW, info.scale, {
    pushHistoryFlag: true,
    overrideRowsData: rowsData,
    selectNoteIndex: insertIdx
  });
  showToast(`➕ Nota #${insertIdx + 1} agregada (doble clic para editar su texto)`);
  return true;
}

function removeNoteRowFromVistaNotesTable() {
  if (state.workspaceMode !== 'vista') return false;
  closeInlineCellEditor(true);
  const info = findTargetVistaTableInfo('notes');
  if (!info || !info.dataRows || info.dataRows.length === 0) return false;
  const rowsData = getNotesTableEditableRawRows(info);
  if (rowsData.notes.length <= 1) {
    showToast('⚠️ Debe permanecer al menos 1 nota en la tabla');
    return false;
  }
  const selRow = findSelectedDataRowInTable(info);
  const remIdx = selRow ? selRow.index : rowsData.notes.length - 1;
  rowsData.notes.splice(remIdx, 1);
  rowsData.noteCellIds.splice(remIdx, 1);
  const nextIdx = Math.min(remIdx, rowsData.notes.length - 1);
  rebuildPlacedVistaNotesTable(info.groupId, info.totalW, info.scale, {
    pushHistoryFlag: true,
    overrideRowsData: rowsData,
    selectNoteIndex: nextIdx
  });
  showToast(`➖ Nota #${remIdx + 1} eliminada`);
  return true;
}

function rescalePlacedVistaTableGroup(groupId, dirOrTarget) {
  if (!groupId) return false;
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || !isQuickBarSupportedTableKind(info.kind) || info.kind === 'cajetin') return false;

  const curSize = getPlacedVistaTableDisplaySize(info.scale);
  let nextSize;
  if (dirOrTarget && typeof dirOrTarget === 'object' && dirOrTarget.targetSize !== undefined) {
    const raw = Number(dirOrTarget.targetSize);
    if (!Number.isFinite(raw)) return false;
    nextSize = Math.max(MIN_VISTA_TABLE_SIZE, Math.min(MAX_VISTA_TABLE_SIZE, Number(raw.toFixed(2))));
  } else {
    const dir = Number(dirOrTarget) >= 0 ? 1 : -1;
    nextSize = computeNextSteppedTableSize(curSize, dir);
  }

  const targetScale = roundCoord(nextSize * MIN_VISTA_TABLE_SCALE);
  const factor = targetScale / Math.max(0.05, info.scale);
  if (Math.abs(factor - 1) < 1e-4) {
    if (curSize <= MIN_VISTA_TABLE_SIZE + 1e-3 && Number(dirOrTarget) < 0) {
      showToast('⚠️ Tamaño mínimo de tabla alcanzado: 1');
    }
    return false;
  }

  if (info.kind === 'notes') {
    const targetW = roundCoord(info.totalW * factor);
    rebuildPlacedVistaNotesTable(groupId, targetW, targetScale, { pushHistoryFlag: true });
    return true;
  }
  if (info.kind === 'symbols') {
    const targetDescW = roundCoord(info.col2W * factor);
    rebuildPlacedVistaSymbolsTable(groupId, targetDescW, targetScale, { pushHistoryFlag: true });
    return true;
  }
  if (info.kind === 'summary') {
    rebuildPlacedVistaSummaryTable(groupId, { targetScale, pushHistoryFlag: true });
    return true;
  }

  const bx = info.minX;
  const by = info.maxY;
  const memberIds = new Set(getTableGroupAllMemberIds(groupId));
  for (const ent of state.entities) {
    if (memberIds.has(ent.id)) {
      scaleEntityByFactor(ent, bx, by, factor);
    }
  }
  if (typeof state.lastActiveTableRowY === 'number' && state.lastActiveTableGroupId === groupId) {
    state.lastActiveTableRowY = roundCoord(by + (state.lastActiveTableRowY - by) * factor);
  }
  state.lastActiveTableGroupId = groupId;
  pushHistory();
  updateVistaTableQuickBarUI();
  if (typeof updateStatusUI === 'function') updateStatusUI();
  return true;
}

function resizePlacedVistaNotesTableWidth(groupId, dirOrTargetWidth) {
  if (!groupId) return false;
  const info = analyzeVistaTableGroup(groupId, state.entities);
  if (!info || info.kind !== 'notes') return false;

  const s = Math.max(MIN_VISTA_TABLE_SCALE, info.scale || 1.0);
  const minW = getVistaNotesMinWidth(s, info.titleCell ? info.titleCell.text : 'NOTAS ELÉCTRICAS GENERALES');
  const maxW = getVistaNotesMaxWidth(s);
  let desiredW;
  if (dirOrTargetWidth && typeof dirOrTargetWidth === 'object' && dirOrTargetWidth.targetWidth !== undefined) {
    const raw = Number(dirOrTargetWidth.targetWidth);
    if (!Number.isFinite(raw)) return false;
    desiredW = raw;
  } else {
    const dir = Number(dirOrTargetWidth) >= 0 ? 1 : -1;
    desiredW = info.totalW + dir * 20;
  }
  const clampedW = roundCoord(Math.max(minW, Math.min(maxW, desiredW)));
  if (Math.abs(clampedW - info.totalW) < 0.05) {
    if (desiredW < minW - 0.1) {
      showToast(`📏 Ancho mínimo (título): ${Math.round(minW)} mm`);
    }
    updateVistaTableQuickBarUI();
    return false;
  }
  return rebuildPlacedVistaNotesTable(groupId, clampedW, s, { pushHistoryFlag: true });
}

function buildQuickBarSizeControlsHtml(curSizeVal) {
  return `
    <span style="display:inline-flex; align-items:center; gap:4px; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:2px 6px;">
      <button type="button" id="qbTableSizeDown" title="Reducir tamaño (mínimo 1)" style="padding:2px 6px;">${msIcon('remove', 'ms-sm')}</button>
      <span style="font-size:11px; color:var(--text-muted);">Tamaño:</span>
      <input type="number" id="qbTableSizeInput" min="1" max="20" step="0.25" value="${curSizeVal}" style="width:52px; padding:2px 4px; font-size:11px; background:var(--bg-input); color:var(--text-strong); border:1px solid var(--border-input); border-radius:4px; text-align:center;" />
      <button type="button" id="qbTableSizeUp" title="Incrementar tamaño" style="padding:2px 6px;">${msIcon('add', 'ms-sm')}</button>
    </span>
  `;
}

function bindQuickBarSizeEvents(groupId) {
  const btnDown = document.getElementById('qbTableSizeDown');
  const btnUp = document.getElementById('qbTableSizeUp');
  const sizeInp = document.getElementById('qbTableSizeInput');
  if (btnDown) btnDown.onclick = () => rescalePlacedVistaTableGroup(groupId, -1);
  if (btnUp) btnUp.onclick = () => rescalePlacedVistaTableGroup(groupId, 1);
  if (sizeInp) {
    sizeInp.onchange = () => {
      const val = parseFloat(sizeInp.value);
      if (Number.isFinite(val)) {
        rescalePlacedVistaTableGroup(groupId, { targetSize: val });
      }
      updateVistaTableQuickBarUI();
    };
    sizeInp.onkeydown = ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        sizeInp.onchange();
      }
    };
  }
}

function updateVistaTableQuickBarUI() {
  hideNecTypeHoverTooltip();
  const bar = document.getElementById('vistaTableQuickBar');
  if (!bar) return;
  if (!bar._stopPropBound) {
    bar.onmousedown = e => e.stopPropagation();
    bar._stopPropBound = true;
  }
  const selectedLines = getSelectedLineEntities();
  const selectedArcs = getSelectedArcEntities();
  const selectedEllipses = getSelectedEllipseEntities();
  const selectedStrokes = [...selectedLines, ...selectedArcs, ...selectedEllipses];
  const selectedBlocks = typeof getSelectedBlockEntities === 'function' ? getSelectedBlockEntities() : [];
  const selectedTexts = typeof getSelectedTextEntities === 'function' ? getSelectedTextEntities() : [];
  const onlyStrokesSelected = selectedStrokes.length > 0 && selectedStrokes.length === state.selectedIds.size;
  const onlyBlocksSelected = selectedBlocks.length > 0 && selectedBlocks.length === state.selectedIds.size;
  const onlyTextsSelected = selectedTexts.length > 0 && selectedTexts.length === state.selectedIds.size;
  const onlyStrokesAndOthersSelected =
    selectedStrokes.length > 0 &&
    (selectedBlocks.length > 0 || selectedTexts.length > 0) &&
    (selectedStrokes.length + selectedBlocks.length + selectedTexts.length) === state.selectedIds.size;
  const onlyBlocksAndTextsSelected =
    selectedStrokes.length === 0 &&
    selectedBlocks.length > 0 &&
    selectedTexts.length > 0 &&
    (selectedBlocks.length + selectedTexts.length) === state.selectedIds.size;
  const hasSelectedVistaTableGroup = state.workspaceMode === 'vista' && (
    selectedStrokes.some(e => {
      if (!e.groupId) return false;
      const inf = analyzeVistaTableGroup(e.groupId, state.entities);
      return Boolean(inf && isQuickBarSupportedTableKind(inf.kind));
    }) ||
    selectedBlocks.some(e => {
      const gid = e.groupId || e.parentTableGroupId;
      if (!gid) return false;
      const inf = analyzeVistaTableGroup(gid, state.entities);
      return Boolean(inf && isQuickBarSupportedTableKind(inf.kind));
    }) ||
    selectedTexts.some(e => {
      const gid = e.groupId || e.parentTableGroupId;
      if (!gid) return false;
      const inf = analyzeVistaTableGroup(gid, state.entities);
      return Boolean(inf && isQuickBarSupportedTableKind(inf.kind));
    })
  );
  const showStrokeQuickBar = !hasSelectedVistaTableGroup && (
    onlyStrokesSelected ||
    onlyStrokesAndOthersSelected ||
    (state.workspaceMode !== 'vista' && selectedStrokes.length > 0)
  );
  const showBlockQuickBar = !showStrokeQuickBar && !hasSelectedVistaTableGroup && (
    onlyBlocksSelected ||
    onlyBlocksAndTextsSelected ||
    (state.workspaceMode !== 'vista' && selectedBlocks.length > 0)
  );
  const showTextQuickBar = !showStrokeQuickBar && !showBlockQuickBar && !hasSelectedVistaTableGroup && (
    onlyTextsSelected ||
    (state.workspaceMode !== 'vista' && selectedTexts.length > 0)
  );
  if (showStrokeQuickBar) {
    const isVista = state.workspaceMode === 'vista';
    const dashedStrokes = selectedStrokes.filter(isEntityDashed);
    const allSolid = dashedStrokes.length === 0;
    const allDashed = dashedStrokes.length === selectedStrokes.length;
    const hasAnyDashed = dashedStrokes.length > 0;

    let headerHtml = '';
    if (selectedArcs.length > 0 && selectedLines.length === 0 && selectedEllipses.length === 0) {
      const label = selectedArcs.length > 1 ? `Arcos (${selectedArcs.length})` : 'Arco';
      headerHtml = `<span>${msIcon('line_curve', 'ms-sm')} <b>${label}:</b></span>`;
    } else if (selectedLines.length > 0 && selectedArcs.length === 0 && selectedEllipses.length === 0) {
      const label = selectedLines.length > 1 ? `Líneas (${selectedLines.length})` : 'Línea';
      headerHtml = `<span>${msIcon('polyline', 'ms-sm')} <b>${label}:</b></span>`;
    } else if (selectedEllipses.length > 0 && selectedLines.length === 0 && selectedArcs.length === 0) {
      const label = selectedEllipses.length > 1 ? `Elipses (${selectedEllipses.length})` : 'Elipse';
      headerHtml = `<span><svg class="ms-icon ms-sm" width="1em" height="1em" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" aria-hidden="true"><ellipse cx="12" cy="12" rx="9.5" ry="6"/></svg> <b>${label}:</b></span>`;
    } else {
      headerHtml = `<span>${msIcon('polyline', 'ms-sm')} <b>Trazos (${selectedStrokes.length}):</b></span>`;
    }

    const svgSolid = `<svg width="18" height="10" viewBox="0 0 18 10" style="display:block;flex-shrink:0;" aria-hidden="true"><line x1="1" y1="5" x2="17" y2="5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>`;
    const svgDashed = `<svg width="18" height="10" viewBox="0 0 18 10" style="display:block;flex-shrink:0;" aria-hidden="true"><line x1="1" y1="5" x2="17" y2="5" stroke="currentColor" stroke-width="1.8" stroke-dasharray="4 2.5"/></svg>`;
    const svgOpacity = `<svg width="14" height="14" viewBox="0 0 14 14" style="display:block;flex-shrink:0;" aria-hidden="true"><rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="2" y="2" width="5" height="5" fill="currentColor" opacity="0.85"/><rect x="7" y="7" width="5" height="5" fill="currentColor" opacity="0.85"/><rect x="7" y="2" width="5" height="5" fill="currentColor" opacity="0.25"/><rect x="2" y="7" width="5" height="5" fill="currentColor" opacity="0.25"/></svg>`;
    const activeBtnStyle = 'background:var(--accent);color:#ffffff;border-color:var(--accent);';

    let html =
      headerHtml +
      `<button type="button" id="qbStrokeStyleSolid" title="Línea continua" style="${allSolid ? activeBtnStyle : ''}">${svgSolid} Continua</button>` +
      `<button type="button" id="qbStrokeStyleDashed" title="Línea discontinua" style="${allDashed ? activeBtnStyle : ''}">${svgDashed} Discontinua</button>`;

    let curGap = getDefaultDashGap();
    let mixedGaps = false;
    if (hasAnyDashed) {
      curGap = normalizeDashGap(dashedStrokes[0].dashGap);
      mixedGaps = dashedStrokes.some(e => Math.abs(normalizeDashGap(e.dashGap) - curGap) > 0.01);
      const gapStep = isVista ? '0.5' : '10';
      html +=
        `<span style="width:1px;height:18px;background:var(--border-input);margin:0 2px;"></span>` +
        `<span style="color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">${msIcon('width', 'ms-sm')} Espacio</span>` +
        `<button type="button" id="qbDashGapDown" title="Reducir espacio de discontinuidad en mm">−</button>` +
        `<input type="number" id="qbDashGapInput" min="${MIN_DASH_GAP}" max="${MAX_DASH_GAP}" step="${gapStep}" value="${mixedGaps ? '' : curGap}" placeholder="${mixedGaps ? 'Varios' : String(curGap)}" title="Espacio de discontinuidad en mm" style="width:58px;background:var(--bg-input);color:var(--text-strong);border:1px solid var(--border-input);border-radius:5px;padding:3px 5px;font-size:11px;text-align:center;">` +
        `<span style="color:var(--text-muted);font-size:10.5px;">mm</span>` +
        `<button type="button" id="qbDashGapUp" title="Aumentar espacio de discontinuidad en mm">+</button>`;
    }

    const opacityTargets = [...selectedStrokes, ...selectedBlocks, ...selectedTexts];
    const curOpacity = normalizeStrokeOpacity(opacityTargets[0].opacity);
    const mixedOpacity = opacityTargets.some(e => normalizeStrokeOpacity(e.opacity) !== curOpacity);
    html +=
      `<span style="width:1px;height:18px;background:var(--border-input);margin:0 2px;"></span>` +
      `<span style="color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">${svgOpacity} Transp.</span>` +
      `<button type="button" id="qbStrokeOpacityDown" title="Reducir transparencia (0, 25, 50, 75, 100%)">−</button>` +
      `<input type="number" id="qbStrokeOpacityInput" min="${MIN_STROKE_OPACITY}" max="${MAX_STROKE_OPACITY}" step="5" value="${mixedOpacity ? '' : curOpacity}" placeholder="${mixedOpacity ? 'Varios' : String(curOpacity)}" title="Transparencia / visibilidad en porcentaje (100% = normal, 0% = invisible)" style="width:52px;background:var(--bg-input);color:var(--text-strong);border:1px solid var(--border-input);border-radius:5px;padding:3px 5px;font-size:11px;text-align:center;">` +
      `<span style="color:var(--text-muted);font-size:10.5px;">%</span>` +
      `<button type="button" id="qbStrokeOpacityUp" title="Aumentar transparencia (0, 25, 50, 75, 100%)">+</button>`;

    let curWidth = DEFAULT_ARC_STROKE_WIDTH;
    let mixedWidths = false;
    if (selectedArcs.length > 0) {
      curWidth = normalizeArcStrokeWidth(selectedArcs[0].strokeWidth);
      mixedWidths = selectedArcs.some(a => Math.abs(normalizeArcStrokeWidth(a.strokeWidth) - curWidth) > 0.01);
      const inpStep = isVista ? '0.5' : '1';
      html +=
        `<span style="width:1px;height:18px;background:var(--border-input);margin:0 2px;"></span>` +
        `<span style="color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">${msIcon('line_weight', 'ms-sm')} Grosor</span>` +
        `<button type="button" id="qbArcThicknessDown" title="Reducir grosor en mm">−</button>` +
        `<input type="number" id="qbArcThicknessInput" min="${MIN_ARC_STROKE_WIDTH}" max="${MAX_ARC_STROKE_WIDTH}" step="${inpStep}" value="${mixedWidths ? '' : curWidth}" placeholder="${mixedWidths ? 'Varios' : String(curWidth)}" title="Grosor absoluto en mm (0 = fino estándar)" style="width:56px;background:var(--bg-input);color:var(--text-strong);border:1px solid var(--border-input);border-radius:5px;padding:3px 5px;font-size:11px;text-align:center;">` +
        `<span style="color:var(--text-muted);font-size:10.5px;">mm</span>` +
        `<button type="button" id="qbArcThicknessUp" title="Aumentar grosor en mm">+</button>`;
    }

    bar.innerHTML = html;
    bar.style.display = 'flex';

    const btnSolid = document.getElementById('qbStrokeStyleSolid');
    const btnDashed = document.getElementById('qbStrokeStyleDashed');
    if (btnSolid) btnSolid.onclick = () => setSelectedStrokesLineStyle('solid', true);
    if (btnDashed) btnDashed.onclick = () => setSelectedStrokesLineStyle('dashed', true);

    if (hasAnyDashed) {
      const btnGapDown = document.getElementById('qbDashGapDown');
      const btnGapUp = document.getElementById('qbDashGapUp');
      const inpGap = document.getElementById('qbDashGapInput');
      if (btnGapDown) {
        btnGapDown.onclick = () => {
          const base = mixedGaps ? getDefaultDashGap() : curGap;
          const step = isVista ? (base > 4 ? 1 : (base > 1 ? 0.5 : 0.2)) : (base > 200 ? 50 : (base > 50 ? 25 : 10));
          setSelectedStrokesDashGap(Math.max(MIN_DASH_GAP, base - step), true);
        };
      }
      if (btnGapUp) {
        btnGapUp.onclick = () => {
          const base = mixedGaps ? getDefaultDashGap() : curGap;
          const step = isVista ? (base >= 4 ? 1 : (base >= 1 ? 0.5 : 0.2)) : (base >= 200 ? 50 : (base >= 50 ? 25 : 10));
          setSelectedStrokesDashGap(Math.min(MAX_DASH_GAP, base + step), true);
        };
      }
      if (inpGap) {
        inpGap.onkeydown = ev => {
          ev.stopPropagation();
          if (ev.key === 'Enter') {
            const v = parseFloat(String(inpGap.value).replace(',', '.'));
            if (Number.isFinite(v) && v > 0) setSelectedStrokesDashGap(v, true);
            inpGap.blur();
          }
        };
        inpGap.onchange = () => {
          const v = parseFloat(String(inpGap.value).replace(',', '.'));
          if (Number.isFinite(v) && v > 0) setSelectedStrokesDashGap(v, true);
          else updateVistaTableQuickBarUI();
        };
      }
    }

    const btnOpDown = document.getElementById('qbStrokeOpacityDown');
    const btnOpUp = document.getElementById('qbStrokeOpacityUp');
    const inpOp = document.getElementById('qbStrokeOpacityInput');
    if (btnOpDown) {
      btnOpDown.onclick = () => {
        const base = mixedOpacity ? DEFAULT_STROKE_OPACITY : curOpacity;
        setSelectedStrokesOpacity(stepStrokeOpacity(base, -1), true);
      };
    }
    if (btnOpUp) {
      btnOpUp.onclick = () => {
        const base = mixedOpacity ? DEFAULT_STROKE_OPACITY : curOpacity;
        setSelectedStrokesOpacity(stepStrokeOpacity(base, 1), true);
      };
    }
    if (inpOp) {
      inpOp.onkeydown = ev => {
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          const v = parseFloat(String(inpOp.value).replace(',', '.'));
          if (Number.isFinite(v)) setSelectedStrokesOpacity(v, true);
          inpOp.blur();
        }
      };
      inpOp.onchange = () => {
        const v = parseFloat(String(inpOp.value).replace(',', '.'));
        if (Number.isFinite(v)) setSelectedStrokesOpacity(v, true);
        else updateVistaTableQuickBarUI();
      };
    }

    if (selectedArcs.length > 0) {
      const btnDown = document.getElementById('qbArcThicknessDown');
      const btnUp = document.getElementById('qbArcThicknessUp');
      const inpW = document.getElementById('qbArcThicknessInput');
      if (btnDown) {
        btnDown.onclick = () => {
          const base = mixedWidths ? DEFAULT_ARC_STROKE_WIDTH : curWidth;
          const step = isVista ? (base > 2 ? 1 : 0.5) : (base > 50 ? 10 : (base > 10 ? 5 : 2));
          setSelectedArcsThickness(Math.max(MIN_ARC_STROKE_WIDTH, base - step), true);
        };
      }
      if (btnUp) {
        btnUp.onclick = () => {
          const base = mixedWidths ? DEFAULT_ARC_STROKE_WIDTH : curWidth;
          const step = isVista ? (base >= 2 ? 1 : 0.5) : (base >= 50 ? 10 : (base >= 10 ? 5 : 2));
          setSelectedArcsThickness(Math.min(MAX_ARC_STROKE_WIDTH, base + step), true);
        };
      }
      if (inpW) {
        inpW.onkeydown = ev => {
          ev.stopPropagation();
          if (ev.key === 'Enter') {
            const v = parseFloat(String(inpW.value).replace(',', '.'));
            if (Number.isFinite(v) && v >= 0) setSelectedArcsThickness(v, true);
            inpW.blur();
          }
        };
        inpW.onchange = () => {
          const v = parseFloat(String(inpW.value).replace(',', '.'));
          if (Number.isFinite(v) && v >= 0) setSelectedArcsThickness(v, true);
        };
      }
    }
    return;
  }
  if (showBlockQuickBar) {
    const svgOpacity = `<svg width="14" height="14" viewBox="0 0 14 14" style="display:block;flex-shrink:0;" aria-hidden="true"><rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="2" y="2" width="5" height="5" fill="currentColor" opacity="0.85"/><rect x="7" y="7" width="5" height="5" fill="currentColor" opacity="0.85"/><rect x="7" y="2" width="5" height="5" fill="currentColor" opacity="0.25"/><rect x="2" y="7" width="5" height="5" fill="currentColor" opacity="0.25"/></svg>`;
    let headerLabel = `Bloques (${selectedBlocks.length})`;
    if (selectedBlocks.length === 1) {
      const blkDef = typeof findBlockDefById === 'function' ? findBlockDefById(selectedBlocks[0].blockId) : null;
      const bName = blkDef && blkDef.name ? String(blkDef.name).trim() : '';
      headerLabel = bName ? `Bloque (${escapeHtml(bName)})` : 'Bloque';
    }
    const curOpacity = normalizeStrokeOpacity(selectedBlocks[0].opacity);
    const mixedOpacity = selectedBlocks.some(e => normalizeStrokeOpacity(e.opacity) !== curOpacity);

    bar.innerHTML =
      `<span>${msIcon('deployed_code', 'ms-sm')} <b>${headerLabel}:</b></span>` +
      `<span style="color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">${svgOpacity} Transp.</span>` +
      `<button type="button" id="qbBlockOpacityDown" title="Reducir transparencia (0, 25, 50, 75, 100%)">−</button>` +
      `<input type="number" id="qbBlockOpacityInput" min="${MIN_STROKE_OPACITY}" max="${MAX_STROKE_OPACITY}" step="5" value="${mixedOpacity ? '' : curOpacity}" placeholder="${mixedOpacity ? 'Varios' : String(curOpacity)}" title="Transparencia / visibilidad en porcentaje (100% = normal, 0% = invisible)" style="width:52px;background:var(--bg-input);color:var(--text-strong);border:1px solid var(--border-input);border-radius:5px;padding:3px 5px;font-size:11px;text-align:center;">` +
      `<span style="color:var(--text-muted);font-size:10.5px;">%</span>` +
      `<button type="button" id="qbBlockOpacityUp" title="Aumentar transparencia (0, 25, 50, 75, 100%)">+</button>`;
    bar.style.display = 'flex';

    const btnOpDown = document.getElementById('qbBlockOpacityDown');
    const btnOpUp = document.getElementById('qbBlockOpacityUp');
    const inpOp = document.getElementById('qbBlockOpacityInput');
    if (btnOpDown) {
      btnOpDown.onclick = () => {
        const base = mixedOpacity ? DEFAULT_STROKE_OPACITY : curOpacity;
        setSelectedBlocksOpacity(stepStrokeOpacity(base, -1), true);
      };
    }
    if (btnOpUp) {
      btnOpUp.onclick = () => {
        const base = mixedOpacity ? DEFAULT_STROKE_OPACITY : curOpacity;
        setSelectedBlocksOpacity(stepStrokeOpacity(base, 1), true);
      };
    }
    if (inpOp) {
      inpOp.onkeydown = ev => {
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          const v = parseFloat(String(inpOp.value).replace(',', '.'));
          if (Number.isFinite(v)) setSelectedBlocksOpacity(v, true);
          inpOp.blur();
        }
      };
      inpOp.onchange = () => {
        const v = parseFloat(String(inpOp.value).replace(',', '.'));
        if (Number.isFinite(v)) setSelectedBlocksOpacity(v, true);
        else updateVistaTableQuickBarUI();
      };
    }
    return;
  }
  if (showTextQuickBar) {
    const svgOpacity = `<svg width="14" height="14" viewBox="0 0 14 14" style="display:block;flex-shrink:0;" aria-hidden="true"><rect x="1" y="1" width="12" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="1.2"/><rect x="2" y="2" width="5" height="5" fill="currentColor" opacity="0.85"/><rect x="7" y="7" width="5" height="5" fill="currentColor" opacity="0.85"/><rect x="7" y="2" width="5" height="5" fill="currentColor" opacity="0.25"/><rect x="2" y="7" width="5" height="5" fill="currentColor" opacity="0.25"/></svg>`;
    const headerLabel = selectedTexts.length === 1 ? 'Texto' : `Textos (${selectedTexts.length})`;
    const curOpacity = normalizeStrokeOpacity(selectedTexts[0].opacity);
    const mixedOpacity = selectedTexts.some(e => normalizeStrokeOpacity(e.opacity) !== curOpacity);

    bar.innerHTML =
      `<span>${msIcon('text_fields', 'ms-sm')} <b>${headerLabel}:</b></span>` +
      `<span style="color:var(--text-muted);display:inline-flex;align-items:center;gap:4px;">${svgOpacity} Transp.</span>` +
      `<button type="button" id="qbTextOpacityDown" title="Reducir transparencia (0, 25, 50, 75, 100%)">−</button>` +
      `<input type="number" id="qbTextOpacityInput" min="${MIN_STROKE_OPACITY}" max="${MAX_STROKE_OPACITY}" step="5" value="${mixedOpacity ? '' : curOpacity}" placeholder="${mixedOpacity ? 'Varios' : String(curOpacity)}" title="Transparencia / visibilidad en porcentaje (100% = normal, 0% = invisible)" style="width:52px;background:var(--bg-input);color:var(--text-strong);border:1px solid var(--border-input);border-radius:5px;padding:3px 5px;font-size:11px;text-align:center;">` +
      `<span style="color:var(--text-muted);font-size:10.5px;">%</span>` +
      `<button type="button" id="qbTextOpacityUp" title="Aumentar transparencia (0, 25, 50, 75, 100%)">+</button>`;
    bar.style.display = 'flex';

    const btnOpDown = document.getElementById('qbTextOpacityDown');
    const btnOpUp = document.getElementById('qbTextOpacityUp');
    const inpOp = document.getElementById('qbTextOpacityInput');
    if (btnOpDown) {
      btnOpDown.onclick = () => {
        const base = mixedOpacity ? DEFAULT_STROKE_OPACITY : curOpacity;
        setSelectedTextsOpacity(stepStrokeOpacity(base, -1), true);
      };
    }
    if (btnOpUp) {
      btnOpUp.onclick = () => {
        const base = mixedOpacity ? DEFAULT_STROKE_OPACITY : curOpacity;
        setSelectedTextsOpacity(stepStrokeOpacity(base, 1), true);
      };
    }
    if (inpOp) {
      inpOp.onkeydown = ev => {
        ev.stopPropagation();
        if (ev.key === 'Enter') {
          const v = parseFloat(String(inpOp.value).replace(',', '.'));
          if (Number.isFinite(v)) setSelectedTextsOpacity(v, true);
          inpOp.blur();
        }
      };
      inpOp.onchange = () => {
        const v = parseFloat(String(inpOp.value).replace(',', '.'));
        if (Number.isFinite(v)) setSelectedTextsOpacity(v, true);
        else updateVistaTableQuickBarUI();
      };
    }
    return;
  }
  if (state.workspaceMode !== 'vista') {
    bar.style.display = 'none';
    return;
  }

  // 0) Si hay un Cuadro de Imagen seleccionado en Vista, mostrar sus opciones flotantes (Tamaño + Marco con línea + Cambiar Imagen)
  let activeImageFrame = null;
  for (const sid of state.selectedIds) {
    const ent = state.entities.find(e => e.id === sid && e.type === 'imageFrame');
    if (ent) {
      activeImageFrame = ent;
      break;
    }
  }
  if (activeImageFrame) {
    const curW = Math.round(activeImageFrame.w * 10) / 10;
    const curH = Math.round(activeImageFrame.h * 10) / 10;
    const maxW = Math.max(100, (state.vistaPaperWidth || 900) - 10);
    const hasBorder = activeImageFrame.hasBorder !== false;
    const curFooter = activeImageFrame.footerLabel || '';
    const fgCur = getImageFrameFooterGeometry(activeImageFrame);
    const curFooterFontH = fgCur ? (Math.round(fgCur.fontH * 10) / 10) : 4.5;
    const rotDeg = normalizeImageRotation(activeImageFrame.imgRotation);
    const hasCrop = isImageCropActive(activeImageFrame.imgCrop);
    const hasImgEdit = hasCrop || rotDeg !== 0;
    const hasImgLoaded = !!activeImageFrame.imageId;
    const nameHint = activeImageFrame.imageName ? ` (${escapeHtml(activeImageFrame.imageName)})` : '';
    const footerSizeControlsHtml = curFooter ? `
      <span style="display:inline-flex; align-items:center; gap:4px; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:2px 6px;" title="Tamaño del texto de Ubicación / Localización independiente del tamaño de la imagen">
        <button type="button" id="qbImgFooterSizeDown" title="Reducir tamaño del texto del pie" style="padding:2px 6px;">${msIcon('remove', 'ms-sm')}</button>
        <span style="font-size:11px; color:var(--text-muted);">Texto (mm):</span>
        <input type="number" id="qbImgFooterSizeInput" min="1.5" max="40" step="0.5" value="${curFooterFontH}" style="width:54px; padding:2px 4px; font-size:11px; background:var(--bg-input); color:var(--text-strong); border:1px solid var(--border-input); border-radius:4px; text-align:center;" />
        <button type="button" id="qbImgFooterSizeUp" title="Aumentar tamaño del texto del pie" style="padding:2px 6px;">${msIcon('add', 'ms-sm')}</button>
      </span>
    ` : '';
    bar.innerHTML = `
      <span style="color:var(--accent-light); font-weight:700;">${msIcon('image')} Imagen${nameHint}:</span>
      <span style="display:inline-flex; align-items:center; gap:4px; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:2px 6px;">
        <button type="button" id="qbImgSizeDown" title="Reducir tamaño manteniendo proporción" style="padding:2px 6px;">${msIcon('remove', 'ms-sm')}</button>
        <span style="font-size:11px; color:var(--text-muted);">Tamaño (mm):</span>
        <input type="number" id="qbImgSizeInput" min="10" max="${Math.round(maxW)}" step="5" value="${curW}" style="width:62px; padding:2px 4px; font-size:11px; background:var(--bg-input); color:var(--text-strong); border:1px solid var(--border-input); border-radius:4px; text-align:center;" />
        <button type="button" id="qbImgSizeUp" title="Aumentar tamaño manteniendo proporción" style="padding:2px 6px;">${msIcon('add', 'ms-sm')}</button>
        <span style="font-size:10.5px; color:var(--text-muted);">× ${curH} mm</span>
      </span>
      <button type="button" id="qbImgCrop" ${hasImgLoaded ? '' : 'disabled'} title="${hasImgLoaded ? 'Recortar o rotar la imagen' : 'Carga primero una imagen para recortar o rotar'}" style="display:inline-flex; align-items:center; gap:4px; padding:3px 8px; font-size:11.5px;${hasImgEdit ? ' border-color:var(--accent); color:var(--accent-light);' : ''}${hasImgLoaded ? '' : ' opacity:0.45; cursor:not-allowed;'}">${IMG_SVG_CROP} Recortar/Rotar</button>
      <label style="display:inline-flex; align-items:center; gap:5px; cursor:pointer; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:3px 8px; font-size:11.5px; color:var(--text-strong);" title="Activar o desactivar la línea del marco alrededor de la imagen">
        <input type="checkbox" id="qbImgBorderChk" ${hasBorder ? 'checked' : ''} style="width:auto; cursor:pointer; accent-color:var(--accent);" />
        <span>${msIcon('border_outer', 'ms-sm')} Marco con línea</span>
      </label>
      <label style="display:inline-flex; align-items:center; gap:5px; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:2px 7px; font-size:11.5px; color:var(--text-strong);" title="Elegir rótulo inferior del cuadro de imagen">
        <span>${msIcon('text_fields', 'ms-sm')} Pie:</span>
        <select id="qbImgFooterSelect" style="padding:2px 5px; font-size:11px; background:var(--bg-input); color:var(--text-strong); border:1px solid var(--border-input); border-radius:4px;">
          <option value="" ${curFooter === '' ? 'selected' : ''}>En blanco</option>
          <option value="UBICACIÓN" ${curFooter === 'UBICACIÓN' ? 'selected' : ''}>Ubicación</option>
          <option value="LOCALIZACIÓN" ${curFooter === 'LOCALIZACIÓN' ? 'selected' : ''}>Localización</option>
        </select>
      </label>
      ${footerSizeControlsHtml}
      <button type="button" class="btn-accent" id="qbImgPickFile" title="Seleccionar imagen PNG o JPEG (también puedes hacer doble clic en el cuadro)">${msIcon('add_photo_alternate', 'ms-sm')} ${activeImageFrame.imageId ? 'Cambiar Imagen' : 'Cargar PNG/JPG'}</button>
    `;
    bar.style.display = 'flex';
    const frameId = activeImageFrame.id;
    const bDown = document.getElementById('qbImgSizeDown');
    const bUp = document.getElementById('qbImgSizeUp');
    const sInp = document.getElementById('qbImgSizeInput');
    const bCrop = document.getElementById('qbImgCrop');
    const bChk = document.getElementById('qbImgBorderChk');
    const fSel = document.getElementById('qbImgFooterSelect');
    const bFootDown = document.getElementById('qbImgFooterSizeDown');
    const bFootUp = document.getElementById('qbImgFooterSizeUp');
    const fSizeInp = document.getElementById('qbImgFooterSizeInput');
    const bPick = document.getElementById('qbImgPickFile');
    if (bDown) bDown.onclick = () => resizeImageFrameWidth(frameId, -1);
    if (bUp) bUp.onclick = () => resizeImageFrameWidth(frameId, 1);
    if (bCrop) bCrop.onclick = () => openCropImageFrameModal(frameId);
    if (bFootDown) bFootDown.onclick = () => setImageFrameFooterFontHeight(frameId, -1);
    if (bFootUp) bFootUp.onclick = () => setImageFrameFooterFontHeight(frameId, 1);
    if (fSizeInp) {
      fSizeInp.onchange = () => {
        const val = parseFloat(fSizeInp.value);
        if (Number.isFinite(val)) setImageFrameFooterFontHeight(frameId, { targetHeight: val });
        else updateVistaTableQuickBarUI();
      };
      fSizeInp.onkeydown = ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          fSizeInp.onchange();
        }
      };
    }
    if (sInp) {
      sInp.onchange = () => {
        const val = parseFloat(sInp.value);
        if (Number.isFinite(val)) resizeImageFrameWidth(frameId, { targetWidth: val });
        else updateVistaTableQuickBarUI();
      };
      sInp.onkeydown = ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          sInp.onchange();
        }
      };
    }
    if (bChk) {
      bChk.onchange = () => toggleImageFrameBorder(frameId, !!bChk.checked);
    }
    if (fSel) {
      fSel.onchange = () => setImageFrameFooterLabel(frameId, fSel.value);
    }
    if (bPick) bPick.onclick = () => openImagePickerForFrame(frameId);
    return;
  }

  // Determinar si hay una Tabla (Circuitos, Notas, Simbología, Resumen o Cajetín) activa/seleccionada
  let activeInfo = null;
  for (const sid of state.selectedIds) {
    const ent = state.entities.find(e => e.id === sid);
    if (ent && (ent.groupId || ent.parentTableGroupId)) {
      const inf = analyzeVistaTableGroup(ent.groupId || ent.parentTableGroupId, state.entities);
      if (inf && isQuickBarSupportedTableKind(inf.kind)) {
        activeInfo = inf;
        break;
      }
    }
  }
  if (!activeInfo && state.editingInlineCellId) {
    const ed = state.entities.find(e => e.id === state.editingInlineCellId);
    if (ed && ed.groupId) {
      const inf = analyzeVistaTableGroup(ed.groupId, state.entities);
      if (inf && isQuickBarSupportedTableKind(inf.kind)) activeInfo = inf;
    }
  }
  if (!activeInfo && state.lastActiveTableGroupId) {
    const inf = analyzeVistaTableGroup(state.lastActiveTableGroupId, state.entities);
    if (inf && isQuickBarSupportedTableKind(inf.kind)) {
      activeInfo = inf;
    }
  }

  if (!activeInfo) {
    bar.style.display = 'none';
    return;
  }

  const selRow = findSelectedDataRowInTable(activeInfo);
  const rowBadge = selRow ? ` (Fila #${selRow.index + 1})` : '';
  const curSizeVal = getPlacedVistaTableDisplaySize(activeInfo.scale || 1.0);

  if (activeInfo.kind === 'board') {
    hideNecTypeHoverTooltip();
    ensureBoardTableRowNecTypes(activeInfo);
    const curNecTypeId = selRow ? getBoardRowExplicitNecCircuitType(selRow) : null;
    const curNecMeta = selRow ? getNecCircuitTypeMeta(curNecTypeId) : null;
    const necTypeOptionsHtml = NEC_CIRCUIT_TYPES.map(t =>
      `<button type="button" class="nec-type-option${curNecTypeId === t.id ? ' active' : ''}" data-nec-id="${t.id}">` +
      `<span>${escapeHtml(t.label)}</span>` +
      `</button>`
    ).join('');
    const necTypeControlsHtml = selRow
      ? `<span style="width:1px; height:18px; background:var(--border-input); margin:0 2px;"></span>` +
        `<span style="color:var(--text-muted); font-size:11px; font-weight:600;">Tipo NEC:</span>` +
        `<div class="nec-type-dropdown" id="qbBoardCircuitType">` +
          `<button type="button" class="nec-type-trigger" id="qbBoardCircuitTypeBtn">` +
            `<span class="nec-type-trigger-label">${escapeHtml(curNecMeta ? curNecMeta.label : 'Seleccionar...')}</span>` +
            `${msIcon('expand_more', 'ms-sm')}` +
          `</button>` +
          `<div class="nec-type-menu" id="qbBoardCircuitTypeMenu">${necTypeOptionsHtml}</div>` +
        `</div>`
      : '';

    bar.innerHTML = `
      <span style="color:var(--accent-light); font-weight:700;">${msIcon('bolt')} Tablero (TA)${rowBadge}:</span>
      <button type="button" class="btn-accent" id="qbAddCircuit">${msIcon('add', 'ms-sm')} Poner Circuito</button>
      <button type="button" class="btn-danger" id="qbRemoveCircuit">${msIcon('remove', 'ms-sm')} Quitar Circuito</button>
      ${necTypeControlsHtml}
      <span style="width:1px; height:18px; background:var(--border-input); margin:0 2px;"></span>
      <span style="color:var(--text-muted); font-size:11px; font-weight:600;">${msIcon('calculate', 'ms-sm')} Cálculos:</span>
      <button type="button" class="btn-accent" id="qbCalcBoardAll" title="Calcular Carga Total, Carga Demandada (NEC Art. 220), Factor de Demanda (%) y Corriente por Fase (A)">Todo</button>
      <button type="button" id="qbCalcBoardTotalLoad" title="Sumar CARGA (W) de todos los circuitos y asignar CARGA TOTAL (kW)">Carga Total</button>
      <button type="button" id="qbCalcBoardDemandLoad" title="Calcular CARGA DEMANDADA (kW) según NEC Art. 220 Parte III usando el tipo interno de cada circuito">Carga Demandada</button>
      <button type="button" id="qbCalcBoardDemandFactor" title="Calcular Factor de Demanda (%) = (Carga Demandada / Carga Total) × 100">Factor Demanda</button>
      <button type="button" id="qbCalcBoardPhaseCurrents" title="Asignar fase desde el número de circuito, calcular la corriente individual en FASE (A) (2 decimales) y sumar totales A y B">Corriente Fase</button>
      ${buildQuickBarSizeControlsHtml(curSizeVal)}
    `;
    bar.style.display = 'flex';
    const btnAdd = document.getElementById('qbAddCircuit');
    const btnRem = document.getElementById('qbRemoveCircuit');
    const necBtn = document.getElementById('qbBoardCircuitTypeBtn');
    const necMenu = document.getElementById('qbBoardCircuitTypeMenu');
    const btnCalcAll = document.getElementById('qbCalcBoardAll');
    const btnCalcTotal = document.getElementById('qbCalcBoardTotalLoad');
    const btnCalcDemandLoad = document.getElementById('qbCalcBoardDemandLoad');
    const btnCalcDemand = document.getElementById('qbCalcBoardDemandFactor');
    const btnCalcPhase = document.getElementById('qbCalcBoardPhaseCurrents');
    if (btnAdd) btnAdd.onclick = addCircuitRowToVistaBoardTable;
    if (btnRem) btnRem.onclick = removeCircuitRowFromVistaBoardTable;
    if (necBtn && necMenu) {
      necBtn.onclick = ev => {
        ev.stopPropagation();
        hideNecTypeHoverTooltip();
        const willOpen = !necMenu.classList.contains('open');
        necMenu.classList.toggle('open', willOpen);
        necBtn.classList.toggle('open', willOpen);
      };
      necBtn.onmouseenter = () => {
        if (!necMenu.classList.contains('open') && curNecTypeId !== null) {
          scheduleNecTypeHoverTooltip(necBtn, curNecTypeId, 1000);
        }
      };
      necBtn.onmouseleave = hideNecTypeHoverTooltip;
      necBtn.onmousedown = hideNecTypeHoverTooltip;
      necMenu.onmouseleave = hideNecTypeHoverTooltip;
      necMenu.onscroll = hideNecTypeHoverTooltip;
      necMenu.querySelectorAll('.nec-type-option').forEach(optEl => {
        const optId = parseInt(optEl.dataset.necId, 10);
        optEl.onmouseenter = () => scheduleNecTypeHoverTooltip(optEl, optId, 1000);
        optEl.onmouseleave = hideNecTypeHoverTooltip;
        optEl.onmousedown = ev => {
          ev.stopPropagation();
          hideNecTypeHoverTooltip();
        };
        optEl.onclick = ev => {
          ev.stopPropagation();
          closeNecTypeDropdownMenu();
          setSelectedBoardRowNecCircuitType(optId, activeInfo.groupId);
        };
      });
    }
    if (btnCalcAll) btnCalcAll.onclick = () => calculateBoardTableAll(activeInfo.groupId);
    if (btnCalcTotal) btnCalcTotal.onclick = () => calculateBoardTableTotalLoad(activeInfo.groupId);
    if (btnCalcDemandLoad) btnCalcDemandLoad.onclick = () => calculateBoardTableDemandLoad(activeInfo.groupId);
    if (btnCalcDemand) btnCalcDemand.onclick = () => calculateBoardTableDemandFactor(activeInfo.groupId);
    if (btnCalcPhase) btnCalcPhase.onclick = () => calculateBoardTablePhaseCurrents(activeInfo.groupId);
    bindQuickBarSizeEvents(activeInfo.groupId);
  } else if (activeInfo.kind === 'symbols') {
    const s = Math.max(MIN_VISTA_TABLE_SCALE, activeInfo.scale || 1.0);
    const hdrText = (activeInfo.descHeaderCell && activeInfo.descHeaderCell.text) || 'DESCRIPCIÓN DE ELEMENTO';
    const minDescW = getVistaSymbolsMinDescWidth(s, hdrText);
    const maxDescW = getVistaSymbolsMaxDescWidth(s, activeInfo.col1W);
    const curDescW = Math.round(activeInfo.col2W * 10) / 10;
    bar.innerHTML = `
      <span style="color:#00ff88; font-weight:700;">${msIcon('category')} Simbología${rowBadge}:</span>
      <button type="button" class="btn-accent" id="qbAddSym">${msIcon('add', 'ms-sm')} Agregar Símbolo</button>
      <button type="button" class="btn-danger" id="qbRemoveSym">${msIcon('remove', 'ms-sm')} Quitar Símbolo</button>
      ${buildQuickBarSizeControlsHtml(curSizeVal)}
      <span style="display:inline-flex; align-items:center; gap:4px; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:2px 6px;">
        <button type="button" id="qbSymbolsWidthDown" title="Reducir ancho Descripción (-20 mm)" style="padding:2px 6px;">${msIcon('chevron_left', 'ms-sm')}</button>
        <span style="font-size:11px; color:var(--text-muted);">Ancho Desc. (mm):</span>
        <input type="number" id="qbSymbolsWidthInput" min="${Number(minDescW.toFixed(1))}" max="${Math.round(maxDescW)}" step="10" value="${curDescW}" style="width:62px; padding:2px 4px; font-size:11px; background:var(--bg-input); color:var(--text-strong); border:1px solid var(--border-input); border-radius:4px; text-align:center;" />
        <button type="button" id="qbSymbolsWidthUp" title="Aumentar ancho Descripción (+20 mm)" style="padding:2px 6px;">${msIcon('chevron_right', 'ms-sm')}</button>
        <span style="font-size:10px; color:var(--text-muted);">(${Math.round(minDescW)}–${Math.round(maxDescW)})</span>
      </span>
    `;
    bar.style.display = 'flex';
    const bAddS = document.getElementById('qbAddSym');
    const bRemS = document.getElementById('qbRemoveSym');
    if (bAddS) bAddS.onclick = addSymbolRowToVistaTable;
    if (bRemS) bRemS.onclick = removeSymbolRowFromVistaTable;
    bindQuickBarSizeEvents(activeInfo.groupId);
    const btnSWDown = document.getElementById('qbSymbolsWidthDown');
    const btnSWUp = document.getElementById('qbSymbolsWidthUp');
    const swInp = document.getElementById('qbSymbolsWidthInput');
    if (btnSWDown) btnSWDown.onclick = () => resizePlacedVistaSymbolsDescWidth(activeInfo.groupId, -1);
    if (btnSWUp) btnSWUp.onclick = () => resizePlacedVistaSymbolsDescWidth(activeInfo.groupId, 1);
    if (swInp) {
      swInp.onchange = () => {
        const val = parseFloat(swInp.value);
        if (Number.isFinite(val)) {
          resizePlacedVistaSymbolsDescWidth(activeInfo.groupId, { targetWidth: val });
        } else {
          updateVistaTableQuickBarUI();
        }
      };
      swInp.onkeydown = ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          swInp.onchange();
        }
      };
    }
  } else if (activeInfo.kind === 'notes') {
    const s = Math.max(MIN_VISTA_TABLE_SCALE, activeInfo.scale || 1.0);
    const minW = getVistaNotesMinWidth(s, activeInfo.titleCell ? activeInfo.titleCell.text : 'NOTAS ELÉCTRICAS GENERALES');
    const maxW = getVistaNotesMaxWidth(s);
    const curW = Math.round(activeInfo.totalW * 10) / 10;
    bar.innerHTML = `
      <span style="color:#facc15; font-weight:700;">${msIcon('edit_note')} Notas Eléctricas${rowBadge}:</span>
      <button type="button" class="btn-accent" id="qbAddNote">${msIcon('add', 'ms-sm')} Agregar Nota</button>
      <button type="button" class="btn-danger" id="qbRemoveNote">${msIcon('remove', 'ms-sm')} Quitar Nota</button>
      ${buildQuickBarSizeControlsHtml(curSizeVal)}
      <span style="display:inline-flex; align-items:center; gap:4px; background:var(--bg-dark); border:1px solid var(--border-input); border-radius:5px; padding:2px 6px;">
        <button type="button" id="qbNotesWidthDown" title="Reducir ancho (-20 mm, mín. título)" style="padding:2px 6px;">${msIcon('chevron_left', 'ms-sm')}</button>
        <span style="font-size:11px; color:var(--text-muted);">Ancho (mm):</span>
        <input type="number" id="qbNotesWidthInput" min="${Number(minW.toFixed(1))}" max="${Math.round(maxW)}" step="10" value="${curW}" style="width:62px; padding:2px 4px; font-size:11px; background:var(--bg-input); color:var(--text-strong); border:1px solid var(--border-input); border-radius:4px; text-align:center;" />
        <button type="button" id="qbNotesWidthUp" title="Aumentar ancho (+20 mm)" style="padding:2px 6px;">${msIcon('chevron_right', 'ms-sm')}</button>
        <span style="font-size:10px; color:var(--text-muted);">(${Math.round(minW)}–${Math.round(maxW)})</span>
      </span>
    `;
    bar.style.display = 'flex';
    const btnAddN = document.getElementById('qbAddNote');
    const btnRemN = document.getElementById('qbRemoveNote');
    if (btnAddN) btnAddN.onclick = addNoteRowToVistaNotesTable;
    if (btnRemN) btnRemN.onclick = removeNoteRowFromVistaNotesTable;
    bindQuickBarSizeEvents(activeInfo.groupId);
    const btnWDown = document.getElementById('qbNotesWidthDown');
    const btnWUp = document.getElementById('qbNotesWidthUp');
    const wInp = document.getElementById('qbNotesWidthInput');
    if (btnWDown) btnWDown.onclick = () => resizePlacedVistaNotesTableWidth(activeInfo.groupId, -1);
    if (btnWUp) btnWUp.onclick = () => resizePlacedVistaNotesTableWidth(activeInfo.groupId, 1);
    if (wInp) {
      wInp.onchange = () => {
        const val = parseFloat(wInp.value);
        if (Number.isFinite(val)) {
          resizePlacedVistaNotesTableWidth(activeInfo.groupId, { targetWidth: val });
        } else {
          updateVistaTableQuickBarUI();
        }
      };
      wInp.onkeydown = ev => {
        if (ev.key === 'Enter') {
          ev.preventDefault();
          wInp.onchange();
        }
      };
    }
  } else if (activeInfo.kind === 'summary') {
    const boardCount = Math.max(1, activeInfo.boardCount || 1);
    const tabLabel = boardCount >= 2 ? `${boardCount} Tableros + Total` : `1 Tablero`;
    bar.innerHTML = `
      <span style="color:#c084fc; font-weight:700;">${msIcon('table_chart')} Tabla Resumen (${tabLabel}):</span>
      <button type="button" class="btn-accent" id="qbAddSummaryBoard" title="Agregar columna de tablero y mostrar columna Total">${msIcon('add', 'ms-sm')} Agregar Tablero</button>
      <button type="button" class="btn-danger" id="qbRemoveSummaryBoard" title="Quitar último tablero">${msIcon('remove', 'ms-sm')} Quitar Tablero</button>
      <span style="width:1px; height:18px; background:var(--border-input); margin:0 2px;"></span>
      <span style="color:var(--text-muted); font-size:11px; font-weight:600;">${msIcon('calculate', 'ms-sm')} Cálculos:</span>
      <button type="button" class="btn-accent" id="qbCalcSummaryAll" title="Calcular y rellenar kVA, Factor de Demanda, Factor de Potencia y Caída de Voltaje de Acometida desde cada Tabla de Tablero">Todo</button>
      ${buildQuickBarSizeControlsHtml(curSizeVal)}
    `;
    bar.style.display = 'flex';
    const btnAddB = document.getElementById('qbAddSummaryBoard');
    const btnRemB = document.getElementById('qbRemoveSummaryBoard');
    const btnCalcAll = document.getElementById('qbCalcSummaryAll');
    if (btnAddB) btnAddB.onclick = addTableroToVistaSummaryTable;
    if (btnRemB) {
      btnRemB.style.opacity = boardCount <= 1 ? '0.5' : '1';
      btnRemB.onclick = removeTableroFromVistaSummaryTable;
    }
    if (btnCalcAll) btnCalcAll.onclick = () => calculateVistaSummaryTableAll(activeInfo.groupId);
    bindQuickBarSizeEvents(activeInfo.groupId);
  } else if (activeInfo.kind === 'cajetin') {
    bar.innerHTML = `
      <span style="color:#38bdf8; font-weight:700;">${msIcon('branding_watermark')} Cajetín de Lámina:</span>
      <button type="button" class="btn-accent" id="qbFitCajetin">${msIcon('fit_screen', 'ms-sm')} Reajustar al Papel</button>
      <button type="button" id="qbTodayCajetin">${msIcon('today', 'ms-sm')} Fecha Hoy</button>
      <button type="button" class="btn-danger" id="qbRemoveCajetin">${msIcon('delete', 'ms-sm')} Quitar Cajetín</button>
    `;
    bar.style.display = 'flex';
    const bFit = document.getElementById('qbFitCajetin');
    const bTod = document.getElementById('qbTodayCajetin');
    const bRemC = document.getElementById('qbRemoveCajetin');
    if (bFit) bFit.onclick = () => {
      readVistaCajetinFromInputs();
      upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: true });
    };
    if (bTod) bTod.onclick = setVistaCajetinDateToday;
    if (bRemC) bRemC.onclick = () => {
      removeVistaCajetinFromSheet({ pushToHistory: true, showToastMsg: true });
    };
  }
}

const DEFAULT_VISTA_NOTES_TEXTS = [
  '1. NORMATIVA APLICABLE: Toda la instalación eléctrica se ejecutará en estricto cumplimiento del Código Eléctrico de Costa Rica (RTCR 415:2014 / NFPA 70 NEC vigentes), las regulaciones del CFIA y las normas técnicas para acometidas en baja tensión del Instituto Costarricense de Electricidad (ICE).',
  '2. CANALIZACIONES: Las tuberías en el interior de la edificación irán ocultas en losas, pisos, paredes y cielorrasos en tubería de PVC rígido tipo cédula 40 (o conduit de PVC no metálico según Art. 352 del NEC). Toda canalización expuesta o a la intemperie se instalará en tubería metálica EMT con accesorios y acoples herméticos a la lluvia (raintight).',
  '3. SOPORTERÍA Y SUJECIÓN: Las tuberías se fijarán mediante gazas de acero galvanizado con tornillos conforme al Art. 358 del NEC. No se admitirán fijaciones provisionales o amarradas con alambre negro ni soportes compartidos indebidos.',
  '4. CAJAS DE SALIDA Y REGISTRO: Todas las cajas para interruptores, tomacorrientes y pasos serán metálicas de acero galvanizado para uso pesado certificadas (UL Listed). Ver detalles de estos elementos en este plano.',
  '5. CÓDIGO DE COLORES PARA CONDUCTORES: Fases (Líneas vivas): Negro y Rojo. Neutro: Blanco. Puesta a tierra de equipos (EGC): Verde. Retornos de control a luminarias: Azul.',
  '6. ALTURAS DE MONTAJE (SOBRE NIVEL DE PISO TERMINADO - S.N.P.T.): Tomacorrientes generales: 0.40m al centro de la placa. Tomacorrientes sobre muebles de cocina: 1.10m al centro de la placa. Interruptores de iluminación (apagadores): 1.20m al centro de la placa. Centro de Carga Interior (TA): 1.90m al centro del gabinete. Interruptor Principal Exterior: 1.70m al centro del gabinete. Medidor de Energía kWh: Entre 1.75 m y 2.00 m al centro de la base del medidor (1.80 m recomendado).',
  '7. SISTEMA DE PUESTA A TIERRA: El electrodo consistirá en una varilla de acero recubierta de cobre (Copperweld) de 19 mm diametro (3/4") 3.00 m de longitud mínima. La conexión del conductor de puesta a tierra a la varilla se realizará con doble conector de compresión o grapa tipo gaza de bronce/cobre para enterramiento directo. Se instalará dentro de una caja de registro de concreto de 30 cm x 30cm con fondo abierto y lecho de grava drenante, provista de tapa para inspección. La resistencia total de sistema de puesta a tierra no deberá exceder de 25 Omhs.'
];

function buildVistaNotesTableEntities(originX, originY, scale = 1.0, assignGroupId = null, customWidthMm = null, customRowsData = null) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const layer = (customRowsData && customRowsData.layer) || state.activeLayer || 'MUROS';
  const font = 'Arial';
  const titleFontH = roundCoord(4.8 * s);
  const noteFontH = roundCoord(2.75 * s);
  const padX = roundCoord(1.8 * s);
  const titleTextRaw = (customRowsData && typeof customRowsData.titleText === 'string')
    ? customRowsData.titleText
    : 'NOTAS ELÉCTRICAS GENERALES';

  const minW = getVistaNotesMinWidth(s, titleTextRaw);
  const maxW = getVistaNotesMaxWidth(s);
  const desiredW = (typeof customWidthMm === 'number' && Number.isFinite(customWidthMm) && customWidthMm > 0)
    ? customWidthMm
    : roundCoord(DEFAULT_VISTA_NOTES_BASE_W * s);
  const totalW = roundCoord(Math.max(minW, Math.min(maxW, desiredW)));
  const usableW = Math.max(10 * s, (totalW - 2 * padX) * 0.94);

  const out = [];
  const notesList = (customRowsData && Array.isArray(customRowsData.notes))
    ? customRowsData.notes
    : DEFAULT_VISTA_NOTES_TEXTS;

  const buildRowSpec = (rawTxt, fH, align, isTitle, keepId = null) => {
    const cleanRaw = String(rawTxt !== undefined && rawTxt !== null ? rawTxt : '');
    const wrapLimit = isTitle ? (totalW - 2 * padX) * 0.98 : usableW;
    const lines = wrapTextToWidth(cleanRaw, font, fH, wrapLimit, undefined);
    const lineCnt = Math.max(1, lines.length);
    const blockH = lineCnt * fH + Math.max(0, lineCnt - 1) * (fH * 0.28);
    const vPad = isTitle ? 2.6 * s : 1.9 * s;
    const rowH = roundCoord(blockH + vPad);
    return {
      h: rowH,
      align,
      fontH: fH,
      rawText: cleanRaw,
      wrappedText: lines.join('\n'),
      isTitle,
      keepId
    };
  };

  const notesRows = [
    buildRowSpec(titleTextRaw, titleFontH, 'center', true, customRowsData ? customRowsData.titleId : null),
    ...notesList.map((txt, idx) => buildRowSpec(
      txt,
      noteFontH,
      'left',
      false,
      customRowsData && customRowsData.noteCellIds ? customRowsData.noteCellIds[idx] : null
    ))
  ];

  let curY = originY;
  out.push({
    id: uid(), type: 'line',
    x1: roundCoord(originX), y1: roundCoord(curY),
    x2: roundCoord(originX + totalW), y2: roundCoord(curY),
    layer, groupId: assignGroupId
  });

  for (const nr of notesRows) {
    const nextY = roundCoord(curY - nr.h);
    out.push({
      id: uid(), type: 'line',
      x1: roundCoord(originX), y1: nextY,
      x2: roundCoord(originX + totalW), y2: nextY,
      layer, groupId: assignGroupId
    });
    const extraMeta = nr.isTitle
      ? { isNotesTableTitle: true, noteRawText: nr.rawText }
      : { isNotesTableCell: true, noteRawText: nr.rawText };
    const cellEnt = makeTableCellEntity({
      x: originX,
      y: nextY,
      w: totalW,
      h: nr.h,
      text: nr.wrappedText,
      font,
      fontH: nr.fontH,
      align: nr.align,
      padX,
      bold: nr.isTitle ? true : undefined,
      layer,
      groupId: assignGroupId,
      extra: extraMeta
    });
    if (nr.keepId) cellEnt.id = nr.keepId;
    out.push(cellEnt);
    curY = nextY;
  }

  out.push(
    { id: uid(), type: 'line', x1: roundCoord(originX), y1: roundCoord(originY), x2: roundCoord(originX), y2: roundCoord(curY), layer, groupId: assignGroupId },
    { id: uid(), type: 'line', x1: roundCoord(originX + totalW), y1: roundCoord(originY), x2: roundCoord(originX + totalW), y2: roundCoord(curY), layer, groupId: assignGroupId }
  );

  return out;
}

const VISTA_SYMBOL_PRESETS = [
  {
    kind: 'medidor', baseH: 10.8, symText: 'M\nkWh',
    desc: 'BASE Y MEDIDOR DE ENERGÍA ACTIVA (kWh), CLASE 200, 120/240 V, MONOFÁSICO, 3 HILOS, 4 MORDAZAS, NEMA 3R. INSTALADO A UNA ALTURA DE 1.80 m S.N.P.T. (AL CENTRO, RANGO PERMITIDO 1.60 m A 2.00 m)'
  },
  {
    kind: 'tablero', baseH: 9.0, symText: '',
    desc: 'CENTRO DE CARGA (TABLERO DE DISTRIBUCIÓN), EMPOTRADO, NEMA 1, 12 ESPACIOS, MONOFÁSICO 120/240 V, BARRAS DE 100 A. INSTALADO A 1.70 m S.N.P.T. (AL BORDE SUPERIOR DEL GABINETE)'
  },
  {
    kind: 'tierra', baseH: 9.2, symText: '',
    desc: 'SISTEMA DE PUESTA A TIERRA (R <= 25 Ohm), CON ELECTRODO VARILLA COPPERWELD DE 19 mm Ø (3/4") X 3.00 m Y CONECTOR DE BRONCE/COBRE EN CAJA DE REGISTRO. *INCLUYE PUENTE DE UNIÓN PRINCIPAL (N-T).'
  },
  {
    kind: 'breaker', baseH: 9.0, symText: '',
    desc: 'INTERRUPTOR PRINCIPAL TERMOMAGNÉTICO, 2 POLOS, 100 A, 240 V, 10 kAIC MÍNIMO, EN GABINETE PARA INTEMPERIE NEMA 3R. INSTALADO ADYACENTE AL MEDIDOR ENTRE 1.70 m Y 1.90 m S.N.P.T.'
  },
  {
    kind: 'spd', baseH: 8.2, symText: 'S1',
    desc: 'DISPOSITIVO SUPRESOR DE SOBRETENSIONES TRANSITORIAS (SPD) TIPO 1, 120/240 V, MONOFÁSICO, In >= 10 kA, INSTALADO JUNTO AL INTERRUPTOR PRINCIPAL.'
  },
  {
    kind: 'corte', baseH: 6.4, symText: '//',
    desc: 'INTERRUPCIÓN DE TRAZO. CONTINUIDAD DE CANALIZACIÓN HACIA EL INTERIOR DE LA VIVIENDA.'
  },
  {
    kind: 'luz', baseH: 11.6, symText: '',
    desc: 'SALIDA DE ILUMINACIÓN EN CIELORRASO / LOSA, 100W, 120 V.'
  },
  {
    kind: 'toma', baseH: 9.0, symText: '',
    desc: 'TOMACORRIENTE DOBLE CON PUESTA A TIERRA (POLARIZADO), 15 A / 20 A, 120 V, NEMA 5-15R, RESISTENTE A LA MANIPULACIÓN (TAMPER-RESISTANT / TR), ALTURA: h = 0.40 m S.N.P.T.'
  },
  {
    kind: 'gfci', baseH: 9.0, symText: '',
    desc: 'TOMACORRIENTE DOBLE CON PROTECCIÓN DE FALLA A TIERRA (GFCI), 20 A, 120 V, ALTURA: h = 1.10 m S.N.P.T.'
  },
  {
    kind: 'apagador1', baseH: 6.4, symText: '$',
    desc: 'INTERRUPTOR UNIPOLAR SENCILLO (APAGADOR), 15 A, 120 V, ALTURA: h = 1.20 m S.N.P.T.'
  },
  {
    kind: 'apagador2', baseH: 6.4, symText: '$2',
    desc: 'INTERRUPTOR UNIPOLAR DOBLE (DOS UNIDADES EN UNA PLACA), 15 A / 20 A, 120 V, ALTURA: h = 1.20 m S.N.P.T.'
  },
  {
    kind: 'cocina', baseH: 9.6, symText: '',
    desc: 'SALIDA ESPECIAL PARA COCINA ELÉCTRICA (ESTUFA / HORNO), RECEPTÁCULO NEMA 14-50R, 50 A, 240 V, 3 HILOS CON TIERRA, ALTURA: h = 0.60 m S.N.P.T.'
  },
  {
    kind: 'mufa', baseH: 8.6, symText: '',
    desc: 'CONDULETA DE ENTRADA DE ACOMETIDA (MUFA) Ø 32 mm (1 1/4") . *CON ACCESORIOS HERMÉTICOS A LA LLUVIA (RAINTIGHT)'
  }
];

const VISTA_SYMBOL_BLOCK_STD_SIZE = 9.0;

function buildSymbolGraphicPrimitives(kind, symCX, midY, scale = 1.0, layer = 'MUROS', parentGroupId = null, symTextOverride = null, maxSymW = null, maxSymH = null) {
  const s = Math.max(0.05, scale || 1.0);
  const out = [];
  const addSymLine = (x1, y1, x2, y2) => {
    out.push({
      id: uid(), type: 'line',
      x1: roundCoord(x1), y1: roundCoord(y1),
      x2: roundCoord(x2), y2: roundCoord(y2),
      layer, parentTableGroupId: parentGroupId, isSymbolGraphic: true
    });
  };
  const addSymCircle = (cx, cy, r) => {
    out.push({
      id: uid(), type: 'circle',
      cx: roundCoord(cx), cy: roundCoord(cy), r: roundCoord(r),
      layer, parentTableGroupId: parentGroupId, isSymbolGraphic: true
    });
  };
  const addSymPolyFill = (pts) => {
    out.push({
      id: uid(), type: 'fill', shape: 'polygon',
      points: pts.map(p => ({ x: roundCoord(p.x), y: roundCoord(p.y) })),
      layer, parentTableGroupId: parentGroupId, isSymbolGraphic: true
    });
  };
  const addSymText = (txt, cy, fontH) => {
    if (!txt) return;
    const h = roundCoord(fontH || 2.6 * s);
    const tw = measureWorldTextWidth(txt, 'Arial', h);
    out.push({
      id: uid(), type: 'text',
      x: roundCoord(symCX - tw * 0.5),
      y: roundCoord(cy - h * 0.36),
      alignCenterOnX: roundCoord(symCX),
      text: txt, font: 'Arial', height: h, rotation: 0,
      layer, parentTableGroupId: parentGroupId, isSymbolGraphic: true
    });
  };

  // Si el usuario eligió un bloque de su biblioteca o de Bloques de Vista (ej: 'block:b_123')
  if (typeof kind === 'string' && kind.startsWith('block:')) {
    const blkId = kind.slice(6);
    const blk = findBlockDefById(blkId);
    if (blk) {
      const dummyRef = { blockId: blk.id, x: 0, y: 0, rotation: 0, scaleX: 1, scaleY: 1 };
      const bLines = transformBlockLines(dummyRef);
      const bCircles = transformBlockCircles(dummyRef);
      const bFills = transformBlockFills(dummyRef);
      const bTexts = transformBlockTexts(dummyRef);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      bLines.forEach(l => {
        minX = Math.min(minX, l.x1, l.x2); minY = Math.min(minY, l.y1, l.y2);
        maxX = Math.max(maxX, l.x1, l.x2); maxY = Math.max(maxY, l.y1, l.y2);
      });
      bCircles.forEach(c => {
        minX = Math.min(minX, c.cx - c.r); minY = Math.min(minY, c.cy - c.r);
        maxX = Math.max(maxX, c.cx + c.r); maxY = Math.max(maxY, c.cy + c.r);
      });
      bFills.forEach(f => {
        if (f.shape === 'circle') {
          minX = Math.min(minX, f.cx - f.r); minY = Math.min(minY, f.cy - f.r);
          maxX = Math.max(maxX, f.cx + f.r); maxY = Math.max(maxY, f.cy + f.r);
        } else if (f.points) {
          f.points.forEach(p => {
            minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
            maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
          });
        }
      });
      bTexts.forEach(t => {
        const tb = getTextEntityBox(t);
        if (tb) {
          minX = Math.min(minX, tb.minX); minY = Math.min(minY, tb.minY);
          maxX = Math.max(maxX, tb.maxX); maxY = Math.max(maxY, tb.maxY);
        }
      });
      if (isFinite(minX)) {
        const bw = Math.max(0.01, maxX - minX);
        const bh = Math.max(0.01, maxY - minY);
        const targetW = (typeof maxSymW === 'number' && maxSymW > 0) ? maxSymW : (VISTA_SYMBOL_BLOCK_STD_SIZE * s);
        const targetH = (typeof maxSymH === 'number' && maxSymH > 0) ? maxSymH : (VISTA_SYMBOL_BLOCK_STD_SIZE * s);
        const fitS = Math.min(targetW / bw, targetH / bh);
        const bcx = (minX + maxX) * 0.5;
        const bcy = (minY + maxY) * 0.5;
        bFills.forEach(f => {
          if (f.shape === 'circle') {
            out.push({
              id: uid(), type: 'fill', shape: 'circle',
              cx: roundCoord(symCX + (f.cx - bcx) * fitS),
              cy: roundCoord(midY + (f.cy - bcy) * fitS),
              r: roundCoord(f.r * fitS),
              layer: f.layer || layer, parentTableGroupId: parentGroupId, isSymbolGraphic: true
            });
          } else if (f.points) {
            addSymPolyFill(f.points.map(p => ({
              x: symCX + (p.x - bcx) * fitS,
              y: midY + (p.y - bcy) * fitS
            })));
          }
        });
        bLines.forEach(l => {
          addSymLine(
            symCX + (l.x1 - bcx) * fitS,
            midY + (l.y1 - bcy) * fitS,
            symCX + (l.x2 - bcx) * fitS,
            midY + (l.y2 - bcy) * fitS
          );
        });
        bCircles.forEach(c => {
          addSymCircle(
            symCX + (c.cx - bcx) * fitS,
            midY + (c.cy - bcy) * fitS,
            c.r * fitS
          );
        });
        bTexts.forEach(t => {
          out.push({
            id: uid(), type: 'text',
            x: roundCoord(symCX + (t.x - bcx) * fitS),
            y: roundCoord(midY + (t.y - bcy) * fitS),
            text: t.text, font: t.font || 'Arial',
            height: roundCoord(Math.max(1.2 * s, (t.height || 0.12) * fitS)),
            rotation: t.rotation || 0,
            layer: t.layer || layer, parentTableGroupId: parentGroupId, isSymbolGraphic: true
          });
        });
      }
    }
    return out;
  }

  if (kind === 'medidor') {
    addSymCircle(symCX, midY, 4.5 * s);
    addSymText('M', midY + 1.25 * s, 2.4 * s);
    addSymText('kWh', midY - 1.75 * s, 1.75 * s);
  } else if (kind === 'tablero') {
    const rw = 11.2 * s, rh = 6.2 * s;
    const xL = symCX - rw * 0.5, xR = symCX + rw * 0.5;
    const yB = midY - rh * 0.5, yT = midY + rh * 0.5;
    addSymLine(xL, yB, xR, yB);
    addSymLine(xR, yB, xR, yT);
    addSymLine(xR, yT, xL, yT);
    addSymLine(xL, yT, xL, yB);
    addSymLine(xL, yB, xR, yT);
    addSymPolyFill([{ x: xL, y: yB }, { x: xL, y: yT }, { x: xR, y: yT }]);
  } else if (kind === 'tierra') {
    addSymLine(symCX, midY + 3.2 * s, symCX, midY + 1.0 * s);
    addSymLine(symCX - 4.2 * s, midY + 1.0 * s, symCX + 4.2 * s, midY + 1.0 * s);
    addSymLine(symCX - 3.0 * s, midY - 0.3 * s, symCX + 3.0 * s, midY - 0.3 * s);
    addSymLine(symCX - 1.8 * s, midY - 1.6 * s, symCX + 1.8 * s, midY - 1.6 * s);
    addSymLine(symCX - 0.8 * s, midY - 2.9 * s, symCX + 0.8 * s, midY - 2.9 * s);
  } else if (kind === 'breaker') {
    const rw = 11.2 * s, rh = 6.2 * s;
    const xL = symCX - rw * 0.5, xR = symCX + rw * 0.5;
    const yB = midY - rh * 0.5, yT = midY + rh * 0.5;
    addSymLine(xL, yB, xR, yB);
    addSymLine(xR, yB, xR, yT);
    addSymLine(xR, yT, xL, yT);
    addSymLine(xL, yT, xL, yB);
    addSymLine(xL, yB, xR, yT);
    addSymLine(xR, yT - 1.1 * s, xR + 2.0 * s, yT - 1.1 * s);
    addSymLine(xR + 2.0 * s, yT - 1.1 * s, xR + 2.0 * s, yT - 2.9 * s);
  } else if (kind === 'spd') {
    const rw = 8.4 * s, rh = 6.0 * s;
    const xL = symCX - rw * 0.5, xR = symCX + rw * 0.5;
    const yB = midY - rh * 0.5, yT = midY + rh * 0.5;
    addSymLine(xL, yB, xR, yB);
    addSymLine(xR, yB, xR, yT);
    addSymLine(xR, yT, xL, yT);
    addSymLine(xL, yT, xL, yB);
    addSymText(symTextOverride || 'S1', midY, 2.6 * s);
  } else if (kind === 'corte') {
    addSymText(symTextOverride || '//', midY, 2.8 * s);
  } else if (kind === 'luz') {
    const r = 3.4 * s;
    addSymCircle(symCX, midY, r);
    addSymLine(symCX - r - 1.4 * s, midY, symCX - r, midY);
    addSymLine(symCX + r, midY, symCX + r + 1.4 * s, midY);
    addSymLine(symCX, midY - r - 1.4 * s, symCX, midY - r);
    addSymLine(symCX, midY + r, symCX, midY + r + 1.4 * s);
  } else if (kind === 'toma') {
    const r = 3.4 * s;
    addSymCircle(symCX + 1.2 * s, midY, r);
    addSymLine(symCX - 4.8 * s, midY + 1.2 * s, symCX + 4.8 * s, midY + 1.2 * s);
    addSymLine(symCX - 4.8 * s, midY - 1.2 * s, symCX + 4.8 * s, midY - 1.2 * s);
    addSymLine(symCX - 4.8 * s, midY - 2.6 * s, symCX - 4.8 * s, midY + 2.6 * s);
  } else if (kind === 'gfci') {
    const r = 3.4 * s;
    addSymCircle(symCX + 1.2 * s, midY, r);
    addSymLine(symCX - 4.8 * s, midY + 0.9 * s, symCX + 4.8 * s, midY + 0.9 * s);
    addSymLine(symCX - 4.8 * s, midY - 0.9 * s, symCX + 4.8 * s, midY - 0.9 * s);
    addSymLine(symCX - 4.8 * s, midY - 2.6 * s, symCX - 4.8 * s, midY + 2.6 * s);
    addSymPolyFill([
      { x: symCX - 2.2 * s, y: midY - 0.9 * s },
      { x: symCX + 4.6 * s, y: midY - 0.9 * s },
      { x: symCX + 4.6 * s, y: midY + 0.9 * s },
      { x: symCX - 2.2 * s, y: midY + 0.9 * s }
    ]);
  } else if (kind === 'apagador1') {
    addSymText(symTextOverride || '$', midY, 3.0 * s);
  } else if (kind === 'apagador2') {
    addSymText(symTextOverride || '$2', midY, 2.85 * s);
  } else if (kind === 'cocina') {
    const r = 3.6 * s;
    addSymCircle(symCX, midY, r);
    const p1 = { x: symCX + r, y: midY };
    const p2 = { x: symCX - r * 0.5, y: midY + r * 0.866 };
    const p3 = { x: symCX - r * 0.5, y: midY - r * 0.866 };
    addSymLine(p1.x, p1.y, p2.x, p2.y);
    addSymLine(p2.x, p2.y, p3.x, p3.y);
    addSymLine(p3.x, p3.y, p1.x, p1.y);
    addSymPolyFill([p1, p2, p3]);
  } else if (kind === 'mufa') {
    const p1 = { x: symCX - 2.8 * s, y: midY };
    const p2 = { x: symCX + 2.2 * s, y: midY + 3.2 * s };
    const p3 = { x: symCX + 2.2 * s, y: midY - 3.2 * s };
    addSymLine(p1.x, p1.y, p2.x, p2.y);
    addSymLine(p2.x, p2.y, p3.x, p3.y);
    addSymLine(p3.x, p3.y, p1.x, p1.y);
  } else if (symTextOverride) {
    addSymText(symTextOverride, midY, 2.6 * s);
  }
  return out;
}

// 4) TABLA DE SIMBOLOGÍA ELÉCTRICA (en mm; ajuste automático al ancho de Descripción y altura compacta)
function buildVistaSymbolsTableEntities(originX, originY, scale = 1.0, assignGroupId = null, customDescWidthMm = null) {
  const s = Math.max(MIN_VISTA_TABLE_SCALE, scale || 1.0);
  const col1W = roundCoord(VISTA_SYMBOLS_COL1_BASE_W * s);
  const minDescW = getVistaSymbolsMinDescWidth(s);
  const maxDescW = getVistaSymbolsMaxDescWidth(s, col1W);
  const desiredDescW = (typeof customDescWidthMm === 'number' && Number.isFinite(customDescWidthMm) && customDescWidthMm > 0)
    ? customDescWidthMm
    : roundCoord(DEFAULT_VISTA_SYMBOLS_DESC_BASE_W * s);
  const col2W = roundCoord(Math.max(minDescW, Math.min(maxDescW, desiredDescW)));
  const totalW = roundCoord(col1W + col2W);
  const divX = roundCoord(originX + col1W);
  const symCX = roundCoord(originX + col1W * 0.5);
  const layer = state.activeLayer || 'MUROS';
  const font = 'Arial';
  const titleFontH = roundCoord(4.2 * s);
  const hdrFontH = roundCoord(3.0 * s);
  const descFontH = roundCoord(2.85 * s);
  const padX = roundCoord(1.8 * s);
  const usableDescW = Math.max(10 * s, (col2W - 2 * padX) * 0.94);
  const out = [];

  const addLine = (x1, y1, x2, y2) => {
    out.push({
      id: uid(), type: 'line',
      x1: roundCoord(x1), y1: roundCoord(y1),
      x2: roundCoord(x2), y2: roundCoord(y2),
      layer, groupId: assignGroupId
    });
  };

  let curY = originY;

  // Fila 0: Título "SIMBOLOGIA" (en negrita)
  const titleH = roundCoord(titleFontH + 2.4 * s);
  const yAfterTitle = roundCoord(curY - titleH);
  addLine(originX, curY, originX + totalW, curY);
  addLine(originX, yAfterTitle, originX + totalW, yAfterTitle);
  out.push(makeTableCellEntity({
    x: originX, y: yAfterTitle, w: totalW, h: titleH,
    text: 'SIMBOLOGIA', font, fontH: titleFontH, align: 'center', padX, bold: true, layer, groupId: assignGroupId,
    extra: { isSymbolsTableTitle: true }
  }));
  curY = yAfterTitle;

  // Fila 1: Encabezados "SIMBOLO" | "DESCRIPCIÓN DE ELEMENTO" (en negrita)
  const hdrH = roundCoord(hdrFontH + 2.2 * s);
  const yAfterHdr = roundCoord(curY - hdrH);
  addLine(originX, yAfterHdr, originX + totalW, yAfterHdr);
  addLine(divX, curY, divX, yAfterHdr);
  out.push(makeTableCellEntity({
    x: originX, y: yAfterHdr, w: col1W, h: hdrH,
    text: 'SIMBOLO', font, fontH: hdrFontH, align: 'center', padX, bold: true, layer, groupId: assignGroupId,
    extra: { isSymbolsTableHdr: true }
  }));
  out.push(makeTableCellEntity({
    x: divX, y: yAfterHdr, w: col2W, h: hdrH,
    text: 'DESCRIPCIÓN DE ELEMENTO', font, fontH: hdrFontH, align: 'center', padX, bold: true, layer, groupId: assignGroupId,
    extra: { isSymbolsTableHdr: true }
  }));
  curY = yAfterHdr;

  for (const sr of VISTA_SYMBOL_PRESETS) {
    const lines = wrapTextToWidth(sr.desc, font, descFontH, usableDescW, undefined);
    const lineCnt = Math.max(1, lines.length);
    const textBlockH = lineCnt * descFontH + Math.max(0, lineCnt - 1) * (descFontH * 0.28);
    const rowH = roundCoord(Math.max(sr.baseH * s, textBlockH + 2.0 * s));
    const nextY = roundCoord(curY - rowH);
    const midY = roundCoord((curY + nextY) * 0.5);
    addLine(originX, nextY, originX + totalW, nextY);
    addLine(divX, curY, divX, nextY);

    // Dibujar los vectores individuales del símbolo en la columna izquierda (editables independientemente)
    const symPrimitives = buildSymbolGraphicPrimitives(sr.kind, symCX, midY, s, layer, assignGroupId, sr.symText);
    for (const sp of symPrimitives) {
      out.push(sp);
    }

    // Casilla de texto para la descripción del elemento en la columna derecha
    out.push(makeTableCellEntity({
      x: divX, y: nextY, w: col2W, h: rowH,
      text: lines.join('\n'), font, fontH: descFontH, align: 'left', padX, layer, groupId: assignGroupId,
      extra: {
        isSymbolsDescCell: true,
        symbolRawDesc: sr.desc,
        symbolGlyphMinH: sr.baseH
      }
    }));

    curY = nextY;
  }

  addLine(originX, originY, originX, curY);
  addLine(originX + totalW, originY, originX + totalW, curY);

  return out;
}

function buildVistaTableEntities(originX, originY, assignGroupId = null) {
  const rows = 5;
  const cols = 4;
  const colW = 45;
  const rowH = 12;
  const title = 'TABLA';
  const layer = state.activeLayer || 'MUROS';
  const totalW = roundCoord(cols * colW);
  const totalH = roundCoord(rows * rowH);
  const out = [];

  // Si tiene título superior, agregar casilla de encabezado principal arriba de originY
  if (title) {
    const titleH = roundCoord(rowH * 1.15);
    const topY = roundCoord(originY + titleH);
    out.push(
      { id: uid(), type: 'line', x1: roundCoord(originX), y1: topY, x2: roundCoord(originX + totalW), y2: topY, layer, groupId: assignGroupId },
      { id: uid(), type: 'line', x1: roundCoord(originX), y1: roundCoord(originY), x2: roundCoord(originX), y2: topY, layer, groupId: assignGroupId },
      { id: uid(), type: 'line', x1: roundCoord(originX + totalW), y1: roundCoord(originY), x2: roundCoord(originX + totalW), y2: topY, layer, groupId: assignGroupId }
    );
    const titleFontH = roundCoord(Math.min(5.2, rowH * 0.42));
    out.push(makeTableCellEntity({
      x: originX, y: originY, w: totalW, h: titleH,
      text: title, font: 'Arial', fontH: titleFontH, align: 'center', layer, groupId: assignGroupId
    }));
  }

  // Líneas horizontales de las filas (de originY hacia abajo)
  for (let r = 0; r <= rows; r++) {
    const y = roundCoord(originY - r * rowH);
    out.push({
      id: uid(),
      type: 'line',
      x1: roundCoord(originX),
      y1: y,
      x2: roundCoord(originX + totalW),
      y2: y,
      layer,
      groupId: assignGroupId
    });
  }

  // Líneas verticales de las columnas
  for (let c = 0; c <= cols; c++) {
    const x = roundCoord(originX + c * colW);
    out.push({
      id: uid(),
      type: 'line',
      x1: x,
      y1: roundCoord(originY),
      x2: x,
      y2: roundCoord(originY - totalH),
      layer,
      groupId: assignGroupId
    });
  }

  // Casillas de texto editables (cellBox) dentro de cada celda
  const cellFontH = roundCoord(Math.min(4.2, rowH * 0.34));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cellText = r === 0 ? `COL ${c + 1}` : `F${r}-C${c + 1}`;
      out.push(makeTableCellEntity({
        x: originX + c * colW,
        y: originY - (r + 1) * rowH,
        w: colW,
        h: rowH,
        text: cellText,
        font: 'Arial',
        fontH: cellFontH,
        align: 'center',
        layer,
        groupId: assignGroupId
      }));
    }
  }
  return out;
}

function expandEntitiesToPureVectors(sourceEntities) {
  const items = [];
  for (const ent of sourceEntities) {
    if (ent.type === 'blockRef') {
      const bLines = transformBlockLines(ent);
      const bCircles = transformBlockCircles(ent);
      const bEllipses = transformBlockEllipses(ent);
      const bFills = transformBlockFills(ent);
      const bTexts = transformBlockTexts(ent);
      bFills.forEach(f => items.push({ type: 'fill', ...JSON.parse(JSON.stringify(f)) }));
      bLines.forEach(l => items.push({ type: 'line', ...JSON.parse(JSON.stringify(l)) }));
      bCircles.forEach(c => items.push({ type: 'circle', ...JSON.parse(JSON.stringify(c)) }));
      bEllipses.forEach(el => items.push({ type: 'ellipse', ...JSON.parse(JSON.stringify(el)) }));
      bTexts.forEach(t => items.push({ type: 'text', ...JSON.parse(JSON.stringify(t)) }));
    } else {
      const copy = JSON.parse(JSON.stringify(ent));
      delete copy.id;
      delete copy.groupId;
      items.push(copy);
    }
  }
  return items;
}

function computeVectorItemsBounds(items) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const it of items) {
    if (it.type === 'line') {
      minX = Math.min(minX, it.x1, it.x2);
      minY = Math.min(minY, it.y1, it.y2);
      maxX = Math.max(maxX, it.x1, it.x2);
      maxY = Math.max(maxY, it.y1, it.y2);
    } else if (it.type === 'arrow') {
      minX = Math.min(minX, it.x1, it.x2);
      minY = Math.min(minY, it.y1, it.y2);
      maxX = Math.max(maxX, it.x1, it.x2);
      maxY = Math.max(maxY, it.y1, it.y2);
      const ag = computeArrowGeometry(it);
      if (ag) {
        for (const p of ag.triangle) {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
      }
    } else if (it.type === 'circle') {
      minX = Math.min(minX, it.cx - it.r);
      minY = Math.min(minY, it.cy - it.r);
      maxX = Math.max(maxX, it.cx + it.r);
      maxY = Math.max(maxY, it.cy + it.r);
    } else if (it.type === 'ellipse') {
      const eb = getEllipseBounds(it);
      minX = Math.min(minX, eb.minX);
      minY = Math.min(minY, eb.minY);
      maxX = Math.max(maxX, eb.maxX);
      maxY = Math.max(maxY, eb.maxY);
    } else if (it.type === 'arc') {
      const ag = computeArcGeometry(it);
      if (ag) {
        minX = Math.min(minX, ag.minX);
        minY = Math.min(minY, ag.minY);
        maxX = Math.max(maxX, ag.maxX);
        maxY = Math.max(maxY, ag.maxY);
      }
    } else if (it.type === 'wiring' && it.points) {
      for (const p of it.points) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
      if (it.arrowTriangle) {
        for (const p of it.arrowTriangle) {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
      }
    } else if (it.type === 'fill') {
      if (it.shape === 'circle') {
        minX = Math.min(minX, it.cx - it.r);
        minY = Math.min(minY, it.cy - it.r);
        maxX = Math.max(maxX, it.cx + it.r);
        maxY = Math.max(maxY, it.cy + it.r);
      } else if (it.points) {
        for (const p of it.points) {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        }
      }
    } else if (it.type === 'text') {
      const tb = getTextEntityBox(it);
      minX = Math.min(minX, tb.minX);
      minY = Math.min(minY, tb.minY);
      maxX = Math.max(maxX, tb.maxX);
      maxY = Math.max(maxY, tb.maxY);
    }
  }
  if (!isFinite(minX)) return null;
  return {
    minX, minY, maxX, maxY,
    cx: roundCoord((minX + maxX) * 0.5),
    cy: roundCoord((minY + maxY) * 0.5),
    width: roundCoord(maxX - minX),
    height: roundCoord(maxY - minY)
  };
}

function copySelectionToVectorClipboard(silent = false) {
  let sourceList = [];
  let sourceMode = state.workspaceMode;
  if (state.selectedIds.size > 0) {
    sourceList = state.entities.filter(e => state.selectedIds.has(e.id));
    sourceMode = state.workspaceMode;
  } else if (state.workspaceMode === 'plano' && state.entities.length > 0) {
    sourceList = state.entities;
    sourceMode = 'plano';
  } else if (state.workspaceMode === 'vista' && state.planoScene.entities && state.planoScene.entities.length > 0) {
    sourceList = state.planoScene.entities;
    sourceMode = 'plano';
  }

  if (sourceList.length === 0) {
    if (!silent) showToast('⚠️ Selecciona o dibuja elementos en Plano primero para copiarlos');
    return false;
  }

  const pureVectors = expandEntitiesToPureVectors(sourceList);
  const bounds = computeVectorItemsBounds(pureVectors);
  if (!bounds || pureVectors.length === 0) return false;

  // Normalizar coordenadas respecto al centro (bounds.cx, bounds.cy)
  for (const it of pureVectors) {
    if (it.type === 'line' || it.type === 'arrow') {
      it.x1 = roundCoord(it.x1 - bounds.cx);
      it.y1 = roundCoord(it.y1 - bounds.cy);
      it.x2 = roundCoord(it.x2 - bounds.cx);
      it.y2 = roundCoord(it.y2 - bounds.cy);
    } else if (it.type === 'circle') {
      it.cx = roundCoord(it.cx - bounds.cx);
      it.cy = roundCoord(it.cy - bounds.cy);
    } else if (it.type === 'ellipse') {
      it.cx = roundCoord(it.cx - bounds.cx);
      it.cy = roundCoord(it.cy - bounds.cy);
    } else if (it.type === 'arc') {
      it.x1 = roundCoord(it.x1 - bounds.cx);
      it.y1 = roundCoord(it.y1 - bounds.cy);
      it.mx = roundCoord(it.mx - bounds.cx);
      it.my = roundCoord(it.my - bounds.cy);
      it.x2 = roundCoord(it.x2 - bounds.cx);
      it.y2 = roundCoord(it.y2 - bounds.cy);
    } else if (it.type === 'wiring' && it.points) {
      it.points = it.points.map(p => ({ x: roundCoord(p.x - bounds.cx), y: roundCoord(p.y - bounds.cy) }));
      if (it.arrowTriangle) {
        it.arrowTriangle = it.arrowTriangle.map(p => ({ x: roundCoord(p.x - bounds.cx), y: roundCoord(p.y - bounds.cy) }));
      }
    } else if (it.type === 'fill') {
      if (it.shape === 'circle') {
        it.cx = roundCoord(it.cx - bounds.cx);
        it.cy = roundCoord(it.cy - bounds.cy);
      } else if (it.points) {
        it.points = it.points.map(p => ({ x: roundCoord(p.x - bounds.cx), y: roundCoord(p.y - bounds.cy) }));
      }
    } else if (it.type === 'text') {
      it.x = roundCoord(it.x - bounds.cx);
      it.y = roundCoord(it.y - bounds.cy);
      if (typeof it.alignCenterOnX === 'number') {
        it.alignCenterOnX = roundCoord(it.alignCenterOnX - bounds.cx);
      }
    }
  }

  state.vectorClipboard = {
    items: pureVectors,
    width: bounds.width,
    height: bounds.height,
    sourceMode
  };
  syncVistaPasteScaleUI('scale');

  if (!silent) {
    showToast(`📋 Dibujo vectorial copiado (${sourceList.length} elem.). En la pestaña "Vista" usa Pegar Dibujo Vectorial.`);
  }
  return true;
}

function ensureVectorClipboardReady(silent = true) {
  if (state.vectorClipboard && state.vectorClipboard.items && state.vectorClipboard.items.length > 0) {
    return true;
  }
  return copySelectionToVectorClipboard(silent);
}

function getVistaPasteSourceMode() {
  return (state.vectorClipboard && state.vectorClipboard.sourceMode === 'vista') ? 'vista' : 'plano';
}

function getVistaPasteScale() {
  const inp = document.getElementById('vistaPasteScaleInput');
  const v = inp ? parseFloat(inp.value) : 20.0;
  return isNaN(v) || v <= 0 ? 20.0 : v;
}

function shouldAddVistaPasteScaleLabel() {
  const chk = document.getElementById('chkVistaPasteAddScaleLabel');
  return chk ? !!chk.checked : true;
}

function computeVistaPasteScaleRatioN(scale, sourceMode = getVistaPasteSourceMode()) {
  const s = (typeof scale === 'number' && isFinite(scale) && scale > 0) ? scale : 20.0;
  const sourceToMm = sourceMode === 'vista' ? 1 : 1000;
  return sourceToMm / s;
}

function formatVistaScaleRatioN(scale, sourceMode = getVistaPasteSourceMode()) {
  const rawN = computeVistaPasteScaleRatioN(scale, sourceMode);
  if (Math.abs(rawN - Math.round(rawN)) < 0.02) {
    return String(Math.max(1, Math.round(rawN)));
  }
  if (rawN >= 20) {
    return String(Number(rawN.toFixed(1)));
  }
  return String(Number(rawN.toFixed(2)));
}

function syncVistaPasteScaleUI(sourceField = 'scale') {
  const scaleInp = document.getElementById('vistaPasteScaleInput');
  const nInp = document.getElementById('vistaPasteRatioNInput');
  const badge = document.getElementById('vistaPasteRatioBadge');
  const srcMode = getVistaPasteSourceMode();
  const sourceToMm = srcMode === 'vista' ? 1 : 1000;

  let scaleVal = scaleInp ? parseFloat(scaleInp.value) : 20.0;
  if (sourceField === 'ratioN' && nInp) {
    const nVal = parseFloat(nInp.value);
    if (!isNaN(nVal) && nVal > 0) {
      scaleVal = Math.max(0.05, Math.min(5000, roundCoord(sourceToMm / nVal)));
      if (scaleInp) scaleInp.value = String(Number(scaleVal.toFixed(4)));
    }
  }
  if (isNaN(scaleVal) || scaleVal <= 0) scaleVal = 20.0;

  const ratioStr = formatVistaScaleRatioN(scaleVal, srcMode);
  if (sourceField !== 'ratioN' && nInp) {
    nInp.value = ratioStr;
  }
  if (badge) {
    if (srcMode === 'vista') {
      badge.innerHTML = `ESCALA <b>1:${ratioStr}</b>`;
    } else {
      const mmTxt = Number(scaleVal.toFixed(scaleVal < 10 ? 2 : 1));
      badge.innerHTML = `ESCALA <b>1:${ratioStr}</b> <span style="font-weight:400; color:var(--text);">(1m → ${mmTxt}mm)</span>`;
    }
  }
  return scaleVal;
}

function buildVistaPastedEntities(destX, destY, scale = 1.0, assignGroupId = null, includeScaleLabel = true) {
  if (!state.vectorClipboard || !state.vectorClipboard.items) return [];
  const out = [];
  let pMinX = Infinity, pMinY = Infinity, pMaxX = -Infinity, pMaxY = -Infinity;
  const expandPt = (x, y) => {
    if (isFinite(x) && isFinite(y)) {
      if (x < pMinX) pMinX = x;
      if (y < pMinY) pMinY = y;
      if (x > pMaxX) pMaxX = x;
      if (y > pMaxY) pMaxY = y;
    }
  };

  for (const raw of state.vectorClipboard.items) {
    const it = JSON.parse(JSON.stringify(raw));
    it.id = uid();
    if (assignGroupId) it.groupId = assignGroupId;
    if (it.type === 'line') {
      it.x1 = roundCoord(destX + it.x1 * scale);
      it.y1 = roundCoord(destY + it.y1 * scale);
      it.x2 = roundCoord(destX + it.x2 * scale);
      it.y2 = roundCoord(destY + it.y2 * scale);
      if (it.lineStyle === 'dashed') {
        const srcMode = (state.vectorClipboard && state.vectorClipboard.sourceMode === 'vista') ? 'vista' : 'plano';
        const srcWorldGap = getEntityWorldDashGap(it, srcMode);
        it.dashGap = normalizeDashGap(srcWorldGap * scale, 'vista');
      }
      expandPt(it.x1, it.y1);
      expandPt(it.x2, it.y2);
    } else if (it.type === 'arrow') {
      it.x1 = roundCoord(destX + it.x1 * scale);
      it.y1 = roundCoord(destY + it.y1 * scale);
      it.x2 = roundCoord(destX + it.x2 * scale);
      it.y2 = roundCoord(destY + it.y2 * scale);
      if (typeof it.headLen === 'number') {
        it.headLen = Math.max(0.01, roundCoord(it.headLen * scale));
      }
      expandPt(it.x1, it.y1);
      expandPt(it.x2, it.y2);
      const ag = computeArrowGeometry(it);
      if (ag) {
        ag.triangle.forEach(p => expandPt(p.x, p.y));
      }
    } else if (it.type === 'circle') {
      it.cx = roundCoord(destX + it.cx * scale);
      it.cy = roundCoord(destY + it.cy * scale);
      it.r = roundCoord(it.r * scale);
      expandPt(it.cx - it.r, it.cy - it.r);
      expandPt(it.cx + it.r, it.cy + it.r);
    } else if (it.type === 'ellipse') {
      it.cx = roundCoord(destX + it.cx * scale);
      it.cy = roundCoord(destY + it.cy * scale);
      it.rx = roundCoord(Math.max(0.0005, it.rx * scale));
      it.ry = roundCoord(Math.max(0.0005, it.ry * scale));
      if (it.lineStyle === 'dashed') {
        const srcMode = (state.vectorClipboard && state.vectorClipboard.sourceMode === 'vista') ? 'vista' : 'plano';
        const srcWorldGap = getEntityWorldDashGap(it, srcMode);
        it.dashGap = normalizeDashGap(srcWorldGap * scale, 'vista');
      }
      const eb = getEllipseBounds(it);
      expandPt(eb.minX, eb.minY);
      expandPt(eb.maxX, eb.maxY);
    } else if (it.type === 'arc') {
      it.x1 = roundCoord(destX + it.x1 * scale);
      it.y1 = roundCoord(destY + it.y1 * scale);
      it.mx = roundCoord(destX + it.mx * scale);
      it.my = roundCoord(destY + it.my * scale);
      it.x2 = roundCoord(destX + it.x2 * scale);
      it.y2 = roundCoord(destY + it.y2 * scale);
      if (typeof it.strokeWidth === 'number' && it.strokeWidth > 0) {
        const srcWorldUnits = (state.vectorClipboard && state.vectorClipboard.sourceMode === 'vista')
          ? it.strokeWidth
          : (it.strokeWidth * 0.001);
        it.strokeWidth = normalizeArcStrokeWidth(srcWorldUnits * scale);
      }
      if (it.lineStyle === 'dashed') {
        const srcMode = (state.vectorClipboard && state.vectorClipboard.sourceMode === 'vista') ? 'vista' : 'plano';
        const srcWorldGap = getEntityWorldDashGap(it, srcMode);
        it.dashGap = normalizeDashGap(srcWorldGap * scale, 'vista');
      }
      const ag = computeArcGeometry(it);
      if (ag) {
        expandPt(ag.minX, ag.minY);
        expandPt(ag.maxX, ag.maxY);
      } else {
        expandPt(it.x1, it.y1);
        expandPt(it.mx, it.my);
        expandPt(it.x2, it.y2);
      }
    } else if (it.type === 'wiring' && it.points) {
      it.points = it.points.map(p => {
        const np = { x: roundCoord(destX + p.x * scale), y: roundCoord(destY + p.y * scale) };
        expandPt(np.x, np.y);
        return np;
      });
      if (it.arrowTriangle) {
        it.arrowTriangle = it.arrowTriangle.map(p => {
          const np = { x: roundCoord(destX + p.x * scale), y: roundCoord(destY + p.y * scale) };
          expandPt(np.x, np.y);
          return np;
        });
      }
      if (it.dotRadius) it.dotRadius = roundScaleCoord(it.dotRadius * scale);
      const prevTickScale = (typeof it.tickScale === 'number' && Number.isFinite(it.tickScale) && it.tickScale > 0) ? it.tickScale : 1;
      it.tickScale = roundScaleCoord(prevTickScale * scale);
      const scaledTicks = computeWiringCenterTicks(it.points, it.tickCount || 3, it.tickScale);
      for (const tk of scaledTicks) {
        expandPt(tk.x1, tk.y1);
        expandPt(tk.x2, tk.y2);
      }
    } else if (it.type === 'fill') {
      if (it.shape === 'circle') {
        it.cx = roundCoord(destX + it.cx * scale);
        it.cy = roundCoord(destY + it.cy * scale);
        it.r = roundCoord(it.r * scale);
        expandPt(it.cx - it.r, it.cy - it.r);
        expandPt(it.cx + it.r, it.cy + it.r);
      } else if (it.points) {
        it.points = it.points.map(p => {
          const np = { x: roundCoord(destX + p.x * scale), y: roundCoord(destY + p.y * scale) };
          expandPt(np.x, np.y);
          return np;
        });
      }
    } else if (it.type === 'text') {
      it.x = roundCoord(destX + it.x * scale);
      it.y = roundCoord(destY + it.y * scale);
      if (typeof it.alignCenterOnX === 'number') {
        it.alignCenterOnX = roundCoord(destX + it.alignCenterOnX * scale);
      }
      it.height = roundCoord(Math.max(0.02, (it.height || 0.12) * scale));
      const tb = getTextEntityBox(it);
      expandPt(tb.minX, tb.minY);
      expandPt(tb.maxX, tb.maxY);
    }
    out.push(it);
  }

  if (includeScaleLabel && out.length > 0) {
    const srcMode = getVistaPasteSourceMode();
    const ratioStr = formatVistaScaleRatioN(scale, srcMode);
    const scaleLabel = `ESCALA 1:${ratioStr}`;
    const pastedW = isFinite(pMinX) ? (pMaxX - pMinX) : ((state.vectorClipboard.width || 1) * scale);
    const centerX = isFinite(pMinX) ? roundCoord((pMinX + pMaxX) * 0.5) : roundCoord(destX);
    const bottomY = isFinite(pMinY) ? pMinY : roundCoord(destY - ((state.vectorClipboard.height || 0) * 0.5) * scale);
    const labelH = roundCoord(Math.max(3.2, Math.min(6.0, pastedW > 0 ? pastedW * 0.032 : 4.0)));
    const labelGap = roundCoord(Math.max(3.5, labelH * 1.15));
    const labelY = roundCoord(bottomY - labelGap - labelH * 0.85);
    const labelTw = measureWorldTextWidth(scaleLabel, 'Arial', labelH, true);

    const labelEnt = {
      id: uid(),
      type: 'text',
      x: roundCoord(centerX - labelTw * 0.5),
      y: labelY,
      alignCenterOnX: centerX,
      text: scaleLabel,
      font: 'Arial',
      height: labelH,
      rotation: 0,
      bold: true,
      isVistaPasteScaleLabel: true,
      vistaScaleRatio: ratioStr,
      layer: 'MUROS'
    };
    // Independiente del grupo del bloque pegado para poder editarlo, moverlo o borrarlo por separado
    out.push(labelEnt);
  }

  return out;
}

function openInlineCellEditor(textEnt) {
  if (!textEnt || textEnt.type !== 'text') return;
  if (!textEnt.cellBox) {
    openEditTextModal(textEnt);
    return;
  }
  closeInlineCellEditor(true);
  state.editingInlineCellId = textEnt.id;
  if (textEnt.groupId || textEnt.parentTableGroupId) {
    state.lastActiveTableGroupId = textEnt.groupId || textEnt.parentTableGroupId;
    state.lastActiveTableRowY = roundCoord(textEnt.cellBox.y + textEnt.cellBox.h * 0.5);
    updateVistaTableQuickBarUI();
  }
  const box = document.getElementById('inlineCellEditorBox');
  const ta = document.getElementById('inlineCellTextarea');
  if (!box || !ta) {
    openEditTextModal(textEnt);
    return;
  }
  const initialVal = (typeof textEnt.noteRawText === 'string')
    ? textEnt.noteRawText
    : ((typeof textEnt.symbolRawDesc === 'string')
      ? textEnt.symbolRawDesc
      : ((typeof textEnt.summaryRawText === 'string') ? textEnt.summaryRawText : (textEnt.text || '')));
  state.editingInlineInitialRaw = initialVal;
  ta.value = initialVal;
  box.style.display = 'flex';
  positionInlineCellEditor();
  setTimeout(() => {
    ta.focus();
    ta.select();
  }, 15);
}

function positionInlineCellEditor() {
  if (!state.editingInlineCellId) return;
  const box = document.getElementById('inlineCellEditorBox');
  const ta = document.getElementById('inlineCellTextarea');
  if (!box || box.style.display === 'none') return;
  const target = state.entities.find(e => e.id === state.editingInlineCellId && e.type === 'text');
  if (!target || !target.cellBox) {
    box.style.display = 'none';
    state.editingInlineCellId = null;
    state.editingInlineInitialRaw = null;
    return;
  }
  const cb = target.cellBox;
  const pTL = worldToScreen(cb.x, cb.y + cb.h);
  const pBR = worldToScreen(cb.x + cb.w, cb.y);
  const cellPxW = Math.max(150, pBR.x - pTL.x);
  const cellPxH = Math.max(38, pBR.y - pTL.y);
  let targetTaH = Math.round(cellPxH);
  if (ta) {
    ta.style.minHeight = `${Math.round(cellPxH)}px`;
    ta.style.height = 'auto';
    targetTaH = Math.max(Math.round(cellPxH), Number(ta.scrollHeight) || 0);
    ta.style.height = `${targetTaH}px`;
    ta.style.textAlign = cb.align === 'center' ? 'center' : 'left';
  }
  const boxEstH = Math.max(cellPxH, targetTaH + 28);
  const leftPx = Math.max(4, Math.min(getCanvasCssWidth() - cellPxW - 4, pTL.x));
  const topPx = Math.max(4, Math.min(getCanvasCssHeight() - boxEstH, pTL.y));
  box.style.left = `${Math.round(leftPx)}px`;
  box.style.top = `${Math.round(topPx)}px`;
  box.style.width = `${Math.round(cellPxW)}px`;
}

function closeInlineCellEditor(saveChanges = true) {
  const box = document.getElementById('inlineCellEditorBox');
  const ta = document.getElementById('inlineCellTextarea');
  if (!state.editingInlineCellId) {
    state.editingInlineInitialRaw = null;
    if (box) box.style.display = 'none';
    return;
  }
  const target = state.entities.find(e => e.id === state.editingInlineCellId && e.type === 'text');
  const prevRawSnap = state.editingInlineInitialRaw;
  if (saveChanges && target && ta) {
    const nextVal = ta.value.replace(/\r\n/g, '\n');
    const prevRaw = typeof prevRawSnap === 'string'
      ? prevRawSnap
      : ((typeof target.noteRawText === 'string')
        ? target.noteRawText
        : ((typeof target.symbolRawDesc === 'string')
          ? target.symbolRawDesc
          : ((typeof target.summaryRawText === 'string') ? target.summaryRawText : target.text)));
    if (prevRaw !== nextVal) {
      lockBoardRowNecTypeForCell(target);
      target.text = nextVal;
      if (target.isNotesTableCell || target.isNotesTableTitle || typeof target.noteRawText === 'string') {
        target.noteRawText = nextVal;
        const nInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
        if (nInfo && nInfo.kind === 'notes') {
          rebuildPlacedVistaNotesTable(target.groupId, nInfo.totalW, nInfo.scale, { pushHistoryFlag: true });
        } else {
          pushHistory();
        }
      } else if (target.isSymbolsDescCell || typeof target.symbolRawDesc === 'string') {
        target.symbolRawDesc = nextVal;
        const sInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
        if (sInfo && sInfo.kind === 'symbols') {
          rebuildPlacedVistaSymbolsTable(target.groupId, sInfo.col2W, sInfo.scale, { pushHistoryFlag: true });
        } else {
          pushHistory();
        }
      } else if (target.isSummaryTableCell || target.isSummaryTableTitle || typeof target.summaryRawText === 'string') {
        target.summaryRawText = nextVal;
        const sumInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
        if (sumInfo && sumInfo.kind === 'summary') {
          rebuildPlacedVistaSummaryTable(target.groupId, {
            pushHistoryFlag: true,
            manualTotalKey: target.isSummaryTotalCol ? target.summaryRowKey : null,
            manualTotalText: target.isSummaryTotalCol ? nextVal : null,
            preserveExistingTotal: Boolean(target.isSummaryTotalCol)
          });
        } else {
          pushHistory();
        }
      } else {
        if (target.cajetinField) {
          syncCajetinStateFromCellEntity(target);
        }
        pushHistory();
      }
    }
  }
  state.editingInlineCellId = null;
  state.editingInlineInitialRaw = null;
  if (ta) {
    ta.style.height = 'auto';
    ta.style.minHeight = '';
  }
  if (box) box.style.display = 'none';
  updateVistaTableQuickBarUI();
}

function jumpInlineCellEditor(delta = 1) {
  if (!state.editingInlineCellId) return;
  const current = state.entities.find(e => e.id === state.editingInlineCellId && e.type === 'text');
  if (!current) return;
  const groupCells = state.entities.filter(e =>
    e.type === 'text' && e.cellBox && (!current.groupId || e.groupId === current.groupId)
  );
  if (groupCells.length <= 1) {
    closeInlineCellEditor(true);
    return;
  }
  const idx = groupCells.findIndex(e => e.id === current.id);
  const nextCell = groupCells[(idx + delta + groupCells.length) % groupCells.length];
  closeInlineCellEditor(true);
  if (nextCell) {
    openInlineCellEditor(nextCell);
  }
}

// =========================================================================
// VÍNCULO DINÁMICO DE CASILLAS DE TEXTO A CELDAS DE TABLAS
// =========================================================================
function getEntitiesListForScope(scope) {
  const targetScope = scope === 'plano' ? 'plano' : 'vista';
  if (state.workspaceMode === targetScope) return state.entities || [];
  if (targetScope === 'vista') return (state.vistaScene && state.vistaScene.entities) || [];
  return (state.planoScene && state.planoScene.entities) || [];
}

function findTableCellAtPoint(wx, wy, excludeId = null) {
  if (!Number.isFinite(wx) || !Number.isFinite(wy)) return null;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!ent || ent.id === excludeId || ent.type !== 'text' || !ent.cellBox || typeof ent.cellBox.x !== 'number') continue;
    if (typeof isEntityVisible === 'function' && !isEntityVisible(ent)) continue;
    const cb = ent.cellBox;
    if (wx >= cb.x && wx <= cb.x + cb.w && wy >= cb.y && wy <= cb.y + cb.h) {
      return ent;
    }
  }
  return null;
}

function buildCellLinkDescriptor(cellEnt, scope = state.workspaceMode) {
  const resolvedScope = scope === 'plano' ? 'plano' : 'vista';
  const list = getEntitiesListForScope(resolvedScope);
  const link = {
    scope: resolvedScope,
    cellId: cellEnt.id,
    groupId: cellEnt.groupId || null
  };
  if (cellEnt.boardField) link.boardField = cellEnt.boardField;
  if (cellEnt.cajetinField) link.cajetinField = cellEnt.cajetinField;
  if (cellEnt.summaryRowKey) link.summaryRowKey = cellEnt.summaryRowKey;
  if (typeof cellEnt.summaryBoardIndex === 'number') link.summaryBoardIndex = cellEnt.summaryBoardIndex;
  if (cellEnt.isSummaryTotalCol) link.isSummaryTotalCol = true;
  if (cellEnt.isSummaryTableTitle) link.isSummaryTableTitle = true;
  if (cellEnt.isNotesTableTitle) link.isNotesTableTitle = true;
  if (cellEnt.isSymbolsTableTitle) link.isSymbolsTableTitle = true;

  let tableLabel = 'Tabla';
  if (cellEnt.groupId) {
    const info = analyzeVistaTableGroup(cellEnt.groupId, list);
    if (info) {
      link.tableKind = info.kind;
      const kindNames = {
        board: 'Tabla Tablero',
        summary: 'Tabla Resumen',
        notes: 'Tabla Notas',
        symbols: 'Tabla Simbología',
        cajetin: 'Cajetín'
      };
      tableLabel = kindNames[info.kind] || 'Tabla';
      if (info.kind === 'board' && Array.isArray(info.dataRows)) {
        for (let r = 0; r < info.dataRows.length; r++) {
          const cIdx = info.dataRows[r].cells.findIndex(c => c && c.id === cellEnt.id);
          if (cIdx !== -1) {
            link.boardRowIndex = r;
            link.boardColIndex = cIdx;
            tableLabel = `Tabla Tablero · Fila #${r + 1}`;
            break;
          }
        }
      } else if ((info.kind === 'notes' || info.kind === 'symbols') && Array.isArray(info.dataRows)) {
        for (let r = 0; r < info.dataRows.length; r++) {
          if (info.dataRows[r].cells.some(c => c && c.id === cellEnt.id)) {
            link.dataRowIndex = r;
            tableLabel = `${tableLabel} · Fila #${r + 1}`;
            break;
          }
        }
      }
    }
  } else if (cellEnt.cajetinField) {
    tableLabel = 'Cajetín';
  }
  link.label = `${tableLabel} (${resolvedScope === 'vista' ? 'Vista' : 'Plano'})`;
  return link;
}

function resolveLinkedCellEntity(link) {
  if (!link || typeof link !== 'object') return null;
  const list = getEntitiesListForScope(link.scope || 'vista');
  if (!Array.isArray(list) || list.length === 0) return null;

  // 1) Coincidencia exacta por ID de celda
  if (link.cellId) {
    const exact = list.find(e => e && e.id === link.cellId && e.type === 'text' && e.cellBox);
    if (exact) return exact;
  }

  // 2) Coincidencia semántica dentro del mismo grupo (resiste reconstrucciones de Tabla Resumen, Notas, Simbología, Cajetín)
  if (link.groupId) {
    const groupCells = list.filter(e => e && e.type === 'text' && e.cellBox && e.groupId === link.groupId);
    if (groupCells.length > 0) {
      let matched = null;
      if (link.summaryRowKey) {
        if (link.isSummaryTotalCol) {
          matched = groupCells.find(c => c.summaryRowKey === link.summaryRowKey && c.isSummaryTotalCol);
        } else if (typeof link.summaryBoardIndex === 'number') {
          matched = groupCells.find(c => c.summaryRowKey === link.summaryRowKey && c.summaryBoardIndex === link.summaryBoardIndex);
        } else {
          matched = groupCells.find(c => c.summaryRowKey === link.summaryRowKey && !c.isSummaryTotalCol && typeof c.summaryBoardIndex !== 'number');
        }
      }
      if (!matched && link.isSummaryTableTitle) {
        matched = groupCells.find(c => c.isSummaryTableTitle);
      }
      if (!matched && link.isNotesTableTitle) {
        matched = groupCells.find(c => c.isNotesTableTitle);
      }
      if (!matched && link.isSymbolsTableTitle) {
        matched = groupCells.find(c => c.isSymbolsTableTitle);
      }
      if (!matched && link.boardField) {
        matched = groupCells.find(c => c.boardField === link.boardField);
      }
      if (!matched && link.cajetinField) {
        matched = groupCells.find(c => c.cajetinField === link.cajetinField);
      }
      if (!matched && typeof link.boardRowIndex === 'number' && typeof link.boardColIndex === 'number') {
        const info = analyzeVistaTableGroup(link.groupId, list);
        if (info && info.kind === 'board' && info.dataRows[link.boardRowIndex]) {
          matched = info.dataRows[link.boardRowIndex].cells[link.boardColIndex] || null;
        }
      }
      if (!matched && typeof link.dataRowIndex === 'number') {
        const info = analyzeVistaTableGroup(link.groupId, list);
        if (info && info.dataRows && info.dataRows[link.dataRowIndex]) {
          matched = info.dataRows[link.dataRowIndex].cells[0] || null;
        }
      }
      if (matched) {
        link.cellId = matched.id;
        return matched;
      }
    }
  }

  // 3) Respaldo para campos de Cajetín si el cajetín se recreó con nuevo groupId
  if (link.cajetinField) {
    const cajMatch = list.find(e => e && e.type === 'text' && e.cellBox && e.cajetinField === link.cajetinField);
    if (cajMatch) {
      link.cellId = cajMatch.id;
      if (cajMatch.groupId) link.groupId = cajMatch.groupId;
      return cajMatch;
    }
  }
  return null;
}

function getLinkedCellDisplayText(cellEnt, link = null) {
  if (!cellEnt) return '';
  let raw = (typeof cellEnt.summaryRawText === 'string')
    ? cellEnt.summaryRawText
    : ((typeof cellEnt.noteRawText === 'string')
      ? cellEnt.noteRawText
      : ((typeof cellEnt.symbolRawDesc === 'string')
        ? cellEnt.symbolRawDesc
        : (cellEnt.text !== undefined && cellEnt.text !== null ? String(cellEnt.text) : '')));
  if (link && link.singleLine) {
    raw = raw.replace(/\s*\r?\n\s*/g, ' ').trim();
  }
  return raw;
}

function syncAllLinkedTextEntities() {
  const activeList = state.entities || [];
  const inactiveList = state.workspaceMode === 'vista'
    ? ((state.planoScene && state.planoScene.entities) || [])
    : ((state.vistaScene && state.vistaScene.entities) || []);
  const allLists = [activeList, inactiveList];
  let anyChanged = false;

  for (let pass = 0; pass < 3; pass++) {
    let passChanged = false;
    for (const list of allLists) {
      if (!Array.isArray(list)) continue;
      for (const ent of list) {
        if (!ent || ent.type !== 'text' || !ent.linkedCell || typeof ent.linkedCell !== 'object') continue;
        const srcCell = resolveLinkedCellEntity(ent.linkedCell);
        if (!srcCell || srcCell.id === ent.id) continue;
        const nextText = getLinkedCellDisplayText(srcCell, ent.linkedCell);
        if (ent.text !== nextText) {
          ent.text = nextText;
          if (!ent.cellBox && typeof ent.alignCenterOnX === 'number' && (ent.rotation || 0) === 0) {
            const tw = measureWorldTextWidth(ent.text, ent.font || 'Arial', ent.height || 0.12, ent.bold, ent.italic);
            ent.x = roundCoord(ent.alignCenterOnX - tw * 0.5);
          }
          passChanged = true;
          anyChanged = true;
        }
      }
    }
    if (!passChanged) break;
  }
  return anyChanged;
}

function refreshEditTextCellLinkUI() {
  const linkBar = document.getElementById('editTextCellLinkBar');
  const linkInfo = document.getElementById('editTextCellLinkInfo');
  const pickBtn = document.getElementById('btnPickCellForEditText');
  const contentTa = document.getElementById('inputEditTextContent');
  const singleLineChk = document.getElementById('chkEditTextCellSingleLine');
  const pending = state.editingTextPendingCellLink;

  if (pending && typeof pending === 'object') {
    const resolved = resolveLinkedCellEntity(pending);
    const labelStr = pending.label || 'Celda de tabla';
    if (linkBar) linkBar.style.display = 'flex';
    if (singleLineChk) singleLineChk.checked = Boolean(pending.singleLine);
    if (linkInfo) {
      if (resolved) {
        linkInfo.innerHTML = `${msIcon('sync', 'ms-sm')} <span>Vinculado a <b>${escapeHtml(labelStr)}</b></span>`;
      } else {
        linkInfo.innerHTML = `${msIcon('warning', 'ms-sm')} <span>Celda no encontrada (${escapeHtml(labelStr)})</span>`;
      }
    }
    if (pickBtn) {
      pickBtn.innerHTML = `${msIcon('table_chart', 'ms-sm')} Cambiar celda`;
    }
    if (contentTa) {
      if (resolved) contentTa.value = getLinkedCellDisplayText(resolved, pending);
      contentTa.readOnly = true;
      contentTa.style.opacity = '0.82';
    }
  } else {
    if (linkBar) linkBar.style.display = 'none';
    if (singleLineChk) singleLineChk.checked = false;
    if (pickBtn) {
      pickBtn.innerHTML = `${msIcon('table_chart', 'ms-sm')} Seleccionar celda`;
    }
    if (contentTa) {
      contentTa.readOnly = false;
      contentTa.style.opacity = '1';
    }
  }
}

function startCellLinkPickerFromEditModal() {
  if (!state.editingTextId) return false;
  const contentTa = document.getElementById('inputEditTextContent');
  const fontSel = document.getElementById('selectEditTextFont');
  const styleSel = document.getElementById('selectEditTextStyle');
  const hInp = document.getElementById('inputEditTextHeight');
  const rInp = document.getElementById('inputEditTextRotation');

  state.cellLinkPicker = {
    targetTextId: state.editingTextId,
    targetScope: state.workspaceMode,
    prevTool: state.activeTool,
    draftText: contentTa ? contentTa.value : '',
    draftFont: fontSel ? fontSel.value : 'Arial',
    draftStyle: styleSel ? styleSel.value : 'normal',
    draftHeight: hInp ? hInp.value : '',
    draftRotation: rInp ? rInp.value : '0',
    prevPendingLink: state.editingTextPendingCellLink
      ? JSON.parse(JSON.stringify(state.editingTextPendingCellLink))
      : null
  };

  document.getElementById('modalEditText').classList.remove('open');
  showToast('Haz clic sobre la celda de cualquier tabla (puedes cambiar entre Plano y Vista · Esc para cancelar)', 'table_chart');
  return true;
}

function completeCellLinkPicker(pickedCell) {
  const picker = state.cellLinkPicker;
  if (!picker || !pickedCell || pickedCell.type !== 'text' || !pickedCell.cellBox) return false;
  if (pickedCell.id === picker.targetTextId) {
    showToast('No puedes vincular una casilla consigo misma', 'warning');
    return false;
  }

  const newLink = buildCellLinkDescriptor(pickedCell, state.workspaceMode);
  if (picker.prevPendingLink && picker.prevPendingLink.singleLine) {
    newLink.singleLine = true;
  }
  const pickedValue = getLinkedCellDisplayText(pickedCell, newLink);
  state.cellLinkPicker = null;

  if (state.workspaceMode !== picker.targetScope) {
    switchWorkspaceMode(picker.targetScope);
  }
  const targetEnt = state.entities.find(e => e.id === picker.targetTextId && e.type === 'text');
  if (!targetEnt) {
    showToast('No se encontró la casilla de texto original', 'warning');
    return false;
  }

  openEditTextModal(targetEnt, {
    draftFont: picker.draftFont,
    draftStyle: picker.draftStyle,
    draftHeight: picker.draftHeight,
    draftRotation: picker.draftRotation,
    draftText: pickedValue,
    pendingLink: newLink
  });
  const shortVal = pickedValue.replace(/\s+/g, ' ').trim();
  const preview = shortVal.length > 28 ? `${shortVal.slice(0, 28)}…` : (shortVal || '(vacía)');
  showToast(`Celda vinculada: "${preview}" — pulsa "Guardar Cambios" para confirmar`, 'sync');
  return true;
}

function cancelCellLinkPicker() {
  const picker = state.cellLinkPicker;
  if (!picker) return false;
  state.cellLinkPicker = null;
  if (state.workspaceMode !== picker.targetScope) {
    switchWorkspaceMode(picker.targetScope);
  }
  const targetEnt = state.entities.find(e => e.id === picker.targetTextId && e.type === 'text');
  if (targetEnt) {
    openEditTextModal(targetEnt, {
      draftFont: picker.draftFont,
      draftStyle: picker.draftStyle,
      draftHeight: picker.draftHeight,
      draftRotation: picker.draftRotation,
      draftText: picker.draftText,
      pendingLink: picker.prevPendingLink
    });
  }
  showToast('Selección de celda cancelada');
  return true;
}

function unlinkEditTextPendingCell() {
  state.editingTextPendingCellLink = null;
  refreshEditTextCellLinkUI();
  const inp = document.getElementById('inputEditTextContent');
  if (inp) {
    inp.focus();
    inp.select();
  }
  showToast('Casilla desvinculada — ahora puedes editar el texto manualmente');
}

function openEditTextModal(textEnt, restoreDraft = null) {
  if (!textEnt) return;
  closeInlineCellEditor(true);
  const activeEnt = state.entities.find(e => e.id === textEnt.id && e.type === 'text') || textEnt;
  state.editingTextId = activeEnt.id;

  if (restoreDraft && typeof restoreDraft === 'object') {
    state.editingTextPendingCellLink = restoreDraft.pendingLink
      ? JSON.parse(JSON.stringify(restoreDraft.pendingLink))
      : null;
    document.getElementById('inputEditTextContent').value = restoreDraft.draftText !== undefined ? restoreDraft.draftText : (activeEnt.text || '');
    document.getElementById('selectEditTextFont').value = restoreDraft.draftFont && AUTOCAD_FONTS[restoreDraft.draftFont] ? restoreDraft.draftFont : 'Arial';
    const styleSel = document.getElementById('selectEditTextStyle');
    if (styleSel && restoreDraft.draftStyle) styleSel.value = restoreDraft.draftStyle;
    if (restoreDraft.draftHeight !== undefined && restoreDraft.draftHeight !== '') {
      document.getElementById('inputEditTextHeight').value = restoreDraft.draftHeight;
    } else {
      document.getElementById('inputEditTextHeight').value = activeEnt.height || (state.workspaceMode === 'vista' ? 3.5 : 0.12);
    }
    if (restoreDraft.draftRotation !== undefined && restoreDraft.draftRotation !== '') {
      document.getElementById('inputEditTextRotation').value = restoreDraft.draftRotation;
    } else {
      document.getElementById('inputEditTextRotation').value = activeEnt.rotation || 0;
    }
  } else {
    state.editingTextPendingCellLink = activeEnt.linkedCell
      ? JSON.parse(JSON.stringify(activeEnt.linkedCell))
      : null;
    let modalInitText = (typeof activeEnt.noteRawText === 'string')
      ? activeEnt.noteRawText
      : ((typeof activeEnt.symbolRawDesc === 'string')
        ? activeEnt.symbolRawDesc
        : ((typeof activeEnt.summaryRawText === 'string') ? activeEnt.summaryRawText : (activeEnt.text || '')));
    if (state.editingTextPendingCellLink) {
      const resolvedSrc = resolveLinkedCellEntity(state.editingTextPendingCellLink);
      if (resolvedSrc) modalInitText = getLinkedCellDisplayText(resolvedSrc, state.editingTextPendingCellLink);
    }
    document.getElementById('inputEditTextContent').value = modalInitText;
    document.getElementById('selectEditTextFont').value = activeEnt.font && AUTOCAD_FONTS[activeEnt.font] ? activeEnt.font : 'Arial';
    const styleSel = document.getElementById('selectEditTextStyle');
    if (styleSel) {
      styleSel.value = (activeEnt.bold && activeEnt.italic)
        ? 'bold-italic'
        : (activeEnt.bold ? 'bold' : (activeEnt.italic ? 'italic' : 'normal'));
    }
    document.getElementById('inputEditTextHeight').value = activeEnt.height || (state.workspaceMode === 'vista' ? 3.5 : 0.12);
    document.getElementById('inputEditTextRotation').value = activeEnt.rotation || 0;
  }

  const lblUnit = document.getElementById('labelEditTextHeightUnit');
  if (lblUnit) {
    lblUnit.textContent = `Tamaño / Altura de Letra (en ${getActiveUnitSuffix()}):`;
  }
  refreshEditTextCellLinkUI();
  document.getElementById('modalEditText').classList.add('open');
  setTimeout(() => {
    const inp = document.getElementById('inputEditTextContent');
    if (inp && !inp.readOnly) {
      inp.focus();
      inp.select();
    }
  }, 20);
}

function confirmEditTextFromModal() {
  const target = state.entities.find(e => e.id === state.editingTextId && e.type === 'text');
  if (!target) {
    document.getElementById('modalEditText').classList.remove('open');
    state.editingTextPendingCellLink = undefined;
    return;
  }
  const newTxt = document.getElementById('inputEditTextContent').value.replace(/\r\n/g, '\n');
  const newFont = document.getElementById('selectEditTextFont').value || 'Arial';
  const editStyleFlags = typeof getTextStyleFlags === 'function' ? getTextStyleFlags('selectEditTextStyle') : { bold: false, italic: false };
  const newHeight = parseFloat(document.getElementById('inputEditTextHeight').value);
  const newRot = parseFloat(document.getElementById('inputEditTextRotation').value);
  const pendingLink = state.editingTextPendingCellLink;

  if (pendingLink && typeof pendingLink === 'object') {
    target.linkedCell = JSON.parse(JSON.stringify(pendingLink));
    const resolvedSrc = resolveLinkedCellEntity(target.linkedCell);
    if (resolvedSrc && resolvedSrc.id !== target.id) {
      lockBoardRowNecTypeForCell(target);
      target.text = getLinkedCellDisplayText(resolvedSrc, target.linkedCell);
    } else {
      lockBoardRowNecTypeForCell(target);
      target.text = newTxt;
    }
  } else {
    delete target.linkedCell;
    if (target.cellBox || newTxt.trim() !== '') {
      lockBoardRowNecTypeForCell(target);
      target.text = target.cellBox ? newTxt : newTxt.trim();
    }
  }
  target.font = newFont;
  if (editStyleFlags.bold) target.bold = true;
  else delete target.bold;
  if (editStyleFlags.italic) target.italic = true;
  else delete target.italic;
  if (!isNaN(newHeight) && newHeight > 0) {
    target.height = roundCoord(newHeight);
  }
  if (!isNaN(newRot)) {
    target.rotation = ((newRot % 360) + 360) % 360;
  }
  if (!target.cellBox && typeof target.alignCenterOnX === 'number' && (target.rotation || 0) === 0) {
    const tw = measureWorldTextWidth(target.text, target.font, target.height, target.bold, target.italic);
    target.x = roundCoord(target.alignCenterOnX - tw * 0.5);
  }

  document.getElementById('modalEditText').classList.remove('open');
  state.editingTextId = null;
  state.editingTextPendingCellLink = undefined;
  if (target.isNotesTableCell || target.isNotesTableTitle || typeof target.noteRawText === 'string') {
    target.noteRawText = target.text;
    const nInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
    if (nInfo && nInfo.kind === 'notes') {
      rebuildPlacedVistaNotesTable(target.groupId, nInfo.totalW, nInfo.scale, { pushHistoryFlag: true });
    } else {
      pushHistory();
    }
  } else if (target.isSymbolsDescCell || typeof target.symbolRawDesc === 'string') {
    target.symbolRawDesc = target.text;
    const sInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
    if (sInfo && sInfo.kind === 'symbols') {
      rebuildPlacedVistaSymbolsTable(target.groupId, sInfo.col2W, sInfo.scale, { pushHistoryFlag: true });
    } else {
      pushHistory();
    }
  } else if (target.isSummaryTableCell || target.isSummaryTableTitle || typeof target.summaryRawText === 'string') {
    target.summaryRawText = target.text;
    const sumInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
    if (sumInfo && sumInfo.kind === 'summary') {
      rebuildPlacedVistaSummaryTable(target.groupId, {
        pushHistoryFlag: true,
        manualTotalKey: target.isSummaryTotalCol ? target.summaryRowKey : null,
        manualTotalText: target.isSummaryTotalCol ? target.text : null,
        preserveExistingTotal: Boolean(target.isSummaryTotalCol)
      });
    } else {
      pushHistory();
    }
  } else {
    if (target.cajetinField) {
      syncCajetinStateFromCellEntity(target);
    }
    pushHistory();
  }
  showToast(target.linkedCell
    ? `Casilla vinculada y guardada (${target.linkedCell.label || 'Celda'})`
    : `🔤 Casilla de texto actualizada (${target.font}, H=${target.height}${getActiveUnitSuffix()})`,
    target.linkedCell ? 'sync' : null);
}

function getCotaGroupMeta(groupId) {
  if (!groupId) return null;
  const metaEnt = state.entities.find(e => e.groupId === groupId && e.cotaMeta);
  return metaEnt ? metaEnt.cotaMeta : null;
}

function applyCotaSizeToGroup(groupId, newSize, pushToHistory = false, newTextPos = null) {
  const meta = getCotaGroupMeta(groupId);
  if (!meta || !(newSize > 0)) return false;
  const clampedSize = Math.max(0.25, Math.min(10, roundCoord(newSize)));
  const resolvedPos = (newTextPos === 'outside' || newTextPos === 'center')
    ? newTextPos
    : (meta.textPos === 'outside' ? 'outside' : 'center');
  const rebuilt = buildCotaEntities(meta.t1, meta.t2, meta.offsetPt, meta.layer || state.activeLayer || 'MUROS', groupId, clampedSize, resolvedPos);
  if (!rebuilt || rebuilt.entities.length === 0) return false;
  const wasSelected = state.entities.some(e => e.groupId === groupId && state.selectedIds.has(e.id));
  state.entities = state.entities.filter(e => e.groupId !== groupId);
  if (wasSelected) {
    state.selectedIds.clear();
  }
  for (const ent of rebuilt.entities) {
    state.entities.push(ent);
    if (wasSelected) state.selectedIds.add(ent.id);
  }
  if (pushToHistory) {
    pushHistory();
  }
  updateStatusUI();
  return true;
}

function openEditCotaModal(groupId) {
  const meta = getCotaGroupMeta(groupId);
  if (!meta) {
    showToast('⚠️ Esta cota no contiene metadatos editables');
    return;
  }
  closeInlineCellEditor(true);
  state.editingCotaGroupId = groupId;
  state.editingCotaOriginalSize = meta.cotaSize || 1;
  state.editingCotaOriginalTextPos = meta.textPos === 'outside' ? 'outside' : 'center';
  const inp = document.getElementById('inputEditCotaSize');
  if (inp) inp.value = meta.cotaSize || 1;
  const selPos = document.getElementById('selectEditCotaTextPos');
  if (selPos) selPos.value = state.editingCotaOriginalTextPos;
  document.getElementById('modalEditCota').classList.add('open');
  setTimeout(() => {
    if (inp) {
      inp.focus();
      inp.select();
    }
  }, 20);
}

function cancelEditCotaModal() {
  if (state.editingCotaGroupId && typeof state.editingCotaOriginalSize === 'number') {
    applyCotaSizeToGroup(
      state.editingCotaGroupId,
      state.editingCotaOriginalSize,
      false,
      state.editingCotaOriginalTextPos || 'center'
    );
  }
  document.getElementById('modalEditCota').classList.remove('open');
  state.editingCotaGroupId = null;
  state.editingCotaOriginalSize = null;
  state.editingCotaOriginalTextPos = null;
}

function confirmEditCotaFromModal() {
  const gid = state.editingCotaGroupId;
  const inp = document.getElementById('inputEditCotaSize');
  const selPos = document.getElementById('selectEditCotaTextPos');
  const val = inp ? parseFloat(String(inp.value).replace(',', '.')) : NaN;
  const posVal = (selPos && selPos.value === 'outside') ? 'outside' : 'center';
  if (gid && !isNaN(val) && val > 0) {
    const clamped = Math.max(0.25, Math.min(10, roundCoord(val)));
    applyCotaSizeToGroup(gid, clamped, true, posVal);
    const posLabel = posVal === 'outside' ? 'arriba/a la par' : 'en medio';
    showToast(`📐 Cota actualizada (tamaño ${Number(clamped.toFixed(2))}, texto ${posLabel})`);
  }
  document.getElementById('modalEditCota').classList.remove('open');
  state.editingCotaGroupId = null;
  state.editingCotaOriginalSize = null;
  state.editingCotaOriginalTextPos = null;
}

function uid() {
  return 'e_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

function translateEntityByOffset(ent, offsetX, offsetY) {
  if (ent.type === 'line' || ent.type === 'arrow') {
    ent.x1 = roundCoord(ent.x1 + offsetX);
    ent.y1 = roundCoord(ent.y1 + offsetY);
    ent.x2 = roundCoord(ent.x2 + offsetX);
    ent.y2 = roundCoord(ent.y2 + offsetY);
  } else if (ent.type === 'wiring' && ent.points) {
    ent.points = ent.points.map(p => ({
      x: roundCoord(p.x + offsetX),
      y: roundCoord(p.y + offsetY)
    }));
    if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
      ent.arrowTriangle = ent.arrowTriangle.map(p => ({
        x: roundCoord(p.x + offsetX),
        y: roundCoord(p.y + offsetY)
      }));
    }
  } else if (ent.type === 'circle') {
    ent.cx = roundCoord(ent.cx + offsetX);
    ent.cy = roundCoord(ent.cy + offsetY);
  } else if (ent.type === 'ellipse') {
    ent.cx = roundCoord(ent.cx + offsetX);
    ent.cy = roundCoord(ent.cy + offsetY);
  } else if (ent.type === 'arc') {
    ent.x1 = roundCoord(ent.x1 + offsetX);
    ent.y1 = roundCoord(ent.y1 + offsetY);
    ent.mx = roundCoord(ent.mx + offsetX);
    ent.my = roundCoord(ent.my + offsetY);
    ent.x2 = roundCoord(ent.x2 + offsetX);
    ent.y2 = roundCoord(ent.y2 + offsetY);
  } else if (ent.type === 'text') {
    ent.x = roundCoord(ent.x + offsetX);
    ent.y = roundCoord(ent.y + offsetY);
    if (typeof ent.alignCenterOnX === 'number') {
      ent.alignCenterOnX = roundCoord(ent.alignCenterOnX + offsetX);
    }
    if (ent.cellBox && typeof ent.cellBox.x === 'number') {
      ent.cellBox.x = roundCoord(ent.cellBox.x + offsetX);
      ent.cellBox.y = roundCoord(ent.cellBox.y + offsetY);
    }
    if (ent.cotaMeta) {
      for (const tk of ['t1', 't2']) {
        const t = ent.cotaMeta[tk];
        if (!t) continue;
        t.cx = roundCoord(t.cx + offsetX); t.cy = roundCoord(t.cy + offsetY);
        t.minX = roundCoord(t.minX + offsetX); t.maxX = roundCoord(t.maxX + offsetX);
        t.minY = roundCoord(t.minY + offsetY); t.maxY = roundCoord(t.maxY + offsetY);
      }
      if (ent.cotaMeta.offsetPt) {
        ent.cotaMeta.offsetPt.x = roundCoord(ent.cotaMeta.offsetPt.x + offsetX);
        ent.cotaMeta.offsetPt.y = roundCoord(ent.cotaMeta.offsetPt.y + offsetY);
      }
    }
  } else if (ent.type === 'fill') {
    if (ent.shape === 'circle') {
      ent.cx = roundCoord(ent.cx + offsetX);
      ent.cy = roundCoord(ent.cy + offsetY);
    } else if (ent.points) {
      ent.points = ent.points.map(p => ({
        x: roundCoord(p.x + offsetX),
        y: roundCoord(p.y + offsetY)
      }));
    }
  } else if (ent.type === 'blockRef') {
    ent.x = roundCoord(ent.x + offsetX);
    ent.y = roundCoord(ent.y + offsetY);
  } else if (ent.type === 'imageFrame') {
    ent.x = roundCoord(ent.x + offsetX);
    ent.y = roundCoord(ent.y + offsetY);
  }
}

function roundScaleCoord(val) {
  return Math.round(val * 1000000) / 1000000;
}

function scalePointAround(px, py, bx, by, factor) {
  return {
    x: roundCoord(bx + (px - bx) * factor),
    y: roundCoord(by + (py - by) * factor)
  };
}

function scaleEntityByFactor(ent, bx, by, factor) {
  if (!ent || !(factor > 0)) return;
  if (ent.type === 'line') {
    const p1 = scalePointAround(ent.x1, ent.y1, bx, by, factor);
    const p2 = scalePointAround(ent.x2, ent.y2, bx, by, factor);
    ent.x1 = p1.x; ent.y1 = p1.y;
    ent.x2 = p2.x; ent.y2 = p2.y;
    if (typeof ent.dashGap === 'number' && ent.dashGap > 0) {
      ent.dashGap = normalizeDashGap(ent.dashGap * factor);
    }
  } else if (ent.type === 'arrow') {
    const p1 = scalePointAround(ent.x1, ent.y1, bx, by, factor);
    const p2 = scalePointAround(ent.x2, ent.y2, bx, by, factor);
    ent.x1 = p1.x; ent.y1 = p1.y;
    ent.x2 = p2.x; ent.y2 = p2.y;
    if (typeof ent.headLen === 'number') {
      ent.headLen = Math.max(0.005, roundCoord(ent.headLen * factor));
    }
  } else if (ent.type === 'circle') {
    const c = scalePointAround(ent.cx, ent.cy, bx, by, factor);
    ent.cx = c.x;
    ent.cy = c.y;
    ent.r = Math.max(0.0001, roundCoord(ent.r * factor));
  } else if (ent.type === 'ellipse') {
    const c = scalePointAround(ent.cx, ent.cy, bx, by, factor);
    ent.cx = c.x;
    ent.cy = c.y;
    ent.rx = Math.max(0.0005, roundCoord(ent.rx * factor));
    ent.ry = Math.max(0.0005, roundCoord(ent.ry * factor));
    if (typeof ent.dashGap === 'number' && ent.dashGap > 0) {
      ent.dashGap = normalizeDashGap(ent.dashGap * factor);
    }
  } else if (ent.type === 'arc') {
    const p1 = scalePointAround(ent.x1, ent.y1, bx, by, factor);
    const pm = scalePointAround(ent.mx, ent.my, bx, by, factor);
    const p2 = scalePointAround(ent.x2, ent.y2, bx, by, factor);
    ent.x1 = p1.x; ent.y1 = p1.y;
    ent.mx = pm.x; ent.my = pm.y;
    ent.x2 = p2.x; ent.y2 = p2.y;
    if (typeof ent.strokeWidth === 'number' && ent.strokeWidth > 0) {
      ent.strokeWidth = normalizeArcStrokeWidth(ent.strokeWidth * factor);
    }
    if (typeof ent.dashGap === 'number' && ent.dashGap > 0) {
      ent.dashGap = normalizeDashGap(ent.dashGap * factor);
    }
  } else if (ent.type === 'wiring' && ent.points) {
    ent.points = ent.points.map(p => scalePointAround(p.x, p.y, bx, by, factor));
    if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
      ent.arrowTriangle = ent.arrowTriangle.map(p => scalePointAround(p.x, p.y, bx, by, factor));
    }
    if (typeof ent.dotRadius === 'number') {
      ent.dotRadius = Math.max(0.0005, roundScaleCoord(ent.dotRadius * factor));
    }
    const prevTickScale = getWiringTickScale(ent);
    ent.tickScale = Math.max(0.001, roundScaleCoord(prevTickScale * factor));
  } else if (ent.type === 'text') {
    const p = scalePointAround(ent.x, ent.y, bx, by, factor);
    ent.x = p.x;
    ent.y = p.y;
    const baseH = ent.height || (state.workspaceMode === 'vista' ? 3.5 : 0.12);
    ent.height = Math.max(0.001, roundCoord(baseH * factor));
    if (typeof ent.alignCenterOnX === 'number') {
      ent.alignCenterOnX = roundCoord(bx + (ent.alignCenterOnX - bx) * factor);
    }
    if (ent.cellBox && typeof ent.cellBox.x === 'number') {
      const cbPos = scalePointAround(ent.cellBox.x, ent.cellBox.y, bx, by, factor);
      ent.cellBox.x = cbPos.x;
      ent.cellBox.y = cbPos.y;
      if (typeof ent.cellBox.w === 'number') ent.cellBox.w = Math.max(0.001, roundCoord(ent.cellBox.w * factor));
      if (typeof ent.cellBox.h === 'number') ent.cellBox.h = Math.max(0.001, roundCoord(ent.cellBox.h * factor));
      if (typeof ent.cellBox.padX === 'number') ent.cellBox.padX = roundCoord(ent.cellBox.padX * factor);
      if (typeof ent.cellBox.padY === 'number') ent.cellBox.padY = roundCoord(ent.cellBox.padY * factor);
    }
    if (ent.cotaMeta) {
      for (const tk of ['t1', 't2']) {
        const t = ent.cotaMeta[tk];
        if (!t) continue;
        const c = scalePointAround(t.cx, t.cy, bx, by, factor);
        const pMin = scalePointAround(t.minX, t.minY, bx, by, factor);
        const pMax = scalePointAround(t.maxX, t.maxY, bx, by, factor);
        t.cx = c.x; t.cy = c.y;
        t.minX = Math.min(pMin.x, pMax.x);
        t.maxX = Math.max(pMin.x, pMax.x);
        t.minY = Math.min(pMin.y, pMax.y);
        t.maxY = Math.max(pMin.y, pMax.y);
      }
      if (ent.cotaMeta.offsetPt) {
        ent.cotaMeta.offsetPt = scalePointAround(ent.cotaMeta.offsetPt.x, ent.cotaMeta.offsetPt.y, bx, by, factor);
      }
      if (typeof ent.cotaMeta.cotaSize === 'number') {
        ent.cotaMeta.cotaSize = Math.max(0.25, Math.min(10, roundCoord(ent.cotaMeta.cotaSize * factor)));
      }
    }
  } else if (ent.type === 'fill') {
    if (ent.shape === 'circle') {
      const c = scalePointAround(ent.cx, ent.cy, bx, by, factor);
      ent.cx = c.x;
      ent.cy = c.y;
      ent.r = Math.max(0.0001, roundCoord(ent.r * factor));
    } else if (ent.points) {
      ent.points = ent.points.map(p => scalePointAround(p.x, p.y, bx, by, factor));
    }
  } else if (ent.type === 'blockRef') {
    const p = scalePointAround(ent.x, ent.y, bx, by, factor);
    ent.x = p.x;
    ent.y = p.y;
    const prevSx = ent.scaleX || 1;
    const prevSy = ent.scaleY || 1;
    const signX = prevSx < 0 ? -1 : 1;
    const signY = prevSy < 0 ? -1 : 1;
    ent.scaleX = roundScaleCoord(signX * Math.max(0.001, Math.abs(prevSx) * factor));
    ent.scaleY = roundScaleCoord(signY * Math.max(0.001, Math.abs(prevSy) * factor));
  } else if (ent.type === 'imageFrame') {
    const p = scalePointAround(ent.x, ent.y, bx, by, factor);
    ent.x = p.x;
    ent.y = p.y;
    ent.w = Math.max(1, roundCoord(ent.w * factor));
    ent.h = Math.max(1, roundCoord(ent.h * factor));
  }
}

function getInteractiveScaleTargetWorld() {
  const cur = state.snappedWorld || state.mouseWorld;
  if (cur && (cur.snapType === 'endpoint' || cur.snapType === 'midpoint')) {
    return { x: cur.x, y: cur.y };
  }
  return { x: state.mouseWorld.x, y: state.mouseWorld.y };
}

function computeInteractiveScaleFactor(basePt, targetPt) {
  if (!basePt || !targetPt) return 1.0;
  const dist = Math.hypot(targetPt.x - basePt.x, targetPt.y - basePt.y);
  const minMoveWorld = 3 / Math.max(0.05, state.pixelsPerMeter || 70);
  if (dist < minMoveWorld) return 1.0;
  const refDist = Math.max(1e-5, basePt.refDist || 1.0);
  return Math.max(0.01, Math.min(1000, Math.round((dist / refDist) * 1000) / 1000));
}

function applySelectionScale(bx, by, factor) {
  if (state.selectedIds.size === 0 || !(factor > 0)) return false;
  const clamped = Math.max(0.001, Math.min(10000, roundScaleCoord(factor)));
  for (const ent of state.entities) {
    if (!state.selectedIds.has(ent.id)) continue;
    scaleEntityByFactor(ent, bx, by, clamped);
  }
  state.scaleBasePoint = null;
  dynamicDistInput.value = '';
  hideDynamicInput();
  pushHistory();
  updateVistaTableQuickBarUI();
  setTool('select');
  const label = Number(clamped.toFixed(3));
  showToast(`⤢ Selección escalada (×${label})`);
  return true;
}

function refreshSnappedWorld() {
  const basePt = state.drawPoints.length > 0
    ? state.drawPoints[state.drawPoints.length - 1]
    : (state.moveBasePoint || state.scaleBasePoint || state.gripMoveBase || (state.directBodyDrag && state.directBodyDrag.isDragging ? state.directBodyDrag : null));
  state.snappedWorld = computeSnappedPoint(state.mouseWorld.x, state.mouseWorld.y, basePt);
  updateStatusUI();
}

