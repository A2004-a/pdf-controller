/* Shared UX Helpers: Label Stacking, Drop Zone Shrink & Disabled Button Hint (Step 64) */
/* Step 64: stack "label + box" pairs on phones, shrink the file area once a file is in, and say why a button is off */
window.addEventListener('load',function(){
  [].forEach.call(document.querySelectorAll('.panel .row>label[for]'),function(l){
    var c=l.nextElementSibling;
    if(c&&c.id===l.htmlFor&&!l.querySelector('input,select')&&(c.tagName==='SELECT'||(c.tagName==='INPUT'&&c.type==='text'))){l.classList.add('ux-lbl');c.classList.add('ux-ctl');if(l.parentNode.classList.contains('row')&&getComputedStyle(l.parentNode).display==='flex'){var w=document.createElement('span');w.className='ux-pair';l.parentNode.insertBefore(w,l);w.appendChild(l);w.appendChild(c);}}
  });
  [].forEach.call(document.querySelectorAll('.panel'),function(p){
    if(p.id==='pdf2office')return;
    var main=p.querySelectorAll('button.go[id$="-go"]'),go=main.length?main[main.length-1]:p.querySelector('button.go'),drop=p.querySelector('.drop');if(!go||!drop)return;
    var why=document.createElement('div');why.className='ux-why';why.textContent='Add a file first to turn on this button.';
    go.insertAdjacentElement('afterend',why);
    function sync(){why.hidden=!go.disabled||go.classList.contains('busy')||!!p.querySelector('.drop.ux-has');}
    new MutationObserver(sync).observe(go,{attributes:true,attributeFilter:['disabled','class']});
    p.addEventListener('ux-file',sync);sync();
  });
});
