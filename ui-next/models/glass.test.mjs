// The system look of the bottom bar and sheets: both apps use tokens.json
// "glass", and text on them stays readable in every theme.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
import {hexContrast} from '../tools/palettes.mjs';
const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
const G=JSON.parse(read('../tokens.json')).glass,css=read('../kit.css'),palettes=read('../palettes.css');

test('the web and Android use the token values',()=>{
    const at=css.slice(css.indexOf('Android 17 system look'));
    assert.ok(at.includes(`--g-blur:${G.blur}px;--g-corner:${G.sheetCorner}px;--g-bar:color-mix(in srgb,var(--${G.bar.role}) ${G.bar.tint}%,transparent);--g-sheet:color-mix(in srgb,var(--${G.sheetLight.role}) ${G.sheetLight.tint}%,transparent);--g-dim:rgba(0,0,0,.${G.sheetLight.dim})`));
    assert.ok(at.includes(`--g-sheet:color-mix(in srgb,var(--${G.sheetDark.role}) ${G.sheetDark.tint}%,transparent);--g-dim:rgba(0,0,0,.${G.sheetDark.dim})`));
    assert.ok(at.includes(`--sheet:var(--${G.sheetLight.role});--row:var(--${G.rows.row});--row-on:color-mix(in srgb,var(--osv) ${G.rows.onInk}%,var(--${G.rows.on}));--row-top:color-mix(in srgb,var(--osv) ${G.rows.topInk}%,var(--${G.rows.on}))`));
    assert.ok(at.includes(`--sheet:var(--${G.sheetDark.role})}`));
    const kt='../../native/ui-shared/src/commonMain/kotlin/io/github/extracteddeath/pursuitiron/ui/theme/GlassTokens.kt';
    if(!existsSync(new URL(kt,import.meta.url)))return; // the web's own branch has no Android app
    const k=read(kt),num=n=>Number(k.match(new RegExp('const val '+n+' = ([0-9.]+)'))?.[1]);
    assert.deepEqual([num('BLUR_DP'),num('SHEET_CORNER_DP'),num('BAR_TINT'),num('SHEET_TINT_DARK'),num('SHEET_TINT_LIGHT'),num('SHEET_DIM_DARK'),num('SHEET_DIM_LIGHT')],
        [G.blur,G.sheetCorner,G.bar.tint,G.sheetDark.tint,G.sheetLight.tint,G.sheetDark.dim,G.sheetLight.dim]);
    if(k.includes('ROW_ON_INK'))assert.deepEqual([num('ROW_ON_INK'),num('ROW_TOP_INK')],[G.rows.onInk,G.rows.topInk]);
});

const rgb=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)),hex=c=>'#'+c.map(v=>Math.round(v).toString(16).padStart(2,'0')).join('').toUpperCase();
const mix=(a,b,t)=>a.map((v,i)=>v*t+b[i]*(1-t)),black=[0,0,0],white=[255,255,255];
test('text on the bar and sheets reads over anything behind them, in every theme',()=>{
    let themes=0;
    for(const [,pal,mode,vars] of palettes.matchAll(/\[data-pal="(\w+)"\]\[data-mode="(\w+)"\]\{([^}]*)\}/g)){
        const v=Object.fromEntries([...vars.matchAll(/--(\w+):(#[0-9A-F]{6})/g)].map(m=>[m[1],m[2]])),s=mode==='dark'?G.sheetDark:G.sheetLight,name=pal+' '+mode;themes++;
        // Behind the bar: any colour at all, black and white included.
        for(const b of [black,white,rgb(v.p),rgb(v.err)])assert.ok(hexContrast(v.osv,hex(mix(rgb(v[G.bar.role]),b,G.bar.tint/100)))>=4.5,name+' bar');
        // Behind a sheet: the same, already dimmed.
        for(const b of [black,white,rgb(v.p)]){const bg=hex(mix(rgb(v[s.role]),mix(black,b,s.dim/100),s.tint/100));
            assert.ok(hexContrast(v.osv,bg)>=7,name+' sheet text');}
        // Colored words on a sheet, over what the app's own screens put there.
        for(const k of ['s','scl','pc'])assert.ok(hexContrast(v.p,hex(mix(rgb(v[s.role]),mix(black,rgb(v[k]),s.dim/100),s.tint/100)))>=4.5,name+' sheet accent over '+k+' '+hexContrast(v.p,hex(mix(rgb(v[s.role]),mix(black,rgb(v[k]),s.dim/100),s.tint/100))).toFixed(2));
    }
    assert.ok(themes>=30,String(themes));
});

test('rows stand clear of the sheet, glass or solid, in every theme',()=>{
    for(const [,pal,mode,vars] of palettes.matchAll(/\[data-pal="(\w+)"\]\[data-mode="(\w+)"\]\{([^}]*)\}/g)){
        const v=Object.fromEntries([...vars.matchAll(/--(\w+):(#[0-9A-F]{6})/g)].map(m=>[m[1],m[2]])),s=mode==='dark'?G.sheetDark:G.sheetLight,name=pal+' '+mode;
        const glass=hex(mix(rgb(v[s.role]),mix(black,rgb(v.s),s.dim/100),s.tint/100)),row=v[G.rows.row],ink=n=>hex(mix(rgb(v.osv),rgb(v[G.rows.on]),n/100)),on=ink(G.rows.onInk),top=ink(G.rows.topInk);
        for(const sheet of [v[s.role],glass])assert.ok(hexContrast(row,sheet)>=1.1,name+' row '+hexContrast(row,sheet).toFixed(3));
        assert.ok(hexContrast(on,row)>=1.15&&hexContrast(top,on)>=1.1,name+' control on a row');
        for(const bg of [row,on])assert.ok(hexContrast(v.osv,bg)>=7,name+' text');
        assert.ok(hexContrast(v.osv,top)>=4.5,name+' text on top');
    }
});
