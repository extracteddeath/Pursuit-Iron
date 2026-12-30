// Haiden (Dec 22): the AI Studio exercise info had good ideas. The workout
// logger's exercise sheet now has Overview (prescription, strength level,
// totals, warm-up calculator), Charts (e1RM / volume / rep ranges, best
// marks, best weight by rep count), History and About, all from the engine.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {resolve,relative,extname} from 'node:path';
import puppeteer from 'puppeteer-core';
const root=resolve('.');
const mime={'.html':'text/html','.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.woff2':'font/woff2','.ttf':'font/ttf','.svg':'image/svg+xml','.webmanifest':'application/manifest+json','.png':'image/png'};
const server=createServer(async(req,res)=>{
    try{
        const pathname=decodeURIComponent(new URL(req.url,'http://127.0.0.1').pathname);
        const file=resolve(root,'.'+(pathname==='/'?'/index.html':pathname)),rel=relative(root,file);
        if(req.method!=='GET'||rel.startsWith('..')||!rel){res.writeHead(404).end();return;}
        const b=await readFile(file);res.writeHead(200,{'content-type':mime[extname(file)]??'application/octet-stream'}).end(b);
    }catch{res.writeHead(404).end();}
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let browser;const errors=[];
try{
    browser=await puppeteer.launch({executablePath:process.env.CHROME_BIN||'/usr/bin/google-chrome',headless:true,args:['--no-sandbox','--disable-dev-shm-usage']});
    const page=await browser.newPage();await page.setViewport({width:393,height:852,isMobile:true,hasTouch:true});
    page.on('pageerror',e=>errors.push(String(e)));
    const origin='http://127.0.0.1:'+server.address().port;
    const open=async()=>{await page.goto(origin+'/index.html',{waitUntil:'load',timeout:120000});
        await page.waitForFunction(()=>globalThis.__pursuitMounted===true,{timeout:120000});};
    const text=()=>page.evaluate(()=>document.body.innerText);
    const until=async(re,ms=30000)=>{await page.waitForFunction(src=>new RegExp(src).test(document.body.innerText),{timeout:ms},re.source);};
    const tap=async(re,nth=0)=>{await page.waitForFunction((src,nth)=>{const r=new RegExp(src);
        return [...document.querySelectorAll('button,[role=button],[role=tab],[role=radio],a')].filter(x=>r.test((x.innerText||x.getAttribute('aria-label')||'').trim())).length>nth;},{timeout:30000},re.source,nth);
        await page.evaluate((src,nth)=>{const r=new RegExp(src);const el=[...document.querySelectorAll('button,[role=button],[role=tab],[role=radio],a')]
            .filter(x=>r.test((x.innerText||x.getAttribute('aria-label')||'').trim()))[nth];el.scrollIntoView({block:'center'});el.click();},re.source,nth);
        await wait(400);};
    const fill=(sel,v)=>page.evaluate((sel,v)=>{const el=document.querySelector(sel);
        Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(el,v);el.dispatchEvent(new Event('input',{bubbles:true}));},sel,v);
    const build=async kind=>{
        await tap(new RegExp('^'+kind));await tap(/^Next$/);await tap(/^Next$/);await tap(/^Next$/);await tap(/^Next$/);await tap(/^Next$/);
        await until(/Review before you create/);
        // Create is off while the review is still being built: a tap then does nothing.
        await page.waitForFunction(()=>[...document.querySelectorAll('button')].some(b=>b.textContent.trim()==='Create program'&&!b.disabled),{timeout:60000});
        await tap(/^Create program$/);await until(/Edit program/,60000);};
    await open();
    await tap(/^Start fresh/);await tap(/^Continue$/);await tap(/^Intermediate/);await tap(/^Save gym and continue$/);
    await page.waitForSelector('select[name=sex]');
    await page.select('select[name=sex]','male');await fill('input[name=age]','30');await fill('input[name=weight]','180');
    await tap(/^Save and continue$/);
    await tap(/^Build my program$/);await build('Fixed program');
    const info=async()=>{await page.click('button.exhead');await page.waitForSelector('[data-lift-info]',{timeout:15000});await wait(300);};
    const close=async()=>{await page.keyboard.press('Escape');await wait(300);};
    const shot=async n=>{if(process.env.SHOTS)await page.screenshot({path:process.env.SHOTS+'/'+n+'.png'});};
    const sheet=()=>page.$eval('[data-lift-info]',e=>e.closest('[role=dialog]').innerText);

    // Workout 1: a new lift has no weight yet; the sheet has the four tabs.
    await tap(/^Start workout$/);
    await page.waitForSelector('[aria-label="Set 1 weight"]',{timeout:30000});
    // The warm-up calculator needs a lift this gym has weights saved for: the
    // dumbbell row, not the day's first machine.
    for(let i=0;i<8&&!/Chest-Supported Row/.test(await page.$eval('button.exhead',e=>e.getAttribute('aria-label')));i++){
        await tap(/^Next · /);}
    const lift=await page.$eval('button.exhead',e=>e.getAttribute('aria-label').split(':')[0]);
    await info();
    let t=await sheet();
    for(const x of ['Overview','Charts','History','About'])assert.match(t,new RegExp(x));
    assert.match(t,/Warm-up calculator/);assert.match(t,/Enter your first working weight/);assert.match(t,/\n—\n/);
    assert.match(t,/Your level shows once a workout with this lift is saved/);
    console.log('W1 OVERVIEW\n'+t.slice(0,900));
    await close();
    await fill('[aria-label="Set 1 weight"]','95');await fill('[aria-label="Set 1 reps"]','8');await tap(/^Log$/);
    await until(/1\/\d+ sets/);
    await info();t=await sheet();
    console.log('W1 AFTER LOG\n'+t.slice(0,1200));
    assert.match(t,/95 lb/);assert.match(t,/W1/);
    await tap(/^Heavy ramp$/);const heavy=(await sheet()).match(/W\d/g).length;
    await tap(/^Minimal$/);const minimal=(await sheet()).match(/W\d/g).length;
    assert.ok(heavy>minimal,'presets change the ramp '+heavy+' vs '+minimal);
    await tap(/^About$/);t=await sheet();assert.match(t,/Muscles/);assert.match(t,/Add a note|Edit notes/);
    await close();
    await page.click('[aria-label^="Workout options"]');await tap(/^Finish early$/);await tap(/^Save workout$/);await until(/WORKOUT COMPLETE/,30000);await tap(/^Done$/);

    // Later workouts: when the same lift comes back, its sheet has the saved session.
    let found=false;
    for(let k=0;k<6&&!found;k++){
        await tap(/^Start workout$/);await page.waitForSelector('[aria-label="Set 1 weight"]',{timeout:30000});
        const names=await page.evaluate(()=>[...document.querySelectorAll('button.exhead')].map(e=>e.getAttribute('aria-label').split(':')[0]));
        console.log('workout',k+2,names.join(', '));
        for(let i=0;i<12&&!found;i++){
            const cur=await page.$eval('button.exhead',e=>e.getAttribute('aria-label').split(':')[0]);
            if(cur===lift){found=true;break;}
            if(!await page.evaluate(()=>[...document.querySelectorAll('button')].some(b=>/^Next · /.test(b.innerText.trim()))))break;await tap(/^Next · /);
        }
        if(found){
            // B1132: the lift starts from what was logged last time, not an empty weight.
            assert.equal(await page.$eval('[aria-label="Set 1 weight"]',e=>e.value),'95','set 1 starts from last time');
            await info();t=await sheet();console.log('REPEAT OVERVIEW\n'+t.slice(0,1400));await shot('overview');
            await page.evaluate(()=>document.querySelector('[data-lift-info] .warm')?.scrollIntoView());await shot('warmup');
            assert.match(t,/1\s*\nSets logged/);assert.match(t,/95 lb/,'the calculator starts from the last top set');assert.match(t,/W1/);
            await tap(/^Charts$/);t=await sheet();console.log('CHARTS\n'+t);await shot('charts');
            assert.match(t,/Best weight by rep count/);assert.match(t,/8RM\s*\n?\s*95 lb/);
            await tap(/^History$/);t=await sheet();console.log('HISTORY\n'+t);await shot('history');assert.match(t,/95 × 8/);assert.match(t,/1 set\b/);
            await close();break;
        }
        await fill('[aria-label="Set 1 weight"]','50');await fill('[aria-label="Set 1 reps"]','8');await tap(/^Log$/);await until(/1\/\d+ sets/);
        await page.click('[aria-label^="Workout options"]');await tap(/^Finish early$/);await tap(/^Save workout$/);await until(/WORKOUT COMPLETE/,30000);await tap(/^Done$/);
    }
    assert.ok(found,'the lift came back within 7 workouts');
    assert.deepEqual(errors,[]);
    console.log('PASS b1131 lift info');
}catch(e){
    console.error('PAGE ERRORS',errors);
    console.error(await browser?.pages().then(p=>p.at(-1)?.evaluate(()=>document.body.innerText.slice(0,2000))).catch(()=>''));throw e;
}finally{
    await browser?.close();server.close();
}
