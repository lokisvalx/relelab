#!/usr/bin/env python3
import os
import shutil
import subprocess
import tempfile
from pathlib import Path
import re

def main():
    source_root = Path(__file__).resolve().parent
    site_root = source_root.parent
    dist_dir = site_root / "dist"

    print("Building ReleLab from current source code...")

    with tempfile.TemporaryDirectory() as tmpdir:
        build_root = Path(tmpdir)

        # Copy Go files and icon
        for name in ["main.go", "fileio.go", "go.mod", "go.sum", "THIRD-PARTY.txt", "logo.ico", "rsrc.syso"]:
            if (source_root / name).exists():
                shutil.copy(source_root / name, build_root / name)

        web_dir = build_root / "web"
        web_dir.mkdir(parents=True, exist_ok=True)

        # Copy web frontend assets
        for name in ["index.html", "faculty-emblem.svg", "favicon.ico"]:
            if (dist_dir / name).exists():
                shutil.copy(dist_dir / name, web_dir / name)

        for folder in ["js", "css", "photos"]:
            src_folder = dist_dir / folder
            if src_folder.exists():
                dst_folder = web_dir / folder
                if dst_folder.exists():
                    shutil.rmtree(dst_folder)
                shutil.copytree(src_folder, dst_folder)

        if (source_root / "windows.js").exists():
            shutil.copy(source_root / "windows.js", web_dir / "js" / "windows.js")
            shutil.copy(source_root / "windows.js", web_dir / "windows.js")

        # Process index.html
        index_path = web_dir / "index.html"
        if index_path.exists():
            page = index_path.read_text(encoding="utf-8")
            page = re.sub(r'<a id="windowsDownload"[^>]*>.*?</a>', '', page)
            page = re.sub(r'<a id="changesDownload"[^>]*>.*?</a>', '', page)

            page = page.replace('<script defer src="js/app.js"></script>', '<script defer src="js/app.js"></script><script defer src="js/windows.js"></script>')
            page = page.replace('<button id="saveScheme" title="Сохранить">Сохранить</button>', '<button id="saveScheme" title="Ctrl+S">Сохранить</button><button id="saveSchemeAs" title="Ctrl+Shift+S">Сохранить как</button>')
            page = page.replace('<button id="import">', '<button id="import" title="Ctrl+O">')
            index_path.write_text(page, encoding="utf-8")

        # Process app.js
        app_path = web_dir / "js" / "app.js"
        if app_path.exists():
            script = app_path.read_text(encoding="utf-8")
            script = script.replace("function save(){try", "function save(){if(typeof desktopDraft==='function'&&typeof fileReady!=='undefined'){desktopDraft(doc);return;}try")
            script = script.replace("function replace(next){\n stop();", "function replace(next){\n if(typeof desktopNewFile==='function')desktopNewFile();\n stop();")
            app_path.write_text(script, encoding="utf-8")

        # Append style adjustments
        style_path = web_dir / "css" / "style.css"
        if style_path.exists():
            with style_path.open("a", encoding="utf-8") as css:
                css.write("\n#saved{max-width:200px;overflow:hidden;text-overflow:ellipsis}\nheader{overflow-x:auto}\n")

        env = os.environ.copy()
        env["GOOS"] = "windows"
        env["GOARCH"] = "amd64"
        env["CGO_ENABLED"] = "0"

        print("Generating Windows icon resource (.syso)...")
        subprocess.run([
            shutil.which("go") or "go",
            "run", "github.com/akavel/rsrc@latest",
            "-ico", "logo.ico",
            "-o", "rsrc.syso"
        ], cwd=build_root, env=env, check=True)
        shutil.copy(build_root / "rsrc.syso", source_root / "rsrc.syso")

        # Build Go executable (ReleLab.exe)
        print("Compiling Go executable (ReleLab.exe)...")
        subprocess.run([
            shutil.which("go") or "go",
            "build",
            "-buildvcs=false",
            "-trimpath",
            "-ldflags=-s -w -H=windowsgui",
            "-o", "ReleLab.exe",
            "main.go", "fileio.go"
        ], cwd=build_root, env=env, check=True)

        exe_out = site_root / "ReleLab.exe"
        shutil.copy(build_root / "ReleLab.exe", exe_out)
        if (build_root / "logo.ico").exists():
            shutil.copy(build_root / "logo.ico", site_root / "logo.ico")
            shutil.copy(build_root / "logo.ico", site_root / "windows" / "logo.ico")
        print(f"Built executable and icon: {exe_out}")

        # Digitally sign with Vorlan certificate
        sign_ps1 = source_root / "sign.ps1"
        if sign_ps1.exists():
            subprocess.run(["powershell", "-ExecutionPolicy", "Bypass", "-File", str(sign_ps1), "-FilePath", str(exe_out)], check=False)

if __name__ == "__main__":
    main()
