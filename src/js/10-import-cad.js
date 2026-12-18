// =========================================================================
// 10. IMPORTAR / PEGAR VECTORES DESDE ARCHIVOS .DXF O COMANDOS AUTOCAD
// =========================================================================
function sampleBulgeArc(p1, p2, bulge, layer) {
  if (!bulge || Math.abs(bulge) < 1e-5) {
    return [{ type: 'line', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, layer }];
  }
  const chordDx = p2.x - p1.x;
  const chordDy = p2.y - p1.y;
  const chord = Math.hypot(chordDx, chordDy);
  if (chord < 1e-6) return [];

  const theta = 4 * Math.atan(bulge);
  const radius = chord / (2 * Math.sin(Math.abs(theta) / 2));
  const d = radius * Math.cos(Math.abs(theta) / 2);
  const mx = (p1.x + p2.x) / 2;
  const my = (p1.y + p2.y) / 2;
  const sign = bulge > 0 ? 1 : -1;
  const nx = (-chordDy / chord) * sign;
  const ny = (chordDx / chord) * sign;
  const cx = mx + nx * d * (Math.abs(bulge) <= 1 ? 1 : -1);
  const cy = my + ny * d * (Math.abs(bulge) <= 1 ? 1 : -1);

  const startAng = Math.atan2(p1.y - cy, p1.x - cx);
  const steps = Math.max(6, Math.min(24, Math.ceil(Math.abs(theta) / (Math.PI / 12))));
  const segs = [];
  let prevX = p1.x;
  let prevY = p1.y;
  for (let i = 1; i <= steps; i++) {
    const ang = startAng + (i / steps) * theta;
    const nxPt = cx + radius * Math.cos(ang);
    const nyPt = cy + radius * Math.sin(ang);
    segs.push({ type: 'line', x1: prevX, y1: prevY, x2: nxPt, y2: nyPt, layer });
    prevX = nxPt;
    prevY = nyPt;
  }
  return segs;
}

const DXF_INSUNITS_TO_METERS = {
  1: 0.0254, // Pulgadas
  2: 0.3048, // Pies
  4: 0.001,  // Milímetros
  5: 0.01,   // Centímetros
  6: 1.0     // Metros
};
const DXF_INSUNITS_NAMES = {
  0: 'Sin unidades (0)',
  1: 'Pulgadas (1)',
  2: 'Pies (2)',
  4: 'Milímetros (4)',
  5: 'Centímetros (5)',
  6: 'Metros (6)'
};

function mapDXFFontFileToKey(fontFile) {
  const f = String(fontFile || '').toLowerCase();
  if (f.includes('romans')) return 'RomanS';
  if (f.includes('simplex')) return 'Simplex';
  if (f.includes('isocp')) return 'ISOCP';
  if (f.includes('txt') || f.includes('monotxt')) return 'Txt';
  return 'Arial';
}

function cleanDXFMTextString(rawStr, baseHeight = 0.12) {
  let s = String(rawStr === undefined || rawStr === null ? '' : rawStr);
  // Proteger escapes literales de AutoCAD
  s = s.replace(/\\\\/g, '\uE001').replace(/\\\{/g, '\uE002').replace(/\\\}/g, '\uE003');
  // Unicode y símbolos DXF estándar
  s = s.replace(/\\U\+([0-9A-Fa-f]{4})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)));
  s = s.replace(/%%[cC]/g, 'Ø').replace(/%%[dD]/g, '°').replace(/%%[pP]/g, '±').replace(/%%[uUoO]/g, '');
  // Espacios de no ruptura y saltos de párrafo/línea en MTEXT
  s = s.replace(/\\~/g, ' ').replace(/\\[PNpn]/g, '\n');

  // Detectar altura explícita dominante (\H0.20; o \H1.5x;) si aparece antes del texto visible
  let effectiveHeight = baseHeight;
  const stripLeadingGroups = s.replace(/^(?:\{|\\[fFCWHTQAp][^;]*;|\\[LlOoKk])+/g, '');
  const hLeadingMatch = s.match(/^(?:[{}]|\\[fFCWTQAp][^;]*;|\\[LlOoKk])*\\H([0-9]+(?:\.[0-9]+)?)(x?);/i);
  if (hLeadingMatch && stripLeadingGroups !== null) {
    const hv = parseFloat(hLeadingMatch[1]);
    if (Number.isFinite(hv) && hv > 0) {
      effectiveHeight = hLeadingMatch[2] ? baseHeight * hv : hv;
    }
  }

  // Fracciones apiladas \Snum/den; o \Snum^den;
  s = s.replace(/\\S([^;^#/]+)[/^#]([^;]*);/g, (_, a, b) => (b && b.trim() ? `${a.trim()}/${b.trim()}` : a.trim()));
  // Quitar códigos de formato MTEXT (fuente \f...|b0...;, color \C...;, altura \H...;, alineación \A...;, párrafo \p...;, etc.)
  s = s.replace(/\\[fFCcHWTQAp][^;]*;/g, '');
  s = s.replace(/\\[LlOoKk]/g, '');
  s = s.replace(/[{}]/g, '');
  s = s.replace(/\uE001/g, '\\').replace(/\uE002/g, '{').replace(/\uE003/g, '}');

  const cleanedLines = s.split('\n').map(l => l.replace(/\s+$/g, ''));
  const text = cleanedLines.join('\n').trim();
  return { text, effectiveHeight };
}

function wrapDXFTextLinesByWidth(lines, maxBoxWidth, fontKey, height, widthFactor = 1.0) {
  if (!Number.isFinite(maxBoxWidth) || maxBoxWidth <= height * 1.5) return lines;
  const out = [];
  for (const line of lines) {
    const words = line.split(/\s+/).filter(Boolean);
    if (words.length <= 1) {
      out.push(line);
      continue;
    }
    let cur = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${cur} ${words[i]}`;
      const estW = measureWorldTextWidth(candidate, fontKey, height) * widthFactor;
      if (estW <= maxBoxWidth * 1.02) {
        cur = candidate;
      } else {
        out.push(cur);
        cur = words[i];
      }
    }
    out.push(cur);
  }
  return out;
}

function buildDXFInsertMatrix(insX, insY, sx, sy, rotDeg, baseX, baseY) {
  const rad = (rotDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  const a = cos * sx;
  const b = sin * sx;
  const c = -sin * sy;
  const d = cos * sy;
  return {
    a, b, c, d,
    tx: insX - (a * baseX + c * baseY),
    ty: insY - (b * baseX + d * baseY)
  };
}

function composeDXFAffine(p, ch) {
  return {
    a: p.a * ch.a + p.c * ch.b,
    b: p.b * ch.a + p.d * ch.b,
    c: p.a * ch.c + p.c * ch.d,
    d: p.b * ch.c + p.d * ch.d,
    tx: p.a * ch.tx + p.c * ch.ty + p.tx,
    ty: p.b * ch.tx + p.d * ch.ty + p.ty
  };
}

function applyDXFAffinePt(m, x, y) {
  return {
    x: m.a * x + m.c * y + m.tx,
    y: m.b * x + m.d * y + m.ty
  };
}

function parseDXFWithMetadata(rawText, scaleOption = 'auto', options = {}) {
  const parsedCommands = [];
  const rawLines = String(rawText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');

  // 1) Comandos rápidos tipo _LINE / _CIRCLE pegados directamente
  const cmdScale = typeof scaleOption === 'number' && Number.isFinite(scaleOption) && scaleOption > 0 ? scaleOption : 1.0;
  let foundCommand = false;
  for (const line of rawLines) {
    const trimmed = line.trim();
    const mLine = trimmed.match(/^_?LINE\s+([+-]?\d*\.?\d+),([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+),([+-]?\d*\.?\d+)/i);
    if (mLine) {
      foundCommand = true;
      parsedCommands.push({
        type: 'line',
        x1: parseFloat(mLine[1]) * cmdScale,
        y1: parseFloat(mLine[2]) * cmdScale,
        x2: parseFloat(mLine[3]) * cmdScale,
        y2: parseFloat(mLine[4]) * cmdScale,
        layer: state.activeLayer
      });
      continue;
    }
    const mCircle = trimmed.match(/^_?CIRCLE\s+([+-]?\d*\.?\d+),([+-]?\d*\.?\d+)\s+([+-]?\d*\.?\d+)/i);
    if (mCircle) {
      foundCommand = true;
      parsedCommands.push({
        type: 'circle',
        cx: parseFloat(mCircle[1]) * cmdScale,
        cy: parseFloat(mCircle[2]) * cmdScale,
        r: parseFloat(mCircle[3]) * cmdScale,
        layer: state.activeLayer
      });
      continue;
    }
  }
  if (foundCommand && parsedCommands.length > 0) {
    return {
      entities: parsedCommands,
      meta: {
        insUnits: 0,
        detectedUnitName: 'Comandos directos',
        appliedScale: cmdScale,
        targetUnitName: state.workspaceMode === 'vista' ? 'Milímetros (Vista)' : 'Metros (Plano)',
        counts: { total: parsedCommands.length, lines: 0, circles: 0, texts: 0, fills: 0, inserts: 0 }
      }
    };
  }

  // 2) Parsear archivo .DXF estándar (Pares código / valor)
  const pairs = [];
  for (let i = 0; i < rawLines.length - 1; i += 2) {
    const code = parseInt(rawLines[i].trim(), 10);
    const val = rawLines[i + 1].trim();
    if (!isNaN(code)) {
      pairs.push({ code, val });
    }
  }
  if (pairs.length === 0) {
    return { entities: [], meta: null };
  }

  function mapDXFLayer(rawLayer) {
    if (!rawLayer) return state.activeLayer;
    const up = rawLayer.toUpperCase();
    const exact = LAYERS.find(l => l.id === up);
    if (exact) return exact.id;
    if (up.includes('ELECT') || up.includes('CABLE') || up.includes('LUM') || up.includes('ILUM') || up.includes('TOMA')) return 'ELECTRICO';
    if (up.includes('PUERT') || up.includes('VENT') || up.includes('DOOR') || up.includes('WIN')) return 'PUERTAS_VENT';
    if (up.includes('MUEB') || up.includes('MOB') || up.includes('FURN') || up.includes('SANIT')) return 'MOBILIARIO';
    if (up.includes('COL') || up.includes('EST') || up.includes('EJE')) return 'ESTRUCTURA';
    if (up.includes('COT') || up.includes('DIM') || up.includes('TEXT') || up.includes('NOTAS')) return 'COTAS_AUX';
    return state.activeLayer;
  }

  const headerInfo = { insUnits: 0, measurement: 1, hasInsUnits: false };
  const styleMap = new Map();
  const dxfBlocks = new Map();
  const rawModelEntities = [];
  const rawPaperEntities = [];

  let currentSection = '';
  let currentHeaderVar = '';
  let currentTable = '';
  let inBlockDef = false;
  let currentBlockName = '';
  let currentBlockBase = { x: 0, y: 0 };
  let currentBlockRecords = [];
  let activePolyRecord = null;
  let activePolyVertices = [];

  let idx = 0;
  while (idx < pairs.length) {
    const p = pairs[idx];
    if (p.code === 0 && p.val.toUpperCase() === 'SECTION') {
      if (idx + 1 < pairs.length && pairs[idx + 1].code === 2) {
        currentSection = pairs[idx + 1].val.toUpperCase();
        currentHeaderVar = '';
        currentTable = '';
        idx += 2;
        continue;
      }
    } else if (p.code === 0 && p.val.toUpperCase() === 'ENDSEC') {
      currentSection = '';
      currentHeaderVar = '';
      currentTable = '';
      inBlockDef = false;
      idx++;
      continue;
    }

    if (currentSection === 'HEADER') {
      if (p.code === 9) {
        currentHeaderVar = p.val.toUpperCase();
      } else if (currentHeaderVar === '$INSUNITS' && p.code === 70) {
        headerInfo.insUnits = parseInt(p.val, 10) || 0;
        headerInfo.hasInsUnits = true;
      } else if (currentHeaderVar === '$MEASUREMENT' && p.code === 70) {
        headerInfo.measurement = parseInt(p.val, 10) || 1;
      }
      idx++;
      continue;
    }

    if (currentSection === 'TABLES') {
      if (p.code === 0 && p.val.toUpperCase() === 'TABLE') {
        if (idx + 1 < pairs.length && pairs[idx + 1].code === 2) {
          currentTable = pairs[idx + 1].val.toUpperCase();
        }
        idx++;
        continue;
      }
      if (p.code === 0 && p.val.toUpperCase() === 'ENDTAB') {
        currentTable = '';
        idx++;
        continue;
      }
      if (currentTable === 'STYLE' && p.code === 0 && p.val.toUpperCase() === 'STYLE') {
        idx++;
        let stName = '';
        let stFixedH = 0;
        let stWidthFactor = 1.0;
        let stFontFile = '';
        while (idx < pairs.length && pairs[idx].code !== 0) {
          const c = pairs[idx].code;
          const v = pairs[idx].val;
          if (c === 2) stName = v.toUpperCase();
          else if (c === 40) stFixedH = parseFloat(v) || 0;
          else if (c === 41) stWidthFactor = parseFloat(v) || 1.0;
          else if (c === 3) stFontFile = v;
          idx++;
        }
        if (stName) {
          styleMap.set(stName, {
            fixedHeight: stFixedH,
            widthFactor: stWidthFactor > 0 ? stWidthFactor : 1.0,
            fontKey: mapDXFFontFileToKey(stFontFile)
          });
        }
        continue;
      }
      idx++;
      continue;
    }

    if (currentSection === 'BLOCKS') {
      if (p.code === 0 && p.val.toUpperCase() === 'BLOCK') {
        inBlockDef = true;
        currentBlockName = '';
        currentBlockBase = { x: 0, y: 0 };
        currentBlockRecords = [];
        activePolyRecord = null;
        activePolyVertices = [];
        idx++;
        while (idx < pairs.length && pairs[idx].code !== 0) {
          if (pairs[idx].code === 2) currentBlockName = pairs[idx].val;
          else if (pairs[idx].code === 10) currentBlockBase.x = parseFloat(pairs[idx].val) || 0;
          else if (pairs[idx].code === 20) currentBlockBase.y = parseFloat(pairs[idx].val) || 0;
          idx++;
        }
        continue;
      } else if (p.code === 0 && p.val.toUpperCase() === 'ENDBLK') {
        if (inBlockDef && currentBlockName) {
          dxfBlocks.set(currentBlockName, { base: currentBlockBase, records: currentBlockRecords });
        }
        inBlockDef = false;
        activePolyRecord = null;
        activePolyVertices = [];
        idx++;
        continue;
      }
    }

    if ((currentSection === 'ENTITIES' || inBlockDef) && p.code === 0) {
      const entType = p.val.toUpperCase();
      idx++;
      const props = { lwPts: [], ctrlPts: [], fitPts: [], spaceFlag: 0, nz: 1 };
      let curLwPt = null;
      let curCtrlPt = null;
      let curFitPt = null;

      while (idx < pairs.length && pairs[idx].code !== 0) {
        const c = pairs[idx].code;
        const v = pairs[idx].val;
        if (c === 8) props.layer = v;
        else if (c === 2) props.blockName = v;
        else if (c === 7) props.textStyle = v;
        else if (c === 1) props.text = (props.text || '') + v;
        else if (c === 3 && (entType === 'MTEXT' || entType === 'TEXT' || entType === 'ATTRIB' || entType === 'ATTDEF')) {
          props.text = (props.text || '') + v;
        } else if (c === 10) {
          const num = parseFloat(v);
          if (entType === 'LWPOLYLINE') {
            curLwPt = { x: num, y: 0, bulge: 0 };
            props.lwPts.push(curLwPt);
          } else if (entType === 'SPLINE') {
            curCtrlPt = { x: num, y: 0 };
            props.ctrlPts.push(curCtrlPt);
          } else {
            props.x1 = num;
          }
        } else if (c === 20) {
          const num = parseFloat(v);
          if (entType === 'LWPOLYLINE' && curLwPt) curLwPt.y = num;
          else if (entType === 'SPLINE' && curCtrlPt) curCtrlPt.y = num;
          else props.y1 = num;
        } else if (c === 11) {
          const num = parseFloat(v);
          if (entType === 'SPLINE') {
            curFitPt = { x: num, y: 0 };
            props.fitPts.push(curFitPt);
          } else {
            props.x2 = num;
          }
        } else if (c === 21) {
          const num = parseFloat(v);
          if (entType === 'SPLINE' && curFitPt) curFitPt.y = num;
          else props.y2 = num;
        } else if (c === 42) {
          if (entType === 'LWPOLYLINE' && curLwPt) curLwPt.bulge = parseFloat(v) || 0;
          else if (entType === 'VERTEX') props.bulge = parseFloat(v) || 0;
          else if (entType === 'INSERT') props.scaleY = parseFloat(v);
          else if (entType === 'ELLIPSE') props.endParam = parseFloat(v);
        } else if (c === 12) props.x3 = parseFloat(v);
        else if (c === 22) props.y3 = parseFloat(v);
        else if (c === 13) props.x4 = parseFloat(v);
        else if (c === 23) props.y4 = parseFloat(v);
        else if (c === 40) props.r = parseFloat(v);
        else if (c === 41) {
          if (entType === 'ELLIPSE') props.startParam = parseFloat(v);
          else props.scaleX = parseFloat(v);
        } else if (c === 44) props.colSpacing = parseFloat(v);
        else if (c === 45) props.rowSpacing = parseFloat(v);
        else if (c === 50) props.startAngle = parseFloat(v);
        else if (c === 51) props.endAngle = parseFloat(v);
        else if (c === 66) props.hasAttribs = parseInt(v, 10) || 0;
        else if (c === 67) props.spaceFlag = parseInt(v, 10) || 0;
        else if (c === 70) props.flag70 = parseInt(v, 10) || 0;
        else if (c === 71) props.flag71 = parseInt(v, 10) || 0;
        else if (c === 72) props.flag72 = parseInt(v, 10) || 0;
        else if (c === 73) props.flag73 = parseInt(v, 10) || 0;
        else if (c === 230) props.nz = parseFloat(v);
        idx++;
      }

      if (entType === 'POLYLINE') {
        activePolyRecord = { entType: 'POLYLINE', props, vertices: [] };
        activePolyVertices = activePolyRecord.vertices;
        continue;
      } else if (entType === 'VERTEX' && activePolyRecord) {
        if (!((props.flag70 || 0) & 64) && Number.isFinite(props.x1) && Number.isFinite(props.y1)) {
          activePolyVertices.push({ x: props.x1, y: props.y1, bulge: props.bulge || 0 });
        }
        continue;
      } else if (entType === 'SEQEND') {
        if (activePolyRecord) {
          const targetList = inBlockDef
            ? currentBlockRecords
            : (activePolyRecord.props.spaceFlag === 1 ? rawPaperEntities : rawModelEntities);
          targetList.push(activePolyRecord);
          activePolyRecord = null;
          activePolyVertices = [];
        }
        continue;
      }

      const record = { entType, props, vertices: [] };
      if (inBlockDef) {
        currentBlockRecords.push(record);
      } else if (props.spaceFlag === 1) {
        rawPaperEntities.push(record);
      } else {
        rawModelEntities.push(record);
      }
      continue;
    }

    idx++;
  }

  // Si hay geometría en Model Space, descartar entidades de Paper Space (67=1) para no mezclar cajetines en mm sobre el plano
  const topRecords = rawModelEntities.length > 0 ? rawModelEntities : rawPaperEntities;

  const countStats = { lines: 0, circles: 0, texts: 0, fills: 0, inserts: 0 };
  const IDENTITY_MAT = { a: 1, b: 0, c: 0, d: 1, tx: 0, ty: 0 };

  function emitRecordRaw(rec, matrix, inheritedLayer, depth, skipAttdefInInsert) {
    const out = [];
    const { entType, props, vertices } = rec;
    if (entType === 'VIEWPORT' || entType === 'XLINE' || entType === 'RAY' ||
      entType === 'POINT' || entType === '3DSOLID' || entType === 'BODY' ||
      entType === 'REGION' || entType === 'WIPEOUT' || entType === 'OLE2FRAME') {
      return out;
    }

    const rawLayer = (!props.layer || props.layer === '0') && inheritedLayer ? inheritedLayer : props.layer;
    const layer = mapDXFLayer(rawLayer);
    const ocsMirrorX = Number.isFinite(props.nz) && props.nz < 0 ? -1 : 1;

    if (entType === 'LINE') {
      if (Number.isFinite(props.x1) && Number.isFinite(props.y1) && Number.isFinite(props.x2) && Number.isFinite(props.y2)) {
        const p1 = applyDXFAffinePt(matrix, props.x1, props.y1);
        const p2 = applyDXFAffinePt(matrix, props.x2, props.y2);
        out.push({ type: 'line', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, layer });
      }
    } else if (entType === 'LWPOLYLINE' || entType === 'POLYLINE') {
      const pts = vertices.length > 0 ? vertices : (props.lwPts || []);
      if (pts.length >= 2) {
        const isClosed = Boolean((props.flag70 || 0) & 1);
        const count = isClosed ? pts.length : pts.length - 1;
        for (let k = 0; k < count; k++) {
          const a = pts[k];
          const b = pts[(k + 1) % pts.length];
          if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
          const segs = sampleBulgeArc({ x: a.x, y: a.y }, { x: b.x, y: b.y }, a.bulge || 0, layer);
          for (const s of segs) {
            const p1 = applyDXFAffinePt(matrix, s.x1, s.y1);
            const p2 = applyDXFAffinePt(matrix, s.x2, s.y2);
            out.push({ type: 'line', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, layer });
          }
        }
      }
    } else if (entType === 'CIRCLE') {
      if (Number.isFinite(props.x1) && Number.isFinite(props.y1) && Number.isFinite(props.r) && props.r > 0) {
        const scaleU = Math.hypot(matrix.a, matrix.b);
        const scaleV = Math.hypot(matrix.c, matrix.d);
        const isSkewOrNonUniform = Math.abs(scaleU - scaleV) > 0.05 * Math.max(scaleU, scaleV) ||
          Math.abs(matrix.a * matrix.c + matrix.b * matrix.d) > 0.05 * scaleU * scaleV;
        const localCx = props.x1 * ocsMirrorX;
        const localCy = props.y1;
        if (!isSkewOrNonUniform) {
          const c = applyDXFAffinePt(matrix, localCx, localCy);
          out.push({ type: 'circle', cx: c.x, cy: c.y, r: props.r * scaleU, layer });
        } else {
          const steps = 24;
          let prev = applyDXFAffinePt(matrix, localCx + props.r, localCy);
          for (let s = 1; s <= steps; s++) {
            const ang = (s / steps) * Math.PI * 2;
            const np = applyDXFAffinePt(matrix, localCx + props.r * Math.cos(ang), localCy + props.r * Math.sin(ang));
            out.push({ type: 'line', x1: prev.x, y1: prev.y, x2: np.x, y2: np.y, layer });
            prev = np;
          }
        }
      }
    } else if (entType === 'ARC') {
      if (Number.isFinite(props.x1) && Number.isFinite(props.y1) && Number.isFinite(props.r) && props.r > 0) {
        const cx = props.x1;
        const cy = props.y1;
        const r = props.r;
        let startA = ((props.startAngle || 0) * Math.PI) / 180;
        let endA = ((props.endAngle !== undefined ? props.endAngle : 360) * Math.PI) / 180;
        let sweep = endA - startA;
        if (sweep <= 0) sweep += Math.PI * 2;
        const steps = Math.max(8, Math.min(32, Math.ceil(sweep / (Math.PI / 14))));
        let prev = applyDXFAffinePt(matrix, (cx + r * Math.cos(startA)) * ocsMirrorX, cy + r * Math.sin(startA));
        for (let s = 1; s <= steps; s++) {
          const ang = startA + (s / steps) * sweep;
          const np = applyDXFAffinePt(matrix, (cx + r * Math.cos(ang)) * ocsMirrorX, cy + r * Math.sin(ang));
          out.push({ type: 'line', x1: prev.x, y1: prev.y, x2: np.x, y2: np.y, layer });
          prev = np;
        }
      }
    } else if (entType === 'ELLIPSE') {
      if (Number.isFinite(props.x1) && Number.isFinite(props.y1) && Number.isFinite(props.x2) && Number.isFinite(props.y2)) {
        const mx = props.x2, my = props.y2;
        const ratio = Number.isFinite(props.r) && props.r > 0 ? props.r : 1.0;
        const tStart = Number.isFinite(props.startParam) ? props.startParam : 0;
        let tEnd = Number.isFinite(props.endParam) ? props.endParam : Math.PI * 2;
        let sweep = tEnd - tStart;
        if (sweep <= 0) sweep += Math.PI * 2;
        const steps = Math.max(12, Math.min(36, Math.ceil(sweep / (Math.PI / 14))));
        const evalEll = t => applyDXFAffinePt(
          matrix,
          props.x1 + mx * Math.cos(t) - my * ratio * Math.sin(t),
          props.y1 + my * Math.cos(t) + mx * ratio * Math.sin(t)
        );
        let prev = evalEll(tStart);
        for (let s = 1; s <= steps; s++) {
          const np = evalEll(tStart + (s / steps) * sweep);
          out.push({ type: 'line', x1: prev.x, y1: prev.y, x2: np.x, y2: np.y, layer });
          prev = np;
        }
      }
    } else if (entType === 'SPLINE') {
      const pts = props.fitPts.length >= 2 ? props.fitPts : props.ctrlPts;
      if (pts.length >= 2) {
        const isClosed = Boolean((props.flag70 || 0) & 1);
        const cnt = isClosed ? pts.length : pts.length - 1;
        for (let k = 0; k < cnt; k++) {
          const a = pts[k], b = pts[(k + 1) % pts.length];
          if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
          const p1 = applyDXFAffinePt(matrix, a.x, a.y);
          const p2 = applyDXFAffinePt(matrix, b.x, b.y);
          out.push({ type: 'line', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, layer });
        }
      }
    } else if (entType === 'SOLID' || entType === 'TRACE') {
      const rawPts = [];
      if (Number.isFinite(props.x1) && Number.isFinite(props.y1)) rawPts.push({ x: props.x1, y: props.y1 });
      if (Number.isFinite(props.x2) && Number.isFinite(props.y2)) rawPts.push({ x: props.x2, y: props.y2 });
      if (Number.isFinite(props.x4) && Number.isFinite(props.y4)) rawPts.push({ x: props.x4, y: props.y4 });
      if (Number.isFinite(props.x3) && Number.isFinite(props.y3)) rawPts.push({ x: props.x3, y: props.y3 });
      const dedup = [];
      for (const rp of rawPts) {
        const tp = applyDXFAffinePt(matrix, rp.x, rp.y);
        if (dedup.length === 0 || Math.hypot(tp.x - dedup[dedup.length - 1].x, tp.y - dedup[dedup.length - 1].y) > 1e-6) {
          dedup.push(tp);
        }
      }
      if (dedup.length >= 3) {
        out.push({ type: 'fill', shape: 'polygon', points: dedup, layer });
      }
    } else if (entType === 'TEXT' || entType === 'MTEXT' || entType === 'ATTRIB' || entType === 'ATTDEF') {
      if (entType === 'ATTDEF' && (skipAttdefInInsert || ((props.flag70 || 0) & 1))) {
        return out;
      }
      if (Number.isFinite(props.x1) && Number.isFinite(props.y1) && props.text) {
        const stInfo = props.textStyle ? styleMap.get(props.textStyle.toUpperCase()) : null;
        const fontKey = stInfo ? stInfo.fontKey : 'Arial';
        const styleFixedH = stInfo && stInfo.fixedHeight > 0 ? stInfo.fixedHeight : 0;
        const rawBaseH = (Number.isFinite(props.r) && props.r > 0)
          ? props.r
          : (styleFixedH > 0 ? styleFixedH : (headerInfo.insUnits === 4 ? 2.5 : 0.12));

        const cleaned = entType === 'MTEXT'
          ? cleanDXFMTextString(props.text, rawBaseH)
          : { text: cleanDXFMTextString(props.text, rawBaseH).text, effectiveHeight: rawBaseH };

        if (!cleaned.text) return out;
        const localH = Math.max(1e-4, cleaned.effectiveHeight);
        const wFactor = (entType !== 'MTEXT' && Number.isFinite(props.scaleX) && props.scaleX > 0)
          ? Math.min(1.5, Math.max(0.5, props.scaleX))
          : (stInfo ? Math.min(1.5, Math.max(0.5, stInfo.widthFactor)) : 1.0);

        let localLines = cleaned.text.split('\n').filter(l => l.length > 0);
        if (entType === 'MTEXT' && Number.isFinite(props.scaleX) && props.scaleX > localH * 1.5) {
          localLines = wrapDXFTextLinesByWidth(localLines, props.scaleX, fontKey, localH, wFactor);
        }
        if (localLines.length === 0) return out;

        let localRot = 0;
        if (Number.isFinite(props.startAngle)) {
          localRot = props.startAngle;
        } else if (entType === 'MTEXT' && Number.isFinite(props.x2) && Number.isFinite(props.y2) && Math.hypot(props.x2, props.y2) > 1e-6) {
          localRot = (Math.atan2(props.y2, props.x2) * 180) / Math.PI;
        }

        let ax = props.x1, ay = props.y1;
        const alignH = props.flag72 || 0;
        const alignV = props.flag73 || 0;
        if (entType !== 'MTEXT' && ((alignH !== 0 && alignH !== 3 && alignH !== 5) || alignV !== 0) &&
          Number.isFinite(props.x2) && Number.isFinite(props.y2)) {
          ax = props.x2;
          ay = props.y2;
        }

        const rotRad = (localRot * Math.PI) / 180;
        const ux = Math.cos(rotRad), uy = Math.sin(rotRad);
        const vx = -uy, vy = ux;
        const lineStep = localH * 1.28;
        const totalLines = localLines.length;
        const mAttach = entType === 'MTEXT' ? (props.flag71 || 1) : 7;

        // Calcular desplazamiento vertical inicial en coordenadas locales respecto a la primera línea
        let baseFirstLineOffsetY = 0;
        if (entType === 'MTEXT') {
          const totalTextH = localH + Math.max(0, totalLines - 1) * lineStep;
          if (mAttach >= 1 && mAttach <= 3) {
            baseFirstLineOffsetY = -localH * 0.92; // Top -> bajar primera línea desde el ancla superior
          } else if (mAttach >= 4 && mAttach <= 6) {
            baseFirstLineOffsetY = (totalTextH * 0.5) - localH * 0.92; // Middle
          } else {
            baseFirstLineOffsetY = Math.max(0, totalLines - 1) * lineStep + localH * 0.08; // Bottom
          }
        } else {
          if (alignH === 4 || alignV === 2) baseFirstLineOffsetY = -localH * 0.36;
          else if (alignV === 3) baseFirstLineOffsetY = -localH * 0.88;
          else if (alignV === 1) baseFirstLineOffsetY = localH * 0.14;
        }

        // Emitir líneas respetando alineación horizontal y rotación (incluso dentro de bloques INSERT rotados/escalados)
        const emitPerLine = localLines.length > 1 || entType === 'MTEXT' || alignH === 1 || alignH === 2 || alignH === 4;
        const uWorldX = matrix.a * ux + matrix.c * uy;
        const uWorldY = matrix.b * ux + matrix.d * uy;
        const vWorldX = matrix.a * vx + matrix.c * vy;
        const vWorldY = matrix.b * vx + matrix.d * vy;
        const worldRot = (Math.atan2(uWorldY, uWorldX) * 180) / Math.PI;
        const worldHScale = Math.max(1e-4, Math.hypot(vWorldX, vWorldY));

        if (!emitPerLine) {
          const pt = applyDXFAffinePt(matrix, ax, ay);
          out.push({
            type: 'text',
            x: pt.x,
            y: pt.y,
            text: localLines[0],
            font: fontKey,
            height: localH * worldHScale,
            rotation: ((worldRot % 360) + 360) % 360,
            layer
          });
        } else {
          for (let li = 0; li < localLines.length; li++) {
            const lineStr = localLines[li];
            const estW = measureWorldTextWidth(lineStr, fontKey, localH) * wFactor;
            let shiftAlong = 0;
            if (entType === 'MTEXT') {
              if (mAttach === 2 || mAttach === 5 || mAttach === 8) shiftAlong = -estW * 0.5;
              else if (mAttach === 3 || mAttach === 6 || mAttach === 9) shiftAlong = -estW;
            } else {
              if (alignH === 1 || alignH === 4) shiftAlong = -estW * 0.5;
              else if (alignH === 2) shiftAlong = -estW;
            }
            const shiftPerp = baseFirstLineOffsetY - li * lineStep;
            const lx = ax + ux * shiftAlong + vx * shiftPerp;
            const ly = ay + uy * shiftAlong + vy * shiftPerp;
            const wp = applyDXFAffinePt(matrix, lx, ly);
            out.push({
              type: 'text',
              x: wp.x,
              y: wp.y,
              text: lineStr,
              font: fontKey,
              height: localH * worldHScale,
              rotation: ((worldRot % 360) + 360) % 360,
              layer
            });
          }
        }
      }
    } else if (entType === 'DIMENSION' && props.blockName && dxfBlocks.has(props.blockName) && depth < 8) {
      const bDef = dxfBlocks.get(props.blockName);
      const childM = buildDXFInsertMatrix(0, 0, 1, 1, 0, bDef.base.x, bDef.base.y);
      const nextM = composeDXFAffine(matrix, childM);
      for (const subRec of bDef.records) {
        out.push(...emitRecordRaw(subRec, nextM, layer, depth + 1, true));
      }
    } else if (entType === 'INSERT' && props.blockName && dxfBlocks.has(props.blockName) && depth < 8) {
      if (depth === 0) countStats.inserts++;
      const bDef = dxfBlocks.get(props.blockName);
      const insX = props.x1 || 0;
      const insY = props.y1 || 0;
      const sx = props.scaleX !== undefined && props.scaleX !== 0 ? props.scaleX : 1;
      const sy = props.scaleY !== undefined && props.scaleY !== 0 ? props.scaleY : 1;
      const rot = props.startAngle || 0;
      const cols = Math.max(1, props.flag70 || 1);
      const rows = Math.max(1, props.flag71 || 1);
      const colSp = props.colSpacing || 0;
      const rowSp = props.rowSpacing || 0;
      const skipAttdef = Boolean(props.hasAttribs);
      const rotR = (rot * Math.PI) / 180;

      for (let rIdx = 0; rIdx < rows; rIdx++) {
        for (let cIdx = 0; cIdx < cols; cIdx++) {
          const ox = cIdx * colSp;
          const oy = rIdx * rowSp;
          const gx = insX + ox * Math.cos(rotR) - oy * Math.sin(rotR);
          const gy = insY + ox * Math.sin(rotR) + oy * Math.cos(rotR);
          const childM = buildDXFInsertMatrix(gx, gy, sx, sy, rot, bDef.base.x, bDef.base.y);
          const nextM = composeDXFAffine(matrix, childM);
          for (const subRec of bDef.records) {
            out.push(...emitRecordRaw(subRec, nextM, layer, depth + 1, skipAttdef));
          }
        }
      }
    }

    return out;
  }

  const rawItems = [];
  for (const rec of topRecords) {
    rawItems.push(...emitRecordRaw(rec, IDENTITY_MAT, '', 0, false));
  }

  if (rawItems.length === 0) {
    return { entities: [], meta: null };
  }

  // Calcular dimensiones y alturas de texto crudas para auto-detectar escala cuando $INSUNITS es 0 o ausente
  let rMinX = Infinity, rMinY = Infinity, rMaxX = -Infinity, rMaxY = -Infinity;
  const rawTextHeights = [];
  for (const it of rawItems) {
    if (it.type === 'line') {
      rMinX = Math.min(rMinX, it.x1, it.x2);
      rMinY = Math.min(rMinY, it.y1, it.y2);
      rMaxX = Math.max(rMaxX, it.x1, it.x2);
      rMaxY = Math.max(rMaxY, it.y1, it.y2);
      countStats.lines++;
    } else if (it.type === 'circle') {
      rMinX = Math.min(rMinX, it.cx - it.r);
      rMinY = Math.min(rMinY, it.cy - it.r);
      rMaxX = Math.max(rMaxX, it.cx + it.r);
      rMaxY = Math.max(rMaxY, it.cy + it.r);
      countStats.circles++;
    } else if (it.type === 'fill' && it.points) {
      it.points.forEach(pt => {
        rMinX = Math.min(rMinX, pt.x);
        rMinY = Math.min(rMinY, pt.y);
        rMaxX = Math.max(rMaxX, pt.x);
        rMaxY = Math.max(rMaxY, pt.y);
      });
      countStats.fills++;
    } else if (it.type === 'text') {
      rMinX = Math.min(rMinX, it.x);
      rMinY = Math.min(rMinY, it.y);
      rMaxX = Math.max(rMaxX, it.x);
      rMaxY = Math.max(rMaxY, it.y);
      if (Number.isFinite(it.height) && it.height > 0) rawTextHeights.push(it.height);
      countStats.texts++;
    }
  }

  const rawSpanX = isFinite(rMinX) ? (rMaxX - rMinX) : 0;
  const rawSpanY = isFinite(rMinY) ? (rMaxY - rMinY) : 0;
  const rawSpan = Math.max(rawSpanX, rawSpanY);
  rawTextHeights.sort((a, b) => a - b);
  const medTextH = rawTextHeights.length > 0 ? rawTextHeights[Math.floor(rawTextHeights.length / 2)] : 0;

  // Resolver escala automática o manual según la pestaña activa (Plano = m, Vista = mm)
  const isVista = state.workspaceMode === 'vista';
  const targetUnitsPerMeter = isVista ? 1000 : 1;
  let detectedSourceMPerUnit = DXF_INSUNITS_TO_METERS[headerInfo.insUnits] || null;
  let detectedUnitLabel = DXF_INSUNITS_NAMES[headerInfo.insUnits] || `Código ${headerInfo.insUnits}`;

  if (!detectedSourceMPerUnit) {
    if (rawSpan > 400 || medTextH > 20) {
      detectedSourceMPerUnit = 0.001;
      detectedUnitLabel = 'Sin $INSUNITS (estimado: Milímetros)';
    } else if ((rawSpan > 65 && medTextH > 1.5) || (medTextH >= 4 && medTextH <= 25 && rawSpan > 50)) {
      detectedSourceMPerUnit = 0.01;
      detectedUnitLabel = 'Sin $INSUNITS (estimado: Centímetros)';
    } else {
      detectedSourceMPerUnit = 1.0;
      detectedUnitLabel = 'Sin $INSUNITS (estimado: Metros)';
    }
  }

  let finalScale;
  if (typeof scaleOption === 'number' && Number.isFinite(scaleOption) && scaleOption > 0) {
    finalScale = scaleOption;
  } else {
    finalScale = detectedSourceMPerUnit * targetUnitsPerMeter;
  }

  let fittedToSheet = false;
  if (isVista && options.fitToVistaSheet && rawSpan > 0) {
    const paperW = Math.max(100, state.vistaPaperWidth || 900);
    const paperH = Math.max(100, state.vistaPaperHeight || 600);
    const scaledW = rawSpanX * finalScale;
    const scaledH = rawSpanY * finalScale;
    if (scaledW > paperW * 0.88 || scaledH > paperH * 0.88) {
      const fitScale = Math.min((paperW * 0.72) / Math.max(1e-6, rawSpanX), (paperH * 0.72) / Math.max(1e-6, rawSpanY));
      finalScale = fitScale;
      fittedToSheet = true;
    }
  }

  const minTextH = isVista ? 0.35 : 0.015;
  const outEntities = [];
  for (const it of rawItems) {
    if (it.type === 'line') {
      outEntities.push({
        ...it,
        x1: it.x1 * finalScale,
        y1: it.y1 * finalScale,
        x2: it.x2 * finalScale,
        y2: it.y2 * finalScale
      });
    } else if (it.type === 'circle') {
      outEntities.push({
        ...it,
        cx: it.cx * finalScale,
        cy: it.cy * finalScale,
        r: Math.max(1e-4, it.r * finalScale)
      });
    } else if (it.type === 'fill') {
      outEntities.push({
        ...it,
        points: (it.points || []).map(pt => ({ x: pt.x * finalScale, y: pt.y * finalScale }))
      });
    } else if (it.type === 'text') {
      outEntities.push({
        ...it,
        x: it.x * finalScale,
        y: it.y * finalScale,
        height: Math.max(minTextH, it.height * finalScale)
      });
    }
  }

  return {
    entities: outEntities,
    meta: {
      insUnits: headerInfo.insUnits,
      detectedUnitName: detectedUnitLabel,
      appliedScale: finalScale,
      fittedToSheet,
      rawWidth: rawSpanX,
      rawHeight: rawSpanY,
      scaledWidth: rawSpanX * finalScale,
      scaledHeight: rawSpanY * finalScale,
      targetUnitName: isVista ? 'Milímetros (Vista)' : 'Metros (Plano)',
      counts: {
        total: outEntities.length,
        ...countStats
      }
    }
  };
}

function parseDXFContentToEntities(rawText, scaleFactor = 'auto', options = {}) {
  return parseDXFWithMetadata(rawText, scaleFactor, options).entities;
}

// =========================================================================
// 10B. IMPORTACIÓN OFFLINE DE ARCHIVOS .DWG (ESPACIO MODELO vía LibreDWG WASM)
// =========================================================================
let _libreDwgEnginePromise = null;

function loadClassicScriptOnce(src) {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[data-dwg-src="${src}"]`);
    if (existing) {
      if (existing.dataset.loaded === '1') { resolve(); return; }
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error(`No se pudo cargar ${src}`)), { once: true });
      return;
    }
    const sc = document.createElement('script');
    sc.src = src;
    sc.async = false;
    sc.dataset.dwgSrc = src;
    sc.onload = () => { sc.dataset.loaded = '1'; resolve(); };
    sc.onerror = () => reject(new Error(`No se pudo cargar ${src}. Verifica que la carpeta "libs/" esté junto a index.html.`));
    document.head.appendChild(sc);
  });
}

async function decodeGzipBase64ToUint8Array(b64) {
  const binStr = atob(b64);
  const gzBytes = new Uint8Array(binStr.length);
  for (let i = 0; i < binStr.length; i++) {
    gzBytes[i] = binStr.charCodeAt(i);
  }
  if (typeof DecompressionStream === 'function') {
    const stream = new Blob([gzBytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const buf = await new Response(stream).arrayBuffer();
    return new Uint8Array(buf);
  }
  throw new Error('Este navegador no soporta DecompressionStream("gzip") para descomprimir el motor .DWG.');
}

async function ensureLibreDwgEngineLoaded() {
  if (_libreDwgEnginePromise) return _libreDwgEnginePromise;
  _libreDwgEnginePromise = (async () => {
    await loadClassicScriptOnce('./libs/libredwg-runtime.js');
    await loadClassicScriptOnce('./libs/libredwg-api.js');
    await loadClassicScriptOnce('./libs/libredwg-wasm.js');

    const api = window['libredwg-web'];
    if (typeof window.createModule !== 'function' || !api || !api.LibreDwg) {
      throw new Error('No se pudo inicializar LibreDWG WebAssembly (verifica la carpeta libs/).');
    }
    const b64 = window.__LIBREDWG_WASM_GZIP_B64;
    if (!b64) {
      throw new Error('No se encontró el binario WebAssembly en libs/libredwg-wasm.js.');
    }
    const wasmBinary = await decodeGzipBase64ToUint8Array(b64);
    // Liberar la cadena base64 de memoria una vez descomprimida
    try { delete window.__LIBREDWG_WASM_GZIP_B64; } catch (_) { window.__LIBREDWG_WASM_GZIP_B64 = null; }
    const wasmInstance = await window.createModule({ wasmBinary });
    const libredwg = api.LibreDwg.createByWasmInstance(wasmInstance);
    return { libredwg, Dwg_File_Type: api.Dwg_File_Type };
  })().catch(err => {
    _libreDwgEnginePromise = null;
    throw err;
  });
  return _libreDwgEnginePromise;
}

function getDwgVersionFriendlyName(bytes) {
  if (!bytes || bytes.length < 6) return 'DWG';
  let code = '';
  for (let i = 0; i < 6; i++) code += String.fromCharCode(bytes[i]);
  const map = {
    AC1012: 'AutoCAD R13 (AC1012)',
    AC1014: 'AutoCAD R14 (AC1014)',
    AC1015: 'AutoCAD 2000 (AC1015)',
    AC1018: 'AutoCAD 2004 (AC1018)',
    AC1021: 'AutoCAD 2007 (AC1021)',
    AC1024: 'AutoCAD 2010 (AC1024)',
    AC1027: 'AutoCAD 2013 (AC1027)',
    AC1032: 'AutoCAD 2018+ (AC1032)'
  };
  return map[code] || `DWG (${code})`;
}

function convertDwgDatabaseToModelSpaceDXF(db, options = {}) {
  if (!db) return '';
  const skipHiddenLayers = options.skipHiddenLayers !== false;
  const lines = [];
  const emit = (code, val) => {
    if (val === undefined || val === null) return;
    lines.push(String(code), String(val));
  };
  const fmtNum = (n) => (Number.isFinite(n) ? String(Number(n.toFixed(6))) : '0');
  const radToDeg = (r) => (Number.isFinite(r) ? (r * 180) / Math.PI : 0);

  // Identificar capas apagadas o congeladas en el DWG
  const hiddenLayerNames = new Set();
  const layerEntries = (db.tables && db.tables.LAYER && Array.isArray(db.tables.LAYER.entries))
    ? db.tables.LAYER.entries
    : [];
  for (const lyr of layerEntries) {
    if (!lyr || !lyr.name) continue;
    if (lyr.off || lyr.frozen || (typeof lyr.colorIndex === 'number' && lyr.colorIndex < 0)) {
      hiddenLayerNames.add(String(lyr.name).toUpperCase());
    }
  }

  // Mapa de bloques por handle y por nombre para resolver *Model_Space e INSERT/ACAD_TABLE
  const blockEntries = (db.tables && db.tables.BLOCK_RECORD && Array.isArray(db.tables.BLOCK_RECORD.entries))
    ? db.tables.BLOCK_RECORD.entries
    : [];
  const blockNameByHandle = new Map();
  for (const b of blockEntries) {
    if (b && b.handle && b.name) {
      blockNameByHandle.set(String(b.handle), String(b.name));
    }
  }

  const emitDwgEntity = (e, inBlockDef = false) => {
    if (!e || !e.type) return;
    if (e.isVisible === false) return;
    const layerName = String(e.layer || '0').trim() || '0';
    if (skipHiddenLayers && !inBlockDef && hiddenLayerNames.has(layerName.toUpperCase())) return;
    const t = String(e.type).toUpperCase();

    if (t === 'LINE') {
      if (!e.startPoint || !e.endPoint) return;
      emit(0, 'LINE');
      emit(8, layerName);
      emit(10, fmtNum(e.startPoint.x));
      emit(20, fmtNum(e.startPoint.y));
      emit(11, fmtNum(e.endPoint.x));
      emit(21, fmtNum(e.endPoint.y));
    } else if (t === 'LWPOLYLINE' || t === 'POLYLINE2D' || t === 'POLYLINE3D') {
      const verts = Array.isArray(e.vertices) ? e.vertices : [];
      if (verts.length < 2) return;
      emit(0, 'LWPOLYLINE');
      emit(8, layerName);
      emit(90, verts.length);
      emit(70, (e.flag || 0) & 1);
      for (const v of verts) {
        const vx = Number.isFinite(v.x) ? v.x : (v.point && Number.isFinite(v.point.x) ? v.point.x : NaN);
        const vy = Number.isFinite(v.y) ? v.y : (v.point && Number.isFinite(v.point.y) ? v.point.y : NaN);
        if (!Number.isFinite(vx) || !Number.isFinite(vy)) continue;
        emit(10, fmtNum(vx));
        emit(20, fmtNum(vy));
        if (Number.isFinite(v.bulge) && Math.abs(v.bulge) > 1e-9) {
          emit(42, fmtNum(v.bulge));
        }
      }
    } else if (t === 'CIRCLE') {
      if (!e.center || !Number.isFinite(e.radius) || e.radius <= 0) return;
      emit(0, 'CIRCLE');
      emit(8, layerName);
      emit(10, fmtNum(e.center.x));
      emit(20, fmtNum(e.center.y));
      emit(40, fmtNum(e.radius));
    } else if (t === 'ARC') {
      if (!e.center || !Number.isFinite(e.radius) || e.radius <= 0) return;
      emit(0, 'ARC');
      emit(8, layerName);
      emit(10, fmtNum(e.center.x));
      emit(20, fmtNum(e.center.y));
      emit(40, fmtNum(e.radius));
      emit(50, fmtNum(radToDeg(e.startAngle || 0)));
      emit(51, fmtNum(radToDeg(e.endAngle || 0)));
    } else if (t === 'ELLIPSE') {
      if (!e.center || !e.majorAxisEndPoint) return;
      emit(0, 'ELLIPSE');
      emit(8, layerName);
      emit(10, fmtNum(e.center.x));
      emit(20, fmtNum(e.center.y));
      emit(11, fmtNum(e.majorAxisEndPoint.x));
      emit(21, fmtNum(e.majorAxisEndPoint.y));
      emit(40, fmtNum(Number.isFinite(e.axisRatio) && e.axisRatio > 0 ? e.axisRatio : 1));
      emit(41, fmtNum(Number.isFinite(e.startAngle) ? e.startAngle : 0));
      emit(42, fmtNum(Number.isFinite(e.endAngle) ? e.endAngle : Math.PI * 2));
    } else if (t === 'SPLINE') {
      const ctrlPts = Array.isArray(e.controlPoints) ? e.controlPoints : [];
      const fitPts = Array.isArray(e.fitPoints) ? e.fitPoints : [];
      if (ctrlPts.length < 2 && fitPts.length < 2) return;
      emit(0, 'SPLINE');
      emit(8, layerName);
      emit(70, e.flag || 0);
      for (const cp of ctrlPts) {
        if (!Number.isFinite(cp.x) || !Number.isFinite(cp.y)) continue;
        emit(10, fmtNum(cp.x));
        emit(20, fmtNum(cp.y));
      }
      for (const fp of fitPts) {
        if (!Number.isFinite(fp.x) || !Number.isFinite(fp.y)) continue;
        emit(11, fmtNum(fp.x));
        emit(21, fmtNum(fp.y));
      }
    } else if (t === 'SOLID' || t === 'TRACE') {
      if (!e.corner1 || !e.corner2 || !e.corner3) return;
      const c4 = e.corner4 || e.corner3;
      emit(0, t);
      emit(8, layerName);
      emit(10, fmtNum(e.corner1.x));
      emit(20, fmtNum(e.corner1.y));
      emit(11, fmtNum(e.corner2.x));
      emit(21, fmtNum(e.corner2.y));
      emit(12, fmtNum(e.corner3.x));
      emit(22, fmtNum(e.corner3.y));
      emit(13, fmtNum(c4.x));
      emit(23, fmtNum(c4.y));
    } else if (t === 'TEXT' || t === 'ATTRIB' || t === 'ATTDEF') {
      const txtVal = String(e.text || '').replace(/\r?\n/g, ' ');
      if (!txtVal.trim()) return;
      const sp = e.startPoint || e.insertionPoint;
      if (!sp || !Number.isFinite(sp.x) || !Number.isFinite(sp.y)) return;
      emit(0, t);
      emit(8, layerName);
      if (e.styleName) emit(7, String(e.styleName));
      emit(10, fmtNum(sp.x));
      emit(20, fmtNum(sp.y));
      if (e.endPoint && Number.isFinite(e.endPoint.x) && Number.isFinite(e.endPoint.y)) {
        emit(11, fmtNum(e.endPoint.x));
        emit(21, fmtNum(e.endPoint.y));
      }
      if (Number.isFinite(e.textHeight) && e.textHeight > 0) emit(40, fmtNum(e.textHeight));
      if (Number.isFinite(e.xScale) && e.xScale > 0) emit(41, fmtNum(e.xScale));
      if (Number.isFinite(e.rotation) && Math.abs(e.rotation) > 1e-9) emit(50, fmtNum(radToDeg(e.rotation)));
      if (Number.isFinite(e.halign)) emit(72, e.halign);
      if (Number.isFinite(e.valign)) emit(73, e.valign);
      emit(1, txtVal);
    } else if (t === 'MTEXT') {
      const txtVal = String(e.text || '').replace(/\r\n/g, '\\P').replace(/\n/g, '\\P');
      if (!txtVal.trim() || !e.insertionPoint) return;
      emit(0, 'MTEXT');
      emit(8, layerName);
      if (e.styleName) emit(7, String(e.styleName));
      emit(10, fmtNum(e.insertionPoint.x));
      emit(20, fmtNum(e.insertionPoint.y));
      if (Number.isFinite(e.textHeight) && e.textHeight > 0) emit(40, fmtNum(e.textHeight));
      if (Number.isFinite(e.rectWidth) && e.rectWidth > 0) emit(41, fmtNum(e.rectWidth));
      if (Number.isFinite(e.attachmentPoint)) emit(71, e.attachmentPoint);
      if (Number.isFinite(e.rotation) && Math.abs(e.rotation) > 1e-9) {
        emit(50, fmtNum(radToDeg(e.rotation)));
      } else if (e.direction && Number.isFinite(e.direction.x) && Number.isFinite(e.direction.y)) {
        emit(11, fmtNum(e.direction.x));
        emit(21, fmtNum(e.direction.y));
      }
      emit(1, txtVal);
    } else if (t === 'INSERT') {
      const blkName = String(e.name || '').trim();
      if (!blkName || !e.insertionPoint) return;
      const attribs = Array.isArray(e.attribs) ? e.attribs : [];
      emit(0, 'INSERT');
      emit(8, layerName);
      emit(2, blkName);
      emit(10, fmtNum(e.insertionPoint.x));
      emit(20, fmtNum(e.insertionPoint.y));
      emit(41, fmtNum(Number.isFinite(e.xScale) && e.xScale !== 0 ? e.xScale : 1));
      emit(42, fmtNum(Number.isFinite(e.yScale) && e.yScale !== 0 ? e.yScale : 1));
      emit(50, fmtNum(radToDeg(e.rotation || 0)));
      if (Number.isFinite(e.columnCount) && e.columnCount > 1) emit(70, Math.round(e.columnCount));
      if (Number.isFinite(e.rowCount) && e.rowCount > 1) emit(71, Math.round(e.rowCount));
      if (Number.isFinite(e.columnSpacing) && e.columnSpacing !== 0) emit(44, fmtNum(e.columnSpacing));
      if (Number.isFinite(e.rowSpacing) && e.rowSpacing !== 0) emit(45, fmtNum(e.rowSpacing));
      if (attribs.length > 0) emit(66, 1);
      for (const attr of attribs) {
        emitDwgEntity({ ...attr, type: 'ATTRIB', layer: attr.layer || layerName }, inBlockDef);
      }
    } else if (t === 'DIMENSION') {
      const blkName = String(e.name || '').trim();
      if (!blkName) return;
      emit(0, 'DIMENSION');
      emit(8, layerName);
      emit(2, blkName);
    } else if (t === 'ACAD_TABLE') {
      const blkName = String(e.name || (e.blockRecordHandle ? blockNameByHandle.get(String(e.blockRecordHandle)) : '') || '').trim();
      if (blkName && e.startPoint) {
        emit(0, 'INSERT');
        emit(8, layerName);
        emit(2, blkName);
        emit(10, fmtNum(e.startPoint.x));
        emit(20, fmtNum(e.startPoint.y));
        emit(41, 1);
        emit(42, 1);
        emit(50, 0);
      }
    }
  };

  // 1) HEADER ($INSUNITS y $MEASUREMENT)
  emit(0, 'SECTION');
  emit(2, 'HEADER');
  if (db.header && Number.isFinite(db.header.INSUNITS)) {
    emit(9, '$INSUNITS');
    emit(70, Math.round(db.header.INSUNITS));
  }
  if (db.header && Number.isFinite(db.header.MEASUREMENT)) {
    emit(9, '$MEASUREMENT');
    emit(70, Math.round(db.header.MEASUREMENT));
  }
  emit(0, 'ENDSEC');

  // 2) TABLES (STYLE para conservar fuentes y alturas fijas)
  const styleEntries = (db.tables && db.tables.STYLE && Array.isArray(db.tables.STYLE.entries))
    ? db.tables.STYLE.entries
    : [];
  if (styleEntries.length > 0) {
    emit(0, 'SECTION');
    emit(2, 'TABLES');
    emit(0, 'TABLE');
    emit(2, 'STYLE');
    for (const st of styleEntries) {
      if (!st || !st.name) continue;
      emit(0, 'STYLE');
      emit(2, String(st.name));
      if (st.font) emit(3, String(st.font));
      if (Number.isFinite(st.fixedTextHeight) && st.fixedTextHeight > 0) emit(40, fmtNum(st.fixedTextHeight));
      if (Number.isFinite(st.widthFactor) && st.widthFactor > 0) emit(41, fmtNum(st.widthFactor));
    }
    emit(0, 'ENDTAB');
    emit(0, 'ENDSEC');
  }

  // 3) BLOCKS (definiciones de bloques usados por INSERT / DIMENSION)
  emit(0, 'SECTION');
  emit(2, 'BLOCKS');
  for (const blk of blockEntries) {
    const bName = String((blk && blk.name) || '').trim();
    if (!bName || /^\*(model|paper)_space/i.test(bName)) continue;
    const bEnts = Array.isArray(blk.entities) ? blk.entities : [];
    if (bEnts.length === 0) continue;
    emit(0, 'BLOCK');
    emit(2, bName);
    emit(10, fmtNum(blk.basePoint && Number.isFinite(blk.basePoint.x) ? blk.basePoint.x : 0));
    emit(20, fmtNum(blk.basePoint && Number.isFinite(blk.basePoint.y) ? blk.basePoint.y : 0));
    for (const subE of bEnts) {
      emitDwgEntity(subE, true);
    }
    emit(0, 'ENDBLK');
  }
  emit(0, 'ENDSEC');

  // 4) ENTITIES (exclusivamente del Espacio Modelo *Model_Space)
  emit(0, 'SECTION');
  emit(2, 'ENTITIES');
  const modelRecord = blockEntries.find(b => b && /^\*model_space$/i.test(String(b.name || '')));
  let modelEntities = [];
  if (modelRecord && Array.isArray(modelRecord.entities) && modelRecord.entities.length > 0) {
    modelEntities = modelRecord.entities;
  } else if (modelRecord && modelRecord.handle && Array.isArray(db.entities)) {
    modelEntities = db.entities.filter(e => e && String(e.ownerBlockRecordSoftId || '') === String(modelRecord.handle));
  } else if (Array.isArray(db.entities)) {
    modelEntities = db.entities.filter(e => e && String(e.type || '').toUpperCase() !== 'VIEWPORT');
  }
  for (const e of modelEntities) {
    emitDwgEntity(e, false);
  }
  emit(0, 'ENDSEC');
  emit(0, 'EOF');

  return lines.join('\n');
}

function ensureArquitecturaLayer() {
  const existing = LAYERS.find(l => l && l.id === 'ARQUITECTURA');
  if (existing) return existing.id;
  const newLayer = {
    id: 'ARQUITECTURA',
    name: 'Arquitectura (DWG)',
    color: '#848d9a',
    lightColor: '#525b68',
    autoLightContrast: true,
    aci: 8,
    visible: true,
    locked: false,
    printable: true,
    isDefault: false
  };
  LAYERS.push(newLayer);
  saveProjectLayersToStorage();
  renderLayerList();
  refreshBlockCategorySelects();
  renderBlocksLibrary();
  return newLayer.id;
}

async function readDWGFileIntoImportModal(file) {
  if (!file) return;
  const lbl = document.getElementById('dxfFileNameLabel');
  const box = document.getElementById('dxfImportPreviewInfo');
  const dwgRow = document.getElementById('rowDWGSkipHiddenLayers');
  const txtEl = document.getElementById('textareaDXFPaste');

  state.pendingDwgImport = null;
  if (txtEl) txtEl.value = '';
  if (dwgRow) dwgRow.style.display = 'flex';
  if (lbl) lbl.textContent = `Cargando .DWG: ${file.name}...`;
  if (box) {
    box.style.display = 'block';
    box.innerHTML = `<span style="display:inline-flex; align-items:center; gap:6px; color:var(--accent-light);">${msIcon('sync', 'ms-sm')} Decodificando Espacio Modelo de <b>${escapeHtml(file.name)}</b> (motor LibreDWG offline)...</span>`;
  }
  document.getElementById('modalImportDXF').classList.add('open');

  try {
    const [{ libredwg, Dwg_File_Type }, arrBuf] = await Promise.all([
      ensureLibreDwgEngineLoaded(),
      file.arrayBuffer()
    ]);
    const bytes = new Uint8Array(arrBuf);
    const dwgVersionLabel = getDwgVersionFriendlyName(bytes);
    const dataPtr = libredwg.dwg_read_data(bytes, Dwg_File_Type.DWG);
    if (!dataPtr) {
      throw new Error(`LibreDWG no pudo abrir "${file.name}" (${dwgVersionLabel}). Si el archivo está dañado o usa una versión no soportada, guárdalo como AutoCAD 2018 DWG o DXF.`);
    }
    let db = null;
    try {
      db = libredwg.convert(dataPtr);
    } finally {
      libredwg.dwg_free(dataPtr);
    }

    const skipHidden = Boolean(document.getElementById('chkDWGSkipHiddenLayers')?.checked);
    const generatedDxfText = convertDwgDatabaseToModelSpaceDXF(db, { skipHiddenLayers: skipHidden });

    const blockEntries = (db.tables && db.tables.BLOCK_RECORD && Array.isArray(db.tables.BLOCK_RECORD.entries)) ? db.tables.BLOCK_RECORD.entries : [];
    const modelRecord = blockEntries.find(b => b && /^\*model_space$/i.test(String(b.name || '')));
    const modelRawCount = modelRecord && Array.isArray(modelRecord.entities) ? modelRecord.entities.length : ((db.entities || []).length);
    const layersCount = (db.tables && db.tables.LAYER && Array.isArray(db.tables.LAYER.entries)) ? db.tables.LAYER.entries.length : 0;

    state.pendingDwgImport = {
      fileName: file.name,
      dwgVersionLabel,
      db,
      generatedDxfText,
      modelRawCount,
      layersCount
    };

    if (lbl) lbl.textContent = `Archivo .DWG cargado: ${file.name} (${dwgVersionLabel} · Espacio Modelo)`;
    updateImportDXFModalPreview();
    showToast(`DWG decodificado (${dwgVersionLabel}): listo para insertar el Espacio Modelo`, 'upload_file');
  } catch (err) {
    console.error('[DWG Import Error]', err);
    state.pendingDwgImport = null;
    if (lbl) lbl.textContent = `Error al leer ${file.name}`;
    if (box) {
      box.style.display = 'block';
      box.innerHTML = `<span style="display:inline-flex; align-items:flex-start; gap:6px; color:#f87171;">${msIcon('warning', 'ms-sm')} <span>${escapeHtml(err && err.message ? err.message : String(err))}</span></span>`;
    }
    showToast('No se pudo leer el archivo .DWG', 'warning');
  }
}

function openImportDXFModal() {
  const fitRow = document.getElementById('rowDXFFitToVistaSheet');
  if (fitRow) {
    fitRow.style.display = state.workspaceMode === 'vista' ? 'flex' : 'none';
  }
  const dwgRow = document.getElementById('rowDWGSkipHiddenLayers');
  if (dwgRow) {
    dwgRow.style.display = state.pendingDwgImport ? 'flex' : 'none';
  }
  updateImportDXFModalPreview();
  document.getElementById('modalImportDXF').classList.add('open');
}

function readDXFFileIntoImportModal(file, retryWin1252 = false) {
  if (!file) return;
  if ((file.name || '').toLowerCase().endsWith('.dwg')) {
    readDWGFileIntoImportModal(file);
    return;
  }
  state.pendingDwgImport = null;
  const dwgRow = document.getElementById('rowDWGSkipHiddenLayers');
  if (dwgRow) dwgRow.style.display = 'none';
  document.getElementById('dxfFileNameLabel').textContent = `Archivo cargado: ${file.name}`;
  const reader = new FileReader();
  reader.onload = ev => {
    const text = String(ev.target.result || '');
    if (!retryWin1252 && text.includes('\uFFFD')) {
      readDXFFileIntoImportModal(file, true);
      return;
    }
    document.getElementById('textareaDXFPaste').value = text;
    openImportDXFModal();
  };
  reader.readAsText(file, retryWin1252 ? 'windows-1252' : 'UTF-8');
}

function updateImportDXFModalPreview() {
  const fitRow = document.getElementById('rowDXFFitToVistaSheet');
  if (fitRow) {
    fitRow.style.display = state.workspaceMode === 'vista' ? 'flex' : 'none';
  }
  const box = document.getElementById('dxfImportPreviewInfo');
  if (!box) return;
  const isDwg = Boolean(state.pendingDwgImport && state.pendingDwgImport.generatedDxfText);
  const rawText = isDwg
    ? state.pendingDwgImport.generatedDxfText
    : document.getElementById('textareaDXFPaste').value;
  if (!rawText || !rawText.trim()) {
    box.style.display = 'none';
    box.innerHTML = '';
    return;
  }
  const selVal = document.getElementById('selectDXFScale').value;
  const scaleArg = selVal === 'auto' ? 'auto' : (parseFloat(selVal) || 1.0);
  const fitToVista = !!document.getElementById('chkDXFFitToVistaSheet')?.checked;
  const parsed = parseDXFWithMetadata(rawText, scaleArg, { fitToVistaSheet: fitToVista });
  if (!parsed || !parsed.meta || parsed.entities.length === 0) {
    box.style.display = 'block';
    box.innerHTML = `<span style="display:inline-flex; align-items:center; gap:5px; color:#facc15;">${msIcon('warning', 'ms-sm')} No se detectaron entidades compatibles en el Espacio Modelo.</span>`;
    return;
  }
  const m = parsed.meta;
  const dimDec = state.workspaceMode === 'vista' ? 1 : 2;
  const unitSuf = state.workspaceMode === 'vista' ? 'mm' : 'm';
  const dwgHeaderLine = isDwg
    ? `<b>Formato .DWG:</b> ${escapeHtml(state.pendingDwgImport.dwgVersionLabel)} · Espacio Modelo (${state.pendingDwgImport.layersCount} capas)<br>`
    : '';
  box.style.display = 'block';
  box.innerHTML =
    dwgHeaderLine +
    `<b>Origen detectado:</b> ${m.detectedUnitName}<br>` +
    `<b>Destino (${m.targetUnitName}):</b> ${m.scaledWidth.toFixed(dimDec)} × ${m.scaledHeight.toFixed(dimDec)} ${unitSuf} ` +
    `(factor ×${Number(m.appliedScale.toFixed(5))}${m.fittedToSheet ? ' — ajustado al papel Vista' : ''})<br>` +
    `<b>Entidades:</b> ${m.counts.total} totales (${m.counts.lines} lín., ${m.counts.circles} círc., ${m.counts.texts} textos, ${m.counts.inserts} bloques)`;
}

function insertParsedVectorsIntoScene(rawText, scaleFactor = 'auto', placementMode = 'center-view', options = {}) {
  const items = parseDXFContentToEntities(rawText, scaleFactor, options);
  if (!items || items.length === 0) return 0;

  let overrideLayerId = null;
  if (options.targetLayerMode === 'ARQUITECTURA') {
    overrideLayerId = ensureArquitecturaLayer();
  } else if (options.targetLayerMode === 'active') {
    overrideLayerId = state.activeLayer;
  }

  // Calcular caja envolvente de los elementos importados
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
    } else if (it.type === 'fill' && it.points) {
      it.points.forEach(p => {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      });
    } else if (it.type === 'text') {
      minX = Math.min(minX, it.x);
      minY = Math.min(minY, it.y);
      maxX = Math.max(maxX, it.x);
      maxY = Math.max(maxY, it.y);
    }
  }

  let offsetX = 0;
  let offsetY = 0;
  if (isFinite(minX)) {
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    if (placementMode === 'center-view') {
      if (state.workspaceMode === 'vista' && state.vistaPaperWidth > 0 && state.vistaPaperHeight > 0) {
        offsetX = (state.vistaPaperWidth * 0.5) - cx;
        offsetY = (state.vistaPaperHeight * 0.5) - cy;
      } else {
        offsetX = state.camX - cx;
        offsetY = state.camY - cy;
      }
      if (state.snapGrid && state.gridSize > 0) {
        offsetX = Math.round(offsetX / state.gridSize) * state.gridSize;
        offsetY = Math.round(offsetY / state.gridSize) * state.gridSize;
      }
    } else if (placementMode === 'origin') {
      offsetX = -minX;
      offsetY = -minY;
    }
  }

  state.selectedIds.clear();
  for (const it of items) {
    const id = uid();
    const targetLyr = overrideLayerId || it.layer || state.activeLayer;
    if (it.type === 'line') {
      state.entities.push({
        id,
        type: 'line',
        x1: roundCoord(it.x1 + offsetX),
        y1: roundCoord(it.y1 + offsetY),
        x2: roundCoord(it.x2 + offsetX),
        y2: roundCoord(it.y2 + offsetY),
        layer: targetLyr
      });
    } else if (it.type === 'circle') {
      state.entities.push({
        id,
        type: 'circle',
        cx: roundCoord(it.cx + offsetX),
        cy: roundCoord(it.cy + offsetY),
        r: roundCoord(it.r),
        layer: targetLyr
      });
    } else if (it.type === 'fill') {
      state.entities.push({
        id,
        type: 'fill',
        shape: 'polygon',
        points: (it.points || []).map(p => ({
          x: roundCoord(p.x + offsetX),
          y: roundCoord(p.y + offsetY)
        })),
        layer: targetLyr
      });
    } else if (it.type === 'text') {
      state.entities.push({
        id,
        type: 'text',
        x: roundCoord(it.x + offsetX),
        y: roundCoord(it.y + offsetY),
        text: it.text,
        font: it.font || 'Arial',
        height: roundCoord(it.height || (state.workspaceMode === 'vista' ? 3.5 : 0.12)),
        rotation: it.rotation || 0,
        layer: targetLyr
      });
    }
    state.selectedIds.add(id);
  }

  if (isFinite(minX) && placementMode !== 'original' && state.workspaceMode === 'plano') {
    const spanX = Math.max(0.5, maxX - minX);
    const spanY = Math.max(0.5, maxY - minY);
    const cw = Math.max(300, getCanvasCssWidth());
    const ch = Math.max(240, getCanvasCssHeight());
    const viewW = cw / state.pixelsPerMeter;
    const viewH = ch / state.pixelsPerMeter;
    if (spanX > viewW * 0.9 || spanY > viewH * 0.9 || spanX < viewW * 0.08) {
      state.camX = roundCoord((minX + maxX) * 0.5 + offsetX);
      state.camY = roundCoord((minY + maxY) * 0.5 + offsetY);
      state.pixelsPerMeter = Math.min(250, Math.max(8, Math.min((cw * 0.78) / spanX, (ch * 0.78) / spanY)));
    }
  }

  pushHistory();
  setTool('select');
  const srcTag = options.sourceFormat === 'DWG' ? 'DWG (Espacio Modelo)' : 'DXF';
  showToast(`${items.length} trazos/vectores ${srcTag} insertados y seleccionados`, 'upload_file');
  return items.length;
}

function confirmImportDXFFromModal() {
  const isDwg = Boolean(state.pendingDwgImport && state.pendingDwgImport.generatedDxfText);
  const rawText = isDwg
    ? state.pendingDwgImport.generatedDxfText
    : document.getElementById('textareaDXFPaste').value;
  const selVal = document.getElementById('selectDXFScale').value;
  const scale = selVal === 'auto' ? 'auto' : (parseFloat(selVal) || 1.0);
  const fitToVista = !!document.getElementById('chkDXFFitToVistaSheet')?.checked;
  const placement = document.getElementById('selectDXFPlacement').value;
  const targetLayerMode = document.getElementById('selectDXFTargetLayer')?.value || 'auto';

  if (!rawText || !rawText.trim()) {
    showToast('Primero selecciona un archivo .DWG / .DXF o pega el contenido en el recuadro', 'warning');
    return;
  }

  const count = insertParsedVectorsIntoScene(rawText, scale, placement, {
    fitToVistaSheet: fitToVista,
    targetLayerMode,
    sourceFormat: isDwg ? 'DWG' : 'DXF'
  });
  if (count === 0) {
    alert('No se encontraron entidades compatibles (LINE, LWPOLYLINE, POLYLINE, CIRCLE, ARC, ELLIPSE, SPLINE, SOLID, TEXT, MTEXT, INSERT) en el Espacio Modelo del archivo.');
    return;
  }

  state.pendingDwgImport = null;
  document.getElementById('modalImportDXF').classList.remove('open');
  document.getElementById('textareaDXFPaste').value = '';
  document.getElementById('dxfFileNameLabel').textContent = '';
  const dwgRow = document.getElementById('rowDWGSkipHiddenLayers');
  if (dwgRow) dwgRow.style.display = 'none';
  const previewEl = document.getElementById('dxfImportPreviewInfo');
  if (previewEl) previewEl.style.display = 'none';
}

