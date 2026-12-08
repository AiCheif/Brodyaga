(function(root){
  const day=86400000;
  const known=n=>Number.isFinite(n)&&n>=0;
  const sum=values=>values.reduce((a,b)=>a+b,0);
  const median=values=>{const sorted=[...values].sort((a,b)=>a-b),mid=Math.floor(sorted.length/2);return sorted.length?(sorted[mid]+sorted[Math.floor((sorted.length-1)/2)])/2:null;};
  const date=new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'});
  const dayKey=time=>date.format(time);
  const hourFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',hour:'2-digit',hourCycle:'h23'});
  function publicationStudy(videos,authors,snapshots,end){
    if(!Number.isFinite(end))return {eligible:0,measured:0,slots:[],frequency:[]};
    const hour=3600000,names=new Map();
    for(const a of authors)for(const id of a.videoIds||[])names.set(id,a.channelId||a.name);
    const eligible=videos.filter(v=>{const t=Date.parse(v.publishedAt);return Number.isFinite(t)&&end-t>=24*hour;});
    const measurements=root.RemixStudies.ageSamples(videos,root.RemixStudies.histories(videos,snapshots,new Date(end).toISOString()),end).find(d=>d.age===24).values;
    const summarize=clips=>{const counts=clips.filter(v=>measurements.has(v.id)).map(v=>measurements.get(v.id));return {count:clips.length,measured:counts.length,median:median(counts),average:counts.length?sum(counts)/counts.length:null,hits:counts.filter(n=>n>=1000).length};};
    const slots=Array.from({length:6},(_,i)=>{const lo=i*4,hi=lo+4;const clips=eligible.filter(v=>{const h=Number(hourFormat.format(Date.parse(v.publishedAt)));return h>=lo&&h<hi;});return {label:`${String(lo).padStart(2,'0')}:00–${String(hi).padStart(2,'0')}:00`,...summarize(clips)};});
    // Group by author and calendar day, including all their known publications for that day.
    const groups=new Map();
    for(const v of videos){const t=Date.parse(v.publishedAt);if(!Number.isFinite(t)||t>end)continue;const key=JSON.stringify([names.get(v.id)||v.channelId,dayKey(t)]);if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);}
    // Only completed Moscow days whose youngest possible publication has passed the 26h window.
    const cutoff=dayKey(end-26*hour);
    const completeDays=[...groups.values()].filter(clips=>dayKey(Date.parse(clips[0].publishedAt))<cutoff);
    const frequency=[[1,1,'1 ролик'],[2,2,'2 ролика'],[3,4,'3–4 ролика'],[5,Infinity,'5+ роликов']].map(([lo,hi,label])=>{
      const groups=completeDays.filter(g=>g.length>=lo&&g.length<=hi),clips=groups.flat(),complete=groups.filter(g=>g.every(v=>measurements.has(v.id)));
      return {label,days:groups.length,completeDays:complete.length,medianDay:median(complete.map(g=>sum(g.map(v=>measurements.get(v.id))))),...summarize(clips)};
    });
    return {eligible:eligible.length,measured:measurements.size,slots,frequency};
  }
  function dailyTimeline(videos,snapshots,updatedAt,includeId){
    const end=Date.parse(updatedAt),selected=includeId?videos.filter(video=>includeId(video.id)):videos;
    const publisherDays=new Map();
    for(const v of selected){const t=Date.parse(v.publishedAt);if(!Number.isFinite(t)||t>end)continue;const key=dayKey(t);publisherDays.set(key,(publisherDays.get(key)||0)+1);}
    const daily=new Map();
    for(const s of snapshots){const t=Date.parse(s.updatedAt);if(!Number.isFinite(t)||t>end)continue;const key=dayKey(t),prior=daily.get(key);if(!prior||t>prior.time)daily.set(key,{time:t,views:s.views||{}});}
    const days=[...new Set([...publisherDays.keys(),...daily.keys()])].sort(),timeline=[];let prior=null;
    const latestDay=Number.isFinite(end)?dayKey(end):null;
    for(const key of days){
      const point=daily.get(key);
      const measuredViews=Object.entries(point?.views||{}).filter(([id,views])=>known(views)&&(!includeId||includeId(id))).map(([,views])=>views);
      const totalViews=measuredViews.length?sum(measuredViews):null;
      let growth=null,newGrowth=null,coverage=0,intervalDays=null;
      if(point&&prior){
        intervalDays=(point.time-prior.time)/day;
        let totalGain=0,newGain=0;
        for(const video of selected){
          const current=point.views[video.id],previous=prior.views[video.id];
          if(!known(current))continue;
          const published=Date.parse(video.publishedAt);
          const isNew=published>prior.time&&published<=point.time;
          if(!isNew&&!known(previous))continue;
          const gain=isNew?current:current-previous;
          totalGain+=gain;
          if(isNew)newGain+=gain;
          coverage++;
        }
        if(coverage){growth=totalGain;newGrowth=newGain;}
      }
      const previousDayMeasured=point&&prior&&dayKey(prior.time)===dayKey(point.time-day);
      const hasDailyComparison=growth!==null&&Boolean(previousDayMeasured)&&intervalDays<=26/24
        &&(intervalDays>=22/24||key===latestDay);
      timeline.push({date:key,published:publisherDays.get(key)||0,growth,newGrowth,coverage,totalViews,intervalDays,hasDailyComparison});
      if(point)prior=point;
    }
    return timeline;
  }
  function analyze(videos,authors,snapshots,updatedAt){
    const end=Date.parse(updatedAt),valid=videos.filter(v=>known(v.views)),byId=new Map(videos.map(v=>[v.id,v]));
    const buckets={new:{count:0,views:0},older:{count:0,views:0},partial:{count:0,views:0},missing:{count:0,views:0}};
    const olderBaselines=new Set();
    for(const v of videos){
      const g=v.views24hInfo,k=!Number.isFinite(g?.value)?'missing':g.newVideo?'new':g.partial?'partial':'older';
      buckets[k].count++;
      if(k!=='missing')buckets[k].views+=g.value;
      if(k==='older'){
        const time=Date.parse(g.from);
        if(Number.isFinite(time))olderBaselines.add(time);
      }
    }
    const total=sum(valid.map(v=>v.views));
    const timeline=dailyTimeline(videos,snapshots,updatedAt);
    const authorRows=authors.map(a=>{const clips=(a.videoIds||[]).map(id=>byId.get(id)).filter(Boolean),withViews=clips.filter(v=>known(v.views));const recent=clips.filter(v=>v.views24hInfo?.newVideo);return {name:a.name,count:clips.length,views:sum(withViews.map(v=>v.views)),average:withViews.length?sum(withViews.map(v=>v.views))/withViews.length:null,median:median(withViews.map(v=>v.views)),hits:withViews.filter(v=>v.views>=1000).length,newCount:recent.length,newViews:sum(recent.map(v=>v.views24h))};}).sort((a,b)=>b.views-a.views);
    const ranges=[[0,1,'До суток'],[1,3,'1–3 дня'],[3,7,'3–7 дней'],[7,14,'7–14 дней'],[14,Infinity,'14+ дней']];
    const lifecycle=ranges.map(([lo,hi,label])=>{const clips=valid.filter(v=>{const age=(end-Date.parse(v.publishedAt))/day;return age>=lo&&age<hi;});const measured=clips.filter(v=>Number.isFinite(v.views24h)&&!v.views24hInfo.partial);return {label,count:clips.length,median:median(clips.map(v=>v.views)),active:measured.filter(v=>v.views24h>0).length,measured:measured.length,growth:measured.length?sum(measured.map(v=>v.views24h)):null};});
    const milestones=[];
    for(const v of valid){const pub=Date.parse(v.publishedAt);if(!Number.isFinite(pub))continue;const points=root.remixMetrics.history(v.id,snapshots).filter(p=>p.time>=pub&&p.time<=end);const hit=points.find(p=>p.views>=1000);if(hit)milestones.push({id:v.id,title:v.title,author:v.authorName||v.channelTitle,hours:(hit.time-pub)/3600000,views:hit.views});}
    milestones.sort((a,b)=>a.hours-b.hours);
    const revived=valid.filter(v=>Number.isFinite(v.views24h)&&!v.views24hInfo.newVideo&&!v.views24hInfo.partial&&v.views24h>0).sort((a,b)=>b.views24h-a.views24h).slice(0,8);
    return {total,knownCount:valid.length,median:median(valid.map(v=>v.views)),hits:valid.filter(v=>v.views>=1000).length,buckets,olderBaselines:[...olderBaselines].sort((a,b)=>a-b),timeline,authorRows,lifecycle,milestones,revived,publication:publicationStudy(videos,authors,snapshots,end)};
  }
  root.remixAnalysis={analyze,dailyTimeline};
})(globalThis);
