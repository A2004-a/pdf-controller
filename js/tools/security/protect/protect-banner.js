/* Protect: Banner Options & Live Preview */
/* Protect: banner options + live preview (step 5) */
(function(){
  const $ = id => document.getElementById(id);
  const sel = $('protect-banner'); if(!sel) return;
  const top = $('protect-custom-text'), bot = $('protect-custom-bottom'), col = $('protect-banner-color'), pg = $('protect-banner-pages');
  const pTop = document.querySelector('#protect-prev .pt-prev-top'), pBot = document.querySelector('#protect-prev .pt-prev-bot'), msg = $('protect-banner-msg');
  const HEX = { red:['#c72a2a','#fff'], dark:['#1f2638','#ebebeb'], amber:['#f59e0a','#1a1a1a'], blue:['#1f4d9e','#fff'], green:['#1c8049','#fff'] };
  const BAD = /[^\x20-\x7E\u00A0-\u00FF\u2013\u2014\u2018\u2019\u201C\u201D\u2022\u2026\u20AC]/;
  function texts(){
    const c = sel.value;
    if(c === 'custom'){ const t = top.value.trim(), b = bot.value.trim(); return [t || (b ? '' : 'PRIVILEGED & CONFIDENTIAL'), b]; }
    if(c === 'none') return ['',''];
    return [c === 'internal' ? '' : 'CONFIDENTIAL \u2014 RESTRICTED DISTRIBUTION', c === 'confidential' ? '' : 'INTERNAL USE ONLY \u2014 NOT FOR REDISTRIBUTION'];
  }
  function paint(){
    const c = sel.value, t = texts();
    $('protect-custom-row').style.display = c === 'custom' ? 'flex' : 'none';
    $('protect-custom-bottom-row').style.display = c === 'custom' ? 'flex' : 'none';
    $('protect-banner-opts').hidden = c === 'none';
    const auto = col.value === 'auto';
    const ct = HEX[auto ? 'red' : col.value], cb = HEX[auto ? 'dark' : col.value];
    pTop.textContent = t[0]; pBot.textContent = t[1];
    pTop.style.background = t[0] ? ct[0] : 'transparent'; pTop.style.color = ct[1];
    pBot.style.background = t[1] ? cb[0] : 'transparent'; pBot.style.color = cb[1];
    const bad = (c === 'custom') && (BAD.test(top.value) || BAD.test(bot.value));
    msg.textContent = bad ? 'The built-in PDF font cannot draw some of these characters (for example Hindi, Bengali or emoji). Use English letters, numbers and common punctuation.' : (pg.value === 'first' && c !== 'none' ? 'The banner will appear on page 1 only.' : '');
    msg.className = 'status' + (bad ? ' err' : '');
  }
  [sel, top, bot, col, pg].forEach(e => { e.addEventListener('change', paint); e.addEventListener('input', paint); });
  paint();
})();
