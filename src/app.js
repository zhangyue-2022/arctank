import {Peer} from 'peerjs'
import {RANDOM_MAP,randomMap,example,colors,ink,presets,makeWorld,step,observe,assignment} from './game.js'
import {draw,portrait} from './view.js'
const $=id=>document.getElementById(id)
const paths={room:'M4 20v-2a5 5 0 0 1 5-5h2a5 5 0 0 1 5 5v2M10 10a4 4 0 1 0 0-8 4 4 0 1 0 0 8M18 7h6m-3-3v6',upload:'M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6',copy:'M8 8h13v13H8zM4 16H3V3h13v1',book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',map:'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',scope:'M12 20a8 8 0 1 0 0-16 8 8 0 1 0 0 16M1 12h6m10 0h6M12 1v6m0 10v6',expand:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',x:'M5 5l14 14M5 19 19 5',plus:'M4 12h16M12 4v16',play:'M6 3v18l15-9z',pause:'M7 4v16M17 4v16'}
const icon=k=>'<svg width="18" height="18" viewBox="0 0 24 24" fill="'+(k==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i))
let toastTimer
function toast(t){clearTimeout(toastTimer);$('toast').textContent=t;$('toast').hidden=false;toastTimer=setTimeout(()=>$('toast').hidden=true,3600)}
function modal(title,html){
 $('heading').textContent=title;$('body').innerHTML=html
 if(!$('dlg').open)$('dlg').showModal()
}
const close=()=>$('dlg').close()
$('close').onclick=close
async function copy(t){
 try{await navigator.clipboard.writeText(t);toast('复制成功')}
 catch{modal('请手动复制','<textarea readonly></textarea>');const el=$('body').firstChild;el.value=t;el.select()}
}
$('prompt').onclick=()=>copy(assignment)
$('demo').onclick=()=>{
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([example()]));a.download='ArcTank-example.js';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),3000)
}
$('full').onclick=async()=>{
 try{if(document.fullscreenElement)await document.exitFullscreen();else await $('screen').requestFullscreen()}catch{toast('当前浏览器不支持全屏，可尝试横屏观看')}
}
$('help').onclick=()=>modal('如何开始比赛',`<strong>01　让 AI 写你的坦克</strong>
<p>复制 AI 赛题发给大模型，将返回的 JavaScript 粘贴到「上传策略」，或选择 .js 文件。每车每秒决策 20 次。下载的示例是入门模板。内置陪练会预判反弹、搜索安全走位并尝试拐角射击。</p>
<strong>02　训练或约朋友</strong><p>本地可上传多辆车，也能添加陪练。创建联机房会新建空阵容。复制邀请链接给朋友，每人可交一辆车，房主也可以单独加陪练。只围观无需上传。</p>
<strong>03　活到最后</strong><p>一击淘汰。炮弹撞墙反弹，能击中自己。每局 60 秒，最后 18 秒安全区收缩。默认每局随机生成迷宫，也可以选择固定地图。每局轮换出生位，存活到最后得一胜，整场以胜局排名，同分并列。</p>
<strong>联机须知</strong><p>只把链接发给信任的朋友。策略源码发给房主临时运行，不要放入密钥。通过 PeerJS 进行连接，网络限制可能阻止连接。房主请保持页面在前台，刷新或关闭会解散房间。访客可刷新重连。房主控制开赛和暂停，观战会有网络延迟。</p>`)
const workerURL=URL.createObjectURL(new Blob([WORKER_SOURCE],{type:'text/javascript'}))
const pilotURL=URL.createObjectURL(new Blob([PILOT_SOURCE],{type:'text/javascript'}))
function pilot(code,preset=null){
 const builtIn=Number.isInteger(preset)
 const w=new Worker(builtIn?pilotURL:workerURL)
 let failed=false,pending
 const stop=()=>{failed=true;w.terminate();pending?.({error:'策略已停止'})}
 function ask(data,timeout){
  if(failed)return Promise.resolve({error:'策略已停止'})
  return new Promise(resolve=>{
   const timer=setTimeout(()=>finish({error:'策略运行超时'}),timeout)
   const finish=r=>{clearTimeout(timer);pending=null;resolve(r);if(r.error)stop()}
   pending=finish
   w.onmessage=e=>finish(e.data);w.onerror=()=>finish({error:'策略运行环境启动失败'})
   w.postMessage(data)
  })
 }
 return {start:()=>ask(builtIn?preset:{init:true,code},6500),act:s=>ask(builtIn?s:JSON.stringify(s),350),stop}
}
async function test(code){
 if(!code.trim()||new TextEncoder().encode(code).length>12288)return '请提交非空且不超过 12 KiB 的代码'
 const b=pilot(code),s=makeWorld([0,1],0)
 try{
  const r=await b.start();if(r.error)return r.error
  return (await b.act(observe(s,s.tanks[0]))).error
 }finally{b.stop()}
}
const usedMaps=new Set()
let role='local',players=[],map=RANDOM_MAP,rounds=3,round=0,phase='ready',world,headline='',subtitle='',online=0,own=-1
let peer,host,room='',connections=new Set(),epoch=0,bots=[],timer,first=true
const idle=()=>phase==='ready'||phase==='end'
const guest=()=>role==='guest'
const clean=n=>String(n).replace(/[^\p{Letter}\p{Number} _.-]/gu,'').trim().slice(0,10)
const find=id=>players.find(p=>p.id===id)
const free=()=>colors.findIndex((_,id)=>!find(id))
function addBot(){
 if(free()<0)return
 const id=free();players.push({id,name:players.some(p=>p.name===presets[id])?presets[id]+' AI':presets[id],type:'陪练',preset:id,wins:0})
}
function reset(){
 epoch++;clearTimeout(timer);bots.forEach(b=>b.stop());bots=[]
 // Keep the preview while building the roster. Only the host chooses the layout.
 const reuse=phase==='ready'&&world?.map>=3&&map===RANDOM_MAP
 if(!reuse)usedMaps.clear()
 const preview=guest()?0:map!==RANDOM_MAP?map:reuse?world.map:randomMap(usedMaps)
 round=0;phase='ready';headline=subtitle=''
 for(const p of players){p.wins=0;p.total=0;p.fault=false}
 world=makeWorld(players.map(p=>p.id),preview)
 publish()
}
let lastUI
function paint(){
 const active=!idle(),playing=phase==='running',g=guest()
 const elapsed=world.tick/60
 $('clock').textContent=Math.floor(elapsed/60)+':'+(Math.floor(elapsed*10)%600/10).toFixed(1).padStart(4,'0')
 const event=world.events[0]
 $('feed').textContent=event?(event.killer===null?'安全区淘汰了 '+find(event.victim).name:event.killer===event.victim?find(event.victim).name+' 被自己的反弹炮弹击中':find(event.killer).name+' 击毁了 '+find(event.victim).name):world.zone?'安全区正在收缩':'击中即淘汰，注意反弹的炮弹'
 draw(playing?structuredClone(world):world,players,playing)
 const key=JSON.stringify([phase,round,rounds,map,headline,subtitle,role,own,online,players.map(p=>[p.id,p.name,p.type,p.wins,p.fault]),world.tanks.map(t=>[t.alive,t.kills])])
 if(lastUI===key)return
 lastUI=key
 $('status').textContent=role==='local'?'':(g?'访客':'房主')+'  /  '+online+' 人在线'
 $('title').textContent=role==='local'?'本地训练场':'好友竞技场'
 $('netLabel').textContent=role==='local'?'创建联机房':g?'离开房间':'邀请朋友'
 $('uploadText').textContent=own>=0?'更换策略':'上传策略'

 $('map').value=map;$('map').disabled=g||active
 $('phase').textContent=({ready:'待开赛',starting:'准备中',running:'比赛中',paused:'已暂停',break:'局间',end:'已结束'})[phase]
 $('phase').className='phase'+(playing?' live':'')
 $('round').textContent=players.length+' 人混战　 第 '+(round+1)+' / '+rounds+' 局'
 $('overlay').hidden=!headline
 const small=document.createElement('small');small.textContent=subtitle
 $('overlay').replaceChildren(small,document.createTextNode(headline))
 const rows=players.map(p=>{
  const t=world.tanks.find(t=>t.id===p.id)
  return {...p,t,k:(p.total||0)+t.kills}
 })
 $('roster').replaceChildren()
 $('strip').innerHTML='<label>MATCH TOTAL<small>累计胜局</small></label>'
 for(const p of rows){
  const item=document.createElement('div');item.className='total'
  item.innerHTML='<div><canvas></canvas><span></span></div><b></b>'
  portrait(item.querySelector('canvas'),p.id)
  item.querySelector('b').style.color=ink[p.id]
  item.querySelector('b').textContent=p.name
  item.querySelector('span').textContent=p.wins
  $('strip').append(item)
 }
 if(!rows.length){
  $('roster').innerHTML='<div class="empty">等待坦克入场<br>上传策略或邀请好友</div>'
  $('strip').replaceChildren()
 }
 let rank=0
 for(const p of rows.sort((a,b)=>b.wins-a.wins||b.k-a.k)){
  const el=document.createElement('div'),t=p.t
  el.className='slot'+(!t.alive?' dead':'')
  el.style.setProperty('--color',ink[p.id])
  el.innerHTML='<span class="rank"></span><canvas></canvas><b></b><small></small><strong></strong>'
  el.firstChild.textContent=++rank
  portrait(el.querySelector('canvas'),p.id)
  el.querySelector('b').textContent=p.name+(p.id===own?' · 我':'')
  el.querySelector('small').textContent=p.fault?'停机':(t.alive?'':'×  ')+'K'+p.k
  el.querySelector('strong').textContent=p.wins
  el.title=p.type+' · '+t.kills+' 次本局击毁'
  if(!g&&idle()){
   const x=document.createElement('button');x.className='plain';x.innerHTML=icon('x');x.ariaLabel='移除 '+p.name
   x.onclick=()=>{players=players.filter(a=>a.id!==p.id);if(own===p.id)own=-1;reset()};el.append(x)
  }
  $('roster').append(el)
 }
 $('upload').disabled=active||(players.length>=9&&own<0&&!players.some(p=>p.type==='陪练'))
 $('add').hidden=g||active||players.length>=9
 $('clear').hidden=g||active||!players.length
 Array.from($('tabs').children).forEach(b=>{b.className=rounds===+b.textContent?'on':'';b.disabled=active||g})
 $('go').innerHTML=icon(playing?'pause':'play')+(g?(active?'同步观战中':'等待房主开赛'):({ready:'开始比赛',running:'暂停比赛',paused:'继续比赛',starting:'加载策略中',break:'准备下一局',end:'再来一场'})[phase])
 $('go').disabled=g||players.length<2||['break','starting'].includes(phase)
 $('stop').hidden=g||!active
 $('tip').textContent=players.length<2?'至少需要 2 辆坦克才能开始':g?'房主控制比赛进度，保持页面打开':role==='host'?'房主控制进度，请保持此页面在前台':'本地模拟 · 上传策略或直接用陪练开赛'
}
function send(c,msg){if(c?.open)try{c.send(msg)}catch{}}
function publish(){
 paint()
 if(role!=='host')return
 const roster=players.map(({id,name,type,wins,total,fault})=>({id,name,type,wins,total,fault}))
 for(const c of connections){
  if(c.dataChannel?.bufferedAmount>65536&&phase==='running')continue
  send(c,{kind:'state',players:roster,map,round,rounds,phase,headline,subtitle,world,online,own:players.find(p=>p.c===c)?.id??-1})
 }
}
$('map').onchange=()=>{map=+$('map').value;reset()}
$('clear').onclick=()=>{players=[];own=-1;reset()}
$('add').onclick=()=>{addBot();reset()}
for(const b of $('tabs').children)b.onclick=()=>{rounds=+b.textContent;reset()}
function stopBots(){bots.forEach(b=>b.stop());bots=[]}
async function start(){
 const current=++epoch;stopBots()
 phase='starting';headline='准备出击';subtitle='ROUND 0'+(round+1)
 const layout=map!==RANDOM_MAP?map:round===0?world.map:randomMap(usedMaps)
 world=makeWorld(players.map(p=>p.id),layout,round)
 publish()
 const pending=players.map(async p=>{
  const b=bots[p.id]=pilot(p.code,p.preset)
  p.fault=!!(await b.start()).error
 })
 await Promise.all(pending)
 if(current!==epoch)return
 timer=setTimeout(()=>{phase='running';headline=subtitle='';publish();tick(current)},850)
}
async function tick(current){
 if(current!==epoch||phase!=='running')return
 const now=performance.now(),acts={}
 await Promise.all(world.tanks.filter(t=>t.alive&&!find(t.id).fault).map(async t=>{
  const p=find(t.id)
  const a=await bots[t.id].act(observe(world,t))
  if(a.error)p.fault=true
  else acts[t.id]=a
 }))
 if(current!==epoch)return
 if(phase==='paused')return
 for(let k=0;k<3;k++){
  if(step(world,acts)){
   stopBots()
   const winner=world.tanks.filter(t=>t.alive)
   const win=winner.length===1?find(winner[0].id):null
   if(win)win.wins++
   headline=win?win.name+' 获胜':'本局平局'
   subtitle='第 '+(round+1)+' 局结束'
   if(round+1<rounds){
    phase='break'
    timer=setTimeout(()=>{for(const t of world.tanks)find(t.id).total+=t.kills;round++;start()},2300)
   }else{
    phase='end'
    const max=Math.max(...players.map(p=>p.wins))
    const best=players.filter(p=>p.wins===max)
    if(rounds>1){subtitle='全场结束 · '+max+' 胜';headline=best.length===1?best[0].name+' 夺冠':best.map(p=>p.name).join(' / ')+' 并列'}
   }
   publish();return
  }
 }
 publish()
 timer=setTimeout(()=>tick(current),Math.max(1,50-(performance.now()-now)))
}

$('go').onclick=()=>{
 if(guest())return
 if(idle()){reset();start()}
 else if(phase==='running'){epoch++;clearTimeout(timer);phase='paused';headline='已暂停';subtitle='ROUND 0'+(round+1);publish()}
 else if(phase==='paused'){phase='running';headline=subtitle='';publish();clearTimeout(timer);tick(epoch)}
}
$('stop').onclick=reset
function submit(c,name,code){
 if(!idle())return '请等本场结束后提交'
 const prev=c?players.find(p=>p.c===c):role==='host'?find(own):null
 const replace=players.slice().reverse().find(p=>p.type==='陪练')
 const id=prev?.id??(free()>=0?free():replace?.id??-1)
 if(id<0)return '阵容已满'
 if(players.some(p=>p.id!==id&&p.name===name))return '已有同名坦克，请换个名字'
 const player={id,name,type:c?'好友策略':'自定义',code,c,wins:0}
 if(prev)players[players.indexOf(prev)]=player
 else if(find(id))players[players.indexOf(find(id))]=player
 else players.push(player)
 if(!c&&role==='host')own=id
 reset();return ''
}
$('upload').onclick=()=>{
 modal('上传坦克策略',`<p>选择 .js 文件或直接粘贴代码。满员时优先替换末位陪练。每份策略上限 12 KiB，必须提供同步的 decide(s) 函数。</p>
 <label>坦克名称<input id="nickname" maxlength="10" placeholder="例如 闪电"></label>
 <input type="file" id="file" accept=".js,.txt" aria-label="选择策略文件">
 <textarea id="code" spellcheck="false" aria-label="策略源码" placeholder="function decide(s) { … }"></textarea>
 <div>仅供本场使用，联机时会将源码发给房主。请勿写入密钥或隐私信息。</div>
 <div class="error" id="warning"></div><div class="row"><button id="fill">填入示例</button><div class="spacer"></div><button id="submit" class="lime">验证并参赛</button></div>`)
 $('nickname').value=find(own)?.name||''
 $('file').onchange=async e=>{
  const f=e.target.files[0];if(!f)return
  if(f.size>12288){$('warning').textContent='文件过大';return}
  const data=await f.text()
  if(!$('code'))return
  $('code').value=data
  if(!$('nickname').value)$('nickname').value=clean(f.name.replace(/\.[^.]+$/,''))
 }
 $('fill').onclick=()=>{$('code').value=example(Math.max(0,free()));if(!$('nickname').value)$('nickname').value='先锋'+(players.length+1)}
 $('submit').onclick=async e=>{
  const btn=e.target,code=$('code').value.trim().replace(/^```(?:js|javascript)?\s*|\s*```$/gi,''),name=clean($('nickname').value)
  if(!name){$('warning').textContent='请填写坦克名称';return}
  btn.disabled=true;btn.textContent='正在验证…'
  const err=await test(code)
  if(!btn.isConnected||!$('dlg').open)return
  btn.disabled=false;btn.textContent='验证并参赛'
  if(err){$('warning').textContent=err;return}
  if(guest()){
   if(!host?.open){$('warning').textContent='未连接房主，请刷新重连';return}
   send(host,{kind:'bot',name,code});close();toast('已发往房主，等待验证');return
  }
  const msg=submit(null,name,code)
  if(msg){$('warning').textContent=msg;return}
  close();toast('策略已就绪')
 }
}

const base=location.href.split('#')[0]
function invite(){
 modal('邀请朋友',`<p>把下面的链接发给朋友。他们可以直接进房观战，或上传自己的 .js 参赛。无需注册。</p><input id="link" readonly aria-label="邀请链接">
 <button id="copyLink" class="lime wide">复制邀请链接</button>
 <p>房主请保持网页在前台。只把链接发给信任的人，持有链接即可进入，刷新或关闭房主页会解散房间。</p>
 <button id="leave">解散房间</button>`)
 $('link').value=(location.protocol==='file:'?'https://zhangyue-2022.github.io/arctank/':base)+'#join='+room
 $('copyLink').onclick=()=>{const link=$('link').value;close();copy(link)}
 $('leave').onclick=()=>{if(confirm('解散后所有人会断开连接，确定解散吗？'))location.replace(base+'#local'),location.reload()}
}
function hostLink(c){
 if(connections.size>=15){c.close();return}
 connections.add(c)
 function remove(){
  if(!connections.delete(c))return
  online=connections.size+1
  if(phase==='ready'&&players.some(p=>p.c===c)){players=players.filter(p=>p.c!==c);reset()}else publish()
 }
 c.on('close',remove);c.on('error',remove)
 c.on('open',()=>{online=connections.size+1;publish()})
 let checking=false,last=-10000
 c.on('data',async msg=>{
  if(msg?.kind!=='bot'||typeof msg.name!=='string'||typeof msg.code!=='string'||!connections.has(c))return
  const name=clean(msg.name),code=msg.code
  const ack=error=>send(c,{kind:'ack',error})
  if(!name||!idle()||checking||performance.now()-last<1200)return ack('当前无法提交，请稍后再试')
  checking=true;last=performance.now()
  const err=await test(code)
  checking=false
  if(!connections.has(c))return
  ack(err||submit(c,name,code))
 })
}
function receive(msg){
 if(msg?.kind==='ack'){toast(msg.error||'房主已收到策略');return}
 if(msg?.kind!=='state')return
 ;({players,map,round,rounds,phase,headline,subtitle,world,online,own}=msg)
 $('banner').hidden=true
 $('connect').disabled=false
 if(first){close();first=false}
 paint()
}
function notice(s){$('banner').textContent=s;$('banner').hidden=false}
function connect(id){
 const join=!!id
 $('connect').disabled=true
 const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),v=>v.toString(16).padStart(2,'0')).join('')
 const p=peer=new Peer('arctank-'+key,{secure:true,debug:0,config:{iceServers:[
  {urls:'stun:stun.cloudflare.com:3478'},
  {urls:'stun:openrelay.metered.ca:80'},
  {urls:['turn:openrelay.metered.ca:80','turn:openrelay.metered.ca:443','turn:openrelay.metered.ca:443?transport=tcp','turns:openrelay.metered.ca:443?transport=tcp'],username:'openrelayproject',credential:'openrelayproject'}
 ]}})
 let ready=false,connection
 function fail(){
  if(peer!==p)return
  peer=null;p.destroy();clearTimeout(alarm);$('connect').disabled=false
  if(!join){
   notice('联机服务暂不可用。请检查网络或代理后重试，本地训练仍可使用。')
   return
  }
  modal('无法连接房主','<p>房间已关闭或当前网络无法直连。请确认房主仍在线，必要时切换网络后重试。</p><button id="retry" class="lime">重新连接</button> <button id="local">本地训练</button>')
  $('retry').onclick=()=>location.reload()
  $('local').onclick=leaveGuest
 }
 const alarm=setTimeout(fail,24000)
 function linked(){clearTimeout(alarm);ready=true;$('connect').disabled=false;$('banner').hidden=true}
 if(join){
  role='guest';players=[];reset()
  modal('正在加入好友房','<p>等待房主同步阵容和比赛进度…</p><button id="local">返回本地训练</button>')
  $('local').onclick=leaveGuest
 }else notice('正在建立联机房，通常需要几秒…')
 p.on('error',err=>{
  if(!ready){fail();return}
  if(!p.destroyed&&p.disconnected)notice('联机服务断开，新玩家暂时无法进入。请检查网络。')
 })
 p.on('disconnected',()=>{if(ready&&peer===p&&!p.destroyed){
  notice('联机服务断开，正在尝试恢复…')
  setTimeout(()=>{if(peer===p&&!p.destroyed&&p.disconnected)p.reconnect()},2400)
 }})
 p.on('connection',c=>{if(join)c.close();else hostLink(c)})
 p.on('open',()=>{
  if(ready){$('banner').hidden=true;return}
  if(!join){
   linked();role='host';room=key;online=1;players=[];own=-1;reset();invite();return
  }
  connection=host=p.connect('arctank-'+id,{reliable:true,serialization:'json'})
  connection.on('data',msg=>{if(peer!==p)return;if(!ready)linked();receive(msg)})
  connection.on('close',fail);connection.on('error',fail)
 })
}
function leaveGuest(){location.replace(base+'#local');location.reload()}
$('connect').onclick=()=>{
 if(guest()){if(confirm('要离开好友房吗？'))leaveGuest();return}
 if(role==='host'){invite();return}
 modal('创建联机房',`<p>开房会清空本地阵容。你和朋友各可提交一辆坦克，最多 9 辆。房主可以添加陪练、切换地图、开始和暂停比赛。</p><p>借助 PeerJS 建立点对点连接。联机可能向对方暴露网络地址，请只邀请信任的朋友。房主请保持此页面打开。</p><button class="lime wide" id="create">创建空房间</button>`)
 $('create').onclick=()=>{close();connect()}
}
const match=location.hash.match(/^#join=([a-f0-9]{32})$/)
if(match)connect(match[1])
else{for(let i=0;i<9;i++)addBot();reset()}
