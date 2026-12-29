// Non-secret device setup handoff. Permission changes always require review.
export const devicePairing = String.raw`
  function parseDevicePair(value){
    if(typeof value!=='string' || value.length>2000)throw Error('invalid');
    const match=/^CAMPUS-SYNC2 (\d{10}) (\d{1,3}) (https:\/\/[^\s\\?#]+\/)$/.exec(value.trim());
    const now=Math.floor(Date.now()/1000);
    if(!match || +match[1]<=now || +match[1]>now+200 || +match[2]>127)throw Error('invalid');
    const url=new URL(match[3]);
    if(url.port || url.username || url.password || !/^[a-z0-9.-]+\.[a-z]{2,63}$/i.test(url.hostname) ||
       /\.(local|localhost|internal)$/i.test(url.hostname))throw Error('invalid');
    return {folder:url.href,flags:+match[2]};
  }
  function setupPairing(account,folder,fields,active,apply){
    const boxView=box('plus-group');
    const code=inp('text','',{placeholder:'粘贴设备设置码',maxLength:2000,autocomplete:'off','aria-label':'设备设置码'});
    const photo=inp('file','',{type:'file',accept:'image/png,image/jpeg,image/webp',hidden:true});
    const output=box('desk-flex'),info=help('');
    info.setAttribute('role','status');
    let version=0,timer;
    function clear(){
      version++;clearTimeout(timer);code.value=photo.value=info.textContent='';output.replaceChildren();
    }
    const use=text=>{
      if(!active())return;
      let data;
      try {data=parseDevicePair(text);}
      catch{info.textContent='设置码过期或格式不符，请重新生成。';return;}
      const keys=Object.keys(fields);
      const names=keys.filter((k,i)=>data.flags&(1<<i));
      if(!confirm('使用此目录和同步范围？请逐字核对网盘域名。\n'+data.folder+'\n'+(names.join('、')||'仅常规备份')+'\n本机登录、连接密码和自动同步授权不会复制。'))return;
      if(!active())return;
      clear();
      folder.value=data.folder;
      keys.forEach((name,i)=>{fields[name].checked=!!(data.flags&(1<<i));});
      apply();
      info.textContent='已填入目录和范围，请手动填写登录信息并对比。';
    };
    const generate=btn('生成设置码',async()=>{
      clear();
      if(!active())return;
      const turn=version;
      const flags=Object.values(fields).reduce((n,f,i)=>n+(f.checked?1<<i:0),0);
      try {
        const data=await apiPost('/api/devices',{action:'handoff',owner:account,folder:folder.value.trim(),flags});
        if(!active()||turn!==version)return;
        if(data.modules){
          const canvas=el('canvas',{'aria-label':'同步目录与范围二维码'});
          const n=data.modules.length;
          canvas.width=canvas.height=(n+8)*6;
          canvas.style.cssText='width:min(228px,100%);height:auto;border-radius:12px;image-rendering:pixelated';
          const pen=canvas.getContext('2d');
          pen.fillStyle='white';pen.fillRect(0,0,canvas.width,canvas.height);pen.fillStyle='black';
          data.modules.forEach((row,y)=>row.forEach((bit,x)=>{if(bit)pen.fillRect((x+4)*6,(y+4)*6,6,6);}));
          output.append(canvas);
        }
        const copy=btn('复制设置码',async()=>{
          if(!active()||turn!==version)return;
          try{await navigator.clipboard.writeText(data.text);if(active()&&turn===version)info.textContent='已复制。仅在自己的设备间传递。';}
          catch{if(active()&&turn===version){code.value=data.text;code.select();}}
        });
        output.append(copy,btn('收起设置码',clear));
        info.textContent=(data.modules?'使用另一台设备读取二维码或粘贴设置码。':'目录较长，请复制设置码。')+' 3 分钟内有效。';
        timer=setTimeout(clear,180000);
      }catch{if(active()&&turn===version)info.textContent='请先填写有效的专用 HTTPS 网盘目录。';}
    });
    photo.onchange=async()=>{
      const image=photo.files?.[0],turn=version;photo.value='';
      if(!image||!active())return;
      let bitmap;
      try{
        if(image.size>5*1024*1024||!['image/png','image/jpeg','image/webp'].includes(image.type))throw Error();
        bitmap=await createImageBitmap(image,{resizeWidth:1024});
        const rows=await new window['BarcodeDetector']({formats:['qr_code']}).detect(bitmap);
        if(!active()||turn!==version)return;
        if(rows.length!==1)throw Error();
        use(rows[0].rawValue);
      }catch{if(active()&&turn===version)info.textContent='未识别到唯一二维码，可改用系统扫码后粘贴文字。';}
      finally{bitmap?.close();}
    };
    const actions=flex(generate,btn('读取设置码',()=>use(code.value)));
    if(typeof window['BarcodeDetector']==='function'&&typeof createImageBitmap==='function')actions.append(btn('扫码图片',()=>photo.click()),photo);
    boxView.append(el('details',{},[node('summary','新设备扫码配对'),help('仅分享网盘目录与勾选范围。目录可能含个人信息，请勿使用含令牌的路径。设置码只在本机生成，不含账号和口令。'),code,actions,info,output]));
    return {view:boxView,clear};
  }
`;
