param(
    [ValidateSet('tiktok','instagram')][string]$Platform,
    [string]$Song = 'new-song',
    [switch]$Plan,
    [switch]$Force,
    [switch]$NoMedia,
    [switch]$ExportOnly,
    [switch]$Balance
)
$ErrorActionPreference = 'Stop'
if (-not $env:BRODYAGA_SOCIAL_ENV -and -not $env:APIFY_TOKEN) {
    $privateEnv = Join-Path $PSScriptRoot '../Private/social/.env'
    if (-not (Test-Path -LiteralPath $privateEnv) -and (Test-Path -LiteralPath 'D:\sound-tracker\.env')) {
        $env:BRODYAGA_SOCIAL_ENV = 'D:\sound-tracker\.env'
    }
}
$argsList = @("--track=$Song")
if ($Platform) { $argsList += "--platform=$Platform" }
if ($Plan) { $argsList += '--dry-run' }
if ($Force) { $argsList += '--force' }
if ($NoMedia) { $argsList += '--no-media' }
if ($ExportOnly) { $argsList += '--export-only' }
if ($Balance) { $argsList += '--balance-only' }
& node (Join-Path $PSScriptRoot 'social/collect.js') @argsList
exit $LASTEXITCODE
