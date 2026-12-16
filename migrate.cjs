// One-time production migration. Never publish an unverified release.
if(process.env.VERCEL_ENV==='production')main().catch(e=>{console.error('Migration failed:',e.code||e.name,e.message?.slice(0,120));process.exitCode=1});
const sourceURL='https://5mnhmd3abr7qx4qm.public.blob.vercel-storage.com/releases/652199fa0d97/Sun%20Client.exe';
async function main(){
  const {Pool}=require('pg');
  const {createHash,createCipheriv,randomBytes}=require('node:crypto');
  const {sha,size,iv,openRelease,record}=require('./lib/release');
  const {del}=await import('@vercel/blob');
  const {Readable}=require('node:stream');
  const db=await postgres();
  try{
    await db.query('CREATE TABLE IF NOT EXISTS sun_private.sun_downloads(digest text PRIMARY KEY,location text NOT NULL,material text NOT NULL,bytes integer NOT NULL)');
    let row=await record(db);
    if(!row)throw Error('No protected release');
    let total=0;
    for await(const part of await openRelease(row))total+=part.length;
    if(total!==row.bytes)throw Error('Size mismatch');
    const old=await fetch(sourceURL,{redirect:'error',cache:'no-store'});
    if(old.status===200){
      const original=Buffer.from(await old.arrayBuffer());
      if(createHash('sha256').update(original).digest('hex')!==sha)throw Error('Unexpected public file');
      await del(sourceURL);
      console.log('Retired original public release');
    }else if(old.status!==404)throw Error('Unexpected status '+old.status);
    const check=await fetch(sourceURL+'?download=1',{method:'HEAD',cache:'no-store'});
    console.log('Old release HTTP status',check.status);
    console.log('Verified encrypted release SHA256',sha,'bytes',total);
  }finally{await db.end()}
  async function postgres() {
  const url = new URL(process.env.POSTGRES_URL);
  let ssl = { rejectUnauthorized: true };
  if (url.hostname.endsWith('.supabase.com') || url.hostname.endsWith('.supabase.co')) {
    ssl = { ca: require('./lib/supabase-ca'), rejectUnauthorized: true };
  }
  for (const parameter of ['ssl','sslmode','sslcert','sslkey','sslrootcert']) url.searchParams.delete(parameter);
  const pool = new Pool({ connectionString: url.toString(), ssl, max: 2, connectionTimeoutMillis: 7000 });
  try {  return pool; }
  catch (error) { await pool.end(); throw error; }
}
}
