(() => {
  'use strict';
  let project=null,section=null,started=null,searchTimer=null,searchGeneration=0;
  let noteObserver=null;const noteSeen=new Set();
  const enabled=()=>window.BrodyagaAnalytics?.isEnabled()===true;
  const params=()=>({project_id:project||'unknown',ui_section:section||'unknown',screen_size:innerWidth<=740?'mobile':innerWidth<=1100?'tablet':'desktop'});
  const send=(name,extra={})=>{if(enabled())window.BrodyagaAnalytics.event(name,{...params(),...extra});};
  function flush(){
    if(started===null)return;
    const seconds=Math.round((performance.now()-started)/1000);started=null;
    if(seconds>0)send('remix_section_time',{active_seconds:seconds});
  }
  function begin(){if(enabled()&&section&&!document.hidden&&started===null)started=performance.now();}
  function cancelSearch(){clearTimeout(searchTimer);searchGeneration++;}
  function observeNotes(){
    noteObserver?.disconnect();noteObserver=null;
    if(!enabled()||section!=='research'||!('IntersectionObserver' in window))return;
    noteObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(entry.intersectionRatio<.5||document.hidden||section!=='research')continue;const note=entry.target.closest('.rank-research-note'),id=note?.dataset.noteId,stage=entry.target.dataset.uxStage;if(!id||!note.open||!stage||noteSeen.has(id+':'+stage))continue;noteSeen.add(id+':'+stage);send(stage==='end'?'remix_note_end':'remix_note_view',{note_id:id});}},{threshold:.5});
    for(const node of document.querySelectorAll('.rank-research-note [data-ux-stage]'))noteObserver.observe(node);
  }
  window.RemixUX={
    setProject(id){project=id;},
    section(next){cancelSearch();if(section===next)return;flush();section=next;send('remix_section_view');begin();observeNotes();},
    event:send,
    search(count){cancelSearch();if(!enabled())return;const generation=searchGeneration;searchTimer=setTimeout(()=>{if(generation===searchGeneration)send('remix_search',{result_count:count,has_results:count>0?'yes':'no'});},700);},
    cancelSearch,observeNotes
  };
  window.addEventListener('brodyaga:analytics-consent',e=>{cancelSearch();started=null;if(e.detail.enabled&&section){send('remix_section_view');begin();}observeNotes();});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){flush();cancelSearch();}else{begin();observeNotes();}});
  window.addEventListener('pagehide',()=>{flush();cancelSearch();});
  window.addEventListener('pageshow',begin);
  // Only public catalog IDs, fixed UI actions and counts; never record typed text.
  document.addEventListener('click',e=>{
    const summary=e.target.closest('summary');if(summary?.parentElement?.classList.contains('rank-row')&&!summary.parentElement.open)send('remix_author_open');
    if(summary?.parentElement?.classList.contains('rank-research-note')&&!summary.parentElement.open)send('remix_note_open',{note_id:summary.parentElement.dataset.noteId});
    const a=e.target.closest('a');if(!a)return;
    if(a.classList.contains('rank-project'))send('remix_project_select',{target_project:a.dataset.project});
    else if(a.classList.contains('rank-clip-link')||a.classList.contains('rank-history-link')||a.classList.contains('rank-research-video')||a.classList.contains('rank-analysis-link')||a.id==='rank-history-link'||a.id==='rank-best-link'||a.id==='rank-create'){
      const url=new URL(a.href,location.href),id=url.pathname.match(/^\/shorts\/([\w-]{11})$/)?.[1];
      if(id)send('remix_video_open',{video_id:id,link_source:a.id||a.className});
    }else if(a.closest('.rank-actions')&&a.href.includes('/channel/'))send('remix_channel_open');
  });
  document.addEventListener('toggle',e=>{
    const target=e.target;
    if(target.classList.contains('rank-research-note')&&target.open)observeNotes();
    else if(target.classList.contains('rank-metric-help')&&target.open)send('remix_metric_help');
  },true);
})();
