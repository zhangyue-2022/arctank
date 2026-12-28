import {build} from 'esbuild'
import {readFileSync as read,writeFileSync as write} from 'node:fs'
const load=f=>read(f,'utf8')
async function bundle(entry,define={}) {
 const r=await build({entryPoints:[entry],bundle:true,format:'iife',target:'es2020',minify:true,write:false,define})
 return r.outputFiles[0].text
}
const worker=await bundle('src/worker.js')
const pilots=await bundle('src/builtin-worker.js')
const app=await bundle('src/app.js',{WORKER_SOURCE:JSON.stringify(worker),PILOT_SOURCE:JSON.stringify(pilots)})
const page=load('src/page.html').replace('/*CSS*/',()=>load('src/theme.css')).replace('/*JS*/',()=>app.replace(/<\/script/gi,'<\\/script'))
write('index.html',page)
const deps=['@jitl/quickjs-singlefile-browser-release-sync','peerjs','peerjs-js-binarypack','eventemitter3','webrtc-adapter','sdp']
write('NOTICE.txt',deps.map(n=>n+'\n'+load('node_modules/'+n+'/LICENSE'+(n==='webrtc-adapter'?'.md':''))).join('\n\n'))
