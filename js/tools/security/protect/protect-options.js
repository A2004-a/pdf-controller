/* Protect: Finer Permissions, Presets & AES Hint */
/* Protect step 2: finer permissions, one-tap presets, accessibility warning */
(function(){
  const $ = id => document.getElementById(id);
  const K = ['print','printHi','copy','edit','assemble','annotate','forms','access'];
  const box = $('protect-perm-box'); if(!box) return;
  const PRESETS = {
    all:       { print:1, printHi:1, copy:1, edit:1, assemble:1, annotate:1, forms:1, access:1 },
    viewprint: { print:1, printHi:1, copy:0, edit:0, assemble:0, annotate:0, forms:0, access:1 },
    comment:   { print:1, printHi:1, copy:0, edit:0, assemble:0, annotate:1, forms:1, access:1 },
    readonly:  { print:0, printHi:0, copy:0, edit:0, assemble:0, annotate:0, forms:0, access:1 }
  };
  const tick = k => $('protect-perm-' + k);
  function refresh(){
    const hi = tick('printHi'), off = !tick('print').checked;
    hi.disabled = off; hi.closest('label').classList.toggle('dis', off);
    const w = $('protect-perm-warn');
    if(w){
      const bad = !tick('access').checked;
      w.textContent = bad ? 'Heads up: blocking screen readers can make this PDF unusable for blind or low-vision readers, and some rules (for example public-sector accessibility laws) require it to stay on.' : '';
      w.className = 'status' + (bad ? ' err' : '');
    }
  }
  box.addEventListener('change', refresh);
  box.addEventListener('click', e => {
    const b = e.target.closest && e.target.closest('[data-preset]'); if(!b) return;
    const set = PRESETS[b.dataset.preset]; if(!set) return;
    K.forEach(k => { tick(k).checked = !!set[k]; });
    refresh();
    tick('print').dispatchEvent(new Event('change', { bubbles:true }));
    const pr = $('protect-perm-msg');
    if(pr) pr.textContent = b.textContent.replace(/^\S+\s*/, '') + ' preset applied. You can still tick or untick any box below.';
  });
  refresh();
})();

/* Protect step 3: AES-256 / AES-128 hint */
(function(){
  const sel = document.getElementById('protect-enc-mode'), hint = document.getElementById('protect-enc-hint');
  if(!sel || !hint) return;
  const T = {
    aes256: 'Works in every reader from about 2009 on: Acrobat 9+, Chrome, Edge, Firefox, Safari, Preview and phone readers.',
    aes128: 'Also opens in very old readers (Acrobat 7 and up, from 2005). Passwords: up to 32 Western characters. Slightly weaker than AES-256, so use it only if someone really needs the old reader.'
  };
  sel.addEventListener('change', () => { hint.textContent = T[sel.value] || T.aes256; });
})();
