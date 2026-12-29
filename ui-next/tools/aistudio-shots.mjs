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
    const load=async mode=>{await p.goto('http://127.0.0.1:8783/ui-next/dev.html?today=2026-12-14&theme=ember&mode='+mode);
        await p.waitForFunction(()=>document.documentElement.dataset.devReady==='1'||document.body.textContent.includes('DEV BOOT FAILED'),{timeout:240000,polling:500});};
    await load('dark');
    const text=()=>p.evaluate(()=>document.body.innerText.replace(/\s+/g,' ')),shot=async n=>{await p.evaluate(()=>document.fonts.ready);await wait(500);await p.screenshot({path:join(OUT,n+'.png')});console.log('shot '+n,errs.length?'ERRORS '+errs.splice(0).join(' | '):'');};
    const until=async(sel,ms=60000)=>p.waitForSelector(sel,{timeout:ms}).then(()=>true,()=>false);
    const click=async sel=>{if(!await until(sel)){ok('find '+sel,false,await text());return false;}await p.$eval(sel,e=>{e.scrollIntoView({block:'center'});e.click();});await wait(500);return true;};
    const go=async r=>{await p.evaluate(r=>globalThis.__nx.go(r),r);await wait(1500);};
    const gone=sel=>p.waitForFunction(s=>!document.querySelector(s),{timeout:60000},sel).then(()=>1,()=>0);
    const toText=async re=>{for(let i=0;i<120;i++){if(re.test(await text()))return true;await wait(500);}return false;};
    // Swap from Today
    await go('Main');await until('[data-today-swap]');await wait(3000);
    await p.$eval('.nx-outline',e=>e.scrollIntoView({block:'start'}));await shot('today');
    const name=await p.$eval('[data-today-swap]',e=>e.closest('.it').querySelector('.name').textContent);
    await click('[data-today-swap]');await until('[data-today-swap-to]');await shot('today-swap');
    const to=await p.$eval('[data-today-swap-to]',e=>e.querySelector('.t').textContent);
    await click('[data-today-swap-to]');ok('swapped',await toText(/for this workout only/),name+' → '+to);await wait(1500);await shot('today-swapped');
    ok('Today shows it',await p.$$eval('.nx-outline .it .name',(e,t)=>e.some(x=>x.textContent===t),to));
    await p.evaluate(()=>[...document.querySelectorAll('button')].find(b=>b.textContent.trim()==='Preview').click());await wait(1500);await shot('preview');
    ok('preview shows it',(await text()).includes(to));await p.keyboard.press('Escape');await wait(400);
    const undo=await p.evaluate(()=>{const b=[...document.querySelectorAll('.nx-snack button')].find(b=>b.textContent==='Undo');b?.click();return !!b;});
    ok('undo',undo&&await toText(/ is back/));await shot('today-undone');
    // Weekly sets by muscle
    await go('ProgramEditor');await wait(2500);await shot('editor');
    await click('[data-week-muscle="triceps"]');await wait(800);await shot('editor-muscle');
    const plus=await p.evaluate(()=>{const b=[...document.querySelectorAll('.nx-ed-msets button')].find(b=>b.textContent==='+'&&!b.disabled);b?.click();return !!b;});ok('a set can go up',plus);
    await wait(400);await shot('editor-muscle-changed');
    await click('[data-muscle-save]');await p.waitForFunction(()=>!/Checking the program/.test(document.body.innerText),{timeout:120000});await wait(1500);await shot('editor-muscle-saved');
    ok('change is in the draft',/1 change/.test(await text()),(await text()).slice(-500));
    await click('[data-term="weekly_range"]');await shot('term');await p.keyboard.press('Escape');await wait(300);
    // Terms
    await load('dark');await go('TrainingTerms');await shot('terms');
    // Backups
    await go('Data');await until('[data-auto-copy]',150000);await shot('data');
    if(await click('[data-auto-copy]')){await until('[data-copy-restore]');await shot('data-restore');await click('[data-copy-restore]');ok('restored',await toText(/Restored /),(await text()).slice(-600));await shot('data-restored');}
    // The bar and a sheet over busy content, both modes
    for(const mode of ['dark','light']){await load(mode);await go('Main');await wait(3500);await p.evaluate(()=>[...document.querySelectorAll('.nx *')].filter(e=>e.scrollHeight>e.clientHeight+200&&/auto|scroll/.test(getComputedStyle(e).overflowY))[0]?.scrollTo(0,560));await shot('bar-'+mode);
        await p.evaluate(()=>[...document.querySelectorAll('[data-today-swap]')].at(-3)?.click());await wait(2500);await shot('sheet-'+mode);await p.keyboard.press('Escape');
        await go('Progress');await wait(3000);await p.evaluate(()=>[...document.querySelectorAll('.nx *')].filter(e=>e.scrollHeight>e.clientHeight+200&&/auto|scroll/.test(getComputedStyle(e).overflowY))[0]?.scrollTo(0,420));await shot('progress-'+mode);}
}catch(e){bad++;console.log('CRASH',e.stack);}finally{await b.close();server.close();}
process.exit(bad?1:0);
