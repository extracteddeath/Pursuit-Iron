// The rest timer's sound (Haiden, Dec 27: no alert was heard when rest was up;
// the web logger only vibrated, and most phones ignore vibrate from a page).
// One shared AudioContext, resumed on the lifter's own touch during the
// workout, because a browser keeps a context made outside a gesture silent.
// Each tone fades in and out so it chimes rather than clicks (as the old
// app's beep, modules/App.js).
let ctx=null;
function context(){
    if(ctx&&ctx.state!=='closed')return ctx;
    const C=typeof window!=='undefined'&&(window.AudioContext||window.webkitAudioContext);
    ctx=C?new C():null;
    return ctx;
}
export function unlockChime(){
    try{const ac=context();if(ac&&ac.state!=='running')ac.resume().catch(()=>{});}catch{}
}
export function releaseChime(){
    const ac=ctx;ctx=null;
    try{if(ac&&ac.state!=='closed')ac.close().catch(()=>{});}catch{}
}
// Three short two-note chimes, about a second in all.
export function restChime(){
    try{
        const ac=context();if(!ac)return false;
        if(ac.state!=='running')ac.resume().catch(()=>{});
        for(let k=0;k<3;k++){
            const t=ac.currentTime+0.02+k*0.36,o=ac.createOscillator(),g=ac.createGain();
            o.type='sine';o.frequency.setValueAtTime(880,t);o.frequency.setValueAtTime(1175,t+0.12);
            g.gain.setValueAtTime(0.0001,t);g.gain.exponentialRampToValueAtTime(0.25,t+0.01);
            g.gain.setValueAtTime(0.25,t+0.2);g.gain.exponentialRampToValueAtTime(0.0001,t+0.3);
            o.connect(g);g.connect(ac.destination);o.start(t);o.stop(t+0.32);
            o.onended=()=>{try{o.disconnect();g.disconnect();}catch{}};
        }
        return true;
    }catch{return false;}
}
