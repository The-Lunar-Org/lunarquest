<#
.SYNOPSIS
  Authenticode signing helper for LunarQuest Windows artifacts.

.DESCRIPTION
  Signs one or more files with the locally installed certificate, a PFX, or Azure Trusted
  Signing. All configuration comes from environment variables so no secret ever lives in the
  repository. Invoked by Tauri's optional `signCommand` overlay and by the remote build script.

  Standard signtool certificate:
    LQ_SIGN_THUMBPRINT   SHA-1 thumbprint of a certificate in CurrentUser\My or LocalMachine\My
    LQ_SIGN_SUBJECT      Alternative: certificate subject name (/n)
    LQ_SIGN_PFX          Alternative: path to a .pfx file
    LQ_SIGN_PFX_PASSWORD Password for the PFX

  Azure Trusted Signing (requires AzureSignTool.exe on PATH):
    LQ_TRUSTED_SIGNING_ENDPOINT  https://<region>.codesigning.azure.net
    LQ_TRUSTED_SIGNING_ACCOUNT   Trusted Signing account name
    LQ_TRUSTED_SIGNING_PROFILE   Certificate profile name

  Optional:
    LQ_SIGN_TIMESTAMP    RFC3161 timestamp URL (default http://timestamp.digicert.com)
    LQ_SIGNTOOL          Explicit path to signtool.exe
    LQ_SIGN_COMMAND      Full custom command; "%1" is replaced with the file path

.EXAMPLE
  powershell -NoProfile -ExecutionPolicy RemoteSigned -File scripts/sign-windows.ps1 `
    src-tauri/resources/lunarquest-runner-windows.exe
#>
param(
  [Parameter(ValueFromRemainingArguments = $true)]
  [string[]]$Targets
)

$ErrorActionPreference = "Stop"

$files = @($Targets | Where-Object { $_ -and (Test-Path -LiteralPath $_) })
if ($files.Count -eq 0) {
  throw "sign-windows: no existing files were supplied"
}

$timestamp = if ($env:LQ_SIGN_TIMESTAMP) { $env:LQ_SIGN_TIMESTAMP } else { "http://timestamp.digicert.com" }

function Invoke-CustomCommand {
  param([string]$File)
  $expanded = $env:LQ_SIGN_COMMAND.Replace("%1", "`"$File`"")
  cmd.exe /c $expanded
  if ($LASTEXITCODE -ne 0) { throw "sign-windows: custom signing command failed for $File" }
}

function Resolve-SignTool {
  if ($env:LQ_SIGNTOOL -and (Test-Path -LiteralPath $env:LQ_SIGNTOOL)) {
    return $env:LQ_SIGNTOOL
  }
  $command = Get-Command signtool.exe -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }

  $kitsRoot = Join-Path ${env:ProgramFiles(x86)} "Windows Kits\10\bin"
  if (Test-Path -LiteralPath $kitsRoot) {
    $candidate = Get-ChildItem -LiteralPath $kitsRoot -Recurse -Filter signtool.exe -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match '\\x64\\' } |
      Sort-Object FullName -Descending |
      Select-Object -First 1
    if ($candidate) { return $candidate.FullName }
  }
  throw "sign-windows: signtool.exe not found. Set LQ_SIGNTOOL to its absolute path."
}

if ($env:LQ_SIGN_COMMAND) {
  foreach ($file in $files) { Invoke-CustomCommand -File $file }
  Write-Output "sign-windows: signed $($files.Count) file(s) with LQ_SIGN_COMMAND"
  exit 0
}

if ($env:LQ_TRUSTED_SIGNING_ENDPOINT) {
  $azureSignTool = Get-Command AzureSignTool.exe -ErrorAction SilentlyContinue
  if (-not $azureSignTool) {
    throw "sign-windows: Azure Trusted Signing requested but AzureSignTool.exe is not on PATH."
  }
  if (-not $env:LQ_TRUSTED_SIGNING_ACCOUNT -or -not $env:LQ_TRUSTED_SIGNING_PROFILE) {
    throw "sign-windows: set LQ_TRUSTED_SIGNING_ACCOUNT and LQ_TRUSTED_SIGNING_PROFILE."
  }
  foreach ($file in $files) {
    & $azureSignTool.Source sign `
      --trusted-signing-endpoint $env:LQ_TRUSTED_SIGNING_ENDPOINT `
      --trusted-signing-account $env:LQ_TRUSTED_SIGNING_ACCOUNT `
      --trusted-signing-certificate-profile $env:LQ_TRUSTED_SIGNING_PROFILE `
      --file-digest sha256 `
      --timestamp-rfc3161 $timestamp `
      --timestamp-digest sha256 `
      $file
    if ($LASTEXITCODE -ne 0) { throw "sign-windows: Azure Trusted Signing failed for $file" }
  }
  Write-Output "sign-windows: signed $($files.Count) file(s) with Azure Trusted Signing"
  exit 0
}

$signTool = Resolve-SignTool
$common = @("sign", "/fd", "sha256", "/td", "sha256", "/tr", $timestamp)

if ($env:LQ_SIGN_THUMBPRINT) {
  $common += @("/sha1", $env:LQ_SIGN_THUMBPRINT)
} elseif ($env:LQ_SIGN_SUBJECT) {
  $common += @("/n", $env:LQ_SIGN_SUBJECT)
} elseif ($env:LQ_SIGN_PFX) {
  $common += @("/f", $env:LQ_SIGN_PFX)
  if ($env:LQ_SIGN_PFX_PASSWORD) { $common += @("/p", $env:LQ_SIGN_PFX_PASSWORD) }
} else {
  throw "sign-windows: set LQ_SIGN_THUMBPRINT, LQ_SIGN_SUBJECT, LQ_SIGN_PFX, LQ_SIGN_COMMAND, or LQ_TRUSTED_SIGNING_ENDPOINT."
}

foreach ($file in $files) {
  & $signTool @common $file
  if ($LASTEXITCODE -ne 0) { throw "sign-windows: signtool sign failed for $file" }
  & $signTool verify /pa /v $file | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "sign-windows: signtool verify failed for $file" }
}

Write-Output "sign-windows: signed and verified $($files.Count) file(s)"
