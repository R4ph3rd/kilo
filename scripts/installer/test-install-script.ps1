# CI only (K-PLT-163): runs install/windows.ps1 on a throwaway Windows runner against the newest
# draft or pre-release that carries the installer. Skips with a notice when there is none.
# The shipped script takes no token, and a draft cannot be read without one: its two lookups
# (release, download) are replaced here, the rest (hash check, install, wait, open) runs as is.
# Needs GH_TOKEN and GITHUB_REPOSITORY.
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot '..\..\install\windows.ps1')

if (Test-Path (Join-Path $env:APPDATA 'fr.kilo.serveur')) {
    throw 'A Kilo data folder exists: this test only runs on a clean machine.'
}

$json = gh api "repos/$env:GITHUB_REPOSITORY/releases?per_page=30"
if ($LASTEXITCODE -ne 0) { throw 'gh api failed' }
# Assigned first: Windows PowerShell 5.1 does not unroll a JSON array straight into a pipeline.
$releases = $json | ConvertFrom-Json
$script:release = @($releases | Where-Object { ($_.draft -or $_.prerelease) -and (Select-KiloAssets $_) })[0]
if (-not $script:release) {
    Write-Host '::notice::No draft or pre-release with the Windows installer and SHA256SUMS: install script test skipped.'
    exit 0
}
Write-Host "Testing against $($script:release.tag_name)"

$script:downloads = Join-Path $env:RUNNER_TEMP ('kilo-release-' + [guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $script:downloads
gh release download $script:release.tag_name --repo $env:GITHUB_REPOSITORY --dir $script:downloads `
    --pattern 'Kilo-Installer-*-windows.exe' --pattern 'SHA256SUMS'
if ($LASTEXITCODE -ne 0) { throw 'gh release download failed' }
Remove-Item Env:GH_TOKEN # nothing started below can read it

function Get-KiloRelease { return $script:release }
function Save-KiloFile([string]$Adresse, [string]$Destination) {
    Copy-Item -LiteralPath (Join-Path $script:downloads (Split-Path $Destination -Leaf)) -Destination $Destination
}

$code = Invoke-KiloInstall 'main'
if ($code -ne 0) {
    $log = Join-Path $env:LOCALAPPDATA 'Kilo Installation\install.log'
    if (Test-Path $log) { Get-Content $log -Encoding Unicode }
}
exit $code
