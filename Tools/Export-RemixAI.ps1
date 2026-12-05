[CmdletBinding(DefaultParameterSetName = 'Song')]
param(
    [Parameter(ParameterSetName = 'Song')][Alias('Project')][string] $Song = 'default',
    [Parameter(Mandatory, ParameterSetName = 'All')][switch] $All,
    [string] $OutputDirectory = (Join-Path $PSScriptRoot '..\Exports\AI'),
    [string] $Classifications
)

$ErrorActionPreference = 'Stop'
$node = (Get-Command node -ErrorAction Stop).Source
$repo = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$destination = [IO.Path]::GetFullPath($OutputDirectory)
$selection = if ($All) { 'all' } else { $Song }
if ($selection -notmatch '^[a-zA-Z0-9_-]+$') { throw 'Invalid project ID.' }
if ($Classifications) { $Classifications = (Resolve-Path -LiteralPath $Classifications -ErrorAction Stop).Path }
[void][IO.Directory]::CreateDirectory($destination)

$tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath())
$stageName = 'brodyaga-ai-' + [guid]::NewGuid().ToString('N')
$stage = [IO.Path]::GetFullPath((Join-Path $tempRoot $stageName))
[void][IO.Directory]::CreateDirectory($stage)
$stamp = [DateTime]::UtcNow.ToString('yyyyMMdd-HHmmssfff')
$zip = Join-Path $destination "brodyaga-ai-$selection-$stamp.zip"
try {
    $argsForNode = @((Join-Path $PSScriptRoot 'Export-RemixAI.mjs'), $selection, $stage)
    if ($Classifications) { $argsForNode += $Classifications }
    & $node @argsForNode
    if ($LASTEXITCODE -ne 0) { throw 'AI export failed; no archive created.' }
    $files = @(Get-ChildItem -LiteralPath $stage -File | Select-Object -ExpandProperty FullName)
    if ($files.Count -ne 11) { throw "Expected 11 export files, got $($files.Count)." }
    Compress-Archive -LiteralPath $files -DestinationPath $zip -CompressionLevel Optimal
    Write-Host "Archive: $zip"
    Get-Item -LiteralPath $zip
} finally {
    # Remove only the uniquely named staging directory we created in the system temp root.
    if (Test-Path -LiteralPath $stage -PathType Container) {
        $resolved = (Resolve-Path -LiteralPath $stage).Path
        if ([IO.Path]::GetFullPath($resolved) -eq $stage -and [IO.Path]::GetFileName($stage) -eq $stageName -and [IO.Path]::GetFullPath([IO.Path]::GetDirectoryName($stage)).TrimEnd('\','/') -eq $tempRoot.TrimEnd('\','/')) {
            Remove-Item -LiteralPath $stage -Recurse -Force
        }
    }
}
