// PMS Monthly Report - Complete Sejda PDF Editor Tools Suite
// Whiteout, Signature Pad (Draw/Type/Upload/Vault), Fillable Forms, Links, Sticky Notes, Shape Fill/Opacity, & Multi-Page Controls

(function () {
  'use strict';

  const SIGN_VAULT_KEY = 'pms_sejda_signatures_v1';
  const EXTRA_PAGES_KEY = 'pms_sejda_extra_pages_v1';

  window.__sejdaShapeStyle = { fill: 'none', opacity: 1 };

  function api() {
    return window.__pmsFreeApi || null;
  }

  /* ==================== 1. WHITEOUT (SEJDA MASK RECTANGLE) ==================== */
  window.sejdaSpawnWhiteout = function (pageEl, x = 80, y = 80, w = 150, h = 34) {
    const a = api();
    const page = pageEl || a?.getActivePage();
    if (!a || !page) return null;
    window.wordRecordUndo?.();
    const box = a.buildFreeBox({
      type: 'whiteout',
      extraClass: 'sejda-whiteout',
      left: Math.max(4, Math.round(x)),
      top: Math.max(4, Math.round(y)),
      width: Math.max(24, Math.round(w)),
      height: Math.max(16, Math.round(h)),
      hasBorder: false,
      contentHtml: '',
      contentStyle: 'background:#ffffff;width:100%;height:100%;padding:0;'
    });
    page.appendChild(box);
    a.saveFreeLayer();
    a.selectCanvasElement(box, page);
    window.showToast?.('⬜ Whiteout जोड़ा गया — खींचकर कहीं भी रखें व साइज़ बदलें', 'info');
    return box;
  };

  /* ==================== 2. SIGNATURE STUDIO (DRAW / TYPE / UPLOAD / SAVED) ==================== */
  const signState = {
    tab: 'draw',
    ink: '#0f172a',
    penW: 2.8,
    drawing: false,
    hasStroke: false,
    typeFont: "'Segoe Script', 'Brush Script MT', cursive",
    padInited: false
  };

  function getSavedSignatures() {
    try { return JSON.parse(localStorage.getItem(SIGN_VAULT_KEY) || '[]'); } catch (_) { return []; }
  }

  function saveSignatureToVault(dataUrl) {
    const list = getSavedSignatures().filter(u => u !== dataUrl);
    list.unshift(dataUrl);
    if (list.length > 8) list.pop();
    try { localStorage.setItem(SIGN_VAULT_KEY, JSON.stringify(list)); } catch (_) { }
    renderSavedSignaturesGrid();
  }

  function renderSavedSignaturesGrid() {
    const grid = document.getElementById('sejdaSavedSignsGrid');
    if (!grid) return;
    const list = getSavedSignatures();
    if (!list.length) {
      grid.innerHTML = `<div class="col-span-2 text-center text-xs text-slate-400 py-5">कोई सहेजा हुआ हस्ताक्षर नहीं है — ऊपर Draw या Type से बनाएँ</div>`;
      return;
    }
    grid.innerHTML = list.map((url, idx) => `
      <div class="relative bg-white rounded-lg p-2 border border-slate-300 flex items-center justify-center h-20 cursor-pointer hover:ring-2 hover:ring-sky-500 transition" onclick="sejdaPlaceSignatureUrl('${url.replace(/'/g, "\\'")}')">
        <img src="${url}" alt="Sign ${idx + 1}" class="max-h-full max-w-full object-contain pointer-events-none">
        <button type="button" onclick="event.stopPropagation();sejdaDeleteSavedSignature(${idx})" class="absolute top-1 right-1 w-5 h-5 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center hover:bg-rose-500" title="हटाएँ">✕</button>
      </div>
    `).join('');
  }

  window.sejdaDeleteSavedSignature = function (idx) {
    const list = getSavedSignatures();
    list.splice(idx, 1);
    localStorage.setItem(SIGN_VAULT_KEY, JSON.stringify(list));
    renderSavedSignaturesGrid();
  };

  window.sejdaPlaceSignatureUrl = function (dataUrl) {
    const a = api();
    const page = a?.getActivePage();
    if (!a || !page || !dataUrl) return;
    window.wordRecordUndo?.();
    const box = a.buildFreeBox({
      type: 'sign',
      extraClass: 'sejda-sign-box',
      left: 780,
      top: 620,
      width: 190,
      height: 76,
      hasBorder: false,
      contentHtml: `<img src="${dataUrl}" alt="Signature" style="width:100%;height:100%;object-fit:contain;display:block;pointer-events:none;">`,
      contentStyle: 'padding:2px;'
    });
    page.appendChild(box);
    a.saveFreeLayer();
    window.sejdaCloseSignModal();
    a.selectCanvasElement(box, page);
    window.showToast?.('✍️ हस्ताक्षर पेज पर जोड़ा गया — कहीं भी मूव व रिसाइज़ करें', 'success');
  };

  function initSignPad() {
    const canvas = document.getElementById('sejdaSignPad');
    if (!canvas || signState.padInited) return;
    signState.padInited = true;

    const ctx = canvas.getContext('2d');
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const getPos = e => {
      const r = canvas.getBoundingClientRect();
      return {
        x: ((e.clientX - r.left) / (r.width || 1)) * canvas.width,
        y: ((e.clientY - r.top) / (r.height || 1)) * canvas.height
      };
    };

    canvas.addEventListener('pointerdown', e => {
      e.preventDefault();
      canvas.setPointerCapture?.(e.pointerId);
      signState.drawing = true;
      signState.hasStroke = true;
      const p = getPos(e);
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.strokeStyle = signState.ink;
      ctx.lineWidth = signState.penW * 2;
    }, { passive: false });

    canvas.addEventListener('pointermove', e => {
      if (!signState.drawing) return;
      e.preventDefault();
      const p = getPos(e);
      ctx.lineTo(p.x, p.y);
      ctx.stroke();
    }, { passive: false });

    const end = () => { signState.drawing = false; };
    canvas.addEventListener('pointerup', end, { passive: true });
    canvas.addEventListener('pointercancel', end, { passive: true });
  }

  window.sejdaOpenSignModal = function () {
    const modal = document.getElementById('sejdaSignModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    initSignPad();
    renderSavedSignaturesGrid();
    window.sejdaSwitchSignTab(signState.tab || 'draw');
  };

  window.sejdaCloseSignModal = function () {
    document.getElementById('sejdaSignModal')?.classList.add('hidden');
  };

  window.sejdaSwitchSignTab = function (tab) {
    signState.tab = tab;
    document.querySelectorAll('[data-sign-tab]').forEach(b => {
      const act = b.dataset.signTab === tab;
      b.classList.toggle('bg-sky-600', act);
      b.classList.toggle('text-white', act);
      b.classList.toggle('bg-slate-800', !act);
      b.classList.toggle('text-slate-300', !act);
    });
    ['draw', 'type', 'saved'].forEach(p => {
      const el = document.getElementById(`sejdaSignPanel_${p}`);
      if (el) el.classList.toggle('hidden', p !== tab);
    });
    if (tab === 'type') window.sejdaUpdateTypedSignPreview();
  };

  window.sejdaSetSignInk = function (color) {
    signState.ink = color || '#0f172a';
    window.sejdaUpdateTypedSignPreview();
  };

  window.sejdaClearSignPad = function () {
    const canvas = document.getElementById('sejdaSignPad');
    if (!canvas) return;
    canvas.getContext('2d').clearRect(0, 0, canvas.width, canvas.height);
    signState.hasStroke = false;
  };

  window.sejdaUpdateTypedSignPreview = function () {
    const inp = document.getElementById('sejdaSignTypeInput');
    const fontSel = document.getElementById('sejdaSignTypeFont');
    const prev = document.getElementById('sejdaSignTypePreview');
    if (!prev) return;
    const text = (inp?.value || 'प्रभारी प्रधानाचार्या').trim();
    const font = fontSel?.value || signState.typeFont;
    prev.style.fontFamily = font;
    prev.style.color = signState.ink;
    prev.textContent = text;
  };

  window.sejdaApplySignatureFromModal = function () {
    if (signState.tab === 'draw') {
      const canvas = document.getElementById('sejdaSignPad');
      if (!canvas || !signState.hasStroke) {
        window.showToast?.('पहले नीचे खाली पैड पर हस्ताक्षर बनाएं', 'warning');
        return;
      }
      const url = canvas.toDataURL('image/png');
      saveSignatureToVault(url);
      window.sejdaPlaceSignatureUrl(url);
    } else if (signState.tab === 'type') {
      const text = (document.getElementById('sejdaSignTypeInput')?.value || '').trim();
      if (!text) { window.showToast?.('पहले नाम टाइप करें', 'warning'); return; }
      const font = document.getElementById('sejdaSignTypeFont')?.value || signState.typeFont;
      const off = document.createElement('canvas');
      off.width = 520;
      off.height = 160;
      const ctx = off.getContext('2d');
      ctx.font = `italic 600 54px ${font}`;
      ctx.fillStyle = signState.ink;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 260, 82);
      const url = off.toDataURL('image/png');
      saveSignatureToVault(url);
      window.sejdaPlaceSignatureUrl(url);
    }
  };

  /* ==================== 3. FORMS (FIELDS, CHECKBOX, RADIO, DROPDOWN, ✓/✗) ==================== */
  window.sejdaAddFormField = function (kind, optsStr = 'Yes, No, Pending') {
    const a = api();
    const page = a?.getActivePage();
    if (!a || !page) return null;
    window.wordRecordUndo?.();

    let width = 170;
    let height = 34;
    let contentHtml = '';
    let extraClass = 'sejda-form-box';
    let type = 'form';

    if (kind === 'check' || kind === 'cross') {
      width = 36;
      height = 36;
      type = 'text';
      contentHtml = `<div style="font-size:20px;font-weight:900;line-height:1;text-align:center;color:${kind === 'check' ? '#15803d' : '#dc2626'};">${kind === 'check' ? '✓' : '✗'}</div>`;
    } else if (kind === 'text') {
      contentHtml = `<input type="text" class="sejda-form-input" placeholder="यहाँ लिखें…" value="">`;
    } else if (kind === 'textarea') {
      width = 230;
      height = 76;
      contentHtml = `<textarea class="sejda-form-input" style="height:100%;resize:none;" placeholder="विवरण लिखें…"></textarea>`;
    } else if (kind === 'checkbox') {
      width = 140;
      height = 30;
      contentHtml = `<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#0f172a;font-weight:600;"><input type="checkbox" style="width:15px;height:15px;"><span contenteditable="true">विकल्प ✓</span></label>`;
    } else if (kind === 'radio') {
      width = 140;
      height = 30;
      const grp = 'rg_' + Date.now().toString(36);
      contentHtml = `<label style="display:flex;align-items:center;gap:6px;font-size:12px;color:#0f172a;font-weight:600;"><input type="radio" name="${grp}" style="width:15px;height:15px;"><span contenteditable="true">चयन ◉</span></label>`;
    } else if (kind === 'dropdown') {
      width = 175;
      height = 34;
      const opts = (optsStr || 'Yes,No').split(',').map(s => s.trim()).filter(Boolean);
      contentHtml = `<select class="sejda-form-input">${opts.map(o => `<option value="${o}">${o}</option>`).join('')}</select>`;
    }

    const box = a.buildFreeBox({
      type,
      extraClass,
      left: 110,
      top: 130,
      width,
      height,
      hasBorder: false,
      contentHtml,
      contentStyle: 'padding:2px 4px;'
    });
    page.appendChild(box);
    window.richEnsureEditable?.();
    a.saveFreeLayer();
    a.selectCanvasElement(box, page);
    window.showToast?.('☑️ फ़ॉर्म फ़ील्ड जोड़ा गया', 'success');
    return box;
  };

  /* ==================== 4. LINKS & STICKY NOTES (ANNOTATE) ==================== */
  window.sejdaSpawnLinkBox = function (url, label) {
    const a = api();
    const page = a?.getActivePage();
    if (!a || !page || !url) return null;
    const cleanUrl = url.trim();
    const cleanLabel = (label || cleanUrl).trim();
    window.wordRecordUndo?.();
    const box = a.buildFreeBox({
      type: 'link',
      extraClass: 'sejda-link-box',
      left: 100,
      top: 110,
      width: 210,
      hasBorder: false,
      contentHtml: `<a href="${cleanUrl}" ${cleanUrl.startsWith('#') ? '' : 'target="_blank" rel="noopener"'} style="color:#0369a1;text-decoration:underline;font-weight:700;font-size:12px;display:block;">🔗 ${cleanLabel}</a>`,
      contentStyle: 'background:rgba(224,242,254,0.75);padding:4px 8px;border-radius:4px;'
    });
    page.appendChild(box);
    a.saveFreeLayer();
    a.selectCanvasElement(box, page);
    window.showToast?.('🔗 क्लिक करने योग्य लिंक जोड़ा गया', 'success');
    return box;
  };

  window.sejdaSpawnStickyNote = function (initialText = '📌 टिप्पणी / रिमार्क यहाँ लिखें…') {
    const a = api();
    const page = a?.getActivePage();
    if (!a || !page) return null;
    window.wordRecordUndo?.();
    const box = a.buildFreeBox({
      type: 'note',
      extraClass: 'sejda-sticky-note',
      left: 120,
      top: 120,
      width: 210,
      height: 82,
      hasBorder: true,
      contentHtml: initialText,
      contentStyle: 'background:#fef08a;color:#713f12;font-size:11.5px;font-weight:600;padding:6px 8px;'
    });
    page.appendChild(box);
    window.richEnsureEditable?.();
    a.saveFreeLayer();
    box.querySelector('.free-box-content')?.focus();
    window.showToast?.('💬 स्टिकी नोट जोड़ा गया', 'success');
    return box;
  };

  /* ==================== 5. SHAPE FILL / OPACITY & IMAGE TRANSFORM ==================== */
  window.sejdaSetShapeFill = function (color) {
    window.__sejdaShapeStyle.fill = color || 'none';
    const sel = api()?.getSelected();
    if (sel?.kind === 'svg') {
      window.wordRecordUndo?.();
      const target = sel.el.querySelector('rect,ellipse,polygon') || sel.el;
      target.setAttribute('fill', color || 'none');
      api().saveFreeLayer();
    }
    window.showToast?.(`Shape फ़िल: ${color === 'none' ? 'पारदर्शी' : color}`, 'info');
  };

  window.sejdaSetShapeOpacity = function (op) {
    const val = Math.max(0.15, Math.min(1, parseFloat(op) || 1));
    window.__sejdaShapeStyle.opacity = val;
    const sel = api()?.getSelected();
    if (sel) {
      window.wordRecordUndo?.();
      if (sel.kind === 'svg') sel.el.setAttribute('opacity', String(val));
      else sel.el.style.opacity = String(val);
      api()?.saveFreeLayer();
    }
    window.showToast?.(`Opacity: ${Math.round(val * 100)}%`, 'info');
  };

  window.sejdaTransformSelected = function (action) {
    const sel = api()?.getSelected();
    if (!sel) {
      window.showToast?.('पहले 👆 टैप & मूव से कोई इमेज/हस्ताक्षर/बॉक्स चुनें', 'warning');
      return;
    }
    window.wordRecordUndo?.();
    const target = sel.el.querySelector?.('img') || sel.el.querySelector?.('.free-box-content') || sel.el;
    let rot = parseFloat(target.dataset.rot || '0');
    let flipX = parseFloat(target.dataset.flipX || '1');
    if (action === 'rotate90') rot = (rot + 90) % 360;
    else if (action === 'flipH') flipX = flipX * -1;
    target.dataset.rot = String(rot);
    target.dataset.flipX = String(flipX);
    target.style.transform = `rotate(${rot}deg) scaleX(${flipX})`;
    target.style.transformOrigin = 'center center';
    api().saveFreeLayer();
    window.showToast?.(action === 'rotate90' ? `↻ ${rot}° घुमाया गया` : '⇄ फ़्लिप किया गया', 'info');
  };

  /* ==================== 6. SEJDA PAGE MANAGEMENT (ADD / DUPLICATE / ROTATE / REORDER) ==================== */
  function saveExtraPages() {
    try {
      const extras = [...document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]')].map(pg => {
        const badge = document.getElementById(`badge_${pg.id}`);
        return {
          id: pg.id,
          afterId: pg.dataset.afterId || 'page3',
          orientation: pg.dataset.orientation || 'landscape',
          html: pg.innerHTML,
          badgeTitle: badge?.dataset?.title || 'कस्टम अतिरिक्त पृष्ठ'
        };
      });
      localStorage.setItem(EXTRA_PAGES_KEY, JSON.stringify(extras));
    } catch (_) { }
  }

  function createExtraPageDom(spec) {
    const page = document.createElement('div');
    page.id = spec.id;
    page.className = 'a4-landscape-page hindi-body';
    page.dataset.sejdaExtra = '1';
    page.dataset.afterId = spec.afterId || 'page3';
    page.dataset.orientation = spec.orientation || 'landscape';
    if (spec.orientation === 'portrait') {
      page.classList.add('sejda-page-portrait');
    }
    page.innerHTML = spec.html || `
      <div class="official-header official-letterhead" aria-label="Header">
        <div class="letterhead-center" style="width:100%;">
          <div class="letterhead-title" contenteditable="true" spellcheck="false">कार्यालय पुलिस मॉडर्न स्कूल, रायबरेली (अतिरिक्त पृष्ठ)</div>
          <div class="letterhead-subtitle" contenteditable="true" spellcheck="false">25वीं वाहिनी पीएसी, रायबरेली</div>
        </div>
      </div>
      <div class="mt-4 p-4 border border-slate-300 rounded text-sm min-h-[120mm]" contenteditable="true">यहाँ नया विवरण टाइप करें या ऊपर से टेबल / इमेज / हस्ताक्षर डालें…</div>
    `;

    const badge = document.createElement('div');
    badge.id = `badge_${spec.id}`;
    badge.dataset.title = spec.badgeTitle || 'कस्टम अतिरिक्त पृष्ठ';
    badge.className = 'page-tag-badge w-full max-w-[297mm] text-left text-xs font-bold text-sky-400 mt-6 mb-1 flex items-center justify-between no-print px-1';
    badge.innerHTML = `
      <span>📄 ${badge.dataset.title}</span>
      <span class="flex items-center gap-1">
        <button type="button" onclick="sejdaTogglePageOrientation('${spec.id}')" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-600 text-[10px] text-slate-200">⟳ ओरिएंटेशन</button>
        <button type="button" onclick="sejdaDeleteAddedPage('${spec.id}')" class="px-1.5 py-0.5 rounded bg-rose-600/30 hover:bg-rose-600 text-[10px] text-rose-200">🗑️ हटाएँ</button>
      </span>
    `;
    return { badge, page };
  }

  function restoreExtraPages() {
    if (document.body.classList.contains('docx-blank-mode')) return;
    let extras = [];
    try { extras = JSON.parse(localStorage.getItem(EXTRA_PAGES_KEY) || '[]'); } catch (_) { return; }
    if (!Array.isArray(extras) || !extras.length) return;
    const docWrap = document.getElementById('reportDocumentWrapper');
    if (!docWrap) return;
    extras.forEach(spec => {
      if (document.getElementById(spec.id)) return;
      const { badge, page } = createExtraPageDom(spec);
      const anchor = document.getElementById(spec.afterId) || docWrap.lastElementChild;
      if (anchor && anchor.parentNode === docWrap) {
        anchor.after(badge, page);
      } else {
        docWrap.append(badge, page);
      }
    });
    api()?.restoreFreeLayer?.();
    window.richEnsureEditable?.();
  }

  window.sejdaSaveExtraPages = saveExtraPages;

  window.sejdaAddPageAfter = function (isBlank = true) {
    if (isBlank && document.body.classList.contains('docx-blank-mode') && typeof window.docxAddBlankPage === 'function') {
      return window.docxAddBlankPage();
    }
    const a = api();
    const curPage = a?.getActivePage() || document.getElementById('page3') || document.getElementById('page1');
    if (!curPage) return;
    const curOrient = curPage.classList.contains('sejda-page-portrait') || document.body.classList.contains('docx-blank-portrait') ? 'portrait' : 'landscape';
    const newId = 'extraPage_' + Date.now().toString(36);
    const spec = {
      id: newId,
      afterId: curPage.id,
      orientation: curOrient,
      badgeTitle: isBlank ? 'अतिरिक्त पृष्ठ' : 'डुप्लिकेट पृष्ठ',
      html: isBlank ? '' : curPage.innerHTML
    };
    const { badge, page } = createExtraPageDom(spec);
    // Clean cloned transient handles if duplicated
    if (!isBlank) {
      page.querySelectorAll('#canvasSelectionOverlay, .no-print, .free-block-grip').forEach(x => x.remove());
      page.querySelectorAll('.table-col-resizer, .table-row-resizer, .v4-row-grip').forEach(x => x.remove());
    }
    curPage.after(badge, page);
    saveExtraPages();
    a?.restoreFreeLayer?.();
    window.richEnsureEditable?.();
    window.installTableResizeHandles?.();
    window.applyZoom?.();
    window.docxUpdateStatusBar?.();
    page.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.showToast?.(isBlank ? '📄 नया अतिरिक्त पृष्ठ जोड़ा गया' : '⎘ पृष्ठ की डुप्लिकेट बनाई गई', 'success');
  };

  window.sejdaDuplicatePage = function () {
    window.sejdaAddPageAfter(false);
  };

  window.sejdaTogglePageOrientation = function (pageId) {
    const page = (pageId && document.getElementById(pageId)) || api()?.getActivePage();
    if (!page) return;
    const isPort = page.classList.toggle('sejda-page-portrait');
    page.dataset.orientation = isPort ? 'portrait' : 'landscape';
    saveExtraPages();
    window.showToast?.(`पृष्ठ ओरिएंटेशन: ${isPort ? 'Portrait (210×297mm)' : 'Landscape (297×210mm)'}`, 'info');
  };

  window.sejdaMovePage = function (dir) {
    const page = api()?.getActivePage();
    const wrap = document.getElementById('reportDocumentWrapper');
    if (!page || !wrap) return;
    const pages = [...wrap.querySelectorAll('.a4-landscape-page')];
    const idx = pages.indexOf(page);
    const swapPage = pages[idx + dir];
    if (!swapPage) {
      window.showToast?.('यह पृष्ठ पहले से सीमा पर है', 'info');
      return;
    }
    const curBadge = page.previousElementSibling?.classList?.contains('page-tag-badge') ? page.previousElementSibling : null;
    const swapBadge = swapPage.previousElementSibling?.classList?.contains('page-tag-badge') ? swapPage.previousElementSibling : null;
    if (dir < 0) {
      const targetBefore = swapBadge || swapPage;
      if (curBadge) wrap.insertBefore(curBadge, targetBefore);
      wrap.insertBefore(page, targetBefore);
    } else {
      swapPage.after(...(curBadge ? [curBadge, page] : [page]));
    }
    saveExtraPages();
    page.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.showToast?.(dir < 0 ? '⬆ पृष्ठ ऊपर ले जाया गया' : '⬇ पृष्ठ नीचे ले जाया गया', 'info');
  };

  window.sejdaDeleteAddedPage = function (pageId) {
    if (typeof window.docxRemoveActiveOrLastExtraPage === 'function' && (document.body.classList.contains('docx-blank-mode') || !pageId)) {
      return window.docxRemoveActiveOrLastExtraPage(pageId);
    }
    const page = (pageId && document.getElementById(pageId)) || api()?.getActivePage();
    if (!page) return;
    if (page.dataset.sejdaExtra !== '1') {
      window.showToast?.('मुख्य रिपोर्ट के 3 पृष्ठ हटाए नहीं जा सकते — केवल अतिरिक्त जोड़े गए पृष्ठ हटाएँ', 'warning');
      return;
    }
    document.getElementById(`badge_${page.id}`)?.remove();
    page.remove();
    saveExtraPages();
    window.docxUpdateStatusBar?.();
    window.showToast?.('अतिरिक्त पृष्ठ हटाया गया', 'info');
  };

  window.addEventListener('DOMContentLoaded', () => {
    setTimeout(restoreExtraPages, 80);
  });
})();
