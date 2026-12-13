const crypto=require('node:crypto');
const {put,list,del}=require('@vercel/blob');
const hashes=["10277eda272e2b02c90b238c0c18890776b4741c4f8fadcc19cb51ed851ea44e","4b499ba45770e5c78a2413d9cf654b77c66275a18dc7fc284770d55db5e96610","56fd5a22892a7182b61ff79107731d4bfc12e99f746b09a7c884182d907b2dfd","ea7304732f1febc80e29f5022a57f01eb736c17cdaf021240f49dfa02786360e","2cb46d7c94935441a0d680d3b94599d5f4e80d14d659211b07102eab16d479b5","ebfd9fc4b47c8b005f020958b2c3acc80ed6d5e3e20a8cbe3d43462f1c41370e","16b303e6dc8a08a6c30c80880d706a15f3ef32117f116eab94c47d15d9630e9b","a2c45f87734fb06cef6aa66974f2482b00034e4ba5c341828f9e1cbd32cbd2e6","2e6ceeb6707d7f41759f6961327d20c3920a205a0465dda897e61e839daea4ec","b9b2862ffb491acb77ab82995d619641d99989bdfcaa17f1bd3243ee326db12f","692eb01e6f015721374a639bb1f9f42ca602929eef3efc1779b29650c135c033","917db6a69c9ad25ee80b0e578f367a308bfaf946c4d096d1ed6f595e6281ba6d","c97546b3cbd03aedffc9b3539f3a06e4ef0d1a9dc31df63ef3919422fdc44a40","ed1ba7dd05f3883988e04f5818af5bff6c6fc775a419a334669c52c6256b8b50","ffec6c33b852b4dfbd03f9f746b228b92d15ba8be2a1e787d10b024d8d7729c1","fe000440bed25ce75a953ee5d4afc339c88ccff56a7726216c42b0c23756ff7b","2d7dcae0934ecba322dce141e455c27b44c64e0e95df4fde5558c320b8f54301","608b4c0fce44fb78d9f15810858140b5b31f9abdace2fef230ede3f84a15c524","20a40fc684b152ce6313e469c8a937d72cedf6c53542fb536249ca2bf13f91cb","e32c029b1451e73179803db7076d01f8ad5f384929f8c544970042c5b134d371","de5f3a4f2fdd6fb4320d743fe6317055cf22325b8cbc7ac4db416f28581e7965","9fd38dcb920b88cf7afb3d7af2675f5c48120db95e469958adfa5b28c3cbe04e","9a7e193cdc0bd0769c02d2dac8b00e966d4bea91a1d89163df792a155bdef5c9","c710989c97c879792c61768c5d2f0f76f6fb76834819c2587287697f59c22537","5ff585eee6addb020f4de6524b70d521c5a9464de0227dc435639cfe873ad97e","4702a19fafbb1baeaa569ed953a62bc72636e43f2c669572611457d9388c76e9","b5bddbd755d86aa00eed91cd1e9bbc647c7084a5e53aa7ea4ac46d455517ed1c","1dcf6db72d62f4ea9e7e3cde60b1aa57a550177ed2e7df04bc3c0f1974e7d8b6","68c4960ba2c13560c1e72b1a50e8f5c908629cd270d5456954a7d9379fb5648a","797e68a72d13bb01e614f2c89a041e9de95f1a8c85d338fcf56455b608eeb041","6cf447a494efe8c5ab798255f26690ae7b77390b547af74dc73ab97c62c4ab86","c76028cecb916d3fd791c7d2a95e447a093578aef6f9a02b76891fd2ef100a49","dcf83c69c7b8dd2b923ef5e074146fd0eff259f76882ab80319b97683c3bbf0c","c1dd81f54a72cace4994c2c2469e466c054d850bc8312adb7a1597817b93a42b","51cbba8cee967f80a8ed15cb4a9f790f1ce6e73203253ddbc759e326ea95431e","40cc4e6594bab8b080c3c1f5b259b4e177ffbe11da1f2f8c9aebe7711d509ea6","9865636b88d4adc08ef7c96b042063ded60fb882323bdab1cc0100967492aa19","eb6e73f27b6c2dd298d724bc33e191cdfb076b9a78872ff5fe738089a49ae528","8c9d486c6642389f9e823210536236144e9c763769053b79d5583be89b5d2ef3","78be5ff990035c59fee168f471f2003d09388865ac3852a670dd5c5c37c18e6d","755eb0fd8b5ada493e3c2d4185075f47e6679db82f1b21d3274f9eb56bc38df0","ce2b1dd87bc80d4cabc6a8c58164eb201ffe56143d84b4175fedbf603b274359","1f1e98e1dcae62b9c76f582381c72416c7a34c9bd12b0871cda7a545b90fb239","f280eabebf535500fafdbf25e40562e95128438c038172c2231170cbf6421083","8f3005d13ce8264e9a5698fa0a5770e14ce3c03ed0dce0be3ece5abf38414490","f4bade50796e22090369c2ff84f632301a0fcd792791d8da1be344b1dcf28e56"];
const key="-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAUIFz9abQ6DYr/68CzLes51JC+vctU9ZkSnf7ECUPvkg=\n-----END PUBLIC KEY-----";
const prefix='staging/22617855254c/';
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const part=new URL(req.url,'https://localhost').searchParams.get('part');
  const stamp=req.headers['x-time'],sig=req.headers['x-proof'];
  if(req.method!=='POST'||!stamp||!sig||!(Math.abs(Date.now()-Number(stamp))<300000)||!crypto.verify(null,Buffer.from(part+'|'+stamp),key,Buffer.from(sig,'base64')))return res.status(403).end();
  try{
    if(part==='finish'||part==='clean'||part==='status'){
      const {blobs}=await list({prefix});
      const urls=new Map(blobs.map(b=>[b.pathname,b.url]));
      if(part==='status')return res.json({names:[...urls.keys()]});
      if(part==='clean'){if(blobs.length)await del(blobs.map(b=>b.url));return res.json({clean:true})}
      const buffers=[];
      for(let i=0;i<hashes.length;i+=6){
        buffers.push(...await Promise.all(hashes.slice(i,i+6).map(async hash=>{
          if(!urls.has(prefix+hash))throw Error('missing');
          const response=await fetch(urls.get(prefix+hash));
          const b=Buffer.from(await response.arrayBuffer());
          if(!response.ok||digest(b)!==hash)throw Error('mismatch');
          return b;
        })));
      }
      const exe=Buffer.concat(buffers);
      if(digest(exe)!=='22617855254c179cbffaf015ec2a256027cd0d6d492a1aa1095e787a52efe238')return res.status(422).end();
      const result=await put('releases/22617855254c/Sun Client.exe',exe,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,multipart:true});
      return res.json({url:result.url,download:result.downloadUrl});
    }
    if(!hashes.includes(part))return res.status(404).end();
    const b=req.body;
    if(!Buffer.isBuffer(b)||digest(b)!==part)return res.status(422).json({type:typeof b,size:b?.length});
    await put(prefix+part,b,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,allowOverwrite:true});
    return res.json({ok:true});
  }catch(e){console.error('release',e.name);return res.status(500).json({error:e.name,stage:['missing','mismatch'].includes(e.message)?e.message:undefined})}
};