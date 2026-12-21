// Generates ui-next/palettes.css and the palette roles in ui-next/tokens.json
// from the Android app's theme (AI Studio build, ui/theme/Color.kt + Theme.kt):
// each palette is a dark/light primary plus a neutral chroma, and every surface,
// outline, ink and accent role is derived from the seed hue the same way the
// Android buildLightScheme/buildDarkScheme do. Ids match
// modules/presentation-theme.js ("light" is Mint).
// Run: node ui-next/tools/palettes.mjs
import {readFileSync,writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
const dir=new URL('..',import.meta.url);

// id → [label, darkPrimary, lightPrimary, neutralChroma] (Color.kt ThemePalette)
export const ANDROID_PALETTES={
    lime:['Lime',0xC8F73B,0x4C6E00,.22],ember:['Ember',0xFF8A3D,0xBA4908,.26],ice:['Ice',0x56D8F2,0x006780,.24],
    rose:['Rose',0xFF6D92,0xB52650,.25],forest:['Forest',0x9EE665,0x376B15,.21],graphite:['Graphite',0xD8DCE2,0x464B54,.04],
    amethyst:['Amethyst',0xB888FF,0x683BC4,.24],patrol:['Patrol',0x4D96FF,0x1254C2,.28],emerald:['Emerald',0x3DE8A4,0x067349,.22],
    gold:['Gold',0xFFD340,0x8F6600,.28],light:['Mint',0x4ED9AE,0x0D6E55,.21],clay:['Clay',0xEB9268,0x9F4620,.25],
    stone:['Stone',0xCBCBD0,0x4B4D52,.05],slate:['Slate',0x6CA4FF,0x1853C2,.26],lilac:['Lilac',0xB084FF,0x682DD6,.24],
    sage:['Sage',0x68C98F,0x1B6B40,.20],ochre:['Ochre',0xE6AC4E,0x895205,.26],rosewater:['Rosewater',0xF27EA0,0xB02650,.26],
    ocean:['Ocean',0x4DC6E0,0x06657B,.24],citrus:['Citrus',0xB8D43A,0x5A7200,.22],
};

// --- colour maths (Compose semantics: sRGB floats, luminance, Oklab lerp) ---
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v));
const fromHex=n=>[(n>>16&255)/255,(n>>8&255)/255,(n&255)/255];
const hex=c=>'#'+c.map(v=>Math.trunc(clamp(v)*255+.5).toString(16).padStart(2,'0')).join('').toUpperCase();
function toHsl([r,g,b]){
    const mx=Math.max(r,g,b),mn=Math.min(r,g,b),d=mx-mn,l=(mx+mn)/2;
    if(d<1e-5)return [0,0,l];
    const s=l>.5?d/(2-mx-mn):d/(mx+mn);
    const h=mx===r?((g-b)/d+(g<b?6:0))*60:mx===g?((b-r)/d+2)*60:((r-g)/d+4)*60;
    return [((h%360)+360)%360,clamp(s),clamp(l)];
}
export function hsl(h,s,l){
    h=((h%360)+360)%360;s=clamp(s);l=clamp(l);
    const c=(1-Math.abs(2*l-1))*s,x=c*(1-Math.abs((h/60)%2-1)),m=l-c/2;
    const [r,g,b]=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];
    return [clamp(r+m),clamp(g+m),clamp(b+m)];
}
const lin=v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4,enc=v=>v<=.0031308?v*12.92:1.055*v**(1/2.4)-.055;
const luminance=c=>{const [r,g,b]=c.map(lin);return .2126*r+.7152*g+.0722*b;};
export const contrast=(a,b)=>{const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);};
export const hexContrast=(a,b)=>contrast(fromHex(parseInt(a.slice(1),16)),fromHex(parseInt(b.slice(1),16)));
function toOklab(c){
    const [r,g,b]=c.map(lin);
    const l=Math.cbrt(.4122214708*r+.5363325363*g+.0514459929*b),m=Math.cbrt(.2119034982*r+.6806995451*g+.1073969566*b),s=Math.cbrt(.0883024619*r+.2817188376*g+.6299787005*b);
    return [.2104542553*l+.793617785*m-.0040720468*s,1.9779984951*l-2.428592205*m+.4505937099*s,.0259040371*l+.7827717662*m-.808675766*s];
}
function fromOklab([L,A,B]){
    const l=(L+.3963377774*A+.2158037573*B)**3,m=(L-.1055613458*A-.0638541728*B)**3,s=(L-.0894841775*A-1.291485548*B)**3;
    return [4.0767416621*l-3.3077115913*m+.2309699292*s,-1.2684380046*l+2.6097574011*m-.3413193965*s,-.0041960863*l-.7034186147*m+1.707614701*s].map(v=>clamp(enc(clamp(v))));
}
const lerp=(a,b,t)=>{const x=toOklab(a),y=toOklab(b);return fromOklab(x.map((v,i)=>v+(y[i]-v)*t));};
const DARK_INK=fromHex(0x101210),LIGHT_INK=fromHex(0xFDFDFD);
const contrastOn=c=>contrast(c,DARK_INK)>=contrast(c,LIGHT_INK)?DARK_INK:LIGHT_INK;
function inkOn(bg,hue,chroma,dark,min){
    const base=dark?hsl(hue,chroma*.65,.12):hsl(hue,chroma*.45,.96);
    if(contrast(base,bg)>=min)return base;
    const fb=luminance(bg)>.35?fromHex(0x0E1010):fromHex(0xF8F9FA);
    for(let i=1;i<=6;i++){const c=lerp(base,fb,i/6);if(contrast(c,bg)>=min)return c;}
    return fb;
}

// Theme.kt buildLightScheme / buildDarkScheme, plus the extended status colours.
const EXT={
    light:{sucC:0xD6EFE0,oSucC:0x0E4A29,suc:0x1A7A45,ambC:0xFAECBF,oAmbC:0x473300,amb:0xB57C0A,ampC:0xDBEAF7,oAmpC:0x103354,amp:0x23629E,danC:0xFCE0DE,oDanC:0x7A1915,dan:0xBA2D27,pl35:0x336699,pl25:0xB5861A},
    dark:{sucC:0x143A26,oSucC:0xA2E8BD,suc:0x5FD38D,ambC:0x3F3010,oAmbC:0xF7DC8B,amb:0xE8B946,ampC:0x162E46,oAmpC:0xB8DAF7,amp:0x6BAEE8,danC:0x4F1815,oDanC:0xFFCFCB,dan:0xF27B74,pl35:0x6BAEE8,pl25:0xE8B946},
};
export function scheme([,darkHex,lightHex,nC],mode){
    const dark=mode==='dark',hue=toHsl(fromHex(darkHex))[0],sec=(hue+14)%360,ter=(hue+64)%360,k=(a,lo,hi)=>clamp(nC*a,lo,hi);
    const p=fromHex(dark?darkHex:lightHex);
    const r=dark?{
        sl:hsl(hue,nC*.80,.048),s:hsl(hue,nC*.88,.068),scl:hsl(hue,nC*.86,.118),sc:hsl(hue,nC*.88,.142),sch:hsl(hue,nC*.86,.178),schh:hsl(hue,nC*.82,.218),
        os:hsl(hue,Math.min(nC*.26,.08),.955),ol:hsl(hue,nC*.68,.45),ov:hsl(hue,nC*.78,.255),
        pc:hsl(hue,k(2.25,.10,.64),.255),sec:hsl(sec,k(1.30,.08,.38),.80),secc:hsl(sec,k(1.40,.08,.42),.245),
        t:hsl(ter,k(1.85,.10,.58),.78),tc:hsl(ter,k(1.70,.10,.48),.255),inv:hsl(hue,nC*.28,.92),oinv:hsl(hue,nC*.45,.13),
        err:fromHex(0xFFB4AB),oerr:fromHex(0x690005),ec:fromHex(0x93000A),oec:fromHex(0xFFDAD6),
    }:{
        sl:hsl(hue,nC*.42,.996),s:hsl(hue,nC*.78,.972),scl:hsl(hue,nC*.88,.952),sc:hsl(hue,nC*.96,.926),sch:hsl(hue,nC*1.04,.896),schh:hsl(hue,nC*1.10,.862),
        os:hsl(hue,nC*.48,.095),ol:hsl(hue,nC*.75,.58),ov:hsl(hue,nC*.82,.835),
        pc:hsl(hue,k(2.55,.10,.80),.885),sec:hsl(sec,k(1.35,.08,.42),.34),secc:hsl(sec,k(1.65,.08,.54),.88),
        t:hsl(ter,k(1.9,.10,.55),.35),tc:hsl(ter,k(2.1,.10,.62),.89),inv:hsl(hue,nC*.55,.16),oinv:hsl(hue,nC*.35,.95),
        err:fromHex(0xBA1A1A),oerr:[1,1,1],ec:fromHex(0xFFDAD6),oec:fromHex(0x410002),
    };
    const osv=inkOn(r.sc,hue,Math.min(nC*(dark?.45:.80),dark?.14:.20),!dark,dark?6.2:5.4);
    const opc=inkOn(r.pc,hue,dark?.80:.70,!dark,dark?6.2:6.0);
    const osecc=inkOn(r.secc,sec,.45,!dark,dark?5.8:5.5),otc=inkOn(r.tc,ter,dark?.52:.50,!dark,dark?5.8:5.5);
    // Extended (buildExtendedColors): status containers drift gently toward the hue.
    const e=EXT[mode],tint=hsl(hue,clamp(nC,0,.35),dark?.18:.90),amt=clamp(nC*.32,.02,.12);
    const out={
        s:r.s,sl:r.sl,scl:r.scl,sc:r.sc,sch:r.sch,schh:r.schh,os:r.os,osv,ov:r.ov,ol:r.ol,
        p,op:contrastOn(p),pc:r.pc,opc,sec:r.sec,osec:contrastOn(r.sec),secc:r.secc,osecc,t:r.t,ot:contrastOn(r.t),tc:r.tc,otc,
        ec:r.ec,oec:r.oec,err:r.err,oerr:r.oerr,ip:fromHex(dark?lightHex:darkHex),inv:r.inv,oinv:r.oinv,
        surf:dark?r.scl:r.sl,card:dark?r.sc:r.scl,cardHi:dark?r.sch:r.sl,
        sucC:lerp(fromHex(e.sucC),tint,amt),oSucC:fromHex(e.oSucC),suc:fromHex(e.suc),
        ambC:lerp(fromHex(e.ambC),tint,amt),oAmbC:fromHex(e.oAmbC),amb:fromHex(e.amb),
        ampC:lerp(fromHex(e.ampC),tint,amt),oAmpC:fromHex(e.oAmpC),amp:fromHex(e.amp),
        danC:lerp(fromHex(e.danC),tint,amt*.7),oDanC:fromHex(e.oDanC),dan:fromHex(e.dan),
        pl45:p,pl35:fromHex(e.pl35),pl25:fromHex(e.pl25),pl10:hsl(hue,Math.min(nC*.35,.16),dark?.68:.45),
    };
    return Object.fromEntries(Object.entries(out).map(([key,c])=>[key,hex(c)]));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
    const tokensUrl=new URL('tokens.json',dir),t=JSON.parse(readFileSync(tokensUrl));
    const P=t.color.palettes;
    let css='/* GENERATED by ui-next/tools/palettes.mjs from the Android theme (Color.kt + Theme.kt) — do not edit. */\n';
    for(const [id,def] of Object.entries(ANDROID_PALETTES)){
        if(!P[id])throw new Error('tokens.json has no palette '+id);
        for(const mode of ['light','dark']){
            const roles=scheme(def,mode);
            P[id][mode]={...roles,accentFill:roles.pc};
            css+=`.nx[data-pal="${id}"][data-mode="${mode}"]{${Object.entries(roles).map(([k,v])=>`--${k}:${v}`).join(';')};--veil:${mode==='dark'?'rgba(0,0,0,.22)':'rgba(255,255,255,.55)'}}\n`;
        }
        P[id].name=def[0];P[id].seed=hex(fromHex(def[2]));
        P[id].note='Android theme (AI Studio build): generated from the palette seed by ui-next/tools/palettes.mjs.';
    }
    writeFileSync(tokensUrl,JSON.stringify(t,null,1).replace(/[\u007f-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'))+'\n');
    writeFileSync(new URL('palettes.css',dir),css);
    console.log('palettes.css:',Object.keys(ANDROID_PALETTES).length,'palettes');
}
