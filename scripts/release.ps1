# Publishes a new version: bumps the patch version, builds the installer and uploads it as a GitHub release.
# Every installed Sidesave checks these releases, downloads the new version in the background and offers
# "Restart to update". Usage: powershell -ExecutionPolicy Bypass -File scripts\release.ps1 [-Notes "what changed"] [-NoBump]
param([string]$Notes = 'Fixes and improvements.', [switch]$NoBump)
$ErrorActionPreference = 'Stop'
$root = Split-Path $PSScriptRoot -Parent
Push-Location $root
try {
  if (-not $NoBump) { npm version patch --no-git-tag-version | Out-Null }
  $version = (Get-Content package.json -Raw | ConvertFrom-Json).version
  npm run installer
  if ($LASTEXITCODE) { throw 'Build failed.' }

  $exe = "release\Sidesave-Setup-$version.exe"
  $assets = @($exe, "$exe.blockmap", 'release\latest.yml')
  foreach ($a in $assets) { if (-not (Test-Path $a)) { throw "Missing $a" } }

  git add -A
  git commit -q -m "Release ${version}: $Notes" -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  git push -q origin main
  gh release create "v$version" @assets --title "Sidesave $version" --notes $Notes
  if ($LASTEXITCODE) { throw 'Upload failed.' }
  Write-Host "Published Sidesave $version. Installed apps will offer the update within 30 minutes, or on their next start."
} finally {
  Pop-Location
}
