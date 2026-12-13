const crypto=require('node:crypto');
const {put,list,del}=require('@vercel/blob');
const hashes=["63086fc1b0ba11d6cc0afc0a938c26456622d3a7b8d73f399112cd18f66496ae","edf26c9a62133bcc5c7fc6de3492ff570bc031ce47e1599c3e018ba9ddc0928d","31f124c5b44d7f0c66b783d7e3c7e30d878d92046674bd2e1e8861b43e46138d","9da36b687b6e44d888c2a20e3e8021926cb172ee27ee902bce90332e30981413","1c92493d3412a0d268a85537d1d21f616aa4ba8f63ed8428ce184ed2b044815a","2e795b760a2b7dcfcf989f4336264aede9a71f26594a4e40394f38f589364943","84065c5ae7d45f31e47523d47f3690488a5116053686578c76cd959163df6ea0","ba58b2e3b3cad105c16dd9057fbc631c1b8255c0c0f4a4a7758e7539720d4a83","a2f50674243f8696e30754d512e60bcf32e586f86e99ab8af4a79e8eee521db0","86ed63453e905ee715fded37067f853d5476d1a2a54d1e2af00b5342fd307e1a","0b91052b6c6545e5a9211564eb1e0ef3421e62020af8c19142a1502db9e44c15","049bac2b63a8eebdd2b74691a0ff89b0495ea1e211f0f3e2eec11049b18e8e3e","c606c405c828abaf1b094e7cdea0376c434946c4f6d4eb372039cfb12bbcd7eb","7eb13d1b4524257199f56447612559c05a2f3f98e0dc21021ad2da41d6048462","6cf1f5be73f343ef16635c3e326e40e1cd54397593b63c3cadaa83e76daf3069","685719f12338266b25b41130a9ffda6d4740a6239056abde023d984726000ce9","f3b871d15675b62966db3764fc25955a899a3edd9a284160dcbce11e2ffc5434","4ace44b05112db66293afb89c181e84cde66e6c355ac983ee8b4ee9ad0ebbaaa","a654a32ea97770bd68bb398b39fdf490363bab99518d8f8a9fca181362d65924","50b00d25da2786287bf97a9b5dc3142f18a49dfb3f95004052736bee458eecb8","901513d71493e0f7d3c65644e8d31923ba846bb26601e1d57b34c9db4649f0c2","18bdd363f555e14056bafe2ed37adb9c668f408d00137002f908023e2aed7a97","f558c730052fa13c70183106630629d2584bf8cc2215b60fd4d4893163917a35","85de7bedec6dd53b490c1f308fea2a0b22b6b81a7e8fe2fdb0d40d60d41daaf2","6f86923dcfe4f245667421e96f690ee93cb5477687812347a0477a117f506a28","37ebd828e429947083434bd87834d1d3b71b9b328e13acf7b31717f70c258faa","7f1ae495bbacd4dd137ff644600b1fd12563f60577f2384c36160064f0383eac","3045effbd96ba7150bf3166ec61c2b06001c1c2a992e7ed4e3ed9c7a1afc55e2","36de14acf5d8d04ec401b521a77a482556359ced9dfde21811b2673b129bbcf7","17872a26515e33081e3a77eb07b9700ee92c99e0ce813b9171c73a9829f31dc3","9a24e24d27b33c7742c748412e91b14fb268e1b6368789d45c9eec2a77a87b21","a6214865b95bfd698b4a896b5a4b5a00cc3553429a9ffed629901f5ff5cf306a","27507f450896513d378aeb6566b6065b953af939d6e9e61c0e6f0b431ea700d0","9c468c61663951afb57cb0d1ccb7bfa01b9656ffbe414d0fc2668fecc0c2967c","a6ea070d9b412788f2a96d26b3c6ce15260f24327ec6ad54c31ed53238ef08db","8e4daa55bdb16d26137076c49d667d015154c6ae72a81e4ec38b6a23e11a53b3","3e4fe6a6e340e3beb224fec2b4f3ef7e331e4f3820ddda21f72d07fad417743e","c79b4be4ec967ad6cae8eab162b36e3b27e880ed97a4fbd44cb913365fdd4ee0","f1603b4f1b6921a0db45308cbd0886a0f5202dbbb5edb31922b6e5d45536b6d3","8a00285fbb85f898ce8a2651391f42578da2ec02cfc39bec53857144dd0f616d","26dbca2015c47805eb7b2169c866f76914fb5300265151d8914b80e963683554","8a2ce5cf1c655281548c4a5da0b638b71a8256643f77278373f4b50a54080cae","e6a9b56391435ee9ab8161d5e2ffeb5ae344e444b76343a98f1a0e33c65d3eaf","b980c7eff1452575e656077c6c1fa40d99510eb7b1b7a18a7150b966779cb2a7","51f85661843737cd5e9aabb8e6ab1da664935f80954cfb3d8f89037060161303","c0cbe6df33caceeb187c5a067e27084e84c0082f31d7006c0dd4a7c46a16968d"];
const key="-----BEGIN PUBLIC KEY-----\nMCowBQYDK2VwAyEAoQQU/EmMB+yRDfj+w1BDNqpmkOlGmYwCQaQc/9NcAAY=\n-----END PUBLIC KEY-----";
const prefix='staging/20688b0cfc31/';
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
      if(digest(exe)!=='20688b0cfc3127da9aa6be14936b2fbc8ad5d9d4ea00cd170f58d149229601c6')return res.status(422).end();
      const result=await put('releases/20688b0cfc31/Sun Client.exe',exe,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,multipart:true});
      return res.json({url:result.url,download:result.downloadUrl});
    }
    if(!hashes.includes(part))return res.status(404).end();
    const b=req.body;
    if(!Buffer.isBuffer(b)||digest(b)!==part)return res.status(422).json({type:typeof b,size:b?.length});
    await put(prefix+part,b,{access:'public',contentType:'application/octet-stream',addRandomSuffix:false,allowOverwrite:true});
    return res.json({ok:true});
  }catch(e){console.error('release',e.name);return res.status(500).json({error:e.name,stage:['missing','mismatch'].includes(e.message)?e.message:undefined})}
};