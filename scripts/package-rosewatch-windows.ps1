param([string] $OutputDirectory = 'artifacts')

$ErrorActionPreference = 'Stop'
$repo = Split-Path $PSScriptRoot -Parent
$version = (Get-Content -Raw -LiteralPath (Join-Path $repo 'package.json') | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') { throw 'Expected a three-part Rosewatch version.' }

$output = $ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($OutputDirectory)
New-Item -ItemType Directory -Path $output -Force | Out-Null
$exe = Join-Path $repo 'src-tauri/target/release/KuroCat.exe'
$info = [Diagnostics.FileVersionInfo]::GetVersionInfo($exe)
if ($info.ProductVersion -ne $version) { throw "Built executable reports $($info.ProductVersion), expected $version." }

$reader = [IO.BinaryReader]::new([IO.File]::OpenRead($exe))
try {
    if ($reader.ReadUInt16() -ne 0x5A4D) { throw 'Expected a Windows executable.' }
    $reader.BaseStream.Position = 0x3C
    $reader.BaseStream.Position = $reader.ReadUInt32()
    if ($reader.ReadUInt32() -ne 0x4550 -or $reader.ReadUInt16() -ne 0x8664) { throw 'Expected a Windows x64 executable.' }
} finally {
    $reader.Dispose()
}

Copy-Item -LiteralPath $exe -Destination (Join-Path $output "KuroCat-Rosewatch-v$version-windows-x64.exe") -Force
$zip = Join-Path $output "KuroCat-Rosewatch-win-x64-v$version.zip"
$files = @($exe, (Join-Path $repo 'README.md'), (Join-Path $repo 'LICENSE'), (Join-Path $repo 'src/assets/dafeiyu/LICENSE-MIT.txt'))
Compress-Archive -LiteralPath $files -DestinationPath $zip -CompressionLevel Optimal -Force
Get-ChildItem -LiteralPath $output -File | Get-FileHash -Algorithm SHA256
