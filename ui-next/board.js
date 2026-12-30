// Renders a compiled prototype board (ui-next/boards/<Name>.js) with values
// from an engine adapter (ui-next/adapters/<Name>.js).
//
// An adapter is a small class with the same shape as the board's demo logic:
// it keeps UI-only state (which sheet is open, which set is selected …),
// reads training data from the current screen, calls session methods for
// every change, and returns the board's values from renderVals(). Boards
// never see the engine; adapters never write markup.
import {createElement as h,Fragment,useEffect,useReducer,useRef,useState} from 'react';
import {BOARD_MODULES,LAYOUT_MODULES} from './board-registry.js';

const loaded=new Set();
export function ensureBoardCss(name){
    if(loaded.has(name)||typeof document==='undefined'||layoutOf(name))return;
    loaded.add(name);
    const l=document.createElement('link');l.rel='stylesheet';l.href=new URL('./boards/'+name+'.css',globalThis.__pursuitRoot?new URL('ui-next/',globalThis.__pursuitRoot):import.meta.url).href;l.dataset.board=name;document.head.append(l);
}
const modules=new Map();
// Screens rebuilt by hand to the Android app's layouts (ui-next/layouts/).
// They take the same adapter values as the board they replace, on phone and
// tablet alike (render gets $wide).
export const LAYOUTS=new Set(['You','Progress','Exercises','Gyms','Data']);
const layoutOf=name=>{const base=String(name).replace(/Tablet$/,'');return LAYOUTS.has(base)?base:null;};
export function loadBoard(name){
    const layout=layoutOf(name);
    if(!modules.has(name))modules.set(name,(layout?LAYOUT_MODULES[layout]:BOARD_MODULES[name])?.()??Promise.reject(new Error('Unknown board '+name)));
    return modules.get(name);
}

export class Adapter{
    // ctx: {session, screen, go(name, params), refresh(), wide, params}
    constructor(ctx){this.ctx=ctx;this.state={};this.busy=false;this._tick=null;}
    get screen(){return this.ctx.screen;}
    get session(){return this.ctx.session;}
    setState(u){const n=typeof u==='function'?u(this.state):u;this.state={...this.state,...n};this._tick?.();}
    forceUpdate(){this._tick?.();}
    // Runs one engine command: marks busy, refreshes the screen after, and
    // returns the result. A refusal is kept on this.error for the board.
    async run(fn,{refresh=true}={}){
        if(this.busy)return {status:'busy'};
        this.busy=true;this.forceUpdate();
        let r;
        try{
            for(let i=0;i<40;i++){r=await fn();if(r?.reason!=='TRAINING_COMMAND_PENDING')break;await new Promise(res=>setTimeout(res,150));}
            // Keep the adapter's view of the screen current immediately, so a
            // follow-up command uses fresh revisions before React re-renders.
            if(refresh){const fresh=await this.ctx.refresh();if(fresh)this.ctx={...this.ctx,screen:fresh};}
        }catch(e){r={status:'error',reason:'UI_EXCEPTION',detail:String(e?.message??e)};}
        this.busy=false;this.lastResult=r;this.forceUpdate();
        return r;
    }
    // Read-only dashboards: fetch with the current workspace revision.
    // The adapter can mount before the shell's own refresh lands.
    async fetch(fn){
        for(let i=0;i<40;i++){
            const s=await this.session.read();
            if(s?.reason==='TRAINING_COMMAND_PENDING'){await new Promise(res=>setTimeout(res,150));continue;}
            this.ctx={...this.ctx,screen:s};
            const r=await fn(s.workspaceRevision,s);
            if(r?.reason==='TRAINING_COMMAND_PENDING'||/STALE/.test(String(r?.reason??''))){await new Promise(res=>setTimeout(res,150));continue;}
            return r;
        }
        return {status:'stale',reason:'VIEW_STALE'};
    }
    snack(msg,undo){this.setState({snack:{at:Date.now(),msg,fn:undo??null}});}
    mount(){}
    unmount(){}
    renderVals(){return {};}
}

export function BoardView({name,Adapter:A,ctx}){
    const [mod,setMod]=useState(null);
    const ref=useRef(null),[,tick]=useReducer(x=>x+1,0);
    if(!ref.current||ref.current.constructor!==A){ref.current=new A(ctx);}
    ref.current.ctx=ctx;
    useEffect(()=>{ensureBoardCss(name);let live=true;loadBoard(name).then(m=>live&&setMod(m));return ()=>{live=false;};},[name]);
    useEffect(()=>{const a=ref.current;a._tick=tick;a.mount();return ()=>{a._tick=null;a.unmount();};},[A]);
    if(!mod)return null;
    let vals;
    try{vals=ref.current.renderVals();}
    catch(e){console.error(e);return h('div',{style:{padding:24}},'This screen failed to render: '+String(e.message));}
    if(vals.renderAdvanced)return vals.renderAdvanced(ref.current,vals);
    // An adapter may draw one kit overlay (a sheet the board has no markup
    // for) over its board: overlay() returns a React element or null.
    const overlay=ref.current.overlay?.()??null;
    const board=mod.render({...vals,$go:(n,p)=>ctx.go(n,p),$wide:!!ctx.wide});
    return overlay?h(Fragment,null,board,overlay):board;
}
