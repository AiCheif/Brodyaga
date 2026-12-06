#requires -Version 7.0
param(
    [Parameter(Mandatory)][ValidatePattern('^[A-Za-z0-9_-]{11}$')][string]$VideoId,
    [string]$Root = 'D:\ClubnikaData\Performances',
    [string]$PerformancesPath = (Join-Path $PSScriptRoot '..\..\Clubnika\data\performances.json'),
    [switch]$Preview
)

$ErrorActionPreference = 'Stop'
$streams = Get-Content -LiteralPath $PerformancesPath -Raw -Encoding UTF8 | ConvertFrom-Json
$matches = @($streams | Where-Object videoId -eq $VideoId)
if ($matches.Count -ne 1) { throw 'Expected exactly one stream in performances.json.' }
$date = ([datetime]$matches[0].date).ToString('yyyyMMdd')
$existing = @(Get-ChildItem -LiteralPath $Root -File -ErrorAction SilentlyContinue | Where-Object {
    $_.BaseName.EndsWith("_$VideoId") -and $_.Extension -in '.webm','.m4a','.opus','.mp3'
})
if ($existing.Count -gt 1) { throw 'Multiple source audio files; review them before downloading.' }
if ($existing.Count -eq 1) { Write-Host "Already downloaded: $($existing[0].Name)"; return }
$target = Join-Path $Root "${date}_${VideoId}.%(ext)s"
$url = "https://www.youtube.com/watch?v=$VideoId"
if ($Preview) { Write-Host "Download: $url -> $target"; return }
$local = Join-Path $PSScriptRoot 'yt-dlp.exe'
$ytDlp = if (Test-Path -LiteralPath $local) { $local } else { (Get-Command yt-dlp -ErrorAction Stop).Source }
New-Item -ItemType Directory -Path $Root -Force | Out-Null
& $ytDlp --no-playlist --no-overwrites -f 'bestaudio[ext=m4a]/bestaudio' -o $target -- $url
if ($LASTEXITCODE -ne 0) { throw 'Audio download failed.' }
