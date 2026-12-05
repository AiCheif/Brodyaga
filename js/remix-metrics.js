/* Metrics use the collection timestamp, not the visitor's current time. */
(function(root){
  const day=86400000;
  function calculate(video, updatedAt, snapshots=[]){
    const end=Date.parse(updatedAt), published=Date.parse(video.publishedAt);
    const age=(end-published)/day;
    const views=Number.isFinite(video.views)&&video.views>=0?video.views:null;
    function growth(days,tolerance){
      if(views===null||!Number.isFinite(age)||age<0)return {value:null};
      if(age<=days)return {value:views,from:video.publishedAt,newVideo:true,approximate:false};
      const target=end-days*day;
      const available=snapshots.filter(s=>{
        const time=Date.parse(s.updatedAt), count=s.views?.[video.id];
        return time>=published&&time<end&&Number.isFinite(count)&&count>=0;
      });
      const baseline=available.filter(s=>Math.abs(Date.parse(s.updatedAt)-target)<=tolerance)
        .sort((a,b)=>Math.abs(Date.parse(a.updatedAt)-target)-Math.abs(Date.parse(b.updatedAt)-target))[0];
      if(!baseline){
        const partial=available.filter(s=>Date.parse(s.updatedAt)>target).sort((a,b)=>Date.parse(a.updatedAt)-Date.parse(b.updatedAt))[0];
        return partial?{value:views-partial.views[video.id],from:partial.updatedAt,partial:true,durationMs:end-Date.parse(partial.updatedAt)}:{value:null};
      }
      const previous=baseline?.views[video.id];
      if(!Number.isFinite(previous))return {value:null};
      return {value:views-previous,from:baseline.updatedAt,approximate:Math.abs(Date.parse(baseline.updatedAt)-target)>60000};
    }
    const daily=growth(1,2*3600000),weekly=growth(7,12*3600000);
    return {
      viewsPerDay:views!==null&&age>=0?views/Math.max(1,age):null,
      likeRate:views>0&&Number.isFinite(video.likes)&&video.likes>=0?100*video.likes/views:null,
      views24h:daily.value,
      views24hInfo:daily,
      views7d:weekly.value,
      views7dInfo:weekly
    };
  }
  function history(id,snapshots=[]){
    const points=new Map();
    for(const s of snapshots){
      const observed=Date.parse(s.observedAt?.[id]),time=Number.isFinite(observed)?observed:Date.parse(s.updatedAt),views=s.views?.[id],likes=s.likes?.[id];
      if(Number.isFinite(time)&&Number.isFinite(views)&&views>=0)points.set(time,{time,updatedAt:Number.isFinite(observed)?s.observedAt[id]:s.updatedAt,views,likes:Number.isFinite(likes)&&likes>=0?likes:null});
    }
    return [...points.values()].sort((a,b)=>a.time-b.time);
  }
  if(typeof module==='object'&&module.exports)module.exports={calculate,history};else root.remixMetrics={calculate,history};
})(globalThis);
