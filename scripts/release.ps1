# Publishes a new version: bumps the patch version, writes the notes into the in-app changelog (src/changelog.json,
# shown in the "What's new" window after the update), builds the installer and uploads it as a GitHub release.
# Every installed Sidesave checks these releases, downloads the new version in the background and offers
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

  # The in-app changelog: newest first, one entry per version (replaced if this version is released again).
  $logPath = Join-Path $root 'src\changelog.json'
  $log = @()
  if (Test-Path $logPath) { $log = @(Get-Content $logPath -Raw -Encoding UTF8 | ConvertFrom-Json) }
  $entry = [pscustomobject]@{ version = $version; date = (Get-Date -Format 'yyyy-MM-dd'); notes = $lines }
  $log = @($entry) + @($log | Where-Object { $_.version -ne $version })
  $json = ConvertTo-Json -InputObject $log -Depth 5
  [IO.File]::WriteAllText($logPath, $json + "`n", (New-Object Text.UTF8Encoding($false)))

  npm run installer
  if ($LASTEXITCODE) { throw 'Build failed.' }

  $exe = "release\Sidesave-Setup-$version.exe"
  $assets = @($exe, "$exe.blockmap", 'release\latest.yml')
  foreach ($a in $assets) { if (-not (Test-Path $a)) { throw "Missing $a" } }

  $body = ($lines | ForEach-Object { "- $_" }) -join "`n"
  git add -A
  git commit -q -m "Release ${version}" -m $body -m "Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
  git push -q origin main
  gh release create "v$version" @assets --title "Sidesave $version" --notes $body
  if ($LASTEXITCODE) { throw 'Upload failed.' }
  Write-Host "Published Sidesave $version. Installed apps will offer the update within 30 minutes, or on their next start."
} finally {
  Pop-Location
}
