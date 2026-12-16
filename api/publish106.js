const {Pool}=require('pg');
const {randomBytes,createHash,createCipheriv}=require('node:crypto');
const {iv,size}=require('../lib/release');
const pins=["mO8b3oyl3IxrHYMHDxUpfSa0GKpc9PM6ZHcOVj9Pk5U=","pxuZmyLnY8CT9eEMjxbJAr9+J/xN/pMJNtu9zKc5x7Y=","C03DPjoqKfgt+bVK/4aXuUCHkdIY1wFDU0NO4rmPQpQ=","f+oa57Xs2Q2b+RQv+OknF6PrQSzInNEiljolH00rJo0=","Ws0isnMp+WB6DhizPLacLEZ2qRKAk1TopdHzpHW7qiA=","/X1WBVERktAkyCwC3YOmApsaXjWopaf/DwNWwYNaGuw=","oXbsZK/gBexNe44bV16ewEKX1INevzC3mKjST1LX9Zg=","JImYegQ09s49c817JVQ4Qy5Zitsr7dNYOdN3UJKZjIk=","Xfd+lm1/We27xqs9Fxl8ZD9r16jY89r3njRBmvRpPiM=","J1C5Gr7rN3y9aqFrf/iQwCR5OTmcaFcLTBA0cWX0uVs=","8ibdSuRuteZ3KMDcdzUi1gYnkG0slsrU4QTxQ4IT2UA=","VUR4Ov+lW1wktlaEuXJSrOEVideZN8Z4fXR66cetcSc=","OZ+1eDuAyTdX2eQkQcJ4vkhfU7AnnNr/dnZaejbH+QI=","c91V1Qgyb1Z36rPunYs9ZqPz/ydJZBQDuKebb2mGaHk=","uJxDoHGB4lR741g5IunjBaudsKCekFgiWExNizcjfK0=","2Z5cR5F3lNmOjsy50CTUSdqHA6S1ybUD9SLZi8q519c=","YEDvcmwzxRjYXQnKCn53ua3qqMQ/k7AsIz/q1bdEcIg=","QK4F7PtYtLPVS5U2WkG+S5+9tJ7nkqiz599ZJ5yFnzw=","I1Xt8lB8ihtnuZHKPgs4bzknvsxxKvMDgSCVs6DniTQ=","Kxf+fjE63vCkjfuUDMJgS+MrDqACvVC5ZFCS8/RDClU=","GxxUJ+yxGcSko3U3ln8frbKW1MJx68RhL97zbmkJObw=","VLbxDB9t/q5Hod4toD12Hv04aEcd0L3MQ4k+IStYaHc=","fEmYL4EjhJvExCORdkfdnuRk7OfaGt+/FXwTOoytq2s=","O9Ti1xg6YRl+lhaBcuEkiNcBNE8Xfx6IiOl0vUqC5L0=","+EEFiGyxquyv86/oFJ5ZqeGzFpXm5HINmgdT0FCDuAg=","xvxFIJeLxXQ2feDZ+KMMJVxeDPVWfp8vsREQnuKORno=","mrY04yOuSluJ24c0P0rN20rlFMBUPd0y3C3LfOZWuqs=","d+usSX3R/XemG4X/2nwHjrQ27neV5/fJ3QSqBSDJ/6E=","CUcgTqlNTRvbawrrrNRxtlP/UHF2NqD60xAN0iirQV8=","N4bqpRhYaCZF2KeaXuuOV+WtYfXmXgAMYsedcB9TJuk=","4fiMKMWnISRvGVb8yQAUKyZfv83mshwuqlPEkhvgJRk=","7uFZU/+V+10ZX/f9qoBA9skWFc6bnxISIdawaHgJ2uk=","rAECXN9h/Gv9NH166AXra084ISMB/9mSge/xJyblCuQ=","v5iiIRWyCSzWG11yzL2TIBD2HHQxcxYsT92ku+HYWyU=","yXPFd+XhcaEPKTUtVrH+ya8kERGwuLvQz0nF9cUUVho=","TK8UVGrgVQiDFntDFo4eobRZlKNhb9G6cw9X4O/LNzM=","khlQd4tK+dSM0XilH1FbP3xeKJ3rDsfS7COadDqbsfU=","s6donW9ZWS8i9dThGaW/+qEfcBvtv6Rjn/jEQM3hdmM=","u9YfYJa3OsaUc3QB0aGkPcbWV024YPXj5BFYk9FJqt8=","L8rNA7cbfg9tzkMmp7IqCHhwqC1b06gMz7qWqoockfo=","VBhFkew1m2PFqKCg3MytgiaQYiKcbuA+iTGJU1FqijA=","GcjgF3hOOubUXI/ltIOUHl2NTLSrcC3iIvAHh7OzC4o=","+7/C4C5R67A8F3yIZ6BNKbZdy8ukfw4fDDmhpa3QTM8=","ck6kw45E6atv+2g6lSrtu8H6JCWytW9icHviZfMEjjs=","rc6qOYlX/CwQ3HtoF5LFzFQdhccalVU0cfLW5m0ZQ60=","tjVL12uT0/MFQhC+zLhQ/x4IGWotka2+ecypl7t7Gy4=","afP1MBMfBKDIxW0z4GzITHmKZXo6cMzJ1comEVv+6O8=","apjnOqa47iV5FpEkBRXyQuy67yfPIGoLNxFIKwxjfiM=","P+tqY4DQZ5uajpbxz5UGQKKirs0VmNilOjsYw+JI6Cs=","X1IYFIEMUx2wNrk0bYG9+dGDWKG1hI1lAxJo0xNLWcg=","Qwpm3O98zurLmkPqTrur5zpsgQLWExW4ZBmfdmGempo=","oTRcCLXIzvw5s3b1BDNqJ3J67tIrgFWEFj3gpYahLq0=","hk9/uq5hl+jRpq+QB3sXKp5UWHMLCV7O88TXLBbgAoY=","hlsAQiPMzo+YWAWfMUnVN/BXPYoVuy16vTHibeG8Ifs=","HpaN86N5EE3hRSlVbdvLjaKj4uSSaL3qBRzDOlw1V9E=","Axx0QgXQtT9Mjks2ZC9+rElE1gVD6fL7Bq8nlNPuGaE=","QX4cWfIa/pm9s9XUOr5rnUv30WgfT10roQp4q+qoMJc=","wNXvc+6tmlFfJyZUKeQg6xD5dhFj4i2DBeG+Q67qBYU=","ZiY3hKEk77KiAWMFbssRR3OuAbtBYI6gc8qa0N+ZoHo=","sU0L24qtzY0U+scILieHu/JuAMOpFSGXRdE8a1FfShk=","CjEaiFt+YrmnE0j6VoiRL0YgNYdERjdAXOUrP1bI0ZQ=","3im5U4D31HB3SNG0iwh9oYGEsOmdV94Ta97VnzBHtcg=","ekBeK6jw2KVCM5DbDZ6nEFesGUcPuoQ36Ris2GvutSU=","WI6l3I47QYdsII11DwxJVha0bmUHtSD8rn5wSMYo2Nk=","ajad9OLisDw6EgQIM6SYzhah4w+rdU4eJdrMcuuPiQk=","8FhnQrR2IF73S1YDH7WCviZ7Dj7QRzZmHosxVswmNck="];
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
     req.method!=="POST"||digest(Buffer.from(req.headers['x-publish']||'','base64'))!=="7GRk/T9V3fZrML9MOdGFabAXSBxX4+xQakpy6vnCgFY=")return res.status(404).end();
  const part=Number(req.query.part);
  if(!Number.isInteger(part)||part<0||part>=pins.length)return res.status(400).end();
  const data=req.body;
  if(!Buffer.isBuffer(data)||digest(data)!==pins[part])return res.status(422).end();
  db??=connect();
  const c=await db.connect();
  let step="stage";
  try{
    await c.query("BEGIN");
    await c.query("SELECT pg_advisory_xact_lock(106330,$1)",[part]);
    if(part===0)await c.query("CREATE TABLE IF NOT EXISTS sun_private.publish106 (part int primary key,location text not null,material text not null)");
    const present=await c.query("SELECT 1 FROM sun_private.publish106 WHERE part=$1",[part]);
    if(!present.rowCount){
      step='encrypt';
      const key=randomBytes(32),out=[];
      for(let pos=0;pos<data.length;pos+=size){
        const enc=createCipheriv("aes-256-gcm",key,iv(pos/size));
        out.push(enc.update(data.subarray(pos,pos+size)),enc.final(),enc.getAuthTag());
      }
      step='store';
      const {put}=await import('@vercel/blob');
      const file=await put("protected/staging/106-"+part+".bin",Buffer.concat(out),{access:"public",addRandomSuffix:true,contentType:"application/octet-stream"});
      step='save';
      await c.query("INSERT INTO sun_private.publish106 VALUES($1,$2,$3)",[part,file.url,key.toString('hex')]);
    }
    await c.query("COMMIT");
    res.status(204).end();
  }catch(e){await c.query("ROLLBACK");res.status(503).end(step);}
  finally{c.release();}
};
