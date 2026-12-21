/*************************************************************************
 * ELECCON CAD - MOTOR PRINCIPAL (Exportación DXF / .ple)
 *************************************************************************/

const STORAGE_KEY_BLOCKS = 'cad_grid_studio_blocks_v1';
const STORAGE_KEY_VISTA_BLOCKS = 'eleccon_cad_vista_blocks_v1';
const STORAGE_KEY_RIGHT_COLLAPSED = 'eleccon_cad_right_collapsed_v1';
const STORAGE_KEY_BLOCKS_SEEDED = 'cad_grid_studio_blocks_seeded_v1';
const STORAGE_KEY_SCENE = 'cad_grid_studio_scene_v1';
const STORAGE_KEY_VISTA_SCENE = 'cad_grid_studio_vista_scene_v1';
const STORAGE_KEY_VISTA_PAPER = 'cad_grid_studio_vista_paper_v1';
const STORAGE_KEY_VISTA_CAJETIN = 'cad_grid_studio_vista_cajetin_v1';
const STORAGE_KEY_DOCNAME = 'cad_grid_studio_docname_v1';
const STORAGE_KEY_PROJECTS_INDEX = 'cad_grid_studio_projects_index_v1';
const STORAGE_KEY_PROJECT_PREFIX = 'cad_grid_studio_proj_v1_';
const STORAGE_KEY_ACTIVE_PROJECT_ID = 'cad_grid_studio_active_proj_id_v1';
const STORAGE_KEY_IMAGES = 'cad_grid_studio_images_v1';
const STORAGE_KEY_PROJECT_META = 'cad_grid_studio_project_meta_v1';
const STORAGE_KEY_PROJECT_LAYERS = 'eleccon_cad_project_layers_v1';
const STORAGE_KEY_CABLE_CALC_BOARDS = 'eleccon_cad_cable_calc_boards_v1';
const STORAGE_KEY_GDRIVE_CONFIG = 'eleccon_cad_gdrive_config_v1';
const STORAGE_KEY_GDRIVE_LINK = 'eleccon_cad_gdrive_link_v1';
const STORAGE_KEY_LEFT_WIDTH = 'cad_grid_studio_left_width_v1';
const DEFAULT_LEFT_SIDEBAR_WIDTH = 225;
const DEFAULT_DOC_NAME = 'Sin título';
const DEFAULT_SAVE_FILENAME = 'Plano_Nuevo.ple';
const PLE_FORMAT_ID = 'PLE';
const PLE_FORMAT_VERSION = '1.0';
const PLE_SOFTWARE_NAME = 'ELECCON CAD';

function msIcon(name, extraClass = '') {
  const cls = extraClass ? `material-symbols-outlined ms-icon ${extraClass}` : 'material-symbols-outlined ms-icon';
  return `<span class="${cls}" aria-hidden="true">${name}</span>`;
}

const DEFAULT_VISTA_CAJETIN = {
  visible: true,
  showCoords: true,
  proyecto: 'ACOMETIDA - CASA - JULIO CESAR',
  propietario: 'JULIO CESAR GARCIA DELGADO',
  identificacion: '2-0629-0411',
  catastro: 'A-769982-2002',
  profesional: 'EMMANUEL CARBALLO VARGAS IE-42857',
  contenido: '-DIAGRAMA UNIFILAR\n-CENTRO DE CARGA GENERAL\n-NOTAS ELECTRICAS',
  distrito: '01 UPALA',
  canton: '13 UPALA',
  provincia: '02 ALAJUELA',
  fecha: '16/11/2026',
  lamina: 'EC-3-0',
  bottomNote: ''
};

// Las 5 fuentes más utilizadas en AutoCAD (sincronizadas 1:1 entre lienzo, PDF TrueType embebido y STYLE en DXF)
const AUTOCAD_FONTS = {
  RomanS: { key: 'RomanS', css: "400 {px}px 'ELECCON-RomanS', 'Century Gothic', 'Segoe UI', Arial, sans-serif", dxfStyle: 'ROMANS', dxfFile: 'romans.shx' },
  Arial: { key: 'Arial', css: "400 {px}px 'ELECCON-Arial', Arial, Helvetica, sans-serif", dxfStyle: 'ARIAL', dxfFile: 'arial.ttf' },
  Simplex: { key: 'Simplex', css: "400 {px}px 'ELECCON-Simplex', Consolas, 'Lucida Console', monospace", dxfStyle: 'SIMPLEX', dxfFile: 'simplex.shx' },
  ISOCP: { key: 'ISOCP', css: "400 {px}px 'ELECCON-ISOCP', 'Bahnschrift', 'Trebuchet MS', sans-serif", dxfStyle: 'ISOCP', dxfFile: 'isocp.shx' },
  Txt: { key: 'Txt', css: "400 {px}px 'ELECCON-Txt', 'Courier New', Courier, monospace", dxfStyle: 'STANDARD', dxfFile: 'txt.shx' }
};

function getAutoCADFontInfo(fontKey) {
  return AUTOCAD_FONTS[fontKey] || AUTOCAD_FONTS.Arial;
}

function getCanvasCssFont(fontKey, pxVal, bold = undefined, italic = undefined) {
  const fontInfo = getAutoCADFontInfo(fontKey || 'Arial');
  let css = fontInfo.css.replace('{px}', String(pxVal));
  if (bold === true) {
    css = css.replace(/^\d+\s+/, '700 ');
  } else if (bold === false) {
    css = css.replace(/^\d+\s+/, '400 ');
  }
  if (italic === true) {
    css = 'italic ' + css;
  }
  return css;
}

if (typeof document !== 'undefined' && document.fonts && document.fonts.ready && typeof document.fonts.ready.then === 'function') {
  document.fonts.ready.then(() => {
    if (typeof draw === 'function') draw();
  }).catch(() => { });
}

// Capas base del proyecto (cada proyecto .ple guarda sus propias capas personalizadas, colores, visibilidad, bloqueo e impresión)
const DEFAULT_LAYERS = [
  { id: 'MUROS', name: 'Muros / Paredes', color: '#ffffff', lightColor: '#111827', autoLightContrast: true, aci: 7, visible: true, locked: false, printable: true, isDefault: true },
  { id: 'PUERTAS_VENT', name: 'Puertas y Ventanas', color: '#38bdf8', lightColor: '#0284c7', autoLightContrast: true, aci: 4, visible: true, locked: false, printable: true, isDefault: true },
  { id: 'MOBILIARIO', name: 'Mobiliario / Fijos', color: '#a3e635', lightColor: '#15803d', autoLightContrast: true, aci: 3, visible: true, locked: false, printable: true, isDefault: true },
  { id: 'ELECTRICO', name: 'Eléctrico / Red', color: '#facc15', lightColor: '#d97706', autoLightContrast: true, aci: 2, visible: true, locked: false, printable: true, isDefault: true },
  { id: 'ESTRUCTURA', name: 'Columnas / Ejes', color: '#f472b6', lightColor: '#be185d', autoLightContrast: true, aci: 6, visible: true, locked: false, printable: true, isDefault: true },
  { id: 'COTAS_AUX', name: 'Auxiliar / Terreno', color: '#94a3b8', lightColor: '#475569', autoLightContrast: true, aci: 8, visible: true, locked: false, printable: true, isDefault: true }
];

const CLASSIC_BLOCK_CATEGORIES = [
  { value: 'Arquitectura', label: 'Arquitectura (Muros, Puertas, Ventanas)', defaultLayerId: 'MUROS' },
  { value: 'Mobiliario', label: 'Mobiliario / Baños / Cocina', defaultLayerId: 'MOBILIARIO' },
  { value: 'Eléctrico', label: 'Eléctrico / Simbología', defaultLayerId: 'ELECTRICO' },
  { value: 'Estructura', label: 'Estructura (Columnas, Módulos)', defaultLayerId: 'ESTRUCTURA' },
  { value: 'Habitaciones', label: 'Habitaciones / Módulos Completos', defaultLayerId: 'MUROS' }
];

const LAYER_COLOR_PRESETS = [
  '#ffffff', '#f87171', '#fb923c', '#facc15', '#a3e635', '#22c55e',
  '#2dd4bf', '#38bdf8', '#60a5fa', '#a78bfa', '#f472b6', '#94a3b8'
];

const LAYERS = DEFAULT_LAYERS.map(l => ({ ...l }));

function normalizeHexColor(raw, fallback = '#38bdf8') {
  const s = String(raw || '').trim();
  if (/^#[0-9a-fA-F]{6}$/.test(s)) return s.toLowerCase();
  if (/^#[0-9a-fA-F]{3}$/.test(s)) {
    return ('#' + s[1] + s[1] + s[2] + s[2] + s[3] + s[3]).toLowerCase();
  }
  return fallback;
}

function hexToRgbTuple(hex) {
  const h = normalizeHexColor(hex, '#ffffff').slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16)
  ];
}

function rgbTupleToHex(r, g, b) {
  const clamp = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(r)}${clamp(g)}${clamp(b)}`;
}

function computeAutoLightColor(hex) {
  const clean = normalizeHexColor(hex, '#ffffff');
  if (clean === '#ffffff' || clean === '#f8fafc' || clean === '#e6edf3') return '#111827';
  const [r, g, b] = hexToRgbTuple(clean);
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum <= 0.56) return clean;
  // Oscurecer colores muy claros para buena legibilidad sobre papel blanco y PDF
  const factor = lum > 0.85 ? 0.42 : (lum > 0.72 ? 0.58 : 0.70);
  return rgbTupleToHex(r * factor, g * factor, b * factor);
}

function hexToNearestAutoCADACI(hex) {
  const [r, g, b] = hexToRgbTuple(hex);
  const palette = [
    [1, 255, 0, 0], [2, 255, 255, 0], [3, 0, 255, 0], [4, 0, 255, 255],
    [5, 0, 0, 255], [6, 255, 0, 255], [7, 255, 255, 255], [8, 128, 128, 128],
    [9, 192, 192, 192], [30, 255, 127, 0], [40, 255, 191, 0], [90, 63, 255, 0],
    [140, 0, 127, 255], [200, 127, 0, 255], [220, 255, 0, 127]
  ];
  let bestAci = 7;
  let bestDist = Infinity;
  for (const [aci, pr, pg, pb] of palette) {
    const d = (r - pr) ** 2 + (g - pg) ** 2 + (b - pb) ** 2;
    if (d < bestDist) {
      bestDist = d;
      bestAci = aci;
    }
  }
  return bestAci;
}

function generateUniqueLayerId(name, existingList = LAYERS) {
  const baseRaw = String(name || 'CAPA')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 22) || 'CAPA';
  const base = /^[0-9]/.test(baseRaw) ? `C_${baseRaw}` : baseRaw;
  const used = new Set((existingList || []).map(l => String(l.id || '').toUpperCase()));
  if (!used.has(base)) return base;
  let n = 2;
  while (used.has(`${base}_${n}`)) n++;
  return `${base}_${n}`;
}

function normalizeLayerDefinition(raw, fallbackIdx = 0) {
  if (!raw || typeof raw !== 'object') return null;
  const defMatch = DEFAULT_LAYERS.find(d => d.id === raw.id);
  const id = String(raw.id || '').trim() || generateUniqueLayerId(raw.name || `CAPA_${fallbackIdx + 1}`, []);
  const name = String(raw.name || (defMatch ? defMatch.name : id)).trim() || id;
  const color = normalizeHexColor(raw.color, defMatch ? defMatch.color : '#38bdf8');
  const autoLightContrast = raw.autoLightContrast !== undefined
    ? !!raw.autoLightContrast
    : true;
  const lightColor = autoLightContrast
    ? (defMatch && color === defMatch.color ? defMatch.lightColor : computeAutoLightColor(color))
    : normalizeHexColor(raw.lightColor || color, color);
  const aci = Number.isFinite(Number(raw.aci)) && Number(raw.aci) > 0
    ? Math.round(Number(raw.aci))
    : hexToNearestAutoCADACI(color);
  return {
    id,
    name,
    color,
    lightColor,
    autoLightContrast,
    aci,
    visible: raw.visible !== false,
    locked: !!raw.locked,
    printable: raw.printable !== false,
    isDefault: Boolean(defMatch || raw.isDefault)
  };
}

function serializeProjectLayers() {
  return LAYERS.map(l => ({
    id: l.id,
    name: l.name,
    color: l.color,
    lightColor: l.lightColor,
    autoLightContrast: l.autoLightContrast !== false,
    aci: l.aci,
    visible: l.visible !== false,
    locked: !!l.locked,
    printable: l.printable !== false,
    isDefault: !!l.isDefault
  }));
}

function saveProjectLayersToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY_PROJECT_LAYERS, JSON.stringify(serializeProjectLayers()));
  } catch (e) { }
}

function applyProjectLayersList(rawList, { persist = true, refreshUI = true } = {}) {
  const next = [];
  const seen = new Set();
  if (Array.isArray(rawList) && rawList.length > 0) {
    rawList.forEach((item, idx) => {
      const norm = normalizeLayerDefinition(item, idx);
      if (norm && !seen.has(norm.id)) {
        seen.add(norm.id);
        next.push(norm);
      }
    });
  }
  // Garantizar al menos la capa base MUROS si el archivo no tenía capas
  if (next.length === 0) {
    DEFAULT_LAYERS.forEach(d => next.push({ ...d }));
  } else if (!seen.has('MUROS')) {
    next.unshift({ ...DEFAULT_LAYERS[0] });
  }
  LAYERS.splice(0, LAYERS.length, ...next);
  if (typeof state !== 'undefined' && state) {
    if (!LAYERS.some(l => l.id === state.activeLayer)) {
      state.activeLayer = LAYERS[0].id;
    }
  }
  if (persist) saveProjectLayersToStorage();
  if (refreshUI) {
    if (typeof renderLayerList === 'function') renderLayerList();
    if (typeof refreshBlockCategorySelects === 'function') refreshBlockCategorySelects();
    if (typeof renderBlocksLibrary === 'function') renderBlocksLibrary();
  }
}

function resetProjectLayersToDefault({ persist = true, refreshUI = true } = {}) {
  applyProjectLayersList(DEFAULT_LAYERS.map(l => ({ ...l })), { persist, refreshUI });
}

function getLayerById(layerId) {
  if (!layerId) return LAYERS[0] || DEFAULT_LAYERS[0];
  return LAYERS.find(item => item.id === layerId) || null;
}

function isLayerVisible(layerId) {
  const l = getLayerById(layerId);
  return l ? l.visible !== false : true;
}

function isLayerLocked(layerId) {
  const l = getLayerById(layerId);
  return l ? !!l.locked : false;
}

function isLayerPrintable(layerId) {
  const l = getLayerById(layerId);
  return l ? l.printable !== false : true;
}

function getEntityLayerId(ent) {
  if (!ent) return 'MUROS';
  if (ent.layer) return ent.layer;
  if (ent.type === 'wiring') return 'ELECTRICO';
  return 'MUROS';
}

function isEntityVisible(ent) {
  return isLayerVisible(getEntityLayerId(ent));
}

function isEntityLocked(ent) {
  return isLayerLocked(getEntityLayerId(ent));
}

function isEntityInteractive(ent) {
  return isEntityVisible(ent) && !isEntityLocked(ent);
}

function isEntityPrintable(ent) {
  const lid = getEntityLayerId(ent);
  return isLayerVisible(lid) && isLayerPrintable(lid);
}

function resolveBlockLayerId(blk) {
  if (!blk) return null;
  if (blk.layerId) {
    const direct = getLayerById(blk.layerId);
    if (direct) return direct.id;
  }
  const cat = String(blk.category || '').trim();
  if (cat) {
    const lower = cat.toLowerCase();
    const byLayer = LAYERS.find(l => l.id.toLowerCase() === lower || l.name.toLowerCase() === lower);
    if (byLayer) return byLayer.id;
  }
  return null;
}

function getBlockDisplayLayerColor(blk, forceDark = true) {
  const lid = resolveBlockLayerId(blk);
  if (lid) return getLayerColor(lid, forceDark);
  return null;
}

// Colores disponibles para las líneas separadoras entre bloques (empezando por gris)
const DIVIDER_LAYER_CYCLE = [
  DEFAULT_LAYERS.find(l => l.id === 'COTAS_AUX'),
  ...DEFAULT_LAYERS.filter(l => l.id !== 'COTAS_AUX')
].filter(Boolean);

// Estado de la aplicación
const state = {
  // Geometría del plano:
  // line:     { id, type:'line', x1, y1, x2, y2, layer }
  // circle:   { id, type:'circle', cx, cy, r, layer }
  // fill:     { id, type:'fill', shape:'polygon'|'circle', points:[{x,y}], cx, cy, r, layer }
  // blockRef: { id, type:'blockRef', blockId, x, y, rotation (grados), scaleX, scaleY, layer }
  entities: [],
  selectedIds: new Set(),

  // Biblioteca de bloques:
  // { id, name, category, width, height, lines: [...], circles: [...], fills: [...] }
  library: [],
  vistaLibrary: [],

  // Configuración activa
  activeTool: 'select', // 'select', 'line', 'rect', 'circle', 'wall', 'fill', 'move', 'copy', 'measure', 'pan', 'placeBlock'
  activeLayer: 'MUROS',
  gridSize: 0.01, // 0.01 metros (1 cm) por defecto
  snapGrid: true,
  snapEnds: true,
  ortho: false,
  showDims: false,
  wiringTickCount: 2,
  wiringCornerOrder: 'vh',
  wiringBoardTickCount: 2,
  gridTheme: 'dark', // 'dark' por defecto, o 'light' para tema blanco en la zona del grid

  // Cámara (Vista): world (metros) <-> screen (px)
  // En pantalla: X crece a la derecha, Y crece hacia arriba (como en AutoCAD!)
  camX: 5.0,       // centro de cámara en X (metros)
  camY: 4.0,       // centro de cámara en Y (metros)
  pixelsPerMeter: 70, // zoom

  // Estado interactivo del mouse y modificadores
  mouseWorld: { x: 0, y: 0 },
  snappedWorld: { x: 0, y: 0, snapType: null, guideAxis: null }, // 'endpoint', 'midpoint', 'grid'
  isPanning: false,
  panStartScreen: { x: 0, y: 0 },
  panStartCam: { x: 0, y: 0 },
  spacePressed: false,
  ctrlPressed: false,
  ctrlOrAltPressed: false,

  // Trazado / Herramientas en curso
  drawPoints: [], // puntos acumulados al dibujar línea/muro/rectángulo/medir
  selectionBox: null, // { x1, y1, x2, y2 } en coordenadas mundo
  moveBasePoint: null, // para mover o copiar selección
  scaleBasePoint: null, // para escalar selección estilo AutoCAD
  cotaHoverTarget: null, // objeto en caché bajo el cursor para herramienta Cota
  trimPreview: null, // vista previa del segmento a recortar bajo el cursor (herramienta Recortar)
  trimDragging: false,
  trimDragChanged: false,
  lastMouseScreen: { x: 160, y: 160 },
  leftSidebarCollapsed: false,
  rightSidebarCollapsed: false,

  // Colocación de bloque
  placingBlockId: null,
  placingRotation: 0,

  // Modo de espacio de trabajo: 'plano' (creación del plano eléctrico en m) | 'vista' (lámina en mm con dibujos y tablas)
  workspaceMode: 'plano',
  vistaPaperWidth: 900,
  vistaPaperHeight: 600,
  vistaCameraFitted: false,
  vistaCajetin: { ...DEFAULT_VISTA_CAJETIN },
  vistaCajetinDismissed: false,
  vistaImageFrameDefaultW: 120,
  vistaImageFrameDefaultH: 80,
  pendingImageFrameId: null,
  embeddedImages: {},
  projectMeta: null,
  planoScene: {
    entities: [],
    history: [],
    historyIndex: -1,
    camX: 5.0,
    camY: 4.0,
    pixelsPerMeter: 70,
    gridSize: 0.01
  },
  vistaScene: {
    entities: [],
    history: [],
    historyIndex: -1,
    camX: 450,
    camY: 300,
    pixelsPerMeter: 0.9,
    gridSize: 5
  },
  vectorClipboard: null, // { items: [...], width, height } copiados desde Plano para pegar en Vista
  editingInlineCellId: null,
  editingInlineInitialRaw: null,
  editingTextId: null,
  editingTextPendingCellLink: undefined,
  cellLinkPicker: null, // { targetTextId, targetScope, prevTool, draftFont, draftStyle, draftHeight, draftRotation, draftText, prevPendingLink }
  lastActiveTableGroupId: null,
  lastActiveTableRowY: null,
  vistaNotesCustomWidthMm: null,
  vistaSymbolsCustomDescWidthMm: null,

  // Historial Undo/Redo
  history: [],
  historyIndex: -1,

  // Vínculo transparente al archivo .ple abierto/guardado en disco
  fileHandle: null,
  pendingFileHandle: null,
  _userMutatedBeforeHydrate: false
};

/*************************************************************************
 * PLEStorage — MOTOR INTERNO TRANSPARENTE DE STREAMING .PLE (SIN LÍMITE DE TAMAÑO)
 * - File System Access API: lectura/escritura atómica directa al archivo .ple con Ctrl+S
 * - Streams API + Base64 por bloques: abre/guarda archivos .ple grandes sin llenar RAM
 * - OPFS / IndexedDB + Gzip CompressionStream: evita el tope de 5 MB de localStorage
 * - Huella FNV-1a 64-bit: detecta cambios reales sin JSON.stringify masivos
 *************************************************************************/
const PLEStorage = (() => {
  const IDB_NAME = 'eleccon_cad_ple_store_v1';
  const IDB_VERSION = 1;
  const STORE_HANDLES = 'handles';
  const STORE_PROJECTS = 'projects';
  const STORE_SESSION = 'session';
  const STORE_BLOBS = 'blobs';
  const STORE_BLOCKS = 'blocks';

  const OPFS_DIR_IMAGES = 'eleccon_images';
  const OPFS_DIR_HISTORY = 'eleccon_history';
  const OPFS_DIR_SESSION = 'eleccon_session';
  const OPFS_DIR_TMP = 'eleccon_tmp';

  const MAX_HISTORY_ENTRIES = 50;
  const HOT_HISTORY_RADIUS = 2;
  const HISTORY_RAM_BUDGET_BYTES = 2 * 1024 * 1024;
  const STREAM_FLUSH_BYTES = 65536;
  const SESSION_SAVE_DEBOUNCE_MS = 450;

  const B64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const B64_ENC_TABLE = new Uint8Array(64);
  const B64_DEC_TABLE = new Int8Array(128).fill(-1);
  for (let i = 0; i < 64; i++) {
    const code = B64_CHARS.charCodeAt(i);
    B64_ENC_TABLE[i] = code;
    B64_DEC_TABLE[code] = i;
  }

  const caps = {
    fsaOpen: typeof window !== 'undefined' && typeof window.showOpenFilePicker === 'function',
    fsaSave: typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function',
    opfs: typeof navigator !== 'undefined' && !!(navigator.storage && typeof navigator.storage.getDirectory === 'function'),
    idb: typeof indexedDB !== 'undefined',
    streams: typeof ReadableStream === 'function' && typeof TextEncoder === 'function' && typeof TextDecoder === 'function',
    compression: typeof CompressionStream === 'function' && typeof DecompressionStream === 'function'
  };

  let idbPromise = null;
  let idbAvailable = caps.idb;
  let opfsRootPromise = null;
  let opfsAvailable = caps.opfs;
  let sessionSaveTimer = null;
  let historyCompressScheduled = false;
  let historyOpInFlight = false;
  let writeInFlight = false;
  let historySeq = 1;
  let cachedProjectsIndex = [];
  const sharedEncoder = typeof TextEncoder === 'function' ? new TextEncoder() : null;

  function formatBytes(bytes) {
    const n = Number(bytes);
    if (!Number.isFinite(n) || n < 0) return '0 B';
    if (n < 1024) return `${Math.round(n)} B`;
    if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
    return `${(n / (1024 * 1024)).toFixed(2)} MB`;
  }

  // ---------- IndexedDB ----------
  function openDB() {
    if (!idbAvailable) return Promise.resolve(null);
    if (idbPromise) return idbPromise;
    idbPromise = new Promise(resolve => {
      try {
        const req = indexedDB.open(IDB_NAME, IDB_VERSION);
        req.onupgradeneeded = ev => {
          const db = ev.target.result;
          if (!db.objectStoreNames.contains(STORE_HANDLES)) db.createObjectStore(STORE_HANDLES, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(STORE_PROJECTS)) db.createObjectStore(STORE_PROJECTS, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(STORE_SESSION)) db.createObjectStore(STORE_SESSION, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(STORE_BLOBS)) db.createObjectStore(STORE_BLOBS, { keyPath: 'id' });
          if (!db.objectStoreNames.contains(STORE_BLOCKS)) db.createObjectStore(STORE_BLOCKS, { keyPath: 'id' });
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => {
          idbAvailable = false;
          resolve(null);
        };
      } catch (e) {
        idbAvailable = false;
        resolve(null);
      }
    });
    return idbPromise;
  }

  async function idbGet(storeName, key) {
    const db = await openDB();
    if (!db) return null;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).get(key);
        req.onsuccess = () => resolve(req.result !== undefined ? req.result : null);
        req.onerror = () => resolve(null);
      } catch (e) {
        resolve(null);
      }
    });
  }

  async function idbPut(storeName, record) {
    const db = await openDB();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).put(record);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
        tx.onabort = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  async function idbDelete(storeName, key) {
    const db = await openDB();
    if (!db) return false;
    return new Promise(resolve => {
      try {
        const tx = db.transaction(storeName, 'readwrite');
        tx.objectStore(storeName).delete(key);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => resolve(false);
      } catch (e) {
        resolve(false);
      }
    });
  }

  async function idbGetAll(storeName) {
    const db = await openDB();
    if (!db) return [];
    return new Promise(resolve => {
      try {
        const tx = db.transaction(storeName, 'readonly');
        const req = tx.objectStore(storeName).getAll();
        req.onsuccess = () => resolve(Array.isArray(req.result) ? req.result : []);
        req.onerror = () => resolve([]);
      } catch (e) {
        resolve([]);
      }
    });
  }

  // ---------- OPFS (Origin Private File System) ----------
  async function getOpfsRoot() {
    if (!opfsAvailable) return null;
    if (opfsRootPromise) return opfsRootPromise;
    opfsRootPromise = (async () => {
      try {
        const root = await navigator.storage.getDirectory();
        return root || null;
      } catch (e) {
        opfsAvailable = false;
        return null;
      }
    })();
    return opfsRootPromise;
  }

  async function getOpfsDir(dirName, create = true) {
    const root = await getOpfsRoot();
    if (!root) return null;
    try {
      return await root.getDirectoryHandle(dirName, { create });
    } catch (e) {
      return null;
    }
  }

  async function openOpfsWritable(dirName, fileName) {
    const dir = await getOpfsDir(dirName, true);
    if (!dir) return null;
    try {
      const fh = await dir.getFileHandle(fileName, { create: true });
      const writable = await fh.createWritable();
      return { handle: fh, writable };
    } catch (e) {
      return null;
    }
  }

  async function writeOpfsData(dirName, fileName, data) {
    const opened = await openOpfsWritable(dirName, fileName);
    if (!opened) return false;
    try {
      await opened.writable.write(data);
      await opened.writable.close();
      return true;
    } catch (e) {
      try { await opened.writable.abort(); } catch (err) { }
      return false;
    }
  }

  async function readOpfsFile(dirName, fileName) {
    const dir = await getOpfsDir(dirName, false);
    if (!dir) return null;
    try {
      const fh = await dir.getFileHandle(fileName, { create: false });
      return await fh.getFile();
    } catch (e) {
      return null;
    }
  }

  async function deleteOpfsFile(dirName, fileName) {
    const dir = await getOpfsDir(dirName, false);
    if (!dir) return false;
    try {
      await dir.removeEntry(fileName);
      return true;
    } catch (e) {
      return false;
    }
  }

  // ---------- Compresión Gzip nativa ----------
  async function gzipCompressToBytes(input) {
    if (!caps.compression) {
      if (input instanceof Uint8Array) return { bytes: input, compressed: false };
      if (typeof input === 'string') {
        return { bytes: sharedEncoder ? sharedEncoder.encode(input) : new Uint8Array(0), compressed: false };
      }
      if (input instanceof Blob) {
        return { bytes: new Uint8Array(await input.arrayBuffer()), compressed: false };
      }
      return { bytes: new Uint8Array(0), compressed: false };
    }
    try {
      const srcBlob = input instanceof Blob ? input : new Blob([input]);
      const stream = srcBlob.stream().pipeThrough(new CompressionStream('gzip'));
      const buf = await new Response(stream).arrayBuffer();
      return { bytes: new Uint8Array(buf), compressed: true };
    } catch (e) {
      const fallbackBytes = typeof input === 'string'
        ? (sharedEncoder ? sharedEncoder.encode(input) : new Uint8Array(0))
        : (input instanceof Uint8Array ? input : new Uint8Array(await new Blob([input]).arrayBuffer()));
      return { bytes: fallbackBytes, compressed: false };
    }
  }

  async function gzipDecompressToString(bytesOrBlob, isCompressed = true) {
    const srcBlob = bytesOrBlob instanceof Blob ? bytesOrBlob : new Blob([bytesOrBlob]);
    if (isCompressed && caps.compression) {
      const stream = srcBlob.stream().pipeThrough(new DecompressionStream('gzip'));
      return await new Response(stream).text();
    }
    return await srcBlob.text();
  }

  // ---------- Codificación Base64 por bloques (0 strings gigantes en RAM) ----------
  function encodeTripletsToBase64Bytes(src, len) {
    const out = new Uint8Array((len / 3) * 4);
    let o = 0;
    for (let i = 0; i < len; i += 3) {
      const n = (src[i] << 16) | (src[i + 1] << 8) | src[i + 2];
      out[o++] = B64_ENC_TABLE[(n >>> 18) & 63];
      out[o++] = B64_ENC_TABLE[(n >>> 12) & 63];
      out[o++] = B64_ENC_TABLE[(n >>> 6) & 63];
      out[o++] = B64_ENC_TABLE[n & 63];
    }
    return out;
  }

  async function streamBlobAsBase64Bytes(blob, writeBytesFn) {
    if (!blob) return;
    let carryLen = 0;
    const carry = new Uint8Array(3);

    const processChunk = async chunk => {
      if (!chunk || chunk.length === 0) return;
      let offset = 0;
      if (carryLen > 0) {
        const need = 3 - carryLen;
        if (chunk.length < need) {
          carry.set(chunk, carryLen);
          carryLen += chunk.length;
          return;
        }
        carry.set(chunk.subarray(0, need), carryLen);
        carryLen = 0;
        offset = need;
        await writeBytesFn(encodeTripletsToBase64Bytes(carry, 3));
      }
      const remaining = chunk.length - offset;
      const alignedLen = remaining - (remaining % 3);
      const SLICE_STEP = 49152; // 48 KB (múltiplo exacto de 3)
      let pos = offset;
      const endPos = offset + alignedLen;
      while (pos < endPos) {
        const stepLen = Math.min(SLICE_STEP, endPos - pos);
        const slice = (pos === 0 && stepLen === chunk.length) ? chunk : chunk.subarray(pos, pos + stepLen);
        await writeBytesFn(encodeTripletsToBase64Bytes(slice, stepLen));
        pos += stepLen;
      }
      const tail = remaining - alignedLen;
      if (tail > 0) {
        carry.set(chunk.subarray(endPos), 0);
        carryLen = tail;
      }
    };

    if (typeof blob.stream === 'function') {
      const reader = blob.stream().getReader();
      try {
        while (true) {
          const { value, done } = await reader.read();
          if (done) break;
          if (value && value.length > 0) await processChunk(value);
        }
      } finally {
        try { reader.releaseLock(); } catch (e) { }
      }
    } else {
      await processChunk(new Uint8Array(await blob.arrayBuffer()));
    }

    if (carryLen === 1) {
      const n = carry[0] << 16;
      await writeBytesFn(new Uint8Array([B64_ENC_TABLE[(n >>> 18) & 63], B64_ENC_TABLE[(n >>> 12) & 63], 61, 61]));
    } else if (carryLen === 2) {
      const n = (carry[0] << 16) | (carry[1] << 8);
      await writeBytesFn(new Uint8Array([B64_ENC_TABLE[(n >>> 18) & 63], B64_ENC_TABLE[(n >>> 12) & 63], B64_ENC_TABLE[(n >>> 6) & 63], 61]));
    }
  }

  // ---------- Imágenes binarias en OPFS / IndexedDB / Blob ----------
  function makeOpfsImageFileName(assetId) {
    return `${String(assetId).replace(/[^a-zA-Z0-9_-]/g, '_')}.bin`;
  }

  async function storeImageBlob(assetId, blob, mimeType = 'image/png') {
    const cleanMime = mimeType || (blob && blob.type) || 'image/png';
    const opfsFileName = makeOpfsImageFileName(assetId);
    let opfsKey = null;
    let idbKey = null;
    let memBlob = null;

    if (opfsAvailable) {
      const ok = await writeOpfsData(OPFS_DIR_IMAGES, opfsFileName, blob);
      if (ok) opfsKey = opfsFileName;
    }
    if (!opfsKey && idbAvailable) {
      const ok = await idbPut(STORE_BLOBS, {
        id: assetId,
        mimeType: cleanMime,
        blob,
        byteSize: blob.size,
        updatedAt: Date.now()
      });
      if (ok) idbKey = assetId;
    }
    if (!opfsKey && !idbKey) {
      memBlob = blob;
    }

    const objectUrl = (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
      ? URL.createObjectURL(blob)
      : null;

    return {
      opfsKey,
      idbKey,
      _blob: memBlob,
      objectUrl,
      byteSize: blob.size,
      mimeType: cleanMime
    };
  }

  async function getBlobForImageAsset(asset) {
    if (!asset) return null;
    if (asset._blob instanceof Blob) return asset._blob;
    if (asset.opfsKey && opfsAvailable) {
      const f = await readOpfsFile(OPFS_DIR_IMAGES, asset.opfsKey);
      if (f) return (asset.mimeType && f.type !== asset.mimeType) ? f.slice(0, f.size, asset.mimeType) : f;
    }
    if (asset.idbKey && idbAvailable) {
      const rec = await idbGet(STORE_BLOBS, asset.idbKey);
      if (rec && rec.blob instanceof Blob) return rec.blob;
    }
    if (asset.dataUrl && typeof asset.dataUrl === 'string' && asset.dataUrl.startsWith('data:')) {
      return dataUrlToBlob(asset.dataUrl);
    }
    return null;
  }

  function dataUrlToBlob(dataUrl) {
    const raw = String(dataUrl || '');
    const commaIdx = raw.indexOf(',');
    if (commaIdx < 0) return null;
    const header = raw.slice(0, commaIdx);
    const mimeMatch = /^data:([^;,]+)/i.exec(header);
    const mimeType = mimeMatch ? mimeMatch[1] : 'application/octet-stream';
    const isB64 = /;base64$/i.test(header);
    const body = raw.slice(commaIdx + 1);
    if (!isB64) return new Blob([decodeURIComponent(body)], { type: mimeType });
    const CHUNK_CHARS = 131072;
    const parts = [];
    for (let i = 0; i < body.length; i += CHUNK_CHARS) {
      const bin = atob(body.slice(i, i + CHUNK_CHARS));
      const arr = new Uint8Array(bin.length);
      for (let j = 0; j < bin.length; j++) arr[j] = bin.charCodeAt(j);
      parts.push(arr);
    }
    return new Blob(parts, { type: mimeType });
  }

  function releaseImageAssetMemory(asset, deletePersistentBacking = false) {
    if (!asset) return;
    if (asset.objectUrl && typeof URL !== 'undefined' && typeof URL.revokeObjectURL === 'function') {
      try { URL.revokeObjectURL(asset.objectUrl); } catch (e) { }
      asset.objectUrl = null;
    }
    if (asset.id && typeof imageElementCache !== 'undefined') {
      imageElementCache.delete(asset.id);
    }
    if (deletePersistentBacking) {
      if (asset.opfsKey) deleteOpfsFile(OPFS_DIR_IMAGES, asset.opfsKey);
      if (asset.idbKey) idbDelete(STORE_BLOBS, asset.idbKey);
      asset._blob = null;
      asset.dataUrl = null;
    }
  }

  async function hydrateImageAssetObjectUrl(asset) {
    if (!asset) return null;
    if (asset.objectUrl) return asset.objectUrl;
    const blob = await getBlobForImageAsset(asset);
    if (!blob) return asset.dataUrl || null;
    if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
      asset.objectUrl = URL.createObjectURL(blob);
      asset.byteSize = blob.size;
      return asset.objectUrl;
    }
    return asset.dataUrl || null;
  }

  async function migrateDataUrlAssetToOffload(imgId, imgObj) {
    if (!imgObj) return null;
    const id = imgObj.id || imgId;
    if (imgObj.opfsKey || imgObj.idbKey || imgObj._blob) {
      const url = await hydrateImageAssetObjectUrl(imgObj);
      return {
        id,
        name: imgObj.name || 'imagen.png',
        mimeType: imgObj.mimeType || 'image/png',
        naturalWidth: Number(imgObj.naturalWidth) || 0,
        naturalHeight: Number(imgObj.naturalHeight) || 0,
        byteSize: Number(imgObj.byteSize) || 0,
        addedAt: imgObj.addedAt || new Date().toISOString(),
        opfsKey: imgObj.opfsKey || null,
        idbKey: imgObj.idbKey || null,
        _blob: imgObj._blob || null,
        objectUrl: url || imgObj.objectUrl || null
      };
    }
    if (imgObj.dataUrl) {
      const blob = dataUrlToBlob(imgObj.dataUrl);
      if (blob) {
        const stored = await storeImageBlob(id, blob, imgObj.mimeType || blob.type || 'image/png');
        return {
          id,
          name: imgObj.name || 'imagen.png',
          mimeType: stored.mimeType,
          naturalWidth: Number(imgObj.naturalWidth) || 0,
          naturalHeight: Number(imgObj.naturalHeight) || 0,
          byteSize: stored.byteSize,
          addedAt: imgObj.addedAt || new Date().toISOString(),
          opfsKey: stored.opfsKey,
          idbKey: stored.idbKey,
          _blob: stored._blob,
          objectUrl: stored.objectUrl
        };
      }
    }
    return null;
  }

  // ---------- Lector Streaming de .PLE (sin restricción de tamaño) ----------
  async function createStreamingBinarySink(tokenIndex, mimeType) {
    const tempOpfsName = `stream_${Date.now().toString(36)}_${tokenIndex}_${Math.random().toString(36).slice(2, 6)}.bin`;
    let opfsOpened = null;
    if (opfsAvailable) {
      opfsOpened = await openOpfsWritable(OPFS_DIR_IMAGES, tempOpfsName);
    }
    const fallbackChunks = opfsOpened ? null : [];
    let totalBytes = 0;

    return {
      async write(uint8Chunk) {
        if (!uint8Chunk || uint8Chunk.length === 0) return;
        totalBytes += uint8Chunk.length;
        if (opfsOpened) {
          await opfsOpened.writable.write(uint8Chunk);
        } else {
          fallbackChunks.push(uint8Chunk.slice());
        }
      },
      async close() {
        if (opfsOpened) {
          await opfsOpened.writable.close();
          const file = await opfsOpened.handle.getFile();
          return {
            mimeType,
            byteSize: totalBytes,
            opfsKey: tempOpfsName,
            idbKey: null,
            _blob: null,
            objectUrl: (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
              ? URL.createObjectURL(file.slice(0, file.size, mimeType))
              : null
          };
        }
        const blob = new Blob(fallbackChunks, { type: mimeType });
        fallbackChunks.length = 0;
        let idbKey = null;
        let memBlob = blob;
        if (idbAvailable) {
          const id = `blob_${Date.now().toString(36)}_${tokenIndex}_${Math.random().toString(36).slice(2, 6)}`;
          const ok = await idbPut(STORE_BLOBS, { id, mimeType, blob, byteSize: blob.size, updatedAt: Date.now() });
          if (ok) {
            idbKey = id;
            memBlob = null;
          }
        }
        return {
          mimeType,
          byteSize: totalBytes,
          opfsKey: null,
          idbKey,
          _blob: memBlob,
          objectUrl: (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function')
            ? URL.createObjectURL(blob)
            : null
        };
      },
      async abort() {
        if (opfsOpened) {
          try { await opfsOpened.writable.abort(); } catch (e) { }
          await deleteOpfsFile(OPFS_DIR_IMAGES, tempOpfsName);
        }
        if (fallbackChunks) fallbackChunks.length = 0;
      }
    };
  }

  async function readPleFromStream(readableStream) {
    const reader = readableStream.getReader();
    const textDecoder = new TextDecoder('utf-8');
    const jsonParts = [];
    const extractedBlobs = new Map();

    let mode = 0; // 0=OUTSIDE, 1=IN_STRING, 2=IN_DATAURL_PREFIX, 3=IN_DATAURL_BASE64
    let strEscaped = false;
    const keyCaptureBytes = new Uint8Array(16);
    let keyCaptureLen = 0;
    let keyOverflow = false;
    let keyHadEscape = false;
    let lastStringWasDataUrlKey = false;
    let expectingDataUrlValue = false;

    const PREFIX_MAX = 112;
    const prefixRaw = new Uint8Array(PREFIX_MAX + 4);
    let prefixRawLen = 0;
    let prefixCleanStr = '';
    let prefixEscaped = false;

    const DEC_OUT_CAP = 32768;
    const decOutBuf = new Uint8Array(DEC_OUT_CAP);
    let decOutLen = 0;
    let b64Count = 0;
    let b64Val = 0;
    let b64Pad = 0;
    let b64Escaped = false;
    let activeSink = null;
    let activeToken = '';
    let blobCounter = 0;
    let checkedBom = false;

    const isDataUrlKey = () => (
      !keyOverflow && !keyHadEscape && keyCaptureLen === 7 &&
      keyCaptureBytes[0] === 100 && keyCaptureBytes[1] === 97 &&
      keyCaptureBytes[2] === 116 && keyCaptureBytes[3] === 97 &&
      keyCaptureBytes[4] === 85 && keyCaptureBytes[5] === 114 &&
      keyCaptureBytes[6] === 108
    );

    const pushJsonBytes = bytes => {
      if (!bytes || bytes.length === 0) return;
      const decoded = textDecoder.decode(bytes, { stream: true });
      if (decoded) jsonParts.push(decoded);
    };

    const flushDecodedBin = async () => {
      if (decOutLen > 0 && activeSink) {
        await activeSink.write(decOutBuf.subarray(0, decOutLen));
        decOutLen = 0;
      }
    };

    const finalizeBase64Image = async () => {
      if (b64Count === 2) {
        decOutBuf[decOutLen++] = (b64Val >>> 4) & 255;
      } else if (b64Count === 3) {
        decOutBuf[decOutLen++] = (b64Val >>> 10) & 255;
        decOutBuf[decOutLen++] = (b64Val >>> 2) & 255;
      }
      await flushDecodedBin();
      if (activeSink) {
        const info = await activeSink.close();
        extractedBlobs.set(activeToken, info);
      }
      activeSink = null;
      activeToken = '';
      b64Count = 0;
      b64Val = 0;
      b64Pad = 0;
      b64Escaped = false;
    };

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        if (!value || value.length === 0) continue;

        let chunk = value;
        if (!checkedBom) {
          checkedBom = true;
          if (chunk.length >= 3 && chunk[0] === 0xEF && chunk[1] === 0xBB && chunk[2] === 0xBF) {
            chunk = chunk.subarray(3);
          }
        }

        let copyStart = (mode === 0 || mode === 1) ? 0 : -1;

        for (let i = 0; i < chunk.length; i++) {
          const b = chunk[i];

          if (mode === 0) {
            if (b === 0x22) {
              if (expectingDataUrlValue) {
                if (copyStart >= 0 && i > copyStart) pushJsonBytes(chunk.subarray(copyStart, i));
                copyStart = -1;
                expectingDataUrlValue = false;
                prefixRawLen = 0;
                prefixCleanStr = '';
                prefixEscaped = false;
                mode = 2;
              } else {
                keyCaptureLen = 0;
                keyOverflow = false;
                keyHadEscape = false;
                strEscaped = false;
                mode = 1;
              }
            } else if (b === 0x3A) {
              if (lastStringWasDataUrlKey) {
                expectingDataUrlValue = true;
                lastStringWasDataUrlKey = false;
              }
            } else if (b !== 0x20 && b !== 0x09 && b !== 0x0A && b !== 0x0D) {
              lastStringWasDataUrlKey = false;
              expectingDataUrlValue = false;
            }
          } else if (mode === 1) {
            if (strEscaped) {
              strEscaped = false;
              keyHadEscape = true;
            } else if (b === 0x5C) {
              strEscaped = true;
              keyHadEscape = true;
            } else if (b === 0x22) {
              lastStringWasDataUrlKey = isDataUrlKey();
              mode = 0;
            } else if (!keyOverflow) {
              if (keyCaptureLen < 16) keyCaptureBytes[keyCaptureLen++] = b;
              else keyOverflow = true;
            }
          } else if (mode === 2) {
            if (prefixEscaped) {
              prefixEscaped = false;
              prefixRaw[prefixRawLen++] = b;
              prefixCleanStr += String.fromCharCode(b);
            } else if (b === 0x5C) {
              prefixEscaped = true;
              prefixRaw[prefixRawLen++] = b;
              if (prefixRawLen < PREFIX_MAX) continue;
            } else if (b === 0x22) {
              jsonParts.push('"');
              if (prefixRawLen > 0) pushJsonBytes(prefixRaw.subarray(0, prefixRawLen));
              jsonParts.push('"');
              mode = 0;
              copyStart = i + 1;
              continue;
            } else {
              prefixRaw[prefixRawLen++] = b;
              prefixCleanStr += String.fromCharCode(b);
            }

            if (b === 0x2C) {
              const m = /^data:([a-zA-Z0-9.+\/-]+);base64,$/i.exec(prefixCleanStr);
              if (m) {
                activeToken = `__PLE_BLOB_REF_${blobCounter++}__`;
                activeSink = await createStreamingBinarySink(blobCounter, m[1].toLowerCase());
                jsonParts.push(`"${activeToken}"`);
                b64Count = 0;
                b64Val = 0;
                b64Pad = 0;
                b64Escaped = false;
                decOutLen = 0;
                mode = 3;
                continue;
              }
            }

            if (prefixRawLen >= PREFIX_MAX || (prefixCleanStr.length >= 5 && !prefixCleanStr.toLowerCase().startsWith('data:'))) {
              jsonParts.push('"');
              if (prefixRawLen > 0) pushJsonBytes(prefixRaw.subarray(0, prefixRawLen));
              strEscaped = prefixEscaped;
              keyOverflow = true;
              mode = 1;
              copyStart = i + 1;
            }
          } else if (mode === 3) {
            if (b64Escaped) {
              b64Escaped = false;
              if (b === 0x2F) {
                b64Val = (b64Val << 6) | B64_DEC_TABLE[0x2F];
                b64Count++;
                if (b64Count === 4) {
                  decOutBuf[decOutLen++] = (b64Val >>> 16) & 255;
                  decOutBuf[decOutLen++] = (b64Val >>> 8) & 255;
                  decOutBuf[decOutLen++] = b64Val & 255;
                  b64Count = 0;
                  b64Val = 0;
                  if (decOutLen >= DEC_OUT_CAP - 3) await flushDecodedBin();
                }
              }
              continue;
            }
            if (b === 0x5C) {
              b64Escaped = true;
              continue;
            }
            if (b === 0x22) {
              await finalizeBase64Image();
              mode = 0;
              copyStart = i + 1;
              continue;
            }
            if (b === 0x3D) {
              b64Pad++;
              if (b64Count + b64Pad === 4) {
                if (b64Count === 2) {
                  decOutBuf[decOutLen++] = (b64Val >>> 4) & 255;
                } else if (b64Count === 3) {
                  decOutBuf[decOutLen++] = (b64Val >>> 10) & 255;
                  decOutBuf[decOutLen++] = (b64Val >>> 2) & 255;
                }
                b64Count = 0;
                b64Val = 0;
                b64Pad = 0;
                if (decOutLen >= DEC_OUT_CAP - 3) await flushDecodedBin();
              }
              continue;
            }
            if (b < 128) {
              const v = B64_DEC_TABLE[b];
              if (v >= 0) {
                b64Val = (b64Val << 6) | v;
                b64Count++;
                if (b64Count === 4) {
                  decOutBuf[decOutLen++] = (b64Val >>> 16) & 255;
                  decOutBuf[decOutLen++] = (b64Val >>> 8) & 255;
                  decOutBuf[decOutLen++] = b64Val & 255;
                  b64Count = 0;
                  b64Val = 0;
                  if (decOutLen >= DEC_OUT_CAP - 3) await flushDecodedBin();
                }
              }
            }
          }
        }

        if ((mode === 0 || mode === 1) && copyStart >= 0 && copyStart < chunk.length) {
          pushJsonBytes(chunk.subarray(copyStart));
        }
      }

      const tailStr = textDecoder.decode();
      if (tailStr) jsonParts.push(tailStr);
      const cleanJsonText = jsonParts.join('').trim();
      jsonParts.length = 0;

      const data = JSON.parse(cleanJsonText);

      const reattachImagesMap = imgMap => {
        if (!imgMap || typeof imgMap !== 'object') return;
        for (const [k, obj] of Object.entries(imgMap)) {
          if (!obj || typeof obj !== 'object') continue;
          if (typeof obj.dataUrl === 'string' && extractedBlobs.has(obj.dataUrl)) {
            const info = extractedBlobs.get(obj.dataUrl);
            extractedBlobs.delete(obj.dataUrl);
            delete obj.dataUrl;
            obj.id = obj.id || k;
            obj.mimeType = obj.mimeType || info.mimeType;
            obj.byteSize = info.byteSize;
            obj.opfsKey = info.opfsKey;
            obj.idbKey = info.idbKey;
            obj._blob = info._blob;
            obj.objectUrl = info.objectUrl;
          }
        }
      };
      if (data && data.assets && data.assets.images) reattachImagesMap(data.assets.images);
      if (data && data.embeddedImages) reattachImagesMap(data.embeddedImages);

      for (const orphan of extractedBlobs.values()) {
        releaseImageAssetMemory(orphan, true);
      }
      extractedBlobs.clear();
      return { ok: true, data };
    } catch (err) {
      if (activeSink) {
        try { await activeSink.abort(); } catch (e) { }
      }
      for (const orphan of extractedBlobs.values()) {
        releaseImageAssetMemory(orphan, true);
      }
      extractedBlobs.clear();
      return { ok: false, error: err };
    } finally {
      try { reader.releaseLock(); } catch (e) { }
    }
  }

  async function readPleFromFile(file) {
    if (!file) return { ok: false, error: new Error('Archivo vacío') };
    if (typeof file.stream === 'function' && caps.streams) {
      const streamed = await readPleFromStream(file.stream());
      if (streamed.ok) return streamed;
    }
    try {
      const text = await file.text();
      const data = JSON.parse(String(text || '').replace(/^\uFEFF/, '').trim());
      return { ok: true, data };
    } catch (err) {
      return { ok: false, error: err };
    }
  }

  // ---------- Escritor Streaming de .PLE ----------
  async function streamWritePleToSink(writeChunkFn, planData) {
    const encoder = sharedEncoder || new TextEncoder();
    const outBuf = new Uint8Array(STREAM_FLUSH_BYTES);
    let outLen = 0;
    let totalBytes = 0;

    const flushBuf = async () => {
      if (outLen > 0) {
        const slice = outLen === outBuf.length ? outBuf.slice() : outBuf.slice(0, outLen);
        await writeChunkFn(slice);
        totalBytes += slice.length;
        outLen = 0;
      }
    };

    const writeBytes = async u8 => {
      if (!u8 || u8.length === 0) return;
      if (outLen + u8.length <= outBuf.length) {
        outBuf.set(u8, outLen);
        outLen += u8.length;
        if (outLen >= STREAM_FLUSH_BYTES) await flushBuf();
        return;
      }
      if (outLen > 0) await flushBuf();
      if (u8.length >= outBuf.length) {
        await writeChunkFn(u8);
        totalBytes += u8.length;
      } else {
        outBuf.set(u8, 0);
        outLen = u8.length;
      }
    };

    const writeStr = async str => {
      if (!str) return;
      const STEP = 32768;
      if (str.length <= STEP) {
        await writeBytes(encoder.encode(str));
      } else {
        for (let i = 0; i < str.length; i += STEP) {
          await writeBytes(encoder.encode(str.slice(i, i + STEP)));
        }
      }
    };

    const writeArrayBatched = async (arr, batchSize) => {
      const list = Array.isArray(arr) ? arr : [];
      await writeStr('[');
      let batch = [];
      let writtenAny = false;
      for (let i = 0; i < list.length; i++) {
        batch.push(JSON.stringify(list[i]));
        if (batch.length >= batchSize || i === list.length - 1) {
          await writeStr((writtenAny ? ',' : '') + batch.join(','));
          batch = [];
          writtenAny = true;
        }
      }
      await writeStr(']');
    };

    const cleanBase = cleanProjectDisplayName(planData.docName || state.docName || DEFAULT_SAVE_FILENAME);
    const headerObj = {
      format: planData.format || PLE_FORMAT_ID,
      formatVersion: planData.formatVersion || PLE_FORMAT_VERSION,
      type: planData.type || 'cad-grid-studio-ple',
      version: planData.version || 5,
      docName: cleanBase,
      metadata: planData.metadata || createDefaultProjectMeta(),
      workspaceMode: planData.workspaceMode || state.workspaceMode,
      gridSize: planData.gridSize !== undefined ? planData.gridSize : state.gridSize,
      vistaPaperWidth: planData.vistaPaperWidth || state.vistaPaperWidth,
      vistaPaperHeight: planData.vistaPaperHeight || state.vistaPaperHeight,
      vistaCajetin: planData.vistaCajetin || state.vistaCajetin,
      vistaCajetinDismissed: !!planData.vistaCajetinDismissed
    };

    await writeStr(JSON.stringify(headerObj).slice(0, -1));
    await writeStr(',"entities":');
    await writeArrayBatched(planData.entities, 200);
    await writeStr(',"vistaEntities":');
    await writeArrayBatched(planData.vistaEntities, 200);
    await writeStr(',"blockDefinitions":');
    await writeArrayBatched(planData.blockDefinitions, 20);
    await writeStr(',"vistaBlockDefinitions":');
    await writeArrayBatched(planData.vistaBlockDefinitions, 20);

    await writeStr(',"assets":{"images":{');
    const imagesObj = (planData.assets && planData.assets.images && typeof planData.assets.images === 'object')
      ? planData.assets.images
      : {};
    let writtenImgs = 0;
    for (const [imgId, asset] of Object.entries(imagesObj)) {
      if (!asset) continue;
      const blob = await getBlobForImageAsset(asset);
      const hasLegacyUrl = !blob && typeof asset.dataUrl === 'string' && asset.dataUrl.length > 0;
      if (!blob && !hasLegacyUrl) continue;
      if (writtenImgs > 0) await writeStr(',');
      const mime = asset.mimeType || (blob && blob.type) || 'image/png';
      const metaPart = JSON.stringify({
        id: asset.id || imgId,
        name: asset.name || 'imagen.png',
        mimeType: mime,
        naturalWidth: Number(asset.naturalWidth) || 0,
        naturalHeight: Number(asset.naturalHeight) || 0,
        addedAt: asset.addedAt || new Date().toISOString()
      });
      await writeStr(`${JSON.stringify(imgId)}:${metaPart.slice(0, -1)},"dataUrl":"`);
      if (blob) {
        await writeStr(`data:${mime};base64,`);
        await streamBlobAsBase64Bytes(blob, writeBytes);
      } else {
        await writeStr(JSON.stringify(asset.dataUrl).slice(1, -1));
      }
      await writeStr('"}');
      writtenImgs++;
    }

    await writeStr('}}}');
    await flushBuf();
    return { totalBytes };
  }

  async function writePleToFileHandle(handle, planData) {
    if (writeInFlight) return { ok: false, busy: true };
    writeInFlight = true;
    try {
      if (typeof handle.queryPermission === 'function') {
        let perm = await handle.queryPermission({ mode: 'readwrite' });
        if (perm !== 'granted' && typeof handle.requestPermission === 'function') {
          perm = await handle.requestPermission({ mode: 'readwrite' });
        }
        if (perm !== 'granted') return { ok: false, permissionDenied: true };
      }
      const writable = await handle.createWritable();
      try {
        const stats = await streamWritePleToSink(async chunk => {
          await writable.write(chunk);
        }, planData);
        await writable.close();
        return { ok: true, totalBytes: stats.totalBytes };
      } catch (err) {
        try { await writable.abort(); } catch (e) { }
        throw err;
      }
    } finally {
      writeInFlight = false;
    }
  }

  async function buildPleBlobStreaming(planData, { preferOpfsBacking = true } = {}) {
    if (preferOpfsBacking && opfsAvailable) {
      const tmpName = `export_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}.ple`;
      const opened = await openOpfsWritable(OPFS_DIR_TMP, tmpName);
      if (opened) {
        try {
          const stats = await streamWritePleToSink(async chunk => {
            await opened.writable.write(chunk);
          }, planData);
          await opened.writable.close();
          const file = await opened.handle.getFile();
          return { blob: file, stats, cleanup: () => deleteOpfsFile(OPFS_DIR_TMP, tmpName) };
        } catch (e) {
          try { await opened.writable.abort(); } catch (err) { }
          await deleteOpfsFile(OPFS_DIR_TMP, tmpName);
        }
      }
    }
    const parts = [];
    const stats = await streamWritePleToSink(async chunk => { parts.push(chunk); }, planData);
    const blob = new Blob(parts, { type: 'application/octet-stream' });
    parts.length = 0;
    return { blob, stats, cleanup: () => { } };
  }

  // ---------- File System Access API (picker estándar con 1 MIME por extensión) ----------
  async function pickOpenPleFileHandle() {
    if (!caps.fsaOpen) return { supported: false };
    try {
      const handles = await window.showOpenFilePicker({
        multiple: false,
        types: [{
          description: 'Proyecto ELECCON CAD (*.ple)',
          accept: { 'application/json': ['.ple', '.json'] }
        }],
        excludeAcceptAllOption: false
      });
      const handle = handles && handles[0];
      if (!handle) return { supported: true, cancelled: true };
      return { supported: true, handle };
    } catch (err) {
      if (err && err.name === 'AbortError') return { supported: true, cancelled: true };
      return { supported: false, error: err };
    }
  }

  async function pickSavePleFileHandle(suggestedBaseName) {
    if (!caps.fsaSave) return { supported: false };
    const cleanBase = cleanProjectDisplayName(suggestedBaseName || DEFAULT_SAVE_FILENAME);
    try {
      const handle = await window.showSaveFilePicker({
        suggestedName: `${cleanBase}.ple`,
        types: [{
          description: 'Proyecto ELECCON CAD (*.ple)',
          accept: { 'application/json': ['.ple'] }
        }]
      });
      return { supported: true, handle };
    } catch (err) {
      if (err && err.name === 'AbortError') return { supported: true, cancelled: true };
      return { supported: false, error: err };
    }
  }

  async function persistActiveFileHandle(handle) {
    if (!idbAvailable) return;
    if (!handle) {
      await idbDelete(STORE_HANDLES, 'active');
      return;
    }
    await idbPut(STORE_HANDLES, { id: 'active', handle, name: handle.name || '', savedAt: Date.now() });
  }

  // ---------- Huella estructural FNV-1a 64-bit (detecta cambios exactos con 0 bytes en RAM) ----------
  function fnvMixStr(st, s) {
    for (let i = 0; i < s.length; i++) {
      const c = s.charCodeAt(i);
      st.h1 = Math.imul(st.h1 ^ (c & 0xff), 0x01000193) >>> 0;
      st.h2 = Math.imul(st.h2 ^ ((c >>> 8) ^ (i & 0xff)), 0x85ebca6b) >>> 0;
    }
  }

  function fnvMixNum(st, n) {
    const v = Number.isFinite(n) ? Math.round(n * 10000) : 0;
    st.h1 = Math.imul(st.h1 ^ (v & 0xffffffff), 0x01000193) >>> 0;
    st.h2 = Math.imul(st.h2 ^ ((v / 4294967296) | 0), 0x85ebca6b) >>> 0;
  }

  function fnvMixValue(st, val, depth = 0) {
    if (depth > 6) return;
    if (val === null || val === undefined) { fnvMixNum(st, -1); return; }
    const t = typeof val;
    if (t === 'number') fnvMixNum(st, val);
    else if (t === 'boolean') fnvMixNum(st, val ? 1 : 0);
    else if (t === 'string') { fnvMixNum(st, val.length); fnvMixStr(st, val); }
    else if (Array.isArray(val)) {
      fnvMixNum(st, val.length);
      for (let i = 0; i < val.length; i++) fnvMixValue(st, val[i], depth + 1);
    } else if (t === 'object') {
      const keys = Object.keys(val);
      fnvMixNum(st, keys.length);
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        if (k === 'dataUrl' || k === '_blob' || k === 'objectUrl') continue;
        fnvMixStr(st, k);
        fnvMixValue(st, val[k], depth + 1);
      }
    }
  }

  function computeEntitiesHash(entitiesList) {
    const st = { h1: 0x811c9dc5, h2: 0x9e3779b9 };
    const arr = Array.isArray(entitiesList) ? entitiesList : [];
    fnvMixNum(st, arr.length);
    for (let i = 0; i < arr.length; i++) fnvMixValue(st, arr[i], 0);
    return `${st.h1.toString(16)}_${st.h2.toString(16)}_${arr.length}`;
  }

  function getProjectDirtyFingerprint() {
    const planoEntities = state.workspaceMode === 'plano' ? state.entities : (state.planoScene.entities || []);
    const vistaEntities = state.workspaceMode === 'vista' ? state.entities : (state.vistaScene.entities || []);
    const st = { h1: 0x811c9dc5, h2: 0x27d4eb2f };
    fnvMixStr(st, computeEntitiesHash(planoEntities));
    fnvMixStr(st, computeEntitiesHash(vistaEntities));
    fnvMixNum(st, state.vistaPaperWidth || 900);
    fnvMixNum(st, state.vistaPaperHeight || 600);
    fnvMixValue(st, state.vistaCajetin, 0);
    fnvMixNum(st, state.vistaCajetinDismissed ? 1 : 0);
    fnvMixValue(st, serializeProjectLayers(), 0);
    if (typeof serializeCableCalcBoardData === 'function') {
      fnvMixValue(st, serializeCableCalcBoardData(), 0);
    }
    return `fp:${st.h1.toString(16)}:${st.h2.toString(16)}:${planoEntities.length}:${vistaEntities.length}`;
  }

  // ---------- Historial comprimido con Gzip / OPFS ----------
  function createHistoryEntry(entitiesList) {
    const raw = JSON.stringify(entitiesList || []);
    return {
      id: `h_${Date.now().toString(36)}_${historySeq++}`,
      hash: computeEntitiesHash(entitiesList || []),
      raw,
      gzBytes: null,
      opfsName: null
    };
  }

  function normalizeHistoryEntry(item) {
    if (!item) return createHistoryEntry([]);
    if (typeof item === 'string') {
      const st = { h1: 0x811c9dc5, h2: 0x9e3779b9 };
      fnvMixStr(st, item);
      return { id: `h_${Date.now().toString(36)}_${historySeq++}`, hash: `${st.h1.toString(16)}_${st.h2.toString(16)}`, raw: item, gzBytes: null, opfsName: null };
    }
    return item;
  }

  function disposeHistoryEntry(entry) {
    if (!entry || typeof entry !== 'object') return;
    if (entry.opfsName) {
      deleteOpfsFile(OPFS_DIR_HISTORY, entry.opfsName);
      entry.opfsName = null;
    }
    entry.raw = null;
    entry.gzBytes = null;
  }

  function disposeHistoryArray(arr) {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (item && typeof item === 'object') disposeHistoryEntry(item);
    }
  }

  async function resolveHistoryEntryText(entry) {
    if (!entry) return '[]';
    if (typeof entry === 'string') return entry;
    if (typeof entry.raw === 'string') return entry.raw;
    if (entry.gzBytes instanceof Uint8Array) return await gzipDecompressToString(entry.gzBytes, true);
    if (entry.opfsName) {
      const f = await readOpfsFile(OPFS_DIR_HISTORY, entry.opfsName);
      if (f) return await gzipDecompressToString(f, entry.opfsName.endsWith('.gz'));
    }
    return '[]';
  }

  function scheduleHistoryCompaction() {
    if (historyCompressScheduled) return;
    historyCompressScheduled = true;
    const run = async () => {
      historyCompressScheduled = false;
      await compactHistoryMemory();
    };
    if (typeof requestIdleCallback === 'function') requestIdleCallback(() => { run(); }, { timeout: 1200 });
    else setTimeout(run, 350);
  }

  async function compactHistoryMemory() {
    const slots = [
      { arr: state.history, idx: state.historyIndex, active: true },
      {
        arr: state.workspaceMode === 'vista' ? state.planoScene.history : state.vistaScene.history,
        idx: state.workspaceMode === 'vista' ? state.planoScene.historyIndex : state.vistaScene.historyIndex,
        active: false
      }
    ];
    for (const s of slots) {
      if (!Array.isArray(s.arr)) continue;
      for (let i = 0; i < s.arr.length; i++) {
        const entry = s.arr[i];
        if (!entry || typeof entry !== 'object') continue;
        const inHotWindow = s.active && Math.abs(i - s.idx) <= HOT_HISTORY_RADIUS;
        if (!inHotWindow && typeof entry.raw === 'string') {
          const rawCopy = entry.raw;
          if (caps.compression) {
            const { bytes, compressed } = await gzipCompressToBytes(rawCopy);
            if (compressed && bytes.length < rawCopy.length) {
              entry.gzBytes = bytes;
              entry.raw = null;
            }
          }
          if (opfsAvailable && (entry.raw !== null || (entry.gzBytes && entry.gzBytes.length > 65536))) {
            const opfsName = `${entry.id}${entry.gzBytes ? '.json.gz' : '.json'}`;
            if (await writeOpfsData(OPFS_DIR_HISTORY, opfsName, entry.gzBytes || rawCopy)) {
              entry.opfsName = opfsName;
              entry.gzBytes = null;
              entry.raw = null;
            }
          }
        }
      }
    }
    if (opfsAvailable) {
      let ramBytes = 0;
      const candidates = [];
      for (const s of slots) {
        if (!Array.isArray(s.arr)) continue;
        for (let i = 0; i < s.arr.length; i++) {
          const e = s.arr[i];
          if (!e || typeof e !== 'object') continue;
          const sz = (typeof e.raw === 'string' ? e.raw.length * 2 : 0) + (e.gzBytes ? e.gzBytes.byteLength : 0);
          ramBytes += sz;
          if (!(s.active && i === s.idx) && sz > 0) {
            candidates.push({ entry: e, dist: Math.abs(i - s.idx) + (s.active ? 0 : 100), sz });
          }
        }
      }
      if (ramBytes > HISTORY_RAM_BUDGET_BYTES) {
        candidates.sort((a, b) => b.dist - a.dist);
        for (const c of candidates) {
          if (ramBytes <= HISTORY_RAM_BUDGET_BYTES * 0.6) break;
          const e = c.entry;
          if (e.opfsName) { e.raw = null; e.gzBytes = null; ramBytes -= c.sz; continue; }
          let dataToWrite = e.gzBytes;
          let ext = '.json.gz';
          if (!dataToWrite && typeof e.raw === 'string') {
            const res = await gzipCompressToBytes(e.raw);
            dataToWrite = res.bytes;
            ext = res.compressed ? '.json.gz' : '.json';
          }
          if (dataToWrite) {
            const opfsName = `${e.id}${ext}`;
            if (await writeOpfsData(OPFS_DIR_HISTORY, opfsName, dataToWrite)) {
              e.opfsName = opfsName;
              e.gzBytes = null;
              e.raw = null;
              ramBytes -= c.sz;
            }
          }
        }
      }
    }
  }

  // ---------- Sesión y Biblioteca Local en IndexedDB / OPFS (sin límite 5 MB) ----------
  function scheduleSessionPersist() {
    clearTimeout(sessionSaveTimer);
    sessionSaveTimer = setTimeout(() => {
      persistWorkingSessionAsync().catch(() => { });
    }, SESSION_SAVE_DEBOUNCE_MS);
  }

  async function persistWorkingSessionAsync() {
    const planoEntities = state.workspaceMode === 'plano' ? state.entities : (state.planoScene.entities || []);
    const vistaEntities = state.workspaceMode === 'vista' ? state.entities : (state.vistaScene.entities || []);
    const imagesMeta = {};
    if (state.embeddedImages && typeof state.embeddedImages === 'object') {
      for (const [id, asset] of Object.entries(state.embeddedImages)) {
        if (!asset) continue;
        imagesMeta[id] = {
          id: asset.id || id,
          name: asset.name || 'imagen.png',
          mimeType: asset.mimeType || 'image/png',
          naturalWidth: Number(asset.naturalWidth) || 0,
          naturalHeight: Number(asset.naturalHeight) || 0,
          byteSize: Number(asset.byteSize) || 0,
          addedAt: asset.addedAt || new Date().toISOString(),
          opfsKey: asset.opfsKey || null,
          idbKey: asset.idbKey || null
        };
      }
    }
    const planoPayload = await gzipCompressToBytes(JSON.stringify(planoEntities));
    const vistaPayload = await gzipCompressToBytes(JSON.stringify(vistaEntities));

    let savedToOpfs = false;
    if (opfsAvailable) {
      const ok1 = await writeOpfsData(OPFS_DIR_SESSION, planoPayload.compressed ? 'plano.json.gz' : 'plano.json', planoPayload.bytes);
      const ok2 = await writeOpfsData(OPFS_DIR_SESSION, vistaPayload.compressed ? 'vista.json.gz' : 'vista.json', vistaPayload.bytes);
      const ok3 = await writeOpfsData(OPFS_DIR_SESSION, 'images_meta.json', JSON.stringify(imagesMeta));
      if (ok1 && ok2 && ok3) {
        savedToOpfs = true;
        await idbPut(STORE_SESSION, { id: 'current', backing: 'opfs', updatedAt: Date.now() });
      }
    }
    if (!savedToOpfs && idbAvailable) {
      await idbPut(STORE_SESSION, {
        id: 'current',
        backing: 'idb',
        planoBlob: new Blob([planoPayload.bytes]),
        planoCompressed: planoPayload.compressed,
        vistaBlob: new Blob([vistaPayload.bytes]),
        vistaCompressed: vistaPayload.compressed,
        imagesMeta,
        updatedAt: Date.now()
      });
    }
  }

  async function loadWorkingSessionAsync() {
    if (opfsAvailable) {
      const metaRec = await idbGet(STORE_SESSION, 'current');
      if (!metaRec || metaRec.backing === 'opfs') {
        const pGz = await readOpfsFile(OPFS_DIR_SESSION, 'plano.json.gz');
        const pRaw = pGz ? null : await readOpfsFile(OPFS_DIR_SESSION, 'plano.json');
        const vGz = await readOpfsFile(OPFS_DIR_SESSION, 'vista.json.gz');
        const vRaw = vGz ? null : await readOpfsFile(OPFS_DIR_SESSION, 'vista.json');
        const imgMetaFile = await readOpfsFile(OPFS_DIR_SESSION, 'images_meta.json');
        if (pGz || pRaw || vGz || vRaw || imgMetaFile) {
          return {
            planoEntities: JSON.parse((pGz ? await gzipDecompressToString(pGz, true) : (pRaw ? await pRaw.text() : '[]')) || '[]'),
            vistaEntities: JSON.parse((vGz ? await gzipDecompressToString(vGz, true) : (vRaw ? await vRaw.text() : '[]')) || '[]'),
            imagesMeta: imgMetaFile ? JSON.parse(await imgMetaFile.text()) : {}
          };
        }
      }
    }
    if (idbAvailable) {
      const rec = await idbGet(STORE_SESSION, 'current');
      if (rec && rec.backing === 'idb') {
        return {
          planoEntities: JSON.parse((rec.planoBlob ? await gzipDecompressToString(rec.planoBlob, !!rec.planoCompressed) : '[]') || '[]'),
          vistaEntities: JSON.parse((rec.vistaBlob ? await gzipDecompressToString(rec.vistaBlob, !!rec.vistaCompressed) : '[]') || '[]'),
          imagesMeta: (rec.imagesMeta && typeof rec.imagesMeta === 'object') ? rec.imagesMeta : {}
        };
      }
    }
    return null;
  }

  async function refreshProjectsIndexFromIDB() {
    if (!idbAvailable) { cachedProjectsIndex = []; return []; }
    const all = await idbGetAll(STORE_PROJECTS);
    cachedProjectsIndex = all
      .filter(p => p && p.id && p.name)
      .map(p => ({
        id: p.id,
        name: p.name,
        format: p.format || PLE_FORMAT_ID,
        createdAt: p.createdAt,
        updatedAt: p.updatedAt || 0,
        revision: p.revision || 1,
        planoCount: p.planoCount || 0,
        vistaCount: p.vistaCount || 0,
        imagesCount: p.imagesCount || 0
      }))
      .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    return cachedProjectsIndex;
  }

  async function saveProjectToIndexedDB(rawName, planData, preferredId = null) {
    const name = cleanProjectDisplayName(rawName);
    const list = await refreshProjectsIndexFromIDB();
    let existing = preferredId ? (list.find(p => p.id === preferredId) || null) : null;
    if (!existing) {
      const lower = name.toLowerCase();
      existing = list.find(p => p.name.trim().toLowerCase() === lower) || null;
    }
    const id = existing ? existing.id : ('proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6));
    const payload = { ...planData, docName: name };
    const built = await buildPleBlobStreaming(payload, { preferOpfsBacking: true });
    try {
      const { bytes, compressed } = await gzipCompressToBytes(built.blob);
      const storedBlob = new Blob([bytes], { type: compressed ? 'application/gzip' : 'application/octet-stream' });
      const ok = await idbPut(STORE_PROJECTS, {
        id,
        name,
        format: PLE_FORMAT_ID,
        createdAt: (payload.metadata && payload.metadata.createdAt) || (existing && existing.createdAt) || new Date().toISOString(),
        updatedAt: Date.now(),
        revision: (payload.metadata && Number.isFinite(Number(payload.metadata.revision))) ? Number(payload.metadata.revision) : 1,
        planoCount: Array.isArray(payload.entities) ? payload.entities.length : 0,
        vistaCount: Array.isArray(payload.vistaEntities) ? payload.vistaEntities.length : 0,
        imagesCount: payload.assets && payload.assets.images ? Object.keys(payload.assets.images).length : 0,
        compressed,
        blob: storedBlob
      });
      if (!ok) return { ok: false, error: new Error('No se pudo escribir en IndexedDB') };
      await refreshProjectsIndexFromIDB();
      return { ok: true, id, name, overwritten: !!existing };
    } finally {
      built.cleanup();
    }
  }

  async function readProjectStreamFromIndexedDB(projectId) {
    const rec = await idbGet(STORE_PROJECTS, projectId);
    if (!rec || !rec.blob) return null;
    let stream = rec.blob.stream();
    if (rec.compressed && caps.compression) stream = stream.pipeThrough(new DecompressionStream('gzip'));
    const parsed = await readPleFromStream(stream);
    return { rec, parsed };
  }

  async function getRawPleBlobFromIndexedDB(projectId) {
    const rec = await idbGet(STORE_PROJECTS, projectId);
    if (!rec || !rec.blob) return null;
    if (rec.compressed && caps.compression) {
      const stream = rec.blob.stream().pipeThrough(new DecompressionStream('gzip'));
      const rawBlob = await new Response(stream).blob();
      return { rec, blob: new Blob([rawBlob], { type: 'application/octet-stream' }) };
    }
    return { rec, blob: rec.blob };
  }

  async function deleteProjectFromIndexedDB(projectId) {
    await idbDelete(STORE_PROJECTS, projectId);
    await refreshProjectsIndexFromIDB();
    if (state.activeProjectId === projectId) {
      state.activeProjectId = null;
      try { localStorage.removeItem(STORAGE_KEY_ACTIVE_PROJECT_ID); } catch (e) { }
    }
  }

  async function migrateHeavyLegacyLocalStorage() {
    await openDB();
    // 1) Migrar proyectos guardados antiguos de localStorage a IndexedDB comprimido
    if (idbAvailable) {
      try {
        const rawIdx = localStorage.getItem(STORAGE_KEY_PROJECTS_INDEX);
        if (rawIdx) {
          const legacyList = JSON.parse(rawIdx);
          if (Array.isArray(legacyList)) {
            for (const item of legacyList) {
              if (!item || !item.id) continue;
              const key = STORAGE_KEY_PROJECT_PREFIX + item.id;
              const rawProj = localStorage.getItem(key);
              if (!rawProj) continue;
              try {
                const { bytes, compressed } = await gzipCompressToBytes(rawProj);
                const ok = await idbPut(STORE_PROJECTS, {
                  id: item.id,
                  name: item.name || 'Proyecto',
                  format: item.format || PLE_FORMAT_ID,
                  createdAt: item.createdAt || new Date().toISOString(),
                  updatedAt: item.updatedAt || Date.now(),
                  revision: item.revision || 1,
                  planoCount: item.planoCount || 0,
                  vistaCount: item.vistaCount || 0,
                  imagesCount: item.imagesCount || 0,
                  compressed,
                  blob: new Blob([bytes])
                });
                if (ok) localStorage.removeItem(key);
              } catch (e) { }
            }
          }
          localStorage.removeItem(STORAGE_KEY_PROJECTS_INDEX);
        }
      } catch (e) { }
    }

    // 2) Migrar escena e imágenes activas antiguas de localStorage -> OPFS / IndexedDB
    let legacySession = null;
    try {
      const rawPlano = localStorage.getItem(STORAGE_KEY_SCENE);
      const rawVista = localStorage.getItem(STORAGE_KEY_VISTA_SCENE);
      const rawImgs = localStorage.getItem(STORAGE_KEY_IMAGES);
      if (rawPlano || rawVista || rawImgs) {
        legacySession = {
          planoEntities: rawPlano ? JSON.parse(rawPlano) : [],
          vistaEntities: rawVista ? JSON.parse(rawVista) : [],
          rawImages: rawImgs ? JSON.parse(rawImgs) : {}
        };
      }
    } catch (e) { }

    if (legacySession && (opfsAvailable || idbAvailable)) {
      try {
        const migratedImgs = {};
        if (legacySession.rawImages && typeof legacySession.rawImages === 'object') {
          for (const [imgId, imgObj] of Object.entries(legacySession.rawImages)) {
            const offloaded = await migrateDataUrlAssetToOffload(imgId, imgObj);
            if (offloaded) migratedImgs[imgId] = offloaded;
          }
        }
        legacySession.migratedImages = migratedImgs;
        localStorage.removeItem(STORAGE_KEY_SCENE);
        localStorage.removeItem(STORAGE_KEY_VISTA_SCENE);
        localStorage.removeItem(STORAGE_KEY_IMAGES);
      } catch (e) { }
    }
    await refreshProjectsIndexFromIDB();
    return legacySession;
  }

  async function hydrateOnStartup() {
    const legacySession = await migrateHeavyLegacyLocalStorage();

    // Restaurar referencia al último archivo .ple si el usuario recargó la página
    try {
      const activeRec = await idbGet(STORE_HANDLES, 'active');
      if (activeRec && activeRec.handle) {
        const perm = (typeof activeRec.handle.queryPermission === 'function')
          ? await activeRec.handle.queryPermission({ mode: 'readwrite' }).catch(() => 'prompt')
          : 'prompt';
        if (perm === 'granted') {
          state.fileHandle = activeRec.handle;
        } else {
          state.pendingFileHandle = activeRec.handle;
        }
      }
    } catch (e) { }

    // Restaurar sesión previa desde OPFS / IndexedDB solo si el usuario no ha editado o abierto algo ya
    if (!state._userMutatedBeforeHydrate) {
      let session = await loadWorkingSessionAsync();
      let migratedImagesReady = null;
      if (!session && legacySession) {
        session = {
          planoEntities: legacySession.planoEntities || [],
          vistaEntities: legacySession.vistaEntities || [],
          imagesMeta: {}
        };
        migratedImagesReady = legacySession.migratedImages || {};
      }
      if (session) {
        const planoEnts = Array.isArray(session.planoEntities) ? session.planoEntities : [];
        const vistaEnts = Array.isArray(session.vistaEntities) ? session.vistaEntities : [];
        if (vistaEnts.length > 0) {
          try { upgradeExistingVistaSymbolsTables(vistaEnts); } catch (e) { }
        }
        const restoredImgs = migratedImagesReady || {};
        if (!migratedImagesReady && session.imagesMeta && typeof session.imagesMeta === 'object') {
          for (const [imgId, meta] of Object.entries(session.imagesMeta)) {
            if (!meta) continue;
            const asset = { ...meta, id: meta.id || imgId, objectUrl: null };
            await hydrateImageAssetObjectUrl(asset);
            if (asset.objectUrl || asset.opfsKey || asset.idbKey) restoredImgs[imgId] = asset;
          }
        }
        if (!state._userMutatedBeforeHydrate) {
          state.embeddedImages = restoredImgs;
          imageElementCache.clear();
          for (const imgId of Object.keys(restoredImgs)) getOrLoadCachedImage(imgId);
          state.planoScene.entities = planoEnts;
          state.vistaScene.entities = vistaEnts;
          state.entities = state.workspaceMode === 'vista' ? vistaEnts : planoEnts;

          if (vistaEnts.length > 0 && !hasVistaCajetinOnSheet(vistaEnts)) {
            state.vistaCajetin.visible = false;
          } else if (hasVistaCajetinOnSheet(vistaEnts)) {
            syncVistaCajetinStateFromEntities(vistaEnts);
            state.vistaCajetin.visible = true;
            state.vistaCajetinDismissed = false;
          }
          syncVistaCajetinInputsFromState();

          disposeHistoryArray(state.planoScene.history);
          disposeHistoryArray(state.vistaScene.history);
          state.planoScene.history = [createHistoryEntry(planoEnts)];
          state.planoScene.historyIndex = 0;
          state.vistaScene.history = [createHistoryEntry(vistaEnts)];
          state.vistaScene.historyIndex = 0;
          state.history = state.workspaceMode === 'vista' ? state.vistaScene.history : state.planoScene.history;
          state.historyIndex = 0;
          state.savedSnapshot = getProjectDirtyFingerprint();
          if (legacySession) await persistWorkingSessionAsync().catch(() => { });
          updateStatusUI();
          updateDocNameUI();
          updateVistaTableQuickBarUI();
        }
      }
    }

    // Respaldo de bloques desde IndexedDB si localStorage quedó sin espacio
    try {
      if ((!state.library || state.library.length === 0) && idbAvailable) {
        const rec = await idbGet(STORE_BLOCKS, 'plano');
        if (rec && Array.isArray(rec.items) && rec.items.length > 0) {
          state.library = syncBlockNumbers(sortBlocksByBlockNum(rec.items));
          renderBlocksLibrary();
        }
      }
      if ((!state.vistaLibrary || state.vistaLibrary.length === 0) && idbAvailable) {
        const rec = await idbGet(STORE_BLOCKS, 'vista');
        if (rec && Array.isArray(rec.items) && rec.items.length > 0) {
          state.vistaLibrary = syncBlockNumbers(sortBlocksByBlockNum(rec.items));
          renderBlocksLibrary();
        }
      }
    } catch (e) { }
  }

  async function backupBlocksToIDB(scope, items) {
    if (!idbAvailable) return;
    await idbPut(STORE_BLOCKS, { id: scope, items, updatedAt: Date.now() });
  }

  return {
    caps,
    MAX_HISTORY_ENTRIES,
    formatBytes,
    get isIdbAvailable() { return idbAvailable; },
    get isOpfsAvailable() { return opfsAvailable; },
    get isHistoryOpInFlight() { return historyOpInFlight; },
    setHistoryOpInFlight(v) { historyOpInFlight = !!v; },
    get cachedProjectsIndex() { return cachedProjectsIndex; },
    set cachedProjectsIndex(v) { cachedProjectsIndex = Array.isArray(v) ? v : []; },
    storeImageBlob,
    getBlobForImageAsset,
    dataUrlToBlob,
    releaseImageAssetMemory,
    hydrateImageAssetObjectUrl,
    migrateDataUrlAssetToOffload,
    readPleFromStream,
    readPleFromFile,
    streamWritePleToSink,
    writePleToFileHandle,
    buildPleBlobStreaming,
    pickOpenPleFileHandle,
    pickSavePleFileHandle,
    persistActiveFileHandle,
    computeEntitiesHash,
    getProjectDirtyFingerprint,
    createHistoryEntry,
    normalizeHistoryEntry,
    disposeHistoryEntry,
    disposeHistoryArray,
    resolveHistoryEntryText,
    scheduleHistoryCompaction,
    scheduleSessionPersist,
    refreshProjectsIndexFromIDB,
    saveProjectToIndexedDB,
    readProjectStreamFromIndexedDB,
    getRawPleBlobFromIndexedDB,
    deleteProjectFromIndexedDB,
    hydrateOnStartup,
    backupBlocksToIDB
  };
})();

// Referencias DOM
const canvas = document.getElementById('cadCanvas');
const ctx = canvas.getContext('2d');
const canvasContainer = document.getElementById('canvasContainer');
const hudInstruction = document.getElementById('hudInstruction');
const dynamicInputBox = document.getElementById('dynamicInputBox');
const dynamicDistInput = document.getElementById('dynamicDistInput');
const blockHoverTooltip = document.getElementById('blockHoverTooltip');
const leftSidebar = document.getElementById('leftSidebar');
const leftSidebarResizer = document.getElementById('leftSidebarResizer');
const rightSidebar = document.getElementById('rightSidebar');

