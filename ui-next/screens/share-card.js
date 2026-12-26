// "Share card" after a workout: the finished workout as a picture, Story or
// Square, with or without weights. Android draws the same layout
// (platform/ShareCard.kt). It is drawn on this device; nothing leaves it until
// the lifter shares or saves the image.
import {createElement as h,useEffect,useRef,useState} from 'react';
import {Segmented,Sheet} from '../kit.js';

const W=1080,PAD=96,FONT='"Roboto Flex",system-ui,sans-serif';
export const cardHeight=story=>story?1920:1080;
export const cardLine=(card,weights)=>weights&&card.weighedLine?card.line+' · '+card.weighedLine:card.line;

/** card: {kicker,title,line,weighedLine,rows:[{name,value}]}. Without weights a row says its plain text, or PR. */
export function drawShareCard(canvas,card,{story,weights}){
    const H=cardHeight(story),wide=W-2*PAD;canvas.width=W;canvas.height=H;
    const g=canvas.getContext('2d'),fill=g.createLinearGradient(0,0,W*.4,H);
    fill.addColorStop(0,'#8F4C38');fill.addColorStop(1,'#3D1A10');g.fillStyle=fill;g.fillRect(0,0,W,H);
    g.save();g.translate(W-60,H-60);g.rotate(Math.PI/9);g.globalAlpha=.2;g.fillStyle='#FBDFA6';g.beginPath();g.roundRect(-280,-280,520,520,200);g.fill();g.restore();
    const cut=(s,room)=>{if(g.measureText(s).width<=room)return s;let t=s;while(t&&g.measureText(t+'…').width>room)t=t.slice(0,-1);return t+'…';};
    const line=(s,size,least,weight,color,y)=>{let px=size;for(;;px-=2){g.font=weight+' '+px+'px '+FONT;if(px<=least||g.measureText(s).width<=wide)break;}g.fillStyle=color;g.textAlign='left';g.fillText(cut(s,wide),PAD,y);};
    let y=story?260:150;
    line(card.kicker.toUpperCase(),36,26,800,'#FFDBD1',y);y+=112;line(card.title,92,56,800,'#FFFFFF',y);y+=72;line(cardLine(card,weights),44,30,500,'#FFDBD1',y);
    // Records sit at the foot, as many as fit; the rest are counted.
    const step=96,room=Math.max(1,Math.floor((H-PAD-y-60)/step)),shown=card.rows.length<=room?card.rows:card.rows.slice(0,Math.max(1,room-1)),more=card.rows.length-shown.length;
    let at=H-PAD-(shown.length+(more>0?1:0))*step+30;
    for(const r of shown){
        g.fillStyle='rgba(255,219,209,.25)';g.fillRect(PAD,at-62,wide,3);
        const v=weights?r.value:r.plain??'PR';g.font='800 44px '+FONT;const w=g.measureText(v).width;
        g.fillStyle='#FBDFA6';g.textAlign='right';g.fillText(v,W-PAD,at);
        g.fillStyle='#FFFFFF';g.textAlign='left';g.font='700 44px '+FONT;g.fillText(cut(r.name,wide-w-40),PAD,at);at+=step;
    }
    if(more>0){g.fillStyle='#FFDBD1';g.font='500 40px '+FONT;g.fillText('and '+more+' more',PAD,at);}
}

export function ShareCardSheet({card,onClose}){
    const canvas=useRef(null),[story,setStory]=useState(true),[weights,setWeights]=useState(true),[said,setSaid]=useState('');
    useEffect(()=>{let live=true;const draw=()=>live&&canvas.current&&drawShareCard(canvas.current,card,{story,weights});draw();void document.fonts?.ready.then(draw);return ()=>{live=false;};},[card,story,weights]);
    const share=async()=>{
        const blob=await new Promise(r=>canvas.current.toBlob(r,'image/png'));if(!blob){setSaid('The picture couldn’t be made. Try again.');return;}
        const file=new File([blob],'pursuit-iron-workout.png',{type:'image/png'});
        try{if(navigator.canShare?.({files:[file]})){await navigator.share({files:[file]});return;}}catch(e){if(e?.name==='AbortError')return;}
        const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=file.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);setSaid('Picture saved');
    };
    return h(Sheet,{title:'Share card',label:'Share your workout',onClose},
        h(Segmented,{label:'Format',options:[{value:true,label:'Story'},{value:false,label:'Square'}],value:story,onChange:setStory}),
        h('canvas',{ref:canvas,className:'nx-sharecard','data-story':story?'':undefined,role:'img','aria-label':card.title+', '+cardLine(card,weights)}),
        h('label',{className:'nx-shareopt'},h('span',null,'Show weights'),h('input',{type:'checkbox',role:'switch',checked:weights,onChange:e=>setWeights(e.target.checked)})),
        said&&h('div',{className:'hint',role:'status'},said),
        h('button',{type:'button',className:'nx-btn','data-full':'',onClick:()=>void share()},'Share picture'));
}
