# Draws the Sidesave mark (two stacked save slots) as a 256x256 PNG for the app and installer icon.
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$root = Split-Path $PSScriptRoot -Parent
$out = Join-Path $root 'build-resources\icon.png'
New-Item -ItemType Directory (Split-Path $out) -Force | Out-Null

$size = 256
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.Clear([System.Drawing.Color]::Transparent)

function RoundRect([float]$x, [float]$y, [float]$w, [float]$h, [float]$r) {
  $p = New-Object System.Drawing.Drawing2D.GraphicsPath
  $d = $r * 2
  $p.AddArc($x, $y, $d, $d, 180, 90)
  $p.AddArc($x + $w - $d, $y, $d, $d, 270, 90)
  $p.AddArc($x + $w - $d, $y + $h - $d, $d, $d, 0, 90)
  $p.AddArc($x, $y + $h - $d, $d, $d, 90, 90)
  $p.CloseFigure()
  return $p
}

# Tile
$bg = RoundRect 8 8 240 240 56
$g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 20, 20, 20))), $bg)
# Back slot (outline) and front slot (filled), as in the app's mark
$s = 240 / 24
$back = RoundRect (8 + 3 * $s) (8 + 5.5 * $s) (11 * $s) (14 * $s) (2.5 * $s)
$pen = New-Object System.Drawing.Pen ([System.Drawing.Color]::FromArgb(255, 236, 236, 234)), (1.75 * $s)
$g.DrawPath($pen, $back)
$front = RoundRect (8 + 10 * $s) (8 + 3.5 * $s) (11 * $s) (14 * $s) (2.5 * $s)
$g.FillPath((New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(255, 236, 236, 234))), $front)

$bmp.Save($out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose(); $bmp.Dispose()
Write-Host 'Icon written to' $out
