# Updates the save engine to Save Garage's newest release (GitHub tags), then refreshes the art and the runtime.
# New engine features and fixes for new game patches come in this way. Run it, then rebuild with start.bat.
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
$sg = Join-Path $root 'vendor\save-garage'

Push-Location $sg
try {
  git fetch --tags --depth 1 origin
  $latest = (git tag --sort=-v:refname | Select-Object -First 1)
  if (-not $latest) { throw 'No release tags found.' }
  $current = (git describe --tags --exact-match 2>$null)
  if ($current -eq $latest) { Write-Host "Engine is already on $latest."; return }
  git fetch --depth 1 origin "refs/tags/${latest}:refs/tags/${latest}"
  git checkout --quiet $latest
  .\.venv\Scripts\python -m pip install --quiet -r requirements.txt
  Write-Host "Engine updated to $latest."
} finally {
  Pop-Location
}

& (Join-Path $PSScriptRoot 'sync-art.ps1')
Write-Host 'Run start.bat to rebuild and start.'
