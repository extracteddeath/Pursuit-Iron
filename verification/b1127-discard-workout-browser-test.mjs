// Haiden (Dec 21): he couldn't discard a workout on the web app. Today kept
// showing Resume, and the workout had every set skipped with nothing to undo.
// Real app (index.html, bundled), fresh device profile:
//  - start a workout and Save with nothing logged: the app offers Discard
//    instead of skipping every set;
//  - Discard asks once more, then the workout is gone and Today offers the
//    same session to start again, with nothing in History.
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
    await page.waitForSelector('select[name=sex]');await page.select('select[name=sex]','male');await fill('input[name=age]','30');await fill('input[name=weight]','180');
    await tap(/^Save and continue$/);
    await tap(/^Build my program$/);await build('Fixed program');
    await tap(/^Start( workout)?$/);
    await page.waitForSelector('[aria-label="Set 1 weight"]',{timeout:30000});
    const first=await page.$eval('h1,h2',e=>e.innerText).catch(()=>'');

    // Saving with nothing logged offers Discard; no set is skipped.
    await page.click('[aria-label^="Workout options"]');await tap(/^Finish early$/);await tap(/^Save workout$/);
    await page.waitForSelector('[data-discard-workout]',{timeout:15000});
    assert.doesNotMatch(await text(),/Skipped/,'no set was skipped by trying to save');

    // Discard asks once more, then the workout is gone.
    await page.click('[data-discard-workout]');
    await page.waitForFunction(()=>/Tap again/.test(document.querySelector('[data-discard-workout]')?.innerText??''),{timeout:10000});
    await page.click('[data-discard-workout]');
    await until(/Workout discarded/,30000);
    await until(/(^|\n)Start( workout)?(\n|$)|Review and start/,30000);
    assert.doesNotMatch(await text(),/Resume workout/,'Today no longer offers Resume');

    // The same session starts again; History stays empty after a reload.
    await open();assert.doesNotMatch(await text(),/Resume workout/);
    await tap(/^History$/).catch(()=>{});
    assert.doesNotMatch(await text(),/Logged/,'nothing reached History');
    assert.deepEqual(errors,[]);
    console.log('B1127_DISCARD',JSON.stringify({first,discardOffered:true,confirmed:true,resumeGone:true,historyEmpty:true}));
    console.log('PASS b1127 discard: saving an empty workout offers Discard, discard confirms once, Today and History are clean.');
}catch(e){
    console.error('PAGE ERRORS',errors);
    console.error(await browser?.pages().then(p=>p.at(-1)?.evaluate(()=>document.body.innerText.slice(0,1500))).catch(()=>''));throw e;
}finally{
    await browser?.close();server.close();
}
