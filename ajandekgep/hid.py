"""Híd a felület (web/) és a gép között: fájlok, mappák, modellek, sablonok, frissítés.

A felület a QWebChannelen át hívja ezeket. Minden szöveges eredmény JSON.
"""
from __future__ import annotations

import base64
import datetime
import json
import os
import re
import shutil
import subprocess
import sys
import uuid
import zipfile
from pathlib import Path

from PySide6.QtCore import QObject, QStandardPaths, QTimer, QUrl, Signal, Slot
from PySide6.QtGui import QDesktopServices
from PySide6.QtWidgets import QFileDialog

from . import VERZIO, frissites

MODELL = {".stl", ".3mf", ".obj"}
AZON = re.compile(r"^[A-Za-z0-9_-]{2,40}$")


def _j(x) -> str:
    return json.dumps(x, ensure_ascii=False)


def _olvas(ut: Path, alap):
    try:
        return json.loads(ut.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return alap


def _ir(ut: Path, adat) -> None:
    """Előbb ideiglenes fájlba, hogy áramszünetnél se maradjon fél fájl."""
    ut.parent.mkdir(parents=True, exist_ok=True)
    tmp = ut.with_name(ut.name + ".tmp")
    tmp.write_text(json.dumps(adat, ensure_ascii=False, indent=1), encoding="utf-8")
    os.replace(tmp, ut)


def tiszta(nev: str) -> str:
    return re.sub(r'[\\/:*?"<>|\x00-\x1f]', "", nev).strip(" .")[:120] or "ajandek"


class Hid(QObject):
    behuzva = Signal(str)            # [{ut, nev, tipus}]
    frissites_van = Signal(str)      # {verzio, megjegyzes, kell_build}
    frissites_halad = Signal(int)
    frissites_hiba = Signal(str)

    def __init__(self, ablak=None):
        super().__init__(ablak)
        self.ablak = ablak
        self.beall_ut = frissites.beall_mappa() / "beallitasok.json"
        self.allapot_ut = frissites.beall_mappa() / "allapot.json"
        self.beall = _olvas(self.beall_ut, {})
        self._info = None
        self.elindult = False
        self._letolto = frissites.Letolto(self)
        self._letolto.kesz.connect(self._info_jott)
        self._kod_letolto = None
        self._idozito = QTimer(self, interval=30 * 60 * 1000, timeout=self.frissites_nez)

    # ---------------------------------------------------------------- mappák
    @property
    def adat(self) -> Path:
        if self.beall.get("adatmappa"):
            return Path(self.beall["adatmappa"])
        dok = QStandardPaths.writableLocation(QStandardPaths.DocumentsLocation) or str(Path.home())
        return Path(dok) / "Ajandekgep"

    def _beallit(self, **k):
        self.beall.update(k)
        _ir(self.beall_ut, self.beall)

    def _modell(self, azon: str) -> Path | None:
        return self.adat / "Modellek" / azon if AZON.match(azon or "") else None

    def _modellek(self) -> list:
        ki, m = [], self.adat / "Modellek"
        for d in sorted(m.iterdir()) if m.is_dir() else []:
            a = _olvas(d / "adat.json", None)
            if d.is_dir() and AZON.match(d.name) and isinstance(a, dict) and (d / str(a.get("fajl"))).is_file():
                ki.append({**a, "id": d.name})
        return sorted(ki, key=lambda a: a.get("felveve", ""))

    def _sablonok(self) -> list:
        ki, m = [], self.adat / "Sablonok"
        for d in sorted(m.iterdir()) if m.is_dir() else []:
            if (d / "sablon.js").is_file() and AZON.match(d.name):
                ki.append({"mappa": d.name, "fajlok": sorted(f.name for f in d.iterdir() if f.is_file())})
        return ki

    # ---------------------------------------------------------------- indulás, állapot
    @Slot(result=str)
    def indulas(self) -> str:
        self.elindult = True
        QTimer.singleShot(1500, self.frissites_nez)
        self._idozito.start()
        return _j({"verzio": VERZIO, "platform": sys.platform, "allapot": _olvas(self.allapot_ut, None),
                   "modellek": self._modellek(), "sablonok": self._sablonok(),
                   "adatmappa": str(self.adat), "bambu": bool(self._bambu_ut())})

    @Slot(str)
    def allapotMent(self, s: str):
        try:
            _ir(self.allapot_ut, json.loads(s))
        except (OSError, ValueError) as e:
            print("állapot:", e, file=sys.stderr)

    # ---------------------------------------------------------------- mentés
    def _utolso(self) -> Path:
        m = Path(self.beall.get("mentes_mappa") or "")
        if self.beall.get("mentes_mappa") and m.is_dir():
            return m
        m = self.adat / "Kesz fajlok"
        m.mkdir(parents=True, exist_ok=True)
        return m

    @Slot(str, str, result=str)
    def ment(self, nev: str, b64: str) -> str:
        nev = tiszta(nev)
        ext = Path(nev).suffix
        ut, _ = QFileDialog.getSaveFileName(self.ablak, "Mentés", str(self._utolso() / nev), f"*{ext}")
        if not ut:
            return _j({"megse": True})
        cel = Path(ut) if Path(ut).suffix.lower() == ext.lower() else Path(ut + ext)
        try:
            cel.write_bytes(base64.b64decode(b64))
        except OSError as e:
            return _j({"hiba": f"Nem tudtam menteni: {e.strerror or e}"})
        self._beallit(mentes_mappa=str(cel.parent))
        return _j({"ut": str(cel), "nev": cel.name})

    @Slot(str, str, result=str)
    def mentTobb(self, mappa: str, s: str) -> str:
        """Több kép egy saját mappába: Termekkepek/<név>/"""
        cel = self.adat / "Termekkepek" / tiszta(mappa)
        try:
            cel.mkdir(parents=True, exist_ok=True)
            for nev, b64 in json.loads(s):
                (cel / tiszta(nev)).write_bytes(base64.b64decode(b64))
        except (OSError, ValueError) as e:
            return _j({"hiba": f"Nem tudtam menteni: {e}"})
        return _j({"ut": str(cel), "nev": cel.name})

    def _bambu_ut(self):
        if sys.platform == "darwin":
            for p in ("/Applications/BambuStudio.app", str(Path.home() / "Applications/BambuStudio.app")):
                if Path(p).exists():
                    return p
        elif sys.platform == "win32":
            for alap in (os.environ.get("ProgramFiles"), os.environ.get("ProgramW6432"), os.environ.get("LOCALAPPDATA")):
                for n in ("Bambu Studio/bambu-studio.exe", "Programs/Bambu Studio/bambu-studio.exe"):
                    if alap and (Path(alap) / n).is_file():
                        return str(Path(alap) / n)
        return None

    @Slot(str, str, result=str)
    def bambu(self, nev: str, b64: str) -> str:
        cel = self.adat / "Kesz fajlok" / tiszta(nev)
        try:
            cel.parent.mkdir(parents=True, exist_ok=True)
            cel.write_bytes(base64.b64decode(b64))
            p = self._bambu_ut()
            if p and sys.platform == "darwin":
                subprocess.Popen(["/usr/bin/open", "-a", p, str(cel)])
            elif p:
                subprocess.Popen([p, str(cel)])
            elif not QDesktopServices.openUrl(QUrl.fromLocalFile(str(cel))):
                return _j({"hiba": "Nem találom a Bambu Studiót. A fájlt elmentettem ide: " + str(cel)})
        except OSError as e:
            return _j({"hiba": f"Nem sikerült megnyitni: {e}"})
        return _j({"ut": str(cel), "nev": cel.name})

    @Slot(str)
    def mappaNyit(self, ut: str):
        p = Path(ut) if ut else self.adat
        p = p if p.is_dir() else p.parent
        p.mkdir(parents=True, exist_ok=True)
        QDesktopServices.openUrl(QUrl.fromLocalFile(str(p)))

    # ---------------------------------------------------------------- saját modellek, sablonok
    @staticmethod
    def tipus(ut: Path) -> str:
        if ut.suffix.lower() in MODELL:
            return "modell"
        if ut.suffix.lower() == ".ajandek":
            return "ajandek"
        if ut.suffix.lower() == ".zip" and ut.name.lower().startswith("ajandekgep-kod"):
            return "frissites"
        return ""

    def behuz(self, utak: list):
        l = [{"ut": str(p), "nev": p.name, "tipus": self.tipus(p)} for p in map(Path, utak) if p.is_file()]
        if l:
            self.behuzva.emit(_j(l))

    @Slot()
    def tallozas(self):
        utak, _ = QFileDialog.getOpenFileNames(
            self.ablak, "Hozzáadás", self.beall.get("modell_mappa", ""),
            "Modellek és ajándékok (*.stl *.3mf *.obj *.ajandek *.STL *.3MF *.OBJ);;Frissítés (Ajandekgep-kod*.zip)")
        if utak:
            self._beallit(modell_mappa=str(Path(utak[0]).parent))
            self.behuz(utak)

    @Slot(str, result=str)
    def modellFelvesz(self, ut: str) -> str:
        p = Path(ut)
        if p.suffix.lower() not in MODELL or not p.is_file():
            return _j({"hiba": "Ezt a fájlt nem ismerem."})
        azon = "m_" + uuid.uuid4().hex[:10]
        cel = self._modell(azon)
        try:
            cel.mkdir(parents=True)
            fajl = "modell" + p.suffix.lower()
            shutil.copyfile(p, cel / fajl)
            a = {"nev": p.stem.replace("_", " ").strip()[:60] or "Modell", "fajl": fajl, "eredeti": p.name,
                 "felveve": datetime.datetime.now().isoformat(timespec="seconds")}
            _ir(cel / "adat.json", a)
        except OSError as e:
            return _j({"hiba": f"Nem tudtam átmásolni: {e}"})
        return _j({**a, "id": azon})

    @Slot(str, str)
    def modellAdat(self, azon: str, s: str):
        """Név, méret, színek, kiskép módosítása; a meglévő mezők megmaradnak."""
        m = self._modell(azon)
        if m and m.is_dir():
            _ir(m / "adat.json", {**_olvas(m / "adat.json", {}), **json.loads(s)})

    def _lomtar(self, p: Path):
        cel = self.adat / "_Lomtar" / f"{datetime.datetime.now():%Y%m%d-%H%M%S}_{p.name}"
        cel.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(p), str(cel))

    @Slot(str, result=bool)
    def modellTorol(self, azon: str) -> bool:
        m = self._modell(azon)
        if m and m.is_dir():
            self._lomtar(m)
            return True
        return False

    @Slot(str, result=str)
    def sablonFelvesz(self, ut: str) -> str:
        try:
            with zipfile.ZipFile(ut) as z:
                nevek = [n for n in z.namelist() if not n.endswith("/") and "__MACOSX" not in n]
                if any(n.startswith("/") or ".." in Path(n).parts for n in nevek):
                    return _j({"hiba": "Hibás ajándékcsomag."})
                js = next((n for n in nevek if Path(n).name == "sablon.js"), None)
                if not js or sum(z.getinfo(n).file_size for n in nevek) > 300_000_000:
                    return _j({"hiba": "Ez nem ajándékcsomag: hiányzik belőle a sablon.js."})
                elo = js[: -len("sablon.js")]
                mappa = re.sub(r"[^A-Za-z0-9_-]", "_", Path(ut).stem)[:40]
                if len(mappa) < 2:
                    mappa = "ajandek_" + mappa
                cel = self.adat / "Sablonok" / mappa
                if cel.exists():
                    self._lomtar(cel)
                cel.mkdir(parents=True)
                for n in nevek:
                    r = n[len(elo):]
                    if n.startswith(elo) and "/" not in r:
                        (cel / r).write_bytes(z.read(n))
        except (OSError, zipfile.BadZipFile) as e:
            return _j({"hiba": f"Nem tudtam megnyitni a csomagot: {e}"})
        return _j({"mappa": mappa, "fajlok": sorted(f.name for f in cel.iterdir())})

    @Slot(str, result=bool)
    def sablonTorol(self, mappa: str) -> bool:
        m = self.adat / "Sablonok" / mappa
        if AZON.match(mappa or "") and m.is_dir():
            self._lomtar(m)
            return True
        return False

    @Slot(result=str)
    def adatmappaValaszt(self) -> str:
        """Új adatmappa (pl. a Google Drive-on). Ha ott már van könyvtár, azt használja, különben átmásolja a mostanit."""
        ut = QFileDialog.getExistingDirectory(self.ablak, "Hol legyenek a modellek és a sablonok?", str(self.adat.parent))
        if not ut:
            return _j({"megse": True})
        cel, regi = Path(ut), self.adat
        if cel.name.lower() != "ajandekgep" and not (cel / "Modellek").is_dir():
            cel = cel / "Ajandekgep"
        try:
            if cel.resolve() != regi.resolve():
                if regi.resolve() in cel.resolve().parents:
                    return _j({"hiba": "Az új mappa nem lehet a mostani belsejében."})
                van = (cel / "Modellek").is_dir() or (cel / "Sablonok").is_dir()
                cel.mkdir(parents=True, exist_ok=True)
                if not van:
                    for n in ("Modellek", "Sablonok"):
                        if (regi / n).is_dir():
                            shutil.copytree(regi / n, cel / n)
                self._beallit(adatmappa=str(cel))
        except OSError as e:
            return _j({"hiba": f"Nem sikerült: {e}"})
        return _j({"ut": str(cel)})

    # ---------------------------------------------------------------- frissítés
    @Slot()
    def frissites_nez(self):
        # 1. az adatmappa _Frissitesek almappája (Drive), 2. a GitHub-kiadás
        helyi = self.adat / "_Frissitesek" / frissites.INFO_FAJL
        if helyi.is_file():
            try:
                self._info_jott(helyi.read_bytes(), helyi.parent)
            except OSError:
                pass
        self._letolto.indit(frissites.ALAP_URL + frissites.INFO_FAJL)

    def _info_jott(self, adat: bytes, mappa: Path | None = None):
        i = frissites.ertelmez(bytes(adat))
        if not i or (self._info and frissites.v(self._info["verzio"]) >= frissites.v(i["verzio"])):
            return
        i["helyi"] = str(mappa) if mappa else ""
        self._info = i
        self.frissites_van.emit(_j({k: i.get(k) for k in ("verzio", "megjegyzes", "kell_build")}))

    @Slot()
    def frissitesIndit(self):
        i = self._info
        if not i:
            return
        if i["kell_build"]:
            QDesktopServices.openUrl(QUrl(frissites.OLDAL))
            return
        if i["helyi"]:
            try:
                self._telepit(i, (Path(i["helyi"]) / frissites.KOD_FAJL).read_bytes())
            except OSError as e:
                self.frissites_hiba.emit(f"Nem olvasható a frissítés: {e}")
            return
        self._kod_letolto = l = frissites.Letolto(self)
        l.halad.connect(self.frissites_halad)
        l.hiba.connect(lambda s: self.frissites_hiba.emit(f"Nem sikerült letölteni: {s}"))
        l.kesz.connect(lambda a: self._telepit(i, a))
        l.indit(frissites.ALAP_URL + frissites.KOD_FAJL, 120)

    def _telepit(self, info: dict, adat: bytes):
        try:
            frissites.telepit(info, bytes(adat))
        except Exception as e:  # noqa: BLE001
            self.frissites_hiba.emit(str(e))
            return
        frissites.ujraindit()

    @Slot(str, result=str)
    def fajlbolFrissit(self, ut: str) -> str:
        """Ajandekgep-kod.zip behúzva: a benne lévő verziószám szerint telepíti."""
        try:
            with zipfile.ZipFile(ut) as z:
                uj = re.search(r'VERZIO = "([^"]+)"', z.read("ajandekgep/__init__.py").decode("utf-8"))[1]
                mi = int(z.read("min_indito.txt")) if "min_indito.txt" in z.namelist() else 1
            if frissites.v(uj) <= frissites.v(VERZIO):
                return _j({"hiba": f"Ez a fájl a(z) {uj} verzió, nálad pedig már a(z) {VERZIO} fut."})
            if mi > frissites.indito_verzio():
                return _j({"hiba": "Ehhez a verzióhoz az új telepítő kell."})
            frissites.telepit({"verzio": uj, "min_indito": mi}, Path(ut).read_bytes())
        except Exception as e:  # noqa: BLE001
            return _j({"hiba": f"Nem tudtam telepíteni: {e}"})
        QTimer.singleShot(300, frissites.ujraindit)
        return _j({"verzio": uj})

    @Slot(str)
    def proba(self, s: str):
        """Az indítási próba (--selftest) eredménye a felülettől."""
        if hasattr(self, "proba_vege"):
            self.proba_vege(s)
