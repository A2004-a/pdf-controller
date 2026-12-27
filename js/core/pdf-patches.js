/* PDF Library Patches & On-Demand Loaders (mammoth, SheetJS) */
/* Step 36: pdf-lib makes a NEW font resource name on every text draw (a known pdf-lib TODO), so a long Word/Text document ends up with thousands of duplicate font entries and a bloated file. Reuse one name per page and font instead. */
(function(){function fix(){var L=window.PDFLib;if(!L||!L.PDFPage||L.PDFPage.prototype.__fkFix)return;
var P=L.PDFPage.prototype,orig=P.setFont;
P.setFont=function(font){
  var m=this.__fkMap||(this.__fkMap=new Map()),k=m.get(font);
  if(k){try{var fd=this.node.normalizedEntries().Font;if(fd&&fd.has(k)){this.font=font;this.fontKey=k;return;}}catch(e){}}
  orig.call(this,font);m.set(font,this.fontKey);
};
P.__fkFix=true;}
fix();document.addEventListener('DOMContentLoaded',fix);window.addEventListener('load',fix);})();

/* Step 3: Office colour modifiers (lumMod, lumOff, satMod, hueOff, tint, shade) the way PowerPoint and Word apply them: lightness / saturation / hue, not raw RGB */
window.__oxMods=function(r,g,b,ms){
  function hsl(r,g,b){r/=255;g/=255;b/=255;var M=Math.max(r,g,b),m=Math.min(r,g,b),l=(M+m)/2,h=0,s=0,d=M-m;if(d){s=l>0.5?d/(2-M-m):d/(M+m);h=M===r?(g-b)/d+(g<b?6:0):M===g?(b-r)/d+2:(r-g)/d+4;h*=60;}return[h,s,l];}
  function rgb(h,s,l){h=((h%360)+360)%360/360;if(!s)return[l*255,l*255,l*255];var q=l<0.5?l*(1+s):l+s-l*s,p=2*l-q;function f(t){t=(t%1+1)%1;return t<1/6?p+(q-p)*6*t:t<0.5?q:t<2/3?p+(q-p)*(2/3-t)*6:p;}return[f(h+1/3)*255,f(h)*255,f(h-1/3)*255];}
  var cl=function(x){return Math.max(0,Math.min(1,x));};
  ms.forEach(function(m){var n=m[0],v=m[1];if(!isFinite(v))return;
    if(n==='lumMod'||n==='lumOff'||n==='lum'||n==='satMod'||n==='satOff'||n==='sat'||n==='hueOff'||n==='hueMod'||n==='hue'){
      var a=hsl(r,g,b),h=a[0],s=a[1],l=a[2];
      if(n==='lumMod')l=cl(l*v);else if(n==='lumOff')l=cl(l+v);else if(n==='lum')l=cl(v);
      else if(n==='satMod')s=cl(s*v);else if(n==='satOff')s=cl(s+v);else if(n==='sat')s=cl(v);
      else if(n==='hueOff')h+=v*100000/60000;else if(n==='hueMod')h*=v;else h=v*100000/60000;
      var o=rgb(h,s,l);r=o[0];g=o[1];b=o[2];}
    else if(n==='tint'){r+=(255-r)*(1-v);g+=(255-g)*(1-v);b+=(255-b)*(1-v);}
    else if(n==='shade'){r*=v;g*=v;b*=v;}
  });return[r,g,b];};

/* Step 91: the Word reader (mammoth, 640 KB) and Excel reader (SheetJS, 880 KB) used to be downloaded BEFORE the page could show anything, although only two tools use them.
   They now load the first time one of those tools is opened (and start loading as soon as its tab is tapped), with the same backup source as before. */
(function(){
  var SRC={mammoth:['https://cdn.jsdelivr.net/npm/mammoth@1.8.0/mammoth.browser.min.js','https://unpkg.com/mammoth@1.8.0/mammoth.browser.min.js'],
           XLSX:['https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js','https://unpkg.com/xlsx@0.18.5/dist/xlsx.full.min.js']},P={};
  window.__lazyLib=function(name){
    if(window[name])return Promise.resolve(window[name]);
    if(P[name])return P[name];
    var list=SRC[name];if(!list)return Promise.reject(new Error('Unknown library '+name));
    P[name]=new Promise(function(res,rej){var i=0;(function next(){
      if(window[name])return res(window[name]);
      if(i>=list.length){P[name]=null;return rej(new Error('Could not load the '+(name==='XLSX'?'Excel':'Word')+' reader. Check your internet connection and try again.'));}
      var t=document.createElement('script');t.src=list[i++];t.async=true;
      t.onload=function(){window[name]?res(window[name]):next();};
      t.onerror=function(){t.remove();next();};
      document.head.appendChild(t);})();});
    return P[name];
  };
  /* warm up while the person is still choosing the file */
  document.addEventListener('click',function(e){var b=e.target.closest&&e.target.closest('[data-panel]');if(!b)return;
    var id=b.getAttribute('data-panel');if(id==='word2pdf')window.__lazyLib('mammoth').catch(function(){});else if(id==='xls2pdf')window.__lazyLib('XLSX').catch(function(){});},true);
})();

/* Step 66: blank pages with missing Contents stream fail embedPages in pdf-lib — fixed load order! */
(function(){
  function patchEmbed(){
    var L = window.PDFLib;
    if(!L || !L.PDFDocument || L.PDFDocument.prototype.__emptyContentsFix) return;
    var orig = L.PDFDocument.prototype.embedPages;
    L.PDFDocument.prototype.embedPages = function(pages){
      (pages || []).forEach(function(pg){
        if(pg && pg.node && !pg.node.Contents()){
          var ctx = pg.node.context;
          pg.node.set(L.PDFName.of("Contents"), ctx.register(ctx.stream("")));
        }
      });
      return orig.apply(this, arguments);
    };
    L.PDFDocument.prototype.__emptyContentsFix = true;
  }
  patchEmbed();
  document.addEventListener("DOMContentLoaded", patchEmbed);
  window.addEventListener("load", patchEmbed);
})();
