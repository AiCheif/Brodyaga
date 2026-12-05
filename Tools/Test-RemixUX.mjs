import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const elements = new Map(['rank-mode-new','analytics-preference','analytics-settings','analytics-allow','analytics-deny'].map(id=>[id,{hidden:true}]));
const stored = new Map();
const scripts=[];
const document=new EventTarget();
Object.assign(document,{hidden:false,getElementById:id=>elements.get(id),querySelectorAll:()=>[],createElement:()=>({}),head:{append:s=>scripts.push(s)}});
const window=new EventTarget();
let now=0;
const context=vm.createContext({window,document,location:{hostname:'example.test',search:'',href:'https://example.test/remixes.html'},localStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v)},URL,URLSearchParams,CustomEvent,matchMedia:()=>({matches:false}),navigator:{},performance:{now:()=>now},innerWidth:390,setTimeout,clearTimeout});
for(const file of ['analytics.js','remix-ux.js'])vm.runInContext(fs.readFileSync(new URL('../js/'+file,import.meta.url),'utf8'),context);
const ux=window.RemixUX;
ux.setProject('new-song');ux.section('new');ux.event('remix_history_open',{video_id:'example'});
assert.equal(scripts.length,0);assert.equal(window.dataLayer,undefined);
elements.get('analytics-allow').onclick();
assert.equal(scripts.length,1);assert.equal(stored.get('brodyaga-site-analytics-consent-v1'),'yes');
const events=()=>window.dataLayer.filter(args=>args[0]==='event').map(args=>({name:args[1],params:args[2]}));
assert.equal(events()[0].name,'remix_section_view');
assert.equal(events()[0].params.ui_section,'new');
now=6500;ux.section('videos');
assert.equal(events().find(e=>e.name==='remix_section_time').params.active_seconds,7);
ux.search(0);await new Promise(r=>setTimeout(r,750));
const search=events().find(e=>e.name==='remix_search');assert.equal(search.params.result_count,0);assert.equal(search.params.has_results,'no');assert.equal(search.params.search_term,undefined);
elements.get('analytics-deny').onclick();const before=events().length;
ux.event('remix_history_open');ux.section('analysis');ux.search(10);
await new Promise(r=>setTimeout(r,750));assert.equal(events().length,before);assert.equal(stored.get('brodyaga-site-analytics-consent-v1'),'no');
console.log('Remix UX: consent, section timing, search privacy, and opt-out passed.');

// Reopening either page must use the same choice; old page-specific grants must not expand automatically.
function boot(initial,isRemix){
  const saved=new Map(initial),win=new EventTarget(),doc=new EventTarget(),loaded=[];
  const el=new Map(['analytics-preference','analytics-settings','analytics-allow','analytics-deny',...(isRemix?['rank-mode-new']:[])].map(id=>[id,{hidden:true}]));
  Object.assign(doc,{getElementById:id=>el.get(id),createElement:()=>({}),head:{append:s=>loaded.push(s)}});
  const ctx=vm.createContext({window:win,document:doc,location:{hostname:'example.test',search:''},localStorage:{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v)},URLSearchParams,CustomEvent,matchMedia:()=>({matches:false}),navigator:{},setTimeout,clearTimeout});
  vm.runInContext(fs.readFileSync(new URL('../js/analytics.js',import.meta.url),'utf8'),ctx);
  return {saved,win,el,loaded};
}
const sharedKey='brodyaga-site-analytics-consent-v1';
for(const isRemix of [true,false]){
  const grant=boot([[sharedKey,'yes']],isRemix);assert.equal(grant.loaded.length,1);assert.equal(grant.el.get('analytics-preference').hidden,true);
  const deny=boot([[sharedKey,'no']],isRemix);assert.equal(deny.loaded.length,0);assert.equal(deny.el.get('analytics-preference').hidden,true);
  const old=boot([['brodyaga-analytics-consent','yes']],isRemix);assert.equal(old.loaded.length,0);assert.equal(old.el.get('analytics-preference').hidden,false);
  const oldDeny=boot([['brodyaga-remix-analytics-consent','no']],isRemix);assert.equal(oldDeny.saved.get(sharedKey),'no');assert.equal(oldDeny.loaded.length,0);
}
console.log('Shared preference and migration passed on both pages.');
