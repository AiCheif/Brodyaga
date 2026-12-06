((root,factory)=>{const api=factory();if(typeof module==='object'&&module.exports)module.exports=api;else root.RemixSocialMetrics=api;})(globalThis,()=>{
  const known=(v,k)=>Number.isFinite(v.current?.[k]);
  const sum=(rows,k)=>{const a=rows.filter(v=>known(v,k));return a.length?a.reduce((s,v)=>s+v.current[k],0):null;};
  function summarize(rows){
    const ugc=rows.filter(v=>!v.isOriginalAuthor), views=ugc.filter(v=>known(v,'views')).map(v=>v.current.views).sort((a,b)=>a-b), mid=Math.floor(views.length/2), paired=ugc.filter(v=>known(v,'views')&&known(v,'likes'));
    const groups=new Map();for(const v of ugc){const id=v.author?.id||v.author?.username;if(id)groups.set(id,(groups.get(id)||0)+1);}
    const top3=[...groups.values()].sort((a,b)=>b-a).slice(0,3).reduce((a,b)=>a+b,0), pv=sum(paired,'views');
    return {count:ugc.length,accounts:groups.size,views:sum(ugc,'views'),viewsKnown:views.length,average:views.length?sum(ugc,'views')/views.length:null,median:views.length?(views[mid]+views[Math.floor((views.length-1)/2)])/2:null,likes:sum(ugc,'likes'),likeRate:pv>0?100*sum(paired,'likes')/pv:null,paired:paired.length,comments:sum(ugc,'comments'),shares:sum(ugc,'shares'),saves:sum(ugc,'saves'),top3Share:ugc.length?100*top3/ugc.length:null};
  }
  function dayKey(value){return new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value));}
  function daily(ytHistory,tiktokHistory,rows){
    const days=new Map(), latest=new Map();
    for(const s of ytHistory?.snapshots||[]){if(!s.updatedAt||!s.views)continue;const d=dayKey(s.updatedAt);if(!latest.has(d)||Date.parse(s.updatedAt)>Date.parse(latest.get(d).updatedAt))latest.set(d,s);}
    for(const [d,s] of latest){const vals=Object.values(s.views).filter(Number.isFinite);days.set(d,{date:d,youtube:vals.length?vals.reduce((a,b)=>a+b,0):null,youtubeCount:vals.length});}
    const ugcIds=new Set(rows.filter(v=>v.platform==='tiktok'&&!v.isOriginalAuthor).map(v=>'tiktok:'+v.id)), perDay=new Map();
    for(const [key,snaps] of Object.entries(tiktokHistory?.videos||{})){if(!ugcIds.has(key))continue;for(const s of snaps){if(!Number.isFinite(s.views))continue;const d=s.measuredAt?dayKey(s.measuredAt):s.date;if(!d)continue;if(!perDay.has(d))perDay.set(d,new Map());const group=perDay.get(d),prior=group.get(key);if(!prior||String(s.measuredAt||s.date)>=String(prior.measuredAt||prior.date))group.set(key,s);}}
    for(const [d,group] of perDay){const a=[...group.values()], row=days.get(d)||{date:d};row.tiktok=a.reduce((n,s)=>n+s.views,0);row.tiktokCount=a.length;days.set(d,row);}
    return [...days.values()].sort((a,b)=>b.date.localeCompare(a.date));
  }
  return {summarize,daily};
});
