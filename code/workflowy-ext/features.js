// ══════════════════════════════════════════════════════
//  FlowList – features.js  (v4 fixed)
// ══════════════════════════════════════════════════════

// ════════════════════════════════════════════════════
//  1. SEARCH — single unified bar
//     - local search filters visible nodes
//     - Ctrl+F opens the global search modal
//     - tag/mention clicks zoom to root THEN filter
// ════════════════════════════════════════════════════

// Wire the existing #search bar to local filtering
const localSearch = document.getElementById('search');
const localSearchClear = document.getElementById('search-clear');

function runLocalSearch(q) {
  q = (q || '').toLowerCase().trim();
  localSearchClear.classList.toggle('show', q.length > 0);
  document.querySelectorAll('#outline .node').forEach(el => {
    if (!q) {
      el.classList.remove('search-hidden');
      const t = el.querySelector('.node-text');
      const n = findNode(el.dataset.id);
      if (t && n) t.innerHTML = n.text || '';
      return;
    }
    const textEl = el.querySelector('.node-text');
    const text   = (textEl?.textContent || '').toLowerCase();
    if (text.includes(q)) {
      el.classList.remove('search-hidden');
      highlightSearchText(textEl, q);
    } else {
      el.classList.add('search-hidden');
    }
  });
}

function highlightSearchText(el, q) {
  if (!el || !q) return;
  const txt = el.textContent;
  const idx = txt.toLowerCase().indexOf(q);
  if (idx < 0) return;
  el.innerHTML = txt.slice(0, idx)
    + `<mark class="search-highlight">${txt.slice(idx, idx + q.length)}</mark>`
    + txt.slice(idx + q.length);
}

localSearch.addEventListener('input', e => runLocalSearch(e.target.value));
localSearchClear.addEventListener('click', () => {
  localSearch.value = '';
  runLocalSearch('');
});

// Tag/mention chip click → zoom to root then filter
function filterByTagOrMention(query) {
  // First zoom back to full tree root
  zoomStack = [];
  currentRoot = data;
  render();
  // Then apply search
  setTimeout(() => {
    localSearch.value = query;
    runLocalSearch(query);
    showStatus(`Showing: ${query}`);
  }, 60);
}

// ════════════════════════════════════════════════════
//  2. GLOBAL SEARCH MODAL  (Ctrl+F)
// ════════════════════════════════════════════════════

function getAllNodesFlat(node = data, results = []) {
  results.push(node);
  node.children.forEach(c => getAllNodesFlat(c, results));
  return results;
}

function openGlobalSearch() {
  const modal = document.getElementById('modal-gsearch');
  document.getElementById('gsearch-input').value = '';
  document.getElementById('gsearch-results').innerHTML = '';
  openModal('modal-gsearch');
  setTimeout(() => document.getElementById('gsearch-input').focus(), 80);
}

document.getElementById('gsearch-input').addEventListener('input', e => {
  const q   = e.target.value.toLowerCase().trim();
  const res = document.getElementById('gsearch-results');
  res.innerHTML = '';
  if (!q) return;

  const matches = getAllNodesFlat().filter(n => {
    if (n.id === 'root') return false;
    const txt  = stripHtml(n.text  || '').toLowerCase();
    const note = stripHtml(n.note  || '').toLowerCase();
    return txt.includes(q) || note.includes(q);
  }).slice(0, 40);

  if (!matches.length) {
    res.innerHTML = '<div style="color:var(--text-dim);padding:20px;text-align:center;">No results found</div>';
    return;
  }

  matches.forEach(n => {
    const el  = document.createElement('div');
    el.style.cssText = 'padding:8px 12px;border-radius:6px;cursor:pointer;margin-bottom:2px;';
    const raw = stripHtml(n.text || 'Untitled');
    const hl  = raw.replace(
      new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'), 'gi'),
      m => `<mark style="background:#fde047;border-radius:2px;padding:0 1px;">${m}</mark>`
    );
    const path = buildNodePath(n.id);
    el.innerHTML = `
      <div style="font-size:14px;color:var(--text);">${hl}</div>
      <div style="font-size:11px;color:var(--text-muted);margin-top:2px;">${path}</div>
    `;
    el.addEventListener('click', () => { closeModal('modal-gsearch'); navigateToNode(n.id); });
    el.addEventListener('mouseenter', () => el.style.background = 'var(--bg3)');
    el.addEventListener('mouseleave', () => el.style.background = '');
    res.appendChild(el);
  });
});

function buildNodePath(nodeId) {
  const parts = [];
  let id = nodeId;
  while (true) {
    const parent = findParent(id);
    if (!parent) break;
    if (parent.id !== 'root' && parent.id) {
      parts.unshift(stripHtml(parent.text || '…').slice(0, 25));
    } else {
      parts.unshift('Home');
    }
    id = parent.id;
    if (!id || id === 'root') break;
  }
  return parts.join(' › ') || 'Home';
}

function navigateToNode(nodeId) {
  // Build chain of ancestor ids from root down to parent of node
  const chain = [];
  let id = nodeId;
  while (true) {
    const parent = findParent(id);
    if (!parent || parent.id === 'root' || !parent.id) break;
    chain.unshift(parent.id);
    id = parent.id;
  }
  zoomStack = []; currentRoot = data;
  chain.forEach(pid => {
    const n = findNode(pid);
    if (n) { zoomStack.push({id:n.id, text:n.text}); currentRoot = n; }
  });
  render();
  setTimeout(() => {
    const el = document.querySelector(`[data-id="${nodeId}"] .node-text`);
    if (el) { el.scrollIntoView({behavior:'smooth', block:'center'}); el.focus(); }
  }, 80);
}

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && e.key === 'f') { e.preventDefault(); openGlobalSearch(); }
});


// ════════════════════════════════════════════════════
//  3. UNDO / REDO  (tree-level snapshots)
// ════════════════════════════════════════════════════
const UNDO_LIMIT = 60;
let undoStack   = [];
let redoStack   = [];
let _undoPaused = false;

function snapshotForUndo() {
  if (_undoPaused) return;
  undoStack.push(JSON.stringify(data));
  if (undoStack.length > UNDO_LIMIT) undoStack.shift();
  redoStack = [];
}

function undo() {
  if (!undoStack.length) { showStatus('Nothing to undo'); return; }
  redoStack.push(JSON.stringify(data));
  _undoPaused = true;
  data = JSON.parse(undoStack.pop());
  currentRoot = zoomStack.length
    ? (findNode(zoomStack[zoomStack.length-1].id) || data) : data;
  render(); _undoPaused = false;
  save(); showStatus('↩ Undo');
}

function redo() {
  if (!redoStack.length) { showStatus('Nothing to redo'); return; }
  undoStack.push(JSON.stringify(data));
  _undoPaused = true;
  data = JSON.parse(redoStack.pop());
  currentRoot = zoomStack.length
    ? (findNode(zoomStack[zoomStack.length-1].id) || data) : data;
  render(); _undoPaused = false;
  save(); showStatus('↪ Redo');
}

// Wrap scheduleSave to snapshot before each action
const __origSched = window.scheduleSave;
window.scheduleSave = function() { snapshotForUndo(); __origSched(); };

document.addEventListener('keydown', e => {
  if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key === 'z') { e.preventDefault(); undo(); }
  if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
});


// ════════════════════════════════════════════════════
//  4. INLINE #TAG & @MENTION AUTOCOMPLETE
// ════════════════════════════════════════════════════
let acPopup   = null;
let acRange   = null;
let acTrigger = null;
let acItems   = [];
let acIdx     = 0;

function getAllTags() {
  const tags = new Set();
  getAllNodesFlat().forEach(n => {
    ((n.text||'').replace(/<[^>]*>/g,'')).match(/#[\w\u00C0-\u024F]+/g)?.forEach(t => tags.add(t.slice(1)));
  });
  return [...tags].sort();
}

function getAllMentions() {
  const m = new Set();
  getAllNodesFlat().forEach(n => {
    ((n.text||'').replace(/<[^>]*>/g,'')).match(/@[\w\u00C0-\u024F]+/g)?.forEach(t => m.add(t.slice(1)));
  });
  return [...m].sort();
}

function buildAcPopup(items, rect) {
  acItems = items; acIdx = 0;
  if (acPopup) acPopup.remove();
  acPopup = document.createElement('div');
  acPopup.id = 'ac-popup';
  acPopup.style.cssText = `position:fixed;z-index:9000;background:var(--bg);border:1px solid var(--border);
    border-radius:8px;padding:4px;min-width:160px;max-width:260px;box-shadow:var(--shadow-md);
    font-size:13px;max-height:200px;overflow-y:auto;`;
  document.body.appendChild(acPopup);
  renderAcItems();
  acPopup.style.left = rect.left + 'px';
  acPopup.style.top  = (rect.bottom + 4) + 'px';
  requestAnimationFrame(() => {
    const r = acPopup.getBoundingClientRect();
    if (r.right  > window.innerWidth)  acPopup.style.left = (window.innerWidth  - r.width  - 8) + 'px';
    if (r.bottom > window.innerHeight) acPopup.style.top  = (rect.top - r.height - 4) + 'px';
  });
}

function renderAcItems() {
  if (!acPopup) return;
  acPopup.innerHTML = '';
  acItems.forEach((item, i) => {
    const el = document.createElement('div');
    el.style.cssText = `padding:5px 10px;border-radius:5px;cursor:pointer;white-space:nowrap;
      overflow:hidden;text-overflow:ellipsis;color:var(--text);
      background:${i === acIdx ? 'var(--bg3)' : ''};`;
    el.textContent = (acTrigger === '#' ? '#' : '@') + item;
    el.addEventListener('mousedown', e => { e.preventDefault(); insertAcItem(item); });
    acPopup.appendChild(el);
  });
}

function hideAcPopup() {
  if (acPopup) { acPopup.remove(); acPopup = null; }
  acRange = null; acTrigger = null; acItems = [];
}

function insertAcItem(item) {
  if (!acRange) return;
  const sel = window.getSelection();
  sel.removeAllRanges(); sel.addRange(acRange);
  const r    = sel.getRangeAt(0).cloneRange();
  const text = r.startContainer.textContent || '';
  let start  = r.startOffset - 1;
  while (start > 0 && text[start] !== acTrigger) start--;
  r.setStart(r.startContainer, start);
  r.deleteContents();

  const span = document.createElement('span');
  span.className     = acTrigger === '#' ? 'tag-chip' : 'mention-chip';
  span.dataset.value = item;
  span.contentEditable = 'false';
  span.textContent   = (acTrigger === '#' ? '#' : '@') + item;
  r.insertNode(span);

  const after = document.createRange();
  after.setStartAfter(span); after.collapse(true);
  sel.removeAllRanges(); sel.addRange(after);
  document.execCommand('insertText', false, '\u00A0');

  hideAcPopup();
  const textEl = document.activeElement?.closest?.('.node-text');
  if (textEl) { const n = findNode(textEl.dataset.id); if (n) { n.text = textEl.innerHTML; scheduleSave(); } }
}

document.addEventListener('input', e => {
  const textEl = e.target.closest?.('.node-text');
  if (!textEl) { hideAcPopup(); return; }
  const sel = window.getSelection();
  if (!sel || !sel.rangeCount) return;
  const range    = sel.getRangeAt(0);
  const textNode = range.startContainer;
  if (textNode.nodeType !== 3) return;
  const before = textNode.textContent.slice(0, range.startOffset);
  const hMatch  = before.match(/#([\w\u00C0-\u024F]*)$/);
  const aMatch  = before.match(/@([\w\u00C0-\u024F]*)$/);
  const match   = hMatch || aMatch;
  if (!match) { hideAcPopup(); return; }
  acTrigger = hMatch ? '#' : '@';
  const q      = match[1].toLowerCase();
  const pool   = acTrigger === '#' ? getAllTags() : getAllMentions();
  const filtered = pool.filter(t => t.toLowerCase().startsWith(q));
  if (q && !pool.find(t => t.toLowerCase() === q)) filtered.unshift(q);
  if (!filtered.length) { hideAcPopup(); return; }
  acRange = range.cloneRange();
  buildAcPopup(filtered.slice(0, 8), range.getBoundingClientRect());
}, true);

document.addEventListener('keydown', e => {
  if (!acPopup) return;
  if      (e.key === 'ArrowDown') { e.preventDefault(); acIdx = Math.min(acIdx+1, acItems.length-1); renderAcItems(); }
  else if (e.key === 'ArrowUp')   { e.preventDefault(); acIdx = Math.max(acIdx-1, 0);               renderAcItems(); }
  else if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); insertAcItem(acItems[acIdx]); }
  else if (e.key === 'Escape')    hideAcPopup();
}, true);

document.addEventListener('click', e => { if (!acPopup?.contains(e.target)) hideAcPopup(); });

// Chip styles
const chipStyle = document.createElement('style');
chipStyle.textContent = `
.tag-chip{display:inline-block;background:color-mix(in srgb,var(--accent) 12%,transparent);color:var(--accent);border-radius:4px;padding:0 5px;font-size:.9em;font-weight:500;cursor:pointer;user-select:none;}
.tag-chip:hover{background:color-mix(in srgb,var(--accent) 22%,transparent);}
.mention-chip{display:inline-block;background:color-mix(in srgb,var(--accent2) 12%,transparent);color:var(--accent2);border-radius:4px;padding:0 5px;font-size:.9em;font-weight:500;cursor:pointer;user-select:none;}
.mention-chip:hover{background:color-mix(in srgb,var(--accent2) 22%,transparent);}
`;
document.head.appendChild(chipStyle);

// Click tag/mention chip → zoom to root + filter
document.addEventListener('click', e => {
  const chip = e.target.closest('.tag-chip,.mention-chip');
  if (!chip) return;
  const val     = chip.dataset.value;
  const trigger = chip.classList.contains('tag-chip') ? '#' : '@';
  if (val) filterByTagOrMention(trigger + val);
});


// ════════════════════════════════════════════════════
//  5. MIRROR NODES  — proper implementation
//     mirrorOf: <originalId> stored in data
//     drag handle works, delete = unlink (not delete original)
//     right-click shows Unlink Mirror option
// ════════════════════════════════════════════════════

function createMirrorNode(originalId) {
  return {
    id: uid(),
    mirrorOf: originalId,
    text: '', note: '', children: [],
    collapsed: false, complete: false, embeds: []
  };
}

function insertMirrorAfter(afterNodeId, originalId) {
  const parent = findParent(afterNodeId) || currentRoot;
  const idx    = siblingIndex(afterNodeId, parent);
  const mirror = createMirrorNode(originalId);
  parent.children.splice(idx + 1, 0, mirror);
  scheduleSave(); renderOutline();
  showStatus('⟲ Mirror created — drag it anywhere');
}

// Patch buildNodeEl to render mirrors correctly with drag + unlink
const __origBuild = window.buildNodeEl;
window.buildNodeEl = function(node, depth) {
  if (!node.mirrorOf) return __origBuild(node, depth);

  const original = findNode(node.mirrorOf);
  if (!original) {
    // Stale mirror (original deleted) — show broken state
    const wrapper = document.createElement('div');
    wrapper.className = 'node'; wrapper.dataset.id = node.id;
    const nrw = document.createElement('div'); nrw.className = 'nrw';
    const row = document.createElement('div'); row.className = 'node-row';

    const left = document.createElement('div'); left.className = 'node-left';
    const handle = document.createElement('div');
    handle.className = 'drag-handle'; handle.textContent = '⠿'; handle.draggable = true;
    handle.addEventListener('dragstart', e => startDrag(e, node.id, wrapper));
    handle.addEventListener('dragend',   () => endDrag());
    const bullet = document.createElement('div'); bullet.className = 'bullet';
    left.appendChild(handle); left.appendChild(document.createElement('div')); left.appendChild(bullet);

    const content = document.createElement('div'); content.className = 'content-area';
    content.innerHTML = '<span style="color:var(--text-muted);font-size:13px;font-style:italic;">⟲ Mirror — original deleted</span>';

    const acts = document.createElement('div'); acts.className = 'node-actions';
    const unlinkBtn = document.createElement('button');
    unlinkBtn.className = 'act-btn del'; unlinkBtn.title = 'Remove mirror'; unlinkBtn.textContent = '✕';
    unlinkBtn.addEventListener('click', () => deleteNode(node.id));
    acts.appendChild(unlinkBtn);

    row.appendChild(left); row.appendChild(content); row.appendChild(acts);
    nrw.appendChild(row);
    setupDropTarget(nrw, node.id, wrapper);
    wrapper.appendChild(nrw);
    wrapper.appendChild(document.createElement('div')); // empty children
    return wrapper;
  }

  // Build normally using original's data but with mirror node's id for tree ops
  const wrapper = document.createElement('div');
  wrapper.className = 'node'; wrapper.dataset.id = node.id; wrapper.dataset.mirrorOf = original.id;

  const nrw = document.createElement('div'); nrw.className = 'nrw';
  const row = document.createElement('div'); row.className = 'node-row';

  // Drag handle — uses mirror's id
  const left = document.createElement('div'); left.className = 'node-left';
  const handle = document.createElement('div');
  handle.className = 'drag-handle'; handle.innerHTML = '⠿'; handle.title = 'Drag mirror';
  handle.draggable = true;
  handle.addEventListener('dragstart', e => startDrag(e, node.id, wrapper));
  handle.addEventListener('dragend',   () => endDrag());

  const colBtn = document.createElement('button');
  colBtn.className = 'collapse-btn' + (original.children.length ? ' visible' : '');
  colBtn.textContent = '▾';
  // collapse is on the original node
  colBtn.addEventListener('click', e => { e.stopPropagation(); toggleCollapse(original.id); });

  const bullet = document.createElement('div'); bullet.className = 'bullet'; bullet.title = 'Zoom into original';
  bullet.addEventListener('click', e => { e.stopPropagation(); zoomInto(original.id); });

  left.appendChild(handle); left.appendChild(colBtn); left.appendChild(bullet);

  // Content — shows original text, read-only style hint
  const contentArea = document.createElement('div'); contentArea.className = 'content-area';

  const textEl = document.createElement('div');
  textEl.className = 'node-text';
  textEl.contentEditable = 'true';
  textEl.dataset.id = original.id; // edits go to original
  textEl.dataset.mirrorNodeId = node.id;
  textEl.innerHTML = original.text || '';
  textEl.style.opacity = '0.85';
  textEl.addEventListener('input', () => { original.text = textEl.innerHTML; scheduleSave(); });
  textEl.addEventListener('keydown', e => handleKeydown(e, original));
  textEl.addEventListener('focus',   () => row.classList.add('focused-row'));
  textEl.addEventListener('blur',    () => row.classList.remove('focused-row'));

  const badge = document.createElement('span');
  badge.style.cssText = 'font-size:10px;color:var(--accent2);margin-left:8px;opacity:.7;vertical-align:middle;';
  badge.textContent = '⟲ mirror';

  contentArea.appendChild(textEl);
  textEl.after(badge);

  // Actions: unlink (removes mirror, NOT original) + zoom to original
  const acts = document.createElement('div'); acts.className = 'node-actions';

  const zoomBtn = document.createElement('button');
  zoomBtn.className = 'act-btn add-s'; zoomBtn.title = 'Zoom into original node'; zoomBtn.textContent = '🔍';
  zoomBtn.addEventListener('click', e => { e.stopPropagation(); zoomInto(original.id); });

  const unlinkBtn = document.createElement('button');
  unlinkBtn.className = 'act-btn del'; unlinkBtn.title = 'Unlink mirror (removes only this mirror, not the original)';
  unlinkBtn.textContent = '⟲✕';
  unlinkBtn.addEventListener('click', e => {
    e.stopPropagation();
    if (confirm('Remove this mirror? The original node will not be deleted.')) {
      deleteNode(node.id); // deletes mirror entry from tree
      showStatus('Mirror unlinked');
    }
  });

  acts.appendChild(zoomBtn);
  acts.appendChild(unlinkBtn);

  row.appendChild(left); row.appendChild(contentArea); row.appendChild(acts);
  nrw.appendChild(row);
  setupDropTarget(nrw, node.id, wrapper);
  wrapper.appendChild(nrw);

  // Show original's children (read-only reference)
  const childrenEl = document.createElement('div');
  childrenEl.className = 'children' + (original.collapsed ? ' collapsed' : '');
  original.children.forEach(child => childrenEl.appendChild(__origBuild(child, depth + 1)));
  wrapper.appendChild(childrenEl);

  return wrapper;
};


// ════════════════════════════════════════════════════
//  6. MULTI-SELECT — fixed
//     Ctrl+click: toggle individual node
//     Drag on empty canvas: rect-select
//     Both: press Del to delete all selected
// ════════════════════════════════════════════════════

// Remove the old rect-select listeners first (they're in app.js already registered)
// We reimplement the whole thing here cleanly

let _rectActive  = false;
let _rectOrigin  = { x: 0, y: 0 };
const _selRect   = document.getElementById('select-rect');

function checkModifier(e, mod) {
  if (mod === 'ctrl') return e.ctrlKey || e.metaKey;
  if (mod === 'alt') return e.altKey;
  if (mod === 'shift') return e.shiftKey;
  return false;
}

// Customizable selection
document.addEventListener('mousedown', e => {
  const toggleMod = window.toggleModifier || 'ctrl';
  const rangeMod = window.rangeModifier || 'shift';
  
  const isToggle = checkModifier(e, toggleMod);
  const isRange = checkModifier(e, rangeMod);
  
  const nodeEl = e.target.closest('.node');
  if (nodeEl && nodeEl.dataset.id && e.button === 0) {
    const id = nodeEl.dataset.id;
    const onTextInput = e.target.closest('.node-text, .note-text, input, textarea');
    const onActions = e.target.closest('.node-actions, .act-btn, .collapse-btn');
    
    if (isRange) {
      e.preventDefault();
      const visibleIds = [];
      document.querySelectorAll('#outline .node').forEach(el => {
        if (el.offsetParent !== null && el.dataset.id) {
          visibleIds.push(el.dataset.id);
        }
      });
      
      const lastId = window.lastActiveNodeId || (selectedIds.size > 0 ? Array.from(selectedIds)[selectedIds.size - 1] : null);
      if (lastId && lastId !== id) {
        const idx1 = visibleIds.indexOf(lastId);
        const idx2 = visibleIds.indexOf(id);
        if (idx1 >= 0 && idx2 >= 0) {
          const start = Math.min(idx1, idx2);
          const end = Math.max(idx1, idx2);
          
          if (!isToggle) {
            clearSelection();
          }
          
          for (let i = start; i <= end; i++) {
            const vid = visibleIds[i];
            selectedIds.add(vid);
            const el = document.querySelector(`.node[data-id="${vid}"]`);
            if (el) el.classList.add('selected');
          }
          showStatus(`${selectedIds.size} node(s) selected`);
          return;
        }
      }
    }
    
    if (isToggle) {
      e.preventDefault();
      if (selectedIds.has(id)) {
        selectedIds.delete(id);
        nodeEl.classList.remove('selected');
      } else {
        selectedIds.add(id);
        nodeEl.classList.add('selected');
        window.lastActiveNodeId = id;
      }
      showStatus(`${selectedIds.size} node(s) selected`);
      return;
    }
    
    const onBulletOrHandle = e.target.closest('.bullet, .drag-handle');
    if (onBulletOrHandle) {
      window.lastActiveNodeId = id;
      return;
    }
    
    if (!onTextInput && !onActions) {
      clearSelection();
      selectedIds.add(id);
      nodeEl.classList.add('selected');
      window.lastActiveNodeId = id;
      showStatus(`Node selected`);
    } else if (onTextInput) {
      window.lastActiveNodeId = id;
    }
  }
  
  const onInteractable = e.target.closest(
    '.node-text,.note-text,.node-actions,.act-btn,.bullet,.drag-handle,.collapse-btn,.embed-wrap,.tag-chip,.mention-chip'
  );
  if (!onInteractable && e.button === 0) {
    const onOutline = e.target.closest('#outline-wrap');
    if (!onOutline) return;
    _rectActive = true;
    _rectOrigin = { x: e.clientX, y: e.clientY };
    _selRect.style.cssText = `
      position:fixed;display:block;z-index:200;
      border:1.5px solid var(--accent);
      background:var(--selection-bg);border-radius:3px;
      pointer-events:none;
      left:${e.clientX}px;top:${e.clientY}px;width:0;height:0;
    `;
    if (!isRange && !isToggle) {
      clearSelection();
    }
    e.preventDefault();
  }
}, true);

document.addEventListener('mousemove', e => {
  if (!_rectActive) return;
  const x = Math.min(e.clientX, _rectOrigin.x);
  const y = Math.min(e.clientY, _rectOrigin.y);
  const w = Math.abs(e.clientX - _rectOrigin.x);
  const h = Math.abs(e.clientY - _rectOrigin.y);
  _selRect.style.left   = x + 'px'; _selRect.style.top    = y + 'px';
  _selRect.style.width  = w + 'px'; _selRect.style.height = h + 'px';
  const rect = { left: x, right: x + w, top: y, bottom: y + h };
  document.querySelectorAll('#outline .node').forEach(el => {
    const er = el.querySelector('.node-row')?.getBoundingClientRect();
    if (!er) return;
    const hit = er.left < rect.right && er.right > rect.left &&
                er.top  < rect.bottom && er.bottom > rect.top;
    const id = el.dataset.id;
    if (hit) { selectedIds.add(id); el.classList.add('selected'); }
    else if (!checkModifier(e, window.rangeModifier || 'shift')) { selectedIds.delete(id); el.classList.remove('selected'); }
  });
});

document.addEventListener('mouseup', e => {
  if (!_rectActive) return;
  _rectActive = false;
  _selRect.style.display = 'none';
  if (selectedIds.size > 0) showStatus(`${selectedIds.size} node(s) selected — Del to delete`);
});

// Delete key deletes all selected
document.addEventListener('keydown', e => {
  if ((e.key === 'Delete') && selectedIds.size > 0 && !e.target.closest('.node-text,.note-text,.modal-overlay')) {
    e.preventDefault();
    const count = selectedIds.size;
    // snapshot before bulk delete
    snapshotForUndo();
    selectedIds.forEach(id => detachNode(id));
    selectedIds.clear();
    save(); renderOutline();
    showStatus(`Deleted ${count} node(s) — Ctrl+Z to undo`);
  }
  // Escape clears selection
  if (e.key === 'Escape' && selectedIds.size > 0 && !document.querySelector('.modal-overlay.open')) {
    clearSelection();
  }
});


// ════════════════════════════════════════════════════
//  7. STARS & BOOKMARKS
// ════════════════════════════════════════════════════
function toggleStar(nodeId) {
  const node = findNode(nodeId); if (!node) return;
  node.starred = !node.starred;
  scheduleSave(); renderOutline();
  showStatus(node.starred ? '⭐ Starred' : 'Star removed');
}

function getStarred() {
  return getAllNodesFlat().filter(n => n.starred && n.id !== 'root');
}

function openStarredPanel() {
  const panel = document.getElementById('starred-panel');
  const list  = document.getElementById('starred-list');
  list.innerHTML = '';
  const stars = getStarred();
  if (!stars.length) {
    list.innerHTML = '<div style="color:var(--text-dim);padding:20px;text-align:center;">No starred items.<br><small>Right-click any node → Toggle star</small></div>';
  } else {
    stars.forEach(n => {
      const el = document.createElement('div');
      el.style.cssText = 'padding:8px 12px;border-radius:6px;cursor:pointer;display:flex;gap:8px;align-items:center;';
      el.innerHTML = `<span style="color:#f59e0b;">⭐</span><span style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:13px;">${stripHtml(n.text||'Untitled')}</span>`;
      el.addEventListener('click',      () => { navigateToNode(n.id); closePanel('starred-panel'); });
      el.addEventListener('mouseenter', () => el.style.background = 'var(--bg3)');
      el.addEventListener('mouseleave', () => el.style.background = '');
      list.appendChild(el);
    });
  }
  panel.classList.toggle('open');
}

// Gold bullet for starred nodes — patch buildNodeEl
const __origBuild2 = window.buildNodeEl;
window.buildNodeEl = function(node, depth) {
  const el = __origBuild2(node, depth);
  if (node.starred) {
    const b = el.querySelector('.bullet');
    if (b) { b.style.background = '#f59e0b'; b.style.borderColor = '#f59e0b'; }
  }
  return el;
};

document.getElementById('btn-starred').addEventListener('click', openStarredPanel);


// ════════════════════════════════════════════════════
//  8. DATE STAMPS
// ════════════════════════════════════════════════════
// Patch makeNode to add timestamps
const __origMake = window.makeNode;
window.makeNode = function(text = '') {
  const n = __origMake(text);
  n.createdAt = new Date().toISOString();
  n.updatedAt = new Date().toISOString();
  return n;
};

function formatDateStr(iso) {
  if (!iso) return '';
  return new Date(iso).toLocaleDateString(undefined, { month:'short', day:'numeric', year:'numeric' });
}

function openDatePicker(nodeId) {
  const node = findNode(nodeId); if (!node) return;
  document.getElementById('date-input').value       = node.dueDate || '';
  document.getElementById('date-nodeinfo').textContent = stripHtml(node.text || 'Untitled').slice(0,60);
  document.getElementById('date-created').textContent  = node.createdAt ? 'Created: ' + formatDateStr(node.createdAt) : '';
  document.getElementById('date-updated').textContent  = node.updatedAt ? 'Updated: ' + formatDateStr(node.updatedAt) : '';
  document.getElementById('modal-date')._nodeId = nodeId;
  openModal('modal-date');
}

document.getElementById('do-set-date').addEventListener('click', () => {
  const modal = document.getElementById('modal-date');
  const node  = findNode(modal._nodeId); if (!node) return;
  node.dueDate = document.getElementById('date-input').value || null;
  scheduleSave(); renderOutline(); closeModal('modal-date');
  showStatus('Due date set');
});

document.getElementById('do-clear-date').addEventListener('click', () => {
  const modal = document.getElementById('modal-date');
  const node  = findNode(modal._nodeId); if (!node) return;
  delete node.dueDate;
  scheduleSave(); renderOutline(); closeModal('modal-date');
  showStatus('Due date cleared');
});

// Patch buildNodeEl to show due date badge
const __origBuild3 = window.buildNodeEl;
window.buildNodeEl = function(node, depth) {
  const el = __origBuild3(node, depth);
  if (node.dueDate) {
    const ca = el.querySelector('.content-area');
    if (!ca) return el;
    const due     = new Date(node.dueDate);
    const today   = new Date(); today.setHours(0,0,0,0);
    const isOver  = due < today;
    const isToday = due.toDateString() === today.toDateString();
    const badge   = document.createElement('span');
    badge.style.cssText = `
      display:inline-block;font-size:11px;padding:1px 7px;border-radius:10px;margin-left:6px;
      font-weight:500;cursor:pointer;vertical-align:middle;
      background:${isOver?'#fee2e2':isToday?'#fef3c7':'var(--bg3)'};
      color:${isOver?'#dc2626':isToday?'#b45309':'var(--text-dim)'};
      border:1px solid ${isOver?'#fca5a5':isToday?'#fde68a':'var(--border)'};
    `;
    badge.textContent = (isOver ? '⚠ ' : '📅 ') + formatDateStr(node.dueDate);
    badge.title = 'Click to change due date';
    badge.addEventListener('click', e => { e.stopPropagation(); openDatePicker(node.id); });
    const textEl = ca.querySelector('.node-text');
    if (textEl) textEl.after(badge);
  }
  return el;
};


// ════════════════════════════════════════════════════
//  9. COMPLETED ITEMS TOGGLE
// ════════════════════════════════════════════════════
let _hideCompleted = false;

function applyCompletedVisibility() {
  document.querySelectorAll('.node-complete').forEach(el => {
    el.style.display = _hideCompleted ? 'none' : '';
  });
}

document.getElementById('btn-hide-completed').addEventListener('click', () => {
  _hideCompleted = !_hideCompleted;
  document.getElementById('btn-hide-completed').textContent = _hideCompleted ? '☑ Show done' : '☑ Hide done';
  applyCompletedVisibility();
  showStatus(_hideCompleted ? 'Completed items hidden' : 'All items shown');
});

// Re-apply after each render
const __origRenderOutline = window.renderOutline;
window.renderOutline = function() {
  __origRenderOutline();
  if (_hideCompleted) applyCompletedVisibility();
};


// ════════════════════════════════════════════════════
//  10. FOCUS / PRINT MODE
// ════════════════════════════════════════════════════
let _focusMode = false;

function toggleFocusMode() {
  _focusMode = !_focusMode;
  document.body.classList.toggle('focus-mode', _focusMode);
  document.getElementById('btn-focus').textContent = _focusMode ? '⊠ Exit focus' : '⊡ Focus';
  showStatus(_focusMode ? 'Focus mode — Esc to exit' : 'Focus mode off');
}

document.getElementById('btn-focus').addEventListener('click', toggleFocusMode);

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && _focusMode && !document.querySelector('.modal-overlay.open')) {
    e.preventDefault(); toggleFocusMode();
  }
});

document.head.appendChild(Object.assign(document.createElement('style'), { textContent: `
  body.focus-mode #topbar, body.focus-mode #hint-bar { display:none!important; }
  body.focus-mode #outline-wrap { padding:48px 80px 100px; max-width:740px; }
  body.focus-mode .node-actions, body.focus-mode .drag-handle { opacity:0!important; pointer-events:none; }
  @media print {
    #topbar,#hint-bar,.node-actions,.drag-handle,#select-rect,#format-bar,#ctx-menu,
    #starred-panel,#tag-panel { display:none!important; }
    .children.collapsed { display:block!important; }
  }
`}));


// ════════════════════════════════════════════════════
//  11. TAG PANEL
// ════════════════════════════════════════════════════
function openTagPanel() {
  const panel = document.getElementById('tag-panel');
  const list  = document.getElementById('tag-list');
  list.innerHTML = '';
  const tags     = getAllTags();
  const mentions = getAllMentions();

  if (!tags.length && !mentions.length) {
    list.innerHTML = '<div style="color:var(--text-dim);padding:20px;text-align:center;">No #tags or @mentions yet.<br><small>Type # or @ in any node</small></div>';
  } else {
    const mkSection = (label, items, trigger) => {
      const h = document.createElement('div');
      h.style.cssText = 'font-size:11px;font-weight:600;color:var(--text-muted);padding:8px 12px 4px;text-transform:uppercase;letter-spacing:.5px;';
      h.textContent = label; list.appendChild(h);
      items.forEach(t => {
        const el = document.createElement('div');
        el.style.cssText = 'padding:6px 12px;border-radius:6px;cursor:pointer;';
        const cls = trigger === '#' ? 'tag-chip' : 'mention-chip';
        el.innerHTML = `<span class="${cls}" data-value="${t}">${trigger}${t}</span>`;
        el.addEventListener('click', () => { filterByTagOrMention(trigger + t); closePanel('tag-panel'); });
        el.addEventListener('mouseenter', () => el.style.background = 'var(--bg3)');
        el.addEventListener('mouseleave', () => el.style.background = '');
        list.appendChild(el);
      });
    };
    if (tags.length)     mkSection('Tags',     tags,     '#');
    if (mentions.length) mkSection('Mentions', mentions, '@');
  }
  panel.classList.toggle('open');
}

document.getElementById('btn-tags').addEventListener('click', openTagPanel);


// ════════════════════════════════════════════════════
//  12. CONTEXT MENU ADDITIONS
// ════════════════════════════════════════════════════
(function() {
  const menu = document.getElementById('ctx-menu');
  const sep  = document.createElement('div'); sep.className = 'ctx-sep';
  menu.appendChild(sep);
  [
    ['star',   '⭐ Toggle star'],
    ['date',   '📅 Set due date'],
    ['mirror', '⟲ Create mirror here'],
  ].forEach(([action, label]) => {
    const item = document.createElement('div');
    item.className = 'ctx-item'; item.dataset.action = action;
    item.textContent = label;
    menu.appendChild(item);
  });
  // Unlink mirror — only shown when right-clicking a mirror
  const unlinkItem = document.createElement('div');
  unlinkItem.className = 'ctx-item danger'; unlinkItem.dataset.action = 'unlink-mirror';
  unlinkItem.textContent = '⟲✕ Unlink mirror';
  unlinkItem.style.display = 'none';
  menu.appendChild(unlinkItem);
})();

// Show/hide unlink item based on whether clicked node is a mirror
const __origShowCtx = window.showCtxMenu;
window.showCtxMenu = function(e, nodeId) {
  __origShowCtx(e, nodeId);
  const nodeEl  = document.querySelector(`.node[data-id="${nodeId}"]`);
  const isMirror = nodeEl?.dataset?.mirrorOf;
  document.querySelector('[data-action="unlink-mirror"]').style.display = isMirror ? '' : 'none';
  document.querySelector('[data-action="mirror"]').style.display        = isMirror ? 'none' : '';
};

document.getElementById('ctx-menu').addEventListener('click', e => {
  const item = e.target.closest('.ctx-item'); if (!item || !ctxTargetId) return;
  const node = findNode(ctxTargetId);
  if (item.dataset.action === 'star')         { if (node) toggleStar(ctxTargetId); }
  if (item.dataset.action === 'date')         { openDatePicker(ctxTargetId); }
  if (item.dataset.action === 'mirror')       { insertMirrorAfter(ctxTargetId, ctxTargetId); }
  if (item.dataset.action === 'delete-selected') { deleteSelectedNodes(); }
  if (item.dataset.action === 'unlink-mirror') {
    const nodeEl = document.querySelector(`.node[data-id="${ctxTargetId}"]`);
    if (nodeEl?.dataset?.mirrorOf) {
      if (confirm('Remove this mirror? The original is unaffected.')) deleteNode(ctxTargetId);
    }
  }
});

// ════════════════════════════════════════════════════
//  13. PANELS — close on outside click
// ════════════════════════════════════════════════════
function closePanel(id) {
  document.getElementById(id)?.classList.remove('open');
}

document.addEventListener('click', e => {
  ['starred-panel','tag-panel'].forEach(id => {
    const panel = document.getElementById(id);
    const btn   = document.getElementById(id === 'starred-panel' ? 'btn-starred' : 'btn-tags');
    if (panel && !panel.contains(e.target) && e.target !== btn && !btn?.contains(e.target)) {
      panel.classList.remove('open');
    }
  });
});

// ════════════════════════════════════════════════════
//  14. HELPER — deleteSelectedNodes (also used by ctx menu)
// ════════════════════════════════════════════════════
function deleteSelectedNodes() {
  if (!selectedIds.size) return;
  const count = selectedIds.size;
  snapshotForUndo();
  selectedIds.forEach(id => detachNode(id));
  selectedIds.clear();
  save(); renderOutline();
  showStatus(`Deleted ${count} node(s) — Ctrl+Z to undo`);
}
