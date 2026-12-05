[CmdletBinding()]
param([ValidateRange(30,360)][int]$IntervalMinutes=60,[switch]$ApplyClubnika,[switch]$Plan,[switch]$Replace)
$ErrorActionPreference='Stop'
$name='Brodyaga-ShortsMeasurements'
$runner=Join-Path $PSScriptRoot 'Run-ShortsMeasurements.ps1'
$shell=(Get-Command pwsh -ErrorAction Stop).Source
$repo=[IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$identity=[Security.Principal.WindowsIdentity]::GetCurrent().Name
Write-Host "Task: $name; interval: $IntervalMinutes minutes; update Clubnika: $ApplyClubnika"
if($Plan){return}
if(-not ([Environment]::GetEnvironmentVariable('YOUTUBE_API_KEY','User') -or [Environment]::GetEnvironmentVariable('YOUTUBE_API_KEY','Machine'))){throw 'Persistent YOUTUBE_API_KEY is required.'}
if((Get-ScheduledTask -TaskName $name -ErrorAction SilentlyContinue) -and !$Replace){throw 'Task already exists; use -Replace.'}
$arg="-NoProfile -NonInteractive -WindowStyle Hidden -File `"$runner`""
if($ApplyClubnika){$arg+=' -ApplyClubnika'}
$action=New-ScheduledTaskAction -Execute $shell -Argument $arg -WorkingDirectory $repo
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes $IntervalMinutes)
$principal=New-ScheduledTaskPrincipal -UserId $identity -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -StartWhenAvailable -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Minutes 25)
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings -Description 'Brodyaga: public Shorts discovery and hourly measurements.' -Force:$Replace | Out-Null
Get-ScheduledTask -TaskName $name | Select-Object TaskName,State
