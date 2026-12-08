#!/usr/bin/env bash
# Linux counterpart of scripts/build-engine.ps1. Packs the save engine and the built app into
# build/engine/SidesaveEngine/SidesaveEngine (an ELF binary, no Python needed on the user's PC).
# Run `npm run build` first. Uses $PYTHON if set, else python3.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SG="$ROOT/vendor/save-garage"
PY="${PYTHON:-python3}"
DIST="$ROOT/dist"
OUT="$ROOT/build/engine"
ENG="$ROOT/build/sg/engine"

[ -f "$DIST/index.html" ] || { echo "Build the app first: npm run build" >&2; exit 1; }

# Sidesave's changes to the engine go into a copy (build/sg/engine); vendor/save-garage stays as shipped.
"$PY" -I "$ROOT/scripts/patch-engine.py" "$SG" "$ROOT/build/sg"

# Engine runtime deps + PyInstaller (requirements.txt lists cryptography, psutil; ed25519 and the rest are vendored).
"$PY" -m pip install --quiet --upgrade pip
"$PY" -m pip install --quiet -r "$SG/requirements.txt" pyinstaller

# Fixed hidden imports plus every engine and worker module, so `--mod <module>` resolves inside the binary.
HIDDEN=(app money garlic savedit statnames sqlite3 ipaddress select uuid hashlib tempfile \
  argparse contextlib stat zipfile runpy urllib.parse)
while IFS= read -r m; do HIDDEN+=("$m"); done < <(
  ls "$ENG"/*.py "$ENG"/workers/*.py 2>/dev/null | xargs -n1 basename | sed 's/\.py$//' | sort -u)
HIDDEN_ARGS=()
for m in $(printf '%s\n' "${HIDDEN[@]}" | sort -u); do HIDDEN_ARGS+=(--hidden-import "$m"); done

# --add-data uses ':' as the separator on Linux (';' on Windows).
"$PY" -m PyInstaller "$ENG/main.py" --name SidesaveEngine --console --onedir --noconfirm --clean \
  --distpath "$OUT" --workpath "$ROOT/build/work" --specpath "$ROOT/build" \
  --paths "$ENG" --paths "$ENG/workers" --paths "$SG/vendor" \
  --runtime-hook "$ROOT/scripts/pyi_mimefix.py" \
  --add-data "$SG/vendor:vendor" --add-data "$DIST:ui" --add-data "$ENG/workers:engine/workers" \
  --add-data "$ROOT/LICENSE:." --add-data "$ROOT/NOTICE-SaveGarage:." --add-data "$SG/CREDITS.md:." \
  "${HIDDEN_ARGS[@]}" --collect-all cryptography --collect-all psutil

echo "Engine built: $OUT/SidesaveEngine/SidesaveEngine"
