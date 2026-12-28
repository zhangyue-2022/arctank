// Only bundled, trusted functions are dispatched here. Never accept source strings.
import {makePilot} from './pilots.js'
let decide
onmessage=({data})=>{
 try{
  if(!decide){
   if(!Number.isInteger(data)||data<0||data>8)throw Error()
   decide=makePilot(data)
   postMessage({ok:true})
  }else postMessage(decide(data))
 }catch{postMessage({error:'内置策略运行异常'})}
}
