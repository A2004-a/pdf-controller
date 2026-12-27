/* Tools Category Grouping (Step 74 — runs before app-core & app-shell) */
(function(){
  var nav = document.getElementById('tabs');
  if(!nav) return;
  var G = [
    ['convert','🔄','Convert','Turn files into PDF and back'],
    ['organize','🗂️','Organize','Merge, split and reorder pages'],
    ['optimize','⚡','Optimize','Shrink, repair and read scans'],
    ['edit','✏️','Edit','Change content, marks and forms'],
    ['security','🔐','Security & Sign','Protect, sign and redact'],
    ['workflows','⚙️','Workflows','Automate and save your own tools'],
    ['review','🔎','Review & Compare','Check, measure and compare'],
    ['intel','✨','PDF Intelligence','AI summaries, search and translation']
  ];
  var btns = [].slice.call(nav.querySelectorAll('button')), used = {}, frag = document.createDocumentFragment();
  function el(t, c, x){
    var e = document.createElement(t);
    if(c) e.className = c;
    if(x != null) e.textContent = x;
    return e;
  }
  btns.forEach(function(b){
    var m = /^(\S+)\s+([\s\S]*)$/.exec(b.textContent.trim());
    if(!m || b.querySelector('.ti')) return;
    b.textContent = '';
    var a = el('span', 'ti', m[1]);
    a.setAttribute('aria-hidden', 'true');
    b.appendChild(a);
    b.appendChild(document.createTextNode(' '));
    b.appendChild(el('span', 'tl', m[2]));
  });
  function section(key, icon, title, sub, list){
    var sec = el('section', 'tg');
    sec.dataset.group = key;
    sec.setAttribute('role', 'presentation');
    var h = el('div', 'tg-h');
    var hi = el('span', 'tg-hi', icon);
    hi.setAttribute('aria-hidden', 'true');
    h.appendChild(hi);
    var t = el('div', 'tg-ht');
    t.appendChild(el('b', '', title));
    t.appendChild(el('small', '', sub));
    h.appendChild(t);
    h.appendChild(el('span', 'tg-n', String(list.length)));
    sec.appendChild(h);
    var g = el('div', 'tg-grid');
    list.forEach(function(b){ g.appendChild(b); used[b.id] = 1; });
    sec.appendChild(g);
    frag.appendChild(sec);
  }
  G.forEach(function(g){
    var l = btns.filter(function(b){ return b.dataset.category === g[0]; });
    if(l.length) section(g[0], g[1], g[2], g[3], l);
  });
  var rest = btns.filter(function(b){ return !used[b.id]; });
  if(rest.length) section('more', '🧰', 'More tools', 'Everything else', rest);
  nav.textContent = '';
  nav.appendChild(frag);
})();
