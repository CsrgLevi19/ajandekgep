"""Ajándékcsomag készítése egy mappából: sablon.js + (ha kell) STL/3MF/OBJ modellek → <mappa>.ajandek

Használat:  python3 tools/ajandek_csomag.py peldak/hoember [célmappa]
Telepítés:  a kész .ajandek fájlt az Ajándékgép ablakába kell húzni.
"""
import sys
import zipfile
from pathlib import Path


def main(mappa: str, cel: str = ".") -> Path:
    m = Path(mappa).resolve()
    if not (m / "sablon.js").is_file():
        sys.exit(f"Nincs sablon.js ebben a mappában: {m}")
    ki = Path(cel) / f"{m.name}.ajandek"
    with zipfile.ZipFile(ki, "w", zipfile.ZIP_DEFLATED) as z:
        for f in sorted(m.iterdir()):
            if f.is_file() and not f.name.startswith("."):
                z.write(f, f.name)
    print("Kész:", ki)
    return ki


if __name__ == "__main__":
    main(*sys.argv[1:3])
