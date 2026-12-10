#!/usr/bin/env bash
# Linux and macOS counterpart of scripts/build-engine.ps1. Packs the save engine and the built app into a PyInstaller
# folder (no Python needed on the player's computer):
#
#   Linux:  build/engine/SidesaveEngine/SidesaveEngine            (ELF, the CPU of the machine that builds it)
#   macOS:  build/engine-<arch>/SidesaveEngine/SidesaveEngine     (Mach-O; <arch> is x64 or arm64)
#
# electron-builder picks these up (package.json build.linux / build.mac extraResources; on a Mac "${arch}" picks the
# engine that matches each app it packs). A Mac needs one engine per CPU: PyInstaller can't make one universal engine
# from the pip wheels the engine uses, and @electron/universal can't merge two PyInstaller folders.
#
# Run `npm run build` first. Environment:
#   PYTHON        the Python to build with (default python3). On a Mac its CPU decides the engine's, unless:
#   ENGINE_ARCH   macOS only: x64 or arm64. x64 on an Apple Silicon Mac runs the build under Rosetta 2, which needs a
#                 universal2 or Intel Python (the python.org installer is universal2).
#   ENGINE_OUT    where the SidesaveEngine folder goes (default as above).
#
# The build installs PyInstaller and the engine's requirements into a virtual environment (build/venv-<os>-<arch>),
# never into the system Python, so it also works where pip refuses system installs (Debian/Ubuntu, Homebrew).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SG="$ROOT/vendor/save-garage"
PY="${PYTHON:-python3}"
DIST="$ROOT/dist"
ENG="$ROOT/build/sg/engine"

[ -f "$DIST/index.html" ] || { echo "Build the app first: npm run build" >&2; exit 1; }
[ -f "$SG/engine/main.py" ] || { echo "vendor/save-garage is empty: run git submodule update --init" >&2; exit 1; }

OS="$(uname -s)"
case "$OS" in
  Linux) OSNAME=linux ;;
  Darwin) OSNAME=mac ;;
  *) echo "build-engine.sh is for Linux and macOS (this is $OS). On Windows use: npm run engine" >&2; exit 1 ;;
esac

norm_arch() {
  case "$1" in
    x86_64|amd64|x64) echo x64 ;;
    arm64|aarch64) echo arm64 ;;
    *) echo "$1" ;;
  esac
}

# The CPU the engine is built for, and how Python is run for it.
HOST_ARCH="$(norm_arch "$(uname -m)")"
RUN=()
if [ "$OSNAME" = mac ]; then
  ARCH="$(norm_arch "${ENGINE_ARCH:-$("$PY" -c 'import platform; print(platform.machine())')}")"
  case "$ARCH" in x64|arm64) ;; *) echo "ENGINE_ARCH must be x64 or arm64 (got $ARCH)" >&2; exit 1 ;; esac
  if [ "$ARCH" != "$HOST_ARCH" ]; then
    [ "$ARCH" = x64 ] || { echo "An arm64 engine needs an Apple Silicon Mac." >&2; exit 1; }
    RUN=(arch -x86_64)            # Rosetta 2: the Python (universal2 or Intel) runs as x86_64
  fi
  PYI_ARCH=$([ "$ARCH" = x64 ] && echo x86_64 || echo arm64)
  OUT="${ENGINE_OUT:-$ROOT/build/engine-$ARCH}"
else
  ARCH="$HOST_ARCH"
  if [ -n "${ENGINE_ARCH:-}" ] && [ "$(norm_arch "$ENGINE_ARCH")" != "$ARCH" ]; then
    echo "On Linux the engine is built for this machine's CPU ($ARCH); ENGINE_ARCH=$ENGINE_ARCH can't be cross-built." >&2
    exit 1
  fi
  OUT="${ENGINE_OUT:-$ROOT/build/engine}"
fi
VENV="$ROOT/build/venv-$OSNAME-$ARCH"
WORK="$ROOT/build/work-$OSNAME-$ARCH"
SPEC="$ROOT/build/spec-$OSNAME-$ARCH"
echo "Building the engine for $OSNAME $ARCH into $OUT"

# Sidesave's changes to the engine go into a copy (build/sg/engine); vendor/save-garage stays as shipped.
${RUN[@]+"${RUN[@]}"} "$PY" -I "$ROOT/scripts/patch-engine.py" "$SG" "$ROOT/build/sg"

# Engine runtime deps + PyInstaller, in this OS/CPU's own virtual environment.
if [ ! -x "$VENV/bin/python" ]; then
  ${RUN[@]+"${RUN[@]}"} "$PY" -m venv "$VENV" || {
    echo "Could not make a Python virtual environment. On Debian/Ubuntu: sudo apt install python3-venv" >&2
    exit 1
  }
fi
VPY=(${RUN[@]+"${RUN[@]}"} "$VENV/bin/python")
if [ "$OSNAME" = mac ]; then
  got="$(norm_arch "$("${VPY[@]}" -c 'import platform; print(platform.machine())')")"
  [ "$got" = "$ARCH" ] || { echo "The Python runs as $got, not $ARCH. Use an $ARCH (or universal2) Python." >&2; exit 1; }
fi
"${VPY[@]}" -m pip install --quiet --upgrade pip
# requirements.txt lists cryptography and psutil; ed25519 and the rest are vendored.
"${VPY[@]}" -m pip install --quiet -r "$SG/requirements.txt" pyinstaller

# Fixed hidden imports plus every engine and worker module, so `--mod <module>` resolves inside the binary.
HIDDEN=(app money garlic savedit statnames sqlite3 ipaddress select uuid hashlib tempfile \
  argparse contextlib stat zipfile runpy urllib.parse)
while IFS= read -r m; do HIDDEN+=("$m"); done < <(
  ls "$ENG"/*.py "$ENG"/workers/*.py 2>/dev/null | xargs -n1 basename | sed 's/\.py$//' | sort -u)
HIDDEN_ARGS=()
for m in $(printf '%s\n' "${HIDDEN[@]}" | sort -u); do HIDDEN_ARGS+=(--hidden-import "$m"); done

EXTRA=()
if [ "$OSNAME" = mac ]; then
  # One CPU per engine (see the top). PyInstaller ad-hoc signs what it builds; electron-builder signs it again with
  # the app (Developer ID when CSC_LINK is set, ad-hoc otherwise).
  EXTRA+=(--target-arch "$PYI_ARCH")
fi

# --add-data uses ':' as the separator on Linux and macOS (';' on Windows).
# Runtime hooks: .js/.css types for the UI (all systems), and a clean library path for the programs the engine starts
# (curl, xdg-open) on Linux.
"${VPY[@]}" -m PyInstaller "$ENG/main.py" --name SidesaveEngine --console --onedir --noconfirm --clean \
  --distpath "$OUT" --workpath "$WORK" --specpath "$SPEC" \
  --paths "$ENG" --paths "$ENG/workers" --paths "$ROOT/build/sg/vendor" \
  --runtime-hook "$ROOT/scripts/pyi_mimefix.py" --runtime-hook "$ROOT/scripts/pyi_posixenv.py" \
  --add-data "$ROOT/build/sg/vendor:vendor" --add-data "$DIST:ui" --add-data "$ENG/workers:engine/workers" \
  --add-data "$ROOT/LICENSE:." --add-data "$ROOT/NOTICE-SaveGarage:." --add-data "$SG/CREDITS.md:." \
  ${EXTRA[@]+"${EXTRA[@]}"} "${HIDDEN_ARGS[@]}" --collect-all cryptography --collect-all psutil

BIN="$OUT/SidesaveEngine/SidesaveEngine"
[ -x "$BIN" ] || { echo "PyInstaller finished but $BIN is missing." >&2; exit 1; }

# Smoke test: the engine must start, serve its API on 127.0.0.1 and answer with this run's token. Skipped when the
# engine can't run here (an x64 engine on a Mac without Rosetta 2) or with SKIP_ENGINE_SMOKE=1.
if [ "${SKIP_ENGINE_SMOKE:-0}" != 1 ]; then
  "${VPY[@]}" -I "$ROOT/scripts/engine-smoke.py" "$BIN"
fi

echo "Engine built: $BIN"
