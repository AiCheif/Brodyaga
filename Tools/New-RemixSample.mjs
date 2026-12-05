import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url),sample=require('../js/remix-sample.js'),repo=fileURLToPath(new URL('../',import.meta.url));
const read=p=>JSON.parse(fs.readFileSync(path.join(repo,p),'utf8').replace(/^\uFEFF/,''));
const args=process.argv.slice(2),augment=args.includes('--add-supplement'),[projectId='new-song',sizeArg='72',seed=`${projectId}:classification-v1`]=args.filter(a=>a!=='--add-supplement'),target=Number(sizeArg);
if(!Number.isInteger(target)||target<1||target>1000)throw Error('Invalid sample size');
const project=read('Data/remixes/projects.json').projects.find(p=>p.id===projectId&&!p.hidden);if(!project)throw Error('Unknown visible project');
const file=path.join(repo,'Data/remixes/classification-samples.json'),manifest=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{schemaVersion:1,projects:{}};
if(manifest.schemaVersion!==1||!manifest.projects)throw Error('Invalid sample registry');const existing=manifest.projects[projectId];if(existing&&!augment)throw Error('A fixed sample already exists for this project; do not silently replace it.');if(augment&&(!existing||existing.supplement))throw Error('Supplement can only be added once to an existing sample.');
const ranking=read(project.ranking),authors=read('Data/remixes/authors.json'),groups=new Map();for(const a of authors.authors||[])for(const id of a.channelIds||[])groups.set(id,a.primaryChannelId);
const videos=ranking.videos.map(v=>({...v,authorId:groups.get(v.channelId)||v.channelId})),result=augment?existing:sample.build(videos,projectId,ranking.updatedAt,target,seed);if(!result.sampleSize)throw Error('No eligible videos');if(augment&&ranking.updatedAt!==result.sourceUpdatedAt)throw Error('Source snapshot has changed; cannot add supplement to this frozen cohort.');result.supplement=sample.supplement(result,videos);manifest.projects[projectId]=result;
const temp=file+'.'+process.pid+'.tmp';try{fs.writeFileSync(temp,JSON.stringify(manifest,null,2)+'\n',{flag:'wx'});fs.renameSync(temp,file);}finally{if(fs.existsSync(temp))fs.unlinkSync(temp);}
console.log(`${projectId}: ${result.sampleSize}/${result.population} videos, ${result.strata.length} strata, ${result.sampleAuthors}/${result.populationAuthors} authors; supplementary ${result.supplement.items.length} videos, ${result.supplement.combinedAuthors} authors combined.`);
