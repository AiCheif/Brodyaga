import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {createRequire} from 'node:module';
import {dailySnapshot,exportDailyJournal} from './Export-RemixDailyJournal.mjs';
const require=createRequire(import.meta.url),j=require('../js/remix-journal.js');
const entry={id:'event-one',projectId:'new-song',date:'2026-12-02',time:null,kind:'campaign',status:'confirmed',title:'Призыв к ремиксам',description:'',sourceLabel:'',sourceUrl:null,updatedAt:'2026-12-05T11:00:00Z'};
const normalize=entries=>j.normalize({schemaVersion:1,entries}).entries;assert.equal(normalize([entry])[0].time,null);assert.throws(()=>normalize([{...entry,date:'2026-02-31'}]));assert.throws(()=>normalize([{...entry,time:'24:00'}]));assert.throws(()=>normalize([{...entry,sourceUrl:'javascript:alert(1)'}]));assert.throws(()=>normalize([{...entry,sourceUrl:'https://user:pass@example.com/'}]));assert.throws(()=>normalize([entry,entry]));
const later={...entry,title:'Уточнено',updatedAt:'2026-12-05T12:00:00Z'};assert.equal(j.merge([entry],[later])[0].title,'Уточнено');assert.equal(j.merge([later],[entry])[0].title,'Уточнено');
const data=normalize([entry,{...entry,id:'all-projects',date:'2026-12-04',projectId:null,kind:'stream'},{...entry,id:'later-event',date:'2026-12-05'},{...entry,id:'planned-event',status:'planned'},{...entry,id:'observation-event',kind:'observation'},{...entry,id:'other-project',projectId:'paren-udaloy'}]);assert.equal(j.forProject(data,'new-song').length,5);assert.deepEqual(j.related(data,'new-song','2026-12-02').map(e=>e.id),['event-one','all-projects']);assert.equal(j.related(data,'new-song','invalid').length,0);
const actual=j.normalize(JSON.parse(fs.readFileSync(new URL('../Data/remixes/journal.json',import.meta.url),'utf8'))).entries;assert(actual.some(e=>e.kind==='release'&&e.status==='planned'&&e.date==='2026-12-11'));assert(actual.some(e=>e.id==='okayanaya-preliminary-december-shift-2026-12-02'&&e.kind==='observation'&&e.status==='preliminary'));assert(j.related(actual,'new-song','2026-12-02').every(e=>e.kind!=='observation'&&e.status==='confirmed'));console.log('Journal: validation, local merge, project scope, boundary context and seed records passed.');

const project={id:'demo',ranking:'Data/remixes/ranking.json',history:'Data/remixes/history.json'};
const before='2026-12-07T10:00:00Z',end='2026-12-08T09:30:00Z',now=Date.parse('2026-12-08T09:45:00Z');
const clip={id:'abcdefghijk',title:'Ролик',channelTitle:'Автор',views:500,publishedAt:'2026-12-01T10:00:00Z'};
const ranking={updatedAt:end,videos:[clip]};
const history={snapshots:[{updatedAt:before,views:{[clip.id]:100}},{updatedAt:end,views:{[clip.id]:500}}]};
assert.equal(dailySnapshot(project,ranking,history,Date.parse('2026-12-08T08:59:00Z')),null);
assert.equal(dailySnapshot(project,ranking,{snapshots:history.snapshots.slice(1)},now),null);
assert.equal(dailySnapshot(project,{...ranking,collectionMode:'add-only'},history,now),null);
assert.equal(dailySnapshot(project,ranking,{snapshots:[{...history.snapshots[0],updatedAt:'2026-12-08T08:30:00Z'},history.snapshots[1]]},now),null);
const record=dailySnapshot(project,ranking,history,now);
assert.equal(record.entry.time,'12:30');
assert.equal(record.entry.totalChange,400);
assert.equal(record.details.contributions[0].change,400);
assert(record.details.events.some(event=>event.id===clip.id));

const temporary=fs.mkdtempSync(path.join(os.tmpdir(),'brodyaga-journal-test-'));
try{
  fs.mkdirSync(path.join(temporary,'Data/remixes'),{recursive:true});
  const put=(name,data)=>fs.writeFileSync(path.join(temporary,'Data/remixes',name),JSON.stringify(data));
  put('projects.json',{projects:[project,{...project,id:'hidden',hiddenInInterface:true}]});
  put('ranking.json',ranking);put('history.json',history);put('journal.json',{schemaVersion:1,entries:[entry]});
  assert.equal(await exportDailyJournal(temporary,now),1);
  assert.equal(await exportDailyJournal(temporary,now+3600000),0);
  const get=name=>JSON.parse(fs.readFileSync(path.join(temporary,'Data/remixes',name),'utf8'));
  assert.deepEqual(get('journal-daily.json').entries,[record.entry]);
  assert.deepEqual(get('journal-daily/demo/2026-12-08.json'),record.details);
  assert.deepEqual(get('journal.json').entries,[entry]);
}finally{fs.rmSync(temporary,{recursive:true,force:true});}
console.log('Daily journal: Moscow cutoff, usable baseline, saved details and repeat prevention passed.');
