# Publishes a new version: bumps the patch version, writes the notes into the in-app changelog (src/changelog.json,
# shown in the "What's new" window after the update), builds the installer and uploads it as a GitHub release.
# Every installed copy of GTA 6 Unlocks checks these releases, downloads the new version in the background and offers
# "Restart to update".
# Usage: powershell -ExecutionPolicy Bypass -File scripts\release.ps1 -Notes "First change | Second change | ..." [-NoBump]
# Separate changes with " | "; each becomes one line in What's new.
param([string]$Notes = 'Fixes and improvements.', [switch]$NoBump)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
  if (-not $NoBump) { npm version patch --no-git-tag-version | Out-Null }
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  $lines = @($Notes -split '\s*\|\s*' | Where-Object { $_.Trim() })

  # The in-app changelog (src/changelog.json), written by Node: PowerShell 5.1's JSON cmdlets nested old entries.
  node (Join-Path $PSScriptRoot 'changelog.cjs') $version ($lines -join ' | ')
  if ($LASTEXITCODE) { throw 'Could not write the changelog.' }

  npm run installer
  if ($LASTEXITCODE) { throw 'Build failed.' }

  # The installer's name never changes (package.json build.win.artifactName), so the latest-download link stays put.
  # This script releases Windows only; .github/workflows/release.yml builds all three systems into a draft release.
  $exe = "release\GTA6Unlocks-Setup.exe"
  $assets = @($exe, "$exe.blockmap", 'release\latest.yml')
  foreach ($a in $assets) { if (-not (Test-Path $a)) { throw "Missing $a" } }

  $body = ($lines | ForEach-Object { "- $_" }) -join "`n"
  git add -A
  git commit -q -m "Release ${version}" -m $body -m "Co-Authored-By: Claude Opus 4.8 <noreply@anthropic.com>"
  git push -q origin main
  gh release create "v$version" @assets --title "GTA 6 Unlocks $version" --notes $body
  if ($LASTEXITCODE) { throw 'Upload failed.' }
  Write-Host "Published GTA 6 Unlocks $version. Installed apps will offer the update within 30 minutes, or on their next start."
} finally {
  Pop-Location
}
