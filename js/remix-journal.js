(function(root){
  const kinds={release:'Релиз',snippet:'Сниппет',stream:'Стрим',campaign:'Призыв / акция',website:'Сайт',measurement:'Методология / сбор',observation:'Наблюдение',other:'Другое'};
  const statuses={confirmed:'Зафиксировано',planned:'Запланировано',preliminary:'Предварительно',cancelled:'Отменено'};
  const validDay=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+'T00:00:00Z'))&&new Date(value+'T00:00:00Z').toISOString().slice(0,10)===value;
  const text=(v,max,required=false)=>{if(v==null&&!required)return '';if(typeof v!=='string'||v.length>max||required&&!v.trim())throw Error('Некорректное текстовое поле');return v.trim();};
  function normalize(data){if(data?.schemaVersion!==1||!Array.isArray(data.entries))throw Error('Неверный формат журнала');const seen=new Set(),entries=[];for(const e of data.entries){if(!e||typeof e!=='object'||!/^[-a-z0-9]{3,100}$/.test(e.id)||seen.has(e.id))throw Error('Некорректный или повторяющийся ID события');seen.add(e.id);if(!validDay(e.date)||e.time!=null&&e.time!==''&&!/^([01]\d|2[0-3]):[0-5]\d$/.test(e.time))throw Error('Некорректная дата или время');if(!Object.hasOwn(kinds,e.kind)||!Object.hasOwn(statuses,e.status))throw Error('Некорректный тип или статус');if(e.projectId!==null&&(typeof e.projectId!=='string'||!/^[-a-z0-9]+$/.test(e.projectId)))throw Error('Некорректный проект');if(typeof e.updatedAt!=='string'||!Number.isFinite(Date.parse(e.updatedAt)))throw Error('Некорректная дата изменения');const sourceUrl=text(e.sourceUrl,1500);if(sourceUrl){let u;try{u=new URL(sourceUrl);}catch{throw Error('Некорректная ссылка');}if(!['http:','https:'].includes(u.protocol)||u.username||u.password)throw Error('Допустимы только обычные HTTP(S) ссылки');}entries.push({id:e.id,projectId:e.projectId,date:e.date,time:e.time||null,kind:e.kind,status:e.status,title:text(e.title,160,true),description:text(e.description,3000),sourceLabel:text(e.sourceLabel,300),sourceUrl:sourceUrl||null,updatedAt:e.updatedAt});}return {schemaVersion:1,entries};}
  function merge(published,local){const map=new Map(published.map(e=>[e.id,e]));for(const e of local){const old=map.get(e.id);if(!old||Date.parse(e.updatedAt)>=Date.parse(old.updatedAt))map.set(e.id,e);}return [...map.values()].sort((a,b)=>b.date.localeCompare(a.date)||String(b.time||'').localeCompare(String(a.time||''))||a.id.localeCompare(b.id));}
  const forProject=(entries,projectId)=>entries.filter(e=>e.projectId===null||e.projectId===projectId);
  function related(entries,projectId,boundary,radius=2){if(!validDay(boundary))return [];const t=Date.parse(boundary+'T00:00:00Z');return forProject(entries,projectId).filter(e=>e.status==='confirmed'&&e.kind!=='observation'&&Math.abs(Date.parse(e.date+'T00:00:00Z')-t)<=radius*86400000).sort((a,b)=>a.date.localeCompare(b.date)||String(a.time||'').localeCompare(String(b.time||'')));}
  const api={normalize,merge,forProject,related,kinds,statuses,validDay};
  if(typeof module==='object'&&module.exports){module.exports=api;return;}
  const storeKey='brodyaga-remix-journal-v1',el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;};
  const journalKinds={...kinds,daily:'Снимок за сутки'};
  const fmt=new Intl.NumberFormat('ru-RU'),dateTime=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',dateStyle:'short',timeStyle:'short'});
  const signed=n=>(n>0?'+':'')+fmt.format(n);
  const videoId=id=>typeof id==='string'&&/^[\w-]{11}$/.test(id);
  function videoLink(id,name){
    const node=el(videoId(id)?'a':'span','',name);
    if(videoId(id)){node.href=`https://www.youtube.com/shorts/${encodeURIComponent(id)}`;node.target='_blank';node.rel='noopener noreferrer';}
    return node;
  }
  async function loadDaily(){
    const response=await fetch('./Data/remixes/journal-daily.json',{cache:'no-cache'});
    if(!response.ok)throw Error('daily journal');
    const data=await response.json();
    if(data?.schemaVersion!==1||!Array.isArray(data.entries))throw Error('daily journal');
    return data.entries.filter(entry=>entry&&/^[-a-z0-9]+$/.test(entry.projectId)&&validDay(entry.date)&&
      entry.id===`daily-${entry.projectId}-${entry.date}`&&Number.isFinite(Date.parse(entry.start))&&Date.parse(entry.end)>Date.parse(entry.start)&&
      Number.isSafeInteger(entry.totalChange)&&[entry.newCount,entry.videoCount,entry.eventCount].every(n=>Number.isSafeInteger(n)&&n>=0))
      .map(entry=>({...entry,kind:'daily',status:'confirmed',title:'Снимок событий YouTube за 24 часа',updatedAt:entry.end}));
  }
  function dailyCard(copy,entry){
    copy.append(el('p','',`${signed(entry.totalChange)} просмотров · Новых публикаций: ${fmt.format(entry.newCount)}`),
      el('small','rank-journal-source',`${dateTime.format(new Date(entry.start))} — ${dateTime.format(new Date(entry.end))} МСК`));
    const box=el('details','rank-journal-snapshot'),body=el('div','rank-journal-snapshot-body');
    box.append(el('summary','','Посмотреть ролики и события'),body);copy.append(box);
    let loading=false,loaded=false;
    box.addEventListener('toggle',async()=>{
      if(!box.open||loading||loaded)return;
      loading=true;body.textContent='Загрузка снимка…';
      try{
        const response=await fetch(`./Data/remixes/journal-daily/${entry.projectId}/${entry.date}.json`);
        if(!response.ok)throw Error('daily snapshot');
        const snapshot=await response.json();
        if(snapshot?.schemaVersion!==1||snapshot.id!==entry.id||!Array.isArray(snapshot.events)||!Array.isArray(snapshot.contributions))throw Error('daily snapshot');
        body.replaceChildren();
        if(snapshot.events.length){
          const events=el('ul','rank-journal-context-list');
          for(const event of snapshot.events){
            const li=el('li','',`${event.label}: ${event.detail}`);
            if(videoId(event.id))li.append(' ',videoLink(event.id,snapshot.videos?.[event.id]?.title||'Открыть ролик'));
            events.append(li);
          }
          body.append(el('h4','','Заметные события'),events);
        }
        if(snapshot.contributions.length){
          const rows=el('ul','rank-contributions-list');
          const contributions=[...snapshot.contributions.filter(row=>row.change<0),...snapshot.contributions.filter(row=>row.change>0)];
          for(const {id,change,before,after} of contributions){
            const video=snapshot.videos?.[id],row=el('li','rank-contribution'),text=el('div','rank-contribution-copy');
            text.append(videoLink(id,video?.title||`Ролик ${id}`));
            if(video?.author)text.append(el('small','',video.author));
            text.append(el('small','',before===null?'Появился в замере':after===null?'Выбыл из замера':`${fmt.format(before)} → ${fmt.format(after)}`));
            row.append(text,el('strong',change<0?'rank-metric-negative':'',signed(change)));rows.append(row);
          }
          body.append(el('h4','',`Вклад роликов (${fmt.format(entry.videoCount)})`),rows);
        }
        if(!body.children.length)body.textContent='Изменений по роликам за этот период нет.';
        loaded=true;
      }catch{body.textContent='Не удалось загрузить снимок. Сверните и откройте его снова.';}
      finally{loading=false;}
    });
  }
  const today=()=>new Intl.DateTimeFormat('sv-SE',{timeZone:'Europe/Moscow',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const dayText=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4);
  let published=[],local=[],loaded=null,publishedReady=false,storageReady=true,localRead=false;
  function entries(){return merge(published,local);}
  function saveLocal(){try{localStorage.setItem(storeKey,JSON.stringify({schemaVersion:1,entries:local}));storageReady=true;}catch{storageReady=false;}return storageReady;}
  async function load(){if(!localRead){localRead=true;try{const raw=localStorage.getItem(storeKey);if(raw)local=normalize(JSON.parse(raw)).entries;}catch{storageReady=false;}}if(!loaded)loaded=fetch('./Data/remixes/journal.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('journal');return r.json();}).then(r=>{published=normalize(r).entries;publishedReady=true;}).catch(()=>{publishedReady=false;loaded=null;});await loaded;return entries();}
  function exportFile(){if(!publishedReady)throw Error('Сначала загрузите опубликованный журнал, чтобы не потерять его записи.');const blob=new Blob([JSON.stringify({schemaVersion:1,entries:entries()},null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='journal.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function context(container,projectId,boundary){container.replaceChildren();if(!validDay(boundary))return;const found=related(entries(),projectId,boundary);container.append(el('strong','rank-journal-context-title','Журнал рядом с границей (±2 дня)'));if(!found.length){container.append(el('p','rank-analysis-note',publishedReady?'Подтверждённых записей рядом с этой датой пока нет.':'Журнал не загружен.'));return;}const list=el('ul','rank-journal-context-list');for(const e of found){const item=el('li','',`${dayText(e.date)} · ${kinds[e.kind]} — ${e.title}`);list.append(item);}const link=el('a','outline rank-journal-context-link','Открыть журнал ↗');link.href=`remixes.html?song=${encodeURIComponent(projectId)}&mode=journal&date=${encodeURIComponent(boundary)}`;container.append(list,link,el('p','rank-analysis-note','Временная близость событий не доказывает их влияние на просмотры. Наблюдения самой аналитики здесь не учитываются.'));}
  async function render(container,project){container.replaceChildren(el('h2','','Журнал проекта'),el('p','rank-analysis-note','Хронология событий проекта, наблюдений и ежедневных замеров. Все даты — московские; записи без времени не привязываются к конкретному часу. Это контекст для исследований, а не доказательство причин роста.'));const waiting=el('p','rank-analysis-note','Загрузка журнала…');container.append(waiting);const [,daily]=await Promise.all([load(),loadDaily().catch(()=>null)]);if(!container.contains(waiting))return;waiting.remove();if(!daily)container.append(el('p','rank-analysis-note','Ежедневные снимки недоступны.'));
    const toolbar=el('div','rank-journal-controls'),kindFilter=el('select'),statusFilter=el('select'),search=el('input');search.type='search';search.placeholder='Поиск по журналу';search.setAttribute('aria-label','Поиск по журналу');const labeled=(parent,label,node)=>{const w=el('label','rank-study-control',label);w.append(node);parent.append(w);return node;};const options=(node,values)=>{for(const [id,title] of Object.entries(values)){const o=el('option','',title);o.value=id;node.append(o);}return node;};labeled(toolbar,'Тип',options(kindFilter,{all:'Все типы',...journalKinds}));labeled(toolbar,'Статус',options(statusFilter,{all:'Все статусы',...statuses}));labeled(toolbar,'Поиск',search);container.append(toolbar);
    const localBox=el('details','rank-journal-editor'),summary=el('summary','','Добавить событие / управление журналом');localBox.append(summary,el('p','rank-analysis-note','Редактирование сохраняет записи только в этом браузере. Чтобы опубликовать изменения, экспортируйте journal.json и замените Data/remixes/journal.json в репозитории.'));const form=el('form','rank-journal-form'),inputs={};
    const input=(key,label,type='text',required=false)=>{const n=el('input');n.type=type;n.required=required;inputs[key]=n;labeled(form,label,n);return n;};const sel=(key,label,values)=>{const n=options(el('select'),values);inputs[key]=n;labeled(form,label,n);return n;};
    input('date','Дата (МСК)','date',true);input('time','Время (необязательно)','time');sel('kind','Тип события',kinds);sel('status','Статус',statuses);sel('scope','Проект',{current:project.title,all:'Все проекты'});const titleInput=input('title','Название','text',true);titleInput.maxLength=160;const description=el('textarea');description.maxLength=3000;description.rows=4;inputs.description=description;labeled(form,'Описание / что произошло',description).parentElement.classList.add('rank-journal-full');input('sourceLabel','Источник / основание').maxLength=300;input('sourceUrl','Ссылка на источник','url').maxLength=1500;const actions=el('div','rank-journal-actions rank-journal-full'),save=el('button','primary','Сохранить локально'),reset=el('button','outline','Новая запись'),exportBtn=el('button','outline','Экспорт JSON'),importBtn=el('button','outline','Импорт JSON'),file=el('input');save.type='submit';reset.type=exportBtn.type=importBtn.type='button';file.type='file';file.accept='.json,application/json';file.hidden=true;exportBtn.disabled=!publishedReady;actions.append(save,reset,exportBtn,importBtn,file);form.append(actions);localBox.append(form);container.append(localBox);const feedback=el('p','rank-journal-feedback');feedback.setAttribute('role','status');container.append(feedback);
    const list=el('div','rank-journal-list');container.append(list);let editing=null,boundary=new URLSearchParams(location.search).get('date');if(!validDay(boundary))boundary=null;
    function clear(){editing=null;form.reset();inputs.date.value=today();inputs.kind.value='campaign';inputs.status.value='confirmed';inputs.scope.value='current';save.textContent='Сохранить локально';}clear();
    function edit(e){editing=e.id;for(const key of ['date','time','kind','status','title','description','sourceLabel','sourceUrl'])inputs[key].value=e[key]||'';inputs.scope.value=e.projectId===null?'all':'current';save.textContent='Сохранить изменение';localBox.open=true;localBox.scrollIntoView({block:'start'});}
    function draw(){list.replaceChildren();const all=forProject(merge(entries(),daily||[]),project.id),q=search.value.trim().toLocaleLowerCase('ru'),t=boundary?Date.parse(boundary+'T00:00:00Z'):null,shown=all.filter(e=>(kindFilter.value==='all'||e.kind===kindFilter.value)&&(statusFilter.value==='all'||e.status===statusFilter.value)&&(!q||`${e.title} ${e.description||''} ${e.sourceLabel||''}`.toLocaleLowerCase('ru').includes(q))&&(t===null||Math.abs(Date.parse(e.date+'T00:00:00Z')-t)<=2*86400000));const count=el('div','rank-journal-count');count.append(el('span','',`Записей: ${shown.length} из ${all.length}`));if(boundary){const clearDate=el('button','outline',`±2 дня от ${dayText(boundary)} ×`);clearDate.type='button';clearDate.onclick=()=>{boundary=null;const u=new URL(location.href);u.searchParams.delete('date');history.replaceState(null,'',u);draw();};count.append(clearDate);}list.append(count);if(!shown.length){list.append(el('p','rank-empty','Нет записей по выбранным условиям.'));return;}for(const e of shown){const card=el('article','rank-journal-card'),head=el('div','rank-journal-meta'),copy=el('div','rank-journal-copy');head.append(el('time','',`${dayText(e.date)}${e.time?' · '+e.time+' МСК':''}`),el('span',`rank-journal-badge rank-journal-${e.status}`,statuses[e.status]),el('span','rank-journal-kind',journalKinds[e.kind]));if(e.projectId===null)head.append(el('span','rank-journal-kind','Все проекты'));if(local.some(x=>x.id===e.id&&x.updatedAt===e.updatedAt)&&!published.some(x=>x.id===e.id&&x.updatedAt===e.updatedAt))head.append(el('span','rank-journal-kind','Локальная запись'));copy.append(head,el('h3','',e.title));if(e.kind==='daily'){dailyCard(copy,e);card.append(copy);list.append(card);continue;}if(e.description)copy.append(el('p','',e.description));if(e.sourceLabel||e.sourceUrl){const source=el('small','rank-journal-source','Источник: ');if(e.sourceUrl){const a=el('a','',e.sourceLabel||'Открыть ↗');a.href=e.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';source.append(a);}else source.append(document.createTextNode(e.sourceLabel));copy.append(source);}const btn=el('button','outline rank-journal-edit','Редактировать локально');btn.type='button';btn.onclick=()=>edit(e);copy.append(btn);card.append(copy);list.append(card);}}
    for(const node of [kindFilter,statusFilter])node.addEventListener('change',draw);search.addEventListener('input',draw);reset.onclick=clear;form.onsubmit=e=>{e.preventDefault();try{const id=editing||'event-'+(root.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(36).slice(2,10)}`),entry=normalize({schemaVersion:1,entries:[{id,projectId:inputs.scope.value==='all'?null:project.id,date:inputs.date.value,time:inputs.time.value||null,kind:inputs.kind.value,status:inputs.status.value,title:inputs.title.value,description:inputs.description.value,sourceLabel:inputs.sourceLabel.value,sourceUrl:inputs.sourceUrl.value||null,updatedAt:new Date().toISOString()}]}).entries[0];local=merge(local,[entry]);feedback.textContent=saveLocal()?'Запись сохранена локально. Для публикации экспортируйте JSON.':'Запись в памяти, но браузер не смог сохранить её. Экспортируйте JSON до выхода.';clear();draw();}catch(err){feedback.textContent=err.message;}};exportBtn.onclick=()=>{try{exportFile();feedback.textContent='Журнал экспортирован.';}catch(err){feedback.textContent=err.message;}};importBtn.onclick=()=>file.click();file.onchange=async()=>{try{if(!file.files[0])return;const imported=normalize(JSON.parse(await file.files[0].text())).entries;local=merge(local,imported);feedback.textContent=saveLocal()?`Импортировано записей: ${imported.length}.`:'Импортировано в память. Экспортируйте JSON до выхода.';draw();}catch(err){feedback.textContent='Ошибка импорта: '+err.message;}finally{file.value='';}};if(!publishedReady)feedback.textContent='Опубликованный журнал не загрузился. Экспорт недоступен до успешной загрузки.';else if(!storageReady)feedback.textContent='Локальное сохранение недоступно.';draw();
  }
  root.RemixJournal={...api,load,entries,context,render};
})(globalThis);
