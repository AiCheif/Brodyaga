import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channel = 'UCaNHjv1EbDNg0jyWDuH5Thw';
const metrics = 'views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage,likes,comments,shares,subscribersGained,subscribersLost';
const day = d=>d.toISOString().slice(0,10);
async function main() {
  const args = process.argv.slice(2);
  const end = day(new Date(Date.now()-86400000)), start = day(new Date(Date.now()-14*86400000));
  const videos = JSON.parse(await fs.readFile(path.join(root,'Data','shorts','catalog.json'),'utf8')).videos;
  console.log(`Analytics: ${start} — ${end}; ${videos.length} videos; read-only`);
  if(args.includes('--plan')) return;
  const token = process.env.YOUTUBE_ANALYTICS_ACCESS_TOKEN;
  if(!token) throw Error('Owner OAuth access token required (yt-analytics.readonly)');
  const dir = path.join(process.env.LOCALAPPDATA || process.env.USERPROFILE,'Brodyaga','YouTubeAnalytics');
  const file = path.join(dir,'daily.json');
  let existing = [];
  try { existing = JSON.parse(await fs.readFile(file,'utf8')).rows; } catch(e) { if(e.code !== 'ENOENT') throw e; }
  const merged = new Map(existing.map(r=>[`${r.video}:${r.day}`,r]));
  for(const video of videos) {
    const query = new URLSearchParams({ids:`channel==${channel}`,startDate:start,endDate:end,dimensions:'day',filters:`video==${video.id}`,metrics,sort:'day'});
    const response = await fetch(`https://youtubeanalytics.googleapis.com/v2/reports?${query}`,{headers:{Authorization:`Bearer ${token}`}});
    if(!response.ok) throw Error(`Analytics API HTTP ${response.status}; no daily data written`);
    const data = await response.json();
    for(const row of data.rows ?? []) {
      const record = Object.fromEntries(data.columnHeaders.map((h,i)=>[h.name,row[i]]));
      merged.set(`${video.id}:${record.day}`,{video:video.id,...record});
    }
  }
  await fs.mkdir(dir,{recursive:true});
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp,JSON.stringify({updatedAt:new Date().toISOString(),rows:[...merged.values()]},null,2));
  await fs.rename(tmp,file);
  console.log(`Private daily data saved: ${merged.size} rows`);
}
main().catch(e=>{console.error(e.message);process.exitCode=1;});
