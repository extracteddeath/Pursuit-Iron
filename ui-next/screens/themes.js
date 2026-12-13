// Theme — board Themes, "Palettes" state (prototype Themes.dc.html / gs.py).
// The only place palette and light/dark are chosen (see theme.js); Settings
// shows a summary row that opens this screen. Wallpaper colours are Android
// 12+ only and hidden on web, as the board specifies.
import {createElement as h,useEffect,useState} from 'react';
import {DetailBar,Scroll,Overline} from '../kit.js';
import {PALETTES,PREF_LABEL,readTheme,setPalette,setPref} from '../theme.js';

const MODES=['system','light','dark'];

function Preview({p,mode}){
    const t=p[mode];
    const vars={'--s':t.s,'--os':t.os,'--osv':t.osv,'--ov':t.ov,'--p':t.p,'--op':t.op,'--pc':t.pc,'--opc':t.opc,'--tc':t.tc,'--otc':t.otc,'--scl':t.scl,'--sch':t.sch};
    const set=(n,w,r,rir,done)=>h('div',{style:{display:'flex',alignItems:'center',gap:10,borderRadius:16,padding:'8px 12px',background:done?'var(--pc)':'var(--scl)',color:done?'var(--opc)':'var(--os)'}},
        h('span',{className:'emph num',style:{width:18,fontSize:13}},n),
        h('span',{className:'num',style:{flex:1,fontSize:15,fontWeight:700}},w,h('span',{style:{fontSize:12,fontWeight:500}},' lb'),' × '+r,rir?h('span',{style:{fontSize:12,fontWeight:500}},' · RIR '+rir):null));
    return h('div',{'aria-label':p.name+' '+mode+' preview',style:{...vars,background:'var(--s)',color:'var(--os)',borderRadius:24,padding:14,boxShadow:'inset 0 0 0 1px var(--ov)',display:'flex',flexDirection:'column',gap:10}},
        h('div',{style:{display:'flex',justifyContent:'space-between',alignItems:'center'}},
            h('span',{style:{fontSize:10,fontWeight:800,letterSpacing:'.05em',padding:'3px 8px',borderRadius:999,background:'var(--pc)',color:'var(--opc)',textTransform:'uppercase'}},p.name+' · '+mode),
            h('span',{style:{fontSize:12,color:'var(--osv)'}},'Preview')),
        h('div',{style:{borderRadius:20,background:'var(--pc)',color:'var(--opc)',padding:16,display:'flex',flexDirection:'column',gap:4}},
            h('span',{style:{fontSize:11,fontWeight:800,opacity:.85}},'TODAY · WEEK 5'),h('span',{className:'emph',style:{fontSize:20,lineHeight:'25px'}},'Full Body B'),
            h('span',{style:{fontSize:13}},'6 exercises · ~58 min')),
        set(1,225,5,2,true),set(2,185,8,'',false),
        h('div',{style:{display:'flex',gap:8}},
            h('span',{className:'emph',style:{flex:1,height:44,borderRadius:999,background:'var(--p)',color:'var(--op)',display:'flex',alignItems:'center',justifyContent:'center',fontSize:14}},'Log set'),
            h('span',{className:'emph',style:{height:44,padding:'0 16px',borderRadius:999,background:'var(--tc)',color:'var(--otc)',display:'flex',alignItems:'center',fontSize:13}},'PR')));
}

export function ThemesScreen({onBack}){
    const [t,setT]=useState(readTheme);
    useEffect(()=>{const f=()=>setT(readTheme());addEventListener('pi:theme',f);addEventListener('storage',f);return ()=>{removeEventListener('pi:theme',f);removeEventListener('storage',f);};},[]);
    const cur=PALETTES.find(p=>p.id===t.palette)??PALETTES[0];
    return h('div',{style:{display:'flex',flexDirection:'column',flex:1,minHeight:0}},
        h(DetailBar,{title:'Theme',sub:'All 20 palettes from Pursuit Iron 1111',onBack}),
        h(Scroll,{deep:true},
            h('div',{role:'radiogroup','aria-label':'Light or dark',style:{display:'grid',gridTemplateColumns:'repeat(3,minmax(0,1fr))',gap:3,background:'var(--schh)',borderRadius:999,padding:4}},
                MODES.map(m=>h('button',{key:m,type:'button',role:'radio','aria-checked':t.pref===m?'true':'false',onClick:()=>setPref(m),
                    style:{height:40,borderRadius:999,background:t.pref===m?'var(--s)':'transparent',fontSize:13,fontWeight:700,color:'var(--os)'}},PREF_LABEL[m]))),
            h(Overline,null,'Palette'),
            h('div',{role:'radiogroup','aria-label':'Palette',style:{display:'flex',flexWrap:'wrap',gap:'10px 4px',justifyContent:'space-between'}},
                PALETTES.map(p=>{const sel=p.id===t.palette,m=p[t.mode];
                    return h('button',{key:p.id,type:'button',role:'radio','aria-checked':sel?'true':'false','aria-label':p.name,onClick:()=>setPalette(p.id),
                        style:{display:'flex',flexDirection:'column',alignItems:'center',gap:4,width:64,color:'var(--os)'}},
                        h('span',{style:{width:52,height:52,borderRadius:sel?16:99,background:m.s,boxShadow:'inset 0 0 0 '+(sel?3:1)+'px '+(sel?m.p:'var(--ov)'),display:'flex',alignItems:'center',justifyContent:'center',transition:'border-radius 300ms'}},
                            h('span',{style:{width:26,height:26,borderRadius:99,background:m.p}})),
                        h('span',{style:{fontSize:11,fontWeight:sel?800:600}},p.name));})),
            h(Preview,{p:cur,mode:t.mode}),
            h('span',{style:{fontSize:12,lineHeight:'17px',color:'var(--osv)'}},'Every palette works in light and dark. Each keeps its 1111 accent as the fill colour, with a separate, readable ink colour for text.')));
}
