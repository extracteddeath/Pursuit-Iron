// Compiles the definitive prototype boards (*.dc.html from the design
// handoff) into React render functions, so ported screens use the board's
// exact markup, sizes and styles. Only the data changes: each screen supplies
// a "vals" object with the same keys the board's DCLogic produced, built from
// engine output by an adapter in ui-next/adapters/.
//
//   node ui-next/tools/boards.mjs <dir with .dc.html> Main Workout …
//
// Output: ui-next/boards/<Name>.js (render) and ui-next/boards/<Name>.css.
// Template rules handled: {{path}} in text and attributes, {{ true|false }},
// <sc-if value>, <sc-for list as>, on* handlers, style strings, <helmet>
// styles (scoped to the board), links to other boards (→ v.$go(name)).
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';

const [srcDir,...names]=process.argv.slice(2);
// boards.config.json: {"Board":{"gate":{"<tag>:<text prefix>":"valsKey"}}}
//              "replace":{"<sample text>":"{{valsKey}}"}}
// gate wraps the first element of that tag whose literal text starts with the
// prefix in a condition on vals[valsKey], so an adapter can leave out a part
// of a board the engine can't back yet without editing the markup.
const CONFIG=JSON.parse(readFileSync(new URL('../boards.config.json',import.meta.url),'utf8'));
let GATES={};
const outDir=resolve(new URL('../boards',import.meta.url).pathname);
mkdirSync(outDir,{recursive:true});

const VOID=new Set(['input','br','img','hr','meta','link','path','circle','rect','line','polyline','polygon','ellipse','stop','use']);
function parse(html){
    const root={tag:'#root',attrs:{},kids:[]},stack=[root];
    const re=/<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s=>\/]+(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?)*)\s*(\/?)>|([^<]+)/g;
    let m;
    while((m=re.exec(html))){
        const top=stack.at(-1);
        if(m[0].startsWith('<!--'))continue;
        if(m[1]){const t=m[1].toLowerCase();let i=stack.length-1;while(i>0&&stack[i].tag!==t)i--;if(i>0)stack.length=i;continue;}
        if(m[2]){
            const tag=m[2].toLowerCase(),attrs={};
            const ar=/([^\s=>\/]+)(?:\s*=\s*("([^"]*)"|'([^']*)'|([^\s>]+)))?/g;let a;
            while((a=ar.exec(m[3]??'')))attrs[a[1]]=a[3]??a[4]??a[5]??'';
            const node={tag,attrs,kids:[]};top.kids.push(node);
            if(!m[4]&&!VOID.has(tag))stack.push(node);
            continue;
        }
        if(m[5]!==undefined){
            const parent=top.tag;
            if(parent==='style'||parent==='script')top.kids.push({text:m[5],raw:true});
            else if(m[5].trim())top.kids.push({text:m[5].replace(/\s+/g,' ')});
            else if(/\S/.test(m[5])===false&&m[5].includes(' ')&&!m[5].includes('\n'))top.kids.push({text:' '});
        }
    }
    return root;
}
const ent=s=>s.replace(/&amp;/g,'&').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/&quot;/g,'"').replace(/&#39;/g,"'").replace(/&nbsp;/g,' ').replace(/&times;/g,'×').replace(/&middot;/g,'·');
// "{{a.b}}" → expression; "x {{a}} y" → template literal
function expr(s){
    s=ent(s);
    const only=s.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
    if(only)return val(only[1]);
    if(!s.includes('{{'))return JSON.stringify(s);
    return '`'+s.replace(/[`\\$]/g,c=>'\\'+c).replace(/\{\{\s*([^}]+?)\s*\}\}/g,(_,e)=>'${S('+val(e)+')}')+'`';
}
function val(e){
    e=e.trim();
    if(e==='true'||e==='false'||e==='null'||/^-?\d+(\.\d+)?$/.test(e))return e;
    if(/^'.*'$/.test(e))return e;
    if(!/^[A-Za-z_$][\w$]*(\.[\w$]+)*$/.test(e))throw Error('unsupported expression {{'+e+'}}');
    const [head,...rest]=e.split('.');
    return 'g(c,'+JSON.stringify(head)+')'+rest.map(r=>'?.['+JSON.stringify(r)+']').join('');
}
const camel=s=>s.replace(/-([a-z])/g,(_,c)=>c.toUpperCase());
const ATTR={class:'className',for:'htmlFor',tabindex:'tabIndex',readonly:'readOnly',maxlength:'maxLength',autocomplete:'autoComplete',inputmode:'inputMode',
    'stroke-width':'strokeWidth','stroke-linecap':'strokeLinecap','stroke-linejoin':'strokeLinejoin','stroke-dasharray':'strokeDasharray','stroke-dashoffset':'strokeDashoffset',
    'fill-rule':'fillRule','clip-rule':'clipRule','stop-color':'stopColor','stop-opacity':'stopOpacity','fill-opacity':'fillOpacity','stroke-opacity':'strokeOpacity',
    'text-anchor':'textAnchor','dominant-baseline':'dominantBaseline','font-size':'fontSize','font-weight':'fontWeight','xlink:href':'href','viewbox':'viewBox',
    contenteditable:'contentEditable',spellcheck:'spellCheck',colspan:'colSpan',rowspan:'rowSpan'};
const EVENTS=/^on[A-Z]/;
let rootDone=false;
const textOf=n=>n.text!==undefined?(n.text.includes('{{')?'':n.text):(n.kids??[]).map(textOf).join('');
function gen(node,ind){
    if(node.tag&&GATES){
        const t=textOf(node).replace(/\s+/g,' ').trim();
        for(const [k,key] of Object.entries(GATES)){
            const [tag,prefix]=[k.slice(0,k.indexOf(':')),k.slice(k.indexOf(':')+1)];
            if(node.tag===tag&&t.startsWith(prefix)&&!node.gated){node.gated=true;delete GATES[k];
                return '(T('+val(key)+')?'+gen(node,ind)+':null)';}
        }
    }
    if(node.text!==undefined)return node.text.includes('{{')?'S('+expr(node.text)+')':JSON.stringify(ent(node.text));
    const {tag,attrs,kids}=node;
    if(tag==='helmet'||tag==='script'||tag==='style'||tag==='link'||tag==='meta')return null;
    const children=()=>kids.map(k=>gen(k,ind+'  ')).filter(Boolean);
    if(tag==='sc-if'){
        const ks=children();
        return '(T('+expr(attrs.value)+')?['+ks.map((k,i)=>'K('+k+','+i+')').join(',')+']:null)';
    }
    if(tag==='sc-for'){
        const as=attrs.as,ks=children();
        return '(L('+expr(attrs.list)+').map((it,i)=>(c=>h(Fragment,{key:i},'+ks.join(',')+'))(X(c,'+JSON.stringify(as)+',it))))';
    }
    const props=[];
    let isRoot=false;
    if(!rootDone&&tag==='div'&&/(^|\s)pi(\s|$)/.test(attrs.class??'')){isRoot=true;rootDone=true;}
    for(let [k,v] of Object.entries(attrs)){
        if(k.startsWith('hint-'))continue;
        if(k==='style'){
            let st=v;
            if(isRoot)st=st.replace(/(^|;)\s*width:\s*[^;]+/,'$1width:100%').replace(/(^|;)\s*height:\s*[^;]+/,'$1height:100%');
            props.push('style:Y('+expr(st)+')');continue;
        }
        if(k==='href'){
            const m=v.match(/^([A-Za-z0-9]+)\.dc\.html(?:#.*)?$/);
            if(m){props.push('href:"#'+m[1]+'"','onClick:N(c,'+JSON.stringify(m[1])+')');continue;}
            // Static link with params: "Builder.dc.html?resume=1" → $go('Builder',{resume:'1'})
            const q=v.match(/^([A-Za-z0-9]+)\.dc\.html\?[^{}]*$/);
            if(q){props.push('href:"#'+q[1]+'"','onClick:D(c,'+JSON.stringify(v)+')');continue;}
            if(v.includes('{{')){const e=expr(v);props.push('href:B('+e+')','onClick:D(c,'+e+')');continue;}
        }
        if(k==='class'&&isRoot){props.push('className:'+expr(v.replace(/\{\{\s*theme\s*\}\}/,'')));continue;}
        const name=EVENTS.test(k)?k:k.startsWith('aria-')||k.startsWith('data-')?k:(ATTR[k]??(k.includes('-')?camel(k):k));
        if(EVENTS.test(k)){props.push(JSON.stringify(name)+':'+expr(v));continue;}
        if(v===''&&!/^(value|alt|placeholder)$/.test(k)){props.push(JSON.stringify(name)+':true');continue;}
        if(name==='value'&&tag==='input'){props.push('value:'+expr(v)+'??""');continue;}
        props.push(JSON.stringify(name)+':'+expr(v));
    }
    if(tag==='input'&&attrs.value!==undefined&&!attrs.onChange&&!attrs.onchange)props.push('readOnly:true');
    const ks=children();
    return 'h('+JSON.stringify(tag)+',{'+props.join(',')+'}'+(ks.length?','+ks.join(','):'')+')';
}
// Board CSS, scoped to the board: palette blocks (.lt/.dk) are dropped
// because colours come from ui-next/palettes.css on the .nx root.
function scopeCss(css,scope){
    css=css.replace(/\/\*[\s\S]*?\*\//g,'');
    const out=[];let i=0;
    const scopeSel=sel=>sel.split(',').map(s=>{s=s.trim();if(!s)return s;if(/^(body|html)\b/.test(s))return null;
        if(/^\.(lt|dk)\b/.test(s))return null;
        return scope+' '+s;}).filter(Boolean).join(',');
    while(i<css.length){
        const open=css.indexOf('{',i);if(open<0)break;
        const sel=css.slice(i,open).trim();
        if(sel.startsWith('@media')||sel.startsWith('@supports')){
            let depth=1,j=open+1;while(j<css.length&&depth){if(css[j]==='{')depth++;else if(css[j]==='}')depth--;j++;}
            out.push(sel+'{'+scopeCss(css.slice(open+1,j-1),scope)+'}');i=j;continue;
        }
        if(sel.startsWith('@keyframes')||sel.startsWith('@font-face')){
            let depth=1,j=open+1;while(j<css.length&&depth){if(css[j]==='{')depth++;else if(css[j]==='}')depth--;j++;}
            out.push(css.slice(i,j));i=j;continue;
        }
        const close=css.indexOf('}',open);
        const s=scopeSel(sel);
        if(s)out.push(s+'{'+css.slice(open+1,close)+'}');
        i=close+1;
    }
    return out.join('\n');
}
const find=(n,tag)=>n.tag===tag?n:(n.kids??[]).reduce((a,k)=>a??find(k,tag),null);
const findAll=(n,tag,acc=[])=>{if(n.tag===tag)acc.push(n);(n.kids??[]).forEach(k=>findAll(k,tag,acc));return acc;};

const RUNTIME=`import {createElement as h,Fragment} from 'react';
import {css as Y} from './runtime.js';
const g=(c,k)=>{for(let s=c;s;s=s.$up)if(Object.prototype.hasOwnProperty.call(s,k))return s[k];return undefined;};
const X=(c,k,v)=>({$up:c,[k]:v});
const S=v=>v===undefined||v===null||v===false?'':String(v);
const T=v=>!!v&&v!=='false'&&v!==0;
const L=v=>Array.isArray(v)?v:[];
const K=(el,i)=>el&&typeof el==='object'&&!Array.isArray(el)?{...el,key:el.key??String(i)}:el;
const N=(c,name)=>e=>{e.preventDefault();g(c,'$go')?.(name);};
const B=v=>{const m=String(v??'').match(/^([A-Za-z0-9]+)[.]dc[.]html/);return m?'#'+m[1]:v;};
// Dynamic links may carry params: "Session.dc.html?workoutId=…" → $go('Session',{workoutId})
const D=(c,v)=>e=>{const m=String(v??'').match(/^([A-Za-z0-9]+)[.]dc[.]html(?:[?](.*))?/);if(m){e.preventDefault();g(c,'$go')?.(m[1],Object.fromEntries(new URLSearchParams(m[2]??'')));}};
`;
for(const name of names){
    rootDone=false;GATES={...(CONFIG[name]?.gate??{})};
 let html=readFileSync(join(srcDir,name+'.dc.html'),'utf8');
    // "spec": the board is a design spec with a demo STATE switcher; drop the
    // switcher so the adapter picks the state (st.s0, st.s1 …) from real data.
    if(CONFIG[name]?.spec){
        const re=/<div[^>]*role="tablist" aria-label="Demo state"[^>]*>[\s\S]*?<\/sc-for><\/div>/;
        if(!re.test(html))throw Error(name+': spec board without a Demo state switcher');
        html=html.replace(re,'');
    }
    // "replace": sample text the board hard-codes → a value binding.
    for(const [from,to] of Object.entries(CONFIG[name]?.replace??{})){
        const body=html.slice(0,html.indexOf('<script type="text/x-dc"'));
        if(!body.includes(from))throw Error(name+': replace text not found: '+from);
        html=body.split(from).join(to)+html.slice(body.length);
    }
    const tree=parse(html);
    const xdc=find(tree,'x-dc');
    const helmet=find(xdc,'helmet');
    const css=helmet?findAll(helmet,'style').map(s=>s.kids.map(k=>k.text).join('')).join('\n'):'';
    const body=xdc.kids.filter(k=>k.tag&&k.tag!=='helmet');
    const code=RUNTIME+'// GENERATED from '+name+'.dc.html by ui-next/tools/boards.mjs — do not edit.\n'+
        'export function render(c){return h("div",{className:"b-'+name+'",style:{display:"contents"}},'+body.map(b=>gen(b,'')).filter(Boolean).join(',')+');}\n';
    if(Object.keys(GATES).length)throw Error(name+': gate not found: '+Object.keys(GATES).join(', '));
    writeFileSync(join(outDir,name+'.js'),code);
    // The board's own demo logic, kept as a reference (dev only, never
    // imported by the app): tools/proto.html renders the compiled board with
    // it so the compile can be checked against the prototype pixel for pixel.
    const script=[...html.matchAll(/<script type="text\/x-dc"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]).join('\n');
    const props=(html.match(/data-props='([^']*)'/)||[])[1]??'{}';
    mkdirSync(join(outDir,'logic'),{recursive:true});
    writeFileSync(join(outDir,'logic',name+'.js'),'// GENERATED demo logic from '+name+'.dc.html (reference only).\nimport {DCLogic} from "../../tools/dclogic.js";\nexport const PROPS='+props+';\n'+
        script.replace(/class Component extends DCLogic/,'export default class Component extends DCLogic'));
    writeFileSync(join(outDir,name+'.css'),'/* GENERATED from '+name+'.dc.html — do not edit. */\n'+scopeCss(ent(css),'.b-'+name));
    console.log(name,code.length,'bytes');
}
