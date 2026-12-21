function setupEvents() {
  setupLeftSidebarResizer();

  // Eventos de Mouse en el Canvas
  canvas.addEventListener('mousedown', onCanvasMouseDown);
  window.addEventListener('mousemove', onCanvasMouseMove);
  window.addEventListener('mouseup', onCanvasMouseUp);
  canvas.addEventListener('mouseleave', () => {
    hideBlockHoverTooltip();
    state.trimPreview = null;
  });
  canvas.addEventListener('wheel', onCanvasWheel, { passive: false });
  canvas.addEventListener('dblclick', e => {
    if (state.activeTool === 'trim' || state.cellLinkPicker) return;
    // Al hacer doble clic sobre una cota, abrir modal para cambiar su tamaño
    state.directBodyDrag = null;
    state.gripMoveBase = null;
    const wx = state.mouseWorld.x;
    const wy = state.mouseWorld.y;
    const hit = findEntityAtPoint(wx, wy);
    if (hit && hit.type === 'imageFrame') {
      openImagePickerForFrame(hit.id);
      return;
    }
    if (hit && hit.groupId && String(hit.groupId).startsWith('grp_cota_')) {
      openEditCotaModal(hit.groupId);
      return;
    }
    // Al hacer doble clic en la columna SÍMBOLO (izquierda) de la Tabla Simbología, abrir selector de bloques
    if (state.workspaceMode === 'vista') {
      const symHit = findVistaSymbolsCellAtPoint(wx, wy);
      if (symHit && symHit.column === 'symbol') {
        openPickSymbolBlockModal(symHit.info.groupId, symHit.row.index);
        return;
      }
      if (symHit && symHit.column === 'desc') {
        openInlineCellEditor(symHit.row.descCell);
        return;
      }
    }
    // Al hacer doble clic sobre una casilla de tabla (cellBox) o texto, cancelar arrastre y abrir editor en línea (o modal)
    if (hit && hit.type === 'text') {
      if (hit.cellBox) {
        openInlineCellEditor(hit);
      } else {
        openEditTextModal(hit);
      }
    }
  });

  const boardCircuitPickerEl = document.getElementById('boardCircuitPickerBox');
  const btnCloseBoardCircuitPickerEl = document.getElementById('btnCloseBoardCircuitPicker');
  if (boardCircuitPickerEl) {
    boardCircuitPickerEl.addEventListener('mousedown', ev => ev.stopPropagation());
    boardCircuitPickerEl.addEventListener('dblclick', ev => ev.stopPropagation());
    boardCircuitPickerEl.addEventListener('wheel', ev => ev.stopPropagation(), { passive: true });
  }
  if (btnCloseBoardCircuitPickerEl) {
    btnCloseBoardCircuitPickerEl.addEventListener('click', ev => {
      ev.stopPropagation();
      closeBoardCircuitPicker();
    });
  }

  // Eventos del panel Calculador de Cable (Plano)
  const ccPanelEl = document.getElementById('cableCalcPanel');
  if (ccPanelEl) {
    ccPanelEl.addEventListener('mousedown', ev => ev.stopPropagation());
    ccPanelEl.addEventListener('dblclick', ev => ev.stopPropagation());
    ccPanelEl.addEventListener('wheel', ev => ev.stopPropagation(), { passive: true });
  }
  const btnCloseCC = document.getElementById('btnCloseCableCalc');
  if (btnCloseCC) btnCloseCC.addEventListener('click', () => setTool('select'));
  const btnReloadAwg = document.getElementById('btnReloadAwgTable');
  if (btnReloadAwg) {
    btnReloadAwg.addEventListener('click', async () => {
      try {
        const tbl = await loadAwgResistanceTable(true);
        renderCableCalcPanel();
        const nEntries = countAwgTableEntries(tbl);
        showToast(`Tabla de resistencias recargada desde datos_tecnicos/resistencias_awg.js (${nEntries} registros)`, 'sync');
      } catch (err) {
        renderCableCalcPanel();
        showToast(err && err.message ? err.message : 'No se pudo recargar resistencias_awg.js', 'warning');
      }
    });
  }
  const btnTabSingleCC = document.getElementById('btnCableCalcTabSingle');
  const btnTabAllCC = document.getElementById('btnCableCalcTabAll');
  if (btnTabSingleCC) btnTabSingleCC.addEventListener('click', () => {
    cableCalcState.activeTab = 'single';
    cableCalcState.pickingBoard = false;
    renderCableCalcPanel();
  });
  if (btnTabAllCC) btnTabAllCC.addEventListener('click', () => {
    cableCalcState.activeTab = 'all';
    cableCalcState.pickingBoard = false;
    renderCableCalcPanel();
  });
  const btnResetOptsCC = document.getElementById('btnCableCalcResetOpts');
  if (btnResetOptsCC) btnResetOptsCC.addEventListener('click', resetCableCalcOptions);
  ['chkCableCalcGround', 'inpCableBoxExtra', 'inpCableWastePct', 'inpCableDropsCount', 'inpCableDropHeight', 'inpCableBoardDist'].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    const evName = el.type === 'checkbox' ? 'change' : 'input';
    el.addEventListener(evName, () => {
      readCableCalcOptionsFromUI();
      if (id === 'inpCableBoardDist') cableCalcState.boardTargetPt = null;
      renderCableCalcPanel();
    });
  });
  const btnPickBoardCC = document.getElementById('btnCablePickBoard');
  if (btnPickBoardCC) {
    btnPickBoardCC.addEventListener('click', () => {
      const targetMode = hasActiveCableCalcSelection() ? 'circuit' : 'general';
      cableCalcState.pickingBoard = (cableCalcState.pickingBoard === targetMode) ? false : targetMode;
      renderCableCalcPanel();
      if (cableCalcState.pickingBoard === 'circuit') {
        showToast('Haz clic en el plano para cambiar el TA únicamente de este circuito', 'my_location');
      } else if (cableCalcState.pickingBoard === 'general') {
        showToast('Haz clic sobre el Tablero A (General) en el plano', 'my_location');
      }
    });
  }
  const btnResetCircuitBoardCC = document.getElementById('btnCableResetCircuitBoard');
  if (btnResetCircuitBoardCC) {
    btnResetCircuitBoardCC.addEventListener('click', () => {
      deleteCircuitBoardOverrideForComponent(cableCalcState);
      cableCalcState.pickingBoard = false;
      refreshBoardRouteForActiveComponent();
      saveCableCalcBoardDataToStorage();
      renderCableCalcPanel();
      showToast('Este circuito volvió a usar el Tablero A (General)', 'bolt');
    });
  }
  const btnPickGeneralBoardCC = document.getElementById('btnCablePickGeneralBoard');
  if (btnPickGeneralBoardCC) {
    btnPickGeneralBoardCC.addEventListener('click', () => {
      cableCalcState.pickingBoard = (cableCalcState.pickingBoard === 'general') ? false : 'general';
      renderCableCalcPanel();
      if (cableCalcState.pickingBoard === 'general') {
        showToast('Haz clic sobre el Tablero A (General) en el plano para aplicarlo a todos los circuitos de TA', 'my_location');
      }
    });
  }
  const btnClearGeneralBoardCC = document.getElementById('btnCableClearGeneralBoard');
  if (btnClearGeneralBoardCC) {
    btnClearGeneralBoardCC.addEventListener('click', () => {
      cableCalcState.boardLocation = null;
      cableCalcState.pickingBoard = false;
      refreshBoardRouteForActiveComponent();
      saveCableCalcBoardDataToStorage();
      renderCableCalcPanel();
      showToast('Ubicación de Tablero A (General) eliminada', 'cleaning_services');
    });
  }
  const btnToggleSegsCC = document.getElementById('btnCableToggleSegments');
  if (btnToggleSegsCC) {
    btnToggleSegsCC.addEventListener('click', () => {
      cableCalcState.segmentsExpanded = !cableCalcState.segmentsExpanded;
      renderCableCalcPanel();
    });
  }
  const btnCopyCC = document.getElementById('btnCableCopySummary');
  if (btnCopyCC) btnCopyCC.addEventListener('click', copyCableCalcSummaryToClipboard);
  const btnLabelCC = document.getElementById('btnCablePlaceLabel');
  if (btnLabelCC) btnLabelCC.addEventListener('click', placeCableCalcLabelOnPlano);
  const btnClearCC = document.getElementById('btnCableClearSelection');
  if (btnClearCC) btnClearCC.addEventListener('click', clearCableCalcSelection);

  // Eventos del editor en línea de casillas de tabla (#inlineCellEditorBox)
  const inlineTa = document.getElementById('inlineCellTextarea');
  const btnInlineMore = document.getElementById('btnInlineCellMore');
  if (inlineTa) {
    inlineTa.addEventListener('input', () => {
      const target = state.entities.find(el => el.id === state.editingInlineCellId && el.type === 'text');
      if (!target) return;
      const nextVal = inlineTa.value.replace(/\r\n/g, '\n');
      target.text = nextVal;
      if (target.isSymbolsDescCell || typeof target.symbolRawDesc === 'string') {
        target.symbolRawDesc = nextVal;
        const sInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
        if (sInfo && sInfo.kind === 'symbols') {
          rebuildPlacedVistaSymbolsTable(target.groupId, sInfo.col2W, sInfo.scale, {
            pushHistoryFlag: false,
            preserveEditingFocus: true
          });
          positionInlineCellEditor();
        }
      } else if (target.isNotesTableCell || target.isNotesTableTitle || typeof target.noteRawText === 'string') {
        target.noteRawText = nextVal;
        const nInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
        if (nInfo && nInfo.kind === 'notes') {
          rebuildPlacedVistaNotesTable(target.groupId, nInfo.totalW, nInfo.scale, {
            pushHistoryFlag: false,
            preserveEditingFocus: true
          });
          positionInlineCellEditor();
        }
      } else if (target.isSummaryTableCell || target.isSummaryTableTitle || typeof target.summaryRawText === 'string') {
        target.summaryRawText = nextVal;
        const sumInfo = target.groupId ? analyzeVistaTableGroup(target.groupId, state.entities) : null;
        if (sumInfo && sumInfo.kind === 'summary') {
          rebuildPlacedVistaSummaryTable(target.groupId, {
            pushHistoryFlag: false,
            preserveEditingFocus: true,
            manualTotalKey: target.isSummaryTotalCol ? target.summaryRowKey : null,
            manualTotalText: target.isSummaryTotalCol ? nextVal : null,
            preserveExistingTotal: Boolean(target.isSummaryTotalCol)
          });
          positionInlineCellEditor();
        }
      }
    });
    inlineTa.addEventListener('keydown', ev => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        closeInlineCellEditor(true);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        closeInlineCellEditor(true);
      } else if (ev.key === 'Tab') {
        ev.preventDefault();
        jumpInlineCellEditor(ev.shiftKey ? -1 : 1);
      }
    });
  }
  if (btnInlineMore) {
    btnInlineMore.addEventListener('click', () => {
      const target = state.entities.find(el => el.id === state.editingInlineCellId && el.type === 'text');
      if (target) {
        openEditTextModal(target);
      }
    });
  }
  canvas.addEventListener('contextmenu', e => {
    e.preventDefault();
    // En macOS, Ctrl + clic izquierdo dispara contextmenu sintético:
    // ignorarlo para permitir selección múltiple con Ctrl sin rotar ni activar acciones de clic derecho.
    if (e.ctrlKey) return;
    // Si se hace clic derecho sobre el triángulo/flecha de una Referencia a TA (sin estar trazando), abrir selector de circuitos del tablero
    if (state.drawPoints.length === 0) {
      const rect = canvas.getBoundingClientRect();
      const worldPt = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
      const boardArrowHit = findBoardWiringArrowAtPoint(worldPt.x, worldPt.y, 12);
      if (boardArrowHit) {
        openBoardCircuitPicker(boardArrowHit.ent, e.clientX, e.clientY);
        return;
      }
    }
    if (state.activeTool === 'wiring') {
      state.wiringTickCount = state.wiringTickCount === 3 ? 2 : 3;
      updateHudInstruction();
      updateStatusUI();
      showToast(`🔌 Cableado cambiado a ${state.wiringTickCount} líneas (clic derecho alterna 2 / 3)`);
      return;
    }
    if (state.activeTool === 'wiringBoard') {
      state.wiringBoardTickCount = state.wiringBoardTickCount === 3 ? 2 : 3;
      if (state.activeWiringBoardAdjust) {
        const wEnt = state.entities.find(el => el.id === state.activeWiringBoardAdjust.wiringId && el.type === 'wiring');
        if (wEnt) {
          wEnt.tickCount = state.wiringBoardTickCount;
          replaceCurrentHistorySnapshot();
        }
      }
      updateHudInstruction();
      updateStatusUI();
      showToast(`⚡ Referencia a TA cambiada a ${state.wiringBoardTickCount} líneas (clic derecho alterna 2 / 3)`);
      return;
    }
    if (state.selectionBox) {
      state.selectionBox = null;
      updateStatusUI();
      return;
    }
    if (state.drawPoints.length > 0) {
      state.drawPoints = [];
      hideDynamicInput();
      updateStatusUI();
    } else if (state.scaleBasePoint) {
      state.scaleBasePoint = null;
      hideDynamicInput();
      refreshSnappedWorld();
      showToast('⤢ Punto base de escala reiniciado (clic para elegir punto base o Esc para salir)');
    } else if (state.selectedIds.size > 0 || state.activeTool === 'placeBlock' || state.activeTool === 'text') {
      // Si hay un objeto seleccionado (o se está colocando un bloque/texto), el clic derecho lo rota 90° igual que la tecla T
      rotateSelection(90);
    } else {
      setTool('select');
    }
  });

  // Opciones de Cableado por catetos (Radio de esquina y Orientación V->H / H->V)
  const wiringCornerRadiusEl = document.getElementById('wiringCornerRadiusInput');
  if (wiringCornerRadiusEl) {
    wiringCornerRadiusEl.addEventListener('input', () => {
      if (typeof updateStatusUI === 'function') updateStatusUI();
    });
    wiringCornerRadiusEl.addEventListener('change', () => {
      const val = parseFloat(String(wiringCornerRadiusEl.value).replace(',', '.'));
      if (isNaN(val) || val < 0) {
        wiringCornerRadiusEl.value = '0.10';
      }
      if (typeof updateStatusUI === 'function') updateStatusUI();
    });
  }
  const wiringCornerOrderEl = document.getElementById('wiringCornerOrderSelect');
  if (wiringCornerOrderEl) {
    wiringCornerOrderEl.addEventListener('change', () => {
      state.wiringCornerOrder = normalizeWiringCornerOrder(wiringCornerOrderEl.value);
      if ((state.activeTool === 'wiring' || state.activeTool === 'wiring2') && state.drawPoints.length > 1) {
        state.drawPoints[state.drawPoints.length - 1].nextOrder = state.wiringCornerOrder;
      }
      updateHudInstruction();
      if (typeof updateStatusUI === 'function') updateStatusUI();
    });
  }

  // Botones del modal de editar texto (doble clic)
  document.getElementById('btnCancelEditText').addEventListener('click', () => {
    document.getElementById('modalEditText').classList.remove('open');
    state.editingTextId = null;
    state.editingTextPendingCellLink = undefined;
  });
  document.getElementById('btnConfirmEditText').addEventListener('click', confirmEditTextFromModal);
  const btnPickCellForEditText = document.getElementById('btnPickCellForEditText');
  if (btnPickCellForEditText) {
    btnPickCellForEditText.addEventListener('click', startCellLinkPickerFromEditModal);
  }
  const btnUnlinkEditTextCell = document.getElementById('btnUnlinkEditTextCell');
  if (btnUnlinkEditTextCell) {
    btnUnlinkEditTextCell.addEventListener('click', unlinkEditTextPendingCell);
  }
  const chkEditTextCellSingleLine = document.getElementById('chkEditTextCellSingleLine');
  if (chkEditTextCellSingleLine) {
    chkEditTextCellSingleLine.addEventListener('change', () => {
      if (state.editingTextPendingCellLink && typeof state.editingTextPendingCellLink === 'object') {
        if (chkEditTextCellSingleLine.checked) state.editingTextPendingCellLink.singleLine = true;
        else delete state.editingTextPendingCellLink.singleLine;
        refreshEditTextCellLinkUI();
      }
    });
  }

  // Botones del modal de ajustar Cota (doble clic sobre una cota)
  const btnCancelEditCota = document.getElementById('btnCancelEditCota');
  const btnConfirmEditCota = document.getElementById('btnConfirmEditCota');
  const inputEditCotaSize = document.getElementById('inputEditCotaSize');
  const selectEditCotaTextPos = document.getElementById('selectEditCotaTextPos');
  const getCurrentEditCotaPos = () => (selectEditCotaTextPos && selectEditCotaTextPos.value === 'outside') ? 'outside' : 'center';
  if (btnCancelEditCota) btnCancelEditCota.addEventListener('click', cancelEditCotaModal);
  if (btnConfirmEditCota) btnConfirmEditCota.addEventListener('click', confirmEditCotaFromModal);
  if (inputEditCotaSize) {
    inputEditCotaSize.addEventListener('input', () => {
      const val = parseFloat(String(inputEditCotaSize.value).replace(',', '.'));
      if (state.editingCotaGroupId && !isNaN(val) && val >= 0.25 && val <= 10) {
        applyCotaSizeToGroup(state.editingCotaGroupId, val, false, getCurrentEditCotaPos());
      }
    });
    inputEditCotaSize.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        confirmEditCotaFromModal();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        cancelEditCotaModal();
      }
    });
  }
  if (selectEditCotaTextPos) {
    selectEditCotaTextPos.addEventListener('change', () => {
      const val = inputEditCotaSize ? parseFloat(String(inputEditCotaSize.value).replace(',', '.')) : 1;
      const szVal = (!isNaN(val) && val >= 0.25 && val <= 10) ? val : (state.editingCotaOriginalSize || 1);
      if (state.editingCotaGroupId) {
        applyCotaSizeToGroup(state.editingCotaGroupId, szVal, false, getCurrentEditCotaPos());
      }
    });
    selectEditCotaTextPos.addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        confirmEditCotaFromModal();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        cancelEditCotaModal();
      }
    });
  }
  document.querySelectorAll('.cota-size-preset').forEach(btn => {
    btn.addEventListener('click', () => {
      const szVal = parseFloat(btn.dataset.size);
      if (!isNaN(szVal) && inputEditCotaSize) {
        inputEditCotaSize.value = szVal;
        if (state.editingCotaGroupId) {
          applyCotaSizeToGroup(state.editingCotaGroupId, szVal, false, getCurrentEditCotaPos());
        }
      }
    });
  });
  ['inputEditTextHeight', 'inputEditTextRotation'].forEach(id => {
    document.getElementById(id).addEventListener('keydown', ev => {
      if (ev.key === 'Enter') {
        ev.preventDefault();
        confirmEditTextFromModal();
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        document.getElementById('modalEditText').classList.remove('open');
        state.editingTextId = null;
        state.editingTextPendingCellLink = undefined;
      }
    });
  });

  // Menú desplegable de Archivos en el Header
  const btnFileMenuToggle = document.getElementById('btnFileMenuToggle');
  const fileDropdownMenu = document.getElementById('fileDropdownMenu');
  const fileMenuWrapper = document.getElementById('fileMenuWrapper');
  if (btnFileMenuToggle && fileDropdownMenu) {
    btnFileMenuToggle.addEventListener('click', e => {
      e.stopPropagation();
      const isOpen = fileDropdownMenu.classList.toggle('open');
      btnFileMenuToggle.classList.toggle('open', isOpen);
    });
    fileDropdownMenu.querySelectorAll('button').forEach(b => {
      b.addEventListener('click', () => {
        fileDropdownMenu.classList.remove('open');
        btnFileMenuToggle.classList.remove('open');
      });
    });
    window.addEventListener('mousedown', e => {
      if (fileMenuWrapper && !fileMenuWrapper.contains(e.target)) {
        fileDropdownMenu.classList.remove('open');
        btnFileMenuToggle.classList.remove('open');
      }
    });
  }

  // Pestañas Switch: Plano | Vista (con tooltip contextual tras 2 segundos al dejar el puntero)
  const btnModePlanoEl = document.getElementById('btnModePlano');
  const btnModeVistaEl = document.getElementById('btnModeVista');
  if (btnModePlanoEl) {
    btnModePlanoEl.addEventListener('click', () => {
      hideToolHoverTooltip();
      switchWorkspaceMode('plano');
    });
    btnModePlanoEl.addEventListener('mouseenter', () => scheduleToolHoverTooltip(btnModePlanoEl, 2000));
    btnModePlanoEl.addEventListener('mouseleave', hideToolHoverTooltip);
    btnModePlanoEl.addEventListener('mousedown', hideToolHoverTooltip);
  }
  if (btnModeVistaEl) {
    btnModeVistaEl.addEventListener('click', () => {
      hideToolHoverTooltip();
      switchWorkspaceMode('vista');
    });
    btnModeVistaEl.addEventListener('mouseenter', () => scheduleToolHoverTooltip(btnModeVistaEl, 2000));
    btnModeVistaEl.addEventListener('mouseleave', hideToolHoverTooltip);
    btnModeVistaEl.addEventListener('mousedown', hideToolHoverTooltip);
  }

  // Configuración de ancho y alto de la página de papel en Vista
  const persistVistaPaper = (commitHistory = false) => {
    const w = parseFloat(document.getElementById('vistaPaperWidthInput').value);
    const h = parseFloat(document.getElementById('vistaPaperHeightInput').value);
    if (!isNaN(w) && w >= 0.1) state.vistaPaperWidth = roundCoord(w);
    if (!isNaN(h) && h >= 0.1) state.vistaPaperHeight = roundCoord(h);
    try {
      localStorage.setItem(STORAGE_KEY_VISTA_PAPER, JSON.stringify({
        width: state.vistaPaperWidth,
        height: state.vistaPaperHeight
      }));
    } catch (e) { }
    if (state.workspaceMode === 'vista' && hasVistaCajetinOnSheet(state.entities)) {
      upsertVistaCajetinOnSheet({ pushToHistory: commitHistory, selectGroup: false, showToastMsg: false });
    }
    if (typeof syncVistaNotesWidthUI === 'function') syncVistaNotesWidthUI();
  };
  document.getElementById('vistaPaperWidthInput').addEventListener('input', () => persistVistaPaper(false));
  document.getElementById('vistaPaperHeightInput').addEventListener('input', () => persistVistaPaper(false));
  document.getElementById('vistaPaperWidthInput').addEventListener('change', () => persistVistaPaper(true));
  document.getElementById('vistaPaperHeightInput').addEventListener('change', () => persistVistaPaper(true));
  document.getElementById('btnFitVistaPaper').addEventListener('click', () => {
    persistVistaPaper(false);
    fitVistaPaperInView(true);
  });

  // Eventos del Cajetín de Lámina (Vista)
  const btnToggleCajetinPanel = document.getElementById('btnToggleCajetinPanel');
  const vistaCajetinFieldsBody = document.getElementById('vistaCajetinFieldsBody');
  if (btnToggleCajetinPanel && vistaCajetinFieldsBody) {
    btnToggleCajetinPanel.addEventListener('click', () => {
      const isHidden = vistaCajetinFieldsBody.style.display === 'none';
      vistaCajetinFieldsBody.style.display = isHidden ? 'flex' : 'none';
      btnToggleCajetinPanel.textContent = isHidden ? 'expand_more' : 'chevron_right';
    });
  }
  const chkVistaCajetinVisible = document.getElementById('chkVistaCajetinVisible');
  if (chkVistaCajetinVisible) {
    chkVistaCajetinVisible.addEventListener('change', () => {
      if (chkVistaCajetinVisible.checked) {
        readVistaCajetinFromInputs();
        upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: true });
      } else {
        removeVistaCajetinFromSheet({ pushToHistory: true, showToastMsg: true });
      }
    });
  }
  const chkVistaCajetinCoords = document.getElementById('chkVistaCajetinCoords');
  if (chkVistaCajetinCoords) {
    chkVistaCajetinCoords.addEventListener('change', () => {
      readVistaCajetinFromInputs();
      if (hasVistaCajetinOnSheet(state.entities) || state.vistaCajetin.visible) {
        upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: false });
      }
    });
  }
  for (const [, domId] of VISTA_CAJETIN_INPUT_MAP) {
    const el = document.getElementById(domId);
    if (!el) continue;
    el.addEventListener('input', () => {
      readVistaCajetinFromInputs();
      if (state.workspaceMode === 'vista' && hasVistaCajetinOnSheet(state.entities)) {
        upsertVistaCajetinOnSheet({ pushToHistory: false, selectGroup: false, showToastMsg: false });
      }
    });
    el.addEventListener('change', () => {
      readVistaCajetinFromInputs();
      if (state.workspaceMode === 'vista' && hasVistaCajetinOnSheet(state.entities)) {
        upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: false });
      }
    });
  }
  const btnCajetinFechaHoy = document.getElementById('btnCajetinFechaHoy');
  if (btnCajetinFechaHoy) {
    btnCajetinFechaHoy.addEventListener('click', setVistaCajetinDateToday);
  }
  const applyVistaCajetinAction = () => {
    readVistaCajetinFromInputs();
    upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: true });
    setTool('select');
  };
  const btnApplyVistaCajetin = document.getElementById('btnApplyVistaCajetin');
  if (btnApplyVistaCajetin) btnApplyVistaCajetin.addEventListener('click', applyVistaCajetinAction);
  const btnToolVistaCajetin = document.getElementById('btnToolVistaCajetin');
  if (btnToolVistaCajetin) btnToolVistaCajetin.addEventListener('click', applyVistaCajetinAction);
  const btnRemoveVistaCajetin = document.getElementById('btnRemoveVistaCajetin');
  if (btnRemoveVistaCajetin) {
    btnRemoveVistaCajetin.addEventListener('click', () => {
      removeVistaCajetinFromSheet({ pushToHistory: true, showToastMsg: true });
    });
  }

  // Botón Copiar Dibujo Vectorial (para pegar en Vista) + sincronización de Escala 1:N
  document.getElementById('btnCopyForVista').addEventListener('click', () => {
    copySelectionToVectorClipboard(false);
  });
  const vistaPasteScaleInp = document.getElementById('vistaPasteScaleInput');
  const vistaPasteRatioNInp = document.getElementById('vistaPasteRatioNInput');
  if (vistaPasteScaleInp) {
    vistaPasteScaleInp.addEventListener('input', () => {
      syncVistaPasteScaleUI('scale');
      updateStatusUI();
    });
  }
  if (vistaPasteRatioNInp) {
    vistaPasteRatioNInp.addEventListener('input', () => {
      syncVistaPasteScaleUI('ratioN');
      updateStatusUI();
    });
  }
  const vistaSummaryScaleInp = document.getElementById('vistaSummaryScaleInput');
  if (vistaSummaryScaleInp) {
    vistaSummaryScaleInp.addEventListener('input', () => {
      syncVistaNotesWidthUI();
      updateStatusUI();
    });
    vistaSummaryScaleInp.addEventListener('change', () => {
      vistaSummaryScaleInp.value = String(getVistaTableDisplaySize());
      syncVistaNotesWidthUI();
      updateStatusUI();
    });
  }
  const vistaNotesWidthInp = document.getElementById('vistaNotesWidthInput');
  if (vistaNotesWidthInp) {
    vistaNotesWidthInp.addEventListener('input', () => {
      const val = parseFloat(vistaNotesWidthInp.value);
      state.vistaNotesCustomWidthMm = (Number.isFinite(val) && val > 0) ? val : null;
      updateStatusUI();
    });
    vistaNotesWidthInp.addEventListener('change', () => {
      const val = parseFloat(vistaNotesWidthInp.value);
      state.vistaNotesCustomWidthMm = (Number.isFinite(val) && val > 0)
        ? getVistaNotesEffectiveWidth(getVistaSummaryScale(), val)
        : null;
      syncVistaNotesWidthUI();
      updateStatusUI();
    });
  }
  const btnVistaNotesWidthAuto = document.getElementById('btnVistaNotesWidthAuto');
  if (btnVistaNotesWidthAuto) {
    btnVistaNotesWidthAuto.addEventListener('click', () => {
      state.vistaNotesCustomWidthMm = null;
      syncVistaNotesWidthUI();
      updateStatusUI();
    });
  }
  const vistaSymbolsDescWidthInp = document.getElementById('vistaSymbolsDescWidthInput');
  if (vistaSymbolsDescWidthInp) {
    vistaSymbolsDescWidthInp.addEventListener('input', () => {
      const val = parseFloat(vistaSymbolsDescWidthInp.value);
      state.vistaSymbolsCustomDescWidthMm = (Number.isFinite(val) && val > 0) ? val : null;
      updateStatusUI();
    });
    vistaSymbolsDescWidthInp.addEventListener('change', () => {
      const val = parseFloat(vistaSymbolsDescWidthInp.value);
      state.vistaSymbolsCustomDescWidthMm = (Number.isFinite(val) && val > 0)
        ? getVistaSymbolsEffectiveDescWidth(getVistaSummaryScale(), val)
        : null;
      syncVistaSymbolsWidthUI();
      updateStatusUI();
    });
  }
  const btnVistaSymbolsWidthAuto = document.getElementById('btnVistaSymbolsWidthAuto');
  if (btnVistaSymbolsWidthAuto) {
    btnVistaSymbolsWidthAuto.addEventListener('click', () => {
      state.vistaSymbolsCustomDescWidthMm = null;
      syncVistaSymbolsWidthUI();
      updateStatusUI();
    });
  }

  // Modal Elegir Bloque / Símbolo al hacer doble clic en casilla de Simbología
  const inpFilterSymBlk = document.getElementById('inputFilterSymbolBlock');
  if (inpFilterSymBlk) {
    inpFilterSymBlk.addEventListener('input', () => renderSymbolBlockPickerList(inpFilterSymBlk.value));
  }
  const btnClearPickedSym = document.getElementById('btnClearPickedSymbol');
  if (btnClearPickedSym) {
    btnClearPickedSym.addEventListener('click', () => {
      const t = pendingSymbolPickTarget;
      closePickSymbolBlockModal();
      if (t) applyChosenSymbolToVistaRow(t.groupId, t.rowIndex, 'vacio');
    });
  }
  const btnCancelPickSym = document.getElementById('btnCancelPickSymbolBlock');
  if (btnCancelPickSym) {
    btnCancelPickSym.addEventListener('click', closePickSymbolBlockModal);
  }
  const modalPickSym = document.getElementById('modalPickSymbolBlock');
  if (modalPickSym) {
    modalPickSym.addEventListener('click', e => {
      if (e.target === modalPickSym) closePickSymbolBlockModal();
    });
  }

  // Botón flotante Imprimir hoja de Vista en PDF (siempre abre diálogo previo con opciones, capas OCG y verificación)
  document.getElementById('btnPrintVistaPDF').addEventListener('click', openSaveVistaPdfFlow);

  const modalSaveVistaPDF = document.getElementById('modalSaveVistaPDF');
  const btnCancelSaveVistaPDF = document.getElementById('btnCancelSaveVistaPDF');
  const btnConfirmSaveVistaPDF = document.getElementById('btnConfirmSaveVistaPDF');
  const inputSaveVistaPdfName = document.getElementById('inputSaveVistaPdfName');
  const btnPdfModeBW = document.getElementById('btnPdfModeBW');
  const btnPdfModeColor = document.getElementById('btnPdfModeColor');
  const btnPdfLayersAll = document.getElementById('btnPdfLayersAll');
  const btnPdfLayersDefault = document.getElementById('btnPdfLayersDefault');
  const selPdfBaseW = document.getElementById('selectPdfBaseLineWidth');
  const selPdfImgMode = document.getElementById('selectPdfImagesMode');
  if (btnCancelSaveVistaPDF) {
    btnCancelSaveVistaPDF.addEventListener('click', closeSaveVistaPdfModal);
  }
  if (btnConfirmSaveVistaPDF) {
    btnConfirmSaveVistaPDF.addEventListener('click', confirmSaveVistaPdfModal);
  }
  if (modalSaveVistaPDF) {
    modalSaveVistaPDF.addEventListener('click', e => {
      if (e.target === modalSaveVistaPDF) closeSaveVistaPdfModal();
    });
  }
  if (btnPdfModeBW) btnPdfModeBW.addEventListener('click', () => setSaveVistaPdfColorMode('bw'));
  if (btnPdfModeColor) btnPdfModeColor.addEventListener('click', () => setSaveVistaPdfColorMode('layer'));
  if (btnPdfLayersAll) btnPdfLayersAll.addEventListener('click', () => setPdfModalLayersSelection('all'));
  if (btnPdfLayersDefault) btnPdfLayersDefault.addEventListener('click', () => setPdfModalLayersSelection('default'));
  if (selPdfBaseW) selPdfBaseW.addEventListener('change', updatePdfPreflightSummaryUI);
  if (selPdfImgMode) selPdfImgMode.addEventListener('change', updatePdfPreflightSummaryUI);
  if (inputSaveVistaPdfName) {
    inputSaveVistaPdfName.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmSaveVistaPdfModal();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        closeSaveVistaPdfModal();
      }
    });
  }

  // Botones de herramientas + tooltip contextual al dejar el puntero encima
  document.querySelectorAll('.tool-btn[data-tool]').forEach(btn => {
    btn.addEventListener('click', () => {
      hideToolHoverTooltip();
      setTool(btn.dataset.tool);
    });
  });

  document.querySelectorAll('#leftSidebar .tool-btn').forEach(btn => {
    const tKey = getToolKeyForButton(btn);
    if (!tKey) return;
    if (btn.hasAttribute('title')) {
      btn.dataset.nativeTitle = btn.getAttribute('title') || '';
      btn.removeAttribute('title');
    }
    btn.addEventListener('mouseenter', () => scheduleToolHoverTooltip(btn));
    btn.addEventListener('mouseleave', hideToolHoverTooltip);
    btn.addEventListener('mousedown', hideToolHoverTooltip);
  });
  const leftBarForTip = document.getElementById('leftSidebar');
  if (leftBarForTip) {
    leftBarForTip.addEventListener('scroll', hideToolHoverTooltip, { passive: true });
  }

  const btnToggleLeftSidebar = document.getElementById('btnToggleLeftSidebar');
  if (btnToggleLeftSidebar) {
    btnToggleLeftSidebar.addEventListener('mousedown', e => e.stopPropagation());
    btnToggleLeftSidebar.addEventListener('click', e => {
      e.stopPropagation();
      setLeftSidebarCollapsed(!state.leftSidebarCollapsed);
    });
  }
  const btnToggleRightSidebar = document.getElementById('btnToggleRightSidebar');
  if (btnToggleRightSidebar) {
    btnToggleRightSidebar.addEventListener('mousedown', e => e.stopPropagation());
    btnToggleRightSidebar.addEventListener('click', e => {
      e.stopPropagation();
      setRightSidebarCollapsed(!state.rightSidebarCollapsed);
    });
  }

  const statusDocNameEl = document.getElementById('statusDocName');
  if (statusDocNameEl) {
    statusDocNameEl.addEventListener('dblclick', openFileMetadataModal);
  }
  const modalFileMeta = document.getElementById('modalFileMetadata');
  const btnCloseFileMeta = document.getElementById('btnCloseFileMetadata');
  if (btnCloseFileMeta) btnCloseFileMeta.addEventListener('click', closeFileMetadataModal);
  if (modalFileMeta) {
    modalFileMeta.addEventListener('click', e => {
      if (e.target === modalFileMeta) closeFileMetadataModal();
    });
  }

  const btnAddLayer = document.getElementById('btnAddLayer');
  if (btnAddLayer) btnAddLayer.addEventListener('click', () => openLayerModal(null));
  const modalLayer = document.getElementById('modalLayer');
  const btnCancelLayer = document.getElementById('btnCancelLayerModal');
  const btnConfirmLayer = document.getElementById('btnConfirmLayerModal');
  const btnDeleteLayer = document.getElementById('btnDeleteLayerFromModal');
  const inpLayerColor = document.getElementById('inputLayerColor');
  const inpLayerHex = document.getElementById('inputLayerColorHex');
  const chkLayerAuto = document.getElementById('chkLayerAutoContrast');
  const inpLayerName = document.getElementById('inputLayerName');
  if (btnCancelLayer) btnCancelLayer.addEventListener('click', closeLayerModal);
  if (btnConfirmLayer) btnConfirmLayer.addEventListener('click', confirmLayerModal);
  if (btnDeleteLayer) btnDeleteLayer.addEventListener('click', deleteEditingLayerFromModal);
  if (modalLayer) {
    modalLayer.addEventListener('click', e => {
      if (e.target === modalLayer) closeLayerModal();
    });
  }
  if (inpLayerColor) {
    inpLayerColor.addEventListener('input', () => {
      if (inpLayerHex) inpLayerHex.value = inpLayerColor.value.toUpperCase();
      updateLayerModalPreview();
    });
  }
  if (inpLayerHex) {
    inpLayerHex.addEventListener('input', () => {
      const v = inpLayerHex.value.trim();
      if (/^#[0-9a-fA-F]{6}$/.test(v) && inpLayerColor) {
        inpLayerColor.value = v.toLowerCase();
        updateLayerModalPreview();
      }
    });
  }
  if (chkLayerAuto) {
    chkLayerAuto.addEventListener('change', updateLayerModalPreview);
  }
  if (inpLayerName) {
    inpLayerName.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        confirmLayerModal();
      }
    });
  }

  // Controles de Grid y Snaps
  document.getElementById('gridSizeSelect').addEventListener('change', e => {
    state.gridSize = parseFloat(e.target.value);
  });

  document.getElementById('btnSnapGrid').addEventListener('click', toggleSnapGrid);
  document.getElementById('btnSnapEnds').addEventListener('click', toggleSnapEnds);
  document.getElementById('btnOrtho').addEventListener('click', toggleOrtho);
  document.getElementById('btnShowDims').addEventListener('click', () => {
    state.showDims = !state.showDims;
    document.getElementById('btnShowDims').classList.toggle('active', state.showDims);
  });
  document.getElementById('btnGridTheme').addEventListener('click', () => {
    state.gridTheme = state.gridTheme === 'light' ? 'dark' : 'light';
    const isLight = state.gridTheme === 'light';
    canvasContainer.classList.toggle('light-grid', isLight);
    const btn = document.getElementById('btnGridTheme');
    btn.classList.toggle('active', isLight);
    btn.innerHTML = isLight
      ? msIcon('dark_mode')
      : msIcon('light_mode');
    btn.title = isLight
      ? 'Cambiar fondo de cuadrícula a Tema Oscuro'
      : 'Cambiar fondo de cuadrícula a Tema Blanco';
    showToast(isLight ? '☀️ Fondo de cuadrícula cambiado a Tema Blanco' : '🌙 Fondo de cuadrícula cambiado a Tema Oscuro');
  });

  // Botones de edición
  document.getElementById('btnSelectAll').addEventListener('click', selectAllEntities);
  document.getElementById('btnRotateSel').addEventListener('click', () => rotateSelection(90));
  document.getElementById('btnMirrorH').addEventListener('click', () => mirrorSelection('H'));
  document.getElementById('btnMirrorV').addEventListener('click', () => mirrorSelection('V'));
  document.getElementById('btnExplodeBlock').addEventListener('click', explodeSelectedBlocks);
  document.getElementById('btnDeleteSel').addEventListener('click', deleteSelectedEntities);
  document.getElementById('btnUndo').addEventListener('click', undo);
  document.getElementById('btnRedo').addEventListener('click', redo);

  document.getElementById('btnCenterView').addEventListener('click', () => {
    state.camX = 5.0;
    state.camY = 4.0;
    state.pixelsPerMeter = 70;
    updateStatusUI();
  });

  document.getElementById('btnClearCanvas').addEventListener('click', () => {
    if (confirm('¿Seguro que deseas borrar todas las líneas del plano actual? (Tus bloques guardados NO se borrarán)')) {
      state.entities = [];
      state.selectedIds.clear();
      state.lastActiveTableGroupId = null;
      state.lastActiveTableRowY = null;
      if (state.workspaceMode === 'vista') {
        state.vistaCajetin.visible = false;
        state.vistaCajetinDismissed = true;
        saveVistaCajetinToStorage();
        updateVistaCajetinUIState();
      }
      pushHistory();
      updateVistaTableQuickBarUI();
    }
  });

  // Crear Bloque
  const btnCreateBlockEl = document.getElementById('btnCreateBlock');
  if (btnCreateBlockEl) {
    btnCreateBlockEl.addEventListener('click', () => {
      hideToolHoverTooltip();
      openCreateBlockModal();
    });
    btnCreateBlockEl.addEventListener('mouseenter', () => scheduleToolHoverTooltip(btnCreateBlockEl, 2000));
    btnCreateBlockEl.addEventListener('mouseleave', hideToolHoverTooltip);
    btnCreateBlockEl.addEventListener('mousedown', hideToolHoverTooltip);
  }
  document.getElementById('btnCancelBlock').addEventListener('click', () => {
    document.getElementById('modalBlock').classList.remove('open');
  });
  document.getElementById('btnSaveBlockConfirm').addEventListener('click', confirmCreateBlock);

  // Editar / Eliminar Bloque (al hacer clic derecho sobre un bloque de la lista)
  document.getElementById('btnCancelEditBlock').addEventListener('click', () => {
    document.getElementById('modalEditBlock').classList.remove('open');
    state.editingBlockId = null;
  });
  document.getElementById('btnSaveEditBlockConfirm').addEventListener('click', confirmEditBlock);
  document.getElementById('btnDeleteBlockFromModal').addEventListener('click', deleteBlockFromModal);
  document.getElementById('inputEditBlockName').addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      confirmEditBlock();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      document.getElementById('modalEditBlock').classList.remove('open');
      state.editingBlockId = null;
    }
  });

  // Importar / Pegar DWG / DXF de AutoCAD
  document.getElementById('btnImportDXF').addEventListener('click', openImportDXFModal);
  document.getElementById('btnCancelImportDXF').addEventListener('click', () => {
    document.getElementById('modalImportDXF').classList.remove('open');
  });
  document.getElementById('btnChooseDXFFile').addEventListener('click', () => {
    document.getElementById('fileInputDXF').click();
  });
  document.getElementById('fileInputDXF').addEventListener('change', e => {
    const file = e.target.files[0];
    if (!file) return;
    readDXFFileIntoImportModal(file);
    e.target.value = '';
  });
  const txtDxfPaste = document.getElementById('textareaDXFPaste');
  if (txtDxfPaste) {
    txtDxfPaste.addEventListener('input', () => {
      if (state.pendingDwgImport) {
        state.pendingDwgImport = null;
        const dwgRow = document.getElementById('rowDWGSkipHiddenLayers');
        if (dwgRow) dwgRow.style.display = 'none';
      }
      updateImportDXFModalPreview();
    });
  }
  ['selectDXFScale', 'chkDXFFitToVistaSheet', 'selectDXFTargetLayer'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('change', updateImportDXFModalPreview);
  });
  const chkDwgSkip = document.getElementById('chkDWGSkipHiddenLayers');
  if (chkDwgSkip) {
    chkDwgSkip.addEventListener('change', () => {
      if (state.pendingDwgImport && state.pendingDwgImport.db) {
        state.pendingDwgImport.generatedDxfText = convertDwgDatabaseToModelSpaceDXF(state.pendingDwgImport.db, {
          skipHiddenLayers: Boolean(chkDwgSkip.checked)
        });
      }
      updateImportDXFModalPreview();
    });
  }
  document.getElementById('btnConfirmImportDXF').addEventListener('click', confirmImportDXFFromModal);

  // Evitar que Chrome abra el archivo como texto si se suelta fuera del lienzo y soportar Drag & Drop (.ple directo / .json / .dxf)
  const handleDropEvent = e => {
    const dt = e && e.dataTransfer;
    if (!dt) return;
    const fallbackFile = (dt.files && dt.files.length > 0) ? dt.files[0] : null;
    const firstItem = (dt.items && dt.items.length > 0) ? dt.items[0] : null;
    const handlePromise = (firstItem && firstItem.kind === 'file' && typeof firstItem.getAsFileSystemHandle === 'function')
      ? firstItem.getAsFileSystemHandle().catch(() => null)
      : null;
    if (!fallbackFile && !handlePromise) return;
    e.preventDefault();
    e.stopPropagation();
    (async () => {
      if (handlePromise) {
        const handle = await handlePromise;
        if (handle && handle.kind === 'file' && (handle.name || '').toLowerCase().endsWith('.ple')) {
          await openPleFromDiskHandle(handle, true);
          return;
        }
      }
      if (fallbackFile) {
        await handleDroppedFile(fallbackFile);
      }
    })().catch(() => { });
  };
  window.addEventListener('dragover', e => {
    e.preventDefault();
  });
  window.addEventListener('drop', handleDropEvent);
  canvasContainer.addEventListener('dragover', e => {
    e.preventDefault();
  });
  canvasContainer.addEventListener('drop', handleDropEvent);

  // Soportar Pegar con Ctrl+V directamente en el plano o activar Pegar Dibujo Vectorial en Vista
  window.addEventListener('paste', e => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;
    if (state.workspaceMode === 'vista' && ensureVectorClipboardReady(true)) {
      e.preventDefault();
      setTool('vistaPaste');
      showToast('📋 Mueve el cursor sobre la hoja y haz clic para pegar el dibujo vectorial');
      return;
    }
    const clipText = (e.clipboardData || window.clipboardData).getData('text');
    if (clipText && clipText.trim().length > 0) {
      const count = insertParsedVectorsIntoScene(clipText, 'auto', 'center-view');
      if (count > 0) {
        e.preventDefault();
      }
    }
  });

  // Exportación AutoCAD (.DXF, .SCR y Portapapeles)
  document.getElementById('btnExportDXF').addEventListener('click', openExportDXFModal);
  document.getElementById('btnCancelExportDXF').addEventListener('click', () => {
    document.getElementById('modalExportDXF').classList.remove('open');
  });
  document.getElementById('btnConfirmExportDXF').addEventListener('click', () => {
    const opts = getExportDXFModalOptions();
    saveExportDXFPrefs(opts);
    document.getElementById('modalExportDXF').classList.remove('open');
    exportToDXF(opts);
  });
  ['selectExportDXFUnit', 'selectExportDXFBlockMode', 'chkExportDXFUniqueBlocks', 'chkExportDXFZeroOrigin', 'selectExportDXFVersion'].forEach(elId => {
    const el = document.getElementById(elId);
    if (el) el.addEventListener('change', updateExportDXFModalSummary);
  });
  document.getElementById('modalExportDXF').addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      document.getElementById('btnConfirmExportDXF').click();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      document.getElementById('modalExportDXF').classList.remove('open');
    }
  });
  document.getElementById('btnExportSCR').addEventListener('click', exportToSCR);
  document.getElementById('btnCopyAutoCAD').addEventListener('click', copyAutoCADScriptToClipboard);

  // Guardar / Abrir Proyecto y Bloques
  document.getElementById('btnNewProject').addEventListener('click', newProject);
  document.getElementById('btnSaveProject').addEventListener('click', () => saveProjectJSON(false));
  const btnSaveAsProject = document.getElementById('btnSaveAsProject');
  if (btnSaveAsProject) btnSaveAsProject.addEventListener('click', () => saveProjectJSON(true));
  const btnExportProjectJSON = document.getElementById('btnExportProjectJSON');
  if (btnExportProjectJSON) btnExportProjectJSON.addEventListener('click', () => exportCurrentProjectJSONFile());
  setupGoogleDriveEvents();
  document.getElementById('btnCancelSaveProject').addEventListener('click', () => {
    document.getElementById('modalSaveProject').classList.remove('open');
    state.saveModalIsSaveAs = false;
  });
  document.getElementById('btnConfirmSaveProject').addEventListener('click', confirmSaveProjectModal);
  document.getElementById('inputSaveProjectName').addEventListener('keydown', ev => {
    if (ev.key === 'Enter') {
      ev.preventDefault();
      confirmSaveProjectModal();
    } else if (ev.key === 'Escape') {
      ev.preventDefault();
      document.getElementById('modalSaveProject').classList.remove('open');
      state.saveModalIsSaveAs = false;
    }
  });
  document.getElementById('btnLoadProject').addEventListener('click', openProjectJSON);
  const btnCloseOpenProject = document.getElementById('btnCloseOpenProject');
  if (btnCloseOpenProject) {
    btnCloseOpenProject.addEventListener('click', () => {
      document.getElementById('modalOpenProject').classList.remove('open');
    });
  }
  const btnImportProjectFromPC = document.getElementById('btnImportProjectFromPC');
  if (btnImportProjectFromPC) {
    btnImportProjectFromPC.addEventListener('click', async () => {
      const picked = await PLEStorage.pickOpenPleFileHandle();
      if (picked && picked.supported) {
        if (!picked.cancelled && picked.handle) {
          await openPleFromDiskHandle(picked.handle, true);
        }
        return;
      }
      const inp = document.getElementById('fileInputProject');
      if (inp) inp.click();
    });
  }
  const modalOpenProject = document.getElementById('modalOpenProject');
  if (modalOpenProject) {
    modalOpenProject.addEventListener('click', ev => {
      if (ev.target === modalOpenProject) modalOpenProject.classList.remove('open');
    });
  }
  document.getElementById('fileInputProject').addEventListener('change', loadProjectJSON);
  const fileInputImageFrame = document.getElementById('fileInputImageFrame');
  if (fileInputImageFrame) {
    fileInputImageFrame.addEventListener('change', handleImageFrameFileSelected);
  }

  // Eventos del modal interactivo de Recorte y Rotación de imagen
  const modalCropImg = document.getElementById('modalCropImageFrame');
  const cropCanvasEl = document.getElementById('cropImageCanvas');
  const btnCropCCW = document.getElementById('btnCropRotCCW');
  const btnCropCW = document.getElementById('btnCropRotCW');
  const rangeCropAng = document.getElementById('rangeCropAngle');
  const inputCropAng = document.getElementById('inputCropAngle');
  const btnCropAngZero = document.getElementById('btnCropAngleZero');
  const selCropAspect = document.getElementById('selectCropAspect');
  const btnResetCrop = document.getElementById('btnResetCropImage');
  const btnCancelCrop = document.getElementById('btnCancelCropImage');
  const btnApplyCrop = document.getElementById('btnApplyCropImage');

  if (modalCropImg) {
    modalCropImg.addEventListener('click', e => {
      if (e.target === modalCropImg) closeCropImageFrameModal();
    });
  }
  if (cropCanvasEl) {
    cropCanvasEl.addEventListener('pointerdown', onCropModalPointerDown);
    cropCanvasEl.addEventListener('pointermove', onCropModalPointerMove);
    cropCanvasEl.addEventListener('pointerup', onCropModalPointerUp);
    cropCanvasEl.addEventListener('pointercancel', onCropModalPointerUp);
  }
  if (btnCropCCW) btnCropCCW.addEventListener('click', () => rotateCropModalBy90(-90));
  if (btnCropCW) btnCropCW.addEventListener('click', () => rotateCropModalBy90(90));
  if (rangeCropAng) rangeCropAng.addEventListener('input', e => setCropModalAngle(e.target.value));
  if (inputCropAng) {
    inputCropAng.addEventListener('change', e => setCropModalAngle(e.target.value));
    inputCropAng.addEventListener('keydown', e => {
      if (e.key === 'Enter') {
        e.preventDefault();
        setCropModalAngle(inputCropAng.value);
      }
    });
  }
  if (btnCropAngZero) btnCropAngZero.addEventListener('click', () => setCropModalAngle(0));
  if (selCropAspect) {
    selCropAspect.addEventListener('change', e => {
      imgCropModalState.aspectMode = e.target.value || 'free';
      const targetRatio = getCropModalTargetAspectRatio();
      if (targetRatio) {
        const { rotW, rotH } = getRotatedImageDimensions(imgCropModalState.natW, imgCropModalState.natH, imgCropModalState.rotDeg);
        imgCropModalState.crop = fitCropBoxToAspectRatio(imgCropModalState.crop, targetRatio, rotW, rotH);
      }
      renderCropImageModalCanvas();
    });
  }
  if (btnResetCrop) btnResetCrop.addEventListener('click', resetCropImageModal);
  if (btnCancelCrop) btnCancelCrop.addEventListener('click', closeCropImageFrameModal);
  if (btnApplyCrop) btnApplyCrop.addEventListener('click', applyCropImageModal);

  document.getElementById('btnExportBlocks').addEventListener('click', exportBlocksJSON);
  document.getElementById('btnImportBlocks').addEventListener('click', () => {
    document.getElementById('fileInputBlocks').click();
  });
  document.getElementById('btnClearBlocks').addEventListener('click', clearAllBlocksWithConfirm);
  document.getElementById('fileInputBlocks').addEventListener('change', importBlocksJSON);

  // Entrada numérica directa de distancia mientras dibujas línea o círculo
  dynamicDistInput.addEventListener('keydown', e => {
    if (e.key === 'Enter') {
      e.preventDefault();
      applyTypedDistance();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      state.drawPoints = [];
      state.scaleBasePoint = null;
      hideDynamicInput();
      refreshSnappedWorld();
    }
  });

  // Atajos de teclado globales y detección de Ctrl / Alt en vivo
  window.addEventListener('keydown', onGlobalKeyDown);
  window.addEventListener('keyup', e => {
    if (e.code === 'Space') state.spacePressed = false;
    const prevCtrlAlt = state.ctrlOrAltPressed;
    const prevCtrl = state.ctrlPressed;
    state.ctrlPressed = Boolean(e.ctrlKey);
    state.ctrlOrAltPressed = Boolean(e.ctrlKey || e.altKey);
    if (prevCtrlAlt !== state.ctrlOrAltPressed || prevCtrl !== state.ctrlPressed) {
      refreshSnappedWorld();
    }
  });
  window.addEventListener('blur', () => {
    state.ctrlPressed = false;
    state.ctrlOrAltPressed = false;
    state.spacePressed = false;
    hideBlockHoverTooltip();
  });
}

function onCanvasMouseDown(e) {
  closeBoardCircuitPicker();
  if (state.editingInlineCellId) {
    closeInlineCellEditor(true);
    pushHistory();
  }
  state.ctrlPressed = Boolean(e.ctrlKey);
  state.ctrlOrAltPressed = Boolean(e.ctrlKey || e.altKey);
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  // Botón central (rueda) o herramienta Pan -> Paneo
  if (e.button === 1 || state.activeTool === 'pan' || state.spacePressed) {
    state.isPanning = true;
    state.panStartScreen = { x: sx, y: sy };
    state.panStartCam = { x: state.camX, y: state.camY };
    return;
  }

  // Modo selector de celda para vincular una casilla de texto
  if (state.cellLinkPicker) {
    if (e.button === 0) {
      const pickedCell = typeof findTableCellAtPoint === 'function'
        ? findTableCellAtPoint(state.mouseWorld.x, state.mouseWorld.y, state.cellLinkPicker.targetTextId)
        : null;
      if (pickedCell) {
        completeCellLinkPicker(pickedCell);
      } else {
        showToast('Haz clic sobre una celda de tabla (o pulsa Esc para cancelar)', 'table_chart');
      }
    }
    return;
  }

  const isMacCtrlMoveCopyClick = e.button === 2 && e.ctrlKey && (state.activeTool === 'copy' || state.activeTool === 'move') && Boolean(state.moveBasePoint);
  if (e.button !== 0 && !isMacCtrlMoveCopyClick) return;

  refreshSnappedWorld();
  const cur = state.snappedWorld;

  // 1) SELECCIONAR (Y MOVER DIRECTAMENTE POR VÉRTICE O POR CUERPO SIN PULSAR "M")
  if (state.activeTool === 'select') {
    const isAdditiveSelect = Boolean(e.shiftKey || e.ctrlKey || e.metaKey);

    // Caso 0 (estilo AutoCAD): Si ya se fijó la primera esquina de la caja de selección con un clic previo,
    // este segundo clic cierra el área y selecciona los elementos contenidos o cruzados.
    if (state.selectionBox && state.selectionBox.awaitSecondClick) {
      const b = state.selectionBox;
      b.x2 = state.mouseWorld.x;
      b.y2 = state.mouseWorld.y;
      state.selectionBox = null;
      if (Math.hypot(b.x2 - b.x1, b.y2 - b.y1) * state.pixelsPerMeter > 4) {
        selectEntitiesInBox(b.x1, b.y1, b.x2, b.y2, b.additive || isAdditiveSelect);
      }
      updateStatusUI();
      updateVistaTableQuickBarUI();
      return;
    }

    // Caso A: Si ya teníamos un vértice activo en movimiento (tras haber hecho clic en el vértice y soltado),
    // este nuevo clic fija la posición final donde quedará ese vértice junto con todo el objeto seleccionado
    // (o estira el extremo / radio si es un vector individual de símbolo en Tabla Simbología).
    if (state.gripMoveBase) {
      if (state.gripMoveBase.stretchArrowId) {
        const arrowEnt = state.entities.find(el => el.id === state.gripMoveBase.stretchArrowId && el.type === 'arrow');
        if (arrowEnt) {
          const nx1 = state.gripMoveBase.stretchEnd === 1 ? roundCoord(cur.x) : arrowEnt.x1;
          const ny1 = state.gripMoveBase.stretchEnd === 1 ? roundCoord(cur.y) : arrowEnt.y1;
          const nx2 = state.gripMoveBase.stretchEnd === 2 ? roundCoord(cur.x) : arrowEnt.x2;
          const ny2 = state.gripMoveBase.stretchEnd === 2 ? roundCoord(cur.y) : arrowEnt.y2;
          if (Math.hypot(nx2 - nx1, ny2 - ny1) > 0.0005) {
            arrowEnt.x1 = nx1;
            arrowEnt.y1 = ny1;
            arrowEnt.x2 = nx2;
            arrowEnt.y2 = ny2;
            pushHistory();
            showToast('✏️ Longitud de flecha actualizada');
          }
        }
      } else if (state.gripMoveBase.stretchLineId) {
        const lineEnt = state.entities.find(el => el.id === state.gripMoveBase.stretchLineId && el.type === 'line');
        if (lineEnt) {
          if (state.gripMoveBase.stretchEnd === 1) {
            lineEnt.x1 = roundCoord(cur.x);
            lineEnt.y1 = roundCoord(cur.y);
          } else {
            lineEnt.x2 = roundCoord(cur.x);
            lineEnt.y2 = roundCoord(cur.y);
          }
          pushHistory();
          showToast('✏️ Extremo de línea del símbolo actualizado');
        }
      } else if (state.gripMoveBase.resizeCircleId) {
        const circEnt = state.entities.find(el => el.id === state.gripMoveBase.resizeCircleId && el.type === 'circle');
        if (circEnt) {
          const newR = roundCoord(Math.max(0.05, Math.hypot(cur.x - circEnt.cx, cur.y - circEnt.cy)));
          circEnt.r = newR;
          pushHistory();
          showToast('⭕ Radio del círculo del símbolo actualizado');
        }
      } else if (state.gripMoveBase.resizeEllipseId) {
        const elEnt = state.entities.find(el => el.id === state.gripMoveBase.resizeEllipseId && el.type === 'ellipse');
        if (elEnt) {
          const rotRad = ((elEnt.rotation || 0) * Math.PI) / 180;
          const cos = Math.cos(rotRad), sin = Math.sin(rotRad);
          const dx = cur.x - elEnt.cx, dy = cur.y - elEnt.cy;
          if (state.gripMoveBase.resizeEllipseAxis === 'rx') {
            elEnt.rx = roundCoord(Math.max(0.0005, Math.abs(dx * cos + dy * sin) || Math.hypot(dx, dy)));
          } else {
            elEnt.ry = roundCoord(Math.max(0.0005, Math.abs(-dx * sin + dy * cos) || Math.hypot(dx, dy)));
          }
          pushHistory();
          showToast('✏️ Semieje de la elipse actualizado');
        }
      } else if (state.gripMoveBase.stretchArcId) {
        const arcEnt = state.entities.find(el => el.id === state.gripMoveBase.stretchArcId && el.type === 'arc');
        if (arcEnt) {
          if (state.gripMoveBase.stretchArcPt === 'p1') {
            arcEnt.x1 = roundCoord(cur.x);
            arcEnt.y1 = roundCoord(cur.y);
          } else if (state.gripMoveBase.stretchArcPt === 'pm') {
            arcEnt.mx = roundCoord(cur.x);
            arcEnt.my = roundCoord(cur.y);
          } else {
            arcEnt.x2 = roundCoord(cur.x);
            arcEnt.y2 = roundCoord(cur.y);
          }
          pushHistory();
          showToast('✏️ Arco actualizado');
        }
      } else {
        const dx = roundCoord(cur.x - state.gripMoveBase.x);
        const dy = roundCoord(cur.y - state.gripMoveBase.y);
        if (Math.hypot(dx, dy) > 0.00005) {
          for (const ent of state.entities) {
            if (!state.selectedIds.has(ent.id)) continue;
            translateEntityByOffset(ent, dx, dy);
          }
          pushHistory();
          showToast('✥ Vértice y objeto colocados en la nueva posición');
        }
      }
      state.gripMoveBase = null;
      state.directBodyDrag = null;
      refreshSnappedWorld();
      return;
    }

    // Caso B: Si hay objetos seleccionados (sombreados) y el usuario toca uno de sus vértices (grip):
    // se activa el movimiento desde ese vértice. Al soltar el clic (mouseup), el vértice y todo el objeto
    // siguen moviéndose con el cursor hasta que el usuario haga clic en el punto destino.
    if (state.selectedIds.size > 0 && !isAdditiveSelect) {
      const hitGrip = findSelectedGripAtPoint(state.mouseWorld.x, state.mouseWorld.y);
      if (hitGrip) {
        let customGrip = null;
        if (state.selectedIds.size === 1) {
          const onlyId = Array.from(state.selectedIds)[0];
          const singleEnt = state.entities.find(el => el.id === onlyId);
          if (singleEnt && singleEnt.type === 'arrow') {
            const rect = canvas.getBoundingClientRect();
            const startSx = e.clientX - rect.left;
            const startSy = e.clientY - rect.top;
            if (Math.hypot(hitGrip.x - singleEnt.x1, hitGrip.y - singleEnt.y1) < 1e-3) {
              customGrip = { x: singleEnt.x2, y: singleEnt.y2, gripX: hitGrip.x, gripY: hitGrip.y, stretchArrowId: singleEnt.id, stretchEnd: 1, startSx, startSy };
            } else if (Math.hypot(hitGrip.x - singleEnt.x2, hitGrip.y - singleEnt.y2) < 1e-3) {
              customGrip = { x: singleEnt.x1, y: singleEnt.y1, gripX: hitGrip.x, gripY: hitGrip.y, stretchArrowId: singleEnt.id, stretchEnd: 2, startSx, startSy };
            }
          } else if (singleEnt && singleEnt.isSymbolGraphic && singleEnt.type === 'line') {
            if (Math.hypot(hitGrip.x - singleEnt.x1, hitGrip.y - singleEnt.y1) < 1e-3) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, stretchLineId: singleEnt.id, stretchEnd: 1 };
            } else if (Math.hypot(hitGrip.x - singleEnt.x2, hitGrip.y - singleEnt.y2) < 1e-3) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, stretchLineId: singleEnt.id, stretchEnd: 2 };
            }
          } else if (singleEnt && singleEnt.isSymbolGraphic && singleEnt.type === 'circle') {
            if (Math.hypot(hitGrip.x - singleEnt.cx, hitGrip.y - singleEnt.cy) > 1e-3) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, resizeCircleId: singleEnt.id };
            }
          } else if (singleEnt && singleEnt.type === 'ellipse') {
            const matchedQ = getEllipseQuadrants(singleEnt).find(q => Math.hypot(hitGrip.x - q.x, hitGrip.y - q.y) < 1e-3);
            if (matchedQ) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, resizeEllipseId: singleEnt.id, resizeEllipseAxis: matchedQ.axis };
            }
          } else if (singleEnt && singleEnt.type === 'arc') {
            if (Math.hypot(hitGrip.x - singleEnt.x1, hitGrip.y - singleEnt.y1) < 1e-3) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, stretchArcId: singleEnt.id, stretchArcPt: 'p1' };
            } else if (Math.hypot(hitGrip.x - singleEnt.mx, hitGrip.y - singleEnt.my) < 1e-3) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, stretchArcId: singleEnt.id, stretchArcPt: 'pm' };
            } else if (Math.hypot(hitGrip.x - singleEnt.x2, hitGrip.y - singleEnt.y2) < 1e-3) {
              customGrip = { x: hitGrip.x, y: hitGrip.y, stretchArcId: singleEnt.id, stretchArcPt: 'p2' };
            }
          }
        }
        state.gripMoveBase = customGrip || { x: hitGrip.x, y: hitGrip.y };
        state.directBodyDrag = null;
        refreshSnappedWorld();
        showToast(customGrip
          ? (customGrip.stretchArrowId
            ? '✏️ Ajustando línea de flecha: mueve el extremo para acortar o agrandar y haz clic o suelta'
            : (customGrip.stretchArcId
              ? '✏️ Ajustando punto del arco: haz clic en la nueva posición'
              : (customGrip.resizeEllipseId
                ? '✏️ Ajustando semieje de la elipse: haz clic para fijarlo'
                : (customGrip.stretchLineId
                  ? '✏️ Estirando extremo de línea del símbolo: haz clic en la nueva posición'
                  : '⭕ Ajustando radio del círculo del símbolo: haz clic para fijarlo'))))
          : '📍 Vértice activo: puedes soltar el clic, mover el ratón y hacer clic donde quieras ubicarlo');
        return;
      }
    }

    // Caso B-bis: Incluso si la flecha aún no estaba seleccionada, tocar cualquiera de los extremos de su línea
    // selecciona la flecha y activa el estiramiento directo para acortar o agrandar la línea al instante.
    if (!isAdditiveSelect) {
      const arrowEndHit = findArrowEndHandleAtPoint(state.mouseWorld.x, state.mouseWorld.y);
      if (arrowEndHit) {
        state.selectedIds.clear();
        state.selectedIds.add(arrowEndHit.ent.id);
        state.lastActiveTableGroupId = null;
        state.lastActiveTableRowY = null;
        state.gripMoveBase = {
          x: arrowEndHit.anchorX,
          y: arrowEndHit.anchorY,
          gripX: arrowEndHit.x,
          gripY: arrowEndHit.y,
          stretchArrowId: arrowEndHit.ent.id,
          stretchEnd: arrowEndHit.stretchEnd,
          startSx: sx,
          startSy: sy
        };
        state.directBodyDrag = null;
        refreshSnappedWorld();
        updateVistaTableQuickBarUI();
        showToast('✏️ Ajustando línea de flecha: mueve el extremo para acortar o agrandar y haz clic o suelta');
        return;
      }
    }

    // Caso C: Clic sobre el cuerpo de un objeto (seleccionarlo y permitir moverlo directamente arrastrándolo sin pulsar M)
    const hit = findEntityAtPoint(state.mouseWorld.x, state.mouseWorld.y);
    if (hit) {
      const boardRowHit = (!e.altKey && typeof getVistaBoardRowAtEntity === 'function')
        ? getVistaBoardRowAtEntity(hit)
        : null;
      const groupMembers = boardRowHit
        ? boardRowHit.row.cells.map(c => c.id)
        : ((hit.groupId && !e.altKey) ? getTableGroupAllMemberIds(hit.groupId) : [hit.id]);

      const hitTableGroup = hit.groupId || hit.parentTableGroupId || null;
      if (hitTableGroup) {
        state.lastActiveTableGroupId = hitTableGroup;
        if (boardRowHit) {
          state.lastActiveTableRowY = roundCoord((boardRowHit.row.bottomY + boardRowHit.row.topY) * 0.5);
        } else if (hit.cellBox) {
          state.lastActiveTableRowY = roundCoord(hit.cellBox.y + hit.cellBox.h * 0.5);
        } else {
          const cp = getEntityCenterPoint(hit);
          state.lastActiveTableRowY = cp ? roundCoord(cp.y) : roundCoord(state.mouseWorld.y);
        }
      } else {
        state.lastActiveTableGroupId = null;
        state.lastActiveTableRowY = null;
      }

      if (isAdditiveSelect && !boardRowHit) {
        const alreadySelected = state.selectedIds.has(hit.id);
        for (const gid of groupMembers) {
          if (alreadySelected) state.selectedIds.delete(gid);
          else state.selectedIds.add(gid);
        }
      } else {
        if (boardRowHit || !state.selectedIds.has(hit.id)) {
          state.selectedIds.clear();
          for (const gid of groupMembers) {
            state.selectedIds.add(gid);
          }
        }
        // Permitir arrastrar directamente el objeto o grupo seleccionado sin usar el botón Mover ni la tecla M
        state.directBodyDrag = {
          x: cur.x,
          y: cur.y,
          startSx: sx,
          startSy: sy,
          isDragging: false
        };
      }
      updateStatusUI();
      updateVistaTableQuickBarUI();
    } else {
      const symCellHit = (!e.altKey && !isAdditiveSelect && state.workspaceMode === 'vista' && typeof findVistaSymbolsCellAtPoint === 'function')
        ? findVistaSymbolsCellAtPoint(state.mouseWorld.x, state.mouseWorld.y)
        : null;
      if (symCellHit && symCellHit.row && symCellHit.row.descCell) {
        state.selectedIds.clear();
        state.selectedIds.add(symCellHit.row.descCell.id);
        state.lastActiveTableGroupId = symCellHit.info.groupId;
        state.lastActiveTableRowY = roundCoord((symCellHit.row.bottomY + symCellHit.row.topY) * 0.5);
        state.directBodyDrag = {
          x: cur.x,
          y: cur.y,
          startSx: sx,
          startSy: sy,
          isDragging: false
        };
        updateStatusUI();
        updateVistaTableQuickBarUI();
        return;
      }
      // Iniciar caja de selección
      if (!isAdditiveSelect) {
        state.selectedIds.clear();
        state.lastActiveTableGroupId = null;
        state.lastActiveTableRowY = null;
      }
      state.selectionBox = {
        x1: state.mouseWorld.x,
        y1: state.mouseWorld.y,
        x2: state.mouseWorld.x,
        y2: state.mouseWorld.y,
        additive: isAdditiveSelect,
        awaitSecondClick: false
      };
      updateStatusUI();
      updateVistaTableQuickBarUI();
    }
    return;
  }

  // 1b) CALCULADOR DE DISTANCIA DE CABLE (PLANO)
  if (state.activeTool === 'cableCalc' && state.workspaceMode === 'plano') {
    const isAdditive = Boolean(e.shiftKey || e.ctrlKey || e.metaKey);
    handleCableCalcCanvasClick(state.mouseWorld.x, state.mouseWorld.y, isAdditive);
    return;
  }

  // 2) LÍNEA CONTINUA
  if (state.activeTool === 'line') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
    } else {
      const prev = state.drawPoints[state.drawPoints.length - 1];
      if (Math.hypot(cur.x - prev.x, cur.y - prev.y) > 0.0005) {
        const newLine = {
          id: uid(),
          type: 'line',
          x1: prev.x,
          y1: prev.y,
          x2: cur.x,
          y2: cur.y,
          layer: state.activeLayer
        };
        attachNewEntityToSymbolsTableIfInside(newLine);
        state.entities.push(newLine);
        state.drawPoints.push({ x: cur.x, y: cur.y });
        pushHistory();
        updateVistaTableQuickBarUI();
      }
    }
    return;
  }

  // 2a-bis) FLECHA CON PUNTA RELLENA (CLIC 1 = COLA / INICIO DE LÍNEA, CLIC 2 = PUNTA DE FLECHA)
  if (state.activeTool === 'arrow') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
    } else {
      const start = state.drawPoints[0];
      if (Math.hypot(cur.x - start.x, cur.y - start.y) > 0.0005) {
        const newArrow = {
          id: uid(),
          type: 'arrow',
          x1: roundCoord(start.x),
          y1: roundCoord(start.y),
          x2: roundCoord(cur.x),
          y2: roundCoord(cur.y),
          headLen: roundCoord(getDefaultArrowHeadLen()),
          headRatio: 0.34,
          layer: state.activeLayer
        };
        attachNewEntityToSymbolsTableIfInside(newArrow);
        state.entities.push(newArrow);
        state.drawPoints = [];
        state.selectedIds.clear();
        state.selectedIds.add(newArrow.id);
        pushHistory();
        setTool('select');
        updateVistaTableQuickBarUI();
        showToast('✅ Flecha colocada (toca o arrastra cualquier extremo verde para alargar o acortar la línea)');
      }
    }
    return;
  }

  // 2a-ter) ARCO DE 3 PUNTOS (1: INICIO -> 2: PUNTO INTERMEDIO -> 3: FIN)
  if (state.activeTool === 'arc') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
      showToast('📍 Arco (1/3): Punto inicial fijado. Haz clic en el punto intermedio sobre el arco.');
    } else if (state.drawPoints.length === 1) {
      const p1 = state.drawPoints[0];
      if (Math.hypot(cur.x - p1.x, cur.y - p1.y) > 0.0005) {
        state.drawPoints.push({ x: cur.x, y: cur.y });
        showToast('📍 Arco (2/3): Punto intermedio fijado. Haz clic en el punto final.');
      }
    } else {
      const p1 = state.drawPoints[0];
      const pm = state.drawPoints[1];
      if (Math.hypot(cur.x - p1.x, cur.y - p1.y) > 0.0005 && Math.hypot(cur.x - pm.x, cur.y - pm.y) > 0.0005) {
        const newArc = {
          id: uid(),
          type: 'arc',
          x1: roundCoord(p1.x),
          y1: roundCoord(p1.y),
          mx: roundCoord(pm.x),
          my: roundCoord(pm.y),
          x2: roundCoord(cur.x),
          y2: roundCoord(cur.y),
          strokeWidth: DEFAULT_ARC_STROKE_WIDTH,
          layer: state.activeLayer
        };
        attachNewEntityToSymbolsTableIfInside(newArc);
        state.entities.push(newArc);
        state.drawPoints = [];
        state.selectedIds.clear();
        state.selectedIds.add(newArc.id);
        pushHistory();
        setTool('select');
        updateVistaTableQuickBarUI();
        showToast('✅ Arco creado. Usa la barra flotante para ajustar su grosor o mueve sus 3 puntos.');
      }
    }
    return;
  }

  // 2b) CÍRCULO (CENTRO-RADIO)
  if (state.activeTool === 'circle') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
    } else {
      const center = state.drawPoints[0];
      const r = roundCoord(Math.hypot(cur.x - center.x, cur.y - center.y));
      if (r > 0.0005) {
        const newCircle = {
          id: uid(),
          type: 'circle',
          cx: center.x,
          cy: center.y,
          r,
          layer: state.activeLayer
        };
        attachNewEntityToSymbolsTableIfInside(newCircle);
        state.entities.push(newCircle);
        state.drawPoints = [];
        pushHistory();
        updateVistaTableQuickBarUI();
      }
    }
    return;
  }

  // 2b-bis) ELIPSE (CENTRO -> SEMIEJE 1 -> SEMIEJE 2)
  if (state.activeTool === 'ellipse') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
      showToast('📍 Elipse (1/3): Centro fijado. Haz clic en el extremo del primer semieje.');
    } else if (state.drawPoints.length === 1) {
      const center = state.drawPoints[0];
      if (Math.hypot(cur.x - center.x, cur.y - center.y) > 0.0005) {
        state.drawPoints.push({ x: cur.x, y: cur.y });
        showToast('📍 Elipse (2/3): Primer semieje fijado. Haz clic para definir el segundo semieje.');
      }
    } else {
      const center = state.drawPoints[0];
      const axisEnd = state.drawPoints[1];
      const rx = roundCoord(Math.hypot(axisEnd.x - center.x, axisEnd.y - center.y));
      const ry = roundCoord(computeEllipseSecondRadius(center, axisEnd, cur));
      const rotDeg = roundCoord((((Math.atan2(axisEnd.y - center.y, axisEnd.x - center.x) * 180) / Math.PI) % 360 + 360) % 360);
      if (rx > 0.0005 && ry > 0.0005) {
        const newEllipse = {
          id: uid(),
          type: 'ellipse',
          cx: roundCoord(center.x),
          cy: roundCoord(center.y),
          rx,
          ry,
          rotation: rotDeg,
          layer: state.activeLayer
        };
        attachNewEntityToSymbolsTableIfInside(newEllipse);
        state.entities.push(newEllipse);
        state.drawPoints = [];
        pushHistory();
        updateVistaTableQuickBarUI();
        showToast('✅ Elipse creada');
      }
    }
    return;
  }

  // 2c) RELLENAR ÁREA CERRADA DE NEGRO (FILL)
  if (state.activeTool === 'fill') {
    fillClosedAreaAt(state.mouseWorld.x, state.mouseWorld.y);
    return;
  }

  // 2d) CABLEADO AUTOMÁTICO POR CATETOS (ELEMENTO 1 -> [VUELTAS OPCIONALES EN CUADRÍCULA] -> ELEMENTO 2)
  if (state.activeTool === 'wiring' || state.activeTool === 'wiring2') {
    if (state.drawPoints.length === 0) {
      const t1 = findWiringTargetAt(state.mouseWorld.x, state.mouseWorld.y);
      if (!t1) {
        showToast('⚠️ Paso 1: Haz clic sobre el primer elemento que deseas conectar');
        return;
      }
      state.drawPoints.push({ ...t1, x: t1.cx, y: t1.cy, kind: 'target' });
      updateStatusUI();
      showToast('📍 Elemento 1 seleccionado. Clic en el 2do elemento para conectar, o en la cuadrícula para dar una vuelta.');
    } else {
      const t1 = state.drawPoints[0];
      const t2 = findWiringTargetAt(state.mouseWorld.x, state.mouseWorld.y);
      if (t2) {
        if (t2.entityId && t1.entityId && t2.entityId === t1.entityId) {
          showToast('⚠️ Selecciona un segundo elemento diferente al primero (o haz clic en la cuadrícula para dar una vuelta)');
          return;
        }
        const cornerR = getWiringCornerRadius();
        const cornerOrder = getActiveWiringCornerOrder();
        const rawVerts = buildWiringRawOrthoVerts(state.drawPoints, { x: t2.cx, y: t2.cy }, cornerOrder);
        const wirePts = computeWiringOrthoPolyline(rawVerts, t1, t2, getWiringGap(), cornerR);
        if (!wirePts || wirePts.length < 2) {
          showToast('⚠️ Los elementos están demasiado juntos para la separación actual. Reduce la "Separación al Bloque".');
          state.drawPoints = [];
          updateStatusUI();
          return;
        }
        const tickCount = state.wiringTickCount === 3 ? 3 : 2;
        state.entities.push({
          id: uid(),
          type: 'wiring',
          points: wirePts,
          fromEntityId: t1.entityId || null,
          toEntityId: t2.entityId || null,
          tickCount,
          tickScale: 1,
          dotRadius: getWiringDotRadius(),
          cornerRadius: cornerR,
          cornerOrder,
          layer: state.activeLayer
        });
        state.drawPoints = [];
        pushHistory();
        updateHudInstruction();
        updateStatusUI();
        showToast(`🔌 Cableado creado (${tickCount} líneas, R=${cornerR.toFixed(2)} m)`);
      } else {
        // Clic sobre la cuadrícula: fijar una vuelta del cable en este punto
        const lastPt = state.drawPoints[state.drawPoints.length - 1];
        if (Math.hypot(cur.x - lastPt.x, cur.y - lastPt.y) < 0.005) {
          return;
        }
        const segOrder = getActiveWiringCornerOrder();
        const segVerts = buildOrthoSegmentVerts(lastPt, cur, segOrder);
        if (segVerts.length === 0) return;
        const prevV = segVerts.length >= 2 ? segVerts[segVerts.length - 2] : lastPt;
        const incomingAxis = Math.abs(cur.x - prevV.x) >= Math.abs(cur.y - prevV.y) ? 'h' : 'v';
        const nextOrder = segOrder === 'direct' ? 'direct' : (incomingAxis === 'h' ? 'vh' : 'hv');
        state.drawPoints.push({
          x: cur.x,
          y: cur.y,
          kind: 'waypoint',
          segVerts,
          nextOrder
        });
        updateHudInstruction();
        updateStatusUI();
        const vueltas = state.drawPoints.length - 1;
        showToast(`↪️ Vuelta #${vueltas} fijada. Clic en el 2do elemento para cerrar o en la cuadrícula para otra vuelta (Backspace deshace).`);
      }
    }
    return;
  }

  // 2d-bis) REFERENCIA A TABLERO TA AUTOMÁTICA POR CATETOS (2 CLICS: ELEMENTO -> POSICIÓN DE TEXTO TA/N)
  if (state.activeTool === 'wiringBoard' || state.activeTool === 'wiringBoard2') {
    if (state.drawPoints.length === 0) {
      const t1 = findWiringTargetAt(state.mouseWorld.x, state.mouseWorld.y);
      state.activeWiringBoardAdjust = null;
      if (!t1) {
        showToast('⚠️ Paso 1: Haz clic sobre el elemento del cual sale la referencia al tablero');
        return;
      }
      state.drawPoints.push({ ...t1, x: t1.cx, y: t1.cy });
      const nextLbl = getNextBoardCircuitLabel();
      showToast(`📍 Elemento seleccionado. Haz clic donde quedará el texto ${nextLbl} (Tab / T invierte esquina).`);
    } else if (state.drawPoints.length === 1) {
      const t1 = state.drawPoints[0];
      if (Math.hypot(cur.x - t1.cx, cur.y - t1.cy) < 0.03) {
        showToast('⚠️ Elige un punto fuera del elemento para colocar el texto del circuito');
        return;
      }
      state.drawPoints.push({ x: cur.x, y: cur.y });
      commitWiringBoardEntity();
    }
    return;
  }

  // 2e) CASILLA DE TEXTO
  if (state.activeTool === 'text') {
    let txt = getTextContent().trim();
    if (!txt) {
      const asked = prompt('Escribe el texto a colocar en el plano:', 'TEXTO');
      if (!asked || !asked.trim()) return;
      txt = asked.trim();
      document.getElementById('textContentInput').value = txt;
    }
    const stFlags = typeof getTextStyleFlags === 'function' ? getTextStyleFlags() : { bold: false, italic: false };
    const newTextEnt = {
      id: uid(),
      type: 'text',
      x: cur.x,
      y: cur.y,
      text: txt,
      font: getTextFont(),
      height: getTextHeight(),
      rotation: getTextRotation(),
      layer: state.activeLayer
    };
    if (stFlags.bold) newTextEnt.bold = true;
    if (stFlags.italic) newTextEnt.italic = true;
    attachNewEntityToSymbolsTableIfInside(newTextEnt);
    state.entities.push(newTextEnt);
    pushHistory();
    updateVistaTableQuickBarUI();
    showToast(`🔤 Texto "${txt}" colocado en el plano (Doble clic para editar tamaño/fuente)`);
    return;
  }

  // 3) MURO DOBLE
  if (state.activeTool === 'wall') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
    } else {
      const prev = state.drawPoints[state.drawPoints.length - 1];
      const segs = buildDoubleWallSegments(prev.x, prev.y, cur.x, cur.y, getWallThickness());
      if (segs.length > 0) {
        segs.forEach(s => {
          state.entities.push({
            id: uid(),
            type: 'line',
            x1: s.x1,
            y1: s.y1,
            x2: s.x2,
            y2: s.y2,
            layer: state.activeLayer
          });
        });
        state.drawPoints.push({ x: cur.x, y: cur.y });
        pushHistory();
      }
    }
    return;
  }

  // 4) RECTÁNGULO / CUARTO
  if (state.activeTool === 'rect') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
    } else {
      const p1 = state.drawPoints[0];
      const p2 = cur;
      if (Math.abs(p2.x - p1.x) > 0.0005 && Math.abs(p2.y - p1.y) > 0.0005) {
        const coords = [
          { x1: p1.x, y1: p1.y, x2: p2.x, y2: p1.y },
          { x1: p2.x, y1: p1.y, x2: p2.x, y2: p2.y },
          { x1: p2.x, y1: p2.y, x2: p1.x, y2: p2.y },
          { x1: p1.x, y1: p2.y, x2: p1.x, y2: p1.y }
        ];
        coords.forEach(c => {
          const rectLine = {
            id: uid(),
            type: 'line',
            ...c,
            layer: state.activeLayer
          };
          attachNewEntityToSymbolsTableIfInside(rectLine);
          state.entities.push(rectLine);
        });
        state.drawPoints = [];
        pushHistory();
        updateVistaTableQuickBarUI();
      }
    }
    return;
  }

  // 5) RECORTAR SEGMENTOS (ESTILO AUTOCAD: CLIC O ARRASTRE SOBRE TRAMOS ENTRE INTERSECCIONES)
  if (state.activeTool === 'trim') {
    const trimmed = executeTrimAtPoint(state.mouseWorld.x, state.mouseWorld.y, { recordHistory: false });
    state.trimDragging = true;
    state.trimDragChanged = Boolean(trimmed);
    return;
  }

  // 5) MEDIR
  if (state.activeTool === 'measure') {
    if (state.drawPoints.length === 0) {
      state.drawPoints.push({ x: cur.x, y: cur.y });
    } else {
      const p1 = state.drawPoints[0];
      const d = Math.hypot(cur.x - p1.x, cur.y - p1.y);
      showToast(`📏 Distancia medida: ${d.toFixed(3)} m`);
      state.drawPoints = [];
    }
    return;
  }

  // 5b) COTA (OBJETO 1 -> OBJETO 2 -> ELEGIR ALEJAMIENTO DE LA COTA)
  if (state.activeTool === 'cota') {
    if (state.drawPoints.length === 0) {
      const t1 = findCotaTargetAt(state.mouseWorld.x, state.mouseWorld.y, true);
      if (!t1) {
        showToast('⚠️ Paso 1: Haz clic sobre el primer objeto del plano');
        return;
      }
      state.drawPoints.push({ ...t1, x: t1.cx, y: t1.cy });
      updateStatusUI();
      showToast('📐 Objeto 1 seleccionado (+ en centro). Ahora haz clic sobre el segundo objeto.');
    } else if (state.drawPoints.length === 1) {
      const t2 = findCotaTargetAt(state.mouseWorld.x, state.mouseWorld.y, true);
      if (!t2) {
        showToast('⚠️ Paso 2: Haz clic sobre el segundo objeto del plano');
        return;
      }
      const t1 = state.drawPoints[0];
      if (Math.hypot(t2.cx - t1.cx, t2.cy - t1.cy) < 1e-4) {
        showToast('⚠️ Selecciona un segundo objeto diferente al primero');
        return;
      }
      state.drawPoints.push({ ...t2, x: t2.cx, y: t2.cy });
      state.cotaHoverTarget = null;
      updateStatusUI();
      showToast('📐 Mueve el puntero para elegir qué tan alejada va la cota y haz clic para colocarla.');
    } else if (state.drawPoints.length === 2) {
      const t1 = state.drawPoints[0];
      const t2 = state.drawPoints[1];
      const groupId = 'grp_cota_' + uid();
      const built = buildCotaEntities(t1, t2, cur, state.activeLayer, groupId);
      if (built && built.entities.length > 0) {
        for (const ent of built.entities) {
          state.entities.push(ent);
        }
        state.drawPoints = [];
        pushHistory();
        updateStatusUI();
        showToast(`📐 Cota colocada (${built.label})`);
      } else {
        state.drawPoints = [];
      }
    }
    return;
  }

  // 6) MOVER O COPIAR SELECCIÓN
  if (state.activeTool === 'move' || state.activeTool === 'copy') {
    if (state.selectedIds.size === 0) {
      showToast('Primero selecciona uno o más elementos');
      setTool('select');
      return;
    }
    if (!state.moveBasePoint) {
      state.moveBasePoint = { x: cur.x, y: cur.y };
    } else {
      const dx = roundCoord(cur.x - state.moveBasePoint.x);
      const dy = roundCoord(cur.y - state.moveBasePoint.y);

      if (state.activeTool === 'move') {
        for (const ent of state.entities) {
          if (!state.selectedIds.has(ent.id)) continue;
          translateEntityByOffset(ent, dx, dy);
        }
        state.moveBasePoint = null;
        pushHistory();
        setTool('select');
      } else {
        // Copiar: permite pegar múltiples copias hasta pulsar Esc (remapeando groupId para que cotas y grupos copiados sean independientes)
        const selectedEnts = state.entities.filter(e => state.selectedIds.has(e.id));
        const groupIdMap = new Map();
        const mapCopiedGroupId = (oldGid) => {
          if (!oldGid) return oldGid;
          if (!groupIdMap.has(oldGid)) {
            const raw = String(oldGid);
            const prefMatch = raw.match(/^(grp_[a-z0-9]+_)/i);
            const prefix = prefMatch ? prefMatch[1] : 'grp_';
            groupIdMap.set(oldGid, prefix + uid());
          }
          return groupIdMap.get(oldGid);
        };
        // Pre-registrar todos los groupId presentes en la selección para preservar vínculos internos (ej. símbolos en tablas)
        for (const ent of selectedEnts) {
          if (ent.groupId) mapCopiedGroupId(ent.groupId);
        }
        const newIds = new Set();
        const copiedIdMap = new Map();
        const createdCopies = [];
        for (const ent of selectedEnts) {
          const copyEnt = JSON.parse(JSON.stringify(ent));
          copyEnt.id = uid();
          copiedIdMap.set(ent.id, copyEnt.id);
          if (copyEnt.groupId) {
            copyEnt.groupId = mapCopiedGroupId(copyEnt.groupId);
          }
          if (copyEnt.parentTableGroupId && groupIdMap.has(copyEnt.parentTableGroupId)) {
            copyEnt.parentTableGroupId = groupIdMap.get(copyEnt.parentTableGroupId);
          }
          translateEntityByOffset(copyEnt, dx, dy);
          state.entities.push(copyEnt);
          createdCopies.push(copyEnt);
          newIds.add(copyEnt.id);
        }
        for (const cEnt of createdCopies) {
          if (cEnt.linkedTextId) {
            if (copiedIdMap.has(cEnt.linkedTextId)) {
              cEnt.linkedTextId = copiedIdMap.get(cEnt.linkedTextId);
            } else {
              delete cEnt.linkedTextId;
            }
          }
        }
        pushHistory();
        showToast('Copia colocada (clic en otro punto o Esc para terminar)', 'content_copy');
      }
    }
    return;
  }

  // 6b) ESCALAR SELECCIÓN ESTILO AUTOCAD
  if (state.activeTool === 'scale') {
    if (state.selectedIds.size === 0) {
      const hit = findEntityAtPoint(state.mouseWorld.x, state.mouseWorld.y);
      if (hit) {
        const groupMembers = (hit.groupId && !e.altKey)
          ? getTableGroupAllMemberIds(hit.groupId)
          : [hit.id];
        state.selectedIds.clear();
        for (const gid of groupMembers) {
          state.selectedIds.add(gid);
        }
        updateStatusUI();
        updateVistaTableQuickBarUI();
        showToast('⤢ Elemento seleccionado: ahora haz clic en el punto base sobre el objeto');
        return;
      }
      showToast('Primero selecciona uno o más elementos');
      setTool('select');
      return;
    }
    if (!state.scaleBasePoint) {
      const hitGrip = findSelectedGripAtPoint(state.mouseWorld.x, state.mouseWorld.y);
      const baseX = hitGrip ? hitGrip.x : cur.x;
      const baseY = hitGrip ? hitGrip.y : cur.y;
      const bounds = getSelectionBounds(true);
      let maxCornerDist = 0;
      if (bounds) {
        const corners = [
          { x: bounds.minX, y: bounds.minY },
          { x: bounds.maxX, y: bounds.minY },
          { x: bounds.maxX, y: bounds.maxY },
          { x: bounds.minX, y: bounds.maxY }
        ];
        for (const c of corners) {
          maxCornerDist = Math.max(maxCornerDist, Math.hypot(c.x - baseX, c.y - baseY));
        }
      }
      const minRef = 75 / Math.max(0.05, state.pixelsPerMeter || 70);
      const maxRef = 190 / Math.max(0.05, state.pixelsPerMeter || 70);
      const refDist = Math.max(minRef, Math.min(maxRef, maxCornerDist || minRef));
      state.scaleBasePoint = { x: baseX, y: baseY, refDist };
      state.lastMouseScreen = { x: sx, y: sy };
      refreshSnappedWorld();
      showToast('⤢ Mueve el puntero para ver la escala en vivo y haz clic para aplicar (o escribe factor + Enter)');
    } else {
      const targetPt = getInteractiveScaleTargetWorld();
      const factor = computeInteractiveScaleFactor(state.scaleBasePoint, targetPt);
      applySelectionScale(state.scaleBasePoint.x, state.scaleBasePoint.y, factor);
    }
    return;
  }

  // 7) COLOCAR BLOQUE
  if (state.activeTool === 'placeBlock' && state.placingBlockId) {
    const placingBlk = findBlockDefById(state.placingBlockId);
    const autoLayerId = resolveBlockLayerId(placingBlk);
    const targetLayer = autoLayerId || state.activeLayer;
    state.entities.push({
      id: uid(),
      type: 'blockRef',
      blockId: state.placingBlockId,
      x: cur.x,
      y: cur.y,
      rotation: state.placingRotation,
      scaleX: 1,
      scaleY: 1,
      layer: targetLayer,
      layerOverride: Boolean(autoLayerId)
    });
    pushHistory();
    return;
  }

  // 8b) AGREGAR CUADRO DE IMAGEN EN VISTA
  if (state.activeTool === 'vistaImageFrame') {
    const fw = roundCoord(Math.max(10, Number(state.vistaImageFrameDefaultW) || 120));
    const fh = roundCoord(Math.max(10, Number(state.vistaImageFrameDefaultH) || 80));
    const frameEnt = {
      id: uid(),
      type: 'imageFrame',
      x: roundCoord(cur.x),
      y: roundCoord(cur.y - fh),
      w: fw,
      h: fh,
      hasBorder: true,
      footerLabel: '',
      imageId: null,
      imageName: '',
      naturalWidth: 0,
      naturalHeight: 0,
      aspectRatio: fw / fh,
      layer: state.activeLayer || 'MUROS'
    };
    state.entities.push(frameEnt);
    state.selectedIds.clear();
    state.selectedIds.add(frameEnt.id);
    state.lastActiveTableGroupId = null;
    state.lastActiveTableRowY = null;
    pushHistory();
    setTool('select');
    updateVistaTableQuickBarUI();
    showToast('🖼️ Cuadro de Imagen colocado — haz doble clic sobre el cuadro para seleccionar PNG o JPEG');
    return;
  }

  // 8) AGREGAR TABLAS PREDETERMINADAS EN VISTA
  if (isVistaPresetTableTool(state.activeTool)) {
    const tool = state.activeTool;
    const groupId = 'grp_tbl_' + uid();
    const tblEntities = buildVistaActiveTableByTool(tool, cur.x, cur.y, getVistaSummaryScale(), groupId);
    state.selectedIds.clear();
    for (const ent of tblEntities) {
      state.entities.push(ent);
      state.selectedIds.add(ent.id);
    }
    state.lastActiveTableGroupId = groupId;
    state.lastActiveTableRowY = null;
    pushHistory();
    setTool('select');
    updateVistaTableQuickBarUI();
    const names = {
      vistaSummaryTable: '📋 Tabla Resumen del Proyecto',
      vistaBoardTable: '⚡ Tabla Tablero de Distribución (TA)',
      vistaNotesTable: '📝 Tabla Notas Eléctricas Generales',
      vistaSymbolsTable: '🔣 Tabla de Simbología Eléctrica'
    };
    showToast(`${names[tool] || 'Tabla'} colocada (doble clic sobre cualquier casilla para escribir o editar su texto)`);
    return;
  }

  // 9) PEGAR DIBUJO VECTORIAL EN VISTA
  if (state.activeTool === 'vistaPaste') {
    if (!ensureVectorClipboardReady(false)) return;
    const curScale = getVistaPasteScale();
    const ratioStr = formatVistaScaleRatioN(curScale, getVistaPasteSourceMode());
    const includeLabel = shouldAddVistaPasteScaleLabel();
    const groupId = 'grp_draw_' + uid();
    const pastedEntities = buildVistaPastedEntities(cur.x, cur.y, curScale, groupId, includeLabel);
    if (pastedEntities.length === 0) return;
    state.selectedIds.clear();
    for (const ent of pastedEntities) {
      state.entities.push(ent);
      state.selectedIds.add(ent.id);
    }
    pushHistory();
    setTool('select');
    showToast(`📋 Dibujo pegado en Vista — ESCALA 1:${ratioStr} (${pastedEntities.length} elementos)`);
    return;
  }
}

function commitWiringBoardEntity() {
  if (state.drawPoints.length < 2) return;
  const t1 = state.drawPoints[0];
  const destPt = state.drawPoints[1];
  const label = getNextBoardCircuitLabel();
  const cornerR = getWiringCornerRadius();
  const cornerOrder = getWiringCornerOrder();
  const geom = computeBoardWiringOrthoGeometry(t1, destPt, getWiringGap(), cornerR, cornerOrder, label);
  if (!geom || !geom.shaftPoints || geom.shaftPoints.length < 2) {
    showToast('⚠️ El texto está demasiado cerca del elemento. Aléjalo un poco para generar los catetos.');
    state.drawPoints = [];
    return;
  }

  const wiringId = uid();
  const textId = uid();
  const tickCount = state.wiringBoardTickCount === 3 ? 3 : 2;

  state.entities.push({
    id: wiringId,
    type: 'wiring',
    points: geom.shaftPoints,
    fromEntityId: t1.entityId || null,
    tickCount,
    tickScale: 1,
    arrowTriangle: geom.arrowTriangle,
    linkedTextId: textId,
    dotRadius: getWiringDotRadius(),
    cornerRadius: cornerR,
    cornerOrder,
    layer: state.activeLayer
  });

  state.entities.push({
    id: textId,
    type: 'text',
    x: geom.textPos.x,
    y: geom.textPos.y,
    text: label,
    font: 'Arial',
    height: 0.2,
    rotation: 0,
    layer: state.activeLayer
  });

  state.drawPoints = [];
  state.activeWiringBoardAdjust = null;
  pushHistory();
  showToast(`⚡ "${label}" creado (${tickCount} líneas, R=${cornerR.toFixed(2)} m)`);
}

function onCanvasMouseMove(e) {
  state.ctrlPressed = Boolean(e.ctrlKey);
  state.ctrlOrAltPressed = Boolean(e.ctrlKey || e.altKey);
  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  if (state.isPanning) {
    hideBlockHoverTooltip();
    const dx = (sx - state.panStartScreen.x) / state.pixelsPerMeter;
    const dy = (sy - state.panStartScreen.y) / state.pixelsPerMeter;
    state.camX = state.panStartCam.x - dx;
    state.camY = state.panStartCam.y + dy;
    positionInlineCellEditor();
    return;
  }

  state.mouseWorld = screenToWorld(sx, sy);
  state.lastMouseScreen = { x: sx, y: sy };

  // Si el usuario mantiene presionado el clic sobre el cuerpo de un objeto seleccionado y lo arrastra > 4px,
  // iniciar arrastre directo del objeto sin requerir pulsar el botón Mover ni la tecla M.
  if (state.directBodyDrag && !state.directBodyDrag.isDragging) {
    if (Math.hypot(sx - state.directBodyDrag.startSx, sy - state.directBodyDrag.startSy) > 4) {
      state.directBodyDrag.isDragging = true;
    }
  }

  const basePt = state.drawPoints.length > 0
    ? state.drawPoints[state.drawPoints.length - 1]
    : (state.moveBasePoint || state.scaleBasePoint || state.gripMoveBase || (state.directBodyDrag && state.directBodyDrag.isDragging ? state.directBodyDrag : null));

  state.snappedWorld = computeSnappedPoint(state.mouseWorld.x, state.mouseWorld.y, basePt);

  if (state.selectionBox) {
    state.selectionBox.x2 = state.mouseWorld.x;
    state.selectionBox.y2 = state.mouseWorld.y;
  }

  if (state.gripMoveBase && state.gripMoveBase.stretchArrowId && typeof state.gripMoveBase.startSx === 'number') {
    if (Math.hypot(sx - state.gripMoveBase.startSx, sy - state.gripMoveBase.startSy) > 4) {
      state.gripMoveBase.dragged = true;
    }
  }

  // Posicionar caja de distancia / escala si está trazando línea, flecha, muro, círculo, estirando flecha o escalando
  if (((state.activeTool === 'line' || state.activeTool === 'arrow' || state.activeTool === 'wall' || state.activeTool === 'circle' || state.activeTool === 'ellipse') &&
    state.drawPoints.length > 0) ||
    (state.gripMoveBase && state.gripMoveBase.stretchArrowId) ||
    (state.activeTool === 'scale' && state.scaleBasePoint)) {
    dynamicInputBox.style.left = `${Math.min(getCanvasCssWidth() - 170, sx + 18)}px`;
    dynamicInputBox.style.top = `${Math.max(12, sy + 18)}px`;
  }

  if (state.activeTool === 'trim') {
    if (state.trimDragging && e.target === canvas) {
      const trimmed = executeTrimAtPoint(state.mouseWorld.x, state.mouseWorld.y, { recordHistory: false });
      if (trimmed) state.trimDragChanged = true;
    } else if (e.target === canvas) {
      state.trimPreview = computeTrimPreviewAtPoint(state.mouseWorld.x, state.mouseWorld.y);
    } else {
      state.trimPreview = null;
    }
  } else if (state.trimPreview) {
    state.trimPreview = null;
  }

  if (state.activeTool === 'cota' && state.drawPoints.length < 2) {
    state.cotaHoverTarget = (e.target === canvas)
      ? findCotaTargetAt(state.mouseWorld.x, state.mouseWorld.y, false)
      : null;
  } else if (state.cotaHoverTarget) {
    state.cotaHoverTarget = null;
  }

  updateBlockHoverTooltip(sx, sy, e.target === canvas);
  updateStatusUI();
}

function onCanvasMouseUp() {
  if (state.isPanning) {
    state.isPanning = false;
  }
  if (state.trimDragging) {
    state.trimDragging = false;
    if (state.trimDragChanged) {
      state.trimDragChanged = false;
      pushHistory();
      showToast('Segmento recortado', 'content_cut');
    }
    return;
  }
  // Si se arrastró un extremo de una flecha (> 6px), fijar la nueva longitud al soltar el clic
  if (state.gripMoveBase && state.gripMoveBase.stretchArrowId && state.gripMoveBase.dragged) {
    const cur = state.snappedWorld;
    const arrowEnt = state.entities.find(el => el.id === state.gripMoveBase.stretchArrowId && el.type === 'arrow');
    if (arrowEnt) {
      const nx1 = state.gripMoveBase.stretchEnd === 1 ? roundCoord(cur.x) : arrowEnt.x1;
      const ny1 = state.gripMoveBase.stretchEnd === 1 ? roundCoord(cur.y) : arrowEnt.y1;
      const nx2 = state.gripMoveBase.stretchEnd === 2 ? roundCoord(cur.x) : arrowEnt.x2;
      const ny2 = state.gripMoveBase.stretchEnd === 2 ? roundCoord(cur.y) : arrowEnt.y2;
      if (Math.hypot(nx2 - nx1, ny2 - ny1) > 0.0005) {
        arrowEnt.x1 = nx1;
        arrowEnt.y1 = ny1;
        arrowEnt.x2 = nx2;
        arrowEnt.y2 = ny2;
        pushHistory();
        showToast('✏️ Longitud de flecha actualizada');
      }
    }
    state.gripMoveBase = null;
    refreshSnappedWorld();
    return;
  }
  // Si se arrastró directamente el cuerpo de un objeto seleccionado, aplicar el movimiento al soltar el clic.
  // (Nota: state.gripMoveBase NO se cancela en mouseup para que, al tocar un vértice y soltar el clic,
  // el vértice junto con todo el objeto continúe moviéndose con el cursor hasta hacer clic en el destino).
  if (state.directBodyDrag) {
    if (state.directBodyDrag.isDragging) {
      const cur = state.snappedWorld;
      const dx = roundCoord(cur.x - state.directBodyDrag.x);
      const dy = roundCoord(cur.y - state.directBodyDrag.y);
      if (Math.hypot(dx, dy) > 0.00005) {
        const activeBoardRow = typeof getActiveSelectedBoardRow === 'function' ? getActiveSelectedBoardRow() : null;
        const moveIds = activeBoardRow
          ? new Set(getTableGroupAllMemberIds(activeBoardRow.info.groupId))
          : state.selectedIds;
        for (const ent of state.entities) {
          if (!moveIds.has(ent.id)) continue;
          translateEntityByOffset(ent, dx, dy);
        }
        if (activeBoardRow && typeof state.lastActiveTableRowY === 'number') {
          state.lastActiveTableRowY = roundCoord(state.lastActiveTableRowY + dy);
        }
        pushHistory();
        showToast('✥ Objeto movido');
      }
    }
    state.directBodyDrag = null;
    refreshSnappedWorld();
  }
  if (state.selectionBox && !state.selectionBox.awaitSecondClick) {
    const b = state.selectionBox;
    if (Math.hypot(b.x2 - b.x1, b.y2 - b.y1) * state.pixelsPerMeter > 4) {
      selectEntitiesInBox(b.x1, b.y1, b.x2, b.y2, b.additive);
      updateVistaTableQuickBarUI();
      state.selectionBox = null;
    } else {
      // Modo AutoCAD: un solo clic sin arrastrar mantiene el área abierta siguiendo el cursor hasta el 2do clic
      b.awaitSecondClick = true;
    }
  }
}

function onCanvasWheel(e) {
  e.preventDefault();
  // Mientras coloca una flecha (con el primer punto fijado), el scroll ajusta el tamaño de la punta
  if (state.activeTool === 'arrow' && state.drawPoints.length === 1) {
    const dir = e.deltaY < 0 ? 1 : -1;
    if (state.workspaceMode === 'vista') {
      const cur = getDefaultArrowHeadLen('vista');
      state.arrowHeadLenVista = roundCoord(Math.max(2, Math.min(120, cur + dir * 2)));
      showToast(`Tamaño de punta de flecha: ${state.arrowHeadLenVista} mm`);
    } else {
      const cur = getDefaultArrowHeadLen('plano');
      state.arrowHeadLenPlano = roundCoord(Math.max(0.05, Math.min(3.0, cur + dir * 0.04)));
      showToast(`Tamaño de punta de flecha: ${state.arrowHeadLenPlano.toFixed(2)} m`);
    }
    return;
  }
  // Si está pegando un dibujo vectorial o colocando una Tabla Predeterminada en Vista, el scroll del mouse escala el tamaño antes de colocarlo
  if (state.activeTool === 'vistaPaste') {
    const inp = document.getElementById('vistaPasteScaleInput');
    if (inp) {
      const curScale = getVistaPasteScale();
      const srcMode = getVistaPasteSourceMode();
      let nextScale;
      if (srcMode === 'plano') {
        const rawN = computeVistaPasteScaleRatioN(curScale, 'plano');
        const curN = Math.abs(rawN - Math.round(rawN)) < 0.02 ? Math.round(rawN) : rawN;
        const growDrawing = e.deltaY < 0; // scroll arriba = dibujo más grande = N menor; scroll abajo = dibujo más pequeño = N mayor
        let stepN;
        if (growDrawing) {
          stepN = curN > 500 ? 50 : (curN > 150 ? 25 : (curN > 15 ? 5 : (curN > 2 ? 1 : 0)));
        } else {
          stepN = curN >= 500 ? 50 : (curN >= 150 ? 25 : (curN >= 15 ? 5 : (curN >= 1 ? 1 : 0)));
        }
        let nextN;
        if (stepN > 0) {
          const snapped = growDrawing
            ? (Math.ceil(curN / stepN - 1e-3) - 1) * stepN
            : (Math.floor(curN / stepN + 1e-3) + 1) * stepN;
          nextN = Math.max(0.5, Math.min(5000, snapped <= 0 ? 1 : snapped));
        } else {
          nextN = Math.max(0.2, Math.min(5000, roundCoord(curN * (growDrawing ? 0.8 : 1.25))));
        }
        nextScale = Math.max(0.2, Math.min(5000, roundCoord(1000 / nextN)));
      } else {
        nextScale = Math.max(0.05, Math.min(1000, roundCoord(curScale * (e.deltaY < 0 ? 1.1 : 0.9))));
      }
      inp.value = String(Number(nextScale.toFixed(4)));
      syncVistaPasteScaleUI('scale');
      updateStatusUI();
    }
    return;
  }
  if (isVistaPresetTableTool(state.activeTool)) {
    adjustVistaTableSizeByWheel(e.deltaY);
    return;
  }
  if (state.activeTool === 'vistaImageFrame') {
    const curW = Math.max(20, Number(state.vistaImageFrameDefaultW) || 120);
    const step = e.deltaY < 0 ? 10 : -10;
    const maxW = Math.max(100, (state.vistaPaperWidth || 900) - 10);
    const nextW = Math.max(20, Math.min(maxW, curW + step));
    state.vistaImageFrameDefaultW = roundCoord(nextW);
    state.vistaImageFrameDefaultH = roundCoord((nextW * 2) / 3);
    updateStatusUI();
    return;
  }

  const rect = canvas.getBoundingClientRect();
  const sx = e.clientX - rect.left;
  const sy = e.clientY - rect.top;

  const worldBefore = screenToWorld(sx, sy);
  const zoomFactor = e.deltaY < 0 ? 1.15 : 0.87;
  const minZoom = state.workspaceMode === 'vista' ? 0.05 : 0.5;
  state.pixelsPerMeter = Math.min(40000, Math.max(minZoom, state.pixelsPerMeter * zoomFactor));

  const worldAfter = screenToWorld(sx, sy);
  state.camX += worldBefore.x - worldAfter.x;
  state.camY += worldBefore.y - worldAfter.y;
  positionInlineCellEditor();
  updateStatusUI();
}

function applyTypedDistance() {
  const val = parseFloat(dynamicDistInput.value.replace(',', '.'));
  if (state.activeTool === 'scale') {
    if (isNaN(val) || val <= 0 || !state.scaleBasePoint || state.selectedIds.size === 0) {
      hideDynamicInput();
      return;
    }
    applySelectionScale(state.scaleBasePoint.x, state.scaleBasePoint.y, val);
    return;
  }
  // Estiramiento exacto de flecha existente por teclado (escribir longitud + Enter)
  if (state.gripMoveBase && state.gripMoveBase.stretchArrowId) {
    if (isNaN(val) || val <= 0) {
      hideDynamicInput();
      return;
    }
    const arrowEnt = state.entities.find(el => el.id === state.gripMoveBase.stretchArrowId && el.type === 'arrow');
    if (arrowEnt) {
      const anchorX = state.gripMoveBase.x;
      const anchorY = state.gripMoveBase.y;
      const cur = state.snappedWorld;
      let dx = cur.x - anchorX;
      let dy = cur.y - anchorY;
      const len = Math.hypot(dx, dy);
      if (len < 0.0001) {
        dx = state.gripMoveBase.stretchEnd === 1 ? -1 : 1;
        dy = 0;
      } else {
        dx /= len;
        dy /= len;
      }
      const nx = roundCoord(anchorX + dx * val);
      const ny = roundCoord(anchorY + dy * val);
      if (state.gripMoveBase.stretchEnd === 1) {
        arrowEnt.x1 = nx; arrowEnt.y1 = ny;
      } else {
        arrowEnt.x2 = nx; arrowEnt.y2 = ny;
      }
      pushHistory();
      showToast('✏️ Longitud exacta de flecha aplicada');
    }
    state.gripMoveBase = null;
    dynamicDistInput.value = '';
    hideDynamicInput();
    refreshSnappedWorld();
    return;
  }

  if (isNaN(val) || val <= 0 || state.drawPoints.length === 0) {
    hideDynamicInput();
    return;
  }
  const prev = state.drawPoints[state.drawPoints.length - 1];
  const cur = state.snappedWorld;

  if (state.activeTool === 'circle') {
    const typedCirc = {
      id: uid(),
      type: 'circle',
      cx: prev.x,
      cy: prev.y,
      r: roundCoord(val),
      layer: state.activeLayer
    };
    attachNewEntityToSymbolsTableIfInside(typedCirc);
    state.entities.push(typedCirc);
    state.drawPoints = [];
    pushHistory();
    updateVistaTableQuickBarUI();
    dynamicDistInput.value = '';
    hideDynamicInput();
    return;
  }

  if (state.activeTool === 'ellipse') {
    const center = state.drawPoints[0];
    if (state.drawPoints.length === 1) {
      let edx = cur.x - center.x;
      let edy = cur.y - center.y;
      const elen = Math.hypot(edx, edy);
      if (elen < 0.0001) { edx = 1; edy = 0; } else { edx /= elen; edy /= elen; }
      state.drawPoints.push({ x: roundCoord(center.x + edx * val), y: roundCoord(center.y + edy * val) });
      showToast('📍 Elipse (2/3): Primer semieje fijado. Define el segundo semieje.');
    } else {
      const axisEnd = state.drawPoints[1];
      const rx = roundCoord(Math.hypot(axisEnd.x - center.x, axisEnd.y - center.y));
      const rotDeg = roundCoord((((Math.atan2(axisEnd.y - center.y, axisEnd.x - center.x) * 180) / Math.PI) % 360 + 360) % 360);
      if (rx > 0.0005 && val > 0.0005) {
        const typedEllipse = {
          id: uid(),
          type: 'ellipse',
          cx: roundCoord(center.x),
          cy: roundCoord(center.y),
          rx,
          ry: roundCoord(val),
          rotation: rotDeg,
          layer: state.activeLayer
        };
        attachNewEntityToSymbolsTableIfInside(typedEllipse);
        state.entities.push(typedEllipse);
        state.drawPoints = [];
        pushHistory();
        updateVistaTableQuickBarUI();
        showToast('✅ Elipse creada');
      }
    }
    dynamicDistInput.value = '';
    hideDynamicInput();
    return;
  }

  let dx = cur.x - prev.x;
  let dy = cur.y - prev.y;
  const len = Math.hypot(dx, dy);
  if (len < 0.0001) {
    dx = 1;
    dy = 0;
  } else {
    dx /= len;
    dy /= len;
  }

  const targetX = roundCoord(prev.x + dx * val);
  const targetY = roundCoord(prev.y + dy * val);

  if (state.activeTool === 'line') {
    const typedLine = {
      id: uid(),
      type: 'line',
      x1: prev.x,
      y1: prev.y,
      x2: targetX,
      y2: targetY,
      layer: state.activeLayer
    };
    attachNewEntityToSymbolsTableIfInside(typedLine);
    state.entities.push(typedLine);
    state.drawPoints.push({ x: targetX, y: targetY });
    pushHistory();
    updateVistaTableQuickBarUI();
  } else if (state.activeTool === 'arrow') {
    const typedArrow = {
      id: uid(),
      type: 'arrow',
      x1: prev.x,
      y1: prev.y,
      x2: targetX,
      y2: targetY,
      headLen: roundCoord(getDefaultArrowHeadLen()),
      headRatio: 0.34,
      layer: state.activeLayer
    };
    attachNewEntityToSymbolsTableIfInside(typedArrow);
    state.entities.push(typedArrow);
    state.drawPoints = [];
    pushHistory();
    updateVistaTableQuickBarUI();
  } else if (state.activeTool === 'wall') {
    const segs = buildDoubleWallSegments(prev.x, prev.y, targetX, targetY, getWallThickness());
    segs.forEach(s => {
      state.entities.push({
        id: uid(),
        type: 'line',
        ...s,
        layer: state.activeLayer
      });
    });
    state.drawPoints.push({ x: targetX, y: targetY });
    pushHistory();
  }

  dynamicDistInput.value = '';
  hideDynamicInput();
}

function hideDynamicInput() {
  dynamicInputBox.style.display = 'none';
  dynamicDistInput.value = '';
}

function onGlobalKeyDown(e) {
  // Actualizar estado de Ctrl o Alt para bloqueo de línea recta / ortogonal en tiempo real
  const prevCtrlAlt = state.ctrlOrAltPressed;
  const prevCtrl = state.ctrlPressed;
  state.ctrlPressed = Boolean(e.ctrlKey || e.key === 'Control');
  state.ctrlOrAltPressed = Boolean(e.ctrlKey || e.altKey || e.key === 'Control' || e.key === 'Alt');
  if (e.key === 'Alt') {
    e.preventDefault();
  }
  if (prevCtrlAlt !== state.ctrlOrAltPressed || prevCtrl !== state.ctrlPressed) {
    refreshSnappedWorld();
  }

  // Atajos de documento: Ctrl+S = Guardar cambios local, Ctrl+Shift+S = Guardar como, Ctrl+D = Guardar en Google Drive, Ctrl+O = Abrir
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 's') {
    e.preventDefault();
    saveProjectJSON(e.shiftKey);
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'd') {
    e.preventDefault();
    if (typeof isGoogleDriveConnected === 'function' && isGoogleDriveConnected()) {
      saveCurrentProjectToGoogleDrive({ forceNewCopy: false, silent: false });
    } else if (typeof openGoogleDriveModal === 'function') {
      openGoogleDriveModal();
      showToast('⚠️ Conecta tu cuenta de Google Drive para guardar en la nube (Ctrl+D)');
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'o') {
    e.preventDefault();
    openProjectJSON();
    return;
  }

  // Cerrar modal de recorte/rotación de imagen con Escape o confirmar con Enter
  const modalCropImgEl = document.getElementById('modalCropImageFrame');
  if (modalCropImgEl && modalCropImgEl.classList.contains('open')) {
    if (e.key === 'Escape') {
      e.preventDefault();
      closeCropImageFrameModal();
      return;
    }
    if (e.key === 'Enter' && e.target.tagName !== 'INPUT' && e.target.tagName !== 'SELECT' && e.target.tagName !== 'BUTTON') {
      e.preventDefault();
      applyCropImageModal();
      return;
    }
  }

  // Cerrar modal de capa con Escape
  const modalLayerEl = document.getElementById('modalLayer');
  if (e.key === 'Escape' && modalLayerEl && modalLayerEl.classList.contains('open')) {
    e.preventDefault();
    closeLayerModal();
    return;
  }

  // No interceptar si el usuario escribe en un input o textarea
  if ((e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') && e.target !== dynamicDistInput) return;

  // Si está trazando línea/flecha/muro/círculo, estirando flecha o escalando con punto base y presiona un número o punto decimal, activar entrada directa
  if ((((state.activeTool === 'line' || state.activeTool === 'arrow' || state.activeTool === 'wall' || state.activeTool === 'circle' || state.activeTool === 'ellipse') && state.drawPoints.length > 0) ||
    (state.gripMoveBase && state.gripMoveBase.stretchArrowId) ||
    (state.activeTool === 'scale' && state.scaleBasePoint)) &&
    e.target !== dynamicDistInput &&
    !e.ctrlKey && !e.altKey &&
    /^[0-9.]$/.test(e.key)) {
    const ms = state.lastMouseScreen || { x: 160, y: 160 };
    dynamicInputBox.style.left = `${Math.min(getCanvasCssWidth() - 170, ms.x + 18)}px`;
    dynamicInputBox.style.top = `${Math.max(12, ms.y + 18)}px`;
    dynamicInputBox.style.display = 'flex';
    dynamicDistInput.focus();
    return;
  }

  if (e.key === 'Escape') {
    const openProjModal = document.getElementById('modalOpenProject');
    if (openProjModal && openProjModal.classList.contains('open')) {
      openProjModal.classList.remove('open');
      return;
    }
    const saveProjModal = document.getElementById('modalSaveProject');
    if (saveProjModal && saveProjModal.classList.contains('open')) {
      saveProjModal.classList.remove('open');
      state.saveModalIsSaveAs = false;
      return;
    }
    const savePdfModal = document.getElementById('modalSaveVistaPDF');
    if (savePdfModal && savePdfModal.classList.contains('open')) {
      closeSaveVistaPdfModal();
      return;
    }
    const gdriveModal = document.getElementById('modalGoogleDrive');
    if (gdriveModal && gdriveModal.classList.contains('open')) {
      closeGoogleDriveModal();
      return;
    }
    const metaModal = document.getElementById('modalFileMetadata');
    if (metaModal && metaModal.classList.contains('open')) {
      closeFileMetadataModal();
      return;
    }
    const boardPicker = document.getElementById('boardCircuitPickerBox');
    if (boardPicker && boardPicker.style.display && boardPicker.style.display !== 'none') {
      closeBoardCircuitPicker();
      return;
    }
    const necMenuOpen = document.getElementById('qbBoardCircuitTypeMenu');
    if (necMenuOpen && necMenuOpen.classList.contains('open')) {
      closeNecTypeDropdownMenu();
      return;
    }
    if (state.cellLinkPicker) {
      cancelCellLinkPicker();
      return;
    }
    const editTextModal = document.getElementById('modalEditText');
    if (editTextModal && editTextModal.classList.contains('open')) {
      editTextModal.classList.remove('open');
      state.editingTextId = null;
      state.editingTextPendingCellLink = undefined;
      return;
    }
    if (cableCalcState.pickingBoard) {
      cableCalcState.pickingBoard = false;
      renderCableCalcPanel();
      return;
    }
    if (state.selectionBox || state.drawPoints.length > 0 || state.activeWiringBoardAdjust || state.moveBasePoint || state.scaleBasePoint || state.gripMoveBase || state.directBodyDrag) {
      state.selectionBox = null;
      state.drawPoints = [];
      state.activeWiringBoardAdjust = null;
      state.moveBasePoint = null;
      state.scaleBasePoint = null;
      state.gripMoveBase = null;
      state.directBodyDrag = null;
      hideDynamicInput();
      refreshSnappedWorld();
    } else {
      setTool('select');
      state.selectedIds.clear();
      state.lastActiveTableGroupId = null;
      state.lastActiveTableRowY = null;
      updateStatusUI();
      updateVistaTableQuickBarUI();
    }
    return;
  }

  if (e.key === 'Enter' && (state.activeTool === 'wiringBoard' || state.activeTool === 'wiringBoard2') && state.activeWiringBoardAdjust) {
    e.preventDefault();
    state.activeWiringBoardAdjust = null;
    showToast('✅ Arco de cableado al tablero fijado');
    return;
  }

  if (e.key === 'Backspace' && (state.activeTool === 'wiring' || state.activeTool === 'wiring2') && state.drawPoints.length > 1 && e.target !== dynamicDistInput) {
    e.preventDefault();
    state.drawPoints.pop();
    updateHudInstruction();
    updateStatusUI();
    showToast('↩️ Última vuelta deshecha');
    return;
  }

  if (e.key === 'Delete' || e.key === 'Backspace') {
    if (e.target !== dynamicDistInput) {
      deleteSelectedEntities();
    }
    return;
  }

  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
    e.preventDefault();
    undo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
    e.preventDefault();
    redo();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
    e.preventDefault();
    selectAllEntities();
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c') {
    e.preventDefault();
    copySelectionToVectorClipboard(false);
    if (state.selectedIds.size > 0) {
      copyAutoCADScriptToClipboard();
    }
    return;
  }
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v') {
    if (state.workspaceMode === 'vista' && ensureVectorClipboardReady(false)) {
      e.preventDefault();
      setTool('vistaPaste');
      return;
    }
  }

  if (e.key === 'Tab' && (state.activeTool === 'wiring' || state.activeTool === 'wiring2' || state.activeTool === 'wiringBoard' || state.activeTool === 'wiringBoard2') && e.target.tagName !== 'SELECT') {
    e.preventDefault();
    toggleWiringCornerOrder(true);
    return;
  }

  if (e.code === 'Space') {
    if (state.activeTool === 'placeBlock') {
      e.preventDefault();
      state.placingRotation = (state.placingRotation + 90) % 360;
      showToast(`Rotación de bloque: ${state.placingRotation}°`);
      return;
    }
    state.spacePressed = true;
  }

  if (e.ctrlKey || e.altKey || e.metaKey) return;

  const k = e.key.toLowerCase();
  if (k === 'l') setTool('line');
  else if (k === 'w') setTool('arrow');
  else if (k === 'u') setTool('arc');
  else if (k === 's') setTool('select');
  else if (k === 'e' && state.workspaceMode === 'plano') setTool('scale');
  else if (k === 'e' && state.workspaceMode === 'vista') setTool('vistaSummaryTable');
  else if (k === '1' && state.workspaceMode === 'vista') setTool('vistaBoardTable');
  else if (k === '2' && state.workspaceMode === 'vista') setTool('vistaNotesTable');
  else if (k === '3' && state.workspaceMode === 'vista') setTool('vistaSymbolsTable');
  else if (k === '4' && state.workspaceMode === 'vista') {
    readVistaCajetinFromInputs();
    upsertVistaCajetinOnSheet({ pushToHistory: true, selectGroup: false, showToastMsg: true });
    setTool('select');
  }
  else if (k === 'o') setTool('circle');
  else if (k === 'p') setTool('ellipse');
  else if (k === 'f') setTool('fill');
  else if (k === 'k' && state.workspaceMode === 'plano') setTool('wiring');
  else if (k === 'g' && state.workspaceMode === 'plano') setTool('wiringBoard');
  else if (k === 'j' && state.workspaceMode === 'plano') setTool('cableCalc');
  else if (k === 'a') setTool('text');
  else if (k === 'r') {
    if (state.activeTool === 'placeBlock') {
      state.placingRotation = (state.placingRotation + 90) % 360;
      showToast(`Rotación de bloque: ${state.placingRotation}°`);
    } else {
      setTool('rect');
    }
  }
  else if (k === 'm') setTool('move');
  else if (k === 'c') setTool('copy');
  else if (k === 'q') setTool('trim');
  else if (k === 'd') setTool('measure');
  else if (k === 'i' && state.workspaceMode === 'plano') setTool('cota');
  else if (k === 'i' && state.workspaceMode === 'vista') setTool('vistaImageFrame');
  else if (k === 'b') openCreateBlockModal();
  else if (k === 't') {
    if ((state.activeTool === 'wiring' || state.activeTool === 'wiring2' || state.activeTool === 'wiringBoard' || state.activeTool === 'wiringBoard2') && state.selectedIds.size === 0) {
      toggleWiringCornerOrder(true);
    } else {
      rotateSelection(90);
    }
  }
  else if (k === 'h') mirrorSelection('H');
  else if (k === 'v') mirrorSelection('V');
  else if (k === 'x') explodeSelectedBlocks();
}

function toggleSnapGrid() {
  state.snapGrid = !state.snapGrid;
  document.getElementById('btnSnapGrid').classList.toggle('active', state.snapGrid);
}

function toggleSnapEnds() {
  state.snapEnds = !state.snapEnds;
  document.getElementById('btnSnapEnds').classList.toggle('active', state.snapEnds);
}

function toggleOrtho() {
  state.ortho = !state.ortho;
  document.getElementById('btnOrtho').classList.toggle('active', state.ortho);
}

// =========================================================================
// 8. OPERACIONES DE EDICIÓN (SELECCIONAR TODO, ROTAR, ESPEJO, EXPLOTAR, BORRAR)
// =========================================================================
function selectAllEntities() {
  state.selectedIds.clear();
  state.entities.forEach(e => {
    if (isEntityInteractive(e)) state.selectedIds.add(e.id);
  });
  updateStatusUI();
  updateVistaTableQuickBarUI();
  showToast(`${state.selectedIds.size} elementos seleccionados`);
}

function deleteSelectedEntities() {
  if (state.selectedIds.size === 0) return;
  const activeBoardRow = state.workspaceMode === 'vista' && typeof getActiveSelectedBoardRow === 'function'
    ? getActiveSelectedBoardRow()
    : null;
  if (activeBoardRow) {
    if (activeBoardRow.info && activeBoardRow.info.kind === 'notes') {
      removeNoteRowFromVistaNotesTable();
    } else if (activeBoardRow.info && activeBoardRow.info.kind === 'symbols') {
      removeSymbolRowFromVistaTable();
    } else {
      removeCircuitRowFromVistaBoardTable();
    }
    return;
  }
  const hadCajetin = state.workspaceMode === 'vista' && hasVistaCajetinOnSheet(state.entities);
  state.entities = state.entities.filter(e => !state.selectedIds.has(e.id));
  state.selectedIds.clear();
  if (hadCajetin && !hasVistaCajetinOnSheet(state.entities)) {
    state.vistaCajetin.visible = false;
    state.vistaCajetinDismissed = true;
    saveVistaCajetinToStorage();
    updateVistaCajetinUIState();
  }
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast('Selección eliminada');
}

function getSelectionBounds(onlySelected = true) {
  const segs = getAllExpandedSegments(onlySelected);
  const circles = getAllExpandedCircles(onlySelected);
  const ellipses = getAllExpandedEllipses(onlySelected);
  const arcs = getAllExpandedArcs(onlySelected);
  const fills = getAllExpandedFills(onlySelected);
  const texts = getAllExpandedTexts(onlySelected);
  if (segs.length === 0 && circles.length === 0 && ellipses.length === 0 && arcs.length === 0 && fills.length === 0 && texts.length === 0) return null;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const s of segs) {
    minX = Math.min(minX, s.x1, s.x2);
    minY = Math.min(minY, s.y1, s.y2);
    maxX = Math.max(maxX, s.x1, s.x2);
    maxY = Math.max(maxY, s.y1, s.y2);
  }
  for (const c of circles) {
    minX = Math.min(minX, c.cx - c.r);
    minY = Math.min(minY, c.cy - c.r);
    maxX = Math.max(maxX, c.cx + c.r);
    maxY = Math.max(maxY, c.cy + c.r);
  }
  for (const el of ellipses) {
    const eb = getEllipseBounds(el);
    minX = Math.min(minX, eb.minX);
    minY = Math.min(minY, eb.minY);
    maxX = Math.max(maxX, eb.maxX);
    maxY = Math.max(maxY, eb.maxY);
  }
  for (const a of arcs) {
    const ag = computeArcGeometry(a);
    if (ag) {
      minX = Math.min(minX, ag.minX);
      minY = Math.min(minY, ag.minY);
      maxX = Math.max(maxX, ag.maxX);
      maxY = Math.max(maxY, ag.maxY);
    }
  }
  for (const f of fills) {
    if (f.shape === 'circle') {
      minX = Math.min(minX, f.cx - f.r);
      minY = Math.min(minY, f.cy - f.r);
      maxX = Math.max(maxX, f.cx + f.r);
      maxY = Math.max(maxY, f.cy + f.r);
    } else if (f.points) {
      for (const p of f.points) {
        minX = Math.min(minX, p.x);
        minY = Math.min(minY, p.y);
        maxX = Math.max(maxX, p.x);
        maxY = Math.max(maxY, p.y);
      }
    }
  }
  for (const t of texts) {
    const tb = getTextEntityBox(t);
    minX = Math.min(minX, tb.minX);
    minY = Math.min(minY, tb.minY);
    maxX = Math.max(maxX, tb.maxX);
    maxY = Math.max(maxY, tb.maxY);
  }
  for (const ent of state.entities) {
    if (onlySelected && !state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'imageFrame') {
      minX = Math.min(minX, ent.x);
      minY = Math.min(minY, ent.y);
      maxX = Math.max(maxX, ent.x + ent.w);
      maxY = Math.max(maxY, ent.y + ent.h);
    }
  }
  if (!isFinite(minX)) return null;
  return {
    minX, minY, maxX, maxY,
    cx: roundCoord((minX + maxX) / 2),
    cy: roundCoord((minY + maxY) / 2)
  };
}

function rotateSelection(angleDeg = 90) {
  if (state.activeTool === 'placeBlock' && state.placingBlockId) {
    state.placingRotation = (state.placingRotation + angleDeg) % 360;
    showToast(`Rotación de bloque: ${state.placingRotation}°`);
    return;
  }
  if (state.activeTool === 'text') {
    const nextRot = (getTextRotation() + angleDeg) % 360;
    document.getElementById('textRotationInput').value = nextRot;
    showToast(`Rotación de texto: ${nextRot}°`);
    return;
  }
  if (state.selectedIds.size === 0) {
    showToast('Selecciona elementos para rotar');
    return;
  }
  const b = getSelectionBounds(true);
  if (!b) return;
  const pivX = state.gripMoveBase ? state.gripMoveBase.x : b.cx;
  const pivY = state.gripMoveBase ? state.gripMoveBase.y : b.cy;
  const rad = (angleDeg * Math.PI) / 180;
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);

  const rotPt = (px, py) => {
    const dx = px - pivX, dy = py - pivY;
    return {
      x: roundCoord(pivX + dx * cos - dy * sin),
      y: roundCoord(pivY + dx * sin + dy * cos)
    };
  };

  for (const ent of state.entities) {
    if (!state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'line' || ent.type === 'arrow') {
      const p1 = rotPt(ent.x1, ent.y1);
      const p2 = rotPt(ent.x2, ent.y2);
      ent.x1 = p1.x; ent.y1 = p1.y;
      ent.x2 = p2.x; ent.y2 = p2.y;
    } else if (ent.type === 'wiring' && ent.points) {
      ent.points = ent.points.map(p => rotPt(p.x, p.y));
      if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
        ent.arrowTriangle = ent.arrowTriangle.map(p => rotPt(p.x, p.y));
      }
    } else if (ent.type === 'circle') {
      const c = rotPt(ent.cx, ent.cy);
      ent.cx = c.x; ent.cy = c.y;
    } else if (ent.type === 'ellipse') {
      const c = rotPt(ent.cx, ent.cy);
      ent.cx = c.x; ent.cy = c.y;
      ent.rotation = roundCoord((((ent.rotation || 0) + angleDeg) % 360 + 360) % 360);
    } else if (ent.type === 'arc') {
      const p1 = rotPt(ent.x1, ent.y1);
      const pm = rotPt(ent.mx, ent.my);
      const p2 = rotPt(ent.x2, ent.y2);
      ent.x1 = p1.x; ent.y1 = p1.y;
      ent.mx = pm.x; ent.my = pm.y;
      ent.x2 = p2.x; ent.y2 = p2.y;
    } else if (ent.type === 'text') {
      const p = rotPt(ent.x, ent.y);
      ent.x = p.x; ent.y = p.y;
      ent.rotation = ((ent.rotation || 0) + angleDeg) % 360;
    } else if (ent.type === 'fill') {
      if (ent.shape === 'circle') {
        const c = rotPt(ent.cx, ent.cy);
        ent.cx = c.x; ent.cy = c.y;
      } else if (ent.points) {
        ent.points = ent.points.map(p => rotPt(p.x, p.y));
      }
    } else if (ent.type === 'blockRef') {
      const p = rotPt(ent.x, ent.y);
      ent.x = p.x; ent.y = p.y;
      ent.rotation = ((ent.rotation || 0) + angleDeg) % 360;
    } else if (ent.type === 'imageFrame') {
      const oldCx = ent.x + ent.w * 0.5;
      const oldCy = ent.y + ent.h * 0.5;
      const newCenter = rotPt(oldCx, oldCy);
      rotateImageFrameByStep(ent.id, angleDeg, false);
      ent.x = roundCoord(newCenter.x - ent.w * 0.5);
      ent.y = roundCoord(newCenter.y - ent.h * 0.5);
    }
  }
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast('Selección rotada 90°', 'rotate_right');
}

function mirrorSelection(axis = 'H') {
  if (state.selectedIds.size === 0) {
    showToast('Selecciona elementos para aplicar espejo');
    return;
  }
  const b = getSelectionBounds(true);
  if (!b) return;

  for (const ent of state.entities) {
    if (!state.selectedIds.has(ent.id)) continue;
    if (ent.type === 'line' || ent.type === 'arrow') {
      if (axis === 'H') {
        ent.x1 = roundCoord(2 * b.cx - ent.x1);
        ent.x2 = roundCoord(2 * b.cx - ent.x2);
      } else {
        ent.y1 = roundCoord(2 * b.cy - ent.y1);
        ent.y2 = roundCoord(2 * b.cy - ent.y2);
      }
    } else if (ent.type === 'wiring' && ent.points) {
      ent.points = ent.points.map(p => ({
        x: axis === 'H' ? roundCoord(2 * b.cx - p.x) : p.x,
        y: axis === 'V' ? roundCoord(2 * b.cy - p.y) : p.y
      }));
      if (ent.arrowTriangle && ent.arrowTriangle.length === 3) {
        ent.arrowTriangle = ent.arrowTriangle.map(p => ({
          x: axis === 'H' ? roundCoord(2 * b.cx - p.x) : p.x,
          y: axis === 'V' ? roundCoord(2 * b.cy - p.y) : p.y
        }));
      }
    } else if (ent.type === 'circle') {
      if (axis === 'H') ent.cx = roundCoord(2 * b.cx - ent.cx);
      else ent.cy = roundCoord(2 * b.cy - ent.cy);
    } else if (ent.type === 'ellipse') {
      if (axis === 'H') {
        ent.cx = roundCoord(2 * b.cx - ent.cx);
        ent.rotation = roundCoord((((180 - (ent.rotation || 0)) % 360) + 360) % 360);
      } else {
        ent.cy = roundCoord(2 * b.cy - ent.cy);
        ent.rotation = roundCoord((((-(ent.rotation || 0)) % 360) + 360) % 360);
      }
    } else if (ent.type === 'arc') {
      if (axis === 'H') {
        ent.x1 = roundCoord(2 * b.cx - ent.x1);
        ent.mx = roundCoord(2 * b.cx - ent.mx);
        ent.x2 = roundCoord(2 * b.cx - ent.x2);
      } else {
        ent.y1 = roundCoord(2 * b.cy - ent.y1);
        ent.my = roundCoord(2 * b.cy - ent.my);
        ent.y2 = roundCoord(2 * b.cy - ent.y2);
      }
    } else if (ent.type === 'text') {
      if (axis === 'H') ent.x = roundCoord(2 * b.cx - ent.x);
      else ent.y = roundCoord(2 * b.cy - ent.y);
    } else if (ent.type === 'fill') {
      if (ent.shape === 'circle') {
        if (axis === 'H') ent.cx = roundCoord(2 * b.cx - ent.cx);
        else ent.cy = roundCoord(2 * b.cy - ent.cy);
      } else if (ent.points) {
        ent.points = ent.points.map(p => ({
          x: axis === 'H' ? roundCoord(2 * b.cx - p.x) : p.x,
          y: axis === 'V' ? roundCoord(2 * b.cy - p.y) : p.y
        }));
      }
    } else if (ent.type === 'blockRef') {
      if (axis === 'H') {
        ent.x = roundCoord(2 * b.cx - ent.x);
        ent.scaleX = (ent.scaleX || 1) * -1;
      } else {
        ent.y = roundCoord(2 * b.cy - ent.y);
        ent.scaleY = (ent.scaleY || 1) * -1;
      }
    }
  }
  pushHistory();
  showToast(axis === 'H' ? 'Espejo Horizontal aplicado' : 'Espejo Vertical aplicado');
}

function saveInactiveSceneToStorage() {
  if (PLEStorage.isIdbAvailable || PLEStorage.isOpfsAvailable) {
    PLEStorage.scheduleSessionPersist();
  } else {
    try {
      if (state.workspaceMode === 'vista') {
        localStorage.setItem(STORAGE_KEY_SCENE, JSON.stringify(state.planoScene.entities || []));
      } else {
        localStorage.setItem(STORAGE_KEY_VISTA_SCENE, JSON.stringify(state.vistaScene.entities || []));
      }
    } catch (e) { }
  }
}

function getDetachedPieceAnchor(ent) {
  if (!ent) return null;
  if (ent.type === 'line') return { x: ent.x1, y: ent.y1 };
  if (ent.type === 'circle') return { x: ent.cx, y: ent.cy };
  if (ent.type === 'ellipse') return { x: ent.cx, y: ent.cy };
  if (ent.type === 'text') return { x: ent.x, y: ent.y };
  if (ent.type === 'fill') {
    if (ent.shape === 'circle') return { x: ent.cx, y: ent.cy };
    if (ent.points && ent.points.length > 0) return { x: ent.points[0].x, y: ent.points[0].y };
  }
  return null;
}

function findBlockDefForScope(blockId, scope = state.workspaceMode) {
  if (!blockId) return null;
  const primary = scope === 'vista' ? (state.vistaLibrary || []) : (state.library || []);
  const hit = primary.find(b => b && b.id === blockId);
  if (hit) return hit;
  const secondary = scope === 'vista' ? (state.library || []) : (state.vistaLibrary || []);
  return secondary.find(b => b && b.id === blockId) || null;
}

function buildDetachedEntitiesForBlockRef(ent, blk, scope) {
  if (!ent || ent.type !== 'blockRef' || !blk) return [];
  const fills = (blk.fills || []).map(f => {
    const scale = Math.max(Math.abs(ent.scaleX || 1), Math.abs(ent.scaleY || 1));
    if (f.shape === 'circle') {
      const center = transformPointForBlock(f.cx, f.cy, ent);
      return { type: 'fill', shape: 'circle', cx: center.x, cy: center.y, r: roundCoord(f.r * scale), layer: f.layer || ent.layer || 'MUROS' };
    }
    return {
      type: 'fill',
      shape: 'polygon',
      points: (f.points || []).map(pt => transformPointForBlock(pt.x, pt.y, ent)),
      layer: f.layer || ent.layer || 'MUROS'
    };
  });
  const lines = (blk.lines || []).map(l => {
    const p1 = transformPointForBlock(l.x1, l.y1, ent);
    const p2 = transformPointForBlock(l.x2, l.y2, ent);
    return { type: 'line', x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, layer: l.layer || ent.layer || 'MUROS' };
  });
  const circles = (blk.circles || []).map(c => {
    const scale = Math.max(Math.abs(ent.scaleX || 1), Math.abs(ent.scaleY || 1));
    const center = transformPointForBlock(c.cx, c.cy, ent);
    return { type: 'circle', cx: center.x, cy: center.y, r: roundCoord(c.r * scale), layer: c.layer || ent.layer || 'MUROS' };
  });
  const texts = (blk.texts || []).map(t => {
    const scale = Math.max(Math.abs(ent.scaleX || 1), Math.abs(ent.scaleY || 1));
    const pt = transformPointForBlock(t.x, t.y, ent);
    return {
      type: 'text',
      x: pt.x,
      y: pt.y,
      text: t.text,
      font: t.font || 'Arial',
      height: roundCoord((t.height || 0.12) * scale),
      rotation: ((t.rotation || 0) + (ent.rotation || 0)) % 360,
      layer: t.layer || ent.layer || 'MUROS'
    };
  });

  const allRaw = [...fills, ...lines, ...circles, ...texts];
  const expectedCount = allRaw.length;
  if (expectedCount === 0) return [];
  const baseMeta = {
    instanceId: ent.id,
    blockId: ent.blockId,
    blockName: blk.name || '',
    scope,
    x: ent.x,
    y: ent.y,
    rotation: ent.rotation || 0,
    scaleX: ent.scaleX || 1,
    scaleY: ent.scaleY || 1,
    layer: ent.layer || 'MUROS',
    expectedCount
  };
  return allRaw.map((piece, idx) => {
    const anchor = getDetachedPieceAnchor(piece);
    return {
      id: uid(),
      ...piece,
      detachedBlockMeta: {
        ...baseMeta,
        roleOrder: idx,
        refPoint: anchor ? { x: anchor.x, y: anchor.y } : null
      }
    };
  });
}

function detachBlockRefsInSceneList(entitiesList, scope, targetBlockIdSet = null, syncSelection = false) {
  if (!Array.isArray(entitiesList) || entitiesList.length === 0) return 0;
  let detachedCount = 0;
  const nextList = [];
  for (const ent of entitiesList) {
    if (ent && ent.type === 'blockRef' && (!targetBlockIdSet || targetBlockIdSet.has(ent.blockId))) {
      const blk = findBlockDefForScope(ent.blockId, scope);
      const detachedPieces = blk ? buildDetachedEntitiesForBlockRef(ent, blk, scope) : [];
      if (detachedPieces.length > 0) {
        nextList.push(...detachedPieces);
        if (syncSelection && state.selectedIds.has(ent.id)) {
          state.selectedIds.delete(ent.id);
          detachedPieces.forEach(p => state.selectedIds.add(p.id));
        }
        detachedCount++;
        continue;
      }
    }
    nextList.push(ent);
  }
  if (detachedCount > 0) {
    entitiesList.length = 0;
    entitiesList.push(...nextList);
  }
  return detachedCount;
}

function detachBlockRefsInAllScenes(targetBlockIdSet = null) {
  const activeScope = state.workspaceMode;
  const inactiveScope = activeScope === 'vista' ? 'plano' : 'vista';
  const inactiveSlot = activeScope === 'vista' ? state.planoScene : state.vistaScene;
  if (!inactiveSlot.entities) inactiveSlot.entities = [];

  const activeDetached = detachBlockRefsInSceneList(state.entities, activeScope, targetBlockIdSet, true);
  const inactiveDetached = detachBlockRefsInSceneList(inactiveSlot.entities, inactiveScope, targetBlockIdSet, false);

  if (activeDetached > 0) {
    if (activeScope === 'vista') state.vistaScene.entities = state.entities;
    else state.planoScene.entities = state.entities;
    pushHistory();
    saveSceneToStorage();
  }
  if (inactiveDetached > 0) {
    pushHistoryToSlot(inactiveSlot);
    saveInactiveSceneToStorage();
  }
  return { activeDetached, inactiveDetached, totalDetached: activeDetached + inactiveDetached };
}

function resolveMatchingRestoredBlockDef(meta, scope) {
  if (!meta) return null;
  const primary = scope === 'vista' ? (state.vistaLibrary || []) : (state.library || []);
  const secondary = scope === 'vista' ? (state.library || []) : (state.vistaLibrary || []);
  const byId = primary.find(b => b && b.id === meta.blockId) || secondary.find(b => b && b.id === meta.blockId);
  if (byId) return byId;

  const normName = String(meta.blockName || '').trim().toLowerCase();
  if (!normName) return null;
  const countParts = b => (b.fills ? b.fills.length : 0) + (b.lines ? b.lines.length : 0) + (b.circles ? b.circles.length : 0) + (b.texts ? b.texts.length : 0);
  return primary.find(b => b && String(b.name || '').trim().toLowerCase() === normName && countParts(b) === meta.expectedCount)
    || secondary.find(b => b && String(b.name || '').trim().toLowerCase() === normName && countParts(b) === meta.expectedCount)
    || null;
}

function restoreDetachedBlocksInSceneList(entitiesList, defaultScope, syncSelection = false) {
  if (!Array.isArray(entitiesList) || entitiesList.length === 0) return 0;
  const groups = new Map();
  entitiesList.forEach((ent, idx) => {
    if (!ent || !ent.detachedBlockMeta || !ent.detachedBlockMeta.instanceId) return;
    const iid = ent.detachedBlockMeta.instanceId;
    if (!groups.has(iid)) groups.set(iid, []);
    groups.get(iid).push({ idx, ent });
  });
  if (groups.size === 0) return 0;

  const removeEntityIds = new Set();
  const insertAtIdx = new Map();
  let restoredCount = 0;

  for (const [iid, entries] of groups.entries()) {
    const meta = entries[0].ent.detachedBlockMeta;
    if (!meta || entries.length !== meta.expectedCount) continue;
    const scope = meta.scope || defaultScope;
    const blk = resolveMatchingRestoredBlockDef(meta, scope);
    if (!blk) continue;

    let dx0 = 0;
    let dy0 = 0;
    let hasRefDelta = false;
    let uniformTranslate = true;
    for (const item of entries) {
      const m = item.ent.detachedBlockMeta;
      const curAnchor = getDetachedPieceAnchor(item.ent);
      if (!m || !m.refPoint || !curAnchor) {
        uniformTranslate = false;
        break;
      }
      const dx = roundCoord(curAnchor.x - m.refPoint.x);
      const dy = roundCoord(curAnchor.y - m.refPoint.y);
      if (!hasRefDelta) {
        dx0 = dx;
        dy0 = dy;
        hasRefDelta = true;
      } else if (Math.abs(dx - dx0) > 0.05 || Math.abs(dy - dy0) > 0.05) {
        uniformTranslate = false;
        break;
      }
    }
    if (!uniformTranslate) continue;

    const restoredId = uid();
    const restoredRef = {
      id: restoredId,
      type: 'blockRef',
      blockId: blk.id,
      x: roundCoord(meta.x + dx0),
      y: roundCoord(meta.y + dy0),
      rotation: meta.rotation || 0,
      scaleX: meta.scaleX || 1,
      scaleY: meta.scaleY || 1,
      layer: meta.layer || 'MUROS'
    };
    let anySelected = false;
    for (const item of entries) {
      removeEntityIds.add(item.ent.id);
      if (syncSelection && state.selectedIds.has(item.ent.id)) {
        state.selectedIds.delete(item.ent.id);
        anySelected = true;
      }
    }
    if (syncSelection && anySelected) {
      state.selectedIds.add(restoredId);
    }
    insertAtIdx.set(entries[0].idx, restoredRef);
    restoredCount++;
  }

  if (restoredCount === 0) return 0;
  const nextList = [];
  entitiesList.forEach((ent, idx) => {
    if (insertAtIdx.has(idx)) {
      nextList.push(insertAtIdx.get(idx));
    }
    if (!ent || !removeEntityIds.has(ent.id)) {
      nextList.push(ent);
    }
  });
  entitiesList.length = 0;
  entitiesList.push(...nextList);
  return restoredCount;
}

function restoreDetachedBlocksInAllScenes({ pushActiveHistory = true } = {}) {
  const activeScope = state.workspaceMode;
  const inactiveScope = activeScope === 'vista' ? 'plano' : 'vista';
  const inactiveSlot = activeScope === 'vista' ? state.planoScene : state.vistaScene;
  if (!inactiveSlot.entities) inactiveSlot.entities = [];

  const activeRestored = restoreDetachedBlocksInSceneList(state.entities, activeScope, true);
  const inactiveRestored = restoreDetachedBlocksInSceneList(inactiveSlot.entities, inactiveScope, false);

  if (activeRestored > 0) {
    if (activeScope === 'vista') state.vistaScene.entities = state.entities;
    else state.planoScene.entities = state.entities;
    if (pushActiveHistory) pushHistory();
    saveSceneToStorage();
    updateStatusUI();
  }
  if (inactiveRestored > 0) {
    pushHistoryToSlot(inactiveSlot);
    saveInactiveSceneToStorage();
  }
  return { activeRestored, inactiveRestored, totalRestored: activeRestored + inactiveRestored };
}

function explodeSelectedBlocks() {
  let explodedCount = 0;
  let ungroupedCount = 0;
  const newEntities = [];
  const newSelected = new Set();

  for (const ent of state.entities) {
    if (state.selectedIds.has(ent.id) && ent.type === 'blockRef') {
      const segs = transformBlockLines(ent);
      const circles = transformBlockCircles(ent);
      const ellipses = transformBlockEllipses(ent);
      const fills = transformBlockFills(ent);
      const texts = transformBlockTexts(ent);
      fills.forEach(f => {
        const id = uid();
        newEntities.push({ id, type: 'fill', ...f });
        newSelected.add(id);
      });
      segs.forEach(s => {
        const id = uid();
        const lineEnt = {
          id,
          type: 'line',
          x1: s.x1,
          y1: s.y1,
          x2: s.x2,
          y2: s.y2,
          layer: s.layer
        };
        if (isEntityDashed(s)) {
          lineEnt.lineStyle = 'dashed';
          lineEnt.dashGap = normalizeDashGap(s.dashGap);
        }
        if (normalizeStrokeOpacity(s.opacity) < 100) {
          lineEnt.opacity = normalizeStrokeOpacity(s.opacity);
        }
        newEntities.push(lineEnt);
        newSelected.add(id);
      });
      circles.forEach(c => {
        const id = uid();
        const circleEnt = {
          id,
          type: 'circle',
          cx: c.cx,
          cy: c.cy,
          r: c.r,
          layer: c.layer
        };
        if (normalizeStrokeOpacity(c.opacity) < 100) {
          circleEnt.opacity = normalizeStrokeOpacity(c.opacity);
        }
        newEntities.push(circleEnt);
        newSelected.add(id);
      });
      ellipses.forEach(el => {
        const id = uid();
        const elEnt = {
          id,
          type: 'ellipse',
          cx: el.cx,
          cy: el.cy,
          rx: el.rx,
          ry: el.ry,
          rotation: el.rotation || 0,
          layer: el.layer
        };
        if (isEntityDashed(el)) {
          elEnt.lineStyle = 'dashed';
          elEnt.dashGap = normalizeDashGap(el.dashGap);
        }
        if (normalizeStrokeOpacity(el.opacity) < 100) {
          elEnt.opacity = normalizeStrokeOpacity(el.opacity);
        }
        newEntities.push(elEnt);
        newSelected.add(id);
      });
      texts.forEach(t => {
        const id = uid();
        const textEnt = {
          id,
          type: 'text',
          x: t.x,
          y: t.y,
          text: t.text,
          font: t.font || 'Arial',
          height: t.height,
          rotation: t.rotation,
          layer: t.layer
        };
        if (t.bold) textEnt.bold = true;
        if (t.italic) textEnt.italic = true;
        if (normalizeStrokeOpacity(t.opacity) < 100) {
          textEnt.opacity = normalizeStrokeOpacity(t.opacity);
        }
        newEntities.push(textEnt);
        newSelected.add(id);
      });
      explodedCount++;
    } else {
      if (state.selectedIds.has(ent.id) && ent.groupId) {
        delete ent.groupId;
        attachNewEntityToSymbolsTableIfInside(ent);
        ungroupedCount++;
      }
      newEntities.push(ent);
      if (state.selectedIds.has(ent.id)) newSelected.add(ent.id);
    }
  }

  if (explodedCount === 0 && ungroupedCount === 0) {
    showToast('Selecciona un bloque, tabla o dibujo agrupado para explotarlo/desagruparlo');
    return;
  }

  state.entities = newEntities;
  state.selectedIds = newSelected;
  pushHistory();
  updateVistaTableQuickBarUI();
  showToast(explodedCount > 0
    ? `${explodedCount} bloque(s) convertido(s) en elementos independientes`
    : `💥 Dibujo/Tabla desagrupado en ${ungroupedCount} vectores independientes`);
}

