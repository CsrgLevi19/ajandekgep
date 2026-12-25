// Saját modellek, ajándékcsomagok, beállítások, frissítés, indulás
let mentIdo = 0, betoltve = false;
function allapotMentes() { if (!betoltve) return; clearTimeout(mentIdo); mentIdo = setTimeout(allapotMost, 500); }
function allapotMost() { clearTimeout(mentIdo); Hid.hiv('allapotMent', JSON.stringify(allapot())); const T = Mag.termek(most); if (T.modell && sajat[most]) Hid.hiv('modellAdat', most, JSON.stringify({beall: sajat[most]})); }
addEventListener('pagehide', () => { if (betoltve) allapotMost(); });

// --- párbeszédablak: kerdez(cím, szöveg, gomb, {mezo}) → érték vagy null ---
function kerdez(cim, szoveg, gomb, {mezo, csakOk} = {}) {
  const d = $('ablak'), m = $('ab-mezo'); $('ab-cim').textContent = cim; $('ab-szoveg').textContent = szoveg; $('ab-ok').textContent = gomb; $('ab-megse').hidden = !!csakOk; m.hidden = mezo === undefined; m.value = mezo || '';
  return new Promise(ok => { let v = null; const z = q => { v = q; d.close(); }; $('ab-ok').onclick = () => z(mezo === undefined ? true : m.value.trim() || null); $('ab-megse').onclick = () => z(null); m.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); z(m.value.trim() || null); } }; d.onclose = () => ok(v); d.showModal(); if (mezo !== undefined) m.select(); });
}
const uzen = (c, s) => kerdez(c, s, 'Rendben', {csakOk: true});

// --- saját modellek ---
const adatUt = (...r) => 'adat/' + r.map(encodeURIComponent).join('/'), folyamatban = new Set();
const OK = {nagy: 'Túl részletes: 900 000 háromszög a határ. Exportáld durvábban, vagy egyszerűsítsd.', rossz: 'Nem tudom olvasni, sérült vagy üres a fájl.'};
async function modellTolt(id) {
  if (folyamatban.has(id)) return; folyamatban.add(id); const T = Mag.termek(id);
  try {
    await new Promise(r => setTimeout(r, 30)); const v = await fetch(adatUt('Modellek', id, T.fajl)); if (!v.ok) throw Error('rossz');
    const m = await Mag.modellOlvas(await v.arrayBuffer(), T.fajl);
    for (const [k, q] of Mag.modellek) if (q && k !== id && k !== most && [...Mag.modellek.values()].filter(Boolean).length > 2) Mag.modellek.set(k, null);   // legfeljebb néhány maradjon a memóriában
    Mag.modellek.set(id, m); if (most === id) { kulcsNullaz(); frissit(); } return m;
  } catch (e) { console.error(e); if (most === id) { $('meret').textContent = OK[e.message] || OK.rossz; } return null; }
  finally { folyamatban.delete(id); }
}
function modellKartya(a) {                    // a: {id, nev, fajl, beall, kiskep, meret:[x,y,z]}
  const [x, y] = a.meret || [50, 50]; Mag.modellFelvesz(a.id, a.nev, {sz: x, m: y}); Mag.modellek.set(a.id, null);
  Object.assign(Mag.termek(a.id), {fajl: a.fajl, kiskep: /^data:image\/png;base64,/.test(a.kiskep || '') ? a.kiskep : ''}); if (a.beall && typeof a.beall === 'object') sajat[a.id] = a.beall;
}
function kiskepKell(id, ujra) {
  const T = Mag.termek(id); if (!kiskepes || fotoban || (T.kiskep && !ujra) || !Mag.modellek.get(id)) return; clearTimeout(kiskepKell.t);
  kiskepKell.t = setTimeout(() => { if (most !== id || fotoban) return; const k = kiskepes(); if (!k) return; T.kiskep = k; Hid.hiv('modellAdat', id, JSON.stringify({kiskep: k})); kiskepek(mintaElozo || 'Név'); }, ujra ? 700 : 60);
}
async function felvesz(l) {                   // behúzott vagy kitallózott fájlok
  const rossz = []; let utolso = null;
  for (const f of l) {
    if (f.tipus === 'modell') {
      szol(`Betöltés: ${f.nev}`); const a = await Hid.hiv('modellFelvesz', f.ut); if (a.hiba) { rossz.push(`${f.nev}: ${a.hiba}`); continue; }
      let m = null, h = 'rossz'; try { m = await Mag.modellOlvas(await (await fetch(adatUt('Modellek', a.id, a.fajl))).arrayBuffer(), a.fajl); } catch (e) { console.error(e); h = e.message; }
      if (!m) { await Hid.hiv('modellTorol', a.id); rossz.push(`${f.nev}: ${OK[h] || OK.rossz}`); continue; }
      a.meret = [m.sz, m.m, m.v]; await Hid.hiv('modellAdat', a.id, JSON.stringify({meret: a.meret})); modellKartya(a); Mag.modellek.set(a.id, m); utolso = a.id;
      if (!fotoban) { galeria(); betolt(a.id); $('f-' + a.id).checked = true; kulcsNullaz(); frissit(); const k = kiskepes(); if (k) { Mag.termek(a.id).kiskep = k; await Hid.hiv('modellAdat', a.id, JSON.stringify({kiskep: k})); } }
    } else if (f.tipus === 'ajandek') {
      if (!await kerdez('Új ajándék hozzáadása', `Hozzáadjam ezt: ${f.nev}? Az ajándékcsomag programkódot tartalmaz, ezért csak olyat telepíts, amit te vagy Claude készített.`, 'Hozzáadás')) continue;
      const a = await Hid.hiv('sablonFelvesz', f.ut); if (a.hiba) { rossz.push(`${f.nev}: ${a.hiba}`); continue; }
      const id = await sablonTolt(a, rossz); if (id) utolso = id;
    } else if (f.tipus === 'frissites') {
      if (!await kerdez('Frissítés telepítése', `Telepítsem ezt: ${f.nev}? A program újraindul.`, 'Telepítés')) continue;
      allapotMost(); const a = await Hid.hiv('fajlbolFrissit', f.ut); if (a.hiba) rossz.push(a.hiba); else return szol(`Frissítés erre: ${a.verzio}. Újraindulok…`);
    } else rossz.push(`${f.nev}: ezt a fájltípust nem ismerem. STL, 3MF, OBJ vagy .ajandek kell.`);
  }
  szol(''); if (utolso) { galeria(); betolt(utolso); $('f-' + utolso).checked = true; kulcsNullaz(); frissit(); if (fotoban) fotoIllik(NEZETEK[0][2]); $('f-' + utolso).parentElement.scrollIntoView({block: 'nearest'}); }
  if (rossz.length) uzen('Nem minden sikerült', rossz.join('\n'));
}
$('hozzaad').onclick = () => Hid.hiv('tallozas'); Hid.figyel('behuzva', l => { sorban = sorban.then(() => felvesz(l)); }); let sorban = Promise.resolve();
document.querySelector('#d-allas .sorgomb').onclick = e => { const a = e.target.dataset.all; if (a === undefined) return; if (!sajat[most]) megjegyez(); sajat[most].all = a ? ((sajat[most].all || '') + a).replace(/(x{4}|y{4}|z{4})$/, '').slice(-24) : ''; kulcsNullaz(); frissit(); if (fotoban) fotoIllik(false); else kiskepKell(most, true); };
$('atnevez').onclick = async () => { const T = Mag.termek(most); if (!T.modell) return uzen('Átnevezés', 'Az ajándékcsomag neve magában a csomagban van.'); const n = await kerdez('Átnevezés', 'A modell új neve:', 'Átnevezés', {mezo: T.nev}); if (!n) return; T.nev = n; Hid.hiv('modellAdat', most, JSON.stringify({nev: n})); galeria(); frissit(); };
$('eltavolit').onclick = async () => {
  const T = Mag.termek(most); if (!await kerdez('Eltávolítás', `Eltávolítsam ezt: ${T.nev}? Az adatmappa _Lomtar mappájába kerül, onnan visszahozható.`, 'Eltávolítás')) return;
  const id = most, cs = T.csoport; if (T.modell) { await Hid.hiv('modellTorol', id); Mag.modellElvesz(id); } else { await Hid.hiv('sablonTorol', T.mappa); Mag.TERMEK.splice(Mag.TERMEK.indexOf(T), 1); Mag.CSOPORT[cs] = Mag.CSOPORT[cs].filter(q => q !== id); }
  delete sajat[id]; most = 'kontur'; const kov = Mag.CSOPORT[cs].at(-1) || 'kontur'; betolt(kov); galeria(); if (kov === 'kontur') csoportra(cs); $('f-' + kov).checked = true; kulcsNullaz(); frissit();
};

// --- ajándékcsomagok (.ajandek): sablon.js + modellek ---
async function sablonTolt(a, rossz = []) {
  try {
    const M = {}; for (const f of a.fajlok) if (/\.(stl|3mf|obj)$/i.test(f)) M[f] = await Mag.modellOlvas(await (await fetch(adatUt('Sablonok', a.mappa, f))).arrayBuffer(), f);
    const kod = await (await fetch(adatUt('Sablonok', a.mappa, 'sablon.js') + '?' + Date.now())).text(); let uj = null;
    const api = {sablon(def, epit) { Mag.regisztral(def, (m, b, e) => epit(m, b, {...e, modell: f => { if (!M[f]) throw Error('Nincs ilyen modell a csomagban: ' + f); return {V: M[f].V.slice(), T: M[f].T.slice(), r: M[f].r.map(q => ({...q}))}; }})); Mag.termek(def.id).mappa = a.mappa; uj = def.id; }};
    new Function('Ajandekgep', kod)(api); if (!uj) throw Error('A csomag nem adott hozzá ajándékot.'); return uj;
  } catch (e) { console.error(e); rossz.push(`${a.mappa}: ${e.message}`); return null; }
}

// --- beállítások, frissítés ---
$('beall-gomb').onclick = () => $('beall').showModal(); $('be-bezar').onclick = () => $('beall').close(); $('be-nyit').onclick = () => Hid.hiv('mappaNyit', '');
$('be-valaszt').onclick = async () => { const v = await Hid.hiv('adatmappaValaszt'); if (v.megse) return; if (v.hiba) { $('beall').close(); return uzen('Adatmappa', v.hiba); } allapotMost(); location.reload(); };
$('be-friss').onclick = () => { $('be-friss').textContent = 'Keresem…'; Hid.hiv('frissites_nez'); setTimeout(() => { $('be-friss').textContent = $('sav').hidden ? 'Nincs újabb verzió' : 'Van új verzió, lásd fent'; }, 4000); };
Hid.figyel('frissites_van', i => { $('sav-szoveg').textContent = `Frissítés érhető el: ${i.verzio}${i.megjegyzes ? ' – ' + i.megjegyzes : ''}`; $('sav-most').textContent = i.kell_build ? 'Letöltés' : 'Frissítés most'; $('sav').hidden = false; });
Hid.figyel('frissites_halad', n => { $('sav-szoveg').textContent = `Letöltés: ${n}%`; }); Hid.figyel('frissites_hiba', s => { $('sav-szoveg').textContent = s; $('sav-most').disabled = false; });
$('sav-most').onclick = () => { allapotMost(); $('sav-most').disabled = true; Hid.hiv('frissitesIndit'); setTimeout(() => { $('sav-most').disabled = false; }, 8000); }; $('sav-kesobb').onclick = () => { $('sav').hidden = true; };

// --- indulás ---
async function onproba() {                    // a kiadás előtti próba: minden ajándék elkészül-e
  const hiba = []; let db = 0;
  for (const t of Mag.TERMEK) { if (t.modell || t.id === 'litofan') continue; try { const b = {...beallitas(t.id), forma: t.id, font: 'baloo'}, d = Mag.darab(['Őrsi Zsófi', b.s2, b.s3], b); if (!d || !d.talp.T.length || !(await Mag.haromMf([{d, x: 20, y: 20}], szinFn(t.id))).length) throw Error('üres'); db++; } catch (e) { hiba.push(`${t.id}: ${e.message}`); } }
  Hid.hiv('proba', JSON.stringify({db, hiba, webgl: !!fenykep}));
}
(async () => {
  const i = await Hid.hiv('indulas'); paletta(); hatterGombok();
  $('be-mappa').textContent = i.adatmappa; $('be-verzio').textContent = i.verzio; if (!i.bambu && Hid.van()) $('g-bambu').textContent = 'Megnyitás a szeletelőben';
  try { Mag.fontokBe(await (await fetch('betuk.json')).json()); } catch (e) { console.error(e); $('meret').textContent = 'Hiányzik a betűk fájlja. Telepítsd újra a programot.'; return Hid.hiv('proba', JSON.stringify({db: 0, hiba: ['betuk.json: ' + e.message]})); }
  for (const a of i.modellek) modellKartya(a); const rossz = []; for (const a of i.sablonok) await sablonTolt(a, rossz);
  galeria(); betolt('kontur'); visszatolt(i.allapot); fontokMegvannak = true; betoltve = true; galeria(); csoportra(Mag.termek(most).csoport); frissit();
  if (location.hash === '#proba') return onproba(); if (rossz.length) uzen('Egy ajándékcsomag nem töltődött be', rossz.join('\n'));
})();
