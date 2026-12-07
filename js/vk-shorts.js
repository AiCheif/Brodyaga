(() => {
  const make=(tag,text,cls)=>{const n=document.createElement(tag);if(text!=null)n.textContent=text;if(cls)n.className=cls;return n;};
  const fmt=n=>Number.isFinite(n)?n.toLocaleString('ru-RU'):'—';
  const estimate=v=>Number.isFinite(v.views)?(v.approximate?'≈ ':'')+fmt(v.views):'—';
  const date=t=>new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК';
  const categories={cover:'Каверы',translation:'Переводы',original:'Авторские',personal:'Личное',unknown:'Без категории'};
  function section(parent,name){const s=make('section');s.append(make('h2',name));parent.append(s);return s;}
  function table(parent,headers){const wrapper=make('div');wrapper.style.overflowX='auto';const t=make('table',null,'shorts-video-table');t.style.width='100%';const head=t.createTHead().insertRow();headers.forEach(h=>head.append(make('th',h)));wrapper.append(t);parent.append(wrapper);return t.createTBody();}
  function row(body,values){const tr=body.insertRow(),headers=body.parentElement.tHead.rows[0].cells;values.forEach((v,i)=>{const td=tr.insertCell();td.dataset.label=headers[i].textContent;if(v instanceof Node)td.append(v);else td.textContent=v;});}
  function link(v,platform,label){const a=make('a',label??v.title);a.href=platform==='vk'?`https://vkvideo.ru/@nikamoiseevaa/clip${v.id}`:`https://www.youtube.com/shorts/${v.id}`;a.target='_blank';a.rel='noopener noreferrer';return a;}
  function cards(parent,entries){const box=make('div',null,'shorts-analysis-grid');for(const [label,value] of entries){const card=make('div');card.append(make('span',label),make('strong',value));box.append(card);}parent.append(box);}
  function controls(parent,options){const box=make('div',null,'shorts-controls');parent.append(box);return options.map(([name,values])=>{const l=make('label',name),s=make('select');for(const [value,text] of values){const o=make('option',text);o.value=value;s.append(o);}l.append(s);box.append(l);return s;});}
  const types=[['','Все категории'],...Object.entries(categories)];
  const sum=vs=>vs.reduce((s,v)=>s+(v.views??0),0);
  function renderComparison(comparison,data,yt){comparison.replaceChildren();const byId=new Map(yt.videos.map(v=>[v.id,v]));const pairs=data.videos.map(v=>({vk:v,yt:byId.get(v.youtubeId)})).filter(p=>p.yt&&Number.isFinite(p.vk.views)&&Number.isFinite(p.yt.views));
    comparison.append(make('p',`ВК: ${date(data.updatedAt)} · YouTube: ${date(yt.updatedAt)}`),make('p','Сопоставление по уникальным одинаковым заголовкам. Это накопленные просмотры, не сравнение одинакового возраста роликов; правила подсчёта платформ различаются.','shorts-muted'));
    cards(comparison,[['Пар с известными просмотрами',fmt(pairs.length)],['YouTube',fmt(sum(pairs.map(p=>p.yt)))],['ВК','≈ '+fmt(sum(pairs.map(p=>p.vk)))]]);
    const s=section(comparison,'Сопоставленные ролики');const [category,sort]=controls(s,[['Категория',types],['Сортировка',[['vk','По просмотрам ВК'],['yt','По просмотрам YouTube'],['ratio','По отношению ВК / YouTube']]]]);const body=table(s,['Ролик','YouTube','ВК','ВК / YouTube']);
    function render(){body.replaceChildren();const ratio=p=>p.yt.views>0?p.vk.views/p.yt.views:null;const score=p=>sort.value==='ratio'?ratio(p)??-1:p[sort.value].views;for(const p of pairs.filter(p=>!category.value||(p.vk.type??p.yt.type??'unknown')===category.value).sort((a,b)=>score(b)-score(a))){const name=make('div',p.vk.title);name.append(make('br'),link(p.yt,'yt','YouTube ↗'),document.createTextNode(' · '),link(p.vk,'vk','ВК ↗'));row(body,[name,fmt(p.yt.views),estimate(p.vk),ratio(p)==null?'—':'≈ '+ratio(p).toLocaleString('ru-RU',{maximumFractionDigits:2})+'×']);}}category.onchange=sort.onchange=render;render();
  }
  window.BrodyagaShortsComparison={render:renderComparison};
})();
