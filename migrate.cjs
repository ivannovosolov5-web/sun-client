const {Pool}=require("pg");
const {createHash,createCipheriv,createDecipheriv,randomBytes}=require('node:crypto');
const {iv,size,sha,openRelease,record}=require('./lib/release');
const bytes=206924288;
const prefix='https://5mnhmd3abr7qx4qm.public.blob.vercel-storage.com/protected/';
let step='setup';
async function verify(row){
  let count=0;
  for await(const data of await openRelease(row))count+=data.length;
  if(count!==bytes)throw Error('Size mismatch');
  console.log('Verified complete release',sha,count);
}
async function main(){
  const {put,del}=await import('@vercel/blob');
  const url = new URL(process.env.POSTGRES_URL);
  let ssl = { rejectUnauthorized: true };
  if (url.hostname.endsWith('.supabase.com') || url.hostname.endsWith('.supabase.co')) {
    ssl = { ca: require('./lib/supabase-ca'), rejectUnauthorized: true };
  }
  for (const parameter of ['ssl','sslmode','sslcert','sslkey','sslrootcert']) url.searchParams.delete(parameter);
  const pool = new Pool({ connectionString: url.toString(), ssl, max: 2, connectionTimeoutMillis: 7000 });

  try{
    step='read';
    const current=await record(pool);
    if(current)await verify(current);
    const rows=(await pool.query("SELECT * FROM sun_private.publish105 ORDER BY part")).rows;
    if(rows.length!==66||rows.some((r,i)=>i!==r.part||!r.location.startsWith(prefix+'staging/105-')))throw Error('Staging incomplete');
    if(!current){
      const key=randomBytes(32);
      const output=Buffer.alloc(bytes+Math.ceil(bytes/size)*16);
      let next=0;
      async function worker(){
        while(next<rows.length){
          const {part,location,material}=rows[next++];
          const response=await fetch(location,{redirect:"error",cache:"no-store"});
          if(!response.ok)throw Error('Missing part');
          const data=Buffer.from(await response.arrayBuffer());
          let pos=0;
          for(let index=0;index<3;index++){
            const frame=part*3+index,n=Math.min(size,bytes-frame*size);
            if(n<=0)break;
            const dec=createDecipheriv('aes-256-gcm',Buffer.from(material,'hex'),iv(index));
            dec.setAuthTag(data.subarray(pos+n,pos+n+16));
            const plain=dec.update(data.subarray(pos,pos+n));dec.final();
            const enc=createCipheriv('aes-256-gcm',key,iv(frame));
            enc.update(plain).copy(output,frame*(size+16));enc.final();
            enc.getAuthTag().copy(output,frame*(size+16)+n);
            pos+=n+16;
          }
          if(pos!==data.length)throw Error('Invalid frame length');
        }
      }
      step='assemble';
      await Promise.all(Array.from({length:5},worker));
      step='put';
      const file=await put('protected/1.0.5.bin',output,{access:'public',multipart:true,addRandomSuffix:true,contentType:'application/octet-stream'});
      const row={location:file.url,material:key.toString('hex'),bytes};
      step='verify';
      await verify(row);
      step='record';
      await pool.query('INSERT INTO sun_private.sun_downloads(digest,location,material,bytes) VALUES($1,$2,$3,$4)',[sha,row.location,row.material,bytes]);
    }
    step='cleanup';
    await del(rows.map(r=>r.location));
    await pool.query('DROP TABLE sun_private.publish105');
    console.log("Staging cleared");
  }finally{await pool.end()}
}
if(process.env.VERCEL_ENV==='production')main().catch(e=>{console.error("Release failed",step,e.name,e.code);process.exitCode=1});
