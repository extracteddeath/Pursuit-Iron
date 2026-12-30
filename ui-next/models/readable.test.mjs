// Text the app's own rules draw stays readable (4.5 to 1) in every theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {hexContrast} from '../tools/palettes.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8'),css=read('../kit.css');
const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
const mix=(a,b,t)=>hex(rgb(a).map((v,i)=>v*t+rgb(b)[i]*(1-t)));
const themes=[...read('../palettes.css').matchAll(/\[data-pal="(\w+)"\]\[data-mode="(\w+)"\]\{([^}]*)\}/g)].map(([,p,mode,v])=>({name:p+' '+mode,mode,...Object.fromEntries([...v.matchAll(/--(\w+):(#[0-9A-F]{6})/g)].map(m=>[m[1],m[2]]))}));
const reads=(v,fg,bg,what)=>assert.ok(hexContrast(fg,bg)>=4.5,v.name+' '+what+' '+hexContrast(fg,bg).toFixed(2));

test('hint text, tags, links and the rest timer read in every theme',()=>{
    const hint=Number(css.match(/::placeholder\{color:var\(--osv\);opacity:([\d.]+)\}/)[1]);
    assert.ok(themes.length>=30);
    for(const v of themes){
        for(const k of ['s','scl','sch','schh'])reads(v,mix(v.osv,v[k],hint),v[k],'hint text on '+k);
        for(const k of ['s','scl','sc','sch'])reads(v,v.p,v[k],'link on '+k);
        reads(v,v.opc,v.pc,'tag');
        reads(v,mix(v.op,v.p,.85),v.p,'small text on a filled button');
        // The rest timer's -15 and +15.
        reads(v,v.op,v.mode==='dark'?mix(v.op,v.p,.18):mix('#000000',v.p,.18),'rest timer buttons');
    }
});
