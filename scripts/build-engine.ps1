# Packs the save engine and the built app into build\engine\SidesaveEngine\SidesaveEngine.exe (no Python needed
# on the player's PC). Same PyInstaller recipe as Save Garage's scripts/build_windows.bat, with this app as the ui
# folder and the .js type fix as a runtime hook. Run `npm run build` first.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$sg = Join-Path $root 'vendor\save-garage'
$py = Join-Path $sg '.venv\Scripts\python.exe'
$dist = Join-Path $root 'dist'
$out = Join-Path $root 'build\engine'

if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw 'Build the app first: npm run build' }

# Sidesave's changes to the engine go into a copy (build\sg\engine); vendor\save-garage stays as Save Garage ships it.
$eng = Join-Path $root 'build\sg\engine'
& $py -I (Join-Path $PSScriptRoot 'patch-engine.py') $sg (Join-Path $root 'build\sg')
if ($LASTEXITCODE) { throw 'Could not patch the engine.' }
& $py -m pip install --quiet pyinstaller
if ($LASTEXITCODE) { throw 'Could not install PyInstaller.' }

$hidden = 'app', 'money', 'garlic', 'savedit', 'statnames', 'sqlite3', 'ipaddress', 'select', 'uuid', 'hashlib', 'tempfile',
  'argparse', 'contextlib', 'stat', 'zipfile', 'runpy', 'urllib.parse'
# Every engine and worker module, so `--mod <module>` finds them inside the exe.
$mods = Get-ChildItem $eng, (Join-Path $eng 'workers') -Filter *.py | ForEach-Object { $_.BaseName }
$hiddenArgs = ($hidden + $mods | Sort-Object -Unique) | ForEach-Object { '--hidden-import', $_ }

# A console build, started hidden by the app (windowsHide) and by the engine for its helpers (CREATE_NO_WINDOW).
# A windowed (--noconsole) build shows an invisible error box and hangs when a helper fails, instead of reporting it.
& $py -m PyInstaller (Join-Path $eng 'main.py') --name SidesaveEngine --console --onedir --noconfirm --clean `
  --distpath $out --workpath (Join-Path $root 'build\work') --specpath (Join-Path $root 'build') `
  --paths $eng --paths (Join-Path $eng 'workers') --paths (Join-Path $root 'build\sg\vendor') `
  --runtime-hook (Join-Path $PSScriptRoot 'pyi_mimefix.py') `
  --add-data "$(Join-Path $root 'build\sg\vendor');vendor" --add-data "$dist;ui" --add-data "$(Join-Path $eng 'workers');engine\workers" `
  --add-data "$(Join-Path $root 'LICENSE');." --add-data "$(Join-Path $root 'NOTICE-SaveGarage');." --add-data "$(Join-Path $sg 'CREDITS.md');." `
  @hiddenArgs --collect-all cryptography --collect-all psutil
if ($LASTEXITCODE) { throw 'PyInstaller failed.' }
Write-Host 'Engine built:' (Join-Path $out 'SidesaveEngine\SidesaveEngine.exe')
