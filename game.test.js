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
