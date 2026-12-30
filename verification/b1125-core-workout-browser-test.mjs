// Haiden (Dec 21): the web app must start a workout, complete it and save it,
// and create a program, a cycle and an Auto Coach plan, all on the shared
// engine. Real app (index.html, bundled), fresh device profile:
//  - onboarding → builder → fixed program, then a cycle and an Auto Coach plan;
//  - Plan shows no demo routines the engine doesn't have;
//  - start the next workout, log the first set; the next set of that lift
//    starts from the load just logged (first exposure, no planned load);
//  - finish early, save, and the workout is in History after a reload;
//  - About you sets the strength standards (Male/Female) and the weigh-in.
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

    // Onboarding straight into the builder: a fixed program.
    await tap(/^Start fresh/);await tap(/^Continue$/);await tap(/^Intermediate/);await tap(/^Save gym and continue$/);
    // About you: the standards table is Male or Female, and it reaches the engine's profile.
    await page.waitForSelector('select[name=sex]');
    assert.deepEqual(await page.$$eval('select[name=sex] option',o=>o.map(x=>x.value)),['','male','female']);
    await page.select('select[name=sex]','male');await fill('input[name=age]','30');await fill('input[name=weight]','180');
    await tap(/^Save and continue$/);
    await tap(/^Build my program$/);await build('Fixed program');
    assert.doesNotMatch(await text(),/Arm pump|Hotel gym/,'Plan shows no demo routines');

    // Start the next workout and log the first set.
    // Start goes straight into the workout; new lifts get their weight during it.
    await tap(/^Start workout$/);
    await page.waitForSelector('[aria-label="Set 1 weight"]',{timeout:30000});
    await fill('[aria-label="Set 1 weight"]','50');await fill('[aria-label="Set 1 reps"]','10');await tap(/^Log$/);
    await until(/1\/\d+ sets/);
    assert.equal(await page.$eval('[aria-label="Set 2 weight"]',e=>e.value),'50','the next set starts from the load just logged');

    // Finish early and save; History keeps it after a reload.
    await page.click('[aria-label^="Workout options"]');await tap(/^Finish early$/);await tap(/^Save workout$/);await until(/WORKOUT COMPLETE/,30000);await tap(/^Done$/);
    await open();await tap(/^Progress$/);await until(/Working sets per week/);
    await tap(/^Body$/);await until(/180/);
    await tap(/^History$/);await until(/1 sets? · |Logged/,30000);
    assert.match(await text(),/Logged/,'the saved workout is in History');

    // A cycle and an Auto Coach plan from the same builder.
    await tap(/^Plan$/);await until(/Edit program/);await tap(/^Program actions/);await tap(/^Create a program/);await build('Cycle');
    assert.match(await text(),/Fixed cycle/);
    await tap(/^Program actions/);await tap(/^Create a program/);await build('Auto Coach');
    assert.match(await text(),/Auto Coach/);
    await tap(/^Program actions/);await tap(/^Your programs/);await until(/Current · /);
    assert.equal(await page.$$eval('[aria-label^="Options for "]',x=>x.length),3,'all three programs are saved');
    assert.deepEqual(errors,[]);
    console.log('PASS b1125 core workout: onboarding → program, start, log, next set from last load, finish, save, History; cycle and Auto Coach created; no demo routines.');
}catch(e){
    console.error('PAGE ERRORS',errors);
    console.error(await browser?.pages().then(p=>p.at(-1)?.evaluate(()=>document.body.innerText.slice(0,1500))).catch(()=>''));throw e;
}finally{
    await browser?.close();server.close();
}
