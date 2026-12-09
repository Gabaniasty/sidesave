# Copies the game pictures that ship with the engine into public\art, where the app loads them from.
# `npm run build` does this by itself (scripts/sync-art.cjs); this is the same step on its own.
$ErrorActionPreference = 'Stop'
node (Join-Path $PSScriptRoot 'sync-art.cjs')
if ($LASTEXITCODE) { throw 'Could not copy the art.' }
