const {Pool}=require('pg');
const {randomBytes,createHash,createCipheriv}=require('node:crypto');
const {iv,size}=require('../lib/release');
const pins=["PqFrX4KwPclidVh9xZmiLXqKz9SoCaMQf9O3I3zM4oM=","O42G3rcs75v5eVmpvUGaEa1RucW3+5qgJz0UKYsQbgk=","LSqobRmxMqiD9OBn0p++IWr7ze/6IgJSuZp62HcFphM=","D7czDnMWl8Wudjsqyhpkr48nNNArUqbuFAjjq1u08VQ=","KIRIUTlvj2rkcNJSmF4rcjNJGigrGYt6TB0vpfbM/uU=","LUj525+eM7NH455IGZ7Ta4qBKIploJ2dgF0lSiLXfGQ=","2GdnJy7WzghpLE8f7+xwxuvh0KwttGc+1uX0kI4gNfo=","3/0jTHzGDZGNsxFxpcAj5mI89Byvbj/GKU7I6HQRaBM=","9Fjvmt3l389S3m21ljsjVPF/bRDLj2pr5IsjuhPdkEg=","yJFMmw61GBNFy1+hu/Ja+aN6iXUxhpc3iTRZgqXeCWY=","/fZlcg5ppv6FfIXZLYmh0qhxi0k1HamBQLu4VV6GbGg=","4vHpeP38IC8SpXKMqzglcvMTv9Wn6QrvMpX66WjJGr4=","AS8Jl1bHZPkKPEauGspWAq3gAZw98E7+Td+h2MRPE7Q=","VbtM78R++fh9bHk10PRYF+L4GUVkW/7alrbFODrTPyU=","G4DVx8jXr/SZ24p7cS21kAOK0jtt5mWXj1GtH7rggN4=","8mKgz/1/YetbC85XqWALi7Il+Llq1YdQ0owVlm2g86c=","bf9Byqw0P/84DtadxGzVfcIUvwE9iSDgcBLH16Tb4OM=","daSyGqjWd0WPP8ohTvgckR0Kjh49AboeYiQEqsfK3fo=","p9/Tg54b5kPErm+MeesQbqmfFZaLMFnCG8VM8eJOMvI=","aSFfBXFiVrIHyRTuvuKy1E2c3UtdXrmO0ZW5kYonadI=","tw3ZggVUrnaqmD+ddQibiyp7514LakHkj8NjwmmPNPk=","8fVnBJtqg515oZhiTikRa9mrbyJ72vplmaeO61rICmc=","um6cNUA/kYNRXfxUrlquTn3ZPV3XyUcQq9IGi71soeQ=","z1rhVpt57DoMzJpOijHH9LhlURK//NBYhn67CDXw1f8=","EbVa4keCqSyDLHG3eNSQuTnr7qekvUjmywpO0f+UjiE=","CLeaM2Ps8FXXvF2mywA/QtjCiykSMp1FQaMBihu1Irg=","Et3hOH0/f8OUMRuN0npId8cMT+GApVUoLGIkjmLTmaU=","DDMf/OcV5JwqFrcHtjfmC3SYjs4ang53Mqk9OyOBzVQ=","0eL4TWfY5anU1ACzM9RcGzLQIOxnhSzrzr7dsSQTF/0=","LVarEDU788yPyQMsSxRR3RyBmONwjMN56BMLPSvJJsE=","d46JyUF2/g4o6/O+jFOX+GirYRuHTr6RegtcmRRKpSs=","OLOhEorxJLsJkWHKEaYAjNKg9WKF4dKnstP7Mo0vu1Y=","Xpdty5aOuy37nKY+vg7i4JNWrQ2uGqWrhRH44dHKayg=","dRNzJewnL/OE/Xs+MU6Z1fSr/h+GNjS9zvZCCYPnIfM=","Ubcv6g+q/qnqKfM0wS9ZwGV17F0BvMEeiRTOBcEpBKU=","TxdjTMqm5JzoWEDGNfi9ldRGBAujvh3KpMkhJlbou0w=","NhKwpJD6xxMekxcU50mKLPnxuO1Bu7lvTHnLN1JEIa0=","zhsvALgOFD4GO0snDnrWbwiV7GB97OMyo5mQBd2nHxk=","IdXSN/A7lmB5atHbBSrcYgTTltimh8K3vWqMibN6aDk=","AVQ27Np6+08CAoFqX3lS4KguSxFrjEdkTri9Fw6aJuk=","IxfSciy2gu0xS+iJgz+jg4wgyFS1VoBbNAEYItE75gI=","g1VwR9v+PdQ9fddT5QwqNRr9F0/WNPTaOCe84RCIiwk=","Hvv3iWOc3acXusEVpC9jIvoBhthwZw607TILNvsae+c=","Ev8uXtnslCa/ombg+mDzXcF1EYp/MSCGKZfb3ySvb7w=","ZM0ONxH7ZQO3LvoCP6b7HjiKC9WKNODpLgBF3KTbqnU=","1LwF+9OniOOpS68Ypn+qGbZfKja5lTVWyuaEPoqx+rM=","glBPK/E/ucskqyNsWk8BWlklDnjrQRPkt2bJ6RLATeE=","rWJjaYiwNhUlo3OZzSYRWmbfgUMfikF3Z97mZ4QbauI=","9nrALb8uuunYkzr7HUog7jjCU3fwoOR+g/yc08wuv8Q=","Uvow39MVSm4xSzCSiSusJtzyMBkHjlb5LNq0xTmn1es=","15KlUMypAHVZxC1cBxyjQDyHfaurxAZhD0oNcC2cPDY=","btqtp0AhA5z/y+IQhO73bBCsua3Z8mqOOy3y/O8Xtkg=","rGmHZpnnmcfEXdINE/2BPt4++r+JpCTQ8cqFgdlCFqw=","O6lCWGRUx5lsfKHkfIMhs9bVG/38lzm7d05lpHAAG0s=","WMurSejlY7TlnwXK3vwINmVwn9g2ndfu3ZQ6Mm1JGBA=","CPg1ND9kV43BWlG009wzvH0uXxH0q6sKJp2Ug8xMXZE=","GGWvEIc4e437JO6YcNoBFc4BXZCJ503zgVscfPtmmw0=","XV7SBaJMLxCTNnG4YiLZGR7oPEwxoTBkQdG6/kRmCjY=","lMl41bu7m+d+h2UOh8a38ZlxnDalFlHoW9gtAN7jrns=","YBGxVE73xyzCXIYSp6ElDoDMQwkUYFj6f8AbXWDlnFk=","1hpKGuONQaiH1pPuD7G+1a6NWhUphHPfDNIV8Zev574=","ewbCs/w/mClOl9CO2p6pgcDLAoWGDLm95fQOjQK/sRw=","rLG62UTKWYg39q3DPKbL4EvDB/nziB2zpzaMjHt2DQ4=","z1AgyT2qIlV1rGgFLNAvHsCDiBwnb5t7X0S8Z1KVm0U=","TZ3fCTWi/w2CvBv/NscXAlhsD9Jw9uqj5AlY7PEJf6s=","2uWcEAq0g43ATgFKb4Car5/yBuboyv1C+dyGoq/xing="];
const digest=data=>createHash("sha256").update(data).digest("base64");
let db;
function connect(){
  const url = new URL(process.env.POSTGRES_URL);
  let ssl = { rejectUnauthorized: true };
  if (url.hostname.endsWith('.supabase.com') || url.hostname.endsWith('.supabase.co')) {
    ssl = { ca: require('../lib/supabase-ca'), rejectUnauthorized: true };
  }
  for (const parameter of ['ssl','sslmode','sslcert','sslkey','sslrootcert']) url.searchParams.delete(parameter);
  const pool = new Pool({ connectionString: url.toString(), ssl, max: 2, connectionTimeoutMillis: 7000 });

  return pool;
}
module.exports=async(req,res)=>{
  res.setHeader("Cache-Control","no-store");
  if(process.env.VERCEL_ENV!=="production"||Date.now()>Date.parse("2026-12-16T15:00:00Z")||
     req.method!=="POST"||digest(Buffer.from(req.headers['x-publish']||'','base64'))!=="15jPp13AntjsKlhkrgWpUegYqkeSd7pNpvEt8VRd1yQ=")return res.status(404).end();
  const part=Number(req.query.part);
  if(!Number.isInteger(part)||part<0||part>=pins.length)return res.status(400).end();
  const data=req.body;
  if(!Buffer.isBuffer(data)||digest(data)!==pins[part])return res.status(422).end();
  db??=connect();
  const c=await db.connect();
  let step="stage";
  try{
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(105330,$1)",[part]);
    if(part===0)await c.query("CREATE TABLE IF NOT EXISTS sun_private.publish105 (part int primary key,location text not null,material text not null)");
    const present=await c.query("SELECT 1 FROM sun_private.publish105 WHERE part=$1",[part]);
    if(!present.rowCount){
      step='encrypt';
      const key=randomBytes(32),out=[];
      for(let pos=0;pos<data.length;pos+=size){
        const enc=createCipheriv("aes-256-gcm",key,iv(pos/size));
        out.push(enc.update(data.subarray(pos,pos+size)),enc.final(),enc.getAuthTag());
      }
      step='store';
      const {put}=await import('@vercel/blob');
      const file=await put("protected/staging/105-"+part+".bin",Buffer.concat(out),{access:"public",addRandomSuffix:true,contentType:"application/octet-stream"});
      step='save';
      await c.query("INSERT INTO sun_private.publish105 VALUES($1,$2,$3)",[part,file.url,key.toString('hex')]);
    }
    await c.query("COMMIT");
    res.status(204).end();
  }catch(e){await c.query("ROLLBACK");res.status(503).end(step);}
  finally{c.release();}
};
