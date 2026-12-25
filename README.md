# Ajándékgép

Névre szóló 3D nyomtatható ajándékok és webshopos termékképek készítése (Windows + Mac, Python + PySide6 + beépített Chromium).

- `main.py`: indító, ritkán változik. A letöltött újabb kódot tölti be, ha van.
- `ajandekgep/app.py`, `hid.py`, `frissites.py`: ablak, fájlkezelés, frissítés.
- `ajandekgep/web/`: a felület. `mag.js` = geometria, sablonok, 3MF/STL; `felulet.js` = kezelőfelület; `fotozas.js` = termékkép; `konyvtar.js` = saját modellek, csomagok, indulás.
- `SABLON_KESZITES.md`: új ajándék készítése. Példa: `peldak/hoember`.

Futtatás forrásból: `pip install -r requirements.txt`, aztán `python main.py`. Próba: `python main.py --selftest`.

Kiadás: `VERZIO` emelése az `ajandekgep/__init__.py`-ban és a `KIADAS.md` átírása egy commitban, majd push a `main` ágra.
