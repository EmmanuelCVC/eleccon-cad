// =========================================================================
// 5. RENDERIZADO DEL CANVAS (CUADRÍCULA, RELLENOS, LÍNEAS, CÍRCULOS, BLOQUES)
// =========================================================================
function getCanvasDPR() {
  const raw = (typeof window !== 'undefined' && window.devicePixelRatio) ? window.devicePixelRatio : 1;
  return Math.max(1, Math.min(3, raw));
}

function getCanvasCssWidth() {
  return state.canvasCssWidth || (canvasContainer && canvasContainer.clientWidth) || (canvas && canvas.width) || 900;
}

function getCanvasCssHeight() {
  return state.canvasCssHeight || (canvasContainer && canvasContainer.clientHeight) || (canvas && canvas.height) || 650;
}

function getAdaptiveStrokeWidth(role = 'normal') {
  const baseZoomRef = state.workspaceMode === 'vista' ? 1.0 : 70;
  const zoomRatio = (state.pixelsPerMeter || baseZoomRef) / baseZoomRef;
  const factor = zoomRatio >= 1
    ? 1.0
    : Math.max(0.50, 0.50 + 0.50 * Math.pow(Math.max(0, zoomRatio), 0.7));
  const dpr = state.canvasDpr || getCanvasDPR();
  const minHairline = dpr >= 1.5 ? 0.45 : 0.58;

  if (role === 'selected') return Math.max(0.95, Number((1.60 * factor).toFixed(2)));
  if (role === 'detail') return Math.max(minHairline, Number((0.85 * factor).toFixed(2)));
  if (role === 'preview') return Math.max(minHairline, Number((1.05 * factor).toFixed(2)));
  if (role === 'paper') return Math.max(0.80, Number((1.20 * factor).toFixed(2)));
  return Math.max(minHairline, Number((0.95 * factor).toFixed(2)));
}

function resizeCanvas() {
  const dpr = getCanvasDPR();
  const cssW = Math.max(1, (canvasContainer && canvasContainer.clientWidth) || (canvas && canvas.width) || 900);
  const cssH = Math.max(1, (canvasContainer && canvasContainer.clientHeight) || (canvas && canvas.height) || 650);
  state.canvasCssWidth = cssW;
  state.canvasCssHeight = cssH;
  state.canvasDpr = dpr;
  canvas.width = Math.round(cssW * dpr);
  canvas.height = Math.round(cssH * dpr);
  if (canvas.style) {
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
  }
}

function getLayerColor(layerId, forceDark = false) {
  const isLight = !forceDark && state.gridTheme === 'light';
  const l = getLayerById(layerId);
  if (!l) return isLight ? '#111827' : '#ffffff';
  if (isLight) {
    if (l.autoLightContrast === false) return l.color || '#111827';
    return l.lightColor || computeAutoLightColor(l.color || '#111827');
  }
  return l.color || '#ffffff';
}

function renderLoop() {
  const dpr = state.canvasDpr || getCanvasDPR();
  const cssW = getCanvasCssWidth();
  const cssH = getCanvasCssHeight();
  if (ctx.setTransform) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  drawGrid();
  drawVistaPaperSheet();
  drawEntities();
  drawCableCalcOverlay();
  drawCurrentToolPreview();
  drawSnapIndicator();

  requestAnimationFrame(renderLoop);
}

function drawVistaPaperSheet() {
  if (state.workspaceMode !== 'vista') return;
  const w = Math.max(0.1, state.vistaPaperWidth || 30.0);
  const h = Math.max(0.1, state.vistaPaperHeight || 20.0);
  const topLeft = worldToScreen(0, h);
  const bottomRight = worldToScreen(w, 0);
  const sw = bottomRight.x - topLeft.x;
  const sh = bottomRight.y - topLeft.y;
  if (sw < 2 || sh < 2) return;

  const isLight = state.gridTheme === 'light';
  ctx.save();

  // Sombra exterior y fondo sutil de la hoja de papel
  ctx.fillStyle = isLight ? 'rgba(241, 245, 249, 0.45)' : 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(topLeft.x + 5, topLeft.y + 5, sw, sh);

  ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.55)' : 'rgba(37, 37, 38, 0.42)';
  ctx.fillRect(topLeft.x, topLeft.y, sw, sh);

  // Borde principal de la hoja de papel (trazo fino y nítido)
  ctx.strokeStyle = isLight ? '#0078d4' : '#3794ff';
  ctx.lineWidth = getAdaptiveStrokeWidth('paper');
  ctx.strokeRect(topLeft.x, topLeft.y, sw, sh);

  // Margen interno de referencia (2.5% del tamaño menor) cuando no hay cajetín
  if (!hasVistaCajetinOnSheet()) {
    const marginM = Math.min(w, h) * 0.025;
    const mTL = worldToScreen(marginM, h - marginM);
    const mBR = worldToScreen(w - marginM, marginM);
    ctx.strokeStyle = isLight ? 'rgba(2, 132, 199, 0.40)' : 'rgba(56, 189, 248, 0.34)';
    ctx.lineWidth = 0.75;
    ctx.setLineDash([5, 4]);
    ctx.strokeRect(mTL.x, mTL.y, mBR.x - mTL.x, mBR.y - mTL.y);
    ctx.setLineDash([]);
  }

  // Etiqueta superior de la hoja de papel en milímetros
  const label = `HOJA DE PAPEL: ${w.toFixed(0)} mm × ${h.toFixed(0)} mm`;
  ctx.font = '600 12px "Segoe UI", sans-serif';
  const tw = ctx.measureText(label).width + 14;
  ctx.fillStyle = isLight ? '#0284c7' : '#1f6feb';
  ctx.fillRect(topLeft.x, topLeft.y - 24, tw, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(label, topLeft.x + 7, topLeft.y - 9);

  ctx.restore();
}

function drawGrid() {
  const safeG = (typeof state.gridSize === 'number' && Number.isFinite(state.gridSize) && state.gridSize > 0)
    ? state.gridSize
    : (state.workspaceMode === 'vista' ? 10 : 0.1);
  const safePpm = Math.max(1e-6, Number(state.pixelsPerMeter) || 1);
  const isLight = state.gridTheme === 'light';
  const cssW = getCanvasCssWidth();
  const cssH = getCanvasCssHeight();
  const dpr = state.canvasDpr || getCanvasDPR();
  const snapPx = v => (Math.round(v * dpr) + 0.5) / dpr;

  if (isLight) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cssW, cssH);
  }

  const topLeft = screenToWorld(0, 0);
  const bottomRight = screenToWorld(cssW, cssH);

  // Escalar el paso dinámicamente en serie 1-2-5 × 10^k sin tope superior,
  // evitando que al alejar mucho el zoom vuelva al paso base pequeño y sature la pantalla.
  const minPxStep = 14;
  let effectiveStep = safeG;
  if (effectiveStep * safePpm < minPxStep) {
    const rawFactor = minPxStep / (effectiveStep * safePpm);
    const pow10 = Math.pow(10, Math.floor(Math.log10(Math.max(1, rawFactor))));
    let niceMult = pow10;
    if (rawFactor > 5 * pow10) niceMult = 10 * pow10;
    else if (rawFactor > 2 * pow10) niceMult = 5 * pow10;
    else if (rawFactor > pow10) niceMult = 2 * pow10;
    effectiveStep = safeG * niceMult;
  }

  let iStartX = Math.floor(topLeft.x / effectiveStep);
  let iEndX = Math.ceil(bottomRight.x / effectiveStep);
  let iStartY = Math.floor(bottomRight.y / effectiveStep);
  let iEndY = Math.ceil(topLeft.y / effectiveStep);

  // Guarda de seguridad absoluta contra exceso de líneas en cualquier nivel de zoom
  const maxLinesPerAxis = Math.max(80, Math.ceil(Math.max(cssW, cssH) / 10) + 12);
  const spanCount = Math.max(iEndX - iStartX, iEndY - iStartY);
  if (!Number.isFinite(spanCount) || spanCount > maxLinesPerAxis) {
    const boost = Math.ceil(spanCount / maxLinesPerAxis);
    if (Number.isFinite(boost) && boost > 1) {
      effectiveStep *= boost;
      iStartX = Math.floor(topLeft.x / effectiveStep);
      iEndX = Math.ceil(bottomRight.x / effectiveStep);
      iStartY = Math.floor(bottomRight.y / effectiveStep);
      iEndY = Math.ceil(topLeft.y / effectiveStep);
    }
  }

  const majorStroke = isLight ? 'rgba(148, 163, 184, 0.55)' : 'rgba(255, 255, 255, 0.095)';
  const minorStroke = isLight ? 'rgba(203, 213, 225, 0.42)' : 'rgba(255, 255, 255, 0.042)';

  // Líneas finas tipo CAD agrupadas en 2 trazos (menores y mayores) para máximo rendimiento
  ctx.save();
  ctx.lineCap = 'butt';
  ctx.lineWidth = Math.max(0.45, Math.min(0.85, 0.85 / dpr));

  // 1) Líneas menores
  ctx.strokeStyle = minorStroke;
  ctx.beginPath();
  for (let ix = iStartX; ix <= iEndX; ix++) {
    if (ix % 5 === 0) continue;
    const sx = snapPx(worldToScreen(ix * effectiveStep, 0).x);
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, cssH);
  }
  for (let iy = iStartY; iy <= iEndY; iy++) {
    if (iy % 5 === 0) continue;
    const sy = snapPx(worldToScreen(0, iy * effectiveStep).y);
    ctx.moveTo(0, sy);
    ctx.lineTo(cssW, sy);
  }
  ctx.stroke();

  // 2) Líneas mayores (cada 5 divisiones)
  ctx.strokeStyle = majorStroke;
  ctx.beginPath();
  for (let ix = iStartX; ix <= iEndX; ix++) {
    if (ix % 5 !== 0) continue;
    const sx = snapPx(worldToScreen(ix * effectiveStep, 0).x);
    ctx.moveTo(sx, 0);
    ctx.lineTo(sx, cssH);
  }
  for (let iy = iStartY; iy <= iEndY; iy++) {
    if (iy % 5 !== 0) continue;
    const sy = snapPx(worldToScreen(0, iy * effectiveStep).y);
    ctx.moveTo(0, sy);
    ctx.lineTo(cssW, sy);
  }
  ctx.stroke();

  // Ejes Cartesianos (0,0) estilo AutoCAD (Rojo X, Verde Y) en trazo fino
  const origin = worldToScreen(0, 0);
  const ox = snapPx(origin.x);
  const oy = snapPx(origin.y);
  ctx.lineWidth = Math.max(0.60, Math.min(0.95, 0.95 / dpr));

  // Eje X (Rojo tenue)
  ctx.strokeStyle = isLight ? 'rgba(220, 38, 38, 0.50)' : 'rgba(239, 68, 68, 0.42)';
  ctx.beginPath();
  ctx.moveTo(0, oy);
  ctx.lineTo(cssW, oy);
  ctx.stroke();

  // Eje Y (Verde tenue)
  ctx.strokeStyle = isLight ? 'rgba(22, 163, 74, 0.50)' : 'rgba(34, 197, 94, 0.42)';
  ctx.beginPath();
  ctx.moveTo(ox, 0);
  ctx.lineTo(ox, cssH);
  ctx.stroke();

  // Etiqueta (0,0)
  ctx.fillStyle = isLight ? '#475569' : '#9d9d9d';
  ctx.font = '11px Consolas, monospace';
  ctx.fillText('(0,0)', origin.x + 5, origin.y - 5);
  ctx.restore();
}

function drawDimensionText(x1, y1, x2, y2, color = '#8b949e', customPrefix = '') {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < 0.0005) return;
  const p1 = worldToScreen(x1, y1);
  const p2 = worldToScreen(x2, y2);
  const screenLen = Math.hypot(p2.x - p1.x, p2.y - p1.y);
  if (screenLen < 38) return; // Evitar saturar si está muy alejado

  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const isVista = state.workspaceMode === 'vista';
  const decimals = isVista ? (state.gridSize < 1 ? 1 : 0) : (state.gridSize < 0.01 ? 3 : 2);
  const txt = `${customPrefix}${len.toFixed(decimals)}${getActiveUnitSuffix()}`;
  const isLight = state.gridTheme === 'light';

  ctx.save();
  ctx.font = '11px Consolas, monospace';
  const w = ctx.measureText(txt).width + 8;
  ctx.fillStyle = isLight ? 'rgba(255, 255, 255, 0.88)' : 'rgba(15, 18, 23, 0.82)';
  ctx.fillRect(mx - w / 2, my - 9, w, 16);
  if (isLight) {
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 0.8;
    ctx.strokeRect(mx - w / 2, my - 9, w, 16);
  }
  ctx.fillStyle = isLight && color === '#8b949e' ? '#334155' : color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(txt, mx, my);
  ctx.restore();
}

function drawSingleFillShape(f, isSelected) {
  const fAlpha = getEntityStrokeAlpha(f);
  if (fAlpha <= 0 && !isSelected) return;
  ctx.save();
  ctx.beginPath();
  if (f.shape === 'circle') {
    const cScreen = worldToScreen(f.cx, f.cy);
    const rScreen = f.r * state.pixelsPerMeter;
    ctx.arc(cScreen.x, cScreen.y, rScreen, 0, Math.PI * 2);
  } else if (f.points && f.points.length >= 3) {
    const p0 = worldToScreen(f.points[0].x, f.points[0].y);
    ctx.moveTo(p0.x, p0.y);
    for (let i = 1; i < f.points.length; i++) {
      const pi = worldToScreen(f.points[i].x, f.points[i].y);
      ctx.lineTo(pi.x, pi.y);
    }
    ctx.closePath();
  }
  if (fAlpha > 0) {
    ctx.globalAlpha = fAlpha;
    ctx.fillStyle = '#000000';
    ctx.fill();
  }

  if (isSelected) {
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.fill();
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = getAdaptiveStrokeWidth('selected');
    ctx.setLineDash([5, 3]);
    ctx.stroke();
  }
  ctx.restore();
}

// =========================================================================
// METADATOS DE PROYECTO (.PLE) Y CUADROS DE IMAGEN INCRUSTADOS (PNG / JPEG)
// =========================================================================
const imageElementCache = new Map();

function createDefaultProjectMeta(overrides = null) {
  const nowIso = new Date().toISOString();
  const base = {
    fileFormat: 'PLE (Plano Eléctrico CAD)',
    formatVersion: PLE_FORMAT_VERSION,
    software: PLE_SOFTWARE_NAME,
    createdAt: nowIso,
    updatedAt: nowIso,
    revision: 0,
    author: (state.vistaCajetin && state.vistaCajetin.profesional) || DEFAULT_VISTA_CAJETIN.profesional,
    notes: ''
  };
  if (overrides && typeof overrides === 'object') {
    return { ...base, ...overrides };
  }
  return base;
}

function normalizeProjectMeta(rawMeta) {
  const def = createDefaultProjectMeta();
  if (!rawMeta || typeof rawMeta !== 'object') return def;
  return {
    ...def,
    ...rawMeta,
    createdAt: rawMeta.createdAt || def.createdAt,
    updatedAt: rawMeta.updatedAt || rawMeta.createdAt || def.updatedAt,
    revision: Number.isFinite(Number(rawMeta.revision)) ? Math.max(0, Number(rawMeta.revision)) : 0
  };
}

function saveProjectMetaToStorage() {
  try {
    if (!state.projectMeta) state.projectMeta = createDefaultProjectMeta();
    localStorage.setItem(STORAGE_KEY_PROJECT_META, JSON.stringify(state.projectMeta));
  } catch (e) { }
}

function saveEmbeddedImagesToStorage() {
  if (PLEStorage.isIdbAvailable || PLEStorage.isOpfsAvailable) {
    PLEStorage.scheduleSessionPersist();
  }
}

function getOrLoadCachedImage(imageId) {
  if (!imageId || !state.embeddedImages || !state.embeddedImages[imageId]) return null;
  const asset = state.embeddedImages[imageId];
  if (!asset) return null;
  const srcUrl = asset.objectUrl || asset.dataUrl || null;
  if (!srcUrl) {
    if (!asset._hydrating && (asset.opfsKey || asset.idbKey || asset._blob)) {
      asset._hydrating = true;
      PLEStorage.hydrateImageAssetObjectUrl(asset).then(() => {
        asset._hydrating = false;
        if (asset.objectUrl) getOrLoadCachedImage(imageId);
      }).catch(() => { asset._hydrating = false; });
    }
    return null;
  }
  const cached = imageElementCache.get(imageId);
  if (cached && cached._src === srcUrl) return cached;
  if (typeof Image !== 'function') return null;
  const img = new Image();
  img._src = srcUrl;
  img.onload = () => {
    if ((!asset.naturalWidth || !asset.naturalHeight) && img.naturalWidth > 0 && img.naturalHeight > 0) {
      asset.naturalWidth = img.naturalWidth;
      asset.naturalHeight = img.naturalHeight;
    }
  };
  img.src = srcUrl;
  imageElementCache.set(imageId, img);
  return img;
}

function normalizeImageFooterFontHeight(val) {
  const n = Number(val);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.round(Math.max(1.5, Math.min(40, n)) * 10) / 10;
}

function getImageFrameFooterGeometry(ent) {
  if (!ent || ent.type !== 'imageFrame') return null;
  const raw = typeof ent.footerLabel === 'string' ? ent.footerLabel.trim() : '';
  if (!raw) return null;
  const w = Math.max(10, Number(ent.w) || 120);
  const customFontH = normalizeImageFooterFontHeight(ent.footerFontHeight);
  let footerH;
  let fontH;
  if (customFontH !== null) {
    fontH = customFontH;
    footerH = roundCoord(Math.max(fontH * 1.75, fontH + 2.4));
  } else {
    footerH = roundCoord(Math.max(6, Math.min(13, w * 0.085)));
    fontH = roundCoord(Math.max(3.2, Math.min(7.2, footerH * 0.56)));
  }
  const boxY = roundCoord(ent.y - footerH);
  const textW = measureWorldTextWidth(raw, 'Arial', fontH, true);
  const textX = roundCoord(ent.x + (w - textW) * 0.5);
  const textY = roundCoord(boxY + (footerH - fontH) * 0.5 + fontH * 0.14);
  return { label: raw, footerH, fontH, boxY, boxTopY: ent.y, x: ent.x, w, textX, textY };
}

function setImageFrameFooterLabel(frameId, nextLabel) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent) return false;
  const allowed = ['', 'UBICACIÓN', 'LOCALIZACIÓN'];
  const normalized = allowed.includes(nextLabel) ? nextLabel : '';
  if ((ent.footerLabel || '') === normalized) return false;
  ent.footerLabel = normalized;
  if (normalized && normalizeImageFooterFontHeight(ent.footerFontHeight) === null) {
    const w = Math.max(10, Number(ent.w) || 120);
    const defBoxH = Math.max(6, Math.min(13, w * 0.085));
    const defFontH = Math.max(3.2, Math.min(7.2, defBoxH * 0.56));
    ent.footerFontHeight = Math.round(defFontH * 2) / 2;
  }
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast(normalized ? `Pie de imagen: ${normalized}` : 'Pie de imagen: En blanco', normalized ? 'text_fields' : 'image');
  return true;
}

function setImageFrameFooterFontHeight(frameId, dirOrTargetHeight) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent) return false;
  const fg = getImageFrameFooterGeometry(ent);
  const curH = normalizeImageFooterFontHeight(ent.footerFontHeight) || (fg ? fg.fontH : 4.5);
  let nextH;
  if (dirOrTargetHeight && typeof dirOrTargetHeight === 'object' && dirOrTargetHeight.targetHeight !== undefined) {
    const raw = Number(dirOrTargetHeight.targetHeight);
    if (!Number.isFinite(raw)) return false;
    nextH = raw;
  } else {
    const dir = Number(dirOrTargetHeight) >= 0 ? 1 : -1;
    const step = curH >= 10 ? 1 : 0.5;
    nextH = curH + dir * step;
  }
  const clamped = normalizeImageFooterFontHeight(nextH);
  if (clamped === null || Math.abs(clamped - curH) < 0.01) return false;
  ent.footerFontHeight = clamped;
  pushHistory();
  updateVistaTableQuickBarUI();
  updateStatusUI();
  return true;
}

const IMG_SVG_CROP = '<svg viewBox="0 0 24 24" width="15" height="15" fill="currentColor" style="display:inline-block;vertical-align:-2px;" aria-hidden="true"><path d="M17 21v-4H7q-.825 0-1.412-.587T5 15V5H1V3h4V1h2v14h14v2h-2v4h-2Zm0-8V7H9V5h8q.825 0 1.413.588T19 7v6h-2Z"/></svg>';

function normalizeImageRotation(deg) {
  const n = Number(deg);
  if (!Number.isFinite(n)) return 0;
  const mod = (((n % 360) + 360) % 360);
  const rounded = Math.round(mod * 10) / 10;
  return rounded >= 360 || Math.abs(rounded) < 0.05 ? 0 : rounded;
}

function toSignedImageAngle(deg) {
  const n = normalizeImageRotation(deg);
  return n > 180 ? Math.round((n - 360) * 10) / 10 : n;
}

function normalizeImageCrop(crop) {
  if (!crop || typeof crop !== 'object') {
    return { x: 0, y: 0, w: 1, h: 1 };
  }
  const minSize = 0.04;
  let x = Number(crop.x);
  let y = Number(crop.y);
  let w = Number(crop.w);
  let h = Number(crop.h);
  if (!Number.isFinite(x)) x = 0;
  if (!Number.isFinite(y)) y = 0;
  if (!Number.isFinite(w)) w = 1;
  if (!Number.isFinite(h)) h = 1;
  x = Math.max(0, Math.min(1 - minSize, x));
  y = Math.max(0, Math.min(1 - minSize, y));
  w = Math.max(minSize, Math.min(1 - x, w));
  h = Math.max(minSize, Math.min(1 - y, h));
  return {
    x: Math.round(x * 10000) / 10000,
    y: Math.round(y * 10000) / 10000,
    w: Math.round(w * 10000) / 10000,
    h: Math.round(h * 10000) / 10000
  };
}

function isImageCropActive(crop) {
  const c = normalizeImageCrop(crop);
  return c.x > 0.0005 || c.y > 0.0005 || c.w < 0.9995 || c.h < 0.9995;
}

function rotateCropRect90(crop, dir = 1) {
  const c = normalizeImageCrop(crop);
  if (dir >= 0) {
    return normalizeImageCrop({
      x: 1 - (c.y + c.h),
      y: c.x,
      w: c.h,
      h: c.w
    });
  }
  return normalizeImageCrop({
    x: c.y,
    y: 1 - (c.x + c.w),
    w: c.h,
    h: c.w
  });
}

function getRotatedImageDimensions(natW, natH, rotDeg = 0) {
  const w = Math.max(1, Number(natW) || 1);
  const h = Math.max(1, Number(natH) || 1);
  const rot = normalizeImageRotation(rotDeg);
  if (rot === 0 || rot === 180) return { rotW: w, rotH: h };
  if (rot === 90 || rot === 270) return { rotW: h, rotH: w };
  const rad = (rot * Math.PI) / 180;
  const c = Math.abs(Math.cos(rad));
  const s = Math.abs(Math.sin(rad));
  return {
    rotW: Math.max(1, w * c + h * s),
    rotH: Math.max(1, w * s + h * c)
  };
}

function getEffectiveImageFrameMetrics(ent, asset = null) {
  const a = asset || (ent && ent.imageId && state.embeddedImages ? state.embeddedImages[ent.imageId] : null);
  const natW = Math.max(1, Number((a && a.naturalWidth) || (ent && ent.naturalWidth) || (ent && ent.w) || 120));
  const natH = Math.max(1, Number((a && a.naturalHeight) || (ent && ent.naturalHeight) || (ent && ent.h) || 80));
  const rotDeg = normalizeImageRotation(ent ? ent.imgRotation : 0);
  const { rotW, rotH } = getRotatedImageDimensions(natW, natH, rotDeg);
  const crop = normalizeImageCrop(ent ? ent.imgCrop : null);
  const effW = Math.max(1, rotW * crop.w);
  const effH = Math.max(1, rotH * crop.h);
  return {
    natW,
    natH,
    rotDeg,
    rotW,
    rotH,
    crop,
    hasCrop: isImageCropActive(crop),
    effW,
    effH,
    effRatio: effW / effH
  };
}

function drawTransformedImageToCtx(targetCtx, img, dx, dy, dw, dh, rotDeg = 0, cropObj = null) {
  if (!targetCtx || !img || dw <= 0 || dh <= 0) return;
  const natW = Math.max(1, img.naturalWidth || img.width || 1);
  const natH = Math.max(1, img.naturalHeight || img.height || 1);
  const rot = normalizeImageRotation(rotDeg);
  const crop = normalizeImageCrop(cropObj);
  if (rot === 0 && !isImageCropActive(crop)) {
    targetCtx.drawImage(img, dx, dy, dw, dh);
    return;
  }
  const { rotW, rotH } = getRotatedImageDimensions(natW, natH, rot);
  const cropPxX = crop.x * rotW;
  const cropPxY = crop.y * rotH;
  const cropPxW = Math.max(1e-4, crop.w * rotW);
  const cropPxH = Math.max(1e-4, crop.h * rotH);
  const sx = dw / cropPxW;
  const sy = dh / cropPxH;
  targetCtx.save();
  targetCtx.beginPath();
  targetCtx.rect(dx, dy, dw, dh);
  targetCtx.clip();
  targetCtx.translate(dx - cropPxX * sx, dy - cropPxY * sy);
  targetCtx.scale(sx, sy);
  targetCtx.translate(rotW * 0.5, rotH * 0.5);
  targetCtx.rotate((rot * Math.PI) / 180);
  targetCtx.drawImage(img, -natW * 0.5, -natH * 0.5, natW, natH);
  targetCtx.restore();
}

function drawSingleImageFrameEntity(ent, isSelected, normalLW, selectedLW) {
  if (!ent || ent.type !== 'imageFrame') return;
  const pTL = worldToScreen(ent.x, ent.y + ent.h);
  const pBR = worldToScreen(ent.x + ent.w, ent.y);
  const pxW = pBR.x - pTL.x;
  const pxH = pBR.y - pTL.y;
  if (pxW < 0.5 || pxH < 0.5) return;

  const asset = ent.imageId && state.embeddedImages ? state.embeddedImages[ent.imageId] : null;
  ctx.save();
  if (asset && (asset.objectUrl || asset.dataUrl || asset.opfsKey || asset.idbKey || asset._blob)) {
    const img = getOrLoadCachedImage(ent.imageId);
    if (img && img.complete && img.naturalWidth > 0 && typeof ctx.drawImage === 'function') {
      const rotNorm = normalizeImageRotation(ent.imgRotation);
      if (rotNorm % 90 !== 0) {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(pTL.x, pTL.y, pxW, pxH);
      }
      drawTransformedImageToCtx(ctx, img, pTL.x, pTL.y, pxW, pxH, rotNorm, ent.imgCrop);
    } else {
      ctx.fillStyle = state.gridTheme === 'light' ? 'rgba(15, 23, 42, 0.06)' : 'rgba(56, 189, 248, 0.08)';
      ctx.fillRect(pTL.x, pTL.y, pxW, pxH);
    }
  } else {
    // Cuadro vacío: fondo tenue + diagonales + instrucción centrada
    ctx.fillStyle = state.gridTheme === 'light' ? 'rgba(2, 132, 199, 0.07)' : 'rgba(56, 189, 248, 0.08)';
    ctx.fillRect(pTL.x, pTL.y, pxW, pxH);
    ctx.strokeStyle = state.gridTheme === 'light' ? 'rgba(2, 132, 199, 0.35)' : 'rgba(56, 189, 248, 0.35)';
    ctx.lineWidth = Math.max(0.8, normalLW * 0.85);
    ctx.setLineDash([5, 4]);
    ctx.beginPath();
    ctx.moveTo(pTL.x, pTL.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.moveTo(pBR.x, pTL.y);
    ctx.lineTo(pTL.x, pBR.y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (pxW >= 54 && pxH >= 24) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(pTL.x + 2, pTL.y + 2, Math.max(1, pxW - 4), Math.max(1, pxH - 4));
      ctx.clip();
      const fontPx = Math.max(9, Math.min(14, pxW * 0.065));
      ctx.font = `600 ${fontPx.toFixed(1)}px "Segoe UI", Arial, sans-serif`;
      ctx.fillStyle = state.gridTheme === 'light' ? '#0369a1' : '#7dd3fc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('Doble clic para cargar PNG / JPG', pTL.x + pxW * 0.5, pTL.y + pxH * 0.5);
      ctx.restore();
    }
  }

  // Marco con línea (controlado por ent.hasBorder)
  if (ent.hasBorder !== false) {
    ctx.strokeStyle = isSelected ? '#38bdf8' : getLayerColor(ent.layer || 'MUROS');
    ctx.lineWidth = isSelected ? selectedLW : normalLW;
    if (isSelected) ctx.setLineDash([6, 4]);
    else ctx.setLineDash([]);
    ctx.strokeRect(pTL.x, pTL.y, pxW, pxH);
  } else if (isSelected) {
    // Aunque el marco esté desactivado, mostrar selección cian temporal al seleccionarlo
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = selectedLW;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(pTL.x, pTL.y, pxW, pxH);
  } else if (!asset) {
    // Cuadro vacío sin marco: guía punteada sutil para que el usuario pueda ubicarlo y hacer doble clic
    ctx.strokeStyle = state.gridTheme === 'light' ? 'rgba(71, 85, 105, 0.55)' : 'rgba(148, 163, 184, 0.55)';
    ctx.lineWidth = Math.max(0.8, normalLW * 0.8);
    ctx.setLineDash([4, 4]);
    ctx.strokeRect(pTL.x, pTL.y, pxW, pxH);
  }

  // Pie / Etiqueta inferior del cuadro de imagen (Ubicación / Localización / En blanco)
  const fg = getImageFrameFooterGeometry(ent);
  if (fg) {
    const fTL = worldToScreen(fg.x, fg.boxTopY);
    const fBR = worldToScreen(fg.x + fg.w, fg.boxY);
    const fPxW = fBR.x - fTL.x;
    const fPxH = fBR.y - fTL.y;
    if (ent.hasBorder !== false) {
      ctx.strokeStyle = isSelected ? '#38bdf8' : getLayerColor(ent.layer || 'MUROS');
      ctx.lineWidth = isSelected ? selectedLW : normalLW;
      if (isSelected) ctx.setLineDash([6, 4]);
      else ctx.setLineDash([]);
      ctx.strokeRect(fTL.x, fTL.y, fPxW, fPxH);
    }
    const fontPx = Math.max(4, fg.fontH * state.pixelsPerMeter);
    ctx.setLineDash([]);
    ctx.font = getCanvasCssFont('Arial', fontPx, true);
    ctx.fillStyle = isSelected ? '#38bdf8' : getLayerColor(ent.layer || 'MUROS');
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(fg.label, fTL.x + fPxW * 0.5, fTL.y + fPxH * 0.52);
  }
  ctx.restore();
}

function openImagePickerForFrame(frameId) {
  const target = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!target) return false;
  state.pendingImageFrameId = frameId;
  const inp = document.getElementById('fileInputImageFrame');
  if (inp) {
    inp.value = '';
    inp.click();
    return true;
  }
  return false;
}

async function applyImageDataToFrame(frameId, imgPayload) {
  const target = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!target || !imgPayload || (!imgPayload.blob && !imgPayload.dataUrl)) return false;

  const assetId = 'img_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 7);
  const sourceBlob = (imgPayload.blob instanceof Blob)
    ? imgPayload.blob
    : PLEStorage.dataUrlToBlob(imgPayload.dataUrl);
  if (!sourceBlob) {
    showToast('⚠️ No se pudo leer la imagen seleccionada');
    return false;
  }

  const stored = await PLEStorage.storeImageBlob(
    assetId,
    sourceBlob,
    imgPayload.mimeType || sourceBlob.type || 'image/png'
  );
  const previewUrl = stored.objectUrl || imgPayload.dataUrl;

  const finalize = (natW, natH) => {
    const safeW = Math.max(1, Number(natW) || 1);
    const safeH = Math.max(1, Number(natH) || 1);
    const ratio = safeW / safeH;
    if (!state.embeddedImages || typeof state.embeddedImages !== 'object') state.embeddedImages = {};
    state.embeddedImages[assetId] = {
      id: assetId,
      name: imgPayload.name || 'imagen.png',
      mimeType: stored.mimeType,
      naturalWidth: safeW,
      naturalHeight: safeH,
      byteSize: stored.byteSize,
      opfsKey: stored.opfsKey,
      idbKey: stored.idbKey,
      _blob: stored._blob,
      objectUrl: stored.objectUrl,
      addedAt: new Date().toISOString()
    };

    const topY = roundCoord(target.y + target.h);
    const curW = Math.max(10, Number(target.w) || 120);
    const newH = Math.max(5, roundCoord(curW / ratio));
    target.w = roundCoord(curW);
    target.h = newH;
    target.y = roundCoord(topY - newH);
    target.imageId = assetId;
    target.imageName = imgPayload.name || 'imagen.png';
    target.naturalWidth = safeW;
    target.naturalHeight = safeH;
    target.aspectRatio = ratio;
    target.imgRotation = 0;
    target.imgCrop = null;

    getOrLoadCachedImage(assetId);
    saveEmbeddedImagesToStorage();
    pushHistory();
    updateVistaTableQuickBarUI();
    updateStatusUI();
    updateDocNameUI();
    showToast(`🖼️ Imagen "${target.imageName}" cargada (${safeW}×${safeH} px → ${target.w}×${target.h} mm)`);
  };

  if (imgPayload.naturalWidth > 0 && imgPayload.naturalHeight > 0) {
    finalize(imgPayload.naturalWidth, imgPayload.naturalHeight);
    return true;
  }

  if (typeof Image === 'function' && previewUrl) {
    const probe = new Image();
    probe.onload = () => finalize(probe.naturalWidth || probe.width || 100, probe.naturalHeight || probe.height || 100);
    probe.onerror = () => {
      PLEStorage.releaseImageAssetMemory({ id: assetId, ...stored }, true);
      showToast('⚠️ No se pudo leer la imagen seleccionada (usa un PNG o JPEG válido)');
    };
    probe.src = previewUrl;
    return true;
  }
  finalize(120, 80);
  return true;
}

function handleImageFrameFileSelected(e) {
  const file = e && e.target && e.target.files ? e.target.files[0] : null;
  const frameId = state.pendingImageFrameId;
  state.pendingImageFrameId = null;
  if (e && e.target) e.target.value = '';
  if (!file || !frameId) return;

  const lower = (file.name || '').toLowerCase();
  const mime = (file.type || '').toLowerCase();
  const validType = mime === 'image/png' || mime === 'image/jpeg' || mime === 'image/jpg' ||
    lower.endsWith('.png') || lower.endsWith('.jpg') || lower.endsWith('.jpeg');
  if (!validType) {
    showToast('⚠️ Selecciona únicamente una imagen en formato PNG o JPEG (.png, .jpg, .jpeg)');
    return;
  }

  applyImageDataToFrame(frameId, {
    name: file.name || 'imagen.png',
    mimeType: mime || (lower.endsWith('.png') ? 'image/png' : 'image/jpeg'),
    blob: file,
    naturalWidth: file._naturalWidth || 0,
    naturalHeight: file._naturalHeight || 0
  }).catch(() => showToast('⚠️ No se pudo cargar la imagen seleccionada'));
}

function resizeImageFrameWidth(frameId, dirOrTargetWidth) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent) return false;
  const curW = Math.max(10, Number(ent.w) || 120);
  const curH = Math.max(5, Number(ent.h) || 80);
  const effMetrics = ent.imageId ? getEffectiveImageFrameMetrics(ent) : null;
  const ratio = (effMetrics && effMetrics.effRatio > 0)
    ? effMetrics.effRatio
    : (ent.aspectRatio > 0 ? ent.aspectRatio : (curW / curH));
  const maxW = Math.max(100, (state.vistaPaperWidth || 900) - 10);
  let nextW;
  if (dirOrTargetWidth && typeof dirOrTargetWidth === 'object' && dirOrTargetWidth.targetWidth !== undefined) {
    const raw = Number(dirOrTargetWidth.targetWidth);
    if (!Number.isFinite(raw)) return false;
    nextW = raw;
  } else {
    const dir = Number(dirOrTargetWidth) >= 0 ? 1 : -1;
    const step = curW >= 60 ? 10 : 5;
    nextW = curW + dir * step;
  }
  const clampedW = roundCoord(Math.max(10, Math.min(maxW, nextW)));
  const newH = roundCoord(Math.max(4, clampedW / ratio));
  const topY = roundCoord(ent.y + ent.h);
  if (Math.abs(clampedW - curW) < 0.05 && Math.abs(newH - curH) < 0.05) return false;

  ent.w = clampedW;
  ent.h = newH;
  ent.y = roundCoord(topY - newH);
  ent.aspectRatio = ratio;
  pushHistory();
  updateVistaTableQuickBarUI();
  updateStatusUI();
  return true;
}

function rotateImageFrameByStep(frameId, deltaDeg = 90, recordHistory = true) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent) return false;
  const step = Number(deltaDeg);
  if (!Number.isFinite(step) || step === 0) return false;
  const curW = Math.max(10, Number(ent.w) || 120);
  const curH = Math.max(5, Number(ent.h) || 80);
  const cx = ent.x + curW * 0.5;
  const cy = ent.y + curH * 0.5;
  const area = curW * curH;

  const prevRot = normalizeImageRotation(ent.imgRotation);
  const nextRot = normalizeImageRotation(prevRot + step);
  ent.imgRotation = nextRot;

  if (Math.abs(step) === 90 && isImageCropActive(ent.imgCrop)) {
    ent.imgCrop = rotateCropRect90(ent.imgCrop, step > 0 ? 1 : -1);
  }

  let newW = curW;
  let newH = curH;
  if (ent.imageId) {
    const m = getEffectiveImageFrameMetrics(ent);
    const effRatio = Math.max(0.05, Math.min(20, m.effRatio || 1));
    newW = roundCoord(Math.max(10, Math.sqrt(area * effRatio)));
    newH = roundCoord(Math.max(4, newW / effRatio));
    ent.aspectRatio = effRatio;
  } else if (Math.abs(step) === 90) {
    newW = roundCoord(curH);
    newH = roundCoord(curW);
    ent.aspectRatio = newW / Math.max(1, newH);
  }

  ent.w = newW;
  ent.h = newH;
  ent.x = roundCoord(cx - newW * 0.5);
  ent.y = roundCoord(cy - newH * 0.5);

  if (recordHistory) {
    pushHistory();
    updateVistaTableQuickBarUI();
    updateStatusUI();
    showToast(`Imagen rotada a ${nextRot}°`, 'rotate_right');
  }
  return true;
}

function applyImageFrameCropAndRotation(frameId, nextRotDeg, nextCropObj) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent) return false;
  const curW = Math.max(10, Number(ent.w) || 120);
  const curH = Math.max(5, Number(ent.h) || 80);
  const cx = ent.x + curW * 0.5;
  const cy = ent.y + curH * 0.5;

  const rotNorm = normalizeImageRotation(nextRotDeg);
  const cropNorm = normalizeImageCrop(nextCropObj);
  const hasCrop = isImageCropActive(cropNorm);

  ent.imgRotation = rotNorm;
  ent.imgCrop = hasCrop ? cropNorm : null;

  const m = getEffectiveImageFrameMetrics(ent);
  const effRatio = Math.max(0.05, Math.min(20, m.effRatio || 1));
  const maxW = Math.max(100, (state.vistaPaperWidth || 900) - 10);
  const maxH = Math.max(80, (state.vistaPaperHeight || 600) - 20);

  let newW = Math.max(10, Math.min(maxW, curW));
  let newH = newW / effRatio;
  if (newH > maxH) {
    newH = maxH;
    newW = Math.max(10, newH * effRatio);
  }
  newW = roundCoord(newW);
  newH = roundCoord(Math.max(4, newH));

  ent.w = newW;
  ent.h = newH;
  ent.x = roundCoord(cx - newW * 0.5);
  ent.y = roundCoord(cy - newH * 0.5);
  ent.aspectRatio = effRatio;

  pushHistory();
  updateVistaTableQuickBarUI();
  updateStatusUI();
  const parts = [];
  if (hasCrop) parts.push('recorte aplicado');
  if (rotNorm !== 0) parts.push(`rotación ${rotNorm}°`);
  showToast(parts.length ? `Imagen actualizada (${parts.join(', ')})` : 'Imagen restablecida al original', 'image');
  return true;
}

// =========================================================================
// MODAL INTERACTIVO DE RECORTE Y ROTACIÓN DE IMAGEN
// =========================================================================
const imgCropModalState = {
  open: false,
  frameId: null,
  img: null,
  natW: 100,
  natH: 100,
  rotDeg: 0,
  crop: { x: 0, y: 0, w: 1, h: 1 },
  aspectMode: 'free',
  imgRect: { x: 0, y: 0, w: 100, h: 100 },
  drag: null
};

function getCropModalTargetAspectRatio() {
  const mode = imgCropModalState.aspectMode;
  if (!mode || mode === 'free') return null;
  if (mode === 'original') {
    const { rotW, rotH } = getRotatedImageDimensions(imgCropModalState.natW, imgCropModalState.natH, imgCropModalState.rotDeg);
    return rotW / Math.max(1, rotH);
  }
  const num = parseFloat(mode);
  return Number.isFinite(num) && num > 0 ? num : null;
}

function fitCropBoxToAspectRatio(crop, targetRatio, rotW, rotH) {
  const c = normalizeImageCrop(crop);
  if (!targetRatio || !(targetRatio > 0)) return c;
  // targetRatio = (w * rotW) / (h * rotH) => w / h = targetRatio * (rotH / rotW)
  const normRatio = targetRatio * (rotH / Math.max(1, rotW));
  const cx = c.x + c.w * 0.5;
  const cy = c.y + c.h * 0.5;
  let nw = c.w;
  let nh = nw / normRatio;
  if (nh > c.h) {
    nh = c.h;
    nw = nh * normRatio;
  }
  if (nw > 1) {
    nw = 1;
    nh = nw / normRatio;
  }
  if (nh > 1) {
    nh = 1;
    nw = nh * normRatio;
  }
  let nx = Math.max(0, Math.min(1 - nw, cx - nw * 0.5));
  let ny = Math.max(0, Math.min(1 - nh, cy - nh * 0.5));
  return normalizeImageCrop({ x: nx, y: ny, w: nw, h: nh });
}

function syncCropModalAngleInputs() {
  const signed = toSignedImageAngle(imgCropModalState.rotDeg);
  const rEl = document.getElementById('rangeCropAngle');
  const iEl = document.getElementById('inputCropAngle');
  if (rEl) rEl.value = String(signed);
  if (iEl) iEl.value = String(signed);
}

function renderCropImageModalCanvas() {
  const canvasEl = document.getElementById('cropImageCanvas');
  if (!canvasEl || !imgCropModalState.open) return;
  const dpr = window.devicePixelRatio || 1;
  const cssW = Math.max(260, canvasEl.clientWidth || 640);
  const cssH = Math.max(200, canvasEl.clientHeight || 360);
  if (canvasEl.width !== Math.round(cssW * dpr) || canvasEl.height !== Math.round(cssH * dpr)) {
    canvasEl.width = Math.round(cssW * dpr);
    canvasEl.height = Math.round(cssH * dpr);
  }
  const c2 = canvasEl.getContext('2d');
  if (!c2) return;
  c2.save();
  c2.scale(dpr, dpr);
  c2.clearRect(0, 0, cssW, cssH);

  const img = imgCropModalState.img;
  const rotNorm = normalizeImageRotation(imgCropModalState.rotDeg);
  const { rotW, rotH } = getRotatedImageDimensions(imgCropModalState.natW, imgCropModalState.natH, rotNorm);

  const pad = 22;
  const availW = Math.max(40, cssW - pad * 2);
  const availH = Math.max(40, cssH - pad * 2);
  const fitScale = Math.min(availW / rotW, availH / rotH);
  const dispW = rotW * fitScale;
  const dispH = rotH * fitScale;
  const dispX = (cssW - dispW) * 0.5;
  const dispY = (cssH - dispH) * 0.5;
  imgCropModalState.imgRect = { x: dispX, y: dispY, w: dispW, h: dispH };

  // Fondo blanco suave bajo la imagen rotada para ver márgenes reales del PDF
  c2.fillStyle = '#ffffff';
  c2.fillRect(dispX, dispY, dispW, dispH);

  if (img && img.complete && img.naturalWidth > 0) {
    drawTransformedImageToCtx(c2, img, dispX, dispY, dispW, dispH, rotNorm, { x: 0, y: 0, w: 1, h: 1 });
  }

  const crop = normalizeImageCrop(imgCropModalState.crop);
  const cx = dispX + crop.x * dispW;
  const cy = dispY + crop.y * dispH;
  const cw = crop.w * dispW;
  const ch = crop.h * dispH;

  // Velo oscuro fuera del área de recorte
  c2.fillStyle = 'rgba(0, 0, 0, 0.65)';
  c2.fillRect(0, 0, cssW, cy);
  c2.fillRect(0, cy + ch, cssW, Math.max(0, cssH - (cy + ch)));
  c2.fillRect(0, cy, cx, ch);
  c2.fillRect(cx + cw, cy, Math.max(0, cssW - (cx + cw)), ch);

  // Rejilla de tercios dentro del recorte
  c2.strokeStyle = 'rgba(255, 255, 255, 0.30)';
  c2.lineWidth = 1;
  c2.beginPath();
  c2.moveTo(cx + cw / 3, cy); c2.lineTo(cx + cw / 3, cy + ch);
  c2.moveTo(cx + (2 * cw) / 3, cy); c2.lineTo(cx + (2 * cw) / 3, cy + ch);
  c2.moveTo(cx, cy + ch / 3); c2.lineTo(cx + cw, cy + ch / 3);
  c2.moveTo(cx, cy + (2 * ch) / 3); c2.lineTo(cx + cw, cy + (2 * ch) / 3);
  c2.stroke();

  // Borde del rectángulo de recorte
  c2.strokeStyle = '#3794ff';
  c2.lineWidth = 2;
  c2.strokeRect(cx, cy, cw, ch);

  // 8 manijas de ajuste (4 esquinas + 4 lados)
  const handles = [
    { x: cx, y: cy },
    { x: cx + cw * 0.5, y: cy },
    { x: cx + cw, y: cy },
    { x: cx + cw, y: cy + ch * 0.5 },
    { x: cx + cw, y: cy + ch },
    { x: cx + cw * 0.5, y: cy + ch },
    { x: cx, y: cy + ch },
    { x: cx, y: cy + ch * 0.5 }
  ];
  c2.fillStyle = '#0078d4';
  c2.strokeStyle = '#181818';
  c2.lineWidth = 1.5;
  for (const h of handles) {
    c2.fillRect(h.x - 4.5, h.y - 4.5, 9, 9);
    c2.strokeRect(h.x - 4.5, h.y - 4.5, 9, 9);
  }

  c2.restore();

  // Actualizar métricas en vivo
  const dimsEl = document.getElementById('cropImageDims');
  if (dimsEl) {
    const outPxW = Math.max(1, Math.round(rotW * crop.w));
    const outPxH = Math.max(1, Math.round(rotH * crop.h));
    const ent = state.entities.find(e => e.id === imgCropModalState.frameId && e.type === 'imageFrame');
    const curW = ent ? Math.max(10, Number(ent.w) || 120) : 120;
    const ratio = outPxW / Math.max(1, outPxH);
    const estH = Math.round((curW / ratio) * 10) / 10;
    dimsEl.innerHTML = `Resultado: <b>${outPxW} × ${outPxH} px</b> · Ángulo: <b>${rotNorm}°</b> · Cuadro: <b>${Math.round(curW * 10) / 10} × ${estH} mm</b>`;
  }
}

function hitTestCropModalHandle(px, py) {
  const r = imgCropModalState.imgRect;
  const c = normalizeImageCrop(imgCropModalState.crop);
  const cx = r.x + c.x * r.w;
  const cy = r.y + c.y * r.h;
  const cw = c.w * r.w;
  const ch = c.h * r.h;
  const tol = 10;
  const pts = [
    { mode: 'nw', x: cx, y: cy, cursor: 'nwse-resize' },
    { mode: 'ne', x: cx + cw, y: cy, cursor: 'nesw-resize' },
    { mode: 'se', x: cx + cw, y: cy + ch, cursor: 'nwse-resize' },
    { mode: 'sw', x: cx, y: cy + ch, cursor: 'nesw-resize' },
    { mode: 'n', x: cx + cw * 0.5, y: cy, cursor: 'ns-resize' },
    { mode: 's', x: cx + cw * 0.5, y: cy + ch, cursor: 'ns-resize' },
    { mode: 'e', x: cx + cw, y: cy + ch * 0.5, cursor: 'ew-resize' },
    { mode: 'w', x: cx, y: cy + ch * 0.5, cursor: 'ew-resize' }
  ];
  for (const p of pts) {
    if (Math.abs(px - p.x) <= tol && Math.abs(py - p.y) <= tol) return p;
  }
  if (px >= cx && px <= cx + cw && py >= cy && py <= cy + ch) {
    return { mode: 'move', cursor: 'move' };
  }
  return { mode: 'new', cursor: 'crosshair' };
}

function onCropModalPointerDown(e) {
  if (!imgCropModalState.open) return;
  const canvasEl = document.getElementById('cropImageCanvas');
  if (!canvasEl) return;
  const rect = canvasEl.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  const hit = hitTestCropModalHandle(px, py);
  const r = imgCropModalState.imgRect;
  const u = Math.max(0, Math.min(1, (px - r.x) / Math.max(1, r.w)));
  const v = Math.max(0, Math.min(1, (py - r.y) / Math.max(1, r.h)));
  imgCropModalState.drag = {
    mode: hit.mode,
    startPx: px,
    startPy: py,
    startU: u,
    startV: v,
    startCrop: { ...normalizeImageCrop(imgCropModalState.crop) }
  };
  if (canvasEl.setPointerCapture && e.pointerId !== undefined) {
    try { canvasEl.setPointerCapture(e.pointerId); } catch (_) { }
  }
  e.preventDefault();
}

function onCropModalPointerMove(e) {
  if (!imgCropModalState.open) return;
  const canvasEl = document.getElementById('cropImageCanvas');
  if (!canvasEl) return;
  const rect = canvasEl.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  const drag = imgCropModalState.drag;
  if (!drag) {
    const hit = hitTestCropModalHandle(px, py);
    canvasEl.style.cursor = hit.cursor;
    return;
  }
  const r = imgCropModalState.imgRect;
  const u = Math.max(0, Math.min(1, (px - r.x) / Math.max(1, r.w)));
  const v = Math.max(0, Math.min(1, (py - r.y) / Math.max(1, r.h)));
  const du = (px - drag.startPx) / Math.max(1, r.w);
  const dv = (py - drag.startPy) / Math.max(1, r.h);
  const sc = drag.startCrop;
  const minS = 0.04;

  const { rotW, rotH } = getRotatedImageDimensions(imgCropModalState.natW, imgCropModalState.natH, imgCropModalState.rotDeg);
  const targetRatio = getCropModalTargetAspectRatio();
  const normRatio = targetRatio ? targetRatio * (rotH / Math.max(1, rotW)) : null;

  let left = sc.x;
  let top = sc.y;
  let right = sc.x + sc.w;
  let bottom = sc.y + sc.h;

  if (drag.mode === 'move') {
    const nx = Math.max(0, Math.min(1 - sc.w, sc.x + du));
    const ny = Math.max(0, Math.min(1 - sc.h, sc.y + dv));
    imgCropModalState.crop = normalizeImageCrop({ x: nx, y: ny, w: sc.w, h: sc.h });
    renderCropImageModalCanvas();
    return;
  }

  if (drag.mode === 'new') {
    left = Math.min(drag.startU, u);
    right = Math.max(drag.startU, u);
    top = Math.min(drag.startV, v);
    bottom = Math.max(drag.startV, v);
    if (right - left < minS) right = Math.min(1, left + minS);
    if (bottom - top < minS) bottom = Math.min(1, top + minS);
    let next = normalizeImageCrop({ x: left, y: top, w: right - left, h: bottom - top });
    if (normRatio) next = fitCropBoxToAspectRatio(next, targetRatio, rotW, rotH);
    imgCropModalState.crop = next;
    renderCropImageModalCanvas();
    return;
  }

  if (drag.mode.includes('w')) left = Math.max(0, Math.min(right - minS, sc.x + du));
  if (drag.mode.includes('e')) right = Math.min(1, Math.max(left + minS, sc.x + sc.w + du));
  if (drag.mode.includes('n')) top = Math.max(0, Math.min(bottom - minS, sc.y + dv));
  if (drag.mode.includes('s')) bottom = Math.min(1, Math.max(top + minS, sc.y + sc.h + dv));

  let w = Math.max(minS, right - left);
  let h = Math.max(minS, bottom - top);

  if (normRatio) {
    if (drag.mode === 'n' || drag.mode === 's') {
      w = Math.min(1, h * normRatio);
      const cx = sc.x + sc.w * 0.5;
      left = Math.max(0, Math.min(1 - w, cx - w * 0.5));
      right = left + w;
      h = w / normRatio;
      if (drag.mode === 'n') top = Math.max(0, bottom - h);
      else bottom = Math.min(1, top + h);
    } else if (drag.mode === 'e' || drag.mode === 'w') {
      h = Math.min(1, w / normRatio);
      const cy = sc.y + sc.h * 0.5;
      top = Math.max(0, Math.min(1 - h, cy - h * 0.5));
      bottom = top + h;
      w = h * normRatio;
      if (drag.mode === 'w') left = Math.max(0, right - w);
      else right = Math.min(1, left + w);
    } else {
      // Esquina: ajustar manteniendo anclada la esquina opuesta
      const anchorX = drag.mode.includes('w') ? sc.x + sc.w : sc.x;
      const anchorY = drag.mode.includes('n') ? sc.y + sc.h : sc.y;
      const maxWAvail = drag.mode.includes('w') ? anchorX : (1 - anchorX);
      const maxHAvail = drag.mode.includes('n') ? anchorY : (1 - anchorY);
      h = w / normRatio;
      if (h > maxHAvail) {
        h = maxHAvail;
        w = h * normRatio;
      }
      if (w > maxWAvail) {
        w = maxWAvail;
        h = w / normRatio;
      }
      left = drag.mode.includes('w') ? anchorX - w : anchorX;
      top = drag.mode.includes('n') ? anchorY - h : anchorY;
    }
  }

  imgCropModalState.crop = normalizeImageCrop({ x: left, y: top, w, h });
  renderCropImageModalCanvas();
}

function onCropModalPointerUp() {
  imgCropModalState.drag = null;
}

function openCropImageFrameModal(frameId) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent || !ent.imageId) {
    showToast('Primero carga una imagen PNG o JPG en este cuadro', 'image');
    return false;
  }
  const asset = state.embeddedImages ? state.embeddedImages[ent.imageId] : null;
  const img = getOrLoadCachedImage(ent.imageId);
  const modal = document.getElementById('modalCropImageFrame');
  if (!modal) return false;

  imgCropModalState.open = true;
  imgCropModalState.frameId = frameId;
  imgCropModalState.img = img;
  imgCropModalState.natW = Math.max(1, (img && img.naturalWidth) || (asset && asset.naturalWidth) || ent.naturalWidth || 100);
  imgCropModalState.natH = Math.max(1, (img && img.naturalHeight) || (asset && asset.naturalHeight) || ent.naturalHeight || 100);
  imgCropModalState.rotDeg = normalizeImageRotation(ent.imgRotation);
  imgCropModalState.crop = normalizeImageCrop(ent.imgCrop);
  imgCropModalState.aspectMode = 'free';
  imgCropModalState.drag = null;

  const selAspect = document.getElementById('selectCropAspect');
  if (selAspect) selAspect.value = 'free';
  syncCropModalAngleInputs();

  modal.classList.add('open');
  if (img && (!img.complete || img.naturalWidth === 0)) {
    img.addEventListener('load', () => {
      imgCropModalState.natW = Math.max(1, img.naturalWidth || imgCropModalState.natW);
      imgCropModalState.natH = Math.max(1, img.naturalHeight || imgCropModalState.natH);
      renderCropImageModalCanvas();
    }, { once: true });
  }
  requestAnimationFrame(() => renderCropImageModalCanvas());
  return true;
}

function closeCropImageFrameModal() {
  imgCropModalState.open = false;
  imgCropModalState.drag = null;
  const modal = document.getElementById('modalCropImageFrame');
  if (modal) modal.classList.remove('open');
}

function rotateCropModalBy90(deltaDeg) {
  if (!imgCropModalState.open) return;
  imgCropModalState.rotDeg = normalizeImageRotation(imgCropModalState.rotDeg + deltaDeg);
  imgCropModalState.crop = rotateCropRect90(imgCropModalState.crop, deltaDeg >= 0 ? 1 : -1);
  syncCropModalAngleInputs();
  renderCropImageModalCanvas();
}

function setCropModalAngle(degVal) {
  if (!imgCropModalState.open) return;
  const n = parseFloat(degVal);
  if (!Number.isFinite(n)) return;
  imgCropModalState.rotDeg = normalizeImageRotation(n);
  syncCropModalAngleInputs();
  renderCropImageModalCanvas();
}

function resetCropImageModal() {
  if (!imgCropModalState.open) return;
  imgCropModalState.rotDeg = 0;
  imgCropModalState.crop = { x: 0, y: 0, w: 1, h: 1 };
  imgCropModalState.aspectMode = 'free';
  const selAspect = document.getElementById('selectCropAspect');
  if (selAspect) selAspect.value = 'free';
  syncCropModalAngleInputs();
  renderCropImageModalCanvas();
}

function applyCropImageModal() {
  if (!imgCropModalState.open || !imgCropModalState.frameId) return;
  const fid = imgCropModalState.frameId;
  const rot = imgCropModalState.rotDeg;
  const crop = { ...imgCropModalState.crop };
  closeCropImageFrameModal();
  applyImageFrameCropAndRotation(fid, rot, crop);
}

function toggleImageFrameBorder(frameId, nextHasBorder = null) {
  const ent = state.entities.find(e => e.id === frameId && e.type === 'imageFrame');
  if (!ent) return false;
  const targetVal = typeof nextHasBorder === 'boolean' ? nextHasBorder : (ent.hasBorder === false);
  if ((ent.hasBorder !== false) === targetVal) return false;
  ent.hasBorder = targetVal;
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast(targetVal ? '▭ Marco con línea activado' : '🖼️ Marco con línea desactivado');
  return true;
}

function drawEntities() {
  const baseZoomRef = state.workspaceMode === 'vista' ? 1.0 : 70;
  const zoomRatio = (state.pixelsPerMeter || baseZoomRef) / baseZoomRef;
  const normalLW = getAdaptiveStrokeWidth('normal');
  const detailLW = getAdaptiveStrokeWidth('detail');
  const selectedLW = getAdaptiveStrokeWidth('selected');

  // 0) Dibujar cuadros de imagen incrustados (imageFrame) en fondo para que líneas y cotas encima sean visibles
  for (const ent of state.entities) {
    if (!isEntityVisible(ent)) continue;
    if (ent.type === 'imageFrame') {
      drawSingleImageFrameEntity(ent, state.selectedIds.has(ent.id), normalLW, selectedLW);
    }
  }

  // 1) Dibujar primero los rellenos (fills) para que las líneas de borde se vean nítidas encima
  for (const ent of state.entities) {
    if (!isEntityVisible(ent)) continue;
    const isSelected = state.selectedIds.has(ent.id);
    if (ent.type === 'fill') {
      drawSingleFillShape(ent, isSelected);
    } else if (ent.type === 'blockRef') {
      const bFills = transformBlockFills(ent);
      for (const bf of bFills) {
        drawSingleFillShape(bf, isSelected);
      }
    }
  }

  // 2) Dibujar líneas, círculos y bloques con grosor fino adaptativo al zoom
  for (const ent of state.entities) {
    if (!isEntityVisible(ent)) continue;
    const isSelected = state.selectedIds.has(ent.id);

    if (ent.type === 'line') {
      const p1 = worldToScreen(ent.x1, ent.y1);
      const p2 = worldToScreen(ent.x2, ent.y2);
      const dashed = isEntityDashed(ent);
      const dashPat = dashed ? getEntityScreenDashPattern(ent) : [];
      const alpha = getEntityStrokeAlpha(ent);

      ctx.save();
      if (isSelected && (dashed || alpha < 0.25)) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.20)';
        ctx.lineWidth = Math.max(1, normalLW * 0.85);
        ctx.setLineDash(alpha <= 0 ? [4, 4] : []);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      if (alpha > 0) {
        ctx.globalAlpha = alpha;
        if (isSelected) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = selectedLW;
          ctx.lineCap = dashed ? 'butt' : 'round';
          ctx.setLineDash(dashed ? dashPat : []);
        } else {
          ctx.strokeStyle = getLayerColor(ent.layer);
          ctx.lineWidth = normalLW;
          if (dashed) {
            ctx.lineCap = 'butt';
            ctx.setLineDash(dashPat);
          } else {
            ctx.setLineDash([]);
          }
        }

        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }

      if (isSelected) {
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(p1.x - 3.5, p1.y - 3.5, 7, 7);
        ctx.fillRect(p2.x - 3.5, p2.y - 3.5, 7, 7);
      }
      ctx.restore();

      if (state.showDims) {
        drawDimensionText(ent.x1, ent.y1, ent.x2, ent.y2, isSelected ? '#38bdf8' : '#8b949e');
      }
    } else if (ent.type === 'circle') {
      const cScreen = worldToScreen(ent.cx, ent.cy);
      const rScreen = ent.r * state.pixelsPerMeter;
      const alpha = getEntityStrokeAlpha(ent);

      ctx.save();
      if (isSelected && alpha < 0.25) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.20)';
        ctx.lineWidth = Math.max(1, normalLW * 0.85);
        ctx.setLineDash(alpha <= 0 ? [4, 4] : []);
        ctx.beginPath();
        ctx.arc(cScreen.x, cScreen.y, rScreen, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (alpha > 0) {
        ctx.globalAlpha = alpha;
        if (isSelected) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = selectedLW;
          ctx.setLineDash([6, 4]);
        } else {
          ctx.strokeStyle = getLayerColor(ent.layer);
          ctx.lineWidth = normalLW;
          ctx.setLineDash([]);
        }

        ctx.beginPath();
        ctx.arc(cScreen.x, cScreen.y, rScreen, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isSelected) {
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cScreen.x - 3.5, cScreen.y - 3.5, 7, 7);
        ctx.fillRect(cScreen.x + rScreen - 3.5, cScreen.y - 3.5, 7, 7);
        ctx.fillRect(cScreen.x - rScreen - 3.5, cScreen.y - 3.5, 7, 7);
        ctx.fillRect(cScreen.x - 3.5, cScreen.y + rScreen - 3.5, 7, 7);
        ctx.fillRect(cScreen.x - 3.5, cScreen.y - rScreen - 3.5, 7, 7);
      }
      ctx.restore();

      if (state.showDims) {
        drawDimensionText(ent.cx, ent.cy, ent.cx + ent.r, ent.cy, isSelected ? '#38bdf8' : '#8b949e', 'R=');
      }
    } else if (ent.type === 'ellipse') {
      const cScreen = worldToScreen(ent.cx, ent.cy);
      const rxScreen = Math.max(0.5, ent.rx * state.pixelsPerMeter);
      const ryScreen = Math.max(0.5, ent.ry * state.pixelsPerMeter);
      const rotRad = ((ent.rotation || 0) * Math.PI) / 180;
      const dashed = isEntityDashed(ent);
      const dashPat = dashed ? getEntityScreenDashPattern(ent) : [];
      const alpha = getEntityStrokeAlpha(ent);

      ctx.save();
      if (isSelected && (dashed || alpha < 0.25)) {
        ctx.globalAlpha = 1;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.20)';
        ctx.lineWidth = Math.max(1, normalLW * 0.85);
        ctx.setLineDash(alpha <= 0 ? [4, 4] : []);
        ctx.beginPath();
        ctx.ellipse(cScreen.x, cScreen.y, rxScreen, ryScreen, -rotRad, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (alpha > 0) {
        ctx.globalAlpha = alpha;
        if (isSelected) {
          ctx.strokeStyle = '#38bdf8';
          ctx.lineWidth = selectedLW;
          ctx.lineCap = dashed ? 'butt' : 'round';
          ctx.setLineDash(dashed ? dashPat : []);
        } else {
          ctx.strokeStyle = getLayerColor(ent.layer);
          ctx.lineWidth = normalLW;
          if (dashed) {
            ctx.lineCap = 'butt';
            ctx.setLineDash(dashPat);
          } else {
            ctx.setLineDash([]);
          }
        }
        ctx.beginPath();
        ctx.ellipse(cScreen.x, cScreen.y, rxScreen, ryScreen, -rotRad, 0, Math.PI * 2);
        ctx.stroke();
      }

      if (isSelected) {
        ctx.globalAlpha = 1;
        ctx.setLineDash([]);
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(cScreen.x - 3.5, cScreen.y - 3.5, 7, 7);
        for (const q of getEllipseQuadrants(ent)) {
          const qs = worldToScreen(q.x, q.y);
          ctx.fillRect(qs.x - 3.5, qs.y - 3.5, 7, 7);
        }
      }
      ctx.restore();

      if (state.showDims) {
        const quads = getEllipseQuadrants(ent);
        drawDimensionText(ent.cx, ent.cy, quads[0].x, quads[0].y, isSelected ? '#38bdf8' : '#8b949e', 'Rx=');
        drawDimensionText(ent.cx, ent.cy, quads[2].x, quads[2].y, isSelected ? '#38bdf8' : '#8b949e', 'Ry=');
      }
    } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      ctx.save();
      const col = isSelected ? '#38bdf8' : getLayerColor(ent.layer || 'ELECTRICO');
      ctx.strokeStyle = col;
      ctx.lineWidth = isSelected ? selectedLW : normalLW;
      if (isSelected) ctx.setLineDash([6, 4]);

      ctx.beginPath();
      const p0 = worldToScreen(ent.points[0].x, ent.points[0].y);
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < ent.points.length; i++) {
        const pi = worldToScreen(ent.points[i].x, ent.points[i].y);
        ctx.lineTo(pi.x, pi.y);
      }
      ctx.stroke();

      // Líneas paralelas (3 o 2) perfectamente perpendiculares en el centro de la línea arco
      ctx.setLineDash([]);
      ctx.lineWidth = isSelected ? selectedLW : detailLW;
      const ticks = computeWiringCenterTicks(ent.points, ent.tickCount || 3, getWiringTickScale(ent));
      for (const tk of ticks) {
        const tp1 = worldToScreen(tk.x1, tk.y1);
        const tp2 = worldToScreen(tk.x2, tk.y2);
        ctx.beginPath();
        ctx.moveTo(tp1.x, tp1.y);
        ctx.lineTo(tp2.x, tp2.y);
        ctx.stroke();
      }

      // Pequeño punto en el extremo inicial (y en el extremo final, o triángulo flecha si es Cableado Tablero)
      ctx.fillStyle = col;
      const dotPx = Math.max(0.9, getWiringEffectiveDotRadius(ent) * state.pixelsPerMeter);
      ctx.beginPath();
      ctx.arc(p0.x, p0.y, dotPx, 0, Math.PI * 2);
      ctx.fill();

      if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
        const a0 = worldToScreen(ent.arrowTriangle[0].x, ent.arrowTriangle[0].y);
        const a1 = worldToScreen(ent.arrowTriangle[1].x, ent.arrowTriangle[1].y);
        const a2 = worldToScreen(ent.arrowTriangle[2].x, ent.arrowTriangle[2].y);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.closePath();
        ctx.stroke();
      } else {
        const pEnd = worldToScreen(ent.points[ent.points.length - 1].x, ent.points[ent.points.length - 1].y);
        ctx.beginPath();
        ctx.arc(pEnd.x, pEnd.y, dotPx, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    } else if (ent.type === 'arrow') {
      const ag = computeArrowGeometry(ent);
      if (ag) {
        ctx.save();
        const col = isSelected ? '#38bdf8' : getLayerColor(ent.layer || 'MUROS');
        ctx.strokeStyle = col;
        ctx.fillStyle = col;
        ctx.lineWidth = isSelected ? selectedLW : normalLW;
        if (isSelected) ctx.setLineDash([6, 4]);
        const p1 = worldToScreen(ag.shaft.x1, ag.shaft.y1);
        const p2 = worldToScreen(ag.shaft.x2, ag.shaft.y2);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();

        ctx.setLineDash([]);
        const t0 = worldToScreen(ag.triangle[0].x, ag.triangle[0].y);
        const t1 = worldToScreen(ag.triangle[1].x, ag.triangle[1].y);
        const t2 = worldToScreen(ag.triangle[2].x, ag.triangle[2].y);
        ctx.beginPath();
        ctx.moveTo(t0.x, t0.y);
        ctx.lineTo(t1.x, t1.y);
        ctx.lineTo(t2.x, t2.y);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
        if (state.showDims) {
          drawDimensionText(ent.x1, ent.y1, ent.x2, ent.y2, isSelected ? '#38bdf8' : '#8b949e');
        }
      }
    } else if (ent.type === 'arc') {
      const ag = computeArcGeometry(ent);
      if (ag) {
        ctx.save();
        const col = isSelected ? '#38bdf8' : getLayerColor(ent.layer || 'MUROS');
        const arcLW = getArcScreenStrokeWidth(ent, isSelected, normalLW, selectedLW);
        const dashed = isEntityDashed(ent);
        const dashPat = dashed ? getEntityScreenDashPattern(ent) : [];
        const alpha = getEntityStrokeAlpha(ent);

        const p1 = worldToScreen(ent.x1, ent.y1);
        const pm = worldToScreen(ent.mx, ent.my);
        const p2 = worldToScreen(ent.x2, ent.y2);
        const traceArcPath = () => {
          ctx.beginPath();
          if (ag.isCollinear) {
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(pm.x, pm.y);
            ctx.lineTo(p2.x, p2.y);
          } else {
            const cScreen = worldToScreen(ag.cx, ag.cy);
            const rScreen = ag.r * state.pixelsPerMeter;
            ctx.arc(cScreen.x, cScreen.y, rScreen, ag.screenStartAngle, ag.screenEndAngle, ag.screenAnticlockwise);
          }
        };

        if (isSelected && (dashed || alpha < 0.25)) {
          ctx.globalAlpha = 1;
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.20)';
          ctx.lineWidth = Math.max(1, normalLW * 0.85);
          ctx.lineCap = 'round';
          ctx.setLineDash(alpha <= 0 ? [4, 4] : []);
          traceArcPath();
          ctx.stroke();
        }

        if (alpha > 0) {
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = col;
          ctx.lineWidth = arcLW;
          ctx.lineCap = dashed ? 'butt' : 'round';
          ctx.setLineDash(dashed ? dashPat : []);
          traceArcPath();
          ctx.stroke();
        }

        if (isSelected) {
          ctx.globalAlpha = 1;
          ctx.setLineDash([]);
          ctx.fillStyle = '#38bdf8';
          ctx.fillRect(p1.x - 3.5, p1.y - 3.5, 7, 7);
          ctx.fillRect(pm.x - 3.5, pm.y - 3.5, 7, 7);
          ctx.fillRect(p2.x - 3.5, p2.y - 3.5, 7, 7);
        }
        ctx.restore();

        if (state.showDims && !ag.isCollinear) {
          drawDimensionText(ag.cx, ag.cy, ent.x2, ent.y2, isSelected ? '#38bdf8' : '#8b949e', 'R=');
        }
      }
    } else if (ent.type === 'text') {
      drawSingleTextEntity(ent, isSelected);
    } else if (ent.type === 'blockRef') {
      const segs = transformBlockLines(ent);
      const circles = transformBlockCircles(ent);
      const ellipses = transformBlockEllipses(ent);
      const texts = transformBlockTexts(ent);
      ctx.save();
      for (const s of segs) {
        const sAlpha = getEntityStrokeAlpha(s);
        if (sAlpha <= 0 && !isSelected) continue;
        const p1 = worldToScreen(s.x1, s.y1);
        const p2 = worldToScreen(s.x2, s.y2);
        const sDashed = isEntityDashed(s);
        ctx.globalAlpha = sAlpha > 0 ? sAlpha : 0.25;
        ctx.strokeStyle = isSelected ? '#38bdf8' : getLayerColor(s.layer);
        ctx.lineWidth = isSelected ? selectedLW : detailLW;
        ctx.lineCap = sDashed ? 'butt' : 'round';
        if (sDashed) ctx.setLineDash(getEntityScreenDashPattern(s));
        else if (isSelected) ctx.setLineDash([5, 3]);
        else ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.setLineDash(isSelected ? [5, 3] : []);
      for (const c of circles) {
        const cAlpha = getEntityStrokeAlpha(c);
        if (cAlpha <= 0 && !isSelected) continue;
        const cScreen = worldToScreen(c.cx, c.cy);
        const rScreen = c.r * state.pixelsPerMeter;
        ctx.globalAlpha = cAlpha > 0 ? cAlpha : 0.25;
        ctx.strokeStyle = isSelected ? '#38bdf8' : getLayerColor(c.layer);
        ctx.lineWidth = isSelected ? selectedLW : detailLW;
        ctx.beginPath();
        ctx.arc(cScreen.x, cScreen.y, rScreen, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const el of ellipses) {
        const eAlpha = getEntityStrokeAlpha(el);
        if (eAlpha <= 0 && !isSelected) continue;
        const cScreen = worldToScreen(el.cx, el.cy);
        const rotRad = ((el.rotation || 0) * Math.PI) / 180;
        const eDashed = isEntityDashed(el);
        ctx.globalAlpha = eAlpha > 0 ? eAlpha : 0.25;
        ctx.strokeStyle = isSelected ? '#38bdf8' : getLayerColor(el.layer);
        ctx.lineWidth = isSelected ? selectedLW : detailLW;
        ctx.lineCap = eDashed ? 'butt' : 'round';
        if (eDashed) ctx.setLineDash(getEntityScreenDashPattern(el));
        else if (isSelected) ctx.setLineDash([5, 3]);
        else ctx.setLineDash([]);
        ctx.beginPath();
        ctx.ellipse(cScreen.x, cScreen.y, Math.max(0.5, el.rx * state.pixelsPerMeter), Math.max(0.5, el.ry * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
      for (const t of texts) {
        drawSingleTextEntity(t, isSelected);
      }
      // Punto de inserción del bloque (solo visible en zoom cercano o si está seleccionado para no tapar símbolos)
      if (isSelected || zoomRatio >= 0.55) {
        ctx.save();
        const piv = worldToScreen(ent.x, ent.y);
        ctx.setLineDash([]);
        ctx.fillStyle = isSelected ? '#00ff88' : 'rgba(56, 189, 248, 0.55)';
        const pivR = isSelected ? 3.5 : Math.min(2.0, 1.2 + 0.6 * zoomRatio);
        ctx.beginPath();
        ctx.arc(piv.x, piv.y, pivR, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 2b) Resaltar únicamente la fila seleccionada en Tabla Tablero de Circuitos (sin encender toda la tabla)
  const activeBoardRow = state.workspaceMode === 'vista' && typeof getActiveSelectedBoardRow === 'function'
    ? getActiveSelectedBoardRow()
    : null;
  if (activeBoardRow && activeBoardRow.info && activeBoardRow.row) {
    const bInfo = activeBoardRow.info;
    const bRow = activeBoardRow.row;
    const pTL = worldToScreen(bInfo.minX, bRow.topY);
    const pBR = worldToScreen(bInfo.maxX, bRow.bottomY);
    ctx.save();
    ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = Math.max(1.5, selectedLW);
    ctx.setLineDash([]);
    ctx.fillRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y);
    ctx.strokeRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y);
    ctx.restore();
  }

  // 2c) Si hay casillas de texto vinculadas seleccionadas, resaltar su celda origen y trazar línea guía punteada (solo en lienzo)
  if (state.selectedIds.size > 0 && typeof resolveLinkedCellEntity === 'function') {
    for (const sid of state.selectedIds) {
      const ent = state.entities.find(e => e && e.id === sid && e.type === 'text' && e.linkedCell);
      if (!ent) continue;
      const linkScope = ent.linkedCell.scope || 'vista';
      if (linkScope !== state.workspaceMode) continue;
      const srcCell = resolveLinkedCellEntity(ent.linkedCell);
      if (!srcCell || !srcCell.cellBox || typeof srcCell.cellBox.x !== 'number') continue;
      const cb = srcCell.cellBox;
      const cTL = worldToScreen(cb.x, cb.y + cb.h);
      const cBR = worldToScreen(cb.x + cb.w, cb.y);
      const cellMidScr = { x: (cTL.x + cBR.x) * 0.5, y: (cTL.y + cBR.y) * 0.5 };
      const tb = typeof getTextEntityBox === 'function' ? getTextEntityBox(ent) : null;
      const txtMidWorld = tb
        ? { x: (tb.minX + tb.maxX) * 0.5, y: (tb.minY + tb.maxY) * 0.5 }
        : { x: ent.x, y: ent.y };
      const txtMidScr = worldToScreen(txtMidWorld.x, txtMidWorld.y);

      ctx.save();
      ctx.fillStyle = 'rgba(34, 197, 94, 0.16)';
      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = Math.max(1.5, selectedLW);
      ctx.setLineDash([]);
      ctx.fillRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y);
      ctx.strokeRect(cTL.x, cTL.y, cBR.x - cTL.x, cBR.y - cTL.y);

      // Línea guía punteada desde el texto vinculado hasta la celda origen
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.80)';
      ctx.lineWidth = 1.25;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(txtMidScr.x, txtMidScr.y);
      ctx.lineTo(cellMidScr.x, cellMidScr.y);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#22c55e';
      ctx.beginPath();
      ctx.arc(txtMidScr.x, txtMidScr.y, 3, 0, Math.PI * 2);
      ctx.arc(cellMidScr.x, cellMidScr.y, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 3) Dibujar todos los vértices (grips) interactivos de los objetos seleccionados
  //    (y resaltar al instante el extremo de cualquier flecha colocada al pasar el cursor en modo Seleccionar)
  let highlightedArrowEnd = false;
  if (state.selectedIds.size > 0) {
    const grips = getSelectedVertexGrips();
    const canHoverGrip =
      (state.activeTool === 'select' && !state.gripMoveBase) ||
      (state.activeTool === 'scale' && !state.scaleBasePoint);
    const hoveredGrip = canHoverGrip
      ? findSelectedGripAtPoint(state.mouseWorld.x, state.mouseWorld.y)
      : state.gripMoveBase;
    if (hoveredGrip && (hoveredGrip.isArrowEnd || hoveredGrip.stretchArrowId)) {
      highlightedArrowEnd = true;
    }

    ctx.save();
    ctx.setLineDash([]);
    for (const g of grips) {
      const gs = worldToScreen(g.x, g.y);
      const hotX = hoveredGrip ? (hoveredGrip.gripX !== undefined ? hoveredGrip.gripX : hoveredGrip.x) : NaN;
      const hotY = hoveredGrip ? (hoveredGrip.gripY !== undefined ? hoveredGrip.gripY : hoveredGrip.y) : NaN;
      const isHot = hoveredGrip && Math.hypot(g.x - hotX, g.y - hotY) < 1e-4;
      const sz = isHot ? (g.isArrowEnd ? 11 : 8) : (g.isArrowEnd ? 9 : 6);
      ctx.fillStyle = isHot ? '#00ff88' : (g.isArrowEnd ? '#22c55e' : '#38bdf8');
      ctx.strokeStyle = '#0f1217';
      ctx.lineWidth = 1.0;
      ctx.fillRect(gs.x - sz / 2, gs.y - sz / 2, sz, sz);
      ctx.strokeRect(gs.x - sz / 2, gs.y - sz / 2, sz, sz);
    }
    ctx.restore();
  }

  if (!highlightedArrowEnd && state.activeTool === 'select' && !state.gripMoveBase &&
    (!state.directBodyDrag || !state.directBodyDrag.isDragging)) {
    const hoverArrowEnd = findArrowEndHandleAtPoint(state.mouseWorld.x, state.mouseWorld.y);
    if (hoverArrowEnd) {
      highlightedArrowEnd = true;
      const gs = worldToScreen(hoverArrowEnd.x, hoverArrowEnd.y);
      ctx.save();
      ctx.setLineDash([]);
      ctx.fillStyle = '#00ff88';
      ctx.strokeStyle = '#0f1217';
      ctx.lineWidth = 1.2;
      ctx.fillRect(gs.x - 5.5, gs.y - 5.5, 11, 11);
      ctx.strokeRect(gs.x - 5.5, gs.y - 5.5, 11, 11);
      ctx.restore();
    }
  }

  if (canvas && canvas.style && !state.isPanning) {
    canvas.style.cursor = highlightedArrowEnd ? 'pointer' : '';
  }
}

function drawSingleTextEntity(t, isSelected, overrideColor = null) {
  // Si es una casilla de tabla (cellBox), resaltar suavemente la casilla cuando el cursor pasa sobre ella o se está editando
  if (t.cellBox && typeof t.cellBox.x === 'number') {
    const cb = t.cellBox;
    const isEditingThis = state.editingInlineCellId === t.id;
    const isCellPickerHover = !overrideColor && Boolean(state.cellLinkPicker) &&
      t.id !== state.cellLinkPicker.targetTextId &&
      state.mouseWorld.x >= cb.x && state.mouseWorld.x <= cb.x + cb.w &&
      state.mouseWorld.y >= cb.y && state.mouseWorld.y <= cb.y + cb.h;
    const isHoveredCell = !overrideColor && !state.cellLinkPicker && state.activeTool === 'select' &&
      state.mouseWorld.x >= cb.x && state.mouseWorld.x <= cb.x + cb.w &&
      state.mouseWorld.y >= cb.y && state.mouseWorld.y <= cb.y + cb.h;
    if (isEditingThis || isCellPickerHover || isHoveredCell) {
      const pTL = worldToScreen(cb.x, cb.y + cb.h);
      const pBR = worldToScreen(cb.x + cb.w, cb.y);
      ctx.save();
      ctx.fillStyle = (isEditingThis || isCellPickerHover) ? 'rgba(0, 255, 136, 0.22)' : 'rgba(56, 189, 248, 0.10)';
      ctx.strokeStyle = (isEditingThis || isCellPickerHover) ? '#00ff88' : 'rgba(56, 189, 248, 0.65)';
      ctx.lineWidth = (isEditingThis || isCellPickerHover) ? 2.2 : 1.1;
      ctx.fillRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y);
      ctx.strokeRect(pTL.x, pTL.y, pBR.x - pTL.x, pBR.y - pTL.y);
      ctx.restore();
    }
  }

  const hasCellLink = !overrideColor && Boolean(t.linkedCell && typeof t.linkedCell === 'object');
  const linkedSrcCell = (hasCellLink && typeof resolveLinkedCellEntity === 'function')
    ? resolveLinkedCellEntity(t.linkedCell)
    : null;
  const linkCornerColor = linkedSrcCell ? '#22c55e' : '#ef4444';

  // Si es una casilla de tabla (cellBox) vinculada a otra celda, mostrar micro-triángulo en su esquina superior derecha
  if (hasCellLink && t.cellBox && typeof t.cellBox.x === 'number') {
    const cb = t.cellBox;
    const pTR = worldToScreen(cb.x + cb.w, cb.y + cb.h);
    const pBL = worldToScreen(cb.x, cb.y);
    const boxWpx = Math.abs(pTR.x - pBL.x);
    const boxHpx = Math.abs(pBL.y - pTR.y);
    if (boxWpx >= 6 && boxHpx >= 6) {
      const tri = Math.max(4, Math.min(7, Math.min(boxWpx, boxHpx) * 0.35));
      ctx.save();
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = linkCornerColor;
      ctx.beginPath();
      ctx.moveTo(pTR.x - tri, pTR.y);
      ctx.lineTo(pTR.x, pTR.y);
      ctx.lineTo(pTR.x, pTR.y + tri);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  if (!t.text && !t.cellBox) return;
  const tAlpha = getEntityStrokeAlpha(t);
  if (tAlpha <= 0 && !isSelected) return;
  const renderedLines = getTextEntityRenderedLines(t);
  const col = overrideColor || (isSelected ? '#38bdf8' : getLayerColor(t.layer));
  let drewFreeLinkCorner = false;

  for (const rl of renderedLines) {
    if (!rl.text) continue;
    const pt = worldToScreen(rl.x, rl.y);
    const fontPx = (rl.height || 0.12) * state.pixelsPerMeter;
    if (fontPx < 0.35) continue;
    // Usar 100px base (misma referencia que measureWorldTextWidth) + ctx.scale para evitar el tamaño mínimo del navegador al hacer zoom out
    const REF_FONT_PX = 100;
    const textScale = fontPx / REF_FONT_PX;
    const rad = -((rl.rotation || 0) * Math.PI) / 180;

    ctx.save();
    ctx.translate(pt.x, pt.y);
    ctx.rotate(rad);
    ctx.scale(textScale, textScale);
    ctx.font = getCanvasCssFont(rl.font || t.font || 'Arial', REF_FONT_PX, rl.bold, rl.italic);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.globalAlpha = tAlpha > 0 ? tAlpha : 0.25;
    ctx.fillStyle = col;
    ctx.fillText(rl.text, 0, 0);

    // Micro-triángulo verde (o rojo si el vínculo está roto) en esquina superior derecha de textos vinculados (solo lienzo)
    if (hasCellLink && !t.cellBox && !drewFreeLinkCorner) {
      drewFreeLinkCorner = true;
      const w = ctx.measureText(rl.text).width;
      const invS = 1 / Math.max(0.0005, textScale);
      const triPx = Math.max(4.5, Math.min(7, fontPx * 0.45));
      const sz = triPx * invS;
      const rx = w + 4 * invS;
      const ry = -REF_FONT_PX - 1 * invS;
      ctx.globalAlpha = 0.95;
      ctx.fillStyle = linkCornerColor;
      ctx.beginPath();
      ctx.moveTo(rx - sz, ry);
      ctx.lineTo(rx, ry);
      ctx.lineTo(rx, ry + sz);
      ctx.closePath();
      ctx.fill();
    }

    if (isSelected && !t.cellBox) {
      ctx.globalAlpha = 1;
      const w = ctx.measureText(rl.text).width;
      const invS = 1 / Math.max(0.0005, textScale);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 1.5 * invS;
      ctx.setLineDash([4 * invS, 3 * invS]);
      ctx.strokeRect(-2 * invS, -REF_FONT_PX, w + 4 * invS, REF_FONT_PX + 4 * invS);
      ctx.setLineDash([]);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(-3 * invS, -3 * invS, 6 * invS, 6 * invS);
    }
    ctx.restore();
  }
}

function drawCurrentToolPreview() {
  const cur = state.snappedWorld;
  const previewLW = getAdaptiveStrokeWidth('preview');
  const detailLW = getAdaptiveStrokeWidth('detail');

  // Guía infinita cuando se mantiene Ctrl o Alt al extender una línea recta
  if (cur.guideAxis) {
    const ga = cur.guideAxis;
    const pA = worldToScreen(ga.x0 - ga.ux * 1000, ga.y0 - ga.uy * 1000);
    const pB = worldToScreen(ga.x0 + ga.ux * 1000, ga.y0 + ga.uy * 1000);
    ctx.save();
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.45)';
    ctx.lineWidth = detailLW;
    ctx.setLineDash([4, 6]);
    ctx.beginPath();
    ctx.moveTo(pA.x, pA.y);
    ctx.lineTo(pB.x, pB.y);
    ctx.stroke();
    ctx.restore();
  }

  // 1) Vista previa en vivo de la herramienta Recortar (estilo AutoCAD: segmento a cortar en rojo discontinuo + X)
  if (state.activeTool === 'trim' && state.trimPreview && state.trimPreview.removedGeom) {
    const tp = state.trimPreview;
    const rg = tp.removedGeom;
    ctx.save();

    const traceRemovedPath = () => {
      ctx.beginPath();
      if (rg.type === 'line') {
        const p1 = worldToScreen(rg.x1, rg.y1);
        const p2 = worldToScreen(rg.x2, rg.y2);
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
      } else if (rg.type === 'circle') {
        const c = worldToScreen(rg.cx, rg.cy);
        ctx.arc(c.x, c.y, Math.max(0.5, rg.r * state.pixelsPerMeter), 0, Math.PI * 2);
      } else if (rg.type === 'arc') {
        const c = worldToScreen(rg.cx, rg.cy);
        const rScr = Math.max(0.5, rg.r * state.pixelsPerMeter);
        ctx.arc(c.x, c.y, rScr, -rg.aStart, -(rg.aStart + rg.sweepCCW), true);
      } else if (rg.type === 'polyline' && rg.points && rg.points.length >= 2) {
        const p0 = worldToScreen(rg.points[0].x, rg.points[0].y);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < rg.points.length; i++) {
          const pi = worldToScreen(rg.points[i].x, rg.points[i].y);
          ctx.lineTo(pi.x, pi.y);
        }
      }
    };

    // Halo suave rojo debajo + trazo discontinuo rojo encima
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.28)';
    ctx.lineWidth = Math.max(5, previewLW * 3.2);
    ctx.setLineDash([]);
    traceRemovedPath();
    ctx.stroke();

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = Math.max(2, previewLW * 1.45);
    ctx.setLineDash([6, 4]);
    traceRemovedPath();
    ctx.stroke();

    // Puntos de corte exactos en las intersecciones
    ctx.setLineDash([]);
    for (const cp of (tp.cutPoints || [])) {
      const sp = worldToScreen(cp.x, cp.y);
      ctx.fillStyle = '#ef4444';
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Marca "×" roja en el tramo que se eliminará
    if (tp.midMark) {
      const mp = worldToScreen(tp.midMark.x, tp.midMark.y);
      const xr = 5.5;
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2.1;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(mp.x - xr, mp.y - xr);
      ctx.lineTo(mp.x + xr, mp.y + xr);
      ctx.moveTo(mp.x + xr, mp.y - xr);
      ctx.lineTo(mp.x - xr, mp.y + xr);
      ctx.stroke();
    }

    ctx.restore();
  }

  // 1) Caja de selección (azul = ventana dentro, verde = cruce como AutoCAD)
  if (state.selectionBox) {
    const p1 = worldToScreen(state.selectionBox.x1, state.selectionBox.y1);
    const p2 = worldToScreen(state.selectionBox.x2, state.selectionBox.y2);
    const isCrossing = state.selectionBox.x2 < state.selectionBox.x1;

    ctx.save();
    ctx.fillStyle = isCrossing ? 'rgba(46, 160, 67, 0.16)' : 'rgba(47, 129, 247, 0.16)';
    ctx.strokeStyle = isCrossing ? '#3fb950' : '#2f81f7';
    ctx.lineWidth = 1.0;
    if (isCrossing) ctx.setLineDash([5, 4]);

    const rx = Math.min(p1.x, p2.x);
    const ry = Math.min(p1.y, p2.y);
    const rw = Math.abs(p2.x - p1.x);
    const rh = Math.abs(p2.y - p1.y);
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
    ctx.restore();
  }

  // 2) Línea Continua o Medir
  if ((state.activeTool === 'line' || state.activeTool === 'measure') && state.drawPoints.length > 0) {
    const last = state.drawPoints[state.drawPoints.length - 1];
    const p1 = worldToScreen(last.x, last.y);
    const p2 = worldToScreen(cur.x, cur.y);

    ctx.save();
    ctx.strokeStyle = state.activeTool === 'measure' ? '#facc15' : '#58a6ff';
    ctx.lineWidth = previewLW;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();

    drawDimensionText(last.x, last.y, cur.x, cur.y, '#58a6ff');
  }

  // 2a-bis) Flecha con punta rellena
  if (state.activeTool === 'arrow' && state.drawPoints.length === 1) {
    const start = state.drawPoints[0];
    const ag = computeArrowGeometry({
      x1: start.x,
      y1: start.y,
      x2: cur.x,
      y2: cur.y,
      headLen: getDefaultArrowHeadLen(),
      headRatio: 0.34
    });
    if (ag) {
      ctx.save();
      ctx.strokeStyle = '#58a6ff';
      ctx.fillStyle = '#58a6ff';
      ctx.lineWidth = previewLW;
      ctx.setLineDash([6, 4]);
      const p1 = worldToScreen(ag.shaft.x1, ag.shaft.y1);
      const p2 = worldToScreen(ag.shaft.x2, ag.shaft.y2);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();

      ctx.setLineDash([]);
      const t0 = worldToScreen(ag.triangle[0].x, ag.triangle[0].y);
      const t1 = worldToScreen(ag.triangle[1].x, ag.triangle[1].y);
      const t2 = worldToScreen(ag.triangle[2].x, ag.triangle[2].y);
      ctx.beginPath();
      ctx.moveTo(t0.x, t0.y);
      ctx.lineTo(t1.x, t1.y);
      ctx.lineTo(t2.x, t2.y);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      drawDimensionText(start.x, start.y, cur.x, cur.y, '#58a6ff');
    }
  }

  // 2a-ter) Arco de 3 puntos (1: inicio -> 2: punto intermedio -> 3: fin)
  if (state.activeTool === 'arc' && state.drawPoints.length >= 1) {
    if (state.drawPoints.length === 1) {
      const pStart = state.drawPoints[0];
      const s1 = worldToScreen(pStart.x, pStart.y);
      const sCur = worldToScreen(cur.x, cur.y);
      ctx.save();
      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = previewLW;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(s1.x, s1.y);
      ctx.lineTo(sCur.x, sCur.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#58a6ff';
      ctx.beginPath();
      ctx.arc(s1.x, s1.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      drawDimensionText(pStart.x, pStart.y, cur.x, cur.y, '#58a6ff');
    } else if (state.drawPoints.length === 2) {
      const pStart = state.drawPoints[0];
      const pMid = state.drawPoints[1];
      const s1 = worldToScreen(pStart.x, pStart.y);
      const sm = worldToScreen(pMid.x, pMid.y);
      const sCur = worldToScreen(cur.x, cur.y);
      const ag = computeArcFromThreePoints(pStart.x, pStart.y, pMid.x, pMid.y, cur.x, cur.y);
      ctx.save();
      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = previewLW;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      if (ag && !ag.isCollinear) {
        const cScr = worldToScreen(ag.cx, ag.cy);
        ctx.arc(cScr.x, cScr.y, ag.r * state.pixelsPerMeter, ag.screenStartAngle, ag.screenEndAngle, ag.screenAnticlockwise);
      } else {
        ctx.moveTo(s1.x, s1.y);
        ctx.lineTo(sm.x, sm.y);
        ctx.lineTo(sCur.x, sCur.y);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#58a6ff';
      for (const pt of [s1, sm]) {
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      if (ag && !ag.isCollinear) {
        drawDimensionText(ag.cx, ag.cy, cur.x, cur.y, '#58a6ff', 'R=');
      }
    }
  }

  // 2b) Círculo (Centro-Radio)
  if (state.activeTool === 'circle' && state.drawPoints.length === 1) {
    const center = state.drawPoints[0];
    const r = Math.hypot(cur.x - center.x, cur.y - center.y);
    const cScreen = worldToScreen(center.x, center.y);
    const pCur = worldToScreen(cur.x, cur.y);
    const rScreen = r * state.pixelsPerMeter;

    ctx.save();
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = previewLW;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(cScreen.x, cScreen.y, rScreen, 0, Math.PI * 2);
    ctx.stroke();

    // Línea de radio
    ctx.beginPath();
    ctx.moveTo(cScreen.x, cScreen.y);
    ctx.lineTo(pCur.x, pCur.y);
    ctx.stroke();
    ctx.restore();

    drawDimensionText(center.x, center.y, cur.x, cur.y, '#58a6ff', 'R=');
  }

  // 2b-bis) Elipse (Centro -> Semieje 1 -> Semieje 2)
  if (state.activeTool === 'ellipse' && state.drawPoints.length >= 1) {
    const center = state.drawPoints[0];
    const cScreen = worldToScreen(center.x, center.y);
    if (state.drawPoints.length === 1) {
      const rx = Math.hypot(cur.x - center.x, cur.y - center.y);
      const rotRad = Math.atan2(cur.y - center.y, cur.x - center.x);
      const pCur = worldToScreen(cur.x, cur.y);
      const pOpp = worldToScreen(center.x - (cur.x - center.x), center.y - (cur.y - center.y));
      ctx.save();
      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = previewLW;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(pOpp.x, pOpp.y);
      ctx.lineTo(pCur.x, pCur.y);
      ctx.stroke();
      if (rx > 0.0005) {
        ctx.strokeStyle = 'rgba(88, 166, 255, 0.45)';
        ctx.beginPath();
        ctx.ellipse(cScreen.x, cScreen.y, rx * state.pixelsPerMeter, rx * 0.55 * state.pixelsPerMeter, -rotRad, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = '#00ff88';
      ctx.beginPath();
      ctx.arc(cScreen.x, cScreen.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      if (rx > 0.0005) {
        drawDimensionText(center.x, center.y, cur.x, cur.y, '#58a6ff', 'Rx=');
      }
    } else {
      const axisEnd = state.drawPoints[1];
      const rx = Math.hypot(axisEnd.x - center.x, axisEnd.y - center.y);
      const rotRad = Math.atan2(axisEnd.y - center.y, axisEnd.x - center.x);
      const ry = Math.max(0.0005, computeEllipseSecondRadius(center, axisEnd, cur));
      const pAxis1 = worldToScreen(axisEnd.x, axisEnd.y);
      const ryPtX = center.x - ry * Math.sin(rotRad);
      const ryPtY = center.y + ry * Math.cos(rotRad);
      const pAxis2 = worldToScreen(ryPtX, ryPtY);

      ctx.save();
      ctx.strokeStyle = '#58a6ff';
      ctx.lineWidth = previewLW;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.ellipse(cScreen.x, cScreen.y, Math.max(0.5, rx * state.pixelsPerMeter), Math.max(0.5, ry * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(88, 166, 255, 0.65)';
      ctx.beginPath();
      ctx.moveTo(cScreen.x, cScreen.y);
      ctx.lineTo(pAxis1.x, pAxis1.y);
      ctx.moveTo(cScreen.x, cScreen.y);
      ctx.lineTo(pAxis2.x, pAxis2.y);
      ctx.stroke();

      ctx.setLineDash([]);
      ctx.fillStyle = '#00ff88';
      ctx.beginPath();
      ctx.arc(cScreen.x, cScreen.y, 3.5, 0, Math.PI * 2);
      ctx.arc(pAxis1.x, pAxis1.y, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      drawDimensionText(center.x, center.y, axisEnd.x, axisEnd.y, '#58a6ff', 'Rx=');
      drawDimensionText(center.x, center.y, ryPtX, ryPtY, '#00ff88', 'Ry=');
    }
  }

  // 3) Muro Doble con Grosor
  if (state.activeTool === 'wall' && state.drawPoints.length > 0) {
    const last = state.drawPoints[state.drawPoints.length - 1];
    const wallLines = buildDoubleWallSegments(last.x, last.y, cur.x, cur.y, getWallThickness());
    ctx.save();
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = previewLW;
    ctx.setLineDash([5, 3]);
    for (const wl of wallLines) {
      const p1 = worldToScreen(wl.x1, wl.y1);
      const p2 = worldToScreen(wl.x2, wl.y2);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    ctx.restore();
    drawDimensionText(last.x, last.y, cur.x, cur.y, '#58a6ff');
  }

  // 4) Rectángulo / Habitación
  if (state.activeTool === 'rect' && state.drawPoints.length === 1) {
    const start = state.drawPoints[0];
    const p1 = worldToScreen(start.x, start.y);
    const p2 = worldToScreen(cur.x, cur.y);

    ctx.save();
    ctx.strokeStyle = '#58a6ff';
    ctx.lineWidth = previewLW;
    ctx.setLineDash([6, 4]);
    ctx.strokeRect(
      Math.min(p1.x, p2.x),
      Math.min(p1.y, p2.y),
      Math.abs(p2.x - p1.x),
      Math.abs(p2.y - p1.y)
    );
    ctx.restore();

    drawDimensionText(start.x, start.y, cur.x, start.y, '#58a6ff');
    drawDimensionText(cur.x, start.y, cur.x, cur.y, '#58a6ff');
  }

  // 5) Mover o Copiar Selección (incluyendo mover desde un vértice o arrastrando en modo Seleccionar)
  const activeMoveRef =
    ((state.activeTool === 'move' || state.activeTool === 'copy') && state.moveBasePoint)
      ? state.moveBasePoint
      : (state.gripMoveBase || (state.directBodyDrag && state.directBodyDrag.isDragging ? state.directBodyDrag : null));

  if (activeMoveRef) {
    ctx.save();
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = previewLW;
    ctx.setLineDash([4, 4]);

    if (activeMoveRef.stretchArrowId) {
      const arrowEnt = state.entities.find(el => el.id === activeMoveRef.stretchArrowId && el.type === 'arrow');
      if (arrowEnt) {
        const sx1 = activeMoveRef.stretchEnd === 1 ? cur.x : arrowEnt.x1;
        const sy1 = activeMoveRef.stretchEnd === 1 ? cur.y : arrowEnt.y1;
        const sx2 = activeMoveRef.stretchEnd === 2 ? cur.x : arrowEnt.x2;
        const sy2 = activeMoveRef.stretchEnd === 2 ? cur.y : arrowEnt.y2;
        const ag = computeArrowGeometry({
          x1: sx1,
          y1: sy1,
          x2: sx2,
          y2: sy2,
          headLen: arrowEnt.headLen,
          headRatio: arrowEnt.headRatio
        });
        if (ag) {
          const p1 = worldToScreen(ag.shaft.x1, ag.shaft.y1);
          const p2 = worldToScreen(ag.shaft.x2, ag.shaft.y2);
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();

          ctx.setLineDash([]);
          ctx.fillStyle = '#00ff88';
          const t0 = worldToScreen(ag.triangle[0].x, ag.triangle[0].y);
          const t1 = worldToScreen(ag.triangle[1].x, ag.triangle[1].y);
          const t2 = worldToScreen(ag.triangle[2].x, ag.triangle[2].y);
          ctx.beginPath();
          ctx.moveTo(t0.x, t0.y);
          ctx.lineTo(t1.x, t1.y);
          ctx.lineTo(t2.x, t2.y);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
          drawDimensionText(sx1, sy1, sx2, sy2, '#00ff88');
          ctx.save();
        }
      }
    } else if (activeMoveRef.stretchLineId) {
      const lineEnt = state.entities.find(el => el.id === activeMoveRef.stretchLineId && el.type === 'line');
      if (lineEnt) {
        const sx1 = activeMoveRef.stretchEnd === 1 ? cur.x : lineEnt.x1;
        const sy1 = activeMoveRef.stretchEnd === 1 ? cur.y : lineEnt.y1;
        const sx2 = activeMoveRef.stretchEnd === 2 ? cur.x : lineEnt.x2;
        const sy2 = activeMoveRef.stretchEnd === 2 ? cur.y : lineEnt.y2;
        const p1 = worldToScreen(sx1, sy1);
        const p2 = worldToScreen(sx2, sy2);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
    } else if (activeMoveRef.resizeCircleId) {
      const circEnt = state.entities.find(el => el.id === activeMoveRef.resizeCircleId && el.type === 'circle');
      if (circEnt) {
        const newR = Math.max(0.05, Math.hypot(cur.x - circEnt.cx, cur.y - circEnt.cy));
        const cScreen = worldToScreen(circEnt.cx, circEnt.cy);
        ctx.beginPath();
        ctx.arc(cScreen.x, cScreen.y, newR * state.pixelsPerMeter, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (activeMoveRef.resizeEllipseId) {
      const elEnt = state.entities.find(el => el.id === activeMoveRef.resizeEllipseId && el.type === 'ellipse');
      if (elEnt) {
        const rotRad = ((elEnt.rotation || 0) * Math.PI) / 180;
        const cos = Math.cos(rotRad), sin = Math.sin(rotRad);
        const dx = cur.x - elEnt.cx, dy = cur.y - elEnt.cy;
        let newRx = elEnt.rx, newRy = elEnt.ry;
        if (activeMoveRef.resizeEllipseAxis === 'rx') {
          newRx = Math.max(0.0005, Math.abs(dx * cos + dy * sin) || Math.hypot(dx, dy));
        } else {
          newRy = Math.max(0.0005, Math.abs(-dx * sin + dy * cos) || Math.hypot(dx, dy));
        }
        const cScreen = worldToScreen(elEnt.cx, elEnt.cy);
        ctx.beginPath();
        ctx.ellipse(cScreen.x, cScreen.y, Math.max(0.5, newRx * state.pixelsPerMeter), Math.max(0.5, newRy * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (activeMoveRef.stretchArcId) {
      const arcEnt = state.entities.find(el => el.id === activeMoveRef.stretchArcId && el.type === 'arc');
      if (arcEnt) {
        const ax1 = activeMoveRef.stretchArcPt === 'p1' ? cur.x : arcEnt.x1;
        const ay1 = activeMoveRef.stretchArcPt === 'p1' ? cur.y : arcEnt.y1;
        const amx = activeMoveRef.stretchArcPt === 'pm' ? cur.x : arcEnt.mx;
        const amy = activeMoveRef.stretchArcPt === 'pm' ? cur.y : arcEnt.my;
        const ax2 = activeMoveRef.stretchArcPt === 'p2' ? cur.x : arcEnt.x2;
        const ay2 = activeMoveRef.stretchArcPt === 'p2' ? cur.y : arcEnt.y2;
        const ag = computeArcFromThreePoints(ax1, ay1, amx, amy, ax2, ay2);
        if (ag) {
          ctx.beginPath();
          if (ag.isCollinear) {
            const s1 = worldToScreen(ax1, ay1);
            const sm = worldToScreen(amx, amy);
            const s2 = worldToScreen(ax2, ay2);
            ctx.moveTo(s1.x, s1.y);
            ctx.lineTo(sm.x, sm.y);
            ctx.lineTo(s2.x, s2.y);
          } else {
            const cScr = worldToScreen(ag.cx, ag.cy);
            ctx.arc(cScr.x, cScr.y, ag.r * state.pixelsPerMeter, ag.screenStartAngle, ag.screenEndAngle, ag.screenAnticlockwise);
          }
          ctx.stroke();
        }
      }
    } else {
      const dx = cur.x - activeMoveRef.x;
      const dy = cur.y - activeMoveRef.y;
      const segs = getAllExpandedSegments(true);
      const circles = getAllExpandedCircles(true);
      const ellipses = getAllExpandedEllipses(true);
      const arcs = getAllExpandedArcs(true);
      const fills = getAllExpandedFills(true);
      const texts = getAllExpandedTexts(true);

      ctx.restore();
      for (const f of fills) {
        if (f.shape === 'circle') {
          drawSingleFillShape({ ...f, cx: f.cx + dx, cy: f.cy + dy }, false);
        } else if (f.points) {
          drawSingleFillShape({
            ...f,
            points: f.points.map(p => ({ x: p.x + dx, y: p.y + dy }))
          }, false);
        }
      }
      ctx.save();
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = detailLW;
      ctx.setLineDash([4, 4]);
      for (const s of segs) {
        const p1 = worldToScreen(s.x1 + dx, s.y1 + dy);
        const p2 = worldToScreen(s.x2 + dx, s.y2 + dy);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      }
      for (const c of circles) {
        const cScreen = worldToScreen(c.cx + dx, c.cy + dy);
        ctx.beginPath();
        ctx.arc(cScreen.x, cScreen.y, c.r * state.pixelsPerMeter, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const el of ellipses) {
        const cScreen = worldToScreen(el.cx + dx, el.cy + dy);
        const rotRad = ((el.rotation || 0) * Math.PI) / 180;
        ctx.beginPath();
        ctx.ellipse(cScreen.x, cScreen.y, Math.max(0.5, el.rx * state.pixelsPerMeter), Math.max(0.5, el.ry * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
        ctx.stroke();
      }
      for (const a of arcs) {
        const ag = computeArcFromThreePoints(a.x1 + dx, a.y1 + dy, a.mx + dx, a.my + dy, a.x2 + dx, a.y2 + dy);
        if (ag) {
          ctx.beginPath();
          if (ag.isCollinear) {
            const s1 = worldToScreen(a.x1 + dx, a.y1 + dy);
            const sm = worldToScreen(a.mx + dx, a.my + dy);
            const s2 = worldToScreen(a.x2 + dx, a.y2 + dy);
            ctx.moveTo(s1.x, s1.y);
            ctx.lineTo(sm.x, sm.y);
            ctx.lineTo(s2.x, s2.y);
          } else {
            const cScr = worldToScreen(ag.cx, ag.cy);
            ctx.arc(cScr.x, cScr.y, ag.r * state.pixelsPerMeter, ag.screenStartAngle, ag.screenEndAngle, ag.screenAnticlockwise);
          }
          ctx.stroke();
        }
      }
      ctx.restore();
      for (const t of texts) {
        drawSingleTextEntity({ ...t, x: t.x + dx, y: t.y + dy }, false, '#00ff88');
      }
      ctx.save();
    }

    // Vector guía desde el vértice original hasta la nueva posición del vértice
    const pOrig = worldToScreen(activeMoveRef.x, activeMoveRef.y);
    const pDest = worldToScreen(cur.x, cur.y);
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.75)';
    ctx.lineWidth = detailLW;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pOrig.x, pOrig.y);
    ctx.lineTo(pDest.x, pDest.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#00ff88';
    ctx.fillRect(pDest.x - 4, pDest.y - 4, 8, 8);
    ctx.restore();
  }

  // 5b) Previsualización de Escalar Selección estilo AutoCAD
  if (state.activeTool === 'scale' && state.scaleBasePoint && state.selectedIds.size > 0) {
    const base = state.scaleBasePoint;
    const targetPt = getInteractiveScaleTargetWorld();
    const typedVal = dynamicInputBox.style.display === 'flex'
      ? parseFloat(dynamicDistInput.value.replace(',', '.'))
      : NaN;
    const factor = (!isNaN(typedVal) && typedVal > 0)
      ? Math.max(0.001, Math.min(10000, roundScaleCoord(typedVal)))
      : computeInteractiveScaleFactor(base, targetPt);

    const segs = getAllExpandedSegments(true);
    const circles = getAllExpandedCircles(true);
    const ellipses = getAllExpandedEllipses(true);
    const arcs = getAllExpandedArcs(true);
    const fills = getAllExpandedFills(true);
    const texts = getAllExpandedTexts(true);

    for (const f of fills) {
      if (f.shape === 'circle') {
        const c = scalePointAround(f.cx, f.cy, base.x, base.y, factor);
        drawSingleFillShape({ ...f, cx: c.x, cy: c.y, r: Math.max(0.0001, f.r * factor) }, false);
      } else if (f.points) {
        drawSingleFillShape({
          ...f,
          points: f.points.map(p => scalePointAround(p.x, p.y, base.x, base.y, factor))
        }, false);
      }
    }

    ctx.save();
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = detailLW;
    ctx.setLineDash([4, 4]);
    for (const s of segs) {
      const sp1 = scalePointAround(s.x1, s.y1, base.x, base.y, factor);
      const sp2 = scalePointAround(s.x2, s.y2, base.x, base.y, factor);
      const p1 = worldToScreen(sp1.x, sp1.y);
      const p2 = worldToScreen(sp2.x, sp2.y);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    for (const c of circles) {
      const sc = scalePointAround(c.cx, c.cy, base.x, base.y, factor);
      const cScreen = worldToScreen(sc.x, sc.y);
      ctx.beginPath();
      ctx.arc(cScreen.x, cScreen.y, Math.max(0.5, c.r * factor * state.pixelsPerMeter), 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const el of ellipses) {
      const sc = scalePointAround(el.cx, el.cy, base.x, base.y, factor);
      const cScreen = worldToScreen(sc.x, sc.y);
      const rotRad = ((el.rotation || 0) * Math.PI) / 180;
      ctx.beginPath();
      ctx.ellipse(cScreen.x, cScreen.y, Math.max(0.5, el.rx * factor * state.pixelsPerMeter), Math.max(0.5, el.ry * factor * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const a of arcs) {
      const sp1 = scalePointAround(a.x1, a.y1, base.x, base.y, factor);
      const spm = scalePointAround(a.mx, a.my, base.x, base.y, factor);
      const sp2 = scalePointAround(a.x2, a.y2, base.x, base.y, factor);
      const ag = computeArcFromThreePoints(sp1.x, sp1.y, spm.x, spm.y, sp2.x, sp2.y);
      if (ag) {
        ctx.beginPath();
        if (ag.isCollinear) {
          const w1 = worldToScreen(sp1.x, sp1.y);
          const wm = worldToScreen(spm.x, spm.y);
          const w2 = worldToScreen(sp2.x, sp2.y);
          ctx.moveTo(w1.x, w1.y);
          ctx.lineTo(wm.x, wm.y);
          ctx.lineTo(w2.x, w2.y);
        } else {
          const cScr = worldToScreen(ag.cx, ag.cy);
          ctx.arc(cScr.x, cScr.y, Math.max(0.5, ag.r * state.pixelsPerMeter), ag.screenStartAngle, ag.screenEndAngle, ag.screenAnticlockwise);
        }
        ctx.stroke();
      }
    }
    ctx.restore();

    for (const t of texts) {
      const st = scalePointAround(t.x, t.y, base.x, base.y, factor);
      drawSingleTextEntity({
        ...t,
        x: st.x,
        y: st.y,
        height: Math.max(0.001, (t.height || 0.12) * factor)
      }, false, '#00ff88');
    }

    const pBase = worldToScreen(base.x, base.y);
    const pCur = worldToScreen(targetPt.x, targetPt.y);
    ctx.save();
    // Aro tenue de referencia 1.00x alrededor del punto base
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.24)';
    ctx.lineWidth = 1.0;
    ctx.setLineDash([3, 5]);
    ctx.beginPath();
    ctx.arc(pBase.x, pBase.y, Math.max(4, base.refDist * state.pixelsPerMeter), 0, Math.PI * 2);
    ctx.stroke();

    // Línea guía elástica desde punto base hasta puntero
    ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
    ctx.lineWidth = detailLW;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(pBase.x, pBase.y);
    ctx.lineTo(pCur.x, pCur.y);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(pBase.x - 4, pBase.y - 4, 8, 8);
    ctx.fillStyle = '#00ff88';
    ctx.fillRect(pCur.x - 3.5, pCur.y - 3.5, 7, 7);

    // Etiqueta flotante con el factor en vivo
    const badgeText = `⤢ ×${factor.toFixed(2)}`;
    ctx.font = '600 11.5px Inter, Segoe UI, sans-serif';
    const bw = ctx.measureText(badgeText).width + 14;
    const bxScreen = Math.min(getCanvasCssWidth() - bw - 8, pCur.x + 14);
    const byScreen = Math.max(28, pCur.y - 14);
    ctx.fillStyle = 'rgba(24, 24, 24, 0.94)';
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 1.0;
    ctx.fillRect(bxScreen, byScreen - 16, bw, 20);
    ctx.strokeRect(bxScreen, byScreen - 16, bw, 20);
    ctx.fillStyle = '#00ff88';
    ctx.fillText(badgeText, bxScreen + 7, byScreen - 2);
    ctx.restore();
  }

  // 6) Previsualización de Inserción de Bloque
  if (state.activeTool === 'placeBlock' && state.placingBlockId) {
    const tempRef = {
      blockId: state.placingBlockId,
      x: cur.x,
      y: cur.y,
      rotation: state.placingRotation,
      scaleX: 1,
      scaleY: 1
    };
    const segs = transformBlockLines(tempRef);
    const circles = transformBlockCircles(tempRef);
    const ellipses = transformBlockEllipses(tempRef);
    const fills = transformBlockFills(tempRef);
    const texts = transformBlockTexts(tempRef);
    for (const f of fills) {
      drawSingleFillShape(f, false);
    }
    ctx.save();
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = detailLW;
    for (const s of segs) {
      const p1 = worldToScreen(s.x1, s.y1);
      const p2 = worldToScreen(s.x2, s.y2);
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y);
      ctx.lineTo(p2.x, p2.y);
      ctx.stroke();
    }
    for (const c of circles) {
      const cScreen = worldToScreen(c.cx, c.cy);
      ctx.beginPath();
      ctx.arc(cScreen.x, cScreen.y, c.r * state.pixelsPerMeter, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (const el of ellipses) {
      const cScreen = worldToScreen(el.cx, el.cy);
      const rotRad = ((el.rotation || 0) * Math.PI) / 180;
      ctx.beginPath();
      ctx.ellipse(cScreen.x, cScreen.y, Math.max(0.5, el.rx * state.pixelsPerMeter), Math.max(0.5, el.ry * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    for (const t of texts) {
      drawSingleTextEntity(t, false, '#00ff88');
    }
  }

  // 6b) Previsualización de Casilla de Texto
  if (state.activeTool === 'text') {
    const txt = getTextContent() || 'TEXTO';
    const stFlags = typeof getTextStyleFlags === 'function' ? getTextStyleFlags() : { bold: false, italic: false };
    drawSingleTextEntity({
      x: cur.x,
      y: cur.y,
      text: txt,
      font: getTextFont(),
      height: getTextHeight(),
      rotation: getTextRotation(),
      bold: stFlags.bold,
      italic: stFlags.italic,
      layer: state.activeLayer
    }, false, '#00ff88');
  }

  // 7) Previsualización de Cableado automático por catetos (Elemento 1 -> [vueltas opcionales en cuadrícula] -> Elemento 2)
  if (state.activeTool === 'wiring' || state.activeTool === 'wiring2') {
    const hoverTarget = findWiringTargetAt(state.mouseWorld.x, state.mouseWorld.y);
    if (hoverTarget && (state.drawPoints.length === 0 || (state.drawPoints.length >= 1 && hoverTarget.entityId !== state.drawPoints[0].entityId))) {
      const pMin = worldToScreen(hoverTarget.minX, hoverTarget.maxY);
      const pMax = worldToScreen(hoverTarget.maxX, hoverTarget.minY);
      ctx.save();
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = detailLW;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(pMin.x - 4, pMin.y - 4, (pMax.x - pMin.x) + 8, (pMax.y - pMin.y) + 8);
      ctx.restore();
    }

    if (state.drawPoints.length >= 1) {
      // Paso 2+: escogiendo el segundo elemento o dando vueltas en la cuadrícula -> mostrar conexión automática por catetos
      const t1 = state.drawPoints[0];
      const p1Min = worldToScreen(t1.minX, t1.maxY);
      const p1Max = worldToScreen(t1.maxX, t1.minY);
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = detailLW;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(p1Min.x - 4, p1Min.y - 4, (p1Max.x - p1Min.x) + 8, (p1Max.y - p1Min.y) + 8);
      ctx.restore();

      const isHoveringSecondTarget = Boolean(hoverTarget && hoverTarget.entityId !== t1.entityId);
      const t2 = isHoveringSecondTarget ? hoverTarget : {
        cx: cur.x,
        cy: cur.y,
        minX: cur.x,
        minY: cur.y,
        maxX: cur.x,
        maxY: cur.y,
        segs: [],
        circles: []
      };
      const rawVerts = buildWiringRawOrthoVerts(state.drawPoints, { x: t2.cx, y: t2.cy }, getActiveWiringCornerOrder());
      const wirePts = computeWiringOrthoPolyline(
        rawVerts,
        t1,
        isHoveringSecondTarget ? t2 : null,
        getWiringGap(),
        getWiringCornerRadius()
      );
      if (wirePts && wirePts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = previewLW;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        const p0 = worldToScreen(wirePts[0].x, wirePts[0].y);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < wirePts.length; i++) {
          const pi = worldToScreen(wirePts[i].x, wirePts[i].y);
          ctx.lineTo(pi.x, pi.y);
        }
        ctx.stroke();

        // Líneas paralelas (2 por defecto o 3 con clic derecho) perfectamente perpendiculares
        ctx.setLineDash([]);
        ctx.lineWidth = detailLW;
        const previewTickCount = state.wiringTickCount === 3 ? 3 : 2;
        const ticks = computeWiringCenterTicks(wirePts, previewTickCount);
        for (const tk of ticks) {
          const tp1 = worldToScreen(tk.x1, tk.y1);
          const tp2 = worldToScreen(tk.x2, tk.y2);
          ctx.beginPath();
          ctx.moveTo(tp1.x, tp1.y);
          ctx.lineTo(tp2.x, tp2.y);
          ctx.stroke();
        }

        // Marcadores sutiles en cada vuelta fijada sobre la cuadrícula
        ctx.fillStyle = '#facc15';
        for (let wIdx = 1; wIdx < state.drawPoints.length; wIdx++) {
          const wp = worldToScreen(state.drawPoints[wIdx].x, state.drawPoints[wIdx].y);
          ctx.beginPath();
          ctx.arc(wp.x, wp.y, 3.0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Puntos pequeños en ambos extremos
        ctx.fillStyle = '#00ff88';
        const pEnd = worldToScreen(wirePts[wirePts.length - 1].x, wirePts[wirePts.length - 1].y);
        const dotPx = Math.max(0.9, getWiringDotRadius() * state.pixelsPerMeter);
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, dotPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pEnd.x, pEnd.y, dotPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 8) Previsualización de Cableado Tablero automático por catetos (Elemento -> Posición de texto T<Letra>/<N>, con esquina redondeada y 2 o 3 líneas)
  if (state.activeTool === 'wiringBoard' || state.activeTool === 'wiringBoard2') {
    const hoverTarget = findWiringTargetAt(state.mouseWorld.x, state.mouseWorld.y);
    if (hoverTarget && state.drawPoints.length === 0) {
      const pMin = worldToScreen(hoverTarget.minX, hoverTarget.maxY);
      const pMax = worldToScreen(hoverTarget.maxX, hoverTarget.minY);
      ctx.save();
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = detailLW;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(pMin.x - 4, pMin.y - 4, (pMax.x - pMin.x) + 8, (pMax.y - pMin.y) + 8);
      ctx.restore();
    }

    if (state.drawPoints.length >= 1) {
      const t1 = state.drawPoints[0];
      const p1Min = worldToScreen(t1.minX, t1.maxY);
      const p1Max = worldToScreen(t1.maxX, t1.minY);
      ctx.save();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = detailLW;
      ctx.setLineDash([4, 3]);
      ctx.strokeRect(p1Min.x - 4, p1Min.y - 4, (p1Max.x - p1Min.x) + 8, (p1Max.y - p1Min.y) + 8);
      ctx.restore();

      const destPt = state.drawPoints.length >= 2 ? state.drawPoints[1] : { x: cur.x, y: cur.y };
      const label = getNextBoardCircuitLabel();
      const geom = computeBoardWiringOrthoGeometry(
        t1,
        destPt,
        getWiringGap(),
        getWiringCornerRadius(),
        getWiringCornerOrder(),
        label
      );
      if (geom) {
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = previewLW;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        const p0 = worldToScreen(geom.shaftPoints[0].x, geom.shaftPoints[0].y);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < geom.shaftPoints.length; i++) {
          const pi = worldToScreen(geom.shaftPoints[i].x, geom.shaftPoints[i].y);
          ctx.lineTo(pi.x, pi.y);
        }
        ctx.stroke();

        // 2 líneas por defecto o 3 con clic derecho, perpendiculares del mismo tamaño que el cableado
        ctx.setLineDash([]);
        ctx.lineWidth = detailLW;
        const previewTickCount = state.wiringBoardTickCount === 3 ? 3 : 2;
        const ticks = computeWiringCenterTicks(geom.shaftPoints, previewTickCount);
        for (const tk of ticks) {
          const tp1 = worldToScreen(tk.x1, tk.y1);
          const tp2 = worldToScreen(tk.x2, tk.y2);
          ctx.beginPath();
          ctx.moveTo(tp1.x, tp1.y);
          ctx.lineTo(tp2.x, tp2.y);
          ctx.stroke();
        }

        // Triángulo tipo flecha apuntando al texto
        const a0 = worldToScreen(geom.arrowTriangle[0].x, geom.arrowTriangle[0].y);
        const a1 = worldToScreen(geom.arrowTriangle[1].x, geom.arrowTriangle[1].y);
        const a2 = worldToScreen(geom.arrowTriangle[2].x, geom.arrowTriangle[2].y);
        ctx.beginPath();
        ctx.moveTo(a0.x, a0.y);
        ctx.lineTo(a1.x, a1.y);
        ctx.lineTo(a2.x, a2.y);
        ctx.closePath();
        ctx.stroke();

        // Punto en el extremo que sale del bloque
        ctx.fillStyle = '#00ff88';
        const dotPx = Math.max(0.9, getWiringDotRadius() * state.pixelsPerMeter);
        ctx.beginPath();
        ctx.arc(p0.x, p0.y, dotPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Texto T<Letra>/<N> en fuente Arial de tamaño 0.2m justo donde se indicó
        drawSingleTextEntity({
          x: geom.textPos.x,
          y: geom.textPos.y,
          text: label,
          font: 'Arial',
          height: 0.2,
          rotation: 0,
          layer: state.activeLayer
        }, false, '#00ff88');
      }
    }
  }

  // 8b) Previsualización de herramienta Cota (Objeto 1 -> Objeto 2 -> Distancia / posición de la cota)
  if (state.activeTool === 'cota') {
    if (state.drawPoints.length === 0 || state.drawPoints.length === 1) {
      const hoverT = state.cotaHoverTarget;
      if (hoverT) {
        const pMin = worldToScreen(hoverT.minX, hoverT.maxY);
        const pMax = worldToScreen(hoverT.maxX, hoverT.minY);
        ctx.save();
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = detailLW;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(pMin.x - 4, pMin.y - 4, (pMax.x - pMin.x) + 8, (pMax.y - pMin.y) + 8);
        ctx.setLineDash([]);
        const plusSegs = buildCotaCrosshairSegments(hoverT, state.activeLayer, null);
        for (const s of plusSegs) {
          const sp1 = worldToScreen(s.x1, s.y1);
          const sp2 = worldToScreen(s.x2, s.y2);
          ctx.beginPath();
          ctx.moveTo(sp1.x, sp1.y);
          ctx.lineTo(sp2.x, sp2.y);
          ctx.stroke();
        }
        ctx.restore();
      }
      if (state.drawPoints.length === 1) {
        const t1 = state.drawPoints[0];
        const plus1 = buildCotaCrosshairSegments(t1, state.activeLayer, null);
        ctx.save();
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = previewLW;
        for (const s of plus1) {
          const sp1 = worldToScreen(s.x1, s.y1);
          const sp2 = worldToScreen(s.x2, s.y2);
          ctx.beginPath();
          ctx.moveTo(sp1.x, sp1.y);
          ctx.lineTo(sp2.x, sp2.y);
          ctx.stroke();
        }
        const p1 = worldToScreen(t1.cx, t1.cy);
        const p2 = hoverT ? worldToScreen(hoverT.cx, hoverT.cy) : worldToScreen(cur.x, cur.y);
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
        ctx.restore();
      }
    } else if (state.drawPoints.length === 2) {
      const t1 = state.drawPoints[0];
      const t2 = state.drawPoints[1];
      const cotaBuilt = buildCotaEntities(t1, t2, cur, state.activeLayer, null);
      if (cotaBuilt && cotaBuilt.entities.length > 0) {
        ctx.save();
        ctx.strokeStyle = '#00ff88';
        ctx.lineWidth = detailLW;
        ctx.setLineDash([5, 3]);
        for (const it of cotaBuilt.entities) {
          if (it.type === 'line') {
            const p1 = worldToScreen(it.x1, it.y1);
            const p2 = worldToScreen(it.x2, it.y2);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
          }
        }
        ctx.restore();
        for (const it of cotaBuilt.entities) {
          if (it.type === 'text') {
            drawSingleTextEntity(it, false, '#00ff88');
          }
        }
      }
    }
  }

  // 9b) Previsualización de Cuadro de Imagen en Vista
  if (state.activeTool === 'vistaImageFrame') {
    const fw = Math.max(10, Number(state.vistaImageFrameDefaultW) || 120);
    const fh = Math.max(10, Number(state.vistaImageFrameDefaultH) || 80);
    const pTL = worldToScreen(cur.x, cur.y);
    const pBR = worldToScreen(cur.x + fw, cur.y - fh);
    const pxW = pBR.x - pTL.x;
    const pxH = pBR.y - pTL.y;
    ctx.save();
    ctx.fillStyle = 'rgba(0, 255, 136, 0.08)';
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = detailLW;
    ctx.setLineDash([6, 4]);
    ctx.fillRect(pTL.x, pTL.y, pxW, pxH);
    ctx.strokeRect(pTL.x, pTL.y, pxW, pxH);
    ctx.beginPath();
    ctx.moveTo(pTL.x, pTL.y);
    ctx.lineTo(pBR.x, pBR.y);
    ctx.moveTo(pBR.x, pTL.y);
    ctx.lineTo(pTL.x, pBR.y);
    ctx.stroke();
    ctx.setLineDash([]);
    const badgeTxt = `Cuadro Imagen: ${Math.round(fw)} × ${Math.round(fh)} mm`;
    ctx.font = 'bold 12px "Segoe UI", Arial, sans-serif';
    const tw = ctx.measureText(badgeTxt).width;
    const bx = pTL.x + 8;
    const by = Math.max(18, pTL.y - 10);
    ctx.fillStyle = 'rgba(11, 15, 25, 0.9)';
    ctx.fillRect(bx - 6, by - 14, tw + 12, 20);
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(bx - 6, by - 14, tw + 12, 20);
    ctx.fillStyle = '#00ff88';
    ctx.fillText(badgeTxt, bx, by);
    ctx.restore();
  }

  // 9) Previsualización de Tablas Predeterminadas en Vista
  if (state.activeTool === 'vistaSummaryTable' ||
    state.activeTool === 'vistaBoardTable' ||
    state.activeTool === 'vistaNotesTable' ||
    state.activeTool === 'vistaSymbolsTable') {
    const previewItems = buildVistaActiveTableByTool(state.activeTool, cur.x, cur.y, getVistaSummaryScale(), null);
    ctx.save();
    ctx.strokeStyle = '#00ff88';
    ctx.fillStyle = 'rgba(0, 255, 136, 0.35)';
    ctx.lineWidth = detailLW;
    ctx.setLineDash([5, 3]);
    for (const it of previewItems) {
      if (it.type === 'line') {
        const p1 = worldToScreen(it.x1, it.y1);
        const p2 = worldToScreen(it.x2, it.y2);
        ctx.beginPath();
        ctx.moveTo(p1.x, p1.y);
        ctx.lineTo(p2.x, p2.y);
        ctx.stroke();
      } else if (it.type === 'circle') {
        const c = worldToScreen(it.cx, it.cy);
        ctx.beginPath();
        ctx.arc(c.x, c.y, Math.max(1, it.r * state.pixelsPerMeter), 0, Math.PI * 2);
        ctx.stroke();
      } else if (it.type === 'fill' && it.points && it.points.length >= 3) {
        ctx.beginPath();
        const p0 = worldToScreen(it.points[0].x, it.points[0].y);
        ctx.moveTo(p0.x, p0.y);
        for (let i = 1; i < it.points.length; i++) {
          const pi = worldToScreen(it.points[i].x, it.points[i].y);
          ctx.lineTo(pi.x, pi.y);
        }
        ctx.closePath();
        ctx.fill();
      }
    }
    ctx.restore();
    for (const it of previewItems) {
      if (it.type === 'text') {
        drawSingleTextEntity(it, false, '#00ff88');
      }
    }
    if (isVistaPresetTableTool(state.activeTool)) {
      const curScr = worldToScreen(cur.x, cur.y);
      const curScale = getVistaSummaryScale();
      const sizeTxt = `Tamaño: ${formatVistaTableDisplaySize(getVistaTableDisplaySize())}`;
      const badgeText = state.activeTool === 'vistaNotesTable'
        ? `${sizeTxt} · Ancho: ${Math.round(getVistaNotesEffectiveWidth(curScale))} mm`
        : (state.activeTool === 'vistaSymbolsTable'
          ? `${sizeTxt} · Desc: ${Math.round(getVistaSymbolsEffectiveDescWidth(curScale))} mm`
          : sizeTxt);
      ctx.save();
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const tw = ctx.measureText ? ctx.measureText(badgeText).width : badgeText.length * 7;
      const padX = 8;
      const bw = tw + padX * 2;
      const bh = 22;
      const bx = Math.min(Math.max(8, getCanvasCssWidth() - bw - 8), curScr.x + 16);
      const by = Math.max(8, curScr.y - 32);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.90)';
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1.2;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#00ff88';
      ctx.fillText(badgeText, bx + padX, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }

  // 10) Previsualización de Pegar Dibujo Vectorial en Vista (incluye ESCALA 1:N debajo y etiqueta flotante al hacer scroll)
  if (state.activeTool === 'vistaPaste') {
    ensureVectorClipboardReady(true);
    if (state.vectorClipboard && state.vectorClipboard.items && state.vectorClipboard.items.length > 0) {
      const curScale = getVistaPasteScale();
      const srcMode = getVistaPasteSourceMode();
      const ratioStr = formatVistaScaleRatioN(curScale, srcMode);
      const previewEnts = buildVistaPastedEntities(cur.x, cur.y, curScale, null, shouldAddVistaPasteScaleLabel());
      ctx.save();
      ctx.strokeStyle = '#00ff88';
      ctx.fillStyle = 'rgba(0, 255, 136, 0.35)';
      ctx.lineWidth = detailLW;
      ctx.setLineDash([5, 3]);
      for (const ent of previewEnts) {
        if (ent.type === 'line') {
          const p1 = worldToScreen(ent.x1, ent.y1);
          const p2 = worldToScreen(ent.x2, ent.y2);
          const prevDash = ctx.getLineDash ? ctx.getLineDash() : [5, 3];
          if (isEntityDashed(ent)) ctx.setLineDash(getEntityScreenDashPattern(ent, 'vista'));
          ctx.beginPath();
          ctx.moveTo(p1.x, p1.y);
          ctx.lineTo(p2.x, p2.y);
          ctx.stroke();
          if (isEntityDashed(ent)) ctx.setLineDash(prevDash);
        } else if (ent.type === 'arrow') {
          const ag = computeArrowGeometry(ent);
          if (ag) {
            const p1 = worldToScreen(ag.shaft.x1, ag.shaft.y1);
            const p2 = worldToScreen(ag.shaft.x2, ag.shaft.y2);
            ctx.beginPath();
            ctx.moveTo(p1.x, p1.y);
            ctx.lineTo(p2.x, p2.y);
            ctx.stroke();
            const t0 = worldToScreen(ag.triangle[0].x, ag.triangle[0].y);
            const t1 = worldToScreen(ag.triangle[1].x, ag.triangle[1].y);
            const t2 = worldToScreen(ag.triangle[2].x, ag.triangle[2].y);
            ctx.beginPath();
            ctx.moveTo(t0.x, t0.y);
            ctx.lineTo(t1.x, t1.y);
            ctx.lineTo(t2.x, t2.y);
            ctx.closePath();
            ctx.fill();
          }
        } else if (ent.type === 'circle') {
          const c = worldToScreen(ent.cx, ent.cy);
          ctx.beginPath();
          ctx.arc(c.x, c.y, Math.max(1, ent.r * state.pixelsPerMeter), 0, Math.PI * 2);
          ctx.stroke();
        } else if (ent.type === 'ellipse') {
          const c = worldToScreen(ent.cx, ent.cy);
          const rotRad = ((ent.rotation || 0) * Math.PI) / 180;
          const prevDash = ctx.getLineDash ? ctx.getLineDash() : [5, 3];
          if (isEntityDashed(ent)) ctx.setLineDash(getEntityScreenDashPattern(ent, 'vista'));
          ctx.beginPath();
          ctx.ellipse(c.x, c.y, Math.max(1, ent.rx * state.pixelsPerMeter), Math.max(1, ent.ry * state.pixelsPerMeter), -rotRad, 0, Math.PI * 2);
          ctx.stroke();
          if (isEntityDashed(ent)) ctx.setLineDash(prevDash);
        } else if (ent.type === 'arc') {
          const ag = computeArcGeometry(ent);
          if (ag) {
            const lwPrev = ctx.lineWidth;
            const prevDash = ctx.getLineDash ? ctx.getLineDash() : [5, 3];
            ctx.lineWidth = getArcScreenStrokeWidth(ent, false, detailLW, selectedLW, 'vista');
            if (isEntityDashed(ent)) ctx.setLineDash(getEntityScreenDashPattern(ent, 'vista'));
            ctx.beginPath();
            if (ag.isCollinear) {
              const a1 = worldToScreen(ent.x1, ent.y1);
              const am = worldToScreen(ent.mx, ent.my);
              const a2 = worldToScreen(ent.x2, ent.y2);
              ctx.moveTo(a1.x, a1.y);
              ctx.lineTo(am.x, am.y);
              ctx.lineTo(a2.x, a2.y);
            } else {
              const c = worldToScreen(ag.cx, ag.cy);
              ctx.arc(c.x, c.y, Math.max(1, ag.r * state.pixelsPerMeter), ag.screenStartAngle, ag.screenEndAngle, ag.screenAnticlockwise);
            }
            ctx.stroke();
            ctx.lineWidth = lwPrev;
            if (isEntityDashed(ent)) ctx.setLineDash(prevDash);
          }
        } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
          ctx.beginPath();
          const p0 = worldToScreen(ent.points[0].x, ent.points[0].y);
          ctx.moveTo(p0.x, p0.y);
          for (let i = 1; i < ent.points.length; i++) {
            const pi = worldToScreen(ent.points[i].x, ent.points[i].y);
            ctx.lineTo(pi.x, pi.y);
          }
          ctx.stroke();
          const prevDash = ctx.getLineDash ? ctx.getLineDash() : null;
          ctx.setLineDash([]);
          const ticks = computeWiringCenterTicks(ent.points, ent.tickCount || 3, getWiringTickScale(ent));
          for (const tk of ticks) {
            const tp1 = worldToScreen(tk.x1, tk.y1);
            const tp2 = worldToScreen(tk.x2, tk.y2);
            ctx.beginPath();
            ctx.moveTo(tp1.x, tp1.y);
            ctx.lineTo(tp2.x, tp2.y);
            ctx.stroke();
          }
          if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
            const a0 = worldToScreen(ent.arrowTriangle[0].x, ent.arrowTriangle[0].y);
            const a1 = worldToScreen(ent.arrowTriangle[1].x, ent.arrowTriangle[1].y);
            const a2 = worldToScreen(ent.arrowTriangle[2].x, ent.arrowTriangle[2].y);
            ctx.beginPath();
            ctx.moveTo(a0.x, a0.y);
            ctx.lineTo(a1.x, a1.y);
            ctx.lineTo(a2.x, a2.y);
            ctx.closePath();
            ctx.stroke();
          }
          if (prevDash) ctx.setLineDash(prevDash); else ctx.setLineDash([5, 3]);
        }
      }
      ctx.restore();
      for (const ent of previewEnts) {
        if (ent.type === 'text') {
          drawSingleTextEntity(ent, false, '#00ff88');
        }
      }

      // Etiqueta en vivo junto al cursor mientras se hace scroll para ajustar la escala antes de pegar
      const curScr = worldToScreen(cur.x, cur.y);
      const mmPerM = Number(curScale.toFixed(curScale < 10 ? 2 : 1));
      const badgeText = srcMode === 'vista'
        ? `ESCALA 1:${ratioStr}`
        : `ESCALA 1:${ratioStr}  (1m = ${mmPerM}mm)`;
      ctx.save();
      ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
      const tw = ctx.measureText ? ctx.measureText(badgeText).width : badgeText.length * 7;
      const padX = 8;
      const bw = tw + padX * 2;
      const bh = 22;
      const bx = Math.min(Math.max(8, getCanvasCssWidth() - bw - 8), curScr.x + 16);
      const by = Math.max(8, curScr.y - 32);
      ctx.fillStyle = 'rgba(11, 18, 32, 0.90)';
      ctx.strokeStyle = '#00ff88';
      ctx.lineWidth = 1.2;
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = '#00ff88';
      ctx.textBaseline = 'middle';
      ctx.fillText(badgeText, bx + padX, by + bh * 0.5 + 0.5);
      ctx.restore();
    }
  }

  // 11) Modo Selección de Celda para vincular una casilla de texto (indicador junto al cursor)
  if (state.cellLinkPicker) {
    const hoveredCell = typeof findTableCellAtPoint === 'function'
      ? findTableCellAtPoint(state.mouseWorld.x, state.mouseWorld.y, state.cellLinkPicker.targetTextId)
      : null;
    const curScr = worldToScreen(state.mouseWorld.x, state.mouseWorld.y);
    let pillText = 'Selecciona una celda de tabla (Esc cancelar)';
    if (hoveredCell) {
      const rawVal = String(hoveredCell.text || '').replace(/\s+/g, ' ').trim();
      const shortVal = rawVal.length > 30 ? `${rawVal.slice(0, 30)}…` : (rawVal || '(vacía)');
      pillText = `Vincular celda: "${shortVal}"`;
    }
    ctx.save();
    ctx.font = '700 12px "Segoe UI", Arial, sans-serif';
    const tw = ctx.measureText ? ctx.measureText(pillText).width : pillText.length * 7;
    const padX = 9;
    const bw = tw + padX * 2;
    const bh = 24;
    const bx = Math.min(Math.max(8, getCanvasCssWidth() - bw - 8), curScr.x + 16);
    const by = Math.max(8, curScr.y - 34);
    ctx.fillStyle = 'rgba(11, 18, 32, 0.92)';
    ctx.strokeStyle = hoveredCell ? '#00ff88' : '#38bdf8';
    ctx.lineWidth = 1.4;
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeRect(bx, by, bw, bh);
    ctx.fillStyle = hoveredCell ? '#00ff88' : '#7dd3fc';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, bx + padX, by + bh * 0.5 + 0.5);
    ctx.restore();
  }
}

function drawSnapIndicator() {
  if (state.activeTool === 'trim') return;
  const s = state.snappedWorld;
  const pt = worldToScreen(s.x, s.y);

  const drawMidpointTriangle = (screenPt, size = 6, filled = false) => {
    ctx.beginPath();
    ctx.moveTo(screenPt.x, screenPt.y - size);
    ctx.lineTo(screenPt.x - size, screenPt.y + size - 1);
    ctx.lineTo(screenPt.x + size, screenPt.y + size - 1);
    ctx.closePath();
    if (filled) ctx.fill();
    ctx.stroke();
  };

  ctx.save();
  // Si hay dos centros de línea acercándose (antes de engancharse), mostrar ambos triángulos y su línea magnética
  if (s.approachingMidPair) {
    const pMov = worldToScreen(s.approachingMidPair.movX, s.approachingMidPair.movY);
    const pTgt = worldToScreen(s.approachingMidPair.tgtX, s.approachingMidPair.tgtY);
    ctx.strokeStyle = 'rgba(0, 255, 136, 0.75)';
    ctx.lineWidth = 1.0;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.moveTo(pMov.x, pMov.y);
    ctx.lineTo(pTgt.x, pTgt.y);
    ctx.stroke();
    ctx.setLineDash([]);
    drawMidpointTriangle(pMov, 5, false);
    drawMidpointTriangle(pTgt, 5, false);
  }

  if (s.snapType === 'endpoint') {
    // Cuadrado verde AutoCAD OSNAP Endpoint
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 1.3;
    ctx.strokeRect(pt.x - 5, pt.y - 5, 10, 10);
  } else if (s.snapType === 'midpoint') {
    // Triángulo verde AutoCAD OSNAP Midpoint
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 1.3;
    drawMidpointTriangle(pt, 6, false);
  } else if (s.snapType === 'midpoint-magnet' && s.matchedMidpoint) {
    // Imán activo entre centros de línea (triángulos unidos) de dos objetos/bloques
    const mPt = worldToScreen(s.matchedMidpoint.x, s.matchedMidpoint.y);
    ctx.strokeStyle = '#00ff88';
    ctx.fillStyle = 'rgba(0, 255, 136, 0.28)';
    ctx.lineWidth = 1.6;
    drawMidpointTriangle(mPt, 8, true);
    drawMidpointTriangle(mPt, 4, false);
  } else if (s.snapType === 'grid') {
    ctx.fillStyle = 'rgba(88, 166, 255, 0.75)';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

