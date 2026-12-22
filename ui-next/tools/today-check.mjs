// Run: node ui-next/tools/today-check.mjs  (needs npm ci and Chrome; uses a fresh profile)
// Today before, during and after a workout: its times, the preview, a shorter
// start, the workout under way, discarding it, and Coach's mode and rules.
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname,PORT=8782,OUT=process.env.OUT??'/tmp',WIDTH=Number(process.env.WIDTH??393);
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

    const shot=n=>p.screenshot({path:OUT+'/td-'+n+'-'+WIDTH+'.png'}),go=r=>p.evaluate(r=>globalThis.__nx.go(r),r);
    await go('Main');ok('times on Today',await until(/~\d+ min · Done around/),(await text()).slice(0,500));await wait(800);await shot('start');
    ok('coach says who drives',/Coach · (Guided|Auto)/.test(await text()));
    const fill=await p.evaluate(()=>{const c=document.querySelector('.nx-hero .in').getBoundingClientRect(),a=document.querySelector('.nx-hero .acts'),k=[...a.children].map(e=>e.getBoundingClientRect());return [Math.round(c.width),Math.round(k.at(-1).right-k[0].left)];});ok('buttons fill the card',Math.abs(fill[0]-fill[1])<2,fill.join('/'));
    await tap('^Preview$');ok('shorter versions',await until(/30 min \d+ sets/),(await text()).match(/TIME AVAILABLE.{120}/i)?.[0]);await wait(400);await shot('preview');
    await tap('^30 min');await shot('preview30');ok('30 minutes',/Start 30-minute workout/.test(await text()));
    const full=+(await text()).match(/(\d+) working sets · ~/)?.[1];
    await p.keyboard.press('Escape');await wait(400);await p.evaluate(()=>document.querySelector('[aria-label="Shorter workout"]').click());ok('arrow offers lengths',await until(/Start 30 min \d+ sets/));await shot('shorter');
    await tap('^Start 30 min');ok('workout opens',await p.waitForFunction(()=>document.querySelector('.nx').dataset.route==='Workout',{timeout:30000}).then(()=>1,()=>0));await wait(2500);
    const n=await p.evaluate(async()=>{const s=await globalThis.__nx.session.read();return s.view.activeWorkout?.rows.filter(r=>r.kind==='working'&&r.status==='pending').length;});ok('it is the shorter one',n>0&&n<full,n+' of '+full);
    // Log one set through the engine, then look at Today.
    const ev=await p.evaluate(async()=>{const S=globalThis.__nx.session;let s=await S.read(),a=s.view.activeWorkout;const r=a.rows.find(r=>r.kind==='working'&&r.status==='pending');
        const x=await S.event({workspaceRevision:s.workspaceRevision,workoutRevision:a.revision,type:'complete',rowId:r.id,actual:{...r.target,load:100,reps:8,rir:2,pain:false}}).catch(e=>({e:String(e)})),q=null;
        await globalThis.__nx.refresh();return JSON.stringify([q?.reason??q?.status??q,x?.reason??x?.status??x]);});console.log('events',ev);
    await go('Main');await until(/working sets logged/);await wait(1500);await shot('progress');
    const t=await text();ok('one set counted',/1 of 8 working sets/.test(t)&&/1 of 8 sets done/.test(t)&&/Left out today/.test(t));ok('workout under way fills Today',/Session outline · [1-9]/.test(t)&&/of \d+ sets done/.test(t)&&/Resume/.test(t),t.slice(0,600));
    await tap('^Preview$');await wait(500);await shot('preview-progress');await p.keyboard.press('Escape');await wait(400);
    await p.evaluate(()=>document.querySelector('[aria-label="Workout options"]').click());await wait(400);await shot('menu');
    await tap('^Discard workout');await shot('discard');await tap('^Discard$');
    ok('back to the next workout',await until(/~\d+ min · Done around/,20000));ok('nothing left',await p.evaluate(async()=>!(await globalThis.__nx.session.read()).view.activeWorkout));
    await go('Coach');await until(/How Coach decides/,20000);await wait(6500);await shot('coach');ok('coach rules',/How Coach decides/.test(await text()));
    await p.evaluate(()=>[...document.querySelectorAll('h3')].find(e=>/How Coach/.test(e.innerText))?.scrollIntoView());await wait(400);await shot('coach2');
    ok('no page errors',!errs.length,errs.join(' | '));
}catch(e){console.log('ERR',e);process.exitCode=1;}finally{await b.close();server.close();}
console.log(results.filter(r=>r[1]).length+'/'+results.length);if(!results.every(r=>r[1]))process.exitCode=1;