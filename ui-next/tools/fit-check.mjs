// Run: node ui-next/tools/fit-check.mjs  (needs npm ci and Chrome; uses a fresh profile)
// The gym changes after a program is made: Gyms and Today say which exercises
// no longer fit, one screen rebuilds the program, and the old one is kept.
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {gearAllows} from '../models/gear.mjs';
const root=new URL('../../',import.meta.url).pathname,PORT=8781,OUT=process.env.OUT??'/tmp',WIDTH=Number(process.env.WIDTH??393);
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://x').pathname;
    if(u==='/modules/bundle/main.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import '/modules/main.js';");}
    const p=join(root,decodeURIComponent(u==='/'?'/index.html':u));const b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(PORT,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']});
const results=[],ok=(n,v,d='')=>{results.push([n,!!v]);console.log((v?'PASS ':'FAIL ')+n+(d?' · '+d:''));},wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
    const p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,200)));await p.setBypassServiceWorker(true);
    await p.setViewport({width:WIDTH,height:852,isMobile:WIDTH<840,hasTouch:true});
    await p.goto('http://127.0.0.1:'+PORT+'/');
    const text=()=>p.evaluate(()=>document.body?.innerText.replace(/\s+/g,' ')??'').catch(()=>'');
    const until=async(re,ms=60000)=>{for(let t=0;t<ms;t+=500){if(re.test(await text()))return true;await wait(500);}return false;};
    const tap=async re=>{const r=await p.evaluate(src=>{const e=[...document.querySelectorAll('button,a,[role=button],[role=radio]')].filter(x=>!x.disabled).find(x=>new RegExp(src,'i').test(x.innerText.trim()));e?.click();return e?.innerText.replace(/\s+/g,' ').slice(0,60)??null;},re);await wait(700);return r;};
    const gear=()=>p.evaluate(()=>[...document.querySelectorAll('[data-gear][aria-pressed="true"]')].map(e=>e.dataset.gear));
    const item=async k=>{await p.evaluate(k=>document.querySelector('[data-gear="'+k+'"]').click(),k);await wait(150);};
    const saved=()=>p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');q.onsuccess=()=>{const d=q.result,g=d.transaction('workspace').objectStore('workspace').get('current');g.onsuccess=()=>{d.close();res(JSON.parse(g.result).workspace);};};}));
    const untilSaved=async n=>{for(let i=0;i<40;i++){const w=await saved();if(w.plans?.length>=n)return w;await wait(1500);}return saved();};
    await until(/Start fresh/);await tap('^Start fresh');await tap('^Continue$');await until(/What does it have/);await tap('^Home gym');
    for(const k of ['inclinebench','cable','attachment:rope','attachment:handle'])await item(k);
    await tap('^Save gym and continue');await until(/About you/);await tap('^Skip for now');await until(/equipment items/);await tap('^Build my program');
    for(let i=0;i<8&&!/Create program/.test(await text());i++){await tap('^(Next|Continue|Review)');await wait(2500);}
    await until(/Create program/);await wait(3000);await tap('^Create program');const first=await untilSaved(1);ok('program made',first.plans?.length===1);
    await p.evaluate(()=>globalThis.__nx.go('Main'));await wait(4000);ok('no notice while it fits',!/equipment Home gym doesn/.test(await text()));
    await p.evaluate(()=>globalThis.__nx.go('Gyms'));await until(/GYM PROFILE/);
    for(const t of ['Adjustable cable','Adjustable / incline']){await p.evaluate(t=>[...document.querySelectorAll('.nx-gyms-eq')].find(e=>e.textContent.includes(t)).click(),t);await wait(3500);}
    ok('Gyms says what no longer fits',await until(/exercises need equipment Home gym doesn/,15000),(await text()).match(/\d+ exercises? needs? equipment[^.]{0,120}/)?.[0]);
    await p.screenshot({path:OUT+'/fit-gyms-'+WIDTH+'.png'});
    await p.evaluate(()=>globalThis.__nx.go('Main'));ok('Today says it too',await until(/exercises need equipment Home gym doesn/,15000));await p.screenshot({path:OUT+'/fit-today-'+WIDTH+'.png'});
    await tap('^Fix my program');ok('lists the exercises',await until(/Rebuild for Home gym/));await p.screenshot({path:OUT+'/fit-list-'+WIDTH+'.png'});
    await tap('^Rebuild for Home gym');ok('shows the new week',await until(/Ready: /,90000),(await text()).match(/Ready: .{40}/)?.[0]);await wait(500);
    ok('nothing saved before you accept',(await saved()).plans.length===1);
    await p.evaluate(()=>document.querySelector('[data-gym-fit-review]').scrollIntoView());await wait(300);await p.screenshot({path:OUT+'/fit-review-'+WIDTH+'.png'});
    await tap('^Use this program');const w=await untilSaved(2);await until(/Rebuilt for Home gym/,10000);
    const now=w.plans.find(x=>x.id===w.selectedTrainingPlanId),g=w.gymRegistry.gyms.find(x=>x.id===w.gymRegistry.defaultGymId).equipment;
    const ids=[...new Set(now.weeks.flatMap(k=>k.sessions.flatMap(d=>d.exercises.map(e=>e.exerciseId))))],bad=ids.filter(id=>!gearAllows(EXERCISES.find(e=>e.id===id),g));
    ok('the old program is kept',w.plans.length===2&&now.id!==first.plans[0].id);
    ok('every exercise fits now',ids.length>10&&!bad.length,ids.length+' exercises'+(bad.length?' · '+bad.join(', '):''));
    ok('same split, days and time',['split','days','minutes'].every(k=>now.preferences[k]===first.plans[0].preferences[k])&&now.weeks.length===first.plans[0].weeks.length);
    await p.evaluate(()=>globalThis.__nx.go('Main'));await wait(4500);ok('the notice is gone',!/equipment Home gym doesn/.test(await text()));
    ok('no page errors',!errs.length,errs.join(' | '));
    await p.screenshot({path:OUT+'/fit-done-'+WIDTH+'.png'});
}finally{await b.close();server.close();}
console.log(results.filter(r=>r[1]).length+'/'+results.length);process.exitCode=results.every(r=>r[1])?0:1;
