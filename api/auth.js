const { Pool } = require('pg');
const { connectTurso } = require('../lib/turso-auth');
const { createHash, randomBytes, randomInt, scrypt, timingSafeEqual, randomUUID, createPrivateKey, sign } = require('node:crypto');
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
  try { await pool.query(schema); return pool; }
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
async function profile(db,user) {
  return { uid: await profileNumber(db,user.id), username: user.username, email: user.email, role: 'user',
    createdAt: new Date(user.created_at).getTime(), subscription: null, hwid: null, hwidBound: false };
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
module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control','no-store');
  const path = new URL(req.url, 'http://localhost').searchParams.get('action');
  const get = req.method === 'GET';
  const websiteWrites = ['/register','/login','/logout','/launcher/approve','/launcher/ticket'];
  const publicPosts = ['/launcher/start','/launcher/exchange'];
  if (get ? !['/me','/launcher','/launcher/session'].includes(path) : req.method !== 'POST' || !websiteWrites.concat(publicPosts).includes(path)) {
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
    if (['/register','/login','/launcher/start','/launcher/exchange','/launcher/ticket'].includes(path) && !await limit(db,req,path))
      return reply(res,429,{error:'Слишком много запросов. Попробуйте позже.'});
    if (path === '/launcher') return reply(res,200,{available:false,browserLogin:true});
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
      const payload = Buffer.from(JSON.stringify({aud:process.env.VERCEL_ENV === 'production' ? 'sun-client' : 'sun-client-preview',state:b.state,username:user.username,exp:Math.floor(Date.now()/1000)+300})).toString('base64url');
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
    return reply(res,503,{error:'Сервер аккаунтов временно недоступен'});
  }
};
