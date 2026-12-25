"""
Ajándékgép – indító.

Ez a fájl ritkán változik. A program kódja (ajandekgep mappa) frissíthető a
weboldalról: ha a gép beállításmappájában van újabb letöltött kód
(kod/aktiv.json), azt indítja, különben a beépítettet.
"""
import json
import os
import re
import sys
from pathlib import Path

# Csak akkor kell emelni, ha a frissítéshez új Python-csomag vagy be nem csomagolt
# modul kell (ilyenkor a felhasználóknak az új telepítőt kell letölteniük).
INDITO_VERZIO = 1


def _v(s):
    return tuple(int(x) for x in re.findall(r"\d+", s or "0"))


def _beall_mappa() -> Path:
    if sys.platform == "win32" and os.environ.get("APPDATA"):
        alap = Path(os.environ["APPDATA"])
    elif sys.platform == "darwin":
        alap = Path.home() / "Library" / "Application Support"
    else:
        alap = Path(os.environ.get("XDG_CONFIG_HOME") or Path.home() / ".config")
    return alap / "Ajandekgep"


def _kiurit():
    for k in list(sys.modules):
        if k == "ajandekgep" or k.startswith("ajandekgep."):
            del sys.modules[k]


def _frissitett_kod():
    """Ha van újabb letöltött kód, azt teszi elérhetővé; visszaadja a mappáját."""
    try:
        import ajandekgep
        beepitett = ajandekgep.VERZIO
        a = json.loads((_beall_mappa() / "kod" / "aktiv.json").read_text(encoding="utf-8"))
        mappa = Path(a["mappa"])
        if (int(a.get("min_indito", 1)) > INDITO_VERZIO or _v(a["verzio"]) <= _v(beepitett)
                or not (mappa / "ajandekgep" / "__init__.py").exists()):
            return None
        _kiurit()
        sys.path.insert(0, str(mappa))
        import ajandekgep as uj
        if _v(uj.VERZIO) != _v(a["verzio"]):
            raise ImportError("verzió eltérés")
        return str(mappa)
    except Exception:
        return None


def _visszaallas(kod):
    if kod in sys.path:
        sys.path.remove(kod)
    _kiurit()


def _kilep(kod=0):
    """Azonnali kilépés, miután minden el lett mentve. Windowson a beépített böngésző
    leállása beragadhat (os._exit és sys.exit után is), és a program a háttérben maradna."""
    for f in (sys.stdout, sys.stderr):
        try:
            f.flush()
        except Exception:
            pass
    if sys.platform == "win32":
        import ctypes
        k = ctypes.WinDLL("kernel32")
        k.GetCurrentProcess.restype = ctypes.c_void_p
        k.TerminateProcess.argtypes = [ctypes.c_void_p, ctypes.c_uint]
        k.TerminateProcess(k.GetCurrentProcess(), kod)
    os._exit(kod)


def _selftest():
    """A GitHub-os kiadás ezzel ellenőrzi, hogy a lefordított program elindul-e,
    betölti-e a felületet, és minden ajándékot el tud-e készíteni."""
    import importlib
    import pkgutil
    import ajandekgep
    for m in pkgutil.iter_modules(ajandekgep.__path__):
        importlib.import_module(f"ajandekgep.{m.name}")
    from PySide6.QtNetwork import QNetworkAccessManager  # noqa: F401 – frissítéshez kell
    from PySide6.QtWidgets import QApplication
    from ajandekgep import app as felulet
    assert felulet.ikon_ut(), "hiányzik az ikon"
    felulet.sema_bejegyzes()
    ki = felulet.onellenorzes(QApplication.instance() or QApplication(sys.argv[:1]))
    assert ki["db"] >= 40, f"csak {ki['db']} ajándék készült el"
    return f"AJANDEKGEP-SELFTEST-OK {ajandekgep.VERZIO} {ki['db']} ajándék, 3D nézet: {ki['webgl']}"


def _selftest_futtat():
    """Önellenőrzés; az eredményt kiírja és (ha kérik) fájlba is menti, mert az ablakos
    Windows-programnak nincs konzolja. Hibánál nem dob fel ablakot, csak kilép 1-gyel."""
    import faulthandler
    import threading
    import traceback
    cel = os.environ.get("AJANDEKGEP_SELFTEST_FILE")

    def ki(szoveg, kod):
        if cel:  # előbb a fájl: a konzol kódlapja hibát dobhat az ékezetekre
            with open(cel, "a", encoding="utf-8") as f:
                f.write(szoveg + "\n")
        try:
            print(szoveg, flush=True)
        except Exception:
            pass
        _kilep(kod)

    def beragadt():
        if cel:
            with open(cel, "a", encoding="utf-8") as f:
                faulthandler.dump_traceback(file=f, all_threads=True)
        ki("AJANDEKGEP-SELFTEST-HIBA\nA próba beragadt.", 2)

    ora = threading.Timer(240, beragadt)
    ora.daemon = True
    ora.start()
    try:
        eredmeny, kod = _selftest(), 0
    except Exception:
        eredmeny, kod = "AJANDEKGEP-SELFTEST-HIBA\n" + traceback.format_exc(), 1
    ki(eredmeny, kod)


def main():
    kod = _frissitett_kod()
    try:
        from ajandekgep import app as felulet
    except Exception:
        if not kod:
            raise
        _visszaallas(kod)  # hibás frissítés → beépített kód
        from ajandekgep import app as felulet

    if "--selftest" in sys.argv:
        _selftest_futtat()

    if sys.platform == "win32":
        try:  # saját ikon a tálcán
            import ctypes
            ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("CsrgApps.Ajandekgep")
        except Exception:
            pass

    from PySide6.QtWidgets import QApplication
    felulet.sema_bejegyzes()  # még a QApplication előtt
    app = QApplication(sys.argv)
    files = [a for a in sys.argv[1:] if not a.startswith("-")]
    _w = felulet.run(app, files)  # noqa: F841 – az ablaknak élnie kell
    _kilep(app.exec())


if __name__ == "__main__":
    main()
