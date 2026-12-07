(() => {
  const labels = { all: 'Все площадки', youtube: 'YouTube', tiktok: 'TikTok' };
  const $ = id => document.getElementById(id);
  const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
  const fmt = n => Number.isFinite(n) ? n.toLocaleString('ru-RU') : '—';
  const date = value => value && Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString('ru-RU', { timeZone: 'Europe/Moscow' }) : '—';
  const get = async path => { const r = await fetch('./' + path, { cache: 'no-cache' }); if (!r.ok) throw Error(path); return r.json(); };
  const link = (url, text) => { const a=el('a','outline',text); try { const u=new URL(url); if(u.protocol==='https:') a.href=u.href; } catch {} a.target='_blank'; a.rel='noopener noreferrer'; return a; };
  const sum = (rows, key) => { const known=rows.filter(v=>Number.isFinite(v.current?.[key])); return known.length ? known.reduce((n,v)=>n+v.current[key],0) : null; };
  function setup(project) {
    const url=new URL(location.href), requested=url.searchParams.get('platform'), platform=Object.hasOwn(labels,requested)?requested:'youtube';
    const nav=$('rank-platforms'); nav.hidden=false;
    for (const [id,label] of Object.entries(labels)) {
      const target=new URL(location.href); target.searchParams.set('song',project.id); target.searchParams.set('platform',id); target.searchParams.delete('scope');
      const a=el('a','outline',label); a.dataset.platform=id;a.href=target.href; if(id===platform)a.setAttribute('aria-current','page'); nav.append(a);
    }
    updateLinks();
    return platform;
  }
  function updateLinks(){
    const url=new URL(location.href),mode=url.searchParams.get('mode')||'events';
    for(const a of $('rank-platforms').querySelectorAll('a[data-platform]')){
      const target=new URL(a.href),platform=a.dataset.platform;target.search=url.search;target.searchParams.set('song',new URL(a.href).searchParams.get('song'));target.searchParams.set('platform',platform);target.searchParams.delete('scope');
      if(platform==='all'){target.searchParams.set('mode',['videos','authors','analysis'].includes(mode)?mode:mode==='updates'?'updates':'analysis');target.searchParams.delete('note');target.searchParams.delete('date');}
      else if(mode==='updates')target.searchParams.set('mode','events');
      a.href=target.href;
    }
    for(const a of $('rank-platform-scope').querySelectorAll('a[data-scope]')){const target=new URL(location.href);target.searchParams.set('scope',a.dataset.scope);a.href=target.href;}
  }
  function renderScope(project,scope,data){
    const nav=$('rank-platform-scope');nav.hidden=false;
    for(const [id,label,count] of [['ugc','Ремиксы зрителей',data.ugcCount],['own','Ролики Ники',data.ownCount]]){const a=el('a','outline',`${label} · ${fmt(count)}`);a.dataset.scope=id;if(scope===id)a.setAttribute('aria-current','page');nav.append(a);}
    updateLinks();
    const status=$('rank-platform-status');status.hidden=false;
    status.textContent='TikTok: ролики Ники и ремиксы зрителей учитываются раздельно. Прирост за период доступен только при наличии сопоставимых замеров.';
    if(['error','empty_warning'].includes(data.source.lastRunStatus))status.textContent+=' Последний сбор не дал подтверждённых данных.';
  }
  function rankTable(headers,records){
    const wrap=el('div','rank-history-table-wrap'),table=el('table','rank-history-table'),head=el('thead'),hr=el('tr'),body=el('tbody');
    for(const h of headers){const th=el('th','',h);th.scope='col';hr.append(th);}head.append(hr);table.append(head);
    for(const record of records){const row=el('tr');for(const value of record){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=value;row.append(td);}body.append(row);}table.append(body);wrap.append(table);return wrap;
  }
  function appendBatchHistory(root,track,history,scope){
    const rows=Object.values(track.videos||{}).filter(v=>v.platform==='tiktok'),batches=window.RemixSocialMetrics.updates(history,rows,scope);
    const section=el('details','rank-analysis-panel');section.append(el('summary','','Все показатели по обновлениям TikTok'),el('p','rank-analysis-note','Прирост рассчитан только по роликам с обоими последовательными замерами; впервые найденные ролики не включены в прирост.'));
    for(const b of batches){const card=el('section','social-platform-card');card.append(el('h3','',date(b.time)+' МСК'),el('p','',`${fmt(b.count)} роликов · ${fmt(b.accounts)} авторов · новых обнаружено: ${fmt(b.newVideos)} · не найдено: ${fmt(b.missing)}`));card.append(rankTable(['Показатель','Всего','Прирост','Сопоставлено'],[['views','Просмотры'],['likes','Лайки'],['comments','Комментарии'],['shares','Репосты'],['saves','Сохранения']].map(([key,label])=>[label,fmt(b.totals[key]),Number.isFinite(b.deltas[key])?(b.deltas[key]>0?'+':'')+fmt(b.deltas[key]):'—',fmt(b.coverage[key])])));section.append(card);}
    if(!batches.length)section.append(el('p','rank-empty','История пока недоступна.'));root.append(section);
  }
  function appendSoundComparison(root,project,videos,scope){
    const section=el('section','rank-analysis-panel');section.append(el('h3','', 'Сниппеты TikTok'),el('p','rank-analysis-note','Звуки опубликованы в разное время. Суммарные просмотры не показывают преимущество одного сниппета над другим.'));
    const metrics=window.RemixSocialMetrics,rows=videos.map(v=>({author:{id:v.channelId},current:v,soundId:v.soundId}));
    section.append(rankTable(['Сниппет','Роликов','Просмотров','Медиана','Лайков','Репостов','Сохранений'],(project.social.sounds||[]).map(s=>{const a=metrics.summarize(rows.filter(v=>v.soundId===s.id));return [link(s.url,s.title+' ↗'),...['count','views','median','likes','shares','saves'].map(k=>fmt(a[k]))];})));
    const unknown=rows.filter(v=>!(project.social.sounds||[]).some(s=>s.id===v.soundId)).length;if(unknown)section.append(el('p','rank-analysis-note',`Роликов без подтверждённого звука: ${unknown}.`));root.append(section);
  }
  async function render(project, platform) {
    document.querySelector('.rank-section').classList.add('rank-social-active');
    const root=$('rank-social'); root.hidden=false; root.append(el('p','','Загрузка статистики…'));
    const [track,history,yt,ytHistory]=await Promise.all([
      get(project.social.track),get(project.social.history).catch(()=>({videos:{}})),
      platform==='all'?get(project.ranking).catch(()=>null):null,
      platform==='all'?get(project.history).catch(()=>null):null
    ]);
    const social=Object.values(track.videos||{}).filter(v=>v.platform==='tiktok').map(v=>({...v,cover:v.cover?project.social.mediaBase+v.cover:null,author:{...v.author,avatar:v.author?.avatar?project.social.mediaBase+v.author.avatar:null}}));
    const youtube=(yt?.videos||[]).map(v=>({id:v.id,platform:'youtube',caption:v.title,url:v.url,createdAt:v.publishedAt,cover:v.thumbnail,author:{id:v.channelId,name:v.channelTitle,url:'https://www.youtube.com/channel/'+v.channelId},current:{views:v.views,likes:v.likes,comments:v.comments}}));
    const rows=[...youtube,...social].filter(v=>platform==='all'||v.platform===platform);
    const sources=platform==='all'?['youtube','tiktok']:[platform];
    root.replaceChildren();
    const overview=el('div','social-platform-grid');
    for(const id of sources){
      const source=track.meta?.sources?.[id], items=rows.filter(v=>v.platform===id&&!v.isOriginalAuthor), own=rows.filter(v=>v.platform===id&&v.isOriginalAuthor), success=id==='youtube'?yt?.updatedAt:source?.lastSuccessAt||source?.lastSuccessDate;
      const card=el('article','social-platform-card'); card.append(el('h3','',labels[id]),el('strong','social-big',success?fmt(sum(items,'views')):'—'),el('span','','Просмотры роликов зрителей'),el('p','',success?`${fmt(items.length)} роликов · ${fmt(sum(items,'likes'))} лайков`:'Нет подтверждённых данных'));
      if(own.length)card.append(el('small','',`Ролики Ники отдельно: ${own.length} · ${fmt(sum(own,'views'))} просмотров`));
      card.append(el('small','',success?`Последний успешный сбор: ${date(success)}`:'Успешных замеров пока нет'));
      if(source?.lastRunStatus==='empty_warning'||source?.lastRunStatus==='error')card.append(el('small','social-warning','Последний сбор не дал подтверждённых данных.'));
      overview.append(card);
    }
    root.append(overview,el('p','social-note','Просмотры разных платформ не равны уникальным зрителям. Ролики Ники не входят в показатели пользовательских роликов; данные площадок могут быть обновлены в разное время.'));
    const controls=el('div','rank-mode brodyaga-tabs'), body=el('div','social-body'); root.append(controls,body);
    const modes={videos:'Ролики',authors:'Авторы',analysis:'Аналитика',updates:'История обновлений'};
    const requested=new URL(location.href).searchParams.get('mode'); let mode=Object.hasOwn(modes,requested)?requested:platform==='all'?'analysis':'videos';
    function showHistory(v){
      const content=$('rank-history-content'); $('rank-history-video').textContent=v.caption||v.id; const a=$('rank-history-link'); a.href=link(v.url,'').href; a.hidden=!a.href;
      const list=v.platform==='youtube'?(ytHistory?.snapshots||[]).filter(s=>s.views?.[v.id]!=null).map(s=>({measuredAt:s.updatedAt,views:s.views[v.id]})):history.videos?.[`${v.platform}:${v.id}`]||[];
      content.replaceChildren(); if(!list.length)content.append(el('p','','История пока отсутствует.'));
      else {const table=el('table','social-table'); const head=el('tr'); for(const h of ['Замер','Просмотры','Лайки','Комментарии'])head.append(el('th','',h)); table.append(head); for(const s of [...list].reverse()){const tr=el('tr'); for(const x of [s.measuredAt?date(s.measuredAt):s.date,fmt(s.views),fmt(s.likes),fmt(s.comments)])tr.append(el('td','',x));table.append(tr);} content.append(table);}
      $('rank-history-dialog').showModal();
    }
    function videoCard(v){const c=el('article','social-video'); if(v.cover){const img=el('img');img.src=v.cover;img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove());c.append(img);} const b=el('div','social-video-info');b.append(el('small','',`${labels[v.platform]} · ${v.author?.name||v.author?.username||'Автор неизвестен'}${v.isOriginalAuthor?' · Ника':''}`),el('strong','',v.caption||'Без описания'),el('small','',v.createdAt?date(v.createdAt):'Дата неизвестна'),el('p','',`${fmt(v.current?.views)} просмотров · ${fmt(v.current?.likes)} лайков`));if(v.status==='missing')b.append(el('small','social-warning','Не найден в последней выдаче')); const actions=el('div','social-actions');actions.append(link(v.url,'Открыть ↗'));const h=el('button','outline','История');h.type='button';h.onclick=()=>showHistory(v);actions.append(h);b.append(actions);c.append(b);return c;}
    function videos(){
      const bar=el('div','social-actions'),search=el('input');search.type='search';search.placeholder='Найти ролик или автора';search.setAttribute('aria-label',search.placeholder);const sort=el('select');for(const [id,label] of [['views','По просмотрам'],['date','По дате'],['likes','По лайкам']]){const o=el('option','',label);o.value=id;sort.append(o);}sort.setAttribute('aria-label','Сортировка');const own=el('select');for(const [id,label] of [['ugc','Ролики зрителей'],['all','Все ролики'],['own','Ролики Ники']]){const o=el('option','',label);o.value=id;own.append(o);}own.setAttribute('aria-label','Тип автора');bar.append(search,sort,own);const count=el('p','shorts-count'), grid=el('div','social-video-grid'), more=el('button','outline','Показать ещё');body.append(bar,count,grid,more);let limit=24;
      const draw=()=>{const q=search.value.toLowerCase(), filtered=rows.filter(v=>(own.value==='all'||Boolean(v.isOriginalAuthor)===(own.value==='own'))&&`${v.caption||''} ${v.author?.name||''} ${v.author?.username||''}`.toLowerCase().includes(q)).sort((a,b)=>sort.value==='date'?(Date.parse(b.createdAt)||0)-(Date.parse(a.createdAt)||0):(b.current?.[sort.value]??-1)-(a.current?.[sort.value]??-1));count.textContent=`Роликов: ${filtered.length}`;grid.replaceChildren(...filtered.slice(0,limit).map(videoCard));if(!filtered.length)grid.append(el('p','','Ролики не найдены.'));more.hidden=filtered.length<=limit;};for(const input of [search,sort,own])input.addEventListener(input===search?'input':'change',()=>{limit=24;draw();});more.onclick=()=>{limit+=24;draw();};draw();
    }
    function authors(){const groups=new Map();for(const v of rows.filter(v=>!v.isOriginalAuthor)){const key=`${v.platform}:${v.author?.id||v.author?.username||v.id}`;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(v);} for(const group of [...groups.values()].sort((a,b)=>(a[0].author?.name||'').localeCompare(b[0].author?.name||'','ru'))){const v=group[0],d=el('details','social-author'),s=el('summary','',`${v.author?.name||v.author?.username||'Неизвестный автор'} · ${labels[v.platform]} · ${group.length} роликов`);d.append(s);d.addEventListener('toggle',()=>{if(!d.open||d.dataset.loaded)return;d.dataset.loaded='1';const grid=el('div','social-video-grid');grid.append(...group.map(videoCard));d.append(link(v.author?.url,'Профиль автора ↗'),grid);});body.append(d);}if(!groups.size)body.append(el('p','','Авторы пока не найдены.'));}
    function analysis(){
      const {summarize,daily}=window.RemixSocialMetrics;
      const n=v=>Number.isFinite(v)?v.toLocaleString('ru-RU',{maximumFractionDigits:1}):'—',pct=v=>Number.isFinite(v)?n(v)+'%':'—';
      const table=(headers,records)=>{const wrap=el('div','social-table-wrap'),t=el('table','social-table'),head=el('thead'),hr=el('tr');for(const h of headers){const th=el('th');th.scope='col';if(h instanceof Node)th.append(h);else th.textContent=h;hr.append(th);}head.append(hr);t.append(head);const tbody=el('tbody');for(const record of records){const tr=el('tr');for(const value of record){const td=el('td');if(value instanceof Node)td.append(value);else td.textContent=value;tr.append(td);}tbody.append(tr);}t.append(tbody);wrap.append(t);body.append(wrap);};
      const metrics=[['Ролики','count',n],['Аккаунты авторов','accounts',n],['Просмотры','views',n],['Среднее на ролик','average',n],['Медиана просмотров','median',n],['Лайки','likes',n],['Лайки / просмотры','likeRate',pct],['Комментарии','comments',n],['Репосты','shares',n],['Сохранения','saves',n],['Доля роликов трёх активных аккаунтов','top3Share',pct]];
      const stats=sources.map(p=>summarize(rows.filter(v=>v.platform===p)));
      body.append(el('h3','','Сравнение площадок'),el('p','social-note','Только пользовательские ролики. Среднее и медиана рассчитаны по известным просмотрам; «—» означает отсутствие данных. Аккаунты не объединяются между площадками. Метрики и возраст роликов различаются.'));
      table(['Показатель',...sources.map(p=>labels[p])],metrics.map(([label,key,format])=>[label,...stats.map(s=>format(s[key]))]));
      body.append(el('p','social-note',sources.map((p,i)=>`${labels[p]}: просмотры известны у ${stats[i].viewsKnown}/${stats[i].count}; лайки и просмотры одновременно — у ${stats[i].paired}/${stats[i].count}`).join(' · ')));
      if(sources.includes('tiktok')){
        const sounds=(project.social.sounds||[]).map(s=>({...s,stats:summarize(rows.filter(v=>v.platform==='tiktok'&&String(v.extra?.soundId)===s.id))}));
        const unknown=rows.filter(v=>v.platform==='tiktok'&&!v.isOriginalAuthor&&!sounds.some(s=>s.id===String(v.extra?.soundId))).length;
        body.append(el('h3','','Сравнение сниппетов TikTok'),el('p','social-note','Сравнение описательное: сниппеты опубликованы в разное время, поэтому накопленные просмотры не доказывают превосходство одного фрагмента.'));
        table(['Показатель',...sounds.map(s=>link(s.url,s.title+' ↗'))],metrics.filter(([,k])=>k!=='top3Share').map(([label,key,format])=>[label,...sounds.map(s=>format(s.stats[key]))]));
        if(unknown)body.append(el('p','social-note',`Роликов без подтверждённого звука: ${unknown}. Они включены только в общую статистику TikTok.`));
      }
      body.append(el('h3','','Динамика по дням'),el('p','social-note','Последние доступные замеры каждого дня (МСК); пустые даты не заполняются предыдущими значениями. Состав роликов и время сбора могут различаться.'));
      const days=daily(ytHistory,history,rows),records=days.map((d,i)=>[d.date,...sources.flatMap(p=>{const prev=days.slice(i+1).find(x=>Number.isFinite(x[p]));const delta=Number.isFinite(d[p])&&prev?d[p]-prev[p]:null;return [n(d[p]),n(d[p+'Count']),delta===null?'—':`${delta>=0?'+':''}${n(delta)}`];})]);
      table(['Дата',...sources.flatMap(p=>[labels[p]+' · просмотры','Роликов','Δ к пред. замеру'])],records);
      if(platform==='all'){const a=el('a','outline','Подробная аналитика YouTube →');const url=new URL(location.href);url.searchParams.set('platform','youtube');url.searchParams.set('mode','analysis');a.href=url.href;body.append(a);}
    }
    let updateScope='ugc';
    function updates(){
      body.append(el('h3','','История обновлений TikTok'),el('p','social-note','Каждый успешный замер отдельно, время МСК. Прирост рассчитан только по роликам с известными показателями в обоих последовательных замерах; новые ролики и авторы — впервые обнаруженные, не обязательно опубликованные в этот период.'));
      const filters=el('div','social-actions');for(const [id,label] of [['ugc','Ролики зрителей'],['own','Ролики Ники'],['all','Все ролики']]){const button=el('button','outline',label);button.type='button';button.setAttribute('aria-pressed',String(updateScope===id));button.onclick=()=>{updateScope=id;draw();};filters.append(button);}body.append(filters);
      const batches=window.RemixSocialMetrics.updates(history,rows,updateScope),signed=v=>Number.isFinite(v)?(v>0?'+':'')+fmt(v):'—';
      if(!batches.length){body.append(el('p','','История пока отсутствует.'));return;}
      for(const [i,b] of batches.entries()){
        const card=el('article','social-platform-card');card.append(el('h3','',date(b.time)+' МСК'),el('p','',`${fmt(b.count)} роликов · ${fmt(b.accounts)} аккаунтов · ${fmt(b.totals.views)} просмотров`));
        if(b.comparable===null)card.append(el('small','','Первый сохранённый замер — точка отсчёта.'));
        else{
          card.append(el('p','',`Новые ролики: ${fmt(b.newVideos)} · новые авторы: ${fmt(b.newAuthors)} · сопоставимых роликов: ${fmt(b.comparable)} · не найдены в этой выдаче: ${fmt(b.missing)}`));
          const wrap=el('div','social-table-wrap'),table=el('table','social-table'),head=el('tr');for(const h of ['Показатель','Всего в замере','Прирост','Сопоставимо']){const th=el('th','',h);th.scope='col';head.append(th);}table.append(head);
          for(const [key,label] of [['views','Просмотры'],['likes','Лайки'],['comments','Комментарии'],['shares','Репосты'],['saves','Сохранения']]){const tr=el('tr');for(const value of [label,fmt(b.totals[key]),signed(b.deltas[key]),fmt(b.coverage[key])])tr.append(el('td','',value));table.append(tr);}wrap.append(table);card.append(wrap);
          if(batches[i+1])card.append(el('small','',`От предыдущего замера: ${date(batches[i+1].time)} МСК`));
        }
        body.append(card);
      }
      if(platform==='all'){const a=el('a','outline','История обновлений YouTube →');const u=new URL(location.href);u.searchParams.set('platform','youtube');u.searchParams.set('mode','events');a.href=u.href;body.append(a);}
    }
    const buttons={};function draw(){body.replaceChildren();for(const [id,b] of Object.entries(buttons))b.setAttribute('aria-pressed',String(id===mode));({videos,authors,analysis,updates})[mode]();}for(const [id,label] of Object.entries(modes)){const b=el('button','outline',label);b.type='button';b.onclick=()=>{mode=id;const u=new URL(location.href);u.searchParams.set('mode',id);window.history.replaceState(null,'',u);updateLinks();draw();};buttons[id]=b;controls.append(b);}draw();
  }
  window.RemixSocial={setup,render,renderScope,updateLinks,appendBatchHistory,appendSoundComparison};
})();
