#requires -Version 7.0
param(
    [string]$Root = 'D:\ClubnikaData\Performances',
    [string]$PerformancesPath = (Join-Path $PSScriptRoot '..\..\Clubnika\data\performances.json'),
    [switch]$SkipExport,
    [switch]$NoClipboard,
    [string]$OutputPath
)

$ErrorActionPreference = 'Stop'
if (!$SkipExport) {
    & (Join-Path $PSScriptRoot 'Split-Audio.ps1') -Root $Root -PerformancesPath $PerformancesPath -ExportCatalog
}

$folder = Join-Path $Root 'Songs'
$catalogPath = Join-Path $folder 'telegram-audio-linked.json'
$catalog = Get-Content -LiteralPath $catalogPath -Raw -Encoding UTF8 | ConvertFrom-Json -AsHashtable
if ($catalog.pending) { throw 'Unresolved pending upload. Check the Telegram catalog first.' }
$tracks = @($catalog.tracks | Where-Object { $_ })
if (!$tracks.Count) { throw 'Catalog is empty.' }
$ids = @{}
foreach ($track in $tracks) {
    if ([string]$track.message_id -notmatch '^\d+$' -or !$track.file_id) { throw "Invalid Telegram metadata: $($track.path)" }
    if ($ids.ContainsKey([string]$track.message_id)) { throw "Duplicate message ID: $($track.message_id)" }
    $ids[[string]$track.message_id] = $true
    if (!$track.videoId) { Write-Warning "No video match: $($track.path)" }
}
# Only include fields required by the Worker; never include bot credentials.
$channelId = [string]$catalog.chat_id
if ($channelId -notmatch '^-100\d+$') { throw 'Telegram catalog has no valid channel ID.' }
$data = @{channel_id = $channelId; tracks = @($tracks | ForEach-Object {
    $t = $_
    $entry = [ordered]@{}
    foreach ($field in @('message_id','file_id','title','artist','date','duration','bytes','videoId','startSeconds','endSeconds','youtubeUrl')) {
        $entry[$field] = $t[$field]
    }
    $entry
})} | ConvertTo-Json -Depth 10 -Compress

$code = "const data = $data;`n" + @'
const tracks = data.tracks;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/webhook") return handleWebhook(request, env);

    if (url.pathname === "/send-to-chat") {
      if (request.method === "OPTIONS") return new Response(null, {status: 204, headers: chatCorsHeaders()});
      if (request.method === "POST") return handleSendToChat(request, env);
      return chatResponse({ok: false, error: "Method not allowed"}, 405);
    }

    if (url.pathname === "/" || url.pathname === "/catalog.json") {
      return Response.json({
        version: 1,
        tracks: tracks.map(t => ({
          id: String(t.message_id),
          title: t.title,
          artist: t.artist,
          date: t.date,
          duration: t.duration,
          bytes: t.bytes,
          url: "/audio/" + t.message_id,
          videoId: t.videoId,
          startSeconds: t.startSeconds,
          endSeconds: t.endSeconds,
          youtubeUrl: t.youtubeUrl
        }))
      }, {headers: {"Access-Control-Allow-Origin": "*"}});
    }

    if (!["GET", "HEAD"].includes(request.method)) {
      return new Response("Method not allowed", {status: 405});
    }

    const match = url.pathname.match(/^\/audio\/(\d+)$/);
    const track = match && tracks.find(t => String(t.message_id) === match[1]);

    if (!track) {
      return new Response("Not found", {status: 404});
    }

    const token = env.TELEGRAM_BOT_TOKEN;

    try {
      const result = await fetch(
        `https://api.telegram.org/bot${token}/getFile`,
        {
          method: "POST",
          headers: {"Content-Type": "application/json"},
          body: JSON.stringify({file_id: track.file_id})
        }
      );

      const file = await result.json();
      if (!file.ok) {
        return new Response("Audio unavailable", {status: 502});
      }

      const headers = new Headers();
      const range = request.headers.get("Range");
      if (range) headers.set("Range", range);

      const audio = await fetch(
        `https://api.telegram.org/file/bot${token}/${file.result.file_path}`,
        {headers, method: request.method, redirect: "manual"}
      );

      if (![200, 206, 416].includes(audio.status)) {
        return new Response("Audio unavailable", {status: 502});
      }

      const responseHeaders = new Headers();
      responseHeaders.set("Content-Type", "audio/mpeg");
      responseHeaders.set("Access-Control-Allow-Origin", "*");
      for (const name of ["Content-Length", "Content-Range", "Accept-Ranges"]) {
        const value = audio.headers.get(name);
        if (value) responseHeaders.set(name, value);
      }

      return new Response(request.method === "HEAD" ? null : audio.body, {
        status: audio.status,
        headers: responseHeaders
      });
    } catch {
      return new Response("Audio unavailable", {status: 502});
    }
  }
};

const trackIds = new Set(tracks.map(t => String(t.message_id)));

function chatCorsHeaders() {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Cache-Control": "no-store"
  };
}

function chatResponse(body, status = 200) {
  return Response.json(body, {status, headers: chatCorsHeaders()});
}

async function verifyInitData(initData, token) {
  if (typeof initData !== "string" || initData.length > 16384) return null;
  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[a-f0-9]{64}$/i.test(hash)) return null;
  const keys = [...params.keys()];
  if (new Set(keys).size !== keys.length) return null;
  params.delete("hash");
  const authDate = Number(params.get("auth_date"));
  const age = Date.now() / 1000 - authDate;
  if (!Number.isSafeInteger(authDate) || age < -60 || age > 86400) return null;
  const check = [...params.entries()].sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
    .map(([k, v]) => `${k}=${v}`).join("\n");
  const enc = new TextEncoder();
  const algorithm = {name: "HMAC", hash: "SHA-256"};
  const key = await crypto.subtle.importKey("raw", enc.encode("WebAppData"), algorithm, false, ["sign"]);
  const secret = await crypto.subtle.sign("HMAC", key, enc.encode(token));
  const hmac = await crypto.subtle.importKey("raw", secret, algorithm, false, ["verify"]);
  const signature = Uint8Array.from(hash.match(/../g), h => parseInt(h, 16));
  if (!await crypto.subtle.verify("HMAC", hmac, signature, enc.encode(check))) return null;
  try {
    const user = JSON.parse(params.get("user") || "null");
    return Number.isSafeInteger(user?.id) && user.id > 0 ? user : null;
  } catch { return null; }
}

async function handleSendToChat(request, env) {
  const token = env.TELEGRAM_BOT_TOKEN;
  const channelId = data.channel_id;
  if (!token || !channelId) return chatResponse({ok: false, error: "Service unavailable"}, 503);
  let body;
  try { body = await request.json(); } catch { return chatResponse({ok: false, error: "Bad JSON"}, 400); }
  if (!body || typeof body !== "object") return chatResponse({ok: false, error: "Bad JSON"}, 400);
  const user = await verifyInitData(body.initData, token);
  if (!user) return chatResponse({ok: false, error: "Unauthorized"}, 401);
  // Only public catalog tracks may be copied, never arbitrary channel messages.
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).slice(0, 10)
    .filter(n => typeof n === "number" || typeof n === "string")
    .map(String).filter(id => trackIds.has(id)))];
  if (!ids.length) return chatResponse({ok: false, error: "No track IDs"}, 400);
  let sent = 0;
  for (const id of ids) {
    try {
      const response = await fetch(`https://api.telegram.org/bot${token}/copyMessage`, {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({chat_id: user.id, from_chat_id: channelId, message_id: Number(id)})
      });
      const result = await response.json();
      if (result.ok) { sent++; continue; }
      if (result.error_code === 403) return chatResponse({ok: false, sent, code: "BOT_BLOCKED", error: "Напишите боту /start, чтобы он мог присылать треки"}, 403);
      if (result.error_code === 429) return chatResponse({ok: false, sent, code: "RATE_LIMITED", error: "Повторите попытку позже"}, 429);
    } catch { /* Do not expose Telegram credentials or upstream errors. */ }
  }
  return chatResponse({ok: sent > 0, sent, requested: ids.length}, sent ? 200 : 502);
}
'@

$code += "`n" + (Get-Content -LiteralPath (Join-Path $PSScriptRoot 'audio-webhook.mjs') -Raw -Encoding UTF8)
$output = if ($OutputPath) { $OutputPath } else { Join-Path $folder 'audio-worker.js' }
Set-Content -LiteralPath $output -Value $code -Encoding utf8
Write-Host "Worker generated: $output" -ForegroundColor Green
Write-Host "Tracks: $($tracks.Count)"
if (!$NoClipboard) {
    Set-Clipboard -Value $code
    Write-Host 'Copied to clipboard. Paste into Cloudflare Worker and click Deploy.' -ForegroundColor Green
}
