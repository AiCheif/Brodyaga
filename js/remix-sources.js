(function(root){
  const unknown={id:'unknown',title:'Источник неизвестен',evidence:''};
  function create(details,membership,videos){
    if(!details?.length)return null;
    const sources=details.map(source=>({...source,published:Date.parse(source.publishedAt)}));
    const confirmedByVideo=new Map();
    for(const source of sources){
      for(const id of new Set(membership?.[source.id]||[])){
        confirmedByVideo.set(id,confirmedByVideo.has(id)?unknown:{id:source.id,title:source.title,evidence:'Подтверждено YouTube'});
      }
    }
    const estimatedByVideo=new Map();
    for(const video of videos){
      if(confirmedByVideo.has(video.id))continue;
      const published=Date.parse(video.publishedAt);
      const matches=sources.filter(source=>video.durationSeconds===source.durationSeconds&&published>=source.published);
      if(matches.length===1){
        const source=matches[0];
        estimatedByVideo.set(video.id,{id:source.id,title:source.title,evidence:'По длительности'});
      }
    }
    const describe=id=>confirmedByVideo.get(id)||estimatedByVideo.get(id)||unknown;
    const matches=(id,source)=>source==='all'||describe(id).id===source;
    function createFilter(document,ids,value='all'){
      const counts=new Map(sources.map(source=>[source.id,{confirmed:0,estimated:0}]));
      let unknownCount=0;
      for(const id of new Set(ids)){
        const source=describe(id);
        if(source.id==='unknown'){unknownCount++;continue;}
        const count=counts.get(source.id);
        if(estimatedByVideo.has(id))count.estimated++;
        else count.confirmed++;
      }
      const label=document.createElement('label'),select=document.createElement('select');
      label.className='shorts-sort rank-source-filter';label.textContent='Исходный сниппет';
      const options=[['all','Все'],...sources.map(({id,title})=>{
        const {confirmed,estimated}=counts.get(id);
        return [id,`${title} · ${confirmed} подтверждено, ${estimated} по длительности`];
      }),['unknown',`${unknown.title} · ${unknownCount}`]];
      for(const [id,title] of options){
        const option=document.createElement('option');option.value=id;option.textContent=title;select.append(option);
      }
      select.value=value;label.append(select);
      return {label,select};
    }
    return {describe,matches,createFilter};
  }
  const api={create};if(typeof module==='object'&&module.exports)module.exports=api;else root.RemixSources=api;
})(globalThis);
