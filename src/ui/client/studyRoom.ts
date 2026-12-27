import { capacity, editBoard, joinBoard, startBoard, validBoard, type Edit, type StudyBoard, type StudySlot } from '../../modules/studyRoom.js';

interface RoomOptions {
  slots?: StudySlot[];
  active(): boolean;
  leave(): void;
  free(s: StudySlot): boolean;
  add(s: StudySlot): string;
  rooms(s: StudySlot): void;
}
interface Link {
  pc: RTCPeerConnection;
  id: number;
  code: string;
  channel?: RTCDataChannel;
  timer: number;
}

const prefix = 'CD-ROOM1.';
function decode(text: string, type: 'offer'|'answer', code?: string) {
  const value = text.replace(/\s+/g,'');
  if (!value.startsWith(prefix) || value.length > 24000) throw Error();
  const v = JSON.parse(atob(value.slice(prefix.length)));
  if (typeof v?.id !== 'string' || !/^[a-f0-9-]{36}$/.test(v.id) || (code && code!==v.id) ||
      v.type !== type || typeof v.sdp !== 'string' || !/^m=application \d+ UDP\/DTLS\/SCTP webrtc-datachannel\r?$/m.test(v.sdp) ||
      (v.sdp.match(/^m=/gm)||[]).length!==1) throw Error();
  return { id:v.id as string, sdp:v.sdp as string, type };
}
async function gather(link: Link, description: RTCSessionDescriptionInit) {
  const pc = link.pc;
  await pc.setLocalDescription(description);
  if (pc.iceGatheringState!=='complete') await new Promise<void>(resolve=>{
    const done = () => { clearTimeout(timer); pc.onicegatheringstatechange=null; resolve(); };
    const timer = window.setTimeout(done,8000);
    pc.onicegatheringstatechange=()=>{ if (pc.iceGatheringState==='complete') done(); };
  });
  const local = pc.localDescription;
  if (!local || !/^a=candidate:/m.test(local.sdp)) throw Error();
  return prefix + btoa(JSON.stringify({id:link.code,type:local.type,sdp:local.sdp}));
}
function element<K extends keyof HTMLElementTagNameMap>(tag: K, text='', cls='') {
  const n=document.createElement(tag);
  if (cls) n.className=cls;
  n.textContent=text;
  return n;
}
function row(...nodes: HTMLElement[]) {
  const n=element('div','','desk-flex');
  n.append(...nodes);
  return n;
}
function button(text:string, run:()=>void, primary=false) {
  const b=element('button',text,'desk-btn'+(primary?' primary':''));
  b.type='button'; b.onclick=run; return b;
}
function field(name:string) {
  const t=element('textarea');
  t.setAttribute('aria-label',name); t.rows=2; t.maxLength=25000; t.placeholder=name;
  t.spellcheck=false; t.autocomplete='off';
  return t;
}
const note=(s:string)=>element('p',s,'desk-help');
const role=(id:number)=>id===0?'发起人':'同学 '+id;

export function createStudyRoom(options:RoomOptions) {
  const root=element('section','','desk-sensitive plus-results study-room');
  const status=note('');
  status.setAttribute('role','status');
  const host=!!options.slots;
  const members=element('div','','room-members');
  const heading=element('div','','plus-top');
  const end=button(host?'结束协作':'离开房间',options.leave);
  heading.append(element('h3',host?'我的自习室':'加入自习室'),end);
  const pairing=element('div','','plus-group');
  const controls=element('div','','room-choices');
  const list=element('div','','room-tasks');
  const task=element('input');
  task.type='text'; task.maxLength=80; task.placeholder='例如 带上讨论题';
  task.setAttribute('aria-label','共享清单内容');
  const form=element('form','','desk-flex');
  const add=element('button','添加到清单','desk-btn');
  form.append(task,add);
  const checklist=element('div','','plus-group');
  checklist.append(element('h3','共享清单'),form,list);
  const boardView=element('div','','plus-results');
  boardView.append(controls,checklist);
  boardView.hidden=!host;
  root.append(heading,members,note('仅共享投票和清单。每人用一组配对码，内含临时连接和网络信息，请私下交换。发起人离开后房间关闭。'),pairing,status,boardView);
  const invite=field('粘贴发起人的邀请');
  const response=field('粘贴同学的回执');
  const out=field(host?'本次邀请':'我的回执');
  out.readOnly=true;
  const ice=element('details');
  const uri=element('input'), user=element('input'), pass=element('input');
  uri.placeholder='turns:服务器域名:443';user.placeholder='用户名';pass.placeholder='临时密码';
  for(const input of [uri,user,pass]){input.autocomplete='off'; input.maxLength=256; input.setAttribute('aria-label','TURN '+input.placeholder);}
  pass.type='password';
  ice.append(element('summary','跨网络连接（可选）'),note('默认只尝试直连。同一网络也可能限制互访。跨网络可填写自己信任的 TURN 中继地址与临时凭据，仅本次房间使用。'),row(uri,user,pass));
  const copy=button(host?'复制邀请':'复制回执',async()=>{
    try { await navigator.clipboard.writeText(out.value); status.textContent='已复制，请私下发给对方。'; }
    catch { out.select();status.textContent='已选中，请手动复制。'; }
  });
  let board=host?startBoard(options.slots!):undefined;
  let mine=host?0:-1, next=1, closed=false, pending:Link|undefined;
  const peers=new Map<number,Link>();
  const live=()=>!closed && options.active();
  const tracked=(l:Link)=>live() && (pending===l || peers.get(l.id)===l);
  function drop(link:Link) {
    clearTimeout(link.timer);
    if (pending===link) pending=undefined;
    peers.delete(link.id);
    link.pc.onconnectionstatechange=null;
    if (link.channel) {
      link.channel.onopen=link.channel.onmessage=link.channel.onclose=link.channel.onerror=null;
      link.channel.close();
    }
    link.pc.close();
  }
  function lost(link:Link) {
    if (!tracked(link)) return;
    drop(link);
    if (host && board) {
      board.members=board.members.filter(m=>m.id!==link.id);
      status.textContent='连接结束或超时，可重新邀请。';
      broadcast();
    } else {
      board=undefined; mine=-1;
      status.textContent='房间已关闭或连接失败，请索取新的邀请。';
      task.value='';boardView.hidden=true;members.replaceChildren();controls.replaceChildren();list.replaceChildren();
    }
    pairingUI();
  }
  function send(l:Link,data:unknown) {
    if (l.channel?.readyState!=='open' || l.channel.bufferedAmount>262144) {lost(l);return;}
    try {l.channel.send(JSON.stringify(data));} catch {lost(l);}
  }
  function broadcast() {
    for (const l of peers.values()) send(l,{id:l.id,board});
    paint();
  }
  function edit(action:Edit) {
    if(!live() || !board)return;
    status.textContent='';
    if (host) {
      if(editBoard(board,0,action))broadcast();
      else status.textContent='未能更新，请核对当前投票和清单。';
    } else {
      const l=peers.get(0);
      if (l) send(l,action);
    }
  }
  function bind(link:Link,channel:RTCDataChannel) {
    if (!tracked(link) || link.channel || channel.label!=='study-v1') {channel.close();return;}
    link.channel=channel;
    channel.onopen=()=>{
      if(!tracked(link)) return;
      if(host && (!board || !joinBoard(board,link.id))) {lost(link);return;}
      clearTimeout(link.timer);
      pending=undefined;peers.set(link.id,link);
      status.textContent=host?role(link.id)+' 已加入':'已连接，等待发起人同步…';
      pairingUI();
      if(host) broadcast();
    };
    channel.onclose=channel.onerror=()=>lost(link);
    let since=Date.now(), count=0;
    channel.onmessage=event=>{
      if(!tracked(link))return;
      if(Date.now()-since>1000){since=Date.now(); count=0;}
      if(++count>(host?30:300) || typeof event.data!=='string' || event.data.length>(host?1024:16000))return lost(link);
      try {
        const msg=JSON.parse(event.data);
        if(host && board) {
          if (editBoard(board,link.id,msg)) broadcast();
          else send(link,{id:link.id,board,rejected:true});
        } else {
          if(!validBoard(msg?.board) || !msg.id || !msg.board.members.some((m:{id:number})=>m.id===msg.id) ||
             (board && (mine!==msg.id || JSON.stringify(board.slots)!==JSON.stringify(msg.board.slots)))) return lost(link);
          if (!board) status.textContent='已加入。勾选你愿意参加的时间。';
          if (msg.rejected) status.textContent='本次修改未生效，请检查是否已定下时间或清单已满。';
          board=msg.board;mine=msg.id;paint();
        }
      } catch { lost(link); }
    };
  }
  async function connect() {
    if(!live() || pending || (!host && peers.size))return;
    let link:Link|undefined;
    try {
      const offer=host?null:decode(invite.value,'offer');
      const servers:RTCIceServer[]=[];
      if (uri.value.trim()) {
        if (!/^turns:[a-z0-9.-]+\.[a-z]{2,63}:\d{1,5}$/i.test(uri.value.trim()) || !user.value || !pass.value) {
          status.textContent='请填写完整的 turns:域名:端口 和临时凭据。';return;
        }
        servers.push({urls:uri.value.trim()+'?transport=tcp',username:user.value,credential:pass.value});
      }
      const pc=new RTCPeerConnection({iceServers:servers});
      const l:Link={pc,id:host?next++:0,code:offer?.id??crypto.randomUUID(),timer:0};
      pending=link=l;
      l.timer=window.setTimeout(()=>lost(l),180000);
      pc.onconnectionstatechange=()=>{
        if(pc.connectionState==='failed'||pc.connectionState==='closed')lost(l);
        else if(pc.connectionState==='disconnected')window.setTimeout(()=>{
          if(pc.connectionState==='disconnected')lost(l);
        },8000);
      };
      status.textContent='正在准备配对码…';
      pairing.replaceChildren(button('取消配对',()=>lost(l)));
      if (offer) {
        pc.ondatachannel=e=>bind(l,e.channel);
        await pc.setRemoteDescription({type:'offer',sdp:offer.sdp});
      } else bind(l,pc.createDataChannel('study-v1'));
      const data=await gather(l,offer?await pc.createAnswer():await pc.createOffer());
      if(!tracked(l)||pending!==l)return;
      out.value=data;
      status.textContent='本次配对 3 分钟内有效。';
      pairing.replaceChildren(note(host?'① 将邀请发给一位同学，收到回执后粘贴到下方。':'② 请把回执发回给发起人，等对方确认。'),out,copy);
      if (host) {
        const accept=button('确认连接',async()=>{
          if(pending!==l || !tracked(l))return;
          try {
            const reply=decode(response.value,'answer',l.code);
            accept.disabled=true;
            await pc.setRemoteDescription({type:'answer',sdp:reply.sdp});
            if(pending===l && tracked(l))status.textContent='正在连接同学…';
          } catch {
            accept.disabled=false;
            status.textContent='回执与本次邀请不匹配，请核对。';
          }
        },true);
        pairing.append(response,accept);
      }
      pairing.append(button('取消配对',()=>lost(l)));
    } catch {
      if(link && tracked(link)) { drop(link);pairingUI(); }
      if(live())status.textContent='无法建立配对，请检查邀请、网络和 WebRTC 支持。';
    }
  }
  function pairingUI() {
    out.value=invite.value=response.value='';
    pairing.hidden=(!host && !!peers.size) || !!(host && board && (board.members.length>=capacity || board.fixed!==null));
    if (pairing.hidden) {pairing.replaceChildren();return;}
    pairing.replaceChildren(ice);
    if(host)pairing.append(button('邀请一位同学',connect,true));
    else pairing.append(invite,button('生成回执',connect,true));
  }
  form.onsubmit=e=>{
    e.preventDefault();
    if (!board || board.tasks.length>=30) {status.textContent='清单最多 30 项。';return;}
    if(task.value.trim()) {edit({op:'add',text:task.value.trim()});task.value='';}
  };
  function paint() {
    const b=board;
    if(!b || !live())return;
    const me=b.members.find(m=>m.id===mine);
    if(!me)return;
    boardView.hidden=false;
    const person=(id:number)=>role(id)+(id===mine?'（我）':'');
    members.replaceChildren(element('strong',b.members.length+' 人在线'),...b.members.map(m=>element('span',person(m.id))));
    const fixed=b.fixed;
    const prev=document.activeElement instanceof HTMLElement ? document.activeElement.dataset.roomKey : '';
    controls.replaceChildren(element('h3',fixed===null?'投票选时间':'已确定时间'));
    b.slots.forEach((s,i)=>{
      if(fixed!==null && i!==fixed)return;
      const yes=b.members.filter(m=>m.votes.includes(i));
      const ok=options.free(s), agreed=yes.length===b.members.length && yes.length>1;
      const slot=row(element('strong',s.date+' · '+s.from+'–'+s.to),element('span',yes.length+'/'+b.members.length+' 可参加'));
      slot.className+=' room-choice';
      if (agreed)slot.classList.add('agreed');
      if(fixed===null) {
        const vote=element('input');
        vote.type='checkbox';vote.checked=me.votes.includes(i);vote.disabled=!vote.checked&&!ok;
        vote.dataset.roomKey='vote'+i;
        vote.onchange=()=>edit({op:'votes',votes:Array.from(controls.querySelectorAll<HTMLInputElement>('input')).flatMap((el,j)=>el.checked?[j]:[])});
        const label=element('label',ok?'有空':'本机有冲突');
        label.prepend(vote);
        slot.append(label);
        if(host && agreed && ok)slot.append(button('确定时间',()=>{
          if(!options.free(s)){paint();return;}
          if(pending)drop(pending);
          edit({op:'fix',slot:i});pairingUI();
        },true));
      } else {
        slot.append(button('加入我的日程',()=>{status.textContent=options.add(s);},true),button('查询空教室',()=>options.rooms(s)));
        if (host)slot.append(button('重新投票',()=>{edit({op:'fix',slot:null});pairingUI();status.textContent='已恢复投票，之前添加到个人日程的记录请各自核对。';}));
      }
      controls.append(slot);
    });
    list.replaceChildren();
    if(!b.tasks.length)list.append(note('添加一项准备工作，所有成员都能标记完成。'));
    for(const t of b.tasks){
      const check=element('input');
      check.type='checkbox';check.checked=t.done;
      check.dataset.roomKey='task'+t.id;
      check.onchange=()=>edit({op:'mark',id:t.id,done:check.checked});
      const label=element('label');
      label.append(check,element(t.done?'s':'span',t.text));
      const item=row(label,element('small',person(t.by)));
      if(host || mine===t.by)item.append(button('移除',()=>edit({op:'remove',id:t.id})));
      list.append(item);
    }
    if(prev)Array.from(root.querySelectorAll<HTMLInputElement>('[data-room-key]')).find(n=>n.dataset.roomKey===prev)?.focus({preventScroll:true});
  }
  pairingUI();paint();
  return {root,close(){
    closed=true;
    if (pending)drop(pending);
    for(const l of peers.values())drop(l);
    invite.value=response.value=task.value=uri.value=user.value=pass.value=out.value='';
    board=undefined;root.replaceChildren();
  }};
}
