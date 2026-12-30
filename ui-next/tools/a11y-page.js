// In-page half of the accessibility check (throwaway shots branch). Returns plain data.
globalThis.__a11y=(()=>{
const cv=document.createElement('canvas');cv.width=cv.height=1;const cx=cv.getContext('2d',{willReadFrequently:true});const memo=new Map();
function rgba(c){if(!c||c==='transparent')return [0,0,0,0];if(memo.has(c))return memo.get(c);
    let m=c.match(/^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.e-]+))?\)$/),r;
    if(m)r=[+m[1]*255,+m[2]*255,+m[3]*255,m[4]===undefined?1:+m[4]];
    else if((m=c.match(/^rgba?\(([\d.]+), ([\d.]+), ([\d.]+)(?:, ([\d.]+))?\)$/)))r=[+m[1],+m[2],+m[3],m[4]===undefined?1:+m[4]];
    else{cx.clearRect(0,0,1,1);cx.fillStyle='#000';cx.fillStyle=c;cx.fillRect(0,0,1,1);const d=cx.getImageData(0,0,1,1).data;r=[d[0],d[1],d[2],d[3]/255];}
    memo.set(c,r);return r;}
const over=(t,b)=>{const a=t[3];return [t[0]*a+b[0]*(1-a),t[1]*a+b[1]*(1-a),t[2]*a+b[2]*(1-a),1];};
const lum=c=>{const f=v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};return .2126*f(c[0])+.7152*f(c[1])+.0722*f(c[2]);};
const ratio=(a,b)=>{const x=lum(a),y=lum(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
const hex=c=>'#'+c.slice(0,3).map(v=>Math.round(v).toString(16).padStart(2,'0')).join('');
const vis=e=>{const s=getComputedStyle(e);if(s.visibility!=='visible'||s.display==='none')return false;const r=e.getBoundingClientRect();return r.width>0&&r.height>0;};
const where=e=>{const b=e.closest('[class^="b-"]')?.className.split(' ')[0],c=(typeof e.className==='string'?e.className:'')||'',p=e.parentElement;
    return [b,e.tagName.toLowerCase()+(c?'.'+c.trim().split(/\s+/).join('.'):''),'< '+p?.tagName.toLowerCase()+(typeof p?.className==='string'&&p.className?'.'+p.className.trim().split(/\s+/).join('.'):'')].filter(Boolean).join(' ');};
const nameOf=e=>{const by=e.getAttribute('aria-labelledby');if(by)return by.split(/\s+/).map(i=>document.getElementById(i)?.textContent??'').join(' ').trim();
    const l=e.getAttribute('aria-label');if(l)return l.trim();
    if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)){const t=[...(e.labels??[])].map(x=>x.innerText).join(' ').trim();return t||e.title||'';}
    const walk=n=>n.nodeType===3?n.data:n.nodeType!==1||n.getAttribute('aria-hidden')==='true'||getComputedStyle(n).display==='none'?'':n.getAttribute('aria-label')??(n.tagName==='IMG'?n.alt:n.tagName==='svg'?(n.querySelector('title')?.textContent??''):[...n.childNodes].map(walk).join(' '));
    return ([...e.childNodes].map(walk).join(' ').replace(/\s+/g,' ').trim())||e.title||'';};
const INTER='button,a[href],input:not([type=hidden]),select,textarea,summary,[role=button],[role=radio],[role=checkbox],[role=switch],[role=tab],[role=slider],[role=menuitem],[role=option],[tabindex]:not([tabindex="-1"])';
// Where the top layer is: an open dialog or anything drawn above a scrim.
const top=()=>[...document.querySelectorAll('[role=dialog]')].filter(vis).at(-1)??document.querySelector('.nx')??document.body;
const opacity=e=>{let o=1;for(let n=e;n&&n.nodeType===1;n=n.parentElement)o*=+getComputedStyle(n).opacity;return o;};
// Everything painted under a point, below the text's own element, flattened.
function behind(e,x,y){
    const stack=document.elementsFromPoint(x,y),i=stack.findIndex(n=>n===e||e.contains(n)||n.contains(e));
    const list=i<0?(()=>{const a=[];for(let n=e;n;n=n.parentElement)a.push(n);return a;})():stack.slice(stack.indexOf(e)>=0?stack.indexOf(e):i);
    let bg=[255,255,255,1],image=null,blur=false;
    for(const n of [...list].reverse()){const s=getComputedStyle(n);if(n instanceof SVGElement&&n.tagName!=='svg')continue;const c=rgba(s.backgroundColor),o=opacity(n);
        if(s.backdropFilter&&s.backdropFilter!=='none')blur=true;
        if(s.backgroundImage!=='none'){image=s.backgroundImage.slice(0,60);}
        if(c[3]>0)bg=over([c[0],c[1],c[2],c[3]*o],bg);if(c[3]*o>=.999)image=s.backgroundImage!=='none'?image:null;}
    return {bg,image,blur};}
let sheet;
const allHits=on=>{if(on){sheet=document.createElement('style');sheet.textContent='*{pointer-events:auto!important}';document.head.append(sheet);}else sheet?.remove();};
function contrast(root=top()){
    const out=[];allHits(true);
    const seen=new Set(),w=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);let t;
    while((t=w.nextNode())){if(!t.data.trim())continue;const e=t.parentElement;if(!e||/^(STYLE|SCRIPT|OPTION)$/.test(e.tagName)||!vis(e))continue;
        const g=document.createRange();g.selectNodeContents(t);const r=[...g.getClientRects()].find(r=>r.width>2&&r.height>2);if(!r)continue;
        const x=r.left+Math.min(r.width/2,r.width-1),y=r.top+r.height/2;if(x<0||y<0||x>innerWidth||y>innerHeight)continue;
        const hit=document.elementsFromPoint(x,y);if(!hit.includes(e))continue; // clipped or scrolled away
        const s=getComputedStyle(e),off=!!e.closest('button:disabled,[aria-disabled=true],input:disabled');
        const covered=hit.slice(0,hit.indexOf(e)).some(n=>!e.contains(n)&&!n.contains(e)&&rgba(getComputedStyle(n).backgroundColor)[3]*opacity(n)>.5);if(covered)continue;
        const isSvg=e instanceof SVGElement,fg0=rgba(isSvg?s.fill:s.color),{bg,image,blur}=behind(e,x,y),fg=over([fg0[0],fg0[1],fg0[2],fg0[3]*opacity(e)],bg),px=parseFloat(s.fontSize),big=px>=24||px>=18.66&&+s.fontWeight>=700,c=ratio(fg,bg);
        if(isSvg){const k=e.ownerSVGElement?.getScreenCTM?.();}
        out.push({w:where(e),t:t.data.trim().slice(0,40),c:Math.round(c*100)/100,need:big?3:4.5,px,wt:s.fontWeight,fg:hex(fg),bg:hex(bg),o:Math.round(opacity(e)*100)/100,image,blur,off,hid:!!e.closest('[aria-hidden=true]')});}
    for(const e of root.querySelectorAll('input,textarea')){if(!vis(e))continue;const r=e.getBoundingClientRect(),x=r.left+12,y=r.top+r.height/2;if(y<0||y>innerHeight)continue;
        const ph=e.value===''&&e.placeholder,s=getComputedStyle(e,ph?'::placeholder':null),{bg}=behind(e,x,y),k=rgba(s.color),fg=over([k[0],k[1],k[2],k[3]*(+s.opacity||1)*opacity(e)],bg);
        out.push({w:where(e)+(ph?' ::placeholder':''),t:(ph||e.value).slice(0,40),c:Math.round(ratio(fg,bg)*100)/100,need:4.5,px:parseFloat(s.fontSize),wt:s.fontWeight,fg:hex(fg),bg:hex(bg),o:1,off:e.disabled});}
    // Icon-only controls: 3:1.
    for(const e of root.querySelectorAll(INTER)){if(!vis(e)||e.innerText?.trim())continue;const g=e.querySelector('svg');if(!g||!vis(g))continue;const r=g.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;if(x<0||y<0||x>innerWidth||y>innerHeight||!document.elementsFromPoint(x,y).includes(g))continue;
        const s=getComputedStyle(g),k=rgba(s.stroke!=='none'?s.stroke:s.fill),{bg}=behind(e,x,y),fg=over([k[0],k[1],k[2],k[3]*opacity(g)],bg);
        out.push({w:where(e)+' svg',t:'icon: '+nameOf(e).slice(0,40),c:Math.round(ratio(fg,bg)*100)/100,need:3,px:r.width,wt:'icon',fg:hex(fg),bg:hex(bg),o:1,off:!!e.closest(':disabled,[aria-disabled=true]')});}
    allHits(false);return out;}
// The size a finger can really hit: walk out from the centre until something else is hit.
function targets(root=top()){
    const out=[];
    for(const e of root.querySelectorAll(INTER)){if(!vis(e)||e.disabled||e.matches('.nx-scrim'))continue;const host=e.tagName==='INPUT'&&e.labels?.[0]?e.labels[0]:e;const r=host.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
        if(cx<0||cy<0||cx>innerWidth||cy>innerHeight)continue;
        const mine=(x,y)=>{const n=document.elementFromPoint(x,y);return !!n&&(n===host||host.contains(n)||e.contains(n)||(n.tagName==='LABEL'&&n.control===e));};
        if(!mine(cx,cy))continue;let l=0,ri=0,u=0,d=0;while(l<400&&mine(cx-l-1,cy))l++;while(ri<400&&mine(cx+ri+1,cy))ri++;while(u<400&&mine(cx,cy-u-1))u++;while(d<400&&mine(cx,cy+d+1))d++;
        const vr=e.getBoundingClientRect(),lost=e===host&&(l+ri+1<Math.min(vr.width,790)-3&&vr.left>=0&&vr.right<=innerWidth||u+d+1<Math.min(vr.height,790)-3)&&!e.querySelector('button,a');if(lost)out.push({lost:1,w:where(e),n:nameOf(e).slice(0,40),W:Math.round(l+ri+1),H:Math.round(u+d+1),bw:Math.round(vr.width),bh:Math.round(vr.height)});const W=l+ri+1,H=u+d+1,edge=cy-u<2||cy+d>innerHeight-2;
        if((W<47||H<47)&&!edge){
            // spacing: is another control's centre within 24px?
            out.push({w:where(e),n:nameOf(e).slice(0,40),W:Math.round(W),H:Math.round(H),bw:Math.round(r.width),bh:Math.round(r.height)});}}
    return out;}
function names(root=document.querySelector('.nx')??document.body){
    const out=[],add=(k,e,d='')=>out.push({k,w:where(e),d:String(d).slice(0,90)});
    for(const e of root.querySelectorAll(INTER)){if(!vis(e))continue;const n=nameOf(e);
        if(!n)add('no name',e,e.outerHTML.slice(0,90));
        else if(/^[^\p{L}\p{N}]+$/u.test(n))add('symbol-only name',e,n);
        const own=(e.innerText??'').replace(/\s+/g,' ').trim(),al=e.getAttribute('aria-label');
        if(al&&own&&/\p{L}{3}/u.test(own)&&!al.toLowerCase().includes(own.toLowerCase().split(' ')[0]))add('label differs from the words shown',e,al+' ≠ '+own);
        if(e.closest('[aria-hidden=true]'))add('focusable inside aria-hidden',e,n);
        const pr=e.parentElement?.closest('button,a[href]');if(pr)add('control inside a control',e,n);
        if(/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName)&&e.type!=='file'&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby')&&!e.labels?.length)add('field without a label',e,e.placeholder);}
    const need={tab:'tablist',radio:'radiogroup',listitem:'list',option:'listbox'};
    for(const [c,p] of Object.entries(need))for(const e of root.querySelectorAll('[role='+c+']'))if(vis(e)&&!e.closest('[role='+p+']'+(p==='list'?',ul,ol':'')))add(c+' outside a '+p,e,nameOf(e));
    for(const e of root.querySelectorAll('[role=tab][aria-checked],[role=radio][aria-selected],[role=button][aria-checked],button:not([role])[aria-checked],[role=radio]:not([aria-checked]),[role=checkbox]:not([aria-checked]),[role=switch]:not([aria-checked]),[role=tab]:not([aria-selected])'))if(vis(e))add('wrong or missing state for its role',e,e.getAttribute('role')+' '+nameOf(e));
    for(const e of root.querySelectorAll('[role=radiogroup],[role=tablist],[role=dialog],nav,[role=img],[role=progressbar],[role=slider]'))if(vis(e)&&!e.getAttribute('aria-label')&&!e.getAttribute('aria-labelledby'))add('unnamed '+(e.getAttribute('role')??e.tagName),e,(e.innerText??'').slice(0,50));
    for(const e of root.querySelectorAll('[role=img] button,[role=img] a,[role=img] [tabindex]'))add('control inside an image',e,nameOf(e));
    for(const e of root.querySelectorAll('div,span,li,article,section')){if(!vis(e)||e.matches(INTER)||e.closest(INTER))continue;const k=Object.keys(e).find(k=>k.startsWith('__reactProps$')),q=k&&e[k];if(q?.onClick&&getComputedStyle(e).cursor==='pointer')add('tap area that is not a button',e,(e.innerText??'').slice(0,60));}
    const ids=new Map();for(const e of root.querySelectorAll('[id]'))ids.set(e.id,(ids.get(e.id)??0)+1);for(const [i,n] of ids)if(n>1)out.push({k:'id used twice',w:i,d:n});
    return out;}
const headings=()=>[...document.querySelectorAll('h1,h2,h3,h4,h5,h6,[role=heading]')].filter(vis).map(e=>(e.getAttribute('aria-level')??e.tagName[1])+' '+e.innerText.replace(/\s+/g,' ').slice(0,40));
const marks=()=>({main:document.querySelectorAll('main,[role=main]').length,h1:[...document.querySelectorAll('h1')].filter(vis).length,nav:document.querySelectorAll('nav').length});
const spill=()=>({x:document.scrollingElement.scrollWidth-innerWidth,cut:[...(document.querySelector('.nx')??document.body).querySelectorAll('*')].filter(e=>vis(e)&&e.children.length===0&&e.textContent.trim()&&e.scrollWidth>e.clientWidth+1&&getComputedStyle(e).overflow!=='visible'&&e.clientWidth>0).slice(0,40).map(e=>where(e)+' · '+e.textContent.trim().slice(0,50))});
const focus=()=>{const e=document.activeElement;if(!e||e===document.body)return null;const s=getComputedStyle(e),r=e.getBoundingClientRect(),d=[...document.querySelectorAll('[role=dialog]')].filter(vis).at(-1);
    const hit=document.elementFromPoint(Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),Math.min(innerHeight-1,Math.max(0,r.top+r.height/2)));
    return {w:where(e),n:nameOf(e).slice(0,40),ring:s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>=2||s.boxShadow!=='none'&&e.matches('input,textarea'),outline:s.outline.slice(0,50),seen:r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth,covered:!(hit&&(hit===e||e.contains(hit)||hit.contains(e))),inDialog:d?d.contains(e):null};};
const wobble=()=>[...document.querySelectorAll('.nx *')].filter(e=>{const s=getComputedStyle(e);return /auto|scroll/.test(s.overflowY)&&e.scrollHeight>e.clientHeight&&e.scrollHeight-e.clientHeight<24;}).map(e=>where(e)+' +'+(e.scrollHeight-e.clientHeight));
// How far each painted surface of a sheet stands from what it sits on.
const steps=()=>{const d=[...document.querySelectorAll('[role=dialog]')].filter(vis).at(-1);if(!d)return null;const nx=document.querySelector('.nx'),cs=getComputedStyle(nx),out=[];
    const page=rgba(cs.backgroundColor),scrim=[0,0,0,nx.dataset.mode==='dark'?.55:.32];
    const own=(e,bg)=>{const st=getComputedStyle(e),c=rgba(st.backgroundColor),o=+st.opacity;return c[3]>0?over([c[0],c[1],c[2],c[3]*o],bg):bg;};
    const base=own(d,over(scrim,page));
    const walk=(e,bg,depth)=>{for(const k of e.children){if(!vis(k))continue;const st=getComputedStyle(k),c=rgba(st.backgroundColor),r=k.getBoundingClientRect(),b=own(k,bg);
        if(c[3]>0&&r.width>=40&&r.height>=24&&st.backgroundImage==='none'){out.push({w:where(k),t:(k.innerText||'').replace(/\s+/g,' ').slice(0,30),d:depth,c:Math.round(ratio(b,bg)*1000)/1000,bg:hex(b),on:hex(bg),line:/inset/.test(st.boxShadow)||parseFloat(st.borderTopWidth)>0});walk(k,b,depth+1);}else walk(k,b,depth);}};
    walk(d,base,0);return {base:hex(base),out};};
return {steps,wobble,contrast,targets,names,headings,marks,spill,focus,where,nameOf,vis,INTER};
})();
