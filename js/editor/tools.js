/* Studio tools: everything you do directly on the page with a pointer, plus signatures and stamps. */
(function(){
  const S=window.Studio,V=S.view,L=S.lay,h=S.h;S.tool='select';S.target=null;let drag=null,ed=null,pop=null,pendingImg=null;
  const MARK=['highlight','underline','strike'],DRAW=['rect','ellipse','line','arrow','ink','redact'];
  S.setTool=async function(t){
    if(ed)ed.done();S.target=null;
    if(t==='image'){const f=(await S.pick('image/*'))[0];if(!f)return;pendingImg={id:await S.addImage(f)};S.toast('Click the page to place the image.');}
    if(t==='sign'){const id=await signature();if(!id)return;pendingImg={id,sign:true};S.toast('Click where the signature goes.');}
    if(t==='stamp'){const id=await stampDlg();if(!id)return;pendingImg={id,stamp:true};S.toast('Click the page to place the stamp.');}
    S.tool=t;S.root().dataset.tool=t;if(t!=='select')S.select([]);closePop();S.emit('tool',t);
    V.live.forEach(l=>linesOn(l));
  };
  S.select=function(ids){S.sel=ids.filter(i=>S.find(i));if(S.sel.length)S.target=null;V.live.forEach(handles);S.emit('sel');};
  /* ---------- editable text lines ---------- */
  async function linesOn(l){
    if(S.tool!=='edittext'){if(l.lns){l.lns=null;V.marks(l,[]);}return;}
    const ls=(await S.linesNow(l.p)).filter(x=>!x.hidden);if(l.dead||S.tool!=='edittext')return;l.lns=ls;
    l.hits.innerHTML=ls.map((x,i)=>'<rect class="ln'+(x.edit?' ed':'')+'" data-i="'+i+'" x="'+(x.r[0]-1.5)+'" y="'+(x.r[1]-1)+'" width="'+(x.r[2]-x.r[0]+3)+'" height="'+(x.r[3]-x.r[1]+2)+'" rx="1.5"/>').join('');
    if(!ls.length&&l.i===V.cur&&!l.told){l.told=true;S.toast('No editable text on this page. If it is a scan, run text recognition first.',['Recognize text',()=>S.sendTo('ocr')]);}
  }
  S.on('drawn',l=>{handles(l);if(S.tool==='edittext')linesOn(l);});
  function handles(l){
    l.ui.querySelectorAll('.sel').forEach(x=>x.remove());const g=l.g,one=S.sel.length===1;
    S.objs(l.p.id).filter(o=>S.sel.includes(o.id)).forEach(o=>{const r=S.rectToView(g,S.boxOf(o)),b=h('div',{class:'sel'});Object.assign(b.style,{left:r[0]/g.w*100+'%',top:r[1]/g.h*100+'%',width:(r[2]-r[0])/g.w*100+'%',height:(r[3]-r[1])/g.h*100+'%'});
      if(one&&!['note','textedit'].includes(o.type)&&!(o.quads&&o.type!=='redact')){
        if(o.type==='line'||o.type==='arrow'){b.classList.add('ln2');[[0,1],[2,3]].forEach(([a,c],i)=>{const p=S.toView(g,o.p[a],o.p[c]);b.append(h('i',{class:'hd pt','data-h':'p'+i,style:'left:'+((p[0]-r[0])/((r[2]-r[0])||1)*100)+'%;top:'+((p[1]-r[1])/((r[3]-r[1])||1)*100)+'%'}));});}
        else ['nw','n','ne','e','se','s','sw','w'].forEach(k=>b.append(h('i',{class:'hd h'+k,'data-h':k})));}
      l.ui.append(b);});
  }
  /* ---------- pointer ---------- */
  const at=(l,e)=>{const r=l.el.getBoundingClientRect();return [(e.clientX-r.left)/V.zoom,(e.clientY-r.top)/V.zoom];};
  const base=t=>Object.assign({id:S.id(),type:t,time:Date.now()},S.def[t]);
  function down(e){
    if(e.button!==0||e.target.closest('.w,.ted,.st-pop'))return;const el=e.target.closest('.pg'),l=el&&el.__l,t=S.tool,sc=V.scroller();closePop();
    if(t==='hand'||e.button===1){drag={k:'pan',x:e.clientX,y:e.clientY,l:sc.scrollLeft,t:sc.scrollTop};sc.setPointerCapture(e.pointerId);sc.classList.add('grab');e.preventDefault();return;}
    if(!l){if(t==='select')S.select([]);return;}
    const v=at(l,e),p=S.toPdf(l.g,v[0],v[1]);
    if(S.active.readonly&&t!=='select')return S.toast(S.active.readonly);
    const cap=()=>{try{sc.setPointerCapture(e.pointerId);}catch(x){}e.preventDefault();sc.focus({preventScroll:true});};
    if(t==='select'){
      const hd=e.target.closest('.hd'),ob=e.target.closest('[data-id]');
      if(hd){const o=S.find(S.sel[0]).o;drag={k:'size',l,o,h:hd.dataset.h,v0:v,b:S.rectToView(l.g,S.boxOf(o))};cap();return;}
      if(ob){const id=ob.dataset.id;if(e.shiftKey)S.select(S.sel.includes(id)?S.sel.filter(x=>x!==id):S.sel.concat(id));else if(!S.sel.includes(id))S.select([id]);drag={k:'move',l,p0:p,x:e.clientX,y:e.clientY};cap();getSelection().removeAllRanges();return;}
      if(S.sel.length)S.select([]);return;
    }
    if(t==='edittext'){const r=e.target.closest('.ln');if(!r){S.target=null;S.emit('sel');return;}const ln=l.lns[+r.dataset.i];drag={k:'line',l,ln,p0:p,x:e.clientX,y:e.clientY,el:r};cap();return;}
    if(MARK.includes(t)){if(e.target.closest('.textLayer span'))return;drag={k:'draw',l,o:Object.assign(base(t),{quads:[[...p,...p]],rot:l.g.rot}),p0:p};cap();return;}
    if(DRAW.includes(t)){const o=base(t);if(t==='ink')o.paths=[[p[0],p[1]]];else if(t==='line'||t==='arrow')o.p=[...p,...p];else if(t==='redact')o.quads=[[...p,...p]];else o.r=[...p,...p];drag={k:'draw',l,o,p0:p};cap();return;}
    if(t==='eraser'){drag={k:'erase',l,ids:new Set()};cap();erase(e);return;}
    if(t==='text'){cap();const o=Object.assign(base('text'),{text:'',rot:l.g.rot,auto:true});o.r=sized(o,[...p,...p],160,o.size*1.4,true);textEditor(l,o,true);return;}
    if(t==='note'){cap();const o=S.add(l.p.id,Object.assign(base('note'),{p,text:''}));S.setTool('select').then(()=>{S.select([o.id]);const a=S.root().querySelector('.st-right textarea');if(a)a.focus();});return;}
    if(pendingImg){cap();const im=S.active.images[pendingImg.id],W=Math.min(l.g.w*(pendingImg.sign?.28:pendingImg.stamp?.32:.45),im.w*.75),H=W*im.h/im.w,o=S.add(l.p.id,{type:pendingImg.stamp?'stamp':'image',img:pendingImg.id,rot:l.g.rot,opacity:1,r:S.rectToPdf(l.g,[v[0]-W/2,v[1]-H/2,v[0]+W/2,v[1]+H/2])},pendingImg.sign?'Sign':'Add image');pendingImg=null;S.untoast();S.setTool('select').then(()=>S.select([o.id]));}
  }
  function sized(o,r,w,H,init){r=L.norm(r);const k=o.rot||0;if(init){const x=r[0],y=r[1];return k===90?[x,y,x+H,y+w]:k===180?[x-w,y,x,y+H]:k===270?[x-H,y-w,x,y]:[x,y-H,x+w,y];}return k===90?[r[0],r[1],r[0]+H,r[1]+w]:k===180?[r[2]-w,r[1],r[2],r[1]+H]:k===270?[r[2]-H,r[3]-w,r[2],r[3]]:[r[0],r[3]-H,r[0]+w,r[3]];}
  S.sized=sized;
  function preview(l,map){V.draw(l,S.objs(l.p.id).map(o=>map.has(o.id)?Object.assign({},o,map.get(o.id)):o));}
  function move(e){
    if(!drag)return;const d=drag,sc=V.scroller();
    if(d.k==='pan'){sc.scrollLeft=d.l-(e.clientX-d.x);sc.scrollTop=d.t-(e.clientY-d.y);return;}
    const v=at(d.l,e),p=S.toPdf(d.l.g,v[0],v[1]);
    if(d.k==='move'){if(!d.on&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<4)return;d.on=true;d.dx=p[0]-d.p0[0];d.dy=p[1]-d.p0[1];d.map=new Map(S.sel.filter(id=>S.objs(d.l.p.id).some(o=>o.id===id)).map(id=>[id,S.moved(S.find(id).o,d.dx,d.dy)]));if(!d.raf)d.raf=requestAnimationFrame(()=>{d.raf=0;if(drag===d)preview(d.l,d.map);});return;}
    if(d.k==='size'){let q;const o=d.o;
      if(d.h[0]==='p'){q={p:o.p.slice()};const i=d.h==='p0'?0:2;let x=p[0],y=p[1];if(e.shiftKey){const a=o.p[2-i],b=o.p[3-i],g=Math.round(Math.atan2(y-b,x-a)/(Math.PI/4))*Math.PI/4,n=Math.hypot(x-a,y-b);x=a+Math.cos(g)*n;y=b+Math.sin(g)*n;}q.p[i]=x;q.p[i+1]=y;}
      else{const b=d.b.slice(),dx=v[0]-d.v0[0],dy=v[1]-d.v0[1];if(d.h.includes('w'))b[0]=Math.min(b[2]-6,b[0]+dx);if(d.h.includes('e'))b[2]=Math.max(b[0]+6,b[2]+dx);if(d.h.includes('n'))b[1]=Math.min(b[3]-6,b[1]+dy);if(d.h.includes('s'))b[3]=Math.max(b[1]+6,b[3]+dy);
        if((o.type==='image'||o.type==='stamp'||e.shiftKey)&&d.h.length===2){const R=(d.b[2]-d.b[0])/(d.b[3]-d.b[1]),w=Math.max(b[2]-b[0],(b[3]-b[1])*R),H=w/R;if(d.h.includes('w'))b[0]=b[2]-w;else b[2]=b[0]+w;if(d.h.includes('n'))b[1]=b[3]-H;else b[3]=b[1]+H;}
        q=S.scaled(o,S.boxOf(o),S.rectToPdf(d.l.g,b));if(o.type==='text'){q.auto=false;if(d.h==='e'||d.h==='w')q.r=S.fitText(Object.assign({},o,q));}}
      d.q=q;preview(d.l,new Map([[o.id,q]]));return;}
    if(d.k==='line'){if(!d.on&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;d.on=true;d.dx=p[0]-d.p0[0];d.dy=p[1]-d.p0[1];d.el.setAttribute('transform','translate('+d.dx+' '+d.dy+')');d.el.classList.add('mv');return;}
    if(d.k==='erase')return erase(e);
    if(d.k==='draw'){const o=d.o;
      if(o.type==='ink'){(e.getCoalescedEvents&&e.getCoalescedEvents().length?e.getCoalescedEvents():[e]).forEach(c=>{const w=at(d.l,c),q=S.toPdf(d.l.g,w[0],w[1]),P=o.paths[0],n=P.length;if(Math.hypot(q[0]-P[n-2],q[1]-P[n-1])>.7/V.zoom)P.push(+q[0].toFixed(2),+q[1].toFixed(2));});}
      else{let x=p[0],y=p[1];if(e.shiftKey){const a=d.p0,w=x-a[0],H=y-a[1];if(o.p){const g=Math.round(Math.atan2(H,w)/(Math.PI/4))*Math.PI/4,n=Math.hypot(w,H);x=a[0]+Math.cos(g)*n;y=a[1]+Math.sin(g)*n;}else{const m=Math.max(Math.abs(w),Math.abs(H));x=a[0]+Math.sign(w)*m;y=a[1]+Math.sign(H)*m;}}
        const r=[...d.p0,x,y];if(o.p)o.p=r;else if(o.quads)o.quads=[L.norm(r)];else o.r=L.norm(r);}
      if(!d.raf)d.raf=requestAnimationFrame(()=>{d.raf=0;if(drag===d)V.draw(d.l,S.objs(d.l.p.id).concat(o));});}
  }
  function erase(e){const el=document.elementFromPoint(e.clientX,e.clientY),g=el&&el.closest('[data-id]');if(!g||g.classList.contains('gone'))return;const f=S.find(g.dataset.id);if(f&&f.o.type!=='textedit'){drag.ids.add(f.o.id);g.classList.add('gone');}}
  function up(e){
    const d=drag;drag=null;V.scroller()&&V.scroller().classList.remove('grab');
    if(!d){if(MARK.includes(S.tool)){const q=selQuads();if(q.size){addMarks(S.tool,q);getSelection().removeAllRanges();}}else if(S.tool==='select')setTimeout(popup,0);return;}
    if(d.raf)cancelAnimationFrame(d.raf);
    if(d.k==='move'&&d.on)S.patch([...d.map.keys()],o=>d.map.get(o.id),'Move');
    else if(d.k==='size'&&d.q)S.patch(d.o.id,d.q,'Resize');
    else if(d.k==='erase'&&d.ids.size)S.removeObjs([...d.ids],'Erase');
    else if(d.k==='line'){
      if(d.on){if(d.ln.edit)S.patch(d.ln.edit,o=>S.moved(o,d.dx,d.dy),'Move text');else{const x=S.lineEdit(d.ln,d.ln.text);S.add(d.l.p.id,Object.assign(x,S.moved(x,d.dx,d.dy)),'Move text');}}
      else lineEditor(d.l,d.ln);}
    else if(d.k==='draw'){const o=d.o,b=S.boxOf(o),big=o.type==='ink'||o.p?Math.hypot(b[2]-b[0],b[3]-b[1])>2||o.type==='ink':b[2]-b[0]>3&&b[3]-b[1]>3;
      if(!big){V.draw(d.l);return;}S.add(d.l.p.id,o);if(o.type!=='ink'&&o.type!=='redact'&&!MARK.includes(o.type)){S.setTool('select').then(()=>S.select([o.id]));}}
  }
  function dbl(e){const g=e.target.closest('[data-id]'),l=e.target.closest('.pg');if(!g||!l||S.tool!=='select')return;const f=S.find(g.dataset.id);if(f.o.type==='text')textEditor(l.__l,f.o);else if(f.o.type==='textedit')S.setTool('edittext');else{const a=S.root().querySelector('.st-right textarea');if(a)a.focus();}}
  /* ---------- in-place text ---------- */
  function mountEd(l,st,text,onInput,onDone){
    const el=h('div',{class:'ted',role:'textbox','aria-multiline':'true','aria-label':'Text',spellcheck:true});el.contentEditable='plaintext-only';if(el.contentEditable!=='plaintext-only')el.contentEditable='true';
    el.textContent=text;Object.assign(el.style,st);l.pin=true;l.ui.append(el);let over=false;
    const done=cancel=>{if(over)return;over=true;ed=null;l.pin=false;const t=el.innerText.replace(/\n$/,'').replace(/\u00a0/g,' ');el.remove();onDone(cancel===true?null:t);};
    ed={done,el};el.oninput=()=>onInput&&onInput(el.innerText.replace(/\n$/,''),el);el.onblur=()=>done();
    el.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();done(!text&&!el.innerText.trim()?false:e.shiftKey);}else if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();done();}else if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'){e.preventDefault();done();S.cmd.save().catch(S.fail);}};
    const foc=()=>{if(over||document.activeElement===el)return;el.focus();const s=getSelection();s.selectAllChildren(el);if(text)s.collapseToEnd();};foc();setTimeout(foc,0);return el;
  }
  const cssFont=o=>({fontFamily:S.fontCss(o)+',system-ui,sans-serif',fontWeight:o.bold?700:400,fontStyle:o.italic?'italic':'normal',color:o.color});
  function textEditor(l,o,fresh){
    const g=l.g;let cur=Object.assign({},o);
    const place=el=>{const r=S.rectToView(g,cur.r);Object.assign(el.style,{left:r[0]/g.w*100+'%',top:r[1]/g.h*100+'%',width:'calc('+(r[2]-r[0]+(cur.auto?24:0))+'px * var(--z))',minHeight:'calc('+(r[3]-r[1])+'px * var(--z))'});};
    const fit=t=>{cur.text=t;if(cur.auto){const f=S.rectToView(g,cur.r),max=Math.max(60,g.w-f[0]-12),w=Math.min(max,Math.max(24,...t.split('\n').map(x=>S.measure(cur,x)+3)));cur.r=sized(cur,cur.r,w,cur.size*1.4);}cur.r=S.fitText(cur);};
    const gEl=l.gr.querySelector('[data-id="'+o.id+'"]');if(gEl)gEl.style.display='none';
    const el=mountEd(l,Object.assign(cssFont(o),{fontSize:'calc('+o.size+'px * var(--z))',lineHeight:L.LEAD,textAlign:o.align||'left',background:o.bg||'transparent'}),o.text,(t,e)=>{fit(t);place(e);},t=>{
      if(t==null||(!t.trim()&&fresh)){V.draw(l);if(fresh)S.setTool('select');return;}
      if(!t.trim()){S.removeObjs(o.id);return;}fit(t);
      const now=S.find(o.id);if(now)cur=Object.assign({},now.o,{text:t,r:cur.r});
      if(fresh){S.add(l.p.id,cur,'Add text');S.setTool('select').then(()=>S.select([cur.id]));}else if(t!==o.text)S.patch(o.id,{text:t,r:cur.r},'Edit text');else V.draw(l);});
    place(el);
  }
  function bgAt(l,r){try{const s=l.cv.width/l.g.w,x=l.cv.getContext('2d'),v=S.rectToView(l.g,r),d=x.getImageData(Math.max(0,Math.round((v[0]-1.5)*s)),Math.max(0,Math.round((v[1]+v[3])/2*s)),1,1).data;return 'rgb('+d[0]+','+d[1]+','+d[2]+')';}catch(e){return '#fff';}}
  function lineEditor(l,ln){
    const o=ln.edit?S.find(ln.edit).o:S.lineEdit(ln,ln.text),r=S.rectToView(l.g,o.r);S.sel=[];S.target=ln.edit?null:{pid:l.p.id,line:ln};if(ln.edit)S.sel=[ln.edit];S.emit('sel');
    const g=l.g,u=Math.abs(Math.round((ln.angle||0)*180/Math.PI)-(g.rot===270?-90:g.rot))%360;
    if(u&&u!==360){S.toast('Turned text opens in an upright box. It keeps its angle on the page.');}
    mountEd(l,Object.assign(cssFont(o),{left:r[0]/g.w*100+'%',top:r[1]/g.h*100+'%',minWidth:'calc('+(r[2]-r[0]+4)+'px * var(--z))',minHeight:'calc('+(r[3]-r[1])+'px * var(--z))',whiteSpace:'pre',fontSize:'calc('+o.size+'px * var(--z))',lineHeight:1.12,background:bgAt(l,o.r)}),o.text,null,t=>{
      const w=t==null?o.r[2]-o.r[0]:Math.max(4,...t.split('\n').map(x=>S.measure(Object.assign({},o,{font:o.font}),x))),r2=[o.r[0],o.r[3]-Math.max(o.r[3]-o.r[1],(t||'').split('\n').length*o.size*1.2),o.angle?o.r[2]:o.r[0]+w,o.r[3]];
      if(t==null)return;if(ln.edit){if(t!==o.text)S.patch(o.id,{text:t,r:r2},'Edit text');}
      else{const now=S.find(S.sel[0]);if(now&&now.o.type==='textedit'&&now.o.fontAt===ln.fontAt)S.patch(now.o.id,{text:t,r:r2},'Edit text');else if(t!==ln.text){S.add(l.p.id,Object.assign(o,{text:t,r:r2}),'Edit text');S.target=null;S.emit('sel');}}});
  }
  /* ---------- text selection → markup ---------- */
  function selQuads(){
    const s=getSelection(),out=new Map();if(!s||s.isCollapsed||!s.rangeCount)return out;const rg=s.getRangeAt(0);
    V.live.forEach(l=>{if(!rg.intersectsNode(l.tl))return;const R=l.el.getBoundingClientRect(),qs=[];
      l.tl.querySelectorAll('span').forEach(sp=>{const tn=sp.firstChild;if(!tn||tn.nodeType!==3||!rg.intersectsNode(tn))return;const r=document.createRange();r.setStart(tn,rg.startContainer===tn?rg.startOffset:0);r.setEnd(tn,rg.endContainer===tn?rg.endOffset:tn.length);if(r.collapsed||!r.toString().trim())return;
        for(const c of r.getClientRects()){const v=[(c.left-R.left)/V.zoom,(c.top-R.top)/V.zoom,(c.right-R.left)/V.zoom,(c.bottom-R.top)/V.zoom];if(v[2]-v[0]<.5)continue;const a=qs[qs.length-1];if(a&&Math.abs(a[1]-v[1])<(v[3]-v[1])*.4&&v[0]-a[2]<(v[3]-v[1])*1.2&&v[0]>a[0]-1){a[2]=Math.max(a[2],v[2]);a[1]=Math.min(a[1],v[1]);a[3]=Math.max(a[3],v[3]);}else qs.push(v);}});
      if(qs.length)out.set(l,qs.map(q=>S.rectToPdf(l.g,q)));});return out;
  }
  function addMarks(t,q){const ob=Object.assign({},S.active.state.objects),txt=getSelection().toString().slice(0,400);q.forEach((quads,l)=>{ob[l.p.id]=(ob[l.p.id]||[]).concat(Object.assign(base(t),{quads,rot:l.g.rot},t==='redact'?{}:{quote:txt}));});S.commit(t==='redact'?'Mark for redaction':'Add '+t,{objects:ob});}
  function closePop(){if(pop){pop.remove();pop=null;}}
  function popup(){
    closePop();const q=selQuads();if(!q.size)return;const r=getSelection().getRangeAt(0).getBoundingClientRect(),b=(i,n,f)=>h('button',{type:'button',class:'b',title:n,'aria-label':n,onpointerdown:e=>e.preventDefault(),onclick:()=>{f();closePop();getSelection().removeAllRanges();}},S.icon(i));
    pop=h('div',{class:'st-pop',role:'toolbar','aria-label':'Selected text'},b('copy','Copy',()=>document.execCommand('copy')),b('highlight','Highlight',()=>addMarks('highlight',q)),b('underline','Underline',()=>addMarks('underline',q)),b('strike','Strikethrough',()=>addMarks('strike',q)),b('redact','Redact',()=>addMarks('redact',q)));S.root().append(pop);
    pop.style.left=Math.max(8,Math.min(innerWidth-pop.offsetWidth-8,r.left+r.width/2-pop.offsetWidth/2))+'px';pop.style.top=Math.max(96,r.top-pop.offsetHeight-8)+'px';
  }
  /* ---------- signature & stamps ---------- */
  function trim(c){const x=c.getContext('2d'),d=x.getImageData(0,0,c.width,c.height).data;let a=c.width,b=c.height,r=0,t=0;for(let y=0;y<c.height;y++)for(let i=0;i<c.width;i++)if(d[(y*c.width+i)*4+3]>8){a=Math.min(a,i);r=Math.max(r,i);b=Math.min(b,y);t=Math.max(t,y);}if(r<=a||t<=b)return null;const o=document.createElement('canvas');o.width=r-a+9;o.height=t-b+9;o.getContext('2d').drawImage(c,a-4,b-4,o.width,o.height,0,0,o.width,o.height);return o;}
  const png=c=>new Promise(r=>c.toBlob(r,'image/png'));
  async function signature(){
    const saved=S.store('sigs')||[];let mode='draw',color='#14213d',font='Dancing Script';const cv=h('canvas',{width:1080,height:360,class:'sg','aria-label':'Signature pad'}),x=cv.getContext('2d'),nm=h('input',{type:'text',placeholder:'Type your name','aria-label':'Your name',oninput:()=>type()}),keep=h('input',{type:'checkbox',id:'sg-k'});let strokes=[],cur=null;
    const paint=()=>{x.clearRect(0,0,1080,360);x.strokeStyle=color;x.lineCap=x.lineJoin='round';strokes.forEach(p=>{for(let i=1;i<p.length;i++){x.lineWidth=p[i][2];x.beginPath();x.moveTo(p[i-1][0],p[i-1][1]);x.lineTo(p[i][0],p[i][1]);x.stroke();}});};
    const type=()=>{x.clearRect(0,0,1080,360);x.fillStyle=color;let s=170;x.textAlign='center';x.textBaseline='middle';do{x.font='600 '+s+'px "'+font+'"';s-=6;}while(x.measureText(nm.value).width>1000&&s>30);x.fillText(nm.value,540,190);};
    const pt=e=>{const r=cv.getBoundingClientRect();return [(e.clientX-r.left)*1080/r.width,(e.clientY-r.top)*360/r.height,6];};
    cv.onpointerdown=e=>{if(mode!=='draw')return;cv.setPointerCapture(e.pointerId);cur=[pt(e)];strokes.push(cur);};
    cv.onpointermove=e=>{if(!cur)return;(e.getCoalescedEvents().length?e.getCoalescedEvents():[e]).forEach(c=>{const p=pt(c),l=cur[cur.length-1],d=Math.hypot(p[0]-l[0],p[1]-l[1]);if(d<2)return;p[2]=l[2]*.75+Math.max(3.2,9-d*.16)*.25;cur.push(p);});paint();};cv.onpointerup=cv.onpointercancel=()=>{cur=null;};
    const seg=h('div',{class:'st-seg txt'}),typeRow=h('div',{class:'row',hidden:true},nm,h('select',{'aria-label':'Style',onchange:e=>{font=e.target.value;document.fonts.load('600 40px "'+font+'"').then(type);}},['Dancing Script','Caveat','Great Vibes','Sacramento'].map(f=>h('option',{},f))));
    const setMode=m=>{mode=m;[...seg.children].forEach(b=>b.setAttribute('aria-selected',String(b.dataset.m===m)));typeRow.hidden=m!=='type';if(m==='type'){document.fonts.load('600 40px "'+font+'"').then(type);nm.focus();}else paint();};
    [['draw','Draw'],['type','Type']].forEach(([m,n])=>seg.append(h('button',{type:'button','data-m':m,onclick:()=>setMode(m)},n)));setMode('draw');
    const chip=c=>h('button',{type:'button',class:'sw',style:'--c:'+c,'aria-label':'Ink '+c,onclick:()=>{color=c;mode==='draw'?paint():type();}});let picked=null;
    const list=h('div',{class:'row sgs'},saved.map((u,i)=>h('div',{class:'sgi'},h('button',{type:'button',title:'Use this signature','aria-label':'Use saved signature '+(i+1),onclick:()=>{picked=u;S.root().querySelector('.st-dlg .go2').click();}},h('img',{src:u,alt:''})),h('button',{type:'button',class:'rm','aria-label':'Forget this signature',onclick:e=>{saved.splice(saved.indexOf(u),1);S.store('sigs',saved);e.currentTarget.parentNode.remove();}},'×'))));
    const r=await S.modal('Add your signature',h('div',{},list,seg,typeRow,cv,h('div',{class:'row'},chip('#14213d'),chip('#1d4ed8'),chip('#000000'),h('i',{class:'sp'}),h('button',{type:'button',class:'lk',onclick:()=>{strokes=[];nm.value='';paint();}},'Clear')),h('label',{class:'ck',for:'sg-k'},keep,' Remember it on this device'),h('p',{class:'em'},'This places a picture of your signature. It is not a certificate-based digital signature.')),[{label:'Cancel',value:null},{label:'Place signature',primary:true,value:()=>{if(picked)return picked;const t=trim(cv);if(!t){S.toast('Draw or type your signature first.');return undefined;}return t;}}],{cls:'wide'});
    if(!r)return null;if(typeof r==='string')return S.addImage(await (await fetch(r)).blob());
    if(keep.checked){saved.unshift(r.toDataURL('image/png'));S.store('sigs',saved.slice(0,4));}return S.addImage(await png(r));
  }
  const STAMPS=[['APPROVED','#1f7a4d'],['REJECTED','#d92d20'],['DRAFT','#5b6472'],['CONFIDENTIAL','#d92d20'],['PAID','#1f7a4d'],['FINAL','#1d4ed8'],['COPY','#5b6472'],['VOID','#d92d20'],['REVIEWED','#0b7a75'],['URGENT','#e8590c']];
  function stampCv(t,c,date){const k=document.createElement('canvas'),x=k.getContext('2d');x.font='800 92px Inter, sans-serif';const w=Math.max(320,x.measureText(t).width+110);k.width=w;k.height=date?214:164;x.strokeStyle=x.fillStyle=c;x.lineWidth=9;x.beginPath();x.roundRect(8,8,w-16,k.height-16,22);x.stroke();x.globalAlpha=.08;x.fill();x.globalAlpha=1;x.font='800 92px Inter, sans-serif';x.textAlign='center';x.textBaseline='middle';x.fillText(t,w/2,84);if(date){x.font='600 34px Inter, sans-serif';x.fillText(date,w/2,164);}return k;}
  S.stamp=async(t,c,date)=>S.addImage(await png(stampCv(String(t).slice(0,40),c||'#d92d20',date)));
  async function stampDlg(){
    let sel=null;const cust=h('input',{type:'text',maxLength:30,placeholder:'Your own text','aria-label':'Your own text'}),dt=h('input',{type:'checkbox',id:'sp-d'});const gr=h('div',{class:'stg'},STAMPS.map(([t,c])=>{const b=h('button',{type:'button','aria-label':t,onclick:()=>{sel=[t,c];S.root().querySelector('.st-dlg .go2').click();}});b.append(stampCv(t,c));return b;}));
    const r=await S.modal('Add a stamp',h('div',{},gr,cust,h('label',{class:'ck',for:'sp-d'},dt,' Add today’s date')),[{label:'Cancel',value:null},{label:'Place stamp',primary:true,value:()=>{if(!sel&&!cust.value.trim()){S.toast('Pick a stamp or type your own.');return undefined;}return sel||[cust.value.trim(),'#d92d20'];}}],{cls:'wide'});
    return r?S.stamp(r[0],r[1],dt.checked?new Date().toLocaleDateString():null):null;
  }
  /* ---------- wiring ---------- */
  const mount=S.view.mount;S.view.mount=function(el){mount(el);el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',up);el.addEventListener('pointercancel',()=>{const d=drag;drag=null;if(d&&d.l)V.draw(d.l);});el.addEventListener('dblclick',dbl);
    el.addEventListener('scroll',closePop,{passive:true});};
  const isPdf=f=>/\.pdf$/i.test(f.name)||f.type==='application/pdf';
  document.addEventListener('dragover',e=>{if(S.visible()&&e.dataTransfer&&[...e.dataTransfer.types].includes('Files')){e.preventDefault();e.stopPropagation();}},true);
  document.addEventListener('drop',e=>{if(!S.visible()||!e.dataTransfer||!e.dataTransfer.files.length)return;e.preventDefault();e.stopPropagation();(async()=>{for(const f of [...e.dataTransfer.files]){if(isPdf(f)){const p=window.desktop&&window.desktop.pathOf(f);if(p)await S.openPath(p);else await S.openFile(f);}else if(/^image\//.test(f.type)&&S.active){pendingImg={id:await S.addImage(f)};S.tool='image';S.root().dataset.tool='image';S.emit('tool','image');S.toast('Click the page to place the image.');}else S.toast(f.name+' is not a PDF or an image.');}})().catch(S.fail);},true);
  document.addEventListener('paste',e=>{if(!S.visible()||/INPUT|TEXTAREA/.test(document.activeElement.tagName)||document.activeElement.isContentEditable)return;const f=[...e.clipboardData.files].find(x=>/^image\//.test(x.type));e.stopPropagation();if(f){e.preventDefault();(async()=>{pendingImg={id:await S.addImage(f)};S.tool='image';S.root().dataset.tool='image';S.emit('tool','image');S.toast('Click the page to place the image.');})().catch(S.fail);}},true);
})();
