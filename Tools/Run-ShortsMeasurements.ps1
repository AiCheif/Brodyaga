[CmdletBinding()]
param([switch]$ApplyClubnika)
$ErrorActionPreference = 'Stop'
$logDir = Join-Path $PSScriptRoot '..\Exports\Measurements'
[void][IO.Directory]::CreateDirectory($logDir)
$log = Join-Path $logDir ('shorts-' + (Get-Date -Format 'yyyy-MM-dd') + '.log')
$options = @()
if ($ApplyClubnika) { $options += '--apply-clubnika' }
& node (Join-Path $PSScriptRoot 'Update-Shorts.mjs') @options *>> $log
if ($LASTEXITCODE -ne 0) { throw 'Shorts measurement failed; inspect log.' }
& node (Join-Path $PSScriptRoot 'Export-DailyNews.mjs') *>> $log
if ($LASTEXITCODE -ne 0) { throw 'Daily news export failed; inspect log.' }
