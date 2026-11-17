# LunarQuest zero-flag installer (Windows PowerShell).
#
#   irm https://lunarquest.pages.dev/install.ps1 | iex
#
# Downloads the latest published release installer over HTTPS, verifies its
# SHA-256 against the published manifest, clears the Zone.Identifier
# mark-of-the-web, and launches setup. Audit this file before running it.
# Pin a specific release with: $env:LUNARQUEST_VERSION = "1.4.0"
$ErrorActionPreference = "Stop"

$BaseUrl = "https://lunarquest.pages.dev"
$RequestedVersion = $env:LUNARQUEST_VERSION
$Work = Join-Path $env:TEMP ("lunarquest-" + [guid]::NewGuid().ToString("N"))
New-Item -ItemType Directory -Path $Work -Force | Out-Null

try {
  Write-Host "Fetching checksum manifest..."
  $sums = Join-Path $Work "SHA256SUMS.txt"
  Invoke-WebRequest -UseBasicParsing -Uri "$BaseUrl/downloads/SHA256SUMS.txt" -OutFile $sums

  if ($RequestedVersion) {
    $Artifact = "LunarQuest_${RequestedVersion}_x64-setup.exe"
  } else {
    # Pick the highest published SemVer installer that actually exists in the manifest.
    $Artifact = Get-Content $sums |
      ForEach-Object { ($_ -split '\s+')[1] } |
      Where-Object { $_ -match '^LunarQuest_\d+\.\d+\.\d+_x64-setup\.exe$' } |
      Sort-Object { [version]($_ -replace '^LunarQuest_', '' -replace '_x64-setup\.exe$', '') } -Descending |
      Select-Object -First 1
  }

  if (-not $Artifact) { throw "No published Windows installer found in SHA256SUMS.txt" }
  $Version = $Artifact -replace '^LunarQuest_', '' -replace '_x64-setup\.exe$', ''

  Write-Host "LunarQuest v$Version | Windows x64"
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

  # Invoke-WebRequest marks downloaded files; clear it so SmartScreen runs setup normally.
  Unblock-File -Path $installer

  Write-Host "Launching installer..."
  Start-Process -FilePath $installer -Wait
  Write-Host "LunarQuest v$Version installed"
}
finally {
  Remove-Item -Recurse -Force $Work -ErrorAction SilentlyContinue
}
