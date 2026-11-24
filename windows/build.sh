#!/usr/bin/env bash
set -euo pipefail
source_root="$(cd "$(dirname "$0")" && pwd)"
site_root="$(dirname "$source_root")"
build_root="$(mktemp -d)"
trap 'rm -rf "$build_root"' EXIT
cp "$source_root"/{main.go,fileio.go,go.mod,go.sum,installer.nsi,THIRD-PARTY.txt} "$build_root/"
mkdir -p "$build_root/web"
cp "$site_root"/dist/{index.html,style.css,app.js,edu.js,faculty-emblem.svg,photo-trace.js,photo-import.js} "$build_root/web/"
cp -R "$site_root/dist/photos" "$site_root/dist/ocr" "$build_root/web/"
cp "$source_root/windows.js" "$build_root/web/"
cd "$build_root"
python3 - <<'PY'
from pathlib import Path
import re
index = Path("web/index.html")
page = index.read_text()
page = re.sub(r'<a id="windowsDownload"[^>]*>.*?</a>', '', page)
page = re.sub(r'<a id="changesDownload"[^>]*>.*?</a>', '', page)
version = re.search(r'^!define RELEASE_VERSION "([^"]+)"', Path("installer.nsi").read_text(), re.M)[1]
page = page.replace('<button id="example">', '<button id="desktopUpdates">Обновления · '+version+'</button><button id="example">')
page = page.replace('<script defer src="app.js"></script>', '<script defer src="app.js"></script><script defer src="windows.js"></script>')
page = page.replace('<button id="export">Скачать</button>', '<button id="saveScheme" title="Ctrl+S">Сохранить</button><button id="saveSchemeAs" title="Ctrl+Shift+S">Сохранить как</button><button id="export" hidden>Скачать</button>')
page = page.replace('<button id="import">', '<button id="import" title="Ctrl+O">')
index.write_text(page)
app = Path("web/app.js")
script = app.read_text()
script = script.replace("function save(){try", "function save(){if(typeof desktopDraft==='function'&&typeof fileReady!=='undefined'){desktopDraft(doc);return;}try")
script = script.replace("function replace(next){\n stop();", "function replace(next){\n if(typeof desktopNewFile==='function')desktopNewFile();\n stop();")
app.write_text(script)
with Path("web/style.css").open("a") as css:
    css.write("\n#saved{max-width:200px;overflow:hidden;text-overflow:ellipsis}\nheader{overflow-x:auto}\n")
PY
curl -fLsS 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -o MicrosoftEdgeWebview2Setup.exe
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 "${GO:-go}" build -buildvcs=false -trimpath -ldflags='-s -w -H=windowsgui' -o ReleLab.exe .
"${MAKENSIS:-makensis}" -WX -V2 installer.nsi
mkdir -p "$site_root/dist/downloads"
install -m 644 ReleLab-Setup-x64.exe "$site_root/dist/downloads/ReleLab-Setup-x64.exe"
