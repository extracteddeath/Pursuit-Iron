// Run: node ui-next/tools/setup-check.mjs  (needs npm ci and Chrome; uses a fresh profile)
// First run in the real app, from source modules: pick the gym item by item,
// create a program, then read the saved program and gym back and check that
// every lift can be done in that gym.
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
import {EXERCISES} from '../../modules/next-engine/exercise-db.js';
import {gearAllows,GEAR_PRESETS} from '../models/gear.mjs';
const root=new URL('../../',import.meta.url).pathname,PORT=8779,OUT=process.env.OUT??'/tmp',WIDTH=Number(process.env.WIDTH??393);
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
    ok('first run opens',await until(/Start fresh/));await tap('^Start fresh');await tap('^Continue$');
    ok('gym step lists machines and attachments',await until(/What does it have/)&&/Leg extension/.test(await text())&&/Ankle strap/.test(await text()));
    ok('home preset',await tap('^Home gym'));
    ok('home starts with only its own items',(await gear()).sort().join()===[...GEAR_PRESETS.home].sort().join());
    ok('attachments hidden without a cable',!/Ankle strap/.test(await text()));
    for(const k of ['inclinebench','legcurl','cable'])await item(k);
    ok('asks for attachments',/Pick your cable attachments/.test(await text()));
    for(const k of ['attachment:rope','attachment:handle'])await item(k);
    ok('asks the weights of what is on',await p.evaluate(()=>['barbell','dumbbell','cable'].every(k=>document.querySelector('[data-gym-loads='+k+']'))&&!document.querySelector('[data-gym-loads=smith]')));
    await p.evaluate(()=>{const e=document.querySelector('input[name=db-max]');Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'60');e.dispatchEvent(new Event('input',{bubbles:true}));});
    let mine=await gear();await p.screenshot({path:OUT+'/setup-gym-'+WIDTH+'.png',fullPage:false});
    await p.evaluate(()=>document.querySelector('[data-gear-group="Cable attachments"]').scrollIntoView({block:'center'}));await wait(300);await p.screenshot({path:OUT+'/setup-cables-'+WIDTH+'.png'});
    ok('saves the gym',await tap('^Save gym and continue'));ok('moves on',await until(/About you/));
    // Back to change the saved gym: one attachment and one machine less.
    await tap('^Back$');await until(/What does it have/);
    ok('coming back keeps the weights',await p.$eval('input[name=db-max]',e=>e.value)==='60');
    for(const k of ['attachment:handle','legcurl'])await item(k);mine=await gear();
    await tap('^Save gym and continue');ok('saves the change',await until(/About you/),(await text()).match(/Your gym wasn.{60}/)?.[0]);
    await tap('^Skip for now');ok('summary counts items',await until(/8 equipment items/),(await text()).match(/.{30}equipment items.{20}/)?.[0]);
    await tap('^Build my program');ok('builder uses the saved gym',await until(/Training gym · Home gym/),(await text()).match(/Training gym · [^›]{0,40}/)?.[0]);
    // Through the steps with their defaults, then review and create.
    for(let i=0;i<12;i++){if(/Create (program|plan|cycle)|Create$/i.test(await text())&&await p.evaluate(()=>[...document.querySelectorAll('button')].some(e=>/^Create/i.test(e.innerText.trim())&&!e.disabled)))break;
        const t=await tap('^(Next|Continue|Review)');if(process.env.V)console.log('step',t,(await text()).slice(0,120));await wait(2500);}
    await until(/Create/,60000);
    let made=null;for(let i=0;i<30&&!made;i++){const t=await tap('^Create');if(process.env.V)console.log('create',t);await wait(3000);
        made=await p.evaluate(()=>new Promise(res=>{const q=indexedDB.open('pursuit-iron-rewrite-workspace-v1');q.onerror=()=>res(null);q.onsuccess=()=>{const d=q.result,g=d.transaction('workspace').objectStore('workspace').get('current');g.onsuccess=()=>{d.close();const w=JSON.parse(g.result??'{}').workspace;res(w?.plans?.length?{gym:w.gymRegistry,plan:w.plans[0]}:null);};};}));}
    ok('program created',!!made,made?'':(await text()).slice(0,400));
    if(made){
        const g=made.gym.gyms.find(x=>x.id===made.gym.defaultGymId);
        ok('gym saved as default with its list',g?.label==='Home gym'&&mine.every(k=>g.equipment.includes(k))&&!g.equipment.includes('legcurl')&&g.stocks.some(x=>x.inventory.maximum===60));
        const ids=[...new Set(made.plan.weeks.flatMap(w=>w.sessions.flatMap(s=>s.exercises.map(e=>e.exerciseId))))];
        const bad=ids.filter(id=>!gearAllows(EXERCISES.find(e=>e.id===id),mine));
        ok('every lift can be done in this gym',ids.length>10&&!bad.length,ids.length+' lifts'+(bad.length?' · not possible: '+bad.join(', '):''));
        console.log('lifts: '+ids.join(', '));
    }
    // The gym is asked for once: not in the next program, nor if setup opens again.
    const list=()=>p.evaluate(()=>document.querySelectorAll('[data-gear]').length),go=(r,q={})=>p.evaluate((r,q)=>globalThis.__nx.go(r,q),r,q);
    await go('Main');await wait(1500);await go('Builder',{fresh:'1'});
    ok('the next program names the gym and asks nothing',await until(/Training gym · Home gym/)&&await list()===0);await p.screenshot({path:OUT+'/setup-next-'+WIDTH+'.png'});
    await go('Onboarding');await until(/Start fresh|Resume saved/);await wait(2000);const again=await tap('^Continue$');
    ok('setup again skips the saved gym',await until(/About you|Now, your program|Training gym/,10000)&&!/What does it have/.test(await text()),again);
    // Without setup, the first program asks once and keeps the answer.
    const c=await b.createBrowserContext(),q=await c.newPage();q.on('pageerror',e=>errs.push(String(e).slice(0,200)));await q.setBypassServiceWorker(true);await q.setViewport({width:WIDTH,height:852,isMobile:WIDTH<840,hasTouch:true});
    await q.goto('http://127.0.0.1:'+PORT+'/');
    const qt=()=>q.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')).catch(()=>''),qu=async re=>{for(let i=0;i<60;i++){if(re.test(await qt()))return true;await wait(500);}return false;},qg=()=>q.evaluate(()=>globalThis.__nx.go('Builder',{fresh:'1'})),ql=()=>q.evaluate(()=>document.querySelectorAll('[data-gear]').length);
    await qu(/Start fresh/);await qg();ok('a first program without a gym asks for it',await qu(/Set up your gym once/)&&await ql()>20);
    await q.evaluate(()=>[...document.querySelectorAll('button')].find(e=>/^Next/.test(e.innerText.trim())).click());ok('and moves on',await qu(/2 of 6/),(await qt()).slice(0,160));
    await q.evaluate(()=>globalThis.__nx.go('Plan'));await wait(1500);await qg();ok('the one after does not',await qu(/Training gym · My gym/)&&await ql()===0,(await qt()).match(/Training gym.{40}/)?.[0]);
    ok('no page errors',!errs.length,errs.join(' | '));
    await p.screenshot({path:OUT+'/setup-done-'+WIDTH+'.png'});
}finally{await b.close();server.close();}
console.log(results.filter(r=>r[1]).length+'/'+results.length);process.exitCode=results.every(r=>r[1])?0:1;
