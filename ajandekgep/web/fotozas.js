// Termékkép: háttér, nézetek, képarány, méret, mentés
const F = {hatter: '#ffffff'};
const NEZETEK = [['ferde', 'Ferdén', [.6, .5, 1]], ['szembol', 'Szemből', [0, .08, 1]], ['balrol', 'Balról', [-.9, .35, .7]], ['felul', 'Felülről', [0, 1, .02]], ['hatul', 'Hátulról', [-.45, .4, -1]]];
const HATTEREK = [['#ffffff', 'Fehér'], ['#f2f2f2', 'Világosszürke'], ['#f6ead9', 'Homok'], ['#f7d5dc', 'Rózsaszín'], ['#cfe3f7', 'Égkék'], ['#2a2a2e', 'Sötét'], ['atlatszo', 'Átlátszó']];
$('nezetek').innerHTML = NEZETEK.map(([id, n]) => `<button type="button" data-nezet="${id}">${n}</button>`).join('');
$('nezetek').onclick = e => { const n = NEZETEK.find(q => q[0] === e.target.dataset.nezet); if (n) fotoIllik(n[2]); };
function hatterGombok() {
  const sajatos = !HATTEREK.some(q => q[0] === F.hatter);
  $('hatterek').innerHTML = HATTEREK.map(([c, n]) => `<button type="button" data-h="${c}" title="${n}" aria-label="${n}" aria-pressed="${c === F.hatter}" ${c === 'atlatszo' ? 'class="sakk"' : `style="background:${c}"`}></button>`).join('') + `<input type="color" id="f-szin" title="Saját háttérszín" aria-label="Saját háttérszín" value="${sajatos ? F.hatter : '#e8c9a0'}" style="width:100%">`;
}
$('hatterek').onclick = e => { const c = e.target.dataset.h; if (!c) return; F.hatter = c; hatterGombok(); fotoLatvany(); allapotMentes(); };
const FCS = ['f-margo', 'f-feny', 'f-csill'], FP = ['f-atmenet', 'f-arnyek'], FR = ['farany', 'fmeret', 'fform'];
function fotoFelirat() { for (const i of FCS) $('o-' + i).textContent = $(i).value + '%'; }
function fotoValt(e) {
  if (e.id === 'f-szin') { F.hatter = e.value; for (const g of $('hatterek').querySelectorAll('button')) g.setAttribute('aria-pressed', 'false'); }
  fotoFelirat(); if (e.name === 'fallas') frissit(); else if (e.id === 'f-margo' || e.name === 'farany') fotoIllik(false); else fotoLatvany(); allapotMentes();
}
const fotoAllapot = () => ({h: F.hatter, c: FCS.map(i => $(i).value), p: FP.map(i => $(i).checked), r: FR.map(ertek)});
function fotoVissza(a) {
  if (/^#[0-9a-f]{6}$|^atlatszo$/i.test(a.h)) F.hatter = a.h; a.c?.forEach?.((v, i) => { if (FCS[i]) $(FCS[i]).value = v; }); a.p?.forEach?.((v, i) => { if (FP[i]) $(FP[i]).checked = !!v; });
  a.r?.forEach?.((v, i) => { if (FR[i]) for (const e of urlap.elements[FR[i]]) if (e.value === v) e.checked = true; }); hatterGombok(); fotoFelirat();
}
function fotoMod(be) {
  if (!!fotoban === be) return; fotoban = be; document.body.classList.toggle('foto', be); $('v-foto').checked = be; $('v-szerk').checked = !be; $('c-galeria').textContent = be ? 'Mit fotózzunk?' : 'Mi legyen az ajándék?'; szol('');
  if (be) { frissit(); fotoIllik(NEZETEK[0][2]); } else { fotoLatvany(); kulcsNullaz(); frissit(); }
}
$('v-foto').onchange = () => fotoMod(true); $('v-szerk').onchange = () => fotoMod(false); $('g-kep').onclick = () => fotoMod(true);
const kepKit = () => F.hatter === 'atlatszo' || ertek('fform') === 'png' ? '.png' : '.jpg';
$('g-kepment').onclick = () => ment(egyNev() + kepKit(), fenykep);
$('g-kepmind').onclick = async () => {
  gombok(true); szol('Képek készítése…');
  try {
    const l = []; for (const [id, , i] of NEZETEK) { fotoIllik(i); l.push([`${egyNev()}_${l.length + 1}_${id}${kepKit()}`, await Hid.b64(await fenykep())]); }
    fotoIllik(NEZETEK[0][2]); const v = await Hid.hiv('mentTobb', egyNev(), JSON.stringify(l));
    if (v.hiba) szol(v.hiba); else { szol(`5 kép elmentve ide: Termekkepek, ${v.nev}`); utolsoUt = v.ut; $('mutasd').hidden = !Hid.van(); }
  } catch (e) { console.error(e); szol('Nem sikerült elkészíteni a képeket.'); }
  gombok(false);
};
hatterGombok(); fotoFelirat();
