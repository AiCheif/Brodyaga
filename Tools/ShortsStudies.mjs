const hour=3600000;
export const checkpoints=[1,3,6,12,24,48,72,168,336,720];
export const milestones=[10000,50000,100000,250000,500000,1000000,2000000,5000000,10000000];
const numeric=n=>typeof n==='number'&&Number.isFinite(n);
function nearest(points,target,tolerance){
  let lo=0,hi=points.length;
  while(lo<hi){const mid=(lo+hi)>>1;if(points[mid].time<target)lo=mid+1;else hi=mid;}
  const best=[points[lo-1],points[lo]].filter(Boolean).sort((a,b)=>Math.abs(a.time-target)-Math.abs(b.time-target))[0];
  return best&&Math.abs(best.time-target)<=tolerance?best:null;
}
function buildEvents(catalog,series,now){
  const events=[], cutoff=now-7*24*hour;
  const baseline=Math.min(...[...series.values()].map(points=>points[0]?.time??Infinity));
  const push=(v,kind,time,extra={})=>{if(time>=cutoff&&time<=now)events.push({id:`${v.id}:${kind}:${time}`,videoId:v.id,kind,at:new Date(time).toISOString(),...extra});};
  for(const v of catalog.videos){
    const published=Date.parse(v.publishedAt), points=series.get(v.id)??[];
    if(Number.isFinite(published))push(v,'publication',published);
    if(points.length&&points[0].time>baseline&&published<cutoff)push(v,'discovered',points[0].time);
    let high=points[0]?.views??0;
    for(let i=1;i<points.length;i++){
      const a=points[i-1],b=points[i],elapsed=(b.time-a.time)/hour,delta=b.views-a.views;
      const previousHigh=high;high=Math.max(high,b.views);
      if(b.time<cutoff||elapsed<=0)continue;
      const interval={from:new Date(a.time).toISOString(),elapsedHours:elapsed,delta,views:b.views};
      for(const threshold of milestones)if(a.views<threshold&&b.views>=threshold){
        // A counter correction can recross a threshold; report its first observed crossing only.
        if(previousHigh<threshold)push(v,`milestone`,b.time,{...interval,threshold,id:`${v.id}:milestone:${threshold}:${b.time}`});
      }
      if(elapsed<0.5||elapsed>2||delta<0||i<2)continue;
      const c=points[i-2],priorElapsed=(a.time-c.time)/hour,priorDelta=a.views-c.views;
      if(priorElapsed<0.5||priorElapsed>2||priorDelta<0)continue;
      const rate=delta/elapsed,previousRate=priorDelta/priorElapsed;
      const details={...interval,rate,previousRate};
      if(Number.isFinite(published)&&b.time-published>=7*24*hour&&previousRate<=50&&rate>=200&&delta>=100){push(v,'reactivation',b.time,details);}
      else if(rate>=500&&delta>=250&&rate>=3*Math.max(previousRate,1))push(v,'surge',b.time,details);
      else if(previousRate>=500&&rate<=previousRate/3&&priorDelta>=250)push(v,'slowdown',b.time,details);
    }
  }
  return events.sort((a,b)=>b.at.localeCompare(a.at)||a.id.localeCompare(b.id));
}
export function buildStudies(catalog,history){
  const now=Date.parse(catalog.updatedAt), series=new Map();
  for(const snapshot of history){
    const time=Date.parse(snapshot.measuredAt);if(!Number.isFinite(time)||time>now)continue;
    for(const video of snapshot.videos??[]){if(!numeric(video.views))continue;if(!series.has(video.id))series.set(video.id,[]);series.get(video.id).push({time,views:video.views,likes:video.likes,comments:video.comment_count});}
  }
  for(const points of series.values())points.sort((a,b)=>a.time-b.time);
  const videos=catalog.videos.map(v=>{
    const points=series.get(v.id)??[], last=points.at(-1), published=Date.parse(v.publishedAt);
    const recent={};
    for(const h of [1,24,168]){
      const base=nearest(points,now-h*hour,Math.min(h/2,2)*hour);
      recent[`views${h}h`]=last?.time===now&&base&&base.time<now?last.views-base.views:null;
      recent[`interval${h}h`]=last?.time===now&&base&&base.time<now?{from:new Date(base.time).toISOString(),hours:(now-base.time)/hour}:null;
    }
    const ages={};
    for(const h of checkpoints){
      const target=published+h*hour;
      if(!Number.isFinite(target)||target>now){ages[h]=null;continue;}
      const point=nearest(points,target,Math.min(h/2,2)*hour);
      ages[h]=point&&point.time>=published?{views:point.views,likes:point.likes,comments:point.comments,measuredAt:new Date(point.time).toISOString(),ageHours:(point.time-published)/hour}:null;
    }
    return {id:v.id,...recent,checkpoints:ages,measurements:points.length,trend:points.filter(p=>p.time>=now-168*hour).map(p=>[new Date(p.time).toISOString(),p.views])};
  });
  const groups={};
  for(const v of catalog.videos){const key=v.type??'unknown';const g=groups[key]??={videos:0,views:0,likes:0,likesKnown:0};g.videos++;if(numeric(v.views))g.views+=v.views;if(numeric(v.likes)){g.likes+=v.likes;g.likesKnown++;}}
  return {updatedAt:catalog.updatedAt,snapshots:history.length,groups,videos,events:buildEvents(catalog,series,now)};
}
