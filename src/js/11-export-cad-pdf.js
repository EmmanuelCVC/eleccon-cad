// =========================================================================
// 11. EXPORTACIÓN A AUTOCAD (.DXF NATIVO, .SCR ARRASTRABLE Y COMANDOS)
// =========================================================================
function getFillTriangles(fills) {
  const tris = [];
  for (const f of fills) {
    let polyPts = f.points || [];
    if (f.shape === 'circle') {
      polyPts = [];
      const steps = 28;
      for (let i = 0; i < steps; i++) {
        const ang = (i * 2 * Math.PI) / steps;
        polyPts.push({
          x: f.cx + f.r * Math.cos(ang),
          y: f.cy + f.r * Math.sin(ang)
        });
      }
    }
    const tList = triangulatePolygon(polyPts);
    for (const t of tList) {
      tris.push({ p1: t[0], p2: t[1], p3: t[2], layer: f.layer || 'MUROS' });
    }
  }
  return tris;
}

// Normaliza un nombre de bloque o capa para que sea 100% válido en AutoCAD DXF (AC1009)
function sanitizeDXFSymbolName(rawName, fallback = 'BLOQUE_1') {
  if (!rawName) return fallback;
  let clean = String(rawName)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9_$-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  if (!clean) clean = fallback;
  if (/^[0-9]/.test(clean)) clean = 'B_' + clean;
  return clean.slice(0, 26);
}

const STORAGE_KEY_DXF_EXPORT_PREFS = 'cgs_dxf_export_prefs_v1';
const DXF_EXPORT_UNIT_PRESETS = {
  meters_1_1: { insUnits: 6, coordScale: 1, label: 'Metros (1:1)', unitName: 'Metros' },
  mm_x1000: { insUnits: 4, coordScale: 1000, label: 'Milímetros (×1000)', unitName: 'Milímetros' },
  cm_x100: { insUnits: 5, coordScale: 100, label: 'Centímetros (×100)', unitName: 'Centímetros' },
  mm_1_1: { insUnits: 4, coordScale: 1, label: 'Milímetros Vista 1:1', unitName: 'Milímetros' },
  unitless_1_1: { insUnits: 0, coordScale: 1, label: 'Sin unidades (1:1)', unitName: 'Sin unidades' }
};

function getDefaultExportDXFPrefs() {
  return {
    unitPreset: state.workspaceMode === 'vista' ? 'mm_1_1' : 'meters_1_1',
    blockMode: 'explode',
    uniqueBlockNames: true,
    zeroOrigin: false,
    dxfVersion: 'AC1015'
  };
}

function loadExportDXFPrefs() {
  const defaults = getDefaultExportDXFPrefs();
  try {
    const raw = localStorage.getItem(STORAGE_KEY_DXF_EXPORT_PREFS);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw);
    return {
      ...defaults,
      ...parsed,
      unitPreset: state.workspaceMode === 'vista'
        ? 'mm_1_1'
        : (parsed.unitPreset === 'mm_1_1' ? 'meters_1_1' : (DXF_EXPORT_UNIT_PRESETS[parsed.unitPreset] ? parsed.unitPreset : 'meters_1_1'))
    };
  } catch (e) {
    return defaults;
  }
}

function saveExportDXFPrefs(opts) {
  try {
    localStorage.setItem(STORAGE_KEY_DXF_EXPORT_PREFS, JSON.stringify(opts));
  } catch (e) { /* sin almacenamiento persistente */ }
}

function getExportDXFModalOptions() {
  const unitPreset = document.getElementById('selectExportDXFUnit').value || 'meters_1_1';
  const blockMode = document.getElementById('selectExportDXFBlockMode').value || 'explode';
  const uniqueBlockNames = !!document.getElementById('chkExportDXFUniqueBlocks').checked;
  const zeroOrigin = !!document.getElementById('chkExportDXFZeroOrigin').checked;
  const dxfVersion = document.getElementById('selectExportDXFVersion').value || 'AC1015';
  return { unitPreset, blockMode, uniqueBlockNames, zeroOrigin, dxfVersion };
}

function updateExportDXFModalSummary() {
  const opts = getExportDXFModalOptions();
  const preset = DXF_EXPORT_UNIT_PRESETS[opts.unitPreset] || DXF_EXPORT_UNIT_PRESETS.meters_1_1;
  const uniqueRow = document.getElementById('rowExportDXFUniqueBlocks');
  if (uniqueRow) {
    uniqueRow.style.opacity = opts.blockMode === 'blocks' ? '1' : '0.5';
    uniqueRow.style.pointerEvents = opts.blockMode === 'blocks' ? 'auto' : 'none';
  }

  const onlySelected = state.selectedIds.size > 0;
  const b = getSelectionBounds(onlySelected) || { minX: 0, minY: 0, maxX: 10, maxY: 10, cx: 5, cy: 5 };
  const wScaled = (b.maxX - b.minX) * preset.coordScale;
  const hScaled = (b.maxY - b.minY) * preset.coordScale;
  const dimFmt = preset.coordScale >= 100 ? 1 : 2;
  const scopeTxt = onlySelected ? `Solo selección (${state.selectedIds.size} elem.)` : `Todo el plano actual (${state.entities.length} elem.)`;
  const blockTxt = opts.blockMode === 'explode'
    ? 'Luces/bloques desagrupados como vectores sueltos (evita agrupamiento y colisiones en .DWG).'
    : `Bloques nativos BLOCK+INSERT (${opts.uniqueBlockNames ? 'prefijo único CGS_' : 'nombres originales'}).`;

  const summaryEl = document.getElementById('exportDXFSummary');
  if (summaryEl) {
    summaryEl.innerHTML =
      `<b>Alcance:</b> ${scopeTxt}<br>` +
      `<b>Dimensiones en DXF:</b> ${wScaled.toFixed(dimFmt)} × ${hScaled.toFixed(dimFmt)} unid. ` +
      `(${preset.unitName}, <code>$INSUNITS=${preset.insUnits}</code>, <code>${opts.dxfVersion}</code>)<br>` +
      `<b>Bloques / Luces:</b> ${blockTxt}`;
  }
}

function openExportDXFModal() {
  const onlySelected = state.selectedIds.size > 0;
  const allSegs = getAllExpandedSegments(onlySelected);
  const allCircles = getAllExpandedCircles(onlySelected);
  const allArcs = getAllExpandedArcs(onlySelected);
  const allFills = getAllExpandedFills(onlySelected);
  const allTexts = getAllExpandedTexts(onlySelected);

  if (allSegs.length === 0 && allCircles.length === 0 &&
    allArcs.length === 0 && allFills.length === 0 && allTexts.length === 0) {
    showToast('⚠️ No hay elementos en el plano para exportar');
    return;
  }

  const prefs = loadExportDXFPrefs();
  document.getElementById('selectExportDXFUnit').value = prefs.unitPreset;
  document.getElementById('selectExportDXFBlockMode').value = prefs.blockMode;
  document.getElementById('chkExportDXFUniqueBlocks').checked = !!prefs.uniqueBlockNames;
  document.getElementById('chkExportDXFZeroOrigin').checked = !!prefs.zeroOrigin;
  document.getElementById('selectExportDXFVersion').value = prefs.dxfVersion;
  updateExportDXFModalSummary();
  document.getElementById('modalExportDXF').classList.add('open');
}

function encodeDXFUnicode(rawStr) {
  const s = String(rawStr === undefined || rawStr === null ? '' : rawStr);
  let out = '';
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code === 10 || code === 13) continue;
    if (code > 127) {
      out += '\\U+' + code.toString(16).toUpperCase().padStart(4, '0');
    } else {
      out += s[i];
    }
  }
  return out;
}

function collectExportDXFScene(onlySelected, opts, coordScale, shiftX, shiftY) {
  const looseSegs = [];
  const looseCircles = [];
  const looseEllipses = [];
  const looseArcs = [];
  const looseFills = [];
  const looseTexts = [];
  const blockRefs = [];
  const referencedBlockIds = new Set();

  const tx = x => (Number(x) || 0) * coordScale + shiftX;
  const ty = y => (Number(y) || 0) * coordScale + shiftY;
  const ts = v => (Number(v) || 0) * coordScale;

  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;

    if (ent.type === 'blockRef') {
      const blkDef = findBlockDefById(ent.blockId);
      if (!blkDef) continue;
      const hasGeom =
        (blkDef.lines && blkDef.lines.length > 0) ||
        (blkDef.circles && blkDef.circles.length > 0) ||
        (blkDef.ellipses && blkDef.ellipses.length > 0) ||
        (blkDef.fills && blkDef.fills.length > 0) ||
        (blkDef.texts && blkDef.texts.length > 0);
      if (!hasGeom) continue;

      if (opts.blockMode === 'explode') {
        const parentLayer = ent.layer || 'MUROS';
        const resolveSubLayer = (subLayer) => (!subLayer || subLayer === '0') ? parentLayer : subLayer;

        for (const s of transformBlockLines(ent)) {
          const segObj = {
            x1: tx(s.x1), y1: ty(s.y1),
            x2: tx(s.x2), y2: ty(s.y2),
            layer: resolveSubLayer(s.layer)
          };
          if (isEntityDashed(s)) {
            segObj.lineStyle = 'dashed';
            segObj.dxfDashGap = ts(getEntityWorldDashGap(s));
          }
          looseSegs.push(segObj);
        }
        for (const c of transformBlockCircles(ent)) {
          looseCircles.push({
            cx: tx(c.cx), cy: ty(c.cy),
            r: ts(c.r),
            layer: resolveSubLayer(c.layer)
          });
        }
        for (const el of transformBlockEllipses(ent)) {
          const elObj = {
            cx: tx(el.cx), cy: ty(el.cy),
            rx: ts(el.rx), ry: ts(el.ry),
            rotation: el.rotation || 0,
            layer: resolveSubLayer(el.layer)
          };
          if (isEntityDashed(el)) {
            elObj.lineStyle = 'dashed';
            elObj.dxfDashGap = ts(getEntityWorldDashGap(el));
          }
          looseEllipses.push(elObj);
        }
        for (const f of transformBlockFills(ent)) {
          if (f.shape === 'circle') {
            looseFills.push({
              shape: 'circle',
              cx: tx(f.cx), cy: ty(f.cy),
              r: ts(f.r),
              layer: resolveSubLayer(f.layer)
            });
          } else {
            looseFills.push({
              shape: 'polygon',
              points: (f.points || []).map(p => ({ x: tx(p.x), y: ty(p.y) })),
              layer: resolveSubLayer(f.layer)
            });
          }
        }
        for (const t of transformBlockTexts(ent)) {
          looseTexts.push({
            x: tx(t.x), y: ty(t.y),
            text: t.text || '',
            font: t.font || 'Arial',
            height: Math.max(1e-4, ts(t.height || 0.12)),
            rotation: t.rotation || 0,
            layer: resolveSubLayer(t.layer)
          });
        }
      } else {
        referencedBlockIds.add(blkDef.id);
        blockRefs.push({
          ...ent,
          x: tx(ent.x),
          y: ty(ent.y)
        });
      }
    } else if (ent.type === 'line') {
      const segObj = {
        x1: tx(ent.x1), y1: ty(ent.y1),
        x2: tx(ent.x2), y2: ty(ent.y2),
        layer: ent.layer || 'MUROS'
      };
      if (isEntityDashed(ent)) {
        segObj.lineStyle = 'dashed';
        segObj.dxfDashGap = ts(getEntityWorldDashGap(ent));
      }
      looseSegs.push(segObj);
    } else if (ent.type === 'arrow') {
      const ag = computeArrowGeometry(ent);
      if (ag) {
        looseSegs.push({
          x1: tx(ag.shaft.x1), y1: ty(ag.shaft.y1),
          x2: tx(ag.shaft.x2), y2: ty(ag.shaft.y2),
          layer: ent.layer || 'MUROS'
        });
        looseFills.push({
          shape: 'polygon',
          points: ag.triangle.map(p => ({ x: tx(p.x), y: ty(p.y) })),
          layer: ent.layer || 'MUROS'
        });
      }
    } else if (ent.type === 'wiring' && ent.points && ent.points.length >= 2) {
      for (let i = 0; i < ent.points.length - 1; i++) {
        looseSegs.push({
          x1: tx(ent.points[i].x), y1: ty(ent.points[i].y),
          x2: tx(ent.points[i + 1].x), y2: ty(ent.points[i + 1].y),
          layer: ent.layer || 'ELECTRICO'
        });
      }
      const ticks = computeWiringCenterTicks(ent.points, ent.tickCount || 3, getWiringTickScale(ent));
      for (const tk of ticks) {
        looseSegs.push({
          x1: tx(tk.x1), y1: ty(tk.y1),
          x2: tx(tk.x2), y2: ty(tk.y2),
          layer: ent.layer || 'ELECTRICO'
        });
      }
      const pStart = ent.points[0];
      const pEnd = ent.points[ent.points.length - 1];
      const rDotRaw = getWiringEffectiveDotRadius(ent);
      const rDot = ts(rDotRaw);
      looseCircles.push({ cx: tx(pStart.x), cy: ty(pStart.y), r: rDot, layer: ent.layer || 'ELECTRICO' });
      looseFills.push({ shape: 'circle', cx: tx(pStart.x), cy: ty(pStart.y), r: rDot, layer: ent.layer || 'ELECTRICO' });
      if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
        const tri = ent.arrowTriangle;
        for (let k = 0; k < 3; k++) {
          const a = tri[k], b = tri[(k + 1) % 3];
          looseSegs.push({
            x1: tx(a.x), y1: ty(a.y),
            x2: tx(b.x), y2: ty(b.y),
            layer: ent.layer || 'ELECTRICO'
          });
        }
      } else {
        looseCircles.push({ cx: tx(pEnd.x), cy: ty(pEnd.y), r: rDot, layer: ent.layer || 'ELECTRICO' });
        looseFills.push({ shape: 'circle', cx: tx(pEnd.x), cy: ty(pEnd.y), r: rDot, layer: ent.layer || 'ELECTRICO' });
      }
    } else if (ent.type === 'circle') {
      looseCircles.push({
        cx: tx(ent.cx), cy: ty(ent.cy),
        r: ts(ent.r),
        layer: ent.layer || 'MUROS'
      });
    } else if (ent.type === 'ellipse') {
      const elObj = {
        cx: tx(ent.cx), cy: ty(ent.cy),
        rx: ts(ent.rx), ry: ts(ent.ry),
        rotation: ent.rotation || 0,
        layer: ent.layer || 'MUROS'
      };
      if (isEntityDashed(ent)) {
        elObj.lineStyle = 'dashed';
        elObj.dxfDashGap = ts(getEntityWorldDashGap(ent));
      }
      looseEllipses.push(elObj);
    } else if (ent.type === 'arc') {
      const ax1 = tx(ent.x1), ay1 = ty(ent.y1);
      const amx = tx(ent.mx), amy = ty(ent.my);
      const ax2 = tx(ent.x2), ay2 = ty(ent.y2);
      const ag = computeArcFromThreePoints(ax1, ay1, amx, amy, ax2, ay2);
      const arcDashProps = isEntityDashed(ent)
        ? { lineStyle: 'dashed', dxfDashGap: ts(getEntityWorldDashGap(ent)) }
        : {};
      if (ag && !ag.isCollinear) {
        looseArcs.push({
          cx: ag.cx,
          cy: ag.cy,
          r: ag.r,
          startDeg: ag.dxfStartDeg,
          endDeg: ag.dxfEndDeg,
          strokeWidth: normalizeArcStrokeWidth(ent.strokeWidth),
          layer: ent.layer || 'MUROS',
          ...arcDashProps
        });
      } else {
        looseSegs.push({ x1: ax1, y1: ay1, x2: amx, y2: amy, layer: ent.layer || 'MUROS', ...arcDashProps });
        looseSegs.push({ x1: amx, y1: amy, x2: ax2, y2: ay2, layer: ent.layer || 'MUROS', ...arcDashProps });
      }
    } else if (ent.type === 'fill') {
      looseFills.push({
        shape: ent.shape || 'polygon',
        points: ent.points ? ent.points.map(p => ({ x: tx(p.x), y: ty(p.y) })) : [],
        cx: tx(ent.cx),
        cy: ty(ent.cy),
        r: ts(ent.r),
        layer: ent.layer || 'MUROS'
      });
    } else if (ent.type === 'text') {
      if (ent.cellBox || String(ent.text || '').includes('\n')) {
        for (const rl of getTextEntityRenderedLines(ent)) {
          if (!rl.text || !rl.text.trim()) continue;
          looseTexts.push({
            x: tx(rl.x), y: ty(rl.y),
            text: rl.text,
            font: rl.font || 'Arial',
            height: Math.max(1e-4, ts(rl.height || 0.12)),
            rotation: rl.rotation || 0,
            layer: rl.layer || 'MUROS'
          });
        }
      } else {
        looseTexts.push({
          x: tx(ent.x), y: ty(ent.y),
          text: ent.text || '',
          font: ent.font || 'Arial',
          height: Math.max(1e-4, ts(ent.height || 0.12)),
          rotation: ent.rotation || 0,
          layer: ent.layer || 'MUROS'
        });
      }
    }
  }

  return { looseSegs, looseCircles, looseEllipses, looseArcs, looseFills, looseTexts, blockRefs, referencedBlockIds };
}

function exportToDXF(customOptions = null) {
  const onlySelected = state.selectedIds.size > 0;
  const allSegsForBounds = getAllExpandedSegments(onlySelected);
  const allCirclesForBounds = getAllExpandedCircles(onlySelected);
  const allEllipsesForBounds = getAllExpandedEllipses(onlySelected);
  const allArcsForBounds = getAllExpandedArcs(onlySelected);
  const allFillsForBounds = getAllExpandedFills(onlySelected);
  const allTextsForBounds = getAllExpandedTexts(onlySelected);

  if (allSegsForBounds.length === 0 && allCirclesForBounds.length === 0 && allEllipsesForBounds.length === 0 &&
    allArcsForBounds.length === 0 && allFillsForBounds.length === 0 && allTextsForBounds.length === 0) {
    showToast('⚠️ No hay elementos en el plano para exportar');
    return null;
  }

  const defaults = loadExportDXFPrefs();
  const opts = {
    unitPreset: customOptions && customOptions.unitPreset ? customOptions.unitPreset : defaults.unitPreset,
    blockMode: customOptions && customOptions.blockMode ? customOptions.blockMode : defaults.blockMode,
    uniqueBlockNames: customOptions && customOptions.uniqueBlockNames !== undefined ? !!customOptions.uniqueBlockNames : !!defaults.uniqueBlockNames,
    zeroOrigin: customOptions && customOptions.zeroOrigin !== undefined ? !!customOptions.zeroOrigin : !!defaults.zeroOrigin,
    dxfVersion: customOptions && customOptions.dxfVersion === 'AC1009' ? 'AC1009' : 'AC1015',
    returnContentOnly: !!(customOptions && customOptions.returnContentOnly)
  };

  const unitCfg = DXF_EXPORT_UNIT_PRESETS[opts.unitPreset] || DXF_EXPORT_UNIT_PRESETS.meters_1_1;
  const coordScale = unitCfg.coordScale;
  const insUnits = unitCfg.insUnits;

  const rawBounds = getSelectionBounds(onlySelected) || { minX: 0, minY: 0, maxX: 10, maxY: 10, cx: 5, cy: 5 };
  const shiftX = opts.zeroOrigin ? -(rawBounds.minX * coordScale) : 0;
  const shiftY = opts.zeroOrigin ? -(rawBounds.minY * coordScale) : 0;

  const bbox = {
    minX: rawBounds.minX * coordScale + shiftX,
    minY: rawBounds.minY * coordScale + shiftY,
    maxX: rawBounds.maxX * coordScale + shiftX,
    maxY: rawBounds.maxY * coordScale + shiftY,
    cx: rawBounds.cx * coordScale + shiftX,
    cy: rawBounds.cy * coordScale + shiftY,
    height: Math.max(1.0 * coordScale, Math.max(rawBounds.maxX - rawBounds.minX, rawBounds.maxY - rawBounds.minY) * coordScale) * 1.35
  };

  const sceneData = collectExportDXFScene(onlySelected, opts, coordScale, shiftX, shiftY);
  const { looseSegs, looseCircles, looseEllipses, looseArcs, looseFills, looseTexts, blockRefs, referencedBlockIds } = sceneData;

  // Preparar únicamente definiciones de bloques realmente usadas (en modo BLOCK + INSERT)
  const blockPrefix = opts.uniqueBlockNames ? 'CGS_' : '';
  const blockIdToDXFName = new Map();
  const usedDXFBlockNames = new Set();
  const usedBlockDefs = [];

  if (opts.blockMode === 'blocks') {
    const allBlockPool = [...(state.library || []), ...(state.vistaLibrary || [])];
    allBlockPool.forEach((blk, idx) => {
      if (!referencedBlockIds.has(blk.id)) return;
      let baseName = sanitizeDXFSymbolName(`${blockPrefix}${blk.name || `BLOQUE_${idx + 1}`}`, `${blockPrefix}BLOQUE_${idx + 1}`);
      baseName = baseName.slice(0, 31);
      let finalName = baseName;
      let counter = 2;
      while (usedDXFBlockNames.has(finalName)) {
        finalName = `${baseName.slice(0, 22)}_${counter++}`;
      }
      usedDXFBlockNames.add(finalName);
      blockIdToDXFName.set(blk.id, finalName);
      usedBlockDefs.push({
        blk,
        dxfName: finalName,
        brHandle: ''
      });
    });
  }

  const knownLayerIds = new Set(['0', ...LAYERS.map(l => l.id)]);
  const normalizeLayer = (rawLayer) => {
    if (!rawLayer) return 'MUROS';
    const up = sanitizeDXFSymbolName(rawLayer, 'MUROS');
    return knownLayerIds.has(up) ? up : 'MUROS';
  };

  const dxf = [];
  const pushPair = (code, val) => {
    dxf.push(String(code));
    dxf.push(String(val));
  };

  const isAC1015 = opts.dxfVersion === 'AC1015';
  let handleCounter = 1;
  const nextHandle = () => (handleCounter++).toString(16).toUpperCase();

  // Handles estructurales para AC1015
  const H_BLOCK_RECORD_TABLE = isAC1015 ? nextHandle() : '';
  const H_LAYER_TABLE = isAC1015 ? nextHandle() : '';
  const H_STYLE_TABLE = isAC1015 ? nextHandle() : '';
  const H_LTYPE_TABLE = isAC1015 ? nextHandle() : '';
  const H_VIEW_TABLE = isAC1015 ? nextHandle() : '';
  const H_UCS_TABLE = isAC1015 ? nextHandle() : '';
  const H_VPORT_TABLE = isAC1015 ? nextHandle() : '';
  const H_APPID_TABLE = isAC1015 ? nextHandle() : '';
  const H_DIMSTYLE_TABLE = isAC1015 ? nextHandle() : '';

  const H_ROOT_DICT = isAC1015 ? nextHandle() : '';
  const H_ACAD_GROUP_DICT = isAC1015 ? nextHandle() : '';
  const H_ACAD_PLOTSTYLE_DICT = isAC1015 ? nextHandle() : '';
  const H_PLOTSTYLE_NORMAL = isAC1015 ? nextHandle() : '';
  const H_ACAD_LAYOUT_DICT = isAC1015 ? nextHandle() : '';
  const H_MODEL_LAYOUT = isAC1015 ? nextHandle() : '';
  const H_PAPER_LAYOUT = isAC1015 ? nextHandle() : '';
  const H_BR_MODEL = isAC1015 ? nextHandle() : '';
  const H_BR_PAPER = isAC1015 ? nextHandle() : '';
  const H_APPID_ACAD = isAC1015 ? nextHandle() : '';
  const H_DIMSTYLE_STANDARD = isAC1015 ? nextHandle() : '';
  let H_STYLE_STANDARD = '';

  if (isAC1015) {
    for (const ublk of usedBlockDefs) {
      ublk.brHandle = nextHandle();
    }
  }

  // Helper unificado de primitivas DXF (funciona tanto en AC1015 como en AC1009)
  const writePrimitivesToDXF = (pSegs, pCircles, pFills, pTexts, defaultLayer = '0', ownerHandle = H_BR_MODEL, scaleGeometry = 1, pArcs = [], pEllipses = []) => {
    const sc = scaleGeometry || 1;
    const fillTris = getFillTriangles(pFills || []);
    for (const t of fillTris) {
      pushPair(0, 'SOLID');
      if (isAC1015) {
        pushPair(5, nextHandle());
        pushPair(330, ownerHandle);
        pushPair(100, 'AcDbEntity');
      }
      pushPair(8, normalizeLayer(t.layer || defaultLayer));
      if (isAC1015) pushPair(100, 'AcDbTrace');
      pushPair(10, (t.p1.x * sc).toFixed(4));
      pushPair(20, (t.p1.y * sc).toFixed(4));
      pushPair(30, '0.0');
      pushPair(11, (t.p2.x * sc).toFixed(4));
      pushPair(21, (t.p2.y * sc).toFixed(4));
      pushPair(31, '0.0');
      pushPair(12, (t.p3.x * sc).toFixed(4));
      pushPair(22, (t.p3.y * sc).toFixed(4));
      pushPair(32, '0.0');
      pushPair(13, (t.p3.x * sc).toFixed(4));
      pushPair(23, (t.p3.y * sc).toFixed(4));
      pushPair(33, '0.0');
    }
    for (const s of (pSegs || [])) {
      pushPair(0, 'LINE');
      if (isAC1015) {
        pushPair(5, nextHandle());
        pushPair(330, ownerHandle);
        pushPair(100, 'AcDbEntity');
      }
      pushPair(8, normalizeLayer(s.layer || defaultLayer));
      if (isEntityDashed(s)) {
        const gapDxf = typeof s.dxfDashGap === 'number' ? s.dxfDashGap : (getEntityWorldDashGap(s) * sc);
        pushPair(6, 'DASHED');
        pushPair(48, Math.max(0.0001, gapDxf).toFixed(4));
      }
      if (isAC1015) pushPair(100, 'AcDbLine');
      pushPair(10, (s.x1 * sc).toFixed(4));
      pushPair(20, (s.y1 * sc).toFixed(4));
      pushPair(30, '0.0');
      pushPair(11, (s.x2 * sc).toFixed(4));
      pushPair(21, (s.y2 * sc).toFixed(4));
      pushPair(31, '0.0');
    }
    for (const c of (pCircles || [])) {
      pushPair(0, 'CIRCLE');
      if (isAC1015) {
        pushPair(5, nextHandle());
        pushPair(330, ownerHandle);
        pushPair(100, 'AcDbEntity');
      }
      pushPair(8, normalizeLayer(c.layer || defaultLayer));
      if (isAC1015) pushPair(100, 'AcDbCircle');
      pushPair(10, (c.cx * sc).toFixed(4));
      pushPair(20, (c.cy * sc).toFixed(4));
      pushPair(30, '0.0');
      pushPair(40, Math.max(0.0001, Math.abs(c.r * sc)).toFixed(4));
    }
    for (const a of (pArcs || [])) {
      pushPair(0, 'ARC');
      if (isAC1015) {
        pushPair(5, nextHandle());
        pushPair(330, ownerHandle);
        pushPair(100, 'AcDbEntity');
      }
      pushPair(8, normalizeLayer(a.layer || defaultLayer));
      if (isEntityDashed(a)) {
        const gapDxf = typeof a.dxfDashGap === 'number' ? a.dxfDashGap : (getEntityWorldDashGap(a) * sc);
        pushPair(6, 'DASHED');
        pushPair(48, Math.max(0.0001, gapDxf).toFixed(4));
      }
      if (isAC1015) pushPair(100, 'AcDbCircle');
      pushPair(10, (a.cx * sc).toFixed(4));
      pushPair(20, (a.cy * sc).toFixed(4));
      pushPair(30, '0.0');
      pushPair(40, Math.max(0.0001, Math.abs(a.r * sc)).toFixed(4));
      if (isAC1015) pushPair(100, 'AcDbArc');
      pushPair(50, Number(a.startDeg || 0).toFixed(4));
      pushPair(51, Number(a.endDeg || 0).toFixed(4));
    }
    for (const el of (pEllipses || [])) {
      const erx = Math.max(0.0001, Math.abs((el.rx || 0) * sc));
      const ery = Math.max(0.0001, Math.abs((el.ry || 0) * sc));
      const ecx = (el.cx || 0) * sc;
      const ecy = (el.cy || 0) * sc;
      const rotRad = ((el.rotation || 0) * Math.PI) / 180;
      const cos = Math.cos(rotRad);
      const sin = Math.sin(rotRad);
      if (isAC1015) {
        let majX, majY, ratio;
        if (erx >= ery) {
          majX = erx * cos;
          majY = erx * sin;
          ratio = Math.max(0.0001, Math.min(1, ery / erx));
        } else {
          majX = -ery * sin;
          majY = ery * cos;
          ratio = Math.max(0.0001, Math.min(1, erx / ery));
        }
        pushPair(0, 'ELLIPSE');
        pushPair(5, nextHandle());
        pushPair(330, ownerHandle);
        pushPair(100, 'AcDbEntity');
        pushPair(8, normalizeLayer(el.layer || defaultLayer));
        if (isEntityDashed(el)) {
          const gapDxf = typeof el.dxfDashGap === 'number' ? el.dxfDashGap : (getEntityWorldDashGap(el) * sc);
          pushPair(6, 'DASHED');
          pushPair(48, Math.max(0.0001, gapDxf).toFixed(4));
        }
        pushPair(100, 'AcDbEllipse');
        pushPair(10, ecx.toFixed(4));
        pushPair(20, ecy.toFixed(4));
        pushPair(30, '0.0');
        pushPair(11, majX.toFixed(4));
        pushPair(21, majY.toFixed(4));
        pushPair(31, '0.0');
        pushPair(40, ratio.toFixed(6));
        pushPair(41, '0.0');
        pushPair(42, (Math.PI * 2).toFixed(6));
      } else {
        const pts = sampleEllipsePoints({ cx: ecx, cy: ecy, rx: erx, ry: ery, rotation: el.rotation || 0 }, 48);
        for (let pi = 0; pi < pts.length; pi++) {
          const pa = pts[pi];
          const pb = pts[(pi + 1) % pts.length];
          pushPair(0, 'LINE');
          pushPair(8, normalizeLayer(el.layer || defaultLayer));
          if (isEntityDashed(el)) {
            const gapDxf = typeof el.dxfDashGap === 'number' ? el.dxfDashGap : (getEntityWorldDashGap(el) * sc);
            pushPair(6, 'DASHED');
            pushPair(48, Math.max(0.0001, gapDxf).toFixed(4));
          }
          pushPair(10, pa.x.toFixed(4));
          pushPair(20, pa.y.toFixed(4));
          pushPair(30, '0.0');
          pushPair(11, pb.x.toFixed(4));
          pushPair(21, pb.y.toFixed(4));
          pushPair(31, '0.0');
        }
      }
    }
    for (const t of (pTexts || [])) {
      const fInfo = getAutoCADFontInfo(t.font || 'Arial');
      const txtH = Math.max(0.0001, (t.height || 0.12) * sc);
      const rotDeg = Number(t.rotation || 0);
      const rotRad = (rotDeg * Math.PI) / 180;
      const lines = String(t.text || '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
      const lineStep = txtH * 1.25;
      for (let li = 0; li < lines.length; li++) {
        const safeLine = encodeDXFUnicode(lines[li]);
        if (!safeLine) continue;
        const lx = (t.x * sc) + li * lineStep * Math.sin(rotRad);
        const ly = (t.y * sc) - li * lineStep * Math.cos(rotRad);
        pushPair(0, 'TEXT');
        if (isAC1015) {
          pushPair(5, nextHandle());
          pushPair(330, ownerHandle);
          pushPair(100, 'AcDbEntity');
        }
        pushPair(8, normalizeLayer(t.layer || defaultLayer));
        if (isAC1015) pushPair(100, 'AcDbText');
        pushPair(10, lx.toFixed(4));
        pushPair(20, ly.toFixed(4));
        pushPair(30, '0.0');
        pushPair(40, txtH.toFixed(4));
        pushPair(1, safeLine);
        pushPair(50, rotDeg.toFixed(2));
        pushPair(7, fInfo.dxfStyle);
        if (isAC1015) {
          pushPair(100, 'AcDbText');
          pushPair(73, 0);
        }
      }
    }
  };

  // =========================================================================
  // 1) HEADER
  // =========================================================================
  pushPair(0, 'SECTION');
  pushPair(2, 'HEADER');
  pushPair(9, '$ACADVER');
  pushPair(1, opts.dxfVersion);
  let handseedValueIdx = -1;
  if (isAC1015) {
    pushPair(9, '$DWGCODEPAGE');
    pushPair(3, 'ANSI_1252');
    pushPair(9, '$INSBASE');
    pushPair(10, '0.0');
    pushPair(20, '0.0');
    pushPair(30, '0.0');
  }
  pushPair(9, '$EXTMIN');
  pushPair(10, bbox.minX.toFixed(4));
  pushPair(20, bbox.minY.toFixed(4));
  pushPair(30, '0.0');
  pushPair(9, '$EXTMAX');
  pushPair(10, bbox.maxX.toFixed(4));
  pushPair(20, bbox.maxY.toFixed(4));
  pushPair(30, '0.0');
  if (isAC1015) {
    pushPair(9, '$LIMMIN');
    pushPair(10, bbox.minX.toFixed(4));
    pushPair(20, bbox.minY.toFixed(4));
    pushPair(9, '$LIMMAX');
    pushPair(10, bbox.maxX.toFixed(4));
    pushPair(20, bbox.maxY.toFixed(4));
    pushPair(9, '$LUNITS');
    pushPair(70, 2);
    pushPair(9, '$LUPREC');
    pushPair(70, 4);
    pushPair(9, '$MEASUREMENT');
    pushPair(70, 1);
    pushPair(9, '$INSUNITS');
    pushPair(70, insUnits);
    pushPair(9, '$HANDSEED');
    pushPair(5, 'FFFF');
    handseedValueIdx = dxf.length - 1;
  }
  pushPair(0, 'ENDSEC');

  // =========================================================================
  // 2) CLASSES (Solo AC1015)
  // =========================================================================
  if (isAC1015) {
    pushPair(0, 'SECTION');
    pushPair(2, 'CLASSES');
    const classDefs = [
      ['ACDBDICTIONARYWDFLT', 'AcDbDictionaryWithDefault', 'ObjectDBX Classes'],
      ['ACDBPLACEHOLDER', 'AcDbPlaceHolder', 'ObjectDBX Classes'],
      ['LAYOUT', 'AcDbLayout', 'ObjectDBX Classes']
    ];
    for (const [dxfCls, cppCls, appName] of classDefs) {
      pushPair(0, 'CLASS');
      pushPair(1, dxfCls);
      pushPair(2, cppCls);
      pushPair(3, appName);
      pushPair(90, 0);
      pushPair(280, 0);
      pushPair(281, 0);
    }
    pushPair(0, 'ENDSEC');
  }

  // =========================================================================
  // 3) TABLES
  // =========================================================================
  pushPair(0, 'SECTION');
  pushPair(2, 'TABLES');

  // VPORT
  pushPair(0, 'TABLE');
  pushPair(2, 'VPORT');
  if (isAC1015) {
    pushPair(5, H_VPORT_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
  }
  pushPair(70, 1);
  pushPair(0, 'VPORT');
  if (isAC1015) {
    pushPair(5, nextHandle());
    pushPair(330, H_VPORT_TABLE);
    pushPair(100, 'AcDbSymbolTableRecord');
    pushPair(100, 'AcDbViewportTableRecord');
  }
  pushPair(2, '*ACTIVE');
  pushPair(70, 0);
  pushPair(10, '0.0');
  pushPair(20, '0.0');
  pushPair(11, '1.0');
  pushPair(21, '1.0');
  pushPair(12, bbox.cx.toFixed(4));
  pushPair(22, bbox.cy.toFixed(4));
  pushPair(13, '0.0');
  pushPair(23, '0.0');
  const gridStep = (1.0 * coordScale).toFixed(4);
  pushPair(14, gridStep);
  pushPair(24, gridStep);
  pushPair(15, gridStep);
  pushPair(25, gridStep);
  pushPair(16, '0.0');
  pushPair(26, '0.0');
  pushPair(36, '1.0');
  pushPair(17, '0.0');
  pushPair(27, '0.0');
  pushPair(37, '0.0');
  pushPair(40, bbox.height.toFixed(4));
  pushPair(41, '1.8');
  pushPair(42, '50.0');
  pushPair(43, '0.0');
  pushPair(44, '0.0');
  pushPair(50, '0.0');
  pushPair(51, '0.0');
  pushPair(71, 0);
  pushPair(72, 1000);
  pushPair(73, 1);
  pushPair(74, 1);
  pushPair(75, 0);
  pushPair(76, 0);
  pushPair(77, 0);
  pushPair(78, 0);
  pushPair(0, 'ENDTAB');

  // LTYPE
  const dashedPattern = [DASH_LENGTH_TO_GAP_RATIO, -1.0];
  const ltypeEntries = isAC1015
    ? [
      { name: 'ByBlock', desc: '', pattern: [] },
      { name: 'ByLayer', desc: '', pattern: [] },
      { name: 'Continuous', desc: 'Solid line', pattern: [] },
      { name: 'DASHED', desc: 'Dashed __ __ __ __', pattern: dashedPattern }
    ]
    : [
      { name: 'CONTINUOUS', desc: 'Solid line', pattern: [] },
      { name: 'DASHED', desc: 'Dashed __ __ __ __', pattern: dashedPattern }
    ];
  pushPair(0, 'TABLE');
  pushPair(2, 'LTYPE');
  if (isAC1015) {
    pushPair(5, H_LTYPE_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
  }
  pushPair(70, ltypeEntries.length);
  for (const lt of ltypeEntries) {
    pushPair(0, 'LTYPE');
    if (isAC1015) {
      pushPair(5, nextHandle());
      pushPair(330, H_LTYPE_TABLE);
      pushPair(100, 'AcDbSymbolTableRecord');
      pushPair(100, 'AcDbLinetypeTableRecord');
    }
    pushPair(2, lt.name);
    pushPair(70, 0);
    pushPair(3, lt.desc);
    pushPair(72, 65);
    const pat = lt.pattern || [];
    pushPair(73, pat.length);
    const totalPatLen = pat.reduce((acc, v) => acc + Math.abs(v), 0);
    pushPair(40, totalPatLen.toFixed(4));
    for (const segLen of pat) {
      pushPair(49, segLen.toFixed(4));
      if (isAC1015) pushPair(74, 0);
    }
  }
  pushPair(0, 'ENDTAB');

  // LAYER
  pushPair(0, 'TABLE');
  pushPair(2, 'LAYER');
  if (isAC1015) {
    pushPair(5, H_LAYER_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
  }
  pushPair(70, LAYERS.length + 1);
  const emitLayerRec = (layerName, aci, layerObj = null) => {
    const safeAci = Math.max(1, Math.min(255, Math.abs(Math.round(Number(aci) || 7))));
    const isOff = Boolean(layerObj && layerObj.visible === false);
    const isLocked = Boolean(layerObj && layerObj.locked);
    const isPrintable = !(layerObj && layerObj.printable === false);
    pushPair(0, 'LAYER');
    if (isAC1015) {
      pushPair(5, nextHandle());
      pushPair(330, H_LAYER_TABLE);
      pushPair(100, 'AcDbSymbolTableRecord');
      pushPair(100, 'AcDbLayerTableRecord');
    }
    pushPair(2, layerName);
    pushPair(70, isLocked ? 4 : 0);
    pushPair(62, isOff ? -safeAci : safeAci);
    pushPair(6, isAC1015 ? 'Continuous' : 'CONTINUOUS');
    if (isAC1015) {
      pushPair(290, isPrintable ? 1 : 0);
      pushPair(370, -3);
      pushPair(390, H_PLOTSTYLE_NORMAL);
    }
  };
  emitLayerRec('0', 7, null);
  for (const layer of LAYERS) {
    emitLayerRec(layer.id, layer.aci, layer);
  }
  pushPair(0, 'ENDTAB');

  // STYLE
  const fontStyles = Object.values(AUTOCAD_FONTS);
  pushPair(0, 'TABLE');
  pushPair(2, 'STYLE');
  if (isAC1015) {
    pushPair(5, H_STYLE_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
  }
  pushPair(70, fontStyles.length);
  for (const fs of fontStyles) {
    const stH = isAC1015 ? nextHandle() : '';
    if (fs.dxfStyle === 'STANDARD') H_STYLE_STANDARD = stH;
    pushPair(0, 'STYLE');
    if (isAC1015) {
      pushPair(5, stH);
      pushPair(330, H_STYLE_TABLE);
      pushPair(100, 'AcDbSymbolTableRecord');
      pushPair(100, 'AcDbTextStyleTableRecord');
    }
    pushPair(2, fs.dxfStyle);
    pushPair(70, 0);
    pushPair(40, '0.0');
    pushPair(41, '1.0');
    pushPair(50, '0.0');
    pushPair(71, 0);
    pushPair(42, (0.2 * coordScale).toFixed(4));
    pushPair(3, fs.dxfFile);
    pushPair(4, '');
  }
  pushPair(0, 'ENDTAB');

  if (isAC1015) {
    // VIEW
    pushPair(0, 'TABLE');
    pushPair(2, 'VIEW');
    pushPair(5, H_VIEW_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
    pushPair(70, 0);
    pushPair(0, 'ENDTAB');

    // UCS
    pushPair(0, 'TABLE');
    pushPair(2, 'UCS');
    pushPair(5, H_UCS_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
    pushPair(70, 0);
    pushPair(0, 'ENDTAB');

    // APPID
    pushPair(0, 'TABLE');
    pushPair(2, 'APPID');
    pushPair(5, H_APPID_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
    pushPair(70, 1);
    pushPair(0, 'APPID');
    pushPair(5, H_APPID_ACAD);
    pushPair(330, H_APPID_TABLE);
    pushPair(100, 'AcDbSymbolTableRecord');
    pushPair(100, 'AcDbRegAppTableRecord');
    pushPair(2, 'ACAD');
    pushPair(70, 0);
    pushPair(0, 'ENDTAB');

    // DIMSTYLE (nota: el registro DIMSTYLE usa código de grupo 105 en lugar de 5)
    pushPair(0, 'TABLE');
    pushPair(2, 'DIMSTYLE');
    pushPair(5, H_DIMSTYLE_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
    pushPair(70, 1);
    pushPair(100, 'AcDbDimStyleTable');
    pushPair(71, 1);
    pushPair(0, 'DIMSTYLE');
    pushPair(105, H_DIMSTYLE_STANDARD);
    pushPair(330, H_DIMSTYLE_TABLE);
    pushPair(100, 'AcDbSymbolTableRecord');
    pushPair(100, 'AcDbDimStyleTableRecord');
    pushPair(2, 'Standard');
    pushPair(70, 0);
    pushPair(40, '1.0');
    pushPair(41, (0.18 * coordScale).toFixed(4));
    pushPair(42, (0.0625 * coordScale).toFixed(4));
    pushPair(43, (0.38 * coordScale).toFixed(4));
    pushPair(44, (0.0625 * coordScale).toFixed(4));
    pushPair(140, (0.18 * coordScale).toFixed(4));
    pushPair(141, (0.09 * coordScale).toFixed(4));
    pushPair(147, (0.09 * coordScale).toFixed(4));
    pushPair(77, 1);
    pushPair(271, 2);
    pushPair(272, 2);
    pushPair(274, 3);
    pushPair(280, 0);
    pushPair(289, 3);
    if (H_STYLE_STANDARD) pushPair(340, H_STYLE_STANDARD);
    pushPair(0, 'ENDTAB');

    // BLOCK_RECORD
    pushPair(0, 'TABLE');
    pushPair(2, 'BLOCK_RECORD');
    pushPair(5, H_BLOCK_RECORD_TABLE);
    pushPair(330, '0');
    pushPair(100, 'AcDbSymbolTable');
    pushPair(70, 2 + usedBlockDefs.length);

    const emitBlockRecord = (brH, brName, layoutH, withUnitsXData) => {
      pushPair(0, 'BLOCK_RECORD');
      pushPair(5, brH);
      pushPair(330, H_BLOCK_RECORD_TABLE);
      pushPair(100, 'AcDbSymbolTableRecord');
      pushPair(100, 'AcDbBlockTableRecord');
      pushPair(2, brName);
      pushPair(340, layoutH);
      if (withUnitsXData) {
        pushPair(1001, 'ACAD');
        pushPair(1000, 'DesignCenter Data');
        pushPair(1002, '{');
        pushPair(1070, 1);
        pushPair(1070, insUnits);
        pushPair(1002, '}');
      }
    };
    emitBlockRecord(H_BR_MODEL, '*Model_Space', H_MODEL_LAYOUT, false);
    emitBlockRecord(H_BR_PAPER, '*Paper_Space', H_PAPER_LAYOUT, false);
    for (const ublk of usedBlockDefs) {
      emitBlockRecord(ublk.brHandle, ublk.dxfName, '0', true);
    }
    pushPair(0, 'ENDTAB');
  }

  pushPair(0, 'ENDSEC');

  // =========================================================================
  // 4) BLOCKS
  // =========================================================================
  pushPair(0, 'SECTION');
  pushPair(2, 'BLOCKS');

  if (isAC1015) {
    const emitEmptySpaceBlock = (brHandle, blkName) => {
      pushPair(0, 'BLOCK');
      pushPair(5, nextHandle());
      pushPair(330, brHandle);
      pushPair(100, 'AcDbEntity');
      pushPair(8, '0');
      pushPair(100, 'AcDbBlockBegin');
      pushPair(2, blkName);
      pushPair(70, 0);
      pushPair(10, '0.0');
      pushPair(20, '0.0');
      pushPair(30, '0.0');
      pushPair(3, blkName);
      pushPair(1, '');
      pushPair(0, 'ENDBLK');
      pushPair(5, nextHandle());
      pushPair(330, brHandle);
      pushPair(100, 'AcDbEntity');
      pushPair(8, '0');
      pushPair(100, 'AcDbBlockEnd');
    };
    emitEmptySpaceBlock(H_BR_MODEL, '*Model_Space');
    emitEmptySpaceBlock(H_BR_PAPER, '*Paper_Space');
  }

  for (const ublk of usedBlockDefs) {
    const blk = ublk.blk;
    const ownerBr = isAC1015 ? ublk.brHandle : '';
    pushPair(0, 'BLOCK');
    if (isAC1015) {
      pushPair(5, nextHandle());
      pushPair(330, ownerBr);
      pushPair(100, 'AcDbEntity');
    }
    pushPair(8, '0');
    if (isAC1015) pushPair(100, 'AcDbBlockBegin');
    pushPair(2, ublk.dxfName);
    pushPair(70, 0);
    pushPair(10, '0.0');
    pushPair(20, '0.0');
    pushPair(30, '0.0');
    pushPair(3, ublk.dxfName);
    if (isAC1015) pushPair(1, '');

    writePrimitivesToDXF(blk.lines || [], blk.circles || [], blk.fills || [], blk.texts || [], '0', ownerBr, coordScale, [], blk.ellipses || []);

    pushPair(0, 'ENDBLK');
    if (isAC1015) {
      pushPair(5, nextHandle());
      pushPair(330, ownerBr);
      pushPair(100, 'AcDbEntity');
    }
    pushPair(8, '0');
    if (isAC1015) pushPair(100, 'AcDbBlockEnd');
  }

  pushPair(0, 'ENDSEC');

  // =========================================================================
  // 5) ENTITIES
  // =========================================================================
  pushPair(0, 'SECTION');
  pushPair(2, 'ENTITIES');

  writePrimitivesToDXF(looseSegs, looseCircles, looseFills, looseTexts, 'MUROS', H_BR_MODEL, 1, looseArcs, looseEllipses);

  for (const br of blockRefs) {
    const dxfBlkName = blockIdToDXFName.get(br.blockId);
    if (!dxfBlkName) continue;
    pushPair(0, 'INSERT');
    if (isAC1015) {
      pushPair(5, nextHandle());
      pushPair(330, H_BR_MODEL);
      pushPair(100, 'AcDbEntity');
    }
    pushPair(8, normalizeLayer(br.layer || 'MUROS'));
    if (isAC1015) pushPair(100, 'AcDbBlockReference');
    pushPair(2, dxfBlkName);
    pushPair(10, br.x.toFixed(4));
    pushPair(20, br.y.toFixed(4));
    pushPair(30, '0.0');
    pushPair(41, (br.scaleX || 1).toFixed(4));
    pushPair(42, (br.scaleY || 1).toFixed(4));
    pushPair(43, '1.0000');
    pushPair(50, (br.rotation || 0).toFixed(2));
  }

  pushPair(0, 'ENDSEC');

  // =========================================================================
  // 6) OBJECTS (Solo AC1015)
  // =========================================================================
  if (isAC1015) {
    pushPair(0, 'SECTION');
    pushPair(2, 'OBJECTS');

    // Diccionario raíz
    pushPair(0, 'DICTIONARY');
    pushPair(5, H_ROOT_DICT);
    pushPair(330, '0');
    pushPair(100, 'AcDbDictionary');
    pushPair(281, 1);
    pushPair(3, 'ACAD_GROUP');
    pushPair(350, H_ACAD_GROUP_DICT);
    pushPair(3, 'ACAD_LAYOUT');
    pushPair(350, H_ACAD_LAYOUT_DICT);
    pushPair(3, 'ACAD_PLOTSTYLENAME');
    pushPair(350, H_ACAD_PLOTSTYLE_DICT);

    // ACAD_GROUP
    pushPair(0, 'DICTIONARY');
    pushPair(5, H_ACAD_GROUP_DICT);
    pushPair(330, H_ROOT_DICT);
    pushPair(100, 'AcDbDictionary');
    pushPair(281, 1);

    // ACAD_PLOTSTYLENAME (ACDBDICTIONARYWDFLT -> Normal)
    pushPair(0, 'ACDBDICTIONARYWDFLT');
    pushPair(5, H_ACAD_PLOTSTYLE_DICT);
    pushPair(330, H_ROOT_DICT);
    pushPair(100, 'AcDbDictionary');
    pushPair(281, 1);
    pushPair(3, 'Normal');
    pushPair(350, H_PLOTSTYLE_NORMAL);
    pushPair(100, 'AcDbDictionaryWithDefault');
    pushPair(340, H_PLOTSTYLE_NORMAL);

    // ACDBPLACEHOLDER (Normal)
    pushPair(0, 'ACDBPLACEHOLDER');
    pushPair(5, H_PLOTSTYLE_NORMAL);
    pushPair(330, H_ACAD_PLOTSTYLE_DICT);

    // ACAD_LAYOUT
    pushPair(0, 'DICTIONARY');
    pushPair(5, H_ACAD_LAYOUT_DICT);
    pushPair(330, H_ROOT_DICT);
    pushPair(100, 'AcDbDictionary');
    pushPair(281, 1);
    pushPair(3, 'Layout1');
    pushPair(350, H_PAPER_LAYOUT);
    pushPair(3, 'Model');
    pushPair(350, H_MODEL_LAYOUT);

    const emitLayoutObj = (layoutH, layoutName, tabOrder, brH) => {
      pushPair(0, 'LAYOUT');
      pushPair(5, layoutH);
      pushPair(102, '{ACAD_REACTORS');
      pushPair(330, H_ACAD_LAYOUT_DICT);
      pushPair(102, '}');
      pushPair(330, H_ACAD_LAYOUT_DICT);
      pushPair(100, 'AcDbPlotSettings');
      pushPair(1, '');
      pushPair(2, 'none_device');
      pushPair(4, 'Letter');
      pushPair(6, '');
      pushPair(40, '0.0');
      pushPair(41, '0.0');
      pushPair(42, '0.0');
      pushPair(43, '0.0');
      pushPair(44, '215.9');
      pushPair(45, '279.4');
      pushPair(46, '0.0');
      pushPair(47, '0.0');
      pushPair(48, '0.0');
      pushPair(49, '0.0');
      pushPair(140, '0.0');
      pushPair(141, '0.0');
      pushPair(142, '1.0');
      pushPair(143, '1.0');
      pushPair(70, 1712);
      pushPair(72, 0);
      pushPair(73, 0);
      pushPair(74, 5);
      pushPair(7, '');
      pushPair(75, 16);
      pushPair(147, '1.0');
      pushPair(148, '0.0');
      pushPair(149, '0.0');
      pushPair(100, 'AcDbLayout');
      pushPair(1, layoutName);
      pushPair(70, 1);
      pushPair(71, tabOrder);
      pushPair(10, bbox.minX.toFixed(4));
      pushPair(20, bbox.minY.toFixed(4));
      pushPair(11, bbox.maxX.toFixed(4));
      pushPair(21, bbox.maxY.toFixed(4));
      pushPair(12, '0.0');
      pushPair(22, '0.0');
      pushPair(32, '0.0');
      pushPair(14, bbox.minX.toFixed(4));
      pushPair(24, bbox.minY.toFixed(4));
      pushPair(34, '0.0');
      pushPair(15, bbox.maxX.toFixed(4));
      pushPair(25, bbox.maxY.toFixed(4));
      pushPair(35, '0.0');
      pushPair(146, '0.0');
      pushPair(13, '0.0');
      pushPair(23, '0.0');
      pushPair(33, '0.0');
      pushPair(16, '1.0');
      pushPair(26, '0.0');
      pushPair(36, '0.0');
      pushPair(17, '0.0');
      pushPair(27, '1.0');
      pushPair(37, '0.0');
      pushPair(330, brH);
    };
    emitLayoutObj(H_MODEL_LAYOUT, 'Model', 0, H_BR_MODEL);
    emitLayoutObj(H_PAPER_LAYOUT, 'Layout1', 1, H_BR_PAPER);

    pushPair(0, 'ENDSEC');
  }

  pushPair(0, 'EOF');

  if (handseedValueIdx >= 0) {
    dxf[handseedValueIdx] = nextHandle();
  }

  const dxfContent = dxf.join('\r\n') + '\r\n';
  if (opts.returnContentOnly) {
    return {
      dxfContent,
      stats: {
        version: opts.dxfVersion,
        insUnits,
        coordScale,
        unitName: unitCfg.unitName,
        blockMode: opts.blockMode,
        blocksCount: usedBlockDefs.length,
        insertsCount: blockRefs.length,
        segsCount: looseSegs.length,
        circlesCount: looseCircles.length,
        arcsCount: looseArcs.length,
        fillsCount: looseFills.length,
        textsCount: looseTexts.length
      }
    };
  }

  const blob = new Blob([dxfContent], { type: 'application/dxf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const timestamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `Plano_CAD_${unitCfg.unitName.replace(/\s+/g, '_')}_${timestamp}.dxf`;
  a.click();
  URL.revokeObjectURL(url);

  const modeDesc = opts.blockMode === 'explode'
    ? `${looseSegs.length} lín., ${looseCircles.length} círc., ${looseTexts.length} textos (desagrupado)`
    : `${blockRefs.length} INSERT, ${looseSegs.length} lín., ${looseCircles.length} círc., ${looseTexts.length} textos`;
  showToast(`✅ .DXF ${opts.dxfVersion} (${unitCfg.label}, $INSUNITS=${insUnits}) descargado — ${modeDesc}.`);
  return dxfContent;
}

function buildAutoCADCommandString(segs, circles, fills, texts, arcs = []) {
  const lines = ['_-OSNAP _OFF'];
  const fillTris = getFillTriangles(fills);
  for (const t of fillTris) {
    lines.push(`_SOLID ${t.p1.x.toFixed(4)},${t.p1.y.toFixed(4)} ${t.p2.x.toFixed(4)},${t.p2.y.toFixed(4)} ${t.p3.x.toFixed(4)},${t.p3.y.toFixed(4)}  `);
  }
  for (const s of segs) {
    lines.push(`_LINE ${s.x1.toFixed(4)},${s.y1.toFixed(4)} ${s.x2.toFixed(4)},${s.y2.toFixed(4)} `);
  }
  for (const c of circles) {
    lines.push(`_CIRCLE ${c.cx.toFixed(4)},${c.cy.toFixed(4)} ${c.r.toFixed(4)}`);
  }
  for (const a of (arcs || [])) {
    lines.push(`_ARC ${a.x1.toFixed(4)},${a.y1.toFixed(4)} ${a.mx.toFixed(4)},${a.my.toFixed(4)} ${a.x2.toFixed(4)},${a.y2.toFixed(4)}`);
  }
  for (const t of (texts || [])) {
    lines.push(`_-TEXT ${t.x.toFixed(4)},${t.y.toFixed(4)} ${(t.height || 0.12).toFixed(4)} ${(t.rotation || 0).toFixed(2)} ${t.text}`);
  }
  lines.push('_ZOOM _E');
  return lines.join('\r\n') + '\r\n';
}

function exportToSCR() {
  const onlySelected = state.selectedIds.size > 0;
  const segs = getAllExpandedSegments(onlySelected);
  const circles = getAllExpandedCircles(onlySelected);
  const arcs = getAllExpandedArcs(onlySelected);
  const fills = getAllExpandedFills(onlySelected);
  const texts = getAllExpandedTexts(onlySelected);

  if (segs.length === 0 && circles.length === 0 && arcs.length === 0 && fills.length === 0 && texts.length === 0) {
    showToast('⚠️ No hay elementos para exportar a .SCR');
    return;
  }

  const scrContent = buildAutoCADCommandString(segs, circles, fills, texts, arcs);
  const blob = new Blob([scrContent], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const timestamp = new Date().toISOString().slice(0, 10);
  a.href = url;
  a.download = `Dibujar_en_AutoCAD_${timestamp}.scr`;
  a.click();
  URL.revokeObjectURL(url);

  showToast('⚡ Archivo .SCR descargado: Arrástralo con el ratón directo al Espacio Modelo de AutoCAD');
}

function copyAutoCADScriptToClipboard() {
  const onlySelected = state.selectedIds.size > 0;
  const segs = getAllExpandedSegments(onlySelected);
  const circles = getAllExpandedCircles(onlySelected);
  const arcs = getAllExpandedArcs(onlySelected);
  const fills = getAllExpandedFills(onlySelected);
  const texts = getAllExpandedTexts(onlySelected);

  if (segs.length === 0 && circles.length === 0 && arcs.length === 0 && fills.length === 0 && texts.length === 0) {
    showToast('⚠️ No hay elementos para copiar');
    return;
  }

  const scriptText = buildAutoCADCommandString(segs, circles, fills, texts, arcs);

  navigator.clipboard.writeText(scriptText).then(() => {
    showToast(
      `📋 Copiado: En AutoCAD haz clic en la BARRA DE COMANDOS inferior ("Escribe un comando") y pulsa Ctrl+V`
    );
  });
}

// Genera e imprime/descarga un PDF 100% vectorial de la hoja de papel definida en la pestaña Vista
function hexToPdfRgb(hexColor) {
  const clean = String(hexColor || '#000000').replace('#', '');
  if (clean.length !== 6) return '0 0 0';
  const r = (parseInt(clean.slice(0, 2), 16) / 255).toFixed(3);
  const g = (parseInt(clean.slice(2, 4), 16) / 255).toFixed(3);
  const b = (parseInt(clean.slice(4, 6), 16) / 255).toFixed(3);
  return `${r} ${g} ${b}`;
}

function getPdfPrintLayerColor(layerId) {
  const l = getLayerById(layerId);
  if (!l) return '#000000';
  if (l.autoLightContrast === false) return l.color || '#000000';
  if (l.id === 'MUROS' && normalizeHexColor(l.color, '#ffffff') === '#ffffff') return '#000000';
  return l.lightColor || computeAutoLightColor(l.color || '#000000');
}

const PDF_WINANSI_EXTRA_MAP = {
  0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85,
  0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A,
  0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E, 0x2018: 0x91, 0x2019: 0x92,
  0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97,
  0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C,
  0x017E: 0x9E, 0x0178: 0x9F
};

const PDF_FONT_SLOTS = {
  'Arial:regular': { resName: '/F1', fallbackBaseFont: 'Helvetica' },
  'Txt:regular': { resName: '/F2', fallbackBaseFont: 'Courier' },
  'Arial:bold': { resName: '/F3', fallbackBaseFont: 'Helvetica-Bold' },
  'RomanS:regular': { resName: '/F4', fallbackBaseFont: 'Helvetica' },
  'RomanS:bold': { resName: '/F5', fallbackBaseFont: 'Helvetica-Bold' },
  'Simplex:regular': { resName: '/F6', fallbackBaseFont: 'Courier' },
  'Simplex:bold': { resName: '/F7', fallbackBaseFont: 'Courier-Bold' },
  'ISOCP:regular': { resName: '/F8', fallbackBaseFont: 'Helvetica' },
  'ISOCP:bold': { resName: '/F9', fallbackBaseFont: 'Helvetica-Bold' },
  'Txt:bold': { resName: '/F10', fallbackBaseFont: 'Courier-Bold' }
};

function encodePdfWinAnsiString(str) {
  let out = '';
  const s = String(str || '')
    .replace(/\u2264/g, '<=')
    .replace(/\u2265/g, '>=')
    .replace(/\u2126|\u03A9/g, 'Ohm');
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code === 40 || code === 41 || code === 92) {
      out += '\\' + s[i];
    } else if (code >= 32 && code <= 126) {
      out += s[i];
    } else if (code >= 160 && code <= 255) {
      out += '\\' + code.toString(8).padStart(3, '0');
    } else if (PDF_WINANSI_EXTRA_MAP[code] !== undefined) {
      out += '\\' + PDF_WINANSI_EXTRA_MAP[code].toString(8).padStart(3, '0');
    } else {
      out += ' ';
    }
  }
  return out;
}

function frameNeedsImageCanvasTransform(frame) {
  if (!frame || frame.type !== 'imageFrame') return false;
  return normalizeImageRotation(frame.imgRotation) !== 0 || isImageCropActive(frame.imgCrop);
}

async function ensureVistaPdfImagesReady(needCanvasImage = false) {
  const imageFrames = state.entities.filter(e => e && e.type === 'imageFrame' && e.imageId);
  const rawJpegMap = new Map();
  for (const frame of imageFrames) {
    const asset = state.embeddedImages ? state.embeddedImages[frame.imageId] : null;
    if (!asset) continue;
    if (!asset.objectUrl && !asset.dataUrl) {
      await PLEStorage.hydrateImageAssetObjectUrl(asset);
    }
    const needsTransform = frameNeedsImageCanvasTransform(frame);
    const blob = await PLEStorage.getBlobForImageAsset(asset);
    const mime = (asset.mimeType || (blob && blob.type) || '').toLowerCase();
    if (!needCanvasImage && !needsTransform && blob && (mime === 'image/jpeg' || mime === 'image/jpg')) {
      try {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        if (bytes.length >= 4) {
          let binStr = '';
          const STEP = 32768;
          for (let i = 0; i < bytes.length; i += STEP) {
            binStr += String.fromCharCode.apply(null, bytes.subarray(i, i + STEP));
          }
          rawJpegMap.set(frame.imageId, {
            binary: binStr,
            width: Math.max(1, Math.round(asset.naturalWidth || 100)),
            height: Math.max(1, Math.round(asset.naturalHeight || 100))
          });
          continue;
        }
      } catch (e) { }
    }
    const img = getOrLoadCachedImage(frame.imageId);
    if (img && (!img.complete || img.naturalWidth === 0)) {
      await new Promise(resolve => {
        img.addEventListener('load', resolve, { once: true });
        img.addEventListener('error', resolve, { once: true });
        setTimeout(resolve, 2000);
      });
    }
  }
  return rawJpegMap;
}

function getPdfJpegBytesForImageAsset(asset, preloadedJpegMap = null, grayscale = false, frame = null) {
  if (!asset || typeof atob !== 'function') return null;
  const rotDeg = frame ? normalizeImageRotation(frame.imgRotation) : 0;
  const crop = frame ? normalizeImageCrop(frame.imgCrop) : { x: 0, y: 0, w: 1, h: 1 };
  const needsTransform = rotDeg !== 0 || isImageCropActive(crop);

  if (!grayscale && !needsTransform && preloadedJpegMap && asset.id && preloadedJpegMap.has(asset.id)) {
    return preloadedJpegMap.get(asset.id);
  }
  let jpegDataUrl = null;
  let outW = Math.max(1, Math.round(asset.naturalWidth || 100));
  let outH = Math.max(1, Math.round(asset.naturalHeight || 100));
  const rawUrl = asset.dataUrl ? String(asset.dataUrl) : '';
  if (!grayscale && !needsTransform && rawUrl && /^data:image\/jpe?g;base64,/i.test(rawUrl)) {
    jpegDataUrl = rawUrl;
  } else {
    try {
      const cached = getOrLoadCachedImage(asset.id);
      if (cached && cached.complete && cached.naturalWidth > 0 && typeof document !== 'undefined') {
        const { rotW, rotH } = getRotatedImageDimensions(cached.naturalWidth, cached.naturalHeight, rotDeg);
        let targetW = Math.max(1, Math.round(rotW * crop.w));
        let targetH = Math.max(1, Math.round(rotH * crop.h));
        const maxDim = 4096;
        if (Math.max(targetW, targetH) > maxDim) {
          const s = maxDim / Math.max(targetW, targetH);
          targetW = Math.max(1, Math.round(targetW * s));
          targetH = Math.max(1, Math.round(targetH * s));
        }
        outW = targetW;
        outH = targetH;
        const off = document.createElement('canvas');
        off.width = outW;
        off.height = outH;
        const octx = off.getContext && off.getContext('2d');
        if (octx && typeof octx.drawImage === 'function' && typeof off.toDataURL === 'function') {
          octx.fillStyle = '#ffffff';
          octx.fillRect(0, 0, off.width, off.height);
          drawTransformedImageToCtx(octx, cached, 0, 0, off.width, off.height, rotDeg, crop);
          if (grayscale && typeof octx.getImageData === 'function' && typeof octx.putImageData === 'function') {
            const imgData = octx.getImageData(0, 0, off.width, off.height);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const gray = Math.round(0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]);
              d[i] = gray;
              d[i + 1] = gray;
              d[i + 2] = gray;
            }
            octx.putImageData(imgData, 0, 0);
          }
          const converted = off.toDataURL('image/jpeg', 0.92);
          if (/^data:image\/jpe?g;base64,/i.test(converted)) jpegDataUrl = converted;
        }
      }
    } catch (e) { }
  }
  if (!jpegDataUrl && !needsTransform && preloadedJpegMap && asset.id && preloadedJpegMap.has(asset.id)) {
    return preloadedJpegMap.get(asset.id);
  }
  if (!jpegDataUrl) return null;
  try {
    const b64 = jpegDataUrl.split(',')[1];
    const binStr = atob(b64);
    if (!binStr || binStr.length < 4) return null;
    return {
      binary: binStr,
      width: outW,
      height: outH
    };
  } catch (e) {
    return null;
  }
}

function sanitizePdfFileName(rawName, fallbackBase = 'Plano_Electrico') {
  let clean = String(rawName || '')
    .trim()
    .replace(/\.pdf$/i, '')
    .replace(/[<>:"/\\|?*\x00-\x1f]+/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/[. ]+$/g, '')
    .trim();
  if (!clean) clean = fallbackBase;
  return `${clean}.pdf`;
}

function getDefaultVistaPdfFileName() {
  const baseDoc = (state.docName && state.docName !== DEFAULT_DOC_NAME)
    ? state.docName.replace(/\.(ple|json|pdf)$/i, '')
    : 'Plano_Electrico';
  return sanitizePdfFileName(baseDoc);
}

function formatPdfCreationDate(now = new Date()) {
  const d = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  const p = n => String(n).padStart(2, '0');
  return `D:${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
}

function buildVistaSheetPdfData(preloadedJpegMap = null, pdfOptions = null) {
  const wM = Math.max(10, state.vistaPaperWidth || 900);
  const hM = Math.max(10, state.vistaPaperHeight || 600);

  const opts = {
    colorMode: 'bw',        // 'bw' (por defecto) | 'layer'
    grayscaleImages: false, // solo aplica en modo 'bw'
    baseLineWidthMm: 0.10,  // grosor técnico predeterminado en mm (0 = hairline)
    includedLayerIds: null, // Set de IDs de capa, o null para usar visible && printable
    ...(pdfOptions && typeof pdfOptions === 'object' ? pdfOptions : {})
  };
  const isColorLayers = opts.colorMode === 'layer';
  const convertImagesGrayscale = !isColorLayers && !!opts.grayscaleImages;
  const baseLineWidthMm = (typeof opts.baseLineWidthMm === 'number' && Number.isFinite(opts.baseLineWidthMm) && opts.baseLineWidthMm > 0)
    ? opts.baseLineWidthMm
    : 0;

  // Dimensiones físicas exactas en milímetros (1 pulgada = 25.4 mm = 72 pt)
  // Si la hoja excede el límite estándar de 14400 pt (5080 mm), aplicar /UserUnit para conservar escala física 1:1
  const PT_PER_MM = 72 / 25.4;
  const rawMaxPt = Math.max(wM, hM) * PT_PER_MM;
  const userUnit = rawMaxPt > 14400 ? Math.ceil(rawMaxPt / 14400) : 1;
  const scalePt = PT_PER_MM / userUnit;
  const pageW = Number((wM * scalePt).toFixed(2));
  const pageH = Number((hM * scalePt).toFixed(2));
  const basePdfWStr = baseLineWidthMm > 0 ? (baseLineWidthMm * scalePt).toFixed(3) : '0';

  const isLayerIncluded = (lid) => {
    const resolved = lid || 'MUROS';
    if (opts.includedLayerIds instanceof Set) {
      return opts.includedLayerIds.has(resolved);
    }
    return isLayerVisible(resolved) && isLayerPrintable(resolved);
  };

  const segs = getAllExpandedSegments(false).filter(s => isLayerIncluded(s.layer));
  const circles = getAllExpandedCircles(false).filter(c => isLayerIncluded(c.layer));
  const ellipses = getAllExpandedEllipses(false).filter(el => isLayerIncluded(el.layer));
  const arcs = getAllExpandedArcs(false).filter(a => isLayerIncluded(a.layer));
  const fills = getAllExpandedFills(false).filter(f => isLayerIncluded(f.layer));
  const texts = getAllExpandedTexts(false).filter(t => isLayerIncluded(t.layer));
  const imageFrames = state.entities.filter(e => e && e.type === 'imageFrame' && e.imageId && isLayerIncluded(e.layer));

  const resolvePdfColorRgb = (layerId) => {
    if (isColorLayers) {
      return hexToPdfRgb(getPdfPrintLayerColor(layerId));
    }
    return '0.000 0.000 0.000';
  };

  // Registro de capas nativas PDF 1.5 (Optional Content Groups - OCG)
  const usedPdfOcgMap = new Map(); // layerId -> { resName, layerId, displayName }
  const getPdfOcgResName = (layerId) => {
    const lid = layerId || 'MUROS';
    if (!usedPdfOcgMap.has(lid)) {
      const lObj = getLayerById(lid);
      usedPdfOcgMap.set(lid, {
        resName: `/OC${usedPdfOcgMap.size + 1}`,
        layerId: lid,
        displayName: lObj ? lObj.name : lid
      });
    }
    return usedPdfOcgMap.get(lid).resName;
  };

  // Registro de estados gráficos de transparencia (/ExtGState /CA y /ca)
  const usedPdfAlphas = new Map();
  const getPdfAlphaGsName = (alphaVal) => {
    const key = Number(alphaVal).toFixed(3);
    if (!usedPdfAlphas.has(key)) {
      usedPdfAlphas.set(key, `/GS${usedPdfAlphas.size + 1}`);
    }
    return usedPdfAlphas.get(key);
  };

  const cmds = [];
  let activeOcgRes = null;
  const openPdfLayer = (layerId) => {
    const ocRes = getPdfOcgResName(layerId);
    if (activeOcgRes === ocRes) return;
    if (activeOcgRes) cmds.push('EMC');
    cmds.push(`/OC ${ocRes} BDC`);
    activeOcgRes = ocRes;
  };
  const closePdfLayer = () => {
    if (activeOcgRes) {
      cmds.push('EMC');
      activeOcgRes = null;
    }
  };

  // Fondo blanco limpio de la hoja y recorte exacto al área física del papel [0, 0, pageW, pageH]
  cmds.push('q');
  cmds.push(`0 0 ${pageW} ${pageH} re W n`);
  cmds.push('1 1 1 rg');
  cmds.push(`0 0 ${pageW} ${pageH} re f`);
  cmds.push(`1 J 1 j ${basePdfWStr} w`);

  // 0) Imágenes incrustadas (cuadros de imagen en Vista)
  const pdfImages = [];
  for (const frame of imageFrames) {
    const asset = state.embeddedImages ? state.embeddedImages[frame.imageId] : null;
    const jpg = getPdfJpegBytesForImageAsset(asset, preloadedJpegMap, convertImagesGrayscale, frame);
    if (!jpg) continue;
    openPdfLayer(frame.layer || 'MUROS');
    const imName = `/Im${pdfImages.length + 1}`;
    pdfImages.push({ name: imName, ...jpg });
    const ix = (frame.x * scalePt).toFixed(2);
    const iy = (frame.y * scalePt).toFixed(2);
    const iw = (frame.w * scalePt).toFixed(2);
    const ih = (frame.h * scalePt).toFixed(2);
    cmds.push(`q ${iw} 0 0 ${ih} ${ix} ${iy} cm ${imName} Do Q`);
  }

  // 1) Rellenos (fills, respetando capa OCG y transparencia)
  for (const f of fills) {
    const alpha = getEntityStrokeAlpha(f);
    if (alpha <= 0) continue;
    openPdfLayer(f.layer || 'MUROS');
    const rgb = resolvePdfColorRgb(f.layer);
    const useGs = alpha < 0.999;
    if (useGs) cmds.push(`q ${getPdfAlphaGsName(alpha)} gs`);
    cmds.push(`${rgb} rg`);
    if (f.shape === 'circle') {
      const steps = 32;
      for (let i = 0; i < steps; i++) {
        const ang = (i * 2 * Math.PI) / steps;
        const px = ((f.cx + f.r * Math.cos(ang)) * scalePt).toFixed(2);
        const py = ((f.cy + f.r * Math.sin(ang)) * scalePt).toFixed(2);
        cmds.push(i === 0 ? `${px} ${py} m` : `${px} ${py} l`);
      }
      cmds.push('h f');
    } else if (f.points && f.points.length >= 3) {
      f.points.forEach((pt, idx) => {
        const px = (pt.x * scalePt).toFixed(2);
        const py = (pt.y * scalePt).toFixed(2);
        cmds.push(idx === 0 ? `${px} ${py} m` : `${px} ${py} l`);
      });
      cmds.push('h f');
    }
    if (useGs) cmds.push('Q');
  }

  // 2) Líneas, tablas, bloques y flechas (respetando capa OCG, modo B/N o color, discontinuidad, grosor base y transparencia)
  for (const s of segs) {
    const alpha = getEntityStrokeAlpha(s);
    if (alpha <= 0) continue;
    openPdfLayer(s.layer || 'MUROS');
    const rgb = resolvePdfColorRgb(s.layer);
    const x1 = (s.x1 * scalePt).toFixed(2);
    const y1 = (s.y1 * scalePt).toFixed(2);
    const x2 = (s.x2 * scalePt).toFixed(2);
    const y2 = (s.y2 * scalePt).toFixed(2);
    const gsPrefix = alpha < 0.999 ? `q ${getPdfAlphaGsName(alpha)} gs ` : '';
    const gsSuffix = alpha < 0.999 ? ' Q' : '';
    if (isEntityDashed(s)) {
      const gapMm = normalizeDashGap(s.dashGap, 'vista');
      const gapPt = Math.max(0.2, gapMm * scalePt);
      const dashPt = Math.max(0.3, gapPt * DASH_LENGTH_TO_GAP_RATIO);
      cmds.push(`${gsPrefix}0 J [${dashPt.toFixed(2)} ${gapPt.toFixed(2)}] 0 d ${rgb} RG ${x1} ${y1} m ${x2} ${y2} l S [] 0 d 1 J${gsSuffix}`);
    } else {
      cmds.push(`${gsPrefix}${rgb} RG ${x1} ${y1} m ${x2} ${y2} l S${gsSuffix}`);
    }
  }

  // 3) Círculos (respetando capa OCG, modo B/N o color y transparencia)
  for (const c of circles) {
    const alpha = getEntityStrokeAlpha(c);
    if (alpha <= 0) continue;
    openPdfLayer(c.layer || 'MUROS');
    const rgb = resolvePdfColorRgb(c.layer);
    const useGs = alpha < 0.999;
    if (useGs) cmds.push(`q ${getPdfAlphaGsName(alpha)} gs`);
    cmds.push(`${rgb} RG`);
    const steps = 36;
    for (let i = 0; i < steps; i++) {
      const ang = (i * 2 * Math.PI) / steps;
      const px = ((c.cx + c.r * Math.cos(ang)) * scalePt).toFixed(2);
      const py = ((c.cy + c.r * Math.sin(ang)) * scalePt).toFixed(2);
      cmds.push(i === 0 ? `${px} ${py} m` : `${px} ${py} l`);
    }
    cmds.push('h S');
    if (useGs) cmds.push('Q');
  }

  // 3a) Elipses (respetando capa OCG, estilo continuo/discontinuo y transparencia)
  for (const el of ellipses) {
    const alpha = getEntityStrokeAlpha(el);
    if (alpha <= 0) continue;
    openPdfLayer(el.layer || 'MUROS');
    const rgb = resolvePdfColorRgb(el.layer);
    const elDashed = isEntityDashed(el);
    const useGs = alpha < 0.999;
    if (useGs) cmds.push(`q ${getPdfAlphaGsName(alpha)} gs`);
    if (elDashed) {
      const gapMm = normalizeDashGap(el.dashGap, 'vista');
      const gapPt = Math.max(0.2, gapMm * scalePt);
      const dashPt = Math.max(0.3, gapPt * DASH_LENGTH_TO_GAP_RATIO);
      cmds.push(`0 J [${dashPt.toFixed(2)} ${gapPt.toFixed(2)}] 0 d ${rgb} RG`);
    } else {
      cmds.push(`${rgb} RG`);
    }
    const pts = sampleEllipsePoints(el, 64);
    pts.forEach((pt, idx) => {
      const px = (pt.x * scalePt).toFixed(2);
      const py = (pt.y * scalePt).toFixed(2);
      cmds.push(idx === 0 ? `${px} ${py} m` : `${px} ${py} l`);
    });
    cmds.push(elDashed ? 'h S [] 0 d 1 J' : 'h S');
    if (useGs) cmds.push('Q');
  }

  // 3b) Arcos de 3 puntos (respetando capa OCG, grosor absoluto en mm, discontinuidad y transparencia)
  for (const a of arcs) {
    const alpha = getEntityStrokeAlpha(a);
    if (alpha <= 0) continue;
    const ag = computeArcGeometry(a);
    if (!ag) continue;
    openPdfLayer(a.layer || 'MUROS');
    const rgb = resolvePdfColorRgb(a.layer);
    const swMm = normalizeArcStrokeWidth(a.strokeWidth);
    const pdfW = swMm <= 0 ? basePdfWStr : (swMm * scalePt).toFixed(3);
    const arcDashed = isEntityDashed(a);
    const useGs = alpha < 0.999;
    if (useGs) cmds.push(`q ${getPdfAlphaGsName(alpha)} gs`);
    if (arcDashed) {
      const gapMm = normalizeDashGap(a.dashGap, 'vista');
      const gapPt = Math.max(0.2, gapMm * scalePt);
      const dashPt = Math.max(0.3, gapPt * DASH_LENGTH_TO_GAP_RATIO);
      cmds.push(`0 J [${dashPt.toFixed(2)} ${gapPt.toFixed(2)}] 0 d ${pdfW} w ${rgb} RG`);
    } else {
      cmds.push(`${pdfW} w ${rgb} RG`);
    }
    const pts = sampleArcPoints(ag, 48);
    pts.forEach((pt, idx) => {
      const px = (pt.x * scalePt).toFixed(2);
      const py = (pt.y * scalePt).toFixed(2);
      cmds.push(idx === 0 ? `${px} ${py} m` : `${px} ${py} l`);
    });
    cmds.push(arcDashed ? 'S [] 0 d 1 J' : 'S');
    if (useGs) cmds.push('Q');
    else if (swMm > 0) cmds.push(`${basePdfWStr} w`);
  }

  // 4) Textos (con fuentes TrueType reales embebidas, capa OCG y transparencia)
  const pdfFontBundle = (typeof window !== 'undefined' && window.ELECCON_PDF_FONTS)
    || (typeof globalThis !== 'undefined' && globalThis.ELECCON_PDF_FONTS)
    || null;
  const usedPdfFonts = new Map();
  const getPdfFontEntry = (fontName, isBold) => {
    const canonical = getAutoCADFontInfo(fontName || 'Arial').key;
    const specKey = `${canonical}:${isBold ? 'bold' : 'regular'}`;
    if (usedPdfFonts.has(specKey)) return usedPdfFonts.get(specKey);
    const slot = PDF_FONT_SLOTS[specKey] || PDF_FONT_SLOTS['Arial:regular'];
    const rawDef = (pdfFontBundle && pdfFontBundle[specKey] && typeof atob === 'function')
      ? pdfFontBundle[specKey]
      : null;
    const entry = {
      specKey,
      resName: slot.resName,
      fallbackBaseFont: slot.fallbackBaseFont,
      fontDef: rawDef,
      syntheticBold: Boolean(rawDef && rawDef.syntheticBold)
    };
    usedPdfFonts.set(specKey, entry);
    return entry;
  };

  for (const t of texts) {
    if (!t.text) continue;
    const alpha = getEntityStrokeAlpha(t);
    if (alpha <= 0) continue;
    openPdfLayer(t.layer || 'MUROS');
    const rgb = resolvePdfColorRgb(t.layer);
    const fontEntry = getPdfFontEntry(t.font, Boolean(t.bold));
    const fontSizeNum = Math.max(0.1, (t.height || 0.12) * scalePt);
    const fontSizePt = fontSizeNum.toFixed(2);
    const tx = (t.x * scalePt).toFixed(2);
    const ty = (t.y * scalePt).toFixed(2);
    const rad = ((t.rotation || 0) * Math.PI) / 180;
    const cosNum = Math.cos(rad);
    const sinNum = Math.sin(rad);
    const italicShear = t.italic ? 0.2126 : 0; // ~12° inclinación cursiva compatible con todas las fuentes embebidas
    const tmA = cosNum.toFixed(4);
    const tmB = sinNum.toFixed(4);
    const tmC = (-sinNum + italicShear * cosNum).toFixed(4);
    const tmD = (cosNum + italicShear * sinNum).toFixed(4);
    const encoded = encodePdfWinAnsiString(t.text);
    const useGs = alpha < 0.999;
    if (useGs) cmds.push(`q ${getPdfAlphaGsName(alpha)} gs`);
    if (fontEntry.syntheticBold) {
      const fauxStrokeW = Math.max(0.15, fontSizeNum * 0.028).toFixed(3);
      cmds.push(`BT ${rgb} rg ${rgb} RG ${fauxStrokeW} w 2 Tr ${fontEntry.resName} ${fontSizePt} Tf ${tmA} ${tmB} ${tmC} ${tmD} ${tx} ${ty} Tm (${encoded}) Tj 0 Tr ET`);
    } else {
      cmds.push(`BT ${rgb} rg ${fontEntry.resName} ${fontSizePt} Tf ${tmA} ${tmB} ${tmC} ${tmD} ${tx} ${ty} Tm (${encoded}) Tj ET`);
    }
    if (useGs) cmds.push('Q');
  }

  closePdfLayer();

  if (usedPdfFonts.size === 0) {
    getPdfFontEntry('Arial', false);
  }

  cmds.push('Q');
  const contentStream = cmds.join('\n');

  // Ensamblar documento PDF 1.5 válido con capas OCG nativas, fuentes TrueType embebidas, ExtGState de transparencia, XObjects de imágenes, diccionario /Info y tabla xref exacta
  const extraObjects = [];
  let nextObjNum = 5;
  const fontResPairs = [];
  const fontStreamObjCache = new Map();

  for (const entry of usedPdfFonts.values()) {
    const def = entry.fontDef;
    if (def && def.deflateB64 && Array.isArray(def.widths) && def.widths.length === 224) {
      let fontBinStr = null;
      let streamObjNum = fontStreamObjCache.get(def.deflateB64);
      if (!streamObjNum) {
        try {
          fontBinStr = atob(def.deflateB64);
        } catch (e) {
          fontBinStr = null;
        }
      }
      if (streamObjNum || (fontBinStr && fontBinStr.length > 0)) {
        const fontObjNum = nextObjNum++;
        const descObjNum = nextObjNum++;
        if (!streamObjNum) {
          streamObjNum = nextObjNum++;
          fontStreamObjCache.set(def.deflateB64, streamObjNum);
        }
        fontResPairs.push(`${entry.resName} ${fontObjNum} 0 R`);
        extraObjects.push(
          `${fontObjNum} 0 obj\n<< /Type /Font /Subtype /TrueType /BaseFont /${def.baseFont} /FirstChar 32 /LastChar 255 /Widths [${def.widths.join(' ')}] /FontDescriptor ${descObjNum} 0 R /Encoding /WinAnsiEncoding >>\nendobj\n`
        );
        extraObjects.push(
          `${descObjNum} 0 obj\n<< /Type /FontDescriptor /FontName /${def.baseFont} /Flags ${def.flags} /FontBBox [${def.bbox.join(' ')}] /ItalicAngle ${def.italicAngle || 0} /Ascent ${def.ascent} /Descent ${def.descent} /CapHeight ${def.capHeight} /StemV ${def.stemV || 80} /FontFile2 ${streamObjNum} 0 R >>\nendobj\n`
        );
        if (fontBinStr !== null) {
          extraObjects.push(
            `${streamObjNum} 0 obj\n<< /Length ${fontBinStr.length} /Length1 ${def.length1} /Filter /FlateDecode >>\nstream\n${fontBinStr}\nendstream\nendobj\n`
          );
        }
        continue;
      }
    }
    const fontObjNum = nextObjNum++;
    fontResPairs.push(`${entry.resName} ${fontObjNum} 0 R`);
    extraObjects.push(
      `${fontObjNum} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /${entry.fallbackBaseFont} /Encoding /WinAnsiEncoding >>\nendobj\n`
    );
  }

  const xObjPairs = [];
  for (const im of pdfImages) {
    const imObjNum = nextObjNum++;
    xObjPairs.push(`${im.name} ${imObjNum} 0 R`);
    extraObjects.push(
      `${imObjNum} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${im.width} /Height ${im.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${im.binary.length} >>\nstream\n${im.binary}\nendstream\nendobj\n`
    );
  }

  const gsPairs = [];
  for (const [alphaStr, gsName] of usedPdfAlphas.entries()) {
    const gsObjNum = nextObjNum++;
    gsPairs.push(`${gsName} ${gsObjNum} 0 R`);
    extraObjects.push(
      `${gsObjNum} 0 obj\n<< /Type /ExtGState /CA ${alphaStr} /ca ${alphaStr} >>\nendobj\n`
    );
  }

  // Ordenar capas OCG según el orden de LAYERS en el proyecto
  const layerOrderIdx = new Map(LAYERS.map((l, idx) => [l.id, idx]));
  const sortedOcgs = Array.from(usedPdfOcgMap.values()).sort((a, b) => {
    const ia = layerOrderIdx.has(a.layerId) ? layerOrderIdx.get(a.layerId) : 9999;
    const ib = layerOrderIdx.has(b.layerId) ? layerOrderIdx.get(b.layerId) : 9999;
    return ia - ib;
  });
  const ocPropPairs = [];
  const ocgObjRefs = [];
  for (const oc of sortedOcgs) {
    const ocObjNum = nextObjNum++;
    ocPropPairs.push(`${oc.resName} ${ocObjNum} 0 R`);
    ocgObjRefs.push(`${ocObjNum} 0 R`);
    extraObjects.push(
      `${ocObjNum} 0 obj\n<< /Type /OCG /Name (${encodePdfWinAnsiString(oc.displayName)}) >>\nendobj\n`
    );
  }

  // Metadatos /Info del PDF tomados del cajetín y proyecto
  const caj = state.vistaCajetin || {};
  const pdfTitle = (caj.proyecto && String(caj.proyecto).trim()) || state.docName || 'Plano Electrico';
  const pdfAuthor = (caj.profesional && String(caj.profesional).trim()) || 'ELECCON CAD';
  const pdfSubject = `Lamina ${wM}x${hM} mm (${isColorLayers ? 'Colores de capa' : 'Blanco y Negro'})`;
  const infoObjNum = nextObjNum++;
  extraObjects.push(
    `${infoObjNum} 0 obj\n<< /Title (${encodePdfWinAnsiString(pdfTitle)}) /Author (${encodePdfWinAnsiString(pdfAuthor)}) /Subject (${encodePdfWinAnsiString(pdfSubject)}) /Creator (ELECCON CAD) /Producer (ELECCON CAD PDF 1.5) /CreationDate (${formatPdfCreationDate()}) >>\nendobj\n`
  );

  const fontResStr = fontResPairs.join(' ');
  const xObjRes = xObjPairs.length ? ` /XObject << ${xObjPairs.join(' ')} >>` : '';
  const extGsRes = gsPairs.length ? ` /ExtGState << ${gsPairs.join(' ')} >>` : '';
  const ocPropsRes = ocPropPairs.length ? ` /Properties << ${ocPropPairs.join(' ')} >>` : '';
  const catalogOcProps = ocgObjRefs.length
    ? ` /OCProperties << /OCGs [${ocgObjRefs.join(' ')}] /D << /Name (Capas) /BaseState /ON /Order [${ocgObjRefs.join(' ')}] >> >>`
    : '';
  const userUnitEntry = userUnit > 1 ? ` /UserUnit ${userUnit}` : '';

  const objects = [
    `1 0 obj\n<< /Type /Catalog /Pages 2 0 R${catalogOcProps} >>\nendobj\n`,
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pageW} ${pageH}]${userUnitEntry} /Resources << /Font << ${fontResStr} >>${xObjRes}${extGsRes}${ocPropsRes} >> /Contents 4 0 R >>\nendobj\n`,
    `4 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}\nendstream\nendobj\n`,
    ...extraObjects
  ];

  let pdfText = '%PDF-1.5\n%\xE2\xE3\xCF\xD3\n';
  const offsets = [0];
  for (const obj of objects) {
    offsets.push(pdfText.length);
    pdfText += obj;
  }
  const xrefOffset = pdfText.length;
  pdfText += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i <= objects.length; i++) {
    pdfText += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdfText += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info ${infoObjNum} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;

  const bytes = new Uint8Array(pdfText.length);
  for (let i = 0; i < pdfText.length; i++) {
    bytes[i] = pdfText.charCodeAt(i) & 0xff;
  }

  const blob = new Blob([bytes], { type: 'application/pdf' });
  const defaultFileName = getDefaultVistaPdfFileName();
  return { bytes, blob, defaultFileName, pageW, pageH, wMm: wM, hMm: hM, ocgCount: ocgObjRefs.length };
}

function triggerVistaPdfDownload(blob, fileName, openPreview = true) {
  const finalName = sanitizePdfFileName(fileName);
  const url = URL.createObjectURL(blob);
  const win = openPreview ? window.open(url, '_blank') : null;
  const a = document.createElement('a');
  a.href = url;
  a.download = finalName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  showToast(`Hoja de Vista exportada a PDF vectorial (${finalName})${win ? ' y abierta para imprimir' : ''}`, 'print');
  return { saved: true, method: 'download', fileName: finalName };
}

const pdfModalState = {
  colorMode: 'bw'
};

function setSaveVistaPdfColorMode(mode) {
  pdfModalState.colorMode = mode === 'layer' ? 'layer' : 'bw';
  const btnBW = document.getElementById('btnPdfModeBW');
  const btnColor = document.getElementById('btnPdfModeColor');
  const rowImg = document.getElementById('rowPdfImagesMode');
  if (btnBW) btnBW.classList.toggle('active', pdfModalState.colorMode === 'bw');
  if (btnColor) btnColor.classList.toggle('active', pdfModalState.colorMode === 'layer');
  if (rowImg) {
    rowImg.style.opacity = pdfModalState.colorMode === 'bw' ? '1' : '0.45';
    const sel = document.getElementById('selectPdfImagesMode');
    if (sel) sel.disabled = pdfModalState.colorMode !== 'bw';
  }
  updatePdfPreflightSummaryUI();
}

function getVistaEntityCountsByLayer() {
  const counts = new Map();
  const add = (lid) => {
    const k = lid || 'MUROS';
    counts.set(k, (counts.get(k) || 0) + 1);
  };
  getAllExpandedSegments(false).forEach(s => add(s.layer));
  getAllExpandedCircles(false).forEach(c => add(c.layer));
  getAllExpandedEllipses(false).forEach(el => add(el.layer));
  getAllExpandedArcs(false).forEach(a => add(a.layer));
  getAllExpandedFills(false).forEach(f => add(f.layer));
  getAllExpandedTexts(false).forEach(t => add(t.layer));
  state.entities.filter(e => e && e.type === 'imageFrame' && e.imageId).forEach(im => add(im.layer));
  return counts;
}

function renderPdfModalLayersChecklist() {
  const box = document.getElementById('pdfLayersChecklist');
  if (!box) return;
  const counts = getVistaEntityCountsByLayer();
  box.innerHTML = '';
  LAYERS.forEach(layer => {
    const defaultChecked = (layer.visible !== false) && (layer.printable !== false);
    const cnt = counts.get(layer.id) || 0;
    const lbl = document.createElement('label');
    lbl.className = 'pdf-layer-chk-row';
    const statusTags = [];
    if (layer.visible === false) statusTags.push('oculta');
    if (layer.printable === false) statusTags.push('no impr.');
    const statusHint = statusTags.length ? ` <span style="color:#f87171;font-size:10px;">(${statusTags.join(', ')})</span>` : '';
    lbl.innerHTML = `
      <input type="checkbox" class="pdf-layer-chk" value="${escapeHtml(layer.id)}" ${defaultChecked ? 'checked' : ''} style="width:auto; cursor:pointer;" />
      <span class="layer-dot" style="background:${layer.color};"></span>
      <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(layer.name)}${statusHint}</span>
      <span class="pdf-layer-chk-count">${cnt}</span>
    `;
    const inp = lbl.querySelector('input');
    if (inp) inp.addEventListener('change', updatePdfPreflightSummaryUI);
    box.appendChild(lbl);
  });
}

function setPdfModalLayersSelection(mode) {
  const chks = document.querySelectorAll('#pdfLayersChecklist .pdf-layer-chk');
  chks.forEach(chk => {
    if (mode === 'all') {
      chk.checked = true;
    } else {
      const l = getLayerById(chk.value);
      chk.checked = l ? (l.visible !== false && l.printable !== false) : true;
    }
  });
  updatePdfPreflightSummaryUI();
}

function getPdfModalIncludedLayerIds() {
  const chks = document.querySelectorAll('#pdfLayersChecklist .pdf-layer-chk');
  if (!chks || chks.length === 0) return null;
  const set = new Set();
  chks.forEach(chk => {
    if (chk.checked) set.add(chk.value);
  });
  return set;
}

function countVistaItemsOutsidePaper(includedLayerIds) {
  const wM = Math.max(10, state.vistaPaperWidth || 900);
  const hM = Math.max(10, state.vistaPaperHeight || 600);
  const tol = 0.6;
  const outOfBox = (x, y) => x < -tol || x > wM + tol || y < -tol || y > hM + tol;
  const isInc = (lid) => !(includedLayerIds instanceof Set) || includedLayerIds.has(lid || 'MUROS');
  let outside = 0;
  for (const s of getAllExpandedSegments(false)) {
    if (!isInc(s.layer)) continue;
    if (outOfBox(s.x1, s.y1) || outOfBox(s.x2, s.y2)) outside++;
  }
  for (const c of getAllExpandedCircles(false)) {
    if (!isInc(c.layer)) continue;
    if (outOfBox(c.cx - c.r, c.cy - c.r) || outOfBox(c.cx + c.r, c.cy + c.r)) outside++;
  }
  for (const el of getAllExpandedEllipses(false)) {
    if (!isInc(el.layer)) continue;
    const eb = getEllipseBounds(el);
    if (outOfBox(eb.minX, eb.minY) || outOfBox(eb.maxX, eb.maxY)) outside++;
  }
  for (const a of getAllExpandedArcs(false)) {
    if (!isInc(a.layer)) continue;
    const ag = computeArcGeometry(a);
    if (ag && (outOfBox(ag.minX, ag.minY) || outOfBox(ag.maxX, ag.maxY))) outside++;
  }
  for (const im of state.entities) {
    if (!im || im.type !== 'imageFrame' || !im.imageId || !isInc(im.layer)) continue;
    if (outOfBox(im.x, im.y) || outOfBox(im.x + im.w, im.y + im.h)) outside++;
  }
  return outside;
}

function updatePdfPreflightSummaryUI() {
  const box = document.getElementById('pdfPreflightSummary');
  if (!box) return;
  const wM = Math.max(10, state.vistaPaperWidth || 900);
  const hM = Math.max(10, state.vistaPaperHeight || 600);
  const incSet = getPdfModalIncludedLayerIds();
  const incCount = incSet ? incSet.size : LAYERS.length;
  const excludedCount = Math.max(0, LAYERS.length - incCount);
  const outsideCount = countVistaItemsOutsidePaper(incSet);
  const modeTxt = pdfModalState.colorMode === 'layer'
    ? 'Colores de capa (con transparencia)'
    : 'Blanco y Negro (respetando transparencia)';

  const items = [];
  items.push(`<div class="pdf-preflight-item info">${msIcon('straighten', 'ms-sm')} <span>Tamaño exacto PDF: <b>${wM} × ${hM} mm</b> (escala física 1:1) · ${modeTxt}</span></div>`);
  items.push(`<div class="pdf-preflight-item ok">${msIcon('category', 'ms-sm')} <span>Capas PDF seleccionables (OCG): <b>${incCount}</b> incluida(s)${excludedCount > 0 ? ` · <b>${excludedCount}</b> excluida(s)` : ''}</span></div>`);

  if (incCount === 0) {
    items.push(`<div class="pdf-preflight-item warn">${msIcon('warning', 'ms-sm')} <span>No hay capas marcadas: el PDF se exportará en blanco.</span></div>`);
  }
  if (outsideCount > 0) {
    items.push(`<div class="pdf-preflight-item warn">${msIcon('warning', 'ms-sm')} <span><b>${outsideCount}</b> elemento(s) sobresalen del borde de la hoja (${wM} × ${hM} mm) y quedarán recortados.</span></div>`);
  }
  if (state.vistaCajetin && state.vistaCajetin.visible && state.vistaCajetin.fecha) {
    const now = new Date();
    const todayStr = `${String(now.getDate()).padStart(2, '0')}/${String(now.getMonth() + 1).padStart(2, '0')}/${now.getFullYear()}`;
    if (String(state.vistaCajetin.fecha).trim() !== todayStr) {
      items.push(`<div class="pdf-preflight-item info">${msIcon('today', 'ms-sm')} <span>Fecha en cajetín: <b>${escapeHtml(state.vistaCajetin.fecha)}</b> (hoy es ${todayStr}).</span></div>`);
    }
  }
  box.innerHTML = items.join('');
}

function readPdfOptionsFromModal() {
  const selW = document.getElementById('selectPdfBaseLineWidth');
  const selImg = document.getElementById('selectPdfImagesMode');
  const parsedW = selW ? parseFloat(selW.value) : NaN;
  const baseLineWidthMm = Number.isFinite(parsedW) && parsedW >= 0 ? parsedW : 0.10;
  const grayscaleImages = pdfModalState.colorMode === 'bw' && selImg && selImg.value === 'grayscale';
  const includedLayerIds = getPdfModalIncludedLayerIds();
  return {
    colorMode: pdfModalState.colorMode,
    grayscaleImages,
    baseLineWidthMm,
    includedLayerIds
  };
}

function closeSaveVistaPdfModal() {
  const modal = document.getElementById('modalSaveVistaPDF');
  if (modal) modal.classList.remove('open');
}

function openSaveVistaPdfModal() {
  const modal = document.getElementById('modalSaveVistaPDF');
  const inp = document.getElementById('inputSaveVistaPdfName');
  const chk = document.getElementById('chkSaveVistaPdfPreview');
  const defaultName = getDefaultVistaPdfFileName();
  if (!modal || !inp) {
    const data = buildVistaSheetPdfData(null, { colorMode: 'bw' });
    return triggerVistaPdfDownload(data.blob, defaultName, true);
  }
  inp.value = defaultName.replace(/\.pdf$/i, '');
  if (chk) chk.checked = true;
  setSaveVistaPdfColorMode('bw'); // Blanco y Negro por defecto
  renderPdfModalLayersChecklist();
  updatePdfPreflightSummaryUI();
  modal.classList.add('open');
  setTimeout(() => {
    inp.focus();
    inp.select();
  }, 20);
  return { openedModal: true };
}

async function trySaveVistaPdfWithNativePicker(blob, suggestedName, openPreview = true) {
  if (typeof window.showSaveFilePicker !== 'function') {
    return { saved: false, unavailable: true };
  }
  const cleanName = sanitizePdfFileName(suggestedName);
  try {
    const handle = await window.showSaveFilePicker({
      suggestedName: cleanName,
      types: [{
        description: 'Documento PDF (*.pdf)',
        accept: { 'application/pdf': ['.pdf'] }
      }]
    });
    const writable = await handle.createWritable();
    await writable.write(blob);
    await writable.close();
    const savedName = (handle && handle.name) ? handle.name : cleanName;
    let win = null;
    if (openPreview) {
      const url = URL.createObjectURL(blob);
      win = window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    showToast(`PDF guardado como "${savedName}"${win ? ' y abierto para imprimir' : ''}`, 'print');
    return { saved: true, method: 'picker', fileName: savedName };
  } catch (err) {
    if (err && err.name === 'AbortError') {
      showToast('Exportación de PDF cancelada', 'warning');
      return { saved: false, cancelled: true, method: 'picker' };
    }
    return { saved: false, unavailable: true, error: err };
  }
}

async function confirmSaveVistaPdfModal() {
  const inp = document.getElementById('inputSaveVistaPdfName');
  const chk = document.getElementById('chkSaveVistaPdfPreview');
  const openPreview = chk ? !!chk.checked : true;
  const pdfOpts = readPdfOptionsFromModal();
  const preloadedImgs = await ensureVistaPdfImagesReady(pdfOpts.grayscaleImages);
  const data = buildVistaSheetPdfData(preloadedImgs, pdfOpts);
  const chosenName = sanitizePdfFileName(inp ? inp.value : data.defaultFileName, data.defaultFileName.replace(/\.pdf$/i, ''));

  const pickerRes = await trySaveVistaPdfWithNativePicker(data.blob, chosenName, openPreview);
  if (pickerRes.saved) {
    closeSaveVistaPdfModal();
    return pickerRes;
  }
  if (pickerRes.cancelled) {
    return pickerRes;
  }
  closeSaveVistaPdfModal();
  return triggerVistaPdfDownload(data.blob, chosenName, openPreview);
}

async function openSaveVistaPdfFlow() {
  // Siempre abrir primero el diálogo previo para elegir B/N o Colores de Capa, grosor base, capas y verificar
  return openSaveVistaPdfModal();
}

function printVistaSheetToPDF(customFileName = null, openPreview = true, pdfOptions = null) {
  const data = buildVistaSheetPdfData(null, pdfOptions || { colorMode: 'bw' });
  const fileName = customFileName ? sanitizePdfFileName(customFileName) : data.defaultFileName;
  return triggerVistaPdfDownload(data.blob, fileName, openPreview);
}

