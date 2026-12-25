// Ajándékgép – geometria. Bemenet: szöveg + beállítások (mm), kimenet: zárt testek és 3MF / STL fájl.
// Kell hozzá: ClipperLib, THREE (háromszögelés), JSZip.
const Mag = (() => {
  const S = 10000, CL = ClipperLib, NZ = CL.PolyFillType.pftNonZero;
  const mm = p => p.map(q => ({X: Math.round(q[0] * S), Y: Math.round(q[1] * S)}));
  let fontok = {};

  function muvelet(tipus, a, b) {
    const c = new CL.Clipper(), ki = new CL.Paths();
    if (a.length) c.AddPaths(a, CL.PolyType.ptSubject, true);
    if (b && b.length) c.AddPaths(b, CL.PolyType.ptClip, true);
    c.Execute(tipus, ki, NZ, NZ);
    return ki;
  }
  const egyesit = (a, b) => muvelet(CL.ClipType.ctUnion, a, b);
  const kivon = (a, b) => muvelet(CL.ClipType.ctDifference, a, b);
  const metszet = (a, b) => muvelet(CL.ClipType.ctIntersection, a, b);
  // turo: az ívek megengedett eltérése mm-ben (nagy eltolásnál nem kell századmilliméteres pontosság)
  function eltol(p, d, turo = Math.min(.08, Math.max(.025, Math.abs(d) * .008))) {
    const o = new CL.ClipperOffset(2, turo * S), ki = new CL.Paths();
    if (p.length) p = CL.Clipper.CleanPolygons(p, Math.max(.005, Math.min(.03, Math.abs(d) * .01)) * S).filter(q => q.length > 2);
    o.AddPaths(p, CL.JoinType.jtRound, CL.EndType.etClosedPolygon);
    o.Execute(ki, d * S);
    return ki;
  }
  const kulsok = p => p.filter(q => CL.Clipper.Orientation(q));
  function doboz(ps) {
    let a = 1/0, b = 1/0, c = -1/0, d = -1/0;
    for (const p of ps) for (const q of p) { a = Math.min(a, q.X); c = Math.max(c, q.X); b = Math.min(b, q.Y); d = Math.max(d, q.Y); }
    return {x0: a / S, y0: b / S, x1: c / S, y1: d / S};
  }
  const kor = (x, y, r) => mm(Array.from({length: 72}, (_, i) => [x + r * Math.cos(i * Math.PI / 36), y + r * Math.sin(i * Math.PI / 36)]));
  const tegla = (x0, y0, x1, y1) => mm([[x0, y0], [x1, y0], [x1, y1], [x0, y1]]);

  // --- betűk és jelek ---
  function gorbek(d, k, ox) {
    const ki = []; let p = null, x = 0, y = 0;
    const N = 12;
    for (const m of d.matchAll(/([MLQCZ])([^MLQCZ]*)/g)) {
      const v = m[2].trim().split(/\s+/).map(Number);
      if (m[1] === 'M') { p = [[v[0], v[1]]]; ki.push(p); }
      else if (m[1] === 'L') p.push([v[0], v[1]]);
      else if (m[1] === 'Q') for (let i = 1; i <= N; i++) { const t = i / N, u = 1 - t; p.push([u*u*x + 2*u*t*v[0] + t*t*v[2], u*u*y + 2*u*t*v[1] + t*t*v[3]]); }
      else if (m[1] === 'C') for (let i = 1; i <= N; i++) { const t = i / N, u = 1 - t; p.push([u*u*u*x + 3*u*u*t*v[0] + 3*u*t*t*v[2] + t*t*t*v[4], u*u*u*y + 3*u*u*t*v[1] + 3*u*t*t*v[3] + t*t*t*v[5]]); }
      if (v.length > 1) { x = v[v.length - 2]; y = v[v.length - 1]; }
    }
    return ki.filter(q => q.length > 2).map(q => mm(q.map(([a, b]) => [a * k + ox, b * k])));
  }
  const PAR = {'ő': 'ö', 'ű': 'ü', 'Ő': 'Ö', 'Ű': 'Ü'}, alap = c => PAR[c] || c;
  function sor(font, szoveg) {            // betűhelyek ezred em-ben
    let x = 0, elozo = ''; const ki = [], hianyzik = [];
    for (const c of szoveg.normalize('NFC')) {
      const g = font.glyphs[c];
      if (!g) { hianyzik.push(c); continue; }
      x += font.kern[alap(elozo) + alap(c)] || 0;
      if (g[1]) ki.push([x, g[1]]);
      x += g[0]; elozo = c;
    }
    return {betuk: ki, szeles: x, hianyzik};
  }
  // Egységnyi magas formák, bal alsó sarok az origó. be: kitöltött részek, ki: kivágások.
  const ell = (x, y, a, b, f = 0, n = 40) => Array.from({length: n}, (_, i) => { const t = i / n * 2 * Math.PI, u = a * Math.cos(t), v = b * Math.sin(t); return [x + u * Math.cos(f) - v * Math.sin(f), y + u * Math.sin(f) + v * Math.cos(f)]; });
  const szivForma = n => Array.from({length: n}, (_, i) => { const t = i / n * 2 * Math.PI; return [.5 + 16 * Math.sin(t)**3 / 32, .56 + (13*Math.cos(t) - 5*Math.cos(2*t) - 2*Math.cos(3*t) - Math.cos(4*t)) / 30]; });
  const JEL = {
    sziv: () => ({be: [szivForma(90)]}),
    csillag: () => ({be: [Array.from({length: 10}, (_, i) => { const r = i % 2 ? .24 : .54, t = Math.PI / 2 + i * Math.PI / 5; return [.52 + r * Math.cos(t), .46 + r * Math.sin(t)]; })]}),
    mancs: () => ({be: [ell(.5, .27, .29, .25), ell(.12, .56, .1, .15, .35), ell(.36, .82, .11, .16, .1), ell(.64, .82, .11, .16, -.1), ell(.88, .56, .1, .15, -.35)]}),
    korona: () => ({be: [[[.08, .2], [1.12, .2], [1.2, .78], [.88, .5], [.6, .95], [.32, .5], [0, .78]], [[.08, 0], [1.12, 0], [1.12, .13], [.08, .13]]]}),
    virag: () => ({be: Array.from({length: 6}, (_, i) => ell(.5 + .29 * Math.cos(i * Math.PI / 3), .5 + .29 * Math.sin(i * Math.PI / 3), .21, .16, i * Math.PI / 3)).concat([ell(.5, .5, .25, .25)]), ki: [ell(.5, .5, .13, .13)]}),
    auto: () => ({be: [[[.02, .2], [1.78, .2], [1.8, .46], [1.66, .56], [1.36, .6], [1.1, .88], [.52, .88], [.28, .6], [.04, .54]]], ki: [ell(.42, .2, .23, .23), ell(1.36, .2, .23, .23), [[.42, .6], [.76, .6], [.76, .78], [.57, .78]], [[.86, .6], [1.18, .6], [1.03, .78], [.86, .78]]], plusz: [ell(.42, .17, .16, .16), ell(1.36, .17, .16, .16)]})
  };
  // Saját kép: szürkeárnyalatból körvonal (marching squares), egységnyi magasra vagy legfeljebb 2,2 szélesre méretezve
  let kepJel = null;
  function kepbol(ertek, w, h, kuszob, fordit) {      // ertek: w*h világosság 0..255
    forras++;
    const v = (x, y) => x < 0 || y < 0 || x >= w || y >= h ? -1 : (fordit ? ertek[y * w + x] - kuszob : kuszob - ertek[y * w + x]) || .01;
    const ut = new Map(), P = new Map();
    const el = (x0, y0, x1, y1) => { const k = x0 + ',' + y0 + ',' + (x0 === x1 ? 'v' : 'h'), a = v(x0, y0), b = v(x1, y1), t = Math.min(.98, Math.max(.02, a / (a - b))); P.set(k, [x0 + (x1 - x0) * t, -(y0 + (y1 - y0) * t)]); return k; };
    for (let y = -1; y < h; y++) for (let x = -1; x < w; x++) {
      const a = v(x, y) > 0, b = v(x + 1, y) > 0, c = v(x + 1, y + 1) > 0, d = v(x, y + 1) > 0, m = a | b << 1 | c << 2 | d << 3;
      if (!m || m === 15) continue;
      const F = () => el(x, y, x + 1, y), J = () => el(x + 1, y, x + 1, y + 1), A = () => el(x, y + 1, x + 1, y + 1), B = () => el(x, y, x, y + 1);
      // irányított szakaszok: a kitöltött rész mindig ugyanazon az oldalon
      const sz = {1: [[B, F]], 2: [[F, J]], 3: [[B, J]], 4: [[J, A]], 5: [[B, F], [J, A]], 6: [[F, A]], 7: [[B, A]], 8: [[A, B]], 9: [[A, F]], 10: [[F, J], [A, B]], 11: [[A, J]], 12: [[J, B]], 13: [[J, F]], 14: [[F, B]]}[m];
      for (const [i, j] of sz) ut.set(i(), j());
    }
    let ki = [];
    while (ut.size) { const p = []; let k = ut.keys().next().value; while (ut.has(k)) { p.push(P.get(k)); const n = ut.get(k); ut.delete(k); k = n; } if (p.length > 3) ki.push(mm(p)); }
    const min = 8 * S * S * (w * h / 160000);
    ki = CL.Clipper.CleanPolygons(ki.filter(p => Math.abs(CL.Clipper.Area(p)) > min), .35 * S).filter(p => p.length > 2);
    const c = new CL.Clipper(), u = new CL.Paths(); if (!ki.length) return kepJel = null;
    c.AddPaths(ki, CL.PolyType.ptSubject, true); c.Execute(CL.ClipType.ctUnion, u, CL.PolyFillType.pftEvenOdd, CL.PolyFillType.pftEvenOdd);
    const d = doboz(u), k = Math.min(1 / (d.y1 - d.y0), 2.2 / (d.x1 - d.x0));
    return kepJel = u.map(p => p.map(q => [+((q.X / S - d.x0) * k).toFixed(4), +((q.Y / S - d.y0) * k).toFixed(4)]));
  }
  const vanJel = id => id === 'kep' ? !!kepJel : !!JEL[id];
  function jelUtak(id, m) {
    if (id === 'kep') return kepJel.map(p => mm(p.map(([x, y]) => [x * m, y * m])));
    const j = JEL[id](), u = l => (l || []).map(p => { const q = mm(p.map(([x, y]) => [x * m, y * m])); return CL.Clipper.Orientation(q) ? q : q.reverse(); });
    return egyesit(kivon(u(j.be), u(j.ki)), u(j.plusz));
  }
  function jelSvg(id) { const u = jelUtak(id, 10), d = doboz(u); return `<svg viewBox="${d.x0} ${-d.y1} ${d.x1 - d.x0} ${d.y1 - d.y0}" aria-hidden="true"><path fill-rule="evenodd" d="${utD(u)}"/></svg>`; }
  const utD = u => u.map(p => 'M' + p.map(q => (q.X / S).toFixed(2) + ' ' + (-q.Y / S).toFixed(2)).join('L') + 'Z').join('');

  const mozgat = (u, dx, dy, k = 1) => u.map(p => p.map(q => ({X: Math.round(q.X * k + dx * S), Y: Math.round(q.Y * k + dy * S)})));
  function sorUtak(font, szoveg, magas) {
    const f = fontok[font], k = magas / f.cap, s = sor(f, szoveg);
    let u = s.betuk.flatMap(([x, d]) => gorbek(d, k, x * k));
    if (u.length) {                       // a TrueType körvonal iránya fordított: ha a legnagyobb rész negatív, mind fordul
      const nagy = u.reduce((a, q) => Math.abs(CL.Clipper.Area(q)) > Math.abs(CL.Clipper.Area(a)) ? q : a);
      if (!CL.Clipper.Orientation(nagy)) u = u.map(q => q.slice().reverse());
      u = egyesit(u);
    }
    return {u, hianyzik: s.hianyzik};
  }
  // Egymás alatti, középre igazított sorok. sorok: [szöveg, arány, fő sor-e]
  const SORNEV = ['Felirat', 'Második sor', 'Harmadik sor'];
  function blokk(sorok, b, magas, jelHely) {
    const hianyzik = [], reszek = [], nevek = []; let masod = 1;
    const van = vanJel(b.jel);
    if (van && jelHely === 'fole') { const j = jelUtak(b.jel, magas * 1.1); reszek.push(j); nevek.push(j.map(() => 'Jel')); }
    for (const [szoveg, arany, fo] of sorok) {
      const r = sorUtak(b.font, szoveg.trim(), magas * arany); hianyzik.push(...r.hianyzik);
      let u = r.u; const nv = fo ? SORNEV[0] : SORNEV[masod++] || 'További sor', c = u.map(() => nv);
      if (fo && van && jelHely === 'utan') { const j = mozgat(jelUtak(b.jel, magas), u.length ? doboz(u).x1 + magas * .28 : 0, 0); u = u.concat(j); c.push(...j.map(() => 'Jel')); }
      if (u.length) { reszek.push(u); nevek.push(c); }
    }
    let y = 0; const ki = [];
    reszek.forEach((u, i) => { const d = doboz(u); if (i) y -= d.y1 + magas * .3; ki.push(...mozgat(u, reszek.length > 1 ? -(d.x0 + d.x1) / 2 : 0, y)); y += d.y0; });
    return {utak: ki, cimke: nevek.flat(), hianyzik};
  }
  // útvonalak szétválogatása név szerint: [{nev, u}]
  const valogat = (utak, cimke) => [...new Set(cimke)].map(nev => ({nev, u: CL.Clipper.CleanPolygons(egyesit(utak.filter((_, i) => cimke[i] === nev)), .004 * S).filter(p => p.length > 2)})).filter(q => q.u.length);
  // háromszög-tartományok: r = [{a, b, nev, db}]. Ezek a külön színezhető részek.
  const resz = (h, nev, db) => { h.r = db === undefined && h.r ? h.r.map(q => ({...q, nev})) : [{a: 0, b: h.T.length / 3, nev, db: db || 0}]; return h; };
  const rr = h => h.r || (h.T.length ? [{a: 0, b: h.T.length / 3, nev: '', db: 0}] : []);

  // --- termékek ---
  // szoveg: a betű mérete adja a tárgyét. alak: a tárgy mérete adott, a szöveg belefér.
  // mezok: [felirat, alapérték]; az első a név. rend: a mezők sorrendje fentről lefelé, aránnyal.
  const TERMEK = [
    {id: 'kontur', nev: 'Körbevágott kulcstartó', mezok: [['Név']], alap: {magas: 16, talpV: 3, betuV: 1.6, szegely: 2.5, jel: 'sziv', kar: 'bal'}},
    {id: 'bileta', nev: 'Téglalap biléta', mezok: [['Név']], alap: {magas: 14, talpV: 3, betuV: 1.2, szegely: 4, jel: 'csillag', kar: 'bal'}},
    {id: 'rendszam', nev: 'Rendszám kulcstartó', alak: 'rendszam', mezok: [['Rendszám vagy név'], ['Országjel', 'H']], alap: {meret: 80, talpV: 2.4, betuV: 1, sarok: 2, jel: '', kar: 'bal'}},
    {id: 'csont', nev: 'Kutyabiléta', alak: 'csont', mezok: [['Kutya neve'], ['Telefonszám', '555 0123']], rend: [[0, 1], [1, .55]], alap: {meret: 56, talpV: 2.4, betuV: 1, jel: '', kar: 'felul'}},
    {id: 'magnes', nev: 'Hűtőmágnes', mezok: [['Név']], alap: {magas: 22, talpV: 3.4, betuV: 1.4, szegely: 3, jel: 'virag', kar: 'nincs'}, tipp: 'A hátoldalon két fészek van 10 × 2 mm-es mágnesnek, ragaszd be őket. Kisgyereknek ne add: a lenyelt mágnes életveszélyes.'},
    {id: 'tabla', nev: 'Asztali névtábla', mezok: [['Név']], alap: {magas: 30, talpV: 12, betuV: 2, szegely: 3, jel: 'sziv', kar: 'nincs'}},
    {id: 'ajto', nev: 'Ajtótábla', alak: 'tegla', arany: .42, mezok: [['Név'], ['Második sor', 'szobája']], rend: [[0, 1], [1, .5]], jelHely: 'utan', alap: {meret: 180, talpV: 3, betuV: 1.4, sarok: 10, jel: 'korona', kar: 'ketto'}},
    {id: 'konyv', nev: 'Könyvjelző', alak: 'tegla', arany: .2, mezok: [['Név'], ['Második sor', '']], rend: [[0, 1], [1, .5]], jelHely: 'utan', alap: {meret: 150, talpV: 1, betuV: .6, sarok: 5, jel: 'virag', kar: 'bal'}},
    {id: 'alatet', nev: 'Poháralátét', alak: 'kerek', mezok: [['Név'], ['Felső sor', ''], ['Alsó sor', 'kávéja']], rend: [[1, .5], [0, 1], [2, .5]], jelHely: 'fole', alap: {meret: 95, talpV: 3, betuV: 1, jel: 'sziv', kar: 'nincs', alak: 'kor'}, tipp: 'Forró bögre alá PETG-ből nyomtasd, a PLA megpuhulhat.'},
    {id: 'disz', nev: 'Karácsonyfadísz', alak: 'kerek', mezok: [['Név'], ['Évszám', '2026']], rend: [[0, 1], [1, .6]], jelHely: 'fole', alap: {meret: 75, talpV: 2.4, betuV: 1.2, jel: 'csillag', kar: 'felul', alak: 'hullam'}},
    {id: 'erem', nev: 'Érem', alak: 'kerek', mezok: [['Név'], ['Felső sor', 'A világ legjobb'], ['Alsó sor', 'barátja']], rend: [[1, .5], [0, 1], [2, .5]], jelHely: 'fole', alap: {meret: 80, talpV: 3, betuV: 1.2, jel: 'korona', kar: 'felul', alak: 'kor'}},
    {id: 'torta', nev: 'Tortadísz', palca: [2, 65], mezok: [['Név'], ['Felső sor', 'Boldog szülinapot'], ['Alsó sor', '10']], rend: [[1, .42], [0, 1], [2, .9]], alap: {magas: 24, talpV: 2, betuV: 1.2, szegely: 2.5, jel: 'sziv', kar: 'nincs'}, tipp: 'A pálcákat tekerd be fóliával: a nyomtatott műanyag nem élelmiszer-biztos.'},
    {id: 'virag', nev: 'Virágkaró', palca: [1, 90], mezok: [['Név vagy növény'], ['Második sor', '']], rend: [[0, 1], [1, .5]], alap: {magas: 16, talpV: 3, betuV: 1.2, szegely: 3, jel: 'virag', kar: 'nincs'}, tipp: 'Kültérre PETG-ből nyomtasd.'}
  ];
  const CSOPORT = {kulcs: ['kontur', 'bileta', 'rendszam', 'busz', 'mez', 'haz', 'puzzle', 'csont', 'macska'], otthon: ['tabla', 'ajto', 'hazszam', 'magnes', 'alatet', 'konyv', 'virag'], unnep: ['parsziv', 'baba', 'disz', 'erem', 'torta'], figura: ['pingvin', 'vonat', 'auto', 'allat', 'kastely', 'gomba', 'rozsa', 'kaktusz', 'szulinap', 'raketa', 'maci', 'hernyo'], ter: ['kupa', 'suti', 'tarto', 'labirintus', 'kettos', 'lufi', 'giro', 'litofan', 'hang', 'vaza', 'mecses', 'szalveta', 'doboz', 'kapszula', 'persely'], sajat: []};
  TERMEK.push(
    {id: 'busz', nev: 'Kisbusz kulcstartó', alak: 'busz', mezok: [['Név']], alap: {meret: 75, talpV: 2.6, betuV: 1.2, jel: '', kar: 'felul', perem: 'nincs'}},
    {id: 'mez', nev: 'Focimez', alak: 'mez', mezok: [['Név'], ['Mezszám', '10']], rend: [[0, .55], [1, 1.5]], alap: {meret: 60, talpV: 2.4, betuV: 1.2, jel: '', kar: 'felul'}},
    {id: 'haz', nev: 'Ház kulcstartó', alak: 'haz', mezok: [['Név'], ['Második sor', 'otthona']], rend: [[0, 1], [1, .6]], jelHely: 'fole', alap: {meret: 65, talpV: 2.6, betuV: 1.2, jel: 'sziv', kar: 'felul'}},
    {id: 'puzzle', nev: 'Páros puzzle', alak: 'puzzle', db: 2, mezok: [['Név'], ['Másik név', 'Gergő']], alap: {meret: 110, talpV: 3, betuV: 1.2, sarok: 5, jel: '', kar: 'ketto'}, tipp: 'Két külön darab: egymásba illenek, mindkettőre mehet kulcskarika. Ha szorul, a szeletelőben állíts be elefántláb-korrekciót.'},
    {id: 'macska', nev: 'Macskabiléta', alak: 'macska', mezok: [['Macska neve'], ['Telefonszám', '555 0123']], rend: [[0, 1], [1, .6]], alap: {meret: 45, talpV: 2, betuV: .8, lyuk: 4, jel: '', kar: 'felul', perem: 'nincs'}},
    {id: 'hazszam', nev: 'Házszámtábla', alak: 'tegla', arany: .62, mezok: [['Név vagy utca'], ['Házszám', '12']], rend: [[1, 2], [0, .7]], jelHely: 'utan', alap: {meret: 180, talpV: 4, betuV: 2, sarok: 12, jel: '', kar: 'ketto'}, tipp: 'Kültérre PETG-ből vagy ASA-ból nyomtasd, a PLA a napon megvetemedhet.'},
    {id: 'parsziv', nev: 'Páros szív', alak: 'kerek', mezok: [['Név'], ['Másik név', 'Gergő'], ['Dátum', '2027. 02. 14.']], rend: [[0, 1], [1, 1], [2, .5]], jelHely: 'utan', alap: {meret: 100, talpV: 3, betuV: 1.4, jel: '', kar: 'nincs', alak: 'sziv'}},
    {id: 'baba', nev: 'Babatábla', alak: 'tegla', arany: .66, mezok: [['Név'], ['Születési dátum', '2026. 12. 25.'], ['Súly, hossz', '3450 g, 52 cm']], rend: [[0, 1], [1, .5], [2, .5]], jelHely: 'fole', alap: {meret: 150, talpV: 3, betuV: 1.4, sarok: 14, jel: 'sziv', kar: 'nincs'}},
    // Térbeli ajándékok: saját testépítővel. csuszkak: melyik méret állítható és mi a felirata
    {id: 'kettos', nev: 'Két név egyben', ter: true, mezok: [['Egyik név'], ['Másik név', 'Gergő']], csuszkak: {magas: 'Betűmagasság', talpV: 'Talp vastagsága'}, van: ['font', 'jel'], alap: {magas: 28, talpV: 3, jel: 'sziv'}, tipp: 'Balról az egyik név olvasható, jobbról a másik. Ha az egyik rövidebb, a jel tölti ki a helyet. Vastag betűtípussal a legszebb. Fa támasszal nyomtasd.'},
    {id: 'litofan', nev: 'Fotós lámpabúra', ter: true, mezok: [['Név a kép alatt']], stilek: ['Henger', 'Ívelt', 'Sík'], csuszkak: {meret: 'A kép szélessége', talpV: 'Legsötétebb rész vastagsága'}, van: ['font', 'foto'], alap: {meret: 200, talpV: 3, stil: 'a'}, tipp: 'Fehér PLA-ból, állva, 100% kitöltéssel nyomtasd. Csak LED-es mécsest vagy LED-et tegyél bele, gyertyát soha.'},
    {id: 'hang', nev: 'Hanghullám', ter: true, mezok: [['Név']], stilek: ['Sávok', 'Oszlop'], csuszkak: {meret: 'Szélesség', hossz: 'Magasság'}, van: ['font', 'hang'], alap: {meret: 130, hossz: 45, stil: 'a'}},
    {id: 'vaza', nev: 'Névből formált váza', ter: true, mezok: [['Név']], stilek: ['Lágy', 'Szögletes'], csuszkak: {meret: 'Átmérő', hossz: 'Magasság', valt: 'Változat', talpV: 'Falvastagság'}, van: [], alap: {meret: 85, hossz: 130, talpV: 1.6, stil: 'a'}, tipp: 'Minden név más formát ad. Szárazvirághoz jó, vízhez tegyél bele üvegpoharat. Kisebb magassággal kaspó vagy tolltartó lesz belőle.'},
    {id: 'doboz', nev: 'Fedeles doboz', ter: true, mezok: [['Név']], csuszkak: {meret: 'Szélesség', hossz: 'Magasság'}, van: ['font', 'jel', 'alak'], alap: {meret: 85, hossz: 35, jel: 'sziv', alak: 'sziv'}, tipp: 'A doboz és a fedél külön darab, támasz nélkül nyomtatható. A fedél fejjel lefelé készül, ezért a név a tálca felőli oldalon van.'},
    {id: 'lufi', nev: 'Lufibetűk', ter: true, mezok: [['Név']], csuszkak: {magas: 'Betűmagasság', talpV: 'Vastagság'}, van: ['font', 'jel'], alap: {magas: 40, talpV: 12, jel: 'sziv'}, tipp: 'Olyan, mint a felfújt fólialufi. Selyemfényű (silk) filamentből a legszebb, 0,12 mm-es rétegekkel.'},
    {id: 'giro', nev: 'Forgó giroszkóp', ter: true, mezok: [['Név']], csuszkak: {meret: 'Átmérő'}, van: ['font', 'jel'], alap: {meret: 62, jel: ''}, tipp: 'Egyben nyomtatódik, összeszerelni nem kell. Középen a kezdőbetű vagy a választott jel van. Nyomtatás után óvatosan mozgasd át a gyűrűket. Kisgyereknek ne add, ha egy gyűrű kilazult.'},
    {id: 'mecses', nev: 'Betűkoszorús mécsestartó', ter: true, mezok: [['Név']], csuszkak: {meret: 'Átmérő', hossz: 'Magasság', talpV: 'Falvastagság'}, van: ['font', 'jel'], alap: {meret: 75, hossz: 50, talpV: 2.8, jel: 'sziv'}, tipp: 'A fény a betűk között jön ki. Csak LED-es mécsessel használd, gyertyával soha. Fa támasszal nyomtasd.'},
    {id: 'szalveta', nev: 'Szalvétagyűrű', ter: true, mezok: [['Név']], csuszkak: {meret: 'Átmérő', hossz: 'Magasság', talpV: 'Falvastagság'}, van: ['font', 'jel'], alap: {meret: 46, hossz: 30, talpV: 2.4, jel: 'sziv'}, tipp: 'Esküvőre, családi ebédre névlistával: minden vendég saját gyűrűt kap. Fa támasszal nyomtasd.'},
    {id: 'kapszula', nev: 'Csavaros titokkapszula', ter: true, mezok: [['Név']], csuszkak: {meret: 'Átmérő', hossz: 'Magasság'}, van: ['font', 'jel'], alap: {meret: 42, hossz: 65, jel: 'sziv'}, tipp: 'Menetes kupakja van. Fér bele összetekert üzenet, pénz vagy ékszer. Támasz nélkül nyomtatható.'},
    {id: 'persely', nev: 'Névre szóló persely', ter: true, mezok: [['Név']], csuszkak: {meret: 'Átmérő', hossz: 'Magasság'}, van: ['font', 'jel'], alap: {meret: 90, hossz: 85, jel: 'csillag'}, tipp: 'A 36 × 4 mm-es nyíláson minden forintérme befér, a teteje lecsavarható. Támasz nélkül nyomtatható.'},
    {id: 'rozsa', nev: 'Örökrózsa cserépben', ter: true, szinek: {'Cserép': '#8a8f98', 'Föld': '#5a3a28', 'Szirmok': '#d11f3a', 'Felirat': '#2e9e4f', 'Jel': '#2e9e4f'}, mezok: [['Név a cserépen']], csuszkak: {meret: 'A rózsa átmérője', hossz: 'Cserép magassága'}, van: ['font', 'jel'], alap: {meret: 62, hossz: 34, jel: 'sziv'}, tipp: 'Támasz nélkül nyomtatható, a szirmokhoz lassú külső fal kell.'},
    {id: 'hernyo', nev: 'Mozgó névhernyó', ter: true, mezok: [['Név']], csuszkak: {meret: 'Egy szem átmérője'}, van: ['font'], alap: {meret: 24}, tipp: 'Minden betű egy külön mozgó tag. Egyben nyomtatódik, támasz nélkül. Nyomtatás után óvatosan mozgasd át az ízületeket. Három év alatti gyereknek ne add.'},
    {id: 'kupa', nev: 'Névre szóló kupa', ter: true, mezok: [['Név'], ['Felső sor', 'A világ legjobbja']], csuszkak: {meret: 'Átmérő', hossz: 'Magasság'}, van: ['font', 'jel'], alap: {meret: 80, hossz: 125, jel: 'csillag'}, tipp: 'Arany vagy selyemfényű filamentből a legszebb. Dísznek való, ne igyanak belőle.'},
    {id: 'suti', nev: 'Sütikiszúró', ter: true, mezok: [['Név']], stilek: ['Jel', 'Kezdőbetű', 'Egész név'], csuszkak: {meret: 'Szélesség', hossz: 'Magasság'}, van: ['font', 'jel'], alap: {meret: 75, hossz: 15, jel: 'sziv', stil: 'a'}, tipp: 'A saját képed is lehet kiszúró, válaszd a Jelnél a „Kép” gombot. A nyomtatott műanyag nem élelmiszer-biztos: tegyél fóliát a tésztára, és kézzel, langyos vízben mosd el.'},
    {id: 'tarto', nev: 'Betű alakú tolltartó', ter: true, mezok: [['Név']], stilek: ['Kezdőbetű', 'Jel'], csuszkak: {meret: 'Méret', hossz: 'Magasság'}, van: ['font', 'jel'], alap: {meret: 95, hossz: 90, jel: 'sziv', stil: 'a'}, tipp: 'A név kezdőbetűje lesz a tartó alakja. Vastag betűtípussal (Baloo, Titan) férnek bele jól a tollak.'},
    {id: 'labirintus', nev: 'Golyós labirintus', ter: true, mezok: [['Név']], csuszkak: {meret: 'Szélesség', valt: 'Változat'}, van: ['font', 'jel'], alap: {meret: 110, jel: 'csillag'}, tipp: 'Minden névből más pálya lesz. 6 mm-es acélgolyó kell hozzá, a cél a mélyedés. Kisgyereknek ne add, a golyót lenyelheti.'},
    {id: 'kaktusz', nev: 'Kaktusz cserépben', ter: true, mezok: [['Név a cserépen']], csuszkak: {meret: 'Átmérő', hossz: 'Cserép magassága'}, van: ['font', 'jel'], alap: {meret: 50, hossz: 32, jel: 'virag'}, szinek: {'Cserép': '#c8643c', 'Föld': '#5a3a28', 'Kaktusz': '#2e8b57', 'Kis kaktuszok': '#5fae5a', 'Virág': '#e85d9e', 'Virágközép': '#f4c430', 'Felirat': '#fff4e6', 'Jel': '#fff4e6'}, tipp: 'Annak, akinél minden növény kiszárad. Támasz nélkül nyomtatható.'},
    {id: 'szulinap', nev: 'Szülinapi torta', ter: true, mezok: [['Név'], ['Életkor', '7']], csuszkak: {meret: 'Átmérő', hossz: 'Magasság'}, van: ['font', 'jel'], alap: {meret: 90, hossz: 60, jel: 'sziv'}, szinek: {'Alsó emelet': '#f3d9b1', 'Felső emelet': '#f3d9b1', 'Máz': '#e85d9e', 'Gyertyák': '#5b8def', 'Számgyertya': '#5b8def', 'Lángok': '#f4a024', 'Felirat': '#7a3fb0', 'Jel': '#d11f3a'}, tipp: 'Tizenkét évig annyi gyertya van rajta, ahány éves az ünnepelt, fölötte számgyertya. Dísz: ne gyújtsd meg.'},
    {id: 'raketa', nev: 'Névre szóló rakéta', ter: true, mezok: [['Név']], csuszkak: {meret: 'Törzs átmérője', hossz: 'Magasság'}, van: ['font'], alap: {meret: 44, hossz: 130, jel: ''}, szinek: {'Törzs': '#f2f2f2', 'Orrkúp': '#d11f3a', 'Uszonyok': '#d11f3a', 'Hajtómű': '#6b7280', 'Ablakkeret': '#6b7280', 'Ablak': '#5b8def', 'Felirat': '#1f3a8a'}, tipp: 'Az uszonyain áll, támasz nélkül nyomtatható.'},
    {id: 'maci', nev: 'Maci szívvel', ter: true, mezok: [['Név a talapzaton']], csuszkak: {hossz: 'Magasság'}, van: ['font', 'jel'], alap: {hossz: 90, jel: ''}, szinek: {'Talapzat': '#e85d9e', 'Test': '#9a6a42', 'Fej': '#9a6a42', 'Fülek': '#9a6a42', 'Kezek': '#9a6a42', 'Lábak': '#9a6a42', 'Talpak': '#e0c097', 'Pocak': '#e0c097', 'Pofa': '#e0c097', 'Orr': '#2b2b2b', 'Szemek': '#2b2b2b', 'Szív': '#d11f3a', 'Felirat': '#ffffff', 'Jel': '#ffffff'}, tipp: 'Fa támasszal nyomtasd. Az apró szemek és az orr miatt kisgyereknek ne add.'},
    {id: 'pingvin', nev: 'Pingvin minden alkalomra', ter: true, mezok: [['Név a talapzaton'], ['Tábla szövege vagy szám', 'Boldog karácsonyt!']], csuszkak: {hossz: 'Magasság sapka nélkül'}, van: ['font', 'jel'], alap: {hossz: 80, jel: 'csillag', v1: 'mikulas', v2: 'ajandek'},
      valasztok: [{nev: 'Mi legyen a fején?', ertekek: [['', 'Semmi'], ['mikulas', 'Mikulássapka'], ['kotott', 'Kötött sapka'], ['parti', 'Partikalap'], ['ballagas', 'Ballagási kalap'], ['korona', 'Korona'], ['masni', 'Masni']]}, {nev: 'Mi legyen a kezében?', ertekek: [['', 'Semmi'], ['ajandek', 'Ajándékdoboz'], ['sziv', 'Szív'], ['virag', 'Virágcsokor'], ['labda', 'Focilabda'], ['tabla', 'Tábla felirattal'], ['szam', 'Szám']]}],
      alkalmak: [['Karácsony', {v1: 'mikulas', v2: 'ajandek', jel: 'csillag'}, '#d11f3a'], ['Szülinap', {v1: 'parti', v2: 'szam', s2: '7', jel: 'csillag'}, '#2f6fde'], ['Valentin', {v1: 'masni', v2: 'sziv', jel: 'sziv'}, '#d11f3a'],
        ['Anyák napja', {v1: 'masni', v2: 'virag', jel: 'virag'}, '#e85d9e'], ['Ballagás', {v1: 'ballagas', v2: 'tabla', s2: 'Sikerült!', jel: 'csillag'}, '#2f6fde'], ['Focis', {v1: 'kotott', v2: 'labda', jel: 'csillag'}, '#2e9e4f'],
        ['A legjobb', {v1: 'korona', v2: 'tabla', s2: 'A világ legjobb apukája', jel: 'korona'}, '#7a3fb0']]
        .map(([n, q, c]) => [n, q, Object.fromEntries(['Talapzat', 'Sál', 'Sapka', 'Masni', 'Ajándékdoboz', 'Szív', 'Levelek', 'Szám', 'Masnicsomó', 'Drágakövek'].map(r => [r, c]))]),
      // összeállításonként négy szín: egy AMS-be belefér
      szinek: {'Talapzat': '#d11f3a', 'Test': '#26303f', 'Szárnyak': '#26303f', 'Has': '#ffffff', 'Arc': '#ffffff', 'Szemek': '#26303f', 'Csillogás': '#ffffff', 'Pír': '#f49a1f', 'Csőr': '#f49a1f', 'Lábak': '#f49a1f', 'Sál': '#d11f3a', 'Sapka': '#d11f3a', 'Sapkaszegély': '#ffffff', 'Sapkacsíkok': '#ffffff', 'Bojt': '#ffffff', 'Korona': '#f49a1f', 'Drágakövek': '#d11f3a', 'Masni': '#d11f3a', 'Masnicsomó': '#d11f3a', 'Ajándékdoboz': '#d11f3a', 'Szalag': '#ffffff', 'Szív': '#d11f3a', 'Csokorpapír': '#ffffff', 'Levelek': '#d11f3a', 'Virágok': ['#f49a1f', '#ffffff'], 'Virágközép': '#26303f', 'Labda': '#ffffff', 'Labdafoltok': '#26303f', 'Tábla': '#ffffff', 'Tábla szövege': '#26303f', 'Szám': '#d11f3a', 'Felirat': '#ffffff', 'Jel': '#ffffff'},
      tipp: 'Válassz alkalmat, aztán cserélgesd a sapkát és a tárgyat. Fa támasszal nyomtasd. Az apró részek miatt három év alatti gyereknek ne add.'},
    {id: 'vonat', nev: 'Névvonat', ter: true, mezok: [['Név']], csuszkak: {meret: 'Egy kocsi hossza'}, van: ['font'], alap: {meret: 32}, szinek: {'Mozdony': '#d11f3a', 'Kazán': '#2f6fde', 'Kocsik': ['#2f6fde', '#2e9e4f', '#f4802a', '#d11f3a', '#7a3fb0'], 'Kerekek': '#232323', 'Kerékagyak': '#f4c430', 'Lámpa': '#f4c430', 'Tető': '#232323', 'Ablakok': '#bfe3f5', 'Kémény': '#232323', 'Harang': '#f4c430', 'Betűk': ['#f4c430', '#ffffff', '#f4c430', '#ffffff']}, tipp: 'Mozdony és betűnként egy kocsi, puzzle-csappal kapcsolódnak össze. Külön darabokban nyomtatódik, támasz nélkül. Három év alatti gyereknek ne add.'},
    {id: 'auto', nev: 'Autó névvel az ajtón', ter: true, mezok: [['Név']], stilek: ['Városi', 'Sport'], csuszkak: {meret: 'Hossz'}, van: ['font', 'jel'], alap: {meret: 110, jel: '', stil: 'a'}, szinek: {'Karosszéria': '#d11f3a', 'Ablakok': '#2b3440', 'Kerekek': '#232323', 'Felnik': '#c9ced6', 'Lámpák': '#fff3b0', 'Hátsó lámpák': '#8f1020', 'Rendszám': '#ffffff', 'Légterelő': '#232323', 'Felirat': '#ffffff', 'Jel': '#ffffff'}, stilSzin: {b: {'Karosszéria': '#f4c430', 'Felirat': '#232323', 'Jel': '#232323'}}, tipp: 'Mindkét oldalán ott a név. Asztali dísz, a kerekei nem forognak. Fa támasszal nyomtasd.'},
    {id: 'allat', nev: 'Cica, kutya, nyuszi', ter: true, mezok: [['Név a talapzaton']], stilek: ['Cica', 'Kutya', 'Nyuszi'], csuszkak: {hossz: 'Magasság'}, van: ['font', 'jel'], alap: {hossz: 90, jel: 'mancs', stil: 'a'}, szinek: {'Talapzat': '#2f6fde', 'Test': '#f0a04b', 'Fej': '#f0a04b', 'Fülek': '#f0a04b', 'Hátsó lábak': '#f0a04b', 'Első lábak': '#f0a04b', 'Farok': '#f0a04b', 'Mancsok': '#fff4e6', 'Mellkas': '#fff4e6', 'Pofa': '#fff4e6', 'Fülbelső': '#f3a6b8', 'Orr': '#e0607e', 'Szemek': '#232323', 'Csillogás': '#ffffff', 'Nyakörv': '#d11f3a', 'Medál': '#f4c430', 'Felirat': '#ffffff', 'Jel': '#ffffff'}, stilSzin: {b: {'Test': '#b9783f', 'Fej': '#b9783f', 'Hátsó lábak': '#b9783f', 'Első lábak': '#b9783f', 'Farok': '#6b4226', 'Fülek': '#6b4226', 'Orr': '#232323', 'Talapzat': '#2e9e4f'}, c: {'Test': '#d9d4cf', 'Fej': '#d9d4cf', 'Hátsó lábak': '#d9d4cf', 'Első lábak': '#d9d4cf', 'Fülek': '#d9d4cf', 'Farok': '#ffffff', 'Mancsok': '#ffffff', 'Mellkas': '#ffffff', 'Pofa': '#ffffff', 'Talapzat': '#e85d9e'}}, tipp: 'Színezd a saját kedvenced színeire. Fa támasszal nyomtasd, kisgyereknek az apró részek miatt ne add.'},
    {id: 'kastely', nev: 'Névre szóló kastély', ter: true, mezok: [['Név a falon']], csuszkak: {meret: 'Szélesség'}, van: ['font', 'jel'], alap: {meret: 120, jel: 'korona'}, szinek: {'Fű': '#5fae5a', 'Falak': '#e9d8e6', 'Tornyok': '#f5e9f2', 'Oromzat': '#e9d8e6', 'Tetők': '#e85d9e', 'Zászlórudak': '#8a8f98', 'Zászlók': '#f4c430', 'Ablakok': '#7a3fb0', 'Kapu': '#8a5a36', 'Felirat': '#7a3fb0', 'Jel': '#f4c430'}, tipp: 'Lovagvárhoz színezd szürkére. Támasz nélkül nyomtatható, a zászlórudak vékonyak, ezeket lassan nyomtasd.'},
    {id: 'gomba', nev: 'Gombaházikó', ter: true, mezok: [['Név a talapzaton']], csuszkak: {meret: 'Átmérő'}, van: ['font', 'jel'], alap: {meret: 80, jel: 'virag'}, szinek: {'Talapzat': '#5fae5a', 'Szár': '#f6e7cf', 'Kalap': '#d11f3a', 'Pöttyök': '#ffffff', 'Ajtó': '#8a5a36', 'Ajtókeret': '#5a3a28', 'Kilincs': '#f4c430', 'Ablakok': '#ffe08a', 'Ablakkeret': '#5a3a28', 'Kémény': '#8a8f98', 'Felirat': '#ffffff', 'Jel': '#ffffff'}, tipp: 'A kalap alja ferdén indul, ezért támasz nélkül is nyomtatható.'},
  );
  for (const [cs, l] of Object.entries(CSOPORT)) for (const id of l) TERMEK.find(t => t.id === id).csoport = cs;
  TERMEK.sort((a, b) => { const i = Object.values(CSOPORT).flat(); return i.indexOf(a.id) - i.indexOf(b.id); });
  const KOZOS = {v1: '', v2: '', felirat: 'nincs', all: '', hossz: 40, valt: 1, stil: 'a', px: 0, py: 0, forg: 0, magas: 16, meret: 80, talpV: 3, betuV: 1.2, szegely: 2.5, sarok: 4, lyuk: 5, jel: '', kar: 'nincs', mod: 'kiemelt', alak: 'kor', perem: 'van'};
  for (const t of TERMEK) { t.alap = {...KOZOS, ...t.alap}; t.rend = t.rend || [[0, 1]]; }
  const termek = id => TERMEK.find(t => t.id === id) || TERMEK[0];

  // A tárgy külső formája és a szövegnek jutó hely (középpont, szélesség, magasság)
  function alakzat(t, b) {
    const W = b.meret;
    if (t.alak === 'kerek') {
      if (b.alak === 'sziv') { const u = [mm(szivForma(240).map(([x, y]) => [(x - .5) * W, (y - .5) * W * .95]))]; if (!CL.Clipper.Orientation(u[0])) u[0].reverse(); return {u, x: 0, y: 0, w: W * .62, h: W * .33}; }
      const n = 12, u = b.alak === 'hullam' ? [mm(Array.from({length: 360}, (_, i) => { const a = i * Math.PI / 180, r = W / 2 * (.955 + .045 * Math.cos(n * a)); return [r * Math.cos(a), r * Math.sin(a)]; }))] : [kor(0, 0, W / 2)];
      return {u, x: 0, y: 0, w: W * .72, h: W * .6};
    }
    if (t.alak === 'csont') { const h = W * .2, r = W * .145; return {u: kulsok(egyesit([tegla(-W / 2 + r, -h, W / 2 - r, h)], [[-1, -1], [-1, 1], [1, -1], [1, 1]].map(([i, j]) => kor(i * (W / 2 - r), j * r * .95, r)))), x: 0, y: 0, w: W * .66, h: h * 2 - 5}; }
    const kerekit = (u, r) => kulsok(eltol(eltol(eltol(eltol(u, r), -2 * r), r), 0));
    if (t.alak === 'busz') {
      const H = W * .5, y0 = -H / 2, u = egyesit(eltol([tegla(-W / 2 + W * .09, y0 + W * .16, W / 2 - W * .09, H / 2 - W * .09)], W * .09), [kor(-W * .27, y0 + W * .085, W * .085), kor(W * .27, y0 + W * .085, W * .085)]);
      const ab = [0, 1, 2, 3].flatMap(i => eltol([tegla(-W * .43 + i * W * .22 + 1, H * .17 + 1, -W * .43 + i * W * .22 + W * .2 - 1, H * .4 - 1)], 1));
      const kerek = [-1, 1].flatMap(i => kivon([kor(i * W * .27, y0 + W * .085, W * .07)], [kor(i * W * .27, y0 + W * .085, W * .03)]));
      return {u: kulsok(u), x: 0, y: -W * .004, w: W * .84, h: W * .13, dekor: ab.concat(kerek)};
    }
    if (t.alak === 'mez') {
      const p = [[-.14, .5], [-.27, .46], [-.5, .24], [-.37, .07], [-.27, .14], [-.27, -.5], [.27, -.5], [.27, .14], [.37, .07], [.5, .24], [.27, .46], [.14, .5]].map(([x, y]) => [x * W, y * W]);
      return {u: kivon(kulsok(eltol(eltol([mm(p).reverse()].map(q => CL.Clipper.Orientation(q) ? q : q.slice().reverse()), -W * .02), W * .02)), [kor(0, W * .55, W * .115)]), x: 0, y: -W * .05, w: W * .41, h: W * .56};
    }
    if (t.alak === 'haz') {
      const u = egyesit([mm([[-.42 * W, -.42 * W], [.42 * W, -.42 * W], [.42 * W, .08 * W], [.5 * W, .08 * W], [0, .5 * W], [-.5 * W, .08 * W], [-.42 * W, .08 * W]])], [tegla(.2 * W, .1 * W, .32 * W, .42 * W)]);
      return {u: kulsok(eltol(eltol(u, -W * .015), W * .015)), x: 0, y: -W * .1, w: W * .68, h: W * .5};
    }
    if (t.alak === 'macska') {
      const ful = i => { const q = mm([[i * .47, .47], [i * .1, .3], [i * .46, .02]].map(([x, y]) => [x * W, y * W])); return CL.Clipper.Orientation(q) ? q : q.reverse(); };
      return {u: kulsok(eltol(eltol(egyesit([mm(ell(0, -.03 * W, .5 * W, .4 * W, 0, 120))], [ful(-1), ful(1)]), -W * .012), W * .012)), x: 0, y: -W * .05, w: W * .78, h: W * .42};
    }
    const H = t.alak === 'rendszam' ? W * .235 : W * t.arany, r = Math.min(b.sarok, H / 2 - .1);
    const u = eltol([tegla(-W / 2 + r, -H / 2 + r, W / 2 - r, H / 2 - r)], r);
    if (t.alak === 'rendszam') return {u, x: W * .055, y: 0, w: W * .8, h: H - 6.4, H};
    const ki = b.kar === 'ketto' ? 2 * (b.lyuk + 5) : b.kar === 'bal' ? b.lyuk + 6 : 0;
    return {u, x: b.kar === 'bal' ? ki / 2 - 1 : 0, y: 0, w: W - ki - H * .3, h: H * .66};
  }

  // Két egymásba illő darab, szétcsúsztatva, 0,2 mm hézaggal
  function puzzle(m, b) {
    const W = b.meret, H = W * .4, r = Math.min(b.sarok, H / 2 - .1), kr = H * .16, hossz = kr * 1.75, el = hossz + 5;
    const egesz = eltol([tegla(-W / 2 + r, -H / 2 + r, W / 2 - r, H / 2 - r)], r);
    const bal = egyesit(metszet(egesz, [tegla(-W, -W, 0, W)]), [kor(kr * .75, 0, kr)]);
    const jobb = mozgat(kivon(egesz, eltol(egyesit(bal, [tegla(-W, -W, 0, W)]), .2)), el, 0);
    const h = b.lyuk + 6, hely = [[-W / 2 + h + 1, -3], [hossz + 3.5 + el, W / 2 - h - 1 + el]], bl = [0, 1].map(i => blokk([[m[i] || '', 1, true]], b, 10, 'utan'));
    const db = bl.map(x => x.utak.length ? doboz(x.utak) : null);
    const k = Math.min(...db.map((d, i) => d ? Math.min((hely[i][1] - hely[i][0]) / (d.x1 - d.x0), H * .5 / (d.y1 - d.y0)) : 1/0));
    const betu = bl.flatMap((x, i) => db[i] ? mozgat(x.utak, (hely[i][0] + hely[i][1]) / 2 - (db[i].x0 + db[i].x1) / 2 * k, -(db[i].y0 + db[i].y1) / 2 * k, k) : []);
    return {talp: bal.concat(jobb), betu, hianyzik: bl.flatMap(x => x.hianyzik)};
  }

  // --- egy darab síkformái. m: a mezők szövege, az első a név ---
  function formak(m, b) {
    const t = termek(b.forma), sorok = t.rend.map(([i, a]) => [m[i] || '', a, i === 0]).filter(s => s[0].trim() || s[2]);
    if (!m[0].trim() && !(vanJel(b.jel) && !t.alak)) return null;
    let betu, talp, lyukak = [], hianyzik, dekor = [], fesz = null, cimke = null, dekorR = [];
    if (t.alak === 'puzzle') {
      ({talp, betu, hianyzik} = puzzle(m, b)); if (!betu.length) return null; cimke = betu.map(() => 'Felirat');
      if (b.perem === 'van' && b.mod !== 'mely') dekorR.push({nev: 'Perem', u: dekor = kivon(talp, eltol(talp, -1.4))});
    } else if (t.alak) {
      const a = alakzat(t, b), bl = blokk(sorok, b, 10, t.jelHely || 'utan');
      hianyzik = bl.hianyzik; talp = a.u; cimke = bl.cimke; if (a.dekor && b.mod !== 'mely') dekorR.push({nev: 'Ablak és kerék', u: dekor = a.dekor});
      if (bl.utak.length) { const d = doboz(bl.utak), k = Math.min(a.w / (d.x1 - d.x0), a.h / (d.y1 - d.y0)); betu = mozgat(bl.utak, a.x - (d.x0 + d.x1) / 2 * k, a.y - (d.y0 + d.y1) / 2 * k, k); } else return null;
      if (t.alak === 'rendszam') {
        const o = sorUtak('oswald', (m[1] || '').trim(), a.H * .3), sav = metszet(eltol(talp, -1.6), [tegla(-b.meret, -a.H, -b.meret / 2 + b.meret * .115, a.H)]), d = doboz(sav);
        hianyzik.push(...o.hianyzik);
        if (o.u.length) { const e = doboz(o.u), k = Math.min(1, (d.x1 - d.x0 - 2) / (e.x1 - e.x0)); dekor = kivon(sav, mozgat(o.u, (d.x0 + d.x1) / 2 - (e.x0 + e.x1) / 2 * k, -(e.y0 + e.y1) / 2 * k, k)); dekorR.push({nev: 'Országjel', u: dekor}); }
      }
      if (b.perem === 'van' && b.mod !== 'mely') { const pm = kivon(kivon(talp, eltol(talp, -Math.max(1.2, Math.min(2, b.meret * .02)))), dekor); dekorR.push({nev: 'Perem', u: pm}); dekor = egyesit(dekor, pm); }
    } else {
      const bl = blokk(sorok, b, b.magas, 'utan'); hianyzik = bl.hianyzik;
      if (!bl.utak.length) return null;
      betu = bl.utak; cimke = bl.cimke;
    }
    const betuR = valogat(betu, cimke);
    betu = CL.Clipper.CleanPolygons(egyesit(betu), 0.004 * S).filter(p => p.length > 2);
    if (!t.alak) {
      const e = b.szegely, bb = doboz(betu);
      if (b.forma === 'bileta') {
        const r = Math.min(b.sarok, (bb.y1 - bb.y0) / 2 + e - .01), hely = b.kar === 'bal' ? b.lyuk + 3 : 0;
        talp = eltol([tegla(bb.x0 - e - hely + r, bb.y0 - e + r, bb.x1 + e - r, bb.y1 + e - r)], r);
      } else {
        talp = kulsok(eltol(betu, e));
        if (b.forma === 'tabla') { const d = doboz(talp); talp = egyesit(talp, [tegla(d.x0, d.y0, d.x1, d.y0 + Math.max(4, b.magas * .22))]); talp = eltol(CL.Clipper.CleanPolygons(eltol(talp, b.magas * .2), .02 * S), -b.magas * .2); }
        for (let z = 1; kulsok(egyesit(talp)).length > 1 && z < 80; z *= 1.5) talp = CL.Clipper.CleanPolygons(eltol(CL.Clipper.CleanPolygons(eltol(talp, z), .02 * S), -z), .02 * S);
        talp = kulsok(egyesit(talp));
        if (t.palca) {
          const d = doboz(talp), [db, h] = t.palca, w = Math.max(4, b.magas * .2);
          for (const c of db === 1 ? [.5] : [.25, .75]) {
            const x = d.x0 + (d.x1 - d.x0) * c, y = doboz(metszet(talp, [tegla(x - w / 2, d.y0 - 1, x + w / 2, d.y1 + 1)]));
            const teteje = isFinite(y.y0) ? y.y0 + Math.min(4, (y.y1 - y.y0) / 2) : d.y1;
            talp = egyesit(talp, [mm([[x, d.y0 - h], [x + w / 2, d.y0 - h + w * 1.6], [x + w / 2, teteje], [x - w / 2, teteje], [x - w / 2, d.y0 - h + w * 1.6]])]);
          }
          talp = kulsok(talp);
        }
      }
    }
    if (b.forma === 'magnes') {
      const hely = eltol(talp, -6.1), p = hely.flat();
      fesz = !p.length ? [] : (() => { const x = q => q.X, bal = p.reduce((a, q) => x(q) < x(a) ? q : a), jobb = p.reduce((a, q) => x(q) > x(a) ? q : a); return (x(jobb) - x(bal)) / S > 13 ? [bal, jobb] : [bal]; })().map(q => kor(q.X / S, q.Y / S, 5.1));
    }
    const r = b.lyuk / 2, d = doboz(talp), ky = (d.y0 + d.y1) / 2;
    if (b.kar === 'ketto') lyukak = [kor(d.x0 + 4 + r, ky, r), kor(d.x1 - 4 - r, ky, r)];
    else if (b.kar === 'bal' && (b.forma === 'bileta' || t.alak === 'tegla')) lyukak = [kor(d.x0 + (t.alak ? 4 : 2.8) + r, ky, r)];
    else if ((b.kar === 'bal' || b.kar === 'felul') && !['tabla', 'magnes'].includes(b.forma) && !t.palca) {
      const bal = b.kar === 'bal', R = r + 2.4, c = bal ? (t.alak ? 0 : b.magas / 2) : (d.x0 + d.x1) / 2;
      const h = doboz(metszet(talp, [bal ? tegla(d.x0 - 1, c - R * .7, d.x1 + 1, c + R * .7) : tegla(c - R * .7, d.y0 - 1, c + R * .7, d.y1 + 1)]));
      const x = bal ? h.x0 - r - .3 : c, y = bal ? c : h.y1 + r + .3;
      const hid = bal ? tegla(x, y - R, h.x0 + 1.2, y + R) : tegla(x - R, h.y1 - 1.2, x + R, y);
      talp = kulsok(egyesit(talp, [kor(x, y, R), hid]));
      for (const q of dekorR) q.u = kivon(q.u, [kor(x, y, r)]);
      lyukak = [kor(x, y, r)];
    }
    if (lyukak.length) talp = kivon(talp, lyukak);
    talp = CL.Clipper.CleanPolygons(talp, 0.004 * S).filter(p => p.length > 2);
    const felso = b.mod === 'mely' ? [{nev: 'Felső réteg', u: kivon(talp, egyesit(betu, []))}] : [...dekorR.map(q => ({nev: q.nev, u: kivon(q.u, betu)})), ...betuR].filter(q => q.u.length);
    // vékony részek: 0,42 mm-es vonal belefér-e mindenhova
    const vekony = kulsok(betu).some(p => { const o = eltol([p], -.21); return !o.length || o.length > 1; });
    return {talp, felso, fesz, hianyzik, vekony, darab: kulsok(talp).length / (t.db || 1)};
  }
  function kepSvg(m, b, szinek) {           // felülnézeti kiskép a választóhoz
    const p = szinek[0], q = szinek[1], IK = {
      kettos: `<path fill="${p}" d="M4 36h52l-4 7H8z"/><path fill="${q}" stroke="${p}" stroke-width="1.5" d="m8 9 9-5v32H8zM17 4l9 5v27h-9zM34 9l9-5v32h-9zM43 4l9 5v27h-9z"/><path fill="${p}" d="M17 4l9 5v27h-9zM43 4l9 5v27h-9z" opacity=".55"/>`,
      litofan: `<path fill="${q}" stroke="${p}" stroke-width="2" d="M12 8c0-6 36-6 36 0v30c0 6-36 6-36 0z"/><circle cx="24" cy="18" r="4" fill="${p}"/><path fill="${p}" d="m14 36 11-12 7 7 6-9 9 14c-6 5-27 5-33 0z"/>`,
      hang: `<path fill="${p}" d="M4 37h52v6H4z"/>${[8, 18, 27, 14, 30, 22, 10, 25, 16, 7].map((h, i) => `<rect x="${6 + i * 5}" y="${36 - h}" width="3.4" height="${h}" rx="1.5" fill="${p}"/>`).join('')}`,
      vaza: `<path fill="${p}" d="M22 3h16c0 9-5 9-5 13 0 6 11 8 11 17 0 5-3 8-6 10H22c-3-2-6-5-6-10 0-9 11-11 11-17 0-4-5-4-5-13z"/><path fill="none" stroke="${q}" stroke-width="1.6" d="M27 3c0 9 3 9 2 14-2 7-7 10-5 26M33 3c0 9-1 10 0 14 2 7 5 11 2 26"/>`,
      doboz: `<path fill="${p}" d="M10 24h40v15c0 5-40 5-40 0z"/><ellipse cx="30" cy="13" rx="23" ry="8.5" fill="${p}" stroke="${q}" stroke-width="1.5"/><path fill="${q}" d="M30 18c-9-5-6-9-3-9 2 0 3 2 3 2s1-2 3-2c3 0 6 4-3 9z"/>`
    };
    Object.assign(IK, {
      lufi: `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><path stroke="${p}" stroke-width="13" d="M12 36 21 11l9 25M15 28h12M42 11v25h9"/><path stroke="${q}" stroke-width="2.5" d="m18 14-6 17M39.500 11v13"/></g>`,
      giro: `<g fill="none" stroke="${p}"><circle cx="30" cy="23" r="19" stroke-width="5"/><ellipse cx="30" cy="23" rx="7" ry="14" stroke-width="4" transform="rotate(25 30 23)"/><ellipse cx="30" cy="23" rx="12" ry="5" stroke-width="3"/></g><circle cx="30" cy="23" r="4" fill="${p}" stroke="${q}"/>`,
      mecses: `<ellipse cx="30" cy="9" rx="19" ry="5" fill="none" stroke="${p}" stroke-width="3"/><path fill="${p}" d="M11 34c0 11 38 11 38 0v4c0 9-38 9-38 0z"/><path fill="none" stroke="${p}" stroke-width="4" d="M14 13v23M21 15v24l7-12v13M36 40V16l8 2M36 28h7M47 13v23"/><path fill="${q}" stroke="${p}" stroke-width=".8" d="M30 18c3 4 3 7 0 8-3-1-3-4 0-8z"/>`,
      szalveta: `<path fill="${q}" stroke="${p}" stroke-width="1.200" d="M20 3 30 9l10-6-5 20 5 20H20l5-20z"/><path fill="${p}" d="M17 16c0 5 26 5 26 0v14c0 5-26 5-26 0z"/><path stroke="${q}" stroke-width="2" fill="none" d="M22 22v8M26 23v9l5-8v8M36 31v-8h4"/>`,
      kapszula: `<rect x="19" y="2" width="22" height="11" rx="2" fill="${p}"/><path stroke="${p}" stroke-width="2.500" d="m22 17 16-1.500M22 20.500 38 19"/><rect x="19" y="23" width="22" height="21" rx="2" fill="${p}"/><path fill="${q}" d="M30 39c-8-5-5-9-2.500-9 1.500 0 2.500 2 2.500 2s1-2 2.500-2C35 30 38 34 30 39z"/>`,
      persely: `<path fill="${p}" d="M12 14h36v26c0 5-36 5-36 0z"/><ellipse cx="30" cy="13" rx="19" ry="6" fill="${p}" stroke="${q}"/><path stroke="${q}" stroke-width="2.200" d="M24 13h12"/><circle cx="30" cy="5" r="4.500" fill="${q}" stroke="${p}"/><path fill="${q}" d="m30 24 2 4 4.500.6-3.300 3 .8 4.400-4-2-4 2 .8-4.400-3.300-3 4.500-.6z"/>`
    });
    Object.assign(IK, {
      rozsa: `<path fill="${p}" d="M17 28h26l-3 16H20z"/><path fill="${q}" stroke="${p}" stroke-width="1.500" d="M30 28C18 28 12 20 15 12c4 0 5 1 7 3 0-6 4-10 8-12 4 2 8 6 8 12 2-2 3-3 7-3 3 8-3 16-15 16z"/><path fill="none" stroke="${p}" stroke-width="1.500" d="M22 15c2 6 5 8 8 8s6-2 8-8M26 10c0 5 8 5 8 0"/>`,
      hernyo: `${[12, 24, 36, 48].map((x, i) => `<circle cx="${x}" cy="${[24, 20, 25, 21][i]}" r="7.500" fill="${p}" stroke="${q}"/>`).join('')}<path stroke="${p}" stroke-width="2" d="m8 18-3-7M13 17l1-8"/><circle cx="9.500" cy="22" r="1.500" fill="${q}"/><circle cx="14" cy="22" r="1.500" fill="${q}"/>`,
      kupa: `<path fill="none" stroke="${p}" stroke-width="3" d="M17 8H9v7l9 8M43 8h8v7l-9 8"/><path fill="${p}" d="M16 3h28c0 14-4 22-11 24v5h9v11H18V32h9v-5C20 25 16 17 16 3z"/><path fill="${q}" d="m30 7 2 4 4.500.6-3.300 3 .8 4.400-4-2-4 2 .8-4.400-3.300-3 4.500-.6z"/>`,
      suti: `<path fill="none" stroke="${p}" stroke-width="5" stroke-linejoin="round" d="M30 41C7 26 9 7 20 6c6 0 10 6 10 6s4-6 10-6c11 1 13 20-10 35z"/><path fill="none" stroke="${q}" stroke-width="1.500" d="M30 41C7 26 9 7 20 6c6 0 10 6 10 6s4-6 10-6c11 1 13 20-10 35z"/>`,
      tarto: `<path stroke="${p}" stroke-width="3" d="m24 20-5-17M32 20V2M38 20l5-15"/><path fill="${p}" d="M13 18h34v26H13z"/><path fill="${q}" d="m30 22 8 19h-5l-1.500-4h-4L26 41h-5l8-19zm-.5 8-1.200 4h2.800z"/>`,
      labirintus: `<path fill="none" stroke="${p}" stroke-width="3" d="M11 4h38v38H11zM11 14h18M39 4v18H21v10M49 32H31v10M21 42v-3"/><circle cx="16" cy="9" r="3" fill="${q}" stroke="${p}"/>`
    });
    Object.assign(IK, {
      kaktusz: `<path fill="#c8643c" d="M18 31h24l-3 13H21z"/><rect x="23" y="8" width="14" height="24" rx="7" fill="#2e8b57"/><path stroke="#fff4e6" stroke-width="1" d="M27 13v17M30 11v19M33 13v17"/><circle cx="30" cy="7" r="4.500" fill="#e85d9e"/><circle cx="30" cy="7" r="1.600" fill="#f4c430"/>`,
      szulinap: `<path fill="#f3d9b1" d="M9 27h42v16H9zM18 16h24v12H18z"/><path fill="#e85d9e" d="M9 27h42v5c-3 4-5 0-7 0s-3 5-6 4-3-4-6-4-3 5-6 4-2-4-5-4-4 5-7 4-3-4-5-4zM18 16h24v4c-3 3-5 0-8 0s-4 3-6 3-4-3-6-3-3 1-4 0z"/><path stroke="#5b8def" stroke-width="2.500" d="M24 16V8M30 16V8M36 16V8"/><path fill="#f4a024" d="M24 2c2 3 2 5 0 5s-2-2 0-5zM30 2c2 3 2 5 0 5s-2-2 0-5zM36 2c2 3 2 5 0 5s-2-2 0-5z"/>`,
      raketa: `<path fill="#d11f3a" d="M22 27 11 44h11zM38 27l11 17H38z"/><path fill="#cfd3da" d="M21 17h18v24H21z"/><path fill="#d11f3a" d="M21 18C21 9 26 3 30 1c4 2 9 8 9 17z"/><circle cx="30" cy="23" r="4" fill="#5b8def" stroke="#6b7280" stroke-width="1.500"/><path fill="#6b7280" d="M25 41h10l2 4H23z"/>`,
      maci: `<g fill="#9a6a42"><circle cx="20" cy="8" r="5"/><circle cx="40" cy="8" r="5"/><circle cx="30" cy="16" r="12"/><ellipse cx="30" cy="36" rx="14" ry="9"/></g><ellipse cx="30" cy="20" rx="5.500" ry="4" fill="#e0c097"/><circle cx="25" cy="14" r="1.500" fill="#2b2b2b"/><circle cx="35" cy="14" r="1.500" fill="#2b2b2b"/><circle cx="30" cy="18.500" r="1.600" fill="#2b2b2b"/><path fill="#d11f3a" d="M30 42c-11-7-8-13-4-13 3 0 4 3 4 3s1-3 4-3c4 0 7 6-4 13z"/>`
    });
    Object.assign(IK, {
      pingvin: `<ellipse cx="30" cy="29" rx="14" ry="15.500" fill="#26303f"/><ellipse cx="30" cy="34" rx="9" ry="10" fill="#fff"/><circle cx="26" cy="21" r="4.500" fill="#fff"/><circle cx="34" cy="21" r="4.500" fill="#fff"/><circle cx="26.500" cy="21" r="1.500"/><circle cx="33.500" cy="21" r="1.500"/><path fill="#f4802a" d="M27 24h6l-3 3.500zM19 43h9v3h-9zM32 43h9v3h-9z"/><path fill="#d11f3a" d="M19 13C22 4 31 1 43 5c-4 1-4 4-3 8z"/><path fill="#fff" stroke="#c9ced6" stroke-width=".7" d="M18 12h24v4H18z"/><circle cx="44" cy="6" r="3" fill="#fff" stroke="#c9ced6" stroke-width=".7"/>`,
      vonat: `<path fill="#d11f3a" d="M2 30h20v8H2zM14 14h9v17h-9z"/><path fill="#2f6fde" d="M3 21h12v10H3z"/><path fill="#232323" d="M5 13h5v8H5zM13 11h11v4H13z"/><path fill="#2e9e4f" d="M25 30h15v8H25z"/><path fill="#f4802a" d="M43 30h15v8H43z"/><path fill="#f4c430" d="m32.500 14 6 16h-4l-1-3h-3l-1 3h-3zM46 14h8v4h-4v2h4v4h-4v2h4v4h-8z"/><g fill="#232323"><circle cx="7" cy="39" r="4"/><circle cx="18" cy="39" r="4"/><circle cx="29" cy="39" r="3.500"/><circle cx="37" cy="39" r="3.500"/><circle cx="47" cy="39" r="3.500"/><circle cx="55" cy="39" r="3.500"/></g>`,
      auto: `<path fill="#d11f3a" d="M3 35V25l12-3 9-11h19l9 11 5 3v10z"/><path fill="#2b3440" d="m19 22 7-8h6v8zM35 14h7l6 8H35z"/><g fill="#232323"><circle cx="16" cy="35" r="6.500"/><circle cx="45" cy="35" r="6.500"/></g><g fill="#c9ced6"><circle cx="16" cy="35" r="3"/><circle cx="45" cy="35" r="3"/></g>`,
      allat: `<path fill="#f0a04b" d="M17 18 18 3l9 6h6l9-6 1 15c0 8-6 12-13 12s-13-4-13-12zM18 44c0-10 5-14 12-14s12 4 12 14z"/><path fill="#d11f3a" d="M22 28h16v3H22z"/><circle cx="25" cy="17" r="2" fill="#232323"/><circle cx="35" cy="17" r="2" fill="#232323"/><path fill="#e0607e" d="M28 21h4l-2 2.500z"/>`,
      kastely: `<path fill="#e9d8e6" d="M12 24h36v18H12z"/><path fill="#f5e9f2" stroke="#cdb7c8" stroke-width=".7" d="M7 20h10v22H7zM43 20h10v22H43zM24 14h12v14H24z"/><path fill="#e85d9e" d="M5.500 20 12 8l6.500 12zM41.500 20 48 8l6.500 12zM22 14l8-13 8 13z"/><path fill="#8a5a36" d="M26 42v-7c0-5 8-5 8 0v7z"/>`,
      gomba: `<path fill="#f6e7cf" d="M21 24h18l1 19H20z"/><path fill="#d11f3a" d="M4 26C4 11 17 2 30 2s26 9 26 24c-8 3-44 3-52 0z"/><g fill="#fff"><circle cx="18" cy="17" r="4"/><circle cx="32" cy="10" r="4.500"/><circle cx="45" cy="18" r="3.500"/></g><path fill="#8a5a36" d="M26 43v-8c0-5 8-5 8 0v8z"/>`
    });
    if (CSOMAGIKON[b.forma]) return CSOMAGIKON[b.forma];
    if (IK[b.forma]) return `<svg viewBox="0 0 60 46" aria-hidden="true">${IK[b.forma]}</svg>`;
    if (modellek.has(b.forma)) return `<svg viewBox="0 0 60 46" aria-hidden="true"><path fill="${szinek[0]}" d="M30 3 52 14v18L30 43 8 32V14z"/><path fill="${szinek[1]}" d="M28 13h4v8h8v4h-8v8h-4v-8h-8v-4h8z"/></svg>`;
    const f = formak(m, b); if (!f) return ''; const sz = (alap, nev) => szine(b, szinek)({nev, db: 0, alap});
    const d = doboz(f.talp);
    return `<svg viewBox="${d.x0 - 1} ${-d.y1 - 1} ${d.x1 - d.x0 + 2} ${d.y1 - d.y0 + 2}" aria-hidden="true"><path fill="${sz(0, 'Talp')}" fill-rule="evenodd" d="${utD(f.talp)}"/>${f.felso.map(q => `<path fill="${sz(1, q.nev)}" fill-rule="evenodd" d="${utD(q.u)}"/>`).join('')}</svg>`;
  }

  // --- kihúzás zárt testté ---
  function test(utak, z0, z1) {
    const fa = new CL.PolyTree(), c = new CL.Clipper();
    c.StrictlySimple = true;
    c.AddPaths(utak, CL.PolyType.ptSubject, true);
    c.Execute(CL.ClipType.ctUnion, fa, NZ, NZ);
    const V = [], T = [], r = [];
    for (const e of CL.JS.PolyTreeToExPolygons(fa)) {
      const a0 = T.length / 3;
      const gy = [e.outer, ...e.holes].map((p, i) => { const q = p.map(v => new THREE.Vector2(v.X / S, v.Y / S)); return (THREE.ShapeUtils.area(q) > 0) === (i === 0) ? q : q.reverse(); });
      const n0 = V.length / 3, sik = gy.flat(), n = sik.length;
      for (const z of [z0, z1]) for (const v of sik) V.push(v.x, v.y, z);
      // Ezredmilliméteres elmozdítás csak a háromszögeléshez: így az egy egyenesbe eső pontok sem maradnak ki, a test zárt lesz.
      let m = 7; const zaj = () => ((m = m * 16807 % 2147483647) / 2147483647 - .5) * .0008;
      const gyZ = gy.map(g => g.map(v => new THREE.Vector2(v.x + zaj(), v.y + zaj()))), sikZ = gyZ.flat();
      for (let [a, b, c] of THREE.ShapeUtils.triangulateShape(gyZ[0], gyZ.slice(1))) {
        const A = sikZ[a], B = sikZ[b], C = sikZ[c];
        if ((B.x - A.x) * (C.y - A.y) - (B.y - A.y) * (C.x - A.x) < 0) [b, c] = [c, b];
        T.push(n0 + n + a, n0 + n + b, n0 + n + c, n0 + a, n0 + c, n0 + b);
      }
      let i0 = n0;
      for (const g of gy) { for (let i = 0; i < g.length; i++) { const a = i0 + i, b = i0 + (i + 1) % g.length; T.push(a, b, b + n, a, b + n, a + n); } i0 += g.length; }
      r.push({a: a0, b: T.length / 3, nev: '', db: r.length});
    }
    return {V, T, r};
  }
  const TERF = new WeakMap();
  function terfogat(h, t0 = 0, t1 = h.T.length) {
    const {V, T} = h, egesz = t0 === 0 && t1 === T.length, e = egesz && T.length > 60000 && TERF.get(h); if (e && e.n === T.length) return e.v;
    let s = 0;
    for (let i = t0; i < t1; i += 3) {
      const a = T[i] * 3, b = T[i+1] * 3, c = T[i+2] * 3;
      s += V[a] * (V[b+1] * V[c+2] - V[b+2] * V[c+1]) - V[a+1] * (V[b] * V[c+2] - V[b+2] * V[c]) + V[a+2] * (V[b] * V[c+1] - V[b+1] * V[c]);
    }
    s = Math.abs(s) / 6; if (egesz && T.length > 60000) TERF.set(h, {n: T.length, v: s}); return s;
  }
  const osszefuz = (a, b) => ({V: a.V.concat(b.V), T: a.T.concat(b.T.map(i => i + a.V.length / 3)), r: rr(a).concat(rr(b).map(q => ({...q, a: q.a + a.T.length / 3, b: q.b + a.T.length / 3})))});
  const alapoz = (talp, felso) => { talp.r = rr(talp).map(q => ({...q, nev: q.nev || 'Talp', alap: 0})); felso.r = rr(felso).map(q => ({...q, nev: q.nev || 'Felirat', alap: 1})); };
  // Egy rész színe: külön darab > egész rész > az ajándék gyári színe > a két alapszín
  const HEX = /^#[0-9a-f]{6}$/i;
  function szine(b, alapok) { const t = termek(b.forma), m = b.szin || {}, jo = c => typeof c === 'string' && HEX.test(c) ? c : ''; return q => jo(m[q.nev + '#' + q.db]) || jo(m[q.nev]) || jo(q.szin) || t.stilSzin?.[b.stil || t.alap.stil]?.[q.nev] || (Array.isArray(t.szinek?.[q.nev]) ? t.szinek[q.nev][Math.max(0, q.db) % t.szinek[q.nev].length] : t.szinek?.[q.nev]) || jo(alapok[q.alap]) || '#cccccc'; }
  // ---------- saját, kész modellek (STL, 3MF, OBJ) ----------
  const modellek = new Map();                // azonosító → {V, T, r, nev, sz, m, v}
  const HATAR = 900000;                      // legtöbb háromszög
  // Különálló, nevesített testek egy modellé: a bal első alsó sarok az origó
  function modellba(testek, nev) {
    const V = [], T = [], r = [], db = new Map();
    for (const t of testek) {
      if (!t.T.length) continue;
      const o = V.length / 3, a = T.length / 3; for (const q of t.V) V.push(q);
      const i = db.get(t.nev) || 0; db.set(t.nev, i + 1);
      if (t.r) for (const e of t.r) r.push({a: e.a + a, b: e.b + a, nev: t.nev, db: r.length, alap: 0, szin: e.szin}); else r.push({a, b: a + t.T.length / 3, nev: t.nev, db: i, alap: 0, szin: t.szin});
      for (const q of t.T) T.push(q + o);
    }
    if (!T.length) throw Error('rossz'); if (T.length / 3 > HATAR) throw Error('nagy');
    return keretbe({V, T, r, nev});
  }
  function keretbe(m) {
    const a = [1/0, 1/0, 1/0], z = [-1/0, -1/0, -1/0], V = m.V;
    for (let i = 0; i < V.length; i++) { const j = i % 3; if (V[i] < a[j]) a[j] = V[i]; if (V[i] > z[j]) z[j] = V[i]; }
    if (![...a, ...z].every(isFinite)) throw Error('rossz');
    for (let i = 0; i < V.length; i++) V[i] = +(V[i] - a[i % 3]).toFixed(4);
    return Object.assign(m, {sz: z[0] - a[0], m: z[1] - a[1], v: z[2] - a[2]});
  }
  // Háromszöglista (9 szám/háromszög) → összevont csúcsok, különálló testekre bontva
  function haromszogekbol(P, nev) {
    const V = [], T = [], M = new Map();
    for (let i = 0; i < P.length; i += 9) {
      const h = [0, 3, 6].map(j => { const x = +P[i+j].toFixed(4), y = +P[i+j+1].toFixed(4), z = +P[i+j+2].toFixed(4), k = x + ',' + y + ',' + z; let q = M.get(k); if (q === undefined) { q = V.length / 3; M.set(k, q); V.push(x, y, z); } return q; });
      if (h[0] !== h[1] && h[1] !== h[2] && h[0] !== h[2]) T.push(...h);
    }
    return szetvalogat({V, T, nev});
  }
  function szetvalogat(t) {
    const {V, T} = t, sz = new Int32Array(V.length / 3).map((_, i) => i), gy = i => { while (sz[i] !== i) i = sz[i] = sz[sz[i]]; return i; };
    for (let i = 0; i < T.length; i += 3) { const a = gy(T[i]); sz[gy(T[i+1])] = a; sz[gy(T[i+2])] = a; }
    const cs = new Map(); for (let i = 0; i < T.length; i += 3) { const k = gy(T[i]); let l = cs.get(k); if (!l) cs.set(k, l = []); l.push(T[i], T[i+1], T[i+2]); }
    if (cs.size > 1 && cs.size <= 300) { t.r = []; let k = 0; for (const l of cs.values()) { t.r.push({a: k / 3, b: (k + l.length) / 3, szin: t.szin}); for (const q of l) T[k++] = q; } }
    return t;
  }
  function stlOlvas(buf) {
    const d = new DataView(buf), n = buf.byteLength > 84 ? d.getUint32(80, true) : 0, P = [];
    if (n && buf.byteLength >= 84 + n * 50 && buf.byteLength < 84 + n * 50 + 4096) { if (n > HATAR) throw Error('nagy'); for (let i = 0; i < n; i++) for (let j = 0; j < 9; j++) P.push(d.getFloat32(84 + i * 50 + 12 + j * 4, true)); }
    else for (const m of new TextDecoder().decode(buf).matchAll(/vertex\s+(\S+)\s+(\S+)\s+(\S+)/g)) P.push(+m[1], +m[2], +m[3]);
    if (P.length < 36 || P.length % 9 || P.some(x => !isFinite(x))) throw Error('rossz');
    return [haromszogekbol(P, 'Modell')];
  }
  function objOlvas(buf) {
    const V = [], t = []; let most = null;
    const uj = nev => { most = {nev: nev || 'Modell', P: []}; t.push(most); };
    for (const sor of new TextDecoder().decode(buf).split('\n')) {
      const q = sor.trim().split(/\s+/);
      if (q[0] === 'v') V.push([+q[1], +q[2], +q[3]]);
      else if (q[0] === 'o' || q[0] === 'g' || q[0] === 'usemtl') uj(q.slice(1).join(' '));
      else if (q[0] === 'f') { if (!most) uj(); const f = q.slice(1).map(e => { const i = parseInt(e, 10); return V[i < 0 ? V.length + i : i - 1]; }); if (f.some(e => !e)) throw Error('rossz'); for (let i = 1; i + 1 < f.length; i++) most.P.push(...f[0], ...f[i], ...f[i+1]); }
    }
    return t.filter(q => q.P.length).map(q => haromszogekbol(q.P, q.nev));
  }
  // Bambu-festés egy háromszögön: a legnagyobb rész színe (0 = a test saját színe)
  function festesFo(s) {
    let i = s.length - 1; const suly = {}; const olvas = () => i < 0 ? 0 : parseInt(s[i--], 16) || 0;
    const lep = w => { const n = olvas(), o = n & 3; if (!o) { let a = n >> 2; if (a === 3) { a = olvas(); a = a === 15 ? 18 : a + 3; } suly[a] = (suly[a] || 0) + w; } else for (let j = 0; j <= o; j++) lep(w / (o + 1)); };
    lep(1); return +Object.keys(suly).reduce((a, b) => suly[b] > suly[a] ? b : a);
  }
  async function haromMfOlvas(buf) {
    const z = await JSZip.loadAsync(buf), xml = s => new DOMParser().parseFromString(s, 'text/xml'), attr = (e, n) => { for (const a of e.attributes) if (a.localName === n) return a.value; return null; };
    const fo = Object.keys(z.files).find(n => /^\/?3D\/[^/]*\.model$/i.test(n)); if (!fo) throw Error('rossz');
    const lapok = {}, lap = async ut => { ut = ut.replace(/^\//, ''); if (!lapok[ut]) { const f = z.file(ut) || z.file('/' + ut); if (!f) throw Error('rossz'); const d = xml(await f.async('string')), o = {}, sz = {}; for (const e of d.getElementsByTagNameNS('*', 'object')) o[e.getAttribute('id')] = e; for (const g of [...d.getElementsByTagNameNS('*', 'basematerials')]) sz[g.getAttribute('id')] = [...g.children].map(q => q.getAttribute('displaycolor')); for (const g of [...d.getElementsByTagNameNS('*', 'colorgroup')]) sz[g.getAttribute('id')] = [...g.children].map(q => q.getAttribute('color')); lapok[ut] = {d, o, sz, ut}; } return lapok[ut]; };
    // Bambu Studio: filamentszínek, és melyik rész melyik filament
    let filament = [], resz = {}; try { const f = z.file('Metadata/project_settings.config'); if (f) filament = JSON.parse(await f.async('string')).filament_colour || []; } catch (e) {}
    try { const f = z.file('Metadata/model_settings.config'); if (f) for (const o of xml(await f.async('string')).getElementsByTagName('object')) { const m = (e, k) => [...e.children].find(q => q.tagName === 'metadata' && q.getAttribute('key') === k)?.getAttribute('value'); const oi = o.getAttribute('id'); resz[oi] = {nev: m(o, 'name'), ex: +m(o, 'extruder') || 1, p: {}}; for (const p of o.getElementsByTagName('part')) resz[oi].p[p.getAttribute('id')] = {nev: m(p, 'name'), ex: +m(p, 'extruder') || resz[oi].ex, tip: p.getAttribute('subtype')}; } } catch (e) {}
    const hex = c => { const m = /^#?([0-9a-f]{6})/i.exec(c || ''); return m ? '#' + m[1].toLowerCase() : undefined; };
    const I = [1,0,0,0,1,0,0,0,1,0,0,0], mx = s => { const q = (s || '').trim().split(/\s+/).map(Number); return q.length === 12 && q.every(isFinite) ? q : I; };
    const szor = (a, b) => { const k = []; for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) k.push(a[i*3] * b[j] + a[i*3+1] * b[3+j] + a[i*3+2] * b[6+j] + (i === 3 ? b[9+j] : 0)); return k; };
    const L = await lap(fo), k = {micron: .001, centimeter: 10, inch: 25.4, foot: 304.8, meter: 1000}[L.d.documentElement.getAttribute('unit')] || 1, ki = []; let ossz = 0;
    const bejar = async (l, id, m, gyoker, nev) => {
      const o = l.o[id]; if (!o) return; const h = [...o.children].find(q => q.localName === 'mesh'), info = resz[gyoker], pi = info?.p[id];
      if (pi && pi.tip && pi.tip !== 'normal_part') return;          // módosító, támaszjelölő
      if (h) {
        const V = [], T = [], fc = []; for (const e of h.getElementsByTagNameNS('*', 'vertex')) { const x = +e.getAttribute('x') * k, y = +e.getAttribute('y') * k, q = +e.getAttribute('z') * k; V.push(x*m[0] + y*m[3] + q*m[6] + m[9]*k, x*m[1] + y*m[4] + q*m[7] + m[10]*k, x*m[2] + y*m[5] + q*m[8] + m[11]*k); }
        const op = o.getAttribute('pid'), oi = +o.getAttribute('pindex') || 0, alap = hex(filament[(pi?.ex || info?.ex || 0) - 1]) || hex(l.sz[op]?.[oi]);
        for (const e of h.getElementsByTagNameNS('*', 'triangle')) { T.push(+e.getAttribute('v1'), +e.getAttribute('v2'), +e.getAttribute('v3')); const f = attr(e, 'paint_color') || attr(e, 'mmu_segmentation'); let c = alap; if (f && filament.length) { const n = festesFo(f); if (n) c = hex(filament[n - 1]) || alap; } else if (e.getAttribute('p1') !== null) c = hex(l.sz[e.getAttribute('pid') || op]?.[+e.getAttribute('p1')]) || alap; fc.push(c); }
        if ((ossz += T.length / 3) > HATAR) throw Error('nagy'); if (T.some(q => !(q >= 0 && q < V.length / 3))) throw Error('rossz');
        const n = (pi?.nev || o.getAttribute('name') || nev || 'Rész').replace(/\.(stl|3mf|obj|step|stp)$/i, ''), szinek = [...new Set(fc)];
        if (szinek.length < 2) ki.push(szetvalogat({V, T, nev: n, szin: szinek[0]}));
        else szinek.forEach((c, i) => { const t = []; fc.forEach((q, j) => { if (q === c) t.push(T[j*3], T[j*3+1], T[j*3+2]); }); const uj = new Map(), W = [], U = t.map(q => { let e = uj.get(q); if (e === undefined) { e = W.length / 3; uj.set(q, e); W.push(V[q*3], V[q*3+1], V[q*3+2]); } return e; }); ki.push({V: W, T: U, nev: `${n} (${i + 1}. szín)`, szin: c}); });
      }
      for (const e of o.getElementsByTagNameNS('*', 'component')) { const p = attr(e, 'path'); await bejar(p ? await lap(p) : l, e.getAttribute('objectid'), szor(mx(e.getAttribute('transform')), m), gyoker, o.getAttribute('name') || nev); }
    };
    for (const e of L.d.getElementsByTagNameNS('*', 'item')) if (e.getAttribute('printable') !== '0') { const p = attr(e, 'path'); await bejar(p ? await lap(p) : L, e.getAttribute('objectid'), mx(e.getAttribute('transform')), e.getAttribute('objectid')); }
    if (!ki.length) throw Error('rossz'); return ki;
  }
  async function modellOlvas(buf, fajl) {
    const k = fajl.split('.').pop().toLowerCase(), t = k === '3mf' ? await haromMfOlvas(buf) : k === 'obj' ? objOlvas(buf) : k === 'stl' ? stlOlvas(buf) : null;
    if (!t) throw Error('rossz'); return modellba(t, fajl);
  }
  function modellFelvesz(id, nev, m) {
    modellek.set(id, m); if (TERMEK.some(t => t.id === id)) return;
    TERMEK.push({id, nev, csoport: 'sajat', modell: true, rend: [[0, 1]], mezok: [['Név']], alap: {...KOZOS, jel: '', kar: 'nincs', magas: Math.min(60, Math.max(3, Math.round(Math.min(m.m * .3, m.sz / 5)))), betuV: 1.2}});
    CSOPORT.sajat.push(id);
  }
  function modellElvesz(id) { modellek.delete(id); const i = TERMEK.findIndex(t => t.id === id); if (i >= 0) TERMEK.splice(i, 1); CSOPORT.sajat = CSOPORT.sajat.filter(q => q !== id); }
  // Negyedfordulatok sorozata, például 'xxz'
  let allCache = {k: ''};
  function forditva(m, b) {
    const k = b.forma + '|' + (b.all || ''); if (!b.all) return m; if (allCache.k === k && allCache.a === m) return allCache.m;
    const V = m.V.slice(); for (const t of b.all) for (let i = 0; i < V.length; i += 3) { const x = V[i], y = V[i+1], z = V[i+2]; if (t === 'x') { V[i+1] = -z; V[i+2] = y; } else if (t === 'y') { V[i] = z; V[i+2] = -x; } else if (t === 'z') { V[i] = -y; V[i+1] = x; } }
    allCache = {k, a: m, m: keretbe({V, T: m.T, r: m.r, nev: m.nev})}; return allCache.m;
  }
  function felszin(modell, pontok) {         // a modell legfelső felülete a megadott pontokban
    const {V, T} = modell, n = pontok.length, X = Float64Array.from(pontok, p => p[0]), Y = Float64Array.from(pontok, p => p[1]), z = Array(n).fill(-1);
    let px0 = 1/0, px1 = -1/0, py0 = 1/0, py1 = -1/0; for (let j = 0; j < n; j++) { px0 = Math.min(px0, X[j]); px1 = Math.max(px1, X[j]); py0 = Math.min(py0, Y[j]); py1 = Math.max(py1, Y[j]); }
    for (let i = 0; i < T.length; i += 3) {
      const a = T[i] * 3, b = T[i+1] * 3, c = T[i+2] * 3, ax = V[a], bx = V[b], cx = V[c]; if ((ax < px0 && bx < px0 && cx < px0) || (ax > px1 && bx > px1 && cx > px1)) continue;
      const ay = V[a+1], by = V[b+1], cy = V[c+1]; if ((ay < py0 && by < py0 && cy < py0) || (ay > py1 && by > py1 && cy > py1)) continue;
      const D = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy); if (D < 1e-9 && D > -1e-9) continue;
      const x0 = Math.min(ax, bx, cx), x1 = Math.max(ax, bx, cx), y0 = Math.min(ay, by, cy), y1 = Math.max(ay, by, cy);
      for (let j = 0; j < n; j++) {
        const x = X[j], y = Y[j]; if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const u = ((by - cy) * (x - cx) + (cx - bx) * (y - cy)) / D, w = ((cy - ay) * (x - cx) + (ax - cx) * (y - cy)) / D; if (u < -1e-6 || w < -1e-6 || u + w > 1.000001) continue;
        z[j] = Math.max(z[j], u * V[a+2] + w * V[b+2] + (1 - u - w) * V[c+2]);
      }
    }
    return z;
  }
  function modellre(mezok, b) {
    const modell = forditva(modellek.get(b.forma), b), t = termek(b.forma), K = [.45, .5, 1];
    const alap = {nev: t.nev, talp: modell, felso: {V: [], T: [], r: []}, sz: modell.sz, m: modell.m, v: modell.v, talpV: 0, cm3: terfogat(modell) / 1000, hianyzik: [], vekony: false, darab: 1, kamera: K, nincsNev: true};
    if (b.felirat !== 'van') return alap;
    const bl = blokk([[mezok[0], 1, true]], b, b.magas, 'utan'); if (!bl.utak.length) return alap;
    const d = doboz(bl.utak), f = b.forg * Math.PI / 180, C = Math.cos(f), Z = Math.sin(f), kx = (d.x0 + d.x1) / 2 * S, ky = (d.y0 + d.y1) / 2 * S, ox = modell.sz * (.5 + b.px / 100) * S, oy = modell.m * (.5 + b.py / 100) * S;
    const forg = bl.utak.map(p => p.map(q => { const x = q.X - kx, y = q.Y - ky; return {X: Math.round(x * C - y * Z + ox), Y: Math.round(x * Z + y * C + oy)}; })), betu = CL.Clipper.CleanPolygons(egyesit(forg), .004 * S).filter(p => p.length > 2);
    const mind = betu.flat(), lep = Math.max(1, Math.floor(mind.length / 160)), z = felszin(modell, mind.filter((_, i) => i % lep === 0).map(q => [q.X / S, q.Y / S])), top = Math.max(0, ...z);
    const felso = sokbol(valogat(forg, bl.cimke).map(q => resz(test(q.u, top - .2, top + b.betuV), q.nev))); felso.r.forEach(q => q.alap = 1);
    return {...alap, nev: `${t.nev} ${mezok[0].trim()}`.trim(), felso, v: Math.max(modell.v, top + b.betuV), talpV: top, cm3: (terfogat(modell) + terfogat(felso)) / 1000, hianyzik: bl.hianyzik, nincsNev: false,
      vekony: kulsok(betu).some(p => !eltol([p], -.21).length), log: z.filter(q => q < top - .35).length / z.length > .04};
  }
  // ---------- később hozzáadott ajándékok (.ajandek csomag) ----------
  // def: {id, nev, csoport, mezok, csuszkak, van, alap, szinek, stilek, tipp, ikon}; epit(m, b, eszkoz) → eszkoz.kesz3d(…)
  function regisztral(def, epit) {
    if (!def || !/^[a-z0-9_-]{2,40}$/i.test(def.id || '') || typeof epit !== 'function') throw Error('Hibás sablon: hiányzik az azonosító vagy az építő függvény.');
    if (TERMEK.some(t => t.id === def.id && !t.csomag)) throw Error(`Már van beépített ajándék ezzel az azonosítóval: ${def.id}`);
    forras++; modellElvesz(def.id); const cs = CSOPORT[def.csoport] ? def.csoport : 'ter';
    TERMEK.push({mezok: [['Név']], csuszkak: {}, van: ['font', 'jel'], rend: [[0, 1]], ...def, csoport: cs, ter: true, csomag: true, alap: {...KOZOS, ...def.alap}});
    if (!CSOPORT[cs].includes(def.id)) CSOPORT[cs].push(def.id);
    TERBELI[def.id] = (m, b) => epit(m, b, ESZKOZ); if (def.ikon) CSOMAGIKON[def.id] = def.ikon;
  }
  const CSOMAGIKON = {};

  // ---------- térbeli ajándékok ----------
  const ures = {V: [], T: []};
  function rendez(h) {                       // kifelé néző lapok
    let v = 0; const {V, T} = h;
    for (let i = 0; i < T.length; i += 3) { const [a, b, c] = [T[i] * 3, T[i+1] * 3, T[i+2] * 3]; v += V[a] * (V[b+1] * V[c+2] - V[b+2] * V[c+1]) - V[a+1] * (V[b] * V[c+2] - V[b+2] * V[c]) + V[a+2] * (V[b] * V[c+1] - V[b+1] * V[c]); }
    if (v < 0) for (let i = 0; i < T.length; i += 3) [T[i+1], T[i+2]] = [T[i+2], T[i+1]];
    return h;
  }
  function igazit(...hk) {                   // közös eltolás: a legkisebb x és y nulla legyen
    let a = 1/0, b = 1/0, c = -1/0, d = -1/0, e = 0;
    for (const {V} of hk) for (let i = 0; i < V.length; i += 3) { a = Math.min(a, V[i]); c = Math.max(c, V[i]); b = Math.min(b, V[i+1]); d = Math.max(d, V[i+1]); e = Math.max(e, V[i+2]); }
    for (const {V} of hk) for (let i = 0; i < V.length; i += 3) { V[i] -= a; V[i+1] -= b; }
    return {sz: c - a, m: d - b, v: e};
  }
  const kesz3d = (nev, talp, felso, tobbi = {}) => { alapoz(talp, felso = {...felso}); if (tobbi.nezet) alapoz(tobbi.nezet.talp, tobbi.nezet.felso = {...tobbi.nezet.felso}); return {nev: nev.trim() || 'ajandek', talp, felso, ...igazit(talp, felso), talpV: 0, nincsValtas: true, cm3: (terfogat(talp) + (felso.T.length ? terfogat(felso) : 0)) / 1000, hianyzik: [], vekony: false, darab: 1, ...tobbi}; };
  // gyűrűkből álló test: kulso és belso soronként [z, [r0, r1, …]]
  function esztergal(kulso, belso) {
    const N = kulso[0][1].length, V = [], T = [];
    const sor = ([z, r, ford = 0]) => { const i = V.length / 3; r.forEach((q, j) => { const a = j / N * 2 * Math.PI - ford; V.push(q * Math.cos(a), q * Math.sin(a), z); }); return i; };
    const pont = z => { V.push(0, 0, z); return V.length / 3 - 1; };
    const szalag = (a, b) => { for (let j = 0; j < N; j++) { const k = (j + 1) % N; T.push(a + j, a + k, b + k, a + j, b + k, b + j); } };
    const lap = (a, c, fel) => { for (let j = 0; j < N; j++) { const k = (j + 1) % N; fel ? T.push(c, a + j, a + k) : T.push(c, a + k, a + j); } };
    const K = kulso.map(sor); lap(K[0], pont(kulso[0][0]), false);
    for (let i = 1; i < K.length; i++) szalag(K[i-1], K[i]);
    if (!belso) lap(K[K.length-1], pont(kulso[kulso.length-1][0]), true);
    else { const B = belso.map(sor); szalag(K[K.length-1], B[B.length-1]); for (let i = B.length - 1; i > 0; i--) szalag(B[i], B[i-1]); lap(B[0], pont(belso[0][0]), true); }
    return rendez({V, T});
  }
  // vízszintes metszet: a forma x-tartományai adott magasságban
  function savok(u, y) {
    const x = []; y = y * S + .5;
    for (const p of u) for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length]; if ((a.Y > y) !== (b.Y > y)) x.push((a.X + (y - a.Y) / (b.Y - a.Y) * (b.X - a.X)) / S); }
    x.sort((a, b) => a - b); const ki = []; for (let i = 0; i + 1 < x.length; i += 2) if (x[i+1] - x[i] > .01) ki.push([x[i], x[i+1]]);
    return ki;
  }

  // Betű teljes magasságra nyújtva, középre; a különálló ékezet vékony híddal kapcsolódik a betűhöz
  function teljes(u, H) {
        let d = doboz(u); u = u.map(p => p.map(q => ({X: Math.round(q.X - (d.x0 + d.x1) / 2 * S), Y: Math.round((q.Y - d.y0 * S) * H / (d.y1 - d.y0))})));
        for (let z = 0; z < 8; z++) {
          const k = kulsok(u); if (k.length < 2) break;
          const fo = k.reduce((a, q) => Math.abs(CL.Clipper.Area(q)) > Math.abs(CL.Clipper.Area(a)) ? q : a), mas = k.find(q => q !== fo);
          let jo = [1/0]; for (const p of mas) for (const q of fo) { const t = Math.hypot(p.X - q.X, p.Y - q.Y); if (t < jo[0]) jo = [t, p, q]; }
          const [t, p, q] = jo, L = t || 1, ex = (q.X - p.X) / L, ey = (q.Y - p.Y) / L, w = H * .055 * S, e = H * .05 * S;
          const hid = [[-1, -1], [-1, 1], [1, 1], [1, -1]].map(([i, j]) => { const o = i < 0 ? p : q; return {X: Math.round(o.X + i * ex * e - j * ey * w), Y: Math.round(o.Y + i * ey * e + j * ex * w)}; });
          u = egyesit(u, [CL.Clipper.Orientation(hid) ? hid : hid.reverse()]);
        }
        d = doboz(u); return {u, w: d.x1 - d.x0};
  }
  function kettos(m, b) {
    const H = b.magas, jel = vanJel(b.jel) ? b.jel : 'sziv', hianyzik = [], c = Math.SQRT1_2;
    const nevek = [m[0], m[1]].map(n => [...(n || '').normalize('NFC').toLocaleUpperCase('hu').replace(/\s+/g, '')]);
    if (!nevek[0].length || !nevek[1].length) return null;
    const hossz = Math.max(...nevek.map(n => n.length));
    const betuk = nevek.map(n => {
      const l = n.map(ch => { const q = sorUtak(b.font, ch, H); hianyzik.push(...q.hianyzik); return q.u; }).filter(u => u.length);
      while (l.length < hossz) l.push(jelUtak(jel, H));
      return l.map(u => teljes(u, H));
    });
    const V = [], T = [], z0 = b.talpV, dz = .4, n = Math.round(H / dz), br = []; let x = 0; const kozep = [];
    for (let i = 0; i < hossz; i++) {
      const [A, B] = [betuk[0][i], betuk[1][i]];
      if (i) { const [C, D] = [betuk[0][i-1], betuk[1][i-1]], g = H * .06; x += Math.max((A.w + C.w) / 2 + g, (B.w + D.w) / 2 + g, (A.w + B.w + C.w + D.w) / 4 + g * .7) / c; }
      kozep.push([x, (A.w + B.w) / 2 * c]); const tk = T.length / 3;
      const hasab = (ra, rb, za, zb) => {     // ra: alsó [a0,a1,b0,b1], rb: felső
        const k = V.length / 3;
        for (const [q, z] of [[ra, za], [rb, zb]]) for (const [e, f] of [[0, 2], [1, 2], [1, 3], [0, 3]]) V.push(x + (q[e] + q[f]) * c, (q[f] - q[e]) * c, z);
        T.push(k, k+2, k+1, k, k+3, k+2, k+4, k+5, k+6, k+4, k+6, k+7); for (let j = 0; j < 4; j++) { const l = (j + 1) % 4; T.push(k + j, k + l, k + 4 + l, k + j, k + 4 + l, k + 4 + j); }
      };
      const illik = (p, q) => p.length === q.length && p.every((e, j) => e[0] < q[j][1] && q[j][0] < e[1]);
      for (let j = 0; j < n; j++) {
        const ya = Math.max(.02, j * H / n), yb = Math.min(H - .02, (j + 1) * H / n); let a0 = savok(A.u, ya), a1 = savok(A.u, yb), b0 = savok(B.u, ya), b1 = savok(B.u, yb);
        if (!illik(a0, a1)) a0 = a1 = savok(A.u, (ya + yb) / 2); if (!illik(b0, b1)) b0 = b1 = savok(B.u, (ya + yb) / 2);
        a0.forEach((p, k) => b0.forEach((q, l) => hasab([...p, ...q], [...a1[k], ...b1[l]], z0 + j * H / n - (j ? .012 : .05), z0 + (j + 1) * H / n)));
      }
      br.push({a: tk, b: T.length / 3, nev: 'Betűk', db: i});
    }
    const e = H * .12, h = Math.max(...kozep.map(k => k[1])) + e * .6, x0 = -kozep[0][1] - e, x1 = x + kozep[hossz-1][1] + e, sug = Math.min(h, H * .2) - .1;
    const talp = test(eltol([tegla(x0 + sug, -h + sug, x1 - sug, h - sug)], sug), 0, z0);
    return kesz3d(m[0], talp, rendez({V, T, r: br}), {talpV: z0, nincsValtas: false, hianyzik, kamera: [-.72, .3, .72]});
  }

  let foto = null, hang = null;              // foto: {v, w, h} világosság; hang: hangerők 0..1
  function litofan(m, b) {
    if (!foto) return null;
    const W = b.meret, van = m[0].trim(), ker = 2.4, min = .8, max = Math.max(1.6, b.talpV), kepH = (W - (b.stil === 'a' ? 0 : 2 * ker)) * foto.h / foto.w;
    const sav = van ? Math.min(16, Math.max(8, W * .07)) : 0, H = kepH + sav + 2 * ker, lep = Math.max(.45, Math.sqrt(W * H / 42000)), kor = b.stil === 'a';
    const nx = Math.round(W / lep), ny = Math.round(H / lep), V = [], T = [], feny = [];
    let sz = null, hianyzik = [];
    if (van) { const q = sorUtak(b.font, van, 10), d = doboz(q.u.length ? q.u : [tegla(0, 0, 1, 1)]), k = Math.min((sav - 2) / (d.y1 - d.y0), W * (kor ? .45 : .9) / (d.x1 - d.x0)); hianyzik = q.hianyzik; sz = mozgat(q.u, W / 2 - (d.x0 + d.x1) / 2 * k, ker + sav / 2 - (d.y0 + d.y1) / 2 * k, k); }
    const fk = (x, y) => { x = Math.min(foto.w - 1.001, Math.max(0, x)); y = Math.min(foto.h - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, p = x - i, q = y - j, o = j * foto.w + i; return (foto.v[o] * (1 - p) + foto.v[o + 1] * p) * (1 - q) + (foto.v[o + foto.w] * (1 - p) + foto.v[o + foto.w + 1] * p) * q; };
    const n = kor ? nx : nx + 1, szog = kor ? 2 * Math.PI : 1.9, R = W / szog;
    const hely = (x, z, t) => { if (b.stil === 'c') V.push(x, -t, z); else { const a = (x - W / 2) / R; V.push((R + t) * Math.sin(a), -(R + t) * Math.cos(a), z); } };
    for (let j = 0; j <= ny; j++) {
      const z = j / ny * H, s2 = sz && z > ker && z < ker + sav ? savok(sz, z) : [];
      for (let i = 0; i < n; i++) {
        const x = i / nx * W; let L;
        if (z < ker || z > H - ker || (!kor && (x < ker || x > W - ker))) L = 0;
        else if (z < ker + sav) L = s2.some(([p, q]) => x >= p && x <= q) ? 0 : 1;
        else L = fk((kor ? x / W : (x - ker) / (W - 2 * ker)) * foto.w, (1 - (z - ker - sav) / kepH) * foto.h) / 255;
        hely(x, z, 0); hely(x, z, min + (max - min) * (1 - L)); feny.push(L, L);
      }
    }
    const I = (i, j, e) => (j * n + i % n) * 2 + e, negy = (a, b, c, d) => T.push(a, b, c, a, c, d);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { negy(I(i, j, 1), I(i+1, j, 1), I(i+1, j+1, 1), I(i, j+1, 1)); negy(I(i, j, 0), I(i, j+1, 0), I(i+1, j+1, 0), I(i+1, j, 0)); }
    for (let i = 0; i < nx; i++) { negy(I(i, 0, 0), I(i+1, 0, 0), I(i+1, 0, 1), I(i, 0, 1)); negy(I(i, ny, 1), I(i+1, ny, 1), I(i+1, ny, 0), I(i, ny, 0)); }
    if (!kor) for (let j = 0; j < ny; j++) { negy(I(0, j, 0), I(0, j, 1), I(0, j+1, 1), I(0, j+1, 0)); negy(I(nx, j, 1), I(nx, j, 0), I(nx, j+1, 0), I(nx, j+1, 1)); }
    return kesz3d(m[0], rendez({V, T}), ures, {feny, hianyzik, kamera: [0, .25, 1]});
  }

  function hangNevbol(nev) {                 // felvétel híján a névből számolt, ismételhető hullám
    let h = 7; for (const c of nev) h = (h * 31 + c.codePointAt(0)) % 99991;
    const vel = () => (h = (h * 16807 + 11) % 2147483647) / 2147483647, bet = [...nev.trim()].length || 3;
    return Array.from({length: 240}, (_, i) => { const t = i / 239, s = Math.abs(Math.sin(t * Math.PI * bet)) ** .7; return Math.min(1, (.12 + .88 * s * (.45 + .55 * vel())) * Math.sin(Math.PI * Math.min(1, t * 6 + .1) / 2) * Math.sin(Math.PI * Math.min(1, (1 - t) * 6 + .1) / 2)); });
  }
  function hullam(m, b) {
    const h = hang || hangNevbol(m[0] || 'nev'), W = b.meret, H = b.hossz;
    const ki = n => Array.from({length: n}, (_, i) => { let q = 0; for (let j = Math.floor(i * h.length / n); j < Math.max(Math.floor((i + 1) * h.length / n), Math.floor(i * h.length / n) + 1); j++) q = Math.max(q, h[Math.min(j, h.length - 1)]); return q; });
    if (b.stil === 'b') {                    // oszlop: a hangerő a sugár, felfelé halad az idő
      const M = Math.max(60, H * 2.4), R = Math.min(W / 2, M / 3), n = Math.round(M / .6), a = ki(90), rmin = Math.max(5, R * .28), kul = [[0, R], [4, R], [6, R * .8]]; let r = R * .8;
      for (let k = 1; k <= n; k++) { const z = 6 + k * .6, t = k / n * 89, i = Math.min(88, t | 0), cel = rmin + (R - rmin) * (a[i] + (a[i+1] - a[i]) * (t - i)); r = Math.min(cel, r + .6); r = Math.max(r, rmin); kul.push([z, r]); }
      // lefelé is legfeljebb enyhén essen, hogy ne legyen vékony perem
      for (let k = kul.length - 2; k > 2; k--) kul[k][1] = Math.max(kul[k][1], kul[k+1][1] - .6);
      return kesz3d(m[0], resz(esztergal(kul.map(([z, q]) => [z, Array(96).fill(q)])), 'Oszlop'), ures, {kamera: [.3, .35, 1]});
    }
    const db = Math.max(12, Math.min(60, Math.round((W - 8) / 3.6))), lep = (W - 8) / db, w = lep * .68, a = ki(db), mely = Math.max(12, H * .32), van = m[0].trim(), elol = van ? Math.max(12, W * .1) : 4, tv = 5;
    const talp = test(eltol([tegla(3, 3, W - 3, elol + mely + 1)], 3), 0, tv); let f = ures, hianyzik = [];
    a.forEach((q, i) => { const x = 4 + i * lep + (lep - w) / 2, sr = w * .45, u = eltol([tegla(x + sr, elol + sr, x + w - sr, elol + mely - sr)], sr); f = osszefuz(f, resz(test(u, tv - .05, tv + 2 + q * (H - tv - 2)), 'Hullám', i)); });
    if (van) { const q = sorUtak(b.font, van, 10); hianyzik = q.hianyzik; if (q.u.length) { const d = doboz(q.u), k = Math.min((elol - 4) / (d.y1 - d.y0), (W - 14) / (d.x1 - d.x0)); f = osszefuz(f, resz(test(mozgat(q.u, W / 2 - (d.x0 + d.x1) / 2 * k, 1 + elol / 2 - (d.y0 + d.y1) / 2 * k, k), tv - .05, tv + 1.2), 'Felirat')); } }
    return kesz3d(m[0], talp, f, {talpV: tv, nincsValtas: false, hianyzik, kamera: [.25, .55, 1]});
  }

  function vaza(m, b) {
    let h = 17 + b.valt * 7919; for (const c of m[0].trim().toLocaleLowerCase('hu') || 'nev') h = (h * 131 + c.codePointAt(0)) % 1000003;
    const vel = (a, c) => a + (c - a) * ((h = (h * 48271 + 7) % 2147483647) / 2147483647); for (let i = 0; i < 4; i++) vel(0, 1);
    const H = b.hossz, R = b.meret / 2, fal = Math.max(.8, b.talpV), K = Math.round(H / 1.2), szog = b.stil === 'b';
    const n = Math.round(vel(4, szog ? 8 : 11)), N = n * Math.round(216 / n / 2) * 2, cs = vel(.35, 1.1) * (vel(0, 1) < .5 ? -1 : 1) * Math.min(1.6, H / 100), mely = vel(.05, .12), al = vel(.62, .78), has = vel(.28, .55), nyak = vel(.5, .72), sz = vel(.72, .98), n2 = Math.round(vel(2, 4)), m2 = vel(0, .035);
    const pt = [[0, al], [has, 1], [Math.min(.86, has + vel(.28, .38)), nyak], [1, sz]];
    const prof = t => { let i = 0; while (i < 2 && t > pt[i+1][0]) i++; const [a, p] = pt[i], [c, q] = pt[i+1], u = Math.min(1, Math.max(0, (t - a) / (c - a))), s = (1 - Math.cos(u * Math.PI)) / 2; return p + (q - p) * s; };
    const kul = []; let elozo = null;
    for (let k = 0; k <= K; k++) {
      const t = k / K, dz = H / K, sor = Array.from({length: N}, (_, j) => {
        const a = j / N * 2 * Math.PI; let f;        // a sor együtt fordul a csavarással, így az élek simák
        if (szog) { const e = 2 * Math.PI / n, q = (a + 1e-9) % e - e / 2; f = Math.cos(Math.PI / n) / Math.cos(q); f = f * .97 + .03; } else f = 1 - mely + mely * Math.cos(n * a);
        return R * prof(t) * f * (1 + m2 * Math.cos(n2 * (a - cs * t) - 3 * t));
      });
      if (elozo) for (let j = 0; j < N; j++) sor[j] = Math.min(sor[j], elozo[j] + dz * .95);   // 45 foknál laposabb túlnyúlás nincs
      kul.push([t * H, elozo = sor, cs * t]);
    }
    const alj = Math.max(1.6, fal), bel = kul.filter(([z]) => z > alj + .3).map(([z, q, f]) => [z, q.map(e => e - fal), f]); bel.unshift([alj, bel[0][1], bel[0][2]]);
    return kesz3d(m[0], resz(esztergal(kul, bel), 'Váza'), ures, {kamera: [.3, .4, 1]});
  }

  function dobozka(m, b) {
    const t = {alak: 'kerek'}, a = alakzat(t, b), u = kulsok(egyesit(a.u)), H = b.hossz, fal = 2, bl = blokk([[m[0], 1, true]], b, 10, 'fole');
    const ures0 = !bl.utak.length, d = ures0 ? null : doboz(bl.utak), k = ures0 ? 1 : Math.min(a.w / (d.x1 - d.x0), a.h / (d.y1 - d.y0));
    const nev = ures0 ? [] : egyesit(mozgat(bl.utak, a.x - (d.x0 + d.x1) / 2 * k, a.y - (d.y0 + d.y1) / 2 * k, k));
    const tukor = p => p.map(q => q.map(e => ({X: -e.X, Y: e.Y})).reverse());
    const alja = resz(osszefuz(test(u, 0, 2), test(kivon(u, eltol(u, -fal)), 1.95, H)), 'Doboz', 0), festett = Object.keys(b.szin || {}).some(q => ['Felirat', 'Jel'].includes(q.split('#')[0])), nevR = ures0 ? [] : valogat(mozgat(bl.utak, a.x - (d.x0 + d.x1) / 2 * k, a.y - (d.y0 + d.y1) / 2 * k, k), bl.cimke);
    const perem = kivon(eltol(u, -fal - .25), eltol(u, -fal - 1.85)), mely = 1;
    // fedél nyomtatási helyzetben: a tető lefelé, a név tükrözve bemélyítve, a perem felfelé
    const fedel = (f, z) => { const g = f ? x => x : tukor; return f ? [test(u, z, z + 1.65), test(kivon(u, nev), z + 1.6, z + 2.6), test(perem, z - 4.5, z + .05)] : [test(kivon(g(u), g(nev)), 0, mely), test(g(u), mely - .05, 2.6), test(g(perem), 2.55, 7.1)]; };
    const du = doboz(u), el = du.x1 - du.x0 + 6, tol = (h, x, y) => { for (let i = 0; i < h.V.length; i += 3) { h.V[i] += x; h.V[i+1] += y; } return h; };
    const talp = osszefuz(alja, tol(resz(fedel(false).reduce(osszefuz), 'Fedél', 0), el, 0)), betet = festett ? tol(sokbol(nevR.map(q => resz(test(tukor(q.u), 0, mely + .02), q.nev))), el, 0) : ures;   // színes név: kitölti a mélyedést
    // nézet: a doboz, mögötte-fölötte a kicsit felemelt fedél, névvel felfelé
    const n0 = resz(osszefuz(test(u, 0, 2), test(kivon(u, eltol(u, -fal)), 1.95, H)), 'Doboz', 0), n1 = resz(fedel(true, H + 14).reduce(osszefuz), 'Fedél', 0), n2 = nev.length ? sokbol(nevR.map(q => resz(test(eltol(q.u, -.02), H + 15.5, festett ? H + 16.62 : H + 15.75), q.nev))) : ures, meret = igazit(n0, n1, n2);
    return kesz3d(m[0], talp, betet, {nezet: {talp: osszefuz(n0, n1), felso: n2, ...meret}, hianyzik: bl.hianyzik, vekony: nev.length > 0 && kulsok(nev).some(p => !eltol([p], -.21).length), kamera: [.15, .95, 1]});
  }
  // gyűrű forgatással, fenék nélkül; kulso és belso ugyanaz a [z, sugarak] forma
  function gyuru(kulso, belso) {
    const N = kulso[0][1].length, V = [], T = [], sor = ([z, r]) => { const i = V.length / 3; r.forEach((q, j) => { const a = j / N * 2 * Math.PI; V.push(q * Math.cos(a), q * Math.sin(a), z); }); return i; };
    const ut = [...kulso, ...belso.slice().reverse()].map(sor);
    ut.forEach((a, i) => { const b = ut[(i + 1) % ut.length]; for (let j = 0; j < N; j++) { const k = (j + 1) % N; T.push(a + j, a + k, b + k, a + j, b + k, b + j); } });
    return rendez({V, T});
  }
  const korsor = (r, N = 120) => Array(N).fill(r);
  // Síkforma (x: ív mentén, y: magasság) hengerpalástra hajlítva, r0 és r1 sugár között. L: a teljes kerület.
  function palast(u, L, r0, r1, z0, elol = 0) {      // elol: ez a pont kerül szembe
    const V = [], T = [], d = doboz(u), n = Math.max(1, Math.round((d.y1 - d.y0) / .4)), H = d.y1 - d.y0, illik = (p, q) => p.length === q.length && p.every((e, j) => e[0] < q[j][1] && q[j][0] < e[1]);
    for (let j = 0; j < n; j++) {
      const ya = d.y0 + Math.max(.01, j * H / n), yb = d.y0 + Math.min(H - .01, (j + 1) * H / n); let a = savok(u, ya), c = savok(u, yb);
      if (!illik(a, c)) a = c = savok(u, (ya + yb) / 2);
      a.forEach((p, i) => {
        const q = c[i], m = Math.max(1, Math.ceil((Math.max(p[1], q[1]) - Math.min(p[0], q[0])) / L * 90)), k = V.length / 3;
        for (let e = 0; e <= m; e++) for (const [w, z] of [[p, z0 + d.y0 + j * H / n - .012], [q, z0 + d.y0 + (j + 1) * H / n]]) { const f = (w[0] + (w[1] - w[0]) * e / m - elol) / L * 2 * Math.PI; for (const R of [r0, r1]) V.push(R * Math.sin(f), -R * Math.cos(f), z); }
        const lap = (a, b, c, d) => T.push(k + a, k + b, k + c, k + a, k + c, k + d);   // sorrend szeletenként: lent-belső, lent-külső, fent-belső, fent-külső
        for (let e = 0; e < m; e++) { const o = e * 4, t = o + 4; lap(o + 1, t + 1, t + 3, o + 3); lap(o, o + 2, t + 2, t); lap(o + 2, o + 3, t + 3, t + 2); lap(o, t, t + 1, o + 1); }
        lap(0, 1, 3, 2); const o = m * 4; lap(o, o + 2, o + 3, o + 1);
      });
    }
    return {V, T};
  }
  const darabok = u => { const fa = new CL.PolyTree(), c = new CL.Clipper(); c.AddPaths(u, CL.PolyType.ptSubject, true); c.Execute(CL.ClipType.ctUnion, fa, NZ, NZ); return CL.JS.PolyTreeToExPolygons(fa).map(e => [e.outer, ...e.holes]); };
  const palastok = (u, nev, ...m) => sokbol(darabok(u).map((q, i) => resz(palast(q, ...m), nev, i)));
  const korpalast = (k, ...m) => k.u.length ? sokbol(k.reszek.map(q => palastok(q.u, q.nev, ...m))) : {V: [], T: []};
  // Név a henger köré: annyiszor ismételve, ahányszor kényelmesen kifér
  function korbe(nev, b, L, h, y, resz = .9) {
    const bl = blokk(Array.isArray(nev) ? nev : [[nev, 1, true]], b, 10, 'utan'); if (!bl.utak.length) return {u: [], hianyzik: bl.hianyzik};
    const d = doboz(bl.utak), k = Math.min(h / (d.y1 - d.y0), L * resz / (d.x1 - d.x0)), w = (d.x1 - d.x0) * k, db = Math.max(1, Math.min(6, Math.floor(L / (w + h * .8)))), ki = [], cimke = [];
    for (let i = 0; i < db; i++) cimke.push(...bl.cimke), ki.push(...mozgat(bl.utak, L * (i + .5) / db - (d.x0 + d.x1) / 2 * k, y - (d.y0 + d.y1) / 2 * k, k));
    return {u: egyesit(ki), reszek: valogat(ki, cimke), hianyzik: bl.hianyzik, elol: L * .5 / db};
  }
  const mozdit = (h, f) => { const V = h.V.slice(); for (let i = 0; i < V.length; i += 3) { const [x, y, z] = f(V[i], V[i+1], V[i+2]); V[i] = x; V[i+1] = y; V[i+2] = z; } return {V, T: h.T.slice(), r: h.r}; };

  function koszoru(m, b, fenek) {
    const R = b.meret / 2, H = b.hossz, t = Math.max(1.6, Math.min(b.talpV, R * .3)), also = fenek ? 5 : 3, felso = 3, h = H - also - felso + .8, L = 2 * Math.PI * R, hianyzik = [];
    const nev = [...m[0].normalize('NFC').toLocaleUpperCase('hu').trim()]; if (!nev.length || h < 6) return null;
    const l = nev.map(c => { if (c === ' ') return {w: h * .2}; const q = sorUtak(b.font, c, h); hianyzik.push(...q.hianyzik); return q.u.length ? teljes(q.u, h) : null; }).filter(Boolean);
    if (!l.some(q => q.u)) return null;
    if (vanJel(b.jel)) l.push({...teljes(jelUtak(b.jel, h), h), jel: true});
    const res = h * .09, egy = l.reduce((a, q) => a + q.w + res, 0), db = Math.max(1, Math.round(L / egy)), k = L / (db * egy); let x = 0; const u = [], uj = [];
    for (let i = 0; i < db; i++) for (const q of l) { const w = (q.w + res) * k; if (q.u) (q.jel ? uj : u).push(...q.u.map(p => p.map(v => ({X: Math.round((x + w / 2) * S + v.X * k), Y: v.Y})))); x += w; }
    const nevW = l.slice(0, nev.length).reduce((a, q) => a + q.w + res, 0) * k, betu = sokbol([palastok(egyesit(u), 'Betűk', L, R - t, R, also - .4, nevW / 2), ...(uj.length ? [palastok(egyesit(uj), 'Jel', L, R - t, R, also - .4, nevW / 2)] : [])]), kr = (a, z) => gyuru([[a, korsor(R + .4)], [z, korsor(R + .4)]], [[a, korsor(R - t - .4)], [z, korsor(R - t - .4)]]);
    let talp = kr(0, also); if (fenek) talp = osszefuz(talp, test([kor(0, 0, R - t)], 0, 2)); resz(talp, 'Alsó gyűrű', 0);
    return kesz3d(m[0], osszefuz(talp, resz(kr(H - felso, H), 'Felső gyűrű')), betu, {hianyzik, kamera: [0, .45, 1], szuk: k < .55});
  }

  function giro(m, b) {
    const R = b.meret / 2, h = Math.max(5, b.meret * .11), c = .4, rc = R * .4, n = 3, w = (R - rc - n * c) / n, sorok = 10;
    const gomb = (q, hen) => Array.from({length: sorok + 1}, (_, i) => { const z = -h + 2 * h * i / sorok; return [z + h, korsor(hen ? q : Math.sqrt(q * q - z * z), 144)]; });
    const mag = resz(esztergal(gomb(rc)), 'Közép'), gy = []; let r = rc;
    for (let i = 0; i < n; i++) { gy.push(resz(gyuru(gomb(r + c + w, i === n - 1), gomb(r + c)), 'Gyűrűk', i)); r += c + w; }
    const elso = [...m[0].trim()][0], bl = vanJel(b.jel) ? jelUtak(b.jel, 10) : elso ? sorUtak(b.font, elso.toLocaleUpperCase('hu'), 10).u : []; let jel = ures;
    if (bl.length) { const d = doboz(bl), k = rc * 1.15 / Math.hypot(d.x1 - d.x0, d.y1 - d.y0) * 1.15; jel = test(egyesit(mozgat(bl, -(d.x0 + d.x1) / 2 * k, -(d.y0 + d.y1) / 2 * k, k)), 2 * h - .1, 2 * h + .8); resz(jel, 'Kezdőbetű', 0); }
    const L = 2 * Math.PI * R, k = korbe(m[0], {...b, jel: ''}, L, h * 1.15, h), nev = korpalast(k, L, R - .3, R + .8, 0);
    const felso = osszefuz(jel, nev), talp = [mag, ...gy].reduce(osszefuz);
    // nézet: a külső gyűrű áll, a többi elfordulva
    const all = R + .8, fordit = f => (x, y, z) => { z -= h; [y, z] = [-z, y]; [x, y] = [x * Math.cos(f) - y * Math.sin(f), x * Math.sin(f) + y * Math.cos(f)]; return [x, y, z + all]; }, F = [-.25, .95, -.7, 0];
    const nt = [mag, ...gy].map((q, i) => mozdit(q, fordit(F[i]))).reduce(osszefuz), nf = osszefuz(mozdit(jel, fordit(F[0])), mozdit(nev, fordit(0))), nm = igazit(nt, nf);
    return kesz3d(m[0], talp, felso, {nezet: {talp: nt, felso: nf, ...nm}, hianyzik: k.hianyzik, kamera: [.45, .35, 1]});
  }

  function lufi(m, b) {
    const bl = blokk([[m[0], 1, true]], b, b.magas, 'utan'); if (!bl.utak.length) return null;
    const mgr = b.magas * .045, H = Math.max(4, b.talpV); let u = eltol(egyesit(bl.utak), mgr);
    for (let i = 0; i < 30; i++) {           // különálló betűk, ékezetek összekötése
      const k = kulsok(u); if (k.length < 2) break; let jo = [1/0]; const p0 = k[0];
      for (const q of k.slice(1)) for (const p of p0) for (const e of q) { const t = Math.hypot(p.X - e.X, p.Y - e.Y); if (t < jo[0]) jo = [t, p, e]; }
      const [t, p, q] = jo, ex = (q.X - p.X) / (t || 1), ey = (q.Y - p.Y) / (t || 1), w = b.magas * .07 * S, e = b.magas * .08 * S;
      const hid = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const o = i < 0 ? p : q; return {X: Math.round(o.X + i * ex * e - j * ey * w), Y: Math.round(o.Y + i * ey * e + j * ex * w)}; });
      u = egyesit(u, [CL.Clipper.Orientation(hid) ? hid : hid.reverse()]);
    }
    u = CL.Clipper.CleanPolygons(u, .02 * S).filter(p => p.length > 2);
    const tiszta = (q, t) => CL.Clipper.CleanPolygons(q, t * S).filter(p => p.length > 2);
    let lo = 0, fogy = tiszta(u, .06); for (let l = b.magas * .06; l > b.magas * .0015;) { const q = tiszta(eltol(fogy, -l, .06), .03); if (q.length) { fogy = q; lo += l; } else l /= 2; }   // apró lépésekben, mert egy nagy eltolás lassú
    const D = lo * .98, a0 = Math.min(1.4, H * .15), n = Math.round(H / .4); let ki = ures, elo = u, eld = 0;
    for (let i = 0; i < n; i++) {
      const z = (i + .5) * H / n, d = z < a0 ? .9 * (1 - z / a0) ** 1.5 : D * (1 - Math.sqrt(Math.max(0, 1 - ((z - a0) / (H - a0)) ** 2))), q = d <= .02 ? tiszta(u, .035) : z < a0 ? tiszta(eltol(u, -d, .05), .035) : d - eld < .02 ? elo : tiszta(eltol(elo, eld - d, .03), .02); if (z >= a0 && d > .02 && q !== elo) { elo = q; eld = d; }
      if (q.length) ki = {V: ki.V, T: ki.T, r: [...(ki.r || []), test(q, i * H / n - (i ? .015 : 0), (i + 1) * H / n)]};
    }
    const V = [], T = []; for (const q of ki.r) { const o = V.length / 3; for (const v of q.V) V.push(v); for (const t of q.T) T.push(t + o); }
    return kesz3d(m[0], resz({V, T}, 'Lufi'), ures, {hianyzik: bl.hianyzik, kamera: [.05, 1, .75], darab: kulsok(u).length});
  }

  // csavarmenet: 4 mm emelkedés, 1 mm mély, 45 fokos oldal; ugyanaz a függvény adja a nyakat és a kupakot
  const menet = (j, N, z) => { const f = j / N - z / 4, q = Math.abs(2 * (f - Math.floor(f)) - 1); return Math.min(1, Math.max(0, (q - .25) / .5)); };
  function csavaros(m, b, res) {
    const R = Math.max(b.meret, res ? 64 : 30) / 2, H = b.hossz, N = 144, rn = R - 2.6, rb = rn - 2, hez = .35, ny = 10, Hk = 14.5, lap = 3, kul = [[0, korsor(R - .8, N)], [.8, korsor(R, N)], [H, korsor(R, N)], [H, korsor(rn, N)]], sz = Array.from({length: N}, (_, j) => j);
    for (let z = .5; z <= ny + .01; z += .5) { const e = Math.min(1, (z - .4) / 1, (ny - z) / 1); kul.push([H + z, sz.map(j => rn + Math.max(0, e) * menet(j, N, z))]); }
    const test1 = resz(esztergal(kul, [[2.4, korsor(rb, N)], [H + ny, korsor(rb, N)]]), 'Test');
    const fog = sz.map(j => R - .5 + .5 * Math.cos(j / N * 2 * Math.PI * 24)), kk = [], kb = [], zz = [lap - .05]; for (let z = lap + .5; z < Hk - .1; z += .5) zz.push(z); zz.push(Hk);
    for (const z of zz) { const e = Math.max(0, Math.min(1, (z - lap) / 1)), ny2 = Math.max(0, (z - Hk + 1)); kk.push([z, fog]); kb.push([z, sz.map(j => Math.min(R - 1.2, rn + hez + (z <= lap ? 1 : 1 - e + e * menet(j, N, z)) + ny2 * .4))]); }
    const pal = [mm(sz.map(j => [fog[j] * Math.cos(j / N * 2 * Math.PI), fog[j] * Math.sin(j / N * 2 * Math.PI)]))];
    const kupak = resz(osszefuz(test(res ? kivon(pal, eltol([tegla(-16.5, -.5, 16.5, .5)], 1.5)) : pal, 0, lap), gyuru(kk, kb)), 'Kupak', 0);
    const L = 2 * Math.PI * R, k = korbe(m[0], b, L, Math.min(H * .42, 26), H * .5, .4), nev = korpalast(k, L, R - .3, R + .9, 0, k.elol);
    const talp = osszefuz(test1, mozdit(kupak, (x, y, z) => [x + 2 * R + 6, y, z])), nt = osszefuz(test1, mozdit(kupak, (x, y, z) => [x, -y, H + 8 + Hk - z])), nf = {V: nev.V.slice(), T: nev.T, r: nev.r}, nm = igazit(nt, nf);
    return kesz3d(m[0], talp, nev, {nezet: {talp: nt, felso: nf, ...nm}, hianyzik: k.hianyzik, kamera: [0, .4, 1]});
  }
  // Vastag, hajlított lap: f(u, v, oldal) adja a pontot, u és v 0..1, oldal 0 vagy 1
  function lemez(nu, nv, f) {
    const V = [], T = [], I = (i, j, e) => (j * (nu + 1) + i) * 2 + e, negy = (a, b, c, d) => T.push(a, b, c, a, c, d);
    for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) for (const e of [0, 1]) V.push(...f(i / nu, j / nv, e));
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { negy(I(i, j, 1), I(i+1, j, 1), I(i+1, j+1, 1), I(i, j+1, 1)); negy(I(i, j, 0), I(i, j+1, 0), I(i+1, j+1, 0), I(i+1, j, 0)); }
    for (let i = 0; i < nu; i++) { negy(I(i, 0, 0), I(i+1, 0, 0), I(i+1, 0, 1), I(i, 0, 1)); negy(I(i, nv, 1), I(i+1, nv, 1), I(i+1, nv, 0), I(i, nv, 0)); }
    for (let j = 0; j < nv; j++) { negy(I(0, j, 0), I(0, j, 1), I(0, j+1, 1), I(0, j+1, 0)); negy(I(nu, j, 1), I(nu, j, 0), I(nu, j+1, 0), I(nu, j+1, 1)); }
    return rendez({V, T});
  }
  const sokbol = l => { const V = [], T = [], r = []; for (const q of l) { const o = V.length / 3, t0 = T.length / 3; for (const e of rr(q)) r.push({...e, a: e.a + t0, b: e.b + t0}); for (const v of q.V) V.push(v); for (const t of q.T) T.push(t + o); } return {V, T, r}; };
  const veletlen = szoveg => { let h = 7; for (const c of szoveg) h = (h * 131 + c.codePointAt(0)) % 1000003; const f = () => (h = (h * 48271 + 11) % 2147483647) / 2147483647; f(); f(); f(); return f; };
  const kozepre = (u, w, h) => { const d = doboz(u), k = Math.min(w / (d.x1 - d.x0), h / (d.y1 - d.y0)); return mozgat(u, -(d.x0 + d.x1) / 2 * k, -(d.y0 + d.y1) / 2 * k, k); };
  const kezdo = (m, b) => { const c = [...m[0].trim()][0]; return c ? sorUtak(b.font, c.toLocaleUpperCase('hu'), 10).u : []; };

  function rozsa(m, b) {
    const k = b.meret / 62, Rc = 21 * k, H = b.hossz, szirom = [];
    const {talp, nev, hianyzik} = cserep(m, b, Rc);
    const kor5 = [[2.2, 2, 27, .02, 2.6], [5, 3, 27, .1, 2.6], [8, 4, 25, .24, 2.1], [11.5, 5, 21.5, .42, 1.75], [15, 6, 17.5, .62, 1.6]];
    kor5.forEach(([r0, db, h, fl, fed], ri) => {
      for (let i = 0; i < db; i++) {
        const a0 = 2 * Math.PI * (i / db) + ri * 1.1, fel = Math.min(2.6, Math.PI / db * fed), tol = (i % 2) * .7;
        szirom.push(resz(lemez(18, 14, (u, v, e) => {
          const s = 2 * u - 1, mag = h * (1 - .34 * Math.abs(s) ** 2.6), z = v * mag, t = z / h, r = r0 + tol + fl * h * t ** 1.7 + (e ? 1.1 : 0) + .5 * Math.cos(s * 3) * t, a = a0 + s * fel * (1 - .12 * t);
          return [r * k * Math.cos(a), r * k * Math.sin(a), H + 1 + z * k];
        }), 'Szirmok', szirom.length));
      }
    });
    return kesz3d(m[0], talp, sokbol([...szirom, nev].filter(x => x.T.length)), {hianyzik, kamera: [0, .75, 1]});
  }

  function hernyo(m, b) {
    const betuk = [...m[0].normalize('NFC').toLocaleUpperCase('hu').replace(/\s+/g, '')].slice(0, 14), R = Math.max(20, b.meret) / 2; if (!betuk.length) return null;
    const rg = R * .4, c = .4, P = 2 * R + 1.6, s = R - rg - c - 1.7, hj = Math.max(7, R * .7), tető = 2, n = betuk.length + 1, dz = .5, sl = Math.round(hj / dz), D = [], hianyzik = [];
    const sugar = z => rg - Math.abs(z - hj * .5) * .34, felso = [];
    for (let i = 0; i < n; i++) {
      const x = i * P, Ri = i ? R : R * 1.06, van = i < n - 1, be = i > 0, tagok = [], bx = x - P + s;
      for (let j = 0; j < sl; j++) {
        const z = (j + .5) * dz, sz = j === 0 ? .5 : 0; let u = [kor(x, 0, Ri - sz)];
        if (van) { const g = sugar(z) + c, w = R * 1.6, a = .95; u = kivon(u, [kor(x + s, 0, g), mm([[x + s, 0], [x + s + w, -w * Math.tan(a)], [x + s + w, w * Math.tan(a)]])]); }
        if (be && z < hj - .5) u = egyesit(u, [kor(bx, 0, sugar(z)), tegla(bx, -rg * .34, x - R * .6, rg * .34)]);
        tagok.push(test(u, j * dz - (j ? .015 : 0), (j + 1) * dz));
      }
      tagok.push(test([kor(x, 0, Ri)], sl * dz - .015, sl * dz + tető - .6), test([kor(x, 0, Ri - .6)], sl * dz + tető - .62, sl * dz + tető));
      const d0 = D.length, f0 = felso.length; D.push(...tagok.map(q => resz(q, i ? 'Testek' : 'Fej', i)));
      const zt = sl * dz + tető, jel = i ? (() => { const q = sorUtak(b.font, betuk[i-1], 10); hianyzik.push(...q.hianyzik); return q.u.length ? mozgat(kozepre(q.u, R * 1.35, R * 1.25), x, 0) : []; })()
        : [kor(x - R * .36, R * .22, R * .17), kor(x + R * .36, R * .22, R * .17), mm([...Array.from({length: 17}, (_, k) => { const a = Math.PI * (1.15 + .7 * k / 16); return [x + R * .62 * Math.cos(a), R * .1 + R * .62 * Math.sin(a)]; }), ...Array.from({length: 17}, (_, k) => { const a = Math.PI * (1.85 - .7 * k / 16); return [x + R * .46 * Math.cos(a), R * .1 + R * .46 * Math.sin(a)]; })])];
      if (jel.length) felso.push(resz(test(jel, zt - .05, zt + 1), i ? 'Betűk' : 'Arc', i ? i : undefined));
      if (!i) { const csap = [-1, 1].flatMap(e => [kor(x + e * Ri * .62, Ri * 1.22, R * .2)]); D.push(resz(test(egyesit(csap, [-1, 1].map(e => { const q = mm([[.3, .7], [.45, .62], [.69, 1.18], [.55, 1.24]].map(([a, f]) => [x + e * a * Ri, f * Ri])); return CL.Clipper.Orientation(q) ? q : q.reverse(); })), 0, sl * dz), 'Csápok')); }
      for (const q of D.slice(d0)) q.tag = i; for (const q of felso.slice(f0)) q.tag = i;
    }
    // hosszú név: a tagok körívben állnak a tálcán, az ízületeknél 20 fokkal elfordítva
    if (n * P > 225) { const D0 = P - s, hely = [[0, 0, 0]]; for (let i = 1; i < n; i++) { const [a, f, g] = hely[i-1], h = -i * .35; hely.push([a + s * Math.cos(g) + D0 * Math.cos(h), f + s * Math.sin(g) + D0 * Math.sin(h), h]); }
      const mozd = q => { const [a, f, g] = hely[q.tag]; return mozdit(q, (x, y, z) => { x -= q.tag * P; return [a + x * Math.cos(g) - y * Math.sin(g), f + x * Math.sin(g) + y * Math.cos(g), z]; }); };
      for (const l of [D, felso]) l.forEach((q, i) => l[i] = mozd(q)); }
    return kesz3d(m[0], sokbol(D), sokbol(felso), {talpV: sl * dz + tető, nincsValtas: false, hianyzik, kamera: [-.25, .75, 1]});
  }

  function kupa(m, b) {
    const R = b.meret / 2, H = b.hossz, ht = H * .24, Rt = R * .72, rs = Math.max(5, R * .2), N = 120, kul = [[0, Rt - .6], [.8, Rt], [ht, Rt], [ht + Rt * .12, Rt * .8]];
    const zs = ht + Rt * .12 + (Rt * .8 - rs) * .6, zb = zs + H * .07, prof = t => rs + (R - rs) * Math.sin(Math.min(1, t) * Math.PI / 2) ** .8;
    kul.push([zs, rs], [zb, rs]); let e = rs; const n = 50, bel = [], fal = 2;
    for (let i = 1; i <= n; i++) { const t = i / n, z = zb + (H - zb) * t; e = Math.min(prof(t * 1.35), e + (H - zb) / n * 1.05); kul.push([z, e]); if (e > rs + fal + 1) bel.push([z, e - fal]); }
    kul[kul.length-1][1] = e; bel.unshift([bel[0][0] - .01 - 1.2, Math.max(1, bel[0][1] - 1.2)]);
    const ks = l => l.map(([z, q]) => [z, korsor(q, N)]), test1 = osszefuz(resz(esztergal(ks(kul.slice(0, 3))), 'Talapzat'), resz(esztergal(ks([[ht - .05, Rt], ...kul.slice(3)]), ks(bel)), 'Kehely'));
    // fülek: 45 fokban kifelé, függőlegesen, majd vissza, így nem kell alájuk támasz
    const rz = z => { let i = 1; while (i < kul.length - 1 && kul[i][0] < z) i++; const [a, p] = kul[i-1], [c, q] = kul[i]; return p + (q - p) * (z - a) / Math.max(.001, c - a); };
    const z1 = zb + (H - zb) * .3, z2 = H - (H - zb) * .12, x1 = rz(z1) - 1.2, x2 = rz(z2) - 1.2, ki = Math.min(R * .5, (z2 - z1) * .42), xk = R + ki, w = 5;
    const za = z1 + (xk - x1), zc = Math.max(za + 1, z2 - (xk - x2)), kont = [[x1, z1], [xk, za], [xk, zc], [x2, z2 + 0], [x2, z2 - w * 1.2], [xk - w, zc - w * .35], [xk - w, za + w * .35], [x1, z1 + w * 1.4]];
    const ful = test((u => u.length ? u : [])(egyesit([(q => CL.Clipper.Orientation(q) ? q : q.reverse())(mm(kont))])), -3, 3), f1 = resz(mozdit(ful, (x, y, z) => [x, -z, y]), 'Fülek', 0), f2 = resz(mozdit(ful, (x, y, z) => [-x, z, y]), 'Fülek', 1);
    const L = 2 * Math.PI * Rt, k = korbe([[m[1] || '', .55, false], [m[0], 1, true]].filter(q => q[0].trim() || q[2]), b, L, ht * .74, ht * .5, .46), nev = korpalast(k, L, Rt - .3, Rt + .9, 0, k.elol);
    return kesz3d(m[0], sokbol([test1, f1, f2]), nev, {hianyzik: k.hianyzik, kamera: [0, .28, 1]});
  }

  function suti(m, b) {
    const jel = vanJel(b.jel) ? b.jel : 'sziv'; let u, hianyzik = [];
    if (b.stil === 'a') u = jelUtak(jel, 10); else if (b.stil === 'b') u = kezdo(m, b); else { const q = sorUtak(b.font, m[0].trim(), 10); u = q.u; hianyzik = q.hianyzik; }
    if (!u.length) return null;
    u = kozepre(u, b.meret - 9, 200); const g = b.stil === 'c' ? (doboz(u).y1 - doboz(u).y0) * .07 : .6; u = kulsok(eltol(u, g));
    const zar = z => { u = kulsok(eltol(eltol(u, z), -z)); }; let z = 1; for (; kulsok(u).length > 1 && z < 60; z *= 1.5) zar(z);
    if (z > 1 && b.stil === 'b') for (let i = 0; i < 5 && kulsok(eltol(u, -3.2)).length > 1; i++) zar(z *= 1.4);   // az ékezet nyaka ne legyen törékeny
    const nyit = eltol(eltol(u, -1.6), 1.6); if (kulsok(nyit).length === 1) u = nyit;      // hegyes csúcsok lekerekítése
    u = CL.Clipper.CleanPolygons(kulsok(eltol(eltol(u, .8), -.8)), .03 * S).filter(p => p.length > 2).map(q => q.map(e => ({X: -e.X, Y: e.Y})).reverse());   // tükrözve: a süti lesz jó állású
    const H = b.hossz, gy = (k, z0, z1) => test(CL.Clipper.CleanPolygons(kivon(eltol(u, k), u), .01 * S).filter(p => p.length > 2), z0, z1);
    const talp = osszefuz(resz(gy(4, 0, 2.4), 'Fogóperem', 0), resz(sokbol([gy(1.3, 2.35, H - 3), gy(.85, H - 3.05, H - 1), gy(.5, H - 1.05, H)]), 'Vágóél', 0)), nt = mozdit(talp, (x, y, z) => [-x, y, H - z]), nm = igazit(nt);
    return kesz3d(m[0], talp, ures, {nezet: {talp: nt, felso: ures, ...nm}, hianyzik, kamera: [.2, .9, 1]});
  }

  function tarto(m, b) {
    let u = b.stil === 'b' ? jelUtak(vanJel(b.jel) ? b.jel : 'sziv', 10) : kezdo(m, b); if (!u.length) return null;
    u = eltol(kozepre(u, b.meret - 6, b.meret - 6), 3);
    for (let z = 1; kulsok(u).length > 1 && z < 60; z *= 1.5) u = eltol(eltol(u, z), -z);
    u = CL.Clipper.CleanPolygons(u, .02 * S).filter(p => p.length > 2); const bel = eltol(u, -2);
    return kesz3d(m[0], osszefuz(resz(test(u, 0, 2.4), 'Fenék'), resz(test(kivon(u, bel), 2.35, b.hossz), 'Fal')), ures, {kamera: [.25, .95, 1], szukBelul: !eltol(u, -7.5).length});
  }

  function labirintus(m, b) {
    const vel = veletlen(m[0].trim().toLocaleLowerCase('hu') + '#' + b.valt), cs = 10, fal = 1.6, n = Math.max(4, Math.floor((b.meret - 4) / cs)), W = n * cs, sav = m[0].trim() ? 16 : 0;
    const jobb = new Set(), le = new Set(), volt = new Set([0]), verem = [0];      // jobb, le: átjárók; mélységi bejárás
    let tav = {0: 0};
    while (verem.length) {
      const q = verem[verem.length-1], x = q % n, y = q / n | 0, sz = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([a, f]) => [x + a, y + f]).filter(([a, f]) => a >= 0 && f >= 0 && a < n && f < n && !volt.has(f * n + a));
      if (!sz.length) { verem.pop(); continue; }
      const [a, f] = sz[Math.floor(vel() * sz.length)], t = f * n + a; volt.add(t); verem.push(t); tav[t] = tav[q] + 1;
      if (f === y) jobb.add(Math.min(q, t)); else le.add(Math.min(q, t));
    }
    const cel = +Object.keys(tav).reduce((a, q) => tav[q] > tav[a] ? q : a), f = [];
    const kulso = eltol([tegla(0, -sav, W, W)], 2.4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const q = y * n + x; if (x < n - 1 && !jobb.has(q)) f.push(tegla((x + 1) * cs - fal / 2, y * cs - fal / 2, (x + 1) * cs + fal / 2, (y + 1) * cs + fal / 2)); if (y < n - 1 && !le.has(q)) f.push(tegla(x * cs - fal / 2, (y + 1) * cs - fal / 2, (x + 1) * cs + fal / 2, (y + 1) * cs + fal / 2)); }
    const falak = egyesit(kivon(kulso, [tegla(0, 0, W, W)]), f), lyuk = [kor((cel % n + .5) * cs, ((cel / n | 0) + .5) * cs, 3.7)], z0 = 3, z1 = 10;
    const talp = resz(osszefuz(test(kulso, 0, 1.4), test(kivon(kulso, lyuk), 1.38, z0)), 'Alap', 0), fel = [resz(test(falak, z0 - .05, z1), 'Falak', 0)], start = resz(test([kor(cs / 2, cs / 2, 2.4)], z0 - .05, z0 + .3), 'Rajt'); let hianyzik = [];
    fel.push(start);
    if (sav) { const q = blokk([[m[0], 1, true]], b, 10, 'utan'); hianyzik = q.hianyzik; if (q.utak.length) for (const e of valogat(mozgat(kozepre(q.utak, W - 8, sav - 5), W / 2, -sav / 2 - .6), q.cimke)) fel.push(resz(test(e.u, z1 - .05, z1 + 1), e.nev)); }
    return kesz3d(m[0], talp, sokbol(fel), {talpV: z0, nincsValtas: false, hianyzik, kamera: [.15, 1, .8]});
  }
  // ---------- új, több színű ajándékok ----------
  // Ellipszoid; a z = 0 alatti rész levágva, hogy a tálcán feküdjön
  function gombo(rx, ry, rz, x, y, z, nev, db) {
    const f0 = z - rz < 0 ? Math.asin(Math.max(-1, -z / rz)) : -Math.PI / 2, sorok = Array.from({length: 23}, (_, i) => { const f = f0 + (Math.PI / 2 - f0) * i / 22; return [Math.sin(f), korsor(Math.max(.03, Math.cos(f)), 48)]; });
    return resz(mozdit(esztergal(sorok), (a, b, c) => [x + a * rx, y + b * ry, z + c * rz]), nev, db);
  }
  // álló, vastag síkforma: x marad, y lesz a magasság
  const allo = (u, y0, y1, nev, db) => resz(mozdit(test(u, y0, y1), (x, y, z) => [x, -z, y]), nev, db);
  // Cserép földdel, körben a névvel
  function cserep(m, b, Rc) {
    const H = b.hossz, talp = osszefuz(resz(esztergal([[0, korsor(Rc * .93)], [1, korsor(Rc * .97)], [2, korsor(Rc)], [H - 7, korsor(Rc)], [H - 5.4, korsor(Rc + 1.6)], [H, korsor(Rc + 1.6)]]), 'Cserép'), resz(test([kor(0, 0, Rc - .2)], H - .05, H + 1.2), 'Föld'));
    const L = 2 * Math.PI * Rc, q = korbe(m[0], b, L, Math.min((H - 10) * .62, 18), (H - 6) / 2, .36);
    return {talp, nev: korpalast(q, L, Rc - .3, Rc + .9, 0, q.elol), hianyzik: q.hianyzik};
  }

  function kaktusz(m, b) {
    const k = b.meret / 50, Rc = 21 * k, H = b.hossz, {talp, nev, hianyzik} = cserep(m, b, Rc), z0 = H + 1, N = 144;
    const test1 = (R, h, x, y, borda, n, d) => { const kul = []; for (let i = 0; i <= 40; i++) { const t = i / 40, f = t < .35 ? .8 + .2 * Math.sin(t / .35 * Math.PI / 2) : Math.sqrt(Math.max(.004, 1 - ((t - .35) / .65) ** 2)); kul.push([z0 + t * h, Array.from({length: N}, (_, j) => R * f * (1 - .13 * Math.abs(Math.sin(borda * j / N * Math.PI)) ** 3))]); } return resz(mozdit(esztergal(kul), (a, c, z) => [a + x, c + y, z]), n, d); };
    const D = [test1(11.5 * k, 46 * k, 0, 2 * k, 12, 'Kaktusz', 0), test1(5.5 * k, 13 * k, -12.5 * k, -7.5 * k, 8, 'Kis kaktuszok', 0), test1(4.6 * k, 10 * k, 12.5 * k, -8.5 * k, 8, 'Kis kaktuszok', 1)];
    const zt = z0 + 44.8 * k;
    for (let i = 0; i < 7; i++) D.push(resz(lemez(8, 8, (u, v, e) => { const q = 2 * u - 1, r = (1.4 + 5 * v ** 1.2) * k + (e ? 1 : 0), a = i / 7 * 2 * Math.PI + q * .5 * (1 - .75 * v ** 3); return [r * Math.cos(a), 2 * k + r * Math.sin(a), zt + 6.5 * k * v]; }), 'Virág', i));
    D.push(gombo(2.4 * k, 2.4 * k, 3 * k, 0, 2 * k, zt + 1.6 * k, 'Virágközép', 0));
    return kesz3d(m[0], talp, sokbol([...D, nev]), {hianyzik, kamera: [0, .5, 1]});
  }

  function szulinap(m, b) {
    const R = b.meret / 2, R2 = R * .64, h1 = b.hossz * .5, h2 = b.hossz * .36, L = 2 * Math.PI * R, hz = h1 + 1.2, zt = hz + h2 + 1.2;
    const maz = (Rm, z, n, h, db) => {        // lecsurgó máz: hullámos szélű sáv a palást mentén és korong a tetején
      const Lm = 2 * Math.PI * Rm, al = Array.from({length: n * 12 + 1}, (_, i) => { const t = i / (n * 12); return [Lm * (1 - t), -h * (.45 + .55 * (.5 - .5 * Math.cos(t * n * 2 * Math.PI)) * (.6 + .4 * Math.sin(Math.min(n - 1, Math.floor(t * n)) * 2.4 + 1)))]; }), q = mm([[-.3, 0], [Lm, 0], ...al, [-.3, al[al.length-1][1]]]), u = [CL.Clipper.Orientation(q) ? q : q.reverse()];
      return resz(sokbol([0, 1].map(i => palast(metszet(u, [tegla(i * Lm / 2 - (i ? .05 : .3), -99, (i + 1) * Lm / 2, 1)]), Lm, Rm - .3, Rm + 1.1, z)).concat(test([kor(0, 0, Rm + 1.1)], z - .05, z + 1.2))), 'Máz', db);
    };
    const e1 = resz(esztergal([[0, korsor(R)], [h1, korsor(R)]]), 'Alsó emelet'), e2 = resz(esztergal([[hz - .05, korsor(R2)], [hz + h2, korsor(R2)]]), 'Felső emelet');
    const k = korbe(m[0], b, L, h1 * .5, h1 * .34, .4), D = [maz(R, h1, 13, h1 * .3, 0), maz(R2, hz + h2, 9, h2 * .45, 1), korpalast(k, L, R - .3, R + .9, 0, k.elol)], ev = parseInt(m[1], 10);
    let hianyzik = k.hianyzik;
    if (ev > 0 && ev <= 12) {
      const kh = b.hossz * .26;
      for (let i = 0; i < ev; i++) {
        const a = -Math.PI / 2 + i / ev * 2 * Math.PI, r = ev === 1 ? 0 : R2 * .66, x = r * Math.cos(a), y = r * Math.sin(a);
        D.push(resz(mozdit(esztergal([[zt - .05, korsor(1.9, 32)], [zt + kh, korsor(1.9, 32)]]), (p, q, z) => [p + x, q + y, z]), 'Gyertyák', i));
        D.push(resz(mozdit(esztergal([[0, korsor(1, 32)], [1.6, korsor(2.1, 32)], [3, korsor(2, 32)], [5, korsor(1.1, 32)], [7, korsor(.15, 32)]]), (p, q, z) => [p + x, q + y, z + zt + kh - .05]), 'Lángok', i));
      }
    } else if ((m[1] || '').trim()) {
      const q = sorUtak(b.font, m[1].trim(), 10); hianyzik = hianyzik.concat(q.hianyzik);
      if (q.u.length) { const u = kozepre(q.u, R2 * 1.5, b.hossz * .42), d = doboz(u); D.push(allo(mozgat(u, 0, zt - .6 - d.y0), -2.5, 2.5, 'Számgyertya')); }
    }
    return kesz3d(m[0], osszefuz(e1, e2), sokbol(D.filter(q => q.T.length)), {hianyzik, kamera: [0, .5, 1]});
  }

  function raketa(m, b) {
    const R = b.meret / 2, H = Math.max(b.hossz, b.meret * 1.6), L = 2 * Math.PI * R, h0 = H * .07, h1 = h0 + R * .36, h2 = H * .68;
    const D = [resz(esztergal([[0, korsor(R * .74)], [h0, korsor(R * .6)]]), 'Hajtómű'), resz(esztergal([[h0 - .05, korsor(R * .64)], [h1, korsor(R)], [h2, korsor(R)]]), 'Törzs'),
      resz(esztergal(Array.from({length: 30}, (_, i) => { const t = i / 29; return [h2 - .05 + t * (H - h2), korsor(Math.max(.4, R * Math.cos(t * Math.PI / 2) ** .8))]; })), 'Orrkúp')];
    const usz = mm([[R * .5, 0], [R * 1.85, 0], [R * 1.85, H * .1], [R * .92, H * .33], [R * .5, H * .33]]);
    for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2, c = Math.cos(a), z = Math.sin(a); D.push(resz(mozdit(allo([usz], -1.8, 1.8, ''), (x, y, q) => [x * c - y * z, x * z + y * c, q]), 'Uszonyok', i)); }
    const k = korbe(m[0], {...b, jel: ''}, L, Math.min(H * .11, R), H * .41, .36), ra = Math.min(R * .42, H * .06), za = H * .575, kr = kor(L / 2, za, ra), kr2 = kor(L / 2, za, ra * 1.32);
    const F = [korpalast(k, L, R - .3, R + .9, 0, k.elol), resz(palast(kivon([kr2], [kr]), L, R - .3, R + 1.4, 0, L / 2), 'Ablakkeret'), resz(palast([kr], L, R - .3, R + .7, 0, L / 2), 'Ablak')];
    return kesz3d(m[0], sokbol(D), sokbol(F.filter(q => q.T.length)), {hianyzik: k.hianyzik, kamera: [.12, .22, 1]});
  }

  function maci(m, b) {
    const k = b.hossz / 79, Rt = 31 * k, ht = 13 * k, L = 2 * Math.PI * Rt, q = korbe(m[0], b, L, ht * .62, ht / 2, .4);
    const G = (n, i, rx, ry, rz, x, y, z) => gombo(rx * k, ry * k, rz * k, x * k, y * k, z * k + ht, n, i);
    const D = [resz(esztergal([[0, korsor(Rt - .6)], [.8, korsor(Rt)], [ht - .8, korsor(Rt)], [ht, korsor(Rt - .6)]]), 'Talapzat'), G('Test', 0, 19, 16.5, 21, 0, 3, 16), G('Fej', 0, 17.5, 15.5, 15.5, 0, 2, 47)];
    [-1, 1].forEach((e, i) => D.push(G('Fülek', i, 6.2, 4.5, 6.2, e * 13, 2, 60), G('Lábak', i, 8, 11, 8, e * 12.5, -11, 7), G('Talpak', i, 5.2, 2, 5.2, e * 12.5, -21, 7.5), G('Kezek', i, 6, 8.5, 10, e * 17, -7, 25)));
    D.push(G('Pocak', 0, 13, 5, 14, 0, -10.5, 17), G('Pofa', 0, 8, 6, 6, 0, -11, 43), G('Orr', 0, 2.6, 2, 2, 0, -16.8, 45.5), G('Szemek', 0, 2, 1.6, 2.2, -6, -11.8, 51), G('Szemek', 1, 2, 1.6, 2.2, 6, -11.8, 51));
    const j = mm(szivForma(120).map(([x, y]) => [(x - .5) * 21 * k, ht + (y * 21 + 13) * k])), sz = allo([CL.Clipper.Orientation(j) ? j : j.reverse()], 13 * k, 19 * k, 'Szív');
    return kesz3d(m[0], sokbol([...D, sz]), korpalast(q, L, Rt - .3, Rt + .9, 0, q.elol), {hianyzik: q.hianyzik, kamera: [.18, .3, 1]});
  }
  // ---------- figurák, járművek, épületek ----------
  const irany = q => CL.Clipper.Orientation(q) ? q : q.slice().reverse();
  const sokszog = (p, k = 1) => [irany(mm(p.map(([x, y]) => [x * k, y * k])))];
  // síkforma (y, z) kihúzva az x tengely mentén
  const hosszan = (u, x0, x1, nev, db) => resz(mozdit(test(u, x0, x1), (a, b, c) => [c, a, b]), nev, db);
  const tolva = (h, x, y, z = 0) => mozdit(h, (a, b, c) => [a + x, b + y, c + z]);
  const atfordit = (h, cx, cy = 0) => mozdit(h, (x, y, z) => [2 * cx - x, 2 * cy - y, z]);
  const lathe = (p, nev, db, x = 0, y = 0, N = 72) => resz(tolva(esztergal(p.map(([z, r]) => [z, korsor(Math.max(.05, r), N)])), x, y), nev, db);
  const talpNev = (m, b, R, h) => { const L = 2 * Math.PI * R, q = korbe(m[0], b, L, h * .62, h / 2, .4); return {t: lathe([[0, R - .6], [.8, R], [h - .8, R], [h, R - .6]], 'Talapzat', 0, 0, 0, 144), n: korpalast(q, L, R - .3, R + .9, 0, q.elol), h: q.hianyzik}; };

  function auto(m, b) {
    const k = b.meret / 100, sport = b.stil === 'b', W = 23, D = [], X = (p, y0, y1, nev, db) => allo(sokszog(p, k), y0 * k, y1 * k, nev, db);
    const test0 = sport ? [[0, 7], [0, 15], [5, 19], [30, 24], [74, 25], [98, 23], [100, 19], [100, 7]] : [[0, 7], [0, 20], [4, 24.5], [26, 27], [84, 27], [98, 25], [100, 20], [100, 7]];
    const fulke = sport ? [[28, 23], [45, 35], [62, 35.500], [84, 24.5]] : [[22, 26], [35, 42], [68, 42], [83, 26]], also = sport ? 24.8 : 28, felso = sport ? 33.6 : 40;
    const ker = [20, 80].map(x => kor(x * k, 9 * k, 11 * k)), hej = sokszog(test0, k);
    D.push(allo(hej, -13.5 * k, 13.5 * k, 'Karosszéria', 0)); for (const e of [0, 1]) D.push(allo(kivon(hej, ker), (e ? 13.4 : -W) * k, (e ? W : -13.4) * k, 'Karosszéria', 0));
    const f = sokszog(fulke, k), sav = [tegla(0, also * k, 100 * k, felso * k)];
    D.push(allo(f, -18.5 * k, 18.5 * k, 'Karosszéria', 0), allo(metszet(eltol(f, .7), sav), -15 * k, 15 * k, 'Ablakok', 0));
    const old = metszet(eltol(f, -2.6 * k), sav), osz = kivon(old, [tegla(52 * k, 0, 54.5 * k, 60 * k)]); D.push(allo(osz, 18.4 * k, 18.5 * k + .7, 'Ablakok', 0), allo(osz, -18.5 * k - .7, -18.4 * k, 'Ablakok', 0));
    let i = 0; for (const x of [20, 80]) for (const e of [-1, 1]) { const a = [e * 13.4 * k, e * (W + .4) * k].sort((p, q) => p - q), c = [e * W * k, e * (W + 1.4) * k].sort((p, q) => p - q); D.push(allo([kor(x * k, 9 * k, 9 * k)], a[0], a[1], 'Kerekek', i), allo([kor(x * k, 9 * k, 5 * k)], c[0], c[1], 'Felnik', i++)); }
    const lz = sport ? 14 : 18; [-1, 1].forEach((e, j) => D.push(hosszan([kor(e * 15.5 * k, lz * k, 3 * k)], -1 * k, 2 * k, 'Lámpák', j), hosszan([kor(e * 15.5 * k, 19 * k, 2.6 * k)], 98 * k, 101 * k, 'Hátsó lámpák', j)));
    D.push(hosszan([tegla(-8 * k, 9 * k, 8 * k, 13.5 * k)], -1 * k, 2 * k, 'Rendszám', 0), hosszan([tegla(-8 * k, 9 * k, 8 * k, 13.5 * k)], 98 * k, 101 * k, 'Rendszám', 1));
    if (sport) D.push(X([[86, 24], [90, 24], [96, 31], [92, 31]], -17, -14, 'Légterelő', 0), X([[86, 24], [90, 24], [96, 31], [92, 31]], 14, 17, 'Légterelő', 0), X([[90, 30.500], [100, 32], [100, 33.5], [90, 32.5]], -21, 21, 'Légterelő', 0));
    const bl = blokk([[m[0], 1, true]], b, 10, 'utan'); let F = ures;
    if (bl.utak.length) { const u = mozgat(kozepre(bl.utak, 35 * k, (sport ? 11 : 13) * k), 50 * k, (sport ? 14.5 : 16.5) * k), e = sokbol(valogat(u, bl.cimke).map(q => allo(q.u, W * k - .2, W * k + .9, q.nev))); F = osszefuz(e, atfordit(e, 50 * k)); }
    return kesz3d(m[0], sokbol(D), F, {hianyzik: bl.hianyzik, kamera: [-.55, .42, 1]});
  }

  function vonat(m, b) {
    const betuk = [...m[0].normalize('NFC').toLocaleUpperCase('hu').replace(/\s+/g, '')].slice(0, 16); if (!betuk.length) return null;
    const k = b.meret / 30, hianyzik = [], n = betuk.length + 1, kr = 3.3 * k, h = 8 * k, W = 12 * k, L = 30 * k, P = L + .5;
    const kocsi = (i, hossz) => {               // alváz: elöl puzzle-csap, hátul fészek
      let u = eltol([tegla(1.5, -W + 1.5, hossz - 1.5, W - 1.5)], 1.5);
      if (i < n - 1) u = kivon(u, [kor(hossz - kr * .75, 0, kr + .25)]); if (i) u = egyesit(u, [kor(-kr * .75, 0, kr)]);
      return i ? u : u;
    };
    // csap és fészek egymásba illik: a csap a kocsi elé nyúlik, a fészek az előző végébe
    const darabok3 = [];
    for (let i = 0; i < n; i++) {
      const D = [], F = [], hossz = i ? L : L * 1.35;
      D.push(resz(test(kocsi(i, hossz), 0, h), i ? 'Kocsik' : 'Mozdony', i));
      const kx = i ? [.24, .76] : [.18, .5, .82]; kx.forEach((q, j) => [-1, 1].forEach(e => { const a = [e * (W - .3), e * (W + 1.8 * k)].sort((p, z) => p - z), kerek = metszet([kor(q * hossz, 4.7 * k, 5 * k)], [tegla(-99, 0, 999, 99)]); D.push(allo(kerek, a[0], a[1], 'Kerekek', i)); const c = [e * (W + 1.7 * k), e * (W + 2.6 * k)].sort((p, z) => p - z); D.push(allo([kor(q * hossz, 4.7 * k, 2.2 * k)], c[0], c[1], 'Kerékagyak', i)); }));
      if (i) {
        const q = sorUtak(b.font, betuk[i-1], 10); hianyzik.push(...q.hianyzik);
        if (q.u.length) { const u = kozepre(teljes(q.u, 10).u, 23 * k, 25 * k), d = doboz(u); F.push(allo(mozgat(u, L / 2, h - .8 - d.y0), -3.5 * k, 3.5 * k, 'Betűk', i - 1)); }
        D.push(resz(test(kivon([tegla(2.5 * k, -W + 1.5 * k, L - 2.5 * k, W - 1.5 * k)], [tegla(4 * k, -W + 3 * k, L - 4 * k, W - 3 * k)]), h - .05, h + 2.4 * k), 'Kocsik', i));
      } else {
        const R = 8 * k, ker = Array.from({length: 33}, (_, j) => [R * Math.cos(j / 32 * Math.PI), h + 7 * k + R * Math.sin(j / 32 * Math.PI)]), kazan = [irany(mm([[-R, h - .05], [R, h - .05], ...ker]))];
        D.push(hosszan(kazan, 2.5 * k, 24 * k, 'Kazán', 0), hosszan([kor(0, h + 7 * k, 5.4 * k)], 1.6 * k, 2.7 * k, 'Lámpa', 0));
        D.push(resz(test([tegla(23.9 * k, -W + 1.2 * k, hossz - 1.5 * k, W - 1.2 * k)], h - .05, h + 21 * k), 'Mozdony', 0), resz(test(eltol([tegla(23.5 * k, -W + 1.2 * k, hossz - 1.1 * k, W - 1.2 * k)], 1), h + 20.95 * k, h + 23.5 * k), 'Tető'));
        const ab = [tegla(27 * k, h + 11 * k, hossz - 4.5 * k, h + 18 * k)]; D.push(allo(ab, W - 1.3 * k, W - 1.2 * k + .8, 'Ablakok', 0), allo(ab, -W + 1.2 * k - .8, -W + 1.3 * k, 'Ablakok', 0));
        D.push(lathe([[h + 14 * k, 2.6 * k], [h + 20 * k, 2.6 * k], [h + 23 * k, 4.6 * k], [h + 25 * k, 4.6 * k]], 'Kémény', 0, 8 * k), gombo(3 * k, 3 * k, 3 * k, 17 * k, 0, h + 15.4 * k, 'Harang', 0));
      }
      darabok3.push({t: sokbol(D), f: sokbol(F.filter(q => q.T.length)), hossz});
    }
    // tálca: sorokba rendezve, külön darabokban; nézet: összekapcsolva
    let x = 0, y = 0; const t = [], f = [], nt = [], nf = []; let nx = 0;
    darabok3.forEach((q, i) => { const w = q.hossz + kr * 1.8 + 5; if (x + w > 222) { x = 0; y += W * 2 + 12 * k; } t.push(tolva(q.t, x + kr * 1.8, y)); f.push(tolva(q.f, x + kr * 1.8, y)); x += w; nt.push(tolva(q.t, nx, 0)); nf.push(tolva(q.f, nx, 0)); nx += q.hossz + .5; });
    const a = sokbol(nt), c = sokbol(nf), nm = igazit(a, c);
    return kesz3d(m[0], sokbol(t), sokbol(f), {nezet: {talp: a, felso: c, ...nm}, hianyzik, kamera: [-.4, .4, 1]});
  }

  function kastely(m, b) {
    const k = b.meret / 100, g = 5 * k, D = [resz(test(eltol([tegla(-44 * k, -34 * k, 44 * k, 34 * k)], 6 * k), 0, g), 'Fű', 0)], T = (x, y, r, h, i, r2) => {
      D.push(lathe([[g - .05, r * k], [g + h * k, r * k], [g + (h + 2) * k, (r + 2) * k], [g + (h + 6) * k, (r + 2) * k]], 'Tornyok', i, x * k, y * k), lathe([[g + (h + 5.9) * k, (r + 1.4) * k], [g + (h + 5.9 + r * 2.3) * k, .5 * k]], 'Tetők', i, x * k, y * k));
      const zz = g + (h + 4 + r * 2.3) * k; D.push(lathe([[zz, .9 * k], [zz + 13 * k, .9 * k]], 'Zászlórudak', i, x * k, y * k, 24), tolva(allo(sokszog([[0, 5], [0, 12.5], [9, 12.5]], k), -.8, .8, 'Zászlók', i), x * k, y * k, zz));
      const ab = [kor(0, g + h * .72 * k, 2.2 * k), tegla(-2.2 * k, g + (h * .72 - 5) * k, 2.2 * k, g + h * .72 * k)]; D.push(tolva(allo(egyesit(ab), (r - 1.5) * k, r * k + .8, 'Ablakok', i), x * k, y * k)); };
    T(-36, -24, 9, 38, 0); T(36, -24, 9, 38, 1); T(-36, 24, 9, 44, 2); T(36, 24, 9, 44, 3); T(0, 10, 13, 62, 4);
    const fal = 28, ki = egyesit([[-36, -26, 36, -20], [-36, 20, 36, 26], [-39, -24, -33, 24], [33, -24, 39, 24]].map(q => tegla(...q.map(e => e * k)))); D.push(resz(test(ki, g - .05, g + fal * k), 'Falak', 0), resz(test([tegla(-20 * k, -8 * k, 20 * k, 26 * k)], g - .05, g + 40 * k), 'Falak', 0));
    const fog = []; for (let x = -24; x <= 24; x += 8) for (const y of [-26, 20]) fog.push(tegla((x - 2.2) * k, y * k, (x + 2.2) * k, (y + 6) * k)); for (let y = -10; y <= 10; y += 7) for (const x of [-39, 33]) fog.push(tegla(x * k, (y - 2) * k, (x + 6) * k, (y + 2) * k));
    D.push(resz(test(egyesit(fog), g + fal * k - .05, g + (fal + 5) * k), 'Oromzat', 0));
    D.push(allo(egyesit([kor(0, g + 9 * k, 6 * k), tegla(-6 * k, g - .5, 6 * k, g + 9 * k)]), 25 * k, 26 * k + .9, 'Kapu', 0));
    const bl = blokk([[m[0], 1, true]], b, 10, 'utan'); let F = ures;
    if (bl.utak.length) F = sokbol(valogat(mozgat(kozepre(bl.utak, 47 * k, 9.5 * k), 0, g + 21.8 * k), bl.cimke).map(q => allo(q.u, 26 * k - .2, 26 * k + 1, q.nev)));
    return kesz3d(m[0], sokbol(D), F, {hianyzik: bl.hianyzik, kamera: [.2, .38, 1]});
  }

  function gomba(m, b) {
    const k = b.meret / 80, g = 11 * k, {t, n, h} = talpNev(m, b, 32 * k, g), Rs = 17 * k, Ls = 2 * Math.PI * Rs, hs = 34 * k, Rc = 38 * k, D = [t];
    const zc = g + hs + (Rc - Rs) * .8, Hc = 27 * k;
    D.push(lathe([[g - .05, Rs], [g + hs + 2, Rs]], 'Szár', 0, 0, 0, 120), lathe([[g + hs, Rs * .98], [zc, Rc], ...Array.from({length: 24}, (_, i) => { const f = (i + 1) / 24 * Math.PI / 2; return [zc + Hc * Math.sin(f), Rc * Math.cos(f)]; })], 'Kalap', 0, 0, 0, 120));
    let i = 0; for (const [f, db, r, e] of [[.32, 7, 5.5, .1], [.78, 5, 6.5, .55], [1.25, 2, 5, .3]]) for (let j = 0; j < db; j++) { const a = (j + e) / db * 2 * Math.PI - Math.PI / 2, q = r * k * (j % 2 ? .8 : 1); D.push(gombo(q, q, q, Rc * .955 * Math.cos(f) * Math.cos(a), Rc * .955 * Math.cos(f) * Math.sin(a), zc + Hc * .955 * Math.sin(f), 'Pöttyök', i++)); }
    const ajto = (w, y0, y1, x) => egyesit([kor(Ls / 2 + x, y1 - w, w), tegla(Ls / 2 + x - w, y0, Ls / 2 + x + w, y1 - w)]), P = (u, r1, nev, db) => resz(palast(u, Ls, Rs - .4, Rs + r1, 0, Ls / 2), nev, db);
    D.push(P(kivon(ajto(8.6 * k, g - .3, g + 25 * k, 0), ajto(6.8 * k, g - .3, g + 23.2 * k, 0)), 1.6, 'Ajtókeret', 0), P(ajto(6.8 * k, g - .3, g + 23.2 * k, 0), .9, 'Ajtó', 0), gombo(1.2 * k, 1.2 * k, 1.2 * k, 4 * k, -Math.sqrt(Rs * Rs - 16 * k * k) - 1, g + 11 * k, 'Kilincs', 0));
    [-1, 1].forEach((e, j) => { const c = Ls / 2 + e * 21 * k, z = g + 20 * k, u = [kor(c, z, 5 * k)]; D.push(P(kivon([kor(c, z, 6.3 * k)], u), 1.6, 'Ablakkeret', j), P(kivon(u, [tegla(c - .6, z - 9 * k, c + .6, z + 9 * k), tegla(c - 9 * k, z - .6, c + 9 * k, z + .6)]), .9, 'Ablakok', j)); });
    D.push(lathe([[zc + 8 * k, 4.2 * k], [zc + Hc + 5 * k, 4.2 * k], [zc + Hc + 6.5 * k, 5.4 * k], [zc + Hc + 9 * k, 5.4 * k]], 'Kémény', 0, 17 * k, 9 * k));
    // kis gomba a ház mellett
    D.push(lathe([[g - .5, 3 * k], [g + 9 * k, 2.6 * k]], 'Szár', 1, -21 * k, -15 * k), lathe([[g + 8 * k, 2.4 * k], [g + 11.5 * k, 6.4 * k], [g + 14 * k, 5.6 * k], [g + 16 * k, 3.6 * k], [g + 17 * k, .3]], 'Kalap', 1, -21 * k, -15 * k));
    return kesz3d(m[0], sokbol(D), n, {hianyzik: h, kamera: [-.18, .22, 1]});
  }

  function allat(m, b) {
    const k = b.hossz / 86, s = b.stil, ht = 13 * k, {t, n, h} = talpNev(m, b, 31 * k, ht), D = [t], G = (nev, i, rx, ry, rz, x, y, z) => D.push(gombo(rx * k, ry * k, rz * k, x * k, y * k, z * k + ht, nev, i));
    const dolt = (h, x, z, f) => mozdit(h, (a, q, c) => { a -= x * k; c -= z * k + ht; return [x * k + a * Math.cos(f) + c * Math.sin(f), q, z * k + ht - a * Math.sin(f) + c * Math.cos(f)]; });
    G('Test', 0, 16.5, 16, 24, 0, 4, 17); G('Mellkas', 0, 10, 5, 15, 0, -9.5, 18); G('Fej', 0, 18, 15.5, 14.5, 0, 0, 48);
    [-1, 1].forEach((e, i) => { G('Hátsó lábak', i, 9, 12, 11, e * 13, 4, 8); G('Mancsok', i, 5, 8, 4, e * 12, -10, 3); G('Első lábak', i, 4.6, 5, 16, e * 6.5, -10.5, 13); G('Mancsok', i + 2, 5, 6, 4, e * 6.5, -14, 3);
      G('Szemek', i, 2.7, 1.8, 3.2, e * 7, -13.2, 51); G('Csillogás', i, .9, .7, .9, e * 7 - .8, -14.8, 52.3); });
    D.push(lathe([[ht + 32.5 * k, 11 * k], [ht + 34 * k, 13.2 * k], [ht + 36.5 * k, 13.2 * k], [ht + 38 * k, 11 * k]], 'Nyakörv', 0, 0, 1 * k), gombo(3.4 * k, 1.6 * k, 3.4 * k, 0, -13 * k, ht + 32 * k, 'Medál', 0));
    [-1, 1].forEach((e, i) => {
      if (s === 'a') { const ful = r => esztergal([[ht + 55 * k, korsor(r * 6.8 * k, 48)], [ht + 70 * k, korsor(.4, 48)]]); D.push(resz(dolt(tolva(ful(1), e * 11 * k, 0), e * 11, 58, e * .22), 'Fülek', i), resz(dolt(tolva(mozdit(ful(.62), (x, y, z) => [x, y * .8, z - 1.5 * k]), e * 11 * k, -3.4 * k), e * 11, 58, e * .22), 'Fülbelső', i)); }
      else if (s === 'b') D.push(dolt(gombo(4.4 * k, 7 * k, 13 * k, e * 18.5 * k, 0, ht + 47 * k, 'Fülek', i), e * 18.5, 47, -e * .22));
      else D.push(dolt(gombo(5 * k, 3.6 * k, 16 * k, e * 7.5 * k, 1 * k, ht + 72 * k, 'Fülek', i), e * 7.5, 60, e * .16), dolt(gombo(2.8 * k, 1.8 * k, 12 * k, e * 7.5 * k, -2 * k, ht + 72 * k, 'Fülbelső', i), e * 7.5, 60, e * .16));
    });
    if (s === 'b') { G('Pofa', 0, 8.5, 9, 6.5, 0, -12, 43.5); G('Orr', 0, 3.4, 2.6, 2.6, 0, -20.5, 46.5); G('Farok', 0, 4, 11, 4, 0, 23, 8); }
    else { G('Pofa', 0, 4.8, 4, 4, -3.4, -13.6, 43.5); G('Pofa', 1, 4.8, 4, 4, 3.4, -13.6, 43.5); G('Orr', 0, 2, 1.5, 1.5, 0, -17.2, 46.3); if (s === 'c') G('Farok', 0, 6.5, 6.5, 6.5, 0, 21, 9); else for (let i = 0; i < 9; i++) { const a = .15 + i * .22; G('Farok', 0, 3.6, 3.6, 3.6, 7 + 17 * Math.sin(a), 19 - i * 1.5, 4 + i * 1.6); } }
    return kesz3d(m[0], sokbol(D), n, {hianyzik: h, kamera: [.2, .3, 1]});
  }
  // Domború folt egy felületen: f(u: 0 közép..1 perem, szög, belső-e) → pont
  function folt(f, nev, db, nu = 8, nt = 48) {
    const V = [], T = [], ut = [];
    for (const k of [0, 1]) {
      const c = V.length / 3; V.push(...f(0, 0, k)); const g = [];
      for (let i = 1; i <= nu; i++) { g.push(V.length / 3); for (let j = 0; j < nt; j++) V.push(...f(i / nu, j / nt * 2 * Math.PI, k)); }
      const h = (a, b, d) => k ? T.push(a, d, b) : T.push(a, b, d);
      for (let j = 0; j < nt; j++) { const n = (j + 1) % nt; h(c, g[0] + j, g[0] + n); for (let i = 1; i < nu; i++) { h(g[i-1] + j, g[i] + j, g[i] + n); h(g[i-1] + j, g[i] + n, g[i-1] + n); } }
      ut.push(g[nu-1]);
    }
    const [o, i] = ut; for (let j = 0; j < nt; j++) { const n = (j + 1) % nt; T.push(o + n, o + j, i + j, o + n, i + j, i + n); }
    return resz(rendez({V, T}), nev, db);
  }
  const simit = p => z => {                  // sima görbe a [z, r] pontokon át
    if (z <= p[0][0]) return p[0][1]; const n = p.length - 1; if (z >= p[n][0]) return p[n][1];
    const i = p.findIndex((q, j) => j < n && z <= p[j+1][0]), m = j => j <= 0 || j >= n ? (p[Math.min(n, j + 1)][1] - p[Math.max(0, j - 1)][1]) / (p[Math.min(n, j + 1)][0] - p[Math.max(0, j - 1)][0]) : (p[j+1][1] - p[j-1][1]) / (p[j+1][0] - p[j-1][0]);
    const h = p[i+1][0] - p[i][0], t = (z - p[i][0]) / h, a = t * t, c = a * t; return (2*c - 3*a + 1) * p[i][1] + (c - 2*a + t) * h * m(i) + (3*a - 2*c) * p[i+1][1] + (c - a) * h * m(i + 1);
  };
  // Szöveg középre, w × h területre; hosszú szövegnél két sorban, ha úgy nagyobb
  function beleir(font, s, w, h) {
    const szo = s.trim().split(/\s+/), hianyzik = []; let jo = null;
    for (let i = 0; i < szo.length; i++) {
      const sorok = [szo.slice(0, i), szo.slice(i)].filter(q => q.length).map(q => { const u = sorUtak(font, q.join(' '), 10); hianyzik.push(...u.hianyzik); return u.u; }); if (sorok.some(u => !u.length)) continue;
      const D = sorok.map(doboz), n = sorok.length, k = Math.min(...D.map(d => w / (d.x1 - d.x0)), h / (n * 11 + (n - 1) * 3.5));
      const u = sorok.flatMap((u, j) => { const d = D[j], y = ((n - 1) / 2 - j) * 14.5 * k; return mozgat(u, -(d.x0 + d.x1) / 2 * k, y - (n > 1 ? 3.6 * k : (d.y0 + d.y1) / 2 * k), k); });
      if (!jo || k > jo.k * 1.08) jo = {u, k};
    }
    return {u: jo?.u || [], hianyzik: [...new Set(hianyzik)]};
  }

  // Pingvin cserélhető sapkával és tárggyal
  function pingvin(m, b) {
    const k = b.hossz / 77, g = 12 * k, yt = 8, {t, n, h: hianyzik} = talpNev(m, b, 33 * k, g), D = [t], F = [n], hi = [...hianyzik];
    const G = (nev, i, rx, ry, rz, x, y, z) => D.push(gombo(rx * k, ry * k, rz * k, x * k, y * k, z * k + g, nev, i));
    const L = (nev, i, p, x = 0, y = yt, N = 96) => D.push(lathe(p.map(([z, r]) => [z * k + g, r * k]), nev, i, x * k, y * k, N));
    const pr = simit([[-.3, 14.5], [5, 18.6], [14, 21], [25, 20.6], [34, 18.4], [41, 17], [48, 17.3], [54, 15.8], [59, 12.4], [62.5, 7.8], [64.2, 3.6], [64.8, .3]]);
    const sor = (a, z, d, db = 40) => Array.from({length: db + 1}, (_, i) => { const q = a + (z - a) * i / db; return [q, pr(q) + d]; });
    L('Test', 0, sor(-.3, 64.8, 0, 60));
    // minta a testen: ellipszis alakú folt (szög, magasság)
    const minta = (nev, i, a0, z0, a, rz, v) => D.push(folt((u, s, be) => { const f = a0 + a * u * Math.cos(s), z = z0 + rz * u * Math.sin(s), r = pr(z) + (be ? -1.4 : v * (1 - .25 * u * u)); return [r * Math.sin(f) * k, (yt - r * Math.cos(f)) * k, z * k + g]; }, nev, i));
    minta('Has', 0, 0, 20, .86, 19, 1); [-1, 1].forEach((e, i) => minta('Arc', i, e * .33, 49.6, .44, 7, 1));
    [-1, 1].forEach((e, i) => {
      minta('Szemek', i, e * .37, 50.2, .125, 2.8, 1.9); minta('Csillogás', i, e * .37 - .035, 51.4, .042, .9, 2.4); minta('Pír', i, e * .66, 46.4, .12, 1.5, 1.5);
      G('Lábak', i, 7, 10, 4.2, e * 11.5, -13, 1.2);
      const c = Math.cos(e * .3), s = -Math.sin(e * .3);
      D.push(mozdit(gombo(3.7 * k, 8 * k, 13.5 * k, 0, 0, 0 + 13.5 * k, 'Szárnyak', i), (x, y, z) => { z -= 13.5 * k; const q = x * c + z * s, w = -x * s + z * c; return [q + e * 20.5 * k, y + (yt - 6) * k - w * .3, w + 26 * k + g]; }));
    });
    D.push(mozdit(gombo(4.4 * k, 6 * k, 2.6 * k, 0, 0, 2.6 * k, 'Csőr', 0), (x, y, z) => [x, y + (yt - 17.6) * k, z + (46.3 - 2.6) * k + g - Math.max(0, -y) * .12]));
    // sál
    L('Sál', 0, [[38, pr(38) - 1], [38.6, pr(39) + 1.6], [40.5, pr(40.5) + 2.6], [42.6, pr(42) + 1.6], [43.2, pr(43) - 1]]);
    D.push(mozdit(resz(test(eltol([tegla(-2.6 * k, -12 * k, 2.6 * k, 0)], .8 * k), 0, 3 * k), 'Sál', 1), (x, y, z) => { const zz = 40.5 * k + y, f = -.86 + x / (20 * k); const r = (pr(Math.max(0, zz / k)) - .8) * k + z + .5 * k; return [r * Math.sin(f), yt * k - r * Math.cos(f), zz + g]; }));

    // --- fejfedő ---
    const pont = (nev, i, r, x, z, y = yt) => G(nev, i, r, r, r, x, y, z), v1 = b.v1;
    if (v1 === 'mikulas') {
      const hajl = z => z < 60 ? 0 : (z - 60) ** 2 * .018;
      D.push(resz(mozdit(esztergal([[56, 15.6], [60, 13.4], [64, 11.2], [68, 9], [72, 6.9], [76, 4.9], [80, 3], [82, 2.2]].map(([z, r]) => [z, korsor(r, 72)])), (x, y, z) => [(x + hajl(z)) * k, (y + yt) * k, (z + 2.6) * k + g]), 'Sapka', 0));
      L('Sapkaszegély', 0, [[55, pr(55) - 1], [55.6, 16.6], [57.4, 18], [60, 17.6], [61.6, 15.4], [62, 11]]); pont('Bojt', 0, 4.2, hajl(82) + .5, 86.1);
    } else if (v1 === 'parti') {
      L('Sapka', 0, [[57.5, 11.8], [58, 12], [82, 1.6]]); [[61, 65], [69, 73]].forEach(([a, z], i) => { const r = q => 12 - (q - 58) * 10.4 / 24; L('Sapkacsíkok', i, [[a, r(a) - 1], [a, r(a) + .5], [z, r(z) + .5], [z, r(z) - 1]]); });
      pont('Bojt', 0, 3.4, 0, 83.2); L('Sapkaszegély', 0, [[56.8, 11], [57.4, 14.4], [59.2, 14.4], [60, 11.2]]);
    } else if (v1 === 'ballagas') {
      L('Sapka', 0, [[55.6, pr(55.6) - 1], [55.8, 16.6], [60, 16.4], [67.4, 16.4]]);
      const q = 19 * k, f = Math.PI / 4 - .25; D.push(resz(mozdit(test(eltol([tegla(-q + k, -q + k, q - k, q - k)], k), 67.2 * k + g, 70 * k + g), (x, y, z) => [x * Math.cos(f) - y * Math.sin(f), x * Math.sin(f) + y * Math.cos(f) + yt * k, z]), 'Sapka', 1));
      L('Bojt', 0, [[69.6, 2.6], [71.2, 2.4], [72, .8]]);
      const x1 = 17.4, y1 = yt - 9.5; D.push(resz(test(eltol([irany(mm([[0, yt - .5], [x1, y1 - .5], [x1, y1 + .5], [0, yt + .5]].map(([x, y]) => [x * k, y * k])))], .5 * k), 69.7 * k + g, 71 * k + g), 'Bojt', 1));
      L('Bojt', 2, [[54, 2.9], [56, 2.7], [61, 1.7], [62, 2.1], [63.4, 1.7], [64, 1.2], [71, 1.2]], x1, y1, 32);
    } else if (v1 === 'korona') {
      const R = 12.4 * k, N = 7;
      // zárt koszorú: a perem magassága a szög szerint változik
      const Q = 28 * N, w = 1.7 * k, V = [], T = [], cs = j => { const e = (j / Q * N) % 1; return (6 + 6.5 * (1 - Math.abs(e * 2 - 1))) * k; };
      for (let j = 0; j < Q; j++) { const a = j / Q * 2 * Math.PI - Math.PI / 2 - Math.PI / N, H = cs(j); for (const [r, z] of [[R + w / 2, 0], [R + w / 2 + H * .1, H], [R - w / 2 + H * .1, H], [R - w / 2 - 1.5 * k, 0]]) V.push(r * Math.cos(a), r * Math.sin(a) + yt * k, 56.5 * k + g + z); }
      for (let j = 0; j < Q; j++) for (let e = 0; e < 4; e++) { const f = (e + 1) % 4, l = (j + 1) % Q; T.push(j * 4 + e, l * 4 + e, l * 4 + f, j * 4 + e, l * 4 + f, j * 4 + f); }
      D.push(resz(rendez({V, T}), 'Korona', 0));
      for (let i = 0; i < N; i++) { const a = i / N * 2 * Math.PI - Math.PI / 2, x = Math.cos(a), y = Math.sin(a); G('Drágakövek', i, 1.7, 1.7, 1.7, 13.7 * x, yt + 13.7 * y, 69.6); if (i % 2 === 0) G('Drágakövek', N + i, 1.5, 1.5, 1.5, 13.3 * x, yt + 13.3 * y, 59.6); }
    } else if (v1 === 'kotott') {
      L('Sapka', 0, [...Array.from({length: 22}, (_, i) => { const f = i / 21 * 1.5; return [58.4 + 12.4 * Math.sin(f), 16.6 * Math.cos(f)]; })]);
      L('Sapkaszegély', 0, [[55, pr(55) - 1], [55.4, 17], [56.5, 18.2], [60, 18], [61, 16.8], [61.2, 13]]); pont('Bojt', 0, 5, 0, 73.4);
      for (let i = 0; i < 24; i++) { const a = i / 24 * 2 * Math.PI; D.push(gombo(.9 * k, .9 * k, 2.5 * k, 17.9 * Math.cos(a) * k, (yt + 17.9 * Math.sin(a)) * k, 58.2 * k + g, 'Sapkaszegély', i + 1)); }
    } else if (v1 === 'masni') {
      [-1, 1].forEach((e, i) => D.push(mozdit(folt((u, s, be) => { const x = 5.6 + 5.6 * u * Math.cos(s), y = (1.2 + x * .42) * u * Math.sin(s) * 1.05, w = (1 - u * u * .75) * 2.6; return [e * x, be ? w : -w, y]; }, 'Masni', i), (x, y, z) => [x * k, (y + yt - 3) * k, (z + 64.5) * k + g])));
      G('Masnicsomó', 0, 2.6, 3, 2.8, 0, yt - 3, 64.5);
    }

    // --- mit tart a kezében (a talapzaton áll) ---
    const v2 = b.v2, s = (m[1] || '').trim(), yk = -19;
    const felir = (w, h, zk, y0, nev = 'Tábla szövege') => { const q = beleir(b.font, s, w * k, h * k); hi.push(...q.hianyzik); if (q.u.length) F.push(allo(mozgat(q.u, 0, zk * k + g), -(y0 + .3) * k, -(y0 - 1) * k, nev, 0)); };
    if (v2 === 'sziv') { const j = mm(szivForma(120).map(([x, y]) => [(x - .5) * 25 * k, g + (y * 24 + 9.500) * k])), u = [irany(j)], y0 = 14 * k; for (const [e, a, z] of [[0, -4.5, 7], [-.8, -5, 7.8], [-1.8, -5.5, 8.4]]) D.push(allo(eltol(u, e * k), y0 + a * k, y0 + z * k, 'Szív', 0));
    } else if (v2 === 'ajandek') {
      const w = 11, y0 = yk - 5.5, y1 = yk + 6.5, box = (x0, a, x1, c, z0, z1, nev, i) => D.push(resz(test([tegla(x0 * k, a * k, x1 * k, c * k)], z0 * k + g, z1 * k + g), nev, i));
      box(-w, y0, w, y1, -.3, 13, 'Ajándékdoboz', 0); box(-w - 1, y0 - 1, w + 1, y1 + 1, 12.6, 16.500, 'Ajándékdoboz', 1);
      box(-1.7, y0 - 1.6, 1.7, y1 + .2, -.3, 17.2, 'Szalag', 0); box(-w - 1.6, yk - 1.2, w + 1.6, yk + 2.2, -.3, 17.2, 'Szalag', 1);
      [-1, 1].forEach((e, i) => D.push(mozdit(gombo(5 * k, 2.6 * k, 2.8 * k, 0, 0, 2.8 * k, 'Szalag', i + 2), (x, y, z) => [x * .95 + e * 4.6 * k, y + (yk + .5) * k, z - 2.8 * k + 19 * k + Math.abs(x + e * 4.6 * k) * .28 + g]))); G('Szalag', 4, 2, 2.2, 2, 0, yk + .5, 18.6);
    } else if (v2 === 'labda') {
      const R = 11, c = [0, yk, R - .8]; G('Labda', 0, R, R, R, ...c); const fi = (1 + Math.sqrt(5)) / 2; let i = 0;
      const dolt = ([x, y, z]) => { const a = .42, q = y * Math.cos(a) - z * Math.sin(a); return [x, q, y * Math.sin(a) + z * Math.cos(a)]; };
      for (const p of [[0, 1, fi], [0, 1, -fi], [0, -1, fi], [0, -1, -fi], [1, fi, 0], [1, -fi, 0], [-1, fi, 0], [-1, -fi, 0], [fi, 0, 1], [fi, 0, -1], [-fi, 0, 1], [-fi, 0, -1]]) {
        const q = dolt(p), l = Math.hypot(...q), d = q.map(e => e / l), a = Math.abs(d[2]) < .9 ? [0, 0, 1] : [1, 0, 0], kr = (p, q) => [p[1]*q[2] - p[2]*q[1], p[2]*q[0] - p[0]*q[2], p[0]*q[1] - p[1]*q[0]]; if (c[2] + d[2] * R < 2.500) continue;
        let e1 = kr(a, d); const n1 = Math.hypot(...e1); e1 = e1.map(e => e / n1); const e2 = kr(d, e1);
        D.push(folt((u, s, be) => { const st = 2 * Math.PI / 5, r = .37 * u * Math.cos(st / 2) / Math.cos((s % st) - st / 2), v = d.map((e, j) => e * Math.cos(r) + (e1[j] * Math.cos(s) + e2[j] * Math.sin(s)) * Math.sin(r)), w = be ? R - 1.5 : R + .35; return v.map((e, j) => (e * w + c[j]) * k + (j === 2 ? g : 0)); }, 'Labdafoltok', i++, 5, 40));
      }
    } else if (v2 === 'virag') {
      L('Csokorpapír', 0, [[-.3, 4.2], [2, 3.2], [5, 3.4], [17, 9.6], [18, 9.4]], 0, yk + 1.500, 48); L('Szalag', 0, [[3.4, 3], [3.8, 4.2], [6, 4.8], [6.4, 3.4]], 0, yk + 1.500, 48);
      G('Levelek', 0, 9, 9, 4, 0, yk + 1.500, 17.5);
      [[0, -5.500, 20.5], [-5.6, -.5, 21.5], [5.6, -.5, 21.5], [0, 2.4, 25]].forEach(([x, y, z], i) => { for (let j = 0; j < 6; j++) { const a = j / 6 * 2 * Math.PI + i; G('Virágok', i, 2, 2, 1.9, x + 2.700 * Math.cos(a), yk + 1.500 + y - Math.sin(a) * .9, z + 2.4 * Math.sin(a)); } G('Virágközép', i, 1.9, 2.7, 1.9, x, yk + y + .8, z); });
    } else if (v2 === 'tabla') {
      const y0 = yk - 6.8; D.push(allo(eltol([tegla(-18.5 * k, g + 1.7 * k, 18.5 * k, g + 17.500 * k)], 2 * k), -(y0 + 3.4) * k, -y0 * k, 'Tábla', 0)); felir(36.5, 15, 9.6, y0);
    } else if (v2 === 'szam' && s) {
      const q = beleir(b.font, s.slice(0, 4).replace(/\s/g, ''), 38 * k, 28 * k); hi.push(...q.hianyzik);
      if (q.u.length) { const d = doboz(q.u); D.push(allo(mozgat(q.u, 0, g - .5 * k - d.y0), 11.5 * k, 22 * k, 'Szám', 0)); }
    }
    return kesz3d(m[0], sokbol(D), sokbol(F.filter(q => q.T.length)), {hianyzik: [...new Set(hi)], kamera: [.22, .28, 1]});
  }
  const TERBELI = {pingvin, auto, vonat, kastely, gomba, allat, kaktusz, szulinap, raketa, maci, rozsa, hernyo, kupa, suti, tarto, labirintus, lufi, giro, mecses: (m, b) => koszoru(m, b, true), szalveta: (m, b) => koszoru(m, b, false), kapszula: (m, b) => csavaros(m, b, false), persely: (m, b) => csavaros(m, b, true), kettos, litofan, hang: hullam, vaza, doboz: dobozka};
  // Ezt kapják a csomagban érkező ajándékok építő függvényei
  const ESZKOZ = {test, esztergal, gyuru, palast, palastok, korpalast, korbe, lemez, gombo, folt, simit, beleir, allo, hosszan, lathe, talpNev, cserep, tolva, atfordit, mozdit, resz, sokbol, osszefuz, rendez, kesz3d, igazit, blokk, valogat, sorUtak, kozepre, kezdo, teljes, mozgat, eltol, egyesit, kivon, metszet, kulsok, kor, tegla, sokszog, mm, doboz, korsor, veletlen, vanJel, jelUtak, szivForma, ures: () => ({V: [], T: []})};

  // A már elkészített darabok megmaradnak (legfeljebb 6 millió háromszög), így visszaváltáskor és listánál nem kell újraszámolni.
  const KESZ = new Map(); let keszDb = 0, forras = 0;
  function kulcsa(mezok, b) { const t = termek(b.forma), {szin: _s, ...q} = b; if (b.forma === 'doboz') q.szin = b.szin; return JSON.stringify([forras, mezok.slice(0, t.mezok.length), q]); }
  function darab(mezok, b) {
    if (modellek.has(b.forma)) return ujDarab(mezok, b);
    const k = kulcsa(mezok, b); let e = KESZ.get(k);
    if (e) KESZ.delete(k); else { const d = ujDarab(mezok, b); e = {d, n: d ? (d.talp.T.length + d.felso.T.length) / 3 + 500 : 500}; keszDb += e.n; }
    KESZ.set(k, e); for (const [r, q] of KESZ) { if (keszDb < 6e6 || r === k) break; KESZ.delete(r); keszDb -= q.n; }
    return e.d;
  }
  function ujDarab(mezok, b) {
    if (modellek.has(b.forma)) return modellre(mezok, b);
    if (TERBELI[b.forma]) return TERBELI[b.forma](mezok, b);
    const f = formak(mezok, b);
    if (!f) return null;
    const d = doboz(f.talp), told = ps => mozgat(ps, -d.x0, -d.y0);
    const t0 = told(f.talp);
    // mágnesfészek: alul lyukas réteg, fölötte tömör
    const talp = f.fesz && f.fesz.length ? osszefuz(test(kivon(t0, told(f.fesz)), 0, 2.25), test(t0, 2.2, Math.max(b.talpV, 2.8))) : test(t0, 0, b.talpV); resz(talp, 'Talp', f.fesz ? 0 : undefined);
    const tv = f.fesz ? Math.max(b.talpV, 2.8) : b.talpV, felso = sokbol(f.felso.map(q => resz(test(told(q.u), tv - .05, tv + b.betuV), q.nev))); alapoz(talp, felso);
    return {nev: mezok[0].trim() || 'jel', talp, felso, sz: d.x1 - d.x0, m: d.y1 - d.y0, v: tv + b.betuV, talpV: tv,
      cm3: (terfogat(talp) + terfogat(felso)) / 1000, hianyzik: f.hianyzik, vekony: f.vekony, darab: f.darab, nincsMagnes: !!f.fesz && !f.fesz.length};
  }

  // --- elrendezés 256 × 256 mm-es tálcákra (a P1S bal első sarka szabadon marad) ---
  function talcak(db) {
    const ki = []; let t = null, x, y, h;
    const uj = () => { t = []; ki.push(t); x = 20; y = 6; h = 0; };
    for (const d of [...db].sort((a, b) => b.m - a.m)) {
      if (!t) uj();
      if (x + d.sz > 250 && x > 20) { x = 20; y += h + 4; h = 0; }
      if (y + d.m > 250 && t.length) uj();
      t.push({d, x, y}); x += d.sz + 4; h = Math.max(h, d.m);
    }
    return ki;
  }

  // --- fájlok ---
  const esc = s => s.replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const sz = n => String(+n.toFixed(4));
  function haloXml({V, T}, tul = '') {
    const r = ['<mesh><vertices>'];
    for (let i = 0; i < V.length; i += 3) r.push(`<vertex x="${sz(V[i])}" y="${sz(V[i+1])}" z="${sz(V[i+2])}"/>`);
    r.push('</vertices><triangles>');
    for (let i = 0; i < T.length; i += 3) r.push(`<triangle v1="${T[i]}" v2="${T[i+1]}" v3="${T[i+2]}"${tul}/>`);
    r.push('</triangles></mesh>'); return r.join('');
  }
  // A darab részei színenként összevonva: [{nev, szin, V, T}]
  function reszek(d, szin) {
    const cs = new Map();
    for (const h of [d.talp, d.felso]) for (const q of rr(h)) {
      const c = szin(q).toUpperCase(), k = q.nev + '|' + c; let e = cs.get(k); if (!e) cs.set(k, e = {nev: q.nev, szin: c, V: [], T: [], uj: new Map()});
      for (let i = q.a * 3; i < q.b * 3; i++) { const v = h.T[i], kv = (h === d.felso ? 1e9 : 0) + v; let j = e.uj.get(kv); if (j === undefined) { j = e.V.length / 3; e.uj.set(kv, j); e.V.push(h.V[v*3], h.V[v*3+1], h.V[v*3+2]); } e.T.push(j); }
    }
    return [...cs.values()];
  }
  // Színenkénti anyag, és hogy AMS nélkül, magasság szerinti filamentcserével nyomtatható-e
  const STAT = new WeakMap();
  function osszesito(d, szin) {
    const by = new Map(), g = new Map();
    for (const h of [d.talp, d.felso]) for (const [i, q] of rr(h).entries()) {
      let st = STAT.get(h); if (!st || st.n !== h.T.length) STAT.set(h, st = {n: h.T.length, r: []});
      const {a, z, t} = st.r[i] ||= (() => { let a = 1/0, z = -1/0; for (let i = q.a * 3; i < q.b * 3; i++) { const v = h.V[h.T[i] * 3 + 2]; if (v < a) a = v; if (v > z) z = v; } return {a, z, t: terfogat(h, q.a * 3, q.b * 3)}; })();
      const c = szin(q).toUpperCase(), k = c + '|' + q.nev, e = by.get(k); e ? (e.a = Math.min(e.a, a), e.z = Math.max(e.z, z)) : by.set(k, {a, z, c, nev: q.nev});
      g.set(c, (g.get(c) || 0) + t / 1000 * 1.24);
    }
    const m = [...by.values()].sort((p, q) => p.a - q.a || p.z - q.z), cserek = []; let utk = null;
    for (let i = 0; i < m.length && !utk; i++) for (let j = i + 1; j < m.length; j++) if (m[i].c !== m[j].c && Math.min(m[i].z, m[j].z) - Math.max(m[i].a, m[j].a) > .35) { utk = [m[i], m[j]]; break; }
    if (!utk) for (let i = 1; i < m.length; i++) if (m[i].c !== m[i-1].c) cserek.push({z: Math.max(m[i-1].z, m[i].a), c: m[i].c, nev: m[i].nev});
    return {szinek: [...g].map(([c, gr]) => ({c, g: gr})), utk, cserek};
  }
  function haromMf(talca, szin) {
    if (Array.isArray(szin)) { const p = szin; szin = q => p[q.alap]; }
    let o = '', b = '', cfg = '', id = 2; const paletta = [], db = talca.map(q => ({...q, r: reszek(q.d, szin)}));
    for (const q of db) for (const e of q.r) if (!paletta.includes(e.szin)) paletta.push(e.szin);
    for (const {d, x, y, r} of db) {
      const ids = []; let pc = '';
      for (const e of r) {
        const i = id++, c = paletta.indexOf(e.szin), nev = esc(d.nev + ' - ' + e.nev); ids.push(i);
        // a Bambu Studio a háromszögekre írt színcsoportot olvassa
        o += `<object id="${i}" name="${nev}" type="model" pid="1" pindex="${c}">${haloXml(e, paletta.length > 1 ? ` pid="1" p1="${c}"` : '')}</object>`;
        pc += `<part id="${i}" subtype="normal_part"><metadata key="name" value="${nev}"/><metadata key="extruder" value="${c + 1}"/></part>`;
      }
      const e = id++;
      o += `<object id="${e}" name="${esc(d.nev)}" type="model"><components>${ids.map(i => `<component objectid="${i}"/>`).join('')}</components></object>`;
      b += `<item objectid="${e}" transform="1 0 0 0 1 0 0 0 1 ${sz(x)} ${sz(y)} 0"/>`;
      cfg += `<object id="${e}"><metadata key="name" value="${esc(d.nev)}"/><metadata key="extruder" value="1"/>${pc}</object>`;
    }
    const z = new JSZip();
    z.file('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="config" ContentType="text/xml"/></Types>');
    z.file('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/></Relationships>');
    z.file('Metadata/model_settings.config', `<?xml version="1.0" encoding="UTF-8"?><config>${cfg}</config>`);
    z.file('3D/3dmodel.model', `<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="hu" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02" xmlns:m="http://schemas.microsoft.com/3dmanufacturing/material/2015/02"><resources><m:colorgroup id="1">${paletta.map(c => `<m:color color="${c}FF"/>`).join('')}</m:colorgroup>${o}</resources><build>${b}</build></model>`);
    return z.generateAsync({type: 'uint8array', compression: 'DEFLATE'});
  }
  function stl(d) {
    const n = (d.talp.T.length + d.felso.T.length) / 3, b = new DataView(new ArrayBuffer(84 + n * 50));
    b.setUint32(80, n, true); let o = 84;
    for (const {V, T} of [d.talp, d.felso]) for (let i = 0; i < T.length; i += 3) {
      const p = [0, 1, 2].map(j => V.slice(T[i+j] * 3, T[i+j] * 3 + 3)), u = [0,1,2].map(j => p[1][j] - p[0][j]), v = [0,1,2].map(j => p[2][j] - p[0][j]);
      const N = [u[1]*v[2] - u[2]*v[1], u[2]*v[0] - u[0]*v[2], u[0]*v[1] - u[1]*v[0]], l = Math.hypot(...N) || 1;
      for (const q of [N.map(e => e / l), ...p]) for (const e of q) { b.setFloat32(o, e, true); o += 4; }
      o += 2;
    }
    return new Uint8Array(b.buffer);
  }
  function mintaSvg(id, szoveg) {          // betűtípus-választó gombok felirata
    const f = fontok[id], s = sor(f, szoveg);
    return `<svg viewBox="-20 -1000 ${Math.max(s.szeles, 300) + 60} 1360" aria-hidden="true"><g transform="scale(1 -1)">${s.betuk.map(([x, d]) => `<path transform="translate(${x})" d="${d}"/>`).join('')}</g></svg>`;
  }
  return {szine, osszesito, get foto() { return foto; }, set foto(f) { foto = f; forras++; }, get hang() { return hang; }, set hang(h) { hang = h; forras++; }, CSOPORT, kepbol, get kepJel() { return kepJel; }, set kepJel(k) { kepJel = k; forras++; }, modellOlvas, modellFelvesz, modellElvesz, modellek, regisztral, vanJel, TERMEK, KOZOS, termek, jelSvg, kepSvg, fontokBe(l) { fontok = Object.fromEntries(l.map(f => [f.id, f])); }, darab, talcak, haromMf, stl, mintaSvg};
})();
if (typeof module !== 'undefined') module.exports = Mag;
