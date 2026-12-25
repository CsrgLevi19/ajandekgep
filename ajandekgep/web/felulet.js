const $ = i => document.getElementById(i), urlap = $('urlap');
const CS = ['meret', 'magas', 'talpV', 'betuV', 'szegely', 'sarok', 'lyuk', 'px', 'py', 'forg', 'hossz', 'valt'];
const SZOVEG = ['nev', 's2', 's3', 'lista', 'szin1', 'szin2', ...CS], RADIO = ['mennyi', 'forma', 'font', 'jel', 'mod', 'kar', 'alak', 'perem', 'stil', 'felirat'];
const BETUK = [['baloo', 'Baloo'], ['titan', 'Titan One'], ['lobster', 'Lobster'], ['pacifico', 'Pacifico'], ['oswald', 'Oswald']];
$('betuk').innerHTML = BETUK.map(([id, n], i) => `<label title="${n}"><input type="radio" name="font" id="t-${id}" value="${id}" aria-label="${n}" ${i ? '' : 'checked'}><span>${n}</span></label>`).join('');

const jelol = s => String(s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
// A választó kártyái; új modell vagy ajándékcsomag után újra
function galeria() {
  $('ajandek').innerHTML = Mag.TERMEK.map(t => `<label title="${jelol(t.nev)}"><input type="radio" name="forma" id="f-${t.id}" value="${t.id}" ${t.id === most ? 'checked' : ''}><i></i><span>${jelol(t.nev).replace('fadísz', 'fa\u00addísz')}</span></label>`).join('');
  kepKulcs = {}; csoportra(ertek('csop'));
}
$('jelek').innerHTML = [['', 'Nincs'], ['sziv', 'Szív'], ['csillag', 'Csillag'], ['mancs', 'Mancs'], ['korona', 'Korona'], ['virag', 'Virág'], ['auto', 'Autó'], ['kep', 'Saját kép']].map(([id, n]) => `<label title="${n}"><input type="radio" name="jel" id="j-${id || 'nincs'}" value="${id}" aria-label="${n}" ${id === 'sziv' ? 'checked' : ''}>${id === 'kep' ? '<span>Kép</span>' : id ? Mag.jelSvg(id) : 'Nincs'}</label>`).join('');

// --- állapot --- (sajat: ajándékonként megjegyzett beállítások)
let kepIdo = 0, kepKulcs = {}, fotoban = false;
let sajat = {}, most = 'kontur', egyeni = '#00a6a6', ecset = null;
const SZINEK = [['#d11f3a', 'Piros'], ['#f4802a', 'Narancs'], ['#f4c430', 'Sárga'], ['#2e9e4f', 'Zöld'], ['#2f6fde', 'Kék'], ['#e85d9e', 'Rózsaszín'], ['#8a5a36', 'Barna'], ['#8a8f98', 'Szürke'], ['#232323', 'Fekete'], ['#ffffff', 'Fehér']];
const alapSzinek = () => [$('szin1').value, $('szin2').value];
const szinFn = (id = most) => Mag.szine({...beallitas(id), forma: id}, alapSzinek());
function paletta() {
  $('paletta').innerHTML = SZINEK.slice(0, 10).concat([[egyeni, 'Saját szín']]).map(([c, n]) => `<button type="button" data-c="${c}" title="${n}" aria-label="${n}" aria-pressed="${ecset === c}" style="background:${c}"></button>`).join('') + `<label title="Saját szín kiválasztása">+<input type="color" id="egyeni" value="${egyeni}" aria-label="Saját szín kiválasztása"></label>`;
  $('szinpad').classList.toggle('ecset', !!ecset);
}
const TIPUSE = [...CS, 'jel', 'mod', 'kar', 'alak', 'perem', 'stil', 'felirat', 's2', 's3', 'v1', 'v2'];
const alapok = id => { const t = Mag.termek(id); return {...t.alap, s2: t.mezok[1]?.[1] || '', s3: t.mezok[2]?.[1] || ''}; };
const beallitas = id => ({...alapok(id), ...sajat[id]});
function megjegyez() { const o = {szin: sajat[most]?.szin || {}, all: sajat[most]?.all || ''}; for (const k of TIPUSE) o[k] = $(k) ? (CS.includes(k) ? +$(k).value : $(k).value) : ertek(k); sajat[most] = o; }
// Az ajándék saját választói (pl. sapka, tárgy) és kész összeállításai
function valasztok(T) {
  $('d-valasztok').hidden = !T.valasztok; $('d-alkalom').hidden = !T.alkalmak;
  [1, 2].forEach(i => { const q = T.valasztok?.[i - 1]; $('d-v' + i).hidden = !q; $('c-v' + i).textContent = q?.nev || ''; $('v' + i).innerHTML = (q?.ertekek || []).map(([e, n]) => `<option value="${jelol(e)}">${jelol(n)}</option>`).join(''); });
  $('alkalmak').innerHTML = (T.alkalmak || []).map(([n], i) => `<button type="button" data-alkalom="${i}">${jelol(n)}</button>`).join('');
}
$('alkalmak').onclick = e => {
  const g = e.target.closest('[data-alkalom]'), q = g && Mag.termek(most).alkalmak?.[+g.dataset.alkalom]; if (!q) return;
  megjegyez(); multSzin.push([most, JSON.stringify(sajat[most].szin)]); $('vissza').disabled = false;
  Object.assign(sajat[most], q[1], {szin: {...q[2]}}); betolt(most); frissit();
};
function betolt(id) { most = id; const o = beallitas(id); valasztok(Mag.termek(id)); for (const k of TIPUSE) if ($(k)) $(k).value = o[k]; else for (const e of urlap.elements[k]) e.checked = e.value === o[k]; csoportra(Mag.termek(id).csoport); }
function csoportra(cs) { for (const e of urlap.elements.csop) e.checked = e.value === cs; for (const t of Mag.TERMEK) $('f-' + t.id).parentElement.hidden = t.csoport !== cs; const van = Mag.CSOPORT.sajat.length; $('ures').hidden = cs !== 'sajat' || van > 0; const T = Mag.termek(most); $('d-kezel').hidden = !(T.modell || T.csomag) || T.csoport !== cs; }

const ertek = n => urlap.elements[n].value;
const allapot = () => ({v: Object.fromEntries(SZOVEG.map(i => [i, $(i).value])), r: Object.fromEntries(RADIO.map(n => [n, ertek(n)])), f: fotoAllapot?.(), t: $('tobb').open, sajat: Object.fromEntries(Object.entries(sajat).filter(([k]) => !k.startsWith('m_'))), egyeni, kep: Mag.kepJel && JSON.stringify(Mag.kepJel).length < 200000 ? Mag.kepJel : null});
function visszatolt(a) {
  if (!a || !a.v || !a.r) return;
  if (Array.isArray(a.kep) && a.kep.every(p => Array.isArray(p) && p.length > 2 && p.every(q => Array.isArray(q) && isFinite(q[0]) && isFinite(q[1])))) { Mag.kepJel = a.kep; $('kep-nev').textContent = 'A legutóbbi kép megmaradt.'; }
  if (/^#[0-9a-f]{6}$/i.test(a.egyeni)) { egyeni = a.egyeni; paletta(); }
  for (const i of SZOVEG) if (typeof a.v[i] === 'string') $(i).value = a.v[i];
  for (const n of RADIO) for (const e of urlap.elements[n]) if (e.value === a.r[n]) e.checked = true;
  if (a.f) fotoVissza(a.f);
  $('tobb').open = !!a.t; most = Mag.termek(ertek('forma')).id;
  if (a.sajat && typeof a.sajat === 'object') { sajat = {...a.sajat, ...sajat}; betolt(most); }
  else { $('meret').value = alapok(most).meret; megjegyez(); }   // első változat mentése: a méretek megmaradnak
}
const mm = n => (Math.round(n * 10) / 10).toLocaleString('hu-HU') + ' mm';
const beall = () => ({...beallitas(most), forma: most, font: ertek('font')});
const mezok = (sor, b) => { const r = sor.split(';').map(x => x.trim()); return [r[0], r[1] || b.s2, r[2] || b.s3]; };
const listaMod = () => ertek('mennyi') === 'lista';
const nevek = () => $('lista').value.split('\n').map(s => s.trim().slice(0, 120)).filter(Boolean).slice(0, 60);

// --- 3D nézet ---
let rajzol = () => {}, mutat = () => {}, talal = () => null, atfest = () => {}, fenykep = null, kiskepes = null, fotoIllik = () => {}, fotoLatvany = () => {}, kulcsNullaz = () => {};
try {
  const vaszon = $('vaszon'), ren = new THREE.WebGLRenderer({canvas: vaszon, antialias: true, alpha: true, preserveDrawingBuffer: true});
  ren.setPixelRatio(Math.min(devicePixelRatio, 2)); ren.outputEncoding = THREE.sRGBEncoding;
  ren.shadowMap.enabled = true; ren.shadowMap.autoUpdate = false; ren.shadowMap.type = THREE.PCFSoftShadowMap;
  const szin = new THREE.Scene(), kam = new THREE.PerspectiveCamera(32, 1, 1, 4000), orb = new THREE.OrbitControls(kam, vaszon);
  orb.maxPolarAngle = Math.PI / 2 - .02; orb.enableDamping = false;
  const eg = new THREE.HemisphereLight(0xffffff, 0xb08088, .62); szin.add(eg);
  const nap = new THREE.DirectionalLight(0xffffff, .72); nap.castShadow = true; nap.shadow.mapSize.set(2048, 2048); nap.shadow.radius = 4; nap.shadow.normalBias = .15; szin.add(nap, nap.target);
  const talca = new THREE.Group();
  const lap = new THREE.Mesh(new THREE.BoxGeometry(256, 3, 256), new THREE.MeshStandardMaterial({color: new THREE.Color(0x5b3a46).convertSRGBToLinear(), roughness: .9})); lap.position.y = -1.55; lap.receiveShadow = true;
  const racs = new THREE.GridHelper(256, 16, new THREE.Color(0xa07a88).convertSRGBToLinear(), new THREE.Color(0x7a5562).convertSRGBToLinear()); talca.add(lap, racs); szin.add(talca);
  const targy = new THREE.Group(); szin.add(targy);
  const fenyAnyag = new THREE.MeshBasicMaterial({vertexColors: true, side: THREE.DoubleSide});
  const anyag = new THREE.MeshStandardMaterial({roughness: .55, metalness: 0, side: THREE.DoubleSide, vertexColors: true}); let testek = [];
  const HALOK = new WeakMap();              // a saját modellek hálója megmarad, névíráskor nem kell újraépíteni
  const halobol = h => {
    const k = HALOK.get(h); if (k) return k;
    const {V, T} = h, n = T.length, P = new Float32Array(n * 3), N = new Float32Array(n * 3);
    for (let i = 0, o = 0; i < n; i++) { const v = T[i] * 3; P[o++] = V[v]; P[o++] = V[v + 1]; P[o++] = V[v + 2]; }
    for (let i = 0; i < P.length; i += 9) {
      const ax = P[i+3] - P[i], ay = P[i+4] - P[i+1], az = P[i+5] - P[i+2], bx = P[i+6] - P[i], by = P[i+7] - P[i+1], bz = P[i+8] - P[i+2], x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx, l = Math.sqrt(x * x + y * y + z * z) || 1;
      N[i] = N[i+3] = N[i+6] = x / l; N[i+1] = N[i+4] = N[i+7] = y / l; N[i+2] = N[i+5] = N[i+8] = z / l;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.userData.r = h.r;
    if (n > 300000) { HALOK.set(h, g); g.userData.marad = true; } return g;
  };
  const egyben = d => {                     // talp és felső; userData.r: háromszög-tartományok részenként
    const cs = new THREE.Group();
    for (const h of [d.talp, d.felso]) { if (!h.T.length) continue; const m = new THREE.Mesh(halobol(h), anyag); m.castShadow = m.receiveShadow = true; m.userData.r = h.r; testek.push(m); cs.add(m); }
    return cs;
  };
  // Színezés újraépítés nélkül; elo: húzás közbeni előnézet {nev, db, c}
  atfest = elo => {
    const f = szinFn(), t = new THREE.Color();
    for (const m of testek) {
      const a = m.geometry.attributes.color, A = a.array, volt = m.geometry.userData.szinek ||= []; let uj = false;
      m.userData.r.forEach((q, j) => {
        const c = elo && elo.nev === q.nev && (elo.db === null || elo.db === q.db) ? elo.c : f(q); if (volt[j] === c) return; volt[j] = c; uj = true;   // csak azt színezi, ami változott
        t.set(c).convertSRGBToLinear(); for (let i = q.a * 9; i < q.b * 9; i += 3) { A[i] = t.r; A[i+1] = t.g; A[i+2] = t.b; }
      }); if (uj) a.needsUpdate = true;
    }
    rajzol();
  };
  // Melyik rész van az egér alatt: egyetlen képpontra kirajzolja a részek sorszámát színként
  const pontKep = new THREE.WebGLRenderTarget(1, 1), pontSzin = new THREE.Scene(), pontAnyag = new THREE.ShaderMaterial({side: THREE.DoubleSide, vertexShader: 'attribute vec4 sorszam; varying vec4 s; void main() { s = sorszam; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec4 s; void main() { gl_FragColor = vec4(s.rgb, 1.0); }'}), pontBajt = new Uint8Array(4);
  talal = (x, y) => {
    const r = vaszon.getBoundingClientRect(); if (x < r.left || x >= r.right || y < r.top || y >= r.bottom || !testek.length) return null;
    const lista = []; targy.updateMatrixWorld(true); pontSzin.clear();
    for (const m of testek) {
      const g = m.geometry; if (!g.attributes.sorszam) { const S = new Uint8Array(g.attributes.position.count * 4); m.userData.r.forEach((q, j) => { for (let i = q.a * 12; i < q.b * 12; i += 4) { S[i] = j & 255; S[i+1] = j >> 8 & 255; } }); g.setAttribute('sorszam', new THREE.BufferAttribute(S, 4, true)); }
      const a = new THREE.Mesh(g, pontAnyag.clone()); a.material.fragmentShader = `varying vec4 s; void main() { gl_FragColor = vec4(s.rg, ${((lista.length + 1) / 255).toFixed(6)}, 1.0); }`; a.matrixAutoUpdate = false; a.matrix.copy(m.matrixWorld); a.frustumCulled = false; lista.push(m); pontSzin.add(a); if (lista.length > 250) break;
    }
    const hatter = ren.getClearColor(new THREE.Color()).clone(), at = ren.getClearAlpha();
    kam.setViewOffset(r.width, r.height, x - r.left, y - r.top, 1, 1); ren.setRenderTarget(pontKep); ren.setClearColor(0, 0); ren.clear(); ren.render(pontSzin, kam); ren.readRenderTargetPixels(pontKep, 0, 0, 1, 1, pontBajt);
    ren.setRenderTarget(null); ren.setClearColor(hatter, at); kam.clearViewOffset(); for (const a of pontSzin.children) a.material.dispose();
    const m = lista[pontBajt[2] - 1], q = m?.userData.r[pontBajt[0] + pontBajt[1] * 256]; return q ? {nev: q.nev, db: q.db} : null;
  };
  let kulcs = ''; kulcsNullaz = () => { kulcs = ''; };
  // Képkockánként legfeljebb egyszer rajzol; az árnyékot csak akkor számolja újra, ha a tárgy vagy a fény változott
  let kocka = 0; const arnyek = () => { ren.shadowMap.needsUpdate = true; };
  rajzol = () => { if (!kocka) kocka = requestAnimationFrame(() => { kocka = 0; ren.render(szin, kam); }); };
  // Gyenge gépen forgatás közben kisebb felbontással rajzol, elengedéskor újra élesen
  { const teljes = Math.min(devicePixelRatio, 2); let ido = 0, lassu = 0, arany = teljes, forog = false;
    const meretez = a => { if (ren.getPixelRatio() !== a) ren.setPixelRatio(a); };
    orb.addEventListener('start', () => { forog = true; ido = 0; lassu = 0; const lep = t => { if (!forog) return; if (ido && t - ido > 45) lassu++; else if (lassu) lassu -= .5; ido = t; if (lassu >= 4 && arany > .5) { arany = Math.max(.5, arany * .7); lassu = 0; } meretez(arany); requestAnimationFrame(lep); }; if (!fotoban) requestAnimationFrame(lep); });
    orb.addEventListener('end', () => { forog = false; meretez(teljes); rajzol(); }); }
  const halo = ({V, T}, a, feny) => { if (!T.length) return new THREE.Group(); let g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(V, 3)); g.setIndex(T); if (feny) { const C = []; for (const l of feny) { const q = .06 + .94 * l ** 1.6; C.push(q, q * .86, q * .62); } g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); a = fenyAnyag; } g = g.toNonIndexed(); g.computeVertexNormals(); const m = new THREE.Mesh(g, a); m.castShadow = m.receiveShadow = true; return m; };
  mutat = (elemek, all) => {           // elemek: [{d,x,y}] a tálcán; all: álló névtábla
    targy.traverse(o => o.geometry && !o.geometry.userData.marad && o.geometry.dispose()); targy.clear(); testek = []; arnyek();
    for (const {d, x, y} of elemek) {
      const g = new THREE.Group(); const n = !listaMod() && d.nezet || d; if (fotoban && ertek('fallas') === 'allo') all = true; g.add(d.feny ? halo(n.talp, fenyAnyag, d.feny) : egyben(n));
      if (all) g.position.set(-n.sz / 2, 0, -n.v / 2); else { g.rotation.x = -Math.PI / 2; g.position.set(x - 128, 0, 128 - y); }
      targy.add(g);
    }
    atfest();
    if (fotoban) return fotoIllik(false);
    if (!elemek.length) return rajzol();
    const d = elemek[0].d, tobb = listaMod(), w = tobb ? 250 : (d.nezet?.sz || d.sz) * (most === 'kettos' ? .74 : 1), h = tobb ? 250 : d.kamera ? Math.max(d.nezet?.v || d.v, d.m * .6) : d.m, ter = !tobb && !!d.kamera;
    const uj = [most, tobb, all, $('st-c').checked + '' + $('st-b').checked, kam.aspect.toFixed(2), Math.round(Math.log2(Math.max(w, h * 1.5)) * 3)].join();
    const kp = new THREE.Vector3(0, all ? h * .42 : ter ? (d.nezet?.v || d.v) / 2 : 0, 0), R = Math.max(w, h) * 1.4 + 20;
    nap.position.set(-R * .7, R * 1.5, R * .8); Object.assign(nap.shadow.camera, {left: -R, right: R, top: R, bottom: -R, near: 1, far: R * 5}); nap.shadow.camera.updateProjectionMatrix(); kam.near = Math.max(.5, R / 100); kam.far = R * 20 + 1500; kam.updateProjectionMatrix();
    if (uj !== kulcs) {                // csak akkor igazít a kamerán, ha tényleg más méretű lett
      kulcs = uj;
      const f = Math.tan(kam.fov * Math.PI / 360), tav = Math.max(w / 2 / (f * kam.aspect), h / 2 / f) * 1.3 + 25 + (ter ? d.m / 2 : 0);
      kam.position.copy(kp).add(new THREE.Vector3(...(ter ? d.kamera : all ? [.35, .3, 1] : [.0, 1, .62])).normalize().multiplyScalar(tav));
      orb.target.copy(kp); orb.update();
    }
    rajzol();
  };
  // ---- termékkép: a keret pontosan azt mutatja, ami a fájlba kerül ----
  const padlo = new THREE.Mesh(new THREE.PlaneGeometry(6000, 6000), new THREE.ShadowMaterial({opacity: .24})); padlo.rotation.x = -Math.PI / 2; padlo.position.y = -.06; padlo.receiveShadow = true; padlo.visible = false; szin.add(padlo);
  let irany = new THREE.Vector3(.55, .5, 1);
  const keret = () => { const r = vaszon.getBoundingClientRect(), a = +ertek('farany'), sz = r.width - 276, m = r.height - 100, w = Math.max(60, Math.min(sz, m * a)); return {w, h: w / a, sw: r.width, sh: r.height}; };
  const hatter = () => {
    if (!fotoban || F.hatter === 'atlatszo') return null;
    const c = new THREE.Color(F.hatter); if (!$('f-atmenet').checked) return c.convertSRGBToLinear();
    const v = Object.assign(document.createElement('canvas'), {width: 8, height: 512}), x = v.getContext('2d'), g = x.createLinearGradient(0, 0, 0, 512), l = c.getHSL({});
    g.addColorStop(0, '#' + new THREE.Color().setHSL(l.h, l.s, Math.min(1, l.l + .06)).getHexString()); g.addColorStop(.55, F.hatter); g.addColorStop(1, '#' + new THREE.Color().setHSL(l.h, l.s, Math.max(0, l.l - .17)).getHexString()); x.fillStyle = g; x.fillRect(0, 0, 8, 512);
    const t = new THREE.CanvasTexture(v); t.encoding = THREE.sRGBEncoding; return t;
  };
  fotoLatvany = () => {                      // háttér, tálca, árnyék, fény
    arnyek(); talca.visible = !fotoban; padlo.visible = fotoban && $('f-arnyek').checked; szin.background?.dispose?.(); szin.background = hatter();
    const f = fotoban ? $('f-feny').value / 100 : 1; eg.intensity = .62 * f; nap.intensity = .72 * f; anyag.roughness = fotoban ? .95 - $('f-csill').value / 100 * .8 : .55; orb.maxPolarAngle = fotoban ? Math.PI * .98 : Math.PI / 2 - .02;
    const k = keret(), e = $('keret').style; e.width = k.w + 'px'; e.height = k.h + 'px'; e.left = (k.sw - k.w) / 2 + 'px'; e.top = (k.sh - k.h) / 2 + 'px';
    $('szinpad').classList.toggle('sakk', fotoban && F.hatter === 'atlatszo'); rajzol();
  };
  // A tárgy pontosan középen, a kért üres hellyel. uj: megadott irányból; különben a mostani irányból.
  fotoIllik = uj => {
    fotoLatvany(); if (!testek.length && !targy.children.length) return;
    if (uj) irany.set(...uj); else if (uj === false && kam.position.distanceTo(orb.target) > 1 && fotoban === 2) irany.copy(kam.position).sub(orb.target);
    fotoban = 2; irany.normalize(); szin.updateMatrixWorld(true);
    const P = []; targy.traverse(o => { const a = o.geometry?.attributes.position; if (!a) return; const l = Math.max(1, Math.floor(a.count / 6000)); for (let i = 0; i < a.count; i += l) P.push(new THREE.Vector3().fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld)); }); if (!P.length) return;
    const B = new THREE.Box3().setFromPoints(P), c = B.getCenter(new THREE.Vector3()), R = B.getSize(new THREE.Vector3()).length() / 2 + .1, k = keret(), mg = 1 - $('f-margo').value / 50, kx = k.w / k.sw * mg, ky = k.h / k.sh * mg, q = new THREE.Vector3();
    nap.target.position.copy(c); nap.position.copy(c).add(new THREE.Vector3(-.7, 1.5, .8).normalize().multiplyScalar(R * 4)); Object.assign(nap.shadow.camera, {left: -R * 1.6, right: R * 1.6, top: R * 1.6, bottom: -R * 1.6, near: .1, far: R * 9}); nap.shadow.camera.updateProjectionMatrix();
    arnyek(); let t = R * 5; const cel = c.clone();
    for (let n = 0; n < 14; n++) {
      kam.position.copy(cel).addScaledVector(irany, t); kam.near = Math.max(.1, t - R * 3); kam.far = t + R * 60; kam.lookAt(cel); kam.updateProjectionMatrix(); kam.updateMatrixWorld(true);
      let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for (const p of P) { q.copy(p).project(kam); x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); }
      const f = Math.tan(kam.fov * Math.PI / 360) * t, jobb = new THREE.Vector3().setFromMatrixColumn(kam.matrixWorld, 0), fel = new THREE.Vector3().setFromMatrixColumn(kam.matrixWorld, 1);
      cel.addScaledVector(jobb, (x0 + x1) / 2 * f * kam.aspect).addScaledVector(fel, (y0 + y1) / 2 * f); t *= Math.max((x1 - x0) / 2 / kx, (y1 - y0) / 2 / ky); t = Math.max(t, R * 1.15);
    }
    kam.position.copy(cel).addScaledVector(irany, t); orb.target.copy(cel); orb.update(); rajzol();
  };
  const kivag = (w, h, tipus, minoseg) => new Promise(ok => {   // a keret tartalma w × h képpontban
    const v = ren.getSize(new THREE.Vector2()), pr = ren.getPixelRatio(), k = keret(), W = k.sw * w / k.w, H = k.sh * h / k.h;
    ren.setPixelRatio(1); ren.setSize(w, h, false); kam.setViewOffset(W, H, (W - w) / 2, (H - h) / 2, w, h); ren.render(szin, kam);
    if (kocka) { cancelAnimationFrame(kocka); kocka = 0; }
    vaszon.toBlob(b => { kam.clearViewOffset(); ren.setPixelRatio(pr); ren.setSize(v.x, v.y, false); kam.updateProjectionMatrix(); rajzol(); ok(b); }, 'image/' + tipus, minoseg);
  });
  fenykep = () => { const a = +ertek('farany'), m = +ertek('fmeret'), t = F.hatter === 'atlatszo' ? 'png' : ertek('fform'); return kivag(Math.round(a >= 1 ? m : m * a), Math.round(a >= 1 ? m / a : m), t, .93); };
  // kis átlátszó kép a választóhoz
  kiskepes = () => {
    if (!testek.length || fotoban) return '';
    const v = ren.getSize(new THREE.Vector2()), pr = ren.getPixelRatio(), a = kam.aspect, hp = kam.position.clone(), hq = kam.quaternion.clone(), n = kam.near, fr = kam.far;
    const B = new THREE.Box3().setFromObject(targy), c = B.getCenter(new THREE.Vector3()), R = B.getSize(new THREE.Vector3()).length() / 2; talca.visible = false;
    ren.setPixelRatio(1); ren.setSize(240, 184, false); kam.aspect = 240 / 184; const t = R / Math.sin(kam.fov * Math.PI / 360) * .92; kam.position.copy(c).add(new THREE.Vector3(.45, .8, 1).normalize().multiplyScalar(t)); kam.lookAt(c); kam.near = t * .05; kam.far = t * 4; kam.updateProjectionMatrix(); ren.render(szin, kam);
    const k = vaszon.toDataURL('image/png'); talca.visible = true; ren.setPixelRatio(pr); ren.setSize(v.x, v.y, false); kam.aspect = a; kam.position.copy(hp); kam.quaternion.copy(hq); kam.near = n; kam.far = fr; kam.updateProjectionMatrix(); rajzol(); return k;
  };
  const nezz = j => { const t = kam.position.distanceTo(orb.target); kam.position.copy(orb.target).add(new THREE.Vector3(j * .72, .22, .72).normalize().multiplyScalar(t)); orb.update(); rajzol(); };
  $('n-a').onclick = () => nezz(-1); $('n-b').onclick = () => nezz(1);
  orb.addEventListener('change', () => rajzol());
  const meretezo = new ResizeObserver(() => { const r = vaszon.parentElement.getBoundingClientRect(); if (!r.width) return; ren.setSize(r.width, r.height, false); kam.aspect = r.width / r.height; kam.updateProjectionMatrix(); fotoban ? fotoIllik(false) : (kulcs = '', frissit()); });
  meretezo.observe(vaszon.parentElement);
} catch (e) { console.error(e); }

// --- frissítés ---
let kesz = [], lapok = [], fontokMegvannak = false, utem = 0, mintaElozo = null;
let adag = null;
function frissit(egyszerre) {
  if (!fontokMegvannak) return; clearTimeout(utem); const t0 = performance.now();
  const b = beall(), lista = listaMod(), tabla = b.forma === 'tabla', T = Mag.termek(b.forma);
  $('d-nev').hidden = lista; $('d-lista').hidden = !lista; $('c-nev').textContent = T.mezok[0][0];
  [2, 3].forEach(i => { const m = T.mezok[i - 1]; $('d-s' + i).hidden = !m; if (m) $('c-s' + i).textContent = m[0]; });
  $('lista-sugo').textContent = T.mezok[1] ? `Soronként eltérhet a többi mező is, pontosvesszővel: Zsófi; ${T.mezok[1][1] || 'második sor'}` : '';
  $('d-tobbi').hidden = !T.mezok[1] && !T.tipp; $('tipp').hidden = !T.tipp; $('tipp').textContent = T.tipp || '';
  const st = !!T.modell, nevvel = !st || b.felirat === 'van', lyukas = !st && !['tabla', 'magnes', 'torta', 'virag'].includes(b.forma), lapos = T.alak === 'tegla'; $('d-talpV').hidden = false;
  $('d-hely').hidden = !st || !nevvel; $('d-felirat').hidden = $('d-allas').hidden = !st; $('d-nev').hidden = lista || !nevvel; $('d-lista').hidden = !lista;
  $('d-mod').hidden = $('d-talpV').hidden = st; $('d-kep').hidden = b.jel !== 'kep';
  $('d-kar').hidden = !lyukas || T.alak === 'puzzle'; $('k-fel').parentElement.hidden = lapos; $('k-ketto').parentElement.hidden = !lapos;
  $('d-lyuk').hidden = !lyukas || b.kar === 'nincs'; $('d-sarok').hidden = !(b.forma === 'bileta' || lapos || T.alak === 'rendszam' || T.alak === 'puzzle');
  $('d-alak').hidden = T.alak !== 'kerek'; $('d-perem').hidden = !T.alak || b.mod === 'mely';
  $('d-meret').hidden = !T.alak; $('d-magas').hidden = !!T.alak; $('d-szegely').hidden = !!T.alak || st;
  $('c-betuV').textContent = b.mod === 'mely' ? 'Bemélyedés mélysége' : 'Betű kiemelkedése';
  for (const i of CS) $('o-' + i).textContent = i === 'forg' ? b[i] + '°' : i === 'valt' ? b[i] : i === 'px' || i === 'py' ? b[i] + '%' : mm(b[i]);
  $('d-valasztok').hidden = !T.valasztok; $('d-alkalom').hidden = !T.alkalmak;
  if (T.ter) {                              // térbeli ajándék: csak a hozzá tartozó beállítások látszanak
    for (const i of ['kar', 'lyuk', 'sarok', 'perem', 'hely', 'mod', 'betuV', 'szegely']) $('d-' + i).hidden = true;
    for (const i of ['meret', 'magas', 'talpV']) $('d-' + i).hidden = !T.csuszkak[i];
    $('d-alak').hidden = !T.van.includes('alak'); if (!T.van.includes('jel')) $('d-kep').hidden = true;
  } else $('d-betuV').hidden = false;
  if (st) { $('d-magas').hidden = $('d-betuV').hidden = !nevvel; }
  $('d-hossz').hidden = !T.csuszkak?.hossz; $('d-valt').hidden = !T.csuszkak?.valt;
  $('tobb').hidden = !!T.ter && !T.csuszkak.talpV || !nevvel;
  $('c-meret').textContent = T.csuszkak?.meret || 'Tárgy szélessége'; $('c-talpV').textContent = T.csuszkak?.talpV || 'Talp vastagsága';
  $('d-betu').hidden = T.ter && !T.van.includes('font') || !nevvel; $('d-jel').hidden = T.ter && !T.van.includes('jel') || !nevvel;
  $('d-foto').hidden = b.forma !== 'litofan'; $('d-hang').hidden = b.forma !== 'hang'; $('nezo').hidden = b.forma !== 'kettos' || lista;
  $('d-stil').hidden = !T.stilek; ['a', 'b', 'c'].forEach((k, i) => { const e = $('st-' + k), n = T.stilek?.[i]; e.parentElement.hidden = !n; e.nextElementSibling.textContent = n || ''; });
  $('o-kuszob').textContent = Math.round($('kuszob').value / 2.55) + '%';
  const minta = (lista ? (nevek()[0] || '').split(';')[0].trim() : $('nev').value.trim()) || 'Név', rovid = [...minta].slice(0, 12).join('');
  if (rovid !== mintaElozo) { mintaElozo = rovid; for (const [id] of BETUK) $('t-' + id).nextElementSibling.innerHTML = Mag.mintaSvg(id, rovid); }
  if (st && !Mag.modellek.get(most)) { kesz = []; mutat([], false); $('meret').textContent = 'Modell betöltése…'; $('baj').hidden = true; gombok(true); modellTolt(most); kiskepek(minta); return; }
  const kell = lista && nevvel ? nevek().map(n => mezok(n, b)) : [[$('nev').value, b.s2, b.s3]];
  // Hosszú lista adagokban készül, közben a program nem áll meg
  const lk = JSON.stringify([kell, {...b, szin: b.forma === 'doboz' ? b.szin : 0}]); if (adag?.k !== lk) adag = {k: lk, d: []};
  while (adag.d.length < kell.length) {
    adag.d.push(Mag.darab(kell[adag.d.length], b));
    if (egyszerre !== true && adag.d.length < kell.length && performance.now() - t0 > 60) { $('meret').textContent = `Készítem a listát: ${adag.d.length} / ${kell.length}`; gombok(true); utem = setTimeout(frissit, 5); return; }
  }
  kesz = adag.d.filter(Boolean); adag = null;
  reszLista();
  kiskepek(minta);
  lapok = Mag.talcak(kesz);
  const baj = []; const lsok = lista && nevvel;
  if (kesz.length) {
    if (lsok && !fotoban) mutat(lapok[0], false);
    else { const n = kesz[0].nezet || kesz[0]; mutat([{d: kesz[0], x: 128 - n.sz / 2, y: 128 - n.m / 2}], tabla); }
    const d = kesz[0], g = Math.max(1, Math.round(kesz.reduce((s, k) => s + k.cm3, 0) * 1.24));
    $('meret').textContent = lista ? `${kesz.length} darab, ${lapok.length} tálcán${lapok.length > 1 ? ' (az első látszik)' : ''}, tömören ${g} g PLA` : `${mm(d.sz)} × ${mm(d.m)} × ${mm(d.v)}, tömören ${g} g PLA`;
    const nagy = kesz.filter(k => k.sz > 230 || k.m > 244 || k.v > 250), h = [...new Set(kesz.flatMap(k => k.hianyzik))];
    if (nagy.length) baj.push(`Nem fér a tálcára: ${nagy.map(k => k.nev).join(', ')}. ${st ? '' : 'Vedd kisebbre a méretet.'}`);
    if (kesz.some(k => k.szuk)) baj.push('Hosszú a név ehhez az átmérőhöz, a betűk összenyomódnak. Növeld az átmérőt.');
    if (kesz.some(k => k.szukBelul)) baj.push('A tollaknak szűk lesz belül. Növeld a méretet, vagy válassz vastagabb betűt.');
    if (h.length) baj.push(`Ez a betűtípus nem ismeri: ${h.join(' ')}`);
    if (kesz.some(k => k.vekony)) baj.push('0,4-es fúvókának túl vékony rész van a betűkben. Nagyobb vagy vastagabb betű kell.');
    if (kesz.some(k => k.nincsMagnes)) baj.push('Nem fér el a mágnes helye. Növeld a betűt vagy a szegélyt.');
    if (kesz.some(k => k.darab > 1)) baj.push('A talp több darabra esik szét. Növeld a szegélyt.');
    if (kesz.some(k => k.log)) baj.push('A felirat egy része a levegőben lóg. Told arrébb, vagy vedd kisebbre a betűt.');
    if (b.jel === 'kep' && !Mag.kepJel) baj.push('Tölts be egy képet a Jel résznél.');
    if (tabla && kesz.some(k => k.m > k.v * 4.5)) baj.push('Könnyen felborulhat, vastagabb talp kell alá.');
  } else { mutat([], false); $('meret').textContent = lista ? b.forma === 'litofan' && !Mag.foto ? 'Tölts be egy fényképet.' : 'Írj be legalább egy nevet.' : b.forma === 'litofan' ? 'Tölts be egy fényképet.' : 'Írj be egy nevet.'; }
  $('baj').hidden = !baj.length; $('baj').textContent = baj[0] || '';
  $('g-3mf').textContent = lista ? (lapok.length > 1 ? `${lapok.length} tálca` : 'Tálca') : '3MF';
  $('g-masik').textContent = lista ? 'ZIP' : 'STL';
  $('g-mind').hidden = lista || st;
  gombok(!kesz.length);
  allapotMentes(); if (st) kiskepKell(most); epitIdo = performance.now() - t0;
}
const gombok = ki => { for (const i of ['g-bambu', 'g-3mf', 'g-masik', 'g-kep', 'g-mind', 'g-kepment', 'g-kepmind']) $(i).disabled = ki || (i.startsWith('g-kep') && !fenykep); };
// Részek listája, és mit kell tudni a színek nyomtatásáról
function reszLista() {
  const d = kesz[0], fest = !!d && !d.feny; $('d-szin').hidden = $('paletta').hidden = !fest; $('uzenet').hidden = !fest; if (!fest) return;
  const f = szinFn(), sz = beallitas(most).szin || {}, n = d.nezet || d, nevek = [...new Set([...n.talp.r, ...n.felso.r].map(q => q.nev))], elso = new Map([...n.talp.r, ...n.felso.r].reverse().map(q => [q.nev, q]));
  const html = nevek.map((nev, i) => { const e = Object.keys(sz).filter(k => k.startsWith(nev + '#')).length; return `<label><input type="color" data-resz="${jelol(nev)}" id="resz-${i}" value="${f({...elso.get(nev), db: -1})}"><span>${jelol(nev)}${e ? `<small>${e} egyedi darab</small>` : ''}</span></label>`; }).join('');
  if ($('reszek').innerHTML !== html && document.activeElement?.dataset?.resz === undefined) $('reszek').innerHTML = html;
  const o = Mag.osszesito(d, f), nm = c => (SZINEK.find(q => q[0].toUpperCase() === c) || [])[1]?.toLowerCase() || 'saját szín';
  $('uzenet').textContent = o.szinek.length < 2 ? 'Egy színnel nyomtatható.' : o.utk ? `${o.szinek.length} szín, AMS kell hozzá: a(z) „${o.utk[0].nev}” és a(z) „${o.utk[1].nev}” egy magasságban van.` : `AMS nélkül is megy, filamentcserével: ${o.cserek.map(c => `${mm(c.z)}-nél „${c.nev}”${nm(c.c) === 'saját szín' ? '' : ` (${nm(c.c)})`}`).join(', ')}.`;
}
// --- színezés: húzás a palettáról, vagy szín kiválasztása és koppintás ---
const multSzin = [];
function fest(nev, db, c) {
  if (!sajat[most]) megjegyez();
  const o = sajat[most].szin = {...sajat[most].szin}; multSzin.push([most, JSON.stringify(o)]); if (multSzin.length > 60) multSzin.shift();
  if (db === null) { for (const k of Object.keys(o)) if (k.startsWith(nev + '#')) delete o[k]; o[nev] = c; } else o[nev + '#' + db] = c;
  $('vissza').disabled = false; szol(''); festUtan();
}
function festUtan() {
  if (most === 'doboz') return frissit();      // a doboz nevénél a színezés a testet is változtatja
  atfest(); reszLista(); kiskepek(mintaElozo || 'Név'); allapotMentes(); if (Mag.termek(most).modell) kiskepKell(most, true);
}
function visszavon() { const q = multSzin.pop(); if (!q) return; if (sajat[q[0]]) sajat[q[0]].szin = JSON.parse(q[1]); $('vissza').disabled = !multSzin.length; festUtan(); }
$('vissza').onclick = visszavon;
$('szinalap').onclick = () => { if (!sajat[most]) megjegyez(); multSzin.push([most, JSON.stringify(sajat[most].szin || {})]); sajat[most].szin = {}; $('vissza').disabled = false; festUtan(); };
addEventListener('keydown', e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !/^(text|textarea)$/.test(e.target.type || '')) { e.preventDefault(); visszavon(); } if (e.key === 'Escape' && ecset) { ecset = null; paletta(); } });
const cimke = (q, x, y) => { const c = $('reszcim'), r = $('szinpad').getBoundingClientRect(); c.hidden = !q; if (q) { c.textContent = q.nev + ($('h-egy').checked ? ' (1 darab)' : ''); c.style.left = Math.min(r.width - 70, Math.max(70, x - r.left)) + 'px'; c.style.top = Math.max(60, y - r.top) + 'px'; } };
const celpont = q => q && {nev: q.nev, db: $('h-egy').checked ? q.db : null};
let huz = null, kepkocka = 0;
$('paletta').addEventListener('pointerdown', e => {
  const g = e.target.closest('button[data-c]'); if (!g || e.button) return; e.preventDefault();
  huz = {c: g.dataset.c, x: e.clientX, y: e.clientY, mozog: false, id: e.pointerId}; $('paletta').setPointerCapture(e.pointerId);
});
$('paletta').addEventListener('pointermove', e => {
  if (!huz || e.pointerId !== huz.id) return;
  if (!huz.mozog) { if (Math.hypot(e.clientX - huz.x, e.clientY - huz.y) < 6) return; huz.mozog = true; huz.g = Object.assign(document.createElement('div'), {className: 'golyo'}); huz.g.style.background = huz.c; document.body.append(huz.g); }
  huz.g.style.left = e.clientX + 'px'; huz.g.style.top = e.clientY + 'px'; huz.px = e.clientX; huz.py = e.clientY;
  if (!kepkocka) kepkocka = requestAnimationFrame(() => { kepkocka = 0; if (!huz) return; const q = celpont(talal(huz.px, huz.py)), k = JSON.stringify(q); cimke(q, huz.px, huz.py); if (k !== huz.k) { huz.k = k; atfest(q && {...q, c: huz.c}); } });
});
const huzVege = e => {
  if (!huz || e.pointerId !== huz.id) return; const h = huz; huz = null; h.g?.remove(); cimke(null);
  if (e.type === 'pointercancel') return atfest();
  if (!h.mozog) { ecset = ecset === h.c ? null : h.c; return paletta(); }
  const q = celpont(talal(e.clientX, e.clientY)); q ? fest(q.nev, q.db, h.c) : atfest();
};
$('paletta').addEventListener('pointerup', huzVege); $('paletta').addEventListener('pointercancel', huzVege);
$('paletta').addEventListener('click', e => { const g = e.target.closest('button[data-c]'); if (g && !e.detail) { ecset = ecset === g.dataset.c ? null : g.dataset.c; paletta(); } });   // billentyűzet
$('paletta').addEventListener('input', e => { if (e.target.id !== 'egyeni') return; egyeni = e.target.value; const g = $('paletta').querySelectorAll('button'); ecset = egyeni; g.forEach(q => q.setAttribute('aria-pressed', 'false')); const u = g[g.length - 1]; u.dataset.c = egyeni; u.style.background = egyeni; u.setAttribute('aria-pressed', 'true'); $('szinpad').classList.add('ecset'); });
{ let le = null;
  $('vaszon').addEventListener('pointerdown', e => { le = [e.clientX, e.clientY]; }, true);
  $('vaszon').addEventListener('pointermove', e => { if (!ecset || e.buttons || e.pointerType === 'touch') return; const x = e.clientX, y = e.clientY; if (!kepkocka) kepkocka = requestAnimationFrame(() => { kepkocka = 0; cimke(celpont(talal(x, y)), x, y); }); });
  $('vaszon').addEventListener('pointerleave', () => cimke(null));
  addEventListener('pointerup', e => { if (!le || e.target !== $('vaszon')) { le = null; return; } const t = Math.hypot(e.clientX - le[0], e.clientY - le[1]); le = null; if (ecset && t < 6) { const q = celpont(talal(e.clientX, e.clientY)); if (q) fest(q.nev, q.db, ecset); } }, true);
}
// A választó kis képei a beírt névvel, egyenként rajzolva, hogy a gépelés ne akadjon
const KISKEPEK = new Map(), tetlen = window.requestIdleCallback ? f => requestIdleCallback(f, {timeout: 1500}) : f => setTimeout(f, 30);
let kepNev = 'Név', kepSor = 0;
function kiskepek(nev) {
  kepNev = nev; clearTimeout(kepIdo); const en = ++kepSor, cs = ertek('csop'), sor = Mag.TERMEK.filter(t => t.csoport === cs);   // csak a látható fül; a többi akkor, amikor odalépsz
  const lep = () => {
    if (en !== kepSor) return; const t = sor.shift(); if (!t) return; const h = $('f-' + t.id)?.nextElementSibling; if (!h) return lep();
    if (t.modell) { const k = t.kiskep || ''; if (kepKulcs[t.id] !== k) { kepKulcs[t.id] = k; h.replaceChildren(); if (k) h.append(Object.assign(new Image(), {src: k, alt: ''})); } return tetlen(lep); }
    const b = {...beallitas(t.id), forma: t.id, font: ertek('font')}, sz = alapSzinek(), k = t.id + (t.ter ? '' : JSON.stringify([nev, b, sz, b.jel === 'kep' && kepAdat?.nev + $('kuszob').value + $('fordit').checked]));
    if (kepKulcs[t.id] !== k) { let s = KISKEPEK.get(k); const volt = !!s; if (!s) { s = Mag.kepSvg([nev, b.s2, b.s3], b, sz); KISKEPEK.set(k, s); if (KISKEPEK.size > 200) KISKEPEK.delete(KISKEPEK.keys().next().value); } kepKulcs[t.id] = k; h.innerHTML = s; if (volt) return lep(); }
    tetlen(lep);
  };
  kepIdo = setTimeout(lep, KISKEPEK.size ? 350 : 20);
}
// Minél tovább tart egy ajándék elkészítése, annál tovább vár a következő leütésre
let epitIdo = 0;
const hamarosan = () => { clearTimeout(utem); utem = setTimeout(frissit, Math.min(300, Math.max(listaMod() ? 180 : 25, epitIdo * 2.5))); };
urlap.addEventListener('submit', e => e.preventDefault());
urlap.addEventListener('input', e => {
  szol('');
  if (e.target.type === 'file' || e.target.name === 'hatas') return;
  if (/^f-|^f(allas|arany|meret|form)$/.test(e.target.id && e.target.type !== 'radio' ? e.target.id : e.target.name)) return fotoValt(e.target);
  if (e.target.dataset.resz) return fest(e.target.dataset.resz, null, e.target.value);
  if (e.target.name === 'csop') { csoportra(e.target.value); return kiskepek(kepNev); }
  if (e.target.id === 'kuszob' || e.target.id === 'fordit') return kepbol();
  if (e.target.name === 'forma') { betolt(e.target.value); frissit(); } else { megjegyez(); hamarosan(); }
});
// --- saját kép és saját modell ---
let kepAdat = null;
function kepbol() {
  if (!kepAdat) return;
  const ok = Mag.kepbol(kepAdat.v, kepAdat.w, kepAdat.h, +$('kuszob').value, $('fordit').checked);
  $('kep-nev').textContent = ok ? kepAdat.nev : 'Ezzel a beállítással nem marad minta. Mozgasd a csúszkát.';
  kepKulcs = {}; frissit();
}
$('kep').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const im = new Image(), u = URL.createObjectURL(f);
  im.onerror = () => { URL.revokeObjectURL(u); $('kep-nev').textContent = 'Ezt a képet nem tudom megnyitni. JPG, PNG vagy SVG kell.'; };
  im.onload = () => {
    const a = im.naturalWidth || 400, b = im.naturalHeight || 400, k = 420 / Math.max(a, b), w = Math.max(8, Math.round(a * k)), h = Math.max(8, Math.round(b * k));
    const c = Object.assign(document.createElement('canvas'), {width: w, height: h}), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u);
    const d = x.getImageData(0, 0, w, h).data, v = new Float32Array(w * h);
    for (let i = 0; i < v.length; i++) v[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    kepAdat = {v, w, h, nev: f.name}; $('kep-all').hidden = false; kepbol();
  };
  im.src = u;
};
$('foto').onchange = e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  const im = new Image(), u = URL.createObjectURL(f);
  im.onerror = () => { URL.revokeObjectURL(u); $('foto-nev').textContent = 'Ezt a képet nem tudom megnyitni. JPG vagy PNG kell.'; };
  im.onload = () => {
    const a = im.naturalWidth || 400, b = im.naturalHeight || 400, k = Math.min(1, 520 / Math.max(a, b)), w = Math.max(8, Math.round(a * k)), h = Math.max(8, Math.round(b * k));
    const c = Object.assign(document.createElement('canvas'), {width: w, height: h}), x = c.getContext('2d');
    x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.imageSmoothingQuality = 'high'; x.drawImage(im, 0, 0, w, h); URL.revokeObjectURL(u);
    const d = x.getImageData(0, 0, w, h).data, v = new Float32Array(w * h); for (let i = 0; i < v.length; i++) v[i] = d[i * 4] * .3 + d[i * 4 + 1] * .59 + d[i * 4 + 2] * .11;
    const r = Float32Array.from(v).sort(), lo = r[r.length * .01 | 0], hi = Math.max(lo + 20, r[r.length * .99 | 0]);   // kontraszt széthúzása
    for (let i = 0; i < v.length; i++) v[i] = Math.min(255, Math.max(0, (v[i] - lo) / (hi - lo) * 255));
    Mag.foto = {v, w, h}; $('foto-nev').textContent = f.name; kulcsNullaz(); frissit();
  };
  im.src = u;
};
$('hang').onchange = async e => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  $('hang-nev').textContent = 'Betöltés…';
  try {
    const O = window.OfflineAudioContext || window.webkitOfflineAudioContext, a = await new O(1, 1, 44100).decodeAudioData(await f.arrayBuffer());
    const p = a.getChannelData(0), abl = Math.max(1, Math.round(a.sampleRate * .01)), e10 = [];
    for (let i = 0; i < p.length; i += abl) { let q = 0; for (let j = i; j < Math.min(p.length, i + abl); j++) q += p[j] * p[j]; e10.push(Math.sqrt(q / abl)); }
    const cs = Math.max(...e10); if (!(cs > .0005)) throw 0;
    let i0 = e10.findIndex(q => q > cs * .06), i1 = e10.length - 1; while (i1 > i0 && e10[i1] <= cs * .06) i1--;      // csend levágása az elején és a végén
    Mag.hang = e10.slice(Math.max(0, i0 - 2), i1 + 3).map(q => (q / cs) ** .75);
    $('hang-nev').textContent = `${f.name}: ${(Mag.hang.length / 100).toLocaleString('hu-HU', {maximumFractionDigits: 1})} másodperc hang`;
    frissit();
  } catch (x) { $('hang-nev').textContent = 'Ezt a hangot nem tudom beolvasni. MP3, WAV vagy M4A kell, és ne legyen néma.'; }
};
$('alap').onclick = () => { const {s2, s3} = beallitas(most); sajat[most] = {...alapok(most), s2, s3, szin: sajat[most]?.szin || {}, all: sajat[most]?.all || ''}; betolt(most); frissit(); };

// --- mentés ---
const fajlnev = s => s.replace(/[^\p{L}\p{N} _-]/gu, '').trim().replace(/\s+/g, '_') || 'ajandek';
function szol(s) { $('allapot').textContent = s; $('allapot').hidden = !s; $('mutasd').hidden = true; }
let utolsoUt = '';
// mod: 'ment' (hova mentse) vagy 'bambu' (menti és megnyitja a szeletelőben)
async function ment(nev, adatFv, mod = 'ment') {
  clearTimeout(utem); if (!fotoban) frissit(true);
  gombok(true); szol('Fájl készítése…');
  try {
    const v = await Hid.hiv(mod, nev, await Hid.b64(await adatFv()));
    if (v.hiba) szol(v.hiba); else if (v.megse) szol(''); else { szol(mod === 'bambu' ? 'Megnyitottam: ' + v.nev : 'Elmentve: ' + v.nev); utolsoUt = v.ut; $('mutasd').hidden = !Hid.van(); }
  } catch (e) { console.error(e); szol('Nem sikerült elkészíteni a fájlt.'); }
  gombok(false);
}
$('mutasd').onclick = () => Hid.hiv('mappaNyit', utolsoUt);
const szinek = () => szinFn();
async function zipbe(l) { const z = new JSZip(); for (const [n, d] of l) z.file(n, d); return z.generateAsync({type: 'uint8array'}); }
const nevvelLista = () => listaMod() && !(Mag.termek(most).modell && beallitas(most).felirat !== 'van');
const haromMfAdat = () => nevvelLista() && lapok.length > 1
  ? ['ajandekok_talcak.zip', async () => zipbe(await Promise.all(lapok.map(async (l, i) => [`talca_${i + 1}.3mf`, await Mag.haromMf(l, szinek())])))]
  : [nevvelLista() ? 'ajandekok_talca.3mf' : egyNev() + '.3mf', () => Mag.haromMf(nevvelLista() ? lapok[0] : [{d: kesz[0], x: 128 - kesz[0].sz / 2, y: 128 - kesz[0].m / 2}], szinek())];
const egyNev = () => fajlnev(kesz[0].nev) + (Mag.termek(most).modell ? '' : '_' + fajlnev(Mag.termek(most).nev));
$('g-3mf').onclick = () => ment(...haromMfAdat());
$('g-bambu').onclick = async () => {
  if (nevvelLista() && lapok.length > 1) for (let i = 0; i < lapok.length; i++) await ment(`talca_${i + 1}.3mf`, () => Mag.haromMf(lapok[i], szinek()), 'bambu');
  else ment(...haromMfAdat(), 'bambu');
};
$('g-masik').onclick = () => {
  if (!nevvelLista()) return ment(egyNev() + '.stl', async () => Mag.stl(kesz[0]));
  ment('ajandekok_kulon.zip', async () => zipbe(await Promise.all(kesz.map(async (d, i) => [`${String(i + 1).padStart(2, '0')}_${fajlnev(d.nev)}.3mf`, await Mag.haromMf([{d, x: 128 - d.sz / 2, y: 128 - d.m / 2}], szinek())]))));
};

$('g-mind').onclick = () => ment(fajlnev($('nev').value) + '_minden_ajandek.zip', async () => {
  const l = [];
  for (const t of Mag.TERMEK) {
    if (t.modell) continue;
    const b = {...beallitas(t.id), forma: t.id, font: ertek('font')}, d = Mag.darab([$('nev').value, b.s2, b.s3], b);
    if (d) l.push([`${fajlnev(d.nev)}_${fajlnev(t.nev)}.3mf`, await Mag.haromMf([{d, x: 128 - d.sz / 2, y: 128 - d.m / 2}], szinFn(t.id))]);
    await new Promise(r => setTimeout(r));
  }
  return zipbe(l);
});

