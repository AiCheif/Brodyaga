(() => {
  'use strict';
  const isTikTok=new URLSearchParams(location.search).get('platform')==='tiktok',key=isTikTok?'brodyaga-tiktok-classifications-v1':'brodyaga-remix-classifications-v1',day=86400000;
  const fields={
    format:{label:'Основной формат',options:{performance:'Исполнение',story:'Мини-история',humor:'Юмор',clip:'Музыкальный клип',promo:'Проморолик',other:'Другое',unknown:'Не определено'}},
    nika:{label:'Ника в кадре',options:{real:'Да, реальная съёмка',image:'Образ / фото / ИИ',no:'Нет',unknown:'Не определено'}},
    visuals:{label:'Видеоряд',options:{footage:'Видеосъёмка',photos:'Фотографии',ai:'ИИ / анимация',mixed:'Смешанный',unknown:'Не определено'}},
    editing:{label:'Монтаж',options:{static:'Статичный',dynamic:'Динамичный',story:'Сюжетный',unknown:'Не определено'}},
    themes:{label:'Тематика (можно несколько)',multi:true,options:{love:'Любовь',folk:'Народные мотивы',nature:'Природа',animals:'Животные',daily:'Повседневность',fantasy:'Сказка',humor:'Юмор',other:'Другое',unknown:'Не определено'}},
    sourceClip:{label:'Фрагмент исходного клипа Ники',options:{full:'Основной видеоряд',overlay:'Наложение на другой видеоряд',insert:'Отдельная вставка',none:'Нет',unknown:'Не определено'}},
    overlay:{label:'Текст в самом видео (можно несколько)',multi:true,options:{title:'Название песни',performer:'Имя исполнительницы',lyrics:'Слова песни',original:'Собственные высказывания автора',call:'Призыв к действию',none:'Нет текста',unknown:'Не определено'}},
    cta:{label:'Призыв внутри видео (можно несколько)',multi:true,options:{presave:'Пресейв / слушать песню',remix:'Снять ремикс',subscribe:'Подписаться',comment:'Комментарий / лайк',none:'Нет призыва',unknown:'Не определено'}},
    publicationCta:{label:'Призыв в заголовке / описании (можно несколько)',multi:true,options:{presave:'Пресейв / слушать песню',remix:'Снять ремикс',subscribe:'Подписаться',comment:'Комментарий / лайк',none:'Нет призыва',unknown:'Не определено'}}
  };
  Object.assign(fields,{
    media:{label:'Основа видеоряда',multi:true,options:{footage:'Видеосъёмка',photo:'Фото',graphic:'Графика',ai:'ИИ (подтверждено)',unknown:'Не определено'}},
    subjects:{label:'Объекты в кадре',multi:true,options:{nika:'Ника',people:'Другие люди',animals:'Животные',nature:'Природа',city:'Город / здания',objects:'Предметы',cover:'Обложка',unknown:'Не определено'}},
    nikaMedia:{label:'Как показана Ника',multi:true,options:{video:'Видео',photo:'Фотография',stylized:'Стилизованный образ',none:'Нет',unknown:'Не определено'}},
    nikaSource:{label:'Материалы Ники',multi:true,options:{snippet:'Сниппет',stream:'Эфир',studio:'Студия',photoshoot:'Фотосессия',sign:'Сигна',cover:'Обложка',other:'Другие съёмки',none:'Нет',unknown:'Не определено'}},
    composition:{label:'Композиция',multi:true,options:{full:'Полный экран',overlay:'Наложение',collage:'Коллаж',split:'Разделённый экран',inset:'Картинка в картинке',unknown:'Не определено'}},
    motion:{label:'Динамика',multi:true,options:{still:'Неподвижное изображение',continuous:'Непрерывная съёмка',animation:'Анимация / движение изображения',cuts:'Смена сцен',unknown:'Не определено'}},
    effects:{label:'Визуальные эффекты',multi:true,options:{snow:'Снег',glow:'Свечение',particles:'Частицы',frame:'Рамки',transitions:'Переходы',other:'Другие',none:'Нет',unknown:'Не определено'}},
    opening:{label:'Начальный кадр',multi:true,options:{face:'Лицо',person:'Человек',nature:'Пейзаж',city:'Город',objects:'Предметы',text:'Текст',cover:'Обложка',other:'Другое',unknown:'Не определено'}},
    confidence:{label:'Уверенность разметки',options:{high:'Высокая',medium:'Средняя',low:'Низкая',unknown:'Не определено'}}
  });
  fields.themes.options.holiday='Праздники';fields.overlay.options.date='Дата премьеры';fields.overlay.options.other='Другой текст';fields.cta.options.poll='Опрос / реакция';fields.publicationCta.options.poll='Опрос / реакция';
  const newFields=['media','subjects','nikaMedia','nikaSource','composition','motion','effects','opening','confidence'];
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const fmt=n=>Number.isFinite(n)?n.toLocaleString('ru-RU'):'—';
  const validId=id=>isTikTok?/^\d{19}$/.test(id):/^[\w-]{11}$/.test(id);
  let published={},local={},loaded=null,storageError=false;
  let samplesPromise;
  async function loadSample(projectId){if(isTikTok)return null;samplesPromise??=fetch('./Data/remixes/classification-samples.json',{cache:'no-cache'}).then(r=>{if(!r.ok)throw Error('sample registry');return r.json();}).then(r=>r?.schemaVersion===1&&r.projects?r.projects:{}).catch(()=>{samplesPromise=null;return {};});const sample=(await samplesPromise)[projectId];return sample?.schemaVersion===1&&Array.isArray(sample.items)&&Array.isArray(sample.strata)?sample:null;}
  function normalize(data){
    if(![1,2,3].includes(data?.schemaVersion)||!data.records||typeof data.records!=='object'||Array.isArray(data.records))throw Error('Неверный формат файла.');
    const records=Object.create(null);
    for(const [id,raw] of Object.entries(data.records)){
      let input=raw;
      if(!validId(id)||!input||typeof input!=='object')throw Error('Некорректная запись: '+id);
      if(data.schemaVersion===1){const original=Array.isArray(input.overlay)&&input.overlay.includes('original');const overlay=original?input.overlay.filter(v=>v!=='original'):input.overlay;input={...input,sourceClip:'unknown',overlay:overlay?.length?overlay:['unknown'],cta:['unknown'],publicationCta:['unknown'],legacy:{overlay:input.overlay,cta:input.cta},review:[...(original?['overlay']:[]),'cta','publicationCta']};}
      const rec={updatedAt:typeof input.updatedAt==='string'&&Number.isFinite(Date.parse(input.updatedAt))?input.updatedAt:'1970-01-01T00:00:00Z'};
      input={...input};for(const name of newFields)if(input[name]==null)input[name]=fields[name].multi?['unknown']:'unknown';
      for(const [name,field] of Object.entries(fields)){
        const value=input[name];if(field.multi){if(!Array.isArray(value)||!value.length||value.some(v=>!Object.hasOwn(field.options,v)))throw Error('Некорректное поле: '+name);const unique=[...new Set(value)];if(unique.length>1&&(unique.includes('unknown')||unique.includes('none')))throw Error('Несовместимые признаки: '+name);rec[name]=unique;}
        else {if(!Object.hasOwn(field.options,value))throw Error('Некорректное поле: '+name);rec[name]=value;}
      }
      if(input.durationSeconds!=null){if(!Number.isFinite(input.durationSeconds)||input.durationSeconds<=0||input.durationSeconds>1800)throw Error('Некорректная длительность');rec.durationSeconds=input.durationSeconds;}
      if(input.legacy)rec.legacy=input.legacy;
      if(input.previous)rec.previous=input.previous;
      for(const name of ['description','screenText','method'])if(typeof input[name]==='string')rec[name]=input[name];
      if(Number.isInteger(input.sceneChanges)&&input.sceneChanges>=0)rec.sceneChanges=input.sceneChanges;
      rec.review=[...new Set([...(Array.isArray(input.review)?input.review.filter(v=>Object.hasOwn(fields,v)):[]),...newFields.filter(n=>fields[n].multi?rec[n].includes('unknown'):rec[n]==='unknown')])];
      records[id]=rec;
    }
    return records;
  }
  function merged(){const result={...published};for(const [id,rec] of Object.entries(local))if(!result[id]||Date.parse(rec.updatedAt)>Date.parse(result[id].updatedAt))result[id]=rec;return result;}
  function persist(){try{localStorage.setItem(key,JSON.stringify({schemaVersion:3,records:local}));storageError=false;}catch{storageError=true;}return !storageError;}
  async function load(){
    if(!loaded)loaded=(async()=>{try{const raw=localStorage.getItem(key);if(raw)local=normalize(JSON.parse(raw));}catch{storageError=true;}
      try{const response=await fetch(isTikTok?'./Data/social/classifications/tiktok.json':'./Data/remixes/classifications.json',{cache:'no-cache'});if(!response.ok)throw Error('registry');published=normalize(await response.json());}catch{published={};}return merged();})();
    await loaded;return merged();
  }
  function exportFile(){const blob=new Blob([JSON.stringify({schemaVersion:3,records:merged()},null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download=isTikTok?'tiktok-classifications.json':'classifications.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function queue(videos,records,end,age,order,show){
    const range={all:[0,Infinity],recent:[0,1],early:[1,3],mid:[3,7],older:[7,14],archive:[14,Infinity]}[age]||[0,Infinity];
    const clips=videos.filter(v=>validId(v.id)&&v.publishedAt).filter(v=>{if(age==='all')return true;const n=(end-Date.parse(v.publishedAt))/day;return n>=range[0]&&n<range[1];});
    const visible=items=>items.filter(v=>show==='all'||(show==='review'?records[v.id]?.review?.length:!records[v.id]));
    const score=v=>Number.isFinite(v.views)?v.views:null;
    if(order==='new')return visible(clips.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||a.id.localeCompare(b.id)));
    const sorted=clips.sort((a,b)=>{const x=score(a),y=score(b);if(x===null||y===null)return x===y?a.id.localeCompare(b.id):x===null?1:-1;return (order==='low'?x-y:y-x)||a.id.localeCompare(b.id);});
    return visible(sorted);
  }
  async function render(root,videos,updatedAt,projectId){
    root.replaceChildren(el('h2','','Классификация роликов'),el('p','rank-analysis-note','Разметка 3.0: расширенные визуальные признаки, начальный кадр и описание. Старые записи сохранены; новые поля требуют уточнения. Разметка сохраняется в браузере. Экспортируйте JSON для публикации.'));
    const loading=el('p','rank-analysis-note','Загрузка разметки…');root.append(loading);const [,sample]=await Promise.all([load(),loadSample(projectId)]);if(!root.contains(loading))return;loading.remove();
    const end=Date.parse(updatedAt),bar=el('div','rank-classify-toolbar'),age=el('select'),order=el('select'),show=el('select');
    function select(node,label,choices,value){node.setAttribute('aria-label',label);for(const [k,text] of Object.entries(choices)){const o=el('option','',text);o.value=k;node.append(o);}node.value=value;const box=el('label','rank-classify-control');box.append(el('span','',label),node);bar.append(box);}
    select(age,'Возраст роликов',{all:'Любой возраст',recent:'До суток',early:'1–3 дня',mid:'3–7 дней',older:'7–14 дней',archive:'14+ дней'},'all');
    const queues={...(sample?{sample:`Исследовательская выборка (${sample.items.length})`}:{}),...(sample?.supplement?.items?.length?{supplement:`Дополнительно: другие авторы (${sample.supplement.items.length})`}:{}),new:'Сначала новые',high:'По просмотрам: больше',low:'По просмотрам: меньше'};select(order,'Очередь',queues,sample?'sample':'new');
    select(show,'Показать',{todo:'Без разметки',review:'Требуют уточнения',all:'Все ролики'},'todo');
    const progress=el('div','rank-classify-progress'),status=el('p','rank-classify-status');status.setAttribute('role','status');
    const actions=el('div','rank-classify-actions'),exportBtn=el('button','outline','Экспорт JSON'),importBtn=el('button','outline','Импорт JSON'),file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
    exportBtn.type=importBtn.type='button';exportBtn.onclick=exportFile;importBtn.onclick=()=>file.click();actions.append(exportBtn,importBtn,file);const methodology=el('details','rank-study-more rank-sample-method');if(sample){methodology.append(el('summary','','Как сформирована выборка'),el('p','rank-analysis-note',`Зафиксирована на ${new Intl.DateTimeFormat('ru-RU',{dateStyle:'long',timeStyle:'short',timeZone:'Europe/Moscow'}).format(new Date(sample.sourceUpdatedAt))} МСК: ${sample.sampleSize} из ${sample.population} роликов, ${sample.strata.length} групп по возрасту и накопленным просмотрам, ${sample.sampleAuthors} из ${sample.populationAuthors} авторов. Внутри групп случайный систематический отбор с учётом авторов. Состав и очередность неизменны после обновлений.`),el('p','rank-analysis-note',`Дополнительные ${sample.supplement?.items?.length||0} роликов для авторов, не попавших в основную выборку, не включаются в её статистические оценки. При исчезновении ролика из каталога он не заменяется автоматически.`));}else methodology.append(el('summary','','Как начать исследование'),el('p','rank-analysis-note','Для этого проекта фиксированная выборка пока не создана. Ручная очередь удобна для просмотра, но не является случайной выборкой.'));
    const strataProgress=el('div','rank-sample-strata');if(sample)methodology.append(strataProgress);root.append(progress,bar,methodology,actions,status);const content=el('div');root.append(content);
    let active=null,skipped=new Set(),offset=0;
    const byId=new Map(videos.map(v=>[v.id,v])),isFixed=()=>order.value==='sample'||order.value==='supplement';
    function updateProgress(){const records=merged(),count=videos.filter(v=>records[v.id]).length;progress.replaceChildren();let topCount=count,topTotal=videos.length;if(sample){const s=window.RemixSample.status(sample,videos,records);topCount=s.classified;topTotal=s.total;progress.append(el('strong','',`Исследовательская выборка: ${s.classified} из ${s.total}`));if(s.missing)progress.append(el('small','',`В каталоге отсутствует ${s.missing} роликов — замена не производится.`));const extra=sample.supplement?.items||[];if(extra.length)progress.append(el('small','',`Дополнительная выборка: ${extra.filter(v=>records[v.id]).length} из ${extra.length}`));progress.append(el('small','',`Всего в текущем каталоге размечено: ${count} из ${videos.length}`));strataProgress.replaceChildren();for(const s of window.RemixSample.status(sample,videos,records).strata){const row=el('div','rank-sample-stratum');row.append(el('span','',`${s.ageLabel} · ${s.viewsLabel}`),el('span','',`${s.classified} / ${s.selected} · из ${s.population}`));strataProgress.append(row);}}else progress.append(el('strong','',`Размечено ${count} из ${videos.length}`));const track=el('div','rank-classify-track'),fill=el('div');fill.style.width=(topTotal?100*topCount/topTotal:0)+'%';track.append(fill);progress.append(track);}
    function available(){const records=merged();if(isFixed()){const items=order.value==='sample'?sample?.items:sample?.supplement?.items;return (items||[]).map(v=>byId.get(v.id)).filter(v=>v&&(show.value==='all'||(show.value==='review'?records[v.id]?.review?.length:!records[v.id]))&&!skipped.has(v.id));}return queue(videos,records,end,age.value,order.value,show.value).filter(v=>!skipped.has(v.id));}
    function draw(id,scroll=false){
      updateProgress();content.replaceChildren();const records=merged(),clips=available();
      if(!clips.length){active=null;const msg=el('div','rank-empty',skipped.size?'В этой очереди больше нет роликов.':'В выбранной группе нет подходящих роликов.');if(skipped.size){const btn=el('button','outline','Вернуть пропущенные');btn.onclick=()=>{skipped.clear();offset=0;draw();};msg.append(btn);}content.append(msg);return;}
      const found=id?clips.findIndex(v=>v.id===id):-1;offset=found>=0?found:Math.min(offset,clips.length-1);const video=clips[offset];active=video.id;const prior=records[video.id];
      const shell=el('div','rank-classify-grid'),preview=el('div','rank-classify-preview'),a=el('a','outline rank-classify-external',`Открыть на ${isTikTok?'TikTok':'YouTube'} ↗`);
      a.href=isTikTok?video.url:`https://www.youtube.com/shorts/${video.id}`;a.target='_blank';a.rel='noopener noreferrer';
      const player=el('iframe','rank-classify-player');
      player.title=`YouTube: ${video.title||'Shorts'}`;
      player.src=`https://www.youtube.com/embed/${video.id}?playsinline=1&rel=0`;
      player.allow='accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
      player.allowFullscreen=true;player.referrerPolicy='strict-origin-when-cross-origin';
      if(isTikTok){if(video.thumbnail){const cover=el('img','rank-classify-cover');cover.src=video.thumbnail;cover.alt='Обложка ролика';preview.append(cover);}preview.append(el('p','rank-analysis-note','Откройте ролик на TikTok для просмотра, затем заполните разметку.'));}else preview.append(player);
      preview.append(a,el('strong','',video.title||'Ролик'),el('p','rank-analysis-note',isFixed()?'Статистика скрыта, чтобы не влиять на оценку содержания.':`${video.authorName||video.channelTitle||''} · ${fmt(video.views)} просмотров · ${fmt(video.likes)} лайков`),el('p','rank-analysis-note',`${offset+1} из ${clips.length} в очереди${prior?' · уже размечен':''}`));
      const previous=el('button','outline','← Предыдущий'),next=el('button','outline','Пропустить →');previous.type=next.type='button';previous.disabled=offset===0;previous.onclick=()=>{offset--;draw(null,true);};next.onclick=()=>{if(show.value==='all'){offset=(offset+1)%clips.length;draw(null,true);}else{skipped.add(video.id);draw(null,true);}};const nav=el('div','rank-classify-actions');nav.append(previous,next);preview.append(nav);
      const form=el('form','rank-classify-form'),controls={};
      if(prior?.review?.length)form.append(el('p','rank-analysis-note','Уточните отмеченные поля. Старые значения сохранены в исходной разметке.'));
      for(const [name,field] of Object.entries(fields)){
        const caption=field.label+(prior?.review?.includes(name)?' · уточнить':'');
if(!field.multi){const label=el('label','rank-classify-control'),input=el('select');input.required=name==='format';const placeholder=el('option','','Выберите…');placeholder.value='';input.append(placeholder);for(const [k,text] of Object.entries(field.options)){const o=el('option','',text);o.value=k;input.append(o);}input.value=prior?.[name]||'';label.append(el('span','',caption),input);controls[name]=()=>input.value||'unknown';form.append(label);}
        else{const group=el('fieldset','rank-classify-fieldset');group.append(el('legend','',caption));const options=el('div','rank-classify-chips'),checks=[];for(const [k,text] of Object.entries(field.options)){const label=el('label','rank-classify-chip'),input=el('input');input.type='checkbox';input.value=k;input.checked=prior?.[name]?.includes(k)||false;checks.push(input);input.onchange=()=>{if(!input.checked)return;if(k==='none'||k==='unknown')checks.forEach(c=>{if(c!==input)c.checked=false;});else checks.forEach(c=>{if(c.value==='none'||c.value==='unknown')c.checked=false;});};label.append(input,el('span','',text));options.append(label);}group.append(options);form.append(group);controls[name]=()=>{const values=checks.filter(c=>c.checked).map(c=>c.value);return values.length?values:['unknown'];};}
      }
      const duration=el('input');duration.type='number';duration.min='1';duration.max='1800';duration.step='1';duration.placeholder='Неизвестно';const automatic=Number.isFinite(video.durationSeconds)&&video.durationSeconds>0;duration.value=automatic?Math.round(video.durationSeconds):prior?.durationSeconds||'';duration.readOnly=automatic;const label=el('label','rank-classify-control');label.append(el('span','',automatic?`Длительность, сек (из ${isTikTok?'TikTok':'YouTube'})`:'Длительность, сек (если известна)'),duration);form.append(label);
      const details={};for(const [name,caption] of [['description','Описание видеоряда'],['screenText','Текст с экрана']]){const input=el('textarea');input.rows=3;input.value=prior?.[name]||'';const l=el('label','rank-classify-control');l.append(el('span','',caption),input);form.append(l);details[name]=input;}
      const changes=el('input');changes.type='number';changes.min='0';changes.step='1';changes.value=prior?.sceneChanges??'';const changesLabel=el('label','rank-classify-control');changesLabel.append(el('span','','Число смен сцен (если известно)'),changes);form.append(changesLabel);
      const save=el('button','primary','Сохранить и далее →');save.type='submit';form.append(save);form.onsubmit=e=>{e.preventDefault();const record={...prior,updatedAt:new Date().toISOString(),review:[],method:'manual'};for(const [name,get] of Object.entries(controls)){record[name]=get();if(record[name]==='unknown'||record[name]?.includes('unknown'))record.review.push(name);}for(const [name,input] of Object.entries(details))record[name]=input.value.trim();if(changes.value!=='')record.sceneChanges=Number(changes.value);else delete record.sceneChanges;if(duration.value)record.durationSeconds=Number(duration.value);local={...local,[video.id]:record};const ok=persist();status.textContent=ok?'Разметка сохранена.':'Не удалось сохранить в браузере — экспортируйте JSON до выхода.';if(show.value==='all')offset=(offset+1)%clips.length;draw(null,true);};shell.append(preview,form);content.append(shell);if(scroll)shell.scrollIntoView({block:'start',behavior:'smooth'});
    }
    file.onchange=async()=>{try{const selected=file.files[0];if(!selected)return;const incoming=normalize(JSON.parse(await selected.text())),current=merged();let n=0;for(const [id,rec] of Object.entries(incoming)){if(!current[id]||Date.parse(rec.updatedAt)>Date.parse(current[id].updatedAt)){local[id]=rec;n++;}}const ok=persist();status.textContent=`Импортировано: ${n}. ${ok?'':'Сохранение недоступно — экспортируйте JSON.'}`;draw(active);}catch(error){status.textContent='Ошибка импорта: '+error.message;}finally{file.value='';}};
    const updateAge=()=>{age.disabled=isFixed();if(age.disabled)age.value='all';};for(const input of [age,order,show])input.onchange=()=>{updateAge();skipped.clear();offset=0;draw();};updateAge();
    if(storageError)status.textContent='Локальное сохранение недоступно. Проверьте настройки браузера.';draw();
  }
  async function appendAnalysis(root,videos,snapshots,updatedAt,projectId){
    const box=el('section','rank-analysis-panel');box.append(el('h3','','Эффективность форматов'));root.append(box);const [records,fixed]=await Promise.all([load(),loadSample(projectId)]);if(!root.contains(box))return;
    const classified=videos.filter(v=>records[v.id]),startLink=el('a','outline rank-formats-link',classified.length?'Продолжить разметку →':'Начать разметку →');const target=new URL(location.href);target.searchParams.set('mode','classify');target.searchParams.set('song',projectId);startLink.href=target.href;if(!classified.length){box.append(el('p','rank-analysis-note','Разметьте ролики во вкладке «Разметка». Здесь появится сравнение форматов и творческих признаков.'),startLink);return;}
    const controls=el('div','rank-classify-toolbar'),fieldSelect=el('select'),ageSelect=el('select'),poolSelect=el('select');
    const add=(node,label,choices,selected)=>{const wrapper=el('label','rank-classify-control');wrapper.append(el('span','',label),node);for(const [value,text] of Object.entries(choices)){const option=el('option','',text);option.value=value;node.append(option);}node.value=selected;controls.append(wrapper);};
    add(fieldSelect,'Признак',Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.label.replace(' (можно несколько)','')])),'visuals');
    add(ageSelect,'Контрольный возраст',Object.fromEntries(window.RemixStudies.checkpoints.map(([age])=>[age,age>=168?`${age/24} дней`:`${age} ч`])),'24');
    add(poolSelect,'Размеченная группа',{...(fixed?{sample:'Основная случайная выборка'}:{}),...(fixed?.supplement?.items?.length?{supplement:'Дополнительные авторы'}:{}),all:'Все размеченные'},fixed?'sample':'all');
    box.append(el('p','rank-analysis-note',`Размечено ${classified.length} из ${videos.length} роликов. Сравниваются только реальные контрольные замеры одинакового возраста. Результаты описательные и не взвешены; для оценок всего каталога нужны веса страт и полноценная разметка основной выборки. Дополнительные ролики не смешиваются с основной выборкой.`),controls);const data=el('div');box.append(data);
    const median=values=>{const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length?(a[i]+a[Math.floor((a.length-1)/2)])/2:null;};
    const end=Date.parse(updatedAt),samples=window.RemixStudies.ageSamples(classified,window.RemixStudies.histories(classified,snapshots,updatedAt),end),primary=new Set(fixed?.items?.map(v=>v.id)||[]),extra=new Set(fixed?.supplement?.items?.map(v=>v.id)||[]);
    function draw(){data.replaceChildren();const sample=samples.find(d=>d.age===Number(ageSelect.value)),group=classified.filter(v=>poolSelect.value==='all'||(poolSelect.value==='sample'?primary:extra).has(v.id)),field=fields[fieldSelect.value],rows=[];const pending=group.filter(v=>records[v.id].review?.includes(fieldSelect.value)).length;if(pending)data.append(el('p','rank-analysis-note',`Исключено из сравнения до уточнения этого признака: ${pending}.`));for(const [code,label] of Object.entries(field.options)){const subset=group.filter(v=>!records[v.id].review?.includes(fieldSelect.value)&&(field.multi?records[v.id][fieldSelect.value].includes(code):records[v.id][fieldSelect.value]===code));if(!subset.length)continue;const eligible=subset.filter(v=>Number.isFinite(Date.parse(v.publishedAt))&&end-Date.parse(v.publishedAt)>=sample.age*3600000),views=eligible.filter(v=>sample.values.has(v.id)).map(v=>sample.values.get(v.id)),likes=eligible.filter(v=>sample.likeObservations.has(v.id)).map(v=>sample.likeObservations.get(v.id).likes);rows.push({label,count:subset.length,eligible:eligible.length,measured:views.length,median:median(views),likesMeasured:likes.length,medianLikes:median(likes)});}rows.sort((a,b)=>b.count-a.count);
      if(!rows.length){data.append(el('p','rank-empty','Для выбранного возраста пока нет размеченных роликов.'));return;}
      for(const row of rows){const item=el('div','rank-classify-comparison');item.append(el('strong','',row.label));for(const [label,value] of [['Роликов',fmt(row.count)],['Замеры просмотров',`${fmt(row.measured)} / ${fmt(row.eligible)}`],['Медиана просмотров',fmt(row.median)],['Медиана лайков (замеров)',`${fmt(row.medianLikes)} (${fmt(row.likesMeasured)})`]]){const cell=el('div');cell.append(el('small','',label),el('b','',value));item.append(cell);}data.append(item);}
    }fieldSelect.onchange=ageSelect.onchange=poolSelect.onchange=draw;draw();box.append(startLink);
  }
  window.RemixClassify={render,load,fields,queue,appendAnalysis,normalize};
})();
