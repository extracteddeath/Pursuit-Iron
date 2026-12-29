import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname,OUT=process.env.OUT??'/tmp';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname)),b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8783,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,args:['--no-sandbox','--disable-dev-shm-usage','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--enable-gpu-rasterization']});
let bad=0;const ok=(n,v,d='')=>{if(!v)bad++;console.log((v?'PASS ':'FAIL ')+n+(d?' · '+String(d).slice(0,400):''));},wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
    const p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e.stack).slice(0,500)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,300));});
    await p.setViewport({width:393,height:852,deviceScaleFactor:2,isMobile:true,hasTouch:true});
    const load=async(mode,fx='day2')=>{await p.goto('http://127.0.0.1:8783/ui-next/dev.html?'+(fx?'fixture='+fx:'today=2026-12-14')+'&theme=ember&mode='+mode);
        await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1'||document.body.textContent.includes('DEV BOOT FAILED'),{timeout:240000,polling:500});
        await p.evaluate(async()=>{const I=await import('/rewrite-engine/automatic-intent.mjs'),H=await import('/rewrite-engine/plan-helper.mjs');I.setPlanHelper(H.createPlanHelper());});};
    await load('dark');
    const text=()=>p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')),shot=async n=>{await p.evaluate(()=>document.fonts.ready);await wait(500);await p.screenshot({path:join(OUT,n+'.png')});console.log('shot '+n,errs.length?'ERRORS '+errs.splice(0).join(' | '):'');};
    const until=async(sel,ms=60000)=>p.waitForSelector(sel,{timeout:ms}).then(()=>true,()=>false);
    const click=async sel=>{if(!await until(sel)){ok('find '+sel,false,await text());return false;}await p.$eval(sel,e=>{e.scrollIntoView({block:'center'});e.click();});await wait(500);return true;};
    const go=async r=>{await p.evaluate(r=>globalThis.__nx.go(r),r);await wait(1500);};
    const gone=sel=>p.waitForFunction(s=>!document.querySelector(s),{timeout:60000},sel).then(()=>1,()=>0);
    const toText=async re=>{for(let i=0;i<120;i++){if(re.test(await text()))return true;await wait(500);}return false;};
    // Preview is the list whose lifts can be swapped, today only or in the program
    await go('Main');await wait(5000);await shot('today');ok('no swap buttons on Today',!await p.$('.nx-outline [data-today-swap]'));
    const preview=async()=>{await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Preview').click());await until('.nx-prev-list [data-today-swap]');await wait(1500);};
    await preview();await shot('preview');
    const place=()=>p.evaluate(()=>{const H=innerHeight,box=e=>{const q=e?.getBoundingClientRect();return q&&[Math.round(q.top),Math.round(q.bottom)];},sheet=document.querySelector('.nx-sheet'),start=[...(sheet?.querySelectorAll('button')??[])].find(b=>/^Start/.test(b.textContent.trim())),app=document.querySelector('.nx-snack:not(.nx-sheet>.nx-snack)'),own=sheet?.querySelector(':scope>.nx-snack');const st=box(sheet),strip=sheet&&parseFloat(getComputedStyle(sheet).borderBottomWidth);return {H,start:box(start),sheet:st,strip,app:box(app),own:box(own),scrolls:sheet&&sheet.scrollHeight>sheet.clientHeight+1};});
    {const q=await place();ok('Start in view',q.start&&q.start[1]<=q.H&&q.start[0]>0&&!q.scrolls,JSON.stringify(q));ok('main lifts say why',/Main lift, stays in your program/.test(await text()));}ok('hint',/Tap to swap a lift/.test(await text()),(await text()).slice(0,300));
    const name=await p.$eval('[data-today-swap]',e=>e.closest('[role=listitem]').querySelector('.name').textContent);
    await click('[data-today-swap]');await until('[data-today-swap-to]');await shot('swap-today-only');
    const to=await p.$eval('[data-today-swap-to]',e=>e.querySelector('.t').textContent);
    await click('[data-today-swap-to]');ok('swapped',await toText(/for this workout only/),name+' → '+to);await wait(1500);await shot('preview-swapped');{const q=await place();ok('message above Start',q.own&&!q.app&&q.own[1]<=q.start[0]&&q.start[1]<=q.H,JSON.stringify(q));}
    ok('preview shows it',(await text()).includes('In for '+name));
    const undo=()=>p.evaluate(()=>{const b=[...document.querySelectorAll('.nx-snack button')].find(b=>b.textContent==='Undo');b?.click();return !!b;});
    ok('undo',await undo()&&await toText(/ is back/));await wait(1000);
    const scope=()=>p.evaluate(()=>[...document.querySelectorAll('.nx-seg button')].find(b=>b.textContent==='Also update program').click());
    let took=null;
    for(let n=0;n<4&&!took;n++){
        if(!await p.$('[data-today-swap-to]')){await click('[data-today-swap]');await until('[data-today-swap-to]');await scope();await wait(400);if(!n)await shot('swap-program');}
        const pick=await p.evaluate(n=>{const x=document.querySelectorAll('[data-today-swap-to]')[n];x?.click();return x?.querySelector('.t').textContent;},n);if(!pick)break;
        await p.waitForFunction(()=>!/Swapping…/.test(document.body.innerText),{timeout:120000});await wait(1200);
        if(/ in your program, week/.test(await text()))took=pick;else await shot('swap-program-refused-'+n);
    }
    ok('program swap',took,(await text()).match(/[^.]* in your program, weeks? [\d–]+/)?.[0]);await wait(800);await shot('program-swapped');
    ok('program undo',await undo()&&await toText(/ is back/));await wait(1000);
    // The app's own message with a sheet open: a strip at the sheet's foot
    await click('[data-today-swap]');await until('[data-today-swap-to]');await click('[data-today-swap-to]');await toText(/for this workout only/);await wait(800);
    await p.keyboard.press('Escape');await wait(800);await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Preview').click());await wait(1500);await shot('message-over-sheet');
    {const q=await place();ok('message covers nothing',q.app&&q.app[0]>=q.sheet[1]-q.strip-1&&q.start[1]<=q.app[0],JSON.stringify(q));}
    await click('.nx-sheet [data-term]');await wait(600);await shot('message-over-terms');ok('undo there',await undo()&&await toText(/ is back/));await wait(500);await p.keyboard.press('Escape');await wait(600);if(!await p.$('.nx-prev-list'))await preview();
    // Start goes straight in, a swapped lift with it
    await click('[data-today-swap]');await until('[data-today-swap-to]');await click('[data-today-swap-to]');await toText(/for this workout only/);await wait(1000);
    await p.evaluate(()=>[...document.querySelectorAll('.nx-sheet button')].find(b=>b.textContent.trim()==='Start workout').click());
    await wait(4000);await shot('started');ok('straight in',/sets/.test(await text())&&!/Review before starting/.test(await text()),(await text()).slice(0,200));
    await load('dark');
    // Weekly sets by muscle
    await go('ProgramEditor');await wait(2500);await shot('editor');
    await click('[data-week-muscle="triceps"]');await wait(800);await shot('editor-muscle');
    const plus=await p.evaluate(()=>{const b=[...document.querySelectorAll('.nx-ed-msets button')].find(b=>b.textContent==='+'&&!b.disabled);b?.click();return !!b;});ok('a set can go up',plus);
    await wait(400);await shot('editor-muscle-changed');
    await click('[data-muscle-save]');await p.waitForFunction(()=>!/Checking the program/.test(document.body.innerText),{timeout:120000});await wait(1500);await shot('editor-muscle-saved');{const q=await place();ok('message covers nothing in the muscle sheet',q.app&&q.app[0]>=q.sheet[1]-q.strip-1&&q.app[1]<=q.H,JSON.stringify(q));}
    ok('change is in the draft',/not saved yet/.test(await text()),(await text()).slice(-500));
    await click('[data-term="weekly_range"]');await shot('term');await p.keyboard.press('Escape');await wait(300);
    // Terms
    await load('dark',null);await go('TrainingTerms');await shot('terms');
    // Backups
    await go('Data');await until('[data-auto-copy]',150000);await shot('data');
    if(await click('[data-auto-copy]')){await until('[data-copy-restore]');await shot('data-restore');await click('[data-copy-restore]');ok('restored',await toText(/Restored /),(await text()).slice(-600));await shot('data-restored');}
    // The one question Start can need, each kind (a sample of what the engine sends)
    await load('dark');await go('Main');await wait(1500);
    for(const ask of ['load','injury','waves','peak']){
        const r=await p.evaluate(async ask=>{const {createElement:h}=await import('react'),{createRoot}=await import('react-dom/client'),{StartAsk}=await import('/ui-next/screens/start-ask.js');
            document.querySelector('#ask')?.remove();const nx=document.querySelector('.nx'),box=nx.cloneNode(false);box.id='ask';box.style.cssText='position:fixed;inset:0;z-index:99;background:none';document.body.append(box);
            const screen=globalThis.__nx.screen,e=screen.view.nextSession.session.exercises[0],set={load:185,reps:8,rir:2},x={completedAt:Date.parse('2026-12-08'),sets:[set,set,set]};
            const need={load:{lift:{slotId:'a',name:'Back Squat',reps:[3,5],rir:2},unit:'lb'},injury:{screen,slotId:e.slotId,max:50,unit:'lb',opts:[50,45,40]},
                waves:{screen,reviews:[{slotId:e.slotId,identity:{exerciseId:e.exerciseId},unit:'lb',reason:'RESTORE_PRODUCTIVE_BOUNDARY_LOAD',productive:x,recovery:{sets:[{load:145,reps:8,rir:4}]},targets:[1,2,3].map(()=>({kind:'working',load:180,reps:6,rir:3}))}]},
                peak:{review:{event:{date:'2026-12-20'},daysUntilEvent:5,conflicts:[{kind:'EVENT_BEFORE_TAPER'}]}}}[ask];
            createRoot(box).render(h(StartAsk,{need:{ask,...need},busy:false,onAnswer(){},onClose(){}}));await new Promise(r=>setTimeout(r,600));return box.innerText.replace(/\s+/g,' ').slice(0,300);},ask).catch(e=>'ERR '+e.message);
        ok('ask '+ask,/Start workout/.test(r)&&!/undefined|NaN|ERR/.test(r),r);await shot('ask-'+ask);
    }
    await p.evaluate(()=>document.querySelector('#ask')?.remove());
    // The bar and a sheet over busy content, both modes
    for(const mode of ['dark','light']){await load(mode);await go('Main');await wait(3500);await p.evaluate(()=>[...document.querySelectorAll('.nx *')].filter(e=>e.scrollHeight>e.clientHeight+200&&/auto|scroll/.test(getComputedStyle(e).overflowY))[0]?.scrollTo(0,560));await shot('bar-'+mode);
        await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Preview').click());await wait(2500);await shot('sheet-'+mode);await p.keyboard.press('Escape');
        await go('Progress');await wait(3000);await p.evaluate(()=>[...document.querySelectorAll('.nx *')].filter(e=>e.scrollHeight>e.clientHeight+200&&/auto|scroll/.test(getComputedStyle(e).overflowY))[0]?.scrollTo(0,420));await shot('progress-'+mode);}
}catch(e){bad++;console.log('CRASH',e.stack);}finally{await b.close();server.close();}
process.exit(bad?1:0);
