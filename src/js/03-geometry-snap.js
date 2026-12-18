// =========================================================================
// 2. CONVERSIÓN DE COORDENADAS (MUNDO EN METROS <-> PANTALLA EN PÍXELES)
// =========================================================================
function worldToScreen(wx, wy) {
  const cx = getCanvasCssWidth() / 2;
  const cy = getCanvasCssHeight() / 2;
  return {
    x: cx + (wx - state.camX) * state.pixelsPerMeter,
    y: cy - (wy - state.camY) * state.pixelsPerMeter // +Y hacia arriba
  };
}

function screenToWorld(sx, sy) {
  const cx = getCanvasCssWidth() / 2;
  const cy = getCanvasCssHeight() / 2;
  return {
    x: state.camX + (sx - cx) / state.pixelsPerMeter,
    y: state.camY - (sy - cy) / state.pixelsPerMeter
  };
}

function roundCoord(val) {
  return Math.round(val * 10000) / 10000;
}

// =========================================================================
// 3. GEOMETRÍA Y EXPANSIÓN DE BLOQUES (LÍNEAS, CÍRCULOS Y RELLENOS)
// =========================================================================
function transformPointForBlock(lx, ly, blockRef) {
  const rad = ((blockRef.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const sx = blockRef.scaleX || 1;
  const sy = blockRef.scaleY || 1;
  const px = lx * sx;
  const py = ly * sy;
  return {
    x: roundCoord(px * cos - py * sin + blockRef.x),
    y: roundCoord(px * sin + py * cos + blockRef.y)
  };
}

function resolveBlockSubLayer(partLayer, blockRef, blk) {
  if (blockRef && blockRef.layerOverride && blockRef.layer) return blockRef.layer;
  if (blk) {
    const blkLayerId = resolveBlockLayerId(blk);
    if (blkLayerId) {
      return (blockRef && blockRef.layer && getLayerById(blockRef.layer)) ? blockRef.layer : blkLayerId;
    }
  }
  return partLayer || (blockRef && blockRef.layer) || 'MUROS';
}

function combineOpacityPct(itemOpacity, parentOpacity) {
  const a = typeof itemOpacity === 'number' ? normalizeStrokeOpacity(itemOpacity) : 100;
  const b = typeof parentOpacity === 'number' ? normalizeStrokeOpacity(parentOpacity) : 100;
  if (a >= 100 && b >= 100) return 100;
  return normalizeStrokeOpacity(Math.round((a * b) / 100));
}

function transformBlockLines(blockRef) {
  const blk = findBlockDefById(blockRef.blockId);
  if (!blk || !blk.lines) return [];
  const scale = Math.max(Math.abs(blockRef.scaleX || 1), Math.abs(blockRef.scaleY || 1));
  return blk.lines.map(l => {
    const p1 = transformPointForBlock(l.x1, l.y1, blockRef);
    const p2 = transformPointForBlock(l.x2, l.y2, blockRef);
    const seg = {
      x1: p1.x,
      y1: p1.y,
      x2: p2.x,
      y2: p2.y,
      layer: resolveBlockSubLayer(l.layer, blockRef, blk)
    };
    if (l.lineStyle === 'dashed') {
      seg.lineStyle = 'dashed';
      if (typeof l.dashGap === 'number' && l.dashGap > 0) {
        seg.dashGap = normalizeDashGap(l.dashGap * scale);
      }
    }
    const effOp = combineOpacityPct(l.opacity, blockRef.opacity);
    if (effOp < 100) {
      seg.opacity = effOp;
    }
    return seg;
  });
}

function transformBlockCircles(blockRef) {
  const blk = findBlockDefById(blockRef.blockId);
  if (!blk || !blk.circles) return [];
  const scale = Math.max(Math.abs(blockRef.scaleX || 1), Math.abs(blockRef.scaleY || 1));
  return blk.circles.map(c => {
    const center = transformPointForBlock(c.cx, c.cy, blockRef);
    const out = {
      cx: center.x,
      cy: center.y,
      r: roundCoord(c.r * scale),
      layer: resolveBlockSubLayer(c.layer, blockRef, blk)
    };
    const effOp = combineOpacityPct(c.opacity, blockRef.opacity);
    if (effOp < 100) out.opacity = effOp;
    return out;
  });
}

function transformBlockEllipses(blockRef) {
  const blk = findBlockDefById(blockRef.blockId);
  if (!blk || !blk.ellipses) return [];
  const sx = Math.abs(blockRef.scaleX || 1);
  const sy = Math.abs(blockRef.scaleY || 1);
  const scale = Math.max(sx, sy);
  const flipX = (blockRef.scaleX || 1) < 0;
  const flipY = (blockRef.scaleY || 1) < 0;
  return blk.ellipses.map(el => {
    const center = transformPointForBlock(el.cx, el.cy, blockRef);
    let rot = el.rotation || 0;
    if (flipX) rot = 180 - rot;
    if (flipY) rot = -rot;
    rot = (((rot + (blockRef.rotation || 0)) % 360) + 360) % 360;
    const out = {
      cx: center.x,
      cy: center.y,
      rx: roundCoord(Math.max(0.0005, el.rx * scale)),
      ry: roundCoord(Math.max(0.0005, el.ry * scale)),
      rotation: roundCoord(rot),
      layer: resolveBlockSubLayer(el.layer, blockRef, blk)
    };
    if (el.lineStyle === 'dashed') {
      out.lineStyle = 'dashed';
      if (typeof el.dashGap === 'number' && el.dashGap > 0) {
        out.dashGap = normalizeDashGap(el.dashGap * scale);
      }
    }
    const effOp = combineOpacityPct(el.opacity, blockRef.opacity);
    if (effOp < 100) {
      out.opacity = effOp;
    }
    return out;
  });
}

function transformBlockFills(blockRef) {
  const blk = findBlockDefById(blockRef.blockId);
  if (!blk || !blk.fills) return [];
  const scale = Math.max(Math.abs(blockRef.scaleX || 1), Math.abs(blockRef.scaleY || 1));
  return blk.fills.map(f => {
    const effOp = combineOpacityPct(f.opacity, blockRef.opacity);
    if (f.shape === 'circle') {
      const center = transformPointForBlock(f.cx, f.cy, blockRef);
      const out = {
        shape: 'circle',
        cx: center.x,
        cy: center.y,
        r: roundCoord(f.r * scale),
        layer: resolveBlockSubLayer(f.layer, blockRef, blk)
      };
      if (effOp < 100) out.opacity = effOp;
      return out;
    } else {
      const out = {
        shape: 'polygon',
        points: (f.points || []).map(pt => transformPointForBlock(pt.x, pt.y, blockRef)),
        layer: resolveBlockSubLayer(f.layer, blockRef, blk)
      };
      if (effOp < 100) out.opacity = effOp;
      return out;
    }
  });
}

function transformBlockTexts(blockRef) {
  const blk = findBlockDefById(blockRef.blockId);
  if (!blk || !blk.texts) return [];
  const scale = Math.max(Math.abs(blockRef.scaleX || 1), Math.abs(blockRef.scaleY || 1));
  return blk.texts.map(t => {
    const pt = transformPointForBlock(t.x, t.y, blockRef);
    const out = {
      x: pt.x,
      y: pt.y,
      text: t.text,
      font: t.font || 'Arial',
      height: roundCoord((t.height || 0.12) * scale),
      rotation: ((t.rotation || 0) + (blockRef.rotation || 0)) % 360,
      layer: resolveBlockSubLayer(t.layer, blockRef, blk)
    };
    const effOp = combineOpacityPct(t.opacity, blockRef.opacity);
    if (effOp < 100) out.opacity = effOp;
    return out;
  });
}

// Calcula las líneas paralelas (3 o 2) perfectamente perpendiculares al centro del arco de cableado
// Miden 0.18 m de largo y 0.03 m de separación en Plano, escalándose proporcionalmente en Vista / Escala
function getWiringTickScale(ent) {
  if (ent && typeof ent.tickScale === 'number' && Number.isFinite(ent.tickScale) && ent.tickScale > 0) {
    return ent.tickScale;
  }
  if (typeof state !== 'undefined' && state && state.workspaceMode === 'vista' && ent) {
    if (typeof ent.dotRadius === 'number' && ent.dotRadius > 0.005) {
      return Math.max(0.5, ent.dotRadius / 0.003);
    }
    if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
      const side = Math.hypot(
        ent.arrowTriangle[1].x - ent.arrowTriangle[2].x,
        ent.arrowTriangle[1].y - ent.arrowTriangle[2].y
      );
      if (side > 0.25) {
        return Math.max(1, side / 0.14);
      }
    }
  }
  return 1;
}

function getWiringEffectiveDotRadius(ent) {
  const ts = getWiringTickScale(ent);
  const maxAllowed = 0.003 * ts;
  const raw = (ent && typeof ent.dotRadius === 'number' && ent.dotRadius > 0) ? ent.dotRadius : maxAllowed;
  return Math.min(maxAllowed, raw);
}

function computeWiringCenterTicks(points, tickCount = 3, tickScale = 1) {
  if (!points || points.length < 2) return [];
  const ts = (typeof tickScale === 'number' && Number.isFinite(tickScale) && tickScale > 0) ? tickScale : 1;
  const cumLen = [0];
  for (let i = 1; i < points.length; i++) {
    const segL = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    cumLen.push(cumLen[i - 1] + segL);
  }
  const totalLen = cumLen[cumLen.length - 1];
  if (totalLen < 1e-4) return [];

  const sampleAtDist = (targetDist) => {
    const d = Math.max(0, Math.min(totalLen, targetDist));
    let idx = 0;
    while (idx < cumLen.length - 2 && cumLen[idx + 1] < d) {
      idx++;
    }
    const segLen = cumLen[idx + 1] - cumLen[idx];
    const t = segLen > 1e-8 ? (d - cumLen[idx]) / segLen : 0;
    const pA = points[idx];
    const pB = points[idx + 1];
    const dx = pB.x - pA.x;
    const dy = pB.y - pA.y;
    const len = Math.hypot(dx, dy) || 1;
    return {
      x: pA.x + t * dx,
      y: pA.y + t * dy,
      tx: dx / len,
      ty: dy / len
    };
  };

  let midS = totalLen * 0.5;
  const tickLen = 0.18 * ts;
  const halfL = tickLen * 0.5;
  const spacing = 0.03 * ts;

  // Si el punto medio cae sobre una esquina o curva cerrada de un cableado ortogonal (catetos de largo similar),
  // centrar las líneas perpendiculares en el tramo recto más largo para mantenerlas limpias y perpendiculares.
  if (totalLen > spacing * 2.5) {
    const probeHalf = spacing * 1.5;
    const sPrev = sampleAtDist(Math.max(0, midS - probeHalf));
    const sNext = sampleAtDist(Math.min(totalLen, midS + probeHalf));
    const tangentDot = sPrev.tx * sNext.tx + sPrev.ty * sNext.ty;
    if (tangentDot < 0.99) {
      let bestSegLen = 0;
      let bestSegMidS = midS;
      for (let i = 0; i < points.length - 1; i++) {
        const segLen = cumLen[i + 1] - cumLen[i];
        if (segLen > bestSegLen) {
          bestSegLen = segLen;
          bestSegMidS = (cumLen[i] + cumLen[i + 1]) * 0.5;
        }
      }
      if (bestSegLen >= Math.max(spacing * 2.5, totalLen * 0.12)) {
        midS = bestSegMidS;
      }
    }
  }

  const midSample = sampleAtDist(midS);
  // Vector normal unitario exactamente perpendicular a la tangente en el centro del tramo
  const nx = -midSample.ty;
  const ny = midSample.tx;

  const offsets = tickCount === 2 ? [-0.5, 0.5] : [-1, 0, 1];
  const ticks = [];
  for (const k of offsets) {
    const targetDist = midS + k * spacing;
    let cPt;
    if (targetDist >= 0 && targetDist <= totalLen) {
      cPt = sampleAtDist(targetDist);
    } else {
      // Si el arco es muy corto (< 0.06 m), desplazar sobre la tangente central manteniendo 0.03 m exactos
      cPt = {
        x: midSample.x + k * spacing * midSample.tx,
        y: midSample.y + k * spacing * midSample.ty
      };
    }
    ticks.push({
      x1: roundCoord(cPt.x - nx * halfL),
      y1: roundCoord(cPt.y - ny * halfL),
      x2: roundCoord(cPt.x + nx * halfL),
      y2: roundCoord(cPt.y + ny * halfL)
    });
  }
  return ticks;
}

const MIN_ARC_STROKE_WIDTH = 0;
const MAX_ARC_STROKE_WIDTH = 1000;
const DEFAULT_ARC_STROKE_WIDTH = 0;

function normalizeArcStrokeWidth(w) {
  if (w === '' || w === null || w === undefined) return DEFAULT_ARC_STROKE_WIDTH;
  const v = parseFloat(String(w).replace(',', '.'));
  if (!Number.isFinite(v) || v < 0) return DEFAULT_ARC_STROKE_WIDTH;
  return Math.max(MIN_ARC_STROKE_WIDTH, Math.min(MAX_ARC_STROKE_WIDTH, Number(v.toFixed(2))));
}

function getArcWorldThickness(entOrWidth, mode = state.workspaceMode) {
  const raw = (entOrWidth && typeof entOrWidth === 'object') ? entOrWidth.strokeWidth : entOrWidth;
  const mm = normalizeArcStrokeWidth(raw);
  if (mm <= 0) return 0;
  return mode === 'vista' ? mm : mm * 0.001;
}

function getArcScreenStrokeWidth(entOrWidth, isSelected, normalLW, selectedLW, mode = state.workspaceMode) {
  const worldW = getArcWorldThickness(entOrWidth, mode);
  if (worldW <= 0) return isSelected ? selectedLW : normalLW;
  const pxPerUnit = Math.max(0.005, state.pixelsPerMeter || (mode === 'vista' ? 1 : 70));
  const absPx = worldW * pxPerUnit;
  if (isSelected) return Math.max(selectedLW, absPx);
  return Math.max(0.45, absPx);
}

const MIN_DASH_GAP = 0.1;
const MAX_DASH_GAP = 5000;
const DEFAULT_DASH_GAP_PLANO = 100;
const DEFAULT_DASH_GAP_VISTA = 2;
const DASH_LENGTH_TO_GAP_RATIO = 1.5;

function normalizeLineStyle(style) {
  return style === 'dashed' ? 'dashed' : 'solid';
}

function getDefaultDashGap(mode = state.workspaceMode) {
  return mode === 'vista' ? DEFAULT_DASH_GAP_VISTA : DEFAULT_DASH_GAP_PLANO;
}

function normalizeDashGap(gap, mode = state.workspaceMode) {
  if (gap === '' || gap === null || gap === undefined) return getDefaultDashGap(mode);
  const v = parseFloat(String(gap).replace(',', '.'));
  if (!Number.isFinite(v) || v <= 0) return getDefaultDashGap(mode);
  return Math.max(MIN_DASH_GAP, Math.min(MAX_DASH_GAP, Number(v.toFixed(2))));
}

function isEntityDashed(ent) {
  return Boolean(ent && ent.lineStyle === 'dashed');
}

function getEntityWorldDashGap(entOrGap, mode = state.workspaceMode) {
  const raw = (entOrGap && typeof entOrGap === 'object') ? entOrGap.dashGap : entOrGap;
  const mm = normalizeDashGap(raw, mode);
  return mode === 'vista' ? mm : mm * 0.001;
}

function getEntityScreenDashPattern(ent, mode = state.workspaceMode) {
  if (!isEntityDashed(ent)) return [];
  const gapWorld = getEntityWorldDashGap(ent, mode);
  const pxPerUnit = Math.max(0.005, state.pixelsPerMeter || (mode === 'vista' ? 1 : 70));
  const gapPx = gapWorld * pxPerUnit;
  const dashPx = gapPx * DASH_LENGTH_TO_GAP_RATIO;
  if (gapPx < 0.75) {
    const scaleUp = 0.75 / Math.max(1e-6, gapPx);
    return [dashPx * scaleUp, 0.75];
  }
  return [dashPx, gapPx];
}

const MIN_STROKE_OPACITY = 0;
const MAX_STROKE_OPACITY = 100;
const DEFAULT_STROKE_OPACITY = 100;
const STROKE_OPACITY_STEPS = [0, 25, 50, 75, 100];

function normalizeStrokeOpacity(val) {
  if (val === '' || val === null || val === undefined) return DEFAULT_STROKE_OPACITY;
  const v = parseFloat(String(val).replace(',', '.'));
  if (!Number.isFinite(v)) return DEFAULT_STROKE_OPACITY;
  return Math.max(MIN_STROKE_OPACITY, Math.min(MAX_STROKE_OPACITY, Math.round(v)));
}

function getEntityStrokeAlpha(ent) {
  return normalizeStrokeOpacity(ent && ent.opacity) / 100;
}

function stepStrokeOpacity(currentVal, direction) {
  const cur = normalizeStrokeOpacity(currentVal);
  if (direction < 0) {
    for (let i = STROKE_OPACITY_STEPS.length - 1; i >= 0; i--) {
      if (STROKE_OPACITY_STEPS[i] < cur) return STROKE_OPACITY_STEPS[i];
    }
    return STROKE_OPACITY_STEPS[0];
  }
  for (let i = 0; i < STROKE_OPACITY_STEPS.length; i++) {
    if (STROKE_OPACITY_STEPS[i] > cur) return STROKE_OPACITY_STEPS[i];
  }
  return STROKE_OPACITY_STEPS[STROKE_OPACITY_STEPS.length - 1];
}

function computeArcFromThreePoints(x1, y1, mx, my, x2, y2) {
  if (![x1, y1, mx, my, x2, y2].every(Number.isFinite)) return null;
  const chord = Math.hypot(x2 - x1, y2 - y1);
  const d1mLen = Math.hypot(mx - x1, my - y1);
  const dm2 = Math.hypot(x2 - mx, y2 - my);
  const maxSpan = Math.max(chord, d1mLen, dm2);
  if (maxSpan < 1e-6) return null;

  const bx = mx - x1;
  const by = my - y1;
  const cxRel = x2 - x1;
  const cyRel = y2 - y1;
  const d = 2 * (bx * cyRel - by * cxRel);
  const makeCollinear = () => ({
    isCollinear: true,
    x1, y1, mx, my, x2, y2,
    midPoint: { x: mx, y: my },
    minX: Math.min(x1, mx, x2),
    minY: Math.min(y1, my, y2),
    maxX: Math.max(x1, mx, x2),
    maxY: Math.max(y1, my, y2)
  });

  if (Math.abs(d) <= 1e-5 * maxSpan * maxSpan) {
    return makeCollinear();
  }

  const bSq = bx * bx + by * by;
  const cSq = cxRel * cxRel + cyRel * cyRel;
  const ux = (cyRel * bSq - by * cSq) / d;
  const uy = (bx * cSq - cxRel * bSq) / d;
  const r = Math.hypot(ux, uy);
  if (!Number.isFinite(r) || r < 1e-6 || r > maxSpan * 500) {
    return makeCollinear();
  }

  const cx = x1 + ux;
  const cy = y1 + uy;
  const TAU = Math.PI * 2;
  const normA = a => ((a % TAU) + TAU) % TAU;
  const a1 = Math.atan2(y1 - cy, x1 - cx);
  const am = Math.atan2(my - cy, mx - cx);
  const a2 = Math.atan2(y2 - cy, x2 - cx);
  const d12 = normA(a2 - a1);
  if (chord < 1e-6 || d12 < 1e-6 || TAU - d12 < 1e-6) {
    return makeCollinear();
  }
  const d1m = normA(am - a1);
  const ccwWorld = d1m <= d12;
  const sweepWorld = ccwWorld ? d12 : -(TAU - d12);
  const sweepAbs = Math.abs(sweepWorld);
  const angleInSweep = (ang) => {
    const rel = ccwWorld ? normA(ang - a1) : normA(a1 - ang);
    return rel <= sweepAbs + 1e-9;
  };

  const midAngle = a1 + sweepWorld * 0.5;
  const midPoint = {
    x: cx + r * Math.cos(midAngle),
    y: cy + r * Math.sin(midAngle)
  };

  let minX = Math.min(x1, mx, x2);
  let minY = Math.min(y1, my, y2);
  let maxX = Math.max(x1, mx, x2);
  let maxY = Math.max(y1, my, y2);
  const cardinals = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];
  for (const ca of cardinals) {
    if (angleInSweep(ca)) {
      const px = cx + r * Math.cos(ca);
      const py = cy + r * Math.sin(ca);
      minX = Math.min(minX, px);
      minY = Math.min(minY, py);
      maxX = Math.max(maxX, px);
      maxY = Math.max(maxY, py);
    }
  }

  const toDeg = rad => (((rad * 180) / Math.PI % 360) + 360) % 360;
  const dxfStartDeg = ccwWorld ? toDeg(a1) : toDeg(a2);
  const dxfEndDeg = ccwWorld ? toDeg(a2) : toDeg(a1);

  return {
    isCollinear: false,
    cx, cy, r,
    a1, am, a2,
    ccwWorld,
    sweepWorld,
    screenStartAngle: -a1,
    screenEndAngle: -a2,
    screenAnticlockwise: ccwWorld,
    dxfStartDeg,
    dxfEndDeg,
    midPoint,
    minX, minY, maxX, maxY
  };
}

function computeArcGeometry(ent) {
  if (!ent) return null;
  return computeArcFromThreePoints(ent.x1, ent.y1, ent.mx, ent.my, ent.x2, ent.y2);
}

function sampleArcPoints(entOrGeom, steps = 40) {
  const ag = (entOrGeom && typeof entOrGeom.isCollinear === 'boolean')
    ? entOrGeom
    : computeArcGeometry(entOrGeom);
  if (!ag) return [];
  if (ag.isCollinear) {
    return [
      { x: ag.x1, y: ag.y1 },
      { x: ag.mx, y: ag.my },
      { x: ag.x2, y: ag.y2 }
    ];
  }
  const n = Math.max(8, Math.round(steps));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const ang = ag.a1 + ag.sweepWorld * t;
    pts.push({
      x: ag.cx + ag.r * Math.cos(ang),
      y: ag.cy + ag.r * Math.sin(ang)
    });
  }
  return pts;
}

function pointToArcDist(wx, wy, ent) {
  const ag = computeArcGeometry(ent);
  if (!ag) return Infinity;
  if (ag.isCollinear) {
    return Math.min(
      pointToSegmentDist(wx, wy, ag.x1, ag.y1, ag.mx, ag.my),
      pointToSegmentDist(wx, wy, ag.mx, ag.my, ag.x2, ag.y2)
    );
  }
  const TAU = Math.PI * 2;
  const normA = a => ((a % TAU) + TAU) % TAU;
  const ang = Math.atan2(wy - ag.cy, wx - ag.cx);
  const rel = ag.ccwWorld ? normA(ang - ag.a1) : normA(ag.a1 - ang);
  if (rel <= Math.abs(ag.sweepWorld) + 1e-6) {
    return Math.abs(Math.hypot(wx - ag.cx, wy - ag.cy) - ag.r);
  }
  return Math.min(
    Math.hypot(wx - ent.x1, wy - ent.y1),
    Math.hypot(wx - ent.mx, wy - ent.my),
    Math.hypot(wx - ent.x2, wy - ent.y2)
  );
}

function getSelectedArcEntities() {
  if (!state || !state.selectedIds || state.selectedIds.size === 0) return [];
  return state.entities.filter(e => e && e.type === 'arc' && state.selectedIds.has(e.id));
}

function getSelectedLineEntities() {
  if (!state || !state.selectedIds || state.selectedIds.size === 0) return [];
  return state.entities.filter(e =>
    e &&
    e.type === 'line' &&
    state.selectedIds.has(e.id) &&
    !(e.groupId && String(e.groupId).startsWith('grp_cota_'))
  );
}

function getSelectedEllipseEntities() {
  if (!state || !state.selectedIds || state.selectedIds.size === 0) return [];
  return state.entities.filter(e => e && e.type === 'ellipse' && state.selectedIds.has(e.id));
}

function getSelectedStyleableStrokeEntities() {
  return [...getSelectedLineEntities(), ...getSelectedArcEntities(), ...getSelectedEllipseEntities()];
}

function getEllipseQuadrants(ent) {
  const rx = Math.max(0.0001, Math.abs(ent.rx || 0));
  const ry = Math.max(0.0001, Math.abs(ent.ry || 0));
  const rad = ((ent.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  return [
    { x: roundCoord(ent.cx + rx * cos), y: roundCoord(ent.cy + rx * sin), axis: 'rx', sign: 1 },
    { x: roundCoord(ent.cx - rx * cos), y: roundCoord(ent.cy - rx * sin), axis: 'rx', sign: -1 },
    { x: roundCoord(ent.cx - ry * sin), y: roundCoord(ent.cy + ry * cos), axis: 'ry', sign: 1 },
    { x: roundCoord(ent.cx + ry * sin), y: roundCoord(ent.cy - ry * cos), axis: 'ry', sign: -1 }
  ];
}

function getEllipseBounds(ent) {
  const rx = Math.max(0.0001, Math.abs(ent.rx || 0));
  const ry = Math.max(0.0001, Math.abs(ent.ry || 0));
  const rad = ((ent.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const halfW = Math.hypot(rx * cos, ry * sin);
  const halfH = Math.hypot(rx * sin, ry * cos);
  return {
    minX: ent.cx - halfW,
    minY: ent.cy - halfH,
    maxX: ent.cx + halfW,
    maxY: ent.cy + halfH
  };
}

function sampleEllipsePoints(ent, steps = 64) {
  const rx = Math.max(0.0001, Math.abs(ent.rx || 0));
  const ry = Math.max(0.0001, Math.abs(ent.ry || 0));
  const rad = ((ent.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const n = Math.max(12, Math.round(steps));
  const pts = [];
  for (let i = 0; i < n; i++) {
    const t = (i * 2 * Math.PI) / n;
    const lx = rx * Math.cos(t);
    const ly = ry * Math.sin(t);
    pts.push({
      x: ent.cx + lx * cos - ly * sin,
      y: ent.cy + lx * sin + ly * cos
    });
  }
  return pts;
}

function pointInEllipse(wx, wy, ent) {
  const rx = Math.max(1e-6, Math.abs(ent.rx || 0));
  const ry = Math.max(1e-6, Math.abs(ent.ry || 0));
  const rad = ((ent.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const dx = wx - ent.cx;
  const dy = wy - ent.cy;
  const lx = dx * cos + dy * sin;
  const ly = -dx * sin + dy * cos;
  return (lx * lx) / (rx * rx) + (ly * ly) / (ry * ry) <= 1.000001;
}

function pointToEllipseDist(wx, wy, ent) {
  const pts = sampleEllipsePoints(ent, 48);
  if (pts.length < 3) return Infinity;
  let minD = Infinity;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    const d = pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y);
    if (d < minD) minD = d;
  }
  return minD;
}

function computeEllipseSecondRadius(center, axisEnd, curPt) {
  const dx = axisEnd.x - center.x;
  const dy = axisEnd.y - center.y;
  const rx = Math.hypot(dx, dy);
  if (rx < 1e-6) return Math.hypot(curPt.x - center.x, curPt.y - center.y);
  const ux = dx / rx;
  const uy = dy / rx;
  const px = -uy;
  const py = ux;
  const perp = Math.abs((curPt.x - center.x) * px + (curPt.y - center.y) * py);
  if (perp > 1e-4) return perp;
  return Math.hypot(curPt.x - center.x, curPt.y - center.y);
}

function getAllExpandedEllipses(onlySelected = false) {
  const ellipses = [];
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'ellipse') {
      const item = {
        id: ent.id,
        cx: ent.cx,
        cy: ent.cy,
        rx: ent.rx,
        ry: ent.ry,
        rotation: ent.rotation || 0,
        layer: ent.layer || 'MUROS',
        parentId: ent.id
      };
      if (isEntityDashed(ent)) {
        item.lineStyle = 'dashed';
        item.dashGap = normalizeDashGap(ent.dashGap);
      }
      if (normalizeStrokeOpacity(ent.opacity) < 100) {
        item.opacity = normalizeStrokeOpacity(ent.opacity);
      }
      ellipses.push(item);
    } else if (ent.type === 'blockRef') {
      const bEllipses = transformBlockEllipses(ent);
      bEllipses.forEach(be => ellipses.push({ ...be, parentId: ent.id }));
    }
  }
  return ellipses;
}

function setSelectedArcsThickness(newWidth, recordHistory = true) {
  const arcs = getSelectedArcEntities();
  if (arcs.length === 0) return false;
  const w = normalizeArcStrokeWidth(newWidth);
  let changed = false;
  for (const a of arcs) {
    if (normalizeArcStrokeWidth(a.strokeWidth) !== w) {
      a.strokeWidth = w;
      changed = true;
    }
  }
  if (changed && recordHistory) {
    pushHistory();
  }
  if (typeof updateVistaTableQuickBarUI === 'function') updateVistaTableQuickBarUI();
  return changed;
}

function setSelectedStrokesLineStyle(newStyle, recordHistory = true) {
  const targets = getSelectedStyleableStrokeEntities();
  if (targets.length === 0) return false;
  const style = normalizeLineStyle(newStyle);
  const defGap = getDefaultDashGap();
  let changed = false;
  for (const ent of targets) {
    if (normalizeLineStyle(ent.lineStyle) !== style) {
      ent.lineStyle = style;
      changed = true;
    }
    if (style === 'dashed' && !(typeof ent.dashGap === 'number' && Number.isFinite(ent.dashGap) && ent.dashGap > 0)) {
      ent.dashGap = defGap;
      changed = true;
    }
  }
  if (changed && recordHistory) {
    pushHistory();
  }
  if (typeof updateVistaTableQuickBarUI === 'function') updateVistaTableQuickBarUI();
  return changed;
}

function setSelectedStrokesDashGap(newGap, recordHistory = true) {
  const targets = getSelectedStyleableStrokeEntities();
  if (targets.length === 0) return false;
  const g = normalizeDashGap(newGap);
  let changed = false;
  for (const ent of targets) {
    if (normalizeLineStyle(ent.lineStyle) !== 'dashed') {
      ent.lineStyle = 'dashed';
      changed = true;
    }
    if (Math.abs(normalizeDashGap(ent.dashGap) - g) > 1e-4 || typeof ent.dashGap !== 'number') {
      ent.dashGap = g;
      changed = true;
    }
  }
  if (changed && recordHistory) {
    pushHistory();
  }
  if (typeof updateVistaTableQuickBarUI === 'function') updateVistaTableQuickBarUI();
  return changed;
}

function setSelectedStrokesOpacity(newOpacity, recordHistory = true) {
  const targets = getSelectedStyleableStrokeEntities();
  if (targets.length === 0) return false;
  const op = normalizeStrokeOpacity(newOpacity);
  let changed = false;
  for (const ent of targets) {
    if (normalizeStrokeOpacity(ent.opacity) !== op) {
      ent.opacity = op;
      changed = true;
    }
  }
  if (changed && recordHistory) {
    pushHistory();
  }
  if (typeof updateVistaTableQuickBarUI === 'function') updateVistaTableQuickBarUI();
  return changed;
}

function getAllExpandedArcs(onlySelected = false) {
  const arcs = [];
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'arc') {
      const arcItem = {
        id: ent.id,
        x1: ent.x1, y1: ent.y1,
        mx: ent.mx, my: ent.my,
        x2: ent.x2, y2: ent.y2,
        strokeWidth: normalizeArcStrokeWidth(ent.strokeWidth),
        layer: ent.layer || 'MUROS',
        parentId: ent.id
      };
      if (isEntityDashed(ent)) {
        arcItem.lineStyle = 'dashed';
        arcItem.dashGap = normalizeDashGap(ent.dashGap);
      }
      if (normalizeStrokeOpacity(ent.opacity) < 100) {
        arcItem.opacity = normalizeStrokeOpacity(ent.opacity);
      }
      arcs.push(arcItem);
    }
  }
  return arcs;
}

// Obtiene todas las líneas visibles (incluyendo las de los bloques y arcos de cableado) para snapping/exportación
function getDefaultArrowHeadLen(mode = state.workspaceMode) {
  if (mode === 'vista') {
    return typeof state.arrowHeadLenVista === 'number' && state.arrowHeadLenVista > 0 ? state.arrowHeadLenVista : 12;
  }
  return typeof state.arrowHeadLenPlano === 'number' && state.arrowHeadLenPlano > 0 ? state.arrowHeadLenPlano : 0.28;
}

function computeArrowGeometry(ent) {
  if (!ent) return null;
  const dx = ent.x2 - ent.x1;
  const dy = ent.y2 - ent.y1;
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return null;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const baseHeadLen = (typeof ent.headLen === 'number' && ent.headLen > 0)
    ? ent.headLen
    : getDefaultArrowHeadLen();
  const effHeadLen = Math.min(baseHeadLen, len * 0.75);
  const ratio = (typeof ent.headRatio === 'number' && ent.headRatio > 0) ? ent.headRatio : 0.34;
  const halfW = effHeadLen * ratio * 0.5;
  const bx = roundCoord(ent.x2 - ux * effHeadLen);
  const by = roundCoord(ent.y2 - uy * effHeadLen);
  const tip = { x: roundCoord(ent.x2), y: roundCoord(ent.y2) };
  const left = { x: roundCoord(bx + px * halfW), y: roundCoord(by + py * halfW) };
  const right = { x: roundCoord(bx - px * halfW), y: roundCoord(by - py * halfW) };
  const shaft = { x1: roundCoord(ent.x1), y1: roundCoord(ent.y1), x2: bx, y2: by };
  return { shaft, triangle: [tip, left, right], bx, by, len, effHeadLen, ux, uy };
}

function getAllExpandedSegments(onlySelected = false) {
  const segs = [];
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'line') {
      const segItem = {
        x1: ent.x1,
        y1: ent.y1,
        x2: ent.x2,
        y2: ent.y2,
        layer: ent.layer || 'MUROS',
        parentId: ent.id
      };
      if (isEntityDashed(ent)) {
        segItem.lineStyle = 'dashed';
        segItem.dashGap = normalizeDashGap(ent.dashGap);
      }
      if (normalizeStrokeOpacity(ent.opacity) < 100) {
        segItem.opacity = normalizeStrokeOpacity(ent.opacity);
      }
      segs.push(segItem);
    } else if (ent.type === 'arrow') {
      const ag = computeArrowGeometry(ent);
      if (ag) {
        segs.push({
          x1: ag.shaft.x1,
          y1: ag.shaft.y1,
          x2: ag.shaft.x2,
          y2: ag.shaft.y2,
          layer: ent.layer || 'MUROS',
          parentId: ent.id
        });
      }
    } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      for (let i = 0; i < ent.points.length - 1; i++) {
        segs.push({
          x1: ent.points[i].x,
          y1: ent.points[i].y,
          x2: ent.points[i + 1].x,
          y2: ent.points[i + 1].y,
          layer: ent.layer || 'ELECTRICO',
          parentId: ent.id
        });
      }
      const ticks = computeWiringCenterTicks(ent.points, ent.tickCount || 3, getWiringTickScale(ent));
      for (const tk of ticks) {
        segs.push({
          x1: tk.x1,
          y1: tk.y1,
          x2: tk.x2,
          y2: tk.y2,
          layer: ent.layer || 'ELECTRICO',
          parentId: ent.id
        });
      }
      if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
        for (let a = 0; a < 3; a++) {
          const pA = ent.arrowTriangle[a];
          const pB = ent.arrowTriangle[(a + 1) % 3];
          segs.push({
            x1: pA.x,
            y1: pA.y,
            x2: pB.x,
            y2: pB.y,
            layer: ent.layer || 'ELECTRICO',
            parentId: ent.id
          });
        }
      }
    } else if (ent.type === 'blockRef') {
      const bLines = transformBlockLines(ent);
      bLines.forEach(bl => {
        segs.push({ ...bl, parentId: ent.id });
      });
    } else if (ent.type === 'imageFrame' && ent.hasBorder !== false) {
      const x1 = ent.x, y1 = ent.y, x2 = roundCoord(ent.x + ent.w), y2 = roundCoord(ent.y + ent.h);
      const lyr = ent.layer || 'MUROS';
      segs.push(
        { x1, y1, x2, y2: y1, layer: lyr, parentId: ent.id },
        { x1: x2, y1, x2, y2, layer: lyr, parentId: ent.id },
        { x1: x2, y1: y2, x2: x1, y2, layer: lyr, parentId: ent.id },
        { x1, y1: y2, x2: x1, y2: y1, layer: lyr, parentId: ent.id }
      );
      const fg = typeof getImageFrameFooterGeometry === 'function' ? getImageFrameFooterGeometry(ent) : null;
      if (fg) {
        segs.push(
          { x1, y1: fg.boxY, x2, y2: fg.boxY, layer: lyr, parentId: ent.id },
          { x1, y1: fg.boxY, x2: x1, y2: y1, layer: lyr, parentId: ent.id },
          { x1: x2, y1: fg.boxY, x2, y2: y1, layer: lyr, parentId: ent.id }
        );
      }
    }
  }
  return segs;
}

function getAllExpandedCircles(onlySelected = false) {
  const circles = [];
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'circle') {
      circles.push({
        cx: ent.cx,
        cy: ent.cy,
        r: ent.r,
        layer: ent.layer || 'MUROS',
        parentId: ent.id
      });
    } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      const pStart = ent.points[0];
      const pEnd = ent.points[ent.points.length - 1];
      const rDot = getWiringEffectiveDotRadius(ent);
      circles.push({ cx: pStart.x, cy: pStart.y, r: rDot, layer: ent.layer || 'ELECTRICO', parentId: ent.id });
      if (!ent.arrowTriangle) {
        circles.push({ cx: pEnd.x, cy: pEnd.y, r: rDot, layer: ent.layer || 'ELECTRICO', parentId: ent.id });
      }
    } else if (ent.type === 'blockRef') {
      const bCircles = transformBlockCircles(ent);
      bCircles.forEach(bc => {
        circles.push({ ...bc, parentId: ent.id });
      });
    }
  }
  return circles;
}

function getAllExpandedFills(onlySelected = false) {
  const fills = [];
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'fill') {
      fills.push({
        shape: ent.shape || 'polygon',
        points: ent.points ? ent.points.map(p => ({ x: p.x, y: p.y })) : [],
        cx: ent.cx,
        cy: ent.cy,
        r: ent.r,
        layer: ent.layer || 'MUROS',
        parentId: ent.id
      });
    } else if (ent.type === 'arrow') {
      const ag = computeArrowGeometry(ent);
      if (ag) {
        fills.push({
          shape: 'polygon',
          points: ag.triangle,
          layer: ent.layer || 'MUROS',
          parentId: ent.id,
          isArrowHeadFill: true
        });
      }
    } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      const pStart = ent.points[0];
      const pEnd = ent.points[ent.points.length - 1];
      const rDot = getWiringEffectiveDotRadius(ent);
      fills.push({ shape: 'circle', cx: pStart.x, cy: pStart.y, r: rDot, layer: ent.layer || 'ELECTRICO', parentId: ent.id });
      if (!ent.arrowTriangle) {
        fills.push({ shape: 'circle', cx: pEnd.x, cy: pEnd.y, r: rDot, layer: ent.layer || 'ELECTRICO', parentId: ent.id });
      }
    } else if (ent.type === 'blockRef') {
      const bFills = transformBlockFills(ent);
      bFills.forEach(bf => {
        fills.push({ ...bf, parentId: ent.id });
      });
    }
  }
  return fills;
}

function getTextEntityRenderedLines(t) {
  const raw = t.text !== undefined && t.text !== null ? String(t.text) : '';
  const lines = raw.split(/\r?\n/);
  const h = t.height || (state.workspaceMode === 'vista' ? 3.5 : 0.12);
  const font = t.font || 'Arial';
  const layer = t.layer || 'MUROS';
  const rot = t.rotation || 0;

  if (t.cellBox && typeof t.cellBox.x === 'number') {
    const cb = t.cellBox;
    const lineStep = h * 1.28;
    const totalBlockH = lines.length * h + Math.max(0, lines.length - 1) * (lineStep - h);
    const padY = cb.padY !== undefined ? cb.padY : (h * 0.65);
    const startTopY = cb.valign === 'top'
      ? (cb.y + cb.h - padY)
      : (cb.y + (cb.h + totalBlockH) * 0.5);
    const padX = cb.padX !== undefined ? cb.padX : (h * 0.45);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const lineStr = lines[i];
      const baselineY = roundCoord(startTopY - (i + 1) * h - i * (lineStep - h) + h * 0.14);
      if (t.boldBeforeColon && i === 0) {
        const colonIdx = lineStr.indexOf(':');
        if (colonIdx !== -1) {
          const prefix = lineStr.slice(0, colonIdx + 1);
          const rest = lineStr.slice(colonIdx + 1);
          const prefixW = measureWorldTextWidth(prefix, font, h, true);
          const restW = rest ? measureWorldTextWidth(rest, font, h, false) : 0;
          const startX = cb.align === 'center'
            ? roundCoord(cb.x + (cb.w - (prefixW + restW)) * 0.5)
            : roundCoord(cb.x + padX);
          out.push({ x: startX, y: baselineY, text: prefix, font, height: h, rotation: rot, layer, bold: true });
          if (rest) {
            out.push({ x: roundCoord(startX + prefixW), y: baselineY, text: rest, font, height: h, rotation: rot, layer, bold: false });
          }
          continue;
        }
      }
      const lineBold = t.boldFirstLine ? (i === 0) : t.bold;
      let lineX;
      if (cb.align === 'center') {
        const lw = measureWorldTextWidth(lineStr, font, h, lineBold);
        lineX = roundCoord(cb.x + (cb.w - lw) * 0.5);
      } else {
        lineX = roundCoord(cb.x + padX);
      }
      out.push({
        x: lineX,
        y: baselineY,
        text: lineStr,
        font,
        height: h,
        rotation: rot,
        layer,
        bold: lineBold
      });
    }
    return out;
  }

  const lineStep = h * 1.28;
  return lines.map((lineStr, idx) => {
    const lineBold = t.boldFirstLine ? (idx === 0) : t.bold;
    let lx = t.x;
    if (typeof t.alignCenterOnX === 'number' && rot === 0) {
      const lw = measureWorldTextWidth(lineStr, font, h, lineBold);
      lx = roundCoord(t.alignCenterOnX - lw * 0.5);
    }
    return {
      x: lx,
      y: roundCoord(t.y - idx * lineStep),
      text: lineStr,
      font,
      height: h,
      rotation: rot,
      layer,
      bold: lineBold
    };
  });
}

function getAllExpandedTexts(onlySelected = false) {
  const texts = [];
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'text') {
      const renderedLines = getTextEntityRenderedLines(ent);
      for (const rl of renderedLines) {
        if (rl.text && rl.text.trim().length > 0) {
          texts.push({
            ...rl,
            parentId: ent.id
          });
        }
      }
    } else if (ent.type === 'blockRef') {
      const bTexts = transformBlockTexts(ent);
      bTexts.forEach(bt => {
        texts.push({ ...bt, parentId: ent.id });
      });
    } else if (ent.type === 'imageFrame') {
      const fg = typeof getImageFrameFooterGeometry === 'function' ? getImageFrameFooterGeometry(ent) : null;
      if (fg) {
        texts.push({
          x: fg.textX,
          y: fg.textY,
          text: fg.label,
          font: 'Arial',
          height: fg.fontH,
          rotation: 0,
          layer: ent.layer || 'MUROS',
          bold: true,
          parentId: ent.id
        });
      }
    }
  }
  return texts;
}

// =========================================================================
// 4. SISTEMA DE IMÁN (OSNAP + GRID SNAP + ORTHO + BLOQUEO RECTA CTRL/ALT)
// =========================================================================
function getCandidateStraightAxes(basePoint) {
  const axes = [
    { ux: 1, uy: 0 }, // Horizontal (0° / 180°)
    { ux: 0, uy: 1 }  // Vertical (90° / 270°)
  ];
  // Si viene trazando un segmento previo en la polilínea actual, agregar su dirección exacta
  if (state.drawPoints.length >= 2) {
    const prev = state.drawPoints[state.drawPoints.length - 2];
    const curBase = state.drawPoints[state.drawPoints.length - 1];
    const dx = curBase.x - prev.x;
    const dy = curBase.y - prev.y;
    const len = Math.hypot(dx, dy);
    if (len > 1e-4) {
      axes.unshift({ ux: dx / len, uy: dy / len });
    }
  }
  // Si está estirando una flecha ya colocada, priorizar su propia dirección original para alargar/acortar recto con Ctrl/Alt
  if (state.gripMoveBase && state.gripMoveBase.stretchArrowId) {
    const aEnt = state.entities.find(el => el.id === state.gripMoveBase.stretchArrowId && el.type === 'arrow');
    if (aEnt) {
      const adx = aEnt.x2 - aEnt.x1;
      const ady = aEnt.y2 - aEnt.y1;
      const alen = Math.hypot(adx, ady);
      if (alen > 1e-4) {
        axes.unshift({ ux: adx / alen, uy: ady / alen });
      }
    }
  }
  // Si basePoint coincide con el extremo de alguna línea existente en el plano, permitir continuar su dirección recta
  if (basePoint) {
    const allSegs = getAllExpandedSegments(false);
    for (const s of allSegs) {
      const d1 = Math.hypot(basePoint.x - s.x1, basePoint.y - s.y1);
      const d2 = Math.hypot(basePoint.x - s.x2, basePoint.y - s.y2);
      if (d1 < 1e-3 || d2 < 1e-3) {
        const dx = s.x2 - s.x1;
        const dy = s.y2 - s.y1;
        const len = Math.hypot(dx, dy);
        if (len > 1e-4) {
          axes.unshift({ ux: dx / len, uy: dy / len });
        }
      }
    }
  }
  return axes;
}

// Obtiene todos los vértices (grips) de los elementos seleccionados actualmente
function getSelectedVertexGrips() {
  if (state.selectedIds.size === 0) return [];
  const grips = [];
  const seen = new Set();
  const addGrip = (x, y, meta = null) => {
    const rx = roundCoord(x);
    const ry = roundCoord(y);
    const key = `${rx.toFixed(4)}_${ry.toFixed(4)}`;
    if (!seen.has(key)) {
      seen.add(key);
      grips.push(meta ? { x: rx, y: ry, ...meta } : { x: rx, y: ry });
    }
  };

  const selectedArrowIds = new Set();
  for (const ent of state.entities) {
    if (state.selectedIds.has(ent.id) && ent.type === 'arrow') {
      selectedArrowIds.add(ent.id);
      addGrip(ent.x1, ent.y1, { isArrowEnd: true, arrowId: ent.id, arrowEnd: 1 });
      addGrip(ent.x2, ent.y2, { isArrowEnd: true, arrowId: ent.id, arrowEnd: 2 });
      addGrip((ent.x1 + ent.x2) / 2, (ent.y1 + ent.y2) / 2, { isArrowMid: true, arrowId: ent.id });
    } else if (state.selectedIds.has(ent.id) && ent.type === 'arc') {
      addGrip(ent.x1, ent.y1, { isArcPoint: true, arcId: ent.id, arcPoint: 'p1' });
      addGrip(ent.mx, ent.my, { isArcPoint: true, arcId: ent.id, arcPoint: 'pm' });
      addGrip(ent.x2, ent.y2, { isArcPoint: true, arcId: ent.id, arcPoint: 'p2' });
    }
  }

  const segs = getAllExpandedSegments(true);
  for (const s of segs) {
    if (selectedArrowIds.has(s.parentId)) continue;
    addGrip(s.x1, s.y1);
    addGrip(s.x2, s.y2);
    addGrip((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2);
  }

  const circles = getAllExpandedCircles(true);
  for (const c of circles) {
    addGrip(c.cx, c.cy);
    addGrip(c.cx + c.r, c.cy);
    addGrip(c.cx - c.r, c.cy);
    addGrip(c.cx, c.cy + c.r);
    addGrip(c.cx, c.cy - c.r);
  }

  const ellipses = getAllExpandedEllipses(true);
  for (const el of ellipses) {
    addGrip(el.cx, el.cy);
    for (const q of getEllipseQuadrants(el)) {
      addGrip(q.x, q.y, { isEllipseQuad: true, ellipseId: el.id, ellipseAxis: q.axis });
    }
  }

  const fills = getAllExpandedFills(true);
  for (const f of fills) {
    if (f.isArrowHeadFill || selectedArrowIds.has(f.parentId)) continue;
    if (f.shape === 'circle') {
      addGrip(f.cx, f.cy);
    } else if (f.points) {
      for (const p of f.points) addGrip(p.x, p.y);
    }
  }

  const selectedBoardRow = typeof getActiveSelectedBoardRow === 'function' ? getActiveSelectedBoardRow() : null;
  for (const ent of state.entities) {
    if (!state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'blockRef') {
      addGrip(ent.x, ent.y);
    } else if (ent.type === 'imageFrame') {
      addGrip(ent.x, ent.y);
      addGrip(ent.x + ent.w, ent.y);
      addGrip(ent.x + ent.w, ent.y + ent.h);
      addGrip(ent.x, ent.y + ent.h);
    } else if (ent.type === 'text') {
      if (selectedBoardRow && ent.cellBox) continue;
      addGrip(ent.x, ent.y);
      const tb = getTextEntityBox(ent);
      tb.corners.forEach(p => addGrip(p.x, p.y));
    }
  }
  return grips;
}

function findArrowEndHandleAtPoint(wx, wy) {
  const pxPerM = Math.max(0.05, state.pixelsPerMeter || 70);
  let best = null;
  let bestDist = Infinity;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!ent || ent.type !== 'arrow') continue;
    const isOnlySelected = state.selectedIds.size === 1 && state.selectedIds.has(ent.id);
    if (ent.groupId && !isOnlySelected) continue;
    const arrowLenPx = Math.hypot(ent.x2 - ent.x1, ent.y2 - ent.y1) * pxPerM;
    const tolPx = state.selectedIds.has(ent.id)
      ? Math.max(10, Math.min(18, arrowLenPx * 0.42))
      : Math.max(8, Math.min(16, arrowLenPx * 0.36));
    const tolWorld = tolPx / pxPerM;
    const d1 = Math.hypot(wx - ent.x1, wy - ent.y1);
    const d2 = Math.hypot(wx - ent.x2, wy - ent.y2);
    if (d1 <= tolWorld && d1 <= d2 && d1 < bestDist) {
      bestDist = d1;
      best = { ent, stretchEnd: 1, x: ent.x1, y: ent.y1, anchorX: ent.x2, anchorY: ent.y2, dist: d1 };
    } else if (d2 <= tolWorld && d2 < bestDist) {
      bestDist = d2;
      best = { ent, stretchEnd: 2, x: ent.x2, y: ent.y2, anchorX: ent.x1, anchorY: ent.y1, dist: d2 };
    }
  }
  return best;
}

function findSelectedGripAtPoint(wx, wy) {
  const grips = getSelectedVertexGrips();
  if (grips.length === 0) return null;
  const pxPerM = Math.max(0.05, state.pixelsPerMeter || 70);
  const baseTol = 11 / pxPerM; // 11 píxeles de radio alrededor de cada vértice
  const midTol = 8 / pxPerM;
  const arrowTol = 18 / pxPerM; // 18 píxeles de prioridad en extremos de flecha para alargar/acortar

  // Priorizar siempre extremos de flecha (salvo clic directo en el cuadro azul central si está claramente lejos de los extremos)
  let bestArrowEnd = null;
  let bestArrowDist = arrowTol;
  for (const g of grips) {
    if (!g.isArrowEnd) continue;
    const d = Math.hypot(wx - g.x, wy - g.y);
    if (d <= bestArrowDist) {
      bestArrowDist = d;
      bestArrowEnd = g;
    }
  }
  if (bestArrowEnd) {
    const directMid = grips.find(g => g.isArrowMid && Math.hypot(wx - g.x, wy - g.y) <= Math.min(6 / pxPerM, bestArrowDist * 0.65));
    if (directMid) return directMid;
    return bestArrowEnd;
  }

  let best = null;
  let bestDist = Infinity;
  for (const g of grips) {
    if (g.isArrowEnd) continue;
    const tol = g.isArrowMid ? midTol : baseTol;
    const d = Math.hypot(wx - g.x, wy - g.y);
    if (d <= tol && d < bestDist) {
      bestDist = d;
      best = g;
    }
  }
  return best;
}

// Obtiene los desplazamientos (offsetX, offsetY) de todos los centros de línea (midpoints)
// del bloque u objeto(s) que se están colocando o moviendo actualmente respecto al punto de referencia del cursor
function getMovingLineMidpointOffsets() {
  const offsets = [];
  const seen = new Set();
  const addOffset = (ox, oy) => {
    const rx = roundCoord(ox);
    const ry = roundCoord(oy);
    const key = `${rx.toFixed(4)}_${ry.toFixed(4)}`;
    if (!seen.has(key)) {
      seen.add(key);
      offsets.push({ offsetX: rx, offsetY: ry });
    }
  };

  // Caso 1: Colocando un bloque desde la biblioteca
  if (state.activeTool === 'placeBlock' && state.placingBlockId) {
    const tempRef = {
      blockId: state.placingBlockId,
      x: 0,
      y: 0,
      rotation: state.placingRotation,
      scaleX: 1,
      scaleY: 1
    };
    const segs = transformBlockLines(tempRef);
    for (const s of segs) {
      addOffset((s.x1 + s.x2) / 2, (s.y1 + s.y2) / 2);
    }
    return offsets;
  }

  // Caso 2: Moviendo o copiando un objeto o grupo de objetos seleccionados
  const activeMoveRef =
    ((state.activeTool === 'move' || state.activeTool === 'copy') && state.moveBasePoint)
      ? state.moveBasePoint
      : (state.gripMoveBase || (state.directBodyDrag && state.directBodyDrag.isDragging ? state.directBodyDrag : null));

  if (activeMoveRef && !activeMoveRef.stretchArrowId && !activeMoveRef.stretchLineId && !activeMoveRef.resizeCircleId && !activeMoveRef.resizeEllipseId && !activeMoveRef.stretchArcId && state.selectedIds.size > 0) {
    const segs = getAllExpandedSegments(true);
    for (const s of segs) {
      const mx = (s.x1 + s.x2) / 2;
      const my = (s.y1 + s.y2) / 2;
      addOffset(mx - activeMoveRef.x, my - activeMoveRef.y);
    }
  }

  return offsets;
}

function computeSnappedPoint(rawWorldX, rawWorldY, basePoint = null) {
  let x = rawWorldX;
  let y = rawWorldY;
  let snapType = null;
  let guideAxis = null;
  let matchedMidpoint = null;
  let approachingMidPair = null;

  // Si estamos moviendo o escalando la selección actual, ignorar los puntos OSNAP de los propios elementos transformados
  const excludeMovingSelection = Boolean(
    state.gripMoveBase ||
    (state.directBodyDrag && state.directBodyDrag.isDragging) ||
    (state.activeTool === 'move' && state.moveBasePoint) ||
    (state.activeTool === 'scale' && state.scaleBasePoint)
  );

  // 1) Intentar Snap a Extremos (Endpoint), Puntos Medios (Midpoint), Centros/Cuadrantes de Círculo
  //    e Imán automático entre Centros de Líneas (triángulos) del objeto en movimiento y objetos fijos
  if (state.snapEnds) {
    const snapRadiusWorld = 12 / state.pixelsPerMeter; // 12 píxeles de radio para el cursor directo
    let bestDist = snapRadiusWorld;

    const allSegs = getAllExpandedSegments(false);
    const stationaryMidpoints = [];

    for (const s of allSegs) {
      if (!isLayerVisible(s.layer)) continue;
      if (excludeMovingSelection && state.selectedIds.has(s.parentId)) continue;
      // Extremo 1
      const d1 = Math.hypot(rawWorldX - s.x1, rawWorldY - s.y1);
      if (d1 < bestDist) {
        bestDist = d1;
        x = s.x1;
        y = s.y1;
        snapType = 'endpoint';
      }
      // Extremo 2
      const d2 = Math.hypot(rawWorldX - s.x2, rawWorldY - s.y2);
      if (d2 < bestDist) {
        bestDist = d2;
        x = s.x2;
        y = s.y2;
        snapType = 'endpoint';
      }
      // Punto Medio
      const mx = (s.x1 + s.x2) / 2;
      const my = (s.y1 + s.y2) / 2;
      stationaryMidpoints.push({ x: mx, y: my });
      const dm = Math.hypot(rawWorldX - mx, rawWorldY - my);
      if (dm < bestDist) {
        bestDist = dm;
        x = mx;
        y = my;
        snapType = 'midpoint';
      }
    }

    const allCircles = getAllExpandedCircles(false);
    for (const c of allCircles) {
      if (!isLayerVisible(c.layer)) continue;
      if (excludeMovingSelection && state.selectedIds.has(c.parentId)) continue;
      // Centro del círculo
      const dc = Math.hypot(rawWorldX - c.cx, rawWorldY - c.cy);
      if (dc < bestDist) {
        bestDist = dc;
        x = c.cx;
        y = c.cy;
        snapType = 'endpoint';
      }
      // 4 Cuadrantes del círculo
      const quads = [
        { qx: c.cx + c.r, qy: c.cy },
        { qx: c.cx - c.r, qy: c.cy },
        { qx: c.cx, qy: c.cy + c.r },
        { qx: c.cx, qy: c.cy - c.r }
      ];
      for (const q of quads) {
        const dq = Math.hypot(rawWorldX - q.qx, rawWorldY - q.qy);
        if (dq < bestDist) {
          bestDist = dq;
          x = q.qx;
          y = q.qy;
          snapType = 'midpoint';
        }
      }
    }

    const allEllipses = getAllExpandedEllipses(false);
    for (const el of allEllipses) {
      if (!isLayerVisible(el.layer)) continue;
      if (excludeMovingSelection && state.selectedIds.has(el.parentId)) continue;
      const dc = Math.hypot(rawWorldX - el.cx, rawWorldY - el.cy);
      if (dc < bestDist) {
        bestDist = dc;
        x = el.cx;
        y = el.cy;
        snapType = 'endpoint';
      }
      for (const q of getEllipseQuadrants(el)) {
        const dq = Math.hypot(rawWorldX - q.x, rawWorldY - q.y);
        if (dq < bestDist) {
          bestDist = dq;
          x = q.x;
          y = q.y;
          snapType = 'midpoint';
        }
      }
    }

    const allArcs = getAllExpandedArcs(false);
    for (const a of allArcs) {
      if (!isLayerVisible(a.layer)) continue;
      if (excludeMovingSelection && state.selectedIds.has(a.parentId)) continue;
      const ends = [
        { px: a.x1, py: a.y1, st: 'endpoint' },
        { px: a.x2, py: a.y2, st: 'endpoint' },
        { px: a.mx, py: a.my, st: 'midpoint' }
      ];
      for (const ep of ends) {
        const da = Math.hypot(rawWorldX - ep.px, rawWorldY - ep.py);
        if (da < bestDist) {
          bestDist = da;
          x = ep.px;
          y = ep.py;
          snapType = ep.st;
        }
      }
      const ag = computeArcGeometry(a);
      if (ag && !ag.isCollinear) {
        const dc = Math.hypot(rawWorldX - ag.cx, rawWorldY - ag.cy);
        if (dc < bestDist) {
          bestDist = dc;
          x = ag.cx;
          y = ag.cy;
          snapType = 'endpoint';
        }
      }
    }

    // 1b) Imán automático entre Centros de Línea (triángulos) del objeto/grupo en movimiento y los objetos del plano
    if (stationaryMidpoints.length > 0) {
      const movingMidOffsets = getMovingLineMidpointOffsets();
      if (movingMidOffsets.length > 0) {
        const magnetSnapRadius = 15 / state.pixelsPerMeter; // 15 px de radio de captura magnética entre centros de línea
        const approachRadius = 34 / state.pixelsPerMeter;   // 34 px para mostrar visualmente los dos triángulos atrayéndose
        let bestPairDist = approachRadius;
        let closestPair = null;

        for (const off of movingMidOffsets) {
          const movMx = rawWorldX + off.offsetX;
          const movMy = rawWorldY + off.offsetY;
          for (const tgt of stationaryMidpoints) {
            const dist = Math.hypot(movMx - tgt.x, movMy - tgt.y);
            if (dist < bestPairDist) {
              bestPairDist = dist;
              closestPair = {
                movX: movMx,
                movY: movMy,
                tgtX: tgt.x,
                tgtY: tgt.y,
                offsetX: off.offsetX,
                offsetY: off.offsetY,
                dist
              };
            }
          }
        }

        if (closestPair) {
          if (closestPair.dist <= magnetSnapRadius && (!snapType || closestPair.dist <= bestDist)) {
            x = closestPair.tgtX - closestPair.offsetX;
            y = closestPair.tgtY - closestPair.offsetY;
            snapType = 'midpoint-magnet';
            matchedMidpoint = {
              x: roundCoord(closestPair.tgtX),
              y: roundCoord(closestPair.tgtY)
            };
          } else {
            approachingMidPair = {
              movX: roundCoord(x + closestPair.offsetX),
              movY: roundCoord(y + closestPair.offsetY),
              tgtX: roundCoord(closestPair.tgtX),
              tgtY: roundCoord(closestPair.tgtY)
            };
          }
        }
      }
    }
  }

  // 2) Si no hubo snap a objeto, aplicar Snap a Cuadrícula (Grid)
  if (!snapType && state.snapGrid) {
    const g = state.gridSize;
    x = Math.round(rawWorldX / g) * g;
    y = Math.round(rawWorldY / g) * g;
    snapType = 'grid';
  }

  // 3) Si se mantiene presionado Ctrl o Alt al extender una línea/flecha o estirar extremo de flecha: bloquear en línea recta
  if (state.ctrlOrAltPressed && basePoint &&
    (state.activeTool === 'line' || state.activeTool === 'arrow' || state.activeTool === 'wall' || state.activeTool === 'measure' ||
      (state.gripMoveBase && state.gripMoveBase.stretchArrowId))) {
    const vx = x - basePoint.x;
    const vy = y - basePoint.y;
    const vLen = Math.hypot(vx, vy);
    if (vLen > 1e-5) {
      const candidates = getCandidateStraightAxes(basePoint);
      let bestAxis = candidates[0];
      let bestPerpDist = Infinity;

      for (const ax of candidates) {
        // Distancia perpendicular del cursor a la recta que pasa por basePoint con dirección ax
        const perp = Math.abs(vx * (-ax.uy) + vy * ax.ux);
        if (perp < bestPerpDist - 1e-6) {
          bestPerpDist = perp;
          bestAxis = ax;
        }
      }

      // Proyectar sobre la recta elegida
      let projLen = vx * bestAxis.ux + vy * bestAxis.uy;
      if (state.snapGrid) {
        const g = state.gridSize;
        projLen = Math.round(projLen / g) * g;
      }
      x = basePoint.x + projLen * bestAxis.ux;
      y = basePoint.y + projLen * bestAxis.uy;
      guideAxis = {
        x0: basePoint.x,
        y0: basePoint.y,
        ux: bestAxis.ux,
        uy: bestAxis.uy
      };
    }
  } else {
    const isCtrlOrthoMoveOrCopy = Boolean(
      state.ctrlPressed && (
        state.activeTool === 'copy' ||
        state.activeTool === 'move' ||
        (state.directBodyDrag && state.directBodyDrag.isDragging) ||
        (state.gripMoveBase && !state.gripMoveBase.stretchArrowId && !state.gripMoveBase.stretchLineId && !state.gripMoveBase.resizeCircleId && !state.gripMoveBase.resizeEllipseId && !state.gripMoveBase.stretchArcId)
      )
    );
    if ((state.ortho || isCtrlOrthoMoveOrCopy) && basePoint) {
      // 4) Modo Ortogonal o mantener Ctrl al mover / copiar: restringir estrictamente en horizontal o vertical
      const dx = Math.abs(x - basePoint.x);
      const dy = Math.abs(y - basePoint.y);
      if (dx >= dy) {
        y = basePoint.y;
        if (isCtrlOrthoMoveOrCopy) {
          guideAxis = { x0: basePoint.x, y0: basePoint.y, ux: 1, uy: 0 };
        }
      } else {
        x = basePoint.x;
        if (isCtrlOrthoMoveOrCopy) {
          guideAxis = { x0: basePoint.x, y0: basePoint.y, ux: 0, uy: 1 };
        }
      }
    }
  }

  return {
    x: roundCoord(x),
    y: roundCoord(y),
    snapType,
    guideAxis,
    matchedMidpoint,
    approachingMidPair
  };
}

