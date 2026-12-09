# PyInstaller runtime hook (Linux and macOS builds, scripts/build-engine.sh): runs before the engine starts.
#
# On Linux the packaged engine runs with LD_LIBRARY_PATH pointing at its own bundled libraries (PyInstaller keeps the
# value it was started with in LD_LIBRARY_PATH_ORIG). Every program the engine starts inherits it, so the system's
# curl (how the engine reaches GarlicSaves) loaded the bundled libssl instead of the system's and could fail with
# "version `OPENSSL_3.2.0' not found" on a newer distribution than the build machine. Save Garage already fixes this
# for opening the browser; this does it once for every child process.
#
# Only children see the change: the dynamic linker read LD_LIBRARY_PATH when this process started. The engine's own
# helpers are this same frozen program, and its bootloader sets the bundled path again for each of them.
import os
import sys

if sys.platform.startswith('linux') and getattr(sys, 'frozen', False):
    _orig = os.environ.get('LD_LIBRARY_PATH_ORIG')
    if _orig:
        os.environ['LD_LIBRARY_PATH'] = _orig
    else:
        os.environ.pop('LD_LIBRARY_PATH', None)
