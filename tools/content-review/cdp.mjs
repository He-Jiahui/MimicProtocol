const targets=await(await fetch(`http://127.0.0.1:${process.env.CDP_PORT}/json/list`)).json();
const target=targets.find(t=>t.id===process.env.LAYOUT_TAB && t.type==='page' && new URL(t.url).hostname==='localhost');
const sock=new WebSocket(target.webSocketDebuggerUrl); await new Promise((r,j)=>{sock.onopen=r;sock.onerror=j});
let n=0; const pending=new Map(); sock.onmessage=e=>{const {id,result,error}=JSON.parse(e.data); if(pending.has(id)){const [r,j]=pending.get(id); pending.delete(id);error?j(error):r(result)}};
export const cmd=(method,params={})=>new Promise((r,j)=>{pending.set(++n,[r,j]);sock.send(JSON.stringify({id:n,method,params}))});
export async function ev(expression){const {result,exceptionDetails}=await cmd('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(exceptionDetails)throw Error(exceptionDetails.exception?.description||exceptionDetails.text); return result.value}
export const close=()=>sock.close();
if(process.argv[2] && process.argv[1]?.endsWith('/cdp.mjs')){console.log(await ev(process.argv[2]));close()}
