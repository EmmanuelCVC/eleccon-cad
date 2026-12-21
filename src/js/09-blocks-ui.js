// =========================================================================
// 9. GESTIÓN DE BLOQUES REUTILIZABLES
// =========================================================================
function buildBlockCategorySelectOptionsHtml() {
  const layerOpts = LAYERS.map(l =>
    `<option value="layer:${escapeHtml(l.id)}">${escapeHtml(l.name)}</option>`
  ).join('');
  const classicOpts = CLASSIC_BLOCK_CATEGORIES.map(c =>
    `<option value="${escapeHtml(c.value)}">${escapeHtml(c.label)}</option>`
  ).join('');
  return `<optgroup label="Capas del Proyecto (toma color de capa)">${layerOpts}</optgroup>` +
    `<optgroup label="Etiquetas Clásicas">${classicOpts}</optgroup>`;
}

function refreshBlockCategorySelects() {
  const html = buildBlockCategorySelectOptionsHtml();
  ['inputBlockCategory', 'inputEditBlockCategory'].forEach(selId => {
    const sel = document.getElementById(selId);
    if (!sel) return;
    const prev = sel.value;
    sel.innerHTML = html;
    if (prev && [...sel.options].some(o => o.value === prev)) {
      sel.value = prev;
    }
  });
}

function parseBlockCategorySelectValue(rawVal) {
  const val = String(rawVal || '').trim();
  if (val.startsWith('layer:')) {
    const lid = val.slice(6);
    const layer = getLayerById(lid);
    if (layer) return { category: layer.name, layerId: layer.id };
  }
  const byLayer = LAYERS.find(l => l.id === val || l.name === val);
  if (byLayer) return { category: byLayer.name, layerId: byLayer.id };
  return { category: val || 'Arquitectura', layerId: null };
}

function applyBlockLayerAssignment(blk, targetLayerId) {
  if (!blk || !targetLayerId) return;
  const layer = getLayerById(targetLayerId);
  if (!layer) return;
  blk.layerId = layer.id;
  blk.category = layer.name;
  ['lines', 'circles', 'ellipses', 'fills', 'texts'].forEach(arrKey => {
    if (Array.isArray(blk[arrKey])) {
      blk[arrKey].forEach(it => {
        if (it) it.layer = layer.id;
      });
    }
  });
  const updateSceneRefs = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach(ent => {
      if (ent && ent.type === 'blockRef' && ent.blockId === blk.id) {
        ent.layer = layer.id;
        ent.layerOverride = true;
      }
    });
  };
  updateSceneRefs(state.entities);
  updateSceneRefs(state.planoScene && state.planoScene.entities);
  updateSceneRefs(state.vistaScene && state.vistaScene.entities);
}

function openCreateBlockModal() {
  const b = getSelectionBounds(true);
  if (!b) {
    showToast(state.workspaceMode === 'vista'
      ? '⚠️ Primero selecciona líneas, círculos, textos o rellenos en la Vista para crear el bloque'
      : '⚠️ Primero selecciona líneas, círculos, textos o rellenos en el plano para crear el bloque');
    return;
  }
  refreshBlockCategorySelects();
  const lib = getActiveBlockLibrary();
  const prefix = state.workspaceMode === 'vista' ? 'BloqueVista_' : 'Bloque_';
  document.getElementById('inputBlockName').value = `${prefix}${lib.length + 1}`;
  const catSel = document.getElementById('inputBlockCategory');
  const activeOpt = `layer:${state.activeLayer}`;
  if (catSel && [...catSel.options].some(o => o.value === activeOpt)) {
    catSel.value = activeOpt;
  }
  document.getElementById('modalBlock').classList.add('open');
  document.getElementById('inputBlockName').focus();
  document.getElementById('inputBlockName').select();
}

function confirmCreateBlock() {
  const lib = getActiveBlockLibrary();
  const isVista = state.workspaceMode === 'vista';
  const prefix = isVista ? 'BloqueVista_' : 'Bloque_';
  const rawName = document.getElementById('inputBlockName').value.trim() || `${prefix}${lib.length + 1}`;
  const rawCategoryVal = document.getElementById('inputBlockCategory').value;
  const parsedCat = parseBlockCategorySelectValue(rawCategoryVal);
  const category = parsedCat.category;
  const blockLayerId = parsedCat.layerId;
  const pivotMode = document.getElementById('inputBlockPivot').value;
  const replaceSelection = document.getElementById('chkConvertSelectionToBlock').checked;

  const segs = getAllExpandedSegments(true);
  const circles = getAllExpandedCircles(true);
  const ellipses = getAllExpandedEllipses(true);
  const fills = getAllExpandedFills(true);
  const texts = getAllExpandedTexts(true);
  const b = getSelectionBounds(true);
  if (!b) return;

  let pivX = b.minX;
  let pivY = b.minY;
  if (pivotMode === 'center') {
    pivX = b.cx;
    pivY = b.cy;
  } else if (pivotMode === 'top-left') {
    pivX = b.minX;
    pivY = b.maxY;
  }

  const relLines = segs.map(s => {
    const rl = {
      x1: roundCoord(s.x1 - pivX),
      y1: roundCoord(s.y1 - pivY),
      x2: roundCoord(s.x2 - pivX),
      y2: roundCoord(s.y2 - pivY),
      layer: s.layer
    };
    if (isEntityDashed(s)) {
      rl.lineStyle = 'dashed';
      rl.dashGap = normalizeDashGap(s.dashGap);
    }
    if (normalizeStrokeOpacity(s.opacity) < 100) {
      rl.opacity = normalizeStrokeOpacity(s.opacity);
    }
    return rl;
  });

  const relCircles = circles.map(c => {
    const rc = {
      cx: roundCoord(c.cx - pivX),
      cy: roundCoord(c.cy - pivY),
      r: roundCoord(c.r),
      layer: c.layer
    };
    if (normalizeStrokeOpacity(c.opacity) < 100) {
      rc.opacity = normalizeStrokeOpacity(c.opacity);
    }
    return rc;
  });

  const relEllipses = ellipses.map(el => {
    const re = {
      cx: roundCoord(el.cx - pivX),
      cy: roundCoord(el.cy - pivY),
      rx: roundCoord(el.rx),
      ry: roundCoord(el.ry),
      rotation: roundCoord(el.rotation || 0),
      layer: el.layer
    };
    if (isEntityDashed(el)) {
      re.lineStyle = 'dashed';
      re.dashGap = normalizeDashGap(el.dashGap);
    }
    if (normalizeStrokeOpacity(el.opacity) < 100) {
      re.opacity = normalizeStrokeOpacity(el.opacity);
    }
    return re;
  });

  const relFills = fills.map(f => {
    const rf = f.shape === 'circle'
      ? {
        shape: 'circle',
        cx: roundCoord(f.cx - pivX),
        cy: roundCoord(f.cy - pivY),
        r: roundCoord(f.r),
        layer: f.layer
      }
      : {
        shape: 'polygon',
        points: (f.points || []).map(p => ({
          x: roundCoord(p.x - pivX),
          y: roundCoord(p.y - pivY)
        })),
        layer: f.layer
      };
    if (normalizeStrokeOpacity(f.opacity) < 100) {
      rf.opacity = normalizeStrokeOpacity(f.opacity);
    }
    return rf;
  });

  const relTexts = texts.map(t => {
    const rt = {
      x: roundCoord(t.x - pivX),
      y: roundCoord(t.y - pivY),
      text: t.text,
      font: t.font || 'Arial',
      height: roundCoord(t.height || (isVista ? 3.5 : 0.12)),
      rotation: t.rotation || 0,
      layer: t.layer
    };
    if (t.bold) rt.bold = true;
    if (t.italic) rt.italic = true;
    if (normalizeStrokeOpacity(t.opacity) < 100) {
      rt.opacity = normalizeStrokeOpacity(t.opacity);
    }
    return rt;
  });

  const newBlock = {
    id: (isVista ? 'vblk_' : 'blk_') + Date.now().toString(36),
    scope: isVista ? 'vista' : 'plano',
    name: rawName,
    category,
    ...(blockLayerId ? { layerId: blockLayerId } : {}),
    width: roundCoord(b.maxX - b.minX),
    height: roundCoord(b.maxY - b.minY),
    lines: relLines,
    circles: relCircles,
    ellipses: relEllipses,
    fills: relFills,
    texts: relTexts
  };
  if (blockLayerId) {
    ['lines', 'circles', 'ellipses', 'fills', 'texts'].forEach(arrKey => {
      if (Array.isArray(newBlock[arrKey])) {
        newBlock[arrKey].forEach(it => { if (it) it.layer = blockLayerId; });
      }
    });
  }

  lib.unshift(newBlock);
  saveActiveBlockLibraryToStorage();

  if (replaceSelection) {
    state.entities = state.entities.filter(e => !state.selectedIds.has(e.id));
    const refId = uid();
    state.entities.push({
      id: refId,
      type: 'blockRef',
      blockId: newBlock.id,
      x: roundCoord(pivX),
      y: roundCoord(pivY),
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
      layer: blockLayerId || state.activeLayer,
      layerOverride: Boolean(blockLayerId)
    });
    state.selectedIds.clear();
    state.selectedIds.add(refId);
    pushHistory();
  }

  document.getElementById('modalBlock').classList.remove('open');
  restoreDetachedBlocksInAllScenes({ pushActiveHistory: !replaceSelection });
  renderBlocksLibrary();
  showToast(`✅ Bloque "${rawName}" guardado en ${isVista ? 'Bloques de Vista' : 'tu biblioteca'}`);
}

function openEditBlockModal(blockId) {
  const blk = getActiveBlockLibrary().find(b => b.id === blockId);
  if (!blk) return;
  state.editingBlockId = blk.id;
  refreshBlockCategorySelects();
  document.getElementById('inputEditBlockName').value = blk.name || '';
  const catSelect = document.getElementById('inputEditBlockCategory');
  const resolvedLid = resolveBlockLayerId(blk);
  if (resolvedLid && [...catSelect.options].some(o => o.value === `layer:${resolvedLid}`)) {
    catSelect.value = `layer:${resolvedLid}`;
  } else if ([...catSelect.options].some(o => o.value === blk.category)) {
    catSelect.value = blk.category;
  } else {
    catSelect.value = 'Arquitectura';
  }
  document.getElementById('inputEditBlockPivot').value = 'keep';
  document.getElementById('modalEditBlock').classList.add('open');
  setTimeout(() => {
    const inp = document.getElementById('inputEditBlockName');
    inp.focus();
    inp.select();
  }, 20);
}

function applyBlockPivotRecalculation(blk, pivotMode) {
  if (!blk || pivotMode === 'keep') return;
  const lines = blk.lines || [];
  const circles = blk.circles || [];
  const fills = blk.fills || [];
  const texts = blk.texts || [];
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  lines.forEach(l => {
    minX = Math.min(minX, l.x1, l.x2);
    minY = Math.min(minY, l.y1, l.y2);
    maxX = Math.max(maxX, l.x1, l.x2);
    maxY = Math.max(maxY, l.y1, l.y2);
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
  texts.forEach(t => {
    const tb = getTextEntityBox(t);
    minX = Math.min(minX, tb.minX);
    minY = Math.min(minY, tb.minY);
    maxX = Math.max(maxX, tb.maxX);
    maxY = Math.max(maxY, tb.maxY);
  });
  if (!isFinite(minX)) return;

  let pivX = minX;
  let pivY = minY;
  if (pivotMode === 'center') {
    pivX = roundCoord((minX + maxX) / 2);
    pivY = roundCoord((minY + maxY) / 2);
  } else if (pivotMode === 'top-left') {
    pivX = minX;
    pivY = maxY;
  }
  if (Math.abs(pivX) < 1e-6 && Math.abs(pivY) < 1e-6) return;

  lines.forEach(l => {
    l.x1 = roundCoord(l.x1 - pivX);
    l.y1 = roundCoord(l.y1 - pivY);
    l.x2 = roundCoord(l.x2 - pivX);
    l.y2 = roundCoord(l.y2 - pivY);
  });
  circles.forEach(c => {
    c.cx = roundCoord(c.cx - pivX);
    c.cy = roundCoord(c.cy - pivY);
  });
  fills.forEach(f => {
    if (f.shape === 'circle') {
      f.cx = roundCoord(f.cx - pivX);
      f.cy = roundCoord(f.cy - pivY);
    } else if (f.points) {
      f.points.forEach(p => {
        p.x = roundCoord(p.x - pivX);
        p.y = roundCoord(p.y - pivY);
      });
    }
  });
  texts.forEach(t => {
    t.x = roundCoord(t.x - pivX);
    t.y = roundCoord(t.y - pivY);
  });
}

function confirmEditBlock() {
  const lib = getActiveBlockLibrary();
  const blk = lib.find(b => b.id === state.editingBlockId);
  if (!blk) {
    document.getElementById('modalEditBlock').classList.remove('open');
    state.editingBlockId = null;
    return;
  }
  const newName = document.getElementById('inputEditBlockName').value.trim();
  const rawNewCategory = document.getElementById('inputEditBlockCategory').value;
  const parsedCat = parseBlockCategorySelectValue(rawNewCategory);
  const pivotMode = document.getElementById('inputEditBlockPivot').value;

  if (newName) blk.name = newName;
  if (parsedCat.layerId) {
    applyBlockLayerAssignment(blk, parsedCat.layerId);
  } else if (parsedCat.category) {
    delete blk.layerId;
    blk.category = parsedCat.category;
  }
  if (pivotMode && pivotMode !== 'keep') {
    applyBlockPivotRecalculation(blk, pivotMode);
  }

  saveActiveBlockLibraryToStorage();
  if (parsedCat.layerId) {
    pushHistory();
    renderLayerList();
  }
  document.getElementById('modalEditBlock').classList.remove('open');
  state.editingBlockId = null;
  renderBlocksLibrary();
  showToast(parsedCat.layerId
    ? `✅ Bloque "${blk.name}" actualizado y vinculado a la capa "${parsedCat.category}"`
    : `✅ Bloque "${blk.name}" actualizado`);
}

function deleteBlockFromModal() {
  const lib = getActiveBlockLibrary();
  const blk = lib.find(b => b.id === state.editingBlockId);
  if (!blk) return;
  if (confirm(`¿Eliminar el bloque "${blk.name}" de tu biblioteca guardada?`)) {
    const detached = detachBlockRefsInAllScenes(new Set([blk.id]));
    setActiveBlockLibrary(lib.filter(item => item.id !== blk.id));
    saveActiveBlockLibraryToStorage();
    if (state.placingBlockId === blk.id) setTool('select');
    document.getElementById('modalEditBlock').classList.remove('open');
    state.editingBlockId = null;
    renderBlocksLibrary();
    showToast(detached.totalDetached > 0
      ? `🗑️ Bloque "${blk.name}" eliminado (se conservaron ${detached.totalDetached} grupo(s) de trazos en el dibujo)`
      : `🗑️ Bloque "${blk.name}" eliminado`);
  }
}

function moveBlockInLibrary(fromIndex, toIndex) {
  const lib = getActiveBlockLibrary();
  if (fromIndex < 0 || fromIndex >= lib.length) return;
  if (toIndex < 0 || toIndex >= lib.length || fromIndex === toIndex) return;
  const [moved] = lib.splice(fromIndex, 1);
  lib.splice(toIndex, 0, moved);
  saveActiveBlockLibraryToStorage();
  renderBlocksLibrary();
}

function renderBlocksLibrary() {
  const container = document.getElementById('blocksList');
  const isVista = state.workspaceMode === 'vista';
  const lib = getActiveBlockLibrary();
  const titleEl = document.getElementById('blocksPanelTitle');
  const hintEl = document.getElementById('blocksPanelHint');
  if (titleEl) titleEl.textContent = isVista ? 'Bloques de Vista' : 'Bloques Guardados';
  if (hintEl) {
    hintEl.textContent = isVista
      ? 'Selecciona elementos en la hoja de Vista (mm) y guárdalos como un bloque reutilizable.'
      : 'Selecciona líneas en el plano y pulsa el botón para guardarlas como un bloque reutilizable.';
  }
  document.getElementById('blockCountBadge').textContent = lib.length;
  container.innerHTML = '';
  refreshVistaSymbolPresetOptions();

  if (lib.length === 0 && isVista) {
    const empty = document.createElement('div');
    empty.style.cssText = 'padding:16px 10px; text-align:center; color:var(--text-muted); font-size:11.5px; line-height:1.45; border:1px dashed var(--border); border-radius:6px; margin-top:4px;';
    empty.innerHTML = 'Aún no tienes <b>Bloques de Vista</b>.<br/>Selecciona elementos en la hoja y pulsa <b>Crear Bloque desde Selección (B)</b>.';
    container.appendChild(empty);
    return;
  }

  const unitLabel = isVista ? 'mm' : 'm';
  lib.forEach((blk, index) => {
    const isPlacing = state.placingBlockId === blk.id;
    const card = document.createElement('div');
    card.className = 'block-card' + (isPlacing ? ' placing' : '');
    card.dataset.index = index;
    card.title = `${blk.name} (${blk.category}) — Clic izquierdo: Insertar | Clic derecho: Editar o Eliminar`;

    const reorderHandle = document.createElement('span');
    reorderHandle.className = 'material-symbols-outlined block-reorder-handle';
    reorderHandle.title = 'Haz clic aquí y mueve el puntero arriba o abajo para reordenar este bloque';
    reorderHandle.textContent = 'reorder';

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = 58;
    thumbCanvas.height = 58;
    thumbCanvas.className = 'block-thumb';
    drawBlockThumbnail(thumbCanvas, blk);

    const totalParts = (blk.lines ? blk.lines.length : 0) +
      (blk.circles ? blk.circles.length : 0) +
      (blk.fills ? blk.fills.length : 0) +
      (blk.texts ? blk.texts.length : 0);

    const info = document.createElement('div');
    info.className = 'block-info';
    const blkLayerColor = getBlockDisplayLayerColor(blk, true);
    const catDotHtml = blkLayerColor
      ? `<span style="display:inline-block;width:8px;height:8px;border-radius:2px;background:${blkLayerColor};border:1px solid rgba(255,255,255,0.3);vertical-align:middle;margin-right:4px;"></span>`
      : '';
    info.innerHTML = `
      <div class="block-name" title="${escapeHtml(blk.name)}">${escapeHtml(blk.name)}</div>
      <div class="block-meta">${catDotHtml}${escapeHtml(blk.category || 'Sin etiqueta')} • ${blk.width.toFixed(isVista ? 0 : 2)}×${blk.height.toFixed(isVista ? 0 : 2)}${unitLabel} (${totalParts} elem.)</div>
      ${isPlacing ? `<div style="display:inline-flex; align-items:center; gap:3px; font-size:11px; color:#00ff88; font-weight:600; margin-top:3px;">${msIcon('location_on', 'ms-sm')} Colocando en ${isVista ? 'la vista' : 'el plano'}...</div>` : ''}
    `;

    // Clic izquierdo sobre el bloque -> inicia la inserción del bloque en el plano
    card.addEventListener('click', e => {
      if (e.target === reorderHandle || reorderHandle.contains(e.target)) return;
      state.placingBlockId = blk.id;
      state.placingRotation = 0;
      setTool('placeBlock');
    });

    // Clic derecho sobre el bloque -> abre ventana para editar la información del bloque o eliminarlo (icono basurero)
    card.addEventListener('contextmenu', e => {
      e.preventDefault();
      e.stopPropagation();
      openEditBlockModal(blk.id);
    });

    // Permitir mover el bloque arriba o abajo SOLO haciendo clic sobre el icono de reorder (a la derecha) y moviendo el puntero
    reorderHandle.addEventListener('mousedown', e => {
      if (e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();

      const cardRect = card.getBoundingClientRect();
      const offsetY = e.clientY - cardRect.top;

      container.classList.add('reordering-active');

      // Crear tarjeta flotante que acompaña al puntero mientras el hueco verde explícito muestra dónde va a quedar
      const ghost = card.cloneNode(true);
      ghost.className = 'block-floating-ghost';
      ghost.style.width = `${cardRect.width}px`;
      ghost.style.height = `${cardRect.height}px`;
      ghost.style.left = `${cardRect.left}px`;
      ghost.style.top = `${cardRect.top}px`;
      const ghostCanvas = ghost.querySelector('canvas');
      if (ghostCanvas) drawBlockThumbnail(ghostCanvas, blk);
      document.body.appendChild(ghost);

      let currentSlotIndex = index;
      card.classList.add('dragging-slot');
      card.dataset.dropLabel = `📍 Aquí quedará "${blk.name}" (Posición #${currentSlotIndex + 1})`;
      document.body.style.cursor = 'grabbing';
      document.body.style.userSelect = 'none';

      const onPointerMove = ev => {
        ghost.style.top = `${ev.clientY - offsetY}px`;

        // Calcular en tiempo real en qué posición entre los demás bloques cae el puntero
        const otherCards = Array.from(container.querySelectorAll('.block-card')).filter(c => c !== card);
        let newSlotIndex = 0;
        for (const other of otherCards) {
          const r = other.getBoundingClientRect();
          const midY = r.top + r.height / 2;
          if (ev.clientY > midY) {
            newSlotIndex++;
          }
        }

        if (newSlotIndex !== currentSlotIndex) {
          currentSlotIndex = newSlotIndex;
          if (currentSlotIndex >= otherCards.length) {
            container.appendChild(card);
          } else {
            container.insertBefore(card, otherCards[currentSlotIndex]);
          }
          card.dataset.dropLabel = `📍 Aquí quedará "${blk.name}" (Posición #${currentSlotIndex + 1})`;
        }
      };

      const onPointerUp = () => {
        window.removeEventListener('mousemove', onPointerMove);
        window.removeEventListener('mouseup', onPointerUp);
        if (ghost.parentNode) ghost.parentNode.removeChild(ghost);
        document.body.style.cursor = '';
        document.body.style.userSelect = '';
        container.classList.remove('reordering-active');
        card.classList.remove('dragging-slot');
        delete card.dataset.dropLabel;

        if (currentSlotIndex !== index) {
          moveBlockInLibrary(index, currentSlotIndex);
        } else {
          renderBlocksLibrary();
        }
      };

      window.addEventListener('mousemove', onPointerMove);
      window.addEventListener('mouseup', onPointerUp);
    });

    card.appendChild(thumbCanvas);
    card.appendChild(info);
    card.appendChild(reorderHandle);
    container.appendChild(card);

    // Espacio intermedio entre este bloque y el siguiente:
    // Doble clic en medio de 2 bloques crea una línea horizontal delgada separadora (gris inicial);
    // Un clic sobre la línea visible rota su color entre los colores de las capas DXF; doble clic la quita.
    if (index < lib.length - 1) {
      const gapZone = document.createElement('div');
      const applyGapAppearance = () => {
        gapZone.className = 'block-gap-zone' + (blk.hasDividerBelow ? ' has-divider' : '');
        if (blk.hasDividerBelow) {
          const currentColor = blk.dividerColor || DIVIDER_LAYER_CYCLE[0].color;
          const matchedLayer = DIVIDER_LAYER_CYCLE.find(l => l.color.toLowerCase() === currentColor.toLowerCase()) || DIVIDER_LAYER_CYCLE[0];
          gapZone.style.setProperty('--divider-color', currentColor);
          gapZone.title = `Separador (${matchedLayer.name}) — Clic: cambiar color de capa DXF | Doble clic: quitar línea`;
        } else {
          gapZone.style.removeProperty('--divider-color');
          gapZone.title = 'Doble clic aquí (en medio de los 2 bloques) para agregar una línea separadora horizontal';
        }
      };

      applyGapAppearance();

      gapZone.addEventListener('click', ev => {
        if (!blk.hasDividerBelow) return;
        ev.preventDefault();
        ev.stopPropagation();
        const currentColor = blk.dividerColor || DIVIDER_LAYER_CYCLE[0].color;
        const curIdx = DIVIDER_LAYER_CYCLE.findIndex(l => l.color.toLowerCase() === currentColor.toLowerCase());
        const nextLayer = DIVIDER_LAYER_CYCLE[(curIdx + 1) % DIVIDER_LAYER_CYCLE.length];
        blk.dividerColor = nextLayer.color;
        saveLibraryToStorage();
        applyGapAppearance();
      });

      gapZone.addEventListener('dblclick', ev => {
        ev.preventDefault();
        ev.stopPropagation();
        blk.hasDividerBelow = !blk.hasDividerBelow;
        if (blk.hasDividerBelow) {
          blk.dividerColor = DIVIDER_LAYER_CYCLE[0].color;
        } else {
          delete blk.dividerColor;
        }
        saveLibraryToStorage();
        renderBlocksLibrary();
      });

      container.appendChild(gapZone);
    }
  });
}

function drawBlockThumbnail(c, blk) {
  const tctx = c.getContext('2d');
  tctx.clearRect(0, 0, c.width, c.height);
  const lines = blk.lines || [];
  const circles = blk.circles || [];
  const ellipses = blk.ellipses || [];
  const fills = blk.fills || [];
  const texts = blk.texts || [];
  if (lines.length === 0 && circles.length === 0 && ellipses.length === 0 && fills.length === 0 && texts.length === 0) return;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  lines.forEach(l => {
    minX = Math.min(minX, l.x1, l.x2);
    minY = Math.min(minY, l.y1, l.y2);
    maxX = Math.max(maxX, l.x1, l.x2);
    maxY = Math.max(maxY, l.y1, l.y2);
  });
  circles.forEach(ci => {
    minX = Math.min(minX, ci.cx - ci.r);
    minY = Math.min(minY, ci.cy - ci.r);
    maxX = Math.max(maxX, ci.cx + ci.r);
    maxY = Math.max(maxY, ci.cy + ci.r);
  });
  ellipses.forEach(el => {
    const eb = getEllipseBounds(el);
    minX = Math.min(minX, eb.minX);
    minY = Math.min(minY, eb.minY);
    maxX = Math.max(maxX, eb.maxX);
    maxY = Math.max(maxY, eb.maxY);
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
  texts.forEach(t => {
    const tb = getTextEntityBox(t);
    minX = Math.min(minX, tb.minX);
    minY = Math.min(minY, tb.minY);
    maxX = Math.max(maxX, tb.maxX);
    maxY = Math.max(maxY, tb.maxY);
  });

  const w = Math.max(0.05, maxX - minX);
  const h = Math.max(0.05, maxY - minY);
  const pad = 8;
  const scale = Math.min((c.width - pad * 2) / w, (c.height - pad * 2) / h);

  const offsetX = (c.width - w * scale) / 2;
  const offsetY = (c.height - h * scale) / 2;
  const toX = x => offsetX + (x - minX) * scale;
  const toY = y => c.height - (offsetY + (y - minY) * scale);

  fills.forEach(f => {
    tctx.fillStyle = '#3b4454';
    tctx.beginPath();
    if (f.shape === 'circle') {
      tctx.arc(toX(f.cx), toY(f.cy), f.r * scale, 0, Math.PI * 2);
    } else if (f.points && f.points.length >= 3) {
      tctx.moveTo(toX(f.points[0].x), toY(f.points[0].y));
      for (let i = 1; i < f.points.length; i++) {
        tctx.lineTo(toX(f.points[i].x), toY(f.points[i].y));
      }
      tctx.closePath();
    }
    tctx.fill();
  });

  const blkResolvedLayerId = resolveBlockLayerId(blk);
  tctx.lineWidth = 1.5;
  lines.forEach(l => {
    const lAlpha = getEntityStrokeAlpha(l);
    if (lAlpha <= 0) return;
    tctx.globalAlpha = lAlpha;
    tctx.strokeStyle = getLayerColor(blkResolvedLayerId || l.layer, true);
    if (isEntityDashed(l)) {
      const gapPx = Math.max(1.5, getEntityWorldDashGap(l, blk.scope === 'vista' ? 'vista' : 'plano') * scale);
      tctx.setLineDash([gapPx * DASH_LENGTH_TO_GAP_RATIO, gapPx]);
    } else {
      tctx.setLineDash([]);
    }
    tctx.beginPath();
    tctx.moveTo(toX(l.x1), toY(l.y1));
    tctx.lineTo(toX(l.x2), toY(l.y2));
    tctx.stroke();
  });
  tctx.globalAlpha = 1;
  tctx.setLineDash([]);
  circles.forEach(ci => {
    tctx.strokeStyle = getLayerColor(blkResolvedLayerId || ci.layer, true);
    tctx.beginPath();
    tctx.arc(toX(ci.cx), toY(ci.cy), ci.r * scale, 0, Math.PI * 2);
    tctx.stroke();
  });
  ellipses.forEach(el => {
    const eAlpha = getEntityStrokeAlpha(el);
    if (eAlpha <= 0) return;
    tctx.globalAlpha = eAlpha;
    tctx.strokeStyle = getLayerColor(blkResolvedLayerId || el.layer, true);
    if (isEntityDashed(el)) {
      const gapPx = Math.max(1.5, getEntityWorldDashGap(el, blk.scope === 'vista' ? 'vista' : 'plano') * scale);
      tctx.setLineDash([gapPx * DASH_LENGTH_TO_GAP_RATIO, gapPx]);
    } else {
      tctx.setLineDash([]);
    }
    const rotRad = ((el.rotation || 0) * Math.PI) / 180;
    tctx.beginPath();
    tctx.ellipse(toX(el.cx), toY(el.cy), Math.max(0.5, el.rx * scale), Math.max(0.5, el.ry * scale), -rotRad, 0, Math.PI * 2);
    tctx.stroke();
  });
  tctx.globalAlpha = 1;
  tctx.setLineDash([]);
  texts.forEach(t => {
    tctx.fillStyle = getLayerColor(blkResolvedLayerId || t.layer, true);
    tctx.font = `${Math.max(6, (t.height || 0.12) * scale)}px sans-serif`;
    tctx.fillText(t.text, toX(t.x), toY(t.y));
  });
}

