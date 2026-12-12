// PMS Monthly Report - Individual Column/Row Resizing, Table Structure & Bootstrap

function cleanClonedRow(row, clearText = true) {
  row.querySelectorAll('.v4-row-grip,.v4-col-grip,.table-col-resizer,.table-row-resizer,.table-cell-resizer').forEach(x => x.remove());
  row.querySelectorAll('input,textarea,button').forEach(c => c.remove());
  [...row.cells].forEach(c => {
    if (clearText) c.innerHTML = '';
    c.removeAttribute('id');
    c.removeAttribute('data-rich-id');
    c.contentEditable = 'true';
    c.style.border = '1px solid #000';
    c.style.borderColor = '#000';
    c.style.backgroundClip = 'padding-box';
  });
}

function richAddRow(above = false) {
  const cell = getWordCell(), table = getWordTable();
  if (!table || !cell) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const sourceRow = cell.parentElement;
  const row = sourceRow.cloneNode(true);
  cleanClonedRow(row, true);
  if (sourceRow.parentElement) {
    sourceRow.parentElement.insertBefore(row, above ? sourceRow : sourceRow.nextSibling);
  }
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast(above ? 'ऊपर नई row जोड़ी गई ✓' : 'नीचे नई row जोड़ी गई ✓', 'success');
}

window.wordDuplicateRow = function () {
  const cell = getWordCell(), table = getWordTable();
  if (!table || !cell) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const sourceRow = cell.parentElement;
  const row = sourceRow.cloneNode(true);
  cleanClonedRow(row, false);
  sourceRow.parentElement?.insertBefore(row, sourceRow.nextSibling);
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast('Row की डुप्लिकेट जोड़ी गई ✓', 'success');
};

function richDeleteRow() {
  const cell = getWordCell(), table = getWordTable(), row = cell?.parentElement;
  if (!table || !row) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  if (row.closest('thead')) { showToast('Header row हटाने के बजाय सीधे edit करें', 'warning'); return; }
  const body = row.parentElement;
  if (body.rows.length <= 1) { showToast('टेबल की अंतिम row हटाई नहीं जा सकती', 'warning'); return; }
  wordRecordUndo();
  row.remove();
  officeTarget = null;
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast('Row हटाई गई', 'success');
}

function buildTableGrid(table) {
  const grid = [];
  const rows = [...table.rows];
  for (let r = 0; r < rows.length; r++) {
    if (!grid[r]) grid[r] = [];
    let cIdx = 0;
    for (const cell of rows[r].cells) {
      while (grid[r][cIdx]) cIdx++;
      const cs = Math.max(1, cell.colSpan || 1);
      const rs = Math.max(1, cell.rowSpan || 1);
      for (let dr = 0; dr < rs; dr++) {
        for (let dc = 0; dc < cs; dc++) {
          if (!grid[r + dr]) grid[r + dr] = [];
          grid[r + dr][cIdx + dc] = cell;
        }
      }
      cIdx += cs;
    }
  }
  return grid;
}
function getVisualColumnIndex(cell) {
  if (!cell) return 0;
  const table = cell.closest('table');
  if (!table) return 0;
  const grid = buildTableGrid(table);
  const row = cell.parentElement;
  const rIdx = [...table.rows].indexOf(row);
  if (rIdx >= 0 && grid[rIdx]) {
    const idx = grid[rIdx].indexOf(cell);
    if (idx >= 0) return idx;
  }
  let idx = 0;
  for (const c of row.cells) { if (c === cell) return idx; idx += c.colSpan || 1; }
  return idx;
}
function getColumnCells(table, colIdx) {
  const grid = buildTableGrid(table);
  const seen = new Set();
  const cells = [];
  grid.forEach(rowCells => {
    const c = rowCells && rowCells[colIdx];
    if (c && !seen.has(c) && (c.colSpan || 1) === 1) {
      seen.add(c);
      cells.push(c);
    }
  });
  return cells;
}
function ensureTableColgroup(table) {
  if (!table) return [];
  const grid = buildTableGrid(table);
  const colCount = grid.reduce((m, r) => Math.max(m, r ? r.length : 0), 0);
  if (!colCount) return [];
  let cg = table.querySelector(':scope > colgroup');
  if (!cg) {
    cg = document.createElement('colgroup');
    table.insertBefore(cg, table.firstChild);
  }
  while (cg.children.length < colCount) {
    cg.appendChild(document.createElement('col'));
  }
  while (cg.children.length > colCount) {
    cg.lastElementChild.remove();
  }
  return [...cg.children];
}

function getTableScale(table) {
  if (!table) return { sx: 1, sy: 1 };
  const rect = table.getBoundingClientRect();
  return {
    sx: table.offsetWidth > 0 ? (rect.width / table.offsetWidth) : 1,
    sy: table.offsetHeight > 0 ? (rect.height / table.offsetHeight) : 1
  };
}

function measureTableColumnWidths(table) {
  const cols = ensureTableColgroup(table);
  const grid = buildTableGrid(table);
  const { sx } = getTableScale(table);
  return cols.map((colEl, ci) => {
    const inlineW = parseFloat(colEl.style.width);
    if (inlineW && inlineW > 12) return inlineW;
    for (let r = 0; r < grid.length; r++) {
      const c = grid[r] && grid[r][ci];
      if (c && (c.colSpan || 1) === 1) {
        const w = Math.round(c.offsetWidth || (c.getBoundingClientRect().width / (sx || 1)));
        if (w > 12) return w;
      }
    }
    const wCol = Math.round(colEl.offsetWidth || (colEl.getBoundingClientRect().width / (sx || 1)));
    return wCol > 12 ? wCol : 60;
  });
}

function applyColumnWidthsFromArray(table, widths) {
  const cols = ensureTableColgroup(table);
  let totalW = 0;
  table.style.setProperty('table-layout', 'fixed', 'important');
  // Clear legacy percentage widths on multi-span cells so they never override <colgroup> tracks
  table.querySelectorAll('th[colspan], td[colspan]').forEach(sc => {
    if ((sc.colSpan || 1) > 1) {
      sc.style.removeProperty('width');
      sc.style.removeProperty('min-width');
    }
  });
  cols.forEach((colEl, ci) => {
    const w = Math.max(18, Math.round(widths[ci] || 60));
    colEl.style.setProperty('width', w + 'px', 'important');
    totalW += w;
    getColumnCells(table, ci).forEach(c => {
      c.style.setProperty('width', w + 'px', 'important');
      c.style.setProperty('min-width', w + 'px', 'important');
    });
  });
  if (totalW > 0) {
    table.style.setProperty('width', totalW + 'px', 'important');
    table.style.setProperty('--pms-table-print-width', totalW + 'px');
  }
  syncRulerWidths(table, widths);
  syncVerticalGridOverlays(table, widths);
  return totalW;
}

function syncRulerWidths(table, widths) {
  const wrap = table?.closest?.('.table-drag-wrapper');
  const ruler = wrap?.querySelector?.(':scope > .msword-col-ruler');
  if (!ruler || !widths) return;
  const cells = [...ruler.children];
  const totalW = widths.reduce((a, b) => a + Math.max(18, Math.round(b || 60)), 0);
  ruler.style.width = totalW + 'px';
  cells.forEach((el, i) => {
    if (widths[i]) el.style.width = Math.max(18, Math.round(widths[i])) + 'px';
  });
}

function syncVerticalGridOverlays(table, widthsOpt = null) {
  const wrap = table?.closest?.('.table-drag-wrapper');
  if (!wrap) return;
  wrap.querySelectorAll(':scope > .msword-v-col-line').forEach(x => x.remove());
  const widths = widthsOpt || measureTableColumnWidths(table);
  if (!widths || !widths.length) return;
  const { sx, sy } = getTableScale(table);
  const wRect = wrap.getBoundingClientRect();
  const tRect = table.getBoundingClientRect();
  const tblLeft = Math.round((tRect.left - wRect.left) / (sx || 1));
  const tblTop = Math.round((tRect.top - wRect.top) / (sy || 1));
  const tblH = Math.max(36, Math.round(table.offsetHeight || (tRect.height / (sy || 1))));

  // Leftmost outer vertical edge (index -1) + every column divider (0..N-1)
  let acc = 0;
  const lines = [{ ci: -1, x: 0 }];
  widths.forEach((w, ci) => {
    acc += Math.max(18, Math.round(w || 60));
    lines.push({ ci, x: acc });
  });

  lines.forEach(item => {
    const line = document.createElement('div');
    line.className = 'msword-v-col-line no-print';
    line.style.left = (tblLeft + item.x) + 'px';
    line.style.top = tblTop + 'px';
    line.style.height = tblH + 'px';
    line.title = item.ci < 0 ? 'बायाँ वर्टिकल बॉर्डर (टेबल शिफ्ट/चौड़ाई)' : `स्तम्भ ${item.ci + 1} की वर्टिकल लाइन खींचकर बदलें`;
    line.addEventListener('pointerdown', ev => {
      if (item.ci < 0) startTableLeftEdgeResize(ev, table);
      else startColumnResize(ev, table, item.ci);
    }, { passive: false });
    wrap.appendChild(line);
  });
}

function startTableLeftEdgeResize(e, table) {
  if (!table) return;
  e.preventDefault(); e.stopPropagation();
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) { }
  const handle = e.currentTarget;
  handle?.classList?.add('active-drag');
  const { sx } = getTableScale(table);
  const baseWidths = measureTableColumnWidths(table);
  const startW0 = baseWidths[0] || 60;
  const startMarginL = parseFloat(table.style.marginLeft) || 0;
  const startX = e.clientX;
  wordRecordUndo();
  applyColumnWidthsFromArray(table, baseWidths);
  showDragTooltip(e.clientX, e.clientY, `बायाँ बॉर्डर: ${Math.round(startW0)}px`);

  const move = ev => {
    ev.preventDefault();
    const dx = Math.round((ev.clientX - startX) / (sx || 1));
    const clampedDx = Math.min(startW0 - 18, Math.max(-startMarginL - 40, dx));
    const widths = baseWidths.slice();
    widths[0] = Math.max(18, startW0 - clampedDx);
    table.style.setProperty('margin-left', Math.max(0, Math.round(startMarginL + clampedDx)) + 'px', 'important');
    table.style.setProperty('margin-right', 'auto', 'important');
    applyColumnWidthsFromArray(table, widths);
    showDragTooltip(ev.clientX, ev.clientY, `बायाँ कॉलम: ${widths[0]}px`);
  };
  const up = ev => {
    ev?.preventDefault?.();
    handle?.classList?.remove('active-drag');
    hideDragTooltip();
    saveTableSizes();
    richAfterEdit();
    window.wordSelectColByIndex?.(table, 0);
  };
  bindDragEnd(move, up);
}

let wordColSplitMode = false;
window.wordToggleColDragMode = function () {
  wordColSplitMode = !wordColSplitMode;
  const btn = document.getElementById('btnColDragMode');
  if (btn) {
    btn.classList.toggle('is-active', wordColSplitMode);
    btn.textContent = wordColSplitMode ? '⇄ स्प्लिट: ON' : '⇄ स्प्लिट: OFF';
  }
  showToast(
    wordColSplitMode
      ? 'Word स्प्लिट ON: कॉलम खींचने पर टेबल की कुल चौड़ाई स्थिर रहेगी'
      : 'फ्री चौड़ाई मोड: प्रत्येक कॉलम स्वतंत्र रूप से छोटा/बड़ा होगा',
    'info'
  );
};

window.wordSelectColByIndex = function (table, colIdx) {
  if (!table) return;
  const cells = getColumnCells(table, colIdx);
  const grid = buildTableGrid(table);
  const target = cells[cells.length - 1] || grid[0]?.[colIdx] || table.querySelector('td,th');
  if (target) {
    officeTarget = target;
    target.focus?.();
    selectWordCellVisual(target);
    updateWordContextFooter(target, '');
  }
};

window.wordApplyColWidth = function (px) {
  const cell = getWordCell();
  const table = cell?.closest('table');
  if (!cell || !table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const newW = Math.max(18, Math.min(1100, Math.round(Number(px) || 0)));
  if (!newW) return;
  wordRecordUndo();
  const colIdx = getVisualColumnIndex(cell);
  const widths = measureTableColumnWidths(table);
  widths[colIdx] = newW;
  applyColumnWidthsFromArray(table, widths);
  const inp = document.getElementById('tableColWInput');
  const qInp = document.getElementById('quickColWInput');
  if (inp) inp.value = newW;
  if (qInp) qInp.value = newW;
  saveTableSizes(); richAfterEdit();
  updateWordContextFooter(cell, '');
};
window.wordStepColWidth = function (delta) {
  const cell = getWordCell();
  const table = cell?.closest('table');
  if (!cell || !table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const { sx } = getTableScale(table);
  const curW = Math.round(cell.offsetWidth || (cell.getBoundingClientRect().width / (sx || 1))) || 60;
  wordApplyColWidth(curW + delta);
};
window.wordApplyRowHeight = function (px) {
  const cell = getWordCell();
  const row = cell?.closest('tr');
  const table = cell?.closest('table');
  if (!row || !table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const newH = Math.max(14, Math.min(800, Math.round(Number(px) || 0)));
  if (!newH) return;
  wordRecordUndo();
  table.style.removeProperty('height');
  table.style.removeProperty('--pms-table-print-height');
  delete table.dataset.explicitHeight;
  row.style.setProperty('height', newH + 'px', 'important');
  [...row.cells].forEach(c => {
    if ((c.rowSpan || 1) === 1) {
      c.style.setProperty('height', newH + 'px', 'important');
      c.style.setProperty('min-height', newH + 'px', 'important');
    }
  });
  const inp = document.getElementById('tableRowHInput');
  const qInp = document.getElementById('quickRowHInput');
  if (inp) inp.value = newH;
  if (qInp) qInp.value = newH;
  syncVerticalGridOverlays(table);
  saveTableSizes(); richAfterEdit();
  updateWordContextFooter(cell, '');
};
window.wordStepRowHeight = function (delta) {
  const cell = getWordCell();
  const row = cell?.closest('tr');
  const table = cell?.closest('table');
  if (!row || !table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const { sy } = getTableScale(table);
  const curH = Math.round(row.offsetHeight || (row.getBoundingClientRect().height / (sy || 1))) || 26;
  wordApplyRowHeight(curH + delta);
};
window.wordUnCenterTable = function () {
  const table = getWordTable();
  if (!table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const isLeft = table.style.marginLeft === '0px';
  if (isLeft) {
    table.style.marginLeft = '';
    table.style.marginRight = '';
    table.querySelectorAll('td,th').forEach(c => { c.style.textAlign = ''; });
    showToast('डिफ़ॉल्ट अलाइनमेंट वापस लागू', 'info');
  } else {
    table.style.setProperty('margin-left', '0px', 'important');
    table.style.setProperty('margin-right', 'auto', 'important');
    table.querySelectorAll('td,th').forEach(c => {
      c.style.setProperty('text-align', 'left', 'important');
    });
    showToast('टेबल व सेल लेफ्ट-फ्री अलाइन किए गए', 'success');
  }
  richAfterEdit();
  syncRibbonActiveStates();
};

function richAddCol(left = false) {
  const cell = getWordCell(), table = getWordTable();
  if (!table || !cell) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const target = getVisualColumnIndex(cell);
  [...table.rows].forEach((row, rIdx) => {
    let pos = 0, inserted = false;
    for (const c of [...row.cells]) {
      const span = c.colSpan || 1;
      if (target >= pos && target < pos + span) {
        if (span > 1) { c.colSpan = span + 1; }
        else {
          const n = c.cloneNode(false);
          n.innerHTML = rIdx === 0 ? 'नया कॉलम' : '';
          n.removeAttribute('id'); n.removeAttribute('data-rich-id');
          n.contentEditable = 'true';
          n.style.border = '1px solid #000'; n.style.borderColor = '#000';
          row.insertBefore(n, left ? c : c.nextSibling);
        }
        inserted = true; break;
      }
      pos += span;
    }
    if (!inserted) {
      const n = row.insertCell(left ? 0 : -1);
      n.innerHTML = ''; n.contentEditable = 'true';
      n.style.border = '1px solid #000'; n.style.borderColor = '#000';
    }
  });
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast(left ? 'बाएँ नया कॉलम जोड़ा गया ✓' : 'दाएँ नया कॉलम जोड़ा गया ✓', 'success');
}
window.wordAddColLeft = function () { richAddCol(true); };

window.wordMergeCellRight = function () {
  const cell = getWordCell();
  if (!cell) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const next = cell.nextElementSibling;
  if (!next || (cell.rowSpan || 1) !== (next.rowSpan || 1)) {
    showToast('दायाँ पड़ोसी सेल मर्ज करने योग्य नहीं है', 'warning');
    return;
  }
  wordRecordUndo();
  const nextTxt = next.innerText.trim();
  if (nextTxt) cell.innerHTML = `${cell.innerHTML.trim()} ${next.innerHTML.trim()}`.trim();
  cell.colSpan = (cell.colSpan || 1) + (next.colSpan || 1);
  next.remove();
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast('दाएँ सेल के साथ मर्ज किया गया ✓', 'success');
};

window.wordMergeCellDown = function () {
  const cell = getWordCell();
  const table = cell?.closest('table');
  if (!cell || !table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const grid = buildTableGrid(table);
  const rIdx = [...table.rows].indexOf(cell.parentElement);
  const cIdx = getVisualColumnIndex(cell);
  const belowRowIdx = rIdx + (cell.rowSpan || 1);
  const belowCell = grid[belowRowIdx]?.[cIdx];
  if (!belowCell || (belowCell.colSpan || 1) !== (cell.colSpan || 1)) {
    showToast('नीचे वाला सेल मर्ज करने योग्य नहीं है', 'warning');
    return;
  }
  wordRecordUndo();
  const bTxt = belowCell.innerText.trim();
  if (bTxt) cell.innerHTML = `${cell.innerHTML.trim()}<br>${belowCell.innerHTML.trim()}`;
  cell.rowSpan = (cell.rowSpan || 1) + (belowCell.rowSpan || 1);
  belowCell.remove();
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast('नीचे वाले सेल के साथ मर्ज किया गया ✓', 'success');
};

window.wordSplitCell = function () {
  const cell = getWordCell();
  const table = cell?.closest('table');
  if (!cell || !table) { showToast('पहले मर्ज किया हुआ सेल चुनें', 'warning'); return; }
  const cs = cell.colSpan || 1;
  const rs = cell.rowSpan || 1;
  if (cs === 1 && rs === 1) {
    showToast('यह सेल पहले से सिंगल (1×1) है', 'info');
    return;
  }
  wordRecordUndo();
  const rIdx = [...table.rows].indexOf(cell.parentElement);
  cell.colSpan = 1;
  cell.rowSpan = 1;
  for (let i = 1; i < cs; i++) {
    const n = cell.cloneNode(false);
    n.innerHTML = ''; n.removeAttribute('id'); n.removeAttribute('data-rich-id');
    n.contentEditable = 'true';
    cell.parentElement.insertBefore(n, cell.nextSibling);
  }
  for (let r = 1; r < rs; r++) {
    const targetRow = table.rows[rIdx + r];
    if (!targetRow) continue;
    for (let i = 0; i < cs; i++) {
      const n = cell.cloneNode(false);
      n.innerHTML = ''; n.removeAttribute('id'); n.removeAttribute('data-rich-id');
      n.contentEditable = 'true';
      targetRow.appendChild(n);
    }
  }
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast(`सेल ${rs}×${cs} में स्प्लिट किया गया ✓`, 'success');
};

window.wordDistributeRowsEvenly = function () {
  const table = getWordTable();
  if (!table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  const rows = [...table.querySelectorAll('tbody tr')];
  if (!rows.length) return;
  wordRecordUndo();
  const { sy } = getTableScale(table);
  const heights = rows.map(r => Math.round(r.offsetHeight || (r.getBoundingClientRect().height / (sy || 1))));
  const avg = Math.max(20, Math.round(heights.reduce((a, b) => a + b, 0) / heights.length));
  table.style.removeProperty('height');
  table.style.removeProperty('--pms-table-print-height');
  delete table.dataset.explicitHeight;
  rows.forEach(r => {
    r.style.setProperty('height', avg + 'px', 'important');
    [...r.cells].forEach(c => {
      if ((c.rowSpan || 1) === 1) {
        c.style.setProperty('height', avg + 'px', 'important');
        c.style.setProperty('min-height', avg + 'px', 'important');
      }
    });
  });
  saveTableSizes(); richAfterEdit();
  showToast(`सभी ${rows.length} Rows की ऊंचाई ${avg}px समान की गई ✓`, 'success');
};

function richDeleteCol() {
  const cell = getWordCell(), table = getWordTable();
  if (!table || !cell) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const target = getVisualColumnIndex(cell);
  [...table.rows].forEach(row => {
    let pos = 0;
    for (const c of [...row.cells]) {
      const span = c.colSpan || 1;
      if (target >= pos && target < pos + span) {
        if (span > 1) c.colSpan = span - 1;
        else if (row.cells.length > 1) c.remove();
        break;
      }
      pos += span;
    }
  });
  richEnsureEditable(); installTableResizeHandles(); window.__pmsInstallV4Handles?.(); richAfterEdit();
  showToast('कॉलम हटाया गया', 'success');
}

function richAutoFitTable() {
  const table = getWordTable();
  if (!table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  table.style.tableLayout = 'auto'; table.style.width = '100%'; table.style.height = 'auto';
  [...table.querySelectorAll('th,td')].forEach(c => { c.style.width = ''; c.style.minWidth = ''; c.style.height = ''; c.style.minHeight = ''; });
  [...table.rows].forEach(r => r.style.height = '');
  setTimeout(() => {
    table.style.tableLayout = 'fixed';
    installTableResizeHandles(); window.__pmsInstallV4Handles?.();
    saveTableSizes(); richAfterEdit();
    showToast('टेबल Auto-Fit की गई ✓', 'success');
  }, 60);
}

window.wordEqualizeColumns = function () {
  const table = getWordTable();
  if (!table) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  const widths = measureTableColumnWidths(table);
  if (!widths.length) return;
  const totalW = Math.max(widths.length * 24, widths.reduce((a, b) => a + b, 0));
  const eachW = Math.max(24, Math.round(totalW / widths.length));
  applyColumnWidthsFromArray(table, widths.map(() => eachW));
  saveTableSizes(); richAfterEdit();
  showToast(`सभी ${widths.length} कॉलम ${eachW}px पर बराबर किए गए ✓`, 'success');
};

window.wordSetCellPadding = function (px) {
  const scopeCells = getWordScopeCells();
  const table = getWordTable();
  const targets = scopeCells.length ? scopeCells : (table ? [...table.querySelectorAll('td,th')] : []);
  if (!targets.length) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
  wordRecordUndo();
  targets.forEach(c => {
    c.style.setProperty('padding-top', px + 'px', 'important');
    c.style.setProperty('padding-bottom', px + 'px', 'important');
  });
  saveTableSizes(); richAfterEdit();
  showToast(`सेल पैडिंग: ${px}px`, 'info');
};
const TABLE_SIZE_STORAGE_KEY = 'pms_monthly_table_sizes_v2';

// ================= TABLE HEIGHT REDUCTION & SIZING CONTROLLER =================
// Allows reducing or adjusting the height of reportTable2 or any other table,
// scaling row heights, cell padding, and header padding cleanly so the table
// becomes truly compact, and prints in that exact reduced size!
window.reduceTableHeight = function (tableOrId, deltaPx = 20) {
  const table = typeof tableOrId === 'string' ? document.getElementById(tableOrId) : tableOrId;
  if (!table) return;

  const currentH = table.getBoundingClientRect().height;
  const targetH = Math.max(35, Math.round(currentH - deltaPx));
  window.setSpecificTableHeight(table, targetH);
};

window.increaseTableHeight = function (tableOrId, deltaPx = 20) {
  const table = typeof tableOrId === 'string' ? document.getElementById(tableOrId) : tableOrId;
  if (!table) return;

  const currentH = table.getBoundingClientRect().height;
  const targetH = Math.round(currentH + deltaPx);
  window.setSpecificTableHeight(table, targetH);
};

window.setSpecificTableHeight = function (table, targetHeightPx) {
  if (!table) return;
  const rect = table.getBoundingClientRect();
  const currentH = rect.height || targetHeightPx;
  const scaleY = targetHeightPx / (currentH || 1);

  // 1. Scale tbody row heights
  const tbodyRows = [...table.querySelectorAll('tbody tr')];
  if (tbodyRows.length > 0) {
    const theadH = table.querySelector('thead')?.getBoundingClientRect().height || 0;
    const availableTbodyH = Math.max(tbodyRows.length * 15, targetHeightPx - theadH);
    const perRowH = Math.max(15, Math.round(availableTbodyH / tbodyRows.length));

    tbodyRows.forEach(r => {
      r.style.setProperty('height', perRowH + 'px', 'important');
      [...r.cells].forEach(c => {
        c.style.setProperty('height', perRowH + 'px', 'important');
        c.style.setProperty('min-height', perRowH + 'px', 'important');
        // Compact cell padding so text fits gracefully without spilling
        if (perRowH < 35) {
          const padV = Math.max(1, Math.round(perRowH * 0.08));
          c.style.setProperty('padding-top', padV + 'px', 'important');
          c.style.setProperty('padding-bottom', padV + 'px', 'important');
        }
      });
    });
  }

  // 2. If table is shrinking significantly, also gently compact thead th vertical padding
  if (scaleY < 0.88) {
    table.querySelectorAll('thead th').forEach(th => {
      th.style.setProperty('padding-top', '2px', 'important');
      th.style.setProperty('padding-bottom', '2px', 'important');
    });
  }

  // 3. Set table height and print height variables
  table.style.setProperty('height', targetHeightPx + 'px', 'important');
  table.style.setProperty('--pms-table-print-height', targetHeightPx + 'px');
  table.style.setProperty('table-layout', 'fixed', 'important');

  // 4. Save and sync with print styles
  saveTableSizes();
  if (typeof syncEditedTableDimensions === 'function') syncEditedTableDimensions();
  if (typeof richAfterEdit === 'function') richAfterEdit();

  showToast(`टेबल ऊंचाई: ${targetHeightPx}px (प्रिंट में सुरक्षित)`, 'info');
};

window.reduceAllTablesHeight = function (deltaPx = 20) {
  const tables = document.querySelectorAll('.a4-landscape-page .report-table, .a4-landscape-page .student-matrix-table');
  tables.forEach(t => {
    window.reduceTableHeight(t, deltaPx);
  });
  showToast(`✅ सभी ${tables.length} तालिकाओं की ऊंचाई कम कर दी गई (−${deltaPx}px)`, 'success');
};

window.increaseAllTablesHeight = function (deltaPx = 20) {
  const tables = document.querySelectorAll('.a4-landscape-page .report-table, .a4-landscape-page .student-matrix-table');
  tables.forEach(t => {
    window.increaseTableHeight(t, deltaPx);
  });
  showToast(`✅ सभी ${tables.length} तालिकाओं की ऊंचाई बढ़ा दी गई (+${deltaPx}px)`, 'info');
};

window.applyTableHeightPreset = function (preset, specificTable = null) {
  const tables = specificTable ? [specificTable] : [...document.querySelectorAll('.a4-landscape-page .report-table, .a4-landscape-page .student-matrix-table')];

  tables.forEach(table => {
    const tid = table.id;
    if (preset === 'ultra_compact') {
      // Extremely compact: minimum padding, tightly spaced rows
      if (tid === 'reportTable1') window.setSpecificTableHeight(table, 75);
      else if (tid === 'reportTable2') window.setSpecificTableHeight(table, 120);
      else if (tid === 'reportTable3') window.setSpecificTableHeight(table, 130);
      else if (tid === 'reportTable4') window.setSpecificTableHeight(table, 130);
      else if (tid === 'studentMatrixTable') window.setSpecificTableHeight(table, 180);
      else window.setSpecificTableHeight(table, Math.round(table.getBoundingClientRect().height * 0.6));
    } else if (preset === 'compact') {
      // Compact: well-balanced tight rows
      if (tid === 'reportTable1') window.setSpecificTableHeight(table, 95);
      else if (tid === 'reportTable2') window.setSpecificTableHeight(table, 160);
      else if (tid === 'reportTable3') window.setSpecificTableHeight(table, 175);
      else if (tid === 'reportTable4') window.setSpecificTableHeight(table, 175);
      else if (tid === 'studentMatrixTable') window.setSpecificTableHeight(table, 230);
      else window.setSpecificTableHeight(table, Math.round(table.getBoundingClientRect().height * 0.75));
    } else if (preset === 'standard') {
      // Standard original full-page height
      if (tid === 'reportTable1') window.setSpecificTableHeight(table, 135);
      else if (tid === 'reportTable2') window.setSpecificTableHeight(table, 240);
      else if (tid === 'reportTable3') window.setSpecificTableHeight(table, 255);
      else if (tid === 'reportTable4') window.setSpecificTableHeight(table, 260);
      else if (tid === 'studentMatrixTable') window.setSpecificTableHeight(table, 320);
      else window.setSpecificTableHeight(table, Math.round(table.getBoundingClientRect().height * 1.15));
    } else if (preset === 'reset') {
      // Reset inline styles completely
      table.style.removeProperty('height');
      table.style.removeProperty('--pms-table-print-height');
      table.querySelectorAll('tr, th, td').forEach(el => {
        el.style.removeProperty('height');
        el.style.removeProperty('min-height');
        el.style.removeProperty('padding-top');
        el.style.removeProperty('padding-bottom');
      });
    }
  });

  saveTableSizes();
  if (typeof syncEditedTableDimensions === 'function') syncEditedTableDimensions();
  showToast(`टेबल आकार प्रीसेट '${preset}' लागू`, 'success');
};

function showDragTooltip(x, y, text) {
  let tip = document.getElementById('tableDragTooltip');
  if (!tip) return;
  tip.textContent = text;
  tip.style.left = x + 'px';
  tip.style.top = y + 'px';
  tip.style.display = 'block';
}

function hideDragTooltip() {
  const tip = document.getElementById('tableDragTooltip');
  if (tip) tip.style.display = 'none';
}

function saveTableSizes() {
  const data = {};
  document.querySelectorAll('.report-table, .student-matrix-table').forEach((table, tIdx) => {
    const tid = table.id || `tbl-${tIdx}`;
    const grid = buildTableGrid(table);
    const maxCols = grid.reduce((m, r) => Math.max(m, r ? r.length : 0), 0);
    const colWidths = [];
    for (let ci = 0; ci < maxCols; ci++) {
      const colCells = getColumnCells(table, ci);
      const styled = colCells.find(c => c.style.width);
      colWidths.push(styled ? styled.style.width : '');
    }
    const rowHeights = [...table.rows].map(r => r.style.height || '');
    const cellPaddings = [];
    table.querySelectorAll('tbody td').forEach(c => {
      cellPaddings.push({ top: c.style.paddingTop || '', bottom: c.style.paddingBottom || '' });
    });
    const theadPaddings = [];
    table.querySelectorAll('thead th').forEach(th => {
      theadPaddings.push({ top: th.style.paddingTop || '', bottom: th.style.paddingBottom || '' });
    });
    data[tid] = {
      width: table.style.width || '',
      height: table.dataset.explicitHeight === '1' ? (table.style.height || '') : '',
      printHeight: table.dataset.explicitHeight === '1' ? (table.style.getPropertyValue('--pms-table-print-height') || table.style.height || '') : '',
      explicitHeight: table.dataset.explicitHeight === '1',
      tableLayout: table.style.tableLayout || '',
      marginLeft: table.style.marginLeft || '',
      marginRight: table.style.marginRight || '',
      allRowsSaved: true,
      colWidths,
      rowHeights,
      cellPaddings,
      theadPaddings
    };
  });
  localStorage.setItem(TABLE_SIZE_STORAGE_KEY, JSON.stringify(data));
}

function restoreTableSizes() {
  try {
    const raw = localStorage.getItem(TABLE_SIZE_STORAGE_KEY);
    if (!raw) return;
    const data = JSON.parse(raw);
    document.querySelectorAll('.report-table, .student-matrix-table').forEach((table, tIdx) => {
      const tid = table.id || `tbl-${tIdx}`;
      const saved = data[tid];
      if (!saved) return;
      if (saved.width) {
        table.style.setProperty('width', saved.width, 'important');
        table.style.setProperty('--pms-table-print-width', saved.width);
      }
      if (saved.explicitHeight && saved.height) {
        table.dataset.explicitHeight = '1';
        table.style.setProperty('height', saved.height, 'important');
        table.style.setProperty('--pms-table-print-height', saved.printHeight || saved.height);
      } else {
        delete table.dataset.explicitHeight;
        table.style.removeProperty('height');
        table.style.removeProperty('--pms-table-print-height');
      }
      if (saved.tableLayout) table.style.setProperty('table-layout', saved.tableLayout, 'important');
      if (saved.marginLeft) table.style.setProperty('margin-left', saved.marginLeft, 'important');
      if (saved.marginRight) table.style.setProperty('margin-right', saved.marginRight, 'important');

      if (saved.colWidths && Array.isArray(saved.colWidths)) {
        const cols = ensureTableColgroup(table);
        saved.colWidths.forEach((w, idx) => {
          if (!w) return;
          if (cols[idx]) cols[idx].style.setProperty('width', w, 'important');
          const colCells = getColumnCells(table, idx);
          colCells.forEach(c => {
            c.style.setProperty('width', w, 'important');
            c.style.setProperty('min-width', w, 'important');
          });
        });
      }

      if (saved.rowHeights && Array.isArray(saved.rowHeights)) {
        const targetRows = saved.allRowsSaved ? [...table.rows] : [...table.querySelectorAll('tbody tr')];
        targetRows.forEach((r, idx) => {
          if (saved.rowHeights[idx]) {
            r.style.setProperty('height', saved.rowHeights[idx], 'important');
            [...r.cells].forEach(c => {
              if ((c.rowSpan || 1) === 1) {
                c.style.setProperty('height', saved.rowHeights[idx], 'important');
                c.style.setProperty('min-height', saved.rowHeights[idx], 'important');
              }
            });
          }
        });
      }

      if (saved.cellPaddings && Array.isArray(saved.cellPaddings)) {
        table.querySelectorAll('tbody td').forEach((c, idx) => {
          const p = saved.cellPaddings[idx];
          if (p && p.top) c.style.setProperty('padding-top', p.top, 'important');
          if (p && p.bottom) c.style.setProperty('padding-bottom', p.bottom, 'important');
        });
      }

      if (saved.theadPaddings && Array.isArray(saved.theadPaddings)) {
        table.querySelectorAll('thead th').forEach((th, idx) => {
          const p = saved.theadPaddings[idx];
          if (p && p.top) th.style.setProperty('padding-top', p.top, 'important');
          if (p && p.bottom) th.style.setProperty('padding-bottom', p.bottom, 'important');
        });
      }
      syncVerticalGridOverlays(table);
    });
  } catch (e) {
    console.warn("Could not restore table sizes:", e);
  }
}

function richResetTableSize() {
  document.querySelectorAll('.report-table, .student-matrix-table').forEach(table => {
    table.style.width = '';
    table.style.height = '';
    table.style.minWidth = '';
    table.style.minHeight = '';
    table.style.tableLayout = '';
    table.style.removeProperty('--pms-table-print-width');
    table.style.removeProperty('--pms-table-print-height');
    delete table.dataset.explicitHeight;
    table.querySelectorAll('colgroup col, th, td, tr').forEach(c => {
      c.style.width = '';
      c.style.height = '';
      c.style.minWidth = '';
      c.style.minHeight = '';
    });
  });
  localStorage.removeItem(TABLE_SIZE_STORAGE_KEY);
  installTableResizeHandles();
  richAfterEdit();
  showToast('सभी टेबल का आकार मूल स्थिति में रीसेट किया गया', 'info');
}

function bindDragEnd(move, up) {
  const onEnd = ev => {
    document.removeEventListener('pointermove', move);
    document.removeEventListener('pointerup', onEnd);
    document.removeEventListener('pointercancel', onEnd);
    document.removeEventListener('touchmove', move);
    document.removeEventListener('touchend', onEnd);
    up(ev);
  };
  document.addEventListener('pointermove', move, { passive: false });
  document.addEventListener('pointerup', onEnd, { passive: false });
  document.addEventListener('pointercancel', onEnd, { passive: false });
  document.addEventListener('touchmove', move, { passive: false });
  document.addEventListener('touchend', onEnd, { passive: false });
}

function startColumnResize(e, explicitTable = null, explicitColIdx = null) {
  e.preventDefault(); e.stopPropagation();
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) { }

  const handle = e.currentTarget;
  const cell = explicitTable ? null : handle.closest('th, td');
  const table = explicitTable || cell?.closest('table');
  if (!table) return;

  if (cell) {
    officeTarget = cell;
    selectWordCellVisual(cell);
    cell.classList.add('table-selected-cell');
  }
  handle.classList.add('active-drag');

  const colIdx = explicitColIdx !== null
    ? explicitColIdx
    : (getVisualColumnIndex(cell) + Math.max(0, (cell.colSpan || 1) - 1));
  const baseWidths = measureTableColumnWidths(table);
  const { sx } = getTableScale(table);
  const startX = e.clientX;
  const startW = baseWidths[colIdx] || (cell ? Math.round(cell.offsetWidth) : 60);
  const splitMode = (wordColSplitMode || !!e.shiftKey) && colIdx + 1 < baseWidths.length;
  const nextStartW = splitMode ? baseWidths[colIdx + 1] : 0;
  wordRecordUndo();

  // Lock current column widths via <colgroup> upfront so neighbor columns stay put
  applyColumnWidthsFromArray(table, baseWidths);

  showDragTooltip(e.clientX, e.clientY, `स्तम्भ ${colIdx + 1}: ${Math.round(startW)}px`);

  const move = ev => {
    ev.preventDefault();
    const deltaX = (ev.clientX - startX) / (sx || 1);
    const widths = baseWidths.slice();
    if (splitMode) {
      const pairTotal = startW + nextStartW;
      const newW = Math.max(18, Math.min(pairTotal - 18, Math.round(startW + deltaX)));
      widths[colIdx] = newW;
      widths[colIdx + 1] = pairTotal - newW;
    } else {
      widths[colIdx] = Math.max(18, Math.round(startW + deltaX));
    }

    applyColumnWidthsFromArray(table, widths);
    const curW = widths[colIdx];
    const wInp = document.getElementById('tableColWInput');
    const qWInp = document.getElementById('quickColWInput');
    if (wInp) wInp.value = curW;
    if (qWInp) qWInp.value = curW;
    const hudW = table.closest('.table-drag-wrapper')?.querySelector('.hud-col-w');
    if (hudW) hudW.value = curW;

    showDragTooltip(ev.clientX, ev.clientY, `स्तम्भ ${colIdx + 1}: ${curW}px`);
  };

  const up = ev => {
    ev?.preventDefault?.();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('touchmove', move);
    cell?.classList.remove('table-selected-cell');
    handle.classList.remove('active-drag');
    hideDragTooltip();
    saveTableSizes();
    richAfterEdit();
    if (cell) updateWordContextFooter(cell, '');
    else window.wordSelectColByIndex?.(table, colIdx);
  };

  bindDragEnd(move, up);
}

function startRowResize(e) {
  e.preventDefault(); e.stopPropagation();
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) { }

  const handle = e.currentTarget;
  const cell = handle.closest('td, th');
  const row = cell?.parentElement;
  const table = cell?.closest('table');
  if (!table || !row) return;

  handle.classList.add('active-drag');
  const { sy } = getTableScale(table);
  // Snapshot unscaled heights of rows & unlock fixed outer table height so any single row adjusts freely
  [...table.rows].forEach(r => {
    if (!r.style.height) {
      const rh = Math.round(r.offsetHeight || (r.getBoundingClientRect().height / (sy || 1)));
      if (rh > 10) r.style.setProperty('height', rh + 'px', 'important');
    }
  });
  table.style.removeProperty('height');
  table.style.removeProperty('--pms-table-print-height');
  delete table.dataset.explicitHeight;

  const startY = e.clientY;
  const startH = Math.round(row.offsetHeight || (row.getBoundingClientRect().height / (sy || 1))) || 26;
  wordRecordUndo();

  showDragTooltip(e.clientX, e.clientY, `रो: ${startH}px`);

  const move = ev => {
    ev.preventDefault();
    const deltaY = (ev.clientY - startY) / (sy || 1);
    const newH = Math.max(14, Math.round(startH + deltaY));

    row.style.setProperty('height', newH + 'px', 'important');
    [...row.cells].forEach(c => {
      if ((c.rowSpan || 1) === 1) {
        c.style.setProperty('height', newH + 'px', 'important');
        c.style.setProperty('min-height', newH + 'px', 'important');
      }
    });
    const hInp = document.getElementById('tableRowHInput');
    const qHInp = document.getElementById('quickRowHInput');
    if (hInp) hInp.value = newH;
    if (qHInp) qHInp.value = newH;
    const hudH = table.closest('.table-drag-wrapper')?.querySelector('.hud-row-h');
    if (hudH) hudH.value = newH;

    showDragTooltip(ev.clientX, ev.clientY, `रो ऊंचाई: ${newH}px`);
  };

  const up = ev => {
    ev?.preventDefault?.();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('touchmove', move);
    handle.classList.remove('active-drag');
    hideDragTooltip();
    syncVerticalGridOverlays(table);
    saveTableSizes();
    richAfterEdit();
    updateWordContextFooter(cell, '');
  };

  bindDragEnd(move, up);
}

function startTableCornerResize(e) {
  e.preventDefault(); e.stopPropagation();
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) { }

  const handle = e.currentTarget;
  const table = handle.closest('.table-drag-wrapper')?.querySelector('table') || handle.previousElementSibling;
  if (!table) return;

  const { sx, sy } = getTableScale(table);
  const startX = e.clientX;
  const startY = e.clientY;
  const startW = Math.round(table.offsetWidth || (table.getBoundingClientRect().width / (sx || 1)));
  const startH = Math.round(table.offsetHeight || (table.getBoundingClientRect().height / (sy || 1)));
  const baseWidths = measureTableColumnWidths(table);
  const totalBaseW = Math.max(1, baseWidths.reduce((a, b) => a + b, 0));

  const rows = [...table.querySelectorAll('tbody tr')];
  const startRowHeights = rows.map(r => Math.round(r.offsetHeight || (r.getBoundingClientRect().height / (sy || 1))));
  wordRecordUndo();

  showDragTooltip(e.clientX, e.clientY, `टेबल: ${startW}px × ${startH}px`);

  const move = ev => {
    ev.preventDefault();
    const deltaX = (ev.clientX - startX) / (sx || 1);
    const deltaY = (ev.clientY - startY) / (sy || 1);

    const newW = Math.max(200, Math.min(1300, Math.round(startW + deltaX)));
    const factor = newW / totalBaseW;
    applyColumnWidthsFromArray(table, baseWidths.map(w => Math.max(18, Math.round(w * factor))));

    const newH = Math.max(35, Math.round(startH + deltaY));
    const scaleY = newH / (startH || 1);

    rows.forEach((r, idx) => {
      const rh = Math.max(14, Math.round(startRowHeights[idx] * scaleY));
      r.style.setProperty('height', rh + 'px', 'important');
      [...r.cells].forEach(c => {
        if ((c.rowSpan || 1) === 1) {
          c.style.setProperty('height', rh + 'px', 'important');
          c.style.setProperty('min-height', rh + 'px', 'important');
        }
        if (rh < 32) {
          const padV = Math.max(1, Math.round(rh * 0.08));
          c.style.setProperty('padding-top', padV + 'px', 'important');
          c.style.setProperty('padding-bottom', padV + 'px', 'important');
        }
      });
    });

    if (scaleY < 0.88) {
      table.querySelectorAll('thead th').forEach(th => {
        th.style.setProperty('padding-top', '2px', 'important');
        th.style.setProperty('padding-bottom', '2px', 'important');
      });
    }
    syncVerticalGridOverlays(table);

    showDragTooltip(ev.clientX, ev.clientY, `टेबल: ${newW}px × ${newH}px`);
  };

  const up = ev => {
    ev?.preventDefault?.();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('touchmove', move);
    hideDragTooltip();
    const finalH = Math.round(table.offsetHeight || (table.getBoundingClientRect().height / (sy || 1)));
    table.style.removeProperty('height');
    delete table.dataset.explicitHeight;
    syncVerticalGridOverlays(table);
    saveTableSizes();
    if (typeof syncEditedTableDimensions === 'function') syncEditedTableDimensions();
    richAfterEdit();
    showToast(`टेबल आकार: ${table.style.width} × ${finalH}px`, 'info');
  };

  bindDragEnd(move, up);
}

function startTableRightResize(e) {
  e.preventDefault(); e.stopPropagation();
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) { }

  const handle = e.currentTarget;
  const table = handle.closest('.table-drag-wrapper')?.querySelector('table');
  if (!table) return;

  const { sx } = getTableScale(table);
  const startX = e.clientX;
  const startW = Math.round(table.offsetWidth || (table.getBoundingClientRect().width / (sx || 1)));
  const baseWidths = measureTableColumnWidths(table);
  const totalBaseW = Math.max(1, baseWidths.reduce((a, b) => a + b, 0));

  showDragTooltip(e.clientX, e.clientY, `टेबल चौड़ाई: ${startW}px`);

  const move = ev => {
    ev.preventDefault();
    const deltaX = (ev.clientX - startX) / (sx || 1);
    const newW = Math.max(200, Math.min(1300, Math.round(startW + deltaX)));
    const factor = newW / totalBaseW;
    applyColumnWidthsFromArray(table, baseWidths.map(w => Math.max(18, Math.round(w * factor))));
    showDragTooltip(ev.clientX, ev.clientY, `टेबल चौड़ाई: ${newW}px`);
  };

  const up = ev => {
    ev?.preventDefault?.();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('touchmove', move);
    hideDragTooltip();
    saveTableSizes();
    if (typeof syncEditedTableDimensions === 'function') syncEditedTableDimensions();
    richAfterEdit();
  };

  bindDragEnd(move, up);
}

function startTableBottomResize(e) {
  e.preventDefault(); e.stopPropagation();
  try { e.currentTarget.setPointerCapture?.(e.pointerId); } catch (_) { }

  const handle = e.currentTarget;
  const table = handle.closest('.table-drag-wrapper')?.querySelector('table');
  if (!table) return;

  const rect = table.getBoundingClientRect();
  const startY = e.clientY;
  const startH = rect.height;
  const rows = [...table.querySelectorAll('tbody tr')];
  const startRowHeights = rows.map(r => r.getBoundingClientRect().height);

  showDragTooltip(e.clientX, e.clientY, `टेबल ऊंचाई: ${Math.round(startH)}px`);

  const move = ev => {
    ev.preventDefault();
    const deltaY = ev.clientY - startY;
    const newH = Math.max(35, Math.round(startH + deltaY));
    const scaleY = newH / (startH || 1);

    rows.forEach((r, idx) => {
      const rh = Math.max(15, Math.round(startRowHeights[idx] * scaleY));
      r.style.setProperty('height', rh + 'px', 'important');
      [...r.cells].forEach(c => {
        c.style.setProperty('height', rh + 'px', 'important');
        c.style.setProperty('min-height', rh + 'px', 'important');
        if (rh < 32) {
          const padV = Math.max(1, Math.round(rh * 0.08));
          c.style.setProperty('padding-top', padV + 'px', 'important');
          c.style.setProperty('padding-bottom', padV + 'px', 'important');
        }
      });
    });

    if (scaleY < 0.88) {
      table.querySelectorAll('thead th').forEach(th => {
        th.style.setProperty('padding-top', '2px', 'important');
        th.style.setProperty('padding-bottom', '2px', 'important');
      });
    }

    showDragTooltip(ev.clientX, ev.clientY, `टेबल ऊंचाई: ${newH}px`);
  };

  const up = ev => {
    ev?.preventDefault?.();
    document.removeEventListener('pointermove', move);
    document.removeEventListener('touchmove', move);
    hideDragTooltip();
    const finalH = Math.round(table.getBoundingClientRect().height);
    table.style.setProperty('height', finalH + 'px', 'important');
    table.style.setProperty('--pms-table-print-height', finalH + 'px');
    saveTableSizes();
    if (typeof syncEditedTableDimensions === 'function') syncEditedTableDimensions();
    richAfterEdit();
    showToast(`टेबल ऊंचाई: ${finalH}px`, 'info');
  };

  bindDragEnd(move, up);
}

function installTableResizeHandles() {
  document.querySelectorAll('.a4-landscape-page .report-table, .a4-landscape-page .student-matrix-table').forEach((table, tIdx) => {
    // Ensure outer wrapper without double-nesting around .v4-table-wrapper
    let wrapper = table.closest('.table-drag-wrapper');
    const innerHost = table.closest('.v4-table-wrapper') || table;
    if (!wrapper) {
      wrapper = document.createElement('div');
      wrapper.className = 'table-drag-wrapper no-print-wrapper';
      innerHost.parentElement.insertBefore(wrapper, innerHost);
      wrapper.appendChild(innerHost);
    }

    // Direct capture-phase vertical border hit-tester on table (beats contenteditable text selection!)
    if (!table.dataset.vBorderBound) {
      table.dataset.vBorderBound = '1';
      table.addEventListener('pointerdown', ev => {
        if (document.body.classList.contains('tap-move-active') || document.body.classList.contains('free-draw-active')) return;
        const cell = ev.target.closest?.('td, th');
        if (!cell || !table.contains(cell)) return;
        const rect = cell.getBoundingClientRect();
        const tol = Math.min(8, Math.max(3, Math.floor(rect.width * 0.24)));
        if (Math.abs(ev.clientX - rect.right) <= tol) {
          const rightColIdx = getVisualColumnIndex(cell) + Math.max(0, (cell.colSpan || 1) - 1);
          startColumnResize(ev, table, rightColIdx);
        } else if (Math.abs(ev.clientX - rect.left) <= tol) {
          const leftColIdx = getVisualColumnIndex(cell);
          if (leftColIdx > 0) startColumnResize(ev, table, leftColIdx - 1);
          else startTableLeftEdgeResize(ev, table);
        }
      }, true);
    }

    // Clean up old handles, ruler & mini action bar
    wrapper.querySelectorAll('.table-corner-resizer, .table-bottom-bar-resizer, .table-right-bar-resizer, .table-mini-action-bar, .msword-col-ruler, .msword-v-col-line').forEach(x => x.remove());
    table.querySelectorAll('.table-col-resizer, .table-row-resizer, .table-cell-resizer').forEach(x => x.remove());
    const cols = ensureTableColgroup(table);
    const colWidthsNow = measureTableColumnWidths(table);

    // Mini Table MS Word Layout Bar directly above table
    const miniBar = document.createElement('div');
    miniBar.className = 'table-mini-action-bar no-print';
    const tid = table.id || `tbl-${tIdx}`;
    let tableNameHindi = 'तालिका';
    if (tid === 'reportTable1') tableNameHindi = 'तालिका 1';
    else if (tid === 'reportTable2') tableNameHindi = 'तालिका 2';
    else if (tid === 'reportTable3') tableNameHindi = 'तालिका 3';
    else if (tid === 'reportTable4') tableNameHindi = 'तालिका 4';
    else if (tid === 'studentMatrixTable') tableNameHindi = 'छात्र मैट्रिक्स';

    miniBar.innerHTML = `
      <div class="table-mini-action-bar-inner">
        <span class="text-sky-300 font-bold select-none text-[10px]">📊 ${tableNameHindi}</span>
        <span class="hud-rc-badge text-amber-300 font-mono font-bold text-[10px] px-1">R-:C-</span>
        <span class="text-slate-600 select-none">|</span>
        <span class="text-[9px] text-slate-400 font-bold">W:</span>
        <button type="button" class="btn-hud-wminus table-mini-btn bg-slate-800 hover:bg-sky-600 text-sky-300 hover:text-white border border-slate-700" title="कॉलम 8px संकीर्ण">−</button>
        <input type="number" class="hud-col-w table-mini-num" min="18" max="1150" placeholder="W" title="कॉलम चौड़ाई (px)">
        <button type="button" class="btn-hud-wplus table-mini-btn bg-slate-800 hover:bg-sky-600 text-sky-300 hover:text-white border border-slate-700" title="कॉलम 8px चौड़ा">+</button>
        <span class="text-[9px] text-slate-400 font-bold ml-1">H:</span>
        <button type="button" class="btn-hud-hminus table-mini-btn bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-slate-700" title="रो 6px छोटी">−</button>
        <input type="number" class="hud-row-h table-mini-num" min="14" max="800" placeholder="H" title="रो ऊंचाई (px)">
        <button type="button" class="btn-hud-hplus table-mini-btn bg-slate-800 hover:bg-emerald-600 text-emerald-300 hover:text-white border border-slate-700" title="रो 6px बड़ी">+</button>
        <span class="text-slate-600 select-none">|</span>
        <button type="button" class="btn-hud-addrow table-mini-btn bg-emerald-600/25 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40" title="नीचे Row जोड़ें">+R</button>
        <button type="button" class="btn-hud-addcol table-mini-btn bg-emerald-600/25 hover:bg-emerald-600 text-emerald-200 hover:text-white border border-emerald-500/40" title="दाएँ Column जोड़ें">+C</button>
        <button type="button" class="btn-hud-delrow table-mini-btn bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40" title="Row हटाएँ">−R</button>
        <button type="button" class="btn-hud-delcol table-mini-btn bg-rose-600/20 hover:bg-rose-600 text-rose-300 hover:text-white border border-rose-500/40" title="Column हटाएँ">−C</button>
        <button type="button" class="btn-hud-merger table-mini-btn bg-amber-600/25 hover:bg-amber-600 text-amber-200 hover:text-white border border-amber-500/40" title="दाएँ सेल से मर्ज (Merge Right)">⊞M→</button>
        <button type="button" class="btn-hud-split table-mini-btn bg-sky-600/25 hover:bg-sky-600 text-sky-200 hover:text-white border border-sky-500/40" title="सेल स्प्लिट करें (Split)">⊟Split</button>
        <button type="button" class="btn-tb-compact table-mini-btn bg-indigo-600/30 hover:bg-indigo-600 text-indigo-200 hover:text-white border border-indigo-500/40" title="कॉम्पैक्ट ऊंचाई">कॉम्पैक्ट</button>
        <button type="button" class="btn-tb-reset table-mini-btn bg-slate-800 hover:bg-rose-600 text-slate-300 hover:text-white border border-slate-700" title="मूल आकार रीसेट करें">↺</button>
      </div>
    `;
    const ensureActiveCell = () => {
      const cur = getWordCell();
      if (cur && table.contains(cur)) return cur;
      const first = table.querySelector('tbody td, tbody th, td, th');
      if (first) { officeTarget = first; selectWordCellVisual(first); }
      return first;
    };
    miniBar.querySelector('.btn-hud-wminus').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.wordStepColWidth(-8); };
    miniBar.querySelector('.btn-hud-wplus').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.wordStepColWidth(8); };
    miniBar.querySelector('.hud-col-w').onchange = e => { ensureActiveCell(); window.wordApplyColWidth(e.target.value); };
    miniBar.querySelector('.btn-hud-hminus').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.wordStepRowHeight(-6); };
    miniBar.querySelector('.btn-hud-hplus').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.wordStepRowHeight(6); };
    miniBar.querySelector('.hud-row-h').onchange = e => { ensureActiveCell(); window.wordApplyRowHeight(e.target.value); };
    miniBar.querySelector('.btn-hud-addrow').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.v4AddRow(); };
    miniBar.querySelector('.btn-hud-addcol').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.v4AddColumn(); };
    miniBar.querySelector('.btn-hud-delrow').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.v4DeleteRow(); };
    miniBar.querySelector('.btn-hud-delcol').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.v4DeleteColumn(); };
    miniBar.querySelector('.btn-hud-merger').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.wordMergeCellRight(); };
    miniBar.querySelector('.btn-hud-split').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.wordSplitCell(); };
    miniBar.querySelector('.btn-tb-compact').onclick = e => { e.preventDefault(); e.stopPropagation(); window.applyTableHeightPreset('compact', table); };
    miniBar.querySelector('.btn-tb-reset').onclick = e => { e.preventDefault(); e.stopPropagation(); ensureActiveCell(); window.v4ResetSize(); };

    wrapper.insertBefore(miniBar, innerHost);

    // Interactive MS Word Column Ruler (1 marker & draggable divider per column!)
    const ruler = document.createElement('div');
    ruler.className = 'msword-col-ruler no-print';
    const totalRulerW = colWidthsNow.reduce((a, b) => a + Math.max(18, Math.round(b || 60)), 0);
    if (totalRulerW > 0) ruler.style.width = totalRulerW + 'px';
    cols.forEach((_, ci) => {
      const rCell = document.createElement('div');
      rCell.className = 'msword-ruler-col';
      rCell.style.width = Math.max(18, Math.round(colWidthsNow[ci] || 60)) + 'px';
      rCell.textContent = `C${ci + 1}`;
      rCell.title = `कॉलम ${ci + 1} चुनें`;
      rCell.addEventListener('click', ev => {
        if (ev.target.closest('.msword-ruler-thumb')) return;
        window.wordSelectColByIndex(table, ci);
      });
      const thumb = document.createElement('span');
      thumb.className = 'msword-ruler-thumb';
      thumb.title = `कॉलम ${ci + 1} चौड़ाई खींचकर बदलें`;
      thumb.addEventListener('pointerdown', ev => startColumnResize(ev, table, ci), { passive: false });
      rCell.appendChild(thumb);
      ruler.appendChild(rCell);
    });
    wrapper.insertBefore(ruler, innerHost);

    // 1. Add Entire Table Corner Resizer (Bottom-Right)
    const corner = document.createElement('div');
    corner.className = 'table-corner-resizer no-print';
    corner.innerHTML = '⇲';
    corner.title = 'टेबल का संपूर्ण आकार खींचकर छोटा/बड़ा करें (Drag to Resize Table)';
    corner.addEventListener('pointerdown', startTableCornerResize, { passive: false });
    wrapper.appendChild(corner);

    // 2. Add Entire Table Bottom Bar Resizer
    const bBar = document.createElement('div');
    bBar.className = 'table-bottom-bar-resizer no-print';
    bBar.title = 'टेबल की ऊंचाई खींचें (Drag Table Height)';
    bBar.addEventListener('pointerdown', startTableBottomResize, { passive: false });
    wrapper.appendChild(bBar);

    // 3. Add Entire Table Right Bar Resizer
    const rBar = document.createElement('div');
    rBar.className = 'table-right-bar-resizer no-print';
    rBar.title = 'टेबल की चौड़ाई खींचें (Drag Table Width)';
    rBar.addEventListener('pointerdown', startTableRightResize, { passive: false });
    wrapper.appendChild(rBar);

    // 4. Add Column & Row Resizers to header cells (thead)
    table.querySelectorAll('thead th').forEach(th => {
      th.style.position = 'relative';
      const colResizer = document.createElement('span');
      colResizer.className = 'table-col-resizer no-print';
      colResizer.contentEditable = 'false';
      colResizer.title = 'कॉलम चौड़ाई खींचकर बदलें';
      colResizer.addEventListener('pointerdown', startColumnResize, { passive: false });

      const rowResizer = document.createElement('span');
      rowResizer.className = 'table-row-resizer no-print';
      rowResizer.contentEditable = 'false';
      rowResizer.title = 'हेडर रो ऊंचाई खींचकर बदलें';
      rowResizer.addEventListener('pointerdown', startRowResize, { passive: false });

      th.append(colResizer, rowResizer);
    });

    // 5. Add Column Resizers and Row Resizers to tbody cells
    table.querySelectorAll('tbody tr').forEach(tr => {
      [...tr.cells].forEach(cell => {
        cell.style.position = 'relative';

        const cResizer = document.createElement('span');
        cResizer.className = 'table-col-resizer no-print';
        cResizer.contentEditable = 'false';
        cResizer.title = 'कॉलम चौड़ाई बदलें';
        cResizer.addEventListener('pointerdown', startColumnResize, { passive: false });

        const rResizer = document.createElement('span');
        rResizer.className = 'table-row-resizer no-print';
        rResizer.contentEditable = 'false';
        rResizer.title = 'रो ऊंचाई बदलें';
        rResizer.addEventListener('pointerdown', startRowResize, { passive: false });

        cell.append(cResizer, rResizer);
      });
    });

    syncVerticalGridOverlays(table, colWidthsNow);
  });

  // Restore saved table sizes
  restoreTableSizes();
}

function officeSwitch(name) {
  document.querySelectorAll('.office-tab').forEach(x => x.classList.toggle('active', x.dataset.ribbon === name));
  document.querySelectorAll('[data-ribbon-panel]').forEach(x => x.classList.toggle('active', x.dataset.ribbonPanel === name));
}

function officeInit() {
  richEnsureEditable();
  richRestoreStyles();
  installTableResizeHandles();
  window.updateRibbonStickyOffsets?.();
  window.addEventListener('resize', () => window.updateRibbonStickyOffsets?.(), { passive: true });
  document.addEventListener('selectionchange', richSaveSelection);
  document.addEventListener('touchend', () => setTimeout(richSaveSelection, 0), { passive: true });
  document.addEventListener('click', e => {
    const justOpened = (Date.now() - (window.__wordPopoverOpenedAt || 0)) < 80;
    if (!justOpened && !e.target.closest('#wordPopover') && !e.target.closest('.word-swatch-btn') && !e.target.closest('[onclick*="openWordPopover"]') && !e.target.closest('#officeInsertLink, #officeInsertText')) {
      closeWordPopover();
    }
    const t = e.target.closest('.a4-landscape-page [contenteditable="true"]');
    if (t) {
      officeTarget = t;
      const cell = t.closest('td,th');
      if (cell) selectWordCellVisual(cell);
      updateWordContextFooter(t, window.getSelection()?.toString()?.trim() || '');
      syncRibbonActiveStates();
      if (formatPainterData) applyFormatPainterToTarget(t);
    }
  });
  document.addEventListener('pointerdown', e => {
    if (e.target.closest('#selectionMiniBar') || e.target.closest('#previewToolbar') || e.target.closest('#officeRibbonWrap') || e.target.closest('#wordPopover')) return;
    setTimeout(() => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.toString().trim()) {
        document.getElementById('selectionMiniBar')?.classList.remove('visible');
      }
    }, 120);
  });
  document.querySelectorAll('.office-tab').forEach(t => t.addEventListener('click', () => officeSwitch(t.dataset.ribbon)));
  document.querySelectorAll('#officeRibbonWrap .office-btn, #officeRibbonWrap .word-swatch-btn').forEach(b => {
    b.addEventListener('pointerdown', e => e.preventDefault());
  });
  document.querySelectorAll('.office-btn[data-cmd]').forEach(b => {
    b.addEventListener('click', () => richExec(b.dataset.cmd, b.dataset.value || null));
  });
  document.getElementById('btnFormatPainter')?.addEventListener('dblclick', () => toggleFormatPainter(true));
  document.getElementById('officeFontName')?.addEventListener('change', e => richSetFont(e.target.value));
  document.getElementById('officeFontSize')?.addEventListener('change', e => richSetSize(e.target.value));
  document.getElementById('officeLineHeight')?.addEventListener('change', e => richLineHeight(e.target.value));
  document.getElementById('officeBlockStyle')?.addEventListener('change', e => richExec('formatBlock', e.target.value));
  document.getElementById('officeInsertDate')?.addEventListener('click', richInsertDate);
  document.getElementById('officePastePlain')?.addEventListener('click', richPastePlain);
  document.getElementById('officeClearCellStyle')?.addEventListener('click', richClearCell);
  document.getElementById('officeCellBold')?.addEventListener('click', () => {
    const c = getWordCell();
    if (!c) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
    wordRecordUndo();
    c.style.fontWeight = c.style.fontWeight === '700' ? '' : '700';
    richAfterEdit();
    syncRibbonActiveStates();
  });
  document.getElementById('wordFindInput')?.addEventListener('input', e => wordFindSearch(e.target.value));
  document.getElementById('wordFindInput')?.addEventListener('keydown', e => {
    if (e.key === 'Enter') { e.preventDefault(); wordFindStep(e.shiftKey ? -1 : 1); }
  });
  document.addEventListener('input', e => {
    if (e.target.closest('.a4-landscape-page [contenteditable="true"]')) {
      richAfterEdit();
      updateWordContextFooter(e.target, '');
      clearTimeout(wordHistory.typingTimer);
      wordHistory.typingTimer = setTimeout(() => wordRecordUndo(), 900);
    }
  });
  window.addEventListener('beforeunload', () => { try { richSaveStyles(); window.__pmsFreeSaveOnly?.(); } catch (e) { } });
  if (typeof window.freeInit === 'function') window.freeInit();
  updateUndoRedoButtons();
}

const _renderAllBeforeOffice = window.renderAll;
window.renderAll = function (...args) {
  try { richSaveStyles(); } catch (e) { }
  const result = _renderAllBeforeOffice.apply(this, args);
  setTimeout(() => { richEnsureEditable(); richRestoreStyles(); installTableResizeHandles(); restoreTableSizes(); }, 0);
  return result;
};

document.addEventListener('keydown', e => {
  const mod = e.ctrlKey || e.metaKey;
  const t = richGetTarget(e.target);

  // Ctrl+H opens Word Find & Replace anywhere in document
  if (mod && e.key.toLowerCase() === 'h') {
    e.preventDefault();
    toggleOfficeRibbon(true);
    officeSwitch('find');
    setTimeout(() => document.getElementById('wordFindInput')?.focus(), 40);
    return;
  }

  if (!t) return;

  // Tab / Shift+Tab cell navigation just like MS Word tables
  if (e.key === 'Tab' && t.closest('table')) {
    e.preventDefault();
    const cells = [...t.closest('table').querySelectorAll('td[contenteditable="true"], th[contenteditable="true"]')].filter(c => c.offsetParent !== null);
    const idx = cells.indexOf(t);
    const next = cells[idx + (e.shiftKey ? -1 : 1)];
    if (next) {
      next.focus();
      const r = document.createRange();
      r.selectNodeContents(next);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
      richSaveSelection();
    }
    return;
  }

  if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); wordUndo(); return; }
  if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); wordRedo(); return; }
  if (mod && e.key.toLowerCase() === 'b') { e.preventDefault(); richExec('bold'); return; }
  if (mod && e.key.toLowerCase() === 'i') { e.preventDefault(); richExec('italic'); return; }
  if (mod && e.key.toLowerCase() === 'u') { e.preventDefault(); richExec('underline'); return; }
  if (mod && e.shiftKey && e.key.toLowerCase() === 'c') { e.preventDefault(); toggleFormatPainter(false); return; }
});

// DOM Ready Initialization
window.addEventListener('DOMContentLoaded', async () => {
  loadFromLocalStorage();
  const hideHighlight = localStorage.getItem('pms_monthly_hide_highlights') === 'true';
  if (hideHighlight) document.body.classList.add('hide-highlights');

  const savedLayout = localStorage.getItem('pms_monthly_view_layout') || 'split';
  setViewLayoutMode(savedLayout);

  const savedRibbon = localStorage.getItem('pms_monthly_ribbon_open');
  const ribbonOpen = savedRibbon === null ? true : savedRibbon === '1';
  toggleOfficeRibbon(ribbonOpen);

  applyDocFontScale();
  renderAll();
  officeInit();

  // Auto-fit document to mobile viewport on first visit so pages don't clip off horizontally
  const savedZoomRaw = localStorage.getItem('pms_monthly_zoom_scale');
  if (savedZoomRaw) {
    const z = parseFloat(savedZoomRaw);
    if (Number.isFinite(z) && z >= 0.25 && z <= 1.5) currentZoomScale = z;
    applyZoom();
  } else if (window.innerWidth < 768) {
    fitDocumentWidth(true);
  } else {
    applyZoom();
  }

  // Restore saved applied font family & size
  try {
    const savedFont = localStorage.getItem('pms_monthly_applied_font_family');
    if (savedFont && typeof applyFontFamilyToAll === 'function') {
      applyFontFamilyToAll(savedFont);
    }
    const savedSize = localStorage.getItem('pms_monthly_applied_font_size');
    if (savedSize && typeof applyFontSizeToAll === 'function') {
      applyFontSizeToAll(parseFloat(savedSize));
    }
  } catch (e) { }

  // Initial A4 Fit check
  setTimeout(() => {
    if (typeof autoShrinkToFitA4 === 'function') autoShrinkToFitA4(false);
  }, 100);
  uxSectionSetup();
  uxUpdateProgress();
  const search = document.getElementById('uxFieldSearch');
  if (search) search.addEventListener('input', e => uxSearchFields(e.target.value));
  if (typeof window.syncAllFromCloud === "function") await window.syncAllFromCloud();
  if (window.feather) { try { feather.replace(); } catch (e) { } }
});

/* ============================================================
   WORD + TOUCH TABLE EDITOR v5 JS (UNIFIED & CONFLICT-FREE)
   ============================================================ */
(function () {
  'use strict';
  let v4Drag = null;

  const $ = s => document.querySelector(s);
  const $$ = s => [...document.querySelectorAll(s)];

  function beginPointerDrag(e, type, target) {
    if (e.button !== undefined && e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    target?.setPointerCapture?.(e.pointerId);

    const row = target.closest('tr');
    const table = target.closest('.report-table, .student-matrix-table');
    const { sy } = table ? getTableScale(table) : { sy: 1 };
    if (table) {
      [...table.rows].forEach(r => {
        if (!r.style.height) {
          const rh = Math.round(r.offsetHeight || (r.getBoundingClientRect().height / (sy || 1)));
          if (rh > 10) r.style.setProperty('height', rh + 'px', 'important');
        }
      });
      table.style.removeProperty('height');
      table.style.removeProperty('--pms-table-print-height');
      delete table.dataset.explicitHeight;
    }
    const rowStartH = row ? Math.round(row.offsetHeight || (row.getBoundingClientRect().height / (sy || 1))) : 28;
    v4Drag = {
      type, target, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
      row, table, sy: sy || 1,
      rowStartH
    };
    target.classList.add('active-drag');
    document.body.style.userSelect = 'none';
    document.body.style.touchAction = 'none';
    showSizePill(e.clientX, e.clientY, `Row ${Math.round(v4Drag.rowStartH)}px`);
  }

  function movePointer(e) {
    if (!v4Drag) return;
    e.preventDefault();
    const d = v4Drag;
    const dy = (e.clientY - d.startY) / (d.sy || 1);
    if (d.type === 'row' && d.row) {
      const h = Math.max(14, Math.round(d.rowStartH + dy));
      d.row.style.setProperty('height', h + 'px', 'important');
      [...d.row.cells].forEach(c => {
        if ((c.rowSpan || 1) === 1) {
          c.style.setProperty('height', h + 'px', 'important');
          c.style.setProperty('min-height', h + 'px', 'important');
        }
      });
      const hInp = document.getElementById('tableRowHInput');
      const qHInp = document.getElementById('quickRowHInput');
      if (hInp) hInp.value = h;
      if (qHInp) qHInp.value = h;
      const hudH = d.table?.closest?.('.table-drag-wrapper')?.querySelector('.hud-row-h');
      if (hudH) hudH.value = h;
      showSizePill(e.clientX, e.clientY, `Row ${h}px`);
    }
  }

  window.__pmsSyncActiveTableHud = function (table, rIdx, cIdx, wPx, hPx) {
    const wrap = table?.closest?.('.table-drag-wrapper');
    if (!wrap) return;
    const rc = wrap.querySelector('.hud-rc-badge');
    const wIn = wrap.querySelector('.hud-col-w');
    const hIn = wrap.querySelector('.hud-row-h');
    if (rc) rc.textContent = `R${rIdx}:C${cIdx}`;
    if (wIn && document.activeElement !== wIn) wIn.value = wPx;
    if (hIn && document.activeElement !== hIn) hIn.value = hPx;
    const rulerCols = wrap.querySelectorAll('.msword-ruler-col');
    rulerCols.forEach((colEl, idx) => colEl.classList.toggle('is-sel-col', idx === cIdx - 1));
  };

  function endPointerDrag(e) {
    if (!v4Drag) return;
    e.preventDefault();
    v4Drag.target?.classList.remove('active-drag');
    document.body.style.userSelect = '';
    document.body.style.touchAction = '';
    hideSizePill();
    if (v4Drag.table) syncVerticalGridOverlays(v4Drag.table);
    try { if (typeof saveTableSizes === 'function') saveTableSizes(); } catch (_) { }
    try { if (typeof richAfterEdit === 'function') richAfterEdit(); } catch (_) { }
    v4Drag = null;
  }

  function showSizePill(x, y, text) {
    let p = $('#v4SizePill');
    if (!p) {
      p = document.createElement('div');
      p.id = 'v4SizePill'; p.className = 'v4-size-pill no-print';
      document.body.appendChild(p);
    }
    p.textContent = text; p.style.left = (x + 12) + 'px'; p.style.top = (y - 38) + 'px'; p.style.display = 'block';
  }
  function hideSizePill() { const p = $('#v4SizePill'); if (p) p.style.display = 'none'; }

  function installV4Handles() {
    $$('.a4-landscape-page .report-table, .a4-landscape-page .student-matrix-table').forEach(table => {
      let wrap = table.closest('.v4-table-wrapper');
      if (!wrap) {
        wrap = document.createElement('div');
        wrap.className = 'v4-table-wrapper';
        table.parentNode.insertBefore(wrap, table);
        wrap.appendChild(table);
      }

      const dragWrap = table.closest('.table-drag-wrapper');
      if (dragWrap) dragWrap.style.overflow = 'visible';

      table.querySelectorAll('.v4-row-grip,.v4-col-grip').forEach(x => x.remove());

      // Add ONE clean touch-friendly row grip on the left edge of the first cell of EVERY row (thead + tbody)
      table.querySelectorAll('thead tr, tbody tr').forEach(row => {
        const firstCell = row.cells[0];
        if (!firstCell) return;
        firstCell.style.position = 'relative';
        const grip = document.createElement('span');
        grip.className = 'v4-row-grip no-print';
        grip.textContent = '↕';
        grip.title = 'रो ऊंचाई खींचकर बदलें';
        grip.addEventListener('pointerdown', e => beginPointerDrag(e, 'row', grip), { passive: false });
        firstCell.appendChild(grip);
      });
    });
  }
  window.__pmsInstallV4Handles = installV4Handles;

  // Unified public table actions (delegating to safe v5 engine, zero native alerts)
  window.v4AddRow = () => richAddRow(false);
  window.v4AddRowAbove = () => richAddRow(true);
  window.v4DeleteRow = () => richDeleteRow();
  window.v4AddColumn = () => richAddCol();
  window.v4DeleteColumn = () => richDeleteCol();
  window.v4AutoFit = () => richAutoFitTable();
  window.v4ResetSize = () => {
    const tbl = getWordTable();
    if (!tbl) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
    wordRecordUndo();
    tbl.style.width = '';
    tbl.style.height = '';
    tbl.style.tableLayout = '';
    tbl.style.removeProperty('--pms-table-print-width');
    tbl.style.removeProperty('--pms-table-print-height');
    delete tbl.dataset.explicitHeight;
    tbl.querySelectorAll('colgroup col, tr, th, td').forEach(c => {
      c.style.width = ''; c.style.height = ''; c.style.minWidth = ''; c.style.minHeight = '';
      c.style.paddingTop = ''; c.style.paddingBottom = '';
    });
    try {
      const sizes = JSON.parse(localStorage.getItem('pms_monthly_table_sizes_v2') || '{}');
      delete sizes[tbl.id];
      localStorage.setItem('pms_monthly_table_sizes_v2', JSON.stringify(sizes));
    } catch (_) { }
    installV4Handles();
    richAfterEdit();
    showToast('टेबल का आकार रीसेट किया गया', 'info');
  };
  window.v4ToggleBorders = () => {
    const tbl = getWordTable();
    if (!tbl) { showToast('पहले किसी टेबल सेल पर क्लिक करें', 'warning'); return; }
    wordRecordUndo();
    const current = tbl.dataset.v4Borders !== 'off';
    tbl.dataset.v4Borders = current ? 'off' : 'on';
    tbl.querySelectorAll('th,td').forEach(c => {
      const val = current ? 'none' : '1px solid #000';
      c.style.setProperty('border', val, 'important');
    });
    richAfterEdit();
    showToast(current ? 'टेबल बॉर्डर हटाए गए' : 'टेबल बॉर्डर चालू किए गए', 'info');
  };

  document.addEventListener('pointermove', movePointer, { passive: false });
  document.addEventListener('pointerup', endPointerDrag, { passive: false });
  document.addEventListener('pointercancel', endPointerDrag, { passive: false });

  const oldRenderAll = window.renderAll;
  if (typeof oldRenderAll === 'function' && !oldRenderAll.__v4Wrapped) {
    const wrapped = function (...args) {
      const result = oldRenderAll.apply(this, args);
      setTimeout(installV4Handles, 120);
      return result;
    };
    wrapped.__v4Wrapped = true;
    window.renderAll = wrapped;
  }

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
      installV4Handles();
      try { feather.replace(); } catch (_) { }
    }, 250);
  });
})();
