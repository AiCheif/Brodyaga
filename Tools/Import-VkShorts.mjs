import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {buildStudies} from './ShortsStudies.mjs';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const club=process.env.CLUBNIKA_REPO || path.join(root,'..','Clubnika');
const read=p=>JSON.parse(fs.readFileSync(p,'utf8'));
const output=path.join(root,'Data','vk-shorts');
const metadata=read(path.join(club,'data','vk-clips.json'));
const links=read(path.join(club,'data','vk-clip-links.json'));
const inventory=read(path.join(club,'data','vk-video-catalog.json'));
const file=process.argv[2] || path.join('D:/Downloads',inventory.source.clips);
const raw=read(file);
const owner=-211665841;
if(raw.kind!=='clips'||raw.ownerId!==owner||!Array.isArray(raw.items)||!raw.items.length||!Number.isFinite(Date.parse(raw.collectedAt)))throw Error('Invalid VK inventory');
const updatedAt=new Date(raw.collectedAt).toISOString();
const byId=new Map(metadata.items.map(v=>[v.id,v]));
const matching=new Map(links.links.filter(v=>v.evidence==='unique-exact-title').map(v=>[v.vkId,v.youtubeId]));
const seen=new Set();
const videos=raw.items.map((row,order)=>{
  if(!/^-211665841_\d+$/.test(row.id)||seen.has(row.id))throw Error(`Invalid/duplicate ID: ${row.id}`);
  seen.add(row.id);
  const m=String(row.displayViews??'').replace(/\s/g,'').match(/^(\d+(?:[.,]\d+)?)([KM])?$/i);
  const views=m?Math.round(Number(m[1].replace(',','.'))*({K:1000,M:1000000}[m[2]?.toUpperCase()]||1)):null;
  const meta=byId.get(row.id);
  const reactions={};
  for(const key of ['likes','comments','shares']){
    const time=meta?.[`${key}CollectedAt`];
    if(meta?.viewsCollectedAt===updatedAt&&Number.isFinite(meta[key])&&Date.parse(time)>=Date.parse(updatedAt)){reactions[key]=meta[key];reactions[`${key}CollectedAt`]=time;}
  }
  return {id:row.id,title:meta?.title??`Клип ${row.id}`,type:meta?.type??null,song:meta?.song??null,publishedAt:meta?.publishedAt??null,youtubeId:matching.get(row.id)??null,views,displayViews:row.displayViews??null,approximate:Boolean(m?.[2]),...reactions,order,measuredAt:updatedAt};
});
const previousFile=path.join(output,'catalog.json');
if(fs.existsSync(previousFile)){
  const previous=read(previousFile);
  if(previous.updatedAt>updatedAt)throw Error('Inventory older than current catalog');
  if(previous.videos.length>videos.length&& !process.argv.includes('--allow-partial'))throw Error('Smaller inventory; verify completeness before importing with --allow-partial');
}
const historyDir=path.join(output,'history');
fs.mkdirSync(historyDir,{recursive:true});
const snapshot={measuredAt:updatedAt,videos:videos.map(({id,views,displayViews,approximate,likes,comments,shares,likesCollectedAt,commentsCollectedAt,sharesCollectedAt})=>({id,views,displayViews,approximate,likes,comments,shares,likesCollectedAt,commentsCollectedAt,sharesCollectedAt}))};
const snapshotFile=path.join(historyDir,updatedAt.replace(/[:.]/g,'-')+'.json');
const write=(p,v)=>fs.writeFileSync(p,JSON.stringify(v,null,2)+'\n');
if(!fs.existsSync(snapshotFile))write(snapshotFile,snapshot);
const history=fs.readdirSync(historyDir).filter(n=>n.endsWith('.json')).map(n=>read(path.join(historyDir,n)));
const catalog={updatedAt,source:path.basename(file),videos};
write(previousFile,catalog);
write(path.join(output,'studies.json'),buildStudies(catalog,history));
console.log(`VK: ${videos.length} clips, ${history.length} snapshots, ${videos.filter(v=>v.youtubeId).length} linked`);
