// =========================================================================
// 11. CAPAS, GUARDADO/CARGA DE PROYECTO Y UI
// =========================================================================
const LAYER_SVG_EYE = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z"/><circle cx="12" cy="12" r="3"/></svg>`;
const LAYER_SVG_EYE_OFF = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.94 17.94A10.94 10.94 0 0 1 12 19c-7 0-11-7-11-7a21.77 21.77 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 7 11 7a21.8 21.8 0 0 1-3.17 4.28"/><line x1="1" y1="1" x2="23" y2="23"/></svg>`;
const LAYER_SVG_LOCK = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>`;
const LAYER_SVG_UNLOCK = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 9.33-2.5"/></svg>`;

function deselectEntitiesOnLayer(layerId) {
  if (!state.selectedIds || state.selectedIds.size === 0) return;
  let removed = false;
  for (const ent of state.entities) {
    if (state.selectedIds.has(ent.id) && getEntityLayerId(ent) === layerId) {
      state.selectedIds.delete(ent.id);
      removed = true;
    }
  }
  if (removed) {
    updateVistaTableQuickBarUI();
    updateStatusUI();
  }
}

function toggleLayerVisibility(layerId) {
  const l = getLayerById(layerId);
  if (!l) return;
  l.visible = l.visible === false ? true : false;
  if (!l.visible) deselectEntitiesOnLayer(l.id);
  saveProjectLayersToStorage();
  renderLayerList();
  updateDocNameUI();
  showToast(
    l.visible ? `Capa "${l.name}" visible` : `Capa "${l.name}" oculta`,
    l.visible ? LAYER_SVG_EYE : LAYER_SVG_EYE_OFF
  );
}

function toggleLayerLock(layerId) {
  const l = getLayerById(layerId);
  if (!l) return;
  l.locked = !l.locked;
  if (l.locked) deselectEntitiesOnLayer(l.id);
  saveProjectLayersToStorage();
  renderLayerList();
  updateDocNameUI();
  showToast(
    l.locked ? `Capa "${l.name}" bloqueada` : `Capa "${l.name}" desbloqueada`,
    l.locked ? LAYER_SVG_LOCK : LAYER_SVG_UNLOCK
  );
}

function toggleLayerPrintable(layerId) {
  const l = getLayerById(layerId);
  if (!l) return;
  l.printable = l.printable === false ? true : false;
  saveProjectLayersToStorage();
  renderLayerList();
  updateDocNameUI();
  showToast(
    l.printable ? `Capa "${l.name}" se imprimirá en PDF` : `Capa "${l.name}" excluida de impresión PDF`,
    l.printable ? 'print' : `<span class="material-symbols-outlined ms-icon" style="color:#f87171;" aria-hidden="true">print</span>`
  );
}

function selectAllEntitiesOnLayer(layerId) {
  const l = getLayerById(layerId);
  if (!l) return;
  if (l.visible === false) {
    showToast(`La capa "${l.name}" está oculta. Muéstrala primero para seleccionar sus elementos.`, LAYER_SVG_EYE_OFF);
    return;
  }
  if (l.locked) {
    showToast(`La capa "${l.name}" está bloqueada. Desbloquéala primero para seleccionar sus elementos.`, LAYER_SVG_LOCK);
    return;
  }
  state.selectedIds.clear();
  let count = 0;
  for (const ent of state.entities) {
    if (getEntityLayerId(ent) === l.id && isEntityInteractive(ent)) {
      state.selectedIds.add(ent.id);
      count++;
    }
  }
  state.activeLayer = l.id;
  setTool('select');
  renderLayerList();
  updateStatusUI();
  updateVistaTableQuickBarUI();
  showToast(
    count > 0
      ? `${count} elemento(s) seleccionados en la capa "${l.name}"`
      : `No hay elementos en la capa "${l.name}" en esta vista`,
    'select_all'
  );
}

function assignSelectionToLayer(layerId) {
  const l = getLayerById(layerId);
  if (!l) return false;
  if (state.selectedIds.size === 0) return false;
  let count = 0;
  state.entities.forEach(e => {
    if (!state.selectedIds.has(e.id)) return;
    e.layer = l.id;
    if (e.type === 'blockRef') {
      e.layerOverride = true;
    }
    count++;
  });
  if (count > 0) {
    if (l.visible === false || l.locked) {
      deselectEntitiesOnLayer(l.id);
    }
    pushHistory();
    updateVistaTableQuickBarUI();
    showToast(`${count} elemento(s) asignados a la capa "${l.name}"`, 'format_color_fill');
    return true;
  }
  return false;
}

function getSelectedLayerCountsMap() {
  const counts = new Map();
  if (!state || !state.selectedIds || state.selectedIds.size === 0) return counts;
  for (const ent of state.entities) {
    if (!state.selectedIds.has(ent.id)) continue;
    const lid = getEntityLayerId(ent);
    counts.set(lid, (counts.get(lid) || 0) + 1);
  }
  return counts;
}

function syncLayerSelectionBadges() {
  const container = document.getElementById('layerList');
  if (!container) return;
  const counts = getSelectedLayerCountsMap();
  const rows = container.querySelectorAll('.layer-item[data-layer-id]');
  rows.forEach(row => {
    const lid = row.getAttribute('data-layer-id');
    const c = counts.get(lid) || 0;
    row.classList.toggle('has-selection', c > 0);
    const badge = row.querySelector('.layer-sel-badge');
    if (badge) {
      if (c > 0) {
        badge.textContent = String(c);
        badge.style.display = 'inline-block';
      } else {
        badge.textContent = '';
        badge.style.display = 'none';
      }
    }
  });
}

function renderLayerList() {
  const container = document.getElementById('layerList');
  if (!container) return;
  const selCounts = getSelectedLayerCountsMap();
  container.innerHTML = '';
  LAYERS.forEach(layer => {
    const isVisible = layer.visible !== false;
    const isLocked = !!layer.locked;
    const isPrintable = layer.printable !== false;
    const selCount = selCounts.get(layer.id) || 0;

    const div = document.createElement('div');
    div.className = 'layer-item'
      + (state.activeLayer === layer.id ? ' active' : '')
      + (selCount > 0 ? ' has-selection' : '')
      + (!isVisible ? ' is-hidden' : '')
      + (isLocked ? ' is-locked' : '');
    div.setAttribute('data-layer-id', layer.id);
    div.title = state.selectedIds.size > 0
      ? `Clic para activar "${layer.name}" y mover los elementos seleccionados a esta capa`
      : `Clic para activar la capa "${layer.name}"`;

    div.innerHTML = `
      <div class="layer-item-top">
        <span class="layer-dot" style="background:${layer.color};"></span>
        <span class="layer-item-name">${escapeHtml(layer.name)}</span>
        <span class="layer-sel-badge" style="display:${selCount > 0 ? 'inline-block' : 'none'};" title="Elementos seleccionados en esta capa">${selCount > 0 ? selCount : ''}</span>
      </div>
      <div class="layer-item-actions">
        <button type="button" class="layer-act-btn ${isVisible ? '' : 'state-off'}" data-act="vis" title="${isVisible ? 'Ocultar capa' : 'Mostrar capa'}">${isVisible ? LAYER_SVG_EYE : LAYER_SVG_EYE_OFF}</button>
        <button type="button" class="layer-act-btn ${isLocked ? 'state-warn' : ''}" data-act="lock" title="${isLocked ? 'Desbloquear capa' : 'Bloquear capa'}">${isLocked ? LAYER_SVG_LOCK : LAYER_SVG_UNLOCK}</button>
        <button type="button" class="layer-act-btn ${isPrintable ? '' : 'state-off'}" data-act="print" title="${isPrintable ? 'Se imprime en PDF (clic para excluir)' : 'Excluida de PDF (clic para imprimir)'}">${msIcon('print', 'ms-sm')}</button>
        <button type="button" class="layer-act-btn" data-act="sel" title="Seleccionar todos los elementos de esta capa">${msIcon('select_all', 'ms-sm')}</button>
        <button type="button" class="layer-act-btn" data-act="edit" title="Editar nombre, color y opciones de la capa">${msIcon('tune', 'ms-sm')}</button>
      </div>
    `;

    div.addEventListener('click', () => {
      state.activeLayer = layer.id;
      if (state.selectedIds.size > 0) {
        assignSelectionToLayer(layer.id);
      }
      renderLayerList();
    });

    div.querySelectorAll('.layer-act-btn').forEach(btn => {
      btn.addEventListener('click', ev => {
        ev.stopPropagation();
        const act = btn.getAttribute('data-act');
        if (act === 'vis') toggleLayerVisibility(layer.id);
        else if (act === 'lock') toggleLayerLock(layer.id);
        else if (act === 'print') toggleLayerPrintable(layer.id);
        else if (act === 'sel') selectAllEntitiesOnLayer(layer.id);
        else if (act === 'edit') openLayerModal(layer.id);
      });
    });

    container.appendChild(div);
  });
}

function updateLayerModalPreview() {
  const colorInp = document.getElementById('inputLayerColor');
  const chkAuto = document.getElementById('chkLayerAutoContrast');
  const darkLine = document.getElementById('layerPreviewDarkLine');
  const lightLine = document.getElementById('layerPreviewLightLine');
  const swatches = document.getElementById('layerColorSwatches');
  const hex = normalizeHexColor(colorInp ? colorInp.value : '#38bdf8', '#38bdf8');
  const autoLight = chkAuto ? !!chkAuto.checked : true;
  const lightHex = autoLight ? computeAutoLightColor(hex) : hex;
  if (darkLine) darkLine.style.background = hex;
  if (lightLine) lightLine.style.background = lightHex;
  if (swatches) {
    swatches.querySelectorAll('.layer-swatch-btn').forEach(b => {
      b.classList.toggle('selected', normalizeHexColor(b.dataset.color, '') === hex);
    });
  }
}

function openLayerModal(layerId = null) {
  const modal = document.getElementById('modalLayer');
  if (!modal) return;
  const existing = layerId ? getLayerById(layerId) : null;
  state.editingLayerId = existing ? existing.id : null;

  const titleEl = document.getElementById('titleModalLayer');
  const nameInp = document.getElementById('inputLayerName');
  const colorInp = document.getElementById('inputLayerColor');
  const hexInp = document.getElementById('inputLayerColorHex');
  const chkAuto = document.getElementById('chkLayerAutoContrast');
  const chkPrint = document.getElementById('chkLayerPrintable');
  const btnDel = document.getElementById('btnDeleteLayerFromModal');
  const swatches = document.getElementById('layerColorSwatches');

  if (titleEl) {
    titleEl.innerHTML = `${msIcon('category')} ${existing ? 'Editar Capa' : 'Nueva Capa del Proyecto'}`;
  }
  const startColor = existing ? normalizeHexColor(existing.color, '#38bdf8') : '#38bdf8';
  if (nameInp) nameInp.value = existing ? existing.name : '';
  if (colorInp) colorInp.value = startColor;
  if (hexInp) hexInp.value = startColor.toUpperCase();
  if (chkAuto) chkAuto.checked = existing ? (existing.autoLightContrast !== false) : true;
  if (chkPrint) chkPrint.checked = existing ? (existing.printable !== false) : true;
  if (btnDel) {
    btnDel.style.display = (existing && !existing.isDefault) ? 'inline-flex' : 'none';
  }

  if (swatches && swatches.childElementCount === 0) {
    LAYER_COLOR_PRESETS.forEach(c => {
      const sb = document.createElement('button');
      sb.type = 'button';
      sb.className = 'layer-swatch-btn';
      sb.dataset.color = c;
      sb.style.background = c;
      sb.title = c.toUpperCase();
      sb.addEventListener('click', () => {
        if (colorInp) colorInp.value = c;
        if (hexInp) hexInp.value = c.toUpperCase();
        updateLayerModalPreview();
      });
      swatches.appendChild(sb);
    });
  }

  updateLayerModalPreview();
  modal.classList.add('open');
  setTimeout(() => {
    if (nameInp) {
      nameInp.focus();
      nameInp.select();
    }
  }, 20);
}

function closeLayerModal() {
  const modal = document.getElementById('modalLayer');
  if (modal) modal.classList.remove('open');
  state.editingLayerId = null;
}

function syncBlockLibraryLabelsForLayerRename(layerId, newName) {
  let changedPlano = false;
  let changedVista = false;
  (state.library || []).forEach(b => {
    if (b && b.layerId === layerId) {
      b.category = newName;
      changedPlano = true;
    }
  });
  (state.vistaLibrary || []).forEach(b => {
    if (b && b.layerId === layerId) {
      b.category = newName;
      changedVista = true;
    }
  });
  if (changedPlano) saveLibraryToStorage();
  if (changedVista) saveVistaLibraryToStorage();
}

function confirmLayerModal() {
  const nameInp = document.getElementById('inputLayerName');
  const colorInp = document.getElementById('inputLayerColor');
  const hexInp = document.getElementById('inputLayerColorHex');
  const chkAuto = document.getElementById('chkLayerAutoContrast');
  const chkPrint = document.getElementById('chkLayerPrintable');

  const name = String(nameInp ? nameInp.value : '').trim();
  if (!name) {
    showToast('Escribe un nombre para la capa', 'warning');
    if (nameInp) nameInp.focus();
    return;
  }

  const rawHex = (hexInp && /^#[0-9a-fA-F]{3,6}$/.test(hexInp.value.trim()))
    ? hexInp.value.trim()
    : (colorInp ? colorInp.value : '#38bdf8');
  const color = normalizeHexColor(rawHex, '#38bdf8');
  const autoLightContrast = chkAuto ? !!chkAuto.checked : true;
  const printable = chkPrint ? !!chkPrint.checked : true;
  const lightColor = autoLightContrast ? computeAutoLightColor(color) : color;
  const aci = hexToNearestAutoCADACI(color);

  if (state.editingLayerId) {
    const existing = getLayerById(state.editingLayerId);
    if (existing) {
      existing.name = name;
      existing.color = color;
      existing.autoLightContrast = autoLightContrast;
      existing.lightColor = lightColor;
      existing.printable = printable;
      existing.aci = aci;
      syncBlockLibraryLabelsForLayerRename(existing.id, existing.name);
      saveProjectLayersToStorage();
      renderLayerList();
      refreshBlockCategorySelects();
      renderBlocksLibrary();
      updateDocNameUI();
      closeLayerModal();
      showToast(`Capa "${existing.name}" actualizada`, 'tune');
      return;
    }
  }

  const newId = generateUniqueLayerId(name, LAYERS);
  const newLayer = {
    id: newId,
    name,
    color,
    lightColor,
    autoLightContrast,
    aci,
    visible: true,
    locked: false,
    printable,
    isDefault: false
  };
  LAYERS.push(newLayer);
  state.activeLayer = newLayer.id;
  if (state.selectedIds.size > 0) {
    assignSelectionToLayer(newLayer.id);
  }
  saveProjectLayersToStorage();
  renderLayerList();
  refreshBlockCategorySelects();
  renderBlocksLibrary();
  updateDocNameUI();
  closeLayerModal();
  showToast(`Capa "${newLayer.name}" creada (disponible también en etiquetas de bloques)`, 'check_circle');
}

function deleteEditingLayerFromModal() {
  const lid = state.editingLayerId;
  if (!lid) return;
  const layer = getLayerById(lid);
  if (!layer || layer.isDefault) {
    showToast('Las capas base del sistema no se pueden eliminar (sí puedes editar su nombre y color)', 'warning');
    return;
  }
  const fallbackId = 'MUROS';
  if (!confirm(`¿Eliminar la capa "${layer.name}"?\n\nTodos los elementos y bloques asignados a esta capa pasarán a "Muros / Paredes" para no perder ningún trazo.`)) {
    return;
  }

  const reassignList = (list) => {
    if (!Array.isArray(list)) return;
    list.forEach(e => {
      if (e && e.layer === lid) e.layer = fallbackId;
    });
  };
  reassignList(state.entities);
  reassignList(state.planoScene && state.planoScene.entities);
  reassignList(state.vistaScene && state.vistaScene.entities);

  const reassignBlocks = (lib, saveFn) => {
    let changed = false;
    (lib || []).forEach(b => {
      if (!b) return;
      if (b.layerId === lid) {
        delete b.layerId;
        b.category = 'Arquitectura';
        changed = true;
      }
      ['lines', 'circles', 'ellipses', 'fills', 'texts'].forEach(arrKey => {
        if (Array.isArray(b[arrKey])) {
          b[arrKey].forEach(it => {
            if (it && it.layer === lid) {
              it.layer = fallbackId;
              changed = true;
            }
          });
        }
      });
    });
    if (changed && typeof saveFn === 'function') saveFn();
  };
  reassignBlocks(state.library, saveLibraryToStorage);
  reassignBlocks(state.vistaLibrary, saveVistaLibraryToStorage);

  const idx = LAYERS.findIndex(l => l.id === lid);
  if (idx >= 0) LAYERS.splice(idx, 1);
  if (state.activeLayer === lid) state.activeLayer = fallbackId;

  saveProjectLayersToStorage();
  pushHistory();
  renderLayerList();
  refreshBlockCategorySelects();
  renderBlocksLibrary();
  updateDocNameUI();
  closeLayerModal();
  showToast(`Capa "${layer.name}" eliminada (elementos movidos a Muros / Paredes)`, 'delete');
}

// =========================================================================
// GESTIÓN DE PROYECTOS LOCALES (MIS PROYECTOS): FORMATO ÚNICO .PLE CON METADATOS E IMÁGENES
// Funciona 100% en file:// sin servidor: Ctrl+S sobrescribe el proyecto activo sin descargar copias repetidas.
// =========================================================================
function cleanProjectDisplayName(rawName) {
  const s = String(rawName || '').trim().replace(/\.(ple|json)$/i, '').trim();
  return s || DEFAULT_SAVE_FILENAME.replace(/\.(ple|json)$/i, '');
}

function getSavedProjectsIndex() {
  if (PLEStorage.isIdbAvailable) {
    return PLEStorage.cachedProjectsIndex;
  }
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROJECTS_INDEX);
    if (!raw) return [];
    const arr = JSON.parse(raw);
    if (!Array.isArray(arr)) return [];
    return arr.filter(p => p && p.id && p.name).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  } catch (e) {
    return [];
  }
}

function saveProjectsIndex(list) {
  if (PLEStorage.isIdbAvailable) {
    PLEStorage.cachedProjectsIndex = list;
    return;
  }
  localStorage.setItem(STORAGE_KEY_PROJECTS_INDEX, JSON.stringify(list));
}

function readLocalProjectData(projectId) {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_PROJECT_PREFIX + projectId);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
}

async function upsertLocalProject(rawName, planData, preferredId = null) {
  if (PLEStorage.isIdbAvailable) {
    return await PLEStorage.saveProjectToIndexedDB(rawName, planData, preferredId);
  }
  const name = cleanProjectDisplayName(rawName);
  const list = getSavedProjectsIndex();
  let existing = null;
  if (preferredId) existing = list.find(p => p.id === preferredId) || null;
  if (!existing) {
    const lower = name.toLowerCase();
    existing = list.find(p => p.name.trim().toLowerCase() === lower) || null;
  }
  const id = existing ? existing.id : ('proj_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6));
  const payload = { ...planData, docName: name };
  try {
    const built = await PLEStorage.buildPleBlobStreaming(payload, { preferOpfsBacking: false });
    const rawText = await built.blob.text();
    built.cleanup();
    localStorage.setItem(STORAGE_KEY_PROJECT_PREFIX + id, rawText);
    const meta = {
      id,
      name,
      format: PLE_FORMAT_ID,
      createdAt: (payload.metadata && payload.metadata.createdAt) || (existing && existing.createdAt) || new Date().toISOString(),
      updatedAt: Date.now(),
      revision: (payload.metadata && Number.isFinite(Number(payload.metadata.revision))) ? Number(payload.metadata.revision) : 1,
      planoCount: Array.isArray(payload.entities) ? payload.entities.length : 0,
      vistaCount: Array.isArray(payload.vistaEntities) ? payload.vistaEntities.length : 0,
      imagesCount: payload.assets && payload.assets.images ? Object.keys(payload.assets.images).length : 0
    };
    saveProjectsIndex([meta, ...list.filter(p => p.id !== id)]);
    return { ok: true, id, name, overwritten: !!existing };
  } catch (err) {
    return { ok: false, error: err };
  }
}

async function deleteLocalProject(projectId) {
  if (PLEStorage.isIdbAvailable) {
    await PLEStorage.deleteProjectFromIndexedDB(projectId);
    return;
  }
  try { localStorage.removeItem(STORAGE_KEY_PROJECT_PREFIX + projectId); } catch (e) { }
  try { saveProjectsIndex(getSavedProjectsIndex().filter(p => p.id !== projectId)); } catch (e) { }
  if (state.activeProjectId === projectId) {
    state.activeProjectId = null;
    try { localStorage.removeItem(STORAGE_KEY_ACTIVE_PROJECT_ID); } catch (e) { }
  }
}

function formatProjectDate(ts) {
  if (!ts) return '';
  const d = new Date(ts);
  const pad = n => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function getProjectDirtySnapshot() {
  return PLEStorage.getProjectDirtyFingerprint();
}

function isDocDirty() {
  return getProjectDirtySnapshot() !== state.savedSnapshot;
}

function updateDocNameUI() {
  const el = document.getElementById('statusDocName');
  if (!el) return;
  const name = state.docName || DEFAULT_DOC_NAME;
  const revNum = (state.projectMeta && Number.isFinite(Number(state.projectMeta.revision)))
    ? Math.max(0, Math.floor(Number(state.projectMeta.revision)))
    : 0;
  const displayLabel = `${name} (Rev. ${revNum})`;
  const dirty = isDocDirty();
  const nextHtml = `${msIcon('draft', 'ms-sm')} ${escapeHtml(displayLabel)}${dirty ? '<span class="dirty-dot" title="Cambios sin guardar">●</span>' : ''}`;
  if (el.innerHTML !== nextHtml) el.innerHTML = nextHtml;
  el.title = (name !== DEFAULT_DOC_NAME)
    ? `Proyecto abierto: ${displayLabel}${dirty ? ' (cambios sin guardar — Ctrl+S sobrescribe este proyecto)' : ' (guardado — Ctrl+S sobrescribe aquí)'} · Doble clic para ver metadatos`
    : `${displayLabel} — aún no está guardado (Ctrl+S para guardar) · Doble clic para ver metadatos`;
  document.title = `${dirty ? '● ' : ''}${displayLabel} — ELECCON CAD`;
  if (typeof updateGoogleDriveUI === 'function') updateGoogleDriveUI();
}

function openFileMetadataModal() {
  const modal = document.getElementById('modalFileMetadata');
  const box = document.getElementById('fileMetadataContent');
  if (!modal || !box) return;
  const plan = buildPlanFileData({ bumpRevision: false });
  const m = plan.metadata || {};
  const stats = m.stats || {};
  const loc = m.location || {};
  const locStr = [loc.distrito, loc.canton, loc.provincia].filter(Boolean).join(', ') || '—';
  const paperStr = m.paperSizeMm ? `${m.paperSizeMm.width} × ${m.paperSizeMm.height} mm` : `${state.vistaPaperWidth} × ${state.vistaPaperHeight} mm`;
  const driveStatus = (typeof gdriveState !== 'undefined' && gdriveState.activeFileId)
    ? `Vinculado (${gdriveState.activeFileName || gdriveState.activeFileId})`
    : (typeof isGoogleDriveConnected === 'function' && isGoogleDriveConnected() ? 'Conectado (sin subir aún)' : 'No vinculado');

  const fmtIso = iso => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      return isNaN(d.getTime()) ? String(iso) : d.toLocaleString('es-CR', { dateStyle: 'medium', timeStyle: 'short' });
    } catch (e) {
      return String(iso);
    }
  };

  const rows = [
    ['Archivo', `${state.docName || DEFAULT_DOC_NAME}.ple`],
    ['Formato', `${m.fileFormat || 'PLE'} (v${m.formatVersion || PLE_FORMAT_VERSION})`],
    ['Software', m.software || PLE_SOFTWARE_NAME],
    ['Revisión', `Rev. ${Number(m.revision) || 0}`],
    ['Creado el', fmtIso(m.createdAt)],
    ['Último cambio', fmtIso(m.updatedAt)],
    ['Proyecto', m.projectTitle || '—'],
    ['Propietario', m.owner || '—'],
    ['Identificación', m.identification || '—'],
    ['Plano Catastro', m.catastro || '—'],
    ['Ubicación', locStr],
    ['Lámina', m.lamina || '—'],
    ['Profesional', m.author || '—'],
    ['Papel (Vista)', paperStr],
    ['Unidades', `Plano: ${m.units ? m.units.plano : 'm'} · Vista: ${m.units ? m.units.vista : 'mm'}`],
    ['Contenido', `Plano: ${stats.planoEntities || 0} elem. · Vista: ${stats.vistaEntities || 0} elem. · Imágenes: ${stats.embeddedImages || 0} · Bloques usados: ${stats.blocksUsed || 0}`],
    ['Google Drive', driveStatus]
  ];
  box.innerHTML = rows.map(([k, v]) =>
    `<div class="meta-k">${escapeHtml(k)}</div><div class="meta-v">${escapeHtml(v)}</div>`
  ).join('');
  modal.classList.add('open');
}

function closeFileMetadataModal() {
  const modal = document.getElementById('modalFileMetadata');
  if (modal) modal.classList.remove('open');
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, ch => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[ch]));
}

function setCurrentDocument(name, projectId, snapshot, keepFileHandle = false) {
  state.docName = (name && String(name).trim()) ? String(name).trim() : DEFAULT_DOC_NAME;
  state.activeProjectId = (typeof projectId === 'string' && projectId) ? projectId : null;
  if (!keepFileHandle) {
    state.fileHandle = null;
  }
  state.savedSnapshot = snapshot !== undefined ? snapshot : getProjectDirtySnapshot();
  try {
    localStorage.setItem(STORAGE_KEY_DOCNAME, state.docName);
    if (state.activeProjectId) {
      localStorage.setItem(STORAGE_KEY_ACTIVE_PROJECT_ID, state.activeProjectId);
    } else {
      localStorage.removeItem(STORAGE_KEY_ACTIVE_PROJECT_ID);
    }
  } catch (e) { }
  updateDocNameUI();
}

function confirmDiscardChanges(actionLabel) {
  if (!isDocDirty()) return true;
  return confirm(`El plano "${state.docName}" tiene cambios sin guardar.\n\n¿Deseas ${actionLabel} de todas formas y perder esos cambios?`);
}

// Datos completos del proyecto .PLE: metadatos CAD + Plano + Vista + bloques + imágenes incrustadas
function buildPlanFileData({ bumpRevision = false, resetCreatedAt = false } = {}) {
  const planoEntities = state.workspaceMode === 'plano' ? state.entities : (state.planoScene.entities || []);
  const vistaEntities = state.workspaceMode === 'vista' ? state.entities : (state.vistaScene.entities || []);
  const allEntities = [...planoEntities, ...vistaEntities];
  const usedBlockIds = new Set(
    allEntities
      .filter(e => e && e.type === 'blockRef')
      .map(e => e.blockId)
  );
  const blockDefinitions = state.library.filter(b => usedBlockIds.has(b.id));
  const vistaBlockDefinitions = (state.vistaLibrary || []).filter(b => usedBlockIds.has(b.id));

  const usedImageIds = new Set(
    allEntities
      .filter(e => e && e.type === 'imageFrame' && e.imageId)
      .map(e => e.imageId)
  );
  const usedImages = {};
  if (state.embeddedImages && typeof state.embeddedImages === 'object') {
    for (const imgId of usedImageIds) {
      if (state.embeddedImages[imgId]) {
        usedImages[imgId] = { ...state.embeddedImages[imgId] };
      }
    }
  }

  const nowIso = new Date().toISOString();
  if (!state.projectMeta || resetCreatedAt) {
    state.projectMeta = createDefaultProjectMeta({ createdAt: nowIso, updatedAt: nowIso, revision: 0 });
  }
  if (bumpRevision) {
    state.projectMeta.revision = Math.max(0, Number(state.projectMeta.revision) || 0) + 1;
    state.projectMeta.updatedAt = nowIso;
  }
  const caj = state.vistaCajetin || DEFAULT_VISTA_CAJETIN;
  const metadata = {
    fileFormat: 'PLE (Plano Eléctrico CAD)',
    formatVersion: PLE_FORMAT_VERSION,
    software: PLE_SOFTWARE_NAME,
    createdAt: state.projectMeta.createdAt || nowIso,
    updatedAt: bumpRevision ? nowIso : (state.projectMeta.updatedAt || nowIso),
    revision: Number(state.projectMeta.revision) || 0,
    author: caj.profesional || state.projectMeta.author || DEFAULT_VISTA_CAJETIN.profesional,
    projectTitle: caj.proyecto || state.docName || DEFAULT_DOC_NAME,
    owner: caj.propietario || '',
    identification: caj.identificacion || '',
    catastro: caj.catastro || '',
    location: {
      distrito: caj.distrito || '',
      canton: caj.canton || '',
      provincia: caj.provincia || ''
    },
    lamina: caj.lamina || '',
    units: { plano: 'm', vista: 'mm' },
    paperSizeMm: {
      width: state.vistaPaperWidth,
      height: state.vistaPaperHeight
    },
    layers: serializeProjectLayers(),
    cableCalc: typeof serializeCableCalcBoardData === 'function'
      ? serializeCableCalcBoardData()
      : { boardLocation: null, circuitBoardOverrides: {} },
    stats: {
      planoEntities: planoEntities.length,
      vistaEntities: vistaEntities.length,
      embeddedImages: Object.keys(usedImages).length,
      blocksUsed: blockDefinitions.length
    }
  };
  state.projectMeta = { ...state.projectMeta, ...metadata };
  saveProjectMetaToStorage();

  return {
    format: PLE_FORMAT_ID,
    formatVersion: PLE_FORMAT_VERSION,
    type: 'cad-grid-studio-ple',
    version: 6,
    docName: state.docName,
    metadata,
    layers: serializeProjectLayers(),
    workspaceMode: state.workspaceMode,
    gridSize: state.gridSize,
    entities: planoEntities,
    vistaEntities,
    vistaPaperWidth: state.vistaPaperWidth,
    vistaPaperHeight: state.vistaPaperHeight,
    vistaCajetin: { ...state.vistaCajetin },
    vistaCajetinDismissed: !!state.vistaCajetinDismissed,
    blockDefinitions,
    vistaBlockDefinitions,
    assets: {
      images: usedImages
    }
  };
}

async function downloadProjectPLEFile(fileName, customPlanData = null, prebuiltBlob = null) {
  const cleanBase = cleanProjectDisplayName(fileName);
  const safeFileName = `${cleanBase}.ple`;
  if (prebuiltBlob instanceof Blob) {
    const url = URL.createObjectURL(prebuiltBlob);
    const a = document.createElement('a');
    a.href = url;
    a.download = safeFileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
    showToast(`⬇️ Proyecto descargado como "${safeFileName}"`);
    return;
  }
  const baseData = customPlanData ? { ...customPlanData } : buildPlanFileData({ bumpRevision: false });
  const dataToExport = {
    format: PLE_FORMAT_ID,
    formatVersion: PLE_FORMAT_VERSION,
    type: 'cad-grid-studio-ple',
    ...baseData,
    docName: cleanBase,
    metadata: {
      ...(baseData.metadata || createDefaultProjectMeta()),
      updatedAt: (baseData.metadata && baseData.metadata.updatedAt) || new Date().toISOString()
    },
    assets: {
      images: (baseData.assets && baseData.assets.images) ? baseData.assets.images : {}
    }
  };
  const built = await PLEStorage.buildPleBlobStreaming(dataToExport, { preferOpfsBacking: true });
  const url = URL.createObjectURL(built.blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = safeFileName;
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(url);
    built.cleanup();
  }, 20000);
  showToast(`⬇️ Proyecto descargado como "${safeFileName}"`);
}

// Alias de compatibilidad interna
function downloadProjectJSONFile(fileName, customPlanData = null) {
  return downloadProjectPLEFile(fileName, customPlanData);
}

function exportCurrentProjectJSONFile() {
  const base = (state.docName && state.docName !== DEFAULT_DOC_NAME)
    ? state.docName
    : DEFAULT_SAVE_FILENAME;
  downloadProjectPLEFile(base).catch(() => { });
}

function openSaveProjectModal(suggestedName, isSaveAs = false) {
  state.saveModalIsSaveAs = !!isSaveAs;
  const inp = document.getElementById('inputSaveProjectName');
  const chk = document.getElementById('chkSaveAlsoDownloadJSON');
  const titleEl = document.getElementById('titleModalSaveProject');
  const modal = document.getElementById('modalSaveProject');
  if (!inp || !modal) {
    saveProjectToLocalLibrary(suggestedName || DEFAULT_SAVE_FILENAME, isSaveAs, false);
    return;
  }
  if (titleEl) {
    titleEl.innerHTML = isSaveAs
      ? `${msIcon('save_as')} Guardar Proyecto (.ple) Como...`
      : `${msIcon('save')} Guardar Proyecto (.ple)`;
  }
  const base = (suggestedName && suggestedName !== DEFAULT_DOC_NAME)
    ? cleanProjectDisplayName(suggestedName)
    : DEFAULT_SAVE_FILENAME.replace(/\.(ple|json)$/i, '');
  inp.value = base;
  if (chk) chk.checked = false;
  modal.classList.add('open');
  setTimeout(() => {
    inp.focus();
    inp.select();
  }, 20);
}

async function saveProjectToDiskHandle(handle, isSaveAs = false) {
  if (!handle) return false;
  const resolvedName = cleanProjectDisplayName(handle.name || state.docName || DEFAULT_SAVE_FILENAME);
  state.docName = resolvedName;
  const planData = buildPlanFileData({ bumpRevision: true, resetCreatedAt: !!isSaveAs });
  planData.docName = resolvedName;
  try {
    const res = await PLEStorage.writePleToFileHandle(handle, planData);
    if (res.busy) return false;
    if (res.permissionDenied) {
      showToast('⚠️ Se requiere permiso de escritura para guardar el archivo .ple');
      return false;
    }
    state.fileHandle = handle;
    state.pendingFileHandle = null;
    await PLEStorage.persistActiveFileHandle(handle);
    setCurrentDocument(resolvedName, null, getProjectDirtySnapshot(), true);
    const revTag = planData.metadata && planData.metadata.revision ? ` · Rev. ${planData.metadata.revision}` : '';
    showToast(`💾 Guardado en "${handle.name}"${revTag}`);
    if (typeof triggerGoogleDriveAutoSyncIfEnabled === 'function') {
      triggerGoogleDriveAutoSyncIfEnabled(planData, isSaveAs);
    }
    return true;
  } catch (err) {
    showToast(`⚠️ Error guardando "${handle.name}": ${err && err.message ? err.message : err}`);
    return false;
  }
}

async function saveProjectToLocalLibrary(rawName, isSaveAs = false, alsoDownload = false) {
  const name = cleanProjectDisplayName(rawName);
  state.docName = name;
  const planData = buildPlanFileData({ bumpRevision: true, resetCreatedAt: !!isSaveAs });
  const preferredId = isSaveAs ? null : state.activeProjectId;
  const res = await upsertLocalProject(name, planData, preferredId);
  if (!res.ok) {
    await downloadProjectPLEFile(name, planData);
    setCurrentDocument(name, state.activeProjectId, getProjectDirtySnapshot(), !!state.fileHandle);
    return false;
  }
  state.pendingFileHandle = null;
  await PLEStorage.persistActiveFileHandle(null);
  setCurrentDocument(res.name, res.id, getProjectDirtySnapshot(), false);
  if (alsoDownload) {
    await downloadProjectPLEFile(res.name, planData);
  } else {
    const revTag = planData.metadata && planData.metadata.revision ? ` · Rev. ${planData.metadata.revision}` : '';
    showToast(
      res.overwritten
        ? `💾 Guardado en "${res.name}.ple"${revTag} (sobrescrito)`
        : `💾 Proyecto "${res.name}.ple" guardado${revTag}`
    );
  }
  if (typeof triggerGoogleDriveAutoSyncIfEnabled === 'function') {
    triggerGoogleDriveAutoSyncIfEnabled(planData, isSaveAs);
  }
  return true;
}

function confirmSaveProjectModal() {
  const inp = document.getElementById('inputSaveProjectName');
  const chk = document.getElementById('chkSaveAlsoDownloadJSON');
  const modal = document.getElementById('modalSaveProject');
  const rawName = inp ? inp.value.trim() : '';
  const alsoDownload = !!(chk && chk.checked);
  const isSaveAs = !!state.saveModalIsSaveAs;
  state.saveModalIsSaveAs = false;
  if (modal) modal.classList.remove('open');
  saveProjectToLocalLibrary(rawName || DEFAULT_SAVE_FILENAME, isSaveAs, alsoDownload).catch(() => { });
}

async function saveProjectJSON(forceSaveAs = false) {
  // Con Ctrl+S (sin Guardar Como): solo guardar si realmente se han hecho cambios
  if (!forceSaveAs && !isDocDirty()) {
    showToast('✅ Sin cambios nuevos por guardar');
    return;
  }

  // 1) "Guardar Como..." (Ctrl+Shift+S): elegir archivo .ple nuevo en disco si el navegador lo soporta
  if (forceSaveAs) {
    const picked = await PLEStorage.pickSavePleFileHandle(state.docName || DEFAULT_SAVE_FILENAME);
    if (picked && picked.supported) {
      if (!picked.cancelled && picked.handle) {
        await saveProjectToDiskHandle(picked.handle, true);
      }
      return;
    }
    openSaveProjectModal(state.docName || DEFAULT_SAVE_FILENAME, true);
    return;
  }

  // 2) Si hay archivo .ple abierto/vinculado en disco -> sobrescribir cambios directamente en ese archivo
  if (state.fileHandle) {
    await saveProjectToDiskHandle(state.fileHandle, false);
    return;
  }

  // 3) Si el navegador recordó el último archivo .ple antes de recargar -> re-autorizar y guardar directo ahí
  if (state.pendingFileHandle) {
    const saved = await saveProjectToDiskHandle(state.pendingFileHandle, false);
    if (saved) return;
  }

  // 4) Si es un proyecto de la lista "Mis Proyectos Guardados" -> actualizar en IndexedDB (sin límite 5 MB)
  if (state.activeProjectId) {
    await saveProjectToLocalLibrary(state.docName || DEFAULT_SAVE_FILENAME, false, false);
    return;
  }

  // 5) Archivo nuevo o cargado sin handle -> elegir archivo .ple en disco una vez para futuros Ctrl+S directos
  const picked = await PLEStorage.pickSavePleFileHandle(
    (state.docName && state.docName !== DEFAULT_DOC_NAME) ? state.docName : DEFAULT_SAVE_FILENAME
  );
  if (picked && picked.supported) {
    if (!picked.cancelled && picked.handle) {
      await saveProjectToDiskHandle(picked.handle, false);
    }
    return;
  }

  // Respaldo (ej. file:// o Safari/Firefox): guardar en biblioteca IndexedDB / descargar .ple
  const hasNamedProject = !!(state.docName && state.docName !== DEFAULT_DOC_NAME);
  if (!hasNamedProject) {
    openSaveProjectModal(DEFAULT_SAVE_FILENAME, false);
    return;
  }
  await saveProjectToLocalLibrary(state.docName, false, false);
}

function computePlanoCameraFit(planoEntities) {
  if (!Array.isArray(planoEntities) || planoEntities.length === 0) {
    return { camX: 5.0, camY: 4.0, pixelsPerMeter: 70 };
  }
  const prevEntities = state.entities;
  const prevSel = new Set(state.selectedIds);
  let b = null;
  try {
    state.entities = planoEntities;
    b = getSelectionBounds(false);
  } finally {
    state.entities = prevEntities;
    state.selectedIds = prevSel;
  }
  if (!b) return { camX: 5.0, camY: 4.0, pixelsPerMeter: 70 };
  const cw = Math.max(300, getCanvasCssWidth());
  const ch = Math.max(240, getCanvasCssHeight());
  const spanX = Math.max(0.5, b.maxX - b.minX);
  const spanY = Math.max(0.5, b.maxY - b.minY);
  const fitZoom = Math.min((cw * 0.78) / spanX, (ch * 0.78) / spanY);
  return {
    camX: b.cx,
    camY: b.cy,
    pixelsPerMeter: Math.min(250, Math.max(12, fitZoom))
  };
}

function applyLoadedPlanObject(data, name, projectId, askIfDirty = false, extraOpts = null) {
  const rawPlano = Array.isArray(data && data.entities)
    ? data.entities
    : (data && data.planoScene && Array.isArray(data.planoScene.entities)
      ? data.planoScene.entities
      : (data && Array.isArray(data.vistaEntities) ? [] : null));

  if (!data || rawPlano === null) {
    alert('El archivo no contiene un proyecto válido de ELECCON CAD (.ple)');
    return false;
  }

  const resolvedName = (name && String(name).trim())
    ? cleanProjectDisplayName(name)
    : ((data.docName && data.docName !== DEFAULT_DOC_NAME) ? cleanProjectDisplayName(data.docName) : DEFAULT_DOC_NAME);

  if (askIfDirty && isDocDirty()) {
    const ok = confirm(
      `El plano "${state.docName}" tiene cambios sin guardar.\n\n¿Deseas reemplazarlo al abrir "${resolvedName}"?`
    );
    if (!ok) return false;
  }

  state._userMutatedBeforeHydrate = true;
  const rawVista = Array.isArray(data.vistaEntities)
    ? data.vistaEntities
    : (data.vistaScene && Array.isArray(data.vistaScene.entities) ? data.vistaScene.entities : []);

  // Liberar ObjectURLs y archivos OPFS del proyecto anterior para no acumular memoria
  const incomingImages = (data.assets && data.assets.images && typeof data.assets.images === 'object')
    ? data.assets.images
    : ((data.embeddedImages && typeof data.embeddedImages === 'object') ? data.embeddedImages : {});
  const incomingOpfsKeys = new Set();
  for (const imgObj of Object.values(incomingImages)) {
    if (imgObj && imgObj.opfsKey) incomingOpfsKeys.add(imgObj.opfsKey);
  }
  if (state.embeddedImages && typeof state.embeddedImages === 'object') {
    for (const oldAsset of Object.values(state.embeddedImages)) {
      if (!oldAsset) continue;
      const deleteOld = !(oldAsset.opfsKey && incomingOpfsKeys.has(oldAsset.opfsKey));
      PLEStorage.releaseImageAssetMemory(oldAsset, deleteOld);
    }
  }

  // Restaurar capas personalizadas del proyecto (.ple) antes de renderizar bloques y escena
  const incomingLayers = Array.isArray(data.layers) && data.layers.length > 0
    ? data.layers
    : (data.metadata && Array.isArray(data.metadata.layers) && data.metadata.layers.length > 0
      ? data.metadata.layers
      : null);
  if (incomingLayers) {
    applyProjectLayersList(incomingLayers, { persist: true, refreshUI: true });
  } else {
    resetProjectLayersToDefault({ persist: true, refreshUI: true });
  }

  // Restaurar metadatos CAD e imágenes incrustadas (sin almacenar Base64 masivo en RAM)
  state.projectMeta = normalizeProjectMeta(data.metadata || null);
  saveProjectMetaToStorage();
  state.embeddedImages = {};
  imageElementCache.clear();
  const legacyToOffload = [];
  for (const [imgId, imgObj] of Object.entries(incomingImages)) {
    if (!imgObj || typeof imgObj !== 'object') continue;
    const id = imgObj.id || imgId;
    if (imgObj.opfsKey || imgObj.idbKey || imgObj._blob || imgObj.objectUrl) {
      state.embeddedImages[id] = {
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
        objectUrl: imgObj.objectUrl || null
      };
      getOrLoadCachedImage(id);
    } else if (imgObj.dataUrl) {
      state.embeddedImages[id] = { ...imgObj, id };
      getOrLoadCachedImage(id);
      legacyToOffload.push([id, imgObj]);
    }
  }
  if (legacyToOffload.length > 0) {
    (async () => {
      for (const [id, rawObj] of legacyToOffload) {
        const offloaded = await PLEStorage.migrateDataUrlAssetToOffload(id, rawObj);
        if (offloaded && state.embeddedImages && state.embeddedImages[id]) {
          state.embeddedImages[id] = offloaded;
          getOrLoadCachedImage(id);
        }
      }
      saveEmbeddedImagesToStorage();
    })().catch(() => { });
  }
  saveEmbeddedImagesToStorage();

  // Agregar a la biblioteca SOLO las definiciones de bloques usados que falten
  const incomingDefs = Array.isArray(data.blockDefinitions)
    ? data.blockDefinitions
    : (Array.isArray(data.library) ? data.library : []);
  const usedIds = new Set(
    [...rawPlano, ...rawVista]
      .filter(e => e && e.type === 'blockRef')
      .map(e => e.blockId)
  );
  const existingIds = new Set(state.library.map(b => b.id));
  let addedBlocks = 0;
  incomingDefs.forEach(b => {
    if (b && usedIds.has(b.id) && !existingIds.has(b.id)) {
      state.library.push(b);
      existingIds.add(b.id);
      addedBlocks++;
    }
  });
  if (addedBlocks > 0) saveLibraryToStorage();

  const incomingVistaDefs = Array.isArray(data.vistaBlockDefinitions) ? data.vistaBlockDefinitions : [];
  if (incomingVistaDefs.length > 0) {
    const existingVistaIds = new Set((state.vistaLibrary || []).map(b => b.id));
    let addedVistaBlocks = 0;
    incomingVistaDefs.forEach(b => {
      if (b && usedIds.has(b.id) && !existingVistaIds.has(b.id)) {
        state.vistaLibrary.push(b);
        existingVistaIds.add(b.id);
        addedVistaBlocks++;
      }
    });
    if (addedVistaBlocks > 0) saveVistaLibraryToStorage();
  }

  PLEStorage.disposeHistoryArray(state.planoScene.history);
  PLEStorage.disposeHistoryArray(state.vistaScene.history);
  PLEStorage.disposeHistoryArray(state.history);

  state.planoScene.entities = rawPlano;
  const fittedPlanoCam = computePlanoCameraFit(rawPlano);
  state.planoScene.camX = fittedPlanoCam.camX;
  state.planoScene.camY = fittedPlanoCam.camY;
  state.planoScene.pixelsPerMeter = fittedPlanoCam.pixelsPerMeter;

  state.vistaScene.entities = rawVista;
  try {
    upgradeExistingVistaSymbolsTables(state.vistaScene.entities);
  } catch (err) {
    console.warn('Aviso al actualizar tablas de Vista:', err);
  }
  restoreDetachedBlocksInSceneList(state.planoScene.entities, 'plano', false);
  restoreDetachedBlocksInSceneList(state.vistaScene.entities, 'vista', false);
  state.planoScene.history = [PLEStorage.createHistoryEntry(state.planoScene.entities)];
  state.planoScene.historyIndex = 0;
  state.vistaScene.history = [PLEStorage.createHistoryEntry(state.vistaScene.entities)];
  state.vistaScene.historyIndex = 0;

  if (data.vistaPaperWidth && data.vistaPaperWidth > 0) {
    state.vistaPaperWidth = data.vistaPaperWidth;
    const wInp = document.getElementById('vistaPaperWidthInput');
    if (wInp) wInp.value = state.vistaPaperWidth;
  }
  if (data.vistaPaperHeight && data.vistaPaperHeight > 0) {
    state.vistaPaperHeight = data.vistaPaperHeight;
    const hInp = document.getElementById('vistaPaperHeightInput');
    if (hInp) hInp.value = state.vistaPaperHeight;
  }
  if (data.vistaCajetin && typeof data.vistaCajetin === 'object') {
    state.vistaCajetin = { ...DEFAULT_VISTA_CAJETIN, ...data.vistaCajetin };
    state.vistaCajetinDismissed = !!data.vistaCajetinDismissed;
  } else if (hasVistaCajetinOnSheet(state.vistaScene.entities)) {
    syncVistaCajetinStateFromEntities(state.vistaScene.entities);
    state.vistaCajetin.visible = true;
    state.vistaCajetinDismissed = false;
  } else {
    state.vistaCajetin = { ...DEFAULT_VISTA_CAJETIN };
    state.vistaCajetinDismissed = rawVista.length > 0;
    if (state.vistaCajetinDismissed) state.vistaCajetin.visible = false;
  }
  saveVistaCajetinToStorage();
  syncVistaCajetinInputsFromState();
  state.vistaCameraFitted = false;

  const targetMode = (data.workspaceMode === 'vista' || data.workspaceMode === 'plano')
    ? data.workspaceMode
    : (rawPlano.length === 0 && rawVista.length > 0 ? 'vista' : 'plano');

  state.selectedIds.clear();
  state.lastActiveTableGroupId = null;
  state.lastActiveTableRowY = null;
  state.entities = state.workspaceMode === 'vista' ? state.vistaScene.entities : state.planoScene.entities;

  if (targetMode !== state.workspaceMode) {
    switchWorkspaceMode(targetMode);
  }

  if (state.workspaceMode === 'plano') {
    state.entities = state.planoScene.entities;
    state.camX = state.planoScene.camX;
    state.camY = state.planoScene.camY;
    state.pixelsPerMeter = state.planoScene.pixelsPerMeter;
    updateGridSelectOptionsForMode('plano');
  } else {
    state.entities = state.vistaScene.entities;
    fitVistaPaperInView(false);
    updateGridSelectOptionsForMode('vista');
  }

  if (data.gridSize) {
    state.gridSize = data.gridSize;
    const sel = document.getElementById('gridSizeSelect');
    if (sel && [...sel.options].some(o => Math.abs(parseFloat(o.value) - data.gridSize) < 1e-6)) {
      sel.value = String(data.gridSize);
    }
  }

  state.history = state.workspaceMode === 'vista' ? state.vistaScene.history : state.planoScene.history;
  state.historyIndex = 0;
  if (typeof restoreCableCalcBoardData === 'function') {
    const incomingCableCalc = (data.metadata && data.metadata.cableCalc) || data.cableCalc || null;
    restoreCableCalcBoardData(incomingCableCalc, { persist: true });
  }
  if (typeof syncAllLinkedTextEntities === 'function') syncAllLinkedTextEntities();
  setTool('select');
  PLEStorage.scheduleSessionPersist();

  const hasDiskHandle = !!(extraOpts && extraOpts.fileHandle);
  state.fileHandle = hasDiskHandle ? extraOpts.fileHandle : null;
  state.pendingFileHandle = null;
  setCurrentDocument(resolvedName, projectId || null, getProjectDirtySnapshot(), hasDiskHandle);

  const driveNameInp = document.getElementById('inputDriveFileName');
  if (driveNameInp) driveNameInp.value = resolvedName;
  if (extraOpts && extraOpts.driveFileId) {
    if (typeof gdriveState !== 'undefined') {
      gdriveState.activeFileId = extraOpts.driveFileId;
      gdriveState.activeFileName = extraOpts.driveFileName || `${resolvedName}.ple`;
      gdriveState.lastSyncedAt = new Date().toISOString();
      gdriveState.lastSyncedSnapshot = getProjectDirtySnapshot();
      if (typeof saveGoogleDriveActiveLink === 'function') saveGoogleDriveActiveLink();
    }
  } else if (typeof clearGoogleDriveActiveLink === 'function') {
    clearGoogleDriveActiveLink();
  }
  renderBlocksLibrary();
  updateVistaTableQuickBarUI();
  updateStatusUI();
  updateDocNameUI();
  showToast(`📂 Proyecto "${resolvedName}" abierto${addedBlocks ? ` (${addedBlocks} bloque(s) faltante(s) agregados a la biblioteca)` : ''}`);
  return true;
}

function applyLoadedPlan(text, name, handle, askIfDirty = false, extraOpts = null) {
  let data;
  try {
    const cleanText = String(text || '').replace(/^\uFEFF/, '').trim();
    data = JSON.parse(cleanText);
  } catch (err) {
    alert('Archivo de proyecto (.ple / .json) inválido');
    return false;
  }
  return applyLoadedPlanObject(data, name, handle, askIfDirty, extraOpts);
}

async function renderSavedProjectsList() {
  const container = document.getElementById('savedProjectsList');
  if (!container) return;
  if (PLEStorage.isIdbAvailable) {
    await PLEStorage.refreshProjectsIndexFromIDB();
  }
  const list = getSavedProjectsIndex();
  container.innerHTML = '';

  if (list.length === 0) {
    const empty = document.createElement('div');
    empty.style.cssText = 'padding:18px 12px; text-align:center; color:var(--text-muted); font-size:12px; line-height:1.5;';
    empty.innerHTML = 'Todavía no tienes proyectos guardados en la lista.<br/>Usa <b>Ctrl+S</b> para guardar el proyecto actual o carga un <b>.ple</b> desde tu PC.';
    container.appendChild(empty);
    return;
  }

  list.forEach(item => {
    const isCurrent = item.id === state.activeProjectId && !state.fileHandle;
    const row = document.createElement('div');
    row.style.cssText = `display:flex; align-items:center; justify-content:space-between; gap:8px; padding:8px 10px; border-radius:6px; border:1px solid ${isCurrent ? 'var(--accent)' : 'var(--border)'}; background:${isCurrent ? 'rgba(56,189,248,0.10)' : 'var(--bg-panel)'};`;

    const info = document.createElement('div');
    info.style.cssText = 'min-width:0; flex:1;';
    const revInfo = item.revision ? ` • Rev. ${item.revision}` : '';
    const imgInfo = item.imagesCount ? ` • <span style="display:inline-flex; align-items:center; gap:2px; vertical-align:middle;">${msIcon('image', 'ms-sm')} ${item.imagesCount}</span>` : '';
    info.innerHTML = `
      <div style="display:flex; align-items:center; gap:5px; font-size:13px; font-weight:600; color:var(--text); white-space:nowrap; overflow:hidden; text-overflow:ellipsis;">
        ${msIcon('description', 'ms-sm')} <span style="overflow:hidden; text-overflow:ellipsis;">${escapeHtml(item.name)}<span style="font-size:11px; color:#94a3b8; font-weight:400;">.ple</span></span>
        ${isCurrent ? '<span style="margin-left:4px; font-size:10px; padding:1px 6px; border-radius:10px; background:var(--accent); color:#0b1220; font-weight:700;">Activo</span>' : ''}
      </div>
      <div style="font-size:11px; color:var(--text-muted); margin-top:2px;">
        ${formatProjectDate(item.updatedAt)}${revInfo} • Plano: ${item.planoCount || 0} • Vista: ${item.vistaCount || 0}${imgInfo}
      </div>
    `;

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex; align-items:center; gap:5px; flex-shrink:0;';

    const btnOpen = document.createElement('button');
    btnOpen.type = 'button';
    btnOpen.className = 'btn-accent';
    btnOpen.style.padding = '4px 9px';
    btnOpen.innerHTML = `${msIcon('folder_open', 'ms-sm')} Abrir`;
    btnOpen.title = `Abrir "${item.name}.ple"`;
    btnOpen.addEventListener('click', async () => {
      if (PLEStorage.isIdbAvailable) {
        const loaded = await PLEStorage.readProjectStreamFromIndexedDB(item.id);
        if (!loaded || !loaded.parsed || !loaded.parsed.ok) {
          alert(`No se encontraron los datos de "${item.name}".`);
          return;
        }
        const ok = applyLoadedPlanObject(loaded.parsed.data, item.name, item.id, true);
        if (ok) {
          await PLEStorage.persistActiveFileHandle(null);
          document.getElementById('modalOpenProject').classList.remove('open');
        }
        return;
      }
      const data = readLocalProjectData(item.id);
      if (!data) {
        alert(`No se encontraron los datos de "${item.name}".`);
        return;
      }
      const ok = applyLoadedPlanObject(data, item.name, item.id, true);
      if (ok) {
        document.getElementById('modalOpenProject').classList.remove('open');
      }
    });

    const btnExport = document.createElement('button');
    btnExport.type = 'button';
    btnExport.style.padding = '4px 8px';
    btnExport.innerHTML = `${msIcon('download', 'ms-sm')} .PLE`;
    btnExport.title = `Descargar copia "${item.name}.ple"`;
    btnExport.addEventListener('click', async () => {
      if (PLEStorage.isIdbAvailable) {
        const raw = await PLEStorage.getRawPleBlobFromIndexedDB(item.id);
        if (raw && raw.blob) {
          await downloadProjectPLEFile(item.name, null, raw.blob);
          return;
        }
      }
      const data = readLocalProjectData(item.id);
      if (data) await downloadProjectPLEFile(item.name, data);
    });

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-danger';
    btnDel.style.padding = '4px 7px';
    btnDel.innerHTML = msIcon('delete', 'ms-sm');
    btnDel.title = `Eliminar "${item.name}" de la lista`;
    btnDel.addEventListener('click', async () => {
      if (confirm(`¿Eliminar el proyecto "${item.name}" de tu lista guardada?`)) {
        await deleteLocalProject(item.id);
        await renderSavedProjectsList();
        updateDocNameUI();
        showToast(`🗑️ Proyecto "${item.name}" eliminado`);
      }
    });

    actions.appendChild(btnOpen);
    actions.appendChild(btnExport);
    actions.appendChild(btnDel);
    row.appendChild(info);
    row.appendChild(actions);
    container.appendChild(row);
  });
}

function openProjectJSON() {
  const modal = document.getElementById('modalOpenProject');
  if (!modal) {
    const inp = document.getElementById('fileInputProject');
    if (inp) inp.click();
    return;
  }
  renderSavedProjectsList().catch(() => { });
  modal.classList.add('open');
}

async function openPleFromDiskHandle(handle, askIfDirty = true) {
  if (!handle) return false;
  try {
    const file = await handle.getFile();
    const res = await PLEStorage.readPleFromFile(file);
    if (!res || !res.ok || !res.data) {
      alert('Archivo de proyecto (.ple / .json) inválido');
      return false;
    }
    const ok = applyLoadedPlanObject(res.data, file.name || handle.name, null, askIfDirty, { fileHandle: handle });
    if (ok) {
      await PLEStorage.persistActiveFileHandle(handle);
      const modal = document.getElementById('modalOpenProject');
      if (modal) modal.classList.remove('open');
    }
    return ok;
  } catch (err) {
    alert('No se pudo leer el archivo .ple seleccionado');
    return false;
  }
}

async function openImportedPlanFromFileStreaming(file) {
  if (!file) return false;
  const cleanName = cleanProjectDisplayName(file.name);
  const res = await PLEStorage.readPleFromFile(file);
  if (!res || !res.ok || !res.data) {
    alert('Archivo de proyecto (.ple / .json) inválido');
    return false;
  }
  const ok = applyLoadedPlanObject(res.data, cleanName, null, true);
  if (ok) {
    await PLEStorage.persistActiveFileHandle(null);
    const modal = document.getElementById('modalOpenProject');
    if (modal) modal.classList.remove('open');
  }
  return ok;
}

function openImportedPlanAndRegisterLocally(text, rawFileName) {
  const cleanName = cleanProjectDisplayName(rawFileName);
  const ok = applyLoadedPlan(text, cleanName, null, true);
  if (ok) {
    const modal = document.getElementById('modalOpenProject');
    if (modal) modal.classList.remove('open');
  }
}

function loadProjectJSON(e) {
  const file = e.target.files && e.target.files[0];
  e.target.value = '';
  if (!file) return;
  openImportedPlanFromFileStreaming(file).catch(() => alert('Error al leer el archivo .ple'));
}

async function handleDroppedFile(file) {
  if (!file) return;
  const lowerName = (file.name || '').toLowerCase();
  if (lowerName.endsWith('.dwg')) {
    await readDWGFileIntoImportModal(file);
    return;
  }
  if (lowerName.endsWith('.dxf')) {
    readDXFFileIntoImportModal(file);
    return;
  }
  if (lowerName.endsWith('.ple')) {
    await openImportedPlanFromFileStreaming(file);
    return;
  }
  if (lowerName.endsWith('.json')) {
    const res = await PLEStorage.readPleFromFile(file);
    if (res && res.ok && res.data) {
      const parsed = res.data;
      const isBlocksBundle = Array.isArray(parsed) ||
        (parsed && typeof parsed === 'object' && (parsed.format === 'ELECCON_BLOCKS' || Array.isArray(parsed.planoBlocks) || Array.isArray(parsed.vistaBlocks)));
      if (isBlocksBundle) {
        importBlocksPayload(parsed);
        return;
      }
      applyLoadedPlanObject(parsed, cleanProjectDisplayName(file.name), null, true);
    } else {
      alert('Archivo .json inválido');
    }
  }
}

function newProject() {
  if (!confirmDiscardChanges('crear un proyecto nuevo')) return;
  state._userMutatedBeforeHydrate = true;
  PLEStorage.disposeHistoryArray(state.planoScene.history);
  PLEStorage.disposeHistoryArray(state.vistaScene.history);
  PLEStorage.disposeHistoryArray(state.history);
  if (state.embeddedImages && typeof state.embeddedImages === 'object') {
    for (const oldAsset of Object.values(state.embeddedImages)) {
      PLEStorage.releaseImageAssetMemory(oldAsset, true);
    }
  }
  state.entities = [];
  state.planoScene.entities = [];
  state.planoScene.history = [PLEStorage.createHistoryEntry([])];
  state.planoScene.historyIndex = 0;
  state.vistaScene.entities = [];
  state.vistaScene.history = [PLEStorage.createHistoryEntry([])];
  state.vistaScene.historyIndex = 0;
  state.embeddedImages = {};
  imageElementCache.clear();
  state.projectMeta = createDefaultProjectMeta();
  resetProjectLayersToDefault({ persist: true, refreshUI: true });
  if (typeof restoreCableCalcBoardData === 'function') {
    restoreCableCalcBoardData(null, { persist: true });
  }
  saveEmbeddedImagesToStorage();
  saveProjectMetaToStorage();
  state.selectedIds.clear();
  state.lastActiveTableGroupId = null;
  state.lastActiveTableRowY = null;
  state.vistaCajetin = { ...DEFAULT_VISTA_CAJETIN };
  state.vistaCajetinDismissed = false;
  saveVistaCajetinToStorage();
  syncVistaCajetinInputsFromState();
  if (state.workspaceMode === 'vista' && state.vistaCajetin.visible) {
    upsertVistaCajetinOnSheet({ pushToHistory: false, selectGroup: false });
  }
  state.history = state.workspaceMode === 'vista' ? state.vistaScene.history : state.planoScene.history;
  state.historyIndex = 0;
  state.pendingFileHandle = null;
  if (typeof syncAllLinkedTextEntities === 'function') syncAllLinkedTextEntities();
  setTool('select');
  PLEStorage.scheduleSessionPersist();
  PLEStorage.persistActiveFileHandle(null).catch(() => { });
  updateVistaTableQuickBarUI();
  updateVistaCajetinUIState();
  setCurrentDocument(DEFAULT_DOC_NAME, null, getProjectDirtySnapshot(), false);
  if (typeof clearGoogleDriveActiveLink === 'function') clearGoogleDriveActiveLink();
  showToast('📄 Nuevo proyecto creado (Ctrl+S para guardarlo)');
}

function buildExportBlocksPayload() {
  syncBlockNumbers(state.library, 'plano');
  syncBlockNumbers(state.vistaLibrary, 'vista');
  return {
    format: 'ELECCON_BLOCKS',
    version: 2,
    software: PLE_SOFTWARE_NAME,
    exportedAt: new Date().toISOString(),
    planoBlocks: state.library.map((b, idx) => ({ ...b, scope: 'plano', block_num: idx + 1 })),
    vistaBlocks: state.vistaLibrary.map((b, idx) => ({ ...b, scope: 'vista', block_num: idx + 1 }))
  };
}

function mergeImportedBlocksIntoList(targetList, incomingList, scope) {
  if (!Array.isArray(incomingList) || incomingList.length === 0) {
    return { list: syncBlockNumbers(targetList, scope), added: 0, reordered: 0 };
  }
  const sortedIncoming = sortBlocksByBlockNum(incomingList.filter(b => b && b.id));
  const existingById = new Map();
  targetList.forEach(b => {
    if (b && b.id) existingById.set(b.id, b);
  });

  const merged = targetList.map(b => ({ ...b, scope }));
  const mergedById = new Map(merged.map(b => [b.id, b]));
  let added = 0;
  let reordered = 0;

  // Mantener bloques previos sin colisionar con el rango block_num importado si son distintos
  const maxImportedNum = sortedIncoming.reduce((acc, b, idx) => {
    const n = Number.isFinite(Number(b.block_num)) ? Number(b.block_num) : (idx + 1);
    return Math.max(acc, n);
  }, sortedIncoming.length);

  merged.forEach((b, idx) => {
    if (!sortedIncoming.some(inc => inc.id === b.id)) {
      b.block_num = maxImportedNum + idx + 1;
    }
  });

  sortedIncoming.forEach((inc, idx) => {
    const num = Number.isFinite(Number(inc.block_num)) ? Number(inc.block_num) : (idx + 1);
    if (mergedById.has(inc.id)) {
      mergedById.get(inc.id).block_num = num;
      reordered++;
    } else {
      const cloned = { ...inc, scope, block_num: num };
      merged.push(cloned);
      mergedById.set(cloned.id, cloned);
      added++;
    }
  });

  const finalList = syncBlockNumbers(sortBlocksByBlockNum(merged), scope);
  return { list: finalList, added, reordered };
}

function importBlocksPayload(imported) {
  let incomingPlano = [];
  let incomingVista = [];

  if (Array.isArray(imported)) {
    imported.forEach((b, idx) => {
      if (!b || !b.id) return;
      const item = { ...b };
      if (item.block_num === undefined || item.block_num === null) item.block_num = idx + 1;
      if (item.scope === 'vista') incomingVista.push(item);
      else incomingPlano.push(item);
    });
  } else if (imported && typeof imported === 'object' && (Array.isArray(imported.planoBlocks) || Array.isArray(imported.vistaBlocks))) {
    incomingPlano = Array.isArray(imported.planoBlocks) ? imported.planoBlocks : [];
    incomingVista = Array.isArray(imported.vistaBlocks) ? imported.vistaBlocks : [];
  } else {
    return false;
  }

  const resPlano = mergeImportedBlocksIntoList(state.library, incomingPlano, 'plano');
  const resVista = mergeImportedBlocksIntoList(state.vistaLibrary, incomingVista, 'vista');
  state.library = resPlano.list;
  state.vistaLibrary = resVista.list;
  saveLibraryToStorage();
  saveVistaLibraryToStorage();
  const restored = restoreDetachedBlocksInAllScenes({ pushActiveHistory: true });
  renderBlocksLibrary();
  const totalAdded = resPlano.added + resVista.added;
  const restoredNote = restored.totalRestored > 0
    ? ` · 🔁 ${restored.totalRestored} bloque(s) reensamblado(s) en el dibujo`
    : '';
  showToast(`📥 Bloques importados (Plano: ${incomingPlano.length}, Vista: ${incomingVista.length} · ${totalAdded} nuevos, orden conservado${restoredNote})`);
  return true;
}

function buildExportBlocksFilename(now = new Date()) {
  const d = (now instanceof Date && !isNaN(now.getTime())) ? now : new Date();
  const pad = n => String(n).padStart(2, '0');
  const day = pad(d.getDate());
  const month = pad(d.getMonth() + 1);
  const year = d.getFullYear();
  const hour = pad(d.getHours());
  const min = pad(d.getMinutes());
  return `Biblioteca_Bloques_ELECCON_CAD_${day}-${month}-${year}_${hour}-${min}.json`;
}

function clearAllBlocksWithConfirm() {
  const planoCount = Array.isArray(state.library) ? state.library.length : 0;
  const vistaCount = Array.isArray(state.vistaLibrary) ? state.vistaLibrary.length : 0;
  if (planoCount === 0 && vistaCount === 0) {
    showToast('ℹ️ No hay bloques guardados en Plano ni en Vista para limpiar');
    return false;
  }
  const ok = confirm(
    `¿Seguro que deseas limpiar todos los bloques guardados?\n\n` +
    `Se eliminarán ${planoCount} bloque(s) de Plano y ${vistaCount} bloque(s) de Vista.\n` +
    `Los trazos ya colocados permanecerán visibles en el dibujo y volverán a ser bloques si luego restauras la biblioteca.`
  );
  if (!ok) return false;
  const detached = detachBlockRefsInAllScenes(null);
  state.library = [];
  state.vistaLibrary = [];
  saveLibraryToStorage();
  saveVistaLibraryToStorage();
  if (state.activeTool === 'placeBlock') {
    state.placingBlockId = null;
    setTool('select');
  }
  renderBlocksLibrary();
  showToast(detached.totalDetached > 0
    ? `🧹 Bloques limpiados (Plano: ${planoCount}, Vista: ${vistaCount}). ${detached.totalDetached} dibujo(s) conservados como trazos`
    : `🧹 Todos los bloques limpiados (Plano: ${planoCount}, Vista: ${vistaCount})`);
  return true;
}

function exportBlocksJSON() {
  const payload = buildExportBlocksPayload();
  const filename = buildExportBlocksFilename();
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
  showToast(`📤 Bloques exportados (Plano: ${payload.planoBlocks.length}, Vista: ${payload.vistaBlocks.length})`);
}

function importBlocksJSON(e) {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = ev => {
    try {
      const imported = JSON.parse(ev.target.result);
      if (!importBlocksPayload(imported)) {
        alert('Archivo de bloques inválido');
      }
    } catch (err) {
      alert('Archivo de bloques inválido');
    }
  };
  reader.readAsText(file);
  e.target.value = '';
}

function updateStatusUI() {
  const isVista = state.workspaceMode === 'vista';
  const decimals = isVista ? (state.gridSize < 1 ? 1 : 0) : (state.gridSize < 0.01 ? 3 : 2);
  const unit = getActiveUnitSuffix();
  document.getElementById('statusX').textContent = state.snappedWorld.x.toFixed(decimals);
  document.getElementById('statusY').textContent = state.snappedWorld.y.toFixed(decimals);
  document.getElementById('statusTotal').textContent = state.entities.length;
  document.getElementById('statusSelected').textContent = state.selectedIds.size;
  if (typeof syncLayerSelectionBadges === 'function') syncLayerSelectionBadges();
  const baseZoomRef = isVista ? 1.0 : 70;
  document.getElementById('statusZoom').textContent = `${Math.round((state.pixelsPerMeter / baseZoomRef) * 100)}%`;

  const segSpan = document.getElementById('statusSegment');
  if (state.activeTool === 'vistaPaste') {
    const ratioStr = formatVistaScaleRatioN(getVistaPasteScale(), getVistaPasteSourceMode());
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `1:${ratioStr}`;
    document.getElementById('statusAngle').textContent = 'Escala Vista';
  } else if (isVistaPresetTableTool(state.activeTool)) {
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `Tamaño ${formatVistaTableDisplaySize(getVistaTableDisplaySize())}`;
    document.getElementById('statusAngle').textContent = 'Tabla';
  } else if (state.activeTool === 'vistaImageFrame') {
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `${Math.round(state.vistaImageFrameDefaultW || 120)}×${Math.round(state.vistaImageFrameDefaultH || 80)} mm`;
    document.getElementById('statusAngle').textContent = 'Imagen';
  } else if (state.activeTool === 'wiring') {
    segSpan.style.display = 'inline';
    const actOrd = getActiveWiringCornerOrder();
    const cOrd = getWiringCornerOrderLabel(actOrd, true);
    const vueltas = Math.max(0, state.drawPoints.length - 1);
    const vTxt = vueltas > 0 ? ` | ${vueltas} vuelta${vueltas > 1 ? 's' : ''}` : '';
    document.getElementById('statusLen').textContent = `${state.wiringTickCount === 3 ? 3 : 2} líneas | R=${getWiringCornerRadius().toFixed(2)} m${vTxt}`;
    document.getElementById('statusAngle').textContent = actOrd === 'direct' ? 'Directo' : `Catetos ${cOrd}`;
  } else if (state.activeTool === 'wiringBoard') {
    segSpan.style.display = 'inline';
    const actOrd = getWiringCornerOrder();
    const cOrd = getWiringCornerOrderLabel(actOrd, true);
    document.getElementById('statusLen').textContent = `${state.wiringBoardTickCount === 3 ? 3 : 2} líneas | R=${getWiringCornerRadius().toFixed(2)} m`;
    document.getElementById('statusAngle').textContent = `Ref. TA ${cOrd}`;
  } else if (state.activeTool === 'scale' && state.scaleBasePoint) {
    const factor = computeInteractiveScaleFactor(state.scaleBasePoint, getInteractiveScaleTargetWorld());
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `×${factor.toFixed(2)}`;
    document.getElementById('statusAngle').textContent = 'Escala';
  } else if (state.activeTool === 'cota' && state.drawPoints.length === 2) {
    const previewCota = buildCotaEntities(state.drawPoints[0], state.drawPoints[1], state.snappedWorld, state.activeLayer, null);
    if (previewCota) {
      segSpan.style.display = 'inline';
      document.getElementById('statusLen').textContent = previewCota.label;
      document.getElementById('statusAngle').textContent = previewCota.isHorizontal ? 'Cota H' : 'Cota V';
    } else {
      segSpan.style.display = 'none';
    }
  } else if (state.gripMoveBase && state.gripMoveBase.stretchArrowId) {
    const dx = state.snappedWorld.x - state.gripMoveBase.x;
    const dy = state.snappedWorld.y - state.gripMoveBase.y;
    const len = Math.hypot(dx, dy);
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `${len.toFixed(decimals)} ${unit}`;
    document.getElementById('statusAngle').textContent = `${ang.toFixed(1)}°`;
  } else if (state.activeTool === 'ellipse' && state.drawPoints.length === 2) {
    const rx = Math.hypot(state.drawPoints[1].x - state.drawPoints[0].x, state.drawPoints[1].y - state.drawPoints[0].y);
    const ry = computeEllipseSecondRadius(state.drawPoints[0], state.drawPoints[1], state.snappedWorld);
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `Rx=${rx.toFixed(decimals)} · Ry=${ry.toFixed(decimals)} ${unit}`;
    document.getElementById('statusAngle').textContent = 'Elipse';
  } else if (state.activeTool === 'arc' && state.drawPoints.length === 2) {
    const ag = computeArcFromThreePoints(
      state.drawPoints[0].x, state.drawPoints[0].y,
      state.drawPoints[1].x, state.drawPoints[1].y,
      state.snappedWorld.x, state.snappedWorld.y
    );
    segSpan.style.display = 'inline';
    if (ag && !ag.isCollinear) {
      document.getElementById('statusLen').textContent = `R=${ag.r.toFixed(decimals)} ${unit}`;
    } else {
      document.getElementById('statusLen').textContent = `${Math.hypot(state.snappedWorld.x - state.drawPoints[0].x, state.snappedWorld.y - state.drawPoints[0].y).toFixed(decimals)} ${unit}`;
    }
    document.getElementById('statusAngle').textContent = 'Arco (3 pts)';
  } else if (state.drawPoints.length > 0) {
    const last = state.drawPoints[state.drawPoints.length - 1];
    const dx = state.snappedWorld.x - last.x;
    const dy = state.snappedWorld.y - last.y;
    const len = Math.hypot(dx, dy);
    let ang = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (ang < 0) ang += 360;
    segSpan.style.display = 'inline';
    document.getElementById('statusLen').textContent = `${len.toFixed(decimals)} ${unit}`;
    document.getElementById('statusAngle').textContent = `${ang.toFixed(1)}°`;
  } else {
    segSpan.style.display = 'none';
  }
}

const TOAST_EMOJI_TO_MS = {
  '⚠️': 'warning', '⚠': 'warning',
  '✅': 'check_circle',
  '💾': 'save',
  '📂': 'folder_open',
  '📄': 'description',
  '⬇️': 'download', '⬇': 'download',
  '📥': 'upload_file',
  '📤': 'upload',
  '🗑️': 'delete', '🗑': 'delete',
  '🧹': 'cleaning_services',
  '➕': 'add',
  '➖': 'remove',
  '🖼️': 'image', '🖼': 'image',
  '▭': 'border_outer',
  '🖨️': 'print', '🖨': 'print',
  '📐': 'architecture',
  '🗺️': 'view_quilt', '🗺': 'view_quilt',
  '📏': 'straighten',
  '📋': 'content_paste',
  '⚡': 'bolt',
  '🔌': 'cable',
  '🔣': 'category',
  '📝': 'edit_note',
  '🏷️': 'branding_watermark', '🏷': 'branding_watermark',
  '📅': 'today',
  '🔤': 'text_fields',
  '☀️': 'light_mode', '☀': 'light_mode',
  '🌙': 'dark_mode',
  '✏️': 'polyline', '✏': 'polyline',
  '⭕': 'radio_button_unchecked',
  '🪣': 'format_color_fill',
  '✥': 'open_with',
  '⤢': 'open_in_full',
  '↔️': 'flip', '↔': 'flip',
  '📍': 'location_on',
  '💥': 'all_out',
  '📦': 'deployed_code',
  '☁️': 'cloud', '☁': 'cloud',
  '👁️': 'light_mode', '👁': 'light_mode',
  '🙈': 'dark_mode',
  '🔒': 'settings',
  '🔓': 'check_circle',
  '🚫': 'warning',
  '☑️': 'select_all', '☑': 'select_all',
  'ℹ️': 'description', 'ℹ': 'description',
  '🎨': 'format_color_fill'
};

let toastTimer = null;
function showToast(msg, explicitIcon = null) {
  const t = document.getElementById('toast');
  if (!t) return;
  const raw = String(msg || '');
  let iconName = explicitIcon || null;
  let cleanMsg = raw;
  if (!iconName) {
    for (const [emo, msName] of Object.entries(TOAST_EMOJI_TO_MS)) {
      if (raw.startsWith(emo)) {
        iconName = msName;
        cleanMsg = raw.slice(emo.length).trimStart();
        break;
      }
    }
  }
  if (iconName) {
    const iconHtml = String(iconName).trim().startsWith('<') ? iconName : msIcon(iconName);
    t.innerHTML = `${iconHtml} <span>${escapeHtml(cleanMsg)}</span>`;
  } else {
    t.textContent = cleanMsg;
  }
  t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 3200);
}

// =========================================================================
// 12. INTEGRACIÓN GOOGLE DRIVE (ALMACENAMIENTO Y SINCRONIZACIÓN .PLE EN LA NUBE)
// =========================================================================
// Alcance completo 'drive' para leer carpetas ELECCON CAD y archivos .ple ya existentes en tu Google Drive
const GDRIVE_SCOPE = 'https://www.googleapis.com/auth/drive';
const GDRIVE_API_BASE = 'https://www.googleapis.com/drive/v3';
const GDRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3';

const gdriveState = {
  clientId: '',
  folderName: 'ELECCON CAD',
  autoSync: true,
  accessToken: null,
  tokenExpiresAt: 0,
  userEmail: '',
  userName: '',
  folderId: null,
  activeFileId: null,
  activeFileName: '',
  lastSyncedSnapshot: null,
  lastSyncedAt: null,
  files: [],
  busy: false,
  tokenClient: null
};

function loadGoogleDriveConfig() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY_GDRIVE_CONFIG);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (typeof parsed.clientId === 'string') gdriveState.clientId = parsed.clientId.trim();
      if (typeof parsed.folderName === 'string' && parsed.folderName.trim()) {
        gdriveState.folderName = parsed.folderName.trim();
      }
      if (typeof parsed.autoSync === 'boolean') gdriveState.autoSync = parsed.autoSync;
    }
  } catch (e) { }
  try {
    const rawLink = localStorage.getItem(STORAGE_KEY_GDRIVE_LINK);
    if (rawLink) {
      const link = JSON.parse(rawLink);
      const linkDocBase = link && link.docName
        ? cleanProjectDisplayName(link.docName)
        : (link && link.fileName ? cleanProjectDisplayName(link.fileName) : '');
      const curDocBase = (state.docName && state.docName !== DEFAULT_DOC_NAME)
        ? cleanProjectDisplayName(state.docName)
        : '';
      // Solo restaurar el vínculo de Drive si coincide exactamente con el proyecto actual y no hay un proyecto local diferente activo
      if (link && link.fileId && !state.activeProjectId && linkDocBase && curDocBase && linkDocBase === curDocBase) {
        gdriveState.activeFileId = link.fileId;
        gdriveState.activeFileName = link.fileName || `${curDocBase}.ple`;
        gdriveState.folderId = link.folderId || null;
        gdriveState.lastSyncedAt = link.syncedAt || null;
      } else {
        gdriveState.activeFileId = null;
        gdriveState.activeFileName = '';
        gdriveState.lastSyncedAt = null;
      }
    }
  } catch (e) { }
}

function saveGoogleDriveConfig() {
  try {
    localStorage.setItem(STORAGE_KEY_GDRIVE_CONFIG, JSON.stringify({
      clientId: gdriveState.clientId,
      folderName: gdriveState.folderName,
      autoSync: gdriveState.autoSync
    }));
  } catch (e) { }
}

function saveGoogleDriveActiveLink() {
  try {
    if (gdriveState.activeFileId) {
      localStorage.setItem(STORAGE_KEY_GDRIVE_LINK, JSON.stringify({
        fileId: gdriveState.activeFileId,
        fileName: gdriveState.activeFileName,
        docName: state.docName || cleanProjectDisplayName(gdriveState.activeFileName),
        folderId: gdriveState.folderId,
        syncedAt: gdriveState.lastSyncedAt
      }));
    } else {
      localStorage.removeItem(STORAGE_KEY_GDRIVE_LINK);
    }
  } catch (e) { }
}

function clearGoogleDriveActiveLink() {
  gdriveState.activeFileId = null;
  gdriveState.activeFileName = '';
  gdriveState.lastSyncedSnapshot = null;
  gdriveState.lastSyncedAt = null;
  saveGoogleDriveActiveLink();
  updateGoogleDriveUI();
}

function isGoogleDriveConnected() {
  return !!(gdriveState.accessToken && (!gdriveState.tokenExpiresAt || Date.now() < gdriveState.tokenExpiresAt));
}

function escapeDriveQueryLiteral(str) {
  return String(str || '').replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

function formatDriveFileSize(bytes) {
  const n = Number(bytes);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDriveDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString('es-CR', { dateStyle: 'short', timeStyle: 'short' });
  } catch (e) {
    return '';
  }
}

function buildDriveMultipartBody(metadataObj, contentTextOrBlob, contentMime = 'application/json; charset=UTF-8') {
  const boundary = 'eleccon_cad_ple_boundary_' + Math.random().toString(36).slice(2);
  const partHeader =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadataObj)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${contentMime}\r\n\r\n`;
  const partFooter = `\r\n--${boundary}--`;
  const body = new Blob([partHeader, contentTextOrBlob, partFooter], { type: `multipart/related; boundary=${boundary}` });
  return { boundary, body };
}

async function gdriveFetch(url, options = {}) {
  if (!isGoogleDriveConnected()) {
    throw new Error('Google Drive no está conectado.');
  }
  const headers = {
    Authorization: `Bearer ${gdriveState.accessToken}`,
    ...(options.headers || {})
  };
  const resp = await fetch(url, { ...options, headers });
  if (resp.status === 401) {
    gdriveState.accessToken = null;
    gdriveState.tokenExpiresAt = 0;
    updateGoogleDriveUI();
    throw new Error('La sesión de Google Drive expiró. Conéctate nuevamente.');
  }
  if (!resp.ok) {
    let errDetail = `HTTP ${resp.status}`;
    try {
      const errJson = await resp.json();
      if (errJson && errJson.error && errJson.error.message) {
        errDetail = errJson.error.message;
      }
    } catch (e) { }
    throw new Error(`Google Drive API: ${errDetail}`);
  }
  return resp;
}

function loadGoogleIdentityScript() {
  return new Promise((resolve, reject) => {
    if (window.google && window.google.accounts && window.google.accounts.oauth2) {
      return resolve(window.google);
    }
    const existing = document.getElementById('gsi-client-script');
    if (existing) {
      existing.addEventListener('load', () => resolve(window.google), { once: true });
      existing.addEventListener('error', () => reject(new Error('No se pudo cargar Google Identity Services (verifica tu conexión a internet).')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.id = 'gsi-client-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      if (window.google && window.google.accounts && window.google.accounts.oauth2) {
        resolve(window.google);
      } else {
        reject(new Error('Google Identity Services cargó sin módulo OAuth2.'));
      }
    };
    script.onerror = () => reject(new Error('No se pudo cargar Google Identity Services (verifica tu conexión a internet).'));
    document.head.appendChild(script);
  });
}

async function hydrateGoogleDriveSession() {
  const resp = await gdriveFetch(`${GDRIVE_API_BASE}/about?fields=user(displayName,emailAddress)`);
  const data = await resp.json();
  const user = (data && data.user) || {};
  gdriveState.userName = user.displayName || '';
  gdriveState.userEmail = user.emailAddress || '';
  await ensureGoogleDriveFolder(gdriveState.folderName);
  await listGoogleDriveProjects();
  updateGoogleDriveUI();
}

async function ensureGoogleDriveFolder(folderName = gdriveState.folderName) {
  const targetName = (folderName || 'ELECCON CAD').trim() || 'ELECCON CAD';
  gdriveState.folderName = targetName;
  const q = `mimeType='application/vnd.google-apps.folder' and name='${escapeDriveQueryLiteral(targetName)}' and trashed=false`;
  const searchUrl = `${GDRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&orderBy=createdTime asc&fields=files(id,name,createdTime)&spaces=drive&includeItemsFromAllDrives=true&supportsAllDrives=true&pageSize=25`;
  const resp = await gdriveFetch(searchUrl);
  const data = await resp.json();
  const candidates = (data && Array.isArray(data.files)) ? data.files : [];
  if (candidates.length === 1) {
    gdriveState.folderId = candidates[0].id;
    return gdriveState.folderId;
  }
  if (candidates.length > 1) {
    // Si existen múltiples carpetas con el mismo nombre (ej. una creada por el usuario y otra previa de drive.file),
    // priorizar la carpeta real que ya contiene archivos .ple (desempatando por la más antigua).
    let bestFolder = candidates[0];
    let bestCount = -1;
    for (const cand of candidates) {
      try {
        const fq = `'${escapeDriveQueryLiteral(cand.id)}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`;
        const fUrl = `${GDRIVE_API_BASE}/files?q=${encodeURIComponent(fq)}&fields=files(id,name)&includeItemsFromAllDrives=true&supportsAllDrives=true&pageSize=100`;
        const fResp = await gdriveFetch(fUrl);
        const fData = await fResp.json();
        const pleCount = (Array.isArray(fData && fData.files) ? fData.files : [])
          .filter(f => f && /\.(ple|json)$/i.test(f.name || '')).length;
        if (pleCount > bestCount) {
          bestCount = pleCount;
          bestFolder = cand;
        }
      } catch (e) { }
    }
    gdriveState.folderId = bestFolder.id;
    return gdriveState.folderId;
  }
  const createResp = await gdriveFetch(`${GDRIVE_API_BASE}/files?fields=id,name`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: targetName,
      mimeType: 'application/vnd.google-apps.folder'
    })
  });
  const created = await createResp.json();
  gdriveState.folderId = created.id;
  return gdriveState.folderId;
}

async function listGoogleDriveProjects() {
  if (!isGoogleDriveConnected()) {
    gdriveState.files = [];
    renderGoogleDriveFilesList();
    return [];
  }
  gdriveState.busy = true;
  updateGoogleDriveUI();
  try {
    const folderId = gdriveState.folderId || await ensureGoogleDriveFolder(gdriveState.folderName);
    const q = `'${escapeDriveQueryLiteral(folderId)}' in parents and trashed=false and mimeType!='application/vnd.google-apps.folder'`;
    const url = `${GDRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime,size)&includeItemsFromAllDrives=true&supportsAllDrives=true&pageSize=100`;
    const resp = await gdriveFetch(url);
    const data = await resp.json();
    const rawFiles = Array.isArray(data && data.files) ? data.files : [];
    gdriveState.files = rawFiles.filter(f => f && /\.(ple|json)$/i.test(f.name || ''));
    renderGoogleDriveFilesList();
    return gdriveState.files;
  } finally {
    gdriveState.busy = false;
    updateGoogleDriveUI();
  }
}

async function connectGoogleDrive() {
  const clientInp = document.getElementById('inputDriveClientId');
  const folderInp = document.getElementById('inputDriveFolderName');
  if (clientInp && clientInp.value.trim()) gdriveState.clientId = clientInp.value.trim();
  if (folderInp && folderInp.value.trim()) gdriveState.folderName = folderInp.value.trim();
  saveGoogleDriveConfig();

  if (window.location && window.location.protocol === 'file:') {
    showToast('⚠️ Google OAuth requiere abrir ELECCON CAD en http://localhost o usar un Token manual abajo');
    const cfg = document.getElementById('gdriveConfigBody');
    if (cfg) cfg.style.display = 'flex';
    return false;
  }

  if (!gdriveState.clientId) {
    showToast('⚠️ Ingresa tu Google OAuth 2.0 Client ID en Configuración para conectar Google Drive');
    const cfg = document.getElementById('gdriveConfigBody');
    if (cfg) cfg.style.display = 'flex';
    if (clientInp) clientInp.focus();
    return false;
  }

  gdriveState.busy = true;
  updateGoogleDriveUI();
  try {
    const googleObj = await loadGoogleIdentityScript();
    return await new Promise((resolve, reject) => {
      const tokenClient = googleObj.accounts.oauth2.initTokenClient({
        client_id: gdriveState.clientId,
        scope: GDRIVE_SCOPE,
        callback: async tokenResponse => {
          if (!tokenResponse || tokenResponse.error) {
            gdriveState.busy = false;
            updateGoogleDriveUI();
            const msg = (tokenResponse && tokenResponse.error_description) || (tokenResponse && tokenResponse.error) || 'Autorización cancelada';
            showToast(`⚠️ Google Drive: ${msg}`);
            resolve(false);
            return;
          }
          gdriveState.accessToken = tokenResponse.access_token;
          const ttlSec = Number(tokenResponse.expires_in) || 3500;
          gdriveState.tokenExpiresAt = Date.now() + Math.max(60, ttlSec - 60) * 1000;
          try {
            await hydrateGoogleDriveSession();
            showToast(`☁️ Conectado a Google Drive (${gdriveState.userEmail || 'sesión activa'})`);
            resolve(true);
          } catch (err) {
            gdriveState.accessToken = null;
            gdriveState.tokenExpiresAt = 0;
            showToast(`⚠️ ${err.message}`);
            resolve(false);
          } finally {
            gdriveState.busy = false;
            updateGoogleDriveUI();
          }
        }
      });
      gdriveState.tokenClient = tokenClient;
      tokenClient.requestAccessToken({ prompt: gdriveState.accessToken ? '' : 'consent' });
    });
  } catch (err) {
    gdriveState.busy = false;
    updateGoogleDriveUI();
    showToast(`⚠️ ${err.message}`);
    return false;
  }
}

async function connectGoogleDriveWithManualToken(rawToken) {
  const token = String(rawToken || '').trim();
  if (!token) {
    showToast('⚠️ Pega un token OAuth 2.0 válido primero');
    return false;
  }
  gdriveState.busy = true;
  gdriveState.accessToken = token;
  gdriveState.tokenExpiresAt = Date.now() + 55 * 60 * 1000;
  updateGoogleDriveUI();
  try {
    await hydrateGoogleDriveSession();
    const tokInp = document.getElementById('inputDriveManualToken');
    if (tokInp) tokInp.value = '';
    showToast(`☁️ Conectado a Google Drive (${gdriveState.userEmail || 'token activo'})`);
    return true;
  } catch (err) {
    gdriveState.accessToken = null;
    gdriveState.tokenExpiresAt = 0;
    showToast(`⚠️ Token inválido o expirado: ${err.message}`);
    return false;
  } finally {
    gdriveState.busy = false;
    updateGoogleDriveUI();
  }
}

function disconnectGoogleDrive() {
  const oldToken = gdriveState.accessToken;
  gdriveState.accessToken = null;
  gdriveState.tokenExpiresAt = 0;
  gdriveState.userEmail = '';
  gdriveState.userName = '';
  gdriveState.folderId = null;
  gdriveState.files = [];
  try {
    if (oldToken && window.google && window.google.accounts && window.google.accounts.oauth2) {
      window.google.accounts.oauth2.revoke(oldToken, () => { });
    }
  } catch (e) { }
  renderGoogleDriveFilesList();
  updateGoogleDriveUI();
  showToast('☁️ Sesión de Google Drive desconectada');
}

async function saveCurrentProjectToGoogleDrive({ forceNewCopy = false, silent = false, customName = null, fromModal = false, prebuiltPlanData = null } = {}) {
  if (!isGoogleDriveConnected()) {
    if (!silent) {
      openGoogleDriveModal();
      showToast('⚠️ Conecta tu cuenta de Google Drive para guardar en la nube');
    }
    return { saved: false, notConnected: true };
  }

  const inpName = document.getElementById('inputDriveFileName');
  let rawChosen = '';
  if (customName !== null && String(customName).trim()) {
    rawChosen = String(customName).trim();
  } else if (fromModal && inpName && inpName.value.trim()) {
    rawChosen = inpName.value.trim();
  } else if (gdriveState.activeFileId && !forceNewCopy && gdriveState.activeFileName) {
    rawChosen = gdriveState.activeFileName;
  } else if (state.docName && state.docName !== DEFAULT_DOC_NAME) {
    rawChosen = state.docName;
  } else {
    if (!silent) {
      openGoogleDriveModal();
      showToast('⚠️ Escribe un nombre para guardar este proyecto en Google Drive');
      if (inpName) { inpName.focus(); inpName.select(); }
      return { saved: false, needsName: true };
    }
    rawChosen = DEFAULT_SAVE_FILENAME;
  }
  const cleanBase = cleanProjectDisplayName(rawChosen);
  const fileName = `${cleanBase}.ple`;

  const planData = prebuiltPlanData ? { ...prebuiltPlanData } : buildPlanFileData({ bumpRevision: !silent });
  planData.docName = cleanBase;

  gdriveState.busy = true;
  updateGoogleDriveUI();
  let builtPle = null;
  try {
    builtPle = await PLEStorage.buildPleBlobStreaming(planData, { preferOpfsBacking: true });
    const folderId = gdriveState.folderId || await ensureGoogleDriveFolder(gdriveState.folderName);
    const updatingExisting = !!(gdriveState.activeFileId && !forceNewCopy);
    const metadata = updatingExisting
      ? { name: fileName }
      : { name: fileName, parents: [folderId], mimeType: 'application/json' };

    const { boundary, body } = buildDriveMultipartBody(metadata, builtPle.blob, 'application/json; charset=UTF-8');
    const url = updatingExisting
      ? `${GDRIVE_UPLOAD_BASE}/files/${encodeURIComponent(gdriveState.activeFileId)}?uploadType=multipart&supportsAllDrives=true&fields=id,name,modifiedTime,size`
      : `${GDRIVE_UPLOAD_BASE}/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,modifiedTime,size`;

    const resp = await gdriveFetch(url, {
      method: updatingExisting ? 'PATCH' : 'POST',
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body
    });
    const savedMeta = await resp.json();
    const finalSavedName = savedMeta.name || fileName;
    const finalDocBase = cleanProjectDisplayName(finalSavedName);
    gdriveState.activeFileId = savedMeta.id || gdriveState.activeFileId;
    gdriveState.activeFileName = finalSavedName;
    gdriveState.lastSyncedAt = savedMeta.modifiedTime || new Date().toISOString();
    gdriveState.lastSyncedSnapshot = getProjectDirtySnapshot();
    if (inpName) inpName.value = finalDocBase;

    setCurrentDocument(finalDocBase, state.activeProjectId, getProjectDirtySnapshot(), !!state.fileHandle);
    saveGoogleDriveActiveLink();

    await listGoogleDriveProjects();
    if (!silent) {
      const rev = planData.metadata && planData.metadata.revision ? ` · Rev. ${planData.metadata.revision}` : '';
      showToast(
        updatingExisting
          ? `☁️ Actualizado en Google Drive: "${gdriveState.activeFileName}"${rev}`
          : `☁️ Guardado en Google Drive: "${gdriveState.activeFileName}"${rev}`
      );
    }
    return { saved: true, updated: updatingExisting, file: savedMeta };
  } catch (err) {
    if (!silent) showToast(`⚠️ Error guardando en Google Drive: ${err.message}`);
    return { saved: false, error: err.message };
  } finally {
    if (builtPle) builtPle.cleanup();
    gdriveState.busy = false;
    updateGoogleDriveUI();
  }
}

function triggerGoogleDriveAutoSyncIfEnabled(planData, isSaveAs = false) {
  if (!gdriveState.autoSync || !isGoogleDriveConnected()) return;
  saveCurrentProjectToGoogleDrive({
    forceNewCopy: !!isSaveAs,
    silent: false,
    customName: state.docName,
    fromModal: false,
    prebuiltPlanData: planData
  });
}

async function openProjectFromGoogleDrive(fileId, fileName) {
  if (!isGoogleDriveConnected() || !fileId) return false;
  gdriveState.busy = true;
  updateGoogleDriveUI();
  try {
    const url = `${GDRIVE_API_BASE}/files/${encodeURIComponent(fileId)}?alt=media&supportsAllDrives=true`;
    const resp = await gdriveFetch(url);
    let ok = false;
    if (resp.body && PLEStorage.caps.streams) {
      const parsed = await PLEStorage.readPleFromStream(resp.body);
      if (!parsed || !parsed.ok || !parsed.data) throw new Error('Archivo .ple en Drive inválido');
      ok = applyLoadedPlanObject(parsed.data, fileName, null, true, { driveFileId: fileId, driveFileName: fileName });
    } else {
      const text = await resp.text();
      ok = applyLoadedPlan(text, fileName, null, true, { driveFileId: fileId, driveFileName: fileName });
    }
    if (ok) {
      await PLEStorage.persistActiveFileHandle(null);
      closeGoogleDriveModal();
      showToast(`☁️ Proyecto "${fileName}" abierto desde Google Drive`);
    }
    return ok;
  } catch (err) {
    showToast(`⚠️ Error abriendo desde Google Drive: ${err.message}`);
    return false;
  } finally {
    gdriveState.busy = false;
    updateGoogleDriveUI();
  }
}

async function deleteProjectFromGoogleDrive(fileId, fileName) {
  if (!isGoogleDriveConnected() || !fileId) return false;
  const ok = confirm(`¿Enviar "${fileName}" a la papelera de Google Drive?`);
  if (!ok) return false;
  gdriveState.busy = true;
  updateGoogleDriveUI();
  try {
    const url = `${GDRIVE_API_BASE}/files/${encodeURIComponent(fileId)}`;
    await gdriveFetch(url, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ trashed: true })
    });
    if (gdriveState.activeFileId === fileId) {
      clearGoogleDriveActiveLink();
    }
    await listGoogleDriveProjects();
    showToast(`🗑️ "${fileName}" enviado a la papelera de Google Drive`);
    return true;
  } catch (err) {
    showToast(`⚠️ No se pudo eliminar en Google Drive: ${err.message}`);
    return false;
  } finally {
    gdriveState.busy = false;
    updateGoogleDriveUI();
  }
}

function renderGoogleDriveFilesList() {
  const listEl = document.getElementById('gdriveFilesList');
  if (!listEl) return;
  listEl.innerHTML = '';

  if (!isGoogleDriveConnected()) {
    const empty = document.createElement('div');
    empty.style.cssText = 'padding:16px; text-align:center; color:var(--text-muted); font-size:12px;';
    empty.innerHTML = 'Conecta tu cuenta de Google Drive para ver, abrir o actualizar tus proyectos <b>.ple</b> en la nube.';
    listEl.appendChild(empty);
    return;
  }

  const searchInp = document.getElementById('inputDriveSearch');
  const term = (searchInp ? searchInp.value : '').trim().toLowerCase();
  const filtered = gdriveState.files.filter(f => !term || String(f.name || '').toLowerCase().includes(term));

  if (filtered.length === 0) {
    const empty = document.createElement('div');
    empty.style.cssText = 'padding:16px; text-align:center; color:var(--text-muted); font-size:12px;';
    empty.innerHTML = term
      ? 'No hay proyectos que coincidan con la búsqueda.'
      : `Todavía no hay archivos <b>.ple</b> en la carpeta <b>${escapeHtml(gdriveState.folderName)}</b> de Google Drive.`;
    listEl.appendChild(empty);
    return;
  }

  filtered.forEach(file => {
    const isCurrent = file.id === gdriveState.activeFileId;
    const row = document.createElement('div');
    row.className = 'gdrive-file-row' + (isCurrent ? ' active-cloud' : '');

    const metaParts = [];
    const mod = formatDriveDate(file.modifiedTime);
    const sz = formatDriveFileSize(file.size);
    if (mod) metaParts.push(mod);
    if (sz) metaParts.push(sz);

    const left = document.createElement('div');
    left.style.cssText = 'display:flex; flex-direction:column; gap:2px; min-width:0; flex:1;';
    left.innerHTML = `
      <div style="font-size:12.5px; font-weight:600; color:var(--text); display:flex; align-items:center; gap:6px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">
        ${msIcon('description', 'ms-sm')}
        <span style="overflow:hidden; text-overflow:ellipsis;">${escapeHtml(file.name)}</span>
        ${isCurrent ? '<span class="gdrive-badge ok">Abierto</span>' : ''}
      </div>
      <div style="font-size:11px; color:var(--text-muted);">${escapeHtml(metaParts.join(' · ') || 'Google Drive')}</div>
    `;

    const actions = document.createElement('div');
    actions.style.cssText = 'display:flex; gap:5px; flex-shrink:0;';

    const btnOpen = document.createElement('button');
    btnOpen.type = 'button';
    btnOpen.className = 'btn-accent';
    btnOpen.style.cssText = 'padding:4px 8px; font-size:11px;';
    btnOpen.innerHTML = `${msIcon('folder_open', 'ms-sm')} Abrir`;
    btnOpen.addEventListener('click', () => openProjectFromGoogleDrive(file.id, file.name));

    const btnDel = document.createElement('button');
    btnDel.type = 'button';
    btnDel.className = 'btn-danger';
    btnDel.style.cssText = 'padding:4px 7px; font-size:11px;';
    btnDel.title = 'Enviar a la papelera de Google Drive';
    btnDel.innerHTML = msIcon('delete', 'ms-sm');
    btnDel.addEventListener('click', () => deleteProjectFromGoogleDrive(file.id, file.name));

    actions.appendChild(btnOpen);
    actions.appendChild(btnDel);
    row.appendChild(left);
    row.appendChild(actions);
    listEl.appendChild(row);
  });
}

function updateGoogleDriveUI() {
  const connected = isGoogleDriveConnected();
  const syncedNow = connected && gdriveState.activeFileId && gdriveState.lastSyncedSnapshot === getProjectDirtySnapshot();

  const footerBtn = document.getElementById('btnFooterGoogleDrive');
  const footerIcon = document.getElementById('statusCloudDriveIcon');
  const footerTxt = document.getElementById('statusCloudDriveText');
  if (footerBtn && footerIcon && footerTxt) {
    footerBtn.classList.remove('connected', 'pending', 'syncing');
    if (gdriveState.busy) {
      footerBtn.classList.add('syncing');
      footerIcon.textContent = 'sync';
      footerTxt.textContent = 'Drive · Sincronizando...';
    } else if (connected && syncedNow) {
      footerBtn.classList.add('connected');
      footerIcon.textContent = 'cloud_done';
      footerTxt.textContent = 'Drive · Sincronizado';
    } else if (connected) {
      footerBtn.classList.add('pending');
      footerIcon.textContent = 'cloud_upload';
      footerTxt.textContent = gdriveState.activeFileId ? 'Drive · Cambios pendientes' : 'Drive · Conectado';
    } else {
      footerIcon.textContent = 'cloud_off';
      footerTxt.textContent = 'Google Drive';
    }
  }

  const badge = document.getElementById('gdriveConnectionBadge');
  const accLbl = document.getElementById('gdriveAccountLabel');
  const folderSum = document.getElementById('gdriveFolderSummary');
  const btnConnect = document.getElementById('btnDriveConnect');
  const btnRefresh = document.getElementById('btnDriveRefresh');
  const btnDisconnect = document.getElementById('btnDriveDisconnect');
  const linkBadge = document.getElementById('gdriveActiveLinkBadge');
  const protoNotice = document.getElementById('gdriveProtocolNotice');

  if (badge) {
    badge.textContent = connected ? 'Conectado' : 'Desconectado';
    badge.classList.toggle('ok', connected);
  }
  if (accLbl) {
    accLbl.textContent = connected
      ? (gdriveState.userName ? `${gdriveState.userName} (${gdriveState.userEmail})` : (gdriveState.userEmail || 'Sesión activa'))
      : 'Sin cuenta vinculada';
  }
  if (folderSum) {
    folderSum.innerHTML = `Carpeta en Drive: <b>${escapeHtml(gdriveState.folderName)}</b>`;
  }
  if (btnConnect) btnConnect.style.display = connected ? 'none' : 'inline-flex';
  if (btnRefresh) btnRefresh.style.display = connected ? 'inline-flex' : 'none';
  if (btnDisconnect) btnDisconnect.style.display = connected ? 'inline-flex' : 'none';
  if (linkBadge) {
    if (gdriveState.activeFileId) {
      const ts = formatDriveDate(gdriveState.lastSyncedAt);
      linkBadge.textContent = `Vinculado: ${gdriveState.activeFileName || 'archivo en Drive'}${ts ? ` (${ts})` : ''}`;
      linkBadge.style.color = syncedNow ? '#3fb950' : '#e3b341';
    } else {
      linkBadge.textContent = 'Se creará un archivo .ple nuevo en Drive';
      linkBadge.style.color = 'var(--text-muted)';
    }
  }
  if (protoNotice) {
    const isFileProto = window.location && window.location.protocol === 'file:';
    const originStr = (window.location && window.location.origin && window.location.origin !== 'null')
      ? window.location.origin
      : 'http://localhost:8080';
    protoNotice.innerHTML = isFileProto
      ? `Estás abriendo el archivo local (<code>file://</code>). Para iniciar sesión con el botón de Google OAuth, abre la carpeta en un servidor local (ej. <code>npx serve</code> o <code>python -m http.server 8080</code>) y agrega <code>http://localhost:8080</code> en <i>Orígenes de JavaScript autorizados</i> de Google Cloud Console, o usa un Token OAuth manual abajo.`
      : `Origen actual: <code>${escapeHtml(originStr)}</code>. Asegúrate de autorizar este origen en tu <b>OAuth 2.0 Client ID</b> en Google Cloud Console (API habilitada: <b>Google Drive API</b>).`;
  }
}

function openGoogleDriveModal() {
  const modal = document.getElementById('modalGoogleDrive');
  if (!modal) return;
  const clientInp = document.getElementById('inputDriveClientId');
  const folderInp = document.getElementById('inputDriveFolderName');
  const nameInp = document.getElementById('inputDriveFileName');
  const autoChk = document.getElementById('chkDriveAutoSync');
  if (clientInp) clientInp.value = gdriveState.clientId || '';
  if (folderInp) folderInp.value = gdriveState.folderName || 'ELECCON CAD';
  if (autoChk) autoChk.checked = !!gdriveState.autoSync;
  if (nameInp) {
    const base = (state.docName && state.docName !== DEFAULT_DOC_NAME)
      ? cleanProjectDisplayName(state.docName)
      : DEFAULT_SAVE_FILENAME.replace(/\.(ple|json)$/i, '');
    nameInp.value = base;
  }
  const cfgBody = document.getElementById('gdriveConfigBody');
  if (cfgBody) {
    cfgBody.style.display = 'none';
  }
  updateGoogleDriveUI();
  renderGoogleDriveFilesList();
  modal.classList.add('open');
  if (isGoogleDriveConnected()) {
    listGoogleDriveProjects().catch(() => { });
  }
}

function closeGoogleDriveModal() {
  const modal = document.getElementById('modalGoogleDrive');
  if (modal) modal.classList.remove('open');
}

function setupGoogleDriveEvents() {
  loadGoogleDriveConfig();
  const btnMenuDrive = document.getElementById('btnGoogleDrive');
  const btnMenuSaveDrive = document.getElementById('btnSaveGoogleDrive');
  const btnFooterDrive = document.getElementById('btnFooterGoogleDrive');
  const modal = document.getElementById('modalGoogleDrive');
  const btnClose = document.getElementById('btnCloseGoogleDrive');
  const btnConnect = document.getElementById('btnDriveConnect');
  const btnRefresh = document.getElementById('btnDriveRefresh');
  const btnDisconnect = document.getElementById('btnDriveDisconnect');
  const btnSaveCur = document.getElementById('btnDriveSaveCurrent');
  const btnSaveCopy = document.getElementById('btnDriveSaveCopy');
  const chkAuto = document.getElementById('chkDriveAutoSync');
  const inpSearch = document.getElementById('inputDriveSearch');
  const btnSaveCfg = document.getElementById('btnDriveSaveConfig');
  const btnToggleCfg = document.getElementById('btnToggleDriveConfig');
  const btnManualTok = document.getElementById('btnDriveUseManualToken');

  if (btnMenuDrive) btnMenuDrive.addEventListener('click', openGoogleDriveModal);
  if (btnFooterDrive) btnFooterDrive.addEventListener('click', openGoogleDriveModal);
  if (btnMenuSaveDrive) {
    btnMenuSaveDrive.addEventListener('click', () => {
      if (isGoogleDriveConnected()) {
        saveCurrentProjectToGoogleDrive({ forceNewCopy: false, silent: false });
      } else {
        openGoogleDriveModal();
      }
    });
  }
  if (btnClose) btnClose.addEventListener('click', closeGoogleDriveModal);
  if (modal) {
    modal.addEventListener('click', e => {
      if (e.target === modal) closeGoogleDriveModal();
    });
  }
  if (btnConnect) btnConnect.addEventListener('click', connectGoogleDrive);
  if (btnRefresh) btnRefresh.addEventListener('click', () => listGoogleDriveProjects().catch(err => showToast(`⚠️ ${err.message}`)));
  if (btnDisconnect) btnDisconnect.addEventListener('click', disconnectGoogleDrive);
  if (btnSaveCur) btnSaveCur.addEventListener('click', () => saveCurrentProjectToGoogleDrive({ forceNewCopy: false, silent: false, fromModal: true }));
  if (btnSaveCopy) btnSaveCopy.addEventListener('click', () => saveCurrentProjectToGoogleDrive({ forceNewCopy: true, silent: false, fromModal: true }));
  if (chkAuto) {
    chkAuto.addEventListener('change', () => {
      gdriveState.autoSync = !!chkAuto.checked;
      saveGoogleDriveConfig();
    });
  }
  if (inpSearch) inpSearch.addEventListener('input', renderGoogleDriveFilesList);
  if (btnToggleCfg) {
    btnToggleCfg.addEventListener('click', () => {
      const cfgBody = document.getElementById('gdriveConfigBody');
      if (cfgBody) cfgBody.style.display = cfgBody.style.display === 'none' ? 'flex' : 'none';
    });
  }
  if (btnSaveCfg) {
    btnSaveCfg.addEventListener('click', () => {
      const clientInp = document.getElementById('inputDriveClientId');
      const folderInp = document.getElementById('inputDriveFolderName');
      const prevFolder = gdriveState.folderName;
      gdriveState.clientId = clientInp ? clientInp.value.trim() : '';
      gdriveState.folderName = (folderInp && folderInp.value.trim()) ? folderInp.value.trim() : 'ELECCON CAD';
      if (gdriveState.folderName !== prevFolder) gdriveState.folderId = null;
      saveGoogleDriveConfig();
      updateGoogleDriveUI();
      showToast('✅ Configuración de Google Drive guardada');
    });
  }
  if (btnManualTok) {
    btnManualTok.addEventListener('click', () => {
      const tokInp = document.getElementById('inputDriveManualToken');
      connectGoogleDriveWithManualToken(tokInp ? tokInp.value : '');
    });
  }
  updateGoogleDriveUI();
}

init();
