/* Idle Accessible Name Auto-Labeler (Step 51/89) */
/* Step 51: give every form control a spoken name (screen readers, voice control) */
(function(){
  function txt(e){return (e&&e.textContent||'').replace(/\s+/g,' ').trim();}
  function nameOf(e){
    if(e.getAttribute('aria-label')||e.getAttribute('aria-labelledby')||e.getAttribute('title'))return '';
    if(e.labels&&e.labels.length)return '';
    if(e.tagName==='BUTTON'&&txt(e))return '';
    var n='';
    if(e.type==='file'){
      var d=e.closest('.drop'),pn=e.closest('.panel'),h=pn&&pn.querySelector('h2');
      n=(h?txt(h)+': ':'')+'choose file'+(e.multiple?'s':'');
    }else{
      n=e.getAttribute('placeholder')||'';
      if(!n){var p=e.previousElementSibling;if(p&&/^(LABEL|SPAN|B|SMALL)$/.test(p.tagName))n=txt(p);}
      if(!n&&e.id)n=e.id.replace(/[-_]+/g,' ');
    }
    return n.slice(0,80);
  }
  /* Step 89: this used to rescan EVERY control on the page 400 ms after any change anywhere (about 100 ms each time, 400 ms+ on a phone),
     so it kept stalling the page while files, thumbnails and status lines were being drawn. Now each control is named once,
     only newly added parts are looked at, and the work waits for an idle moment. */
  var seen=new WeakSet(),queue=[],t=0,SEL='input:not([type=hidden]),select,textarea,button';
  function name1(e){if(seen.has(e))return;seen.add(e);var n=nameOf(e);if(n)e.setAttribute('aria-label',n);}
  function scan(root){
    if(root.nodeType!==1)return;
    if(root.matches&&root.matches(SEL))name1(root);
    if(root.tagName==='IMG'&&!root.hasAttribute('alt'))root.setAttribute('alt','');
    if(!root.querySelectorAll)return;
    var list=root.querySelectorAll(SEL+',img:not([alt])');
    for(var i=0;i<list.length;i++){var e=list[i];if(e.tagName==='IMG')e.setAttribute('alt','');else name1(e);}
  }
  function flush(deadline){
    t=0;var n=0;
    while(queue.length){
      scan(queue.shift());
      if(++n%20===0&&deadline&&deadline.timeRemaining&&deadline.timeRemaining()<2)break;
    }
    if(queue.length)schedule();
  }
  function schedule(){if(t)return;t=window.requestIdleCallback?requestIdleCallback(flush,{timeout:1500}):setTimeout(flush,300);}
  queue.push(document.body);schedule();
  try{new MutationObserver(function(recs){
    for(var i=0;i<recs.length;i++){var a=recs[i].addedNodes;for(var j=0;j<a.length;j++)if(a[j].nodeType===1)queue.push(a[j]);}
    if(queue.length)schedule();
  }).observe(document.body,{childList:true,subtree:true});}catch(e){}
})();
