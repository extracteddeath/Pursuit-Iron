// Lets the page draw and take a tap in the middle of a long step. The engine
// waits often, but in a browser most of those waits come back before the page
// gets its turn, so a review of a whole program held it for a second or more.
// Only the web app turns this on: Android's engine has a thread of its own.
const TURN_MS=12;
let on=false,last=0;
const turn=()=>globalThis.scheduler?.yield?globalThis.scheduler.yield():
    new Promise(done=>{const c=new MessageChannel();c.port1.onmessage=()=>{c.port1.close();done();};c.port2.postMessage(0);});
export function letPageBreathe(yes=true){on=yes;last=0;}
export function breathe(now=()=>performance.now()){
    if(!on||now()-last<TURN_MS)return null;
    return turn().then(()=>{last=now();});
}
