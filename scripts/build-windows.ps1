# SPDX-License-Identifier: AGPL-3.0-or-later
# Build from committed sources only. Use a fresh external working directory.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$BuildDirectory,
    [string]$NodeArchive,
    [string]$NsisImage,
    [string]$MakensisPath = 'makensis.exe',
    [string]$SourceRef = 'HEAD'
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
function Confirm-CommandSucceeded([string]$Stage) {
    if ($LASTEXITCODE -ne 0) { throw "$Stage failed with exit code $LASTEXITCODE" }
}
$repo = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '..')).Path
$build = [IO.Path]::GetFullPath($BuildDirectory)
if ((Test-Path -LiteralPath $build) -or $build.StartsWith($repo+'\',[StringComparison]::OrdinalIgnoreCase)) {
    throw 'Use an unused build directory outside the repository.'
}
$source = Join-Path $build 'source'
$null = New-Item -ItemType Directory -Path $source
$zip = 'node-v22.23.2-win-x64.zip'
if (-not $NodeArchive) {
    $NodeArchive = Join-Path $build $zip
    Invoke-WebRequest -UseBasicParsing -Uri "https://nodejs.org/dist/v22.23.2/$zip" -OutFile $NodeArchive
}
if ((Get-FileHash -LiteralPath $NodeArchive -Algorithm SHA256).Hash -ne '1177b4137ba5adaa56354ae40f1080c7450e8ae09cecb47da459d1c52ac99f97') {
    throw 'Node archive checksum mismatch'
}
$NodeArchive = (Resolve-Path -LiteralPath $NodeArchive).Path
$tree = git -C $repo rev-parse --verify --end-of-options "$SourceRef^{tree}"
Confirm-CommandSucceeded 'Resolve source'
git -C $repo archive --format=tar "--output=$build\src.tar" $tree
Confirm-CommandSucceeded 'Git archive'
tar.exe -xf "$build\src.tar" -C $source
Confirm-CommandSucceeded 'Extract source'
tar.exe -xf $NodeArchive -C $build
Confirm-CommandSucceeded 'Extract Node'
$runtime = Join-Path $build 'node-v22.23.2-win-x64'
$node = Join-Path $runtime 'node.exe'
$version = (Get-Content -Raw -Encoding UTF8 -LiteralPath "$source\package.json" | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a release version' }
Push-Location -LiteralPath $source
try {
    & $node "$runtime\node_modules\npm\bin\npm-cli.js" ci --omit=dev --ignore-scripts --no-audit --no-fund --prefer-offline
    Confirm-CommandSucceeded 'Production dependencies'
    & $node scripts/check-splatnet-compat.mjs
    Confirm-CommandSucceeded 'Compatibility check'
    & $node scripts/generate-notices.mjs --check --bundle
    Confirm-CommandSucceeded 'Dependency notices'
    & $node scripts/stage-windows.mjs
    Confirm-CommandSucceeded 'Windows files'
} finally { Pop-Location }

Push-Location -LiteralPath $build
try {
    $cs = [IO.File]::ReadAllText("$source\release\windows\Launcher.cs").Replace('APP_VERSION',$version)
    [IO.File]::WriteAllText("$build\Launcher.cs",$cs,[Text.Encoding]::UTF8)
    Copy-Item -LiteralPath "$source\release\windows\Setup.nsi" -Destination $build
    & "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /target:winexe /platform:x64 /optimize+ /codepage:65001 /win32icon:salmon.ico /out:payload\SalmonReview.exe /reference:System.dll /reference:System.Windows.Forms.dll /reference:System.Drawing.dll Launcher.cs
    Confirm-CommandSucceeded 'Tray launcher'
    if ($NsisImage) {
        docker run --rm --network none -e LC_ALL=C.UTF-8 --mount "type=bind,source=$build,target=/build" --workdir /build $NsisImage makensis -V3 "-DVersion=$version" Setup.nsi
    } else {
        & $MakensisPath /V3 "/DVersion=$version" Setup.nsi
    }
    Confirm-CommandSucceeded 'NSIS installer'
    $installer = Get-Item -LiteralPath "SalmonReview-v$version-windows-x64-setup.exe"
    $digest = (Get-FileHash -LiteralPath $installer.FullName -Algorithm SHA256).Hash.ToLowerInvariant()
    $manifest = [ordered]@{
        format=1; platform='windows-x64'; repository='Awewlife/Salmon-review'; dataFormat=1
        version=$version; asset=$installer.Name; bytes=$installer.Length; sha256=$digest
    }
    $unsigned = Join-Path $build 'unsigned-update-windows-x64.json'
    [IO.File]::WriteAllText($unsigned,($manifest | ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
    [pscustomobject]@{ Path=$installer.FullName; Bytes=$installer.Length; SHA256=$digest; Tree=$tree; UnsignedManifest=$unsigned }
} finally { Pop-Location }
