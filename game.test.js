import test from 'node:test'
import assert from 'node:assert/strict'
import {makeWorld,step,W,H,R} from './src/game.js'
const ids=Array.from({length:9},(_,i)=>i)
test('every spawn is clear of walls for all maps and rotations',()=>{
 for(let i=0;i<3;i++)for(let r=0;r<9;r++){
  let s=makeWorld(ids,i,r)
  for(let t of s.tanks){
   assert.ok(t.x>=R&&t.x<W-R&&t.y>=R&&t.y<H-R)
   for(let w of s.walls)assert.ok(t.x<w.x-R||t.x>w.x+w.w+R||t.y<w.y-R||t.y>w.y+w.h+R)
  }
 }
})
test('owner zero can score and rounds terminate',()=>{
 const s=makeWorld([0,1],0)
 s.walls=[]
 Object.assign(s.tanks[0],{x:100,y:100,angle:0})
 Object.assign(s.tanks[1],{x:300,y:100})
 for(let i=0;i<100;i++)if(step(s,{0:{fire:i===0}}))break
 assert.equal(s.tanks[0].kills,1)
 assert.equal(s.tanks[1].alive,false)
})
test('ricochet can knock out shooter',()=>{
 const s=makeWorld([0,1],0)
 s.walls=[]
 Object.assign(s.tanks[0],{x:90,y:80,angle:Math.PI})
 for(let i=0;i<100;i++)if(step(s,{0:{fire:i===0}}))break
 assert.equal(s.tanks[0].alive,false)
 assert.equal(s.tanks[0].kills,0)
})
test('full rounds end even if all pilots idle',()=>{
 const s=makeWorld(ids,0)
 while(s.tick<3600)if(step(s,{}))break
 assert.ok(s.tanks.filter(t=>t.alive).length<=1)
})

import {makePilot,trace} from './src/pilots.js'
import {observe} from './src/game.js'
test('bullet lookahead predicts discrete bounces in both axes',()=>{
 const s=makeWorld([0,1],0)
 s.walls=[]
 const b={x:920,y:495,vx:198,vy:264,life:240,bounces:0,owner:1}
 s.bullets=[b]
 const path=trace(b,(x,y,r)=>x<r||x>960-r||y<r||y>540-r)
 assert.equal(path.length,84)
 for(const point of path){
  step(s,{})
  assert.equal(b.x,point.x)
  assert.equal(b.y,point.y)
  assert.equal(b.bounces,point.bounces)
 }
 assert.equal(b.bounces,2)
})
test('every pilot dodges an incoming perpendicular shot instead of staying on its path',()=>{
 for(const id of ids){
  const s=makeWorld([id,(id+1)%9],0)
  s.walls=[]
  const t=s.tanks[0]
  Object.assign(t,{x:420,y:270,angle:0})
  s.bullets=[{id:1,owner:s.tanks[1].id,x:420,y:130,vx:0,vy:330,life:240,bounces:0}]
  const bot=makePilot(id)
  for(let j=0;j<12;j++){
   const a=bot(observe(s,t))
   for(let i=0;i<3;i++)step(s,{[id]:a})
  }
  assert.equal(t.alive,true)
 }
})
test('all pilots handle all mazes and their input remains unchanged',()=>{
 for(let map=0;map<3;map++){
  const s=makeWorld(ids,map),orig=structuredClone(s)
  for(let id of ids){
   const a=makePilot(id)(observe(s,s.tanks[id]))
   assert.ok(Math.abs(a.move)<=1&&Math.abs(a.turn)<=1&&typeof a.fire==='boolean')
  }
  assert.deepEqual(s,orig)
 }
})

import {randomMap,wallsFor} from './src/game.js'
test('50 random layouts are distinct, reproducible, connected and keep every spawn clear',()=>{
 const used=new Set(),layouts=new Set()
 for(let round=0;round<50;round++){
  const m=randomMap(used),s=makeWorld(ids,m,round)
  assert.equal(s.map,m)
  assert.deepEqual(s.walls,wallsFor(m))
  layouts.add(s.walls.map(w=>JSON.stringify(w)).sort().join('|'))
  const blocked=(x,y)=>s.walls.some(w=>x>w.x-R&&x<w.x+w.w+R&&y>w.y-R&&y<w.y+w.h+R)
  for(const t of s.tanks)assert.ok(!blocked(t.x,t.y))
  const visited=new Set([0])
  for(const i of visited)for(const j of [i+1,i-1,i+9,i-9]){
   if(j<0||j>=45||Math.abs(i%9-j%9)>1)continue
   const x=(i%9+j%9+1)*W/18,y=(Math.floor(i/9)+Math.floor(j/9)+1)*H/10
   if(!blocked(x,y))visited.add(j)
  }
  assert.equal(visited.size,45)
 }
 assert.equal(layouts.size,50)
})
