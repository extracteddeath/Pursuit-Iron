import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';import {extname,join} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=new URL('../../',import.meta.url).pathname,OUT=process.env.OUT??'/tmp';
const types={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.svg':'image/svg+xml'};
const server=createServer(async(req,res)=>{try{const p=join(root,decodeURIComponent(new URL(req.url,'http://x').pathname)),b=await readFile(p);res.writeHead(200,{'Content-Type':types[extname(p)]??'application/octet-stream'});res.end(b);}catch{res.writeHead(404);res.end();}});
await new Promise(r=>server.listen(8783,'127.0.0.1',r));
const b=await puppeteer.launch({executablePath:'/usr/bin/google-chrome',headless:true,protocolTimeout:0,args:['--no-sandbox','--disable-dev-shm-usage']});
const ALL=['Chest','Lats','Upper back','Lower back','Traps','Front delts','Side delts','Rear delts','Biceps','Brachialis','Triceps','Forearms','Abs','Obliques','Serratus','Quads','Hamstrings','Glutes','Adductors','Abductors','Calves','Tibialis','Neck'];
let bad=0;const ok=(n,v,d='')=>{if(!v)bad++;console.log((v?'PASS ':'FAIL ')+n+(d?' · '+String(d).slice(0,500):''));},wait=ms=>new Promise(r=>setTimeout(r,ms));
try{
    const p=await b.newPage(),errs=[];p.on('pageerror',e=>errs.push(String(e.stack).slice(0,500)));p.on('console',m=>{if(m.type()==='error')errs.push(m.text().slice(0,300));});
    const size=h=>p.setViewport({width:393,height:h,deviceScaleFactor:2,isMobile:true,hasTouch:true});await size(852);
    const load=async q=>{await p.goto('http://127.0.0.1:8783/ui-next/dev.html?today=2026-12-14&theme=ember&mode=dark'+q);
        await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1'||document.body.textContent.includes('DEV BOOT FAILED'),{timeout:300000,polling:500});};
    const text=()=>p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')),shot=async n=>{await p.evaluate(()=>document.fonts.ready);await wait(500);await p.screenshot({path:join(OUT,n+'.png')});console.log('shot '+n,errs.length?'ERRORS '+errs.splice(0).join(' | '):'');};
    const until=async(sel,ms=60000)=>p.waitForSelector(sel,{timeout:ms}).then(()=>true,()=>false);
    const click=async sel=>{if(!await until(sel)){ok('find '+sel,false,await text());return false;}await p.$eval(sel,e=>{e.scrollIntoView({block:'center'});e.click();});await wait(500);return true;};
    const press=t=>p.evaluate(t=>{const x=[...document.querySelectorAll('button')].find(b=>b.textContent.trim()===t);x?.click();return !!x;},t);
    const go=async(r,q)=>{await p.evaluate((r,q)=>globalThis.__nx.go(r,q),r,q);await wait(2500);};
    const every=async n=>{const t=await text(),miss=ALL.filter(m=>!t.toLowerCase().includes(m.toLowerCase()));ok(n+' lists all '+ALL.length,!miss.length,'missing '+miss.join(', '));};
    await load('&history=5');await size(2100);
    await go('Plan');await every('Plan');await shot('plan');
    await go('ProgramDetail');await press('Muscles');await wait(500);await every('Program detail');await shot('detail');
    await go('ProgramEditor');await wait(2000);await every('Edit program');await size(852);
    await click('[data-week-muscle="obliques"]');await wait(800);await shot('editor-obliques');await p.keyboard.press('Escape');await size(2100);
    await go('Progress');await wait(3000);await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>/^Volume/.test(b.textContent.trim()))?.click());await wait(3000);await every('Muscle map');await size(2400);await shot('map');
    
    await go('Recap');await wait(3000);await every('Recap');await shot('recap');
    await go('BlockCompare');await wait(1500);await shot('compare');console.log('compare',(await text()).slice(0,300));
    await size(852);await go('Exercises');await wait(2500);await shot('exercises');
    await go('Exercises',{exerciseId:'cable-woodchop'});await wait(1500);await shot('woodchopper');
    // Builder: the focus step and the review.
    await p.evaluate(async()=>{const m=await import('/ui-next/models/builder-draft.mjs');m.builderDraft.state={step:4,kind:0,goal:0,exp:1,days:4,len:60,split:'upper_lower',splitPicked:true,mus:{obliques:1},review:null,msg:''};});
    await size(1700);await go('Builder');await wait(1500);await shot('builder-focus');{const t=await text();ok('focus choices',['Abs','Obliques','Serratus'].every(x=>t.includes(x)),t.slice(0,600));}
    await press('Next');await wait(2000);for(let i=0;i<120&&!/Sets by muscle/.test(await text());i++)await wait(1000);await size(3200);await wait(800);await every('Builder review');await shot('builder-review');{const t=await text();ok('the focus has its own lift',/[Ww]oodchop/.test(t)&&/[Cc]runch/.test(t),(t.match(/[^·]{0,40}([Ww]oodchop|[Cc]runch)[^·]{0,30}/g)??[]).slice(0,3).join(' / '));}
    // A lift swapped from Today, then the workout opened: the same lift on each screen.
    await load('&history=2');await size(852);await go('Main');await wait(3000);
    await press('Preview');await until('[data-today-swap]');await wait(1000);
    const from=await p.$eval('[data-today-swap]',e=>e.closest('[role=listitem]').querySelector('.name').textContent);
    await click('[data-today-swap]');await until('[data-today-swap-to]');const to=await p.$eval('[data-today-swap-to]',e=>e.querySelector('.t').textContent);await click('[data-today-swap-to]');
    for(let i=0;i<60&&!/for this workout only/.test(await text());i++)await wait(500);console.log('swapped',from,'→',to);
    await wait(800);await p.keyboard.press('Escape');await size(1500);
    const lists=async(n,r,want=to)=>{await go(r);await wait(1500);ok(n+' has the swapped lift',(await text()).includes(want),(await text()).slice(0,400));};
    await lists('Today','Main');await lists('Plan','Plan');await shot('swap-plan-before');
    await go('ProgramEditor');await wait(1500);console.log('editor says',/Your next workout has [^.]{0,60} instead/.exec(await text())?.[0]);
    await size(852);await go('Main');await wait(1500);await press('Preview');await wait(2000);await p.evaluate(()=>[...document.querySelectorAll('.nx-sheet button')].find(b=>b.textContent.trim()==='Start workout')?.click());await wait(5000);await shot('swap-workout');
    ok('workout has it',(await text()).includes(to));await size(1500);await lists('Plan, workout open','Plan');await shot('swap-plan-open');await size(2100);
    await go('Progress');await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>/^Volume/.test(b.textContent.trim()))?.click());await wait(2000);
}catch(e){bad++;console.log('CRASH',e.stack);}finally{await b.close();server.close();}
process.exit(bad?1:0);
