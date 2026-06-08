param()

$desktop = [Environment]::GetFolderPath("Desktop")
$projectDir = "C:\Users\justi\AI powered Calander"
$icoPath = Join-Path $projectDir "app-icon.ico"
$lnkPath = Join-Path $desktop "CalenDash.lnk"

# ─── Generate a minimal 32x32 RGBA icon ───
function New-CalendarIcon {
  $size = 32
  $pixels = @()

  # Build a simple calendar icon: white background, blue border + bars
  for ($y = 0; $y -lt $size; $y++) {
    for ($x = 0; $x -lt $size; $x++) {
      $border = ($x -eq 0 -or $x -eq 31 -or $y -eq 0 -or $y -eq 31)
      $headerBar = ($y -ge 6 -and $y -le 9)
      $gridLineH = ($y -eq 15 -or $y -eq 22)
      $gridLineV = ($x -eq 11 -or $x -eq 19)
      $dot = ($y -eq 19 -or $y -eq 26) -and ($x -eq 6 -or $x -eq 14 -or $x -eq 22)

      if ($border -or $headerBar) {
        # Blue border/header: RGBA -> BGRA for bitmap
        $pixels += 0xCC; $pixels += 0x7A; $pixels += 0x00; $pixels += 0xFF  # #007aff
      } elseif ($gridLineH -or $gridLineV) {
        $pixels += 0xE0; $pixels += 0xE0; $pixels += 0xE0; $pixels += 0xFF  # Light gray lines
      } elseif ($dot) {
        $pixels += 0xCC; $pixels += 0x7A; $pixels += 0x00; $pixels += 0xFF  # Blue dot
      } else {
        $pixels += 0xFF; $pixels += 0xFF; $pixels += 0xFF; $pixels += 0xFF  # White
      }
    }
  }

  # AND mask (1 bit per pixel, 0 = opaque, 1 = transparent) — all opaque
  $maskSize = ($size * $size) / 8
  $andMask = @(0) * $maskSize

  # ─── Build ICO file ───
  $ico = [System.Collections.ArrayList]@()

  # ICO header
  $ico.Add(0x00) > $null  # reserved
  $ico.Add(0x00) > $null
  $ico.Add(0x01) > $null  # type=1 (icon)
  $ico.Add(0x00) > $null
  $ico.Add(0x01) > $null  # count=1
  $ico.Add(0x00) > $null

  # Directory entry
  $bmpSize = 40 + ($size * $size * 4) + $maskSize
  $offset = 6 + 16
  $ico.Add([byte]$size) > $null    # width
  $ico.Add([byte]$size) > $null    # height
  $ico.Add(0x00) > $null           # colors
  $ico.Add(0x00) > $null           # reserved
  $ico.Add(0x01) > $null           # planes
  $ico.Add(0x00) > $null
  $ico.Add(0x20) > $null           # bpp=32
  $ico.Add(0x00) > $null
  # size (4 bytes, little-endian)
  $ico.Add([byte]($bmpSize -band 0xFF)) > $null
  $ico.Add([byte](($bmpSize -shr 8) -band 0xFF)) > $null
  $ico.Add([byte](($bmpSize -shr 16) -band 0xFF)) > $null
  $ico.Add([byte](($bmpSize -shr 24) -band 0xFF)) > $null
  # offset (4 bytes, little-endian)
  $ico.Add([byte]($offset -band 0xFF)) > $null
  $ico.Add([byte](($offset -shr 8) -band 0xFF)) > $null
  $ico.Add([byte](($offset -shr 16) -band 0xFF)) > $null
  $ico.Add([byte](($offset -shr 24) -band 0xFF)) > $null

  # BITMAPINFOHEADER (40 bytes)
  $biSize = 40
  $ico.Add([byte]($biSize -band 0xFF)) > $null
  $ico.Add([byte](($biSize -shr 8) -band 0xFF)) > $null
  $ico.Add([byte](($biSize -shr 16) -band 0xFF)) > $null
  $ico.Add([byte](($biSize -shr 24) -band 0xFF)) > $null
  # width
  $ico.Add([byte]($size -band 0xFF)) > $null
  $ico.Add([byte](($size -shr 8) -band 0xFF)) > $null
  $ico.Add([byte](($size -shr 16) -band 0xFF)) > $null
  $ico.Add([byte](($size -shr 24) -band 0xFF)) > $null
  # height (double for ICO)
  $h2 = $size * 2
  $ico.Add([byte]($h2 -band 0xFF)) > $null
  $ico.Add([byte](($h2 -shr 8) -band 0xFF)) > $null
  $ico.Add([byte](($h2 -shr 16) -band 0xFF)) > $null
  $ico.Add([byte](($h2 -shr 24) -band 0xFF)) > $null
  # planes
  $ico.Add(0x01) > $null; $ico.Add(0x00) > $null
  # bpp
  $ico.Add(0x20) > $null; $ico.Add(0x00) > $null
  # compression, size_image, xppm, yppm, clr_used, clr_important
  for ($i = 0; $i -lt 24; $i++) { $ico.Add(0x00) > $null }

  # Pixel data (BGRA)
  foreach ($b in $pixels) { $ico.Add([byte]$b) > $null }

  # AND mask
  foreach ($b in $andMask) { $ico.Add([byte]$b) > $null }

  return $ico.ToArray()
}

# ─── Write .ico file ───
Write-Host "Generating app icon..." -ForegroundColor Cyan
$icoBytes = New-CalendarIcon
[System.IO.File]::WriteAllBytes($icoPath, $icoBytes)

# ─── Create desktop shortcut ───
Write-Host "Creating desktop shortcut..." -ForegroundColor Cyan
$wsh = New-Object -ComObject WScript.Shell
$lnk = $wsh.CreateShortcut($lnkPath)
$lnk.TargetPath = Join-Path $projectDir "start.bat"
$lnk.WorkingDirectory = $projectDir
$lnk.Description = "CalenDash - Daily Academic Planner"
$lnk.IconLocation = "$icoPath, 0"
$lnk.Save()

Write-Host "`nDone!" -ForegroundColor Green
Write-Host "Shortcut created on desktop: $lnkPath" -ForegroundColor Green
Write-Host "Icon saved to: $icoPath" -ForegroundColor Green
