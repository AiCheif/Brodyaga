(function(root){
  const hour=3600000, day=24*hour, known=n=>Number.isFinite(n)&&n>=0;
  const studies=typeof module==='object'&&module.exports?require('./remix-studies.js'):root.RemixStudies;
  const catalog=typeof module==='object'&&module.exports?require('./remix-catalog.js'):root.RemixCatalog;
  const thresholds=[500,1000,1500,2000,5000,10000,50000,100000];
  const fmt=n=>new Intl.NumberFormat('ru-RU').format(n);
  const signed=n=>(n>0?'+':'')+fmt(n);
  const date=t=>new Intl.DateTimeFormat('ru-RU',{dateStyle:'short',timeStyle:'short',timeZone:'Europe/Moscow'}).format(t);
  const duration=ms=>{const m=Math.max(1,Math.round(ms/60000)),h=Math.floor(m/60),d=Math.floor(h/24);return d?`${d} д ${h%24} ч`:h?`${h} ч ${m%60} мин`:`${m} мин`;};
  function updates(videos,snapshots,updatedAt){
    const end=Date.parse(updatedAt),points=new Map();
    for(const s of snapshots){const time=Date.parse(s.updatedAt);if(Number.isFinite(time)&&time<=end)points.set(time,s);}
    if(Number.isFinite(end)&&!points.has(end))points.set(end,{updatedAt,views:Object.fromEntries(videos.filter(v=>known(v.views)).map(v=>[v.id,v.views]))});
    return [...points.entries()].sort((a,b)=>a[0]-b[0]).map(([time,snapshot])=>({time,snapshot}));
  }
  function collectUpdate(videos,authors,snapshots,updatedAt,time){
    const series=updates(videos,snapshots,updatedAt),index=series.findIndex(p=>p.time===time);
    if(index<0)return null;
    const s=series[index].snapshot,metadata=new Map(videos.map(v=>[v.id,v]));
    const historical=Object.entries(s.views||{}).filter(([,views])=>known(views)).map(([id,views])=>({...metadata.get(id),id,views,likes:s.likes?.[id]??null,observedAt:s.observedAt?.[id]||s.updatedAt}));
    return collect(historical,authors,series.slice(0,index+1).map(p=>p.snapshot),s.updatedAt,'latest');
  }
  function collect(videos,authors,snapshots,updatedAt,period='latest'){
    const end=Date.parse(updatedAt),result={events:[],contributions:[],start:null,end,coverage:0,growth:0,newCount:0,total:0,totalChange:null,previousTotal:null};
    if(!Number.isFinite(end))return result;
    const current=Object.fromEntries(videos.filter(v=>known(v.views)&&(v.platform!=='tiktok'||Date.parse(v.observedAt)===end)).map(v=>[v.id,v.views]));
    const points=new Map();
    for(const s of snapshots){const t=Date.parse(s.updatedAt);if(Number.isFinite(t)&&t<end)points.set(t,{time:t,views:s.views||{}});}
    const series=[...points.values()].sort((a,b)=>a.time-b.time);series.push({time:end,views:current});
    const currentViews=Object.values(current);
    result.total=currentViews.reduce((a,b)=>a+b,0);
    const start=period==='latest'?series.at(-2):series.find(s=>s.time>=end-(period==='7d'?7:1)*day);
    if(!start||start.time>=end)return result;
    result.start=start.time;
    const previousIds=Object.keys(start.views).filter(id=>known(start.views[id]));
    if(previousIds.length&&currentViews.length){
      result.previousTotal=previousIds.reduce((sum,id)=>sum+start.views[id],0);
      result.totalChange=result.total-result.previousTotal;
      for(const id of new Set([...previousIds,...Object.keys(current)])){
        const before=known(start.views[id])?start.views[id]:null,after=known(current[id])?current[id]:null;
        const change=(after??0)-(before??0);
        if(change)result.contributions.push({id,before,after,change});
      }
      result.contributions.sort((a,b)=>b.change-a.change||a.id.localeCompare(b.id));
    }
    const inWindow=series.filter(s=>s.time>=start.time),byId=new Map(videos.map(v=>[v.id,v]));
    const firstByAuthor=new Map();
    for(const a of authors){const first=(a.videoIds||[]).map(id=>byId.get(id)).filter(v=>v&&Number.isFinite(Date.parse(v.publishedAt))).sort((a,b)=>Date.parse(a.publishedAt)-Date.parse(b.publishedAt))[0];if(first)firstByAuthor.set(first.id,a.name);}
    for(const v of videos){
      if(!known(current[v.id]))continue;
      const pub=Date.parse(v.publishedAt),fresh=pub>start.time&&pub<=end;
      const past=series.filter(s=>known(s.views[v.id]));
      const base=known(start.views[v.id])?start.views[v.id]:null;
      const delta=base===null?null:v.views-base;
      if(delta!==null){result.coverage++;result.growth+=delta;}
      if(fresh)result.newCount++;
      const event=(type,label,detail,score,time=end)=>result.events.push({type,label,detail,score,time,video:v});
      if(fresh&&firstByAuthor.has(v.id)&&!past.some(s=>s.time<=start.time))event('author','Новый участник проекта',`${firstByAuthor.get(v.id)} · первый известный ролик в каталоге`,85,pub);
      const early=past.filter(s=>s.time>=pub&&s.time-pub<=2*day&&s.views[v.id]>=300).at(0);
      if(fresh&&early)event('start','Успешный старт',`${fmt(early.views[v.id])} просмотров за ${duration(early.time-pub)} с публикации`,65+Math.min(25,early.views[v.id]/100),early.time);
      else if(fresh&&period==='latest')event('publication','Новый ролик',`${fmt(v.views)} просмотров · опубликован ${date(pub)} МСК`,55,pub);
      if(delta!==null&&delta>=30&&delta/((end-start.time)/hour)>=5)event('growth',end-pub>=2*day?'Старый ролик набирает просмотры':'Заметный прирост',`${signed(delta)} просмотров за ${duration(end-start.time)} · всего ${fmt(v.views)}`,65+Math.min(30,delta/10));
      let highest=Math.max(-1,...past.filter(s=>s.time<=start.time).map(s=>s.views[v.id]));
      let last=known(start.views[v.id])?start:null,hit=null,correction=null;
      for(const s of inWindow.slice(1)){
        const n=s.views[v.id];if(!known(n)){last=null;continue;}
        if(last||fresh){const crossed=thresholds.filter(t=>t>highest&&n>=t);if(crossed.length)hit={threshold:crossed.at(-1),time:s.time,views:n};}
        if(last&&n-last.views[v.id]<=-10&&(!correction||n-last.views[v.id]<correction.delta))correction={delta:n-last.views[v.id],from:last.views[v.id],to:n,time:s.time};
        highest=Math.max(highest,n);last=s;
      }
      if(hit)event('milestone',`${fmt(hit.threshold)} просмотров`, `В замере зафиксировано ${fmt(hit.views)} просмотров`,75+Math.min(20,hit.threshold/100),hit.time);
      if(correction)event('correction','Счётчик уменьшился',`${signed(correction.delta)} · ${fmt(correction.from)} → ${fmt(correction.to)} просмотров`,80+Math.min(20,-correction.delta/10),correction.time);
      // Compare equal-duration rates, not raw increments from unequal collection intervals.
      const previous=past.filter(s=>s.time<start.time).at(-1);
      if(previous&&base!==null&&delta!==null&&start.time-previous.time>=hour&&end-start.time>=hour&&start.time-previous.time<=2*(end-start.time)&&end-start.time<=2*(start.time-previous.time)){
        const before=(base-previous.views[v.id])/((start.time-previous.time)/hour),after=delta/((end-start.time)/hour);
        if(before>=0&&delta>=30&&after>=Math.max(5,3*before))event('acceleration',start.time-pub>=2*day&&before<=2?'Старый ролик снова растёт':'Прирост ускорился',`${fmt(Math.round(before))} → ${fmt(Math.round(after))} просмотров/ч · ${signed(delta)} за период`,70+Math.min(20,delta/20));
        if(before>=10&&after>=0&&after<=before/4)event('slowdown','Прирост замедлился',`${fmt(Math.round(before))} → ${fmt(Math.round(after))} просмотров/ч`,50);
      }
    }
    // A project milestone is comparable only if every newly counted clip was published in the interval.
    if(previousIds.length&&previousIds.every(id=>known(current[id]))&&Object.keys(current).every(id=>known(start.views[id])||Date.parse(byId.get(id)?.publishedAt)>start.time)){
      const former=result.previousTotal,marks=[1000,5000,10000,25000,50000,100000,250000,500000,1000000,2000000,5000000,10000000];
      const reached=marks.filter(t=>former<t&&result.total>=t).at(-1);
      if(reached)result.events.push({type:'project',label:`Проект преодолел ${fmt(reached)} просмотров`,detail:`${fmt(former)} → ${fmt(result.total)} просмотров в каталоге`,score:120,time:end});
    }
    if(studies){const bursts=studies.delayedBursts(videos,studies.histories(videos,snapshots,updatedAt)),seen=new Set();for(const b of bursts){if(b.to<=start.time||b.to>end||seen.has(b.video.id))continue;seen.add(b.video.id);const labels={second:'Вторая волна просмотров',burst:'Отложенный всплеск просмотров',late:'Заметный рост после суток',uncertain:'Большой прирост между редкими замерами'};const detail=b.beforeRate!==null?`${signed(b.delta)} за ${duration(b.hours*hour)} · ${fmt(Math.round(b.beforeRate))} → ${fmt(Math.round(b.rate))} просмотров/ч`:`${signed(b.delta)} за ${duration(b.hours*hour)} · ${b.kind==='uncertain'?'точное время роста неизвестно':'ускорение не подтверждено'}`;result.events.push({type:'burst',label:labels[b.kind],detail,score:(b.kind==='uncertain'?74:b.kind==='late'?85:100)+Math.min(15,b.delta/100),time:b.to,video:b.video});}}
    if(studies?.projectRateShifts){const s=studies.projectRateShifts(videos,snapshots,updatedAt).signals.find(d=>d.to>start.time&&d.to<=end);if(s)result.events.push({type:'projectRate',label:s.direction==='up'?'Общая скорость просмотров выросла':'Общая скорость просмотров снизилась',detail:`${fmt(Math.round(s.before))} → ${fmt(Math.round(s.after))} просмотров/ч · ${fmt(s.common)} общих роликов · ${duration(s.hours1*hour)} / ${duration(s.hours2*hour)}`,score:95,time:s.to});}
    result.events.sort((a,b)=>b.score-a.score||b.time-a.time);
    return result;
  }
  function contributionsCsv(result,rows,{project='',platform='',includeSource=false}={}){
    function cell(value){
      if(value==null)return '';
      if(typeof value==='number')return String(value);
      const text=/^\s*[=+\-@＝＋－＠]|^[\t\r\n]/u.test(value)?`'${value}`:value;
      return `"${text.replaceAll('"','""')}"`;
    }
    const header=['Проект','Площадка','Начало замера (МСК)','Конец замера (МСК)','Ролик','Автор',
      'Просмотры в начале','Просмотры в конце','Вклад в изменение просмотров','Статус','Ссылка на ролик','Ссылка на автора','Ссылка на превью',
      ...(includeSource?['Исходный сниппет','Основание']:[])];
    const start=date(result.start),end=date(result.end);
    const data=rows.map(row=>[project,platform,start,end,row.name,row.authorName,row.before,row.after,row.change,
      row.status,row.url,row.authorUrl,row.thumbnail,...(includeSource?[row.source?.title,row.source?.evidence]:[])]);
    return '\uFEFF'+[header,...data].map(row=>row.map(cell).join(';')).join('\r\n')+'\r\n';
  }
  const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
  function videoPreview(thumbnail,url,className){
    if(!thumbnail)return null;
    const wrapper=el(url?'a':'span',className);
    if(url){
      wrapper.href=url;wrapper.target='_blank';wrapper.rel='noopener noreferrer';
      wrapper.setAttribute('aria-label','Открыть ролик');
    }
    const img=el('img');img.src=thumbnail;img.alt='';img.loading='lazy';
    img.addEventListener('error',()=>wrapper.remove());
    wrapper.append(img);
    return wrapper;
  }
  function appendAuthor(copy,name,href){
    if(!name)return;
    const author=el('small');
    if(href){
      const link=el('a','rank-event-author',name);
      link.href=href;author.append(link);
    }else author.textContent=name;
    copy.append(author);
  }
  function createCard({type,label,detail,video,time},showHistory,authorHref){
    const card=el('article',`rank-event-card rank-event-${type}`),copy=el('div','rank-event-copy');
    copy.append(el('strong','rank-event-label',label),el('p','rank-event-detail',detail));
    if(video){
      const id=encodeURIComponent(video.id),url=video.url||`https://www.youtube.com/shorts/${id}`;
      const thumbnail=video.thumbnail||(video.platform!=='tiktok'?`https://i.ytimg.com/vi/${id}/hqdefault.jpg`:null);
      const image=videoPreview(thumbnail,url,'rank-event-thumb');
      if(image)card.append(image);
      const name=el('a','rank-analysis-link rank-event-title',video.title||'Ролик');
      name.href=url;name.target='_blank';name.rel='noopener noreferrer';copy.append(name);
      appendAuthor(copy,video.authorName||video.channelTitle,authorHref?.(video));
      const history=el('button','outline rank-event-history','История ↗');
      history.type='button';history.addEventListener('click',()=>showHistory(video));copy.append(history);
    }
    copy.append(el('small','rank-event-date',date(time)+' МСК'));
    card.append(copy);
    return card;
  }
  function render(container,videos,authors,snapshots,updatedAt,showHistory,{preview=false,onOpen,authorHref,project,sourceModel}={}){
    const periods=[['history','Обновления'],['24h','24 часа'],['7d','7 дней']];
    container.replaceChildren(el(preview?'h3':'h2','',preview?'Что изменилось':'События проекта'));
    const toolbar=el('div','rank-events-period'),body=el('div','rank-events-body');
    const journal=el('div','rank-events-journal'),select=el('select','rank-research-filter'),older=el('button','outline','← Старее'),newer=el('button','outline','Новее →');
    const entries=updates(videos,snapshots,updatedAt).slice(1).reverse();
    const byId=new Map(videos.map(video=>[video.id,video])),isTikTok=videos.some(video=>video.platform==='tiktok');
    let view='events',contributionAge='all',contributionSource='all';
    select.setAttribute('aria-label','Выберите обновление');
    for(const [i,p] of entries.entries()){const o=el('option','',`${date(p.time)} МСК${i===0?' · последнее':''}${p.snapshot.collectionMode==='add-only'?' · добавление роликов':''}`);o.value=String(i);select.append(o);}
    older.type=newer.type='button';journal.append(el('strong','','Выберите обновление'),select,older,newer);journal.hidden=true;
    if(!preview)container.append(el('p','rank-analysis-note','Автоматическая сводка заметных изменений по сохранённым замерам. Не рейтинг авторов и не объяснение алгоритмов площадки.'),toolbar);
    if(!preview)container.append(journal);
    container.append(body);
    function draw(period){
      const historical=period==='history',index=select.selectedIndex;
      journal.hidden=!historical;older.disabled=index>=entries.length-1;newer.disabled=index<=0;select.disabled=!entries.length;
      const r=historical&&entries[index]
        ?collectUpdate(videos,authors,snapshots,updatedAt,entries[index].time)
        :collect(videos,authors,snapshots,updatedAt,historical?'latest':period);
      body.replaceChildren();
      for(const b of toolbar.children)b.setAttribute('aria-pressed',String(b.value===period));
      if(r.start===null){body.append(el('p','rank-empty','Для выбранного периода пока недостаточно замеров.'));return;}
      body.append(el('p','rank-analysis-note',`${date(r.start)} — ${date(r.end)} МСК · ${duration(r.end-r.start)}`));
      if(!preview){
        const headline=el('div','rank-history-summary rank-events-total'),total=el('div'),newVideos=el('div');
        total.append(
          el('small','',isTikTok?'Изменение просмотров по замеренным роликам':'Изменение общих просмотров'),
          el('strong',r.totalChange<0?'rank-metric-negative':'',r.totalChange===null?'—':signed(r.totalChange)),
          el('small','',r.totalChange===null?'Нет данных о просмотрах в одном из замеров.':`${fmt(r.previousTotal)} → ${fmt(r.total)} просмотров`)
        );
        newVideos.append(el('small','','Новых публикаций'),el('strong','',fmt(r.newCount)));
        headline.append(total,newVideos);body.append(headline);
        const details=el('details','rank-events-details'),metrics=el('div','rank-history-summary rank-events-kpis');
        details.append(el('summary','','Детали расчёта'),el('p','rank-analysis-note','Сравниваются суммы просмотров в начале и в конце периода. На разницу влияют и изменения состава роликов в замерах.'));
        for(const [label,value,negative] of [
          ['Прирост сопоставимых роликов',r.coverage?signed(r.growth):'—',r.growth<0],
          ['Роликов в обоих замерах',fmt(r.coverage)]
        ]){
          const item=el('div');item.append(el('small','',label),el('strong',negative?'rank-metric-negative':'',value));metrics.append(item);
        }
        details.append(metrics);body.append(details);
      }
      const content=el('div','rank-events-body');
      if(!preview){
        const views=el('div','rank-events-period'),buttons=new Map();
        views.setAttribute('role','group');views.setAttribute('aria-label','Режим просмотра');
        for(const [value,label] of [['events','Заметные события'],['contributions','Вклад роликов']]){
          const button=el('button','outline',label);button.type='button';
          button.addEventListener('click',()=>{view=value;drawContent();});
          buttons.set(value,button);views.append(button);
        }
        body.append(views);
        function drawContent(){
          for(const [value,button] of buttons)button.setAttribute('aria-pressed',String(view===value));
          content.replaceChildren();
          if(view==='contributions')renderContributions(content,r);
          else renderEvents(content,r);
        }
        drawContent();
      }else renderEvents(content,r);
      body.append(content);
    }
    function describeContribution(contribution){
      const {id,before,after}=contribution,video=byId.get(id),encodedId=encodeURIComponent(id);
      return {...contribution,
        name:video?.title||`Ролик ${id}`,
        publishedAt:video?.publishedAt,
        source:sourceModel?.describe(id),
        authorName:video?.authorName||video?.channelTitle,
        authorUrl:video?authorHref?.(video):null,
        url:video?.url||(!isTikTok?`https://www.youtube.com/shorts/${encodedId}`:null),
        thumbnail:video?.thumbnail||(!isTikTok?`https://i.ytimg.com/vi/${encodedId}/hqdefault.jpg`:null),
        status:before===null?'Появился в замере':after===null?'Выбыл из замера':''
      };
    }
    function renderContributions(content,r){
      if(r.totalChange===null){content.append(el('p','rank-empty','Для сравнения нужны просмотры в обоих замерах.'));return;}
      if(!r.contributions.length){content.append(el('p','rank-empty','Просмотры по роликам не изменились.'));return;}
      const rows=r.contributions.map(describeContribution);
      const sum=rows=>rows.reduce((total,row)=>total+row.change,0);
      const toolbar=el('div','rank-contributions-toolbar'),download=el('button','outline','Скачать CSV');
      const age=catalog.createAgeFilter(document,contributionAge),summary=el('p','rank-analysis-note'),results=el('div','rank-events-body');
      const source=sourceModel?.createFilter(document,rows.map(row=>row.id),contributionSource);
      summary.setAttribute('role','status');
      let exportRows=[];
      download.type='button';
      download.addEventListener('click',()=>{
        const csvRows=exportRows.map(row=>({...row,thumbnail:row.thumbnail?new URL(row.thumbnail,document.baseURI).href:null}));
        const csv=contributionsCsv(r,csvRows,{project:project?.title,platform:isTikTok?'TikTok':'YouTube',includeSource:Boolean(sourceModel)});
        const url=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
        const stamp=time=>new Date(time).toISOString().slice(0,16).replace(':','-')+'Z';
        const file=el('a');file.href=url;
        file.download=`vklad-rolikov-${project?.id||'remixes'}-${isTikTok?'tiktok':'youtube'}-${stamp(r.start)}--${stamp(r.end)}.csv`;
        file.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
      toolbar.append(age.label);
      if(source)toolbar.append(source.label);
      toolbar.append(summary,download);
      content.append(toolbar,results);
      function drawRows(){
        const selected=rows.filter(row=>catalog.matchesAge(row.publishedAt,r.end,contributionAge)&&(!sourceModel||sourceModel.matches(row.id,contributionSource)));
        const positive=selected.filter(row=>row.change>0),negative=selected.filter(row=>row.change<0);
        exportRows=[...negative,...positive];
        download.disabled=!exportRows.length;
        const totalLabel=contributionAge==='all'&&contributionSource==='all'?'Итого':'Итого по фильтру';
        summary.textContent=`Отрицательный вклад ${signed(sum(negative))} · Положительный вклад ${signed(sum(positive))} · ${totalLabel} ${signed(sum(selected))}`;
        results.replaceChildren();
        for(const [label,groupRows] of [['Отрицательный вклад',negative],['Положительный вклад',positive]]){
          if(!groupRows.length)continue;
          const group=el('section','rank-contributions'),list=el('ul','rank-contributions-list');
          group.append(el('h3','',label),list);results.append(group);
          for(const {name,authorName,authorUrl,url,thumbnail,status,before,after,change,source} of groupRows){
            const row=el('li','rank-contribution'),copy=el('div','rank-contribution-copy');
            const title=el(url?'a':'span','',name);
            if(url){title.href=url;title.target='_blank';title.rel='noopener noreferrer';}
            const preview=videoPreview(thumbnail,url,'rank-contribution-thumb');
            if(preview)row.append(preview);
            const detail=status||`${fmt(before)} → ${fmt(after)}`;
            copy.append(title);appendAuthor(copy,authorName,authorUrl);copy.append(el('small','',detail));
            if(source)copy.append(el('small','',source.evidence?`Сниппет от ${source.title} · ${source.evidence.toLocaleLowerCase('ru')}`:source.title));
            row.append(copy,el('strong',change<0?'rank-metric-negative':'',signed(change)));list.append(row);
          }
        }
        if(!selected.length)results.append(el('p','rank-empty','За этот период нет роликов по выбранным фильтрам с изменением просмотров.'));
      }
      age.select.addEventListener('change',()=>{contributionAge=age.select.value;drawRows();});
      source?.select.addEventListener('change',()=>{contributionSource=source.select.value;drawRows();});
      drawRows();
    }
    function renderEvents(content,r){
      if(!r.events.length){content.append(el('p','rank-empty','Заметных событий не обнаружено.'));return;}
      const list=el('div','rank-events-list');content.append(list);
      const add=e=>list.append(createCard(e,showHistory,authorHref));
      const limit=preview?3:12;const visible=preview?r.events.filter((e,i,all)=>!e.video||all.findIndex(other=>other.video?.id===e.video.id)===i):r.events;visible.slice(0,limit).forEach(add);
      if(!preview&&r.events.length>limit){const more=el('button','outline',`Показать ещё (${r.events.length-limit})`);more.type='button';more.addEventListener('click',()=>{r.events.slice(limit).forEach(add);more.remove();});content.append(more);}
    }
    if(!preview){
      for(const [value,label] of periods){
        const button=el('button','outline',label);
        button.type='button';
        button.value=value;
        button.addEventListener('click',()=>{
          root.RemixUX?.event('remix_events_period',{period:value});
          draw(value);
        });
        toolbar.append(button);
      }
      select.addEventListener('change',()=>draw('history'));
      older.addEventListener('click',()=>{select.selectedIndex++;draw('history');});
      newer.addEventListener('click',()=>{select.selectedIndex--;draw('history');});
    }
    draw(preview?'latest':'history');
    if(preview){const more=el('button','outline','Все события →');more.type='button';more.addEventListener('click',onOpen);container.append(more);}
  }
  const api={collect,updates,collectUpdate,contributionsCsv,createCard,render};if(typeof module==='object'&&module.exports)module.exports=api;else root.RemixEvents=api;
})(globalThis);
