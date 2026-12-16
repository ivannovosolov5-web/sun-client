// One-time production migration. Never publish an unverified release.
if(process.env.VERCEL_ENV==='production')main().catch(e=>{console.error('Migration failed:',e.code||e.name,e.message?.slice(0,120));process.exitCode=1});
const sourceURL='https://5mnhmd3abr7qx4qm.public.blob.vercel-storage.com/releases/652199fa0d97/Sun%20Client.exe';
async function main(){
  const {Pool}=require('pg');
  const {createHash,createCipheriv,randomBytes}=require('node:crypto');
  const {sha,size,iv,openRelease,record}=require('./lib/release');
  const {put}=await import('@vercel/blob');
  const {Readable}=require('node:stream');
  const db=await postgres();
  try{
    await db.query('CREATE TABLE IF NOT EXISTS sun_private.sun_downloads(digest text PRIMARY KEY,location text NOT NULL,material text NOT NULL,bytes integer NOT NULL)');
    let row=await record(db);
    if(!row){
      const response=await fetch(sourceURL,{redirect:'error'});
      if(!response.ok)throw Error('Cannot read original release '+response.status);
      const data=Buffer.from(await response.arrayBuffer());
      if(createHash('sha256').update(data).digest('hex')!==sha)throw Error('Original checksum mismatch');
      const key=randomBytes(32);
      function* frames(){
        for(let offset=0;offset<data.length;offset+=size){
          const cipher=createCipheriv('aes-256-gcm',key,iv(offset/size));
          yield Buffer.concat([cipher.update(data.subarray(offset,offset+size)),cipher.final(),cipher.getAuthTag()]);
        }
      }
      const blob=await put('protected/'+sha+'.bin',Readable.from(frames()),{access:'public',addRandomSuffix:true,multipart:true,contentType:'application/octet-stream'});
      row={location:blob.url,material:key.toString('hex'),bytes:data.length};
    }
    let total=0;
    for await(const part of await openRelease(row))total+=part.length;
    if(total!==row.bytes)throw Error('Size mismatch');
    await db.query('INSERT INTO sun_private.sun_downloads VALUES ($1,$2,$3,$4) ON CONFLICT(digest) DO NOTHING',[sha,row.location,row.material,total]);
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
