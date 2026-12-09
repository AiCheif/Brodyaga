const encoder = new TextEncoder();
const decoder = new TextDecoder();
const scope = 'https://www.googleapis.com/auth/youtube.readonly https://www.googleapis.com/auth/yt-analytics.readonly';
const headers = {'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; frame-ancestors 'none'"};
const json = (body, status=200) => Response.json(body,{status,headers});
const page = (message,status=200,extra={}) => new Response(message,{status,headers:{...headers,'Content-Type':'text/plain; charset=utf-8',...extra}});
const hex = bytes => Array.from(new Uint8Array(bytes), x => x.toString(16).padStart(2,'0')).join('');
const random = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async text => hex(await crypto.subtle.digest('SHA-256',encoder.encode(text)));
const b64 = bytes => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const unb64 = value => Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')), x=>x.charCodeAt(0));
const key = async env => crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',encoder.encode(env.TOKEN_ENCRYPTION_KEY)), 'AES-GCM',false,['encrypt','decrypt']);
const encrypt = async (env,token,channel) => {
  const iv=crypto.getRandomValues(new Uint8Array(12));
  return `${b64(iv)}.${b64(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:encoder.encode(channel)},await key(env),encoder.encode(token)))}`;
};
const decrypt = async (env,value,channel) => {
  const [iv,data]=value.split('.');
  return decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:unb64(iv),additionalData:encoder.encode(channel)},await key(env),unb64(data)));
};
const channelValid = value => /^UC[A-Za-z0-9_-]{22}$/.test(value ?? '');
const tokenValid = value => /^[a-f0-9]{64}$/.test(value ?? '');
const now = () => Math.floor(Date.now()/1000);
const cookie = (value,maxAge) => `__Host-brodyaga-state=${value}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${maxAge}`;
const redirectUri = env => `${env.PUBLIC_ORIGIN}/oauth/callback`;
const db = (env,sql,...args) => env.DB.prepare(sql).bind(...args);
async function admin(request,env) {
  const value=request.headers.get('Authorization') ?? '';
  if (!env.ADMIN_KEY || env.ADMIN_KEY.length<32) return false;
  const a=await digest(value), b=await digest(`Bearer ${env.ADMIN_KEY}`);
  let diff=0; for(let i=0;i<a.length;i++) diff|=a.charCodeAt(i)^b.charCodeAt(i);
  return diff===0;
}
async function googleToken(env,params) {
  const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST', body:new URLSearchParams({...params,client_id:env.GOOGLE_CLIENT_ID,client_secret:env.GOOGLE_CLIENT_SECRET})});
  if(!response.ok) return null;
  return response.json();
}
async function connect(request,url,env) {
  const invite=url.searchParams.get('invite');
  if(!tokenValid(invite)) return page('Недействительная ссылка.',400);
  // GET only shows consent information; link previews do not consume invitations.
  if(request.method==='GET') return new Response(`<!doctype html><meta charset=utf-8><title>Бродяга — подключение</title><h1>Подключение YouTube</h1><p>Бродяга получит доступ к чтению аналитики выбранного канала. Управление каналом и финансовые данные не запрашиваются. Данные доступны администратору проекта для исследования ремиксов. Доступ можно отозвать в настройках Google.</p><form method=post action="/connect?invite=${invite}"><button>Продолжить в Google</button></form>`,{headers:{...headers,'Referrer-Policy':'same-origin','Content-Type':'text/html; charset=utf-8','Content-Security-Policy':"default-src 'none'; form-action 'self' https://accounts.google.com; frame-ancestors 'none'"}});
  if(request.method!=='POST'||request.headers.get('Origin')!==env.PUBLIC_ORIGIN) return page('Недопустимый запрос.',403);
  const item=await db(env,'DELETE FROM invitations WHERE digest=? AND expires>? RETURNING channel',await digest(invite),now()).first();
  if(!item) return page('Ссылка использована или истекла. Запросите новую.',410);
  const state=random(), verifier=random();
  await db(env,'INSERT INTO oauth_states VALUES (?,?,?,?)',await digest(state),item.channel,verifier,now()+600).run();
  const google=new URL('https://accounts.google.com/o/oauth2/v2/auth');
  google.search=new URLSearchParams({client_id:env.GOOGLE_CLIENT_ID,redirect_uri:redirectUri(env),response_type:'code',scope,access_type:'offline',prompt:'consent select_account',state,code_challenge:b64(await crypto.subtle.digest('SHA-256',encoder.encode(verifier))),code_challenge_method:'S256'});
  return new Response(null,{status:303,headers:{...headers,Location:google.href,'Set-Cookie':cookie(state,600)}});
}
async function callback(request,url,env) {
  const state=url.searchParams.get('state'), code=url.searchParams.get('code');
  const saved=request.headers.get('Cookie')?.match(/(?:^|;\s*)__Host-brodyaga-state=([a-f0-9]{64})(?:;|$)/)?.[1];
  if(!tokenValid(state)||saved!==state) return page('Не удалось проверить сессию. Запросите новую ссылку.',400);
  const row=await db(env,'DELETE FROM oauth_states WHERE digest=? AND expires>? RETURNING channel,verifier',await digest(state),now()).first();
  const finish=(message,status)=>page(message,status,{'Set-Cookie':cookie('',0)});
  if(!row||!code||url.searchParams.has('error')) return finish('Авторизация не завершена. Запросите новую ссылку.',400);
  const result=await googleToken(env,{grant_type:'authorization_code',code,redirect_uri:redirectUri(env),code_verifier:row.verifier});
  if(!result?.refresh_token||!result.access_token) return finish('Google не предоставил длительный доступ. Запросите новую ссылку.',400);
  const response=await fetch('https://www.googleapis.com/youtube/v3/channels?part=id&mine=true',{headers:{Authorization:`Bearer ${result.access_token}`}});
  const channels=response.ok?(await response.json()).items:[];
  if(channels?.length!==1||channels[0].id!==row.channel) return finish('Выбран другой канал. Запросите новую ссылку и выберите нужный канал.',400);
  const granted=new Set((result.scope??'').split(' '));
  if(!scope.split(' ').every(s=>granted.has(s))) return finish('Не все разрешения предоставлены. Запросите новую ссылку.',400);
  await db(env,'INSERT INTO connections VALUES (?,?,?) ON CONFLICT(channel) DO UPDATE SET encrypted_token=excluded.encrypted_token,connected_at=excluded.connected_at',row.channel,await encrypt(env,result.refresh_token,row.channel),now()).run();
  return finish('Канал успешно подключён. Можно закрыть страницу.',200);
}
const reportTypes = {
  daily: {
    dimensions: 'day',
    metrics: 'views,engagedViews,estimatedMinutesWatched,averageViewDuration,averageViewPercentage',
    sort: 'day',
  },
  'traffic-sources': {
    dimensions: 'day,insightTrafficSourceType',
    metrics: 'views',
    sort: 'day,insightTrafficSourceType',
  },
  'content-types': {
    dimensions: 'day,creatorContentType',
    metrics: 'views',
    sort: 'day,creatorContentType',
  },
  retention: {
    dimensions: 'elapsedVideoTimeRatio',
    metrics: 'audienceWatchRatio,relativeRetentionPerformance',
    sort: 'elapsedVideoTimeRatio',
  },
};

async function report(url,env) {
  const channel=url.searchParams.get('channel'), video=url.searchParams.get('video'), start=url.searchParams.get('start'), end=url.searchParams.get('end');
  const type=url.searchParams.get('type') ?? 'daily';
  const dateValid=d=>/^\d{4}-\d{2}-\d{2}$/.test(d??'')&&!isNaN(Date.parse(d))&&new Date(d).toISOString().slice(0,10)===d;
  if(!channelValid(channel)||(video!==null&&!/^[-\w]{11}$/.test(video))||!dateValid(start)||!dateValid(end)||start>end
    ||!Object.hasOwn(reportTypes,type)||(type==='retention'&&!video)) return json({error:'invalid_parameters'},400);
  const row=await db(env,'SELECT encrypted_token FROM connections WHERE channel=?',channel).first();
  if(!row) return json({error:'not_connected'},404);
  const result=await googleToken(env,{grant_type:'refresh_token',refresh_token:await decrypt(env,row.encrypted_token,channel)});
  if(!result?.access_token) return json({error:'authorization_unavailable'},502);
  const query=new URL('https://youtubeanalytics.googleapis.com/v2/reports');
  query.search=new URLSearchParams({
    ids: `channel==${channel}`, startDate: start, endDate: end, ...reportTypes[type],
    ...(video ? {filters: `video==${video}`} : {}),
  });
  const response=await fetch(query,{headers:{Authorization:`Bearer ${result.access_token}`}});
  if(!response.ok) {
    const failure={error:'youtube_report_unavailable',upstreamStatus:response.status};
    if(type!=='daily') {
      const {error}=(await response.json().catch(()=>null)) ?? {};
      if(error) {
        failure.upstreamError={
          status: error.status,
          message: error.message,
          reasons: Array.isArray(error.errors) ? error.errors.map(item=>item?.reason).filter(Boolean) : [],
        };
      }
    }
    return json(failure,502);
  }
  const payload={channel,video,start,end,report:await response.json()};
  if(type!=='daily') payload.type=type;
  return json(payload);
}
export default {async fetch(request,env) {
  try {
    const url=new URL(request.url);
    if(url.origin!==env.PUBLIC_ORIGIN) return page('Not found',404);
    if(!env.GOOGLE_CLIENT_ID||!env.GOOGLE_CLIENT_SECRET||!env.ADMIN_KEY||!env.TOKEN_ENCRYPTION_KEY||env.TOKEN_ENCRYPTION_KEY.length<32) return page('Service not configured',503);
    if(url.pathname==='/connect') return await connect(request,url,env);
    if(url.pathname==='/oauth/callback'&&request.method==='GET') return await callback(request,url,env);
    if(!url.pathname.startsWith('/admin/')) return page('Not found',404);
    if(!await admin(request,env)) return json({error:'unauthorized'},401);
    if(url.pathname==='/admin/invite'&&request.method==='POST') {
      const {channel}=await request.json();
      if(!channelValid(channel)) return json({error:'invalid_channel'},400);
      const invite=random();
      await db(env,'INSERT INTO invitations VALUES (?,?,?)',await digest(invite),channel,now()+86400).run();
      return json({url:`${env.PUBLIC_ORIGIN}/connect?invite=${invite}`,channel,expiresInHours:24});
    }
    if(url.pathname==='/admin/connections'&&request.method==='GET') return json((await env.DB.prepare('SELECT channel,connected_at FROM connections').all()).results);
    if(url.pathname==='/admin/report'&&request.method==='GET') return await report(url,env);
    if(url.pathname==='/admin/disconnect'&&request.method==='POST') {
      const {channel}=await request.json();
      if(!channelValid(channel)) return json({error:'invalid_channel'},400);
      await db(env,'DELETE FROM connections WHERE channel=?',channel).run();
      return json({disconnected:true});
    }
    return json({error:'not_found'},404);
  } catch {return json({error:'internal_error'},500);}
}};
