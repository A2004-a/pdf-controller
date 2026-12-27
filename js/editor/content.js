/* Studio content engine: reads PDF page content streams glyph by glyph, and can remove individual glyphs
   for real (used by "edit existing text" and by redaction). No DOM: runs in the page, a Worker or Node. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory;
  else root.StudioContent=factory;
})(typeof self!=='undefined'?self:this,function(PDFLib){
  'use strict';
  const {PDFName,PDFArray,PDFDict,PDFNumber,PDFRawStream,PDFStream,PDFString,PDFHexString,PDFRef}=PDFLib;
  const N=s=>PDFName.of(s);
  const latin=u=>{let s='';for(let i=0;i<u.length;i+=8192)s+=String.fromCharCode.apply(null,u.subarray(i,i+8192));return s;};
  const toBytes=s=>{const u=new Uint8Array(s.length);for(let i=0;i<s.length;i++)u[i]=s.charCodeAt(i)&255;return u;};
  const mul=(m,n)=>[m[0]*n[0]+m[1]*n[2],m[0]*n[1]+m[1]*n[3],m[2]*n[0]+m[3]*n[2],m[2]*n[1]+m[3]*n[3],m[4]*n[0]+m[5]*n[2]+n[4],m[4]*n[1]+m[5]*n[3]+n[5]];
  const apply=(m,x,y)=>[m[0]*x+m[2]*y+m[4],m[1]*x+m[3]*y+m[5]];
  const num=v=>v instanceof PDFNumber?v.asNumber():(typeof v==='number'?v:0);
  const fmt=n=>{if(!isFinite(n))return '0';const s=(Math.abs(n)<1e-6?0:n).toFixed(4);return s.replace(/\.?0+$/,'')||'0';};

  function streamBytes(s){
    if(!s) return new Uint8Array(0);
    if(s instanceof PDFRawStream) return PDFLib.decodePDFRawStream(s).decode();
    if(typeof s.getUnencodedContents==='function') return s.getUnencodedContents();
    return s.getContents();
  }
  function pageContentBytes(node){
    const c=node.context.lookup(node.get(N('Contents'))); if(!c) return new Uint8Array(0);
    if(c instanceof PDFArray){
      const parts=[];let n=0;
      for(let i=0;i<c.size();i++){const b=streamBytes(c.lookup(i));parts.push(b);n+=b.length+1;}
      const out=new Uint8Array(n);let o=0;parts.forEach(b=>{out.set(b,o);o+=b.length;out[o++]=10;});return out;
    }
    return streamBytes(c);
  }

  /* ---------- tokenizer ---------- */
  const WS=new Uint8Array(256);[0,9,10,12,13,32].forEach(c=>WS[c]=1);
  const DL=new Uint8Array(256);'()<>[]{}/%'.split('').forEach(c=>DL[c.charCodeAt(0)]=1);
  function parseOps(b){
    let i=0;const n=b.length,ops=[];
    const skip=()=>{for(;i<n;){if(WS[b[i]])i++;else if(b[i]===37){while(i<n&&b[i]!==10&&b[i]!==13)i++;}else break;}};
    const word=()=>{const s=i;while(i<n&&!WS[b[i]]&&!DL[b[i]])i++;return latin(b.subarray(s,i));};
    function str(){
      const out=[];let d=1;i++;
      while(i<n){let c=b[i++];
        if(c===92){c=b[i++];
          if(c===110)out.push(10);else if(c===114)out.push(13);else if(c===116)out.push(9);else if(c===98)out.push(8);else if(c===102)out.push(12);
          else if(c>=48&&c<=55){let v=c-48;for(let k=0;k<2&&b[i]>=48&&b[i]<=55;k++)v=v*8+b[i++]-48;out.push(v&255);}
          else if(c===13){if(b[i]===10)i++;}else if(c!==10)out.push(c);
        }else if(c===40){d++;out.push(c);}else if(c===41){if(!--d)break;out.push(c);}else out.push(c);}
      return {t:'s',v:Uint8Array.from(out)};
    }
    function hex(){
      let h='';i++;while(i<n&&b[i]!==62){if(!WS[b[i]])h+=String.fromCharCode(b[i]);i++;}i++;
      if(h.length&1)h+='0';const u=new Uint8Array(h.length/2);for(let k=0;k<u.length;k++)u[k]=parseInt(h.substr(k*2,2),16)||0;return {t:'s',v:u};
    }
    function value(){
      skip();if(i>=n)return null;const s=i,c=b[i];
      if(c===40)return str();
      if(c===60){if(b[i+1]===60){i+=2;const kv=[];for(;;){skip();if(i>=n)break;if(b[i]===62){i+=2;break;}const k=value();if(!k)break;const v=value();if(!v)break;kv.push([k,v]);}return {t:'d',v:kv,s,e:i};}return hex();}
      if(c===91){i++;const a=[];for(;;){skip();if(i>=n)break;if(b[i]===93){i++;break;}const v=value();if(!v)break;a.push(v);}return {t:'a',v:a};}
      if(c===47){i++;return {t:'n',v:word().replace(/#([0-9a-fA-F]{2})/g,(_,h)=>String.fromCharCode(parseInt(h,16)))};}
      if(DL[c]){i++;return {t:'x',v:String.fromCharCode(c)};}
      const w=word();
      if(/^[+-]?[\d.]/.test(w)||/^-+[\d.]/.test(w)){const f=parseFloat(w.replace(/^-+/,'-'));return {t:'f',v:isNaN(f)?0:f};}
      if(w==='true'||w==='false'||w==='null')return {t:'b',v:w};
      return {t:'o',v:w};
    }
    let args=[],start=-1;
    while(i<n){
      skip();if(i>=n)break;if(start<0)start=i;const before=i;
      const v=value();if(!v)break;if(i===before){i++;continue;}
      if(v.t!=='o'){if(v.t!=='x')args.push(v);continue;}
      if(v.v==='BI'){
        const kv={};for(;;){const s=i;const k=value();if(!k||(k.t==='o'&&k.v==='ID'))break;if(k.t!=='n'){if(i===s)i++;continue;}kv[k.v]=value();}
        i++;
        for(;i<n;i++){if(b[i]===69&&b[i+1]===73&&WS[b[i-1]]&&(i+2>=n||WS[b[i+2]])){
          let ok=true;for(let k=i+2;k<Math.min(n,i+22);k++){const c=b[k];if(c>127||(c<32&&!WS[c])){ok=false;break;}}
          if(ok){i+=2;break;}}}
        ops.push({op:'BI',a:[],s:start,e:i});
      }else ops.push({op:v.v,a:args,s:start,e:i});
      args=[];start=-1;
    }
    return ops;
  }

  /* ---------- fonts ---------- */
  const GN={space:' ',exclam:'!',quotedbl:'"',numbersign:'#',dollar:'$',percent:'%',ampersand:'&',quotesingle:"'",parenleft:'(',parenright:')',asterisk:'*',plus:'+',comma:',',hyphen:'-',period:'.',slash:'/',zero:'0',one:'1',two:'2',three:'3',four:'4',five:'5',six:'6',seven:'7',eight:'8',nine:'9',colon:':',semicolon:';',less:'<',equal:'=',greater:'>',question:'?',at:'@',bracketleft:'[',backslash:'\\',bracketright:']',asciicircum:'^',underscore:'_',grave:'`',braceleft:'{',bar:'|',braceright:'}',asciitilde:'~',quoteleft:'\u2018',quoteright:'\u2019',quotedblleft:'\u201c',quotedblright:'\u201d',quotesinglbase:'\u201a',quotedblbase:'\u201e',endash:'\u2013',emdash:'\u2014',bullet:'\u2022',ellipsis:'\u2026',fi:'\ufb01',fl:'\ufb02',ff:'\ufb00',ffi:'\ufb03',ffl:'\ufb04',dagger:'\u2020',daggerdbl:'\u2021',trademark:'\u2122',copyright:'\u00a9',registered:'\u00ae',degree:'\u00b0',plusminus:'\u00b1',section:'\u00a7',paragraph:'\u00b6',periodcentered:'\u00b7',minus:'\u2212',multiply:'\u00d7',divide:'\u00f7',Euro:'\u20ac',sterling:'\u00a3',yen:'\u00a5',cent:'\u00a2',germandbls:'\u00df',ae:'\u00e6',AE:'\u00c6',oe:'\u0153',OE:'\u0152',oslash:'\u00f8',Oslash:'\u00d8',dotlessi:'\u0131',guillemotleft:'\u00ab',guillemotright:'\u00bb',nbspace:'\u00a0'};
  const ACC={acute:'\u0301',grave:'\u0300',circumflex:'\u0302',dieresis:'\u0308',tilde:'\u0303',ring:'\u030a',cedilla:'\u0327',caron:'\u030c'};
  function glyphName(g){
    if(GN[g])return GN[g];if(/^[A-Za-z]$/.test(g))return g;let m;
    if((m=/^uni([0-9A-F]{4})/.exec(g))||(m=/^u([0-9A-F]{4,6})$/.exec(g)))return String.fromCodePoint(parseInt(m[1],16));
    if((m=/^([A-Za-z])(acute|grave|circumflex|dieresis|tilde|ring|cedilla|caron)$/.exec(g)))return (m[1]+ACC[m[2]]).normalize('NFC');
    return null;
  }
  const td=enc=>{try{return new TextDecoder(enc);}catch(e){return new TextDecoder();}};
  const table=enc=>{const d=td(enc),t=[];for(let c=0;c<256;c++)t[c]=c<32?'':d.decode(Uint8Array.of(c));return t;};
  const WIN=table('windows-1252'),MAC=table('macintosh'),STD=WIN.slice();STD[39]='\u2019';STD[96]='\u2018';
  for(let c=128;c<256;c++)STD[c]='';
  Object.entries({161:'\u00a1',162:'\u00a2',163:'\u00a3',165:'\u00a5',167:'\u00a7',169:"'",170:'\u201c',171:'\u00ab',174:'\ufb01',175:'\ufb02',177:'\u2013',178:'\u2020',179:'\u2021',180:'\u00b7',182:'\u00b6',183:'\u2022',184:'\u201a',185:'\u201e',186:'\u201d',187:'\u00bb',188:'\u2026',208:'\u2014',225:'\u00c6',241:'\u00e6',245:'\u0131',249:'\u00f8',250:'\u0153',251:'\u00df'}).forEach(([k,v])=>STD[k]=v);
  const hexStr=h=>{let s='';for(let i=0;i+3<h.length;i+=4)s+=String.fromCharCode(parseInt(h.substr(i,4),16));return s||String.fromCharCode(parseInt(h||'0',16));};
  function parseCMap(txt){
    const m=new Map();let r;
    const ch=/beginbfchar([\s\S]*?)endbfchar/g;while((r=ch.exec(txt))){const p=/<([0-9a-fA-F\s]+)>\s*<([0-9a-fA-F\s]*)>/g;let q;while((q=p.exec(r[1])))m.set(parseInt(q[1].replace(/\s/g,''),16),hexStr(q[2].replace(/\s/g,'')));}
    const rg=/beginbfrange([\s\S]*?)endbfrange/g;while((r=rg.exec(txt))){const p=/<([0-9a-fA-F]+)>\s*<([0-9a-fA-F]+)>\s*(?:<([0-9a-fA-F\s]+)>|\[([^\]]*)\])/g;let q;
      while((q=p.exec(r[1]))){const a=parseInt(q[1],16),z=Math.min(parseInt(q[2],16),a+65535);
        if(q[4]!=null){(q[4].match(/<([0-9a-fA-F\s]*)>/g)||[]).forEach((x,i)=>m.set(a+i,hexStr(x.replace(/[<>\s]/g,''))));}
        else{const s=hexStr(q[3].replace(/\s/g,'')),l=s.length-1,c=s.charCodeAt(l);for(let k=a;k<=z;k++)m.set(k,s.slice(0,l)+String.fromCharCode(c+k-a));}}}
    return m;
  }
  const STDF=[[/courier|mono|consol/i,'Courier'],[/times|serif|roman|georgia|garamond|minion|palatino|cambria|book|cmr|nimbusrom/i,'Times'],[/./,'Helvetica']];
  function styleOf(name,flags){
    const bold=/bold|black|heavy|semib|demi|cmbx/i.test(name)||!!(flags&262144),italic=/ital|obli|cmti/i.test(name)||!!(flags&64);
    let family=/arial|helvet|sans/i.test(name)?'sans':(/courier|mono|consol/i.test(name)||(flags&1))?'mono':(STDF[1][0].test(name)||(flags&2))?'serif':'sans';
    return {bold,italic,family};
  }
  function stdName(name,st){
    const f=st.family==='mono'?'Courier':st.family==='serif'?'Times':'Helvetica',o=f==='Times'?'Italic':'Oblique';
    const suf=(st.bold?'Bold':'')+(st.italic?o:'');return f+(suf?'-'+suf:(f==='Times'?'-Roman':''));
  }
  function loadFont(ctx,ref,cache){
    const dict=ctx.lookup(ref);if(!(dict instanceof PDFDict))return null;
    if(cache.has(dict))return cache.get(dict);
    const get=k=>ctx.lookup(dict.get(N(k))),nm=v=>v instanceof PDFName?v.decodeText():'';
    const sub=nm(get('Subtype')),base=nm(get('BaseFont')),f={dict,ref:ref instanceof PDFRef?ref:null,name:base.replace(/^[A-Z]{6}\+/,''),subset:/^[A-Z]{6}\+/.test(base),two:false,w:new Map(),dw:0,uni:new Map(),scale:.001,asc:.9,desc:-.22,uncertain:false,type3:sub==='Type3',used:new Set()};
    cache.set(dict,f);
    let fd=get('FontDescriptor');
    const tu=get('ToUnicode');if(tu instanceof PDFStream){try{f.uni=parseCMap(latin(streamBytes(tu)));}catch(e){}}
    f.hasTU=f.uni.size>0;
    if(sub==='Type0'){
      f.two=true;const enc=get('Encoding');if(!(enc instanceof PDFName&&/^Identity-H$/.test(nm(enc))))f.uncertain=true;
      const df=get('DescendantFonts'),d=df instanceof PDFArray?df.lookup(0):null;
      if(d instanceof PDFDict){
        const dw=d.lookup(N('DW'));f.dw=dw instanceof PDFNumber?num(dw):1000;fd=d.lookup(N('FontDescriptor'));
        const W=d.lookup(N('W'));if(W instanceof PDFArray){for(let i=0;i<W.size();){const c=num(W.lookup(i)),nx=W.lookup(i+1);
          if(nx instanceof PDFArray){for(let k=0;k<nx.size();k++)f.w.set(c+k,num(nx.lookup(k)));i+=2;}
          else{const z=Math.min(num(nx),c+65535),v=num(W.lookup(i+2));for(let k=c;k<=z;k++)f.w.set(k,v);i+=3;}}}
      }
    }else{
      const fc=num(get('FirstChar')),W=get('Widths');
      if(W instanceof PDFArray)for(let k=0;k<W.size();k++)f.w.set(fc+k,num(W.lookup(k)));
      if(sub==='Type3'){const fm=get('FontMatrix');f.scale=fm instanceof PDFArray?Math.abs(num(fm.lookup(0)))||.001:.001;f.noReuse=true;}
      let enc=get('Encoding'),bt=null,diff=null;
      if(enc instanceof PDFDict){diff=enc.lookup(N('Differences'));enc=enc.lookup(N('BaseEncoding'));}
      const en=nm(enc);bt=en==='WinAnsiEncoding'?WIN:en==='MacRomanEncoding'?MAC:(fd instanceof PDFDict&&(num(fd.lookup(N('Flags')))&4)&&!diff)?null:STD;
      const own=new Map();if(bt)bt.forEach((u,c)=>{if(u)own.set(c,u);});
      if(diff instanceof PDFArray){let c=0;for(let k=0;k<diff.size();k++){const v=diff.lookup(k);if(v instanceof PDFNumber)c=num(v);else if(v instanceof PDFName){const u=glyphName(v.decodeText());if(u)own.set(c,u);else own.delete(c);c++;}}}
      own.forEach((u,c)=>{if(!f.uni.has(c))f.uni.set(c,u);});
    }
    const flags=fd instanceof PDFDict?num(fd.lookup(N('Flags'))):0;
    f.embedded=fd instanceof PDFDict&&['FontFile','FontFile2','FontFile3'].some(k=>fd.has(N(k)));
    if(fd instanceof PDFDict){const a=num(fd.lookup(N('Ascent')))/1000,d=num(fd.lookup(N('Descent')))/1000;if(a>.5&&a<1.3)f.asc=a;if(d<-.05&&d>-.6)f.desc=d;if(!f.two)f.dw=num(fd.lookup(N('MissingWidth')));}
    Object.assign(f,styleOf(f.name,flags));
    if(!f.two&&!f.w.size){try{const e=PDFLib.StandardFontEmbedder.for(stdName(f.name,f));for(let c=32;c<256;c++){const u=f.uni.get(c);if(u)try{f.w.set(c,e.widthOfTextAtSize(u,1000));}catch(x){}}}catch(e){}f.dw=f.dw||500;}
    return f;
  }

  /* ---------- interpreter ---------- */
  const hexc=(r,g,b)=>'#'+[r,g,b].map(v=>Math.max(0,Math.min(255,Math.round(v*255))).toString(16).padStart(2,'0')).join('');
  function colorOf(args){
    const v=args.filter(a=>a.t==='f').map(a=>a.v);
    if(v.length===1)return hexc(v[0],v[0],v[0]);if(v.length===3)return hexc(v[0],v[1],v[2]);
    if(v.length===4){const k=1-v[3];return hexc((1-v[0])*k,(1-v[1])*k,(1-v[2])*k);}return null;
  }
  const hit=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
  /* Walks one stream. visit(glyph) returns true to remove that glyph. on(kind,box,extra) reports images and vector art.
     Returns the rewritten bytes, or null when nothing changed. */
  function walk(ctx,bytes,resources,ctm0,env){
    const ops=parseOps(bytes),edits=[],swapped=new Set();let depth=0;
    const res=k=>{const d=resources&&resources.lookup(N(k));return d instanceof PDFDict?d:null;};
    let g={ctm:ctm0,font:null,fs:0,tc:0,tw:0,tz:1,tl:0,ts:0,col:'#000000',tr:0};const st=[];
    let tm=[1,0,0,1,0,0],tlm=tm,path=null,pts=0,curve=false,cur=[0,0];
    const pt=(x,y)=>{const p=apply(g.ctm,x,y);if(!path)path=[p[0],p[1],p[0],p[1]];else{path[0]=Math.min(path[0],p[0]);path[1]=Math.min(path[1],p[1]);path[2]=Math.max(path[2],p[0]);path[3]=Math.max(path[3],p[1]);}pts++;};
    const nl=(x,y)=>{tlm=mul([1,0,0,1,x,y],tlm);tm=tlm;};
    function show(items){
      const f=g.font;let changed=false;const out=[];
      for(const it of items){
        if(it.t==='f'){tm=mul([1,0,0,1,-it.v/1000*g.fs*g.tz,0],tm);out.push(it.v);continue;}
        if(it.t!=='s')continue;
        const b=it.v,step=f&&f.two?2:1;let keep=[];
        for(let k=0;k+step<=b.length;k+=step){
          const code=step===2?b[k]<<8|b[k+1]:b[k];
          const w0=f?(f.w.has(code)?f.w.get(code):f.dw)*(f.type3?f.scale:.001):.5;
          const sp=g.tc+(step===1&&code===32?g.tw:0),adv=(w0*g.fs+sp)*g.tz;
          const trm=mul([g.fs*g.tz,0,0,g.fs,0,g.ts],mul(tm,g.ctm)),o=[trm[4],trm[5]];
          const e=apply(mul(tm,g.ctm),adv,g.ts),ge=apply(mul(tm,g.ctm),w0*g.fs*g.tz,g.ts);
          const u=f?f.uni.get(code):null;if(f){f.used.add(code);if(f.uncertain)env.uncertain=true;}
          const gl={code,u:u==null?null:u,x:o[0],y:o[1],ex:e[0],ey:e[1],gx:ge[0],gy:ge[1],trm,font:f,fs:g.fs,tc:g.tc,tw:g.tw,col:g.col,tr:g.tr,i:env.n++};
          if(env.visit(gl)){
            changed=true;if(keep.length){out.push(Uint8Array.from(keep));keep=[];}
            out.push(g.fs?-(w0*1000+sp*1000/g.fs):0);
          }else for(let q=0;q<step;q++)keep.push(b[k+q]);
          tm=mul([1,0,0,1,adv,0],tm);
        }
        if(keep.length)out.push(Uint8Array.from(keep));
      }
      return changed?out:null;
    }
    const tj=out=>'['+out.map(v=>typeof v==='number'?fmt(v):'<'+Array.from(v,x=>x.toString(16).padStart(2,'0')).join('')+'>').join(' ')+'] TJ';
    for(const o of ops){
      const a=o.a,f=i=>a[i]&&a[i].t==='f'?a[i].v:0;let r;
      switch(o.op){
        case 'q':st.push(Object.assign({},g));depth++;break;
        case 'Q':if(st.length){g=st.pop();}depth--;break;
        case 'cm':g.ctm=mul([f(0),f(1),f(2),f(3),f(4),f(5)],g.ctm);break;
        case 'BT':tm=tlm=[1,0,0,1,0,0];break;
        case 'Tc':g.tc=f(0);break;case 'Tw':g.tw=f(0);break;case 'Tz':g.tz=f(0)/100;break;case 'TL':g.tl=f(0);break;case 'Ts':g.ts=f(0);break;case 'Tr':g.tr=f(0);break;
        case 'Tf':{const fd=res('Font'),n=a[0]&&a[0].v;g.font=fd&&n&&fd.has(N(n))?loadFont(ctx,fd.get(N(n)),env.fonts):null;g.fs=f(1);break;}
        case 'gs':{const gd=res('ExtGState'),d=gd&&a[0]&&gd.lookup(N(a[0].v));if(d instanceof PDFDict){const F=d.lookup(N('Font'));if(F instanceof PDFArray){g.font=loadFont(ctx,F.get(0),env.fonts);g.fs=num(F.lookup(1));}}break;}
        case 'Td':nl(f(0),f(1));break;case 'TD':g.tl=-f(1);nl(f(0),f(1));break;
        case 'Tm':tm=tlm=[f(0),f(1),f(2),f(3),f(4),f(5)];break;case 'T*':nl(0,-g.tl);break;
        case 'Tj':if((r=show(a)))edits.push([o,tj(r)]);break;
        case 'TJ':if((r=show(a[0]&&a[0].t==='a'?a[0].v:[])))edits.push([o,tj(r)]);break;
        case "'":nl(0,-g.tl);if((r=show(a)))edits.push([o,'T* '+tj(r)]);break;
        case '"':g.tw=f(0);g.tc=f(1);nl(0,-g.tl);if((r=show(a.slice(2))))edits.push([o,fmt(g.tw)+' Tw '+fmt(g.tc)+' Tc T* '+tj(r)]);break;
        case 'rg':case 'g':case 'k':case 'sc':case 'scn':{const c=colorOf(a);if(c)g.col=c;break;}
        case 'cs':g.col='#000000';break;
        case 'm':case 'l':cur=[f(0),f(1)];pt(f(0),f(1));break;
        case 'c':curve=true;pt(f(0),f(1));pt(f(2),f(3));pt(f(4),f(5));break;case 'v':case 'y':curve=true;pt(f(0),f(1));pt(f(2),f(3));break;
        case 're':pt(f(0),f(1));pt(f(0)+f(2),f(1));pt(f(0),f(1)+f(3));pt(f(0)+f(2),f(1)+f(3));break;
        case 'S':case 's':case 'f':case 'F':case 'f*':case 'B':case 'B*':case 'b':case 'b*':case 'n':
          if(path&&o.op!=='n'&&env.on)env.on('path',path,{pts,curve});path=null;pts=0;curve=false;break;
        case 'BI':{if(env.on)env.on('image',box(g.ctm,[0,0,1,1]),{inline:true});break;}
        case 'BDC':case 'DP':if(env.stripActual&&a[1]&&a[1].t==='d'&&a[1].v.some(kv=>/^(ActualText|Alt|E)$/.test(kv[0].v))){
          const id=a[1].v.find(kv=>kv[0].v==='MCID');edits.push([o,'/'+a[0].v+(id?' <</MCID '+id[1].v.v+'>> ':' <<>> ')+o.op]);}break;
        case 'Do':{
          const xd=res('XObject'),n=a[0]&&a[0].v;if(!xd||!n)break;const x=xd.lookup(N(n));if(!(x instanceof PDFStream))break;
          const sub=x.dict.lookup(N('Subtype')),sn=sub instanceof PDFName?sub.decodeText():'';
          if(sn==='Image'){if(env.on)env.on('image',box(g.ctm,[0,0,1,1]),{name:n});break;}
          if(sn!=='Form'||env.depth>8)break;
          const M=x.dict.lookup(N('Matrix')),mt=M instanceof PDFArray&&M.size()===6?[0,1,2,3,4,5].map(k=>num(M.lookup(k))):[1,0,0,1,0,0];
          const fr=x.dict.lookup(N('Resources')),own=fr instanceof PDFDict?fr:resources;
          env.depth++;let nr=own,copied=false;
          const sub2=walk(ctx,streamBytes(x),own,mul(mt,g.ctm),Object.assign(Object.create(env),{ownRes:()=>{if(!copied){nr=own.clone(ctx);copied=true;}return nr;}}));
          env.depth--;
          if(sub2){
            const d=x.dict.clone(ctx);['Filter','DecodeParms','Length'].forEach(k=>d.delete(N(k)));if(copied||!(fr instanceof PDFDict))d.set(N('Resources'),nr);
            const s=ctx.flateStream(sub2);d.entries().forEach(([k,v])=>s.dict.set(k,v));
            const nn='PCSX'+(env.shared.x++),R=env.ownRes();let xo=R.lookup(N('XObject'));xo=xo.clone(ctx);xo.set(N(nn),ctx.register(s));R.set(N('XObject'),xo);
            edits.push([o,'/'+nn+' Do']);swapped.add(n);env.shared.old.push(xd.get(N(n)));o.swap=true;
          }
          break;}
      }
    }
    env.shared.unbalanced=Math.max(0,depth);
    /* a rewritten form must not stay reachable under its old name */
    if(swapped.size){const still=new Set(ops.filter(o=>o.op==='Do'&&!o.swap&&o.a[0]).map(o=>o.a[0].v)),xo=env.ownRes().lookup(N('XObject'));swapped.forEach(n=>{if(!still.has(n))xo.delete(N(n));});}
    if(!edits.length)return null;
    const parts=[];let p=0;
    edits.forEach(([o,s])=>{parts.push(bytes.subarray(p,o.s),toBytes(' '+s+' '));p=o.e;});parts.push(bytes.subarray(p));
    const out=new Uint8Array(parts.reduce((n,b)=>n+b.length,0));let q=0;parts.forEach(b=>{out.set(b,q);q+=b.length;});return out;
  }
  function box(m,r){const c=[apply(m,r[0],r[1]),apply(m,r[2],r[1]),apply(m,r[0],r[3]),apply(m,r[2],r[3])];return [Math.min(...c.map(p=>p[0])),Math.min(...c.map(p=>p[1])),Math.max(...c.map(p=>p[0])),Math.max(...c.map(p=>p[1]))];}
  function glyphBox(g){
    const f=g.font,m=g.trm,up=[m[2],m[3]],a=f&&!f.type3?f.asc:.9,d=f&&!f.type3?f.desc:-.22;
    const xs=[g.x+up[0]*d,g.x+up[0]*a,g.gx+up[0]*d,g.gx+up[0]*a],ys=[g.y+up[1]*d,g.y+up[1]*a,g.gy+up[1]*d,g.gy+up[1]*a];
    return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)];
  }
  function resourcesOf(page){const r=page.node.Resources();return r instanceof PDFDict?r:null;}
  function run(page,visit,opt){
    const ctx=page.node.context,res=resourcesOf(page);let nr=res,copied=false;const shared={x:page.__pcsx||1,unbalanced:0,old:[]};
    const env=Object.assign({visit,fonts:page.doc.__pcsFonts||(page.doc.__pcsFonts=new Map()),n:0,depth:0,uncertain:false,shared,ownRes:()=>{if(!copied){nr=res.clone(ctx);copied=true;}return nr;}},opt||{});
    const bytes=pageContentBytes(page.node),out=walk(ctx,bytes,res,[1,0,0,1,0,0],env);
    page.__pcsx=shared.x;
    if(copied)page.node.set(N('Resources'),nr);
    if(out)page.node.set(N('Contents'),ctx.register(ctx.flateStream(out)));
    return {changed:!!out,uncertain:env.uncertain,unbalanced:shared.unbalanced,old:shared.old};
  }

  /* Groups glyphs into visual lines the user can click and edit. */
  function lines(page,all){
    const gl=[];run(page,g=>{gl.push(g);return false;});
    const out=[];let L=null;
    const size=g=>Math.hypot(g.trm[2],g.trm[3]);
    for(const g of gl){
      const s=size(g);const hid=g.tr===3||g.tr===7;if(!(s>.5)||(hid&&!all))continue;
      const ang=Math.atan2(g.trm[1],g.trm[0]),c=Math.cos(ang),n=Math.sin(ang);
      const along=g.x*c+g.y*n,off=-g.x*n+g.y*c,end=g.gx*c+g.gy*n;
      if(L&&L.hid===hid&&Math.abs(L.ang-ang)<.02&&Math.abs(L.off-off)<s*.18&&Math.abs(L.size-s)<Math.max(.6,s*.35)&&along-L.end<s*1.1&&along-L.end>-s*.5){
        const u=g.u==null?'\ufffd':g.u;
        if(along-L.end>s*.17&&!/\s$/.test(L.text)&&!/^\s/.test(u)){L.text+=' ';L.cx.push([L.end,along]);}
        L.text+=u;for(let k=0;k<u.length;k++)L.cx.push([along+(end-along)*k/u.length,along+(end-along)*(k+1)/u.length]);L.g.push(g);L.end=Math.max(L.end,end);
      }else{
        if((g.u||'').trim()===''&&g.u!=null)continue;
        const u0=g.u==null?'\ufffd':g.u;L={text:u0,cx:Array.from(u0,()=>[along,end]),hid,g:[g],ang,off,size:s,start:along,end};out.push(L);
      }
    }
    return out.filter(l=>l.text.trim()).map((l,i)=>{
      while(l.g.length>1&&/^\s*$/.test(l.g[l.g.length-1].u||'x'))l.g.pop();
      const b=l.g.map(glyphBox).reduce((a,x)=>[Math.min(a[0],x[0]),Math.min(a[1],x[1]),Math.max(a[2],x[2]),Math.max(a[3],x[3])]);
      const f0=l.g[0],cnt=new Map();l.g.forEach(g=>cnt.set(g.font,(cnt.get(g.font)||0)+1));
      const font=[...cnt.entries()].sort((a,z)=>z[1]-a[1])[0][0],ref=l.g.find(g=>g.font===font);
      return {i,text:l.text.replace(/\s+$/,''),r:b,x:f0.x,y:f0.y,angle:l.ang,size:l.size,w:l.end-l.start,hidden:l.hid,cx:l.cx.map(c=>[+(c[0]-l.start).toFixed(2),+(c[1]-l.start).toFixed(2)]),color:ref.col,font:font?font.name:'',family:font?font.family:'sans',bold:!!(font&&font.bold),italic:!!(font&&font.italic),from:l.g[0].i,to:l.g[l.g.length-1].i,ids:l.g.map(g=>g.i),mixed:cnt.size>1,_f:font,_g:ref};
    });
  }
  /* Encodes text with the document's own font when every character is known to exist in it. */
  function encodeWith(f,text){
    if(!f||f.noReuse||f.uncertain)return null;
    const rev=new Map(),safe=c=>!f.subset&&f.embedded?f.w.has(c)||f.two:(f.subset?(f.hasTU?true:f.used.has(c)):true);
    f.uni.forEach((u,c)=>{if(u&&!rev.has(u)&&safe(c)&&(f.used.has(c)||f.hasTU||!f.subset))rev.set(u,c);});
    f.used.forEach(c=>{const u=f.uni.get(c);if(u)rev.set(u,c);});
    const codes=[];for(const ch of text.normalize('NFC')){let c=rev.get(ch);if(c==null&&ch==='\u00a0')c=rev.get(' ');if(c==null||(!f.two&&!f.w.has(c)&&!f.dw))return null;codes.push(c);}
    const by=[];let w=0;codes.forEach(c=>{if(f.two)by.push(c>>8,c&255);else by.push(c);w+=(f.w.has(c)?f.w.get(c):f.dw)*.001;});
    return {hex:by.map(x=>x.toString(16).padStart(2,'0')).join(''),width:w,n:codes.length};
  }
  return {parseOps,run,lines,glyphBox,encodeWith,hit,mul,apply,fmt,latin,toBytes,streamBytes,pageContentBytes,loadFont,styleOf};
});
