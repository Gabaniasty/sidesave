"""Starts the save engine (Save Garage's engine/main.py) unchanged, with two small fixes for serving this app:

- Some Windows PCs map .js to text/plain in the registry, and browsers refuse to run a module script served
  that way, so the right types are registered before the engine starts.
- Nothing else is changed: every argument is passed through as it is.
"""
import mimetypes
import runpy
import sys
from pathlib import Path

mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('image/svg+xml', '.svg')

main = Path(sys.argv[1]).resolve()
sys.argv = [str(main)] + sys.argv[2:]
sys.path.insert(0, str(main.parent))
runpy.run_path(str(main), run_name='__main__')
