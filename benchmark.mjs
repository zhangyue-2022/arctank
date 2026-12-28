import {makeWorld,observe,step,presets} from './src/game.js'
import {makePilot} from './src/pilots.js'
import assert from 'node:assert/strict'
const ids=presets.map((_,i)=>i)
const map=Number(process.argv[2]||0),count=Number(process.argv[3]||10)
assert.ok(Number.isInteger(count)&&count>0&&Number.isInteger(map)&&map>=0&&map<=2)
let calls=0,total=0,max=0,report=[]
for(let round=0;round<count;round++){
 const s=makeWorld(ids,map,round)
 const bots=ids.map(makePilot)
 let done=false,own=0,zone=0,first=null,two=null
 while(!done){
  const actions={}
  for(const t of s.tanks)if(t.alive){
   const obs=structuredClone(observe(s,t))
   const start=performance.now()
   const a=bots[t.id](obs)
   const elapsed=performance.now()-start
   max=Math.max(max,elapsed);total+=elapsed;calls++
   assert.ok(Math.abs(a.move)<=1&&Math.abs(a.turn)<=1&&typeof a.fire==='boolean')
   actions[t.id]=a
  }
  for(let j=0;j<3&&!done;j++){
   done=step(s,actions)
   for(const e of s.events)if(e.at===s.tick){if(e.killer===e.victim)own++;if(e.killer===null)zone++;first??=s.tick}
   if(s.tanks.filter(t=>t.alive).length<=2)two??=s.tick
   assert.ok(s.tick<=3600)
  }
 }
 report.push({round:round+1,ticks:s.tick,seconds:s.tick/60,winner:presets[s.tanks.find(t=>t.alive)?.id]||'平局',shots:s.serial,own,zone,first:first/60,two:two/60})
 console.error(round+1,s.tick/60,report.at(-1).winner,'shots',s.serial,'self',own,'zone',zone,'duel',two/60)
}
console.error('mean',report.reduce((n,g)=>n+g.ticks,0)/(count*60),'cost(ms)',total,'calls',calls,'average',total/calls,'max',max)
console.log(JSON.stringify(report,null,2))
