// All callers mutate a disposable localhost raid. Never attach to an arbitrary tab.
import assert from 'node:assert/strict';
const { CDP_PORT, LAYOUT_TAB } = process.env;
const targets = await (await fetch(`http://127.0.0.1:${CDP_PORT}/json/list`)).json();
const target = targets.find(t => t.id === LAYOUT_TAB && t.type === 'page');
assert(target && new URL(target.url).hostname === 'localhost' && new URL(target.url).searchParams.has('god'));
const socket = new WebSocket(target.webSocketDebuggerUrl), pending = new Map();
await new Promise((ok, fail) => {socket.onopen = ok; socket.onerror = fail;});
let seq = 0;
socket.onmessage = e => { const {id,result,error} = JSON.parse(e.data); if (!pending.has(id)) return;
  const [ok,fail] = pending.get(id); pending.delete(id); if (error) fail(Error(error.message)); else ok(result); };
export const cmd = (method,params={}) => new Promise((ok,fail) => {pending.set(++seq,[ok,fail]);socket.send(JSON.stringify({id:seq,method,params}));});
export async function run(body) {
  const res = await cmd('Runtime.evaluate',{expression:`(async()=>{${body}})()`,returnByValue:true,awaitPromise:true});
  if (res.exceptionDetails) throw Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
  return res.result.value;
}
export const close = () => socket.close();
