// =========================================================================
// CALCULADOR DE DISTANCIA DE CABLE EN PLANO (GRAFO DE CONECTIVIDAD + PANEL)
// =========================================================================
const cableCalcState = {
  activeTab: 'single', // 'single' | 'all'
  activeCircuitKey: '',
  activeFullWiringIds: new Set(),
  wiringIds: new Set(),
  boardRefIds: new Set(),
  nodeEntityIds: new Set(),
  circuitLabels: [],
  segmentsExpanded: false,
  pickingBoard: false, // false | 'general' | 'circuit'
  boardLocation: null, // { x, y, label } ubicación general del Tablero A (General)
  circuitBoardOverrides: new Map(), // Map<circuitKey, { x, y, label, circuitLabel? }> ubicación de TA personalizada por circuito
  circuitWiringConfigs: new Map(), // Map<circuitKey, { excludedWiringIds: string[], addedWiringIds: string[] }> tramos guardados por circuito
  boardTargetPt: null, // { x, y, anchorX, anchorY, distM, label, source }
  options: {
    includeGround: false,
    boxExtraM: 0,
    wastePct: 0,
    dropsCount: 0,
    dropHeightM: 1.8,
    boardDistM: 0
  }
};

function hasActiveCableCalcSelection() {
  return cableCalcState.wiringIds.size > 0 || cableCalcState.boardRefIds.size > 0 || cableCalcState.nodeEntityIds.size > 0;
}

function normalizeCableCalcBoardLoc(loc) {
  if (!loc || typeof loc !== 'object') return null;
  const x = Number(loc.x);
  const y = Number(loc.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  const out = {
    x: roundCoord(x),
    y: roundCoord(y),
    label: typeof loc.label === 'string' && loc.label.trim() ? loc.label.trim() : 'Tablero TA'
  };
  if (typeof loc.circuitLabel === 'string' && loc.circuitLabel.trim()) {
    out.circuitLabel = loc.circuitLabel.trim();
  }
  return out;
}

function normalizeCableCalcWiringConfig(cfg) {
  if (!cfg || typeof cfg !== 'object') return null;
  const excludedWiringIds = Array.isArray(cfg.excludedWiringIds)
    ? Array.from(new Set(cfg.excludedWiringIds.filter(id => typeof id === 'string' && id.trim()))).sort()
    : [];
  const addedWiringIds = Array.isArray(cfg.addedWiringIds)
    ? Array.from(new Set(cfg.addedWiringIds.filter(id => typeof id === 'string' && id.trim()))).sort()
    : [];
  if (excludedWiringIds.length === 0 && addedWiringIds.length === 0) return null;
  return { excludedWiringIds, addedWiringIds };
}

function serializeCableCalcBoardData() {
  const boardLocation = normalizeCableCalcBoardLoc(cableCalcState.boardLocation);
  const circuitBoardOverrides = {};
  if (cableCalcState.circuitBoardOverrides instanceof Map) {
    const entries = Array.from(cableCalcState.circuitBoardOverrides.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [k, v] of entries) {
      if (!k || typeof k !== 'string') continue;
      const norm = normalizeCableCalcBoardLoc(v);
      if (norm) circuitBoardOverrides[k] = norm;
    }
  }
  const circuitWiringConfigs = {};
  if (cableCalcState.circuitWiringConfigs instanceof Map) {
    const entries = Array.from(cableCalcState.circuitWiringConfigs.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    for (const [k, v] of entries) {
      if (!k || typeof k !== 'string') continue;
      const norm = normalizeCableCalcWiringConfig(v);
      if (norm) circuitWiringConfigs[k] = norm;
    }
  }
  return { boardLocation, circuitBoardOverrides, circuitWiringConfigs };
}

function saveCableCalcBoardDataToStorage() {
  try {
    localStorage.setItem(STORAGE_KEY_CABLE_CALC_BOARDS, JSON.stringify(serializeCableCalcBoardData()));
  } catch (e) { }
  if (typeof updateDocNameUI === 'function') updateDocNameUI();
  if (typeof PLEStorage !== 'undefined' && PLEStorage && typeof PLEStorage.scheduleSessionPersist === 'function') {
    PLEStorage.scheduleSessionPersist();
  }
}

function restoreCableCalcBoardData(rawData, { persist = false } = {}) {
  const src = (rawData && typeof rawData === 'object') ? rawData : {};
  cableCalcState.boardLocation = normalizeCableCalcBoardLoc(src.boardLocation);
  cableCalcState.circuitBoardOverrides = new Map();
  if (src.circuitBoardOverrides && typeof src.circuitBoardOverrides === 'object') {
    for (const [k, v] of Object.entries(src.circuitBoardOverrides)) {
      if (!k) continue;
      const norm = normalizeCableCalcBoardLoc(v);
      if (norm) cableCalcState.circuitBoardOverrides.set(k, norm);
    }
  }
  cableCalcState.circuitWiringConfigs = new Map();
  if (src.circuitWiringConfigs && typeof src.circuitWiringConfigs === 'object') {
    for (const [k, v] of Object.entries(src.circuitWiringConfigs)) {
      if (!k) continue;
      const norm = normalizeCableCalcWiringConfig(v);
      if (norm) cableCalcState.circuitWiringConfigs.set(k, norm);
    }
  }
  cableCalcState.activeCircuitKey = '';
  cableCalcState.activeFullWiringIds = new Set();
  cableCalcState.boardTargetPt = null;
  cableCalcState.pickingBoard = false;
  if (hasActiveCableCalcSelection()) {
    refreshBoardRouteForActiveComponent();
  }
  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY_CABLE_CALC_BOARDS, JSON.stringify(serializeCableCalcBoardData()));
    } catch (e) { }
  }
}

function computePolylinePointsLength(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return 0;
  let total = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    total += Math.hypot(p2.x - p1.x, p2.y - p1.y);
  }
  return total;
}

function getPolylinePointsMidpoint(pts) {
  if (!Array.isArray(pts) || pts.length < 2) return null;
  const total = computePolylinePointsLength(pts);
  if (total <= 1e-6) return { x: pts[0].x, y: pts[0].y };
  const half = total * 0.5;
  let acc = 0;
  for (let i = 0; i < pts.length - 1; i++) {
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const seg = Math.hypot(p2.x - p1.x, p2.y - p1.y);
    if (acc + seg >= half && seg > 1e-9) {
      const t = (half - acc) / seg;
      return { x: p1.x + (p2.x - p1.x) * t, y: p1.y + (p2.y - p1.y) * t };
    }
    acc += seg;
  }
  const last = pts[pts.length - 1];
  return { x: last.x, y: last.y };
}

function getWiringCenterToCenterPoints(ent, targetA = null, targetB = null) {
  if (!ent || ent.type !== 'wiring' || !Array.isArray(ent.points) || ent.points.length < 2) return [];
  const pts = ent.points.map(p => ({ x: p.x, y: p.y }));
  if (targetA && Number.isFinite(targetA.cx) && Number.isFinite(targetA.cy)) {
    if (Math.hypot(pts[0].x - targetA.cx, pts[0].y - targetA.cy) > 1e-5) {
      pts.unshift({ x: targetA.cx, y: targetA.cy });
    }
  }
  if (targetB && Number.isFinite(targetB.cx) && Number.isFinite(targetB.cy)) {
    const last = pts[pts.length - 1];
    if (Math.hypot(last.x - targetB.cx, last.y - targetB.cy) > 1e-5) {
      pts.push({ x: targetB.cx, y: targetB.cy });
    }
  }
  return pts;
}

function computeWiringPolylineLength(ent, targetA = null, targetB = null) {
  if (!ent || ent.type !== 'wiring' || !Array.isArray(ent.points) || ent.points.length < 2) return 0;
  return computePolylinePointsLength(getWiringCenterToCenterPoints(ent, targetA, targetB));
}

function getWiringMidpoint(ent, targetA = null, targetB = null) {
  if (!ent || !Array.isArray(ent.points) || ent.points.length < 2) return null;
  return getPolylinePointsMidpoint(getWiringCenterToCenterPoints(ent, targetA, targetB));
}

function pointToWiringTargetDistance(px, py, target) {
  if (!target) return Infinity;
  const dx = Math.max(target.minX - px, 0, px - target.maxX);
  const dy = Math.max(target.minY - py, 0, py - target.maxY);
  const boxDist = Math.hypot(dx, dy);
  if (boxDist > 0.35) return boxDist;
  let best = boxDist;
  if (Array.isArray(target.segs) && target.segs.length > 0) {
    let minSeg = Infinity;
    for (const s of target.segs) {
      const d = pointToSegmentDist(px, py, s.x1, s.y1, s.x2, s.y2);
      if (d < minSeg) minSeg = d;
    }
    if (minSeg < best) best = minSeg;
  }
  if (Array.isArray(target.circles) && target.circles.length > 0) {
    for (const c of target.circles) {
      const d = Math.abs(Math.hypot(px - c.cx, py - c.cy) - c.r);
      if (d < best) best = d;
    }
  }
  return best;
}

function getEntityReadableName(ent) {
  if (!ent) return 'Elemento';
  if (ent.type === 'blockRef') {
    const blk = findBlockDefById(ent.blockId);
    return (blk && blk.name) ? blk.name : 'Bloque';
  }
  if (ent.type === 'circle') return 'Luminaria / Círculo';
  if (ent.type === 'ellipse') return 'Elipse';
  return ent.type || 'Elemento';
}

function buildPlanoWiringGraph() {
  const targets = [];
  const targetById = new Map();
  for (const ent of state.entities) {
    if (!ent || !isEntityVisible(ent)) continue;
    if (ent.type === 'blockRef' || ent.type === 'circle') {
      const t = getEntityWiringTarget(ent);
      if (t) {
        t.ent = ent;
        targets.push(t);
        targetById.set(ent.id, t);
      }
    }
  }

  const gapTol = Math.max(0.18, (typeof getWiringGap === 'function' ? getWiringGap() : 0.001) + 0.12);
  const matchPointToNodeKey = (pt, explicitId, freeJunctions) => {
    if (explicitId && targetById.has(explicitId)) {
      return { key: `ent:${explicitId}`, entityId: explicitId };
    }
    let bestTarget = null;
    let bestDist = gapTol;
    for (const t of targets) {
      const d = pointToWiringTargetDistance(pt.x, pt.y, t);
      if (d <= bestDist) {
        bestDist = d;
        bestTarget = t;
      }
    }
    if (bestTarget) {
      return { key: `ent:${bestTarget.entityId}`, entityId: bestTarget.entityId };
    }
    for (let i = 0; i < freeJunctions.length; i++) {
      if (Math.hypot(pt.x - freeJunctions[i].x, pt.y - freeJunctions[i].y) <= 0.12) {
        return { key: `junc:${i}`, entityId: null };
      }
    }
    const idx = freeJunctions.length;
    freeJunctions.push({ x: pt.x, y: pt.y });
    return { key: `junc:${idx}`, entityId: null };
  };

  const wiringEdges = new Map(); // wiringId -> edge info
  const nodeToWirings = new Map(); // nodeKey -> Set(wiringId)
  const freeJunctions = [];

  const linkNode = (nodeKey, wiringId) => {
    if (!nodeToWirings.has(nodeKey)) nodeToWirings.set(nodeKey, new Set());
    nodeToWirings.get(nodeKey).add(wiringId);
  };

  for (const ent of state.entities) {
    if (!ent || ent.type !== 'wiring' || !isEntityVisible(ent)) continue;
    if (!Array.isArray(ent.points) || ent.points.length < 2) continue;
    const isBoardRef = Boolean(ent.arrowTriangle && ent.arrowTriangle.length === 3);
    const pStart = ent.points[0];
    const pEnd = ent.points[ent.points.length - 1];
    const nA = matchPointToNodeKey(pStart, ent.fromEntityId || null, freeJunctions);
    const nB = isBoardRef ? null : matchPointToNodeKey(pEnd, ent.toEntityId || null, freeJunctions);

    let boardLabel = '';
    if (isBoardRef) {
      const linkedText = typeof findLinkedBoardTextForWiring === 'function' ? findLinkedBoardTextForWiring(ent) : null;
      if (linkedText && linkedText.text) boardLabel = String(linkedText.text).trim();
    }

    const targetA = nA.entityId ? targetById.get(nA.entityId) : null;
    const targetB = (nB && nB.entityId) ? targetById.get(nB.entityId) : null;
    const centerPoints = isBoardRef
      ? ent.points.map(p => ({ x: p.x, y: p.y }))
      : getWiringCenterToCenterPoints(ent, targetA, targetB);

    const edge = {
      id: ent.id,
      ent,
      isBoardRef,
      boardLabel,
      centerPoints,
      lengthM: computePolylinePointsLength(centerPoints),
      tickCount: ent.tickCount === 3 ? 3 : 2,
      nodeAKey: nA.key,
      nodeAEntityId: nA.entityId,
      nodeBKey: nB ? nB.key : null,
      nodeBEntityId: nB ? nB.entityId : null
    };
    wiringEdges.set(ent.id, edge);
    linkNode(nA.key, ent.id);
    if (nB) linkNode(nB.key, ent.id);
  }

  return { wiringEdges, nodeToWirings, targetById };
}

function traceConnectedWiringComponent(seed, graph = null) {
  const g = graph || buildPlanoWiringGraph();
  const visitedNodes = new Set();
  const visitedWirings = new Set();
  const queueNodes = [];
  const queueWirings = [];

  if (seed && seed.wiringId && g.wiringEdges.has(seed.wiringId)) {
    queueWirings.push(seed.wiringId);
  } else if (seed && seed.entityId) {
    const nk = `ent:${seed.entityId}`;
    if (g.nodeToWirings.has(nk)) queueNodes.push(nk);
  }

  while (queueNodes.length > 0 || queueWirings.length > 0) {
    while (queueWirings.length > 0) {
      const wid = queueWirings.shift();
      if (visitedWirings.has(wid)) continue;
      visitedWirings.add(wid);
      const edge = g.wiringEdges.get(wid);
      if (!edge) continue;
      if (edge.nodeAKey && !visitedNodes.has(edge.nodeAKey)) queueNodes.push(edge.nodeAKey);
      if (edge.nodeBKey && !visitedNodes.has(edge.nodeBKey)) queueNodes.push(edge.nodeBKey);
    }
    while (queueNodes.length > 0) {
      const nk = queueNodes.shift();
      if (visitedNodes.has(nk)) continue;
      visitedNodes.add(nk);
      const adj = g.nodeToWirings.get(nk);
      if (!adj) continue;
      for (const wid of adj) {
        if (!visitedWirings.has(wid)) queueWirings.push(wid);
      }
    }
  }

  const wiringIds = new Set();
  const boardRefIds = new Set();
  const nodeEntityIds = new Set();
  const circuitLabels = [];
  for (const wid of visitedWirings) {
    const edge = g.wiringEdges.get(wid);
    if (!edge) continue;
    if (edge.isBoardRef) {
      boardRefIds.add(wid);
      if (edge.boardLabel && !circuitLabels.includes(edge.boardLabel)) {
        circuitLabels.push(edge.boardLabel);
      }
    } else {
      wiringIds.add(wid);
    }
    if (edge.nodeAEntityId) nodeEntityIds.add(edge.nodeAEntityId);
    if (edge.nodeBEntityId) nodeEntityIds.add(edge.nodeBEntityId);
  }
  return { wiringIds, boardRefIds, nodeEntityIds, circuitLabels };
}

function getAllPlanoWiringCircuits() {
  const g = buildPlanoWiringGraph();
  const seen = new Set();
  const components = [];
  for (const wid of g.wiringEdges.keys()) {
    if (seen.has(wid)) continue;
    const comp = traceConnectedWiringComponent({ wiringId: wid }, g);
    comp.wiringIds.forEach(id => seen.add(id));
    comp.boardRefIds.forEach(id => seen.add(id));
    if (comp.wiringIds.size === 0 && comp.boardRefIds.size === 0) continue;
    components.push(comp);
  }
  components.sort((a, b) => {
    const la = a.circuitLabels[0] || '';
    const lb = b.circuitLabels[0] || '';
    if (la && !lb) return -1;
    if (!la && lb) return 1;
    return la.localeCompare(lb, 'es', { numeric: true });
  });
  return components.map((comp, idx) => {
    const configured = applySavedWiringConfigToComponent(comp, g);
    return {
      ...configured,
      displayName: configured.circuitLabels.length > 0 ? configured.circuitLabels.join(', ') : `Conjunto ${idx + 1}`
    };
  });
}

function syncCableCalcNodesFromWiringSet() {
  const g = buildPlanoWiringGraph();
  const validW = new Set();
  const nodes = new Set();
  const bRefs = new Set();
  const labels = [];

  for (const wid of cableCalcState.wiringIds) {
    const edge = g.wiringEdges.get(wid);
    if (!edge || edge.isBoardRef) continue;
    validW.add(wid);
    if (edge.nodeAEntityId) nodes.add(edge.nodeAEntityId);
    if (edge.nodeBEntityId) nodes.add(edge.nodeBEntityId);
  }
  // Mantener referencias TA activas (fundamental para circuitos dedicados de 1 sola salida sin tramos)
  for (const bid of cableCalcState.boardRefIds) {
    const edge = g.wiringEdges.get(bid);
    if (!edge || !edge.isBoardRef) continue;
    bRefs.add(bid);
    if (edge.nodeAEntityId) nodes.add(edge.nodeAEntityId);
    if (edge.boardLabel && !labels.includes(edge.boardLabel)) labels.push(edge.boardLabel);
  }
  // Si es una salida individual suelta sin tramos ni ref. TA, conservar su nodo mientras exista
  if (validW.size === 0 && bRefs.size === 0) {
    for (const nid of cableCalcState.nodeEntityIds) {
      if (g.targetById.has(nid)) nodes.add(nid);
    }
  }
  for (const edge of g.wiringEdges.values()) {
    if (!edge.isBoardRef) continue;
    if (edge.nodeAEntityId && nodes.has(edge.nodeAEntityId)) {
      bRefs.add(edge.id);
      if (edge.boardLabel && !labels.includes(edge.boardLabel)) labels.push(edge.boardLabel);
    }
  }
  cableCalcState.wiringIds = validW;
  cableCalcState.nodeEntityIds = nodes;
  cableCalcState.boardRefIds = bRefs;
  cableCalcState.circuitLabels = labels;
}

function computeBoardAnchorPointForComponent(comp, boardPt = null, graph = null) {
  const g = graph || buildPlanoWiringGraph();
  // 1) Prioridad: el OBJETO desde donde sale la referencia a TA (su centro real, NO la punta de la flecha)
  if (comp && comp.boardRefIds && comp.boardRefIds.size > 0) {
    let bestAnchor = null;
    let bestDist = Infinity;
    for (const bid of comp.boardRefIds) {
      const edge = g.wiringEdges.get(bid);
      if (!edge) continue;
      let pt = null;
      if (edge.nodeAEntityId && g.targetById.has(edge.nodeAEntityId)) {
        const t = g.targetById.get(edge.nodeAEntityId);
        pt = { x: t.cx, y: t.cy };
      } else if (edge.ent && edge.ent.points && edge.ent.points.length >= 1) {
        // points[0] es el extremo pegado al objeto (NO el último que es la punta de la flecha)
        pt = { x: edge.ent.points[0].x, y: edge.ent.points[0].y };
      }
      if (!pt) continue;
      if (!boardPt) return pt;
      const d = Math.abs(boardPt.x - pt.x) + Math.abs(boardPt.y - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestAnchor = pt;
      }
    }
    if (bestAnchor) return bestAnchor;
  }
  // 2) Si el circuito no tiene referencia a TA, usar el objeto/salida más cercano al tablero
  if (comp && comp.nodeEntityIds && comp.nodeEntityIds.size > 0) {
    let bestAnchor = null;
    let bestDist = Infinity;
    for (const nid of comp.nodeEntityIds) {
      const t = g.targetById.get(nid);
      if (!t) continue;
      const pt = { x: t.cx, y: t.cy };
      if (!boardPt) return pt;
      const d = Math.abs(boardPt.x - pt.x) + Math.abs(boardPt.y - pt.y);
      if (d < bestDist) {
        bestDist = d;
        bestAnchor = pt;
      }
    }
    if (bestAnchor) return bestAnchor;
  }
  // 3) Respaldo final: extremo de tramo de cableado más cercano al tablero
  if (comp && comp.wiringIds && comp.wiringIds.size > 0) {
    let bestAnchor = null;
    let bestDist = Infinity;
    for (const wid of comp.wiringIds) {
      const edge = g.wiringEdges.get(wid);
      if (!edge || !edge.ent || !edge.ent.points) continue;
      for (const p of [edge.ent.points[0], edge.ent.points[edge.ent.points.length - 1]]) {
        const pt = { x: p.x, y: p.y };
        if (!boardPt) return pt;
        const d = Math.abs(boardPt.x - pt.x) + Math.abs(boardPt.y - pt.y);
        if (d < bestDist) {
          bestDist = d;
          bestAnchor = pt;
        }
      }
    }
    if (bestAnchor) return bestAnchor;
  }
  return null;
}

function computeBoardDistanceForComponent(comp, boardLoc, graph = null) {
  if (!boardLoc || !comp) return null;
  const anchor = computeBoardAnchorPointForComponent(comp, boardLoc, graph);
  if (!anchor) return null;
  const distM = Math.round((Math.abs(boardLoc.x - anchor.x) + Math.abs(boardLoc.y - anchor.y)) * 100) / 100;
  return {
    x: boardLoc.x,
    y: boardLoc.y,
    anchorX: anchor.x,
    anchorY: anchor.y,
    distM,
    label: boardLoc.label || 'Tablero TA'
  };
}

function getCableCalcLegacyComponentKey(comp) {
  if (!comp) return '';
  const fullW = (comp === cableCalcState && cableCalcState.activeFullWiringIds && cableCalcState.activeFullWiringIds.size > 0)
    ? cableCalcState.activeFullWiringIds
    : (comp.fullWiringIds || comp.wiringIds || []);
  const wIds = Array.from(fullW).sort();
  const bIds = Array.from(comp.boardRefIds || []).sort();
  if (wIds.length > 0 || bIds.length > 0) {
    return `c:${[...wIds, ...bIds].join(',')}`;
  }
  const nIds = Array.from(comp.nodeEntityIds || []).sort();
  if (nIds.length > 0) {
    return `n:${nIds.join(',')}`;
  }
  return '';
}

function getAllCandidateKeysForComponent(comp) {
  const keys = new Set();
  if (!comp) return [];
  const k1 = getCableCalcComponentKey(comp);
  if (k1) keys.add(k1);
  const k2 = getCableCalcLegacyComponentKey(comp);
  if (k2) keys.add(k2);
  // También incluir clave legacy basada en el subconjunto actual wiringIds (por si se guardó antes de estabilizar claves)
  const curW = Array.from(comp.wiringIds || []).sort();
  const curB = Array.from(comp.boardRefIds || []).sort();
  if (curW.length > 0 || curB.length > 0) {
    keys.add(`c:${[...curW, ...curB].join(',')}`);
  }
  if (curB.length > 0) {
    keys.add(`ref:${curB.join(',')}`);
  }
  return Array.from(keys);
}

function deleteCircuitBoardOverrideForComponent(comp) {
  if (!(cableCalcState.circuitBoardOverrides instanceof Map)) return false;
  let removed = false;
  for (const k of getAllCandidateKeysForComponent(comp)) {
    if (cableCalcState.circuitBoardOverrides.delete(k)) removed = true;
  }
  return removed;
}

function getCableCalcComponentKey(comp) {
  if (!comp) return '';
  if (comp === cableCalcState && cableCalcState.activeCircuitKey) {
    return cableCalcState.activeCircuitKey;
  }
  if (typeof comp.circuitKey === 'string' && comp.circuitKey) {
    return comp.circuitKey;
  }
  const bIds = Array.from(comp.boardRefIds || []).sort();
  if (bIds.length > 0) {
    return `ref:${bIds.join(',')}`;
  }
  const wIds = Array.from(comp.fullWiringIds || comp.wiringIds || []).sort();
  if (wIds.length > 0) {
    return `grp:${wIds.join(',')}`;
  }
  const nIds = Array.from(comp.nodeEntityIds || []).sort();
  if (nIds.length > 0) {
    return `node:${nIds.join(',')}`;
  }
  return '';
}

function applySavedWiringConfigToComponent(rawComp, graph = null) {
  if (!rawComp) return rawComp;
  const g = graph || buildPlanoWiringGraph();
  const fullWiringIds = new Set(rawComp.fullWiringIds || rawComp.wiringIds || []);
  const circuitKey = getCableCalcComponentKey({ ...rawComp, fullWiringIds });
  const legacyKey = getCableCalcLegacyComponentKey({ ...rawComp, fullWiringIds });
  const cfg = (cableCalcState.circuitWiringConfigs && (
    cableCalcState.circuitWiringConfigs.get(circuitKey) ||
    (legacyKey ? cableCalcState.circuitWiringConfigs.get(legacyKey) : null)
  )) || null;

  const effWiringIds = new Set(fullWiringIds);
  let hasCustomWiring = false;
  if (cfg) {
    if (Array.isArray(cfg.excludedWiringIds)) {
      for (const exId of cfg.excludedWiringIds) {
        if (effWiringIds.delete(exId)) hasCustomWiring = true;
      }
    }
    if (Array.isArray(cfg.addedWiringIds)) {
      for (const addId of cfg.addedWiringIds) {
        const edge = g.wiringEdges.get(addId);
        if (edge && !edge.isBoardRef && !effWiringIds.has(addId)) {
          effWiringIds.add(addId);
          hasCustomWiring = true;
        }
      }
    }
  }

  const effNodes = new Set();
  for (const wid of effWiringIds) {
    const edge = g.wiringEdges.get(wid);
    if (!edge || edge.isBoardRef) continue;
    if (edge.nodeAEntityId) effNodes.add(edge.nodeAEntityId);
    if (edge.nodeBEntityId) effNodes.add(edge.nodeBEntityId);
  }
  for (const bid of (rawComp.boardRefIds || [])) {
    const edge = g.wiringEdges.get(bid);
    if (edge && edge.nodeAEntityId) effNodes.add(edge.nodeAEntityId);
  }
  if (effNodes.size === 0 && rawComp.nodeEntityIds) {
    for (const nid of rawComp.nodeEntityIds) {
      if (g.targetById.has(nid)) effNodes.add(nid);
    }
  }

  return {
    ...rawComp,
    circuitKey,
    fullWiringIds,
    wiringIds: effWiringIds,
    nodeEntityIds: effNodes,
    hasCustomWiring
  };
}

function selectCableCalcComponent(rawComp, graph = null) {
  if (!rawComp) return null;
  const g = graph || buildPlanoWiringGraph();
  const configured = applySavedWiringConfigToComponent(rawComp, g);
  cableCalcState.activeCircuitKey = configured.circuitKey || '';
  cableCalcState.activeFullWiringIds = new Set(configured.fullWiringIds || []);
  cableCalcState.wiringIds = new Set(configured.wiringIds || []);
  cableCalcState.boardRefIds = new Set(configured.boardRefIds || []);
  cableCalcState.nodeEntityIds = new Set(configured.nodeEntityIds || []);
  cableCalcState.circuitLabels = Array.isArray(configured.circuitLabels) ? [...configured.circuitLabels] : [];
  refreshBoardRouteForActiveComponent(g);
  return configured;
}

function persistActiveCircuitWiringConfig() {
  const key = getCableCalcComponentKey(cableCalcState);
  if (!key || !(cableCalcState.circuitWiringConfigs instanceof Map)) return;
  const fullSet = cableCalcState.activeFullWiringIds instanceof Set ? cableCalcState.activeFullWiringIds : new Set();
  const curSet = cableCalcState.wiringIds instanceof Set ? cableCalcState.wiringIds : new Set();
  const excludedWiringIds = Array.from(fullSet).filter(id => !curSet.has(id)).sort();
  const addedWiringIds = Array.from(curSet).filter(id => !fullSet.has(id)).sort();
  if (excludedWiringIds.length === 0 && addedWiringIds.length === 0) {
    cableCalcState.circuitWiringConfigs.delete(key);
  } else {
    cableCalcState.circuitWiringConfigs.set(key, { excludedWiringIds, addedWiringIds });
  }
  saveCableCalcBoardDataToStorage();
}

function restoreActiveCircuitSegments() {
  if (cableCalcState.circuitWiringConfigs instanceof Map) {
    for (const k of getAllCandidateKeysForComponent(cableCalcState)) {
      cableCalcState.circuitWiringConfigs.delete(k);
    }
  }
  if (cableCalcState.activeFullWiringIds && cableCalcState.activeFullWiringIds.size > 0) {
    cableCalcState.wiringIds = new Set(cableCalcState.activeFullWiringIds);
    syncCableCalcNodesFromWiringSet();
  }
  refreshBoardRouteForActiveComponent();
  saveCableCalcBoardDataToStorage();
  renderCableCalcPanel();
  showToast('Tramos originales del circuito restaurados', 'sync');
}

function getCableCalcComponentBoardCode(comp) {
  if (!comp || !Array.isArray(comp.circuitLabels) || comp.circuitLabels.length === 0) return '';
  for (const lbl of comp.circuitLabels) {
    const parsed = parseCircuitBoardRefLabel(lbl);
    if (parsed && parsed.boardCode) return parsed.boardCode.toUpperCase();
  }
  return '';
}

function getEffectiveBoardLocationForComponent(comp) {
  const key = getCableCalcComponentKey(comp);
  if (cableCalcState.circuitBoardOverrides instanceof Map) {
    for (const ck of getAllCandidateKeysForComponent(comp)) {
      if (cableCalcState.circuitBoardOverrides.has(ck)) {
        return {
          location: cableCalcState.circuitBoardOverrides.get(ck),
          source: 'circuit',
          key: ck
        };
      }
    }
  }
  const boardCode = getCableCalcComponentBoardCode(comp);
  // Tablero A (General) aplica a todos los circuitos de TA y a conjuntos sin referencia asignada
  if (cableCalcState.boardLocation && (!boardCode || boardCode === 'TA')) {
    return {
      location: cableCalcState.boardLocation,
      source: 'general',
      key
    };
  }
  return { location: null, source: null, key };
}

function refreshBoardRouteForActiveComponent(graph = null) {
  const inpBoard = document.getElementById('inpCableBoardDist');
  if (!hasActiveCableCalcSelection()) {
    cableCalcState.boardTargetPt = null;
    return null;
  }
  const eff = getEffectiveBoardLocationForComponent(cableCalcState);
  if (!eff.location) {
    cableCalcState.boardTargetPt = null;
    cableCalcState.options.boardDistM = 0;
    if (inpBoard) inpBoard.value = '0';
    return null;
  }
  const route = computeBoardDistanceForComponent(cableCalcState, eff.location, graph);
  if (route) {
    route.source = eff.source;
    cableCalcState.boardTargetPt = route;
    cableCalcState.options.boardDistM = route.distM;
    if (inpBoard) inpBoard.value = String(route.distM);
  } else {
    cableCalcState.boardTargetPt = null;
  }
  return route;
}

function computeCableCalcResultForComponent(comp, opts = cableCalcState.options, graph = null) {
  const g = graph || buildPlanoWiringGraph();
  const includeGround = Boolean(opts.includeGround);
  const boxExtraM = Math.max(0, Number(opts.boxExtraM) || 0);
  const wastePct = Math.max(0, Number(opts.wastePct) || 0);
  const dropsCount = Math.max(0, Math.round(Number(opts.dropsCount) || 0));
  const dropHeightM = Math.max(0, Number(opts.dropHeightM) || 0);
  const boardDistM = Math.max(0, Number(opts.boardDistM) || 0);

  let horizontalConduitM = 0;
  let conduit2M = 0;
  let conduit3M = 0;
  let baseConductorsM = 0;
  const segments = [];

  for (const wid of comp.wiringIds) {
    const edge = g.wiringEdges.get(wid);
    if (!edge || edge.isBoardRef) continue;
    const len = edge.lengthM;
    const wires = edge.tickCount;
    const effWires = wires + (includeGround ? 1 : 0);
    horizontalConduitM += len;
    if (wires === 3) conduit3M += len;
    else conduit2M += len;
    baseConductorsM += len * effWires;
    segments.push({
      id: wid,
      lengthM: len,
      tickCount: wires,
      effWires,
      cableM: len * effWires,
      ent: edge.ent
    });
  }

  const nodeCount = comp.nodeEntityIds ? comp.nodeEntityIds.size : 0;

  let boardRefTicks = 2;
  if (comp.boardRefIds && comp.boardRefIds.size > 0) {
    const firstRefId = Array.from(comp.boardRefIds)[0];
    const refEdge = g.wiringEdges.get(firstRefId);
    if (refEdge) boardRefTicks = refEdge.tickCount;
  }
  const boardWires = boardRefTicks + (includeGround ? 1 : 0);
  const dominantWires = segments.length > 0
    ? ((conduit3M > conduit2M ? 3 : 2) + (includeGround ? 1 : 0))
    : boardWires;

  const dropsConduitM = dropsCount * dropHeightM;
  const dropsCableM = dropsConduitM * dominantWires;
  const boardCableM = boardDistM * boardWires;
  const boxExtraCableM = nodeCount * boxExtraM * dominantWires;

  const rawConduitM = horizontalConduitM + dropsConduitM + boardDistM;
  const rawCableM = baseConductorsM + dropsCableM + boardCableM + boxExtraCableM;

  const wasteFactor = 1 + wastePct / 100;
  const totalConduitM = rawConduitM * wasteFactor;
  const totalCableM = rawCableM * wasteFactor;

  return {
    segmentCount: segments.length,
    nodeCount,
    segments,
    circuitLabel: (comp.circuitLabels && comp.circuitLabels.length > 0) ? comp.circuitLabels.join(', ') : '',
    horizontalConduitM,
    conduit2M,
    conduit3M,
    dropsConduitM,
    boardDistM,
    boardWires,
    boxExtraCableM,
    rawConduitM,
    rawCableM,
    totalConduitM,
    totalCableM,
    wastePct,
    includeGround
  };
}

function findWiringEntityAtPoint(wx, wy) {
  const tol = Math.max(0.08, 12 / Math.max(0.5, state.pixelsPerMeter || 70));
  let best = null;
  let bestDist = tol;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!ent || ent.type !== 'wiring' || !isEntityVisible(ent) || !Array.isArray(ent.points)) continue;
    for (let j = 0; j < ent.points.length - 1; j++) {
      const d = pointToSegmentDist(wx, wy, ent.points[j].x, ent.points[j].y, ent.points[j + 1].x, ent.points[j + 1].y);
      if (d <= bestDist) {
        bestDist = d;
        best = ent;
      }
    }
  }
  return best;
}

function setCableCalcBoardPoint(wx, wy) {
  const target = findWiringTargetAt(wx, wy);
  const bx = target ? target.cx : roundCoord(wx);
  const by = target ? target.cy : roundCoord(wy);
  const boardLabel = target ? getEntityReadableName(state.entities.find(e => e.id === target.entityId)) : 'Tablero TA';
  const loc = { x: bx, y: by, label: boardLabel };

  const mode = cableCalcState.pickingBoard === 'general'
    ? 'general'
    : (hasActiveCableCalcSelection() ? 'circuit' : 'general');
  cableCalcState.pickingBoard = false;

  if (mode === 'circuit' && hasActiveCableCalcSelection()) {
    deleteCircuitBoardOverrideForComponent(cableCalcState);
    const key = getCableCalcComponentKey(cableCalcState);
    const primaryLbl = (cableCalcState.circuitLabels && cableCalcState.circuitLabels[0]) ? String(cableCalcState.circuitLabels[0]).trim() : '';
    const circuitLoc = primaryLbl ? { ...loc, circuitLabel: primaryLbl } : loc;
    if (key) {
      cableCalcState.circuitBoardOverrides.set(key, circuitLoc);
    }
    const route = refreshBoardRouteForActiveComponent();
    saveCableCalcBoardDataToStorage();
    renderCableCalcPanel();
    const cLbl = primaryLbl ? ` (${primaryLbl})` : '';
    if (route) {
      showToast(`TA personalizado fijado para este circuito${cLbl} · Tramo al objeto: ${route.distM.toFixed(2)} m`, 'calculate');
    } else {
      showToast(`TA personalizado fijado para este circuito${cLbl}`, 'my_location');
    }
    return true;
  }

  // Modo General: Tablero A (General) para todos los circuitos de TA (sin borrar los TA individuales ya personalizados)
  cableCalcState.boardLocation = loc;
  if (hasActiveCableCalcSelection()) {
    refreshBoardRouteForActiveComponent();
  }
  saveCableCalcBoardDataToStorage();
  renderCableCalcPanel();
  showToast('Tablero A (General) fijado para todos los circuitos de TA', 'bolt');
  return true;
}

function handleCableCalcCanvasClick(wx, wy, isAdditive = false) {
  if (state.workspaceMode !== 'plano') return false;
  if (cableCalcState.pickingBoard) {
    return setCableCalcBoardPoint(wx, wy);
  }

  const wHit = findWiringEntityAtPoint(wx, wy);
  const tHit = !wHit ? findWiringTargetAt(wx, wy) : null;

  if (!wHit && !tHit) {
    showToast('Haz clic sobre una luz, salida, referencia TA o tramo de cableado para medir', 'calculate');
    return false;
  }

  if (isAdditive && wHit && !(wHit.arrowTriangle && wHit.arrowTriangle.length === 3)) {
    if (cableCalcState.wiringIds.has(wHit.id)) {
      cableCalcState.wiringIds.delete(wHit.id);
    } else {
      cableCalcState.wiringIds.add(wHit.id);
    }
    syncCableCalcNodesFromWiringSet();
    persistActiveCircuitWiringConfig();
    refreshBoardRouteForActiveComponent();
    cableCalcState.activeTab = 'single';
    renderCableCalcPanel();
    return true;
  }

  const g = buildPlanoWiringGraph();
  const comp = wHit
    ? traceConnectedWiringComponent({ wiringId: wHit.id }, g)
    : traceConnectedWiringComponent({ entityId: tHit.entityId }, g);

  const hasWiredOrRef = comp.wiringIds.size > 0 || comp.boardRefIds.size > 0;

  if (!hasWiredOrRef) {
    // Si ya se marcó la posición del Tablero TA, permitir calcular un circuito dedicado de 1 sola salida suelta
    if (tHit && cableCalcState.boardLocation) {
      selectCableCalcComponent({
        wiringIds: new Set(),
        boardRefIds: new Set(),
        nodeEntityIds: new Set([tHit.entityId]),
        circuitLabels: []
      }, g);
      cableCalcState.activeTab = 'single';
      renderCableCalcPanel();
      const resSingle = computeCableCalcResultForComponent(cableCalcState, cableCalcState.options, g);
      showToast(`Salida individual medida desde TA: ${resSingle.totalConduitM.toFixed(2)} m recorrido · ${resSingle.totalCableM.toFixed(2)} m cable`, 'calculate');
      return true;
    }
    showToast('Ese elemento no tiene cableado ni referencia TA (marca primero el Tablero TA para medir una salida suelta)', 'warning');
    return false;
  }

  selectCableCalcComponent(comp, g);
  cableCalcState.activeTab = 'single';
  renderCableCalcPanel();

  const res = computeCableCalcResultForComponent(cableCalcState, cableCalcState.options, g);
  const effAfter = getEffectiveBoardLocationForComponent(cableCalcState);
  const lbl = res.circuitLabel ? ` (${res.circuitLabel})` : '';
  if (res.segmentCount === 0 && !effAfter.location && res.boardDistM <= 0) {
    showToast(`Circuito de 1 salida${lbl} seleccionado · Marca "Tablero A (General)" o "Marcar TA"`, 'my_location');
  } else {
    showToast(`Circuito${lbl}: ${res.totalConduitM.toFixed(2)} m recorrido · ${res.totalCableM.toFixed(2)} m cable`, 'calculate');
  }
  return true;
}

function clearCableCalcSelection() {
  cableCalcState.activeCircuitKey = '';
  cableCalcState.activeFullWiringIds.clear();
  cableCalcState.wiringIds.clear();
  cableCalcState.boardRefIds.clear();
  cableCalcState.nodeEntityIds.clear();
  cableCalcState.circuitLabels = [];
  cableCalcState.boardTargetPt = null;
  cableCalcState.pickingBoard = false;
  renderCableCalcPanel();
}

function resetCableCalcOptions() {
  cableCalcState.options = {
    includeGround: false,
    boxExtraM: 0,
    wastePct: 0,
    dropsCount: 0,
    dropHeightM: 1.8,
    boardDistM: 0
  };
  deleteCircuitBoardOverrideForComponent(cableCalcState);
  if (!hasActiveCableCalcSelection()) {
    cableCalcState.boardLocation = null;
  }
  cableCalcState.boardTargetPt = null;
  cableCalcState.pickingBoard = false;
  saveCableCalcBoardDataToStorage();
  const syncVal = (id, v, isChk = false) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (isChk) el.checked = Boolean(v);
    else el.value = String(v);
  };
  syncVal('chkCableCalcGround', false, true);
  syncVal('inpCableBoxExtra', 0);
  syncVal('inpCableWastePct', 0);
  syncVal('inpCableDropsCount', 0);
  syncVal('inpCableDropHeight', 1.8);
  syncVal('inpCableBoardDist', 0);
  renderCableCalcPanel();
}

function readCableCalcOptionsFromUI() {
  const num = (id, fb = 0) => {
    const el = document.getElementById(id);
    const v = el ? parseFloat(String(el.value).replace(',', '.')) : fb;
    return Number.isFinite(v) && v >= 0 ? v : fb;
  };
  const chk = document.getElementById('chkCableCalcGround');
  cableCalcState.options.includeGround = Boolean(chk && chk.checked);
  cableCalcState.options.boxExtraM = num('inpCableBoxExtra', 0);
  cableCalcState.options.wastePct = num('inpCableWastePct', 0);
  cableCalcState.options.dropsCount = Math.round(num('inpCableDropsCount', 0));
  cableCalcState.options.dropHeightM = num('inpCableDropHeight', 1.8);
  cableCalcState.options.boardDistM = num('inpCableBoardDist', 0);
}

function buildCableCalcPlainTextSummary() {
  if (cableCalcState.activeTab === 'all') {
    const g = buildPlanoWiringGraph();
    const circuits = getAllPlanoWiringCircuits();
    if (circuits.length === 0) return 'No hay tramos ni circuitos de cableado en el plano.';
    let sumConduit = 0;
    let sumCable = 0;
    const hasTA = Boolean(cableCalcState.boardLocation);
    const lines = [`RESUMEN DE CABLEADO — TODOS LOS CIRCUITOS (PLANO)${hasTA ? ' [Incluye tramo desde TA]' : ''}`];
    for (const c of circuits) {
      const route = hasTA ? computeBoardDistanceForComponent(c, cableCalcState.boardLocation, g) : null;
      const r = computeCableCalcResultForComponent(c, { ...cableCalcState.options, boardDistM: route ? route.distM : 0 }, g);
      sumConduit += r.totalConduitM;
      sumCable += r.totalCableM;
      const segLabel = r.segmentCount === 0 ? '1 salida (directa al TA)' : `${r.segmentCount} tramos, ${r.nodeCount} salidas`;
      lines.push(`- ${c.displayName}: ${segLabel} | Recorrido: ${r.totalConduitM.toFixed(2)} m | Cable: ${r.totalCableM.toFixed(2)} m`);
    }
    lines.push(`TOTAL PLANO -> Recorrido/Tubería: ${sumConduit.toFixed(2)} m | Cable: ${sumCable.toFixed(2)} m`);
    return lines.join('\n');
  }

  if (!hasActiveCableCalcSelection()) return '';
  const res = computeCableCalcResultForComponent(cableCalcState);
  const title = res.circuitLabel ? `CIRCUITO ${res.circuitLabel}` : (res.segmentCount === 0 ? 'SALIDA INDIVIDUAL' : 'CONJUNTO SELECCIONADO');
  const lines = [
    `CÁLCULO DE CABLE — ${title}`,
    `Elementos conectados: ${res.nodeCount} | Tramos: ${res.segmentCount}`,
    `Recorrido en planta (horizontal): ${res.horizontalConduitM.toFixed(2)} m (2 hilos: ${res.conduit2M.toFixed(2)} m | 3 hilos: ${res.conduit3M.toFixed(2)} m)`
  ];
  if (res.dropsConduitM > 0) lines.push(`Bajantes verticales: ${res.dropsConduitM.toFixed(2)} m`);
  if (res.boardDistM > 0) lines.push(`Tramo desde Tablero TA al objeto: ${res.boardDistM.toFixed(2)} m (${res.boardWires} hilos)`);
  if (res.boxExtraCableM > 0) lines.push(`Sobrante en salidas/cajas: ${res.boxExtraCableM.toFixed(2)} m de cable`);
  if (res.includeGround) lines.push(`Incluye conductor de tierra física (+1 hilo)`);
  if (res.wastePct > 0) lines.push(`Holgura / reserva aplicada: +${res.wastePct}%`);
  lines.push(`TOTAL RECORRIDO / TUBERÍA: ${res.totalConduitM.toFixed(2)} m`);
  lines.push(`TOTAL CONDUCTOR / CABLE: ${res.totalCableM.toFixed(2)} m`);
  return lines.join('\n');
}

async function copyCableCalcSummaryToClipboard() {
  const txt = buildCableCalcPlainTextSummary();
  if (!txt) {
    showToast('Selecciona primero un conjunto de luces o cableado en el plano', 'warning');
    return false;
  }
  try {
    if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      await navigator.clipboard.writeText(txt);
    } else {
      const ta = document.createElement('textarea');
      ta.value = txt;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    showToast('Resumen de cálculo de cable copiado al portapapeles', 'content_copy');
    return true;
  } catch (e) {
    showToast('No se pudo copiar al portapapeles', 'warning');
    return false;
  }
}

function placeCableCalcLabelOnPlano() {
  if (state.workspaceMode !== 'plano' || !hasActiveCableCalcSelection()) {
    showToast('Selecciona primero un conjunto o salida para etiquetarlo en el plano', 'warning');
    return false;
  }
  const res = computeCableCalcResultForComponent(cableCalcState);
  let minX = Infinity, maxX = -Infinity, maxY = -Infinity;
  const expandBox = (x, y) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  };
  for (const wid of [...cableCalcState.wiringIds, ...cableCalcState.boardRefIds]) {
    const ent = state.entities.find(e => e && e.id === wid && e.type === 'wiring' && e.points);
    if (!ent) continue;
    for (const p of ent.points) expandBox(p.x, p.y);
  }
  for (const nid of cableCalcState.nodeEntityIds) {
    const ent = state.entities.find(e => e && e.id === nid);
    const t = ent ? getEntityWiringTarget(ent) : null;
    if (t) {
      expandBox(t.minX, t.maxY);
      expandBox(t.maxX, t.maxY);
    }
  }
  if (!isFinite(minX)) return false;
  const prefix = res.circuitLabel ? `${res.circuitLabel} | ` : '';
  const labelText = `${prefix}Tub: ${res.totalConduitM.toFixed(2)} m | Cable: ${res.totalCableM.toFixed(2)} m`;
  const tx = roundCoord((minX + maxX) * 0.5);
  const ty = roundCoord(maxY + 0.28);
  state.entities.push({
    id: uid(),
    type: 'text',
    x: tx,
    y: ty,
    text: labelText,
    font: 'Arial',
    height: 0.16,
    rotation: 0,
    layer: getLayerById('TEXTOS') ? 'TEXTOS' : state.activeLayer
  });
  pushHistory();
  showToast(`Etiqueta insertada en el plano: ${labelText}`, 'text_fields');
  return true;
}

// =========================================================================
// CÁLCULO DE CAÍDA DE TENSIÓN (%) DESDE TABLA DE TABLERO (NEC TABLA 9)
// Lee dinámicamente ./datos_tecnicos/resistencias_awg.js cuando se requiere
// Fórmula monofásica: ΔV(%) = (0.2 * L * P * R_ohm_km) / (V^2 * cosθ)
// =========================================================================
const AWG_RESISTANCES_FILE_PATH = './datos_tecnicos/resistencias_awg.js';
const awgResistanceTableState = {
  loaded: false,
  loadingPromise: null,
  error: null
};

function getActiveAwgResistanceTable() {
  const root = typeof globalThis !== 'undefined' ? globalThis : window;
  const tbl = root && root.ELECCON_RESISTENCIAS_AWG;
  return (tbl && typeof tbl === 'object') ? tbl : null;
}

function countAwgTableEntries(tbl) {
  if (!tbl || typeof tbl !== 'object') return 0;
  let total = 0;
  for (const mat of ['cu', 'al']) {
    const block = tbl[mat];
    if (!block || typeof block !== 'object') continue;
    if (block.pvc && typeof block.pvc === 'object' && !Number.isFinite(block.pvc.pvc)) {
      total += Object.keys(block.pvc).length;
    } else {
      total += Object.keys(block).length;
    }
  }
  return total;
}

function loadAwgResistanceTable(forceReload = false) {
  if (!forceReload && awgResistanceTableState.loaded && getActiveAwgResistanceTable()) {
    return Promise.resolve(getActiveAwgResistanceTable());
  }
  if (!forceReload && awgResistanceTableState.loadingPromise) {
    return awgResistanceTableState.loadingPromise;
  }

  const loadScriptUrl = (url) => new Promise((resolve, reject) => {
    const prev = document.querySelectorAll('script[data-awg-resistances="1"]');
    prev.forEach(s => s.remove());
    const sc = document.createElement('script');
    sc.src = url;
    sc.async = false;
    sc.dataset.awgResistances = '1';
    sc.onload = () => resolve();
    sc.onerror = () => reject(new Error(`No se pudo leer ${AWG_RESISTANCES_FILE_PATH}. Verifica que la carpeta "datos_tecnicos/" esté junto a index.html.`));
    document.head.appendChild(sc);
  });

  awgResistanceTableState.error = null;
  const promise = (async () => {
    if (forceReload) {
      const root = typeof globalThis !== 'undefined' ? globalThis : window;
      try { delete root.ELECCON_RESISTENCIAS_AWG; } catch (_) { root.ELECCON_RESISTENCIAS_AWG = null; }
    }
    const bustUrl = `${AWG_RESISTANCES_FILE_PATH}?t=${Date.now()}`;
    try {
      await loadScriptUrl(forceReload ? bustUrl : AWG_RESISTANCES_FILE_PATH);
    } catch (errFirst) {
      if (forceReload) {
        await loadScriptUrl(AWG_RESISTANCES_FILE_PATH);
      } else {
        throw errFirst;
      }
    }
    const tbl = getActiveAwgResistanceTable();
    if (!tbl || (!tbl.cu && !tbl.al)) {
      throw new Error(`El archivo ${AWG_RESISTANCES_FILE_PATH} no define ELECCON_RESISTENCIAS_AWG válido.`);
    }
    awgResistanceTableState.loaded = true;
    awgResistanceTableState.error = null;
    return tbl;
  })().catch(err => {
    awgResistanceTableState.loaded = false;
    awgResistanceTableState.error = err && err.message ? err.message : String(err);
    throw err;
  }).finally(() => {
    if (awgResistanceTableState.loadingPromise === promise) {
      awgResistanceTableState.loadingPromise = null;
    }
  });

  awgResistanceTableState.loadingPromise = promise;
  return promise;
}

function parseCircuitBoardRefLabel(label) {
  const raw = String(label || '').trim();
  if (!raw) return null;
  const m = raw.match(/^\s*(T[A-Z0-9]+)\s*\/\s*(.+?)\s*$/i);
  if (!m) return null;
  const boardCode = m[1].toUpperCase();
  const circuit = m[2].replace(/\r?\n/g, ' ').replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim().toUpperCase();
  if (!circuit) return null;
  return { boardCode, circuit, normalized: `${boardCode}/${circuit}` };
}

function parseAwgGaugeFromBoardCell(text) {
  const raw = String(text || '').replace(/\r?\n/g, ' ').trim().toUpperCase();
  if (!raw) return '';
  // 1) Formato con '#' o 'No.' (ej. "2 # 12", "2#6 (1#8 TIERRA) - THHN", "No. 4 AWG Cu", "No. 1/0 AWG")
  const hashMatch = raw.match(/(?:#|N(?:[O°]\.?|\.)\s*)\s*([0-9]+(?:\/0)?)\b/);
  if (hashMatch) return hashMatch[1];
  // 2) Calibre directo al inicio (ej. "12", "6", "1/0", "250 kcmil", "12 AWG")
  const directMatch = raw.match(/^([0-9]+(?:\/0)?)\b/);
  if (directMatch) return directMatch[1];
  // 3) Respaldo: cualquier calibre conocido
  const anyMatch = raw.match(/\b([0-9]+(?:\/0)?)\b/);
  return anyMatch ? anyMatch[1] : '';
}

function lookupNecTable9ResistanceOhmKm(awg, { material = 'cu', conduit = 'pvc' } = {}) {
  const key = String(awg || '').trim().toUpperCase();
  if (!key) return null;
  const tbl = getActiveAwgResistanceTable();
  if (!tbl) return null;
  const mat = material === 'al' ? 'al' : 'cu';
  const cond = (conduit === 'steel' || conduit === 'al') ? conduit : 'pvc';
  const matBlock = tbl[mat];
  if (!matBlock || typeof matBlock !== 'object') return null;

  let rVal = NaN;
  // Formato tabular por fila (preferido): cu['12'] = { pvc: 6.6, steel: 6.6, al: 6.6 } o cu['12'] = 6.6
  if (Object.prototype.hasOwnProperty.call(matBlock, key)) {
    const entry = matBlock[key];
    if (typeof entry === 'number') {
      rVal = entry;
    } else if (entry && typeof entry === 'object') {
      if (typeof entry[cond] === 'number') rVal = entry[cond];
      else if (typeof entry.pvc === 'number') rVal = entry.pvc;
    }
  }
  // Respaldo: formato agrupado por canalización cu.pvc['12']
  if (!Number.isFinite(rVal) && matBlock[cond] && typeof matBlock[cond] === 'object' && typeof matBlock[cond][key] === 'number') {
    rVal = matBlock[cond][key];
  }

  if (!Number.isFinite(rVal) || rVal <= 0) return null;
  return {
    awg: key,
    material: mat,
    conduit: cond,
    rOhmKm: rVal
  };
}

function parseFirstNumberFromText(text) {
  const raw = String(text || '').replace(/,/g, '.');
  const m = raw.match(/-?\d+(?:\.\d+)?/);
  if (!m) return NaN;
  const v = parseFloat(m[0]);
  return Number.isFinite(v) ? v : NaN;
}

function findVistaBoardCircuitRowData(boardCode, circuitValue) {
  const vistaEntities = state.workspaceMode === 'vista'
    ? state.entities
    : (state.vistaScene && Array.isArray(state.vistaScene.entities) ? state.vistaScene.entities : []);

  const groupIds = new Set();
  for (const ent of vistaEntities) {
    if (ent && ent.groupId) groupIds.add(ent.groupId);
  }

  const prefBoard = String(boardCode || 'TA').toUpperCase();
  const targetCirc = String(circuitValue || '').replace(/\s*-\s*/g, '-').replace(/\s+/g, ' ').trim().toUpperCase();
  const boards = [];

  for (const gid of groupIds) {
    const info = analyzeVistaTableGroup(gid, vistaEntities);
    if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) continue;

    const groupCells = vistaEntities.filter(e => e.groupId === gid && e.type === 'text' && e.cellBox);
    const titleCell = groupCells.find(c => /TABLERO DE DISTRIBUCI/i.test(c.text || ''))
      || groupCells.slice().sort((a, b) => b.cellBox.y - a.cellBox.y)[0];
    const titleTxt = titleCell ? String(titleCell.text || '') : '';
    const codeMatch = titleTxt.match(/\(\s*(T[A-Z0-9]+)\s*\)/i);
    const foundCode = codeMatch ? codeMatch[1].toUpperCase() : 'TA';

    let cosPhi = 0.95;
    const fpTagged = groupCells.find(c => c.boardField === 'powerFactor');
    const fpLabelCell = groupCells.find(c => /FACTOR DE POTENCIA/i.test(c.text || ''));
    let fpValueCell = fpTagged || null;
    if (!fpValueCell && fpLabelCell) {
      const rightX = fpLabelCell.cellBox.x + fpLabelCell.cellBox.w;
      fpValueCell = groupCells.find(c =>
        c.id !== fpLabelCell.id &&
        Math.abs(c.cellBox.y - fpLabelCell.cellBox.y) < Math.max(0.8, fpLabelCell.cellBox.h * 0.25) &&
        Math.abs(c.cellBox.x - rightX) < Math.max(1.5, fpLabelCell.cellBox.w * 0.08)
      ) || null;
    }
    if (fpValueCell && fpValueCell.text) {
      const parsedFp = parseFirstNumberFromText(fpValueCell.text);
      if (Number.isFinite(parsedFp) && parsedFp > 0 && parsedFp <= 1.0) cosPhi = parsedFp;
    } else if (fpLabelCell && fpLabelCell.text) {
      const fpMatch = String(fpLabelCell.text).replace(/,/g, '.').match(/FACTOR DE POTENCIA\s*:?\s*(\d+(?:\.\d+)?)/i);
      if (fpMatch) {
        const parsedFp = parseFloat(fpMatch[1]);
        if (Number.isFinite(parsedFp) && parsedFp > 0 && parsedFp <= 1.0) cosPhi = parsedFp;
      }
    }
    boards.push({ gid, boardCode: foundCode, info, cosPhi });
  }

  if (boards.length === 0) {
    return { found: false, reason: 'No hay ninguna Tabla de Tablero de Distribución en la hoja de Vista.' };
  }

  const board = boards.find(b => b.boardCode === prefBoard) || boards[0];
  const row = board.info.dataRows.find(r => {
    const cText = String((r.cells && r.cells[0] && r.cells[0].text) || '')
      .replace(/\r?\n/g, ' ')
      .replace(/\s*-\s*/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .toUpperCase();
    return cText === targetCirc;
  });

  if (!row || !row.cells || row.cells.length < 11) {
    return {
      found: false,
      boardCode: board.boardCode,
      reason: `El circuito ${prefBoard}/${targetCirc} no aparece en la Tabla ${board.boardCode}.`
    };
  }

  const nCols = row.cells.length;
  const desc = String((row.cells[1] && row.cells[1].text) || '').replace(/\r?\n/g, ' ').trim();
  const powerW = parseFirstNumberFromText(row.cells[2] && row.cells[2].text);
  const voltageV = parseFirstNumberFromText(row.cells[3] && row.cells[3].text);
  const gaugeRaw = String((row.cells[4] && row.cells[4].text) || '');
  const awg = parseAwgGaugeFromBoardCell(gaugeRaw);

  const insulRaw = nCols >= 13
    ? String((row.cells[6] && row.cells[6].text) || '')
    : gaugeRaw;
  const combinedCondText = `${gaugeRaw} ${insulRaw}`.toUpperCase();
  const material = /\bAL\b|ALUMIN/.test(combinedCondText) ? 'al' : 'cu';

  const conduitCellIdx = nCols === 14 ? 10 : (nCols === 13 ? 9 : 7);
  const conduitRaw = String((row.cells[conduitCellIdx] && row.cells[conduitCellIdx].text) || '').toUpperCase();
  let conduit = 'pvc';
  if (/\b(EMT|IMC|RMC)\b|ACERO|R[IÍ]GID/.test(conduitRaw)) conduit = 'steel';
  else if (/ALUM/.test(conduitRaw)) conduit = 'al';

  const dvCell = row.cells[nCols - 1];
  const currentDvText = String((dvCell && dvCell.text) || '').trim();

  return {
    found: true,
    gid: board.gid,
    boardCode: board.boardCode,
    circuit: targetCirc,
    desc,
    powerW,
    voltageV,
    cosPhi: board.cosPhi,
    awg,
    material,
    conduit,
    dvCell,
    currentDvText
  };
}

function computeCircuitVoltageDropPct(circuitLabel, lengthM) {
  const ref = parseCircuitBoardRefLabel(circuitLabel);
  if (!ref) {
    return { ok: false, reason: 'Asigna una referencia de tablero (ej. TA/1) para vincularlo con la tabla.' };
  }
  const rowData = findVistaBoardCircuitRowData(ref.boardCode, ref.circuit);
  if (!rowData.found) {
    return { ok: false, ref, reason: rowData.reason };
  }

  const L = Number(lengthM);
  if (!Number.isFinite(L) || L <= 0) {
    return {
      ok: false,
      ref,
      rowData,
      reason: 'La longitud L es 0 m (marca TA o selecciona tramos de cableado).'
    };
  }

  const P = rowData.powerW;
  const V = rowData.voltageV;
  const cosPhi = rowData.cosPhi;

  if (!Number.isFinite(P) || P < 0) {
    return { ok: false, ref, rowData, reason: `Carga P (W) inválida en ${ref.normalized}.` };
  }
  if (!Number.isFinite(V) || V <= 0) {
    return { ok: false, ref, rowData, reason: `Voltaje V inválido en ${ref.normalized}.` };
  }
  if (!Number.isFinite(cosPhi) || cosPhi <= 0) {
    return { ok: false, ref, rowData, reason: `Factor de potencia inválido en Tabla ${rowData.boardCode}.` };
  }

  if (!getActiveAwgResistanceTable()) {
    return {
      ok: false,
      ref,
      rowData,
      reason: awgResistanceTableState.error || `Cargando resistencias desde ${AWG_RESISTANCES_FILE_PATH}...`
    };
  }

  const nec = lookupNecTable9ResistanceOhmKm(rowData.awg, {
    material: rowData.material,
    conduit: rowData.conduit
  });
  if (!nec) {
    return {
      ok: false,
      ref,
      rowData,
      reason: `Calibre AWG "${rowData.awg || '(vacío)'}" no encontrado en datos_tecnicos/resistencias_awg.js para ${ref.normalized}.`
    };
  }

  // ΔV(%) = (0.2 * L * P * R_ohm_km) / (V^2 * cosθ)
  const dvPct = (0.2 * L * P * nec.rOhmKm) / (V * V * cosPhi);
  const dvFormatted = dvPct.toFixed(2);
  const curNum = parseFirstNumberFromText(rowData.currentDvText);
  const isSynced = Number.isFinite(curNum) && Math.abs(curNum - parseFloat(dvFormatted)) < 0.005;

  return {
    ok: true,
    ref,
    boardCode: rowData.boardCode,
    circuit: rowData.circuit,
    desc: rowData.desc,
    lengthM: L,
    powerW: P,
    voltageV: V,
    cosPhi,
    awg: nec.awg,
    material: nec.material,
    conduit: nec.conduit,
    rOhmKm: nec.rOhmKm,
    dvPct,
    dvFormatted,
    dvCell: rowData.dvCell,
    currentDvText: rowData.currentDvText,
    isSynced
  };
}

async function applyCircuitVoltageDropToBoardTable(circuitLabel, lengthM) {
  if (!getActiveAwgResistanceTable()) {
    try {
      await loadAwgResistanceTable(false);
    } catch (err) {
      showToast(err && err.message ? err.message : `No se pudo leer ${AWG_RESISTANCES_FILE_PATH}`, 'warning');
      return { ok: false, reason: err && err.message ? err.message : String(err) };
    }
  }
  const calc = computeCircuitVoltageDropPct(circuitLabel, lengthM);
  if (!calc.ok || !calc.dvCell) {
    showToast(calc.reason || 'No se pudo calcular la caída de tensión', 'warning');
    return calc;
  }

  calc.dvCell.text = calc.dvFormatted;
  if (typeof syncAllLinkedTextEntities === 'function') syncAllLinkedTextEntities();

  if (state.workspaceMode === 'vista') {
    pushHistory();
  } else {
    if (state.vistaScene && Array.isArray(state.vistaScene.entities)) {
      if (typeof PLEStorage !== 'undefined' && PLEStorage && typeof PLEStorage.createHistoryEntry === 'function') {
        const hist = Array.isArray(state.vistaScene.history) ? state.vistaScene.history : [];
        const curIdx = typeof state.vistaScene.historyIndex === 'number' ? state.vistaScene.historyIndex : hist.length - 1;
        const trimmed = hist.slice(0, curIdx + 1);
        trimmed.push(PLEStorage.createHistoryEntry(state.vistaScene.entities));
        if (trimmed.length > 50) trimmed.shift();
        state.vistaScene.history = trimmed;
        state.vistaScene.historyIndex = trimmed.length - 1;
      }
    }
    saveInactiveSceneToStorage();
    if (typeof PLEStorage !== 'undefined' && PLEStorage && typeof PLEStorage.scheduleSessionPersist === 'function') {
      PLEStorage.scheduleSessionPersist();
    }
    if (typeof updateDocNameUI === 'function') updateDocNameUI();
  }

  renderCableCalcPanel();
  const matLabel = calc.material === 'al' ? 'Al' : 'Cu';
  const condLabel = calc.conduit === 'steel' ? 'EMT/Acero' : (calc.conduit === 'al' ? 'Alum' : 'PVC');
  showToast(
    `${calc.ref.normalized} → ΔV = ${calc.dvFormatted}% asignado en Tabla ${calc.boardCode} (L=${calc.lengthM.toFixed(2)}m, P=${calc.powerW}W, V=${calc.voltageV}V, cosθ=${calc.cosPhi}, #${calc.awg} ${matLabel} ${condLabel} R=${calc.rOhmKm} Ω/km)`,
    calc.dvPct > 3 ? 'warning' : 'bolt'
  );
  return calc;
}

function renderCableCalcPanel() {
  const panel = document.getElementById('cableCalcPanel');
  if (!panel) return;
  const isOpen = state.workspaceMode === 'plano' && state.activeTool === 'cableCalc';
  panel.classList.toggle('open', isOpen);
  if (!isOpen) return;

  if (!getActiveAwgResistanceTable() && !awgResistanceTableState.loadingPromise && !awgResistanceTableState.error) {
    loadAwgResistanceTable(false)
      .then(() => { if (state.workspaceMode === 'plano' && state.activeTool === 'cableCalc') renderCableCalcPanel(); })
      .catch(() => { if (state.workspaceMode === 'plano' && state.activeTool === 'cableCalc') renderCableCalcPanel(); });
  }

  syncCableCalcNodesFromWiringSet();

  const tabSingle = document.getElementById('btnCableCalcTabSingle');
  const tabAll = document.getElementById('btnCableCalcTabAll');
  const singleView = document.getElementById('cableCalcSingleView');
  const allView = document.getElementById('cableCalcAllView');
  if (tabSingle) tabSingle.classList.toggle('active', cableCalcState.activeTab === 'single');
  if (tabAll) tabAll.classList.toggle('active', cableCalcState.activeTab === 'all');
  if (singleView) singleView.style.display = cableCalcState.activeTab === 'single' ? 'flex' : 'none';
  if (allView) allView.style.display = cableCalcState.activeTab === 'all' ? 'flex' : 'none';

  const activeEffBoard = getEffectiveBoardLocationForComponent(cableCalcState);
  const btnPickTA = document.getElementById('btnCablePickBoard');
  const lblBoardDist = document.getElementById('lblCableBoardDist');
  const btnResetCircuitTA = document.getElementById('btnCableResetCircuitBoard');
  if (btnPickTA) {
    const isPickingCircuit = cableCalcState.pickingBoard === 'circuit';
    btnPickTA.classList.toggle('active', isPickingCircuit);
    btnPickTA.innerHTML = isPickingCircuit
      ? `${msIcon('my_location', 'ms-sm')} Clic en TA...`
      : (activeEffBoard.location
        ? `${msIcon('my_location', 'ms-sm')} Cambiar TA`
        : `${msIcon('my_location', 'ms-sm')} Marcar TA`);
  }
  if (lblBoardDist) {
    if (hasActiveCableCalcSelection() && activeEffBoard.source === 'circuit') {
      lblBoardDist.innerHTML = `Tramo al TA <span style="color:#38bdf8; font-weight:700;">(Propio del circuito)</span> (m):`;
    } else if (hasActiveCableCalcSelection() && activeEffBoard.source === 'general') {
      lblBoardDist.innerHTML = `Tramo al TA <span style="color:#facc15; font-weight:600;">(General)</span> (m):`;
    } else {
      lblBoardDist.textContent = 'Tramo adicional al Tablero TA (m):';
    }
  }
  if (btnResetCircuitTA) {
    btnResetCircuitTA.style.display = (hasActiveCableCalcSelection() && activeEffBoard.source === 'circuit' && Boolean(cableCalcState.boardLocation))
      ? 'inline-flex'
      : 'none';
  }

  const btnPickGeneralTA = document.getElementById('btnCablePickGeneralBoard');
  const btnClearGeneralTA = document.getElementById('btnCableClearGeneralBoard');
  const statusGeneralTA = document.getElementById('cableCalcGeneralBoardStatus');
  if (btnPickGeneralTA) {
    const isPickingGeneral = cableCalcState.pickingBoard === 'general';
    btnPickGeneralTA.classList.toggle('active', isPickingGeneral);
    btnPickGeneralTA.innerHTML = isPickingGeneral
      ? `${msIcon('my_location', 'ms-sm')} Clic en TA...`
      : (cableCalcState.boardLocation
        ? `${msIcon('my_location', 'ms-sm')} Cambiar TA`
        : `${msIcon('my_location', 'ms-sm')} Marcar TA`);
  }
  if (btnClearGeneralTA) {
    btnClearGeneralTA.style.display = cableCalcState.boardLocation ? 'inline-flex' : 'none';
  }
  if (statusGeneralTA) {
    if (cableCalcState.boardLocation) {
      const bl = cableCalcState.boardLocation;
      const customCount = cableCalcState.circuitBoardOverrides ? cableCalcState.circuitBoardOverrides.size : 0;
      const customTxt = customCount > 0 ? ` · ${customCount} circuito(s) con TA propio` : '';
      statusGeneralTA.style.color = '#facc15';
      statusGeneralTA.textContent = `${bl.label || 'Tablero TA'} (${bl.x.toFixed(2)}, ${bl.y.toFixed(2)})${customTxt}`;
    } else {
      statusGeneralTA.style.color = 'var(--text-muted)';
      statusGeneralTA.textContent = 'Sin marcar (aplica a todos los circuitos de TA)';
    }
  }

  if (cableCalcState.activeTab === 'all') {
    const g = buildPlanoWiringGraph();
    const circuits = getAllPlanoWiringCircuits();
    const allSumEl = document.getElementById('cableCalcAllSummary');
    const allListEl = document.getElementById('cableCalcAllList');
    if (!allSumEl || !allListEl) return;
    if (circuits.length === 0) {
      allSumEl.innerHTML = `<div class="cable-calc-empty">Aún no hay tramos ni referencias TA dibujadas en este plano.</div>`;
      allListEl.innerHTML = '';
      return;
    }
    let grandConduit = 0;
    let grandCable = 0;
    let grandSegs = 0;
    let anyHasTA = false;
    const rowsHtml = [];
    const hasGeneralTA = Boolean(cableCalcState.boardLocation);
    const rowDvPayloads = [];
    circuits.forEach((c, idx) => {
      const eff = getEffectiveBoardLocationForComponent(c);
      const cHasTA = Boolean(eff.location);
      if (cHasTA) anyHasTA = true;
      const route = cHasTA ? computeBoardDistanceForComponent(c, eff.location, g) : null;
      const r = computeCableCalcResultForComponent(c, { ...cableCalcState.options, boardDistM: route ? route.distM : 0 }, g);
      grandConduit += r.totalConduitM;
      grandCable += r.totalCableM;
      grandSegs += r.segmentCount;
      const sameW = c.wiringIds.size === cableCalcState.wiringIds.size && Array.from(c.wiringIds).every(id => cableCalcState.wiringIds.has(id));
      const sameB = c.boardRefIds.size === cableCalcState.boardRefIds.size && Array.from(c.boardRefIds).every(id => cableCalcState.boardRefIds.has(id));
      const fullSegsCount = c.fullWiringIds ? c.fullWiringIds.size : r.segmentCount;
      const segsLabel = c.hasCustomWiring && fullSegsCount !== r.segmentCount
        ? `${r.segmentCount}/${fullSegsCount} tramos`
        : `${r.segmentCount} tramos`;
      const isCurrent = Boolean(
        cableCalcState.activeCircuitKey && c.circuitKey
          ? cableCalcState.activeCircuitKey === c.circuitKey
          : ((c.wiringIds.size > 0 || c.boardRefIds.size > 0) && sameW && sameB)
      );
      const taTag = eff.source === 'circuit'
        ? `<span style="color:#38bdf8; font-weight:600;">TA propio: ${r.boardDistM.toFixed(1)}m</span>`
        : `TA: ${r.boardDistM.toFixed(1)}m`;
      const subTxt = (r.segmentCount === 0 && !c.hasCustomWiring)
        ? (cHasTA ? `1 salida directa · ${taTag}` : `1 salida (marca Tablero A General)`)
        : `${r.nodeCount} salidas · ${segsLabel}${cHasTA ? ` · ${taTag}` : ''}`;

      const primaryLabel = (c.circuitLabels && c.circuitLabels.length > 0) ? c.circuitLabels[0] : '';
      const dvPreview = primaryLabel ? computeCircuitVoltageDropPct(primaryLabel, r.totalConduitM) : null;
      rowDvPayloads.push({ label: primaryLabel, lengthM: r.totalConduitM });

      let dvBtnClass = 'cable-calc-dv-btn compact';
      let dvBtnIcon = 'bolt';
      let dvBtnText = 'ΔV%';
      let dvBtnTitle = 'Calcular caída de tensión y asignar a la Tabla de Tablero';
      let dvDisabled = '';

      if (!primaryLabel) {
        dvDisabled = 'disabled';
        dvBtnTitle = 'Asigna una referencia de tablero (ej. TA/1) a este conjunto para vincularlo con la tabla';
      } else if (dvPreview && dvPreview.ok) {
        if (dvPreview.isSynced) {
          dvBtnClass += ' synced';
          dvBtnIcon = 'check';
        } else if (dvPreview.dvPct > 5) {
          dvBtnClass += ' high-val';
        } else if (dvPreview.dvPct > 3) {
          dvBtnClass += ' warn-val';
        }
        dvBtnText = `${dvPreview.dvFormatted}%`;
        dvBtnTitle = `Asignar ΔV = ${dvPreview.dvFormatted}% a ${dvPreview.ref.normalized} en Tabla ${dvPreview.boardCode} (Tabla actual: ${dvPreview.currentDvText || '—'}% · L=${dvPreview.lengthM.toFixed(2)}m, P=${dvPreview.powerW}W, V=${dvPreview.voltageV}V, cosθ=${dvPreview.cosPhi}, #${dvPreview.awg}, R=${dvPreview.rOhmKm} Ω/km)`;
      } else if (dvPreview) {
        dvBtnTitle = dvPreview.reason || dvBtnTitle;
      }

      rowsHtml.push(`
        <div class="cable-calc-row clickable${isCurrent ? ' selected' : ''}" data-cc-idx="${idx}">
          <div style="display:flex; flex-direction:column; gap:1px; min-width:0; flex:1;">
            <span style="font-weight:700; color:var(--text-strong); overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">${escapeHtml(c.displayName)}</span>
            <span style="font-size:10px; color:var(--text-muted);">${subTxt}</span>
          </div>
          <div style="display:flex; align-items:center; gap:6px; flex-shrink:0;">
            <div style="text-align:right; font-family:Consolas, monospace;">
              <div style="color:var(--text-strong); font-weight:700;">${r.totalConduitM.toFixed(2)} m</div>
              <div style="color:var(--accent-light); font-size:10.5px;">${r.totalCableM.toFixed(2)} m cable</div>
            </div>
            <button type="button" class="${dvBtnClass}" data-dv-idx="${idx}" title="${escapeHtml(dvBtnTitle)}" ${dvDisabled}>
              ${msIcon(dvBtnIcon, 'ms-sm')} ${dvBtnText}
            </button>
          </div>
        </div>
      `);
    });
    allSumEl.innerHTML = `
      <div class="cable-calc-kpis">
        <div class="cable-calc-kpi">
          <span class="cable-calc-kpi-lbl">Total Tubería</span>
          <span class="cable-calc-kpi-val">${grandConduit.toFixed(2)} m</span>
          <span class="cable-calc-kpi-sub">${circuits.length} circuito(s)${anyHasTA ? ' · con TA' : ''}</span>
        </div>
        <div class="cable-calc-kpi">
          <span class="cable-calc-kpi-lbl">Total Cable</span>
          <span class="cable-calc-kpi-val accent">${grandCable.toFixed(2)} m</span>
          <span class="cable-calc-kpi-sub">${cableCalcState.options.includeGround ? 'Con tierra (+1H)' : 'Según 2 / 3 líneas'}</span>
        </div>
      </div>
      ${!hasGeneralTA ? `<div style="font-size:10.5px; color:var(--text-muted); margin-top:5px;">Tip: Pulsa <b>Marcar TA</b> arriba en <b>Tablero A (General)</b> para aplicar la ubicación del tablero a todos los circuitos de TA.</div>` : ''}
    `;
    allListEl.innerHTML = rowsHtml.join('');
    allListEl.querySelectorAll('button[data-dv-idx]').forEach(btn => {
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const idx = parseInt(btn.getAttribute('data-dv-idx'), 10);
        const payload = rowDvPayloads[idx];
        if (!payload || !payload.label) return;
        applyCircuitVoltageDropToBoardTable(payload.label, payload.lengthM);
      });
    });
    allListEl.querySelectorAll('.cable-calc-row[data-cc-idx]').forEach(rowEl => {
      rowEl.addEventListener('click', () => {
        const idx = parseInt(rowEl.getAttribute('data-cc-idx'), 10);
        const picked = circuits[idx];
        if (!picked) return;
        cableCalcState.pickingBoard = false;
        selectCableCalcComponent(picked, g);
        cableCalcState.activeTab = 'single';
        renderCableCalcPanel();
      });
    });
    return;
  }

  const sumArea = document.getElementById('cableCalcSummaryArea');
  const segSec = document.getElementById('cableCalcSegmentsSection');
  const segTitle = document.getElementById('cableCalcSegmentsTitle');
  const segList = document.getElementById('cableCalcSegmentsList');
  const btnToggleSegs = document.getElementById('btnCableToggleSegments');
  if (!sumArea) return;

  if (!hasActiveCableCalcSelection()) {
    const taHint = cableCalcState.boardLocation
      ? `<div style="margin-top:5px; color:#facc15; font-size:10.5px;">Tablero TA marcado en el plano. Haz clic en cualquier salida o circuito para medir desde el TA.</div>`
      : `<span style="font-size:10.5px;">También puedes pulsar <b>Marcar TA</b> primero para medir circuitos de 1 sola salida.</span>`;
    sumArea.innerHTML = `
      <div class="cable-calc-empty">
        Haz clic sobre <b>cualquier luz, salida dedicada, referencia TA o tramo de cableado</b> en el plano.<br/>
        ${taHint}
      </div>
    `;
    if (segSec) segSec.style.display = 'none';
    return;
  }

  const res = computeCableCalcResultForComponent(cableCalcState);
  const badgeHtml = res.circuitLabel
    ? `<span class="cable-calc-badge">${msIcon('bolt', 'ms-sm')} ${escapeHtml(res.circuitLabel)}</span>`
    : `<span class="cable-calc-badge" style="background:var(--bg-panel-alt); border-color:var(--border-input); color:var(--text-muted);">${res.segmentCount === 0 ? 'Salida directa' : 'Sin ref. TA'}</span>`;
  const extraNote = res.wastePct > 0
    ? `Incluye +${res.wastePct}% holgura (base ${res.rawConduitM.toFixed(2)} m)`
    : (res.segmentCount === 0
      ? (res.boardDistM > 0 ? `Directo desde TA: ${res.boardDistM.toFixed(2)} m` : `Pulsa "Marcar TA" para medir`)
      : `Planta: ${res.horizontalConduitM.toFixed(2)} m${res.boardDistM > 0 ? ` + TA ${res.boardDistM.toFixed(2)} m` : ''}`);
  const cableSub = res.segmentCount === 0
    ? `${res.boardWires} hilos${res.includeGround ? ' (incl. tierra)' : ''}`
    : (res.includeGround
      ? `2H: ${res.conduit2M.toFixed(1)}m · 3H: ${res.conduit3M.toFixed(1)}m (+T)`
      : `2H: ${res.conduit2M.toFixed(1)}m · 3H: ${res.conduit3M.toFixed(1)}m`);

  const primarySingleLabel = (cableCalcState.circuitLabels && cableCalcState.circuitLabels.length > 0)
    ? cableCalcState.circuitLabels[0]
    : '';
  const singleDv = primarySingleLabel
    ? computeCircuitVoltageDropPct(primarySingleLabel, res.totalConduitM)
    : null;

  let singleDvCardHtml = '';
  if (singleDv && singleDv.ok) {
    const valCls = singleDv.dvPct > 5 ? 'high' : (singleDv.dvPct > 3 ? 'warn' : 'ok');
    const btnCls = singleDv.isSynced ? 'cable-calc-dv-btn synced' : 'cable-calc-dv-btn';
    const btnLabel = singleDv.isSynced
      ? `${msIcon('check', 'ms-sm')} Asignado en Tabla ${escapeHtml(singleDv.boardCode)} (${singleDv.dvFormatted}%)`
      : `${msIcon('bolt', 'ms-sm')} Calcular y Asignar ΔV% a ${escapeHtml(singleDv.ref.normalized)}`;
    const matTxt = singleDv.material === 'al' ? 'Al' : 'Cu';
    const curTableTxt = singleDv.currentDvText ? `Tabla actual: ${escapeHtml(singleDv.currentDvText)}%` : 'Tabla actual: —';
    singleDvCardHtml = `
      <div class="cable-calc-dv-card">
        <div class="cable-calc-dv-head">
          <span>CAÍDA DE TENSIÓN (ΔV%) · ${curTableTxt}</span>
          <span class="cable-calc-dv-val ${valCls}">${singleDv.dvFormatted}%</span>
        </div>
        <div class="cable-calc-dv-meta">
          L=${singleDv.lengthM.toFixed(2)}m · P=${singleDv.powerW}W · V=${singleDv.voltageV}V · cosθ=${singleDv.cosPhi} · #${escapeHtml(singleDv.awg)} ${matTxt} (R=${singleDv.rOhmKm} Ω/km)
        </div>
        <button type="button" id="btnCableAssignSingleDv" class="${btnCls}" style="width:100%;" title="Escribe ${singleDv.dvFormatted} en la columna CAIDA VOLTAJE % del circuito ${escapeHtml(singleDv.ref.normalized)} en la tabla del tablero">
          ${btnLabel}
        </button>
      </div>
    `;
  } else {
    const hintReason = singleDv
      ? singleDv.reason
      : 'Asigna una referencia de tablero (ej. TA/1) a este circuito para calcular y asignar su caída de tensión.';
    singleDvCardHtml = `
      <div class="cable-calc-dv-card">
        <div class="cable-calc-dv-head">
          <span>CAÍDA DE TENSIÓN (ΔV%)</span>
          <span class="cable-calc-dv-val" style="font-size:11.5px; color:var(--text-muted);">—</span>
        </div>
        <div class="cable-calc-dv-meta" style="font-family:inherit;">${escapeHtml(hintReason)}</div>
        <button type="button" id="btnCableAssignSingleDv" class="cable-calc-dv-btn" style="width:100%;" ${!primarySingleLabel ? 'disabled' : ''}>
          ${msIcon('bolt', 'ms-sm')} Calcular y Asignar ΔV% a Tabla
        </button>
      </div>
    `;
  }

  sumArea.innerHTML = `
    <div class="cable-calc-meta-row">
      ${badgeHtml}
      <span><b>${res.nodeCount}</b> salida(s) · <b>${res.segmentCount}</b> tramos</span>
    </div>
    <div class="cable-calc-kpis" style="margin-top:6px;">
      <div class="cable-calc-kpi">
        <span class="cable-calc-kpi-lbl">Recorrido / Tubería</span>
        <span class="cable-calc-kpi-val">${res.totalConduitM.toFixed(2)} m</span>
        <span class="cable-calc-kpi-sub">${extraNote}</span>
      </div>
      <div class="cable-calc-kpi">
        <span class="cable-calc-kpi-lbl">Total Cable</span>
        <span class="cable-calc-kpi-val accent">${res.totalCableM.toFixed(2)} m</span>
        <span class="cable-calc-kpi-sub">${cableSub}</span>
      </div>
    </div>
    ${singleDvCardHtml}
  `;

  const btnSingleDv = document.getElementById('btnCableAssignSingleDv');
  if (btnSingleDv && primarySingleLabel) {
    btnSingleDv.addEventListener('click', () => {
      applyCircuitVoltageDropToBoardTable(primarySingleLabel, res.totalConduitM);
    });
  }

  if (segSec && segTitle && segList && btnToggleSegs) {
    const activeKeyForCfg = getCableCalcComponentKey(cableCalcState);
    const activeWiringCfg = (activeKeyForCfg && cableCalcState.circuitWiringConfigs instanceof Map)
      ? cableCalcState.circuitWiringConfigs.get(activeKeyForCfg)
      : null;
    const hasExcludedOrAdded = Boolean(activeWiringCfg && (activeWiringCfg.excludedWiringIds.length > 0 || activeWiringCfg.addedWiringIds.length > 0));
    const fullCount = cableCalcState.activeFullWiringIds ? cableCalcState.activeFullWiringIds.size : res.segmentCount;

    if (res.segmentCount === 0 && !hasExcludedOrAdded) {
      segSec.style.display = 'none';
    } else {
      segSec.style.display = 'flex';
      segTitle.textContent = hasExcludedOrAdded
        ? `Desglose por Tramo (${res.segmentCount}/${fullCount})`
        : `Desglose por Tramo (${res.segmentCount})`;
      btnToggleSegs.textContent = cableCalcState.segmentsExpanded ? 'Ocultar' : 'Ver';
      segList.style.display = (cableCalcState.segmentsExpanded || (res.segmentCount === 0 && hasExcludedOrAdded)) ? 'flex' : 'none';
      if (cableCalcState.segmentsExpanded || (res.segmentCount === 0 && hasExcludedOrAdded)) {
        const restoreRowHtml = hasExcludedOrAdded
          ? `<div class="cable-calc-row" style="justify-content:space-between; background:rgba(56,189,248,0.08); border-color:rgba(56,189,248,0.35);">
               <span style="font-size:10.5px; color:#38bdf8;">Tramos personalizados (guardados en .ple)</span>
               <button type="button" id="btnCableRestoreSegments" class="cajetin-mini-btn" style="padding:1px 6px; font-size:10px;">Restaurar todos</button>
             </div>`
          : '';
        segList.innerHTML = restoreRowHtml + res.segments.map((seg, i) => `
          <div class="cable-calc-row">
            <span>Tramo #${i + 1} · <b>${seg.lengthM.toFixed(2)} m</b> (${seg.effWires}H)</span>
            <span style="display:inline-flex; align-items:center; gap:6px;">
              <span style="color:var(--accent-light); font-family:Consolas, monospace;">${seg.cableM.toFixed(2)} m</span>
              <button type="button" class="cajetin-mini-btn" data-remove-wid="${escapeHtml(seg.id)}" title="Excluir este tramo del cálculo (se guarda en el .ple)" style="padding:0 5px;">×</button>
            </span>
          </div>
        `).join('');
        const btnRest = document.getElementById('btnCableRestoreSegments');
        if (btnRest) {
          btnRest.addEventListener('click', restoreActiveCircuitSegments);
        }
        segList.querySelectorAll('button[data-remove-wid]').forEach(btn => {
          btn.addEventListener('click', () => {
            const wid = btn.getAttribute('data-remove-wid');
            if (wid) {
              cableCalcState.wiringIds.delete(wid);
              syncCableCalcNodesFromWiringSet();
              persistActiveCircuitWiringConfig();
              refreshBoardRouteForActiveComponent();
              renderCableCalcPanel();
            }
          });
        });
      }
    }
  }
}

function drawCableCalcOverlay() {
  if (state.workspaceMode !== 'plano' || state.activeTool !== 'cableCalc') return;
  const hasAnyOverride = cableCalcState.circuitBoardOverrides instanceof Map && cableCalcState.circuitBoardOverrides.size > 0;
  if (!hasActiveCableCalcSelection() && !cableCalcState.boardLocation && !cableCalcState.boardTargetPt && !hasAnyOverride) return;

  ctx.save();
  const isLight = state.gridTheme === 'light';
  const wiringGraph = cableCalcState.wiringIds.size > 0 ? buildPlanoWiringGraph() : null;

  for (const wid of cableCalcState.wiringIds) {
    const edge = wiringGraph ? wiringGraph.wiringEdges.get(wid) : null;
    const ent = edge ? edge.ent : state.entities.find(e => e && e.id === wid && e.type === 'wiring' && e.points && e.points.length >= 2);
    if (!ent) continue;

    const drawPts = (edge && Array.isArray(edge.centerPoints) && edge.centerPoints.length >= 2)
      ? edge.centerPoints
      : ent.points;

    ctx.beginPath();
    drawPts.forEach((p, idx) => {
      const sp = worldToScreen(p.x, p.y);
      if (idx === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    });
    ctx.strokeStyle = isLight ? 'rgba(0, 120, 212, 0.30)' : 'rgba(55, 148, 255, 0.34)';
    ctx.lineWidth = 9;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();

    ctx.strokeStyle = isLight ? '#0078d4' : '#3794ff';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Puntos de referencia en los centros de los objetos conectados
    const spStart = worldToScreen(drawPts[0].x, drawPts[0].y);
    const spEnd = worldToScreen(drawPts[drawPts.length - 1].x, drawPts[drawPts.length - 1].y);
    ctx.fillStyle = isLight ? '#0078d4' : '#3794ff';
    ctx.beginPath();
    ctx.arc(spStart.x, spStart.y, 3.2, 0, Math.PI * 2);
    ctx.arc(spEnd.x, spEnd.y, 3.2, 0, Math.PI * 2);
    ctx.fill();

    const mid = getPolylinePointsMidpoint(drawPts);
    if (mid) {
      const sm = worldToScreen(mid.x, mid.y);
      const len = edge ? edge.lengthM : computePolylinePointsLength(drawPts);
      const wires = (ent.tickCount === 3 ? 3 : 2) + (cableCalcState.options.includeGround ? 1 : 0);
      const tag = `${len.toFixed(2)} m · ${wires}H`;
      ctx.font = '600 10.5px Consolas, monospace';
      const tw = ctx.measureText(tag).width + 10;
      ctx.fillStyle = isLight ? 'rgba(24, 24, 24, 0.88)' : 'rgba(24, 24, 24, 0.92)';
      ctx.strokeStyle = '#3794ff';
      ctx.lineWidth = 1;
      ctx.fillRect(sm.x - tw * 0.5, sm.y - 18, tw, 16);
      ctx.strokeRect(sm.x - tw * 0.5, sm.y - 18, tw, 16);
      ctx.fillStyle = '#ffffff';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, sm.x, sm.y - 10);
    }
  }

  for (const nid of cableCalcState.nodeEntityIds) {
    const ent = state.entities.find(e => e && e.id === nid);
    if (!ent) continue;
    const t = getEntityWiringTarget(ent);
    if (!t) continue;
    const tl = worldToScreen(t.minX, t.maxY);
    const br = worldToScreen(t.maxX, t.minY);
    const pad = 5;
    ctx.strokeStyle = '#00ff88';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(tl.x - pad, tl.y - pad, (br.x - tl.x) + pad * 2, (br.y - tl.y) + pad * 2);
    ctx.setLineDash([]);
  }

  // Marcador persistente del Tablero A (General) si ya fue fijado en el plano
  if (cableCalcState.boardLocation) {
    const bp = worldToScreen(cableCalcState.boardLocation.x, cableCalcState.boardLocation.y);
    const isOverriddenNow = Boolean(cableCalcState.boardTargetPt && cableCalcState.boardTargetPt.source === 'circuit');
    ctx.save();
    ctx.globalAlpha = isOverriddenNow ? 0.5 : 1;
    ctx.strokeStyle = '#facc15';
    ctx.fillStyle = 'rgba(250, 204, 21, 0.22)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(bp.x, bp.y, 10, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.font = '700 10px Consolas, monospace';
    const bTag = 'TA (General)';
    const bw = ctx.measureText(bTag).width + 8;
    ctx.fillStyle = 'rgba(24, 24, 24, 0.92)';
    ctx.fillRect(bp.x - bw * 0.5, bp.y - 26, bw, 14);
    ctx.strokeRect(bp.x - bw * 0.5, bp.y - 26, bw, 14);
    ctx.fillStyle = '#facc15';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(bTag, bp.x, bp.y - 19);
    ctx.restore();
  }

  // Marcadores persistentes de todos los TA (Circuito) configurados en el plano (agrupados por coordenada)
  if (cableCalcState.circuitBoardOverrides instanceof Map && cableCalcState.circuitBoardOverrides.size > 0) {
    const activeCustomPt = (cableCalcState.boardTargetPt && cableCalcState.boardTargetPt.source === 'circuit')
      ? cableCalcState.boardTargetPt
      : null;
    const groups = new Map();
    for (const [ck, loc] of cableCalcState.circuitBoardOverrides.entries()) {
      if (!loc || !Number.isFinite(loc.x) || !Number.isFinite(loc.y)) continue;
      const posKey = `${loc.x.toFixed(3)},${loc.y.toFixed(3)}`;
      let gEntry = groups.get(posKey);
      if (!gEntry) {
        gEntry = { x: loc.x, y: loc.y, labels: [], isActive: false };
        groups.set(posKey, gEntry);
      }
      if (loc.circuitLabel && !gEntry.labels.includes(loc.circuitLabel)) {
        gEntry.labels.push(loc.circuitLabel);
      }
      if (activeCustomPt && Math.hypot(activeCustomPt.x - loc.x, activeCustomPt.y - loc.y) < 1e-3) {
        gEntry.isActive = true;
      }
    }
    for (const gEntry of groups.values()) {
      const cp = worldToScreen(gEntry.x, gEntry.y);
      const overlapsGeneral = Boolean(
        cableCalcState.boardLocation &&
        Math.hypot(cableCalcState.boardLocation.x - gEntry.x, cableCalcState.boardLocation.y - gEntry.y) < 0.05
      );
      const badgeYOff = overlapsGeneral ? -42 : -26;
      const lblSuffix = gEntry.labels.length > 0
        ? ` · ${gEntry.labels.slice(0, 3).join(', ')}${gEntry.labels.length > 3 ? '…' : ''}`
        : '';
      const cTag = `TA (Circuito${lblSuffix})`;

      ctx.save();
      ctx.globalAlpha = gEntry.isActive ? 1 : 0.88;
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56, 189, 248, 0.22)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cp.x, cp.y, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '700 10px Consolas, monospace';
      const cw = ctx.measureText(cTag).width + 8;
      ctx.fillStyle = 'rgba(24, 24, 24, 0.94)';
      ctx.fillRect(cp.x - cw * 0.5, cp.y + badgeYOff, cw, 14);
      ctx.strokeRect(cp.x - cw * 0.5, cp.y + badgeYOff, cw, 14);
      ctx.fillStyle = '#38bdf8';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cTag, cp.x, cp.y + badgeYOff + 7);
      ctx.restore();
    }
  }

  if (cableCalcState.boardTargetPt) {
    const bt = cableCalcState.boardTargetPt;
    const isCustom = bt.source === 'circuit';
    const routeCol = isCustom ? '#38bdf8' : '#facc15';
    const p1 = worldToScreen(bt.anchorX, bt.anchorY);
    const pMid = worldToScreen(bt.x, bt.anchorY);
    const p2 = worldToScreen(bt.x, bt.y);
    ctx.strokeStyle = routeCol;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([7, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(pMid.x, pMid.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.fillStyle = routeCol;
    ctx.beginPath();
    ctx.arc(p1.x, p1.y, 3.8, 0, Math.PI * 2);
    ctx.arc(p2.x, p2.y, 4.5, 0, Math.PI * 2);
    ctx.fill();

    const tag = `+${bt.distM.toFixed(2)} m al ${isCustom ? 'TA propio' : 'TA'}`;
    ctx.font = '700 11px Consolas, monospace';
    const tw = ctx.measureText(tag).width + 12;
    ctx.fillStyle = 'rgba(24, 24, 24, 0.94)';
    ctx.strokeStyle = routeCol;
    ctx.lineWidth = 1;
    ctx.fillRect(pMid.x - tw * 0.5, pMid.y - 20, tw, 18);
    ctx.strokeRect(pMid.x - tw * 0.5, pMid.y - 20, tw, 18);
    ctx.fillStyle = routeCol;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, pMid.x, pMid.y - 11);
  }

  ctx.restore();
}

function circumcircleFrom3Points(p1, p2, p3) {
  const x1 = p1.x, y1 = p1.y;
  const x2 = p2.x, y2 = p2.y;
  const x3 = p3.x, y3 = p3.y;
  const D = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));
  if (Math.abs(D) <= 1e-6) return null;
  const s1 = x1 * x1 + y1 * y1;
  const s2 = x2 * x2 + y2 * y2;
  const s3 = x3 * x3 + y3 * y3;
  const cx = (s1 * (y2 - y3) + s2 * (y3 - y1) + s3 * (y1 - y2)) / D;
  const cy = (s1 * (x3 - x2) + s2 * (x1 - x3) + s3 * (x2 - x1)) / D;
  const r = Math.hypot(x1 - cx, y1 - cy);
  return { cx, cy, r };
}

// Calcula la conexión automática tipo catetos (ortogonal con esquina redondeada) desde un elemento hasta la posición del texto T<Letra>/<N>
function computeBoardWiringOrthoGeometry(target1, destPt, gap, cornerRadius = 0.10, cornerOrder = 'vh', labelText = 'TA/1') {
  if (!target1 || !destPt) return null;
  const x1 = target1.cx, y1 = target1.cy;
  const x3 = destPt.x, y3 = destPt.y;
  const dx = x3 - x1;
  const dy = y3 - y1;
  if (Math.hypot(dx, dy) < 0.02) return null;

  // El texto T<Letra>/<N> queda centrado exactamente donde el usuario eligió (destPt)
  const textH = 0.2;
  const charCount = Math.max(4, labelText ? labelText.length : 4);
  const textW = charCount * textH * 0.60;
  const textMargin = 0.07;
  const textPos = {
    x: roundCoord(x3 - textW * 0.5),
    y: roundCoord(y3 - textH * 0.38)
  };

  const textTarget = {
    cx: x3,
    cy: y3,
    minX: x3 - (textW * 0.5 + textMargin),
    maxX: x3 + (textW * 0.5 + textMargin),
    minY: y3 - (textH * 0.5 + textMargin),
    maxY: y3 + (textH * 0.5 + textMargin),
    segs: [],
    circles: []
  };

  const buildArrowTriangle = (tipPt, tx, ty, arrowSide) => {
    const arrowLen = arrowSide * (Math.sqrt(3) * 0.5);
    const arrowHalfW = arrowSide * 0.5;
    const pTip = { x: roundCoord(tipPt.x), y: roundCoord(tipPt.y) };
    const pBase = {
      x: tipPt.x - tx * arrowLen,
      y: tipPt.y - ty * arrowLen
    };
    const px = -ty;
    const py = tx;
    const pLeft = {
      x: roundCoord(pBase.x + px * arrowHalfW),
      y: roundCoord(pBase.y + py * arrowHalfW)
    };
    const pRight = {
      x: roundCoord(pBase.x - px * arrowHalfW),
      y: roundCoord(pBase.y - py * arrowHalfW)
    };
    return {
      pBase: { x: roundCoord(pBase.x), y: roundCoord(pBase.y) },
      arrowLen,
      arrowTriangle: [pTip, pLeft, pRight]
    };
  };

  const buildStraightBoardResult = (pA, pB) => {
    const pStart = findExitPointOnSegment(pA, pB, target1, gap);
    const pTip = findExitPointOnSegment(pB, pA, textTarget, 0);
    if (!pStart || !pTip) return null;
    const dirDot = (pTip.x - pStart.x) * (pB.x - pA.x) + (pTip.y - pStart.y) * (pB.y - pA.y);
    const segLen = Math.hypot(pTip.x - pStart.x, pTip.y - pStart.y);
    if (dirDot <= 1e-6 || segLen < 0.02) return null;
    const tx = (pTip.x - pStart.x) / segLen;
    const ty = (pTip.y - pStart.y) / segLen;
    const arrowSide = Math.min(0.14, segLen * 0.45);
    const { pBase, arrowTriangle } = buildArrowTriangle(pTip, tx, ty, arrowSide);
    return {
      shaftPoints: [
        { x: roundCoord(pStart.x), y: roundCoord(pStart.y) },
        pBase
      ],
      arrowTriangle,
      textPos
    };
  };

  // Si el modo es 'direct' o el texto queda alineado horizontal/verticalmente con el elemento, usar línea recta directa
  if (cornerOrder === 'direct' || Math.abs(dx) < 1e-3 || Math.abs(dy) < 1e-3) {
    return buildStraightBoardResult({ x: x1, y: y1 }, { x: x3, y: y3 });
  }

  const corner = cornerOrder === 'hv'
    ? { x: x3, y: y1 }
    : { x: x1, y: y3 };

  const cornerIn1 = isPointInsideOrNearTarget(corner, target1, gap);
  const cornerInText = isPointInsideOrNearTarget(corner, textTarget, 0);

  if (cornerIn1 && !cornerInText) {
    return buildStraightBoardResult(corner, { x: x3, y: y3 });
  }
  if (cornerInText && !cornerIn1) {
    return buildStraightBoardResult({ x: x1, y: y1 }, corner);
  }
  if (cornerIn1 && cornerInText) {
    return buildStraightBoardResult({ x: x1, y: y1 }, { x: x3, y: y3 });
  }

  const pStart = findExitPointOnSegment({ x: x1, y: y1 }, corner, target1, gap);
  const pTip = findExitPointOnSegment({ x: x3, y: y3 }, corner, textTarget, 0);
  if (!pStart || !pTip) return null;

  const len1 = Math.hypot(corner.x - pStart.x, corner.y - pStart.y);
  const len2Full = Math.hypot(pTip.x - corner.x, pTip.y - corner.y);
  if (len1 < 1e-4 || len2Full < 0.02) {
    return buildStraightBoardResult({ x: x1, y: y1 }, { x: x3, y: y3 });
  }

  const u1x = (corner.x - pStart.x) / len1;
  const u1y = (corner.y - pStart.y) / len1;
  const u2x = (pTip.x - corner.x) / len2Full;
  const u2y = (pTip.y - corner.y) / len2Full;

  // Flecha equilátera al final del segundo cateto apuntando al texto TA/N
  const arrowSide = Math.min(0.14, len2Full * 0.75);
  const { pBase, arrowLen, arrowTriangle } = buildArrowTriangle(pTip, u2x, u2y, arrowSide);
  const len2Shaft = Math.max(0, len2Full - arrowLen);

  const reqR = (typeof cornerRadius === 'number' && Number.isFinite(cornerRadius) && cornerRadius > 0)
    ? cornerRadius
    : 0;
  const effR = Math.min(reqR, len1, len2Shaft);

  const shaftPoints = [];
  const pushPt = (px, py) => {
    const rx = roundCoord(px);
    const ry = roundCoord(py);
    if (shaftPoints.length > 0) {
      const prev = shaftPoints[shaftPoints.length - 1];
      if (Math.hypot(rx - prev.x, ry - prev.y) < 1e-5) return;
    }
    shaftPoints.push({ x: rx, y: ry });
  };

  pushPt(pStart.x, pStart.y);

  if (effR > 1e-4) {
    const t1x = corner.x - u1x * effR;
    const t1y = corner.y - u1y * effR;
    const t2x = corner.x + u2x * effR;
    const t2y = corner.y + u2y * effR;

    const ox = t1x + u2x * effR;
    const oy = t1y + u2y * effR;

    const aStart = Math.atan2(t1y - oy, t1x - ox);
    const aEnd = Math.atan2(t2y - oy, t2x - ox);
    let delta = aEnd - aStart;
    while (delta > Math.PI) delta -= Math.PI * 2;
    while (delta < -Math.PI) delta += Math.PI * 2;

    pushPt(t1x, t1y);
    const arcSteps = 16;
    for (let k = 1; k <= arcSteps; k++) {
      const ang = aStart + (k / arcSteps) * delta;
      pushPt(ox + effR * Math.cos(ang), oy + effR * Math.sin(ang));
    }
  } else {
    pushPt(corner.x, corner.y);
  }

  pushPt(pBase.x, pBase.y);
  if (shaftPoints.length < 2) return null;

  return {
    shaftPoints,
    arrowTriangle,
    textPos
  };
}

function computeBoardWiringGeometry(target1, destPt, curvature, gap, labelText = 'TA/1') {
  const x1 = target1.cx, y1 = target1.cy;
  const x3 = destPt.x, y3 = destPt.y;
  const dx = x3 - x1, dy = y3 - y1;
  const chord = Math.hypot(dx, dy);
  if (chord < 0.02) return null;

  const nx = -dy / chord;
  const ny = dx / chord;
  const curv = typeof curvature === 'number' ? curvature : 0;
  const midPt = {
    x: (x1 + x3) * 0.5 + nx * curv,
    y: (y1 + y3) * 0.5 + ny * curv
  };

  const N = 400;
  const rawSamples = [];
  const circle = Math.abs(curv) > 0.0005 ? circumcircleFrom3Points({ x: x1, y: y1 }, midPt, { x: x3, y: y3 }) : null;

  if (!circle || circle.r > 2500) {
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      rawSamples.push({
        x: x1 + (x3 - x1) * t,
        y: y1 + (y3 - y1) * t
      });
    }
  } else {
    const a1 = Math.atan2(y1 - circle.cy, x1 - circle.cx);
    const a2 = Math.atan2(midPt.y - circle.cy, midPt.x - circle.cx);
    const a3 = Math.atan2(y3 - circle.cy, x3 - circle.cx);
    const normAngle = (a) => ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const ccw12 = normAngle(a2 - a1);
    const ccw13 = normAngle(a3 - a1);
    const totalSweep = (ccw12 < ccw13) ? ccw13 : (ccw13 - 2 * Math.PI);

    for (let i = 0; i <= N; i++) {
      const ang = a1 + totalSweep * (i / N);
      rawSamples.push({
        x: circle.cx + circle.r * Math.cos(ang),
        y: circle.cy + circle.r * Math.sin(ang)
      });
    }
  }

  // Recortar el inicio desde el centro de target1 hasta salir del borde del bloque + gap
  let startIdx = 0;
  const maxStartIdx = Math.floor(N * 0.85);
  while (startIdx < maxStartIdx && isPointInsideOrNearTarget(rawSamples[startIdx], target1, gap)) {
    startIdx++;
  }
  if (startIdx >= N - 4) {
    startIdx = Math.min(Math.floor(N * 0.25), N - 5);
  }

  // Vector tangente de llegada en la punta de la flecha (destPt)
  const tailSample = rawSamples[Math.max(startIdx, N - 8)];
  let tx = x3 - tailSample.x;
  let ty = y3 - tailSample.y;
  const tLen = Math.hypot(tx, ty);
  if (tLen < 1e-6) {
    tx = dx / chord;
    ty = dy / chord;
  } else {
    tx /= tLen;
    ty /= tLen;
  }

  // Flecha como triángulo equilátero (3 lados iguales) en la punta (destPt)
  const arrowSide = Math.min(0.14, chord * 0.4);
  const arrowLen = arrowSide * (Math.sqrt(3) * 0.5);
  const arrowHalfW = arrowSide * 0.5;
  const pTip = { x: roundCoord(x3), y: roundCoord(y3) };
  const pBase = {
    x: x3 - tx * arrowLen,
    y: y3 - ty * arrowLen
  };
  const px = -ty;
  const py = tx;
  const pLeft = {
    x: roundCoord(pBase.x + px * arrowHalfW),
    y: roundCoord(pBase.y + py * arrowHalfW)
  };
  const pRight = {
    x: roundCoord(pBase.x - px * arrowHalfW),
    y: roundCoord(pBase.y - py * arrowHalfW)
  };

  // Recortar el final del cable justo en la base del triángulo de la flecha
  let endIdx = N;
  while (endIdx > startIdx + 2 && Math.hypot(rawSamples[endIdx].x - x3, rawSamples[endIdx].y - y3) < arrowLen) {
    endIdx--;
  }
  if (endIdx <= startIdx + 1) {
    endIdx = Math.min(N, startIdx + 2);
  }

  const shaftPoints = [];
  const steps = 24;
  for (let k = 0; k < steps; k++) {
    const idxFloat = startIdx + (k / steps) * (endIdx - startIdx);
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(N, i0 + 1);
    const frac = idxFloat - i0;
    shaftPoints.push({
      x: roundCoord(rawSamples[i0].x + frac * (rawSamples[i1].x - rawSamples[i0].x)),
      y: roundCoord(rawSamples[i0].y + frac * (rawSamples[i1].y - rawSamples[i0].y))
    });
  }
  shaftPoints.push({ x: roundCoord(pBase.x), y: roundCoord(pBase.y) });

  // Posicionar el texto T<Letra>/<N> justo frente a la punta del triángulo
  const textH = 0.2;
  const charCount = Math.max(4, labelText ? labelText.length : 4);
  const textW = charCount * textH * 0.60;
  const distToCenter = 0.07 + (Math.abs(tx) * textW + Math.abs(ty) * textH) * 0.5;
  const textCenterX = pTip.x + tx * distToCenter;
  const textCenterY = pTip.y + ty * distToCenter;
  const textPos = {
    x: roundCoord(textCenterX - textW * 0.5),
    y: roundCoord(textCenterY - textH * 0.38)
  };

  return {
    shaftPoints,
    arrowTriangle: [pTip, pLeft, pRight],
    textPos
  };
}

function getTextContent() {
  return document.getElementById('textContentInput').value;
}

function getTextFont() {
  const el = document.getElementById('textFontSelect');
  return el && el.value ? el.value : 'Arial';
}

function getTextStyleFlags(selectElId = 'textStyleSelect') {
  const el = document.getElementById(selectElId);
  const val = el && el.value ? String(el.value) : 'normal';
  return {
    bold: val === 'bold' || val === 'bold-italic',
    italic: val === 'italic' || val === 'bold-italic'
  };
}

function getTextHeight() {
  const v = parseFloat(document.getElementById('textHeightInput').value);
  return isNaN(v) || v <= 0 ? 0.12 : v;
}

function getTextRotation() {
  const v = parseFloat(document.getElementById('textRotationInput').value);
  return isNaN(v) ? 0 : ((v % 360) + 360) % 360;
}

function getTextEntityBox(ent) {
  if (ent.cellBox && typeof ent.cellBox.x === 'number') {
    const cb = ent.cellBox;
    const minX = cb.x;
    const minY = cb.y;
    const maxX = cb.x + cb.w;
    const maxY = cb.y + cb.h;
    return {
      minX,
      minY,
      maxX,
      maxY,
      corners: [
        { x: minX, y: minY },
        { x: maxX, y: minY },
        { x: maxX, y: maxY },
        { x: minX, y: maxY }
      ]
    };
  }
  const h = ent.height || 0.12;
  const lines = String(ent.text || '').split(/\r?\n/);
  const maxLen = Math.max(1, ...lines.map(l => l.length));
  const w = Math.max(h, maxLen * h * 0.62);
  const totalH = lines.length * h * 1.28;
  const rad = ((ent.rotation || 0) * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const startY = ent.y - (lines.length - 1) * h * 1.28;
  const corners = [
    { x: ent.x, y: startY },
    { x: ent.x + w * cos, y: startY + w * sin },
    { x: ent.x + w * cos - totalH * sin, y: startY + w * sin + totalH * cos },
    { x: ent.x - totalH * sin, y: startY + totalH * cos }
  ];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  corners.forEach(p => {
    minX = Math.min(minX, p.x);
    minY = Math.min(minY, p.y);
    maxX = Math.max(maxX, p.x);
    maxY = Math.max(maxY, p.y);
  });
  return { minX, minY, maxX, maxY, corners };
}

function findEntityAtPoint(wx, wy) {
  const tol = 8 / state.pixelsPerMeter;

  const getGraphicHitDistance = (ent) => {
    if (ent.type === 'text' && !ent.cellBox) {
      const tb = getTextEntityBox(ent);
      if (pointInPolygon(wx, wy, tb.corners)) {
        return 0.00001;
      }
      const textTol = Math.min(tol, Math.max(0.01, (ent.height || 0.12) * 0.3));
      if (wx >= tb.minX - textTol && wx <= tb.maxX + textTol &&
        wy >= tb.minY - textTol && wy <= tb.maxY + textTol) {
        const dx = Math.max(0, tb.minX - wx, wx - tb.maxX);
        const dy = Math.max(0, tb.minY - wy, wy - tb.maxY);
        return Math.hypot(dx, dy);
      }
    } else if (ent.type === 'line') {
      const d = pointToSegmentDist(wx, wy, ent.x1, ent.y1, ent.x2, ent.y2);
      if (d <= tol) return d;
    } else if (ent.type === 'arrow') {
      const ag = computeArrowGeometry(ent);
      if (ag) {
        if (pointInPolygon(wx, wy, ag.triangle)) return 0;
        let minD = pointToSegmentDist(wx, wy, ag.shaft.x1, ag.shaft.y1, ag.shaft.x2, ag.shaft.y2);
        for (let k = 0; k < 3; k++) {
          const a = ag.triangle[k], b = ag.triangle[(k + 1) % 3];
          minD = Math.min(minD, pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y));
        }
        if (minD <= tol) return minD;
      }
    } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      let minD = Infinity;
      for (let k = 0; k < ent.points.length - 1; k++) {
        minD = Math.min(minD, pointToSegmentDist(wx, wy, ent.points[k].x, ent.points[k].y, ent.points[k + 1].x, ent.points[k + 1].y));
      }
      const ticks = computeWiringCenterTicks(ent.points, ent.tickCount || 3, getWiringTickScale(ent));
      for (const tk of ticks) {
        minD = Math.min(minD, pointToSegmentDist(wx, wy, tk.x1, tk.y1, tk.x2, tk.y2));
      }
      if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
        const tri = ent.arrowTriangle;
        if (pointInPolygon(wx, wy, tri)) return 0;
        for (let k = 0; k < 3; k++) {
          const a = tri[k], b = tri[(k + 1) % 3];
          minD = Math.min(minD, pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y));
        }
      }
      const rDot = Math.max(tol, getWiringEffectiveDotRadius(ent));
      const p0 = ent.points[0];
      const pEnd = ent.points[ent.points.length - 1];
      const dEnd = Math.min(Math.hypot(wx - p0.x, wy - p0.y), !ent.arrowTriangle ? Math.hypot(wx - pEnd.x, wy - pEnd.y) : Infinity);
      if (dEnd <= rDot) minD = Math.min(minD, dEnd);
      if (minD <= Math.max(tol, rDot)) return minD;
    } else if (ent.type === 'circle') {
      const distToEdge = Math.abs(Math.hypot(wx - ent.cx, wy - ent.cy) - ent.r);
      if (distToEdge <= tol) return distToEdge;
    } else if (ent.type === 'ellipse') {
      const d = pointToEllipseDist(wx, wy, ent);
      if (d <= tol) return d;
    } else if (ent.type === 'arc') {
      const halfWWorld = getArcWorldThickness(ent) * 0.5;
      const d = pointToArcDist(wx, wy, ent);
      if (d <= tol + halfWWorld) return Math.max(0, d - halfWWorld);
    } else if (ent.type === 'blockRef') {
      if (isPointOnBlockGeometry(wx, wy, ent, tol)) {
        return 0;
      }
    }
    return null;
  };

  // 1) Primero verificar trazos independientes y vectores de símbolos editables (!ent.groupId / ent.isSymbolGraphic), eligiendo el más cercano
  let bestLoose = null;
  let bestLooseDist = Infinity;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.groupId || !isEntityInteractive(ent)) continue;
    const d = getGraphicHitDistance(ent);
    if (d !== null && d < bestLooseDist - 1e-6) {
      bestLooseDist = d;
      bestLoose = ent;
    }
  }
  if (bestLoose) return bestLoose;

  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.groupId || ent.type !== 'fill' || !isEntityInteractive(ent)) continue;
    if (ent.shape === 'circle' && Math.hypot(wx - ent.cx, wy - ent.cy) <= ent.r) return ent;
    if (ent.shape !== 'circle' && pointInPolygon(wx, wy, ent.points)) return ent;
  }

  // 2) Verificar casillas de texto de tablas (cellBox) y cuadros de imagen (imageFrame)
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!isEntityInteractive(ent)) continue;
    if (ent.type === 'text' && ent.cellBox && typeof ent.cellBox.x === 'number') {
      const cb = ent.cellBox;
      if (wx >= cb.x && wx <= cb.x + cb.w && wy >= cb.y && wy <= cb.y + cb.h) {
        return ent;
      }
    }
  }
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!isEntityInteractive(ent)) continue;
    if (ent.type === 'imageFrame') {
      const fg = getImageFrameFooterGeometry(ent);
      const minY = fg ? fg.boxY : ent.y;
      if (wx >= ent.x && wx <= ent.x + ent.w && wy >= minY && wy <= ent.y + ent.h) {
        return ent;
      }
    }
  }

  // 3) Finalmente buscar trazos agrupados (bordes de tablas, dibujos pegados con groupId) y rellenos agrupados
  let bestGrouped = null;
  let bestGroupedDist = Infinity;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!ent.groupId || !isEntityInteractive(ent)) continue;
    const d = getGraphicHitDistance(ent);
    if (d !== null && d < bestGroupedDist - 1e-6) {
      bestGroupedDist = d;
      bestGrouped = ent;
    }
  }
  if (bestGrouped) return bestGrouped;

  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!ent.groupId || ent.type !== 'fill' || !isEntityInteractive(ent)) continue;
    if (ent.shape === 'circle' && Math.hypot(wx - ent.cx, wy - ent.cy) <= ent.r) return ent;
    if (ent.shape !== 'circle' && pointInPolygon(wx, wy, ent.points)) return ent;
  }
  return null;
}

function isPointOnBlockGeometry(wx, wy, ent, tol) {
  const segs = transformBlockLines(ent);
  for (const s of segs) {
    if (pointToSegmentDist(wx, wy, s.x1, s.y1, s.x2, s.y2) <= tol) return true;
  }
  const circles = transformBlockCircles(ent);
  for (const c of circles) {
    if (Math.abs(Math.hypot(wx - c.cx, wy - c.cy) - c.r) <= tol) return true;
  }
  const ellipses = transformBlockEllipses(ent);
  for (const el of ellipses) {
    if (pointToEllipseDist(wx, wy, el) <= tol) return true;
  }
  const fills = transformBlockFills(ent);
  for (const f of fills) {
    if (f.shape === 'circle' && Math.hypot(wx - f.cx, wy - f.cy) <= f.r) return true;
    if (f.shape === 'polygon' && pointInPolygon(wx, wy, f.points)) return true;
  }
  const texts = transformBlockTexts(ent);
  for (const t of texts) {
    const tb = getTextEntityBox(t);
    if (pointInPolygon(wx, wy, tb.corners)) return true;
  }
  return false;
}

function findHoveredBlockAt(wx, wy) {
  const tol = 8 / state.pixelsPerMeter;
  // 1) Priorizar si el puntero toca directamente cualquier trazo, círculo, relleno o texto de un bloque
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type !== 'blockRef' || !isEntityVisible(ent)) continue;
    if (isPointOnBlockGeometry(wx, wy, ent, tol)) {
      const blk = findBlockDefById(ent.blockId);
      return blk ? { ent, blk } : null;
    }
  }
  // 2) Si el puntero está dentro del área envolvente del bloque, elegir el bloque más compacto bajo el cursor
  let bestMatch = null;
  let bestArea = Infinity;
  const boxTol = 6 / state.pixelsPerMeter;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type !== 'blockRef' || !isEntityVisible(ent)) continue;
    const target = getEntityWiringTarget(ent);
    if (!target) continue;
    if (wx >= target.minX - boxTol && wx <= target.maxX + boxTol &&
      wy >= target.minY - boxTol && wy <= target.maxY + boxTol) {
      const area = Math.max(0.001, target.maxX - target.minX) * Math.max(0.001, target.maxY - target.minY);
      if (area < bestArea) {
        const blk = findBlockDefById(ent.blockId);
        if (blk) {
          bestArea = area;
          bestMatch = { ent, blk };
        }
      }
    }
  }
  return bestMatch;
}

function hideBlockHoverTooltip() {
  if (blockHoverTooltip && blockHoverTooltip.style.display !== 'none') {
    blockHoverTooltip.style.display = 'none';
  }
}

function updateBlockHoverTooltip(sx, sy, isOverCanvas) {
  if (!blockHoverTooltip) return;
  const cssW = getCanvasCssWidth();
  const cssH = getCanvasCssHeight();
  if (!isOverCanvas ||
    sx < 0 || sy < 0 || sx > cssW || sy > cssH ||
    state.isPanning ||
    state.selectionBox ||
    (state.directBodyDrag && state.directBodyDrag.isDragging) ||
    state.activeTool === 'placeBlock') {
    hideBlockHoverTooltip();
    return;
  }

  const hovered = findHoveredBlockAt(state.mouseWorld.x, state.mouseWorld.y);
  if (!hovered) {
    hideBlockHoverTooltip();
    return;
  }

  blockHoverTooltip.innerHTML = `${msIcon('deployed_code', 'ms-sm')} <span>${escapeHtml(hovered.blk.name)}</span>`;
  blockHoverTooltip.style.display = 'flex';

  const tw = blockHoverTooltip.offsetWidth || 120;
  const th = blockHoverTooltip.offsetHeight || 26;
  const posX = Math.max(8, Math.min(cssW - tw - 8, sx + 14));
  const posY = sy - th - 10 >= 8 ? sy - th - 10 : Math.min(cssH - th - 8, sy + 18);
  blockHoverTooltip.style.left = `${posX}px`;
  blockHoverTooltip.style.top = `${posY}px`;
}

function selectEntitiesInBox(x1, y1, x2, y2, additive) {
  if (!additive) state.selectedIds.clear();
  const minX = Math.min(x1, x2);
  const maxX = Math.max(x1, x2);
  const minY = Math.min(y1, y2);
  const maxY = Math.max(y1, y2);
  const isCrossing = x2 < x1; // Derecha a izquierda = captura con tocar

  for (const ent of state.entities) {
    if (!isEntityInteractive(ent)) continue;
    if (ent.type === 'text') {
      const tb = getTextEntityBox(ent);
      const inWin = (tb.minX >= minX && tb.maxX <= maxX && tb.minY >= minY && tb.maxY <= maxY);
      if (!isCrossing) {
        if (inWin) state.selectedIds.add(ent.id);
      } else {
        const overlaps = !(tb.maxX < minX || tb.minX > maxX || tb.maxY < minY || tb.minY > maxY);
        if (overlaps) state.selectedIds.add(ent.id);
      }
      continue;
    }

    if (ent.type === 'imageFrame') {
      const ex1 = ent.x, ey1 = ent.y, ex2 = ent.x + ent.w, ey2 = ent.y + ent.h;
      const inWin = (ex1 >= minX && ex2 <= maxX && ey1 >= minY && ey2 <= maxY);
      if (!isCrossing) {
        if (inWin) state.selectedIds.add(ent.id);
      } else {
        const overlaps = !(ex2 < minX || ex1 > maxX || ey2 < minY || ey1 > maxY);
        if (overlaps) state.selectedIds.add(ent.id);
      }
      continue;
    }

    if (ent.type === 'circle') {
      const inWindow = (ent.cx - ent.r >= minX && ent.cx + ent.r <= maxX &&
        ent.cy - ent.r >= minY && ent.cy + ent.r <= maxY);
      if (!isCrossing) {
        if (inWindow) state.selectedIds.add(ent.id);
      } else {
        const closestX = Math.max(minX, Math.min(ent.cx, maxX));
        const closestY = Math.max(minY, Math.min(ent.cy, maxY));
        const touchesBox = Math.hypot(ent.cx - closestX, ent.cy - closestY) <= ent.r;
        if (touchesBox) state.selectedIds.add(ent.id);
      }
      continue;
    }

    if (ent.type === 'ellipse') {
      const eb = getEllipseBounds(ent);
      const inWindow = (eb.minX >= minX && eb.maxX <= maxX && eb.minY >= minY && eb.maxY <= maxY);
      if (!isCrossing) {
        if (inWindow) state.selectedIds.add(ent.id);
      } else {
        const pts = sampleEllipsePoints(ent, 48);
        let touches = pointInEllipse(Math.max(minX, Math.min(ent.cx, maxX)), Math.max(minY, Math.min(ent.cy, maxY)), ent);
        if (!touches) {
          for (let i = 0; i < pts.length; i++) {
            const a = pts[i], b = pts[(i + 1) % pts.length];
            if (segmentIntersectsRect(a.x, a.y, b.x, b.y, minX, minY, maxX, maxY)) {
              touches = true;
              break;
            }
          }
        }
        if (touches) state.selectedIds.add(ent.id);
      }
      continue;
    }

    if (ent.type === 'fill') {
      if (ent.shape === 'circle') {
        const inWindow = (ent.cx - ent.r >= minX && ent.cx + ent.r <= maxX &&
          ent.cy - ent.r >= minY && ent.cy + ent.r <= maxY);
        if (!isCrossing) {
          if (inWindow) state.selectedIds.add(ent.id);
        } else {
          const closestX = Math.max(minX, Math.min(ent.cx, maxX));
          const closestY = Math.max(minY, Math.min(ent.cy, maxY));
          if (Math.hypot(ent.cx - closestX, ent.cy - closestY) <= ent.r) state.selectedIds.add(ent.id);
        }
      } else if (ent.points && ent.points.length >= 3) {
        const allInside = ent.points.every(p => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
        if (!isCrossing) {
          if (allInside) state.selectedIds.add(ent.id);
        } else {
          let anyTouch = allInside;
          for (let i = 0; i < ent.points.length && !anyTouch; i++) {
            const a = ent.points[i];
            const b = ent.points[(i + 1) % ent.points.length];
            if (segmentIntersectsRect(a.x, a.y, b.x, b.y, minX, minY, maxX, maxY)) anyTouch = true;
          }
          if (anyTouch) state.selectedIds.add(ent.id);
        }
      }
      continue;
    }

    if (ent.type === 'arc') {
      const ag = computeArcGeometry(ent);
      if (ag) {
        const inWindow = (ag.minX >= minX && ag.maxX <= maxX && ag.minY >= minY && ag.maxY <= maxY);
        if (!isCrossing) {
          if (inWindow) state.selectedIds.add(ent.id);
        } else {
          let anyTouch = inWindow;
          const pts = sampleArcPoints(ag, 32);
          for (let i = 0; i < pts.length - 1 && !anyTouch; i++) {
            if (segmentIntersectsRect(pts[i].x, pts[i].y, pts[i + 1].x, pts[i + 1].y, minX, minY, maxX, maxY)) {
              anyTouch = true;
            }
          }
          if (anyTouch) state.selectedIds.add(ent.id);
        }
      }
      continue;
    }

    if (ent.type === 'arrow') {
      const ag = computeArrowGeometry(ent);
      const pts = ag ? [
        { x: ag.shaft.x1, y: ag.shaft.y1 },
        ...ag.triangle
      ] : [{ x: ent.x1, y: ent.y1 }, { x: ent.x2, y: ent.y2 }];
      const allInside = pts.every(p => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      if (!isCrossing) {
        if (allInside) state.selectedIds.add(ent.id);
      } else {
        let anyTouch = allInside || segmentIntersectsRect(ent.x1, ent.y1, ent.x2, ent.y2, minX, minY, maxX, maxY);
        if (ag && !anyTouch) {
          for (let k = 0; k < 3 && !anyTouch; k++) {
            const a = ag.triangle[k], b = ag.triangle[(k + 1) % 3];
            if (segmentIntersectsRect(a.x, a.y, b.x, b.y, minX, minY, maxX, maxY)) anyTouch = true;
          }
        }
        if (anyTouch) state.selectedIds.add(ent.id);
      }
      continue;
    }

    if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      const allInside = ent.points.every(p => p.x >= minX && p.x <= maxX && p.y >= minY && p.y <= maxY);
      if (!isCrossing) {
        if (allInside) state.selectedIds.add(ent.id);
      } else {
        let anyTouch = allInside;
        for (let i = 0; i < ent.points.length - 1 && !anyTouch; i++) {
          const a = ent.points[i];
          const b = ent.points[i + 1];
          if (segmentIntersectsRect(a.x, a.y, b.x, b.y, minX, minY, maxX, maxY)) anyTouch = true;
        }
        if (anyTouch) state.selectedIds.add(ent.id);
      }
      continue;
    }

    const segs = ent.type === 'line' ? [ent] : transformBlockLines(ent);
    const circles = ent.type === 'blockRef' ? transformBlockCircles(ent) : [];
    if (segs.length === 0 && circles.length === 0) continue;

    if (!isCrossing) {
      const allSegsInside = segs.every(s =>
        s.x1 >= minX && s.x1 <= maxX && s.y1 >= minY && s.y1 <= maxY &&
        s.x2 >= minX && s.x2 <= maxX && s.y2 >= minY && s.y2 <= maxY
      );
      const allCircsInside = circles.every(c =>
        c.cx - c.r >= minX && c.cx + c.r <= maxX && c.cy - c.r >= minY && c.cy + c.r <= maxY
      );
      if (allSegsInside && allCircsInside) state.selectedIds.add(ent.id);
    } else {
      const anySegTouch = segs.some(s => segmentIntersectsRect(s.x1, s.y1, s.x2, s.y2, minX, minY, maxX, maxY));
      const anyCircTouch = circles.some(c => {
        const closestX = Math.max(minX, Math.min(c.cx, maxX));
        const closestY = Math.max(minY, Math.min(c.cy, maxY));
        return Math.hypot(c.cx - closestX, c.cy - closestY) <= c.r;
      });
      if (anySegTouch || anyCircTouch) state.selectedIds.add(ent.id);
    }
  }
  updateStatusUI();
  if (typeof updateVistaTableQuickBarUI === 'function') updateVistaTableQuickBarUI();
}

function segmentIntersectsRect(x1, y1, x2, y2, minX, minY, maxX, maxY) {
  if ((x1 >= minX && x1 <= maxX && y1 >= minY && y1 <= maxY) ||
    (x2 >= minX && x2 <= maxX && y2 >= minY && y2 <= maxY)) {
    return true;
  }
  return (
    segmentsIntersect(x1, y1, x2, y2, minX, minY, maxX, minY) ||
    segmentsIntersect(x1, y1, x2, y2, maxX, minY, maxX, maxY) ||
    segmentsIntersect(x1, y1, x2, y2, maxX, maxY, minX, maxY) ||
    segmentsIntersect(x1, y1, x2, y2, minX, maxY, minX, minY)
  );
}

function segmentsIntersect(ax, ay, bx, by, cx, cy, dx, dy) {
  const ccw = (p1x, p1y, p2x, p2y, p3x, p3y) =>
    (p3y - p1y) * (p2x - p1x) > (p2y - p1y) * (p3x - p1x);
  return (
    ccw(ax, ay, cx, cy, dx, dy) !== ccw(bx, by, cx, cy, dx, dy) &&
    ccw(ax, ay, bx, by, cx, cy) !== ccw(ax, ay, bx, by, dx, dy)
  );
}

