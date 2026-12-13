const crypto=require('node:crypto');
const {put,list,del}=require('@vercel/blob');
const hashes=["206660736e99ac58dbef62222f7ef0eef433dbea26e8950f3d06c2e2b7afc59e","290392aa2eb373b9ab8e8d8b81fe03be61858a7e6e73d1a115b180c0fcd4733d","5844e63581f43b061c49a41216752959d7c4059faf77bd528334f59cd0a3d449","3ae7be551784292a36d63c116a92d6f84b0484898a4e6143fcd885f4d7ee54e2","95bf151e09ff761e2245c0f6a9db1433ea5c9eb4a47ef9e0f83885f407526d40","d516557447d033fb9a5a0c28d7c35ffc853e51384ae31a8a63d7d22806a55d2b","1a2ffc0179524468a47dd90773f4403aee1d5b2f2215437470c0ba18ac2f1c6d","9668e336cef6a5384d295f2cd84d6cf72af19ca8bcee2b5fed5b625f11bfed80","b305576193f8db047c84d459ddcf047793872d1d532399919b5a4f9263faad00","7b8fef8c3b1bb655c6a83234a62860fba01ac0dcc0d2d02c1c0e7c9eb609bb3f","a2cd18a37bcb6e1a2b44ffa29bde96247eca9b328428f91d96545d1ae40995be","7ad760cdc7e7623d503fbdcbf461e9e1f9e46826b66e88e30842f4cbd8cb379e","763fdb2269efb708ebc4490269734deb38dac9f0de036abab4693cef52bed68e","e1476c06fe121ee155e62b3979501112160821601433a8b17e38f8e4cae8fe68","ea3e5bc7c1802345c93130e970cd88f2e4cf69db96bc88bcbd4904fcc1ab506b","c0e17172261e2f173824ae945b77d71d99f1111a2f3fe950ba3321cad5073504","b87f7404e52021ca87ce2119d45f28271f8cd2b405ec504553df528e295bd083","58123e7dcb62c30d53fbadb82797ed7cb7a3234938f385f88f51915cc48170f6","e7ef9087db3fc3a39f07cad5cb4f91d99b6c81318c8add67e2939be908f8ef67","3fc06e79abe1ced8b9015ee0b4a323a66c71e675bd94978a20fadc793b36087c","f77a8968d31d566ff97e7065bbe5c3e69dc5012f003a712cda3fac15b7f4bb32","f4c801d805ec9c6c24c1712507ceef5ac077da8c2725be151529040d4bd2adcd","8c8de325de022b39628cd8d477bf44bd269300c6ee58bf87040caafd1bc92def","e960fbaa8e04871d4ed07adad6bb39a5d1a95daf01297c20814dcb92dbfff4f3","6b4c5ddd913244d624a0337e286ec8b8b86f407726ec22d29a718c663a273a0c","cc75208d6c75aa23b94b17bcba71d3b1ca0d87114d6f2a56b738a5dcf5891760","0c6795660d999bb8290f55c321c0cefa7e9a6bfdd04acdf279a5ebcf99baa0cf","ebd0cd41ef9d460e7eb3287726f57969e6d8254987e1bfcaade900e2938fcae5","b196eccff9ba29580662f69164514fe78e57fbc9db4081dd4a69c3bc8748d3ee","e708cefe575126d723a3836bdbfbcdbacf89c5d7b6038c3bfa3c91b837309399","93d58bbd2f82f17793b86c2360e8c3250a19dc09c475f5bc35da179660a7b75c","dd1c7bb71bee0fef1410774c7cad645aaff6c4081f36f1cd2d930d5a6b83a1b7","8c3ad9542f86c7ef54d761d8b472c5a880a44676e814e1e6e51268ab0360a2ab","2f8bb4c5c671c9c22709b9859367bc8d2a23de0a2fa7018384a446714e3d63f4","593bec52cff008bb71d5f18fbf39cce0b63cd8235e7a8f0784adff41dfbb8aa9","cde0676a6dc2a2aacf44c07f4b4b22325f466981b9bd51e31e489381b73c11b5","9356d2fc3596e9c2a9bdf31562dab5623216c8a9a6c50e1ea4d6d3780c9788d4","6d1a7aa1b06686ec785e04a27cae5ad63bea88736142966ee54c50fd18bbbcbf","7d133c48f92e900a16f4d34cf7aa4dfa927e3701c79df4acc4b123e0c717dd88","8aee24e32dff6ae455d9d3d9619c354274ae1a8da50cd237ccb13e2a503d34ca","080be4cb203229c0192d59b964a270b848d17fd661439f3b2c2d8ceda709abb1","226c6fdc1e95baaa8b1f75e0fee5445704fc02060a6fd88faba3fdfe55c012e1","053914b8867f294e84abf5f484633286dff4ee8eeafe41959bbbead25a61be3b","d05891e0033fbe9115093938d40afa5b45586d615dbf03c9a9bf7f2bbb8da311","fc4a45674554a1c20c3b14eeb63197ab5995a5db1c60407058cf0f9d1785eabe","95211376760a2246fd2860818578775ac9595bb4f6741021b29f02cffe29cc11"];
const key="-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAU1KLjWHv0KBGNThPsWTUU0vCv6SLZsehYZKbGxYk8No=\n-----END PUBLIC KEY-----";
const prefix='staging/652199fa0d97/';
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
      if(digest(exe)!=='652199fa0d9759f06028a973ff04ce794d117b24a2143d3004132045c9467ad2')return res.status(422).end();
      const result=await put('releases/652199fa0d97/Sun Client.exe',exe,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,multipart:true});
      return res.json({url:result.url,download:result.downloadUrl});
    }
    if(!hashes.includes(part))return res.status(404).end();
    const b=req.body;
    if(!Buffer.isBuffer(b)||digest(b)!==part)return res.status(422).json({type:typeof b,size:b?.length});
    await put(prefix+part,b,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,allowOverwrite:true});
    return res.json({ok:true});
  }catch(e){console.error('release',e.name);return res.status(500).json({error:e.name,stage:['missing','mismatch'].includes(e.message)?e.message:undefined})}
};