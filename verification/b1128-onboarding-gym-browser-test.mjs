// Haiden (Dec 22): onboarding and program creation complete, with the full
// gym setup; experience is asked only in onboarding ("someone isn't getting
// less advanced"). Real app (index.html, bundled), fresh device profile:
//  - onboarding asks experience and sets up the gym's weights: bar, plates,
//    dumbbells, cable stack and attachments; Continue registers it as the
//    default gym with those stocks;
//  - About you keeps experience in the engine profile;
//  - program creation shows the experience from the profile, with no picker,
//    and its Edit opens the profile.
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
        await until(/Review before you create/);await tap(/^Create program$/);await until(/Edit program/,60000);};
    await open();
    await tap(/^Start fresh/);await tap(/^Continue$/);await tap(/^Advanced/);
    // Full gym setup in onboarding.
    await page.waitForSelector('[data-gym-loads=barbell]');
    for(const k of ['barbell','dumbbell','cable'])assert.ok(await page.$('[data-gym-loads='+k+']'),k+' weights are asked');
    await fill('input[name=db-step]','2.5');
    await tap(/^Save gym and continue$/);
    await page.waitForSelector('select[name=sex]',{timeout:30000});
    const gym=await page.evaluate(async()=>{const s=globalThis.__nx.session,r=await s.read();const g=await s.readGymDashboard({workspaceRevision:r.workspaceRevision});
        const d=g.registry.gyms.find(x=>x.id===g.registry.defaultGymId);return {id:d.id,stocks:d.stocks.map(x=>[x.id,x.inventory.kind,x.inventory.increment??x.inventory.barWeight??null]),movements:d.movements.length};});
    assert.equal(gym.id,'host:my-gym');
    assert.deepEqual(gym.stocks.find(s=>s[0]==='rack:dumbbell'),['rack:dumbbell','grid',2.5],'dumbbells in 2.5 lb steps');
    assert.ok(gym.stocks.some(s=>s[0]==='bar:barbell'),'the barbell and plates are registered');
    assert.ok(gym.stocks.some(s=>s[0]==='stack:cables'),'the cable stack is registered');
    assert.ok(gym.movements>20,'lifts are bound to this gym');

    // About you: experience is in the engine profile.
    assert.equal(await page.$eval('select[name=experience]',e=>e.value),'advanced');
    await page.select('select[name=sex]','male');await fill('input[name=age]','30');await fill('input[name=weight]','180');
    await tap(/^Save and continue$/);
    await page.waitForFunction(()=>/Build my program/.test(document.body.innerText),{timeout:30000});
    const exp=await page.evaluate(async()=>{const s=globalThis.__nx.session,r=await s.read();return (await s.readProfileDashboard({workspaceRevision:r.workspaceRevision}))?.profile?.settings?.experience;});
    assert.equal(exp,'advanced');

    // Program creation reads it and doesn't ask.
    await tap(/^Build my program$/);await tap(/^Fixed program/);await tap(/^Next$/);
    await until(/Experience · Advanced/);
    assert.doesNotMatch(await text(),/\nNew\nIntermediate\nAdvanced\n/,'no experience picker in the builder');
    await tap(/^Experience · Advanced/);
    await page.waitForFunction(()=>document.querySelector('select[name=experience]')?.value==='advanced',{timeout:15000}).catch(()=>{});
    assert.equal(await page.$eval('select[name=experience]',e=>e.value),'advanced','Edit opens the profile with the saved experience');
    assert.deepEqual(errors,[]);
    console.log('B1128_ONBOARDING',JSON.stringify({gym,exp}));
    console.log('PASS b1128 onboarding: full gym setup registered, experience in the profile, builder reads it without asking.');
}catch(e){
    console.error('PAGE ERRORS',errors);
    console.error(await browser?.pages().then(p=>p.at(-1)?.evaluate(()=>document.body.innerText.slice(0,1500))).catch(()=>''));throw e;
}finally{
    await browser?.close();server.close();
}
