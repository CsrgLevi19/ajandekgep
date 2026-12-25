"""Az ablak: a web/ mappa felületét mutatja, saját ajandek:// címről (internet nem kell hozzá)."""
from __future__ import annotations

import json
import mimetypes
import os
import sys
from pathlib import Path

from PySide6.QtCore import QByteArray, QFile, QIODevice, QSettings, QTimer, QUrl
from PySide6.QtGui import QColor, QDesktopServices, QIcon, QKeySequence, QShortcut
from PySide6.QtWebChannel import QWebChannel
from PySide6.QtWebEngineCore import (QWebEnginePage, QWebEngineProfile, QWebEngineSettings, QWebEngineUrlRequestJob,
                                     QWebEngineUrlScheme, QWebEngineUrlSchemeHandler)
from PySide6.QtWebEngineWidgets import QWebEngineView
from PySide6.QtWidgets import QApplication, QMainWindow, QMessageBox

from . import VERZIO, frissites
from .hid import Hid

WEB = Path(__file__).resolve().parent / "web"
SEMA = b"ajandek"
TIPUS = {".js": "text/javascript", ".json": "application/json", ".html": "text/html", ".css": "text/css",
         ".woff2": "font/woff2", ".svg": "image/svg+xml", ".png": "image/png"}


def sema_bejegyzes():
    """A QApplication létrehozása ELŐTT kell hívni."""
    if QWebEngineUrlScheme.schemeByName(SEMA).name():
        return
    s = QWebEngineUrlScheme(SEMA)
    s.setSyntax(QWebEngineUrlScheme.Syntax.Host)
    F = QWebEngineUrlScheme.Flag
    s.setFlags(F.SecureScheme | F.LocalScheme | F.LocalAccessAllowed | F.CorsEnabled | F.FetchApiAllowed)
    QWebEngineUrlScheme.registerScheme(s)


def ikon_ut() -> str:
    alap = Path(getattr(sys, "_MEIPASS", Path(__file__).resolve().parents[1]))
    for m in (Path(__file__).resolve().parents[1], alap):
        if (m / "assets" / "ikon.png").is_file():
            return str(m / "assets" / "ikon.png")
    return ""


def naplo(szoveg: str):
    """Hibakereséshez: a hibakimenetre, önellenőrzéskor a próba fájljába is."""
    try:
        if sys.stderr:
            print(szoveg, file=sys.stderr, flush=True)
    except Exception:
        pass
    cel = os.environ.get("AJANDEKGEP_SELFTEST_FILE")
    if cel and "--selftest" in sys.argv:
        with open(cel, "a", encoding="utf-8") as f:
            f.write(szoveg + "\n")


class Kiszolgalo(QWebEngineUrlSchemeHandler):
    """ajandek://app/…  → a felület fájljai;  ajandek://app/adat/…  → az adatmappa Modellek és Sablonok része."""

    def __init__(self, hid: Hid, parent=None):
        super().__init__(parent)
        self.hid = hid

    def requestStarted(self, k: QWebEngineUrlRequestJob):
        ut = k.requestUrl().path().lstrip("/") or "index.html"
        if ut.startswith("adat/"):
            ut, gyoker = ut[5:], self.hid.adat
            if ut.split("/")[0] not in ("Modellek", "Sablonok"):
                return k.fail(QWebEngineUrlRequestJob.Error.RequestDenied)
        else:
            gyoker = WEB
        gyoker = gyoker.resolve()
        f = (gyoker / ut).resolve()
        if gyoker not in f.parents or not f.is_file():
            return k.fail(QWebEngineUrlRequestJob.Error.UrlNotFound)
        q = QFile(str(f), k)
        q.open(QIODevice.OpenModeFlag.ReadOnly)
        t = TIPUS.get(f.suffix.lower()) or mimetypes.guess_type(f.name)[0] or "application/octet-stream"
        k.reply(QByteArray(t.encode()), q)


class Lap(QWebEnginePage):
    def acceptNavigationRequest(self, url: QUrl, tipus, fo):
        if url.scheme() in ("ajandek", "blob", "data", "about"):
            return True
        QDesktopServices.openUrl(url)          # külső link a böngészőben nyílik
        return False

    def javaScriptConsoleMessage(self, szint, uzenet, sor, forras):
        if szint != QWebEnginePage.JavaScriptConsoleMessageLevel.InfoMessageLevel or os.environ.get("AJANDEKGEP_NAPLO"):
            naplo(f"[{Path(forras).name}:{sor}] {uzenet}")


class Nezet(QWebEngineView):
    """Fájlok behúzása az ablakba (modell, .ajandek, frissítés)."""

    def __init__(self, hid):
        super().__init__()
        self.hid = hid
        self.setAcceptDrops(True)

    @staticmethod
    def _fajlok(e):
        return [u.toLocalFile() for u in e.mimeData().urls() if u.isLocalFile()] if e.mimeData().hasUrls() else []

    def dragEnterEvent(self, e):
        e.acceptProposedAction() if self._fajlok(e) else e.ignore()

    def dragMoveEvent(self, e):
        e.acceptProposedAction() if self._fajlok(e) else e.ignore()

    def dropEvent(self, e):
        f = self._fajlok(e)
        if f:
            e.acceptProposedAction()
            self.hid.behuz(f)


class Ablak(QMainWindow):
    def __init__(self, url_vege=""):
        super().__init__()
        self.setWindowTitle(f"Ajándékgép {VERZIO}")
        self.hid = Hid(self)
        self.nezet = Nezet(self.hid)
        # saját, lemezre nem írt profil: minden adat a beállításmappába és az adatmappába kerül
        self.profil = QWebEngineProfile(self)
        self.kiszolgalo = Kiszolgalo(self.hid, self)
        self.profil.installUrlSchemeHandler(SEMA, self.kiszolgalo)
        self.lap = Lap(self.profil, self)
        self.lap.setBackgroundColor(QColor("#f5bfc9"))
        b = self.lap.settings()
        A = QWebEngineSettings.WebAttribute
        for a, be in ((A.WebGLEnabled, True), (A.Accelerated2dCanvasEnabled, True), (A.LocalContentCanAccessRemoteUrls, False),
                      (A.ScrollAnimatorEnabled, True), (A.PluginsEnabled, False)):
            b.setAttribute(a, be)
        self.csatorna = QWebChannel(self)
        self.csatorna.registerObject("hid", self.hid)
        self.lap.setWebChannel(self.csatorna)
        self.nezet.setPage(self.lap)
        self.setCentralWidget(self.nezet)
        self.lap.renderProcessTerminated.connect(self._osszeomlott)
        self.resize(1320, 860)
        self.setMinimumSize(900, 620)
        self.beall = QSettings("CsrgApps", "Ajandekgep")
        if self.beall.value("ablak"):
            self.restoreGeometry(self.beall.value("ablak"))
        QShortcut(QKeySequence.StandardKey.Quit, self, self.close)
        self.nezet.load(QUrl("ajandek://app/index.html" + url_vege))
        QTimer.singleShot(45_000, self._elindult_e)

    def _elindult_e(self):
        """Ha egy letöltött frissítés felülete nem indul el, visszaáll a telepített verzióra."""
        jel = frissites.kod_mappa() / "aktiv.json"
        if self.hid.elindult or not jel.is_file() or frissites.kod_mappa() not in WEB.parents:
            return
        jel.unlink(missing_ok=True)
        QMessageBox.warning(self, "Ajándékgép", "A letöltött frissítés nem indult el, visszaállok az előző verzióra.")
        frissites.ujraindit()

    def _osszeomlott(self, allapot, kod):
        if allapot == QWebEnginePage.RenderProcessTerminationStatus.NormalTerminationStatus:
            return
        if "--selftest" in sys.argv:           # próba közben ne várjon kattintásra
            naplo(f"A böngészőmotor leállt: {allapot} kód={kod}")
            return
        QMessageBox.warning(self, "Ajándékgép", "A 3D nézet leállt (talán túl nagy volt egy modell). Újratöltöm.")
        self.nezet.reload()

    def closeEvent(self, e):
        self.beall.setValue("ablak", self.saveGeometry())
        self.beall.sync()                      # kilépéskor a folyamat azonnal leáll
        super().closeEvent(e)
        self.nezet.setPage(None)               # a lap a profil előtt szűnjön meg
        self.lap.deleteLater()


def run(app: QApplication, fajlok=()):
    app.setApplicationName("Ajándékgép")
    app.setOrganizationName("CsrgApps")
    if sys.platform != "darwin" and ikon_ut():  # Macen az .app ikonja marad
        app.setWindowIcon(QIcon(ikon_ut()))
    a = Ablak()
    a.show()
    if "--bezaras-proba" in sys.argv:          # a kiadás ezzel nézi, hogy bezárás után tényleg kilép-e
        a.nezet.loadFinished.connect(lambda ok: QTimer.singleShot(4000, a.close))
    if fajlok:
        a.nezet.loadFinished.connect(lambda ok: a.hid.behuz(list(fajlok)))
    return a


def onellenorzes(app: QApplication, ido=150) -> dict:
    """Minden ajándékot elkészít a beépített böngészőben; hiba esetén kivételt dob."""
    from PySide6.QtCore import QEventLoop, QTimer
    a, hurok, ki = Ablak("#proba"), QEventLoop(), {}

    def vege(s):
        ki.update(json.loads(s))
        hurok.quit()
    a.hid.proba_vege = vege
    a.nezet.loadFinished.connect(lambda ok: naplo(f"Felület betöltve: {ok}"))
    a.show()
    naplo("Ablak megnyitva")
    QTimer.singleShot(ido * 1000, hurok.quit)
    hurok.exec()
    a.close()
    if not ki:
        raise RuntimeError("A felület nem válaszolt időben.")
    if ki.get("hiba"):
        raise RuntimeError("; ".join(ki["hiba"]))
    return ki
