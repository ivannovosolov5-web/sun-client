const {createDecipheriv, createHash} = require('node:crypto');
const sha='652199fa0d9759f06028a973ff04ce794d117b24a2143d3004132045c9467ad2';
const size=1024*1024;
const iv=i=>{const b=Buffer.alloc(12);b.writeUInt32BE(i,8);return b};
async function record(db){
  return (await db.query('SELECT location,material,bytes FROM sun_private.sun_downloads WHERE digest=$1',[sha])).rows[0];
}
async function openRelease(row){
  if(!row || !row.location.startsWith('https://5mnhmd3abr7qx4qm.public.blob.vercel-storage.com/protected/')) throw Error('No verified release');
  const source=await fetch(row.location,{redirect:'error',cache:'no-store'});
  if(!source.ok||!source.body)throw Error('Storage unavailable');
  return decode(source.body,row);
}
async function* decode(stream,row){
  const key=Buffer.from(row.material,'hex');
  const hash=createHash('sha256');
  let remain=Number(row.bytes),index=0,used=0;
  const frame=Buffer.alloc(size+16);
  for await(const bytes of stream){
    let pos=0;
    while(pos<bytes.length){
      if(remain<=0)throw Error('Unexpected data');
      const n=Math.min(size,remain);
      const count=Math.min(bytes.length-pos,n+16-used);
      frame.set(bytes.subarray(pos,pos+count),used);
      used+=count;pos+=count;
      if(used===n+16){
        const cipher=createDecipheriv('aes-256-gcm',key,iv(index++));
        cipher.setAuthTag(frame.subarray(n,n+16));
        const data=cipher.update(frame.subarray(0,n));
        cipher.final();
        hash.update(data);remain-=n;used=0;
        if(!remain&&hash.digest('hex')!==sha)throw Error('Release mismatch');
        yield data;
      }
    }
  }
  if(remain||used||!index)throw Error('Incomplete release');
}
module.exports={sha,size,iv,record,openRelease};
