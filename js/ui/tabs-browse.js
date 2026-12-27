/* Browse Tools Toggle Bar (Step 74 — folds the card grid once a tool is open) */
(function(){
  var nav = document.getElementById('tabs');
  if(!nav) return;
  var bar = document.createElement('div');
  bar.id = 'tabs-toggle';
  var b = document.createElement('button');
  b.type = 'button';
  b.setAttribute('aria-controls', 'tabs');
  var ic = document.createElement('span');
  ic.className = 'tt-ic';
  ic.setAttribute('aria-hidden', 'true');
  ic.textContent = '🧰';
  var txt = document.createElement('span');
  txt.className = 'tt-txt';
  var sm = document.createElement('small');
  sm.textContent = 'Current tool';
  var nm = document.createElement('b');
  nm.id = 'tt-name';
  txt.appendChild(sm);
  txt.appendChild(nm);
  var chev = document.createElement('span');
  chev.className = 'tt-chev';
  b.appendChild(ic);
  b.appendChild(txt);
  b.appendChild(chev);
  bar.appendChild(b);
  nav.parentNode.insertBefore(bar, nav);
  function setOpen(open){
    nav.classList.toggle('tg-collapsed', !open);
    b.setAttribute('aria-expanded', open ? 'true' : 'false');
    chev.textContent = open ? 'Hide tools ▴' : 'Browse tools ▾';
  }
  function refresh(){
    var a = nav.querySelector('[aria-selected="true"]');
    if(!a) return;
    var tic = a.querySelector('.ti'), tl = a.querySelector('.tl');
    ic.textContent = tic ? tic.textContent : '🧰';
    nm.textContent = tl ? tl.textContent : a.textContent.trim();
  }
  b.addEventListener('click', function(){ setOpen(nav.classList.contains('tg-collapsed')); });
  nav.addEventListener('click', function(e){
    if(!e.target.closest('button')) return;
    setOpen(false);
    setTimeout(function(){ try{ bar.scrollIntoView({ behavior: 'smooth', block: 'start' }); }catch(x){} }, 30);
  });
  new MutationObserver(refresh).observe(nav, { attributes: true, subtree: true, attributeFilter: ['aria-selected'] });
  var cb = document.querySelector('.cat-bar');
  if(cb) cb.addEventListener('click', function(e){
    if(!e.target.closest('.cat-pill')) return;
    nav.querySelectorAll('.tg').forEach(function(g){ g.hidden = !g.querySelector('button:not(.hidden-by-cat)'); });
    setOpen(true);
  });
  nav.querySelectorAll('.tg').forEach(function(g){
    var n = g.querySelectorAll('button').length;
    g.querySelector('.tg-n').textContent = String(n);
    g.hidden = !n;
  });
  refresh();
  setOpen(!location.hash);
})();
