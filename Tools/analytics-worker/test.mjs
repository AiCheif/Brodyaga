import assert from 'node:assert/strict';
import worker from './worker.mjs';
const origin='https://brodyaga-analytics.aicheif.workers.dev';
const channel='UClRIVrM8SwxakMMWQ_rEvdA';
const invites=new Map(), states=new Map(), connections=new Map();
const env={PUBLIC_ORIGIN:origin,GOOGLE_CLIENT_ID:'test-client',GOOGLE_CLIENT_SECRET:'test-secret',ADMIN_KEY:'a'.repeat(64),TOKEN_ENCRYPTION_KEY:'b'.repeat(64),DB:{prepare(sql){return {bind(...args){return {async run(){if(sql.startsWith('INSERT INTO invitations'))invites.set(args[0],args[1]);else if(sql.startsWith('INSERT INTO oauth_states'))states.set(args[0],{channel:args[1],verifier:args[2]});else if(sql.startsWith('INSERT INTO connections'))connections.set(args[0],args[1]);else throw Error(sql);},async first(){if(sql.startsWith('DELETE FROM invitations')){const channel=invites.get(args[0]);invites.delete(args[0]);return channel?{channel}:null;}if(sql.startsWith('DELETE FROM oauth_states')){const row=states.get(args[0]);states.delete(args[0]);return row;}if(sql.startsWith('SELECT encrypted_token'))return {encrypted_token:connections.get(args[0])};throw Error(sql);}};}};}}};
const call=(path,init)=>worker.fetch(new Request(origin+path,init),env);
const auth={Authorization:`Bearer ${env.ADMIN_KEY}`,'Content-Type':'application/json'};
assert.equal((await call('/admin/connections')).status,401);
const invite=await (await call('/admin/invite',{method:'POST',headers:auth,body:JSON.stringify({channel})})).json();
const path=new URL(invite.url).pathname+new URL(invite.url).search;
const consent=await call(path);
assert.equal(consent.status,200);
assert.equal(consent.headers.get('Referrer-Policy'),'same-origin');
assert.equal((await call(path,{method:'POST'})).status,403);
const start=await call(path,{method:'POST',headers:{Origin:origin}});
assert.equal(start.status,303);
const google=new URL(start.headers.get('Location'));
assert.equal(google.hostname,'accounts.google.com');
assert.equal(google.searchParams.get('code_challenge_method'),'S256');
assert.equal((await call(path,{method:'POST',headers:{Origin:origin}})).status,410);
const callback=`/oauth/callback?state=${google.searchParams.get('state')}&code=fake`;
assert.equal((await call(callback)).status,400);
const analyticsQueries = [];
globalThis.fetch=async (url,options)=>{
  if(String(url).includes('oauth2.googleapis.com'))return Response.json({access_token:'access',refresh_token:'private-refresh-token',scope:google.searchParams.get('scope')});
  if(String(url).includes('/channels'))return Response.json({items:[{id:channel}]});
  if(String(url).includes('/reports')) {
    assert.equal(options.headers.Authorization, 'Bearer access');
    const query = Object.fromEntries(new URL(url).searchParams);
    analyticsQueries.push(query);
    if (query.filters === 'video==badreport01') {
      return Response.json({
        error: {status:'INVALID_ARGUMENT', message:'Unsupported query', errors:[{reason:'badRequest'}]},
      }, {status:400});
    }
    if (query.dimensions === 'elapsedVideoTimeRatio' && query.startDate === query.endDate) {
      return Response.json({columnHeaders:[{name:'elapsedVideoTimeRatio'}]});
    }
    return Response.json({rows:[[1,2]]});
  }
  throw Error('unexpected fetch');
};
const cookies={Cookie:start.headers.get('Set-Cookie').split(';')[0]};
assert.equal((await call(callback,{headers:cookies})).status,200);
assert.ok(connections.get(channel));
assert.ok(!connections.get(channel).includes('private-refresh-token'));
assert.equal((await call(callback,{headers:cookies})).status,400);
const reportStart = '2026-11-18';
const reportEnd = '2026-12-08';
const reportPath = `/admin/report?channel=${channel}&start=${reportStart}&end=${reportEnd}`;
const report=await call(reportPath+'&video=abcdefghijk',{headers:auth});
assert.equal(report.status,200);
assert.equal(report.headers.get('Cache-Control'), 'no-store');
assert.deepEqual(await report.json(), {
  channel, video:'abcdefghijk', start:reportStart, end:reportEnd, report:{rows:[[1,2]]},
});
assert.deepEqual(analyticsQueries.at(-1), {
  ids:`channel==${channel}`, startDate:reportStart, endDate:reportEnd, dimensions:'day',
  metrics:'views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage',
  sort:'day', filters:'video==abcdefghijk',
});
const channelReport=await call(reportPath,{headers:auth});
assert.equal(channelReport.status,200);
assert.equal((await channelReport.json()).video,null);
assert.equal(analyticsQueries.at(-1).filters, undefined);

for (const [type, video, dimensions, metrics] of [
  ['traffic-sources', null, 'day,insightTrafficSourceType', 'views'],
  ['traffic-sources', 'gV6lSqaVmTk', 'day,insightTrafficSourceType', 'views'],
  ['content-types', null, 'day,creatorContentType', 'views'],
  ['retention', 'gV6lSqaVmTk', 'elapsedVideoTimeRatio', 'audienceWatchRatio,relativeRetentionPerformance'],
]) {
  const response = await call(`${reportPath}&type=${type}${video ? `&video=${video}` : ''}`, {headers:auth});
  assert.equal(response.status, 200);
  assert.equal(response.headers.get('Cache-Control'), 'no-store');
  assert.deepEqual(await response.json(), {
    channel, video, start:reportStart, end:reportEnd, type, report:{rows:[[1,2]]},
  });
  assert.deepEqual(analyticsQueries.at(-1), {
    ids:`channel==${channel}`, startDate:reportStart, endDate:reportEnd, dimensions, metrics, sort:dimensions,
    ...(video ? {filters:`video==${video}`} : {}),
  });
}

const singleDay = await call(`/admin/report?channel=${channel}&start=2026-12-08&end=2026-12-08&type=retention&video=gV6lSqaVmTk`, {headers:auth});
assert.equal(singleDay.status, 200);
assert.deepEqual((await singleDay.json()).report, {columnHeaders:[{name:'elapsedVideoTimeRatio'}]});
assert.equal(analyticsQueries.at(-1).startDate, '2026-12-08');
assert.equal(analyticsQueries.at(-1).endDate, '2026-12-08');

const legacyFailure = await call(reportPath+'&video=badreport01', {headers:auth});
assert.equal(legacyFailure.status, 502);
assert.deepEqual(await legacyFailure.json(), {error:'youtube_report_unavailable', upstreamStatus:400});
const upstreamFailure = await call(reportPath+'&type=retention&video=badreport01', {headers:auth});
assert.equal(upstreamFailure.status, 502);
assert.deepEqual(await upstreamFailure.json(), {
  error:'youtube_report_unavailable', upstreamStatus:400,
  upstreamError:{status:'INVALID_ARGUMENT', message:'Unsupported query', reasons:['badRequest']},
});

const queryCount = analyticsQueries.length;
assert.equal((await call(reportPath+'&type=traffic-sources')).status, 401);
for (const invalid of ['type=retention', 'type=toString', 'type=views', 'type=retention&video=abcdefghijk,gV6lSqaVmTk']) {
  assert.equal((await call(`${reportPath}&${invalid}`, {headers:auth})).status, 400);
}
assert.equal(analyticsQueries.length, queryCount);
console.log('OAuth and Analytics report checks passed');
