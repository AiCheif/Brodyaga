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
      const baseline=snapshots.filter(s=>{
        const time=Date.parse(s.updatedAt), count=s.views?.[video.id];
        return time>=published&&time<end&&Math.abs(time-target)<=tolerance&&Number.isFinite(count)&&count>=0;
      }).sort((a,b)=>Math.abs(Date.parse(a.updatedAt)-target)-Math.abs(Date.parse(b.updatedAt)-target))[0];
      const previous=baseline?.views[video.id];
      if(!Number.isFinite(previous)||previous>views)return {value:null};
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
  if(typeof module==='object'&&module.exports)module.exports={calculate};else root.remixMetrics={calculate};
})(globalThis);
