# Copies the game pictures that ship with the engine into public\art, where the app loads them from.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$src = Join-Path $root 'vendor\save-garage\ui\art'
$dst = Join-Path $root 'public\art'
if (Test-Path $dst) { Remove-Item $dst -Recurse -Force }
Copy-Item $src $dst -Recurse
Write-Host 'Art copied to' $dst
