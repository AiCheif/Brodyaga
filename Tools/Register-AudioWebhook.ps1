#requires -Version 7.0
param(
    [switch]$CheckOnly,
    [switch]$ReplaceExisting
)

$ErrorActionPreference = 'Stop'
$webhookUrl = 'https://clubnika-audio.aicheif.workers.dev/webhook'
$config = Join-Path $PSScriptRoot 'audio-worker/wrangler.toml'
$token = $env:TELEGRAM_BOT_TOKEN
if (!$token) {
    $secure = Read-Host 'Telegram bot token (TELEGRAM_BOT_TOKEN)' -AsSecureString
    $token = [System.Net.NetworkCredential]::new('', $secure).Password
}
if ($token -notmatch '^\d+:[A-Za-z0-9_-]+$') { throw 'Invalid Telegram bot token format.' }

function Invoke-BotApi([string]$Method, [hashtable]$Body = @{}) {
    try {
        $result = Invoke-RestMethod -Uri "https://api.telegram.org/bot$token/$Method" -Method Post `
            -ContentType 'application/json' -Body ($Body | ConvertTo-Json -Compress) -TimeoutSec 30 `
            -SkipHttpErrorCheck -StatusCodeVariable httpStatus
    } catch { throw "Telegram API connection failed: $Method ($($_.Exception.GetType().Name)). Check network access to api.telegram.org." }
    if (!$result.ok) {
        if ($httpStatus -in 401,404) { throw "Telegram rejected the bot token (HTTP $httpStatus). Check the token from BotFather." }
        throw "Telegram rejected $Method (HTTP $httpStatus, API code $($result.error_code))."
    }
    return $result.result
}

function Show-WebhookStatus($Info) {
    [pscustomobject]@{
        Bot = "@$($bot.username)"
        Webhook = $Info.url
        PendingUpdates = $Info.pending_update_count
        LastError = $Info.last_error_message
    } | Format-List
}

$bot = Invoke-BotApi 'getMe'
$info = Invoke-BotApi 'getWebhookInfo'
if ($CheckOnly) { Show-WebhookStatus $info; return }
if ($info.url -and $info.url -ne $webhookUrl -and !$ReplaceExisting) {
    throw "@$($bot.username) already uses a different webhook. Review -CheckOnly before using -ReplaceExisting. Nothing changed."
}
Write-Host "Registering webhook for @$($bot.username)"

# The new route returns 405 for GET; the previous Worker returned 404.
$probe = Invoke-WebRequest -Uri $webhookUrl -Method Get -SkipHttpErrorCheck -TimeoutSec 20
if ($probe.StatusCode -ne 405) { throw 'Webhook route is not deployed. Run Deploy-AudioWorker.ps1 first.' }

# Set the same random secret on both sides without saving it to disk or printing it.
$webhookSecret = [Convert]::ToHexString([System.Security.Cryptography.RandomNumberGenerator]::GetBytes(32)).ToLowerInvariant()
try {
    $saved = $false
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        $webhookSecret | & npx wrangler secret put WEBHOOK_SECRET --config $config
        if ($LASTEXITCODE -eq 0) { $saved = $true; break }
        if ($attempt -lt 3) {
            Write-Warning "Cloudflare secret update failed (attempt $attempt/3). Retrying in 5 seconds."
            Start-Sleep -Seconds 5
        }
    }
    if (!$saved) { throw 'Cloudflare secret update failed after 3 attempts. Webhook was not registered.' }

    # An empty authenticated update must be harmless and return OK.
    $probe = Invoke-WebRequest -Uri $webhookUrl -Method Post -ContentType 'application/json' -Body '{}' `
        -Headers @{ 'X-Telegram-Bot-Api-Secret-Token' = $webhookSecret } -SkipHttpErrorCheck -TimeoutSec 20
    if ($probe.StatusCode -ne 200) { throw "Webhook configuration test failed (HTTP $($probe.StatusCode)). Check TELEGRAM_BOT_TOKEN in Cloudflare." }

    $null = Invoke-BotApi 'setWebhook' @{ url = $webhookUrl; secret_token = $webhookSecret; allowed_updates = @('message'); drop_pending_updates = $false }
    $info = Invoke-BotApi 'getWebhookInfo'
    if ($info.url -ne $webhookUrl) { throw 'Telegram webhook verification failed.' }
    Show-WebhookStatus $info
    Write-Host 'Webhook registered. Send /start to the bot to test.' -ForegroundColor Green
} finally {
    $webhookSecret = $null
    $token = $null
}
