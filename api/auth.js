const community=require('../lib/community');
const { Pool } = require('pg');
const { connectTurso } = require('../lib/turso-auth');
const { createHash, randomBytes, randomInt, scrypt, timingSafeEqual, randomUUID, createPrivateKey, createPublicKey, verify, sign } = require('node:crypto');
const { promisify } = require('node:util');
const derive = promisify(scrypt);
const hash = value => createHash('sha256').update(value).digest('hex');
const token = () => randomBytes(32).toString('base64url');
const validToken = value => typeof value === 'string' && /^[\w-]{43}$/.test(value);
const validHash = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const cookieName = '__Host-sun-session';
const passwordOptions = { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const schema = 'CREATE SCHEMA IF NOT EXISTS sun_private;' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_users (id uuid PRIMARY KEY, email text UNIQUE NOT NULL, username text NOT NULL, username_key text UNIQUE NOT NULL, salt text NOT NULL, digest text NOT NULL, created_at timestamptz DEFAULT now());' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_profile_numbers (user_id uuid PRIMARY KEY REFERENCES sun_private.sun_users(id) ON DELETE CASCADE, uid integer NOT NULL UNIQUE CHECK (uid BETWEEN 10000 AND 99999));' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_admin_grants (grant_id text PRIMARY KEY, user_id uuid REFERENCES sun_private.sun_users(id) ON DELETE SET NULL, granted_at timestamptz NOT NULL DEFAULT now());' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_subscriptions (license_id text PRIMARY KEY, user_id uuid NOT NULL REFERENCES sun_private.sun_users(id), device text NOT NULL, valid_until bigint NOT NULL, revoked integer NOT NULL DEFAULT 0);CREATE INDEX IF NOT EXISTS sun_subscription_user_idx ON sun_private.sun_subscriptions(user_id,valid_until);' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_keys (code text PRIMARY KEY, days integer NOT NULL, created_by uuid NOT NULL REFERENCES sun_private.sun_users(id),created_at bigint NOT NULL,used_by uuid REFERENCES sun_private.sun_users(id));' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_applications (id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES sun_private.sun_users(id),description text NOT NULL,channel text NOT NULL,telegram text NOT NULL,promo text NOT NULL,status text NOT NULL,created_at bigint NOT NULL);' +
"CREATE UNIQUE INDEX IF NOT EXISTS sun_open_application ON sun_private.sun_applications(user_id) WHERE status IN ('pending','accepted');" +
'CREATE TABLE IF NOT EXISTS sun_private.sun_videos (id uuid PRIMARY KEY,user_id uuid NOT NULL REFERENCES sun_private.sun_users(id),platform text NOT NULL,video_id text NOT NULL,url text NOT NULL,status text NOT NULL,reason text NOT NULL,created_at bigint NOT NULL,UNIQUE(platform,video_id));' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_sessions (digest text PRIMARY KEY, user_id uuid NOT NULL REFERENCES sun_private.sun_users(id), kind text NOT NULL, expires timestamptz NOT NULL);' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_pairs (id text PRIMARY KEY, challenge text NOT NULL, user_id uuid REFERENCES sun_private.sun_users(id), expires timestamptz NOT NULL);' +
'CREATE TABLE IF NOT EXISTS sun_private.sun_rate (bucket text PRIMARY KEY, attempts integer NOT NULL, expires timestamptz NOT NULL);';
let initialized;
async function postgres() {
  const url = new URL(process.env.POSTGRES_URL);
  let ssl = { rejectUnauthorized: true };
  if (url.hostname.endsWith('.supabase.com') || url.hostname.endsWith('.supabase.co')) {
    ssl = { ca: require('../lib/supabase-ca'), rejectUnauthorized: true };
  }
  for (const parameter of ['ssl','sslmode','sslcert','sslkey','sslrootcert']) url.searchParams.delete(parameter);
  const pool = new Pool({ connectionString: url.toString(), ssl, max: 2, connectionTimeoutMillis: 7000 });
  try { await pool.query(schema); await pool.query(community.schema.join(';')); return pool; }
  catch (error) { await pool.end(); throw error; }
}
function database() {
  if (process.env.VERCEL_ENV !== 'production' && process.env.TURSO_DATABASE_URL) return connectTurso();
  if (!process.env.POSTGRES_URL) throw new Error('Storage unavailable');
  return initialized ??= postgres().catch(error => { initialized = null; throw error; });
}
function reply(res, status, data) { return res.status(status).json(data); }
// A public number is assigned once. Sessions and ownership always use the UUID.
async function profileNumber(db,id) {
  const existing = async () => (await db.query('SELECT uid FROM sun_private.sun_profile_numbers WHERE user_id=$1',[id])).rows[0]?.uid;
  const known = await existing();
  if (known != null) return Number(known);
  const insert = 'INSERT INTO sun_private.sun_profile_numbers (user_id,uid) VALUES ($1,$2) ON CONFLICT DO NOTHING RETURNING uid';
  for (let attempt=0;attempt<12;attempt++) {
    const added = await db.query(insert,[id,randomInt(10000,100000)]);
    const uid = added.rows[0]?.uid ?? await existing();
    if (uid != null) return Number(uid);
  }
  // Near capacity, try the first available slot instead of relying on luck.
  for (let attempt=0;attempt<3;attempt++) {
    const gap = await db.query('SELECT MIN(n) AS uid FROM (SELECT 10000 AS n UNION ALL SELECT uid+1 FROM sun_private.sun_profile_numbers WHERE uid<99999) slots WHERE NOT EXISTS (SELECT 1 FROM sun_private.sun_profile_numbers taken WHERE taken.uid=slots.n)');
    if (gap.rows[0]?.uid==null) break;
    const added = await db.query(insert,[id,gap.rows[0].uid]);
    const uid = added.rows[0]?.uid ?? await existing();
    if(uid != null) return Number(uid);
  }
  throw new Error('No available profile numbers');
}
const issuer = createPublicKey({format:'jwk',key:{kty:'RSA',e:'AQAB',n:'1MW6flsH7O0F-j6fr0AmqPKv_4KP3ixTQv8vmSdwht9W7gBuR6wdJOi0zSIrx_hxkYnLlRA85nxZfpDAlSnOcBx-ECl3AFvobEf6S9KPBKfJK6wTDtWvY6VYRPdMtj5Vza91yrv4AJdbOcMZWC-k_SnzDNF-J4hqqWVHiJKDWXlGFuaIHsZBFhBPAN95RCGJQTMKwgIpucs_MhO7cRXrEHkdnbZSkBBYPGfhaW7mJBvV1ctrdZu-2hF06yfgj05uqG2QXcnPBwLQVxz1ulS-fX5dC5CERbcnFC3-Lg0EJr0CK2rzYer3cbxOHOuf1KVPKcys-kusLoWgpamv4q5IUPMQPmAv1GNkvA38GUiqrCBjd4S3b5Y3OmSeA-kygAw34NIfXF6rRNTX0xYjQ9XLlPPZJid6IMiEdqmTrc_VgpIV0qCzi_8-5xZ4tPr1_IM_quZcYHTJ4-8I6YYHReFv6p28eucbSdkPjyBCmqKsu4HR7a7VnQEf4dqAhMePEqPF'}});
const epoch = () => Math.floor(Date.now()/1000);
function readLicense(value) {
  const parts = typeof value === 'string' && value.length <= 1024 ? value.trim().split('.') : [];
  if (parts.length!==4 || parts[0]!=='SUN1' || !/^[A-F0-9]{64}$/.test(parts[1]) ||
      !/^\d{10,12}$/.test(parts[2]) || !/^[A-Za-z0-9+/]{512}$/.test(parts[3])) return null;
  const body=parts.slice(0,3).join('.');
  if (!verify('sha256',Buffer.from(body),issuer,Buffer.from(parts[3],'base64'))) return null;
  return {id:hash(body), device:parts[1], end:Number(parts[2])};
}
async function subscription(db,id,device) {
  const rows = (await db.query('SELECT valid_until FROM sun_private.sun_subscriptions WHERE user_id=$1 AND revoked=0 AND valid_until>$2'+(device?' AND device=$3':'')+' ORDER BY valid_until DESC LIMIT 1', device?[id,epoch(),device]:[id,epoch()])).rows;
  return Number(rows[0]?.valid_until || 0);
}
function signText(message){
  const key=process.env.VERCEL_ENV==='production'?process.env.SUN_LAUNCHER_SIGNING_KEY:process.env.SUN_LAUNCHER_PREVIEW_SIGNING_KEY;
  return sign('sha256',Buffer.from(message),createPrivateKey({key:Buffer.from(key,'base64'),type:'pkcs8',format:'der'})).toString('base64url');
}
const panelReads=['/admin/keys','/admin/videos','/admin/applications','/partner/status','/media/videos'];
const panelWrites=['/admin/keys','/admin/grant','/admin/hwid-reset','/admin/applications/decide','/admin/videos/decide','/partner','/media/video'];
const forever=253402300799;
async function transaction(db,fn) {
  const client=await db.connect();
  try {
    await client.query('BEGIN');
    const result=await fn(client);
    await client.query('COMMIT');
    return result;
  } catch(e) {
    await client.query('ROLLBACK');
    throw e;
  } finally { client.release(); }
}
async function addDays(client,id,days) {
  await client.query('SELECT id FROM sun_private.sun_users WHERE id=$1 FOR UPDATE',[id]);
  const current=(await client.query('SELECT device,valid_until FROM sun_private.sun_subscriptions WHERE user_id=$1 AND revoked=0 AND valid_until>$2 ORDER BY valid_until DESC LIMIT 1',[id,epoch()])).rows[0];
  const end=days===0 ? forever : Math.min(forever,Math.max(epoch(),Number(current?.valid_until||0))+days*86400);
  if(!current || end>Number(current.valid_until))
    await client.query('INSERT INTO sun_private.sun_subscriptions(license_id,user_id,device,valid_until) VALUES($1,$2,$3,$4)',[randomUUID(),id,current?.device||'',end]);
}
async function redeemKey(db,user,code) {
  return transaction(db,async tx=>{
    const key=(await tx.query('SELECT days,used_by FROM sun_private.sun_keys WHERE code=$1 FOR UPDATE',[code])).rows[0];
    if(!key || key.used_by) return false;
    await addDays(tx,user.id,key.days);
    await tx.query('UPDATE sun_private.sun_keys SET used_by=$1 WHERE code=$2',[user.id,code]);
    return true;
  });
}
async function partnerStatus(db,id){
  return (await db.query('SELECT status FROM sun_private.sun_applications WHERE user_id=$1 ORDER BY created_at DESC,status ASC LIMIT 1',[id])).rows[0]?.status||null;
}
function link(value){
  try {
    const u=new URL(value);
    if(u.protocol==='https:' && !u.username && !u.password && !u.port && u.href.length<=300)return u;
  } catch {}
}
function parseVideo(url){
  const u=link(url);
  if(!u)return;
  const host=u.hostname.replace(/^(www|m)\./,'');
  const parts=u.pathname.split('/');
  if(host==='youtube.com'||host==='youtu.be'){
    const id=host==='youtu.be'?parts[1]:parts[1]==='watch'?u.searchParams.get('v'):['shorts','live','embed'].includes(parts[1])?parts[2]:null;
    if(id && /^[a-zA-Z0-9_-]{11}$/.test(id))return ['youtube',id,'https://www.youtube.com/watch?v='+id];
  }
  if(host==='tiktok.com' && /^\/@[\w.]+\/video\/\d{10,25}\/?$/.test(u.pathname))return ['tiktok',parts[3],'https://www.tiktok.com'+u.pathname];
}
async function panel(db,req,res,path,b,get){
  const user=await sessionUser(db,readCookie(req),'web');
  const error=(status,message)=>reply(res,status,{error:message});
  const ok=(body={ok:true})=>reply(res,200,body);
  if(!user)return error(401,'Войдите в аккаунт.');
  const admin=await accountRole(db,user.id)==='admin';
  if(path.startsWith('/admin/')&&!admin)return error(403,'Доступ только для администратора.');
  if(process.env.VERCEL_ENV!=='production')return error(503,'Раздел доступен на основном сайте.');
  const field=(k,n)=>typeof b[k]==='string' && b[k].trim().length<=n?b[k].trim():'';
  const rows=async(q,args=[])=>(await db.query(q,args)).rows;
  if(path==='/admin/keys'){
    if(get)return ok({keys:await rows('SELECT k.code AS key,k.days,k.created_at,u.username AS used_by FROM sun_private.sun_keys k LEFT JOIN sun_private.sun_users u ON k.used_by=u.id ORDER BY k.created_at DESC')});
    if(![3,7,30,365,0].includes(b.days))return error(400,'Неверный срок.');
    const key='SUN-'+randomBytes(16).toString('hex').toUpperCase().match(/.{8}/g).join('-');
    await db.query('INSERT INTO sun_private.sun_keys(code,days,created_by,created_at) VALUES($1,$2,$3,$4)',[key,b.days,user.id,Date.now()]);
    return ok({key,days:b.days});
  }
  if(path==='/admin/grant'||path==='/admin/hwid-reset'){
    const byUid=path==='/admin/grant' && Object.hasOwn(b,'uid');
    if(byUid && (!Number.isInteger(b.uid)||b.uid<10000||b.uid>99999))return error(400,'Введите пятизначный UID.');
    const target=byUid
      ? (await rows('SELECT u.id,u.username FROM sun_private.sun_users u JOIN sun_private.sun_profile_numbers p ON p.user_id=u.id WHERE p.uid=$1',[b.uid]))[0]
      : (await rows('SELECT id,username FROM sun_private.sun_users WHERE username_key=$1',[field('username',20).toLowerCase()]))[0];
    if(!target)return error(404,'Пользователь не найден.');
    if(path==='/admin/grant'){
      if(!Number.isInteger(b.days)||b.days<1||b.days>3650)return error(400,'Введите от 1 до 3650 дней.');
      await transaction(db,tx=>addDays(tx,target.id,b.days));
    }else{
      await transaction(db,async tx=>{
        await tx.query('SELECT id FROM sun_private.sun_users WHERE id=$1 FOR UPDATE',[target.id]);
        await tx.query("UPDATE sun_private.sun_subscriptions SET device='' WHERE user_id=$1 AND revoked=0",[target.id]);
        await tx.query("DELETE FROM sun_private.sun_sessions WHERE user_id=$1 AND kind IN ('desktop','play')",[target.id]);
        await tx.query('DELETE FROM sun_private.sun_pairs WHERE user_id=$1',[target.id]);
      });
    }
    return ok({username:target.username});
  }
  if(path==='/partner/status')return ok({status:await partnerStatus(db,user.id)});
  if(path==='/partner'){
    const channel=link(field('channel',300)),desc=field('description',1000),tg=field('telegram',64),promo=field('promo',32);
    if(!channel||!desc||!tg||!promo)return error(400,'Заполните все поля и укажите HTTPS-ссылку на канал.');
    const result=await rows("INSERT INTO sun_private.sun_applications(id,user_id,description,channel,telegram,promo,status,created_at) VALUES($1,$2,$3,$4,$5,$6,'pending',$7) ON CONFLICT DO NOTHING RETURNING id",[randomUUID(),user.id,desc,channel.href,tg,promo,Date.now()]);
    return result.length?ok():error(409,'Заявка уже отправлена или принята.');
  }
  if(path==='/admin/applications')return ok({applications:await rows('SELECT a.id,a.description,a.telegram,a.channel,a.promo,a.status,a.created_at,u.username,p.uid FROM sun_private.sun_applications a JOIN sun_private.sun_users u ON a.user_id=u.id JOIN sun_private.sun_profile_numbers p ON p.user_id=u.id ORDER BY a.created_at DESC')});
  if(path.endsWith('/decide')){
    const app=path==='/admin/applications/decide';
    if(!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(field('id',36))||![app?'accept':'approve','reject'].includes(b.action))return error(400,'Неверное действие.');
    const reject=b.action==='reject';
    const result=app?await rows("UPDATE sun_private.sun_applications SET status=$1 WHERE id=$2 AND status='pending' RETURNING id",[reject?'rejected':'accepted',b.id])
      :await rows("UPDATE sun_private.sun_videos SET status=$1,reason=$2 WHERE id=$3 AND status<>'approved' RETURNING id",[reject?'rejected':'approved',reject?'Отклонено администратором':'Принято администратором',b.id]);
    return result.length?ok():error(409,'Запись недоступна или уже обработана.');
  }
  if(!admin && await partnerStatus(db,user.id)!=='accepted')return error(403,'Нужна роль «Медиа».');
  if(path==='/media/video'){
    const video=parseVideo(field('url',300));
    if(!video)return error(400,'Укажите полную ссылку на видео TikTok или YouTube.');
    const reason='Ролик отправлен на проверку администратору.';
    const result=await rows("INSERT INTO sun_private.sun_videos(id,user_id,platform,video_id,url,status,reason,created_at) VALUES($1,$2,$3,$4,$5,'review',$6,$7) ON CONFLICT DO NOTHING RETURNING id",[randomUUID(),user.id,...video,reason,Date.now()]);
    return result.length?ok({status:'review',reason}):error(409,'Этот ролик уже отправлен.');
  }
  const all=path==='/admin/videos';
  const videos=await rows('SELECT v.id,v.platform,v.url,v.reason,v.status,v.created_at,u.username FROM sun_private.sun_videos v JOIN sun_private.sun_users u ON u.id=v.user_id '+(all?'':'WHERE v.user_id=$1 ')+'ORDER BY v.created_at DESC',all?[]:[user.id]);
  return ok({videos,domain:'sun-client-xi.vercel.app'});
}
async function accountRole(db,userId) {
  if (process.env.VERCEL_ENV !== 'production') return 'user';
  const result = await db.query('SELECT 1 FROM sun_private.sun_admin_grants WHERE user_id=$1 LIMIT 1',[userId]);
  return result.rows.length ? 'admin' : 'user';
}
async function profile(db,user) {
  const active=(await db.query("SELECT valid_until,device<>'' AS bound FROM sun_private.sun_subscriptions WHERE user_id=$1 AND revoked=0 AND valid_until>$2 ORDER BY valid_until DESC LIMIT 1",[user.id,epoch()])).rows[0];
  const until=Number(active?.valid_until || 0);
  const isMedia=process.env.VERCEL_ENV==='production' && await partnerStatus(db,user.id)==='accepted';
  const role=await accountRole(db,user.id);
  return { ...await community.identity(db,user), uid: await profileNumber(db,user.id), username: user.username, email: user.email, isMedia,role:role==='admin'?'admin':isMedia?'media':'user',
    createdAt: new Date(user.created_at).getTime(), subscription: until===253402300799 ? "forever" : until ? until*1000 : null, hwid: null, hwidBound: Boolean(active?.bound) };
}
function setCookie(res, value, age) {
  res.setHeader('Set-Cookie', cookieName + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + age);
}
function readCookie(req) {
  const part = (req.headers.cookie || '').split(';').map(s => s.trim()).find(s => s.startsWith(cookieName + '='));
  return part?.slice(cookieName.length + 1);
}
async function createSession(db, id, kind) {
  const secret = token();
  await db.query("INSERT INTO sun_private.sun_sessions VALUES ($1,$2,$3,now()+interval '12 hours')", [hash(secret), id, kind]);
  return secret;
}
async function sessionUser(db, secret, kind) {
  if (!validToken(secret)) return null;
  return (await db.query('SELECT u.* FROM sun_private.sun_sessions s JOIN sun_private.sun_users u ON u.id=s.user_id WHERE s.digest=$1 AND s.kind=$2 AND s.expires>now()', [hash(secret),kind])).rows[0] || null;
}
async function limit(db, req, path) {
  const ip = req.headers['x-vercel-forwarded-for'] || req.socket?.remoteAddress || 'unknown';
  const minutes = path === '/launcher/exchange' ? 1 : 10;
  const bucket = hash(path + ':' + ip + ':' + Math.floor(Date.now() / (minutes * 60000)));
  const { rows } = await db.query('INSERT INTO sun_private.sun_rate VALUES ($1,1,now()+$2*interval \'1 minute\') ON CONFLICT(bucket) DO UPDATE SET attempts=sun_rate.attempts+1 RETURNING attempts', [bucket,minutes]);
  if (rows[0].attempts === 1 && path === '/launcher/start') {
    await db.query('DELETE FROM sun_private.sun_rate WHERE expires<now(); DELETE FROM sun_private.sun_pairs WHERE expires<now(); DELETE FROM sun_private.sun_sessions WHERE expires<now();');
  }
  return rows[0].attempts <= (path === '/launcher/exchange' ? 45 : 12);
}
const release = require('../lib/release');
async function launcher(db,req,res,download) {
  const user=await sessionUser(db,readCookie(req),'web');
  if(!user)return reply(res,401,{error:'Войдите в профиль для скачивания.'});
  if(!await subscription(db,user.id))return reply(res,403,{error:'Для скачивания нужна активная подписка.'});
  if(process.env.VERCEL_ENV!=='production')return reply(res,503,{error:'Загрузка временно недоступна.'});
  const row=await release.record(db);
  if(!row)return reply(res,503,{error:'Файл готовится к загрузке.'});
  if(!download)return reply(res,200,{available:true,browserLogin:true,url:'/api/auth?action=/launcher/download',filename:'Sun Client.exe',sha256:'652199fa0d9759f06028a973ff04ce794d117b24a2143d3004132045c9467ad2'});
  const stream=await release.openRelease(row);
  res.setHeader('Cache-Control','private, no-store');
  res.setHeader('Content-Type','application/octet-stream');
  res.setHeader('Content-Disposition','attachment; filename="Sun Client.exe"');
  res.setHeader('X-Content-Type-Options','nosniff');
  await require('node:stream/promises').pipeline(stream,res);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  const path = new URL(req.url, 'http://localhost').searchParams.get('action');
  const get = req.method === 'GET';
  if (path === '/launcher/time' && get) {
    const nonce = new URL(req.url, 'http://localhost').searchParams.get('nonce');
    if (!validToken(nonce)) return reply(res,400,{error:'Invalid time request'});
    res.setHeader('Content-Type','text/plain; charset=utf-8');
    return res.status(200).send(nonce+'.'+epoch());
  }
  const websiteWrites = ['/profile/save','/party/change',...panelWrites,'/subscription/redeem','/register','/login','/logout','/launcher/approve','/launcher/ticket'];
  const publicPosts = ['/launcher/play','/launcher/logout','/launcher/start','/launcher/exchange'];
  if (get ? !['/party','/launcher/download',...panelReads,'/me','/launcher','/launcher/session'].includes(path) : req.method !== 'POST' || !websiteWrites.concat(publicPosts).includes(path)) {
    return reply(res,404,{error:'Этот раздел пока недоступен'});
  }
  if (!get && websiteWrites.includes(path)) {
    const origin = process.env.SUN_ORIGIN || 'https://sun-client-xi.vercel.app';
    const preview = process.env.VERCEL_URL ? 'https://' + process.env.VERCEL_URL : null;
    if (!req.headers.origin || ![origin, preview].includes(req.headers.origin))
      return reply(res,403,{error:'Недопустимый источник запроса'});
  }
  if (!get && !/^application\/json(?:\s*;|$)/i.test(req.headers['content-type'] || ''))
    return reply(res,415,{error:'Ожидался JSON'});
  const b = req.body && typeof req.body === 'object' ? req.body : {};
  try {
    const db = await database();
    if ((get?panelReads:panelWrites).includes(path)) return await panel(db,req,res,path,b,get);
    if (['/subscription/redeem','/register','/login','/launcher/start','/launcher/exchange','/launcher/ticket'].includes(path) && !await limit(db,req,path))
      return reply(res,429,{error:'Слишком много запросов. Попробуйте позже.'});
    if(path==='/launcher'||path==='/launcher/download')return await launcher(db,req,res,path==='/launcher/download');
    if(['/party','/party/change','/profile/save'].includes(path)){
      const user=await sessionUser(db,readCookie(req),'web');
      if(!user)return reply(res,401,{error:'Войдите в профиль.'});
      if((path==='/profile/save'||b.action==='invite')&&!await limit(db,req,path+'/'+user.id))
        return reply(res,429,{error:'Слишком много запросов. Попробуйте позже.'});
      const [status,result]=await community.community(db,user,path,b);
      return reply(res,status,result);
    }
    if (path === '/me') {
      const user = await sessionUser(db,readCookie(req),'web');
      return reply(res,200,{user:user ? await profile(db,user) : null});
    }
    if (path === '/logout') {
      const secret = readCookie(req);
      if (validToken(secret)) await db.query("DELETE FROM sun_private.sun_sessions WHERE digest=$1 AND kind='web'",[hash(secret)]);
      setCookie(res,'',0);
      return reply(res,200,{ok:true});
    }
    if (path === '/register' || path === '/login') {
      const password = typeof b.password === 'string' ? b.password : '';
      if (password.length < (path === '/register' ? 10 : 1) || password.length > 128)
        return reply(res,400,{error:'Введите пароль. Для регистрации нужно от 10 до 128 символов.'});
      let user;
      if (path === '/register') {
        const email = typeof b.email === 'string' ? b.email.trim().toLowerCase() : '';
        const username = typeof b.username === 'string' ? b.username.trim() : '';
        if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^[\p{L}\p{N}_-]{3,20}$/u.test(username))
          return reply(res,400,{error:'Введите почту и имя от 3 до 20 символов.'});
        const salt = randomBytes(16).toString('hex');
        const digest = (await derive(password,salt,32,passwordOptions)).toString('hex');
        user = (await db.query('INSERT INTO sun_private.sun_users(id,email,username,username_key,salt,digest) VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT DO NOTHING RETURNING *', [randomUUID(),email,username,username.toLowerCase(),salt,digest])).rows[0];
        if (!user) return reply(res,409,{error:'Имя или почта уже используются.'});
      } else {
        const login = typeof b.login === 'string' ? b.login.trim().toLowerCase() : '';
        if (!login || login.length > 120) return reply(res,401,{error:'Неверный логин или пароль.'});
        user = (await db.query('SELECT * FROM sun_private.sun_users WHERE email=$1 OR username_key=$1 LIMIT 1',[login])).rows[0];
        const digest = await derive(password,user?.salt || '00000000000000000000000000000000',32,passwordOptions);
        if (!user || !timingSafeEqual(digest,Buffer.from(user.digest,'hex')))
          return reply(res,401,{error:'Неверный логин или пароль.'});
      }
      setCookie(res,await createSession(db,user.id,'web'),43200);
      return reply(res,200,{user:await profile(db,user)});
    }
    if (path === '/subscription/redeem') {
      const user=await sessionUser(db,readCookie(req),'web');
      if (!user) return reply(res,401,{error:'Войдите в аккаунт заново.'});
      if(b.uid!==await profileNumber(db,user.id))return reply(res,409,{error:'Аккаунт изменился. Обновите страницу.'});
      if (process.env.VERCEL_ENV==='production' && typeof b.code==='string' && /^SUN(?:-[A-F0-9]{8}){4}$/i.test(b.code)) {
        if(!await redeemKey(db,user,b.code.toUpperCase()))return reply(res,409,{error:'Ключ не найден или уже использован.'});
        return reply(res,200,{user:await profile(db,user)});
      }
      const lic=readLicense(b.code);
      if (!lic) return reply(res,400,{error:'Неверная лицензия Sun Client.'});
      if (lic.end<=epoch()) return reply(res,410,{error:'Срок лицензии истёк.'});
      await db.query('INSERT INTO sun_private.sun_subscriptions (license_id,user_id,device,valid_until) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',[lic.id,user.id,lic.device,lic.end]);
      const record=(await db.query('SELECT user_id,revoked FROM sun_private.sun_subscriptions WHERE license_id=$1',[lic.id])).rows[0];
      if(!record || record.user_id!==user.id || Number(record.revoked)!==0) return reply(res,409,{error:'Эта лицензия недоступна для данного аккаунта.'});
      return reply(res,200,{user:await profile(db,user)});
    }
    if(path==='/launcher/play' || path==='/launcher/logout'){
      const parts=req.headers.authorization?.match(/^Bearer ([\w-]{43})\.([\w-]{43})$/);
      if(!parts)return reply(res,401,{error:'Войдите через сайт заново.'});
      const challenge=createHash('sha256').update(parts[1]).digest('base64url');
      const digest=hash(challenge+'.'+parts[2]);
      if(path==='/launcher/logout'){
        await db.query("DELETE FROM sun_private.sun_sessions WHERE digest=$1 AND kind='play'",[digest]);
        return reply(res,200,{ok:true});
      }
      if(!validToken(b.nonce)||typeof b.device!=='string'||!/^[A-F0-9]{64}$/.test(b.device)) return reply(res,400,{error:'Неверный запрос запуска.'});
      const session=(await db.query("SELECT user_id FROM sun_private.sun_sessions WHERE digest=$1 AND kind='play' AND expires>now()",[digest])).rows[0];
      if(!session)return reply(res,401,{error:'Войдите через сайт заново.'});
      if(process.env.VERCEL_ENV==='production'){
        const active=await transaction(db,async tx=>{
          await tx.query('SELECT id FROM sun_private.sun_users WHERE id=$1 FOR UPDATE',[session.user_id]);
          const stillSignedIn=await tx.query("SELECT 1 FROM sun_private.sun_sessions WHERE user_id=$1 AND digest=$2 AND kind='play' AND expires>now()",[session.user_id,digest]);
          if(!stillSignedIn.rows.length)return false;
          await tx.query("UPDATE sun_private.sun_subscriptions SET device=$1 WHERE user_id=$2 AND device='' AND revoked=0 AND valid_until>$3",[b.device,session.user_id,epoch()]);
          return true;
        });
        if(!active)return reply(res,401,{error:'Войдите в лаунчер заново.'});
      }
      const until=await subscription(db,session.user_id,b.device);
      if(!until){
        if(await subscription(db,session.user_id))return reply(res,403,{reason:'device',error:'Подписка привязана к другому устройству.'});
        return reply(res,403,{reason:'subscription',error:'Нет подписки'});
      }
      const body=['SUNPLAY1',b.device,Math.min(until,epoch()+180),b.nonce].join('.');
      return reply(res,200,{proof:body+'.'+signText(body),serverTime:epoch()});
    }
    if (path === '/launcher/start') {
      if (!validHash(b.challenge)) return reply(res,400,{error:'Неверный запрос лаунчера'});
      const id = token();
      await db.query("INSERT INTO sun_private.sun_pairs (id,challenge,expires) VALUES ($1,$2,now()+interval '5 minutes')",[id,b.challenge]);
      return reply(res,200,{id});
    }
    if (path === '/launcher/ticket') {
      const user = await sessionUser(db,readCookie(req),'web');
      if (!user) return reply(res,401,{error:'Сначала войдите на сайт'});
      if (!validToken(b.state)) return reply(res,400,{error:'Неверный запрос лаунчера'});
      const key = (process.env.VERCEL_ENV === 'production' ? process.env.SUN_LAUNCHER_SIGNING_KEY : process.env.SUN_LAUNCHER_PREVIEW_SIGNING_KEY);
      if (!key) return reply(res,503,{error:'Выдача кодов пока недоступна'});
      const pair=token();
      await db.query("INSERT INTO sun_private.sun_sessions VALUES ($1,$2,'play',now()+interval '180 days')",[hash(b.state+'.'+pair),user.id]);
      const payload = Buffer.from(JSON.stringify({pair,aud:process.env.VERCEL_ENV === 'production' ? 'sun-client' : 'sun-client-preview',state:b.state,username:user.username,exp:Math.floor(Date.now()/1000)+300})).toString('base64url');
      const signature = sign('sha256',Buffer.from(payload),createPrivateKey({key:Buffer.from(key,'base64'),type:'pkcs8',format:'der'})).toString('base64url');
      return reply(res,200,{code:payload+'.'+signature});
    }
    if (path === '/launcher/approve') {
      const user = await sessionUser(db,readCookie(req),'web');
      if (!user) return reply(res,401,{error:'Сначала войдите на сайт'});
      if (!validToken(b.id)) return reply(res,400,{error:'Неверный код'});
      const result = await db.query('UPDATE sun_private.sun_pairs SET user_id=$2 WHERE id=$1 AND user_id IS NULL AND expires>now()', [b.id,user.id]);
      return result.rowCount ? reply(res,200,{ok:true}) : reply(res,410,{error:'Запрос истёк или уже подтверждён'});
    }
    if (path === '/launcher/exchange') {
      if (!validToken(b.id) || !validToken(b.secret)) return reply(res,400,{error:'Неверный запрос лаунчера'});
      const secret = token();
      const query = "WITH consumed AS (DELETE FROM sun_private.sun_pairs WHERE id=$1 AND challenge=$2 AND expires>now() AND user_id IS NOT NULL RETURNING user_id), issued AS (INSERT INTO sun_private.sun_sessions SELECT $3,user_id,'desktop',now()+interval '12 hours' FROM consumed RETURNING user_id) SELECT u.* FROM issued JOIN sun_private.sun_users u ON u.id=issued.user_id";
      const user = db.consumePair ? await db.consumePair(b.id,hash(b.secret),hash(secret))
        : (await db.query(query,[b.id,hash(b.secret),hash(secret)])).rows[0];
      if (user) return reply(res,200,{token:secret,user:await profile(db,user)});
      const pending = (await db.query('SELECT 1 FROM sun_private.sun_pairs WHERE id=$1 AND challenge=$2 AND expires>now()',[b.id,hash(b.secret)])).rowCount;
      return reply(res,pending ? 202 : 410,{pending:!!pending});
    }
    const user = await sessionUser(db,req.headers.authorization?.match(/^Bearer ([\w-]+)$/)?.[1],'desktop');
    return user ? reply(res,200,{user:await profile(db,user)}) : reply(res,401,{error:'Сессия истекла'});
  } catch (error) {
    console.error('Sun Client API:', error.code || error.name);
    if(res.headersSent||res.destroyed)return res.destroy();
    return reply(res,503,{error:'Сервер аккаунтов временно недоступен'});
  }
};
