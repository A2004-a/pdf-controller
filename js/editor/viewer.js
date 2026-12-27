/* Studio viewer: continuous, virtualised page view. Only pages near the screen exist in the DOM. */
(function(){
  const S=window.Studio,V=S.view={zoom:1,pages:[],live:new Map(),tool:'select'},GAP=18,PAD=28;
  let sc,inner,tops=[],queue=[],running=0,raf=0,settle=0;
  const h=S.h=(t,a,...k)=>{const e=document.createElement(t);for(const x in a||{}){const v=a[x];if(v==null||v===false)continue;if(x==='class')e.className=v;else if(x.startsWith('on'))e.addEventListener(x.slice(2),v);else if(x==='html')e.innerHTML=v;else if(x in e&&x!=='list'&&x!=='style'&&x!=='form')e[x]=v;else e.setAttribute(x,v===true?'':v);}k.flat().forEach(c=>c!=null&&c!==false&&e.append(c));return e;};
  V.mount=function(el){
    sc=el;inner=h('div',{class:'st-inner'});sc.append(inner);
    sc.addEventListener('scroll',()=>{if(!raf)raf=requestAnimationFrame(()=>{raf=0;V.sync();});},{passive:true});
    sc.addEventListener('wheel',e=>{if(!(e.ctrlKey||e.metaKey))return;e.preventDefault();V.setZoom(V.zoom*Math.exp(-Math.max(-60,Math.min(60,e.deltaY))*.01),e.clientX,e.clientY);},{passive:false});
    new ResizeObserver(()=>{if(S.active&&S.active.view.fit)V.fit(S.active.view.fit);else V.sync();}).observe(sc);
  };
  V.scroller=()=>sc;
  V.layout=function(){
    const d=S.active;if(!d||!sc)return;const z=V.zoom,w0=V.W;let y=PAD,mw=0;tops=[];V.pages=d.state.pages.map(p=>{const g=S.geo(p,d);tops.push(y);y+=g.h*z+GAP;mw=Math.max(mw,g.w*z);return {p,g};});
    inner.style.height=y+PAD-GAP+'px';inner.style.width=Math.max(sc.clientWidth,mw+PAD*2)+'px';V.W=Math.max(sc.clientWidth,mw+PAD*2);if(w0&&w0!==V.W&&d===V._d)sc.scrollLeft+=(V.W-w0)/2;else if(d!==V._d)sc.scrollLeft=(V.W-sc.clientWidth)/2;V._d=d;
    V.live.forEach((l,id)=>{const i=V.pages.findIndex(x=>x.p.id===id);if(i<0)drop(id);else place(l,i);});
    V.sync();
  };
  function place(l,i){const {p,g}=V.pages[i],z=V.zoom;l.i=i;l.p=p;l.g=g;l.el.style.cssText='width:'+g.w*z+'px;height:'+g.h*z+'px;top:'+tops[i]+'px;left:'+Math.max(PAD,(V.W-g.w*z)/2)+'px;--z:'+z;l.svg.setAttribute('viewBox','0 0 '+g.w+' '+g.h);l.gr.setAttribute('transform','matrix('+g.m.join(' ')+')');l.hits.setAttribute('transform','matrix('+g.m.join(' ')+')');l.el.setAttribute('aria-label','Page '+(i+1));}
  function drop(id){const l=V.live.get(id);if(!l)return;if(l.task)l.task.cancel();queue=queue.filter(x=>x!==l);l.dead=true;l.cv.width=l.cv.height=0;l.el.remove();V.live.delete(id);}
  V.at=y=>{let a=0,b=tops.length-1;while(a<b){const m=(a+b+1)>>1;if(tops[m]<=y)a=m;else b=m-1;}return a;};
  V.current=()=>sc?V.at(sc.scrollTop+sc.clientHeight*.35):0;
  V.sync=function(){
    if(!S.active||!sc||!tops.length)return;const t=sc.scrollTop,H=sc.clientHeight,a=Math.max(0,V.at(t)-1),b=Math.min(tops.length-1,V.at(t+H)+1),want=new Set();
    for(let i=a;i<=b;i++)want.add(V.pages[i].p.id);
    V.live.forEach((l,id)=>{if(!want.has(id)&&!l.pin)drop(id);});
    for(let i=a;i<=b;i++){const id=V.pages[i].p.id;let l=V.live.get(id);if(!l){l=make(i);V.live.set(id,l);inner.append(l.el);V.draw(l);}need(l);}
    const c=V.current();if(c!==V.cur){V.cur=c;S.emit('page',c);}
    S.active.view.top=t;
  };
  const NS='http://www.w3.org/2000/svg';
  function make(i){
    const cv=h('canvas'),svg=document.createElementNS(NS,'svg'),gr=document.createElementNS(NS,'g'),hits=document.createElementNS(NS,'g'),tl=h('div',{class:'textLayer'}),wl=h('div',{class:'wl'}),ui=h('div',{class:'ui'});
    svg.append(hits,gr);const el=h('div',{class:'pg',role:'region'},cv,tl,svg,wl,ui),l={el,cv,svg,gr,hits,tl,wl,ui};el.__l=l;place(l,i);return l;
  }
  /* ---------- rendering ---------- */
  const keyOf=l=>{const o=S.pageSource(l.p);return [Math.round(V.zoom*1000),l.g.rot,o?o.key:''].join('|');};
  function need(l){const k=keyOf(l);if(l.key===k||l.want===k)return;l.want=k;if(l.task)l.task.cancel();if(!queue.includes(l))queue.push(l);pump();}
  function pump(){
    const c=V.current();queue.sort((a,b)=>Math.abs(a.i-c)-Math.abs(b.i-c));
    while(running<2&&queue.length){const l=queue.shift();if(l.dead)continue;running++;paint(l).catch(e=>{if(!/cancel/i.test(e&&e.name||''))console.warn(e);}).finally(()=>{running--;if(!l.dead&&l.want&&l.key!==l.want&&!queue.includes(l)&&!l.fail)queue.push(l);pump();});}
  }
  async function paint(l){
    const k=l.want,z=V.zoom,p=l.p,dpr=Math.min(3,window.devicePixelRatio||1);let page=null;
    if(p.src==null){l.key=k;l.want=null;l.el.classList.add('ready');return;}
    const o=S.pageSource(p);if(o){await o.ready;page=o.page||(await S.active.pdfs.get(p.src).getPage(p.index+1));}else page=await S.active.pdfs.get(p.src).getPage(p.index+1);
    if(l.dead||l.want!==k)return;
    const s=Math.min(z*dpr,Math.sqrt(24e6/(l.g.w*l.g.h))),vp=page.getViewport({scale:s,rotation:l.g.rot}),c=h('canvas');c.width=Math.max(1,Math.round(vp.width));c.height=Math.max(1,Math.round(vp.height));
    const t=page.render({canvasContext:c.getContext('2d',{alpha:false}),viewport:vp,annotationMode:pdfjsLib.AnnotationMode.ENABLE_STORAGE,background:'#fff'});l.task=t;
    try{await t.promise;}catch(e){c.width=c.height=0;if(!/cancel/i.test(e.name)){l.fail=true;l.key=k;l.want=null;l.el.classList.add('ready','bad');}throw e;}finally{if(l.task===t)l.task=null;}
    if(l.dead){c.width=c.height=0;return;}
    const old=l.cv;old.replaceWith(c);old.width=old.height=0;l.cv=c;l.key=k;if(l.want===k)l.want=null;l.el.classList.add('ready');
    if(!V.t0){V.t0=performance.now();}
    text(l,page,k).catch(()=>{});widgets(l).catch(()=>{});
  }
  async function text(l,page,k){
    const tk=l.g.rot+'|'+(k.split('|')[2]);if(l.tk===tk)return;l.tk=tk;const vp=page.getViewport({scale:1,rotation:l.g.rot}),tc=await page.getTextContent();if(l.dead||l.tk!==tk)return;
    const n=h('div',{class:'textLayer'});n.style.setProperty('--scale-factor',1);await pdfjsLib.renderTextLayer({textContentSource:tc,container:n,viewport:vp}).promise;if(l.dead)return;n.append(h('div',{class:'eoc'}));l.tl.replaceWith(n);l.tl=n;
  }
  /* ---------- objects ---------- */
  V.draw=function(l,over){const list=S.objs(l.p.id);l.gr.innerHTML=(over||list).map(o=>S.svg(o)).join('');S.emit('drawn',l);};
  V.drawPage=pid=>{const l=V.live.get(pid);if(l)V.draw(l);};
  V.marks=function(l,quads,cls){l.hits.innerHTML=quads.map(q=>'<rect class="'+(q.cls||cls||'hit')+'" x="'+q[0]+'" y="'+q[1]+'" width="'+(q[2]-q[0])+'" height="'+(q[3]-q[1])+'"/>').join('');};
  /* ---------- form fields ---------- */
  async function widgets(l){
    const p=l.p,d=S.active;if(p.src!==d.main){return;}const key=l.g.rot+'';if(l.wk===key)return;l.wk=key;const pdf=d.pdfs.get(p.src),pg=await pdf.getPage(p.index+1),an=(await pg.getAnnotations()).filter(a=>a.subtype==='Widget'&&!a.hidden&&!a.readOnly&&(a.fieldType==='Tx'||a.fieldType==='Ch'||(a.fieldType==='Btn'&&(a.checkBox||a.radioButton))));
    if(l.dead)return;l.wl.textContent='';if(!an.length)return;let fresh=false;
    an.forEach(a=>{
      if(!pdf.annotationStorage.getRawValue(a.id)){pdf.annotationStorage.setValue(a.id,{noView:true});fresh=true;}
      const r=S.rectToView(l.g,a.rect),fm=d.state.form,has=a.fieldName in fm,cur=has?fm[a.fieldName]:a.fieldValue;let el;
      const set=v=>S.commit('Fill form',{form:Object.assign({},S.active.state.form,{[a.fieldName]:v})},{merge:'f:'+a.fieldName});
      if(a.fieldType==='Tx'){el=h(a.multiLine?'textarea':'input',{value:cur==null?'':cur,oninput:e=>set(e.target.value)});if(!a.multiLine)el.type=a.password?'password':'text';if(a.maxLen>0)el.maxLength=a.maxLen;const fs=(a.defaultAppearanceData&&a.defaultAppearanceData.fontSize)||Math.min(14,(r[3]-r[1])*(a.multiLine?.2:.66));el.style.fontSize='calc('+Math.max(6,fs)+'px * var(--z))';el.style.textAlign=['left','center','right'][a.textAlignment]||'left';}
      else if(a.fieldType==='Ch'){el=h('select',{multiple:!!a.multiSelect,onchange:e=>set(a.multiSelect?[...e.target.selectedOptions].map(x=>x.value):e.target.value)});const c=[].concat(cur==null?[]:cur);if(!a.multiSelect&&!c.length)el.append(h('option',{value:''},''));(a.options||[]).forEach(x=>{const o=h('option',{value:x.exportValue},x.displayValue);if(c.includes(x.exportValue)||c.includes(x.displayValue))o.selected=true;el.append(o);});el.style.fontSize='calc('+Math.min(13,(r[3]-r[1])*.62)+'px * var(--z))';}
      else if(a.radioButton){el=h('input',{type:'radio',name:'w-'+d.id+a.fieldName,value:a.buttonValue,checked:cur===a.buttonValue,onchange:e=>e.target.checked&&set(a.buttonValue)});}
      else el=h('input',{type:'checkbox',checked:has?!!cur&&cur!=='Off':cur!=null&&cur!=='Off'&&cur===a.exportValue,onchange:e=>set(e.target.checked)});
      el.dataset.field=a.fieldName;el.setAttribute('aria-label',a.alternativeText||a.fieldName);el.classList.add('w');const g=l.g;Object.assign(el.style,{left:r[0]/g.w*100+'%',top:r[1]/g.h*100+'%',width:(r[2]-r[0])/g.w*100+'%',height:(r[3]-r[1])/g.h*100+'%'});l.wl.append(el);
    });
    if(fresh){l.key=null;l.want=null;need(l);}
  }
  V.syncForm=function(){const f=S.active.state.form;V.live.forEach(l=>{if(l.wl.contains(document.activeElement))return;l.wk=null;if(l.wl.childElementCount)widgets(l);});};
  /* ---------- zoom & navigation ---------- */
  V.setZoom=function(z,cx,cy,keep){
    z=Math.max(.1,Math.min(8,z));if(!sc||!S.active)return;const r=sc.getBoundingClientRect(),px=(cx==null?r.left+r.width/2:cx)-r.left,py=(cy==null?r.top+Math.min(r.height/2,200):cy)-r.top,i=V.at(sc.scrollTop+py),P=V.pages[i];
    let fx=0,fy=0;if(P){const left=Math.max(PAD,(V.W-P.g.w*V.zoom)/2);fx=(sc.scrollLeft+px-left)/V.zoom;fy=(sc.scrollTop+py-tops[i])/V.zoom;}
    V.zoom=z;S.active.view.zoom=z;if(!keep)S.active.view.fit=null;V.layoutQuiet();
    if(P){const left=Math.max(PAD,(V.W-P.g.w*z)/2);sc.scrollTop=tops[i]+fy*z-py;sc.scrollLeft=left+fx*z-px;}
    clearTimeout(settle);settle=setTimeout(()=>V.sync(),90);S.emit('zoom',z);
  };
  V.layoutQuiet=function(){const s=V.sync;V.sync=()=>{};try{V.layout();}finally{V.sync=s;}};
  V.fit=function(mode){const d=S.active;if(!d||!V.pages.length&&!d.state.pages.length)return;const g=S.geo(d.state.pages[Math.max(0,Math.min(V.cur||0,d.state.pages.length-1))],d),w=(sc.clientWidth-PAD*2)/g.w,hh=(sc.clientHeight-PAD*2)/g.h;d.view.fit=mode;V.setZoom(mode==='page'?Math.min(w,hh):Math.min(w,2.2),null,null,true);};
  V.goto=function(i,rect,smooth){i=Math.max(0,Math.min(tops.length-1,i));let y=tops[i]-12;if(rect){const v=S.rectToView(V.pages[i].g,rect);y=tops[i]+v[1]*V.zoom-sc.clientHeight*.35;}sc.scrollTo({top:y,behavior:smooth&&Math.abs(y-sc.scrollTop)<3000?'smooth':'auto'});V.sync();};
  V.reset=function(){[...V.live.keys()].forEach(drop);V.cur=-1;const d=S.active;if(!d||!sc)return;if(d.view.zoom&&!d.view.fit){V.zoom=d.view.zoom;V.layout();S.emit('zoom',V.zoom);}else{const t=d.view.top;V.layoutQuiet();V.fit(d.view.fit||'width');d.view.top=t;}sc.scrollTop=d.view.top||0;V.sync();};
  V.refresh=l=>need(l);
  S.on('layout',()=>{V.layout();});
  S.on('change',e=>{
    if(e.all){V.reset();return;}const st=S.active.state,pv=e.prev;
    if(!pv||pv.pages!==st.pages)V.layout();
    V.live.forEach((l,id)=>{if(!pv||pv.objects[id]!==st.objects[id]){V.draw(l);need(l);}});
    if(pv&&pv.form!==st.form)V.syncForm();
  });
})();
