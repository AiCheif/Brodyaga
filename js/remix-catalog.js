(function(root){
  const day=86400000,modes=['events','research','videos','authors','analysis','classify','journal'];
  const filters=[['all','Все'],['new','Новые · 24 ч'],['week','За 7 дней'],['active','С приростом'],['popular','1 000+'],['missing','Без замера'],['pending','Ожидают статистику']];
  const sortOptions=[['date','Сначала новые'],['oldest','Сначала старые'],['views','По всем просмотрам'],['views24h','За 24 часа'],['views7d','За 7 дней'],['viewsPerDay','В среднем за сутки'],['likes','По лайкам'],['likeRate','По доле лайков']];
  function createAgeFilter(document,value='all'){
    const label=document.createElement('label'),select=document.createElement('select');
    label.className='shorts-sort';label.textContent='Возраст ролика';
    for(const [id,title] of [['all','Все'],['new','До 24 часов'],['older','Старше 24 часов']]){
      const option=document.createElement('option');option.value=id;option.textContent=title;select.append(option);
    }
    select.value=value;label.append(select);
    return {label,select};
  }
  function matchesAge(publishedAt,end,filter){
    if(filter==='all')return true;
    const age=end-Date.parse(publishedAt);
    return Number.isFinite(age)&&age>=0&&(filter==='new'?age<=day:age>day);
  }
  const validFilter=f=>filters.some(([id])=>id===f)?f:'all';
  function resolve(mode,filter){if(mode==='new')return {mode:'videos',filter:'new'};return {mode:modes.includes(mode)?mode:'events',filter:validFilter(filter)};}
  function applyRoute(url,mode,filter){const u=new URL(String(url)),r=resolve(mode,filter);if(r.mode==='events')u.searchParams.delete('mode');else u.searchParams.set('mode',r.mode);if(r.mode==='videos'&&r.filter!=='all')u.searchParams.set('filter',r.filter);else u.searchParams.delete('filter');return u;}
  function select(videos,pending,updatedAt,filter){const end=Date.parse(updatedAt),age=v=>end-Date.parse(v.publishedAt),fresh=(v,n)=>Number.isFinite(age(v))&&age(v)>=0&&age(v)<=n*day;switch(validFilter(filter)){case 'new':return videos.filter(v=>fresh(v,1));case 'week':return videos.filter(v=>fresh(v,7));case 'active':return videos.filter(v=>Number.isFinite(v.views24hInfo?.value)&&v.views24hInfo.value>0);case 'popular':return videos.filter(v=>Number.isFinite(v.views)&&v.views>=1000);case 'missing':return videos.filter(v=>!Number.isFinite(v.views24hInfo?.value));case 'pending':return pending;default:return videos;}}
  const compare=(a,b,sort)=>{const dateSort=sort==='date'||sort==='oldest',x=dateSort?Date.parse(a.publishedAt):a[sort],y=dateSort?Date.parse(b.publishedAt):b[sort],validX=Number.isFinite(x),validY=Number.isFinite(y);if(validX!==validY)return validX?-1:1;if(validX&&x!==y)return sort==='oldest'?x-y:y-x;return String(a.id).localeCompare(String(b.id));};
  const api={modes,filters,sortOptions,resolve,applyRoute,select,compare,validFilter,createAgeFilter,matchesAge};if(typeof module==='object'&&module.exports)module.exports=api;else root.RemixCatalog=api;
})(globalThis);
