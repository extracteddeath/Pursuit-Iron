// The bottom bar and sheets blur what scrolls behind them. On a phone too slow
// for that, scrolling stutters: after two seconds of scrolling in which a
// quarter of the frames came late, the blur goes and they are the solid colour,
// until the app is opened again. Android's Glass.kt has the same rule.
export const FRAMES=120,LATE_MS=25;
export function blurPace(){
    let frames=0,late=0;
    return ms=>{
        if(!(ms>0)||ms>1000)return false; // the tab was away
        frames++;if(ms>LATE_MS)late++;
        if(frames<FRAMES)return false;
        const over=late*4>=frames;frames=0;late=0;
        return over;
    };
}
export function followBlurPace({doc=globalThis.document,raf=globalThis.requestAnimationFrame,now=()=>performance.now()}={}){
    if(!doc?.documentElement||typeof raf!=='function'||doc.documentElement.dataset.blur)return ()=>{};
    const slow=blurPace();let last=null,until=0,running=false,done=false;
    const step=t=>{
        if(done||now()>until){running=false;last=null;return;}
        if(last!==null&&slow(t-last)){doc.documentElement.dataset.blur='off';stop();running=false;return;}
        last=t;raf(step);
    };
    const onScroll=()=>{until=now()+120;if(!running){running=true;raf(step);}};
    const stop=()=>{done=true;doc.removeEventListener('scroll',onScroll,true);};
    doc.addEventListener('scroll',onScroll,{capture:true,passive:true});
    return stop;
}
