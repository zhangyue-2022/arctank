import {colors,ink,W,H,clamp} from './game.js'
const tau=Math.PI*2
function rect(c,x,y,w,h,color,r=0){
 c.fillStyle=color
 if(!r)return c.fillRect(x,y,w,h)
 c.beginPath();c.roundRect(x,y,w,h,r);c.fill()
}
function circle(c,x,y,r,color,fill=false){
 c.beginPath();c.arc(x,y,r,0,tau)
 if(fill){c.fillStyle=color;c.fill()}else{c.strokeStyle=color;c.stroke()}
}
function line(c,x,y,u,v,color,w=1){
 c.strokeStyle=color;c.lineWidth=w;c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke()
}
function tank(c,color,a,scale=1,flash=false){
 c.save();c.rotate(a);c.scale(scale,scale)
 rect(c,-20,-17,43,37,'#0002',3)
 for(const y of [-16,10]){
  rect(c,-21,y-1,41,8,'#151519',1)
  for(let x=-20;x<20;x+=3)rect(c,x,y,2,6,'#6b6768')
 }
 const paint=c.createLinearGradient(0,-15,0,15)
 paint.addColorStop(0,'#fff4');paint.addColorStop(.4,'#ffffff14');paint.addColorStop(1,'#0007')
 rect(c,-20,-14,39,28,color,2);rect(c,-20,-14,39,28,paint,2)
 rect(c,-18,-11,5,22,'#0004',1)
 for(let i=-8;i<=8;i+=4)rect(c,-18,i,5,1,'#1514189c')
 rect(c,3,-4,28,8,'#181715',1);rect(c,4,-3,26,6,color)
 rect(c,4,-3,26,2,'#ffffff88');rect(c,5,1,25,2,'#0005')
 circle(c,0,1,12,'#0007',true);circle(c,0,0,11,color,true)
 circle(c,0,0,11,paint,true);circle(c,-2,-3,7,'#ffffff25',true)
 if(flash)circle(c,32,0,5,'#ffb438',true)
 c.restore()
}
export function portrait(el,id){
 el.width=190;el.height=100
 const c=el.getContext('2d'),color=colors[id]
 c.scale(2,2)
 function polygon(pts,col){
  c.beginPath();for(const [x,y] of pts)c.lineTo(x,y);c.closePath()
  c.fillStyle=col;c.fill();c.strokeStyle='#151515';c.lineWidth=1.5;c.stroke()
 }
 c.save();c.translate(1,2)
 polygon([[10,25],[23,17],[76,15],[86,28],[73,37],[15,34]],color)
 polygon([[7,22],[20,14],[66,14],[83,23],[68,28],[13,30]],color)
 polygon([[7,22],[68,25],[74,39],[13,39]],color)
 rect(c,10,25,60,11,'#0004',2)
 for(let i=0;i<4;i++){
  const x=20+i*15
  circle(c,x,34,9,'#141518',true)
  circle(c,x,34,7,color,true);circle(c,x,34,5,'#0008',true)
  circle(c,x,34,2,color,true)
 }
 polygon([[22,19],[28,6],[53,5],[66,19],[55,23],[27,22]],color)
 polygon([[28,6],[41,2],[65,5],[53,7]],color)
 polygon([[53,7],[65,5],[72,17],[62,21]],color)
 rect(c,25,17,33,4,'#0004')
 polygon([[49,10],[53,7],[89,1],[92,7],[52,15]],color)
 line(c,53,9,88,3,'#fff9',1.8)
 rect(c,32,9,11,2,'#fff6')
 c.restore()
}
function ground(s){
 const bg=document.createElement('canvas');bg.width=1920;bg.height=1080
 const c=bg.getContext('2d');c.scale(2,2)
 rect(c,0,0,W,H,'#e9e9e9')
 c.strokeStyle='#5d5d5d';c.lineWidth=16;c.strokeRect(0,0,W,H)
 c.strokeStyle='#080808';c.lineWidth=8;c.strokeRect(6,6,W-12,H-12)
 for(const w of s.walls)rect(c,Math.round(w.x),Math.round(w.y),Math.round(w.w),Math.round(w.h),'#080808')
 return bg
}
let cache,map,old,frame,last=0,anim
export function draw(s,players,moving){
 if(map!==s.map){cache=ground(s);map=s.map}
 old=frame;frame=s
 const now=performance.now(),duration=clamp(now-last,20,90);last=now
 cancelAnimationFrame(anim)
 function paint(t){
  const alpha=moving&&old&&old.tick<s.tick?clamp((t-now)/duration,0,1):1
  const c=document.getElementById('arena').getContext('2d')
  c.setTransform(1,0,0,1,0,0);c.drawImage(cache,0,0);c.scale(2,2)
  if(s.zone){
   c.fillStyle='#ff59373b';c.beginPath();c.rect(0,0,W,H)
   c.rect(480*s.zone,270*s.zone,W*(1-s.zone),H*(1-s.zone));c.fill('evenodd')
   c.strokeStyle='#ff7553';c.stroke()
  }
  for(const t of s.tanks){
   let {x,y,angle,id}=t
   const prev=old?.tanks.find(o=>o.id===id)
   if(alpha<1&&prev){
    x=prev.x+(x-prev.x)*alpha;y=prev.y+(y-prev.y)*alpha
    angle=prev.angle+Math.atan2(Math.sin(angle-prev.angle),Math.cos(angle-prev.angle))*alpha
   }
   c.save();c.translate(x,y)
   const col=colors[id]
   if(!t.alive){
    const age=s.tick-s.events.find(e=>e.victim===id)?.at
    c.globalAlpha=.36;tank(c,'#57636b',angle);c.globalAlpha=1
    if(age<30){c.globalAlpha=1-age/30;circle(c,0,0,10+age*1.5,col)
     for(let j=0;j<14;j++)circle(c,Math.sin(j*5)*age*1.8,Math.cos(j*5)*age*1.8,2+j%4,'#ffb361',true)}
    c.restore();continue
   }
   tank(c,col,angle,1.04,t.cooldown>.49)
   const name=players.find(p=>p.id===id)?.name||'AI'
   c.font='bold 16px Arial, sans-serif';c.textAlign='center'
   const w=c.measureText(name).width+16,x0=clamp(x,w/2+3,W-w/2-3)-x,y0=y<47?42:-31
   c.lineWidth=3;c.strokeStyle='#e9e9e9cc';c.strokeText(name,x0,y0)
   c.fillStyle=ink[id];c.fillText(name,x0,y0)
   c.restore()
  }
  for(const b of s.bullets){
   const prev=old?.bullets.find(o=>o.id===b.id),col=colors[b.owner]
   let x=b.x,y=b.y
   if(prev&&alpha<1){x=prev.x+(x-prev.x)*alpha;y=prev.y+(y-prev.y)*alpha}
   circle(c,x,y,4,'#080808',true)
  }
  if(alpha<1)anim=requestAnimationFrame(paint)
 }
 paint(now)
}
