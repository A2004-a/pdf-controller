/* Protect: Password Strength Meter & Generator */
/* Protect: password strength + generator (step 4) */
(function(){
  const COMMON = ['password','passw0rd','123456','12345678','123456789','qwerty','abc123','letmein','welcome','admin','iloveyou','monkey','dragon','111111','000000','secret','changeme','pdf','test','login'];
  function strength(pw){
    pw = String(pw||'');
    if(!pw) return {bits:0, level:0, label:'', tip:''};
    let pool = 0;
    if(/[a-z]/.test(pw)) pool += 26;
    if(/[A-Z]/.test(pw)) pool += 26;
    if(/[0-9]/.test(pw)) pool += 10;
    if(/[^A-Za-z0-9]/.test(pw)) pool += 32;
    const chars = Array.from(pw);
    let bits = chars.length * Math.log2(Math.max(pool, 2));
    const uniq = new Set(chars.map(c=>c.toLowerCase())).size;
    if(uniq < chars.length/2) bits *= 0.6;                       /* lots of repeats */
    if(/(.)\1{2,}/.test(pw)) bits -= 8;                          /* aaa */
    if(/(?:0123|1234|2345|3456|4567|5678|6789|abcd|bcde|cdef|qwer|wert|asdf|zxcv)/i.test(pw)) bits -= 10;   /* runs */
    const low = pw.toLowerCase();
    if(COMMON.some(w => low === w || (w.length >= 5 && low.includes(w)))) bits = Math.min(bits, 18);
    /* a short word dressed up with digits/symbols (Tr0ub4dor&3) is far weaker than the character count suggests */
    const core = pw.replace(/[0-9!@#$%^&*_.\-]+$/, '').replace(/0/g,'o').replace(/4|@/g,'a').replace(/3/g,'e').replace(/1|!/g,'l').replace(/5|\$/g,'s');
    if(/^[A-Za-z]+$/.test(core) && core.length <= 10) bits = Math.min(bits, 34);
    bits = Math.max(0, Math.round(bits));
    const level = bits < 30 ? 1 : bits < 45 ? 2 : bits < 60 ? 3 : 4;
    const label = ['','Weak','Fair','Good','Strong'][level];
    let tip = '';
    if(level < 4){
      if(chars.length < 12) tip = 'Longer is stronger: aim for 12 or more characters.';
      else if(pool < 62) tip = 'Mix in capitals, numbers or symbols.';
      else tip = 'Avoid repeats and common words.';
    }
    return {bits, level, label, tip};
  }
  /* 16 random characters in 4 groups, no look-alike letters (0 O 1 l I) so it is easy to read and type on a phone */
  function generate(){
    const A = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const lim = 256 - (256 % A.length), out = [];
    while(out.length < 16){
      const r = crypto.getRandomValues(new Uint8Array(32));
      for(const v of r){ if(v < lim && out.length < 16) out.push(A[v % A.length]); }
    }
    const s = out.join('');
    return [s.slice(0,4), s.slice(4,8), s.slice(8,12), s.slice(12,16)].join('-');
  }
  window.protectPwStrength = strength; window.protectPwGenerate = generate;
  const $ = id => document.getElementById(id);
  const a = $('protect-pw'), b = $('protect-pw2'), gen = $('protect-pw-gen'), cp = $('protect-pw-copy'), eye = $('protect-pw-eye'), bar = $('protect-pw-meter'), lab = $('protect-pw-strength');
  if(!a || !bar) return;
  function paint(){
    const r = strength(a.value);
    bar.dataset.level = String(r.level);
    lab.textContent = r.level ? (r.label + (r.tip ? ' · ' + r.tip : '')) : '';
  }
  a.addEventListener('input', paint); paint();
  function reveal(){ if(a.type === 'password') eye.click(); }
  gen.addEventListener('click', ()=>{
    const p = generate(); a.value = p; b.value = p; reveal();
    a.dispatchEvent(new Event('input')); b.dispatchEvent(new Event('input'));
    cp.hidden = false;
  });
  let cpTimer = 0; const cpLabel = cp.textContent;
  cp.addEventListener('click', async ()=>{
    const v = a.value; if(!v) return;
    let ok = false;
    try{ await navigator.clipboard.writeText(v); ok = true; }catch(e){
      const wasPw = a.type === 'password';
      try{ if(wasPw) a.type = 'text'; a.select(); ok = document.execCommand('copy'); }catch(e2){}
      finally{ if(wasPw) a.type = 'password'; }
    }
    clearTimeout(cpTimer); cp.textContent = ok ? '✓ Copied' : 'Copy failed, select it by hand';
    cpTimer = setTimeout(()=>{ cp.textContent = cpLabel; }, 1800);
  });
  a.addEventListener('input', ()=>{ cp.hidden = !a.value; });
  cp.hidden = true;
})();
