# Brodyaga Analytics (private OAuth service)

Google OAuth web client: `Brodyaga Web`. Redirect URI: `https://brodyaga-analytics.aicheif.workers.dev/oauth/callback`. Enable YouTube Data API v3 and YouTube Analytics API. Configure external test users and the read-only scopes `youtube.readonly` and `yt-analytics.readonly`.

## Deploy from PowerShell

Run from the repository root. Create a dedicated D1 database (once):

```powershell
npx wrangler d1 create brodyaga-analytics
Copy-Item Tools/analytics-worker/wrangler.example.toml Tools/analytics-worker/wrangler.toml
```

Replace `REPLACE_WITH_DATABASE_ID` in the local, ignored `wrangler.toml` with the returned ID. Then:

```powershell
$cfg = 'Tools/analytics-worker/wrangler.toml'
npx wrangler d1 execute brodyaga-analytics --remote --file Tools/analytics-worker/schema.sql --config $cfg
npx wrangler deploy --config $cfg
npx wrangler secret put GOOGLE_CLIENT_ID --config $cfg
npx wrangler secret put GOOGLE_CLIENT_SECRET --config $cfg
npx wrangler secret put ADMIN_KEY --config $cfg
npx wrangler secret put TOKEN_ENCRYPTION_KEY --config $cfg
```

Enter each value in Wrangler's prompt, not in command arguments. Use independently generated random values of at least 32 bytes for the last two secrets, store them in a password manager. Losing the encryption key requires reconnecting authors. Never commit secrets, refresh tokens, invitations or private reports. Use the Worker only for explicitly consenting channels; do not expose its admin endpoints on the public website.

## Invite an author

```powershell
$base = 'https://brodyaga-analytics.aicheif.workers.dev'
$adminKey = Read-Host 'Admin key' -MaskInput
$authHeaders = @{ Authorization = "Bearer $adminKey" }
# Confirm the intended channel ID with the author first.
$channel = 'UClRIVrM8SwxakMMWQ_rEvdA' # MSK239 in Data/remixes/authors.json
$invite = Invoke-RestMethod "$base/admin/invite" -Method Post -Headers $authHeaders -ContentType 'application/json' -Body (@{channel=$channel} | ConvertTo-Json)
$invite.url
```

Send the private link only to that author. It expires in 24 hours and is consumed upon clicking Continue; a failed connection requires a fresh invitation. The selected Google account must own the expected YouTube channel. The site does not store passwords or receive money-related permissions. External testing refresh tokens expire after seven days; production consent and verification need separate configuration.

## Check and read reports privately

```powershell
Invoke-RestMethod "$base/admin/connections" -Headers $authHeaders
$video = 'VIDEO_ID_11_CHARACTERS'
$report = Invoke-RestMethod "$base/admin/report?channel=$channel&video=$video&start=2026-11-01&end=2026-12-07" -Headers $authHeaders
$report.report
```

Without `type`, `GET /admin/report` returns the existing daily metrics and response format. Omit `video` for the whole channel. Dates are inclusive and use YouTube Analytics days in Pacific time (`America/Los_Angeles`). Keep raw reports private. Any future publishing, automatic collection or cross-channel aggregation requires an explicit data-use review and author consent.

| `type` | Analytics data | Scope |
|---|---|---|
| `traffic-sources` | Daily views by `insightTrafficSourceType`. `SHORTS` identifies traffic from the Shorts feed. | Channel or one video |
| `content-types` | Daily views by `creatorContentType`. `shorts` identifies the Shorts format. | Channel or one video |
| `retention` | `audienceWatchRatio` and `relativeRetentionPerformance` by `elapsedVideoTimeRatio`, aggregated over the requested period. | One video required |

These reports require the same admin authorization and connected channel. Their responses include `type` and the raw YouTube result in `report`. Failures from the Analytics API include its HTTP status and any reported error details. Report definitions are in the [YouTube Analytics channel reports](https://developers.google.com/youtube/analytics/channel_reports) and [dimensions](https://developers.google.com/youtube/analytics/dimensions).

### MSK239 study export

Run from the repository root in PowerShell 7:

```powershell
.\Tools\analytics-worker\Export-MSK239.ps1 -Plan
.\Tools\analytics-worker\Export-MSK239.ps1 -BaselineOnly
.\Tools\analytics-worker\Export-MSK239.ps1
```

`-Plan` lists the requests offline. `-BaselineOnly` calls the original daily endpoint for the channel and all seven Shorts, including the retry for `gV6lSqaVmTk`. Run the full export after the owner approves deployment of the new report types. The script uses the existing local DPAPI admin key if present and otherwise prompts for it.

The export writes one JSON file per request and a `status.json` index to a new directory under the user's temporary folder outside Git. The index records requested dates, dates with returned rows, and errors per request. `shortsFeedViews` lists the returned `SHORTS` traffic rows. An absent day or source row leaves a gap in coverage. Retention aggregates have no date column, so their available date range is unknown. The export also requests each video's retention for December 7 and December 8 separately to record whether each day returns data. Shorts-feed impressions, the share who chose to view, and restriction notices are collected separately in Studio.

To disconnect, the author can revoke access in Google Account settings. The administrator must also delete the stored token and any retained private reports:

```powershell
Invoke-RestMethod "$base/admin/disconnect" -Method Post -Headers $authHeaders -ContentType 'application/json' -Body (@{channel=$channel} | ConvertTo-Json)
```

## Local checks

`node Tools/analytics-worker/test.mjs` (mocked network/database, no real accounts).
