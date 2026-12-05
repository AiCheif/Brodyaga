(() => {
  'use strict';
  const key='brodyaga-remix-classifications-v1',day=86400000;
  const fields={
    format:{label:'Основной формат',options:{performance:'Исполнение',story:'Мини-история',humor:'Юмор',clip:'Музыкальный клип',promo:'Проморолик',other:'Другое',unknown:'Не определено'}},
    nika:{label:'Ника в кадре',options:{real:'Да, реальная съёмка',image:'Образ / фото / ИИ',no:'Нет',unknown:'Не определено'}},
    visuals:{label:'Видеоряд',options:{footage:'Видеосъёмка',photos:'Фотографии',ai:'ИИ / анимация',mixed:'Смешанный',unknown:'Не определено'}},
    editing:{label:'Монтаж',options:{static:'Статичный',dynamic:'Динамичный',story:'Сюжетный',unknown:'Не определено'}},
    themes:{label:'Тематика (можно несколько)',multi:true,options:{love:'Любовь',folk:'Народные мотивы',nature:'Природа',animals:'Животные',daily:'Повседневность',fantasy:'Сказка',humor:'Юмор',other:'Другое',unknown:'Не определено'}},
    overlay:{label:'Текст на экране (можно несколько)',multi:true,options:{title:'Название песни',lyrics:'Слова песни',original:'Авторский текст',none:'Нет текста',unknown:'Не определено'}},
    cta:{label:'Призыв к действию (можно несколько)',multi:true,options:{presave:'Пресейв / слушать песню',remix:'Снять ремикс',subscribe:'Подписаться',comment:'Комментарий / лайк',none:'Нет призыва',unknown:'Не определено'}}
  };
  const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!=null)n.textContent=text;return n;};
  const fmt=n=>Number.isFinite(n)?n.toLocaleString('ru-RU'):'—';
  const validId=id=>/^[\w-]{11}$/.test(id);
  let published={},local={},loaded=null,storageError=false;
  function normalize(data){
    if(data?.schemaVersion!==1||!data.records||typeof data.records!=='object'||Array.isArray(data.records))throw Error('Неверный формат файла.');
    const records=Object.create(null);
    for(const [id,input] of Object.entries(data.records)){
      if(!validId(id)||!input||typeof input!=='object')throw Error('Некорректная запись: '+id);
      const rec={updatedAt:typeof input.updatedAt==='string'&&Number.isFinite(Date.parse(input.updatedAt))?input.updatedAt:'1970-01-01T00:00:00Z'};
      for(const [name,field] of Object.entries(fields)){
        const value=input[name];if(field.multi){if(!Array.isArray(value)||!value.length||value.some(v=>!Object.hasOwn(field.options,v)))throw Error('Некорректное поле: '+name);const unique=[...new Set(value)];if(unique.length>1&&(unique.includes('unknown')||unique.includes('none')))throw Error('Несовместимые признаки: '+name);rec[name]=unique;}
        else {if(!Object.hasOwn(field.options,value))throw Error('Некорректное поле: '+name);rec[name]=value;}
      }
      if(input.durationSeconds!=null){if(!Number.isFinite(input.durationSeconds)||input.durationSeconds<=0||input.durationSeconds>1800)throw Error('Некорректная длительность');rec.durationSeconds=input.durationSeconds;}
      records[id]=rec;
    }
    return records;
  }
  function merged(){const result={...published};for(const [id,rec] of Object.entries(local))if(!result[id]||Date.parse(rec.updatedAt)>=Date.parse(result[id].updatedAt))result[id]=rec;return result;}
  function persist(){try{localStorage.setItem(key,JSON.stringify({schemaVersion:1,records:local}));storageError=false;}catch{storageError=true;}return !storageError;}
  async function load(){
    if(!loaded)loaded=(async()=>{try{const raw=localStorage.getItem(key);if(raw)local=normalize(JSON.parse(raw));}catch{storageError=true;}
      try{const response=await fetch('./Data/remixes/classifications.json',{cache:'no-cache'});if(!response.ok)throw Error('registry');published=normalize(await response.json());}catch{published={};}return merged();})();
    await loaded;return merged();
  }
  function exportFile(){const blob=new Blob([JSON.stringify({schemaVersion:1,records:merged()},null,2)+'\n'],{type:'application/json'}),url=URL.createObjectURL(blob),a=el('a');a.href=url;a.download='classifications.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
  function queue(videos,records,end,age,order,show){
    const range={all:[0,Infinity],recent:[0,1],early:[1,3],mid:[3,7],older:[7,14],archive:[14,Infinity]}[age]||[0,Infinity];
    const clips=videos.filter(v=>validId(v.id)&&v.publishedAt).filter(v=>{if(age==='all')return true;const n=(end-Date.parse(v.publishedAt))/day;return n>=range[0]&&n<range[1];});
    const visible=items=>items.filter(v=>show==='all'||!records[v.id]);
    const score=v=>Number.isFinite(v.views)?v.views:null;
    if(order==='new')return visible(clips.sort((a,b)=>Date.parse(b.publishedAt)-Date.parse(a.publishedAt)||a.id.localeCompare(b.id)));
    const sorted=clips.sort((a,b)=>{const x=score(a),y=score(b);if(x===null||y===null)return x===y?a.id.localeCompare(b.id):x===null?1:-1;return (order==='low'?x-y:y-x)||a.id.localeCompare(b.id);});
    if(order!=='sample')return visible(sorted);
    const measured=sorted.filter(v=>score(v)!==null),top=measured.slice(0,20),bottom=measured.slice(20).slice(-20).reverse();
    return visible([...top,...bottom]);
  }
  async function render(root,videos,updatedAt){
    root.replaceChildren(el('h2','','Классификация роликов'),el('p','rank-analysis-note','Оценивайте содержание после просмотра ролика. Разметка сохраняется в этом браузере. Экспортируйте JSON для публикации в общем каталоге.'));
    const loading=el('p','rank-analysis-note','Загрузка разметки…');root.append(loading);await load();if(!root.contains(loading))return;loading.remove();
    const end=Date.parse(updatedAt),bar=el('div','rank-classify-toolbar'),age=el('select'),order=el('select'),show=el('select');
    function select(node,label,choices,value){node.setAttribute('aria-label',label);for(const [k,text] of Object.entries(choices)){const o=el('option','',text);o.value=k;node.append(o);}node.value=value;const box=el('label','rank-classify-control');box.append(el('span','',label),node);bar.append(box);}
    select(age,'Возраст роликов',{all:'Любой возраст',recent:'До суток',early:'1–3 дня',mid:'3–7 дней',older:'7–14 дней',archive:'14+ дней'},'mid');
    select(order,'Очередь',{sample:'20 лучших + 20 слабых',high:'По просмотрам: больше',low:'По просмотрам: меньше',new:'Сначала новые'},'sample');
    select(show,'Показать',{todo:'Без разметки',all:'Все ролики'},'todo');
    const progress=el('div','rank-classify-progress'),status=el('p','rank-classify-status');status.setAttribute('role','status');
    const actions=el('div','rank-classify-actions'),exportBtn=el('button','outline','Экспорт JSON'),importBtn=el('button','outline','Импорт JSON'),file=el('input');file.type='file';file.accept='.json,application/json';file.hidden=true;
    exportBtn.type=importBtn.type='button';exportBtn.onclick=exportFile;importBtn.onclick=()=>file.click();actions.append(exportBtn,importBtn,file);root.append(progress,bar,actions,status);const content=el('div');root.append(content);
    let active=null,skipped=new Set(),offset=0;
    function updateProgress(){const records=merged(),count=videos.filter(v=>records[v.id]).length;progress.replaceChildren(el('strong','',`Размечено ${count} из ${videos.length}`));const track=el('div','rank-classify-track'),fill=el('div');fill.style.width=(videos.length?100*count/videos.length:0)+'%';track.append(fill);progress.append(track);}
    function available(){return queue(videos,merged(),end,age.value,order.value,show.value).filter(v=>!skipped.has(v.id));}
    function draw(id,scroll=false){
      updateProgress();content.replaceChildren();const records=merged(),clips=available();
      if(!clips.length){active=null;const msg=el('div','rank-empty',skipped.size?'В этой очереди больше нет роликов.':'В выбранной группе нет подходящих роликов.');if(skipped.size){const btn=el('button','outline','Вернуть пропущенные');btn.onclick=()=>{skipped.clear();offset=0;draw();};msg.append(btn);}content.append(msg);return;}
      const found=id?clips.findIndex(v=>v.id===id):-1;offset=found>=0?found:Math.min(offset,clips.length-1);const video=clips[offset];active=video.id;const prior=records[video.id];
      const shell=el('div','rank-classify-grid'),preview=el('div','rank-classify-preview'),a=el('a','rank-classify-video');a.href=`https://www.youtube.com/shorts/${video.id}`;a.target='_blank';a.rel='noopener noreferrer';const img=el('img');img.src=video.thumbnail||`https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`;img.alt='Превью ролика';a.append(img,el('span','','▶ Смотреть на YouTube ↗'));preview.append(a,el('strong','',video.title||'Shorts'),el('p','rank-analysis-note',`${video.authorName||video.channelTitle||''} · ${fmt(video.views)} просмотров · ${fmt(video.likes)} лайков`),el('p','rank-analysis-note',`${offset+1} из ${clips.length} в очереди${prior?' · уже размечен':''}`));
      const previous=el('button','outline','← Предыдущий'),next=el('button','outline','Пропустить →');previous.type=next.type='button';previous.disabled=offset===0;previous.onclick=()=>{offset--;draw(null,true);};next.onclick=()=>{if(show.value==='all'){offset=(offset+1)%clips.length;draw(null,true);}else{skipped.add(video.id);draw(null,true);}};const nav=el('div','rank-classify-actions');nav.append(previous,next);preview.append(nav);
      const form=el('form','rank-classify-form'),controls={};
      for(const [name,field] of Object.entries(fields)){
        if(!field.multi){const label=el('label','rank-classify-control'),input=el('select');input.required=name==='format';const placeholder=el('option','','Выберите…');placeholder.value='';input.append(placeholder);for(const [k,text] of Object.entries(field.options)){const o=el('option','',text);o.value=k;input.append(o);}input.value=prior?.[name]||'';label.append(el('span','',field.label),input);controls[name]=()=>input.value||'unknown';form.append(label);}
        else{const group=el('fieldset','rank-classify-fieldset');group.append(el('legend','',field.label));const options=el('div','rank-classify-chips'),checks=[];for(const [k,text] of Object.entries(field.options)){const label=el('label','rank-classify-chip'),input=el('input');input.type='checkbox';input.value=k;input.checked=prior?.[name]?.includes(k)||false;checks.push(input);input.onchange=()=>{if(!input.checked)return;if(k==='none'||k==='unknown')checks.forEach(c=>{if(c!==input)c.checked=false;});else checks.forEach(c=>{if(c.value==='none'||c.value==='unknown')c.checked=false;});};label.append(input,el('span','',text));options.append(label);}group.append(options);form.append(group);controls[name]=()=>{const values=checks.filter(c=>c.checked).map(c=>c.value);return values.length?values:['unknown'];};}
      }
      const duration=el('input');duration.type='number';duration.min='1';duration.max='1800';duration.step='1';duration.placeholder='Неизвестно';const automatic=Number.isFinite(video.durationSeconds)&&video.durationSeconds>0;duration.value=automatic?Math.round(video.durationSeconds):prior?.durationSeconds||'';duration.readOnly=automatic;const label=el('label','rank-classify-control');label.append(el('span','',automatic?'Длительность, сек (из YouTube)':'Длительность, сек (если известна)'),duration);form.append(label);
      const save=el('button','primary','Сохранить и далее →');save.type='submit';form.append(save);form.onsubmit=e=>{e.preventDefault();const record={updatedAt:new Date().toISOString()};for(const [name,get] of Object.entries(controls))record[name]=get();if(duration.value)record.durationSeconds=Number(duration.value);local={...local,[video.id]:record};const ok=persist();status.textContent=ok?'Разметка сохранена.':'Не удалось сохранить в браузере — экспортируйте JSON до выхода.';if(show.value==='all')offset=(offset+1)%clips.length;draw(null,true);};shell.append(preview,form);content.append(shell);if(scroll)shell.scrollIntoView({block:'start',behavior:'smooth'});
    }
    file.onchange=async()=>{try{const selected=file.files[0];if(!selected)return;const incoming=normalize(JSON.parse(await selected.text())),current=merged();let n=0;for(const [id,rec] of Object.entries(incoming)){if(!current[id]||Date.parse(rec.updatedAt)>Date.parse(current[id].updatedAt)){local[id]=rec;n++;}}const ok=persist();status.textContent=`Импортировано: ${n}. ${ok?'':'Сохранение недоступно — экспортируйте JSON.'}`;draw(active);}catch(error){status.textContent='Ошибка импорта: '+error.message;}finally{file.value='';}};
    for(const input of [age,order,show])input.onchange=()=>{skipped.clear();offset=0;draw();};
    if(storageError)status.textContent='Локальное сохранение недоступно. Проверьте настройки браузера.';draw();
  }
  async function appendAnalysis(root,videos,snapshots,updatedAt){
    const box=el('section','rank-analysis-panel');box.append(el('h3','','Эффективность форматов'));root.append(box);const records=await load();if(!root.contains(box))return;
    const classified=videos.filter(v=>records[v.id]);if(!classified.length){box.append(el('p','rank-analysis-note','Разметьте ролики во вкладке «Разметка». Здесь появится сравнение форматов и творческих признаков.'));return;}
    const controls=el('div','rank-classify-toolbar'),fieldSelect=el('select'),ageSelect=el('select');
    const add=(node,label,choices,selected)=>{const wrapper=el('label','rank-classify-control');wrapper.append(el('span','',label),node);for(const [value,text] of Object.entries(choices)){const option=el('option','',text);option.value=value;node.append(option);}node.value=selected;controls.append(wrapper);};
    add(fieldSelect,'Признак',Object.fromEntries(Object.entries(fields).map(([k,f])=>[k,f.label.replace(' (можно несколько)','')])),'format');
    add(ageSelect,'Возраст',{recent:'До суток',early:'1–3 дня',mid:'3–7 дней',older:'7–14 дней',archive:'14+ дней'},'mid');
    box.append(el('p','rank-analysis-note',`Размечено ${classified.length} из ${videos.length} роликов. Выборка лучших и слабых роликов не является репрезентативной. Сравнение по возрасту ориентировочное; сопоставимые суточные замеры — более точный показатель.`),controls);const data=el('div');box.append(data);
    const median=values=>{const a=[...values].sort((x,y)=>x-y),i=Math.floor(a.length/2);return a.length?(a[i]+a[Math.floor((a.length-1)/2)])/2:null;};
    const sample=new Map(),end=Date.parse(updatedAt);for(const v of classified){const pub=Date.parse(v.publishedAt);if(!Number.isFinite(pub)||end-pub<26*3600000)continue;const target=pub+day;const point=window.remixMetrics.history(v.id,snapshots).filter(p=>p.time<=end&&Math.abs(p.time-target)<=2*3600000).sort((a,b)=>Math.abs(a.time-target)-Math.abs(b.time-target))[0];if(point)sample.set(v.id,point.views);}
    function draw(){data.replaceChildren();const group=queue(classified,{},end,ageSelect.value,'high','all'),field=fields[fieldSelect.value],rows=[];for(const [code,label] of Object.entries(field.options)){const subset=group.filter(v=>field.multi?records[v.id][fieldSelect.value].includes(code):records[v.id][fieldSelect.value]===code);if(!subset.length)continue;const views=subset.map(v=>v.views).filter(Number.isFinite),hours=subset.filter(v=>sample.has(v.id)).map(v=>sample.get(v.id));rows.push({label,count:subset.length,current:median(views),measured:hours.length,firstDay:median(hours)});}rows.sort((a,b)=>b.count-a.count);
      if(!rows.length){data.append(el('p','rank-empty','Для выбранного возраста пока нет размеченных роликов.'));return;}
      for(const row of rows){const item=el('div','rank-classify-comparison');item.append(el('strong','',row.label));for(const [label,value] of [['Роликов',fmt(row.count)],['Медиана просмотров',fmt(row.current)],['Медиана за 24 ч',fmt(row.firstDay)],['Замеров за 24 ч',fmt(row.measured)]]){const cell=el('div');cell.append(el('small','',label),el('b','',value));item.append(cell);}data.append(item);}
    }fieldSelect.onchange=ageSelect.onchange=draw;draw();
  }
  window.RemixClassify={render,load,fields,queue,appendAnalysis};
})();
