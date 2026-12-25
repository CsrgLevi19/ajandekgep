// Kapcsolat a programmal (ajandekgep/hid.py). Program nélkül, sima böngészőben a fájlok letöltésként jönnek (fejlesztéshez).
const Hid = (() => {
  let o = null; const figyelok = {};
  const b64 = async d => { const b = d instanceof Blob ? d : new Blob([d]); return new Promise((ok, nem) => { const r = new FileReader(); r.onload = () => ok(r.result.slice(r.result.indexOf(',') + 1)); r.onerror = nem; r.readAsDataURL(b); }); };
  const kesz = new Promise(ok => {
    if (window.qt?.webChannelTransport) new QWebChannel(qt.webChannelTransport, c => { o = c.objects.hid; for (const n of ['behuzva', 'frissites_van', 'frissites_halad', 'frissites_hiba']) o[n].connect(x => figyelok[n]?.(typeof x === 'string' && /^[[{]/.test(x) ? JSON.parse(x) : x)); ok(true); });
    else ok(false);
  });
  const letolt = (nev, b) => { const a = Object.assign(document.createElement('a'), {download: nev, href: 'data:application/octet-stream;base64,' + b}); a.click(); return {ut: nev, nev}; };
  const POTLAS = {indulas: () => ({verzio: 'fejlesztés', platform: '', allapot: JSON.parse(localStorage.getItem('ajandekgep') || 'null'), modellek: [], sablonok: [], adatmappa: '', bambu: false}), allapotMent: s => localStorage.setItem('ajandekgep', s), ment: letolt, bambu: letolt, mentTobb: (m, s) => { for (const [n, b] of JSON.parse(s)) letolt(n, b); return {ut: m, nev: m}; }};
  return {
    b64, van: () => !!o, figyel: (n, f) => { figyelok[n] = f; },
    async hiv(nev, ...a) { await kesz; if (!o) return POTLAS[nev]?.(...a) ?? {}; return new Promise(ok => o[nev](...a, r => { try { ok(typeof r === 'string' && /^[[{]/.test(r) ? JSON.parse(r) : r); } catch (e) { ok(r); } })); }
  };
})();
