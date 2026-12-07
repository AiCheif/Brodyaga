import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseCatalog } from './Update-Shorts.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dayMs = 86400000;
const format = n => new Intl.NumberFormat('ru-RU').format(n);
const sum = values => Object.values(values).reduce((a,b) => a+b,0);
const delta = n => n == null ? '' : ` (${n >= 0 ? '+' : '−'}${format(Math.abs(n))})`;
const cutoff = day => Date.parse(`${day}T12:00:00+03:00`);
const releaseDate = '2026-12-11';
const daysWord = n => n%100>=11 && n%100<=14 ? 'дней' : n%10===1 ? 'день' : n%10>=2 && n%10<=4 ? 'дня' : 'дней';
const latest = (list, time) => list.filter(s=>s.time<=time).at(-1);
const complete = s => s.requested === s.received && s.missing?.length === 0 && s.videos.length === s.requested && s.videos.every(v=>Number.isSafeInteger(v.views) && v.views>=0);
const asViews = s => Object.fromEntries(s.videos.map(v=>[v.id,v.views]));

export function displayTitles(source) {
  const {rows}=parseCatalog(source);
  const manual=JSON.parse(source.match(/shortsCatalog\.manualTitles\s*=\s*(\{[\s\S]*?\})\s*;/)?.[1] ?? '{}');
  return new Map(rows.map(v=>[v.id,(manual[v.id] || v.customTitle || '').trim() || (v.platform==='vk'?v.title:v.song || v.title)]));
}
const videoMilestoneTitle = (title,threshold) => `«${title}» — ${format(threshold)} просмотров!`;
const videoParagraph = m => `🎉 ${m.videoTitle ? `Ролик «${m.videoTitle}»` : 'Ролик Ники'} преодолел отметку в ${format(m.threshold)} просмотров!`;

export function refreshNewsTitles(post,titles) {
  if(post.category!=='shorts-milestone' || !Array.isArray(post.milestones)) return post;
  const milestones=post.milestones.map(m=>{
    const title=titles.get(m.videoId);
    return m.kind==='video' && title ? {...m,videoTitle:title,title:videoMilestoneTitle(title,m.threshold)} : m;
  });
  if(milestones.every((m,i)=>m===post.milestones[i])) return post;
  return {...post,milestones,paragraphs:milestones.map(m=>m.kind==='video'?videoParagraph(m):`🎉 Все Shorts Ники вместе набрали уже ${format(m.threshold)} просмотров!`)};
}

export function dailyNews(day, remixHistory, shortsHistory, catalog, display = new Map()) {
  const end = cutoff(day), start = end-dayMs;
  const remixes = remixHistory.map(s=>({time:Date.parse(s.updatedAt),views:s.views})).sort((a,b)=>a.time-b.time);
  const shorts = shortsHistory.filter(complete).map(s=>({time:Date.parse(s.measuredAt),views:asViews(s)})).sort((a,b)=>a.time-b.time);
  const r = latest(remixes,end), s = latest(shorts,end);
  if (!r || !s || end-r.time>3*3600000 || end-s.time>3*3600000) return null;
  const previous = list => {const p=latest(list,start);return p && start-p.time<=3*3600000?p:null;};
  const rp=previous(remixes), sp=previous(shorts);
  const count=Object.keys(r.views).length, views=sum(r.views), shortsViews=sum(s.views);
  const remix={count,views,thousand:Object.values(r.views).filter(v=>v>=1000).length,changeCount:rp?count-Object.keys(rp.views).length:null,changeViews:rp?views-sum(rp.views):null,measuredAt:new Date(r.time).toISOString()};
  const short={count:Object.keys(s.views).length,views:shortsViews,million:Object.values(s.views).filter(v=>v>=1000000).length,changeViews:sp?shortsViews-sum(sp.views):null,measuredAt:new Date(s.time).toISOString()};
  const history=shorts.filter(x=>x.time<=end), before=history.filter(x=>x.time<=start), initial=before.length?before:history.slice(0,1);
  const maxima=new Map();let totalMax=0;
  const remember = snap => {for(const [id,v] of Object.entries(snap.views)) maxima.set(id,Math.max(maxima.get(id)??0,v));totalMax=Math.max(totalMax,sum(snap.views));};
  initial.forEach(remember);
  const titles=new Map(catalog.map(v=>[v.id,v.title]));
  const milestones=[];
  for(const snap of history.filter(x=>x.time>(initial.at(-1)?.time??end))) {
    for(const [id,v] of Object.entries(snap.views)) {
      const old=maxima.get(id);
      if(old!==undefined && Math.floor(v/1000000)>Math.floor(old/1000000)) {
        const n=Math.floor(v/1000000);
        const videoTitle=display.get(id) || (titles.get(id)??id).replace(/(?:\s+#\S+)+\s*$/u,'').trim();
        const millionaireCount=Object.values(snap.views).filter(views=>views>=1000000).length;
        milestones.push({id:`short-${id}-${n}m`,kind:'video',videoId:id,videoTitle,millionaireCount,threshold:n*1000000,title:videoMilestoneTitle(videoTitle,n*1000000),url:`https://www.youtube.com/shorts/${id}`});
      }
    }
    const total=sum(snap.views), n=Math.floor(total/10000000);
    if(n>Math.floor(totalMax/10000000)) milestones.push({id:`shorts-total-${n*10}m`,kind:'total',threshold:n*10000000,title:`Shorts Ники — ${format(n*10000000)} просмотров!`,url:'https://www.youtube.com/@nikamoiseeva/shorts'});
    remember(snap);
  }
  return {id:`daily-stats-${day}`,type:'statistics',date:day,title:'Наши клубничные достижения 🍓',remix,shorts:short,milestones,paragraphs:[`«Окаянная»: ${format(count)} ремиксов${delta(remix.changeCount)}, ${format(views)} просмотров${delta(remix.changeViews)}. ${format(remix.thousand)} роликов набрали 1 000 просмотров и более.`,`Shorts Ники: ${format(short.count)} роликов, ${format(short.views)} просмотров${delta(short.changeViews)}. ${format(short.million)} роликов набрали миллион просмотров и более.`,...milestones.map(m=>m.title)]};
}

export function newsPosts(report) {
  const days = Math.round((cutoff(releaseDate)-cutoff(report.date))/dayMs);
  const n = Math.abs(days);
  const title = days>0 ? `До премьеры «Окаянной» — ${n} ${daysWord(n)}!` : days===0 ? 'Сегодня премьера «Окаянной»!' : `«Окаянная»: ${n} ${daysWord(n)} после премьеры!`;
  const views=report.remix.views;
  const remixPost = {
    id:report.id,type:'statistics',category:'release',date:report.date,title,
    views,daysToRelease:days,
    paragraphs:[`🍓 Ремиксы на «Окаянную» уже набрали ${format(views)} просмотров!`,`Спасибо за вашу поддержку! ❤️`]
  };
  const achievements = report.milestones.map(m=>({
    id:m.id,type:'statistics',category:'shorts-milestone',date:report.date,
    title:m.kind==='video' ? (m.threshold===1000000 ? (m.millionaireCount ? `У Ники уже ${format(m.millionaireCount)} шортсов-миллионников!` : 'Ещё один Shorts Ники — миллионник!') : `Shorts Ники — ${format(m.threshold/1000000)} млн просмотров!`) : `У Shorts Ники уже ${format(m.threshold/1000000)} млн просмотров!`,
    views:m.threshold,milestones:[m],
    paragraphs:[m.kind==='video' ? videoParagraph(m) : `🎉 Все Shorts Ники вместе набрали уже ${format(m.threshold)} просмотров!`],
    url:m.url
  }));
  return [remixPost,...achievements];
}

async function main(){
  const today=new Date(Date.now()+3*3600000).toISOString().slice(0,10);
  const day=process.argv[2]??today;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(cutoff(day))) throw Error('Expected YYYY-MM-DD');
  if(Date.now()<cutoff(day)) return;
  const read=async f=>JSON.parse(await fs.readFile(f,'utf8'));
  const dir=path.join(root,'Data','shorts');
  const history=await Promise.all((await fs.readdir(path.join(dir,'history'))).filter(f=>f.endsWith('.json')).map(f=>read(path.join(dir,'history',f))));
  const club=process.env.CLUBNIKA_REPO || path.join(root,'..','Clubnika');
  const titles=displayTitles(await fs.readFile(path.join(club,'data','shorts-data.js'),'utf8'));
  const report=dailyNews(day,(await read(path.join(root,'Data','remixes','new-song','history.json'))).snapshots,history,(await read(path.join(dir,'catalog.json'))).videos,titles);
  if(!report){console.log('Daily news skipped: missing fresh measurements');return;}
  const file=path.join(root,'Data','daily-news.json');
  let state={schemaVersion:1,posts:[]};try{state=await read(file);}catch(e){if(e.code!=='ENOENT')throw e;}
  // Convert the original combined format without creating duplicate announcements.
  state.posts=state.posts.flatMap(p=>p.remix && Array.isArray(p.milestones)?newsPosts(p):[p]);
  const posts=new Map(state.posts.map(p=>[p.id,p]));
  for(const p of newsPosts(report)) if(!posts.has(p.id)) posts.set(p.id,p);
  state.posts=[...posts.values()].map(p=>refreshNewsTitles(p,titles)).sort((a,b)=>b.date.localeCompare(a.date));
  const existing=await fs.readFile(file,'utf8').catch(e=>{if(e.code==='ENOENT')return '';throw e;});
  if(existing && JSON.stringify(JSON.parse(existing).posts)===JSON.stringify(state.posts)){console.log('Daily news already generated');return;}
  const tmp=`${file}.${process.pid}.tmp`;await fs.writeFile(tmp,JSON.stringify(state,null,2)+'\n');await fs.rename(tmp,file);
  console.log(`Daily news generated: ${day}`);
}
if(process.argv[1] && path.resolve(process.argv[1])===fileURLToPath(import.meta.url)) main().catch(e=>{console.error(e.message);process.exitCode=1;});
