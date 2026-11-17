# LunarQuest zero-flag installer (Windows PowerShell).
#
#   irm https://lunarquest.pages.dev/install.ps1 | iex
#
# Downloads the signed-off release installer over HTTPS, verifies its SHA-256
# against the published manifest, clears the Zone.Identifier mark-of-the-web, and
# launches setup. Audit this file before running it.
$ErrorActionPreference = "Stop"

$Version = "1.5.3"
$BaseUrl = "https://lunarquest.pages.dev"
$Artifact = "LunarQuest_${Version}_x64-setup.exe"

$Work = Join-Path $env:TEMP ("lunarquest-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Work -Force | Out-Null

try {
  Write-Host "LunarQuest v$Version | Windows x64"
  Write-Host "Fetching checksum manifest..."
  $sums = Join-Path $Work "SHA256SUMS.txt"
  Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/downloads/SHA256SUMS.txt" -OutFile $sums

  $escaped = [regex]::Escape($Artifact)
  $expected = (Get-Content $sums |
    Where-Object { $_ -match "\s$escaped$" } |
    ForEach-Object { ($_ -split '\s+')[0] } |
    Select-Object -First 1)
  if (-not $expected) { throw "No checksum published for $Artifact" }

  Write-Host "Downloading $Artifact..."
  $installer = Join-Path $Work $Artifact
  Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/downloads/$Artifact" -OutFile $installer

  $actual = (Get-FileHash -Algorithm SHA256 -Path $installer).Hash.ToLower()
  if ($actual -ne $expected.ToLower()) {
    throw "Checksum mismatch (expected $expected, got $actual)"
  }
  Write-Host "SHA-256 verified."

  # curl/Invoke-WebRequest mark downloaded files; clear it so SmartScreen runs setup normally.
  Unblock-File -Path $installer

  Write-Host "Launching installer..."
  Start-Process -FilePath $installer -Wait
  Write-Host "✓ LunarQuest v$Version installed"
}
finally {
  Remove-Item -Recurse -Force $Work -ErrorAction SilentlyContinue
}
