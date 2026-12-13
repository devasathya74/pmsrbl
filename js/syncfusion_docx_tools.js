// PMS Monthly Report - Syncfusion Online DOCX Editor Tools Suite
// Ribbon Layout (Classic/Simplified), Paragraph Styles, Page Setup, Watermark, Header/Footer, Bookmarks, TOC, Footnotes, Comments, Track Changes & Protection

(function () {
  'use strict';

  const DOCX_STATE_KEY = 'pms_syncfusion_docx_state_v1';

  const docxState = {
    ribbonSimplified: false,
    trackChanges: false,
    protection: 'none', // 'none' | 'revisions' | 'readonly'
    passcode: '',
    author: 'प्रभारी प्रधानाचार्या',
    layout: {
      paper: 'A4', // 'A4' | 'Letter' | 'Legal'
      margins: 'normal', // 'normal' | 'narrow' | 'moderate' | 'wide'
      bgColor: '#ffffff',
      watermark: '',
      customHeader: '',
      customFooter: '',
      showPageNums: false
    },
    comments: [], // { id, author, text, quote, targetId, time, resolved, replies: [{author,text,time}] }
    revisions: [], // { id, author, time, targetId, targetLabel, oldText, newText, status: 'pending'|'accepted'|'rejected' }
    bookmarks: [], // { id, name, pageId }
    footnoteCount: 0
  };

  let revCapture = null; // { target, targetId, oldText }

  function saveDocxState() {
    try {
      localStorage.setItem(DOCX_STATE_KEY, JSON.stringify({
        ribbonSimplified: docxState.ribbonSimplified,
        trackChanges: docxState.trackChanges,
        protection: docxState.protection,
        passcode: docxState.passcode,
        author: docxState.author,
        layout: docxState.layout,
        comments: docxState.comments,
        revisions: docxState.revisions,
        bookmarks: docxState.bookmarks,
        footnoteCount: docxState.footnoteCount
      }));
    } catch (_) { }
  }

  function loadDocxState() {
    try {
      const raw = localStorage.getItem(DOCX_STATE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw);
      if (!saved) return;
      docxState.ribbonSimplified = !!saved.ribbonSimplified;
      docxState.trackChanges = !!saved.trackChanges;
      docxState.protection = saved.protection || 'none';
      docxState.passcode = saved.passcode || '';
      docxState.author = saved.author || docxState.author;
      if (saved.layout) Object.assign(docxState.layout, saved.layout);
      if (Array.isArray(saved.comments)) docxState.comments = saved.comments;
      if (Array.isArray(saved.revisions)) docxState.revisions = saved.revisions;
      if (Array.isArray(saved.bookmarks)) docxState.bookmarks = saved.bookmarks;
      if (Number.isFinite(saved.footnoteCount)) docxState.footnoteCount = saved.footnoteCount;
    } catch (_) { }
  }

  function getActiveEl() {
    if (window.officeTarget && document.body.contains(window.officeTarget)) return window.officeTarget;
    return window.getWordCell?.() || document.querySelector('#page1 [contenteditable="true"]');
  }

  function getTargetId(el) {
    if (!el) return '';
    if (!el.dataset.richId && !el.id) {
      el.dataset.richId = 'docx_' + Math.random().toString(36).slice(2, 9);
    }
    return el.dataset.richId || el.id;
  }

  function resolveTargetEl(id) {
    if (!id) return null;
    return document.getElementById(id) || document.querySelector(`[data-rich-id="${id}"]`);
  }

  /* ==================== 1. RIBBON MODE (CLASSIC vs SIMPLIFIED) ==================== */
  window.docxToggleRibbonMode = function (force) {
    docxState.ribbonSimplified = force !== undefined ? !!force : !docxState.ribbonSimplified;
    document.body.classList.toggle('docx-ribbon-simplified', docxState.ribbonSimplified);
    const btn = document.getElementById('btnDocxRibbonMode');
    if (btn) {
      btn.classList.toggle('is-active', docxState.ribbonSimplified);
      btn.textContent = docxState.ribbonSimplified ? '⊟ Classic Ribbon' : '⊟ Simplified';
    }
    saveDocxState();
    window.showToast?.(docxState.ribbonSimplified ? 'Simplified कॉम्पैक्ट रिबन सक्रिय' : 'Classic विस्तृत रिबन सक्रिय', 'info');
  };

  /* ==================== 2. WORD/SYNCFUSION STYLES GALLERY ==================== */
  window.docxApplyStylePreset = function (preset) {
    const el = getActiveEl();
    if (!el) { window.showToast?.('पहले किसी टेक्स्ट या सेल पर क्लिक करें', 'warning'); return; }
    window.wordRecordUndo?.();
    const styles = {
      normal: { fontSize: '12px', fontWeight: '400', fontStyle: 'normal', color: '#000000', borderLeft: '' },
      title: { fontSize: '20px', fontWeight: '800', fontStyle: 'normal', color: '#0f172a', borderLeft: '' },
      subtitle: { fontSize: '14px', fontWeight: '600', fontStyle: 'italic', color: '#334155', borderLeft: '' },
      h1: { fontSize: '17px', fontWeight: '800', fontStyle: 'normal', color: '#1e3a8a', borderLeft: '' },
      h2: { fontSize: '14.5px', fontWeight: '700', fontStyle: 'normal', color: '#0369a1', borderLeft: '' },
      h3: { fontSize: '13px', fontWeight: '700', fontStyle: 'normal', color: '#0f172a', borderLeft: '' },
      quote: { fontSize: '12.5px', fontWeight: '500', fontStyle: 'italic', color: '#334155', borderLeft: '3px solid #0284c7' },
      strong: { fontSize: '12.5px', fontWeight: '800', fontStyle: 'normal', color: '#000000', borderLeft: '' }
    };
    const s = styles[preset] || styles.normal;
    el.style.setProperty('font-size', s.fontSize, 'important');
    el.style.setProperty('font-weight', s.fontWeight, 'important');
    el.style.setProperty('font-style', s.fontStyle, 'important');
    el.style.setProperty('color', s.color, 'important');
    if (s.borderLeft) {
      el.style.setProperty('border-left', s.borderLeft, 'important');
      el.style.setProperty('padding-left', '8px', 'important');
    }
    window.richAfterEdit?.();
    window.syncRibbonActiveStates?.();
    window.showToast?.(`DOCX स्टाइल '${preset}' लागू`, 'success');
  };

  /* ==================== 3. PAGE SETUP, WATERMARK, HEADER & FOOTER ==================== */
  const PAPER_SIZES_MM = {
    A4: { w: 297, h: 210 },
    Letter: { w: 279, h: 216 },
    Legal: { w: 356, h: 216 }
  };

  const MARGIN_MM = {
    normal: { tb: '4mm', lr: '10mm' },
    narrow: { tb: '2.5mm', lr: '5mm' },
    moderate: { tb: '4mm', lr: '7mm' },
    wide: { tb: '8mm', lr: '18mm' }
  };

  function applyDocxLayoutVisuals() {
    const l = docxState.layout;
    const pages = [...document.querySelectorAll('.a4-landscape-page')];
    const m = MARGIN_MM[l.margins] || MARGIN_MM.normal;

    pages.forEach((p, idx) => {
      if (l.margins && l.margins !== 'normal') {
        p.style.setProperty('padding-top', m.tb, 'important');
        p.style.setProperty('padding-bottom', m.tb, 'important');
        p.style.setProperty('padding-left', m.lr, 'important');
        p.style.setProperty('padding-right', m.lr, 'important');
      } else {
        p.style.removeProperty('padding-top');
        p.style.removeProperty('padding-bottom');
        p.style.removeProperty('padding-left');
        p.style.removeProperty('padding-right');
      }
      p.style.setProperty('background-color', l.bgColor || '#ffffff', 'important');

      // Watermark overlay per page
      p.querySelectorAll(':scope > .docx-watermark').forEach(w => w.remove());
      if (l.watermark && l.watermark.trim()) {
        const wm = document.createElement('div');
        wm.className = 'docx-watermark';
        wm.textContent = l.watermark.trim();
        p.appendChild(wm);
      }

      // Header / Footer & Page Number strip per page
      p.querySelectorAll(':scope > .docx-running-hf').forEach(x => x.remove());
      if (l.customHeader?.trim()) {
        const hdr = document.createElement('div');
        hdr.className = 'docx-running-hf docx-running-header';
        hdr.textContent = l.customHeader.trim();
        p.insertBefore(hdr, p.firstChild);
      }
      if (l.customFooter?.trim() || l.showPageNums) {
        const ftr = document.createElement('div');
        ftr.className = 'docx-running-hf docx-running-footer';
        const leftTxt = l.customFooter?.trim() || '';
        const rightTxt = l.showPageNums ? `Page ${idx + 1} of ${pages.length}` : '';
        ftr.innerHTML = `<span>${leftTxt}</span><span>${rightTxt}</span>`;
        p.appendChild(ftr);
      }
    });
  }

  window.docxApplyPageSetup = function (paper, margins, bgColor) {
    if (paper && PAPER_SIZES_MM[paper]) {
      docxState.layout.paper = paper;
      const sz = PAPER_SIZES_MM[paper];
      if (typeof window.setPageDimensions === 'function') {
        window.setPageDimensions(sz.w, sz.h, true);
      } else {
        document.documentElement.style.setProperty('--pms-page-w', String(sz.w));
        document.documentElement.style.setProperty('--pms-page-h', String(sz.h));
      }
    }
    if (margins) docxState.layout.margins = margins;
    if (bgColor) docxState.layout.bgColor = bgColor;
    applyDocxLayoutVisuals();
    saveDocxState();
    window.showToast?.(`पेज सेटअप: ${docxState.layout.paper} | मार्जिन: ${docxState.layout.margins}`, 'success');
  };

  window.docxApplyWatermark = function (text) {
    docxState.layout.watermark = (text || '').trim();
    applyDocxLayoutVisuals();
    saveDocxState();
    window.showToast?.(docxState.layout.watermark ? `वॉटरमार्क: "${docxState.layout.watermark}" लागू` : 'वॉटरमार्क हटाया गया', 'info');
  };

  window.docxApplyHeaderFooter = function (hdrText, ftrText, showNums) {
    docxState.layout.customHeader = (hdrText || '').trim();
    docxState.layout.customFooter = (ftrText || '').trim();
    docxState.layout.showPageNums = !!showNums;
    applyDocxLayoutVisuals();
    saveDocxState();
    window.showToast?.('Header / Footer / Page Numbers अपडेट किए गए', 'success');
  };

  /* ==================== 4. STRUCTURING: BOOKMARKS, TOC, FOOTNOTES, INLINE TABLE ==================== */
  window.docxInsertBookmark = function (name) {
    const bmName = (name || '').trim();
    if (!bmName) return;
    const el = getActiveEl();
    const page = el?.closest?.('.a4-landscape-page') || document.getElementById('page1');
    const id = 'docx_bm_' + Date.now().toString(36);
    window.wordRecordUndo?.();
    if (el) {
      const span = document.createElement('span');
      span.id = id;
      span.dataset.docxBookmark = bmName;
      span.className = 'docx-bookmark-tag';
      span.title = `Bookmark: ${bmName}`;
      span.textContent = `🔖${bmName}`;
      el.insertBefore(span, el.firstChild);
    }
    docxState.bookmarks.push({ id, name: bmName, pageId: page?.id || 'page1' });
    saveDocxState();
    window.richAfterEdit?.();
    renderReviewDrawer();
    window.showToast?.(`Bookmark "${bmName}" जोड़ा गया`, 'success');
  };

  window.docxInsertFootnote = function (noteText) {
    const txt = (noteText || '').trim();
    if (!txt) return;
    const el = getActiveEl();
    const page = el?.closest?.('.a4-landscape-page') || document.getElementById('page1');
    if (!page) return;
    window.wordRecordUndo?.();
    docxState.footnoteCount += 1;
    const n = docxState.footnoteCount;

    if (el) {
      const sup = document.createElement('sup');
      sup.className = 'docx-fn-ref';
      sup.textContent = `[${n}]`;
      sup.style.cssText = 'color:#0369a1;font-weight:800;cursor:pointer;';
      el.appendChild(sup);
    }
    let fnArea = page.querySelector(':scope > .docx-footnote-area');
    if (!fnArea) {
      fnArea = document.createElement('div');
      fnArea.className = 'docx-footnote-area';
      fnArea.innerHTML = `<div class="docx-fn-line" style="border-top:1px solid #334155;width:140px;margin-bottom:3px;"></div>`;
      page.appendChild(fnArea);
    }
    const item = document.createElement('div');
    item.className = 'docx-fn-item';
    item.contentEditable = 'true';
    item.innerHTML = `<b>[${n}]</b> ${txt}`;
    fnArea.appendChild(item);

    saveDocxState();
    window.richAfterEdit?.();
    window.showToast?.(`Footnote [${n}] जोड़ा गया`, 'success');
  };

  window.docxInsertInlineTable = function (rows = 3, cols = 3) {
    const el = getActiveEl();
    if (!el || el.closest('.report-table, .student-matrix-table')) {
      // If inside an existing report table cell, drop a clean free editable Word table instead of corrupting report columns
      if (typeof window.spawnFreeTable === 'function') {
        window.spawnFreeTable(rows, cols, true);
      }
      return;
    }
    window.wordRecordUndo?.();
    const rCnt = Math.max(1, Math.min(12, parseInt(rows, 10) || 3));
    const cCnt = Math.max(1, Math.min(10, parseInt(cols, 10) || 3));
    let html = '<table style="width:100%;border-collapse:collapse;margin:4px 0;"><tbody>';
    for (let r = 0; r < rCnt; r++) {
      html += '<tr>';
      for (let c = 0; c < cCnt; c++) {
        const tag = r === 0 ? 'th' : 'td';
        html += `<${tag} contenteditable="true" style="border:1px solid #000;padding:3px 6px;">${r === 0 ? `Col ${c + 1}` : ''}</${tag}>`;
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    el.insertAdjacentHTML('beforeend', html);
    window.richEnsureEditable?.();
    window.richAfterEdit?.();
    window.showToast?.(`Inline टेबल (${rCnt}×${cCnt}) जोड़ी गई`, 'success');
  };

  window.docxToggleReviewDrawer = function (force, tab = null) {
    const drawer = document.getElementById('docxReviewDrawer');
    if (!drawer) return;
    const isHidden = drawer.classList.contains('hidden');
    const show = force !== undefined ? !!force : isHidden;
    drawer.classList.toggle('hidden', !show);
    if (show) {
      if (tab) window.docxSwitchReviewTab(tab);
      renderReviewDrawer();
    }
  };

  window.docxSwitchReviewTab = function (tab) {
    document.querySelectorAll('[data-review-tab]').forEach(b => {
      const act = b.dataset.reviewTab === tab;
      b.classList.toggle('bg-sky-600', act);
      b.classList.toggle('text-white', act);
      b.classList.toggle('bg-slate-800', !act);
      b.classList.toggle('text-slate-300', !act);
    });
    ['comments', 'revisions', 'toc'].forEach(p => {
      document.getElementById(`docxReviewPanel_${p}`)?.classList.toggle('hidden', p !== tab);
    });
    renderReviewDrawer();
  };

  /* ==================== 5. COMMENTS (INLINE REVIEW + REPLIES + RESOLVE) ==================== */
  window.docxAddComment = function (commentText) {
    const txt = (commentText || '').trim();
    if (!txt) return;
    const el = getActiveEl();
    if (!el) { window.showToast?.('पहले किसी सेल या टेक्स्ट पर क्लिक करें', 'warning'); return; }
    const targetId = getTargetId(el);
    const quote = (window.getSelection()?.toString()?.trim() || el.innerText || '').slice(0, 48);
    const id = 'cmt_' + Date.now().toString(36);

    el.classList.add('docx-has-comment');
    docxState.comments.unshift({
      id,
      author: docxState.author || 'Reviewer',
      text: txt,
      quote,
      targetId,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
      resolved: false,
      replies: []
    });
    saveDocxState();
    window.docxToggleReviewDrawer(true, 'comments');
    window.showToast?.('💬 टिप्पणी (Comment) जोड़ी गई', 'success');
  };

  window.docxReplyComment = function (id, replyText) {
    const c = docxState.comments.find(x => x.id === id);
    const txt = (replyText || '').trim();
    if (!c || !txt) return;
    c.replies.push({
      author: docxState.author || 'Reviewer',
      text: txt,
      time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })
    });
    saveDocxState();
    renderReviewDrawer();
  };

  window.docxToggleResolveComment = function (id) {
    const c = docxState.comments.find(x => x.id === id);
    if (!c) return;
    c.resolved = !c.resolved;
    saveDocxState();
    renderReviewDrawer();
  };

  window.docxDeleteComment = function (id) {
    docxState.comments = docxState.comments.filter(x => x.id !== id);
    saveDocxState();
    renderReviewDrawer();
  };

  /* ==================== 6. TRACK CHANGES (REVISIONS, ACCEPT / REJECT) ==================== */
  window.docxToggleTrackChanges = function (force) {
    if (docxState.protection === 'revisions' && force === false) {
      window.showToast?.('Revisions-Only सुरक्षा सक्रिय है — पहले Unprotect करें', 'warning');
      return;
    }
    docxState.trackChanges = force !== undefined ? !!force : !docxState.trackChanges;
    document.body.classList.toggle('docx-track-changes', docxState.trackChanges);
    const btn = document.getElementById('btnDocxTrackChanges');
    if (btn) {
      btn.classList.toggle('is-active', docxState.trackChanges);
      btn.textContent = docxState.trackChanges ? '🔍 Track: ON' : '🔍 Track: OFF';
    }
    saveDocxState();
    window.showToast?.(docxState.trackChanges ? 'Track Changes चालू — अब हर बदलाव रिकॉर्ड होगा' : 'Track Changes बंद', 'info');
  };

  window.docxSetAuthor = function (name) {
    docxState.author = (name || 'Reviewer').trim() || 'Reviewer';
    saveDocxState();
  };

  window.docxAcceptRevision = function (id) {
    const r = docxState.revisions.find(x => x.id === id);
    if (!r) return;
    r.status = 'accepted';
    const el = resolveTargetEl(r.targetId);
    if (el) el.classList.remove('docx-rev-pending');
    saveDocxState();
    renderReviewDrawer();
  };

  window.docxRejectRevision = function (id) {
    const r = docxState.revisions.find(x => x.id === id);
    if (!r) return;
    const el = resolveTargetEl(r.targetId);
    if (el) {
      el.innerText = r.oldText;
      el.classList.remove('docx-rev-pending');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
    r.status = 'rejected';
    saveDocxState();
    renderReviewDrawer();
    window.showToast?.('बदलाव अस्वीकार कर पिछला टेक्स्ट लौटाया गया', 'info');
  };

  window.docxAcceptAllRevisions = function () {
    docxState.revisions.forEach(r => {
      if (r.status === 'pending') {
        r.status = 'accepted';
        resolveTargetEl(r.targetId)?.classList.remove('docx-rev-pending');
      }
    });
    saveDocxState();
    renderReviewDrawer();
    window.showToast?.('✓ सभी बदलाव स्वीकार किए गए', 'success');
  };

  window.docxRejectAllRevisions = function () {
    [...docxState.revisions].reverse().forEach(r => {
      if (r.status === 'pending') window.docxRejectRevision(r.id);
    });
    saveDocxState();
    renderReviewDrawer();
  };

  /* ==================== 7. DOCUMENT PROTECTION MODES ==================== */
  function applyProtectionUi() {
    document.body.classList.toggle('docx-readonly', docxState.protection === 'readonly');
    document.querySelectorAll('.a4-landscape-page [contenteditable], .a4-landscape-page [data-docx-locked]').forEach(el => {
      if (docxState.protection === 'readonly') {
        if (el.getAttribute('contenteditable') === 'true') {
          el.setAttribute('contenteditable', 'false');
          el.dataset.docxLocked = '1';
        }
      } else if (el.dataset.docxLocked === '1') {
        el.setAttribute('contenteditable', 'true');
        delete el.dataset.docxLocked;
      }
    });
    const badge = document.getElementById('btnDocxProtect');
    if (badge) {
      badge.classList.toggle('is-active', docxState.protection !== 'none');
      badge.textContent =
        docxState.protection === 'readonly' ? '🔒 Read-Only' :
        docxState.protection === 'revisions' ? '📝 Rev-Only' : '🔓 Protect▾';
    }
  }

  window.docxSetProtectionMode = function (mode, passcode = '') {
    if (docxState.protection !== 'none' && docxState.passcode && mode === 'none') {
      if ((passcode || '').trim() !== docxState.passcode) {
        window.showToast?.('गलत पासकोड — सुरक्षा हटाई नहीं गई', 'error');
        return false;
      }
    }
    docxState.protection = mode || 'none';
    if (mode !== 'none' && passcode) docxState.passcode = passcode.trim();
    if (mode === 'none') docxState.passcode = '';
    if (mode === 'revisions') {
      docxState.trackChanges = true;
      document.body.classList.add('docx-track-changes');
      const tb = document.getElementById('btnDocxTrackChanges');
      if (tb) { tb.classList.add('is-active'); tb.textContent = '🔍 Track: ON'; }
    }
    applyProtectionUi();
    saveDocxState();
    window.showToast?.(
      mode === 'readonly' ? '🔒 दस्तावेज़ Read-Only लॉक किया गया' :
      mode === 'revisions' ? '📝 Revisions-Only मोड सक्रिय' : '🔓 संपादन सुरक्षा हटाई गई',
      'info'
    );
    return true;
  };

  /* ==================== 8. PLAIN TXT EXPORT & TEXT IMPORT ==================== */
  window.docxExportPlainText = function () {
    const pages = [...document.querySelectorAll('.a4-landscape-page')];
    const parts = pages.map((p, idx) => `=== PAGE ${idx + 1} ===\n` + (p.innerText || '').trim());
    const blob = new Blob([parts.join('\n\n')], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `PMS_Monthly_Report_${new Date().toISOString().slice(0, 10)}.txt`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    window.showToast?.('Plain Text (.txt) फ़ाइल डाउनलोड हुई!', 'success');
  };

  window.docxImportTextFile = function (event) {
    const file = event?.target?.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const txt = String(ev.target?.result || '').trim();
      if (!txt) return;
      if (typeof window.spawnFreeTextBox === 'function') {
        const safeHtml = txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>');
        window.spawnFreeTextBox(null, 80, 90, safeHtml);
        window.showToast?.('फ़ाइल टेक्स्ट कैनवास में इम्पोर्ट किया गया ✓', 'success');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  window.docxJumpToId = function (id) {
    const el = resolveTargetEl(id);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    el.classList.add('word-find-focus');
    setTimeout(() => el.classList.remove('word-find-focus'), 1800);
    el.focus?.();
  };

  function renderReviewDrawer() {
    const cList = document.getElementById('docxCommentsList');
    const rList = document.getElementById('docxRevisionsList');
    const tList = document.getElementById('docxTocList');
    const badge = document.getElementById('docxReviewBadge');
    const openComments = docxState.comments.filter(c => !c.resolved).length;
    const pendingRevs = docxState.revisions.filter(r => r.status === 'pending').length;
    if (badge) badge.textContent = String(openComments + pendingRevs);

    const filterAuth = (document.getElementById('docxRevFilterAuthor')?.value || '').trim().toLowerCase();

    if (cList) {
      cList.innerHTML = docxState.comments.length ? docxState.comments.map(c => `
        <div class="p-2.5 rounded-xl border ${c.resolved ? 'bg-slate-900/40 border-slate-800 opacity-70' : 'bg-slate-800/80 border-sky-500/40'} text-xs space-y-1.5">
          <div class="flex items-center justify-between">
            <span class="font-bold text-sky-300">👤 ${c.author}</span>
            <span class="text-[10px] text-slate-400">${c.time}</span>
          </div>
          ${c.quote ? `<div class="text-[10px] italic text-amber-200/80 bg-slate-950/60 px-2 py-0.5 rounded cursor-pointer" onclick="docxJumpToId('${c.targetId}')">"${c.quote}"</div>` : ''}
          <div class="text-slate-100">${c.text}</div>
          ${c.replies.map(rp => `<div class="ml-3 pl-2 border-l border-slate-600 text-[11px] text-slate-300"><b class="text-emerald-300">${rp.author}:</b> ${rp.text}</div>`).join('')}
          <div class="flex items-center gap-1 pt-1">
            <input type="text" placeholder="जवाब लिखें…" onkeydown="if(event.key==='Enter'){docxReplyComment('${c.id}',this.value);this.value=''}" class="flex-1 bg-slate-950 border border-slate-700 rounded px-2 py-0.5 text-[11px] text-white">
            <button type="button" onclick="docxToggleResolveComment('${c.id}')" class="px-2 py-0.5 rounded bg-emerald-600/30 text-emerald-200 text-[10px] font-bold">${c.resolved ? 'Reopen' : '✓ Resolve'}</button>
            <button type="button" onclick="docxDeleteComment('${c.id}')" class="px-1.5 py-0.5 rounded bg-rose-600/30 text-rose-200 text-[10px]">✕</button>
          </div>
        </div>
      `).join('') : `<div class="text-center text-xs text-slate-400 py-6">कोई टिप्पणी नहीं है — रिबन से "+ Comment" जोड़ें</div>`;
    }

    if (rList) {
      const revs = docxState.revisions.filter(r => !filterAuth || (r.author || '').toLowerCase().includes(filterAuth));
      rList.innerHTML = revs.length ? revs.map(r => `
        <div class="p-2.5 rounded-xl border ${r.status === 'pending' ? 'bg-slate-800/85 border-amber-500/40' : 'bg-slate-900/40 border-slate-800 opacity-70'} text-xs space-y-1">
          <div class="flex items-center justify-between">
            <span class="font-bold text-amber-300">📝 ${r.author}</span>
            <span class="text-[10px] font-mono text-slate-400">${r.status.toUpperCase()} · ${r.time}</span>
          </div>
          <div class="text-[10px] text-sky-300 cursor-pointer" onclick="docxJumpToId('${r.targetId}')">📌 ${r.targetLabel || 'Edited Cell'}</div>
          <div class="text-[11px] line-through text-rose-300/80">${(r.oldText || '').slice(0, 80)}</div>
          <div class="text-[11px] text-emerald-300">${(r.newText || '').slice(0, 80)}</div>
          ${r.status === 'pending' ? `
            <div class="flex gap-1.5 pt-1">
              <button type="button" onclick="docxAcceptRevision('${r.id}')" class="flex-1 py-1 rounded bg-emerald-600 text-white text-[10px] font-bold">✓ Accept</button>
              <button type="button" onclick="docxRejectRevision('${r.id}')" class="flex-1 py-1 rounded bg-rose-600 text-white text-[10px] font-bold">✕ Reject</button>
            </div>` : ''}
        </div>
      `).join('') : `<div class="text-center text-xs text-slate-400 py-6">कोई Revision रिकॉर्ड नहीं — "Track: ON" करके एडिट करें</div>`;
    }

    if (tList) {
      const headings = [...document.querySelectorAll('.a4-landscape-page .letterhead-title, .a4-landscape-page .section-heading, .page-tag-badge')];
      const bms = [...document.querySelectorAll('.a4-landscape-page [data-docx-bookmark]')];
      let html = `<div class="text-[10px] font-bold uppercase text-slate-400 mb-1">📑 Document Outline / Headings</div>`;
      html += headings.map((h, i) => {
        const id = getTargetId(h);
        const label = (h.innerText || '').trim().split('\n')[0].slice(0, 50) || `Section ${i + 1}`;
        return `<button type="button" onclick="docxJumpToId('${id}')" class="w-full text-left px-2.5 py-1.5 rounded-lg bg-slate-800/70 hover:bg-sky-600/30 text-xs text-slate-200 truncate block mb-1">§ ${label}</button>`;
      }).join('');
      if (bms.length) {
        html += `<div class="text-[10px] font-bold uppercase text-amber-300 mt-3 mb-1">🔖 Bookmarks</div>`;
        html += bms.map(b => `<button type="button" onclick="docxJumpToId('${b.id}')" class="w-full text-left px-2.5 py-1.5 rounded-lg bg-amber-500/15 hover:bg-amber-500/30 text-xs text-amber-200 block mb-1">🔖 ${b.dataset.docxBookmark}</button>`).join('');
      }
      tList.innerHTML = html;
    }
  }

  /* ==================== 9. SYNCFUSION FLUENT SHELL (NAV PANE, PROPERTIES PANE, RULER, STATUS BAR, LAYOUT) ==================== */
  const DOCX_UI_KEY = 'pms_syncfusion_ui_prefs_v1';
  const uiPrefs = {
    theme: 'light', // 'light' | 'dark'
    navOpen: false,
    propsOpen: true,
    rulerOn: true,
    kpiVisible: false,
    layoutType: 'pages', // 'pages' | 'continuous'
    spellCheck: false,
    activePropTab: 'text'
  };

  function saveUiPrefs() {
    try { localStorage.setItem(DOCX_UI_KEY, JSON.stringify(uiPrefs)); } catch (_) { }
  }

  function loadUiPrefs() {
    try {
      const raw = localStorage.getItem(DOCX_UI_KEY);
      if (raw) Object.assign(uiPrefs, JSON.parse(raw) || {});
    } catch (_) { }
    if (window.innerWidth < 1024) {
      uiPrefs.navOpen = false;
      uiPrefs.propsOpen = false;
    }
  }

  window.docxToggleTheme = function (force) {
    uiPrefs.theme = force ? force : (uiPrefs.theme === 'light' ? 'dark' : 'light');
    document.body.classList.toggle('syncfusion-light-ui', uiPrefs.theme === 'light');
    const btn = document.getElementById('btnDocxThemeToggle');
    if (btn) btn.innerHTML = uiPrefs.theme === 'light' ? '🌙 <span class="hidden xl:inline">Dark</span>' : '☀️ <span class="hidden xl:inline">Fluent Light</span>';
    saveUiPrefs();
    window.showToast?.(uiPrefs.theme === 'light' ? 'Syncfusion Fluent Light UI सक्रिय' : 'Dark Studio UI सक्रिय', 'info');
  };

  window.docxToggleKpiStrip = function (force) {
    uiPrefs.kpiVisible = force !== undefined ? !!force : !uiPrefs.kpiVisible;
    const bar = document.getElementById('kpiStatsBar');
    if (bar) bar.classList.toggle('hidden', !uiPrefs.kpiVisible);
    const btn = document.getElementById('btnDocxKpiToggle');
    if (btn) btn.classList.toggle('bg-white/25', uiPrefs.kpiVisible);
    window.updateRibbonStickyOffsets?.();
    saveUiPrefs();
  };

  window.docxToggleNavPane = function (force) {
    uiPrefs.navOpen = force !== undefined ? !!force : !uiPrefs.navOpen;
    const pane = document.getElementById('deNavPane');
    if (pane) pane.classList.toggle('collapsed', !uiPrefs.navOpen);
    const btn = document.getElementById('btnDocxNavToggle');
    if (btn) btn.classList.toggle('bg-white/25', uiPrefs.navOpen);
    if (uiPrefs.navOpen) docxRenderOutlinePane();
    saveUiPrefs();
  };

  window.docxTogglePropertiesPane = function (force) {
    uiPrefs.propsOpen = force !== undefined ? !!force : !uiPrefs.propsOpen;
    const pane = document.getElementById('dePropertiesPane');
    if (pane) pane.classList.toggle('collapsed', !uiPrefs.propsOpen);
    const btn = document.getElementById('btnDocxPropsToggle');
    if (btn) btn.classList.toggle('bg-white/25', uiPrefs.propsOpen);
    if (uiPrefs.propsOpen) window.docxSyncPropsFromSelection();
    saveUiPrefs();
  };

  window.docxSwitchPropTab = function (tab) {
    uiPrefs.activePropTab = tab || 'text';
    document.querySelectorAll('#dePropertiesPane [data-prop-tab]').forEach(b => {
      b.classList.toggle('active', b.dataset.propTab === uiPrefs.activePropTab);
    });
    ['text', 'para', 'table', 'page'].forEach(k => {
      const p = document.getElementById('dePropPanel_' + k);
      if (p) p.classList.toggle('hidden', k !== uiPrefs.activePropTab);
    });
    window.docxSyncPropsFromSelection();
  };

  window.docxSyncPropsFromSelection = function () {
    const el = getActiveEl();
    const cell = el?.closest?.('td,th');
    if (cell) {
      const cs = getComputedStyle(cell);
      const pw = document.getElementById('propColWInput');
      const ph = document.getElementById('propRowHInput');
      const tr = cell.closest('tr');
      if (pw) pw.value = Math.round(cell.getBoundingClientRect().width);
      if (ph && tr) ph.value = Math.round(tr.getBoundingClientRect().height);
      const badge = document.getElementById('propContextHint');
      if (badge) badge.textContent = `Table Cell · ${Math.round(cell.getBoundingClientRect().width)}×${Math.round((tr || cell).getBoundingClientRect().height)}px`;
    } else if (el) {
      const cs = getComputedStyle(el);
      const pf = document.getElementById('propFontFamily');
      const ps = document.getElementById('propFontSize');
      const badge = document.getElementById('propContextHint');
      const sz = Math.round(parseFloat(cs.fontSize) || 12);
      if (ps) ps.value = String(sz);
      if (pf) {
        const match = [...pf.options].find(o => cs.fontFamily.toLowerCase().includes(o.value.toLowerCase()));
        if (match) pf.value = match.value;
      }
      if (badge) badge.textContent = `Text Selection · ${sz}px`;
    }
    const bw = document.getElementById('propPageWLabel');
    const bh = document.getElementById('propPageHLabel');
    const wSrc = document.getElementById('pmsPageWidthValue');
    const hSrc = document.getElementById('pmsPageHeightValue');
    if (bw && wSrc) bw.textContent = wSrc.textContent;
    if (bh && hSrc) bh.textContent = hSrc.textContent;
  };

  window.docxSetLineSpacing = function (val) {
    const el = getActiveEl();
    if (!el) { window.showToast?.('पहले टेक्स्ट या सेल चुनें', 'warning'); return; }
    window.wordRecordUndo?.();
    el.style.setProperty('line-height', String(val), 'important');
    window.richAfterEdit?.();
    window.showToast?.(`Line Spacing: ${val}`, 'info');
  };

  window.docxSetLayoutType = function (type) {
    uiPrefs.layoutType = type === 'continuous' ? 'continuous' : 'pages';
    document.body.classList.toggle('docx-web-layout', uiPrefs.layoutType === 'continuous');
    const bp = document.getElementById('btnStatusPagesLayout');
    const bw = document.getElementById('btnStatusWebLayout');
    if (bp) bp.classList.toggle('active', uiPrefs.layoutType === 'pages');
    if (bw) bw.classList.toggle('active', uiPrefs.layoutType === 'continuous');
    saveUiPrefs();
  };

  window.docxToggleSpellCheck = function (force) {
    uiPrefs.spellCheck = force !== undefined ? !!force : !uiPrefs.spellCheck;
    document.querySelectorAll('.a4-landscape-page [contenteditable="true"]').forEach(el => {
      el.spellcheck = uiPrefs.spellCheck;
    });
    const b = document.getElementById('btnStatusSpellCheck');
    if (b) {
      b.classList.toggle('active', uiPrefs.spellCheck);
      b.textContent = uiPrefs.spellCheck ? '✓ Spell Check: ON' : 'Spell Check: OFF';
    }
    saveUiPrefs();
    window.showToast?.(uiPrefs.spellCheck ? 'Spell Check सक्रिय' : 'Spell Check बंद', 'info');
  };

  window.docxToggleRuler = function (force) {
    uiPrefs.rulerOn = force !== undefined ? !!force : !uiPrefs.rulerOn;
    const r = document.getElementById('deHorizontalRuler');
    if (r) r.classList.toggle('hidden-ruler', !uiPrefs.rulerOn);
    saveUiPrefs();
  };

  window.docxRenderRuler = function () {
    const track = document.getElementById('deRulerTicks');
    if (!track) return;
    const curW = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--pms-page-w')) || 297;
    const maxTick = Math.max(180, Math.round(curW));
    const ticks = [];
    for (let mm = 0; mm <= maxTick; mm += 20) {
      ticks.push(`<span class="de-ruler-tick">${mm}</span>`);
    }
    track.innerHTML = ticks.join('');

    const lThumb = document.getElementById('deRulerMarginLeft');
    const rThumb = document.getElementById('deRulerMarginRight');
    const wireMarginDrag = (thumb, side) => {
      if (!thumb || thumb.dataset.wired) return;
      thumb.dataset.wired = '1';
      thumb.addEventListener('pointerdown', ev => {
        ev.preventDefault();
        const ruler = document.getElementById('deHorizontalRuler');
        if (!ruler) return;
        const rect = ruler.getBoundingClientRect();
        const onMove = me => {
          const pct = Math.max(1.5, Math.min(18, side === 'left'
            ? ((me.clientX - rect.left) / rect.width) * 100
            : ((rect.right - me.clientX) / rect.width) * 100));
          const mm = Math.max(4, Math.min(35, Math.round((pct / 100) * 297)));
          thumb.style[side] = pct.toFixed(1) + '%';
          document.querySelectorAll('.a4-landscape-page').forEach(p => {
            p.style.setProperty(side === 'left' ? 'padding-left' : 'padding-right', mm + 'mm', 'important');
          });
        };
        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          window.showToast?.('पेज मार्जिन अपडेट किया गया', 'success');
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    };
    wireMarginDrag(lThumb, 'left');
    wireMarginDrag(rThumb, 'right');
  };

  window.docxFilterOutline = function (q) {
    const term = (q || '').trim().toLowerCase();
    document.querySelectorAll('#deNavOutlineList .de-nav-item').forEach(btn => {
      btn.style.display = !term || (btn.innerText || '').toLowerCase().includes(term) ? 'flex' : 'none';
    });
  };

  function docxRenderOutlinePane() {
    const box = document.getElementById('deNavOutlineList');
    if (!box) return;
    const pages = [...document.querySelectorAll('.a4-landscape-page')];
    let html = `<div class="de-prop-label px-1 mt-1">पृष्ठ (Pages)</div>`;
    pages.forEach((p, idx) => {
      const pid = p.id || ('page' + (idx + 1));
      html += `<button type="button" class="de-nav-item" onclick="docxJumpToId('${pid}');docxUpdateStatusBar(${idx + 1});">📄 पृष्ठ ${idx + 1}</button>`;
    });
    const headings = [...document.querySelectorAll('.a4-landscape-page .letterhead-title, .a4-landscape-page .section-heading, .a4-landscape-page h2')];
    if (headings.length) {
      html += `<div class="de-prop-label px-1 mt-2">शीर्षक (Headings)</div>`;
      headings.forEach((h, i) => {
        const id = getTargetId(h);
        const lbl = (h.innerText || '').trim().split('\n')[0].slice(0, 42) || `Heading ${i + 1}`;
        html += `<button type="button" class="de-nav-item" onclick="docxJumpToId('${id}')">§ ${lbl}</button>`;
      });
    }
    const bms = [...document.querySelectorAll('.a4-landscape-page [data-docx-bookmark]')];
    if (bms.length) {
      html += `<div class="de-prop-label px-1 mt-2">Bookmarks</div>`;
      bms.forEach(b => {
        html += `<button type="button" class="de-nav-item" onclick="docxJumpToId('${b.id}')">🔖 ${b.dataset.docxBookmark}</button>`;
      });
    }
    box.innerHTML = html;
  }

  let currentPageNum = 1;
  window.docxUpdateStatusBar = function (forcedPage) {
    const pages = [...document.querySelectorAll('.a4-landscape-page')].filter(p => p.offsetParent !== null);
    const total = Math.max(1, pages.length);
    if (forcedPage) currentPageNum = Math.max(1, Math.min(total, forcedPage));
    const pageEl = document.getElementById('deStatusPageInfo');
    if (pageEl) pageEl.textContent = `Page ${currentPageNum} of ${total}`;

    const metricsSrc = document.getElementById('officeWordMetrics');
    const stMetrics = document.getElementById('deStatusMetrics');
    if (stMetrics) {
      const srcTxt = (metricsSrc?.textContent || '').trim();
      if (srcTxt && !srcTxt.startsWith('शब्द: 0')) {
        stMetrics.textContent = srcTxt;
      } else {
        const docTxt = pages.map(p => (p.innerText || '').trim()).join(' ').trim();
        const words = docTxt ? docTxt.split(/\s+/).filter(Boolean).length : 0;
        const chars = docTxt.length;
        const summary = `शब्द: ${words} | अक्षर: ${chars}`;
        stMetrics.textContent = summary;
        if (metricsSrc) metricsSrc.textContent = summary;
      }
    }

    const stTrack = document.getElementById('deStatusTrackPill');
    if (stTrack) {
      stTrack.textContent = docxState.trackChanges ? 'Track: ON' : 'Track: OFF';
      stTrack.classList.toggle('active', docxState.trackChanges);
    }
    const stProt = document.getElementById('deStatusProtectPill');
    if (stProt) {
      stProt.textContent = docxState.protection === 'readonly' ? '🔒 Read-Only' :
        docxState.protection === 'revisions' ? '📝 Rev-Only' : '🔓 Editable';
      stProt.classList.toggle('active', docxState.protection !== 'none');
    }
  };

  window.docxStepPage = function (delta) {
    const pages = [...document.querySelectorAll('.a4-landscape-page')].filter(p => p.offsetParent !== null);
    if (!pages.length) return;
    currentPageNum = Math.max(1, Math.min(pages.length, currentPageNum + delta));
    const target = pages[currentPageNum - 1];
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    window.docxUpdateStatusBar(currentPageNum);
  };

  window.docxZoomFromSlider = function (val) {
    const z = Math.max(0.25, Math.min(1.5, Number(val) / 100));
    if (typeof window.setZoomScale === 'function') {
      window.setZoomScale(z);
    }
  };

  /* ==================== 10. AUTO-DRAFT, PURE BLANK CANVAS (L/P), ADD PAGE & RESTORE ==================== */
  const BLANK_CANVAS_KEY = 'pms_syncfusion_blank_canvas_v1';
  const AUTO_DRAFT_KEY = 'pms_auto_draft_snapshot_v1';
  const AUTO_DRAFT_HIST_KEY = 'pms_auto_draft_history_v1';

  function serializePagesForDraft() {
    const pages = [...document.querySelectorAll('.a4-landscape-page')].filter(p => !p.classList.contains('docx-blank-hidden'));
    return pages.map((p, idx) => {
      const clone = p.cloneNode(true);
      clone.querySelectorAll('.table-col-resizer, .table-row-resizer, .v4-row-grip, #canvasSelectionOverlay, .free-block-grip').forEach(x => x.remove());
      return {
        id: p.id || ('extraPage_' + idx),
        extra: p.dataset.sejdaExtra === '1',
        orientation: p.classList.contains('sejda-page-portrait') ? 'portrait' : 'landscape',
        html: clone.innerHTML
      };
    });
  }

  function updateRestoreDraftUi() {
    const hasDraft = !!localStorage.getItem(AUTO_DRAFT_KEY);
    document.querySelectorAll('[data-restore-draft-btn]').forEach(btn => {
      btn.classList.toggle('hidden', !hasDraft);
    });
  }

  window.pmsGetAutoDrafts = function () {
    try {
      const hist = JSON.parse(localStorage.getItem(AUTO_DRAFT_HIST_KEY) || '[]');
      if (Array.isArray(hist) && hist.length) return hist;
    } catch (_) { }
    try {
      const single = JSON.parse(localStorage.getItem(AUTO_DRAFT_KEY) || 'null');
      return single ? [single] : [];
    } catch (_) { }
    return [];
  };

  window.pmsSaveAutoDraftBeforeBlank = function (customLabel) {
    try {
      window.saveToLocalStorage?.();
      window.saveTableSizes?.();
      window.richSaveStyles?.();
      window.__pmsFreeSaveOnly?.();

      const pagesSnap = serializePagesForDraft();
      if (!pagesSnap.length) return null;

      // Skip saving if current display is a completely empty blank canvas with nothing typed
      const isBlank = document.body.classList.contains('docx-blank-mode');
      const totalChars = pagesSnap.map(pg => {
        const tmp = document.createElement('div');
        tmp.innerHTML = pg.html;
        return (tmp.textContent || '').trim().length + tmp.querySelectorAll('table,img,svg,.free-float-box').length;
      }).reduce((a, b) => a + b, 0);
      if (isBlank && totalChars === 0) return null;

      const rs = getComputedStyle(document.documentElement);
      const r = window.currentReport || {};
      const label = customLabel || (isBlank
        ? `Blank Canvas (${pagesSnap.length} पृष्ठ)`
        : `रिपोर्ट: ${r.month || 'मासिक'} ${r.year || ''} (${pagesSnap.length} पृष्ठ)`);

      const snapshot = {
        id: 'draft_' + Date.now().toString(36),
        savedAt: new Date().toISOString(),
        savedTimeLabel: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }),
        label,
        isBlankMode: isBlank,
        isPortrait: document.body.classList.contains('docx-blank-portrait'),
        pageW: parseFloat(rs.getPropertyValue('--pms-page-w')) || 297,
        pageH: parseFloat(rs.getPropertyValue('--pms-page-h')) || 210,
        pages: pagesSnap,
        currentReport: JSON.parse(JSON.stringify(r)),
        richStyles: localStorage.getItem('pms_monthly_rich_styles_v3') || '',
        tableSizes: localStorage.getItem('pms_monthly_table_sizes_v2') || '',
        freeLayer: localStorage.getItem('pms_monthly_free_layer_v1') || '',
        docxState: localStorage.getItem(DOCX_STATE_KEY) || ''
      };

      localStorage.setItem(AUTO_DRAFT_KEY, JSON.stringify(snapshot));

      let hist = [];
      try { hist = JSON.parse(localStorage.getItem(AUTO_DRAFT_HIST_KEY) || '[]'); } catch (_) { hist = []; }
      if (!Array.isArray(hist)) hist = [];
      const topFingerprint = hist[0] && hist[0].pages ? hist[0].pages.map(p => p.html).join('|') : '';
      const curFingerprint = pagesSnap.map(p => p.html).join('|');
      if (curFingerprint !== topFingerprint) {
        hist.unshift(snapshot);
        if (hist.length > 8) hist = hist.slice(0, 8);
        localStorage.setItem(AUTO_DRAFT_HIST_KEY, JSON.stringify(hist));
      }
      updateRestoreDraftUi();
      return snapshot;
    } catch (e) {
      console.warn('[AutoDraft] save failed:', e);
      return null;
    }
  };

  window.pmsRestoreAutoDraft = function (index = 0) {
    const drafts = window.pmsGetAutoDrafts();
    const draft = drafts[index] || drafts[0];
    if (!draft || !Array.isArray(draft.pages) || !draft.pages.length) {
      window.showToast?.('कोई सेव किया गया Auto-Draft नहीं मिला', 'warning');
      return false;
    }

    window.wordRecordUndo?.();
    if (draft.currentReport) {
      try { window.currentReport = JSON.parse(JSON.stringify(draft.currentReport)); } catch (_) { }
    }
    try {
      if (draft.richStyles) localStorage.setItem('pms_monthly_rich_styles_v3', draft.richStyles);
      if (draft.tableSizes) localStorage.setItem('pms_monthly_table_sizes_v2', draft.tableSizes);
      if (draft.freeLayer) localStorage.setItem('pms_monthly_free_layer_v1', draft.freeLayer);
      if (draft.docxState) localStorage.setItem(DOCX_STATE_KEY, draft.docxState);
    } catch (_) { }

    // Clear previous extra pages cleanly
    document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]').forEach(el => {
      document.getElementById(`badge_${el.id}`)?.remove();
      el.remove();
    });

    if (draft.isBlankMode) {
      document.body.classList.add('docx-blank-mode');
      document.body.classList.toggle('docx-blank-portrait', !!draft.isPortrait);
      ['page2', 'page3', 'badgePage2', 'badgePage3'].forEach(id => {
        document.getElementById(id)?.classList.add('docx-blank-hidden');
      });
    } else {
      try { localStorage.removeItem(BLANK_CANVAS_KEY); } catch (_) { }
      document.body.classList.remove('docx-blank-mode', 'docx-blank-portrait');
      ['page2', 'page3', 'badgePage2', 'badgePage3'].forEach(id => {
        document.getElementById(id)?.classList.remove('docx-blank-hidden');
      });
    }

    const docWrap = document.getElementById('reportDocumentWrapper');
    let lastPageEl = document.getElementById('page1');
    draft.pages.forEach((pgSpec, idx) => {
      let targetEl = document.getElementById(pgSpec.id);
      if (!targetEl && pgSpec.extra && docWrap) {
        const created = createExtraBlankPageDom({
          id: pgSpec.id,
          orientation: pgSpec.orientation || (draft.isPortrait ? 'portrait' : 'landscape'),
          html: pgSpec.html,
          pageNum: idx + 1,
          isPureBlank: draft.isBlankMode
        });
        if (lastPageEl && lastPageEl.parentNode === docWrap) {
          lastPageEl.after(created.badge, created.page);
        } else {
          docWrap.append(created.badge, created.page);
        }
        targetEl = created.page;
      }
      if (targetEl) {
        targetEl.innerHTML = pgSpec.html;
        targetEl.classList.toggle('sejda-page-portrait', pgSpec.orientation === 'portrait');
        lastPageEl = targetEl;
      }
    });

    if (typeof window.pmsSetExactPageDimensions === 'function') {
      window.pmsSetExactPageDimensions(draft.pageW || 297, draft.pageH || 210, true);
    }
    if (!draft.isBlankMode) {
      const b1 = document.getElementById('badgePage1');
      if (b1) b1.innerHTML = `<span>📄 पृष्ठ 1 / 3 (स्तम्भ 1 से 21)</span><span class="text-[11px] text-slate-500">A4 Landscape</span>`;
      window.saveToLocalStorage?.();
      window.syncMonthSelectorUI?.();
    } else {
      saveBlankCanvasState(draft.isPortrait ? 'portrait' : 'landscape');
    }

    window.richEnsureEditable?.();
    window.installTableResizeHandles?.();
    window.__pmsFreeBindAndSave?.();
    window.applyZoom?.();
    window.docxRenderRuler?.();
    docxRenderOutlinePane();
    window.docxUpdateStatusBar(1);
    updateRestoreDraftUi();
    window.showToast?.(`↺ Auto-Draft वापस लोड किया गया (${draft.savedTimeLabel || ''})`, 'success');
    return true;
  };

  function getExtraBlankPagesList() {
    return [...document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]')].map(p => ({
      id: p.id,
      orientation: p.classList.contains('sejda-page-portrait') ? 'portrait' : 'landscape',
      html: p.innerHTML
    }));
  }

  function saveBlankCanvasState(orientation) {
    if (!document.body.classList.contains('docx-blank-mode')) return;
    const bodyEl = document.getElementById('docxBlankBody');
    const hdrEl = document.querySelector('#page1 > .official-letterhead');
    const p1 = document.getElementById('page1');
    try {
      localStorage.setItem(BLANK_CANVAS_KEY, JSON.stringify({
        active: true,
        orientation: orientation || (document.body.classList.contains('docx-blank-portrait') ? 'portrait' : 'landscape'),
        letterheadHtml: hdrEl ? hdrEl.outerHTML : '',
        html: bodyEl ? bodyEl.innerHTML : (p1 ? p1.innerHTML : ''),
        extraPages: getExtraBlankPagesList()
      }));
    } catch (_) { }
  }

  function createExtraBlankPageDom(spec) {
    const page = document.createElement('div');
    page.id = spec.id || ('blankPage_' + Date.now().toString(36));
    page.dataset.sejdaExtra = '1';
    page.dataset.blankPage = spec.isPureBlank ? '1' : '0';
    page.dataset.orientation = spec.orientation || 'landscape';
    page.className = 'a4-landscape-page bg-white text-black shadow-2xl mx-auto relative flex flex-col justify-between';
    if (spec.orientation === 'portrait') page.classList.add('sejda-page-portrait');

    if (spec.html) {
      page.innerHTML = spec.html;
    } else {
      const ed = document.createElement('div');
      ed.id = 'docxBlankBody_' + page.id;
      ed.className = 'docx-blank-editor rich-edit-target';
      ed.contentEditable = 'true';
      ed.spellcheck = uiPrefs.spellCheck;
      ed.dataset.placeholder = `पेज ${spec.pageNum || ''} — यहाँ लिखना शुरू करें या ऊपर से टेबल, इमेज, ड्रॉइंग जोड़ें…`;
      ed.addEventListener('input', () => saveBlankCanvasState());
      page.appendChild(ed);
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'free-draw-svg');
      svg.setAttribute('viewBox', spec.orientation === 'portrait' ? '0 0 794 1122' : '0 0 1122 793');
      svg.setAttribute('preserveAspectRatio', 'none');
      page.appendChild(svg);
    }

    // Wire inputs on restored body editors
    page.querySelectorAll('.docx-blank-editor').forEach(ed => {
      if (!ed.dataset.wiredBlank) {
        ed.dataset.wiredBlank = '1';
        ed.addEventListener('input', () => saveBlankCanvasState());
      }
    });

    const badge = document.createElement('div');
    badge.id = `badge_${page.id}`;
    badge.className = 'page-tag-badge w-full max-w-[297mm] text-left text-xs font-bold text-sky-400 mt-5 mb-1 flex flex-wrap items-center justify-between gap-1.5 no-print px-1';
    badge.innerHTML = `
      <span>📄 पृष्ठ ${spec.pageNum || ''} (${spec.orientation === 'portrait' ? 'A4 Portrait' : 'A4 Landscape'})</span>
      <span class="flex items-center gap-1">
        <button type="button" onclick="docxAddBlankPage()" class="px-2 py-0.5 rounded bg-emerald-600/80 hover:bg-emerald-500 text-[10px] text-white font-bold">+ Add Page</button>
        <button type="button" onclick="sejdaTogglePageOrientation('${page.id}')" class="px-1.5 py-0.5 rounded bg-slate-800 hover:bg-sky-600 text-[10px] text-slate-200">⟳ P/L</button>
        <button type="button" onclick="docxDeleteBlankExtraPage('${page.id}')" class="px-1.5 py-0.5 rounded bg-rose-600/35 hover:bg-rose-600 text-[10px] text-rose-100">🗑️ हटाएँ</button>
      </span>
    `;
    return { badge, page };
  }

  function updateExtraPageButtonsState() {
    const extraCount = document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]').length;
    document.querySelectorAll('[data-remove-page-btn]').forEach(btn => {
      btn.classList.toggle('no-extra-pages', extraCount === 0);
      btn.title = extraCount > 0
        ? `अतिरिक्त पृष्ठ हटाएँ (${extraCount} Extra Page उपलब्ध)`
        : 'हटाने के लिए कोई अतिरिक्त पृष्ठ नहीं है';
    });
  }

  window.docxDeleteBlankExtraPage = function (pageId) {
    const pg = document.getElementById(pageId);
    if (!pg || pg.dataset.sejdaExtra !== '1') {
      window.showToast?.('पहला मुख्य पेज हटाया नहीं जा सकता', 'warning');
      return false;
    }
    window.wordRecordUndo?.();
    document.getElementById(`badge_${pageId}`)?.remove();
    pg.remove();
    saveBlankCanvasState();
    if (!document.body.classList.contains('docx-blank-mode') && typeof window.sejdaSaveExtraPages === 'function') {
      window.sejdaSaveExtraPages();
    }
    docxRenderOutlinePane();
    const visible = [...document.querySelectorAll('.a4-landscape-page')].filter(p => !p.classList.contains('docx-blank-hidden'));
    window.docxUpdateStatusBar(Math.max(1, visible.length));
    updateExtraPageButtonsState();
    window.showToast?.('🗑️ अतिरिक्त पेज हटाया गया (Undo से वापस ला सकते हैं)', 'info');
    return true;
  };

  window.docxRemoveActiveOrLastExtraPage = function (explicitId) {
    if (explicitId) return window.docxDeleteBlankExtraPage(explicitId);
    const extras = [...document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]')].filter(p => !p.classList.contains('docx-blank-hidden'));
    if (!extras.length) {
      window.showToast?.('हटाने के लिए कोई अतिरिक्त पृष्ठ (Extra Page) नहीं है', 'warning');
      updateExtraPageButtonsState();
      return false;
    }
    const activeEd = document.activeElement?.closest?.('.a4-landscape-page') || window.officeTarget?.closest?.('.a4-landscape-page');
    const target = (activeEd && activeEd.dataset?.sejdaExtra === '1') ? activeEd : extras[extras.length - 1];
    return window.docxDeleteBlankExtraPage(target.id);
  };
  window.pmsRemoveExtraPage = window.docxRemoveActiveOrLastExtraPage;

  window.docxAddBlankPage = function (orientationOverride) {
    const wrap = document.getElementById('reportDocumentWrapper');
    if (!wrap) return;
    window.wordRecordUndo?.();

    const visiblePages = [...wrap.querySelectorAll('.a4-landscape-page')].filter(p => !p.classList.contains('docx-blank-hidden'));
    const anchorPage = visiblePages[visiblePages.length - 1] || document.getElementById('page1');
    if (!anchorPage) return;

    const orient = orientationOverride || (document.body.classList.contains('docx-blank-portrait') || anchorPage.classList.contains('sejda-page-portrait') ? 'portrait' : 'landscape');
    const newId = 'blankPage_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 5);
    const { badge, page } = createExtraBlankPageDom({
      id: newId,
      orientation: orient,
      html: '',
      pageNum: visiblePages.length + 1,
      isPureBlank: true
    });

    anchorPage.after(badge, page);
    saveBlankCanvasState();
    if (!document.body.classList.contains('docx-blank-mode') && typeof window.sejdaSaveExtraPages === 'function') {
      window.sejdaSaveExtraPages();
    }
    window.richEnsureEditable?.();
    window.installTableResizeHandles?.();
    window.__pmsFreeBindAndSave?.();
    window.applyZoom?.();
    docxRenderOutlinePane();
    const newIdx = [...document.querySelectorAll('.a4-landscape-page')].filter(p => !p.classList.contains('docx-blank-hidden')).indexOf(page) + 1;
    window.docxUpdateStatusBar(newIdx);
    updateExtraPageButtonsState();
    page.scrollIntoView({ behavior: 'smooth', block: 'start' });
    setTimeout(() => page.querySelector('.docx-blank-editor')?.focus?.(), 60);
    window.showToast?.(`📄 नया खाली पेज (Page ${newIdx}) जोड़ा गया!`, 'success');
    return page;
  };
  window.pmsAddCanvasPage = window.docxAddBlankPage;

  window.docxTogglePageLetterhead = function () {
    const p1 = document.getElementById('page1');
    if (!p1) return;
    if (!window.__pmsOriginalLetterheadHtml) {
      const origHdr = p1.querySelector(':scope > .official-letterhead, :scope > .official-header');
      if (origHdr) window.__pmsOriginalLetterheadHtml = origHdr.outerHTML;
    }
    window.wordRecordUndo?.();
    const existing = p1.querySelector(':scope > .official-letterhead');
    if (existing) {
      existing.remove();
      saveBlankCanvasState();
      window.showToast?.('स्कूल लेटरहेड हटाया गया (Pure Blank Canvas)', 'info');
      return;
    }
    if (window.__pmsOriginalLetterheadHtml) {
      p1.insertAdjacentHTML('afterbegin', window.__pmsOriginalLetterheadHtml);
      const liveHdr = p1.querySelector(':scope > .official-letterhead');
      if (liveHdr) liveHdr.addEventListener('input', () => saveBlankCanvasState());
      window.richEnsureEditable?.();
      saveBlankCanvasState();
      window.showToast?.('🏫 स्कूल लेटरहेड जोड़ा गया', 'success');
    } else {
      window.showToast?.('लेटरहेड टेम्पलेट उपलब्ध नहीं है', 'warning');
    }
  };

  window.docxSetCanvasOrientation = function (orientation = 'landscape') {
    const isPortrait = orientation === 'portrait';
    const w = isPortrait ? 210 : 297;
    const h = isPortrait ? 297 : 210;
    document.body.classList.toggle('docx-blank-portrait', isPortrait);
    if (typeof window.pmsSetExactPageDimensions === 'function') {
      window.pmsSetExactPageDimensions(w, h, true);
    } else {
      document.documentElement.style.setProperty('--pms-page-w', String(w));
      document.documentElement.style.setProperty('--pms-page-h', String(h));
    }
    document.querySelectorAll('.a4-landscape-page').forEach(p => {
      p.classList.toggle('sejda-page-portrait', isPortrait);
    });
    const b1 = document.getElementById('badgePage1');
    if (b1 && document.body.classList.contains('docx-blank-mode')) {
      b1.innerHTML = `
        <span>📄 नया खाली कैनवास (Pure Blank Page · A4 ${isPortrait ? 'Portrait 210×297 mm' : 'Landscape 297×210 mm'})</span>
        <span class="flex items-center gap-1.5">
          <button type="button" onclick="docxAddBlankPage()" class="px-2 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-[10px] text-white font-bold">+ Add Page</button>
          <button type="button" onclick="docxTogglePageLetterhead()" class="px-2 py-0.5 rounded bg-slate-700 hover:bg-sky-600 text-[10px] text-white">🏫 Letterhead</button>
          <button type="button" onclick="pmsRestoreAutoDraft(0)" class="px-2 py-0.5 rounded bg-amber-600/90 hover:bg-amber-500 text-[10px] text-white font-bold">↺ Draft</button>
        </span>`;
    }
    window.docxRenderRuler();
    window.docxSyncPropsFromSelection?.();
    if (document.body.classList.contains('docx-blank-mode')) saveBlankCanvasState(orientation);
    if (window.innerWidth < 768) window.fitDocumentWidth?.(true);
  };

  window.docxStartEmptyCanvas = function (orientation = 'landscape', restoredHtml = null, restoredHdrHtml = null, opts = {}) {
    const p1 = document.getElementById('page1');
    if (!p1) return;
    const isRestoringSaved = (restoredHtml !== null) || !!opts.skipAutoDraft;

    // 1. Archive current visible document safely into Auto-Draft BEFORE clearing!
    let autoSaved = null;
    if (!isRestoringSaved) {
      autoSaved = window.pmsSaveAutoDraftBeforeBlank();
      window.wordRecordUndo?.();
    }

    // Backup original PMS Page 1 template & official school letterhead once before clearing
    if (!window.__pmsOriginalPage1Html && !document.body.classList.contains('docx-blank-mode')) {
      window.__pmsOriginalPage1Html = p1.innerHTML;
    }
    if (!window.__pmsOriginalLetterheadHtml) {
      const origHdr = p1.querySelector(':scope > .official-letterhead, :scope > .official-header');
      if (origHdr) window.__pmsOriginalLetterheadHtml = origHdr.outerHTML;
    }

    document.body.classList.add('docx-blank-mode');
    ['page2', 'page3', 'badgePage2', 'badgePage3'].forEach(id => {
      document.getElementById(id)?.classList.add('docx-blank-hidden');
    });
    document.querySelectorAll('.a4-landscape-page[data-sejda-extra="1"]').forEach(x => {
      document.getElementById(`badge_${x.id}`)?.remove();
      x.remove();
    });
    window.setPageViewMode?.('all');

    // Pure Blank Page by default (only include letterhead when explicitly requested/restored)
    const existingSvg = p1.querySelector(':scope > .free-draw-svg');
    p1.innerHTML = '';

    const hdrHtml = restoredHdrHtml || (opts && opts.includeLetterhead ? (window.__pmsOriginalLetterheadHtml || '') : '');
    if (hdrHtml) {
      p1.insertAdjacentHTML('beforeend', hdrHtml);
      const liveHdr = p1.querySelector(':scope > .official-letterhead, :scope > .official-header');
      if (liveHdr) liveHdr.addEventListener('input', () => saveBlankCanvasState());
    }

    const blankBody = document.createElement('div');
    blankBody.id = 'docxBlankBody';
    blankBody.className = 'docx-blank-editor rich-edit-target';
    blankBody.contentEditable = 'true';
    blankBody.spellcheck = uiPrefs.spellCheck;
    blankBody.dataset.placeholder = 'बिल्कुल खाली कैनवास तैयार है — यहाँ लिखना शुरू करें या ऊपर से टेबल, इमेज, सिग्नेचर, ड्रॉइंग या "+ Add Page" जोड़ें…';
    if (restoredHtml) blankBody.innerHTML = restoredHtml;
    blankBody.addEventListener('input', () => saveBlankCanvasState());
    p1.appendChild(blankBody);
    if (existingSvg) {
      existingSvg.innerHTML = '';
      p1.appendChild(existingSvg);
    }

    // Restore extra blank pages if loading saved multi-page blank canvas
    if (Array.isArray(opts?.extraPages) && opts.extraPages.length) {
      const wrap = document.getElementById('reportDocumentWrapper');
      let anchor = p1;
      opts.extraPages.forEach((ep, i) => {
        const created = createExtraBlankPageDom({
          id: ep.id,
          orientation: ep.orientation || orientation,
          html: ep.html || '',
          pageNum: i + 2,
          isPureBlank: true
        });
        if (wrap && anchor.parentNode === wrap) {
          anchor.after(created.badge, created.page);
          anchor = created.page;
        }
      });
    }

    window.docxSetCanvasOrientation(orientation === 'portrait' ? 'portrait' : 'landscape');
    window.richEnsureEditable?.();
    if (typeof window.__pmsFreeBindAndSave === 'function') window.__pmsFreeBindAndSave();
    window.officeTarget = blankBody;
    saveBlankCanvasState(orientation === 'portrait' ? 'portrait' : 'landscape');
    window.docxUpdateStatusBar(1);
    docxRenderOutlinePane();
    updateRestoreDraftUi();
    updateExtraPageButtonsState();
    setTimeout(() => blankBody.focus?.(), 60);
    if (!isRestoringSaved) {
      const msg = autoSaved
        ? `💾 वर्तमान कार्य Auto-Draft में सेव + नया खाली ${orientation === 'portrait' ? 'Portrait' : 'Landscape'} कैनवास लोड!`
        : `📄 नया बिल्कुल खाली ${orientation === 'portrait' ? 'Portrait' : 'Landscape'} कैनवास लोड किया गया!`;
      window.showToast?.(msg, 'success');
    }
  };

  window.docxRestoreReportTemplate = function () {
    const p1 = document.getElementById('page1');
    try { localStorage.removeItem(BLANK_CANVAS_KEY); } catch (_) { }
    document.body.classList.remove('docx-blank-mode', 'docx-blank-portrait');
    ['page2', 'page3', 'badgePage2', 'badgePage3'].forEach(id => {
      document.getElementById(id)?.classList.remove('docx-blank-hidden');
    });
    if (p1 && window.__pmsOriginalPage1Html) {
      p1.innerHTML = window.__pmsOriginalPage1Html;
    }
    const b1 = document.getElementById('badgePage1');
    if (b1) b1.innerHTML = `<span>📄 पृष्ठ 1 / 3 (स्तम्भ 1 से 21)</span><span class="text-[11px] text-slate-500">A4 Landscape</span>`;
    document.querySelectorAll('.a4-landscape-page').forEach(p => p.classList.remove('sejda-page-portrait'));
    window.pmsResetPageSize?.();
    if (typeof window.renderAll === 'function') window.renderAll();
    if (typeof window.installTableResizeHandles === 'function') window.installTableResizeHandles();
    window.richEnsureEditable?.();
    window.docxRenderRuler();
    window.docxUpdateStatusBar(1);
    docxRenderOutlinePane();
    updateRestoreDraftUi();
    updateExtraPageButtonsState();
    window.showToast?.('मासिक रिपोर्ट टेम्पलेट वापस लोड हो गया ✓', 'success');
  };

  window.__pmsResetDocxState = function () {
    docxState.ribbonSimplified = false;
    docxState.trackChanges = false;
    docxState.protection = 'none';
    docxState.passcode = '';
    docxState.layout = {
      paper: 'A4',
      margins: 'normal',
      bgColor: '#ffffff',
      watermark: '',
      customHeader: '',
      customFooter: '',
      showPageNums: false
    };
    docxState.comments = [];
    docxState.revisions = [];
    docxState.bookmarks = [];
    docxState.footnoteCount = 0;
    try { localStorage.removeItem(DOCX_STATE_KEY); } catch (_) { }
    document.querySelectorAll('.docx-watermark, .docx-running-hf, .docx-footnote-area, .docx-bookmark-tag').forEach(el => el.remove());
    document.querySelectorAll('.docx-rev-pending, .docx-has-comment').forEach(el => el.classList.remove('docx-rev-pending', 'docx-has-comment'));
    const tb = document.getElementById('btnDocxTrackChanges');
    if (tb) { tb.classList.remove('is-active'); tb.textContent = '🔍 Track: OFF'; }
    const rb = document.getElementById('btnDocxRibbonMode');
    if (rb) { rb.classList.remove('is-active'); rb.textContent = '⊟ Simplified'; }
    applyDocxLayoutVisuals();
    applyProtectionUi();
    renderReviewDrawer();
    window.docxUpdateStatusBar(1);
  };

  /* ==================== INIT & REVISION LISTENERS ==================== */
  window.addEventListener('DOMContentLoaded', () => {
    loadDocxState();
    loadUiPrefs();
    document.body.classList.toggle('syncfusion-light-ui', uiPrefs.theme === 'light');
    if (docxState.ribbonSimplified) document.body.classList.add('docx-ribbon-simplified');
    if (docxState.trackChanges) document.body.classList.add('docx-track-changes');
    const authIn = document.getElementById('docxAuthorInput');
    if (authIn) authIn.value = docxState.author;
    const tb = document.getElementById('btnDocxTrackChanges');
    if (tb && docxState.trackChanges) { tb.classList.add('is-active'); tb.textContent = '🔍 Track: ON'; }
    const rb = document.getElementById('btnDocxRibbonMode');
    if (rb && docxState.ribbonSimplified) { rb.classList.add('is-active'); rb.textContent = '⊟ Classic Ribbon'; }

    // Apply initial Syncfusion panes & layout
    document.getElementById('kpiStatsBar')?.classList.toggle('hidden', !uiPrefs.kpiVisible);
    document.getElementById('deNavPane')?.classList.toggle('collapsed', !uiPrefs.navOpen);
    document.getElementById('dePropertiesPane')?.classList.toggle('collapsed', !uiPrefs.propsOpen);
    document.getElementById('deHorizontalRuler')?.classList.toggle('hidden-ruler', !uiPrefs.rulerOn);
    window.docxSetLayoutType(uiPrefs.layoutType);
    window.docxRenderRuler();
    window.updateRibbonStickyOffsets?.();

    // Prevent clicking Properties / Status buttons from wiping editor text selection
    document.querySelectorAll('#dePropertiesPane .de-prop-btn, #deStatusBar .de-status-btn').forEach(b => {
      b.addEventListener('pointerdown', e => e.preventDefault());
    });

    const tBtn = document.getElementById('btnDocxThemeToggle');
    if (tBtn) tBtn.innerHTML = uiPrefs.theme === 'light' ? '🌙 <span class="hidden xl:inline">Dark</span>' : '☀️ <span class="hidden xl:inline">Fluent Light</span>';
    document.getElementById('btnDocxNavToggle')?.classList.toggle('bg-white/25', uiPrefs.navOpen);
    document.getElementById('btnDocxPropsToggle')?.classList.toggle('bg-white/25', uiPrefs.propsOpen);
    document.getElementById('btnDocxKpiToggle')?.classList.toggle('bg-white/25', uiPrefs.kpiVisible);

    setTimeout(() => {
      updateRestoreDraftUi();
      try {
        const rawBlank = localStorage.getItem(BLANK_CANVAS_KEY);
        if (rawBlank) {
          const bData = JSON.parse(rawBlank);
          if (bData && bData.active) {
            window.docxStartEmptyCanvas(bData.orientation || 'landscape', bData.html || '', bData.letterheadHtml || '', {
              skipAutoDraft: true,
              extraPages: Array.isArray(bData.extraPages) ? bData.extraPages : []
            });
          }
        }
      } catch (_) { }
      applyDocxLayoutVisuals();
      applyProtectionUi();
      renderReviewDrawer();
      docxRenderOutlinePane();
      window.docxUpdateStatusBar(1);
    }, 150);

    document.addEventListener('focusin', e => {
      const el = e.target.closest?.('.a4-landscape-page [contenteditable="true"]');
      if (!el) return;
      const pg = el.closest('.a4-landscape-page');
      if (pg) {
        const allPg = [...document.querySelectorAll('.a4-landscape-page')].filter(p => p.offsetParent !== null);
        const idx = allPg.indexOf(pg);
        if (idx >= 0) window.docxUpdateStatusBar(idx + 1);
      }
      // Auto context switch in Right Properties Pane (Table vs Text) just like Syncfusion DocumentEditor
      if (uiPrefs.propsOpen) {
        const isCell = !!el.closest('td,th');
        if (isCell && uiPrefs.activePropTab !== 'table' && uiPrefs.activePropTab !== 'para') {
          window.docxSwitchPropTab('table');
        } else if (!isCell && uiPrefs.activePropTab === 'table') {
          window.docxSwitchPropTab('text');
        } else {
          window.docxSyncPropsFromSelection();
        }
      }
      if (!docxState.trackChanges) return;
      revCapture = { target: el, targetId: getTargetId(el), oldText: el.innerText };
    });

    document.addEventListener('focusout', e => {
      setTimeout(() => window.docxUpdateStatusBar(), 80);
      if (!docxState.trackChanges || !revCapture) return;
      const el = e.target.closest?.('.a4-landscape-page [contenteditable="true"]');
      if (!el || el !== revCapture.target) return;
      const newText = el.innerText;
      if (newText !== revCapture.oldText) {
        const existingPending = docxState.revisions.find(r => r.targetId === revCapture.targetId && r.status === 'pending');
        const cell = el.closest('td,th');
        const label = cell ? `Cell (${el.closest('.a4-landscape-page')?.id || 'page'})` : 'Text Block';
        if (existingPending) {
          existingPending.newText = newText;
          existingPending.time = new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
        } else {
          docxState.revisions.unshift({
            id: 'rev_' + Date.now().toString(36),
            author: docxState.author || 'Reviewer',
            time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
            targetId: revCapture.targetId,
            targetLabel: label,
            oldText: revCapture.oldText,
            newText,
            status: 'pending'
          });
        }
        el.classList.add('docx-rev-pending');
        saveDocxState();
        renderReviewDrawer();
        window.docxUpdateStatusBar();
      }
      revCapture = null;
    });
  });

  window.__pmsDocxState = docxState;
  window.__pmsDocxUiPrefs = uiPrefs;
})();
