// =========================================================================
// 1. INICIALIZACIÓN Y BLOQUES PREDEFINIDOS
// =========================================================================
// Biblioteca estándar de mobiliario, cocina, baño y lavandería (medidas reales en metros)
function getDefaultFurnitureBlocks() {
  const L = 'MOBILIARIO';
  const r4 = v => Math.round(v * 10000) / 10000;
  const seg = (x1, y1, x2, y2) => ({ x1: r4(x1), y1: r4(y1), x2: r4(x2), y2: r4(y2), layer: L });
  const cir = (cx, cy, r) => ({ cx: r4(cx), cy: r4(cy), r: r4(r), layer: L });
  const rect = (x, y, w, h) => [
    seg(x, y, x + w, y),
    seg(x + w, y, x + w, y + h),
    seg(x + w, y + h, x, y + h),
    seg(x, y + h, x, y)
  ];
  const poly = (pts, close = true) => {
    const out = [];
    for (let i = 0; i < pts.length - 1; i++) {
      out.push(seg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]));
    }
    if (close && pts.length >= 3) {
      out.push(seg(pts[pts.length - 1][0], pts[pts.length - 1][1], pts[0][0], pts[0][1]));
    }
    return out;
  };
  const arcPts = (cx, cy, r, a0Deg, a1Deg, steps = 6) => {
    const pts = [];
    for (let i = 0; i <= steps; i++) {
      const a = (a0Deg + (a1Deg - a0Deg) * (i / steps)) * Math.PI / 180;
      pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return pts;
  };
  const roundRect = (x, y, w, h, rad, steps = 4) => {
    const r = Math.min(rad, w / 2, h / 2);
    const pts = [
      ...arcPts(x + w - r, y + r, r, -90, 0, steps),
      ...arcPts(x + w - r, y + h - r, r, 0, 90, steps),
      ...arcPts(x + r, y + h - r, r, 90, 180, steps),
      ...arcPts(x + r, y + r, r, 180, 270, steps)
    ];
    return poly(pts, true);
  };

  // 1) Pila doble de lavar (1.05 x 0.60 m)
  const pilaDobleLines = [
    ...rect(0, 0, 1.05, 0.60),
    ...roundRect(0.06, 0.06, 0.43, 0.48, 0.025, 3),
    ...roundRect(0.56, 0.06, 0.43, 0.48, 0.025, 3),
    // Restregadero acanalado en pileta izquierda
    seg(0.11, 0.14, 0.44, 0.14),
    seg(0.11, 0.20, 0.44, 0.20),
    seg(0.11, 0.26, 0.44, 0.26),
    seg(0.11, 0.32, 0.44, 0.32),
    // Llaves de agua en borde posterior
    seg(0.275, 0.60, 0.275, 0.51),
    seg(0.775, 0.60, 0.775, 0.51)
  ];
  const pilaDobleCircles = [
    cir(0.275, 0.43, 0.022),
    cir(0.775, 0.30, 0.024)
  ];

  // 2) Fregadero con escurridor (1.00 x 0.55 m)
  const fregaderoLines = [
    ...rect(0, 0, 1.00, 0.55),
    ...roundRect(0.53, 0.07, 0.41, 0.39, 0.05, 4),
    // Escurridor acanalado izquierdo (8 líneas paralelas)
    ...[0, 1, 2, 3, 4, 5, 6, 7].map(i => {
      const y = 0.09 + i * 0.05;
      return seg(0.06, y, 0.48, y);
    }),
    // Grifería centrada en la poceta
    seg(0.735, 0.53, 0.735, 0.43)
  ];
  const fregaderoCircles = [
    cir(0.735, 0.265, 0.024),
    cir(0.735, 0.515, 0.015)
  ];

  // 3) Cocina / Estufa de 4 discos (0.60 x 0.60 m)
  const cocinaLines = [
    ...rect(0, 0, 0.60, 0.60),
    seg(0.085, 0, 0.085, 0.60)
  ];
  const cocinaCircles = [
    // 4 perillas en panel lateral
    cir(0.0425, 0.12, 0.018),
    cir(0.0425, 0.24, 0.018),
    cir(0.0425, 0.36, 0.018),
    cir(0.0425, 0.48, 0.018),
    // 4 discos (2 grandes y 2 medianos)
    cir(0.22, 0.16, 0.072),
    cir(0.22, 0.42, 0.092),
    cir(0.45, 0.18, 0.092),
    cir(0.45, 0.44, 0.072)
  ];

  // 4) Refrigeradora (0.70 x 0.70 m)
  const refriLines = [
    ...rect(0, 0.02, 0.70, 0.68),
    seg(0, 0.10, 0.70, 0.10),
    // Jaladera frontal
    seg(0.50, 0.02, 0.50, 0.00),
    seg(0.50, 0.00, 0.64, 0.00),
    seg(0.64, 0.00, 0.64, 0.02),
    // Detalle interior sutil de identificación
    ...rect(0.06, 0.16, 0.58, 0.48),
    seg(0.06, 0.64, 0.20, 0.50)
  ];

  // 5) Lavadora (0.65 x 0.65 m)
  const lavadoraLines = [
    ...rect(0, 0, 0.65, 0.65),
    seg(0, 0.54, 0.65, 0.54),
    seg(0.25, 0.595, 0.40, 0.595)
  ];
  const lavadoraCircles = [
    cir(0.13, 0.595, 0.022),
    cir(0.52, 0.595, 0.022),
    cir(0.325, 0.27, 0.20),
    cir(0.325, 0.27, 0.135)
  ];

  // 6) Comedor redondo con 4 sillas (1.50 x 1.50 m, mesa Ø 1.00 m)
  const comedorRedLines = [];
  const cxT = 0.75, cyT = 0.75;
  for (const deg of [45, 135, 225, 315]) {
    const halfA = 20;
    const outerArc = arcPts(cxT, cyT, 0.75, deg - halfA, deg + halfA, 5);
    const midArc = arcPts(cxT, cyT, 0.69, deg - halfA, deg + halfA, 5);
    const innerArc = arcPts(cxT, cyT, 0.52, deg - (halfA - 2), deg + (halfA - 2), 4);
    comedorRedLines.push(...poly(outerArc, false));
    comedorRedLines.push(...poly(midArc, false));
    comedorRedLines.push(...poly(innerArc, false));
    // Costados de la silla
    comedorRedLines.push(seg(outerArc[0][0], outerArc[0][1], innerArc[0][0], innerArc[0][1]));
    comedorRedLines.push(seg(
      outerArc[outerArc.length - 1][0], outerArc[outerArc.length - 1][1],
      innerArc[innerArc.length - 1][0], innerArc[innerArc.length - 1][1]
    ));
  }
  const comedorRedCircles = [cir(cxT, cyT, 0.50)];

  // 7) Comedor rectangular con 6 sillas (1.60 x 1.50 m, mesa 1.60 x 0.90 m)
  const comedorRectLines = [
    ...roundRect(0, 0.30, 1.60, 0.90, 0.03, 3)
  ];
  for (const sx of [0.14, 0.61, 1.08]) {
    // Silla superior
    comedorRectLines.push(
      ...roundRect(sx, 1.22, 0.38, 0.28, 0.03, 3),
      seg(sx + 0.02, 1.44, sx + 0.36, 1.44)
    );
    // Silla inferior
    comedorRectLines.push(
      ...roundRect(sx, 0.00, 0.38, 0.28, 0.03, 3),
      seg(sx + 0.02, 0.06, sx + 0.36, 0.06)
    );
  }

  // 8) Sofá de 3 plazas (2.00 x 0.80 m)
  const sofa3Lines = [
    ...rect(0, 0, 2.00, 0.80),
    // Apoyabrazos completos de fondo a frente
    seg(0.14, 0, 0.14, 0.80),
    seg(1.86, 0, 1.86, 0.80),
    // Respaldo y frente de cojines
    seg(0.14, 0.16, 1.86, 0.16),
    seg(0.14, 0.74, 1.86, 0.74),
    // 3 cojines iguales
    seg(0.7133, 0.16, 0.7133, 0.74),
    seg(1.2867, 0.16, 1.2867, 0.74)
  ];

  // 9) Sillón individual (0.85 x 0.80 m)
  const sillon1Lines = [
    ...rect(0, 0, 0.85, 0.80),
    seg(0.14, 0, 0.14, 0.80),
    seg(0.71, 0, 0.71, 0.80),
    seg(0.14, 0.16, 0.71, 0.16),
    seg(0.14, 0.74, 0.71, 0.74)
  ];

  // 10) Mesa de centro (1.00 x 0.60 m)
  const mesaCentroLines = [
    ...roundRect(0, 0, 1.00, 0.60, 0.04, 3),
    ...roundRect(0.06, 0.06, 0.88, 0.48, 0.02, 3)
  ];

  // 11) Lavatorio / Lavamanos (0.50 x 0.45 m)
  const lavatorioOuterPts = [
    [0, 0.45],
    [0.50, 0.45],
    ...arcPts(0.42, 0.08, 0.08, 0, -90, 4),
    ...arcPts(0.08, 0.08, 0.08, -90, -180, 4)
  ];
  const lavatorioLines = [
    ...poly(lavatorioOuterPts, true),
    ...roundRect(0.06, 0.06, 0.38, 0.28, 0.07, 4),
    seg(0.25, 0.43, 0.25, 0.33)
  ];
  const lavatorioCircles = [
    cir(0.25, 0.20, 0.022),
    cir(0.25, 0.405, 0.015)
  ];

  // 12) Inodoro sanitario estilizado (0.45 x 0.70 m)
  const bowlOuter = [[0.37, 0.50]];
  const bowlInner = [];
  for (let i = 0; i <= 16; i++) {
    const a = (38 - 256 * (i / 16)) * Math.PI / 180;
    const px = 0.225 + Math.cos(a) * 0.185;
    const py = Math.min(0.50, 0.26 + Math.sin(a) * 0.26);
    bowlOuter.push([px, py]);
  }
  bowlOuter.push([0.08, 0.50]);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    bowlInner.push([0.225 + Math.cos(a) * 0.125, 0.24 + Math.sin(a) * 0.18]);
  }
  const inodoroCadLines = [
    ...roundRect(0.00, 0.50, 0.45, 0.20, 0.035, 3),
    ...poly(bowlOuter, false),
    ...poly(bowlInner, true)
  ];
  const inodoroCadCircles = [
    cir(0.225, 0.60, 0.022)
  ];

  // 13) Ducha (0.90 x 0.90 m) con pendientes hacia el desagüe
  const drX = 0.22, drY = 0.68, drR = 0.035;
  const slopeToDrain = (px, py) => {
    const dx = drX - px, dy = drY - py;
    const d = Math.hypot(dx, dy);
    return seg(px, py, drX - (dx / d) * drR, drY - (dy / d) * drR);
  };
  const duchaLines = [
    ...rect(0, 0, 0.90, 0.90),
    ...rect(0.05, 0.05, 0.80, 0.80),
    slopeToDrain(0.05, 0.05),
    slopeToDrain(0.85, 0.05),
    slopeToDrain(0.85, 0.85),
    slopeToDrain(0.05, 0.85)
  ];
  const duchaCircles = [
    cir(drX, drY, drR)
  ];

  // 14) Cama Individual (1.00 x 1.90 m)
  const camaIndLines = [
    ...rect(0, 0, 1.00, 1.90),
    // Cabecera y piecera
    seg(0, 1.84, 1.00, 1.84),
    seg(0, 0.05, 1.00, 0.05),
    // Almohada
    ...roundRect(0.17, 1.40, 0.66, 0.36, 0.04, 3),
    // Sábana con doblez triangular
    seg(0.50, 1.30, 1.00, 1.30),
    seg(0.00, 0.80, 0.50, 0.80),
    seg(0.50, 0.80, 0.50, 1.30),
    seg(0.00, 0.80, 0.50, 1.30)
  ];

  // 15) Cama Matrimonial (1.50 x 1.90 m)
  const camaMatLines = [
    ...rect(0, 0, 1.50, 1.90),
    // Cabecera y piecera
    seg(0, 1.84, 1.50, 1.84),
    seg(0, 0.05, 1.50, 0.05),
    // 2 Almohadas
    ...roundRect(0.10, 1.40, 0.60, 0.36, 0.04, 3),
    ...roundRect(0.80, 1.40, 0.60, 0.36, 0.04, 3),
    // Sábana con doblez triangular
    seg(0.00, 1.30, 1.00, 1.30),
    seg(1.00, 0.80, 1.50, 0.80),
    seg(1.00, 0.80, 1.00, 1.30),
    seg(1.00, 1.30, 1.50, 0.80)
  ];

  // 16) Mesa de noche (0.45 x 0.45 m)
  const mesaNocheLines = [
    ...rect(0, 0, 0.45, 0.45),
    seg(0.04, 0.05, 0.41, 0.05),
    seg(0.17, 0.02, 0.28, 0.02)
  ];

  // 17) Escritorio con silla (1.20 x 1.05 m)
  const escritorioLines = [
    ...rect(0, 0.45, 1.20, 0.60),
    // Silla de oficina centrada frente al escritorio
    ...roundRect(0.37, 0.08, 0.46, 0.34, 0.05, 3),
    ...roundRect(0.37, 0.00, 0.46, 0.08, 0.03, 3),
    seg(0.37, 0.12, 0.33, 0.12),
    seg(0.33, 0.12, 0.33, 0.34),
    seg(0.33, 0.34, 0.37, 0.34),
    seg(0.83, 0.12, 0.87, 0.12),
    seg(0.87, 0.12, 0.87, 0.34),
    seg(0.87, 0.34, 0.83, 0.34)
  ];

  return [
    { id: 'blk_mob_pila_doble', name: 'Pila_Doble_105x60', category: 'Mobiliario', width: 1.05, height: 0.60, lines: pilaDobleLines, circles: pilaDobleCircles },
    { id: 'blk_mob_fregadero', name: 'Fregadero_100x55', category: 'Mobiliario', width: 1.00, height: 0.55, lines: fregaderoLines, circles: fregaderoCircles },
    { id: 'blk_mob_cocina_4d', name: 'Cocina_4_Discos_60x60', category: 'Mobiliario', width: 0.60, height: 0.60, lines: cocinaLines, circles: cocinaCircles },
    { id: 'blk_mob_refrigeradora', name: 'Refrigeradora_70x70', category: 'Mobiliario', width: 0.70, height: 0.70, lines: refriLines, circles: [] },
    { id: 'blk_mob_lavadora', name: 'Lavadora_65x65', category: 'Mobiliario', width: 0.65, height: 0.65, lines: lavadoraLines, circles: lavadoraCircles },
    { id: 'blk_mob_comedor_red4', name: 'Comedor_Redondo_4S', category: 'Mobiliario', width: 1.50, height: 1.50, lines: comedorRedLines, circles: comedorRedCircles },
    { id: 'blk_mob_comedor_rect6', name: 'Comedor_Rect_6S', category: 'Mobiliario', width: 1.60, height: 1.50, lines: comedorRectLines, circles: [] },
    { id: 'blk_mob_sofa_3p', name: 'Sofa_3P_200x80', category: 'Mobiliario', width: 2.00, height: 0.80, lines: sofa3Lines, circles: [] },
    { id: 'blk_mob_sillon_1p', name: 'Sillon_1P_85x80', category: 'Mobiliario', width: 0.85, height: 0.80, lines: sillon1Lines, circles: [] },
    { id: 'blk_mob_mesa_centro', name: 'Mesa_Centro_100x60', category: 'Mobiliario', width: 1.00, height: 0.60, lines: mesaCentroLines, circles: [] },
    { id: 'blk_mob_lavatorio', name: 'Lavatorio_50x45', category: 'Mobiliario', width: 0.50, height: 0.45, lines: lavatorioLines, circles: lavatorioCircles },
    { id: 'blk_mob_inodoro_cad', name: 'Inodoro_45x70', category: 'Mobiliario', width: 0.45, height: 0.70, lines: inodoroCadLines, circles: inodoroCadCircles },
    { id: 'blk_mob_ducha', name: 'Ducha_90x90', category: 'Mobiliario', width: 0.90, height: 0.90, lines: duchaLines, circles: duchaCircles },
    { id: 'blk_mob_cama_ind', name: 'Cama_Individual_100x190', category: 'Mobiliario', width: 1.00, height: 1.90, lines: camaIndLines, circles: [] },
    { id: 'blk_mob_cama_mat', name: 'Cama_Matrimonial_150x190', category: 'Mobiliario', width: 1.50, height: 1.90, lines: camaMatLines, circles: [] },
    { id: 'blk_mob_mesa_noche', name: 'Mesa_Noche_45x45', category: 'Mobiliario', width: 0.45, height: 0.45, lines: mesaNocheLines, circles: [] },
    { id: 'blk_mob_escritorio', name: 'Escritorio_Silla_120x105', category: 'Mobiliario', width: 1.20, height: 1.05, lines: escritorioLines, circles: [] }
  ];
}

function getDefaultBlocks() {
  return syncBlockNumbers(getDefaultFurnitureBlocks().map(b => ({ ...b, scope: 'plano' })));
}

function mergeNewDefaultFurnitureBlocks() {
  const furnitureBlocks = getDefaultFurnitureBlocks();
  let seededIds = new Set();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_BLOCKS_SEEDED);
    if (raw) seededIds = new Set(JSON.parse(raw));
  } catch (e) { }

  let addedAny = false;
  const existingIds = new Set(state.library.map(b => b.id));
  for (const blk of furnitureBlocks) {
    if (!seededIds.has(blk.id)) {
      if (!existingIds.has(blk.id)) {
        if (!addedAny && state.library.length > 0) {
          const lastExisting = state.library[state.library.length - 1];
          if (!lastExisting.hasDividerBelow) {
            lastExisting.hasDividerBelow = true;
            lastExisting.dividerColor = '#a3e635';
          }
        }
        state.library.push(blk);
        existingIds.add(blk.id);
        addedAny = true;
      }
      seededIds.add(blk.id);
    }
  }
  if (addedAny) {
    saveLibraryToStorage();
  }
  try {
    localStorage.setItem(STORAGE_KEY_BLOCKS_SEEDED, JSON.stringify([...seededIds]));
  } catch (e) { }
}

function init() {
  // Cargar bloques guardados y agregar automáticamente los nuevos bloques predefinidos de mobiliario
  try {
    const savedBlocks = localStorage.getItem(STORAGE_KEY_BLOCKS);
    if (savedBlocks) {
      state.library = syncBlockNumbers(sortBlocksByBlockNum(JSON.parse(savedBlocks)));
      mergeNewDefaultFurnitureBlocks();
      syncBlockNumbers(state.library);
    } else {
      state.library = getDefaultBlocks();
      saveLibraryToStorage();
      try {
        localStorage.setItem(
          STORAGE_KEY_BLOCKS_SEEDED,
          JSON.stringify(getDefaultFurnitureBlocks().map(b => b.id))
        );
      } catch (e) { }
    }
  } catch (e) {
    state.library = getDefaultBlocks();
  }

  // Cargar bloques guardados de Vista (en mm) si existen
  try {
    const savedVistaBlocks = localStorage.getItem(STORAGE_KEY_VISTA_BLOCKS);
    const parsedVista = savedVistaBlocks ? JSON.parse(savedVistaBlocks) : [];
    state.vistaLibrary = Array.isArray(parsedVista) ? syncBlockNumbers(sortBlocksByBlockNum(parsedVista)) : [];
  } catch (e) {
    state.vistaLibrary = [];
  }

  // Restaurar estado colapsado del panel derecho de Bloques si fue guardado
  try {
    if (localStorage.getItem(STORAGE_KEY_RIGHT_COLLAPSED) === '1') {
      state.rightSidebarCollapsed = true;
      if (rightSidebar) rightSidebar.classList.add('is-collapsed');
      const rBtn = document.getElementById('btnToggleRightSidebar');
      if (rBtn) {
        rBtn.textContent = 'chevron_left';
        rBtn.title = 'Mostrar panel de bloques';
        rBtn.setAttribute('aria-expanded', 'false');
      }
    }
  } catch (e) { }

  // Cargar escena previa desde localStorage solo si IndexedDB y OPFS no existen;
  // de lo contrario PLEStorage.hydrateOnStartup() restaura y migra sin límite de 5 MB.
  if (!PLEStorage.isIdbAvailable && !PLEStorage.isOpfsAvailable) {
    try {
      const savedScene = localStorage.getItem(STORAGE_KEY_SCENE);
      if (savedScene) {
        state.entities = JSON.parse(savedScene);
        state.planoScene.entities = state.entities;
      }
    } catch (e) {
      state.entities = [];
    }
    try {
      const savedVista = localStorage.getItem(STORAGE_KEY_VISTA_SCENE);
      if (savedVista) {
        state.vistaScene.entities = JSON.parse(savedVista);
        upgradeExistingVistaSymbolsTables(state.vistaScene.entities);
      }
    } catch (e) {
      state.vistaScene.entities = [];
    }
    try {
      const savedImgs = JSON.parse(localStorage.getItem(STORAGE_KEY_IMAGES) || 'null');
      if (savedImgs && typeof savedImgs === 'object' && !Array.isArray(savedImgs)) {
        state.embeddedImages = savedImgs;
      }
    } catch (e) { state.embeddedImages = {}; }
  }
  try {
    const savedPaper = JSON.parse(localStorage.getItem(STORAGE_KEY_VISTA_PAPER) || 'null');
    if (savedPaper && savedPaper.width > 0 && savedPaper.height > 0) {
      // Si estaba guardado en metros (<= 50), convertir a milímetros (900 x 600 mm por defecto)
      state.vistaPaperWidth = savedPaper.width <= 50 ? 900 : savedPaper.width;
      state.vistaPaperHeight = savedPaper.height <= 50 ? 600 : savedPaper.height;
      const wInp = document.getElementById('vistaPaperWidthInput');
      const hInp = document.getElementById('vistaPaperHeightInput');
      if (wInp) wInp.value = state.vistaPaperWidth;
      if (hInp) hInp.value = state.vistaPaperHeight;
    }
  } catch (e) { }
  try {
    const savedCajetin = JSON.parse(localStorage.getItem(STORAGE_KEY_VISTA_CAJETIN) || 'null');
    if (savedCajetin && typeof savedCajetin === 'object') {
      state.vistaCajetin = { ...DEFAULT_VISTA_CAJETIN, ...savedCajetin };
      if (typeof savedCajetin.dismissed === 'boolean') {
        state.vistaCajetinDismissed = savedCajetin.dismissed;
      }
    }
  } catch (e) { }
  if (state.vistaScene.entities.length > 0 && !hasVistaCajetinOnSheet(state.vistaScene.entities)) {
    state.vistaCajetin.visible = false;
  } else if (hasVistaCajetinOnSheet(state.vistaScene.entities)) {
    syncVistaCajetinStateFromEntities(state.vistaScene.entities);
    state.vistaCajetin.visible = true;
    state.vistaCajetinDismissed = false;
  }
  syncVistaCajetinInputsFromState();
  state.vistaScene.history = [PLEStorage.createHistoryEntry(state.vistaScene.entities)];
  state.vistaScene.historyIndex = 0;

  // Restaurar capas personalizadas del proyecto activo de la sesión anterior
  try {
    const savedLayers = JSON.parse(localStorage.getItem(STORAGE_KEY_PROJECT_LAYERS) || 'null');
    if (Array.isArray(savedLayers) && savedLayers.length > 0) {
      applyProjectLayersList(savedLayers, { persist: false, refreshUI: false });
    }
  } catch (e) { }

  // Restaurar ubicaciones del Tablero A (General) y TA por circuito de la sesión anterior
  try {
    const savedBoards = JSON.parse(localStorage.getItem(STORAGE_KEY_CABLE_CALC_BOARDS) || 'null');
    if (savedBoards && typeof restoreCableCalcBoardData === 'function') {
      restoreCableCalcBoardData(savedBoards, { persist: false });
    }
  } catch (e) { }

  // Restaurar nombre e ID del proyecto activo de la sesión anterior
  try {
    const savedMeta = JSON.parse(localStorage.getItem(STORAGE_KEY_PROJECT_META) || 'null');
    state.projectMeta = normalizeProjectMeta(savedMeta);
  } catch (e) { state.projectMeta = createDefaultProjectMeta(); }
  try {
    state.docName = localStorage.getItem(STORAGE_KEY_DOCNAME) || DEFAULT_DOC_NAME;
    state.activeProjectId = localStorage.getItem(STORAGE_KEY_ACTIVE_PROJECT_ID) || null;
  } catch (e) {
    state.docName = DEFAULT_DOC_NAME;
    state.activeProjectId = null;
  }
  state.fileHandle = null;
  state.pendingFileHandle = null;
  state.savedSnapshot = getProjectDirtySnapshot();

  // Restaurar ancho del panel izquierdo si el usuario lo ajustó
  try {
    const savedLeftW = parseInt(localStorage.getItem(STORAGE_KEY_LEFT_WIDTH), 10);
    if (!isNaN(savedLeftW)) {
      applyLeftSidebarWidth(savedLeftW, false);
    }
  } catch (e) { }

  state.history = [PLEStorage.createHistoryEntry(state.entities)];
  state.historyIndex = 0;
  state.planoScene.history = state.history;
  state.planoScene.historyIndex = 0;
  state._userMutatedBeforeHydrate = false;
  renderLayerList();
  refreshBlockCategorySelects();
  renderBlocksLibrary();
  refreshVistaSymbolPresetOptions();
  resizeCanvas();
  window.addEventListener('resize', () => {
    if (leftSidebar && leftSidebar.style.width) {
      applyLeftSidebarWidth(parseFloat(leftSidebar.style.width), false);
    }
    resizeCanvas();
  });
  setupEvents();
  updateStatusUI();
  updateDocNameUI();
  PLEStorage.hydrateOnStartup().catch(() => { });
  requestAnimationFrame(renderLoop);
}

function applyLeftSidebarWidth(widthPx, persist = false) {
  if (!leftSidebar) return DEFAULT_LEFT_SIDEBAR_WIDTH;
  const minW = 170;
  const maxW = Math.max(240, Math.min(560, window.innerWidth - 480));
  const clamped = Math.round(Math.max(minW, Math.min(maxW, widthPx)));
  leftSidebar.style.width = `${clamped}px`;
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY_LEFT_WIDTH, String(clamped));
    } catch (e) { }
  }
  return clamped;
}

function setupLeftSidebarResizer() {
  if (!leftSidebar || !leftSidebarResizer) return;
  let isResizing = false;
  let startX = 0;
  let startWidth = DEFAULT_LEFT_SIDEBAR_WIDTH;

  leftSidebarResizer.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    e.preventDefault();
    isResizing = true;
    startX = e.clientX;
    startWidth = leftSidebar.getBoundingClientRect().width;
    leftSidebarResizer.classList.add('resizing');
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  });

  window.addEventListener('mousemove', e => {
    if (!isResizing) return;
    applyLeftSidebarWidth(startWidth + (e.clientX - startX), false);
    resizeCanvas();
  });

  const stopResizing = () => {
    if (!isResizing) return;
    isResizing = false;
    leftSidebarResizer.classList.remove('resizing');
    document.body.style.cursor = '';
    document.body.style.userSelect = '';
    applyLeftSidebarWidth(leftSidebar.getBoundingClientRect().width, true);
    resizeCanvas();
  };

  window.addEventListener('mouseup', stopResizing);
  window.addEventListener('blur', stopResizing);

  leftSidebarResizer.addEventListener('dblclick', () => {
    applyLeftSidebarWidth(DEFAULT_LEFT_SIDEBAR_WIDTH, true);
    resizeCanvas();
    showToast('↔️ Ancho del panel izquierdo restablecido');
  });
}

function setLeftSidebarCollapsed(collapsed) {
  state.leftSidebarCollapsed = Boolean(collapsed);
  if (leftSidebar) leftSidebar.classList.toggle('is-collapsed', state.leftSidebarCollapsed);
  if (leftSidebarResizer) leftSidebarResizer.classList.toggle('is-collapsed', state.leftSidebarCollapsed);
  const toggleBtn = document.getElementById('btnToggleLeftSidebar');
  if (toggleBtn) {
    toggleBtn.textContent = state.leftSidebarCollapsed ? 'chevron_right' : 'chevron_left';
    toggleBtn.title = state.leftSidebarCollapsed
      ? 'Mostrar panel de herramientas'
      : 'Esconder panel de herramientas';
    toggleBtn.setAttribute('aria-expanded', String(!state.leftSidebarCollapsed));
  }
  resizeCanvas();
  if (typeof positionInlineCellEditor === 'function') {
    positionInlineCellEditor();
  }
  updateStatusUI();
}

function setRightSidebarCollapsed(collapsed) {
  state.rightSidebarCollapsed = Boolean(collapsed);
  if (rightSidebar) rightSidebar.classList.toggle('is-collapsed', state.rightSidebarCollapsed);
  const toggleBtn = document.getElementById('btnToggleRightSidebar');
  if (toggleBtn) {
    toggleBtn.textContent = state.rightSidebarCollapsed ? 'chevron_left' : 'chevron_right';
    toggleBtn.title = state.rightSidebarCollapsed
      ? 'Mostrar panel de bloques'
      : 'Esconder panel de bloques';
    toggleBtn.setAttribute('aria-expanded', String(!state.rightSidebarCollapsed));
  }
  try {
    localStorage.setItem(STORAGE_KEY_RIGHT_COLLAPSED, state.rightSidebarCollapsed ? '1' : '0');
  } catch (e) { }
  resizeCanvas();
  if (typeof positionInlineCellEditor === 'function') {
    positionInlineCellEditor();
  }
  updateStatusUI();
}

function getActiveBlockLibrary() {
  return state.workspaceMode === 'vista' ? state.vistaLibrary : state.library;
}

function setActiveBlockLibrary(nextArr) {
  const safe = Array.isArray(nextArr) ? nextArr : [];
  if (state.workspaceMode === 'vista') {
    state.vistaLibrary = safe;
  } else {
    state.library = safe;
  }
}

function findBlockDefById(blockId) {
  if (!blockId) return null;
  const primary = getActiveBlockLibrary();
  const hit = primary.find(b => b && b.id === blockId);
  if (hit) return hit;
  const secondary = state.workspaceMode === 'vista' ? state.library : state.vistaLibrary;
  return (Array.isArray(secondary) ? secondary.find(b => b && b.id === blockId) : null) || null;
}

function syncBlockNumbers(arr, scope = null) {
  if (!Array.isArray(arr)) return [];
  arr.forEach((blk, idx) => {
    if (blk && typeof blk === 'object') {
      blk.block_num = idx + 1;
      if (scope) blk.scope = scope;
    }
  });
  return arr;
}

function sortBlocksByBlockNum(arr) {
  if (!Array.isArray(arr)) return [];
  return arr
    .map((blk, originalIdx) => ({ blk, originalIdx }))
    .sort((a, b) => {
      const na = (a.blk && a.blk.block_num !== undefined && a.blk.block_num !== null && Number.isFinite(Number(a.blk.block_num)))
        ? Number(a.blk.block_num)
        : (1e9 + a.originalIdx);
      const nb = (b.blk && b.blk.block_num !== undefined && b.blk.block_num !== null && Number.isFinite(Number(b.blk.block_num)))
        ? Number(b.blk.block_num)
        : (1e9 + b.originalIdx);
      if (na !== nb) return na - nb;
      return a.originalIdx - b.originalIdx;
    })
    .map(x => x.blk);
}

function saveLibraryToStorage() {
  syncBlockNumbers(state.library, 'plano');
  try {
    localStorage.setItem(STORAGE_KEY_BLOCKS, JSON.stringify(state.library));
  } catch (e) {
    PLEStorage.backupBlocksToIDB('plano', state.library).catch(() => { });
  }
}

function saveVistaLibraryToStorage() {
  syncBlockNumbers(state.vistaLibrary, 'vista');
  try {
    localStorage.setItem(STORAGE_KEY_VISTA_BLOCKS, JSON.stringify(state.vistaLibrary));
  } catch (e) {
    PLEStorage.backupBlocksToIDB('vista', state.vistaLibrary).catch(() => { });
  }
}

function saveActiveBlockLibraryToStorage() {
  if (state.workspaceMode === 'vista') {
    saveVistaLibraryToStorage();
  } else {
    saveLibraryToStorage();
  }
}

function saveSceneToStorage() {
  if (state.workspaceMode === 'vista') {
    state.vistaScene.entities = state.entities;
  } else {
    state.planoScene.entities = state.entities;
  }
  if (PLEStorage.isIdbAvailable || PLEStorage.isOpfsAvailable) {
    PLEStorage.scheduleSessionPersist();
  } else {
    try {
      if (state.workspaceMode === 'vista') {
        localStorage.setItem(STORAGE_KEY_VISTA_SCENE, JSON.stringify(state.entities));
      } else {
        localStorage.setItem(STORAGE_KEY_SCENE, JSON.stringify(state.entities));
      }
    } catch (e) { }
  }
}

function getActiveUnitSuffix() {
  return state.workspaceMode === 'vista' ? 'mm' : 'm';
}

function updateGridSelectOptionsForMode(mode) {
  const sel = document.getElementById('gridSizeSelect');
  const lbl = document.getElementById('gridSizeToolbarLabel');
  const distLbl = document.getElementById('dynamicDistLabel');
  const unitX = document.getElementById('statusUnitX');
  const unitY = document.getElementById('statusUnitY');
  const isVista = mode === 'vista';

  if (lbl) lbl.textContent = isVista ? 'Cuadrícula (mm):' : 'Cuadrícula (m):';
  if (distLbl) distLbl.textContent = isVista ? 'Dist (mm):' : 'Dist (m):';
  if (unitX) unitX.textContent = isVista ? 'mm' : 'm';
  if (unitY) unitY.textContent = isVista ? 'mm' : 'm';

  const textHInput = document.getElementById('textHeightInput');
  if (textHInput) {
    textHInput.value = isVista ? '3.5' : '0.12';
    textHInput.step = isVista ? '0.5' : '0.01';
  }

  if (!sel) return;
  const options = isVista
    ? [
      { v: 0.1, t: '0.1 mm' },
      { v: 0.5, t: '0.5 mm' },
      { v: 1, t: '1 mm' },
      { v: 2, t: '2 mm' },
      { v: 5, t: '5 mm' },
      { v: 10, t: '10 mm (1 cm)' },
      { v: 20, t: '20 mm (2 cm)' },
      { v: 50, t: '50 mm (5 cm)' },
      { v: 100, t: '100 mm (10 cm)' }
    ]
    : [
      { v: 0.001, t: '0.001 m (1 mm)' },
      { v: 0.01, t: '0.01 m (1 cm)' },
      { v: 0.02, t: '0.02 m (2 cm)' },
      { v: 0.05, t: '0.05 m (5 cm)' },
      { v: 0.1, t: '0.10 m (10 cm)' },
      { v: 0.15, t: '0.15 m (15 cm)' },
      { v: 0.2, t: '0.20 m (20 cm)' },
      { v: 0.25, t: '0.25 m (25 cm)' },
      { v: 0.5, t: '0.50 m (50 cm)' },
      { v: 1, t: '1.00 m (1 m)' }
    ];
  sel.innerHTML = options.map(o => `<option value="${o.v}">${o.t}</option>`).join('');
  const match = options.find(o => Math.abs(o.v - state.gridSize) < 1e-6);
  sel.value = String(match ? match.v : (isVista ? 5 : 0.01));
  state.gridSize = parseFloat(sel.value);
}

function fitVistaPaperInView(showMsg = true) {
  const w = Math.max(10, state.vistaPaperWidth || 900);
  const h = Math.max(10, state.vistaPaperHeight || 600);
  state.camX = w * 0.5;
  state.camY = h * 0.5;
  const cw = Math.max(300, getCanvasCssWidth());
  const ch = Math.max(240, getCanvasCssHeight());
  const fitZoom = Math.min((cw * 0.82) / w, (ch * 0.80) / h);
  state.pixelsPerMeter = Math.min(40000, Math.max(0.05, fitZoom));
  state.vistaCameraFitted = true;
  updateStatusUI();
  if (showMsg) {
    showToast(`📄 Hoja encuadrada (${w.toFixed(0)} mm × ${h.toFixed(0)} mm)`);
  }
}

function switchWorkspaceMode(targetMode) {
  if (targetMode !== 'plano' && targetMode !== 'vista') return;
  if (state.workspaceMode === targetMode) return;

  closeInlineCellEditor(true);

  // Guardar el estado actual (Plano o Vista)
  const currentSlot = state.workspaceMode === 'vista' ? state.vistaScene : state.planoScene;
  currentSlot.entities = state.entities;
  currentSlot.history = state.history;
  currentSlot.historyIndex = state.historyIndex;
  currentSlot.camX = state.camX;
  currentSlot.camY = state.camY;
  currentSlot.pixelsPerMeter = state.pixelsPerMeter;
  currentSlot.gridSize = state.gridSize;

  // Si salimos de Plano con elementos seleccionados, pre-copiarlos automáticamente al portapapeles vectorial
  // para que al entrar a Vista el usuario pueda pegarlos directamente si lo desea.
  if (state.workspaceMode === 'plano' && state.selectedIds.size > 0) {
    copySelectionToVectorClipboard(true);
  }

  // Cargar el nuevo modo
  state.workspaceMode = targetMode;
  const nextSlot = targetMode === 'vista' ? state.vistaScene : state.planoScene;
  state.entities = nextSlot.entities || [];
  if (targetMode === 'vista') {
    upgradeExistingVistaSymbolsTables(state.entities);
    if (state.entities.length === 0 && !state.vistaCajetinDismissed && state.vistaCajetin.visible) {
      upsertVistaCajetinOnSheet({ pushToHistory: false, selectGroup: false });
      if (!nextSlot.history || nextSlot.history.length <= 1) {
        PLEStorage.disposeHistoryArray(nextSlot.history);
        nextSlot.history = [PLEStorage.createHistoryEntry(state.entities)];
        nextSlot.historyIndex = 0;
      }
      saveSceneToStorage();
    } else if (hasVistaCajetinOnSheet(state.entities)) {
      syncVistaCajetinStateFromEntities(state.entities);
    }
    syncVistaCajetinInputsFromState();
    updateVistaCajetinUIState();
  }
  state.history = nextSlot.history && nextSlot.history.length > 0
    ? nextSlot.history.map(item => PLEStorage.normalizeHistoryEntry(item))
    : [PLEStorage.createHistoryEntry(state.entities)];
  nextSlot.history = state.history;
  state.historyIndex = nextSlot.historyIndex >= 0 ? nextSlot.historyIndex : state.history.length - 1;
  PLEStorage.scheduleHistoryCompaction();
  state.camX = nextSlot.camX;
  state.camY = nextSlot.camY;
  state.pixelsPerMeter = nextSlot.pixelsPerMeter;
  state.gridSize = nextSlot.gridSize || (targetMode === 'vista' ? 5 : 0.01);
  state.selectedIds.clear();
  state.lastActiveTableGroupId = null;
  state.lastActiveTableRowY = null;

  updateGridSelectOptionsForMode(targetMode);
  refreshVistaSymbolPresetOptions();

  // Actualizar pestañas del switch en el Header
  document.getElementById('btnModePlano').classList.toggle('active', targetMode === 'plano');
  document.getElementById('btnModeVista').classList.toggle('active', targetMode === 'vista');

  // Mostrar/ocultar herramientas de Plano vs Vista; el panel derecho de Bloques está disponible en ambos (Plano y Vista)
  document.getElementById('planoToolsSection').style.display = targetMode === 'plano' ? 'block' : 'none';
  document.getElementById('vistaToolsSection').style.display = targetMode === 'vista' ? 'block' : 'none';
  if (rightSidebar) {
    rightSidebar.style.display = 'flex';
    rightSidebar.classList.toggle('is-collapsed', Boolean(state.rightSidebarCollapsed));
  }

  const clearBtn = document.getElementById('btnClearCanvas');
  if (clearBtn) {
    clearBtn.innerHTML = targetMode === 'vista'
      ? `${msIcon('cleaning_services')} Limpiar Vista`
      : `${msIcon('cleaning_services')} Limpiar Plano`;
  }

  const printBtn = document.getElementById('btnPrintVistaPDF');
  if (printBtn) {
    printBtn.style.display = targetMode === 'vista' ? 'inline-flex' : 'none';
  }

  const pasteBtn = document.getElementById('toolVistaPaste');
  if (pasteBtn) {
    pasteBtn.style.display = targetMode === 'vista' ? '' : 'none';
  }

  resizeCanvas();
  setTool('select');
  if (typeof syncAllLinkedTextEntities === 'function') syncAllLinkedTextEntities();
  if (targetMode === 'vista' && !state.vistaCameraFitted) {
    fitVistaPaperInView(false);
  }
  updateVistaTableQuickBarUI();
  updateStatusUI();
}

function replaceCurrentHistorySnapshot() {
  state._userMutatedBeforeHydrate = true;
  if (state.history.length > 0 && state.historyIndex >= 0) {
    PLEStorage.disposeHistoryEntry(state.history[state.historyIndex]);
    state.history[state.historyIndex] = PLEStorage.createHistoryEntry(state.entities);
  }
  saveSceneToStorage();
  updateDocNameUI();
}

function pushHistoryToSlot(slot) {
  if (!slot) return;
  state._userMutatedBeforeHydrate = true;
  if (!Array.isArray(slot.history)) slot.history = [];
  const nextEntry = PLEStorage.createHistoryEntry(slot.entities || []);
  const curIdx = typeof slot.historyIndex === 'number' ? slot.historyIndex : (slot.history.length - 1);
  if (curIdx >= 0 && slot.history[curIdx] && slot.history[curIdx].hash === nextEntry.hash) return;
  if (curIdx + 1 < slot.history.length) {
    PLEStorage.disposeHistoryArray(slot.history.slice(curIdx + 1));
    slot.history = slot.history.slice(0, curIdx + 1);
  }
  slot.history.push(nextEntry);
  if (slot.history.length > PLEStorage.MAX_HISTORY_ENTRIES) {
    PLEStorage.disposeHistoryEntry(slot.history.shift());
  }
  slot.historyIndex = slot.history.length - 1;
  PLEStorage.scheduleHistoryCompaction();
}

function pushHistory() {
  state._userMutatedBeforeHydrate = true;
  if (typeof syncAllLinkedTextEntities === 'function') {
    const synced = syncAllLinkedTextEntities();
    if (synced && typeof saveInactiveSceneToStorage === 'function') {
      saveInactiveSceneToStorage();
    }
  }
  const nextHash = PLEStorage.computeEntitiesHash(state.entities);
  const curEntry = (state.historyIndex >= 0 && state.history[state.historyIndex]) ? state.history[state.historyIndex] : null;
  if (curEntry && curEntry.hash === nextHash) {
    if (typeof curEntry.raw === 'string' && curEntry.raw === JSON.stringify(state.entities)) return;
    if (typeof curEntry.raw !== 'string') return;
  }
  const nextEntry = PLEStorage.createHistoryEntry(state.entities);
  if (state.historyIndex + 1 < state.history.length) {
    PLEStorage.disposeHistoryArray(state.history.slice(state.historyIndex + 1));
    state.history = state.history.slice(0, state.historyIndex + 1);
  }
  state.history.push(nextEntry);
  if (state.history.length > PLEStorage.MAX_HISTORY_ENTRIES) {
    PLEStorage.disposeHistoryEntry(state.history.shift());
  }
  state.historyIndex = state.history.length - 1;
  saveSceneToStorage();
  PLEStorage.scheduleHistoryCompaction();
  updateStatusUI();
  updateDocNameUI();
}

function finalizeUndoRedoState(label) {
  state._userMutatedBeforeHydrate = true;
  state.selectedIds.clear();
  if (typeof syncAllLinkedTextEntities === 'function') syncAllLinkedTextEntities();
  saveSceneToStorage();
  if (state.workspaceMode === 'vista') {
    if (hasVistaCajetinOnSheet(state.entities)) {
      syncVistaCajetinStateFromEntities(state.entities);
      syncVistaCajetinInputsFromState();
    }
    updateVistaCajetinUIState();
  }
  PLEStorage.scheduleHistoryCompaction();
  updateStatusUI();
  updateDocNameUI();
  updateVistaTableQuickBarUI();
  showToast(label);
}

async function undo() {
  if (state.historyIndex <= 0 || PLEStorage.isHistoryOpInFlight) return;
  const targetIdx = state.historyIndex - 1;
  const targetEntry = state.history[targetIdx];
  if (!targetEntry) return;
  if (typeof targetEntry === 'string') {
    state.historyIndex = targetIdx;
    state.entities = JSON.parse(targetEntry);
    finalizeUndoRedoState('Deshacer');
    return;
  }
  if (typeof targetEntry.raw === 'string') {
    state.historyIndex = targetIdx;
    state.entities = JSON.parse(targetEntry.raw);
    finalizeUndoRedoState('Deshacer');
    return;
  }
  PLEStorage.setHistoryOpInFlight(true);
  try {
    const text = await PLEStorage.resolveHistoryEntryText(targetEntry);
    targetEntry.raw = text;
    state.historyIndex = targetIdx;
    state.entities = JSON.parse(text);
    finalizeUndoRedoState('Deshacer');
  } finally {
    PLEStorage.setHistoryOpInFlight(false);
  }
}

async function redo() {
  if (state.historyIndex >= state.history.length - 1 || PLEStorage.isHistoryOpInFlight) return;
  const targetIdx = state.historyIndex + 1;
  const targetEntry = state.history[targetIdx];
  if (!targetEntry) return;
  if (typeof targetEntry === 'string') {
    state.historyIndex = targetIdx;
    state.entities = JSON.parse(targetEntry);
    finalizeUndoRedoState('Rehacer');
    return;
  }
  if (typeof targetEntry.raw === 'string') {
    state.historyIndex = targetIdx;
    state.entities = JSON.parse(targetEntry.raw);
    finalizeUndoRedoState('Rehacer');
    return;
  }
  PLEStorage.setHistoryOpInFlight(true);
  try {
    const text = await PLEStorage.resolveHistoryEntryText(targetEntry);
    targetEntry.raw = text;
    state.historyIndex = targetIdx;
    state.entities = JSON.parse(text);
    finalizeUndoRedoState('Rehacer');
  } finally {
    PLEStorage.setHistoryOpInFlight(false);
  }
}

