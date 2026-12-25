// Példa ajándékcsomag: névre szóló hóember.
// Csomagolás: python3 tools/ajandek_csomag.py peldak/hoember
Ajandekgep.sablon({
  id: 'hoember', nev: 'Hóember', csoport: 'figura',                       // csoport: kulcs, otthon, unnep, figura, ter
  mezok: [['Név a talapzaton']],                                          // legfeljebb 3 mező: [felirat, alapérték]
  csuszkak: {hossz: 'Magasság'},                                          // meret, hossz, magas, talpV, valt
  van: ['font', 'jel'],                                                   // melyik választó látszik: font, jel, alak
  alap: {hossz: 95, jel: 'csillag'},
  szinek: {'Talapzat': '#2f6fde', 'Hó': '#ffffff', 'Kalap': '#232323', 'Szalag': '#d11f3a', 'Sál': '#d11f3a', 'Orr': '#f4802a', 'Szemek': '#232323', 'Gombok': '#232323', 'Felirat': '#ffffff', 'Jel': '#ffffff'},
  tipp: 'A gömbök miatt fa támasszal nyomtasd.'
}, (m, b, e) => {
  const k = b.hossz / 92, h = 11 * k, {t, n, h: hianyzik} = e.talpNev(m, b, 28 * k, h), D = [t];
  const G = (nev, i, r, x, y, z) => D.push(e.gombo(r * k, r * k, r * k, x * k, y * k, h + z * k, nev, i));
  G('Hó', 0, 19, 0, 0, 16); G('Hó', 1, 14, 0, 0, 42); G('Hó', 2, 11, 0, 0, 62);
  D.push(e.lathe([[h + 50 * k, 9 * k], [h + 51.5 * k, 11.5 * k], [h + 54 * k, 11.5 * k], [h + 55.5 * k, 9 * k]], 'Sál', 0));
  D.push(e.lathe([[h + 69 * k, 12.5 * k], [h + 71 * k, 12.5 * k], [h + 71.1 * k, 8.5 * k], [h + 81 * k, 8 * k]], 'Kalap', 0), e.lathe([[h + 71 * k, 9 * k], [h + 74 * k, 8.9 * k]], 'Szalag', 0));
  [-1, 1].forEach((s, i) => G('Szemek', i, 1.6, s * 4, -9.6, 65)); [47, 41, 35].forEach((z, i) => G('Gombok', i, 1.7, 0, -Math.sqrt(196 - (z - 42) ** 2) + .4, z));
  D.push(e.resz(e.mozdit(e.esztergal([[0, e.korsor(2.2 * k, 32)], [11 * k, e.korsor(.3, 32)]]), (x, y, z) => [x, -10 * k - z, h + 61.5 * k + y]), 'Orr', 0));
  return e.kesz3d(m[0], e.sokbol(D), n, {hianyzik, kamera: [.2, .3, 1]});
});
