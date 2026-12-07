(() => {
  const panel=document.querySelector('.shorts-section'), title=panel.querySelector('.brodyaga-title');
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const fmt=n=>Number.isFinite(n)?n.toLocaleString('ru-RU'):'—';
  const estimate=v=>Number.isFinite(v.views)?(v.approximate?'≈ ':'')+fmt(v.views):'—';
  const date=t=>new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК';
  const categories={cover:'Каверы',translation:'Переводы',original:'Авторские',personal:'Личное',unknown:'Без категории'};
  const youtube=make('div');while(title.nextElementSibling)youtube.append(title.nextElementSibling);panel.append(youtube);
  const nav=make('nav',null,'shorts-tabs');nav.setAttribute('aria-label','Платформа');title.after(nav);
  const vk=make('div'), comparison=make('div');panel.append(vk,comparison);
  const modes=[['YouTube',youtube],['ВК',vk],['Сравнение',comparison]];
  let mode=0, loaded=false;
  modes.forEach(([label,body],i)=>{const b=make('button',label,'outline');b.type='button';b.onclick=()=>select(i);nav.append(b);});
  function select(i){mode=i;modes.forEach(([_,body],j)=>{body.hidden=j!==mode;nav.children[j].setAttribute('aria-pressed',String(j===mode));});title.querySelector('.eyebrow').textContent=['YouTube · Ника Моисеева','ВК · Ника Моисеева','YouTube / ВК · Ника Моисеева'][i];title.querySelector('p').textContent=i===2?'Сравнение сопоставленных роликов':'Публичная статистика собственного канала';if(i&&!loaded)load();}
  const get=p=>fetch(p,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error(p);return r.json();});
  function section(parent,name){const s=make('section');s.append(make('h2',name));parent.append(s);return s;}
  function table(parent,headers){const wrapper=make('div');wrapper.style.overflowX='auto';const t=make('table');t.style.width='100%';const head=t.createTHead().insertRow();headers.forEach(h=>head.append(make('th',h)));wrapper.append(t);parent.append(wrapper);return t.createTBody();}
  function row(body,values){const tr=body.insertRow();values.forEach(v=>{const td=tr.insertCell();if(v instanceof Node)td.append(v);else td.textContent=v;});}
  function link(v,platform,label){const a=make('a',label??v.title);a.href=platform==='vk'?`https://vkvideo.ru/@nikamoiseevaa/clip${v.id}`:`https://www.youtube.com/shorts/${v.id}`;a.target='_blank';a.rel='noopener noreferrer';return a;}
  function cards(parent,entries){const box=make('div',null,'shorts-analysis-grid');for(const [label,value] of entries){const card=make('div');card.append(make('span',label),make('strong',value));box.append(card);}parent.append(box);}
  function controls(parent,options){const box=make('div',null,'shorts-controls');parent.append(box);return options.map(([name,values])=>{const l=make('label',name),s=make('select');for(const [value,text] of values){const o=make('option',text);o.value=value;s.append(o);}l.append(s);box.append(l);return s;});}
  const types=[['','Все категории'],...Object.entries(categories)];
  const sum=vs=>vs.reduce((s,v)=>s+(v.views??0),0);
  function renderVk(data,study){vk.replaceChildren();const videos=data.videos;const stats=new Map((study?.updatedAt===data.updatedAt?study.videos:[]).map(v=>[v.id,v]));
    vk.append(make('p',`Замер: ${date(data.updatedAt)} · снимков: ${study?.snapshots??1}`));cards(vk,[['Клипов',fmt(videos.length)],['Просмотров','≈ '+fmt(sum(videos))],['С категорией',fmt(videos.filter(v=>v.type).length)]]);
    vk.append(make('p','Счётчики ВК могут быть округлены. Даты публикации, лайки и комментарии пока не собираются.','shorts-muted'));
    const analytics=section(vk,'Аналитика');cards(analytics,[1,24,168].map(h=>{const values=videos.map(v=>stats.get(v.id)?.[`views${h}h`]).filter(Number.isFinite);return [`Прирост за ${h} ч (${values.length}/${videos.length})`,values.length?'≈ '+fmt(values.reduce((a,b)=>a+b,0)):'—'];}));
    const groups=table(analytics,['Категория','Клипов','Просмотров','Среднее']);for(const [id,label] of Object.entries(categories)){const list=videos.filter(v=>(v.type??'unknown')===id),known=list.filter(v=>Number.isFinite(v.views));if(list.length)row(groups,[label,fmt(list.length),known.length?'≈ '+fmt(sum(known)):'—',known.length?'≈ '+fmt(Math.round(sum(known)/known.length)):'—']);}
    const events=section(vk,'События');const eventRows=study?.updatedAt===data.updatedAt?study.events??[]:[];if(!eventRows.length)events.append(make('p','Пока нет наблюдаемых событий. Для динамики нужны повторные замеры.'));else {const body=table(events,['Клип','Замер','Событие']);const byId=new Map(videos.map(v=>[v.id,v]));for(const e of eventRows){const v=byId.get(e.videoId);if(v)row(body,[link(v,'vk'),date(e.at),e.kind==='milestone'?`≈ ${fmt(e.threshold)} просмотров`:({surge:'Всплеск',slowdown:'Замедление',reactivation:'Повторный рост',publication:'Публикация',discovered:'Обнаружен'}[e.kind]??e.kind)]);}};
    const catalog=section(vk,'Ролики');const [category,sort]=controls(catalog,[['Категория',types],['Сортировка',[['views','По просмотрам'],['order','Порядок в ВК'],['views24h','Прирост за сутки']]]]);const body=table(catalog,['Клип','Категория','Просмотры','24 ч','7 дней']);
    function render(){body.replaceChildren();const key=sort.value;const metric=v=>key==='order'?-v.order:key==='views'?v.views:stats.get(v.id)?.[key];for(const v of videos.filter(v=>!category.value||(v.type??'unknown')===category.value).sort((a,b)=>(metric(b)??-Infinity)-(metric(a)??-Infinity))){const st=stats.get(v.id);const delta=h=>Number.isFinite(st?.[`views${h}h`])?'≈ '+fmt(st[`views${h}h`]):'—';row(body,[link(v,'vk'),categories[v.type??'unknown']??v.type,estimate(v),delta(24),delta(168)]);}}category.onchange=sort.onchange=render;render();
  }
  function renderComparison(data,yt){comparison.replaceChildren();const byId=new Map(yt.videos.map(v=>[v.id,v]));const pairs=data.videos.map(v=>({vk:v,yt:byId.get(v.youtubeId)})).filter(p=>p.yt&&Number.isFinite(p.vk.views)&&Number.isFinite(p.yt.views));
    comparison.append(make('p',`ВК: ${date(data.updatedAt)} · YouTube: ${date(yt.updatedAt)}`),make('p','Сопоставление по уникальным одинаковым заголовкам. Это накопленные просмотры, не сравнение одинакового возраста роликов; правила подсчёта платформ различаются.','shorts-muted'));
    cards(comparison,[['Пар с известными просмотрами',fmt(pairs.length)],['YouTube',fmt(sum(pairs.map(p=>p.yt)))],['ВК','≈ '+fmt(sum(pairs.map(p=>p.vk)))]]);
    const s=section(comparison,'Сопоставленные ролики');const [category,sort]=controls(s,[['Категория',types],['Сортировка',[['vk','По просмотрам ВК'],['yt','По просмотрам YouTube'],['ratio','По отношению ВК / YouTube']]]]);const body=table(s,['Ролик','YouTube','ВК','ВК / YouTube']);
    function render(){body.replaceChildren();const ratio=p=>p.yt.views>0?p.vk.views/p.yt.views:null;const score=p=>sort.value==='ratio'?ratio(p)??-1:p[sort.value].views;for(const p of pairs.filter(p=>!category.value||(p.vk.type??p.yt.type??'unknown')===category.value).sort((a,b)=>score(b)-score(a))){const name=make('div',p.vk.title);name.append(make('br'),link(p.yt,'yt','YouTube ↗'),document.createTextNode(' · '),link(p.vk,'vk','ВК ↗'));row(body,[name,fmt(p.yt.views),estimate(p.vk),ratio(p)==null?'—':'≈ '+ratio(p).toLocaleString('ru-RU',{maximumFractionDigits:2})+'×']);}}category.onchange=sort.onchange=render;render();
  }
  function load(){loaded=true;vk.textContent=comparison.textContent='Загрузка…';get('Data/vk-shorts/catalog.json').then(async data=>{const study=await get('Data/vk-shorts/studies.json').catch(()=>null);renderVk(data,study);try{renderComparison(data,await get('Data/shorts/catalog.json'));}catch{comparison.textContent='Не удалось загрузить YouTube для сравнения.';}}).catch(()=>{vk.textContent=comparison.textContent='Не удалось загрузить статистику ВК.';loaded=false;});}
  select(0);
})();
