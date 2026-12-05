import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { buildStudies } from './ShortsStudies.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const channel = 'UCaNHjv1EbDNg0jyWDuH5Thw';
const validId = id => typeof id === 'string' && /^[\w-]{11}$/.test(id);
export function parseCatalog(source) {
  const rows = source.split(/\r?\n/).flatMap(line => {
    const row = line.trim().replace(/,$/, '');
    return row.startsWith('{"id":') ? [JSON.parse(row)] : [];
  });
  const chronology = JSON.parse(source.match(/shortsCatalog\.chronology\s*=\s*(\[[\s\S]*?\])\s*;/)?.[1] ?? '[]');
  if (!rows.length || !chronology.length || rows.some(r => !validId(r.id))) throw Error('Invalid Clubnika catalog');
  return { rows, ids: [...new Set([...chronology, ...rows.map(r => r.id)])].filter(validId) };
}
export function updateCatalog(source, byId, date) {
  return source.replace(/^(\s*)(\{"id":.*\})(,?)$/gm, (line, indent, json, comma) => {
    const row = JSON.parse(json), update = byId.get(row.id);
    if (!update) return line;
    for (const key of ['views','likes','comment_count']) if (update[key] != null) row[key] = update[key];
    return indent + JSON.stringify(row) + comma;
  }).replace(/(\bupdated:\s*)"[^"\n]*"/, `$1${JSON.stringify(date)}`);
}
export function buildSummary(source, rows, byId, now) {
  const old = new Map(JSON.parse(source).map(r => [r.id, r]));
  return rows.filter(r => Number.isFinite(byId.get(r.id)?.views ?? r.views)).sort((a,b) => (byId.get(b.id)?.views ?? b.views) - (byId.get(a.id)?.views ?? a.views)).slice(0, old.size || 15).map((r,i) => {
    const update = byId.get(r.id), row = { ...old.get(r.id), id:r.id, title:old.get(r.id)?.title ?? r.title, rank:i+1, url:`https://www.youtube.com/shorts/${r.id}`, thumbnail:r.thumbnail };
    if (update) {
      for (const key of ['views','likes','comment_count']) if (update[key] != null) row[key] = update[key];
      row.collected_at = now;
    } else row.views ??= r.views;
    return row;
  });
}
async function atomic(file, data) {
  await fs.mkdir(path.dirname(file), {recursive:true});
  const tmp = `${file}.${process.pid}.tmp`;
  await fs.writeFile(tmp, data); await fs.rename(tmp,file);
}
const readJson = async (file, fallback) => { try { return JSON.parse(await fs.readFile(file,'utf8')); } catch(e) { if(e.code === 'ENOENT') return fallback; throw e; } };
export function discoveryIds(data) {
  if(data.channel_id !== channel || !Array.isArray(data.entries) || !data.entries.length) throw Error('Invalid Shorts channel feed');
  return [...new Set(data.entries.map(v=>v?.id).filter(validId))];
}
async function discover() {
  const exe = process.env.SHORTS_YTDLP || path.join(root,'Tools','yt-dlp.exe');
  const {stdout} = await promisify(execFile)(exe,['--ignore-config','--flat-playlist','--playlist-end','50','--dump-single-json','--skip-download','--no-warnings','https://www.youtube.com/@nikamoiseeva/shorts'],{timeout:120000,maxBuffer:16*1024*1024,windowsHide:true});
  return discoveryIds(JSON.parse(stdout));
}
async function main() {
  const args = process.argv.slice(2), plan = args.includes('--plan'), apply = args.includes('--apply-clubnika');
  const club = process.env.CLUBNIKA_REPO || path.join(root,'..','Clubnika');
  const catalogFile = path.join(club,'data','shorts-data.js'), summaryFile = path.join(club,'data','shorts-summary.json');
  const source = await fs.readFile(catalogFile,'utf8'), summary = await fs.readFile(summaryFile,'utf8');
  const { rows, ids: known } = parseCatalog(source);
  const dir = path.join(root,'Data','shorts');
  const previous = await readJson(path.join(dir,'catalog.json'),{videos:[]});
  const ids = [...new Set([...known,...previous.videos.map(v=>v.id)])].filter(validId);
  console.log(`${ids.length} known Shorts; ${Math.ceil(ids.length/50)} Data API batches; discovery: ${args.includes('--no-discovery')?'off':'latest 50'}`);
  if (plan) return;
  if (!process.env.YOUTUBE_API_KEY) throw Error('Set YOUTUBE_API_KEY');
  let discovery = {status:'skipped',newIds:[]};
  if(!args.includes('--no-discovery')) {
    try { const found = await discover(); discovery={status:'ok',newIds:found.filter(id=>!ids.includes(id))}; ids.push(...discovery.newIds); }
    catch(e) { discovery={status:'failed',newIds:[]}; console.warn('Shorts discovery failed; measuring known catalog only.'); }
  }
  const now = new Date().toISOString(), byId = new Map();
  for(let i=0;i<ids.length;i+=50) {
    const params = new URLSearchParams({part:'snippet,statistics,contentDetails',id:ids.slice(i,i+50).join(','),key:process.env.YOUTUBE_API_KEY});
    const response = await fetch(`https://www.googleapis.com/youtube/v3/videos?${params}`);
    if (!response.ok) throw Error(`YouTube Data API HTTP ${response.status}`);
    const data = await response.json();
    for(const v of data.items ?? []) {
      if(v.snippet.channelId !== channel || !ids.includes(v.id)) continue;
      const count = key => v.statistics[key] == null ? null : Number(v.statistics[key]);
      byId.set(v.id,{id:v.id,title:v.snippet.title,publishedAt:v.snippet.publishedAt,duration:v.contentDetails.duration,views:count('viewCount'),likes:count('likeCount'),comment_count:count('commentCount')});
    }
  }
  if(!byId.size) throw Error('No measurements returned');
  const catalog = new Map(previous.videos.map(r=>[r.id,r]));
  const metadata = new Map(rows.map(r=>[r.id,r]));
  for(const [id,v] of byId) catalog.set(id,{...catalog.get(id),type:metadata.get(id)?.type ?? catalog.get(id)?.type ?? null,song:metadata.get(id)?.song ?? catalog.get(id)?.song ?? null,...v,measuredAt:now});
  const snapshot = {measuredAt:now,requested:ids.length,received:byId.size,missing:ids.filter(id=>!byId.has(id)),videos:[...byId.values()].map(({id,views,likes,comment_count})=>({id,views,likes,comment_count}))};
  await atomic(path.join(dir,'history',`${now.replace(/[:.]/g,'-')}.json`),JSON.stringify(snapshot));
  const state={updatedAt:now,discovery,videos:[...catalog.values()]};
  await atomic(path.join(dir,'catalog.json'),JSON.stringify(state,null,2));
  const history = await Promise.all((await fs.readdir(path.join(dir,'history'))).filter(f=>f.endsWith('.json')).map(f=>readJson(path.join(dir,'history',f))));
  await atomic(path.join(dir,'studies.json'),JSON.stringify(buildStudies(state,history),null,2));
  const date = new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'Europe/Moscow'}).format(new Date(now));
  const updated = updateCatalog(source,byId,date), updatedSummary = JSON.stringify(buildSummary(summary,rows,byId,now),null,2);
  const output = path.join(root,'Exports','Clubnika');
  await atomic(path.join(output,'shorts-data.js'),updated);
  await atomic(path.join(output,'shorts-summary.json'),updatedSummary);
  if(apply) {
    if(await fs.readFile(catalogFile,'utf8') !== source || await fs.readFile(summaryFile,'utf8') !== summary) throw Error('Clubnika changed during collection; retry');
    await atomic(catalogFile,updated); await atomic(summaryFile,updatedSummary);
  }
  console.log(`Measured ${byId.size}/${ids.length}; export: ${output}`);
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main().catch(e=>{console.error(e.message);process.exitCode=1;});
