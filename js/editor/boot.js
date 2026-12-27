/* Studio start-up: Home card, recent files, "Open in Editor" on results, desktop window hooks. */
(function(){
  const S=window.Studio,h=S.h,D=window.desktop||null;let recent=[];
  if(D){document.body.classList.add('desk-app');if(D.platform==='darwin')document.body.classList.add('desk-mac');document.body.append(h('div',{class:'desk-drag'}));}
  function card(){
    const c=h('section',{class:'pcs-start','aria-label':'Open a PDF'},S.icon('edittext'),h('h1',{},'Open a PDF to edit it'),h('p',{},'Change text, sign, comment, fill in forms, redact and reorder pages.'),h('button',{type:'button',class:'pcs-open',onclick:()=>S.cmd.open().catch(S.fail)},'Open PDF'),h('small',{},'or drop files here'));
    c.ondragover=e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();e.stopPropagation();c.classList.add('over');}};c.ondragleave=e=>{if(!c.contains(e.relatedTarget))c.classList.remove('over');};
    c.ondrop=e=>{e.preventDefault();e.stopPropagation();c.classList.remove('over');(async()=>{for(const f of [...e.dataTransfer.files]){const p=D&&D.pathOf(f);if(p&&/\.pdf$/i.test(p))await S.openPath(p);else await S.openFile(f);}})().catch(S.fail);};return c;
  }
  const folder=p=>{const l=String(p||'').split(/[\\/]/);l.pop();return l.pop()||'';};
  window.__studioHome=function(shell){
    const open=S.docs.map(d=>({name:d.name,note:S.dirty(d)?'Open, not saved':'Open now',on:true,go:()=>{S.show();S.activate(d);}})),paths=S.docs.map(d=>d.path);
    const list=open.concat(recent.filter(r=>!paths.includes(r.path)).map(r=>({name:r.name,note:folder(r.path),title:r.path,go:()=>S.openPath(r.path).catch(S.fail)}))).slice(0,6);
    shell.append(h('div',{class:'pcs-home'+(list.length?'':' solo')},card(),list.length?h('section',{class:'pcs-rec'},h('h2',{},'Recent documents'),list.map(r=>h('button',{type:'button',title:r.title||r.name,class:r.on?'on':'',onclick:r.go},S.icon('pages'),h('span',{},h('b',{},r.name),h('small',{},r.note))))):null));
  };
  /* older tool pages that the editor does better point to it */
  [['editpdf','The editor can also change text that is already in the PDF.'],['annotate','In the editor, marks stay editable after you save.'],['redact','The editor removes only the marked text and keeps the rest searchable.'],['fillform','In the editor, you type straight into the fields on the page.'],['organize','In the editor, you can reorder pages and undo every step.']].forEach(([id,t])=>{
    const d=document.querySelector('#'+id+' .desc');if(d)d.after(h('div',{class:'pcs-tip'},h('span',{},t),h('button',{type:'button',onclick:()=>S.cmd.open().catch(S.fail)},'Open in editor')));});
  const redraw=()=>{if(!S.visible()&&!document.body.classList.contains('in-tool')&&window.__amiyoFilesChanged)window.__amiyoFilesChanged();};
  S.on('hidden',()=>{if(D)D.recent().then(l=>{recent=l;redraw();}).catch(()=>{});else redraw();});
  if(D)D.recent().then(l=>{recent=l;redraw();}).catch(()=>{});
  /* leaving for a tool always reveals the tool */
  document.getElementById('tabs').addEventListener('click',e=>{if(e.target.closest('[data-panel]'))S.hide();},true);
  window.__studioOpen=(blob,name)=>S.openFile(new File([blob],name,{type:'application/pdf'})).catch(S.fail);
  redraw();if(D)D.ready();
})();
