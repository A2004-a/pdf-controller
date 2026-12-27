/* The PDF Controller logo: a letter P folded from a page. Every icon, the splash and the sidebar are drawn from here.
   Grid 1024; the tile covers 100..924. scripts/generate-icons.js turns it into the files in build/assets. */
(function(root){
  var P='M348 236h224l152 152v64a176 176 0 0 1-176 176H468v136a24 24 0 0 1-24 24h-96a24 24 0 0 1-24-24V260a24 24 0 0 1 24-24zM468 372v124h72a62 62 0 0 0 0-124z',
      FOLD='M572 236l152 152H608a36 36 0 0 1-36-36z',TOP='#12877d',BOTTOM='#0a655f',LIGHT='#9fd8d1';
  var L={P:P,FOLD:FOLD,TOP:TOP,BOTTOM:BOTTOM,LIGHT:LIGHT,
    /* for svg(viewBox 0 0 24 24) */
    mark:'<g transform="scale(.029126) translate(-100 -100)" stroke="none"><rect x="100" y="100" width="824" height="824" rx="186" fill="#0d756c"/><path fill-rule="evenodd" fill="#fff" d="'+P+'"/><path fill="'+LIGHT+'" d="'+FOLD+'"/></g>',
    svg:function(){return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="100 100 824 824" role="img" aria-label="PDF Controller"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="'+TOP+'"/><stop offset="1" stop-color="'+BOTTOM+'"/></linearGradient></defs><rect x="100" y="100" width="824" height="824" rx="186" fill="url(#g)"/><path fill="#fff" fill-rule="evenodd" d="'+P+'"/><path fill="'+LIGHT+'" d="'+FOLD+'"/></svg>\n';},
    /* margin: empty edge as a part of the size; full: square to the edges, for maskable icons */
    draw:function(size,margin,full){
      var c=document.createElement('canvas');c.width=c.height=size;var x=c.getContext('2d'),m=full?0:(margin||0)*size,k=(size-2*m)/824;
      x.translate(m,m);x.scale(k,k);x.translate(-100,-100);
      var g=x.createLinearGradient(0,100,0,924);g.addColorStop(0,TOP);g.addColorStop(1,BOTTOM);x.fillStyle=g;
      if(full)x.fillRect(100,100,824,824);else{x.beginPath();x.roundRect(100,100,824,824,186);x.fill();}
      var z=full?.86:size<=48?1.14:1;x.translate(512,512);x.scale(z,z);x.translate(-512,-512);   /* a little larger where pixels are few */
      x.fillStyle='#fff';x.fill(new Path2D(P),'evenodd');x.fillStyle=LIGHT;x.fill(new Path2D(FOLD));return c;
    }};
  if(typeof module!=='undefined'&&module.exports)module.exports=L;else root.AppLogo=L;
})(typeof window!=='undefined'?window:this);
