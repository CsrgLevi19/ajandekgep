# Új ajándék készítése (.ajandek csomag)

Egy csomag = egy mappa `sablon.js` fájllal és, ha kell, STL/3MF/OBJ modellekkel.

1. Másold le a `peldak/hoember` mappát, és írd át a `sablon.js`-t.
2. `python3 tools/ajandek_csomag.py <mappa>` → `<mappa>.ajandek`
3. Húzd a fájlt az Ajándékgép ablakába. Ugyanezzel a névvel újra behúzva lecseréli a régit.

## Kész modell, amin a név változik

Kód nélkül: húzd be az STL-t vagy 3MF-et, állítsd „Rajta van”-ra a nevet, igazítsd a helyére. A program megjegyzi.

Kóddal (például több felirat vagy számított méret kell):

```js
Ajandekgep.sablon({id: 'ora', nev: 'Falióra névvel', csoport: 'otthon', mezok: [['Név']], csuszkak: {magas: 'Betűmagasság'}, van: ['font'], alap: {magas: 12}, szinek: {'Óra': '#232323', 'Felirat': '#ffffff'}},
(m, b, e) => {
  const ora = e.resz(e.modell('ora.stl'), 'Óra', 0);                       // a csomagban lévő modell
  const f = e.sorUtak(b.font, m[0], b.magas), d = e.doboz(f.u);            // a név körvonala
  const nev = e.resz(e.test(e.mozgat(f.u, 100 - (d.x0 + d.x1) / 2, 30), 5.95, 7), 'Felirat', 0);   // hova és milyen magasra
  return e.kesz3d(m[0], ora, nev, {hianyzik: f.hianyzik});
});
```

## A `def` mezői

`id` (egyedi), `nev`, `csoport` (kulcs, otthon, unnep, figura, ter), `mezok` (legfeljebb 3: `[felirat, alapérték]`), `csuszkak` (meret, hossz, magas, talpV, valt → felirat), `van` (font, jel, alak), `stilek` (legfeljebb 3 név, értéke `b.stil`: a, b, c), `alap` (kezdőértékek), `szinek` (rész neve → szín vagy színlista), `tipp`, `ikon` (SVG szöveg).

Saját választók (1.0.1-től): `valasztok: [{nev, ertekek: [[érték, felirat], …]}, …]` (legfeljebb 2, értékük `b.v1`, `b.v2`), és `alkalmak: [[felirat, {v1, v2, s2, jel, …}, {rész: szín}], …]` egy kattintásos összeállítások. Példa: a `pingvin` a `mag.js`-ben.

## Az építő függvény: `(m, b, e) => e.kesz3d(név, talp, felső, {hianyzik, kamera})`

`m`: a mezők szövege. `b`: beállítások. `e`: eszközök, mm-ben, z a magasság.

- Síkformák: `kor, tegla, sokszog, eltol, egyesit, kivon, metszet, mozgat, doboz, sorUtak, jelUtak`
- Testek: `test(utak, z0, z1)` kihúzás, `lathe([[z, r], …], név, db)` forgástest, `gombo(rx, ry, rz, x, y, z, név, db)`, `allo` álló lap, `hosszan`, `palast` és `korbe` + `korpalast` henger köré, `talpNev` névvel ellátott talapzat, `cserep`
- Összerakás: `resz(test, 'Név', db)` külön színezhető rész, `sokbol([...])`, `osszefuz(a, b)`, `mozdit(test, (x, y, z) => [...])`
