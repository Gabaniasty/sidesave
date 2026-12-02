# Puts the engine and this app together in .\runtime: the engine's files as they are, and the built app
# (dist) as the engine's ui folder, so the engine serves this app instead of its own.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$sg = Join-Path $root 'vendor\save-garage'
$rt = Join-Path $root 'runtime'
$dist = Join-Path $root 'dist'

if (-not (Test-Path (Join-Path $dist 'index.html'))) { throw 'Build the app first: npm run build' }
if (Test-Path $rt) { Remove-Item $rt -Recurse -Force }
New-Item -ItemType Directory $rt | Out-Null

foreach ($d in 'engine', 'vendor') { Copy-Item (Join-Path $sg $d) (Join-Path $rt $d) -Recurse }
foreach ($f in 'LICENSE', 'NOTICE', 'CREDITS.md', 'README.md') { Copy-Item (Join-Path $sg $f) $rt }
Copy-Item $dist (Join-Path $rt 'ui') -Recurse
Copy-Item (Join-Path $PSScriptRoot 'launch_engine.py') $rt

Write-Host 'Runtime ready in' $rt
