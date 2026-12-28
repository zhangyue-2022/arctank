// Trusted built-in pilots. The only input is the public observation, once every 3 ticks.
// No player source, connection or mutable engine state is available in this module.
const PI=Math.PI, TAU=2*PI, HORIZON=84
const clip=(x,l,h)=>Math.min(h,Math.max(l,x))
const delta=(a,b)=>{let d=a-b;return d-TAU*Math.round(d/TAU)}
const d2=(x,y)=>x*x+y*y
const quant=x=>Math.round(100*clip(x,-1,1))/100
const cell=(x,y)=>Math.floor(x*9/960)+9*Math.floor(y/108)
const cx=i=>(i%9+.5)*960/9, cy=i=>(Math.floor(i/9)+.5)*108
// desired engagement distance, leading, ricochet preference, evasion, initiative,
// aversion to crossfire, center control, preferred side, pressure-shot tolerance
const profiles=[
 [204,.78,1.0,1.1,1.0,1.1,.7, 1,16], // Jade: adaptive
 [135,.65,.7,.91,1.5,.6,.6,-1,22],   // Ember: rush a reloading rival
 [228,.7,1.6,1.0,.9,1.2,.3, 1,19],   // Ochre: bank shots
 [310,.93,.8,1.22,.85,1.4,.2,-1,10],// Silver: long range
 [185,.87,1.2,1.2,1.0,.9,1.8, 1,14],// Iris: center control
 [178,.55,.9,1.0,1.3,.8,.7,-1,24],   // Cobalt: suppress escape lanes
 [237,.72,1.3,1.32,.84,1.7,.4,-1,12],// Onyx: counterfire
 [200,.94,1.7,1.09,1.1,1,.5, 1,14], // Echo: intercept via walls
 [157,.84,1,1.15,1.25,1.1,1,-1,16]   // Rosa: flank
]
function geometry(walls){
 const bins=Array.from({length:32*19},()=>[])
 for(const w of walls){
  for(let y=Math.max(0,(w.y-19)/30|0);y<=Math.min(18,(w.y+w.h+19)/30|0);y++)
   for(let x=Math.max(0,(w.x-19)/30|0);x<=Math.min(31,(w.x+w.w+19)/30|0);x++)
    bins[x+32*y].push(w)
 }
 function blocked(x,y,r){
  if(x<r||x>960-r||y<r||y>540-r)return true
  const bin=bins[(x/30|0)+32*(y/30|0)]
  for(let j=0;j<bin.length;j++){
   const w=bin[j]
   if(d2(x-clip(x,w.x,w.x+w.w),y-clip(y,w.y,w.y+w.h))<r*r)return true
  }
  return false
 }
 function clear(x,y,u,v,r=4){
  const n=Math.ceil(Math.hypot(u-x,v-y)/(r===4?5:10))
  for(let i=1;i<=n;i++)if(blocked(x+(u-x)*i/n,y+(v-y)*i/n,r))return false
  return true
 }
 const links=Array.from({length:45},(_,i)=>[i+1,i-1,i-9,i+9].filter(j=>
    j>=0&&j<45&&Math.abs(i%9-j%9)<2&&clear(cx(i),cy(i),cx(j),cy(j),18)))
 const costs=links.map((_,i)=>{
  const q=[i],v=Array(45).fill(100)
  v[i]=0
  for(const j of q)for(const k of links[j])if(v[k]===100){q.push(k);v[k]=v[j]+1}
  return v
 })
 const mirrors=[[0,4,0,540],[0,956,0,540],[1,4,0,960],[1,536,0,960]]
 for(const w of walls){
  if(w.w<w.h)mirrors.push([0,w.x-4,w.y,w.y+w.h],[0,w.x+w.w+4,w.y,w.y+w.h])
  else mirrors.push([1,w.y-4,w.x,w.x+w.w],[1,w.y+w.h+4,w.x,w.x+w.w])
 }
 return {blocked,clear,links,costs,mirrors}
}
// Axis order, discrete bounce, shell speed and lifetime match the arena integrator.
export function trace(b,blocked,n=HORIZON){
 let {x,y,bounces}=b,vx=b.vx/60,vy=b.vy/60
 const path=[]
 for(let i=1;i<=Math.min(n,b.life);i++){
  if(blocked(x+vx,y,4)){vx=-vx;bounces++}else x+=vx
  if(blocked(x,y+vy,4)){vy=-vy;bounces++}else y+=vy
  path.push({x,y,bounces})
 }
 return path
}
// 9 sustained inputs plus 3 change times × 9 openings × 4 follow-ups.
// Steering is replanned after 50 ms, so only the first input is committed.
const actions=[]
for(const m of [0,1,-1])for(const t of [0,1,-1]){
 actions.push([m,t,99,m,t])
 for(const k of [3,6,10]){
  const dir=m||1
  actions.push([m,t,k,dir,0],[m,t,k,-dir,0],[m,t,k,dir,1],[m,t,k,dir,-1])
 }
}
function bankAim(g,x,y,u,v){
 let angle=null,best=650
 for(const [axis,z,lo,hi] of g.mirrors){
  const a=axis?y:x,b=axis?v:u
  if((a-z)*(b-z)<=0||Math.abs(a-z)<26)continue
  const f=(z-a)/(2*z-b-a)
  const q=axis?x+(u-x)*f:y+(v-y)*f
  if(q<lo+4||q>hi-4)continue
  const bx=axis?q:z,by=axis?z:q
  const dist=Math.hypot(bx-x,by-y)+Math.hypot(u-bx,v-by)
  if(dist>=best)continue
  const xx=axis?bx:bx+Math.sign(a-z)*2,yy=axis?by+Math.sign(a-z)*2:by
  if(g.clear(x,y,xx,yy)&&g.clear(xx,yy,u,v)){
   best=dist;angle=Math.atan2(by-y,bx-x)
  }
 }
 return angle
}
export function makePilot(id){
 const [range,lead,bank,dodge,initiative,caution,center,side,spread]=profiles[id]
 let g,last=[],lock=-1,oldMove=0,oldTurn=0
 return function decide(s){
  if(!g)g=geometry(s.walls)
  const me=s.me,{x,y,angle}=me,home=cell(x,y),foes=[]
  const shrink=s.time>=39
  for(const t of s.tanks){
   if(!t.alive||t.id===me.id)continue
   const d=Math.hypot(t.x-x,t.y-y),prev=last[t.id]||t
   const vx=clip((t.x-prev.x)*20,-126,126),vy=clip((t.y-prev.y)*20,-126,126)
   const delay=Math.min(.84,d/330)*lead
   let u=t.x+vx*delay,v=t.y+vy*delay
   if(g.blocked(u,v,18)){u=t.x;v=t.y}
   const visible=g.clear(x,y,t.x,t.y),j=cell(t.x,t.y)
   const bearing=Math.atan2(t.y-y,t.x-x)
   const threat=visible&&Math.abs(delta(t.angle,bearing+PI))<.36&&t.cooldown<.2
   const priority=d*.48+g.costs[home][j]*32-(visible?125:0)-(t.id===lock?46:0)
    -t.cooldown*85*initiative+(threat?15*caution:0)+Math.abs(delta(angle,bearing))*26
   foes.push({...t,d,j,vx,vy,u,v,visible,threat,priority})
  }
  last=s.tanks.map(t=>({x:t.x,y:t.y}))
  if(!foes.length)return {move:0,turn:0,fire:false}
  foes.sort((a,b)=>a.priority-b.priority)
  const target=foes[0];lock=target.id
  const danger=foes.filter(t=>t.visible&&t.d<420)
  const close=foes.filter(t=>t.d<230)
  let goal=shrink?22:target.j
  const nav=shrink||!target.visible
  let waypoint=home
  for(const j of g.links[home])if(g.costs[j][goal]<g.costs[waypoint][goal])waypoint=j
  let tx=cx(waypoint),ty=cy(waypoint)
  // Turn the corner only after there's enough space for both tracks.
  if(!g.clear(x,y,tx,ty,18)){tx=cx(home);ty=cy(home)}
  let aim=Math.atan2(target.v-y,target.u-x)
  let banking=false
  if(!target.visible||bank>1.25&&Math.abs(delta(aim,angle))>.8){
   const ric=bankAim(g,x,y,target.u,target.v)
   if(ric!==null&&Math.abs(delta(ric,angle))<1.08*bank){aim=ric;banking=true}
  }
  if(nav&&!banking)aim=Math.atan2(ty-y,tx-x)
  const advance=Math.abs(delta(aim,angle))>PI*.58&&nav&&!banking?-1:1
  const steer=quant(delta(aim+(advance<0?PI:0),angle)/.18)
  // Project all reachable shells. Ignore possible future interceptions, not walls.
  const frames=Array.from({length:HORIZON},()=>[])
  for(const b of s.bullets){
   if(d2(b.x-x,b.y-y)>(456*Math.min(b.life,HORIZON)/60+56)**2)continue
   const path=trace(b,g.blocked)
   for(let k=0;k<path.length;k++){
    const z=path[k]
    if(b.owner===me.id&&!z.bounces)continue
    if(d2(z.x-x,z.y-y)<(55+(k+1)*2.1)**2)frames[k].push(z)
   }
  }
  const hot=frames.some(f=>f.length)
  const ticks=hot?28:13
  const travel=Math.hypot(tx-x,ty-y)
  const fireReady=me.cooldown<=.05
  let best=-Infinity,move=0,turn=0
  const bestX=new Float64Array(29),bestY=new Float64Array(29)
  const pathX=new Float64Array(29),pathY=new Float64Array(29)
  pathX[0]=x;pathY[0]=y
  function occupied(px,py){
   if(g.blocked(px,py,18))return true
   for(const t of close)if(d2(px-t.x,py-t.y)<1296)return true
   return false
  }
  function score(m,t,change,m2,t2){
   let px=x,py=y,a=angle,points=0,drift=0,clearance=50
   for(let k=1;k<=ticks;k++){
    const speed=k<=change?m:m2,rot=(k<=change?t:t2)*.18
    if(speed){
     const next=a+rot*2/3
     const xx=px+6.3*speed*Math.cos(next),yy=py+6.3*speed*Math.sin(next)
     if(!occupied(xx,py))px=xx
     if(!occupied(px,yy))py=yy
    }
    a+=rot;pathX[k]=px;pathY[k]=py
    if(hot){
     for(let j=0;j<3;j++){
      const row=frames[3*k-3+j]
      if(!row.length)continue
      const xx=px+(pathX[k-1]-px)*(2-j)/3,yy=py+(pathY[k-1]-py)*(2-j)/3
      for(const b of row){
       const r2=d2(xx-b.x,yy-b.y)
       if(r2<23**2){points=-20000+500*k;break}
       if(r2<clearance*clearance)clearance=Math.sqrt(r2)
      }
      if(points<-2000)break
     }
     if(points<-2000)break
    }
    if(k===3||k===8||k===ticks){
     const w=k===3?.42:k===8?.38:.20
     if(nav)points+=w*1.08*(travel-Math.hypot(px-tx,py-ty))
     else {
      const d=Math.hypot(px-target.x,py-target.y)
      points+=w*(Math.abs(target.d-range)-Math.abs(d-range))*.42*initiative
      if(d<108)points-=w*(108-d)*2*caution
     }
     if(shrink){
      const z=clip((s.time+k*.05-41.4)/18,0,1)
      points-=w*18*Math.max(0,Math.abs(px-480)-480*(1-z),Math.abs(py-270)-270*(1-z))
     }
     for(const e of danger){
      const dx=px-e.x,dy=py-e.y
      const front=dx*Math.cos(e.angle)+dy*Math.sin(e.angle)
      if(front<0||front>375||e.cooldown>k*.05+.1)continue
      const lateral=Math.abs(dy*Math.cos(e.angle)-dx*Math.sin(e.angle))
      points-=w*Math.max(0,56-lateral)*(1.3-front/400)*dodge
      if(front<105)points-=w*Math.max(0,65-lateral)*caution
     }
     drift+=w*Math.abs(delta(a,aim))
    }
   }
   if(points>-2000){
    points-=Math.max(0,41-clearance)*2.9*dodge
    points-=drift*(nav&&!banking?15:24)
    points-=Math.abs(delta(angle+t*.18,aim))*(fireReady?38:13)
    if((target.visible||banking)&&fireReady&&Math.abs(delta(angle+t*.18,aim))<.065)points+=17*initiative
    if(!nav&&danger.length>1)points-=Math.max(0,2-Math.abs(m))*6*caution
    points-=(Math.hypot(px-480,py-270)-Math.hypot(x-480,y-270))*.08*center
    points+=m===oldMove?1.2:0
    points-=Math.abs(oldTurn-t)*.45
    points+=side*t*.08
   }
   if(points>best){
    best=points;move=m;turn=t;bestX.set(pathX);bestY.set(pathY)
   }
  }
  if(hot){for(const act of actions)score(...act)}
  else for(let m of [0,1,-1])for(let t of [0,1,-1])score(m,t,99,m,t)
  for(let m of [0,1,-1]){
   score(m,steer,1,m,0)
   score(m,steer,1,m,steer)
   score(m,steer,1,-m,0)
  }
  oldMove=move;oldTurn=turn
  if(!fireReady||s.bullets.filter(b=>b.owner===me.id).length>=4)return {move,turn,fire:false}
  // Check the barrel at the actual firing tick, including turn and translation.
  const delay=clip(Math.ceil(me.cooldown*60),1,3)
  const theta=angle+turn*.06*delay
  const shot=trace({x:x+(bestX[1]-x)*delay/3,y:y+(bestY[1]-y)*delay/3,
   vx:330*Math.cos(theta),vy:330*Math.sin(theta),life:240,bounces:0},g.blocked,104)
  let quality=-Infinity,self=false
  for(let i=0;i<shot.length;i++){
   const b=shot[i],t=(i+delay)/60
   if(b.bounces){
    const k=Math.min(ticks,Math.round(t*20))
    if(d2(b.x-bestX[k],b.y-bestY[k])<(t<.6?34:26)**2){self=true;break}
   }
   for(const e of foes){
    const f=Math.min(.8,t)*lead
    let u=e.x+e.vx*f,v=e.y+e.vy*f
    if(g.blocked(u,v,18)){u=e.x;v=e.y}
    const miss=d2(u-b.x,v-b.y)
    if(miss>55**2)continue
    const radius=22+spread*(b.bounces?bank:1)*Math.min(1,t*1.8)
    quality=Math.max(quality,radius-Math.sqrt(miss)-b.bounces*2)
   }
  }
  return {move,turn,fire:!self&&quality>0}
 }
}
