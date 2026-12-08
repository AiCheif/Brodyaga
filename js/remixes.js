(() => {
  const $ = id => document.getElementById(id);
  const fmt = n => n == null ? '—' : new Intl.NumberFormat('ru-RU').format(n);
  const dateTime = value => new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(value))+' МСК';
  const growthText = info => {
    if(info?.value==null)return 'Нет данных';
    if(info.partial){
      const minutes=Math.floor(info.durationMs/60000),hours=Math.floor(minutes/60),days=Math.floor(hours/24);
      const period=days?`${days} д ${hours%24} ч`:hours?`${hours} ч`:`${Math.max(1,minutes)} мин`;
      return `${info.value>0?'+':''}${fmt(info.value)} за ${period}`;
    }
    return (info.approximate?'≈ ':'')+fmt(info.value);
  };
  const el = (tag, cls, text) => { const node=document.createElement(tag); if(cls)node.className=cls; if(text!=null)node.textContent=text; return node; };
  let platform='youtube',platformVideos=new Map(),platformAuthors=new Map();
  const channelURL = id => platformAuthors.get(id)?.url||`https://www.youtube.com/channel/${id}`;
  const youtubeURL = id => `https://www.youtube.com/shorts/${id}`;
  const videoURL = id => platformVideos.get(id)?.url||youtubeURL(id);
  const link = (url, label, cls) => { const a=el('a',cls,label);a.href=url;a.target='_blank';a.rel='noopener noreferrer';return a; };
  let historySnapshots=[];
  const signed=n=>(n>0?'+':'')+fmt(n);
  let researchPromise;
  async function renderResearch(project){
    const root=$('rank-research-section');
    root.replaceChildren(el('h2','','Исследования'),el('p','rank-analysis-note','Аналитические записки, наблюдения и рекомендации. Данные в каждой записи зафиксированы на момент её подготовки.'));
    const status=el('p','rank-analysis-note','Загрузка записок…');root.append(status);
    try{
      researchPromise??=fetch('./Data/remixes/research.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('research');return r.json();}).catch(error=>{researchPromise=null;throw error;});
      const data=await researchPromise;
      if(!root.contains(status))return;
      status.remove();
      const noteTime=n=>Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(n.publishedAt||'')?(n.dataAsOf||n.publishedAt):n.publishedAt)||0;
      const notes=(data.notes||[]).filter(n=>n.projectId===project.id||!n.projectId).sort((a,b)=>String(b.publishedAt||'').slice(0,10).localeCompare(String(a.publishedAt||'').slice(0,10))||noteTime(b)-noteTime(a));
      if(!notes.length){root.append(el('p','rank-empty','Для этого проекта пока нет аналитических записок.'));return;}
      const select=el('select','rank-research-filter');select.setAttribute('aria-label','Рубрика исследований');const all=el('option','','Все рубрики');all.value='';select.append(all);
      for(const category of [...new Set(notes.map(n=>n.category).filter(Boolean))]){const option=el('option','',category);option.value=category;select.append(option);}
      const countLabel=notes.length%100>=11&&notes.length%100<=14?'записок':notes.length%10===1?'записка':notes.length%10>=2&&notes.length%10<=4?'записки':'записок';
      const toolbar=el('div','rank-research-toolbar');toolbar.append(el('span','',`${project.title} · ${notes.length} ${countLabel}`),select);select.hidden=select.options.length<=2;root.append(toolbar);
      const list=el('div','rank-research-list');root.append(list);
      const requested=new URLSearchParams(location.search).get('note');
      function draw(){
        list.replaceChildren();const filtered=notes.filter(n=>!select.value||n.category===select.value);
        filtered.forEach((note,index)=>{
          const article=el('details','rank-research-note');article.id='research-'+note.id;article.dataset.noteId=note.id;article.open=requested?note.id===requested:index===0;
          const summary=el('summary','rank-research-summary'),heading=el('div');const meta=el('div','rank-research-meta');meta.append(el('span','rank-research-category',note.category),el('time','',new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeZone:'Europe/Moscow'}).format(new Date(note.publishedAt+'T12:00:00Z'))));heading.append(meta,el('h3','',note.title),el('p','rank-research-lead',note.lead));summary.append(heading,el('span','rank-research-chevron','⌄'));article.append(summary);
          const body=el('div','rank-research-body');const byline=el('p','rank-research-byline',`${note.author||'Аналитика Brodyaga'}${note.dataAsOf?' · Данные на '+dateTime(note.dataAsOf):''}`);byline.dataset.uxStage='start';body.append(byline);
          if(note.metrics?.length){const metrics=el('div','rank-history-summary rank-research-metrics');for(const m of note.metrics){const item=el('div');item.append(el('small','',m.label),el('strong','',m.value));metrics.append(item);}body.append(metrics);}
          for(const section of note.sections||[]){const part=el('section','rank-research-part');part.append(el('h4','',section.title));for(const p of section.paragraphs||[])part.append(el('p','',p));if(section.items?.length){const ul=el('ul');for(const item of section.items)ul.append(el('li','',item));part.append(ul);}
            if(section.videos?.length){const grid=el('div','rank-research-videos');for(const v of section.videos){if(!/^[A-Za-z0-9_-]{11}$/.test(v.id))continue;const card=link(videoURL(v.id),'','rank-research-video');const img=el('img');img.src=`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`;img.alt='';img.loading='lazy';const copy=el('div');copy.append(el('strong','',v.author),el('small','',`${fmt(v.views)} просмотров · ${fmt(v.likes)} лайков`),el('p','',v.caption));card.append(img,copy);grid.append(card);}part.append(grid);}body.append(part);}
          if(note.confidence){const confidence=el('aside','rank-research-confidence');confidence.append(el('strong','','Достоверность выводов'),el('p','',note.confidence));body.append(confidence);}
          if(body.lastElementChild)body.lastElementChild.dataset.uxStage='end';
          const permalink=`remixes.html?song=${encodeURIComponent(project.id)}&platform=${platform}&mode=research&note=${encodeURIComponent(note.id)}`;const actions=el('div','rank-research-actions'),share=el('button','outline','Поделиться');share.type='button';const feedback=el('span','rank-research-feedback');feedback.setAttribute('role','status');share.addEventListener('click',async()=>{const url=new URL(permalink,location.href).href;try{if(navigator.share){await navigator.share({title:note.title,url});window.RemixUX?.event('remix_note_share',{note_id:note.id,share_method:'native'});return;}await navigator.clipboard.writeText(url);feedback.textContent='Ссылка скопирована';window.RemixUX?.event('remix_note_share',{note_id:note.id,share_method:'clipboard'});}catch(error){if(error.name!=='AbortError')feedback.textContent='Откройте ссылку и скопируйте адрес.';}});actions.append(share,link(permalink,'Открыть отдельно ↗','outline'),feedback);body.prepend(actions);article.append(body);list.append(article);
        });
      }
      select.addEventListener('change',()=>{window.RemixUX?.event('remix_research_filter',{filter_value:select.value||'all'});draw();window.RemixUX?.observeNotes();});draw();window.RemixUX?.observeNotes();
      if(requested&&!root.hidden){const target=document.getElementById('research-'+requested);if(target)target.scrollIntoView({block:'start'});}
    }catch{window.RemixUX?.event('remix_load_error',{error_area:'research'});if(root.contains(status))status.textContent='Не удалось загрузить записки. Попробуйте открыть вкладку снова.';else if(!root.querySelector('.rank-research-list'))root.append(el('p','rank-empty','Не удалось загрузить записки.'));}
  }
  function renderAnalysis(videos,authors,snapshots,updatedAt,projectId,initialSection,onSection,sourceModel){
    const root=$('rank-analysis-section');root.replaceChildren();
    root.append(el('h2','','Аналитика проекта'));
    if(!Number.isFinite(Date.parse(updatedAt))||!videos.some(v=>Number.isFinite(v.views))){const empty=()=>el('p','rank-empty','Для анализа пока недостаточно статистики.');return window.RemixAnalysisLayout.create(root,{operational:[empty()],cohort:[empty()],experimental:[empty()]},initialSection,onSection);}
    const a=remixAnalysis.analyze(videos,authors,snapshots,updatedAt),b=a.buckets;
    const panel=(title,desc)=>{const box=el('section','rank-analysis-panel');box.append(el('h3','',title));if(desc)box.append(el('p','rank-analysis-note',desc));root.append(box);return box;};
    const table=(box,headers,rows)=>{const wrap=el('div','rank-history-table-wrap'),t=el('table',`rank-analysis-table${headers.length>3?' rank-analysis-responsive':''}`),head=el('thead'),hr=el('tr');for(const h of headers){const th=el('th','',h);th.scope='col';hr.append(th);}head.append(hr);t.append(head);const body=el('tbody');for(const values of rows){const row=el('tr');values.forEach((v,i)=>{const td=el('td');td.dataset.label=headers[i];const mobileLabel=el('span','rank-cell-label',headers[i]);mobileLabel.setAttribute('aria-hidden','true');const content=el('span','rank-cell-value');if(v instanceof Node)content.append(v);else content.textContent=v??'—';td.append(mobileLabel,content);row.append(td);});body.append(row);}t.append(body);wrap.append(t);box.append(wrap);};
    const change=n=>n==null?'—':el('span',n<0?'rank-metric-negative':'rank-analysis-gain',signed(n));
    const overview=el('div','rank-history-summary rank-analysis-kpis');
    for(const [label,value] of [['Просмотров',fmt(a.total)],['Медиана на ролик',fmt(a.median)],['Роликов 1 000+',`${fmt(a.hits)} / ${fmt(a.knownCount)}`],['Новых за сутки',fmt(b.new.count)]]){const item=el('div');item.append(el('small','',label),el('strong','',value));overview.append(item);}root.append(overview);
    const end=Date.parse(updatedAt),dayStart=end-86400000;
    const newClips=videos.filter(v=>v.views24hInfo?.newVideo&&Date.parse(v.publishedAt)>dayStart);
    const newViews=newClips.reduce((total,v)=>total+v.views24hInfo.value,0);
    const excluded=videos.length-newClips.length-b.older.count;
    const clock=new Intl.DateTimeFormat('ru-RU',{day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
    const first=a.olderBaselines[0]??dayStart,last=a.olderBaselines.at(-1)??dayStart;
    const period=first===last
      ?`Период замера: ${clock.format(first)} — ${clock.format(end)} МСК`
      :`Начало замера: ${clock.formatRange(first,last)} · Конец: ${clock.format(end)} МСК`;
    const daily=panel('Откуда приходит прирост',period);
    const countNote=`Всего роликов: ${fmt(videos.length)}`;
    daily.append(el('p','rank-analysis-note',excluded?`${countNote} · Вне замера: ${fmt(excluded)}`:countNote));
    const newLabel='новые <24 ч',oldLabel='старые >24 ч';
    const comparable=newViews+b.older.views;
    if(newViews>=0&&b.older.views>=0&&comparable>0){
      const pct=100*newViews/comparable,newPct=Math.round(pct),oldPct=100-newPct;
      const bar=el('div','rank-analysis-split');bar.setAttribute('role','img');bar.setAttribute('aria-label',`${newLabel}: ${newPct}%, ${oldLabel}: ${oldPct}%`);
      const left=el('span','rank-analysis-new',pct>=12?`${newPct}%`:''),right=el('span','rank-analysis-old',100-pct>=12?`${oldPct}%`:'');left.style.width=pct+'%';right.style.width=(100-pct)+'%';bar.append(left,right);
      const legend=el('div','rank-analysis-legend');
      for(const [kind,label,value] of [['new','Новые',newViews],['old','Старые',b.older.views]]){
        const item=el('span','rank-analysis-legend-item');
        item.append(el('i',`rank-analysis-swatch rank-analysis-${kind}`),el('span','',label),el('strong','',signed(value)));
        legend.append(item);
      }
      daily.append(bar,legend);
    }
    table(daily,['Группа','Роликов','Прирост'],[
      [newLabel,fmt(newClips.length),change(newClips.length?newViews:null)],
      [oldLabel,fmt(b.older.count),change(b.older.count?b.older.views:null)]
    ]);
    const timeline=panel('Динамика по дням','Прирост просмотров — сколько набрали все учтённые ролики между последними замерами двух дней. У новых роликов считаем просмотры с публикации. Всего просмотров — сумма в последнем замере дня. Даты — по Москве.');
    const timelineBody=el('div');
    if(sourceModel){
      const source=sourceModel.createFilter(document,videos.map(video=>video.id));
      timeline.append(source.label);
      source.select.addEventListener('change',()=>{
        const selected=source.select.value;
        drawTimeline(selected==='all'?a.timeline:remixAnalysis.dailyTimeline(videos,snapshots,updatedAt,id=>sourceModel.matches(id,selected)));
      });
    }
    timeline.append(timelineBody);
    function drawTimeline(days){
      timelineBody.replaceChildren();
      const recent=days.filter(d=>d.hasDailyComparison).slice(-30),max=Math.max(1,...recent.map(d=>d.published));
      if(recent.length){
        const chart=el('div','rank-daily-growth-chart'),chartDays=recent.slice(-7);
        const values=chartDays.map(d=>d.growth),high=Math.max(0,...values),low=Math.min(0,...values),range=high-low;
        chart.style.setProperty('--rank-growth-zero',`${range?100*high/range:100}%`);
        chart.setAttribute('role','img');
        chart.setAttribute('aria-label',`Прирост просмотров по дням. ${chartDays.map(d=>`${d.date} — ${signed(d.growth)}`).join(', ')}`);
        for(const d of chartDays){
          const col=el('div',`rank-daily-growth-col${d.growth<0?' rank-daily-growth-negative':''}`);
          const track=el('div','rank-daily-growth-track');
          const bar=el('span','rank-daily-growth-bar');
          if(range){
            bar.style.top=`${100*(high-Math.max(0,d.growth))/range}%`;
            bar.style.height=`${100*Math.abs(d.growth)/range}%`;
          }
          col.title=`${d.date} · ${signed(d.growth)} просмотров`;
          track.append(bar);
          col.append(el('span','rank-daily-growth-value',signed(d.growth)),track,el('small','',d.date.slice(5).split('-').reverse().join('.')));
          chart.append(col);
        }
        timelineBody.append(chart);
        table(timelineBody,['Дата','Публикации','Прирост просмотров','Из них у новых','Роликов учтено','Всего просмотров'],[...recent].reverse().map(d=>{const cell=el('div','rank-analysis-barcell');const bar=el('span','rank-analysis-bar');bar.style.width=(100*d.published/max)+'%';cell.append(bar,el('b','',fmt(d.published)));return [d.date,cell,change(d.growth),change(d.newGrowth),fmt(d.coverage),fmt(d.totalViews)];}));
      }else{
        timelineBody.append(el('p','rank-empty','Для этой выборки нет замеров за соседние дни.'));
      }
    }
    drawTimeline(a.timeline);
    const life=panel('Жизненный цикл роликов','Возраст на момент последнего сбора. Медиана просмотров — накопленная, а активность — доля роликов с положительным сопоставимым приростом за сутки.');
    table(life,['Возраст','Роликов','Медиана','Активных / измерено','Прирост'],a.lifecycle.map(d=>[d.label,fmt(d.count),fmt(d.median),`${fmt(d.active)} / ${fmt(d.measured)}`,change(d.growth)]));
    const studies=window.RemixStudies.analyze(videos,snapshots,updatedAt);
    const dec=n=>n==null?'—':n.toLocaleString('ru-RU',{maximumFractionDigits:2});
    const pct=(n,total)=>total?`${Math.round(100*n/total)}%`:'—';
    const distribution=panel('Распределение просмотров','Сколько роликов попадает в каждый диапазон накопленных просмотров на момент последнего сбора. Диапазоны имеют разную ширину; это не доказательство алгоритмического ограничения.');
    const dist=studies.distribution,chart=el('div','rank-study-chart');
    const chartRow=(label,value,total,display,detail,negative=false)=>{const row=el('div','rank-study-row'),track=el('div','rank-study-track'),bar=el('span',negative?'rank-study-bar rank-study-negative':'rank-study-bar');bar.style.width=total&&value!=null?`${Math.abs(value)/total*100}%`:'0%';track.append(bar);row.append(el('span','rank-study-label',label),track,el('strong','rank-study-value',display),el('small','rank-study-detail',detail));return row;};
    for(const d of dist.rows)chart.append(chartRow(d.label,d.count,Math.max(1,...dist.rows.map(r=>r.count)),fmt(d.count),`${pct(d.count,dist.known)} роликов · ${pct(d.views,dist.total)} просмотров`));
    distribution.append(chart);
    const speed=panel('Скорость роста по возрасту','Медиана просмотров в час для роликов в каждом возрастном интервале. Используются только реальные последовательные замеры от 30 минут до 48 часов, целиком находящиеся внутри этапа. Сначала рассчитывается скорость каждого ролика, затем медиана.');
    const speedChart=el('div','rank-study-chart'),maxSpeed=Math.max(.01,...studies.lifecycle.map(r=>Math.abs(r.median??0)));
    for(const d of studies.lifecycle)speedChart.append(chartRow(d.label,d.median,maxSpeed,dec(d.median),`${fmt(d.measured)} роликов · ${fmt(d.count)} интервалов`,d.median<0));
    speed.append(speedChart,el('p','rank-analysis-note','Единица: просмотров/час. Разный состав роликов по этапам; отсутствие замера не означает отсутствие просмотров.'));
    const ageLabel=h=>h>=168?`${h/24} д`:`${h} ч`;
    const age=panel('Сравнение в одинаковом возрасте','Наблюдаемые просмотры и лайки через заданное время после публикации. Выбирается ближайший реальный замер в указанном допуске, без интерполяции.');
    table(age,['Возраст','Допуск','Просмотры: замеры / ролики','Полнота','Медиана просмотров','Лайки: замеры','Медиана лайков','Доля 1 000+'],studies.ages.map(d=>[ageLabel(d.age),`±${dec(d.tolerance)} ч`,`${fmt(d.measured)} / ${fmt(d.eligible)}`,pct(d.measured,d.eligible),fmt(d.median),`${fmt(d.likesMeasured)} / ${fmt(d.eligible)}`,fmt(d.medianLikes),pct(d.hits,d.measured)]));
    age.append(el('p','rank-analysis-note','Ролики, ещё не достигшие контрольного возраста, не входят в знаменатель. Просмотры и лайки могут иметь разные доступные замеры. Исторические лайки до начала их сбора не восстанавливаются. Состав выборки различается; малая полнота ограничивает выводы.'));
    const coverage24=studies.ages.find(d=>d.age===24),coverage=el('div','rank-history-summary rank-study-coverage');for(const [label,value] of [['Просмотры через сутки',pct(coverage24.measured,coverage24.eligible)],['Лайки через сутки',pct(coverage24.likesMeasured,coverage24.eligible)],['Ещё младше суток',fmt(coverage24.pending)],['Без даты публикации',fmt(videos.length-coverage24.eligible-coverage24.pending)]]){const item=el('div');item.append(el('small','',label),el('strong','',value));coverage.append(item);}age.insertBefore(coverage,age.children[2]);
    const ageDetail=el('details','rank-study-more'),ageControl=el('label','rank-study-control','Контрольный возраст: '),ageSelect=el('select');for(const d of studies.ages){const o=el('option','',`${ageLabel(d.age)} (${fmt(d.measured)})`);o.value=d.age;ageSelect.append(o);}ageSelect.value='24';ageControl.append(ageSelect);const ageData=el('div');ageDetail.append(el('summary','','Посмотреть отдельные ролики'),ageControl,ageData);age.append(ageDetail);
    function drawAge(){ageData.replaceChildren();const sample=studies.ages.find(d=>d.age===Number(ageSelect.value));const rows=videos.filter(v=>sample.observations.has(v.id)||sample.likeObservations.has(v.id)).sort((a,b)=>(sample.values.get(b.id)??-1)-(sample.values.get(a.id)??-1)).map(v=>{const p=sample.observations.get(v.id),l=sample.likeObservations.get(v.id);return [link(videoURL(v.id),v.title||'Shorts','rank-analysis-link'),v.authorName||v.channelTitle,p?`${dec(p.actualAge)} ч`:'—',fmt(p?.views),l?`${dec(l.actualAge)} ч`:'—',fmt(l?.likes)];});if(rows.length)table(ageData,['Ролик','Автор','Возраст: просмотры','Просмотры','Возраст: лайки','Лайки'],rows);else ageData.append(el('p','rank-empty','Нет подходящих замеров.'));} ageSelect.addEventListener('change',drawAge);drawAge();
    const cohort=panel('Когортный анализ','Когорта — ролики, опубликованные в один московский день или неделю. Сравниваем накопленные просмотры и лайки только в одинаковом возрасте, по реальным контрольным замерам.');
    root.insertBefore(cohort,daily);
    const dailyCohorts=window.RemixStudies.cohortStudy(videos,studies.ages,updatedAt,'day'),weeklyCohorts=window.RemixStudies.cohortStudy(videos,studies.ages,updatedAt,'week');
    if(!dailyCohorts.rows.length){cohort.append(el('p','rank-empty','Нет роликов с известной датой публикации.'));}else{
      const tools=el('div','rank-cohort-controls'),select=(label,choices,value)=>{const wrapper=el('label','rank-study-control',label),node=el('select');for(const [id,text] of choices){const option=el('option','',text);option.value=id;node.append(option);}node.value=value;wrapper.append(node);tools.append(wrapper);return node;};
      const grouping=select('Группировка',[['day','По дням'],['week','По неделям (пн–вс)']],'day'),checkpoint=select('Возраст',studies.ages.map(d=>[String(d.age),`${ageLabel(d.age)} · ±${dec(d.tolerance)} ч`]),'24'),metric=select('График',[['views','Медиана просмотров'],['likes','Медиана лайков']],'views'),range=select('Период',[['14','Последние 14 когорт'],['30','Последние 30 когорт'],['all','Все когорты']],'14');cohort.append(tools);
      const output=el('div','rank-cohort-output'),split=el('details','rank-study-more'),splitLabel=el('label','rank-study-control','Граница по дате публикации (МСК): '),splitDate=el('input');splitDate.type='date';splitDate.min=dailyCohorts.firstDay;splitDate.max=dailyCohorts.lastDay;splitDate.value=dailyCohorts.rows.some(r=>r.key==='2026-12-02')?'2026-12-02':dailyCohorts.rows[Math.floor(dailyCohorts.rows.length/2)].key;splitLabel.append(splitDate);const splitData=el('div');split.append(el('summary','','Сравнить до и после выбранной даты'),splitLabel,splitData);cohort.append(output,split);
      const calendar=d=>d?d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4):'—',quality=(n,eligible)=>!eligible?'Ещё не достигли возраста':!n?'Нет замеров':n<5?'Малая выборка':n/eligible<.5?'Низкая полнота':n/eligible<.8?'Неполная выборка':'Хорошее покрытие';
      const headers=['Дата публикации','Роликов','Достигли возраста','Просмотры: замеры','Медиана просмотров','Доля 1 000+','Лайки: замеры','Медиана лайков','Ограничение'];
      const rowValues=(r,p,label)=>[label,fmt(r.count),fmt(p.eligible),`${fmt(p.measured)} / ${fmt(p.eligible)} (${pct(p.measured,p.eligible)})`,fmt(p.median),pct(p.hits,p.measured),`${fmt(p.likesMeasured)} / ${fmt(p.eligible)} (${pct(p.likesMeasured,p.eligible)})`,fmt(p.medianLikes),quality(p.measured,p.eligible)];
      function drawSplit(){splitData.replaceChildren();if(!splitDate.value||splitDate.value<dailyCohorts.firstDay||splitDate.value>dailyCohorts.lastDay){splitData.append(el('p','rank-empty','Выберите дату в пределах периода публикаций.'));return;}const selected=Number(checkpoint.value),rows=window.RemixStudies.cohortStudy(videos,studies.ages,updatedAt,'split',splitDate.value).rows;table(splitData,headers,rows.map(r=>rowValues(r,r.points.find(p=>p.age===selected),r.key==='before'?`До ${calendar(splitDate.value)}`:`С ${calendar(splitDate.value)} включительно`)));splitData.append(el('p','rank-analysis-note','Обе группы включают весь известный каталог, независимо от фильтра периода. Даты и состав авторов могут различаться; сравнение не доказывает причину изменения.'));const journalBox=el('div','rank-journal-context');window.RemixJournal.context(journalBox,projectId,splitDate.value);splitData.append(journalBox);}
      function drawCohorts(){output.replaceChildren();const model=grouping.value==='week'?weeklyCohorts:dailyCohorts,selected=Number(checkpoint.value),shown=range.value==='all'?model.rows:model.rows.slice(-Number(range.value)),rows=shown.map(r=>({r,p:r.points.find(p=>p.age===selected),label:r.from===r.to?calendar(r.from):`${calendar(r.from)} – ${calendar(r.to)}`})),likes=metric.value==='likes',value=p=>likes?p.medianLikes:p.median,measured=p=>likes?p.likesMeasured:p.measured,scale=Math.max(1,...rows.map(({p})=>value(p)??0));
        output.append(el('p','rank-analysis-note',`Когорт: ${fmt(shown.length)} из ${fmt(model.rows.length)} · без известной даты публикации: ${fmt(model.unknown)}. Пустая шкала с «—» означает отсутствие замеров. Даты без публикаций не показаны.`));const graph=el('div','rank-study-chart rank-cohort-chart');for(const {r,p,label} of rows){const n=measured(p),weak=n<5||n/p.eligible<.5,bar=chartRow(label,value(p),scale,fmt(value(p)),`${fmt(n)} / ${fmt(p.eligible)} замеров · ${pct(n,p.eligible)} · ${quality(n,p.eligible)}`);if(weak)bar.classList.add('rank-cohort-weak');graph.append(bar);}output.append(graph,el('p','rank-analysis-note','Синие столбцы — более полные группы, приглушённые — менее 5 замеров или ниже 50% покрытия. Это ориентиры качества данных, не статистическая значимость.'));table(output,headers,rows.map(({r,p,label})=>rowValues(r,p,label)));output.append(el('p','rank-analysis-note','Доля 1 000+ рассчитана только среди измеренных роликов. Новый возраст ещё может не быть достигнут; пропуски не заменяются нулём. Даже полная когорта не гарантирует, что различия вызваны датой публикации.'));drawSplit();}
      for(const select of [grouping,checkpoint,metric,range])select.addEventListener('change',drawCohorts);splitDate.addEventListener('change',drawSplit);drawCohorts();
    }
    const shifts=panel('Переломные моменты','Автоматический поиск изменений медианы просмотров у роликов одинакового возраста: соседние календарные окна до и после даты публикации (МСК). Проверяются замеры через 24, 48, 72 часа и 7 дней. Это диагностический сигнал, а не доказанная смена алгоритма площадки.');
    root.insertBefore(shifts,daily);
    const shiftLabel=el('label','rank-study-control','Окно сравнения: '),shiftSelect=el('select');for(const n of [3,7]){const o=el('option','',`${n} ${n===3?'дня':'дней'} до и после`);o.value=n;shiftSelect.append(o);}shiftSelect.value='3';shiftLabel.append(shiftSelect);shifts.append(shiftLabel);const shiftData=el('div');shifts.append(shiftData);
    const issueLabels={unfinished:'после границы ещё не все дни созрели',catalog_start:'начало окна вне известного периода',sample:'меньше 10 замеров',coverage:'покрытие ниже 60%',coverage_gap:'разница покрытия больше 25 п. п.',days:'меньше двух дат с замерами'};
    const dayText=d=>d.slice(8,10)+'.'+d.slice(5,7)+'.'+d.slice(0,4),rateChange=d=>d.changePct===null?'—':`${d.changePct>0?'+':''}${dec(d.changePct)}%`;
    function drawShifts(){shiftData.replaceChildren();const r=window.RemixStudies.cohortShifts(videos,studies.ages,updatedAt,Number(shiftSelect.value)),solid=r.signals.filter(d=>d.status==='signal').length,summary=el('div','rank-history-summary rank-study-coverage');for(const [label,value] of [['Проверено сравнений',fmt(r.checked)],['Сопоставимых',fmt(r.comparable)],['Сигналов',fmt(solid)],['Предварительных',fmt(r.signals.length-solid)]]){const item=el('div');item.append(el('small','',label),el('strong','',value));summary.append(item);}shiftData.append(summary,el('p','rank-analysis-note','Порог изменения: не менее 100 просмотров и 40% от большей из двух медиан. Для сопоставимого сигнала нужны ≥10 замеров с каждой стороны, покрытие ≥60%, разница покрытия не больше 25 п. п., минимум две даты с замерами и полностью созревшее окно. При ≥5 замерах с каждой стороны отклонения могут отображаться как предварительные. Близкие границы одного направления и возраста объединяются.'));
      if(!r.signals.length){shiftData.append(el('p','rank-empty',r.comparable?'Существенных изменений по этим правилам не выявлено.':'Недостаточно сопоставимых данных для выявления перелома.'));return;}
      const rows=r.signals.map(d=>{const badge=el('span',`rank-shift-badge ${d.status==='signal'?'rank-shift-signal':'rank-shift-preliminary'}`,d.status==='signal'?'Сопоставимый сигнал':'Предварительно');const status=el('div','rank-shift-status');status.append(badge);if(d.issues.length)status.append(el('small','',d.issues.map(i=>issueLabels[i]).join('; ')));const diff=el('span',d.direction==='down'?'rank-metric-negative':'rank-analysis-gain',`${d.direction==='up'?'↑':'↓'} ${rateChange(d)}`),near=window.RemixJournal.related(window.RemixJournal.entries(),projectId,d.boundary),journalLink=el('a','rank-analysis-link',`${near.length} · журнал ↗`);journalLink.href=`remixes.html?song=${encodeURIComponent(projectId)}&mode=journal&date=${encodeURIComponent(d.boundary)}`;return [`${dayText(d.boundary)}`,ageLabel(d.age),`${fmt(d.before.median)} → ${fmt(d.after.median)}`,diff,`${fmt(d.before.measured)} / ${fmt(d.before.eligible)} (${pct(d.before.measured,d.before.eligible)})`,`${fmt(d.after.measured)} / ${fmt(d.after.eligible)} (${pct(d.after.measured,d.after.eligible)})`,status,journalLink];});
      const shiftHeaders=['Граница (с даты включительно)','Возраст','Медиана до → после','Изменение','До: замеры','После: замеры','Качество данных','События ±2 дня'];table(shiftData,shiftHeaders,rows.slice(0,12));if(rows.length>12){const more=el('details','rank-study-more');more.append(el('summary','',`Ещё ${fmt(rows.length-12)} наблюдений`));table(more,shiftHeaders,rows.slice(12));shiftData.append(more);}shiftData.append(el('p','rank-analysis-note','Даже сопоставимый сигнал может зависеть от состава авторов, форматов, времени публикаций и внешних событий. Процент изменения рассчитывается относительно медианы до границы; при нулевой исходной медиане он не определён. Записи в журнале — контекст, не доказательство причин.'));}
    shiftSelect.addEventListener('change',drawShifts);drawShifts();
    const flow=panel('Когда ролики набирали просмотры быстрее или медленнее','В каждой строке — одни и те же ролики за два соседних периода. Сравниваем, сколько просмотров в час они набирали вместе. Время московское.');
    root.insertBefore(flow,daily);
    const flowStudy=window.RemixStudies.projectRateShifts(videos,snapshots,updatedAt);
    if(flowStudy.comparable){
      const filterLabel=el('label','rank-study-control','Показывать ');
      const filterSelect=el('select');
      for(const [value,title] of [['sharp','Резкие изменения'],['all','Все сравнения'],['custom','Свой порог']]){
        const option=el('option','',title);
        option.value=value;
        filterSelect.append(option);
      }
      filterSelect.value='sharp';
      filterLabel.append(filterSelect);
      const thresholds=el('div');
      function thresholdInput(title,value,max){
        const label=el('label','rank-study-control',title),input=el('input');
        input.type='number';input.min='0';input.step='any';input.required=true;
        if(max!==undefined)input.max=String(max);
        input.value=String(value);
        label.append(input);thresholds.append(label);
        return input;
      }
      const minRate=thresholdInput('Разница от, просм./ч ',20);
      const minPercent=thresholdInput('Разница от, % большей скорости ',50,100);
      const flowOutput=el('div');
      flow.append(filterLabel,thresholds,flowOutput);
      const periodDay=new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',year:'numeric',timeZone:'Europe/Moscow'});
      const periodTime=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'});
      const rateCell=(rate,from,to)=>{
        const cell=el('span');
        const firstDay=periodDay.format(from),lastDay=periodDay.format(to);
        if(firstDay===lastDay){
          cell.append(el('strong','',`${periodTime.format(from)}–${periodTime.format(to)}`),el('br'),el('small','',firstDay));
        }else{
          cell.append(el('strong','',clock.format(from)),el('br'),el('strong','',`— ${clock.format(to)}`));
        }
        cell.append(el('br'),el('span','',`${dec(rate)} просм./ч`));
        return cell;
      };
      let limit=10;
      function drawFlow(){
        const custom=filterSelect.value==='custom';
        thresholds.hidden=!custom;
        flowOutput.replaceChildren();
        let comparisons=flowStudy.signals;
        if(filterSelect.value==='all')comparisons=flowStudy.comparisons;
        if(custom){
          if(!minRate.validity.valid||!minPercent.validity.valid){
            flowOutput.append(el('p','rank-empty','Укажите разницу от 0 просм./ч и процент от 0 до 100.'));
            return;
          }
          comparisons=flowStudy.comparisons.filter(d=>Math.abs(d.delta)>=minRate.valueAsNumber&&d.relative>=minPercent.valueAsNumber/100);
        }
        if(!comparisons.length){
          flowOutput.append(el('p','rank-empty','При таком фильтре совпадений нет.'));
          return;
        }
        const rows=comparisons.slice(0,limit).map(d=>[
          rateCell(d.before,d.from,d.middle),
          rateCell(d.after,d.middle,d.to),
          d.delta===0?'0%':el('span',d.direction==='down'?'rank-metric-negative':'rank-analysis-gain',d.before===0?'Рост с нуля':rateChange(d)),
          fmt(d.common)
        ]);
        table(flowOutput,['Первый период','Второй период','Изменение','Роликов'],rows);
        if(comparisons.length>limit){
          const more=el('button','outline',`Показать ещё (${fmt(comparisons.length-limit)})`);
          more.type='button';
          more.addEventListener('click',()=>{limit+=10;drawFlow();});
          flowOutput.append(more);
        }
      }
      const resetFlow=()=>{limit=10;drawFlow();};
      filterSelect.addEventListener('change',resetFlow);
      thresholds.addEventListener('input',resetFlow);
      drawFlow();
    }else{
      flow.append(el('p','rank-empty','Пока мало замеров для сравнения.'));
    }
    const flowRules=el('details','rank-study-more');
    flowRules.append(el('summary','','Как отбираются изменения'),
      el('p','',`Из ${fmt(flowStudy.checked)} пар периодов для сравнения подошло ${fmt(flowStudy.comparable)}. Фильтр «Резкие изменения» выбирает пары с разницей от 20 просмотров в час и от 50% большей из двух скоростей.`),
      el('p','','В трёх последовательных замерах должны присутствовать хотя бы 10 общих роликов и не менее 60% роликов первого замера. Каждый период длится от 30 минут до 48 часов. Самый длинный может быть максимум вдвое длиннее короткого. Пары с падением суммарного счётчика пропускаются.'));
    flow.append(flowRules);
    const titles=panel('Заголовки и хештеги','Автоматический разбор заголовков, без предположений о содержании видео. Сравнение просмотров в одном возрасте, а не текущих накопленных просмотров.');
    const titleControl=el('label','rank-study-control','Возраст для сравнения: '),titleSelect=el('select');for(const d of studies.ages){const option=el('option','',`${ageLabel(d.age)} · замеров ${fmt(d.measured)}`);option.value=d.age;titleSelect.append(option);}titleSelect.value=String(studies.ages.reduce((best,d)=>d.measured>best.measured?d:best,studies.ages.find(d=>d.age===24)).age);titleControl.append(titleSelect);titles.append(titleControl);const titleData=el('div','rank-study-title-data');titles.append(titleData);
    function drawTitles(){const sample=studies.ages.find(d=>d.age===Number(titleSelect.value)),study=window.RemixStudies.titleStudy(videos,sample);titleData.replaceChildren(el('p','rank-analysis-note',`Заголовков: ${fmt(study.titles)}. Замеров в выбранном возрасте: ${fmt(sample.measured)} из ${fmt(sample.eligible)}. Хештеги учитываются один раз на ролик без учёта регистра.`));const rows=items=>items.map(d=>[d.label,fmt(d.count),fmt(d.measured),fmt(d.median),pct(d.hits,d.measured)]);const headers=['Группа','Роликов всего','Измерено','Медиана просмотров','Доля 1 000+'];for(const [label,items] of [['Количество хештегов',study.counts],['Длина заголовка, символов',study.lengths],['Популярные хештеги (от 3 роликов)',study.tags]]){titleData.append(el('h4','',label));if(items.length){table(titleData,headers,rows(items.slice(0,10)));if(items.length>10){const more=el('details','rank-study-more');more.append(el('summary','',`Показать ещё ${fmt(items.length-10)}`));table(more,headers,rows(items.slice(10)));titleData.append(more);}}else titleData.append(el('p','rank-empty','Нет данных.'));}titleData.append(el('p','rank-analysis-note','Группы хештегов пересекаются. Различия не доказывают влияние тегов: возможны эффекты канала, формата, даты и выборки.'));}
    titleSelect.addEventListener('change',drawTitles);drawTitles();
    const pub=a.publication,rate=d=>d.measured?`${Math.round(100*d.hits/d.measured)}%`:'—',avg=d=>fmt(d.average==null?null:Math.round(d.average));
    const timing=panel('Время публикации','Время московское. Сравниваем просмотры через 24 часа после публикации (допуск ±2 часа), а не накопленные просмотры.');
    timing.append(el('p','rank-analysis-note',`Подходящих замеров: ${fmt(pub.measured)} из ${fmt(pub.eligible)} роликов, достигших 24 часов. ${pub.measured<30?'Выборка пока мала — выводы предварительные.':'Учитывайте размер выборки: различия могут зависеть от автора и содержания.'}`));
    table(timing,['Время, МСК','Измерено / всего','Медиана за сутки','Среднее','Доля 1 000+'],pub.slots.map(d=>[d.label,`${fmt(d.measured)} / ${fmt(d.count)}`,fmt(d.median),avg(d),rate(d)]));
    const frequency=panel('Частота публикаций','Частота — число известных роликов одного автора за завершённый московский день. Просмотры каждого ролика измерены через 24 часа. Суммарный результат дня рассчитывается только при наличии замеров всех его роликов.');
    table(frequency,['Роликов в день','Авторо-дней','Измерено / роликов','Медиана ролика','Доля 1 000+','Полных дней','Медиана суммы за день'],pub.frequency.map(d=>[d.label,fmt(d.days),`${fmt(d.measured)} / ${fmt(d.count)}`,fmt(d.median),rate(d),fmt(d.completeDays),fmt(d.medianDay)]));
    frequency.append(el('p','rank-analysis-note','Это наблюдаемая связь, а не доказательство влияния частоты на охваты. Для надёжного сравнения нужно больше замеров и сопоставимые авторы.'));
    const auth=panel('Контекст по авторам','Авторы отсортированы по алфавиту и объединены по настроенным группам каналов. Данные нужны для учёта различий состава публикаций, а не для соревнования авторов. Накопленные просмотры зависят в том числе от возраста и числа роликов.');
    table(auth,['Автор','Роликов','Просмотры','Среднее','Медиана','1 000+','Новых / просмотры'],[...a.authorRows].sort((a,b)=>a.name.localeCompare(b.name,'ru')).map(d=>[d.name,fmt(d.count),fmt(d.views),fmt(d.average==null?null:Math.round(d.average)),fmt(d.median),fmt(d.hits),`${fmt(d.newCount)} / ${fmt(d.newViews)}`]));
    const milestone=panel('Первые 1 000 просмотров','Время до первого сохранённого замера с 1 000+ просмотров. Фактическое достижение могло быть раньше.');
    if(a.milestones.length)table(milestone,['Ролик','Автор','Не позднее','Просмотры'],a.milestones.slice(0,10).map(d=>[link(videoURL(d.id),d.title||'Shorts','rank-analysis-link'),d.author,`${d.hours.toLocaleString('ru-RU',{maximumFractionDigits:1})} ч`,fmt(d.views)]));else milestone.append(el('p','rank-empty','Пока нет подходящих замеров.'));
    return window.RemixAnalysisLayout.create(root,{operational:[overview,timeline,daily,flow],cohort:[cohort,shifts,age,speed,life,distribution,milestone],experimental:[titles,timing,frequency,auth]},initialSection,onSection);
  }
  function showHistory(video){
    window.RemixUX?.event('remix_history_open',{video_id:video.id});
    const dialog=$('rank-history-dialog');
    $('rank-history-video').textContent=video.title||'Ролик';
    $('rank-history-link').href=videoURL(video.id);
    const points=remixMetrics.history(video.id,historySnapshots);
    const content=$('rank-history-content');content.replaceChildren();
    if(!points.length){content.append(el('p','rank-empty','Для этого ролика пока нет сохранённых замеров.'));}
    else {
      const first=points[0],last=points.at(-1),delta=last.views-first.views;
      const summary=el('div','rank-history-summary');
      for(const [label,value,negative] of [['Замеров',fmt(points.length),false],['Последний замер',fmt(last.views),false],['За всё время наблюдения',points.length>1?signed(delta):'—',delta<0]]){
        const item=el('div');item.append(el('small','',label),el('strong',negative?'rank-metric-negative':'',value));summary.append(item);
      }
      content.append(summary);
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
      const add=(tag,attrs,caption)=>{const node=document.createElementNS(ns,tag);for(const [key,value] of Object.entries(attrs))node.setAttribute(key,value);if(caption!=null)node.textContent=caption;svg.append(node);return node;};
      const chartWidth=Math.min(640,Math.max(270,window.innerWidth-65));
      svg.setAttribute('viewBox',`0 0 ${chartWidth} 250`);svg.setAttribute('role','img');svg.setAttribute('aria-label','График просмотров по времени замеров');svg.classList.add('rank-history-chart');
      const left=55,right=chartWidth-12,top=15,bottom=210;
      const low=Math.min(...points.map(p=>p.views)),high=Math.max(...points.map(p=>p.views)),pad=Math.max(1,Math.ceil((high-low)*.08));
      const max=high+pad,min=Math.max(0,low-pad);
      const x=p=>points.length===1?(left+right)/2:left+(p.time-first.time)/(last.time-first.time)*(right-left);
      const y=p=>bottom-(p.views-min)/(max-min)*(bottom-top);
      for(let i=0;i<=4;i++){
        const h=top+(bottom-top)*i/4;
        add('line',{x1:left,y1:h,x2:right,y2:h,class:'history-gridline'});
        add('text',{x:left-6,y:h+4,'text-anchor':'end',class:'history-axis'},fmt(Math.round(max-(max-min)*i/4)));
      }
      if(points.length>1)add('polyline',{points:points.map(p=>`${x(p)},${y(p)}`).join(' '),class:'history-line'});
      for(const p of points){const dot=add('circle',{cx:x(p),cy:y(p),r:3,class:'history-dot'});const title=document.createElementNS(ns,'title');title.textContent=`${dateTime(p.updatedAt)}: ${fmt(p.views)} просмотров`;dot.append(title);}
      const shortDate=p=>new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit',timeZone:'Europe/Moscow'}).format(p.time);
      add('text',{x:left,y:237,class:'history-axis'},shortDate(first));
      if(points.length>1)add('text',{x:right,y:237,'text-anchor':'end',class:'history-axis'},shortDate(last));
      content.append(svg,el('p','rank-history-caption',`Время между точками соответствует интервалам замеров. Шкала просмотров: ${fmt(min)}–${fmt(max)}.`));
      const wrap=el('div','rank-history-table-wrap'),table=el('table','rank-history-table'),head=el('thead'),header=el('tr');
      for(const label of ['Дата и время (МСК)','Просмотры','Прирост','Лайки',...(platform==='tiktok'?['Комментарии','Репосты','Сохранения']:[])]){const th=el('th','',label);th.scope='col';header.append(th);}
      head.append(header);table.append(head);const tbody=el('tbody');
      for(let i=points.length-1;i>=0;i--){const p=points[i],change=i?p.views-points[i-1].views:null,row=el('tr');row.append(el('td','',dateTime(p.updatedAt).replace(/ МСК$/,'')),el('td','',fmt(p.views)),el('td',change<0?'rank-metric-negative':'',change==null?'—':signed(change)),el('td','',fmt(p.likes)));if(platform==='tiktok'){const snapshot=historySnapshots.find(s=>Date.parse(s.updatedAt)===p.time);for(const k of ['comments','shares','saves'])row.append(el('td','',fmt(snapshot?.[k]?.[video.id])));}tbody.append(row);}
      table.append(tbody);wrap.append(table);content.append(wrap);
    }
    dialog.showModal();
  }
  function avatar(author) {
    const wrap=el('span','rank-avatar',author.name?.trim().slice(0,1)||'♪');
    if(author.avatar&&(author.avatar.startsWith('https://')||author.avatar.startsWith('img/social/'))) { const image=el('img');image.src=author.avatar;image.alt='';image.loading='lazy';image.addEventListener('error',()=>image.remove());wrap.append(image); }
    return wrap;
  }
  function clip(video) {
    const card=el('article','rank-clip'),a=link(videoURL(video.id),'','rank-clip-link');const img=el('img');const thumb=video.thumbnail&&(video.thumbnail.startsWith('https://')||video.thumbnail.startsWith('img/social/'))?video.thumbnail:platform==='youtube'?`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`:null;if(thumb){img.src=thumb;img.alt='';img.loading='lazy';img.addEventListener('error',()=>img.remove());a.append(img);}
    a.append(el('strong','',video.title||'Ролик'));
    if(video.authorName)a.append(el('small','',video.authorName));
    if(video.sourceAttribution){
      const {title,evidence}=video.sourceAttribution;
      a.append(el('small','',evidence?`Сниппет от ${title} · ${evidence.toLocaleLowerCase('ru')}`:title));
    }
    if(video.categoryLabel)a.append(el('small','',video.categoryLabel+(video.song?' · '+video.song:'')));
    if(video.status==='missing')a.append(el('small','social-warning','Не найден в последней выдаче'));
    if(Number.isFinite(Date.parse(video.publishedAt)))a.append(el('small','',new Intl.DateTimeFormat('ru-RU',{dateStyle:'medium',timeZone:'Europe/Moscow'}).format(new Date(video.publishedAt))));
    const metric=(label,value,info)=>{const row=el('small','rank-video-metric');row.append(el('span','',label),el('b',info?.value<0?'rank-metric-negative':'',value));if(info?.from)row.title=(info.newVideo?'С публикации: ':'По снимку от ')+dateTime(info.from);a.append(row);};
    metric('Просмотры',fmt(video.views));metric('24 часа',growthText(video.views24hInfo),video.views24hInfo);metric('7 дней',growthText(video.views7dInfo),video.views7dInfo);metric('В среднем/день',video.viewsPerDay==null?'Нет данных':fmt(Math.round(video.viewsPerDay)));metric('Лайки',fmt(video.likes));metric('Доля лайков',video.likeRate==null?'—':`${video.likeRate.toLocaleString('ru-RU',{maximumFractionDigits:2})}%`);
    if(platform==='tiktok'){metric('Комментарии',fmt(video.comments));metric('Репосты',fmt(video.shares));metric('Сохранения',fmt(video.saves));}
    const button=el('button','rank-history-button','📈 История');button.type='button';button.addEventListener('click',()=>showHistory(video));card.append(a,button);return card;
  }
  function mergeAuthors(original, groups, byId) {
    const channels=new Map(original.map(a=>[a.channelId,a]));
    const claimed=new Set(), merged=[];
    for(const group of groups||[]){
      const ids=[...new Set(group.channelIds||[])];
      if(!ids.length || ids.some(id=>claimed.has(id)))continue;
      const members=ids.map(id=>channels.get(id)).filter(Boolean);
      if(!members.length)continue;
      ids.forEach(id=>claimed.add(id));
      const primary=members.find(a=>a.channelId===group.primaryChannelId)||members[0];
      const videoIds=[...new Set(members.flatMap(a=>a.videoIds||[]))].filter(id=>byId.has(id));
      videoIds.sort((a,b)=>(byId.get(b).views??-1)-(byId.get(a).views??-1)||a.localeCompare(b));
      const sum=key=>{const known=videoIds.map(id=>byId.get(id)[key]).filter(n=>typeof n==='number');return known.length?known.reduce((a,b)=>a+b,0):null;};
      merged.push({...primary,name:group.name||primary.name,channelIds:members.map(a=>a.channelId),videoIds,videoCount:videoIds.length,views:sum('views'),likes:sum('likes'),bestVideoId:videoIds.find(id=>byId.get(id).views!=null)||null});
    }
    return [...merged,...original.filter(a=>!claimed.has(a.channelId)).map(a=>({...a,channelIds:[a.channelId]}))];
  }
  async function init(){
    try {
      const registryResponse=await fetch('./Data/remixes/projects.json',{cache:'no-cache'});if(!registryResponse.ok)throw new Error('projects');
      const registry=await registryResponse.json(),projects=(registry.projects||[]).filter(p=>!p.hidden&&!p.hiddenInInterface);
      const requested=new URLSearchParams(location.search).get('song');
      const project=projects.find(p=>p.id===requested)||projects.find(p=>p.id===registry.defaultProject)||projects[0];
      if(!project)throw new Error('project');
      window.RemixUX?.setProject(project.id);
      $('rank-song').textContent=project.title;
      for(const item of projects){
        const card=el('a','rank-project');card.href=`remixes.html?song=${encodeURIComponent(item.id)}`;card.dataset.project=item.id;card.dataset.social=String(Boolean(item.social));
        if(item.id===project.id)card.setAttribute('aria-current','page');
        const cover=el('span','rank-project-cover','♫');
        if(item.coverVideoId){const img=el('img');img.src=`https://i.ytimg.com/vi/${encodeURIComponent(item.coverVideoId)}/hqdefault.jpg`;img.alt='';img.addEventListener('error',()=>img.remove());cover.replaceChildren(img);}
        const copy=el('span');copy.append(el('strong','',item.title),el('small','',item.categories?'Переводы, каверы и другие Shorts':item.shortsVideoId?'Ролики зрителей':'Готовится к запуску'));card.append(cover,copy);$('rank-projects').append(card);
      }
      if(project.social){
        platform=window.RemixSocial.setup(project);
        if(platform==='all'){
          await window.RemixSocial.render(project,platform);
          return;
        }
      }
      const isTikTok=platform==='tiktok',scope=new URLSearchParams(location.search).get('scope')==='own'?'own':'ugc';
      document.querySelector('.rank-section').dataset.platform=platform;
      if(project.shortsVideoId&&!isTikTok){$('rank-create').href=youtubeURL(project.shortsVideoId);$('rank-create').hidden=false;}
      const get=async path=>{const response=await fetch(`./${path}`,{cache:'no-cache'});if(!response.ok)throw Error(path);return response.json();};
      let data,socialTrack,socialHistory;
      if(isTikTok){[socialTrack,socialHistory]=await Promise.all([get(project.social.track),get(project.social.history).catch(()=>({videos:{}}))]);data=window.RemixPlatform.tiktok(socialTrack,socialHistory,project.social.mediaBase,scope);window.RemixSocial.renderScope(project,scope,data);}
      else data=await get(project.ranking);
      const videos=data.videos||[],byId=new Map(videos.map(v=>[v.id,v]));platformVideos=byId;
      let pending=[],sourceModel=null;
      if(!isTikTok)try {
        const sourceResponse=await fetch(`./${project.sources}`,{cache:'no-cache'});
        if(sourceResponse.ok){
          const source=await sourceResponse.json();
          sourceModel=window.RemixSources.create(source.sourceDetails,data.sourceVideoMembership,videos);
          if(sourceModel)for(const video of videos)video.sourceAttribution=sourceModel.describe(video.id);
          const skip=new Set([...byId.keys(),...(source.excludeVideoIds||[]),...(data.unavailableVideoIds||[]),...(data.excludedChannelVideos||[]).map(v=>v.id)]);
          pending=[...new Set(source.manualVideoIds||[])].filter(id=>!skip.has(id)).map(id=>({id,title:'Shorts — ожидает статистику'}));
        }
      }catch{}
      let groups=[];
      if(!isTikTok)try{const response=await fetch('./Data/remixes/authors.json',{cache:'no-cache'});if(response.ok)groups=(await response.json()).authors||[];}catch{}
      const authors=mergeAuthors(data.authors||[],groups,byId);
      platformAuthors=new Map(authors.map(a=>[a.channelId,a]));
      let snapshots=data.snapshots||[];
      if(!isTikTok)try{const response=await fetch(`./${project.history}`,{cache:'no-cache'});if(response.ok)snapshots=(await response.json()).snapshots||[];}catch{}
      historySnapshots=snapshots;
      const authorsByChannel=new Map(authors.flatMap(author=>author.channelIds.map(id=>[id,author])));
      for(const v of videos){Object.assign(v,remixMetrics.calculate(v,data.updatedAt,snapshots),{authorName:authorsByChannel.get(v.channelId)?.name,categoryLabel:project.categories?.[v.category]});if(isTikTok&&(!v.observedAt||Date.parse(v.observedAt)!==Date.parse(data.updatedAt)))Object.assign(v,{views24h:null,views7d:null,views24hInfo:{value:null},views7dInfo:{value:null}});}
      for(const [value,label] of Object.entries(project.categories||{})){
        const option=el('option','',label);option.value=value;$('rank-category').append(option);
      }
      $('rank-song').textContent=project.title;
      $('rank-videos').textContent=fmt(data.stats?.videoCount??videos.length);$('rank-authors').textContent=fmt(data.updatedAt?authors.length:null);$('rank-views').textContent=fmt(data.stats?.views);$('rank-video-label').textContent='Роликов';
      const best=videos.filter(v=>v.views!=null).sort((a,b)=>b.views-a.views)[0];
      if(best){$('rank-best').textContent=fmt(best.views);$('rank-best-link').href=videoURL(best.id);$('rank-best-link').hidden=false;$('rank-best-label').hidden=true;}
      const updated=Date.parse(data.updatedAt);
      const stale=Number.isFinite(updated)&&Date.now()-updated>86400000;
      $('rank-updated').textContent=Number.isFinite(updated)?`Статистика на ${dateTime(data.updatedAt)}`:'Статистика пока отсутствует.';
      $('rank-freshness').hidden=!stale;
      const catalog=window.RemixCatalog,params=new URLSearchParams(location.search),initialRoute=catalog.resolve(params.get('mode')==='updates'?'events':params.get('mode'),isTikTok&&params.get('filter')==='pending'?'all':params.get('filter'));
      let mode=initialRoute.mode,page=1,videoFilter=initialRoute.filter,analysisSection=window.RemixAnalysisLayout.normalize(params.get('analysis')),videoSort='date',authorSort='date';
      await window.RemixJournal.load();
      const videoOptions=catalog.sortOptions;
      const options={authors:videoOptions,videos:videoOptions};
      const compareVideos=catalog.compare;
      let recentAuthorEvents;
      function authorUpdates(){
        if(recentAuthorEvents)return recentAuthorEvents;
        recentAuthorEvents=new Map();
        const latest=window.RemixEvents.collectUpdate(videos,authors,snapshots,data.updatedAt,updated);
        for(const event of latest?.events||[]){
          const author=authorsByChannel.get(event.video?.channelId);
          if(author&&!recentAuthorEvents.has(author))recentAuthorEvents.set(author,event);
        }
        return recentAuthorEvents;
      }
      function route(url,target=mode){
        const next=window.RemixAnalysisLayout.applyRoute(catalog.applyRoute(url,target,videoFilter),target,analysisSection);
        if(target!=='authors')next.searchParams.delete('author');
        return next;
      }
      function authorHref(video){
        if(!authorsByChannel.has(video.channelId))return null;
        const url=route(location.href,'authors');
        url.searchParams.set('song',project.id);
        url.searchParams.set('author',video.channelId);
        url.searchParams.delete('note');
        url.searchParams.delete('date');
        return url.href;
      }
      function updateProjectLinks(){for(const a of $('rank-projects').querySelectorAll('a')){const u=route(a.href);if(a.dataset.social==='true'){u.searchParams.set('platform',platform);if(isTikTok)u.searchParams.set('scope',scope);}else{u.searchParams.delete('platform');u.searchParams.delete('scope');}a.href=u.href;}window.RemixSocial.updateLinks();}
      const videoAge=catalog.createAgeFilter(document);
      videoAge.label.hidden=true;
      $('rank-sort').parentElement.after(videoAge.label);
      videoAge.select.addEventListener('change',()=>{page=1;renderVideos();});
      const growthFilter=$('rank-growth-filter'),growthPeriod=$('rank-growth-period'),growthInput=$('rank-growth-min'),growthError=$('rank-growth-error');
      const videoSource=sourceModel?.createFilter(document,videos.map(video=>video.id));
      if(videoSource){
        growthFilter.append(videoSource.label);
        videoSource.select.addEventListener('change',()=>{page=1;renderVideos();});
      }
      let minimumGrowth=null;
      growthPeriod.addEventListener('change',()=>{page=1;renderVideos();});
      growthInput.addEventListener('input',()=>{
        const valid=growthInput.validity.valid;
        growthInput.setAttribute('aria-invalid',String(!valid));
        growthError.hidden=valid;
        if(!valid)return;
        minimumGrowth=growthInput.value===''?null:growthInput.valueAsNumber;
        page=1;renderVideos();
      });
      const filterButtons=new Map();for(const [id,label] of catalog.filters.filter(([id])=>!isTikTok||id!=='pending')){const n=catalog.select(videos,pending,data.updatedAt,id).length,b=el('button','outline rank-filter-chip');b.type='button';b.setAttribute('aria-pressed','false');b.append(el('span','',label),el('small','',fmt(n)));b.addEventListener('click',()=>{if(mode!=='videos')return;videoFilter=id;page=1;if(id==='pending')$('rank-category').value='';history.replaceState(null,'',route(location.href));updateProjectLinks();renderVideos();window.RemixUX?.event('remix_filter',{filter_value:id,result_count:Number($('rank-count').dataset.results)});});filterButtons.set(id,b);$('rank-video-filters').append(b);}
      function renderVideos(){
        const sort=$('rank-sort').value,query=$('rank-search').value.trim().toLocaleLowerCase('ru');
        const pendingOnly=videoFilter==='pending';
        const category=pendingOnly?'':$('rank-category').value,source=catalog.select(videos,pending,data.updatedAt,videoFilter);
        videoAge.label.hidden=pendingOnly;
        growthFilter.hidden=pendingOnly;
        const age=pendingOnly?'all':videoAge.select.value,minimum=pendingOnly?null:minimumGrowth,period=growthPeriod.value;
        const snippet=pendingOnly?'all':videoSource?.select.value;
        for(const [id,b] of filterButtons)b.setAttribute('aria-pressed',String(id===videoFilter));$('rank-category-control').hidden=!project.categories||videoFilter==='pending';
        const descriptions={all:'Каталог роликов проекта. Сортировка и фильтры помогают найти нужные видео.',new:'Опубликованы за 24 часа до последнего сбора статистики.',week:'Опубликованы за 7 дней до последнего сбора статистики.',active:'Ролики с положительным известным приростом за сутки или неполный период.',popular:'Ролики, набравшие не менее 1 000 просмотров.',missing:'Ролики, для которых пока нет данных о приросте за сутки.',pending:'Добавлены в отслеживание, но ещё не включены в общую статистику.'};$('rank-description').textContent=descriptions[videoFilter];
        const ordered=source.filter(v=>{
          const growth=v[period];
          return (minimum===null||(Number.isFinite(growth)&&growth>=minimum))
            &&catalog.matchesAge(v.publishedAt,updated,age)&&(!category||v.category===category)
            &&(!sourceModel||sourceModel.matches(v.id,snippet))
            &&`${v.title||''} ${v.authorName||''} ${v.song||''} ${v.id||''}`.toLocaleLowerCase('ru').includes(query);
        }).sort((a,b)=>compareVideos(a,b,sort));
        const size=24,total=Math.max(1,Math.ceil(ordered.length/size));page=Math.min(page,total);
        const grid=el('div','rank-clips rank-video-grid');for(const v of ordered.slice((page-1)*size,page*size))grid.append(clip(v));
        $('rank-list').replaceChildren(ordered.length?grid:el('p','empty','Ролики не найдены'));
        $('rank-count').textContent=`Роликов: ${ordered.length} из ${source.length}${videoFilter!=='all'&&videoFilter!=='pending'?` · в каталоге ${videos.length}`:''}`;$('rank-count').dataset.results=ordered.length;
        const pager=$('rank-pagination');pager.hidden=total<=1;pager.replaceChildren();
        for(const [label,delta] of [['← Назад',-1],['Далее →',1]]){const button=el('button','outline',label);button.disabled=page+delta<1||page+delta>total;button.addEventListener('click',()=>{page+=delta;window.RemixUX?.event('remix_pagination',{page_number:page});renderVideos();$('rank-count').scrollIntoView({block:'nearest'});});pager.append(button);if(delta===-1)pager.append(el('span','',`${page} / ${total}`));}
      }
      function switchMode(next,linkedAuthor){
        const scrolled=$('rank-mode-start').getBoundingClientRect().top<0;
        mode=next;page=1;$('rank-search').value='';
        window.RemixUX?.section(mode);
        document.querySelector('.rank-section').dataset.mode=mode;
        updateProjectLinks();
        $('rank-category-control').hidden=mode!=='videos'||!project.categories;
        $('rank-video-filters').hidden=mode!=='videos';
        videoAge.label.hidden=mode!=='videos'||videoFilter==='pending';
        growthFilter.hidden=mode!=='videos'||videoFilter==='pending';
        for(const key of catalog.modes)$('rank-mode-'+key).setAttribute('aria-pressed',String(key===mode));
        $('rank-catalog-section').hidden=!['authors','videos'].includes(mode);
        $('rank-analysis-section').hidden=mode!=='analysis';
        $('rank-events-section').hidden=mode!=='events';
        $('rank-journal-section').hidden=mode!=='journal';
        $('rank-research-section').hidden=mode!=='research';
        $('rank-classify-section').hidden=mode!=='classify';
        if(mode!=='classify')$('rank-classify-section').replaceChildren();
        const scrollToMode=()=>requestAnimationFrame(()=>window.scrollTo({top:window.scrollY+$('rank-mode-start').getBoundingClientRect().top,behavior:'instant'}));
        if(scrolled&&!linkedAuthor)scrollToMode();
        if(mode==='classify'){window.RemixClassify.render($('rank-classify-section'),videos,data.updatedAt,project.id).then(()=>{if(scrolled&&mode==='classify')scrollToMode();});return;}
        if(mode==='research'){renderResearch(project).then(()=>{if(scrolled&&mode==='research'&&!new URLSearchParams(location.search).has('note'))scrollToMode();});return;}
        if(mode==='events'){window.RemixEvents.render($('rank-events-section'),videos,authors,snapshots,data.updatedAt,showHistory,{authorHref,project,sourceModel});if(isTikTok)window.RemixSocial.appendBatchHistory($('rank-events-section'),socialTrack,socialHistory,scope);return;}
        if(mode==='journal'){window.RemixJournal.render($('rank-journal-section'),project);return;}
        if(mode==='analysis'){
          const layout=renderAnalysis(videos,authors,snapshots,data.updatedAt,project.id,analysisSection,(id)=>{
            analysisSection=id;
            const url=window.RemixAnalysisLayout.applyRoute(location.href,'analysis',id);
            history.replaceState(null,'',url);
            updateProjectLinks();
            window.RemixUX?.event('remix_analysis_section',{analysis_section:id});
          },sourceModel);
          if(isTikTok)window.RemixSocial.appendSoundComparison(layout.groups.operational,project,videos,scope);
          const experimental=layout.groups.experimental;
          window.RemixClassify.appendAnalysis(experimental,videos,snapshots,data.updatedAt,project.id);
          const formatPanel=experimental.lastElementChild;
          if(formatPanel)experimental.children[0]?.after(formatPanel);
          return;
        }
        $('rank-heading').textContent=mode==='authors'?'Авторы':'Ролики';
        $('rank-description').textContent=mode==='authors'?'Авторы расположены по алфавиту. Сортировка меняет порядок роликов внутри каждого автора.':'Ролики без данных за выбранный период находятся в конце списка.';
        $('rank-search').placeholder=mode==='authors'?'Найти автора':'Найти ролик или автора';$('rank-search').setAttribute('aria-label',$('rank-search').placeholder);
        $('rank-sort').replaceChildren(...options[mode].map(([value,label])=>{const o=el('option','',label);o.value=value;return o;}));$('rank-sort').value=mode==='videos'?videoSort:authorSort;render(linkedAuthor);
      }
      function render(linkedAuthor){
        if(mode==='videos'){renderVideos();return;}
        $('rank-pagination').hidden=true;
        const sort=$('rank-sort').value,query=$('rank-search').value.trim().toLocaleLowerCase('ru');
        const ordered=[...authors].sort((a,b)=>a.name.localeCompare(b.name,'ru',{sensitivity:'base'})||a.channelId.localeCompare(b.channelId));
        const opened=new Set([...$('rank-list').querySelectorAll('details[open]')].map(row=>row.dataset.channel));
        const updatesByAuthor=authorUpdates();
        const rows=[];
        let linkedSummary;
        ordered.forEach(author=>{
          if(query&&!author.name.toLocaleLowerCase('ru').includes(query))return;
          const details=el('details','rank-row');const summary=el('summary','rank-summary');
          details.dataset.channel=author.channelId;
          const identity=el('span','rank-identity'),copy=el('span','rank-name');
          const site=isTikTok?'TikTok':'YouTube';
          copy.append(el('strong','',author.name),el('small','',author.channelIds.length>1?`${site} · ${author.channelIds.length} канала`:`${site} · ${author.channelId.slice(-6)}`));
          const update=updatesByAuthor.get(author);
          if(update)copy.append(el('small','rank-author-update',`Последний замер · ${update.label}`));
          identity.append(avatar(author),copy);
          summary.append(identity,el('span','rank-expand','⌄'));
          const body=el('div','rank-details');const actions=el('div','rank-actions');author.channelIds.forEach((id,i)=>actions.append(link(channelURL(id),author.channelIds.length>1?`Канал ${i+1}`:'Канал автора','outline')));
          if(author.bestVideoId)actions.append(link(videoURL(author.bestVideoId),'Ролик с макс. просмотрами','outline'));
          body.append(actions);details.append(summary,body);
          const loadClips=()=>{if(!details.open||body.dataset.loaded)return;body.dataset.loaded='true';const grid=el('div','rank-clips');for(const v of (author.videoIds||[]).map(id=>byId.get(id)).filter(Boolean).sort((a,b)=>compareVideos(a,b,sort)))grid.append(clip(v));body.append(grid);};
          details.addEventListener('toggle',loadClips);
          if(author===linkedAuthor)linkedSummary=summary;
          if(author===linkedAuthor||opened.has(author.channelId)){details.open=true;loadClips();}
          rows.push(details);
        });
        $('rank-list').replaceChildren(...rows);if(!rows.length)$('rank-list').append(el('p','empty','Авторы не найдены'));
        $('rank-count').textContent=`Авторов: ${rows.length} из ${authors.length}`;$('rank-count').dataset.results=rows.length;
        if(linkedSummary)requestAnimationFrame(()=>{
          if(mode!=='authors'||!linkedSummary.isConnected)return;
          linkedSummary.focus({preventScroll:true});
          linkedSummary.scrollIntoView({block:'start',behavior:'instant'});
        });
      }
      $('rank-category').addEventListener('change',()=>{page=1;render();window.RemixUX?.event('remix_filter',{filter_value:$('rank-category').value||'all',result_count:Number($('rank-count').dataset.results)});});$('rank-sort').addEventListener('change',()=>{page=1;if(mode==='videos')videoSort=$('rank-sort').value;else authorSort=$('rank-sort').value;render();window.RemixUX?.event('remix_sort',{sort_order:$('rank-sort').value});});$('rank-search').addEventListener('input',()=>{page=1;render();if($('rank-search').value.trim())window.RemixUX?.search(Number($('rank-count').dataset.results));else window.RemixUX?.cancelSearch();});
      for(const key of catalog.modes)$('rank-mode-'+key).addEventListener('click',()=>{const url=new URL(location.href);url.searchParams.delete('note');url.searchParams.delete('date');history.replaceState(null,'',route(url,key));switchMode(key);});
      history.replaceState(null,'',route(location.href,initialRoute.mode));
      const linkedAuthor=initialRoute.mode==='authors'?authorsByChannel.get(params.get('author')):null;
      switchMode(initialRoute.mode,linkedAuthor);
    }catch{ const error=$('rank-load-error');error.textContent='Не удалось загрузить статистику. Обновите страницу.';error.hidden=false;$('rank-count').textContent=error.textContent;window.RemixUX?.event('remix_load_error',{error_area:'ranking'}); }
  }
  init();
})();
