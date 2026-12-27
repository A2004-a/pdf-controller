/* Studio API: a small JSON-only surface used by the MCP server (and scripts).
   Pages are 1-based. Coordinates are points from the top-left corner of the page as it is displayed. */
(function(){
  const S=window.Studio,V=S.view,L=S.lay;
  const need=()=>{if(!S.active)throw new Error('No document is open. Open one first.');return S.active;};
  const page=n=>{const d=need(),p=d.state.pages[n-1];if(!Number.isInteger(n)||!p)throw new Error('Page '+n+' does not exist. The document has '+d.state.pages.length+' page(s).');return p;};
  const r1=v=>Math.round(v*10)/10,box=(g,r)=>{const v=S.rectToView(g,r);return {x:r1(v[0]),y:r1(v[1]),width:r1(v[2]-v[0]),height:r1(v[3]-v[1])};};
  const pagesOf=l=>{const d=need();if(l==null||l==='all')return d.state.pages.map((_,i)=>i+1);const o=[];String(Array.isArray(l)?l.join(','):l).split(',').forEach(t=>{const m=/^\s*(\d+)\s*(?:-\s*(\d+)\s*)?$/.exec(t);if(!m)throw new Error('Could not read the page list "'+l+'". Use for example "1-3,5".');for(let i=+m[1];i<=+(m[2]||m[1]);i++){page(i);o.push(i);}});return [...new Set(o)];};
  const col=(c,d)=>{if(c===undefined)return d;if(c===null||c==='none')return null;if(/^#[0-9a-f]{6}$/i.test(c))return c;const x=document.createElement('canvas').getContext('2d');x.fillStyle='#010203';x.fillStyle=c;if(x.fillStyle==='#010203')throw new Error('Unknown color "'+c+'". Use a hex value like #d92d20.');return x.fillStyle;};
  const TYPES=['text','highlight','underline','strike','squiggly','redact','rect','ellipse','line','arrow','ink','note','image','stamp'];
  function describe(o,g){const b={id:o.id,type:o.type==='textedit'?'edited_text':o.type,...box(g,S.boxOf(o))};if(o.text)b.text=o.text;if(o.orig)b.original=o.orig;if(o.comment)b.comment=o.comment;if(o.quote)b.quote=o.quote;const c=o.color||o.stroke;if(c)b.color=c;return b;}
  async function make(a,out){
    if(!TYPES.includes(a.type))throw new Error('Unknown item type "'+a.type+'". Use one of: '+TYPES.join(', '));
    const def=S.def[a.type]||{};
    if(a.find!=null){
      if(!['highlight','underline','strike','squiggly','redact','rect','note'].includes(a.type))throw new Error('"find" works with highlight, underline, strike, squiggly, redact, rect and note.');
      const hits=await S.search(String(a.find),{regex:!!a.regex,matchCase:!!a.matchCase,pages:a.page||a.pages?pagesOf(a.pages||a.page):null});
      if(!hits.length){if(a.optional){out.missing=(out.missing||[]).concat(a.name||a.find);return;}throw new Error('No text matching "'+a.find+'" was found.');}
      hits.forEach(h=>{const g=S.geo(S.active.state.pages[h.page-1]),b=Object.assign({id:S.id(),time:Date.now(),type:a.type},def,style(a,def)),q=h.quad;
        if(a.type==='rect')b.r=[q[0]-2,q[1]-2,q[2]+2,q[3]+2];else if(a.type==='note'){b.p=[q[2]+4,q[3]];b.text=a.text||a.comment||'';}else{b.quads=[q];b.rot=g.rot;}out.push([h.pid,b]);});return;
    }
    const p=page(a.page),g=S.geo(p),o=Object.assign({id:S.id(),time:Date.now(),type:a.type},def,style(a,def)),num=(k,d)=>{const v=a[k]==null?d:+a[k];if(!isFinite(v))throw new Error('"'+k+'" is required for '+a.type+'.');return v;};
    const R=(w,h)=>S.rectToPdf(g,[num('x'),num('y'),num('x')+num('width',w),num('y')+num('height',h)]);
    switch(a.type){
      case 'text':{if(!a.text)throw new Error('"text" is required.');o.text=String(a.text);o.rot=g.rot;const w=a.width!=null?+a.width:Math.min(g.w-num('x')-10,Math.max(...o.text.split('\n').map(t=>S.measure(o,t)))+3);o.auto=a.width==null;o.r=S.rectToPdf(g,[num('x'),num('y'),num('x')+Math.max(12,w),num('y')+o.size*1.4]);o.r=S.fitText(o);break;}
      case 'highlight':case 'underline':case 'strike':case 'squiggly':case 'redact':o.quads=[R()];o.rot=g.rot;break;
      case 'rect':case 'ellipse':o.r=R();break;
      case 'line':case 'arrow':{const s=S.toPdf(g,num('x'),num('y')),e=S.toPdf(g,num('x2'),num('y2'));o.p=[...s,...e];break;}
      case 'ink':if(!Array.isArray(a.points)||a.points.length<2)throw new Error('"points" needs at least 2 [x,y] pairs.');o.paths=[a.points.flatMap(q=>S.toPdf(g,+(q.x==null?q[0]:q.x),+(q.y==null?q[1]:q.y)))];break;
      case 'note':o.p=S.toPdf(g,num('x'),num('y'));o.text=a.text||a.comment||'';break;
      case 'stamp':case 'image':{let id;if(a.type==='stamp')id=await S.stamp(a.text||'APPROVED',col(a.color,'#d92d20'),a.date===true?new Date().toLocaleDateString():a.date||null);else{if(!a.dataBase64)throw new Error('An image file is required.');const b=atob(a.dataBase64),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);id=await S.addImage(new Blob([u]));}
        const im=S.active.images[id],w=a.width!=null?+a.width:a.height!=null?a.height*im.w/im.h:Math.min(g.w*.35,im.w*.75);o.img=id;o.rot=g.rot;o.r=R(w,w*im.h/im.w);break;}
    }
    out.push([p.id,o]);
  }
  function style(a,def){const o={};if(a.color!==undefined&&!('stroke' in def))o.color=col(a.color);if('stroke' in def){if(a.color!==undefined)o.stroke=col(a.color);if(a.fill!==undefined)o.fill=col(a.fill);}if(a.background!==undefined)o.bg=col(a.background);
    [['size','size'],['strokeWidth','width'],['opacity','opacity'],['font','font'],['bold','bold'],['italic','italic'],['align','align'],['comment','comment'],['author','author']].forEach(([f,t])=>{if(a[f]!==undefined)o[t]=a[f];});if(o.font&&!['sans','serif','mono'].includes(o.font))throw new Error('font must be sans, serif or mono.');return o;}
  const commitAll=(list,label)=>{const ob=Object.assign({},need().state.objects);list.forEach(([pid,o])=>{ob[pid]=(ob[pid]||[]).concat(o);});S.commit(label,{objects:ob});};
  async function fields(){const d=need(),pdf=d.pdfs.get(d.main),out=new Map();for(let i=0;i<d.state.pages.length;i++){const p=d.state.pages[i];if(p.src!==d.main)continue;const g=S.geo(p);for(const a of await (await pdf.getPage(p.index+1)).getAnnotations()){if(a.subtype!=='Widget'||!a.fieldName||a.pushButton)continue;const has=a.fieldName in d.state.form,f=out.get(a.fieldName)||{name:a.fieldName,type:a.fieldType==='Tx'?'text':a.fieldType==='Ch'?'choice':a.radioButton?'radio':a.checkBox?'checkbox':a.fieldType==='Sig'?'signature':'other',page:i+1,value:has?d.state.form[a.fieldName]:a.fieldValue};if(a.options&&a.options.length)f.options=a.options.map(o=>o.exportValue);if(a.radioButton)(f.options=f.options||[]).push(a.buttonValue);if(a.readOnly)f.readOnly=true;if(!out.has(a.fieldName))Object.assign(f,box(g,a.rect));out.set(a.fieldName,f);}}return [...out.values()];}

  /* An assistant cannot answer the password window, so use the given password or fail at once. */
  async function withPassword(pw,job){
    const old=S.askPassword;S.askPassword=again=>{if(again)throw new Error('That password did not work.');if(!pw)throw new Error('This PDF is locked. Pass its "password".');return pw;};
    try{return await job();}finally{S.askPassword=old;}
  }
  const A=S.api={
    status(){const d=S.active;return {open:S.docs.map(x=>({id:x.id,name:x.name,path:x.path,pages:x.state.pages.length,unsaved:S.dirty(x),active:x===d})),editorVisible:S.visible()};},
    async open(a){if(a.path&&window.desktop){await withPassword(a.password,()=>S.openPath(a.path));return A.info();}throw new Error('Opening by path needs the desktop app.');},
    async openData(b64,name,pw){const b=atob(b64),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);await withPassword(pw,()=>S.openBytes(u,name));return A.info();},
    activate(a){const d=S.docs.find(x=>x.id===a.id||x.name===a.id);if(!d)throw new Error('That document is not open.');S.show();S.activate(d);return A.info();},
    async close(a){const d=need();if(S.dirty(d)&&!a.discard)throw new Error('"'+d.name+'" has unsaved changes. Save it, or pass discard:true to drop them.');await S.close(d,true);return A.status();},
    async info(){const d=need(),f=await fields();return {id:d.id,name:d.name,path:d.path,pages:d.state.pages.map((p,i)=>{const g=S.geo(p);return {page:i+1,width:r1(g.w),height:r1(g.h),items:S.objs(p.id).length||undefined};}).slice(0,200),pageCount:d.state.pages.length,formFields:f.length,signed:d.signed,wasEncrypted:d.encrypted,readOnly:d.readonly||undefined,unsaved:S.dirty(d),undo:d.undo.map(u=>u.label).slice(-10)};},
    async text(a){const d=need(),out=[];let n=0;for(const i of pagesOf(a.pages)){const p=d.state.pages[i-1],g=S.geo(p),ls=await S.linesNow(p,true);const l=a.positions?ls.map(x=>({text:x.text,...box(g,x.r),size:r1(x.size)})):ls.map(x=>x.text).join('\n');n+=a.positions?JSON.stringify(l).length:l.length;out.push({page:i,[a.positions?'lines':'text']:l});if(n>(a.maxChars||60000)){out.push({note:'Stopped at page '+i+' to keep the answer short. Ask for later pages with "pages".'});break;}}const blank=out.filter(x=>x.text===''||x.lines&&!x.lines.length).map(x=>x.page);if(blank.length)out.push({note:'No text on page '+blank.join(', ')+'. If it is a scan, run pdf_ocr on the file first.'});return out;},
    async search(a){const h=await S.search(a.query,{regex:a.regex,matchCase:a.matchCase,pages:a.pages?pagesOf(a.pages):null});return {count:h.length,matches:h.slice(0,a.limit||100).map(x=>({page:x.page,text:x.text,context:x.ctx.join(''),...box(S.geo(S.active.state.pages[x.page-1]),x.quad)}))};},
    async add(a){need();const items=a.items||[a],out=[];for(const i of items)await make(i,out);if(out.length)commitAll(out,a.label||(out.length===1?'Add '+out[0][1].type:'Add '+out.length+' items'));return {added:out.map(([pid,o])=>{const i=S.active.state.pages.findIndex(p=>p.id===pid);return {page:i+1,...describe(o,S.geo(S.active.state.pages[i]))};}),missing:out.missing};},
    /* One undo step. The place is worked out from each page's own size and rotation. */
    async pageNumbers(a){
      const d=need(),list=pagesOf(a.pages),first=a.start==null?1:+a.start,size=a.size||10,m=a.margin==null?28:+a.margin,f=a.format||'{page} / {total}',[v,h]=(a.position||'bottom-center').split('-'),out=[];
      if(!/\{page\}/.test(f))throw new Error('"format" must contain {page}, for example "{page} / {total}".');
      const total=first+list.length-1;
      for(const [k,i] of list.entries()){const p=d.state.pages[i-1],g=S.geo(p),mine=[];
        await make({type:'text',page:i,x:m,y:v==='top'?m:g.h-m-size*1.4,text:f.replace(/\{page\}/g,first+k).replace(/\{total\}/g,total),size,color:a.color||'#333333',font:a.font},mine);
        const o=mine[0][1],b=S.boxOf(o),w=S.rectToView(g,b),dx=h==='left'?0:h==='right'?g.w-m-w[2]:(g.w-w[2]-w[0])/2,t=S.rectToPdf(g,[w[0]+dx,w[1],w[2]+dx,w[3]]);Object.assign(o,S.moved(o,t[0]-b[0],t[1]-b[1]));out.push(mine[0]);}
      commitAll(out,'Page numbers');const text=o=>o[1].text;return {numbered:out.length,first:text(out[0]),last:text(out[out.length-1])};
    },
    items(a){const d=need();return pagesOf(a&&a.pages).flatMap(i=>{const p=d.state.pages[i-1],g=S.geo(p);return S.objs(p.id).map(o=>({page:i,...describe(o,g)}));});},
    update(a){const f=S.find(a.id);if(!f)throw new Error('No item with id '+a.id+'.');const g=S.geo(S.active.state.pages.find(p=>p.id===f.pid)),o=f.o,q=style(a,S.def[o.type]||{});if(a.text!=null)q.text=String(a.text);if(o.type==='textedit'&&(a.font||a.bold!=null||a.italic!=null))q.keepFont=false;let n=Object.assign({},o,q);
      if(a.x!=null||a.y!=null||a.width!=null||a.height!=null){const v=S.rectToView(g,S.boxOf(n)),x=a.x==null?v[0]:+a.x,y=a.y==null?v[1]:+a.y,b=S.rectToPdf(g,[x,y,x+(a.width==null?v[2]-v[0]:+a.width),y+(a.height==null?v[3]-v[1]:+a.height)]),c=S.boxOf(n);Object.assign(q,a.width==null&&a.height==null||o.type==='textedit'?S.moved(n,b[0]-c[0],b[1]-c[1]):S.scaled(n,c,b));n=Object.assign({},o,q);}
      if(o.type==='text')q.r=S.fitText(n);S.patch(a.id,q,'Edit item');return describe(S.find(a.id).o,g);},
    remove(a){const l=[].concat(a.ids||a.id);l.forEach(i=>{if(!S.find(i))throw new Error('No item with id '+i+'.');});S.removeObjs(l);return {removed:l.length};},
    async replaceText(a){if(!a.find)throw new Error('"find" is required.');const n=await S.replace(String(a.find),String(a.replace==null?'':a.replace),{regex:a.regex,matchCase:a.matchCase,pages:a.pages?pagesOf(a.pages):null});if(!n)throw new Error('No editable text matching "'+a.find+'" was found. Scanned pages need OCR first.');await S.build(S.active);return {replaced:n};},
    pages(a){const ids=()=>pagesOf(a.pages).map(i=>page(i).id),d=need();switch(a.action){
      case 'rotate':S.rotatePages(ids(),((Math.round((a.degrees==null?90:a.degrees)/90)*90)%360+360)%360);break;case 'delete':if(a.pages==null)throw new Error('"pages" is required.');S.deletePages(ids());break;
      case 'move':if(a.pages==null||a.to==null)throw new Error('"pages" and "to" are required.');{const l=ids(),st=new Set(l),rest=d.state.pages.filter(p=>!st.has(p.id)),k=Math.max(0,Math.min(rest.length,a.to-1));S.commit('Move pages',{pages:[...rest.slice(0,k),...l.map(i=>d.state.pages.find(p=>p.id===i)),...rest.slice(k)]});}break;
      case 'duplicate':S.dupPages(ids().map(i=>d.state.pages.find(p=>p.id===i)));break;case 'insert_blank':S.blank(Math.max(0,Math.min(d.state.pages.length,(a.to==null?d.state.pages.length+1:a.to)-1)));break;
      default:throw new Error('Unknown page action "'+a.action+'".');}return {pageCount:S.active.state.pages.length};},
    async insertData(b64,name,to,pw){const d=need(),b=atob(b64),u=new Uint8Array(b.length);for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);const add=await withPassword(pw,()=>S.addSource(d,u,name));S.insertPages(to==null?d.state.pages.length:Math.max(0,Math.min(d.state.pages.length,to-1)),add);return {inserted:add.length,pageCount:d.state.pages.length};},
    formGet:fields,
    async formFill(a){const f=await fields(),v=a.values||{},m=Object.assign({},need().state.form);for(const k in v){const x=f.find(z=>z.name===k);if(!x)throw new Error('No field named "'+k+'". Fields: '+f.map(z=>z.name).join(', '));if(x.readOnly)throw new Error('Field "'+k+'" is read-only.');if(x.options&&x.type!=='text')[].concat(v[k]).forEach(z=>{if(!x.options.includes(z))throw new Error('"'+z+'" is not a choice for "'+k+'". Choices: '+x.options.join(', '));});m[k]=v[k];}S.commit('Fill form',{form:m});return {filled:Object.keys(v).length};},
    meta(a){S.commit('Edit properties',{meta:Object.assign({},need().state.meta,...['title','author','subject','keywords'].map(k=>a[k]!=null?{[k]:String(a[k])}:{}))});S.emit('info');return S.active.state.meta;},
    pageList:l=>pagesOf(l),
    /* bookmarks with the page they lead to now, after any page moves */
    async outline(){const d=need(),pdf=d.pdfs.get(d.main);let n=0;const walk=async l=>{const o=[];for(const it of l||[]){if(++n>1000)break;let page=null;try{let t=it.dest;if(typeof t==='string')t=await pdf.getDestination(t);if(t){const k=typeof t[0]==='object'?await pdf.getPageIndex(t[0]):t[0],i=d.state.pages.findIndex(p=>p.src===d.main&&p.index===k);page=i<0?null:i+1;}}catch(e){}const c=await walk(it.items);o.push(Object.assign({title:it.title,page},it.url?{url:it.url}:null,c.length?{children:c}:null));}return o;};const b=pdf?await walk(await pdf.getOutline()):[];return {count:n,bookmarks:b};},
    mark(){return {at:need().id,state:(A._mark=S.active.state)&&S.active.undo.length};},
    rollback(){const d=need();let n=0;while(d.state!==A._mark&&d.undo.length&&S.undo())n++;const ok=d.state===A._mark;A._mark=null;return {undone:n,complete:ok};},
    undo(a){let l=[];for(let i=0;i<(a&&a.steps||1);i++){const x=S.undo();if(!x)break;l.push(x);}return {undone:l};},redo(a){let l=[];for(let i=0;i<(a&&a.steps||1);i++){const x=S.redo();if(!x)break;l.push(x);}return {redone:l};},
    goto(a){page(a.page);S.show();V.goto(a.page-1);if(a.zoom)V.setZoom(a.zoom/100);return {page:a.page,zoom:Math.round(V.zoom*100)};},
    /* picture of one page with every change applied: what the saved file will look like */
    async render(a){const p=page(a.page),r=await S.build(S.active,{only:p.id,form:{}}),pdf=await pdfjsLib.getDocument({data:r.bytes}).promise,pg=await pdf.getPage(1),v=pg.getViewport({scale:1}),s=Math.min(4,(a.width||1000)/v.width),vp=pg.getViewport({scale:s}),c=document.createElement('canvas');c.width=Math.round(vp.width);c.height=Math.round(vp.height);await pg.render({canvasContext:c.getContext('2d'),viewport:vp,background:'#fff'}).promise;const u=c.toDataURL(a.format==='jpeg'?'image/jpeg':'image/png',.9).split(',')[1];pdf.destroy();c.width=0;return {base64:u,width:Math.round(vp.width),height:Math.round(vp.height),pointsPerPixel:1/s};},
    /* bytes for the MCP server to write to disk */
    async exportData(a){const d=need(),n=Object.values(d.state.objects).flat().filter(o=>o.type==='redact').length,st=d.state,r=await S.build(d,Object.assign({},a.flatten?{flatten:true}:null,a.pages?{pages:S.input(d).pages.filter((_,i)=>pagesOf(a.pages).includes(i+1))}:null));A._out=r.bytes;return {size:r.bytes.length,redactions:n,report:r.report,_st:0};},
    chunk(o,n){const u=A._out.subarray(o,o+n);let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return btoa(s);},
    async saved(a){const d=need();if(!a.copy){d.saved=d.state;d.path=a.path;d.name=a.path.split(/[\\/]/).pop();d.size=A._out.length;}const b=A._out;A._out=null;if(!a.copy&&a.redactions)await S.reload(d,b);else S.emit('change',{prev:d.state});return A.status();}
  };
  /* one entry point: errors come back as data, never as a broken session */
  S.apiCall=async function(fn,args){try{if(!Object.prototype.hasOwnProperty.call(A,fn)||fn[0]==='_')throw new Error('Unknown editor action.');return {ok:true,result:await A[fn](...(args||[]))};}catch(e){return {ok:false,error:e&&e.message||String(e)};}};
})();
