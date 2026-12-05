// Run from repository root after updating a project's ranking: node js/update-remix-history.js [project-id]
const fs=require('node:fs');
const path=require('node:path');
const repo=path.resolve(__dirname,'..');
const registry=JSON.parse(fs.readFileSync(path.join(repo,'Data','remixes','projects.json'),'utf8'));
const project=registry.projects.find(p=>p.id===(process.argv[2]||registry.defaultUpdateProject||registry.defaultProject));
if(!project)throw Error('Unknown remix project');
const ranking=JSON.parse(fs.readFileSync(path.join(repo,project.ranking),'utf8'));
const file=path.join(repo,project.history);
const history=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{snapshots:[]};
if(!Number.isFinite(Date.parse(ranking.updatedAt)))throw Error('Invalid ranking timestamp');
const previous=history.snapshots.find(s=>s.updatedAt===ranking.updatedAt);
const snapshot={...previous,updatedAt:ranking.updatedAt,views:{...previous?.views,...Object.fromEntries(ranking.videos.filter(v=>Number.isFinite(v.views)&&v.views>=0).map(v=>[v.id,v.views]))},likes:{...previous?.likes,...Object.fromEntries(ranking.videos.filter(v=>Number.isFinite(v.likes)&&v.likes>=0).map(v=>[v.id,v.likes]))},observedAt:{...previous?.observedAt,...Object.fromEntries(ranking.videos.filter(v=>Number.isFinite(Date.parse(v.observedAt))).map(v=>[v.id,v.observedAt]))}};
history.snapshots=history.snapshots.filter(s=>s.updatedAt!==snapshot.updatedAt);
history.snapshots.push(snapshot);
history.snapshots.sort((a,b)=>Date.parse(a.updatedAt)-Date.parse(b.updatedAt));
fs.writeFileSync(file,JSON.stringify(history)+'\n');
console.log(`Saved ${Object.keys(snapshot.views).length} videos at ${snapshot.updatedAt}`);
