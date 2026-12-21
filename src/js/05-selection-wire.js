// =========================================================================
// 6. GEOMETRÍA AUXILIAR, DETECCIÓN DE ÁREAS CERRADAS (FILL), SELECCIÓN
// =========================================================================
function getWallThickness() {
  const v = parseFloat(document.getElementById('wallThicknessInput').value);
  return isNaN(v) || v <= 0 ? 0.15 : v;
}

function buildDoubleWallSegments(x1, y1, x2, y2, thickness) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 0.001) return [];
  const nx = (-dy / len) * (thickness / 2);
  const ny = (dx / len) * (thickness / 2);

  const ax1 = roundCoord(x1 + nx), ay1 = roundCoord(y1 + ny);
  const ax2 = roundCoord(x2 + nx), ay2 = roundCoord(y2 + ny);
  const bx1 = roundCoord(x1 - nx), by1 = roundCoord(y1 - ny);
  const bx2 = roundCoord(x2 - nx), by2 = roundCoord(y2 - ny);

  return [
    { x1: ax1, y1: ay1, x2: ax2, y2: ay2 },
    { x1: bx1, y1: by1, x2: bx2, y2: by2 },
    { x1: ax1, y1: ay1, x2: bx1, y2: by1 },
    { x1: ax2, y1: ay2, x2: bx2, y2: by2 }
  ];
}

function pointToSegmentDist(px, py, x1, y1, x2, y2) {
  const l2 = (x2 - x1) ** 2 + (y2 - y1) ** 2;
  if (l2 === 0) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * (x2 - x1) + (py - y1) * (y2 - y1)) / l2;
  t = Math.max(0, Math.min(1, t));
  return Math.hypot(px - (x1 + t * (x2 - x1)), py - (y1 + t * (y2 - y1)));
}

function pointInPolygon(px, py, pts) {
  if (!pts || pts.length < 3) return false;
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const xi = pts[i].x, yi = pts[i].y;
    const xj = pts[j].x, yj = pts[j].y;
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function polygonSignedArea(pts) {
  let area = 0;
  for (let i = 0; i < pts.length; i++) {
    const j = (i + 1) % pts.length;
    area += pts[i].x * pts[j].y - pts[j].x * pts[i].y;
  }
  return area / 2;
}

// Intersección exacta entre dos segmentos AB y CD (incluyendo T-junctions)
function computeSegmentIntersection(ax, ay, bx, by, cx, cy, dx, dy) {
  const rX = bx - ax, rY = by - ay;
  const sX = dx - cx, sY = dy - cy;
  const denom = rX * sY - rY * sX;
  if (Math.abs(denom) < 1e-9) return null;
  const qpX = cx - ax, qpY = cy - ay;
  const t = (qpX * sY - qpY * sX) / denom;
  const u = (qpX * rY - qpY * rX) / denom;
  const eps = -1e-4;
  if (t >= eps && t <= 1 - eps && u >= eps && u <= 1 - eps) {
    const tc = Math.max(0, Math.min(1, t));
    return {
      x: roundCoord(ax + tc * rX),
      y: roundCoord(ay + tc * rY),
      t: tc,
      u: Math.max(0, Math.min(1, u))
    };
  }
  return null;
}

// Encuentra el polígono cerrado mínimo que encierra el punto (wx, wy) usando grafo planar
function findMinimalEnclosingPolygon(wx, wy) {
  const rawSegs = getAllExpandedSegments(false).filter(
    s => isLayerVisible(s.layer) && Math.hypot(s.x2 - s.x1, s.y2 - s.y1) > 1e-4
  );
  if (rawSegs.length < 3) return null;

  // 1) Subdividir segmentos en todos sus puntos de intersección o contacto T
  const splitParams = rawSegs.map(() => [0, 1]);
  for (let i = 0; i < rawSegs.length; i++) {
    const a = rawSegs[i];
    for (let j = i + 1; j < rawSegs.length; j++) {
      const b = rawSegs[j];
      const inter = computeSegmentIntersection(a.x1, a.y1, a.x2, a.y2, b.x1, b.y1, b.x2, b.y2);
      if (inter) {
        splitParams[i].push(inter.t);
        splitParams[j].push(inter.u);
      }
      // También verificar si extremos de A caen sobre el interior de B o viceversa
      const checkProj = (px, py, sx1, sy1, sx2, sy2) => {
        const l2 = (sx2 - sx1) ** 2 + (sy2 - sy1) ** 2;
        if (l2 < 1e-8) return null;
        const t = ((px - sx1) * (sx2 - sx1) + (py - sy1) * (sy2 - sy1)) / l2;
        if (t > 0.001 && t < 0.999) {
          const dist = Math.hypot(px - (sx1 + t * (sx2 - sx1)), py - (sy1 + t * (sy2 - sy1)));
          if (dist < 0.002) return t;
        }
        return null;
      };
      const tb1 = checkProj(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2);
      if (tb1 !== null) splitParams[j].push(tb1);
      const tb2 = checkProj(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2);
      if (tb2 !== null) splitParams[j].push(tb2);
      const ta1 = checkProj(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2);
      if (ta1 !== null) splitParams[i].push(ta1);
      const ta2 = checkProj(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2);
      if (ta2 !== null) splitParams[i].push(ta2);
    }
  }

  // 2) Crear vértices unificados con tolerancia de soldadura (2 mm)
  const vertices = [];
  const weldTol = 0.002;
  function getVertexId(x, y) {
    for (let i = 0; i < vertices.length; i++) {
      if (Math.hypot(vertices[i].x - x, vertices[i].y - y) <= weldTol) {
        return i;
      }
    }
    vertices.push({ x: roundCoord(x), y: roundCoord(y) });
    return vertices.length - 1;
  }

  const edgeSet = new Set();
  const adj = new Map();
  function addUndirectedEdge(u, v) {
    if (u === v) return;
    const key = u < v ? `${u}_${v}` : `${v}_${u}`;
    if (edgeSet.has(key)) return;
    edgeSet.add(key);
    if (!adj.has(u)) adj.set(u, new Set());
    if (!adj.has(v)) adj.set(v, new Set());
    adj.get(u).add(v);
    adj.get(v).add(u);
  }

  for (let i = 0; i < rawSegs.length; i++) {
    const s = rawSegs[i];
    const ts = splitParams[i].slice().sort((a, b) => a - b);
    const uniqueTs = [ts[0]];
    for (let k = 1; k < ts.length; k++) {
      if (ts[k] - uniqueTs[uniqueTs.length - 1] > 1e-4) {
        uniqueTs.push(ts[k]);
      }
    }
    for (let k = 0; k < uniqueTs.length - 1; k++) {
      const t1 = uniqueTs[k], t2 = uniqueTs[k + 1];
      const u = getVertexId(s.x1 + t1 * (s.x2 - s.x1), s.y1 + t1 * (s.y2 - s.y1));
      const v = getVertexId(s.x1 + t2 * (s.x2 - s.x1), s.y1 + t2 * (s.y2 - s.y1));
      addUndirectedEdge(u, v);
    }
  }

  // 3) Podar ramas abiertas (vértices con grado < 2)
  let changed = true;
  while (changed) {
    changed = false;
    for (const [u, neighbors] of adj.entries()) {
      if (neighbors.size < 2) {
        for (const v of neighbors) {
          adj.get(v).delete(u);
        }
        adj.delete(u);
        changed = true;
      }
    }
  }

  if (adj.size < 3) return null;

  // 4) Ordenar aristas salientes en cada vértice por ángulo
  const sortedOut = new Map();
  for (const [u, neighbors] of adj.entries()) {
    const pu = vertices[u];
    const arr = Array.from(neighbors).map(v => {
      const pv = vertices[v];
      return { v, angle: Math.atan2(pv.y - pu.y, pv.x - pu.x) };
    });
    arr.sort((a, b) => a.angle - b.angle);
    sortedOut.set(u, arr.map(item => item.v));
  }

  // 5) Recorrer caras elementales (half-edges) y buscar la cara mínima que contiene (wx, wy)
  const visitedHalfEdges = new Set();
  let bestPoly = null;
  let bestArea = Infinity;

  for (const [u, outList] of sortedOut.entries()) {
    for (const v of outList) {
      const heKey = `${u}->${v}`;
      if (visitedHalfEdges.has(heKey)) continue;

      const cycle = [];
      let curU = u;
      let curV = v;
      let valid = true;

      while (true) {
        const k = `${curU}->${curV}`;
        if (visitedHalfEdges.has(k)) {
          valid = (curU === u && curV === v);
          break;
        }
        visitedHalfEdges.add(k);
        cycle.push(vertices[curU]);
        if (cycle.length > 2000) {
          valid = false;
          break;
        }

        const neighborsOfV = sortedOut.get(curV);
        if (!neighborsOfV || neighborsOfV.length < 2) {
          valid = false;
          break;
        }
        const idx = neighborsOfV.indexOf(curU);
        if (idx === -1) {
          valid = false;
          break;
        }
        // Para recorrer la cara interior a la izquierda de curU->curV en sentido antihorario,
        // tomamos la arista saliente previa en orden angular (giro más cerrado a la izquierda)
        const nextV = neighborsOfV[(idx - 1 + neighborsOfV.length) % neighborsOfV.length];
        curU = curV;
        curV = nextV;
        if (curU === u && curV === v) break;
      }

      if (valid && cycle.length >= 3) {
        const signedA = polygonSignedArea(cycle);
        if (signedA > 1e-5 && signedA < bestArea) {
          if (pointInPolygon(wx, wy, cycle)) {
            bestArea = signedA;
            bestPoly = cycle;
          }
        }
      }
    }
  }

  return bestPoly ? { points: bestPoly, area: bestArea } : null;
}

function fillClosedAreaAt(wx, wy) {
  // 1) Buscar si el clic está dentro de algún círculo o elipse
  let bestCircle = null;
  let bestCircleArea = Infinity;
  const allCircles = getAllExpandedCircles(false);
  for (const c of allCircles) {
    if (!isLayerVisible(c.layer)) continue;
    if (Math.hypot(wx - c.cx, wy - c.cy) <= c.r) {
      const area = Math.PI * c.r * c.r;
      if (area < bestCircleArea) {
        bestCircleArea = area;
        bestCircle = c;
      }
    }
  }

  let bestEllipse = null;
  let bestEllipseArea = Infinity;
  const allEllipses = getAllExpandedEllipses(false);
  for (const el of allEllipses) {
    if (!isLayerVisible(el.layer)) continue;
    if (pointInEllipse(wx, wy, el)) {
      const area = Math.PI * el.rx * el.ry;
      if (area < bestEllipseArea) {
        bestEllipseArea = area;
        bestEllipse = el;
      }
    }
  }

  // 2) Buscar el polígono cerrado mínimo que encierra el punto
  const polyMatch = findMinimalEnclosingPolygon(wx, wy);

  if (!bestCircle && !bestEllipse && !polyMatch) {
    showToast('⚠️ No se detectó un área cerrada en ese punto. Verifica que las líneas cierren la figura.');
    return;
  }

  const bestClosedArea = Math.min(bestCircleArea, bestEllipseArea, polyMatch ? polyMatch.area : Infinity);
  if (bestEllipse && bestEllipseArea <= bestClosedArea + 1e-9 && bestEllipseArea < bestCircleArea) {
    const newFill = {
      id: uid(),
      type: 'fill',
      shape: 'polygon',
      points: sampleEllipsePoints(bestEllipse, 64).map(p => ({ x: roundCoord(p.x), y: roundCoord(p.y) })),
      layer: state.activeLayer
    };
    attachNewEntityToSymbolsTableIfInside(newFill);
    state.entities.push(newFill);
  } else if (bestCircle && (!polyMatch || bestCircleArea <= polyMatch.area)) {
    const newFill = {
      id: uid(),
      type: 'fill',
      shape: 'circle',
      cx: bestCircle.cx,
      cy: bestCircle.cy,
      r: bestCircle.r,
      layer: state.activeLayer
    };
    attachNewEntityToSymbolsTableIfInside(newFill);
    state.entities.push(newFill);
  } else if (polyMatch) {
    const newFill = {
      id: uid(),
      type: 'fill',
      shape: 'polygon',
      points: polyMatch.points.map(p => ({ x: roundCoord(p.x), y: roundCoord(p.y) })),
      layer: state.activeLayer
    };
    attachNewEntityToSymbolsTableIfInside(newFill);
    state.entities.push(newFill);
  }

  pushHistory();
  showToast('🪣 Área cerrada rellenada de negro');
}

// Triangulación por Ear-Clipping para exportar rellenos poligonales como SOLID nativo en AutoCAD DXF
function triangulatePolygon(points) {
  if (!points || points.length < 3) return [];
  // Limpiar puntos consecutivos duplicados
  const pts = [];
  for (let i = 0; i < points.length; i++) {
    const p = points[i];
    const prev = pts[pts.length - 1];
    if (!prev || Math.hypot(p.x - prev.x, p.y - prev.y) > 1e-5) {
      pts.push({ x: p.x, y: p.y });
    }
  }
  if (pts.length >= 2 && Math.hypot(pts[0].x - pts[pts.length - 1].x, pts[0].y - pts[pts.length - 1].y) <= 1e-5) {
    pts.pop();
  }
  if (pts.length < 3) return [];

  // Asegurar orientación antihoraria (CCW)
  if (polygonSignedArea(pts) < 0) pts.reverse();

  const triangles = [];
  const V = pts.map((_, idx) => idx);

  const isEar = (u, v, w, n, indices) => {
    const A = pts[indices[u]];
    const B = pts[indices[v]];
    const C = pts[indices[w]];
    const cross = (B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x);
    if (cross <= 1e-9) return false;
    for (let p = 0; p < n; p++) {
      if (p === u || p === v || p === w) continue;
      const P = pts[indices[p]];
      // Verificar si P está dentro del triángulo ABC
      const c1 = (B.x - A.x) * (P.y - A.y) - (B.y - A.y) * (P.x - A.x);
      const c2 = (C.x - B.x) * (P.y - B.y) - (C.y - B.y) * (P.x - B.x);
      const c3 = (A.x - C.x) * (P.y - C.y) - (A.y - C.y) * (P.x - C.x);
      if (c1 >= -1e-8 && c2 >= -1e-8 && c3 >= -1e-8) return false;
    }
    return true;
  };

  let n = V.length;
  let count = 2 * n;
  let v = n - 1;
  while (n > 2) {
    if (count-- <= 0) break;
    let u = v;
    if (n <= u) u = 0;
    v = u + 1;
    if (n <= v) v = 0;
    let w = v + 1;
    if (n <= w) w = 0;

    if (isEar(u, v, w, n, V)) {
      triangles.push([pts[V[u]], pts[V[v]], pts[V[w]]]);
      V.splice(v, 1);
      n--;
      count = 2 * n;
    }
  }
  return triangles;
}

function getWiringGap() {
  const v = parseFloat(document.getElementById('wiringGapInput').value);
  return isNaN(v) || v < 0 ? 0.001 : v;
}

function getWiringDotRadius() {
  const v = parseFloat(document.getElementById('wiringDotInput').value);
  return isNaN(v) || v <= 0 ? 0.003 : v;
}

function getWiringCornerRadius() {
  const el = document.getElementById('wiringCornerRadiusInput');
  if (!el) return 0.10;
  const v = parseFloat(String(el.value).replace(',', '.'));
  return isNaN(v) || v < 0 ? 0.10 : v;
}

function normalizeWiringCornerOrder(ord) {
  if (ord === 'hv') return 'hv';
  if (ord === 'direct') return 'direct';
  return 'vh';
}

function getWiringCornerOrderLabel(ord, short = false) {
  const norm = normalizeWiringCornerOrder(ord);
  if (norm === 'hv') return short ? 'H→V' : 'Horizontal → Vertical';
  if (norm === 'direct') return short ? 'Directo' : 'Directo (Elemento → Elemento)';
  return short ? 'V→H' : 'Vertical → Horizontal';
}

function getNextWiringCornerOrder(curr) {
  const norm = normalizeWiringCornerOrder(curr);
  if (norm === 'vh') return 'hv';
  if (norm === 'hv') return 'direct';
  return 'vh';
}

function getWiringCornerOrder() {
  return normalizeWiringCornerOrder(state.wiringCornerOrder);
}

function getActiveWiringCornerOrder() {
  if ((state.activeTool === 'wiring' || state.activeTool === 'wiring2') && state.drawPoints.length > 1) {
    const last = state.drawPoints[state.drawPoints.length - 1];
    if (last && (last.nextOrder === 'hv' || last.nextOrder === 'vh' || last.nextOrder === 'direct')) {
      return last.nextOrder;
    }
  }
  return getWiringCornerOrder();
}

function toggleWiringCornerOrder(showFeedback = true) {
  let nextOrder;
  if ((state.activeTool === 'wiring' || state.activeTool === 'wiring2') && state.drawPoints.length > 1) {
    const last = state.drawPoints[state.drawPoints.length - 1];
    const curr = (last && (last.nextOrder === 'hv' || last.nextOrder === 'vh' || last.nextOrder === 'direct'))
      ? last.nextOrder
      : getWiringCornerOrder();
    nextOrder = getNextWiringCornerOrder(curr);
    if (last) last.nextOrder = nextOrder;
  } else {
    state.wiringCornerOrder = getNextWiringCornerOrder(state.wiringCornerOrder);
    nextOrder = state.wiringCornerOrder;
    const sel = document.getElementById('wiringCornerOrderSelect');
    if (sel) sel.value = state.wiringCornerOrder;
  }
  updateHudInstruction();
  if (typeof updateStatusUI === 'function') updateStatusUI();
  if (showFeedback) {
    const lbl = getWiringCornerOrderLabel(nextOrder, false);
    showToast(`Orientación de cableado: ${lbl} (Tab / T cambia)`, 'cable');
  }
}

// Obtiene la geometría y caja envolvente de un bloque (o entidad) bajo el cursor para la herramienta Cableado
function getEntityWiringTarget(ent) {
  if (ent.type === 'blockRef') {
    const segs = transformBlockLines(ent);
    const circles = transformBlockCircles(ent);
    const fills = transformBlockFills(ent);
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    segs.forEach(s => {
      minX = Math.min(minX, s.x1, s.x2);
      minY = Math.min(minY, s.y1, s.y2);
      maxX = Math.max(maxX, s.x1, s.x2);
      maxY = Math.max(maxY, s.y1, s.y2);
    });
    circles.forEach(c => {
      minX = Math.min(minX, c.cx - c.r);
      minY = Math.min(minY, c.cy - c.r);
      maxX = Math.max(maxX, c.cx + c.r);
      maxY = Math.max(maxY, c.cy + c.r);
    });
    fills.forEach(f => {
      if (f.shape === 'circle') {
        minX = Math.min(minX, f.cx - f.r);
        minY = Math.min(minY, f.cy - f.r);
        maxX = Math.max(maxX, f.cx + f.r);
        maxY = Math.max(maxY, f.cy + f.r);
      } else if (f.points) {
        f.points.forEach(p => {
          minX = Math.min(minX, p.x);
          minY = Math.min(minY, p.y);
          maxX = Math.max(maxX, p.x);
          maxY = Math.max(maxY, p.y);
        });
      }
    });
    const texts = transformBlockTexts(ent);
    texts.forEach(t => {
      const tb = getTextEntityBox(t);
      minX = Math.min(minX, tb.minX);
      minY = Math.min(minY, tb.minY);
      maxX = Math.max(maxX, tb.maxX);
      maxY = Math.max(maxY, tb.maxY);
    });
    if (!isFinite(minX)) {
      minX = maxX = ent.x;
      minY = maxY = ent.y;
    }
    return {
      entityId: ent.id,
      isBlock: true,
      cx: roundCoord((minX + maxX) / 2),
      cy: roundCoord((minY + maxY) / 2),
      minX, minY, maxX, maxY,
      segs, circles
    };
  } else if (ent.type === 'circle') {
    return {
      entityId: ent.id,
      isBlock: false,
      cx: ent.cx,
      cy: ent.cy,
      minX: ent.cx - ent.r,
      minY: ent.cy - ent.r,
      maxX: ent.cx + ent.r,
      maxY: ent.cy + ent.r,
      segs: [],
      circles: [{ cx: ent.cx, cy: ent.cy, r: ent.r }]
    };
  }
  return null;
}

function findWiringTargetAt(wx, wy) {
  const tol = 14 / state.pixelsPerMeter;
  // 1) Priorizar bloques insertados (blockRef)
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type !== 'blockRef') continue;
    const target = getEntityWiringTarget(ent);
    if (!target) continue;
    if (wx >= target.minX - tol && wx <= target.maxX + tol &&
      wy >= target.minY - tol && wy <= target.maxY + tol) {
      return target;
    }
  }
  // 2) También permitir círculos individuales si se usan como luminarias/símbolos
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type === 'circle') {
      if (Math.hypot(wx - ent.cx, wy - ent.cy) <= ent.r + tol) {
        return getEntityWiringTarget(ent);
      }
    }
  }
  return null;
}

// Detecta el objeto del plano (bloque, círculo, relleno, polígono cerrado o trazo) para la herramienta Cota
function findCotaTargetAt(wx, wy, allowPolygonLookup = false) {
  const tol = 14 / Math.max(0.05, state.pixelsPerMeter || 70);
  const hitTol = tol * 0.75;
  const isCotaEnt = (ent) => Boolean(ent && ent.groupId && String(ent.groupId).startsWith('grp_cota_'));

  // 1) Priorizar bloques insertados (blockRef), con filtro rápido de distancia antes de transformar geometría
  let bestBlock = null;
  let bestBlockArea = Infinity;
  let bestDirectHit = false;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type !== 'blockRef' || isCotaEnt(ent)) continue;
    const blk = findBlockDefById(ent.blockId);
    if (blk && typeof blk.width === 'number' && typeof blk.height === 'number') {
      const maxR = Math.hypot(
        Math.abs(blk.width * (ent.scaleX || 1)),
        Math.abs(blk.height * (ent.scaleY || 1))
      ) + tol * 2;
      if (Math.abs(wx - ent.x) > maxR || Math.abs(wy - ent.y) > maxR) continue;
    }
    const target = getEntityWiringTarget(ent);
    if (!target) continue;
    const insideBox = (wx >= target.minX - tol && wx <= target.maxX + tol &&
      wy >= target.minY - tol && wy <= target.maxY + tol);
    if (!insideBox) continue;
    let directHit = false;
    if (target.segs) {
      for (const s of target.segs) {
        if (pointToSegmentDist(wx, wy, s.x1, s.y1, s.x2, s.y2) <= hitTol) {
          directHit = true;
          break;
        }
      }
    }
    if (!directHit && target.circles) {
      for (const c of target.circles) {
        if (Math.abs(Math.hypot(wx - c.cx, wy - c.cy) - c.r) <= hitTol) {
          directHit = true;
          break;
        }
      }
    }
    const area = Math.max(1e-6, (target.maxX - target.minX) * (target.maxY - target.minY));
    if ((directHit && !bestDirectHit) || (directHit === bestDirectHit && area < bestBlockArea)) {
      bestDirectHit = directHit;
      bestBlockArea = area;
      bestBlock = target;
    }
  }
  if (bestBlock) return bestBlock;

  // 2) Círculos individuales
  let bestCircle = null;
  let bestCircleArea = Infinity;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type !== 'circle' || isCotaEnt(ent)) continue;
    if (Math.hypot(wx - ent.cx, wy - ent.cy) <= ent.r + tol) {
      const area = Math.PI * ent.r * ent.r;
      if (area < bestCircleArea) {
        bestCircleArea = area;
        bestCircle = getEntityWiringTarget(ent);
      }
    }
  }
  if (bestCircle) return bestCircle;

  // 3) Rellenos (fills)
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (ent.type !== 'fill' || isCotaEnt(ent)) continue;
    if (ent.shape === 'circle' && Math.hypot(wx - ent.cx, wy - ent.cy) <= ent.r + tol * 0.5) {
      return {
        entityId: ent.id,
        isBlock: false,
        cx: roundCoord(ent.cx),
        cy: roundCoord(ent.cy),
        minX: roundCoord(ent.cx - ent.r),
        minY: roundCoord(ent.cy - ent.r),
        maxX: roundCoord(ent.cx + ent.r),
        maxY: roundCoord(ent.cy + ent.r)
      };
    } else if (ent.shape !== 'circle' && ent.points && ent.points.length >= 3 && pointInPolygon(wx, wy, ent.points)) {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      ent.points.forEach(p => {
        minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
      });
      return {
        entityId: ent.id,
        isBlock: false,
        cx: roundCoord((minX + maxX) * 0.5),
        cy: roundCoord((minY + maxY) * 0.5),
        minX: roundCoord(minX), minY: roundCoord(minY),
        maxX: roundCoord(maxX), maxY: roundCoord(maxY)
      };
    }
  }

  // 4) Polígono cerrado de líneas (solo al hacer clic y si existen al menos 3 líneas sueltas en el plano)
  const polyToTarget = (poly) => {
    if (!poly || !poly.points || poly.points.length < 3) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    poly.points.forEach(p => {
      minX = Math.min(minX, p.x); minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x); maxY = Math.max(maxY, p.y);
    });
    return {
      entityId: null,
      isBlock: false,
      cx: roundCoord((minX + maxX) * 0.5),
      cy: roundCoord((minY + maxY) * 0.5),
      minX: roundCoord(minX), minY: roundCoord(minY),
      maxX: roundCoord(maxX), maxY: roundCoord(maxY)
    };
  };

  let looseLineCount = 0;
  if (allowPolygonLookup) {
    for (let i = 0; i < state.entities.length; i++) {
      const el = state.entities[i];
      if (el.type === 'line' && !isCotaEnt(el)) {
        looseLineCount++;
        if (looseLineCount >= 3) break;
      }
    }
    if (looseLineCount >= 3) {
      const directPoly = findMinimalEnclosingPolygon(wx, wy);
      if (directPoly) return polyToTarget(directPoly);
    }
  }

  // 5) Líneas o textos individuales / agrupados (sin re-evaluar bloques ya descartados)
  let hit = null;
  let bestLineDist = hitTol;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (isCotaEnt(ent)) continue;
    if (ent.type === 'line') {
      const minX = Math.min(ent.x1, ent.x2) - bestLineDist;
      const maxX = Math.max(ent.x1, ent.x2) + bestLineDist;
      const minY = Math.min(ent.y1, ent.y2) - bestLineDist;
      const maxY = Math.max(ent.y1, ent.y2) + bestLineDist;
      if (wx < minX || wx > maxX || wy < minY || wy > maxY) continue;
      const d = pointToSegmentDist(wx, wy, ent.x1, ent.y1, ent.x2, ent.y2);
      if (d <= bestLineDist) {
        bestLineDist = d;
        hit = ent;
      }
    } else if (!hit && ent.type === 'text' && !ent.cellBox) {
      const tb = getTextEntityBox(ent);
      if (wx >= tb.minX - hitTol && wx <= tb.maxX + hitTol &&
        wy >= tb.minY - hitTol && wy <= tb.maxY + hitTol) {
        hit = ent;
      }
    }
  }

  if (hit) {
    if (hit.groupId) {
      const members = state.entities.filter(el => el.groupId === hit.groupId);
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      members.forEach(m => {
        if (m.type === 'line') {
          minX = Math.min(minX, m.x1, m.x2); minY = Math.min(minY, m.y1, m.y2);
          maxX = Math.max(maxX, m.x1, m.x2); maxY = Math.max(maxY, m.y1, m.y2);
        } else if (m.type === 'circle') {
          minX = Math.min(minX, m.cx - m.r); minY = Math.min(minY, m.cy - m.r);
          maxX = Math.max(maxX, m.cx + m.r); maxY = Math.max(maxY, m.cy + m.r);
        } else if (m.type === 'text') {
          const tb = getTextEntityBox(m);
          minX = Math.min(minX, tb.minX); minY = Math.min(minY, tb.minY);
          maxX = Math.max(maxX, tb.maxX); maxY = Math.max(maxY, tb.maxY);
        }
      });
      if (isFinite(minX)) {
        return {
          entityId: hit.id,
          isBlock: false,
          cx: roundCoord((minX + maxX) * 0.5),
          cy: roundCoord((minY + maxY) * 0.5),
          minX: roundCoord(minX), minY: roundCoord(minY),
          maxX: roundCoord(maxX), maxY: roundCoord(maxY)
        };
      }
    }
    if (hit.type === 'line') {
      if (allowPolygonLookup && looseLineCount >= 3) {
        const dx = hit.x2 - hit.x1;
        const dy = hit.y2 - hit.y1;
        const len = Math.hypot(dx, dy);
        if (len > 1e-4) {
          const nx = -dy / len;
          const ny = dx / len;
          const mx = (hit.x1 + hit.x2) * 0.5;
          const my = (hit.y1 + hit.y2) * 0.5;
          const eps = Math.min(0.02, Math.max(0.002, len * 0.1));
          const pA = findMinimalEnclosingPolygon(mx + nx * eps, my + ny * eps);
          const pB = findMinimalEnclosingPolygon(mx - nx * eps, my - ny * eps);
          const chosen = (pA && pB) ? (pA.area <= pB.area ? pA : pB) : (pA || pB);
          if (chosen) return polyToTarget(chosen);
        }
      }
      const minX = Math.min(hit.x1, hit.x2);
      const maxX = Math.max(hit.x1, hit.x2);
      const minY = Math.min(hit.y1, hit.y2);
      const maxY = Math.max(hit.y1, hit.y2);
      return {
        entityId: hit.id,
        isBlock: false,
        cx: roundCoord((minX + maxX) * 0.5),
        cy: roundCoord((minY + maxY) * 0.5),
        minX: roundCoord(minX), minY: roundCoord(minY),
        maxX: roundCoord(maxX), maxY: roundCoord(maxY)
      };
    }
    if (hit.type === 'text') {
      const tb = getTextEntityBox(hit);
      return {
        entityId: hit.id,
        isBlock: false,
        cx: roundCoord((tb.minX + tb.maxX) * 0.5),
        cy: roundCoord((tb.minY + tb.maxY) * 0.5),
        minX: roundCoord(tb.minX), minY: roundCoord(tb.minY),
        maxX: roundCoord(tb.maxX), maxY: roundCoord(tb.maxY)
      };
    }
  }
  return null;
}

function getCotaCrosshairArms(target) {
  const unitScale = state.workspaceMode === 'vista' ? 100 : 1;
  const hw = Math.max(0, ((target.maxX - target.minX) || 0) * 0.5);
  const hh = Math.max(0, ((target.maxY - target.minY) || 0) * 0.5);
  const maxHalf = Math.max(hw, hh);
  const overshoot = Math.max(0.025 * unitScale, Math.min(0.14 * unitScale, maxHalf * 0.45));
  return {
    armX: Math.max(0.05 * unitScale, hw + overshoot),
    armY: Math.max(0.05 * unitScale, hh + overshoot)
  };
}

function buildCotaCrosshairSegments(target, layer = 'MUROS', groupId = null) {
  const { armX, armY } = getCotaCrosshairArms(target);
  const base = groupId ? { layer, groupId } : { layer };
  return [
    {
      id: uid(),
      type: 'line',
      x1: roundCoord(target.cx - armX),
      y1: roundCoord(target.cy),
      x2: roundCoord(target.cx + armX),
      y2: roundCoord(target.cy),
      ...base
    },
    {
      id: uid(),
      type: 'line',
      x1: roundCoord(target.cx),
      y1: roundCoord(target.cy - armY),
      x2: roundCoord(target.cx),
      y2: roundCoord(target.cy + armY),
      ...base
    }
  ];
}

// Construye los vectores de una Cota completa (+ en ambos centros, líneas de proyección con flecha al +, barra con flechas y texto de medida)
function buildCotaEntities(t1, t2, offsetPt, layer = 'MUROS', groupId = null, cotaSize = 1, textPos = 'center') {
  if (!t1 || !t2 || !offsetPt) return null;
  const dx = t2.cx - t1.cx;
  const dy = t2.cy - t1.cy;
  const absDx = Math.abs(dx);
  const absDy = Math.abs(dy);
  if (Math.hypot(dx, dy) < 1e-4) return null;

  const unitScale = state.workspaceMode === 'vista' ? 100 : 1;
  const sz = (typeof cotaSize === 'number' && !isNaN(cotaSize) && cotaSize > 0) ? cotaSize : 1;
  const resolvedTextPos = textPos === 'outside' ? 'outside' : 'center';
  let isHorizontal;
  if (absDy <= Math.max(0.02 * unitScale, absDx * 0.08)) {
    isHorizontal = true;
  } else if (absDx <= Math.max(0.02 * unitScale, absDy * 0.08)) {
    isHorizontal = false;
  } else {
    const minX = Math.min(t1.cx, t2.cx), maxX = Math.max(t1.cx, t2.cx);
    const minY = Math.min(t1.cy, t2.cy), maxY = Math.max(t1.cy, t2.cy);
    const outY = offsetPt.y > maxY ? (offsetPt.y - maxY) : (offsetPt.y < minY ? (minY - offsetPt.y) : 0);
    const outX = offsetPt.x > maxX ? (offsetPt.x - maxX) : (offsetPt.x < minX ? (minX - offsetPt.x) : 0);
    isHorizontal = outY >= outX;
  }

  let dist = isHorizontal ? absDx : absDy;
  if (dist < 1e-4) {
    isHorizontal = !isHorizontal;
    dist = isHorizontal ? absDx : absDy;
  }
  if (dist < 1e-4) return null;

  const entities = [];
  const baseProps = groupId ? { layer, groupId } : { layer };
  const pushLine = (x1, y1, x2, y2) => {
    entities.push({
      id: uid(),
      type: 'line',
      x1: roundCoord(x1),
      y1: roundCoord(y1),
      x2: roundCoord(x2),
      y2: roundCoord(y2),
      ...baseProps
    });
  };

  // 1) Símbolo + en el centro de cada objeto
  entities.push(...buildCotaCrosshairSegments(t1, layer, groupId));
  entities.push(...buildCotaCrosshairSegments(t2, layer, groupId));

  // 2) Tamaño estándar uniforme (cotaSize = 1 corresponde exactamente a la proporción compacta de 0.5 m)
  let arrowLen = 0.05 * unitScale * sz;
  if (dist < arrowLen * 2.6) {
    arrowLen = Math.max(0.015 * unitScale, dist * 0.18);
  }
  const arrowHalfW = arrowLen * 0.34;
  const extGap = 0.02 * unitScale * sz;
  const extOvershoot = 0.035 * unitScale * sz;
  const extArrowLen = 0.0425 * unitScale * sz;
  const extArrowHalfW = extArrowLen * 0.28;
  const textH = 0.10 * unitScale * sz;
  const textGap = 0.035 * unitScale * sz;

  const decimals = dist < 0.1 * unitScale ? 3 : 2;
  const formatted = Number(dist.toFixed(decimals)).toString();
  const label = `${formatted}${getActiveUnitSuffix()}`;
  const tw = measureWorldTextWidth(label, 'Arial', textH);
  const cotaMeta = groupId ? {
    t1: {
      cx: roundCoord(t1.cx), cy: roundCoord(t1.cy),
      minX: roundCoord(t1.minX), minY: roundCoord(t1.minY),
      maxX: roundCoord(t1.maxX), maxY: roundCoord(t1.maxY)
    },
    t2: {
      cx: roundCoord(t2.cx), cy: roundCoord(t2.cy),
      minX: roundCoord(t2.minX), minY: roundCoord(t2.minY),
      maxX: roundCoord(t2.maxX), maxY: roundCoord(t2.maxY)
    },
    offsetPt: { x: roundCoord(offsetPt.x), y: roundCoord(offsetPt.y) },
    cotaSize: roundCoord(sz),
    textPos: resolvedTextPos,
    layer
  } : null;

  if (isHorizontal) {
    const leftT = t1.cx <= t2.cx ? t1 : t2;
    const rightT = t1.cx <= t2.cx ? t2 : t1;
    const xA = leftT.cx;
    const xB = rightT.cx;
    const dimY = roundCoord(offsetPt.y);
    const refY = (leftT.cy + rightT.cy) * 0.5;
    const sign = dimY >= refY ? 1 : -1;

    for (const t of [leftT, rightT]) {
      const { armY } = getCotaCrosshairArms(t);
      const yTip = t.cy + sign * (armY + extGap);
      const yEnd = dimY + sign * extOvershoot;
      const spanLen = sign * (dimY - yTip);
      if (spanLen >= 0) {
        pushLine(t.cx, yTip, t.cx, yEnd);
        if (spanLen >= extArrowLen * 0.85) {
          const yBack = yTip + sign * extArrowLen;
          pushLine(t.cx, yTip, t.cx - extArrowHalfW, yBack);
          pushLine(t.cx, yTip, t.cx + extArrowHalfW, yBack);
          pushLine(t.cx - extArrowHalfW, yBack, t.cx + extArrowHalfW, yBack);
        }
      } else {
        pushLine(t.cx, t.cy, t.cx, yEnd);
      }
    }

    // Flechas < y > en los extremos de la barra horizontal
    pushLine(xA, dimY, xA + arrowLen, dimY + arrowHalfW);
    pushLine(xA, dimY, xA + arrowLen, dimY - arrowHalfW);
    pushLine(xB, dimY, xB - arrowLen, dimY + arrowHalfW);
    pushLine(xB, dimY, xB - arrowLen, dimY - arrowHalfW);

    // Barra horizontal + texto (en medio de la línea por defecto, o arriba si se eligió 'outside')
    const midX = roundCoord((xA + xB) * 0.5);
    const padX = Math.max(0.025 * unitScale * sz, textH * 0.28);
    const gapHalfX = tw * 0.5 + padX;
    const canBreakH = resolvedTextPos === 'center' && (midX - gapHalfX) > (xA + 0.005 * unitScale) && (midX + gapHalfX) < (xB - 0.005 * unitScale);

    if (canBreakH) {
      pushLine(xA, dimY, midX - gapHalfX, dimY);
      pushLine(midX + gapHalfX, dimY, xB, dimY);
      entities.push({
        id: uid(),
        type: 'text',
        x: roundCoord(midX - tw * 0.5),
        y: roundCoord(dimY - textH * 0.36),
        alignCenterOnX: midX,
        text: label,
        font: 'Arial',
        height: roundCoord(textH),
        rotation: 0,
        ...(cotaMeta ? { cotaMeta } : {}),
        ...baseProps
      });
    } else {
      pushLine(xA, dimY, xB, dimY);
      entities.push({
        id: uid(),
        type: 'text',
        x: roundCoord(midX - tw * 0.5),
        y: roundCoord(dimY + textGap),
        alignCenterOnX: midX,
        text: label,
        font: 'Arial',
        height: roundCoord(textH),
        rotation: 0,
        ...(cotaMeta ? { cotaMeta } : {}),
        ...baseProps
      });
    }
  } else {
    const botT = t1.cy <= t2.cy ? t1 : t2;
    const topT = t1.cy <= t2.cy ? t2 : t1;
    const yA = botT.cy;
    const yB = topT.cy;
    const dimX = roundCoord(offsetPt.x);
    const refX = (botT.cx + topT.cx) * 0.5;
    const sign = dimX >= refX ? 1 : -1;

    for (const t of [botT, topT]) {
      const { armX } = getCotaCrosshairArms(t);
      const xTip = t.cx + sign * (armX + extGap);
      const xEnd = dimX + sign * extOvershoot;
      const spanLen = sign * (dimX - xTip);
      if (spanLen >= 0) {
        pushLine(xTip, t.cy, xEnd, t.cy);
        if (spanLen >= extArrowLen * 0.85) {
          const xBack = xTip + sign * extArrowLen;
          pushLine(xTip, t.cy, xBack, t.cy - extArrowHalfW);
          pushLine(xTip, t.cy, xBack, t.cy + extArrowHalfW);
          pushLine(xBack, t.cy - extArrowHalfW, xBack, t.cy + extArrowHalfW);
        }
      } else {
        pushLine(t.cx, t.cy, xEnd, t.cy);
      }
    }

    // Flechas v y ^ en los extremos de la barra vertical
    pushLine(dimX, yA, dimX - arrowHalfW, yA + arrowLen);
    pushLine(dimX, yA, dimX + arrowHalfW, yA + arrowLen);
    pushLine(dimX, yB, dimX - arrowHalfW, yB - arrowLen);
    pushLine(dimX, yB, dimX + arrowHalfW, yB - arrowLen);

    // Barra vertical + texto (horizontal en medio de la línea por defecto, o rotado a la par si se eligió 'outside')
    const midY = roundCoord((yA + yB) * 0.5);
    const padY = Math.max(0.025 * unitScale * sz, textH * 0.35);
    const gapHalfY = textH * 0.36 + padY;
    const canBreakV = resolvedTextPos === 'center' && (midY - gapHalfY) > (yA + 0.005 * unitScale) && (midY + gapHalfY) < (yB - 0.005 * unitScale);

    if (canBreakV) {
      pushLine(dimX, yA, dimX, midY - gapHalfY);
      pushLine(dimX, midY + gapHalfY, dimX, yB);
      entities.push({
        id: uid(),
        type: 'text',
        x: roundCoord(dimX - tw * 0.5),
        y: roundCoord(midY - textH * 0.36),
        alignCenterOnX: dimX,
        text: label,
        font: 'Arial',
        height: roundCoord(textH),
        rotation: 0,
        ...(cotaMeta ? { cotaMeta } : {}),
        ...baseProps
      });
    } else {
      pushLine(dimX, yA, dimX, yB);
      entities.push({
        id: uid(),
        type: 'text',
        x: roundCoord(dimX - textGap),
        y: roundCoord(midY - tw * 0.5),
        text: label,
        font: 'Arial',
        height: roundCoord(textH),
        rotation: 90,
        ...(cotaMeta ? { cotaMeta } : {}),
        ...baseProps
      });
    }
  }

  return {
    entities,
    dist: roundCoord(dist),
    label,
    isHorizontal,
    cotaSize: roundCoord(sz),
    textPos: resolvedTextPos
  };
}

function isPointInsideOrNearTarget(pt, target, gap) {
  if (!target) return false;
  const effGap = Math.max(0.0005, gap);
  // Si el bloque solo contiene círculos, evaluar distancia radial exacta al borde del círculo
  if ((!target.segs || target.segs.length === 0) && target.circles && target.circles.length > 0) {
    for (const c of target.circles) {
      if (Math.hypot(pt.x - c.cx, pt.y - c.cy) <= c.r + gap) return true;
    }
    return false;
  }
  // Evaluar si el punto está dentro de la caja exacta del bloque + gap
  if (pt.x >= target.minX - gap && pt.x <= target.maxX + gap &&
    pt.y >= target.minY - gap && pt.y <= target.maxY + gap) {
    return true;
  }
  // Verificar distancia a cada línea o círculo del bloque
  if (target.segs) {
    for (const s of target.segs) {
      if (pointToSegmentDist(pt.x, pt.y, s.x1, s.y1, s.x2, s.y2) <= effGap) return true;
    }
  }
  if (target.circles) {
    for (const c of target.circles) {
      if (Math.hypot(pt.x - c.cx, pt.y - c.cy) <= c.r + gap) return true;
    }
  }
  return false;
}

// Encuentra el punto exacto donde el segmento (pFrom -> pTo) sale del borde (+gap) de un elemento
function findExitPointOnSegment(pFrom, pTo, target, gap) {
  if (!target) return { x: pFrom.x, y: pFrom.y };
  const ptAt = (t) => ({
    x: pFrom.x + t * (pTo.x - pFrom.x),
    y: pFrom.y + t * (pTo.y - pFrom.y)
  });
  if (isPointInsideOrNearTarget(pTo, target, gap)) return null;
  if (!isPointInsideOrNearTarget(pFrom, target, gap)) return { x: pFrom.x, y: pFrom.y };

  const steps = 64;
  let lastInsideIdx = 0;
  for (let k = steps - 1; k >= 0; k--) {
    if (isPointInsideOrNearTarget(ptAt(k / steps), target, gap)) {
      lastInsideIdx = k;
      break;
    }
  }
  let lo = lastInsideIdx / steps;
  let hi = Math.min(1, (lastInsideIdx + 1) / steps);
  for (let iter = 0; iter < 16; iter++) {
    const mid = (lo + hi) * 0.5;
    if (isPointInsideOrNearTarget(ptAt(mid), target, gap)) {
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return ptAt(hi);
}

// Genera los vértices ortogonales (1 o 2 catetos) o línea directa desde fromPt hasta toPt según cornerOrder ('vh', 'hv' o 'direct')
function buildOrthoSegmentVerts(fromPt, toPt, cornerOrder = 'vh') {
  const dx = toPt.x - fromPt.x;
  const dy = toPt.y - fromPt.y;
  if (Math.hypot(dx, dy) < 1e-4) return [];
  if (cornerOrder === 'direct' || Math.abs(dx) < 1e-3 || Math.abs(dy) < 1e-3) {
    return [{ x: toPt.x, y: toPt.y }];
  }
  const corner = cornerOrder === 'hv'
    ? { x: toPt.x, y: fromPt.y }
    : { x: fromPt.x, y: toPt.y };
  return [corner, { x: toPt.x, y: toPt.y }];
}

// Construye la lista completa de vértices ortogonales desde Elemento 1, pasando por vueltas fijadas, hasta endPt
function buildWiringRawOrthoVerts(drawPoints, endPt, activeCornerOrder = 'vh') {
  if (!drawPoints || drawPoints.length === 0 || !endPt) return [];
  const t1 = drawPoints[0];
  const verts = [{ x: t1.cx, y: t1.cy }];
  for (let i = 1; i < drawPoints.length; i++) {
    const wp = drawPoints[i];
    if (wp.segVerts && wp.segVerts.length > 0) {
      for (const v of wp.segVerts) {
        verts.push({ x: v.x, y: v.y });
      }
    } else {
      verts.push({ x: wp.x, y: wp.y });
    }
  }
  const lastAnchor = verts[verts.length - 1];
  const tailVerts = buildOrthoSegmentVerts(lastAnchor, endPt, activeCornerOrder);
  for (const v of tailVerts) {
    verts.push(v);
  }
  return verts;
}

// Simplifica y recorta una polilínea ortogonal con múltiples vueltas entre target1 y target2 (opcional),
// redondeando cada esquina de 90° con cornerRadius sin traslapar curvas adyacentes.
function computeWiringOrthoPolyline(rawVerts, target1, target2, gap, cornerRadius = 0.10) {
  if (!rawVerts || rawVerts.length < 2) return null;

  // 1) Eliminar duplicados y vértices colineales en la misma dirección
  const clean = [];
  for (const p of rawVerts) {
    if (clean.length === 0) {
      clean.push({ x: p.x, y: p.y });
      continue;
    }
    const prev = clean[clean.length - 1];
    if (Math.hypot(p.x - prev.x, p.y - prev.y) < 1e-4) continue;
    clean.push({ x: p.x, y: p.y });
    while (clean.length >= 3) {
      const a = clean[clean.length - 3];
      const b = clean[clean.length - 2];
      const c = clean[clean.length - 1];
      const abx = b.x - a.x, aby = b.y - a.y;
      const bcx = c.x - b.x, bcy = c.y - b.y;
      const lab = Math.hypot(abx, aby), lbc = Math.hypot(bcx, bcy);
      if (lab < 1e-5 || lbc < 1e-5) {
        clean.splice(clean.length - 2, 1);
        continue;
      }
      const dot = (abx * bcx + aby * bcy) / (lab * lbc);
      if (dot > 0.999) {
        clean.splice(clean.length - 2, 1);
      } else {
        break;
      }
    }
  }
  if (clean.length < 2) return null;

  const trimStraightFallback = () => {
    const a = clean[0];
    const b = clean[clean.length - 1];
    const pStart = target1 ? findExitPointOnSegment(a, b, target1, gap) : { x: a.x, y: a.y };
    const pEnd = target2 ? findExitPointOnSegment(b, a, target2, gap) : { x: b.x, y: b.y };
    if (!pStart || !pEnd) return null;
    const dirDot = (pEnd.x - pStart.x) * (b.x - a.x) + (pEnd.y - pStart.y) * (b.y - a.y);
    if (dirDot <= 1e-6) return null;
    return [
      { x: roundCoord(pStart.x), y: roundCoord(pStart.y) },
      { x: roundCoord(pEnd.x), y: roundCoord(pEnd.y) }
    ];
  };

  // 2) Recortar el inicio al borde (+gap) de target1
  let verts = clean.map(p => ({ x: p.x, y: p.y }));
  if (target1) {
    let startSeg = -1;
    for (let i = 0; i < verts.length - 1; i++) {
      if (!isPointInsideOrNearTarget(verts[i + 1], target1, gap)) {
        startSeg = i;
        break;
      }
    }
    if (startSeg === -1) return null;
    const pStart = findExitPointOnSegment(verts[startSeg], verts[startSeg + 1], target1, gap);
    if (!pStart) return null;
    verts = [pStart, ...verts.slice(startSeg + 1)];
  }

  // 3) Recortar el final al borde (+gap) de target2 (si ya apunta a un segundo elemento)
  if (target2) {
    let endSeg = -1;
    for (let i = verts.length - 1; i >= 1; i--) {
      if (!isPointInsideOrNearTarget(verts[i - 1], target2, gap)) {
        endSeg = i;
        break;
      }
    }
    if (endSeg === -1) return trimStraightFallback();
    const pEnd = findExitPointOnSegment(verts[endSeg], verts[endSeg - 1], target2, gap);
    if (!pEnd) return trimStraightFallback();
    verts = [...verts.slice(0, endSeg), pEnd];
  }

  // Limpiar duplicados tras recorte
  const trimmed = [];
  for (const p of verts) {
    if (trimmed.length === 0 || Math.hypot(p.x - trimmed[trimmed.length - 1].x, p.y - trimmed[trimmed.length - 1].y) >= 1e-4) {
      trimmed.push(p);
    }
  }
  if (trimmed.length < 2) return null;

  // Validar que si es un solo tramo recto, no se hayan invertido inicio/fin
  if (trimmed.length === 2) {
    if (Math.hypot(trimmed[1].x - trimmed[0].x, trimmed[1].y - trimmed[0].y) < 1e-4) return null;
    return [
      { x: roundCoord(trimmed[0].x), y: roundCoord(trimmed[0].y) },
      { x: roundCoord(trimmed[1].x), y: roundCoord(trimmed[1].y) }
    ];
  }

  // 4) Calcular radios efectivos en cada esquina interior para que nunca se traslapen
  const nSegs = trimmed.length - 1;
  const segLens = [];
  const segDirs = [];
  for (let i = 0; i < nSegs; i++) {
    const dx = trimmed[i + 1].x - trimmed[i].x;
    const dy = trimmed[i + 1].y - trimmed[i].y;
    const len = Math.hypot(dx, dy);
    segLens.push(len);
    segDirs.push(len > 1e-8 ? { x: dx / len, y: dy / len } : { x: 0, y: 0 });
  }

  const reqR = (typeof cornerRadius === 'number' && Number.isFinite(cornerRadius) && cornerRadius > 0)
    ? cornerRadius
    : 0;
  const cornerRadii = new Array(trimmed.length).fill(0);
  for (let i = 1; i < trimmed.length - 1; i++) {
    const uIn = segDirs[i - 1];
    const uOut = segDirs[i];
    const dot = uIn.x * uOut.x + uIn.y * uOut.y;
    // Solo redondear giros (no segmentos colineales ni reversiones de 180°)
    if (Math.abs(dot) < 0.99 && segLens[i - 1] > 1e-4 && segLens[i] > 1e-4) {
      cornerRadii[i] = reqR;
    }
  }

  // Limitar contra primer y último tramo
  cornerRadii[1] = Math.min(cornerRadii[1], segLens[0]);
  cornerRadii[trimmed.length - 2] = Math.min(cornerRadii[trimmed.length - 2], segLens[nSegs - 1]);

  // Limitar contra tramos interiores compartidos entre dos esquinas consecutivas
  for (let j = 1; j < nSegs - 1; j++) {
    const maxSum = segLens[j];
    const rA = cornerRadii[j];
    const rB = cornerRadii[j + 1];
    if (rA + rB > maxSum) {
      if (rA <= maxSum * 0.5) {
        cornerRadii[j + 1] = Math.max(0, maxSum - rA);
      } else if (rB <= maxSum * 0.5) {
        cornerRadii[j] = Math.max(0, maxSum - rB);
      } else {
        cornerRadii[j] = maxSum * 0.5;
        cornerRadii[j + 1] = maxSum * 0.5;
      }
    }
  }

  // 5) Construir polilínea final con arcos suaves en cada esquina
  const outPts = [];
  const pushPt = (px, py) => {
    const rx = roundCoord(px);
    const ry = roundCoord(py);
    if (outPts.length > 0) {
      const prev = outPts[outPts.length - 1];
      if (Math.hypot(rx - prev.x, ry - prev.y) < 1e-5) return;
    }
    outPts.push({ x: rx, y: ry });
  };

  pushPt(trimmed[0].x, trimmed[0].y);

  for (let i = 1; i < trimmed.length - 1; i++) {
    const cPt = trimmed[i];
    const effR = cornerRadii[i];
    if (effR > 1e-4) {
      const u1 = segDirs[i - 1];
      const u2 = segDirs[i];
      const t1x = cPt.x - u1.x * effR;
      const t1y = cPt.y - u1.y * effR;
      const t2x = cPt.x + u2.x * effR;
      const t2y = cPt.y + u2.y * effR;
      const ox = t1x + u2.x * effR;
      const oy = t1y + u2.y * effR;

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
      pushPt(cPt.x, cPt.y);
    }
  }

  pushPt(trimmed[trimmed.length - 1].x, trimmed[trimmed.length - 1].y);
  return outPts.length >= 2 ? outPts : null;
}

// Calcula la conexión automática tipo catetos (ortogonal con esquina redondeada) entre Bloque 1 y Bloque 2
function computeWiringOrtho(target1, target2, gap, cornerRadius = 0.10, cornerOrder = 'vh') {
  if (!target1 || !target2) return null;
  const rawVerts = [
    { x: target1.cx, y: target1.cy },
    ...buildOrthoSegmentVerts({ x: target1.cx, y: target1.cy }, { x: target2.cx, y: target2.cy }, cornerOrder)
  ];
  return computeWiringOrthoPolyline(rawVerts, target1, target2, gap, cornerRadius);
}

// Calcula el arco de cableado que pasa por (Bloque1 -> PuntoMapa -> Bloque2) llegando justo al borde de ambos bloques
function computeWiringArc(target1, midPt, target2, gap) {
  const x1 = target1.cx, y1 = target1.cy;
  const x2 = midPt.x, y2 = midPt.y;
  const x3 = target2.cx, y3 = target2.cy;

  const totalChord = Math.hypot(x3 - x1, y3 - y1);
  if (totalChord < 1e-4) return null;

  // Muestrear el arco completo en alta resolución (N=400) para que los extremos queden al puro borde del bloque
  const N = 400;
  const rawSamples = [];
  const D = 2 * (x1 * (y2 - y3) + x2 * (y3 - y1) + x3 * (y1 - y2));

  if (Math.abs(D) > 1e-5) {
    const s1 = x1 * x1 + y1 * y1;
    const s2 = x2 * x2 + y2 * y2;
    const s3 = x3 * x3 + y3 * y3;
    const ox = (s1 * (y2 - y3) + s2 * (y3 - y1) + s3 * (y1 - y2)) / D;
    const oy = (s1 * (x3 - x2) + s2 * (x1 - x3) + s3 * (x2 - x1)) / D;
    const R = Math.hypot(x1 - ox, y1 - oy);

    const a1 = Math.atan2(y1 - oy, x1 - ox);
    const am = Math.atan2(y2 - oy, x2 - ox);
    const a3 = Math.atan2(y3 - oy, x3 - ox);

    const twoPi = Math.PI * 2;
    const ccw1m = ((am - a1) % twoPi + twoPi) % twoPi;
    const ccw13 = ((a3 - a1) % twoPi + twoPi) % twoPi;

    const sweep = (ccw1m <= ccw13) ? ccw13 : -(twoPi - ccw13);

    for (let i = 0; i <= N; i++) {
      const t = i / N;
      const ang = a1 + t * sweep;
      rawSamples.push({
        x: ox + R * Math.cos(ang),
        y: oy + R * Math.sin(ang)
      });
    }
  } else {
    // Caso colineal: segmento recto
    for (let i = 0; i <= N; i++) {
      const t = i / N;
      rawSamples.push({
        x: x1 + t * (x3 - x1),
        y: y1 + t * (y3 - y1)
      });
    }
  }

  // Recortar el inicio justo al salir del borde del Bloque 1
  let startIdx = 0;
  const maxStartIdx = Math.floor(N * 0.46);
  while (startIdx < maxStartIdx && isPointInsideOrNearTarget(rawSamples[startIdx], target1, gap)) {
    startIdx++;
  }

  // Recortar el final justo al salir del borde del Bloque 2
  let endIdx = N;
  const minEndIdx = Math.ceil(N * 0.54);
  while (endIdx > minEndIdx && isPointInsideOrNearTarget(rawSamples[endIdx], target2, gap)) {
    endIdx--;
  }

  if (endIdx <= startIdx + 1) return null;

  // Submuestrear 28 puntos suaves en el tramo recortado [startIdx .. endIdx]
  const outPts = [];
  const steps = 28;
  for (let k = 0; k <= steps; k++) {
    const idxFloat = startIdx + (k / steps) * (endIdx - startIdx);
    const i0 = Math.floor(idxFloat);
    const i1 = Math.min(N, i0 + 1);
    const frac = idxFloat - i0;
    outPts.push({
      x: roundCoord(rawSamples[i0].x + frac * (rawSamples[i1].x - rawSamples[i0].x)),
      y: roundCoord(rawSamples[i0].y + frac * (rawSamples[i1].y - rawSamples[i0].y))
    });
  }
  return outPts;
}

function getWiringBoardLetter() {
  const el = document.getElementById('wiringBoardLetterInput');
  if (!el || !el.value) return 'A';
  let clean = el.value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (clean.length > 1 && clean.startsWith('T')) {
    clean = clean.slice(1);
  }
  return clean || 'A';
}

function getNextBoardCircuitLabel(customLetter = null) {
  const letter = (customLetter || getWiringBoardLetter() || 'A').toUpperCase();
  const escapedLetter = letter.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^\\s*T${escapedLetter}\\s*\\/\\s*(\\d+)\\s*$`, 'i');
  let maxN = 0;
  const allTexts = getAllExpandedTexts(false);
  for (const t of allTexts) {
    if (!t || !t.text) continue;
    const m = String(t.text).match(regex);
    if (m) {
      const num = parseInt(m[1], 10);
      if (!isNaN(num) && num > maxN) {
        maxN = num;
      }
    }
  }
  return `T${letter}/${maxN + 1}`;
}

// Detecta si el puntero está sobre el triángulo de flecha de una Referencia a TA
function findBoardWiringArrowAtPoint(wx, wy, edgeTolPx = 10) {
  const tol = Math.max(edgeTolPx / Math.max(0.05, state.pixelsPerMeter || 70), 0.015);
  let best = null;
  for (let i = state.entities.length - 1; i >= 0; i--) {
    const ent = state.entities[i];
    if (!ent || ent.type !== 'wiring' || !ent.arrowTriangle || ent.arrowTriangle.length !== 3) continue;
    const tri = ent.arrowTriangle;
    if (pointInPolygon(wx, wy, tri)) {
      return { ent, exact: true, dist: 0 };
    }
    let minD = Infinity;
    for (let k = 0; k < 3; k++) {
      const a = tri[k], b = tri[(k + 1) % 3];
      minD = Math.min(minD, pointToSegmentDist(wx, wy, a.x, a.y, b.x, b.y));
    }
    if (minD <= tol && (!best || minD < best.dist)) {
      best = { ent, exact: false, dist: minD };
    }
  }
  return best;
}

// Encuentra la entidad de texto TA/N asociada a una Referencia a TA (por vínculo o por cercanía a la punta del triángulo)
function findLinkedBoardTextForWiring(wiringEnt) {
  if (!wiringEnt || wiringEnt.type !== 'wiring') return null;
  if (wiringEnt.linkedTextId) {
    const direct = state.entities.find(el => el.id === wiringEnt.linkedTextId && el.type === 'text' && !el.cellBox);
    if (direct) return direct;
  }
  if (!wiringEnt.arrowTriangle || wiringEnt.arrowTriangle.length !== 3) return null;
  const tip = wiringEnt.arrowTriangle[0];
  const boardTextRegex = /^\s*T[A-Z0-9]+\s*\/\s*.+$/i;

  let bestMatched = null;
  let bestMatchedDist = Infinity;
  let bestAny = null;
  let bestAnyDist = Infinity;

  for (const el of state.entities) {
    if (!el || el.type !== 'text' || el.cellBox) continue;
    const box = getTextEntityBox(el);
    const cx = Math.max(box.minX, Math.min(tip.x, box.maxX));
    const cy = Math.max(box.minY, Math.min(tip.y, box.maxY));
    const d = Math.hypot(tip.x - cx, tip.y - cy);
    if (boardTextRegex.test(String(el.text || ''))) {
      if (d < bestMatchedDist) {
        bestMatchedDist = d;
        bestMatched = el;
      }
    }
    if (d < bestAnyDist) {
      bestAnyDist = d;
      bestAny = el;
    }
  }

  const found = (bestMatched && bestMatchedDist <= 1.2)
    ? bestMatched
    : ((bestAny && bestAnyDist <= 0.45) ? bestAny : null);
  if (found) {
    wiringEnt.linkedTextId = found.id;
  }
  return found;
}

// Lee la columna CIRCUITO (y DESCRIPCIÓN) de la Tabla TABLERO DE DISTRIBUCIÓN (TA) en la Vista
function getVistaBoardCircuitsList(preferredBoardCode = 'TA') {
  const vistaEntities = state.workspaceMode === 'vista'
    ? state.entities
    : (state.vistaScene && Array.isArray(state.vistaScene.entities) ? state.vistaScene.entities : []);

  const groupIds = new Set();
  for (const ent of vistaEntities) {
    if (ent && ent.groupId) groupIds.add(ent.groupId);
  }

  const boards = [];
  for (const gid of groupIds) {
    const info = analyzeVistaTableGroup(gid, vistaEntities);
    if (!info || info.kind !== 'board' || !Array.isArray(info.dataRows) || info.dataRows.length === 0) continue;

    const groupCells = vistaEntities.filter(e => e.groupId === gid && e.type === 'text' && e.cellBox);
    const titleCell = groupCells.find(c => /TABLERO DE DISTRIBUCI/i.test(c.text || ''))
      || groupCells.slice().sort((a, b) => b.cellBox.y - a.cellBox.y)[0];
    const titleTxt = titleCell ? String(titleCell.text || '') : '';
    const codeMatch = titleTxt.match(/\(\s*(T[A-Z0-9]+)\s*\)/i);
    const boardCode = codeMatch ? codeMatch[1].toUpperCase() : 'TA';

    const items = [];
    for (const row of info.dataRows) {
      const rawCirc = String((row.cells && row.cells[0] && row.cells[0].text) || '')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      const cleanCirc = rawCirc.replace(/\s*-\s*/g, '-');
      if (!cleanCirc) continue;
      const desc = String((row.cells && row.cells[1] && row.cells[1].text) || '')
        .replace(/\r?\n/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      items.push({ value: cleanCirc, raw: rawCirc, desc });
    }
    if (items.length > 0) {
      boards.push({ boardCode, title: titleTxt || `TABLERO DE DISTRIBUCIÓN (${boardCode})`, items });
    }
  }

  if (boards.length === 0) {
    return { found: false, boardCode: (preferredBoardCode || 'TA').toUpperCase(), items: [] };
  }

  const pref = String(preferredBoardCode || 'TA').toUpperCase();
  const matched = boards.find(b => b.boardCode === pref) || boards[0];
  return { found: true, boardCode: matched.boardCode, items: matched.items };
}

function closeBoardCircuitPicker() {
  const box = document.getElementById('boardCircuitPickerBox');
  if (box) box.style.display = 'none';
  state.activeBoardCircuitPickerWiringId = null;
}

function applyBoardCircuitSelection(wiringEnt, circuitValue, fallbackBoardCode = 'TA') {
  if (!wiringEnt || !circuitValue) return;
  let textEnt = findLinkedBoardTextForWiring(wiringEnt);
  let prefix = String(fallbackBoardCode || ('T' + getWiringBoardLetter()) || 'TA').toUpperCase();
  if (textEnt && textEnt.text) {
    const m = String(textEnt.text).match(/^\s*(T[A-Z0-9]+)\s*\//i);
    if (m) prefix = m[1].toUpperCase();
  }
  const newLabel = `${prefix}/${circuitValue}`;

  if (textEnt) {
    textEnt.text = newLabel;
  } else if (wiringEnt.arrowTriangle && wiringEnt.arrowTriangle.length === 3) {
    // Si el texto original fue borrado, recrear un texto editable Arial frente a la punta del triángulo
    const tip = wiringEnt.arrowTriangle[0];
    const baseMidX = (wiringEnt.arrowTriangle[1].x + wiringEnt.arrowTriangle[2].x) * 0.5;
    const baseMidY = (wiringEnt.arrowTriangle[1].y + wiringEnt.arrowTriangle[2].y) * 0.5;
    let tx = tip.x - baseMidX;
    let ty = tip.y - baseMidY;
    const tLen = Math.hypot(tx, ty) || 1;
    tx /= tLen;
    ty /= tLen;
    const textH = 0.2;
    const textW = Math.max(4, newLabel.length) * textH * 0.60;
    const distToCenter = 0.07 + (Math.abs(tx) * textW + Math.abs(ty) * textH) * 0.5;
    const newTextId = uid();
    textEnt = {
      id: newTextId,
      type: 'text',
      x: roundCoord(tip.x + tx * distToCenter - textW * 0.5),
      y: roundCoord(tip.y + ty * distToCenter - textH * 0.38),
      text: newLabel,
      font: 'Arial',
      height: textH,
      rotation: 0,
      layer: wiringEnt.layer || state.activeLayer
    };
    state.entities.push(textEnt);
    wiringEnt.linkedTextId = newTextId;
  }

  closeBoardCircuitPicker();
  pushHistory();
  showToast(`Referencia actualizada a ${newLabel}`, 'bolt');
}

function openBoardCircuitPicker(wiringEnt, clientX, clientY) {
  const box = document.getElementById('boardCircuitPickerBox');
  const titleEl = document.getElementById('boardCircuitPickerTitle');
  const listEl = document.getElementById('boardCircuitPickerList');
  if (!box || !titleEl || !listEl || !wiringEnt) return;

  const textEnt = findLinkedBoardTextForWiring(wiringEnt);
  let currentPrefix = 'T' + getWiringBoardLetter();
  let currentCircuitVal = '';
  if (textEnt && textEnt.text) {
    const m = String(textEnt.text).match(/^\s*(T[A-Z0-9]+)\s*\/\s*(.+?)\s*$/i);
    if (m) {
      currentPrefix = m[1].toUpperCase();
      currentCircuitVal = m[2].replace(/\s*-\s*/g, '-').trim();
    }
  }

  const boardData = getVistaBoardCircuitsList(currentPrefix);
  const displayBoard = boardData.found ? boardData.boardCode : currentPrefix;
  titleEl.innerHTML = `${msIcon('bolt', 'ms-sm')} <span>Circuitos (${escapeHtml(displayBoard)})</span>`;
  listEl.innerHTML = '';

  if (!boardData.found || boardData.items.length === 0) {
    const emptyDiv = document.createElement('div');
    emptyDiv.className = 'board-circuit-picker-empty';
    emptyDiv.textContent = `No se encontró la tabla TABLERO DE DISTRIBUCIÓN (${currentPrefix}) en la Vista. Agrega la tabla en modo Vista para listar los circuitos.`;
    listEl.appendChild(emptyDiv);
  } else {
    for (const item of boardData.items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'board-circuit-picker-item';
      if (currentCircuitVal && item.value.toUpperCase() === currentCircuitVal.toUpperCase()) {
        btn.classList.add('active');
      }
      const badge = document.createElement('span');
      badge.className = 'board-circuit-picker-badge';
      badge.textContent = item.value;
      const desc = document.createElement('span');
      desc.className = 'board-circuit-picker-desc';
      desc.textContent = item.desc || `${displayBoard}/${item.value}`;
      btn.appendChild(badge);
      btn.appendChild(desc);
      btn.title = `${currentPrefix}/${item.value}${item.desc ? ' — ' + item.desc : ''}`;
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        applyBoardCircuitSelection(wiringEnt, item.value, currentPrefix);
      });
      listEl.appendChild(btn);
    }
  }

  state.activeBoardCircuitPickerWiringId = wiringEnt.id;
  box.style.display = 'flex';

  const mainWrap = canvas.parentElement;
  const wrapRect = mainWrap ? mainWrap.getBoundingClientRect() : canvas.getBoundingClientRect();
  const relX = clientX - wrapRect.left;
  const relY = clientY - wrapRect.top;
  const boxW = box.offsetWidth || 250;
  const boxH = box.offsetHeight || 220;
  const left = Math.max(8, Math.min(wrapRect.width - boxW - 8, relX + 10));
  const top = Math.max(8, Math.min(wrapRect.height - boxH - 8, relY + 10));
  box.style.left = `${left}px`;
  box.style.top = `${top}px`;
}

