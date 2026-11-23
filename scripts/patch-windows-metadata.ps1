<#
.SYNOPSIS
  Complete the Windows PE VERSIONINFO on a built LunarQuest executable.

.DESCRIPTION
  tauri-build already embeds ProductName, FileDescription, CompanyName, LegalCopyright,
  FileVersion, and ProductVersion. It does not set `OriginalFilename`, which some reputation
  systems treat as a missing-metadata signal. This step patches the built executable BEFORE it
  is packaged and signed, using a pinned rcedit release whose SHA-256 is verified.

  No packer or obfuscator is used: rcedit only rewrites the standard RT_VERSION resource.

  Environment:
    LQ_APP_VERSION  Version string written to FileVersion/ProductVersion (required)
    LQ_RCEDIT       Optional absolute path to rcedit.exe
#>
param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Targets
)

$ErrorActionPreference = "Stop"
# Windows PowerShell 5.1 defaults to TLS 1.0; GitHub requires TLS 1.2 for the pinned download.
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

# rcedit v2.0.0 x64, MIT licensed. Pin the hash so the build never executes an unverified binary.
$RcEditUrl = "https://github.com/electron/rcedit/releases/download/v2.0.0/rcedit-x64.exe"
$RcEditSha256 = "3e7801db1a5edbec91b49a24a094aad776cb4515488ea5a4ca2289c400eade2a"

$version = $env:LQ_APP_VERSION
if (-not $version -or $version -notmatch '^\d+\.\d+\.\d+$') {
  throw "patch-windows-metadata: set LQ_APP_VERSION to a plain x.y.z version"
}

function Resolve-RcEdit {
  if ($env:LQ_RCEDIT -and (Test-Path -LiteralPath $env:LQ_RCEDIT)) {
    return $env:LQ_RCEDIT
  }
  $command = Get-Command rcedit.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }

  $cached = Join-Path $env:TEMP "lq-rcedit-2.0.0.exe"
  if (-not (Test-Path -LiteralPath $cached)) {
    Invoke-WebRequest -Uri $RcEditUrl -OutFile $cached -UseBasicParsing
  }
  $actual = (Get-FileHash -Algorithm SHA256 -LiteralPath $cached).Hash.ToLowerInvariant()
  if ($actual -ne $RcEditSha256) {
    Remove-Item -LiteralPath $cached -Force -ErrorAction SilentlyContinue
    throw "patch-windows-metadata: rcedit checksum mismatch ($actual)"
  }
  return $cached
}

$rcedit = Resolve-RcEdit
$patched = 0

foreach ($file in @($Targets)) {
  if (-not $file -or -not (Test-Path -LiteralPath $file)) { continue }
  $baseName = [System.IO.Path]::GetFileName($file)
  # Cargo emits `lunarquest.exe`; Tauri ships it as `LunarQuest.exe` (productName).
  $originalName = if ($baseName -ieq "lunarquest.exe") { "LunarQuest.exe" } else { $baseName }

  & $rcedit $file `
    --set-version-string "CompanyName" "The Lunar Org" `
    --set-version-string "FileDescription" "LunarQuest" `
    --set-version-string "LegalCopyright" "Copyright (C) 2026 The Lunar Org" `
    --set-version-string "OriginalFilename" $originalName `
    --set-version-string "ProductName" "LunarQuest" `
    --set-file-version $version `
    --set-product-version $version
  if ($LASTEXITCODE -ne 0) {
    throw "patch-windows-metadata: rcedit failed for $file"
  }

  $info = (Get-Item -LiteralPath $file).VersionInfo
  if ($info.OriginalFilename -ne $originalName) {
    throw "patch-windows-metadata: verification failed for $file (OriginalFilename=$($info.OriginalFilename))"
  }
  Write-Output "patch-windows-metadata: $file -> OriginalFilename=$originalName"
  $patched += 1
}

if ($patched -eq 0) {
  throw "patch-windows-metadata: no built executable was found"
}
Write-Output "patch-windows-metadata: patched $patched executable(s)"
