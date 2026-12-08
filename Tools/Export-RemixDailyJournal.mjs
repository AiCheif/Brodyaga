import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import Events from '../js/remix-events.js';

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const hour=3600000, indexFile='Data/remixes/journal-daily.json';
const moscowDay=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'});
const moscowTime=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit'});

export function dailySnapshot(project,ranking,history,now){
  const date=moscowDay.format(now),noon=Date.parse(`${date}T12:00:00+03:00`);
  const end=Date.parse(ranking.updatedAt);
  if(!(end>=noon&&end<=now)||ranking.collectionMode==='add-only')return null;
  const snapshots=history.snapshots||[];
  if(!snapshots.some(snapshot=>Date.parse(snapshot.updatedAt)===end))return null;
  const {events,contributions,start,total,previousTotal,totalChange,newCount}=Events.collect(ranking.videos||[],ranking.authors||[],snapshots,ranking.updatedAt,'24h');
  if(totalChange===null||end-start<21*hour)return null;

  const id=`daily-${project.id}-${date}`;
  const videos=new Map();
  const byId=new Map((ranking.videos||[]).map(video=>[video.id,video]));
  for(const videoId of new Set([...contributions.map(row=>row.id),...events.map(event=>event.video?.id).filter(Boolean)])){
    const video=byId.get(videoId);
    if(video)videos.set(videoId,{title:video.title||'',author:video.channelTitle||''});
  }
  return {
    entry:{id,projectId:project.id,date,time:moscowTime.format(end),start:new Date(start).toISOString(),end:new Date(end).toISOString(),
      total,previousTotal,totalChange,newCount,videoCount:contributions.length,eventCount:events.length},
    details:{schemaVersion:1,id,videos:Object.fromEntries(videos),contributions,events:events.map(({label,detail,video,time})=>({label,detail,id:video?.id||null,time}))}
  };
}

const read=async file=>JSON.parse((await fs.readFile(file,'utf8')).replace(/^\uFEFF/,''));
async function writeJson(file,data){
  const temp=`${file}.${process.pid}.tmp`;
  try{
    await fs.writeFile(temp,JSON.stringify(data,null,2)+'\n');
    await fs.rename(temp,file);
  }finally{await fs.rm(temp,{force:true});}
}

export async function exportDailyJournal(directory=root,now=Date.now(),song='all'){
  const date=moscowDay.format(now);
  if(now<Date.parse(`${date}T12:00:00+03:00`))return 0;
  const filename=path.join(directory,indexFile);
  const index=await read(filename).catch(error=>{
    if(error.code==='ENOENT')return {schemaVersion:1,entries:[]};
    throw error;
  });
  if(index.schemaVersion!==1||!Array.isArray(index.entries))throw Error('Invalid daily journal index');
  const {projects}=await read(path.join(directory,'Data/remixes/projects.json'));
  let added=0;
  for(const project of projects){
    if(project.hidden||project.hiddenInInterface||!/^[-a-z0-9]+$/.test(project.id)||(song!=='all'&&song!==project.id))continue;
    if(index.entries.some(entry=>entry.id===`daily-${project.id}-${date}`))continue;
    const readProject=relative=>read(path.join(directory,relative)).catch(error=>{
      if(error.code==='ENOENT')return null;
      throw error;
    });
    const ranking=await readProject(project.ranking);
    if(!ranking||!Number.isFinite(Date.parse(ranking.updatedAt)))continue;
    const history=await readProject(project.history);
    if(!history)continue;
    const snapshot=dailySnapshot(project,ranking,history,now);
    if(!snapshot)continue;

    const folder=path.join(directory,'Data/remixes/journal-daily',project.id);
    await fs.mkdir(folder,{recursive:true});
    await writeJson(path.join(folder,`${date}.json`),snapshot.details);
    index.entries.push(snapshot.entry);
    added++;
  }
  if(added){
    index.entries.sort((a,b)=>b.end.localeCompare(a.end)||a.projectId.localeCompare(b.projectId));
    await writeJson(filename,index);
  }
  return added;
}

if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  exportDailyJournal(root,Date.now(),process.argv[2]||'all').then(added=>{
    if(added)console.log(`Daily remix journal: ${added} snapshots saved.`);
  }).catch(error=>{console.error(error.message);process.exitCode=1;});
}
