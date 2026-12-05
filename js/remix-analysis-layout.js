(function(root){
  const sections=[
    {id:'operational',title:'Оперативная',description:'Что произошло после последнего замера: прирост и активность роликов.',intro:'Текущее состояние проекта, новые события, скорость и вклад роликов в прирост.'},
    {id:'cohort',title:'Когортная',description:'Как развиваются ролики одного возраста и когда меняется динамика.',intro:'Сопоставимые контрольные замеры, жизненный цикл и отличия между периодами публикации.'},
    {id:'experimental',title:'Экспериментальная',description:'Какие форматы, подписи и условия публикации стоит исследовать.',intro:'Наблюдаемые связи и гипотезы. Различия могут зависеть от автора, возраста, качества выборки и содержания.'}
  ];
  const normalize=id=>sections.some(s=>s.id===id)?id:'operational';
  function applyRoute(url,mode,section){const u=new URL(String(url));if(mode==='analysis')u.searchParams.set('analysis',normalize(section));else u.searchParams.delete('analysis');return u;}
  function create(container,content,initial,onChange){
    const doc=container.ownerDocument,el=(tag,cls,txt)=>{const n=doc.createElement(tag);if(cls)n.className=cls;if(txt!=null)n.textContent=txt;return n;},heading=container.firstElementChild||el('h2','','Аналитика проекта'),anchor=el('div','rank-analysis-nav-anchor'),nav=el('div','rank-analysis-nav'),tabs=new Map(),groups={};
    nav.setAttribute('role','tablist');nav.setAttribute('aria-label','Разделы аналитики');
    for(const s of sections){const button=el('button','rank-analysis-tab'),title=el('strong','',s.title),desc=el('small','',s.description);button.type='button';button.id='rank-analysis-tab-'+s.id;button.setAttribute('role','tab');button.setAttribute('aria-controls','rank-analysis-view-'+s.id);button.append(title,desc);nav.append(button);tabs.set(s.id,button);const group=el('section','rank-analysis-view');group.id='rank-analysis-view-'+s.id;group.setAttribute('role','tabpanel');group.setAttribute('aria-labelledby',button.id);group.tabIndex=0;group.append(el('p','rank-analysis-intro',s.intro),...(content[s.id]||[]).filter(Boolean));groups[s.id]=group;}
    container.replaceChildren(heading,anchor,nav,...sections.map(s=>groups[s.id]));let active=null;
    function select(id,interaction=false,focus=false){const next=normalize(id),changed=active!==next,scrolled=interaction&&anchor.getBoundingClientRect().top<56;active=next;for(const s of sections){const selected=s.id===next,button=tabs.get(s.id);button.setAttribute('aria-selected',String(selected));button.tabIndex=selected?0:-1;groups[s.id].hidden=!selected;}if(focus)tabs.get(next).focus({preventScroll:true});if(scrolled&&changed)anchor.scrollIntoView({block:'start',behavior:'instant'});if(changed)onChange?.(next,interaction);return next;}
    for(const [id,button] of tabs){button.addEventListener('click',()=>select(id,true));button.addEventListener('keydown',event=>{const i=sections.findIndex(s=>s.id===id);let next;if(event.key==='ArrowRight')next=(i+1)%sections.length;else if(event.key==='ArrowLeft')next=(i+sections.length-1)%sections.length;else if(event.key==='Home')next=0;else if(event.key==='End')next=sections.length-1;else return;event.preventDefault();select(sections[next].id,true,true);});}
    select(initial);return {groups,select,get active(){return active;}};
  }
  const api={sections,normalize,applyRoute,create};if(typeof module==='object'&&module.exports)module.exports=api;else root.RemixAnalysisLayout=api;
})(globalThis);
