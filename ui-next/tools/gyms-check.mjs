// Run: node ui-next/tools/gyms-check.mjs  (needs npm ci and Chrome; uses a fresh dev profile)
// Drives the hand-built Gyms screen against the real dev session and checks
// each change lands in the registry (re-read and re-rendered by the adapter).
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname;
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname));res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(await readFile(p));}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8777,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox']});
const results=[];const ok=(name,cond,detail='')=>{results.push([name,!!cond,detail]);};
try{
    const p=await b.newPage();const errs=[];p.on('pageerror',e=>errs.push(String(e)));
    await p.setViewport({width:393,height:852,deviceScaleFactor:1,isMobile:true,hasTouch:true});
    await p.goto('http://127.0.0.1:8777/ui-next/dev.html?today=2026-12-14&theme=ember&mode=light');
    await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1',{timeout:0,polling:500});
    const wait=ms=>new Promise(r=>setTimeout(r,ms));
    await p.evaluate(()=>globalThis.__nx.go('Gyms'));await wait(2500);
    const text=()=>p.evaluate(()=>document.querySelector('.nx-scroll')?.innerText??'');
    const click=sel=>p.evaluate(s=>{const el=typeof s==='string'?document.querySelector(s):null;el?.click();return !!el;},sel);
    const clickText=(sel,t)=>p.evaluate((s,t)=>{const el=[...document.querySelectorAll(s)].find(e=>e.textContent.trim().includes(t));el?.click();return !!el;},sel,t);
    const type=(sel,v)=>p.evaluate((s,v)=>{const el=document.querySelector(s);const set=Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set;set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));},sel,v);
    ok('renders',(await text()).includes('GYM PROFILE'));
    // Rename
    await type('input[aria-label="Gym name"]','Garage');await wait(300);
    ok('save name appears',await clickText('.nx-gyms-card .nx-btn','Save name'));await wait(2500);
    ok('renamed',await p.evaluate(()=>document.querySelector('.nx-gyms-switch').innerText.includes('Garage')));
    // Toggle Smith machine on
    const before=await p.evaluate(()=>document.querySelector('.nx-gyms-eq[aria-pressed="true"]')?null:0);
    ok('smith toggled on',await clickText('.nx-gyms-eq','Smith machine'));await wait(2500);
    ok('smith now pressed',await p.evaluate(()=>[...document.querySelectorAll('.nx-gyms-eq')].find(e=>e.textContent.includes('Smith'))?.getAttribute('aria-pressed')==='true'));
    // Clear all benches
    await p.evaluate(()=>{const g=[...document.querySelectorAll('.nx-gyms-group')].find(x=>x.textContent.includes('Benches'));const b=g.querySelector('.hd .nx-btn');if(/Select/.test(b.textContent))b.click();});await wait(2500);
    await p.evaluate(()=>{const g=[...document.querySelectorAll('.nx-gyms-group')].find(x=>x.textContent.includes('Benches'));g.querySelector('.hd .nx-btn').click();});await wait(2500);
    ok('benches cleared',await p.evaluate(()=>{const g=[...document.querySelectorAll('.nx-gyms-group')].find(x=>x.textContent.includes('Benches'));return [...g.querySelectorAll('.nx-gyms-eq')].every(e=>e.getAttribute('aria-pressed')==='false');}));
    // Filter
    await type('input[aria-label="Filter equipment by name"]','cable');await wait(400);
    ok('filter narrows',await p.evaluate(()=>[...document.querySelectorAll('.nx-gyms-eq')].map(e=>e.textContent).join('|').includes('Adjustable cable')&&![...document.querySelectorAll('.nx-gyms-eq')].some(e=>/leg press/i.test(e.textContent))));
    await type('input[aria-label="Filter equipment by name"]','');await wait(300);
    // New gym from preset
    await click('.nx-gyms-new');await wait(500);
    await type('input[aria-label="New gym name"]','Hotel');
    await clickText('.nx-gyms-presets button','Dumbbells + bench');await wait(200);
    ok('create gym',await clickText('.nx-btn','Create gym'));await wait(3000);
    ok('new gym selected',await p.evaluate(()=>document.querySelector('.nx-gyms-switch [aria-checked="true"]')?.innerText.includes('Hotel')));
    ok('preset equipment',await p.evaluate(()=>[...document.querySelectorAll('.nx-gyms-eq[aria-pressed="true"]')].map(e=>e.textContent).sort().join('|')==='Dumbbells|Flat bench'));
    // Duplicate name refused
    await click('.nx-gyms-new');await wait(400);await type('input[aria-label="New gym name"]','garage');await clickText('.nx-btn','Create gym');await wait(1500);
    ok('duplicate name refused',await p.evaluate(()=>[...document.querySelectorAll('.nx-gyms-switch .nx-chip')].filter(e=>/garage/i.test(e.textContent)).length===1));
    await p.evaluate(()=>document.querySelector('[aria-label="Close"],.nx-sheet-close')?.click());await wait(300);
    // Make Hotel default, then archive Garage
    await click('.nx-switch');await wait(2500);
    ok('hotel default',await p.evaluate(()=>document.querySelector('.nx-gyms-switch [aria-checked="true"]')?.innerText.includes('default')));
    await clickText('.nx-gyms-switch .nx-chip','Garage');await wait(800);
    await clickText('.nx-btn','Archive gym');await wait(400);
    ok('archive asks first',(await text()).includes('Archive Garage?'));
    await p.evaluate(()=>[...document.querySelectorAll('.nx-btn[data-danger]')].find(e=>e.textContent.includes('Archive gym'))?.click());await wait(3000);
    ok('garage archived',await p.evaluate(()=>![...document.querySelectorAll('.nx-gyms-switch .nx-chip')].some(e=>/garage/i.test(e.textContent))));
    // Default gym cannot be archived
    await clickText('.nx-btn','Archive gym');await wait(600);
    ok('default not archivable',!(await text()).includes('Archive Hotel?'));
    ok('no page errors',errs.length===0,errs.join(' | '));
    await p.screenshot({path:(process.env.OUT??'/tmp')+'/gyms-after.png'});
}finally{await b.close();server.close();}
for(const [n,v,d] of results)console.log((v?'PASS ':'FAIL ')+n+(d?' · '+d:''));
console.log(results.filter(r=>r[1]).length+'/'+results.length);
