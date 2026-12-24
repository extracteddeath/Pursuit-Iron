// Builds a program by hand in Chrome from source, trains a day, then edits
// the program and saves a new version. node ui-next/tools/hand-program-check.mjs [screenshot dir]
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const puppeteer=createRequire(import.meta.url)('puppeteer-core'),root=fileURLToPath(new URL('../../',import.meta.url)),shots=process.argv[2];
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://x').pathname;if(u==='/modules/bundle/main.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import '/modules/main.js';");}
    const b=await readFile(join(root,decodeURIComponent(u==='/'?'/index.html':u)));res.writeHead(200,{'Content-Type':types[extname(u==='/'?'.html':u)]??(u==='/'?'text/html':'application/octet-stream')});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}),wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
    const p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,300)));await p.setBypassServiceWorker(true);await p.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    await p.goto('http://127.0.0.1:'+server.address().port+'/');
    const text=()=>p.evaluate(()=>document.body?.innerText.replace(/\s+/g,' ')??'').catch(()=>'');
    const until=async(re,s=60)=>{for(let i=0;i<s*4;i++){if(re.test(await text()))return;await wait(250);}throw Error('never saw '+re+' in: '+(await text()).slice(0,700));};
    const tap=async sel=>{const ok=await p.evaluate(s=>{const e=s.startsWith('=')?[...document.querySelectorAll('button,[role=button],a')].filter(x=>!x.disabled&&x.offsetParent).find(x=>new RegExp(s.slice(1)).test(x.innerText.trim())):document.querySelector(s);if(!e||e.disabled)return false;e.scrollIntoView({block:'center'});e.click();return true;},sel);
        assert.ok(ok,'could not tap '+sel+' in: '+(await text()).slice(0,500));await wait(90);};
    const type=async(sel,t)=>{await p.$eval(sel,e=>{e.focus();e.select?.();});await p.keyboard.press('Backspace');await p.type(sel,t);await wait(60);};
    const shot=async n=>{if(shots)await p.screenshot({path:join(shots,n+'.png')});};
    const step=async(name,n)=>{for(let i=0;i<Math.abs(n);i++)await tap('[data-step='+name+'] button[aria-label^='+(n<0?'Less':'More')+']');};
    await until(/Start fresh/);await p.evaluate(()=>globalThis.__nx.go('Builder',{fresh:'1'}));await until(/Build by hand/);await shot('1-builder');
    await tap('[data-builder-hand]');await until(/Program name|Add exercises/);
    await tap('[data-hand-save]');await until(/Give the program a name/);await until(/has no exercises yet/);await shot('2-empty');
    await type('[data-hand-name]','SekuFit');
    const DAYS=[['Upper',['barbell_bench','lat-pulldown','pec-deck']],['Lower',['back_squat','seated_leg_curl','leg_extension']]];
    for(const [k,[label,lifts]] of DAYS.entries()){
        if(k)await tap('[data-hand-add-day]');
        await type('[data-hand-day-name]',label);await tap('[data-hand-add]');await until(/Search exercises|Only what|All/);
        for(const id of lifts){await type('[data-hand-search]',id.replace(/[_-]/g,' '));await tap('[data-hand-pick="'+id+'"]');}
        if(!k)await shot('3-picker');await tap('=^Done$');
    }
    await tap('[data-hand-lift=back_squat]');await step('sets',1);await step('lo',-3);await step('hi',-5);await step('rir',-1);await shot('4-lift');assert.doesNotMatch(await text(),/Superset with/);await tap('=^Done$');
    await tap('[data-hand-lift=seated_leg_curl]');await tap('[data-toggle=superset]');await tap('=^Done$');await until(/Superset with the next/);
    await shot('5-day');await tap('[data-step=weeks] button[aria-label^=Less]');
    // Leaving and coming back keeps the draft.
    await p.evaluate(()=>globalThis.__nx.go('back'));await wait(400);await p.evaluate(()=>globalThis.__nx.go('HandProgram'));await until(/Picked up where you left off/);
    await tap('[data-hand-save]');await until(/SekuFit is saved/,90);await shot('6-plan');
    const plan=()=>p.evaluate(()=>{const v=globalThis.__nx.screen.view.plan;return {id:v.id,weeks:v.weeks.length,days:v.weeks[0].sessions.map(s=>s.label+': '+s.exercises.map(e=>e.exerciseId+' '+e.sets+'x'+e.prescription.reps.join('-')+'@'+e.prescription.rir).join(', '))};});
    const one=await plan();console.log(one);assert.equal(one.weeks,8);assert.equal(one.days.length,2);
    // Edit everything, from the program menu.
    await tap('=^Edit program$');await tap('[data-rewrite]');await until(/Change anything/);await until(/Save new version/);await shot('7-edit');
    await tap('[data-hand-lift=pec-deck]');await tap('[data-hand-remove]');await tap('[data-hand-lift=lat-pulldown]');await tap('[data-hand-replace]');
    await type('[data-hand-search]','lat pulldown');await tap('[data-hand-pick=wide-pulldown]');await tap('=^Done$');
    await tap('[data-hand-save]');for(let i=0;i<200&&(await plan()).id===one.id;i++)await wait(250);await wait(600);
    const two=await plan();console.log(two);assert.notEqual(two.id,one.id);assert.match(two.days[0],/wide-pulldown/);assert.doesNotMatch(two.days[0],/pec-deck/);
    const lib=await p.evaluate(()=>({live:globalThis.__nx.screen.library.map(x=>x.name),old:(globalThis.__nx.screen.archivedLibrary??[]).map(x=>x.name)}));console.log(lib);assert.deepEqual(lib,{live:['SekuFit'],old:['SekuFit']});
    await p.evaluate(()=>globalThis.__nx.go('Workout'));await until(/Barbell Bench Press/);await wait(1500);await shot('8-workout');
    assert.deepEqual(errs,[]);console.log('hand program: built, kept, saved, edited, started');
}finally{await b.close();server.close();}
