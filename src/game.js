export const W=960,H=540,R=18
export const colors=['#008879','#cc6628','#bb8948','#959597','#7155a9','#235ded','#29282b','#5632b1','#d82e75']
export const ink=['#006c60','#a44815','#8b632c','#656567','#523b86','#1842ac','#141418','#432692','#a02057']
// The selector uses -1 for random. Worlds always carry a concrete map ID:
// 0..2 are the original presets; 3 and above encode a new 32-bit seed.
export const RANDOM_MAP=-1
const seeds=[21,57,83]
export function wallsFor(m){
 // Remove edges with a spanning tree, then open extra passages for ricochets.
 let seed=seeds[m]??(m-seeds.length)
 const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
 const cells=Array.from({length:45},(_,i)=>i)
 const root=i=>cells[i]===i?i:(cells[i]=root(cells[i]))
 const edges=[],walls=[]
 const cw=W/9,ch=H/5
 for(let i=0;i<45;i++){
  const x=i%9*cw,y=Math.floor(i/9)*ch
  if(i%9<8)edges.push([i,i+1,{x:x+cw-2,y:y-2,w:4,h:ch+4}])
  if(i<36)edges.push([i,i+9,{x:x-2,y:y+ch-2,w:cw+4,h:4}])
 }
 while(edges.length){
  const [i,j,w]=edges.splice(Math.floor(rand()*edges.length),1)[0]
  if(root(i)!==root(j))cells[root(i)]=root(j)
  else if(rand()>([.25,.42,.10][m]??.25))walls.push(w)
 }
 return walls
}
// Record geometry rather than just the seed to exclude equivalent shuffles.
export function randomMap(used){
 for(;;){
  const id=seeds.length+crypto.getRandomValues(new Uint32Array(1))[0]
  const walls=wallsFor(id)
  const key=walls.map(w=>[w.x,w.y,w.w,w.h].join(',')).sort().join(';')
  if(used.has(key))continue
  used.add(key)
  return id
 }
}
export const clamp=(x,a,b)=>Math.max(a,Math.min(b,x))
export function makeWorld(ids,m,round=0){
 const coords=[[265,382],[696,83],[799,477],[163,64],[586,384],[53,258],[807,165],[705,295],[458,164]]
 const tanks=ids.map((id,i)=>{
  let [x,y]=coords[(i+round)%ids.length]
  return {id,x,y,angle:Math.atan2(H/2-y,W/2-x),alive:true,cooldown:0,kills:0}
 })
 return {tanks,walls:wallsFor(m),bullets:[],events:[],tick:0,left:60,map:m,serial:0,zone:0}
}
export function observe(s,t){
 return {me:t,tanks:s.tanks,bullets:s.bullets,walls:s.walls,width:W,height:H,time:s.tick/60,remaining:s.left,zone:s.zone}
}
const touch=(x,y,w,r)=> (x-clamp(x,w.x,w.x+w.w))**2+(y-clamp(y,w.y,w.y+w.h))**2 < r*r
function canMove(s,t,x,y){
 return x>=R&&x<=W-R&&y>=R&&y<=H-R&&!s.walls.some(w=>touch(x,y,w,R))&&!s.tanks.some(o=>o!==t&&o.alive&&(o.x-x)**2+(o.y-y)**2<(2*R)**2)
}
export function step(s,acts){
 const dt=1/60
 s.tick++;s.left=Math.max(0,60-s.tick/60)
 s.zone=Math.max(0,(18-s.left)/18)
 for(const t of s.tanks){
  if(!t.alive)continue
  const a=acts[t.id]||{}
  t.cooldown=Math.max(0,t.cooldown-dt)
  t.angle+=clamp(a.turn||0,-1,1)*3.6*dt
  t.angle=Math.atan2(Math.sin(t.angle),Math.cos(t.angle))
  const dx=Math.cos(t.angle),dy=Math.sin(t.angle),d=clamp(a.move||0,-1,1)*126*dt
  if(canMove(s,t,t.x+d*dx,t.y))t.x+=d*dx
  if(canMove(s,t,t.x,t.y+d*dy))t.y+=d*dy
  if(a.fire&&t.cooldown<=0&&s.bullets.filter(b=>b.owner===t.id).length<4){
   s.bullets.push({id:++s.serial,x:t.x,y:t.y,vx:dx*330,vy:dy*330,owner:t.id,life:240,bounces:0})
   t.cooldown=.55
  }
 }
 const dead=new Set()
 function kill(t,killer){
  if(dead.has(t.id))return
  dead.add(t.id)
  if(killer!==null&&killer!==t.id)s.tanks.find(u=>u.id===killer).kills++
  s.events.unshift({victim:t.id,killer,at:s.tick})
  s.events.length=Math.min(6,s.events.length)
 }
 for(const b of s.bullets){
  b.life--
  for(const axis of ['x','y']){
   const v='v'+axis
   const prev=b[axis]
   b[axis]+=b[v]*dt
   if(b[axis]<4||b[axis]>(axis==='x'?W:H)-4||s.walls.some(w=>touch(b.x,b.y,w,4))){
    b[axis]=prev;b[v]*=-1;b.bounces++
   }
  }
  for(const t of s.tanks){
   if(!t.alive||t.id===b.owner&&!b.bounces)continue
   if((t.x-b.x)**2+(t.y-b.y)**2<22**2){kill(t,b.owner);b.life=0;break}
  }
 }
 for(const t of s.tanks){
  if(t.alive&&(t.x<W/2*s.zone||t.x>W-W/2*s.zone||t.y<H/2*s.zone||t.y>H-H/2*s.zone))kill(t,null)
  if(dead.has(t.id))t.alive=false
 }
 s.bullets=s.bullets.filter(b=>b.life>0)
 return s.tanks.filter(t=>t.alive).length<2||s.left===0
}
export const presets=['Jade','Ember','Ochre','Silver','Iris','Cobalt','Onyx','Echo','Rosa']
export function example(i=0){
 return `// ArcTank · ${presets[i]}  /  每秒决策 20 次
function decide(s) {
  const me = s.me
  const dist = t => Math.hypot(t.x-me.x,t.y-me.y)
  const enemies = s.tanks.filter(t=>t.alive && t.id!==me.id)
  enemies.sort((a,b)=>dist(a)-dist(b))
  const target = enemies[0]
  if (!target) return {move:0}
  const dx=target.x-me.x, dy=target.y-me.y
  let aim=Math.atan2(dy,dx)
  const blocked = s.walls.some(w=>{
    for(let k=0;k<1;k+=0.02) {
      const x=me.x+dx*k, y=me.y+dy*k
      if(x>w.x-5 && x<w.x+w.w+5 && y>w.y-5 && y<w.y+w.h+5) return true
    }
    return false
  })
  const sign = ${i%2===0?1:-1}
  if (blocked) {
    // Walk the maze through connected cell centers.
    const cell=t=>Math.floor(t.x*9/960)+9*Math.floor(t.y/108)
    const point=i=>({x:(i%9+.5)*960/9,y:(Math.floor(i/9)+.5)*108})
    const start=cell(me), goal=cell(target)
    let queue=[start],prev={[start]:-1}
    for(let u of queue){
      if(u===goal)break
      for(let v of [u+1,u-1,u+9,u-9]){
        if(v<0||v>=45||v in prev||Math.abs(u%9-v%9)>1)continue
        const a=point(u),b=point(v),x=(a.x+b.x)/2,y=(a.y+b.y)/2
        if(s.walls.some(w=>x>w.x&&x<w.x+w.w&&y>w.y&&y<w.y+w.h))continue
        prev[v]=u;queue.push(v)
      }
    }
    if(goal in prev && goal!==start){
      let v=goal
      while(prev[v]!==start)v=prev[v]
      const b=point(v)
      aim=Math.atan2(b.y-me.y,b.x-me.x)
    }
  }
  function obstacle(angle,d) {
    const x=me.x+d*Math.cos(angle), y=me.y+d*Math.sin(angle)
    return x<18 || y<18 || x>942 || y>522 || s.walls.some(w=>
      x>w.x-18 && x<w.x+w.w+18 && y>w.y-18 && y<w.y+w.h+18)
  }
  if (s.zone>0.05 && Math.hypot(me.x-480,me.y-270)>115)
    aim = Math.atan2(270-me.y,480-me.x)
  for(let k=0;k<12 && obstacle(aim,32);k++) aim+=sign*.4
  const delta=aim-me.angle
  const error=Math.atan2(Math.sin(delta),Math.cos(delta))
  let move=blocked || dist(target)>${125+i*14} ? 1 : -0.6
  for(const b of s.bullets) {
    if(b.owner===me.id && !b.bounces) continue
    const x=b.x-me.x,y=b.y-me.y
    const dt=-(x*b.vx+y*b.vy)/(330*330)
    if(dt>0 && dt<${0.36+(i%3)*.1} && Math.hypot(x+b.vx*dt,y+b.vy*dt)<32)
      move=Math.cos(me.angle)*x+Math.sin(me.angle)*y>0?-1:1
  }
  const clear=[20,50,80,115].every(d=>!obstacle(me.angle,d))
  const shoot=!blocked && Math.abs(error)<.095
  const bank=blocked && Math.sin(s.time*3+${i})>.88
  return {move,turn:error*5,fire:s.time>.8 && (shoot || (clear && bank))}
}`
}
export const assignment=`请为 ArcTank 设计一个能赢得多人混战的 JavaScript 坦克控制器。仅输出可直接保存的 .js 源码，不要 Markdown。必须定义同步函数 function decide(s) { return {move,turn,fire} }。可以用顶层变量记忆本局，不能导入库或调用网络、浏览器和系统 API。源码不超过 12 KiB，单次决策目标 3 毫秒以内，内存上限 8 MiB。每秒决策 20 次，物理更新 60 次。
s={me,tanks,bullets,walls,width:960,height:540,time,remaining,zone}。时间单位秒。坐标原点左上，右为 x 正，下为 y 正。me 和 tanks 中每项是 {id,x,y,angle,alive,cooldown,kills}，id 是数字，角度为弧度，0 指向右，顺时针为正，cooldown 是开火剩余等待秒数。坦克为半径18的圆，车身和炮口同向。move 为 -1 到 1（倒车到前进，满速126像素/秒），turn 为 -1 到 1（左转到右转，满速3.6弧度/秒），fire 布尔值。子弹 {id,owner,x,y,vx,vy,life,bounces} 速度330，半径4，life 为剩余物理帧数，初始240，碰边界与墙壁镜面反射，反弹后能击中自己。一击淘汰，冷却0.55秒，每车最多4颗在场。walls 为 {x,y,w,h} 数组，xy 为左上角，坦克无法穿墙。最后存活者胜，60秒上限，最后18秒安全区收缩，zone 从0线性增长到1，中心坐标需保持在 [480*zone,960-480*zone] × [270*zone,540-270*zone]。请注重未来弹道预测、避障、寻找反弹射击机会和安全区，兼顾运算效率。`
