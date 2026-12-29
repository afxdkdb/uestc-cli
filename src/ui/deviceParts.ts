// v1 standalone archives stay self-contained. Large WebDAV backups use a v1
// sealed manifest with no payload, so older readers reject it before writing.
export const deviceParts = String.raw`
  const partLimit=768*1024;
  const partId=/^[a-f0-9]{64}$/;
  const deviceBlocks=new Map();
  async function blockHash(raw){
    const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',raw));
    return Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  }
  const encodePart=data=>new TextEncoder().encode(JSON.stringify(data));
  function cacheDeviceBlock(id,part){
    deviceBlocks.delete(id);
    deviceBlocks.set(id,part);
    while(deviceBlocks.size>80)deviceBlocks.delete(deviceBlocks.keys().next().value);
  }
  // Flush on structural boundaries before a long course or section. Changing
  // yesterday's notes or a roster stamp must not move the rest of the library.
  function splitDeviceObject(data){
    const chunks=[],encoder=new TextEncoder();
    let buffer='',size=0;
    const flush=()=>{
      if(!buffer)return;
      const bytes=encoder.encode(buffer);
      for(let at=0;at<bytes.length;at+=partLimit)chunks.push(bytes.subarray(at,at+partLimit));
      size+=bytes.length;
      if(size>maxDeviceArchive||chunks.length>384)throw Error('size');
      buffer='';
    };
    function emit(value,depth){
      if(depth<5 && value && typeof value==='object' && !Array.isArray(value)){
        buffer+='{';
        let separator='';
        for(const [key,v] of Object.entries(value)){
          if(v===undefined)continue;
          buffer+=separator+JSON.stringify(key)+':';
          emit(v,depth+1);
          separator=',';
        }
        buffer+='}';
      }else{
        const text=JSON.stringify(value);
        if(text.length>=65536 || buffer.length>200000)flush();
        buffer+=text;
        if(text.length>=65536)flush();
      }
    }
    emit(data,0);flush();
    return chunks;
  }
  function checkParts(manifest,account){
    const {seed,parts}=manifest;
    if(manifest.format!=='campus-parts-2'||manifest.account!==account ||
      typeof seed!=='string'||!deviceIdPattern.test(seed)||!Array.isArray(parts)||!parts.length||parts.length>384)throw Error('conflict');
    let total=0;
    for(const p of parts){
      if(typeof p?.id!=='string'||!partId.test(p.id)||typeof p.key!=='string'||!partId.test(p.key)||
        !Number.isSafeInteger(p.bytes)||p.bytes<1||p.bytes>partLimit)throw Error('conflict');
      total+=p.bytes;
      if(total>maxDeviceArchive)throw Error('size');
    }
    return total;
  }
  const blockAAD=(account,key,iv)=>({name:'AES-GCM',iv,
    additionalData:new TextEncoder().encode('campus-parts-2/'+account+'/'+key)});
  function deviceTransfer(config,account,request,check,progress=()=>{}){
    const {phrase: backupPhrase}=config;
    let previous,origin;
    const resumeKey=account+'-parts';
    const resumeStore=async value=>{
      if(typeof indexedDB==='undefined')return;
      try {await deviceConfigStore(resumeKey,{value});}catch{/* Transfer also works without local storage. */}
    };
    // An old memory cache or a persisted acknowledgement cannot prove that
    // a part still exists. Validate on the same drive with a strong ETag or
    // fetch its ciphertext again before reusing an interrupted upload.
    async function readPart(ref){
      origin??=await blockHash(encodePart([account,config.folder,config.user]));
      check();
      const cached=deviceBlocks.get(ref.id);
      const etag=cached?.origin===origin && cached?.etag;
      const reply=await request('download',{part:ref.id,...(etag?{ifNoneMatch:etag}:{})});
      check();
      if(reply.missing)return null;
      const block=reply.unchanged&&etag?cached.block:reply.archive;
      if(!block || await blockHash(encodePart(block))!==ref.id)throw Error('conflict');
      check();
      if(reply.etag)cacheDeviceBlock(ref.id,{origin,etag:reply.etag,block});
      return block;
    }
    async function download(info){
      const remote=await request('download',info);
      check();
      if(!remote.archive)return remote;
      let data;
      try{
        data=await openDeviceObject(backupPhrase,remote.archive);
        if(data.format!=='campus-parts-2'){
          remote.opened=checkedDevicePlans(account,data,true);
          return remote;
        }
        const joined=new Uint8Array(checkParts(data,account));
        const key=await archiveKey(backupPhrase,un64(data.seed));
        let offset=0;
        for(const p of data.parts){
          check();
          progress('接收分片',offset,joined.length);
          const block=await readPart(p);
          if(!block || block.salt!==data.seed || block.version!==1 ||
              block.body?.length!==4*Math.ceil((p.bytes+16)/3) || block.iv?.length!==16)throw Error('conflict');
          const bytes=new Uint8Array(await crypto.subtle.decrypt(blockAAD(account,p.key,un64(block.iv)),key,un64(block.body)));
          if(bytes.length!==p.bytes || await blockHash(bytes)!==p.key)throw Error('conflict');
          check();
          joined.set(bytes,offset);
          offset+=bytes.length;
        }
        const value=parseDeviceObject(joined);
        const opened=checkedDevicePlans(account,value,true);
        // Historical versions must restore without access to the original drive.
        const archive=await sealDeviceObject(backupPhrase,value);
        check();
        previous=data;
        return {...remote,archive,opened};
      }catch(e){
        check();
        if(e.message==='network'||e.message==='size')throw e;
        throw Error('conflict');
      }
    }
    async function upload({archive,etag}){
      check();
      if(!previous&&!config.parts&&archive.body.length<=3700000)return request('upload',{archive,etag});
      const data=await openDeviceObject(backupPhrase,archive);
      checkedDevicePlans(account,data,true);
      const chunks=splitDeviceObject(data);
      const total=chunks.reduce((sum,p)=>sum+p.byteLength,0);
      const destination=await blockHash(encodePart([account,config.folder,config.user,etag]));
      let resume;
      try {
        if(typeof indexedDB!=='undefined'){
          const row=await deviceConfigStore(resumeKey);
          if(row){
            const candidate=await openDeviceObject(backupPhrase,row);
            checkParts(candidate,account);
            if(candidate.destination===destination && (!previous||candidate.seed===previous.seed))resume=candidate;
          }
        }
      }catch{/* Invalid or interrupted checkpoints never change the active manifest. */}
      check();
      const seed=previous?.seed||resume?.seed||binary64(crypto.getRandomValues(new Uint8Array(16)));
      const key=await archiveKey(backupPhrase,un64(seed));
      const refs=new Map((previous?.parts||[]).map(p=>[p.key,p]));
      const checkpoints=new Map((resume?.parts||[]).map(p=>[p.key,p]));
      const parts=[];
      let offset=0;
      for(const raw of chunks){
        const hash=await blockHash(raw);
        let ref=refs.get(hash);
        check();
        const saved=checkpoints.get(hash);
        if(!ref && saved){
          progress('核对续传分片',offset,total);
          const block=await readPart(saved);
          if(block){
            if(block.salt!==seed || saved.bytes!==raw.length)throw Error('conflict');
            refs.set(hash,saved);
            ref=saved;
          }
        }
        progress(ref?'复用已传分片':'上传加密分片',offset,total);
        if(!ref){
          const iv=crypto.getRandomValues(new Uint8Array(12));
          const bytes=await crypto.subtle.encrypt(blockAAD(account,hash,iv),key,raw);
          const block={version:1,salt:seed,iv:binary64(iv),body:binary64(new Uint8Array(bytes))};
          const id=await blockHash(encodePart(block));
          check();
          await request('upload',{part:id,archive:block,etag:null});
          check();
          ref={key:hash,bytes:raw.length,id};
          refs.set(hash,ref);
          if(typeof indexedDB!=='undefined'){
            const checkpoint=await sealDeviceObject(backupPhrase,{format:'campus-parts-2',account,seed,parts:[...parts,ref],destination});
            check();
            await resumeStore(checkpoint);
          }
        }
        parts.push(ref);
        offset+=raw.length;
      }
      const manifest={format:'campus-parts-2',account,seed,parts};
      checkParts(manifest,account);
      const sealed=await sealDeviceObject(backupPhrase,manifest);
      check();
      progress('提交加密索引',total,total);
      const result=await request('upload',{archive:sealed,etag});
      await resumeStore(null);
      return result;
    }
    return (action,body={})=>action==='download'?download(body):upload(body);
  }
`;
