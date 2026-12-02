# PyInstaller runtime hook: runs before the engine starts in the packaged build.
# Some Windows PCs map .js to text/plain in the registry, and browsers refuse module scripts served that way.
import mimetypes

mimetypes.add_type('text/javascript', '.js')
mimetypes.add_type('text/css', '.css')
mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('image/svg+xml', '.svg')
