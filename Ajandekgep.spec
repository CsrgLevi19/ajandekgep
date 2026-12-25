# -*- mode: python ; coding: utf-8 -*-
# PyInstaller recept Windowsra és macOS-re:  pyinstaller --noconfirm Ajandekgep.spec
import re
import sys

from PyInstaller.utils.hooks import collect_submodules

APP = "Ajandekgep"
DISPLAY = "Ajándékgép"
VERSION = re.search(r'VERZIO = "(.+?)"', open("ajandekgep/__init__.py", encoding="utf-8").read()).group(1)
icon = "assets/ikon.icns" if sys.platform == "darwin" else "assets/ikon.ico"

# A kód a weboldalról frissülhet telepítés nélkül, ezért minden olyan szabványos modult
# becsomagolunk, amit egy későbbi verzió használhat.
_EXTRA = ["xml.etree.ElementTree", "sqlite3", "csv", "uuid", "statistics", "hashlib", "ssl",
          "urllib.request", "urllib.parse", "http.client", "email", "decimal", "fractions",
          "difflib", "textwrap", "string", "tempfile", "glob", "fnmatch", "base64", "html",
          "html.parser", "xml.dom.minidom", "configparser", "calendar", "locale", "gzip",
          "tarfile", "queue", "concurrent.futures", "dataclasses", "enum", "functools",
          "itertools", "collections", "typing", "random", "secrets", "webbrowser", "certifi",
          "unicodedata", "copy", "zipfile", "shutil", "pathlib", "datetime", "json",
          "PySide6.QtNetwork", "PySide6.QtWebEngineCore", "PySide6.QtWebEngineWidgets",
          "PySide6.QtWebChannel", "PySide6.QtSvg", "PySide6.QtPrintSupport"]

a = Analysis(
    ["main.py"],
    datas=[("assets", "assets"), ("ajandekgep/web", "ajandekgep/web")],
    hiddenimports=collect_submodules("ajandekgep") + _EXTRA,
    # A QtWebEngine-hez a QtQuick/QtQml könyvtárak is kellenek, azokat nem szabad kihagyni.
    excludes=["tkinter", "PySide6.Qt3DCore", "PySide6.QtMultimedia", "PySide6.QtCharts",
              "PySide6.QtDesigner", "numpy", "PIL"],
)
# Fölösleges, nagy Qt-részek kihagyása (kisebb letöltés)
_SKIP = ("qt6virtualkeyboard", "qtvirtualkeyboard", "qt6designer", "qt6multimedia", "qt6pdf", "qt6charts",
         "qt63d", "qtwebengine_devtools")


def _keep(entry):
    name = (entry[0] + "|" + str(entry[1])).replace("\\", "/").lower()
    return not any(x in name for x in _SKIP)


a.binaries = [b for b in a.binaries if _keep(b)]
a.datas = [d for d in a.datas if _keep(d)]

pyz = PYZ(a.pure)
exe = EXE(pyz, a.scripts, [], exclude_binaries=True, name=APP, console=False,
          icon=icon, upx=False)
coll = COLLECT(exe, a.binaries, a.datas, name=APP, upx=False)

if sys.platform == "darwin":
    app = BUNDLE(
        coll,
        name=f"{DISPLAY}.app",
        icon=icon,
        bundle_identifier="hu.leventecsorgo.ajandekgep",
        info_plist={
            "CFBundleName": DISPLAY,
            "CFBundleDisplayName": DISPLAY,
            "CFBundleShortVersionString": VERSION,
            "CFBundleVersion": VERSION,
            "NSHighResolutionCapable": True,
            "NSRequiresAquaSystemAppearance": False,
            "LSApplicationCategoryType": "public.app-category.graphics-design",
            "CFBundleDocumentTypes": [{
                "CFBundleTypeName": "Ajándékcsomag",
                "CFBundleTypeRole": "Viewer",
                "LSHandlerRank": "Owner",
                "CFBundleTypeExtensions": ["ajandek"],
            }],
        },
    )
