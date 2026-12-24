// Today's exercise list in the workout logger: tap a lift to go to it, drag
// its handle to change the order. A move is applied as the shared engine's
// one-step reorders (reorder_live_exercises), so the engine decides which
// lifts can move; values come from adapters/Workout.js (lineupProps).
import {createElement as h,useRef,useState} from 'react';
import {Sheet} from '../kit.js';

const grip=h('svg',{width:20,height:20,viewBox:'0 0 24 24',fill:'currentColor','aria-hidden':'true'},
    [[9,6],[15,6],[9,12],[15,12],[9,18],[15,18]].map(([x,y])=>h('circle',{key:x+'-'+y,cx:x,cy:y,r:1.8})));

export function Lineup({items,busy,onGo,onMove,onPair,onClose}){
    const [drag,setDrag]=useState(null),list=useRef(null);
    // The rows as they look while dragging: the dragged row sits at its target.
    const order=items.map((_,i)=>i);
    if(drag&&drag.to!==drag.from){order.splice(drag.from,1);order.splice(drag.to,0,drag.from);}
    const rowAt=y=>{const rows=[...(list.current?.children??[])];
        for(let i=0;i<rows.length;i++){const r=rows[i].getBoundingClientRect();if(y<r.top+r.height/2)return i;}return rows.length-1;};
    const start=(i,e)=>{if(busy||!items[i].movable)return;e.preventDefault();e.currentTarget.setPointerCapture?.(e.pointerId);setDrag({from:i,to:i});};
    const move=e=>{if(!drag)return;const to=Math.max(0,Math.min(items.length-1,rowAt(e.clientY)));if(to!==drag.to)setDrag({...drag,to});};
    const end=()=>{if(!drag)return;const {from,to}=drag;setDrag(null);if(from!==to)onMove(from,to);};
    const key=(i,e)=>{if(e.key==='ArrowUp'&&i>0){e.preventDefault();onMove(i,i-1);}if(e.key==='ArrowDown'&&i<items.length-1){e.preventDefault();onMove(i,i+1);}};
    return h(Sheet,{title:'Today’s exercises',onClose},
        h('div',{className:'hint'},'Tap a lift to go to it. Drag the handle to change the order of lifts you haven’t started.'),
        h('div',{ref:list,className:'nx-lineup',role:'list','aria-label':'Today’s exercises','data-dragging':drag?'':undefined,onPointerMove:move,onPointerUp:end,onPointerCancel:end},
            order.map(i=>{const it=items[i];
                return h('div',{key:it.key,role:'listitem',className:'row','data-state':it.state,'data-drag':drag?.from===i?'':undefined},
                    h('button',{type:'button',className:'go',onClick:()=>onGo(i)},
                        h('span',{className:'i mono'},i+1),
                        h('span',{className:'b'},h('span',{className:'n'},it.name),h('span',{className:'s'},it.status+' · '+it.count))),
                    it.pairable&&h('button',{type:'button',className:'pair',onClick:()=>onPair(i),'aria-label':'Pair '+it.name+' with the exercise before it'},'Pair'),
                    h('button',{type:'button',className:'grip','aria-label':'Move '+it.name+(it.movable?'. Drag, or use the arrow keys.':'. Started or fixed lifts keep their place.'),
                        disabled:!it.movable||busy,onPointerDown:e=>start(i,e),onKeyDown:e=>key(i,e),style:{touchAction:'none'}},grip));})));
}
