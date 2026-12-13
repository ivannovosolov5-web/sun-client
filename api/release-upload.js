const crypto=require('node:crypto');
const {put,list,del}=require('@vercel/blob');
const hashes=["76baff5024f7b975b14a48ef2fd5e93bf96ad0d67e3c47e2148bd5bbbb93a967","edf26c9a62133bcc5c7fc6de3492ff570bc031ce47e1599c3e018ba9ddc0928d","31f124c5b44d7f0c66b783d7e3c7e30d878d92046674bd2e1e8861b43e46138d","9da36b687b6e44d888c2a20e3e8021926cb172ee27ee902bce90332e30981413","1c92493d3412a0d268a85537d1d21f616aa4ba8f63ed8428ce184ed2b044815a","2e795b760a2b7dcfcf989f4336264aede9a71f26594a4e40394f38f589364943","82e1c2dbaabcddf58a0a6c2922bba114643f52949f7e14d1cccbc518ccc785fd","4c056510f9a96ee5d71be3a3f489a99aaf451aedb180476c5c3841588d555245","0ca056a12abb06480191abed7c563661270c960c259a18d45dab9f4b91982d6d","cc3a4bf82487c2764aeb7960705eaf6309ccd1054d81a8eab1f2a5d79c5ca0d3","791c44827cff46eea27c1a46e0c2d212822ca97b3aa8638600db6d95cfd060cd","76a29f4031bf6b2503b67ff0f323cb18ed44444caf4b953c70d460d66d11bdfc","2629a01aeba0b72ac3e2bba606f3340bc1431b389944aace57af29514ad0444c","a60671b47181c2025a7a3246f3596b62b792347998c01ef1dd8aa6636d8e2b06","6cf1f5be73f343ef16635c3e326e40e1cd54397593b63c3cadaa83e76daf3069","4e5bd98af463318a9383cdad852b98316ec902b20db606709a816e01136a7779","5a64a4e5159165735ac8e83ea60735ca42368c0c54ddc8ccc973d32306e5a725","789aac65167c8f62d1e17abea388addc10be00d7c7c3a82a165f269c109e0ebb","b54228e160a2d1db42085abe23f554ffa546ed051fefedcb43cd78ce66da3bcd","8dfba07d992ce3b49e31fd0694ec90719d1f7db98440c6eea8c35321b0aa6e67","fcd01ec1f0409021945e620320be3ae236ca03afb781d0cd12ad0eaf5ef4bddb","e0da8fef236b07229fefd4cd1bf2482b6c437ec7ad0e6514f6b365674d4394f1","f8170b51ec20e6500713807056d195cd29102e6861af08c239f08eb6d22a2552","fee3cf35352c55ba35c7e7332d008e9831a0f5ea13274267888bea28eff7752d","0dfa9f59a099490566bebb62e5dcb1c0521bcbd5103914920baf50a65bb1fed5","f44884c17fbe3b21152a53ffe13906f6eb77bbafa1595db00b5a2e80be76b422","c91287053b46518a4726eab40967a601f53bccacd4ee8eb237e9d8a9cd70418a","11cca5b2f1950edc644fe9a7f8cc4c436d0a192057d401de914ea3b8cccf26d9","15a3d401161684c2586aa63c439459545f35edead435821db34181806941af8e","cebd613b9241536e4e4b31cf3516fa45f82781d636b391cc1c22751200d98623","dfae46a12a45baf330f741f11aad8d09d8bcc4116484487e89e6aa7537019a00","7d41776d21b15bf901eae37ed6fe7834068fe2dfe78aea1c591773c415391d3c","c54eb0cb58faad0258e3e1b670b82bcd1c53bd4ce5ce7acd88b3b90a62da1342","294ed1bebfd2cd8c8ed0b36dfc9e3b6c5e20804bf8f41337e3ad4b90b5bd4659","474dfa20a183608b160f18bbfa02404fb86389df54152c3cab2a289979af8109","783130fa4b9cde3dd8f52ad358d0ff814578d40f03e010f06d1bf08150e1fd0f","3e4fe6a6e340e3beb224fec2b4f3ef7e331e4f3820ddda21f72d07fad417743e","0027050e40502ce3adce827162f9def264a1c488f20d35c4025a9d3d55364811","4b09d85dba4278bb42852ab73c3027706aeafd6cc12801efa129c75647fa04a0","25995a0ea47b4352a9ee0f728630f57f9c1f0f1f1abd76f971f9978952bbcf3a","3ae2665c8ce6e614d85cd41783194c9e4778b2ab164a05efe083b9d651b9ee6e","a1caf6a7d09535de50b243890349af6b098d60ec68967162c99b9beabfce6190","3802b8a4896a16b43f5f3499aa17bbdefe6ba42070fdc6ca6d5c369e0e960a98","4b040e79fc5e5958c79ffcc10c530e7422c57a5a148a1b91594adb47d63c17bf","1b35b749a041e9702d30a476b9ca6a7d6414263ce180b95873d3dffecdc6341e","6710f5e33aeb6b7289d4f8791860e60076d84124765e3dc16696517f71e6d77e"];
const key="-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAWvhMe+pwmo8HY2WI/gmWra5RlwoE4jc99B1ekqOCUGw=\n-----END PUBLIC KEY-----";
const prefix='staging/81f9f3e4d97d/';
const digest=b=>crypto.createHash('sha256').update(b).digest('hex');
module.exports=async(req,res)=>{
  res.setHeader('Cache-Control','no-store');
  const part=new URL(req.url,'https://localhost').searchParams.get('part');
  const stamp=req.headers['x-time'],sig=req.headers['x-proof'];
  if(req.method!=='POST'||!stamp||!sig||!(Math.abs(Date.now()-Number(stamp))<300000)||!crypto.verify(null,Buffer.from(part+'|'+stamp),key,Buffer.from(sig,'base64')))return res.status(403).end();
  try{
    if(part==='logo'){
      if(!Buffer.isBuffer(req.body)||digest(req.body)!=='8de1ca6134ab9ec3667216faf94781122e404d3144e56d87748912f04e1a499e')return res.status(422).end();
      const result=await put('branding/sun-client-1581786049800175751.png',req.body,{access:'public',contentType:'image/png',addRandomSuffix:false});
      return res.json({logo:result.url});
    }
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
      if(digest(exe)!=='81f9f3e4d97d209eefbdf85322ee3f7e855baf08f31af849b5c8d9ee6288b990')return res.status(422).end();
      const result=await put('releases/81f9f3e4d97d/Sun Client.exe',exe,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,multipart:true});
      return res.json({url:result.url,download:result.downloadUrl});
    }
    if(!hashes.includes(part))return res.status(404).end();
    const b=req.body;
    if(!Buffer.isBuffer(b)||digest(b)!==part)return res.status(422).json({type:typeof b,size:b?.length});
    await put(prefix+part,b,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,allowOverwrite:true});
    return res.json({ok:true});
  }catch(e){console.error('release',e.name);return res.status(500).json({error:e.name,stage:['missing','mismatch'].includes(e.message)?e.message:undefined})}
};