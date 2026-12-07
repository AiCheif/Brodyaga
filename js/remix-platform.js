(function(root){
  const known=n=>Number.isFinite(n)&&n>=0;
  const metricKeys=['views','likes','comments','shares','saves'];
  const asset=(base,path)=>path?base+path:null;
  const safeURL=value=>{try{const u=new URL(value);return u.protocol==='https:'?u.href:null;}catch{return null;}};
  function tiktok(track,history,mediaBase,scope='ugc'){
    const source=track.meta?.sources?.tiktok||{},updatedAt=source.lastSuccessAt||null;
    const all=Object.values(track.videos||{}).filter(v=>v.platform==='tiktok');
    const selected=all.filter(v=>scope==='own'?v.isOriginalAuthor:!v.isOriginalAuthor);
    const batches=new Map(), latest=new Map();
    for(const v of selected){
      for(const s of history?.videos?.['tiktok:'+v.id]||[]){
        // A date alone is not a precise measurement; never invent a timestamp.
        const time=Date.parse(s.measuredAt);if(!Number.isFinite(time))continue;
        const updatedAt=new Date(time).toISOString();
        if(!batches.has(time))batches.set(time,{updatedAt,...Object.fromEntries(metricKeys.map(k=>[k,{}]))});
        const batch=batches.get(time);for(const k of metricKeys)if(known(s[k]))batch[k][v.id]=s[k];
        if(!latest.has(v.id)||time>latest.get(v.id))latest.set(v.id,time);
      }
    }
    const snapshots=[...batches.entries()].sort((a,b)=>a[0]-b[0]).map(([,s])=>s);
    const authors=new Map();
    const videos=selected.map(v=>{
      const channelId=String(v.author?.id||v.author?.username||v.id),channelTitle=v.author?.name||v.author?.username||'Неизвестный автор';
      const video={id:String(v.id),platform:'tiktok',url:safeURL(v.url),title:v.caption||'Без описания',publishedAt:v.createdAt,thumbnail:asset(mediaBase,v.cover),channelId,channelTitle,authorName:channelTitle,durationSeconds:v.extra?.durationSec,soundId:String(v.extra?.soundId||''),status:v.status,observedAt:latest.has(v.id)?new Date(latest.get(v.id)).toISOString():null,...Object.fromEntries(metricKeys.map(k=>[k,known(v.current?.[k])?v.current[k]:null]))};
      if(!authors.has(channelId))authors.set(channelId,{channelId,name:channelTitle,url:safeURL(v.author?.url),avatar:asset(mediaBase,v.author?.avatar),videoIds:[]});
      authors.get(channelId).videoIds.push(video.id);return video;
    });
    const byId=new Map(videos.map(v=>[v.id,v]));
    const sum=(rows,k)=>{const a=rows.map(v=>v[k]).filter(known);return a.length?a.reduce((n,x)=>n+x,0):null;};
    for(const a of authors.values()){const clips=a.videoIds.map(id=>byId.get(id));a.videoCount=clips.length;a.views=sum(clips,'views');a.likes=sum(clips,'likes');a.bestVideoId=clips.filter(v=>known(v.views)).sort((a,b)=>b.views-a.views)[0]?.id;}
    return {updatedAt,videos,authors:[...authors.values()],snapshots,stats:{videoCount:videos.length,views:sum(videos,'views')},source,ownCount:all.filter(v=>v.isOriginalAuthor).length,ugcCount:all.filter(v=>!v.isOriginalAuthor).length};
  }
  const api={tiktok};if(typeof module==='object'&&module.exports)module.exports=api;else root.RemixPlatform=api;
})(globalThis);
