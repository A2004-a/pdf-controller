/* Injected ONLY into the Capacitor Android bundle (never root index.html).
 * Converts blob:/data: <a download> clicks into native Android file saves + Share sheet. */
(function () {
  'use strict';
  if (!window.Capacitor || !window.Capacitor.isNativePlatform || !window.Capacitor.isNativePlatform()) return;

  const blobMap = new Map();
  const origCreate = URL.createObjectURL.bind(URL);
  URL.createObjectURL = function (obj) {
    const url = origCreate(obj);
    if (obj instanceof Blob) {
      blobMap.set(url, obj);
      if (blobMap.size > 30) blobMap.delete(blobMap.keys().next().value);
    }
    return url;
  };

  function blobToBase64(blob) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => {
        const s = String(r.result || '');
        const comma = s.indexOf(',');
        resolve(comma >= 0 ? s.slice(comma + 1) : s);
      };
      r.onerror = () => reject(r.error || new Error('Could not read file data.'));
      r.readAsDataURL(blob);
    });
  }

  function safeName(name) {
    return String(name || 'output.pdf').replace(/[<>:"/\\|?*\u0000-\u001f]/g, '_').trim() || 'output.pdf';
  }

  async function saveNative(name, blob) {
    const plugins = window.Capacitor && window.Capacitor.Plugins;
    if (!plugins || !plugins.Filesystem) throw new Error('Filesystem plugin unavailable');
    const b64 = await blobToBase64(blob);
    const fname = safeName(name);
    const res = await plugins.Filesystem.writeFile({
      path: fname,
      data: b64,
      directory: 'CACHE',
      recursive: true
    });
    if (plugins.Share) {
      await plugins.Share.share({
        title: fname,
        url: res.uri,
        dialogTitle: 'Save or share ' + fname
      });
    }
  }

  const origClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.hasAttribute('download')) {
      const href = this.getAttribute('href') || this.href || '';
      const name = this.getAttribute('download') || 'output.pdf';
      let blobPromise = null;
      if (href.startsWith('blob:') && blobMap.has(href)) {
        blobPromise = Promise.resolve(blobMap.get(href));
      } else if (href.startsWith('blob:') || href.startsWith('data:')) {
        blobPromise = fetch(href).then(r => r.blob());
      }
      if (blobPromise) {
        blobPromise
          .then(b => saveNative(name, b))
          .catch(err => {
            if (window.amiyoToast) window.amiyoToast('Could not save file: ' + (err && err.message || err));
          });
        return;
      }
    }
    return origClick.apply(this, arguments);
  };
})();
