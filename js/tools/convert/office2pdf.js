/* Tools: Word / PowerPoint / Excel -> PDF */
(function(){
if(window.__pdfcMissing) return;
/* ===== Step 2: Word / PowerPoint / Excel -> PDF (runs in the browser; text, lists and tables are kept) ===== */
(function(){
  const L=()=>PDFLib;
  async function writer(size,landscape,margin){
    const doc=await L().PDFDocument.create(), F={r:await doc.embedFont(L().StandardFonts.Helvetica),b:await doc.embedFont(L().StandardFonts.HelveticaBold)};
    const ok=new Set(F.r.getCharacterSet()), cv=document.createElement('canvas'), cx=cv.getContext('2d');
    const PD={a4:[595.28,841.89],letter:[612,792],legal:[612,1008],a5:[419.53,595.28],a3:[841.89,1190.55]};let [W,H]=PD[size]||PD.a4; if(landscape){const t=W;W=H;H=t;}
    const m=margin||50; let page=null,y=0;
    const np=()=>{page=doc.addPage([W,H]);y=H-m;};
    const img=t=>{for(const c of t){if(!ok.has(c.codePointAt(0))&&!/\s/.test(c))return true;}return false;};
    const clean=t=>t.replace(/[\u200b\ufeff\u00ad]/g,'').replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\t/g,'    ').replace(/[\r\n]+/g,' ');
    const meas=(t,sz,b)=>{if(img(t)){cx.font=(b?'bold ':'')+sz+'px sans-serif';return cx.measureText(t).width;}return F[b?'b':'r'].widthOfTextAtSize(t,sz);};
    function wrap(t,sz,b,maxW){t=clean(t);const out=[];let cur='';for(const w of t.split(' ')){let tr=cur?cur+' '+w:w;if(meas(tr,sz,b)<=maxW||!cur){cur=tr;}else{out.push(cur);cur=w;}
      while(meas(cur,sz,b)>maxW&&cur.length>1){let k=cur.length;while(k>1&&meas(cur.slice(0,k),sz,b)>maxW)k--;out.push(cur.slice(0,k));cur=cur.slice(k);}}
      if(cur)out.push(cur);return out.length?out:[''];}
    const rgbCss=c=>c&&c.red!=null?'rgb('+Math.round(c.red*255)+','+Math.round(c.green*255)+','+Math.round(c.blue*255)+')':'#222';
    async function draw(t,x,sz,b,col){
      if(!t)return;
      if(img(t)){const sc=3,w=Math.ceil(meas(t,sz,b)*sc)+4,h=Math.ceil(sz*1.4*sc);cv.width=w;cv.height=h;cx.font=(b?'bold ':'')+(sz*sc)+'px sans-serif';cx.fillStyle=rgbCss(col);cx.textBaseline='alphabetic';cx.fillText(t,2,sz*1.05*sc);
        const png=await doc.embedPng(cv.toDataURL('image/png'));cv.width=cv.height=0;page.drawImage(png,{x,y:y-sz*0.3,width:w/sc,height:h/sc});}
      else page.drawText(t,{x,y,size:sz,font:F[b?'b':'r'],color:col||L().rgb(0.1,0.12,0.16)});
    }
    return {doc,W,H,m,newPage:np,
      get y(){return y;},set y(v){y=v;},
      ensure(h){if(!page||y-h<m)np();},
      async para(t,sz,b,indent,gap,bullet){
        const mw=W-2*m-(indent||0),lines=wrap(t,sz,b,mw);
        for(let i=0;i<lines.length;i++){this.ensure(sz*1.4);y-=sz*1.2;if(i===0&&bullet)await draw('\u2022',m+(indent||0)-12,sz,false);await draw(lines[i],m+(indent||0),sz,b);y-=sz*0.2;}
        y-=(gap==null?sz*0.5:gap);
      },
      async table(rows,sz){
        if(!rows.length)return;const nc=Math.max(...rows.map(r=>r.length)),mw=W-2*m;
        const want=Array.from({length:nc},(_,c)=>Math.min(40,Math.max(4,...rows.map(r=>String(r[c]==null?'':r[c]).length))));
        const tot=want.reduce((a,b)=>a+b,0),cw=want.map(w=>Math.max(28,mw*w/tot)),pad=3;
        for(let ri=0;ri<rows.length;ri++){
          const cells=cw.map((w,c)=>wrap(String(rows[ri][c]==null?'':rows[ri][c]),sz,ri===0,w-2*pad));
          const lh=sz*1.25,rh=Math.max(...cells.map(c=>c.length))*lh+2*pad;
          this.ensure(Math.min(rh,H-2*m));let x=m;
          for(let c=0;c<nc;c++){page.drawRectangle({x,y:y-rh,width:cw[c],height:rh,borderColor:L().rgb(0.75,0.75,0.78),borderWidth:0.5,color:ri===0?L().rgb(0.95,0.95,0.97):undefined});
            const sv=y;let yy=y-pad;for(const ln of cells[c]){y=yy-sz;await draw(ln,x+pad,sz,ri===0);yy-=lh;}y=sv;x+=cw[c];}
          y-=rh;
        }
        y-=sz;
      },
      save(){return doc.save();}
    };
  }
  async function wordBlocks(file){
    await window.__lazyLib('mammoth');
    const r=await mammoth.convertToHtml({arrayBuffer:await file.arrayBuffer()},{convertImage:mammoth.images.imgElement(()=>Promise.resolve({src:''}))});
    const root=new DOMParser().parseFromString('<body>'+r.value+'</body>','text/html').body,out=[];
    (function walk(n,li){for(const e of n.children){const t=e.tagName;
      if(/^H[1-6]$/.test(t))out.push({k:'h',l:+t[1],t:e.textContent});
      else if(t==='P'){const x=e.textContent.trim();if(x)out.push({k:li?'li':'p',t:x,b:!!e.querySelector('strong')&&e.textContent.trim()===(e.querySelector('strong').textContent||'').trim()});}
      else if(t==='UL'||t==='OL'){let i=0;for(const l of e.children){i++;const x=l.cloneNode(true);x.querySelectorAll('ul,ol').forEach(z=>z.remove());out.push({k:'li',t:(t==='OL'?i+'. ':'')+x.textContent.trim(),o:t==='OL'});l.querySelectorAll(':scope>ul,:scope>ol').forEach(z=>walk({children:[z]},true));}}
      else if(t==='TABLE')out.push({k:'tb',rows:[...e.querySelectorAll('tr')].map(tr=>[...tr.children].map(c=>c.textContent.trim()))});
      else walk(e,li);}})(root,false);
    return out;
  }
  async function pptSlides(file){
    const z=await JSZip.loadAsync(await file.arrayBuffer());
    const names=Object.keys(z.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.match(/(\d+)\.xml/)[1])-parseInt(b.match(/(\d+)\.xml/)[1]));
    const slides=[];
    for(const n of names){const x=new DOMParser().parseFromString(await z.files[n].async('string'),'application/xml'),ps=[];
      x.querySelectorAll('p').forEach(p=>{if(p.localName!=='p')return;const t=[...p.getElementsByTagName('*')].filter(e=>e.localName==='t').map(e=>e.textContent).join('').trim();if(t)ps.push(t);});
      slides.push(ps);}
    return slides;
  }
  async function sheets(file){
    await window.__lazyLib('XLSX');
    const buf=await file.arrayBuffer(),u=new Uint8Array(buf);let wb=null;
    if(/\.(xls[xmb]|ods)$/i.test(file.name)&&!((u[0]===0x50&&u[1]===0x4B)||(u[0]===0xD0&&u[1]===0xCF)))throw new Error('This file is damaged or is not a real spreadsheet.');
    /* CSV files rarely say how they are encoded: read them as UTF-8 when that fits, so names in any language stay right */
    if(/\.(csv|tsv|txt)$/i.test(file.name)){try{wb=XLSX.read(new TextDecoder('utf-8',{fatal:true}).decode(u),{type:'string',cellDates:true});}catch(e){wb=null;}}
    if(!wb)wb=XLSX.read(buf,{type:'array',cellDates:true});
    return wb.SheetNames.map(n=>({name:n,rows:XLSX.utils.sheet_to_json(wb.Sheets[n],{header:1,raw:false,defval:''}).filter(r=>r.some(c=>String(c).trim()!==''))}));
  }
  /* ===== Step 23/2: layout-aware Word engine (pictures, fonts, colours, numbering, tables incl. merged cells, text boxes, footnotes/endnotes, sections, columns) ===== */
  async function docxToPdf(file,size){
    const z=await JSZip.loadAsync(await file.arrayBuffer());
    const rd=async n=>z.file(n)?new DOMParser().parseFromString(await z.file(n).async('string'),'application/xml'):null;
    const D=await rd('word/document.xml'); if(!D)throw new Error('This is not a valid .docx file.');
    const ST=await rd('word/styles.xml'),NU=await rd('word/numbering.xml'),RL=await rd('word/_rels/document.xml.rels');
    const kids=(e,n)=>e?[...e.children].filter(c=>c.localName===n):[], kid=(e,n)=>kids(e,n)[0]||null;
    const av=(e,n)=>e?e.getAttribute('w:'+n):null, on=e=>!/^(0|false|off|none)$/i.test(av(e,'val')||'1');
    const tg=(rp,n,p)=>{const e=kid(rp,n);return e?on(e):p;};
    const THF={},TH=await rd('word/theme/theme1.xml');
    if(TH){const g=n=>{const e=TH.getElementsByTagNameNS('*',n)[0],l=e&&e.getElementsByTagNameNS('*','latin')[0];return l?l.getAttribute('typeface'):null;};THF.major=g('majorFont');THF.minor=g('minorFont');}
    const thf=k=>!k?null:((/major/i.test(k)?THF.major:THF.minor)||null);
    /* theme colours (shapes / text boxes) */
    const THC={};
    if(TH){const cs=TH.getElementsByTagNameNS('*','clrScheme')[0];if(cs)[...cs.children].forEach(c=>{const v=c.firstElementChild;if(v)THC[c.localName]=/^[0-9a-f]{6}$/i.test(v.getAttribute('val')||'')?v.getAttribute('val'):(v.getAttribute('lastClr')||'000000');});}
    const SCH={tx1:'dk1',bg1:'lt1',tx2:'dk2',bg2:'lt2'};
    const colOf=holder=>{
      const c=holder&&[...holder.children].find(k=>/^(srgbClr|schemeClr|sysClr|prstClr)$/.test(k.localName));if(!c)return null;
      let hx=c.localName==='srgbClr'?c.getAttribute('val'):c.localName==='schemeClr'?(THC[SCH[c.getAttribute('val')]||c.getAttribute('val')]||'808080'):c.localName==='sysClr'?(c.getAttribute('lastClr')||'000000'):({white:'ffffff',black:'000000'}[c.getAttribute('val')]||'808080');
      if(!/^[0-9a-f]{6}$/i.test(hx||''))hx='808080';
      let r=parseInt(hx.slice(0,2),16),g=parseInt(hx.slice(2,4),16),b=parseInt(hx.slice(4,6),16);
      {const mods=[...c.children].filter(m=>m.getAttribute('val')!=null).map(m=>[m.localName,(+m.getAttribute('val'))/100000]).filter(q=>isFinite(q[1]));const o=window.__oxMods(r,g,b,mods);r=o[0];g=o[1];b=o[2];}
      const q=n=>Math.max(0,Math.min(255,Math.round(n))).toString(16).padStart(2,'0');return '#'+q(r)+q(g)+q(b);};
    const shapeLook=(sp,st)=>{let fill,line,lw=0.75;
      if(sp){if(kid(sp,'noFill'))fill=null;else if(kid(sp,'solidFill'))fill=colOf(kid(sp,'solidFill'));
        else if(kid(sp,'gradFill')){const gs=kid(sp,'gradFill').getElementsByTagNameNS('*','gs')[0];fill=gs?colOf(gs):undefined;}
        const ln=kid(sp,'ln');if(ln){if(ln.getAttribute('w'))lw=Math.max(.25,+ln.getAttribute('w')/12700);if(kid(ln,'noFill'))line=null;else if(kid(ln,'solidFill'))line=colOf(kid(ln,'solidFill'));}}
      if(st){const fr=kid(st,'fillRef'),lr=kid(st,'lnRef');
        if(fill===undefined&&fr&&fr.getAttribute('idx')!=='0')fill=colOf(fr);
        if(line===undefined&&lr&&lr.getAttribute('idx')!=='0')line=colOf(lr);}
      return {fill:fill||null,line:line||null,lw};};
    /* footnotes / endnotes */
    const FNX={},ENX={};
    for(const [fl,mp] of [['word/footnotes.xml',FNX],['word/endnotes.xml',ENX]]){const X=await rd(fl);
      if(X)[...X.documentElement.children].forEach(n=>{const t=av(n,'type');if(!t||t==='normal')mp[av(n,'id')]=n;});}
    const HL={yellow:'#ffff00',green:'#00ff00',cyan:'#00ffff',magenta:'#ff00ff',red:'#ff0000',blue:'#0000ff',lightGray:'#d3d3d3',darkYellow:'#808000'};
    const R=(rp,b)=>{const o=Object.assign({},b);if(!rp)return o;
      const f=kid(rp,'rFonts');if(f)o.font=av(f,'ascii')||av(f,'hAnsi')||thf(av(f,'asciiTheme')||av(f,'hAnsiTheme'))||o.font;
      const sz=kid(rp,'sz');if(sz){const szv=(+av(sz,'val'))/2;if(szv>0)o.sz=szv;}
      o.b=tg(rp,'b',o.b);o.i=tg(rp,'i',o.i);o.st=tg(rp,'strike',o.st);o.u=tg(rp,'u',o.u);
      const c=kid(rp,'color');if(c&&/^[0-9a-f]{6}$/i.test(av(c,'val')||''))o.col='#'+av(c,'val');
      const h=kid(rp,'highlight');if(h&&HL[av(h,'val')])o.hl=HL[av(h,'val')];
      const sh=kid(rp,'shd');if(sh&&/^[0-9a-f]{6}$/i.test(av(sh,'fill')||''))o.hl='#'+av(sh,'fill');
      const va=kid(rp,'vertAlign');if(va)o.va=av(va,'val');
      if(tg(rp,'caps',false))o.caps=true;
      return o;};
    const P=(pp,b)=>{const o=Object.assign({},b);if(!pp)return o;
      const j=kid(pp,'jc');if(j)o.jc=av(j,'val');
      const i=kid(pp,'ind');if(i){['left','start','right','end','firstLine','hanging'].forEach(k=>{const v=av(i,k);if(v!=null)o['i_'+k]=+v/20;});}
      const s=kid(pp,'spacing');if(s){if(av(s,'before')!=null)o.bef=+av(s,'before')/20;if(av(s,'after')!=null)o.aft=+av(s,'after')/20;
        if(av(s,'line')!=null){o.ln=+av(s,'line');o.lr=av(s,'lineRule')||'auto';}}
      const n=kid(pp,'numPr');if(n){const id=kid(n,'numId'),lv=kid(n,'ilvl');if(id)o.numId=av(id,'val');if(lv)o.ilvl=+av(lv,'val');}
      if(tg(pp,'pageBreakBefore',false))o.pbb=true;
      const sh=kid(pp,'shd');if(sh){const fl=av(sh,'fill');o.shd=/^[0-9a-f]{6}$/i.test(fl||'')?'#'+fl:null;}
      const bd=kid(pp,'pBdr');if(bd){const q={};['top','left','bottom','right'].forEach(k=>{const e=kid(bd,k);if(e&&!/^(nil|none)$/i.test(av(e,'val')||'single')){const c=av(e,'color');q[k]={w:Math.max(.25,(+av(e,'sz')||4)/8),sp:+av(e,'space')||0,col:/^[0-9a-f]{6}$/i.test(c||'')?'#'+c:'#000000'};}});o.bd=Object.keys(q).length?q:null;}
      const tb=kid(pp,'tabs');if(tb){const a=(o.tabs||[]).slice();kids(tb,'tab').forEach(e=>{const v=av(e,'val'),ps=+av(e,'pos')/20,i=a.findIndex(q=>q.pos===ps);if(v==='clear'){if(i>=0)a.splice(i,1);}else{const q={pos:ps,v:v,l:av(e,'leader')};if(i>=0)a[i]=q;else a.push(q);}});a.sort((p,q)=>p.pos-q.pos);o.tabs=a;}
      return o;};
    const sty={};let dR={sz:11,font:'Calibri'},dP={bef:0,aft:0,ln:240,lr:'auto'},defId=null;
    if(ST){const dd=kid(ST.documentElement,'docDefaults');
      if(dd){dR=R(kid(kid(dd,'rPrDefault'),'rPr'),dR);dP=P(kid(kid(dd,'pPrDefault'),'pPr'),dP);}
      kids(ST.documentElement,'style').forEach(s=>{const b=kid(s,'basedOn');sty[av(s,'styleId')]={based:b?av(b,'val'):null,pp:kid(s,'pPr'),rp:kid(s,'rPr'),def:av(s,'default')==='1'&&av(s,'type')==='paragraph'};if(sty[av(s,'styleId')].def)defId=av(s,'styleId');});}
    const chain=id=>{const a=[];let s=sty[id],g=0;while(s&&g++<20){a.unshift(s);s=sty[s.based];}return a;};
    const styR=id=>chain(id).reduce((o,s)=>R(s.rp,o),dR), styP=id=>chain(id).reduce((o,s)=>P(s.pp,o),dP);
    /* numbering */
    const abs={},nums={},cnt={};
    if(NU){kids(NU.documentElement,'abstractNum').forEach(a=>{const lv={};kids(a,'lvl').forEach(l=>{const f=kid(l,'numFmt'),t=kid(l,'lvlText'),ind=kid(kid(l,'pPr'),'ind');
        lv[+av(l,'ilvl')]={fmt:f?av(f,'val'):'decimal',txt:t?av(t,'val'):'',left:ind&&av(ind,'left')!=null?+av(ind,'left')/20:36,hang:ind&&av(ind,'hanging')!=null?+av(ind,'hanging')/20:18,start:kid(l,'start')?+av(kid(l,'start'),'val'):1};});abs[av(a,'abstractNumId')]=lv;});
      kids(NU.documentElement,'num').forEach(n=>{nums[av(n,'numId')]=av(kid(n,'abstractNumId'),'val');});}
    const roman=n=>{const m=[[1000,'m'],[900,'cm'],[500,'d'],[400,'cd'],[100,'c'],[90,'xc'],[50,'l'],[40,'xl'],[10,'x'],[9,'ix'],[5,'v'],[4,'iv'],[1,'i']];let s='';for(const [v,r] of m)while(n>=v){s+=r;n-=v;}return s;};
    const fmtN=(n,f)=>f==='lowerLetter'?String.fromCharCode(96+((n-1)%26)+1):f==='upperLetter'?String.fromCharCode(64+((n-1)%26)+1):f==='lowerRoman'?roman(n):f==='upperRoman'?roman(n).toUpperCase():String(n);
    function label(p){const a=abs[nums[p.numId]];if(!a||!a[p.ilvl||0])return null;const lv=a[p.ilvl||0],k=nums[p.numId],c=cnt[k]=cnt[k]||[];
      const l=p.ilvl||0;c.length=l+1;for(let i=0;i<=l;i++)if(c[i]==null)c[i]=(a[i]?a[i].start:1)-(i===l?1:0);c[l]++;
      if(lv.fmt==='bullet'||lv.fmt==='none')return {t:lv.fmt==='none'?'':'\u2022',lv};
      return {t:lv.txt.replace(/%(\d)/g,(m,d)=>fmtN(c[d-1]!=null?c[d-1]:1,(a[d-1]||lv).fmt)),lv};}
    /* sections: every w:sectPr closes a section (own page size, margins, columns, headers/footers, numbering) */
    const body=kid(D.documentElement,'body');if(!body)throw new Error('This is not a valid .docx file.');const fsp=kid(body,'sectPr');
    const secs=[];
    {let cur=[];for(const e of body.children){if(e.localName==='sectPr')continue;cur.push(e);const s=e.localName==='p'?kid(kid(e,'pPr'),'sectPr'):null;if(s){secs.push({sp:s,els:cur});cur=[];}}
      if(cur.length||!secs.length)secs.push({sp:fsp,els:cur});}
    const SETX=await rd('word/settings.xml'),evenOdd=(()=>{const e=SETX&&SETX.getElementsByTagNameNS('*','evenAndOddHeaders')[0];return !!e&&on(e);})();
    const PGD={a4:[595.28,841.89],letter:[612,792],legal:[612,1008],a5:[419.53,595.28],a3:[841.89,1190.55]},[baseW,baseH]=PGD[size]||PGD.a4,oriEl=document.getElementById('word2pdf-orient'),ori=oriEl?oriEl.value:'auto';
    let LNK=null,LNKLAST=null;
    const addLink=(pg,x,y,w,h,url)=>{try{const L=LNKLAST;
      if(L&&L.pg===pg&&L.url===url&&Math.abs(L.y-y)<0.5&&Math.abs(L.x2-x)<1.5){L.x2=x+w;L.d.set(PDFLib.PDFName.of('Rect'),doc.context.obj([L.x1,y,L.x2,y+h]));return;}
      const d=doc.context.obj({Type:'Annot',Subtype:'Link',Rect:[x,y,x+w,y+h],Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFLib.PDFString.of(url)}});
      pg.node.addAnnot(doc.context.register(d));LNKLAST={pg,url,y,x1:x,x2:x+w,d};}catch(e){}};
    secs.forEach(s=>{
      const pg=kid(s.sp,'pgSz'),pmm=kid(s.sp,'pgMar'),mgf=k=>pmm&&av(pmm,k)!=null?+av(pmm,k)/20:72;
      let w=baseW,h=baseH;
      if(size==='doc'&&pg&&av(pg,'w')){w=+av(pg,'w')/20;h=+av(pg,'h')/20;}
      else if(pg&&+av(pg,'w')>+av(pg,'h')&&w<h){const t=w;w=h;h=t;}
      if(ori==='landscape'&&w<h){const t=w;w=h;h=t;}else if(ori==='portrait'&&w>h){const t=w;w=h;h=t;}
      s.PW=w;s.PH=h;s.pm=pmm;s.M={t:mgf('top'),b:mgf('bottom'),l:mgf('left'),r:mgf('right')};s.CW=w-s.M.l-s.M.r;
      const cl=kid(s.sp,'cols'),n=Math.max(1,+av(cl,'num')||1),gap=cl&&av(cl,'space')!=null?+av(cl,'space')/20:36;
      s.cols={n,gap,sep:!!cl&&/^(1|true|on)$/i.test(av(cl,'sep')||'')};
      const ty=kid(s.sp,'type');s.type=ty&&av(ty,'val')?av(ty,'val'):'nextPage';
      s.titlePg=tg(s.sp,'titlePg',false);
      const pn=kid(s.sp,'pgNumType');s.start=pn&&av(pn,'start')!=null?+av(pn,'start'):null;
      /* page borders (w:pgBorders) */
      s.pb=null;const pbe=kid(s.sp,'pgBorders');
      if(pbe){const o={from:av(pbe,'offsetFrom')||'page',disp:av(pbe,'display')||'allPages',sd:{}};
        ['top','left','bottom','right'].forEach(k=>{const e=kid(pbe,k);if(!e)return;const v=av(e,'val')||'single';if(/^(nil|none)$/i.test(v))return;const c=av(e,'color');
          o.sd[k]={v,w:Math.min(12,Math.max(0.25,(+av(e,'sz')||4)/8)),sp:Math.min(31,+av(e,'space')||0),col:/^[0-9a-f]{6}$/i.test(c||'')?'#'+c:'#000000'};});
        if(Object.keys(o.sd).length)s.pb=o;}});
    let PW=secs[0].PW,PH=secs[0].PH,M=Object.assign({},secs[0].M),CW=secs[0].CW,SEC=secs[0],COLW=CW;
    /* fonts */
    const doc=await PDFLib.PDFDocument.create(),F={},FS={};
    for(const f of ['h','t','c'])for(let v=0;v<4;v++){const nm={h:['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique'],t:['TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic'],c:['Courier','CourierBold','CourierOblique','CourierBoldOblique']}[f][v];
      F[f+v]=await doc.embedFont(PDFLib.StandardFonts[nm]);FS[f+v]=new Set(F[f+v].getCharacterSet());}
    const fam=n=>{n=n||'';return /courier|consolas|mono|lucida console/i.test(n)?'c':(/times|georgia|cambria|garamond|serif|palatino|book|minion|constantia/i.test(n)&&!/sans/i.test(n))?'t':'h';};
    const fk=s=>fam(s.font)+((s.b?1:0)+(s.i?2:0)===3?3:s.b?1:s.i?2:0);
    const cv=document.createElement('canvas'),cx=cv.getContext('2d');
    const esz=s=>(s.va?s.sz*0.65:s.sz);
    const fnt=s=>(s.i?'italic ':'')+(s.b?'bold ':'')+esz(s)+'px "'+(s.font||'Arial')+'",sans-serif';
    const encOK=(t,s)=>{const set=FS[fk(s)];for(const c of t)if(!set.has(c.codePointAt(0)))return false;return true;};
    const meas=(t,s)=>encOK(t,s)?F[fk(s)].widthOfTextAtSize(t,esz(s)):(cx.font=fnt(s),cx.measureText(t).width);
    /* images */
    const rel={};if(RL)[...RL.documentElement.children].forEach(r=>{rel[r.getAttribute('Id')]=r.getAttribute('Target');});
    const imc={};
    const normDocx=t=>{const raw=String(t||'').replace(/^\//,'');const parts=raw.startsWith('word/')?[]:['word'];raw.split('/').forEach(s=>{if(s==='..'){if(parts.length>1)parts.pop();}else if(s&&s!=='.')parts.push(s);});return parts.join('/');};
    async function getImg(rid,crop,rm){rm=rm||RM;const key=rid+'|'+(crop?crop.join():'')+'|'+RMK;if(key in imc)return imc[key];imc[key]=null;
      let bm=null,c=null;
      try{const tgt=rm[rid];if(!tgt)return null;const p=normDocx(tgt),zf=z.file(p);if(!zf)return null;const by=await zf.async('uint8array');
        const png=by[0]===0x89&&by[1]===0x50,jpg=by[0]===0xff&&by[1]===0xd8,cr=!!crop&&crop.some(v=>v>0);
        if(!cr&&png)imc[key]=await doc.embedPng(by);else if(!cr&&jpg)imc[key]=await doc.embedJpg(by);
        else{bm=await createImageBitmap(new Blob([by]));const c0=cr?crop:[0,0,0,0],sx=bm.width*c0[0],sy=bm.height*c0[1],sw=Math.max(1,bm.width*(1-c0[0]-c0[2])),sh=Math.max(1,bm.height*(1-c0[1]-c0[3]));
          c=document.createElement('canvas');c.width=Math.round(sw);c.height=Math.round(sh);c.getContext('2d').drawImage(bm,sx,sy,sw,sh,0,0,c.width,c.height);imc[key]=await doc.embedPng(c.toDataURL('image/png'));}
      }catch(e){imc[key]=null;}finally{if(c)c.width=c.height=0;if(bm&&bm.close)try{bm.close();}catch(_){}}return imc[key];}
    let RM=rel,RMK='b',HF=false,FLD={p:1,n:1};
    /* paragraph layout */
    const hex=h=>{h=String(h||'').replace('#','');if(!/^[0-9a-f]{6}$/i.test(h))h='000000';return PDFLib.rgb(parseInt(h.substr(0,2),16)/255,parseInt(h.substr(2,2),16)/255,parseInt(h.substr(4,2),16)/255);};
    let INCELL=0,FNMODE=false,FNN=0,ENN=0,FNCUR='';const fnLay={},enList=[];
    const bh=b=>b.k==='p'?b.bef+b.aft+b.lines.reduce((a,l)=>a+l.h,0):b.rows.reduce((a,r)=>a+r.h,0)+4;
    /* where a floating object sits horizontally (cl/cw = column left/width, pl = page left, all in one coordinate system) */
    function fxPos(f,cl,cw,pl){const H=f.H;let b0=cl,b1=cl+cw;
      if(H.f==='page'){b0=pl;b1=pl+PW;}else if(H.f==='leftMargin'||H.f==='insideMargin'){b0=pl;b1=pl+M.l;}else if(H.f==='rightMargin'||H.f==='outsideMargin'){b0=pl+PW-M.r;b1=pl+PW;}
      return H.a?(/center/.test(H.a)?(b0+b1-f.w)/2:/right|outside/.test(H.a)?b1-f.w:b0):b0+H.o;}
    const wrapOf=an=>{const w=[...an.children].find(k=>/^wrap(Square|Tight|Through|TopAndBottom|None)$/.test(k.localName));
      const d=n=>(+an.getAttribute(n)||0)/12700;return {k:w?w.localName.slice(4):'None',side:(w&&w.getAttribute('wrapText'))||'bothSides',dl:d('distL'),dr:d('distR'),dt:d('distT'),db:d('distB')};};
    const nz=(v,d)=>v==null?d:v;
    const vlen=s=>{if(s==null)return 0;const m=/^(-?[\d.]+)\s*(pt|in|cm|mm|px|pc|em)?/i.exec(String(s));if(!m)return 0;return (+m[1])*({pt:1,in:72,cm:28.3465,mm:2.83465,px:.75,pc:12,em:12}[(m[2]||'pt').toLowerCase()]);};
    const VCOL={white:'#ffffff',black:'#000000',red:'#ff0000',yellow:'#ffff00',blue:'#0000ff',green:'#008000',lime:'#00ff00',gray:'#808080',grey:'#808080',silver:'#c0c0c0',orange:'#ffa500',navy:'#000080',teal:'#008080',purple:'#800080',maroon:'#800000',aqua:'#00ffff',fuchsia:'#ff00ff'};
    const vcol=s=>{if(!s)return null;s=String(s).trim().split(/\s/)[0];if(/^#[0-9a-f]{6}$/i.test(s))return s.toLowerCase();if(/^#[0-9a-f]{3}$/i.test(s))return '#'+s[1]+s[1]+s[2]+s[2]+s[3]+s[3];return VCOL[s.toLowerCase()]||null;};
    /* one shape / text box item: geometry, colours and its laid-out text */
    function mkItem(k,x,y,w,h,auto){
      const spPr=kid(k,'spPr'),g=spPr&&kid(spPr,'prstGeom'),look=shapeLook(spPr,kid(k,'style')),tx=kid(kid(k,'txbx'),'txbxContent'),bp=kid(k,'bodyPr');
      const iv=n=>bp&&bp.getAttribute(n)!=null?+bp.getAttribute(n)/12700:null;
      const ins={l:nz(iv('lIns'),7.2),t:nz(iv('tIns'),3.6),r:nz(iv('rIns'),7.2),b:nz(iv('bIns'),3.6)};
      let bl=null,ch=0;
      if(tx){INCELL++;try{bl=layoutB(tx,Math.max(10,w-ins.l-ins.r));}finally{INCELL--;}ch=bl.reduce((a,q)=>a+bh(q),0);
        if(auto&&bp&&bp.getElementsByTagNameNS('*','spAutoFit')[0]&&ch+ins.t+ins.b>h)h=ch+ins.t+ins.b;}
      return {x,y,w,h,geom:g?g.getAttribute('prst'):'rect',fill:look.fill,line:look.line,lw:look.lw,bl,ch,ins,anc:(bp&&bp.getAttribute('anchor'))||'t'};}
    function dmlShape(c,an,inl,pos){
      const holder=an||inl,ext=holder.getElementsByTagNameNS('*','extent')[0];if(!ext)return null;
      let w=+ext.getAttribute('cx')/12700,h=+ext.getAttribute('cy')/12700;const items=[],grp=c.getElementsByTagNameNS('*','wgp')[0];
      if(grp){const gx=kid(kid(grp,'grpSpPr'),'xfrm'),co=gx&&kid(gx,'chOff'),ce=gx&&kid(gx,'chExt');
        const cox=co?+co.getAttribute('x'):0,coy=co?+co.getAttribute('y'):0,cex=ce?+ce.getAttribute('cx'):w*12700,cey=ce?+ce.getAttribute('cy'):h*12700,sx=w*12700/(cex||1),sy=h*12700/(cey||1);
        for(const k of grp.children){if(k.localName!=='wsp')continue;const xf=kid(kid(k,'spPr'),'xfrm'),o=xf&&kid(xf,'off'),e2=xf&&kid(xf,'ext');if(!o||!e2)continue;
          const it=mkItem(k,(+o.getAttribute('x')-cox)*sx/12700,(+o.getAttribute('y')-coy)*sy/12700,+e2.getAttribute('cx')*sx/12700,+e2.getAttribute('cy')*sy/12700,false);if(it)items.push(it);}}
      else{const k=c.getElementsByTagNameNS('*','wsp')[0];if(!k)return null;const it=mkItem(k,0,0,w,h,true);if(it){items.push(it);h=Math.max(h,it.h);}}
      if(!items.length)return null;
      const f={shape:true,items,w,h,H:null,V:null,behind:false,wrap:null,inline:!an};
      if(an){f.H=pos('positionH');f.V=pos('positionV');f.behind=an.getAttribute('behindDoc')==='1';f.wrap=wrapOf(an);}
      return f;}
    /* old-style (VML) text boxes: w:pict / v:shape / v:textbox */
    function vmlShape(c){
      const vs=[...c.children].find(k=>/^(shape|rect|roundrect|oval)$/.test(k.localName));if(!vs)return null;
      const stl={};(vs.getAttribute('style')||'').split(';').forEach(q=>{const i=q.indexOf(':');if(i>0)stl[q.slice(0,i).trim().toLowerCase()]=q.slice(i+1).trim();});
      const w=vlen(stl.width),h=vlen(stl.height);if(!(w>0&&h>0))return null;
      const tbx=[...vs.children].find(k=>k.localName==='textbox'),tx=tbx&&tbx.getElementsByTagNameNS('*','txbxContent')[0];
      const insA=(tbx&&tbx.getAttribute('inset'))||'',ip=insA?insA.split(',').map(s=>vlen(s)):[7.2,3.6,7.2,3.6];
      const ins={l:nz(ip[0],7.2),t:nz(ip[1],3.6),r:nz(ip[2],7.2),b:nz(ip[3],3.6)};
      let bl=null,ch=0;if(tx){INCELL++;try{bl=layoutB(tx,Math.max(10,w-ins.l-ins.r));}finally{INCELL--;}ch=bl.reduce((a,q)=>a+bh(q),0);}
      const filled=vs.getAttribute('filled')!=='f',stroked=vs.getAttribute('stroked')!=='f';
      const it={x:0,y:0,w,h,geom:vs.localName==='oval'?'ellipse':'rect',fill:filled?vcol(vs.getAttribute('fillcolor')||'#ffffff'):null,line:stroked?vcol(vs.getAttribute('strokecolor')||'#000000'):null,lw:Math.max(.25,vlen(vs.getAttribute('strokeweight')||'0.75pt')),bl,ch,ins,anc:'t'};
      const f={shape:true,items:[it],w,h,H:null,V:null,behind:false,wrap:null,inline:stl.position!=='absolute'};
      if(!f.inline){const hr=(stl['mso-position-horizontal-relative']||'margin').toLowerCase(),vr=(stl['mso-position-vertical-relative']||'text').toLowerCase();
        const hm={page:'page',margin:'margin',text:'margin',char:'character'}[hr]||'margin',vm={page:'page',margin:'margin',text:'paragraph',line:'line'}[vr]||'paragraph';
        f.H={f:hm,a:/^(center|right|left|inside|outside)$/.test(stl['mso-position-horizontal']||'')&&stl['mso-position-horizontal']!=='left'?stl['mso-position-horizontal']:null,o:vlen(stl['margin-left'])};
        f.V={f:vm,a:/^(center|bottom|inside|outside)$/.test(stl['mso-position-vertical']||'')?stl['mso-position-vertical']:null,o:vlen(stl['margin-top'])};
        f.behind=+(stl['z-index']||0)<0;const wr=c.getElementsByTagNameNS('*','wrap')[0],ty=wr&&wr.getAttribute('type');
        f.wrap={k:({square:'Square',tight:'Tight',through:'Through',topAndBottom:'TopAndBottom'}[ty])||'None',side:(wr&&wr.getAttribute('side'))||'bothSides',dl:9,dr:9,dt:0,db:0};}
      return f;}
    function layoutP(p,width,ctx){
      ctx=ctx||{zones:[],flowY:0};
      const ps=kid(p,'pPr'),sid=(kid(ps,'pStyle')&&av(kid(ps,'pStyle'),'val'))||defId;
      const pp=P(ps,styP(sid)),base=R(kid(ps,'rPr'),styR(sid));let rb=styR(sid);
      if(FNMODE&&!sty.FootnoteText&&!sty.EndnoteText){rb=Object.assign({},rb,{sz:Math.min(rb.sz,10)});base.sz=Math.min(base.sz,10);}
      const lb=pp.numId&&pp.numId!=='0'?label(pp):null;
      let left=pp.i_left!=null?pp.i_left:pp.i_start||0,first=pp.i_firstLine||0;
      if(pp.i_hanging)first=-pp.i_hanging;
      if(lb&&pp.i_left==null&&pp.i_start==null){left=lb.lv.left;if(!pp.i_hanging&&!pp.i_firstLine)first=-lb.lv.hang;}
      const right=pp.i_right!=null?pp.i_right:pp.i_end||0,mult=pp.lr==='auto'?pp.ln/240:1,fixed=pp.lr==='auto'?0:pp.ln/20;
      const toks=[];
      const floats=[];let fs=null;const push=(t,s)=>{t=t.replace(/\u00a0/g,' ');if(s.caps)t=t.toUpperCase();t.split(/( )/).forEach(w=>{if(w==='')return;toks.push({t:w,s,sp:w===' ',w:meas(w,s),link:LNK});});};
      const defSz=base.sz;
      if(lb&&lb.t){const s=Object.assign({},base);toks.push({t:lb.t,s,w:meas(lb.t,s),lab:true});toks.push({tab:true,lab:true,w:0});}
      /* floating objects that text must flow around (zones are kept in flow coordinates so following paragraphs wrap too) */
      const addZone=f=>{
        if(!f.wrap||f.wrap.k==='None'||f.behind||!f.H||!f.V||HF)return;
        if(!/^(paragraph|line)$/.test(f.V.f)||f.V.a)return;
        if(f.H.f==='character'||(f.H.f==='page'&&INCELL))return;
        const top=ctx.flowY+(pp.bef||0)+f.V.o,tb=f.wrap.k==='TopAndBottom',x0=tb?-1e5:fxPos(f,0,width,-M.l);
        ctx.zones.push({x0,x1:tb?1e5:x0+f.w,y0:top,y1:top+f.h,dl:f.wrap.dl,dr:f.wrap.dr,dt:f.wrap.dt,db:f.wrap.db,side:tb?'both':f.wrap.side});};
      /* pictures, text boxes and shapes */
      const objs=c=>{
        const an=c.getElementsByTagNameNS('*','anchor')[0],inl=c.getElementsByTagNameNS('*','inline')[0],ex=c.getElementsByTagNameNS('*','extent')[0],bl=c.getElementsByTagNameNS('*','blip')[0],sr=c.getElementsByTagNameNS('*','srcRect')[0];
        const pos=nm=>{const e=an.getElementsByTagNameNS('*',nm)[0];if(!e)return {f:'margin',o:0};const al=e.getElementsByTagNameNS('*','align')[0],of=e.getElementsByTagNameNS('*','posOffset')[0];return {f:e.getAttribute('relativeFrom')||'margin',a:al?al.textContent.trim():null,o:of?+of.textContent/12700:0};};
        const isShape=!!(c.getElementsByTagNameNS('*','wsp')[0]||c.getElementsByTagNameNS('*','wgp')[0]||(c.localName==='pict'&&[...c.children].some(k=>/^(shape|rect|roundrect|oval)$/.test(k.localName))));
        if(isShape){try{const f=c.localName==='pict'?vmlShape(c):dmlShape(c,an,inl,pos);if(f){if(f.inline)toks.push({fl:f,w:f.w,h:f.h});else{floats.push(f);addZone(f);}}}catch(e){console.warn('Word text box skipped',e);}return;}
        if(ex&&bl){let w=+ex.getAttribute('cx')/12700,h=+ex.getAttribute('cy')/12700;const mx=width-Math.max(left,left+first)-right;if(w>mx&&mx>20){h*=mx/w;w=mx;}
          const crop=sr?['l','t','r','b'].map(k=>(+sr.getAttribute(k)||0)/100000):null;
          let asFloat=false,wr0=null,H0=null,V0=null;
          if(an){wr0=wrapOf(an);H0=pos('positionH');V0=pos('positionV');
            asFloat=an.getAttribute('behindDoc')==='1'||wr0.k==='None'||(/^(paragraph|line)$/.test(V0.f)&&H0.f!=='character'&&!V0.a);}
          if(asFloat){const f={img:bl.getAttribute('r:embed'),crop,w:+ex.getAttribute('cx')/12700,h:+ex.getAttribute('cy')/12700,H:H0,V:V0,behind:an.getAttribute('behindDoc')==='1',wrap:wr0};floats.push(f);addZone(f);}
          else toks.push({img:bl.getAttribute('r:embed'),w,h,crop});}};
      (function runs(e,rs){for(const r of e.children){const n=r.localName;
        if(n==='r'){const s=R(kid(r,'rPr'),R(kid(kid(r,'rPr'),'rStyle')?null:null,rs)),rst=kid(kid(r,'rPr'),'rStyle');
          const s2=rst?chain(av(rst,'val')).reduce((o,x)=>R(x.rp,o),s):s;
          for(const c of r.children){const cn=c.localName;
            if(cn==='fldChar'){const ty=av(c,'fldCharType');if(ty==='begin')fs={ph:'i',ins:'',buf:[],s:s2};else if(ty==='separate'){if(fs)fs.ph='r';}
              else if(ty==='end'&&fs){const mm=/^\s*(PAGE|NUMPAGES|SECTIONPAGES)\b/i.exec(fs.ins);if(HF&&mm)push(String(/^\s*PAGE\b/i.test(fs.ins)?FLD.p:FLD.n),fs.s);else fs.buf.forEach(q=>push(q[0],q[1]));fs=null;}}
            else if(cn==='instrText'){if(fs&&fs.ph==='i')fs.ins+=c.textContent;}
            else if(cn==='t'){if(HF&&fs&&fs.ph==='r')fs.buf.push([c.textContent,s2]);else push(c.textContent,s2);}
            else if(cn==='tab')toks.push({tab:true,w:0});
            else if(cn==='br'){const bt=av(c,'type');toks.push({br:true,pb:bt==='page',cb:bt==='column'});}
            else if(cn==='footnoteReference'||cn==='endnoteReference'){
              if(HF||FNMODE)continue;const isF=cn==='footnoteReference',id=av(c,'id'),src=(isF?FNX:ENX)[id];if(!src)continue;
              const num=isF?++FNN:++ENN,lab=isF?String(num):roman(num),key=(isF?'f':'e')+id,sv=Object.assign({},s2,{va:'superscript'});
              push(lab,sv);if(isF){toks[toks.length-1].fn=key;const keepF=FNMODE,keepC=FNCUR;FNMODE=true;FNCUR=lab;try{const fb=layoutB(src,COLW);fnLay[key]={bl:fb,h:fb.reduce((a,q)=>a+bh(q),0)};}finally{FNMODE=keepF;FNCUR=keepC;}}
              else enList.push({key,lab,src});}
            else if(cn==='footnoteRef'||cn==='endnoteRef'){if(FNMODE&&FNCUR)push(FNCUR,Object.assign({},s2,{va:'superscript'}));}
            else if(cn==='drawing'||cn==='pict')objs(c);
            else if(cn==='AlternateContent'){const ch=kids(c,'Choice')[0]||kids(c,'Fallback')[0];if(ch)for(const k of ch.children)if(k.localName==='drawing'||k.localName==='pict')objs(k);}}}
        else if(n==='hyperlink'){const keepL=LNK,rid=r.getAttribute('r:id'),tg0=rid&&RM[rid];LNK=tg0&&/^(https?:|mailto:|tel:)/i.test(tg0)?tg0:keepL;try{runs(r,rs);}finally{LNK=keepL;}}
        else if(n==='smartTag'||n==='ins'||n==='sdt'||n==='sdtContent'||n==='fldSimple'){runs(r,rs);}}})(p,rb);
      const resolveTabs=(l,x0)=>{let x=x0;const it=l.items;for(let i=0;i<it.length;i++){const t=it[i];if(t.tab&&t.stop){let tw=0;for(let j=i+1;j<it.length&&!it[j].tab;j++)tw+=it[j].w;const tg2=/center/.test(t.stop.v)?t.stop.pos-tw/2:t.stop.pos-tw;t.w=Math.max(tg2-x,2);}x+=it[i].w;}l.w=it.reduce((a,t)=>a+t.w,0);};
      /* line breaking; a line that meets a floating object gets a narrower start/end, or moves below it */
      const lines=[],base0=ctx.flowY+(pp.bef||0),zs=ctx.zones;let ln=null,yoff=0,nReal=0;
      const exOf=(yy,lh,a,b)=>{let skipTo=null;
        for(const z of zs){const t0=z.y0-z.dt,t1=z.y1+z.db;if(yy+lh<=t0||yy>=t1)continue;const l0=z.x0-z.dl,r0=z.x1+z.dr;if(r0<=a||l0>=b)continue;
          const lw=l0-a,rw=b-r0,useL=z.side==='left'?true:z.side==='right'?false:lw>=rw;
          if(useL)b=Math.min(b,l0);else a=Math.max(a,r0);
          if(b-a<Math.min(36,width*0.2))skipTo=Math.max(skipTo==null?-1e9:skipTo,t1);}
        return {a,b,skipTo};};
      const mkLine=()=>{const A=nReal?left:left+first,B=width-right,est=defSz*1.2*(fixed?1:mult);let a=A,b=B,g=0;
        while(zs.length&&g++<40){const e=exOf(base0+yoff,est,A,B);if(e.skipTo!=null&&e.skipTo-base0>yoff+0.5){const gh=e.skipTo-base0-yoff;lines.push({gap:true,items:[],w:0,h:gh,x:0,av:0,ms:defSz});yoff+=gh;continue;}a=e.a;b=e.b;break;}
        return {items:[],w:0,a,b};};
      const fin=(pb,col)=>{if(!ln)ln=mkLine();
        while(ln.items.length&&ln.items[ln.items.length-1].sp){ln.w-=ln.items.pop().w;}
        resolveTabs(ln,ln.a);
        let ms=0,mi=0;ln.items.forEach(t=>{if(t.img||t.fl)mi=Math.max(mi,t.h);else if(t.s)ms=Math.max(ms,esz(t.s));});if(!ms)ms=defSz;
        ln.ms=ms;ln.h=fixed?fixed:Math.max(ms*1.2*mult,mi?mi+ms*0.22:0);ln.x=ln.a;ln.av=ln.b-ln.a;
        lines.push(ln);nReal++;yoff+=ln.h;
        if(pb)lines.push({pb:true,col:!!col,items:[],w:0,h:0,x:0,av:0});
        ln=null;};
      for(const t of toks){
        if(t.br){fin(t.pb||t.cb,t.cb);continue;}
        if(!ln)ln=mkLine();
        const aw=ln.b-ln.a;
        if(t.tab){const pos=ln.a+ln.w;let tw,stop=null;
          if(!t.lab&&pp.tabs)stop=pp.tabs.find(q=>q.pos>pos+0.5&&q.v!=='bar')||null;
          if(stop&&/^(center|right|end)$/.test(stop.v)){ln.items.push({tab:true,w:0,stop,lead:stop.l});continue;}
          tw=stop?stop.pos-pos:(t.lab?Math.max(left-pos,4):36*Math.ceil((pos+1)/36)-pos);
          if(!stop&&t.lab&&left-pos<4&&first<0)tw=4;ln.items.push({tab:true,w:tw,lead:stop&&stop.l});ln.w+=tw;continue;}
        if(!t.sp&&ln.w+t.w>aw+0.01&&ln.items.some(i=>!i.sp&&!i.tab&&!i.lab)){fin();ln=mkLine();}
        if(t.sp&&!ln.items.length&&nReal)continue;
        ln.items.push(t);ln.w+=t.w;}
      fin();
      lines.forEach((l,i)=>{l.last=i===lines.length-1||!!(lines[i+1]&&lines[i+1].pb);l.fns=l.items?l.items.filter(t=>t.fn).map(t=>t.fn):[];});
      return {k:'p',lines,bef:pp.bef||0,aft:pp.aft||0,jc:pp.jc,pbb:pp.pbb,shd:pp.shd,bd:pp.bd,bl:Math.min(left,left+first),br:right,floats};
    }
    const collectFns=bl=>{const o=[];for(const b of bl){if(b.k==='p')b.lines.forEach(l=>{if(l.fns)o.push(...l.fns);});else b.rows.forEach(r=>{if(r.fns)o.push(...r.fns);});}return o;};
    function layoutT(t,width){
      const tp=kid(t,'tblPr'),tb=kid(tp,'tblBorders'),ts=kid(tp,'tblStyle');
      let bord=(tb&&[...tb.children].some(b=>!/^(nil|none)$/.test(av(b,'val')||'single')))||(ts&&/grid/i.test(av(ts,'val')));
      let gc=kids(kid(t,'tblGrid'),'gridCol').map(g=>+av(g,'w')/20);
      const rows=kids(t,'tr'),nc=Math.max(1,...rows.map(r=>kids(r,'tc').reduce((a,c)=>a+(+av(kid(kid(c,'tcPr'),'gridSpan'),'val')||1),0)));
      while(gc.length<nc)gc.push(Math.max(20,(width-gc.reduce((a,b)=>a+b,0))/(nc-gc.length)||40));
      const tot=gc.reduce((a,b)=>a+b,0);if(tot>width)gc=gc.map(g=>g*width/tot);
      /* 1) grid position of every cell, 2) vertical merges (w:vMerge) become one tall cell */
      const G=rows.map(r=>{let ci=0;return kids(r,'tc').map(c=>{const cp=kid(c,'tcPr'),sp=+av(kid(cp,'gridSpan'),'val')||1,vm=kid(cp,'vMerge'),o={c,cp,sp,ci,vm:vm?(av(vm,'val')==='restart'?'start':'cont'):null};ci+=sp;return o;});});
      G.forEach((cs,ri)=>cs.forEach(q=>{if(q.vm==='start'){q.rs=1;for(let k=ri+1;k<G.length;k++){const n=G[k].find(z=>z.ci===q.ci&&z.vm==='cont');if(!n)break;n.skip=true;n.owner=q;q.rs++;}q.endRow=ri+q.rs-1;}}));
      const out=[],pend=[];
      G.forEach((cs,ri)=>{let rh=0;const cells=[];
        for(const q of cs){const w=gc.slice(q.ci,q.ci+q.sp).reduce((a,b)=>a+b,0),x=gc.slice(0,q.ci).reduce((a,b)=>a+b,0);
          const sh=kid(q.cp,'shd'),fill=sh&&/^[0-9a-f]{6}$/i.test(av(sh,'fill')||'')?'#'+av(sh,'fill'):null;
          if(kid(q.cp,'tcBorders')&&[...kid(q.cp,'tcBorders').children].some(b=>!/^(nil|none)$/.test(av(b,'val')||'single')))bord=bord||true;
          if(q.skip){cells.push({x,w,skip:true,fill,h:0,bl:[],rs:1,own:q.owner?q.owner.cell:null});continue;}
          const td=kid(q.cp,'textDirection'),tdv=td?av(td,'val'):'',rot=/^(btLr|tbRl|tbRlV|tbLrV)$/.test(tdv)?(tdv==='btLr'?'bt':'tb'):null;
          INCELL++;let bl,LW=0;try{
            if(rot){/* vertical text: the line length is the row height, so lay the text out along that */
              const trh0=kid(kid(rows[ri],'trPr'),'trHeight'),t0=trh0&&av(trh0,'val')?+av(trh0,'val')/20:0,b0=layoutB(q.c,220);let nw=0;
              b0.forEach(b=>{if(b.lines)b.lines.forEach(l=>{nw=Math.max(nw,l.w||0);});});
              LW=t0>12?t0-8:Math.min(220,Math.max(20,nw+2));bl=layoutB(q.c,LW);}
            else bl=layoutB(q.c,w-10.8);}finally{INCELL--;}
          const th=bl.reduce((a,b)=>a+bh(b),0)+4,h=rot?LW+8:th,va=kid(q.cp,'vAlign'),cell={x,w,fill,bl,h,th,rot,LW,va:va?av(va,'val'):null,rs:q.rs||1,endRow:q.endRow};
          q.cell=cell;
          if(cell.rs===1)rh=Math.max(rh,h);else pend.push({ri,cell});cells.push(cell);}
        const trh=kid(kid(rows[ri],'trPr'),'trHeight');if(trh&&av(trh,'val'))rh=Math.max(rh,+av(trh,'val')/20);
        out.push({cells,h:rh});});
      /* a merged cell that is taller than the rows it spans makes the last of those rows taller */
      pend.sort((p1,p2)=>(p1.ri+p1.cell.rs)-(p2.ri+p2.cell.rs));
      pend.forEach(({ri,cell})=>{const end=Math.min(out.length-1,ri+cell.rs-1);let sum=0;for(let k=ri;k<=end;k++)sum+=out[k].h;if(cell.h>sum)out[end].h+=cell.h-sum;});
      out.forEach((r,ri)=>{if(r.h<=0)r.h=4;r.cells.forEach(c=>{if(c.skip)return;if(c.rs>1){let s2=0;for(let k=ri;k<Math.min(out.length,ri+c.rs);k++)s2+=out[k].h;c.hh=s2;}else c.hh=r.h;});r.fns=collectFns(r.cells.reduce((a,c)=>a.concat(c.bl||[]),[]));});
      /* repeated header rows (w:tblHeader) */
      out.forEach((r,ri)=>{const trp=kid(rows[ri],'trPr'),th=trp&&kid(trp,'tblHeader');r.hdr=!!(th&&on(th));});
      return {k:'t',rows:out,bord};
    }
    function layoutB(parent,width,ctx){ctx=ctx||{zones:[],flowY:0};const o=[];
      for(const e of parent.children){const n=e.localName;
        if(n==='p'){const b=layoutP(e,width,ctx);o.push(b);ctx.flowY+=bh(b);}
        else if(n==='tbl'){const b=layoutT(e,width);o.push(b);ctx.flowY+=bh(b);}
        else if(n==='sdt'){const c=kid(e,'sdtContent');if(c)o.push(...layoutB(c,width,ctx));}}
      return o;}
    /* drawing */
    let page=null,y=0,colI=0,colX=0,colTop=0,minY=0,balCut=-1e9,colFn=[],colFnH=[],pnPrev=0,newFirst=false;
    const PI=[],jobs=[],FN_SEP=9;
    const bot=()=>Math.max(M.b+(colFnH[colI]||0),balCut);
    const closeRegion=()=>{if(!page||SEC.cols.n<2||!SEC.cols.sep||minY>=colTop-1)return;
      for(let k=1;k<SEC.cols.n;k++){const xx=M.l+k*(COLW+SEC.cols.gap)-SEC.cols.gap/2;page.drawLine({start:{x:xx,y:colTop},end:{x:xx,y:minY},thickness:0.5,color:PDFLib.rgb(.3,.3,.3)});}};
    const flushPage=()=>{if(!page)return;closeRegion();minY=colTop;colFn.forEach((ids,c)=>{if(ids&&ids.length)jobs.push({page,ids:ids.slice(),mb:M.b,ml:M.l+c*(COLW+SEC.cols.gap),cw:COLW,h:colFnH[c]});});colFn=[];colFnH=[];};
    const np=()=>{flushPage();page=doc.addPage([PW,PH]);
      const pn=(newFirst&&SEC.start!=null)?SEC.start:pnPrev+1;PI.push({sec:SEC,first:newFirst,pn});pnPrev=pn;newFirst=false;
      y=PH-M.t;colI=0;colX=0;colTop=y;minY=y;colFn=[];colFnH=[];};
    const brkp=()=>{if(SEC.cols.n>1&&colI<SEC.cols.n-1){colI++;colX=colI*(COLW+SEC.cols.gap);y=colTop;}else np();};
    const fnNeed=ids=>{const cur=colFn[colI]||[];let ex=0;const seen=new Set();for(const id of ids){if(fnLay[id]&&!cur.includes(id)&&!seen.has(id)){seen.add(id);ex+=fnLay[id].h;}}return ex>0&&!cur.length?ex+FN_SEP:ex;};
    const fnTake=(ids,ex)=>{const cur=colFn[colI]=colFn[colI]||[];for(const id of ids)if(fnLay[id]&&!cur.includes(id))cur.push(id);colFnH[colI]=(colFnH[colI]||0)+ex;};
    async function drawWord(t,s,x,by){
      if(encOK(t,s)){const sz=esz(s);page.drawText(t,{x,y:by+(s.va==='superscript'?s.sz*0.35:s.va==='subscript'?-s.sz*0.12:0),size:sz,font:F[fk(s)],color:hex(s.col)});}
      else{const sc=3,w=Math.ceil(meas(t,s)*sc)+4,h=Math.ceil(esz(s)*1.5*sc);cv.width=w;cv.height=h;cx.font=fnt(Object.assign({},s,{sz:s.sz*sc}));cx.fillStyle=s.col||'#000';cx.textBaseline='alphabetic';cx.fillText(t,2,esz(s)*1.15*sc);
        const im=await doc.embedPng(cv.toDataURL('image/png'));page.drawImage(im,{x,y:by-esz(s)*0.35,width:w/sc,height:h/sc});}
    }
    /* a shape / text box: fill, outline, then its text */
    async function drawShape(f,x,topY){
      for(const it of f.items){const ix=x+it.x,iy=topY-it.y-it.h;
        if(it.geom==='ellipse'&&(it.fill||it.line))page.drawEllipse({x:ix+it.w/2,y:iy+it.h/2,xScale:it.w/2,yScale:it.h/2,color:it.fill?hex(it.fill):undefined,borderColor:it.line?hex(it.line):undefined,borderWidth:it.line?it.lw:0});
        else if(/^(line|straightConnector1)$/.test(it.geom)){if(it.line)page.drawLine({start:{x:ix,y:iy+it.h},end:{x:ix+it.w,y:iy},thickness:it.lw,color:hex(it.line)});}
        else if(it.fill||it.line)page.drawRectangle({x:ix,y:iy,width:it.w,height:it.h,color:it.fill?hex(it.fill):undefined,borderColor:it.line?hex(it.line):undefined,borderWidth:it.line?it.lw:0});
        if(it.bl&&it.bl.length){const sy=y,room=it.h-it.ins.t-it.ins.b;let ty=topY-it.y-it.ins.t;
          if(it.anc==='ctr')ty-=Math.max(0,(room-it.ch)/2);else if(it.anc==='b')ty-=Math.max(0,room-it.ch);
          y=ty;try{await drawB(it.bl,ix+it.ins.l,it.w-it.ins.l-it.ins.r,false);}finally{y=sy;}}}
    }
    async function drawFloats(b,x0,w,ptop,behind){
      for(const f of b.floats){if(!!f.behind!==behind)continue;
        const H=f.H,V=f.V,x=fxPos(f,x0,w,0);
        const rt=V.f==='page'?PH:V.f==='paragraph'||V.f==='line'?ptop:V.f==='topMargin'?PH:V.f==='bottomMargin'?M.b+f.h:PH-M.t,rb=V.f==='page'?0:V.f==='paragraph'||V.f==='line'?ptop-f.h:V.f==='topMargin'?PH-M.t:V.f==='bottomMargin'?0:M.b;
        const ty=V.a?(/center/.test(V.a)?(rt+rb+f.h)/2:/bottom|outside/.test(V.a)?rb+f.h:rt):rt-V.o;
        if(f.shape){await drawShape(f,x,ty);continue;}
        const im=await getImg(f.img,f.crop);if(!im)continue;
        page.drawImage(im,{x,y:ty-f.h,width:f.w,height:f.h});}
    }
    async function drawB(bl,x00,w,brk){
      let x0=x00;
      for(const b of bl){
        if(brk)x0=x00+colX;
        if(b.k==='t'){
          const R=b.rows;let nh=0;while(nh<R.length&&R[nh].hdr)nh++;if(nh>=R.length)nh=0;
          const rowNeed=r=>{let n=r.h;for(const c of r.cells)if(!c.skip&&c.rs>1)n=Math.max(n,Math.min(c.h,c.hh));return n;};
          /* how many rows of a vertically merged cell fit on this page (same rules the row loop uses to break) */
          const segRows=(ri,end,lim)=>{const hi=Math.min(end,ri+lim-1);if(!brk)return Math.max(1,hi-ri+1);
            let yy=y-R[ri].h,n=1,fh=colFnH[colI]||0,have=(colFn[colI]||[]).length>0;const seen=new Set(colFn[colI]||[]);
            for(let k=ri+1;k<=hi;k++){const rk=R[k];let ex=0;for(const id of rk.fns||[])if(fnLay[id]&&!seen.has(id)){seen.add(id);ex+=fnLay[id].h;}
              if(ex>0&&!have)ex+=FN_SEP;const nd=rowNeed(rk);
              if(yy-nd-ex<Math.max(M.b+fh,balCut)&&nd<PH-M.t-M.b)break;
              yy-=rk.h;fh+=ex;if(ex>0)have=true;n++;}
            return n;};
          const cellText=async(c,cx0,hh)=>{
            if(c.rot){const room=c.w-10.8,sx=c.va==='center'?Math.max(0,(room-c.th)/2):c.va==='bottom'?Math.max(0,room-c.th):0,sy0=y;
              page.pushOperators(PDFLib.pushGraphicsState(),c.rot==='bt'?PDFLib.concatTransformationMatrix(0,1,-1,0,cx0+5.4+sx,y-hh+4):PDFLib.concatTransformationMatrix(0,-1,1,0,cx0+c.w-5.4-sx,y-4));
              y=0;try{await drawB(c.bl,0,c.LW,false);}finally{y=sy0;page.pushOperators(PDFLib.popGraphicsState());}return;}
            const dy0=c.va==='center'?Math.max(0,(c.hh-c.h)/2):c.va==='bottom'?Math.max(0,c.hh-c.h):0,dy=hh<c.hh-0.5?0:Math.min(dy0,Math.max(0,hh-c.h));
            const sy=y;y-=2+dy;await drawB(c.bl,cx0+5.4,c.w-10.8,false);y=sy;};
          const drawRow=async(r,ri,x0r,lim)=>{
            for(const c of r.cells){
              if(c.skip&&!c.own)continue;const own=c.skip?c.own:c,cx0=x0r+own.x;
              if(own.rs>1){
                /* a vertical merge is drawn as one box per page: it continues on the next page when its rows do */
                if(c.skip&&own.segPage===page&&own.segStart<=ri&&own.segEnd>=ri)continue;
                const n=segRows(ri,own.endRow,lim);own.segPage=page;own.segStart=ri;own.segEnd=ri+n-1;
                let hh=0;for(let k=ri;k<ri+n;k++)hh+=R[k].h;
                if(own.fill)page.drawRectangle({x:cx0,y:y-hh,width:own.w,height:hh,color:hex(own.fill)});
                if(b.bord)page.drawRectangle({x:cx0,y:y-hh,width:own.w,height:hh,borderColor:PDFLib.rgb(.2,.2,.2),borderWidth:0.5});
                if(!c.skip)await cellText(own,cx0,hh);
                continue;}
              const hh=r.h;
              if(c.fill)page.drawRectangle({x:cx0,y:y-hh,width:c.w,height:hh,color:hex(c.fill)});
              if(b.bord)page.drawRectangle({x:cx0,y:y-hh,width:c.w,height:hh,borderColor:PDFLib.rgb(.2,.2,.2),borderWidth:0.5});
              await cellText(Object.assign({},c,{hh}),cx0,hh);}};
          for(let ri=0;ri<R.length;ri++){const r=R[ri];
            if(brk){const ids=r.fns;let ex=fnNeed(ids),tot=rowNeed(r);
              /* the first rows of a table with a header row travel together, so a header is never left alone at the foot of a page */
              if(ri===0&&nh)tot=R.slice(0,nh).reduce((a,q)=>a+q.h,0)+rowNeed(R[nh]);
              if(y-tot-ex<bot()&&tot<PH-M.t-M.b){brkp();ex=fnNeed(ids);
                if(ri>=nh&&nh>0){x0=x00+colX;for(let k=0;k<nh;k++){await drawRow(R[k],k,x0,nh-k);y-=R[k].h;if(y<minY)minY=y;}}}
              fnTake(ids,ex);x0=x00+colX;}
            await drawRow(r,ri,x0,1e9);
            y-=r.h;if(brk&&y<minY)minY=y;}
          y-=4;continue;}
        if(b.pbb&&brk&&page)np();
        if(brk&&(!page))np();
        if(brk)x0=x00+colX;
        y-=b.bef;let ptop=y;
        if(b.floats&&b.floats.length)await drawFloats(b,x0,w,ptop,true);
        for(const [li,l] of b.lines.entries()){
          if(l.pb){if(brk){if(l.col)brkp();else np();}continue;}
          if(brk){let ex=fnNeed(l.fns||[]),moved=false;
            if(y-l.h-ex<bot()){brkp();moved=true;ex=fnNeed(l.fns||[]);}
            fnTake(l.fns||[],ex);x0=x00+colX;if(moved&&li===0)ptop=y;}
          const top=y;if(l.gap){y-=l.h;continue;}
          const by=top-(l.h-l.ms*0.22);
          if(b.shd||b.bd){const bx=x0+b.bl,bw=w-b.br-b.bl,B=b.bd||{},pl=B.left?B.left.sp:0,pr=B.right?B.right.sp:0,tp=li===0&&B.top?B.top.sp:0,bp=li===b.lines.length-1&&B.bottom?B.bottom.sp:0;
            if(b.shd)page.drawRectangle({x:bx-pl,y:top-l.h-bp,width:bw+pl+pr,height:l.h+tp+bp,color:hex(b.shd)});
            const ln2=(a,b2,o)=>page.drawLine({start:a,end:b2,thickness:o.w,color:hex(o.col)});
            if(B.top&&li===0)ln2({x:bx-pl,y:top+tp},{x:bx+bw+pr,y:top+tp},B.top);
            if(B.bottom&&li===b.lines.length-1)ln2({x:bx-pl,y:top-l.h-bp},{x:bx+bw+pr,y:top-l.h-bp},B.bottom);
            if(B.left)ln2({x:bx-pl,y:top+tp},{x:bx-pl,y:top-l.h-bp},B.left);
            if(B.right)ln2({x:bx+bw+pr,y:top+tp},{x:bx+bw+pr,y:top-l.h-bp},B.right);}
          let x=x0+l.x,extra=0,nsp=l.items.filter(i=>i.sp).length;
          if(b.jc==='center')x+=Math.max(0,(l.av-l.w)/2);else if(b.jc==='right'||b.jc==='end')x+=Math.max(0,l.av-l.w);
          else if(b.jc==='both'&&!l.last&&nsp)extra=Math.max(0,(l.av-l.w)/nsp);
          for(const t of l.items){
            if(t.tab){const ch={dot:'.',hyphen:'-',underscore:'_',middleDot:'\u00b7'}[t.lead];
              if(ch&&t.w>6){const sz=l.ms,cw=F.h0.widthOfTextAtSize(ch,sz),n=Math.floor((t.w-2)/cw);if(n>0)page.drawText(ch.repeat(n),{x:x+t.w-1-n*cw,y:by,size:sz,font:F.h0,color:PDFLib.rgb(.2,.2,.2)});}
              x+=t.w;continue;}
            const wd=t.w+(t.sp?extra:0);
            if(t.fl){await drawShape(t.fl,x,by+t.h);}
            else if(t.img){const im=await getImg(t.img,t.crop);if(im)page.drawImage(im,{x,y:by,width:t.w,height:t.h});}
            else{
              if(t.s.hl)page.drawRectangle({x,y:by-t.s.sz*0.2,width:wd,height:t.s.sz*1.2,color:hex(t.s.hl)});
              if(!t.sp)await drawWord(t.t,t.s,x,by);else if(!t.lab&&encOK(' ',t.s))page.drawText(' ',{x,y:by,size:esz(t.s),font:F[fk(t.s)],color:hex(t.s.col)});
              if(t.s.u)page.drawLine({start:{x,y:by-1.5},end:{x:x+wd,y:by-1.5},thickness:0.6,color:hex(t.s.col)});
              if(t.s.st)page.drawLine({start:{x,y:by+t.s.sz*0.3},end:{x:x+wd,y:by+t.s.sz*0.3},thickness:0.6,color:hex(t.s.col)});
              if(t.link)addLink(page,x,by-t.s.sz*0.25,wd,t.s.sz*1.2,t.link);}
            x+=wd;}
          y-=l.h;if(brk&&y<minY)minY=y;}
        if(b.floats&&b.floats.length)await drawFloats(b,x0,w,ptop,false);
        y-=b.aft;}
    }
    /* headers, footers and page-number fields (per section; a section without its own inherits the previous one's) */
    const hfDist=(s,k)=>s.pm&&av(s.pm,k)!=null?+av(s.pm,k)/20:36;
    secs.forEach((s,i)=>{s.hfRef=Object.assign({},i?secs[i-1].hfRef:{});
      ['header','footer'].forEach(k=>kids(s.sp,k+'Reference').forEach(e=>{s.hfRef[k[0]+(av(e,'type')||'default')]=rel[e.getAttribute('r:id')];}));});
    const hfCache={};
    async function loadHF(s,key){const t=s.hfRef[key];if(!t)return null;if(t in hfCache)return hfCache[t];let p=t.replace(/^\//,'');p=p.startsWith('word/')?p:'word/'+p;const x=await rd(p);if(!x)return hfCache[t]=null;
      const rx=await rd(p.replace(/^word\//,'word/_rels/')+'.rels'),rm={};if(rx)[...rx.documentElement.children].forEach(r=>{rm[r.getAttribute('Id')]=r.getAttribute('Target');});
      return hfCache[t]={root:x.documentElement,rm};}
    function hfLay(h,p,n){FLD={p,n};HF=true;try{const bl=layoutB(h.root,CW);return {bl,h:bl.reduce((a,b)=>a+bh(b),0)};}finally{HF=false;}}
    const applySec=(s,raw)=>{SEC=s;PW=s.PW;PH=s.PH;M=Object.assign({},raw?s.M:(s.Mx||s.M));CW=s.CW;COLW=(CW-(s.cols.n-1)*s.cols.gap)/s.cols.n;};
    for(const s of secs){applySec(s,true);let hh=0,fh=0;
      for(const key of ['hdefault','hfirst','heven','fdefault','ffirst','feven']){
        if(/first$/.test(key)&&!s.titlePg)continue;if(/even$/.test(key)&&!evenOdd)continue;
        const h=await loadHF(s,key);if(!h)continue;const L2=hfLay(h,99,99);if(key[0]==='h')hh=Math.max(hh,L2.h);else fh=Math.max(fh,L2.h);}
      s.Mx=Object.assign({},s.M);if(hh)s.Mx.t=Math.max(s.M.t,hfDist(s,'header')+hh+6);if(fh)s.Mx.b=Math.max(s.M.b,hfDist(s,'footer')+fh+6);}
    /* columns of a section that is followed by a continuous section are balanced: find the shortest column height that still fits */
    const sim=(blocks,target)=>{let cols=1,cur=0;const adv=h=>{if(cur+h>target&&cur>0){cols++;cur=0;}cur+=h;};
      for(const b of blocks){if(b.k==='t'){b.rows.forEach(r=>adv(r.h));cur+=4;}else{cur+=b.bef;b.lines.forEach(l=>{if(l.gap)cur+=l.h;else if(!l.pb)adv(l.h);});cur+=b.aft;}}return cols;};
    let any=false,BAL=false;
    for(let si=0;si<secs.length;si++){
      const s=secs[si],cont=si>0&&s.type==='continuous'&&!!page&&Math.abs(s.PW-PW)<1&&Math.abs(s.PH-PH)<1;
      if(si>0){closeRegion();if(!cont)flushPage();}
      applySec(s);
      const laid=layoutB({children:s.els},COLW);
      if(!laid.length)continue;any=true;
      if(!cont){newFirst=true;np();if(si>0&&((s.type==='oddPage'&&PI[PI.length-1].pn%2===0)||(s.type==='evenPage'&&PI[PI.length-1].pn%2===1))){newFirst=true;np();}}
      else{colI=0;colX=0;colTop=y;minY=y;}
      balCut=-1e9;BAL=false;
      if(s.cols.n>1&&secs[si+1]&&secs[si+1].type==='continuous'){
        let total=0;laid.forEach(b=>{total+=bh(b);});const avail=y-M.b;let target=Math.ceil(total/s.cols.n)+2;
        for(let g=0;g<300&&target<avail;g++){if(sim(laid,target)<=s.cols.n)break;target+=4;}
        balCut=y-Math.min(target,avail);BAL=true;}
      await drawB(laid,M.l,COLW,true);
      if(BAL){y=minY;colI=0;colX=0;balCut=-1e9;BAL=false;}
    }
    if(!any)throw new Error('No content found in this document.');
    /* endnotes go at the end of the document */
    if(enList.length){
      SEC=Object.assign({},SEC,{cols:{n:1,gap:0,sep:false}});COLW=CW;colI=0;colX=0;balCut=-1e9;BAL=false;colTop=y;minY=y;
      if(!page)np();
      y-=10;if(y-60<bot())np();
      page.drawLine({start:{x:M.l,y:y},end:{x:M.l+CW*0.33,y:y},thickness:.5,color:PDFLib.rgb(0,0,0)});y-=8;
      FNMODE=true;
      try{for(const e of enList){FNCUR=e.lab;const bl2=layoutB(e.src,CW);await drawB(bl2,M.l,CW,true);}}finally{FNMODE=false;FNCUR='';}
    }
    flushPage();
    /* the footnotes of each page sit at the foot of that page, below a short rule */
    for(const j of jobs){page=j.page;const top=j.mb+j.h;
      page.drawLine({start:{x:j.ml,y:top-3},end:{x:j.ml+j.cw*0.33,y:top-3},thickness:.5,color:PDFLib.rgb(0,0,0)});
      y=top-FN_SEP;for(const id of j.ids)await drawB(fnLay[id].bl,j.ml,j.cw,false);}
    const pgs=doc.getPages(),NP=pgs.length;
    /* page borders: drawn on every page of the section (or only the first / all but the first) */
    function drawPageBorder(pg,s,info){const o=s.pb;if(!o||(o.disp==='firstPage'&&!info.first)||(o.disp==='notFirstPage'&&info.first))return;
      const sd=o.sd,txt=o.from==='text',spOf=k=>sd[k]?sd[k].sp:24;
      const ed={top:txt?PH-M.t+spOf('top'):PH-spOf('top'),bottom:txt?M.b-spOf('bottom'):spOf('bottom'),left:txt?M.l-spOf('left'):spOf('left'),right:txt?PW-M.r+spOf('right'):PW-spOf('right')};
      for(const k of ['top','bottom','left','right']){const d=sd[k];if(!d)continue;const v=d.v,w=d.w;let ls=[{o:0,w}],dash=null,cap=2;
        if(/^thick/.test(v)&&!/Thin|thin/.test(v))ls=[{o:0,w:Math.max(w,1)*2}];
        else if(/^triple/.test(v)){const lw=Math.max(0.4,w/3);ls=[0,1,2].map(i=>({o:i*lw*2,w:lw}));}
        else if(/^(double|thinThick|thickThin)/.test(v)){const lw=Math.max(0.5,w/2);ls=[{o:0,w:lw},{o:lw*2.2,w:lw}];}
        else if(v==='dashed'||v==='dashSmallGap'){dash=[w*4,v==='dashed'?w*3:w];cap=0;}
        else if(v==='dotted'){dash=[Math.max(.1,w*0.1),w*2];cap=1;}
        else if(v==='dotDash'||v==='dotDotDash'){dash=[w*3,w*2,w,w*2];cap=0;}
        else if(!/^(single|wave|doubleWave|dashDotStroked|threeDEmboss|threeDEngrave|outset|inset)$/.test(v))ls=[{o:0,w:Math.min(Math.max(w,1),3)}];
        for(const L3 of ls){let a,b;
          if(k==='top'){a={x:ed.left,y:ed.top-L3.o};b={x:ed.right,y:ed.top-L3.o};}
          else if(k==='bottom'){a={x:ed.left,y:ed.bottom+L3.o};b={x:ed.right,y:ed.bottom+L3.o};}
          else if(k==='left'){a={x:ed.left+L3.o,y:ed.top};b={x:ed.left+L3.o,y:ed.bottom};}
          else{a={x:ed.right-L3.o,y:ed.top};b={x:ed.right-L3.o,y:ed.bottom};}
          const opt={start:a,end:b,thickness:L3.w,color:hex(d.col),lineCap:dash?cap:2};if(dash)opt.dashArray=dash;
          pg.drawLine(opt);}}}
    for(let i=0;i<NP;i++){const info=PI[i],s=info.sec;applySec(s,true);if(s.pb)drawPageBorder(pgs[i],s,info);
      const kind=info.first&&s.titlePg?'first':(evenOdd&&info.pn%2===0?'even':'default');
      for(const kd of ['h','f']){const key=kd+kind,h=await loadHF(s,key);if(!h)continue;
        const L2=hfLay(h,info.pn,NP);page=pgs[i];y=kd==='h'?PH-hfDist(s,'header'):hfDist(s,'footer')+L2.h;RM=h.rm;RMK=s.hfRef[key];
        await drawB(L2.bl,M.l,CW,false);}}
    RM=rel;RMK='b';
    return doc.save();
  }
  /* ===== Step 24: layout-aware PowerPoint engine (slide size, backgrounds, shapes, pictures, colours, text boxes, tables) ===== */
  async function pptxToPdf(file){
    const z=await JSZip.loadAsync(await file.arrayBuffer());
    const rd=async n=>z.file(n)?new DOMParser().parseFromString(await z.file(n).async('string'),'application/xml'):null;
    const kids=(e,n)=>e?[...e.children].filter(c=>c.localName===n):[], kid=(e,n)=>kids(e,n)[0]||null;
    const at=(e,n)=>e?e.getAttribute(n):null, all=(e,n)=>e?[...e.getElementsByTagName('*')].filter(x=>x.localName===n):[];
    const pres=await rd('ppt/presentation.xml'); if(!pres)throw new Error('This is not a valid .pptx file.');
    const sz=all(pres,'sldSz')[0], SW=(+at(sz,'cx')||9144000)/12700, SH=(+at(sz,'cy')||6858000)/12700;
    const prels=await rd('ppt/_rels/presentation.xml.rels'), relT={};all(prels,'Relationship').forEach(r=>relT[at(r,'Id')]=at(r,'Target'));
    let order=all(pres,'sldId').map(s=>'ppt/'+String(relT[s.getAttribute('r:id')]||'').replace(/^\/?(ppt\/)?/,'')).filter(n=>z.file(n));
    if(!order.length)order=Object.keys(z.files).filter(n=>/^ppt\/slides\/slide\d+\.xml$/.test(n)).sort((a,b)=>parseInt(a.match(/(\d+)\.xml/)[1])-parseInt(b.match(/(\d+)\.xml/)[1]));
    if(!order.length)throw new Error('No slides found.');
    const relsOf=async p=>{const m={},x=await rd(p.replace(/([^/]+)$/,'_rels/$1.rels'));all(x,'Relationship').forEach(r=>{let t=at(r,'Target');if(!t||at(r,'TargetMode')==='External')return;if(!/^\//.test(t)){const parts=p.split('/').slice(0,-1);t.split('/').forEach(s=>{if(s==='..')parts.pop();else if(s!=='.')parts.push(s);});t=parts.join('/');}else t=t.slice(1);m[at(r,'Id')]={t,type:at(r,'Type')||''};});return m;};
    const TH={};const thf=Object.keys(z.files).find(n=>/^ppt\/theme\/theme\d+\.xml$/.test(n));
    if(thf){const x=await rd(thf);const cs=all(x,'clrScheme')[0];[...(cs?cs.children:[])].forEach(c=>{const v=c.firstElementChild;TH[c.localName]=at(v,'val')&&/^[0-9a-f]{6}$/i.test(at(v,'val'))?at(v,'val'):(at(v,'lastClr')||'000000');});}
    const MAP={tx1:'dk1',bg1:'lt1',tx2:'dk2',bg2:'lt2'};
    const clr=e=>{ // e: element holding a colour child
      const c=e&&[...e.children].find(k=>/^(srgbClr|schemeClr|sysClr|prstClr)$/.test(k.localName));if(!c)return null;
      let h=c.localName==='srgbClr'?at(c,'val'):c.localName==='schemeClr'?(TH[MAP[at(c,'val')]||at(c,'val')]||'808080'):c.localName==='sysClr'?(at(c,'lastClr')||'000000'):({white:'ffffff',black:'000000'}[at(c,'val')]||'808080');
      if(!/^[0-9a-f]{6}$/i.test(h||''))h='808080';
      let r=parseInt(h.slice(0,2),16),g=parseInt(h.slice(2,4),16),b=parseInt(h.slice(4,6),16);
      {const mods=[...c.children].filter(m=>at(m,'val')!=null).map(m=>[m.localName,(+at(m,'val'))/100000]).filter(q=>isFinite(q[1]));const o=window.__oxMods(r,g,b,mods);r=o[0];g=o[1];b=o[2];}
      const col=PDFLib.rgb(Math.min(1,r/255),Math.min(1,g/255),Math.min(1,b/255)),al=[...c.children].find(m=>m.localName==='alpha');
      if(al&&at(al,'val')!=null)col.a=Math.max(0,Math.min(1,+at(al,'val')/100000));return col;};
    const doc=await PDFLib.PDFDocument.create();
    const FN={};const SF=PDFLib.StandardFonts;
    const CS=new WeakMap(),csOf=f=>{let s=CS.get(f);if(!s){s=new Set(f.getCharacterSet());CS.set(f,s);}return s;};
    const font=async(name,b,i)=>{const fam=/courier|consolas|mono/i.test(name||'')?'Courier':/times|georgia|garamond|cambria|serif|book/i.test(name||'')&&!/sans/i.test(name||'')?'Times':'Helvetica';
      const k=fam+(b?'B':'')+(i?'I':'');if(!FN[k]){const m={Helvetica:['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique'],Times:['TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic'],Courier:['Courier','CourierBold','CourierOblique','CourierBoldOblique']}[fam][(b?1:0)+(i?2:0)];FN[k]=await doc.embedFont(SF[m]);}return FN[k];};
    for(const n of ['Helvetica','Times','Courier'])for(const b of [0,1])for(const i of [0,1])await font(n,b,i);
    const cv=document.createElement('canvas'),cx=cv.getContext('2d');
    const imgs={};
    const getImg=async p=>{if(p in imgs)return imgs[p];let o=null,bm=null;try{const zf=z.file(p);if(!zf){imgs[p]=null;return null;}const u=await zf.async('uint8array');
      if(/\.png$/i.test(p))o=await doc.embedPng(u);else if(/\.jpe?g$/i.test(p))o=await doc.embedJpg(u);
      else if(/\.(gif|webp|bmp)$/i.test(p)){bm=await createImageBitmap(new Blob([u]));cv.width=bm.width;cv.height=bm.height;cx.clearRect(0,0,cv.width,cv.height);cx.drawImage(bm,0,0);o=await doc.embedPng(cv.toDataURL('image/png'));cv.width=cv.height=0;}}catch(e){o=null;}finally{if(bm&&bm.close)try{bm.close();}catch(_){}}imgs[p]=o;return o;};
    const lay={};let skipped=0;
    async function inherit(rel){ // layout + master placeholder geometry and text defaults
      const lp=Object.values(rel).find(r=>/slideLayout$/.test(r.type));if(!lp)return {ph:[],bg:null};
      if(!lay[lp.t]){const L=await rd(lp.t),mr=await relsOf(lp.t),mp=Object.values(mr).find(r=>/slideMaster$/.test(r.type)),M=mp?await rd(mp.t):null;
        lay[lp.t]={L,M,Lrel:mr,Mrel:mp?await relsOf(mp.t):{},ph:[...all(L,'sp'),...all(M,'sp')].filter(s=>all(s,'ph')[0]),bg:all(L,'bg')[0]||all(M,'bg')[0]||null};}
      return lay[lp.t];}
    const xf=(sp,L)=>{const x=all(sp,'xfrm')[0];if(x&&all(x,'off')[0])return{x:+at(all(x,'off')[0],'x'),y:+at(all(x,'off')[0],'y'),w:+at(all(x,'ext')[0],'cx'),h:+at(all(x,'ext')[0],'cy')};
      const ph=all(sp,'ph')[0];if(!ph||!L)return null;const ty=at(ph,'type')||'body',ix=at(ph,'idx');
      const m=L.ph.find(s=>{const p=all(s,'ph')[0];return all(s,'xfrm')[0]&&((ix&&at(p,'idx')===ix)||(at(p,'type')||'body')===ty);});return m?xf(m,null):null;};
    /* ===== Step 3: masters, text styles, gradients, preset shapes, charts ===== */
    const ID={ox:0,oy:0,sx:1,sy:1};let GSN=0;const GF={h:false,v:false};
    const rgbH=h=>PDFLib.rgb(parseInt(h.slice(0,2),16)/255,parseInt(h.slice(2,4),16)/255,parseInt(h.slice(4,6),16)/255);
    const acc=i=>rgbH(TH['accent'+(i%6+1)]||'4472C4');
    const rotXY=(X,Y,W,H,deg)=>{const f=-deg*Math.PI/180,cx0=X+W/2,cy0=Y+H/2,dx=-W/2,dy=-H/2;return {x:cx0+dx*Math.cos(f)-dy*Math.sin(f),y:cy0+dx*Math.sin(f)+dy*Math.cos(f),a:-deg};};
    /* preset shapes as polygons in PDF coordinates; null means "plain rectangle" */
    function polyPts(g,X,Y,W,H,av,rot,fh,fv){
      const P=[],R=(u,v)=>{if(fh)u=1-u;if(fv)v=1-v;P.push([X+u*W,Y+(1-v)*H]);};
      const adj=(n,d)=>{const gd=av&&all(av,'gd').find(q=>at(q,'name')===n);const m=gd&&/val\s+(-?\d+)/.exec(at(gd,'fmla')||'');return m?+m[1]:d;};
      const arc=(cx,cy,rx,ry,a0,a1,n)=>{for(let i=0;i<=n;i++){const a=a0+(a1-a0)*i/n;R(cx+rx*Math.cos(a),cy+ry*Math.sin(a));}};
      switch(g){
        case 'ellipse':arc(.5,.5,.5,.5,0,Math.PI*2,48);break;
        case 'roundRect':{const r=Math.min(W,H)*adj('adj',16667)/100000,rx=r/W,ry=r/H,Q=Math.PI/2;arc(1-rx,ry,rx,ry,-Q,0,6);arc(1-rx,1-ry,rx,ry,0,Q,6);arc(rx,1-ry,rx,ry,Q,2*Q,6);arc(rx,ry,rx,ry,2*Q,3*Q,6);break;}
        case 'triangle':R(.5,0);R(1,1);R(0,1);break;
        case 'rtTriangle':R(0,0);R(1,1);R(0,1);break;
        case 'diamond':R(.5,0);R(1,.5);R(.5,1);R(0,.5);break;
        case 'parallelogram':R(.25,0);R(1,0);R(.75,1);R(0,1);break;
        case 'trapezoid':R(.2,0);R(.8,0);R(1,1);R(0,1);break;
        case 'homePlate':R(0,0);R(.75,0);R(1,.5);R(.75,1);R(0,1);break;
        case 'chevron':R(0,0);R(.7,0);R(1,.5);R(.7,1);R(0,1);R(.3,.5);break;
        case 'hexagon':R(.25,0);R(.75,0);R(1,.5);R(.75,1);R(.25,1);R(0,.5);break;
        case 'octagon':R(.29,0);R(.71,0);R(1,.29);R(1,.71);R(.71,1);R(.29,1);R(0,.71);R(0,.29);break;
        case 'rightArrow':R(0,.25);R(.6,.25);R(.6,0);R(1,.5);R(.6,1);R(.6,.75);R(0,.75);break;
        case 'leftArrow':R(1,.25);R(.4,.25);R(.4,0);R(0,.5);R(.4,1);R(.4,.75);R(1,.75);break;
        case 'upArrow':R(.25,1);R(.25,.4);R(0,.4);R(.5,0);R(1,.4);R(.75,.4);R(.75,1);break;
        case 'downArrow':R(.25,0);R(.75,0);R(.75,.6);R(1,.6);R(.5,1);R(0,.6);R(.25,.6);break;
        case 'plus':R(.33,0);R(.67,0);R(.67,.33);R(1,.33);R(1,.67);R(.67,.67);R(.67,1);R(.33,1);R(.33,.67);R(0,.67);R(0,.33);R(.33,.33);break;
        case 'star5':for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?.2:.5;R(.5+r*Math.cos(a)*1.05,.5+r*Math.sin(a)*1.05);}break;
        default:if(!rot&&!fh&&!fv)return null;R(0,0);R(1,0);R(1,1);R(0,1);}
      if(rot){const f=-rot*Math.PI/180,c0=X+W/2,c1=Y+H/2,cs=Math.cos(f),sn=Math.sin(f);return P.map(q=>{const dx=q[0]-c0,dy=q[1]-c1;return [c0+dx*cs-dy*sn,c1+dx*sn+dy*cs];});}
      return P;}
    const dashOf=(ln,w)=>{const d=ln&&kid(ln,'prstDash')?at(kid(ln,'prstDash'),'val'):null;if(!d||d==='solid')return undefined;const u=Math.max(w||1,1),m={dash:[4,3],sysDash:[3,1],dot:[1,3],sysDot:[1,1],lgDash:[8,3],dashDot:[4,3,1,3],sysDashDot:[3,1,1,1],lgDashDot:[8,3,1,3],lgDashDotDot:[8,3,1,3,1,3],sysDashDotDot:[3,1,1,1,1,1]}[d];return m?m.map(v=>v*u):undefined;};
    const svgOf=pts=>'M'+pts.map(q=>q[0].toFixed(2)+' '+(SH-q[1]).toFixed(2)).join(' L')+' Z';
    /* gradient fill: a real PDF axial / radial shading clipped to the shape */
    async function grad(page,gf,X,Y,W,H,pts){
      let stops=kids(kid(gf,'gsLst'),'gs').map(s=>({p:Math.min(1,Math.max(0,(+at(s,'pos')||0)/100000)),c:clr(s)})).filter(s=>s.c).sort((a,b)=>a.p-b.p);
      if(!stops.length)return false;
      if(stops[0].p>0)stops.unshift({p:0,c:stops[0].c});if(stops[stops.length-1].p<1)stops.push({p:1,c:stops[stops.length-1].c});
      const ctx=doc.context,C=s=>[s.c.red,s.c.green,s.c.blue],fr=[],bd=[],en=[];
      for(let i=0;i<stops.length-1;i++){fr.push(ctx.register(ctx.obj({FunctionType:2,Domain:[0,1],C0:C(stops[i]),C1:C(stops[i+1]),N:1})));en.push(0,1);if(i>0)bd.push(stops[i].p);}
      const fn=fr.length===1?fr[0]:ctx.register(ctx.obj({FunctionType:3,Domain:[0,1],Functions:fr,Bounds:bd,Encode:en}));
      const lin=kid(gf,'lin'),pth=kid(gf,'path'),cx0=X+W/2,cy0=Y+H/2;let coords;
      if(pth)coords=[cx0,cy0,0,cx0,cy0,Math.hypot(W,H)/2];
      else{const an=((+at(lin,'ang')||0)/60000)*Math.PI/180,dx=Math.cos(an),dy=-Math.sin(an),Lh=(Math.abs(W*Math.cos(an))+Math.abs(H*Math.sin(an)))/2;coords=[cx0-dx*Lh,cy0-dy*Lh,cx0+dx*Lh,cy0+dy*Lh];}
      const sh=ctx.register(ctx.obj({ShadingType:pth?3:2,ColorSpace:'DeviceRGB',Coords:coords,Function:fn,Extend:[true,true]}));
      let res=page.node.Resources();if(!res){res=ctx.obj({});page.node.set(PDFLib.PDFName.of('Resources'),res);}
      let shd=res.lookupMaybe(PDFLib.PDFName.of('Shading'),PDFLib.PDFDict);if(!shd){shd=ctx.obj({});res.set(PDFLib.PDFName.of('Shading'),shd);}
      const nm='GS'+(++GSN);shd.set(PDFLib.PDFName.of(nm),sh);
      /* stops with transparency: a luminosity soft mask built from the same gradient in grey */
      const al=stops.map(q=>q.c.a==null?1:q.c.a);let gsn=null;
      if(al.some(a=>a<.999)){const fa=[];for(let i=0;i<stops.length-1;i++)fa.push(ctx.register(ctx.obj({FunctionType:2,Domain:[0,1],C0:[al[i]],C1:[al[i+1]],N:1})));
        const fn2=fa.length===1?fa[0]:ctx.register(ctx.obj({FunctionType:3,Domain:[0,1],Functions:fa,Bounds:bd,Encode:en}));
        const shA=ctx.register(ctx.obj({ShadingType:pth?3:2,ColorSpace:'DeviceGray',Coords:coords,Function:fn2,Extend:[true,true]}));
        const form=ctx.register(ctx.stream('/GA sh',{Type:'XObject',Subtype:'Form',BBox:[0,0,SW,SH],Group:ctx.obj({S:'Transparency',CS:'DeviceGray'}),Resources:ctx.obj({Shading:ctx.obj({GA:shA})})}));
        const egs=ctx.register(ctx.obj({Type:'ExtGState',SMask:ctx.obj({Type:'Mask',S:'Luminosity',G:form})}));
        let eg=res.lookupMaybe(PDFLib.PDFName.of('ExtGState'),PDFLib.PDFDict);if(!eg){eg=ctx.obj({});res.set(PDFLib.PDFName.of('ExtGState'),eg);}
        gsn='GX'+GSN;eg.set(PDFLib.PDFName.of(gsn),egs);}
      const ops=[PDFLib.pushGraphicsState()];
      if(pts){ops.push(PDFLib.moveTo(pts[0][0],pts[0][1]));for(let i=1;i<pts.length;i++)ops.push(PDFLib.lineTo(pts[i][0],pts[i][1]));ops.push(PDFLib.closePath());}else ops.push(PDFLib.rectangle(X,Y,W,H));
      ops.push(PDFLib.clip(),PDFLib.endPath());if(gsn)ops.push(PDFLib.PDFOperator.of('gs',[PDFLib.PDFName.of(gsn)]));ops.push(PDFLib.PDFOperator.of('sh',[PDFLib.PDFName.of(nm)]),PDFLib.popGraphicsState());
      page.pushOperators(...ops);return true;}
    /* pattern fills (hatches, grids, dots, checks) clipped to the shape */
    async function patt(page,pf,X,Y,W,H,pts){
      const pr=at(pf,'prst')||'pct50',fg=clr(kid(pf,'fgClr'))||PDFLib.rgb(0,0,0),bg=clr(kid(pf,'bgClr'))||PDFLib.rgb(1,1,1),ops=[PDFLib.pushGraphicsState()];
      const path=()=>{if(pts&&pts.length>2){ops.push(PDFLib.moveTo(pts[0][0],pts[0][1]));for(let i=1;i<pts.length;i++)ops.push(PDFLib.lineTo(pts[i][0],pts[i][1]));ops.push(PDFLib.closePath());}else ops.push(PDFLib.rectangle(X,Y,W,H));};
      path();ops.push(PDFLib.setFillingColor(bg),PDFLib.fill());path();ops.push(PDFLib.clip(),PDFLib.endPath());
      const dk=/^dk/.test(pr),lt=/^lt/.test(pr),wd=/^wd/.test(pr),nar=/^nar/.test(pr),lwv=dk?1.6:wd?1.4:lt?0.5:0.9,gap=nar?3:wd?7:lt?5:dk?4.5:6;
      ops.push(PDFLib.setStrokingColor(fg),PDFLib.setLineWidth(lwv),PDFLib.setFillingColor(fg));
      const line=(a,b,c,d)=>ops.push(PDFLib.moveTo(a,b),PDFLib.lineTo(c,d),PDFLib.stroke());
      const horz=()=>{for(let y=Y;y<=Y+H;y+=gap)line(X,y,X+W,y);},vert=()=>{for(let x=X;x<=X+W;x+=gap)line(x,Y,x,Y+H);};
      const up=()=>{for(let d=-H;d<=W;d+=gap*1.25)line(X+d,Y,X+d+H,Y+H);},dn=()=>{for(let d=-H;d<=W;d+=gap*1.25)line(X+d,Y+H,X+d+H,Y);};
      const sq=(sz,chk)=>{for(let j=0,y=Y;y<Y+H;y+=sz,j++)for(let i=0,x=X;x<X+W;x+=sz,i++){if(!chk||(i+j)%2===0)ops.push(PDFLib.rectangle(x,y,Math.min(sz,X+W-x),Math.min(sz,Y+H-y)),PDFLib.fill());}};
      const pm=/^pct(\d+)$/.exec(pr);
      if(pm){const c=Math.max(.03,Math.min(.97,+pm[1]/100)),cell=3,d=cell*Math.sqrt(c);for(let y=Y;y<Y+H;y+=cell)for(let x=X;x<X+W;x+=cell)ops.push(PDFLib.rectangle(x+(cell-d)/2,y+(cell-d)/2,d,d),PDFLib.fill());}
      else if(/Horz$/.test(pr))horz();else if(/Vert$/.test(pr))vert();
      else if(/UpDiag$/.test(pr))up();else if(/DnDiag$/.test(pr))dn();
      else if(/^(cross|smGrid|lgGrid|dotGrid)$/.test(pr)){horz();vert();}
      else if(/^(diagCross|trellis|plaid|weave|shingle|divot|smConfetti|lgConfetti|solidDmnd|openDmnd|dotDmnd|zigZag|wave|sphere)$/.test(pr)){up();dn();}
      else if(/^(smCheck|lgCheck)$/.test(pr))sq(pr==='smCheck'?3:6,true);
      else sq(3,true);
      ops.push(PDFLib.popGraphicsState());page.pushOperators(...ops);return true;}
    /* custom geometry (a:custGeom): lines, curves and arcs, several paths, scaled into the shape box */
    function custPaths(cg,X,Y,W,H,rot,fh,fv){const pl=kid(cg,'pathLst');if(!pl)return null;const out=[];
      const tf=(u,v)=>{if(fh)u=1-u;if(fv)v=1-v;let px=X+u*W,py=Y+(1-v)*H;if(rot){const f=-rot*Math.PI/180,c0=X+W/2,c1=Y+H/2,dx=px-c0,dy=py-c1;px=c0+dx*Math.cos(f)-dy*Math.sin(f);py=c1+dx*Math.sin(f)+dy*Math.cos(f);}return [px,py];};
      for(const p of kids(pl,'path')){const pw=+at(p,'w')||W*12700,ph=+at(p,'h')||H*12700,subs=[];let cur=null,last=[0,0];
        const pt=e=>[+at(e,'x'),+at(e,'y')],add=q=>{if(!cur){cur={pts:[],closed:false};subs.push(cur);}cur.pts.push(tf(q[0]/pw,q[1]/ph));last=q;};
        for(const c of p.children){const n=c.localName;
          if(n==='moveTo'){cur={pts:[],closed:false};subs.push(cur);add(pt(kid(c,'pt')));}
          else if(n==='lnTo')add(pt(kid(c,'pt')));
          else if(n==='cubicBezTo'){const q=kids(c,'pt').map(pt),a=last;for(let i=1;i<=14;i++){const t=i/14,m=1-t;add([m*m*m*a[0]+3*m*m*t*q[0][0]+3*m*t*t*q[1][0]+t*t*t*q[2][0],m*m*m*a[1]+3*m*m*t*q[0][1]+3*m*t*t*q[1][1]+t*t*t*q[2][1]]);}}
          else if(n==='quadBezTo'){const q=kids(c,'pt').map(pt),a=last;for(let i=1;i<=12;i++){const t=i/12,m=1-t;add([m*m*a[0]+2*m*t*q[0][0]+t*t*q[1][0],m*m*a[1]+2*m*t*q[0][1]+t*t*q[1][1]]);}}
          else if(n==='arcTo'){const wR=+at(c,'wR'),hR=+at(c,'hR'),st=(+at(c,'stAng')||0)/60000*Math.PI/180,sw=(+at(c,'swAng')||0)/60000*Math.PI/180,cx1=last[0]-wR*Math.cos(st),cy1=last[1]-hR*Math.sin(st);for(let i=1;i<=24;i++){const a=st+sw*i/24;add([cx1+wR*Math.cos(a),cy1+hR*Math.sin(a)]);}}
          else if(n==='close'){if(cur)cur.closed=true;}}
        const xy=q=>q[0].toFixed(2)+' '+(SH-q[1]).toFixed(2),ok=subs.filter(q=>q.pts.length>1);if(!ok.length)continue;
        out.push({pts:ok[0].pts,d:ok.map(q=>'M'+q.pts.map(xy).join(' L')+' Z').join(' '),dS:ok.map(q=>'M'+q.pts.map(xy).join(' L')+(q.closed?' Z':'')).join(' '),
          fill:at(p,'fill')!=='none',stroke:!/^(0|false)$/.test(at(p,'stroke')||'1')});}
      return out.length?out:null;}
    /* text styles of placeholders: master txStyles, then master / layout / slide list styles */
    const lvlEl=(el,l)=>el?kid(el,'lvl'+(l+1)+'pPr'):null;
    function mergeLvl(o,pp){if(!pp)return o;
      if(at(pp,'algn'))o.algn=at(pp,'algn');if(at(pp,'marL')!=null)o.marL=+at(pp,'marL');if(at(pp,'indent')!=null)o.indent=+at(pp,'indent');
      const d=kid(pp,'defRPr');if(d){if(at(d,'sz'))o.sz=+at(d,'sz')/100;if(at(d,'b')!=null)o.b=at(d,'b')==='1';if(at(d,'i')!=null)o.i=at(d,'i')==='1';const c=clr(kid(d,'solidFill'));if(c)o.col=c;const lt=kid(d,'latin');if(lt&&at(lt,'typeface')&&!/^\+/.test(at(lt,'typeface')))o.f=at(lt,'typeface');}
      if(kid(pp,'buNone'))o.bu='none';else if(kid(pp,'buChar'))o.bu=at(kid(pp,'buChar'),'char');else if(kid(pp,'buAutoNum'))o.bu='#';
      const bf=kid(pp,'buFont');if(o.bu&&o.bu!=='none'&&o.bu!=='#'&&bf&&/wingdings|symbol/i.test(at(bf,'typeface')||''))o.bu='\u2022';
      const sp=(e,k)=>{if(!e)return;const pc=kid(e,'spcPct'),pt=kid(e,'spcPts');if(pc)o[k]={pct:+at(pc,'val')/100000};else if(pt)o[k]={pt:+at(pt,'val')/100};};
      sp(kid(pp,'spcBef'),'sb');sp(kid(pp,'spcAft'),'sa');sp(kid(pp,'lnSpc'),'ls');return o;}
    function phStyleFn(e,L){const ph=all(e,'ph')[0];if(!ph||!L)return null;const ty=at(ph,'type')||'body',ix=at(ph,'idx');
      const find=arr=>arr.find(s=>{const p=all(s,'ph')[0];return p&&ix&&at(p,'idx')===ix;})||arr.find(s=>{const p=all(s,'ph')[0];return p&&(at(p,'type')||'body')===ty;});
      const lsp=L.L?find(all(L.L,'sp')):null,msp=L.M?find(all(L.M,'sp')):null;
      const kind=/title|ctrTitle/i.test(ty)?'titleStyle':/^(body|obj|subTitle)$/.test(ty)?'bodyStyle':'otherStyle';
      const tsx=L.M&&all(L.M,'txStyles')[0],ts=tsx&&kid(tsx,kind);
      const lists=[ts,msp&&kid(kid(msp,'txBody'),'lstStyle'),lsp&&kid(kid(lsp,'txBody'),'lstStyle'),kid(kid(e,'txBody'),'lstStyle')];
      return lvl=>{const o={};for(const l of lists)mergeLvl(o,lvlEl(l,lvl||0));return o;};}
    /* charts (bar, column, line, area, pie, doughnut, scatter; 3-D variants are drawn flat) */
    async function drawChart(page,CX,X,Y,W,H){
      const root=CX.documentElement,chart=kid(root,'chart'),plot=chart&&kid(chart,'plotArea');if(!plot)return false;
      const fR=await font('',false,false),fB=await font('',true,false),GRY=PDFLib.rgb(.35,.35,.35),LG=PDFLib.rgb(.86,.86,.86);
      const clean=s=>String(s==null?'':s).replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/[^\x20-\x7E\u00A0-\u00FF]/g,'?');
      const tw=(s,sz,b)=>(b?fB:fR).widthOfTextAtSize(clean(s),sz);
      const T=(s,x,yy,sz,col,b,al,rot)=>{s=clean(s);if(!s)return;const w=tw(s,sz,b),o={x:al==='c'?x-w/2:al==='r'?x-w:x,y:yy,size:sz,font:b?fB:fR,color:col||GRY};if(rot){o.x=x;o.y=al==='c'?yy-w/2:yy;o.rotate=PDFLib.degrees(rot);}page.drawText(s,o);};
      const txOf=e=>all(e,'t').map(t=>t.textContent).join('');
      const ptsOf=e=>{if(!e)return [];const c=all(e,'strCache')[0]||all(e,'numCache')[0]||all(e,'strLit')[0]||all(e,'numLit')[0]||all(e,'multiLvlStrCache')[0];if(!c)return [];
        const src=c.localName==='multiLvlStrCache'?(all(c,'lvl')[0]||c):c,m={};let n=+(at(all(c,'ptCount')[0],'val')||0);all(src,'pt').forEach(p=>{const v=all(p,'v')[0],i=+at(p,'idx');m[i]=v?v.textContent:null;n=Math.max(n,i+1);});
        return Array.from({length:n},(_,i)=>m[i]==null?null:m[i]);};
      const GT={bar:/^bar(3D)?Chart$/,line:/^line(3D)?Chart$/,area:/^area(3D)?Chart$/,pie:/^pie(3D)?Chart$/,doughnut:/^doughnutChart$/,scatter:/^scatterChart$/,radar:/^radarChart$/,bubble:/^bubbleChart$/};
      const groups=[];let si=0;
      for(const g of plot.children){const ty=Object.keys(GT).find(k=>GT[k].test(g.localName));if(!ty)continue;
        const flag=(d,n)=>d&&at(kid(d,n),'val')==='1';
        const sers=kids(g,'ser').map(s=>{const i=si++,dl=kid(s,'dLbls')||kid(g,'dLbls'),dp={};
          kids(s,'dPt').forEach(d=>{const c=clr(kid(kid(d,'spPr'),'solidFill'));if(c)dp[+at(kid(d,'idx'),'val')]=c;});
          const sp=kid(s,'spPr'),ln=sp&&kid(sp,'ln'),mk=kid(s,'marker'),sym=mk&&at(kid(mk,'symbol'),'val');
          const nm=all(kid(s,'tx'),'v')[0];
          return {name:nm?nm.textContent:'Series '+(i+1),cat:ptsOf(kid(s,'cat')||kid(s,'xVal')),val:ptsOf(kid(s,'val')||kid(s,'yVal')).map(v=>v==null||v===''||isNaN(+v)?null:+v),
            x:ptsOf(kid(s,'xVal')).map(v=>+v),bs:ptsOf(kid(s,'bubbleSize')).map(v=>+v),col:clr(kid(sp,'solidFill'))||clr(kid(ln,'solidFill'))||acc(i),dpt:dp,lw:ln&&at(ln,'w')?+at(ln,'w')/12700:2.25,
            noLine:!!(ln&&kid(ln,'noFill')),noMk:sym==='none',sv:flag(dl,'showVal'),sp:flag(dl,'showPercent'),sc:flag(dl,'showCatName')};});
        groups.push({ty,g,ser:sers,dir:at(kid(g,'barDir'),'val')||'col',grp:at(kid(g,'grouping'),'val')||'clustered',gap:+(at(kid(g,'gapWidth'),'val')||150),ov:+(at(kid(g,'overlap'),'val')||0),mk:at(kid(g,'marker'),'val')!=='0'});}
      if(!groups.length||!groups[0].ser.length)return false;
      let top=Y+H-6,left=X+6,right=X+W-6,bottom=Y+6;
      const tt=kid(chart,'title');
      if(tt&&at(kid(chart,'autoTitleDeleted'),'val')!=='1'){const s=txOf(tt)||(groups.length===1&&groups[0].ser.length===1?groups[0].ser[0].name:'');
        if(s){const dr=all(tt,'defRPr')[0]||all(tt,'rPr')[0],sz=dr&&at(dr,'sz')?+at(dr,'sz')/100:14;T(s,X+W/2,top-sz,sz,PDFLib.rgb(.15,.15,.15),true,'c');top-=sz+10;}}
      const pieLike=groups[0].ty==='pie'||groups[0].ty==='doughnut',lg=kid(chart,'legend');
      if(lg&&at(kid(lg,'delete'),'val')!=='1'){const pos=at(kid(lg,'legendPos'),'val')||'r',FS=10;
        const ents=pieLike?(groups[0].ser[0].cat||[]).map((c,i)=>({n:c||'',c:groups[0].ser[0].dpt[i]||acc(i)})):groups.flatMap(g=>g.ser).map(s=>({n:s.name,c:s.col}));
        if(pos==='b'||pos==='t'){let tot=0;ents.forEach(e=>{tot+=12+tw(e.n,FS)+14;});let x=Math.max(left,X+W/2-tot/2);const yy=pos==='b'?bottom+3:top-FS-2;
          ents.forEach(e=>{page.drawRectangle({x,y:yy-1,width:8,height:8,color:e.c});T(e.n,x+12,yy,FS);x+=12+tw(e.n,FS)+14;});if(pos==='b')bottom+=FS+10;else top-=FS+10;}
        else{const mw=Math.max(0,...ents.map(e=>tw(e.n,FS)))+22,hh=ents.length*(FS+6);let x=pos==='l'?left:right-mw,yy=(top+bottom)/2+hh/2-FS;
          ents.forEach(e=>{page.drawRectangle({x,y:yy-1,width:8,height:8,color:e.c});T(e.n,x+12,yy,FS);yy-=FS+6;});if(pos==='l')left+=mw+6;else right-=mw+6;}}
      const px0=left,px1=right,py0=bottom,py1=top;
      const fmt=v=>{const a=Math.abs(v);return a>=1e6?(+(v/1e6).toFixed(2))+'M':a>=1e4?String(Math.round(v)):String(+v.toFixed(2));};
      const nice=(lo,hi)=>{if(!isFinite(lo)||!isFinite(hi)){lo=0;hi=1;}if(hi<=lo)hi=lo+1;const raw=(hi-lo)/5,mag=Math.pow(10,Math.floor(Math.log10(raw))),f=raw/mag,st=(f<=1?1:f<=2?2:f<=5?5:10)*mag;if(!(st>0)||!isFinite(st))return {min:lo,max:lo+1,st:0.2};return {min:Math.floor(lo/st+1e-9)*st,max:Math.ceil(hi/st-1e-9)*st,st};};
      const mkTicks=(a,b,st)=>{const out=[];if(!(st>0)||!isFinite(st))return [a];for(let v=a,guard=0;v<=b+st*1e-6&&guard<100&&v+st!==v;v+=st,guard++)out.push(+v.toFixed(10));return out.length?out:[a];};
      /* pie / doughnut */
      if(pieLike){const g=groups[0],s=g.ser[0],vals=s.val.map(v=>Math.max(0,v||0)),tot=vals.reduce((a,b)=>a+b,0);if(!tot)return true;
        const cx0=(px0+px1)/2,cy0=(py0+py1)/2,R=Math.min(px1-px0,py1-py0)/2*0.92,hole=g.ty==='doughnut'?R*(+(at(kid(g.g,'holeSize'),'val')||50))/100:0;
        let a=(+(at(kid(g.g,'firstSliceAng'),'val')||0))*Math.PI/180;
        vals.forEach((v,i)=>{const sw=v/tot*2*Math.PI;if(sw<=0)return;const n=Math.max(2,Math.ceil(sw/0.05)),pt=(r,t)=>[cx0+r*Math.sin(t),cy0+r*Math.cos(t)],P=[];
          if(!hole)P.push([cx0,cy0]);for(let k=0;k<=n;k++)P.push(pt(R,a+sw*k/n));if(hole)for(let k=n;k>=0;k--)P.push(pt(hole,a+sw*k/n));
          const col=s.dpt[i]||acc(i);page.drawSvgPath(svgOf(P),{x:0,y:SH,color:col,borderColor:PDFLib.rgb(1,1,1),borderWidth:1});
          const parts=[];if(s.sc)parts.push(s.cat[i]);if(s.sv)parts.push(fmt(v));if(s.sp)parts.push(Math.round(v/tot*100)+'%');
          if(parts.length){const m=a+sw/2,r=hole?(R+hole)/2:R*0.68,q=pt(r,m),lum=.3*col.red+.59*col.green+.11*col.blue;T(parts.join(', '),q[0],q[1]-4,10,lum<.55?PDFLib.rgb(1,1,1):PDFLib.rgb(.1,.1,.1),true,'c');}
          a+=sw;});
        return true;}
      /* radar */
      if(groups[0].ty==='radar'){const g=groups[0],c0=g.ser[0].cat||[],n=Math.max(c0.length,...g.ser.map(z=>z.val.length)),rs=at(kid(g.g,'radarStyle'),'val')||'standard';if(n<3)return true;
        const vAx=kid(plot,'valAx'),sc1=k=>{const e=vAx&&kid(kid(vAx,'scaling'),k);return e&&at(e,'val')!=null?+at(e,'val'):null;};
        let mx=0,mn=0;g.ser.forEach(z=>z.val.forEach(v=>{if(v!=null){mx=Math.max(mx,v);mn=Math.min(mn,v);}}));
        const nr=nice(sc1('min')==null?Math.min(0,mn):sc1('min'),sc1('max')==null?mx:sc1('max'));if(sc1('min')!=null)nr.min=sc1('min');if(sc1('max')!=null)nr.max=sc1('max');
        const lw0=Math.max(0,...c0.map(c=>tw(c==null?'':c,10))),cx0=(px0+px1)/2,cy0=(py0+py1)/2,R=Math.max(10,Math.min((px1-px0)/2-lw0-8,(py1-py0)/2-16));
        const an=i=>Math.PI/2-2*Math.PI*i/n,pt=(i,r)=>[cx0+r*Math.cos(an(i)),cy0+r*Math.sin(an(i))],rf=v=>R*(Math.max(nr.min,Math.min(nr.max,v))-nr.min)/(nr.max-nr.min||1);
        for(const v of mkTicks(nr.min+nr.st,nr.max,nr.st)){const P=[];for(let i=0;i<n;i++)P.push(pt(i,rf(v)));page.drawSvgPath(svgOf(P),{x:0,y:SH,borderColor:LG,borderWidth:.6});T(fmt(v),cx0+2,cy0+rf(v)+1,8,GRY);}
        for(let i=0;i<n;i++){const q=pt(i,R),co=Math.cos(an(i)),si=Math.sin(an(i));page.drawLine({start:{x:cx0,y:cy0},end:{x:q[0],y:q[1]},thickness:.5,color:LG});
          const lb=c0[i]==null?'':c0[i];T(lb,q[0]+co*5,q[1]+si*5-(si<-.3?8:si>.3?0:3),10,GRY,false,Math.abs(co)<.3?'c':co>0?'l':'r');}
        g.ser.forEach(z=>{const P=[];for(let i=0;i<n;i++)P.push(pt(i,rf(z.val[i]==null?0:z.val[i])));
          if(rs==='filled')page.drawSvgPath(svgOf(P),{x:0,y:SH,color:z.col,opacity:.35,borderColor:z.col,borderWidth:z.lw});else page.drawSvgPath(svgOf(P),{x:0,y:SH,borderColor:z.col,borderWidth:z.lw});
          if(rs==='marker')P.forEach(q=>page.drawCircle({x:q[0],y:q[1],size:3,color:z.col}));
          if(z.sv)P.forEach((q,i)=>T(fmt(z.val[i]||0),q[0],q[1]+5,9,GRY,false,'c'));});
        return true;}
      /* cartesian charts */
      const cart=groups.filter(g=>g.ty!==('pie')&&g.ty!=='doughnut'),horiz=cart.some(g=>g.ty==='bar'&&g.dir==='bar'),isSc=cart.some(g=>g.ty==='scatter'||g.ty==='bubble');
      const cats=(cart[0].ser[0].cat||[]).map(c=>c==null?'':c);const nc=Math.max(cats.length,...cart.flatMap(g=>g.ser.map(s=>s.val.length)));
      const stk=g=>(g.ty==='bar'||g.ty==='area')&&/stacked/i.test(g.grp),pct=g=>/percentStacked/i.test(g.grp);
      const vAll=kids(plot,'valAx'),axOf=g=>{const ids=kids(g.g,'axId').map(a=>at(a,'val'));return vAll.find(a=>ids.includes(at(kid(a,'axId'),'val')))||null;},priAx=axOf(cart[0]);
      cart.forEach(g=>{g.vax=axOf(g);g.sec=!isSc&&!!g.vax&&!!priAx&&g.vax!==priAx;});
      let lo=Infinity,hi=-Infinity;
      for(const g of cart.filter(q=>!q.sec)){if(stk(g)){for(let i=0;i<nc;i++){let ps=0,ng=0;g.ser.forEach(s=>{const v=s.val[i]||0;if(v>=0)ps+=v;else ng+=v;});if(pct(g)){lo=Math.min(lo,0);hi=Math.max(hi,100);}else{lo=Math.min(lo,ng);hi=Math.max(hi,ps);}}}
        else g.ser.forEach(s=>s.val.forEach(v=>{if(v!=null){lo=Math.min(lo,v);hi=Math.max(hi,v);}}));}
      if(!isFinite(lo)){lo=0;hi=1;}
      const vA=kids(plot,'valAx'),cA=kid(plot,'catAx')||kid(plot,'dateAx');
      const yAx=isSc?(vA.find(a=>at(kid(a,'axPos'),'val')==='l')||vA[1]||vA[0]):vA[0],xAx=isSc?(vA.find(a=>at(kid(a,'axPos'),'val')==='b')||vA[0]):cA;
      const scv=(ax,k)=>{const e=ax&&kid(kid(ax,'scaling'),k);return e&&at(e,'val')!=null?+at(e,'val'):null;};
      const lo0=(lo>=0&&!(lo>hi*5/6&&cart.every(g=>g.ty==='line'||g.ty==='scatter')))?0:lo;
      let nv=nice(scv(yAx,'min')==null?lo0:scv(yAx,'min'),scv(yAx,'max')==null?hi:scv(yAx,'max'));
      if(scv(yAx,'min')!=null)nv.min=scv(yAx,'min');if(scv(yAx,'max')!=null)nv.max=scv(yAx,'max');
      let nx=null;if(isSc){const xs=cart.flatMap(g=>g.ser.flatMap(s=>s.x.filter(v=>isFinite(v))));if(!xs.length)return true;nx=nice(Math.min(...xs),Math.max(...xs));}
      const ticks=mkTicks(nv.min,nv.max,nv.st);
      const secG=cart.filter(q=>q.sec);let nvS=null,vLabS=[],ticksS=[];
      if(secG.length){let l2=Infinity,h2=-Infinity;secG.forEach(g=>g.ser.forEach(z=>z.val.forEach(v=>{if(v!=null){l2=Math.min(l2,v);h2=Math.max(h2,v);}})));if(!isFinite(l2)){l2=0;h2=1;}
        const ax2=secG[0].vax,sc2=k=>{const e=ax2&&kid(kid(ax2,'scaling'),k);return e&&at(e,'val')!=null?+at(e,'val'):null;};
        nvS=nice(sc2('min')==null?(l2>=0?0:l2):sc2('min'),sc2('max')==null?h2:sc2('max'));if(sc2('min')!=null)nvS.min=sc2('min');if(sc2('max')!=null)nvS.max=sc2('max');
        ticksS=mkTicks(nvS.min,nvS.max,nvS.st);vLabS=ticksS.map(t=>fmt(t));}
      const hideS=!!nvS&&at(kid(secG[0].vax,'delete'),'val')==='1';
      const fs=ax=>{const d=ax&&all(ax,'defRPr')[0];return d&&at(d,'sz')?+at(d,'sz')/100:10;},vFs=fs(yAx),cFs=fs(xAx);
      const vLab=ticks.map(t=>cart.some(pct)?t+'%':fmt(t)),title=ax=>{const t=ax&&kid(ax,'title');return t?txOf(t):'';},vT=title(yAx),cT=title(xAx);
      const catsW=horiz?Math.max(0,...cats.map(c=>tw(c,cFs))):0,vW=Math.max(0,...vLab.map(s=>tw(s,vFs)));
      let ax0,ax1,ay0,ay1;
      if(!horiz){ax0=px0+vW+8+(vT?vFs+6:0);ay0=py0+cFs+8+(cT?cFs+6:0);}else{ax0=px0+catsW+8+(cT?cFs+6:0);ay0=py0+vFs+8+(vT?vFs+6:0);}
      if(isSc){ax0=px0+vW+8+(vT?vFs+6:0);}
      ax1=px1-8-(nvS&&!hideS&&!horiz?Math.max(0,...vLabS.map(q=>tw(q,vFs)))+6:0);ay1=py1-8;if(ax1-ax0<20||ay1-ay0<20)return true;
      const vpos=v=>horiz?ax0+(v-nv.min)/(nv.max-nv.min||1)*(ax1-ax0):ay0+(v-nv.min)/(nv.max-nv.min||1)*(ay1-ay0);
      const vposP=vpos,nvP=nv,vposS=nvS?(v=>horiz?ax0+(v-nvS.min)/(nvS.max-nvS.min||1)*(ax1-ax0):ay0+(v-nvS.min)/(nvS.max-nvS.min||1)*(ay1-ay0)):vpos;
      if(nvS&&!hideS&&!horiz)ticksS.forEach((t,i)=>T(vLabS[i],ax1+5,vposS(t)-vFs*0.35,vFs,GRY,false,'l'));
      const slot=(horiz?(ay1-ay0):(ax1-ax0))/Math.max(1,nc),cpos=i=>horiz?ay0+(i+.5)*slot:ax0+(i+.5)*slot;
      const grid=yAx&&kid(yAx,'majorGridlines');
      ticks.forEach((t,i)=>{const p=vpos(t);
        if(horiz){if(grid)page.drawLine({start:{x:p,y:ay0},end:{x:p,y:ay1},thickness:.5,color:LG});T(vLab[i],p,ay0-vFs-3,vFs,GRY,false,'c');}
        else{if(grid)page.drawLine({start:{x:ax0,y:p},end:{x:ax1,y:p},thickness:.5,color:LG});T(vLab[i],ax0-5,p-vFs*0.35,vFs,GRY,false,'r');}});
      const zero=vpos(Math.max(nv.min,Math.min(0,nv.max)));
      if(isSc){const nxt=mkTicks(nx.min,nx.max,nx.st);
        const xp=v=>ax0+(v-nx.min)/(nx.max-nx.min||1)*(ax1-ax0);ay0+=0;
        nxt.forEach(t=>T(fmt(t),xp(t),ay0-cFs-3,cFs,GRY,false,'c'));
        page.drawLine({start:{x:ax0,y:ay0},end:{x:ax1,y:ay0},thickness:.75,color:GRY});page.drawLine({start:{x:ax0,y:ay0},end:{x:ax0,y:ay1},thickness:.75,color:GRY});
        for(const g of cart)if(g.ty==='scatter'||g.ty==='bubble')g.ser.forEach(s=>{let pv=null;s.val.forEach((v,i)=>{const x=s.x[i];if(v==null||!isFinite(x))return;const q=[xp(x),vpos(v)];
          if(!s.noLine&&at(kid(g.g,'scatterStyle'),'val')==='lineMarker'&&pv)page.drawLine({start:{x:pv[0],y:pv[1]},end:{x:q[0],y:q[1]},thickness:s.lw,color:s.col});
          if(g.ty==='bubble'){const mxb=Math.max(1,...g.ser.flatMap(z=>z.bs.filter(isFinite))),bsz=Math.max(0,isFinite(s.bs[i])?s.bs[i]:mxb),rr=Math.max(3,Math.sqrt(bsz/mxb)*Math.min(ax1-ax0,ay1-ay0)*0.11);page.drawCircle({x:q[0],y:q[1],size:rr,color:s.col,opacity:.65,borderColor:s.col,borderWidth:.8});}
          else if(!s.noMk)page.drawCircle({x:q[0],y:q[1],size:3.2,color:s.col});pv=q;});});
        if(vT)T(vT,px0+vFs,(ay0+ay1)/2,vFs,GRY,false,'c',90);if(cT)T(cT,(ax0+ax1)/2,py0+2,cFs,GRY,false,'c');return true;}
      /* category labels */
      const mxw=Math.max(1,...cats.map(c=>tw(c,cFs))),cf=horiz?cFs:Math.max(6,Math.min(cFs,cFs*(slot-4)/mxw)),skip=!horiz&&mxw*cf/cFs>slot*1.9?2:1;
      cats.forEach((c,i)=>{if(i%skip)return;if(horiz)T(c,ax0-5,cpos(i)-cFs*0.35,cFs,GRY,false,'r');else T(c,cpos(i),ay0-cf-4,cf,GRY,false,'c');});
      if(horiz){page.drawLine({start:{x:zero,y:ay0},end:{x:zero,y:ay1},thickness:.75,color:GRY});}else{page.drawLine({start:{x:ax0,y:zero},end:{x:ax1,y:zero},thickness:.75,color:GRY});}
      if(vT)T(vT,horiz?(ax0+ax1)/2:px0+vFs,horiz?py0+2:(ay0+ay1)/2,vFs,GRY,false,'c',horiz?0:90);if(cT)T(cT,horiz?px0+cFs:(ax0+ax1)/2,horiz?(ay0+ay1)/2:py0+2,cFs,GRY,false,'c',horiz?90:0);
      /* data */
      const lab=(s,v,x,yy,al)=>{if(s.sv&&v!=null)T(fmt(v),x,yy,9,GRY,false,al);};
      for(const g of cart){
        const vpos=g.sec?vposS:vposP,nv=g.sec?nvS:nvP;
        if(g.ty==='bar'){const ns=g.ser.length,st=stk(g),ov=Math.max(-100,Math.min(100,g.ov)),step=1-ov/100,bw=st?slot/(1+g.gap/100):slot/(1+g.gap/100+(ns-1)*step),cw=st?bw:bw*(1+(ns-1)*step),off=(slot-cw)/2;
          for(let i=0;i<nc;i++){let ps=0,ng=0,tot=0;if(pct(g))g.ser.forEach(s=>{tot+=Math.abs(s.val[i]||0);});
            g.ser.forEach((s,k)=>{let v=s.val[i];if(v==null)return;if(pct(g))v=tot?v/tot*100:0;let a=0,b=v;if(st){if(v>=0){a=ps;ps+=v;b=ps;}else{a=ng;ng+=v;b=ng;}}
              const p0=vpos(Math.max(nv.min,Math.min(nv.max,a))),p1=vpos(Math.max(nv.min,Math.min(nv.max,b))),lo2=Math.min(p0,p1),len=Math.abs(p1-p0),c0=(horiz?ay0:ax0)+i*slot+off+(st?0:k*bw*step),col=s.dpt[i]||s.col;
              if(horiz)page.drawRectangle({x:lo2,y:c0,width:len,height:bw,color:col});else page.drawRectangle({x:c0,y:lo2,width:bw,height:len,color:col});
              if(s.sv){if(st){const W2=PDFLib.rgb(1,1,1);if(horiz)T(fmt(v),(p0+p1)/2,c0+bw/2-3,9,W2,false,'c');else T(fmt(v),c0+bw/2,(p0+p1)/2-3,9,W2,false,'c');}else if(horiz)T(fmt(v),Math.max(p0,p1)+3,c0+bw/2-3,9,GRY);else T(fmt(v),c0+bw/2,Math.max(p0,p1)+3,9,GRY,false,'c');}});}}
        else if(g.ty==='line'||g.ty==='area'){const cum=new Array(nc).fill(0);
          g.ser.forEach(s=>{const pts=[];for(let i=0;i<nc;i++){let v=s.val[i];if(v==null){pts.push(null);continue;}if(stk(g)){cum[i]+=v;v=cum[i];}pts.push([cpos(i),vpos(v)]);}
            if(g.ty==='area'){const ok=pts.filter(Boolean);if(ok.length>1){const P=[[ok[0][0],zero],...ok,[ok[ok.length-1][0],zero]];page.drawSvgPath(svgOf(P),{x:0,y:SH,color:s.col,opacity:.8,borderColor:s.col,borderWidth:1});}}
            else{let pv=null;pts.forEach(q=>{if(q&&pv&&!s.noLine)page.drawLine({start:{x:pv[0],y:pv[1]},end:{x:q[0],y:q[1]},thickness:s.lw,color:s.col});pv=q;});
              if(g.mk&&!s.noMk)pts.forEach(q=>{if(q)page.drawCircle({x:q[0],y:q[1],size:3,color:s.col,borderColor:PDFLib.rgb(1,1,1),borderWidth:.8});});}
            pts.forEach((q,i)=>{if(q)lab(s,s.val[i],q[0],q[1]+6,'c');});});}}
      return true;}
    for(let si=0;si<order.length;si++){
      const S=await rd(order[si]),rel=await relsOf(order[si]),L=await inherit(rel);
      const page=doc.addPage([SW,SH]);
      const bgE=all(S,'bg')[0]||L.bg;let bgc=bgE?clr(all(bgE,'solidFill')[0]||all(bgE,'bgPr')[0]):null;
      if(!bgc&&bgE&&all(bgE,'bgRef')[0])bgc=clr(all(bgE,'bgRef')[0]);
      page.drawRectangle({x:0,y:0,width:SW,height:SH,color:bgc||PDFLib.rgb(1,1,1)});
      {const bgG=!bgc&&bgE&&all(bgE,'gradFill')[0];if(bgG)await grad(page,bgG,0,0,SW,SH,null);}
      const tree=all(S,'spTree')[0];
      if(!tree)continue;
      async function node(n,T,RR,skipPh){ // T: {ox,oy,sx,sy} maps child EMU to slide EMU
        for(const e of [...n.children]){const t=e.localName;
          if(t==='grpSp'){const g=kid(e,'grpSpPr'),x=kid(g,'xfrm');let T2=T;if(x){const o=kid(x,'off'),ex=kid(x,'ext'),co=kid(x,'chOff'),ce=kid(x,'chExt');const sx=(+at(ex,'cx'))/((+at(ce,'cx'))||1),sy=(+at(ex,'cy'))/((+at(ce,'cy'))||1);
              T2={ox:T.ox+(+at(o,'x')-(+at(co,'x'))*sx)*T.sx,oy:T.oy+(+at(o,'y')-(+at(co,'y'))*sy)*T.sy,sx:T.sx*sx,sy:T.sy*sy};}const gx=x,grt=gx?(+at(gx,'rot')||0)/60000:0,gfh=!!gx&&at(gx,'flipH')==='1',gfv=!!gx&&at(gx,'flipV')==='1';
            if(grt||gfh||gfv){const o=kid(gx,'off'),ex=kid(gx,'ext'),gw=(+at(ex,'cx'))*T.sx/12700,gh=(+at(ex,'cy'))*T.sy/12700,gx0=(T.ox+(+at(o,'x'))*T.sx)/12700,gy0=SH-(T.oy+(+at(o,'y'))*T.sy)/12700-gh,cx=gx0+gw/2,cy=gy0+gh/2,ph=-grt*Math.PI/180,fx=gfh?-1:1,fy=gfv?-1:1,a=Math.cos(ph)*fx,b=Math.sin(ph)*fx,c=-Math.sin(ph)*fy,d=Math.cos(ph)*fy;
              page.pushOperators(PDFLib.pushGraphicsState(),PDFLib.concatTransformationMatrix(a,b,c,d,cx-(a*cx+c*cy),cy-(b*cx+d*cy)));
              const sv={h:GF.h,v:GF.v};GF.h=GF.h!==gfh;GF.v=GF.v!==gfv;
              try{await node(e,T2,RR,skipPh);}finally{GF.h=sv.h;GF.v=sv.v;page.pushOperators(PDFLib.popGraphicsState());}continue;}
            await node(e,T2,RR,skipPh);continue;}
          if(!/^(sp|pic|cxnSp|graphicFrame)$/.test(t))continue;
          if(skipPh&&all(e,'ph')[0])continue;
          let b=t==='graphicFrame'?(()=>{const x=kid(e,'xfrm');return x?{x:+at(kid(x,'off'),'x'),y:+at(kid(x,'off'),'y'),w:+at(kid(x,'ext'),'cx'),h:+at(kid(x,'ext'),'cy')}:null;})():xf(e,L);
          if(!b){if(!skipPh)skipped++;continue;}
          const X=(T.ox+b.x*T.sx)/12700,W=b.w*T.sx/12700,H=b.h*T.sy/12700,Y=SH-(T.oy+b.y*T.sy)/12700-H;
          const sp=kid(e,'spPr')||e;
          if(t==='pic'){const bl=all(e,'blip')[0],r=bl&&RR[bl.getAttribute('r:embed')],im=r&&await getImg(r.t);
            if(im){const xe2=kid(sp,'xfrm'),rt=xe2?(+at(xe2,'rot')||0)/60000:0;if(rt){const q=rotXY(X,Y,W,H,rt);page.drawImage(im,{x:q.x,y:q.y,width:W,height:H,rotate:PDFLib.degrees(q.a)});}else page.drawImage(im,{x:X,y:Y,width:W,height:H});}else if(!skipPh)skipped++;continue;}
          if(t==='graphicFrame'){const tb=all(e,'tbl')[0];if(!tb){const cr=all(e,'chart')[0],ct=cr&&RR[cr.getAttribute('r:id')];let okc=false;if(ct){try{const cx2=await rd(ct.t);okc=cx2?await drawChart(page,cx2,X,Y,W,H):false;}catch(err){console.warn('chart skipped',err);}}if(!okc&&!skipPh)skipped++;continue;}
            const cw=all(kid(tb,'tblGrid'),'gridCol').map(c=>+at(c,'w')*T.sx/12700);let yy=SH-(T.oy+b.y*T.sy)/12700;
            const tpr=kid(tb,'tblPr'),hasSty=!!(tpr&&kid(tpr,'tableStyleId')),firstRow=tpr&&at(tpr,'firstRow')==='1',band=tpr&&at(tpr,'bandRow')==='1',acc=TH.accent1?clr({children:[{localName:'srgbClr',getAttribute:()=>TH.accent1,children:[]}]}):null;
            const trs=kids(tb,'tr'),lnOf=(tcp,n)=>{const l=tcp&&kid(tcp,n);if(!l)return undefined;if(kid(l,'noFill'))return null;const c=clr(kid(l,'solidFill'));return c?{c,w:Math.max(.5,(+at(l,'w')||12700)/12700)}:undefined;};
            const RI=[];
            for(let ri=0;ri<trs.length;ri++){const tr=trs[ri],cells=kids(tr,'tc');let rh=(+at(tr,'h'))*T.sy/12700||0,xx=X;const cl=[];
              for(let c=0;c<cells.length;c++){const cel=cells[c],tcp=kid(cel,'tcPr'),sp=+at(cel,'gridSpan')||1;let w=0;for(let k=0;k<sp;k++)w+=cw[c+k]||0;w=w||40;
                const mL=(at(tcp,'marL')!=null?+at(tcp,'marL'):91440)/12700,mR=(at(tcp,'marR')!=null?+at(tcp,'marR'):91440)/12700,mT=(at(tcp,'marT')!=null?+at(tcp,'marT'):45720)/12700,mB=(at(tcp,'marB')!=null?+at(tcp,'marB'):45720)/12700;
                const isH=at(cel,'hMerge')==='1',isV=at(cel,'vMerge')==='1',tx=kid(cel,'txBody');let mh=0;
                if(tx&&!isH&&!isV){MEAS=true;try{mh=await text(tx,0,0,w-mL-mR,1e6,'t',true,null)||0;}finally{MEAS=false;}}
                rh=Math.max(rh,mh+mT+mB);cl.push({cel,tcp,tx,x:xx,w,mL,mR,mT,mB,isH,isV,rs:+at(cel,'rowSpan')||1});xx+=w;}
              rh=rh||18;RI.push({cl,rh});}
            for(let ri=0;ri<RI.length;ri++){const cl=RI[ri].cl,rh=RI[ri].rh,hdr=hasSty&&firstRow&&ri===0;
              for(const q of cl){let rhT=0;for(let k=ri;k<Math.min(RI.length,ri+q.rs);k++)rhT+=RI[k].rh;let fill=q.tcp&&kid(q.tcp,'solidFill')?clr(kid(q.tcp,'solidFill')):null;if(!fill&&hasSty&&acc){if(hdr)fill=acc;else if(band&&(ri%2===(firstRow?1:0)))fill=clr({children:[{localName:'srgbClr',getAttribute:()=>TH.accent1,children:[{localName:'lumMod',getAttribute:()=>'20000',children:[]},{localName:'lumOff',getAttribute:()=>'80000',children:[]}]}]});}
                if(q.isH||q.isV)continue;if(fill)page.drawRectangle({x:q.x,y:yy-rhT,width:q.w,height:rhT,color:fill});
                const L=lnOf(q.tcp,'lnL'),R2=lnOf(q.tcp,'lnR'),Tp=lnOf(q.tcp,'lnT'),Bt=lnOf(q.tcp,'lnB'),dflt=(!hasSty&&!q.tcp)||(!L&&!R2&&!Tp&&!Bt&&L===undefined&&!hasSty)?{c:PDFLib.rgb(.7,.7,.72),w:.5}:undefined;
                const seg=(o,x1,y1,x2,y2)=>{const u=o===undefined?dflt:o;if(u)page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},thickness:u.w,color:u.c});};
                seg(L,q.x,yy,q.x,yy-rhT);seg(R2,q.x+q.w,yy,q.x+q.w,yy-rhT);seg(Tp,q.x,yy,q.x+q.w,yy);seg(Bt,q.x,yy-rhT,q.x+q.w,yy-rhT);
                if(q.tx&&!q.isV)await text(q.tx,q.x+q.mL,yy-rhT+q.mB,q.w-q.mL-q.mR,rhT-q.mT-q.mB,'t',true,null,null,hdr?PDFLib.rgb(1,1,1):null);}
              yy-=rh;}continue;}
          const geom=all(sp,'prstGeom')[0],g=geom?at(geom,'prst'):'rect';
          let fill=clr(kid(sp,'solidFill')),ln=kid(sp,'ln'),lc=ln&&(clr(kid(ln,'solidFill'))||(kid(ln,'gradFill')&&kid(kid(ln,'gradFill'),'gsLst')&&kids(kid(kid(ln,'gradFill'),'gsLst'),'gs')[0]?clr(kids(kid(kid(ln,'gradFill'),'gsLst'),'gs')[0]):null)),lw=ln&&at(ln,'w')?+at(ln,'w')/12700:(lc?1:0);
          const st=kid(e,'style');if(st){if(!fill&&!kid(sp,'noFill')&&kid(st,'fillRef'))fill=clr(kid(st,'fillRef'));if(!lc&&!(ln&&kid(ln,'noFill'))&&kid(st,'lnRef')){lc=clr(kid(st,'lnRef'));lw=lw||1;}}
          if(kid(sp,'noFill'))fill=null;
          const xe=kid(sp,'xfrm'),rot=xe?(+at(xe,'rot')||0)/60000:0,fh=!!xe&&at(xe,'flipH')==='1',fv=!!xe&&at(xe,'flipV')==='1';
          const gf=!fill&&!kid(sp,'noFill')?kid(sp,'gradFill'):null;
          if(t==='cxnSp'||/^(line|straightConnector1)$/.test(g)){if(lc){let x1=X,y1=Y+H,x2=X+W,y2=Y;if(fv){y1=Y;y2=Y+H;}if(fh){const tmp=x1;x1=x2;x2=tmp;}
              page.drawLine({start:{x:x1,y:y1},end:{x:x2,y:y2},thickness:lw||1,color:lc,dashArray:dashOf(ln,lw)});
              const head=(px,py,qx,qy)=>{const a=Math.atan2(py-qy,px-qx),L2=Math.max(6,(lw||1)*3.5),w2=L2*0.45;page.drawSvgPath(svgOf([[px,py],[px-L2*Math.cos(a)+w2*Math.sin(a),py-L2*Math.sin(a)-w2*Math.cos(a)],[px-L2*Math.cos(a)-w2*Math.sin(a),py-L2*Math.sin(a)+w2*Math.cos(a)]]),{x:0,y:SH,color:lc});};
              const te=ln&&kid(ln,'tailEnd'),he=ln&&kid(ln,'headEnd');if(te&&at(te,'type')&&at(te,'type')!=='none')head(x2,y2,x1,y1);if(he&&at(he,'type')&&at(he,'type')!=='none')head(x1,y1,x2,y2);}
            continue;}
          const cgE=kid(sp,'custGeom'),cust=cgE?custPaths(cgE,X,Y,W,H,rot,fh,fv):null,pf=!fill&&!kid(sp,'noFill')?kid(sp,'pattFill'):null;
          const poly=cust?cust[0].pts:polyPts(g,X,Y,W,H,kid(geom,'avLst'),rot,fh,fv),fo=fill&&fill.a!=null?fill.a:undefined,lo=lc&&lc.a!=null?lc.a:undefined;
          {const sh=kid(kid(sp,'effectLst'),'outerShdw');
            if(sh&&!cust&&(fill||gf||pf)){const dist=(+at(sh,'dist')||0)/12700,dir=(+at(sh,'dir')||0)/60000*Math.PI/180,blur=(+at(sh,'blurRad')||0)/12700,sc=clr(sh)||PDFLib.rgb(0,0,0),al=sc.a==null?.5:sc.a,dx=dist*Math.cos(dir),dy=-dist*Math.sin(dir),nL=blur>1?5:1;
              for(let k=0;k<nL;k++){const ex=blur>1?blur*(1-k/nL)/2:0,op=Math.min(1,al/nL*(blur>1?1.7:1));
                if(poly)page.drawSvgPath(svgOf(poly),{x:dx,y:SH+dy,color:sc,opacity:op,borderColor:ex>0?sc:undefined,borderWidth:ex*2,borderOpacity:op});
                else page.drawRectangle({x:X+dx,y:Y+dy,width:W,height:H,color:sc,opacity:op,borderColor:ex>0?sc:undefined,borderWidth:ex*2,borderOpacity:op});}}}
          if(cust){for(const cp of cust){
              if(cp.fill){if(gf)await grad(page,gf,X,Y,W,H,cp.pts);else if(pf)await patt(page,pf,X,Y,W,H,cp.pts);else if(fill)page.drawSvgPath(cp.d,{x:0,y:SH,color:fill,opacity:fo});}
              if(lc&&cp.stroke)page.drawSvgPath(cp.dS,{x:0,y:SH,borderColor:lc,borderWidth:lw,borderOpacity:lo,borderDashArray:dashOf(ln,lw)});}}
          else{
            if(gf)await grad(page,gf,X,Y,W,H,poly);else if(pf)await patt(page,pf,X,Y,W,H,poly);
            if(fill||lc){if(poly)page.drawSvgPath(svgOf(poly),{x:0,y:SH,color:fill||undefined,opacity:fo,borderColor:lc||undefined,borderOpacity:lo,borderWidth:lc?lw:0,borderDashArray:dashOf(ln,lw)});
              else page.drawRectangle({x:X,y:Y,width:W,height:H,color:fill||undefined,opacity:fo,borderColor:lc||undefined,borderOpacity:lo,borderWidth:lc?lw:0,borderDashArray:dashOf(ln,lw)});}}
          const tx=kid(e,'txBody');if(tx){const bp=kid(tx,'bodyPr'),ph=all(e,'ph')[0];
            const li=v=>(v==null?null:+v/12700),l=li(at(bp,'lIns')),r2=li(at(bp,'rIns')),tp=li(at(bp,'tIns')),bt=li(at(bp,'bIns'));
            const vt=at(bp,'vert'),vm=/^(vert|eaVert)$/.test(vt||'')?'cw':vt==='vert270'?'ccw':null,cxs=X+W/2,cys=Y+H/2,pm=[],anc=at(bp,'anchor')||(ph&&/title|ctrTitle/.test(at(ph,'type')||'')?'ctr':'t'),fsc=at(kid(bp,'normAutofit'),'fontScale'),sty=ph?phStyleFn(e,L):null;
            if(rot){const p2=-rot*Math.PI/180,ca=Math.cos(p2),sa=Math.sin(p2);pm.push([ca,sa,-sa,ca,cxs-(ca*cxs-sa*cys),cys-(sa*cxs+ca*cys)]);}
            if(GF.h||GF.v)pm.push([GF.h?-1:1,0,0,GF.v?-1:1,GF.h?2*cxs:0,GF.v?2*cys:0]);
            if(vm)pm.push(vm==='ccw'?[0,1,-1,0,X+W,Y]:[0,-1,1,0,X,Y+H]);
            if(pm.length)page.pushOperators(PDFLib.pushGraphicsState(),...pm.map(m=>PDFLib.concatTransformationMatrix(...m)));
            try{if(vm)await text(tx,3.6,7.2,H-7.2,W-14.4,anc,false,ph,fsc,null,sty);
              else await text(tx,X+(l==null?7.2:l),Y+(bt==null?3.6:bt),W-(l==null?7.2:l)-(r2==null?7.2:r2),H-(tp==null?3.6:tp)-(bt==null?3.6:bt),anc,false,ph,fsc,null,sty);}
            finally{if(pm.length)page.pushOperators(PDFLib.popGraphicsState());}}
        }}
      let MEAS=false;
      async function text(tx,x0,y0,w,h,anchor,tbl,ph,fscale,dcol,phst){
        const ty=ph?(at(ph,'type')||'body'):'';const base=/title|ctrTitle/i.test(ty)?32:/subTitle/.test(ty)?20:ph?18:tbl?12:18;
        const sc0=fscale?(+fscale/100000):1;const paras=[];
        for(const p of kids(tx,'p')){const pp=kid(p,'pPr'),lvl=+(at(pp,'lvl')||0),pst=Object.assign({},phst?phst(lvl):null);mergeLvl(pst,pp);
          const jc=pst.algn||(!phst&&/title|ctrTitle/i.test(ty)&&/ctr/.test(anchor)?'ctr':'l');
          const bu=pp&&kid(pp,'buChar'),bn=pp&&kid(pp,'buAutoNum'),runs=[];
          for(const r of [...p.children]){if(r.localName==='br'){runs.push({t:'\n'});continue;}if(!/^(r|fld)$/.test(r.localName))continue;
            const rp=kid(r,'rPr'),tt=kid(r,'t');if(!tt)continue;runs.push({t:tt.textContent,sz:rp&&at(rp,'sz')?+at(rp,'sz')/100:null,b:rp&&at(rp,'b')!=null?at(rp,'b')==='1':null,i:rp&&at(rp,'i')!=null?at(rp,'i')==='1':null,col:rp&&clr(kid(rp,'solidFill')),f:rp&&(at(kid(rp,'latin'),'typeface'))});}
          const endSz=kid(p,'endParaRPr');
          runs.forEach(r=>{if(r.b==null)r.b=!!pst.b;if(r.i==null)r.i=!!pst.i;if(!r.f&&pst.f)r.f=pst.f;if(!r.col&&pst.col)r.col=pst.col;if(r.sz==null&&pst.sz)r.sz=pst.sz;});
          let buV=bu?at(bu,'char'):bn?'#':(pst.bu==='none'||kid(pp||p,'buNone'))?null:pst.bu||(ph&&!/title|ctrTitle|subTitle/i.test(ty)&&/body|obj|^$/.test(ty||'body')&&!tbl?'\u2022':null);
          if(buV&&/wingdings|symbol/i.test(at(kid(pp,'buFont'),'typeface')||''))buV='\u2022';
          paras.push({jc,runs,bu:buV,lvl,es:endSz&&at(endSz,'sz')?+at(endSz,'sz')/100:(pst.sz||null),mL:pst.marL!=null?pst.marL/12700:null,indn:pst.indent!=null?pst.indent/12700:null,sb:pst.sb,sa:pst.sa,ls:pst.ls});}
        for(let sc=Math.max(sc0,0.41);sc>0.4;sc-=0.07){const out=[];let tot=0,num=0;
          for(const P of paras){const ind=P.mL!=null?P.mL:(P.bu?18:0)+P.lvl*18,mw=w-ind,lsm=P.ls&&P.ls.pct?P.ls.pct:1;let lines=[],cur=[],cw=0,lh=0;
            const fz=r=>(r.sz||P.es||base)*sc;
            const toks=[];for(const r of P.runs){if(r.t==='\n'){toks.push({br:1});continue;}r.t.split(/( +)/).forEach(s=>{if(s)toks.push({s,r});});}
            for(const k of toks){if(k.br){lines.push({c:cur,w:cw,lh:lh||base*sc*1.2});cur=[];cw=0;lh=0;continue;}
              const f=FN_SYNC(k.r),zz=fz(k.r),wd=wid(f,k.s,zz);
              if(cw+wd>mw&&cur.length&&k.s.trim()){lines.push({c:cur,w:cw,lh});cur=[];cw=0;lh=0;}
              cur.push({s:k.s,r:k.r,f,zz,wd});cw+=wd;lh=Math.max(lh,P.ls&&P.ls.pt?P.ls.pt:zz*1.2*lsm);}
            lines.push({c:cur,w:cw,lh:lh||(P.es||base)*sc*1.2});
            const ref=lines[0]&&lines[0].c[0]?lines[0].c[0].zz:base*sc,spv=o2=>!o2?null:o2.pt!=null?o2.pt:o2.pct*ref,sbv=out.length&&P.sb?(spv(P.sb)||0):0,sav=P.sa?(spv(P.sa)||0):base*sc*0.2;
            const ph2=lines.reduce((a,l)=>a+l.lh,0)+sbv+sav;tot+=ph2;out.push({P,lines,ind,sbv,sav,n:P.bu==='#'?++num:0});}
          if(MEAS)return tot;if(tot<=h*1.02||sc<=0.45+0.07){await emit(out,x0,y0,w,h,tot,anchor,sc,base,dcol);return;}}
      }
      const colCss=c=>c&&c.red!=null?'rgb('+Math.round(c.red*255)+','+Math.round(c.green*255)+','+Math.round(c.blue*255)+')':'#222';
      async function emit(out,x0,y0,w,h,tot,anchor,sc,base,dcol){
        let y=anchor==='ctr'?y0+h/2+tot/2:anchor==='b'?y0+tot:y0+h;
        for(const o of out){y-=o.sbv||0;let first=true;for(const l of o.lines){y-=l.lh;let x=x0+o.ind;
          if(o.P.jc==='ctr')x+=(w-o.ind-l.w)/2;else if(o.P.jc==='r')x+=w-o.ind-l.w;
          if(first&&o.P.bu){const bf=await font('',false,false),bs=(l.c[0]?l.c[0].zz:12),bc=o.P.bu==='#'?o.n+'.':'\u2022';try{page.drawText(bc,{x:x0+o.ind+(o.P.indn!=null?o.P.indn:-16),y:y+l.lh*0.22,size:bs,font:bf,color:(l.c[0]&&l.c[0].r.col)||PDFLib.rgb(.1,.1,.1)});}catch(e){}}
          first=false;
          for(const c of l.c){const f=await font(c.r.f,c.r.b,c.r.i);const s=c.s.replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-').replace(/\u2022/g,'\u2022');
            const okc=csOf(f);if([...s].every(ch=>okc.has(ch.codePointAt(0))||/\s/.test(ch))){if(s.trim())page.drawText(s,{x,y:y+l.lh*0.22,size:c.zz,font:f,color:c.r.col||dcol||PDFLib.rgb(.1,.1,.1)});}
            else if(s.trim()){const k=3,wpx=Math.ceil(c.wd*k)+4,hpx=Math.ceil(c.zz*1.4*k);cv.width=wpx;cv.height=hpx;cx.font=(c.r.i?'italic ':'')+(c.r.b?'bold ':'')+(c.zz*k)+'px sans-serif';cx.fillStyle=colCss(c.r.col||dcol);cx.fillText(s,2,c.zz*1.05*k);const im=await doc.embedPng(cv.toDataURL('image/png'));cv.width=cv.height=0;page.drawImage(im,{x,y:y-c.zz*0.1,width:wpx/k,height:hpx/k});}
            x+=c.wd;}}
          y-=(o.sav!=null?o.sav:base*sc*0.2);}
      }
      if(at(S.documentElement,'showMasterSp')!=='0'){
        if(L.L&&L.M&&at(L.L.documentElement,'showMasterSp')!=='0'){const mt=all(L.M,'spTree')[0];if(mt)await node(mt,ID,L.Mrel||{},true);}
        const lt=L.L&&all(L.L,'spTree')[0];if(lt)await node(lt,ID,L.Lrel||{},true);}
      await node(tree,ID,rel,false);
      if(si===0)window.__p2p={skipped:0};window.__p2p.skipped+=skipped;skipped=0;
    }
    return doc.save();
    function FN_SYNC(r){const k=(/courier|consolas|mono/i.test(r.f||'')?'Courier':/times|georgia|garamond|cambria|book/i.test(r.f||'')&&!/sans/i.test(r.f||'')?'Times':'Helvetica')+(r.b?'B':'')+(r.i?'I':'');return FN[k]||FN['Helvetica']||null;}
    function wid(f,s,sz){s=s.replace(/[\u2018\u2019]/g,"'").replace(/[\u201c\u201d]/g,'"').replace(/[\u2013\u2014]/g,'-');
      const okc=f?csOf(f):null;if(f&&[...s].every(ch=>okc.has(ch.codePointAt(0))||/\s/.test(ch)))return f.widthOfTextAtSize(s,sz);if(!cx)return s.length*sz*0.55;cx.font=sz+'px sans-serif';return cx.measureText(s).width;}
  }
  function wire(id,rx,conv,label){
    let file=null;const $=x=>document.getElementById(id+'-'+x);
    setupDrop(id+'-drop',id+'-input',fs=>{if(!fs.length)return;file=fs[0];$('filename').textContent=file.name+' - '+formatBytes(file.size);$('go').disabled=false;setStatus(id+'-status','');},false,f=>rx.test(f.name),id+'-status');
    withBusy($('go'),'Converting…',async()=>{
      if(!file){setStatus(id+'-status','Please choose a file first.','err');return;}
      if(id==='xls2pdf'){ try{ await window.__lazyLib('XLSX'); }catch(e){} }
      const lib={word2pdf:window.JSZip,ppt2pdf:window.JSZip,xls2pdf:window.XLSX}[id];
      if(!lib){setStatus(id+'-status','The converter library did not load. Check your internet connection and reload.','err');return;}
      const curFile=file;
      const prog=$('progress');prog.style.display='block';setStatus(id+'-status','Converting…');
      try{const out=await conv(curFile,$('size').value);
        setStatus(id+'-status','Done. '+(typeof label==='function'?label():label),'ok');
        download(out,curFile.name.replace(/\.[^.]+$/,'')+'.pdf','application/pdf',id+'-status');
      }catch(err){if(err&&err.name==='CancelError')throw err;setStatus(id+'-status','Could not convert this file: '+friendlyError(err),'err');}
      finally{prog.style.display='none';}
    });
  }
  (function(){const z=document.getElementById('word2pdf-size'),o=document.getElementById('word2pdf-orient'),h=document.getElementById('word2pdf-sizehint');if(!z||!o||!h)return;
    const up=()=>{const doc=z.value==='doc';h.textContent=doc?(o.value==='auto'?'Pages keep the size and orientation set in Word.':'Page size from Word, all pages turned '+o.value+'.'):'Every page is resized to '+z.options[z.selectedIndex].text.split(' (')[0]+(o.value==='auto'?', keeping Word\u2019s portrait or landscape.':', '+o.value+'.');};
    z.addEventListener('change',up);o.addEventListener('change',up);up();})();
  wire('word2pdf',/\.docx$/i,async(file,size)=>{
    window.__w2p='full';try{return await docxToPdf(file,size);}catch(e){if(e&&e.name==='CancelError')throw e;window.__w2p='text';console.warn('Word layout engine failed, using text mode',e);}
    try{await window.__lazyLib('mammoth');}catch(e){}if(!window.mammoth)throw new Error('The layout engine could not read this file and the backup reader did not load. Check your internet connection and reload.');const b=await wordBlocks(file);if(!b.length)throw new Error('No text found in this document.');
    const w=await writer(size,false);const hs={1:22,2:18,3:15,4:13,5:12,6:11};
    for(const x of b){
      if(x.k==='h')await w.para(x.t,hs[x.l],true,0,6);
      else if(x.k==='p')await w.para(x.t,11,x.b);
      else if(x.k==='li')await w.para(x.t,11,false,x.o?14:16,3,!x.o);
      else await w.table(x.rows,9);
    }
    return w.save();
  },()=>window.__w2p==='full'?'Text, pictures (including cropped and floating ones), text boxes and shapes, footnotes and endnotes, sections (page size, orientation, columns, own headers and footers, page-number restarts), page borders, tables with merged cells (also across pages) and repeated header rows, vertical cell text, colours, alignment, lists, shaded and bordered paragraphs, tab stops and page numbers are kept. Fonts map to the closest standard PDF font.':'Layout mode failed for this file, so only text, lists and tables are in the PDF.');
  wire('ppt2pdf',/\.pptx$/i,async(file,size)=>{try{return await pptxToPdf(file);}catch(e){if(e&&e.name==='CancelError')throw e;console.warn('PowerPoint layout engine failed, using text mode',e);window.__p2pFail=1;}
    const sl=await pptSlides(file);if(!sl.length)throw new Error('No slides found.');
    const w=await writer(size,true,48);
    for(let i=0;i<sl.length;i++){w.newPage();const ps=sl[i];if(!ps.length){await w.para('(no text on this slide)',14,false);continue;}
      await w.para(ps[0],26,true,0,14);for(const t of ps.slice(1))await w.para(t,16,false,16,6,true);}
    return w.save();
  },()=>{const f=window.__p2pFail;window.__p2pFail=0;return f?'Layout mode failed for this file, so only slide text is in the PDF.':'One page per slide at the original slide size. Master and layout shapes, backgrounds and gradients, pictures, groups, shapes, text positions, tables and charts are kept; fonts map to the closest standard PDF font.'+((window.__p2p&&window.__p2p.skipped)?' '+window.__p2p.skipped+' object(s) such as SmartArt, equations or video could not be drawn.':'');});
  wire('xls2pdf',/\.(xlsx|xls|csv)$/i,async(file,size)=>{
    const sh=await sheets(file);if(!sh.length||sh.every(s=>!s.rows.length))throw new Error('No data found.');
    const w=await writer(size,true,36);
    for(const s of sh){if(!s.rows.length)continue;w.newPage();await w.para(s.name,14,true,0,8);await w.table(s.rows,8);}
    return w.save();
  },'One table per sheet. Formulas show their calculated values.');
})();


})();
