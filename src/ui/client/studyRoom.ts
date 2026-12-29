import { evaluateIntent, RoomSnapshotGate, saveOfflineIntent, type OfflineIntent } from '../../modules/roomDrafts.js';
import { dormTotals, removeAttendee, startDorm, type TaskKind, capacity, editBoard, joinBoard, startBoard, validBoard, type Edit, type StudyBoard, type StudySlot } from '../../modules/studyRoom.js';

interface RoomOptions {
  slots?: StudySlot[];
  dorm?: boolean;
  resume?: {board:StudyBoard; id:number; edits?:OfflineIntent[]};
  save?(board:StudyBoard,id:number,edits:OfflineIntent[]):boolean;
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
  snapshots: RoomSnapshotGate;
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
  const restored=options.resume;
  if(restored && (!validBoard(restored.board) || !restored.board.members.some(m=>m.id===restored.id)))throw Error();
  const host=restored?restored.id===0:!!options.slots || !!options.dorm;
  const title=element('h3',host?'我的自习室':'加入协作');
  const members=element('div','','room-members');
  const heading=element('div','','plus-top');
  const end=button(host?'结束协作':'离开房间',options.leave);
  heading.append(title,end);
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
  checklist.append(element('h3','共享清单'),note('添加后可在「分配任务」中指定值日、采购、负责人和截止日期。'),form,list);
  const boardView=element('div','','plus-results');
  const dorm=element('section','','plus-group');
  const profile=element('input');
  profile.maxLength=20;profile.placeholder='我的昵称（选填）';profile.setAttribute('aria-label','我的昵称');
  const rename=button('更改昵称',()=>edit({op:'rename',name:profile.value.trim()}));
  const content=element('fieldset','','room-content');
  content.append(row(profile,rename),controls,checklist,dorm);
  const localQueue=element('div','','plus-group');
  let edits:OfflineIntent[]=!host&&Array.isArray(restored?.edits)?restored.edits.slice(0,20).filter(
    i=>i?.action&&['mark','votes','add'].includes(i.action.op)&&i.room===restored?.board.roomId&&i.by===restored?.id
  ):[];
  boardView.append(localQueue,content);
  boardView.hidden=!host;
  const historyStatus=note('');
  root.append(heading,members,note('仅房间成员共享此处内容。最近 8 个房间保存在本机。配对码含临时网络信息，请私下交换。请勿填写真实账号、密码或支付信息。'),pairing,status,historyStatus,boardView);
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
  let board=restored?structuredClone(restored.board):options.dorm?startDorm():host?startBoard(options.slots!):undefined;
  if(host && board && !board.roomId)board.roomId=crypto.randomUUID();
  let mine=restored?.id??(host?0:-1), next=1+Math.max(0,...(board?.members.map(m=>m.id)??[])), closed=false, pending:Link|undefined;
  let lastBoard='',lastMembers='';
  if(restored)status.textContent=host?'房间已恢复，请重新邀请原成员。':'可离线编辑清单和投票。请向发起人索取原成员的新邀请。';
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
      status.textContent='已断开，保留原成员的进度。可重新邀请同一位同学。';
      broadcast();
    } else {
      status.textContent='连接已断开，保留最后一次同步结果。请索取新邀请。';
      paint();
    }
    pairingUI();
  }
  function send(l:Link,data:unknown) {
    if (l.channel?.readyState!=='open' || l.channel.bufferedAmount>262144) {lost(l);return;}
    try {l.channel.send(JSON.stringify(data));} catch {lost(l);}
  }
  function broadcast() {
    for (const l of peers.values())if(l.pc.connectionState!=='disconnected')send(l,{id:l.id,board});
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
      if (l?.snapshots.ready && l.pc.connectionState==='connected' && l.channel?.readyState==='open')send(l,action);
      else {
        const intent=saveOfflineIntent(board,mine,action);
        if(!intent){status.textContent='离线时仅可新增任务、勾选状态和投票。';paint();return;}
        const other=edits.filter(row=>!(action.op==='votes'&&row.action.op==='votes' ||
          action.op==='mark'&&row.action.op==='mark'&&row.action.id===action.id));
        if(other.length>=20){status.textContent='离线队列已满，请先核对现有修改。';paint();return;}
        edits=evaluateIntent(board,mine,intent)==='done'?other:[...other,intent];
        status.textContent='离线修改尚未发送，请重连后核对。';
        paint();
      }
    }
  }
  function bind(link:Link,channel:RTCDataChannel) {
    if (!tracked(link) || link.channel || channel.label!=='study-v1') {channel.close();return;}
    link.channel=channel;
    channel.onopen=()=>{
      if(!tracked(link)) return;
      if(host && (!board || peers.has(link.id) || (!board.members.some(m=>m.id===link.id) && !joinBoard(board,link.id)))) {lost(link);return;}
      clearTimeout(link.timer);
      pending=undefined;peers.set(link.id,link);
      status.textContent=host?role(link.id)+' 已加入':'已连接，等待发起人同步…';
      pairingUI();
      if(host) broadcast();else if(!board){boardView.hidden=true;members.replaceChildren();}
    };
    channel.onclose=channel.onerror=()=>lost(link);
    let since=Date.now(), count=0;
    channel.onmessage=event=>{
      if(!tracked(link) || peers.get(link.id)!==link)return;
      if(Date.now()-since>1000){since=Date.now(); count=0;}
      if(++count>(host?30:300) || typeof event.data!=='string' || event.data.length>(host?1024:32000))return lost(link);
      try {
        const msg=JSON.parse(event.data);
        if(host && board) {
          if(msg?.op==='refresh' && typeof msg.nonce==='string' && /^[a-f0-9-]{36}$/.test(msg.nonce))
            send(link,{id:link.id,board,refreshed:msg.nonce});
          else if (editBoard(board,link.id,msg)) broadcast();
          else send(link,{id:link.id,board,rejected:true});
        } else {
          if(!validBoard(msg?.board) || !msg.id || !msg.board.members.some((m:{id:number})=>m.id===msg.id) ||
             (board && (mine!==msg.id || board.roomId!==msg.board.roomId || JSON.stringify(board.slots)!==JSON.stringify(msg.board.slots)))) return lost(link);
          const refreshing=!!link.snapshots.refresh();
          if(!link.snapshots.accept(msg.refreshed))return;
          clearTimeout(link.timer);
          if(refreshing)status.textContent='连接已恢复，已收到最新房间进度。';
          if (!board) status.textContent='已加入。勾选你愿意参加的时间。';
          else if(edits.length)status.textContent='已接收最新记录，请逐条确认离线修改。';
          edits=edits.filter(row=>evaluateIntent(msg.board,msg.id,row)!=='done');
          if (msg.rejected) status.textContent='本次修改未生效，请检查是否已定下时间或清单已满。';
          board=msg.board;mine=msg.id;paint();
        }
      } catch { lost(link); }
    };
  }
  async function connect(resumeId?:number) {
    if(!live() || pending || (!host && peers.size))return;
    if(typeof RTCPeerConnection!=='function'){status.textContent='此环境不支持实时连接。';return;}
    let link:Link|undefined;
    try {
      if(host && resumeId!==undefined && (!board?.members.some(m=>m.id===resumeId) || peers.has(resumeId)))return;
      const offer=host?null:decode(invite.value,'offer');
      const servers:RTCIceServer[]=[];
      if (uri.value.trim()) {
        if (!/^turns:[a-z0-9.-]+\.[a-z]{2,63}:\d{1,5}$/i.test(uri.value.trim()) || !user.value || !pass.value) {
          status.textContent='请填写完整的 turns:域名:端口 和临时凭据。';return;
        }
        servers.push({urls:uri.value.trim()+'?transport=tcp',username:user.value,credential:pass.value});
      }
      const pc=new RTCPeerConnection({iceServers:servers});
      const l:Link={pc,snapshots:new RoomSnapshotGate(),id:host?(resumeId??next++):0,code:offer?.id??crypto.randomUUID(),timer:0};
      pending=link=l;
      l.timer=window.setTimeout(()=>lost(l),180000);
      pc.onconnectionstatechange=()=>{
        if(pc.connectionState==='failed'||pc.connectionState==='closed')lost(l);
        else if(pc.connectionState==='disconnected' && peers.get(l.id)===l){
          if(!host)l.snapshots.disconnect();
          status.textContent='网络中断，正在等待重新连接…';
          clearTimeout(l.timer);
          l.timer=window.setTimeout(()=>{if(pc.connectionState!=='connected')lost(l);},25000);
          paint();
        }else if(pc.connectionState==='connected' && peers.get(l.id)===l){
          clearTimeout(l.timer);
          if(host){
            status.textContent='连接已恢复，已重新发送房间进度。';
            broadcast();
          }else{
            const refresh=l.snapshots.refresh();
            if(refresh){
              status.textContent='已重新连接，正在核对最新房间进度…';
              // Older hosts may lack refresh support. Require a fresh invitation then.
              l.timer=window.setTimeout(()=>{if(!l.snapshots.ready)lost(l);},10000);
              send(l,refresh);
            }
            paint();
          }
        }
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
    pairing.hidden=!host && !!peers.size;
    if (pairing.hidden) {pairing.replaceChildren();return;}
    pairing.replaceChildren(ice);
    if(host && board){
      const choices=row();
      if(board.dorm && board.members.length<capacity){
        const nickname=element('input');
        nickname.placeholder='室友昵称';nickname.maxLength=20;
        nickname.setAttribute('aria-label','室友昵称');
        choices.append(nickname,button('添加室友',()=>{
          if(!board?.dorm || pending || !live())return;
          const name=nickname.value.trim(), id=next;
          if(!name || !joinBoard(board,id)){status.textContent='请输入室友昵称，最多 8 位成员。';return;}
          if(!editBoard(board,id,{op:'rename',name})){
            removeAttendee(board,id);
            status.textContent='昵称重复或无效，请换一个。';return;
          }
          next++;
          status.textContent='已添加离线成员，可直接分摊或点重连邀请本人。';
          pairingUI();broadcast();
        }));
      }
      if(board.members.length<capacity && board.fixed===null)choices.append(button('邀请一位同学',()=>connect(),true));
      for(const m of board.members){
        if(!m.id || peers.has(m.id))continue;
        const name=m.name||role(m.id);
        choices.append(button('重连 '+name,()=>{
          if(confirm('此邀请将恢复 '+name+' 的身份和权限。仅可交给原成员，请先核对身份。'))void connect(m.id);
        }),button('移除 '+name,()=>{
          if(!board || peers.has(m.id) || !confirm('移除离线成员 '+name+'？'))return;
          if(!removeAttendee(board,m.id)){status.textContent='已有任务或账本记录引用该成员，不能移除。';return;}
          pairingUI();broadcast();
        }));
      }
      pairing.append(choices);
    }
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
    const person=(id:number)=>{
      const name=b.members.find(m=>m.id===id)?.name;
      return (name?name+' · ':'')+role(id)+(id===mine?'（我）':'');
    };
    const online=(id:number)=>host?id===0 || peers.get(id)?.pc.connectionState==='connected':
      peers.get(0)?.pc.connectionState==='connected' && !!peers.get(0)?.snapshots.ready;
    const offline=!online(mine);
    const canQueue=offline && !!b.roomId && !host;
    content.disabled=offline&&!canQueue;
    profile.disabled=rename.disabled=offline;
    dorm.hidden=offline||!b.dorm;
    localQueue.hidden=!edits.length&&!canQueue;
    localQueue.replaceChildren(element('strong',offline?'离线编辑':'待确认修改 · '+edits.length),
      note(offline?'投票与任务修改仅存本机，重连核对后可发送。账本须在线操作。':'已同步的相同改动会自动移除。出现冲突时请核对最新状态后重新编辑。'));
    for(const pendingEdit of edits){
      const e=pendingEdit.action;
      const summary=e.op==='add'?'新增 · '+e.text:e.op==='votes'?'投票 · '+(e.votes.map(n=>n+1).join('、')||'清空'):
        (e.done?'完成 · ':'重开 · ')+(b.tasks.find(t=>t.id===e.id)?.text||'已移除的任务');
      const issue=evaluateIntent(b,mine,pendingEdit)!=='ready';
      const item=row(element('span',summary+(issue?' · 需核对':'')));
      if(!offline&&!issue){
        const resend=button('确认发送',()=>{
          if(!live()||b!==board||!online(mine)||!edits.includes(pendingEdit)||evaluateIntent(b,mine,pendingEdit)!=='ready')return;
          resend.disabled=true;
          edit(e);
        },true);
        item.append(resend);
      }
      item.append(button('放弃',()=>{edits=edits.filter(t=>t!==pendingEdit);paint();}));
      localQueue.append(item);
    }
    const signature=JSON.stringify([b,edits]);
    if(signature!==lastBoard && options.save){
      if(options.save(b,mine,edits)){lastBoard=signature;historyStatus.textContent='';}
      else historyStatus.textContent='本机历史未保存，请检查存储。';
    }
    title.textContent=b.dorm?'共享宿舍':'约自习';
    members.replaceChildren(element('strong',b.members.length+' 位成员'),...b.members.map(m=>element('span',
      person(m.id)+(host && !online(m.id)?' · 离线':''))));
    controls.hidden=!!b.dorm;
    if(b.dorm&&!offline)paintDorm(b,person);
    const fixed=b.fixed;
    const prev=document.activeElement instanceof HTMLElement ? document.activeElement.dataset.roomKey : '';
    controls.replaceChildren(element('h3',fixed===null?'投票选时间':'已确定时间'));
    const pendingVotes=edits.find(row=>row.action.op==='votes')?.action;
    b.slots.forEach((s,i)=>{
      if(fixed!==null && i!==fixed)return;
      const yes=b.members.filter(m=>m.votes.includes(i));
      const ok=options.free(s), agreed=yes.length===b.members.length && yes.length>1;
      const slot=row(element('strong',s.date+' · '+s.from+'–'+s.to),element('span',yes.length+'/'+b.members.length+' 可参加'));
      slot.className+=' room-choice';
      if (agreed)slot.classList.add('agreed');
      if(fixed===null) {
        const vote=element('input');
        vote.type='checkbox';vote.checked=(offline&&pendingVotes?.op==='votes'?pendingVotes.votes:me.votes).includes(i);vote.disabled=!vote.checked&&!ok;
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
    const expanded=Array.from(list.querySelectorAll<HTMLDetailsElement>('details[open]')).map(el=>el.dataset.task);
    list.replaceChildren();
    if(!b.tasks.length)list.append(note('添加一项准备工作，所有成员都能标记完成。'));
    for(const t of b.tasks){
      const check=element('input');
      check.type='checkbox';check.checked=t.done;
      const local=edits.find(row=>row.action.op==='mark'&&row.action.id===t.id)?.action;
      if(offline&&local?.op==='mark')check.checked=local.done;
      check.disabled=t.assignee!==undefined && !host && mine!==t.assignee && mine!==t.by;
      check.dataset.roomKey='task'+t.id;
      check.onchange=()=>edit({op:'mark',id:t.id,done:check.checked});
      const label=element('label');
      label.append(check,element(t.done?'s':'span',t.text));
      const kinds={task:'任务',duty:'值日',purchase:'采购'};
      const item=row(label,element('small',[kinds[t.kind||'task'],t.due,t.assignee===undefined?'创建 · '+person(t.by):'负责 · '+person(t.assignee)].filter(Boolean).join(' · ')));
      if(!offline&&(host || mine===t.by)){
        const assign=element('details');
        assign.dataset.task=String(t.id);
        assign.open=expanded.includes(assign.dataset.task);
        const who=element('select'), type=element('select'), due=element('input');
        who.setAttribute('aria-label','负责人');type.setAttribute('aria-label','任务类型');due.setAttribute('aria-label','截止日期');
        who.add(new Option('未指派',''));
        for(const m of b.members)who.add(new Option(person(m.id),String(m.id)));
        who.value=String(t.assignee??'');
        for(const [key,name] of Object.entries(kinds))type.add(new Option(name,key));
        type.value=t.kind||'task';due.type='date';due.value=t.due||'';
        assign.append(element('summary','分配任务'),row(who,type,due,button('保存分配',()=>edit({op:'assign',id:t.id,kind:type.value as TaskKind,
          assignee:who.value===''?null:+who.value,due:due.value}))));
        item.append(assign);
      }
      if(!offline&&(host || mine===t.by))item.append(button('移除',()=>edit({op:'remove',id:t.id})));
      list.append(item);
    }
    if(prev)Array.from(root.querySelectorAll<HTMLInputElement>('[data-room-key]')).find(n=>n.dataset.roomKey===prev)?.focus({preventScroll:true});
  }
  const dormStats=element('div','','plus-results');
  const ledger=element('div','','room-ledger');
  const entry=element('form','','plus-results');
  const kind=element('select'), amount=element('input'), detail=element('input'), date=element('input');
  kind.setAttribute('aria-label','记录类型');
  kind.add(new Option('缴费分摊','pay'));
  kind.add(new Option('登记还款','settle'));
  kind.add(new Option('记录用电','power'));
  date.type='date';date.required=true;date.value=new Date(Date.now()+28800000).toISOString().slice(0,10);
  date.setAttribute('aria-label','记录日期');
  detail.placeholder='用途或备注';detail.maxLength=80;detail.required=true;detail.setAttribute('aria-label','备注');
  amount.type='number';amount.required=true;amount.max='1000000';
  const recipient=element('select'), split=row(), include=new Map<number,HTMLInputElement>();
  recipient.setAttribute('aria-label','收款成员');
  const info=note('');
  const submit=element('button','登记记录','desk-btn primary');
  function updateEntry(){
    recipient.hidden=kind.value!=='settle';
    split.hidden=kind.value!=='pay';
    amount.min=kind.value==='power'?'0':'0.01';amount.step='0.01';
    amount.placeholder=kind.value==='power'?'用电量（度）':'金额（元）';
    amount.setAttribute('aria-label',amount.placeholder);
    info.textContent=kind.value==='power'?'手动登记实际用量，不自动读取个人数据。':kind.value==='pay'?
      '我已垫付，勾选参与分摊的成员。余下的分按成员编号依次分配。':'我已还款，待收款成员确认后计入结算。此处只记账，不会转账。';
  }
  kind.onchange=updateEntry;
  updateEntry();
  entry.append(row(kind,date,detail,amount),info,split,row(recipient,submit));
  entry.onsubmit=e=>{
    e.preventDefault();
    const cents=Math.round(amount.valueAsNumber*100);
    const selected=Array.from(include).filter(([,n])=>n.checked).map(([id])=>id);
    if(!detail.value.trim() || kind.value==='pay' && !selected.length || kind.value==='settle' && !recipient.value){
      status.textContent='请填写用途并选择参与成员。';return;
    }
    edit({op:'record',date:date.value,text:detail.value.trim(),
      bill:kind.value==='pay'?{kind:'pay',cents,split:selected}:kind.value==='settle'?
        {kind:'settle',cents,recipient:+recipient.value,accepted:false}:{kind:'power',units:amount.valueAsNumber}});
    detail.value=amount.value='';
  };
  dorm.append(element('h3','宿舍账本'),dormStats,entry,ledger);
  function paintDorm(b:StudyBoard,person:(id:number)=>string){
    const people=JSON.stringify([mine,b.members]);
    if(people!==lastMembers){
      lastMembers=people;
      const old=new Map(Array.from(include,([id,n])=>[id,n.checked]));
      const last=recipient.value;
      recipient.replaceChildren(new Option('选择收款成员',''));
      include.clear();split.replaceChildren();
      for(const m of b.members){
        if(m.id!==mine)recipient.add(new Option(person(m.id),String(m.id)));
        const check=element('input');check.type='checkbox';check.checked=old.get(m.id)??true;
        include.set(m.id,check);
        const label=element('label',person(m.id));label.prepend(check);split.append(label);
      }
      if(b.members.some(m=>String(m.id)===last))recipient.value=last;
    }
    const total=dormTotals(b);
    const money=(n:number)=>'¥'+(n/100).toFixed(2);
    dormStats.replaceChildren(element('strong','已垫付 '+money(total.paid)+' · 已记录用电 '+total.power.toFixed(2)+' 度'));
    for(const [id,value] of total.net)dormStats.append(row(element('span',person(id)),element('strong',value===0?'已结清':(value>0?'应收 ':'应付 ')+money(Math.abs(value)))));
    ledger.replaceChildren(element('strong','最近登记 · '+(b.dorm?.length||0)+' / 100'));
    for(const r of [...(b.dorm||[])].reverse()){
      const summary=r.kind==='power'?'用电 '+r.units+' 度':r.kind==='pay'?
        '垫付 '+money(r.cents)+' · 分摊给 '+r.split.map(person).join('、'):
        '偿还 '+person(r.recipient)+' '+money(r.cents)+(r.accepted?' · 已确认':' · 待收款方确认');
      const line=row(element('strong',r.text),element('span',r.date+' · '+person(r.by)),element('small',summary));
      if(r.kind==='settle' && !r.accepted && r.recipient===mine)line.append(button('确认收到',()=>{
        if(confirm('确认确已收到 '+money(r.cents)+'？确认后不能撤销。'))edit({op:'accept',id:r.id});
      }));
      if(r.by===mine && !(r.kind==='settle' && r.accepted))line.append(button('撤销',()=>{
        if(confirm('撤销这条记录？'))edit({op:'cancel',id:r.id});
      }));
      ledger.append(line);
    }
  }
  pairingUI();paint();
  return {root,close(){
    closed=true;profile.value='';
    if (pending)drop(pending);
    for(const l of peers.values())drop(l);
    invite.value=response.value=task.value=uri.value=user.value=pass.value=out.value='';
    board=undefined;root.replaceChildren();
  }};
}
