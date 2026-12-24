// Your programs in Chrome from source: the short Plan menu, switching, archiving,
// deleting (the current one too), undo. node ui-next/tools/programs-check.mjs [screenshot dir]
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';import {createRequire} from 'node:module';import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
const puppeteer=createRequire(import.meta.url)('puppeteer-core'),root=fileURLToPath(new URL('../../',import.meta.url)),shots=process.argv[2];
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2'};
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://x').pathname;if(u==='/modules/bundle/main.js'){res.writeHead(200,{'Content-Type':'text/javascript'});return res.end("import '/modules/main.js';");}
    const b=await readFile(join(root,decodeURIComponent(u==='/'?'/index.html':u)));res.writeHead(200,{'Content-Type':u==='/'?'text/html':types[extname(u)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:process.env.CHROME??'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage','--disable-gpu']}),wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
    const p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e).slice(0,300)));p.on('console',m=>{if(m.type()==='error'&&!/404|Failed to load/.test(m.text()))errs.push(m.text().slice(0,200));});
    await p.setBypassServiceWorker(true);await p.setViewport({width:393,height:852,isMobile:true,hasTouch:true});await p.goto('http://127.0.0.1:'+server.address().port+'/');
    const text=()=>p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')),until=async re=>{for(let i=0;i<160;i++){if(re.test(await text()))return;await wait(250);}throw Error('never saw '+re+' in '+(await text()).slice(0,600));};
    const tap=async sel=>{const ok=await p.evaluate(s=>{const e=s.startsWith('=')?[...document.querySelectorAll('button,a,[role=button]')].filter(x=>!x.disabled&&x.offsetParent).find(x=>new RegExp(s.slice(1)).test((x.innerText.trim()||x.getAttribute('aria-label')||''))):document.querySelector(s);if(!e||e.disabled)return false;e.scrollIntoView({block:'center'});e.click();return true;},sel);assert.ok(ok,'could not tap '+sel+' in '+(await text()).slice(0,500));await wait(350);};
    const shot=async n=>{if(shots)await p.screenshot({path:join(shots,n+'.png')});};
    const state=()=>p.evaluate(()=>{const s=globalThis.__nx.screen;return {now:s.library.find(x=>x.id===s.selectedPlanId)?.name,saved:s.library.map(x=>x.name).sort(),old:(s.archivedLibrary??[]).map(x=>x.name)};});
    await until(/Start fresh/);
    for(const name of ['Alpha','Bravo','Charlie']){const r=await p.evaluate(async name=>{const m=await import('/rewrite-engine/hand-program.mjs');const l=exerciseId=>({exerciseId,sets:3,reps:[8,12],rir:2,rest:90,method:'double',withNext:false});
        const r=await m.saveHandProgram(globalThis.__nx.session,{name,goal:'size',weeks:4,deload:false,days:[{label:'A',lifts:[l('barbell_bench'),l('lat-pulldown')]}]},[]);await globalThis.__nx.refresh();return r.status;},name);assert.equal(r,'hand_program_saved');}
    await p.evaluate(()=>globalThis.__nx.go('Plan'));await until(/Edit program/);
    await tap('[aria-label^="Program actions"]');await until(/Create a program/);await shot('menu');
    const items=await p.evaluate(()=>[...document.querySelectorAll('[role=dialog] .nx-li .t')].map(a=>a.innerText));assert.deepEqual(items,['Your programs','Create a program','Program details','Update or restart']);
    // Create a program holds every way to make one.
    await tap('=^Create a program');await until(/Build by hand/);await shot('create');await tap('[data-builder-templates]');await until(/Templates/);
    await p.evaluate(()=>globalThis.__nx.go('Plan'));await until(/Edit program/);await tap('[aria-label^="Program actions"]');
    await tap('=^Your programs');await until(/Current · /);await shot('programs');assert.deepEqual(await state(),{now:'Charlie',saved:['Alpha','Bravo','Charlie'],old:[]});
    await tap('=^Alpha');await until(/Edit program/);await wait(400);assert.equal((await state()).now,'Alpha');
    const open=async()=>{await tap('[aria-label^="Program actions"]');await tap('=^Your programs');await until(/Templates/);};
    await open();await tap('[aria-label="Options for Bravo"]');await tap('[data-program-delete]');await shot('delete');await tap('[data-program-confirm=delete]');await until(/Bravo was deleted/);assert.deepEqual(await state(),{now:'Alpha',saved:['Alpha','Charlie'],old:[]});
    await tap('=^Undo$');await until(/Undone/);assert.deepEqual((await state()).saved,['Alpha','Bravo','Charlie']);
    await tap('[aria-label="Options for Bravo"]');await tap('=^Archive$');await tap('[data-program-confirm=archive]');await until(/Bravo was archived/);assert.deepEqual((await state()).old,['Bravo']);
    await tap('[aria-label="Options for Alpha"]');await tap('[data-program-delete]');await until(/switch to Charlie/);await tap('[data-program-confirm=delete]');await until(/Alpha was deleted/);
    assert.deepEqual(await state(),{now:'Charlie',saved:['Charlie'],old:['Bravo']});
    await tap('[aria-label="Options for Charlie"]');await until(/Your only program/);await shot('only');
    await tap('[data-programs-archived]');await tap('[aria-label="Options for Bravo"]');await tap('=^Restore$');await until(/Bravo is back/);assert.deepEqual((await state()).saved,['Bravo','Charlie']);
    await tap('=^Create a program$');await until(/Build by hand/);assert.deepEqual(errs,[]);console.log('programs: short menu, switched, archived, deleted, undone, restored');
}finally{await b.close();server.close();}
