// ══════════════════════════════════════════════════════
//  FlowList v3  –  full-featured local outliner
// ══════════════════════════════════════════════════════

// ── DATA ─────────────────────────────────────────────
let data = { id:'root', text:'FlowList', note:'', children:[], collapsed:false, complete:false, embeds:[] };
let zoomStack=[], currentRoot=data, zoomLevel=1, baseFontSize=15;
let ctxTargetId=null, activeImportTab='opml', activeEmbedTab='url';
let saveTimer=null, allExpanded=false;
let dragId=null, dropTargetId=null, dropPosition=null;
let selectedIds = new Set();
let savedSelection = null; // for format bar
let currentTheme = 'light';
window.toggleModifier = 'ctrl';
window.rangeModifier = 'shift';

// ── STORAGE ───────────────────────────────────────────
const STORAGE_KEY = 'flowlist_data_v3';
const SETTINGS_KEY = 'flowlist_settings_v1';

function save() {
  const payload = JSON.stringify(data);
  try {
    if (typeof chrome!=='undefined'&&chrome.storage) chrome.storage.local.set({[STORAGE_KEY]:payload});
    else localStorage.setItem(STORAGE_KEY, payload);
  } catch(e) { localStorage.setItem(STORAGE_KEY, payload); }
  showStatus('Saved');
}

function loadData(cb) {
  try {
    if (typeof chrome!=='undefined'&&chrome.storage) {
      chrome.storage.local.get([STORAGE_KEY,SETTINGS_KEY],(res)=>{
        if(res[STORAGE_KEY]){data=JSON.parse(res[STORAGE_KEY]);currentRoot=data;}
        if(res[SETTINGS_KEY]) applySettings(JSON.parse(res[SETTINGS_KEY]));
        cb();
      });
    } else {
      const d=localStorage.getItem(STORAGE_KEY); if(d){data=JSON.parse(d);currentRoot=data;}
      const s=localStorage.getItem(SETTINGS_KEY); if(s) applySettings(JSON.parse(s));
      cb();
    }
  } catch(e){cb();}
}

function saveSettings(s) {
  const payload=JSON.stringify(s);
  try{if(typeof chrome!=='undefined'&&chrome.storage)chrome.storage.local.set({[SETTINGS_KEY]:payload});else localStorage.setItem(SETTINGS_KEY,payload);}catch(e){localStorage.setItem(SETTINGS_KEY,payload);}
}

function applySettings(s) {
  if(s.theme) setTheme(s.theme,false);
  if(s.fontSize) {
    baseFontSize=s.fontSize;
    updateFontSize();
    try{document.getElementById('font-size-slider').value=baseFontSize;document.getElementById('font-size-val').textContent=baseFontSize+'px';}catch(e){}
  }
  // Only re-apply custom colors if theme is actually custom
  if(s.theme==='custom' && s.customColors) applyCustomColors(s.customColors);
  if(s.toggleModifier) {
    window.toggleModifier = s.toggleModifier;
    try{document.getElementById('setting-toggle-mod').value=s.toggleModifier;}catch(e){}
  }
  if(s.rangeModifier) {
    window.rangeModifier = s.rangeModifier;
    try{document.getElementById('setting-range-mod').value=s.rangeModifier;}catch(e){}
  }
}

function scheduleSave(){clearTimeout(saveTimer);saveTimer=setTimeout(save,600);}

// ── UTILS ─────────────────────────────────────────────
function uid(){return Math.random().toString(36).slice(2,10)+Date.now().toString(36);}
function makeNode(text=''){return{id:uid(),text,note:'',children:[],collapsed:false,complete:false,embeds:[]};}

function findNode(id,node=data){
  if(node.id===id)return node;
  for(const c of node.children){const r=findNode(id,c);if(r)return r;}
  return null;
}
function findParent(id,node=data,parent=null){
  if(node.id===id)return parent;
  for(const c of node.children){const r=findParent(id,c,node);if(r!==undefined)return r;}
  return undefined;
}
function siblingIndex(id,parent){return parent.children.findIndex(c=>c.id===id);}
function detachNode(id){
  const parent=findParent(id)||(currentRoot.children.find(c=>c.id===id)?currentRoot:null);
  if(!parent)return null;
  const idx=siblingIndex(id,parent);
  if(idx<0)return null;
  return parent.children.splice(idx,1)[0];
}
function isDescendant(anc,childId){
  if(!anc)return false;
  if(anc.id===childId)return true;
  return anc.children.some(c=>isDescendant(c,childId));
}

// ── RENDER ────────────────────────────────────────────
function render(){renderBreadcrumb();renderZoomTitle();renderOutline();}

function renderBreadcrumb(){
  const bc=document.getElementById('breadcrumb');bc.innerHTML='';
  [{id:'root',text:'Home'},...zoomStack].forEach((crumb,i,arr)=>{
    if(i>0){const sep=document.createElement('span');sep.className='bc-sep';sep.textContent='›';bc.appendChild(sep);}
    const el=document.createElement('span');
    el.className='bc-item'+(i===arr.length-1?' bc-current':'');
    el.textContent=crumb.text||'Untitled';
    if(i<arr.length-1)el.addEventListener('click',()=>zoomToIndex(i-1));
    bc.appendChild(el);
  });
}

function renderZoomTitle(){
  const el=document.getElementById('zoom-title');
  if(!zoomStack.length){el.style.display='none';}
  else{el.style.display='block';el.textContent=currentRoot.text||'';el.dataset.nodeId=currentRoot.id;}
}

function renderOutline(){
  const container=document.getElementById('outline');
  container.innerHTML='';
  (currentRoot.children||[]).forEach(child=>container.appendChild(buildNodeEl(child,0)));
  applyZoomStyle();
  setupRootDropZone();
}

// ── BUILD NODE ─────────────────────────────────────────
function buildNodeEl(node,depth){
  const wrapper=document.createElement('div');
  wrapper.className='node'+(node.complete?' node-complete':'');
  wrapper.dataset.id=node.id;
  if(selectedIds.has(node.id)) wrapper.classList.add('selected');

  const nrw=document.createElement('div'); nrw.className='nrw';

  const row=document.createElement('div'); row.className='node-row';

  // left
  const nodeLeft=document.createElement('div'); nodeLeft.className='node-left';

  const dragHandle=document.createElement('div');
  dragHandle.className='drag-handle';
  dragHandle.innerHTML='⠿';
  dragHandle.title='Drag to move';
  dragHandle.draggable=true;
  dragHandle.addEventListener('dragstart',(e)=>startDrag(e,node.id,wrapper));
  dragHandle.addEventListener('dragend',()=>endDrag());

  const colBtn=document.createElement('button');
  colBtn.className='collapse-btn'+(node.collapsed?' collapsed':'')+(node.children.length?' visible':'');
  colBtn.textContent='▾'; colBtn.title=node.collapsed?'Expand':'Collapse';
  colBtn.addEventListener('click',(e)=>{e.stopPropagation();toggleCollapse(node.id);});

  const bullet=document.createElement('div');
  bullet.className='bullet'; bullet.title='Zoom in';
  bullet.addEventListener('click',(e)=>{e.stopPropagation();zoomInto(node.id);});

  nodeLeft.appendChild(dragHandle);
  nodeLeft.appendChild(colBtn);
  nodeLeft.appendChild(bullet);

  // content
  const contentArea=document.createElement('div'); contentArea.className='content-area';

  const textEl=document.createElement('div');
  textEl.className='node-text';
  textEl.contentEditable='true';
  textEl.dataset.id=node.id;
  textEl.dataset.placeholder='Type here…';
  textEl.spellcheck=true;
  // Set innerHTML so bold/italic/etc persist
  textEl.innerHTML=node.text||'';

  textEl.addEventListener('input',()=>{
    node.text=textEl.innerHTML;
    scheduleSave();
    updateBreadcrumbText(node);
    // auto-delete empty node on backspace handled in keydown
  });
  textEl.addEventListener('keydown',(e)=>handleKeydown(e,node));
  textEl.addEventListener('focus',()=>{
    row.classList.add('focused-row');
    window.lastActiveNodeId = node.id;
  });
  textEl.addEventListener('blur',()=>{row.classList.remove('focused-row');});
  textEl.addEventListener('contextmenu',(e)=>{e.preventDefault();showCtxMenu(e,node.id);});
  textEl.addEventListener('mouseup',()=>showFormatBar());
  textEl.addEventListener('keyup',()=>showFormatBar());
  // click clears multi-selection unless modifier active
  textEl.addEventListener('mousedown',(e)=>{
    const toggleMod = window.toggleModifier || 'ctrl';
    const rangeMod = window.rangeModifier || 'shift';
    function checkModifier(ev, mod) {
      if (mod === 'ctrl') return ev.ctrlKey || ev.metaKey;
      if (mod === 'alt') return ev.altKey;
      if (mod === 'shift') return ev.shiftKey;
      return false;
    }
    if(!checkModifier(e, rangeMod) && !checkModifier(e, toggleMod)) clearSelection();
  });

  contentArea.appendChild(textEl);

  // note
  const noteEl=document.createElement('div');
  noteEl.className='note-text'; noteEl.contentEditable='true';
  noteEl.dataset.noteid=node.id;
  noteEl.innerHTML=node.note||'';
  noteEl.style.display=node.note?'':'none';
  noteEl.addEventListener('input',()=>{node.note=noteEl.innerHTML;scheduleSave();});
  contentArea.appendChild(noteEl);

  // embeds
  (node.embeds||[]).forEach(embed=>contentArea.appendChild(buildEmbed(embed)));

  // actions
  const actions=document.createElement('div'); actions.className='node-actions';
  function makeAct(icon,cls,title,fn){
    const btn=document.createElement('button');
    btn.className='act-btn '+cls; btn.innerHTML=icon; btn.title=title;
    btn.addEventListener('click',(e)=>{e.stopPropagation();fn();});
    return btn;
  }
  actions.appendChild(makeAct('+','add-s','Add sibling (Enter)',()=>addSibling(node.id)));
  actions.appendChild(makeAct('⤷','add-c','Add child (Tab)',()=>addChild(node.id)));
  actions.appendChild(makeAct('✕','del','Delete',()=>deleteNode(node.id)));

  row.appendChild(nodeLeft);
  row.appendChild(contentArea);
  row.appendChild(actions);

  nrw.appendChild(row);
  setupDropTarget(nrw,node.id,wrapper);
  wrapper.appendChild(nrw);

  const childrenEl=document.createElement('div');
  childrenEl.className='children'+(node.collapsed?' collapsed':'');
  (node.children||[]).forEach(child=>childrenEl.appendChild(buildNodeEl(child,depth+1)));
  wrapper.appendChild(childrenEl);

  return wrapper;
}

function buildEmbed(embed){
  const wrap=document.createElement('div'); wrap.className='embed-wrap';
  if(embed.type==='youtube'){
    const d=document.createElement('div'); d.className='embed-yt';
    const f=document.createElement('iframe');
    f.src=`https://www.youtube.com/embed/${embed.videoId}`; f.height='315';
    f.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture';
    f.allowFullscreen=true; d.appendChild(f); wrap.appendChild(d);
  } else if(embed.type==='image'){
    const img=document.createElement('img'); img.className='embed-img';
    img.src=embed.url; img.alt='Image';
    img.addEventListener('click',()=>showImageViewer(embed.url));
    wrap.appendChild(img);
  } else if(embed.type==='link'){
    const a=document.createElement('a'); a.className='embed-link';
    a.href=embed.url; a.target='_blank'; a.rel='noopener';
    a.innerHTML='🔗 '+(embed.title||embed.url); wrap.appendChild(a);
  }
  return wrap;
}

// ── FORMATTING ────────────────────────────────────────
const formatBar = document.getElementById('format-bar');
let formatBarSel = null;

function showFormatBar(){
  const sel=window.getSelection();
  if(!sel||sel.isCollapsed||!sel.toString().trim()){hideFormatBar();return;}
  // check selection is inside outline
  const range=sel.getRangeAt(0);
  const container=range.commonAncestorContainer;
  if(!document.getElementById('outline').contains(container)){hideFormatBar();return;}
  formatBarSel=sel.getRangeAt(0).cloneRange();
  const rect=range.getBoundingClientRect();
  formatBar.style.left=Math.max(8,rect.left+rect.width/2-formatBar.offsetWidth/2)+'px';
  formatBar.style.top=(rect.top-44+window.scrollY)+'px';
  formatBar.classList.add('show');
}

function hideFormatBar(){formatBar.classList.remove('show');}

document.getElementById('format-bar').addEventListener('mousedown',(e)=>{
  e.preventDefault(); // don't lose selection
  const cmd=e.target.closest('[data-cmd]');
  if(!cmd)return;
  applyFormat(cmd.dataset.cmd);
});

function applyFormat(cmd){
  const sel=window.getSelection();
  if(!sel||sel.isCollapsed)return;
  if(cmd==='bold') document.execCommand('bold',false,null);
  else if(cmd==='italic') document.execCommand('italic',false,null);
  else if(cmd==='h1') wrapSelection('h1');
  else if(cmd==='h2') wrapSelection('h2');
  else if(cmd==='hl-y') highlightSelection('hl-y');
  else if(cmd==='hl-g') highlightSelection('hl-g');
  else if(cmd==='hl-p') highlightSelection('hl-p');
  else if(cmd==='link') openLinkModal();
  else if(cmd==='clear') document.execCommand('removeFormat',false,null);
  // save
  const textEl=sel.anchorNode?.closest?.('.node-text');
  if(textEl){const nid=textEl.dataset.id;const n=findNode(nid);if(n){n.text=textEl.innerHTML;scheduleSave();}}
  hideFormatBar();
}

function wrapSelection(tag){
  const sel=window.getSelection(); if(!sel||sel.isCollapsed)return;
  const range=sel.getRangeAt(0);
  const el=document.createElement(tag);
  try{range.surroundContents(el);}catch(e){
    // fallback
    const frag=range.extractContents(); el.appendChild(frag); range.insertNode(el);
  }
}

function highlightSelection(cls){
  const sel=window.getSelection(); if(!sel||sel.isCollapsed)return;
  const range=sel.getRangeAt(0);
  const mark=document.createElement('mark'); mark.className=cls;
  try{range.surroundContents(mark);}catch(e){const frag=range.extractContents();mark.appendChild(frag);range.insertNode(mark);}
}

// link modal
let savedLinkRange=null;
function openLinkModal(){
  const sel=window.getSelection();
  if(sel&&!sel.isCollapsed) savedLinkRange=sel.getRangeAt(0).cloneRange();
  document.getElementById('link-url').value='';
  openModal('modal-link');
  setTimeout(()=>document.getElementById('link-url').focus(),100);
}
document.getElementById('do-link').addEventListener('click',()=>{
  const url=document.getElementById('link-url').value.trim(); if(!url)return;
  if(savedLinkRange){
    const sel=window.getSelection(); sel.removeAllRanges(); sel.addRange(savedLinkRange);
    document.execCommand('createLink',false,url);
    // save
    const textEl=savedLinkRange.commonAncestorContainer?.closest?.('.node-text')
      || document.querySelector('.node-text:focus');
    if(textEl){const n=findNode(textEl.dataset.id);if(n){n.text=textEl.innerHTML;scheduleSave();}}
  }
  closeModal('modal-link');
  hideFormatBar();
});

// keyboard shortcuts for format + collapse
document.addEventListener('keydown',(e)=>{
  if((e.ctrlKey||e.metaKey)&&!e.shiftKey){
    if(e.key==='b'){e.preventDefault();applyFormat('bold');}
    if(e.key==='i'){e.preventDefault();applyFormat('italic');}
    if(e.key==='k'){e.preventDefault();openLinkModal();}
    if(e.key==='='){e.preventDefault();zoomLevel=Math.min(2,+(zoomLevel+0.1).toFixed(1));applyZoomStyle();}
    if(e.key==='-'){e.preventDefault();zoomLevel=Math.max(0.5,+(zoomLevel-0.1).toFixed(1));applyZoomStyle();}
    // Ctrl+. = toggle collapse on focused node
    if(e.key==='.'){
      e.preventDefault();
      const focused=document.activeElement?.closest('.node-text');
      if(focused){const nid=focused.dataset.id;const n=findNode(nid);if(n&&n.children.length)toggleCollapse(nid);}
    }
  }
  // Escape = zoom out one level
  if(e.key==='Escape'&&!e.target.closest('.modal-overlay')){
    if(zoomStack.length>0){e.preventDefault();zoomToIndex(zoomStack.length-2);}
  }
});

document.addEventListener('mousedown',(e)=>{
  if(!formatBar.contains(e.target)) hideFormatBar();
});

// Multi-select handled in features.js

function clearSelection(){
  selectedIds.clear();
  document.querySelectorAll('.node.selected').forEach(el=>el.classList.remove('selected'));
}

// ── DRAG & DROP ───────────────────────────────────────
function startDrag(e,nodeId,wrapperEl){
  dragId=nodeId; wrapperEl.classList.add('dragging');
  e.dataTransfer.effectAllowed='move'; e.dataTransfer.setData('text/plain',nodeId);
}

function endDrag(){
  dragId=null;
  document.querySelectorAll('.node').forEach(el=>el.classList.remove('dragging','drop-above','drop-below','drop-child'));
  document.getElementById('root-drop-zone').classList.remove('active');
  dropTargetId=null; dropPosition=null;
}

function setupDropTarget(rowEl,nodeId,wrapperEl){
  rowEl.addEventListener('dragover',(e)=>{
    if(!dragId||dragId===nodeId)return;
    const dragNode=findNode(dragId);
    if(isDescendant(dragNode,nodeId))return;
    e.preventDefault(); e.dataTransfer.dropEffect='move';
    document.querySelectorAll('.node').forEach(el=>el.classList.remove('drop-above','drop-below','drop-child'));
    const rect=rowEl.getBoundingClientRect();
    const y=e.clientY-rect.top, h=rect.height;
    dropTargetId=nodeId;
    if(y<h*0.3){dropPosition='above';wrapperEl.classList.add('drop-above');}
    else if(y>h*0.7){dropPosition='below';wrapperEl.classList.add('drop-below');}
    else{dropPosition='child';wrapperEl.classList.add('drop-child');}
  });
  rowEl.addEventListener('dragleave',(e)=>{if(!rowEl.contains(e.relatedTarget))wrapperEl.classList.remove('drop-above','drop-below','drop-child');});
  rowEl.addEventListener('drop',(e)=>{
    e.preventDefault();
    if(!dragId||dragId===nodeId)return;
    const dn=findNode(dragId); if(!dn||isDescendant(dn,nodeId))return;
    performDrop(dragId,nodeId,dropPosition||'below');
  });
}

function setupRootDropZone(){
  const zone=document.getElementById('root-drop-zone');
  zone.addEventListener('dragover',(e)=>{if(!dragId)return;e.preventDefault();zone.classList.add('active');});
  zone.addEventListener('dragleave',()=>zone.classList.remove('active'));
  zone.addEventListener('drop',(e)=>{
    e.preventDefault(); zone.classList.remove('active');
    if(!dragId)return;
    const moved=detachNode(dragId);
    if(moved){currentRoot.children.push(moved);scheduleSave();renderOutline();showStatus('Moved');}
  });
}

function performDrop(movedId,targetId,position){
  const moved=detachNode(movedId); if(!moved)return;
  if(position==='child'){
    const t=findNode(targetId); if(t){t.children.unshift(moved);t.collapsed=false;}
  } else {
    const parent=findParent(targetId)||(currentRoot.children.find(c=>c.id===targetId)?currentRoot:null);
    if(!parent){currentRoot.children.push(moved);}
    else{const idx=siblingIndex(targetId,parent);parent.children.splice(position==='above'?idx:idx+1,0,moved);}
  }
  scheduleSave(); renderOutline(); showStatus('Moved');
}

// ── NODE OPS ──────────────────────────────────────────
function addSibling(nodeId){
  const parent=findParent(nodeId)||currentRoot;
  const idx=siblingIndex(nodeId,parent);
  const n=makeNode(''); parent.children.splice(idx+1,0,n);
  scheduleSave(); renderOutline(); focusNode(n.id);
}

function addChild(nodeId){
  const node=findNode(nodeId); if(!node)return;
  const child=makeNode(''); node.children.push(child); node.collapsed=false;
  scheduleSave(); renderOutline(); focusNode(child.id);
}

function deleteNode(nodeId){
  const parent=findParent(nodeId)||currentRoot;
  const idx=siblingIndex(nodeId,parent); if(idx<0)return;
  parent.children.splice(idx,1);
  scheduleSave(); renderOutline();
  const neighbour=parent.children[Math.max(0,idx-1)];
  if(neighbour)focusNode(neighbour.id);
  showStatus('Deleted');
}

// ── KEYBOARD ──────────────────────────────────────────
function splitNodeAtCaret(node, textEl) {
  const sel = window.getSelection();
  if (!sel.rangeCount) {
    addSibling(node.id);
    return;
  }
  const range = sel.getRangeAt(0);
  if (!textEl.contains(range.commonAncestorContainer)) {
    addSibling(node.id);
    return;
  }

  const afterRange = document.createRange();
  afterRange.selectNodeContents(textEl);
  afterRange.setStart(range.endContainer, range.endOffset);
  const frag = afterRange.extractContents();

  const tempDiv = document.createElement('div');
  tempDiv.appendChild(frag);
  let afterHtml = tempDiv.innerHTML;
  let beforeHtml = textEl.innerHTML;

  if (beforeHtml === '<br>') beforeHtml = '';
  if (afterHtml === '<br>') afterHtml = '';

  node.text = beforeHtml;
  textEl.innerHTML = beforeHtml;

  const parent = findParent(node.id) || currentRoot;
  const idx = siblingIndex(node.id, parent);
  const n = makeNode(afterHtml);
  parent.children.splice(idx + 1, 0, n);

  scheduleSave();
  renderOutline();

  setTimeout(() => {
    const el = document.querySelector(`[data-id="${n.id}"].node-text`);
    if (el) {
      el.focus();
      const r = document.createRange();
      r.setStart(el, 0);
      r.collapse(true);
      const s = window.getSelection();
      s.removeAllRanges();
      s.addRange(r);
    }
  }, 30);
}

// ── KEYBOARD ──────────────────────────────────────────
function handleKeydown(e,node){
  const parent=findParent(node.id)||currentRoot;
  const idx=siblingIndex(node.id,parent);
  const textEl=e.target;

  if(e.key==='Enter'&&!e.shiftKey){
    e.preventDefault();
    splitNodeAtCaret(node, textEl);
    return;
  }

  if(e.key==='Tab'&&!e.shiftKey){
    e.preventDefault();
    if(idx>0){
      const prev=parent.children[idx-1];
      parent.children.splice(idx,1); prev.children.push(node); prev.collapsed=false;
      scheduleSave(); renderOutline(); focusNode(node.id);
    }
    return;
  }

  if(e.key==='Tab'&&e.shiftKey){
    e.preventDefault();
    const gp=findParent(parent.id)||(parent===currentRoot?null:currentRoot);
    if(parent!==currentRoot&&gp!==null){
      const pi=siblingIndex(parent.id,gp||currentRoot);
      parent.children.splice(idx,1); (gp||currentRoot).children.splice(pi+1,0,node);
      scheduleSave(); renderOutline(); focusNode(node.id);
    }
    return;
  }

  // Paste multiple lines → create multiple nodes
  // (handled via paste event below)

  if(e.key==='Backspace'){
    // if node text is empty (no html content meaningful), delete node
    const plain=(textEl.textContent||'').trim();
    if(plain===''){
      e.preventDefault();
      deleteNode(node.id); return;
    }
  }

  if(e.key==='ArrowUp'&&e.altKey){
    e.preventDefault();
    if(idx>0){[parent.children[idx-1],parent.children[idx]]=[parent.children[idx],parent.children[idx-1]];scheduleSave();renderOutline();focusNode(node.id);}
    return;
  }
  if(e.key==='ArrowDown'&&e.altKey){
    e.preventDefault();
    if(idx<parent.children.length-1){[parent.children[idx],parent.children[idx+1]]=[parent.children[idx+1],parent.children[idx]];scheduleSave();renderOutline();focusNode(node.id);}
    return;
  }

  if(e.key==='ArrowUp'&&!e.altKey){const p=getPrevVisible(node.id);if(p){e.preventDefault();focusNode(p);}}
  if(e.key==='ArrowDown'&&!e.altKey){const nx=getNextVisible(node.id);if(nx){e.preventDefault();focusNode(nx);}}
}

// ── PASTE: multi-line → multi-nodes ───────────────────
document.getElementById('outline').addEventListener('paste',(e)=>{
  const textEl=e.target.closest('.node-text');
  if(!textEl)return;
  const plain=e.clipboardData.getData('text/plain');
  if(!plain.includes('\n')){
    // single line: let browser handle normally but strip HTML
    e.preventDefault();
    document.execCommand('insertText',false,plain);
    const nodeId=textEl.dataset.id;
    const node=findNode(nodeId); if(node){node.text=textEl.innerHTML;scheduleSave();}
    return;
  }
  e.preventDefault();
  const nodeId=textEl.dataset.id;
  const parent=findParent(nodeId)||currentRoot;
  const idx=siblingIndex(nodeId,parent);
  const parsed=parsePlainText(plain);
  parent.children.splice(idx+1,0,...parsed);
  scheduleSave(); renderOutline();
  if(parsed.length)focusNode(parsed[parsed.length-1].id);
  showStatus(`Pasted ${parsed.length} nodes`);
});

// ── FOCUS / CARET ─────────────────────────────────────
function focusNode(id){
  setTimeout(()=>{
    const el=document.querySelector(`[data-id="${id}"].node-text`);
    if(el){el.focus();placeCaretAtEnd(el);}
  },20);
}
function placeCaretAtEnd(el){
  const r=document.createRange(),s=window.getSelection();
  r.selectNodeContents(el);r.collapse(false);s.removeAllRanges();s.addRange(r);
}
function getVisibleOrder(root=currentRoot){
  const order=[];
  function walk(n){order.push(n.id);if(!n.collapsed)n.children.forEach(walk);}
  root.children.forEach(walk); return order;
}
function getPrevVisible(id){const o=getVisibleOrder(),i=o.indexOf(id);return i>0?o[i-1]:null;}
function getNextVisible(id){const o=getVisibleOrder(),i=o.indexOf(id);return i>=0&&i<o.length-1?o[i+1]:null;}

// ── ZOOM ──────────────────────────────────────────────
function zoomInto(id){
  const node=findNode(id);if(!node)return;
  zoomStack.push({id:node.id,text:node.text});currentRoot=node;
  if(!node.children.length)node.children.push(makeNode(''));
  render();
}
function zoomToIndex(si){
  if(si<0){zoomStack=[];currentRoot=data;}
  else{const t=zoomStack[si];zoomStack=zoomStack.slice(0,si+1);currentRoot=findNode(t.id)||data;}
  render();
}
function updateBreadcrumbText(node){
  const c=zoomStack.find(z=>z.id===node.id);if(c){c.text=node.text||node.text;renderBreadcrumb();}
}

// ── FONT / TEXT ZOOM ──────────────────────────────────
function applyZoomStyle(){
  document.documentElement.style.setProperty('--zoom',zoomLevel);
  document.getElementById('zoom-val').textContent=Math.round(zoomLevel*100)+'%';
}
function updateFontSize(){
  document.documentElement.style.fontSize=baseFontSize+'px';
}

document.getElementById('zoom-in').addEventListener('click',()=>{zoomLevel=Math.min(2,+(zoomLevel+0.1).toFixed(1));applyZoomStyle();});
document.getElementById('zoom-out').addEventListener('click',()=>{zoomLevel=Math.max(0.5,+(zoomLevel-0.1).toFixed(1));applyZoomStyle();});

// ── COLLAPSE ──────────────────────────────────────────
function toggleCollapse(id){const n=findNode(id);if(!n)return;n.collapsed=!n.collapsed;scheduleSave();renderOutline();}

document.getElementById('btn-expand-all').addEventListener('click',()=>{
  allExpanded=!allExpanded;
  function sc(n,v){n.collapsed=v;n.children.forEach(c=>sc(c,v));}
  sc(currentRoot,!allExpanded); scheduleSave(); renderOutline();
  document.getElementById('btn-expand-all').textContent=allExpanded?'↕ Collapse':'↕ All';
});

// ── CTX MENU ──────────────────────────────────────────
function showCtxMenu(e,nodeId){
  ctxTargetId=nodeId;
  const menu=document.getElementById('ctx-menu');
  menu.style.left=e.clientX+'px'; menu.style.top=e.clientY+'px';
  menu.classList.add('open');
  // show/hide "delete selected" item
  document.querySelector('[data-action="delete-selected"]').style.display=selectedIds.size>0?'':'none';
  requestAnimationFrame(()=>{
    const r=menu.getBoundingClientRect();
    if(r.right>window.innerWidth)menu.style.left=(e.clientX-r.width)+'px';
    if(r.bottom>window.innerHeight)menu.style.top=(e.clientY-r.height)+'px';
  });
}
document.addEventListener('click',()=>document.getElementById('ctx-menu').classList.remove('open'));
document.getElementById('ctx-menu').addEventListener('click',(e)=>{
  const item=e.target.closest('.ctx-item');if(!item||!ctxTargetId)return;
  const action=item.dataset.action,node=findNode(ctxTargetId);if(!node)return;
  if(action==='zoom')zoomInto(ctxTargetId);
  if(action==='add-sibling')addSibling(ctxTargetId);
  if(action==='add-child')addChild(ctxTargetId);
  if(action==='add-note'){
    node.note=node.note||' ';scheduleSave();renderOutline();
    setTimeout(()=>{const el=document.querySelector(`[data-noteid="${ctxTargetId}"]`);if(el){el.style.display='';el.focus();}},30);
  }
  if(action==='embed')openEmbedModal(ctxTargetId);
  if(action==='complete'){node.complete=!node.complete;scheduleSave();renderOutline();}
  if(action==='delete')deleteNode(ctxTargetId);
  if(action==='delete-selected')deleteSelectedNodes();
});

// ── EMBED ─────────────────────────────────────────────
let embedTargetId=null;
function openEmbedModal(nodeId){embedTargetId=nodeId;document.getElementById('embed-input').value='';openModal('modal-embed');}

document.getElementById('do-embed').addEventListener('click',()=>{
  const url=document.getElementById('embed-input').value.trim();if(!url)return;
  const node=findNode(embedTargetId);if(!node)return;
  if(!node.embeds)node.embeds=[];
  if(activeEmbedTab==='yt'){const id=extractYouTubeId(url);if(id)node.embeds.push({type:'youtube',videoId:id});else alert('Cannot extract YouTube ID');}
  else if(activeEmbedTab==='img')node.embeds.push({type:'image',url});
  else node.embeds.push({type:'link',url,title:url});
  scheduleSave();renderOutline();closeModal('modal-embed');
});

function extractYouTubeId(url){
  const pats=[/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/,/youtube\.com\/shorts\/([a-zA-Z0-9_-]{11})/];
  for(const p of pats){const m=url.match(p);if(m)return m[1];}return null;
}

// ── SEARCH ────────────────────────────────────────────
// Search handled in features.js

// ── IMPORT ────────────────────────────────────────────
document.getElementById('btn-import').addEventListener('click',()=>openModal('modal-import'));
document.getElementById('import-file-btn').addEventListener('click',()=>document.getElementById('import-file').click());
document.getElementById('import-file').addEventListener('change',(e)=>{
  const f=e.target.files[0];if(!f)return;
  const r=new FileReader();r.onload=(ev)=>document.getElementById('import-text').value=ev.target.result;r.readAsText(f);
});
document.getElementById('do-import').addEventListener('click',()=>{
  const text=document.getElementById('import-text').value.trim();if(!text)return;
  let imported;
  try{if(activeImportTab==='opml')imported=parseOPML(text);else if(activeImportTab==='json')imported=parseJSON(text);else imported=parsePlainText(text);}
  catch(er){alert('Parse error: '+er.message);return;}
  if(imported&&imported.length){currentRoot.children.push(...imported);scheduleSave();renderOutline();closeModal('modal-import');showStatus('Imported '+imported.length+' nodes');}
});

function parseOPML(xml){
  const doc=new DOMParser().parseFromString(xml,'text/xml');
  function po(el){const n=makeNode(el.getAttribute('text')||'');n.note=el.getAttribute('_note')||'';Array.from(el.children).filter(c=>c.tagName==='outline').forEach(c=>n.children.push(po(c)));return n;}
  const body=doc.querySelector('body');if(!body)throw new Error('No OPML body');
  return Array.from(body.children).filter(c=>c.tagName==='outline').map(po);
}
function parsePlainText(text){
  const lines=text.split('\n'),root=[],stack=[{children:root,depth:-1}];
  lines.forEach(line=>{
    if(!line.trim())return;
    const depth=line.match(/^(\s*)/)[1].length;
    const n=makeNode(line.trim().replace(/^[-*•]\s*/,''));
    while(stack.length>1&&stack[stack.length-1].depth>=depth)stack.pop();
    stack[stack.length-1].children.push(n);stack.push({children:n.children,depth});
  });return root;
}
function parseJSON(text){const p=JSON.parse(text);if(Array.isArray(p))return p;if(p.children)return p.children;return[p];}

// ── EXPORT ────────────────────────────────────────────
document.getElementById('btn-export').addEventListener('click',()=>{updateExportPreview();openModal('modal-export');});
document.getElementById('export-fmt').addEventListener('change',updateExportPreview);
document.getElementById('export-scope').addEventListener('change',updateExportPreview);
function updateExportPreview(){
  const fmt=document.getElementById('export-fmt').value;
  const scope=document.getElementById('export-scope').value;
  const rootNode = scope === 'current' ? currentRoot : data;
  let c='';
  if(fmt==='opml')c=toOPML(rootNode);
  else if(fmt==='txt')c=toPlainText(rootNode.children,0);
  else if(fmt==='markdown')c=toMarkdown(rootNode.children,0);
  else c=JSON.stringify(rootNode,null,2);
  document.getElementById('export-preview').value=c;
}
function toOPML(root){
  function n2o(n,d){const ind='  '.repeat(d+2);const t=(n.text||'').replace(/<[^>]*>/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');const nt=(n.note||'').replace(/<[^>]*>/g,'').replace(/&/g,'&amp;').replace(/"/g,'&quot;');const a=`text="${t}"`+(nt?` _note="${nt}"`:'');if(!n.children.length)return`${ind}<outline ${a}/>`;return`${ind}<outline ${a}>\n${n.children.map(c=>n2o(c,d+1)).join('\n')}\n${ind}</outline>`;}
  return`<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>FlowList Export</title></head>\n  <body>\n${root.children.map(c=>n2o(c,0)).join('\n')}\n  </body>\n</opml>`;
}
function stripHtml(h){const d=document.createElement('div');d.innerHTML=h;return d.textContent||'';}
function toPlainText(nodes,d){return nodes.map(n=>('  '.repeat(d)+'• '+stripHtml(n.text||''))+(n.children.length?'\n'+toPlainText(n.children,d+1):'')).join('\n');}
function toMarkdown(nodes,d){return nodes.map(n=>((d===0?'# ':'  '.repeat(d-1)+'- ')+stripHtml(n.text||''))+(n.children.length?'\n'+toMarkdown(n.children,d+1):'')).join('\n');}

document.getElementById('export-copy').addEventListener('click',()=>{navigator.clipboard.writeText(document.getElementById('export-preview').value);showStatus('Copied!');});
document.getElementById('export-download').addEventListener('click',()=>{
  const fmt=document.getElementById('export-fmt').value;const ext={opml:'opml',txt:'txt',markdown:'md',json:'json'}[fmt];
  const blob=new Blob([document.getElementById('export-preview').value],{type:'text/plain'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`flowlist-export.${ext}`;a.click();URL.revokeObjectURL(a.href);showStatus('Downloaded!');
});

// ── THEMES ────────────────────────────────────────────
// Every CSS var that custom mode can override — must be wiped when switching to a preset
const CUSTOM_VARS=['--bg','--bg2','--bg3','--border','--border2',
  '--text','--text-dim','--text-muted','--accent','--accent-h','--accent2','--accent3',
  '--bullet','--bullet-h','--drag-line','--handle-bg','--toolbar-text','--selection-bg'];

function clearCustomVars(){
  CUSTOM_VARS.forEach(v=>document.documentElement.style.removeProperty(v));
}

function setTheme(theme, persist=true){
  currentTheme=theme;
  // ① wipe any previously set inline overrides so preset CSS vars take full effect
  clearCustomVars();
  // ② set data-theme ('light' and 'custom' both use the base :root vars)
  const attr = (theme==='dark'||theme==='gold') ? theme : '';
  document.documentElement.setAttribute('data-theme', attr);
  // ③ update swatch active state
  document.querySelectorAll('.theme-swatch').forEach(s=>s.classList.toggle('active',s.dataset.theme===theme));
  // ④ show/hide custom color pickers
  document.getElementById('custom-colors').style.display=theme==='custom'?'block':'none';
  if(persist) saveCurrentSettings();
}

function applyCustomColors(colors){
  // Applied on top of the light base (custom theme = light + overrides)
  const root=document.documentElement;
  if(colors.bg){
    root.style.setProperty('--bg',colors.bg);
    root.style.setProperty('--bg2',colors.bg);
    root.style.setProperty('--bg3',colors.bg);
  }
  if(colors.text){
    root.style.setProperty('--text',colors.text);
    root.style.setProperty('--text-dim',colors.text+'99');
    root.style.setProperty('--text-muted',colors.text+'44');
    root.style.setProperty('--toolbar-text',colors.text+'cc');
  }
  if(colors.accent){
    root.style.setProperty('--accent',colors.accent);
    root.style.setProperty('--accent-h',colors.accent);
    root.style.setProperty('--bullet-h',colors.accent);
    root.style.setProperty('--drag-line',colors.accent);
    root.style.setProperty('--selection-bg',colors.accent+'22');
  }
  try{
    if(colors.bg)   document.getElementById('cc-bg').value=colors.bg;
    if(colors.text) document.getElementById('cc-text').value=colors.text;
    if(colors.accent)document.getElementById('cc-accent').value=colors.accent;
  }catch(e){}
}

// ── SETTINGS ──────────────────────────────────────────
document.getElementById('btn-settings').addEventListener('click',()=>openModal('modal-settings'));

document.querySelectorAll('.theme-swatch').forEach(sw=>{
  sw.addEventListener('click',()=>setTheme(sw.dataset.theme));
});

const fontSlider=document.getElementById('font-size-slider');
const fontVal=document.getElementById('font-size-val');
fontSlider.addEventListener('input',()=>{
  baseFontSize=parseInt(fontSlider.value);
  fontVal.textContent=baseFontSize+'px';
  updateFontSize();
});

['cc-bg','cc-text','cc-accent'].forEach(id=>{
  document.getElementById(id).addEventListener('input',()=>{
    if(currentTheme==='custom'){
      applyCustomColors({
        bg:document.getElementById('cc-bg').value,
        text:document.getElementById('cc-text').value,
        accent:document.getElementById('cc-accent').value
      });
    }
  });
});

document.getElementById('save-settings').addEventListener('click',()=>{
  saveCurrentSettings(); closeModal('modal-settings'); showStatus('Settings saved');
});

function saveCurrentSettings(){
  const s={
    theme:currentTheme, fontSize:baseFontSize,
    customColors:currentTheme==='custom'?{
      bg:document.getElementById('cc-bg').value,
      text:document.getElementById('cc-text').value,
      accent:document.getElementById('cc-accent').value
    }:null,
    toggleModifier: document.getElementById('setting-toggle-mod').value,
    rangeModifier: document.getElementById('setting-range-mod').value
  };
  window.toggleModifier = s.toggleModifier;
  window.rangeModifier = s.rangeModifier;
  saveSettings(s);
}

// settings tab switcher
document.querySelectorAll('#modal-settings .tab').forEach(tab=>{
  tab.addEventListener('click',()=>{
    document.querySelectorAll('#modal-settings .tab').forEach(t=>t.classList.remove('active'));
    tab.classList.add('active');
    document.getElementById('settings-appearance').style.display=tab.dataset.tab==='appearance'?'':'none';
    document.getElementById('settings-shortcuts').style.display=tab.dataset.tab==='shortcuts'?'':'none';
  });
});

// ── IMPORT TAB SWITCHERS ──────────────────────────────
document.querySelectorAll('#modal-import .tab').forEach(tab=>{
  tab.addEventListener('click',()=>{document.querySelectorAll('#modal-import .tab').forEach(t=>t.classList.remove('active'));tab.classList.add('active');activeImportTab=tab.dataset.tab;});
});
document.querySelectorAll('#modal-embed .tab').forEach(tab=>{
  tab.addEventListener('click',()=>{
    document.querySelectorAll('#modal-embed .tab').forEach(t=>t.classList.remove('active'));tab.classList.add('active');activeEmbedTab=tab.dataset.tab;
    document.getElementById('embed-label').textContent={url:'URL:',yt:'YouTube URL:',img:'Image URL:'}[activeEmbedTab];
    document.getElementById('embed-input').placeholder={url:'https://example.com',yt:'https://youtube.com/watch?v=…',img:'https://example.com/image.png'}[activeEmbedTab];
  });
});

// ── MODALS ────────────────────────────────────────────
function openModal(id){document.getElementById(id).classList.add('open');}
function closeModal(id){document.getElementById(id).classList.remove('open');}
document.querySelectorAll('.modal-overlay').forEach(o=>o.addEventListener('click',(e)=>{if(e.target===o)o.classList.remove('open');}));

// ── IMAGE VIEWER ──────────────────────────────────────
function showImageViewer(url){document.getElementById('img-viewer-img').src=url;document.getElementById('img-viewer').classList.add('open');}
document.getElementById('img-viewer').addEventListener('click',()=>document.getElementById('img-viewer').classList.remove('open'));

// ── STATUS ────────────────────────────────────────────
let statusTimer;
function showStatus(msg){
  const el=document.getElementById('status');el.textContent=msg;el.classList.add('show');
  clearTimeout(statusTimer);statusTimer=setTimeout(()=>el.classList.remove('show'),2000);
}

// ── ZOOM TITLE EDIT ───────────────────────────────────
document.getElementById('zoom-title').addEventListener('input',(e)=>{
  if(currentRoot&&currentRoot!==data){currentRoot.text=e.target.textContent;const c=zoomStack[zoomStack.length-1];if(c)c.text=currentRoot.text;renderBreadcrumb();scheduleSave();}
});

// ── INIT ──────────────────────────────────────────────
function ensureRoot(){if(!data.children.length)data.children.push(makeNode(''));}

loadData(()=>{
  ensureRoot();render();
  const el=document.querySelector('.node-text');
  if(el&&!(el.textContent||'').trim())el.focus();
});
