#!/bin/bash
# Ajándékgép fordítása ezen a Macen (általában nem kell: a GitHub elkészíti)
cd "$(dirname "$0")" || exit 1
set -e
python3 -m venv .venv
.venv/bin/python -m pip install -r requirements.txt -r requirements-build.txt
.venv/bin/python -m PyInstaller --noconfirm Ajandekgep.spec
codesign --force --deep --sign - "dist/Ajándékgép.app"
rm -rf "/Applications/Ajándékgép.app"
ditto "dist/Ajándékgép.app" "/Applications/Ajándékgép.app"
open "/Applications/Ajándékgép.app"
