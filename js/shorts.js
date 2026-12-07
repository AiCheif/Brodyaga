(() => {
  const el=id=>document.getElementById(id), fmt=n=>n==null?'—':Number(n).toLocaleString('ru-RU');
  let videos=[], studies=new Map(), events=[], updatedAt=null, eventDataReady=false, platform='youtube', activeTab='events', loaded=false;
  const categories={cover:'Каверы',translation:'Переводы',original:'Авторские',personal:'Личное',unknown:'Без категории'};
  const cell=(tr,value)=>{const td=document.createElement('td');td.textContent=value;tr.append(td);return td;};
  const player=el('shorts-player'), isVk=()=>platform==='vk';
  const videoUrl=id=>isVk()?`https://vkvideo.ru/@nikamoiseevaa/clip${id}`:`https://www.youtube.com/shorts/${id}`;
  const platformName=()=>isVk()?'ВК':'YouTube';
  const viewsFmt=(n,approximate=isVk())=>numeric(n)?(approximate?'≈ ':'')+fmt(n):'—';
  const metrics=()=>[['views','Просмотры'],['views24h','24 ч'],['views168h','7 дней'],['likes','Лайки'],['comment_count','Комментарии'],...(isVk()?[['shares','Репосты']]:[])];
  const metricValue=(v,key)=>key.startsWith('views')?viewsFmt(v[key],key==='views'?Boolean(v.approximate):isVk()):fmt(v[key]);
  function openPlayer(v){if(!(isVk()?/^-?\d+_\d+$/:/^[A-Za-z0-9_-]{11}$/).test(v.id))return;el('shorts-player-title').textContent=v.title;const external=el('shorts-player-link');external.href=videoUrl(v.id);external.textContent=`Открыть на ${platformName()} ↗`;const stats=el('shorts-player-stats');stats.replaceChildren();for(const [key,label] of metrics()){const item=document.createElement('div'),caption=document.createElement('span'),value=document.createElement('strong');caption.textContent=label;value.textContent=metricValue(v,key);item.append(caption,value);stats.append(item);}const frame=el('shorts-player-frame');frame.replaceChildren();
    if(isVk()){const a=document.createElement('a');a.href=external.href;a.target='_blank';a.rel='noopener noreferrer';a.className='shorts-player-external';a.textContent='▶ Смотреть клип в ВК';frame.append(a);}
    else {const iframe=document.createElement('iframe');iframe.src=`https://www.youtube-nocookie.com/embed/${v.id}?autoplay=1&playsinline=1&rel=0`;iframe.title=v.title;iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;iframe.referrerPolicy='strict-origin-when-cross-origin';frame.append(iframe);}if(!player.open)player.showModal();}
  player.addEventListener('close',()=>el('shorts-player-frame').replaceChildren());
  function thumbnail(v){const button=document.createElement('button'),icon=document.createElement('span');button.type='button';button.className='shorts-thumb';button.setAttribute('aria-label',`Воспроизвести: ${v.title}`);if(!isVk()){const img=document.createElement('img');img.alt='';img.loading='lazy';img.decoding='async';img.src=`https://i.ytimg.com/vi/${v.id}/oar2.jpg`;img.addEventListener('error',()=>{img.src=`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;},{once:true});button.append(img);}else button.classList.add('shorts-thumb-placeholder');icon.textContent='▶';button.append(icon);button.addEventListener('click',()=>openPlayer(v));return button;}
  const eventLabels={publication:'Новая публикация',discovered:'Обнаружен ранее неизвестный ролик',milestone:'Достигнута отметка',surge:'Всплеск просмотров',reactivation:'Повторный рост',slowdown:'Замедление'};
  const numeric=n=>typeof n==='number'&&Number.isFinite(n);
  const ageBand=v=>{const h=(Date.parse(updatedAt)-Date.parse(v.publishedAt))/3600000;return !Number.isFinite(h)||h<0?'Неизвестно':h<=24?'До суток':h<=168?'1–7 дней':h<=720?'7–30 дней':'Старше 30 дней';};
  function aggregate(rows,key){const known=rows.filter(v=>numeric(v[key]));return {count:rows.length,known:known.length,total:known.length?known.reduce((sum,v)=>sum+v[key],0):null};}
  function renderAnalysis(){
    const cards=el('analysis-totals');cards.replaceChildren();
    for(const [h,label] of [[1,'За час'],[24,'За сутки'],[168,'За 7 дней']]){const a=aggregate(videos,`views${h}h`), card=document.createElement('div'), title=document.createElement('span'), value=document.createElement('strong'), coverage=document.createElement('small');title.textContent=label;value.textContent=a.total==null?'—':(isVk()?'≈ ':'')+(a.total>0?'+':'')+fmt(a.total);coverage.textContent=`Замеры: ${a.known}/${a.count}`;card.append(title,value,coverage);cards.append(card);}
    const key=`views${el('analysis-period').value}h`, total=aggregate(videos,key);
    el('analysis-status').textContent=total.known?`Прирост по ${total.known} из ${total.count} роликов. Доля рассчитана по доступным замерам; отрицательные изменения могут быть коррекцией счётчика.`:'Для выбранного периода пока недостаточно замеров.';
    function group(target,labels,selector){const tbody=el(target);tbody.replaceChildren();for(const [id,label] of labels){const a=aggregate(videos.filter(v=>selector(v)===id),key);if(!a.count)continue;const tr=document.createElement('tr');for(const value of [label,viewsFmt(a.total),a.total!=null&&a.total>=0&&total.total>0?`${(100*a.total/total.total).toFixed(1)}%`:'—',`${a.known}/${a.count}`])cell(tr,value);tbody.append(tr);}}
    group('growth-groups',Object.entries(categories),v=>v.type??'unknown');group('growth-ages',['До суток','1–7 дней','7–30 дней','Старше 30 дней','Неизвестно'].map(x=>[x,x]),ageBand);
    const leaders=el('growth-leaders');leaders.replaceChildren();const ranked=videos.filter(v=>numeric(v[key])&&v[key]>0).sort((a,b)=>b[key]-a[key]).slice(0,10);
    if(!ranked.length){leaders.textContent='Пока нет положительного прироста с доступными замерами.';return;}
    for(const v of ranked){const article=document.createElement('article');article.className='shorts-event';const score=document.createElement('strong');score.textContent=`${isVk()?'≈ ':''}+${fmt(v[key])} просмотров`;const type=document.createElement('span');type.textContent=categories[v.type??'unknown'];const link=document.createElement('a');link.textContent=v.title;link.href=videoUrl(v.id);link.target='_blank';link.rel='noopener noreferrer';article.append(score,type,link);leaders.append(article);}
  }
  function renderResearch(){const age=el('research-age').value,tbody=el('research-groups');tbody.replaceChildren();let total=0;const dated=videos.filter(v=>Number.isFinite(Date.parse(v.publishedAt))).length;for(const [type,label] of Object.entries(categories)){const list=videos.filter(v=>(v.type??'unknown')===type),eligible=list.filter(v=>Date.parse(updatedAt)-Date.parse(v.publishedAt)>=Number(age)*3600000),values=eligible.map(v=>studies.get(v.id)?.checkpoints?.[age]?.views).filter(numeric).sort((a,b)=>a-b);if(!list.length)continue;total+=values.length;const n=values.length,median=n?(values[Math.floor((n-1)/2)]+values[Math.floor(n/2)])/2:null;const tr=document.createElement('tr');for(const value of [label,dated?`${n}/${eligible.length}`:'—',viewsFmt(median==null?null:Math.round(median)),viewsFmt(n?Math.round(values.reduce((a,b)=>a+b,0)/n):null)])cell(tr,value);tbody.append(tr);}el('research-status').textContent=!dated?'Даты публикации пока неизвестны. Сравнение по возрасту станет доступно после их сбора.':total?`Доступно замеров: ${total}. Малые выборки не позволяют делать уверенные выводы.`:'Исторических замеров в этом возрасте пока нет.';}
  function trendChart(details,trend){if(!Array.isArray(trend)||trend.length<2)return;const points=trend.map(([t,v])=>[Date.parse(t),v]).filter(([t,v])=>numeric(t)&&numeric(v));if(points.length<2)return;const first=points[0],last=points.at(-1),min=Math.min(...points.map(p=>p[1])),max=Math.max(...points.map(p=>p[1]));if(last[0]===first[0])return;const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 300 88');svg.setAttribute('class','shorts-chart');svg.setAttribute('role','img');svg.setAttribute('aria-label',`Динамика просмотров от ${viewsFmt(first[1])} до ${viewsFmt(last[1])}`);const line=document.createElementNS(svg.namespaceURI,'polyline');line.setAttribute('points',points.map(([t,v])=>`${5+290*(t-first[0])/(last[0]-first[0])},${83-78*(v-min)/(max-min||1)}`).join(' '));svg.append(line);const caption=document.createElement('p');caption.className='shorts-muted';caption.textContent=`Наблюдаемые просмотры: ${viewsFmt(first[1])} → ${viewsFmt(last[1])} (${points.length} замеров)`;details.append(svg,caption);}
  function renderEvents(){
    const list=el('event-list');list.replaceChildren();
    if(!eventDataReady){el('event-status').textContent='История событий пока недоступна.';return;}
    const start=Date.parse(updatedAt)-Number(el('event-period').value)*3600000, type=el('event-type').value;
    const selected=events.filter(e=>Date.parse(e.at)>=start&&(!type||e.kind===type));
    el('event-status').textContent=selected.length?`Событий: ${selected.length}. Время — МСК.`:'За выбранный период событий нет. Для оценки темпа нужны последовательные часовые замеры.';
    const byId=new Map(videos.map(v=>[v.id,v]));
    for(const e of selected){
      const article=document.createElement('article');article.className='shorts-event';
      const heading=document.createElement('strong');heading.textContent=eventLabels[e.kind]??e.kind;
      const time=document.createElement('time');time.dateTime=e.at;time.textContent=new Date(e.at).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'});
      const title=document.createElement('a');title.href=videoUrl(e.videoId);title.target='_blank';title.rel='noopener noreferrer';title.textContent=byId.get(e.videoId)?.title??e.videoId;
      const detail=document.createElement('p');
      if(e.kind==='milestone')detail.textContent=`${fmt(e.threshold)} просмотров · обнаружено при замере (${viewsFmt(e.views)} всего)`;
      else if(e.rate!=null)detail.textContent=`${viewsFmt(Math.round(e.previousRate))} → ${viewsFmt(Math.round(e.rate))} просмотров/час · +${viewsFmt(e.delta)} за ${e.elapsedHours.toFixed(1)} ч`;
      else detail.textContent=categories[byId.get(e.videoId)?.type??'unknown']??'';
      article.append(heading,time,title,detail);list.append(article);
    }
  }
  function render(){
    const type=el('type').value, key=el('sort').value;
    const score=v=>key==='publishedAt'?Date.parse(v.publishedAt):key==='order'?-v.order:v[key];
    const rows=videos.filter(v=>!type||(v.type??'unknown')===type).sort((a,b)=>{const x=score(a),y=score(b);return numeric(x)&&numeric(y)?y-x:numeric(x)?-1:numeric(y)?1:0;});
    el('videos').replaceChildren(...rows.map(v=>{
      const tr=document.createElement('tr'), title=document.createElement('td'), a=document.createElement('a');
      a.href=videoUrl(v.id);a.target='_blank';a.rel='noopener noreferrer';a.textContent=v.title;const info=document.createElement('div'),text=document.createElement('div');info.className='shorts-video-info';text.className='shorts-video-text';text.append(a);const meta=document.createElement('div');meta.className='shorts-muted';meta.textContent=categories[v.type??'unknown']??v.type;text.append(meta);info.append(thumbnail(v),text);title.append(info);tr.append(title);
      const details=document.createElement('details'), summary=document.createElement('summary');summary.textContent=Number.isFinite(Date.parse(v.publishedAt))?new Date(v.publishedAt).toLocaleDateString('ru-RU')+' · История':'История замеров · дата неизвестна';details.append(summary);
      const study=studies.get(v.id);trendChart(details,study?.trend);if((study?.trend?.length??0)<2){const p=document.createElement('p');p.textContent=study?.trend?.length?`Один замер: ${viewsFmt(study.trend[0][1])} просмотров.`:'История пока недоступна.';details.append(p);}if(Number.isFinite(Date.parse(v.publishedAt)))for(const [h,point] of Object.entries(study?.checkpoints??{})){const p=document.createElement('div');p.textContent=`${h} ч: ${viewsFmt(point?.views)}${point?' (возраст '+point.ageHours.toFixed(1)+' ч)':''}`;details.append(p);}text.append(details);
      for(const [key,label] of metrics())cell(tr,metricValue(v,key)).dataset.label=label;
      return tr;
    }));
  }
  el('type').addEventListener('change',render);el('sort').addEventListener('change',render);
  el('event-period').addEventListener('change',renderEvents);el('event-type').addEventListener('change',renderEvents);
  el('analysis-period').addEventListener('change',renderAnalysis);el('research-age').addEventListener('change',renderResearch);
  function selectTab(name){const buttons=[...document.querySelectorAll('[data-shorts-tab]')];if(!buttons.some(b=>b.dataset.shortsTab===name))name='events';activeTab=name;for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.shortsTab===name));for(const p of document.querySelectorAll('[data-shorts-panel]'))p.hidden=!loaded||p.dataset.shortsPanel!==name;if(!loaded)return;if(name==='videos')render();if(name==='analysis')renderAnalysis();if(name==='research')renderResearch();if(name==='events')renderEvents();}
  for(const button of document.querySelectorAll('[data-shorts-tab]'))button.addEventListener('click',()=>selectTab(button.dataset.shortsTab));
  const get=path=>fetch(path,{cache:'no-store'}).then(r=>{if(!r.ok)throw Error();return r.json();});
  const cache=new Map();
  function load(name){if(!cache.has(name)){const folder=name==='vk'?'vk-shorts':'shorts';cache.set(name,Promise.all([get(`Data/${folder}/catalog.json`),get(`Data/${folder}/studies.json`).catch(()=>null)]).catch(error=>{cache.delete(name);throw error;}));}return cache.get(name);}
  const panel=document.querySelector('.shorts-section'),heading=panel.querySelector('.brodyaga-title'),shared=document.createElement('div'),comparison=document.createElement('div'),nav=document.createElement('nav');
  while(heading.nextElementSibling)shared.append(heading.nextElementSibling);
  nav.className='shorts-tabs shorts-platform-tabs';nav.setAttribute('aria-label','Платформа');panel.append(nav,shared,comparison);
  const note=document.createElement('p');note.className='shorts-muted';el('status').nextElementSibling.after(note);
  const preferences=new Map();let request=0;
  for(const [name,label] of [['youtube','YouTube'],['vk','ВК'],['comparison','Сравнение']]){const b=document.createElement('button');b.type='button';b.className='outline';b.textContent=label;b.dataset.platform=name;b.addEventListener('click',()=>selectPlatform(name));nav.append(b);}
  function configureCatalog(){const sort=el('sort'),prev=preferences.get(platform);sort.replaceChildren();for(const [value,text] of [[isVk()?'order':'publishedAt',isVk()?'Порядок в ВК':'По дате'],['views','По просмотрам'],['views24h','Прирост за сутки'],['views168h','Прирост за неделю'],['likes','По лайкам'],['comment_count','По комментариям'],...(isVk()?[['shares','По репостам']]:[])]){const opt=document.createElement('option');opt.value=value;opt.textContent=text;sort.append(opt);}if(prev){sort.value=prev.sort;el('type').value=prev.type;}else el('type').value='';
    const header=el('videos').closest('table').tHead.rows[0];header.replaceChildren();for(const label of ['Ролик',...metrics().map(m=>m[1])]){const th=document.createElement('th');th.textContent=label;header.append(th);}}
  function applyData(data,study){const valid=study?.updatedAt===data.updatedAt;studies=new Map((valid?study.videos??[]:[]).map(v=>[v.id,v]));videos=data.videos.map(v=>({...v,...studies.get(v.id),comment_count:isVk()?v.comments:v.comment_count}));updatedAt=data.updatedAt;eventDataReady=valid&&Array.isArray(study.events);events=eventDataReady?study.events:[];
    el('status').textContent=`Обновлено: ${new Date(updatedAt).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})} МСК${data.discovery?.status==='failed'?' · обнаружение новых роликов недоступно':''}`;
    note.textContent=isVk()?`Счётчики ВК могут быть округлены. Лайки: ${videos.filter(v=>numeric(v.likes)).length}/${videos.length}, комментарии: ${videos.filter(v=>numeric(v.comment_count)).length}/${videos.length}, репосты: ${videos.filter(v=>numeric(v.shares)).length}/${videos.length}. Недоступные значения обозначены прочерком. Даты публикации могут отсутствовать.`:'';
    note.hidden=!isVk();el('count').textContent=fmt(videos.length);for(const key of ['views','likes']){const a=aggregate(videos,key);el(key).textContent=key==='views'?viewsFmt(a.total):fmt(a.total);}
    el('history-status').textContent=valid?`Снимков истории: ${study.snapshots}`:'История пока недоступна.';const groups=el('groups');groups.replaceChildren();for(const [type,label] of Object.entries(categories)){const list=videos.filter(v=>(v.type??'unknown')===type);if(!list.length)continue;const a=aggregate(list,'views'),tr=document.createElement('tr');for(const value of [label,fmt(list.length),viewsFmt(a.total),viewsFmt(a.known?Math.round(a.total/a.known):null)])cell(tr,value);groups.append(tr);}
    configureCatalog();window.BrodyagaShortsLabels?.init(videos,updatedAt,thumbnail,platform);loaded=true;selectTab(activeTab);
  }
  async function selectPlatform(name){if(platform!=='comparison'&&loaded)preferences.set(platform,{type:el('type').value,sort:el('sort').value});if(player.open)player.close();const token=++request;platform=name;loaded=false;for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.platform===name));heading.querySelector('.eyebrow').textContent=(name==='comparison'?'YouTube / ВК':platformName())+' · Ника Моисеева';heading.querySelector('p').textContent=name==='comparison'?'Сравнение сопоставленных роликов':'Публичная статистика собственного канала';
    shared.hidden=name==='comparison';comparison.hidden=name!=='comparison';if(name==='comparison'){comparison.textContent='Загрузка…';try{const [[vk],[yt]]=await Promise.all([load('vk'),load('youtube')]);if(token===request)window.BrodyagaShortsComparison.render(comparison,vk,yt);}catch{if(token===request)comparison.textContent='Не удалось загрузить данные для сравнения.';}return;}
    el('status').textContent='Загрузка…';note.hidden=true;for(const id of ['count','views','likes'])el(id).textContent='—';selectTab(activeTab);
    try{const [data,study]=await load(name);if(token===request)applyData(data,study);}catch{if(token===request)el('status').textContent='Статистика пока не загружена. Попробуйте выбрать платформу снова.';}
  }
  selectPlatform('youtube');
})();
