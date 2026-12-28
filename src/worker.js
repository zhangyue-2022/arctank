import { newQuickJSWASMModuleFromVariant } from 'quickjs-emscripten-core'
import variant from '@jitl/quickjs-singlefile-browser-release-sync'
let vm, deadline, run
function checked(result) {
 if(result.error){result.error.dispose();throw Error('运行出错或超过计算限制')}
 return result.value
}
onmessage=async ({data})=>{
 try {
  if(data.init){
   const mod=await newQuickJSWASMModuleFromVariant(variant)
   vm=mod.newContext()
   vm.runtime.setMemoryLimit(8*1024*1024)
   vm.runtime.setMaxStackSize(256*1024)
   vm.runtime.setInterruptHandler(()=>performance.now()>deadline)
   deadline=performance.now()+100
   // Only numbers cross the return boundary. No JS host capabilities are passed to the VM.
   const program=`(function(){
    "use strict";
    const parse=JSON.parse, round=Math.round, min=Math.min, max=Math.max
    const bot=(function(){\n`+data.code+`\n;return decide})()
    if(typeof bot!=="function")throw Error()
    const unit=x=>round(100*max(-1,min(1,+x||0)))+100
    return input=>{
      const a=bot(parse(input))
      if(!a||typeof a!=='object'||typeof a.then==='function'||!('move' in a||'turn' in a||'fire' in a)) throw Error()
      return unit(a.move)+256*unit(a.turn)+(a.fire?65536:0)
    }
   })()`
   run=checked(vm.evalCode(program))
   postMessage({ok:true})
  }else{
   deadline=performance.now()+20
   const str=vm.newString(data)
   const r=checked(vm.callFunction(run,vm.undefined,str))
   const n=vm.getNumber(r)
   str.dispose();r.dispose()
   if(!Number.isInteger(n)||n<0||n>116936)throw Error()
   postMessage({move:((n&255)-100)/100,turn:(((n>>8)&255)-100)/100,fire:n>=65536})
  }
 }catch(e){postMessage({error:data.init?'初始化失败，请检查 decide 函数和语法':'决策超时或返回格式错误'})}
}
