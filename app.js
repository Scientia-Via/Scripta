// Scripta — single-file vanilla JS writing studio
(function(){
'use strict';

const uid = () => Math.random().toString(36).slice(2,10);

// --- State ---
let project = newProject();
let activeDocId = null;
let saveTimer = null;

function newProject(){
  return {
    version: 1,
    name: 'Neues Projekt',
    created: new Date().toISOString(),
    modified: new Date().toISOString(),
    folders: [
      { id: uid(), name: 'Manuskript', icon:'📖', open:true, docs: [] },
      { id: uid(), name: 'Personen',   icon:'👤', open:true, docs: [] },
      { id: uid(), name: 'Orte',       icon:'🗺️', open:false, docs: [] },
      { id: uid(), name: 'Notizen',    icon:'📝', open:false, docs: [] }
    ]
  };
}

function newDoc(title='Unbenannt'){
  return { id: uid(), title, content:'', summary:'', pinned:false, created:new Date().toISOString(), modified:new Date().toISOString() };
}

// --- DOM refs ---
const $ = (s) => document.querySelector(s);
const tree = $('#tree');
const editor = $('#editor');
const welcome = $('#welcome');
const docTitleRow = $('#docTitleRow');
const docTitle = $('#docTitle');
const docMeta = $('#docMeta');
const projName = $('#projName');
const refsList = $('#refsList');
const statusLeft = $('#statusLeft');

// --- Render tree ---
function renderTree(){
  tree.innerHTML = '';
  project.folders.forEach(folder => {
    const li = document.createElement('li');
    const head = document.createElement('div');
    head.className = 'tree-folder' + (folder.open ? ' open':'');
    head.innerHTML = `
      <span class="chev">▶</span>
      <span class="folder-icon">${folder.icon||'📁'}</span>
      <span class="name"></span>
      <span class="actions">
        <button class="mini-btn" data-act="add" title="Dokument">+</button>
        <button class="mini-btn" data-act="rename" title="Umbenennen">✎</button>
        <button class="mini-btn" data-act="del" title="Löschen">×</button>
      </span>`;
    head.querySelector('.name').textContent = folder.name;
    head.onclick = (e) => {
      if(e.target.closest('.actions')) return;
      folder.open = !folder.open;
      renderTree();
    };
    head.querySelector('[data-act=add]').onclick = (e)=>{e.stopPropagation(); addDoc(folder.id);};
    head.querySelector('[data-act=rename]').onclick = (e)=>{e.stopPropagation(); renameFolder(folder.id);};
    head.querySelector('[data-act=del]').onclick = (e)=>{e.stopPropagation(); delFolder(folder.id);};
    li.appendChild(head);

    const sub = document.createElement('ul');
    sub.className = 'tree-children';
    folder.docs.forEach(doc => {
      const d = document.createElement('li');
      d.className = 'tree-doc' + (doc.id === activeDocId ? ' active':'');
      d.innerHTML = `
        <span class="dot"></span>
        <span class="name" style="flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"></span>
        <span class="actions">
          <button class="mini-btn" data-act="rename" title="Umbenennen">✎</button>
          <button class="mini-btn" data-act="del" title="Löschen">×</button>
        </span>`;
      d.querySelector('.name').textContent = doc.title;
      d.onclick = (e) => { if(e.target.closest('.actions')) return; openDoc(doc.id); };
      d.querySelector('[data-act=rename]').onclick = (e)=>{e.stopPropagation(); renameDoc(folder.id, doc.id);};
      d.querySelector('[data-act=del]').onclick = (e)=>{e.stopPropagation(); delDoc(folder.id, doc.id);};
      sub.appendChild(d);
    });
    li.appendChild(sub);
    tree.appendChild(li);
  });
}

// --- Folder/Doc operations ---
function addFolder(){
  prompt2('Neuer Ordner', [
    {key:'name', label:'Name', value:'Neuer Ordner'},
    {key:'icon', label:'Icon (Emoji)', value:'📁'}
  ], (v) => {
    project.folders.push({ id:uid(), name:v.name||'Ordner', icon:v.icon||'📁', open:true, docs:[] });
    touch(); renderTree();
  });
}
function renameFolder(id){
  const f = project.folders.find(x=>x.id===id); if(!f) return;
  prompt2('Ordner umbenennen', [
    {key:'name', label:'Name', value:f.name},
    {key:'icon', label:'Icon', value:f.icon}
  ], (v)=>{ f.name=v.name; f.icon=v.icon||'📁'; touch(); renderTree(); });
}
function delFolder(id){
  const f = project.folders.find(x=>x.id===id); if(!f) return;
  if(!confirm(`Ordner "${f.name}" inkl. ${f.docs.length} Dokument(e) löschen?`)) return;
  project.folders = project.folders.filter(x=>x.id!==id);
  if(activeDocId && !findDoc(activeDocId)) closeDoc();
  touch(); renderTree();
}
function addDoc(folderId){
  const f = project.folders.find(x=>x.id===folderId);
  if(!f){ // no folder picked: pick first
    if(!project.folders.length){ addFolder(); return; }
    return addDoc(project.folders[0].id);
  }
  f.open = true;
  const d = newDoc('Neues Dokument');
  f.docs.push(d);
  touch(); renderTree(); openDoc(d.id);
  setTimeout(()=>docTitle.focus(),50);
}
function renameDoc(folderId, docId){
  const f = project.folders.find(x=>x.id===folderId); if(!f) return;
  const d = f.docs.find(x=>x.id===docId); if(!d) return;
  prompt2('Dokument umbenennen',[{key:'title',label:'Titel',value:d.title}],(v)=>{
    d.title=v.title||'Unbenannt'; touch(); renderTree();
    if(activeDocId===docId) docTitle.value=d.title;
  });
}
function delDoc(folderId, docId){
  const f = project.folders.find(x=>x.id===folderId); if(!f) return;
  const d = f.docs.find(x=>x.id===docId); if(!d) return;
  if(!confirm(`Dokument "${d.title}" löschen?`)) return;
  f.docs = f.docs.filter(x=>x.id!==docId);
  if(activeDocId===docId) closeDoc();
  touch(); renderTree();
}
function findDoc(id){
  for(const f of project.folders){
    for(const d of f.docs) if(d.id===id) return {folder:f, doc:d};
  }
  return null;
}

// --- Editor open/save ---
function openDoc(id){
  saveCurrent();
  const found = findDoc(id); if(!found) return;
  activeDocId = id;
  welcome.style.display = 'none';
  editor.style.display = 'block';
  docTitleRow.style.display = 'flex';
  docTitle.value = found.doc.title;
  editor.innerHTML = found.doc.content || '<p><br></p>';
  renderTree();
  updateMeta();
  updateRefs();
  status('Dokument geöffnet: ' + found.doc.title);
}
function closeDoc(){
  activeDocId = null;
  editor.style.display='none';
  docTitleRow.style.display='none';
  welcome.style.display='flex';
  renderTree();
}
function saveCurrent(){
  if(!activeDocId) return;
  const f = findDoc(activeDocId); if(!f) return;
  f.doc.content = editor.innerHTML;
  f.doc.title = docTitle.value || 'Unbenannt';
  f.doc.modified = new Date().toISOString();
  // simple summary: first 240 chars text
  f.doc.summary = (editor.innerText||'').trim().slice(0,240);
  touch();
}
function touch(){
  project.modified = new Date().toISOString();
  project.name = projName.value || project.name;
  clearTimeout(saveTimer);
  saveTimer = setTimeout(()=>{ try{ localStorage.setItem('scripta:auto', JSON.stringify(project)); status('Automatisch gespeichert'); }catch(e){} }, 800);
}

function updateMeta(){
  const text = editor.innerText || '';
  const words = (text.trim().match(/\S+/g)||[]).length;
  const chars = text.length;
  docMeta.textContent = `${words} Wörter · ${chars} Zeichen`;
}

// --- Toolbar commands ---
document.querySelectorAll('.tb-btn[data-cmd]').forEach(btn=>{
  btn.addEventListener('mousedown', e=>e.preventDefault());
  btn.addEventListener('click', () => {
    document.execCommand(btn.dataset.cmd, false, null);
    editor.focus();
    updateToolbarState();
  });
});
$('#blockType').addEventListener('change', e=>{
  document.execCommand('formatBlock', false, e.target.value);
  editor.focus();
});
$('#fontFamily').addEventListener('change', e=>{
  document.execCommand('fontName', false, e.target.value);
  editor.focus();
});
$('#fontSize').addEventListener('change', e=>{
  document.execCommand('fontSize', false, e.target.value);
  editor.focus();
});
$('#foreColor').addEventListener('input', e=>{
  document.execCommand('foreColor', false, e.target.value);
});
$('#hiliteColor').addEventListener('input', e=>{
  document.execCommand('hiliteColor', false, e.target.value) || document.execCommand('backColor', false, e.target.value);
});
$('#insLink').onclick = () => {
  const url = prompt('URL eingeben:', 'https://');
  if(url) document.execCommand('createLink', false, url);
};
$('#insImg').onclick = () => {
  const url = prompt('Bild-URL:', 'https://');
  if(url) document.execCommand('insertImage', false, url);
};
$('#insHr').onclick = () => document.execCommand('insertHorizontalRule');
$('#insTable').onclick = () => {
  const r = parseInt(prompt('Zeilen:','3'),10); const c = parseInt(prompt('Spalten:','3'),10);
  if(!r||!c) return;
  let h='<table>';
  for(let i=0;i<r;i++){ h+='<tr>'; for(let j=0;j<c;j++) h+='<td>&nbsp;</td>'; h+='</tr>';}
  h+='</table><p><br></p>';
  document.execCommand('insertHTML', false, h);
};
$('#printBtn').onclick = () => {
  const w = window.open('','_blank');
  w.document.write(`<html><head><title>${docTitle.value}</title><style>body{font-family:Georgia,serif;max-width:800px;margin:40px auto;padding:20px;line-height:1.7}h1,h2,h3{font-family:Inter,sans-serif}blockquote{border-left:4px solid #7c5cff;padding:6px 14px;background:#f4f4ff}table{border-collapse:collapse}td,th{border:1px solid #999;padding:6px 10px}</style></head><body><h1>${escapeHtml(docTitle.value)}</h1>${editor.innerHTML}</body></html>`);
  w.document.close(); setTimeout(()=>w.print(),300);
};
$('#findBtn').onclick = () => {
  const q = prompt('Suchen:');
  if(!q) return;
  if(window.find){ window.find(q); } else { status('Browser-Suche nicht verfügbar — nutze Strg+F'); }
};

function updateToolbarState(){
  document.querySelectorAll('.tb-btn[data-cmd]').forEach(b=>{
    try{
      if(document.queryCommandState(b.dataset.cmd)) b.classList.add('active');
      else b.classList.remove('active');
    }catch(e){}
  });
}

// --- Editor events ---
editor.addEventListener('input', () => {
  if(!activeDocId) return;
  saveCurrent();
  updateMeta();
  if($('#autoRefs').checked) updateRefs();
});
editor.addEventListener('keyup', updateToolbarState);
editor.addEventListener('mouseup', updateToolbarState);
docTitle.addEventListener('input', () => {
  saveCurrent(); renderTree();
});

// --- Reference info panel ---
function allRefDocs(){
  // Reference items = all docs in folders NOT named 'Manuskript' (case-insensitive),
  // plus all pinned docs everywhere.
  const items = [];
  for(const f of project.folders){
    const isManuscript = /manuskript|manuscript/i.test(f.name);
    for(const d of f.docs){
      if(d.id === activeDocId) continue;
      if(!isManuscript || d.pinned) items.push({folder:f, doc:d});
    }
  }
  return items;
}
function updateRefs(){
  refsList.innerHTML = '';
  const items = allRefDocs();
  if(!items.length){
    refsList.innerHTML = '<div class="empty-state">Erstelle Dokumente in Ordnern wie <b>Personen</b> oder <b>Orte</b>. Sie erscheinen hier automatisch und werden im Manuskript erkannt.</div>';
    return;
  }
  const text = (editor.innerText||'').toLowerCase();
  const auto = $('#autoRefs').checked;
  const matched = [];
  const others = [];
  for(const it of items){
    const t = it.doc.title.toLowerCase();
    const hit = t.length>2 && text.includes(t);
    if(auto && hit) matched.push(it); else others.push(it);
  }
  const ordered = [...matched, ...others];
  for(const it of ordered){
    const isHit = matched.includes(it);
    const card = document.createElement('div');
    card.className = 'info-card';
    card.style.borderColor = isHit ? 'var(--accent)' : 'var(--border)';
    card.innerHTML = `
      <div class="ic-head">
        <span class="ic-title"></span>
        <span class="ic-folder"></span>
      </div>
      <div class="ic-body collapsed"></div>
      <div style="display:flex;justify-content:space-between;margin-top:6px;gap:6px">
        <button class="mini-btn" data-act="open">Öffnen</button>
        <button class="mini-btn" data-act="toggle">Mehr</button>
      </div>`;
    card.querySelector('.ic-title').textContent = (isHit?'● ':'') + it.doc.title;
    card.querySelector('.ic-folder').textContent = it.folder.icon+' '+it.folder.name;
    card.querySelector('.ic-body').textContent = it.doc.summary || 'Keine Notizen.';
    card.querySelector('[data-act=open]').onclick = () => openDoc(it.doc.id);
    card.querySelector('[data-act=toggle]').onclick = (e) => {
      const b = card.querySelector('.ic-body');
      b.classList.toggle('collapsed');
      e.target.textContent = b.classList.contains('collapsed') ? 'Mehr' : 'Weniger';
    };
    refsList.appendChild(card);
  }
}
$('#refreshRefs').onclick = updateRefs;
$('#autoRefs').onchange = updateRefs;

// --- Save/Load .scripta ---
function exportProject(){
  saveCurrent();
  project.name = projName.value || project.name;
  const blob = new Blob([JSON.stringify(project,null,2)], {type:'application/json'});
  const a = document.createElement('a');
  const safeName = (project.name||'projekt').replace(/[^a-z0-9_\-äöüß ]/gi,'').trim() || 'projekt';
  a.href = URL.createObjectURL(blob);
  a.download = safeName + '.scripta';
  document.body.appendChild(a); a.click();
  setTimeout(()=>{URL.revokeObjectURL(a.href); a.remove();}, 100);
  status('Projekt heruntergeladen: ' + a.download);
}
function loadProject(file){
  const r = new FileReader();
  r.onload = () => {
    try{
      const data = JSON.parse(r.result);
      if(!data.folders) throw new Error('Ungültige Datei');
      project = data;
      projName.value = project.name||'';
      activeDocId = null;
      closeDoc();
      renderTree();
      updateRefs();
      status('Projekt geladen: ' + (project.name||'')); 
    }catch(e){ alert('Fehler beim Laden: '+e.message); }
  };
  r.readAsText(file);
}

$('#fileInput').addEventListener('change', e => {
  const f = e.target.files[0]; if(f) loadProject(f);
  e.target.value='';
});

// --- Top nav ---
$('#navNew').onclick = (e)=>{e.preventDefault(); if(confirm('Neues Projekt? Ungesicherte Änderungen gehen verloren.')){ project=newProject(); projName.value=project.name; closeDoc(); renderTree(); updateRefs(); status('Neues Projekt erstellt'); }};
$('#navLoad').onclick = (e)=>{e.preventDefault(); $('#fileInput').click();};
$('#navSave').onclick = (e)=>{e.preventDefault(); exportProject();};
$('#navExport').onclick = (e)=>{e.preventDefault(); $('#printBtn').click();};
$('#welcomeNew').onclick = ()=>addDoc(project.folders[0]?.id);
$('#welcomeLoad').onclick = ()=>$('#fileInput').click();
$('#addFolderBtn').onclick = addFolder;
$('#addDocBtn').onclick = ()=>addDoc(project.folders[0]?.id);
projName.addEventListener('input', touch);

// --- Mobile tabs ---
document.querySelectorAll('.mobile-tabs button').forEach(b=>{
  b.onclick = () => {
    document.querySelectorAll('.mobile-tabs button').forEach(x=>x.classList.remove('active'));
    b.classList.add('active');
    document.querySelectorAll('[data-mpane]').forEach(p=>{
      p.classList.toggle('mobile-active', p.dataset.mpane === b.dataset.mtab);
    });
  };
});
// trigger initial mobile state
document.querySelector('.mobile-tabs button.active').click();

// --- Menu (mobile) ---
$('#menuBtn').onclick = () => $('#topnav').classList.toggle('open');

// --- Modal helper ---
function prompt2(title, fields, onOk){
  const back = $('#modalBack');
  $('#modalTitle').textContent = title;
  const c = $('#modalContent'); c.innerHTML='';
  const inputs = {};
  fields.forEach(f=>{
    const l=document.createElement('label'); l.textContent=f.label; c.appendChild(l);
    const i=document.createElement('input'); i.value=f.value||''; c.appendChild(i);
    inputs[f.key]=i;
  });
  back.classList.add('open');
  setTimeout(()=>fields[0] && inputs[fields[0].key].focus(),50);
  const close = ()=>back.classList.remove('open');
  $('#modalCancel').onclick = close;
  $('#modalOk').onclick = ()=>{
    const v={}; for(const k in inputs) v[k]=inputs[k].value;
    close(); onOk(v);
  };
}

// --- Keyboard shortcuts ---
document.addEventListener('keydown', (e)=>{
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='s'){ e.preventDefault(); exportProject(); }
  if((e.ctrlKey||e.metaKey) && e.key.toLowerCase()==='o'){ e.preventDefault(); $('#fileInput').click(); }
  if((e.ctrlKey||e.metaKey) && e.shiftKey && e.key.toLowerCase()==='n'){ e.preventDefault(); addDoc(project.folders[0]?.id); }
});

// --- Init: try restore auto-save ---
try{
  const saved = localStorage.getItem('scripta:auto');
  if(saved){
    const data = JSON.parse(saved);
    if(data && data.folders){ project = data; }
  }
}catch(e){}
projName.value = project.name;
renderTree();
updateRefs();

function escapeHtml(s){return (s||'').replace(/[&<>"']/g, m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));}
function status(msg){ statusLeft.textContent = msg; }

status('Bereit · Strg+S speichert, Strg+O lädt');
})();
